// ============================================================================
// SKKU DOES Weekly Report Visual Slide Studio & PowerPoint (.pptx) Exporter (v341)
// Pixel-Faithful 16:9 (13.333" × 7.5") SKKU Department of Energy Science Template
// + Native PowerPoint Editable OMML Math Engine (<a14:m><m:oMath> + <mc:Fallback>)
// + Optional HD 300-DPI Math PNG Mode (Google Slides / Keynote Compatibility)
// + Interactive Scientific Equation Composer (Structures, Greek & DFT Presets)
// + Inline $...$ Math & Bold/Italic Everywhere + Flexible Free Drag/Resize Canvas
// + Undo/Redo History, Speaker Notes (PPTX Notes) & Deck JSON Backup/Restore
// ============================================================================

const WR_STORAGE_PREFIX = "matsci_skku_weekly_report_v2_";
const WR_LIBRARY_PREFIX = "matsci_skku_weekly_reports_lib_v1_";
const WR_SLIDE_W = 13.3333;
const WR_SLIDE_H = 7.5;

const WR_TPL = {
  coverBg: "#FAF9F5",
  limeGreen: "#8DC63F",
  nameYellow: "#FFFF00",
  titleWhite: "#FFFFFF",
  headerGreen: "#196B24",
  goldBar: "#FFC000",
  footerLine: "#4EA72E",
  dividerGray: "#7F7F7F",
  textDark: "#111827",
  textMuted: "#4B5563"
};

const WR_LOGOS = {"emblem": "data:image/png;base64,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", "doesFull": "data:image/png;base64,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", "doesShort": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAGgAAAA4CAYAAAARkr1WAAAGtklEQVR42u1bz2sTWRz/mA0jyox2k+jYtCxWhP6AliJLc9ieZARhQXHxsJCLdf0LemiFRdhry9K/oGgPBi+VgngoOHhqD427RTpgGiitrGnMSBLUmf2Ruewe0smmyXuZN9M3bXd5n1MTOvPe9/v5/n4vJ5za739D4NgiIlQgCBIQBAmCBARBAoIgQZCAIEgQRMfq+hZm5pcxNbuIZy9fh7apZy9fY3O71Pj8cHFl32deeLi40vi7XLUxM7+MctXm8u7N7RJW17f2fTczvxwuQSvrW5i+dx1T966jXLVDUZqrrGah+i9dwMClC9zXcfdfrtqYnV/GzaujSMRkLu+ufLRR+bif7EoA8iN+lFap2lhd30IiJuPG1dFQlNZqceNXLuObK5dDW6NctTH18yLu3h4PXZ5QQ1wiJmPq3nXkt0uNEMcrHNDCz7kuuc0KeWN2z0P/8znIJePu7XHMTt1GIiaHmoduaqO4cXUUue1SaKHUleeH78b35SMeiHfJbfqLBwif7AR9tPcR0roB3oh3yUjE5FCU14yBSxeQiMkY//oy13USXTJWfvm3SMi/LeFcAJ198eDBjz8xLfiljHelKlZ/3cKT51mc2LO+MPCuVK0T9KWM06ck/FlzkN8pob+Pbyhaz/2G8b38Fj8rI79Twh9/OfiqO3bgd58+JeH0KQn66hs8eZ7FuZiM778d8/2eE+I8SDSqAoIgQZCAIEhAECQIEhAECYIEBEECzIg2f8hVdOYHlZMqAKBXHua2Gcsx8aaiw6qZsGpm23o9yggG45qvdxZso+1dQcGyNk0GV189ygh6lWEokgpfox7LMbFgTATauCKpSCXTvpXXrER9Zw6WYzIrKpVMMwm5lJ9GwTa4EHRn+BF1Tcsxoe/MMa2lSCoGExqG4pqnDBFelq+/ncOCMcGsZBdr7zNYyk/7ei5X0fE0fx9r7zPHIgwVbAMLxgSzIViOiWwxg6f5+57PcM1BlmPiaf4+s7KX8tPIFjOB18oWM0dOUsE2sJSfDm7YHpEjyuKOrS9lWfRW/8yBQo8iqehV6vnNqpnU/3UJTnWnfYVkXni1+7hjGGvopWYSc7xr1HeGHwUjiPSgS9Kbik70gIJtIFfRqTmpYBtUhY8l00Rlu8mXtF62mKknX8aC5SD5kiRLK271zxD3kkqmiXnKcuoGSHomErQoUCQVqe40NXGudQhdpJCgSCpu9c9QPcFdbyyZ9mXJYYLkEb3yMNVQFEmF1jd5uH2QW8GRLJ5kXbRSPpVMM3lAqpts/Z28Miy4pXMzPjkfPPXVKqciqdi1NoKFOBb0KnWraVXQZvlF22Y2yy+IVucn5KSSaSLRu9YG177MC2el80TDXHuf6ZgTtb5J5jzIpYpTJBXJMyPtVm0ZTDF7IHHN93qkUJcr64frQRQlZ4sZLBgT0N+S+yI/RUqU12Z7lBEAmY4VHy0EudXaYWGz/AKfffZrNI8YS6aJhYvlmMhV6pWbW5H2KCNQTqq+vDwatjIsx2xYDK+RSyeDaF6vU+XlN1/Ruv6huIbi542O72smq7kEZ2kNImHG4zD7Etp6Xkk6jDCn9U368gq3yV4wJjwb7dCn2c0KI4UVnk3jUcFtEbSLwYjqRFL0MCudMxzJoHkKiyeHZRSDcQ2Dca3RVHuFvubihtZoR8NWmFffwJo32p47QD7jOUno1FSjO13vBy0Du9YGtQe0HBOvdh+jlzAe4xbiaApjUXyQvEGrwo5byFQkFYNxDdrFSdwZfkSdhBRsgzjn5OZBJIW1Wikt/JAaWi8UP28EOlAD50m2VTMbsls1E9rFSU/PGoprxLO3T86HNgPjRhBLk+iOOVrjcsEyfIW5XEUnxvZ66X04sByzbabIun+aHqyaCbQYaoSbJRE8iDQhIH1nOWbH4SrJ44664SXN1NwxT9ApOClHR8KwJDfckMKWO7cjeYWXcO5aJOEGGY6PeYM03sqVdc/KjSYnKQVEgzAN1AeTncpI2nxNkVQMJK4Rn8sWM8iV9fp9g6aRSKezoObKzE++DDL5Piud32cEtGmGvjNHnBR0koNmYFwujbAeurVakddxtyKpTMfntAMygO+lEbca8yNHY8zlIQdNhkgYzRrLjGkorlFLTtbjdS9yDgNDlFDe2ud5GTTtHVGuzZmPBrDRzO3Fbb+3gYLMwMKcxXmF4KDRJnrgSkYZhnJS9XVpo3WMPxTXmEcjB72DF+bkYCiuMd2N83Mv7tj9RtVyTHxyPjQmE58dE2ck1fc5ylHL4DaezY1sEDnEj4ghLs8LCIL+v/gH4ciUbPeewwEAAAAASUVORK5CYII="};

const WR_STUDIO = {
  viewMode: "home", // "home" (Saved Reports Library) | "editor" (16:9 Slide Studio)
  library: [],
  activeReportId: null,
  loadedOwnerKey: null,
  librarySearch: "",
  librarySort: "updated_desc",
  libraryLayout: (() => { try { return localStorage.getItem("wr_lib_layout_pref") === "list" ? "list" : "grid"; } catch (_) { return "grid"; } })(),
  metaModalState: null,
  deck: null,
  activeSlideIndex: 0, // 0 = Cover Slide (Slide 1), 1..N = Content Slides
  selectedBlockId: null,
  presentIndex: 0,
  pasteBound: false,
  keysBound: false,
  saveTimer: 0,
  undoStack: [],
  redoStack: [],
  dragState: null,
  eqModalState: null,
  editorMode: (() => { try { return localStorage.getItem("wr_editor_mode_pref") === "code" ? "code" : "visual"; } catch (_) { return "visual"; } })(),
  snapEnabled: (() => { try { return localStorage.getItem("wr_snap_enabled") !== "0"; } catch (_) { return true; } })(),
  aspectLock: (() => { try { return localStorage.getItem("wr_aspect_lock") !== "0"; } catch (_) { return true; } })(),
  savedVisRange: null,
  activeTableCellId: null,
  _cleanDeckId: null,
  _cleanFingerprint: "",
  _hasUserEdits: false
};
window.WR_STUDIO = WR_STUDIO;

function _wrDeckContentFingerprint(deck) {
  if (!deck) return "";
  try {
    const normSlides = (Array.isArray(deck.slides) ? deck.slides : []).map(sl => ({
      id: sl?.id || "",
      title: String(sl?.title ?? ""),
      layout: sl?.layout || "auto",
      notes: String(sl?.notes ?? ""),
      blocks: (Array.isArray(sl?.blocks) ? sl.blocks : []).map(b => {
        if (!b || typeof b !== "object") return null;
        const copy = {};
        for (const k of Object.keys(b).sort()) {
          if (k === "_omittedLargeImg" || k === "_imgVer" || k === "_hasOrigIdb" || k === "_origSrc") continue;
          if (k === "src" && typeof b.src === "string" && b.src.length > 256) {
            // Normalize image src by imgKey so background IndexedDB hydration (compact preview -> lossless PNG)
            // does NOT falsely look like a user edit, while replacing/cropping an image (new imgKey/wPx/hPx) DOES!
            copy.src = b.imgKey ? `idb:${b.imgKey}` : `len:${b.src.length}:${b.src.slice(0, 48)}:${b.src.slice(-24)}`;
          } else {
            copy[k] = b[k];
          }
        }
        return copy;
      })
    }));
    return JSON.stringify({
      name: String(deck.name ?? ""),
      coverTitle: String(deck.coverTitle ?? ""),
      presenter: String(deck.presenter ?? ""),
      reportDate: String(deck.reportDate ?? ""),
      autoDate: Boolean(deck.autoDate),
      coverTopics: Array.isArray(deck.coverTopics) ? deck.coverTopics.map(t => String(t ?? "")) : [],
      eqExportMode: deck.eqExportMode || "omml",
      slides: normSlides
    });
  } catch (_) {
    return "";
  }
}

function _wrMarkDeckClean(deck) {
  WR_STUDIO._cleanDeckId = deck?.id || null;
  WR_STUDIO._cleanFingerprint = deck ? _wrDeckContentFingerprint(deck) : "";
  WR_STUDIO._hasUserEdits = false;
}

function _wrHasDeckChanged(deck) {
  if (!deck) return false;
  if (!WR_STUDIO._cleanDeckId || WR_STUDIO._cleanDeckId !== deck.id) return Boolean(WR_STUDIO._hasUserEdits);
  return _wrDeckContentFingerprint(deck) !== WR_STUDIO._cleanFingerprint;
}

// ============================================================================
// PERSISTENT INDEXEDDB IMAGE VAULT + NON-DESTRUCTIVE SMART SYNC ENGINE (v396)
//   - Stores FULL lossless 2200px PNGs + uncropped originals in IndexedDB
//   - Compresses crisp WebP/JPEG sync copies for localStorage & cloud data.json
//   - NEVER wipes image src to "" on save/sync or overwrites intact images on merge
// ============================================================================
const WR_IMG_IDB_NAME = "matsci_wr_img_vault_v1";
const WR_IMG_IDB_STORE = "images";
const WR_IMG_MEM_CACHE = new Map();   // imgKey -> { src, wPx, hPx, origSrc?, origWPx?, origHPx?, syncSrc? }
const WR_IMG_SYNC_CACHE = new Map();  // `${imgKey}|${maxDim}|${q}` -> compact dataUrl
let _wrWebpSupportCache = null;

function _wrSupportsWebp() {
  if (_wrWebpSupportCache !== null) return _wrWebpSupportCache;
  try {
    const c = document.createElement("canvas");
    c.width = 2; c.height = 2;
    _wrWebpSupportCache = c.toDataURL("image/webp", 0.8).startsWith("data:image/webp");
  } catch (_) {
    _wrWebpSupportCache = false;
  }
  return _wrWebpSupportCache;
}

function _wrCanvasToSyncDataUrl(srcCanvas, maxDim = 1280, quality = 0.84) {
  try {
    const sw = srcCanvas.width || 800;
    const sh = srcCanvas.height || 600;
    const scale = Math.min(1, maxDim / Math.max(sw, sh));
    const tw = Math.max(1, Math.round(sw * scale));
    const th = Math.max(1, Math.round(sh * scale));
    const c = document.createElement("canvas");
    c.width = tw; c.height = th;
    const ctx = c.getContext("2d");
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, tw, th);
    ctx.drawImage(srcCanvas, 0, 0, tw, th);
    const mime = _wrSupportsWebp() ? "image/webp" : "image/jpeg";
    let out = c.toDataURL(mime, quality);
    if (!out || !out.startsWith("data:image/")) out = c.toDataURL("image/jpeg", quality);
    return out;
  } catch (_) {
    return "";
  }
}

function _wrCompressImageDataUrlAsync(dataUrl, maxDim = 1280, quality = 0.84, cacheKey = "") {
  const str = String(dataUrl || "");
  if (!str.startsWith("data:image/")) return Promise.resolve(str);
  const ck = cacheKey ? `${cacheKey}|${maxDim}|${Math.round(quality * 100)}` : "";
  if (ck && WR_IMG_SYNC_CACHE.has(ck)) return Promise.resolve(WR_IMG_SYNC_CACHE.get(ck));
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const sw = img.naturalWidth || img.width || 800;
        const sh = img.naturalHeight || img.height || 600;
        const scale = Math.min(1, maxDim / Math.max(sw, sh));
        const tw = Math.max(1, Math.round(sw * scale));
        const th = Math.max(1, Math.round(sh * scale));
        const c = document.createElement("canvas");
        c.width = tw; c.height = th;
        const ctx = c.getContext("2d");
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = "high";
        ctx.fillStyle = "#FFFFFF";
        ctx.fillRect(0, 0, tw, th);
        ctx.drawImage(img, 0, 0, tw, th);
        const mime = _wrSupportsWebp() ? "image/webp" : "image/jpeg";
        let out = c.toDataURL(mime, quality);
        if (!out || !out.startsWith("data:image/")) out = c.toDataURL("image/jpeg", quality);
        const best = (out && out.length < str.length) ? out : str;
        if (ck) WR_IMG_SYNC_CACHE.set(ck, best);
        resolve(best);
      } catch (_) {
        resolve(str);
      }
    };
    img.onerror = () => resolve(str);
    img.src = str;
  });
}

function _wrOpenImgIdb() {
  return new Promise((resolve) => {
    if (typeof indexedDB === "undefined") { resolve(null); return; }
    try {
      const req = indexedDB.open(WR_IMG_IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(WR_IMG_IDB_STORE)) {
          db.createObjectStore(WR_IMG_IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch (_) {
      resolve(null);
    }
  });
}

async function wrImgIdbPut(key, obj) {
  if (!key || !obj || !obj.src) return;
  const rec = { ...obj, updatedAt: Date.now() };
  WR_IMG_MEM_CACHE.set(key, rec);
  if (rec.syncSrc) {
    WR_IMG_SYNC_CACHE.set(`${key}|1280|84`, rec.syncSrc);
  }
  const db = await _wrOpenImgIdb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(WR_IMG_IDB_STORE, "readwrite");
      tx.objectStore(WR_IMG_IDB_STORE).put(rec, key);
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onerror = () => { db.close(); resolve(); };
    } catch (_) {
      try { db.close(); } catch (__) {}
      resolve();
    }
  });
}

async function wrImgIdbGet(key) {
  if (!key) return null;
  if (WR_IMG_MEM_CACHE.has(key)) return WR_IMG_MEM_CACHE.get(key);
  const db = await _wrOpenImgIdb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(WR_IMG_IDB_STORE, "readonly");
      const req = tx.objectStore(WR_IMG_IDB_STORE).get(key);
      req.onsuccess = () => {
        const val = req.result || null;
        if (val) {
          WR_IMG_MEM_CACHE.set(key, val);
          if (val.syncSrc) WR_IMG_SYNC_CACHE.set(`${key}|1280|84`, val.syncSrc);
        }
        db.close();
        resolve(val);
      };
      req.onerror = () => { db.close(); resolve(null); };
    } catch (_) {
      try { db.close(); } catch (__) {}
      resolve(null);
    }
  });
}

function _wrBlockImgKey(blk) {
  if (!blk) return "";
  if (!blk.imgKey) blk.imgKey = `wrimg_${blk.id || _wrUid("i")}`;
  return blk.imgKey;
}

function wrVaultBlockImage(blk, extra = {}) {
  if (!blk || blk.type !== "image" || !blk.src) return Promise.resolve();
  const key = _wrBlockImgKey(blk);
  const existing = WR_IMG_MEM_CACHE.get(key) || {};
  const payload = {
    src: blk.src,
    wPx: blk.wPx || extra.wPx || existing.wPx || 0,
    hPx: blk.hPx || extra.hPx || existing.hPx || 0,
    syncSrc: extra.syncSrc || existing.syncSrc || "",
    origSrc: extra.origSrc !== undefined ? extra.origSrc : (blk._origSrc || existing.origSrc || ""),
    origWPx: extra.origWPx || blk._origWPx || existing.origWPx || 0,
    origHPx: extra.origHPx || blk._origHPx || existing.origHPx || 0
  };
  if (payload.origSrc) blk._hasOrigIdb = true;
  delete blk._origSrc;
  delete blk._omittedLargeImg;
  if (payload.syncSrc) {
    WR_IMG_SYNC_CACHE.set(`${key}|1280|84`, payload.syncSrc);
  }
  return wrImgIdbPut(key, payload);
}

function _wrVaultAllDeckImages(decks) {
  const list = Array.isArray(decks) ? decks : [decks];
  const tasks = [];
  list.forEach(d => {
    (d?.slides || []).forEach(sl => {
      (sl?.blocks || []).forEach(b => {
        if (b && b.type === "image" && b.src) {
          const key = _wrBlockImgKey(b);
          const cached = WR_IMG_MEM_CACHE.get(key);
          if (!cached || (b.src.length > String(cached.src || "").length) || b._origSrc) {
            tasks.push(wrVaultBlockImage(b));
          }
        }
      });
    });
  });
  return tasks.length ? Promise.all(tasks) : Promise.resolve();
}

async function wrHydrateDeckImagesFromIdb(deck, opts = {}) {
  if (!deck || !Array.isArray(deck.slides)) return false;
  const reRender = opts.reRender !== false;
  let changed = false;
  for (const sl of deck.slides) {
    for (const b of (sl.blocks || [])) {
      if (!b || b.type !== "image") continue;
      const key = _wrBlockImgKey(b);
      const rec = await wrImgIdbGet(key);
      if (rec && rec.src) {
        const curSrc = String(b.src || "");
        // Restore missing image OR upgrade compact cloud preview back to full lossless IndexedDB original
        if (!curSrc || b._omittedLargeImg || (rec.src.length > curSrc.length && (!b._imgVer || b._imgVer === rec.updatedAt || curSrc.startsWith("data:image/webp") || curSrc.startsWith("data:image/jpeg")))) {
          b.src = rec.src;
          if (rec.wPx) b.wPx = rec.wPx;
          if (rec.hPx) b.hPx = rec.hPx;
          if (rec.origSrc) b._hasOrigIdb = true;
          delete b._omittedLargeImg;
          changed = true;
        }
      } else if (b.src) {
        // Backfill valid cloud/local image into IndexedDB vault silently so it's permanently protected
        wrVaultBlockImage(b);
      }
    }
  }
  if (changed && reRender && WR_STUDIO.deck && WR_STUDIO.deck.id === deck.id) {
    if (WR_STUDIO.viewMode === "editor") wrStudioRender();
    else wrRenderLibraryHome();
  }
  return changed;
}
window.wrHydrateDeckImagesFromIdb = wrHydrateDeckImagesFromIdb;

function _wrMergeDeckPreservingImages(winner, fallback) {
  if (!winner || !fallback) return winner || fallback;
  // Build lookup of intact images in fallback by imgKey, block id, and slideIndex:imgOrder
  const byKey = new Map();
  const byBlkId = new Map();
  const byPos = new Map();
  (fallback.slides || []).forEach((sl, sIdx) => {
    let imgOrd = 0;
    (sl.blocks || []).forEach(b => {
      if (b && b.type === "image") {
        if (b.src && String(b.src).startsWith("data:image/")) {
          if (b.imgKey) byKey.set(b.imgKey, b);
          if (b.id) byBlkId.set(b.id, b);
          byPos.set(`${sIdx}:${imgOrd}`, b);
        }
        imgOrd++;
      }
    });
  });
  if (byBlkId.size === 0 && byKey.size === 0) return winner;

  (winner.slides || []).forEach((sl, sIdx) => {
    let imgOrd = 0;
    (sl.blocks || []).forEach(b => {
      if (b && b.type === "image") {
        const donor = (b.imgKey && byKey.get(b.imgKey)) || byBlkId.get(b.id) || byPos.get(`${sIdx}:${imgOrd}`);
        if (donor && donor.src) {
          const curSrc = String(b.src || "");
          // Never let an empty/pruned copy wipe out an intact image, and prefer full-res over compressed copy!
          if (!curSrc || b._omittedLargeImg || donor.src.length > curSrc.length) {
            b.src = donor.src;
            if (!b.wPx && donor.wPx) b.wPx = donor.wPx;
            if (!b.hPx && donor.hPx) b.hPx = donor.hPx;
            if (!b.imgKey && donor.imgKey) b.imgKey = donor.imgKey;
            delete b._omittedLargeImg;
          }
        }
        imgOrd++;
      }
    });
  });
  return winner;
}

// ----------------------------------------------------------------------------
// Helpers: Date (GMT+9), Escaping, XML Escaping, Undo/Redo History
// ----------------------------------------------------------------------------

function _wrEsc(s) {
  if (typeof escapeHtml === "function") return escapeHtml(s ?? "");
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function _wrXmlEsc(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function _wrTodayDotDate() {
  try {
    const now = new Date();
    const kst = new Date(now.getTime() + (now.getTimezoneOffset() + 540) * 60000);
    const y = kst.getFullYear();
    const m = String(kst.getMonth() + 1).padStart(2, "0");
    const d = String(kst.getDate()).padStart(2, "0");
    return `${y}.${m}.${d}`;
  } catch (_) {
    return new Date().toISOString().slice(0, 10).replace(/-/g, ".");
  }
}

function _wrNormalizeDateDot(raw) {
  const s = String(raw || "").trim();
  if (!s) return _wrTodayDotDate();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s.replace(/-/g, ".");
  if (/^\d{4}\.\d{2}\.\d{2}$/.test(s)) return s;
  return s;
}

function _wrDotToIsoDate(dot) {
  const s = String(dot || "").trim();
  if (/^\d{4}\.\d{2}\.\d{2}$/.test(s)) return s.replace(/\./g, "-");
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  return _wrTodayDotDate().replace(/\./g, "-");
}

function _wrUid(prefix = "blk") {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

function _wrPushUndoSnapshot() {
  if (!WR_STUDIO.deck) return;
  try {
    const snap = JSON.stringify({
      deck: WR_STUDIO.deck,
      activeSlideIndex: WR_STUDIO.activeSlideIndex,
      selectedBlockId: WR_STUDIO.selectedBlockId
    });
    const last = WR_STUDIO.undoStack[WR_STUDIO.undoStack.length - 1];
    if (last === snap) return;
    WR_STUDIO.undoStack.push(snap);
    if (WR_STUDIO.undoStack.length > 30) WR_STUDIO.undoStack.shift();
    WR_STUDIO.redoStack = [];
    _wrUpdateUndoButtons();
  } catch (_) {}
}

function _wrUpdateUndoButtons() {
  const uBtn = document.getElementById("wr-undo-btn");
  const rBtn = document.getElementById("wr-redo-btn");
  if (uBtn) uBtn.disabled = WR_STUDIO.undoStack.length === 0;
  if (rBtn) rBtn.disabled = WR_STUDIO.redoStack.length === 0;
}

function wrUndo() {
  if (!WR_STUDIO.undoStack.length) return;
  try {
    WR_STUDIO.redoStack.push(JSON.stringify({
      deck: WR_STUDIO.deck,
      activeSlideIndex: WR_STUDIO.activeSlideIndex,
      selectedBlockId: WR_STUDIO.selectedBlockId
    }));
    const prev = JSON.parse(WR_STUDIO.undoStack.pop());
    WR_STUDIO.deck = _wrSanitizeDeck(prev.deck);
    WR_STUDIO.activeSlideIndex = Math.min(prev.activeSlideIndex || 0, WR_STUDIO.deck.slides.length);
    WR_STUDIO.selectedBlockId = prev.selectedBlockId || null;
    wrStudioRender();
    _wrScheduleAutoSave();
    _wrUpdateUndoButtons();
    if (typeof showToast === "function") showToast("↶ Undid last change", "info");
  } catch (_) {}
}
window.wrUndo = wrUndo;

function wrRedo() {
  if (!WR_STUDIO.redoStack.length) return;
  try {
    WR_STUDIO.undoStack.push(JSON.stringify({
      deck: WR_STUDIO.deck,
      activeSlideIndex: WR_STUDIO.activeSlideIndex,
      selectedBlockId: WR_STUDIO.selectedBlockId
    }));
    const next = JSON.parse(WR_STUDIO.redoStack.pop());
    WR_STUDIO.deck = _wrSanitizeDeck(next.deck);
    WR_STUDIO.activeSlideIndex = Math.min(next.activeSlideIndex || 0, WR_STUDIO.deck.slides.length);
    WR_STUDIO.selectedBlockId = next.selectedBlockId || null;
    wrStudioRender();
    _wrScheduleAutoSave();
    _wrUpdateUndoButtons();
    if (typeof showToast === "function") showToast("↷ Redid change", "info");
  } catch (_) {}
}
window.wrRedo = wrRedo;

// ============================================================================
// SCIENTIFIC LATEX MATH ENGINE:
//   1. Pure-JS LaTeX -> AST Parser (wrParseLatexToAst)
//   2. AST -> Valid Native PowerPoint OMML (<m:oMath>) + <mc:Fallback> Unicode
//   3. AST -> 4x High-DPI Transparent PNG Canvas Renderer (Google Slides/Keynote)
//   4. Inline $...$ + Bold/Italic + Chemical Formula Segmenter
// ============================================================================

const WR_LATEX_SYMBOLS = {
  // Lowercase Greek
  alpha: "α", beta: "β", gamma: "γ", delta: "δ", epsilon: "ϵ", varepsilon: "ε",
  zeta: "ζ", eta: "η", theta: "θ", vartheta: "ϑ", iota: "ι", kappa: "κ", varkappa: "ϰ",
  lambda: "λ", mu: "μ", nu: "ν", xi: "ξ", pi: "π", varpi: "ϖ", rho: "ρ", varrho: "ϱ",
  sigma: "σ", varsigma: "ς", tau: "τ", upsilon: "υ", phi: "ϕ", varphi: "φ",
  chi: "χ", psi: "ψ", omega: "ω",
  // Uppercase Greek
  Gamma: "Γ", Delta: "Δ", Theta: "Θ", Lambda: "Λ", Xi: "Ξ", Pi: "Π",
  Sigma: "Σ", Upsilon: "Υ", Phi: "Φ", Psi: "Ψ", Omega: "Ω",
  // Operators & Relations (upright)
  pm: "±", mp: "∓", times: "×", div: "÷", cdot: "·", ast: "∗", star: "⋆",
  circ: "∘", bullet: "•", oplus: "⊕", otimes: "⊗", odot: "⊙",
  leq: "≤", le: "≤", geq: "≥", ge: "≥", neq: "≠", ne: "≠",
  approx: "≈", equiv: "≡", sim: "∼", simeq: "≃", cong: "≅", propto: "∝",
  ll: "≪", gg: "≫", in: "∈", notin: "∉", ni: "∋", subset: "⊂", subseteq: "⊆",
  supset: "⊃", supseteq: "⊇", cup: "∪", cap: "∩", setminus: "∖",
  forall: "∀", exists: "∃", neg: "¬", land: "∧", lor: "∨",
  perp: "⊥", parallel: "∥", angle: "∠", triangle: "△", nabla: "∇", partial: "∂",
  infty: "∞", hbar: "ℏ", ell: "ℓ", Re: "ℜ", Im: "ℑ", aleph: "ℵ", wp: "℘",
  dagger: "†", ddagger: "‡", prime: "′", degree: "°", AA: "Å", angstrom: "Å",
  dots: "…", ldots: "…", cdots: "⋯", vdots: "⋮", ddots: "⋱",
  // Arrows
  to: "→", rightarrow: "→", leftarrow: "←", leftrightarrow: "↔",
  Rightarrow: "⇒", Leftarrow: "⇐", Leftrightarrow: "⇔", implies: "⇒", iff: "⇔",
  uparrow: "↑", downarrow: "↓", updownarrow: "↕", Uparrow: "⇑", Downarrow: "⇓",
  mapsto: "↦", longrightarrow: "⟶", longleftarrow: "⟵", rightleftharpoons: "⇌",
  nearrow: "↗", searrow: "↘", swarrow: "↙", nwarrow: "↖",
  // Delimiters & MathLive semantic macros
  langle: "⟨", rangle: "⟩", lfloor: "⌊", rfloor: "⌋", lceil: "⌈", rceil: "⌉",
  vert: "|", Vert: "‖", backslash: "\\",
  exponentialE: "e", imaginaryI: "i", differentialD: "d"
};

const WR_UPRIGHT_FUNCS = new Set([
  "sin", "cos", "tan", "cot", "sec", "csc", "arcsin", "arccos", "arctan",
  "sinh", "cosh", "tanh", "coth", "ln", "log", "exp", "det", "dim", "ker",
  "arg", "deg", "gcd", "max", "min", "sup", "inf", "lim", "limsup", "liminf",
  "Tr", "tr", "diag", "sgn", "mod", "Pr", "hom", "Im", "Re"
]);

const WR_NARY_MAP = {
  sum: "∑", prod: "∏", coprod: "∐", int: "∫", iint: "∬", iiint: "∭",
  oint: "∮", bigcup: "⋃", bigcap: "⋂", bigoplus: "⨁", bigotimes: "⨂"
};

const WR_ACCENT_MAP = {
  hat: "\u0302", widehat: "\u0302",
  vec: "\u20D7", overrightarrow: "\u20D7",
  bar: "\u0304", tilde: "\u0303", widetilde: "\u0303",
  dot: "\u0307", ddot: "\u0308", check: "\u030C", breve: "\u0306", acute: "\u0301"
};

const WR_BLACKBOARD = {
  A: "𝔸", B: "𝔹", C: "ℂ", D: "𝔻", E: "𝔼", F: "𝔽", G: "𝔾", H: "ℍ", I: "𝕀",
  J: "𝕁", K: "𝕂", L: "𝕃", M: "𝕄", N: "ℕ", O: "𝕆", P: "ℙ", Q: "ℚ", R: "ℝ",
  S: "𝕊", T: "𝕋", U: "𝕌", V: "𝕍", W: "𝕎", X: "𝕏", Y: "𝕐", Z: "ℤ"
};

const WR_CALLIGRAPHIC = {
  A: "𝒜", B: "ℬ", C: "𝒞", D: "𝒟", E: "ℰ", F: "ℱ", G: "𝒢", H: "ℋ", I: "ℐ",
  J: "𝒥", K: "𝒦", L: "ℒ", M: "ℳ", N: "𝒩", O: "𝒪", P: "𝒫", Q: "𝒬", R: "ℛ",
  S: "𝒮", T: "𝒯", U: "𝒰", V: "𝒱", W: "𝒲", X: "𝒳", Y: "𝒴", Z: "𝒵"
};

const WR_ENV_DELIMS = {
  pmatrix: ["(", ")"],
  bmatrix: ["[", "]"],
  Bmatrix: ["{", "}"],
  vmatrix: ["|", "|"],
  Vmatrix: ["‖", "‖"],
  matrix: ["", ""],
  smallmatrix: ["(", ")"],
  cases: ["{", ""]
};

// Expand simple chemistry \ce{MoSi2N2P2} or \ce{Fe^{3+}} into standard math AST sequence
function _wrExpandChemToLatex(chemStr) {
  let s = String(chemStr || "").trim();
  s = s.replace(/\s*<->\s*/g, " \\rightleftharpoons ")
       .replace(/\s*->\s*/g, " \\rightarrow ")
       .replace(/\s*<-\s*/g, " \\leftarrow ");
  // Convert stoichiometric digits right after element symbols (e.g. MoSi2N2P2 -> \mathrm{MoSi}_{2}\mathrm{N}_{2}\mathrm{P}_{2})
  return s.replace(/([A-Za-z)\]])(\d+)/g, "\\mathrm{$1}_{$2}")
          .replace(/(^|\s)([A-Za-z]+)(?=\s|$|[+\-^_\\])/g, "$1\\mathrm{$2}");
}

// Tokenizer for LaTeX math
function _wrTokenizeLatex(src) {
  const tokens = [];
  let i = 0;
  const s = String(src || "");
  while (i < s.length) {
    const ch = s[i];
    if (ch === "%") {
      while (i < s.length && s[i] !== "\n") i++;
      continue;
    }
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (ch === "\\") {
      if (i + 1 < s.length) {
        const nxt = s[i + 1];
        if (nxt === "\\") {
          tokens.push({ t: "nl", v: "\\\\" });
          i += 2;
          continue;
        }
        if (/[A-Za-z]/.test(nxt)) {
          let j = i + 1;
          while (j < s.length && /[A-Za-z]/.test(s[j])) j++;
          const cmdName = s.slice(i + 1, j);
          if (cmdName === "text" || cmdName === "textrm" || cmdName === "textup" || cmdName === "mbox") {
            let k = j;
            while (k < s.length && /\s/.test(s[k])) k++;
            if (s[k] === "{") {
              k++;
              let depth = 1, raw = "";
              while (k < s.length && depth > 0) {
                const c = s[k++];
                if (c === "\\" && k < s.length) {
                  const nx = s[k++];
                  if (nx === "A" && s[k] === "A") { raw += "Å"; k++; }
                  else raw += nx;
                } else if (c === "{") { depth++; raw += "{"; }
                else if (c === "}") { depth--; if (depth > 0) raw += "}"; }
                else raw += c;
              }
              tokens.push({ t: "rawtext", v: raw });
              i = k;
              continue;
            }
          }
          tokens.push({ t: "cmd", v: cmdName });
          i = j;
          continue;
        }
        // Single-char escaped command: \, \; \: \! \  \{ \} \| \% \_
        tokens.push({ t: "esc", v: nxt });
        i += 2;
        continue;
      }
      i++;
      continue;
    }
    if ("{}[]()^_&'".includes(ch)) {
      tokens.push({ t: ch, v: ch });
      i++;
      continue;
    }
    if (/[0-9]/.test(ch)) {
      let j = i;
      while (j < s.length && /[0-9.]/.test(s[j])) j++;
      tokens.push({ t: "num", v: s.slice(i, j) });
      i = j;
      continue;
    }
    if (/[A-Za-z]/.test(ch)) {
      tokens.push({ t: "id", v: ch });
      i++;
      continue;
    }
    tokens.push({ t: "op", v: ch });
    i++;
  }
  return tokens;
}

function wrParseLatexToAst(tex) {
  const tokens = _wrTokenizeLatex(tex);
  let pos = 0;
  const peek = (off = 0) => tokens[pos + off] || null;
  const next = () => tokens[pos++] || null;

  function readBracedRawText() {
    // Used for \text{...}, \mathrm{...}, \begin{env}, \color{...}
    if (!peek() || peek().t !== "{") {
      const tk = next();
      return tk ? tk.v : "";
    }
    next(); // consume '{'
    let depth = 1;
    let out = "";
    while (pos < tokens.length && depth > 0) {
      const tk = next();
      if (tk.t === "{") { depth++; out += "{"; }
      else if (tk.t === "}") { depth--; if (depth > 0) out += "}"; }
      else if (tk.t === "cmd") {
        out += WR_LATEX_SYMBOLS[tk.v] || (tk.v === "quad" ? "  " : tk.v);
      } else if (tk.t === "esc") {
        out += tk.v === " " || tk.v === "," || tk.v === ";" ? " " : tk.v;
      } else {
        out += tk.v;
      }
    }
    return out;
  }

  function parseGroup(stopAt = null) {
    const items = [];
    while (pos < tokens.length) {
      const tk = peek();
      if (!tk) break;
      if (stopAt && stopAt(tk)) break;
      if (tk.t === "}") break;
      const node = parseAtomWithScripts();
      if (node) items.push(node);
    }
    return { type: "seq", items };
  }

  function parseRequiredArg() {
    const tk = peek();
    if (!tk) return { type: "seq", items: [] };
    if (tk.t === "{") {
      next();
      const g = parseGroup();
      if (peek() && peek().t === "}") next();
      return g;
    }
    const atom = parsePrimary();
    return { type: "seq", items: atom ? [atom] : [] };
  }

  function parseOptionalBracketArg() {
    if (!peek() || peek().t !== "[") return null;
    next();
    const g = parseGroup(t => t.t === "]");
    if (peek() && peek().t === "]") next();
    return g;
  }

  function readDelimChar() {
    const tk = next();
    if (!tk) return "";
    if (tk.t === "op" && tk.v === ".") return "";
    if (tk.t === "esc") {
      if (tk.v === "{") return "{";
      if (tk.v === "}") return "}";
      if (tk.v === "|") return "‖";
      return tk.v;
    }
    if (tk.t === "cmd") return WR_LATEX_SYMBOLS[tk.v] || tk.v;
    return tk.v;
  }

  function parsePrimary() {
    const tk = peek();
    if (!tk) return null;

    if (tk.t === "{") {
      next();
      const g = parseGroup();
      if (peek() && peek().t === "}") next();
      return g;
    }
    if (tk.t === "rawtext") {
      next();
      return { type: "run", text: tk.v, style: "p" };
    }
    if (tk.t === "num") {
      next();
      return { type: "run", text: tk.v, style: "p" };
    }
    if (tk.t === "id") {
      next();
      return { type: "run", text: tk.v, style: "i" };
    }
    if (tk.t === "'") {
      let primes = "";
      while (peek() && peek().t === "'") { next(); primes += "′"; }
      return { type: "run", text: primes, style: "p" };
    }
    if (tk.t === "(" || tk.t === ")" || tk.t === "[" || tk.t === "]" || tk.t === "op") {
      next();
      const v = tk.v === "-" ? "−" : tk.v;
      return { type: "run", text: v, style: "p" };
    }
    if (tk.t === "nl") {
      next();
      return { type: "nl" };
    }
    if (tk.t === "&") {
      next();
      return { type: "amp" };
    }
    if (tk.t === "esc") {
      next();
      if (tk.v === "!") return null;
      if (tk.v === "," || tk.v === ";" || tk.v === ":" || tk.v === " ") {
        return { type: "run", text: " ", style: "p" };
      }
      if (tk.v === "|") return { type: "run", text: "‖", style: "p" };
      return { type: "run", text: tk.v, style: "p" };
    }
    if (tk.t === "cmd") {
      next();
      const cmd = tk.v;

      // Spacing / sizing no-ops
      if (cmd === "quad") return { type: "run", text: "   ", style: "p" };
      if (cmd === "qquad") return { type: "run", text: "     ", style: "p" };
      if (cmd === "placeholder") {
        if (peek() && peek().t === "{") readBracedRawText();
        return null;
      }
      if (cmd === "limits" || cmd === "nolimits" || cmd === "displaystyle" || cmd === "textstyle" || cmd === "scriptstyle" || cmd === "big" || cmd === "Big" || cmd === "bigg" || cmd === "Bigg" || cmd === "bigl" || cmd === "bigr" || cmd === "Bigl" || cmd === "Bigr") {
        return null;
      }

      // Fractions & Binomial
      if (cmd === "frac" || cmd === "dfrac" || cmd === "tfrac" || cmd === "cfrac") {
        const num = parseRequiredArg();
        const den = parseRequiredArg();
        return { type: "frac", num, den };
      }
      if (cmd === "binom") {
        const num = parseRequiredArg();
        const den = parseRequiredArg();
        return { type: "delim", beg: "(", end: ")", body: { type: "seq", items: [{ type: "frac", num, den, noBar: true }] } };
      }

      // Radicals
      if (cmd === "sqrt") {
        const deg = parseOptionalBracketArg();
        const body = parseRequiredArg();
        return { type: "rad", deg, body };
      }

      // Paired delimiters \left ... \right (and MathLive \mleft ... \mright)
      if (cmd === "left" || cmd === "mleft") {
        const beg = readDelimChar();
        const body = parseGroup(t => t.t === "cmd" && (t.v === "right" || t.v === "mright"));
        let end = "";
        if (peek() && peek().t === "cmd" && (peek().v === "right" || peek().v === "mright")) {
          next();
          end = readDelimChar();
        }
        return { type: "delim", beg, end, body };
      }
      if (cmd === "right" || cmd === "mright") {
        // Unmatched \right guard
        readDelimChar();
        return null;
      }

      // Accents & Bars
      if (WR_ACCENT_MAP[cmd]) {
        const body = parseRequiredArg();
        return { type: "acc", chr: WR_ACCENT_MAP[cmd], body };
      }
      if (cmd === "overline") {
        return { type: "bar", pos: "top", body: parseRequiredArg() };
      }
      if (cmd === "underline") {
        return { type: "bar", pos: "bot", body: parseRequiredArg() };
      }

      // Overset / Underset / Chemical reaction arrows
      if (cmd === "overset") {
        const top = parseRequiredArg();
        const base = parseRequiredArg();
        return { type: "limUpp", base, lim: top };
      }
      if (cmd === "underset") {
        const bot = parseRequiredArg();
        const base = parseRequiredArg();
        return { type: "limLow", base, lim: bot };
      }
      if (cmd === "xrightarrow" || cmd === "xleftarrow" || cmd === "xrightleftharpoons") {
        const bot = parseOptionalBracketArg();
        const top = parseRequiredArg();
        const arrowChr = cmd === "xleftarrow" ? "⟵" : (cmd === "xrightleftharpoons" ? "⇌" : "⟶");
        let node = { type: "run", text: arrowChr, style: "p" };
        if (top && top.items.length) node = { type: "limUpp", base: { type: "seq", items: [node] }, lim: top };
        if (bot && bot.items.length) node = { type: "limLow", base: { type: "seq", items: [node] }, lim: bot };
        return node;
      }

      // Quantum Bra-Ket shortcuts
      if (cmd === "bra") {
        return { type: "delim", beg: "⟨", end: "|", body: parseRequiredArg() };
      }
      if (cmd === "ket") {
        return { type: "delim", beg: "|", end: "⟩", body: parseRequiredArg() };
      }

      // Chemistry \ce{...}
      if (cmd === "ce") {
        const raw = readBracedRawText();
        return wrParseLatexToAst(_wrExpandChemToLatex(raw));
      }

      // Text / Roman / Operator / Bold / Blackboard / Calligraphic
      if (cmd === "text" || cmd === "textrm" || cmd === "textup" || cmd === "mbox") {
        const raw = readBracedRawText();
        return { type: "run", text: raw, style: "p" };
      }
      if (cmd === "mathrm" || cmd === "operatorname" || cmd === "rm") {
        const arg = parseRequiredArg();
        return { type: "style", style: "p", body: arg };
      }
      if (cmd === "mathbf" || cmd === "boldsymbol" || cmd === "bm" || cmd === "textbf") {
        const arg = parseRequiredArg();
        return { type: "style", style: "b", body: arg };
      }
      if (cmd === "mathit" || cmd === "textit") {
        const arg = parseRequiredArg();
        return { type: "style", style: "i", body: arg };
      }
      if (cmd === "mathbb") {
        const raw = readBracedRawText();
        const mapped = raw.split("").map(c => WR_BLACKBOARD[c] || c).join("");
        return { type: "run", text: mapped, style: "p" };
      }
      if (cmd === "mathcal" || cmd === "mathscr") {
        const raw = readBracedRawText();
        const mapped = raw.split("").map(c => WR_CALLIGRAPHIC[c] || c).join("");
        return { type: "run", text: mapped, style: "p" };
      }
      if (cmd === "textcolor" || cmd === "color") {
        const clr = readBracedRawText();
        if (cmd === "textcolor") {
          const arg = parseRequiredArg();
          return { type: "color", color: clr, body: arg };
        }
        return null;
      }

      // Big N-ary operators (\sum, \int, \prod, \oint, ...)
      if (WR_NARY_MAP[cmd]) {
        return { type: "naryHead", chr: WR_NARY_MAP[cmd], isIntegral: cmd.includes("int") };
      }

      // Standard upright math functions (\sin, \ln, \lim, \exp, ...)
      if (WR_UPRIGHT_FUNCS.has(cmd)) {
        return { type: "funcName", text: cmd };
      }

      // Environments: matrices, cases, aligned
      if (cmd === "begin") {
        const env = readBracedRawText().trim();
        const rows = [];
        let curRow = [];
        let curCell = [];
        while (pos < tokens.length) {
          const t = peek();
          if (t.t === "cmd" && t.v === "end") {
            next();
            readBracedRawText();
            break;
          }
          if (t.t === "nl") {
            next();
            curRow.push({ type: "seq", items: curCell });
            rows.push(curRow);
            curRow = [];
            curCell = [];
            continue;
          }
          if (t.t === "&") {
            next();
            curRow.push({ type: "seq", items: curCell });
            curCell = [];
            continue;
          }
          const node = parseAtomWithScripts();
          if (node) curCell.push(node);
        }
        if (curCell.length || curRow.length) {
          curRow.push({ type: "seq", items: curCell });
          rows.push(curRow);
        }
        if (env === "aligned" || env === "align" || env === "align*" || env === "gathered") {
          return { type: "aligned", rows };
        }
        const delims = WR_ENV_DELIMS[env] || ["", ""];
        const matNode = { type: "matrix", rows };
        if (delims[0] || delims[1]) {
          return { type: "delim", beg: delims[0], end: delims[1], body: { type: "seq", items: [matNode] } };
        }
        return matNode;
      }

      // Known Greek/Physics/Relation symbols
      if (WR_LATEX_SYMBOLS[cmd]) {
        const sym = WR_LATEX_SYMBOLS[cmd];
        const isGreekLower = /^[α-ωϵεϑϰϖϱςϕφ]$/.test(sym);
        return { type: "run", text: sym, style: isGreekLower ? "i" : "p" };
      }

      // Unknown command fallback -> upright text
      return { type: "run", text: cmd, style: "p" };
    }
    // Safety consume
    next();
    return null;
  }

  function parseAtomWithScripts() {
    let base = parsePrimary();
    if (!base) return null;

    // Consume any optional \limits / \nolimits right after n-ary or funcName
    while (peek() && peek().t === "cmd" && (peek().v === "limits" || peek().v === "nolimits")) {
      next();
    }

    let sub = null, sup = null;
    while (peek() && (peek().t === "_" || peek().t === "^" || peek().t === "'")) {
      const tk = peek();
      if (tk.t === "_") {
        next();
        sub = parseRequiredArg();
      } else if (tk.t === "^") {
        next();
        sup = parseRequiredArg();
      } else if (tk.t === "'") {
        let primes = "";
        while (peek() && peek().t === "'") { next(); primes += "′"; }
        const pNode = { type: "run", text: primes, style: "p" };
        if (sup) sup.items.push(pNode);
        else sup = { type: "seq", items: [pNode] };
      }
    }

    if (base.type === "naryHead") {
      // Grab the summand/integrand term up to next top-level separator (+, -, =, comma, relation, nl, end)
      const bodyItems = [];
      while (pos < tokens.length) {
        const t = peek();
        if (!t || t.t === "}" || t.t === "nl" || t.t === "&" || t.t === "]") break;
        if (t.t === "cmd" && (t.v === "right" || t.v === "end")) break;
        if (t.t === "op" && "+-=,;<>".includes(t.v)) break;
        if (t.t === "cmd" && /^(pm|mp|leq|le|geq|ge|neq|ne|approx|equiv|sim|propto|to|rightarrow|Rightarrow|implies|iff|quad|qquad)$/.test(t.v)) break;
        const nextItem = parseAtomWithScripts();
        if (nextItem) bodyItems.push(nextItem);
        else break;
      }
      return {
        type: "nary",
        chr: base.chr,
        isIntegral: base.isIntegral,
        sub,
        sup,
        body: { type: "seq", items: bodyItems }
      };
    }

    if (base.type === "funcName" && (base.text === "lim" || base.text === "max" || base.text === "min" || base.text === "sup" || base.text === "inf") && sub && !sup) {
      return { type: "limLow", base: { type: "seq", items: [{ type: "run", text: base.text, style: "p" }] }, lim: sub };
    }

    if (base.type === "funcName") {
      base = { type: "run", text: base.text, style: "p" };
    }

    if (sub && sup) return { type: "subSup", base, sub, sup };
    if (sub) return { type: "sub", base, sub };
    if (sup) return { type: "sup", base, sup };
    return base;
  }

  return parseGroup();
}

// Convert AST -> Valid PowerPoint OMML XML (<m:oMath> inner elements)
function wrAstToOmmlInner(node, ctx = {}) {
  const sz = Math.round((ctx.fontSizePt || 20) * 100);
  const color = String(ctx.color || "111827").replace(/^#/, "").toUpperCase();
  const forceStyle = ctx.forceStyle || null;

  const emitRun = (text, style = "i") => {
    const s = String(text ?? "");
    if (!s) return "";
    const st = forceStyle || style;
    const styXml = st === "p" ? '<m:rPr><m:sty m:val="p"/></m:rPr>'
      : (st === "b" ? '<m:rPr><m:sty m:val="b"/></m:rPr>'
      : (st === "bi" ? '<m:rPr><m:sty m:val="bi"/></m:rPr>' : ""));
    const bAttr = (st === "b" || st === "bi") ? ' b="1"' : "";
    return (
      `<m:r>${styXml}` +
      `<a:rPr lang="en-US" sz="${sz}"${bAttr} dirty="0">` +
      `<a:solidFill><a:srgbClr val="${color}"/></a:solidFill>` +
      `<a:latin typeface="Cambria Math"/><a:cs typeface="Cambria Math"/>` +
      `</a:rPr><m:t xml:space="preserve">${_wrXmlEsc(s)}</m:t></m:r>`
    );
  };

  const nonEmpty = (xml) => xml && xml.trim().length > 0 ? xml : `<m:r><m:t/></m:r>`;

  if (!node) return "";
  switch (node.type) {
    case "seq":
      return (node.items || []).map(it => wrAstToOmmlInner(it, ctx)).join("");
    case "run":
      return emitRun(node.text, node.style || "i");
    case "style":
      return wrAstToOmmlInner(node.body, { ...ctx, forceStyle: node.style });
    case "color": {
      const cmap = { green: "196B24", red: "B91C1C", blue: "0369A1", amber: "B45309", orange: "C2410C", gray: "4B5563" };
      const hex = cmap[String(node.color || "").toLowerCase()] || String(node.color || "").replace(/^#/, "");
      const validHex = /^[0-9A-Fa-f]{6}$/.test(hex) ? hex.toUpperCase() : color;
      return wrAstToOmmlInner(node.body, { ...ctx, color: validHex });
    }
    case "frac": {
      const fPr = node.noBar ? '<m:fPr><m:type m:val="noBar"/></m:fPr>' : "";
      const nXml = nonEmpty(wrAstToOmmlInner(node.num, ctx));
      const dXml = nonEmpty(wrAstToOmmlInner(node.den, ctx));
      return `<m:f>${fPr}<m:num>${nXml}</m:num><m:den>${dXml}</m:den></m:f>`;
    }
    case "rad": {
      const hasDeg = Boolean(node.deg && node.deg.items && node.deg.items.length);
      const radPr = `<m:radPr><m:degHide m:val="${hasDeg ? "0" : "1"}"/></m:radPr>`;
      const degXml = hasDeg ? `<m:deg>${nonEmpty(wrAstToOmmlInner(node.deg, ctx))}</m:deg>` : "<m:deg/>";
      const eXml = nonEmpty(wrAstToOmmlInner(node.body, ctx));
      return `<m:rad>${radPr}${degXml}<m:e>${eXml}</m:e></m:rad>`;
    }
    case "sub":
      return `<m:sSub><m:e>${nonEmpty(wrAstToOmmlInner(node.base, ctx))}</m:e><m:sub>${nonEmpty(wrAstToOmmlInner(node.sub, ctx))}</m:sub></m:sSub>`;
    case "sup":
      return `<m:sSup><m:e>${nonEmpty(wrAstToOmmlInner(node.base, ctx))}</m:e><m:sup>${nonEmpty(wrAstToOmmlInner(node.sup, ctx))}</m:sup></m:sSup>`;
    case "subSup":
      return `<m:sSubSup><m:e>${nonEmpty(wrAstToOmmlInner(node.base, ctx))}</m:e><m:sub>${nonEmpty(wrAstToOmmlInner(node.sub, ctx))}</m:sub><m:sup>${nonEmpty(wrAstToOmmlInner(node.sup, ctx))}</m:sup></m:sSubSup>`;
    case "nary": {
      const hasSub = Boolean(node.sub && node.sub.items && node.sub.items.length);
      const hasSup = Boolean(node.sup && node.sup.items && node.sup.items.length);
      const limLoc = node.isIntegral ? "subSup" : "undOvr";
      const pr = `<m:naryPr><m:chr m:val="${_wrXmlEsc(node.chr)}"/><m:limLoc m:val="${limLoc}"/><m:subHide m:val="${hasSub ? "0" : "1"}"/><m:supHide m:val="${hasSup ? "0" : "1"}"/></m:naryPr>`;
      const subXml = hasSub ? `<m:sub>${nonEmpty(wrAstToOmmlInner(node.sub, ctx))}</m:sub>` : "<m:sub/>";
      const supXml = hasSup ? `<m:sup>${nonEmpty(wrAstToOmmlInner(node.sup, ctx))}</m:sup>` : "<m:sup/>";
      const eXml = nonEmpty(wrAstToOmmlInner(node.body, ctx));
      return `<m:nary>${pr}${subXml}${supXml}<m:e>${eXml}</m:e></m:nary>`;
    }
    case "delim": {
      const pr = `<m:dPr><m:begChr m:val="${_wrXmlEsc(node.beg || "")}"/><m:endChr m:val="${_wrXmlEsc(node.end || "")}"/></m:dPr>`;
      return `<m:d>${pr}<m:e>${nonEmpty(wrAstToOmmlInner(node.body, ctx))}</m:e></m:d>`;
    }
    case "acc":
      return `<m:acc><m:accPr><m:chr m:val="${_wrXmlEsc(node.chr)}"/></m:accPr><m:e>${nonEmpty(wrAstToOmmlInner(node.body, ctx))}</m:e></m:acc>`;
    case "bar":
      return `<m:bar><m:barPr><m:pos m:val="${node.pos === "bot" ? "bot" : "top"}"/></m:barPr><m:e>${nonEmpty(wrAstToOmmlInner(node.body, ctx))}</m:e></m:bar>`;
    case "limLow":
      return `<m:limLow><m:e>${nonEmpty(wrAstToOmmlInner(node.base, ctx))}</m:e><m:lim>${nonEmpty(wrAstToOmmlInner(node.lim, ctx))}</m:lim></m:limLow>`;
    case "limUpp":
      return `<m:limUpp><m:e>${nonEmpty(wrAstToOmmlInner(node.base, ctx))}</m:e><m:lim>${nonEmpty(wrAstToOmmlInner(node.lim, ctx))}</m:lim></m:limUpp>`;
    case "matrix": {
      const rows = Array.isArray(node.rows) && node.rows.length ? node.rows : [[{ type: "seq", items: [] }]];
      const maxCols = Math.max(1, ...rows.map(r => r.length));
      const mPr = `<m:mPr><m:mcs><m:mc><m:mcPr><m:count m:val="${maxCols}"/><m:mcJc m:val="center"/></m:mcPr></m:mc></m:mcs></m:mPr>`;
      const mrXml = rows.map(r => {
        const cells = [];
        for (let c = 0; c < maxCols; c++) {
          cells.push(`<m:e>${nonEmpty(r[c] ? wrAstToOmmlInner(r[c], ctx) : "")}</m:e>`);
        }
        return `<m:mr>${cells.join("")}</m:mr>`;
      }).join("");
      return `<m:m>${mPr}${mrXml}</m:m>`;
    }
    case "aligned": {
      const rows = Array.isArray(node.rows) ? node.rows : [];
      const mrXml = rows.map(r => {
        const merged = { type: "seq", items: r.flatMap(c => c.items || []) };
        return `<m:mr><m:e>${nonEmpty(wrAstToOmmlInner(merged, ctx))}</m:e></m:mr>`;
      }).join("");
      return `<m:m><m:mPr><m:mcs><m:mc><m:mcPr><m:count m:val="1"/><m:mcJc m:val="left"/></m:mcPr></m:mc></m:mcs></m:mPr>${mrXml}</m:m>`;
    }
    default:
      return "";
  }
}

// Clean Unicode Fallback string (used in <mc:Fallback> for viewers without a14:m!)
function wrAstToUnicodeFallback(node) {
  if (!node) return "";
  switch (node.type) {
    case "seq": return (node.items || []).map(wrAstToUnicodeFallback).join("");
    case "run": return node.text || "";
    case "style":
    case "color": return wrAstToUnicodeFallback(node.body);
    case "frac": return `(${wrAstToUnicodeFallback(node.num)})/(${wrAstToUnicodeFallback(node.den)})`;
    case "rad": return `${node.deg ? `[${wrAstToUnicodeFallback(node.deg)}]` : ""}√(${wrAstToUnicodeFallback(node.body)})`;
    case "sub": return `${wrAstToUnicodeFallback(node.base)}_${wrAstToUnicodeFallback(node.sub)}`;
    case "sup": return `${wrAstToUnicodeFallback(node.base)}^${wrAstToUnicodeFallback(node.sup)}`;
    case "subSup": return `${wrAstToUnicodeFallback(node.base)}_${wrAstToUnicodeFallback(node.sub)}^${wrAstToUnicodeFallback(node.sup)}`;
    case "nary": {
      const lo = node.sub ? `_${wrAstToUnicodeFallback(node.sub)}` : "";
      const hi = node.sup ? `^${wrAstToUnicodeFallback(node.sup)}` : "";
      return `${node.chr}${lo}${hi} ${wrAstToUnicodeFallback(node.body)}`;
    }
    case "delim": return `${node.beg || ""}${wrAstToUnicodeFallback(node.body)}${node.end || ""}`;
    case "acc": return `${wrAstToUnicodeFallback(node.body)}${node.chr}`;
    case "bar": return wrAstToUnicodeFallback(node.body);
    case "limLow": return `${wrAstToUnicodeFallback(node.base)}_(${wrAstToUnicodeFallback(node.lim)})`;
    case "limUpp": return `${wrAstToUnicodeFallback(node.base)}^(${wrAstToUnicodeFallback(node.lim)})`;
    case "matrix":
    case "aligned":
      return (node.rows || []).map(r => r.map(wrAstToUnicodeFallback).join("  ")).join(" ; ");
    default: return "";
  }
}

function wrBuildAlternateContentOmmlXml(tex, opts = {}) {
  const ast = wrParseLatexToAst(tex);
  const inner = wrAstToOmmlInner(ast, {
    fontSizePt: opts.fontSizePt || 20,
    color: opts.color || "111827"
  }) || `<m:r><m:t/></m:r>`;
  const fallback = _wrXmlEsc(wrAstToUnicodeFallback(ast) || tex);
  const sz = Math.round((opts.fontSizePt || 20) * 100);
  const color = String(opts.color || "111827").replace(/^#/, "").toUpperCase();
  const omathBody = opts.isDisplay
    ? `<m:oMathPara xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math"><m:oMath>${inner}</m:oMath></m:oMathPara>`
    : `<m:oMath xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math">${inner}</m:oMath>`;

  return (
    `<mc:AlternateContent xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006">` +
    `<mc:Choice xmlns:a14="http://schemas.microsoft.com/office/drawing/2010/main" Requires="a14">` +
    `<a14:m>${omathBody}</a14:m>` +
    `</mc:Choice>` +
    `<mc:Fallback>` +
    `<a:r><a:rPr lang="en-US" sz="${sz}" dirty="0">` +
    `<a:solidFill><a:srgbClr val="${color}"/></a:solidFill>` +
    `<a:latin typeface="Cambria Math"/>` +
    `</a:rPr><a:t xml:space="preserve">${fallback}</a:t></a:r>` +
    `</mc:Fallback>` +
    `</mc:AlternateContent>`
  );
}

// Split a multi-line display equation at top-level \\ or newline (outside \begin{...}...\end{...})
function wrSplitDisplayEquations(tex) {
  const s = String(tex || "").trim();
  if (!s) return [];
  const out = [];
  let cur = "";
  let envDepth = 0;
  let i = 0;
  while (i < s.length) {
    if (s.startsWith("\\begin{", i)) { envDepth++; cur += "\\begin{"; i += 7; continue; }
    if (s.startsWith("\\end{", i)) { envDepth = Math.max(0, envDepth - 1); cur += "\\end{"; i += 5; continue; }
    if (envDepth === 0 && s.startsWith("\\\\", i)) {
      if (cur.trim()) out.push(cur.trim());
      cur = "";
      i += 2;
      continue;
    }
    if (envDepth === 0 && s[i] === "\n") {
      if (cur.trim()) out.push(cur.trim());
      cur = "";
      i++;
      continue;
    }
    cur += s[i++];
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

// ============================================================================
// HIGH-DPI 4x CANVAS EQUATION RENDERER (Zero-CORS HD PNG Mode for Google Slides)
// ============================================================================

function wrRenderLatexToPngDataUrl(tex, opts = {}) {
  const basePx = (opts.fontSizePt || 22) * 3.6; // ~300+ DPI crispness
  const color = opts.color || "#111827";
  const fontFam = '"Cambria Math", "STIX Two Math", "Times New Roman", Georgia, serif';
  const lines = wrSplitDisplayEquations(tex);
  if (!lines.length) return null;

  const scratch = document.createElement("canvas");
  const mctx = scratch.getContext("2d");

  const fontStr = (sz, style) => {
    const wt = (style === "b" || style === "bi") ? "bold " : "";
    const sl = (style === "i" || style === "bi") ? "italic " : "";
    return `${sl}${wt}${sz}px ${fontFam}`;
  };

  function layoutNode(node, sz, forceStyle = null) {
    if (!node) return { w: 0, asc: sz * 0.7, desc: sz * 0.25, draw: () => {} };
    switch (node.type) {
      case "seq": {
        const kids = (node.items || []).map(it => layoutNode(it, sz, forceStyle));
        const w = kids.reduce((a, k) => a + k.w, 0);
        const asc = Math.max(sz * 0.7, ...kids.map(k => k.asc));
        const desc = Math.max(sz * 0.22, ...kids.map(k => k.desc));
        return {
          w, asc, desc,
          draw(ctx, x, y) {
            let cx = x;
            kids.forEach(k => { k.draw(ctx, cx, y); cx += k.w; });
          }
        };
      }
      case "run": {
        const st = forceStyle || node.style || "i";
        const t = node.text || "";
        const isBinOp = /^[+\-−=<>≤≥≠≈≡∼∝→←↔⇒⇔±×÷·]$/.test(t);
        const pad = isBinOp ? sz * 0.22 : 0;
        mctx.font = fontStr(sz, st);
        const tw = mctx.measureText(t).width;
        return {
          w: tw + pad * 2, asc: sz * 0.78, desc: sz * 0.24,
          draw(ctx, x, y) {
            ctx.font = fontStr(sz, st);
            ctx.fillStyle = color;
            ctx.textBaseline = "alphabetic";
            ctx.fillText(t, x + pad, y);
          }
        };
      }
      case "style": return layoutNode(node.body, sz, node.style);
      case "color": return layoutNode(node.body, sz, forceStyle);
      case "frac": {
        const subSz = sz * 0.78;
        const numL = layoutNode(node.num, subSz, forceStyle);
        const denL = layoutNode(node.den, subSz, forceStyle);
        const w = Math.max(numL.w, denL.w) + sz * 0.26;
        const axis = sz * 0.28;
        const gap = sz * 0.14;
        const asc = axis + gap + numL.desc + numL.asc;
        const desc = Math.max(sz * 0.24, -axis + gap + denL.asc + denL.desc);
        return {
          w, asc, desc,
          draw(ctx, x, y) {
            const barY = y - axis;
            numL.draw(ctx, x + (w - numL.w) / 2, barY - gap - numL.desc);
            if (!node.noBar) {
              ctx.strokeStyle = color;
              ctx.lineWidth = Math.max(1.5, sz * 0.055);
              ctx.beginPath();
              ctx.moveTo(x + sz * 0.06, barY);
              ctx.lineTo(x + w - sz * 0.06, barY);
              ctx.stroke();
            }
            denL.draw(ctx, x + (w - denL.w) / 2, barY + gap + denL.asc);
          }
        };
      }
      case "sub":
      case "sup":
      case "subSup": {
        const bL = layoutNode(node.base, sz, forceStyle);
        const sSz = sz * 0.64;
        const loL = node.sub ? layoutNode(node.sub, sSz, forceStyle) : null;
        const hiL = node.sup ? layoutNode(node.sup, sSz, forceStyle) : null;
        const scrW = Math.max(loL ? loL.w : 0, hiL ? hiL.w : 0);
        const asc = Math.max(bL.asc, hiL ? sz * 0.44 + hiL.asc : 0);
        const desc = Math.max(bL.desc, loL ? sz * 0.24 + loL.desc : 0);
        return {
          w: bL.w + scrW + sz * 0.04, asc, desc,
          draw(ctx, x, y) {
            bL.draw(ctx, x, y);
            if (hiL) hiL.draw(ctx, x + bL.w + sz * 0.02, y - sz * 0.44);
            if (loL) loL.draw(ctx, x + bL.w + sz * 0.02, y + sz * 0.24);
          }
        };
      }
      case "rad": {
        const bL = layoutNode(node.body, sz, forceStyle);
        const dL = node.deg ? layoutNode(node.deg, sz * 0.55, forceStyle) : null;
        const hookW = sz * 0.52;
        const degW = dL ? Math.max(0, dL.w - hookW * 0.4) : 0;
        const topPad = sz * 0.16;
        return {
          w: degW + hookW + bL.w + sz * 0.1, asc: bL.asc + topPad, desc: bL.desc,
          draw(ctx, x, y) {
            const sx = x + degW;
            const topY = y - bL.asc - topPad * 0.6;
            const botY = y + bL.desc * 0.65;
            if (dL) dL.draw(ctx, x, y - bL.asc * 0.45);
            ctx.strokeStyle = color;
            ctx.lineWidth = Math.max(1.5, sz * 0.055);
            ctx.beginPath();
            ctx.moveTo(sx + hookW * 0.08, y - sz * 0.12);
            ctx.lineTo(sx + hookW * 0.42, botY);
            ctx.lineTo(sx + hookW * 0.92, topY);
            ctx.lineTo(sx + hookW + bL.w + sz * 0.06, topY);
            ctx.stroke();
            bL.draw(ctx, sx + hookW, y);
          }
        };
      }
      case "nary": {
        const symSz = sz * 1.48;
        mctx.font = fontStr(symSz, "p");
        const symW = mctx.measureText(node.chr).width;
        const loL = node.sub ? layoutNode(node.sub, sz * 0.62, forceStyle) : null;
        const hiL = node.sup ? layoutNode(node.sup, sz * 0.62, forceStyle) : null;
        const bodyL = layoutNode(node.body, sz, forceStyle);
        const opW = Math.max(symW, loL ? loL.w : 0, hiL ? hiL.w : 0) + sz * 0.16;
        const opAsc = sz * 0.9 + (hiL ? hiL.asc + hiL.desc + sz * 0.1 : 0);
        const opDesc = sz * 0.42 + (loL ? loL.asc + loL.desc + sz * 0.1 : 0);
        return {
          w: opW + sz * 0.1 + bodyL.w,
          asc: Math.max(opAsc, bodyL.asc),
          desc: Math.max(opDesc, bodyL.desc),
          draw(ctx, x, y) {
            ctx.font = fontStr(symSz, "p");
            ctx.fillStyle = color;
            ctx.fillText(node.chr, x + (opW - symW) / 2, y + sz * 0.16);
            if (hiL) hiL.draw(ctx, x + (opW - hiL.w) / 2, y - sz * 0.92 - hiL.desc);
            if (loL) loL.draw(ctx, x + (opW - loL.w) / 2, y + sz * 0.42 + loL.asc);
            bodyL.draw(ctx, x + opW + sz * 0.1, y);
          }
        };
      }
      case "delim": {
        const bL = layoutNode(node.body, sz, forceStyle);
        const totH = bL.asc + bL.desc;
        const dSz = Math.max(sz, totH * 0.92);
        mctx.font = fontStr(dSz, "p");
        const wL = node.beg ? mctx.measureText(node.beg).width + sz * 0.08 : 0;
        const wR = node.end ? mctx.measureText(node.end).width + sz * 0.08 : 0;
        return {
          w: wL + bL.w + wR, asc: bL.asc, desc: bL.desc,
          draw(ctx, x, y) {
            const midY = y - (bL.asc - bL.desc) / 2;
            ctx.font = fontStr(dSz, "p");
            ctx.fillStyle = color;
            ctx.textBaseline = "middle";
            if (node.beg) ctx.fillText(node.beg, x, midY);
            bL.draw(ctx, x + wL, y);
            ctx.font = fontStr(dSz, "p");
            ctx.fillStyle = color;
            ctx.textBaseline = "middle";
            if (node.end) ctx.fillText(node.end, x + wL + bL.w + sz * 0.04, midY);
            ctx.textBaseline = "alphabetic";
          }
        };
      }
      case "acc":
      case "bar": {
        const bL = layoutNode(node.body, sz, forceStyle);
        return {
          w: bL.w, asc: bL.asc + sz * 0.24, desc: bL.desc,
          draw(ctx, x, y) {
            bL.draw(ctx, x, y);
            if (node.type === "bar") {
              ctx.strokeStyle = color;
              ctx.lineWidth = Math.max(1.5, sz * 0.05);
              const ly = node.pos === "bot" ? y + bL.desc + sz * 0.06 : y - bL.asc - sz * 0.08;
              ctx.beginPath(); ctx.moveTo(x, ly); ctx.lineTo(x + bL.w, ly); ctx.stroke();
            } else {
              const mark = node.chr === "\u0302" ? "^" : (node.chr === "\u20D7" ? "→" : (node.chr === "\u0303" ? "~" : (node.chr === "\u0307" ? "·" : "¯")));
              ctx.font = fontStr(sz * 0.72, "p");
              ctx.fillStyle = color;
              const mw = ctx.measureText(mark).width;
              ctx.fillText(mark, x + (bL.w - mw) / 2, y - bL.asc + sz * 0.06);
            }
          }
        };
      }
      case "limLow":
      case "limUpp": {
        const bL = layoutNode(node.base, sz, forceStyle);
        const lL = layoutNode(node.lim, sz * 0.62, forceStyle);
        const w = Math.max(bL.w, lL.w);
        const isUp = node.type === "limUpp";
        return {
          w,
          asc: isUp ? bL.asc + lL.asc + lL.desc + sz * 0.1 : bL.asc,
          desc: isUp ? bL.desc : bL.desc + lL.asc + lL.desc + sz * 0.1,
          draw(ctx, x, y) {
            bL.draw(ctx, x + (w - bL.w) / 2, y);
            if (isUp) lL.draw(ctx, x + (w - lL.w) / 2, y - bL.asc - lL.desc - sz * 0.06);
            else lL.draw(ctx, x + (w - lL.w) / 2, y + bL.desc + lL.asc + sz * 0.06);
          }
        };
      }
      case "matrix":
      case "aligned": {
        const rows = (node.rows || []).map(r => r.map(c => layoutNode(c, sz * 0.9, forceStyle)));
        const maxCols = Math.max(1, ...rows.map(r => r.length));
        const colW = Array(maxCols).fill(0);
        rows.forEach(r => r.forEach((c, ci) => { colW[ci] = Math.max(colW[ci], c.w); }));
        const colGap = sz * 0.65, rowGap = sz * 0.35;
        const totalW = colW.reduce((a, b) => a + b, 0) + colGap * (maxCols - 1);
        const rowHs = rows.map(r => ({
          asc: Math.max(sz * 0.7, ...r.map(c => c.asc)),
          desc: Math.max(sz * 0.25, ...r.map(c => c.desc))
        }));
        const totalH = rowHs.reduce((a, h) => a + h.asc + h.desc, 0) + rowGap * Math.max(0, rows.length - 1);
        return {
          w: totalW, asc: totalH / 2 + sz * 0.26, desc: totalH / 2 - sz * 0.26,
          draw(ctx, x, y) {
            let cy = y - (totalH / 2 + sz * 0.26);
            rows.forEach((r, ri) => {
              const baseY = cy + rowHs[ri].asc;
              let cx = x;
              r.forEach((c, ci) => {
                c.draw(ctx, cx + (colW[ci] - c.w) / 2, baseY);
                cx += colW[ci] + colGap;
              });
              cy += rowHs[ri].asc + rowHs[ri].desc + rowGap;
            });
          }
        };
      }
      default:
        return { w: 0, asc: sz * 0.7, desc: sz * 0.25, draw: () => {} };
    }
  }

  const layouts = lines.map(l => layoutNode(wrParseLatexToAst(l), basePx));
  const padX = basePx * 0.45, padY = basePx * 0.35, lineGap = basePx * 0.45;
  const wPx = Math.ceil(Math.max(40, ...layouts.map(l => l.w)) + padX * 2);
  const hPx = Math.ceil(layouts.reduce((a, l) => a + l.asc + l.desc, 0) + lineGap * Math.max(0, layouts.length - 1) + padY * 2);

  const canvas = document.createElement("canvas");
  canvas.width = wPx;
  canvas.height = hPx;
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, wPx, hPx);

  let cy = padY;
  layouts.forEach(l => {
    l.draw(ctx, (wPx - l.w) / 2, cy + l.asc);
    cy += l.asc + l.desc + lineGap;
  });

  return { dataUrl: canvas.toDataURL("image/png"), wPx, hPx };
}

// ============================================================================
// SCIENTIFIC TEXT, INLINE $...$ MATH & RICH FORMATTING PARSER
// ============================================================================

function wrStandardizeScientificText(raw) {
  let s = String(raw ?? "");
  // Preserve inline $...$ blocks untouched during text standardization!
  const mathHold = [];
  s = s.replace(/\$\$[\s\S]+?\$\$|\$(?:\\.|[^\s$](?:[^$]*[^\s$])?)\$/g, (m) => {
    const idx = mathHold.length;
    mathHold.push(m);
    return `\uE000MATH${idx}\uE001`;
  });
  s = s
    .replace(/[ \t]+/g, " ")
    .replace(/\s*->\s*/g, " → ")
    .replace(/\s*<-\s*/g, " ← ")
    .replace(/\s*<->\s*/g, " ↔ ")
    .replace(/\s*>=\s*/g, " ≥ ")
    .replace(/\s*<=\s*/g, " ≤ ")
    .replace(/\+\-/g, "±")
    .replace(/\beV\/A\b/g, "eV/Å")
    .replace(/\bV\/A\b/g, "V/Å")
    .replace(/\bA\^3\b/g, "Å³")
    .replace(/\bA\^2\b/g, "Å²")
    .replace(/\bdegC\b/gi, "°C")
    .replace(/\bDelta\s*E\b/g, "ΔE")
    .replace(/\bDelta\s*rho\b/gi, "Δρ")
    .replace(/\bOmega_z\b/g, "Ω_z");
  s = s.replace(/\uE000MATH(\d+)\uE001/g, (_, idx) => mathHold[Number(idx)] || "");
  return s.trim();
}

// Render LaTeX to crisp HTML via KaTeX (with clean Unicode fallback if KaTeX unavailable)
function wrRenderLatexHtml(tex, displayMode = false) {
  const clean = String(tex || "").trim()
    .replace(/\\mathrm\{\\AA\}/g, "\\text{Å}")
    .replace(/\\AA\b/g, "\\text{Å}");
  if (!clean) return "";
  if (window.katex && typeof window.katex.renderToString === "function") {
    try {
      return window.katex.renderToString(clean, {
        displayMode: Boolean(displayMode),
        throwOnError: false,
        strict: "ignore",
        trust: false
      });
    } catch (_) {}
  }
  const fb = wrAstToUnicodeFallback(wrParseLatexToAst(clean)) || clean;
  return `<span class="wr-math-fallback">${_wrEsc(fb)}</span>`;
}

// Parse plain (non-math) text into runs with sub/sup flags (handles MoSi2N2P2, H2O, E_g, V_Mo, Fe^{3+})
function wrParseScientificRuns(text) {
  const src = String(text ?? "");
  if (!src) return [];
  const runs = [];
  const pushRun = (t, style = null) => {
    if (!t) return;
    const prev = runs[runs.length - 1];
    if (prev && prev.style === style) prev.text += t;
    else runs.push({ text: t, style });
  };

  const tokenRe = /_\{([^}]+)\}|\^\{([^}]+)\}|_([A-Za-z0-9+\-]+)|\^([0-9+\-]+)|(\b(?:[A-Z][a-z]?\d*){2,}\b|\b[A-Z][a-z]?\d+(?:[A-Z][a-z]?\d*)*\b)/g;
  let lastIdx = 0;
  let m;
  while ((m = tokenRe.exec(src)) !== null) {
    if (m.index > lastIdx) pushRun(src.slice(lastIdx, m.index), null);
    if (m[1] !== undefined) pushRun(m[1], "sub");
    else if (m[2] !== undefined) pushRun(m[2], "sup");
    else if (m[3] !== undefined) pushRun(m[3], "sub");
    else if (m[4] !== undefined) pushRun(m[4], "sup");
    else if (m[5] !== undefined) {
      const tok = m[5];
      const isCodeWord = /^(HSE06|PBE0|SCAN|GGA|LDA|VASP|CASTEP|DFT|SOC|XRD|MAE|DOS|PDOS|AIMD|KST|GMT|SKKU|DOES|D2|D3|D4|L\d+|CD\d+|P\d[a-z0-9]*|SG\d+|2D|3D|1H|1T|2H)$/i.test(tok);
      if (!isCodeWord && /[A-Z][a-z]?\d/.test(tok)) {
        const subRe = /([A-Za-z]+)|(\d+)/g;
        let sm;
        while ((sm = subRe.exec(tok)) !== null) {
          if (sm[1]) pushRun(sm[1], null);
          else if (sm[2]) pushRun(sm[2], "sub");
        }
      } else {
        pushRun(tok, null);
      }
    }
    lastIdx = tokenRe.lastIndex;
  }
  if (lastIdx < src.length) pushRun(src.slice(lastIdx), null);
  return runs;
}

// Segment string into: math ($...$ / $$...$$), color ({c:#HEX}...{/c}), highlight (==...==),
// bold (**...**), underline (__...__), strike (~~...~~), italic (*...*), and plain scientific text.
// Uses math-placeholder shielding so formatting like {c:#B91C1C}$E_g$ eV{/c} or **$E_a$** works seamlessly!
function wrParseRichSegments(text) {
  const src = String(text ?? "");
  if (!src) return [];
  const mathSlots = [];
  const masked = src.replace(/\$\$([\s\S]+?)\$\$|\$([^\s$](?:[^$]*[^\s$])?)\$/g, (_, disp, inl) => {
    const idx = mathSlots.length;
    mathSlots.push({ tex: String(disp !== undefined ? disp : inl).trim(), display: disp !== undefined });
    return `\uE000M${idx}\uE001`;
  });

  const segs = [];
  const emitLeaf = (leaf, style) => {
    if (!leaf) return;
    const tokRe = /\uE000M(\d+)\uE001/g;
    let last = 0, m;
    while ((m = tokRe.exec(leaf)) !== null) {
      if (m.index > last) segs.push({ kind: "text", text: leaf.slice(last, m.index), ...style });
      const slot = mathSlots[Number(m[1])];
      if (slot) segs.push({ kind: "math", tex: slot.tex, display: slot.display, ...style });
      last = tokRe.lastIndex;
    }
    if (last < leaf.length) segs.push({ kind: "text", text: leaf.slice(last), ...style });
  };

  const parseInline = (chunk, style) => {
    if (!chunk) return;
    const tokenRe = /\{c:(#[0-9a-fA-F]{3,6})\}([\s\S]*?)\{\/c\}|==([^=\n]+)==|\*\*([^*]+)\*\*|__([^_\n]+)__|~~([^~\n]+)~~|\*([^*\n]+)\*/g;
    let ml = 0, mm;
    while ((mm = tokenRe.exec(chunk)) !== null) {
      if (mm.index > ml) emitLeaf(chunk.slice(ml, mm.index), style);
      if (mm[1] !== undefined) parseInline(mm[2], { ...style, color: mm[1] });
      else if (mm[3] !== undefined) parseInline(mm[3], { ...style, highlight: true });
      else if (mm[4] !== undefined) parseInline(mm[4], { ...style, bold: true });
      else if (mm[5] !== undefined) parseInline(mm[5], { ...style, underline: true });
      else if (mm[6] !== undefined) parseInline(mm[6], { ...style, strike: true });
      else if (mm[7] !== undefined) parseInline(mm[7], { ...style, italic: true });
      ml = tokenRe.lastIndex;
    }
    if (ml < chunk.length) emitLeaf(chunk.slice(ml), style);
  };

  parseInline(masked, {});
  return segs;
}

function wrFormatScientificHtml(text) {
  return wrParseRichSegments(text).map(seg => {
    let html;
    if (seg.kind === "math") {
      html = `<span class="wr-inline-math ${seg.display ? "is-disp" : ""}">${wrRenderLatexHtml(seg.tex, seg.display)}</span>`;
    } else {
      html = wrParseScientificRuns(seg.text).map(r => {
        const safe = _wrEsc(r.text);
        if (r.style === "sub") return `<sub>${safe}</sub>`;
        if (r.style === "sup") return `<sup>${safe}</sup>`;
        return safe;
      }).join("");
    }
    if (seg.bold) html = `<strong>${html}</strong>`;
    if (seg.italic) html = `<em>${html}</em>`;
    if (seg.underline) html = `<u>${html}</u>`;
    if (seg.strike) html = `<s>${html}</s>`;
    if (seg.highlight) html = `<mark class="wr-hl">${html}</mark>`;
    if (seg.color) html = `<span style="color:${_wrEsc(seg.color)};">${html}</span>`;
    return html;
  }).join("");
}

// Parse multiline text/bullets into structured paragraphs, bullets, numbered lists, checklists & nested indents
function _wrAlphaLabel(n) {
  let s = "", v = Math.max(1, n);
  while (v > 0) { v--; s = String.fromCharCode(97 + (v % 26)) + s; v = Math.floor(v / 26); }
  return `${s}.`;
}

function _wrRomanLower(n) {
  const map = [[10,"x"],[9,"ix"],[5,"v"],[4,"iv"],[1,"i"]];
  let v = Math.max(1, n), out = "";
  for (const [k, sym] of map) { while (v >= k) { out += sym; v -= k; } }
  return `${out}.`;
}

function wrParseStructuredLines(lines, defaultListStyle = "none") {
  const numCounters = [0, 0, 0, 0];
  const parsed = [];
  (lines || []).forEach(rawLine => {
    const raw = String(rawLine ?? "");
    const leadMatch = raw.match(/^([ \t]+)/);
    const leadStr = leadMatch ? leadMatch[1].replace(/\t/g, "  ") : "";
    const indent = Math.min(3, Math.floor(leadStr.length / 2));
    const trimmed = raw.trim();

    if (!trimmed) {
      numCounters.fill(0);
      parsed.push({ kind: "blank", indent: 0, text: "", marker: "" });
      return;
    }

    let kind = "plain";
    let text = trimmed;
    let marker = "";
    let m;

    if ((m = trimmed.match(/^\[(x|X| )\]\s+(.*)$/))) {
      kind = m[1].toLowerCase() === "x" ? "check_done" : "check_todo";
      text = m[2];
      marker = kind === "check_done" ? "☑" : "☐";
      numCounters.fill(0);
    } else if ((m = trimmed.match(/^(\d+)[.)]\s+(.*)$/))) {
      kind = "number";
      text = m[2];
      numCounters[indent] = (numCounters[indent] || 0) + 1;
      for (let k = indent + 1; k < numCounters.length; k++) numCounters[k] = 0;
      const idx = numCounters[indent];
      marker = indent === 0 ? `${idx}.` : (indent === 1 ? _wrAlphaLabel(idx) : _wrRomanLower(idx));
    } else if ((m = trimmed.match(/^(?:[-*•▪–]|◦)\s+(.*)$/))) {
      kind = "bullet";
      text = m[1];
      marker = indent === 0 ? "▪" : (indent === 1 ? "–" : "◦");
      numCounters.fill(0);
    } else if (defaultListStyle && defaultListStyle !== "none") {
      if (defaultListStyle === "number" || defaultListStyle === "alpha") {
        kind = "number";
        numCounters[indent] = (numCounters[indent] || 0) + 1;
        for (let k = indent + 1; k < numCounters.length; k++) numCounters[k] = 0;
        const idx = numCounters[indent];
        if (defaultListStyle === "alpha") {
          marker = indent === 0 ? _wrAlphaLabel(idx) : _wrRomanLower(idx);
        } else {
          marker = indent === 0 ? `${idx}.` : (indent === 1 ? _wrAlphaLabel(idx) : _wrRomanLower(idx));
        }
      } else if (defaultListStyle === "check") {
        kind = "check_done";
        marker = "✓";
        numCounters.fill(0);
      } else if (defaultListStyle === "disc") {
        kind = "bullet";
        marker = indent === 0 ? "•" : (indent === 1 ? "◦" : "–");
        numCounters.fill(0);
      } else {
        kind = "bullet";
        marker = indent === 0 ? "▪" : (indent === 1 ? "–" : "◦");
        numCounters.fill(0);
      }
    } else {
      numCounters.fill(0);
    }

    parsed.push({ kind, indent, text, marker });
  });
  return parsed;
}

function wrRenderRichLinesHtml(lines, opts = {}) {
  const defaultListStyle = opts.listStyle || "none";
  const parsed = wrParseStructuredLines(lines, defaultListStyle);
  return parsed.map(it => {
    if (it.kind === "blank") return `<div class="wr-rich-p is-blank">&nbsp;</div>`;
    const indStyle = it.indent > 0 ? ` style="--wr-ind:${it.indent};"` : "";
    if (it.kind === "plain") {
      return `<div class="wr-rich-p${it.indent > 0 ? " is-indented" : ""}"${indStyle}>${wrFormatScientificHtml(it.text)}</div>`;
    }
    const mkCls = it.kind === "number" ? "is-num" : (it.kind === "check_done" ? "is-chk-done" : (it.kind === "check_todo" ? "is-chk-todo" : "is-bul"));
    return `
      <div class="wr-rich-li lvl-${it.indent}"${indStyle}>
        <span class="wr-rich-marker ${mkCls}">${_wrEsc(it.marker)}</span>
        <span class="wr-rich-content">${wrFormatScientificHtml(it.text)}</span>
      </div>
    `;
  }).join("");
}

function wrBuildStructuredPptxRuns(lines, baseOpts = {}, eqCtx = null, defaultListStyle = "none") {
  const parsed = wrParseStructuredLines(lines, defaultListStyle);
  const runs = [];
  parsed.forEach((it, idx) => {
    const isLast = idx === parsed.length - 1;
    if (it.kind === "blank") {
      runs.push({ text: " ", options: { ...baseOpts, breakLine: !isLast } });
      return;
    }
    const padStr = it.indent > 0 ? "    ".repeat(it.indent) : "";
    if (it.kind !== "plain") {
      const mkColor = it.kind === "check_todo" ? "64748B" : "196B24";
      runs.push({
        text: `${padStr}${it.marker}  `,
        options: { ...baseOpts, color: mkColor, bold: true }
      });
    } else if (padStr) {
      runs.push({ text: padStr, options: { ...baseOpts } });
    }
    const lineRuns = wrToPptxRuns(it.text, baseOpts, eqCtx);
    if (!isLast && lineRuns.length) lineRuns[lineRuns.length - 1].options.breakLine = true;
    runs.push(...lineRuns);
  });
  return runs;
}

// Convert AST into formatted PptxGenJS runs with real subscript/superscript (for HD-PNG / Google Slides inline fallback!)
function wrAstToPptxFormattedRuns(node, baseOpts = {}, mode = null) {
  const out = [];
  const push = (t, extra = {}) => {
    if (!t) return;
    const opts = { ...baseOpts, fontFace: "Cambria Math", ...extra };
    if (mode === "sub") opts.subscript = true;
    else if (mode === "sup") opts.superscript = true;
    out.push({ text: t, options: opts });
  };
  const walk = (n, curMode = mode, forceStyle = null) => {
    if (!n) return;
    switch (n.type) {
      case "seq": (n.items || []).forEach(it => walk(it, curMode, forceStyle)); break;
      case "run": {
        const st = forceStyle || n.style || "i";
        const extra = {};
        if (st === "i") extra.italic = true;
        if (st === "b" || st === "bi") extra.bold = true;
        if (st === "p") extra.italic = false;
        const opts = { ...baseOpts, fontFace: "Cambria Math", ...extra };
        if (curMode === "sub") opts.subscript = true;
        else if (curMode === "sup") opts.superscript = true;
        out.push({ text: n.text || "", options: opts });
        break;
      }
      case "style": walk(n.body, curMode, n.style); break;
      case "color": walk(n.body, curMode, forceStyle); break;
      case "sub": walk(n.base, curMode, forceStyle); walk(n.sub, "sub", forceStyle); break;
      case "sup": walk(n.base, curMode, forceStyle); walk(n.sup, "sup", forceStyle); break;
      case "subSup": walk(n.base, curMode, forceStyle); walk(n.sub, "sub", forceStyle); walk(n.sup, "sup", forceStyle); break;
      case "frac":
        push("(", { italic: false }); walk(n.num, curMode, forceStyle); push(")/(", { italic: false });
        walk(n.den, curMode, forceStyle); push(")", { italic: false }); break;
      case "rad":
        push("√(", { italic: false }); walk(n.body, curMode, forceStyle); push(")", { italic: false }); break;
      case "delim":
        if (n.beg) push(n.beg, { italic: false });
        walk(n.body, curMode, forceStyle);
        if (n.end) push(n.end, { italic: false });
        break;
      case "nary":
        push(n.chr, { italic: false });
        if (n.sub) walk(n.sub, "sub", forceStyle);
        if (n.sup) walk(n.sup, "sup", forceStyle);
        push(" ", { italic: false });
        walk(n.body, curMode, forceStyle);
        break;
      case "limLow":
        walk(n.base, curMode, forceStyle); walk(n.lim, "sub", forceStyle); break;
      case "limUpp":
        walk(n.base, curMode, forceStyle); walk(n.lim, "sup", forceStyle); break;
      case "acc":
        walk(n.body, curMode, forceStyle); push(n.chr, { italic: false }); break;
      case "bar":
        walk(n.body, curMode, forceStyle); break;
      default:
        push(wrAstToUnicodeFallback(n), { italic: false });
    }
  };
  walk(node, mode, null);
  return out;
}

// Convert rich text (with optional inline $...$ equations + bold/italic + sub/sup) to PptxGenJS runs!
// When eqCtx is provided & mode === "omml", inline $...$ becomes a dedicated OMML token run!
function wrToPptxRuns(text, baseOpts = {}, eqCtx = null) {
  const segs = wrParseRichSegments(text);
  if (!segs.length) return [{ text: "", options: { ...baseOpts } }];
  const out = [];
  segs.forEach(seg => {
    if (seg.kind === "math") {
      const mathColor = seg.color ? String(seg.color).replace(/^#/, "").toUpperCase() : (baseOpts.color || "111827");
      const mathOpts = { ...baseOpts, fontFace: "Cambria Math", color: mathColor };
      if (seg.highlight) mathOpts.highlight = "FEF08A";
      if (eqCtx && eqCtx.mode === "omml") {
        const tok = eqCtx.register(seg.tex, {
          isDisplay: false,
          fontSizePt: baseOpts.fontSize || 14,
          color: mathColor
        });
        out.push({ text: tok, options: mathOpts });
      } else {
        // Formatted Cambria Math runs with real PowerPoint subscript/superscript for HD-PNG / Google Slides mode
        const fmtRuns = wrAstToPptxFormattedRuns(wrParseLatexToAst(seg.tex), mathOpts);
        if (fmtRuns.length) out.push(...fmtRuns);
        else out.push({ text: seg.tex, options: mathOpts });
      }
    } else {
      const runBase = { ...baseOpts };
      if (seg.bold) runBase.bold = true;
      if (seg.italic) runBase.italic = true;
      if (seg.underline) runBase.underline = { style: "sng" };
      if (seg.strike) runBase.strike = "sngStrike";
      if (seg.highlight) runBase.highlight = "FEF08A";
      if (seg.color) runBase.color = String(seg.color).replace(/^#/, "").toUpperCase();
      wrParseScientificRuns(seg.text).forEach(r => {
        const opts = { ...runBase };
        if (r.style === "sub") opts.subscript = true;
        else if (r.style === "sup") opts.superscript = true;
        out.push({ text: r.text, options: opts });
      });
    }
  });
  return out.length ? out : [{ text: "", options: { ...baseOpts } }];
}

// ============================================================================
// DFT / MATERIALS SCIENCE / PHYSICS EQUATION PRESETS & SYMBOL PALETTES
// ============================================================================

const WR_EQ_PRESETS = [
  {
    name: "Defect Formation Energy",
    tag: "1",
    tex: "E_f[X^q] = E_{\\mathrm{tot}}[X^q] - E_{\\mathrm{tot}}[\\mathrm{bulk}] - \\sum_{i} n_i \\mu_i + q(E_{\\mathrm{VBM}} + E_F) + E_{\\mathrm{corr}}",
    legend: "where $\\mu_i$ is the chemical potential of species $i$, $q$ is the charge state, and $E_{\\mathrm{corr}}$ is the finite-size correction."
  },
  {
    name: "Kohn–Sham Equation",
    tag: "2",
    tex: "\\left[-\\frac{\\hbar^2}{2m_e}\\nabla^2 + V_{\\mathrm{eff}}(\\mathbf{r})\\right]\\psi_i(\\mathbf{r}) = \\varepsilon_i \\psi_i(\\mathbf{r})",
    legend: "Effective single-particle Hamiltonian with $V_{\\mathrm{eff}} = V_{\\mathrm{ext}} + V_H + V_{\\mathrm{xc}}$."
  },
  {
    name: "Berry Curvature (Kubo)",
    tag: "3",
    tex: "\\Omega_z(\\mathbf{k}) = -2\\hbar^2 \\sum_{n \\in \\mathrm{occ}} \\sum_{m \\neq n} \\frac{\\mathrm{Im}\\langle u_{n\\mathbf{k}} | v_x | u_{m\\mathbf{k}} \\rangle \\langle u_{m\\mathbf{k}} | v_y | u_{n\\mathbf{k}} \\rangle}{(\\varepsilon_{n\\mathbf{k}} - \\varepsilon_{m\\mathbf{k}})^2}",
    legend: "Out-of-plane Berry curvature evaluated across occupied Bloch states $|u_{n\\mathbf{k}}\\rangle$."
  },
  {
    name: "Rashba Spin Splitting",
    tag: "4",
    tex: "E_{\\pm}(k) = \\frac{\\hbar^2 k^2}{2m^*} \\pm \\alpha_R k, \\quad \\alpha_R = \\frac{2E_R}{k_R}",
    legend: "Rashba coefficient $\\alpha_R$ extracted from energy offset $E_R$ and momentum shift $k_R$."
  },
  {
    name: "Effective Mass Tensor",
    tag: "5",
    tex: "\\frac{1}{m^*_{\\alpha\\beta}} = \\frac{1}{\\hbar^2}\\frac{\\partial^2 E_n(\\mathbf{k})}{\\partial k_\\alpha \\partial k_\\beta}",
    legend: "Parabolic band curvature evaluated near VBM / CBM."
  },
  {
    name: "Charge Density Difference",
    tag: "6",
    tex: "\\Delta\\rho(\\mathbf{r}) = \\rho_{\\mathrm{AB}}(\\mathbf{r}) - \\rho_{\\mathrm{A}}(\\mathbf{r}) - \\rho_{\\mathrm{B}}(\\mathbf{r})",
    legend: "Planar-averaged $\\Delta\\rho(z)$ highlights interfacial charge accumulation and depletion."
  },
  {
    name: "Out-of-Plane Polarization",
    tag: "7",
    tex: "P_z = \\frac{1}{A}\\int z\\,\\Delta\\rho(z)\\,\\mathrm{d}z = \\frac{p_z}{A}",
    legend: "Intrinsic dipole moment $p_z$ and 2D polarization $P_z$ under external electric field $E_z$."
  },
  {
    name: "2D Carrier Mobility (DP)",
    tag: "8",
    tex: "\\mu_{2\\mathrm{D}} = \\frac{e\\hbar^3 C_{2\\mathrm{D}}}{k_{\\mathrm{B}} T\\, m^* m_d\\, E_1^2}",
    legend: "Deformation potential mobility from elastic modulus $C_{2\\mathrm{D}}$ and DP constant $E_1$."
  },
  {
    name: "Phonon Free Energy",
    tag: "9",
    tex: "F_{\\mathrm{vib}}(T) = \\frac{1}{2}\\sum_{\\mathbf{q},\\nu}\\hbar\\omega_{\\mathbf{q}\\nu} + k_{\\mathrm{B}}T\\sum_{\\mathbf{q},\\nu}\\ln\\left(1 - e^{-\\hbar\\omega_{\\mathbf{q}\\nu}/k_{\\mathrm{B}}T}\\right)",
    legend: "Harmonic vibrational Helmholtz free energy across phonon modes $(\\mathbf{q},\\nu)$."
  },
  {
    name: "2×2 Dirac / TB Matrix",
    tag: "10",
    tex: "H(\\mathbf{k}) = \\begin{pmatrix} \\Delta/2 & \\hbar v_F(k_x - i k_y) \\\\ \\hbar v_F(k_x + i k_y) & -\\Delta/2 \\end{pmatrix}",
    legend: "Low-energy effective two-band $k\\cdot p$ Hamiltonian around the $K/K'$ valleys."
  },
  {
    name: "Chemical Reaction",
    tag: "11",
    tex: "\\mathrm{MoS_2} + \\mathrm{Se} \\xrightarrow{\\Delta} \\mathrm{MoSSe} + \\mathrm{S}",
    legend: "Selective top-layer chalcogen substitution pathway for Janus MoSSe."
  }
];

const WR_EQ_STRUCT_KEYS = [
  ["a/b", "\\frac{}{}", 3, "Fraction", "\\frac{#@}{#?}"],
  ["xᵢ", "_{i}", 0, "Subscript", "_{#?}"],
  ["x²", "^{2}", 0, "Superscript", "^{#?}"],
  ["xᵢ²", "_{i}^{2}", 0, "Sub + Sup", "_{#?}^{#?}"],
  ["√x", "\\sqrt{}", 1, "Square Root", "\\sqrt{#?}"],
  ["ⁿ√x", "\\sqrt[n]{}", 1, "Nth Root", "\\sqrt[#?]{#?}"],
  ["∑", "\\sum_{i=1}^{N} ", 0, "Summation", "\\sum_{#?}^{#?}"],
  ["∫", "\\int_{0}^{\\infty} ", 0, "Integral", "\\int_{#?}^{#?}"],
  ["∂/∂x", "\\frac{\\partial }{\\partial x}", 12, "Partial Derivative", "\\frac{\\partial #?}{\\partial #?}"],
  ["d/dx", "\\frac{\\mathrm{d}}{\\mathrm{d}x}", 0, "Derivative", "\\frac{\\mathrm{d}#?}{\\mathrm{d}#?}"],
  ["lim", "\\lim_{x \\to 0} ", 0, "Limit", "\\lim_{#? \\to #?}"],
  ["Ĥ", "\\hat{H}", 0, "Hat Operator", "\\hat{#?}"],
  ["r→", "\\vec{r}", 0, "Vector Arrow", "\\vec{#?}"],
  ["k (bold)", "\\mathbf{k}", 0, "Bold Vector", "\\mathbf{#?}"],
  ["x̄", "\\overline{x}", 0, "Overline", "\\overline{#?}"],
  ["⟨ψ|H|ψ⟩", "\\langle \\psi | \\hat{H} | \\psi \\rangle", 0, "Bra-Ket", "\\langle #? | #? | #? \\rangle"],
  ["( )", "\\left(  \\right)", 8, "Auto Parentheses", "\\left(#@\\right)"],
  ["[ ]", "\\left[  \\right]", 8, "Auto Brackets", "\\left[#@\\right]"],
  ["|x|", "\\left|  \\right|", 8, "Absolute Value", "\\left|#@\\right|"],
  ["[2×2]", "\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}", 0, "2x2 Matrix", "\\begin{pmatrix}#? & #? \\\\ #? & #?\\end{pmatrix}"],
  ["{cases}", "\\begin{cases} a, & x > 0 \\\\ b, & x \\le 0 \\end{cases}", 0, "Piecewise Cases", "\\begin{cases}#?, & #? \\\\ #?, & #?\\end{cases}"],
  ["→Δ", "\\xrightarrow{\\Delta} ", 0, "Reaction Arrow", "\\xrightarrow{#?}"],
  ["Text", "\\mathrm{}", 1, "Upright Text", "\\mathrm{#?}"]
];

const WR_EQ_SYMBOL_KEYS = [
  ["α", "\\alpha"], ["β", "\\beta"], ["γ", "\\gamma"], ["δ", "\\delta"],
  ["ε", "\\varepsilon"], ["θ", "\\theta"], ["λ", "\\lambda"], ["μ", "\\mu"],
  ["ν", "\\nu"], ["π", "\\pi"], ["ρ", "\\rho"], ["σ", "\\sigma"],
  ["τ", "\\tau"], ["φ", "\\phi"], ["ψ", "\\psi"], ["ω", "\\omega"],
  ["Γ", "\\Gamma"], ["Δ", "\\Delta"], ["Θ", "\\Theta"], ["Λ", "\\Lambda"],
  ["Σ", "\\Sigma"], ["Φ", "\\Phi"], ["Ψ", "\\Psi"], ["Ω", "\\Omega"],
  ["ℏ", "\\hbar"], ["∇", "\\nabla"], ["∂", "\\partial"], ["∞", "\\infty"],
  ["±", "\\pm "], ["×", "\\times "], ["·", "\\cdot "], ["≤", "\\le "],
  ["≥", "\\ge "], ["≠", "\\neq "], ["≈", "\\approx "], ["≡", "\\equiv "],
  ["∝", "\\propto "], ["→", "\\to "], ["↔", "\\leftrightarrow "], ["⇒", "\\Rightarrow "],
  ["⇌", "\\rightleftharpoons "], ["⊥", "\\perp "], ["∥", "\\parallel "], ["Å", "\\text{Å}"]
];

// ----------------------------------------------------------------------------
// Default SKKU DOES 4-Slide Starter Deck & Storage Persistence
// ----------------------------------------------------------------------------

function _wrIsStrictAdmin() {
  if (window.AccessControl && typeof window.AccessControl.getEffectiveAccessContext === "function") {
    const ctx = window.AccessControl.getEffectiveAccessContext();
    return Boolean(ctx.isAdmin && !ctx.isPreviewingRole && !ctx.isLiveView);
  }
  return typeof isStrictAdminSession === "function" ? isStrictAdminSession() : false;
}

function _wrAdminOwnerEmailKey() {
  const ownerEm = typeof OWNER_GOOGLE_EMAIL === "string" ? OWNER_GOOGLE_EMAIL : "lamvt.skku@gmail.com";
  return String(ownerEm).toLowerCase().replace(/[^a-z0-9@._-]/g, "_");
}

function _wrCollectAdminDeckIds() {
  const ids = new Set();
  const addFrom = (arr) => {
    if (!Array.isArray(arr)) return;
    arr.forEach(item => {
      if (item && item.id) ids.add(String(item.id));
    });
  };
  addFrom(window.STATE?.profile?.skills?._weekly_reports_library);
  addFrom(window.STATE?.masterData?.profile?.skills?._weekly_reports_library);
  const legAdmin = window.STATE?.profile?.skills?._weekly_report_deck;
  if (legAdmin && legAdmin.id) ids.add(String(legAdmin.id));
  const legMaster = window.STATE?.masterData?.profile?.skills?._weekly_report_deck;
  if (legMaster && legMaster.id) ids.add(String(legMaster.id));
  try {
    const rawAdm = localStorage.getItem(WR_LIBRARY_PREFIX + _wrAdminOwnerEmailKey());
    if (rawAdm) addFrom(JSON.parse(rawAdm));
  } catch (_) {}
  try {
    const rawAdm2 = localStorage.getItem(WR_LIBRARY_PREFIX + "admin");
    if (rawAdm2) addFrom(JSON.parse(rawAdm2));
  } catch (_) {}
  return ids;
}

function _wrActiveOwnerKey() {
  if (window.AccessControl && typeof window.AccessControl.getPreviewRoleId === "function") {
    const prevRole = window.AccessControl.getPreviewRoleId();
    if (prevRole) return `preview_${String(prevRole).toLowerCase().replace(/[^a-z0-9_-]/g, "_")}`;
  }
  const em = (typeof getActivePersonalWorkspaceEmail === "function" && getActivePersonalWorkspaceEmail())
    || window.STATE?.auth?.email
    || "admin";
  return String(em).toLowerCase().replace(/[^a-z0-9@._-]/g, "_");
}

function _wrDefaultPresenter() {
  const em = typeof getActivePersonalWorkspaceEmail === "function" ? getActivePersonalWorkspaceEmail() : null;
  if (em && window.STATE?.usersRegistry?.[em]?.name) return window.STATE.usersRegistry[em].name;
  if (window.STATE?.auth?.isLoggedIn && !window.STATE?.auth?.isAdmin && window.STATE?.auth?.name) {
    return window.STATE.auth.name;
  }
  return window.STATE?.profile?.full_name || "Vu Tien Lam";
}

function _wrFormatKstTimestamp(ms) {
  const ts = Number(ms) || Date.now();
  try {
    const d = new Date(ts);
    const kst = new Date(d.getTime() + (d.getTimezoneOffset() + 540) * 60000);
    const y = kst.getFullYear();
    const m = String(kst.getMonth() + 1).padStart(2, "0");
    const day = String(kst.getDate()).padStart(2, "0");
    const hh = String(kst.getHours()).padStart(2, "0");
    const mm = String(kst.getMinutes()).padStart(2, "0");
    return `${y}.${m}.${day} ${hh}:${mm}`;
  } catch (_) {
    return _wrTodayDotDate();
  }
}

function _wrKstDotDateFromMs(ms) {
  const ts = Number(ms);
  if (!Number.isFinite(ts) || ts <= 0) return _wrTodayDotDate();
  try {
    const d = new Date(ts);
    const kst = new Date(d.getTime() + (d.getTimezoneOffset() + 540) * 60000);
    const y = kst.getFullYear();
    const m = String(kst.getMonth() + 1).padStart(2, "0");
    const day = String(kst.getDate()).padStart(2, "0");
    return `${y}.${m}.${day}`;
  } catch (_) {
    return _wrTodayDotDate();
  }
}

function _wrDisplayLastUpdatedDot(deck) {
  if (!deck) return _wrTodayDotDate();
  const ts = Number(deck.updatedAtMs || deck._savedAtMs || deck.createdAtMs);
  if (Number.isFinite(ts) && ts > 0) return _wrKstDotDateFromMs(ts);
  return _wrNormalizeDateDot(deck.lastUpdated || deck.reportDate);
}

function _wrDisplayReportDateDot(deck) {
  if (!deck) return _wrTodayDotDate();
  // When autoDate is enabled, reportDate tracks the last ACTUAL modification date (never today's clock on read-only open!)
  if (deck.autoDate) return _wrDisplayLastUpdatedDot(deck);
  return _wrNormalizeDateDot(deck.reportDate || _wrDisplayLastUpdatedDot(deck));
}

function wrCreateDefaultDeck(overrides = {}) {
  const now = Date.now();
  const updatedAtMs = Number(overrides.updatedAtMs) || now;
  const lastUpdated = _wrKstDotDateFromMs(updatedAtMs);
  const reportDate = overrides.reportDate ? _wrNormalizeDateDot(overrides.reportDate) : lastUpdated;
  const coverTitle = String(overrides.coverTitle || "Weekly report").trim() || "Weekly report";
  return {
    id: overrides.id || _wrUid("wr"),
    name: String(overrides.name || `${coverTitle} (${reportDate})`).trim(),
    pinned: Boolean(overrides.pinned),
    createdAtMs: Number(overrides.createdAtMs) || now,
    updatedAtMs,
    _savedAtMs: Number(overrides._savedAtMs || overrides.updatedAtMs) || now,
    template: "skku_does",
    eqExportMode: "omml", // "omml" (Native PowerPoint Editable) | "hd_png" (Universal Google Slides/Keynote)
    presenter: overrides.presenter || _wrDefaultPresenter(),
    coverTitle,
    autoDate: overrides.autoDate !== undefined ? Boolean(overrides.autoDate) : true,
    reportDate,
    lastUpdated,
    coverTopics: Array.isArray(overrides.coverTopics) && overrides.coverTopics.length
      ? overrides.coverTopics
      : [_wrIsStrictAdmin() ? "Janus MoSi2N2P2 monolayer with self-defects." : "Research progress & key results this week."],
    ownerEmail: overrides.ownerEmail || _wrActiveOwnerKey(),
    autoSyncCoverOutline: true,
    slides: [
      { id: _wrUid("s"), title: "Simulation models", layout: "auto", notes: "", blocks: [] },
      { id: _wrUid("s"), title: "Formation Energies", layout: "auto", notes: "", blocks: [] },
      { id: _wrUid("s"), title: "Discussion", layout: "auto", notes: "", blocks: [] }
    ]
  };
}

function _wrSafeReportId(rawId, fallbackId = null) {
  const s = String(rawId || fallbackId || _wrUid("wr"))
    .replace(/[^A-Za-z0-9_-]/g, "_")
    .replace(/^_+|_+$/g, "");
  return s || _wrUid("wr");
}

function _wrDeterministicLegacyId(ownerKey, legacyObj) {
  const slug = String(ownerKey || "user").replace(/[^a-z0-9]/gi, "_").slice(0, 20) || "user";
  const ts = Number(legacyObj?.createdAtMs || legacyObj?._savedAtMs || 0);
  return `wr_legacy_${slug}${ts ? "_" + ts.toString(36) : ""}`;
}

function _wrSanitizeDeck(raw, fallbackId = null) {
  const base = wrCreateDefaultDeck();
  if (!raw || typeof raw !== "object") return base;
  const coverTitle = String(raw.coverTitle || "Weekly report").trim() || "Weekly report";
  const autoDate = raw.autoDate !== false;
  const updatedAtMs = Number(raw.updatedAtMs || raw._savedAtMs || raw.createdAtMs) || Date.now();
  const createdAtMs = Number(raw.createdAtMs || updatedAtMs) || Date.now();
  const lastUpdated = _wrKstDotDateFromMs(updatedAtMs);
  // NEVER blindly stamp today's clock onto untouched reports!
  // If autoDate is on, reportDate reflects the report's actual last-modified date (updatedAtMs).
  // If autoDate is off (custom date), preserve raw.reportDate untouched.
  const reportDate = autoDate ? lastUpdated : _wrNormalizeDateDot(raw.reportDate || lastUpdated);
  const d = {
    ...base,
    ...raw,
    id: _wrSafeReportId(raw.id, fallbackId),
    name: String(raw.name || `${coverTitle} (${reportDate})`).trim() || `${coverTitle} (${reportDate})`,
    pinned: Boolean(raw.pinned),
    createdAtMs,
    updatedAtMs,
    _savedAtMs: updatedAtMs,
    eqExportMode: raw.eqExportMode === "hd_png" ? "hd_png" : "omml",
    presenter: String(raw.presenter || base.presenter).trim() || base.presenter,
    coverTitle,
    autoDate,
    reportDate,
    lastUpdated,
    autoSyncCoverOutline: raw.autoSyncCoverOutline !== false,
    coverTopics: Array.isArray(raw.coverTopics) ? raw.coverTopics.map(x => String(x || "")) : base.coverTopics,
    slides: Array.isArray(raw.slides) && raw.slides.length
      ? raw.slides.map((sl, i) => ({
          id: String(sl.id || _wrUid("s")),
          title: String(sl.title || `Slide ${i + 2}`),
          layout: sl.layout || "auto",
          notes: String(sl.notes || ""),
          blocks: Array.isArray(sl.blocks) ? sl.blocks.filter(b => b && b.type).map(b => ({
            id: String(b.id || _wrUid("b")),
            ...b
          })) : []
        }))
      : base.slides
  };
  return d;
}

function wrLoadLibrary(forceReload = false) {
  const ownerKey = _wrActiveOwnerKey();
  const ownerChanged = Boolean(WR_STUDIO.loadedOwnerKey && WR_STUDIO.loadedOwnerKey !== ownerKey);
  if (ownerChanged) {
    // Switched user account -> reset editor state safely to Library Home
    WR_STUDIO.viewMode = "home";
    WR_STUDIO.activeReportId = null;
    WR_STUDIO.deck = null;
    WR_STUDIO.undoStack = [];
    WR_STUDIO.redoStack = [];
    WR_STUDIO.library = [];
    forceReload = true;
  }
  const alreadyLoadedForOwner = (!forceReload && WR_STUDIO.loadedOwnerKey === ownerKey && WR_STUDIO.library.length > 0);
  WR_STUDIO.loadedOwnerKey = ownerKey;

  const libKey = WR_LIBRARY_PREFIX + ownerKey;
  const legacyKey = WR_STORAGE_PREFIX + ownerKey;
  const em = typeof getActivePersonalWorkspaceEmail === "function" ? getActivePersonalWorkspaceEmail() : null;
  const isStrictAdmin = _wrIsStrictAdmin();
  const isPreviewRole = ownerKey.startsWith("preview_");
  const isPersonalUser = !isStrictAdmin || Boolean(em);
  const adminDeckIds = (isPersonalUser && !isPreviewRole && ownerKey !== _wrAdminOwnerEmailKey())
    ? _wrCollectAdminDeckIds()
    : new Set();
  const adminOwnerKey = _wrAdminOwnerEmailKey();

  const isForeignLeakedAdminDeck = (item) => {
    if (!isPersonalUser || ownerKey === adminOwnerKey) return false;
    if (!item || typeof item !== "object") return true;
    const itemOwner = String(item.ownerEmail || "").trim().toLowerCase();
    if (itemOwner && itemOwner !== ownerKey) return true;
    // Scrub decks that leaked from Admin's profile.skills._weekly_reports_library in pre-v388 sessions!
    if (!itemOwner && item.id && adminDeckIds.has(String(item.id))) return true;
    if (!itemOwner && String(item.id || "").startsWith("wr_legacy_admin")) return true;
    return false;
  };

  let localLib = [];
  let scrubbedLeakedLocal = false;
  try {
    const raw = localStorage.getItem(libKey);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        localLib = parsed.filter(item => {
          if (isForeignLeakedAdminDeck(item)) {
            scrubbedLeakedLocal = true;
            return false;
          }
          return true;
        });
      }
    }
  } catch (_) {}

  let cloudLib = [];
  let scrubbedLeakedCloud = false;
  if (isPreviewRole) {
    cloudLib = [];
  } else if (isPersonalUser) {
    // STRICT ISOLATION: A personal user NEVER falls back to Admin's STATE.profile.skills._weekly_reports_library!
    const rawUserLib = (em && Array.isArray(window.STATE?.usersRegistry?.[em]?.workspace?.weeklyReports))
      ? window.STATE.usersRegistry[em].workspace.weeklyReports
      : [];
    cloudLib = rawUserLib.filter(item => {
      if (isForeignLeakedAdminDeck(item)) {
        scrubbedLeakedCloud = true;
        return false;
      }
      return true;
    });
    if (scrubbedLeakedCloud && em && window.STATE?.usersRegistry?.[em]?.workspace) {
      window.STATE.usersRegistry[em].workspace.weeklyReports = cloudLib;
    }
  } else if (Array.isArray(window.STATE?.profile?.skills?._weekly_reports_library)) {
    cloudLib = window.STATE.profile.skills._weekly_reports_library;
  }

  // Merge cloud + local + live in-memory library cleanly by deterministic ID (never clobber unsaved edits or regenerate IDs!)
  const byId = new Map();
  let needsPersist = scrubbedLeakedLocal || scrubbedLeakedCloud;
  const ingest = (arr, sourceTag) => {
    (arr || []).forEach((item, idx) => {
      if (!item || typeof item !== "object") return;
      if (isForeignLeakedAdminDeck(item)) return;
      const hadId = Boolean(item.id && String(item.id).trim());
      const fallbackId = hadId
        ? null
        : `wr_${sourceTag}_${idx}_${Number(item.createdAtMs || item.updatedAtMs || item._savedAtMs || 0).toString(36)}`;
      const clean = _wrSanitizeDeck(item, fallbackId);
      if (!clean.ownerEmail) clean.ownerEmail = ownerKey;
      if (!hadId) {
        item.id = clean.id;
        needsPersist = true;
      }
      const prev = byId.get(clean.id);
      if (!prev) {
        byId.set(clean.id, clean);
      } else if (Number(clean.updatedAtMs || 0) >= Number(prev.updatedAtMs || 0)) {
        byId.set(clean.id, _wrMergeDeckPreservingImages(clean, prev));
      } else {
        byId.set(clean.id, _wrMergeDeckPreservingImages(prev, clean));
      }
    });
  };
  ingest(cloudLib, "c");
  ingest(localLib, "l");
  if (alreadyLoadedForOwner) {
    // Preserve live in-memory edits & intact high-res images (e.g. while user is typing before 600ms autosave)
    WR_STUDIO.library.forEach(memItem => {
      if (!memItem || !memItem.id || isForeignLeakedAdminDeck(memItem)) return;
      const prev = byId.get(memItem.id);
      if (!prev) {
        byId.set(memItem.id, memItem);
      } else if (Number(memItem.updatedAtMs || 0) >= Number(prev.updatedAtMs || 0)) {
        byId.set(memItem.id, _wrMergeDeckPreservingImages(memItem, prev));
      } else {
        byId.set(memItem.id, _wrMergeDeckPreservingImages(prev, memItem));
      }
    });
  }

  // Automatic 1-time migration from legacy single-deck storage (v340–v345) if library is empty
  if (byId.size === 0 && !isPreviewRole) {
    let legacyLocal = null;
    try {
      const raw = localStorage.getItem(legacyKey);
      if (raw) {
        const parsedLeg = JSON.parse(raw);
        if (!isForeignLeakedAdminDeck(parsedLeg)) legacyLocal = parsedLeg;
      }
    } catch (_) {}
    let legacyCloud = null;
    if (isPersonalUser) {
      const rawUserLeg = (em && window.STATE?.usersRegistry?.[em]?.workspace?.weeklyReportDeck) || null;
      if (rawUserLeg && !isForeignLeakedAdminDeck(rawUserLeg)) legacyCloud = rawUserLeg;
    } else if (window.STATE?.profile?.skills?._weekly_report_deck) {
      legacyCloud = window.STATE.profile.skills._weekly_report_deck;
    }
    const chosenLegacy = (legacyLocal && legacyCloud)
      ? (Number(legacyLocal._savedAtMs || 0) >= Number(legacyCloud._savedAtMs || 0) ? legacyLocal : legacyCloud)
      : (legacyLocal || legacyCloud);
    if (chosenLegacy && typeof chosenLegacy === "object") {
      const detId = _wrSafeReportId(chosenLegacy.id, _wrDeterministicLegacyId(ownerKey, chosenLegacy));
      const migrated = _wrSanitizeDeck({ ...chosenLegacy, id: detId, ownerEmail: ownerKey }, detId);
      chosenLegacy.id = migrated.id;
      byId.set(migrated.id, migrated);
      needsPersist = true;
    }
  }

  WR_STUDIO.library = Array.from(byId.values()).sort((a, b) => {
    if (Boolean(b.pinned) !== Boolean(a.pinned)) return b.pinned ? 1 : -1;
    return Number(b.updatedAtMs || 0) - Number(a.updatedAtMs || 0);
  });

  // Persist cleaned/migrated per-user library back to localStorage so leaked Admin decks never reappear!
  if (needsPersist) {
    try {
      if (WR_STUDIO.library.length > 0) {
        localStorage.setItem(libKey, JSON.stringify(WR_STUDIO.library.map(_wrSanitizeDeckForPersist)));
      } else if (scrubbedLeakedLocal) {
        localStorage.removeItem(libKey);
      }
    } catch (_) {}
  }

  // Re-bind active deck if currently open in Studio editor
  if (WR_STUDIO.activeReportId) {
    const found = WR_STUDIO.library.find(r => r.id === WR_STUDIO.activeReportId);
    if (found) {
      if (forceReload || !WR_STUDIO.deck || WR_STUDIO.deck.id !== found.id) {
        WR_STUDIO.deck = found;
      }
    } else if (WR_STUDIO.deck && WR_STUDIO.deck.id === WR_STUDIO.activeReportId) {
      // Keep active unsaved in-memory deck instead of booting user back to Library Home!
      WR_STUDIO.library.unshift(WR_STUDIO.deck);
    } else {
      WR_STUDIO.activeReportId = null;
      WR_STUDIO.deck = WR_STUDIO.library[0] || null;
      WR_STUDIO.viewMode = "home";
    }
  } else if (!WR_STUDIO.deck && WR_STUDIO.library.length) {
    WR_STUDIO.deck = WR_STUDIO.library[0];
  }

  // Synchronous tick-0 hydration from in-memory HD vault cache (eliminates flicker & guarantees zero clobber mid-session)
  WR_STUDIO.library.forEach(rep => {
    (rep.slides || []).forEach(sl => {
      (sl.blocks || []).forEach(b => {
        if (!b || b.type !== "image") return;
        const key = _wrBlockImgKey(b);
        const rec = WR_IMG_MEM_CACHE.get(key);
        if (rec && rec.src) {
          const curSrc = String(b.src || "");
          if (!curSrc || b._omittedLargeImg || rec.src.length > curSrc.length) {
            b.src = rec.src;
            if (rec.wPx) b.wPx = rec.wPx;
            if (rec.hPx) b.hPx = rec.hPx;
            if (rec.origSrc) b._hasOrigIdb = true;
            delete b._omittedLargeImg;
          }
        }
      });
    });
  });

  // Asynchronously hydrate full-resolution images from IndexedDB vault (active deck first)
  if (WR_STUDIO.deck) {
    wrHydrateDeckImagesFromIdb(WR_STUDIO.deck, { reRender: true });
  }
  WR_STUDIO.library.forEach(rep => {
    if (!WR_STUDIO.deck || rep.id !== WR_STUDIO.deck.id) {
      wrHydrateDeckImagesFromIdb(rep, { reRender: false });
    }
  });

  return WR_STUDIO.library;
}
window.wrLoadLibrary = wrLoadLibrary;

function wrLoadDeck() {
  wrLoadLibrary();
  if (!WR_STUDIO.deck && WR_STUDIO.library.length) {
    WR_STUDIO.deck = WR_STUDIO.library[0];
  }
  if (WR_STUDIO.deck && WR_STUDIO.activeSlideIndex > WR_STUDIO.deck.slides.length) {
    WR_STUDIO.activeSlideIndex = 0;
  }
  return WR_STUDIO.deck;
}
window.wrLoadDeck = wrLoadDeck;

function _wrSanitizeDeckForPersist(d, opts = {}) {
  const preferCompact = opts.preferCompact !== false;
  const maxInlineLen = Number(opts.maxInlineLen) || 150000;
  return {
    ...d,
    slides: (d.slides || []).map(sl => ({
      ...sl,
      blocks: (sl.blocks || []).map(b => {
        if (!b) return b;
        let out = { ...b };
        // Never duplicate raw uncropped images inside JSON (originals live safely in IndexedDB!)
        if (out._origSrc) {
          out._hasOrigIdb = true;
          delete out._origSrc;
        }
        if (out.originOle) {
          const { oleB64, rawB64, emfB64, ...lightOle } = out.originOle;
          out.originOle = lightOle;
        }
        if (out.type === "image") {
          const key = _wrBlockImgKey(b);
          out.imgKey = key;
          if (out.src && String(out.src).startsWith("data:image/")) {
            delete out._omittedLargeImg;
            if (preferCompact && out.src.length > maxInlineLen) {
              const cachedSync = WR_IMG_SYNC_CACHE.get(`${key}|1280|84`) || WR_IMG_MEM_CACHE.get(key)?.syncSrc;
              if (cachedSync && cachedSync.length < out.src.length) {
                out.src = cachedSync;
              }
            }
          }
        }
        return out;
      })
    }))
  };
}

// Non-destructive async compression for cloud & localStorage fallback — NEVER wipes valid images to ""!
async function _wrCompactLibraryForStorageAsync(decks, targetTotalChars = 2400000) {
  const cloned = decks.map(d => _wrSanitizeDeckForPersist(d, { preferCompact: true, maxInlineLen: 140000 }));
  const passes = [
    { maxDim: 1280, q: 0.84, activeMaxLen: 145000, otherMaxLen: 95000 },
    { maxDim: 960,  q: 0.76, activeMaxLen: 95000,  otherMaxLen: 60000 },
    { maxDim: 760,  q: 0.68, activeMaxLen: 65000,  otherMaxLen: 42000 }
  ];
  for (let pIdx = 0; pIdx < passes.length; pIdx++) {
    const pass = passes[pIdx];
    const totalNow = JSON.stringify(cloned).length;
    if (pIdx > 0 && totalNow <= targetTotalChars) break;
    for (let dIdx = 0; dIdx < cloned.length; dIdx++) {
      const rep = cloned[dIdx];
      const isActive = rep.id === WR_STUDIO.activeReportId || dIdx === 0;
      const limit = isActive ? pass.activeMaxLen : pass.otherMaxLen;
      for (const sl of (rep.slides || [])) {
        for (const b of (sl.blocks || [])) {
          if (!b || b.type !== "image" || !b.src || !String(b.src).startsWith("data:image/")) continue;
          if (b.src.length <= limit) continue;
          const key = _wrBlockImgKey(b);
          // Always compress from highest-res source available (IDB or current src) to avoid generational artifacts
          const fullSrc = WR_IMG_MEM_CACHE.get(key)?.src || b.src;
          const compressed = await _wrCompressImageDataUrlAsync(fullSrc, pass.maxDim, pass.q, key);
          if (compressed && compressed.startsWith("data:image/") && compressed.length < b.src.length) {
            b.src = compressed;
          }
          delete b._omittedLargeImg;
        }
      }
    }
    if (JSON.stringify(cloned).length <= targetTotalChars) break;
  }
  return cloned;
}

// Emergency localStorage-only strip keeping imgKey intact (NEVER sets _omittedLargeImg) so IndexedDB hydrates 100% on reload
function _wrStripToIdbRefsForLocalQuota(deckObj) {
  return {
    ...deckObj,
    slides: (deckObj.slides || []).map(sl => ({
      ...sl,
      blocks: (sl.blocks || []).map(b => {
        if (b && b.type === "image" && b.src && b.src.length > 65000) {
          return { ...b, imgKey: _wrBlockImgKey(b), src: "", _idbVaulted: true };
        }
        return b;
      })
    }))
  };
}

function _wrCommitCloudLibraryToState(cloudLib, ownerKey, pushCloud, customToast) {
  try {
    const em = typeof getActivePersonalWorkspaceEmail === "function" ? getActivePersonalWorkspaceEmail() : null;
    const isStrictAdminNow = _wrIsStrictAdmin();
    if (ownerKey.startsWith("preview_")) {
      // Preview mode never mutates production cloud data
    } else if (em && window.STATE?.usersRegistry?.[em]) {
      window.STATE.usersRegistry[em].workspace = window.STATE.usersRegistry[em].workspace || {};
      window.STATE.usersRegistry[em].workspace.weeklyReports = cloudLib;
      // Remove obsolete single-deck duplicate to avoid 2x cloud/localStorage bloat!
      delete window.STATE.usersRegistry[em].workspace.weeklyReportDeck;
      if (typeof persistUsersRegistryLocal === "function") persistUsersRegistryLocal();
    } else if (isStrictAdminNow && !em && window.STATE?.profile) {
      const nextSkills = { ...(window.STATE.profile.skills || {}), _weekly_reports_library: cloudLib };
      // Remove obsolete single-deck duplicate to avoid 2x cloud/localStorage bloat!
      delete nextSkills._weekly_report_deck;
      window.STATE.profile.skills = nextSkills;
    }

    const savePill = document.getElementById("wr-save-status-pill");
    if (savePill) {
      const ts = Number(WR_STUDIO.deck?.updatedAtMs) || Date.now();
      const hm = _wrFormatKstTimestamp(ts).slice(-5);
      savePill.textContent = `✓ Saved ${hm}`;
    }

    if (pushCloud) {
      if (typeof saveStaticDb === "function") saveStaticDb();
      if (typeof recordUserActivity === "function") {
        const d = WR_STUDIO.deck;
        const summary = d
          ? `${d.name || d.coverTitle} (${d.reportDate}) — ${d.slides.length + 1} slides (${WR_STUDIO.library.length} reports total)`
          : `Synced ${WR_STUDIO.library.length} Weekly Reports`;
        recordUserActivity("Weekly Report", "Saved Weekly Report", summary);
      }
      if (typeof showToast === "function") {
        showToast(customToast || `💾 Saved & synced (${WR_STUDIO.library.length} report${WR_STUDIO.library.length === 1 ? "" : "s"} in library — all images preserved)!`, "success");
      }
    }
  } catch (e) {
    console.warn("[WeeklyReportStudio] cloud copy notice:", e);
  }
}

function wrSaveLibrary(pushCloud = false, customToast = "") {
  const ownerKey = _wrActiveOwnerKey();
  const libKey = WR_LIBRARY_PREFIX + ownerKey;
  const legacyKey = WR_STORAGE_PREFIX + ownerKey;

  // Ensure active deck is synced into library array & stamped with strict ownerEmail
  if (WR_STUDIO.deck && WR_STUDIO.activeReportId) {
    WR_STUDIO.deck.ownerEmail = ownerKey;
    const idx = WR_STUDIO.library.findIndex(r => r.id === WR_STUDIO.activeReportId);
    if (idx >= 0) WR_STUDIO.library[idx] = WR_STUDIO.deck;
    else WR_STUDIO.library.unshift(WR_STUDIO.deck);
  }

  // 1. Immediately vault all full-res images into IndexedDB (unlimited quota!)
  const vaultPromise = _wrVaultAllDeckImages(WR_STUDIO.library);

  // 2. Write compact-image copy into localStorage synchronously (never wipes images to blank!)
  const persistLib = WR_STUDIO.library.map(d => ({ ..._wrSanitizeDeckForPersist(d, { preferCompact: true, maxInlineLen: 150000 }), ownerEmail: ownerKey }));
  const libJson = JSON.stringify(persistLib);
  let savedLocal = false;
  try {
    localStorage.setItem(libKey, libJson);
    savedLocal = true;
  } catch (e) {
    let legacyBackup = null;
    try { legacyBackup = localStorage.getItem(legacyKey); } catch (_) {}
    if (legacyBackup !== null) {
      try {
        localStorage.removeItem(legacyKey);
        localStorage.setItem(libKey, libJson);
        savedLocal = true;
      } catch (_) {
        try { localStorage.setItem(legacyKey, legacyBackup); } catch (__) {}
      }
    }
    if (!savedLocal) {
      console.warn("[WeeklyReportStudio] localStorage quota notice — storing IndexedDB image refs for older decks:", e);
      try {
        const refLib = persistLib.map((r, i) =>
          (r.id === WR_STUDIO.activeReportId || i === 0) ? r : _wrStripToIdbRefsForLocalQuota(r)
        );
        localStorage.setItem(libKey, JSON.stringify(refLib));
        savedLocal = true;
      } catch (e2) {
        try {
          const allRefs = persistLib.map(_wrStripToIdbRefsForLocalQuota);
          localStorage.setItem(libKey, JSON.stringify(allRefs));
          savedLocal = true;
        } catch (e3) {
          console.warn("[WeeklyReportStudio] localStorage fallback notice:", e3);
        }
      }
    }
  }

  if (savedLocal) {
    try { localStorage.removeItem(legacyKey); } catch (_) {}
  }

  // 3. Check if any image in persistLib still needs async WebP/JPEG compression for cloud data.json
  const needsAsyncCompress = persistLib.some(rep =>
    (rep.slides || []).some(sl =>
      (sl.blocks || []).some(b => b && b.type === "image" && b.src && b.src.length > 145000)
    )
  ) || libJson.length > 2200000;

  if (!needsAsyncCompress) {
    _wrCommitCloudLibraryToState(JSON.parse(libJson), ownerKey, pushCloud, customToast);
    return vaultPromise;
  }

  // Compress oversized images cleanly into sharp WebP/JPEG BEFORE syncing to cloud data.json (NEVER wipe to ""!)
  const savePill = document.getElementById("wr-save-status-pill");
  if (pushCloud && savePill) savePill.textContent = "⏳ Optimizing images...";
  return vaultPromise.then(() => _wrCompactLibraryForStorageAsync(persistLib, 2400000)).then((cloudLib) => {
    // Also refresh localStorage with the sleek compressed version so reloads are instant even without IDB
    try { localStorage.setItem(libKey, JSON.stringify(cloudLib)); } catch (_) {}
    _wrCommitCloudLibraryToState(cloudLib, ownerKey, pushCloud, customToast);
  }).catch((err) => {
    console.warn("[WeeklyReportStudio] async image optimize fallback:", err);
    _wrCommitCloudLibraryToState(JSON.parse(libJson), ownerKey, pushCloud, customToast);
  });
}
window.wrSaveLibrary = wrSaveLibrary;

function wrSaveDeck(pushCloud = false, opts = {}) {
  if (!WR_STUDIO.deck) return wrSaveLibrary(pushCloud);
  const d = WR_STUDIO.deck;
  const hasRealChanges = Boolean(opts.forceTouch) || _wrHasDeckChanged(d);
  if (!hasRealChanges) {
    if (!pushCloud) return Promise.resolve();
    const lastStr = d.updatedAtMs ? _wrFormatKstTimestamp(d.updatedAtMs) : "";
    return wrSaveLibrary(true, `✓ No changes — synced (Last updated ${lastStr})`);
  }
  const now = Date.now();
  const editDot = _wrKstDotDateFromMs(now);
  d.updatedAtMs = now;
  d._savedAtMs = now;
  d.lastUpdated = editDot;
  if (d.autoDate) {
    d.reportDate = editDot;
  }
  if (!d.id) d.id = _wrUid("wr");
  if (!WR_STUDIO.activeReportId) WR_STUDIO.activeReportId = d.id;
  _wrMarkDeckClean(d);
  return wrSaveLibrary(pushCloud, `💾 Saved "${d.name || d.coverTitle}" & synced!`);
}
window.wrSaveDeck = wrSaveDeck;

function _wrScheduleAutoSave() {
  WR_STUDIO._hasUserEdits = true;
  clearTimeout(WR_STUDIO.saveTimer);
  WR_STUDIO.saveTimer = setTimeout(() => wrSaveDeck(false), 600);
}

function wrUpdateDeckSetting(key, val) {
  if (!WR_STUDIO.deck) wrLoadDeck();
  WR_STUDIO.deck[key] = val;
  _wrScheduleAutoSave();
  if (key === "eqExportMode" && typeof showToast === "function") {
    showToast(
      val === "omml"
        ? "📐 Export set to Native Editable PowerPoint Equations (OMML)"
        : "🖼️ Export set to HD 300-DPI Equation Images (Google Slides / Keynote)",
      "info"
    );
  }
}
window.wrUpdateDeckSetting = wrUpdateDeckSetting;

// Export / Import Deck JSON Backup (hydrates full lossless images from IndexedDB first!)
async function wrExportDeckJson() {
  if (!WR_STUDIO.deck) wrLoadDeck();
  if (WR_STUDIO.deck) await wrHydrateDeckImagesFromIdb(WR_STUDIO.deck, { reRender: false });
  const safeDate = (WR_STUDIO.deck.reportDate || _wrTodayDotDate()).replace(/[^0-9]+/g, "_");
  const blob = new Blob([JSON.stringify(WR_STUDIO.deck, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `SKKU_Weekly_Report_Deck_${safeDate}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
  if (typeof showToast === "function") showToast("💾 Exported Weekly Report deck (.json backup with full-res images)!", "success");
}
window.wrExportDeckJson = wrExportDeckJson;

function wrImportDeckJson(inputEl) {
  const file = inputEl?.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const parsed = JSON.parse(String(reader.result || ""));
      if (!parsed || !Array.isArray(parsed.slides)) throw new Error("Invalid Weekly Report JSON structure.");
      _wrPushUndoSnapshot();
      const curId = WR_STUDIO.activeReportId || WR_STUDIO.deck?.id || _wrUid("wr");
      WR_STUDIO.deck = _wrSanitizeDeck({ ...parsed, id: curId, updatedAtMs: Date.now() });
      WR_STUDIO.activeReportId = curId;
      WR_STUDIO.activeSlideIndex = 0;
      WR_STUDIO.selectedBlockId = null;
      wrSaveDeck(false, { forceTouch: true });
      wrStudioRender();
      if (typeof showToast === "function") showToast(`📂 Replaced current report from backup (${WR_STUDIO.deck.slides.length + 1} slides)!`, "success");
    } catch (e) {
      if (typeof showToast === "function") showToast(`Import error: ${e.message}`, "error");
    }
  };
  reader.readAsText(file);
  inputEl.value = "";
}
window.wrImportDeckJson = wrImportDeckJson;

function wrImportReportIntoLibrary(inputEl) {
  const file = inputEl?.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const parsed = JSON.parse(String(reader.result || ""));
      if (!parsed || !Array.isArray(parsed.slides)) throw new Error("Invalid Weekly Report JSON structure.");
      wrLoadLibrary();
      const fallbackName = file.name.replace(/\.json$/i, "").replace(/[_-]+/g, " ").trim();
      const now = Date.now();
      const newRep = _wrSanitizeDeck({
        ...parsed,
        id: _wrUid("wr"),
        name: parsed.name || fallbackName || `${parsed.coverTitle || "Weekly report"} (${parsed.reportDate || _wrTodayDotDate()})`,
        createdAtMs: now,
        updatedAtMs: now
      });
      WR_STUDIO.library.unshift(newRep);
      WR_STUDIO.activeReportId = newRep.id;
      WR_STUDIO.deck = newRep;
      WR_STUDIO.viewMode = "editor";
      WR_STUDIO.activeSlideIndex = 0;
      WR_STUDIO.selectedBlockId = null;
      WR_STUDIO.undoStack = [];
      WR_STUDIO.redoStack = [];
      _wrMarkDeckClean(newRep);
      wrSaveLibrary(false);
      wrStudioRender();
      if (typeof showToast === "function") showToast(`📂 Imported "${newRep.name}" into your Weekly Reports Library!`, "success");
    } catch (e) {
      if (typeof showToast === "function") showToast(`Import error: ${e.message}`, "error");
    }
  };
  reader.readAsText(file);
  inputEl.value = "";
}
window.wrImportReportIntoLibrary = wrImportReportIntoLibrary;

// ============================================================================
// WEEKLY REPORTS LIBRARY HOME — LIST, SEARCH, CREATE, OPEN, READ, RENAME, DELETE (v346)
// ============================================================================

function wrSetLibrarySearch(val) {
  WR_STUDIO.librarySearch = String(val || "");
  wrRenderLibraryHome();
}
window.wrSetLibrarySearch = wrSetLibrarySearch;

function wrSetLibrarySort(val) {
  WR_STUDIO.librarySort = val || "updated_desc";
  wrRenderLibraryHome();
}
window.wrSetLibrarySort = wrSetLibrarySort;

function wrSetLibraryLayout(mode) {
  WR_STUDIO.libraryLayout = mode === "list" ? "list" : "grid";
  try { localStorage.setItem("wr_lib_layout_pref", WR_STUDIO.libraryLayout); } catch (_) {}
  wrRenderLibraryHome();
}
window.wrSetLibraryLayout = wrSetLibraryLayout;

function wrUpdateActiveReportName(val) {
  if (!WR_STUDIO.deck) return;
  WR_STUDIO.deck.name = String(val || "").trim() || `${WR_STUDIO.deck.coverTitle || "Weekly report"} (${WR_STUDIO.deck.reportDate || _wrTodayDotDate()})`;
  _wrScheduleAutoSave();
}
window.wrUpdateActiveReportName = wrUpdateActiveReportName;

function wrOpenReportById(repId, opts = {}) {
  WR_STUDIO._presentOverrideDeck = null;
  WR_STUDIO._presentOverrideOwner = "";
  const ownerKey = _wrActiveOwnerKey();
  if (WR_STUDIO.loadedOwnerKey !== ownerKey || !WR_STUDIO.library.length) {
    wrLoadLibrary();
  }
  let rep = WR_STUDIO.library.find(r => r.id === repId);
  if (!rep) {
    wrLoadLibrary(true);
    rep = WR_STUDIO.library.find(r => r.id === repId);
  }
  if (!rep) {
    if (typeof showToast === "function") showToast("Could not find that report — refreshing your library.", "warn");
    wrRenderLibraryHome();
    return;
  }
  WR_STUDIO.activeReportId = rep.id;
  WR_STUDIO.deck = rep;
  WR_STUDIO.activeSlideIndex = 0;
  WR_STUDIO.selectedBlockId = null;
  WR_STUDIO.undoStack = [];
  WR_STUDIO.redoStack = [];
  clearTimeout(WR_STUDIO.saveTimer);
  _wrMarkDeckClean(rep);
  // Hydrate full-resolution images from IndexedDB immediately on open (does NOT mark deck dirty!)
  wrHydrateDeckImagesFromIdb(rep, { reRender: true }).then((hydrated) => {
    if (hydrated && !WR_STUDIO._hasUserEdits && WR_STUDIO.deck && WR_STUDIO.deck.id === rep.id) {
      _wrMarkDeckClean(rep);
    }
  });

  if (opts.present) {
    wrOpenPresentModal(0);
    return;
  }
  WR_STUDIO.viewMode = "editor";
  wrStudioRender();
  window.scrollTo?.({ top: 0, behavior: "smooth" });
}
window.wrOpenReportById = wrOpenReportById;

function wrBackToLibraryHome() {
  clearTimeout(WR_STUDIO.saveTimer);
  if (WR_STUDIO.deck && WR_STUDIO.activeReportId && _wrHasDeckChanged(WR_STUDIO.deck)) {
    wrSaveDeck(false);
  }
  WR_STUDIO.viewMode = "home";
  wrStudioRender();
}
window.wrBackToLibraryHome = wrBackToLibraryHome;

function wrEditFromPresentModal() {
  document.getElementById("wr-present-modal")?.classList.remove("open");
  if (WR_STUDIO.deck) {
    WR_STUDIO.activeReportId = WR_STUDIO.deck.id;
    WR_STUDIO.activeSlideIndex = WR_STUDIO.presentIndex || 0;
    WR_STUDIO.viewMode = "editor";
    wrStudioRender();
  }
}
window.wrEditFromPresentModal = wrEditFromPresentModal;

function wrOpenReportMetaModal(mode = "create", repId = null) {
  const modal = document.getElementById("wr-report-meta-modal");
  if (!modal) return;
  wrLoadLibrary();
  const todayDot = _wrTodayDotDate();
  const existing = mode === "rename" ? WR_STUDIO.library.find(r => r.id === repId) : null;
  WR_STUDIO.metaModalState = { mode: existing ? "rename" : "create", repId: existing?.id || null };

  const titleEl = document.getElementById("wr-meta-modal-title");
  const btnEl = document.getElementById("wr-meta-confirm-btn");
  const starterWrap = document.getElementById("wr-meta-starter-wrap");
  const nameInp = document.getElementById("wr-meta-name");
  const presInp = document.getElementById("wr-meta-presenter");
  const dateInp = document.getElementById("wr-meta-date");
  const topicInp = document.getElementById("wr-meta-topic");
  const starterSel = document.getElementById("wr-meta-starter");

  if (existing) {
    if (titleEl) titleEl.textContent = "✎ Edit Report Details";
    if (btnEl) btnEl.textContent = "✔ Save Changes";
    if (starterWrap) starterWrap.style.display = "none";
    if (nameInp) nameInp.value = existing.name || "";
    if (presInp) presInp.value = existing.presenter || _wrDefaultPresenter();
    if (dateInp) dateInp.value = _wrDotToIsoDate(_wrDisplayReportDateDot(existing));
    if (topicInp) topicInp.value = (existing.coverTopics && existing.coverTopics[0]) || "";
  } else {
    if (titleEl) titleEl.textContent = "➕ Create New Weekly Report";
    if (btnEl) btnEl.textContent = "✔ Create & Open Studio";
    if (starterWrap) starterWrap.style.display = "";
    if (starterSel) starterSel.value = "clean";
    if (nameInp) nameInp.value = `Weekly Report — ${todayDot}`;
    if (presInp) presInp.value = _wrDefaultPresenter();
    if (dateInp) dateInp.value = _wrDotToIsoDate(todayDot);
    if (topicInp) topicInp.value = "";
  }

  modal.classList.add("open");
  setTimeout(() => { nameInp?.focus(); nameInp?.select(); }, 35);
}
window.wrOpenReportMetaModal = wrOpenReportMetaModal;

function wrCloseReportMetaModal() {
  document.getElementById("wr-report-meta-modal")?.classList.remove("open");
  WR_STUDIO.metaModalState = null;
}
window.wrCloseReportMetaModal = wrCloseReportMetaModal;

function wrConfirmReportMetaModal() {
  const st = WR_STUDIO.metaModalState || { mode: "create" };
  const nameVal = String(document.getElementById("wr-meta-name")?.value || "").trim();
  const presVal = String(document.getElementById("wr-meta-presenter")?.value || "").trim() || _wrDefaultPresenter();
  const dateIso = String(document.getElementById("wr-meta-date")?.value || "").trim();
  const dateDot = dateIso ? _wrNormalizeDateDot(dateIso) : _wrTodayDotDate();
  const topicVal = String(document.getElementById("wr-meta-topic")?.value || "").trim();
  const starter = document.getElementById("wr-meta-starter")?.value || "clean";
  const todayDot = _wrTodayDotDate();

  if (st.mode === "rename" && st.repId) {
    const rep = WR_STUDIO.library.find(r => r.id === st.repId);
    if (rep) {
      const nextName = nameVal || `${rep.coverTitle || "Weekly report"} (${dateDot})`;
      const dateChanged = dateDot !== (_wrDisplayReportDateDot(rep) || "");
      const nextAuto = dateChanged ? false : Boolean(rep.autoDate);
      const nextTopics = topicVal ? [topicVal, ...(rep.coverTopics || []).slice(1)] : (rep.coverTopics || []);
      const metaChanged =
        nextName !== (rep.name || "") ||
        presVal !== (rep.presenter || "") ||
        dateChanged ||
        JSON.stringify(nextTopics) !== JSON.stringify(rep.coverTopics || []);
      if (metaChanged) {
        const now = Date.now();
        rep.name = nextName;
        rep.presenter = presVal;
        rep.reportDate = dateDot;
        rep.autoDate = nextAuto;
        rep.coverTopics = nextTopics;
        rep.updatedAtMs = now;
        rep._savedAtMs = now;
        rep.lastUpdated = _wrKstDotDateFromMs(now);
        if (WR_STUDIO.deck && WR_STUDIO.deck.id === rep.id) _wrMarkDeckClean(rep);
        wrSaveLibrary(false);
        if (typeof showToast === "function") showToast(`✏️ Updated "${rep.name}"!`, "success");
      }
      wrCloseReportMetaModal();
      wrStudioRender();
    }
    return;
  }

  // Create new Weekly Report and open immediately in 16:9 Slide Studio
  const newRep = wrCreateDefaultDeck({
    name: nameVal || `Weekly Report — ${dateDot}`,
    presenter: presVal,
    reportDate: dateDot,
    autoDate: (dateDot === todayDot),
    coverTopics: topicVal ? [topicVal] : ["Janus MoSi2N2P2 monolayer with self-defects."]
  });
  WR_STUDIO.library.unshift(newRep);
  WR_STUDIO.activeReportId = newRep.id;
  WR_STUDIO.deck = newRep;
  WR_STUDIO.activeSlideIndex = 0;
  WR_STUDIO.selectedBlockId = null;
  WR_STUDIO.undoStack = [];
  WR_STUDIO.redoStack = [];
  WR_STUDIO.viewMode = "editor";
  wrCloseReportMetaModal();

  if (starter === "autofill") {
    wrAutoFillFromDb(false);
    if (topicVal) newRep.coverTopics = [topicVal];
  }
  _wrMarkDeckClean(newRep);
  wrSaveLibrary(false);
  wrStudioRender();
  if (typeof showToast === "function") showToast(`✨ Created "${newRep.name}" — ready to edit!`, "success");
}
window.wrConfirmReportMetaModal = wrConfirmReportMetaModal;

function wrDuplicateReportInLibrary(repId, openInEditor = false) {
  wrLoadLibrary();
  const src = WR_STUDIO.library.find(r => r.id === repId) || WR_STUDIO.deck;
  if (!src) return;
  const now = Date.now();
  const copy = _wrSanitizeDeck(JSON.parse(JSON.stringify(src)));
  copy.id = _wrUid("wr");
  copy.name = `${src.name || src.coverTitle || "Weekly Report"} (Copy)`;
  copy.pinned = false;
  copy.createdAtMs = now;
  copy.updatedAtMs = now;
  copy._savedAtMs = now;
  copy.lastUpdated = _wrKstDotDateFromMs(now);
  if (copy.autoDate) copy.reportDate = copy.lastUpdated;
  WR_STUDIO.library.unshift(copy);
  if (openInEditor) {
    WR_STUDIO.activeReportId = copy.id;
    WR_STUDIO.deck = copy;
    WR_STUDIO.viewMode = "editor";
    WR_STUDIO.activeSlideIndex = 0;
    WR_STUDIO.selectedBlockId = null;
    _wrMarkDeckClean(copy);
  }
  wrSaveLibrary(false);
  wrStudioRender();
  if (typeof showToast === "function") showToast(`⧉ Duplicated "${copy.name}"!`, "success");
}
window.wrDuplicateReportInLibrary = wrDuplicateReportInLibrary;

function wrTogglePinReport(repId) {
  wrLoadLibrary();
  const rep = WR_STUDIO.library.find(r => r.id === repId);
  if (!rep) return;
  rep.pinned = !rep.pinned;
  wrSaveLibrary(false);
  wrRenderLibraryHome();
}
window.wrTogglePinReport = wrTogglePinReport;

async function wrDeleteReportFromLibrary(repId) {
  wrLoadLibrary();
  const idx = WR_STUDIO.library.findIndex(r => r.id === repId);
  if (idx < 0) return;
  const rep = WR_STUDIO.library[idx];
  const ok = typeof confirmAction === "function"
    ? await confirmAction("Delete this Weekly Report permanently?", rep.name || rep.coverTitle)
    : window.confirm(`Delete Weekly Report "${rep.name || rep.coverTitle}"?`);
  if (!ok) return;
  WR_STUDIO.library.splice(idx, 1);
  if (WR_STUDIO.activeReportId === repId) {
    WR_STUDIO.activeReportId = null;
    WR_STUDIO.deck = WR_STUDIO.library[0] || null;
    WR_STUDIO.viewMode = "home";
  }
  wrSaveLibrary(false);
  wrStudioRender();
  if (typeof showToast === "function") showToast(`🗑️ Deleted "${rep.name || rep.coverTitle}".`, "info");
}
window.wrDeleteReportFromLibrary = wrDeleteReportFromLibrary;

async function wrExportReportPptxFromLibrary(repId) {
  wrLoadLibrary();
  const rep = WR_STUDIO.library.find(r => r.id === repId);
  if (!rep) return;
  const prevDeck = WR_STUDIO.deck;
  const prevId = WR_STUDIO.activeReportId;
  WR_STUDIO.deck = rep;
  WR_STUDIO.activeReportId = rep.id;
  try {
    await wrExportPptx({ fromLibrary: true });
  } finally {
    WR_STUDIO.deck = prevDeck;
    WR_STUDIO.activeReportId = prevId;
  }
}
window.wrExportReportPptxFromLibrary = wrExportReportPptxFromLibrary;

function _wrComputeReportStats(rep) {
  let figCount = 0, eqCount = 0, oleCount = 0;
  (rep.slides || []).forEach(sl => {
    (sl.blocks || []).forEach(b => {
      if (b.type === "image") { figCount++; if (b.originOle) oleCount++; }
      else if (b.type === "equation") eqCount++;
    });
  });
  return { slideCount: (rep.slides?.length || 0) + 1, figCount, eqCount, oleCount };
}

function wrRenderLibraryHome() {
  const host = document.getElementById("wr-lib-list-host");
  if (!host) return;
  wrLoadLibrary();

  const total = WR_STUDIO.library.length;
  const countPill = document.getElementById("wr-lib-count-pill");
  if (countPill) countPill.textContent = `${total} saved report${total === 1 ? "" : "s"}`;

  const gBtn = document.getElementById("wr-lib-layout-grid");
  const lBtn = document.getElementById("wr-lib-layout-list");
  if (gBtn) gBtn.classList.toggle("active", WR_STUDIO.libraryLayout !== "list");
  if (lBtn) lBtn.classList.toggle("active", WR_STUDIO.libraryLayout === "list");

  const sortSel = document.getElementById("wr-lib-sort");
  if (sortSel && sortSel.value !== WR_STUDIO.librarySort) sortSel.value = WR_STUDIO.librarySort;

  const q = String(WR_STUDIO.librarySearch || "").trim().toLowerCase();
  let items = WR_STUDIO.library.slice();
  if (q) {
    items = items.filter(r => {
      const hay = [
        r.name, r.coverTitle, r.presenter, r.reportDate,
        ...(r.coverTopics || []),
        ...(r.slides || []).map(s => s.title)
      ].join(" ").toLowerCase();
      return hay.includes(q);
    });
  }

  items.sort((a, b) => {
    if (Boolean(b.pinned) !== Boolean(a.pinned)) return b.pinned ? 1 : -1;
    if (WR_STUDIO.librarySort === "date_desc") {
      return String(b.reportDate || "").localeCompare(String(a.reportDate || "")) || (Number(b.updatedAtMs || 0) - Number(a.updatedAtMs || 0));
    }
    if (WR_STUDIO.librarySort === "name_asc") {
      return String(a.name || a.coverTitle || "").localeCompare(String(b.name || b.coverTitle || ""));
    }
    return Number(b.updatedAtMs || 0) - Number(a.updatedAtMs || 0);
  });

  if (total === 0) {
    host.innerHTML = `
      <div class="wr-lib-empty">
        <div class="wr-lib-empty-ico">📽️</div>
        <h3 class="wr-lib-empty-title">No Weekly Reports Saved Yet</h3>
        <p class="wr-lib-empty-desc">
          Start your first <strong>SKKU DOES 16:9 Weekly Report</strong> — paste OriginPro editable graphs, write visual PowerPoint equations, and export directly to <code>.pptx</code>.
        </p>
        <div style="display:flex; justify-content:center; gap:10px; flex-wrap:wrap; margin-top:14px;">
          <button type="button" class="btn btn-primary" onclick="wrOpenReportMetaModal('create')">➕ Create First Weekly Report</button>
          <label class="btn btn-outline" style="cursor:pointer; margin:0;">
            📂 Import Existing Backup (.json)
            <input type="file" accept=".json,application/json" style="display:none;" onchange="wrImportReportIntoLibrary(this)" />
          </label>
        </div>
      </div>
    `;
    wrRenderGroupOversightPanel();
    return;
  }

  if (items.length === 0) {
    host.innerHTML = `
      <div class="wr-lib-empty is-compact">
        <div style="font-size:24px; margin-bottom:6px;">🔍</div>
        <div style="font-weight:800; color:var(--text-main);">No reports match "${_wrEsc(WR_STUDIO.librarySearch)}"</div>
        <button type="button" class="btn btn-outline btn-sm" style="margin-top:10px;" onclick="document.getElementById('wr-lib-search').value=''; wrSetLibrarySearch('');">Clear Search</button>
      </div>
    `;
    return;
  }

  if (WR_STUDIO.libraryLayout === "list") {
    host.innerHTML = `
      <div class="wr-lib-list">
        ${items.map(rep => {
          const st = _wrComputeReportStats(rep);
          const topic = (wrGetCoverContentItems(rep)[0]?.text || rep.coverTopics?.[0] || "SKKU DOES Weekly Presentation");
          return `
            <div class="wr-lib-row ${rep.pinned ? "is-pinned" : ""}" onclick="wrOpenReportById('${rep.id}')">
              <div class="wr-lib-row-thumb">${wrRenderCoverSlideHtml(rep, { thumb: true })}</div>
              <div class="wr-lib-row-main">
                <div class="wr-lib-row-title">
                  ${rep.pinned ? `<span class="wr-pin-tag" title="Pinned">★</span>` : ""}
                  <span>${_wrEsc(rep.name || rep.coverTitle)}</span>
                </div>
                <div class="wr-lib-row-topic">${wrFormatScientificHtml(topic)}</div>
                <div class="wr-lib-row-meta">
                  <span>📅 ${_wrEsc(_wrDisplayReportDateDot(rep))}</span>
                  <span>📑 ${st.slideCount} slides</span>
                  ${st.eqCount ? `<span>∑ ${st.eqCount} eq</span>` : ""}
                  ${st.oleCount ? `<span class="wr-lib-ole-chip">🔗 ${st.oleCount} Origin OLE</span>` : ""}
                  <span>👤 ${_wrEsc(rep.presenter)}</span>
                  <span>🕒 Updated ${_wrFormatKstTimestamp(rep.updatedAtMs)}</span>
                </div>
              </div>
              <div class="wr-lib-row-acts" onclick="event.stopPropagation()">
                <button type="button" class="btn btn-primary btn-sm" onclick="wrOpenReportById('${rep.id}')">✏️ Open &amp; Edit</button>
                <button type="button" class="btn btn-outline btn-sm" onclick="wrOpenReportById('${rep.id}', { present: true })" title="Read full-screen 16:9 slideshow">👁️ Read</button>
                <button type="button" class="btn btn-outline btn-sm" onclick="wrExportReportPptxFromLibrary('${rep.id}')" title="Export PowerPoint (.pptx)">📥 .pptx</button>
                <button type="button" class="wr-lib-ico-btn ${rep.pinned ? "is-active" : ""}" onclick="wrTogglePinReport('${rep.id}')" title="${rep.pinned ? "Unpin" : "Pin to top"}">★</button>
                <button type="button" class="wr-lib-ico-btn" onclick="wrOpenReportMetaModal('rename', '${rep.id}')" title="Rename / Details">✎</button>
                <button type="button" class="wr-lib-ico-btn" onclick="wrDuplicateReportInLibrary('${rep.id}')" title="Duplicate report">⧉</button>
                <button type="button" class="wr-lib-ico-btn danger" onclick="wrDeleteReportFromLibrary('${rep.id}')" title="Delete report">🗑️</button>
              </div>
            </div>
          `;
        }).join("")}
      </div>
    `;
    wrRenderGroupOversightPanel();
    return;
  }

  host.innerHTML = `
    <div class="wr-lib-grid">
      ${items.map(rep => {
        const st = _wrComputeReportStats(rep);
        const topic = (wrGetCoverContentItems(rep)[0]?.text || rep.coverTopics?.[0] || "SKKU DOES Weekly Presentation");
        return `
          <article class="wr-lib-card ${rep.pinned ? "is-pinned" : ""}" onclick="wrOpenReportById('${rep.id}')">
            <div class="wr-lib-thumb-wrap">
              <div class="wr-lib-thumb-stage">${wrRenderCoverSlideHtml(rep, { thumb: true })}</div>
              <div class="wr-lib-thumb-badges">
                <span class="wr-lib-badge-date">📅 ${_wrEsc(_wrDisplayReportDateDot(rep))}</span>
                <span class="wr-lib-badge-slides">${st.slideCount} slides</span>
                ${st.oleCount ? `<span class="wr-lib-badge-ole">🔗 OLE</span>` : ""}
              </div>
              <div class="wr-lib-thumb-hover">
                <span class="wr-lib-open-cta">✏️ Open &amp; Edit Report</span>
              </div>
            </div>

            <div class="wr-lib-card-body">
              <div class="wr-lib-card-title" title="${_wrEsc(rep.name || rep.coverTitle)}">
                ${rep.pinned ? `<span class="wr-pin-tag" title="Pinned">★</span>` : ""}
                ${_wrEsc(rep.name || rep.coverTitle)}
              </div>
              <div class="wr-lib-card-topic">${wrFormatScientificHtml(topic)}</div>
              <div class="wr-lib-card-meta">
                <span>👤 ${_wrEsc(rep.presenter)}</span>
                <span>🕒 ${_wrFormatKstTimestamp(rep.updatedAtMs)}</span>
              </div>
            </div>

            <div class="wr-lib-card-actions" onclick="event.stopPropagation()">
              <div style="display:flex; gap:5px; align-items:center;">
                <button type="button" class="btn btn-primary btn-sm" style="padding:4px 9px; font-size:11.5px;" onclick="wrOpenReportById('${rep.id}')">✏️ Open</button>
                <button type="button" class="btn btn-outline btn-sm" style="padding:4px 8px; font-size:11.5px;" onclick="wrOpenReportById('${rep.id}', { present: true })" title="Read full-screen slideshow">👁️ Read</button>
                <button type="button" class="btn btn-outline btn-sm" style="padding:4px 8px; font-size:11.5px;" onclick="wrExportReportPptxFromLibrary('${rep.id}')" title="Export directly to PowerPoint (.pptx)">📥 .pptx</button>
              </div>
              <div style="display:flex; gap:3px; align-items:center;">
                <button type="button" class="wr-lib-ico-btn ${rep.pinned ? "is-active" : ""}" onclick="wrTogglePinReport('${rep.id}')" title="${rep.pinned ? "Unpin" : "Pin to top"}">★</button>
                <button type="button" class="wr-lib-ico-btn" onclick="wrOpenReportMetaModal('rename', '${rep.id}')" title="Rename / Details">✎</button>
                <button type="button" class="wr-lib-ico-btn" onclick="wrDuplicateReportInLibrary('${rep.id}')" title="Duplicate report">⧉</button>
                <button type="button" class="wr-lib-ico-btn danger" onclick="wrDeleteReportFromLibrary('${rep.id}')" title="Delete report">🗑️</button>
              </div>
            </div>
          </article>
        `;
      }).join("")}
    </div>
  `;
  wrRenderGroupOversightPanel();
}
window.wrRenderLibraryHome = wrRenderLibraryHome;

let _wrAdminMemberFilter = "ALL";

function _wrCollectMemberSavedDecks(userObj, adminDeckIds) {
  if (!userObj || !userObj.workspace) return [];
  const normEm = String(userObj.email || "").trim().toLowerCase();
  const out = [];
  const seen = new Set();
  const pushIfOwn = (raw) => {
    if (!raw || typeof raw !== "object") return;
    const itemOwner = String(raw.ownerEmail || "").trim().toLowerCase();
    if (itemOwner && itemOwner !== normEm) return;
    if (!itemOwner && raw.id && adminDeckIds.has(String(raw.id))) return;
    if (!itemOwner && String(raw.id || "").startsWith("wr_legacy_admin")) return;
    const clean = _wrSanitizeDeck(raw, raw.id || `wr_u_${normEm.slice(0, 8)}_${out.length}`);
    if (seen.has(clean.id)) return;
    seen.add(clean.id);
    out.push(clean);
  };
  if (Array.isArray(userObj.workspace.weeklyReports)) {
    userObj.workspace.weeklyReports.forEach(pushIfOwn);
  }
  if (userObj.workspace.weeklyReportDeck && out.length === 0) {
    pushIfOwn(userObj.workspace.weeklyReportDeck);
  }
  return out.sort((a, b) => Number(b.updatedAtMs || 0) - Number(a.updatedAtMs || 0));
}

function wrSetAdminMemberReportsFilter(emailVal) {
  _wrAdminMemberFilter = emailVal || "ALL";
  wrRenderGroupOversightPanel();
}
window.wrSetAdminMemberReportsFilter = wrSetAdminMemberReportsFilter;

function wrAdminPreviewMemberReport(userEmail, repId) {
  if (!_wrIsStrictAdmin()) return;
  const norm = String(userEmail || "").trim().toLowerCase();
  const u = window.STATE?.usersRegistry?.[norm];
  if (!u) return;
  const decks = _wrCollectMemberSavedDecks(u, _wrCollectAdminDeckIds());
  const target = decks.find(d => String(d.id) === String(repId));
  if (!target) {
    if (typeof showToast === "function") showToast("Member report not found.", "warn");
    return;
  }
  WR_STUDIO._presentOverrideDeck = target;
  WR_STUDIO._presentOverrideOwner = `${u.name || norm}`;
  wrOpenPresentModal(0);
}
window.wrAdminPreviewMemberReport = wrAdminPreviewMemberReport;

async function wrAdminExportMemberReportPptx(userEmail, repId) {
  if (!_wrIsStrictAdmin()) return;
  const norm = String(userEmail || "").trim().toLowerCase();
  const u = window.STATE?.usersRegistry?.[norm];
  if (!u) return;
  const decks = _wrCollectMemberSavedDecks(u, _wrCollectAdminDeckIds());
  const target = decks.find(d => String(d.id) === String(repId));
  if (!target) return;
  const prevDeck = WR_STUDIO.deck;
  const prevId = WR_STUDIO.activeReportId;
  WR_STUDIO.deck = target;
  WR_STUDIO.activeReportId = target.id;
  try {
    await wrExportPptx({ fromLibrary: true });
  } finally {
    WR_STUDIO.deck = prevDeck;
    WR_STUDIO.activeReportId = prevId;
  }
}
window.wrAdminExportMemberReportPptx = wrAdminExportMemberReportPptx;

function wrRenderGroupOversightPanel() {
  const host = document.getElementById("wr-group-review-host");
  if (!host) return;
  // STRICT PRIVACY RULE: Only Administrator can see other users' Weekly Reports!
  // Every personal user strictly sees ONLY their own Weekly Reports.
  if (!_wrIsStrictAdmin()) {
    host.innerHTML = "";
    return;
  }

  const rbac = window.UserRbacEngine;
  const adminEm = _wrAdminOwnerEmailKey();
  const adminDeckIds = _wrCollectAdminDeckIds();
  const allMembers = Object.values((window.STATE && window.STATE.usersRegistry) || {})
    .filter(u => u && String(u.email || "").trim().toLowerCase() !== adminEm)
    .sort((a, b) => String(a.name || a.email).localeCompare(String(b.name || b.email)));

  if (allMembers.length === 0) {
    host.innerHTML = "";
    return;
  }

  const memberBundles = allMembers.map(u => {
    const norm = String(u.email || "").trim().toLowerCase();
    const grps = typeof getGroupsForUserEmail === "function" ? getGroupsForUserEmail(norm) : [];
    const role = rbac ? rbac.resolveUserRole(u) : { label: u.academicRole || "Member", shortLabel: u.academicRole || "Member", color: "slate" };
    const cmp = rbac ? rbac.computeUserQuickCompliance(u, grps) : { status: "Pending", label: "Pending" };
    const decks = _wrCollectMemberSavedDecks(u, adminDeckIds);
    return { u, norm, grps, role, cmp, decks };
  });

  const totalMemberDecks = memberBundles.reduce((sum, b) => sum + b.decks.length, 0);
  const filteredBundles = _wrAdminMemberFilter === "ALL"
    ? memberBundles
    : memberBundles.filter(b => b.norm === _wrAdminMemberFilter);

  const deckRows = [];
  filteredBundles.forEach(b => {
    b.decks.forEach(rep => {
      const st = _wrComputeReportStats(rep);
      const topic = (wrGetCoverContentItems(rep)[0]?.text || rep.coverTopics?.[0] || "Weekly Report Presentation");
      deckRows.push(`
        <tr>
          <td>
            <div style="font-weight:700; color:var(--text-main);">${_wrEsc(rep.name || rep.coverTitle)}</div>
            <div style="font-size:11.2px; color:var(--text-muted); margin-top:2px;">${wrFormatScientificHtml(topic)}</div>
          </td>
          <td>
            <strong>${_wrEsc(b.u.name || b.norm)}</strong>
            <div style="font-size:11px; color:var(--text-muted);">${_wrEsc(b.norm)}</div>
          </td>
          <td><span class="badge badge-${_wrEsc(b.role.color || "slate")}" style="font-size:10.5px;">${_wrEsc(b.role.shortLabel || b.role.label)}</span></td>
          <td style="white-space:nowrap; font-size:12px;">📅 ${_wrEsc(_wrDisplayReportDateDot(rep))} · 📑 ${st.slideCount} slides</td>
          <td style="white-space:nowrap; font-size:11.5px; color:var(--text-secondary);">${_wrFormatKstTimestamp(rep.updatedAtMs)}</td>
          <td style="white-space:nowrap;">
            <div style="display:flex; gap:5px; align-items:center;">
              <button type="button" class="btn btn-primary btn-xs" onclick="wrAdminPreviewMemberReport('${_wrEsc(b.norm)}', '${_wrEsc(rep.id)}')" title="Read member's 16:9 presentation slides">👁️ Read</button>
              <button type="button" class="btn btn-outline btn-xs" onclick="wrAdminExportMemberReportPptx('${_wrEsc(b.norm)}', '${_wrEsc(rep.id)}')" title="Export member's report to .pptx">📥 .pptx</button>
              <button type="button" class="btn btn-outline btn-xs" onclick="openAdminUsersModal('${_wrEsc(b.norm)}')" title="Inspect user account">👤</button>
            </div>
          </td>
        </tr>
      `);
    });
  });

  const nameFreq = {};
  memberBundles.forEach(b => {
    const nm = String(b.u.name || b.norm).trim();
    nameFreq[nm] = (nameFreq[nm] || 0) + 1;
  });
  const memberSummaryPills = memberBundles.map(b => {
    const active = _wrAdminMemberFilter === b.norm;
    const nm = String(b.u.name || b.norm).trim();
    const labelTxt = nameFreq[nm] > 1 ? `${nm} (${b.norm.split("@")[0]})` : nm;
    return `<button type="button" class="btn ${active ? "btn-primary" : "btn-outline"} btn-xs" style="font-size:11px;" title="${_wrEsc(b.norm)}" onclick="wrSetAdminMemberReportsFilter('${_wrEsc(b.norm)}')">${_wrEsc(labelTxt)} (${b.decks.length})</button>`;
  }).join("");

  host.innerHTML = `
    <div style="background:var(--bg-card); border:1px solid var(--border-color); border-radius:12px; padding:14px 16px;">
      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:10px;">
        <div>
          <div style="font-weight:800; font-size:14.2px; color:var(--text-main);">
            👥 All Lab Members' Weekly Reports
            <span class="badge badge-rose" style="font-size:10.5px; margin-left:6px;">🔒 Admin Exclusive</span>
            <span class="badge badge-amber" style="font-size:10.5px; margin-left:4px;">${totalMemberDecks} saved deck${totalMemberDecks === 1 ? "" : "s"} · ${allMembers.length} member${allMembers.length === 1 ? "" : "s"}</span>
          </div>
          <div style="font-size:11.8px; color:var(--text-muted); margin-top:2px;">Each user sees strictly their own Weekly Reports. As Administrator, you can view and export presentations across all accounts here.</div>
        </div>
        <button type="button" class="btn btn-outline btn-xs" onclick="openAdminUsersModal()">👥 Open User Manager →</button>
      </div>

      <div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center; margin-bottom:10px;">
        <button type="button" class="btn ${_wrAdminMemberFilter === "ALL" ? "btn-primary" : "btn-outline"} btn-xs" style="font-size:11px;" onclick="wrSetAdminMemberReportsFilter('ALL')">All Members (${totalMemberDecks})</button>
        ${memberSummaryPills}
      </div>

      <div style="overflow-x:auto;">
        <table class="data-table" style="width:100%; font-size:12.4px;">
          <thead>
            <tr>
              <th>Weekly Report</th>
              <th>Author</th>
              <th>Role</th>
              <th>Date &amp; Slides</th>
              <th>Updated (KST)</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            ${deckRows.length > 0 ? deckRows.join("") : `<tr><td colspan="6" style="text-align:center; padding:20px; color:var(--text-muted);">No saved Weekly Report slide decks from ${_wrAdminMemberFilter === "ALL" ? "lab members" : "this member"} yet. When users create and save Weekly Reports in their accounts, they will appear here automatically.</td></tr>`}
          </tbody>
        </table>
      </div>
    </div>
  `;
}
window.wrRenderGroupOversightPanel = wrRenderGroupOversightPanel;

// ----------------------------------------------------------------------------
// Smart Automatic Layout & Free-Canvas Sizing Engine (Shared 1:1 HTML <-> PPTX)
// ----------------------------------------------------------------------------

function _wrClampRect(r) {
  const minW = 1.2, minH = 0.65;
  const maxRight = WR_SLIDE_W - 0.16, maxBot = 6.86;
  let w = Math.max(minW, Math.min(WR_SLIDE_W - 0.32, Number(r.w) || 5.5));
  let h = Math.max(minH, Math.min(6.36, Number(r.h) || 2.6));
  let x = Math.max(0.16, Math.min(maxRight - w, Number(r.x) || 0.28));
  let y = Math.max(0.48, Math.min(maxBot - h, Number(r.y) || 0.54));
  return {
    x: Math.round(x * 100) / 100,
    y: Math.round(y * 100) / 100,
    w: Math.round(w * 100) / 100,
    h: Math.round(h * 100) / 100
  };
}

function wrComputeBlockRects(slide) {
  const blocks = Array.isArray(slide?.blocks) ? slide.blocks : [];
  const n = blocks.length;
  if (!n) return [];

  const X0 = 0.28, Y0 = 0.54, W = 12.773, H = 6.24, GAP = 0.22;
  const layout = slide.layout || "auto";

  // FREE DRAG & RESIZE CANVAS MODE
  if (layout === "free") {
    return blocks.map((b, i) => {
      const def = b.rect && typeof b.rect.x === "number"
        ? _wrClampRect(b.rect)
        : _wrClampRect({
            x: 0.32 + (i % 2) * 6.3,
            y: 0.58 + Math.floor(i / 2) * 2.95,
            w: b.type === "equation" ? 7.8 : 6.0,
            h: b.type === "equation" ? 2.1 : (b.type === "callout" ? 1.85 : 2.8)
          });
      return { x: def.x, y: def.y, w: def.w, h: def.h, block: b };
    });
  }

  const makeGrid = (rowSizes, rowWeights = null) => {
    const rows = rowSizes.length;
    const totalH = H - GAP * (rows - 1);
    const weights = rowWeights || rowSizes.map(() => 1);
    const wSum = weights.reduce((a, b) => a + b, 0);
    const rects = [];
    let curY = Y0;
    let idx = 0;
    for (let r = 0; r < rows; r++) {
      const cols = rowSizes[r];
      const rh = totalH * (weights[r] / wSum);
      const cw = (W - GAP * (cols - 1)) / cols;
      for (let c = 0; c < cols && idx < n; c++) {
        rects.push({ x: X0 + c * (cw + GAP), y: curY, w: cw, h: rh, block: blocks[idx] });
        idx++;
      }
      curY += rh + GAP;
    }
    return rects;
  };

  if (n === 1) {
    if (blocks[0].type === "equation") {
      // Center single equation comfortably on slide
      const eqH = Math.min(4.6, Math.max(2.6, 2.2 + wrSplitDisplayEquations(blocks[0].tex).length * 0.85));
      return [{ x: X0 + 0.55, y: Y0 + (H - eqH) / 2, w: W - 1.1, h: eqH, block: blocks[0] }];
    }
    return [{ x: X0, y: Y0, w: W, h: H, block: blocks[0] }];
  }

  // Respect explicit full-width span blocks in auto mode
  const hasFullSpan = blocks.some(b => b.span === "full");
  if (hasFullSpan && layout === "auto") {
    const groups = [];
    let buf = [];
    blocks.forEach(b => {
      if (b.span === "full") {
        if (buf.length) { groups.push(buf); buf = []; }
        groups.push([b]);
      } else {
        buf.push(b);
        if (buf.length === 2) { groups.push(buf); buf = []; }
      }
    });
    if (buf.length) groups.push(buf);
    const rowWeights = groups.map(g =>
      g.length === 1 && (g[0].type === "callout" || g[0].type === "equation") ? 0.56 : 1
    );
    return makeGrid(groups.map(g => g.length), rowWeights);
  }

  if (layout === "top_bottom") {
    const weights = blocks.map(b => (b.type === "callout" || b.type === "equation") ? 0.56 : 1);
    return makeGrid(blocks.map(() => 1), weights);
  }

  if (layout === "two_col") {
    const rowSizes = [];
    for (let i = 0; i < n; i += 2) rowSizes.push(Math.min(2, n - i));
    return makeGrid(rowSizes);
  }

  if (layout === "three_col") {
    const rowSizes = [];
    for (let i = 0; i < n; i += 3) rowSizes.push(Math.min(3, n - i));
    return makeGrid(rowSizes);
  }

  const makeSplitTwoPane = (leftRatio, rightStacked = true) => {
    const wL = (W - GAP) * leftRatio;
    const wR = (W - GAP) - wL;
    if (n === 2) {
      return [
        { x: X0, y: Y0, w: wL, h: H, block: blocks[0] },
        { x: X0 + wL + GAP, y: Y0, w: wR, h: H, block: blocks[1] }
      ];
    }
    if (rightStacked) {
      const rightCount = n - 1;
      const rh = (H - GAP * (rightCount - 1)) / rightCount;
      const out = [{ x: X0, y: Y0, w: wL, h: H, block: blocks[0] }];
      for (let i = 1; i < n; i++) {
        out.push({ x: X0 + wL + GAP, y: Y0 + (i - 1) * (rh + GAP), w: wR, h: rh, block: blocks[i] });
      }
      return out;
    } else {
      const leftCount = n - 1;
      const lh = (H - GAP * (leftCount - 1)) / leftCount;
      const out = [];
      for (let i = 0; i < leftCount; i++) {
        out.push({ x: X0, y: Y0 + i * (lh + GAP), w: wL, h: lh, block: blocks[i] });
      }
      out.push({ x: X0 + wL + GAP, y: Y0, w: wR, h: H, block: blocks[n - 1] });
      return out;
    }
  };

  if (layout === "left_img_right_text" && n >= 2) return makeSplitTwoPane(0.56, true);
  if (layout === "left_text_right_img" && n >= 2) return makeSplitTwoPane(0.44, true);
  if (layout === "sidebar_35_65" && n >= 2) return makeSplitTwoPane(0.35, true);
  if (layout === "wide_65_35" && n >= 2) return makeSplitTwoPane(0.65, true);
  if (layout === "left_1_right_2" && n >= 2) return makeSplitTwoPane(0.54, true);
  if (layout === "left_2_right_1" && n >= 2) return makeSplitTwoPane(0.52, false);

  if (layout === "top_wide_2_bot" && n >= 2) {
    const topWeight = (blocks[0].type === "equation" || blocks[0].type === "callout") ? 0.62 : 0.95;
    if (n === 2) return makeGrid([1, 1], [topWeight, 1.05]);
    if (n <= 4) return makeGrid([1, n - 1], [topWeight, 1.15]);
    const mid = Math.ceil((n - 1) / 2);
    return makeGrid([1, mid, n - 1 - mid], [topWeight, 1, 1]);
  }

  if (layout === "grid") {
    if (n <= 4) return makeGrid(n === 2 ? [2] : (n === 3 ? [3] : [2, 2]));
    const topC = Math.ceil(n / 2);
    return makeGrid([topC, n - topC]);
  }

  // SMART AUTO LAYOUT
  if (n === 2) {
    const t0 = blocks[0].type, t1 = blocks[1].type;
    if (t0 === "callout" || t1 === "callout") {
      return makeGrid([1, 1], t0 === "callout" ? [0.36, 1] : [1, 0.36]);
    }
    if (t0 === "equation" || t1 === "equation") {
      // Equation stacked cleanly above/below table/bullets, or beside image
      if (t0 === "image" || t1 === "image") {
        const w0 = (W - GAP) * (t0 === "image" ? 0.52 : 0.48);
        return [
          { x: X0, y: Y0, w: w0, h: H, block: blocks[0] },
          { x: X0 + w0 + GAP, y: Y0, w: (W - GAP) - w0, h: H, block: blocks[1] }
        ];
      }
      return makeGrid([1, 1], t0 === "equation" ? [0.46, 1] : [1, 0.46]);
    }
    if ((t0 === "image" && t1 !== "image") || (t0 !== "image" && t1 === "image")) {
      const w0 = (W - GAP) * (t0 === "image" ? 0.56 : 0.44);
      const w1 = (W - GAP) - w0;
      return [
        { x: X0, y: Y0, w: w0, h: H, block: blocks[0] },
        { x: X0 + w0 + GAP, y: Y0, w: w1, h: H, block: blocks[1] }
      ];
    }
    if (t0 === "table" && t1 === "table") return makeGrid([1, 1]);
    return makeGrid([2]);
  }

  if (n === 3) {
    const imgCount = blocks.filter(b => b.type === "image").length;
    if (imgCount === 3) return makeGrid([3]);
    if (blocks[0].type === "equation") return makeGrid([1, 2], [0.48, 1.32]);
    if (blocks[2].type === "callout" || blocks[2].type === "equation") return makeGrid([2, 1], [1.4, 0.58]);
    if (blocks[0].type === "callout") return makeGrid([1, 2], [0.55, 1.45]);
    if (blocks[0].type !== "image" && blocks[1].type === "image" && blocks[2].type === "image") {
      const wL = (W - GAP) * 0.42, wR = (W - GAP) * 0.58, hHalf = (H - GAP) / 2;
      return [
        { x: X0, y: Y0, w: wL, h: H, block: blocks[0] },
        { x: X0 + wL + GAP, y: Y0, w: wR, h: hHalf, block: blocks[1] },
        { x: X0 + wL + GAP, y: Y0 + hHalf + GAP, w: wR, h: hHalf, block: blocks[2] }
      ];
    }
    return makeGrid([2, 1], [1.15, 0.85]);
  }

  if (n === 4) return makeGrid([2, 2]);
  if (n <= 6) return makeGrid([3, n - 3]);
  const c1 = Math.ceil(n / 2);
  return makeGrid([c1, n - c1]);
}

function wrFitImageRect(box, wPx, hPx, hasCaption, fitMode = "contain") {
  const pad = 0.06;
  const capH = hasCaption ? 0.34 : 0;
  const availW = Math.max(0.5, box.w - pad * 2);
  const availH = Math.max(0.5, box.h - pad * 2 - capH);
  if (fitMode === "cover") {
    return {
      x: box.x + pad,
      y: box.y + pad,
      w: availW,
      h: availH,
      capY: box.y + box.h - capH,
      capH,
      isCover: true
    };
  }
  const iw = Number(wPx) > 0 ? Number(wPx) : 16;
  const ih = Number(hPx) > 0 ? Number(hPx) : 9;
  const scale = Math.min(availW / iw, availH / ih);
  const rw = iw * scale;
  const rh = ih * scale;
  return {
    x: box.x + (box.w - rw) / 2,
    y: box.y + pad + (availH - rh) / 2,
    w: rw,
    h: rh,
    capY: box.y + box.h - capH,
    capH,
    isCover: false
  };
}

function wrAutoBulletFontPt(block, box) {
  if (Number(block.fontSize) > 0) return Number(block.fontSize);
  const items = Array.isArray(block.items) ? block.items : String(block.body || "").split(/\r?\n/).filter(Boolean);
  const totalChars = items.reduce((s, t) => s + String(t || "").length, 0);
  const linesEst = items.reduce((s, t) => s + Math.max(1, Math.ceil(String(t || "").length / Math.max(24, box.w * 7.8))), 0);
  const area = box.w * box.h;
  if (linesEst <= 6 && totalChars < 240 && area > 22) return 17;
  if (linesEst <= 10 && totalChars < 480 && area > 16) return 15;
  if (linesEst <= 15 && area > 12) return 13.5;
  return 12;
}

function wrAutoEqFontPt(block, box) {
  if (Number(block.fontSize) > 0) return Number(block.fontSize);
  const lines = wrSplitDisplayEquations(block.tex);
  const maxLen = Math.max(1, ...lines.map(l => l.length));
  if (box.w >= 10 && maxLen < 65 && lines.length <= 2) return 22;
  if (box.w >= 7.5 && maxLen < 95 && lines.length <= 2) return 19;
  if (box.w >= 5.5 && maxLen < 120) return 16.5;
  return 14.5;
}

function wrGetCoverContentItems(deck) {
  const topics = (deck.coverTopics || []).map(s => String(s || "").trim()).filter(Boolean);
  const out = [];
  if (topics.length) {
    topics.forEach(t => out.push({ text: t, level: 0 }));
    if (deck.autoSyncCoverOutline && deck.slides.length) {
      deck.slides.forEach(sl => {
        const title = String(sl.title || "").trim();
        if (title) out.push({ text: title, level: 1 });
      });
    }
  } else {
    deck.slides.forEach(sl => {
      const title = String(sl.title || "").trim();
      if (title) out.push({ text: title, level: 0 });
    });
  }
  return out;
}

// ----------------------------------------------------------------------------
// Visual 16:9 HTML Slide Renderer (Matches SKKU DOES PPTX 1:1)
// ----------------------------------------------------------------------------

function _pctX(v) { return `${((v / WR_SLIDE_W) * 100).toFixed(4)}%`; }
function _pctY(v) { return `${((v / WR_SLIDE_H) * 100).toFixed(4)}%`; }

function wrRenderCoverSlideHtml(deck, opts = {}) {
  const items = wrGetCoverContentItems(deck);
  const isThumb = Boolean(opts.thumb);
  const dateStr = _wrDisplayReportDateDot(deck);
  const updatedStr = _wrDisplayLastUpdatedDot(deck);
  const boxHeightIn = Math.min(5.15, Math.max(2.55, 0.85 + items.length * 0.44));

  return `
    <div class="wr-slide-inner wr-cover-slide ${isThumb ? "is-thumb" : ""}" style="background:${WR_TPL.coverBg};">
      <div class="wr-cover-left" style="width:${_pctX(4.835)}; background:${WR_TPL.limeGreen};">
        <div class="wr-cover-presenter" style="color:${WR_TPL.nameYellow};">${_wrEsc(deck.presenter)}</div>
        <div class="wr-cover-title" style="color:${WR_TPL.titleWhite};">
          ${_wrEsc(deck.coverTitle)}<br/>(${_wrEsc(dateStr)})
        </div>
      </div>

      <div class="wr-cover-right" style="left:${_pctX(4.835)}; width:${_pctX(WR_SLIDE_W - 4.835)};">
        <div class="wr-cover-content-hdr" style="top:${_pctY(0.72)};">Content:</div>
        <div class="wr-cover-content-box" style="left:2.0%; width:94.5%; top:${_pctY(1.129)}; min-height:${_pctY(boxHeightIn)}; border-color:${WR_TPL.limeGreen};">
          ${items.length ? items.map(it => `
            <div class="wr-cover-bullet ${it.level === 1 ? "is-sub" : ""}">
              <span class="wr-bullet-mark">${it.level === 1 ? "–" : "▪"}</span>
              <span>${wrFormatScientificHtml(it.text)}</span>
            </div>
          `).join("") : `<div class="wr-cover-bullet"><span class="wr-bullet-mark">▪</span><span style="opacity:0.5;">Add research topics or slides...</span></div>`}
        </div>

        <div class="wr-cover-footer">
          <div class="wr-cover-logos">
            <img src="${WR_LOGOS.emblem}" alt="SKKU" class="wr-logo-emblem" />
            <span class="wr-logo-vsep"></span>
            <img src="${WR_LOGOS.doesFull}" alt="SKKU DOES Department of Energy Science" class="wr-logo-does-full" />
          </div>
          <div class="wr-cover-meta-right">
            <div class="wr-cover-updated"><em>Last updated</em>: ${_wrEsc(updatedStr)}</div>
            <div class="wr-cover-hline"></div>
            <div class="wr-cover-pgnum">1</div>
          </div>
        </div>
      </div>
    </div>
  `;
}

function wrRenderContentBlockHtml(rect, slideIdx, isFreeMode, opts = {}) {
  const b = rect.block;
  const isThumb = Boolean(opts.thumb);
  const isPresent = Boolean(opts.present);
  const isSelected = !isThumb && !isPresent && WR_STUDIO.selectedBlockId === b.id;
  const stylePos = `left:${_pctX(rect.x)}; top:${_pctY(rect.y)}; width:${_pctX(rect.w)}; height:${_pctY(rect.h)};`;
  const frameCls = b.frame && b.frame !== "none" ? `wr-frame-${b.frame}` : "";

  let innerHtml = "";
  if (b.type === "image") {
    const hasCap = Boolean(String(b.caption || "").trim());
    const oleBadge = (!isThumb && !isPresent && b.originOle)
      ? `<div class="wr-ole-stage-badge">${b.originOle.kind === "native_ole"
          ? `⚡ Origin OLE · ${_wrEsc(b.originOle.progId || "Origin.Graph")}`
          : `📎 Origin · ${_wrEsc(String(b.originOle.fileName || "Source").slice(0, 26))}`}</div>`
      : "";
    const missingHtml = (!isThumb && !isPresent)
      ? `<div class="wr-blk-img-missing is-interactive" onclick="event.stopPropagation(); wrSelectBlock('${b.id}')">
           <div class="wr-img-miss-title">🖼️ Image placeholder</div>
           ${b._omittedLargeImg
             ? `<div class="wr-img-miss-note">Saved in an earlier version before HD Image Vault — paste or upload once to persist permanently.</div>`
             : `<div class="wr-img-miss-note">Press <kbd>Ctrl+V</kbd> or click below to insert figure</div>`}
           <div class="wr-img-miss-acts" onclick="event.stopPropagation()">
             <button type="button" class="wr-miss-btn is-primary" onclick="wrPasteIntoImageBlock(${slideIdx}, '${b.id}')">📋 Paste Here</button>
             <label class="wr-miss-btn">
               📂 Upload
               <input type="file" accept="image/*,.svg,.bmp,.png,.jpg,.jpeg,.webp" style="display:none;" onchange="wrReplaceImageBlock(${slideIdx}, '${b.id}', this)" />
             </label>
           </div>
         </div>`
      : `<div class="wr-blk-img-missing">🖼️ Image placeholder</div>`;
    innerHtml = `
      <div class="wr-blk-img-wrap ${hasCap ? "has-cap" : ""} ${frameCls}">
        ${oleBadge}
        ${b.src
          ? `<img src="${b.src}" alt="${_wrEsc(b.caption || "Figure")}" class="wr-blk-img ${b.fitMode === "cover" ? "is-cover" : ""}" draggable="false" />`
          : missingHtml}
        ${hasCap ? `<div class="wr-blk-img-cap">${wrFormatScientificHtml(b.caption)}</div>` : ""}
      </div>
    `;
  } else if (b.type === "equation") {
    const eqPt = wrAutoEqFontPt(b, rect);
    const eqLines = wrSplitDisplayEquations(b.tex || "E = mc^2");
    const boxStyle = b.eqStyle || "green";
    const align = b.align || "center";
    const tagStr = String(b.eqNumber || "").trim();
    innerHtml = `
      <div class="wr-blk-eq-card eq-style-${boxStyle}" style="--wr-eq-pt:${eqPt};">
        ${b.heading ? `<div class="wr-blk-heading" style="margin-bottom:0.35cqw;">${wrFormatScientificHtml(b.heading)}</div>` : ""}
        <div class="wr-eq-stage-row align-${align}">
          <div class="wr-eq-math-wrap">
            ${eqLines.map(line => `<div class="wr-eq-line">${wrRenderLatexHtml(line, true)}</div>`).join("")}
          </div>
          ${tagStr ? `<div class="wr-eq-tag">(${_wrEsc(tagStr.replace(/^\(|\)$/g, ""))})</div>` : ""}
        </div>
        ${b.legend ? `<div class="wr-eq-legend">${wrFormatScientificHtml(b.legend)}</div>` : ""}
      </div>
    `;
  } else if (b.type === "text") {
    const pt = wrAutoBulletFontPt(b, rect);
    const align = b.align || "left";
    const lh = Number(b.lineSpacing) || 1.38;
    const vaCls = b.valign === "middle" ? "va-middle" : (b.valign === "bottom" ? "va-bottom" : "va-top");
    const lines = String(b.body || "").split(/\r?\n/);
    innerHtml = `
      <div class="wr-blk-text-box wr-blk-rich-text ${vaCls} ${frameCls}" style="--wr-pt:${pt}; --wr-lh:${lh}; text-align:${align};">
        ${b.heading ? `<div class="wr-blk-heading">${wrFormatScientificHtml(b.heading)}</div>` : ""}
        <div class="wr-blk-paragraphs wr-rich-lines">
          ${wrRenderRichLinesHtml(lines, { listStyle: "none" })}
        </div>
      </div>
    `;
  } else if (b.type === "bullets") {
    const pt = wrAutoBulletFontPt(b, rect);
    const align = b.align || "left";
    const lh = Number(b.lineSpacing) || 1.38;
    const vaCls = b.valign === "middle" ? "va-middle" : (b.valign === "bottom" ? "va-bottom" : "va-top");
    const items = Array.isArray(b.items) ? b.items : [];
    const listStyle = b.listStyle || "square";
    innerHtml = `
      <div class="wr-blk-text-box ${vaCls} ${frameCls}" style="--wr-pt:${pt}; --wr-lh:${lh}; text-align:${align};">
        ${b.heading ? `<div class="wr-blk-heading">${wrFormatScientificHtml(b.heading)}</div>` : ""}
        <div class="wr-blk-bullets-list wr-rich-lines">
          ${wrRenderRichLinesHtml(items, { listStyle })}
        </div>
      </div>
    `;
  } else if (b.type === "table") {
    const headers = Array.isArray(b.headers) ? b.headers : [];
    const rows = Array.isArray(b.rows) ? b.rows : [];
    const tPt = Number(b.fontSize) > 0 ? Number(b.fontSize) : 11.5;
    innerHtml = `
      <div class="wr-blk-table-box ${frameCls}" style="--wr-tbl-pt:${tPt};">
        ${b.heading ? `<div class="wr-blk-heading">${wrFormatScientificHtml(b.heading)}</div>` : ""}
        <table class="wr-blk-table">
          ${headers.length ? `<thead><tr>${headers.map(h => `<th>${wrFormatScientificHtml(h)}</th>`).join("")}</tr></thead>` : ""}
          <tbody>
            ${rows.map(r => `<tr>${(Array.isArray(r) ? r : []).map(c => `<td>${wrFormatScientificHtml(c)}</td>`).join("")}</tr>`).join("")}
          </tbody>
        </table>
      </div>
    `;
  } else if (b.type === "callout") {
    const acc = b.accent || "green";
    const pt = Number(b.fontSize) > 0 ? Number(b.fontSize) : 13;
    const lh = Number(b.lineSpacing) || 1.38;
    const vaCls = b.valign === "middle" ? "va-middle" : (b.valign === "bottom" ? "va-bottom" : "va-top");
    const lines = String(b.body || "").split(/\r?\n/);
    innerHtml = `
      <div class="wr-blk-callout acc-${acc} ${vaCls}" style="--wr-call-pt:${pt}; --wr-lh:${lh}; text-align:${b.align || "left"};">
        ${b.heading ? `<div class="wr-blk-callout-hdr">${wrFormatScientificHtml(b.heading)}</div>` : ""}
        <div class="wr-blk-callout-body wr-rich-lines">${wrRenderRichLinesHtml(lines, { listStyle: "none" })}</div>
      </div>
    `;
  }

  const controlsHtml = (!isThumb && !isPresent) ? `
    <div class="wr-blk-quickbar" onclick="event.stopPropagation()" onpointerdown="event.stopPropagation()">
      ${isFreeMode
        ? `<button type="button" class="wr-drag-grip" title="Drag to move block" onpointerdown="wrStartBlockDrag(event, ${slideIdx}, '${b.id}', 'move')">⋮⋮ Move</button>
           ${b.type === "image" && b.src ? `<button type="button" title="Snap box to exact image aspect ratio" onclick="wrArrangeSlideObjects(${slideIdx}, 'fit_aspect', '${b.id}')">📐</button>` : ""}
           <button type="button" title="Bring to front" onclick="wrReorderBlockLayer(${slideIdx}, '${b.id}', 'front')">⬆</button>
           <button type="button" title="Send to back" onclick="wrReorderBlockLayer(${slideIdx}, '${b.id}', 'back')">⬇</button>`
        : `<button type="button" title="Move left / earlier" onclick="wrMoveBlock(${slideIdx}, '${b.id}', -1)">←</button>
           <button type="button" title="Move right / later" onclick="wrMoveBlock(${slideIdx}, '${b.id}', 1)">→</button>
           <button type="button" title="Toggle Auto vs Full-Width Span" onclick="wrToggleBlockSpan(${slideIdx}, '${b.id}')">${b.span === "full" ? "◧ Auto" : "▭ Full"}</button>
           <button type="button" title="Unlock Free Size & Drag for this slide" onclick="wrUnlockFreeAndSelect(${slideIdx}, '${b.id}')">🎯 Free</button>`}
      ${b.type === "equation" ? `<button type="button" title="Open Equation Composer" onclick="wrOpenEquationModal({ mode:'block', slideIdx:${slideIdx}, blkId:'${b.id}' })">∑ Edit</button>` : ""}
      <button type="button" title="Duplicate block" onclick="wrDuplicateBlock(${slideIdx}, '${b.id}')">⧉</button>
      <button type="button" title="Delete block" class="danger" onclick="wrDeleteBlock(${slideIdx}, '${b.id}')">✕</button>
    </div>
    ${isFreeMode ? `
      <div class="wr-resize-handle is-corner is-nw" title="Resize top-left corner" onpointerdown="wrStartBlockDrag(event, ${slideIdx}, '${b.id}', 'nw')"></div>
      <div class="wr-resize-handle is-edge is-n" title="Resize top edge" onpointerdown="wrStartBlockDrag(event, ${slideIdx}, '${b.id}', 'n')"></div>
      <div class="wr-resize-handle is-corner is-ne" title="Resize top-right corner" onpointerdown="wrStartBlockDrag(event, ${slideIdx}, '${b.id}', 'ne')"></div>
      <div class="wr-resize-handle is-edge is-e" title="Resize right edge" onpointerdown="wrStartBlockDrag(event, ${slideIdx}, '${b.id}', 'e')"></div>
      <div class="wr-resize-handle is-corner is-se" title="Resize bottom-right corner" onpointerdown="wrStartBlockDrag(event, ${slideIdx}, '${b.id}', 'se')"></div>
      <div class="wr-resize-handle is-edge is-s" title="Resize bottom edge" onpointerdown="wrStartBlockDrag(event, ${slideIdx}, '${b.id}', 's')"></div>
      <div class="wr-resize-handle is-corner is-sw" title="Resize bottom-left corner" onpointerdown="wrStartBlockDrag(event, ${slideIdx}, '${b.id}', 'sw')"></div>
      <div class="wr-resize-handle is-edge is-w" title="Resize left edge" onpointerdown="wrStartBlockDrag(event, ${slideIdx}, '${b.id}', 'w')"></div>
    ` : ""}
  ` : "";

  const dblClickAttr = (!isThumb && !isPresent)
    ? (b.type === "equation"
        ? `ondblclick="event.stopPropagation(); wrOpenEquationModal({ mode:'block', slideIdx:${slideIdx}, blkId:'${b.id}' })"`
        : `ondblclick="event.stopPropagation(); wrFocusSelectedBlockEditor('${b.id}')"`)
    : "";

  const bodyDragAttr = (!isThumb && !isPresent && isFreeMode)
    ? `onpointerdown="wrStartBlockBodyDrag(event, ${slideIdx}, '${b.id}')"`
    : "";

  return `
    <div class="wr-blk-slot ${isSelected ? "is-selected" : ""} ${isFreeMode ? "is-free-mode" : ""}"
      data-blk-id="${b.id}" style="${stylePos}"
      ${bodyDragAttr}
      ${(!isThumb && !isPresent) ? `onclick="event.stopPropagation(); wrSelectBlock('${b.id}')" ${dblClickAttr}` : ""}>
      ${controlsHtml}
      ${innerHtml}
    </div>
  `;
}

function wrRenderContentSlideHtml(slide, slideNum, slideIdx, opts = {}) {
  const isThumb = Boolean(opts.thumb);
  const isPresent = Boolean(opts.present);
  const isFree = slide.layout === "free";
  const rects = wrComputeBlockRects(slide);

  return `
    <div class="wr-slide-inner wr-content-slide ${isThumb ? "is-thumb" : ""} ${isFree ? "is-free-canvas" : ""}"
      ${(!isThumb && !isPresent) ? `onclick="wrSelectBlock(null)"` : ""}>
      <div class="wr-content-hdr" style="height:${_pctY(0.357)}; background:${WR_TPL.headerGreen};">
        <span class="wr-content-hdr-title">${wrFormatScientificHtml(slide.title || `Slide ${slideNum}`)}</span>
      </div>
      <div class="wr-content-gold" style="top:${_pctY(0.357)}; height:${_pctY(0.042)}; background:${WR_TPL.goldBar};"></div>

      <div class="wr-content-body">
        ${rects.length ? rects.map(r => wrRenderContentBlockHtml(r, slideIdx, isFree, opts)).join("") : (
          (!isThumb && !isPresent) ? `
            <div class="wr-slide-empty-drop">
              <div style="font-size:24px; margin-bottom:6px;">🖼️ ∑ 📝 📄 📊</div>
              <div style="font-weight:800; font-size:13.5px; color:#196B24;">Click a button above to add Figures, Equations, Bullets, Text or Tables — or press <kbd>Ctrl+V</kbd> to paste images</div>
              <div style="font-size:11.8px; color:#64748b; margin-top:4px;">Supports native PowerPoint editable equations (OMML), inline <code>$...$</code> formulas &amp; Free Drag/Resize mode.</div>
            </div>
          ` : ""
        )}
      </div>

      <div class="wr-content-footer">
        <img src="${WR_LOGOS.emblem}" alt="SKKU" class="wr-cf-emblem" />
        <div class="wr-cf-line-wrap">
          <div class="wr-cf-hline"></div>
          <div class="wr-cf-pgnum">${slideNum}</div>
        </div>
        <img src="${WR_LOGOS.doesShort}" alt="SKKU DOES" class="wr-cf-does" />
      </div>
    </div>
  `;
}

// ----------------------------------------------------------------------------
// Tidy Tools Dropdown, Dual-Mode (Visual <-> Code) Switch & MathLive / Visual RTE
// ----------------------------------------------------------------------------

function wrToggleToolsMenu(ev) {
  if (ev) ev.stopPropagation();
  document.getElementById("wr-tools-dropdown")?.classList.toggle("open");
}
window.wrToggleToolsMenu = wrToggleToolsMenu;

function wrCloseToolsMenu() {
  document.getElementById("wr-tools-dropdown")?.classList.remove("open");
}
window.wrCloseToolsMenu = wrCloseToolsMenu;

document.addEventListener("click", (ev) => {
  const wrap = document.getElementById("wr-tools-menu-wrap");
  if (wrap && !wrap.contains(ev.target)) wrCloseToolsMenu();
});

function wrSetEditorMode(mode) {
  WR_STUDIO.editorMode = mode === "code" ? "code" : "visual";
  try { localStorage.setItem("wr_editor_mode_pref", WR_STUDIO.editorMode); } catch (_) {}
  wrStudioRender();
}
window.wrSetEditorMode = wrSetEditorMode;

function _wrModeSwitchHtml(curMode = WR_STUDIO.editorMode) {
  return `
    <div class="wr-mode-switch" role="group" aria-label="Editor Mode" title="Switch between PowerPoint-style Visual editing and LaTeX/Markdown Code">
      <button type="button" class="${curMode === "visual" ? "active" : ""}" onclick="wrSetEditorMode('visual')">👁️ Visual</button>
      <button type="button" class="${curMode === "code" ? "active" : ""}" onclick="wrSetEditorMode('code')">&lt;/&gt; Code</button>
    </div>
  `;
}

// Convert multi-line equation <-> MathLive gathered syntax seamlessly
function _wrTexForMathField(tex) {
  const clean = String(tex || "").trim();
  if (!clean) return "";
  const lines = wrSplitDisplayEquations(clean);
  if (lines.length > 1) return `\\begin{gathered} ${lines.join(" \\\\ ")} \\end{gathered}`;
  return clean;
}

function _wrTexFromMathField(val) {
  let s = String(val || "").replace(/\\placeholder\{[^}]*\}/g, "").trim();
  const gm = s.match(/^\\begin\{gathered\}([\s\S]*)\\end\{gathered\}$/);
  if (gm) s = gm[1].trim();
  return s;
}

function _wrMountMathField(hostId, initTex, onChangeCb) {
  const host = document.getElementById(hostId);
  if (!host) return null;
  host.innerHTML = `<math-field id="${hostId}-mf" class="wr-mathfield"></math-field>`;
  const mf = host.querySelector("math-field");
  if (!mf) return null;

  const configure = () => {
    try {
      mf.mathVirtualKeyboardPolicy = "manual";
      mf.smartFence = true;
      mf.smartSuperscript = true;
      if ("menuItems" in mf) mf.menuItems = [];
      const targetVal = _wrTexForMathField(initTex);
      if (mf.value !== targetVal) mf.value = targetVal;
    } catch (_) {}
  };

  configure();
  if (window.customElements && !window.customElements.get("math-field")) {
    window.customElements.whenDefined("math-field").then(configure).catch(() => {});
  }

  mf.addEventListener("input", () => {
    const clean = _wrTexFromMathField(mf.value);
    if (typeof onChangeCb === "function") onChangeCb(clean);
  });
  return mf;
}

// Render markup line -> Visual PowerPoint-style editable HTML (clickable KaTeX chips + real bold/italic/sub/sup)
function _wrMakeVisMathChipHtml(tex) {
  const clean = String(tex || "").trim();
  return `<span class="wr-vis-math" contenteditable="false" data-tex="${_wrEsc(clean)}" title="Click to edit formula visually">${wrRenderLatexHtml(clean, false)}</span>`;
}

function _wrCssColorToHex(raw) {
  const s = String(raw || "").trim();
  if (!s) return "";
  if (/^#[0-9a-fA-F]{6}$/.test(s)) return s.toUpperCase();
  if (/^#[0-9a-fA-F]{3}$/.test(s)) {
    return `#${s[1]}${s[1]}${s[2]}${s[2]}${s[3]}${s[3]}`.toUpperCase();
  }
  const m = s.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
  if (m) {
    const h = (n) => Math.max(0, Math.min(255, Number(n))).toString(16).padStart(2, "0");
    return `#${h(m[1])}${h(m[2])}${h(m[3])}`.toUpperCase();
  }
  return "";
}

function _wrMarkupLineToVisualHtml(line) {
  const src = String(line ?? "");
  if (!src) return "";
  return wrParseRichSegments(src).map(seg => {
    let out = "";
    if (seg.kind === "math") {
      out = _wrMakeVisMathChipHtml(seg.tex);
    } else {
      // Distinguish explicit _{...}/^{...} from auto-detected chemical formula subscripts so Code stays clean!
      const raw = seg.text;
      const tokenRe = /_\{([^}]+)\}|\^\{([^}]+)\}|_([A-Za-z0-9+\-]+)|\^([0-9+\-]+)|(\b(?:[A-Z][a-z]?\d*){2,}\b|\b[A-Z][a-z]?\d+(?:[A-Z][a-z]?\d*)*\b)/g;
      let last = 0, m;
      while ((m = tokenRe.exec(raw)) !== null) {
        if (m.index > last) out += _wrEsc(raw.slice(last, m.index));
        if (m[1] !== undefined) out += `<sub>${_wrEsc(m[1])}</sub>`;
        else if (m[2] !== undefined) out += `<sup>${_wrEsc(m[2])}</sup>`;
        else if (m[3] !== undefined) out += `<sub>${_wrEsc(m[3])}</sub>`;
        else if (m[4] !== undefined) out += `<sup>${_wrEsc(m[4])}</sup>`;
        else if (m[5] !== undefined) {
          const tok = m[5];
          const isCode = /^(HSE06|PBE0|SCAN|GGA|LDA|VASP|CASTEP|DFT|SOC|XRD|MAE|DOS|PDOS|AIMD|KST|GMT|SKKU|DOES|D2|D3|D4|L\d+|CD\d+|P\d[a-z0-9]*|SG\d+|2D|3D|1H|1T|2H)$/i.test(tok);
          if (!isCode && /[A-Z][a-z]?\d/.test(tok)) {
            out += tok.replace(/([A-Za-z]+)|(\d+)/g, (_, a, d) => a ? _wrEsc(a) : `<sub data-auto="1">${_wrEsc(d)}</sub>`);
          } else {
            out += _wrEsc(tok);
          }
        }
        last = tokenRe.lastIndex;
      }
      if (last < raw.length) out += _wrEsc(raw.slice(last));
    }
    if (seg.bold) out = `<strong>${out}</strong>`;
    if (seg.italic) out = `<em>${out}</em>`;
    if (seg.underline) out = `<u>${out}</u>`;
    if (seg.strike) out = `<s>${out}</s>`;
    if (seg.highlight) out = `<mark class="wr-hl">${out}</mark>`;
    if (seg.color) out = `<span style="color:${_wrEsc(seg.color)};">${out}</span>`;
    return out;
  }).join("");
}

function _wrLineKindAttr(trimmedLine) {
  if (/^\[(x|X| )\]\s+/.test(trimmedLine)) return ' data-line-kind="check"';
  if (/^\d+[.)]\s+/.test(trimmedLine)) return ' data-line-kind="number"';
  if (/^(?:[-*•▪–]|◦)\s+/.test(trimmedLine)) return ' data-line-kind="bullet"';
  return "";
}

function wrMarkupToVisualEditorHtml(text, isMultiline = true) {
  const s = String(text ?? "");
  if (!isMultiline) return _wrMarkupLineToVisualHtml(s);
  const lines = s.split(/\r?\n/);
  if (!lines.length || (lines.length === 1 && !lines[0])) return "";
  return lines.map(l => {
    const leadMatch = l.match(/^([ \t]+)/);
    const leadStr = leadMatch ? leadMatch[1].replace(/\t/g, "  ") : "";
    const indent = Math.min(3, Math.floor(leadStr.length / 2));
    const body = l.slice(leadMatch ? leadMatch[0].length : 0);
    const indAttr = indent > 0 ? ` data-indent="${indent}"` : "";
    const kindAttr = _wrLineKindAttr(body);
    return `<div${indAttr}${kindAttr}>${_wrMarkupLineToVisualHtml(body) || "<br>"}</div>`;
  }).join("");
}

// Serialize PowerPoint-style Visual contenteditable DOM back to exact lossless markup
function wrSerializeVisualEditor(el, isMultiline = true) {
  if (!el) return "";
  const DEFAULT_COLORS = new Set(["#111827", "#000000", "#1F2937", "#231914"]);

  const walkInline = (node) => {
    if (!node) return "";
    if (node.nodeType === 3) {
      return String(node.nodeValue || "").replace(/\u200B/g, "").replace(/\u00A0/g, " ");
    }
    if (node.nodeType !== 1) return "";
    if (node.classList?.contains("wr-vis-math")) {
      const tex = (node.dataset.tex || "").trim();
      return tex ? `$${tex}$` : "";
    }
    const tag = node.tagName.toUpperCase();
    if (tag === "BR") return isMultiline ? "\n" : " ";
    let res = Array.from(node.childNodes).map(walkInline).join("");
    if (tag === "SUB") {
      if (node.dataset?.auto === "1") return res;
      return res ? `_{${res}}` : "";
    }
    if (tag === "SUP") return res ? `^{${res}}` : "";

    const st = node.style || {};
    const dec = String(st.textDecoration || st.textDecorationLine || "").toLowerCase();
    if (tag === "STRONG" || tag === "B" || st.fontWeight === "bold" || Number(st.fontWeight) >= 600) {
      if (res.trim()) res = `**${res}**`;
    }
    if (tag === "EM" || tag === "I" || st.fontStyle === "italic") {
      if (res.trim()) res = `*${res}*`;
    }
    if (tag === "U" || dec.includes("underline")) {
      if (res.trim()) res = `__${res}__`;
    }
    if (tag === "S" || tag === "STRIKE" || tag === "DEL" || dec.includes("line-through")) {
      if (res.trim()) res = `~~${res}~~`;
    }
    if (tag === "MARK" || (st.backgroundColor && !/transparent|rgba\(0,\s*0,\s*0,\s*0\)/i.test(st.backgroundColor))) {
      if (res.trim()) res = `==${res}==`;
    }
    const rawCol = tag === "FONT" ? node.getAttribute("color") : st.color;
    const hexCol = _wrCssColorToHex(rawCol);
    if (hexCol && !DEFAULT_COLORS.has(hexCol) && res.trim()) {
      res = `{c:${hexCol}}${res}{/c}`;
    }
    return res;
  };

  if (!isMultiline) {
    return Array.from(el.childNodes).map(walkInline).join("").replace(/\s+/g, " ").trim();
  }

  const lines = [];
  let inlineBuf = "";
  const flushBuf = () => {
    if (inlineBuf !== "") { lines.push(inlineBuf); inlineBuf = ""; }
  };
  Array.from(el.childNodes).forEach(child => {
    if (child.nodeType === 1 && /^(DIV|P|LI)$/.test(child.tagName.toUpperCase())) {
      flushBuf();
      const onlyBr = child.childNodes.length === 1 && child.firstChild.tagName === "BR";
      if (onlyBr) lines.push("");
      else {
        const indent = Math.max(0, Math.min(3, Number(child.dataset?.indent || 0)));
        const prefix = indent > 0 ? "  ".repeat(indent) : "";
        const lineStr = Array.from(child.childNodes).map(walkInline).join("").replace(/\n+$/, "");
        lines.push(prefix + lineStr);
      }
    } else if (child.nodeType === 1 && child.tagName.toUpperCase() === "BR") {
      flushBuf();
      lines.push("");
    } else {
      inlineBuf += walkInline(child);
    }
  });
  flushBuf();
  return lines.join("\n").replace(/\n{3,}/g, "\n\n").trimEnd();
}

function wrHandleVisualEditorClick(ev, hostId) {
  const chip = ev.target?.closest?.(".wr-vis-math");
  if (chip) {
    ev.preventDefault();
    ev.stopPropagation();
    wrOpenEquationModal({ mode: "inline", targetId: hostId, chipEl: chip });
  }
}
window.wrHandleVisualEditorClick = wrHandleVisualEditorClick;

function wrSaveVisualRange(elId) {
  const el = document.getElementById(elId);
  const sel = window.getSelection?.();
  if (!el || !sel || sel.rangeCount === 0) return;
  const rng = sel.getRangeAt(0);
  if (el.contains(rng.commonAncestorContainer)) {
    WR_STUDIO.savedVisRange = { elId, range: rng.cloneRange() };
  }
}
window.wrSaveVisualRange = wrSaveVisualRange;

function _wrCloseFmtPopovers() {
  document.querySelectorAll(".wr-fmt-pop.open").forEach(p => p.classList.remove("open"));
}

function wrToggleFmtPopover(ev, popId) {
  if (ev) { ev.preventDefault(); ev.stopPropagation(); }
  const pop = document.getElementById(popId);
  if (!pop) return;
  const wasOpen = pop.classList.contains("open");
  _wrCloseFmtPopovers();
  if (!wasOpen) pop.classList.add("open");
}
window.wrToggleFmtPopover = wrToggleFmtPopover;

document.addEventListener("click", (ev) => {
  if (!ev.target?.closest?.(".wr-fmt-pop-wrap")) _wrCloseFmtPopovers();
});

// Transform a batch of markup lines for bullet / numbered / checklist / indent / outdent cleanly
function _wrTransformLinesMarkup(lines, cmd) {
  const stripPrefix = (s) => s.replace(/^(?:\[(?:x|X| )\]\s+|\d+[.)]\s+|(?:[-*•▪–]|◦)\s+)/, "");
  const splitIndent = (s) => {
    const m = String(s || "").match(/^([ \t]*)/);
    const sp = (m ? m[1] : "").replace(/\t/g, "  ");
    const indent = Math.min(3, Math.floor(sp.length / 2));
    return { indent, rest: String(s || "").slice(m ? m[0].length : 0) };
  };

  if (cmd === "indent") {
    return lines.map(l => {
      const { indent, rest } = splitIndent(l);
      return "  ".repeat(Math.min(3, indent + 1)) + rest;
    });
  }
  if (cmd === "outdent") {
    return lines.map(l => {
      const { indent, rest } = splitIndent(l);
      return "  ".repeat(Math.max(0, indent - 1)) + rest;
    });
  }

  const nonEmpty = lines.filter(l => l.trim().length > 0);
  if (cmd === "bullet") {
    const allBullet = nonEmpty.length > 0 && nonEmpty.every(l => /^(?:[-*•▪–]|◦)\s+/.test(l.trim()));
    return lines.map(l => {
      const { indent, rest } = splitIndent(l);
      const pad = "  ".repeat(indent);
      if (!rest.trim() && lines.length > 1) return l;
      return pad + (allBullet ? stripPrefix(rest) : `- ${stripPrefix(rest)}`);
    });
  }
  if (cmd === "number") {
    const allNum = nonEmpty.length > 0 && nonEmpty.every(l => /^\d+[.)]\s+/.test(l.trim()));
    let n = 1;
    return lines.map(l => {
      const { indent, rest } = splitIndent(l);
      const pad = "  ".repeat(indent);
      if (!rest.trim() && lines.length > 1) return l;
      if (allNum) return pad + stripPrefix(rest);
      return `${pad}${n++}. ${stripPrefix(rest)}`;
    });
  }
  if (cmd === "check") {
    const allUnchecked = nonEmpty.length > 0 && nonEmpty.every(l => /^\[ \]\s+/.test(l.trim()));
    const allChecked = nonEmpty.length > 0 && nonEmpty.every(l => /^\[[xX]\]\s+/.test(l.trim()));
    return lines.map(l => {
      const { indent, rest } = splitIndent(l);
      const pad = "  ".repeat(indent);
      if (!rest.trim() && lines.length > 1) return l;
      if (allUnchecked) return `${pad}[x] ${stripPrefix(rest)}`;
      if (allChecked) return `${pad}${stripPrefix(rest)}`;
      return `${pad}[ ] ${stripPrefix(rest)}`;
    });
  }
  return lines;
}

function _wrApplyLineCmdToVisualEditor(el, cmd) {
  // Normalize bare top-level text nodes into <div> line wrappers so every line can be targeted cleanly
  if (el.childNodes.length === 0) {
    const d = document.createElement("div");
    d.innerHTML = "<br>";
    el.appendChild(d);
  } else {
    const hasNonDiv = Array.from(el.childNodes).some(n => !(n.nodeType === 1 && n.tagName === "DIV"));
    if (hasNonDiv) {
      const curMarkup = wrSerializeVisualEditor(el, true);
      el.innerHTML = wrMarkupToVisualEditorHtml(curMarkup, true) || "<div><br></div>";
    }
  }

  const divs = Array.from(el.children).filter(c => c.tagName === "DIV");
  if (!divs.length) return;

  const sel = window.getSelection();
  let targetIndices = [];
  if (sel && sel.rangeCount > 0) {
    const rng = sel.getRangeAt(0);
    if (el.contains(rng.commonAncestorContainer)) {
      divs.forEach((d, idx) => {
        if (rng.intersectsNode ? rng.intersectsNode(d) : (d.contains(rng.startContainer) || d.contains(rng.endContainer))) {
          targetIndices.push(idx);
        }
      });
    }
  }
  if (!targetIndices.length) targetIndices = [divs.length - 1];

  const curLines = divs.map(d => {
    const indent = Math.max(0, Math.min(3, Number(d.dataset?.indent || 0)));
    const tmp = document.createElement("div");
    tmp.appendChild(d.cloneNode(true));
    const txt = wrSerializeVisualEditor(tmp, true);
    return txt || (indent > 0 ? "  ".repeat(indent) : "");
  });

  const subLines = targetIndices.map(i => curLines[i]);
  const nextSub = _wrTransformLinesMarkup(subLines, cmd);
  targetIndices.forEach((lineIdx, k) => { curLines[lineIdx] = nextSub[k]; });

  // Auto-renumber contiguous numbered list lines so numbers always stay 1, 2, 3...
  let seqNum = 0;
  for (let i = 0; i < curLines.length; i++) {
    const m = curLines[i].match(/^([ \t]*)(\d+)([.)]\s+)(.*)$/);
    if (m && m[1].length === 0) {
      seqNum++;
      curLines[i] = `${seqNum}. ${m[4]}`;
    } else if (!m) {
      seqNum = 0;
    }
  }

  el.innerHTML = wrMarkupToVisualEditorHtml(curLines.join("\n"), true);
  // Restore caret cleanly at the end of the last modified line
  const lastIdx = targetIndices[targetIndices.length - 1];
  const focusDiv = el.children[Math.min(lastIdx, el.children.length - 1)];
  if (focusDiv && sel) {
    const r = document.createRange();
    r.selectNodeContents(focusDiv);
    r.collapse(false);
    sel.removeAllRanges();
    sel.addRange(r);
  }
  el.dispatchEvent(new Event("input", { bubbles: true }));
  wrSaveVisualRange(el.id);
}

function _wrApplyLineCmdToTextarea(el, cmd) {
  const val = String(el.value || "");
  const s = el.selectionStart ?? val.length;
  const e = el.selectionEnd ?? val.length;
  const lineStart = val.lastIndexOf("\n", Math.max(0, s - 1)) + 1;
  let lineEnd = val.indexOf("\n", e);
  if (lineEnd < 0) lineEnd = val.length;
  const blockStr = val.slice(lineStart, lineEnd);
  const nextLines = _wrTransformLinesMarkup(blockStr.split("\n"), cmd);
  const replaced = nextLines.join("\n");
  el.value = val.slice(0, lineStart) + replaced + val.slice(lineEnd);
  el.focus();
  el.setSelectionRange(lineStart, lineStart + replaced.length);
  el.dispatchEvent(new Event("input", { bubbles: true }));
}

function wrHandleRichEditorKeydown(ev, elId) {
  const el = document.getElementById(elId);
  if (!el) return;
  if (ev.key === "Tab") {
    ev.preventDefault();
    wrVisualFormatCmd(elId, ev.shiftKey ? "outdent" : "indent");
    return;
  }
  // Keyboard shortcuts in Code mode (<textarea>)
  if (!el.isContentEditable && (ev.ctrlKey || ev.metaKey)) {
    const k = ev.key.toLowerCase();
    if (k === "b") { ev.preventDefault(); wrVisualFormatCmd(elId, "bold"); return; }
    if (k === "i") { ev.preventDefault(); wrVisualFormatCmd(elId, "italic"); return; }
    if (k === "u") { ev.preventDefault(); wrVisualFormatCmd(elId, "underline"); return; }
  }
  // Smart auto-continue list/numbering on Enter in Code mode or Visual mode!
  if (ev.key === "Enter" && !ev.shiftKey) {
    if (!el.isContentEditable) {
      const val = String(el.value || "");
      const pos = el.selectionStart ?? val.length;
      if (pos === (el.selectionEnd ?? val.length)) {
        const lineStart = val.lastIndexOf("\n", Math.max(0, pos - 1)) + 1;
        const curLine = val.slice(lineStart, pos);
        const mNum = curLine.match(/^([ \t]*)(\d+)([.)]\s+)(.*)$/);
        const mBul = curLine.match(/^([ \t]*)([-*•▪]\s+)(.*)$/);
        const mChk = curLine.match(/^([ \t]*)(\[(?:x|X| )\]\s+)(.*)$/);
        if (mNum || mBul || mChk) {
          ev.preventDefault();
          const isEmptyItem = (mNum && !mNum[4].trim()) || (mBul && !mBul[3].trim()) || (mChk && !mChk[3].trim());
          if (isEmptyItem) {
            // Exit list cleanly when pressing Enter on an empty bullet/number
            el.value = val.slice(0, lineStart) + val.slice(pos);
            el.setSelectionRange(lineStart, lineStart);
          } else {
            const nextPref = mNum ? `${mNum[1]}${Number(mNum[2]) + 1}. ` : (mBul ? `${mBul[1]}${mBul[2]}` : `${mChk[1]}[ ] `);
            const ins = `\n${nextPref}`;
            el.value = val.slice(0, pos) + ins + val.slice(pos);
            el.setSelectionRange(pos + ins.length, pos + ins.length);
          }
          el.dispatchEvent(new Event("input", { bubbles: true }));
        }
      }
    } else {
      // Visual contenteditable auto-continue for `- `, `1. `, `[ ] `
      const sel = window.getSelection();
      if (sel && sel.rangeCount > 0 && sel.isCollapsed) {
        const rng = sel.getRangeAt(0);
        let curDiv = rng.startContainer.nodeType === 1 ? rng.startContainer : rng.startContainer.parentElement;
        while (curDiv && curDiv.parentElement !== el) curDiv = curDiv.parentElement;
        if (curDiv && curDiv.tagName === "DIV") {
          const lineTxt = (curDiv.textContent || "").replace(/\u00A0/g, " ");
          const mNum = lineTxt.match(/^(\d+)([.)]\s+)(.*)$/);
          const mBul = lineTxt.match(/^([-*•▪]\s+)(.*)$/);
          const mChk = lineTxt.match(/^(\[(?:x|X| )\]\s+)(.*)$/);
          if (mNum || mBul || mChk) {
            const isEmptyItem = (mNum && !mNum[3].trim()) || (mBul && !mBul[2].trim()) || (mChk && !mChk[2].trim());
            const atEnd = rng.endOffset >= (rng.endContainer.nodeType === 3 ? rng.endContainer.nodeValue.length : rng.endContainer.childNodes.length);
            if (isEmptyItem) {
              ev.preventDefault();
              curDiv.innerHTML = "<br>";
              delete curDiv.dataset.lineKind;
              const r = document.createRange();
              r.setStart(curDiv, 0); r.collapse(true);
              sel.removeAllRanges(); sel.addRange(r);
              el.dispatchEvent(new Event("input", { bubbles: true }));
            } else if (atEnd) {
              ev.preventDefault();
              const nextPref = mNum ? `${Number(mNum[1]) + 1}. ` : (mBul ? mBul[1] : "[ ] ");
              const nd = document.createElement("div");
              if (curDiv.dataset.indent) nd.dataset.indent = curDiv.dataset.indent;
              nd.dataset.lineKind = mNum ? "number" : (mBul ? "bullet" : "check");
              nd.textContent = nextPref;
              curDiv.after(nd);
              const r = document.createRange();
              r.selectNodeContents(nd); r.collapse(false);
              sel.removeAllRanges(); sel.addRange(r);
              el.dispatchEvent(new Event("input", { bubbles: true }));
            }
          }
        }
      }
    }
  }
}
window.wrHandleRichEditorKeydown = wrHandleRichEditorKeydown;

function wrVisualFormatCmd(elId, cmd, arg = "") {
  _wrCloseFmtPopovers();
  const el = document.getElementById(elId);
  if (!el) return;

  // Line-level list, numbering, checklist & indentation commands
  if (["bullet", "number", "check", "indent", "outdent"].includes(cmd)) {
    if (el.isContentEditable) {
      el.focus();
      if (WR_STUDIO.savedVisRange && WR_STUDIO.savedVisRange.elId === elId) {
        try {
          const sel = window.getSelection();
          sel.removeAllRanges();
          sel.addRange(WR_STUDIO.savedVisRange.range);
        } catch (_) {}
      }
      _wrApplyLineCmdToVisualEditor(el, cmd);
    } else {
      _wrApplyLineCmdToTextarea(el, cmd);
    }
    return;
  }

  if (el.isContentEditable) {
    el.focus();
    if (WR_STUDIO.savedVisRange && WR_STUDIO.savedVisRange.elId === elId) {
      try {
        const sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(WR_STUDIO.savedVisRange.range);
      } catch (_) {}
    }
    if (cmd === "bold") document.execCommand("bold");
    else if (cmd === "italic") document.execCommand("italic");
    else if (cmd === "underline") document.execCommand("underline");
    else if (cmd === "strike") document.execCommand("strikeThrough");
    else if (cmd === "sub") document.execCommand("subscript");
    else if (cmd === "sup") document.execCommand("superscript");
    else if (cmd === "insert") document.execCommand("insertText", false, arg);
    else if (cmd === "highlight") {
      const sel = window.getSelection();
      if (sel && sel.rangeCount > 0 && !sel.isCollapsed) {
        const rng = sel.getRangeAt(0);
        const existingMark = (rng.commonAncestorContainer.nodeType === 1
          ? rng.commonAncestorContainer
          : rng.commonAncestorContainer.parentElement)?.closest?.("mark");
        if (existingMark && el.contains(existingMark)) {
          const parent = existingMark.parentNode;
          while (existingMark.firstChild) parent.insertBefore(existingMark.firstChild, existingMark);
          parent.removeChild(existingMark);
        } else {
          const mark = document.createElement("mark");
          mark.className = "wr-hl";
          try {
            rng.surroundContents(mark);
          } catch (_) {
            const frag = rng.extractContents();
            mark.appendChild(frag);
            rng.insertNode(mark);
          }
        }
      }
    } else if (cmd === "color") {
      try { document.execCommand("styleWithCSS", false, true); } catch (_) {}
      document.execCommand("foreColor", false, arg || "#111827");
    } else if (cmd === "clear") {
      document.execCommand("removeFormat");
      const sel = window.getSelection();
      if (sel && sel.rangeCount > 0) {
        const rng = sel.getRangeAt(0);
        const container = rng.commonAncestorContainer.nodeType === 1 ? rng.commonAncestorContainer : rng.commonAncestorContainer.parentElement;
        const mark = container?.closest?.("mark");
        if (mark && el.contains(mark)) {
          const p = mark.parentNode;
          while (mark.firstChild) p.insertBefore(mark.firstChild, mark);
          p.removeChild(mark);
        }
      }
    }
    el.dispatchEvent(new Event("input", { bubbles: true }));
    wrSaveVisualRange(elId);
  } else {
    if (cmd === "bold") wrWrapSelection(elId, "**", "**");
    else if (cmd === "italic") wrWrapSelection(elId, "*", "*");
    else if (cmd === "underline") wrWrapSelection(elId, "__", "__");
    else if (cmd === "strike") wrWrapSelection(elId, "~~", "~~");
    else if (cmd === "highlight") wrWrapSelection(elId, "==", "==");
    else if (cmd === "color") {
      if (arg) wrWrapSelection(elId, `{c:${arg}}`, "{/c}");
    } else if (cmd === "clear") {
      const s = el.selectionStart ?? 0, e = el.selectionEnd ?? el.value.length;
      if (e > s) {
        const cleaned = el.value.slice(s, e)
          .replace(/\{c:#[0-9a-fA-F]{3,6}\}([\s\S]*?)\{\/c\}/g, "$1")
          .replace(/(\*\*|__|~~|==|\*)([^*\n]+?)\1/g, "$2");
        el.value = el.value.slice(0, s) + cleaned + el.value.slice(e);
        el.focus();
        el.setSelectionRange(s, s + cleaned.length);
        el.dispatchEvent(new Event("input", { bubbles: true }));
      }
    } else if (cmd === "sub") wrWrapSelection(elId, "_{", "}");
    else if (cmd === "sup") wrWrapSelection(elId, "^{", "}");
    else if (cmd === "insert") wrInsertAtCursor(elId, arg);
  }
}
window.wrVisualFormatCmd = wrVisualFormatCmd;

function wrToggleLegendExpand(boxId) {
  document.getElementById(boxId)?.classList.toggle("is-expanded");
}
window.wrToggleLegendExpand = wrToggleLegendExpand;

// ----------------------------------------------------------------------------
// Master Studio UI Render (Filmstrip + 16:9 Stage + Dual-Mode Block Editor)
// ----------------------------------------------------------------------------

function wrStudioRender() {
  const root = document.getElementById("wr-studio-workspace");
  if (!root) return;
  const ownerKey = _wrActiveOwnerKey();
  if (WR_STUDIO.loadedOwnerKey !== ownerKey || (WR_STUDIO.viewMode !== "editor" && WR_STUDIO.library.length === 0)) {
    wrLoadLibrary();
  }

  const homeEl = document.getElementById("wr-library-home");
  const editorViewEl = document.getElementById("wr-studio-editor-view");

  if (WR_STUDIO.viewMode !== "editor" || !WR_STUDIO.deck) {
    WR_STUDIO.viewMode = "home";
    if (homeEl) homeEl.style.display = "";
    if (editorViewEl) editorViewEl.style.display = "none";
    wrRenderLibraryHome();
    return;
  }

  if (homeEl) homeEl.style.display = "none";
  if (editorViewEl) editorViewEl.style.display = "";

  const deck = WR_STUDIO.deck;
  const isVis = WR_STUDIO.editorMode !== "code";
  const dispDate = _wrDisplayReportDateDot(deck);

  const nameInp = document.getElementById("wr-active-report-name");
  if (nameInp && document.activeElement !== nameInp && nameInp.value !== (deck.name || "")) {
    nameInp.value = deck.name || `${deck.coverTitle} (${dispDate})`;
  }
  const savePill = document.getElementById("wr-save-status-pill");
  if (savePill && deck.updatedAtMs) {
    savePill.textContent = `✓ Saved ${_wrFormatKstTimestamp(deck.updatedAtMs).slice(-5)}`;
  }
  const dateBadge = document.getElementById("wr-top-date-pill");
  if (dateBadge) dateBadge.textContent = `📅 ${dispDate}${deck.autoDate ? " · Auto" : ""}`;
  const countBadge = document.getElementById("wr-top-count-pill");
  if (countBadge) countBadge.textContent = `📑 ${deck.slides.length + 1} slides`;
  const eqModeSel = document.getElementById("wr-eq-export-mode");
  if (eqModeSel && eqModeSel.value !== (deck.eqExportMode || "omml")) {
    eqModeSel.value = deck.eqExportMode || "omml";
  }
  _wrUpdateUndoButtons();

  // 1. Filmstrip Thumbnails
  const filmEl = document.getElementById("wr-filmstrip-list");
  if (filmEl) {
    const thumbs = [];
    thumbs.push(`
      <div class="wr-thumb-card ${WR_STUDIO.activeSlideIndex === 0 ? "active" : ""}" onclick="wrSelectSlide(0)">
        <div class="wr-thumb-top">
          <span class="wr-thumb-num">Slide 1</span>
          <span class="wr-thumb-tag">Cover</span>
        </div>
        <div class="wr-thumb-stage">${wrRenderCoverSlideHtml(deck, { thumb: true })}</div>
        <div class="wr-thumb-title">${_wrEsc(deck.coverTitle)} (${_wrEsc(dispDate)})</div>
      </div>
    `);
    deck.slides.forEach((sl, sIdx) => {
      const slideIdx = sIdx + 1;
      const isActive = WR_STUDIO.activeSlideIndex === slideIdx;
      thumbs.push(`
        <div class="wr-thumb-card ${isActive ? "active" : ""}" onclick="wrSelectSlide(${slideIdx})">
          <div class="wr-thumb-top">
            <span class="wr-thumb-num">Slide ${slideIdx + 1}</span>
            <div class="wr-thumb-acts" onclick="event.stopPropagation()">
              <button type="button" title="Move Up" ${sIdx === 0 ? "disabled" : ""} onclick="wrMoveSlide(${sIdx}, -1)">↑</button>
              <button type="button" title="Move Down" ${sIdx === deck.slides.length - 1 ? "disabled" : ""} onclick="wrMoveSlide(${sIdx}, 1)">↓</button>
              <button type="button" title="Duplicate" onclick="wrDuplicateSlide(${sIdx})">⧉</button>
              <button type="button" title="Delete Slide" class="danger" onclick="wrDeleteSlide(${sIdx})">✕</button>
            </div>
          </div>
          <div class="wr-thumb-stage">${wrRenderContentSlideHtml(sl, slideIdx + 1, sIdx, { thumb: true })}</div>
          <div class="wr-thumb-title">${wrFormatScientificHtml(sl.title || `Slide ${slideIdx + 1}`)} <span style="opacity:0.65;">(${sl.blocks.length})</span></div>
        </div>
      `);
    });
    filmEl.innerHTML = thumbs.join("");
  }

  // 2. Active Slide Toolbar & 16:9 Visual Stage
  const barEl = document.getElementById("wr-stage-action-bar");
  const stageEl = document.getElementById("wr-stage-canvas");
  const editorEl = document.getElementById("wr-contextual-editor");

  if (WR_STUDIO.activeSlideIndex === 0) {
    if (barEl) {
      barEl.innerHTML = `
        <div class="wr-bar-row">
          <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
            <span class="badge badge-amber">Slide 1 / ${deck.slides.length + 1} · Cover &amp; Table of Contents</span>
            <span style="font-size:12px; color:var(--text-muted);">Auto-syncs date, chemical formulas &amp; slide outline in SKKU DOES format</span>
          </div>
          <div style="display:flex; gap:6px; flex-wrap:wrap;">
            <button type="button" class="btn btn-primary btn-sm" onclick="wrAddSlide('New Section')">➕ Add Content Slide</button>
          </div>
        </div>
      `;
    }
    if (stageEl) stageEl.innerHTML = wrRenderCoverSlideHtml(deck, { thumb: false });
    if (editorEl) {
      const covId = isVis ? "wr-cover-topics-vis" : "wr-cover-topics-ta";
      editorEl.innerHTML = `
        <div class="wr-editor-card">
          <div class="wr-editor-hdr">
            <span style="font-weight:800; font-size:13.5px; color:var(--text-main);">📋 Slide 1 — Cover Information, Auto-Date &amp; Content Overview</span>
            <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap;">
              ${_wrModeSwitchHtml()}
              <label class="dash-cust-chk" style="margin:0;" title="Automatically update the cover Report Date whenever you save new edits (never changes when only viewing)">
                <input type="checkbox" ${deck.autoDate ? "checked" : ""} onchange="wrUpdateCoverField('autoDate', this.checked)" />
                <span style="font-size:12px;">Auto-Sync Date on Edit (GMT+9)</span>
              </label>
            </div>
          </div>
          <div class="wr-cover-form-grid">
            <div class="form-group" style="margin-bottom:0;">
              <label>Presenter Name (Yellow Bold)</label>
              <input type="text" value="${_wrEsc(deck.presenter)}" oninput="wrUpdateCoverField('presenter', this.value)" placeholder="Vu Tien Lam" />
            </div>
            <div class="form-group" style="margin-bottom:0;">
              <label>Cover Title (White Bold)</label>
              <input type="text" value="${_wrEsc(deck.coverTitle)}" oninput="wrUpdateCoverField('coverTitle', this.value)" placeholder="Weekly report" />
            </div>
            <div class="form-group" style="margin-bottom:0;">
              <label>Report Date ${deck.autoDate ? "(Follows Last Edit)" : "(Custom)"}</label>
              <input type="date" value="${_wrEsc(_wrDotToIsoDate(dispDate))}" ${deck.autoDate ? "disabled" : ""}
                onchange="wrUpdateCoverField('reportDate', this.value)" />
            </div>
          </div>
          <div class="form-group" style="margin-top:10px; margin-bottom:0;">
            <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px; margin-bottom:4px;">
              <label style="margin:0;">Main Research Topic(s) in "Content:" Box ${isVis ? "(Visual — click any formula to edit)" : "(Code — supports MoSi2N2P2 &amp; $...$)"}</label>
              <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
                <button type="button" class="wr-mini-math-btn" onmousedown="wrSaveVisualRange('${covId}')" onclick="wrOpenEquationModal({ mode:'inline', targetId:'${covId}' })">∑ Insert Formula</button>
                <label class="dash-cust-chk" style="margin:0;">
                  <input type="checkbox" ${deck.autoSyncCoverOutline ? "checked" : ""} onchange="wrUpdateCoverField('autoSyncCoverOutline', this.checked)" />
                  <span style="font-size:11.8px;">Auto-sync slide titles</span>
                </label>
              </div>
            </div>
            ${isVis
              ? `<div id="${covId}" class="wr-vis-rte is-multiline" contenteditable="true"
                   data-placeholder="e.g. Janus MoSi2N2P2 monolayer with self-defects."
                   onkeyup="wrSaveVisualRange('${covId}')" onmouseup="wrSaveVisualRange('${covId}')"
                   onclick="wrHandleVisualEditorClick(event, '${covId}')"
                   oninput="wrUpdateCoverTopics(wrSerializeVisualEditor(this, true))">${wrMarkupToVisualEditorHtml((deck.coverTopics || []).join("\n"), true)}</div>`
              : `<textarea id="${covId}" rows="2" class="wr-expandable-ta" oninput="wrUpdateCoverTopics(this.value)"
                   placeholder="e.g. Janus MoSi2N2P2 monolayer with self-defects.">${_wrEsc((deck.coverTopics || []).join("\n"))}</textarea>`}
          </div>
        </div>
      `;
    }
  } else {
    const sIdx = WR_STUDIO.activeSlideIndex - 1;
    const sl = deck.slides[sIdx];
    if (!sl) {
      WR_STUDIO.activeSlideIndex = 0;
      return wrStudioRender();
    }
    const isFree = sl.layout === "free";
    const selBlkNow = sl.blocks.find(b => b.id === WR_STUDIO.selectedBlockId) || sl.blocks[0] || null;
    if (selBlkNow && WR_STUDIO.selectedBlockId !== selBlkNow.id) {
      WR_STUDIO.selectedBlockId = selBlkNow.id;
    }
    if (barEl) {
      const quickFmtPills = [
        ["auto", "✨ Auto", "Smart automatic layout"],
        ["two_col", "◫ 2-Col", "2 equal columns"],
        ["three_col", "⫴ 3-Col", "3 equal columns"],
        ["wide_65_35", "◨ 65/35", "Wide figure left + discussion right"],
        ["top_wide_2_bot", "⬓ 1+2", "1 wide top + 2 bottom panels"],
        ["left_1_right_2", "◧ 1L+2R", "1 tall left + 2 stacked right"],
        ["grid", "⊞ Grid", "Balanced 2×2 / multi-panel grid"]
      ];
      const arrangeRibbonHtml = sl.blocks.length > 0 ? (isFree ? `
        <div class="wr-bar-row wr-arrange-ribbon is-free">
          <div class="wr-arr-group">
            <span class="wr-arr-lbl">Align</span>
            <button type="button" class="wr-arr-btn" ${!selBlkNow ? "disabled" : ""} onclick="wrAlignBlockOnSlide(${sIdx}, '${selBlkNow?.id || ""}', 'left')" title="Align selected to Left Margin">⟸</button>
            <button type="button" class="wr-arr-btn" ${!selBlkNow ? "disabled" : ""} onclick="wrAlignBlockOnSlide(${sIdx}, '${selBlkNow?.id || ""}', 'center_h')" title="Center selected Horizontally">↔</button>
            <button type="button" class="wr-arr-btn" ${!selBlkNow ? "disabled" : ""} onclick="wrAlignBlockOnSlide(${sIdx}, '${selBlkNow?.id || ""}', 'right')" title="Align selected to Right Margin">⟹</button>
            <button type="button" class="wr-arr-btn" ${!selBlkNow ? "disabled" : ""} onclick="wrAlignBlockOnSlide(${sIdx}, '${selBlkNow?.id || ""}', 'top')" title="Align selected to Top Margin">⟰</button>
            <button type="button" class="wr-arr-btn" ${!selBlkNow ? "disabled" : ""} onclick="wrAlignBlockOnSlide(${sIdx}, '${selBlkNow?.id || ""}', 'center_v')" title="Center selected Vertically">↕</button>
            <button type="button" class="wr-arr-btn" ${!selBlkNow ? "disabled" : ""} onclick="wrAlignBlockOnSlide(${sIdx}, '${selBlkNow?.id || ""}', 'bottom')" title="Align selected to Bottom Margin">⟱</button>
          </div>
          <div class="wr-arr-group wr-arr-div">
            <span class="wr-arr-lbl">Arrange</span>
            <button type="button" class="wr-arr-btn" onclick="wrArrangeSlideObjects(${sIdx}, 'equal_row')" title="Line up all objects into equal-width columns">⫴ Row</button>
            <button type="button" class="wr-arr-btn" onclick="wrArrangeSlideObjects(${sIdx}, 'equal_stack')" title="Stack all objects into equal-height rows">☰ Stack</button>
            <button type="button" class="wr-arr-btn" onclick="wrArrangeSlideObjects(${sIdx}, 'tidy_grid')" title="Organize all objects into a clean balanced grid">⊞ Grid</button>
            ${sl.blocks.length >= 3 ? `
              <button type="button" class="wr-arr-btn" onclick="wrArrangeSlideObjects(${sIdx}, 'dist_h')" title="Distribute spacing horizontally">↔ Dist H</button>
              <button type="button" class="wr-arr-btn" onclick="wrArrangeSlideObjects(${sIdx}, 'dist_v')" title="Distribute spacing vertically">↕ Dist V</button>
            ` : ""}
            ${sl.blocks.length >= 2 ? `<button type="button" class="wr-arr-btn" onclick="wrArrangeSlideObjects(${sIdx}, 'match_size', '${selBlkNow?.id || ""}')" title="Match sibling objects to selected object's width & height">⤢ Match</button>` : ""}
            ${selBlkNow?.type === "image" && selBlkNow?.src ? `<button type="button" class="wr-arr-btn is-accent" onclick="wrArrangeSlideObjects(${sIdx}, 'fit_aspect', '${selBlkNow.id}')" title="Snap image frame tightly to true native image aspect ratio">📐 Fit</button>` : ""}
          </div>
          <div class="wr-arr-group wr-arr-div" style="margin-left:auto;">
            <button type="button" class="wr-arr-btn" ${!selBlkNow ? "disabled" : ""} onclick="wrReorderBlockLayer(${sIdx}, '${selBlkNow?.id || ""}', 'front')" title="Bring selected to front">⬆ Front</button>
            <button type="button" class="wr-arr-btn" ${!selBlkNow ? "disabled" : ""} onclick="wrReorderBlockLayer(${sIdx}, '${selBlkNow?.id || ""}', 'back')" title="Send selected to back">⬇ Back</button>
            <button type="button" class="wr-arr-btn ${WR_STUDIO.snapEnabled ? "is-on" : ""}" onclick="wrToggleSnapEnabled()" title="Toggle magnetic alignment guides & grid snap (hold Alt to bypass)">🧲 Snap</button>
            <button type="button" class="wr-arr-btn ${WR_STUDIO.aspectLock ? "is-on" : ""}" onclick="wrToggleAspectLock()" title="Lock image aspect ratio while dragging corner handles (hold Shift to toggle)">🔒 Ratio</button>
          </div>
        </div>
      ` : `
        <div class="wr-bar-row wr-arrange-ribbon is-format">
          <div class="wr-arr-group">
            <span class="wr-arr-lbl">Quick Format</span>
            ${quickFmtPills.map(([val, lbl, tip]) =>
              `<button type="button" class="wr-arr-btn ${(sl.layout || "auto") === val ? "is-on" : ""}" title="${tip}" onclick="wrUpdateSlideLayout(${sIdx}, '${val}')">${lbl}</button>`
            ).join("")}
          </div>
          <div class="wr-arr-group" style="margin-left:auto;">
            ${selBlkNow ? `
              <button type="button" class="wr-arr-btn" onclick="wrMoveBlock(${sIdx}, '${selBlkNow.id}', -1)" title="Swap selected block earlier">←</button>
              <button type="button" class="wr-arr-btn" onclick="wrMoveBlock(${sIdx}, '${selBlkNow.id}', 1)" title="Swap selected block later">→</button>
              <button type="button" class="wr-arr-btn ${selBlkNow.span === "full" ? "is-on" : ""}" onclick="wrToggleBlockSpan(${sIdx}, '${selBlkNow.id}')" title="Toggle Auto vs Full-Width row span">${selBlkNow.span === "full" ? "▭ Full Row" : "◧ Auto Width"}</button>
            ` : ""}
            <button type="button" class="wr-arr-btn is-accent" onclick="wrUnlockFreeAndSelect(${sIdx}, '${selBlkNow?.id || ""}')" title="Keep current layout positions and unlock Free Drag & 8-Handle Resize">🎯 Free Size</button>
          </div>
        </div>
      `) : "";

      barEl.innerHTML = `
        <div class="wr-bar-row">
          <div class="wr-stage-title-wrap">
            <span class="badge badge-green" style="flex-shrink:0;">Slide ${sIdx + 2}</span>
            <input type="text" id="wr-active-slide-title-inp" class="wr-slide-title-inp"
              value="${_wrEsc(sl.title)}" placeholder="Slide title (click ∑ to insert inline math)"
              oninput="wrUpdateSlideTitle(${sIdx}, this.value)" />
            <button type="button" class="wr-fmt-chip" title="Insert formula into Slide Title"
              onclick="wrOpenEquationModal({ mode:'inline', targetId:'wr-active-slide-title-inp' })">∑ Title</button>
          </div>
          <div style="display:flex; align-items:center; gap:5px; flex-wrap:wrap;">
            <select class="wr-layout-sel" title="Slide Layout & Positioning Mode" onchange="wrUpdateSlideLayout(${sIdx}, this.value)">
              <option value="auto" ${sl.layout === "auto" ? "selected" : ""}>✨ Auto Layout</option>
              <option value="two_col" ${sl.layout === "two_col" ? "selected" : ""}>◫ 2 Columns</option>
              <option value="three_col" ${sl.layout === "three_col" ? "selected" : ""}>⫴ 3 Columns</option>
              <option value="left_img_right_text" ${sl.layout === "left_img_right_text" ? "selected" : ""}>🖼️ Img + Text (56/44)</option>
              <option value="left_text_right_img" ${sl.layout === "left_text_right_img" ? "selected" : ""}>📝 Text + Img (44/56)</option>
              <option value="sidebar_35_65" ${sl.layout === "sidebar_35_65" ? "selected" : ""}>◧ Sidebar (35/65)</option>
              <option value="wide_65_35" ${sl.layout === "wide_65_35" ? "selected" : ""}>◨ Wide Left (65/35)</option>
              <option value="top_wide_2_bot" ${sl.layout === "top_wide_2_bot" ? "selected" : ""}>⬓ 1 Top + 2 Bottom</option>
              <option value="left_1_right_2" ${sl.layout === "left_1_right_2" ? "selected" : ""}>◧ 1 Left + 2 Right</option>
              <option value="left_2_right_1" ${sl.layout === "left_2_right_1" ? "selected" : ""}>◨ 2 Left + 1 Right</option>
              <option value="top_bottom" ${sl.layout === "top_bottom" ? "selected" : ""}>☰ Stacked</option>
              <option value="grid" ${sl.layout === "grid" ? "selected" : ""}>⊞ 2×2 / Grid</option>
              <option value="free" ${sl.layout === "free" ? "selected" : ""}>🎯 Free Size &amp; Drag</option>
            </select>
            <button type="button" class="btn btn-sm ${isFree ? "btn-primary" : "btn-outline"}"
              onclick="wrUpdateSlideLayout(${sIdx}, '${isFree ? "auto" : "free"}')"
              title="${isFree ? "Return to automatic format alignment" : "Unlock 8-handle free resizing, direct drag & alignment guides"}">
              ${isFree ? "✨ Format Mode" : "🎯 Free Size"}
            </button>
            <button type="button" class="btn btn-outline btn-sm"
              onclick="wrArrangeSlideObjects(${sIdx}, 'balance_smart')"
              title="Automatically balance spacing, proportions & alignment on this slide">
              ⚖️ Balance
            </button>
          </div>
        </div>
        <div class="wr-bar-row wr-bar-insert-row">
          <div class="wr-add-content-btns">
            <label class="btn btn-primary btn-sm" style="cursor:pointer; margin:0;" title="Upload image(s) (.png/.svg/.bmp/.jpg) or press Ctrl+V anywhere">
              🖼️ + Image
              <input type="file" accept="image/*,.svg,.bmp,.png,.jpg,.jpeg,.webp" multiple style="display:none;" onchange="wrHandleImageFileInput(${sIdx}, this)" />
            </label>
            <button type="button" class="btn btn-outline btn-sm wr-btn-origin" onclick="wrPasteFromClipboardBtn(${sIdx})" title="Paste graph directly from OriginPro (DIB / PNG / SVG / HTML) or open Origin Paste Guide">📈 Paste Origin</button>
            <button type="button" class="btn btn-sm wr-btn-eq" onclick="wrAddBlock(${sIdx}, 'equation')" title="Add publication math equation (Visual PowerPoint editor + Native OMML)">∑ + Equation</button>
            <button type="button" class="btn btn-outline btn-sm" onclick="wrAddBlock(${sIdx}, 'bullets')">📝 + Bullets</button>
            <button type="button" class="btn btn-outline btn-sm" onclick="wrAddBlock(${sIdx}, 'text')">📄 + Text</button>
            <button type="button" class="btn btn-outline btn-sm" onclick="wrAddBlock(${sIdx}, 'table')">📊 + Table</button>
            <button type="button" class="btn btn-outline btn-sm" onclick="wrAddBlock(${sIdx}, 'callout')">💡 + Highlight</button>
          </div>
          <div style="display:flex; align-items:center; gap:5px;">
            <button type="button" class="btn btn-outline btn-sm" onclick="wrAutoFormatSlide(${sIdx})" title="Standardize layout, chemical formulas, symbols &amp; spacing">✨ Format Slide</button>
          </div>
        </div>
        ${arrangeRibbonHtml}
      `;
    }
    if (stageEl) stageEl.innerHTML = wrRenderContentSlideHtml(sl, sIdx + 2, sIdx, { thumb: false });
    if (editorEl) {
      const selBlk = selBlkNow;
      editorEl.innerHTML = _wrRenderBlockEditorHtml(sIdx, sl, selBlk);
      // Mount live PowerPoint-style Visual MathField directly inside the Equation Block Inspector when in Visual mode!
      if (isVis && selBlk && selBlk.type === "equation") {
        _wrMountMathField(`wr-blk-mf-host-${selBlk.id}`, selBlk.tex || "", (cleanTex) => {
          selBlk.tex = cleanTex;
          _wrRefreshStageOnly(sIdx);
          _wrScheduleAutoSave();
        });
      }
    }
  }
}
window.wrStudioRender = wrStudioRender;

const WR_TEXT_COLORS = [
  ["#111827", "Default Dark"],
  ["#196B24", "SKKU Green"],
  ["#B91C1C", "Crimson Red"],
  ["#1D4ED8", "Academic Blue"],
  ["#B45309", "Warm Amber"],
  ["#6D28D9", "Royal Violet"],
  ["#4B5563", "Slate Gray"]
];

const WR_EXTRA_SYMBOLS = [
  "α", "β", "γ", "δ", "ε", "θ", "λ", "µ", "π", "ρ", "σ", "τ", "φ", "ψ", "ω",
  "Γ", "Φ", "Ψ", "ℏ", "∇", "∂", "∞", "↔", "⇒", "≠", "∝", "⊥", "∥", "·", "Å²", "Å³", "°C"
];

function _wrAlignSvg(kind) {
  if (kind === "left") return `<svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><line x1="2" y1="3.5" x2="14" y2="3.5"/><line x1="2" y1="6.8" x2="10" y2="6.8"/><line x1="2" y1="10.1" x2="13" y2="10.1"/><line x1="2" y1="13.4" x2="8.5" y2="13.4"/></svg>`;
  if (kind === "center") return `<svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><line x1="2" y1="3.5" x2="14" y2="3.5"/><line x1="4" y1="6.8" x2="12" y2="6.8"/><line x1="2.5" y1="10.1" x2="13.5" y2="10.1"/><line x1="4.8" y1="13.4" x2="11.2" y2="13.4"/></svg>`;
  if (kind === "right") return `<svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><line x1="2" y1="3.5" x2="14" y2="3.5"/><line x1="6" y1="6.8" x2="14" y2="6.8"/><line x1="3" y1="10.1" x2="14" y2="10.1"/><line x1="7.5" y1="13.4" x2="14" y2="13.4"/></svg>`;
  return `<svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><line x1="2" y1="3.5" x2="14" y2="3.5"/><line x1="2" y1="6.8" x2="14" y2="6.8"/><line x1="2" y1="10.1" x2="14" y2="10.1"/><line x1="2" y1="13.4" x2="14" y2="13.4"/></svg>`;
}

function _wrListSvg(kind) {
  if (kind === "bullet") return `<svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><circle cx="2.8" cy="4" r="1.2" fill="currentColor" stroke="none"/><line x1="6" y1="4" x2="14" y2="4"/><circle cx="2.8" cy="8.2" r="1.2" fill="currentColor" stroke="none"/><line x1="6" y1="8.2" x2="14" y2="8.2"/><circle cx="2.8" cy="12.4" r="1.2" fill="currentColor" stroke="none"/><line x1="6" y1="12.4" x2="14" y2="12.4"/></svg>`;
  if (kind === "number") return `<svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><text x="1" y="5.5" font-size="5.3" font-weight="700" fill="currentColor" stroke="none" font-family="Arial">1.</text><line x1="6.5" y1="4" x2="14.2" y2="4"/><text x="1" y="9.8" font-size="5.3" font-weight="700" fill="currentColor" stroke="none" font-family="Arial">2.</text><line x1="6.5" y1="8.2" x2="14.2" y2="8.2"/><text x="1" y="14" font-size="5.3" font-weight="700" fill="currentColor" stroke="none" font-family="Arial">3.</text><line x1="6.5" y1="12.4" x2="14.2" y2="12.4"/></svg>`;
  if (kind === "check") return `<svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><polyline points="1.8,4.2 3.1,5.5 5.2,3"/><line x1="7.2" y1="4.2" x2="14.2" y2="4.2"/><rect x="1.8" y="9.2" width="3.4" height="3.4" rx="0.6"/><line x1="7.2" y1="11" x2="14.2" y2="11"/></svg>`;
  if (kind === "indent") return `<svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><line x1="2" y1="3.5" x2="14" y2="3.5"/><polyline points="2.2,6.4 4.5,8.2 2.2,10"/><line x1="6.8" y1="6.8" x2="14" y2="6.8"/><line x1="6.8" y1="10" x2="14" y2="10"/><line x1="2" y1="13.2" x2="14" y2="13.2"/></svg>`;
  return `<svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><line x1="2" y1="3.5" x2="14" y2="3.5"/><polyline points="4.5,6.4 2.2,8.2 4.5,10"/><line x1="6.8" y1="6.8" x2="14" y2="6.8"/><line x1="6.8" y1="10" x2="14" y2="10"/><line x1="2" y1="13.2" x2="14" y2="13.2"/></svg>`;
}

function _wrInlineFormatToolbar(targetId, opts = {}) {
  const showLists = opts.lists !== false;
  const colPopId = `wr-col-pop-${targetId}`;
  const symPopId = `wr-sym-pop-${targetId}`;
  return `
    <div class="wr-inline-fmt-bar">
      <button type="button" class="wr-mini-math-btn" onmousedown="wrSaveVisualRange('${targetId}')" onclick="wrOpenEquationModal({ mode:'inline', targetId:'${targetId}' })" title="Insert inline math equation visually">∑ Formula</button>
      <span class="wr-fmt-sep"></span>
      <button type="button" class="wr-fmt-chip" onmousedown="event.preventDefault(); wrVisualFormatCmd('${targetId}', 'bold')" title="Bold (Ctrl+B)"><strong>B</strong></button>
      <button type="button" class="wr-fmt-chip" onmousedown="event.preventDefault(); wrVisualFormatCmd('${targetId}', 'italic')" title="Italic (Ctrl+I)"><em>I</em></button>
      <button type="button" class="wr-fmt-chip" onmousedown="event.preventDefault(); wrVisualFormatCmd('${targetId}', 'underline')" title="Underline (Ctrl+U)"><u>U</u></button>
      <button type="button" class="wr-fmt-chip" onmousedown="event.preventDefault(); wrVisualFormatCmd('${targetId}', 'strike')" title="Strikethrough"><s>S</s></button>
      <button type="button" class="wr-fmt-chip" onmousedown="event.preventDefault(); wrVisualFormatCmd('${targetId}', 'sub')" title="Subscript">x<sub>i</sub></button>
      <button type="button" class="wr-fmt-chip" onmousedown="event.preventDefault(); wrVisualFormatCmd('${targetId}', 'sup')" title="Superscript">x<sup>2</sup></button>
      <button type="button" class="wr-fmt-chip wr-fmt-hl-btn" onmousedown="event.preventDefault(); wrVisualFormatCmd('${targetId}', 'highlight')" title="Highlight selected text">A</button>
      <div class="wr-fmt-pop-wrap">
        <button type="button" class="wr-fmt-chip wr-fmt-color-btn" onmousedown="wrSaveVisualRange('${targetId}'); wrToggleFmtPopover(event, '${colPopId}')" title="Text Color"><span class="wr-col-a">A</span><span class="wr-col-bar"></span></button>
        <div id="${colPopId}" class="wr-fmt-pop wr-col-pop">
          <div class="wr-fmt-pop-hdr">Text Color</div>
          <div class="wr-col-swatches">
            ${WR_TEXT_COLORS.map(([hex, lbl]) =>
              `<button type="button" class="wr-col-swatch" title="${lbl}" style="background:${hex};" onmousedown="event.preventDefault(); wrVisualFormatCmd('${targetId}', 'color', '${hex}')"></button>`
            ).join("")}
          </div>
        </div>
      </div>
      <button type="button" class="wr-fmt-chip" onmousedown="event.preventDefault(); wrVisualFormatCmd('${targetId}', 'clear')" title="Clear text formatting">T<sub>×</sub></button>
      ${showLists ? `
        <span class="wr-fmt-sep"></span>
        <button type="button" class="wr-fmt-chip wr-fmt-ico" onmousedown="event.preventDefault(); wrVisualFormatCmd('${targetId}', 'bullet')" title="Bullet List (toggle - items)">${_wrListSvg("bullet")}</button>
        <button type="button" class="wr-fmt-chip wr-fmt-ico" onmousedown="event.preventDefault(); wrVisualFormatCmd('${targetId}', 'number')" title="Numbered List (1. 2. 3.)">${_wrListSvg("number")}</button>
        <button type="button" class="wr-fmt-chip wr-fmt-ico" onmousedown="event.preventDefault(); wrVisualFormatCmd('${targetId}', 'check')" title="Checklist (☐ / ☑)">${_wrListSvg("check")}</button>
        <button type="button" class="wr-fmt-chip wr-fmt-ico" onmousedown="event.preventDefault(); wrVisualFormatCmd('${targetId}', 'outdent')" title="Decrease Indent (Shift+Tab)">${_wrListSvg("outdent")}</button>
        <button type="button" class="wr-fmt-chip wr-fmt-ico" onmousedown="event.preventDefault(); wrVisualFormatCmd('${targetId}', 'indent')" title="Increase Indent / Sub-item (Tab)">${_wrListSvg("indent")}</button>
      ` : ""}
      <span class="wr-fmt-sep"></span>
      <button type="button" class="wr-fmt-chip" onmousedown="event.preventDefault(); wrVisualFormatCmd('${targetId}', 'insert', ' → ')" title="Arrow">→</button>
      <button type="button" class="wr-fmt-chip" onmousedown="event.preventDefault(); wrVisualFormatCmd('${targetId}', 'insert', 'Å')" title="Angstrom">Å</button>
      <button type="button" class="wr-fmt-chip" onmousedown="event.preventDefault(); wrVisualFormatCmd('${targetId}', 'insert', '±')" title="Plus-minus">±</button>
      <button type="button" class="wr-fmt-chip" onmousedown="event.preventDefault(); wrVisualFormatCmd('${targetId}', 'insert', '≤')" title="Less or equal">≤</button>
      <button type="button" class="wr-fmt-chip" onmousedown="event.preventDefault(); wrVisualFormatCmd('${targetId}', 'insert', '≥')" title="Greater or equal">≥</button>
      <button type="button" class="wr-fmt-chip" onmousedown="event.preventDefault(); wrVisualFormatCmd('${targetId}', 'insert', '≈')" title="Approximately">≈</button>
      <button type="button" class="wr-fmt-chip" onmousedown="event.preventDefault(); wrVisualFormatCmd('${targetId}', 'insert', 'Δ')" title="Delta">Δ</button>
      <button type="button" class="wr-fmt-chip" onmousedown="event.preventDefault(); wrVisualFormatCmd('${targetId}', 'insert', 'Ω')" title="Omega">Ω</button>
      <div class="wr-fmt-pop-wrap">
        <button type="button" class="wr-fmt-chip" onmousedown="wrSaveVisualRange('${targetId}'); wrToggleFmtPopover(event, '${symPopId}')" title="More Scientific & Greek Symbols">α▾</button>
        <div id="${symPopId}" class="wr-fmt-pop wr-sym-pop">
          <div class="wr-fmt-pop-hdr">Scientific &amp; Greek Symbols</div>
          <div class="wr-sym-grid">
            ${WR_EXTRA_SYMBOLS.map(sym =>
              `<button type="button" class="wr-sym-key" onmousedown="event.preventDefault(); wrVisualFormatCmd('${targetId}', 'insert', '${sym}')">${sym}</button>`
            ).join("")}
          </div>
        </div>
      </div>
    </div>
  `;
}

function wrInsertBlockEqToken(sIdx, blkId, codeTok, backOff, visualTok) {
  const isVis = WR_STUDIO.editorMode !== "code";
  if (isVis) {
    const mf = document.getElementById(`wr-blk-mf-host-${blkId}-mf`);
    if (mf && typeof mf.executeCommand === "function") {
      mf.focus();
      mf.executeCommand(["insert", visualTok || codeTok]);
      const blk = WR_STUDIO.deck?.slides?.[sIdx]?.blocks?.find(b => b.id === blkId);
      if (blk) {
        blk.tex = _wrTexFromMathField(mf.value);
        _wrRefreshStageOnly(sIdx);
        _wrScheduleAutoSave();
      }
      return;
    }
  }
  wrInsertTexToken(`wr-eq-tex-${blkId}`, codeTok, backOff);
}
window.wrInsertBlockEqToken = wrInsertBlockEqToken;

function _wrRenderBlockEditorHtml(sIdx, sl, blk) {
  const isVis = WR_STUDIO.editorMode !== "code";
  const notesHtml = `
    <details class="wr-notes-drawer" ${sl.notes ? "open" : ""}>
      <summary>🎤 Speaker Notes for Slide ${sIdx + 2} <span style="font-weight:500; color:var(--text-muted);">(exported directly to PowerPoint Presenter Notes)</span></summary>
      <textarea rows="2" style="margin-top:6px;" class="wr-expandable-ta" oninput="wrUpdateSlideNotes(${sIdx}, this.value)"
        placeholder="Add talking points, DFT run IDs, or questions to discuss with advisor...">${_wrEsc(sl.notes || "")}</textarea>
    </details>
  `;

  if (!blk) {
    return `
      <div class="wr-editor-card wr-editor-empty-hint">
        <span>💡 Click <strong>🖼️ + Image</strong>, <strong>∑ + Equation</strong>, <strong>📝 + Bullets</strong>, <strong>📄 + Text</strong>, or <strong>📊 + Table</strong> — or press <strong>Ctrl+V</strong> to paste screenshots directly onto the slide.</span>
      </div>
      ${notesHtml}
    `;
  }

  const bIdx = sl.blocks.findIndex(x => x.id === blk.id);
  const isFree = sl.layout === "free";
  const iconMap = { image: "🖼️", equation: "∑", bullets: "📝", text: "📄", table: "📊", callout: "💡" };
  const pills = sl.blocks.map((b, i) => {
    const ico = iconMap[b.type] || "▪";
    const lbl = b.heading || b.caption || (b.type === "equation" ? `Eq. ${b.eqNumber || (i + 1)}` : `${b.type.charAt(0).toUpperCase() + b.type.slice(1)} ${i + 1}`);
    return `<button type="button" class="wr-blk-pill ${b.id === blk.id ? "active" : ""}" onclick="wrSelectBlock('${b.id}')">${ico} ${_wrEsc(lbl.slice(0, 22))}</button>`;
  }).join("");

  const freeGeomStrip = isFree ? (() => {
    const r = _wrClampRect(blk.rect || wrComputeBlockRects(sl).find(x => x.block.id === blk.id) || { x: 0.3, y: 0.6, w: 6, h: 2.8 });
    return `
      <div class="wr-free-geom-bar">
        <span style="font-size:11px; font-weight:800; color:#196B24;">🎯 Free Box (in):</span>
        <label>X <input type="number" step="0.05" min="0.16" max="11.5" value="${r.x}" oninput="wrUpdateBlockRect(${sIdx}, '${blk.id}', 'x', this.value)" /></label>
        <label>Y <input type="number" step="0.05" min="0.48" max="6.1" value="${r.y}" oninput="wrUpdateBlockRect(${sIdx}, '${blk.id}', 'y', this.value)" /></label>
        <label>W <input type="number" step="0.05" min="1.2" max="13.0" value="${r.w}" oninput="wrUpdateBlockRect(${sIdx}, '${blk.id}', 'w', this.value)" /></label>
        <label>H <input type="number" step="0.05" min="0.65" max="6.36" value="${r.h}" oninput="wrUpdateBlockRect(${sIdx}, '${blk.id}', 'h', this.value)" /></label>
        <span style="font-size:11px; color:var(--text-muted);">Drag directly on slide, pull any of the 8 handles, or nudge with <kbd>←↑→↓</kbd></span>
      </div>
    `;
  })() : "";

  const curAlign = blk.align || (blk.type === "equation" ? "center" : "left");
  const curValign = blk.valign || "top";
  const curLineSp = Number(blk.lineSpacing) || 1.38;
  const isTextLike = blk.type === "text" || blk.type === "bullets" || blk.type === "callout";

  const styleSubbar = blk.type !== "image" ? `
    <div class="wr-editor-subbar">
      <div class="wr-style-strip">
        <label class="wr-mini-field">
          <span>Font</span>
          <select onchange="wrUpdateBlockField(${sIdx}, '${blk.id}', 'fontSize', Number(this.value) || 0, true)">
            <option value="0" ${!blk.fontSize ? "selected" : ""}>Auto</option>
            ${[11, 12, 13.5, 15, 16.5, 18, 20, 22, 24, 28].map(sz => `<option value="${sz}" ${Number(blk.fontSize) === sz ? "selected" : ""}>${sz} pt</option>`).join("")}
          </select>
        </label>
        ${blk.type !== "table" ? `
          <div class="wr-align-seg" role="group" aria-label="Text Alignment" title="Horizontal Text Alignment">
            <button type="button" class="${curAlign === "left" ? "active" : ""}" onclick="wrUpdateBlockField(${sIdx}, '${blk.id}', 'align', 'left', true)" title="Align Left">${_wrAlignSvg("left")}</button>
            <button type="button" class="${curAlign === "center" ? "active" : ""}" onclick="wrUpdateBlockField(${sIdx}, '${blk.id}', 'align', 'center', true)" title="Align Center">${_wrAlignSvg("center")}</button>
            <button type="button" class="${curAlign === "right" ? "active" : ""}" onclick="wrUpdateBlockField(${sIdx}, '${blk.id}', 'align', 'right', true)" title="Align Right">${_wrAlignSvg("right")}</button>
            ${isTextLike ? `<button type="button" class="${curAlign === "justify" ? "active" : ""}" onclick="wrUpdateBlockField(${sIdx}, '${blk.id}', 'align', 'justify', true)" title="Justify (Căn đều 2 bên)">${_wrAlignSvg("justify")}</button>` : ""}
          </div>
        ` : ""}
        ${isTextLike ? `
          <label class="wr-mini-field" title="Vertical Alignment inside Box">
            <span>Align V</span>
            <select onchange="wrUpdateBlockField(${sIdx}, '${blk.id}', 'valign', this.value, true)">
              <option value="top" ${curValign === "top" ? "selected" : ""}>Top</option>
              <option value="middle" ${curValign === "middle" ? "selected" : ""}>Middle</option>
              <option value="bottom" ${curValign === "bottom" ? "selected" : ""}>Bottom</option>
            </select>
          </label>
          <label class="wr-mini-field" title="Line Spacing (Giãn dòng)">
            <span>↕</span>
            <select onchange="wrUpdateBlockField(${sIdx}, '${blk.id}', 'lineSpacing', Number(this.value) || 1.38, true)">
              <option value="1.15" ${Math.abs(curLineSp - 1.15) < 0.04 ? "selected" : ""}>1.15×</option>
              <option value="1.38" ${Math.abs(curLineSp - 1.38) < 0.05 ? "selected" : ""}>1.38×</option>
              <option value="1.58" ${Math.abs(curLineSp - 1.58) < 0.05 ? "selected" : ""}>1.58×</option>
              <option value="1.8" ${curLineSp >= 1.7 ? "selected" : ""}>1.80×</option>
            </select>
          </label>
        ` : ""}
        ${blk.type === "bullets" ? `
          <label class="wr-mini-field" title="Default List Marker Style">
            <span>List</span>
            <select onchange="wrUpdateBlockField(${sIdx}, '${blk.id}', 'listStyle', this.value, true)">
              <option value="square" ${(blk.listStyle || "square") === "square" ? "selected" : ""}>▪ Square</option>
              <option value="disc" ${blk.listStyle === "disc" ? "selected" : ""}>• Bullet</option>
              <option value="number" ${blk.listStyle === "number" ? "selected" : ""}>1. Num</option>
              <option value="alpha" ${blk.listStyle === "alpha" ? "selected" : ""}>a. Alpha</option>
              <option value="check" ${blk.listStyle === "check" ? "selected" : ""}>✓ Check</option>
            </select>
          </label>
        ` : ""}
        ${(blk.type === "bullets" || blk.type === "text" || blk.type === "table") ? `
          <label class="wr-mini-field">
            <span>Frame</span>
            <select onchange="wrUpdateBlockField(${sIdx}, '${blk.id}', 'frame', this.value, true)">
              <option value="none" ${(blk.frame || "none") === "none" ? "selected" : ""}>Borderless</option>
              <option value="soft" ${blk.frame === "soft" ? "selected" : ""}>Subtle Card</option>
              <option value="green" ${blk.frame === "green" ? "selected" : ""}>SKKU Green</option>
            </select>
          </label>
        ` : ""}
      </div>
      <div style="display:flex; align-items:center; gap:5px; flex-wrap:wrap;">
        ${!isFree ? `
          <button type="button" class="wr-fmt-chip" ${bIdx <= 0 ? "disabled" : ""} onclick="wrMoveBlock(${sIdx}, '${blk.id}', -1)" title="Move Left">←</button>
          <button type="button" class="wr-fmt-chip" ${bIdx >= sl.blocks.length - 1 ? "disabled" : ""} onclick="wrMoveBlock(${sIdx}, '${blk.id}', 1)" title="Move Right">→</button>
          <button type="button" class="wr-fmt-chip" onclick="wrToggleBlockSpan(${sIdx}, '${blk.id}')">${blk.span === "full" ? "Width: Full" : "Width: Auto"}</button>
        ` : ""}
        <button type="button" class="wr-fmt-chip" onclick="wrDuplicateBlock(${sIdx}, '${blk.id}')" title="Duplicate Block">⧉ Copy</button>
      </div>
    </div>
  ` : "";

  let bodyHtml = "";
  if (blk.type === "image") {
    const capId = isVis ? `wr-cap-vis-${blk.id}` : `wr-cap-inp-${blk.id}`;
    bodyHtml = `
      <div class="wr-img-editor-row">
        <div class="form-group" style="flex:1; margin-bottom:0;">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; margin-bottom:4px;">
            <label style="margin:0;">Figure Caption ${isVis ? "(Visual — click formulas to edit)" : "(Code — supports MoSi2N2P2 &amp; $...$)"}</label>
            <button type="button" class="wr-mini-math-btn" onmousedown="wrSaveVisualRange('${capId}')" onclick="wrOpenEquationModal({ mode:'inline', targetId:'${capId}' })">∑ Formula</button>
          </div>
          ${isVis
            ? `<div id="${capId}" class="wr-vis-rte is-single" contenteditable="true"
                 data-placeholder="Fig. 1. Atomic structure of Janus MoSi2N2P2"
                 onkeyup="wrSaveVisualRange('${capId}')" onmouseup="wrSaveVisualRange('${capId}')"
                 onclick="wrHandleVisualEditorClick(event, '${capId}')"
                 oninput="wrUpdateBlockField(${sIdx}, '${blk.id}', 'caption', wrSerializeVisualEditor(this, false))">${wrMarkupToVisualEditorHtml(blk.caption || "", false)}</div>`
            : `<input id="${capId}" type="text" value="${_wrEsc(blk.caption || "")}" oninput="wrUpdateBlockField(${sIdx}, '${blk.id}', 'caption', this.value)"
                 placeholder="e.g. Fig. 1. Atomic structure &amp; $\\Delta\\rho(z)$ of Janus MoSi2N2P2" />`}
        </div>
        <div style="display:flex; gap:6px; align-items:flex-end; flex-wrap:wrap; flex-shrink:0;">
          ${blk.originOle
            ? `<span class="wr-ole-linked-pill" title="Embedded as a double-click-editable OLE object inside exported .pptx">
                 ${blk.originOle.kind === "native_ole" ? "⚡ Origin OLE" : "📎 Origin"}:
                 <strong>${_wrEsc(blk.originOle.kind === "native_ole" ? (blk.originOle.progId || "Origin.Graph") : (String(blk.originOle.fileName || "Source").length > 28 ? String(blk.originOle.fileName).slice(0, 27) + "…" : String(blk.originOle.fileName || "Source")))}</strong>
                 <span style="opacity:0.75;">(${_wrFmtBytes(blk.originOle.sizeBytes)})</span>
                 <button type="button" onclick="wrDetachOriginSource(${sIdx}, '${blk.id}')" title="Unlink Origin source file">✕</button>
               </span>`
            : `<label class="btn btn-outline btn-sm" style="cursor:pointer; margin:0; border-color:#8DC63F; color:#196B24;" title="Attach Origin source (.opju / .oggu / .opj) so double-clicking this figure in PowerPoint opens it in OriginPro">
                 📎 Attach Origin (.opju/.oggu)
                 <input type="file" accept=".opju,.opj,.oggu,.ogw,.ogwu,.otpu,.otp" style="display:none;" onchange="wrAttachOriginSourceInput(${sIdx}, '${blk.id}', this)" />
               </label>`}
          <button type="button" class="btn btn-outline btn-sm" onclick="wrTrimImageBlockMargins(${sIdx}, '${blk.id}')" title="Auto-trim excess blank white margins (great for OriginPro graphs)">
            ${blk._trimmed ? "↺ Uncrop" : "✂️ Trim Margins"}
          </button>
          <select class="wr-vis-sel" style="padding:4px 7px; font-size:11.5px;" title="Image Fit Mode" onchange="wrUpdateBlockField(${sIdx}, '${blk.id}', 'fitMode', this.value, true)">
            <option value="contain" ${(blk.fitMode || "contain") !== "cover" ? "selected" : ""}>Fit: Full (Contain)</option>
            <option value="cover" ${blk.fitMode === "cover" ? "selected" : ""}>Fit: Fill Box (Crop)</option>
          </select>
          <select class="wr-vis-sel" style="padding:4px 7px; font-size:11.5px;" title="Figure Frame Style" onchange="wrUpdateBlockField(${sIdx}, '${blk.id}', 'frame', this.value, true)">
            <option value="none" ${(blk.frame || "none") === "none" ? "selected" : ""}>No Border</option>
            <option value="soft" ${blk.frame === "soft" ? "selected" : ""}>Subtle Frame</option>
            <option value="green" ${blk.frame === "green" ? "selected" : ""}>SKKU Frame</option>
          </select>
          ${isFree && blk.src ? `<button type="button" class="btn btn-outline btn-sm" onclick="wrArrangeSlideObjects(${sIdx}, 'fit_aspect', '${blk.id}')" title="Resize frame to exact native image aspect ratio">📐 Fit Ratio</button>` : ""}
          <label class="btn btn-outline btn-sm" style="cursor:pointer; margin:0;">
            🔄 Replace
            <input type="file" accept="image/*,.svg,.bmp,.png,.jpg,.jpeg,.webp" style="display:none;" onchange="wrReplaceImageBlock(${sIdx}, '${blk.id}', this)" />
          </label>
          <span style="font-size:11px; color:var(--text-muted); padding-bottom:6px;">
            ${blk.wPx || "?"}×${blk.hPx || "?"} px ${blk.src ? `<span class="wr-img-vault-pill" title="Full-resolution image vaulted in IndexedDB + smart compressed copy synced to cloud">💾 HD Vaulted</span>` : ""}
          </span>
        </div>
      </div>
    `;
  } else if (blk.type === "equation") {
    const texId = `wr-eq-tex-${blk.id}`;
    const legId = isVis ? `wr-eq-leg-vis-${blk.id}` : `wr-eq-leg-${blk.id}`;
    const legBoxId = `wr-eq-leg-box-${blk.id}`;
    const quickKeys = [
      ["a/b", "\\\\frac{}{}", 3, "\\\\frac{#@}{#?}"],
      ["xᵢ", "_{i}", 0, "_{#?}"],
      ["x²", "^{2}", 0, "^{#?}"],
      ["√x", "\\\\sqrt{}", 1, "\\\\sqrt{#?}"],
      ["∑", "\\\\sum_{i} ", 0, "\\\\sum_{#?}^{#?}"],
      ["∫", "\\\\int_{0}^{\\\\infty} ", 0, "\\\\int_{#?}^{#?}"],
      ["∂/∂x", "\\\\frac{\\\\partial }{\\\\partial }", 11, "\\\\frac{\\\\partial #?}{\\\\partial #?}"],
      ["k", "\\\\mathbf{k}", 0, "\\\\mathbf{k}"],
      ["Δ", "\\\\Delta ", 0, "\\\\Delta"],
      ["Ω", "\\\\Omega ", 0, "\\\\Omega"]
    ];
    bodyHtml = `
      <div class="wr-eq-editor-top">
        <div class="form-group" style="flex:2 1 200px; margin-bottom:0;">
          <label>Equation Block Heading (Optional)</label>
          <input type="text" value="${_wrEsc(blk.heading || "")}" oninput="wrUpdateBlockField(${sIdx}, '${blk.id}', 'heading', this.value)"
            placeholder="e.g. Defect Formation Energy Formalism" />
        </div>
        <div class="form-group" style="flex:0 0 110px; margin-bottom:0;">
          <label>Eq. Number</label>
          <input type="text" value="${_wrEsc(blk.eqNumber || "")}" oninput="wrUpdateBlockField(${sIdx}, '${blk.id}', 'eqNumber', this.value)"
            placeholder="e.g. 1" />
        </div>
        <div class="form-group" style="flex:0 0 165px; margin-bottom:0;">
          <label>Box Style</label>
          <select onchange="wrUpdateBlockField(${sIdx}, '${blk.id}', 'eqStyle', this.value, true)">
            <option value="green" ${(blk.eqStyle || "green") === "green" ? "selected" : ""}>SKKU Soft Green</option>
            <option value="white" ${blk.eqStyle === "white" ? "selected" : ""}>Clean White Card</option>
            <option value="amber" ${blk.eqStyle === "amber" ? "selected" : ""}>Warm Amber Card</option>
            <option value="bare" ${blk.eqStyle === "bare" ? "selected" : ""}>Borderless Transparent</option>
          </select>
        </div>
      </div>

      <div class="wr-eq-quick-bar">
        <div style="display:flex; align-items:center; gap:5px; flex-wrap:wrap;">
          <button type="button" class="btn btn-sm wr-btn-eq" onclick="wrOpenEquationModal({ mode:'block', slideIdx:${sIdx}, blkId:'${blk.id}' })">🧮 Full Builder &amp; 11 DFT Presets</button>
          ${quickKeys.map(([lbl, cTok, back, vTok]) =>
            `<button type="button" class="wr-fmt-chip" onmousedown="event.preventDefault()" onclick="wrInsertBlockEqToken(${sIdx}, '${blk.id}', '${cTok}', ${back}, '${vTok}')">${lbl === "k" ? "<b>k</b>" : lbl}</button>`
          ).join("")}
        </div>
        <span class="wr-omml-badge" title="Exports directly as native editable PowerPoint Equation (OMML)">✅ Native PPTX OMML</span>
      </div>

      ${isVis ? `
        <div class="form-group" style="margin-bottom:8px;">
          <label>Visual Equation Editor (click inside fractions, subscripts &amp; matrices — type <code>/</code>, <code>_</code>, <code>^</code> like PowerPoint)</label>
          <div id="wr-blk-mf-host-${blk.id}" class="wr-mathfield-host"></div>
        </div>
      ` : `
        <div class="form-group" style="margin-bottom:8px;">
          <label>LaTeX Equation Source (press Enter or use <code>\\\\</code> for multiple stacked equations)</label>
          <textarea id="${texId}" rows="3" class="wr-code-ta wr-expandable-ta" oninput="wrUpdateBlockField(${sIdx}, '${blk.id}', 'tex', this.value)"
            placeholder="e.g. E_f[X^q] = E_{\\mathrm{tot}}[X^q] - E_{\\mathrm{tot}}[\\mathrm{bulk}] - \\sum_i n_i \\mu_i">${_wrEsc(blk.tex || "")}</textarea>
        </div>
      `}

      <div class="form-group" style="margin-bottom:0;">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px; margin-bottom:4px;">
          <label style="margin:0;">Variable Definitions / Physical Legend <span style="font-weight:500; color:var(--text-muted);">(expandable)</span></label>
          <div style="display:flex; align-items:center; gap:4px; flex-wrap:wrap;">
            <button type="button" class="wr-mini-math-btn" onmousedown="wrSaveVisualRange('${legId}')" onclick="wrOpenEquationModal({ mode:'inline', targetId:'${legId}' })">∑ Formula</button>
            <button type="button" class="wr-fmt-chip" onclick="wrToggleLegendExpand('${legBoxId}')" title="Expand / collapse">⤢ Expand</button>
          </div>
        </div>
        <div id="${legBoxId}" class="wr-legend-dual-wrap">
          ${isVis
            ? `<div id="${legId}" class="wr-vis-rte is-multiline" style="min-height:60px;" contenteditable="true"
                 data-placeholder="Describe variables and units (click ∑ Formula to insert inline math)..."
                 onkeyup="wrSaveVisualRange('${legId}')" onmouseup="wrSaveVisualRange('${legId}')"
                 onclick="wrHandleVisualEditorClick(event, '${legId}')"
                 oninput="wrUpdateBlockField(${sIdx}, '${blk.id}', 'legend', wrSerializeVisualEditor(this, true))">${wrMarkupToVisualEditorHtml(blk.legend || "", true)}</div>`
            : `<textarea id="${legId}" rows="2" class="wr-expandable-ta" oninput="wrUpdateBlockField(${sIdx}, '${blk.id}', 'legend', this.value)"
                 placeholder="where $\\mu_i$ is the atomic chemical potential and $q$ is the charge state.">${_wrEsc(blk.legend || "")}</textarea>`}
        </div>
      </div>
    `;
  } else if (blk.type === "text") {
    const taId = isVis ? `wr-txt-vis-${blk.id}` : `wr-txt-ta-${blk.id}`;
    bodyHtml = `
      <div class="form-group" style="margin-bottom:8px;">
        <label>Heading (Optional)</label>
        <input type="text" value="${_wrEsc(blk.heading || "")}" oninput="wrUpdateBlockField(${sIdx}, '${blk.id}', 'heading', this.value)"
          placeholder="e.g. Methodology Overview" />
      </div>
      <div class="form-group" style="margin-bottom:0;">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px; margin-bottom:5px;">
          <label style="margin:0;">Rich Text ${isVis ? "(Visual — Tab to indent, click formulas to edit)" : "(Code — **bold**, __underline__, ==mark==, - list, 1. num, $...$)"}</label>
        </div>
        ${_wrInlineFormatToolbar(taId, { lists: true })}
        ${isVis
          ? `<div id="${taId}" class="wr-vis-rte is-multiline" style="margin-top:6px;" contenteditable="true"
               data-placeholder="Write paragraphs, bullet lists, or numbered steps — click ∑ Formula to insert native PowerPoint math..."
               onkeydown="wrHandleRichEditorKeydown(event, '${taId}')"
               onkeyup="wrSaveVisualRange('${taId}')" onmouseup="wrSaveVisualRange('${taId}')"
               onclick="wrHandleVisualEditorClick(event, '${taId}')"
               oninput="wrUpdateBlockField(${sIdx}, '${blk.id}', 'body', wrSerializeVisualEditor(this, true))">${wrMarkupToVisualEditorHtml(blk.body || "", true)}</div>`
          : `<textarea id="${taId}" rows="5" class="wr-expandable-ta" style="margin-top:6px;" onkeydown="wrHandleRichEditorKeydown(event, '${taId}')" oninput="wrUpdateBlockField(${sIdx}, '${blk.id}', 'body', this.value)"
               placeholder="Write concise paragraphs, - bullet items, or 1. numbered steps. Use $E_g = 0.62\\text{ eV}$ for native PowerPoint math.">${_wrEsc(blk.body || "")}</textarea>`}
      </div>
    `;
  } else if (blk.type === "bullets") {
    const taId = isVis ? `wr-bul-vis-${blk.id}` : `wr-bul-ta-${blk.id}`;
    const lsCls = `ls-${blk.listStyle || "square"}`;
    bodyHtml = `
      <div class="form-group" style="margin-bottom:8px;">
        <label>Block Heading (Optional)</label>
        <input type="text" value="${_wrEsc(blk.heading || "")}" oninput="wrUpdateBlockField(${sIdx}, '${blk.id}', 'heading', this.value)"
          placeholder="e.g. Key Simulation Parameters" />
      </div>
      <div class="form-group" style="margin-bottom:0;">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px; margin-bottom:5px;">
          <label style="margin:0;">List Items ${isVis ? "(Visual — Enter for new item, Tab to sub-indent, click formulas to edit)" : "(Code — one item per line, 2 spaces to sub-indent)"}</label>
        </div>
        ${_wrInlineFormatToolbar(taId, { lists: true })}
        ${isVis
          ? `<div id="${taId}" class="wr-vis-rte is-bullets ${lsCls}" style="margin-top:6px;" contenteditable="true"
               data-placeholder="Press Enter to add items, Tab to create sub-items..."
               onkeydown="wrHandleRichEditorKeydown(event, '${taId}')"
               onkeyup="wrSaveVisualRange('${taId}')" onmouseup="wrSaveVisualRange('${taId}')"
               onclick="wrHandleVisualEditorClick(event, '${taId}')"
               oninput="wrUpdateBulletsItems(${sIdx}, '${blk.id}', wrSerializeVisualEditor(this, true))">${wrMarkupToVisualEditorHtml((blk.items || []).join("\n"), true)}</div>`
          : `<textarea id="${taId}" rows="5" class="wr-expandable-ta" style="margin-top:6px;" onkeydown="wrHandleRichEditorKeydown(event, '${taId}')" oninput="wrUpdateBulletsItems(${sIdx}, '${blk.id}', this.value)"
               placeholder="4×4×1 Janus MoSi2N2P2 supercell with 20 Å vacuum">${_wrEsc((blk.items || []).join("\n"))}</textarea>`}
      </div>
    `;
  } else if (blk.type === "callout") {
    const taId = isVis ? `wr-cal-vis-${blk.id}` : `wr-cal-ta-${blk.id}`;
    bodyHtml = `
      <div class="grid-2" style="gap:10px; margin-bottom:8px;">
        <div class="form-group" style="margin-bottom:0;">
          <label>Highlight Heading</label>
          <input type="text" value="${_wrEsc(blk.heading || "")}" oninput="wrUpdateBlockField(${sIdx}, '${blk.id}', 'heading', this.value)"
            placeholder="e.g. Key Physical Conclusion" />
        </div>
        <div class="form-group" style="margin-bottom:0;">
          <label>Accent Style</label>
          <select onchange="wrUpdateBlockField(${sIdx}, '${blk.id}', 'accent', this.value, true)">
            <option value="green" ${(blk.accent || "green") === "green" ? "selected" : ""}>SKKU Green (Primary Finding)</option>
            <option value="amber" ${blk.accent === "amber" ? "selected" : ""}>Warm Amber (Note / Caution)</option>
            <option value="blue" ${blk.accent === "blue" ? "selected" : ""}>Slate Blue (Next Step)</option>
          </select>
        </div>
      </div>
      <div class="form-group" style="margin-bottom:0;">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px; margin-bottom:5px;">
          <label style="margin:0;">Highlight Content ${isVis ? "(Visual — supports lists, numbering, colors &amp; formulas)" : "(Code — **bold**, - list, 1. num &amp; $...$)"}</label>
        </div>
        ${_wrInlineFormatToolbar(taId, { lists: true })}
        ${isVis
          ? `<div id="${taId}" class="wr-vis-rte is-multiline" style="margin-top:6px;" contenteditable="true"
               data-placeholder="Summarize key conclusion or next-week plan..."
               onkeydown="wrHandleRichEditorKeydown(event, '${taId}')"
               onkeyup="wrSaveVisualRange('${taId}')" onmouseup="wrSaveVisualRange('${taId}')"
               onclick="wrHandleVisualEditorClick(event, '${taId}')"
               oninput="wrUpdateBlockField(${sIdx}, '${blk.id}', 'body', wrSerializeVisualEditor(this, true))">${wrMarkupToVisualEditorHtml(blk.body || "", true)}</div>`
          : `<textarea id="${taId}" rows="4" class="wr-expandable-ta" style="margin-top:6px;" onkeydown="wrHandleRichEditorKeydown(event, '${taId}')" oninput="wrUpdateBlockField(${sIdx}, '${blk.id}', 'body', this.value)"
               placeholder="Summarize key conclusion or next-week plan...">${_wrEsc(blk.body || "")}</textarea>`}
      </div>
    `;
  } else if (blk.type === "table") {
    const headers = Array.isArray(blk.headers) ? blk.headers : ["System", "$E_g$ (eV)", "$E_f$ (eV)"];
    const rows = Array.isArray(blk.rows) ? blk.rows : [];
    bodyHtml = `
      <div style="display:flex; justify-content:space-between; align-items:flex-end; gap:8px; flex-wrap:wrap; margin-bottom:8px;">
        <div class="form-group" style="flex:1; min-width:200px; margin-bottom:0;">
          <label>Table Caption / Heading (Optional)</label>
          <input type="text" value="${_wrEsc(blk.heading || "")}" oninput="wrUpdateBlockField(${sIdx}, '${blk.id}', 'heading', this.value)"
            placeholder="e.g. Table 1. Calculated defect formation energies" />
        </div>
        <div style="display:flex; gap:5px; flex-wrap:wrap;">
          ${isVis ? `<button type="button" class="wr-mini-math-btn" onmousedown="event.preventDefault()" onclick="wrInsertFormulaIntoActiveTableCell('${blk.id}')" title="Insert formula into focused cell">∑ Cell Formula</button>` : ""}
          <button type="button" class="btn btn-outline btn-sm" onclick="wrTableAddRow(${sIdx}, '${blk.id}')">+ Row</button>
          <button type="button" class="btn btn-outline btn-sm" onclick="wrTableAddCol(${sIdx}, '${blk.id}')">+ Col</button>
          <button type="button" class="btn btn-outline btn-sm" onclick="wrTableImportStructures(${sIdx}, '${blk.id}')">💎 CIFs</button>
          <button type="button" class="btn btn-outline btn-sm" onclick="wrTablePasteTsv(${sIdx}, '${blk.id}')">📋 TSV</button>
        </div>
      </div>
      <div style="overflow-x:auto;">
        <table class="wr-edit-table">
          <thead>
            <tr>
              ${headers.map((h, ci) => {
                const cid = `wr-tbl-c-${blk.id}-h-${ci}`;
                return `
                  <th>
                    <div style="display:flex; gap:3px; align-items:center;">
                      ${isVis
                        ? `<div id="${cid}" class="wr-tbl-vis-cell" style="flex:1; font-weight:700;" contenteditable="true"
                             onfocus="WR_STUDIO.activeTableCellId='${cid}'" onkeyup="wrSaveVisualRange('${cid}')" onmouseup="wrSaveVisualRange('${cid}')"
                             onclick="wrHandleVisualEditorClick(event, '${cid}')"
                             oninput="wrTableUpdateCell(${sIdx}, '${blk.id}', -1, ${ci}, wrSerializeVisualEditor(this, false))">${wrMarkupToVisualEditorHtml(h, false)}</div>`
                        : `<input type="text" value="${_wrEsc(h)}" oninput="wrTableUpdateCell(${sIdx}, '${blk.id}', -1, ${ci}, this.value)" />`}
                      ${headers.length > 1 ? `<button type="button" class="wr-tbl-del-btn" title="Remove column" onclick="wrTableDelCol(${sIdx}, '${blk.id}', ${ci})">✕</button>` : ""}
                    </div>
                  </th>`;
              }).join("")}
              <th style="width:28px;"></th>
            </tr>
          </thead>
          <tbody>
            ${rows.map((r, ri) => `
              <tr>
                ${headers.map((_, ci) => {
                  const cid = `wr-tbl-c-${blk.id}-${ri}-${ci}`;
                  return `<td>${isVis
                    ? `<div id="${cid}" class="wr-tbl-vis-cell" contenteditable="true"
                         onfocus="WR_STUDIO.activeTableCellId='${cid}'" onkeyup="wrSaveVisualRange('${cid}')" onmouseup="wrSaveVisualRange('${cid}')"
                         onclick="wrHandleVisualEditorClick(event, '${cid}')"
                         oninput="wrTableUpdateCell(${sIdx}, '${blk.id}', ${ri}, ${ci}, wrSerializeVisualEditor(this, false))">${wrMarkupToVisualEditorHtml(r[ci] ?? "", false)}</div>`
                    : `<input type="text" value="${_wrEsc(r[ci] ?? "")}" oninput="wrTableUpdateCell(${sIdx}, '${blk.id}', ${ri}, ${ci}, this.value)" />`}</td>`;
                }).join("")}
                <td><button type="button" class="wr-tbl-del-btn" title="Remove row" onclick="wrTableDelRow(${sIdx}, '${blk.id}', ${ri})">✕</button></td>
              </tr>
            `).join("")}
          </tbody>
        </table>
      </div>
    `;
  }

  return `
    <div class="wr-editor-card">
      <div class="wr-editor-hdr">
        <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
          <span style="font-size:12px; font-weight:800; color:var(--text-secondary);">Slide ${sIdx + 2} Blocks:</span>
          ${pills}
        </div>
        <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap; flex-shrink:0;">
          ${_wrModeSwitchHtml()}
          <button type="button" class="btn btn-danger btn-sm" onclick="wrDeleteBlock(${sIdx}, '${blk.id}')">🗑️ Delete</button>
        </div>
      </div>
      ${styleSubbar}
      ${freeGeomStrip}
      <div style="margin-top:8px;">${bodyHtml}</div>
    </div>
    ${notesHtml}
  `;
}

function wrInsertFormulaIntoActiveTableCell(blkId) {
  const cid = WR_STUDIO.activeTableCellId && WR_STUDIO.activeTableCellId.includes(blkId)
    ? WR_STUDIO.activeTableCellId
    : `wr-tbl-c-${blkId}-h-0`;
  const cell = document.getElementById(cid);
  if (!cell) return;
  wrSaveVisualRange(cid);
  wrOpenEquationModal({ mode: "inline", targetId: cid });
}
window.wrInsertFormulaIntoActiveTableCell = wrInsertFormulaIntoActiveTableCell;

// ----------------------------------------------------------------------------
// Inline Cursor Formatting Helpers & Dual-Mode Scientific Equation Composer
// ----------------------------------------------------------------------------

function wrInsertAtCursor(elId, snippet) {
  const el = document.getElementById(elId);
  if (!el) return;
  const s = el.selectionStart ?? el.value.length;
  const e = el.selectionEnd ?? el.value.length;
  el.value = el.value.slice(0, s) + snippet + el.value.slice(e);
  const pos = s + snippet.length;
  el.focus();
  el.setSelectionRange(pos, pos);
  el.dispatchEvent(new Event("input", { bubbles: true }));
}
window.wrInsertAtCursor = wrInsertAtCursor;

function wrWrapSelection(elId, prefix, suffix) {
  const el = document.getElementById(elId);
  if (!el) return;
  const s = el.selectionStart ?? el.value.length;
  const e = el.selectionEnd ?? el.value.length;
  const sel = el.value.slice(s, e) || "text";
  el.value = el.value.slice(0, s) + prefix + sel + suffix + el.value.slice(e);
  el.focus();
  el.setSelectionRange(s + prefix.length, s + prefix.length + sel.length);
  el.dispatchEvent(new Event("input", { bubbles: true }));
}
window.wrWrapSelection = wrWrapSelection;

function wrInsertTexToken(elId, snippet, backOff = 0) {
  const el = document.getElementById(elId);
  if (!el) return;
  const s = el.selectionStart ?? el.value.length;
  const e = el.selectionEnd ?? el.value.length;
  el.value = el.value.slice(0, s) + snippet + el.value.slice(e);
  const pos = Math.max(0, s + snippet.length - backOff);
  el.focus();
  el.setSelectionRange(pos, pos);
  el.dispatchEvent(new Event("input", { bubbles: true }));
}
window.wrInsertTexToken = wrInsertTexToken;

function wrInsertModalSymbol(codeTok, backOff = 0, visualTok = "") {
  const st = WR_STUDIO.eqModalState;
  if (st && st.uiMode === "visual") {
    const mf = document.getElementById("wr-eqm-mathfield-host-mf");
    if (mf && typeof mf.executeCommand === "function") {
      mf.focus();
      mf.executeCommand(["insert", visualTok || codeTok]);
      const tex = _wrTexFromMathField(mf.value);
      const texEl = document.getElementById("wr-eqm-tex");
      if (texEl) texEl.value = tex;
      wrUpdateEqModalPreview();
      return;
    }
  }
  wrInsertTexToken("wr-eqm-tex", codeTok, backOff);
}
window.wrInsertModalSymbol = wrInsertModalSymbol;

function wrAddEquationLine() {
  const texEl = document.getElementById("wr-eqm-tex");
  const cur = (texEl?.value || "").trim();
  const nextTex = cur ? `${cur} \\\\ E = ` : "E = ";
  if (texEl) texEl.value = nextTex;
  const mf = document.getElementById("wr-eqm-mathfield-host-mf");
  if (mf) {
    try { mf.value = _wrTexForMathField(nextTex); mf.focus(); } catch (_) {}
  }
  wrUpdateEqModalPreview();
}
window.wrAddEquationLine = wrAddEquationLine;

function wrSetEqModalMode(uiMode) {
  if (!WR_STUDIO.eqModalState) return;
  const next = uiMode === "code" ? "code" : "visual";
  WR_STUDIO.eqModalState.uiMode = next;
  WR_STUDIO.editorMode = next;
  try { localStorage.setItem("wr_editor_mode_pref", next); } catch (_) {}

  document.getElementById("wr-eqm-mode-visual")?.classList.toggle("active", next === "visual");
  document.getElementById("wr-eqm-mode-code")?.classList.toggle("active", next === "code");

  const visWrap = document.getElementById("wr-eqm-visual-wrap");
  const codeWrap = document.getElementById("wr-eqm-code-wrap");
  const legVis = document.getElementById("wr-eqm-legend-vis");
  const legCode = document.getElementById("wr-eqm-legend");
  const texEl = document.getElementById("wr-eqm-tex");

  if (visWrap) visWrap.style.display = next === "visual" ? "block" : "none";
  if (codeWrap) codeWrap.style.display = next === "code" ? "block" : "none";
  if (legVis) legVis.style.display = next === "visual" ? "block" : "none";
  if (legCode) legCode.style.display = next === "code" ? "block" : "none";

  if (next === "visual") {
    const mf = document.getElementById("wr-eqm-mathfield-host-mf");
    const curTex = texEl?.value || "";
    if (mf) {
      try { mf.value = _wrTexForMathField(curTex); } catch (_) {}
    } else {
      _wrMountMathField("wr-eqm-mathfield-host", curTex, (clean) => {
        if (texEl) texEl.value = clean;
        wrUpdateEqModalPreview();
      });
    }
    if (legVis && legCode) legVis.innerHTML = wrMarkupToVisualEditorHtml(legCode.value || "", true);
  } else {
    if (legCode && legVis) legCode.value = wrSerializeVisualEditor(legVis, true);
  }
  wrUpdateEqModalPreview();
}
window.wrSetEqModalMode = wrSetEqModalMode;

function wrSyncEqModalFromCode() {
  const tex = document.getElementById("wr-eqm-tex")?.value || "";
  const mf = document.getElementById("wr-eqm-mathfield-host-mf");
  if (mf) { try { mf.value = _wrTexForMathField(tex); } catch (_) {} }
  wrUpdateEqModalPreview();
}
window.wrSyncEqModalFromCode = wrSyncEqModalFromCode;

function wrSyncModalLegendFromVisual() {
  const legVis = document.getElementById("wr-eqm-legend-vis");
  const legCode = document.getElementById("wr-eqm-legend");
  if (legVis && legCode) legCode.value = wrSerializeVisualEditor(legVis, true);
  wrUpdateEqModalPreview();
}
window.wrSyncModalLegendFromVisual = wrSyncModalLegendFromVisual;

function wrSyncModalLegendFromCode() {
  const legVis = document.getElementById("wr-eqm-legend-vis");
  const legCode = document.getElementById("wr-eqm-legend");
  if (legVis && legCode) legVis.innerHTML = wrMarkupToVisualEditorHtml(legCode.value || "", true);
  wrUpdateEqModalPreview();
}
window.wrSyncModalLegendFromCode = wrSyncModalLegendFromCode;

function wrModalLegendFmt(cmd) {
  const isVis = WR_STUDIO.eqModalState?.uiMode !== "code";
  wrVisualFormatCmd(isVis ? "wr-eqm-legend-vis" : "wr-eqm-legend", cmd);
}
window.wrModalLegendFmt = wrModalLegendFmt;

function wrOpenEquationModal(cfg = {}) {
  const modal = document.getElementById("wr-eq-modal");
  if (!modal) return;
  const mode = cfg.mode === "inline" ? "inline" : "block";
  const uiMode = WR_STUDIO.editorMode === "code" ? "code" : "visual";
  WR_STUDIO.eqModalState = { ...cfg, mode, uiMode, activePresetIdx: -1 };

  const titleEl = document.getElementById("wr-eqm-title");
  const blkMetaEl = document.getElementById("wr-eqm-block-meta");
  const applyBtn = document.getElementById("wr-eqm-apply-btn");
  const texEl = document.getElementById("wr-eqm-tex");
  const numEl = document.getElementById("wr-eqm-num");
  const hdrEl = document.getElementById("wr-eqm-heading");
  const legEl = document.getElementById("wr-eqm-legend");
  const legVis = document.getElementById("wr-eqm-legend-vis");

  let initTex = "";
  let initNum = "";
  let initHdr = "";
  let initLeg = "";

  if (mode === "block") {
    const sl = WR_STUDIO.deck?.slides?.[cfg.slideIdx];
    const blk = sl?.blocks?.find(b => b.id === cfg.blkId);
    if (blk) {
      initTex = blk.tex || "";
      initNum = blk.eqNumber || "";
      initHdr = blk.heading || "";
      initLeg = blk.legend || "";
    }
    if (titleEl) titleEl.textContent = "∑ Scientific Equation Composer — Display Equation Block";
    if (blkMetaEl) blkMetaEl.style.display = "grid";
    if (applyBtn) applyBtn.textContent = "✔ Apply Equation to Slide";
  } else {
    if (cfg.chipEl) {
      initTex = cfg.chipEl.dataset?.tex || "";
      if (titleEl) titleEl.textContent = "∑ Edit Inline Formula Visually";
      if (applyBtn) applyBtn.textContent = "✔ Update Inline Formula";
    } else {
      const target = document.getElementById(cfg.targetId);
      if (target && !target.isContentEditable) {
        WR_STUDIO.eqModalState.selStart = target.selectionStart ?? target.value.length;
        WR_STUDIO.eqModalState.selEnd = target.selectionEnd ?? target.value.length;
        const sel = target.value.slice(WR_STUDIO.eqModalState.selStart, WR_STUDIO.eqModalState.selEnd).trim();
        if (sel.startsWith("$") && sel.endsWith("$")) initTex = sel.replace(/^\$+|\$+$/g, "").trim();
        else if (sel) initTex = sel;
      }
      if (titleEl) titleEl.textContent = "∑ Insert Inline Scientific Formula";
      if (applyBtn) applyBtn.textContent = "✔ Insert Formula";
    }
    if (blkMetaEl) blkMetaEl.style.display = "none";
  }

  const finalTex = initTex || (mode === "block" ? WR_EQ_PRESETS[0].tex : "\\alpha_R = \\frac{2E_R}{k_R}");
  if (texEl) texEl.value = finalTex;
  if (numEl) numEl.value = initNum;
  if (hdrEl) hdrEl.value = initHdr;
  if (legEl) legEl.value = initLeg;
  if (legVis) legVis.innerHTML = wrMarkupToVisualEditorHtml(initLeg, true);

  // Mount fresh MathLive PowerPoint-style editor
  _wrMountMathField("wr-eqm-mathfield-host", finalTex, (clean) => {
    if (texEl) texEl.value = clean;
    wrUpdateEqModalPreview();
  });

  // Populate palettes once
  const stHost = document.getElementById("wr-eqm-pal-structures");
  if (stHost && !stHost.dataset.built) {
    stHost.dataset.built = "1";
    stHost.innerHTML = WR_EQ_STRUCT_KEYS.map(([lbl, tok, back, tip, vTok]) => {
      const escC = tok.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
      const escV = (vTok || tok).replace(/\\/g, "\\\\").replace(/'/g, "\\'");
      return `<button type="button" class="wr-eqm-key" title="${_wrEsc(tip)}" onmousedown="event.preventDefault()" onclick="wrInsertModalSymbol('${escC}', ${back}, '${escV}')">${_wrEsc(lbl)}</button>`;
    }).join("");
  }
  const syHost = document.getElementById("wr-eqm-pal-symbols");
  if (syHost && !syHost.dataset.built) {
    syHost.dataset.built = "1";
    syHost.innerHTML = WR_EQ_SYMBOL_KEYS.map(([lbl, tok]) => {
      const escC = tok.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
      return `<button type="button" class="wr-eqm-key" title="${_wrEsc(tok)}" onmousedown="event.preventDefault()" onclick="wrInsertModalSymbol('${escC}', 0, '${escC}')">${_wrEsc(lbl)}</button>`;
    }).join("");
  }
  const prHost = document.getElementById("wr-eqm-pal-presets");
  if (prHost && !prHost.dataset.built) {
    prHost.dataset.built = "1";
    prHost.innerHTML = WR_EQ_PRESETS.map((p, idx) =>
      `<button type="button" class="wr-eqm-preset" data-preset-idx="${idx}" onclick="wrApplyEqPreset(${idx})">${_wrEsc(p.name)}</button>`
    ).join("");
  }
  // Highlight matching preset if current tex matches one
  const matchedIdx = WR_EQ_PRESETS.findIndex(p => p.tex.trim() === finalTex.trim());
  document.querySelectorAll("#wr-eqm-pal-presets .wr-eqm-preset").forEach((b, i) => b.classList.toggle("is-active", i === matchedIdx));

  wrSwitchEqPaletteTab("structures");
  wrSetEqModalMode(uiMode);
  modal.classList.add("open");
  setTimeout(() => {
    if (uiMode === "visual") document.getElementById("wr-eqm-mathfield-host-mf")?.focus();
    else texEl?.focus();
  }, 50);
}
window.wrOpenEquationModal = wrOpenEquationModal;

function wrCloseEquationModal() {
  document.getElementById("wr-eq-modal")?.classList.remove("open");
}
window.wrCloseEquationModal = wrCloseEquationModal;

function wrSwitchEqPaletteTab(tabId) {
  ["structures", "symbols", "presets"].forEach(k => {
    const btn = document.getElementById(`wr-eqm-tab-${k}`);
    const pane = document.getElementById(`wr-eqm-pal-${k}`);
    if (btn) btn.classList.toggle("active", k === tabId);
    if (pane) pane.style.display = k === tabId ? "flex" : "none";
  });
}
window.wrSwitchEqPaletteTab = wrSwitchEqPaletteTab;

// Selecting ANY preset ALWAYS auto-fills Equation + Heading + Variable Definitions (Visual & Code)!
function wrApplyEqPreset(idx) {
  const p = WR_EQ_PRESETS[idx];
  if (!p) return;
  const texEl = document.getElementById("wr-eqm-tex");
  const hdrEl = document.getElementById("wr-eqm-heading");
  const legEl = document.getElementById("wr-eqm-legend");
  const legVis = document.getElementById("wr-eqm-legend-vis");
  const numEl = document.getElementById("wr-eqm-num");
  const mf = document.getElementById("wr-eqm-mathfield-host-mf");

  if (texEl) texEl.value = p.tex;
  if (mf) { try { mf.value = _wrTexForMathField(p.tex); } catch (_) {} }

  if (WR_STUDIO.eqModalState?.mode === "block") {
    if (hdrEl) hdrEl.value = p.name;
    if (legEl) legEl.value = p.legend;
    if (legVis) legVis.innerHTML = wrMarkupToVisualEditorHtml(p.legend, true);
    if (numEl && !numEl.value.trim()) numEl.value = p.tag;
  }

  document.querySelectorAll("#wr-eqm-pal-presets .wr-eqm-preset").forEach((b, i) => b.classList.toggle("is-active", i === idx));
  wrUpdateEqModalPreview();
}
window.wrApplyEqPreset = wrApplyEqPreset;

function wrUpdateEqModalPreview() {
  const tex = document.getElementById("wr-eqm-tex")?.value || "";
  const num = (document.getElementById("wr-eqm-num")?.value || "").trim();
  const leg = (document.getElementById("wr-eqm-legend")?.value || "").trim();
  const prevEl = document.getElementById("wr-eqm-preview-math");
  const numPrev = document.getElementById("wr-eqm-preview-num");
  const legPrev = document.getElementById("wr-eqm-preview-legend");
  const ommlStat = document.getElementById("wr-eqm-omml-status");
  const isDisp = WR_STUDIO.eqModalState?.mode !== "inline";

  if (prevEl) {
    const lines = isDisp ? wrSplitDisplayEquations(tex) : [tex];
    prevEl.innerHTML = lines.length
      ? lines.map(l => `<div>${wrRenderLatexHtml(l, isDisp)}</div>`).join("")
      : `<span style="color:#94a3b8; font-size:13px;">Type math or click a symbol/preset below...</span>`;
  }
  if (numPrev) {
    numPrev.textContent = (isDisp && num) ? `(${num.replace(/^\(|\)$/g, "")})` : "";
    numPrev.style.display = (isDisp && num) ? "block" : "none";
  }
  if (legPrev) {
    if (isDisp && leg) {
      legPrev.innerHTML = wrFormatScientificHtml(leg);
      legPrev.style.display = "block";
    } else {
      legPrev.style.display = "none";
    }
  }
  if (ommlStat) {
    try {
      const lines = isDisp ? wrSplitDisplayEquations(tex) : [tex];
      let nodes = 0;
      lines.forEach(l => {
        const xml = wrAstToOmmlInner(wrParseLatexToAst(l), { fontSizePt: 20 });
        nodes += (xml.match(/<m:/g) || []).length;
      });
      ommlStat.textContent = `✅ Native PowerPoint OMML Ready (${nodes} XML math nodes · Editable in PowerPoint)`;
      ommlStat.style.color = "#196B24";
    } catch (e) {
      ommlStat.textContent = `⚠️ Check syntax: ${e.message}`;
      ommlStat.style.color = "#b45309";
    }
  }
}
window.wrUpdateEqModalPreview = wrUpdateEqModalPreview;

function wrConfirmEquationModal() {
  const st = WR_STUDIO.eqModalState;
  const mf = document.getElementById("wr-eqm-mathfield-host-mf");
  const texEl = document.getElementById("wr-eqm-tex");
  if (st?.uiMode === "visual" && mf && mf.value) {
    if (texEl) texEl.value = _wrTexFromMathField(mf.value);
  }
  const tex = (texEl?.value || "").trim();
  if (!st || !tex) {
    if (typeof showToast === "function") showToast("Please enter a formula or choose a preset.", "warn");
    return;
  }

  if (st.mode === "block") {
    const sl = WR_STUDIO.deck?.slides?.[st.slideIdx];
    const blk = sl?.blocks?.find(b => b.id === st.blkId);
    if (blk) {
      _wrPushUndoSnapshot();
      blk.tex = tex;
      blk.eqNumber = (document.getElementById("wr-eqm-num")?.value || "").trim();
      blk.heading = (document.getElementById("wr-eqm-heading")?.value || "").trim();
      const legVal = st.uiMode === "visual"
        ? wrSerializeVisualEditor(document.getElementById("wr-eqm-legend-vis"), true)
        : (document.getElementById("wr-eqm-legend")?.value || "");
      blk.legend = legVal.trim();
      wrStudioRender();
      _wrScheduleAutoSave();
    }
  } else {
    const cleanInlineTex = tex.replace(/\s*\n\s*/g, " ");
    const target = document.getElementById(st.targetId);
    if (st.chipEl && target && target.contains(st.chipEl)) {
      st.chipEl.dataset.tex = cleanInlineTex;
      st.chipEl.innerHTML = wrRenderLatexHtml(cleanInlineTex, false);
      target.dispatchEvent(new Event("input", { bubbles: true }));
    } else if (target && target.isContentEditable) {
      target.focus();
      const sel = window.getSelection();
      let rng = null;
      if (WR_STUDIO.savedVisRange && WR_STUDIO.savedVisRange.elId === st.targetId) {
        rng = WR_STUDIO.savedVisRange.range;
      } else {
        rng = document.createRange();
        rng.selectNodeContents(target);
        rng.collapse(false);
      }
      sel.removeAllRanges();
      sel.addRange(rng);
      rng.deleteContents();
      const tmp = document.createElement("span");
      tmp.innerHTML = _wrMakeVisMathChipHtml(cleanInlineTex);
      const chipNode = tmp.firstChild;
      const spaceNode = document.createTextNode(" ");
      rng.insertNode(spaceNode);
      rng.insertNode(chipNode);
      rng.setStartAfter(spaceNode);
      rng.collapse(true);
      sel.removeAllRanges();
      sel.addRange(rng);
      target.dispatchEvent(new Event("input", { bubbles: true }));
    } else if (target) {
      const s = st.selStart ?? target.value.length;
      const e = st.selEnd ?? target.value.length;
      const wrapped = `$${cleanInlineTex}$`;
      target.value = target.value.slice(0, s) + wrapped + target.value.slice(e);
      target.focus();
      const pos = s + wrapped.length;
      target.setSelectionRange(pos, pos);
      target.dispatchEvent(new Event("input", { bubbles: true }));
    }
  }
  wrCloseEquationModal();
}
window.wrConfirmEquationModal = wrConfirmEquationModal;

// ----------------------------------------------------------------------------
// Free-Canvas Direct Drag, 8-Handle Resize, Magnetic Snap Guides & Arrange Studio (v396)
// ----------------------------------------------------------------------------

function wrToggleSnapEnabled() {
  WR_STUDIO.snapEnabled = !WR_STUDIO.snapEnabled;
  try { localStorage.setItem("wr_snap_enabled", WR_STUDIO.snapEnabled ? "1" : "0"); } catch (_) {}
  wrStudioRender();
  if (typeof showToast === "function") {
    showToast(WR_STUDIO.snapEnabled ? "🧲 Magnetic alignment guides & grid snap ON" : "🧲 Snap guides OFF (freehand precision)", "info");
  }
}
window.wrToggleSnapEnabled = wrToggleSnapEnabled;

function wrToggleAspectLock() {
  WR_STUDIO.aspectLock = !WR_STUDIO.aspectLock;
  try { localStorage.setItem("wr_aspect_lock", WR_STUDIO.aspectLock ? "1" : "0"); } catch (_) {}
  wrStudioRender();
  if (typeof showToast === "function") {
    showToast(WR_STUDIO.aspectLock ? "🔒 Image aspect ratio locked on corner resize" : "🔓 Image free stretch enabled on corner resize", "info");
  }
}
window.wrToggleAspectLock = wrToggleAspectLock;

function wrUnlockFreeAndSelect(sIdx, blkId) {
  const sl = WR_STUDIO.deck?.slides?.[sIdx];
  if (!sl) return;
  if (sl.layout !== "free") {
    _wrPushUndoSnapshot();
    const current = wrComputeBlockRects(sl);
    current.forEach(r => {
      r.block.rect = _wrClampRect({ x: r.x, y: r.y, w: r.w, h: r.h });
    });
    sl.layout = "free";
  }
  if (blkId) WR_STUDIO.selectedBlockId = blkId;
  wrStudioRender();
  _wrScheduleAutoSave();
  if (typeof showToast === "function") {
    showToast("🎯 Free Size mode unlocked — drag any object directly or pull any of its 8 handles!", "info");
  }
}
window.wrUnlockFreeAndSelect = wrUnlockFreeAndSelect;

function _wrEnsureFreeRects(sl) {
  if (!sl) return;
  if (sl.layout !== "free") {
    const current = wrComputeBlockRects(sl);
    current.forEach(r => {
      r.block.rect = _wrClampRect({ x: r.x, y: r.y, w: r.w, h: r.h });
    });
    sl.layout = "free";
  } else {
    const computed = wrComputeBlockRects(sl);
    computed.forEach(r => {
      if (!r.block.rect) r.block.rect = _wrClampRect({ x: r.x, y: r.y, w: r.w, h: r.h });
    });
  }
}

function wrAlignBlockOnSlide(sIdx, blkId, alignMode) {
  const sl = WR_STUDIO.deck?.slides?.[sIdx];
  const blk = sl?.blocks?.find(b => b.id === (blkId || WR_STUDIO.selectedBlockId)) || sl?.blocks?.[0];
  if (!sl || !blk) return;
  _wrPushUndoSnapshot();
  _wrEnsureFreeRects(sl);
  const r = _wrClampRect(blk.rect);
  const X0 = 0.28, X1 = WR_SLIDE_W - 0.28, Y0 = 0.54, Y1 = 6.78;
  if (alignMode === "left") r.x = X0;
  else if (alignMode === "center_h") r.x = (WR_SLIDE_W - r.w) / 2;
  else if (alignMode === "right") r.x = X1 - r.w;
  else if (alignMode === "top") r.y = Y0;
  else if (alignMode === "center_v") r.y = Y0 + ((Y1 - Y0) - r.h) / 2;
  else if (alignMode === "bottom") r.y = Y1 - r.h;
  blk.rect = _wrClampRect(r);
  WR_STUDIO.selectedBlockId = blk.id;
  wrStudioRender();
  _wrScheduleAutoSave();
}
window.wrAlignBlockOnSlide = wrAlignBlockOnSlide;

function wrReorderBlockLayer(sIdx, blkId, dir) {
  const sl = WR_STUDIO.deck?.slides?.[sIdx];
  if (!sl || sl.blocks.length < 2) return;
  const idx = sl.blocks.findIndex(b => b.id === (blkId || WR_STUDIO.selectedBlockId));
  if (idx < 0) return;
  _wrPushUndoSnapshot();
  const [item] = sl.blocks.splice(idx, 1);
  if (dir === "front") sl.blocks.push(item);
  else sl.blocks.unshift(item);
  WR_STUDIO.selectedBlockId = item.id;
  wrStudioRender();
  _wrScheduleAutoSave();
  if (typeof showToast === "function") {
    showToast(dir === "front" ? "⬆ Brought object to front (synced to .pptx layer order)" : "⬇ Sent object to back (synced to .pptx layer order)", "info");
  }
}
window.wrReorderBlockLayer = wrReorderBlockLayer;

function wrArrangeSlideObjects(sIdx, preset, targetBlkId = "") {
  const sl = WR_STUDIO.deck?.slides?.[sIdx];
  if (!sl || !sl.blocks.length) return;
  const blocks = sl.blocks;
  const n = blocks.length;
  const X0 = 0.28, Y0 = 0.54, W = 12.773, H = 6.24, GAP = 0.22;

  if (preset === "balance_smart" && sl.layout !== "free") {
    // In Structured Format mode: reset awkward spans, standardize typography & optimize proportions cleanly
    wrAutoFormatSlide(sIdx, false);
    return;
  }

  _wrPushUndoSnapshot();
  _wrEnsureFreeRects(sl);

  if (preset === "fit_aspect") {
    const blk = blocks.find(b => b.id === (targetBlkId || WR_STUDIO.selectedBlockId));
    if (!blk || blk.type !== "image" || !blk.wPx || !blk.hPx) return;
    const cur = _wrClampRect(blk.rect);
    const pad = 0.06;
    const capH = String(blk.caption || "").trim() ? 0.34 : 0;
    const cx = cur.x + cur.w / 2;
    const cy = cur.y + cur.h / 2;
    const ar = Number(blk.wPx) / Number(blk.hPx);
    const availW = Math.max(0.8, cur.w - pad * 2);
    const availH = Math.max(0.6, cur.h - pad * 2 - capH);
    let newImgW, newImgH;
    if (availW / availH > ar) {
      newImgH = availH;
      newImgW = availH * ar;
    } else {
      newImgW = availW;
      newImgH = availW / ar;
    }
    const nw = newImgW + pad * 2;
    const nh = newImgH + pad * 2 + capH;
    blk.rect = _wrClampRect({ x: cx - nw / 2, y: cy - nh / 2, w: nw, h: nh });
    WR_STUDIO.selectedBlockId = blk.id;
    wrStudioRender();
    _wrScheduleAutoSave();
    if (typeof showToast === "function") showToast("📐 Snapped frame tightly to image's native aspect ratio!", "success");
    return;
  }

  if (preset === "equal_row") {
    const cw = (W - GAP * (n - 1)) / n;
    blocks.forEach((b, i) => {
      b.rect = _wrClampRect({ x: X0 + i * (cw + GAP), y: Y0, w: cw, h: H });
    });
  } else if (preset === "equal_stack") {
    const rh = (H - GAP * (n - 1)) / n;
    blocks.forEach((b, i) => {
      b.rect = _wrClampRect({ x: X0, y: Y0 + i * (rh + GAP), w: W, h: rh });
    });
  } else if (preset === "tidy_grid" || preset === "balance_smart") {
    const cols = n <= 1 ? 1 : (n <= 3 ? n : (n === 4 ? 2 : Math.ceil(n / 2)));
    const rows = Math.ceil(n / cols);
    const rh = (H - GAP * (rows - 1)) / rows;
    let idx = 0;
    for (let r = 0; r < rows; r++) {
      const rem = n - idx;
      const rowCols = (r === rows - 1 && rem < cols) ? rem : cols;
      const cw = (W - GAP * (rowCols - 1)) / rowCols;
      for (let c = 0; c < rowCols && idx < n; c++) {
        const b = blocks[idx];
        let bx = X0 + c * (cw + GAP), by = Y0 + r * (rh + GAP), bw = cw, bh = rh;
        // In balance_smart, fit image frames nicely to their aspect ratio centered inside their balanced cell!
        if (preset === "balance_smart" && b.type === "image" && b.wPx && b.hPx) {
          const capH = String(b.caption || "").trim() ? 0.34 : 0;
          const fit = wrFitImageRect({ x: bx, y: by, w: bw, h: bh }, b.wPx, b.hPx, Boolean(capH));
          const tightW = Math.min(bw, fit.w + 0.14);
          const tightH = Math.min(bh, fit.h + 0.14 + capH);
          bx = bx + (bw - tightW) / 2;
          by = by + (bh - tightH) / 2;
          bw = tightW;
          bh = tightH;
        }
        b.rect = _wrClampRect({ x: bx, y: by, w: bw, h: bh });
        idx++;
      }
    }
  } else if (preset === "dist_h" && n >= 3) {
    const sorted = [...blocks].sort((a, b) => (a.rect.x + a.rect.w / 2) - (b.rect.x + b.rect.w / 2));
    const leftEdge = sorted[0].rect.x;
    const rightEdge = sorted[n - 1].rect.x + sorted[n - 1].rect.w;
    const sumW = sorted.reduce((s, b) => s + b.rect.w, 0);
    const gap = Math.max(0.08, (rightEdge - leftEdge - sumW) / (n - 1));
    let curX = leftEdge;
    sorted.forEach(b => {
      b.rect = _wrClampRect({ ...b.rect, x: curX });
      curX += b.rect.w + gap;
    });
  } else if (preset === "dist_v" && n >= 3) {
    const sorted = [...blocks].sort((a, b) => (a.rect.y + a.rect.h / 2) - (b.rect.y + b.rect.h / 2));
    const topEdge = sorted[0].rect.y;
    const botEdge = sorted[n - 1].rect.y + sorted[n - 1].rect.h;
    const sumH = sorted.reduce((s, b) => s + b.rect.h, 0);
    const gap = Math.max(0.08, (botEdge - topEdge - sumH) / (n - 1));
    let curY = topEdge;
    sorted.forEach(b => {
      b.rect = _wrClampRect({ ...b.rect, y: curY });
      curY += b.rect.h + gap;
    });
  } else if (preset === "match_size" && n >= 2) {
    const ref = blocks.find(b => b.id === (targetBlkId || WR_STUDIO.selectedBlockId)) || blocks[0];
    const targetW = ref.rect.w, targetH = ref.rect.h;
    const sameType = blocks.filter(b => b.type === ref.type);
    const targets = (ref.type === "image" && sameType.length >= 2) ? sameType : blocks;
    targets.forEach(b => {
      if (b.id === ref.id) return;
      const cx = b.rect.x + b.rect.w / 2;
      const cy = b.rect.y + b.rect.h / 2;
      b.rect = _wrClampRect({ x: cx - targetW / 2, y: cy - targetH / 2, w: targetW, h: targetH });
    });
  }

  wrStudioRender();
  _wrScheduleAutoSave();
  if (typeof showToast === "function") {
    const labels = {
      equal_row: "⫴ Aligned all objects into an equal row!",
      equal_stack: "☰ Stacked all objects evenly!",
      tidy_grid: "⊞ Organized objects into a tidy balanced grid!",
      balance_smart: "⚖️ Auto-balanced slide objects & aspect ratios!",
      dist_h: "↔ Distributed horizontal spacing evenly!",
      dist_v: "↕ Distributed vertical spacing evenly!",
      match_size: "⤢ Matched object dimensions!"
    };
    showToast(labels[preset] || "✨ Updated slide arrangement!", "success");
  }
}
window.wrArrangeSlideObjects = wrArrangeSlideObjects;

function _wrRenderSnapGuidesAndHud(stageEl, guidesV, guidesH, rect) {
  if (!stageEl) return;
  let overlay = stageEl.querySelector(".wr-snap-overlay");
  if (!overlay) {
    overlay = document.createElement("div");
    overlay.className = "wr-snap-overlay";
    const body = stageEl.querySelector(".wr-content-body") || stageEl;
    body.appendChild(overlay);
  }
  const parts = [];
  (guidesV || []).forEach(gx => {
    parts.push(`<div class="wr-snap-guide-v" style="left:${_pctX(gx)};"></div>`);
  });
  (guidesH || []).forEach(gy => {
    parts.push(`<div class="wr-snap-guide-h" style="top:${_pctY(gy)};"></div>`);
  });
  if (rect) {
    const hudLeft = Math.min(84, Math.max(2, (rect.x / WR_SLIDE_W) * 100));
    const hudTop = Math.max(8, ((rect.y - 0.36) / WR_SLIDE_H) * 100);
    parts.push(`<div class="wr-drag-hud" style="left:${hudLeft.toFixed(2)}%; top:${hudTop.toFixed(2)}%;">X:${rect.x.toFixed(2)}" Y:${rect.y.toFixed(2)}" · ${rect.w.toFixed(2)}"×${rect.h.toFixed(2)}"</div>`);
  }
  overlay.innerHTML = parts.join("");
}

function _wrClearSnapGuides(stageEl) {
  stageEl?.querySelector(".wr-snap-overlay")?.remove();
}

function wrStartBlockBodyDrag(ev, sIdx, blkId) {
  if (ev.button !== 0) return;
  // Don't hijack clicks on quickbar buttons, resize handles, or interactive placeholder controls
  if (ev.target.closest(".wr-blk-quickbar, .wr-resize-handle, .wr-img-miss-acts, button, label, input")) return;
  const startX = ev.clientX, startY = ev.clientY;
  const onProbeMove = (me) => {
    if (Math.hypot(me.clientX - startX, me.clientY - startY) < 4) return;
    window.removeEventListener("pointermove", onProbeMove);
    window.removeEventListener("pointerup", onProbeUp);
    wrStartBlockDrag(ev, sIdx, blkId, "move", { startX, startY });
  };
  const onProbeUp = () => {
    window.removeEventListener("pointermove", onProbeMove);
    window.removeEventListener("pointerup", onProbeUp);
  };
  window.addEventListener("pointermove", onProbeMove);
  window.addEventListener("pointerup", onProbeUp);
}
window.wrStartBlockBodyDrag = wrStartBlockBodyDrag;

function wrStartBlockDrag(ev, sIdx, blkId, mode, initCoords = null) {
  ev.preventDefault();
  ev.stopPropagation();
  const sl = WR_STUDIO.deck?.slides?.[sIdx];
  const blk = sl?.blocks?.find(b => b.id === blkId);
  const stageEl = document.getElementById("wr-stage-canvas");
  if (!sl || !blk || !stageEl) return;

  _wrPushUndoSnapshot();
  WR_STUDIO.selectedBlockId = blkId;
  const stageRect = stageEl.getBoundingClientRect();
  const curRect = _wrClampRect(blk.rect || wrComputeBlockRects(sl).find(r => r.block.id === blkId) || { x: 0.3, y: 0.6, w: 6, h: 2.8 });
  blk.rect = { ...curRect };

  const slotEl = stageEl.querySelector(`.wr-blk-slot[data-blk-id="${blkId}"]`);
  if (slotEl) {
    stageEl.querySelectorAll(".wr-blk-slot.is-selected").forEach(el => el.classList.remove("is-selected"));
    slotEl.classList.add("is-selected", "is-dragging");
  }

  const startX = initCoords ? initCoords.startX : ev.clientX;
  const startY = initCoords ? initCoords.startY : ev.clientY;
  const orig = { ...curRect };
  const origRight = orig.x + orig.w;
  const origBottom = orig.y + orig.h;
  const origRatio = orig.w / Math.max(0.2, orig.h);
  const minW = 1.2, minH = 0.65;

  // Build magnetic snap candidates from slide safe edges, slide center & all sibling blocks
  const snapXTargets = [0.28, WR_SLIDE_W / 2, WR_SLIDE_W - 0.28];
  const snapYTargets = [0.54, 0.54 + 6.24 / 2, 6.78];
  (sl.blocks || []).forEach(other => {
    if (!other || other.id === blkId || !other.rect) return;
    const r = _wrClampRect(other.rect);
    snapXTargets.push(r.x, r.x + r.w / 2, r.x + r.w);
    snapYTargets.push(r.y, r.y + r.h / 2, r.y + r.h);
  });

  const findSnap = (val, targets, tol = 0.11) => {
    let best = null, bestD = tol;
    for (const t of targets) {
      const d = Math.abs(val - t);
      if (d < bestD) { bestD = d; best = t; }
    }
    return best;
  };

  const onMove = (me) => {
    const dxIn = ((me.clientX - startX) / stageRect.width) * WR_SLIDE_W;
    const dyIn = ((me.clientY - startY) / stageRect.height) * WR_SLIDE_H;
    const useSnap = WR_STUDIO.snapEnabled && !me.altKey;
    const step = me.altKey ? 0.01 : 0.05;
    const gridSnap = (v) => Math.round(v / step) * step;
    const guidesV = [], guidesH = [];

    let next = { ...orig };
    if (mode === "move") {
      next.x = gridSnap(orig.x + dxIn);
      next.y = gridSnap(orig.y + dyIn);
      if (useSnap) {
        // Snap left, center, or right edge
        const sL = findSnap(next.x, snapXTargets);
        const sC = findSnap(next.x + next.w / 2, snapXTargets);
        const sR = findSnap(next.x + next.w, snapXTargets);
        if (sC !== null) { next.x = sC - next.w / 2; guidesV.push(sC); }
        else if (sL !== null) { next.x = sL; guidesV.push(sL); }
        else if (sR !== null) { next.x = sR - next.w; guidesV.push(sR); }

        const sT = findSnap(next.y, snapYTargets);
        const sM = findSnap(next.y + next.h / 2, snapYTargets);
        const sB = findSnap(next.y + next.h, snapYTargets);
        if (sM !== null) { next.y = sM - next.h / 2; guidesH.push(sM); }
        else if (sT !== null) { next.y = sT; guidesH.push(sT); }
        else if (sB !== null) { next.y = sB - next.h; guidesH.push(sB); }
      }
    } else {
      const hasE = mode.includes("e");
      const hasW = mode.includes("w");
      const hasS = mode.includes("s");
      const hasN = mode.includes("n");
      const isCorner = (hasE || hasW) && (hasS || hasN);
      const lockAr = isCorner && (blk.type === "image" ? (WR_STUDIO.aspectLock !== me.shiftKey) : me.shiftKey);

      if (hasE) {
        let rEdge = gridSnap(origRight + dxIn);
        if (useSnap) { const s = findSnap(rEdge, snapXTargets); if (s !== null) { rEdge = s; guidesV.push(s); } }
        next.w = Math.max(minW, rEdge - orig.x);
      }
      if (hasW) {
        let lEdge = gridSnap(orig.x + dxIn);
        if (useSnap) { const s = findSnap(lEdge, snapXTargets); if (s !== null) { lEdge = s; guidesV.push(s); } }
        lEdge = Math.min(origRight - minW, Math.max(0.16, lEdge));
        next.x = lEdge;
        next.w = origRight - lEdge;
      }
      if (hasS) {
        let bEdge = gridSnap(origBottom + dyIn);
        if (useSnap) { const s = findSnap(bEdge, snapYTargets); if (s !== null) { bEdge = s; guidesH.push(s); } }
        next.h = Math.max(minH, bEdge - orig.y);
      }
      if (hasN) {
        let tEdge = gridSnap(orig.y + dyIn);
        if (useSnap) { const s = findSnap(tEdge, snapYTargets); if (s !== null) { tEdge = s; guidesH.push(s); } }
        tEdge = Math.min(origBottom - minH, Math.max(0.48, tEdge));
        next.y = tEdge;
        next.h = origBottom - tEdge;
      }

      // Preserve aspect ratio cleanly anchored on the opposite corner!
      if (lockAr) {
        if (Math.abs(dxIn) >= Math.abs(dyIn)) {
          const targetH = Math.max(minH, next.w / origRatio);
          if (hasN) { next.y = origBottom - targetH; next.h = targetH; }
          else { next.h = targetH; }
        } else {
          const targetW = Math.max(minW, next.h * origRatio);
          if (hasW) { next.x = origRight - targetW; next.w = targetW; }
          else { next.w = targetW; }
        }
      }
    }

    next = _wrClampRect(next);
    blk.rect = next;
    if (slotEl) {
      slotEl.style.left = _pctX(next.x);
      slotEl.style.top = _pctY(next.y);
      slotEl.style.width = _pctX(next.w);
      slotEl.style.height = _pctY(next.h);
    }
    _wrRenderSnapGuidesAndHud(stageEl, guidesV, guidesH, next);
  };

  const onUp = () => {
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerup", onUp);
    if (slotEl) slotEl.classList.remove("is-dragging");
    _wrClearSnapGuides(stageEl);
    wrStudioRender();
    _wrScheduleAutoSave();
  };

  window.addEventListener("pointermove", onMove);
  window.addEventListener("pointerup", onUp);
}
window.wrStartBlockDrag = wrStartBlockDrag;

function wrUpdateBlockRect(sIdx, blkId, prop, val) {
  const sl = WR_STUDIO.deck?.slides?.[sIdx];
  const blk = sl?.blocks?.find(b => b.id === blkId);
  if (!blk) return;
  const base = blk.rect || wrComputeBlockRects(sl).find(r => r.block.id === blkId) || { x: 0.3, y: 0.6, w: 6, h: 2.8 };
  blk.rect = _wrClampRect({ ...base, [prop]: Number(val) });
  _wrRefreshStageOnly(sIdx);
  _wrScheduleAutoSave();
}
window.wrUpdateBlockRect = wrUpdateBlockRect;

function wrFocusSelectedBlockEditor(blkId) {
  WR_STUDIO.selectedBlockId = blkId;
  wrStudioRender();
  setTimeout(() => {
    const ed = document.querySelector("#wr-contextual-editor textarea, #wr-contextual-editor input[type='text']");
    ed?.focus();
  }, 30);
}
window.wrFocusSelectedBlockEditor = wrFocusSelectedBlockEditor;

// ----------------------------------------------------------------------------
// Slide & Block Mutations (Live Re-Render + Auto-Save + Undo Stack)
// ----------------------------------------------------------------------------

function wrSelectSlide(idx) {
  WR_STUDIO.activeSlideIndex = Math.max(0, Math.min(WR_STUDIO.deck.slides.length, idx));
  WR_STUDIO.selectedBlockId = null;
  wrStudioRender();
}
window.wrSelectSlide = wrSelectSlide;

function wrSelectBlock(blkId) {
  WR_STUDIO.selectedBlockId = blkId;
  wrStudioRender();
}
window.wrSelectBlock = wrSelectBlock;

function wrUpdateCoverField(field, val) {
  if (!WR_STUDIO.deck) return;
  if (field === "reportDate") {
    WR_STUDIO.deck.reportDate = _wrNormalizeDateDot(val);
    WR_STUDIO.deck.autoDate = false;
  } else {
    WR_STUDIO.deck[field] = val;
  }
  if (field === "autoDate" && val) {
    WR_STUDIO.deck.reportDate = _wrTodayDotDate();
  }
  if (field === "presenter" || field === "coverTitle") {
    const stageEl = document.getElementById("wr-stage-canvas");
    if (stageEl) stageEl.innerHTML = wrRenderCoverSlideHtml(WR_STUDIO.deck, { thumb: false });
    const firstThumb = document.querySelector("#wr-filmstrip-list .wr-thumb-card .wr-thumb-stage");
    if (firstThumb) firstThumb.innerHTML = wrRenderCoverSlideHtml(WR_STUDIO.deck, { thumb: true });
    const firstTitle = document.querySelector("#wr-filmstrip-list .wr-thumb-card .wr-thumb-title");
    if (firstTitle) firstTitle.textContent = `${WR_STUDIO.deck.coverTitle} (${_wrDisplayReportDateDot(WR_STUDIO.deck)})`;
  } else {
    wrStudioRender();
  }
  _wrScheduleAutoSave();
}
window.wrUpdateCoverField = wrUpdateCoverField;

function wrUpdateCoverTopics(text) {
  if (!WR_STUDIO.deck) return;
  WR_STUDIO.deck.coverTopics = String(text || "").split(/\r?\n/);
  const stageEl = document.getElementById("wr-stage-canvas");
  if (stageEl) stageEl.innerHTML = wrRenderCoverSlideHtml(WR_STUDIO.deck, { thumb: false });
  const firstThumb = document.querySelector("#wr-filmstrip-list .wr-thumb-card .wr-thumb-stage");
  if (firstThumb) firstThumb.innerHTML = wrRenderCoverSlideHtml(WR_STUDIO.deck, { thumb: true });
  _wrScheduleAutoSave();
}
window.wrUpdateCoverTopics = wrUpdateCoverTopics;

function wrAddSlide(defaultTitle = "New Section", preset = null) {
  if (!WR_STUDIO.deck) wrLoadDeck();
  _wrPushUndoSnapshot();
  const blocks = [];
  if (preset === "table") {
    blocks.push({
      id: _wrUid("b"), type: "table", heading: "Summary Table",
      headers: ["System / Model", "Method", "Key Result", "Notes"],
      rows: [["MoSi2N2P2 (Pristine)", "PBE + SOC", "$E_g = 0.62\\text{ eV}$", "Reference monolayer"]]
    });
  } else if (preset === "equation") {
    const p0 = WR_EQ_PRESETS[0];
    blocks.push({
      id: _wrUid("b"), type: "equation", heading: p0.name, tex: p0.tex, eqNumber: "1",
      legend: p0.legend, eqStyle: "green", align: "center", span: "auto"
    });
  } else if (preset === "discussion") {
    blocks.push({
      id: _wrUid("b"), type: "bullets", heading: "Key Findings & Interpretation",
      items: ["Summarize major physical trends observed this week.", "Compare calculated properties with literature benchmarks."]
    });
    blocks.push({
      id: _wrUid("b"), type: "callout", heading: "Next Week Plan", accent: "green",
      body: "Complete convergence checks and run SOC band & Berry curvature $\\Omega_z(\\mathbf{k})$ analysis."
    });
  }
  const sl = { id: _wrUid("s"), title: defaultTitle, layout: "auto", notes: "", blocks };
  WR_STUDIO.deck.slides.push(sl);
  WR_STUDIO.activeSlideIndex = WR_STUDIO.deck.slides.length;
  WR_STUDIO.selectedBlockId = blocks[0]?.id || null;
  wrStudioRender();
  _wrScheduleAutoSave();
  setTimeout(() => document.getElementById("wr-active-slide-title-inp")?.select(), 40);
}
window.wrAddSlide = wrAddSlide;

function wrMoveSlide(sIdx, delta) {
  const arr = WR_STUDIO.deck.slides;
  const next = sIdx + delta;
  if (next < 0 || next >= arr.length) return;
  _wrPushUndoSnapshot();
  const [moved] = arr.splice(sIdx, 1);
  arr.splice(next, 0, moved);
  if (WR_STUDIO.activeSlideIndex === sIdx + 1) WR_STUDIO.activeSlideIndex = next + 1;
  wrStudioRender();
  _wrScheduleAutoSave();
}
window.wrMoveSlide = wrMoveSlide;

function wrDuplicateSlide(sIdx) {
  const arr = WR_STUDIO.deck.slides;
  if (!arr[sIdx]) return;
  _wrPushUndoSnapshot();
  const clone = JSON.parse(JSON.stringify(arr[sIdx]));
  clone.id = _wrUid("s");
  clone.title = `${clone.title} (Copy)`;
  clone.blocks = (clone.blocks || []).map(b => ({ ...b, id: _wrUid("b") }));
  arr.splice(sIdx + 1, 0, clone);
  WR_STUDIO.activeSlideIndex = sIdx + 2;
  wrStudioRender();
  _wrScheduleAutoSave();
}
window.wrDuplicateSlide = wrDuplicateSlide;

function wrDeleteSlide(sIdx) {
  const arr = WR_STUDIO.deck.slides;
  if (!arr[sIdx]) return;
  if (arr.length <= 1) {
    if (typeof showToast === "function") showToast("Keep at least 1 content slide in the deck.", "warn");
    return;
  }
  _wrPushUndoSnapshot();
  arr.splice(sIdx, 1);
  if (WR_STUDIO.activeSlideIndex > arr.length) WR_STUDIO.activeSlideIndex = arr.length;
  WR_STUDIO.selectedBlockId = null;
  wrStudioRender();
  _wrScheduleAutoSave();
}
window.wrDeleteSlide = wrDeleteSlide;

function wrUpdateSlideTitle(sIdx, title) {
  const sl = WR_STUDIO.deck?.slides?.[sIdx];
  if (!sl) return;
  sl.title = title;
  const hdrTitle = document.querySelector("#wr-stage-canvas .wr-content-hdr-title");
  if (hdrTitle) hdrTitle.innerHTML = wrFormatScientificHtml(title || `Slide ${sIdx + 2}`);
  const thumbs = document.querySelectorAll("#wr-filmstrip-list .wr-thumb-card");
  if (thumbs[0]) thumbs[0].querySelector(".wr-thumb-stage").innerHTML = wrRenderCoverSlideHtml(WR_STUDIO.deck, { thumb: true });
  if (thumbs[sIdx + 1]) {
    const tEl = thumbs[sIdx + 1].querySelector(".wr-thumb-title");
    if (tEl) tEl.innerHTML = `${wrFormatScientificHtml(title || `Slide ${sIdx + 2}`)} <span style="opacity:0.65;">(${sl.blocks.length})</span>`;
    const stEl = thumbs[sIdx + 1].querySelector(".wr-thumb-stage .wr-content-hdr-title");
    if (stEl) stEl.innerHTML = wrFormatScientificHtml(title || `Slide ${sIdx + 2}`);
  }
  _wrScheduleAutoSave();
}
window.wrUpdateSlideTitle = wrUpdateSlideTitle;

function wrUpdateSlideNotes(sIdx, notes) {
  const sl = WR_STUDIO.deck?.slides?.[sIdx];
  if (!sl) return;
  sl.notes = notes;
  _wrScheduleAutoSave();
}
window.wrUpdateSlideNotes = wrUpdateSlideNotes;

function wrUpdateSlideLayout(sIdx, layout) {
  const sl = WR_STUDIO.deck?.slides?.[sIdx];
  if (!sl) return;
  _wrPushUndoSnapshot();
  if (layout === "free" && sl.layout !== "free") {
    // Snapshot current exact auto-layout coordinates into block.rect so nothing jumps!
    const current = wrComputeBlockRects(sl);
    current.forEach(r => {
      r.block.rect = _wrClampRect({ x: r.x, y: r.y, w: r.w, h: r.h });
    });
  }
  sl.layout = layout || "auto";
  wrStudioRender();
  _wrScheduleAutoSave();
  if (layout === "free" && typeof showToast === "function") {
    showToast("🎯 Free Drag & Resize unlocked — drag ⋮⋮ Move or corner handles to customize layout!", "info");
  }
}
window.wrUpdateSlideLayout = wrUpdateSlideLayout;

function wrAddBlock(sIdx, type, extra = {}) {
  const sl = WR_STUDIO.deck?.slides?.[sIdx];
  if (!sl) return;
  _wrPushUndoSnapshot();
  let blk = { id: _wrUid("b"), type, span: "auto", ...extra };
  if (type === "equation") {
    const eqCount = sl.blocks.filter(b => b.type === "equation").length + 1;
    const preset = WR_EQ_PRESETS[(eqCount - 1) % WR_EQ_PRESETS.length];
    blk = {
      id: _wrUid("eq"),
      type: "equation",
      heading: preset.name,
      tex: preset.tex,
      eqNumber: String(eqCount),
      legend: preset.legend,
      eqStyle: "green",
      align: "center",
      fontSize: 0,
      span: "auto",
      ...extra
    };
  } else if (type === "bullets") {
    blk = {
      id: _wrUid("b"),
      type: "bullets",
      heading: "Key Points",
      items: [
        "First-principles DFT setup (CASTEP / VASP, PBE + DFT-D3 + SOC)",
        "Band gap $E_g$ and formation energy $E_f$ benchmarked against literature"
      ],
      align: "left",
      frame: "none",
      fontSize: 0,
      span: "auto",
      ...extra
    };
  } else if (type === "text") {
    blk = {
      id: _wrUid("txt"),
      type: "text",
      heading: "Physical Analysis",
      body: "Under out-of-plane electric field $E_z$, the broken inversion symmetry induces a strong Rashba splitting $\\alpha_R = 2E_R / k_R$ and finite Berry curvature $\\Omega_z(\\mathbf{k})$.",
      align: "left",
      frame: "soft",
      fontSize: 0,
      span: "auto",
      ...extra
    };
  } else if (type === "table") {
    blk = {
      id: _wrUid("b"),
      type: "table",
      heading: "Calculated Parameters",
      headers: ["Structure / Defect", "$E_g$ (eV)", "$E_f$ (eV)", "Remarks"],
      rows: [
        ["Pristine MoSi2N2P2", "0.62", "0.00", "Direct gap at $K$"],
        ["$V_{\\mathrm{Mo}}$ defect", "0.48", "2.15", "Defect states near VBM"]
      ],
      frame: "none",
      fontSize: 0,
      span: "auto",
      ...extra
    };
  } else if (type === "callout") {
    blk = {
      id: _wrUid("b"),
      type: "callout",
      heading: "Key Takeaway",
      body: "Summarize the primary scientific conclusion or next-week calculation milestone.",
      accent: "green",
      align: "left",
      fontSize: 0,
      span: "auto",
      ...extra
    };
  }
  if (sl.layout === "free" && !blk.rect) {
    const off = (sl.blocks.length % 4) * 0.35;
    blk.rect = _wrClampRect({
      x: 0.45 + off,
      y: 0.72 + off,
      w: type === "equation" ? 8.2 : 5.8,
      h: type === "equation" ? 2.2 : (type === "callout" ? 1.85 : 3.0)
    });
  }
  sl.blocks.push(blk);
  WR_STUDIO.selectedBlockId = blk.id;
  wrStudioRender();
  _wrScheduleAutoSave();
}
window.wrAddBlock = wrAddBlock;

function wrDuplicateBlock(sIdx, blkId) {
  const sl = WR_STUDIO.deck?.slides?.[sIdx];
  if (!sl) return;
  const idx = sl.blocks.findIndex(b => b.id === blkId);
  if (idx < 0) return;
  _wrPushUndoSnapshot();
  const clone = JSON.parse(JSON.stringify(sl.blocks[idx]));
  clone.id = _wrUid("b");
  if (clone.rect) clone.rect = _wrClampRect({ ...clone.rect, x: clone.rect.x + 0.35, y: clone.rect.y + 0.35 });
  sl.blocks.splice(idx + 1, 0, clone);
  WR_STUDIO.selectedBlockId = clone.id;
  wrStudioRender();
  _wrScheduleAutoSave();
}
window.wrDuplicateBlock = wrDuplicateBlock;

function wrMoveBlock(sIdx, blkId, delta) {
  const sl = WR_STUDIO.deck?.slides?.[sIdx];
  if (!sl) return;
  const i = sl.blocks.findIndex(b => b.id === blkId);
  const next = i + delta;
  if (i < 0 || next < 0 || next >= sl.blocks.length) return;
  _wrPushUndoSnapshot();
  const [moved] = sl.blocks.splice(i, 1);
  sl.blocks.splice(next, 0, moved);
  wrStudioRender();
  _wrScheduleAutoSave();
}
window.wrMoveBlock = wrMoveBlock;

function wrToggleBlockSpan(sIdx, blkId) {
  const sl = WR_STUDIO.deck?.slides?.[sIdx];
  const blk = sl?.blocks?.find(b => b.id === blkId);
  if (!blk) return;
  _wrPushUndoSnapshot();
  blk.span = blk.span === "full" ? "auto" : "full";
  wrStudioRender();
  _wrScheduleAutoSave();
}
window.wrToggleBlockSpan = wrToggleBlockSpan;

function wrDeleteBlock(sIdx, blkId) {
  const sl = WR_STUDIO.deck?.slides?.[sIdx];
  if (!sl) return;
  _wrPushUndoSnapshot();
  sl.blocks = sl.blocks.filter(b => b.id !== blkId);
  if (WR_STUDIO.selectedBlockId === blkId) WR_STUDIO.selectedBlockId = sl.blocks[0]?.id || null;
  wrStudioRender();
  _wrScheduleAutoSave();
}
window.wrDeleteBlock = wrDeleteBlock;

function _wrRefreshStageOnly(sIdx) {
  const sl = WR_STUDIO.deck?.slides?.[sIdx];
  if (!sl) return;
  const stageEl = document.getElementById("wr-stage-canvas");
  if (stageEl) stageEl.innerHTML = wrRenderContentSlideHtml(sl, sIdx + 2, sIdx, { thumb: false });
  const thumbs = document.querySelectorAll("#wr-filmstrip-list .wr-thumb-card");
  if (thumbs[sIdx + 1]) {
    thumbs[sIdx + 1].querySelector(".wr-thumb-stage").innerHTML = wrRenderContentSlideHtml(sl, sIdx + 2, sIdx, { thumb: true });
  }
}

function wrUpdateBlockField(sIdx, blkId, field, value, fullRender = false) {
  const blk = WR_STUDIO.deck?.slides?.[sIdx]?.blocks?.find(b => b.id === blkId);
  if (!blk) return;
  blk[field] = value;
  if (fullRender) wrStudioRender();
  else _wrRefreshStageOnly(sIdx);
  _wrScheduleAutoSave();
}
window.wrUpdateBlockField = wrUpdateBlockField;

function wrUpdateBulletsItems(sIdx, blkId, rawText) {
  const blk = WR_STUDIO.deck?.slides?.[sIdx]?.blocks?.find(b => b.id === blkId);
  if (!blk) return;
  blk.items = String(rawText || "").split(/\r?\n/).filter(l => l.trim().length > 0);
  _wrRefreshStageOnly(sIdx);
  _wrScheduleAutoSave();
}
window.wrUpdateBulletsItems = wrUpdateBulletsItems;

// Table Editing Helpers
function wrTableUpdateCell(sIdx, blkId, rIdx, cIdx, val) {
  const blk = WR_STUDIO.deck?.slides?.[sIdx]?.blocks?.find(b => b.id === blkId);
  if (!blk) return;
  if (rIdx === -1) blk.headers[cIdx] = val;
  else if (blk.rows[rIdx]) blk.rows[rIdx][cIdx] = val;
  _wrRefreshStageOnly(sIdx);
  _wrScheduleAutoSave();
}
window.wrTableUpdateCell = wrTableUpdateCell;

function wrTableAddRow(sIdx, blkId) {
  const blk = WR_STUDIO.deck?.slides?.[sIdx]?.blocks?.find(b => b.id === blkId);
  if (!blk) return;
  _wrPushUndoSnapshot();
  blk.rows.push((blk.headers || []).map(() => ""));
  wrStudioRender();
  _wrScheduleAutoSave();
}
window.wrTableAddRow = wrTableAddRow;

function wrTableDelRow(sIdx, blkId, rIdx) {
  const blk = WR_STUDIO.deck?.slides?.[sIdx]?.blocks?.find(b => b.id === blkId);
  if (!blk) return;
  _wrPushUndoSnapshot();
  blk.rows.splice(rIdx, 1);
  wrStudioRender();
  _wrScheduleAutoSave();
}
window.wrTableDelRow = wrTableDelRow;

function wrTableAddCol(sIdx, blkId) {
  const blk = WR_STUDIO.deck?.slides?.[sIdx]?.blocks?.find(b => b.id === blkId);
  if (!blk) return;
  _wrPushUndoSnapshot();
  blk.headers.push(`Col ${blk.headers.length + 1}`);
  blk.rows.forEach(r => r.push(""));
  wrStudioRender();
  _wrScheduleAutoSave();
}
window.wrTableAddCol = wrTableAddCol;

function wrTableDelCol(sIdx, blkId, cIdx) {
  const blk = WR_STUDIO.deck?.slides?.[sIdx]?.blocks?.find(b => b.id === blkId);
  if (!blk || blk.headers.length <= 1) return;
  _wrPushUndoSnapshot();
  blk.headers.splice(cIdx, 1);
  blk.rows.forEach(r => r.splice(cIdx, 1));
  wrStudioRender();
  _wrScheduleAutoSave();
}
window.wrTableDelCol = wrTableDelCol;

function wrTableImportStructures(sIdx, blkId) {
  const blk = WR_STUDIO.deck?.slides?.[sIdx]?.blocks?.find(b => b.id === blkId);
  const structs = Array.isArray(window.STATE?.structures) ? window.STATE.structures : [];
  if (!blk || !structs.length) {
    if (typeof showToast === "function") showToast("No crystal structures available in your library yet.", "warn");
    return;
  }
  _wrPushUndoSnapshot();
  blk.heading = "DFT Calculated Crystal Structures";
  blk.headers = ["Formula", "Space Group", "Code / Func.", "a, b, c (Å)", "$E_g$ (eV)"];
  blk.rows = structs.slice(0, 8).map(s => [
    String(s.chemical_formula || s.name || ""),
    String(s.space_group || s.crystal_system || ""),
    `${s.dft_code || "DFT"} (${s.dft_functional || "PBE"})`,
    `${Number(s.a || 0).toFixed(2)}, ${Number(s.b || 0).toFixed(2)}, ${Number(s.c || 0).toFixed(2)}`,
    `${Number(s.bandgap_ev || 0).toFixed(2)}`
  ]);
  wrStudioRender();
  _wrScheduleAutoSave();
  if (typeof showToast === "function") showToast(`💎 Imported ${blk.rows.length} crystal structures into table!`, "success");
}
window.wrTableImportStructures = wrTableImportStructures;

function wrTablePasteTsv(sIdx, blkId) {
  const blk = WR_STUDIO.deck?.slides?.[sIdx]?.blocks?.find(b => b.id === blkId);
  if (!blk) return;
  const raw = prompt("Paste tab-separated (Excel/Origin) or comma-separated table rows (first row = headers):");
  if (!raw || !raw.trim()) return;
  const lines = raw.trim().split(/\r?\n/).map(l => l.includes("\t") ? l.split("\t") : l.split(","));
  if (lines.length < 1) return;
  _wrPushUndoSnapshot();
  const cols = Math.max(...lines.map(r => r.length));
  blk.headers = lines[0].map(c => wrStandardizeScientificText(c));
  while (blk.headers.length < cols) blk.headers.push("");
  blk.rows = lines.slice(1).map(r => {
    const row = r.map(c => wrStandardizeScientificText(c));
    while (row.length < cols) row.push("");
    return row;
  });
  wrStudioRender();
  _wrScheduleAutoSave();
}
window.wrTablePasteTsv = wrTablePasteTsv;

// ----------------------------------------------------------------------------
// OriginPro & Scientific Graph Upload, Auto-Trim, Drag-Drop & Multi-Format Paste
// Supports: DIB/PNG/BMP/JPEG/WebP, Vector SVG, Origin HTML (<img>/<svg>) & TSV!
// ----------------------------------------------------------------------------

function _wrTrimCanvasWhiteMargins(srcCanvas, minMarginRatio = 0.05) {
  const w = srcCanvas.width, h = srcCanvas.height;
  if (w < 40 || h < 40) return { canvas: srcCanvas, trimmed: false };
  const ctx = srcCanvas.getContext("2d", { willReadFrequently: true });
  const data = ctx.getImageData(0, 0, w, h).data;
  let minX = w, minY = h, maxX = -1, maxY = -1;
  // Step by 2px for instant speed on 2200px scientific plots
  for (let y = 0; y < h; y += 2) {
    const rowOff = y * w * 4;
    for (let x = 0; x < w; x += 2) {
      const i = rowOff + x * 4;
      const a = data[i + 3];
      if (a > 16 && (data[i] < 246 || data[i + 1] < 246 || data[i + 2] < 246)) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX <= minX || maxY <= minY) return { canvas: srcCanvas, trimmed: false };
  const contentW = maxX - minX + 1;
  const contentH = maxY - minY + 1;
  if (contentW < w * 0.12 || contentH < h * 0.12) return { canvas: srcCanvas, trimmed: false };

  const pad = Math.min(14, Math.round(Math.min(contentW, contentH) * 0.015) + 4);
  const cx = Math.max(0, minX - pad);
  const cy = Math.max(0, minY - pad);
  const cw = Math.min(w - cx, contentW + pad * 2);
  const ch = Math.min(h - cy, contentH + pad * 2);

  const savedX = 1 - cw / w;
  const savedY = 1 - ch / h;
  if (savedX < minMarginRatio && savedY < minMarginRatio) {
    return { canvas: srcCanvas, trimmed: false };
  }

  const out = document.createElement("canvas");
  out.width = cw; out.height = ch;
  const octx = out.getContext("2d");
  octx.drawImage(srcCanvas, cx, cy, cw, ch, 0, 0, cw, ch);
  return { canvas: out, trimmed: true };
}

function _wrCanvasToBestDataUrl(canvas) {
  // Preserve lossless PNG for crisp OriginPro plot curves, ticks & axis labels up to 1.85 MB
  let dataUrl = canvas.toDataURL("image/png");
  if (dataUrl.length > 1850000) {
    const c2 = document.createElement("canvas");
    c2.width = canvas.width; c2.height = canvas.height;
    const ctx2 = c2.getContext("2d");
    ctx2.fillStyle = "#FFFFFF";
    ctx2.fillRect(0, 0, c2.width, c2.height);
    ctx2.drawImage(canvas, 0, 0);
    dataUrl = c2.toDataURL("image/jpeg", 0.94);
  }
  return dataUrl;
}

function _wrOptimizeImageFile(fileOrBlob, cb, opts = {}) {
  const autoTrim = opts.autoTrim !== false;
  const isSvg = /svg/i.test(fileOrBlob?.type || "") || /\.svg$/i.test(fileOrBlob?.name || "");
  const reader = new FileReader();
  reader.onload = () => {
    const rawUrl = String(reader.result || "");
    if (!rawUrl) return;
    const img = new Image();
    img.onload = () => {
      try {
        const natW = img.naturalWidth || img.width || 1200;
        const natH = img.naturalHeight || img.height || 900;
        // Supersample vector SVG from Origin at 2.5x–3x up to 2200px for 300-DPI sharpness!
        const maxDim = 2200;
        let w, h;
        if (isSvg) {
          const targetScale = Math.min(3, maxDim / Math.max(natW, natH));
          w = Math.max(200, Math.round(natW * Math.max(1.5, targetScale)));
          h = Math.max(150, Math.round(natH * Math.max(1.5, targetScale)));
        } else {
          const scale = Math.min(1, maxDim / Math.max(natW, natH));
          w = Math.max(1, Math.round(natW * scale));
          h = Math.max(1, Math.round(natH * scale));
        }

        const c = document.createElement("canvas");
        c.width = w; c.height = h;
        const ctx = c.getContext("2d");
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = "high";
        if (isSvg) {
          // Crisp white backing for Origin SVG exports so transparent axes stay readable everywhere
          ctx.fillStyle = "#FFFFFF";
          ctx.fillRect(0, 0, w, h);
        }
        ctx.drawImage(img, 0, 0, w, h);

        const fullUrl = _wrCanvasToBestDataUrl(c);
        if (autoTrim) {
          const { canvas: trimmedC, trimmed } = _wrTrimCanvasWhiteMargins(c, 0.06);
          if (trimmed) {
            cb({
              src: _wrCanvasToBestDataUrl(trimmedC),
              syncSrc: _wrCanvasToSyncDataUrl(trimmedC, 1280, 0.84),
              wPx: trimmedC.width,
              hPx: trimmedC.height,
              trimmed: true,
              origSrc: fullUrl,
              origWPx: w,
              origHPx: h
            });
            return;
          }
        }
        cb({
          src: fullUrl,
          syncSrc: _wrCanvasToSyncDataUrl(c, 1280, 0.84),
          wPx: w,
          hPx: h,
          trimmed: false
        });
      } catch (_) {
        cb({ src: rawUrl, syncSrc: "", wPx: img.width || 800, hPx: img.height || 600, trimmed: false });
      }
    };
    img.onerror = () => {
      if (typeof showToast === "function") {
        showToast("Could not decode image format. For OriginPro graphs, use Ctrl+Alt+J -> Format: DIB or PNG (300 DPI).", "warn");
      }
    };
    img.src = rawUrl;
  };
  reader.readAsDataURL(fileOrBlob);
}

async function wrTrimImageBlockMargins(sIdx, blkId) {
  const blk = WR_STUDIO.deck?.slides?.[sIdx]?.blocks?.find(b => b.id === blkId);
  if (!blk || !blk.src) return;
  if (blk._trimmed) {
    let origSrc = blk._origSrc || "";
    let origWPx = blk._origWPx || 0;
    let origHPx = blk._origHPx || 0;
    if (!origSrc && blk.imgKey) {
      const rec = await wrImgIdbGet(blk.imgKey);
      if (rec && rec.origSrc) {
        origSrc = rec.origSrc;
        origWPx = rec.origWPx || blk.wPx;
        origHPx = rec.origHPx || blk.hPx;
      }
    }
    if (origSrc) {
      _wrPushUndoSnapshot();
      blk.src = origSrc;
      blk.wPx = origWPx || blk.wPx;
      blk.hPx = origHPx || blk.hPx;
      blk._trimmed = false;
      blk.imgKey = _wrUid("wrimg");
      const syncSrc = await _wrCompressImageDataUrlAsync(origSrc, 1280, 0.84, blk.imgKey);
      wrVaultBlockImage(blk, { syncSrc, origSrc: "" });
      wrStudioRender();
      _wrScheduleAutoSave();
      if (typeof showToast === "function") showToast("↺ Restored full uncropped figure margins.", "info");
      return;
    }
  }
  const img = new Image();
  img.onload = () => {
    const c = document.createElement("canvas");
    c.width = img.naturalWidth || img.width;
    c.height = img.naturalHeight || img.height;
    c.getContext("2d").drawImage(img, 0, 0);
    const { canvas: trimmedC, trimmed } = _wrTrimCanvasWhiteMargins(c, 0.015);
    if (!trimmed) {
      if (typeof showToast === "function") showToast("Margins are already tightly cropped!", "info");
      return;
    }
    _wrPushUndoSnapshot();
    const prevFull = blk.src;
    const prevW = blk.wPx || c.width;
    const prevH = blk.hPx || c.height;
    blk.src = _wrCanvasToBestDataUrl(trimmedC);
    blk.wPx = trimmedC.width;
    blk.hPx = trimmedC.height;
    blk._trimmed = true;
    blk._hasOrigIdb = true;
    blk.imgKey = _wrUid("wrimg");
    const syncSrc = _wrCanvasToSyncDataUrl(trimmedC, 1280, 0.84);
    wrVaultBlockImage(blk, { syncSrc, origSrc: prevFull, origWPx: prevW, origHPx: prevH });
    wrStudioRender();
    _wrScheduleAutoSave();
    if (typeof showToast === "function") showToast(`✂️ Trimmed white margins (${trimmedC.width}×${trimmedC.height} px)!`, "success");
  };
  img.src = blk.src;
}
window.wrTrimImageBlockMargins = wrTrimImageBlockMargins;

function _wrDataUrlToBlob(dataUrl) {
  const parts = String(dataUrl || "").split(",");
  if (parts.length < 2) return null;
  const mimeMatch = parts[0].match(/data:([^;]+)/i);
  const mime = mimeMatch ? mimeMatch[1] : "image/png";
  const isB64 = /;base64$/i.test(parts[0]);
  if (!isB64) {
    return new Blob([decodeURIComponent(parts[1])], { type: mime });
  }
  const bin = atob(parts[1]);
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return new Blob([arr], { type: mime });
}

function _wrInsertOriginSvgString(svgStr, suggestedCaption = "Origin Graph") {
  let clean = String(svgStr || "").trim();
  if (!clean.includes("xmlns=")) {
    clean = clean.replace(/<svg\b/i, '<svg xmlns="http://www.w3.org/2000/svg"');
  }
  const blob = new Blob([clean], { type: "image/svg+xml;charset=utf-8" });
  wrInsertImageBlobOntoActiveSlide(blob, suggestedCaption, { sourceLabel: "Origin SVG" });
}

function _wrInsertOriginTsvAsTable(rawTsv) {
  if (!WR_STUDIO.deck) wrLoadDeck();
  if (WR_STUDIO.activeSlideIndex === 0) {
    if (!WR_STUDIO.deck.slides.length) {
      WR_STUDIO.deck.slides.push({ id: _wrUid("s"), title: "Data Summary", layout: "auto", notes: "", blocks: [] });
    }
    WR_STUDIO.activeSlideIndex = 1;
  }
  const sIdx = WR_STUDIO.activeSlideIndex - 1;
  const sl = WR_STUDIO.deck.slides[sIdx];
  if (!sl) return false;
  const lines = String(rawTsv || "").trim().split(/\r?\n/).filter(l => l.trim().length > 0);
  if (lines.length < 2) return false;
  const grid = lines.map(l => l.split("\t").map(c => wrStandardizeScientificText(c)));
  const maxCols = Math.max(...grid.map(r => r.length));
  if (maxCols < 2) return false;
  const headers = grid[0].slice(0, 8);
  while (headers.length < Math.min(8, maxCols)) headers.push("");
  const rows = grid.slice(1, 14).map(r => {
    const row = r.slice(0, headers.length);
    while (row.length < headers.length) row.push("");
    return row;
  });
  _wrPushUndoSnapshot();
  const blk = {
    id: _wrUid("tbl"), type: "table",
    heading: "Origin Worksheet Data",
    headers, rows, frame: "none", fontSize: 0, span: "auto"
  };
  if (sl.layout === "free") blk.rect = _wrClampRect({ x: 0.35, y: 0.65, w: 7.4, h: 3.6 });
  sl.blocks.push(blk);
  WR_STUDIO.selectedBlockId = blk.id;
  wrStudioRender();
  _wrScheduleAutoSave();
  if (typeof showToast === "function") showToast(`📊 Pasted Origin Worksheet table (${rows.length} rows × ${headers.length} cols)!`, "success");
  return true;
}

// ============================================================================
// ORIGINPRO HYBRID EDITABLE OLE2 ENGINE (v345)
//   Mode 1: Pure-JS MS-CFB (OLE2) Package Builder (.opju/.oggu/.opj/.ogwu)
//   Mode 2: Local Windows Win32 COM Bridge (http://127.0.0.1:8765) for Ctrl+J
// ============================================================================

const WR_ORIGIN_BRIDGE_URL = "http://127.0.0.1:8765";
const WR_OLE_IDB_NAME = "matsci_wr_origin_ole_db";
const WR_OLE_IDB_STORE = "ole_blobs";
const WR_OLE_MEM_CACHE = new Map();

function _wrFmtBytes(bytes) {
  const n = Number(bytes) || 0;
  if (n < 1024) return `${n} B`;
  if (n < 1048576) return `${(n / 1024).toFixed(n < 10240 ? 1 : 0)} KB`;
  return `${(n / 1048576).toFixed(2)} MB`;
}

function _wrIsOriginSourceFile(file) {
  return Boolean(file && /\.(opju|opj|oggu|ogw|ogwu|otpu|otp)$/i.test(file.name || ""));
}

function _wrBytesToBase64(bytes) {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let bin = "";
  const chunk = 0x8000;
  for (let i = 0; i < u8.length; i += chunk) {
    bin += String.fromCharCode.apply(null, u8.subarray(i, i + chunk));
  }
  return btoa(bin);
}

function _wrBase64ToBytes(b64) {
  const bin = atob(String(b64 || ""));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function _wrDataUrlToBytesAndExt(dataUrl) {
  const m = String(dataUrl || "").match(/^data:image\/([a-zA-Z0-9+.-]+);base64,([\s\S]+)$/);
  if (!m) return null;
  const rawExt = m[1].toLowerCase();
  const ext = rawExt.includes("jpeg") || rawExt === "jpg" ? "jpg" : "png";
  return { bytes: _wrBase64ToBytes(m[2]), ext };
}

function _wrOpenOleIdb() {
  return new Promise((resolve) => {
    if (typeof indexedDB === "undefined") { resolve(null); return; }
    try {
      const req = indexedDB.open(WR_OLE_IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(WR_OLE_IDB_STORE)) {
          db.createObjectStore(WR_OLE_IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch (_) {
      resolve(null);
    }
  });
}

async function wrOleIdbPut(key, obj) {
  if (!key || !obj) return;
  WR_OLE_MEM_CACHE.set(key, obj);
  const db = await _wrOpenOleIdb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(WR_OLE_IDB_STORE, "readwrite");
      tx.objectStore(WR_OLE_IDB_STORE).put({ ...obj, updatedAt: Date.now() }, key);
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onerror = () => { db.close(); resolve(); };
    } catch (_) {
      try { db.close(); } catch (__) {}
      resolve();
    }
  });
}

async function wrOleIdbGet(key) {
  if (!key) return null;
  if (WR_OLE_MEM_CACHE.has(key)) return WR_OLE_MEM_CACHE.get(key);
  const db = await _wrOpenOleIdb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(WR_OLE_IDB_STORE, "readonly");
      const req = tx.objectStore(WR_OLE_IDB_STORE).get(key);
      req.onsuccess = () => {
        const val = req.result || null;
        if (val) WR_OLE_MEM_CACHE.set(key, val);
        db.close();
        resolve(val);
      };
      req.onerror = () => { db.close(); resolve(null); };
    } catch (_) {
      try { db.close(); } catch (__) {}
      resolve(null);
    }
  });
}

async function wrOleIdbDelete(key) {
  if (!key) return;
  WR_OLE_MEM_CACHE.delete(key);
  const db = await _wrOpenOleIdb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(WR_OLE_IDB_STORE, "readwrite");
      tx.objectStore(WR_OLE_IDB_STORE).delete(key);
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onerror = () => { db.close(); resolve(); };
    } catch (_) {
      try { db.close(); } catch (__) {}
      resolve();
    }
  });
}

/**
 * Pure-JS MS-CFB v3 (OLE2 Compound File Binary) OLE Package Builder.
 * Supports multi-FAT & chained DIFAT sectors so any .opju/.oggu (1 KB .. 50 MB+)
 * embeds cleanly in PowerPoint (.pptx) and opens directly in OriginPro on double-click!
 */
function wrBuildOle2PackageBin(filename, payloadInput) {
  const payload = payloadInput instanceof Uint8Array ? payloadInput : new Uint8Array(payloadInput);
  const safeName = String(filename || "Origin_Graph.opju")
    .replace(/[\\/:*?"<>|]+/g, "_")
    .replace(/[^\x20-\x7E]/g, "_")
    .trim() || "Origin_Graph.opju";

  const encAsciiNull = (s) => {
    const out = new Uint8Array(s.length + 1);
    for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i) & 0x7F;
    out[s.length] = 0;
    return out;
  };
  const concatU8 = (parts) => {
    let total = 0;
    for (const p of parts) total += p.length;
    const out = new Uint8Array(total);
    let off = 0;
    for (const p of parts) { out.set(p, off); off += p.length; }
    return out;
  };
  const u16 = (v) => new Uint8Array([v & 0xFF, (v >>> 8) & 0xFF]);
  const u32 = (v) => new Uint8Array([v & 0xFF, (v >>> 8) & 0xFF, (v >>> 16) & 0xFF, (v >>> 24) & 0xFF]);
  const padTo = (arr, align) => {
    const rem = arr.length % align;
    if (!rem) return arr;
    const out = new Uint8Array(arr.length + (align - rem));
    out.set(arr, 0);
    return out;
  };

  // 1. [MS-OLEDS] \x01Ole10Native stream
  const fnB = encAsciiNull(safeName);
  const tmpPathB = encAsciiNull(`C:\\Temp\\${safeName}`);
  const inner = concatU8([
    u16(2), fnB, fnB, u16(0), u16(3),
    u32(tmpPathB.length), tmpPathB,
    u32(payload.length), payload
  ]);
  const ole10Native = concatU8([u32(inner.length), inner]);

  // 2. \x01Ole stream (20 bytes)
  const oleStream = concatU8([u32(0x02000001), u32(0), u32(0), u32(0), u32(0)]);

  // 3. \x01CompObj stream (CLSID_Package {0003000C-0000-0000-C000-000000000046})
  const clsidPkg = new Uint8Array([
    0x0C, 0x00, 0x03, 0x00, 0x00, 0x00, 0x00, 0x00,
    0xC0, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x46
  ]);
  const userType = encAsciiNull("OLE Package");
  const progIdB = encAsciiNull("Package");
  const compObj = concatU8([
    u16(1), u16(0xFFFE), u32(0x00000A03),
    u32(0xFFFFFFFF),
    clsidPkg,
    u32(userType.length), userType,
    u32(0),
    u32(progIdB.length), progIdB,
    u32(0x71B239F4),
    u32(0), u32(0), u32(0)
  ]);

  const ENDOFCHAIN = 0xFFFFFFFE;
  const FREESECT = 0xFFFFFFFF;
  const FATSECT = 0xFFFFFFFD;
  const DIFSECT = 0xFFFFFFFC;

  // 4. MiniStream (streams < 4096 bytes)
  const miniChunks = [];
  const miniFat = [];
  const addMini = (data) => {
    const start = miniFat.length;
    const padded = padTo(data, 64);
    const n = Math.max(1, padded.length / 64);
    for (let i = 0; i < n; i++) {
      miniChunks.push(padded.subarray(i * 64, (i + 1) * 64));
      miniFat.push(i < n - 1 ? start + i + 1 : ENDOFCHAIN);
    }
    return { start, len: data.length };
  };

  const oleMini = addMini(oleStream);
  const compMini = addMini(compObj);
  let natStart = 0;
  let natLen = ole10Native.length;
  let natInMini = false;
  if (ole10Native.length < 4096) {
    const nm = addMini(ole10Native);
    natStart = nm.start;
    natLen = nm.len;
    natInMini = true;
  }
  const miniStreamBytes = concatU8(miniChunks);

  // 5. Regular 512-byte sectors
  const sectors = [];
  const fat = [];
  const addRegStream = (data) => {
    const start = sectors.length;
    const padded = padTo(data, 512);
    const n = Math.max(1, padded.length / 512);
    for (let i = 0; i < n; i++) {
      sectors.push(padded.subarray(i * 512, (i + 1) * 512));
      fat.push(i < n - 1 ? start + i + 1 : ENDOFCHAIN);
    }
    return start;
  };

  // Sector 0: Directory
  const dirSec = sectors.length;
  sectors.push(new Uint8Array(512));
  fat.push(ENDOFCHAIN);

  // Sector 1: MiniFAT (<= 67 entries fits easily in 1 sector of 128 uint32s)
  const mfatSec = sectors.length;
  const mfatBuf = new Uint8Array(512);
  const mfatView = new DataView(mfatBuf.buffer);
  for (let i = 0; i < 128; i++) {
    mfatView.setUint32(i * 4, i < miniFat.length ? miniFat[i] : FREESECT, true);
  }
  sectors.push(mfatBuf);
  fat.push(ENDOFCHAIN);

  // Sector 2+: MiniStream
  const mstreamSec = miniStreamBytes.length ? addRegStream(miniStreamBytes) : ENDOFCHAIN;

  // Ole10Native regular sectors if >= 4096 bytes
  if (!natInMini) {
    natStart = addRegStream(ole10Native);
  }

  // 6. Solve exact FAT & extra DIFAT sector counts via fixed-point iteration
  const dataSecCount = sectors.length;
  let nFat = 1;
  let nDifat = 0;
  for (let it = 0; it < 10; it++) {
    const total = dataSecCount + nFat + nDifat;
    const nextFat = Math.ceil(total / 128);
    const nextDifat = nextFat > 109 ? Math.ceil((nextFat - 109) / 127) : 0;
    if (nextFat === nFat && nextDifat === nDifat) break;
    nFat = nextFat;
    nDifat = nextDifat;
  }

  // Allocate DIFAT sector IDs first (if any), then FAT sector IDs
  const difatSecIds = [];
  for (let i = 0; i < nDifat; i++) {
    difatSecIds.push(sectors.length);
    sectors.push(new Uint8Array(512));
    fat.push(DIFSECT);
  }
  const fatSecIds = [];
  for (let i = 0; i < nFat; i++) {
    fatSecIds.push(sectors.length);
    sectors.push(new Uint8Array(512));
    fat.push(FATSECT);
  }

  // Populate extra DIFAT sectors (127 FAT sector pointers + 1 next-DIFAT pointer per sector)
  for (let d = 0; d < nDifat; d++) {
    const secBuf = sectors[difatSecIds[d]];
    const dv = new DataView(secBuf.buffer);
    const baseIdx = 109 + d * 127;
    for (let j = 0; j < 127; j++) {
      const idx = baseIdx + j;
      dv.setUint32(j * 4, idx < fatSecIds.length ? fatSecIds[idx] : FREESECT, true);
    }
    dv.setUint32(127 * 4, d < nDifat - 1 ? difatSecIds[d + 1] : ENDOFCHAIN, true);
  }

  // Populate FAT sectors (128 uint32 entries per sector)
  for (let f = 0; f < nFat; f++) {
    const secBuf = sectors[fatSecIds[f]];
    const dv = new DataView(secBuf.buffer);
    const baseIdx = f * 128;
    for (let j = 0; j < 128; j++) {
      const idx = baseIdx + j;
      dv.setUint32(j * 4, idx < fat.length ? fat[idx] : FREESECT, true);
    }
  }

  // 7. Populate Directory Sector (4 entries × 128 bytes = 512 bytes)
  const makeDirEntry = (name, objType, color, left, right, child, clsid, startSec, size) => {
    const entry = new Uint8Array(128);
    const dv = new DataView(entry.buffer);
    const maxChars = Math.min(31, name.length);
    for (let i = 0; i < maxChars; i++) {
      dv.setUint16(i * 2, name.charCodeAt(i), true);
    }
    dv.setUint16(maxChars * 2, 0, true);
    dv.setUint16(64, (maxChars + 1) * 2, true);
    entry[66] = objType;
    entry[67] = color;
    dv.setUint32(68, left, true);
    dv.setUint32(72, right, true);
    dv.setUint32(76, child, true);
    if (clsid) entry.set(clsid, 80);
    dv.setUint32(116, startSec, true);
    dv.setUint32(120, size >>> 0, true);
    return entry;
  };

  const NO = 0xFFFFFFFF;
  const zeroClsid = new Uint8Array(16);
  const dirBuf = concatU8([
    makeDirEntry("Root Entry", 5, 1, NO, NO, 2, clsidPkg, mstreamSec, miniStreamBytes.length),
    makeDirEntry("\x01CompObj", 2, 0, NO, NO, NO, zeroClsid, compMini.start, compMini.len),
    makeDirEntry("\x01Ole", 2, 1, 1, 3, NO, zeroClsid, oleMini.start, oleMini.len),
    makeDirEntry("\x01Ole10Native", 2, 0, NO, NO, NO, zeroClsid, natStart, natLen)
  ]);
  sectors[dirSec] = dirBuf;

  // 8. 512-byte MS-CFB v3 Header
  const hdr = new Uint8Array(512);
  const hdv = new DataView(hdr.buffer);
  hdr.set([0xD0, 0xCF, 0x11, 0xE0, 0xA1, 0xB1, 0x1A, 0xE1], 0);
  hdv.setUint16(24, 0x003E, true);
  hdv.setUint16(26, 0x0003, true);
  hdv.setUint16(28, 0xFFFE, true);
  hdv.setUint16(30, 9, true);
  hdv.setUint16(32, 6, true);
  hdv.setUint32(40, 0, true);                                      // Directory sector count (0 for v3)
  hdv.setUint32(44, nFat, true);                                   // Total FAT sectors
  hdv.setUint32(48, dirSec, true);                                 // First Directory sector
  hdv.setUint32(52, 0, true);                                      // Transaction signature
  hdv.setUint32(56, 4096, true);                                   // MiniStream cutoff
  hdv.setUint32(60, mfatSec, true);                                // First MiniFAT sector
  hdv.setUint32(64, 1, true);                                      // Total MiniFAT sectors
  hdv.setUint32(68, nDifat > 0 ? difatSecIds[0] : ENDOFCHAIN, true); // First DIFAT sector
  hdv.setUint32(72, nDifat, true);                                 // Total DIFAT sectors
  for (let i = 0; i < 109; i++) {
    hdv.setUint32(76 + i * 4, i < fatSecIds.length ? fatSecIds[i] : FREESECT, true);
  }

  return concatU8([hdr, ...sectors]);
}
window.wrBuildOle2PackageBin = wrBuildOle2PackageBin;

// Attach an Origin source file (.opju / .oggu / .opj / .ogwu) to an existing figure block (Mode 1: Pure Web)
async function wrAttachOriginSourceFile(sIdx, blkId, file) {
  const sl = WR_STUDIO.deck?.slides?.[sIdx];
  const blk = sl?.blocks?.find(b => b.id === blkId && b.type === "image");
  if (!blk || !file) return false;
  try {
    const ab = typeof file.arrayBuffer === "function"
      ? await file.arrayBuffer()
      : await new Promise((res, rej) => {
          const fr = new FileReader();
          fr.onload = () => res(fr.result);
          fr.onerror = rej;
          fr.readAsArrayBuffer(file);
        });
    const bytes = new Uint8Array(ab);
    const rawB64 = _wrBytesToBase64(bytes);
    const idbKey = `ole_${blk.id}_${Date.now()}`;
    await wrOleIdbPut(idbKey, { rawB64 });
    _wrPushUndoSnapshot();
    blk.originOle = {
      kind: "package",
      progId: "Package",
      fileName: file.name || "Origin_Graph.opju",
      sizeBytes: bytes.length,
      idbKey
    };
    WR_STUDIO.selectedBlockId = blk.id;
    wrStudioRender();
    _wrScheduleAutoSave();
    if (typeof showToast === "function") {
      showToast(`📎 Linked Origin source "${file.name}" (${_wrFmtBytes(bytes.length)}) — double-click figure in exported .pptx to open in OriginPro!`, "success");
    }
    return true;
  } catch (err) {
    console.error("[WeeklyReportStudio] Origin source attach error:", err);
    if (typeof showToast === "function") showToast(`Could not attach Origin file: ${err.message}`, "error");
    return false;
  }
}
window.wrAttachOriginSourceFile = wrAttachOriginSourceFile;

function wrAttachOriginSourceInput(sIdx, blkId, inputEl) {
  const file = inputEl?.files?.[0];
  if (file) wrAttachOriginSourceFile(sIdx, blkId, file);
  if (inputEl) inputEl.value = "";
}
window.wrAttachOriginSourceInput = wrAttachOriginSourceInput;

function wrDetachOriginSource(sIdx, blkId) {
  const blk = WR_STUDIO.deck?.slides?.[sIdx]?.blocks?.find(b => b.id === blkId);
  if (!blk || !blk.originOle) return;
  _wrPushUndoSnapshot();
  delete blk.originOle;
  wrStudioRender();
  _wrScheduleAutoSave();
  if (typeof showToast === "function") showToast("Unlinked Origin source from figure.", "info");
}
window.wrDetachOriginSource = wrDetachOriginSource;

function _wrAttachDroppedOriginSourceToActiveSlide(file) {
  if (!WR_STUDIO.deck) wrLoadDeck();
  if (WR_STUDIO.activeSlideIndex === 0) {
    if (typeof showToast === "function") showToast("Select a content slide with a figure first, then attach the .opju/.oggu file.", "info");
    return false;
  }
  const sIdx = WR_STUDIO.activeSlideIndex - 1;
  const sl = WR_STUDIO.deck.slides[sIdx];
  if (!sl) return false;
  let target = sl.blocks.find(b => b.id === WR_STUDIO.selectedBlockId && b.type === "image");
  if (!target) {
    const imgs = sl.blocks.filter(b => b.type === "image");
    target = imgs[imgs.length - 1];
  }
  if (!target) {
    if (typeof showToast === "function") {
      showToast(`Paste or add a graph image on Slide ${sIdx + 2} first, then drop "${file.name}" to link it as editable Origin OLE!`, "info");
    }
    return false;
  }
  wrCloseOriginHelpModal();
  wrAttachOriginSourceFile(sIdx, target.id, file);
  return true;
}

// Mode 2: Local Windows Win32 COM Bridge Status & Live Native Origin.Graph OLE Capture
async function wrCheckOriginBridgeStatus(showNotify = false) {
  const pill = document.getElementById("wr-origin-bridge-pill");
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 650);
  try {
    const res = await fetch(`${WR_ORIGIN_BRIDGE_URL}/status`, {
      mode: "cors",
      cache: "no-store",
      signal: ctrl.signal
    });
    clearTimeout(timer);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (pill) {
      pill.className = "wr-bridge-pill is-on";
      pill.textContent = data.hasOle ? "🟢 Origin OLE Ready" : "🟢 Bridge Connected";
    }
    if (showNotify && typeof showToast === "function") {
      showToast(data.hasOle
        ? "🟢 Origin OLE Bridge connected — native Origin.Graph detected on clipboard!"
        : "🟢 Origin OLE Bridge connected (127.0.0.1:8765). Press Ctrl+J in OriginPro then click Paste!", "success");
    }
    return { online: true, ...data };
  } catch (_) {
    clearTimeout(timer);
    if (pill) {
      pill.className = "wr-bridge-pill is-off";
      pill.textContent = "⚪ Bridge Offline";
    }
    if (showNotify && typeof showToast === "function") {
      showToast("Origin OLE Bridge is offline. Run origin_ole_bridge.py (or use Mode 1: attach .opju/.oggu directly!).", "info");
    }
    return { online: false };
  }
}
window.wrCheckOriginBridgeStatus = wrCheckOriginBridgeStatus;

async function wrPasteFromOriginBridge(fromModal = false) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 3500);
  try {
    const res = await fetch(`${WR_ORIGIN_BRIDGE_URL}/clipboard`, {
      mode: "cors",
      cache: "no-store",
      signal: ctrl.signal
    });
    clearTimeout(timer);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();

    const pill = document.getElementById("wr-origin-bridge-pill");
    if (pill) {
      pill.className = "wr-bridge-pill is-on";
      pill.textContent = data.hasOle ? "🟢 Origin OLE Ready" : "🟢 Bridge Connected";
    }

    if (!data.ok || (!data.hasPng && !data.hasOle)) {
      const msg = "Bridge connected, but Windows clipboard has no Origin graph yet. In OriginPro press Ctrl+J (Copy Page), then click Paste!";
      if (fromModal) {
        const st = document.getElementById("wr-origin-pad-status");
        if (st) st.innerHTML = `<span style="color:#b45309; font-weight:700;">⚠️ ${_wrEsc(msg)}</span>`;
      } else {
        wrOpenOriginHelpModal(msg);
      }
      return false;
    }

    const blob = data.pngDataUrl ? _wrDataUrlToBlob(data.pngDataUrl) : null;
    if (!blob) {
      wrOpenOriginHelpModal("Captured OLE object, but no preview image was returned. Try Ctrl+J in OriginPro again.");
      return false;
    }

    let originOle = null;
    let olePayload = null;
    if (data.hasOle && data.oleB64) {
      const idbKey = `ole_native_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      originOle = {
        kind: "native_ole",
        progId: data.progId || "Origin.Graph",
        fileName: data.name || "Origin Graph",
        sizeBytes: Number(data.oleBytesLen) || Math.floor((data.oleB64.length * 3) / 4),
        idbKey
      };
      olePayload = {
        oleB64: data.oleB64,
        emfB64: data.emfB64 || ""
      };
      await wrOleIdbPut(idbKey, olePayload);
    }

    const captionHint = (data.name && !/^Origin Graph$/i.test(data.name)) ? String(data.name).replace(/[_-]+/g, " ").trim() : "";
    wrInsertImageBlobOntoActiveSlide(blob, captionHint, {
      sourceLabel: originOle ? `Origin Native OLE (${originOle.progId})` : "Origin Bridge",
      originOle
    });
    return true;
  } catch (_) {
    clearTimeout(timer);
    const pill = document.getElementById("wr-origin-bridge-pill");
    if (pill) {
      pill.className = "wr-bridge-pill is-off";
      pill.textContent = "⚪ Bridge Offline";
    }
    if (fromModal) {
      const st = document.getElementById("wr-origin-pad-status");
      if (st) {
        st.innerHTML = `<span style="color:#b45309; font-weight:700;">⚠️ Local Origin Bridge (127.0.0.1:8765) is not running. Download &amp; run <code>origin_ole_bridge.py</code> for live <code>Ctrl+J</code> OLE — or use Mode 1 (paste graph + attach <code>.opju/.oggu</code>)!</span>`;
      }
    }
    return false;
  }
}
window.wrPasteFromOriginBridge = wrPasteFromOriginBridge;

async function wrTryLiveOriginBridgeOrClipboard(fromModal = false) {
  const st = await wrCheckOriginBridgeStatus(false);
  if (st.online && (st.hasOle || st.hasImage)) {
    const ok = await wrPasteFromOriginBridge(fromModal);
    if (ok) return true;
  }
  return wrTryNavigatorClipboardPaste(fromModal);
}
window.wrTryLiveOriginBridgeOrClipboard = wrTryLiveOriginBridgeOrClipboard;

function wrInsertImageBlobOntoActiveSlide(blob, suggestedCaption = "", meta = {}) {
  if (!WR_STUDIO.deck) wrLoadDeck();
  if (WR_STUDIO.activeSlideIndex === 0) {
    if (!WR_STUDIO.deck.slides.length) {
      WR_STUDIO.deck.slides.push({ id: _wrUid("s"), title: "Simulation Results", layout: "auto", notes: "", blocks: [] });
    }
    WR_STUDIO.activeSlideIndex = 1;
  }
  const sIdx = WR_STUDIO.activeSlideIndex - 1;
  const sl = WR_STUDIO.deck.slides[sIdx];
  if (!sl) return;
  _wrOptimizeImageFile(blob, ({ src, syncSrc, wPx, hPx, trimmed, origSrc, origWPx, origHPx }) => {
    _wrPushUndoSnapshot();
    // If targeting a specific placeholder OR the currently selected block is an empty image placeholder, fill it in place!
    const targetBlk = (meta.targetBlockId
      ? sl.blocks.find(b => b.id === meta.targetBlockId && b.type === "image")
      : null)
      || (WR_STUDIO.selectedBlockId
        ? sl.blocks.find(b => b.id === WR_STUDIO.selectedBlockId && b.type === "image" && !b.src)
        : null);

    let blk = null;
    const imgKey = _wrUid("wrimg");
    if (targetBlk) {
      blk = targetBlk;
      blk.src = src;
      blk.wPx = wPx;
      blk.hPx = hPx;
      blk.imgKey = imgKey;
      blk._trimmed = Boolean(trimmed);
      blk._hasOrigIdb = Boolean(trimmed && origSrc);
      delete blk._omittedLargeImg;
      delete blk._origSrc;
      if (meta.originOle) blk.originOle = meta.originOle;
      if (suggestedCaption && !String(blk.caption || "").trim()) blk.caption = suggestedCaption;
    } else {
      const figNum = sl.blocks.filter(b => b.type === "image").length + 1;
      const cap = suggestedCaption || `Fig. ${figNum}. ${sl.title || "Result"}`;
      blk = {
        id: _wrUid("img"), type: "image", src, wPx, hPx, imgKey, caption: cap, frame: "none", fitMode: "contain", span: "auto",
        _trimmed: Boolean(trimmed), _hasOrigIdb: Boolean(trimmed && origSrc)
      };
      if (meta.originOle) {
        blk.originOle = meta.originOle;
      }
      if (sl.layout === "free") {
        // Smart aspect-aware initial Free box
        const ar = (wPx && hPx) ? Math.max(0.5, Math.min(2.4, wPx / hPx)) : 1.4;
        const initH = 4.2;
        const initW = Math.min(7.8, Math.max(3.0, initH * ar));
        const off = (sl.blocks.length % 4) * 0.32;
        blk.rect = _wrClampRect({ x: 0.4 + off, y: 0.65 + off, w: initW, h: initH });
      }
      sl.blocks.push(blk);
    }

    // Persist FULL lossless resolution + uncropped original in IndexedDB + cache compact syncSrc immediately
    wrVaultBlockImage(blk, { syncSrc, origSrc: trimmed ? origSrc : "", origWPx, origHPx });
    WR_STUDIO.selectedBlockId = blk.id;
    wrCloseOriginHelpModal();
    wrStudioRender();
    // Save immediately so pasted figures are safely stored right away even if user refreshes quickly!
    wrSaveDeck(false);
    if (typeof meta.onCreated === "function") meta.onCreated(sIdx, blk);
    if (typeof showToast === "function") {
      const srcTag = meta.sourceLabel ? `${meta.sourceLabel} ` : "";
      const trimTag = trimmed ? " · auto-trimmed" : "";
      const oleTag = blk.originOle ? " · Double-click editable in .pptx!" : "";
      const verb = targetBlk ? "Restored" : "Added";
      showToast(`📈 ${verb} ${srcTag}figure on Slide ${sIdx + 2} (${wPx}×${hPx} px${trimTag}${oleTag} · Saved to HD Vault)`, "success");
    }
  });
}

// Universal Origin / Scientific Graph Clipboard Processor (handles PNG, DIB, BMP, JPEG, SVG, Origin HTML, and Origin TSV!)
function wrProcessClipboardData(cd, opts = {}) {
  if (!cd) return false;
  const inTextInput = Boolean(opts.inTextInput);
  const items = Array.from(cd.items || []);
  const files = Array.from(cd.files || []);

  // 1. Direct raster / SVG image files (Windows DIB -> image/png, PNG, BMP, JPEG, WebP, SVG)
  const imgFiles = [];
  items.forEach(it => {
    if (it.kind === "file" && (/^image\//i.test(it.type) || /\.(png|jpe?g|bmp|webp|gif|svg)$/i.test(it.getAsFile()?.name || ""))) {
      const f = it.getAsFile();
      if (f) imgFiles.push(f);
    }
  });
  if (!imgFiles.length && files.length) {
    files.forEach(f => {
      if (/^image\//i.test(f.type) || /\.(png|jpe?g|bmp|webp|gif|svg)$/i.test(f.name || "")) imgFiles.push(f);
    });
  }
  if (imgFiles.length) {
    imgFiles.forEach(f => {
      const name = (f.name && !/^image\./i.test(f.name)) ? f.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ") : "";
      wrInsertImageBlobOntoActiveSlide(f, name, { sourceLabel: "Origin / Clipboard" });
    });
    return true;
  }

  // 2. String SVG item (image/svg+xml)
  const svgItem = items.find(it => it.type === "image/svg+xml");
  if (svgItem) {
    svgItem.getAsString(svgTxt => {
      if (svgTxt && /<svg[\s>]/i.test(svgTxt)) _wrInsertOriginSvgString(svgTxt, "");
    });
    return true;
  }

  // 3. OriginPro "Copy Graph as Image -> HTML" (text/html containing data:image/* or inline <svg>)
  const htmlStr = cd.getData ? cd.getData("text/html") : "";
  if (htmlStr) {
    try {
      const doc = new DOMParser().parseFromString(htmlStr, "text/html");
      const dataImgs = Array.from(doc.querySelectorAll("img[src^='data:image/']"));
      if (dataImgs.length) {
        dataImgs.forEach(im => {
          const blob = _wrDataUrlToBlob(im.getAttribute("src"));
          if (blob) wrInsertImageBlobOntoActiveSlide(blob, im.getAttribute("alt") || "", { sourceLabel: "Origin HTML" });
        });
        return true;
      }
      const inlineSvg = doc.querySelector("svg");
      if (inlineSvg) {
        _wrInsertOriginSvgString(inlineSvg.outerHTML, "");
        return true;
      }
      // Detect Windows file:/// temp image (Origin/Office OLE copy blocked by Chrome sandbox!)
      const fileImg = doc.querySelector("img[src^='file:']");
      if (fileImg && !inTextInput) {
        wrPasteFromOriginBridge(false).then(ok => {
          if (!ok) wrOpenOriginHelpModal("Detected Windows Origin/OLE clipboard (blocked by browser sandbox). Run origin_ole_bridge.py for live Ctrl+J OLE, OR use Origin Ctrl+Alt+J -> Format: DIB/PNG + attach .opju!");
        });
        return true;
      }
    } catch (_) {}
  }

  // 4. Plain text raw <svg> or (when NOT inside text box) Origin Worksheet TSV / EMF-only detection
  const plainStr = cd.getData ? cd.getData("text/plain") : "";
  if (plainStr && /^\s*<svg[\s>][\s\S]*<\/svg>\s*$/i.test(plainStr)) {
    _wrInsertOriginSvgString(plainStr, "");
    return true;
  }

  if (!inTextInput) {
    // Origin Worksheet multi-column TSV paste directly on slide -> instant SKKU Table!
    if (plainStr && plainStr.includes("\t") && plainStr.trim().split(/\r?\n/).length >= 2) {
      if (_wrInsertOriginTsvAsTable(plainStr)) return true;
    }
    // User pressed Ctrl+V directly on slide canvas, but clipboard has NO browser-readable image (classic Origin EMF/OLE-only default!)
    const looksLikeOriginOle = items.length === 0 || /^Graph\d*$|^Layer\d*$|^Origin/i.test(plainStr.trim()) || !plainStr.trim();
    if (looksLikeOriginOle) {
      wrPasteFromOriginBridge(false).then(ok => {
        if (!ok) wrOpenOriginHelpModal("No browser-readable image found (Origin Ctrl+J puts Windows OLE/EMF). Start origin_ole_bridge.py for live in-place OLE, or press Ctrl+Alt+J -> DIB/PNG + attach .opju!");
      });
      return true;
    }
  }
  return false;
}

function wrOpenOriginHelpModal(statusMsg = "") {
  const modal = document.getElementById("wr-origin-help-modal");
  if (!modal) return;
  const st = document.getElementById("wr-origin-pad-status");
  if (st && statusMsg) {
    st.innerHTML = `<span style="color:#b45309; font-weight:700;">⚠️ ${_wrEsc(statusMsg)}</span>`;
  }
  modal.classList.add("open");
  wrCheckOriginBridgeStatus(false);
  setTimeout(() => document.getElementById("wr-origin-paste-pad")?.focus(), 40);
}
window.wrOpenOriginHelpModal = wrOpenOriginHelpModal;

function wrCloseOriginHelpModal() {
  document.getElementById("wr-origin-help-modal")?.classList.remove("open");
}
window.wrCloseOriginHelpModal = wrCloseOriginHelpModal;

async function wrTryNavigatorClipboardPaste(fromModal = false) {
  if (navigator.clipboard && typeof navigator.clipboard.read === "function") {
    try {
      const clipItems = await navigator.clipboard.read();
      for (const item of clipItems) {
        const imgType = item.types.find(t => /^image\/(png|bmp|jpeg|webp|gif|svg\+xml)$/i.test(t));
        if (imgType) {
          const blob = await item.getType(imgType);
          wrInsertImageBlobOntoActiveSlide(blob, "", { sourceLabel: "Origin / Clipboard" });
          return true;
        }
        if (item.types.includes("text/html")) {
          const htmlBlob = await item.getType("text/html");
          const htmlTxt = await htmlBlob.text();
          const doc = new DOMParser().parseFromString(htmlTxt, "text/html");
          const im = doc.querySelector("img[src^='data:image/']");
          if (im) {
            const b = _wrDataUrlToBlob(im.getAttribute("src"));
            if (b) { wrInsertImageBlobOntoActiveSlide(b, im.getAttribute("alt") || "", { sourceLabel: "Origin HTML" }); return true; }
          }
          const svg = doc.querySelector("svg");
          if (svg) { _wrInsertOriginSvgString(svg.outerHTML, ""); return true; }
        }
        if (item.types.includes("text/plain")) {
          const txtBlob = await item.getType("text/plain");
          const txt = await txtBlob.text();
          if (/^\s*<svg[\s>][\s\S]*<\/svg>\s*$/i.test(txt)) {
            _wrInsertOriginSvgString(txt, "");
            return true;
          }
          if (txt.includes("\t") && txt.trim().split(/\r?\n/).length >= 2) {
            if (_wrInsertOriginTsvAsTable(txt)) { wrCloseOriginHelpModal(); return true; }
          }
        }
      }
      // Clipboard had no image (likely Origin default EMF/OLE-only!)
      wrOpenOriginHelpModal("No image detected in clipboard yet. In OriginPro, press Ctrl+Alt+J -> Format: DIB or PNG -> Copy, then press Ctrl+V!");
      return false;
    } catch (err) {
      // Clipboard API permission denied or non-HTTPS -> open interactive Ctrl+V paste pad modal!
      if (!fromModal) wrOpenOriginHelpModal("Press Ctrl+V inside the box below to paste your OriginPro graph!");
      else if (typeof showToast === "function") showToast("Click inside the green box and press Ctrl+V to paste directly.", "info");
      return false;
    }
  }
  wrOpenOriginHelpModal("Click inside the green box below and press Ctrl+V to paste your OriginPro graph!");
  return false;
}
window.wrTryNavigatorClipboardPaste = wrTryNavigatorClipboardPaste;

function wrPasteFromClipboardBtn(sIdx) {
  if (typeof sIdx === "number") WR_STUDIO.activeSlideIndex = sIdx + 1;
  wrTryLiveOriginBridgeOrClipboard(false);
}
window.wrPasteFromClipboardBtn = wrPasteFromClipboardBtn;

function _wrIngestDroppedFiles(allFiles, sourceLabel = "Origin") {
  const imgFiles = allFiles.filter(f => /^image\//i.test(f.type) || /\.(png|jpe?g|bmp|webp|gif|svg)$/i.test(f.name || ""));
  const originFiles = allFiles.filter(_wrIsOriginSourceFile);
  if (imgFiles.length) {
    imgFiles.forEach((f, idx) => {
      const matchedOrigin = originFiles[idx] || (imgFiles.length === 1 ? originFiles[0] : null);
      wrInsertImageBlobOntoActiveSlide(f, f.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " "), {
        sourceLabel,
        onCreated: matchedOrigin ? (sIdx, blk) => wrAttachOriginSourceFile(sIdx, blk.id, matchedOrigin) : undefined
      });
    });
    return;
  }
  if (originFiles.length) {
    _wrAttachDroppedOriginSourceToActiveSlide(originFiles[0]);
  }
}

function wrHandleOriginModalDrop(ev) {
  ev.preventDefault();
  ev.currentTarget.classList.remove("is-dragover");
  _wrIngestDroppedFiles(Array.from(ev.dataTransfer?.files || []), "Origin");
}
window.wrHandleOriginModalDrop = wrHandleOriginModalDrop;

function wrHandleOriginModalFileInput(inputEl) {
  _wrIngestDroppedFiles(Array.from(inputEl?.files || []), "Origin");
  if (inputEl) inputEl.value = "";
}
window.wrHandleOriginModalFileInput = wrHandleOriginModalFileInput;

function wrHandleImageFileInput(sIdx, inputEl) {
  const files = Array.from(inputEl?.files || []).filter(f => /^image\//i.test(f.type) || /\.(png|jpe?g|bmp|webp|gif|svg)$/i.test(f.name || ""));
  if (!files.length) return;
  WR_STUDIO.activeSlideIndex = sIdx + 1;
  files.forEach(f => {
    const cleanName = f.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ");
    wrInsertImageBlobOntoActiveSlide(f, cleanName);
  });
  inputEl.value = "";
}
window.wrHandleImageFileInput = wrHandleImageFileInput;

function wrReplaceImageBlock(sIdx, blkId, inputEl) {
  const file = inputEl?.files?.[0];
  const blk = WR_STUDIO.deck?.slides?.[sIdx]?.blocks?.find(b => b.id === blkId);
  if (!file || !blk) return;
  _wrOptimizeImageFile(file, ({ src, syncSrc, wPx, hPx, trimmed, origSrc, origWPx, origHPx }) => {
    _wrPushUndoSnapshot();
    blk.src = src; blk.wPx = wPx; blk.hPx = hPx;
    blk.imgKey = _wrUid("wrimg");
    blk._trimmed = Boolean(trimmed);
    blk._hasOrigIdb = Boolean(trimmed && origSrc);
    delete blk._origSrc;
    delete blk._omittedLargeImg;
    wrVaultBlockImage(blk, { syncSrc, origSrc: trimmed ? origSrc : "", origWPx, origHPx });
    WR_STUDIO.selectedBlockId = blk.id;
    wrStudioRender();
    wrSaveDeck(false);
    if (typeof showToast === "function") showToast(`🔄 Replaced & saved figure (${wPx}×${hPx} px · HD Vault)!`, "success");
  });
  inputEl.value = "";
}
window.wrReplaceImageBlock = wrReplaceImageBlock;

function wrPasteIntoImageBlock(sIdx, blkId) {
  WR_STUDIO.activeSlideIndex = sIdx + 1;
  WR_STUDIO.selectedBlockId = blkId;
  wrStudioRender();
  wrTryLiveOriginBridgeOrClipboard(false);
}
window.wrPasteIntoImageBlock = wrPasteIntoImageBlock;

function wrHandleStageDragOver(ev) { ev.preventDefault(); ev.currentTarget.classList.add("is-dragover"); }
function wrHandleStageDragLeave(ev) { ev.currentTarget.classList.remove("is-dragover"); }
function wrHandleStageDrop(ev) {
  ev.preventDefault();
  ev.currentTarget.classList.remove("is-dragover");
  _wrIngestDroppedFiles(Array.from(ev.dataTransfer?.files || []), "");
}
window.wrHandleStageDragOver = wrHandleStageDragOver;
window.wrHandleStageDragLeave = wrHandleStageDragLeave;
window.wrHandleStageDrop = wrHandleStageDrop;

function _wrBindGlobalHandlers() {
  if (!WR_STUDIO.pasteBound) {
    WR_STUDIO.pasteBound = true;
    document.addEventListener("paste", (ev) => {
      const pane = document.getElementById("tab-weekly-report");
      const originModalOpen = document.getElementById("wr-origin-help-modal")?.classList.contains("open");
      if ((!pane || !pane.classList.contains("active")) && !originModalOpen) return;
      if (!originModalOpen && WR_STUDIO.viewMode !== "editor") return;
      const eqModalOpen = document.getElementById("wr-eq-modal")?.classList.contains("open");
      const metaModalOpen = document.getElementById("wr-report-meta-modal")?.classList.contains("open");
      if (eqModalOpen || metaModalOpen) return;

      const t = ev.target;
      const tag = (t?.tagName || "").toUpperCase();
      const inTextInput = !originModalOpen && (tag === "INPUT" || tag === "TEXTAREA" || tag === "MATH-FIELD" || Boolean(t?.isContentEditable));
      const handled = wrProcessClipboardData(ev.clipboardData, { inTextInput });
      if (handled) ev.preventDefault();
    });
  }
  if (!WR_STUDIO.keysBound) {
    WR_STUDIO.keysBound = true;
    document.addEventListener("keydown", (ev) => {
      const presentModal = document.getElementById("wr-present-modal");
      if (presentModal && presentModal.classList.contains("open")) {
        if (ev.key === "ArrowRight" || ev.key === "PageDown" || ev.key === " ") { ev.preventDefault(); wrStepPresentSlide(1); }
        else if (ev.key === "ArrowLeft" || ev.key === "PageUp") { ev.preventDefault(); wrStepPresentSlide(-1); }
        else if (ev.key === "Escape") wrClosePresentModal();
        return;
      }
      const metaModal = document.getElementById("wr-report-meta-modal");
      if (metaModal && metaModal.classList.contains("open")) {
        if (ev.key === "Escape") wrCloseReportMetaModal();
        return;
      }
      const eqModal = document.getElementById("wr-eq-modal");
      if (eqModal && eqModal.classList.contains("open")) {
        if (ev.key === "Escape") wrCloseEquationModal();
        return;
      }
      const pane = document.getElementById("tab-weekly-report");
      if (!pane || !pane.classList.contains("active") || WR_STUDIO.viewMode !== "editor") return;
      const tag = (ev.target?.tagName || "").toUpperCase();
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || tag === "MATH-FIELD" || Boolean(ev.target?.isContentEditable)) return;
      if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "z" && !ev.shiftKey) {
        ev.preventDefault(); wrUndo();
      } else if ((ev.ctrlKey || ev.metaKey) && (ev.key.toLowerCase() === "y" || (ev.key.toLowerCase() === "z" && ev.shiftKey))) {
        ev.preventDefault(); wrRedo();
      } else if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(ev.key) && WR_STUDIO.activeSlideIndex > 0 && WR_STUDIO.selectedBlockId) {
        const sIdx = WR_STUDIO.activeSlideIndex - 1;
        const sl = WR_STUDIO.deck?.slides?.[sIdx];
        const blk = sl?.layout === "free" ? sl.blocks?.find(b => b.id === WR_STUDIO.selectedBlockId) : null;
        if (blk) {
          ev.preventDefault();
          const step = ev.shiftKey ? 0.25 : 0.05;
          const r = _wrClampRect(blk.rect || { x: 0.3, y: 0.6, w: 6, h: 2.8 });
          if (ev.key === "ArrowLeft") r.x -= step;
          if (ev.key === "ArrowRight") r.x += step;
          if (ev.key === "ArrowUp") r.y -= step;
          if (ev.key === "ArrowDown") r.y += step;
          blk.rect = _wrClampRect(r);
          _wrRefreshStageOnly(sIdx);
          _wrScheduleAutoSave();
        }
      }
    });
  }
}

// ----------------------------------------------------------------------------
// Auto-Format Standardization & Database Auto-Fill
// ----------------------------------------------------------------------------

function wrAutoFormatSlide(sIdx, silent = false) {
  const sl = WR_STUDIO.deck?.slides?.[sIdx];
  if (!sl) return;
  if (!silent) _wrPushUndoSnapshot();
  sl.title = wrStandardizeScientificText(sl.title || `Slide ${sIdx + 2}`);
  if (sl.layout !== "free") sl.layout = "auto";
  (sl.blocks || []).forEach(b => {
    if (sl.layout !== "free") b.span = "auto";
    if (b.heading) b.heading = wrStandardizeScientificText(b.heading);
    if (b.caption) b.caption = wrStandardizeScientificText(b.caption);
    if (b.legend) b.legend = wrStandardizeScientificText(b.legend);
    if (b.type === "bullets" && Array.isArray(b.items)) {
      b.items = b.items.map(it => {
        const lead = String(it || "").match(/^( +)/)?.[1] || "";
        return lead + wrStandardizeScientificText(String(it || "").slice(lead.length));
      }).filter(x => x.trim().length > 0);
    } else if ((b.type === "callout" || b.type === "text") && b.body) {
      b.body = String(b.body).split(/\r?\n/).map(l => {
        if (!l.trim()) return "";
        const lead = l.match(/^( +)/)?.[1] || "";
        const rest = l.slice(lead.length);
        const pref = rest.match(/^(\[(?:x|X| )\]\s+|\d+[.)]\s+|[-*•▪–]\s+)/)?.[1] || "";
        return lead + pref + wrStandardizeScientificText(rest.slice(pref.length));
      }).join("\n");
    } else if (b.type === "table") {
      b.headers = (b.headers || []).map(h => wrStandardizeScientificText(h));
      b.rows = (b.rows || []).map(r => (Array.isArray(r) ? r : []).map(c => wrStandardizeScientificText(c)));
    }
  });
  if (!silent) {
    wrStudioRender();
    _wrScheduleAutoSave();
    if (typeof showToast === "function") showToast(`✨ Standardized layout, alignment & scientific formatting on Slide ${sIdx + 2}!`, "success");
  }
}
window.wrAutoFormatSlide = wrAutoFormatSlide;

function wrAutoFormatAllSlides() {
  if (!WR_STUDIO.deck) return;
  _wrPushUndoSnapshot();
  const d = WR_STUDIO.deck;
  d.coverTitle = wrStandardizeScientificText(d.coverTitle || "Weekly report");
  d.coverTopics = (d.coverTopics || []).map(t => wrStandardizeScientificText(t)).filter(Boolean);
  if (d.autoDate) {
    const today = _wrTodayDotDate();
    d.reportDate = today;
    d.lastUpdated = today;
  }
  d.slides.forEach((_, i) => wrAutoFormatSlide(i, true));
  wrStudioRender();
  wrSaveDeck(false);
  if (typeof showToast === "function") {
    showToast(`✨ Standardized all ${d.slides.length + 1} slides (margins, sizes, formulas & date ${d.reportDate})!`, "success");
  }
}
window.wrAutoFormatAllSlides = wrAutoFormatAllSlides;

function wrAutoFillFromDb(silent = false) {
  if (!WR_STUDIO.deck) wrLoadDeck();
  const d = WR_STUDIO.deck;
  if (!d) return;
  const today = _wrTodayDotDate();
  d.presenter = _wrDefaultPresenter();
  d.reportDate = today;
  d.lastUpdated = today;
  d.autoDate = true;

  const structs = Array.isArray(window.STATE?.structures) ? window.STATE.structures : [];
  const papers = (Array.isArray(window.STATE?.papers) ? window.STATE.papers : []).filter(p => !p.in_trash);
  const sched = Array.isArray(window.STATE?.schedule) ? window.STATE.schedule : [];

  if (!silent) {
    _wrPushUndoSnapshot();
    const topFormula = structs[0]?.chemical_formula || "Janus MoSi2N2P2";
    d.coverTopics = [`${topFormula} first-principles DFT investigation & weekly progress.`];
    const nextSlides = [];

    const s2Blocks = [];
    if (structs.length) {
      s2Blocks.push({
        id: _wrUid("b"), type: "table",
        heading: `Modeled Crystal Structures (${structs.length} systems)`,
        headers: ["Formula", "Space Group", "Code / Func.", "a, b, c (Å)", "$E_g$ (eV)"],
        rows: structs.slice(0, 7).map(s => [
          String(s.chemical_formula || s.name || ""),
          String(s.space_group || s.crystal_system || ""),
          `${s.dft_code || "DFT"} (${s.dft_functional || "PBE"})`,
          `${Number(s.a || 0).toFixed(2)}, ${Number(s.b || 0).toFixed(2)}, ${Number(s.c || 0).toFixed(2)}`,
          `${Number(s.bandgap_ev || 0).toFixed(2)}`
        ]),
        span: "auto"
      });
    }
    nextSlides.push({ id: _wrUid("s"), title: "Simulation models", layout: "auto", notes: "", blocks: s2Blocks });

    const p0 = WR_EQ_PRESETS[0];
    const s3Blocks = [
      { id: _wrUid("eq"), type: "equation", heading: p0.name, tex: p0.tex, eqNumber: "1", legend: p0.legend, eqStyle: "green", align: "center", span: "auto" }
    ];
    if (papers.length) {
      s3Blocks.push({
        id: _wrUid("b"), type: "bullets", heading: "Literature Benchmarking & References",
        items: papers.slice(0, 5).map(p => `${p.title} — ${p.journal || ""} (${p.year || ""})`),
        span: "auto"
      });
    } else {
      s3Blocks.push({
        id: _wrUid("b"), type: "bullets", heading: "Calculated Energetics & Electronic Structure",
        items: structs.slice(0, 5).map(s => `${s.chemical_formula}: ${s.dft_code || "DFT"} (${s.dft_functional || "PBE"}), $E_g = ${Number(s.bandgap_ev || 0).toFixed(2)}\\text{ eV}$. ${s.notes || ""}`.trim()),
        span: "auto"
      });
    }
    nextSlides.push({ id: _wrUid("s"), title: "Formation Energies & Results", layout: "auto", notes: "", blocks: s3Blocks });

    const upcoming = sched.filter(e => e.status !== "Completed").slice(0, 4);
    nextSlides.push({
      id: _wrUid("s"), title: "Discussion", layout: "auto", notes: "",
      blocks: [
        {
          id: _wrUid("b"), type: "bullets", heading: "Key Findings & Technical Discussion",
          items: [
            "Structural relaxation converged cleanly across all modeled supercells.",
            "Compare defect stability and spin-orbit splitting $\\alpha_R$ under external electric field $E_z$."
          ],
          span: "auto"
        },
        {
          id: _wrUid("b"), type: "callout", heading: "Next Week Plan & Milestones", accent: "green",
          body: upcoming.length
            ? upcoming.map(e => `• [${e.start_date}] ${e.title} (${e.instrument_or_location || "Lab"})`).join("\n")
            : "• Complete hybrid functional / SOC band & Berry curvature $\\Omega_z(\\mathbf{k})$ calculations.\n• Prepare publication-grade figures for manuscript.",
          span: "auto"
        }
      ]
    });

    d.slides = nextSlides;
    WR_STUDIO.activeSlideIndex = 0;
    WR_STUDIO.selectedBlockId = null;
    wrAutoFormatAllSlides();
    if (typeof showToast === "function") {
      showToast("🔄 Auto-filled Weekly Report with structures, equations & schedule!", "success");
    }
  } else {
    wrStudioRender();
  }
}
window.wrAutoFillFromDb = wrAutoFillFromDb;

async function wrResetToTemplate() {
  const ok = typeof confirmAction === "function"
    ? await confirmAction("Reset this Weekly Report to the clean 4-slide SKKU DOES template?", WR_STUDIO.deck?.name || "")
    : window.confirm("Reset Weekly Report to the clean 4-slide SKKU DOES template?");
  if (!ok) return;
  _wrPushUndoSnapshot();
  const prevId = WR_STUDIO.activeReportId || WR_STUDIO.deck?.id || _wrUid("wr");
  const prevName = WR_STUDIO.deck?.name;
  WR_STUDIO.deck = wrCreateDefaultDeck({ id: prevId, name: prevName });
  WR_STUDIO.activeReportId = prevId;
  WR_STUDIO.activeSlideIndex = 0;
  WR_STUDIO.selectedBlockId = null;
  wrSaveDeck(false);
  wrStudioRender();
  if (typeof showToast === "function") showToast("↺ Reset to clean 4-slide SKKU DOES Weekly Report template.", "info");
}
window.wrResetToTemplate = wrResetToTemplate;

// ----------------------------------------------------------------------------
// Full-Screen 16:9 Presentation Preview / Reader Modal
// ----------------------------------------------------------------------------

function wrClosePresentModal() {
  document.getElementById("wr-present-modal")?.classList.remove("open");
  WR_STUDIO._presentOverrideDeck = null;
  WR_STUDIO._presentOverrideOwner = "";
}
window.wrClosePresentModal = wrClosePresentModal;

function wrOpenPresentModal(startIdx = null) {
  const deck = WR_STUDIO._presentOverrideDeck || WR_STUDIO.deck || wrLoadDeck();
  if (!deck) return;
  const isMemberPreview = Boolean(WR_STUDIO._presentOverrideDeck);
  WR_STUDIO.presentIndex = startIdx !== null ? startIdx : (isMemberPreview ? 0 : WR_STUDIO.activeSlideIndex);
  const modal = document.getElementById("wr-present-modal");
  if (!modal) return;
  const titleEl = document.getElementById("wr-present-title");
  if (titleEl) {
    const ownerTag = isMemberPreview && WR_STUDIO._presentOverrideOwner ? ` (${WR_STUDIO._presentOverrideOwner})` : "";
    titleEl.textContent = `📽️ ${deck.name || deck.coverTitle || "Weekly Report"}${ownerTag} — 16:9 Reader`;
  }
  const editBtn = document.getElementById("wr-present-edit-btn");
  if (editBtn) editBtn.style.display = (isMemberPreview || WR_STUDIO.viewMode === "editor") ? "none" : "";
  _wrRenderPresentSlide();
  modal.classList.add("open");
}
window.wrOpenPresentModal = wrOpenPresentModal;

function wrStepPresentSlide(delta) {
  const deck = WR_STUDIO._presentOverrideDeck || WR_STUDIO.deck;
  if (!deck) return;
  const total = deck.slides.length + 1;
  WR_STUDIO.presentIndex = Math.max(0, Math.min(total - 1, WR_STUDIO.presentIndex + delta));
  _wrRenderPresentSlide();
}
window.wrStepPresentSlide = wrStepPresentSlide;

function _wrRenderPresentSlide() {
  const host = document.getElementById("wr-present-stage");
  const ind = document.getElementById("wr-present-counter");
  const deck = WR_STUDIO._presentOverrideDeck || WR_STUDIO.deck;
  if (!host || !deck) return;
  const idx = WR_STUDIO.presentIndex;
  const total = deck.slides.length + 1;
  if (ind) ind.textContent = `Slide ${idx + 1} / ${total}`;
  if (idx === 0) host.innerHTML = wrRenderCoverSlideHtml(deck, { present: true });
  else {
    const sl = deck.slides[idx - 1];
    host.innerHTML = sl ? wrRenderContentSlideHtml(sl, idx + 1, idx - 1, { present: true }) : "";
  }
}

// ----------------------------------------------------------------------------
// Pixel-Faithful SKKU DOES PowerPoint (.pptx) Export with Native OMML Math!
// ----------------------------------------------------------------------------

function _wrLoadScript(urls, checkFn) {
  if (checkFn()) return Promise.resolve();
  return new Promise((resolve, reject) => {
    let idx = 0;
    const tryNext = () => {
      if (checkFn()) return resolve();
      if (idx >= urls.length) return reject(new Error("Required export library could not be loaded."));
      const s = document.createElement("script");
      s.src = urls[idx++];
      s.onload = () => checkFn() ? resolve() : tryNext();
      s.onerror = tryNext;
      document.head.appendChild(s);
    };
    tryNext();
  });
}

async function _wrEnsureExportLibs() {
  await _wrLoadScript([
    "https://cdn.jsdelivr.net/gh/gitbrent/pptxgenjs@3.12.0/dist/pptxgen.bundle.js",
    "https://cdn.jsdelivr.net/npm/pptxgenjs@3.12.0/dist/pptxgen.bundle.js"
  ], () => Boolean(window.PptxGenJS));
  await _wrLoadScript([
    "https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js",
    "https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js"
  ], () => Boolean(window.JSZip));
}

async function wrExportPptx(opts = {}) {
  if (window.UserRbacEngine && typeof window.UserRbacEngine.canExportData === "function" && !window.UserRbacEngine.canExportData()) {
    const rLbl = window.UserRbacEngine.getActiveEffectivePermissions().role?.label || "Current Role";
    if (typeof showToast === "function") showToast(`🔒 PowerPoint (.pptx) export is restricted for your role (${rLbl}).`, "warn");
    return;
  }
  const btn = document.getElementById("export-pptx-btn");
  const prevLabel = btn ? btn.innerHTML : "";
  if (btn) { btn.disabled = true; btn.innerHTML = "⏳ Generating SKKU .pptx..."; }
  try {
    await _wrEnsureExportLibs();
    if (!WR_STUDIO.deck) wrLoadDeck();
    const deck = WR_STUDIO.deck;
    const eqMode = deck.eqExportMode === "hd_png" ? "hd_png" : "omml";

    // Hydrate full 300-DPI lossless images from IndexedDB Vault before building PowerPoint!
    await wrHydrateDeckImagesFromIdb(deck, { reRender: false });
    // Only save & touch updatedAtMs if the user actually made unsaved edits in the editor!
    if (!opts.fromLibrary && _wrHasDeckChanged(deck)) {
      wrSaveDeck(false);
    }

    // Registry for Native PowerPoint OMML equations & Editable OriginPro OLE2 objects
    const eqEntries = [];
    const oleEntries = [];
    const eqCtx = {
      mode: eqMode,
      register(tex, opts = {}) {
        const id = eqEntries.length;
        const tok = `%%WREQ_${id}%%`;
        eqEntries.push({
          id, tok,
          xml: wrBuildAlternateContentOmmlXml(tex, opts)
        });
        return tok;
      }
    };

    // Preload any IndexedDB-backed Origin OLE binary payloads across all slides before synchronous slide generation
    const olePayloadMap = new Map();
    for (const sl of deck.slides) {
      for (const b of (sl.blocks || [])) {
        if (b.type === "image" && b.originOle && b.originOle.idbKey) {
          const pl = await wrOleIdbGet(b.originOle.idbKey);
          if (pl) olePayloadMap.set(b.id, pl);
        }
      }
    }

    const pptx = new window.PptxGenJS();
    const exportReportDate = _wrDisplayReportDateDot(deck);
    const exportLastUpdated = _wrDisplayLastUpdatedDot(deck);
    pptx.layout = "LAYOUT_WIDE"; // Exact 13.3333" × 7.5000"
    pptx.author = deck.presenter;
    pptx.company = "SKKU Department of Energy Science (DOES)";
    pptx.title = `${deck.coverTitle} (${exportReportDate})`;

    const rectShape = pptx.ShapeType?.rect || "rect";
    const roundRectShape = pptx.ShapeType?.roundRect || "roundRect";
    const lineShape = pptx.ShapeType?.line || "line";

    // ========================================================================
    // SLIDE 1: EXACT SKKU DOES COVER SLIDE
    // ========================================================================
    const s1 = pptx.addSlide();
    s1.background = { color: "FAF9F5" };

    s1.addShape(rectShape, { x: 0, y: 0, w: 4.835, h: 7.5, fill: { color: "8DC63F" }, line: { type: "none" } });
    s1.addText(deck.presenter, {
      x: 0.16, y: 2.507, w: 4.405, h: 0.55,
      fontFace: "Arial", fontSize: 28, bold: true, color: "FFFF00", align: "center", valign: "middle"
    });
    s1.addText(`${deck.coverTitle}\n(${exportReportDate})`, {
      x: 0.16, y: 3.12, w: 4.405, h: 1.98,
      fontFace: "Arial", fontSize: 36, bold: true, color: "FFFFFF", align: "center", valign: "middle", lineSpacingMultiple: 1.08
    });
    s1.addText("Content:", {
      x: 5.002, y: 0.72, w: 8.025, h: 0.35,
      fontFace: "Arial", fontSize: 14, bold: true, color: "000000", align: "center", valign: "middle"
    });

    const coverItems = wrGetCoverContentItems(deck);
    const boxH = Math.min(5.25, Math.max(2.55, 0.72 + coverItems.length * 0.44));
    s1.addShape(roundRectShape, {
      x: 5.002, y: 1.129, w: 8.025, h: boxH,
      rectRadius: 0.14, fill: { color: "FAF9F5" }, line: { color: "8DC63F", width: 1.5 }
    });

    if (coverItems.length) {
      const contentRuns = [];
      coverItems.forEach((it, idx) => {
        const isSub = it.level === 1;
        const prefix = isSub ? "      –  " : "▪  ";
        const base = { fontFace: "Arial", fontSize: isSub ? 14 : 16, color: isSub ? "374151" : "000000", bold: false };
        contentRuns.push({ text: prefix, options: { ...base, bold: !isSub, color: isSub ? "4EA72E" : "000000" } });
        const lineRuns = wrToPptxRuns(it.text, base, eqCtx);
        if (idx < coverItems.length - 1) lineRuns[lineRuns.length - 1].options.breakLine = true;
        contentRuns.push(...lineRuns);
      });
      s1.addText(contentRuns, {
        x: 5.26, y: 1.32, w: 7.52, h: boxH - 0.34,
        valign: "top", paraSpaceAfter: 6, lineSpacingMultiple: 1.22
      });
    }

    s1.addImage({ data: WR_LOGOS.emblem, x: 4.923, y: 6.783, w: 0.699, h: 0.646 });
    s1.addShape(lineShape, { x: 5.69, y: 6.835, w: 0, h: 0.54, line: { color: "7F7F7F", width: 1 } });
    s1.addImage({ data: WR_LOGOS.doesFull, x: 5.775, y: 6.835, w: 2.86, h: 0.558 });
    s1.addShape(lineShape, { x: 8.75, y: 6.981, w: 4.18, h: 0, line: { color: "4EA72E", width: 1 } });
    s1.addText([
      { text: "Last updated", options: { fontFace: "Arial", fontSize: 10, italic: true, color: "000000" } },
      { text: `: ${exportLastUpdated}`, options: { fontFace: "Arial", fontSize: 10, italic: false, color: "000000" } }
    ], { x: 10.45, y: 6.71, w: 2.48, h: 0.26, align: "right", valign: "bottom" });
    s1.addText("1", {
      x: 12.05, y: 7.01, w: 0.88, h: 0.34,
      fontFace: "Arial", fontSize: 12, color: "595959", align: "right", valign: "middle"
    });

    // ========================================================================
    // SLIDES 2..N: EXACT SKKU DOES CONTENT SLIDES
    // ========================================================================
    deck.slides.forEach((sl, sIdx) => {
      const slideNum = sIdx + 2;
      const slide = pptx.addSlide();
      slide.background = { color: "FFFFFF" };

      if (sl.notes && sl.notes.trim() && typeof slide.addNotes === "function") {
        slide.addNotes(sl.notes.trim());
      }

      slide.addShape(rectShape, { x: 0, y: 0, w: WR_SLIDE_W, h: 0.357, fill: { color: "196B24" }, line: { type: "none" } });
      slide.addText(wrToPptxRuns(sl.title || `Slide ${slideNum}`, {
        fontFace: "Arial", fontSize: 20, bold: true, color: "FFFFFF"
      }, eqCtx), { x: 0.16, y: 0.015, w: 12.6, h: 0.33, align: "left", valign: "middle", margin: 0 });
      slide.addShape(rectShape, { x: 0, y: 0.357, w: WR_SLIDE_W, h: 0.042, fill: { color: "FFC000" }, line: { type: "none" } });

      const rects = wrComputeBlockRects(sl);
      rects.forEach(rect => {
        const b = rect.block;

        // Optional subtle/green frame behind bullets/text/table/image
        if ((b.type === "bullets" || b.type === "text" || b.type === "table" || b.type === "image") && b.frame && b.frame !== "none") {
          slide.addShape(roundRectShape, {
            x: rect.x, y: rect.y, w: rect.w, h: rect.h,
            rectRadius: 0.06,
            fill: { color: b.frame === "green" ? "F8FCF5" : "FAF9F7" },
            line: { color: b.frame === "green" ? "8DC63F" : "E2E8F0", width: 1.1 }
          });
        }

        if (b.type === "image" && b.src) {
          const hasCap = Boolean(String(b.caption || "").trim());
          const fit = wrFitImageRect(rect, b.wPx, b.hPx, hasCap, b.fitMode || "contain");
          const olePl = b.originOle ? olePayloadMap.get(b.id) : null;
          let injectedOle = false;
          if (b.originOle && olePl && window.JSZip) {
            try {
              let oleBinBytes = null;
              if (b.originOle.kind === "native_ole" && olePl.oleB64) {
                const rawOle = _wrBase64ToBytes(olePl.oleB64);
                // Verify valid MS-CFB magic header D0 CF 11 E0
                if (rawOle.length >= 512 && rawOle[0] === 0xD0 && rawOle[1] === 0xCF && rawOle[2] === 0x11 && rawOle[3] === 0xE0) {
                  oleBinBytes = rawOle;
                }
              } else if (olePl.rawB64) {
                const rawSrc = _wrBase64ToBytes(olePl.rawB64);
                oleBinBytes = wrBuildOle2PackageBin(b.originOle.fileName || "Origin_Graph.opju", rawSrc);
              }
              let previewBytes = null;
              let previewExt = "png";
              if (b.originOle.kind === "native_ole" && olePl.emfB64 && !b._trimmed) {
                previewBytes = _wrBase64ToBytes(olePl.emfB64);
                previewExt = "emf";
              } else {
                const prev = _wrDataUrlToBytesAndExt(b.src);
                if (prev) { previewBytes = prev.bytes; previewExt = prev.ext; }
              }
              if (oleBinBytes && previewBytes) {
                const oleId = oleEntries.length + 1;
                const tok = `%%WROLE_${oleId}%%`;
                oleEntries.push({
                  id: oleId,
                  tok,
                  xEmu: Math.round(fit.x * 914400),
                  yEmu: Math.round(fit.y * 914400),
                  wEmu: Math.round(fit.w * 914400),
                  hEmu: Math.round(fit.h * 914400),
                  progId: b.originOle.progId || "Package",
                  objName: b.originOle.fileName || `Origin_Graph_${oleId}.opju`,
                  oleBinBytes,
                  previewBytes,
                  previewExt
                });
                slide.addText(tok, { x: fit.x, y: fit.y, w: fit.w, h: fit.h, fontSize: 6, color: "FFFFFF" });
                injectedOle = true;
              }
            } catch (oleErr) {
              console.warn("[WeeklyReportStudio] OLE embed fallback to static image:", oleErr);
            }
          }
          if (!injectedOle) {
            const imgOpts = { data: b.src, x: fit.x, y: fit.y, w: fit.w, h: fit.h };
            if (fit.isCover) imgOpts.sizing = { type: "cover", w: fit.w, h: fit.h };
            slide.addImage(imgOpts);
          }
          if (hasCap) {
            slide.addText(wrToPptxRuns(b.caption, {
              fontFace: "Arial", fontSize: 11.5, italic: true, color: "374151"
            }, eqCtx), { x: rect.x, y: fit.capY, w: rect.w, h: fit.capH, align: "center", valign: "middle", margin: 0 });
          }
        } else if (b.type === "equation") {
          const stylePal = {
            green: { bg: "F7FBF4", border: "8DC63F" },
            white: { bg: "FFFFFF", border: "CBD5E1" },
            amber: { bg: "FFFDF5", border: "F59E0B" },
            bare:  null
          }[b.eqStyle || "green"];
          if (stylePal) {
            slide.addShape(roundRectShape, {
              x: rect.x, y: rect.y, w: rect.w, h: rect.h,
              rectRadius: 0.08,
              fill: { color: stylePal.bg },
              line: { color: stylePal.border, width: 1.4 }
            });
          }
          const padX = 0.16;
          let curY = rect.y + 0.10;
          const hasLeg = Boolean(String(b.legend || "").trim());
          const legH = hasLeg ? 0.36 : 0;

          if (b.heading) {
            slide.addText(wrToPptxRuns(b.heading, {
              fontFace: "Arial", fontSize: 13.5, bold: true, color: "196B24"
            }, eqCtx), { x: rect.x + padX, y: curY, w: rect.w - padX * 2, h: 0.32, valign: "middle", margin: 0 });
            curY += 0.34;
          }

          const eqBoxH = Math.max(0.55, rect.y + rect.h - curY - legH - 0.10);
          const tagStr = String(b.eqNumber || "").trim();
          const eqW = rect.w - padX * 2 - (tagStr ? 0.72 : 0);
          const eqPt = wrAutoEqFontPt(b, rect);

          if (eqMode === "hd_png") {
            const png = wrRenderLatexToPngDataUrl(b.tex || "", { fontSizePt: eqPt, color: "#111827" });
            if (png) {
              const fit = wrFitImageRect({ x: rect.x + padX, y: curY, w: eqW, h: eqBoxH }, png.wPx, png.hPx, false);
              slide.addImage({ data: png.dataUrl, x: fit.x, y: fit.y, w: fit.w, h: fit.h });
            }
          } else {
            // NATIVE POWERPOINT EDITABLE OMML (<a14:m><m:oMathPara><m:oMath>...)
            const lines = wrSplitDisplayEquations(b.tex || "");
            if (lines.length) {
              const runs = [];
              lines.forEach((line, li) => {
                const tok = eqCtx.register(line, { isDisplay: true, fontSizePt: eqPt, color: "111827" });
                runs.push({
                  text: tok,
                  options: {
                    fontFace: "Cambria Math", fontSize: eqPt, color: "111827",
                    breakLine: li < lines.length - 1
                  }
                });
              });
              slide.addText(runs, {
                x: rect.x + padX, y: curY, w: eqW, h: eqBoxH,
                align: b.align || "center", valign: "middle", paraSpaceAfter: 8
              });
            }
          }

          if (tagStr) {
            slide.addText(`(${tagStr.replace(/^\(|\)$/g, "")})`, {
              x: rect.x + rect.w - padX - 0.68, y: curY, w: 0.68, h: eqBoxH,
              fontFace: "Cambria Math", fontSize: Math.min(16, eqPt * 0.85), color: "374151",
              align: "right", valign: "middle", margin: 0
            });
          }

          if (hasLeg) {
            slide.addText(wrToPptxRuns(b.legend, {
              fontFace: "Arial", fontSize: 11, italic: true, color: "4B5563"
            }, eqCtx), {
              x: rect.x + padX, y: rect.y + rect.h - legH - 0.06, w: rect.w - padX * 2, h: legH,
              align: b.align || "center", valign: "middle", margin: 0
            });
          }
        } else if (b.type === "text") {
          const pt = wrAutoBulletFontPt(b, rect);
          const pad = (b.frame && b.frame !== "none") ? 0.14 : 0.04;
          const lhMult = Math.max(1.0, Math.min(2.0, (Number(b.lineSpacing) || 1.35) * 0.88));
          const alignPpt = b.align || "left";
          const valignPpt = b.valign || "top";
          let curY = rect.y + pad;
          let availH = Math.max(0.4, rect.h - pad * 2);
          if (b.heading) {
            slide.addText(wrToPptxRuns(b.heading, {
              fontFace: "Arial", fontSize: Math.min(18, pt + 2), bold: true, color: "196B24"
            }, eqCtx), { x: rect.x + pad, y: curY, w: rect.w - pad * 2, h: 0.36, align: alignPpt === "justify" ? "left" : alignPpt, valign: "middle", margin: 0 });
            curY += 0.38;
            availH = Math.max(0.4, rect.y + rect.h - curY - pad);
          }
          const lines = String(b.body || "").split(/\r?\n/);
          const runs = wrBuildStructuredPptxRuns(lines, { fontFace: "Arial", fontSize: pt, color: "111827" }, eqCtx, "none");
          if (runs.length) {
            slide.addText(runs, {
              x: rect.x + pad, y: curY, w: rect.w - pad * 2, h: availH,
              align: alignPpt, valign: valignPpt, paraSpaceAfter: 6, lineSpacingMultiple: lhMult
            });
          }
        } else if (b.type === "bullets") {
          const pt = wrAutoBulletFontPt(b, rect);
          const pad = (b.frame && b.frame !== "none") ? 0.14 : 0.04;
          const lhMult = Math.max(1.0, Math.min(2.0, (Number(b.lineSpacing) || 1.35) * 0.88));
          const alignPpt = b.align || "left";
          const valignPpt = b.valign || "top";
          let curY = rect.y + pad;
          let availH = Math.max(0.4, rect.h - pad * 2);
          if (b.heading) {
            slide.addText(wrToPptxRuns(b.heading, {
              fontFace: "Arial", fontSize: Math.min(18, pt + 2), bold: true, color: "196B24"
            }, eqCtx), { x: rect.x + pad, y: curY, w: rect.w - pad * 2, h: 0.38, align: alignPpt === "justify" ? "left" : alignPpt, valign: "middle", margin: 2 });
            curY += 0.40;
            availH = Math.max(0.5, rect.y + rect.h - curY - pad);
          }
          const items = Array.isArray(b.items) ? b.items : [];
          if (items.length) {
            const runs = wrBuildStructuredPptxRuns(items, { fontFace: "Arial", fontSize: pt, color: "111827" }, eqCtx, b.listStyle || "square");
            slide.addText(runs, {
              x: rect.x + pad, y: curY, w: rect.w - pad * 2, h: availH,
              align: alignPpt, valign: valignPpt, paraSpaceAfter: 6, lineSpacingMultiple: lhMult
            });
          }
        } else if (b.type === "table") {
          const pad = (b.frame && b.frame !== "none") ? 0.10 : 0;
          let curY = rect.y + pad;
          if (b.heading) {
            slide.addText(wrToPptxRuns(b.heading, {
              fontFace: "Arial", fontSize: 13.5, bold: true, color: "196B24"
            }, eqCtx), { x: rect.x + pad, y: curY, w: rect.w - pad * 2, h: 0.34, valign: "middle", margin: 2 });
            curY += 0.36;
          }
          const headers = Array.isArray(b.headers) ? b.headers : [];
          const rows = Array.isArray(b.rows) ? b.rows : [];
          const tblFont = Number(b.fontSize) > 0 ? Number(b.fontSize) : ((headers.length >= 5 || rows.length >= 6) ? 10.5 : 12);
          const tblRows = [];
          if (headers.length) {
            tblRows.push(headers.map(h => ({
              text: wrToPptxRuns(h, { fontFace: "Arial", fontSize: tblFont, bold: true, color: "FFFFFF" }, eqCtx),
              options: { fill: { color: "196B24" }, valign: "middle", align: "center" }
            })));
          }
          rows.forEach((r, ri) => {
            tblRows.push(headers.map((_, ci) => ({
              text: wrToPptxRuns(r[ci] ?? "", { fontFace: "Arial", fontSize: tblFont, color: "111827" }, eqCtx),
              options: { fill: { color: ri % 2 === 0 ? "FFFFFF" : "F4F8F2" }, valign: "middle" }
            })));
          });
          if (tblRows.length) {
            slide.addTable(tblRows, {
              x: rect.x + pad, y: curY, w: rect.w - pad * 2,
              border: { pt: 0.75, color: "CBD5E1" },
              margin: [4, 6, 4, 6], autoPage: false
            });
          }
        } else if (b.type === "callout") {
          const palMap = {
            green: { bg: "F4F9F0", border: "8DC63F", hdr: "196B24" },
            amber: { bg: "FFFBEB", border: "F59E0B", hdr: "B45309" },
            blue:  { bg: "F0F9FF", border: "0284C7", hdr: "0369A1" }
          };
          const pal = palMap[b.accent || "green"] || palMap.green;
          const pt = Number(b.fontSize) > 0 ? Number(b.fontSize) : 13;
          slide.addShape(roundRectShape, {
            x: rect.x, y: rect.y, w: rect.w, h: rect.h,
            rectRadius: 0.08, fill: { color: pal.bg }, line: { color: pal.border, width: 1.5 }
          });
          let cy = rect.y + 0.12;
          if (b.heading) {
            slide.addText(wrToPptxRuns(b.heading, {
              fontFace: "Arial", fontSize: 14, bold: true, color: pal.hdr
            }, eqCtx), { x: rect.x + 0.18, y: cy, w: rect.w - 0.36, h: 0.34, align: b.align || "left", valign: "middle", margin: 0 });
            cy += 0.38;
          }
          const lines = String(b.body || "").split(/\r?\n/).filter(Boolean);
          if (lines.length) {
            const lhMult = Math.max(1.0, Math.min(2.0, (Number(b.lineSpacing) || 1.35) * 0.88));
            const alignPpt = b.align || "left";
            const valignPpt = b.valign || "top";
            const runs = wrBuildStructuredPptxRuns(lines, { fontFace: "Arial", fontSize: pt, color: "1F2937" }, eqCtx, "none");
            slide.addText(runs, {
              x: rect.x + 0.18, y: cy, w: rect.w - 0.36, h: Math.max(0.4, rect.y + rect.h - cy - 0.12),
              align: alignPpt, valign: valignPpt, paraSpaceAfter: 4, lineSpacingMultiple: lhMult
            });
          }
        }
      });

      // Exact SKKU DOES Content Slide Footer
      slide.addImage({ data: WR_LOGOS.emblem, x: 0.04, y: 6.951, w: 0.549, h: 0.510 });
      slide.addShape(lineShape, { x: 0.722, y: 7.351, w: 11.709, h: 0, line: { color: "4EA72E", width: 1 } });
      slide.addText(String(slideNum), {
        x: 11.65, y: 7.355, w: 0.78, h: 0.145,
        fontFace: "Arial", fontSize: 10.5, color: "262626", align: "right", valign: "middle", margin: 0
      });
      slide.addImage({ data: WR_LOGOS.doesShort, x: 12.557, y: 7.069, w: 0.766, h: 0.412 });
    });

    const safeDate = exportReportDate.replace(/[^0-9]+/g, "_").replace(/^_|_$/g, "") || _wrTodayDotDate().replace(/\./g, "_");
    const slugBase = String(deck.name || deck.coverTitle || "Weekly_Report")
      .replace(/[^A-Za-z0-9]+/g, "_")
      .replace(/^_|_$/g, "")
      .slice(0, 48);
    const fileName = slugBase.includes(safeDate) ? `${slugBase}.pptx` : `${slugBase || "Weekly_Report"}_${safeDate}.pptx`;

    // Post-process PPTX archive with JSZip to inject valid Native PowerPoint OMML (<a14:m>) & Editable OriginPro OLE2 Objects (<p:oleObj>)!
    if ((eqEntries.length > 0 || oleEntries.length > 0) && window.JSZip) {
      const ab = await pptx.write({ outputType: "arraybuffer" });
      const zip = await window.JSZip.loadAsync(ab);
      const slideNames = Object.keys(zip.files).filter(n => /^ppt\/slides\/slide\d+\.xml$/i.test(n));
      const eqById = new Map(eqEntries.map(e => [String(e.id), e]));
      const oleById = new Map(oleEntries.map(e => [String(e.id), e]));

      // Ensure [Content_Types].xml declares oleObject (.bin) and preview image extensions
      if (oleEntries.length > 0 && zip.file("[Content_Types].xml")) {
        let ct = await zip.file("[Content_Types].xml").async("string");
        const ensureExt = (ext, mime) => {
          if (!new RegExp(`Extension="${ext}"`, "i").test(ct)) {
            ct = ct.replace("</Types>", `<Default Extension="${ext}" ContentType="${mime}"/></Types>`);
          }
        };
        ensureExt("bin", "application/vnd.openxmlformats-officedocument.oleObject");
        if (oleEntries.some(e => e.previewExt === "emf")) ensureExt("emf", "image/x-emf");
        if (oleEntries.some(e => e.previewExt === "png")) ensureExt("png", "image/png");
        if (oleEntries.some(e => e.previewExt === "jpg")) ensureExt("jpg", "image/jpeg");
        zip.file("[Content_Types].xml", ct);

        for (const e of oleEntries) {
          zip.file(`ppt/embeddings/oleObject${e.id}.bin`, e.oleBinBytes);
          zip.file(`ppt/media/wr_ole_prev_${e.id}.${e.previewExt}`, e.previewBytes);
        }
      }

      const xmlAttrEsc = (s) => String(s || "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");

      const buildOleAlternateContentXml = (e, rIdOle, rIdImg) => {
        const frameId = 81000 + e.id * 2;
        const picId = 81001 + e.id * 2;
        const safeName = xmlAttrEsc(e.objName);
        const safeProg = xmlAttrEsc(e.progId);
        const graphicFrame =
          `<p:graphicFrame>` +
            `<p:nvGraphicFramePr>` +
              `<p:cNvPr id="${frameId}" name="Origin Graph OLE ${e.id}"/>` +
              `<p:cNvGraphicFramePr><a:graphicFrameLocks noChangeAspect="1"/></p:cNvGraphicFramePr>` +
              `<p:nvPr/>` +
            `</p:nvGraphicFramePr>` +
            `<p:xfrm><a:off x="${e.xEmu}" y="${e.yEmu}"/><a:ext cx="${e.wEmu}" cy="${e.hEmu}"/></p:xfrm>` +
            `<a:graphic>` +
              `<a:graphicData uri="http://schemas.openxmlformats.org/presentationml/2006/ole">` +
                `<p:oleObj name="${safeName}" r:id="${rIdOle}" imgW="${e.wEmu}" imgH="${e.hEmu}" progId="${safeProg}">` +
                  `<p:embed/>` +
                  `<p:pic>` +
                    `<p:nvPicPr>` +
                      `<p:cNvPr id="${picId}" name="Origin Graph Preview ${e.id}"/>` +
                      `<p:cNvPicPr/>` +
                      `<p:nvPr/>` +
                    `</p:nvPicPr>` +
                    `<p:blipFill>` +
                      `<a:blip r:embed="${rIdImg}"/>` +
                      `<a:stretch><a:fillRect/></a:stretch>` +
                    `</p:blipFill>` +
                    `<p:spPr>` +
                      `<a:xfrm><a:off x="${e.xEmu}" y="${e.yEmu}"/><a:ext cx="${e.wEmu}" cy="${e.hEmu}"/></a:xfrm>` +
                      `<a:prstGeom prst="rect"><a:avLst/></a:prstGeom>` +
                    `</p:spPr>` +
                  `</p:pic>` +
                `</p:oleObj>` +
              `</a:graphicData>` +
            `</a:graphic>` +
          `</p:graphicFrame>`;
        return (
          `<mc:AlternateContent xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006">` +
            `<mc:Choice xmlns:v="urn:schemas-microsoft-com:vml" Requires="v">${graphicFrame}</mc:Choice>` +
            `<mc:Fallback>${graphicFrame}</mc:Fallback>` +
          `</mc:AlternateContent>`
        );
      };

      for (const sName of slideNames) {
        let xml = await zip.file(sName).async("string");
        let modified = false;

        if (xml.includes("%%WREQ_")) {
          xml = xml.replace(
            /<a:r>(?:(?!<\/a:r>)[\s\S])*?<a:t(?:\s[^>]*)?>%%WREQ_(\d+)%%<\/a:t><\/a:r>/g,
            (full, id) => eqById.get(id)?.xml || full
          );
          modified = true;
        }

        if (xml.includes("%%WROLE_")) {
          const slideFile = sName.split("/").pop();
          const relsPath = `ppt/slides/_rels/${slideFile}.rels`;
          let relsXml = zip.file(relsPath)
            ? await zip.file(relsPath).async("string")
            : `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"></Relationships>`;
          const addedRels = [];
          xml = xml.replace(
            /<p:sp>(?:(?!<\/p:sp>)[\s\S])*?%%WROLE_(\d+)%%[\s\S]*?<\/p:sp>/g,
            (full, id) => {
              const e = oleById.get(id);
              if (!e) return full;
              const rIdOle = `rIdWrOle${e.id}`;
              const rIdImg = `rIdWrOleImg${e.id}`;
              addedRels.push(
                `<Relationship Id="${rIdOle}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/oleObject" Target="../embeddings/oleObject${e.id}.bin"/>` +
                `<Relationship Id="${rIdImg}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/wr_ole_prev_${e.id}.${e.previewExt}"/>`
              );
              return buildOleAlternateContentXml(e, rIdOle, rIdImg);
            }
          );
          if (addedRels.length) {
            relsXml = relsXml.replace("</Relationships>", `${addedRels.join("")}</Relationships>`);
            zip.file(relsPath, relsXml);
          }
          modified = true;
        }

        if (modified) zip.file(sName, xml);
      }

      const finalBlob = await zip.generateAsync({
        type: "blob",
        mimeType: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
        compression: "DEFLATE"
      });
      const url = URL.createObjectURL(finalBlob);
      const a = document.createElement("a");
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 3000);
    } else {
      await pptx.writeFile({ fileName });
    }

    if (typeof recordUserActivity === "function") {
      recordUserActivity("Weekly Report", "Exported SKKU DOES PPTX", `Exported ${fileName} (${deck.slides.length + 1} slides, ${eqEntries.length} native OMML equations, ${oleEntries.length} editable Origin OLE graphs).`);
    }
    if (typeof showToast === "function") {
      const notes = [];
      if (eqMode === "hd_png") notes.push("HD 300-DPI Math PNGs");
      else if (eqEntries.length) notes.push(`${eqEntries.length} Native Editable Equations`);
      if (oleEntries.length) notes.push(`${oleEntries.length} Editable Origin OLE Graph${oleEntries.length > 1 ? "s" : ""}`);
      if (!notes.length) notes.push("SKKU DOES template");
      showToast(`📥 Exported ${fileName} (${deck.slides.length + 1} slides · ${notes.join(" · ")})!`, "success");
    }
  } catch (err) {
    console.error("[WeeklyReportStudio] Export error:", err);
    if (typeof showToast === "function") showToast(`PPTX export error: ${err.message}`, "error");
  } finally {
    if (btn) { btn.disabled = false; btn.innerHTML = prevLabel || "📥 Export .pptx"; }
  }
}
window.wrExportPptx = wrExportPptx;

// Boot global paste & keyboard handlers
_wrBindGlobalHandlers();
