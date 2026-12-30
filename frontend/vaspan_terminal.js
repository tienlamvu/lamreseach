// ============================================================================
// VaspAn — Ultra-Smooth Fullscreen Dual-Mode Local & Native OS Terminal (v401)
//   • True Viewport Fullscreen Mode (⛶ Fullscreen / Alt+Enter / F11 / Esc) + Native Fullscreen API
//   • Zero-Lag 60fps Engine: Incremental DOM append (no innerHTML thrash), instant non-blocking
//     directory scans (skips sequential getFile() unless ls -l), debounced background tree sync
//   • Space-Safe Real Paths: Clean root formatting (no /\/), unquoted `cd Folder With Spaces`,
//     smart Tab autocomplete, clickable Path Breadcrumbs, aligned multi-column `ls` grid
//   • Collapsible & Drag-Resizable File Inspector + Live Filter + Font Zoom (A-/A+) + Inline Editor
//   • Mode 1: 📁 Folder Shell (Browser FSA API read/write + Virtual Active Workspace)
//   • Mode 2: 🖥️ Native OS Shell Bridge (localhost:8766 PowerShell/CMD/Bash + VASP load/save)
// ============================================================================

(function (global) {
  "use strict";

  const HIST_KEY = "vaspan_term_history_v1";
  const BRIDGE_URL_KEY = "vaspan_term_bridge_url_v1";
  const BRIDGE_TOK_KEY = "vaspan_term_bridge_tok_v1";
  const FONT_SZ_KEY = "vaspan_term_font_px_v1";
  const PREFS_KEY = "vaspan_term_prefs_v1";
  const MAX_LINES = 700;

  const TERM_THEMES = {
    midnight: {
      name: "Midnight Slate", kind: "dark",
      bg: "#0b1120", bgElev: "#111827", bgSide: "#0f172a", bgDeep: "#020617", bgHover: "#1e293b",
      fg: "#e2e8f0", fgStrong: "#f8fafc", fgMuted: "#94a3b8", border: "#1e293b", borderSub: "#334155",
      prompt: "#34d399", dir: "#60a5fa", vasp: "#4ade80", accent: "#0f766e", accentHi: "#14b8a6",
      cyan: "#38bdf8", amber: "#fbbf24", red: "#f87171"
    },
    tokyo: {
      name: "Tokyo Night", kind: "dark",
      bg: "#1a1b26", bgElev: "#16161e", bgSide: "#1f2335", bgDeep: "#13141c", bgHover: "#292e42",
      fg: "#c0caf5", fgStrong: "#e0e8ff", fgMuted: "#7982a9", border: "#292e42", borderSub: "#3b4261",
      prompt: "#9ece6a", dir: "#7aa2f7", vasp: "#73daca", accent: "#3d59a1", accentHi: "#7aa2f7",
      cyan: "#7dcfff", amber: "#e0af68", red: "#f7768e"
    },
    dracula: {
      name: "Dracula Pro", kind: "dark",
      bg: "#1e1f29", bgElev: "#21222c", bgSide: "#252734", bgDeep: "#171820", bgHover: "#343746",
      fg: "#f8f8f2", fgStrong: "#ffffff", fgMuted: "#959ec2", border: "#343746", borderSub: "#44475a",
      prompt: "#50fa7b", dir: "#8be9fd", vasp: "#bd93f9", accent: "#6272a4", accentHi: "#bd93f9",
      cyan: "#8be9fd", amber: "#f1fa8c", red: "#ff5555"
    },
    monokai: {
      name: "Monokai Pro", kind: "dark",
      bg: "#22221e", bgElev: "#1d1d19", bgSide: "#272722", bgDeep: "#171714", bgHover: "#383830",
      fg: "#f8f8f2", fgStrong: "#ffffff", fgMuted: "#a59f85", border: "#383830", borderSub: "#49483e",
      prompt: "#a6e22e", dir: "#66d9ef", vasp: "#fd971f", accent: "#75715e", accentHi: "#a6e22e",
      cyan: "#66d9ef", amber: "#e6db74", red: "#f92672"
    },
    nord: {
      name: "Nord Frost", kind: "dark",
      bg: "#242933", bgElev: "#2e3440", bgSide: "#292f3b", bgDeep: "#1d222b", bgHover: "#3b4252",
      fg: "#e5e9f0", fgStrong: "#eceff4", fgMuted: "#9aa5ba", border: "#3b4252", borderSub: "#4c566a",
      prompt: "#a3be8c", dir: "#88c0d0", vasp: "#8fbcbb", accent: "#5e81ac", accentHi: "#88c0d0",
      cyan: "#88c0d0", amber: "#ebcb8b", red: "#bf616a"
    },
    solarized: {
      name: "Solarized Dark", kind: "dark",
      bg: "#002b36", bgElev: "#073642", bgSide: "#04303b", bgDeep: "#00212b", bgHover: "#0e4756",
      fg: "#93a1a1", fgStrong: "#eee8d5", fgMuted: "#657b83", border: "#0b4150", borderSub: "#175464",
      prompt: "#859900", dir: "#268bd2", vasp: "#2aa198", accent: "#2aa198", accentHi: "#35bdb2",
      cyan: "#2aa198", amber: "#b58900", red: "#dc322f"
    },
    matrix: {
      name: "Phosphor Matrix", kind: "dark",
      bg: "#050b07", bgElev: "#09130c", bgSide: "#07100a", bgDeep: "#020603", bgHover: "#102417",
      fg: "#bbf7d0", fgStrong: "#dcfce7", fgMuted: "#4ade80", border: "#14331f", borderSub: "#1e4d2f",
      prompt: "#22c55e", dir: "#4ade80", vasp: "#86efac", accent: "#15803d", accentHi: "#22c55e",
      cyan: "#34d399", amber: "#bef264", red: "#f87171"
    },
    paper: {
      name: "Academic Light", kind: "light",
      bg: "#faf8f5", bgElev: "#f1ece4", bgSide: "#f5f0e8", bgDeep: "#ffffff", bgHover: "#e7dfd3",
      fg: "#1e293b", fgStrong: "#0f172a", fgMuted: "#64748b", border: "#ddd3c5", borderSub: "#c9bba7",
      prompt: "#0f766e", dir: "#1d4ed8", vasp: "#15803d", accent: "#0f766e", accentHi: "#0d9488",
      cyan: "#0369a1", amber: "#b45309", red: "#b91c1c"
    }
  };

  const TERM_FONTS = [
    { id: "consolas", label: "Consolas (Windows Classic)", css: 'Consolas, "Courier New", monospace' },
    { id: "cascadia", label: "Cascadia Code / Mono", css: '"Cascadia Code", "Cascadia Mono", Consolas, monospace' },
    { id: "jetbrains", label: "JetBrains Mono", css: '"JetBrains Mono", "Fira Code", Consolas, monospace' },
    { id: "fira", label: "Fira Code", css: '"Fira Code", Consolas, monospace' },
    { id: "source", label: "Source Code Pro / Menlo", css: '"Source Code Pro", Menlo, Monaco, Consolas, monospace' },
    { id: "ubuntu", label: "Ubuntu Mono / DejaVu", css: '"Ubuntu Mono", "DejaVu Sans Mono", Consolas, monospace' },
    { id: "courier", label: "Courier New (Classic)", css: '"Courier New", Courier, monospace' }
  ];

  const DEFAULT_PREFS = {
    theme: "midnight",
    customColors: {}, // { bg, fg, prompt, dir, vasp }
    fontId: "consolas",
    fontSizePx: 12.5,
    fontWeight: 400,
    lineHeight: 1.52,
    letterSpacing: "0em",
    wordWrap: true,
    showQuickCmds: true,
    showTimestamps: false,
    showFileSizes: true,
    promptStyle: "compact", // compact | full | minimal
    lsLayout: "grid", // grid | list
    caretStyle: "bar" // bar | block | underline
  };

  const ALL_BUILTINS = [
    "help", "clear", "cls", "pwd", "ls", "ll", "l", "la", "dir", "cd", "tree", "find",
    "cat", "head", "tail", "wc", "grep", "stat", "edit",
    "mkdir", "touch", "cp", "mv", "rm", "echo",
    "mount", "roots", "drives", "bridge", "disconnect", "history", "vasp", "open", "fullscreen", "settings"
  ];
  const VASP_SUBCMDS = ["load", "save", "status", "summary", "grep-e", "forces", "mag", "check", "export", "help"];

  const STATE = {
    mode: "fsa", // "fsa" | "bridge"
    fsaRootId: null,
    fsaPath: [],
    fsaEntriesCache: { dirs: [], files: [], key: "" },

    bridgeUrl: "http://127.0.0.1:8766",
    bridgeToken: "",
    bridgeConnected: false,
    bridgeInfo: null,
    bridgeShell: "auto",
    bridgeCwd: "",
    bridgeListing: { cwd: "", parent: "", drives: [], dirs: [], files: [] },
    bridgePanelOpen: false,

    // UI & Layout state
    fullscreen: false,
    sidebarOpen: true,
    sidebarWidth: 268,
    chipsOpen: true,
    fontSizePx: 12.5,
    filterQuery: "",
    settingsOpen: false,
    prefs: { ...DEFAULT_PREFS, customColors: {} },

    // Runtime & Incremental Output Buffer
    running: false,
    lines: [], // [{ html }]
    _fullRenderedCount: 0,
    _miniRenderedCount: 0,
    _scrollRaf: 0,
    _treeRefreshTimer: 0,
    history: [],
    histCursor: -1,
    editor: { open: false, name: "", path: "", content: "", source: "fsa", readOnly: false }
  };

  try {
    const h = JSON.parse(localStorage.getItem(HIST_KEY) || "[]");
    if (Array.isArray(h)) STATE.history = h.slice(-200);
    const u = localStorage.getItem(BRIDGE_URL_KEY);
    if (u && /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/i.test(u.trim())) STATE.bridgeUrl = u.trim();
    const t = sessionStorage.getItem(BRIDGE_TOK_KEY);
    if (t) STATE.bridgeToken = t;
    const savedPrefs = JSON.parse(localStorage.getItem(PREFS_KEY) || "null");
    if (savedPrefs && typeof savedPrefs === "object") {
      STATE.prefs = { ...DEFAULT_PREFS, ...savedPrefs, customColors: { ...(savedPrefs.customColors || {}) } };
      if (!TERM_THEMES[STATE.prefs.theme]) STATE.prefs.theme = "midnight";
      STATE.fontSizePx = Math.max(10.5, Math.min(20, Number(STATE.prefs.fontSizePx) || 12.5));
    } else {
      const fz = parseFloat(localStorage.getItem(FONT_SZ_KEY));
      if (Number.isFinite(fz) && fz >= 10.5 && fz <= 20) { STATE.fontSizePx = fz; STATE.prefs.fontSizePx = fz; }
    }
  } catch (_) {}

  function savePrefs() {
    try {
      STATE.prefs.fontSizePx = STATE.fontSizePx;
      localStorage.setItem(PREFS_KEY, JSON.stringify(STATE.prefs));
      localStorage.setItem(FONT_SZ_KEY, String(STATE.fontSizePx));
    } catch (_) {}
  }

  function _esc(s) {
    return String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function _escJs(s) {
    return String(s ?? "").replace(/\\/g, "\\\\").replace(/'/g, "\\'").replace(/\r|\n/g, "");
  }

  function _fmtSize(n) {
    if (n == null || n < 0) return "";
    const v = Number(n) || 0;
    if (v < 1024) return `${v} B`;
    if (v < 1024 * 1024) return `${(v / 1024).toFixed(1)} KB`;
    return `${(v / (1024 * 1024)).toFixed(2)} MB`;
  }

  function _toast(msg, type = "info") {
    if (typeof global.showToast === "function") global.showToast(msg, type);
  }

  function _cleanRootLabel(name) {
    const s = String(name || "").replace(/^[/\\]+|[/\\]+$/g, "").trim();
    return s || "Drive Root";
  }

  function _isDriveSlashRoot(name) {
    return !String(name || "").replace(/^[/\\]+|[/\\]+$/g, "").trim();
  }

  function _scheduleTreeRefresh() {
    if (STATE._treeRefreshTimer) clearTimeout(STATE._treeRefreshTimer);
    STATE._treeRefreshTimer = setTimeout(() => {
      STATE._treeRefreshTimer = 0;
      global.VASPAN_TREE?.refreshActiveRoots?.();
    }, 400);
  }

  // ---- ANSI Escape Color Renderer ----
  const ANSI_COLORS = {
    30: "#475569", 31: "#f87171", 32: "#4ade80", 33: "#facc15",
    34: "#60a5fa", 35: "#c084fc", 36: "#22d3ee", 37: "#e2e8f0",
    90: "#94a3b8", 91: "#fca5a5", 92: "#86efac", 93: "#fde047",
    94: "#93c5fd", 95: "#d8b4fe", 96: "#67e8f9", 97: "#ffffff"
  };

  function ansiToHtml(text) {
    const raw = String(text ?? "");
    const cleaned = raw.replace(/\x1b\][^\x07]*\x07/g, "").replace(/\r\n/g, "\n").replace(/\r/g, "");
    const parts = cleaned.split(/(\x1b\[[0-9;]*m)/);
    let fg = null, bold = false;
    let out = "";
    for (const part of parts) {
      const m = part.match(/^\x1b\[([0-9;]*)m$/);
      if (m) {
        const codes = (m[1] || "0").split(";").map(c => parseInt(c, 10) || 0);
        for (const c of codes) {
          if (c === 0) { fg = null; bold = false; }
          else if (c === 1) bold = true;
          else if (c === 22) bold = false;
          else if (c === 39) fg = null;
          else if (ANSI_COLORS[c]) fg = ANSI_COLORS[c];
        }
      } else if (part) {
        const esc = _esc(part);
        if (fg || bold) {
          out += `<span style="${fg ? `color:${fg};` : ""}${bold ? "font-weight:700;" : ""}">${esc}</span>`;
        } else {
          out += esc;
        }
      }
    }
    return out;
  }

  // ---- Zero-Lag Incremental DOM Output Engine ----
  function _scheduleScroll() {
    if (STATE._scrollRaf) return;
    STATE._scrollRaf = requestAnimationFrame(() => {
      STATE._scrollRaf = 0;
      const fullEl = document.getElementById("vaspan-term-output-full");
      if (fullEl && fullEl.offsetParent !== null) fullEl.scrollTop = fullEl.scrollHeight;
      const miniEl = document.getElementById("vaspan-term-output-mini");
      if (miniEl && miniEl.offsetParent !== null) miniEl.scrollTop = miniEl.scrollHeight;
    });
  }

  function _appendNodeIncremental(containerId, html) {
    const el = document.getElementById(containerId);
    if (!el || el.offsetParent === null) return false;
    const div = document.createElement("div");
    div.className = "vt-line";
    div.innerHTML = html;
    el.appendChild(div);
    while (el.childElementCount > MAX_LINES) el.removeChild(el.firstElementChild);
    return true;
  }

  function _syncContainerFully(containerId) {
    const el = document.getElementById(containerId);
    if (!el) return;
    const frag = document.createDocumentFragment();
    for (let i = 0; i < STATE.lines.length; i++) {
      const div = document.createElement("div");
      div.className = "vt-line";
      div.innerHTML = STATE.lines[i].html;
      frag.appendChild(div);
    }
    el.textContent = "";
    el.appendChild(frag);
    el.scrollTop = el.scrollHeight;
  }

  function appendOutputHtml(html) {
    STATE.lines.push({ html });
    if (STATE.lines.length > MAX_LINES) STATE.lines.splice(0, STATE.lines.length - MAX_LINES);
    const didFull = _appendNodeIncremental("vaspan-term-output-full", html);
    const didMini = _appendNodeIncremental("vaspan-term-output-mini", html);
    if (didFull) STATE._fullRenderedCount = STATE.lines.length;
    if (didMini) STATE._miniRenderedCount = STATE.lines.length;
    _scheduleScroll();
  }

  function clearOutputDom() {
    STATE.lines = [];
    STATE._fullRenderedCount = 0;
    STATE._miniRenderedCount = 0;
    ["vaspan-term-output-full", "vaspan-term-output-mini"].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.textContent = "";
    });
  }

  function ensureOutputSynced(which = "both") {
    if ((which === "both" || which === "full") && STATE._fullRenderedCount !== STATE.lines.length) {
      _syncContainerFully("vaspan-term-output-full");
      STATE._fullRenderedCount = STATE.lines.length;
    }
    if ((which === "both" || which === "mini") && STATE._miniRenderedCount !== STATE.lines.length) {
      _syncContainerFully("vaspan-term-output-mini");
      STATE._miniRenderedCount = STATE.lines.length;
    }
  }

  function printText(text, cls = "") {
    const body = ansiToHtml(text);
    appendOutputHtml(cls ? `<span class="${cls}">${body}</span>` : body);
  }
  function printInfo(t) { printText(t, "vt-c-cyan"); }
  function printOk(t) { printText(t, "vt-c-green"); }
  function printWarn(t) { printText(t, "vt-c-amber"); }
  function printErr(t) { printText(t, "vt-c-red"); }

  // ---- Clean Path & Compact Prompt Formatting (fixes /\/ & deep path overflow!) ----
  function getFsaRootNode() {
    const roots = global.VASPAN_TREE?.STATE?.roots || [];
    if (!roots.length) return null;
    if (STATE.fsaRootId) {
      const found = roots.find(r => r.id === STATE.fsaRootId);
      if (found) return found;
    }
    STATE.fsaRootId = roots[0].id;
    STATE.fsaPath = [];
    return roots[0];
  }

  function getFsaPwdString() {
    const root = getFsaRootNode();
    if (!root) return "~/active-workspace";
    const segs = [];
    if (!_isDriveSlashRoot(root.name)) segs.push(_cleanRootLabel(root.name));
    STATE.fsaPath.forEach(p => { if (p) segs.push(p); });
    return "/" + segs.join("/");
  }

  function compactPathForPrompt(fullPath, maxLen = 34) {
    const p = String(fullPath || "~");
    if (p.length <= maxLen) return p;
    const isWin = p.includes("\\") && !p.startsWith("/");
    const sep = isWin ? "\\" : "/";
    const parts = p.split(sep).filter(Boolean);
    if (parts.length <= 2) return p.slice(0, maxLen - 1) + "…";
    const tail2 = parts.slice(-2).join(sep);
    if (tail2.length + 4 <= maxLen) return `…${sep}${tail2}`;
    const tail1 = parts[parts.length - 1];
    return `…${sep}${tail1.length > maxLen - 3 ? tail1.slice(0, maxLen - 4) + "…" : tail1}`;
  }

  function getPromptLabel(compact = true) {
    const pStyle = STATE.prefs?.promptStyle || "compact";
    if (pStyle === "minimal") return (STATE.mode === "bridge" && STATE.bridgeInfo?.os === "nt") ? "PS>" : "$";
    const useCompact = compact && pStyle !== "full";
    if (STATE.mode === "bridge" && STATE.bridgeConnected) {
      const cwd = STATE.bridgeCwd || STATE.bridgeInfo?.cwd || "~";
      const shown = useCompact ? compactPathForPrompt(cwd, 32) : cwd;
      const isWin = STATE.bridgeInfo?.os === "nt";
      return isWin ? `PS ${shown}>` : `${STATE.bridgeInfo?.user || "user"}:${shown}$`;
    }
    const pwd = getFsaPwdString();
    const shown = useCompact ? compactPathForPrompt(pwd, 32) : pwd;
    return `vaspan:${shown}$`;
  }

  // ---- FSA Directory Resolution & Instant Non-Blocking Listing ----
  async function resolveFsaDir(pathParts = STATE.fsaPath) {
    const root = getFsaRootNode();
    if (!root) return { kind: "virtual", name: "active-workspace", pathParts: [] };

    if (root.sourceType === "fsa" && root.dirHandle) {
      if (root.needsPermission && typeof root.dirHandle.requestPermission === "function") {
        const perm = await root.dirHandle.requestPermission({ mode: "readwrite" })
          .catch(() => root.dirHandle.requestPermission({ mode: "read" }));
        if (perm === "granted") root.needsPermission = false;
        else throw new Error("Permission needed on mounted root. Click 'Reconnect' in the sidebar or re-mount folder.");
      }
      let h = root.dirHandle;
      for (const seg of pathParts) {
        try {
          h = await h.getDirectoryHandle(seg);
        } catch (_) {
          // Case-insensitive fallback lookup
          let matched = null;
          const low = seg.toLowerCase();
          for await (const [nm, ch] of h.entries()) {
            if (ch.kind === "directory" && nm.toLowerCase() === low) { matched = ch; break; }
          }
          if (!matched) throw new Error(`No such directory: ${seg}`);
          h = matched;
        }
      }
      return { kind: "fsa", handle: h, root, pathParts: [...pathParts] };
    }

    let cur = root;
    for (const seg of pathParts) {
      const nxt = (cur.subfolders || []).find(s => s.name === seg)
        || (cur.subfolders || []).find(s => s.name.toLowerCase() === seg.toLowerCase());
      if (!nxt) throw new Error(`No such directory: ${seg}`);
      cur = nxt;
    }
    return { kind: "fallback", node: cur, root, pathParts: [...pathParts] };
  }

  function normalizePosixPath(baseParts, rawArg) {
    const arg = String(rawArg || "").trim().replace(/\\/g, "/");
    if (!arg || arg === ".") return [...baseParts];
    if (arg === "~" || arg === "/") return [];
    const segs = arg.startsWith("/") ? arg.slice(1).split("/") : [...baseParts, ...arg.split("/")];
    const root = getFsaRootNode();
    if (arg.startsWith("/") && root && !_isDriveSlashRoot(root.name) && segs[0] === _cleanRootLabel(root.name)) {
      segs.shift();
    }
    const out = [];
    for (const s of segs) {
      if (!s || s === ".") continue;
      if (s === "..") out.pop();
      else out.push(s);
    }
    return out;
  }

  function getVirtualActiveFilesMap() {
    const map = {};
    const app = global.VASPAN_APP;
    if (app && typeof app.getGeneratedFileMap === "function") Object.assign(map, app.getGeneratedFileMap());
    const rawFiles = app?.state?.dataset?.files || {};
    Object.entries(rawFiles).forEach(([k, v]) => { if (typeof v === "string") map[k] = v; });
    return map;
  }

  function _isVaspNameLocal(fname) {
    const low = String(fname || "").toLowerCase();
    return /^(poscar|contcar|incar|kpoints|potcar|oszicar|outcar|eigenval|procar|doscar|locpot|chgcar|parchg|elfcar|xdatcar|vasprun|acf\.dat|total_dos\.dat|submit\.sh|run\.sh)/i.test(low)
      || /\.(vasp|cif|cell|xsd|xyz|xml|yaml|sh|slurm|pbs|dat|csv|txt|json)$/i.test(low);
  }

  // Fast non-blocking directory listing: skips sequential handle.getFile() unless needStats=true!
  async function listFsaDir(pathParts = STATE.fsaPath, opts = {}) {
    const needStats = !!opts.needStats;
    const target = await resolveFsaDir(pathParts);
    const dirs = [], files = [];
    if (target.kind === "virtual") {
      const vmap = getVirtualActiveFilesMap();
      Object.entries(vmap).forEach(([name, text]) => {
        files.push({ name, size: new Blob([text]).size, mtime: Date.now(), isVasp: true, virtualText: text });
      });
    } else if (target.kind === "fsa") {
      for await (const [name, handle] of target.handle.entries()) {
        if (handle.kind === "directory") {
          dirs.push({ name, handle });
        } else {
          files.push({ name, handle, size: null, mtime: 0, isVasp: _isVaspNameLocal(name) });
        }
      }
      // Only fetch file stats in parallel batches of 16 when explicitly requested (ls -l) or small folder <= 40 files
      if (needStats || files.length <= 40) {
        const chunk = 16;
        for (let i = 0; i < files.length; i += chunk) {
          await Promise.all(files.slice(i, i + chunk).map(async f => {
            try {
              const fo = await f.handle.getFile();
              f.size = fo.size;
              f.mtime = fo.lastModified;
            } catch (_) {}
          }));
        }
      }
    } else if (target.kind === "fallback") {
      (target.node.subfolders || []).forEach(sf => dirs.push({ name: sf.name, node: sf }));
      (target.node.files || []).forEach(f => files.push({
        name: f.name, fileObj: f.fileObj, size: f.size || (f.fileObj?.size || 0),
        mtime: f.fileObj?.lastModified || 0, isVasp: _isVaspNameLocal(f.name)
      }));
    }
    dirs.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" }));
    files.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" }));
    if (pathParts === STATE.fsaPath) {
      STATE.fsaEntriesCache = { dirs, files, key: getFsaPwdString() };
    }
    return { target, dirs, files };
  }

  async function readFsaFileText(argPath, maxBytes = 4 * 1024 * 1024) {
    const parts = normalizePosixPath(STATE.fsaPath, argPath);
    if (!parts.length) throw new Error("Path is a directory.");
    const fname = parts.pop();
    const { target, files } = await listFsaDir(parts, { needStats: false });
    const entry = files.find(f => f.name === fname) || files.find(f => f.name.toLowerCase() === fname.toLowerCase());
    if (!entry) throw new Error(`No such file: ${argPath}`);
    if (target.kind === "virtual") return { name: entry.name, text: entry.virtualText || "", size: entry.size };
    const fObj = entry.fileObj || (entry.handle ? await entry.handle.getFile() : null);
    if (!fObj) throw new Error(`Cannot open file: ${argPath}`);
    if (fObj.size > maxBytes) {
      return { name: entry.name, text: await fObj.slice(0, maxBytes).text(), size: fObj.size, truncated: true };
    }
    return { name: entry.name, text: await fObj.text(), size: fObj.size, truncated: false };
  }

  async function writeFsaFileText(argPath, content, append = false) {
    const parts = normalizePosixPath(STATE.fsaPath, argPath);
    if (!parts.length) throw new Error("Invalid file name.");
    const fname = parts.pop();
    const target = await resolveFsaDir(parts);
    if (target.kind !== "fsa") {
      throw new Error("Write requires a mounted local folder (Chrome/Edge) or Native OS Bridge.");
    }
    if (typeof target.handle.requestPermission === "function") {
      const perm = await target.handle.requestPermission({ mode: "readwrite" });
      if (perm !== "granted") throw new Error("Write permission denied by browser.");
    }
    let finalText = String(content ?? "");
    if (append) {
      try {
        const oldH = await target.handle.getFileHandle(fname);
        const oldTxt = await (await oldH.getFile()).text();
        finalText = oldTxt + (oldTxt && !oldTxt.endsWith("\n") ? "\n" : "") + finalText;
      } catch (_) {}
    }
    const fh = await target.handle.getFileHandle(fname, { create: true });
    const wr = await fh.createWritable();
    await wr.write(finalText);
    await wr.close();
    _scheduleTreeRefresh();
    return fname;
  }

  // ---- Command Tokenizer, Pipes & Chaining ----
  function tokenize(str) {
    const tokens = [];
    let cur = "", quote = null;
    for (let i = 0; i < str.length; i++) {
      const ch = str[i];
      if (quote) {
        if (ch === quote) quote = null;
        else if (ch === "\\" && quote === '"' && i + 1 < str.length) cur += str[++i];
        else cur += ch;
      } else if (ch === '"' || ch === "'") {
        quote = ch;
      } else if (/\s/.test(ch)) {
        if (cur) { tokens.push(cur); cur = ""; }
      } else {
        cur += ch;
      }
    }
    if (cur) tokens.push(cur);
    return tokens;
  }

  function splitChainedCommands(line) {
    const out = [];
    let cur = "", quote = null;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (quote) {
        if (ch === quote) quote = null;
        cur += ch;
      } else if (ch === '"' || ch === "'") {
        quote = ch; cur += ch;
      } else if (ch === ";") {
        if (cur.trim()) out.push({ cmd: cur.trim(), op: ";" });
        cur = "";
      } else if (ch === "&" && line[i + 1] === "&") {
        if (cur.trim()) out.push({ cmd: cur.trim(), op: "&&" });
        cur = ""; i++;
      } else {
        cur += ch;
      }
    }
    if (cur.trim()) out.push({ cmd: cur.trim(), op: "" });
    return out;
  }

  function splitPipes(cmd) {
    const segs = [];
    let cur = "", quote = null;
    for (let i = 0; i < cmd.length; i++) {
      const ch = cmd[i];
      if (quote) {
        if (ch === quote) quote = null;
        cur += ch;
      } else if (ch === '"' || ch === "'") {
        quote = ch; cur += ch;
      } else if (ch === "|") {
        segs.push(cur.trim()); cur = "";
      } else {
        cur += ch;
      }
    }
    if (cur.trim()) segs.push(cur.trim());
    return segs;
  }

  // ---- Native OS Bridge Client ----
  async function bridgeFetch(endpoint, opts = {}) {
    const url = `${STATE.bridgeUrl.replace(/\/+$/, "")}${endpoint}`;
    const headers = { "Content-Type": "application/json" };
    if (STATE.bridgeToken) headers["X-VaspAn-Token"] = STATE.bridgeToken;
    const resp = await fetch(url, {
      method: opts.method || "POST",
      headers,
      body: opts.method === "GET" ? undefined : JSON.stringify(opts.body || {})
    });
    const data = await resp.json().catch(() => ({ ok: false, error: `HTTP ${resp.status}` }));
    if (!resp.ok || data.ok === false) throw new Error(data.error || `Bridge HTTP ${resp.status}`);
    return data;
  }

  async function probeBridgeStatus() {
    try { return await bridgeFetch("/status", { method: "GET" }); }
    catch (_) { return null; }
  }

  async function connectBridge(urlOverride, tokenOverride) {
    if (urlOverride != null) STATE.bridgeUrl = String(urlOverride).trim() || "http://127.0.0.1:8766";
    if (tokenOverride != null) STATE.bridgeToken = String(tokenOverride).trim();
    const urlIn = document.getElementById("vaspan-bridge-url-in");
    const tokIn = document.getElementById("vaspan-bridge-tok-in");
    if (urlIn && urlOverride == null) STATE.bridgeUrl = urlIn.value.trim() || STATE.bridgeUrl;
    if (tokIn && tokenOverride == null) STATE.bridgeToken = tokIn.value.trim();

    if (!/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/i.test(STATE.bridgeUrl)) {
      printErr("Security policy: Bridge URL must be localhost (http://127.0.0.1:8766).");
      _toast("Bridge URL must be http://127.0.0.1:<port>", "error");
      return false;
    }
    try {
      localStorage.setItem(BRIDGE_URL_KEY, STATE.bridgeUrl);
      if (STATE.bridgeToken) sessionStorage.setItem(BRIDGE_TOK_KEY, STATE.bridgeToken);
    } catch (_) {}

    try {
      const info = await bridgeFetch("/auth", { body: {} });
      STATE.bridgeConnected = true;
      STATE.bridgeInfo = info;
      STATE.bridgeCwd = info.cwd;
      STATE.mode = "bridge";
      STATE.bridgePanelOpen = false;
      printOk(`✓ Connected to Native OS Bridge (${info.user}@${info.hostname} · ${info.system} ${info.shell})`);
      printInfo(`  Working Directory: ${info.cwd}  |  Drives: ${(info.drives || []).join(" ")}`);
      _toast(`Connected to Native OS Terminal (${info.cwd})`, "success");
      await refreshFileInspector();
      syncTerminalChrome();
      return true;
    } catch (e) {
      STATE.bridgeConnected = false;
      printErr(`Bridge connection failed: ${e.message}`);
      printWarn("  → Launch start_vaspan_terminal_bridge.bat (or `python vaspan_terminal_bridge.py`) and paste the VA-XXXX-XXXX token.");
      STATE.bridgePanelOpen = true;
      syncTerminalChrome();
      return false;
    }
  }

  function disconnectBridge(opts = {}) {
    const wasConnected = STATE.bridgeConnected;
    const prevHost = STATE.bridgeInfo ? `${STATE.bridgeInfo.user || ""}@${STATE.bridgeInfo.hostname || ""}` : STATE.bridgeUrl;
    if (wasConnected && STATE.running) {
      killBridgeProcess().catch(() => {});
    }
    STATE.bridgeConnected = false;
    STATE.bridgeInfo = null;
    STATE.bridgeCwd = "";
    STATE.bridgeListing = { cwd: "", parent: "", drives: [], dirs: [], files: [] };
    STATE.bridgePanelOpen = Boolean(opts.openPanel);
    if (!opts.keepToken) {
      STATE.bridgeToken = "";
      try { sessionStorage.removeItem(BRIDGE_TOK_KEY); } catch (_) {}
      const tokIn = document.getElementById("vaspan-bridge-tok-in");
      if (tokIn) tokIn.value = "";
    }
    STATE.mode = opts.stayInBridgeMode ? "bridge" : "fsa";
    STATE.running = false;
    if (wasConnected) {
      printWarn(`⏏ Disconnected from Native OS Bridge (${prevHost}).${STATE.mode === "fsa" ? " Switched back to Browser Folder Shell." : ""}`);
      _toast("⏏ Disconnected from Native OS Bridge", "info");
    } else {
      printInfo("Native OS Bridge is already disconnected.");
    }
    syncTerminalChrome();
    refreshFileInspector();
  }

  async function shutdownBridgeServer() {
    if (!STATE.bridgeConnected) {
      _toast("Native OS Bridge is not connected.", "info");
      return;
    }
    try {
      await bridgeFetch("/shutdown", { body: {} });
      printWarn("⏻ Sent shutdown signal to local Native OS Bridge server.");
      disconnectBridge({ stayInBridgeMode: false });
      _toast("⏻ Local OS Bridge server stopped & disconnected", "success");
    } catch (e) {
      disconnectBridge({ stayInBridgeMode: false });
      printWarn(`Disconnected browser session. (Local script could not be stopped remotely: ${e.message} — press Ctrl+C in its console window or update vaspan_terminal_bridge.py.)`);
      _toast("Disconnected from browser (close local bridge window if still running)", "info");
    }
  }

  function toggleBridgePanel() {
    if (STATE.mode !== "bridge") return;
    STATE.bridgePanelOpen = !STATE.bridgePanelOpen;
    syncTerminalChrome();
  }

  async function killBridgeProcess() {
    if (!STATE.bridgeConnected) return;
    try {
      const res = await bridgeFetch("/kill", { body: {} });
      if (res.killed) printWarn("^C Process terminated.");
    } catch (e) { printErr(`Kill error: ${e.message}`); }
  }

  // ---- VASP Workbench Sync Helpers ----
  async function loadCurrentDirIntoVaspAn(targetArg = "") {
    const app = global.VASPAN_APP;
    if (!app) { printErr("VaspAn workbench not initialized."); return; }

    if (STATE.mode === "bridge" && STATE.bridgeConnected) {
      printInfo(`⏳ Scanning VASP files from OS directory ${targetArg || STATE.bridgeCwd}...`);
      const res = await bridgeFetch("/load-vasp", { body: { path: targetArg || STATE.bridgeCwd } });
      if (!res.files || !res.files.length) { printWarn(`No VASP files found in ${res.relPath}`); return; }
      app.loadFolderFilesIntoWorkbench({
        folderId: `os_${Date.now().toString(36)}`,
        folderName: res.folderName,
        relPath: res.relPath,
        dirHandle: null,
        files: res.files
      });
      printOk(`✓ Loaded ${res.files.length} VASP file(s) from ${res.relPath} into VaspAn 3D Viewer & Analyzers!`);
      printText(`  Files: ${res.files.map(f => f.name).join(", ")}`, "vt-c-dim");
      return;
    }

    const parts = targetArg ? normalizePosixPath(STATE.fsaPath, targetArg) : STATE.fsaPath;
    const { target, files } = await listFsaDir(parts, { needStats: false });
    if (target.kind === "virtual") {
      printInfo("Active VaspAn workspace is already loaded. Mount a real folder (`mount`) to load from disk.");
      return;
    }
    const loaded = [];
    for (const f of files) {
      if (!f.isVasp) continue;
      if (/^(wavecar|chg)$/i.test(f.name)) continue;
      try {
        const fObj = f.fileObj || (f.handle ? await f.handle.getFile() : null);
        if (!fObj || fObj.size > 48 * 1024 * 1024) continue;
        loaded.push({ name: f.name, text: await fObj.text(), size: fObj.size });
      } catch (_) {}
    }
    const cleanRel = [(_isDriveSlashRoot(target.root.name) ? "" : _cleanRootLabel(target.root.name)), ...parts].filter(Boolean).join("/");
    if (!loaded.length) { printWarn(`No readable VASP/structure files found in /${cleanRel}`); return; }
    const folderName = parts.length ? parts[parts.length - 1] : _cleanRootLabel(target.root.name);
    app.loadFolderFilesIntoWorkbench({
      folderId: `term_${Date.now().toString(36)}`,
      folderName,
      relPath: cleanRel || folderName,
      dirHandle: target.handle || null,
      files: loaded
    });
    printOk(`✓ Loaded ${loaded.length} file(s) from /${cleanRel} into VaspAn!`);
    printText(`  Files: ${loaded.map(f => f.name).join(", ")}`, "vt-c-dim");
  }

  async function saveVaspInputsToCurrentDir() {
    const app = global.VASPAN_APP;
    if (!app || typeof app.getGeneratedFileMap !== "function") { printErr("VaspAn Input Generator unavailable."); return; }
    const fileMap = app.getGeneratedFileMap();
    if (!Object.keys(fileMap).length) { printWarn("No active structure to export."); return; }

    if (STATE.mode === "bridge" && STATE.bridgeConnected) {
      const res = await bridgeFetch("/write-files", { body: { path: STATE.bridgeCwd, files: fileMap } });
      printOk(`✓ Wrote ${res.written.length} VASP file(s) to ${res.path}: ${res.written.join(", ")}`);
      _toast(`Saved ${res.written.join(", ")} to ${res.path}`, "success");
      await refreshFileInspector();
      return;
    }
    const target = await resolveFsaDir(STATE.fsaPath);
    if (target.kind !== "fsa") {
      printWarn("No writable folder mounted. Click '📂 Mount' (Chrome/Edge) or connect Native OS Bridge.");
      return;
    }
    if (typeof target.handle.requestPermission === "function") {
      const perm = await target.handle.requestPermission({ mode: "readwrite" });
      if (perm !== "granted") { printErr("Browser denied write permission."); return; }
    }
    const written = [];
    for (const [fname, content] of Object.entries(fileMap)) {
      const fh = await target.handle.getFileHandle(fname, { create: true });
      const wr = await fh.createWritable();
      await wr.write(content);
      await wr.close();
      written.push(fname);
    }
    printOk(`✓ Wrote ${written.length} VASP file(s) to ${getFsaPwdString()}: ${written.join(", ")}`);
    _toast(`Saved ${written.join(", ")} to ${getFsaPwdString()}`, "success");
    _scheduleTreeRefresh();
    await refreshFileInspector();
  }

  async function readFileFromActiveMode(fname) {
    if (STATE.mode === "bridge" && STATE.bridgeConnected) {
      const res = await bridgeFetch("/read-file", { body: { path: fname } });
      return { name: res.name, path: res.path, text: res.text, size: res.size, truncated: res.truncated };
    }
    const res = await readFsaFileText(fname);
    return { name: res.name, path: fname, text: res.text, size: res.size, truncated: res.truncated };
  }

  async function runVaspSubcommand(sub, restArgs) {
    const P = global.VASPAN_PARSERS;
    const S = global.VASPAN_STRUCT;
    const app = global.VASPAN_APP;
    const s = (sub || "status").toLowerCase();

    if (s === "load" || s === "open") {
      await loadCurrentDirIntoVaspAn(restArgs.join(" ") || "");
      return "";
    }
    if (s === "save") { await saveVaspInputsToCurrentDir(); return ""; }
    if (s === "export") { app?.exportZipPack(); return "Triggered VASP Input Pack (.zip) export."; }
    if (s === "check") {
      const issues = app?.runLinter ? app.runLinter() : [];
      if (!issues.length) return "✓ Pre-flight VASP Physics Linter: 0 issues detected (ready for HPC!).";
      return issues.map(it => `[${it.sev.toUpperCase()}] ${it.title}: ${it.msg}`).join("\n");
    }
    if (s === "grep-e" || s === "energy") {
      try {
        const osz = await readFileFromActiveMode("OSZICAR").catch(() => null);
        if (osz) return osz.text.split(/\r?\n/).filter(l => /F=|E0=|DAV:|RMM:/i.test(l)).slice(-25).join("\n") || "(no energy steps in OSZICAR)";
        const out = await readFileFromActiveMode("OUTCAR");
        return out.text.split(/\r?\n/).filter(l => /free  energy   TOTEN|energy\(sigma->0\)/i.test(l)).slice(-20).join("\n") || "(no TOTEN in OUTCAR)";
      } catch (e) { return `No OSZICAR/OUTCAR in current folder (${e.message}).`; }
    }
    if (s === "forces") {
      try {
        const out = await readFileFromActiveMode("OUTCAR");
        const idx = out.text.lastIndexOf("TOTAL-FORCE");
        return idx < 0 ? "No TOTAL-FORCE block found in OUTCAR." : out.text.slice(idx).split(/\r?\n/).slice(0, 35).join("\n");
      } catch (e) { return `Cannot read OUTCAR: ${e.message}`; }
    }
    if (s === "mag") {
      try {
        const out = await readFileFromActiveMode("OUTCAR");
        const idx = out.text.lastIndexOf("magnetization (x)");
        return idx < 0 ? "No magnetization block found in OUTCAR." : out.text.slice(idx).split(/\r?\n/).slice(0, 35).join("\n");
      } catch (e) { return `Cannot read OUTCAR: ${e.message}`; }
    }
    if (s === "status" || s === "summary") {
      const lines = [];
      const dirLabel = STATE.mode === "bridge" && STATE.bridgeConnected ? STATE.bridgeCwd : getFsaPwdString();
      lines.push(`=== VASP Folder Summary: ${dirLabel} ===`);
      const pos = await readFileFromActiveMode("CONTCAR").catch(() => readFileFromActiveMode("POSCAR").catch(() => null));
      if (pos && S) {
        try {
          const st = S.parseAnyStructure(pos.text, pos.name);
          const sp = S.getSpeciesSummary(st);
          const ana = S.analyzeStructure(st);
          lines.push(`  Structure (${pos.name}): ${sp.formula} (${st.atoms.length} atoms) · ${ana.crystalSystem}`);
          lines.push(`  Lattice : a=${ana.params.a.toFixed(4)}  b=${ana.params.b.toFixed(4)}  c=${ana.params.c.toFixed(4)} Å  (α=${ana.params.alpha.toFixed(1)}°, β=${ana.params.beta.toFixed(1)}°, γ=${ana.params.gamma.toFixed(1)}°)  Vol=${ana.volume.toFixed(2)} Å³`);
        } catch (_) {}
      } else {
        lines.push("  Structure: (no POSCAR/CONTCAR in cwd)");
      }
      const inc = await readFileFromActiveMode("INCAR").catch(() => null);
      if (inc) {
        const tags = inc.text.split(/\r?\n/).map(l => l.split(/[#;!]/)[0].trim())
          .filter(l => /^(ENCUT|PREC|ALGO|EDIFF|EDIFFG|ISPIN|LSORBIT|ISIF|IBRION|NSW|IVDW|ISMEAR|SIGMA|LHFCALC|LDAU)\s*=/i.test(l));
        lines.push(`  INCAR   : ${tags.slice(0, 10).join("  |  ") || "(present)"}`);
      }
      const kpt = await readFileFromActiveMode("KPOINTS").catch(() => null);
      if (kpt) lines.push(`  KPOINTS : ${kpt.text.split(/\r?\n/).map(l => l.trim()).filter(Boolean).slice(0, 4).join(" / ")}`);
      const osz = await readFileFromActiveMode("OSZICAR").catch(() => null);
      if (osz && P) {
        const parsed = P.parseVaspOszicar(osz.text);
        if (parsed) lines.push(`  OSZICAR : ${parsed.ionicSteps.length} ionic step(s), ${parsed.scfSteps.length} SCF steps · Final E0 = ${parsed.finalE0 != null ? parsed.finalE0.toFixed(6) + " eV" : "—"}${parsed.finalMag != null ? ` · mag = ${parsed.finalMag.toFixed(3)} μB` : ""}`);
      }
      const out = await readFileFromActiveMode("OUTCAR").catch(() => null);
      if (out && P) {
        const parsed = P.parseVaspOutcar(out.text);
        if (parsed) {
          const maxF = parsed.maxForces?.length ? parsed.maxForces[parsed.maxForces.length - 1] : null;
          lines.push(`  OUTCAR  : E-fermi = ${parsed.efermi != null ? parsed.efermi.toFixed(4) + " eV" : "—"} · Max |F| = ${maxF != null ? maxF.toFixed(4) + " eV/Å" : "—"} · Spin=${parsed.isSpin ? "ISPIN=2" : "1"}${parsed.isSoc ? " + SOC" : ""}`);
        }
      }
      return lines.join("\n");
    }
    return [
      "VaspAn Native VASP Commands:",
      "  vasp status         — Inspect POSCAR/CONTCAR, INCAR, KPOINTS, OSZICAR & OUTCAR in cwd",
      "  vasp load [dir]     — Load VASP/structure files from cwd (or subdir) into 3D Viewer & Plots",
      "  vasp save           — Write current Input Studio INCAR/POSCAR/KPOINTS/submit.sh into cwd",
      "  vasp grep-e | forces | mag | check | export"
    ].join("\n");
  }

  // ---- Browser Folder Shell Evaluator (Mode 1) ----
  async function execSingleFsaSegment(segStr, stdinText = null, hasPipeAfter = false) {
    let redirFile = null, redirAppend = false;
    let cleanSeg = segStr;
    const redirM = segStr.match(/^(.*?)\s*(>>?)\s*("[^"]+"|'[^']+'|\S+)\s*$/);
    if (redirM && !redirM[1].includes("http")) {
      cleanSeg = redirM[1].trim();
      redirAppend = redirM[2] === ">>";
      redirFile = redirM[3].replace(/^["']|["']$/g, "");
    }

    const toks = tokenize(cleanSeg);
    if (!toks.length) return "";
    const cmd = toks[0].toLowerCase();
    const args = toks.slice(1);
    let outText = "";

    if (cmd === "help") {
      outText = [
        "VaspAn Terminal — Quick Command Reference",
        "────────────────────────────────────────────────────────────────────────",
        "Navigation & Files (Folder Shell + Native OS Bridge):",
        "  pwd                    Print current working directory",
        "  ls [-l] [dir]          List folders & files (clean multi-column grid; aliases: ll, dir)",
        "  cd <dir|..|/|~>        Change directory (spaces supported without quotes!)",
        "  tree [depth]           Display folder hierarchy tree",
        "  find [pattern]         Recursively search files/folders matching pattern",
        "  cat / head / tail      Inspect file contents (`head -n 30 POSCAR`)",
        "  grep [-i] [-n] <p> [f] Search pattern in files or piped output",
        "  wc [-l] <file>         Count lines, words, bytes   |   stat <file>",
        "  edit <file>            Open file in built-in Terminal Code Editor",
        "  mkdir / touch / cp / mv / rm [-r] / echo ... > file (>>)   Real disk I/O",
        "  clear / cls (Ctrl+L)   Clear screen   |   fullscreen (Alt+Enter / F11)",
        "",
        "VASP Workbench & Local Machine:",
        "  mount / roots          Mount or switch local folders from your PC",
        "  vasp status | load [dir] | save | grep-e | forces | mag | check | export",
        "  bridge status | connect <TOKEN> | disconnect | download   Native OS PowerShell/Bash"
      ].join("\n");
    } else if (cmd === "clear" || cmd === "cls") {
      clearOutputDom();
      return "";
    } else if (cmd === "fullscreen" || cmd === "fs") {
      toggleFullscreen();
      return "";
    } else if (cmd === "settings" || cmd === "theme") {
      openSettingsModal();
      return "";
    } else if (cmd === "pwd") {
      outText = getFsaPwdString();
    } else if (cmd === "history") {
      outText = STATE.history.map((h, i) => `${String(i + 1).padStart(4)}  ${h}`).join("\n");
    } else if (cmd === "mount") {
      if (global.VASPAN_TREE) {
        await global.VASPAN_TREE.mountRootFolder();
        const roots = global.VASPAN_TREE.STATE.roots;
        if (roots.length) {
          STATE.fsaRootId = roots[roots.length - 1].id;
          STATE.fsaPath = [];
          await refreshFileInspector();
          outText = `✓ Mounted local root: ${getFsaPwdString()}`;
        }
      }
    } else if (cmd === "roots" || cmd === "drives") {
      const roots = global.VASPAN_TREE?.STATE?.roots || [];
      outText = !roots.length
        ? "No local roots mounted yet (using ~/active-workspace). Type 'mount' or click '📂 Mount'."
        : roots.map((r, i) => `${r.id === STATE.fsaRootId ? "*" : " "} [${i}] /${_cleanRootLabel(r.name)}  (${r.sourceType === "fsa" ? "read/write" : "read-only"})`).join("\n");
    } else if (cmd === "disconnect") {
      disconnectBridge();
      return "";
    } else if (cmd === "bridge") {
      const sub = (args[0] || "status").toLowerCase();
      if (sub === "download") {
        downloadBridgeBundle();
        outText = "Downloaded vaspan_terminal_bridge.py & start_vaspan_terminal_bridge.bat.";
      } else if (sub === "connect") {
        await connectBridge(args[2] || null, args[1] || null);
      } else if (sub === "disconnect" || sub === "off" || sub === "close") {
        disconnectBridge();
        return "";
      } else if (sub === "shutdown" || sub === "stop") {
        await shutdownBridgeServer();
        return "";
      } else {
        const st = await probeBridgeStatus();
        outText = st
          ? `🟢 Native OS Bridge reachable at ${STATE.bridgeUrl} (${st.system} / ${st.shell}). Connected: ${STATE.bridgeConnected ? "YES" : "NO"}`
          : `⚪ Native OS Bridge offline at ${STATE.bridgeUrl}. Launch start_vaspan_terminal_bridge.bat or click '⬇️ Download Bridge'.`;
      }
    } else if (cmd === "ls" || cmd === "ll" || cmd === "l" || cmd === "la" || cmd === "dir") {
      const longFmt = cmd === "ll" || cmd === "la" || args.some(a => /^-[a-z]*l/i.test(a));
      const pathArgs = args.filter(a => !a.startsWith("-"));
      const pathArg = pathArgs.join(" ");
      const parts = pathArg ? normalizePosixPath(STATE.fsaPath, pathArg) : STATE.fsaPath;
      const { dirs, files } = await listFsaDir(parts, { needStats: longFmt });
      if (longFmt) {
        const rows = [`total ${dirs.length + files.length}  (${dirs.length} dirs, ${files.length} files)`];
        dirs.forEach(d => rows.push(`drwxr-xr-x       <DIR>                  \x1b[1;34m${d.name}/\x1b[0m`));
        files.forEach(f => {
          const dt = f.mtime ? new Date(f.mtime).toISOString().slice(0, 16).replace("T", " ") : "---- -- -- --:--";
          const col = f.isVasp ? "\x1b[32m" : "\x1b[37m";
          rows.push(`-rw-r--r--  ${(_fmtSize(f.size) || "—").padStart(9)}  ${dt}  ${col}${f.name}\x1b[0m`);
        });
        outText = rows.join("\n");
      } else if (!hasPipeAfter && !redirFile) {
        if (!dirs.length && !files.length) {
          printText("(empty directory)", "vt-c-dim");
        } else {
          const listCls = STATE.prefs?.lsLayout === "list" ? "vt-ls-grid is-list" : "vt-ls-grid";
          const itemsHtml = [
            ...dirs.map(d => `<button type="button" class="vt-ls-item vt-ls-dir" onclick="VASPAN_TERMINAL.navFsaSub('${_escJs(d.name)}')" title="cd ${_esc(d.name)}">${_esc(d.name)}/</button>`),
            ...files.map(f => `<button type="button" class="vt-ls-item ${f.isVasp ? "vt-ls-vasp" : ""}" onclick="VASPAN_TERMINAL.openFileInEditor('${_escJs(f.name)}')" title="Open ${_esc(f.name)}">${_esc(f.name)}</button>`)
          ].join("");
          appendOutputHtml(`<div class="${listCls}">${itemsHtml}</div>`);
        }
        return "";
      } else {
        outText = [...dirs.map(d => `${d.name}/`), ...files.map(f => f.name)].join("\n");
      }
    } else if (cmd === "cd") {
      // Space-safe `cd`! Joining args lets `cd DATA LAM` and `cd MoSi2As4 CASTEP GeomOpt` work without quotes!
      const arg = args.length ? args.join(" ") : "~";
      const roots = global.VASPAN_TREE?.STATE?.roots || [];
      if (/^\d+$/.test(arg) && roots[parseInt(arg, 10)]) {
        STATE.fsaRootId = roots[parseInt(arg, 10)].id;
        STATE.fsaPath = [];
      } else if (arg.startsWith("/") && roots.length) {
        const firstSeg = arg.slice(1).split("/")[0];
        const matchRoot = roots.find(r => !_isDriveSlashRoot(r.name) && _cleanRootLabel(r.name).toLowerCase() === firstSeg.toLowerCase());
        if (matchRoot) {
          STATE.fsaRootId = matchRoot.id;
          const rest = arg.slice(1).split("/").slice(1).filter(Boolean);
          await resolveFsaDir(rest);
          STATE.fsaPath = rest;
        } else {
          const nxt = normalizePosixPath(STATE.fsaPath, arg);
          await resolveFsaDir(nxt);
          STATE.fsaPath = nxt;
        }
      } else {
        const nxt = normalizePosixPath(STATE.fsaPath, arg);
        await resolveFsaDir(nxt);
        STATE.fsaPath = nxt;
      }
      STATE.filterQuery = "";
      const flt = document.getElementById("vaspan-term-fi-filter");
      if (flt) flt.value = "";
      await refreshFileInspector();
      syncTerminalChrome();
    } else if (cmd === "tree") {
      const maxD = Math.max(1, Math.min(5, parseInt(args[0], 10) || 2));
      const lines = [getFsaPwdString()];
      let count = 0;
      async function walk(parts, prefix, depth) {
        if (depth > maxD || count > 180) return;
        const { dirs, files } = await listFsaDir(parts, { needStats: false });
        const all = [...dirs.map(d => ({ ...d, isDir: true })), ...files.map(f => ({ ...f, isDir: false }))];
        for (let i = 0; i < all.length && count <= 180; i++) {
          const it = all[i];
          const last = i === all.length - 1;
          const conn = last ? "└── " : "├── ";
          count++;
          if (it.isDir) {
            lines.push(`${prefix}${conn}\x1b[1;34m${it.name}/\x1b[0m`);
            await walk([...parts, it.name], prefix + (last ? "    " : "│   "), depth + 1);
          } else {
            lines.push(`${prefix}${conn}${it.isVasp ? `\x1b[32m${it.name}\x1b[0m` : it.name}`);
          }
        }
      }
      await walk(STATE.fsaPath, "", 1);
      if (count > 180) lines.push("... (truncated at 180 entries)");
      outText = lines.join("\n");
    } else if (cmd === "find") {
      const pat = (args.join(" ") || "").toLowerCase().replace(/\*/g, "");
      const matches = [];
      async function search(parts, depth) {
        if (depth > 5 || matches.length >= 120) return;
        const { dirs, files } = await listFsaDir(parts, { needStats: false });
        const relBase = parts.slice(STATE.fsaPath.length).join("/");
        for (const f of files) {
          const rel = relBase ? `${relBase}/${f.name}` : f.name;
          if (!pat || f.name.toLowerCase().includes(pat)) matches.push("./" + rel);
        }
        for (const d of dirs) {
          const rel = relBase ? `${relBase}/${d.name}` : d.name;
          if (!pat || d.name.toLowerCase().includes(pat)) matches.push("./" + rel + "/");
          await search([...parts, d.name], depth + 1);
        }
      }
      await search(STATE.fsaPath, 0);
      outText = matches.join("\n") || `(no matches for '${pat || "*"}')`;
    } else if (cmd === "cat") {
      if (stdinText != null && !args.length) outText = stdinText;
      else if (!args.length) throw new Error("Usage: cat <file>");
      else {
        const chunks = [];
        for (const a of args) {
          const r = await readFsaFileText(a);
          chunks.push(r.text + (r.truncated ? "\n... [truncated at 4 MB]" : ""));
        }
        outText = chunks.join("\n");
      }
    } else if (cmd === "head" || cmd === "tail") {
      let n = 20;
      const filesArgs = [];
      for (let i = 0; i < args.length; i++) {
        if ((args[i] === "-n" || args[i] === "-c") && args[i + 1]) n = Math.max(1, parseInt(args[++i], 10) || 20);
        else if (/^-\d+$/.test(args[i])) n = Math.max(1, parseInt(args[i].slice(1), 10) || 20);
        else filesArgs.push(args[i]);
      }
      const txt = filesArgs.length ? (await readFsaFileText(filesArgs.join(" "))).text : (stdinText ?? "");
      const arr = txt.split(/\r?\n/);
      outText = (cmd === "head" ? arr.slice(0, n) : arr.slice(-n)).join("\n");
    } else if (cmd === "wc") {
      const onlyLines = args.includes("-l");
      const targetArg = args.filter(a => !a.startsWith("-")).join(" ");
      const txt = targetArg ? (await readFsaFileText(targetArg)).text : (stdinText ?? "");
      const linesN = txt ? txt.split(/\r?\n/).length : 0;
      const wordsN = txt.trim() ? txt.trim().split(/\s+/).length : 0;
      const bytesN = new Blob([txt]).size;
      outText = onlyLines ? `${linesN}${targetArg ? " " + targetArg : ""}` : `${linesN} lines  ${wordsN} words  ${bytesN} bytes${targetArg ? "  " + targetArg : ""}`;
    } else if (cmd === "grep") {
      const ignoreCase = args.some(a => /^-[a-z]*i/i.test(a));
      const showNums = args.some(a => /^-[a-z]*n/i.test(a));
      const pos = args.filter(a => !a.startsWith("-"));
      if (!pos.length) throw new Error("Usage: grep [-i] [-n] <pattern> [file|*]");
      const re = new RegExp(pos[0], ignoreCase ? "i" : "");
      const fileTargets = pos.slice(1);
      if (!fileTargets.length && stdinText != null) {
        outText = stdinText.split(/\r?\n/)
          .map((ln, idx) => ({ ln, idx: idx + 1 }))
          .filter(x => re.test(x.ln)).slice(0, 200)
          .map(x => (showNums ? `\x1b[33m${x.idx}:\x1b[0m` : "") + x.ln).join("\n");
      } else {
        let targets = fileTargets;
        if (!targets.length || targets.includes("*")) {
          const { files } = await listFsaDir(STATE.fsaPath, { needStats: false });
          targets = files.map(f => f.name);
        }
        const hits = [];
        for (const fn of targets) {
          try {
            const r = await readFsaFileText(fn, 8 * 1024 * 1024);
            r.text.split(/\r?\n/).forEach((ln, idx) => {
              if (hits.length < 220 && re.test(ln)) {
                const pfx = targets.length > 1 ? `\x1b[35m${r.name}\x1b[0m:` : "";
                const num = showNums ? `\x1b[33m${idx + 1}\x1b[0m:` : "";
                hits.push(`${pfx}${num}${ln}`);
              }
            });
          } catch (_) {}
        }
        outText = hits.join("\n") || `(no matches for /${pos[0]}/)`;
      }
    } else if (cmd === "stat") {
      if (!args.length) throw new Error("Usage: stat <file>");
      const r = await readFsaFileText(args.join(" "), 1024);
      outText = `File: ${r.name}\nSize: ${_fmtSize(r.size)} (${r.size} bytes)\nPath: ${getFsaPwdString()}/${r.name}`;
    } else if (cmd === "edit") {
      if (!args.length) throw new Error("Usage: edit <file>");
      await openFileInEditor(args.join(" "));
      return "";
    } else if (cmd === "echo") {
      outText = args.join(" ");
    } else if (cmd === "mkdir") {
      if (!args.length) throw new Error("Usage: mkdir <dirname>");
      const parts = normalizePosixPath(STATE.fsaPath, args.join(" "));
      const newName = parts.pop();
      const target = await resolveFsaDir(parts);
      if (target.kind !== "fsa") throw new Error("mkdir requires a mounted local folder (Chrome/Edge) or Native OS Bridge.");
      await target.handle.getDirectoryHandle(newName, { create: true });
      _scheduleTreeRefresh();
      await refreshFileInspector();
      outText = `✓ Created directory: ${newName}/`;
    } else if (cmd === "touch") {
      if (!args.length) throw new Error("Usage: touch <filename>");
      await writeFsaFileText(args.join(" "), "", true);
      await refreshFileInspector();
      outText = `✓ Touched file: ${args.join(" ")}`;
    } else if (cmd === "cp") {
      if (args.length < 2) throw new Error("Usage: cp <src> <dst>");
      const src = await readFsaFileText(args[0], 32 * 1024 * 1024);
      await writeFsaFileText(args[1], src.text, false);
      await refreshFileInspector();
      outText = `✓ Copied ${args[0]} → ${args[1]}`;
    } else if (cmd === "mv") {
      if (args.length < 2) throw new Error("Usage: mv <src> <dst>");
      const src = await readFsaFileText(args[0], 32 * 1024 * 1024);
      await writeFsaFileText(args[1], src.text, false);
      const sp = normalizePosixPath(STATE.fsaPath, args[0]);
      const oldName = sp.pop();
      const t = await resolveFsaDir(sp);
      if (t.kind === "fsa") await t.handle.removeEntry(oldName);
      _scheduleTreeRefresh();
      await refreshFileInspector();
      outText = `✓ Moved ${args[0]} → ${args[1]}`;
    } else if (cmd === "rm") {
      const rec = args.some(a => /^-[a-z]*r/i.test(a));
      const targets = args.filter(a => !a.startsWith("-"));
      if (!targets.length) throw new Error("Usage: rm [-r] <file|dir>");
      for (const tArg of targets) {
        const parts = normalizePosixPath(STATE.fsaPath, tArg);
        const name = parts.pop();
        const dir = await resolveFsaDir(parts);
        if (dir.kind !== "fsa") throw new Error("rm requires a mounted local folder (Chrome/Edge) or Native OS Bridge.");
        await dir.handle.removeEntry(name, { recursive: rec });
      }
      _scheduleTreeRefresh();
      await refreshFileInspector();
      outText = `✓ Removed ${targets.join(", ")}`;
    } else if (cmd === "vasp") {
      outText = await runVaspSubcommand(args[0], args.slice(1));
    } else if (cmd === "open") {
      await loadCurrentDirIntoVaspAn(args.join(" ") || "");
      return "";
    } else {
      throw new Error(`Command not found in Folder Shell: '${cmd}'. Type 'help' or switch to '🖥️ Native OS Shell' for PowerShell/Bash/Python/VASPKIT.`);
    }

    if (redirFile) {
      await writeFsaFileText(redirFile, outText, redirAppend);
      await refreshFileInspector();
      return `✓ ${redirAppend ? "Appended" : "Wrote"} output to ${redirFile}`;
    }
    return outText;
  }

  // ---- Master Command Execution ----
  async function executeLine(rawLine, sourceInputId = null) {
    const line = String(rawLine ?? "").trim();
    if (!line) return;

    if (!STATE.history.length || STATE.history[STATE.history.length - 1] !== line) {
      STATE.history.push(line);
      if (STATE.history.length > 200) STATE.history.shift();
      try { localStorage.setItem(HIST_KEY, JSON.stringify(STATE.history)); } catch (_) {}
    }
    STATE.histCursor = STATE.history.length;

    ["vaspan-term-input-full", "vaspan-term-input-mini"].forEach(id => {
      const inp = document.getElementById(id);
      if (inp) inp.value = "";
    });

    const promptStr = getPromptLabel(true);
    const tsHtml = STATE.prefs?.showTimestamps
      ? `<span class="vt-c-dim">[${new Date().toTimeString().slice(0, 8)}]</span> `
      : "";
    appendOutputHtml(`${tsHtml}<span class="vt-prompt-echo">${_esc(promptStr)}</span> <span class="vt-cmd-echo">${_esc(line)}</span>`);

    STATE.running = true;
    syncTerminalChrome();

    try {
      const toks = tokenize(line);
      const first = (toks[0] || "").toLowerCase();

      if (STATE.mode === "bridge" && STATE.bridgeConnected) {
        if (first === "clear" || first === "cls") {
          clearOutputDom();
        } else if (first === "fullscreen" || first === "fs") {
          toggleFullscreen();
        } else if (first === "settings" || first === "theme") {
          openSettingsModal();
        } else if (first === "help" && toks.length === 1) {
          printText(await execSingleFsaSegment("help"));
        } else if (first === "vasp") {
          const out = await runVaspSubcommand(toks[1], toks.slice(2));
          if (out) printText(out);
        } else if (first === "edit" && toks.length >= 2) {
          await openFileInEditor(toks.slice(1).join(" "));
        } else if (first === "disconnect") {
          disconnectBridge();
        } else if (first === "bridge") {
          const out = await execSingleFsaSegment(line);
          if (out) printText(out);
        } else {
          const res = await bridgeFetch("/exec", {
            body: { cmd: line, cwd: STATE.bridgeCwd, shell: STATE.bridgeShell, timeoutSec: 90 }
          });
          if (res.cwd) STATE.bridgeCwd = res.cwd;
          if (res.stdout) printText(res.stdout.replace(/\n$/, ""));
          if (res.stderr) printErr(res.stderr.replace(/\n$/, ""));
          if (res.exitCode && res.exitCode !== 0 && !res.stderr) printWarn(`[Exit code ${res.exitCode}]`);
          await refreshFileInspector();
        }
      } else {
        const chain = splitChainedCommands(line);
        for (const item of chain) {
          const pipeSegs = splitPipes(item.cmd);
          let piped = null;
          for (let si = 0; si < pipeSegs.length; si++) {
            piped = await execSingleFsaSegment(pipeSegs[si], piped, si < pipeSegs.length - 1);
          }
          if (piped) printText(piped);
        }
      }
    } catch (e) {
      printErr(`Error: ${e.message || String(e)}`);
    } finally {
      STATE.running = false;
      syncTerminalChrome();
      if (sourceInputId) document.getElementById(sourceInputId)?.focus();
    }
  }

  // ---- Smart Space-Aware Tab Autocomplete ----
  async function handleTabComplete(inputEl) {
    if (!inputEl) return;
    const val = inputEl.value;
    const caret = inputEl.selectionStart ?? val.length;
    const before = val.slice(0, caret);
    const after = val.slice(caret);

    const firstSpace = before.search(/\s/);
    if (firstSpace < 0) {
      const cands = ALL_BUILTINS.filter(c => c.startsWith(before.toLowerCase()));
      if (cands.length === 1) {
        inputEl.value = cands[0] + " " + after;
        inputEl.setSelectionRange(cands[0].length + 1, cands[0].length + 1);
      } else if (cands.length > 1) {
        printInfo(cands.join("   "));
      }
      return;
    }

    const cmdWord = before.slice(0, firstSpace).toLowerCase();
    const argTail = before.slice(firstSpace + 1);

    if (cmdWord === "vasp" && !argTail.includes(" ")) {
      const cands = VASP_SUBCMDS.filter(c => c.startsWith(argTail.toLowerCase()));
      if (cands.length === 1) {
        const nb = `vasp ${cands[0]} `;
        inputEl.value = nb + after;
        inputEl.setSelectionRange(nb.length, nb.length);
      } else if (cands.length > 1) {
        printInfo(cands.join("   "));
      }
      return;
    }

    let dirs = [], files = [];
    if (STATE.mode === "bridge" && STATE.bridgeConnected) {
      const sep = STATE.bridgeInfo?.os === "nt" ? "\\" : "/";
      dirs = (STATE.bridgeListing.dirs || []).map(d => d.name + sep);
      files = (STATE.bridgeListing.files || []).map(f => f.name);
    } else {
      if (STATE.fsaEntriesCache.key !== getFsaPwdString()) {
        await listFsaDir(STATE.fsaPath, { needStats: false }).catch(() => {});
      }
      dirs = (STATE.fsaEntriesCache.dirs || []).map(d => d.name + "/");
      files = (STATE.fsaEntriesCache.files || []).map(f => f.name);
    }

    // For `cd` / `edit` / `cat`, match against the entire argument tail (handles spaces smoothly!)
    const matchWholeArg = ["cd", "edit", "cat", "head", "tail", "stat", "open"].includes(cmdWord);
    const rawPrefix = matchWholeArg ? argTail.replace(/^["']/, "") : (argTail.split(/\s+/).pop() || "").replace(/^["']/, "");
    const low = rawPrefix.toLowerCase();
    const pool = cmdWord === "cd" ? dirs : [...dirs, ...files];
    const cands = pool.filter(n => n.toLowerCase().startsWith(low));

    if (cands.length === 1) {
      const needsQuote = cands[0].includes(" ") && !matchWholeArg;
      const rep = needsQuote ? `"${cands[0]}"` : cands[0];
      const prefixKeep = matchWholeArg
        ? before.slice(0, firstSpace + 1)
        : before.slice(0, before.length - rawPrefix.length);
      const nb = prefixKeep + rep;
      inputEl.value = nb + after;
      inputEl.setSelectionRange(nb.length, nb.length);
    } else if (cands.length > 1) {
      let lcp = cands[0];
      for (const c of cands.slice(1)) {
        let i = 0;
        while (i < lcp.length && i < c.length && lcp[i].toLowerCase() === c[i].toLowerCase()) i++;
        lcp = lcp.slice(0, i);
      }
      if (lcp.length > rawPrefix.length) {
        const prefixKeep = matchWholeArg
          ? before.slice(0, firstSpace + 1)
          : before.slice(0, before.length - rawPrefix.length);
        const nb = prefixKeep + lcp;
        inputEl.value = nb + after;
        inputEl.setSelectionRange(nb.length, nb.length);
      } else {
        printInfo(cands.slice(0, 20).join("   ") + (cands.length > 20 ? `  (+${cands.length - 20} more)` : ""));
      }
    }
  }

  function onInputKeyDown(ev, inputId) {
    const inp = ev.target;
    if (ev.key === "Enter" && ev.altKey) {
      ev.preventDefault();
      toggleFullscreen();
    } else if (ev.key === "Enter") {
      ev.preventDefault();
      executeLine(inp.value, inputId);
    } else if (ev.key === "ArrowUp") {
      ev.preventDefault();
      if (!STATE.history.length) return;
      STATE.histCursor = Math.max(0, STATE.histCursor - 1);
      inp.value = STATE.history[STATE.histCursor] || "";
    } else if (ev.key === "ArrowDown") {
      ev.preventDefault();
      if (!STATE.history.length) return;
      STATE.histCursor = Math.min(STATE.history.length, STATE.histCursor + 1);
      inp.value = STATE.history[STATE.histCursor] || "";
    } else if (ev.key === "Tab") {
      ev.preventDefault();
      handleTabComplete(inp);
    } else if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "l") {
      ev.preventDefault();
      clearOutputDom();
    } else if (ev.ctrlKey && (ev.key === "=" || ev.key === "+")) {
      ev.preventDefault();
      adjustFontSize(1);
    } else if (ev.ctrlKey && ev.key === "-") {
      ev.preventDefault();
      adjustFontSize(-1);
    } else if (ev.ctrlKey && ev.key.toLowerCase() === "c" && !window.getSelection()?.toString()) {
      ev.preventDefault();
      if (STATE.running && STATE.mode === "bridge" && STATE.bridgeConnected) {
        killBridgeProcess();
      } else {
        appendOutputHtml(`<span class="vt-prompt-echo">${_esc(getPromptLabel(true))}</span> <span class="vt-c-dim">${_esc(inp.value)}^C</span>`);
        inp.value = "";
      }
    }
  }

  // ---- Fullscreen, Sidebar Collapse, Drag-Resize & Font-Size Controls ----
  function setFullscreen(flag, useBrowserFullscreen = false) {
    const next = !!flag;
    if (next && global.VASPAN_APP && global.VASPAN_APP.state?.activeStagePane !== "terminal") {
      global.VASPAN_APP.switchStagePane("terminal");
    }
    STATE.fullscreen = next;
    const shell = document.getElementById("vaspan-term-shell");
    if (shell) shell.classList.toggle("is-fullscreen", next);
    document.body.classList.toggle("vt-body-lock", next);

    if (next && useBrowserFullscreen && shell && typeof shell.requestFullscreen === "function" && !document.fullscreenElement) {
      shell.requestFullscreen().catch(() => {});
    } else if (!next && document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    }

    syncTerminalChrome();
    ensureOutputSynced("full");
    _scheduleScroll();
    setTimeout(() => document.getElementById("vaspan-term-input-full")?.focus(), 40);
  }

  function toggleFullscreen(useBrowserFs = false) {
    setFullscreen(!STATE.fullscreen, useBrowserFs);
  }

  function toggleNativeOsFullscreen() {
    const shell = document.getElementById("vaspan-term-shell");
    if (!shell) return;
    if (!document.fullscreenElement) {
      setFullscreen(true, true);
    } else {
      document.exitFullscreen().catch(() => {});
    }
  }

  function toggleSidebar() {
    STATE.sidebarOpen = !STATE.sidebarOpen;
    syncTerminalChrome();
  }

  function adjustFontSize(delta) {
    STATE.fontSizePx = Math.max(10.5, Math.min(20, Number((STATE.fontSizePx + delta).toFixed(1))));
    STATE.prefs.fontSizePx = STATE.fontSizePx;
    savePrefs();
    applyDynamicLayoutVars();
    if (STATE.settingsOpen) renderSettingsModalBody();
  }

  function getResolvedThemeColors() {
    const base = TERM_THEMES[STATE.prefs.theme] || TERM_THEMES.midnight;
    const ov = STATE.prefs.customColors || {};
    return {
      ...base,
      bg: ov.bg || base.bg,
      fg: ov.fg || base.fg,
      prompt: ov.prompt || base.prompt,
      dir: ov.dir || base.dir,
      vasp: ov.vasp || base.vasp
    };
  }

  function applyDynamicLayoutVars() {
    const t = getResolvedThemeColors();
    const fontObj = TERM_FONTS.find(f => f.id === STATE.prefs.fontId) || TERM_FONTS[0];
    const targets = [
      document.getElementById("vaspan-term-shell"),
      document.querySelector("#vaspan-bottom-pane-terminal .vt-mini-wrap")
    ].filter(Boolean);

    targets.forEach(el => {
      el.classList.toggle("vt-is-light", t.kind === "light");
      el.style.setProperty("--vt-bg", t.bg);
      el.style.setProperty("--vt-bg-elev", t.bgElev);
      el.style.setProperty("--vt-bg-side", t.bgSide);
      el.style.setProperty("--vt-bg-deep", t.bgDeep);
      el.style.setProperty("--vt-bg-hover", t.bgHover);
      el.style.setProperty("--vt-fg", t.fg);
      el.style.setProperty("--vt-fg-strong", t.fgStrong);
      el.style.setProperty("--vt-fg-muted", t.fgMuted);
      el.style.setProperty("--vt-border", t.border);
      el.style.setProperty("--vt-border-sub", t.borderSub);
      el.style.setProperty("--vt-prompt", t.prompt);
      el.style.setProperty("--vt-dir", t.dir);
      el.style.setProperty("--vt-vasp", t.vasp);
      el.style.setProperty("--vt-accent", t.accent);
      el.style.setProperty("--vt-accent-hi", t.accentHi);
      el.style.setProperty("--vt-cyan", t.cyan);
      el.style.setProperty("--vt-amber", t.amber);
      el.style.setProperty("--vt-red", t.red);
      el.style.setProperty("--vt-font-family", fontObj.css);
      el.style.setProperty("--vt-font-px", `${STATE.fontSizePx}px`);
      el.style.setProperty("--vt-font-weight", String(STATE.prefs.fontWeight || 400));
      el.style.setProperty("--vt-line-height", String(STATE.prefs.lineHeight || 1.52));
      el.style.setProperty("--vt-letter-spacing", STATE.prefs.letterSpacing || "0em");
      el.style.setProperty("--vt-sb-w", `${STATE.sidebarWidth}px`);
    });

    const body = document.getElementById("vaspan-term-split-body");
    if (body) body.classList.toggle("sb-collapsed", !STATE.sidebarOpen);

    const outFull = document.getElementById("vaspan-term-output-full");
    if (outFull) outFull.classList.toggle("is-nowrap", !STATE.prefs.wordWrap);
    const outMini = document.getElementById("vaspan-term-output-mini");
    if (outMini) outMini.classList.toggle("is-nowrap", !STATE.prefs.wordWrap);

    const chips = document.querySelector("#vaspan-term-shell .vt-chips-strip");
    if (chips) chips.style.display = STATE.prefs.showQuickCmds ? "flex" : "none";

    const inpFull = document.getElementById("vaspan-term-input-full");
    if (inpFull) {
      inpFull.classList.toggle("vt-caret-block", STATE.prefs.caretStyle === "block");
      inpFull.classList.toggle("vt-caret-under", STATE.prefs.caretStyle === "underline");
    }

    const fbSettings = document.getElementById("vaspan-term-input-settings-btn");
    if (fbSettings) fbSettings.style.display = STATE.sidebarOpen ? "none" : "inline-flex";

    const footerDot = document.getElementById("vaspan-term-theme-dot");
    const footerName = document.getElementById("vaspan-term-theme-lbl");
    if (footerDot) footerDot.style.background = t.prompt;
    if (footerName) footerName.textContent = t.name;

    // Live-sync prompt display & ls grid layout class
    const promptCompact = getPromptLabel(true);
    ["vaspan-term-prompt-full", "vaspan-term-prompt-mini"].forEach(id => {
      const pEl = document.getElementById(id);
      if (pEl) pEl.textContent = promptCompact;
    });
    document.querySelectorAll("#vaspan-term-output-full .vt-ls-grid").forEach(g => {
      g.classList.toggle("is-list", STATE.prefs.lsLayout === "list");
    });
  }

  // ---- Bottom-Left Display & Theme Settings Modal (Closes ONLY via ✕ Close!) ----
  function openSettingsModal() {
    STATE.settingsOpen = true;
    const ov = document.getElementById("vaspan-term-settings-modal");
    if (ov) ov.style.display = "flex";
    renderSettingsModalBody();
  }

  function closeSettingsModal() {
    STATE.settingsOpen = false;
    const ov = document.getElementById("vaspan-term-settings-modal");
    if (ov) ov.style.display = "none";
  }

  function setPref(key, val) {
    if (key === "fontSizePx") {
      STATE.fontSizePx = Math.max(10.5, Math.min(20, Number(val) || 12.5));
      STATE.prefs.fontSizePx = STATE.fontSizePx;
    } else if (key === "theme") {
      if (TERM_THEMES[val]) {
        STATE.prefs.theme = val;
        STATE.prefs.customColors = {};
      }
    } else if (key === "sidebarOpen") {
      STATE.sidebarOpen = !!val;
    } else {
      STATE.prefs[key] = val;
    }
    savePrefs();
    applyDynamicLayoutVars();
    if (key === "showFileSizes") onFilterInput(STATE.filterQuery);
    if (key === "sidebarOpen") syncTerminalChrome();
    renderSettingsModalBody();
  }

  function setCustomColor(slot, hex) {
    if (!STATE.prefs.customColors) STATE.prefs.customColors = {};
    STATE.prefs.customColors[slot] = hex;
    savePrefs();
    applyDynamicLayoutVars();
    renderSettingsModalBody();
  }

  function resetThemeColors() {
    STATE.prefs.customColors = {};
    savePrefs();
    applyDynamicLayoutVars();
    renderSettingsModalBody();
  }

  function resetAllPrefs() {
    STATE.prefs = { ...DEFAULT_PREFS, customColors: {} };
    STATE.fontSizePx = DEFAULT_PREFS.fontSizePx;
    STATE.sidebarOpen = true;
    savePrefs();
    applyDynamicLayoutVars();
    syncTerminalChrome();
    onFilterInput(STATE.filterQuery);
    renderSettingsModalBody();
    _toast("↺ Reset Terminal display settings to defaults.", "info");
  }

  function renderSettingsModalBody() {
    const body = document.getElementById("vaspan-term-settings-body");
    if (!body || !STATE.settingsOpen) return;
    const p = STATE.prefs;
    const t = getResolvedThemeColors();
    const fontObj = TERM_FONTS.find(f => f.id === p.fontId) || TERM_FONTS[0];

    const themeCards = Object.entries(TERM_THEMES).map(([id, th]) => {
      const act = p.theme === id ? "active" : "";
      return `<button type="button" class="vt-theme-card ${act}" onclick="VASPAN_TERMINAL.setPref('theme', '${id}')">
        <div class="vt-theme-swatches" style="background:${th.bg};border-color:${th.borderSub};">
          <span style="background:${th.prompt};"></span>
          <span style="background:${th.dir};"></span>
          <span style="background:${th.vasp};"></span>
          <span style="background:${th.fg};"></span>
        </div>
        <span class="vt-theme-name">${_esc(th.name)}</span>
      </button>`;
    }).join("");

    body.innerHTML = `
      <!-- Live Mini Preview -->
      <div class="vt-preview-box" style="background:${t.bg};color:${t.fg};border-color:${t.borderSub};font-family:${fontObj.css};font-size:${STATE.fontSizePx}px;font-weight:${p.fontWeight};line-height:${p.lineHeight};letter-spacing:${p.letterSpacing};">
        <div>${p.showTimestamps ? `<span style="color:${t.fgMuted};">[16:08:24]</span> ` : ""}<span style="color:${t.prompt};font-weight:700;">${_esc(getPromptLabel(true))}</span> <span style="color:${t.fgStrong};font-weight:600;">ls &amp;&amp; vasp status</span></div>
        <div><span style="color:${t.dir};font-weight:700;">MoSi2N2P2_pristine/</span>&nbsp;&nbsp;&nbsp;<span style="color:${t.vasp};">POSCAR</span>&nbsp;&nbsp;&nbsp;<span style="color:${t.vasp};">INCAR</span>&nbsp;&nbsp;&nbsp;<span>OUTCAR</span></div>
        <div style="color:${t.cyan};">✓ MoSi2N2P2 (7 atoms) · ENCUT=520 eV · E0 = -64.8322 eV</div>
      </div>

      <!-- Section 1: Color Themes -->
      <div class="vt-set-sec">
        <div class="vt-set-head">
          <span>🎨 Color Theme</span>
          <button type="button" class="vt-set-link" onclick="VASPAN_TERMINAL.resetThemeColors()">↺ Reset Custom Colors</button>
        </div>
        <div class="vt-theme-grid">${themeCards}</div>
        <div class="vt-color-grid">
          <label class="vt-color-item"><span>Background</span><input type="color" value="${t.bg}" oninput="VASPAN_TERMINAL.setCustomColor('bg', this.value)"/></label>
          <label class="vt-color-item"><span>Text</span><input type="color" value="${t.fg}" oninput="VASPAN_TERMINAL.setCustomColor('fg', this.value)"/></label>
          <label class="vt-color-item"><span>Prompt</span><input type="color" value="${t.prompt}" oninput="VASPAN_TERMINAL.setCustomColor('prompt', this.value)"/></label>
          <label class="vt-color-item"><span>Folders</span><input type="color" value="${t.dir}" oninput="VASPAN_TERMINAL.setCustomColor('dir', this.value)"/></label>
          <label class="vt-color-item"><span>VASP Files</span><input type="color" value="${t.vasp}" oninput="VASPAN_TERMINAL.setCustomColor('vasp', this.value)"/></label>
        </div>
      </div>

      <!-- Section 2: Typography -->
      <div class="vt-set-sec">
        <div class="vt-set-head"><span>🔤 Typography &amp; Readability</span></div>
        <div class="vt-pref-grid">
          <label class="vt-pref-field">
            <span>Font Family</span>
            <select onchange="VASPAN_TERMINAL.setPref('fontId', this.value)">
              ${TERM_FONTS.map(f => `<option value="${f.id}" ${p.fontId === f.id ? "selected" : ""}>${_esc(f.label)}</option>`).join("")}
            </select>
          </label>
          <label class="vt-pref-field">
            <span>Font Size: <strong>${STATE.fontSizePx.toFixed(1)} px</strong></span>
            <input type="range" min="10.5" max="20" step="0.5" value="${STATE.fontSizePx}" oninput="VASPAN_TERMINAL.setPref('fontSizePx', Number(this.value))" />
          </label>
          <label class="vt-pref-field">
            <span>Font Weight</span>
            <select onchange="VASPAN_TERMINAL.setPref('fontWeight', Number(this.value))">
              <option value="400" ${p.fontWeight === 400 ? "selected" : ""}>Regular (400)</option>
              <option value="500" ${p.fontWeight === 500 ? "selected" : ""}>Medium (500)</option>
              <option value="600" ${p.fontWeight === 600 ? "selected" : ""}>Semi-Bold (600)</option>
            </select>
          </label>
          <label class="vt-pref-field">
            <span>Line Height</span>
            <select onchange="VASPAN_TERMINAL.setPref('lineHeight', Number(this.value))">
              <option value="1.28" ${p.lineHeight <= 1.32 ? "selected" : ""}>Compact (1.28)</option>
              <option value="1.52" ${p.lineHeight > 1.32 && p.lineHeight <= 1.58 ? "selected" : ""}>Balanced (1.52)</option>
              <option value="1.70" ${p.lineHeight > 1.58 && p.lineHeight <= 1.78 ? "selected" : ""}>Relaxed (1.70)</option>
              <option value="1.90" ${p.lineHeight > 1.78 ? "selected" : ""}>Wide (1.90)</option>
            </select>
          </label>
          <label class="vt-pref-field">
            <span>Letter Spacing</span>
            <select onchange="VASPAN_TERMINAL.setPref('letterSpacing', this.value)">
              <option value="-0.02em" ${p.letterSpacing === "-0.02em" ? "selected" : ""}>Tight (-0.02em)</option>
              <option value="0em" ${p.letterSpacing === "0em" ? "selected" : ""}>Normal (0em)</option>
              <option value="0.03em" ${p.letterSpacing === "0.03em" ? "selected" : ""}>Wide (+0.03em)</option>
            </select>
          </label>
          <label class="vt-pref-field">
            <span>Prompt Format</span>
            <select onchange="VASPAN_TERMINAL.setPref('promptStyle', this.value)">
              <option value="compact" ${p.promptStyle === "compact" ? "selected" : ""}>Compact (…/Folder)</option>
              <option value="full" ${p.promptStyle === "full" ? "selected" : ""}>Full Path</option>
              <option value="minimal" ${p.promptStyle === "minimal" ? "selected" : ""}>Minimal ($)</option>
            </select>
          </label>
        </div>
      </div>

      <!-- Section 3: Layout & Display Options -->
      <div class="vt-set-sec">
        <div class="vt-set-head"><span>🧩 Layout &amp; Behavior</span></div>
        <div class="vt-pref-grid">
          <label class="vt-pref-field">
            <span>ls Output Style</span>
            <select onchange="VASPAN_TERMINAL.setPref('lsLayout', this.value)">
              <option value="grid" ${p.lsLayout === "grid" ? "selected" : ""}>Multi-Column Grid</option>
              <option value="list" ${p.lsLayout === "list" ? "selected" : ""}>Single Column List</option>
            </select>
          </label>
          <label class="vt-pref-field">
            <span>Input Highlight Style</span>
            <select onchange="VASPAN_TERMINAL.setPref('caretStyle', this.value)">
              <option value="bar" ${p.caretStyle === "bar" ? "selected" : ""}>Standard Bar (|)</option>
              <option value="block" ${p.caretStyle === "block" ? "selected" : ""}>Accent Glow</option>
              <option value="underline" ${p.caretStyle === "underline" ? "selected" : ""}>Bottom Underline (_)</option>
            </select>
          </label>
        </div>
        <div class="vt-toggle-grid">
          <label class="vt-chk"><input type="checkbox" ${p.wordWrap ? "checked" : ""} onchange="VASPAN_TERMINAL.setPref('wordWrap', this.checked)"/> Wrap long output lines</label>
          <label class="vt-chk"><input type="checkbox" ${p.showQuickCmds ? "checked" : ""} onchange="VASPAN_TERMINAL.setPref('showQuickCmds', this.checked)"/> Show Quick Commands bar</label>
          <label class="vt-chk"><input type="checkbox" ${STATE.sidebarOpen ? "checked" : ""} onchange="VASPAN_TERMINAL.setPref('sidebarOpen', this.checked)"/> Show File Explorer sidebar</label>
          <label class="vt-chk"><input type="checkbox" ${p.showFileSizes ? "checked" : ""} onchange="VASPAN_TERMINAL.setPref('showFileSizes', this.checked)"/> Show file sizes in sidebar</label>
          <label class="vt-chk"><input type="checkbox" ${p.showTimestamps ? "checked" : ""} onchange="VASPAN_TERMINAL.setPref('showTimestamps', this.checked)"/> Show timestamps on commands</label>
        </div>
      </div>
    `;
  }

  function startSplitterDrag(ev) {
    ev.preventDefault();
    const startX = ev.clientX;
    const startW = STATE.sidebarWidth;
    const shell = document.getElementById("vaspan-term-shell");
    if (shell) shell.classList.add("is-resizing");
    const onMove = (e) => {
      const w = Math.max(190, Math.min(520, Math.round(startW + (e.clientX - startX))));
      STATE.sidebarWidth = w;
      if (shell) shell.style.setProperty("--vt-sb-w", `${w}px`);
    };
    const onUp = () => {
      if (shell) shell.classList.remove("is-resizing");
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  }

  function copyCurrentPath() {
    const p = STATE.mode === "bridge" && STATE.bridgeConnected ? STATE.bridgeCwd : getFsaPwdString();
    navigator.clipboard?.writeText(p).then(() => _toast(`📋 Copied path: ${p}`, "success")).catch(() => {});
  }

  // Global keyboard handler for Esc / F11 while in fullscreen terminal (Esc respects open modal!)
  if (!global._VASPAN_TERM_KEYS_BOUND) {
    global._VASPAN_TERM_KEYS_BOUND = true;
    document.addEventListener("keydown", (ev) => {
      if (ev.key === "Escape" && STATE.fullscreen && !STATE.settingsOpen) {
        ev.preventDefault();
        setFullscreen(false);
      } else if (ev.key === "F11" && global.VASPAN_APP?.state?.activeStagePane === "terminal") {
        ev.preventDefault();
        toggleFullscreen(false);
      }
    });
  }

  // ---- Inline File Viewer & Editor ----
  async function openFileInEditor(fname) {
    try {
      const res = await readFileFromActiveMode(fname);
      const isReadOnly = (STATE.mode === "fsa" && (!getFsaRootNode() || getFsaRootNode().sourceType !== "fsa")) || !!res.truncated;
      STATE.editor = { open: true, name: res.name, path: res.path || fname, content: res.text, source: STATE.mode, readOnly: isReadOnly };
      renderEditorDrawer();
      printInfo(`📝 Opened ${res.name} (${_fmtSize(res.size)}) in Terminal Editor${isReadOnly ? " [read-only]" : ""}.`);
    } catch (e) { printErr(`Cannot open '${fname}': ${e.message}`); }
  }

  async function saveEditorToDisk() {
    const ta = document.getElementById("vaspan-term-editor-ta");
    if (!ta || !STATE.editor.open) return;
    const text = ta.value;
    try {
      if (STATE.mode === "bridge" && STATE.bridgeConnected) {
        await bridgeFetch("/write-files", { body: { path: STATE.bridgeCwd, files: { [STATE.editor.name]: text } } });
        printOk(`✓ Saved ${STATE.editor.name} to ${STATE.bridgeCwd}`);
        _toast(`Saved ${STATE.editor.name} to disk`, "success");
      } else {
        await writeFsaFileText(STATE.editor.name, text, false);
        printOk(`✓ Saved ${STATE.editor.name} to ${getFsaPwdString()}`);
        _toast(`Saved ${STATE.editor.name} to mounted folder`, "success");
      }
      STATE.editor.content = text;
      await refreshFileInspector();
    } catch (e) {
      printErr(`Save failed: ${e.message}`);
      _toast(e.message, "error");
    }
  }

  function closeEditor() { STATE.editor.open = false; renderEditorDrawer(); }

  function renderEditorDrawer() {
    const wrap = document.getElementById("vaspan-term-editor-wrap");
    if (!wrap) return;
    if (!STATE.editor.open) { wrap.style.display = "none"; return; }
    wrap.style.display = "flex";
    const title = document.getElementById("vaspan-term-editor-title");
    const ta = document.getElementById("vaspan-term-editor-ta");
    const saveBtn = document.getElementById("vaspan-term-editor-save");
    if (title) title.textContent = `📝 ${STATE.editor.name}${STATE.editor.readOnly ? " (Read-Only Preview)" : ""}`;
    if (ta) { ta.value = STATE.editor.content; ta.readOnly = !!STATE.editor.readOnly; }
    if (saveBtn) saveBtn.style.display = STATE.editor.readOnly ? "none" : "inline-flex";
  }

  // ---- Clickable Breadcrumb Bar & Fast Filtered File Inspector ----
  function renderBreadcrumbs() {
    const el = document.getElementById("vaspan-term-breadcrumbs");
    if (!el) return;
    if (STATE.mode === "bridge" && STATE.bridgeConnected) {
      const cwd = STATE.bridgeCwd || "";
      const isWin = STATE.bridgeInfo?.os === "nt";
      const sep = isWin ? "\\" : "/";
      const segs = cwd.split(sep).filter(Boolean);
      let acc = isWin ? "" : "/";
      const crumbs = segs.map((s, idx) => {
        if (isWin) acc = idx === 0 ? `${s}\\` : `${acc}${s}\\`;
        else acc = idx === 0 ? `/${s}` : `${acc}/${s}`;
        const navTarget = _escJs(acc.replace(/\\+$/, idx === 0 && isWin ? "\\" : ""));
        return `<button type="button" class="vt-crumb" onclick="VASPAN_TERMINAL.navBridgePath('${navTarget}')">${_esc(s)}</button>`;
      });
      el.innerHTML = crumbs.join(`<span class="vt-crumb-sep">${sep}</span>`) || `<span class="vt-crumb">${_esc(cwd)}</span>`;
      return;
    }

    const root = getFsaRootNode();
    if (!root) {
      el.innerHTML = `<span class="vt-crumb is-cur">~/active-workspace</span>`;
      return;
    }
    const rootLbl = _isDriveSlashRoot(root.name) ? "/" : _cleanRootLabel(root.name);
    const crumbs = [`<button type="button" class="vt-crumb" onclick="VASPAN_TERMINAL.navFsaDepth(0)">📂 ${_esc(rootLbl)}</button>`];
    STATE.fsaPath.forEach((seg, idx) => {
      const isLast = idx === STATE.fsaPath.length - 1;
      crumbs.push(`<button type="button" class="vt-crumb ${isLast ? "is-cur" : ""}" onclick="VASPAN_TERMINAL.navFsaDepth(${idx + 1})">${_esc(seg)}</button>`);
    });
    el.innerHTML = crumbs.join(`<span class="vt-crumb-sep">›</span>`);
    el.scrollLeft = el.scrollWidth;
  }

  function renderFileListRows(dirs, files, opts = {}) {
    const listEl = document.getElementById("vaspan-term-file-list");
    const countEl = document.getElementById("vaspan-term-fi-count");
    if (!listEl) return;
    const q = STATE.filterQuery.trim().toLowerCase();
    const fDirs = q ? dirs.filter(d => d.name.toLowerCase().includes(q)) : dirs;
    const fFiles = q ? files.filter(f => f.name.toLowerCase().includes(q)) : files;

    if (countEl) countEl.textContent = `${fDirs.length} dir${fDirs.length === 1 ? "" : "s"} · ${fFiles.length} file${fFiles.length === 1 ? "" : "s"}`;

    const isBridge = !!opts.isBridge;
    let html = "";
    if (opts.hasParent) {
      const act = isBridge
        ? `VASPAN_TERMINAL.navBridgePath('${_escJs(opts.parentPath)}')`
        : "VASPAN_TERMINAL.navFsaUp()";
      html += `<div class="vt-fi-row vt-fi-dir" onclick="${act}"><span>⬆️</span><span class="vt-fi-name">..</span></div>`;
    }
    const maxShow = 350;
    let shown = 0;
    for (const d of fDirs) {
      if (++shown > maxShow) break;
      const targetArg = isBridge ? _escJs(d.path) : _escJs(d.name);
      const clickNav = isBridge ? `VASPAN_TERMINAL.navBridgePath('${targetArg}')` : `VASPAN_TERMINAL.navFsaSub('${targetArg}')`;
      html += `<div class="vt-fi-row vt-fi-dir" onclick="${clickNav}" title="${_esc(d.path || d.name)}">
        <span>📁</span><span class="vt-fi-name">${_esc(d.name)}</span>
        <button type="button" class="vt-fi-act" onclick="event.stopPropagation(); VASPAN_TERMINAL.loadDirIntoVaspAn('${targetArg}')" title="Load into VaspAn 3D &amp; Plots">⚡</button>
      </div>`;
    }
    for (const f of fFiles) {
      if (++shown > maxShow) break;
      const ep = _escJs(f.name);
      html += `<div class="vt-fi-row ${f.isVasp ? "vt-fi-vasp" : ""}" onclick="VASPAN_TERMINAL.openFileInEditor('${ep}')" title="Open / Edit ${_esc(f.name)}">
        <span>${f.isVasp ? "🧪" : "📄"}</span><span class="vt-fi-name">${_esc(f.name)}</span>
        ${(STATE.prefs?.showFileSizes !== false && f.size != null) ? `<span class="vt-fi-size">${_fmtSize(f.size)}</span>` : ""}
      </div>`;
    }
    if (fDirs.length + fFiles.length > maxShow) {
      html += `<div class="vt-fi-hint">Showing first ${maxShow} of ${fDirs.length + fFiles.length} items — use the filter box above to narrow instantly.</div>`;
    }
    if (opts.isVirtual) {
      html += `<div class="vt-fi-hint">Active VaspAn demo files. Click <strong>+ Mount</strong> for PC folders or switch to <strong>🖥️ OS Shell</strong> for PowerShell/Bash.</div>`;
    }
    listEl.innerHTML = html || `<div class="vt-fi-empty">${q ? `No match for "${_esc(q)}"` : "(empty directory)"}</div>`;
  }

  async function refreshFileInspector() {
    const drivesEl = document.getElementById("vaspan-term-drives");
    const listEl = document.getElementById("vaspan-term-file-list");
    renderBreadcrumbs();
    if (!listEl) return;

    if (STATE.mode === "bridge" && STATE.bridgeConnected) {
      try {
        const res = await bridgeFetch("/ls", { body: { path: STATE.bridgeCwd, setCwd: true } });
        STATE.bridgeCwd = res.cwd;
        STATE.bridgeListing = res;
        renderBreadcrumbs();
        if (drivesEl) {
          drivesEl.innerHTML = (res.drives || []).map(d =>
            `<button type="button" class="vt-drive-chip ${res.cwd.toUpperCase().startsWith(d.toUpperCase()) ? "active" : ""}" onclick="VASPAN_TERMINAL.navBridgePath('${_escJs(d)}')">💾 ${_esc(d)}</button>`
          ).join("");
        }
        renderFileListRows(res.dirs || [], res.files || [], { isBridge: true, hasParent: !!res.parent, parentPath: res.parent || "" });
      } catch (e) {
        listEl.innerHTML = `<div class="vt-fi-empty">Cannot list directory: ${_esc(e.message)}</div>`;
      }
      syncTerminalChrome();
      return;
    }

    const roots = global.VASPAN_TREE?.STATE?.roots || [];
    if (drivesEl) {
      if (!roots.length) {
        drivesEl.innerHTML = `<span class="vt-drive-chip active">✨ Demo</span><button type="button" class="vt-drive-chip" onclick="VASPAN_TERMINAL.runQuickCmd('mount')">+ Mount</button>`;
      } else {
        drivesEl.innerHTML = roots.map(r =>
          `<button type="button" class="vt-drive-chip ${r.id === STATE.fsaRootId ? "active" : ""}" onclick="VASPAN_TERMINAL.selectFsaRoot('${_escJs(r.id)}')">📂 ${_esc(_cleanRootLabel(r.name))}</button>`
        ).join("") + `<button type="button" class="vt-drive-chip" onclick="VASPAN_TERMINAL.runQuickCmd('mount')">+ Mount</button>`;
      }
    }

    try {
      const { target, dirs, files } = await listFsaDir(STATE.fsaPath, { needStats: false });
      renderFileListRows(dirs, files, { isBridge: false, hasParent: STATE.fsaPath.length > 0, isVirtual: target.kind === "virtual" });
    } catch (e) {
      listEl.innerHTML = `<div class="vt-fi-empty">${_esc(e.message)}</div>`;
    }
    syncTerminalChrome();
  }

  function onFilterInput(q) {
    STATE.filterQuery = String(q || "");
    if (STATE.mode === "bridge" && STATE.bridgeConnected) {
      const res = STATE.bridgeListing;
      renderFileListRows(res.dirs || [], res.files || [], { isBridge: true, hasParent: !!res.parent, parentPath: res.parent || "" });
    } else {
      const root = getFsaRootNode();
      renderFileListRows(STATE.fsaEntriesCache.dirs || [], STATE.fsaEntriesCache.files || [], {
        isBridge: false, hasParent: STATE.fsaPath.length > 0, isVirtual: !root
      });
    }
  }

  async function downloadBridgeBundle() {
    const dl = (text, fname) => {
      const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
      if (global.VASPAN_PLOTS?.downloadBlob) global.VASPAN_PLOTS.downloadBlob(blob, fname);
      else { const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = fname; a.click(); }
    };
    try {
      const pyResp = await fetch("vaspan_terminal_bridge.py?v=425");
      if (pyResp.ok) dl(await pyResp.text(), "vaspan_terminal_bridge.py");
    } catch (_) {}
    dl("@echo off\r\ntitle VaspAn Native OS Terminal Bridge (127.0.0.1:8766)\r\ncd /d \"%~dp0\"\r\npython vaspan_terminal_bridge.py\r\npause\r\n", "start_vaspan_terminal_bridge.bat");
    _toast("⬇️ Downloaded vaspan_terminal_bridge.py & start_vaspan_terminal_bridge.bat!", "success");
  }

  function syncTerminalChrome() {
    const promptCompact = getPromptLabel(true);
    const promptFull = getPromptLabel(false);
    ["vaspan-term-prompt-full", "vaspan-term-prompt-mini"].forEach(id => {
      const el = document.getElementById(id);
      if (el) { el.textContent = promptCompact; el.title = promptFull; }
    });
    document.getElementById("vaspan-term-mode-fsa")?.classList.toggle("active", STATE.mode === "fsa");
    document.getElementById("vaspan-term-mode-bridge")?.classList.toggle("active", STATE.mode === "bridge");

    const badge = document.getElementById("vaspan-term-status-badge");
    if (badge) {
      if (STATE.mode === "bridge" && STATE.bridgeConnected) {
        badge.className = "vt-status-pill is-live is-clickable";
        badge.textContent = `🟢 OS (${STATE.bridgeInfo?.shell || "Shell"})`;
        badge.title = `Connected to ${STATE.bridgeUrl} (${STATE.bridgeInfo?.user || ""}@${STATE.bridgeInfo?.hostname || ""}) — Click for connection details & disconnect options`;
      } else if (STATE.mode === "bridge") {
        badge.className = "vt-status-pill is-warn is-clickable";
        badge.textContent = "⚪ Offline";
        badge.title = "Native OS Bridge offline — Click to show/hide connection bar";
      } else if (getFsaRootNode()) {
        badge.className = "vt-status-pill is-live";
        badge.textContent = `🟢 ${_cleanRootLabel(getFsaRootNode().name)}`;
        badge.title = `Mounted local folder: ${getFsaPwdString()}`;
      } else {
        badge.className = "vt-status-pill";
        badge.textContent = "✨ Demo";
        badge.title = "Virtual active workspace";
      }
    }

    const fsBtn = document.getElementById("vaspan-term-fs-btn");
    if (fsBtn) {
      fsBtn.classList.toggle("is-active", STATE.fullscreen);
      fsBtn.innerHTML = STATE.fullscreen ? "⤡ Exit Fullscreen" : "⛶ Fullscreen";
      fsBtn.title = STATE.fullscreen ? "Exit Fullscreen (Esc / Alt+Enter)" : "Expand Terminal to Full Screen (Alt+Enter / F11)";
    }
    const osFsBtn = document.getElementById("vaspan-term-osfs-btn");
    if (osFsBtn) osFsBtn.style.display = STATE.fullscreen ? "inline-flex" : "none";

    const sbBtn = document.getElementById("vaspan-term-sb-btn");
    if (sbBtn) sbBtn.classList.toggle("is-active", STATE.sidebarOpen);

    const brPanel = document.getElementById("vaspan-term-bridge-bar");
    if (brPanel) brPanel.style.display = (STATE.mode === "bridge" && (!STATE.bridgeConnected || STATE.bridgePanelOpen)) ? "flex" : "none";
    const brConnRow = document.getElementById("vaspan-bridge-connected-row");
    const brOffRow = document.getElementById("vaspan-bridge-offline-row");
    const brHint = document.getElementById("vaspan-bridge-offline-hint");
    const brInfoTxt = document.getElementById("vaspan-bridge-conn-info");
    if (brConnRow) brConnRow.style.display = (STATE.mode === "bridge" && STATE.bridgeConnected) ? "flex" : "none";
    if (brOffRow) brOffRow.style.display = (STATE.mode === "bridge" && !STATE.bridgeConnected) ? "flex" : "none";
    if (brHint) brHint.style.display = (STATE.mode === "bridge" && !STATE.bridgeConnected) ? "block" : "none";
    if (brInfoTxt && STATE.bridgeConnected) {
      const who = STATE.bridgeInfo ? `${STATE.bridgeInfo.user || "user"}@${STATE.bridgeInfo.hostname || "localhost"} · ${STATE.bridgeInfo.system || ""} ${STATE.bridgeInfo.shell || ""}` : "";
      brInfoTxt.textContent = `${STATE.bridgeUrl}${who ? ` (${who.trim()})` : ""}`;
    }
    const shellSel = document.getElementById("vaspan-term-shell-sel");
    if (shellSel) shellSel.style.display = (STATE.mode === "bridge" && STATE.bridgeConnected) ? "inline-block" : "none";
    const stopBtn = document.getElementById("vaspan-term-stop-btn");
    if (stopBtn) stopBtn.style.display = STATE.running ? "inline-flex" : "none";
    const discBtn = document.getElementById("vaspan-term-disc-btn");
    if (discBtn) discBtn.style.display = (STATE.mode === "bridge" && STATE.bridgeConnected) ? "inline-flex" : "none";
    const back3d = document.getElementById("vaspan-term-back3d-btn");
    if (back3d) back3d.style.display = STATE.fullscreen ? "none" : "inline-flex";

    applyDynamicLayoutVars();
  }

  // ---- HTML Templates ----
  function buildFullTerminalHtml() {
    return `
      <div id="vaspan-term-shell" class="vt-shell-wrap">
        <!-- Row 1: Crisp IDE Topbar -->
        <div class="vt-topbar">
          <div class="vt-mode-group">
            <button type="button" id="vaspan-term-mode-fsa" class="vt-mode-btn active" onclick="VASPAN_TERMINAL.setMode('fsa')" title="Browser-mounted PC folders (zero setup)">📁 Folder Shell</button>
            <button type="button" id="vaspan-term-mode-bridge" class="vt-mode-btn" onclick="VASPAN_TERMINAL.setMode('bridge')" title="Full native Windows/Linux PowerShell/Bash via local Python bridge">🖥️ OS Shell</button>
          </div>
          <button type="button" id="vaspan-term-status-badge" class="vt-status-pill" onclick="VASPAN_TERMINAL.toggleBridgePanel()">✨ Demo</button>
          <select id="vaspan-term-shell-sel" class="vt-shell-select" style="display:none;" onchange="VASPAN_TERMINAL.setBridgeShell(this.value)" title="Select OS Shell">
            <option value="auto">Auto</option>
            <option value="powershell">PowerShell</option>
            <option value="cmd">CMD</option>
            <option value="bash">Bash</option>
          </select>
          <button type="button" id="vaspan-term-disc-btn" class="vt-act-btn vt-act-disc" style="display:none;" onclick="VASPAN_TERMINAL.disconnectBridge()" title="Disconnect from Native OS Bridge and return to Folder Shell (or type 'disconnect')">⏏ Disconnect</button>

          <div class="vt-top-actions">
            <button type="button" class="vt-act-btn" onclick="VASPAN_TERMINAL.runQuickCmd('mount')" title="Mount local PC folder">📂 Mount</button>
            <button type="button" class="vt-act-btn vt-act-teal" onclick="VASPAN_TERMINAL.loadDirIntoVaspAn('')" title="Load active directory into VaspAn 3D Viewer &amp; Plots">⚡ Load CWD</button>
            <button type="button" class="vt-act-btn vt-act-amber" onclick="VASPAN_TERMINAL.runQuickCmd('vasp save')" title="Save generated VASP files into active directory">💾 Save CWD</button>
            <span class="vt-tb-sep"></span>
            <button type="button" id="vaspan-term-sb-btn" class="vt-act-btn is-active" onclick="VASPAN_TERMINAL.toggleSidebar()" title="Toggle File Explorer sidebar">◧ Files</button>
            <button type="button" class="vt-act-btn vt-act-icon" onclick="VASPAN_TERMINAL.adjustFontSize(-1)" title="Decrease terminal font size (Ctrl+-)">A−</button>
            <button type="button" class="vt-act-btn vt-act-icon" onclick="VASPAN_TERMINAL.adjustFontSize(1)" title="Increase terminal font size (Ctrl+=)">A+</button>
            <button type="button" id="vaspan-term-stop-btn" class="vt-act-btn vt-act-danger" style="display:none;" onclick="VASPAN_TERMINAL.stopCommand()">⏹ Stop</button>
            <button type="button" class="vt-act-btn" onclick="VASPAN_TERMINAL.clearScreen()" title="Clear terminal (Ctrl+L)">🧹 Clear</button>
            <button type="button" id="vaspan-term-fs-btn" class="vt-act-btn vt-act-fs" onclick="VASPAN_TERMINAL.toggleFullscreen()" title="Expand Terminal to Full Screen (Alt+Enter / F11)">⛶ Fullscreen</button>
            <button type="button" id="vaspan-term-osfs-btn" class="vt-act-btn" style="display:none;" onclick="VASPAN_TERMINAL.toggleNativeOsFullscreen()" title="Browser Monitor Fullscreen (F11)">🖥️</button>
            <button type="button" id="vaspan-term-back3d-btn" class="vt-act-btn" onclick="VASPAN_APP.switchStagePane('builder')" title="Return to 3D Structure View">🧱 3D</button>
          </div>
        </div>

        <!-- Collapsible Native OS Bridge Bar -->
        <div id="vaspan-term-bridge-bar" class="vt-bridge-bar" style="display:none;">
          <div id="vaspan-bridge-connected-row" class="vt-bridge-row" style="display:none;">
            <span style="font-weight:700;color:var(--vt-prompt);font-size:11.5px;white-space:nowrap;">🟢 OS Bridge:</span>
            <code id="vaspan-bridge-conn-info" style="font-size:11.2px;padding:2px 7px;border-radius:5px;background:var(--vt-bg-deep);border:1px solid var(--vt-border-sub);color:var(--vt-cyan);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:440px;"></code>
            <button type="button" class="vt-act-btn vt-act-disc" onclick="VASPAN_TERMINAL.disconnectBridge()" title="Disconnect browser from OS Bridge and clear session token">⏏ Disconnect</button>
            <button type="button" class="vt-act-btn vt-act-danger" onclick="VASPAN_TERMINAL.shutdownBridgeServer()" title="Stop the local Python OS Bridge server process and disconnect">⏻ Stop Server</button>
            <button type="button" class="vt-act-btn" onclick="VASPAN_TERMINAL.toggleBridgePanel()" style="margin-left:auto;" title="Hide connection details">✕</button>
          </div>
          <div id="vaspan-bridge-offline-row" class="vt-bridge-row">
            <span style="font-weight:700;color:#fde68a;font-size:12px;">🖥️ Local OS Shell Bridge:</span>
            <input type="text" id="vaspan-bridge-url-in" class="vt-bridge-in" style="width:176px;" value="${_esc(STATE.bridgeUrl)}" placeholder="http://127.0.0.1:8766" />
            <input type="text" id="vaspan-bridge-tok-in" class="vt-bridge-in" style="width:146px;" value="${_esc(STATE.bridgeToken)}" placeholder="Token VA-XXXX-XXXX" onkeydown="if(event.key==='Enter')VASPAN_TERMINAL.connectBridge()" />
            <button type="button" class="vt-act-btn vt-act-teal" onclick="VASPAN_TERMINAL.connectBridge()">🔌 Connect</button>
            <button type="button" class="vt-act-btn" onclick="VASPAN_TERMINAL.downloadBridgeBundle()">⬇️ Download Bridge (.py / .bat)</button>
          </div>
          <div id="vaspan-bridge-offline-hint" class="vt-bridge-hint">
            Run <code>start_vaspan_terminal_bridge.bat</code> (or <code>python vaspan_terminal_bridge.py</code>), paste the printed <code>VA-XXXX-XXXX</code> token above, and click <strong>Connect</strong> for full PowerShell/CMD/Bash, all drives, Python, VASPKIT, Phonopy &amp; SSH.
          </div>
        </div>

        <!-- Row 2: Clickable Breadcrumb Path Bar + Quick Command Macros -->
        <div class="vt-subbar">
          <div class="vt-crumb-wrap">
            <button type="button" class="vt-fi-mini-btn" onclick="VASPAN_TERMINAL.navUpSmart()" title="Go to parent directory (cd ..)">⬆️</button>
            <div id="vaspan-term-breadcrumbs" class="vt-breadcrumbs"></div>
            <button type="button" class="vt-fi-mini-btn" onclick="VASPAN_TERMINAL.copyCurrentPath()" title="Copy full current path">📋</button>
            <button type="button" class="vt-fi-mini-btn" onclick="VASPAN_TERMINAL.refreshFileInspector()" title="Refresh directory">↻</button>
          </div>
          <div class="vt-chips-strip">
            ${[
              ["ls", "ls"], ["ll", "ll"], ["vasp status", "vasp status"],
              ["vasp load", "vasp load"], ["vasp save", "vasp save"],
              ["cat INCAR", "cat INCAR"], ["vasp grep-e", "vasp grep-e"],
              ["vasp check", "vasp check"], ["tree 2", "tree 2"], ["help", "help"]
            ].map(([lbl, c]) => `<button type="button" class="vt-chip" onclick="VASPAN_TERMINAL.runQuickCmd('${_esc(c)}')">${_esc(lbl)}</button>`).join("")}
          </div>
        </div>

        <!-- Split Workspace: Resizable File Inspector + Drag Handle + High-FPS Terminal -->
        <div id="vaspan-term-split-body" class="vt-split-body">
          <div class="vt-file-inspector">
            <div class="vt-fi-head">
              <div id="vaspan-term-drives" class="vt-drives-row"></div>
              <div class="vt-fi-filter-row">
                <input type="text" id="vaspan-term-fi-filter" class="vt-fi-filter-in" placeholder="🔍 Filter folders &amp; files..." oninput="VASPAN_TERMINAL.onFilterInput(this.value)" />
                <span id="vaspan-term-fi-count" class="vt-fi-count"></span>
              </div>
            </div>
            <div id="vaspan-term-file-list" class="vt-fi-list"></div>
            <div class="vt-fi-footer">
              <button type="button" id="vaspan-term-settings-btn" class="vt-settings-btn" onclick="VASPAN_TERMINAL.openSettingsModal()" title="Customize Terminal Theme, Colors, Font &amp; Display">
                <span>⚙️ Display &amp; Theme</span>
                <span class="vt-theme-badge"><span id="vaspan-term-theme-dot" class="vt-theme-dot"></span><span id="vaspan-term-theme-lbl">Midnight Slate</span></span>
              </button>
            </div>
          </div>

          <div class="vt-splitter" onpointerdown="VASPAN_TERMINAL.startSplitterDrag(event)" title="Drag to resize File Explorer"></div>

          <div class="vt-console-col">
            <div id="vaspan-term-editor-wrap" class="vt-editor-drawer" style="display:none;">
              <div class="vt-editor-bar">
                <strong id="vaspan-term-editor-title">📝 File Editor</strong>
                <div style="display:flex;gap:6px;">
                  <button type="button" id="vaspan-term-editor-save" class="vt-act-btn vt-act-teal" onclick="VASPAN_TERMINAL.saveEditorToDisk()">💾 Save to Disk</button>
                  <button type="button" class="vt-act-btn" onclick="VASPAN_TERMINAL.closeEditor()">✕ Close</button>
                </div>
              </div>
              <textarea id="vaspan-term-editor-ta" class="vt-editor-ta" spellcheck="false"></textarea>
            </div>

            <div id="vaspan-term-output-full" class="vt-output" onclick="if(!window.getSelection()?.toString())document.getElementById('vaspan-term-input-full')?.focus()"></div>
            <div class="vt-input-row">
              <button type="button" id="vaspan-term-input-settings-btn" class="vt-input-gear-btn" style="display:none;" onclick="VASPAN_TERMINAL.openSettingsModal()" title="Terminal Display &amp; Theme Settings">⚙️</button>
              <span id="vaspan-term-prompt-full" class="vt-prompt">vaspan:~/active-workspace$</span>
              <input type="text" id="vaspan-term-input-full" class="vt-cmd-input" autocomplete="off" spellcheck="false"
                placeholder="Type command (ls, cd Folder Name, cat INCAR, grep TOTEN OUTCAR, vasp load, help) — Tab autocompletes · Alt+Enter Fullscreen"
                onkeydown="VASPAN_TERMINAL.onInputKeyDown(event, 'vaspan-term-input-full')" />
              <button type="button" class="vt-run-btn" onclick="VASPAN_TERMINAL.executeLine(document.getElementById('vaspan-term-input-full').value, 'vaspan-term-input-full')">↵ Run</button>
            </div>
          </div>
        </div>

        <!-- Display & Theme Settings Modal (Inside #vaspan-term-shell; closes ONLY via ✕ Close!) -->
        <div id="vaspan-term-settings-modal" class="vt-modal-overlay" style="display:none;" role="dialog" aria-modal="true" aria-label="Terminal Display &amp; Theme Settings">
          <div class="vt-modal-card">
            <div class="vt-modal-head">
              <div style="display:flex;align-items:center;gap:8px;">
                <span style="font-size:16px;">⚙️</span>
                <div>
                  <div class="vt-modal-title">Terminal Display &amp; Appearance</div>
                  <div class="vt-modal-sub">Customize color themes, custom colors, typography, prompt &amp; layout (auto-saved)</div>
                </div>
              </div>
              <div style="display:flex;align-items:center;gap:6px;">
                <button type="button" class="vt-act-btn" onclick="VASPAN_TERMINAL.resetAllPrefs()" title="Reset all Terminal settings to defaults">↺ Defaults</button>
                <button type="button" id="vaspan-term-settings-close-btn" class="vt-act-btn vt-act-danger" onclick="VASPAN_TERMINAL.closeSettingsModal()">✕ Close</button>
              </div>
            </div>
            <div id="vaspan-term-settings-body" class="vt-modal-body"></div>
          </div>
        </div>
      </div>
    `;
  }

  function buildMiniTerminalHtml() {
    return `
      <div class="vt-mini-wrap">
        <div class="vt-mini-bar">
          <span style="font-weight:700;color:#e2e8f0;font-size:11px;">💻 Terminal</span>
          <button type="button" class="vt-chip" onclick="VASPAN_TERMINAL.runQuickCmd('ls')">ls</button>
          <button type="button" class="vt-chip" onclick="VASPAN_TERMINAL.runQuickCmd('vasp status')">status</button>
          <button type="button" class="vt-chip" onclick="VASPAN_TERMINAL.runQuickCmd('vasp load')">⚡ load</button>
          <button type="button" class="vt-chip" onclick="VASPAN_TERMINAL.runQuickCmd('vasp save')">💾 save</button>
          <button type="button" class="vt-chip" onclick="VASPAN_TERMINAL.runQuickCmd('help')">help</button>
          <div style="margin-left:auto;display:flex;gap:5px;">
            <button type="button" class="vt-chip" onclick="VASPAN_APP.switchStagePane('terminal')" title="Open full terminal tab">↗ Tab</button>
            <button type="button" class="vt-chip vt-chip-expand" onclick="VASPAN_TERMINAL.setFullscreen(true)" title="Open Fullscreen Terminal (Esc to exit)">⛶ Fullscreen</button>
          </div>
        </div>
        <div id="vaspan-term-output-mini" class="vt-output vt-output-mini" onclick="if(!window.getSelection()?.toString())document.getElementById('vaspan-term-input-mini')?.focus()"></div>
        <div class="vt-input-row vt-input-row-mini">
          <span id="vaspan-term-prompt-mini" class="vt-prompt">vaspan:~/active-workspace$</span>
          <input type="text" id="vaspan-term-input-mini" class="vt-cmd-input" autocomplete="off" spellcheck="false"
            placeholder="ls, cd, cat INCAR, vasp load, help..."
            onkeydown="VASPAN_TERMINAL.onInputKeyDown(event, 'vaspan-term-input-mini')" />
        </div>
      </div>
    `;
  }

  function init() {
    const fullMount = document.getElementById("vaspan-pane-terminal");
    if (fullMount && !fullMount.dataset.vtReady) {
      fullMount.dataset.vtReady = "1";
      fullMount.innerHTML = buildFullTerminalHtml();
    }
    const miniMount = document.getElementById("vaspan-bottom-pane-terminal");
    if (miniMount && !miniMount.dataset.vtReady) {
      miniMount.dataset.vtReady = "1";
      miniMount.innerHTML = buildMiniTerminalHtml();
    }
    if (!STATE.lines.length) {
      appendOutputHtml(`<span class="vt-c-teal" style="font-weight:700;">⚡ VaspAn Interactive Terminal v402</span> <span class="vt-c-dim">— Smooth Fullscreen Folder Shell &amp; Native OS Bridge</span>`);
      appendOutputHtml(`<span class="vt-c-dim">Type </span><span class="vt-c-amber">help</span><span class="vt-c-dim">, click </span><span class="vt-c-cyan">⛶ Fullscreen</span><span class="vt-c-dim"> (or </span><span class="vt-c-amber">Alt+Enter</span><span class="vt-c-dim">), </span><span class="vt-c-amber">mount</span><span class="vt-c-dim"> a PC folder, or switch to </span><span class="vt-c-cyan">🖥️ OS Shell</span><span class="vt-c-dim">.</span>`);
    }
    ensureOutputSynced("both");
    syncTerminalChrome();
    refreshFileInspector();
  }

  // ---- Public API ----
  global.VASPAN_TERMINAL = {
    STATE,
    init,
    executeLine,
    onInputKeyDown,
    runQuickCmd: (cmd) => executeLine(cmd),
    clearScreen: clearOutputDom,
    setFullscreen,
    toggleFullscreen,
    toggleNativeOsFullscreen,
    toggleSidebar,
    adjustFontSize,
    startSplitterDrag,
    copyCurrentPath,
    onFilterInput,
    ensureOutputSynced,
    openSettingsModal,
    closeSettingsModal,
    setPref,
    setCustomColor,
    resetThemeColors,
    resetAllPrefs,
    setMode: async (m) => {
      STATE.mode = m === "bridge" ? "bridge" : "fsa";
      if (STATE.mode === "bridge" && !STATE.bridgeConnected) {
        STATE.bridgePanelOpen = true;
        const st = await probeBridgeStatus();
        if (st && STATE.bridgeToken) await connectBridge(STATE.bridgeUrl, STATE.bridgeToken);
      }
      syncTerminalChrome();
      await refreshFileInspector();
    },
    setBridgeShell: (sh) => { STATE.bridgeShell = sh || "auto"; },
    connectBridge,
    disconnectBridge,
    shutdownBridgeServer,
    toggleBridgePanel,
    stopCommand: killBridgeProcess,
    downloadBridgeBundle,
    refreshFileInspector,
    openFileInEditor,
    saveEditorToDisk,
    closeEditor,
    loadDirIntoVaspAn: (p) => loadCurrentDirIntoVaspAn(p),
    selectFsaRoot: async (rootId) => {
      STATE.fsaRootId = rootId;
      STATE.fsaPath = [];
      STATE.filterQuery = "";
      await refreshFileInspector();
      printInfo(`Switched mounted root → ${getFsaPwdString()}`);
    },
    navFsaSub: async (sub) => {
      STATE.fsaPath = [...STATE.fsaPath, sub];
      STATE.filterQuery = "";
      const flt = document.getElementById("vaspan-term-fi-filter");
      if (flt) flt.value = "";
      await refreshFileInspector();
    },
    navFsaUp: async () => {
      if (STATE.fsaPath.length) STATE.fsaPath.pop();
      STATE.filterQuery = "";
      await refreshFileInspector();
    },
    navFsaDepth: async (depth) => {
      STATE.fsaPath = STATE.fsaPath.slice(0, Math.max(0, depth));
      STATE.filterQuery = "";
      await refreshFileInspector();
    },
    navBridgePath: async (fullPath) => {
      STATE.bridgeCwd = fullPath;
      STATE.filterQuery = "";
      await refreshFileInspector();
    },
    navUpSmart: async () => {
      if (STATE.mode === "bridge" && STATE.bridgeConnected) {
        if (STATE.bridgeListing.parent) await global.VASPAN_TERMINAL.navBridgePath(STATE.bridgeListing.parent);
      } else {
        await global.VASPAN_TERMINAL.navFsaUp();
      }
    },
    onTreeFolderActivated: (rootId, relPath) => {
      if (!rootId) return;
      const roots = global.VASPAN_TREE?.STATE?.roots || [];
      const segs = String(relPath || "").replace(/\\/g, "/").split("/").filter(Boolean);
      const matchRoot = roots.find(r => r.id === rootId)
        || roots.find(r => !_isDriveSlashRoot(r.name) && _cleanRootLabel(r.name) === segs[0])
        || roots[0];
      if (matchRoot) {
        STATE.fsaRootId = matchRoot.id;
        STATE.fsaPath = (!_isDriveSlashRoot(matchRoot.name) && segs[0] === _cleanRootLabel(matchRoot.name))
          ? segs.slice(1)
          : segs;
        if (STATE.mode === "fsa") refreshFileInspector();
      }
    }
  };
})(typeof window !== "undefined" ? window : globalThis);
