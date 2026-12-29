// ============================================================================
// VaspAn — Materials Studio / CastAn-Style Lazy Folder & Drive Tree Explorer (v394)
// Mount entire VASP workspace root folders lazily on demand:
//   (1) Native File System Access API (Chrome/Edge, zero server) + IndexedDB persistence
//   (2) Fallback <input webkitdirectory> virtual tree (Firefox/Safari)
//   (3) Direct folder load -> auto-parses POSCAR/CONTCAR/INCAR/KPOINTS/POTCAR/
//       OSZICAR/OUTCAR/EIGENVAL/PROCAR/DOSCAR/vasprun.xml/LOCPOT/CHGCAR/XDATCAR
//   (4) Direct write-back of generated POSCAR/INCAR/KPOINTS/submit.sh into active folder
// ============================================================================

(function (global) {
  "use strict";

  const IDB_NAME = "matsci_vaspan_tree_idb_v1";
  const IDB_STORE = "roots";
  const SKIP_DIRS = new Set([
    ".git", ".svn", ".hg", "node_modules", "__pycache__",
    "$recycle.bin", "system volume information", "windows", "programdata"
  ]);

  const VASP_NAMES = new Set([
    "poscar", "contcar", "incar", "kpoints", "potcar", "oszicar", "outcar",
    "eigenval", "procar", "doscar", "vasprun.xml", "locpot", "chgcar",
    "chg", "parchg", "elfcar", "xdatcar", "ibzkpt", "pcdat", "report",
    "acf.dat", "bcf.dat", "avf.dat", "total_dos.dat", "band.yaml", "thermal_properties.yaml",
    "submit.sh", "run.sh"
  ]);
  const VASP_EXT_RE = /\.(vasp|cif|cell|xsd|xyz|xml|yaml|sh|slurm|pbs|dat|csv|txt|json)$/i;

  const STATE = {
    roots: [],
    nodesById: new Map(),
    activeFolderId: null,
    activeFileKey: null,
    vaspOnlyFiles: false,
    nextSeq: 1,
    searchQuery: ""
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

  function isVaspFile(fname) {
    const low = String(fname || "").toLowerCase();
    if (VASP_NAMES.has(low)) return true;
    if (/^(poscar|contcar|incar|kpoints|potcar|oszicar|outcar|eigenval|procar|doscar|locpot|chgcar|parchg|xdatcar|vasprun)/i.test(low)) return true;
    return VASP_EXT_RE.test(low);
  }

  const ICON_FOLDER_CLOSED = `<svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><path d="M1.5 3.2A1.2 1.2 0 0 1 2.7 2h3.4l1.3 1.4h5.9a1.2 1.2 0 0 1 1.2 1.2v7.7a1.2 1.2 0 0 1-1.2 1.2H2.7a1.2 1.2 0 0 1-1.2-1.2V3.2z" fill="#f7d560" stroke="#9a7416" stroke-width="1"/><path d="M1.8 5.2h12.4" stroke="#d9a62e" stroke-width="0.8"/></svg>`;
  const ICON_FOLDER_OPEN = `<svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><path d="M1.5 3.2A1.2 1.2 0 0 1 2.7 2h3.3l1.3 1.3h5.4a1.1 1.1 0 0 1 1.1 1.1v1.4H2.4L1.5 12V3.2z" fill="#e8be3c" stroke="#9a7416" stroke-width="1"/><path d="M2.6 5.6h12.1l-1.5 7.4a.9.9 0 0 1-.9.7H2.1a.7.7 0 0 1-.7-.9l1.2-7.2z" fill="#fbe07c" stroke="#9a7416" stroke-width="1"/></svg>`;

  function _getFileIcon(fname) {
    const low = String(fname || "").toLowerCase();
    if (/^(poscar|contcar)/.test(low) || /\.(vasp|cif|xsd|cell|xyz)$/i.test(low)) {
      return `<svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><line x1="4.5" y1="5" x2="10.8" y2="3.8" stroke="#334155" stroke-width="1.1"/><line x1="4.5" y1="5" x2="7.5" y2="11.5" stroke="#334155" stroke-width="1.1"/><line x1="10.8" y1="3.8" x2="12.2" y2="10.5" stroke="#334155" stroke-width="1.1"/><circle cx="4.5" cy="5" r="2.2" fill="#dc2626"/><circle cx="10.8" cy="3.8" r="2.0" fill="#2563eb"/><circle cx="7.5" cy="11.5" r="2.1" fill="#0f766e"/><circle cx="12.2" cy="10.5" r="1.7" fill="#f59e0b"/></svg>`;
    }
    if (/^(eigenval|procar|doscar)/.test(low)) {
      return `<svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><path d="M1.5 5.3c1.6-2.4 3.2-2.4 4.8 0s3.2 2.4 4.8 0 2.4-2 3.4-.4" fill="none" stroke="#15803d" stroke-width="1.4"/><path d="M1.5 10.5c1.6-2.2 3.2-2.2 4.8 0s3.2 2.2 4.8 0 2.4-1.8 3.4-.3" fill="none" stroke="#0d9488" stroke-width="1.3"/></svg>`;
    }
    if (/^(locpot|chgcar|parchg|elfcar)/.test(low)) {
      return `<svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><polygon points="8,1.6 13.8,4.8 8,8 2.2,4.8" fill="#fde68a" stroke="#b45309" stroke-width="0.9"/><polygon points="2.2,4.8 8,8 8,14.4 2.2,11.2" fill="#bae6fd" stroke="#0369a1" stroke-width="0.9"/><polygon points="13.8,4.8 8,8 8,14.4 13.8,11.2" fill="#ddd6fe" stroke="#6d28d9" stroke-width="0.9"/></svg>`;
    }
    if (/^(outcar|oszicar|vasprun)/.test(low)) {
      return `<svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><path d="M3 1.5h6.8L13 4.7V14.5H3V1.5z" fill="#ffffff" stroke="#475569" stroke-width="1"/><rect x="4.5" y="4" width="4.2" height="1.5" rx="0.4" fill="#b45309"/><path d="M4.5 7.4h7M4.5 9.6h7M4.5 11.8h5" stroke="#9a3412" stroke-width="1.1"/></svg>`;
    }
    if (/^(xdatcar)/.test(low)) {
      return `<svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><rect x="2" y="2.2" width="8.5" height="7" rx="1" fill="#f8fafc" stroke="#64748b" stroke-width="0.9"/><rect x="5.5" y="6.5" width="8.5" height="7" rx="1" fill="#fef3c7" stroke="#b45309" stroke-width="1"/><circle cx="8.6" cy="10" r="1.2" fill="#dc2626"/><circle cx="11.4" cy="9.4" r="1.1" fill="#2563eb"/></svg>`;
    }
    return `<svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><path d="M3.2 1.8h6.4L12.8 5v9.2H3.2V1.8z" fill="#f8fafc" stroke="#94a3b8" stroke-width="1"/><path d="M9.4 1.8V5h3.4" fill="#e2e8f0" stroke="#94a3b8" stroke-width="0.9"/></svg>`;
  }

  // IndexedDB persistence for FileSystemDirectoryHandle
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
      const tx = db.transaction(IDB_STORE, "readwrite");
      tx.objectStore(IDB_STORE).put({ id, name, handle, savedAt: Date.now() });
    } catch (_) {}
  }

  async function _deleteRootHandle(id) {
    try {
      const db = await _openIdb();
      const tx = db.transaction(IDB_STORE, "readwrite");
      tx.objectStore(IDB_STORE).delete(id);
    } catch (_) {}
  }

  async function restoreSavedRoots() {
    try {
      const db = await _openIdb();
      const tx = db.transaction(IDB_STORE, "readonly");
      const req = tx.objectStore(IDB_STORE).getAll();
      req.onsuccess = () => {
        const rows = req.result || [];
        rows.forEach(r => {
          if (!r || !r.handle || STATE.roots.some(x => x.id === r.id)) return;
          const node = _makeNode({
            id: r.id, name: r.name, relPath: r.name, sourceType: "fsa",
            dirHandle: r.handle, needsPermission: true, isRoot: true
          });
          STATE.roots.push(node);
        });
        renderTree();
      };
    } catch (_) {}
  }

  function _makeNode(opts) {
    const id = opts.id || `vt_${STATE.nextSeq++}_${Date.now().toString(36)}`;
    const node = {
      id,
      name: opts.name || "Folder",
      relPath: opts.relPath || opts.name || "",
      sourceType: opts.sourceType || "fsa", // fsa | fallback
      dirHandle: opts.dirHandle || null,
      needsPermission: !!opts.needsPermission,
      isRoot: !!opts.isRoot,
      expanded: !!opts.expanded,
      loaded: !!opts.loaded,
      subfolders: opts.subfolders || [],
      files: opts.files || [] // [{ name, handle?, fileObj?, size }]
    };
    STATE.nodesById.set(id, node);
    return node;
  }

  async function _loadFsaChildren(node) {
    if (!node || !node.dirHandle) return;
    if (node.needsPermission && typeof node.dirHandle.requestPermission === "function") {
      const perm = await node.dirHandle.requestPermission({ mode: "read" });
      if (perm !== "granted") return;
      node.needsPermission = false;
    }
    const dirs = [], files = [];
    for await (const [name, handle] of node.dirHandle.entries()) {
      if (handle.kind === "directory") {
        if (SKIP_DIRS.has(name.toLowerCase())) continue;
        const child = _makeNode({
          name,
          relPath: `${node.relPath}/${name}`,
          sourceType: "fsa",
          dirHandle: handle,
          isRoot: false
        });
        dirs.push(child);
      } else if (handle.kind === "file") {
        files.push({ name, handle, size: 0 });
      }
    }
    dirs.sort((a, b) => _natCmp(a.name, b.name));
    files.sort((a, b) => _natCmp(a.name, b.name));
    node.subfolders = dirs;
    node.files = files;
    node.loaded = true;
  }

  async function mountRootFolder() {
    if (typeof window.showDirectoryPicker === "function") {
      try {
        const dirHandle = await window.showDirectoryPicker({ mode: "readwrite" }).catch(() => window.showDirectoryPicker({ mode: "read" }));
        const node = _makeNode({
          name: dirHandle.name,
          relPath: dirHandle.name,
          sourceType: "fsa",
          dirHandle,
          isRoot: true,
          expanded: true
        });
        await _loadFsaChildren(node);
        STATE.roots.push(node);
        _saveRootHandle(node.id, node.name, dirHandle);
        renderTree();
        // If mounted folder itself contains VASP files, auto-load it!
        if (node.files.some(f => isVaspFile(f.name))) {
          await openFolderAsProject(node.id);
        }
        return;
      } catch (e) {
        if (e && e.name === "AbortError") return;
      }
    }
    // Fallback to hidden webkitdirectory input
    const inp = document.getElementById("vaspan-tree-fallback-input");
    if (inp) { inp.value = ""; inp.click(); }
  }

  function handleFallbackFolderInput(ev) {
    const fileList = Array.from((ev && ev.target && ev.target.files) || []);
    if (!fileList.length) return;
    const rootName = (fileList[0].webkitRelativePath || "VASP_Workspace").split("/")[0];
    const dirMap = new Map();
    const getDir = (pathParts) => {
      const key = pathParts.join("/");
      if (dirMap.has(key)) return dirMap.get(key);
      const node = _makeNode({
        name: pathParts[pathParts.length - 1],
        relPath: key,
        sourceType: "fallback",
        isRoot: pathParts.length === 1,
        loaded: true,
        expanded: pathParts.length === 1
      });
      dirMap.set(key, node);
      if (pathParts.length > 1) {
        const parent = getDir(pathParts.slice(0, -1));
        parent.subfolders.push(node);
      }
      return node;
    };
    const rootNode = getDir([rootName]);
    fileList.forEach(file => {
      const parts = (file.webkitRelativePath || `${rootName}/${file.name}`).split("/");
      const folderNode = getDir(parts.slice(0, -1));
      folderNode.files.push({ name: file.name, fileObj: file, size: file.size });
    });
    dirMap.forEach(n => {
      n.subfolders.sort((a, b) => _natCmp(a.name, b.name));
      n.files.sort((a, b) => _natCmp(a.name, b.name));
    });
    STATE.roots.push(rootNode);
    renderTree();
    if (rootNode.files.some(f => isVaspFile(f.name))) {
      openFolderAsProject(rootNode.id);
    }
  }

  async function toggleFolderNode(nodeId) {
    const node = STATE.nodesById.get(nodeId);
    if (!node) return;
    if (node.expanded) {
      node.expanded = false;
    } else {
      if (!node.loaded && node.sourceType === "fsa") {
        await _loadFsaChildren(node);
      }
      node.expanded = true;
    }
    renderTree();
  }

  async function readFolderFiles(node) {
    if (!node.loaded && node.sourceType === "fsa") await _loadFsaChildren(node);
    const out = [];
    for (const f of node.files) {
      if (!isVaspFile(f.name)) continue;
      try {
        const fileObj = f.fileObj || (f.handle ? await f.handle.getFile() : null);
        if (!fileObj) continue;
        // Guard extremely huge CHGCAR/WAVECAR > 45 MB from freezing single-tab browser RAM
        if (/^(wavecar|chg)$/i.test(f.name) || fileObj.size > 48 * 1024 * 1024) continue;
        const text = await fileObj.text();
        out.push({ name: f.name, text, size: fileObj.size });
      } catch (_) {}
    }
    return out;
  }

  async function openFolderAsProject(nodeId, targetFileName = null) {
    const node = STATE.nodesById.get(nodeId);
    if (!node) return;
    STATE.activeFolderId = nodeId;
    STATE.activeFileKey = targetFileName ? `${nodeId}::${targetFileName}` : null;
    if (!node.loaded && node.sourceType === "fsa") {
      await _loadFsaChildren(node);
      node.expanded = true;
    }
    renderTree();
    if (global.VASPAN_TERMINAL && typeof global.VASPAN_TERMINAL.onTreeFolderActivated === "function") {
      global.VASPAN_TERMINAL.onTreeFolderActivated(node.id, node.relPath);
    }
    const files = await readFolderFiles(node);
    if (global.VASPAN_APP && typeof global.VASPAN_APP.loadFolderFilesIntoWorkbench === "function") {
      global.VASPAN_APP.loadFolderFilesIntoWorkbench({
        folderId: node.id,
        folderName: node.name,
        relPath: node.relPath,
        dirHandle: node.dirHandle || null,
        files,
        focusFile: targetFileName
      });
    }
  }

  async function saveFilesToActiveFolder(fileMap) {
    const node = STATE.activeFolderId ? STATE.nodesById.get(STATE.activeFolderId) : STATE.roots[0];
    if (!node || !node.dirHandle || typeof node.dirHandle.getFileHandle !== "function") {
      return { ok: false, reason: "No writable local folder mounted. Use 'Mount Folder' (Chrome/Edge) or download the .zip pack." };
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
      await _loadFsaChildren(node);
      renderTree();
      return { ok: true, folder: node.relPath, written };
    } catch (e) {
      return { ok: false, reason: e.message || String(e) };
    }
  }

  function removeRoot(nodeId) {
    STATE.roots = STATE.roots.filter(r => r.id !== nodeId);
    _deleteRootHandle(nodeId);
    renderTree();
  }

  async function refreshActiveRoots() {
    for (const r of STATE.roots) {
      if (r.sourceType === "fsa" && !r.needsPermission) await _loadFsaChildren(r);
    }
    renderTree();
  }

  function collapseAll() {
    STATE.nodesById.forEach(n => { if (!n.isRoot) n.expanded = false; });
    renderTree();
  }

  function toggleVaspOnly() {
    STATE.vaspOnlyFiles = !STATE.vaspOnlyFiles;
    const btn = document.getElementById("vaspan-tree-filter-btn");
    if (btn) btn.classList.toggle("active", STATE.vaspOnlyFiles);
    renderTree();
  }

  function setSearchQuery(q) {
    STATE.searchQuery = String(q || "").trim().toLowerCase();
    renderTree();
  }

  function _renderNodeHtml(node, depth) {
    const q = STATE.searchQuery;
    const pad = 6 + depth * 14;
    const isAct = STATE.activeFolderId === node.id;
    const hasVasp = node.files.some(f => isVaspFile(f.name));
    const chevron = node.expanded ? "▾" : "▸";
    const filesFiltered = node.files.filter(f => {
      if (STATE.vaspOnlyFiles && !isVaspFile(f.name)) return false;
      if (q && !f.name.toLowerCase().includes(q) && !node.name.toLowerCase().includes(q)) return false;
      return true;
    });

    let html = `<div class="castep-tree-row ${isAct ? "active" : ""}" style="padding-left:${pad}px;" data-vt-folder="${_esc(node.id)}">
      <button type="button" class="castep-tree-twisty" onclick="event.stopPropagation(); VASPAN_TREE.toggleFolderNode('${_esc(node.id)}')" title="Expand / collapse">${chevron}</button>
      <span class="castep-tree-icon">${node.expanded ? ICON_FOLDER_OPEN : ICON_FOLDER_CLOSED}</span>
      <span class="castep-tree-name" onclick="VASPAN_TREE.openFolderAsProject('${_esc(node.id)}')" title="${_esc(node.relPath)} — Click to load VASP files">${_esc(node.name)}</span>
      ${node.needsPermission ? `<button type="button" class="castep-tree-reconnect-btn" onclick="event.stopPropagation(); VASPAN_TREE.toggleFolderNode('${_esc(node.id)}')">Reconnect</button>` : ""}
      ${hasVasp ? `<span class="vaspan-tree-vasp-dot" title="Contains VASP files"></span>` : ""}
      ${node.isRoot ? `<button type="button" class="castep-tree-rm-btn" onclick="event.stopPropagation(); VASPAN_TREE.removeRoot('${_esc(node.id)}')" title="Unmount root">×</button>` : ""}
    </div>`;

    if (node.expanded) {
      node.subfolders.forEach(sf => {
        if (q && !sf.name.toLowerCase().includes(q) && !sf.expanded) {
          // Still show subfolders when searching if parent matches
          if (!node.name.toLowerCase().includes(q)) return;
        }
        html += _renderNodeHtml(sf, depth + 1);
      });
      filesFiltered.forEach(f => {
        const fKey = `${node.id}::${f.name}`;
        const fAct = STATE.activeFileKey === fKey;
        html += `<div class="castep-tree-row castep-tree-file-row ${fAct ? "active" : ""}" style="padding-left:${pad + 18}px;" onclick="VASPAN_TREE.openFolderAsProject('${_esc(node.id)}', '${_esc(f.name)}')" title="Click to open ${_esc(f.name)}">
          <span class="castep-tree-icon">${_getFileIcon(f.name)}</span>
          <span class="castep-tree-name">${_esc(f.name)}</span>
        </div>`;
      });
    }
    return html;
  }

  function renderTree() {
    const el = document.getElementById("vaspan-tree-container");
    const cnt = document.getElementById("vaspan-sb-roots-count");
    if (cnt) cnt.textContent = String(STATE.roots.length);
    if (!el) return;
    if (!STATE.roots.length) {
      el.innerHTML = `<div class="castep-tree-empty" style="padding:16px 12px; text-align:center; color:#64748b; font-size:12px;">
        <div style="font-size:26px; margin-bottom:6px;">📂</div>
        <div style="font-weight:700; color:#1e293b; margin-bottom:4px;">No VASP Workspace Mounted</div>
        <div style="line-height:1.45; margin-bottom:10px;">Click <strong>🌳 + Mount Root</strong> above to mount your local VASP projects directory, or switch to <strong>📋 Runs &amp; Demos</strong> to explore built-in VASP calculations immediately.</div>
        <button type="button" class="btn btn-primary btn-sm" onclick="VASPAN_TREE.mountRootFolder()">🌳 Mount Local VASP Folder</button>
      </div>`;
      return;
    }
    el.innerHTML = STATE.roots.map(r => _renderNodeHtml(r, 0)).join("");
  }

  global.VASPAN_TREE = {
    STATE,
    mountRootFolder,
    handleFallbackFolderInput,
    toggleFolderNode,
    openFolderAsProject,
    saveFilesToActiveFolder,
    removeRoot,
    refreshActiveRoots,
    collapseAll,
    toggleVaspOnly,
    setSearchQuery,
    restoreSavedRoots,
    renderTree
  };
})(typeof window !== "undefined" ? window : globalThis);
