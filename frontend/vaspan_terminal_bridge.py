#!/usr/bin/env python3
"""
VaspAn — Local Machine Native OS Terminal & VASP Data Bridge (v400)
===================================================================
Zero-dependency Python 3 stdlib companion server (NO pip install required!).
Connects VaspAn (https://tienlamvu.github.io/lamreseach/ or localhost) to your
real local filesystem and OS shell (PowerShell / CMD on Windows, Bash on Linux/macOS)
so you can navigate all drives/folders, run Python/VASPKIT/Phonopy/Bader/SSH/shell
commands, inspect & edit VASP files, and load/save runs directly in VaspAn.

Security:
  - Binds strictly to 127.0.0.1 (localhost only, never exposed to LAN/Internet).
  - Enforces a strict Origin allowlist (tienlamvu.github.io & localhost only).
  - Protects all exec/file endpoints with a per-session pairing token (X-VaspAn-Token).

Usage:
    python vaspan_terminal_bridge.py
    python vaspan_terminal_bridge.py --port 8766 --cwd "E:\\SKKU\\VASP"
    python vaspan_terminal_bridge.py --token MY-PIN-1234
"""

import argparse
import getpass
import http.server
import json
import os
import platform
import secrets
import signal
import socket
import socketserver
import string
import subprocess
import sys
import threading
import time
from urllib.parse import urlparse

HOST = "127.0.0.1"
DEFAULT_PORT = 8766
MAX_OUTPUT_BYTES = 512 * 1024
MAX_READ_FILE_BYTES = 2 * 1024 * 1024
MAX_VASP_FILE_BYTES = 48 * 1024 * 1024

VASP_EXACT_NAMES = {
    "poscar", "contcar", "incar", "kpoints", "potcar", "oszicar", "outcar",
    "eigenval", "procar", "doscar", "vasprun.xml", "locpot", "chgcar",
    "parchg", "elfcar", "xdatcar", "ibzkpt", "pcdat", "report",
    "acf.dat", "bcf.dat", "avf.dat", "total_dos.dat", "band.yaml",
    "thermal_properties.yaml", "submit.sh", "run.sh",
}
VASP_SKIP_HEAVY = {"wavecar", "chg", "aeccar0", "aeccar1", "aeccar2"}
VASP_EXTS = (".vasp", ".cif", ".cell", ".xsd", ".xyz", ".xml", ".yaml", ".sh", ".slurm", ".pbs", ".dat", ".csv", ".txt", ".json")


def _generate_token():
    alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
    p1 = "".join(secrets.choice(alphabet) for _ in range(4))
    p2 = "".join(secrets.choice(alphabet) for _ in range(4))
    return f"VA-{p1}-{p2}"


def _list_drives():
    if os.name == "nt":
        drives = []
        for ch in string.ascii_uppercase:
            root = f"{ch}:\\"
            if os.path.exists(root):
                drives.append(root)
        return drives
    return ["/"]


def _is_vasp_name(fname):
    low = fname.lower()
    if low in VASP_SKIP_HEAVY:
        return False
    if low in VASP_EXACT_NAMES:
        return True
    for pref in ("poscar", "contcar", "incar", "kpoints", "potcar", "oszicar", "outcar", "eigenval", "procar", "doscar", "locpot", "chgcar", "parchg", "xdatcar", "vasprun"):
        if low.startswith(pref):
            return True
    return low.endswith(VASP_EXTS)


def _is_origin_allowed(origin):
    if not origin or origin == "null":
        return True
    try:
        u = urlparse(origin)
        host = (u.hostname or "").lower()
        if host in ("localhost", "127.0.0.1"):
            return True
        if host == "tienlamvu.github.io" and u.scheme == "https":
            return True
    except Exception:
        return False
    return False


def _resolve_path(base_cwd, raw_path):
    if not raw_path:
        return os.path.abspath(base_cwd)
    p = os.path.expanduser(str(raw_path).strip().strip('"').strip("'"))
    if os.name == "nt" and len(p) == 2 and p[1] == ":" and p[0].isalpha():
        p = p + "\\"
    if os.path.isabs(p):
        return os.path.abspath(p)
    return os.path.abspath(os.path.join(base_cwd, p))


class BridgeState:
    def __init__(self, token, start_cwd):
        self.token = token
        self.cwd = os.path.abspath(start_cwd)
        self.lock = threading.Lock()
        self.active_proc = None

    def set_cwd(self, new_cwd):
        if new_cwd and os.path.isdir(new_cwd):
            self.cwd = os.path.abspath(new_cwd)
        return self.cwd

    def kill_active(self):
        with self.lock:
            proc = self.active_proc
        if not proc or proc.poll() is not None:
            return False
        try:
            if os.name == "nt":
                subprocess.run(
                    ["taskkill", "/PID", str(proc.pid), "/T", "/F"],
                    stdout=subprocess.DEVNULL,
                    stderr=subprocess.DEVNULL,
                    timeout=5,
                )
            else:
                os.killpg(os.getpgid(proc.pid), signal.SIGKILL)
            return True
        except Exception:
            try:
                proc.kill()
                return True
            except Exception:
                return False

    def exec_command(self, cmd, req_cwd=None, shell_pref="auto", timeout_sec=60):
        t0 = time.time()
        work_cwd = _resolve_path(self.cwd, req_cwd) if req_cwd else self.cwd
        if not os.path.isdir(work_cwd):
            work_cwd = self.cwd
        raw = str(cmd or "").strip()
        if not raw:
            return {"ok": True, "stdout": "", "stderr": "", "exitCode": 0, "cwd": work_cwd, "durationMs": 0}

        # Fast-path pure cd / drive change (e.g. `cd ..`, `cd E:\SKKU`, `E:`)
        if os.name == "nt" and len(raw) == 2 and raw[1] == ":" and raw[0].isalpha():
            target = raw[0].upper() + ":\\"
            if os.path.isdir(target):
                self.set_cwd(target)
                return {"ok": True, "stdout": "", "stderr": "", "exitCode": 0, "cwd": self.cwd, "durationMs": int((time.time() - t0) * 1000)}
            return {"ok": True, "stdout": "", "stderr": f"Drive not found: {target}\n", "exitCode": 1, "cwd": work_cwd, "durationMs": int((time.time() - t0) * 1000)}

        low = raw.lower()
        if low in ("cd", "cd ~") or (low.startswith("cd ") and not any(op in raw for op in ("&&", "||", ";", "|", ">", "<"))):
            arg = raw[2:].strip()
            if arg.lower().startswith("/d "):
                arg = arg[3:].strip()
            target = os.path.expanduser("~") if (not arg or arg == "~") else _resolve_path(work_cwd, arg)
            if os.path.isdir(target):
                self.set_cwd(target)
                return {"ok": True, "stdout": "", "stderr": "", "exitCode": 0, "cwd": self.cwd, "durationMs": int((time.time() - t0) * 1000)}
            return {"ok": True, "stdout": "", "stderr": f"cd: no such directory: {arg}\n", "exitCode": 1, "cwd": work_cwd, "durationMs": int((time.time() - t0) * 1000)}

        timeout_sec = max(5, min(300, int(timeout_sec or 60)))
        sentinel = "__VASPAN_CWD_MARK_9481__"

        if os.name == "nt":
            if shell_pref == "cmd":
                wrapped = f'{raw} & set __ec=%errorlevel% & echo {sentinel}%CD% & exit /b %__ec%'
                args = ["cmd.exe", "/d", "/c", wrapped]
            else:
                # PowerShell UTF-8 clean execution + persistent PWD tracking
                ps_script = (
                    "[Console]::OutputEncoding = [System.Text.Encoding]::UTF8; "
                    "$OutputEncoding = [System.Text.Encoding]::UTF8; "
                    f"try {{ {raw} }} finally {{ Write-Output ('{sentinel}' + (Get-Location).Path) }}"
                )
                args = ["powershell.exe", "-NoLogo", "-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", ps_script]
            popen_kwargs = {"creationflags": subprocess.CREATE_NEW_PROCESS_GROUP}
        else:
            sh_bin = "/bin/bash" if os.path.exists("/bin/bash") else "/bin/sh"
            wrapped = f'{raw}\n__ec=$?\nprintf "\\n{sentinel}%s\\n" "$(pwd)"\nexit $__ec'
            args = [sh_bin, "-lc" if shell_pref == "bash" else "-c", wrapped]
            popen_kwargs = {"start_new_session": True}

        env = os.environ.copy()
        env["PYTHONIOENCODING"] = "utf-8"
        env["TERM"] = "xterm-256color"

        proc = subprocess.Popen(
            args,
            cwd=work_cwd,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            env=env,
            **popen_kwargs,
        )
        with self.lock:
            self.active_proc = proc

        timed_out = False
        try:
            out_b, err_b = proc.communicate(timeout=timeout_sec)
        except subprocess.TimeoutExpired:
            timed_out = True
            self.kill_active()
            try:
                out_b, err_b = proc.communicate(timeout=3)
            except Exception:
                out_b, err_b = b"", b""
        finally:
            with self.lock:
                if self.active_proc is proc:
                    self.active_proc = None

        truncated = False
        if len(out_b) > MAX_OUTPUT_BYTES:
            out_b = out_b[:MAX_OUTPUT_BYTES]
            truncated = True
        if len(err_b) > MAX_OUTPUT_BYTES:
            err_b = err_b[:MAX_OUTPUT_BYTES]
            truncated = True

        stdout = out_b.decode("utf-8", errors="replace")
        stderr = err_b.decode("utf-8", errors="replace")

        # Extract updated working directory from sentinel line
        new_cwd = work_cwd
        if sentinel in stdout:
            lines = stdout.splitlines(keepends=True)
            clean_lines = []
            for ln in lines:
                if sentinel in ln:
                    cand = ln.split(sentinel, 1)[1].strip()
                    if cand and os.path.isdir(cand):
                        new_cwd = os.path.abspath(cand)
                else:
                    clean_lines.append(ln)
            stdout = "".join(clean_lines)
        self.set_cwd(new_cwd)

        if timed_out:
            stderr += f"\n[Timeout] Command exceeded {timeout_sec}s and was terminated.\n"
        if truncated:
            stdout += "\n[Truncated output at 512 KB]\n"

        return {
            "ok": True,
            "stdout": stdout,
            "stderr": stderr,
            "exitCode": -1 if timed_out else (proc.returncode if proc.returncode is not None else 0),
            "cwd": self.cwd,
            "durationMs": int((time.time() - t0) * 1000),
        }


def make_handler(state: BridgeState):
    class TerminalBridgeHandler(http.server.BaseHTTPRequestHandler):
        def log_message(self, fmt, *args):
            # Keep terminal bridge console clean
            pass

        def _send_json(self, status, payload):
            origin = self.headers.get("Origin", "")
            allow_origin = origin if (origin and _is_origin_allowed(origin)) else "*"
            body = json.dumps(payload).encode("utf-8")
            self.send_response(status)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Access-Control-Allow-Origin", allow_origin)
            self.send_header("Vary", "Origin")
            self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
            self.send_header("Access-Control-Allow-Headers", "Content-Type, X-VaspAn-Token")
            self.send_header("Access-Control-Allow-Private-Network", "true")
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(body)

        def _check_origin(self):
            origin = self.headers.get("Origin", "")
            if origin and not _is_origin_allowed(origin):
                self._send_json(403, {"ok": False, "error": f"Origin not allowed: {origin}"})
                return False
            return True

        def _check_auth(self):
            if not self._check_origin():
                return False
            tok = (self.headers.get("X-VaspAn-Token") or "").strip()
            if not secrets.compare_digest(tok, state.token):
                self._send_json(401, {"ok": False, "error": "Invalid or missing X-VaspAn-Token pairing token."})
                return False
            return True

        def _read_json_body(self):
            length = int(self.headers.get("Content-Length") or 0)
            if length <= 0:
                return {}
            if length > 64 * 1024 * 1024:
                raise ValueError("Payload too large")
            raw = self.rfile.read(length)
            return json.loads(raw.decode("utf-8"))

        def do_OPTIONS(self):
            if not self._check_origin():
                return
            origin = self.headers.get("Origin", "")
            self.send_response(204)
            self.send_header("Access-Control-Allow-Origin", origin or "*")
            self.send_header("Vary", "Origin")
            self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
            self.send_header("Access-Control-Allow-Headers", "Content-Type, X-VaspAn-Token")
            self.send_header("Access-Control-Allow-Private-Network", "true")
            self.send_header("Cache-Control", "no-store")
            self.end_headers()

        def do_GET(self):
            if not self._check_origin():
                return
            path = self.path.split("?", 1)[0]
            if path in ("/", "/status"):
                self._send_json(200, {
                    "ok": True,
                    "app": "VaspAn Native OS Terminal Bridge",
                    "version": "1.0.0",
                    "os": os.name,
                    "system": platform.system(),
                    "shell": "PowerShell" if os.name == "nt" else "Bash",
                    "authRequired": True,
                })
            else:
                self._send_json(404, {"ok": False, "error": "Not found"})

        def do_POST(self):
            path = self.path.split("?", 1)[0]
            if not self._check_auth():
                return
            try:
                body = self._read_json_body()
            except Exception as e:
                self._send_json(400, {"ok": False, "error": f"Invalid JSON: {e}"})
                return

            try:
                if path == "/auth":
                    self._send_json(200, {
                        "ok": True,
                        "user": getpass.getuser(),
                        "hostname": socket.gethostname(),
                        "os": os.name,
                        "system": platform.system(),
                        "shell": "PowerShell" if os.name == "nt" else "Bash",
                        "cwd": state.cwd,
                        "drives": _list_drives(),
                    })
                elif path == "/ls":
                    target = _resolve_path(state.cwd, body.get("path")) if body.get("path") else state.cwd
                    if not os.path.isdir(target):
                        self._send_json(404, {"ok": False, "error": f"Directory not found: {target}"})
                        return
                    if body.get("setCwd"):
                        state.set_cwd(target)
                    dirs, files = [], []
                    with os.scandir(target) as it:
                        for entry in it:
                            try:
                                st = entry.stat()
                                item = {
                                    "name": entry.name,
                                    "path": entry.path,
                                    "size": st.st_size,
                                    "mtime": int(st.st_mtime * 1000),
                                }
                                if entry.is_dir():
                                    dirs.append(item)
                                else:
                                    item["isVasp"] = _is_vasp_name(entry.name)
                                    files.append(item)
                            except OSError:
                                continue
                    dirs.sort(key=lambda x: x["name"].lower())
                    files.sort(key=lambda x: x["name"].lower())
                    parent = os.path.dirname(target)
                    if parent == target:
                        parent = ""
                    self._send_json(200, {
                        "ok": True,
                        "cwd": target,
                        "parent": parent,
                        "drives": _list_drives(),
                        "dirs": dirs[:400],
                        "files": files[:600],
                    })
                elif path == "/exec":
                    res = state.exec_command(
                        cmd=body.get("cmd", ""),
                        req_cwd=body.get("cwd"),
                        shell_pref=body.get("shell", "auto"),
                        timeout_sec=body.get("timeoutSec", 60),
                    )
                    self._send_json(200, res)
                elif path == "/kill":
                    killed = state.kill_active()
                    self._send_json(200, {"ok": True, "killed": killed})
                elif path == "/shutdown":
                    state.kill_active()
                    self._send_json(200, {"ok": True, "shuttingDown": True})
                    def _graceful_stop(srv):
                        time.sleep(0.15)
                        print("\n[Stopped] VaspAn Terminal Bridge closed cleanly by VaspAn client.")
                        try:
                            srv.shutdown()
                        except Exception:
                            pass
                    threading.Thread(target=_graceful_stop, args=(self.server,), daemon=True).start()
                elif path == "/read-file":
                    fpath = _resolve_path(state.cwd, body.get("path"))
                    if not os.path.isfile(fpath):
                        self._send_json(404, {"ok": False, "error": f"File not found: {fpath}"})
                        return
                    sz = os.path.getsize(fpath)
                    max_b = min(MAX_READ_FILE_BYTES, int(body.get("maxBytes") or MAX_READ_FILE_BYTES))
                    with open(fpath, "rb") as f:
                        raw = f.read(max_b)
                    self._send_json(200, {
                        "ok": True,
                        "name": os.path.basename(fpath),
                        "path": fpath,
                        "size": sz,
                        "truncated": sz > max_b,
                        "text": raw.decode("utf-8", errors="replace"),
                    })
                elif path == "/write-files":
                    target_dir = _resolve_path(state.cwd, body.get("path")) if body.get("path") else state.cwd
                    os.makedirs(target_dir, exist_ok=True)
                    file_map = body.get("files") or {}
                    written = []
                    for fname, content in file_map.items():
                        safe_name = os.path.basename(str(fname).replace("\\", "/"))
                        if not safe_name or safe_name in (".", ".."):
                            continue
                        dest = os.path.join(target_dir, safe_name)
                        with open(dest, "w", encoding="utf-8", newline="\n") as f:
                            f.write(str(content))
                        written.append(safe_name)
                    self._send_json(200, {"ok": True, "path": target_dir, "written": written})
                elif path == "/load-vasp":
                    target_dir = _resolve_path(state.cwd, body.get("path")) if body.get("path") else state.cwd
                    if not os.path.isdir(target_dir):
                        self._send_json(404, {"ok": False, "error": f"Directory not found: {target_dir}"})
                        return
                    out_files = []
                    with os.scandir(target_dir) as it:
                        for entry in it:
                            if not entry.is_file():
                                continue
                            if not _is_vasp_name(entry.name):
                                continue
                            try:
                                sz = entry.stat().st_size
                                if sz > MAX_VASP_FILE_BYTES:
                                    continue
                                with open(entry.path, "rb") as f:
                                    text = f.read().decode("utf-8", errors="replace")
                                out_files.append({"name": entry.name, "text": text, "size": sz})
                            except OSError:
                                continue
                    out_files.sort(key=lambda x: x["name"].lower())
                    self._send_json(200, {
                        "ok": True,
                        "folderName": os.path.basename(target_dir) or target_dir,
                        "relPath": target_dir,
                        "files": out_files,
                    })
                else:
                    self._send_json(404, {"ok": False, "error": "Unknown endpoint"})
            except Exception as exc:
                self._send_json(500, {"ok": False, "error": str(exc)})

    return TerminalBridgeHandler


class ThreadingHTTPServer(socketserver.ThreadingMixIn, http.server.HTTPServer):
    daemon_threads = True
    allow_reuse_address = True


def main():
    parser = argparse.ArgumentParser(description="VaspAn Native OS Terminal & Local Data Bridge")
    parser.add_argument("--port", type=int, default=DEFAULT_PORT, help=f"Localhost port (default {DEFAULT_PORT})")
    parser.add_argument("--cwd", type=str, default=os.getcwd(), help="Initial working directory")
    parser.add_argument("--token", type=str, default="", help="Optional custom pairing token")
    args = parser.parse_args()

    token = args.token.strip() or _generate_token()
    start_cwd = os.path.abspath(args.cwd)
    state = BridgeState(token=token, start_cwd=start_cwd)

    print("=" * 64)
    print("  VaspAn Native OS Terminal & Local Data Bridge (v400)")
    print("=" * 64)
    print(f"  Listening     : http://{HOST}:{args.port} (localhost only)")
    print(f"  Allowed Sites : https://tienlamvu.github.io & localhost")
    print(f"  Initial CWD   : {start_cwd}")
    print(f"  Pairing Token : {token}")
    print("=" * 64)
    print("  Paste the Pairing Token above into VaspAn -> Terminal -> Bridge.")
    print("  Press Ctrl+C to stop.\n")

    server = ThreadingHTTPServer((HOST, args.port), make_handler(state))
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\n[Stopped] VaspAn Terminal Bridge closed.")
        server.shutdown()


if __name__ == "__main__":
    main()
