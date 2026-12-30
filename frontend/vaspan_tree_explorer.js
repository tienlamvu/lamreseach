// ============================================================================
// VaspAn — Materials Studio / CastAn-Identical Lazy Folder & Drive Tree Explorer (v432)
// 100% visual & functional parity with CastAn (castep_tree_explorer.js):
//   (1) Native Browser File System Access API (Chrome/Edge, zero server)
//       + IndexedDB handle persistence, isSameEntry deduplication & 1-click Reconnect
//   (2) Local OS Bridge (vaspan_terminal_bridge.py) & FastAPI Drive/Path Scan (C:\, D:\, E:\)
//   (3) Fallback <input webkitdirectory> virtual tree (Firefox/Safari)
//   (4) Exact Materials Studio dotted tree lines, [+]/[-] toggles, crisp SVG icons,
//       green VASP-run indicator dot, hover action pills (▶ Open, ⚡ Scan Subfolder, ↻ Refresh, × Unmount)
//   (5) Smart click-file -> auto-loads folder & switches to matching VaspAn analysis pane
//   (6) Direct write-back of POSCAR/INCAR/KPOINTS/submit.sh & full VASPAN_TERMINAL compatibility
// ============================================================================

(function (global) {
  "use strict";

  const IDB_NAME = "matsci_vaspan_tree_idb_v1";
  const IDB_STORE = "roots";
  const SKIP_DIRS = new Set([
    ".git", ".svn", ".hg", "node_modules", "__pycache__",
    "$recycle.bin", "system volume information", "windows", "programdata", "recovery"
  ]);

  const VASP_NAMES = new Set([
    "poscar", "contcar", "incar", "kpoints", "potcar", "oszicar", "outcar",
    "eigenval", "procar", "doscar", "vasprun.xml", "locpot", "chgcar",
    "chg", "parchg", "elfcar", "xdatcar", "ibzkpt", "pcdat", "report",
    "acf.dat", "bcf.dat", "avf.dat", "total_dos.dat", "band.yaml",
    "thermal_properties.yaml", "submit.sh", "run.sh"
  ]);
  const VASP_TRIGGER_NAMES = new Set([
    "poscar", "contcar", "incar", "kpoints", "potcar", "oszicar", "outcar",
    "eigenval", "procar", "doscar", "vasprun.xml", "locpot", "chgcar",
    "parchg", "elfcar", "xdatcar", "acf.dat", "total_dos.dat"
  ]);
  const VASP_EXT_RE = /\.(vasp|cif|cell|xsd|xyz|xml|yaml|sh|slurm|pbs|dat|csv|txt|json)$/i;
  const VASP_TRIGGER_EXT_RE = /\.(vasp|cif|cell|xsd|xyz)$/i;

  const STATE = {
    roots: [],
    nodesById: new Map(),
    activeFolderId: null,
    activeFileKey: null,
    vaspOnlyFiles: false,
    nextSeq: 1,
    searchQuery: "",
    idbReady: false
  };

  function _esc(s) {
    return String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function _natCmp(a, b) {
    return String(a || "").localeCompare(String(b || ""), undefined, { numeric: true, sensitivity: "base" });
  }

  function _toast(msg, type = "info") {
    if (typeof global.showToast === "function") global.showToast(msg, type);
  }

  function isVaspFile(fname) {
    const low = String(fname || "").toLowerCase();
    if (VASP_NAMES.has(low)) return true;
    if (/^(poscar|contcar|incar|kpoints|potcar|oszicar|outcar|eigenval|procar|doscar|locpot|chgcar|parchg|elfcar|xdatcar|vasprun)/i.test(low)) return true;
    return VASP_EXT_RE.test(low);
  }

  function _isVaspJobTriggerFile(fname) {
    const low = String(fname || "").toLowerCase();
    if (VASP_TRIGGER_NAMES.has(low)) return true;
    if (/^(poscar|contcar|incar|kpoints|oszicar|outcar|eigenval|procar|doscar|locpot|chgcar|parchg|elfcar|xdatcar|vasprun)/i.test(low)) return true;
    return VASP_TRIGGER_EXT_RE.test(low);
  }

  // ---------- Authentic Materials Studio / CastAn Crisp SVG Icons ----------

  const ICON_FOLDER_CLOSED = `<svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><path d="M1.5 3.2A1.2 1.2 0 0 1 2.7 2h3.4l1.3 1.4h5.9a1.2 1.2 0 0 1 1.2 1.2v7.7a1.2 1.2 0 0 1-1.2 1.2H2.7a1.2 1.2 0 0 1-1.2-1.2V3.2z" fill="#f7d560" stroke="#9a7416" stroke-width="1"/><path d="M1.8 5.2h12.4" stroke="#d9a62e" stroke-width="0.8"/></svg>`;
  const ICON_FOLDER_OPEN = `<svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><path d="M1.5 3.2A1.2 1.2 0 0 1 2.7 2h3.3l1.3 1.3h5.4a1.1 1.1 0 0 1 1.1 1.1v1.4H2.4L1.5 12V3.2z" fill="#e8be3c" stroke="#9a7416" stroke-width="1"/><path d="M2.6 5.6h12.1l-1.5 7.4a.9.9 0 0 1-.9.7H2.1a.7.7 0 0 1-.7-.9l1.2-7.2z" fill="#fbe07c" stroke="#9a7416" stroke-width="1"/></svg>`;
  const ICON_DRIVE = `<svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><rect x="1.5" y="4" width="13" height="8" rx="1.6" fill="#e2e8f0" stroke="#475569" stroke-width="1.1"/><rect x="2.5" y="9" width="11" height="2" rx="0.6" fill="#94a3b8"/><circle cx="11.8" cy="6.6" r="1.1" fill="#16a34a"/></svg>`;

  function _getFileIcon(fname) {
    const low = String(fname || "").toLowerCase();
    // 1. 3D Crystal Structure (POSCAR, CONTCAR, *.vasp, *.cif, *.cell, *.xsd, *.xyz)
    if (/^(poscar|contcar)/.test(low) || /\.(vasp|cif|xsd|cell|xyz|msi)$/i.test(low)) {
      return `<svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><line x1="4.5" y1="5" x2="10.8" y2="3.8" stroke="#334155" stroke-width="1.1"/><line x1="4.5" y1="5" x2="7.5" y2="11.5" stroke="#334155" stroke-width="1.1"/><line x1="10.8" y1="3.8" x2="12.2" y2="10.5" stroke="#334155" stroke-width="1.1"/><line x1="7.5" y1="11.5" x2="12.2" y2="10.5" stroke="#334155" stroke-width="1.1"/><circle cx="4.5" cy="5" r="2.2" fill="#dc2626" stroke="#7f1d1d" stroke-width="0.7"/><circle cx="10.8" cy="3.8" r="2.0" fill="#2563eb" stroke="#1e3a8a" stroke-width="0.7"/><circle cx="7.5" cy="11.5" r="2.1" fill="#0f766e" stroke="#134e4a" stroke-width="0.7"/><circle cx="12.2" cy="10.5" r="1.7" fill="#f59e0b" stroke="#92400e" stroke-width="0.7"/></svg>`;
    }
    // 2. Band / PDOS / Phonon Dispersion (EIGENVAL, PROCAR, DOSCAR, total_dos.dat, band.yaml)
    if (/^(eigenval|procar|doscar|total_dos|band\.yaml)/.test(low)) {
      return `<svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><path d="M1.5 5.3c1.6-2.4 3.2-2.4 4.8 0s3.2 2.4 4.8 0 2.4-2 3.4-.4" fill="none" stroke="#15803d" stroke-width="1.4" stroke-linecap="round"/><path d="M1.5 9.2c1.6-2.4 3.2-2.4 4.8 0s3.2 2.4 4.8 0 2.4-2 3.4-.4" fill="none" stroke="#16a34a" stroke-width="1.3" stroke-linecap="round"/><path d="M1.5 12.5c1.6-2 3.2-2 4.8 0s3.2 2 4.8 0 2.4-1.6 3.4-.3" fill="none" stroke="#0d9488" stroke-width="1.2" stroke-linecap="round"/></svg>`;
    }
    // 3. Volumetric Charge / Potential / ELF (LOCPOT, CHGCAR, PARCHG, ELFCAR, *.cube)
    if (/^(locpot|chgcar|parchg|elfcar|chg\b)/.test(low) || low.endsWith(".cube")) {
      return `<svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><polygon points="8,1.6 13.8,4.8 8,8 2.2,4.8" fill="#fde68a" stroke="#b45309" stroke-width="0.9"/><polygon points="2.2,4.8 8,8 8,14.4 2.2,11.2" fill="#bae6fd" stroke="#0369a1" stroke-width="0.9"/><polygon points="13.8,4.8 8,8 8,14.4 13.8,11.2" fill="#ddd6fe" stroke="#6d28d9" stroke-width="0.9"/></svg>`;
    }
    // 4. Main VASP Output Logs (OUTCAR, OSZICAR, vasprun.xml)
    if (/^(outcar|oszicar|vasprun)/.test(low)) {
      return `<svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><path d="M3 1.5h6.8L13 4.7V14.5H3V1.5z" fill="#ffffff" stroke="#475569" stroke-width="1"/><path d="M9.5 1.5v3.3H13" fill="#e2e8f0" stroke="#475569" stroke-width="0.9"/><rect x="4.5" y="4" width="4" height="1.5" rx="0.4" fill="#2563eb"/><path d="M4.5 7.2h7M4.5 9.4h7M4.5 11.6h5" stroke="#1d4ed8" stroke-width="1.1"/></svg>`;
    }
    // 5. AIMD / Trajectory (XDATCAR, PCDAT)
    if (/^(xdatcar|pcdat)/.test(low)) {
      return `<svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><rect x="1.8" y="2.2" width="8.5" height="7" rx="1" fill="#f8fafc" stroke="#64748b" stroke-width="0.9"/><rect x="3.8" y="4.5" width="8.5" height="7" rx="1" fill="#ffffff" stroke="#475569" stroke-width="0.9"/><rect x="5.8" y="6.8" width="8.5" height="7" rx="1" fill="#eef2ff" stroke="#1e40af" stroke-width="1"/><circle cx="8.8" cy="10.2" r="1.2" fill="#dc2626"/><circle cx="11.6" cy="9.5" r="1.1" fill="#2563eb"/></svg>`;
    }
    // 6. VASP Input / Job Scripts (INCAR, KPOINTS, POTCAR, submit.sh, run.sh, ACF.dat)
    if (/^(incar|kpoints|potcar|ibzkpt|acf\.dat|bcf\.dat|avf\.dat|submit|run)/.test(low) || /\.(sh|slurm|pbs|dat|csv|txt)$/i.test(low)) {
      return `<svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><path d="M3 1.5h6.8L13 4.7V14.5H3V1.5z" fill="#ffffff" stroke="#64748b" stroke-width="1"/><path d="M9.5 1.5v3.3H13" fill="#f1f5f9" stroke="#64748b" stroke-width="0.9"/><path d="M4.8 7h6.4M4.8 9.4h6.4M4.8 11.8h4.2" stroke="#94a3b8" stroke-width="1"/></svg>`;
    }
    return `<svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><path d="M3.2 1.8h6.4L12.8 5v9.2H3.2V1.8z" fill="#f8fafc" stroke="#94a3b8" stroke-width="1"/><path d="M9.4 1.8V5h3.4" fill="#e2e8f0" stroke="#94a3b8" stroke-width="0.9"/></svg>`;
  }

  // ---------- IndexedDB Persistence for FileSystemDirectoryHandle ----------

  function _openIdb() {
    return new Promise((resolve, reject) => {
      if (typeof indexedDB === "undefined") return reject(new Error("No IndexedDB"));
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = (ev) => {
        const db = ev.target.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) db.createObjectStore(IDB_STORE, { keyPath: "id" });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function _saveRootHandle(id, name, handle) {
    try {
      const db = await _openIdb();
      await new Promise((res, rej) => {
        const tx = db.transaction(IDB_STORE, "readwrite");
        tx.objectStore(IDB_STORE).put({ id, name, handle, savedAt: Date.now() });
        tx.oncomplete = () => res(true);
        tx.onerror = () => rej(tx.error);
      });
      db.close();
    } catch (_) {}
  }

  async function _deleteRootHandle(id) {
    try {
      const db = await _openIdb();
      await new Promise((res, rej) => {
        const tx = db.transaction(IDB_STORE, "readwrite");
        tx.objectStore(IDB_STORE).delete(id);
        tx.oncomplete = () => res(true);
        tx.onerror = () => rej(tx.error);
      });
      db.close();
    } catch (_) {}
  }

  async function _loadSavedRootHandles() {
    try {
      const db = await _openIdb();
      const rows = await new Promise((res, rej) => {
        const tx = db.transaction(IDB_STORE, "readonly");
        const req = tx.objectStore(IDB_STORE).getAll();
        req.onsuccess = () => res(req.result || []);
        req.onerror = () => rej(req.error);
      });
      db.close();
      return Array.isArray(rows) ? rows.sort((a, b) => (a.savedAt || 0) - (b.savedAt || 0)) : [];
    } catch (_) {
      return [];
    }
  }

  // ---------- Tree Node Construction & Lazy Enumeration ----------

  function _makeNode(opts) {
    const id = opts.id || `vt_${STATE.nextSeq++}_${Date.now().toString(36)}`;
    const node = {
      id,
      name: opts.name || "Folder",
      relPath: opts.relPath || opts.name || "",
      fullPath: opts.fullPath || "",
      kind: opts.kind || "dir",               // "dir" | "drive"
      sourceType: opts.sourceType || "fsa",   // "fsa" | "fallback" | "bridge" | "backend"
      dirHandle: opts.dirHandle || null,
      needsPermission: Boolean(opts.needsPermission),
      isRoot: Boolean(opts.isRoot),
      parentId: opts.parentId || null,
      rootId: opts.rootId || id,
      expanded: Boolean(opts.expanded),
      loaded: Boolean(opts.loaded),
      loading: false,
      subfolders: Array.isArray(opts.subfolders) ? opts.subfolders : [],
      files: Array.isArray(opts.files) ? opts.files : [], // [{ name, handle?, fileObj?, size? }]
      hasVaspFiles: Boolean(opts.hasVaspFiles),
      vaspFileCount: Number(opts.vaspFileCount || 0),
      apiBase: opts.apiBase || "",
      bridgeUrl: opts.bridgeUrl || "",
      bridgeToken: opts.bridgeToken || "",
      idbKey: opts.idbKey || null
    };
    STATE.nodesById.set(id, node);
    return node;
  }

  function _syncVaspCounts(node) {
    node.vaspFileCount = (node.files || []).filter(f => _isVaspJobTriggerFile(f.name)).length;
    node.hasVaspFiles = node.vaspFileCount > 0;
  }

  function _joinRelPath(parentRel, name) {
    const base = String(parentRel || "").replace(/[\\/]+$/, "");
    return base ? `${base}/${name}` : name;
  }

  function _pruneNodeTree(n) {
    if (!n) return;
    STATE.nodesById.delete(n.id);
    (n.subfolders || []).forEach(_pruneNodeTree);
  }

  function _pruneMissingSubfolders(prevByName, seenDirNames) {
    let prunedAny = false;
    prevByName.forEach((oldChild, oldName) => {
      if (!seenDirNames.has(oldName)) {
        _pruneNodeTree(oldChild);
        prunedAny = true;
      }
    });
    if (prunedAny && STATE.activeFolderId && !STATE.nodesById.has(STATE.activeFolderId)) {
      STATE.activeFolderId = null;
      STATE.activeFileKey = null;
    }
  }

  async function ensureNodeLoaded(node, { force = false, interactive = true } = {}) {
    if (!node) return false;
    if (node.loaded && !force) return true;
    if (node.loading && node._loadPromise) {
      const prevOk = await node._loadPromise;
      if (!force) return prevOk;
    } else if (node.loading) {
      return false;
    }

    const runLoad = async () => {
      node.loading = true;
      renderTree();

      try {
        if (node.sourceType === "fsa" && node.dirHandle) {
          if (typeof node.dirHandle.queryPermission === "function") {
            let perm = await node.dirHandle.queryPermission({ mode: "read" });
            if (perm !== "granted") {
              if (!interactive) {
                node.needsPermission = true;
                node.loading = false;
                renderTree();
                return false;
              }
              perm = await node.dirHandle.requestPermission({ mode: "readwrite" })
                .catch(() => node.dirHandle.requestPermission({ mode: "read" }));
              if (perm !== "granted") {
                node.needsPermission = true;
                node.loading = false;
                renderTree();
                _toast(`Permission needed to browse "${node.name}".`, "warn");
                return false;
              }
            }
            node.needsPermission = false;
          }

          const prevByName = new Map();
          (node.subfolders || []).forEach(d => prevByName.set(d.name, d));
          const seenDirNames = new Set();

          const dirs = [], files = [];
          for await (const [name, handle] of node.dirHandle.entries()) {
            if (handle.kind === "directory") {
              const low = name.toLowerCase();
              if (SKIP_DIRS.has(low) || name.startsWith(".")) continue;
              seenDirNames.add(name);
              const childRel = _joinRelPath(node.relPath, name);
              const existing = prevByName.get(name);
              if (existing) {
                // Always preserve existing node identity, expanded state & loaded subtree in-place
                existing.dirHandle = handle;
                existing.relPath = childRel;
                existing.parentId = node.id;
                existing.rootId = node.rootId;
                existing.needsPermission = false;
                dirs.push(existing);
              } else {
                dirs.push(_makeNode({
                  name,
                  relPath: childRel,
                  kind: "dir",
                  sourceType: "fsa",
                  dirHandle: handle,
                  isRoot: false,
                  parentId: node.id,
                  rootId: node.rootId,
                  expanded: false
                }));
              }
            } else if (handle.kind === "file") {
              files.push({ name, handle, size: 0 });
            }
          }
          dirs.sort((a, b) => _natCmp(a.name, b.name));
          files.sort((a, b) => _natCmp(a.name, b.name));
          node.subfolders = dirs;
          node.files = files;
          _pruneMissingSubfolders(prevByName, seenDirNames);
          _syncVaspCounts(node);
          node.loaded = true;
          return true;
        }

        if (node.sourceType === "bridge") {
          const bUrl = node.bridgeUrl || (global.VASPAN_TERMINAL?.STATE?.bridgeUrl) || "http://127.0.0.1:8766";
          const bTok = node.bridgeToken || (global.VASPAN_TERMINAL?.STATE?.bridgeToken) || "";
          const headers = bTok ? { "X-VaspAn-Token": bTok } : {};
          const resp = await fetch(`${bUrl}/api/ls?path=${encodeURIComponent(node.fullPath || "")}`, { headers });
          if (!resp.ok) throw new Error(`Bridge HTTP ${resp.status}`);
          const data = await resp.json();
          const prevByName = new Map();
          (node.subfolders || []).forEach(d => prevByName.set(d.name, d));
          const seenDirNames = new Set();

          const dirs = [];
          const files = [];
          const sep = (data.cwd || node.fullPath || "").includes("\\") ? "\\" : "/";
          const basePath = String(data.cwd || node.fullPath || "").replace(/[\\/]+$/, "");
          for (const item of (data.entries || [])) {
            if (item.is_dir) {
              if (SKIP_DIRS.has(String(item.name || "").toLowerCase())) continue;
              seenDirNames.add(item.name);
              const childPath = item.path || `${basePath}${sep}${item.name}`;
              const existing = prevByName.get(item.name);
              if (existing) {
                existing.relPath = childPath;
                existing.fullPath = childPath;
                existing.parentId = node.id;
                existing.rootId = node.rootId;
                existing.bridgeUrl = bUrl;
                existing.bridgeToken = bTok;
                existing.needsPermission = false;
                dirs.push(existing);
              } else {
                dirs.push(_makeNode({
                  name: item.name,
                  relPath: childPath,
                  fullPath: childPath,
                  kind: /^[A-Za-z]:\\?$/.test(item.name) ? "drive" : "dir",
                  sourceType: "bridge",
                  isRoot: false,
                  parentId: node.id,
                  rootId: node.rootId,
                  bridgeUrl: bUrl,
                  bridgeToken: bTok,
                  expanded: false
                }));
              }
            } else {
              files.push({ name: item.name, size: item.size || 0, fullPath: item.path || `${basePath}${sep}${item.name}` });
            }
          }
          dirs.sort((a, b) => _natCmp(a.name, b.name));
          files.sort((a, b) => _natCmp(a.name, b.name));
          node.subfolders = dirs;
          node.files = files;
          _pruneMissingSubfolders(prevByName, seenDirNames);
          _syncVaspCounts(node);
          node.loaded = true;
          return true;
        }

        if (node.sourceType === "backend") {
          const base = node.apiBase || "";
          const resp = await fetch(`${base}/api/castep/tree?path=${encodeURIComponent(node.fullPath || "")}&_t=${Date.now()}`);
          if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
          const data = await resp.json();
          const prevByName = new Map();
          (node.subfolders || []).forEach(d => prevByName.set(d.name, d));
          const seenDirNames = new Set();

          node.subfolders = (data.dirs || []).map(d => {
            seenDirNames.add(d.name);
            const existing = prevByName.get(d.name);
            if (existing) {
              existing.relPath = d.path;
              existing.fullPath = d.path;
              existing.parentId = node.id;
              existing.rootId = node.rootId;
              existing.apiBase = base;
              existing.needsPermission = false;
              return existing;
            }
            return _makeNode({
              name: d.name,
              relPath: d.path,
              fullPath: d.path,
              kind: d.is_drive ? "drive" : "dir",
              sourceType: "backend",
              isRoot: false,
              parentId: node.id,
              rootId: node.rootId,
              apiBase: base,
              expanded: false
            });
          });
          node.files = (data.files || []).map(f => ({ name: f.name, size: f.size || 0 }));
          _pruneMissingSubfolders(prevByName, seenDirNames);
          _syncVaspCounts(node);
          node.loaded = true;
          return true;
        }

        if (node.sourceType === "fallback") {
          node.loaded = true;
          return true;
        }
        return false;
      } catch (err) {
        console.warn("[VaspAnTree] load node failed:", err);
        _toast(`Could not open "${node.name}": ${err?.message || err}`, "warn");
        return false;
      } finally {
        node.loading = false;
        node._loadPromise = null;
        renderTree();
      }
    };

    node._loadPromise = runLoad();
    return node._loadPromise;
  }

  async function _refreshNodeSubtree(node, { interactive = false } = {}) {
    if (!node || node.sourceType === "fallback") return false;
    const ok = await ensureNodeLoaded(node, { force: true, interactive });
    if (!ok) return false;
    for (const sf of (node.subfolders || [])) {
      if (sf.expanded) {
        await _refreshNodeSubtree(sf, { interactive: false });
      }
    }
    return true;
  }

  // ---------- Mount Root / Drive / Path Entrypoints ----------

  async function mountRootFolder() {
    if (typeof window.showDirectoryPicker === "function") {
      try {
        const dirHandle = await window.showDirectoryPicker({ mode: "readwrite" })
          .catch(() => window.showDirectoryPicker({ mode: "read" }));
        // Deduplicate via native isSameEntry() just like CastAn!
        for (const r of STATE.roots) {
          if (r.sourceType === "fsa" && r.dirHandle && typeof r.dirHandle.isSameEntry === "function") {
            try {
              if (await r.dirHandle.isSameEntry(dirHandle)) {
                r.dirHandle = dirHandle;
                r.needsPermission = false;
                r.expanded = true;
                await _refreshNodeSubtree(r, { interactive: true });
                if (global.VASPAN_APP?.switchSidebarMode) global.VASPAN_APP.switchSidebarMode("tree");
                _toast(`🌳 Focused mounted folder "${r.name}"`, "info");
                return r;
              }
            } catch (_) {}
          }
        }
        const node = _makeNode({
          name: dirHandle.name,
          relPath: dirHandle.name,
          kind: "dir",
          sourceType: "fsa",
          dirHandle,
          isRoot: true,
          expanded: true
        });
        node.idbKey = node.id;
        STATE.roots.push(node);
        await ensureNodeLoaded(node, { force: true, interactive: true });
        _saveRootHandle(node.id, node.name, dirHandle);
        if (global.VASPAN_APP?.switchSidebarMode) global.VASPAN_APP.switchSidebarMode("tree");
        renderTree();
        if (node.hasVaspFiles) {
          await openFolderAsProject(node.id);
        } else {
          _toast(`🌳 Mounted "${node.name}" — expand subfolders to open any VASP calculation`, "success");
        }
        return node;
      } catch (e) {
        if (e && e.name === "AbortError") return null;
      }
    }
    const inp = document.getElementById("vaspan-tree-fallback-input");
    if (inp) { inp.value = ""; inp.click(); }
    return null;
  }

  // Mount raw OS Drive/Path via connected VaspAn OS Bridge (127.0.0.1:8766) or FastAPI (/api/castep/tree), or fallback to native picker!
  async function scanPathOrMount() {
    const inp = document.getElementById("vaspan-root-path-input");
    const targetPath = (inp?.value || "").trim();

    // 1) Try connected / running VaspAn OS Bridge (supports raw C:\, D:\, E:\, /home/...!)
    const termSt = global.VASPAN_TERMINAL?.STATE;
    const bridgeUrl = termSt?.bridgeUrl || "http://127.0.0.1:8766";
    const bridgeToken = termSt?.bridgeToken || "";
    if (termSt?.bridgeConnected || targetPath) {
      try {
        const headers = bridgeToken ? { "X-VaspAn-Token": bridgeToken } : {};
        const resp = await fetch(`${bridgeUrl}/api/ls?path=${encodeURIComponent(targetPath)}`, { headers });
        if (resp.ok) {
          const data = await resp.json();
          const normPath = data.cwd || targetPath || "/";
          const existing = STATE.roots.find(r => r.sourceType === "bridge" && r.fullPath === normPath);
          if (existing) {
            existing.expanded = true;
            await _refreshNodeSubtree(existing, { interactive: false });
            if (global.VASPAN_APP?.switchSidebarMode) global.VASPAN_APP.switchSidebarMode("tree");
            return existing;
          }
          const isDrive = /^[A-Za-z]:\\?$/.test(normPath);
          const label = isDrive ? normPath : (normPath.split(/[\\/]/).filter(Boolean).pop() || normPath);
          const node = _makeNode({
            name: label,
            relPath: normPath,
            fullPath: normPath,
            kind: isDrive ? "drive" : "dir",
            sourceType: "bridge",
            isRoot: true,
            expanded: true,
            bridgeUrl,
            bridgeToken
          });
          STATE.roots.push(node);
          await ensureNodeLoaded(node, { force: true });
          if (global.VASPAN_APP?.switchSidebarMode) global.VASPAN_APP.switchSidebarMode("tree");
          _toast(`💻 Mounted "${normPath}" via Local OS Bridge!`, "success");
          return node;
        }
      } catch (_) {}
    }

    // 2) Try local FastAPI server (/api/castep/tree) if running on 127.0.0.1:8000
    for (const base of ["", "http://127.0.0.1:8000", "http://localhost:8000"]) {
      try {
        const resp = await fetch(`${base}/api/castep/tree?path=${encodeURIComponent(targetPath)}&_t=${Date.now()}`);
        if (!resp.ok) continue;
        const data = await resp.json();
        const normPath = data.path || targetPath || "";
        const existing = STATE.roots.find(r => r.sourceType === "backend" && r.fullPath === normPath);
        if (existing) {
          existing.expanded = true;
          await _refreshNodeSubtree(existing, { interactive: false });
          if (global.VASPAN_APP?.switchSidebarMode) global.VASPAN_APP.switchSidebarMode("tree");
          return existing;
        }
        const label = data.name || (targetPath || "This PC (Local Drives)");
        const node = _makeNode({
          name: label,
          relPath: normPath || label,
          fullPath: normPath,
          kind: !targetPath ? "drive" : "dir",
          sourceType: "backend",
          isRoot: true,
          expanded: true,
          apiBase: base
        });
        STATE.roots.push(node);
        await ensureNodeLoaded(node, { force: true });
        if (global.VASPAN_APP?.switchSidebarMode) global.VASPAN_APP.switchSidebarMode("tree");
        _toast(`💻 Mounted "${label}" via Local Server!`, "success");
        return node;
      } catch (_) {}
    }

    // 3) No local bridge/server running -> open native browser folder picker cleanly!
    if (targetPath) {
      _toast("Local OS Bridge is not connected — opening browser folder picker instead (or connect OS Shell in Terminal tab for direct drive paths).", "info");
    }
    return mountRootFolder();
  }

  function handleFallbackFolderInput(ev) {
    const fileList = Array.from((ev && ev.target && ev.target.files) || []);
    if (!fileList.length) return;
    const rootName = (fileList[0].webkitRelativePath || "VASP_Workspace").split("/")[0];
    const dirMap = new Map();
    const getDir = (pathParts) => {
      const key = pathParts.join("/");
      if (dirMap.has(key)) return dirMap.get(key);
      const isRoot = pathParts.length === 1;
      const node = _makeNode({
        name: pathParts[pathParts.length - 1],
        relPath: key,
        kind: "dir",
        sourceType: "fallback",
        isRoot,
        loaded: true,
        expanded: isRoot
      });
      dirMap.set(key, node);
      if (!isRoot) {
        const parent = getDir(pathParts.slice(0, -1));
        node.parentId = parent.id;
        node.rootId = parent.rootId;
        parent.subfolders.push(node);
      }
      return node;
    };
    const rootNode = getDir([rootName]);
    fileList.forEach(file => {
      const parts = (file.webkitRelativePath || `${rootName}/${file.name}`).split(/[\\/]/).filter(Boolean);
      const folderNode = getDir(parts.slice(0, -1));
      folderNode.files.push({ name: file.name, fileObj: file, size: file.size });
    });
    dirMap.forEach(n => {
      n.subfolders.sort((a, b) => _natCmp(a.name, b.name));
      n.files.sort((a, b) => _natCmp(a.name, b.name));
      _syncVaspCounts(n);
    });
    STATE.roots.push(rootNode);
    if (global.VASPAN_APP?.switchSidebarMode) global.VASPAN_APP.switchSidebarMode("tree");
    renderTree();
    if (rootNode.hasVaspFiles) openFolderAsProject(rootNode.id);
    _toast(`🌳 Loaded folder tree "${rootName}" (${dirMap.size} folders, ${fileList.length} files)!`, "success");
    if (ev && ev.target) ev.target.value = "";
  }

  // ---------- Restore Saved Mounted Handles from IndexedDB ----------

  async function restoreSavedRoots() {
    if (STATE.idbReady) { renderTree(); return; }
    STATE.idbReady = true;
    const rows = await _loadSavedRootHandles();
    if (rows.length > 0) {
      for (const r of rows) {
        if (!r || !r.handle || STATE.roots.some(x => x.id === r.id)) continue;
        let hasPerm = false;
        try {
          if (typeof r.handle.queryPermission === "function") {
            hasPerm = (await r.handle.queryPermission({ mode: "read" })) === "granted";
          }
        } catch (_) {}
        const node = _makeNode({
          id: r.id,
          idbKey: r.id,
          name: r.name || r.handle.name || "Mounted Folder",
          relPath: r.name || r.handle.name || "Mounted Folder",
          kind: "dir",
          sourceType: "fsa",
          dirHandle: r.handle,
          needsPermission: !hasPerm,
          isRoot: true,
          expanded: hasPerm
        });
        STATE.roots.push(node);
        if (hasPerm) ensureNodeLoaded(node, { interactive: false });
      }
      if (global.VASPAN_APP?.switchSidebarMode) global.VASPAN_APP.switchSidebarMode("tree");
    }
    renderTree();
  }

  // ---------- Tree Interactions (100% CastAn Behavior Parity) ----------

  async function toggleFolderNode(nodeId, evt) {
    if (evt) { evt.preventDefault(); evt.stopPropagation(); }
    const node = STATE.nodesById.get(nodeId);
    if (!node) return;
    if (!node.loaded || node.needsPermission) {
      const ok = await ensureNodeLoaded(node, { interactive: true });
      if (ok) node.expanded = true;
    } else {
      node.expanded = !node.expanded;
    }
    renderTree();
  }

  async function onFolderClick(nodeId, evt) {
    if (evt) { evt.preventDefault(); evt.stopPropagation(); }
    const node = STATE.nodesById.get(nodeId);
    if (!node) return;

    const wasLoaded = node.loaded && !node.needsPermission;
    if (!wasLoaded) {
      const ok = await ensureNodeLoaded(node, { interactive: true });
      if (!ok) return;
      node.expanded = true;
    } else if (!node.hasVaspFiles) {
      // Pure container folder -> toggle expand/collapse naturally (identical to CastAn!)
      node.expanded = !node.expanded;
    } else {
      // VASP run folder -> expand so user sees its files AND load it into VaspAn
      node.expanded = true;
    }

    STATE.activeFolderId = node.id;
    STATE.activeFileKey = null;
    renderTree();

    if (node.hasVaspFiles) {
      await openFolderAsProject(node.id);
    }
  }

  function _inferVaspPaneForFile(fname) {
    const low = String(fname || "").toLowerCase();
    if (/^(poscar|contcar)/.test(low) || /\.(vasp|cif|xsd|cell|xyz)$/i.test(low)) return "builder";
    if (/^(eigenval|procar|doscar)/.test(low)) return "electronic";
    if (/^(oszicar|outcar)/.test(low)) return "convergence";
    if (/^(locpot|acf\.dat|bcf\.dat|avf\.dat)/.test(low)) return "potential";
    if (/^(chgcar|parchg|elfcar)/.test(low)) return "chdiff";
    if (/^(xdatcar|pcdat)/.test(low)) return "aimd";
    if (/^(total_dos|band\.yaml|thermal_properties)/.test(low)) return "phonon";
    if (/^(vasprun)/.test(low)) return "optics";
    if (/^(incar|kpoints|potcar|submit|run)/.test(low) || /\.(sh|slurm|pbs|txt|dat|csv|json)$/i.test(low)) return "input";
    return null;
  }

  async function onFileClick(nodeId, fileName, evt) {
    if (evt) { evt.preventDefault(); evt.stopPropagation(); }
    const node = STATE.nodesById.get(nodeId);
    if (!node) return;
    STATE.activeFolderId = node.id;
    STATE.activeFileKey = `${node.id}::${fileName}`;
    renderTree();

    await openFolderAsProject(node.id, fileName);
    const targetPane = _inferVaspPaneForFile(fileName);
    if (targetPane && global.VASPAN_APP && typeof global.VASPAN_APP.switchStagePane === "function") {
      global.VASPAN_APP.switchStagePane(targetPane);
    }
  }

  async function readFolderFiles(node) {
    if (!node.loaded) await ensureNodeLoaded(node, { interactive: true });
    const out = [];
    if (node.sourceType === "bridge") {
      const bUrl = node.bridgeUrl || (global.VASPAN_TERMINAL?.STATE?.bridgeUrl) || "http://127.0.0.1:8766";
      const bTok = node.bridgeToken || (global.VASPAN_TERMINAL?.STATE?.bridgeToken) || "";
      const headers = bTok ? { "X-VaspAn-Token": bTok } : {};
      for (const f of (node.files || [])) {
        if (!isVaspFile(f.name) || /^(wavecar|chg)$/i.test(f.name) || (f.size || 0) > 48 * 1024 * 1024) continue;
        try {
          const resp = await fetch(`${bUrl}/api/read?path=${encodeURIComponent(f.fullPath || `${node.fullPath}/${f.name}`)}`, { headers });
          if (!resp.ok) continue;
          const d = await resp.json();
          if (typeof d.content === "string") out.push({ name: f.name, text: d.content, size: d.content.length });
        } catch (_) {}
      }
      return out;
    }

    for (const f of (node.files || [])) {
      if (!isVaspFile(f.name)) continue;
      try {
        const fileObj = f.fileObj || (f.handle ? await f.handle.getFile() : null);
        if (!fileObj) continue;
        if (/^(wavecar|chg)$/i.test(f.name) || fileObj.size > 48 * 1024 * 1024) continue;
        const text = await fileObj.text();
        out.push({ name: f.name, text, size: fileObj.size });
      } catch (_) {}
    }
    return out;
  }

  async function openFolderAsProject(nodeId, targetFileName = null) {
    const node = STATE.nodesById.get(nodeId);
    if (!node) return null;
    STATE.activeFolderId = nodeId;
    STATE.activeFileKey = targetFileName ? `${nodeId}::${targetFileName}` : null;
    if (!node.loaded) {
      const ok = await ensureNodeLoaded(node, { interactive: true });
      if (!ok) return null;
      node.expanded = true;
    }
    renderTree();
    if (global.VASPAN_TERMINAL && typeof global.VASPAN_TERMINAL.onTreeFolderActivated === "function") {
      global.VASPAN_TERMINAL.onTreeFolderActivated(node.rootId || node.id, node.relPath);
    }
    const files = await readFolderFiles(node);
    if (files.length && global.VASPAN_APP && typeof global.VASPAN_APP.loadFolderFilesIntoWorkbench === "function") {
      global.VASPAN_APP.loadFolderFilesIntoWorkbench({
        folderId: node.id,
        folderName: node.name,
        relPath: node.relPath,
        dirHandle: node.dirHandle || null,
        files,
        focusFile: targetFileName
      });
      return node;
    }
    return null;
  }

  // Batch-scan all VASP runs inside a subfolder into the Runs list (identical to CastAn's ⚡ button!)
  async function scanSubfolderToRuns(nodeId, evt) {
    if (evt) { evt.preventDefault(); evt.stopPropagation(); }
    const node = STATE.nodesById.get(nodeId);
    if (!node) return;
    _toast(`⚡ Scanning VASP calculations inside "${node.name}"...`, "info");
    let count = 0;
    const walk = async (n, depth) => {
      if (depth > 4) return;
      if (!n.loaded) {
        const ok = await ensureNodeLoaded(n, { interactive: depth === 0 });
        if (!ok) return;
      }
      if (n.hasVaspFiles) {
        const loaded = await openFolderAsProject(n.id);
        if (loaded) count++;
      }
      for (const sf of (n.subfolders || [])) {
        await walk(sf, depth + 1);
      }
    };
    await walk(node, 0);
    if (count > 0) {
      if (global.VASPAN_APP?.switchSidebarMode) global.VASPAN_APP.switchSidebarMode("runs");
      _toast(`✅ Loaded ${count} VASP calculation(s) from "${node.name}" into Runs list!`, "success");
    } else {
      _toast(`No VASP calculation files found inside "${node.name}".`, "warn");
    }
  }

  async function refreshSingleFolder(nodeId, evt) {
    if (evt) { evt.preventDefault(); evt.stopPropagation(); }
    const node = STATE.nodesById.get(nodeId);
    if (!node) return;
    node.expanded = true;
    await _refreshNodeSubtree(node, { interactive: true });
    renderTree();
    _toast(`🔄 Refreshed "${node.name}" from disk!`, "success");
  }

  async function saveFilesToActiveFolder(fileMap) {
    const node = STATE.activeFolderId ? STATE.nodesById.get(STATE.activeFolderId) : STATE.roots[0];
    if (!node || !node.dirHandle || typeof node.dirHandle.getFileHandle !== "function") {
      return { ok: false, reason: "No writable local folder mounted. Use 'Mount Root' (Chrome/Edge) or download the .zip pack." };
    }
    try {
      if (typeof node.dirHandle.requestPermission === "function") {
        const perm = await node.dirHandle.requestPermission({ mode: "readwrite" });
        if (perm !== "granted") return { ok: false, reason: "Write permission denied by browser." };
      }
      const written = [];
      for (const [fname, content] of Object.entries(fileMap || {})) {
        const fh = await node.dirHandle.getFileHandle(fname, { create: true });
        const writable = await fh.createWritable();
        await writable.write(content);
        await writable.close();
        written.push(fname);
      }
      await ensureNodeLoaded(node, { force: true, interactive: false });
      renderTree();
      return { ok: true, folder: node.relPath, written };
    } catch (e) {
      return { ok: false, reason: e.message || String(e) };
    }
  }

  function removeRoot(nodeId, evt) {
    if (evt) { evt.preventDefault(); evt.stopPropagation(); }
    const idx = STATE.roots.findIndex(r => r.id === nodeId);
    if (idx === -1) return;
    const removed = STATE.roots[idx];
    STATE.roots.splice(idx, 1);
    _deleteRootHandle(removed.idbKey || nodeId);
    const prune = (n) => {
      if (!n) return;
      STATE.nodesById.delete(n.id);
      (n.subfolders || []).forEach(prune);
    };
    prune(removed);
    if (STATE.activeFolderId && !STATE.nodesById.has(STATE.activeFolderId)) {
      STATE.activeFolderId = null;
      STATE.activeFileKey = null;
    }
    renderTree();
    _toast(`Unmounted "${removed.name}" from Explorer Tree.`, "info");
  }

  async function refreshActiveRoots({ silent = false } = {}) {
    if (STATE._refreshPromise) return STATE._refreshPromise;
    const run = async () => {
      const readyTargets = STATE.roots.filter(r => r.sourceType !== "fallback" && !r.needsPermission && (r.loaded || r.expanded));
      const permTargets = (!readyTargets.length && !silent)
        ? STATE.roots.filter(r => r.sourceType !== "fallback" && r.needsPermission)
        : [];
      const targets = readyTargets.length ? readyTargets : permTargets;
      if (!targets.length) { renderTree(); return; }
      for (const r of targets) {
        await _refreshNodeSubtree(r, { interactive: permTargets.length > 0 });
      }
      renderTree();
      if (!silent) _toast("🔄 Refreshed mounted VASP folder tree from disk!", "success");
    };
    STATE._refreshPromise = run().finally(() => { STATE._refreshPromise = null; });
    return STATE._refreshPromise;
  }

  function collapseAll() {
    STATE.nodesById.forEach(n => { if (!n.isRoot) n.expanded = false; });
    renderTree();
  }

  function toggleVaspOnly() {
    STATE.vaspOnlyFiles = !STATE.vaspOnlyFiles;
    const btn = document.getElementById("vaspan-tree-filter-btn");
    if (btn) {
      btn.classList.toggle("active", STATE.vaspOnlyFiles);
      btn.title = STATE.vaspOnlyFiles
        ? "Showing VASP / DFT files only (click to show all files)"
        : "Showing all files (click to show VASP / DFT files only)";
    }
    renderTree();
  }

  function setSearchQuery(q) {
    STATE.searchQuery = String(q || "").trim().toLowerCase();
    renderTree();
  }

  // ---------- Exact CastAn / Materials Studio Tree Renderer ----------

  function _nodeMatchesSearch(node, q) {
    if (!q) return true;
    if (String(node.name || "").toLowerCase().includes(q)) return true;
    if ((node.files || []).some(f => String(f.name || "").toLowerCase().includes(q))) return true;
    return (node.subfolders || []).some(d => _nodeMatchesSearch(d, q));
  }

  function _renderNodeHtml(node, q, depth) {
    if (q && !_nodeMatchesSearch(node, q)) return "";

    const isExpanded = Boolean(node.expanded || (q && node.loaded));
    const isActFolder = STATE.activeFolderId === node.id && !STATE.activeFileKey;
    const toggleChar = node.loading ? "…" : (isExpanded ? "−" : "+");
    const folderIcon = node.kind === "drive"
      ? ICON_DRIVE
      : (isExpanded ? ICON_FOLDER_OPEN : ICON_FOLDER_CLOSED);

    const permPill = node.needsPermission
      ? `<span class="castep-tree-perm-pill" onclick="VASPAN_TREE.toggleFolderNode('${_esc(node.id)}', event)" title="Browser requires 1 click after reload to re-authorize local folder read access">🔓 Reconnect</span>`
      : "";
    const vaspDot = node.hasVaspFiles
      ? `<span class="castep-tree-job-dot" title="${node.vaspFileCount} VASP/structure file(s) — click folder to open in VaspAn"></span>`
      : "";

    const actionsHtml = `
      <span class="castep-tree-row-actions" onclick="event.stopPropagation()">
        ${node.hasVaspFiles ? `<button type="button" class="castep-tree-act-btn is-open" onclick="VASPAN_TREE.onFolderClick('${_esc(node.id)}', event)" title="Open this calculation in VaspAn">▶</button>` : ""}
        <button type="button" class="castep-tree-act-btn" onclick="VASPAN_TREE.scanSubfolderToRuns('${_esc(node.id)}', event)" title="Scan all VASP runs inside this folder into Runs List">⚡</button>
        ${node.sourceType !== "fallback" ? `<button type="button" class="castep-tree-act-btn" onclick="VASPAN_TREE.refreshSingleFolder('${_esc(node.id)}', event)" title="Refresh folder from disk">↻</button>` : ""}
        ${node.isRoot ? `<button type="button" class="castep-tree-act-btn is-del" onclick="VASPAN_TREE.removeRoot('${_esc(node.id)}', event)" title="Unmount root folder">×</button>` : ""}
      </span>
    `;

    let childrenHtml = "";
    if (isExpanded) {
      if (node.loading) {
        childrenHtml = `<div class="castep-tree-children"><div class="castep-tree-empty-branch">Loading...</div></div>`;
      } else if (node.needsPermission) {
        childrenHtml = `<div class="castep-tree-children"><div class="castep-tree-empty-branch" style="cursor:pointer; color:#b45309;" onclick="VASPAN_TREE.toggleFolderNode('${_esc(node.id)}', event)">🔓 Click to grant read access to "${_esc(node.name)}"</div></div>`;
      } else if (!node.loaded && node.sourceType !== "fallback") {
        childrenHtml = `<div class="castep-tree-children"><div class="castep-tree-empty-branch">Loading...</div></div>`;
        if (!node._autoLoadQueued) {
          node._autoLoadQueued = true;
          Promise.resolve().then(() => {
            node._autoLoadQueued = false;
            if (node.expanded && !node.loaded && !node.loading && !node.needsPermission) {
              ensureNodeLoaded(node, { force: false, interactive: false });
            }
          });
        }
      } else {
        const visibleDirs = (node.subfolders || []).filter(d => !q || _nodeMatchesSearch(d, q));
        const visibleFiles = (node.files || []).filter(f => {
          if (STATE.vaspOnlyFiles && !isVaspFile(f.name)) return false;
          if (q && !String(f.name || "").toLowerCase().includes(q) && !String(node.name || "").toLowerCase().includes(q)) return false;
          return true;
        });

        if (!visibleDirs.length && !visibleFiles.length) {
          childrenHtml = `<div class="castep-tree-children"><div class="castep-tree-empty-branch">${STATE.vaspOnlyFiles ? "(no VASP files here)" : "(empty folder)"}</div></div>`;
        } else {
          const dirParts = visibleDirs.map(d => _renderNodeHtml(d, q, depth + 1)).join("");
          const fileParts = visibleFiles.map(f => {
            const fKey = `${node.id}::${f.name}`;
            const isActFile = STATE.activeFileKey === fKey;
            const isSci = isVaspFile(f.name);
            const safeName = _esc(f.name);
            return `
              <div class="castep-tree-item is-file ${isActFile ? "active" : ""} ${isSci ? "is-sci" : "is-other"}"
                data-tree-dir="${_esc(node.id)}" data-tree-file="${safeName}"
                onclick="VASPAN_TREE.onFileClick(this.dataset.treeDir, this.dataset.treeFile, event)"
                title="${_esc(node.relPath + "/" + f.name)}">
                <span class="castep-tree-branch-elbow"></span>
                <span class="castep-tree-ico">${_getFileIcon(f.name)}</span>
                <span class="castep-tree-label">${safeName}</span>
              </div>
            `;
          }).join("");
          childrenHtml = `<div class="castep-tree-children">${dirParts}${fileParts}</div>`;
        }
      }
    }

    return `
      <div class="castep-tree-node ${node.isRoot ? "is-root" : ""}" data-tree-id="${_esc(node.id)}">
        <div class="castep-tree-item is-dir ${isActFolder ? "active" : ""} ${node.hasVaspFiles ? "has-castep" : ""}"
          onclick="VASPAN_TREE.onFolderClick('${_esc(node.id)}', event)"
          title="${_esc(node.fullPath || node.relPath)}">
          ${node.isRoot ? "" : `<span class="castep-tree-branch-elbow"></span>`}
          <button type="button" class="castep-tree-toggle ${node.loading ? "is-busy" : ""}"
            onclick="VASPAN_TREE.toggleFolderNode('${_esc(node.id)}', event)"
            aria-label="${isExpanded ? "Collapse" : "Expand"} ${_esc(node.name)}">${toggleChar}</button>
          <span class="castep-tree-ico">${folderIcon}</span>
          <span class="castep-tree-label">${_esc(node.name)}</span>
          ${vaspDot}${permPill}${actionsHtml}
        </div>
        ${childrenHtml}
      </div>
    `;
  }

  function renderTree() {
    const el = document.getElementById("vaspan-tree-container");
    const cnt = document.getElementById("vaspan-sb-roots-count");
    if (cnt) cnt.textContent = String(STATE.roots.length);
    if (!el) return;

    const prevScrollTop = el.scrollTop;
    const prevScrollLeft = el.scrollLeft;

    if (!STATE.roots.length) {
      el.innerHTML = `
        <div class="castep-tree-empty-state">
          <div style="font-size:26px; margin-bottom:5px;">🌳</div>
          <div style="font-weight:800; color:#0f172a; font-size:12.5px; margin-bottom:4px;">Materials Studio Folder Tree</div>
          <div style="font-size:11.5px; color:#475569; line-height:1.5; margin-bottom:10px;">
            Mount any workspace root folder or local drive from your computer and browse nested VASP subfolders &amp; files on demand — instant loading with zero lag.
          </div>
          <div style="display:flex; flex-direction:column; gap:6px;">
            <button type="button" class="btn btn-primary btn-sm" style="width:100%;" onclick="VASPAN_TREE.mountRootFolder()">
              🌳 Mount Root Folder / Workspace
            </button>
            <button type="button" class="btn btn-outline btn-sm" style="width:100%;" onclick="document.getElementById('vaspan-file-upload-input')?.click()">
              📥 Import VASP / POSCAR / CIF Files
            </button>
            <button type="button" class="btn btn-outline btn-sm" style="width:100%;" onclick="VASPAN_APP.switchSidebarMode('runs')">
              📋 Browse Built-In VASP Demos
            </button>
          </div>
          <div class="castep-tree-tip">
            💡 <strong>Tip:</strong> Chrome/Edge remembers mounted folders across reloads. Select your main calculations folder (e.g. <code>D:\\DATA LAM</code> or <code>E:\\VASP</code>); to browse raw OS drives (<code>C:\\</code>, <code>D:\\</code>), connect <strong>OS Shell</strong> in Terminal &amp; click <strong>Scan</strong>.
          </div>
        </div>
      `;
      return;
    }

    const q = STATE.searchQuery || (document.getElementById("vaspan-sidebar-search")?.value || "").trim().toLowerCase();
    const html = STATE.roots.map(r => _renderNodeHtml(r, q, 0)).join("");
    el.innerHTML = html
      ? `<div class="castep-tree-root-wrap">${html}</div>`
      : `<div style="padding:18px 12px; text-align:center; color:#64748b; font-size:12px;">No mounted folders or files match "<strong>${_esc(q)}</strong>".</div>`;

    el.scrollTop = prevScrollTop;
    el.scrollLeft = prevScrollLeft;
  }

  global.VASPAN_TREE = {
    STATE,
    mountRootFolder,
    scanPathOrMount,
    handleFallbackFolderInput,
    toggleFolderNode,
    onFolderClick,
    onFileClick,
    openFolderAsProject,
    scanSubfolderToRuns,
    refreshSingleFolder,
    saveFilesToActiveFolder,
    removeRoot,
    refreshActiveRoots,
    collapseAll,
    toggleVaspOnly,
    setSearchQuery,
    renderTree,
    restoreSavedRoots,
    isVaspFile
  };
})(typeof window !== "undefined" ? window : globalThis);
