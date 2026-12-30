// ============================================================================
// CastAn — Materials Studio Style Lazy Folder & Drive Tree Explorer (v356)
// Mount entire project root folders / workspaces / local drives lazily on demand
// Supports: (1) Native Browser File System Access API (Chrome/Edge, zero server)
//           + IndexedDB handle persistence for 1-click reconnect across reloads
//           (2) Local FastAPI Server (/api/castep/tree) for raw Windows drives (C:\, D:\, E:\)
//           (3) Fallback <input webkitdirectory> virtual tree (Firefox/Safari)
// ============================================================================

(function () {
  "use strict";

  const TREE_IDB_NAME = "matsci_castep_tree_idb_v1";
  const TREE_IDB_STORE = "roots";
  const TREE_SKIP_DIRS = new Set([
    ".git", ".svn", ".hg", "node_modules", "__pycache__",
    "$recycle.bin", "system volume information", "windows", "programdata", "recovery"
  ]);
  const TREE_CASTEP_FILE_RE = /\.(cell|param|castep|geom|md|trj|phonon|bands|xcd|xsd|xtd|cif|chdiff|charg_frm|den_fmt|pot_fmt|epot_fmt|cst_esp|cube|pdos_bin|ome_bin|cst_ome|xyz|csv|dat|bib|sbj|sbs)$/i;
  const TREE_CASTEP_SPECIAL_NAMES = new Set(["status.txt", "poscar", "contcar", "incar", "kpoints", "outcar", "doscar", "eigenval"]);

  const CASTEP_TREE_STATE = {
    sidebarMode: "jobs", // "tree" | "jobs"
    roots: [],           // Array of root tree nodes
    nodesById: new Map(),
    activeFolderId: null,
    activeFileKey: null, // `${folderId}::${fileName}`
    castepOnlyFiles: false,
    nextSeq: 1,
    idbReady: false
  };
  window.CASTEP_TREE_STATE = CASTEP_TREE_STATE;

  function _esc(s) {
    if (typeof escapeHtml === "function") return escapeHtml(s ?? "");
    return String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function _naturalCmp(a, b) {
    return String(a || "").localeCompare(String(b || ""), undefined, { numeric: true, sensitivity: "base" });
  }

  function _isCastepRelevantFile(fname) {
    const low = String(fname || "").toLowerCase();
    return TREE_CASTEP_FILE_RE.test(low) || TREE_CASTEP_SPECIAL_NAMES.has(low);
  }

  function _isCastepJobTriggerFile(fname) {
    const low = String(fname || "").toLowerCase();
    if (low === "status.txt" || low === "poscar" || low === "contcar") return true;
    return /\.(cell|param|castep|geom|md|trj|phonon|bands|xcd|xsd|cif|chdiff|charg_frm|den_fmt|pot_fmt|epot_fmt|cst_esp|cube|pdos_bin|ome_bin|cst_ome|xyz)$/i.test(low);
  }

  // ---------- Authentic Materials Studio Crisp SVG Icons ----------

  const ICON_FOLDER_CLOSED = `<svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><path d="M1.5 3.2A1.2 1.2 0 0 1 2.7 2h3.4l1.3 1.4h5.9a1.2 1.2 0 0 1 1.2 1.2v7.7a1.2 1.2 0 0 1-1.2 1.2H2.7a1.2 1.2 0 0 1-1.2-1.2V3.2z" fill="#f7d560" stroke="#9a7416" stroke-width="1"/><path d="M1.8 5.2h12.4" stroke="#d9a62e" stroke-width="0.8"/></svg>`;

  const ICON_FOLDER_OPEN = `<svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><path d="M1.5 3.2A1.2 1.2 0 0 1 2.7 2h3.3l1.3 1.3h5.4a1.1 1.1 0 0 1 1.1 1.1v1.4H2.4L1.5 12V3.2z" fill="#e8be3c" stroke="#9a7416" stroke-width="1"/><path d="M2.6 5.6h12.1l-1.5 7.4a.9.9 0 0 1-.9.7H2.1a.7.7 0 0 1-.7-.9l1.2-7.2z" fill="#fbe07c" stroke="#9a7416" stroke-width="1"/></svg>`;

  const ICON_DRIVE = `<svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><rect x="1.5" y="4" width="13" height="8" rx="1.6" fill="#e2e8f0" stroke="#475569" stroke-width="1.1"/><rect x="2.5" y="9" width="11" height="2" rx="0.6" fill="#94a3b8"/><circle cx="11.8" cy="6.6" r="1.1" fill="#16a34a"/></svg>`;

  function _getFileIconSvg(fname) {
    const low = String(fname || "").toLowerCase();
    // 1. 3D Crystal Structure (.xsd, .cif, .cell, .xyz, POSCAR)
    if (/\.(xsd|cif|cell|xyz|msi)$/i.test(low) || low === "poscar" || low === "contcar") {
      return `<svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><line x1="4.5" y1="5" x2="10.8" y2="3.8" stroke="#334155" stroke-width="1.1"/><line x1="4.5" y1="5" x2="7.5" y2="11.5" stroke="#334155" stroke-width="1.1"/><line x1="10.8" y1="3.8" x2="12.2" y2="10.5" stroke="#334155" stroke-width="1.1"/><line x1="7.5" y1="11.5" x2="12.2" y2="10.5" stroke="#334155" stroke-width="1.1"/><circle cx="4.5" cy="5" r="2.2" fill="#dc2626" stroke="#7f1d1d" stroke-width="0.7"/><circle cx="10.8" cy="3.8" r="2.0" fill="#2563eb" stroke="#1e3a8a" stroke-width="0.7"/><circle cx="7.5" cy="11.5" r="2.1" fill="#0f766e" stroke="#134e4a" stroke-width="0.7"/><circle cx="12.2" cy="10.5" r="1.7" fill="#f59e0b" stroke="#92400e" stroke-width="0.7"/></svg>`;
    }
    // 2. Materials Studio Chart (.xcd)
    if (low.endsWith(".xcd")) {
      return `<svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><rect x="1.5" y="1.5" width="13" height="13" rx="1.4" fill="#ffffff" stroke="#475569" stroke-width="1"/><path d="M3.2 12.6V3.4M3.2 12.6h9.6" stroke="#0f172a" stroke-width="1"/><rect x="4.5" y="8" width="1.8" height="4.2" fill="#2563eb"/><rect x="7.1" y="5.5" width="1.8" height="6.7" fill="#1d4ed8"/><rect x="9.7" y="4" width="1.8" height="8.2" fill="#0284c7"/><polyline points="4.6,7.2 7.8,4.9 11.4,6.4" fill="none" stroke="#d97706" stroke-width="1.2"/></svg>`;
    }
    // 3. Main CASTEP Output Log (.castep)
    if (low.endsWith(".castep")) {
      return `<svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><path d="M3 1.5h6.8L13 4.7V14.5H3V1.5z" fill="#ffffff" stroke="#475569" stroke-width="1"/><path d="M9.5 1.5v3.3H13" fill="#e2e8f0" stroke="#475569" stroke-width="0.9"/><rect x="4.5" y="4" width="4" height="1.5" rx="0.4" fill="#2563eb"/><path d="M4.5 7.2h7M4.5 9.4h7M4.5 11.6h5" stroke="#1d4ed8" stroke-width="1.1"/></svg>`;
    }
    // 4. Band / Dispersion / Phonon Wave (.bands, .phonon, .pdos_bin)
    if (/\.(bands|phonon|pdos_bin)$/i.test(low)) {
      return `<svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><path d="M1.5 5.3c1.6-2.4 3.2-2.4 4.8 0s3.2 2.4 4.8 0 2.4-2 3.4-.4" fill="none" stroke="#15803d" stroke-width="1.4" stroke-linecap="round"/><path d="M1.5 9.2c1.6-2.4 3.2-2.4 4.8 0s3.2 2.4 4.8 0 2.4-2 3.4-.4" fill="none" stroke="#16a34a" stroke-width="1.3" stroke-linecap="round"/><path d="M1.5 12.5c1.6-2 3.2-2 4.8 0s3.2 2 4.8 0 2.4-1.6 3.4-.3" fill="none" stroke="#0d9488" stroke-width="1.2" stroke-linecap="round"/></svg>`;
    }
    // 5. Trajectory / GeomOpt / AIMD (.xtd, .geom, .md, .trj)
    if (/\.(xtd|geom|md|trj)$/i.test(low)) {
      return `<svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><rect x="1.8" y="2.2" width="8.5" height="7" rx="1" fill="#f8fafc" stroke="#64748b" stroke-width="0.9"/><rect x="3.8" y="4.5" width="8.5" height="7" rx="1" fill="#ffffff" stroke="#475569" stroke-width="0.9"/><rect x="5.8" y="6.8" width="8.5" height="7" rx="1" fill="#eef2ff" stroke="#1e40af" stroke-width="1"/><circle cx="8.8" cy="10.2" r="1.2" fill="#dc2626"/><circle cx="11.6" cy="9.5" r="1.1" fill="#2563eb"/></svg>`;
    }
    // 6. Optical Matrix Elements (.ome_bin, .cst_ome)
    if (/\.(ome_bin|cst_ome)$/i.test(low)) {
      return `<svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><polygon points="8,2 14,13.2 2,13.2" fill="#fef3c7" stroke="#b45309" stroke-width="1.1"/><path d="M9.6 7.5l4.6-1.4M10.3 9.2l4.1 0.1M11.0 10.9l3.6 1.5" stroke-width="1.1" stroke-linecap="round" stroke="#ef4444"/><path d="M10.3 9.2l4.1 0.1" stroke="#10b981" stroke-width="1.1"/><path d="M11.0 10.9l3.6 1.5" stroke="#2563eb" stroke-width="1.1"/></svg>`;
    }
    // 7. Volumetric Charge / Potential (.chdiff, .charg_frm, .den_fmt, .pot_fmt, .epot_fmt, .cst_esp, .cube)
    if (/\.(chdiff|charg_frm|den_fmt|pot_fmt|epot_fmt|cst_esp|cube)$/i.test(low)) {
      return `<svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><polygon points="8,1.6 13.8,4.8 8,8 2.2,4.8" fill="#fde68a" stroke="#b45309" stroke-width="0.9"/><polygon points="2.2,4.8 8,8 8,14.4 2.2,11.2" fill="#bae6fd" stroke="#0369a1" stroke-width="0.9"/><polygon points="13.8,4.8 8,8 8,14.4 13.8,11.2" fill="#ddd6fe" stroke="#6d28d9" stroke-width="0.9"/></svg>`;
    }
    // 8. Gateway (.sbj, .sbs)
    if (/\.(sbj|sbs)$/i.test(low)) {
      return `<svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><rect x="1.8" y="2.5" width="12.4" height="8.5" rx="1.2" fill="#e0f2fe" stroke="#0369a1" stroke-width="1.1"/><path d="M5.5 13.5h5M8 11v2.5" stroke="#0369a1" stroke-width="1.2" stroke-linecap="round"/></svg>`;
    }
    // 9. Status / Text / Param / Bib
    if (low === "status.txt" || /\.(param|bib|txt|csv|dat)$/i.test(low)) {
      return `<svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><path d="M3 1.5h6.8L13 4.7V14.5H3V1.5z" fill="#ffffff" stroke="#64748b" stroke-width="1"/><path d="M9.5 1.5v3.3H13" fill="#f1f5f9" stroke="#64748b" stroke-width="0.9"/><path d="M4.8 7h6.4M4.8 9.4h6.4M4.8 11.8h4.2" stroke="#94a3b8" stroke-width="1"/></svg>`;
    }
    // Default generic file
    return `<svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><path d="M3.2 1.8h6.4L12.8 5v9.2H3.2V1.8z" fill="#f8fafc" stroke="#94a3b8" stroke-width="1"/><path d="M9.4 1.8V5h3.4" fill="#e2e8f0" stroke="#94a3b8" stroke-width="0.9"/></svg>`;
  }

  // ---------- IndexedDB Handle Persistence (Reconnect Across Reloads!) ----------

  function _openTreeIdb() {
    return new Promise((resolve, reject) => {
      if (typeof indexedDB === "undefined") return reject(new Error("No IndexedDB"));
      const req = indexedDB.open(TREE_IDB_NAME, 1);
      req.onupgradeneeded = (ev) => {
        const db = ev.target.result;
        if (!db.objectStoreNames.contains(TREE_IDB_STORE)) {
          db.createObjectStore(TREE_IDB_STORE, { keyPath: "id" });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function _saveRootHandleToIdb(rec) {
    try {
      const db = await _openTreeIdb();
      await new Promise((resolve, reject) => {
        const tx = db.transaction(TREE_IDB_STORE, "readwrite");
        tx.objectStore(TREE_IDB_STORE).put({
          id: rec.id,
          name: rec.name,
          handle: rec.handle,
          mountedAt: rec.mountedAt || Date.now()
        });
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => reject(tx.error);
      });
      db.close();
    } catch (_) {}
  }

  async function _removeRootHandleFromIdb(id) {
    try {
      const db = await _openTreeIdb();
      await new Promise((resolve, reject) => {
        const tx = db.transaction(TREE_IDB_STORE, "readwrite");
        tx.objectStore(TREE_IDB_STORE).delete(id);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => reject(tx.error);
      });
      db.close();
    } catch (_) {}
  }

  async function _loadSavedRootHandlesFromIdb() {
    try {
      const db = await _openTreeIdb();
      const rows = await new Promise((resolve, reject) => {
        const tx = db.transaction(TREE_IDB_STORE, "readonly");
        const req = tx.objectStore(TREE_IDB_STORE).getAll();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => reject(req.error);
      });
      db.close();
      return Array.isArray(rows) ? rows.sort((a, b) => (a.mountedAt || 0) - (b.mountedAt || 0)) : [];
    } catch (_) {
      return [];
    }
  }

  // ---------- Tree Node Construction & Lazy Enumeration ----------

  function _createTreeNode(opts) {
    const id = opts.id || `ctn_${CASTEP_TREE_STATE.nextSeq++}`;
    const node = {
      id,
      name: opts.name || "Folder",
      relPath: opts.relPath || opts.name || "",
      fullPath: opts.fullPath || "",
      kind: opts.kind || "dir",       // "dir" | "drive"
      source: opts.source || "fsa",   // "fsa" | "backend" | "virtual"
      isRoot: Boolean(opts.isRoot),
      parentId: opts.parentId || null,
      rootId: opts.rootId || id,
      handle: opts.handle || null,    // FileSystemDirectoryHandle (when source === "fsa")
      needsPermission: Boolean(opts.needsPermission),
      loaded: Boolean(opts.loaded),
      loading: false,
      expanded: Boolean(opts.expanded),
      dirs: Array.isArray(opts.dirs) ? opts.dirs : [],
      files: Array.isArray(opts.files) ? opts.files : [], // { name, handle?, file?, size?, mtime? }
      hasCastepFiles: Boolean(opts.hasCastepFiles),
      castepFileCount: Number(opts.castepFileCount || 0),
      apiBase: opts.apiBase || "",
      idbKey: opts.idbKey || null
    };
    CASTEP_TREE_STATE.nodesById.set(node.id, node);
    return node;
  }

  function _joinRelPath(parentRel, name) {
    const base = String(parentRel || "").replace(/[\\/]+$/, "");
    return base ? `${base}/${name}` : name;
  }

  function _pruneCastepNodeTree(n) {
    if (!n) return;
    CASTEP_TREE_STATE.nodesById.delete(n.id);
    (n.dirs || []).forEach(_pruneCastepNodeTree);
  }

  function _pruneMissingCastepDirs(prevByName, seenDirNames) {
    let prunedAny = false;
    prevByName.forEach((oldChild, oldName) => {
      if (!seenDirNames.has(oldName)) {
        _pruneCastepNodeTree(oldChild);
        prunedAny = true;
      }
    });
    if (prunedAny && CASTEP_TREE_STATE.activeFolderId && !CASTEP_TREE_STATE.nodesById.has(CASTEP_TREE_STATE.activeFolderId)) {
      CASTEP_TREE_STATE.activeFolderId = null;
      CASTEP_TREE_STATE.activeFileKey = null;
    }
  }

  async function ensureCastepTreeNodeLoaded(node, { force = false, interactive = true } = {}) {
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
      renderCastepTreeExplorer();

      try {
        if (node.source === "fsa" && node.handle) {
          // Check/request permission if restored from IndexedDB
          if (typeof node.handle.queryPermission === "function") {
            let perm = await node.handle.queryPermission({ mode: "read" });
            if (perm !== "granted") {
              if (!interactive) {
                node.needsPermission = true;
                node.loading = false;
                renderCastepTreeExplorer();
                return false;
              }
              perm = await node.handle.requestPermission({ mode: "read" });
              if (perm !== "granted") {
                node.needsPermission = true;
                node.loading = false;
                renderCastepTreeExplorer();
                if (typeof showToast === "function") showToast(`Permission needed to browse "${node.name}".`, "warn");
                return false;
              }
            }
            node.needsPermission = false;
          }

          const prevByName = new Map();
          (node.dirs || []).forEach(d => prevByName.set(d.name, d));
          const seenDirNames = new Set();

          const childDirs = [];
          const childFiles = [];
          for await (const entry of node.handle.values()) {
            if (entry.kind === "directory") {
              const low = entry.name.toLowerCase();
              if (TREE_SKIP_DIRS.has(low) || entry.name.startsWith(".")) continue;
              seenDirNames.add(entry.name);
              const childRel = _joinRelPath(node.relPath, entry.name);
              const existing = prevByName.get(entry.name);
              if (existing) {
                // Always preserve existing node identity, expanded state & loaded subtree in-place
                existing.handle = entry;
                existing.relPath = childRel;
                existing.parentId = node.id;
                existing.rootId = node.rootId;
                existing.needsPermission = false;
                childDirs.push(existing);
              } else {
                const childNode = _createTreeNode({
                  name: entry.name,
                  relPath: childRel,
                  kind: "dir",
                  source: "fsa",
                  isRoot: false,
                  parentId: node.id,
                  rootId: node.rootId,
                  handle: entry,
                  expanded: false
                });
                childDirs.push(childNode);
              }
            } else if (entry.kind === "file") {
              childFiles.push({ name: entry.name, handle: entry });
            }
          }
          childDirs.sort((a, b) => _naturalCmp(a.name, b.name));
          childFiles.sort((a, b) => _naturalCmp(a.name, b.name));
          node.dirs = childDirs;
          node.files = childFiles;
          _pruneMissingCastepDirs(prevByName, seenDirNames);
          node.castepFileCount = childFiles.filter(f => _isCastepJobTriggerFile(f.name)).length;
          node.hasCastepFiles = node.castepFileCount > 0;
          node.loaded = true;
          return true;
        }

        if (node.source === "backend") {
          const base = node.apiBase || (typeof CASTEP_STUDIO_STATE !== "undefined" && CASTEP_STUDIO_STATE.apiBase) || "";
          const resp = await fetch(`${base}/api/castep/tree?path=${encodeURIComponent(node.fullPath || "")}&_t=${Date.now()}`);
          if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
          const data = await resp.json();
          const prevByName = new Map();
          (node.dirs || []).forEach(d => prevByName.set(d.name, d));
          const seenDirNames = new Set();

          const childDirs = (data.dirs || []).map(d => {
            seenDirNames.add(d.name);
            const existing = prevByName.get(d.name);
            if (existing) {
              existing.relPath = d.path;
              existing.fullPath = d.path;
              existing.parentId = node.id;
              existing.rootId = node.rootId;
              existing.apiBase = base;
              existing.needsPermission = false;
              if (!existing.loaded) existing.hasCastepFiles = Boolean(d.has_castep);
              return existing;
            }
            return _createTreeNode({
              name: d.name,
              relPath: d.path,
              fullPath: d.path,
              kind: d.is_drive ? "drive" : "dir",
              source: "backend",
              isRoot: false,
              parentId: node.id,
              rootId: node.rootId,
              hasCastepFiles: Boolean(d.has_castep),
              apiBase: base,
              expanded: false
            });
          });
          const childFiles = (data.files || []).map(f => ({
            name: f.name,
            size: f.size || 0,
            mtime: f.mtime || 0
          }));
          node.dirs = childDirs;
          node.files = childFiles;
          _pruneMissingCastepDirs(prevByName, seenDirNames);
          node.castepFileCount = childFiles.filter(f => _isCastepJobTriggerFile(f.name)).length;
          node.hasCastepFiles = node.castepFileCount > 0;
          node.loaded = true;
          return true;
        }

        if (node.source === "virtual") {
          node.loaded = true;
          return true;
        }

        return false;
      } catch (err) {
        console.warn("[CastepTreeExplorer] load node failed:", err);
        if (typeof showToast === "function") {
          showToast(`Could not open "${node.name}": ${err?.message || err}`, "warn");
        }
        return false;
      } finally {
        node.loading = false;
        node._loadPromise = null;
        renderCastepTreeExplorer();
      }
    };

    node._loadPromise = runLoad();
    return node._loadPromise;
  }

  async function _refreshCastepNodeSubtree(node, { interactive = false } = {}) {
    if (!node || node.source === "virtual") return false;
    const ok = await ensureCastepTreeNodeLoaded(node, { force: true, interactive });
    if (!ok) return false;
    for (const d of (node.dirs || [])) {
      if (d.expanded) {
        await _refreshCastepNodeSubtree(d, { interactive: false });
      }
    }
    return true;
  }

  // ---------- Sidebar Mode Switcher ("tree" vs "jobs") ----------

  function switchCastepSidebarMode(mode) {
    const next = mode === "tree" ? "tree" : "jobs";
    CASTEP_TREE_STATE.sidebarMode = next;

    const tabTree = document.getElementById("castep-sb-tab-tree");
    const tabJobs = document.getElementById("castep-sb-tab-jobs");
    const treeTb = document.getElementById("castep-tree-toolbar");
    const jobsControls = document.getElementById("castep-jobs-mode-controls");
    const treeCont = document.getElementById("castep-tree-container");
    const jobsList = document.getElementById("castep-jobs-list");

    if (tabTree) tabTree.classList.toggle("active", next === "tree");
    if (tabJobs) tabJobs.classList.toggle("active", next === "jobs");
    if (treeTb) treeTb.style.display = next === "tree" ? "flex" : "none";
    if (jobsControls) jobsControls.style.display = next === "jobs" ? "" : "none";
    if (treeCont) treeCont.style.display = next === "tree" ? "block" : "none";
    if (jobsList) jobsList.style.display = next === "jobs" ? "flex" : "none";

    const searchInp = document.getElementById("castep-job-search");
    if (searchInp) {
      searchInp.placeholder = next === "tree"
        ? "Filter loaded folders & files in tree..."
        : "Search job name, material, folder, file...";
    }

    if (next === "tree") renderCastepTreeExplorer();
    else if (typeof renderCastepJobsList === "function") renderCastepJobsList();
  }
  window.switchCastepSidebarMode = switchCastepSidebarMode;

  function onCastepSidebarSearchInput() {
    if (CASTEP_TREE_STATE.sidebarMode === "tree") {
      renderCastepTreeExplorer();
    } else if (typeof renderCastepJobsList === "function") {
      renderCastepJobsList();
    }
  }
  window.onCastepSidebarSearchInput = onCastepSidebarSearchInput;

  function toggleCastepTreeFilesFilter() {
    CASTEP_TREE_STATE.castepOnlyFiles = !CASTEP_TREE_STATE.castepOnlyFiles;
    const btn = document.getElementById("castep-tree-filter-btn");
    if (btn) {
      btn.classList.toggle("active", CASTEP_TREE_STATE.castepOnlyFiles);
      btn.title = CASTEP_TREE_STATE.castepOnlyFiles
        ? "Showing CASTEP / DFT files only (click to show all files)"
        : "Showing all files (click to show CASTEP / DFT files only)";
    }
    renderCastepTreeExplorer();
  }
  window.toggleCastepTreeFilesFilter = toggleCastepTreeFilesFilter;

  function collapseAllCastepTreeNodes() {
    CASTEP_TREE_STATE.nodesById.forEach(n => {
      if (!n.isRoot) n.expanded = false;
    });
    renderCastepTreeExplorer();
  }
  window.collapseAllCastepTreeNodes = collapseAllCastepTreeNodes;

  async function refreshActiveCastepTreeRoots({ silent = false } = {}) {
    if (CASTEP_TREE_STATE._refreshPromise) return CASTEP_TREE_STATE._refreshPromise;
    const run = async () => {
      const readyTargets = CASTEP_TREE_STATE.roots.filter(r => r.source !== "virtual" && !r.needsPermission && (r.loaded || r.expanded));
      const permTargets = (!readyTargets.length && !silent)
        ? CASTEP_TREE_STATE.roots.filter(r => r.source !== "virtual" && r.needsPermission)
        : [];
      const targets = readyTargets.length ? readyTargets : permTargets;
      if (!targets.length) {
        renderCastepTreeExplorer();
        return;
      }
      for (const r of targets) {
        await _refreshCastepNodeSubtree(r, { interactive: permTargets.length > 0 });
      }
      renderCastepTreeExplorer();
      if (!silent && typeof showToast === "function") showToast("🔄 Refreshed mounted folder tree from disk!", "success");
    };
    CASTEP_TREE_STATE._refreshPromise = run().finally(() => { CASTEP_TREE_STATE._refreshPromise = null; });
    return CASTEP_TREE_STATE._refreshPromise;
  }
  window.refreshActiveCastepTreeRoots = refreshActiveCastepTreeRoots;

  // ---------- Mount Root / Drive / Folder Entrypoints ----------

  async function registerDirectoryHandleInTree(dirHandle, opts = {}) {
    if (!dirHandle) return null;
    // Check if an identical root handle is already mounted via OS isSameEntry()
    for (const r of CASTEP_TREE_STATE.roots) {
      if (r.source === "fsa" && r.handle && typeof r.handle.isSameEntry === "function") {
        try {
          if (await r.handle.isSameEntry(dirHandle)) {
            r.handle = dirHandle;
            r.needsPermission = false;
            r.expanded = true;
            await _refreshCastepNodeSubtree(r, { interactive: true });
            if (opts.switchToTree !== false) switchCastepSidebarMode("tree");
            return r;
          }
        } catch (_) {}
      }
    }

    const idbKey = `root_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const rootNode = _createTreeNode({
      id: idbKey,
      idbKey,
      name: dirHandle.name,
      relPath: dirHandle.name,
      kind: "dir",
      source: "fsa",
      isRoot: true,
      handle: dirHandle,
      expanded: true
    });
    CASTEP_TREE_STATE.roots.push(rootNode);
    await ensureCastepTreeNodeLoaded(rootNode, { force: true, interactive: true });
    _saveRootHandleToIdb({ id: idbKey, name: dirHandle.name, handle: dirHandle, mountedAt: Date.now() });

    if (opts.switchToTree !== false) switchCastepSidebarMode("tree");
    else renderCastepTreeExplorer();
    _syncTreeBadges();
    return rootNode;
  }
  window.registerCastepDirHandleInTree = registerDirectoryHandleInTree;

  async function mountCastepTreeRoot() {
    if (typeof window.showDirectoryPicker === "function") {
      try {
        // Use mode: "read" for widest compatibility & fastest permission prompt when mounting large root folders/drives
        const dirHandle = await window.showDirectoryPicker({ mode: "read" });
        const rootNode = await registerDirectoryHandleInTree(dirHandle, { switchToTree: true });
        if (!rootNode) return;

        // Smart UX: if user picked a leaf CASTEP calculation folder directly, open it immediately too!
        if (rootNode.hasCastepFiles) {
          await openCastepTreeFolderAsJob(rootNode);
        }
        if (typeof showToast === "function") {
          const subCnt = (rootNode.dirs || []).length;
          const fileCnt = (rootNode.files || []).length;
          showToast(
            `🌳 Mounted "${rootNode.name}" (${subCnt} subfolder${subCnt === 1 ? "" : "s"}, ${fileCnt} file${fileCnt === 1 ? "" : "s"}) — click [+] to browse on demand!`,
            "success"
          );
        }
        return;
      } catch (err) {
        if (err && err.name === "AbortError") return;
        const msg = String(err?.message || err || "");
        if (/SecurityError|NotAllowedError|system|sensitive/i.test(err?.name + " " + msg)) {
          if (typeof showToast === "function") {
            showToast(
              "⚠️ Browser security blocks raw OS system drives (e.g. C:\\). Please select your top-level data/projects folder (e.g. D:\\Research or E:\\MaterialsStudio), or run the local Python server to browse full drives.",
              "warn"
            );
          }
          return;
        }
        console.warn("[CastepTreeExplorer] showDirectoryPicker fallback:", err);
      }
    }
    // Firefox / Safari fallback: virtual directory tree via <input webkitdirectory>
    document.getElementById("castep-tree-fallback-input")?.click();
  }
  window.mountCastepTreeRoot = mountCastepTreeRoot;

  function handleCastepTreeFallbackUpload(evt) {
    const files = Array.from(evt?.target?.files || []);
    if (!files.length) return;
    const rootName = (files[0].webkitRelativePath || "").split(/[\\/]/)[0] || "Mounted Workspace";
    const rootNode = _createTreeNode({
      name: rootName,
      relPath: rootName,
      kind: "dir",
      source: "virtual",
      isRoot: true,
      loaded: true,
      expanded: true
    });

    const dirMap = new Map();
    dirMap.set(rootName, rootNode);

    const ensureDir = (segments) => {
      let key = segments[0];
      let cur = rootNode;
      for (let i = 1; i < segments.length; i++) {
        const seg = segments[i];
        const nextKey = `${key}/${seg}`;
        let child = dirMap.get(nextKey);
        if (!child) {
          child = _createTreeNode({
            name: seg,
            relPath: nextKey,
            kind: "dir",
            source: "virtual",
            isRoot: false,
            parentId: cur.id,
            rootId: rootNode.id,
            loaded: true,
            expanded: false
          });
          cur.dirs.push(child);
          dirMap.set(nextKey, child);
        }
        cur = child;
        key = nextKey;
      }
      return cur;
    };

    for (const f of files) {
      const parts = (f.webkitRelativePath || f.name).split(/[\\/]/).filter(Boolean);
      const fname = parts.pop() || f.name;
      const folderNode = parts.length ? ensureDir(parts) : rootNode;
      folderNode.files.push({ name: fname, file: f, size: f.size, mtime: f.lastModified });
    }

    // Sort all virtual dirs/files and flag CASTEP folders
    dirMap.forEach(n => {
      n.dirs.sort((a, b) => _naturalCmp(a.name, b.name));
      n.files.sort((a, b) => _naturalCmp(a.name, b.name));
      n.castepFileCount = n.files.filter(f => _isCastepJobTriggerFile(f.name)).length;
      n.hasCastepFiles = n.castepFileCount > 0;
    });

    CASTEP_TREE_STATE.roots.push(rootNode);
    switchCastepSidebarMode("tree");
    _syncTreeBadges();
    if (rootNode.hasCastepFiles) openCastepTreeFolderAsJob(rootNode);
    if (typeof showToast === "function") {
      showToast(`🌳 Loaded virtual folder tree "${rootName}" (${dirMap.size} folders, ${files.length} files)!`, "success");
    }
    evt.target.value = "";
  }
  window.handleCastepTreeFallbackUpload = handleCastepTreeFallbackUpload;

  // Mount local machine drives (C:\, D:\, E:\) or arbitrary OS path via local Python FastAPI server (if running)
  async function mountCastepBackendTreePath(targetPath = "") {
    const bases = typeof getCastepLocalBridgeCandidates === "function"
      ? getCastepLocalBridgeCandidates()
      : ["", "http://127.0.0.1:8000", "http://localhost:8000"];

    for (const base of bases) {
      try {
        const resp = await fetch(`${base}/api/castep/tree?path=${encodeURIComponent(targetPath)}&_t=${Date.now()}`);
        if (!resp.ok) continue;
        const data = await resp.json();
        if (typeof CASTEP_STUDIO_STATE !== "undefined") {
          CASTEP_STUDIO_STATE.localBackendConnected = true;
          if (base) CASTEP_STUDIO_STATE.apiBase = base;
        }
        const rootLabel = data.name || (targetPath ? targetPath : "This PC (Local Drives)");
        // Deduplicate by fullPath
        const existing = CASTEP_TREE_STATE.roots.find(r => r.source === "backend" && r.fullPath === (data.path || ""));
        if (existing) {
          existing.expanded = true;
          await _refreshCastepNodeSubtree(existing, { interactive: false });
          switchCastepSidebarMode("tree");
          return existing;
        }
        const rootNode = _createTreeNode({
          name: rootLabel,
          relPath: data.path || rootLabel,
          fullPath: data.path || "",
          kind: !targetPath ? "drive" : "dir",
          source: "backend",
          isRoot: true,
          expanded: true,
          apiBase: base
        });
        rootNode.dirs = (data.dirs || []).map(d => _createTreeNode({
          name: d.name,
          relPath: d.path,
          fullPath: d.path,
          kind: d.is_drive ? "drive" : "dir",
          source: "backend",
          isRoot: false,
          parentId: rootNode.id,
          rootId: rootNode.id,
          hasCastepFiles: Boolean(d.has_castep),
          apiBase: base
        }));
        rootNode.files = (data.files || []).map(f => ({ name: f.name, size: f.size || 0, mtime: f.mtime || 0 }));
        rootNode.castepFileCount = rootNode.files.filter(f => _isCastepJobTriggerFile(f.name)).length;
        rootNode.hasCastepFiles = rootNode.castepFileCount > 0;
        rootNode.loaded = true;

        CASTEP_TREE_STATE.roots.push(rootNode);
        switchCastepSidebarMode("tree");
        _syncTreeBadges();
        if (typeof showToast === "function") {
          showToast(`💻 Mounted "${rootLabel}" via Local Python Server!`, "success");
        }
        return rootNode;
      } catch (_) {}
    }
    return null;
  }
  window.mountCastepBackendTreePath = mountCastepBackendTreePath;

  function unmountCastepTreeRoot(rootId, evt) {
    if (evt) { evt.preventDefault(); evt.stopPropagation(); }
    const idx = CASTEP_TREE_STATE.roots.findIndex(r => r.id === rootId);
    if (idx === -1) return;
    const removed = CASTEP_TREE_STATE.roots[idx];
    CASTEP_TREE_STATE.roots.splice(idx, 1);
    if (removed.idbKey) _removeRootHandleFromIdb(removed.idbKey);

    // Prune descendants from map
    const prune = (n) => {
      if (!n) return;
      CASTEP_TREE_STATE.nodesById.delete(n.id);
      (n.dirs || []).forEach(prune);
    };
    prune(removed);

    if (CASTEP_TREE_STATE.activeFolderId && !CASTEP_TREE_STATE.nodesById.has(CASTEP_TREE_STATE.activeFolderId)) {
      CASTEP_TREE_STATE.activeFolderId = null;
      CASTEP_TREE_STATE.activeFileKey = null;
    }
    _syncTreeBadges();
    renderCastepTreeExplorer();
    if (typeof showToast === "function") showToast(`Unmounted "${removed.name}" from Explorer Tree.`, "info");
  }
  window.unmountCastepTreeRoot = unmountCastepTreeRoot;

  // ---------- Tree Interactions: Expand, Open Folder, Click File, Scan Subtree ----------

  async function toggleCastepTreeNode(nodeId, evt) {
    if (evt) { evt.preventDefault(); evt.stopPropagation(); }
    const node = CASTEP_TREE_STATE.nodesById.get(nodeId);
    if (!node) return;
    if (!node.loaded || node.needsPermission) {
      const ok = await ensureCastepTreeNodeLoaded(node, { interactive: true });
      if (ok) node.expanded = true;
    } else {
      node.expanded = !node.expanded;
    }
    renderCastepTreeExplorer();
  }
  window.toggleCastepTreeNode = toggleCastepTreeNode;

  async function onCastepTreeFolderClick(nodeId, evt) {
    if (evt) { evt.preventDefault(); evt.stopPropagation(); }
    const node = CASTEP_TREE_STATE.nodesById.get(nodeId);
    if (!node) return;

    const wasLoaded = node.loaded && !node.needsPermission;
    if (!wasLoaded) {
      const ok = await ensureCastepTreeNodeLoaded(node, { interactive: true });
      if (!ok) return;
      node.expanded = true;
    } else if (!node.hasCastepFiles) {
      // Pure container folder -> toggle expand/collapse naturally
      node.expanded = !node.expanded;
    } else {
      // CASTEP job folder -> always expand so user sees its files AND open it in CastAn
      node.expanded = true;
    }

    CASTEP_TREE_STATE.activeFolderId = node.id;
    CASTEP_TREE_STATE.activeFileKey = null;
    renderCastepTreeExplorer();

    if (node.hasCastepFiles) {
      await openCastepTreeFolderAsJob(node);
    }
  }
  window.onCastepTreeFolderClick = onCastepTreeFolderClick;

  async function onCastepTreeFileClick(folderNodeId, fileName, evt) {
    if (evt) { evt.preventDefault(); evt.stopPropagation(); }
    const folderNode = CASTEP_TREE_STATE.nodesById.get(folderNodeId);
    if (!folderNode) return;
    CASTEP_TREE_STATE.activeFolderId = folderNode.id;
    CASTEP_TREE_STATE.activeFileKey = `${folderNode.id}::${fileName}`;
    renderCastepTreeExplorer();

    const low = String(fileName || "").toLowerCase();

    // Gateway .sbj file clicked
    if (low.endsWith(".sbj")) {
      const entry = (folderNode.files || []).find(f => f.name === fileName);
      if (entry && typeof readFromFileOrHandle === "function" && typeof parseSbjTextClient === "function") {
        const txt = await readFromFileOrHandle(entry.handle || entry.file, false);
        if (txt) {
          const rec = parseSbjTextClient(txt, fileName, folderNode.relPath.toLowerCase().includes("archive"));
          CASTEP_STUDIO_STATE.gatewayJobs = [rec, ...(CASTEP_STUDIO_STATE.gatewayJobs || []).filter(g => g.job_id !== rec.job_id)];
          CASTEP_STUDIO_STATE.gatewayConnected = true;
          if (typeof renderMsGatewayTable === "function") renderMsGatewayTable();
          if (typeof switchCastepStagePane === "function") switchCastepStagePane("gateway");
        }
      }
      return;
    }

    // Open parent folder as CASTEP calculation job (matching seed of clicked file!)
    const job = await openCastepTreeFolderAsJob(folderNode, { targetFile: fileName });
    if (!job) {
      // Non-CASTEP plain text file (.txt, .bib, .log, .csv, .dat, .py, etc.) -> preview directly in Files tab!
      await _previewRawTreeFileInEditor(folderNode, fileName);
      return;
    }

    // Automatically jump to the best matching CastAn analysis pane for the clicked file!
    const targetPane = _inferCastepPaneForFile(fileName);
    if (targetPane && typeof switchCastepStagePane === "function") {
      await switchCastepStagePane(targetPane);
    }

    if (targetPane === "files") {
      const tabKey = _inferFileEditorTabForFile(fileName);
      if (tabKey && typeof switchCastepFileEditorTab === "function") {
        const btn = document.querySelector(`.castep-file-tab[onclick*="'${tabKey}'"]`);
        switchCastepFileEditorTab(tabKey, btn);
      } else {
        await _previewRawTreeFileInEditor(folderNode, fileName);
      }
    }
  }
  window.onCastepTreeFileClick = onCastepTreeFileClick;

  function _inferCastepPaneForFile(fname) {
    const low = String(fname || "").toLowerCase();
    if (/\.(xsd|cif|cell|xyz|msi)$/i.test(low) || low === "poscar" || low === "contcar") return "builder";
    if (low.endsWith("_bandstr.bands") || low.endsWith("_dos.bands") || low.endsWith(".pdos_bin")) return "electronic";
    if (low.endsWith(".xcd") && /(band structure|density of states|\bdos\b|pdos)/i.test(low)) return "electronic";
    if (/\.(ome_bin|cst_ome)$/i.test(low) || low.endsWith("_optics.bands") || low.endsWith("_optics.castep")) return "optics";
    if (low.endsWith(".xcd") && /(optic|dielec|absorp|reflect|refract|loss)/i.test(low) && !/(convergence|energies)/i.test(low)) return "optics";
    if (/\.(pot_fmt|epot_fmt|cst_esp)$/i.test(low) || (low.endsWith(".xcd") && /potential/i.test(low))) return "potential";
    if (/\.(chdiff|charg_frm|den_fmt|cube)$/i.test(low)) return "chdiff";
    if (low.endsWith(".geom") || (low.endsWith(".xcd") && /(convergence|energies)/i.test(low))) return "convergence";
    if (/\.(md|xtd|trj)$/i.test(low) || (low.endsWith(".xcd") && /(temperature|constant of motion|_constant|_pressure|_volume)/i.test(low))) return "aimd";
    if (low.endsWith(".phonon") || (low.endsWith(".castep") && /_phon/i.test(low))) return "phonon";
    if (low.endsWith(".castep") || low.endsWith(".param") || low === "status.txt" || low.endsWith(".bib") || low.endsWith(".txt")) return "files";
    return null;
  }

  function _inferFileEditorTabForFile(fname) {
    const low = String(fname || "").toLowerCase();
    if (low.endsWith(".castep")) return "castep";
    if (low.endsWith(".param")) return "param";
    if (low === "status.txt") return "status";
    if (low.endsWith(".cell")) return "cell";
    if (low.endsWith(".geom")) return "geom";
    if (low.endsWith(".xsd")) return "xsd";
    if (low.endsWith(".cif")) return "cif";
    if (low === "poscar" || low === "contcar") return "poscar";
    return null;
  }

  async function _previewRawTreeFileInEditor(folderNode, fileName) {
    const entry = (folderNode.files || []).find(f => f.name === fileName);
    if (!entry) return;
    let txt = "";
    if (entry.handle || entry.file) {
      if (typeof readFromFileOrHandle === "function") {
        txt = await readFromFileOrHandle(entry.handle || entry.file, false) || "";
      }
    }
    if (!txt && folderNode.source === "backend") return;
    if (typeof switchCastepStagePane === "function") await switchCastepStagePane("files");
    const ta = document.getElementById("castep-file-editor-textarea");
    const lbl = document.getElementById("castep-file-editor-label");
    if (lbl) lbl.textContent = `${fileName} (${folderNode.relPath})`;
    if (ta) ta.value = txt.length > 500000 ? (txt.slice(0, 500000) + "\n\n... [truncated preview at 500 KB]") : txt;
  }

  async function refreshSingleCastepTreeFolder(nodeId, evt) {
    if (evt) { evt.preventDefault(); evt.stopPropagation(); }
    const node = CASTEP_TREE_STATE.nodesById.get(nodeId);
    if (!node) return;
    node.expanded = true;
    await _refreshCastepNodeSubtree(node, { interactive: true });
    renderCastepTreeExplorer();
    if (typeof showToast === "function") showToast(`🔄 Refreshed "${node.name}" from disk!`, "success");
  }
  window.refreshSingleCastepTreeFolder = refreshSingleCastepTreeFolder;

  // Open a SINGLE folder node in the Tree directly as a CastAn job (instant, reads ONLY this folder!)
  async function openCastepTreeFolderAsJob(folderNode, opts = {}) {
    if (!folderNode) return null;
    if (!folderNode.loaded) {
      const ok = await ensureCastepTreeNodeLoaded(folderNode, { interactive: true });
      if (!ok) return null;
    }

    const relevant = (folderNode.files || []).filter(f => _isCastepJobTriggerFile(f.name));
    if (!relevant.length) return null;

    // Backend-mounted folder -> load via /api/castep/job
    if (folderNode.source === "backend") {
      const targetSeed = opts.targetFile && typeof normalizeCastepSeedClient === "function"
        ? normalizeCastepSeedClient(opts.targetFile)
        : null;
      const base = folderNode.apiBase || CASTEP_STUDIO_STATE.apiBase || "";
      try {
        const q = `folder=${encodeURIComponent(folderNode.fullPath)}` + (targetSeed ? `&seed=${encodeURIComponent(targetSeed)}` : "");
        const resp = await fetch(`${base}/api/castep/job?${q}&_t=${Date.now()}`);
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        const detail = await resp.json();
        const seed = detail.seed || targetSeed || folderNode.name;
        const jobId = `tree_be_${Math.abs(hashStringSimple(`${folderNode.fullPath}::${seed}`))}`;
        const jobObj = enrichCastepJobSummary({
          ...detail,
          id: jobId,
          title: `${seed} (${folderNode.name})`,
          folder: folderNode.fullPath,
          seed,
          _hydrated: true
        });
        const merged = await mergeCastepJobsPreserveDistinct([jobObj]);
        const activeJob = merged[0] || jobObj;
        renderCastepJobsList();
        updateCastepKpiBar();
        await loadCastepJobIntoStudio(activeJob.id);
        _syncTreeBadges();
        return activeJob;
      } catch (err) {
        if (typeof showToast === "function") showToast(`Could not load "${folderNode.name}": ${err?.message || err}`, "warn");
        return null;
      }
    }

    // Browser FSA or Virtual folder -> group this folder's files by CASTEP seed
    const statusEntry = relevant.find(f => f.name.toLowerCase() === "status.txt") || null;
    const bySeed = {};
    for (const f of relevant) {
      if (f.name.toLowerCase() === "status.txt") continue;
      const seed = typeof normalizeCastepSeedClient === "function"
        ? normalizeCastepSeedClient(f.name)
        : f.name.replace(/\.[^.]+$/, "");
      if (!bySeed[seed]) bySeed[seed] = [];
      bySeed[seed].push(f);
    }
    const seedNames = Object.keys(bySeed);
    if (!seedNames.length) return null;

    // Pick seed matching clicked file (if any), else prefer the seed that has .castep / .cell / most files
    let chosenSeed = seedNames[0];
    if (opts.targetFile && typeof normalizeCastepSeedClient === "function") {
      const clickSeed = normalizeCastepSeedClient(opts.targetFile);
      const exact = seedNames.find(s => s.toLowerCase() === clickSeed.toLowerCase());
      if (exact) chosenSeed = exact;
    } else if (seedNames.length > 1) {
      seedNames.sort((a, b) => {
        const aHas = bySeed[a].some(f => f.name.toLowerCase().endsWith(".castep")) ? 100 : 0;
        const bHas = bySeed[b].some(f => f.name.toLowerCase().endsWith(".castep")) ? 100 : 0;
        return (bHas + bySeed[b].length) - (aHas + bySeed[a].length);
      });
      chosenSeed = seedNames[0];
    }

    const entries = bySeed[chosenSeed];
    const fnames = entries.map(e => e.name);
    const fileMap = {};
    let maxMtime = 0;
    const sigParts = [];
    for (const e of entries) {
      const fh = e.handle || e.file;
      fileMap[e.name] = fh;
      try {
        const fMeta = (fh && typeof fh.getFile === "function") ? await fh.getFile() : fh;
        if (fMeta && fMeta.lastModified > maxMtime) maxMtime = fMeta.lastModified;
        if (fMeta) sigParts.push(`${e.name}:${fMeta.size}:${fMeta.lastModified}`);
      } catch (_) {}
    }
    if (statusEntry) {
      fnames.push("Status.txt");
      fileMap["Status.txt"] = statusEntry.handle || statusEntry.file;
    }

    const hasCastep = fnames.some(n => n.toLowerCase() === `${chosenSeed.toLowerCase()}.castep`);
    const hasStatus = Boolean(statusEntry);
    const hasOptics = fnames.some(n => (/optic|dielec|absorp/i.test(n) && n.toLowerCase().endsWith(".xcd") && !/(convergence|energies)/i.test(n)) || /\.(ome_bin|cst_ome)$/i.test(n) || n.toLowerCase().endsWith("_optics.bands") || n.toLowerCase().endsWith("_optics.castep"));
    const hasBandDos = fnames.some(n => n.toLowerCase().endsWith("_bandstr.bands") || n.toLowerCase().endsWith("_dos.bands") || n.toLowerCase().endsWith(".pdos_bin") || (/(band structure|density of states|dos|pdos)/i.test(n) && n.toLowerCase().endsWith(".xcd")));
    const hasChdiff = fnames.some(n => /\.(chdiff|charg_frm|den_fmt|cube)$/i.test(n));

    const rootNode = CASTEP_TREE_STATE.nodesById.get(folderNode.rootId) || folderNode;
    const jobId = `tree_${Math.abs(hashStringSimple(`${folderNode.relPath}::${chosenSeed}`))}`;
    const jobObj = enrichCastepJobSummary({
      id: jobId,
      title: `${chosenSeed} (${folderNode.name})`,
      project: rootNode.name || "Mounted Tree",
      material: chosenSeed,
      folder: folderNode.relPath,
      seed: chosenSeed,
      status: hasCastep ? "Completed" : (hasStatus ? "Active / Running" : "Input Ready"),
      mtime: maxMtime,
      updated_at: maxMtime ? new Date(maxMtime).toISOString().slice(0, 19).replace("T", " ") : "",
      files_list: fnames.sort(),
      has_optics: hasOptics,
      has_band_dos: hasBandDos,
      has_chdiff: hasChdiff,
      charg_frm_files: fnames.filter(n => /\.(charg_frm|den_fmt|cube)$/i.test(n)),
      _dirHandle: folderNode.handle || null,
      _mountRootHandle: rootNode.handle || folderNode.handle || null,
      _contentSig: sigParts.sort().join("|"),
      _fileMap: fileMap,
      _hydrated: false
    });

    // If this exact folder+seed is already the active job and hydrated, skip re-hydrating!
    const existing = (CASTEP_STUDIO_STATE.jobs || []).find(j =>
      j.id === jobId ||
      (j.folder === folderNode.relPath && (j.seed || "").toLowerCase() === chosenSeed.toLowerCase())
    );
    if (existing && existing._hydrated && existing.id === CASTEP_STUDIO_STATE.activeJobId) {
      return existing;
    }

    const merged = await mergeCastepJobsPreserveDistinct([jobObj]);
    const activeJob = merged[0] || jobObj;
    if (typeof updateCastepConnectionPill === "function") {
      updateCastepConnectionPill(true, `Tree: ${folderNode.relPath} • ${CASTEP_STUDIO_STATE.jobs.length} loaded`);
    }
    if (typeof renderCastepJobsList === "function") renderCastepJobsList();
    if (typeof updateCastepKpiBar === "function") updateCastepKpiBar();
    await loadCastepJobIntoStudio(activeJob.id);
    _syncTreeBadges();
    return activeJob;
  }
  window.openCastepTreeFolderAsJob = openCastepTreeFolderAsJob;

  // Batch-scan all CASTEP jobs inside a specific subfolder in the Tree into Loaded Jobs
  async function scanCastepTreeSubfolderToJobs(nodeId, evt) {
    if (evt) { evt.preventDefault(); evt.stopPropagation(); }
    const node = CASTEP_TREE_STATE.nodesById.get(nodeId);
    if (!node) return;
    if (node.source === "fsa" && node.handle && typeof scanMountedDirectoryHandleRecursive === "function") {
      if (typeof showToast === "function") showToast(`⚡ Scanning CASTEP calculations inside "${node.name}"...`, "info");
      const discovered = [];
      const sbjList = [];
      const gwMeta = { active: [], archived: [], servers: [], gwInfo: null, gwParams: null };
      const rootNode = CASTEP_TREE_STATE.nodesById.get(node.rootId) || node;
      await scanMountedDirectoryHandleRecursive(node.handle, node.relPath, 0, discovered, sbjList, gwMeta, Date.now() % 100000, rootNode.handle || node.handle);
      discovered.sort((a, b) => (b.mtime || 0) - (a.mtime || 0));
      if (discovered.length > 0) {
        const merged = await mergeCastepJobsPreserveDistinct(discovered);
        renderCastepJobsList();
        updateCastepKpiBar();
        await loadCastepJobIntoStudio(merged[0].id);
        _syncTreeBadges();
        switchCastepSidebarMode("jobs");
        if (typeof showToast === "function") {
          showToast(`✅ Loaded ${merged.length} calculation(s) from "${node.name}" into Jobs list!`, "success");
        }
      } else {
        if (typeof showToast === "function") showToast(`No CASTEP calculation files found inside "${node.name}".`, "warn");
      }
      return;
    }
    if (node.source === "virtual") {
      const collected = [];
      const walk = async (n) => {
        if (n.hasCastepFiles) {
          const j = await openCastepTreeFolderAsJob(n);
          if (j) collected.push(j);
        }
        for (const d of (n.dirs || [])) await walk(d);
      };
      await walk(node);
      _syncTreeBadges();
      if (collected.length) {
        switchCastepSidebarMode("jobs");
        if (typeof showToast === "function") showToast(`✅ Loaded ${collected.length} calculation(s) from "${node.name}"!`, "success");
      } else if (typeof showToast === "function") {
        showToast(`No CASTEP files found inside "${node.name}".`, "warn");
      }
      return;
    }
    if (node.source === "backend") {
      const inp = document.getElementById("castep-root-path-input");
      if (inp) inp.value = node.fullPath;
      if (typeof scanCastepLocalMachineJobs === "function") {
        await scanCastepLocalMachineJobs();
        switchCastepSidebarMode("jobs");
      }
    }
  }
  window.scanCastepTreeSubfolderToJobs = scanCastepTreeSubfolderToJobs;

  // ---------- Tree Rendering (Materials Studio Project Explorer Style) ----------

  function _syncTreeBadges() {
    const jobsCnt = (typeof CASTEP_STUDIO_STATE !== "undefined" && Array.isArray(CASTEP_STUDIO_STATE.jobs))
      ? CASTEP_STUDIO_STATE.jobs.length
      : 0;
    const jobsBadge = document.getElementById("castep-sb-jobs-count");
    if (jobsBadge) jobsBadge.textContent = String(jobsCnt);
    const rootsBadge = document.getElementById("castep-sb-roots-count");
    if (rootsBadge) rootsBadge.textContent = String(CASTEP_TREE_STATE.roots.length);
  }
  window._syncCastepTreeBadges = _syncTreeBadges;

  function _nodeMatchesSearch(node, q) {
    if (!q) return true;
    if (node.name.toLowerCase().includes(q)) return true;
    if ((node.files || []).some(f => f.name.toLowerCase().includes(q))) return true;
    return (node.dirs || []).some(d => _nodeMatchesSearch(d, q));
  }

  function _renderTreeFolderHtml(node, q, depth) {
    if (q && !_nodeMatchesSearch(node, q)) return "";

    const isExpanded = Boolean(node.expanded || (q && node.loaded));
    const isActFolder = CASTEP_TREE_STATE.activeFolderId === node.id && !CASTEP_TREE_STATE.activeFileKey;
    const toggleChar = node.loading ? "…" : (isExpanded ? "−" : "+");
    const folderIcon = node.kind === "drive"
      ? ICON_DRIVE
      : (isExpanded ? ICON_FOLDER_OPEN : ICON_FOLDER_CLOSED);

    const permPill = node.needsPermission
      ? `<span class="castep-tree-perm-pill" title="Browser requires 1 click after reload to re-authorize local folder read access">🔓 Reconnect</span>`
      : "";
    const castepDot = node.hasCastepFiles
      ? `<span class="castep-tree-job-dot" title="${node.castepFileCount} CASTEP/structure file(s) — click folder to open in CastAn"></span>`
      : "";

    const actionsHtml = `
      <span class="castep-tree-row-actions" onclick="event.stopPropagation()">
        ${node.hasCastepFiles ? `<button type="button" class="castep-tree-act-btn is-open" onclick="onCastepTreeFolderClick('${node.id}', event)" title="Open this calculation in CastAn">▶</button>` : ""}
        <button type="button" class="castep-tree-act-btn" onclick="scanCastepTreeSubfolderToJobs('${node.id}', event)" title="Scan all CASTEP jobs inside this folder into Jobs List">⚡</button>
        ${node.source !== "virtual" ? `<button type="button" class="castep-tree-act-btn" onclick="refreshSingleCastepTreeFolder('${node.id}', event)" title="Refresh folder from disk">↻</button>` : ""}
        ${node.isRoot ? `<button type="button" class="castep-tree-act-btn is-del" onclick="unmountCastepTreeRoot('${node.id}', event)" title="Unmount root folder">×</button>` : ""}
      </span>
    `;

    let childrenHtml = "";
    if (isExpanded) {
      if (node.loading) {
        childrenHtml = `<div class="castep-tree-children"><div class="castep-tree-empty-branch">Loading...</div></div>`;
      } else if (node.needsPermission) {
        childrenHtml = `<div class="castep-tree-children"><div class="castep-tree-empty-branch" style="cursor:pointer; color:#b45309;" onclick="toggleCastepTreeNode('${node.id}', event)">🔓 Click to grant read access to "${_esc(node.name)}"</div></div>`;
      } else if (!node.loaded && node.source !== "virtual") {
        childrenHtml = `<div class="castep-tree-children"><div class="castep-tree-empty-branch">Loading...</div></div>`;
        if (!node._autoLoadQueued) {
          node._autoLoadQueued = true;
          Promise.resolve().then(() => {
            node._autoLoadQueued = false;
            if (node.expanded && !node.loaded && !node.loading && !node.needsPermission) {
              ensureCastepTreeNodeLoaded(node, { force: false, interactive: false });
            }
          });
        }
      } else {
        const visibleDirs = (node.dirs || []).filter(d => !q || _nodeMatchesSearch(d, q));
        const visibleFiles = (node.files || []).filter(f => {
          if (CASTEP_TREE_STATE.castepOnlyFiles && !_isCastepRelevantFile(f.name)) return false;
          if (q && !f.name.toLowerCase().includes(q) && !node.name.toLowerCase().includes(q)) return false;
          return true;
        });

        if (!visibleDirs.length && !visibleFiles.length) {
          childrenHtml = `<div class="castep-tree-children"><div class="castep-tree-empty-branch">${CASTEP_TREE_STATE.castepOnlyFiles ? "(no CASTEP files here)" : "(empty folder)"}</div></div>`;
        } else {
          const dirParts = visibleDirs.map(d => _renderTreeFolderHtml(d, q, depth + 1)).join("");
          const fileParts = visibleFiles.map(f => {
            const fKey = `${node.id}::${f.name}`;
            const isActFile = CASTEP_TREE_STATE.activeFileKey === fKey;
            const isSci = _isCastepRelevantFile(f.name);
            const safeName = _esc(f.name);
            return `
              <div class="castep-tree-item is-file ${isActFile ? "active" : ""} ${isSci ? "is-sci" : "is-other"}"
                data-tree-dir="${node.id}" data-tree-file="${safeName}"
                onclick="onCastepTreeFileClick(this.dataset.treeDir, this.dataset.treeFile, event)"
                title="${_esc(node.relPath + "/" + f.name)}">
                <span class="castep-tree-branch-elbow"></span>
                <span class="castep-tree-ico">${_getFileIconSvg(f.name)}</span>
                <span class="castep-tree-label">${safeName}</span>
              </div>
            `;
          }).join("");
          childrenHtml = `<div class="castep-tree-children">${dirParts}${fileParts}</div>`;
        }
      }
    }

    return `
      <div class="castep-tree-node ${node.isRoot ? "is-root" : ""}" data-tree-id="${node.id}">
        <div class="castep-tree-item is-dir ${isActFolder ? "active" : ""} ${node.hasCastepFiles ? "has-castep" : ""}"
          onclick="onCastepTreeFolderClick('${node.id}', event)"
          title="${_esc(node.fullPath || node.relPath)}">
          ${node.isRoot ? "" : `<span class="castep-tree-branch-elbow"></span>`}
          <button type="button" class="castep-tree-toggle ${node.loading ? "is-busy" : ""}"
            onclick="toggleCastepTreeNode('${node.id}', event)"
            aria-label="${isExpanded ? "Collapse" : "Expand"} ${_esc(node.name)}">${toggleChar}</button>
          <span class="castep-tree-ico">${folderIcon}</span>
          <span class="castep-tree-label">${_esc(node.name)}</span>
          ${castepDot}${permPill}${actionsHtml}
        </div>
        ${childrenHtml}
      </div>
    `;
  }

  function renderCastepTreeExplorer() {
    _syncTreeBadges();
    const cont = document.getElementById("castep-tree-container");
    if (!cont) return;

    const prevScrollTop = cont.scrollTop;
    const prevScrollLeft = cont.scrollLeft;

    if (!CASTEP_TREE_STATE.roots.length) {
      cont.innerHTML = `
        <div class="castep-tree-empty-state">
          <div style="font-size:26px; margin-bottom:5px;">🌳</div>
          <div style="font-weight:800; color:#0f172a; font-size:12.5px; margin-bottom:4px;">Materials Studio Folder Tree</div>
          <div style="font-size:11.5px; color:#475569; line-height:1.5; margin-bottom:10px;">
            Mount any workspace root folder or local drive from your computer and browse nested CASTEP subfolders &amp; files on demand — instant loading with zero lag.
          </div>
          <div style="display:flex; flex-direction:column; gap:6px;">
            <button type="button" class="btn btn-primary btn-sm" style="width:100%;" onclick="mountCastepTreeRoot()">
              🌳 Mount Root Folder / Workspace
            </button>
            <button type="button" class="btn btn-outline btn-sm" style="width:100%;" onclick="mountCastepLocalDirectory()">
              📂 Quick-Scan Single CASTEP Folder
            </button>
            <button type="button" class="btn btn-outline btn-sm" style="width:100%;" onclick="document.getElementById('castep-file-upload-input').click()">
              📥 Import CASTEP / CIF / Δρ Files
            </button>
          </div>
          <div class="castep-tree-tip">
            💡 <strong>Tip:</strong> Chrome/Edge remembers mounted folders across reloads. Select your main calculations folder (e.g. <code>E:\\MaterialsStudio</code> or <code>D:\\DFT</code>); to browse raw OS drives (<code>C:\\</code>, <code>E:\\</code>), run the local server &amp; click <strong>Scan</strong>.
          </div>
        </div>
      `;
      return;
    }

    const q = (document.getElementById("castep-job-search")?.value || "").trim().toLowerCase();
    const html = CASTEP_TREE_STATE.roots.map(r => _renderTreeFolderHtml(r, q, 0)).join("");
    cont.innerHTML = html
      ? `<div class="castep-tree-root-wrap">${html}</div>`
      : `<div style="padding:18px 12px; text-align:center; color:#64748b; font-size:12px;">No mounted folders or files match "<strong>${_esc(q)}</strong>".</div>`;

    cont.scrollTop = prevScrollTop;
    cont.scrollLeft = prevScrollLeft;
  }
  window.renderCastepTreeExplorer = renderCastepTreeExplorer;

  // ---------- Restore Saved Mounted Handles From IndexedDB on Boot ----------

  async function initCastepTreeExplorer() {
    if (CASTEP_TREE_STATE.idbReady) return;
    CASTEP_TREE_STATE.idbReady = true;
    const savedRoots = await _loadSavedRootHandlesFromIdb();
    if (savedRoots.length > 0) {
      for (const rec of savedRoots) {
        if (!rec || !rec.handle) continue;
        let hasPerm = false;
        try {
          if (typeof rec.handle.queryPermission === "function") {
            hasPerm = (await rec.handle.queryPermission({ mode: "read" })) === "granted";
          }
        } catch (_) {}
        const node = _createTreeNode({
          id: rec.id,
          idbKey: rec.id,
          name: rec.name || rec.handle.name || "Mounted Folder",
          relPath: rec.name || rec.handle.name || "Mounted Folder",
          kind: "dir",
          source: "fsa",
          isRoot: true,
          handle: rec.handle,
          needsPermission: !hasPerm,
          expanded: hasPerm
        });
        CASTEP_TREE_STATE.roots.push(node);
        if (hasPerm) {
          ensureCastepTreeNodeLoaded(node, { interactive: false });
        }
      }
      // Show Explorer Tree automatically when user already has mounted roots!
      switchCastepSidebarMode("tree");
    } else {
      // Default to Explorer Tree view so user sees the upgraded tree mount UI immediately while keeping Jobs tab 1 click away
      switchCastepSidebarMode("tree");
    }
  }
  window.initCastepTreeExplorer = initCastepTreeExplorer;

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => setTimeout(initCastepTreeExplorer, 120));
  } else {
    setTimeout(initCastepTreeExplorer, 120);
  }
})();
