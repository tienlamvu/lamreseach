#!/usr/bin/env python3
"""
SKKU DOES Weekly Report — Local Windows OriginPro Native OLE Clipboard Bridge
=============================================================================
Zero-dependency Python 3 stdlib companion script (NO pip install needed!).
Captures native Windows OLE2 'Embed Source' (e.g. Origin.Graph.10 / Origin.Graph.9)
and vector EMF / DIB previews directly from OriginPro (Ctrl+J / Copy Page),
allowing the web Weekly Report Studio to embed 100% native double-click-editable
Origin graphs inside exported PowerPoint (.pptx) files.

Usage (Windows):
    python origin_ole_bridge.py
Then in OriginPro:
    1. Click your graph -> Edit -> Copy Page (Ctrl+J)
    2. In Weekly Report Studio -> click "📈 Paste Origin" (or press Ctrl+V)
    3. Export .pptx -> Double-click the graph in PowerPoint to edit live in OriginPro!
"""

import base64
import ctypes
from ctypes import wintypes
import http.server
import json
import os
import socketserver
import struct
import sys
import zlib

HOST = "127.0.0.1"
PORT = 8765

if os.name != "nt":
    print("[ERROR] origin_ole_bridge.py requires Windows (Win32 OLE Clipboard API).")
    sys.exit(1)

user32 = ctypes.windll.user32
kernel32 = ctypes.windll.kernel32
gdi32 = ctypes.windll.gdi32
ole32 = ctypes.windll.ole32

# Win32 constants
CF_BITMAP = 2
CF_DIB = 8
CF_ENHMETAFILE = 14
DVASPECT_CONTENT = 1
TYMED_HGLOBAL = 1
TYMED_ISTORAGE = 8
TYMED_ENHMF = 64
STGM_READWRITE = 0x00000002
STGM_SHARE_EXCLUSIVE = 0x00000010
STGM_CREATE = 0x00001000
BI_RGB = 0
DIB_RGB_COLORS = 0

# Proper 64-bit pointer return/arg types
kernel32.GlobalLock.argtypes = [wintypes.HGLOBAL]
kernel32.GlobalLock.restype = ctypes.c_void_p
kernel32.GlobalUnlock.argtypes = [wintypes.HGLOBAL]
kernel32.GlobalUnlock.restype = wintypes.BOOL
kernel32.GlobalSize.argtypes = [wintypes.HGLOBAL]
kernel32.GlobalSize.restype = ctypes.c_size_t
user32.GetClipboardData.argtypes = [wintypes.UINT]
user32.GetClipboardData.restype = wintypes.HANDLE
user32.RegisterClipboardFormatW.argtypes = [wintypes.LPCWSTR]
user32.RegisterClipboardFormatW.restype = wintypes.UINT
user32.IsClipboardFormatAvailable.argtypes = [wintypes.UINT]
user32.IsClipboardFormatAvailable.restype = wintypes.BOOL
gdi32.GetEnhMetaFileBits.argtypes = [wintypes.HENHMETAFILE, wintypes.UINT, ctypes.c_void_p]
gdi32.GetEnhMetaFileBits.restype = wintypes.UINT
gdi32.GetEnhMetaFileHeader.argtypes = [wintypes.HENHMETAFILE, wintypes.UINT, ctypes.c_void_p]
gdi32.GetEnhMetaFileHeader.restype = wintypes.UINT
gdi32.CreateCompatibleDC.argtypes = [wintypes.HDC]
gdi32.CreateCompatibleDC.restype = wintypes.HDC
gdi32.DeleteDC.argtypes = [wintypes.HDC]
gdi32.DeleteObject.argtypes = [wintypes.HGDIOBJ]
gdi32.SelectObject.argtypes = [wintypes.HDC, wintypes.HGDIOBJ]
gdi32.SelectObject.restype = wintypes.HGDIOBJ
gdi32.PlayEnhMetaFile.argtypes = [wintypes.HDC, wintypes.HENHMETAFILE, ctypes.c_void_p]
gdi32.PlayEnhMetaFile.restype = wintypes.BOOL
gdi32.CreateDIBSection.argtypes = [
    wintypes.HDC, ctypes.c_void_p, wintypes.UINT,
    ctypes.POINTER(ctypes.c_void_p), wintypes.HANDLE, wintypes.DWORD
]
gdi32.CreateDIBSection.restype = wintypes.HBITMAP
ole32.OleInitialize.argtypes = [ctypes.c_void_p]
ole32.OleInitialize.restype = ctypes.c_long
ole32.OleGetClipboard.argtypes = [ctypes.POINTER(ctypes.c_void_p)]
ole32.OleGetClipboard.restype = ctypes.c_long
ole32.CreateILockBytesOnHGlobal.argtypes = [wintypes.HGLOBAL, wintypes.BOOL, ctypes.POINTER(ctypes.c_void_p)]
ole32.CreateILockBytesOnHGlobal.restype = ctypes.c_long
ole32.StgCreateDocfileOnILockBytes.argtypes = [ctypes.c_void_p, wintypes.DWORD, wintypes.DWORD, ctypes.POINTER(ctypes.c_void_p)]
ole32.StgCreateDocfileOnILockBytes.restype = ctypes.c_long
ole32.GetHGlobalFromILockBytes.argtypes = [ctypes.c_void_p, ctypes.POINTER(wintypes.HGLOBAL)]
ole32.GetHGlobalFromILockBytes.restype = ctypes.c_long
ole32.ProgIDFromCLSID.argtypes = [ctypes.c_void_p, ctypes.POINTER(wintypes.LPWSTR)]
ole32.ProgIDFromCLSID.restype = ctypes.c_long
ole32.CoTaskMemFree.argtypes = [ctypes.c_void_p]
ole32.ReleaseStgMedium.argtypes = [ctypes.c_void_p]
ole32.ReleaseStgMedium.restype = None

CF_EMBED_SOURCE = user32.RegisterClipboardFormatW("Embed Source")
CF_EMBEDDED_OBJECT = user32.RegisterClipboardFormatW("Embedded Object")
CF_OBJECT_DESCRIPTOR = user32.RegisterClipboardFormatW("Object Descriptor")
CF_PNG = user32.RegisterClipboardFormatW("PNG")


class FORMATETC(ctypes.Structure):
    _fields_ = [
        ("cfFormat", wintypes.WORD),
        ("ptd", ctypes.c_void_p),
        ("dwAspect", wintypes.DWORD),
        ("lindex", wintypes.LONG),
        ("tymed", wintypes.DWORD),
    ]


class STGMEDIUM(ctypes.Structure):
    _fields_ = [
        ("tymed", wintypes.DWORD),
        ("data", ctypes.c_void_p),
        ("pUnkForRelease", ctypes.c_void_p),
    ]


class BITMAPINFOHEADER(ctypes.Structure):
    _fields_ = [
        ("biSize", wintypes.DWORD),
        ("biWidth", wintypes.LONG),
        ("biHeight", wintypes.LONG),
        ("biPlanes", wintypes.WORD),
        ("biBitCount", wintypes.WORD),
        ("biCompression", wintypes.DWORD),
        ("biSizeImage", wintypes.DWORD),
        ("biXPelsPerMeter", wintypes.LONG),
        ("biYPelsPerMeter", wintypes.LONG),
        ("biClrUsed", wintypes.DWORD),
        ("biClrImportant", wintypes.DWORD),
    ]


class ENHMETAHEADER(ctypes.Structure):
    _fields_ = [
        ("iType", wintypes.DWORD),
        ("nSize", wintypes.DWORD),
        ("rclBounds", wintypes.RECT),
        ("rclFrame", wintypes.RECT),
        ("dSignature", wintypes.DWORD),
        ("nVersion", wintypes.DWORD),
        ("nBytes", wintypes.DWORD),
        ("nRecords", wintypes.DWORD),
        ("nHandles", wintypes.WORD),
        ("sReserved", wintypes.WORD),
        ("nDescription", wintypes.DWORD),
        ("offDescription", wintypes.DWORD),
        ("nPalEntries", wintypes.DWORD),
        ("szlDevice", wintypes.SIZE),
        ("szlMillimeters", wintypes.SIZE),
    ]


def _com_release(ptr):
    if not ptr:
        return
    try:
        vtbl = ctypes.cast(ptr, ctypes.POINTER(ctypes.POINTER(ctypes.c_void_p))).contents
        release_fn = ctypes.WINFUNCTYPE(wintypes.ULONG, ctypes.c_void_p)(vtbl[2])
        release_fn(ptr)
    except Exception:
        pass


def _encode_png_rgba(width, height, bgra_bytes, flip_y=True):
    """Pure Python stdlib PNG encoder (zero Pillow dependency!)."""
    stride = width * 4
    raw = bytearray()
    rows = range(height - 1, -1, -1) if flip_y else range(height)
    for y in rows:
        raw.append(0)  # Filter type 0 (None)
        row = bgra_bytes[y * stride:(y + 1) * stride]
        # Convert BGRA -> RGB (opaque white-backed for clean scientific plots)
        out_row = bytearray(width * 3)
        for x in range(width):
            i = x * 4
            j = x * 3
            out_row[j] = row[i + 2]
            out_row[j + 1] = row[i + 1]
            out_row[j + 2] = row[i]
        raw.extend(out_row)

    def chunk(tag, data):
        crc = zlib.crc32(tag + data) & 0xFFFFFFFF
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", crc)

    ihdr = struct.pack(">IIBBBBB", width, height, 8, 2, 0, 0, 0)  # 8-bit RGB
    idat = zlib.compress(bytes(raw), level=6)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", idat) + chunk(b"IEND", b"")


def _render_emf_to_png(h_emf, max_dim=1800):
    """Render Win32 HENHMETAFILE via GDI PlayEnhMetaFile onto crisp 300-DPI DIB -> PNG."""
    hdr = ENHMETAHEADER()
    if not gdi32.GetEnhMetaFileHeader(h_emf, ctypes.sizeof(hdr), ctypes.byref(hdr)):
        return None, 0, 0

    # Frame dimensions in 0.01 mm units (HIMETRIC)
    fw = max(1, hdr.rclFrame.right - hdr.rclFrame.left)
    fh = max(1, hdr.rclFrame.bottom - hdr.rclFrame.top)
    if fw <= 10 or fh <= 10:
        fw = max(100, hdr.rclBounds.right - hdr.rclBounds.left)
        fh = max(100, hdr.rclBounds.bottom - hdr.rclBounds.top)

    # Render at ~240-300 DPI (clamped to max_dim for crispness & speed)
    px_w = max(200, int(round((fw / 2540.0) * 240)))
    px_h = max(150, int(round((fh / 2540.0) * 240)))
    scale = min(1.0, max_dim / max(px_w, px_h))
    px_w = max(100, int(round(px_w * scale)))
    px_h = max(80, int(round(px_h * scale)))

    hdc = gdi32.CreateCompatibleDC(None)
    if not hdc:
        return None, 0, 0
    try:
        bmi = BITMAPINFOHEADER()
        bmi.biSize = ctypes.sizeof(BITMAPINFOHEADER)
        bmi.biWidth = px_w
        bmi.biHeight = px_h  # Bottom-up DIB
        bmi.biPlanes = 1
        bmi.biBitCount = 32
        bmi.biCompression = BI_RGB
        bits_ptr = ctypes.c_void_p()
        hbmp = gdi32.CreateDIBSection(hdc, ctypes.byref(bmi), DIB_RGB_COLORS, ctypes.byref(bits_ptr), None, 0)
        if not hbmp or not bits_ptr.value:
            return None, 0, 0
        try:
            old = gdi32.SelectObject(hdc, hbmp)
            # Fill solid white background
            ctypes.memset(bits_ptr.value, 0xFF, px_w * px_h * 4)
            rc = wintypes.RECT(0, 0, px_w, px_h)
            gdi32.PlayEnhMetaFile(hdc, h_emf, ctypes.byref(rc))
            gdi32.SelectObject(hdc, old)
            buf = ctypes.string_at(bits_ptr.value, px_w * px_h * 4)
            png = _encode_png_rgba(px_w, px_h, buf, flip_y=True)
            return png, px_w, px_h
        finally:
            gdi32.DeleteObject(hbmp)
    finally:
        gdi32.DeleteDC(hdc)


def _read_hglobal_bytes(h_mem):
    if not h_mem:
        return None
    sz = kernel32.GlobalSize(h_mem)
    if not sz:
        return None
    ptr = kernel32.GlobalLock(h_mem)
    if not ptr:
        return None
    try:
        return ctypes.string_at(ptr, sz)
    finally:
        kernel32.GlobalUnlock(h_mem)


def _parse_object_descriptor(raw):
    """Parse Windows OBJECTDESCRIPTOR struct -> (progId, userName, widthIn, heightIn)."""
    if not raw or len(raw) < 52:
        return None, "Origin Graph", 0.0, 0.0
    clsid_bytes = raw[4:20]
    sizel_cx, sizel_cy = struct.unpack_from("<ii", raw, 24)
    off_name = struct.unpack_from("<I", raw, 40)[0]

    prog_id = None
    try:
        clsid_buf = ctypes.create_string_buffer(clsid_bytes, 16)
        p_prog = wintypes.LPWSTR()
        hr = ole32.ProgIDFromCLSID(clsid_buf, ctypes.byref(p_prog))
        if hr == 0 and p_prog.value:
            prog_id = p_prog.value
            ole32.CoTaskMemFree(p_prog)
    except Exception:
        pass

    user_name = "Origin Graph"
    if off_name and off_name < len(raw) - 2:
        try:
            end = raw.find(b"\x00\x00", off_name)
            if end == -1:
                end = len(raw)
            if (end - off_name) % 2 == 1:
                end += 1
            decoded = raw[off_name:end].decode("utf-16-le", errors="ignore").strip("\x00 ")
            if decoded:
                user_name = decoded
        except Exception:
            pass

    w_in = round(sizel_cx / 2540.0, 3) if sizel_cx > 0 else 0.0
    h_in = round(sizel_cy / 2540.0, 3) if sizel_cy > 0 else 0.0
    return prog_id, user_name, w_in, h_in


def _extract_ole_via_idataobject():
    """Use COM OleGetClipboard + IDataObject to capture live Origin.Graph OLE2 bytes + EMF vector preview!"""
    ole32.OleInitialize(None)
    p_data_obj = ctypes.c_void_p()
    hr = ole32.OleGetClipboard(ctypes.byref(p_data_obj))
    if hr != 0 or not p_data_obj.value:
        return None, None, None, None, 0, 0

    try:
        vtbl = ctypes.cast(p_data_obj.value, ctypes.POINTER(ctypes.POINTER(ctypes.c_void_p))).contents
        get_data = ctypes.WINFUNCTYPE(ctypes.c_long, ctypes.c_void_p, ctypes.POINTER(FORMATETC), ctypes.POINTER(STGMEDIUM))(vtbl[3])
        get_data_here = ctypes.WINFUNCTYPE(ctypes.c_long, ctypes.c_void_p, ctypes.POINTER(FORMATETC), ctypes.POINTER(STGMEDIUM))(vtbl[4])

        # 1. Read Object Descriptor (ProgID & Name)
        obj_desc = None
        f_desc = FORMATETC(CF_OBJECT_DESCRIPTOR, None, DVASPECT_CONTENT, -1, TYMED_HGLOBAL)
        m_desc = STGMEDIUM()
        if get_data(p_data_obj.value, ctypes.byref(f_desc), ctypes.byref(m_desc)) == 0 and m_desc.data:
            try:
                obj_desc = _read_hglobal_bytes(m_desc.data)
            finally:
                ole32.ReleaseStgMedium(ctypes.byref(m_desc))

        # 2. Read native CF_ENHMETAFILE via TYMED_ENHMF directly from COM IDataObject (works with Origin95.Graph & OriginPro!)
        emf_bytes = None
        png_bytes = None
        w_px, h_px = 0, 0
        f_emf = FORMATETC(CF_ENHMETAFILE, None, DVASPECT_CONTENT, -1, TYMED_ENHMF)
        m_emf = STGMEDIUM()
        if get_data(p_data_obj.value, ctypes.byref(f_emf), ctypes.byref(m_emf)) == 0 and m_emf.data:
            try:
                h_emf = wintypes.HENHMETAFILE(m_emf.data)
                sz = gdi32.GetEnhMetaFileBits(h_emf, 0, None)
                if sz > 0:
                    buf = ctypes.create_string_buffer(sz)
                    if gdi32.GetEnhMetaFileBits(h_emf, sz, buf):
                        emf_bytes = buf.raw
                png_bytes, w_px, h_px = _render_emf_to_png(h_emf)
            finally:
                ole32.ReleaseStgMedium(ctypes.byref(m_emf))

        # 3. Read Embed Source / Embedded Object via TYMED_ISTORAGE into in-memory OLE2 docfile
        ole_bytes = None
        for cf in (CF_EMBED_SOURCE, CF_EMBEDDED_OBJECT):
            p_lb = ctypes.c_void_p()
            p_stg = ctypes.c_void_p()
            if ole32.CreateILockBytesOnHGlobal(None, True, ctypes.byref(p_lb)) != 0:
                continue
            try:
                mode = STGM_CREATE | STGM_READWRITE | STGM_SHARE_EXCLUSIVE
                if ole32.StgCreateDocfileOnILockBytes(p_lb.value, mode, 0, ctypes.byref(p_stg)) != 0:
                    continue
                try:
                    f_ole = FORMATETC(cf, None, DVASPECT_CONTENT, -1, TYMED_ISTORAGE)
                    m_ole = STGMEDIUM(TYMED_ISTORAGE, p_stg.value, None)
                    hr2 = get_data_here(p_data_obj.value, ctypes.byref(f_ole), ctypes.byref(m_ole))
                    if hr2 == 0:
                        # IStorage::Commit(0) -> vtable index 9
                        svtbl = ctypes.cast(p_stg.value, ctypes.POINTER(ctypes.POINTER(ctypes.c_void_p))).contents
                        commit_fn = ctypes.WINFUNCTYPE(ctypes.c_long, ctypes.c_void_p, wintypes.DWORD)(svtbl[9])
                        commit_fn(p_stg.value, 0)
                        h_mem = wintypes.HGLOBAL()
                        if ole32.GetHGlobalFromILockBytes(p_lb.value, ctypes.byref(h_mem)) == 0:
                            raw = _read_hglobal_bytes(h_mem)
                            if raw and raw[:8] == b"\xD0\xCF\x11\xE0\xA1\xB1\x1A\xE1":
                                ole_bytes = raw
                                break
                finally:
                    _com_release(p_stg.value)
            finally:
                _com_release(p_lb.value)

        return ole_bytes, obj_desc, emf_bytes, png_bytes, w_px, h_px
    finally:
        _com_release(p_data_obj.value)


def read_windows_clipboard_payload():
    """Read native OLE binary + EMF vector + HD PNG preview from Windows Clipboard."""
    ole_bytes, obj_desc, emf_bytes, png_bytes, w_px, h_px = _extract_ole_via_idataobject()
    prog_id, user_name, w_in, h_in = _parse_object_descriptor(obj_desc)

    if (not png_bytes or not emf_bytes):
        import time
        opened = False
        for _ in range(3):
            if user32.OpenClipboard(None):
                opened = True
                break
            time.sleep(0.03)
        if opened:
            try:
                # 1. Fallback native EMF vector (Origin's default high-res preview!) and render crisp PNG via GDI
                if not png_bytes and user32.IsClipboardFormatAvailable(CF_ENHMETAFILE):
                    h_emf = user32.GetClipboardData(CF_ENHMETAFILE)
                    if h_emf:
                        if not emf_bytes:
                            sz = gdi32.GetEnhMetaFileBits(h_emf, 0, None)
                            if sz > 0:
                                buf = ctypes.create_string_buffer(sz)
                                if gdi32.GetEnhMetaFileBits(h_emf, sz, buf):
                                    emf_bytes = buf.raw
                        png_bytes, w_px, h_px = _render_emf_to_png(h_emf)

                # 2. Fallback / prefer explicit PNG clipboard format if EMF wasn't rendered
                if not png_bytes and user32.IsClipboardFormatAvailable(CF_PNG):
                    h_png = user32.GetClipboardData(CF_PNG)
                    png_bytes = _read_hglobal_bytes(h_png)

                # 3. Fallback to CF_DIB (32/24-bit)
                if not png_bytes and user32.IsClipboardFormatAvailable(CF_DIB):
                    h_dib = user32.GetClipboardData(CF_DIB)
                    dib = _read_hglobal_bytes(h_dib)
                    if dib and len(dib) > 40:
                        hdr_sz, bw, bh, _pl, bpp, comp = struct.unpack_from("<IiiHHI", dib, 0)
                        if comp == 0 and bpp in (24, 32) and bw > 0 and abs(bh) > 0:
                            abs_h = abs(bh)
                            row_bytes = ((bw * bpp + 31) // 32) * 4
                            pix = dib[hdr_sz:]
                            if len(pix) >= row_bytes * abs_h:
                                rgba = bytearray(bw * abs_h * 4)
                                for y in range(abs_h):
                                    off = y * row_bytes
                                    for x in range(bw):
                                        si = off + x * (bpp // 8)
                                        di = (y * bw + x) * 4
                                        rgba[di] = pix[si]
                                        rgba[di + 1] = pix[si + 1]
                                        rgba[di + 2] = pix[si + 2]
                                        rgba[di + 3] = 255
                                png_bytes = _encode_png_rgba(bw, abs_h, bytes(rgba), flip_y=(bh > 0))
                                w_px, h_px = bw, abs_h
            finally:
                user32.CloseClipboard()

    return {
        "ok": True,
        "hasOle": bool(ole_bytes),
        "hasEmf": bool(emf_bytes),
        "hasPng": bool(png_bytes),
        "progId": prog_id or ("Origin.Graph" if ole_bytes else ""),
        "name": user_name or "Origin Graph",
        "widthIn": w_in,
        "heightIn": h_in,
        "wPx": w_px,
        "hPx": h_px,
        "oleBytesLen": len(ole_bytes) if ole_bytes else 0,
        "oleB64": base64.b64encode(ole_bytes).decode("ascii") if ole_bytes else "",
        "emfB64": base64.b64encode(emf_bytes).decode("ascii") if emf_bytes else "",
        "pngDataUrl": ("data:image/png;base64," + base64.b64encode(png_bytes).decode("ascii")) if png_bytes else "",
    }


class OriginBridgeHandler(http.server.BaseHTTPRequestHandler):
    def _send_cors(self, status=200, ctype="application/json"):
        self.send_response(status)
        self.send_header("Content-Type", ctype)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "*")
        self.send_header("Access-Control-Allow-Private-Network", "true")
        self.send_header("Cache-Control", "no-store")
        self.end_headers()

    def do_OPTIONS(self):
        self._send_cors(204, "text/plain")

    def do_GET(self):
        path = self.path.split("?", 1)[0]
        if path in ("/", "/status"):
            has_ole = bool(user32.IsClipboardFormatAvailable(CF_EMBED_SOURCE) or user32.IsClipboardFormatAvailable(CF_EMBEDDED_OBJECT))
            has_emf = bool(user32.IsClipboardFormatAvailable(CF_ENHMETAFILE))
            has_img = bool(has_emf or user32.IsClipboardFormatAvailable(CF_PNG) or user32.IsClipboardFormatAvailable(CF_DIB))
            self._send_cors(200)
            self.wfile.write(json.dumps({
                "ok": True,
                "app": "SKKU OriginPro OLE Bridge",
                "version": "1.0",
                "hasOle": has_ole,
                "hasEmf": has_emf,
                "hasImage": has_img,
            }).encode("utf-8"))
        elif path == "/clipboard":
            try:
                payload = read_windows_clipboard_payload()
                self._send_cors(200)
                self.wfile.write(json.dumps(payload).encode("utf-8"))
            except Exception as exc:
                self._send_cors(500)
                self.wfile.write(json.dumps({"ok": False, "error": str(exc)}).encode("utf-8"))
        else:
            self._send_cors(404)
            self.wfile.write(b'{"ok":false,"error":"not found"}')

    def log_message(self, fmt, *args):
        sys.stdout.write(f"[OriginBridge] {fmt % args}\n")
        sys.stdout.flush()


class ReusableHTTPServer(socketserver.TCPServer):
    allow_reuse_address = True


def main():
    print("=" * 68)
    print("  SKKU DOES Weekly Report — OriginPro Native OLE Clipboard Bridge")
    print(f"  Listening on http://{HOST}:{PORT}  (Press Ctrl+C to stop)")
    print("  Workflow: In OriginPro press Ctrl+J -> in Website click Paste Origin")
    print("=" * 68)
    with ReusableHTTPServer((HOST, PORT), OriginBridgeHandler) as httpd:
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print("\n[OriginBridge] Stopped cleanly.")


if __name__ == "__main__":
    main()
