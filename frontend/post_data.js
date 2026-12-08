// ============================================================================
// Post-Data Processing Engine: Multi-CIF Interlayer & Atomic Distance Analyzer
// (Batch CIF Loader, PBC Slab Unwrapping, Layer Clustering, Origin-Style Plot,
//  Live Side-View Crystal Schematic & Multi-Tab Excel/CSV/TSV Export — v162)
// ============================================================================

// Harmonious Publication-Grade Scientific Color Palettes (v210 — Zero Harsh Black Curves!)
window.POST_DATA_COLOR_PALETTES = {
  nature_vivid: {
    name: "Nature / PRL Vivid",
    upper: "#dc2626",
    lower: "#1d4ed8",
    colors: [
      "#1d4ed8", // d1: royal blue
      "#dc2626", // d2: crimson red
      "#059669", // d3: emerald green
      "#d97706", // d4: warm amber
      "#7c3aed", // d5: royal violet
      "#0891b2", // d6: deep teal cyan
      "#db2777", // d7: rose magenta
      "#65a30d", // d8: olive green
      "#4f46e5", // d9: indigo
      "#ea580c", // d10: burnt orange
      "#0284c7", // d11: sky cobalt
      "#9333ea"  // d12: plum violet
    ]
  },
  okabe_ito: {
    name: "Okabe–Ito (Colorblind-Safe)",
    upper: "#d55e00",
    lower: "#0072b2",
    colors: [
      "#0072b2", // ocean blue
      "#d55e00", // vermilion
      "#009e73", // bluish green
      "#cc79a7", // reddish purple
      "#e69f00", // warm gold-orange
      "#56b4e9", // sky blue
      "#882255", // wine
      "#44aa99", // turquoise
      "#332288", // deep indigo
      "#aa4499", // orchid
      "#117733", // forest green
      "#999933"  // muted olive
    ]
  },
  editorial_warm: {
    name: "ACS / Editorial Warm",
    upper: "#c2410c",
    lower: "#0369a1",
    colors: [
      "#0369a1", // ocean blue
      "#c2410c", // terracotta
      "#0f766e", // forest teal
      "#9333ea", // royal plum
      "#ca8a04", // ochre gold
      "#be123c", // berry crimson
      "#15803d", // botanical green
      "#4338ca", // deep cobalt
      "#b45309", // warm amber
      "#0e7490", // slate cyan
      "#a21caf", // magenta plum
      "#4d7c0f"  // moss green
    ]
  },
  cool_scientific: {
    name: "Modern Cool Scientific",
    upper: "#e11d48",
    lower: "#2563eb",
    colors: [
      "#2563eb", // cobalt blue
      "#e11d48", // vivid rose-crimson
      "#0d9488", // seafoam teal
      "#f97316", // bright tangerine
      "#6366f1", // periwinkle indigo
      "#16a34a", // vivid emerald
      "#a855f7", // amethyst
      "#06b6d4", // bright cyan
      "#ec4899", // pink rose
      "#eab308", // sunflower gold
      "#3b82f6", // azure
      "#10b981"  // mint emerald
    ]
  },
  pastel_journal: {
    name: "Soft Muted Journal",
    upper: "#ef4444",
    lower: "#3b82f6",
    colors: [
      "#3b82f6", // soft royal blue
      "#ef4444", // soft coral red
      "#10b981", // soft emerald
      "#f59e0b", // soft amber
      "#8b5cf6", // soft lavender
      "#06b6d4", // soft cyan
      "#ec4899", // soft rose
      "#84cc16", // soft lime
      "#6366f1", // soft indigo
      "#f97316", // soft peach-orange
      "#14b8a6", // soft teal
      "#a855f7"  // soft orchid
    ]
  }
};

function getPostDataPaletteKey() {
  try {
    const k = localStorage.getItem("post_data_color_palette_v1");
    if (k && window.POST_DATA_COLOR_PALETTES[k]) return k;
  } catch (_) {}
  return "nature_vivid";
}
window.getPostDataPaletteKey = getPostDataPaletteKey;

function getPostDataPaletteObj(key = null) {
  const k = (key && window.POST_DATA_COLOR_PALETTES[key]) ? key : getPostDataPaletteKey();
  return window.POST_DATA_COLOR_PALETTES[k] || window.POST_DATA_COLOR_PALETTES.nature_vivid;
}
window.getPostDataPaletteObj = getPostDataPaletteObj;

function getPostDataColorPalette(key = null) {
  return getPostDataPaletteObj(key).colors;
}
window.getPostDataColorPalette = getPostDataColorPalette;

function setPostDataColorPalette(key) {
  if (!window.POST_DATA_COLOR_PALETTES[key]) return;
  try { localStorage.setItem("post_data_color_palette_v1", key); } catch (_) {}
  syncPostDataPaletteAndMediaUI();
  if (typeof renderPostDataTab === "function") renderPostDataTab();
  if (typeof renderSpinValleyAll === "function") renderSpinValleyAll();
  if (typeof renderTopoRashbaCanvasOnly === "function") renderTopoRashbaCanvasOnly();
}
window.setPostDataColorPalette = setPostDataColorPalette;

function getPostDataMediaScale() {
  try {
    const v = parseFloat(localStorage.getItem("post_data_media_scale_v1"));
    if (Number.isFinite(v) && v >= 1.0 && v <= 3.0) return v;
  } catch (_) {}
  return 2.0; // Default: Crisp Full HD 2.0× (~1920px wide!)
}
window.getPostDataMediaScale = getPostDataMediaScale;

function setPostDataMediaScale(val) {
  const v = Math.max(1.0, Math.min(3.0, parseFloat(val) || 2.0));
  try { localStorage.setItem("post_data_media_scale_v1", String(v)); } catch (_) {}
  syncPostDataPaletteAndMediaUI();
}
window.setPostDataMediaScale = setPostDataMediaScale;

function syncPostDataPaletteAndMediaUI() {
  const palKey = getPostDataPaletteKey();
  const scaleStr = String(getPostDataMediaScale());
  ["pd-palette-select", "pd-fmt-palette", "sv-palette-select", "sv-fmt-palette", "tr-fmt-palette"].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.value = palKey;
  });
  ["pd-fmt-media-res", "sv-fmt-media-res", "tr-fmt-media-res"].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.value = scaleStr;
  });
}
window.syncPostDataPaletteAndMediaUI = syncPostDataPaletteAndMediaUI;

const POST_DATA_PALETTE = window.POST_DATA_COLOR_PALETTES.nature_vivid.colors;

const POST_DATA_CPK = {
  H:  { fill: "#f8fafc", stroke: "#64748b", r: 0.55 },
  B:  { fill: "#f9a8d4", stroke: "#be185d", r: 0.85 },
  C:  { fill: "#4b5563", stroke: "#111827", r: 0.80 },
  N:  { fill: "#b0c4de", stroke: "#475569", r: 0.78 },
  O:  { fill: "#ef4444", stroke: "#991b1b", r: 0.76 },
  F:  { fill: "#86efac", stroke: "#15803d", r: 0.72 },
  Si: { fill: "#3b6ef5", stroke: "#1e3a8a", r: 1.05 },
  P:  { fill: "#c4a3c9", stroke: "#6b3e73", r: 1.00 },
  S:  { fill: "#facc15", stroke: "#a16207", r: 0.96 },
  Se: { fill: "#fb923c", stroke: "#9a3412", r: 1.06 },
  Te: { fill: "#d97706", stroke: "#78350f", r: 1.16 },
  Ti: { fill: "#94a3b8", stroke: "#334155", r: 1.18 },
  V:  { fill: "#a8a29e", stroke: "#44403c", r: 1.15 },
  Cr: { fill: "#60a5fa", stroke: "#1d4ed8", r: 1.14 },
  Mn: { fill: "#a78bfa", stroke: "#5b21b6", r: 1.14 },
  Fe: { fill: "#ea580c", stroke: "#7c2d12", r: 1.14 },
  Co: { fill: "#f472b6", stroke: "#9d174d", r: 1.12 },
  Ni: { fill: "#4ade80", stroke: "#166534", r: 1.10 },
  Cu: { fill: "#d97706", stroke: "#78350f", r: 1.10 },
  Zn: { fill: "#818cf8", stroke: "#3730a3", r: 1.08 },
  Ga: { fill: "#c084fc", stroke: "#6b21a8", r: 1.12 },
  Ge: { fill: "#2dd4bf", stroke: "#115e59", r: 1.12 },
  As: { fill: "#c084fc", stroke: "#581c87", r: 1.08 },
  Mo: { fill: "#9b7b9b", stroke: "#4a2c4a", r: 1.26 },
  W:  { fill: "#38bdf8", stroke: "#075985", r: 1.28 },
  Nb: { fill: "#67e8f9", stroke: "#155e75", r: 1.26 },
  Ta: { fill: "#60a5fa", stroke: "#1e3a8a", r: 1.26 },
  Pt: { fill: "#cbd5e1", stroke: "#475569", r: 1.24 },
  Au: { fill: "#fbbf24", stroke: "#92400e", r: 1.24 },
  K:  { fill: "#a855f7", stroke: "#581c87", r: 1.32 },
  Na: { fill: "#8b5cf6", stroke: "#4c1d95", r: 1.22 },
  Li: { fill: "#c084fc", stroke: "#6b21a8", r: 1.05 }
};

const POST_DATA_COV_RAD = {
  H: 0.31, B: 0.84, C: 0.76, N: 0.71, O: 0.66, F: 0.57,
  Si: 1.11, P: 1.07, S: 1.05, Se: 1.20, Te: 1.38,
  Ti: 1.60, V: 1.53, Cr: 1.39, Mn: 1.39, Fe: 1.32, Co: 1.26, Ni: 1.24, Cu: 1.32, Zn: 1.22,
  Ga: 1.22, Ge: 1.20, As: 1.19, Mo: 1.54, W: 1.62, Nb: 1.64, Ta: 1.70, Pt: 1.36, Au: 1.36,
  K: 2.03, Na: 1.66, Li: 1.28
};

window.POST_DATA_STATE = {
  items: [],            // [{ id, filename, xRaw, xVal, enabled, crystal, rawText }]
  sortMode: "manual",   // "manual" | "param_asc" | "param_desc" | "name_asc" | "name_desc"
  dragSrcIdx: -1,
  hiddenSeries: new Set(),
  customLayerPairs: [], // [{ idxA, idxB }] — any two atomic layers (e.g. L1-L3 Se-S)
  customPairs: [],      // [{ aIdx, bIdx, label }] — custom 3D bond atom pairs
  lastResult: null,
  hoverInfo: null,
  activeFrameIdx: -1,   // -1 = Ref structure, 0..rows.length-1 = inspected/animated structure frame
  animFloatIdx: null,   // Fractional frame index during smooth playback/video export
  isPlaying: false,
  animRafId: 0,
  animLastTs: 0,
  animSpeed: 1.0,       // 0.5x | 1x | 2x | 4x
  motionScale: 15,      // Displacement exaggeration relative to Ref (1x, 5x, 15x, 30x, 50x)
  animSmooth: true,     // Smoothly interpolate atomic coordinates between frames
  isExportingMedia: false,
  zoom: 1.0,
  zoomTarget: "all", // "all" | "A" | "B"
  panelZooms: { A: 1.0, B: 1.0 },
  wheelZoomEnabled: false,
  dragBound: false
};

function syncPostDataZoomUI() {
  const t = POST_DATA_STATE.zoomTarget || "all";
  const pz = POST_DATA_STATE.panelZooms || (POST_DATA_STATE.panelZooms = { A: 1.0, B: 1.0 });
  const z = t === "all" ? (0.5 * ((pz.A || 1.0) + (pz.B || 1.0))) : (pz[t] || 1.0);
  POST_DATA_STATE.zoom = pz.A || 1.0;
  const badge = document.getElementById("pd-zoom-badge");
  if (badge) badge.textContent = `${Math.round(z * 100)}%`;
  const sel = document.getElementById("pd-zoom-target");
  if (sel && sel.value !== t) sel.value = t;
}
window.syncPostDataZoomUI = syncPostDataZoomUI;

function setPostDataZoomTarget(target) {
  POST_DATA_STATE.zoomTarget = ["all", "A", "B"].includes(target) ? target : "all";
  syncPostDataZoomUI();
}
window.setPostDataZoomTarget = setPostDataZoomTarget;

function stepPostDataZoom(dir, explicitTarget = null) {
  const f = dir > 0 ? 1.2 : (1 / 1.2);
  const pz = POST_DATA_STATE.panelZooms || (POST_DATA_STATE.panelZooms = { A: 1.0, B: 1.0 });
  const t = explicitTarget || POST_DATA_STATE.zoomTarget || "all";
  const keys = t === "all" ? ["A", "B"] : [t];
  keys.forEach(k => {
    pz[k] = Math.max(0.4, Math.min(5.0, Number(((pz[k] || 1.0) * f).toFixed(3))));
  });
  if (explicitTarget && explicitTarget !== "all") POST_DATA_STATE.zoomTarget = explicitTarget;
  syncPostDataZoomUI();
  renderPostDataTab();
}
window.stepPostDataZoom = stepPostDataZoom;

function resetPostDataZoom(targetOverride = null) {
  const pz = POST_DATA_STATE.panelZooms || (POST_DATA_STATE.panelZooms = { A: 1.0, B: 1.0 });
  const t = targetOverride || POST_DATA_STATE.zoomTarget || "all";
  const keys = t === "all" ? ["A", "B"] : [t];
  keys.forEach(k => { pz[k] = 1.0; });
  syncPostDataZoomUI();
  renderPostDataTab();
}
window.resetPostDataZoom = resetPostDataZoom;

// ---------------- Math & Crystallography Helpers ----------------

function _pdCross(a, b) {
  return [a[1]*b[2] - a[2]*b[1], a[2]*b[0] - a[0]*b[2], a[0]*b[1] - a[1]*b[0]];
}
function _pdDot(a, b) { return a[0]*b[0] + a[1]*b[1] + a[2]*b[2]; }
function _pdNorm(a) { return Math.sqrt(a[0]*a[0] + a[1]*a[1] + a[2]*a[2]); }
function _pdMod1(v) { const r = v - Math.floor(v); return r >= 0.999999 ? 0 : r; }

function _pdFracToCart(u, v, w, vecs) {
  return [
    u * vecs[0][0] + v * vecs[1][0] + w * vecs[2][0],
    u * vecs[0][1] + v * vecs[1][1] + w * vecs[2][1],
    u * vecs[0][2] + v * vecs[1][2] + w * vecs[2][2]
  ];
}

function _pdMinImageDist(a1, a2, vecs) {
  // Exact 3x3x3 periodic minimum image Cartesian distance (Å)
  const du0 = a2.x - a1.x, dv0 = a2.y - a1.y, dw0 = a2.z - a1.z;
  let best = Infinity;
  for (let i = -1; i <= 1; i++) {
    for (let j = -1; j <= 1; j++) {
      for (let k = -1; k <= 1; k++) {
        const c = _pdFracToCart(du0 + i, dv0 + j, dw0 + k, vecs);
        const d2 = c[0]*c[0] + c[1]*c[1] + c[2]*c[2];
        if (d2 < best) best = d2;
      }
    }
  }
  return Math.sqrt(best);
}

// ---------------- Smart Filename -> X Parameter Parser (LCP-Aware) ----------------

const POST_DATA_EXT_RE = /\.(cif|cell|xsd|castep|msi|car|vasp|xyz|extxyz)$/i;
const POST_DATA_VASP_NAME_RE = /^(poscar|contcar)([._-].*)?$/i;

function _pdIsSupportedStructureFile(filename) {
  const base = String(filename || "").replace(/^.*[\\/]/, "").trim();
  return POST_DATA_EXT_RE.test(base) || POST_DATA_VASP_NAME_RE.test(base);
}

function _pdStripStructureExt(name) {
  return String(name || "").replace(POST_DATA_EXT_RE, "").trim();
}

function _pdLongestCommonPrefix(strs) {
  if (!strs || strs.length < 2) return "";
  let pref = strs[0];
  for (let i = 1; i < strs.length; i++) {
    let j = 0;
    const s = strs[i];
    const maxL = Math.min(pref.length, s.length);
    while (j < maxL && pref[j] === s[j]) j++;
    pref = pref.slice(0, j);
    if (!pref) break;
  }
  // Never cut inside a signed number token (e.g. if all files start with "E-0.")
  pref = pref.replace(/[+-]?\d*\.?\d*$/, (m) => {
    if (!m) return "";
    if (strs.some(s => s === pref)) return m;
    return "";
  });
  return pref;
}

function _pdInferBatchXValues(filenames, relPaths = null, parsedItems = null) {
  const baseStems = filenames.map(fn => _pdStripStructureExt(String(fn || "").replace(/^.*[\\/]/, "")));
  // If multiple files share identical basenames (e.g. E_-0.5/Band-DOS.cell, E_0/Band-DOS.cell), use relative paths!
  const uniqueBases = new Set(baseStems.map(s => s.toLowerCase()));
  const useRel = Array.isArray(relPaths) && relPaths.length === filenames.length &&
    uniqueBases.size < filenames.length && relPaths.some(p => /[\\/]/.test(String(p || "")));
  const stems = useRel
    ? relPaths.map(p => _pdStripStructureExt(String(p || "").replace(/\\/g, "/")))
    : baseStems;

  const lcp = _pdLongestCommonPrefix(stems);
  const allIdenticalStems = stems.length > 1 && stems.every(s => s === stems[0]);
  const out = [];
  let parsedNumericCount = 0;

  for (let i = 0; i < stems.length; i++) {
    const stem = stems[i];
    const suf = lcp ? stem.slice(lcp.length).trim() : stem;
    let val = null;

    if (!allIdenticalStems && (!suf || /^(pristine|zero|ref|orig|initial|0+|none|no[\s_-]*e|ef0)$/i.test(suf))) {
      val = 0.0;
      parsedNumericCount++;
    } else if (!allIdenticalStems) {
      const cleaned = suf.replace(/^[_\-\s=:,/]+(?=[+-]?\d)/, (m) => (m.endsWith("-") ? "-" : ""));
      const mAll = cleaned.match(/[+-]?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/g);
      if (mAll && mAll.length) {
        val = parseFloat(mAll[mAll.length - 1]);
        parsedNumericCount++;
      } else {
        const mStem = stem.match(/[+-]?\d+(?:\.\d+)?/g);
        if (mStem && mStem.length) {
          val = parseFloat(mStem[mStem.length - 1]);
          parsedNumericCount++;
        }
      }
    }
    out.push(isFinite(val) ? val : null);
  }

  // Fallback / enrichment: if CASTEP .cell / .castep files have varying embedded EXTERNAL_EFIELD values
  // and filename parsing couldn't distinguish them, use the exact embedded E-field component!
  if (Array.isArray(parsedItems) && parsedItems.length === filenames.length) {
    const eVals = parsedItems.map(p => (p?.crystal && Number.isFinite(p.crystal.efieldVal)) ? p.crystal.efieldVal : null);
    const nonNullE = eVals.filter(v => v !== null);
    const uniqueOut = new Set(out.filter(v => v !== null).map(v => Number(v).toFixed(6)));
    const uniqueE = new Set(nonNullE.map(v => Number(v).toFixed(6)));
    if (nonNullE.length === filenames.length && uniqueE.size > 1 && uniqueOut.size < Math.min(2, filenames.length)) {
      return eVals.map(v => Number(v.toFixed(6)));
    }
    for (let i = 0; i < out.length; i++) {
      if (out[i] === null && eVals[i] !== null) out[i] = Number(eVals[i].toFixed(6));
    }
  }

  return out.map((v, idx) => (isFinite(v) && v !== null) ? v : idx);
}

// ---------------- Multi-Format Crystal Structure Parsers ----------------
// Supports: *.cif, CASTEP *.cell, Materials Studio *.xsd (with full SpaceGroup symmetry expansion),
// CASTEP *.castep (Final Configuration), Materials Studio *.msi & *.car, VASP POSCAR/CONTCAR, *.xyz

function _pdInvert3x3(m) {
  const a = m[0][0], b = m[0][1], c = m[0][2];
  const d = m[1][0], e = m[1][1], f = m[1][2];
  const g = m[2][0], h = m[2][1], k = m[2][2];
  const det = a*(e*k - f*h) - b*(d*k - f*g) + c*(d*h - e*g);
  if (Math.abs(det) < 1e-12) return [[1,0,0],[0,1,0],[0,0,1]];
  const inv = 1 / det;
  return [
    [(e*k - f*h)*inv, (c*h - b*k)*inv, (b*f - c*e)*inv],
    [(f*g - d*k)*inv, (a*k - c*g)*inv, (c*d - a*f)*inv],
    [(d*h - e*g)*inv, (b*g - a*h)*inv, (a*e - b*d)*inv]
  ];
}

function _pdCartToFrac(x, y, z, vecs) {
  // vecs rows are a, b, c -> cart = [u,v,w] * vecs => [u,v,w] = cart * inv(vecs)
  const inv = _pdInvert3x3(vecs);
  return [
    x * inv[0][0] + y * inv[1][0] + z * inv[2][0],
    x * inv[0][1] + y * inv[1][1] + z * inv[2][1],
    x * inv[0][2] + y * inv[1][2] + z * inv[2][2]
  ];
}

function _pdVectorsToParams(vecs) {
  if (typeof castepVectorsToParams === "function") return castepVectorsToParams(vecs);
  const a = _pdNorm(vecs[0]), b = _pdNorm(vecs[1]), c = _pdNorm(vecs[2]);
  const clamp = v => Math.max(-1, Math.min(1, v));
  const rad2deg = 180 / Math.PI;
  const alpha = Math.acos(clamp(_pdDot(vecs[1], vecs[2]) / Math.max(1e-12, b * c))) * rad2deg;
  const beta  = Math.acos(clamp(_pdDot(vecs[0], vecs[2]) / Math.max(1e-12, a * c))) * rad2deg;
  const gamma = Math.acos(clamp(_pdDot(vecs[0], vecs[1]) / Math.max(1e-12, a * b))) * rad2deg;
  return { a, b, c, alpha, beta, gamma };
}

function _pdParamsToVectors(a, b, c, alpha, beta, gamma) {
  if (typeof castepParamsToVectors === "function") return castepParamsToVectors(a, b, c, alpha, beta, gamma);
  const d2r = Math.PI / 180;
  const al = alpha * d2r, be = beta * d2r, ga = gamma * d2r;
  const cosA = Math.cos(al), cosB = Math.cos(be), cosG = Math.cos(ga), sinG = Math.sin(ga) || 1;
  const cx = c * cosB;
  const cy = c * (cosA - cosB * cosG) / sinG;
  const cz = Math.sqrt(Math.max(1e-12, c * c - cx * cx - cy * cy));
  return [[a, 0, 0], [b * cosG, b * sinG, 0], [cx, cy, cz]];
}

function _pdCleanElement(raw) {
  if (typeof castepCleanElement === "function") return castepCleanElement(raw);
  const m = String(raw || "").trim().match(/^([A-Z][a-z]?)/);
  return m ? m[1] : "X";
}

function _pdComputeFormula(atoms) {
  if (typeof castepComputeFormula === "function") return castepComputeFormula(atoms);
  const counts = {};
  (atoms || []).forEach(a => { const e = a.element || "X"; counts[e] = (counts[e] || 0) + 1; });
  return Object.entries(counts).map(([e, n]) => n > 1 ? `${e}${n}` : e).join("") || "Unknown";
}

function _pdNormalizeCrystal(raw, formatTag, filename, extra = {}) {
  if (!raw || !Array.isArray(raw.atoms) || raw.atoms.length < 2) return null;
  const vecs = raw.vectors || (raw.a ? _pdParamsToVectors(raw.a, raw.b, raw.c, raw.alpha || 90, raw.beta || 90, raw.gamma || 90) : null);
  if (!vecs || vecs.length !== 3) return null;
  const lat = raw.lattice || (isFinite(raw.a) ? { a: raw.a, b: raw.b, c: raw.c, alpha: raw.alpha, beta: raw.beta, gamma: raw.gamma } : _pdVectorsToParams(vecs));
  const vol = Math.abs(_pdDot(vecs[0], _pdCross(vecs[1], vecs[2])));
  const elCount = {};
  const atoms = raw.atoms.map(at => {
    const el = _pdCleanElement(at.element || at.label || "X");
    elCount[el] = (elCount[el] || 0) + 1;
    return {
      element: el,
      label: at.label || `${el}${elCount[el]}`,
      x: Number(at.x),
      y: Number(at.y),
      z: Number(at.z)
    };
  }).filter(a => isFinite(a.x) && isFinite(a.y) && isFinite(a.z));
  if (atoms.length < 2) return null;
  const formula = (raw.formula && raw.formula !== "Unknown") ? raw.formula : _pdComputeFormula(atoms);
  return {
    filename,
    format: formatTag,
    formula,
    a: lat.a, b: lat.b, c: lat.c,
    alpha: lat.alpha, beta: lat.beta, gamma: lat.gamma,
    volume: vol,
    vectors: vecs,
    natoms: atoms.length,
    atoms,
    efieldVal: isFinite(extra.efieldVal) ? extra.efieldVal : null
  };
}

function _pdExpandXsdSymmetry(xsdText, baseAtoms) {
  // Materials Studio .xsd stores asymmetric atoms inside <IdentityMapping> and 3x4 affine fractional ops in <SpaceGroup Operators="..."/>
  const sgMatch = String(xsdText || "").match(/<SpaceGroup\b([^>]+)>/i);
  if (!sgMatch) return baseAtoms;
  const opsM = sgMatch[1].match(/Operators="([^"]+)"/i);
  if (!opsM || !opsM[1]) return baseAtoms;
  const opStrs = opsM[1].split(":").map(s => s.trim()).filter(Boolean);
  if (opStrs.length <= 1) return baseAtoms;

  const ops = opStrs.map(s => s.split(",").map(Number)).filter(arr => arr.length === 12 && arr.every(isFinite));
  if (ops.length <= 1) return baseAtoms;

  const expanded = [];
  const elCounter = {};
  const distMod1 = (a, b) => {
    let d = Math.abs(_pdMod1(a) - _pdMod1(b));
    return d > 0.5 ? 1 - d : d;
  };

  baseAtoms.forEach(at => {
    const u0 = _pdMod1(at.x), v0 = _pdMod1(at.y), w0 = _pdMod1(at.z);
    ops.forEach((op, oi) => {
      const u = _pdMod1(op[0]*u0 + op[1]*v0 + op[2]*w0 + op[3]);
      const v = _pdMod1(op[4]*u0 + op[5]*v0 + op[6]*w0 + op[7]);
      const w = _pdMod1(op[8]*u0 + op[9]*v0 + op[10]*w0 + op[11]);
      const exists = expanded.some(ex =>
        ex.element === at.element &&
        distMod1(ex.x, u) < 1.5e-3 &&
        distMod1(ex.y, v) < 1.5e-3 &&
        distMod1(ex.z, w) < 1.5e-3
      );
      if (!exists) {
        elCounter[at.element] = (elCounter[at.element] || 0) + 1;
        expanded.push({
          ...at,
          label: (oi === 0 && at.label) ? at.label : `${at.element}${elCounter[at.element]}`,
          x: u, y: v, z: w
        });
      }
    });
  });
  return expanded.length >= baseAtoms.length ? expanded : baseAtoms;
}

function _pdExtractCastepCellEfield(cellText) {
  const m = String(cellText || "").match(/%BLOCK\s+EXTERNAL_EFIELD\s*\n([\s\S]*?)%ENDBLOCK\s+EXTERNAL_EFIELD/i);
  if (!m) return null;
  const rows = m[1].split(/\r?\n/).map(l => l.trim()).filter(l => l && !l.startsWith("#") && !l.startsWith("!"));
  for (const r of rows) {
    const nums = r.split(/\s+/).map(Number).filter(isFinite);
    if (nums.length >= 3) {
      // Pick dominant component (typically Ez along stacking axis c)
      let best = nums[2];
      if (Math.abs(nums[0]) > Math.abs(best)) best = nums[0];
      if (Math.abs(nums[1]) > Math.abs(best)) best = nums[1];
      return Math.abs(best) < 1e-9 ? 0 : best;
    }
  }
  return null;
}

function _pdParseCastepOutputCrystal(castepText, filename) {
  const txt = String(castepText || "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  // Find LAST Real Lattice(A) block (captures final optimized cell in GeomOpt!)
  const latMatches = [...txt.matchAll(/Real Lattice\(A\)[^\n]*\n([^\n]+)\n([^\n]+)\n([^\n]+)/gi)];
  if (!latMatches.length) return null;
  const lastLat = latMatches[latMatches.length - 1];
  const vecs = [1, 2, 3].map(idx => {
    const nums = lastLat[idx].trim().split(/\s+/).map(Number).filter(isFinite);
    return nums.length >= 3 ? [nums[0], nums[1], nums[2]] : null;
  });
  if (vecs.some(v => !v)) return null;

  // Find LAST Cell Contents fractional coordinates table (Final Configuration if GeomOpt!)
  const cellMatches = [...txt.matchAll(/Element\s+Atom\s+Fractional coordinates of atoms[\s\S]*?x-+x\n([\s\S]*?)x{20,}/gi)];
  if (!cellMatches.length) return null;
  const lastAtomsBlock = cellMatches[cellMatches.length - 1][1];
  const atoms = [];
  lastAtomsBlock.split("\n").forEach(line => {
    const m = line.match(/x\s+([A-Za-z]{1,2})\s+(\d+)\s+([+-]?\d+\.\d+)\s+([+-]?\d+\.\d+)\s+([+-]?\d+\.\d+)\s+x/);
    if (m) {
      atoms.push({
        element: _pdCleanElement(m[1]),
        label: `${_pdCleanElement(m[1])}${m[2]}`,
        x: parseFloat(m[3]),
        y: parseFloat(m[4]),
        z: parseFloat(m[5])
      });
    }
  });
  if (atoms.length < 2) return null;
  return _pdNormalizeCrystal({ vectors: vecs, atoms }, "CASTEP", filename);
}

function _pdParseMsiCrystal(msiText, filename) {
  // Materials Studio .msi text format: (A D A3 (x y z)), (A D B3 ...), (A D C3 ...), and Atom objects with ACL & XYZ
  const txt = String(msiText || "");
  const getVec = (tag) => {
    const m = txt.match(new RegExp(`\\(A\\s+D\\s+${tag}\\s+\\(\\s*([+-]?[\\d.eE+-]+)\\s+([+-]?[\\d.eE+-]+)\\s+([+-]?[\\d.eE+-]+)\\s*\\)\\s*\\)`, "i"));
    return m ? [parseFloat(m[1]), parseFloat(m[2]), parseFloat(m[3])] : null;
  };
  const vA = getVec("A3"), vB = getVec("B3"), vC = getVec("C3");
  if (!vA || !vB || !vC) return null;
  const vecs = [vA, vB, vC];
  const atoms = [];
  const atomBlocks = txt.split(/\(\d+\s+Atom\b/i).slice(1);
  atomBlocks.forEach((blk, idx) => {
    const aclM = blk.match(/\(A\s+C\s+ACL\s+"([^"]+)"\)/i);
    const xyzM = blk.match(/\(A\s+D\s+XYZ\s+\(\s*([+-]?[\d.eE+-]+)\s+([+-]?[\d.eE+-]+)\s+([+-]?[\d.eE+-]+)\s*\)\)/i);
    if (!aclM || !xyzM) return;
    const aclParts = aclM[1].trim().split(/\s+/);
    const el = _pdCleanElement(aclParts[aclParts.length - 1]);
    const lblM = blk.match(/\(A\s+C\s+Label\s+"([^"]+)"\)/i);
    const frac = _pdCartToFrac(parseFloat(xyzM[1]), parseFloat(xyzM[2]), parseFloat(xyzM[3]), vecs);
    atoms.push({ element: el, label: lblM ? lblM[1] : `${el}${idx + 1}`, x: frac[0], y: frac[1], z: frac[2] });
  });
  return _pdNormalizeCrystal({ vectors: vecs, atoms }, "MSI", filename);
}

function _pdParseCarCrystal(carText, filename) {
  // Materials Studio .car format: PBC a b c alpha beta gamma ... followed by atom lines (name x y z ... element)
  const lines = String(carText || "").replace(/\r\n/g, "\n").split("\n");
  let vecs = null;
  const atoms = [];
  for (const raw of lines) {
    const l = raw.trim();
    if (!l || l.startsWith("!") || l.startsWith("BIOSYM") || l.startsWith("PBC=ON") || l.startsWith("end")) continue;
    if (/^PBC\s+/i.test(l)) {
      const nums = l.replace(/^PBC\s+/i, "").split(/\s+/).map(Number).filter(isFinite);
      if (nums.length >= 6) vecs = _pdParamsToVectors(nums[0], nums[1], nums[2], nums[3], nums[4], nums[5]);
      continue;
    }
    const p = l.split(/\s+/);
    if (p.length >= 8 && isFinite(Number(p[1])) && isFinite(Number(p[2])) && isFinite(Number(p[3]))) {
      const el = _pdCleanElement(p[7]);
      const cx = parseFloat(p[1]), cy = parseFloat(p[2]), cz = parseFloat(p[3]);
      atoms.push({ element: el, label: p[0], cx, cy, cz });
    }
  }
  if (!vecs || atoms.length < 2) return null;
  const fracAtoms = atoms.map(a => {
    const f = _pdCartToFrac(a.cx, a.cy, a.cz, vecs);
    return { element: a.element, label: a.label, x: f[0], y: f[1], z: f[2] };
  });
  return _pdNormalizeCrystal({ vectors: vecs, atoms: fracAtoms }, "CAR", filename);
}

function _pdParsePoscarCrystal(posText, filename) {
  const lines = String(posText || "").replace(/\r\n/g, "\n").split("\n").map(l => l.trim());
  if (lines.length < 8) return null;
  const scale = parseFloat(lines[1]);
  if (!isFinite(scale) || scale === 0) return null;
  const vecs = [2, 3, 4].map(i => lines[i].split(/\s+/).slice(0, 3).map(v => parseFloat(v) * Math.abs(scale)));
  if (vecs.some(r => r.length < 3 || r.some(v => !isFinite(v)))) return null;
  if (scale < 0) {
    const vol = Math.abs(_pdDot(vecs[0], _pdCross(vecs[1], vecs[2])));
    const fac = Math.cbrt(Math.abs(scale) / Math.max(1e-12, vol));
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) vecs[i][j] *= fac;
  }
  let idx = 5;
  let symbols = [];
  const tok5 = lines[idx].split(/\s+/).filter(Boolean);
  if (tok5.every(t => /^[A-Za-z]{1,2}$/.test(t))) {
    symbols = tok5.map(_pdCleanElement);
    idx++;
  }
  const counts = (lines[idx] || "").split(/\s+/).map(Number).filter(n => Number.isInteger(n) && n > 0);
  if (!counts.length) return null;
  idx++;
  if (!symbols.length) symbols = counts.map((_, k) => `X${k + 1}`);
  if (/^s/i.test(lines[idx] || "")) idx++; // Selective dynamics
  const coordMode = (lines[idx] || "Direct").trim().toLowerCase();
  const isCart = coordMode.startsWith("c") || coordMode.startsWith("k");
  idx++;
  const atoms = [];
  for (let s = 0; s < counts.length; s++) {
    const el = symbols[s] || "X";
    for (let k = 0; k < counts[s] && idx < lines.length; k++, idx++) {
      const p = (lines[idx] || "").split(/\s+/).map(Number);
      if (p.length < 3 || !isFinite(p[0])) continue;
      let f = [p[0], p[1], p[2]];
      if (isCart) f = _pdCartToFrac(p[0] * Math.abs(scale), p[1] * Math.abs(scale), p[2] * Math.abs(scale), vecs);
      atoms.push({ element: el, label: `${el}${k + 1}`, x: f[0], y: f[1], z: f[2] });
    }
  }
  return _pdNormalizeCrystal({ vectors: vecs, atoms }, "VASP", filename);
}

function _pdParseXyzCrystal(xyzText, filename) {
  const lines = String(xyzText || "").replace(/\r\n/g, "\n").split("\n").map(l => l.trim()).filter(Boolean);
  if (lines.length < 4) return null;
  const nAtoms = parseInt(lines[0], 10);
  if (!isFinite(nAtoms) || nAtoms < 2) return null;
  const comment = lines[1] || "";
  let vecs = null;
  const latM = comment.match(/Lattice="([^"]+)"/i);
  if (latM) {
    const n = latM[1].trim().split(/\s+/).map(Number).filter(isFinite);
    if (n.length >= 9) vecs = [[n[0], n[1], n[2]], [n[3], n[4], n[5]], [n[6], n[7], n[8]]];
  }
  const cartAtoms = [];
  for (let i = 2; i < Math.min(lines.length, 2 + nAtoms); i++) {
    const p = lines[i].split(/\s+/);
    if (p.length >= 4 && isFinite(Number(p[1]))) {
      cartAtoms.push({ element: _pdCleanElement(p[0]), cx: parseFloat(p[1]), cy: parseFloat(p[2]), cz: parseFloat(p[3]) });
    }
  }
  if (cartAtoms.length < 2) return null;
  if (!vecs) {
    // Non-periodic XYZ fallback: wrap inside generous orthogonal box
    const xs = cartAtoms.map(a => a.cx), ys = cartAtoms.map(a => a.cy), zs = cartAtoms.map(a => a.cz);
    const pad = 12.0;
    vecs = [
      [Math.max(10, Math.max(...xs) - Math.min(...xs) + pad), 0, 0],
      [0, Math.max(10, Math.max(...ys) - Math.min(...ys) + pad), 0],
      [0, 0, Math.max(12, Math.max(...zs) - Math.min(...zs) + pad)]
    ];
  }
  const atoms = cartAtoms.map((a, i) => {
    const f = _pdCartToFrac(a.cx, a.cy, a.cz, vecs);
    return { element: a.element, label: `${a.element}${i + 1}`, x: f[0], y: f[1], z: f[2] };
  });
  return _pdNormalizeCrystal({ vectors: vecs, atoms }, "XYZ", filename);
}

function parsePostDataStructureFile(text, filename) {
  const base = String(filename || "").replace(/^.*[\\/]/, "").trim();
  const low = base.toLowerCase();
  if (low.endsWith(".cif")) {
    if (typeof parseCifFullCrystal !== "function") return null;
    const c = parseCifFullCrystal(text, base);
    return _pdNormalizeCrystal(c, "CIF", base);
  }
  if (low.endsWith(".cell")) {
    const ef = _pdExtractCastepCellEfield(text);
    const parsed = (typeof parseCastepCellText === "function") ? parseCastepCellText(text, base) : null;
    return _pdNormalizeCrystal(parsed, "CELL", base, { efieldVal: ef });
  }
  if (low.endsWith(".xsd")) {
    const parsed = (typeof parseMaterialsStudioXsd === "function") ? parseMaterialsStudioXsd(text, base) : null;
    if (!parsed || !parsed.atoms?.length) return null;
    const fullAtoms = _pdExpandXsdSymmetry(text, parsed.atoms);
    return _pdNormalizeCrystal({ ...parsed, atoms: fullAtoms, formula: _pdComputeFormula(fullAtoms) }, "XSD", base);
  }
  if (low.endsWith(".castep")) {
    return _pdParseCastepOutputCrystal(text, base);
  }
  if (low.endsWith(".msi")) {
    return _pdParseMsiCrystal(text, base);
  }
  if (low.endsWith(".car")) {
    return _pdParseCarCrystal(text, base);
  }
  if (low.endsWith(".vasp") || POST_DATA_VASP_NAME_RE.test(base)) {
    return _pdParsePoscarCrystal(text, base);
  }
  if (low.endsWith(".xyz") || low.endsWith(".extxyz")) {
    return _pdParseXyzCrystal(text, base);
  }
  return null;
}
window.parsePostDataStructureFile = parsePostDataStructureFile;

// ---------------- PBC Slab Unwrapping & Atomic Layer Clustering ----------------

function unwrapAndClusterCrystalLayers(crystal, axis = "c", layerTolA = 0.15, reverseOrder = false) {
  if (!crystal || !Array.isArray(crystal.atoms) || !crystal.atoms.length) return null;
  const vecs = crystal.vectors;
  const axIdx = axis === "a" ? 0 : (axis === "b" ? 1 : 2);
  const otherA = (axIdx + 1) % 3;
  const otherB = (axIdx + 2) % 3;

  // True perpendicular plane normal unit vector n_hat (handles non-orthogonal cells!)
  let nVec = _pdCross(vecs[otherA], vecs[otherB]);
  let nLen = _pdNorm(nVec);
  if (nLen < 1e-9) { nVec = [0, 0, 1]; nLen = 1; }
  if (_pdDot(nVec, vecs[axIdx]) < 0) nVec = [-nVec[0], -nVec[1], -nVec[2]];
  const nHat = [nVec[0] / nLen, nVec[1] / nLen, nVec[2] / nLen];
  const cellHeightA = Math.abs(_pdDot(vecs[axIdx], nHat)); // perpendicular repeat spacing along axis

  // 1) Find largest fractional gap along stacking axis (the vacuum gap) to unwrap PBC contiguously
  const fracCoords = crystal.atoms.map((a, idx) => {
    const f = axIdx === 0 ? a.x : (axIdx === 1 ? a.y : a.z);
    return { idx, f: _pdMod1(f) };
  }).sort((p, q) => p.f - q.f);

  let maxGap = -1, cutAfter = 0;
  for (let i = 0; i < fracCoords.length; i++) {
    const fCurr = fracCoords[i].f;
    const fNext = (i + 1 < fracCoords.length) ? fracCoords[i + 1].f : (fracCoords[0].f + 1.0);
    const gap = fNext - fCurr;
    if (gap > maxGap) {
      maxGap = gap;
      cutAfter = fCurr + 0.5 * gap; // Midpoint of largest vacuum gap
    }
  }
  const cutFrac = _pdMod1(cutAfter);

  // 2) Compute unwrapped fractional & Cartesian height h_A for every atom
  const unwrapped = crystal.atoms.map((a, idx) => {
    const u0 = _pdMod1(a.x), v0 = _pdMod1(a.y), w0 = _pdMod1(a.z);
    let fAxis = axIdx === 0 ? u0 : (axIdx === 1 ? v0 : w0);
    // Shift so cutFrac becomes the bottom (0) and the slab sits cleanly in (0, 1) without splitting
    let fShift = fAxis - cutFrac;
    if (fShift < 0) fShift += 1.0;
    const du = axIdx === 0 ? (fShift - u0) : 0;
    const dv = axIdx === 1 ? (fShift - v0) : 0;
    const dw = axIdx === 2 ? (fShift - w0) : 0;
    const cart = _pdFracToCart(u0 + du, v0 + dv, w0 + dw, vecs);
    const hA = _pdDot(cart, nHat);
    return {
      idx,
      element: a.element || "X",
      label: a.label || `${a.element || "X"}${idx + 1}`,
      u: u0, v: v0, w: w0,
      fUnwrapped: fShift,
      cart,
      hA
    };
  });

  // Sort along stacking axis: Default Top -> Bottom (descending hA, matches d1 at top!), or Bottom -> Top if reversed
  unwrapped.sort((a, b) => reverseOrder ? (a.hA - b.hA) : (b.hA - a.hA));

  // 3) Cluster consecutive atoms within layerTolA into atomic layers
  const tol = Math.max(0.01, Math.min(2.0, Number(layerTolA) || 0.15));
  const layers = [];
  unwrapped.forEach(at => {
    const prev = layers[layers.length - 1];
    if (prev && Math.abs(at.hA - prev.meanH) <= tol) {
      prev.atoms.push(at);
      prev.sumH += at.hA;
      prev.meanH = prev.sumH / prev.atoms.length;
      prev.minH = Math.min(prev.minH, at.hA);
      prev.maxH = Math.max(prev.maxH, at.hA);
    } else {
      layers.push({
        atoms: [at],
        sumH: at.hA,
        meanH: at.hA,
        minH: at.hA,
        maxH: at.hA
      });
    }
  });

  // Assign element composition label to each layer
  layers.forEach((L, li) => {
    const counts = {};
    L.atoms.forEach(at => { counts[at.element] = (counts[at.element] || 0) + 1; });
    const els = Object.keys(counts);
    L.layerIndex = li + 1;
    L.elements = els;
    L.elLabel = els.length === 1 ? els[0] : els.join("/");
    L.bucklingA = L.maxH - L.minH;
    L.atomLabels = L.atoms.map(a => a.label);
  });

  // 4) Interlayer spacings d_1, d_2, ..., d_{N-1} & total slab thickness
  const spacings = [];
  for (let i = 0; i < layers.length - 1; i++) {
    spacings.push({
      id: `d${i + 1}`,
      idx: i,
      fromLayer: layers[i],
      toLayer: layers[i + 1],
      pairName: `${layers[i].elLabel}–${layers[i + 1].elLabel}`,
      distA: Math.abs(layers[i].meanH - layers[i + 1].meanH)
    });
  }
  const totalThicknessA = layers.length >= 2 ? Math.abs(layers[0].meanH - layers[layers.length - 1].meanH) : 0;

  return {
    axis, axIdx, nHat, cellHeightA, maxGapA: maxGap * cellHeightA,
    unwrapped, layers, spacings, totalThicknessA
  };
}

// Auto-detect distinct nearest-neighbor bond pairs in reference crystal (for Bond Distance mode)
function detectReferenceBondPairs(crystal) {
  if (!crystal || !crystal.atoms?.length) return [];
  const atoms = crystal.atoms;
  const vecs = crystal.vectors;
  const pairs = [];
  for (let i = 0; i < atoms.length; i++) {
    for (let j = i + 1; j < atoms.length; j++) {
      const rA = POST_DATA_COV_RAD[atoms[i].element] || 1.25;
      const rB = POST_DATA_COV_RAD[atoms[j].element] || 1.25;
      const cut = (rA + rB) * 1.24;
      const d = _pdMinImageDist(atoms[i], atoms[j], vecs);
      if (d > 0.45 && d <= cut) {
        pairs.push({
          aIdx: i, bIdx: j,
          label: `${atoms[i].label || atoms[i].element + (i + 1)}–${atoms[j].label || atoms[j].element + (j + 1)}`,
          elPair: `${atoms[i].element}–${atoms[j].element}`,
          refDistA: d
        });
      }
    }
  }
  pairs.sort((x, y) => x.refDistA - y.refDistA);
  return pairs.slice(0, 12);
}

// ---------------- Batch Analyzer & Linear Slope Regression ----------------

function readPostDataOptions() {
  const str = (id, def) => document.getElementById(id)?.value || def;
  const num = (id, def) => {
    const v = parseFloat(document.getElementById(id)?.value);
    return isFinite(v) ? v : def;
  };
  const chk = (id, def) => {
    const el = document.getElementById(id);
    return el ? !!el.checked : def;
  };
  return {
    measureMode: str("pd-measure-mode", "interlayer"), // "interlayer" | "bonds"
    metricMode: str("pd-metric-mode", "delta"),        // "delta" | "abs" | "pct"
    fitMode: str("pd-fit-mode", "connect"),            // "connect" | "spline" | "poly1" | "poly2" | "poly3" | "poly4" | "smooth" | "scatter"
    axis: str("pd-stack-axis", "c"),                   // "c" | "b" | "a"
    order: str("pd-layer-order", "top_down"),          // "top_down" | "bottom_up"
    layerTolA: Math.max(0.01, Math.min(2.0, num("pd-layer-tol", 0.15))),
    xScale: num("pd-x-scale", 1.0) || 1.0,
    refItemId: str("pd-ref-select", "auto"),
    viewAxis: str("pd-schematic-view", "a"),           // "a" | "b" | "110"
    xAxisLabel: str("pd-xlabel-input", "Electric Field E (V/Å)"),
    showPairLegend: chk("pd-show-pair-legend", false),
    legendOutside: chk("pd-legend-outside", true),
    showZeroLines: chk("pd-show-zero-lines", true),
    showD0OnSchematic: chk("pd-show-d0-schematic", false)
  };
}

function _pdLinearFit(xs, ys) {
  const n = xs.length;
  if (n < 2) return { slope: 0, intercept: ys[0] || 0, r2: 1 };
  let mx = 0, my = 0;
  for (let i = 0; i < n; i++) { mx += xs[i]; my += ys[i]; }
  mx /= n; my /= n;
  let num = 0, denX = 0, denY = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - mx, dy = ys[i] - my;
    num += dx * dy; denX += dx * dx; denY += dy * dy;
  }
  const slope = denX > 1e-18 ? num / denX : 0;
  const intercept = my - slope * mx;
  const r2 = (denX > 1e-18 && denY > 1e-18) ? Math.min(1, (num * num) / (denX * denY)) : 1;
  return { slope, intercept, r2 };
}

// ---------------- Curve Fitting & Smooth Interpolation Engine (v164) ----------------
// Supports: Monotone Cubic Spline (PCHIP), Polynomial OLS (Deg 1..4), Gaussian Kernel Smooth

function _pdSolveLinearSystem(A, b) {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);
  for (let col = 0; col < n; col++) {
    let piv = col;
    for (let r = col + 1; r < n; r++) {
      if (Math.abs(M[r][col]) > Math.abs(M[piv][col])) piv = r;
    }
    if (Math.abs(M[piv][col]) < 1e-14) return null;
    if (piv !== col) { const tmp = M[col]; M[col] = M[piv]; M[piv] = tmp; }
    const diag = M[col][col];
    for (let c = col; c <= n; c++) M[col][c] /= diag;
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const f = M[r][col];
      for (let c = col; c <= n; c++) M[r][c] -= f * M[col][c];
    }
  }
  return M.map(row => row[n]);
}

function _pdPolyFit(xs, ys, deg) {
  const n = xs.length;
  const d = Math.max(1, Math.min(deg, n - 1));
  if (n < 2) return { degree: 0, coeffs: [ys[0] || 0], r2: 1, evalAt: () => ys[0] || 0, eqText: "const" };

  // Center & normalize X -> u = (x - mx) / sx for numerical stability!
  let mx = 0;
  for (let i = 0; i < n; i++) mx += xs[i];
  mx /= n;
  let sx = 0;
  for (let i = 0; i < n; i++) sx += (xs[i] - mx) * (xs[i] - mx);
  sx = Math.sqrt(sx / n) || 1.0;

  const us = xs.map(x => (x - mx) / sx);
  const m = d + 1;
  const A = Array.from({ length: m }, () => new Array(m).fill(0));
  const b = new Array(m).fill(0);
  for (let i = 0; i < n; i++) {
    const p = [1];
    for (let k = 1; k <= 2 * d; k++) p.push(p[k - 1] * us[i]);
    for (let r = 0; r < m; r++) {
      b[r] += p[r] * ys[i];
      for (let c = 0; c < m; c++) A[r][c] += p[r + c];
    }
  }
  // Tiny ridge regularization only if near-singular
  for (let r = 0; r < m; r++) A[r][r] += 1e-12;
  const uCoeffs = _pdSolveLinearSystem(A, b);
  if (!uCoeffs) {
    const lf = _pdLinearFit(xs, ys);
    return {
      degree: 1,
      coeffs: [lf.intercept, lf.slope],
      r2: lf.r2,
      evalAt: x => lf.intercept + lf.slope * x,
      eqText: _pdFormatPolyEquation([lf.intercept, lf.slope])
    };
  }

  // Convert u-basis polynomial sum_k uCoeffs[k] * ((x - mx)/sx)^k back to exact x-basis coeffs[0..d]
  const xCoeffs = new Array(m).fill(0);
  const binom = (nn, kk) => {
    let res = 1;
    for (let j = 1; j <= kk; j++) res = res * (nn - j + 1) / j;
    return res;
  };
  for (let k = 0; k <= d; k++) {
    const ck = uCoeffs[k] / Math.pow(sx, k);
    for (let j = 0; j <= k; j++) {
      xCoeffs[j] += ck * binom(k, j) * Math.pow(-mx, k - j);
    }
  }

  const evalAt = (x) => {
    let val = 0;
    for (let k = d; k >= 0; k--) val = val * x + xCoeffs[k];
    return val;
  };

  let my = 0;
  for (let i = 0; i < n; i++) my += ys[i];
  my /= n;
  let ssRes = 0, ssTot = 0;
  for (let i = 0; i < n; i++) {
    const e = ys[i] - evalAt(xs[i]);
    ssRes += e * e;
    ssTot += (ys[i] - my) * (ys[i] - my);
  }
  const r2 = ssTot > 1e-18 ? Math.max(0, Math.min(1, 1 - ssRes / ssTot)) : 1;
  return { degree: d, coeffs: xCoeffs, r2, evalAt, eqText: _pdFormatPolyEquation(xCoeffs) };
}

function _pdFormatPolyEquation(coeffs) {
  if (!coeffs || !coeffs.length) return "—";
  const sup = ["", "", "²", "³", "⁴"];
  const fmtNum = (v) => {
    const av = Math.abs(v);
    if (av >= 10) return av.toFixed(2);
    if (av >= 0.1) return av.toFixed(3);
    if (av >= 0.001) return av.toFixed(4);
    return av.toExponential(2);
  };
  const terms = [];
  for (let k = coeffs.length - 1; k >= 0; k--) {
    const c = coeffs[k];
    if (!isFinite(c) || (Math.abs(c) < 1e-9 && coeffs.length > 1 && k > 0)) continue;
    const sign = c < 0 ? "−" : (terms.length ? "+" : "");
    const xPart = k === 0 ? "" : (k === 1 ? "x" : `x${sup[k] || "^" + k}`);
    terms.push(`${terms.length ? " " : ""}${sign}${terms.length ? " " : ""}${fmtNum(c)}${xPart}`);
  }
  return terms.length ? `y = ${terms.join("")}` : "y = 0";
}

function _pdBuildPchipCurve(xs, ys, nSamples = 220) {
  // Fritsch-Carlson Monotone Piecewise Cubic Hermite Interpolation (zero overshoot!)
  const n = xs.length;
  if (n < 2) return xs.map((x, i) => [x, ys[i]]);
  if (n === 2) return [[xs[0], ys[0]], [xs[1], ys[1]]];

  // Collapse any duplicate X points by averaging Y so spline denominators are strictly positive
  const ux = [], uy = [];
  for (let i = 0; i < n; i++) {
    if (ux.length && Math.abs(xs[i] - ux[ux.length - 1]) < 1e-9) {
      uy[uy.length - 1] = 0.5 * (uy[uy.length - 1] + ys[i]);
    } else {
      ux.push(xs[i]); uy.push(ys[i]);
    }
  }
  const m = ux.length;
  if (m < 2) return ux.map((x, i) => [x, uy[i]]);
  if (m === 2) return [[ux[0], uy[0]], [ux[1], uy[1]]];

  const h = [], delta = [];
  for (let i = 0; i < m - 1; i++) {
    h.push(ux[i + 1] - ux[i]);
    delta.push((uy[i + 1] - uy[i]) / h[i]);
  }
  const d = new Array(m).fill(0);
  // Interior slopes (weighted harmonic mean when slopes share sign)
  for (let i = 1; i < m - 1; i++) {
    if (delta[i - 1] * delta[i] > 0) {
      const w1 = 2 * h[i] + h[i - 1];
      const w2 = h[i] + 2 * h[i - 1];
      d[i] = (w1 + w2) / (w1 / delta[i - 1] + w2 / delta[i]);
    } else {
      d[i] = 0;
    }
  }
  // Endpoint slopes (non-centered 3-point shape-preserving)
  const endSlope = (h0, h1, del0, del1) => {
    let s = ((2 * h0 + h1) * del0 - h0 * del1) / (h0 + h1);
    if (s * del0 <= 0) return 0;
    if (del0 * del1 <= 0 && Math.abs(s) > Math.abs(3 * del0)) return 3 * del0;
    return s;
  };
  d[0] = endSlope(h[0], h[1], delta[0], delta[1]);
  d[m - 1] = endSlope(h[m - 2], h[m - 3], delta[m - 2], delta[m - 3]);

  const pts = [];
  const x0 = ux[0], x1 = ux[m - 1];
  const steps = Math.max(80, nSamples);
  let seg = 0;
  for (let s = 0; s <= steps; s++) {
    const x = x0 + (x1 - x0) * (s / steps);
    while (seg < m - 2 && x > ux[seg + 1]) seg++;
    const hi = h[seg];
    const t = Math.max(0, Math.min(1, (x - ux[seg]) / hi));
    const t2 = t * t, t3 = t2 * t;
    const h00 = 2 * t3 - 3 * t2 + 1;
    const h10 = t3 - 2 * t2 + t;
    const h01 = -2 * t3 + 3 * t2;
    const h11 = t3 - t2;
    const y = h00 * uy[seg] + h10 * hi * d[seg] + h01 * uy[seg + 1] + h11 * hi * d[seg + 1];
    pts.push([x, y]);
  }
  return pts;
}

function _pdBuildKernelSmoothCurve(xs, ys, nSamples = 200) {
  const n = xs.length;
  if (n < 2) return xs.map((x, i) => [x, ys[i]]);
  const x0 = xs[0], x1 = xs[n - 1];
  const span = Math.max(1e-9, x1 - x0);
  // Adaptive Gaussian local-linear (LOESS-like) smooth with bandwidth 0.16 * span
  const bw = Math.max(span * 0.16, span / Math.max(2, n - 1) * 1.35);
  const evalAt = (xq) => {
    let sw = 0, swx = 0, swy = 0, swxx = 0, swxy = 0;
    for (let i = 0; i < n; i++) {
      const dx = xs[i] - xq;
      const u = dx / bw;
      const w = Math.exp(-0.5 * u * u);
      sw += w; swx += w * dx; swy += w * ys[i];
      swxx += w * dx * dx; swxy += w * dx * ys[i];
    }
    const det = sw * swxx - swx * swx;
    if (Math.abs(det) > 1e-14) return (swxx * swy - swx * swxy) / det;
    return sw > 1e-14 ? swy / sw : 0;
  };
  let my = 0;
  for (let i = 0; i < n; i++) my += ys[i];
  my /= n;
  let ssRes = 0, ssTot = 0;
  for (let i = 0; i < n; i++) {
    const e = ys[i] - evalAt(xs[i]);
    ssRes += e * e; ssTot += (ys[i] - my) * (ys[i] - my);
  }
  const r2 = ssTot > 1e-18 ? Math.max(0, Math.min(1, 1 - ssRes / ssTot)) : 1;
  const pts = [];
  for (let s = 0; s <= nSamples; s++) {
    const x = x0 + span * (s / nSamples);
    pts.push([x, evalAt(x)]);
  }
  return { pts, r2, evalAt };
}

function _pdComputeSeriesCurveFit(xs, ys, fitMode) {
  if (!xs.length) return { mode: fitMode, pts: [], r2: NaN, eqText: "—", label: "—" };
  if (fitMode === "scatter") {
    return { mode: "scatter", pts: [], r2: NaN, eqText: "Scatter only", label: "Scatter" };
  }
  if (fitMode === "connect" || xs.length < 2) {
    return { mode: "connect", pts: xs.map((x, i) => [x, ys[i]]), r2: NaN, eqText: "Point-to-point", label: "Connect" };
  }
  if (fitMode === "spline") {
    return { mode: "spline", pts: _pdBuildPchipCurve(xs, ys, 220), r2: 1.0, eqText: "Monotone Cubic Spline (PCHIP)", label: "Spline" };
  }
  if (fitMode === "smooth") {
    const sm = _pdBuildKernelSmoothCurve(xs, ys, 200);
    return { mode: "smooth", pts: sm.pts, r2: sm.r2, eqText: `Local Linear Smooth (R² = ${sm.r2.toFixed(4)})`, label: "Smooth" };
  }
  const degMap = { poly1: 1, poly2: 2, poly3: 3, poly4: 4 };
  const deg = degMap[fitMode] || 1;
  const pf = _pdPolyFit(xs, ys, deg);
  const x0 = xs[0], x1 = xs[xs.length - 1];
  const pts = [];
  const N = 220;
  for (let s = 0; s <= N; s++) {
    const x = x0 + (x1 - x0) * (s / N);
    pts.push([x, pf.evalAt(x)]);
  }
  return {
    mode: fitMode,
    degree: pf.degree,
    coeffs: pf.coeffs,
    pts,
    r2: pf.r2,
    eqText: pf.eqText,
    label: `Poly ${pf.degree}`
  };
}

function computePostDataAnalysis() {
  const opts = readPostDataOptions();
  // Preserve exact table / user-dragged order in POST_DATA_STATE.items!
  const activeItems = (POST_DATA_STATE.items || [])
    .filter(it => it.enabled && it.crystal)
    .map(it => ({ ...it, xPlot: it.xVal * opts.xScale }));

  if (!activeItems.length) return null;

  // Choose Reference Structure (explicit user choice OR structure closest to X = 0)
  let refItem = activeItems.find(it => it.id === opts.refItemId) || null;
  if (!refItem) {
    refItem = activeItems.reduce((best, cur) =>
      Math.abs(cur.xPlot) < Math.abs(best.xPlot) ? cur : best, activeItems[0]);
  }

  const reverseOrder = opts.order === "bottom_up";
  const refLayers = unwrapAndClusterCrystalLayers(refItem.crystal, opts.axis, opts.layerTolA, reverseOrder);
  if (!refLayers) return null;

  // Define tracked series descriptors using the active harmonious scientific palette!
  const activePal = getPostDataColorPalette();
  let seriesDefs = [];
  if (opts.measureMode === "interlayer") {
    seriesDefs = refLayers.spacings.map((sp, idx) => ({
      id: sp.id,
      shortLabel: `d${idx + 1}`,
      sciLabel: `d_{${idx + 1}}`,
      pairName: sp.pairName,
      fullLabel: `d${idx + 1} (${sp.pairName})`,
      color: activePal[idx % activePal.length],
      refVal: sp.distA,
      kind: "interlayer",
      isCustom: false,
      idxA: idx,
      idxB: idx + 1,
      fromLayer: sp.fromLayer.layerIndex,
      toLayer: sp.toLayer.layerIndex
    }));

    // Append user-selected Custom Any-Two-Layer Distances (e.g. Se–S across L1–L3, or N–P across L1–L7)!
    const nLay = refLayers.layers.length;
    const seenCustom = new Set();
    (POST_DATA_STATE.customLayerPairs || []).forEach(cp => {
      const a = Math.min(cp.idxA, cp.idxB);
      const b = Math.max(cp.idxA, cp.idxB);
      if (a < 0 || b >= nLay || a >= b) return;
      const key = `${a}_${b}`;
      if (seenCustom.has(key)) return;
      seenCustom.add(key);
      const layA = refLayers.layers[a];
      const layB = refLayers.layers[b];
      const pairName = `${layA.elLabel}–${layB.elLabel}`;
      const cIdx = seriesDefs.length;
      seriesDefs.push({
        id: `L${a + 1}_${b + 1}`,
        shortLabel: `d${a + 1}-${b + 1}`,
        sciLabel: `d_{${a + 1}-${b + 1}}`,
        pairName,
        fullLabel: `d${a + 1}-${b + 1} (${pairName})`,
        color: activePal[cIdx % activePal.length],
        refVal: Math.abs(layA.meanH - layB.meanH),
        kind: "custom_layer",
        isCustom: true,
        idxA: a,
        idxB: b,
        fromLayer: layA.layerIndex,
        toLayer: layB.layerIndex
      });
    });
  } else {
    const autoPairs = detectReferenceBondPairs(refItem.crystal);
    const merged = [...autoPairs];
    (POST_DATA_STATE.customPairs || []).forEach(cp => {
      if (!merged.some(p => (p.aIdx === cp.aIdx && p.bIdx === cp.bIdx) || (p.aIdx === cp.bIdx && p.bIdx === cp.aIdx))) {
        const aA = refItem.crystal.atoms[cp.aIdx], aB = refItem.crystal.atoms[cp.bIdx];
        if (aA && aB) {
          merged.push({
            aIdx: cp.aIdx, bIdx: cp.bIdx,
            label: cp.label || `${aA.label}–${aB.label}`,
            elPair: `${aA.element}–${aB.element}`,
            refDistA: _pdMinImageDist(aA, aB, refItem.crystal.vectors)
          });
        }
      }
    });
    seriesDefs = merged.map((p, idx) => ({
      id: `b${idx + 1}`,
      shortLabel: `r${idx + 1}`,
      sciLabel: `r_{${idx + 1}}`,
      pairName: p.label,
      fullLabel: `r${idx + 1} (${p.label})`,
      color: activePal[idx % activePal.length],
      refVal: p.refDistA,
      kind: "bond",
      isCustom: idx >= autoPairs.length,
      aIdx: p.aIdx,
      bIdx: p.bIdx
    }));
  }

  // Evaluate EVERY structure cleanly!
  const refElSeq = refLayers.layers.map(l => l.elLabel).join("-");
  const rows = activeItems.map(it => {
    const lay = unwrapAndClusterCrystalLayers(it.crystal, opts.axis, opts.layerTolA, reverseOrder);
    // Check if an individual structure is inverted along stacking axis compared to reference (mirror element order)
    let useLay = lay;
    if (lay && lay.layers.length === refLayers.layers.length) {
      const elSeq = lay.layers.map(l => l.elLabel).join("-");
      const revSeq = [...lay.layers].reverse().map(l => l.elLabel).join("-");
      if (elSeq !== refElSeq && revSeq === refElSeq) {
        useLay = unwrapAndClusterCrystalLayers(it.crystal, opts.axis, opts.layerTolA, !reverseOrder);
      }
    }

    const absVals = {};
    const deltaVals = {};
    const pctVals = {};
    seriesDefs.forEach((sd, idx) => {
      let v = NaN;
      if (sd.kind === "interlayer") {
        if (useLay && useLay.spacings[idx]) v = useLay.spacings[idx].distA;
      } else if (sd.kind === "custom_layer") {
        if (useLay && useLay.layers[sd.idxA] && useLay.layers[sd.idxB]) {
          v = Math.abs(useLay.layers[sd.idxA].meanH - useLay.layers[sd.idxB].meanH);
        }
      } else {
        const aA = it.crystal.atoms[sd.aIdx], aB = it.crystal.atoms[sd.bIdx];
        if (aA && aB) v = _pdMinImageDist(aA, aB, it.crystal.vectors);
      }
      absVals[sd.id] = v;
      deltaVals[sd.id] = isFinite(v) && isFinite(sd.refVal) ? (v - sd.refVal) : NaN;
      pctVals[sd.id] = isFinite(v) && Math.abs(sd.refVal) > 1e-9 ? ((v - sd.refVal) / sd.refVal) * 100.0 : NaN;
    });

    const dTot = useLay ? useLay.totalThicknessA : NaN;
    return {
      id: it.id,
      filename: it.filename,
      xVal: it.xVal,
      xPlot: it.xPlot,
      isRef: it.id === refItem.id,
      formula: it.crystal.formula,
      a: it.crystal.a,
      b: it.crystal.b,
      c: it.crystal.c,
      nLayers: useLay ? useLay.layers.length : 0,
      totalThicknessA: dTot,
      deltaThicknessA: isFinite(dTot) ? (dTot - refLayers.totalThicknessA) : NaN,
      layersObj: useLay,
      crystal: it.crystal,
      absVals, deltaVals, pctVals
    };
  });

  // Compute statistical summary, linear response slope dd_i/dX, AND active curve fit for each series!
  const seriesStats = seriesDefs.map(sd => {
    const valid = rows.filter(r => isFinite(r.absVals[sd.id]));
    const xs = valid.map(r => r.xPlot);
    const ysAbs = valid.map(r => r.absVals[sd.id]);
    const ysDel = valid.map(r => r.deltaVals[sd.id]);
    const ysPlot = valid.map(r =>
      opts.metricMode === "abs" ? r.absVals[sd.id] : (opts.metricMode === "pct" ? r.pctVals[sd.id] : r.deltaVals[sd.id])
    );
    const linFit = _pdLinearFit(xs, ysDel);
    // For mathematical curve fits (spline/poly/LOESS), sort a local copy by X so regression is monotonic;
    // for point-to-point "connect", keep the user's exact table / dragged order!
    let fitXs = xs, fitYs = ysPlot;
    if (opts.fitMode && opts.fitMode !== "connect" && opts.fitMode !== "scatter") {
      const pairs = xs.map((x, i) => [x, ysPlot[i]]).sort((a, b) => a[0] - b[0]);
      fitXs = pairs.map(p => p[0]);
      fitYs = pairs.map(p => p[1]);
    }
    const curveFit = _pdComputeSeriesCurveFit(fitXs, fitYs, opts.fitMode);
    const minDel = ysDel.length ? Math.min(...ysDel) : 0;
    const maxDel = ysDel.length ? Math.max(...ysDel) : 0;
    const maxAbsDel = ysDel.length ? Math.max(...ysDel.map(Math.abs)) : 0;
    return {
      ...sd,
      nValid: valid.length,
      minAbs: ysAbs.length ? Math.min(...ysAbs) : NaN,
      maxAbs: ysAbs.length ? Math.max(...ysAbs) : NaN,
      minDel, maxDel, maxAbsDel,
      slope: linFit.slope,
      r2: linFit.r2,
      curveFit
    };
  });

  return {
    opts,
    refItem,
    refLayers,
    seriesDefs,
    seriesStats,
    rows,
    xMin: Math.min(...rows.map(r => r.xPlot)),
    xMax: Math.max(...rows.map(r => r.xPlot))
  };
}
window.computePostDataAnalysis = computePostDataAnalysis;

// ---------------- Publication-Grade Dual Canvas Renderer ----------------
// Left: OriginPro/Nature-quality Δd_i(E) plot with glossy 3D markers & bordered legend
// Right: Live Side-View Atomic Layer Schematic with CPK spheres, bonds, dashed planes & d1..dN labels!

function _pdDrawGlossySphere(ctx, x, y, r, fillHex, strokeHex) {
  ctx.save();
  const grad = ctx.createRadialGradient(x - r * 0.32, y - r * 0.34, r * 0.08, x, y, r);
  grad.addColorStop(0, "#ffffff");
  grad.addColorStop(0.28, fillHex);
  grad.addColorStop(1, strokeHex || fillHex);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = strokeHex || "rgba(0,0,0,0.35)";
  ctx.lineWidth = Math.max(0.7, r * 0.10);
  ctx.stroke();
  ctx.restore();
}

function _pdDarkenHex(hex, factor = 0.55) {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex || "#333333");
  if (!m) return "#111111";
  const r = Math.round(parseInt(m[1], 16) * factor);
  const g = Math.round(parseInt(m[2], 16) * factor);
  const b = Math.round(parseInt(m[3], 16) * factor);
  return `rgb(${r},${g},${b})`;
}

// Helper: Interval-pack active custom layer pairs into minimum non-overlapping horizontal lanes
function _pdPackCustomLayerLanes(customSeries) {
  const active = (customSeries || []).filter(s => !POST_DATA_STATE.hiddenSeries.has(s.id));
  // Shorter spans first (inner lanes closest to crystal), longer spans outer -> clean architectural nesting!
  const sorted = [...active].sort((a, b) => ((a.idxB - a.idxA) - (b.idxB - b.idxA)) || (a.idxA - b.idxA));
  const laneEnds = []; // each lane holds array of [idxA, idxB] intervals already placed
  const placed = [];
  sorted.forEach(sd => {
    let assigned = -1;
    for (let li = 0; li < laneEnds.length; li++) {
      const overlaps = laneEnds[li].some(([a, b]) => !(sd.idxB <= a - 0.5 || sd.idxA >= b + 0.5));
      if (!overlaps) {
        assigned = li;
        laneEnds[li].push([sd.idxA, sd.idxB]);
        break;
      }
    }
    if (assigned === -1) {
      assigned = laneEnds.length;
      laneEnds.push([[sd.idxA, sd.idxB]]);
    }
    placed.push({ sd, lane: assigned });
  });
  return { placed, nLanes: laneEnds.length };
}

function _pdComputeAnimatedFrameState(res, floatFrameOverride = null) {
  if (!res || !res.rows || !res.rows.length || !res.refLayers || !res.refLayers.layers.length) return null;
  let fIdx = (floatFrameOverride !== null && floatFrameOverride !== undefined)
    ? Number(floatFrameOverride)
    : (POST_DATA_STATE.animFloatIdx !== null && POST_DATA_STATE.animFloatIdx !== undefined
        ? Number(POST_DATA_STATE.animFloatIdx)
        : Number(POST_DATA_STATE.activeFrameIdx));
  if (!Number.isFinite(fIdx) || fIdx < 0) return null;
  const maxI = res.rows.length - 1;
  fIdx = Math.max(0, Math.min(maxI, fIdx));
  const i0 = Math.floor(fIdx);
  const i1 = Math.min(maxI, i0 + 1);
  const t = fIdx - i0;
  const r0 = res.rows[i0], r1 = res.rows[i1];
  const refLay = res.refLayers;
  const nL = refLay.layers.length;

  const midOf = (layObj) => {
    if (!layObj || !layObj.layers || !layObj.layers.length) return 0;
    const hs = layObj.layers.map(l => l.meanH);
    return 0.5 * (Math.min(...hs) + Math.max(...hs));
  };
  const refMid = midOf(refLay);
  const lay0 = r0.layersObj && r0.layersObj.layers && r0.layersObj.layers.length === nL ? r0.layersObj : refLay;
  const lay1 = r1.layersObj && r1.layersObj.layers && r1.layersObj.layers.length === nL ? r1.layersObj : lay0;
  const mid0 = midOf(lay0), mid1 = midOf(lay1);

  const rawAmp = Math.max(1, Number(POST_DATA_STATE.motionScale) || 1);
  // Compute max raw layer shift across all frames so clamping preserves true relative proportions
  const refThick = Math.max(1.5, refLay.totalThicknessA || 2.0);
  const layerMeanH = [];
  const layerDeltaH = [];
  for (let k = 0; k < nL; k++) {
    const hRefC = refLay.layers[k].meanH - refMid;
    const h0C = lay0.layers[k].meanH - mid0;
    const h1C = lay1.layers[k].meanH - mid1;
    const hCurC = h0C + (h1C - h0C) * t;
    const dH = hCurC - hRefC;
    layerDeltaH.push(dH);
    const shiftDraw = Math.max(-refThick * 0.42, Math.min(refThick * 0.42, dH * rawAmp));
    layerMeanH.push(refLay.layers[k].meanH + shiftDraw);
  }

  const metric = res.opts.metricMode || "delta";
  const plotVals = {};
  const absVals = {};
  const deltaVals = {};
  (res.seriesStats || []).forEach(sd => {
    const a0 = r0.absVals[sd.id], a1 = r1.absVals[sd.id];
    const d0 = r0.deltaVals[sd.id], d1 = r1.deltaVals[sd.id];
    const p0 = metric === "abs" ? a0 : (metric === "pct" ? r0.pctVals[sd.id] : d0);
    const p1 = metric === "abs" ? a1 : (metric === "pct" ? r1.pctVals[sd.id] : d1);
    absVals[sd.id] = (isFinite(a0) && isFinite(a1)) ? (a0 + (a1 - a0) * t) : a0;
    deltaVals[sd.id] = (isFinite(d0) && isFinite(d1)) ? (d0 + (d1 - d0) * t) : d0;
    plotVals[sd.id] = (isFinite(p0) && isFinite(p1)) ? (p0 + (p1 - p0) * t) : p0;
  });

  const xPlot = r0.xPlot + (r1.xPlot - r0.xPlot) * t;
  const dTot = (isFinite(r0.totalThicknessA) && isFinite(r1.totalThicknessA))
    ? (r0.totalThicknessA + (r1.totalThicknessA - r0.totalThicknessA) * t)
    : refLay.totalThicknessA;
  const deltaTot = dTot - refLay.totalThicknessA;
  const nearestIdx = Math.round(fIdx);
  const nearestRow = res.rows[nearestIdx] || r0;

  return {
    fIdx,
    nearestIdx,
    totalFrames: res.rows.length,
    filename: nearestRow.filename,
    xPlot,
    dTot,
    deltaTot,
    amp: rawAmp,
    layerMeanH,
    layerDeltaH,
    plotVals,
    absVals,
    deltaVals
  };
}

function drawPostDataCanvas(res, targetCanvas = null, dprOverride = null, floatFrameOverride = null) {
  const canvas = targetCanvas || document.getElementById("post-data-main-canvas");
  if (!canvas) return;
  const isOffscreen = Boolean(targetCanvas);
  const parentW = !isOffscreen && canvas.parentElement ? (canvas.parentElement.clientWidth - 24) : 980;
  const width = isOffscreen ? (Number(canvas.dataset.baseW) || 980) : Math.max(660, Math.min(1300, Math.floor(parentW)));

  const st = (typeof getCastepPlotStyle === "function") ? getCastepPlotStyle() : {
    fontFamily: "'Times New Roman', Georgia, serif",
    inkColor: "#0f172a", titleSize: 15, axisLabelSize: 14, tickSize: 12, legendSize: 11.5,
    lineWidth: 1.8, tickDir: "out", tickLength: 5, boldAxisLabels: true
  };

  // Pre-compute legend dimensions & custom bracket lanes so canvas height & split adapt cleanly!
  const visibleSeries = (res && res.seriesStats)
    ? res.seriesStats.filter(sd => !POST_DATA_STATE.hiddenSeries.has(sd.id))
    : [];
  const metric = res ? res.opts.metricMode : "delta";
  const isBond = res ? (res.opts.measureMode === "bonds") : false;
  const fitMode = res ? (res.opts.fitMode || "connect") : "connect";
  const isParamFit = /^poly[1-4]$/.test(fitMode) || fitMode === "smooth";
  const legendOutside = res ? (res.opts.legendOutside !== false) : true;
  const legFontPx = Math.max(10.5, Math.min(11.8, st.legendSize || 11.2));
  const rowH = visibleSeries.length > 10 ? 16.5 : 18.0;
  const legH = visibleSeries.length ? (visibleSeries.length * rowH + 12) : 0;

  const height = isOffscreen ? (Number(canvas.dataset.baseH) || Math.max(470, Math.min(620, legH + 108))) : Math.max(470, Math.min(620, legH + 108));
  const dpr = dprOverride || ((typeof getCastepCanvasDpr === "function") ? getCastepCanvasDpr(width, height) : Math.min(3, window.devicePixelRatio || 2));
  if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
  }
  if (!isOffscreen && (!res || !res.rows.length) && typeof syncCanvasEmptyOverlay === "function") {
    syncCanvasEmptyOverlay(canvas, {
      icon: "📐",
      title: "Interlayer &amp; Atomic Distance Evolution Studio",
      subtitle: "Load multiple optimized crystal structures (<code>*.cif</code>, <code>*.cell</code>, <code>*.castep</code>, <code>*.xsd</code>, <code>POSCAR</code>) or click <strong>✨ Demo</strong>.",
      hint: "Extracts interlayer gaps d<sub>z</sub>, bond lengths, buckling Δz &amp; polynomial trend fits",
      minHeight: 340
    });
    return;
  }
  if (!isOffscreen && typeof syncCanvasEmptyOverlay === "function") syncCanvasEmptyOverlay(canvas, null);

  if (!isOffscreen) {
    canvas.style.width = "100%";
    canvas.style.maxWidth = `${width}px`;
    canvas.style.height = "auto";
    canvas.dataset.baseW = String(width);
    canvas.dataset.baseH = String(height);
    canvas._logicalW = width;
    canvas._logicalH = height;
  }
  const frameState = _pdComputeAnimatedFrameState(res, floatFrameOverride);
  const ctx = canvas.getContext("2d");
  ctx.save();
  ctx.scale(dpr, dpr);
  if (typeof applyCrispCanvasQuality === "function") applyCrispCanvasQuality(ctx);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, height);

  if (!res || !res.rows.length) {
    ctx.fillStyle = "#334155";
    ctx.font = "700 15px 'Inter', -apple-system, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("Load Multiple Optimized Crystal Structures to Analyze Interlayer & Atomic Distances", width / 2, height / 2 - 14);
    ctx.fillStyle = "#64748b";
    ctx.font = "12.5px 'Inter', -apple-system, sans-serif";
    ctx.fillText("Drop or select *.cif, CASTEP *.cell / *.castep, Materials Studio *.xsd / *.msi / *.car, POSCAR, or *.xyz files above.", width / 2, height / 2 + 12);
    canvas._subPanelRects = [];
    canvas._plotMeta = null;
    ctx.restore();
    return;
  }

  // Measure exact legend text width upfront
  ctx.font = `600 ${legFontPx}px ${st.fontFamily}`;
  const legendLabels = visibleSeries.map(sd => {
    const base = (res.opts.showPairLegend || isBond || sd.kind === "custom_layer") ? sd.fullLabel : sd.shortLabel;
    if (isParamFit && sd.curveFit && isFinite(sd.curveFit.r2)) {
      return `${base} (R²=${sd.curveFit.r2.toFixed(3)})`;
    }
    return base;
  });
  const maxLegTxtW = legendLabels.length ? Math.max(...legendLabels.map(t => ctx.measureText(t).width)) : 0;
  const legW = legendLabels.length ? Math.min(230, Math.max(76, Math.ceil(maxLegTxtW) + 42)) : 0;

  // Balance split between Left Panel (Plot + Outside Legend) and Right Panel (Schematic + Nested Custom Brackets)
  const customPack = _pdPackCustomLayerLanes((res.seriesStats || []).filter(s => s.kind === "custom_layer"));
  const baseSplit = legendOutside
    ? (customPack.nLanes >= 4 ? 0.61 : (legW > 145 ? 0.66 : 0.64))
    : (customPack.nLanes >= 4 ? 0.57 : 0.62);
  const splitX = Math.round(width * baseSplit);

  const padT = 36;
  const padB = 56;
  const padL = 74;
  const padRPlot = (legendOutside && visibleSeries.length) ? (legW + 26) : 22;
  const pw = Math.max(240, splitX - padL - padRPlot);
  const ph = height - padT - padB;
  const px = padL, py = padT;

  const sym = isBond ? "r" : "d";
  const yLabel = metric === "abs"
    ? (isBond ? "Bond Distance r (Å)" : "Interlayer Distance d (Å)")
    : (metric === "pct"
        ? (isBond ? "Relative Change Δr / r_{0} (%)" : "Relative Change Δd / d_{0} (%)")
        : (isBond ? "Bond Distance Change Δr (Å)" : "Interlayer Distance Change Δd (Å)"));

  canvas._subPanelRects = [
    {
      key: "post_data_plot",
      label: isBond ? "Bond Distance vs. Parameter Plot" : "Interlayer Distance vs. Parameter Plot",
      x: 0, y: 0, w: splitX, h: height,
      plotKey: "post_data",
      pngName: `PostData_${isBond ? "Bond" : "Interlayer"}_Distances_Plot.png`,
      buildExactTable: () => buildPostDataPlotClipboardTable(res)
    },
    {
      key: "post_data_schematic",
      label: "Atomic Layer Side-View Schematic",
      x: splitX, y: 0, w: width - splitX, h: height,
      plotKey: "post_data",
      pngName: `PostData_${res.refItem.crystal.formula || "Crystal"}_Layer_Schematic.png`,
      buildExactTable: () => {
        const pkg = buildPostDataExportTables();
        return pkg ? { title: "Atomic Layer Slopes & Reference Spacings", headers: pkg.summarySheet.headers, rows: pkg.summarySheet.rows } : null;
      }
    }
  ];

  // ---------------- LEFT PANEL: OriginPro / Nature Publication Plot ----------------
  let xMin = res.xMin, xMax = res.xMax;
  if (Math.abs(xMax - xMin) < 1e-9) { xMin -= 1; xMax += 1; }
  const xPad = (xMax - xMin) * 0.06;
  let xLo = xMin - xPad, xHi = xMax + xPad;

  let yMin = Infinity, yMax = -Infinity;
  visibleSeries.forEach(sd => {
    res.rows.forEach(r => {
      const v = metric === "abs" ? r.absVals[sd.id] : (metric === "pct" ? r.pctVals[sd.id] : r.deltaVals[sd.id]);
      if (isFinite(v)) {
        if (v < yMin) yMin = v;
        if (v > yMax) yMax = v;
      }
    });
  });
  if (!isFinite(yMin) || !isFinite(yMax)) { yMin = -0.05; yMax = 0.05; }
  if (Math.abs(yMax - yMin) < 1e-6) { yMin -= 0.02; yMax += 0.02; }
  const ySpan = yMax - yMin;
  let yLo = yMin - ySpan * 0.10;
  let yHi = yMax + ySpan * 0.14;

  const baseXLo = xLo, baseXHi = xHi, baseYLo = yLo, baseYHi = yHi;
  const vpA = (typeof PlotViewportEngine !== "undefined" && !targetCanvas)
    ? PlotViewportEngine.getViewport("post-data-main-canvas", "interlayer", "A")
    : null;
  if (vpA && typeof PlotViewportEngine !== "undefined") {
    [xLo, xHi] = PlotViewportEngine.applyRange(baseXLo, baseXHi, vpA, "x");
    [yLo, yHi] = PlotViewportEngine.applyRange(baseYLo, baseYHi, vpA, "y");
  }

  const toX = x => px + ((x - xLo) / (xHi - xLo)) * pw;
  const toY = y => py + ph - ((y - yLo) / (yHi - yLo)) * ph;

  // Nice tick generator (clean 1, 2, 5, 10 steps — never produces rounded duplicates!)
  const niceTicks = (lo, hi, targetN = 6) => {
    const rawStep = (hi - lo) / Math.max(2, targetN);
    const mag = Math.pow(10, Math.floor(Math.log10(rawStep)));
    const norm = rawStep / mag;
    let step = mag;
    if (norm <= 1.35) step = 1 * mag;
    else if (norm <= 3.0) step = 2 * mag;
    else if (norm <= 6.8) step = 5 * mag;
    else step = 10 * mag;
    const first = Math.ceil(lo / step - 1e-9) * step;
    const vals = [];
    for (let v = first; v <= hi + step * 1e-6; v += step) {
      vals.push(Math.abs(v) < step * 1e-6 ? 0 : Number(v.toPrecision(10)));
    }
    return { vals, step };
  };

  const xTickObj = niceTicks(xLo, xHi, 6);
  const yTickObj = niceTicks(yLo, yHi, 7);
  const xTicks = xTickObj.vals.map(toX);
  const yTicks = yTickObj.vals.map(toY);

  // Format chemical formula with subscripts (e.g. Si2MoP2N2 -> Si_{2}MoP_{2}N_{2})
  const fmtFormulaSci = (f) => String(f || "Crystal").replace(/([A-Za-z\)])(\d+)/g, "$1_{$2}");
  const formulaSci = fmtFormulaSci(res.refItem.crystal.formula);

  // Title (honors shared Plot Format & DPI boldAxes + inkColor + fontFamily)
  const axWeight = st.boldAxes === false ? "" : "700 ";
  ctx.fillStyle = st.inkColor || "#000000";
  ctx.font = `${axWeight}${st.titleSize}px ${st.fontFamily}`;
  ctx.textAlign = "center";
  const plotTitle = metric === "abs"
    ? `${formulaSci}: ${isBond ? "Bond Distances" : "Interlayer Spacings"} ${sym}_{i}`
    : (metric === "pct"
        ? `${formulaSci}: Relative ${isBond ? "Bond" : "Interlayer"} Strain Δ${sym}_{i}/${sym}_{0}`
        : `${formulaSci}: ${isBond ? "Bond" : "Interlayer"} Variation Δ${sym}_{i} = ${sym}_{i} − ${sym}_{i}(ref)`);
  if (typeof drawSciText === "function") drawSciText(ctx, plotTitle, px + pw / 2, py - 12);
  else ctx.fillText(plotTitle, px + pw / 2, py - 12);

  // Optional subtle grid
  if (typeof drawPubGridLines === "function") {
    drawPubGridLines(ctx, px, py, pw, ph, st, xTicks, yTicks);
  }

  ctx.save();
  ctx.beginPath(); ctx.rect(px, py, pw, ph); ctx.clip();

  // Zero reference guide lines
  if (res.opts.showZeroLines) {
    ctx.strokeStyle = "#cbd5e1";
    ctx.lineWidth = 1.0;
    ctx.setLineDash([4, 3]);
    if (yLo < 0 && yHi > 0) {
      const y0 = Math.round(toY(0)) + 0.5;
      ctx.beginPath(); ctx.moveTo(px, y0); ctx.lineTo(px + pw, y0); ctx.stroke();
    }
    const xRef = res.refItem.xPlot;
    if (xRef > xLo && xRef < xHi) {
      const xr = Math.round(toX(xRef)) + 0.5;
      ctx.beginPath(); ctx.moveTo(xr, py); ctx.lineTo(xr, py + ph); ctx.stroke();
    }
    ctx.setLineDash([]);
  }

  // Draw curves (connect / monotone spline / poly1..poly4 fit / kernel smooth / scatter) + glossy 3D circular markers!
  const markerR = res.rows.length > 28 ? 3.8 : (res.rows.length > 16 ? 4.7 : 5.4);
  const plottedScreenPts = [];

  visibleSeries.forEach(sd => {
    const darkStroke = _pdDarkenHex(sd.color, 0.52);

    // 1) Draw connecting / smooth / fitted line curve (skipped in scatter-only mode)
    if (fitMode !== "scatter") {
      const curvePts = sd.curveFit && sd.curveFit.pts && sd.curveFit.pts.length >= 2
        ? sd.curveFit.pts
        : res.rows
            .map(r => [r.xPlot, metric === "abs" ? r.absVals[sd.id] : (metric === "pct" ? r.pctVals[sd.id] : r.deltaVals[sd.id])])
            .filter(p => isFinite(p[0]) && isFinite(p[1]));

      if (curvePts.length >= 2) {
        ctx.strokeStyle = sd.color;
        ctx.lineWidth = isParamFit ? Math.max(2.0, (st.lineWidth || 1.6) + 0.35) : Math.max(1.4, st.lineWidth || 1.6);
        ctx.beginPath();
        let started = false;
        curvePts.forEach(([xv, yv]) => {
          if (!isFinite(xv) || !isFinite(yv)) { started = false; return; }
          const cx = toX(xv), cy = toY(yv);
          if (!started) { ctx.moveTo(cx, cy); started = true; } else ctx.lineTo(cx, cy);
        });
        ctx.stroke();
      }
    }

    // 2) Draw glossy 3D circular markers at exact DFT data points
    res.rows.forEach(r => {
      const v = metric === "abs" ? r.absVals[sd.id] : (metric === "pct" ? r.pctVals[sd.id] : r.deltaVals[sd.id]);
      if (!isFinite(v)) return;
      const sxp = toX(r.xPlot), syp = toY(v);
      plottedScreenPts.push([sxp, syp]);
      _pdDrawGlossySphere(ctx, sxp, syp, markerR, sd.color, darkStroke);
    });
  });

  // Active Frame Playback / Scrubber vertical highlight + glowing ring on curves
  if (frameState && !window._castepExportHideSelection) {
    const fx = toX(frameState.xPlot);
    ctx.save();
    ctx.strokeStyle = "rgba(180, 83, 9, 0.55)";
    ctx.lineWidth = 1.6;
    ctx.setLineDash([4, 3]);
    ctx.beginPath(); ctx.moveTo(fx, py); ctx.lineTo(fx, py + ph); ctx.stroke();
    ctx.setLineDash([]);
    visibleSeries.forEach(sd => {
      const fv = frameState.plotVals[sd.id];
      if (!isFinite(fv)) return;
      const fy = toY(fv);
      ctx.beginPath();
      ctx.arc(fx, fy, markerR + 4.2, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(245, 158, 11, 0.24)";
      ctx.fill();
      ctx.lineWidth = 1.8;
      ctx.strokeStyle = "#b45309";
      ctx.stroke();
      _pdDrawGlossySphere(ctx, fx, fy, markerR + 0.6, sd.color, _pdDarkenHex(sd.color, 0.52));
    });
    ctx.restore();
  }

  // Hover highlight vertical crosshair
  if (!isOffscreen && POST_DATA_STATE.hoverInfo && POST_DATA_STATE.hoverInfo.rowIdx >= 0) {
    const hr = res.rows[POST_DATA_STATE.hoverInfo.rowIdx];
    if (hr) {
      const hx = toX(hr.xPlot);
      ctx.strokeStyle = "rgba(15, 23, 42, 0.45)";
      ctx.lineWidth = 1.0;
      ctx.setLineDash([3, 3]);
      ctx.beginPath(); ctx.moveTo(hx, py); ctx.lineTo(hx, py + ph); ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  ctx.restore();

  // Unified Publication Axis Frame + Configurable Inward/Outward Ticks (100% synced with Tabs 2 & 3!)
  const tickPad = st.tickDir === "out" ? ((st.tickLength || 5) + 4) : 6;
  if (typeof drawPubAxisBox === "function") {
    drawPubAxisBox(ctx, px, py, pw, ph, st, {
      xTicks,
      yTicks,
      mirrorTop: true,
      mirrorRight: true
    });
  } else {
    ctx.strokeStyle = st.inkColor || "#000000";
    ctx.lineWidth = st.borderWidth || 1.6;
    ctx.strokeRect(Math.round(px) + 0.5, Math.round(py) + 0.5, Math.round(pw), Math.round(ph));
  }

  // Tick labels (exact decimal places derived from tick step — zero duplicate rounded labels!)
  const fmtTick = (v, step) => {
    const sClean = Number(step.toPrecision(4));
    const decStr = sClean.toFixed(6).replace(/0+$/, "");
    const dec = decStr.includes(".") ? Math.min(4, decStr.split(".")[1].length) : 0;
    const s = v.toFixed(dec);
    return (typeof formatPubMinus === "function") ? formatPubMinus(s) : s.replace("-", "−");
  };
  ctx.fillStyle = st.inkColor || "#000000";
  ctx.font = `${st.tickSize}px ${st.fontFamily}`;
  xTickObj.vals.forEach((xv, i) => {
    ctx.textAlign = "center";
    ctx.fillText(fmtTick(xv, xTickObj.step), xTicks[i], py + ph + tickPad + st.tickSize);
  });
  yTickObj.vals.forEach((yv, i) => {
    ctx.textAlign = "right";
    ctx.fillText(fmtTick(yv, yTickObj.step), px - tickPad, yTicks[i] + st.tickSize * 0.34);
  });

  // Axis Labels
  ctx.font = `${axWeight}${st.axisLabelSize}px ${st.fontFamily}`;
  ctx.textAlign = "center";
  if (typeof drawSciText === "function") drawSciText(ctx, res.opts.xAxisLabel, px + pw / 2, py + ph + tickPad + st.tickSize + st.axisLabelSize + 6);
  else ctx.fillText(res.opts.xAxisLabel, px + pw / 2, py + ph + tickPad + st.tickSize + st.axisLabelSize + 6);

  ctx.save();
  ctx.translate(px - 54, py + ph / 2);
  ctx.rotate(-Math.PI / 2);
  if (typeof drawSciText === "function") drawSciText(ctx, yLabel, 0, 0);
  else ctx.fillText(yLabel, 0, 0);
  ctx.restore();

  // OriginPro-Style Bordered Legend Box (Default: Clean Outside-Right of Axes; optional Inside Auto-Corner!)
  if (visibleSeries.length) {
    ctx.save();
    ctx.font = `600 ${legFontPx}px ${st.fontFamily}`;
    let legX, legY;
    const drawLegW = legendOutside ? legW : Math.min(pw * 0.56, legW);

    if (legendOutside) {
      legX = px + pw + 12;
      legY = py + Math.max(0, Math.min(ph - legH, Math.round((ph - legH) * 0.08)));
    } else {
      const candidates = [
        { x: px + pw - drawLegW - 7, y: py + 7 },
        { x: px + 7, y: py + 7 },
        { x: px + pw - drawLegW - 7, y: py + ph - legH - 7 },
        { x: px + 7, y: py + ph - legH - 7 }
      ];
      let bestCand = candidates[0], bestHits = Infinity;
      candidates.forEach(c => {
        let hits = 0;
        for (let i = 0; i < plottedScreenPts.length; i++) {
          const [sxP, syP] = plottedScreenPts[i];
          if (sxP >= c.x - 6 && sxP <= c.x + drawLegW + 6 && syP >= c.y - 6 && syP <= c.y + legH + 6) hits++;
        }
        if (hits < bestHits) { bestHits = hits; bestCand = c; }
      });
      legX = bestCand.x;
      legY = bestCand.y;
    }

    ctx.fillStyle = "rgba(255, 255, 255, 0.96)";
    ctx.strokeStyle = "#334155";
    ctx.lineWidth = 1.0;
    ctx.fillRect(legX, legY, drawLegW, legH);
    ctx.strokeRect(legX, legY, drawLegW, legH);
    ctx.textAlign = "left";
    visibleSeries.forEach((sd, i) => {
      const ly = legY + 13 + i * rowH;
      if (fitMode !== "scatter") {
        ctx.strokeStyle = sd.color;
        ctx.lineWidth = isParamFit ? 2.0 : 1.6;
        ctx.beginPath(); ctx.moveTo(legX + 7, ly - 3); ctx.lineTo(legX + 31, ly - 3); ctx.stroke();
      }
      _pdDrawGlossySphere(ctx, legX + 19, ly - 3, 4.2, sd.color, _pdDarkenHex(sd.color, 0.52));
      ctx.fillStyle = "#0f172a";
      ctx.fillText(legendLabels[i], legX + 36, ly + 1);
    });
    ctx.restore();
  }

  // Save plot geometry for hover readout & universal interactive viewport gestures
  canvas._plotMeta = { px, py, pw, ph, xLo, xHi, yLo, yHi, toX, toY };
  canvas._vpPanels = [
    {
      key: "A",
      label: "(a) Interlayer / Bond Plot",
      px, py, pw, ph,
      hitX: 0, hitY: 0, hitW: splitX, hitH: height,
      baseX: [baseXLo, baseXHi],
      baseY: [baseYLo, baseYHi]
    },
    {
      key: "B",
      label: "(b) Atomic Layer Schematic",
      px: splitX + 10, py: 58, pw: Math.max(80, width - splitX - 24), ph: Math.max(120, height - 74),
      hitX: splitX, hitY: 0, hitW: width - splitX, hitH: height,
      preserveAspect: true
    }
  ];

  // ---------------- RIGHT PANEL: Live Side-View Atomic Layer Schematic (Static Ref or Animated Frame!) ----------------
  drawPostDataLayerSchematic(ctx, res, splitX + 8, 18, width - splitX - 18, height - 30, st, customPack, frameState, !targetCanvas);

  ctx.restore();
}

function drawPostDataLayerSchematic(ctx, res, sx, sy, sw, sh, st, customPackArg, frameState = null, applyInteractiveVp = true) {
  const refLay = res.refLayers;
  const crystal = res.refItem.crystal;
  if (!refLay || !refLay.layers.length) return;

  ctx.save();
  // Clean publication header (no harsh vertical divider line between plot & schematic)

  const fmtFormulaSci = (f) => String(f || "Ref").replace(/([A-Za-z\)])(\d+)/g, "$1_{$2}");
  ctx.fillStyle = st.inkColor || "#0f172a";
  ctx.font = `700 ${Math.max(12.5, (st.titleSize || 14) - 1)}px ${st.fontFamily}`;
  ctx.textAlign = "center";
  if (typeof drawSciText === "function") drawSciText(ctx, `Atomic Layer Schematic (${fmtFormulaSci(res.refItem.crystal.formula)})`, sx + sw / 2, sy + 14);
  else ctx.fillText(`Atomic Layer Schematic (${res.refItem.crystal.formula || "Ref"})`, sx + sw / 2, sy + 14);

  let subTxt;
  if (frameState) {
    const xTxt = Number(frameState.xPlot).toFixed(3).replace(/\.?0+$/, "") || "0";
    const dSign = frameState.deltaTot >= 0 ? "+" : "−";
    const ampTag = frameState.amp > 1 ? ` • Δ×${frameState.amp}` : "";
    subTxt = `Frame ${frameState.nearestIdx + 1}/${frameState.totalFrames}: X = ${xTxt} • D_{tot} = ${frameState.dTot.toFixed(3)} Å (${dSign}${Math.abs(frameState.deltaTot).toFixed(3)} Å)${ampTag}`;
    ctx.fillStyle = "#b45309";
  } else {
    subTxt = `Ref: X = ${res.refItem.xPlot} • ${refLay.layers.length} layers (${refLay.spacings.length} spacings) • D_{tot} = ${refLay.totalThicknessA.toFixed(3)} Å`;
    ctx.fillStyle = "#64748b";
  }
  ctx.font = `700 10.5px Inter, sans-serif`;
  if (typeof drawSciText === "function") drawSciText(ctx, subTxt, sx + sw / 2, sy + 30);
  else ctx.fillText(subTxt.replace(/[_{}]/g, ""), sx + sw / 2, sy + 30);

  // Resolve active layer heights (animated if frameState active, else static reference)
  const activeLayerH = refLay.layers.map((L, idx) =>
    (frameState && Number.isFinite(frameState.layerMeanH[idx])) ? frameState.layerMeanH[idx] : L.meanH
  );
  const layerShiftByRefIdx = refLay.layers.map((L, idx) => activeLayerH[idx] - L.meanH);

  // Build 2D side-view projection: horizontal = in-plane direction, vertical = stacking height hA
  const vecs = crystal.vectors;
  const axIdx = refLay.axIdx;
  const inA = (axIdx + 1) % 3;
  const inB = (axIdx + 2) % 3;
  const vA = vecs[inA], vB = vecs[inB];

  // Choose viewing direction (perpendicular to horizontal display axis hDir)
  let hVec = vB;
  if (res.opts.viewAxis === "b") hVec = vA;
  else if (res.opts.viewAxis === "110") hVec = [vA[0] + vB[0], vA[1] + vB[1], vA[2] + vB[2]];
  // Project hVec orthogonal to stacking normal nHat
  const nHat = refLay.nHat;
  const hDotN = _pdDot(hVec, nHat);
  const hProj = [hVec[0] - hDotN * nHat[0], hVec[1] - hDotN * nHat[1], hVec[2] - hDotN * nHat[2]];
  const hLen = _pdNorm(hProj) || 1.0;
  const hHat = [hProj[0] / hLen, hProj[1] / hLen, hProj[2] / hLen];
  const depthHat = _pdCross(hHat, nHat);

  // Map every base atom to its closest reference layer so vertical motion moves atoms & bonds seamlessly
  const baseAtoms = refLay.unwrapped.map(at => {
    let bestL = 0, bestD = Infinity;
    refLay.layers.forEach((L, li) => {
      const d = Math.abs(at.hA - L.meanH);
      if (d < bestD) { bestD = d; bestL = li; }
    });
    const dShift = layerShiftByRefIdx[bestL] || 0;
    return { ...at, layerIdx: bestL, hRefA: at.hA, hAnimA: at.hA + dShift };
  });
  const hMinA = Math.min(...baseAtoms.map(a => a.hRefA));
  const hMaxA = Math.max(...baseAtoms.map(a => a.hRefA));
  const thickA = Math.max(1.5, hMaxA - hMinA);

  // Generate central unit cell + minimal periodic neighbors (clean single-cell VESTA slice matching reference!)
  const unitW = Math.max(2.5, Math.abs(_pdDot(res.opts.viewAxis === "b" ? vA : vB, hHat)));
  const tiled = [];
  baseAtoms.forEach((at, idx) => {
    for (let ia = -1; ia <= 1; ia++) {
      for (let ib = -1; ib <= 1; ib++) {
        const shift = [
          ia * vA[0] + ib * vB[0],
          ia * vA[1] + ib * vB[1],
          ia * vA[2] + ib * vB[2]
        ];
        const c = [at.cart[0] + shift[0], at.cart[1] + shift[1], at.cart[2] + shift[2]];
        const xH = _pdDot(c, hHat);
        const zD = _pdDot(c, depthHat);
        const isPrimary = (ia === 0 && ib === 0);
        if (xH >= -0.34 * unitW && xH <= 1.34 * unitW) {
          tiled.push({ ...at, origIdx: idx, xH, yRefV: at.hRefA, yV: at.hAnimA, zD, isPrimary, cart3: c });
        }
      }
    }
  });
  // Deduplicate projected overlapping images cleanly (keep front-most depth)
  const projAtoms = [];
  tiled.sort((a, b) => b.zD - a.zD);
  tiled.forEach(at => {
    const dup = projAtoms.some(p => Math.abs(p.xH - at.xH) < 0.12 && Math.abs(p.yRefV - at.yRefV) < 0.12 && p.element === at.element);
    if (!dup) projAtoms.push(at);
  });

  // Coordinate mapping inside schematic box (fixed Reference camera bounds so atoms never jitter!)
  const customPack = customPackArg || _pdPackCustomLayerLanes((res.seriesStats || []).filter(s => s.kind === "custom_layer"));
  const nLanes = customPack.nLanes;
  const laneStep = nLanes <= 2 ? 25 : (nLanes <= 4 ? 22 : 19);
  const extraLeft = nLanes === 0 ? 0 : (nLanes === 1 ? 52 : (14 + nLanes * laneStep));
  const boxL = sx + 48 + extraLeft;
  const boxR = sx + sw - ((res.opts.showD0OnSchematic || frameState) ? 98 : 56);
  const boxT = sy + 56;
  const boxB = sy + sh - 26;
  const boxW = Math.max(80, boxR - boxL);
  const boxH = Math.max(120, boxB - boxT);

  const xHmin = Math.min(0, ...projAtoms.map(a => a.xH));
  const xHmax = Math.max(unitW, ...projAtoms.map(a => a.xH));
  const xSpan = Math.max(2.0, xHmax - xHmin);
  // Slight vertical headroom (1.36 vs 1.18) when animating so exaggerated displacements stay cleanly inside the frame!
  const vMargin = frameState ? 1.36 : 1.18;
  const vpB = (applyInteractiveVp && typeof PlotViewportEngine !== "undefined")
    ? PlotViewportEngine.getViewport("post-data-main-canvas", "interlayer", "B")
    : null;
  const vpSpanB = vpB ? Math.max(0.05, Math.max(vpB.x1 - vpB.x0, vpB.y1 - vpB.y0)) : 1.0;
  const schemZoom = 1.0 / vpSpanB;
  const panFracX = vpB ? (0.5 - 0.5 * (vpB.x0 + vpB.x1)) : 0;
  const panFracY = vpB ? (0.5 - 0.5 * (vpB.y0 + vpB.y1)) : 0;
  const scale = Math.min(boxW / (xSpan * 1.12), boxH / (thickA * vMargin)) * schemZoom;
  const xMidWorld = 0.5 * (xHmin + xHmax);
  const yMidWorld = 0.5 * (hMinA + hMaxA);
  const cxBox = boxL + boxW * 0.5 + panFracX * boxW * schemZoom;
  const cyBox = boxT + boxH * 0.5 - panFracY * boxH * schemZoom;

  // Clip zoomed schematic geometry cleanly inside Panel (b) so it NEVER overflows into Panel (a) or header!
  ctx.beginPath();
  ctx.rect(sx, sy + 40, sw, Math.max(40, sh - 40));
  ctx.clip();

  const isTopDown = res.opts.order !== "bottom_up";
  const toSX = xh => cxBox + (xh - xMidWorld) * scale;
  const toSY = yv => isTopDown
    ? (cyBox - (yv - yMidWorld) * scale)
    : (cyBox + (yv - yMidWorld) * scale);

  // 1) Draw vertical unit-cell border lines
  ctx.strokeStyle = "#64748b";
  ctx.lineWidth = 1.25;
  const u0X = toSX(0), u1X = toSX(unitW);
  const yTopBound = Math.min(toSY(hMaxA), toSY(hMinA)) - 22;
  const yBotBound = Math.max(toSY(hMaxA), toSY(hMinA)) + 22;
  ctx.beginPath();
  ctx.moveTo(u0X, yTopBound); ctx.lineTo(u0X, yBotBound);
  ctx.moveTo(u1X, yTopBound); ctx.lineTo(u1X, yBotBound);
  ctx.stroke();

  // 2) Draw horizontal dashed layer planes across each atomic layer (at LIVE animated heights!)
  const planeX0 = boxL - 6;
  const planeX1 = boxR + 8;
  ctx.strokeStyle = frameState ? "#b45309" : "#475569";
  ctx.lineWidth = 1.05;
  ctx.setLineDash([3.5, 3]);
  activeLayerH.forEach(hVal => {
    const ly = Math.round(toSY(hVal)) + 0.5;
    ctx.beginPath(); ctx.moveTo(planeX0, ly); ctx.lineTo(planeX1, ly); ctx.stroke();
  });
  ctx.setLineDash([]);

  // 2B) When animating, draw faint dashed Reference ghost circles at equilibrium positions so motion is unmistakable!
  const sortedAtoms = [...projAtoms].sort((a, b) => a.zD - b.zD);
  if (frameState) {
    ctx.save();
    ctx.setLineDash([2.5, 2.5]);
    ctx.strokeStyle = "rgba(100, 116, 139, 0.45)";
    ctx.lineWidth = 1.1;
    sortedAtoms.forEach(at => {
      const yRefPx = toSY(at.yRefV), yCurPx = toSY(at.yV);
      if (Math.abs(yCurPx - yRefPx) < 1.2) return;
      const cpk = POST_DATA_CPK[at.element] || { fill: "#64748b", stroke: "#1e293b", r: 1.0 };
      const rad = Math.max(6.5, Math.min(16, cpk.r * scale * 0.34));
      ctx.beginPath();
      ctx.arc(toSX(at.xH), yRefPx, rad * 0.92, 0, Math.PI * 2);
      ctx.stroke();
    });
    ctx.setLineDash([]);
    ctx.restore();
  }

  // 3) Draw covalent bonds between projected atoms (topology from Reference crystal, endpoints follow animated atoms!)
  for (let i = 0; i < projAtoms.length; i++) {
    for (let j = i + 1; j < projAtoms.length; j++) {
      const a = projAtoms[i], b = projAtoms[j];
      const dx = a.cart3[0] - b.cart3[0], dy = a.cart3[1] - b.cart3[1], dz = a.cart3[2] - b.cart3[2];
      const d3 = Math.sqrt(dx*dx + dy*dy + dz*dz);
      const rA = POST_DATA_COV_RAD[a.element] || 1.25;
      const rB = POST_DATA_COV_RAD[b.element] || 1.25;
      if (d3 > 0.45 && d3 <= (rA + rB) * 1.24) {
        const x1 = toSX(a.xH), y1 = toSY(a.yV);
        const x2 = toSX(b.xH), y2 = toSY(b.yV);
        const xm = 0.5 * (x1 + x2), ym = 0.5 * (y1 + y2);
        const cpkA = POST_DATA_CPK[a.element] || { fill: "#94a3b8", stroke: "#475569" };
        const cpkB = POST_DATA_CPK[b.element] || { fill: "#94a3b8", stroke: "#475569" };
        const bw = Math.max(2.6, Math.min(5.2, scale * 0.14));
        ctx.lineCap = "round";
        ctx.strokeStyle = "#475569";
        ctx.lineWidth = bw + 1.4;
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
        ctx.strokeStyle = cpkA.fill;
        ctx.lineWidth = bw;
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(xm, ym); ctx.stroke();
        ctx.strokeStyle = cpkB.fill;
        ctx.beginPath(); ctx.moveTo(xm, ym); ctx.lineTo(x2, y2); ctx.stroke();
      }
    }
  }

  // 4) Draw 3D-shaded CPK spheres (sorted back-to-front by zD)
  sortedAtoms.forEach(at => {
    const cpk = POST_DATA_CPK[at.element] || { fill: "#64748b", stroke: "#1e293b", r: 1.0 };
    const rad = Math.max(6.5, Math.min(16, cpk.r * scale * 0.34));
    _pdDrawGlossySphere(ctx, toSX(at.xH), toSY(at.yV), rad, cpk.fill, cpk.stroke);
  });

  // 5) Draw crisp Element Labels on the left of each layer (following animated heights!)
  ctx.font = `700 13px ${st.fontFamily}`;
  ctx.textAlign = "right";
  ctx.fillStyle = "#0f172a";
  let lastLblY = -1e9;
  refLay.layers.forEach((L, idx) => {
    let ly = toSY(activeLayerH[idx]) + 4;
    if (Math.abs(ly - lastLblY) < 15) ly = lastLblY + (ly >= lastLblY ? 15 : -15);
    lastLblY = ly;
    ctx.fillText(L.elLabel, planeX0 - 6, ly);
  });

  // 5B) Draw Left-Side CAD Dimension Arrows for Custom Non-Adjacent Layer Pairs
  if (customPack.placed.length) {
    const useVerticalPills = nLanes >= 2;
    customPack.placed.forEach(({ sd: csd, lane }) => {
      if (csd.idxA >= activeLayerH.length || csd.idxB >= activeLayerH.length) return;
      const yA = toSY(activeLayerH[csd.idxA]);
      const yB = toSY(activeLayerH[csd.idxB]);
      const yTop = Math.min(yA, yB), yBot = Math.max(yA, yB);
      const yMid = 0.5 * (yTop + yBot);
      const spanPx = Math.max(4, yBot - yTop);
      const col = csd.color;

      if (!useVerticalPills) {
        // Single custom pair (e.g. MoSSe Se-S): crisp horizontal bracket + upright label cleanly to the left!
        const bx = planeX0 - 30;
        const tickW = 7;
        ctx.strokeStyle = col;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(bx + tickW, yTop);
        ctx.lineTo(bx, yTop);
        ctx.lineTo(bx, yBot);
        ctx.lineTo(bx + tickW, yBot);
        ctx.moveTo(bx, yMid);
        ctx.lineTo(bx - 4, yMid);
        ctx.stroke();

        ctx.font = `700 11.5px ${st.fontFamily}`;
        ctx.textAlign = "right";
        ctx.fillStyle = col;
        const lbl = csd.pairName + (res.opts.showD0OnSchematic ? ` (${csd.refVal.toFixed(2)})` : "");
        ctx.fillText(lbl, bx - 6, yMid + 4);
      } else {
        // Multiple custom pairs: crisp CAD vertical double-arrow lines spaced laneStep px apart
        // with rotated white-pill labels centered DIRECTLY ON their own dimension spine -> 0 collisions!
        const bx = Math.round(planeX0 - 34 - lane * laneStep) + 0.5;

        // Subtle thin horizontal guide ticks linking endpoint to layer plane
        ctx.save();
        ctx.strokeStyle = col;
        ctx.globalAlpha = 0.30;
        ctx.lineWidth = 0.85;
        ctx.setLineDash([2, 2]);
        ctx.beginPath();
        ctx.moveTo(bx + 4, yTop); ctx.lineTo(planeX0 - 24, yTop);
        ctx.moveTo(bx + 4, yBot); ctx.lineTo(planeX0 - 24, yBot);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();

        // Crisp vertical dimension shaft + short end caps + tiny solid arrowheads
        ctx.strokeStyle = col;
        ctx.fillStyle = col;
        ctx.lineWidth = 1.45;
        ctx.beginPath();
        ctx.moveTo(bx - 4, yTop); ctx.lineTo(bx + 4, yTop);
        ctx.moveTo(bx - 4, yBot); ctx.lineTo(bx + 4, yBot);
        ctx.moveTo(bx, yTop + 1); ctx.lineTo(bx, yBot - 1);
        ctx.stroke();

        if (spanPx >= 18) {
          const ah = 4.5, aw = 2.6;
          // Top upward arrowhead
          ctx.beginPath();
          ctx.moveTo(bx, yTop + 0.5);
          ctx.lineTo(bx - aw, yTop + ah + 0.5);
          ctx.lineTo(bx + aw, yTop + ah + 0.5);
          ctx.closePath();
          ctx.fill();
          // Bottom downward arrowhead
          ctx.beginPath();
          ctx.moveTo(bx, yBot - 0.5);
          ctx.lineTo(bx - aw, yBot - ah - 0.5);
          ctx.lineTo(bx + aw, yBot - ah - 0.5);
          ctx.closePath();
          ctx.fill();
        }

        // Choose label that comfortably fits inside spanPx along the vertical spine
        ctx.save();
        ctx.font = `700 10px Inter, sans-serif`;
        const fullLbl = `${csd.shortLabel} (${csd.pairName})`;
        const shortLbl = csd.shortLabel;
        const fullW = ctx.measureText(fullLbl).width;
        const shortW = ctx.measureText(shortLbl).width;
        const useLbl = (spanPx >= fullW + 18) ? fullLbl : shortLbl;
        const txtW = (useLbl === fullLbl) ? fullW : shortW;
        const pillW = txtW + 8;
        const pillH = 13;

        // Draw rotated pill centered directly on (bx, yMid)
        ctx.translate(bx, yMid);
        ctx.rotate(-Math.PI / 2);
        ctx.fillStyle = "#ffffff";
        ctx.strokeStyle = col;
        ctx.lineWidth = 0.9;
        const rx = -pillW / 2, ry = -pillH / 2, r = 3;
        ctx.beginPath();
        ctx.moveTo(rx + r, ry);
        ctx.lineTo(rx + pillW - r, ry);
        ctx.quadraticCurveTo(rx + pillW, ry, rx + pillW, ry + r);
        ctx.lineTo(rx + pillW, ry + pillH - r);
        ctx.quadraticCurveTo(rx + pillW, ry + pillH, rx + pillW - r, ry + pillH);
        ctx.lineTo(rx + r, ry + pillH);
        ctx.quadraticCurveTo(rx, ry + pillH, rx, ry + pillH - r);
        ctx.lineTo(rx, ry + r);
        ctx.quadraticCurveTo(rx, ry, rx + r, ry);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = col;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(useLbl, 0, 0.5);
        ctx.restore();
      }
    });
  }

  // 6) Draw crisp Right-Side Interlayer Spacing Labels d₁, d₂, ..., dₙ (animated live brackets + Δd when playing!)
  const activePalSch = getPostDataColorPalette();
  let lastDY = -1e9;
  refLay.spacings.forEach((sp, idx) => {
    const yA = toSY(activeLayerH[idx]);
    const yB = toSY(activeLayerH[idx + 1]);
    let yMid = 0.5 * (yA + yB);
    if (Math.abs(yMid - lastDY) < 16) yMid = lastDY + (yMid >= lastDY ? 16 : -16);
    lastDY = yMid;
    const col = activePalSch[idx % activePalSch.length];
    const isHidden = POST_DATA_STATE.hiddenSeries.has(sp.id);

    // Small vertical bracket ticks between layer planes
    if (Math.abs(yB - yA) >= 12) {
      const bx = planeX1 + 4;
      ctx.strokeStyle = isHidden ? "#cbd5e1" : col;
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.moveTo(bx, Math.min(yA, yB) + 2);
      ctx.lineTo(bx, Math.max(yA, yB) - 2);
      ctx.stroke();
    }

    ctx.fillStyle = isHidden ? "#94a3b8" : "#0f172a";
    ctx.textAlign = "left";
    ctx.font = `700 ${frameState ? 12.5 : 13.5}px ${st.fontFamily}`;
    const liveDist = frameState && isFinite(frameState.absVals[sp.id]) ? frameState.absVals[sp.id] : sp.distA;
    const liveDel = frameState && isFinite(frameState.deltaVals[sp.id]) ? frameState.deltaVals[sp.id] : 0;
    const delSign = liveDel >= 0 ? "+" : "−";
    const dLabel = frameState
      ? `d_{${idx + 1}} (${delSign}${Math.abs(liveDel).toFixed(3)})`
      : (`d_{${idx + 1}}` + (res.opts.showD0OnSchematic ? ` (${liveDist.toFixed(2)} Å)` : ""));
    // Small colored dot matching plot curve!
    ctx.fillStyle = isHidden ? "#cbd5e1" : col;
    ctx.beginPath(); ctx.arc(planeX1 + 12, yMid - 1, 3.3, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = isHidden ? "#94a3b8" : "#0f172a";
    if (typeof drawSciText === "function") drawSciText(ctx, dLabel, planeX1 + 19, yMid + 4);
    else ctx.fillText(`d${idx + 1}` + (frameState ? ` (${delSign}${Math.abs(liveDel).toFixed(3)})` : (res.opts.showD0OnSchematic ? ` (${liveDist.toFixed(2)} Å)` : "")), planeX1 + 19, yMid + 4);
  });

  ctx.restore();
}

// ---------------- Interactive UI Controller ----------------

function initPostDataTab() {
  const dropZone = document.getElementById("pd-cif-dropzone");
  if (dropZone && !POST_DATA_STATE.dragBound) {
    POST_DATA_STATE.dragBound = true;
    ["dragenter", "dragover"].forEach(evt => {
      dropZone.addEventListener(evt, e => {
        e.preventDefault(); e.stopPropagation();
        dropZone.classList.add("pd-drop-active");
      });
    });
    ["dragleave", "drop"].forEach(evt => {
      dropZone.addEventListener(evt, e => {
        e.preventDefault(); e.stopPropagation();
        dropZone.classList.remove("pd-drop-active");
      });
    });
    dropZone.addEventListener("drop", async e => {
      const files = Array.from(e.dataTransfer?.files || []).filter(f => _pdIsSupportedStructureFile(f.name));
      if (files.length) await loadPostDataStructureFiles(files, true, false);
      else if (typeof showToast === "function") showToast("Please drop supported structure files (*.cif, *.cell, *.xsd, *.castep, *.msi, *.car, POSCAR, *.xyz).", "warning");
    });
  }

  const canvas = document.getElementById("post-data-main-canvas");
  if (canvas && !canvas._pdMouseBound) {
    canvas._pdMouseBound = true;
    canvas.addEventListener("mousemove", e => {
      const res = POST_DATA_STATE.lastResult;
      const meta = canvas._plotMeta;
      const readout = document.getElementById("post-data-plot-readout");
      if (!res || !meta || !res.rows.length) return;
      const rect = canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left, my = e.clientY - rect.top;
      if (mx < meta.px || mx > meta.px + meta.pw || my < meta.py || my > meta.py + meta.ph) {
        if (POST_DATA_STATE.hoverInfo) { POST_DATA_STATE.hoverInfo = null; drawPostDataCanvas(res); }
        return;
      }
      let bestI = 0, bestD = Infinity;
      res.rows.forEach((r, idx) => {
        const d = Math.abs(meta.toX(r.xPlot) - mx);
        if (d < bestD) { bestD = d; bestI = idx; }
      });
      if (!POST_DATA_STATE.hoverInfo || POST_DATA_STATE.hoverInfo.rowIdx !== bestI) {
        POST_DATA_STATE.hoverInfo = { rowIdx: bestI };
        drawPostDataCanvas(res);
        if (readout) {
          const r = res.rows[bestI];
          const mMode = res.opts.metricMode;
          const unit = mMode === "pct" ? "%" : "Å";
          const chips = res.seriesStats
            .filter(sd => !POST_DATA_STATE.hiddenSeries.has(sd.id))
            .map(sd => {
              const v = mMode === "abs" ? r.absVals[sd.id] : (mMode === "pct" ? r.pctVals[sd.id] : r.deltaVals[sd.id]);
              return `<span style="color:${sd.color}; font-weight:700;">${escapeHtml(sd.shortLabel)}: ${isFinite(v) ? (mMode !== "abs" && v >= 0 ? "+" : "") + v.toFixed(4) : "—"} ${unit}</span>`;
            }).join(" • ");
          readout.innerHTML = `<strong>${escapeHtml(r.filename)}</strong> (X = <strong>${r.xPlot}</strong>) &nbsp;|&nbsp; ${chips}`;
        }
      }
    });
    canvas.addEventListener("mouseleave", () => {
      if (POST_DATA_STATE.hoverInfo) {
        POST_DATA_STATE.hoverInfo = null;
        if (POST_DATA_STATE.lastResult) drawPostDataCanvas(POST_DATA_STATE.lastResult);
      }
    });
    // Right-click single-panel HD copy / PNG / TSV menu (integrates directly with existing studio context menu!)
    if (typeof CASTEP_PLOT_CTX_SPECS !== "undefined" && !CASTEP_PLOT_CTX_SPECS["post-data-main-canvas"]) {
      CASTEP_PLOT_CTX_SPECS["post-data-main-canvas"] = {
        label: "Interlayer & Bond Distance Analysis",
        pngName: "PostData_Interlayer_Distances_Full.png",
        dataItems: []
      };
    }
    canvas.title = "Ctrl+Scroll: Zoom • Left-Drag: Box Zoom • Middle-Drag: Pan • Double-Click: Reset Sub-Figure • Right-Click: Copy HD/TSV";
    canvas.addEventListener("contextmenu", ev => {
      if (typeof showCastepPlotContextMenu === "function") {
        ev.preventDefault();
        showCastepPlotContextMenu("post-data-main-canvas", ev.clientX, ev.clientY);
      }
    });
    if (typeof PlotViewportEngine !== "undefined") {
      PlotViewportEngine.attach(canvas, {
        isActive: () => Boolean(POST_DATA_STATE.lastResult),
        getViewKey: () => "interlayer",
        getPanels: () => canvas._vpPanels || [],
        onRender: () => renderPostDataTab()
      });
    }
  }

  syncPostDataZoomUI();
  if (typeof syncPostPlotFormatUI === "function") syncPostPlotFormatUI();
  if (typeof syncPostDataPaletteAndMediaUI === "function") syncPostDataPaletteAndMediaUI();
  renderPostDataTab();
}
window.initPostDataTab = initPostDataTab;

async function handlePostDataCifUpload(event, append = true, isFolder = false) {
  const allFiles = Array.from(event?.target?.files || []);
  const files = allFiles.filter(f => _pdIsSupportedStructureFile(f.name));
  if (event?.target) event.target.value = "";
  if (!files.length) {
    if (typeof showToast === "function") showToast("No supported structure files (*.cif, *.cell, *.xsd, *.castep, *.msi, *.car, POSCAR, *.xyz) found.", "warning");
    return;
  }
  await loadPostDataStructureFiles(files, append, isFolder);
}
window.handlePostDataCifUpload = handlePostDataCifUpload;

function _pdFilterFolderFiles(files) {
  // When loading a Materials Studio / CASTEP project folder:
  // 1) Skip auxiliary non-geometry CASTEP files (_BandStr, _DOS, _Optics, _Efield, _Phonon) if main files exist.
  const mainFiles = files.filter(f => !/_(bandstr|dos|optics|efield|phonon)\.(cell|castep)$/i.test(f.name));
  const pool = mainFiles.length ? mainFiles : files;

  // 2) Deduplicate same-folder same-stem multi-format copies by relaxed-structure priority:
  //    .cif > .xsd > .castep (Final Config) > .cell > .msi > .car > POSCAR/.vasp > .xyz
  const prio = (name) => {
    const low = name.toLowerCase();
    if (low.endsWith(".cif")) return 1;
    if (low.endsWith(".xsd")) return 2;
    if (low.endsWith(".castep")) return 3;
    if (low.endsWith(".cell")) return 4;
    if (low.endsWith(".msi")) return 5;
    if (low.endsWith(".car")) return 6;
    if (low.endsWith(".vasp") || POST_DATA_VASP_NAME_RE.test(low)) return 7;
    return 8;
  };
  const byDirStem = new Map();
  pool.forEach(f => {
    const rel = String(f.webkitRelativePath || f.name).replace(/\\/g, "/");
    const dir = rel.includes("/") ? rel.slice(0, rel.lastIndexOf("/")) : "";
    const stem = _pdStripStructureExt(f.name).toLowerCase();
    const key = `${dir.toLowerCase()}::${stem}`;
    const prev = byDirStem.get(key);
    if (!prev || prio(f.name) < prio(prev.name)) byDirStem.set(key, f);
  });
  return Array.from(byDirStem.values());
}

function _pdApplySortItems(mode) {
  const m = mode || POST_DATA_STATE.sortMode || "manual";
  POST_DATA_STATE.sortMode = m;
  if (m === "param_asc") {
    POST_DATA_STATE.items.sort((a, b) => (a.xVal - b.xVal) || String(a.filename).localeCompare(String(b.filename), undefined, { numeric: true, sensitivity: "base" }));
  } else if (m === "param_desc") {
    POST_DATA_STATE.items.sort((a, b) => (b.xVal - a.xVal) || String(b.filename).localeCompare(String(a.filename), undefined, { numeric: true, sensitivity: "base" }));
  } else if (m === "name_asc") {
    POST_DATA_STATE.items.sort((a, b) => String(a.filename).localeCompare(String(b.filename), undefined, { numeric: true, sensitivity: "base" }));
  } else if (m === "name_desc") {
    POST_DATA_STATE.items.sort((a, b) => String(b.filename).localeCompare(String(a.filename), undefined, { numeric: true, sensitivity: "base" }));
  }
}

function _pdSyncSortButtonsUI() {
  const m = POST_DATA_STATE.sortMode || "manual";
  const bParam = document.getElementById("pd-sort-param-btn");
  const bName = document.getElementById("pd-sort-name-btn");
  const badge = document.getElementById("pd-sort-badge");
  if (bParam) {
    const isP = m === "param_asc" || m === "param_desc";
    bParam.classList.toggle("active", isP);
    bParam.innerHTML = m === "param_desc" ? "⇅ X Value ↓" : (m === "param_asc" ? "⇅ X Value ↑" : "⇅ Sort by X");
  }
  if (bName) {
    const isN = m === "name_asc" || m === "name_desc";
    bName.classList.toggle("active", isN);
    bName.innerHTML = m === "name_desc" ? "🔤 Name Z→A" : (m === "name_asc" ? "🔤 Name A→Z" : "🔤 Sort by Name");
  }
  if (badge) {
    const labels = {
      manual: "⋮⋮ Manual Order",
      param_asc: "Sorted: X ↑",
      param_desc: "Sorted: X ↓",
      name_asc: "Sorted: Name A→Z",
      name_desc: "Sorted: Name Z→A"
    };
    badge.textContent = labels[m] || "⋮⋮ Manual Order";
  }
}

function sortPostDataItems(kindOrMode) {
  const cur = POST_DATA_STATE.sortMode || "manual";
  let next = kindOrMode;
  if (kindOrMode === "param") next = (cur === "param_asc") ? "param_desc" : "param_asc";
  else if (kindOrMode === "name") next = (cur === "name_asc") ? "name_desc" : "name_asc";
  _pdApplySortItems(next);
  renderPostDataTab();
}
window.sortPostDataItems = sortPostDataItems;

function reorderPostDataItem(fromIdx, toIdx) {
  const arr = POST_DATA_STATE.items;
  if (!arr || fromIdx < 0 || fromIdx >= arr.length || toIdx < 0 || toIdx >= arr.length || fromIdx === toIdx) return;
  const [moved] = arr.splice(fromIdx, 1);
  arr.splice(toIdx, 0, moved);
  POST_DATA_STATE.sortMode = "manual";
  renderPostDataTab();
}
window.reorderPostDataItem = reorderPostDataItem;

function _pdRowDragStart(ev, idx) {
  if (ev.target && ev.target.closest("input, button, select, a")) {
    ev.preventDefault();
    return;
  }
  POST_DATA_STATE.dragSrcIdx = idx;
  if (ev.dataTransfer) {
    ev.dataTransfer.effectAllowed = "move";
    ev.dataTransfer.setData("text/plain", String(idx));
  }
  const tr = ev.currentTarget;
  if (tr) tr.classList.add("pd-row-dragging");
}
function _pdRowDragOver(ev, idx) {
  if (POST_DATA_STATE.dragSrcIdx < 0 || POST_DATA_STATE.dragSrcIdx === idx) return;
  ev.preventDefault();
  if (ev.dataTransfer) ev.dataTransfer.dropEffect = "move";
  const tr = ev.currentTarget;
  if (!tr) return;
  const rect = tr.getBoundingClientRect();
  const above = (ev.clientY - rect.top) < rect.height * 0.5;
  tr.classList.toggle("pd-drop-above", above);
  tr.classList.toggle("pd-drop-below", !above);
}
function _pdRowDragLeave(ev) {
  const tr = ev.currentTarget;
  if (tr) tr.classList.remove("pd-drop-above", "pd-drop-below");
}
function _pdRowDrop(ev, targetIdx) {
  ev.preventDefault();
  const tr = ev.currentTarget;
  const fromIdx = POST_DATA_STATE.dragSrcIdx;
  POST_DATA_STATE.dragSrcIdx = -1;
  let dropBelow = false;
  if (tr) {
    dropBelow = tr.classList.contains("pd-drop-below");
    tr.classList.remove("pd-drop-above", "pd-drop-below");
  }
  if (fromIdx < 0 || fromIdx === targetIdx) return;
  let dest = dropBelow ? (fromIdx < targetIdx ? targetIdx : targetIdx + 1) : (fromIdx < targetIdx ? targetIdx - 1 : targetIdx);
  dest = Math.max(0, Math.min(POST_DATA_STATE.items.length - 1, dest));
  reorderPostDataItem(fromIdx, dest);
}
function _pdRowDragEnd(ev) {
  POST_DATA_STATE.dragSrcIdx = -1;
  document.querySelectorAll("#post-data-table-body tr").forEach(r => r.classList.remove("pd-row-dragging", "pd-drop-above", "pd-drop-below"));
}
window._pdRowDragStart = _pdRowDragStart;
window._pdRowDragOver = _pdRowDragOver;
window._pdRowDragLeave = _pdRowDragLeave;
window._pdRowDrop = _pdRowDrop;
window._pdRowDragEnd = _pdRowDragEnd;

async function loadPostDataStructureFiles(files, append = true, isFolder = false) {
  if (!files || !files.length) return;
  const candidateFiles = isFolder ? _pdFilterFolderFiles(files) : files;

  const parsedBatch = [];
  for (const f of candidateFiles) {
    try {
      const txt = await f.text();
      const crys = parsePostDataStructureFile(txt, f.name);
      if (crys && crys.atoms && crys.atoms.length >= 2) {
        parsedBatch.push({
          filename: f.name,
          relPath: f.webkitRelativePath || f.name,
          format: crys.format || "CIF",
          crystal: crys,
          rawText: txt
        });
      }
    } catch (err) {
      console.warn("Failed to parse structure file:", f.name, err);
    }
  }
  if (!parsedBatch.length) {
    if (typeof showToast === "function") showToast("Could not parse atomic coordinates from selected structure files.", "error");
    return;
  }

  const wasEmpty = POST_DATA_STATE.items.length === 0;
  const baseList = append ? [...POST_DATA_STATE.items] : [];
  const allNames = [...baseList.map(it => it.filename), ...parsedBatch.map(p => p.filename)];
  const allRelPaths = [...baseList.map(it => it.relPath || it.filename), ...parsedBatch.map(p => p.relPath)];
  const allItemsRef = [...baseList, ...parsedBatch];
  const inferredAll = _pdInferBatchXValues(allNames, allRelPaths, allItemsRef);

  if (!append) {
    POST_DATA_STATE.items = [];
    POST_DATA_STATE.hiddenSeries.clear();
    POST_DATA_STATE.customLayerPairs = [];
    POST_DATA_STATE.customPairs = [];
  }
  const startIdx = baseList.length;
  parsedBatch.forEach((p, idx) => {
    const xAuto = inferredAll[startIdx + idx];
    // Disambiguate identical filenames when sequentially uploading identically named folders (e.g. Polarization CASTEP Energy)
    let dispName = p.filename;
    const hasDup = (nm) => POST_DATA_STATE.items.some(it => String(it.filename || "").toLowerCase() === nm.toLowerCase());
    if (hasDup(dispName)) {
      if (p.crystal && Number.isFinite(p.crystal.efieldVal)) {
        const eNm = `${dispName} (E=${p.crystal.efieldVal >= 0 ? "+" : ""}${Number(p.crystal.efieldVal.toFixed(3))})`;
        dispName = hasDup(eNm) ? `${dispName} #${POST_DATA_STATE.items.length + 1}` : eNm;
      } else {
        let dupN = 2;
        while (hasDup(`${dispName} #${dupN}`)) dupN++;
        dispName = `${dispName} #${dupN}`;
      }
    }
    POST_DATA_STATE.items.push({
      id: `pd_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
      filename: dispName,
      relPath: p.relPath,
      format: p.format,
      xRaw: xAuto,
      xVal: xAuto,
      enabled: true,
      crystal: p.crystal,
      rawText: p.rawText
    });
  });

  // Auto-sort ONLY when importing a fresh multi-file/folder batch into an empty workspace,
  // or when the user explicitly activated an auto-sort mode; single-file additions preserve order cleanly!
  if (wasEmpty && parsedBatch.length > 1) {
    _pdApplySortItems("param_asc");
  } else if (POST_DATA_STATE.sortMode && POST_DATA_STATE.sortMode !== "manual") {
    _pdApplySortItems(POST_DATA_STATE.sortMode);
  }
  renderPostDataTab();
  if (typeof showToast === "function") {
    const fmts = [...new Set(parsedBatch.map(p => p.format))].join("/");
    showToast(`Added ${parsedBatch.length} structure(s) [${fmts}] (${POST_DATA_STATE.items.length} total) — drag rows ⋮⋮ or click Sort anytime!`, "success");
  }
}
window.loadPostDataStructureFiles = loadPostDataStructureFiles;
window.loadPostDataCifFiles = loadPostDataStructureFiles;

function clearPostDataCifs() {
  if (typeof stopPostDataPlayback === "function") stopPostDataPlayback();
  POST_DATA_STATE.items = [];
  POST_DATA_STATE.activeFrameIdx = -1;
  POST_DATA_STATE.hiddenSeries.clear();
  POST_DATA_STATE.customLayerPairs = [];
  POST_DATA_STATE.customPairs = [];
  POST_DATA_STATE.lastResult = null;
  renderPostDataTab();
  if (typeof showToast === "function") showToast("Cleared all loaded crystal structures.", "info");
}
window.clearPostDataCifs = clearPostDataCifs;

function resetPostDataSettings() {
  const setV = (id, v) => {
    const el = document.getElementById(id);
    if (!el) return;
    if (el.type === "checkbox") el.checked = Boolean(v);
    else el.value = String(v);
  };
  setV("pd-measure-mode", "interlayer");
  setV("pd-metric-mode", "delta");
  setV("pd-fit-mode", "connect");
  setV("pd-stack-axis", "c");
  setV("pd-layer-order", "top_down");
  setV("pd-layer-tol", "0.15");
  setV("pd-x-scale", "1.0");
  setV("pd-ref-select", "auto");
  setV("pd-schematic-view", "a");
  setV("pd-xlabel-input", "Electric Field E (V/Å)");
  setV("pd-show-pair-legend", false);
  setV("pd-legend-outside", true);
  setV("pd-show-zero-lines", true);
  setV("pd-show-d0-schematic", false);
  POST_DATA_STATE.hiddenSeries.clear();
  POST_DATA_STATE.customLayerPairs = [];
  POST_DATA_STATE.items.forEach(it => { it.enabled = true; it.xVal = it.xRaw; });
  renderPostDataTab();
  if (typeof showToast === "function") showToast("Reset Post-Data Processing settings to initial defaults.", "info");
}
window.resetPostDataSettings = resetPostDataSettings;

function addPostDataCustomLayerPair() {
  const aEl = document.getElementById("pd-custom-layer-a");
  const bEl = document.getElementById("pd-custom-layer-b");
  const res = POST_DATA_STATE.lastResult;
  if (!aEl || !bEl || !res || !res.refLayers) return;
  const rawA = parseInt(aEl.value, 10), rawB = parseInt(bEl.value, 10);
  if (!isFinite(rawA) || !isFinite(rawB) || rawA === rawB) {
    if (typeof showToast === "function") showToast("Select two distinct atomic layers to track their interlayer spacing.", "warning");
    return;
  }
  const idxA = Math.min(rawA, rawB), idxB = Math.max(rawA, rawB);
  if (idxB - idxA === 1) {
    if (typeof showToast === "function") showToast(`Adjacent layers L${idxA + 1}–L${idxB + 1} are already tracked as d${idxA + 1}!`, "info");
    return;
  }
  if (POST_DATA_STATE.customLayerPairs.some(p => p.idxA === idxA && p.idxB === idxB)) {
    if (typeof showToast === "function") showToast(`Layer pair L${idxA + 1}–L${idxB + 1} is already added.`, "info");
    return;
  }
  POST_DATA_STATE.customLayerPairs.push({ idxA, idxB });
  const layA = res.refLayers.layers[idxA], layB = res.refLayers.layers[idxB];
  renderPostDataTab();
  if (typeof showToast === "function") {
    showToast(`Added custom layer distance d${idxA + 1}-${idxB + 1} (${layA?.elLabel || "L" + (idxA + 1)}–${layB?.elLabel || "L" + (idxB + 1)})!`, "success");
  }
}
window.addPostDataCustomLayerPair = addPostDataCustomLayerPair;

function addPostDataOuterLayerPair() {
  const res = POST_DATA_STATE.lastResult;
  if (!res || !res.refLayers || res.refLayers.layers.length < 3) {
    if (typeof showToast === "function") showToast("Requires a structure with at least 3 atomic layers.", "warning");
    return;
  }
  const idxA = 0, idxB = res.refLayers.layers.length - 1;
  if (POST_DATA_STATE.customLayerPairs.some(p => p.idxA === idxA && p.idxB === idxB)) {
    if (typeof showToast === "function") showToast("Outer slab pair (L1–Ln) is already added.", "info");
    return;
  }
  POST_DATA_STATE.customLayerPairs.push({ idxA, idxB });
  const layA = res.refLayers.layers[idxA], layB = res.refLayers.layers[idxB];
  renderPostDataTab();
  if (typeof showToast === "function") {
    showToast(`Added outer layer distance d1-${idxB + 1} (${layA.elLabel}–${layB.elLabel})!`, "success");
  }
}
window.addPostDataOuterLayerPair = addPostDataOuterLayerPair;

function removePostDataCustomLayerPair(idxA, idxB, ev) {
  if (ev && ev.stopPropagation) ev.stopPropagation();
  POST_DATA_STATE.customLayerPairs = POST_DATA_STATE.customLayerPairs.filter(p => !(p.idxA === idxA && p.idxB === idxB));
  POST_DATA_STATE.hiddenSeries.delete(`L${idxA + 1}_${idxB + 1}`);
  renderPostDataTab();
}
window.removePostDataCustomLayerPair = removePostDataCustomLayerPair;

function togglePostDataSeries(seriesId) {
  if (POST_DATA_STATE.hiddenSeries.has(seriesId)) POST_DATA_STATE.hiddenSeries.delete(seriesId);
  else POST_DATA_STATE.hiddenSeries.add(seriesId);
  renderPostDataTab();
}
window.togglePostDataSeries = togglePostDataSeries;

function updatePostDataItemX(itemId, rawVal) {
  const v = parseFloat(rawVal);
  const it = POST_DATA_STATE.items.find(x => x.id === itemId);
  if (it && isFinite(v)) {
    it.xVal = v;
    if (POST_DATA_STATE.sortMode === "param_asc" || POST_DATA_STATE.sortMode === "param_desc") {
      _pdApplySortItems(POST_DATA_STATE.sortMode);
    }
    renderPostDataTab();
  }
}
window.updatePostDataItemX = updatePostDataItemX;

function togglePostDataItemEnabled(itemId, checked) {
  const it = POST_DATA_STATE.items.find(x => x.id === itemId);
  if (it) {
    it.enabled = Boolean(checked);
    renderPostDataTab();
  }
}
window.togglePostDataItemEnabled = togglePostDataItemEnabled;

function removePostDataItem(itemId) {
  POST_DATA_STATE.items = POST_DATA_STATE.items.filter(x => x.id !== itemId);
  renderPostDataTab();
}
window.removePostDataItem = removePostDataItem;

function addPostDataCustomBondPair() {
  const aEl = document.getElementById("pd-custom-atom-a");
  const bEl = document.getElementById("pd-custom-atom-b");
  const res = POST_DATA_STATE.lastResult;
  if (!aEl || !bEl || !res) return;
  const aIdx = parseInt(aEl.value, 10), bIdx = parseInt(bEl.value, 10);
  if (!isFinite(aIdx) || !isFinite(bIdx) || aIdx === bIdx) {
    if (typeof showToast === "function") showToast("Select two distinct atoms to track their 3D bond distance.", "warning");
    return;
  }
  const atoms = res.refItem.crystal.atoms;
  const lbl = `${atoms[aIdx]?.label || "A"}–${atoms[bIdx]?.label || "B"}`;
  POST_DATA_STATE.customPairs.push({ aIdx, bIdx, label: lbl });
  const modeEl = document.getElementById("pd-measure-mode");
  if (modeEl) modeEl.value = "bonds";
  renderPostDataTab();
  if (typeof showToast === "function") showToast(`Added custom bond pair ${lbl}!`, "success");
}
window.addPostDataCustomBondPair = addPostDataCustomBondPair;

function _pdComputeCommonFolderPath(items) {
  const dirs = (items || [])
    .map(it => {
      const rp = String(it.relPath || "").replace(/\\/g, "/").trim();
      return rp.includes("/") ? rp.slice(0, rp.lastIndexOf("/")) : "";
    })
    .filter(Boolean);
  if (!dirs.length) return "";
  const segLists = dirs.map(d => d.split("/"));
  const common = [];
  const minLen = Math.min(...segLists.map(s => s.length));
  for (let i = 0; i < minLen; i++) {
    const token = segLists[0][i];
    if (segLists.every(s => s[i] === token)) common.push(token);
    else break;
  }
  return common.length ? common.join(" / ") : dirs[0].replace(/\//g, " / ");
}

function _pdRenderActiveWorkspaceSidebar(res) {
  const box = document.getElementById("pd-active-workspace");
  const hints = document.getElementById("pd-fmt-hints");
  if (!box) return;
  const items = POST_DATA_STATE.items || [];
  if (!items.length || !res) {
    box.style.display = "none";
    box.innerHTML = "";
    if (hints) hints.style.display = "flex";
    return;
  }
  if (hints) hints.style.display = "none";
  box.style.display = "flex";

  const activeCount = items.filter(it => it.enabled).length;
  const formulaHtml = escapeHtml(res.refItem.crystal.formula || "Crystal").replace(/([A-Za-z\)])(\d+)/g, "$1<sub>$2</sub>");
  const folderPath = _pdComputeCommonFolderPath(items);
  const pathDisplay = folderPath || `Local Files (${items.length})`;
  const pathIcon = folderPath ? "📁" : "📄";
  const fmts = [...new Set(items.map(it => it.format || "CIF"))].join("/");
  const layerSummary = res.refLayers ? `${res.refLayers.layers.length} layers (${res.refLayers.layers.map(l => l.elLabel).join("–")})` : `${res.refItem.crystal.natoms} atoms`;

  const rowsHtml = items.map(it => {
    const isRef = res.refItem && res.refItem.id === it.id;
    const xDisp = Number.isFinite(it.xVal) ? Number((it.xVal * (res.opts?.xScale || 1)).toPrecision(5)) : it.xVal;
    const tip = it.relPath && it.relPath !== it.filename ? it.relPath : it.filename;
    return `
      <div class="pd-ws-struct-row ${isRef ? "is-ref" : ""} ${it.enabled ? "" : "is-off"}" title="${escapeHtml(tip)}">
        <input type="checkbox" ${it.enabled ? "checked" : ""} onchange="togglePostDataItemEnabled('${escapeHtml(it.id)}', this.checked)" title="Include/exclude from plot" />
        <span class="pd-ws-struct-name">${escapeHtml(it.filename)}</span>
        ${isRef ? `<span class="pd-ws-ref-pill">Ref</span>` : ""}
        <span class="pd-ws-x-pill">X=${xDisp}</span>
        <button type="button" class="pd-ws-del-btn" onclick="removePostDataItem('${escapeHtml(it.id)}')" title="Remove structure">×</button>
      </div>`;
  }).join("");

  box.innerHTML = `
    <div class="pd-ws-head">
      <div class="pd-ws-title-wrap" title="${escapeHtml(res.refItem.crystal.formula || "Crystal")}">
        <span class="pd-ws-dot" style="background:#0d9488;"></span>
        <span class="pd-ws-title">${formulaHtml}</span>
      </div>
      <span class="pd-ws-badge pd-ws-badge-teal">${activeCount}/${items.length} on</span>
    </div>
    <div class="pd-ws-seed-row">
      <span title="${escapeHtml(res.refItem.filename)}"><strong>Ref:</strong> ${escapeHtml(res.refItem.filename)}</span>
    </div>
    <div class="pd-ws-path" title="${escapeHtml(pathDisplay)}">
      <span class="pd-ws-path-ic">${pathIcon}</span>
      <span class="pd-ws-path-txt">${escapeHtml(pathDisplay)}</span>
    </div>
    <div class="pd-ws-meta">${escapeHtml(layerSummary)} • ${escapeHtml(fmts)}</div>
    <details class="pd-ws-list-det">
      <summary class="pd-ws-list-sum">📦 Loaded Structures (${items.length}) <span>▾</span></summary>
      <div class="pd-ws-list">${rowsHtml}</div>
    </details>
  `;
}

function renderPostDataTab() {
  // Populate Reference Structure selector cleanly before computing
  const refSel = document.getElementById("pd-ref-select");
  if (refSel) {
    const prev = refSel.value || "auto";
    const scale = parseFloat(document.getElementById("pd-x-scale")?.value) || 1.0;
    const opts = [`<option value="auto">Auto (X ≈ 0)</option>`];
    [...POST_DATA_STATE.items].sort((a, b) => a.xVal - b.xVal).forEach(it => {
      opts.push(`<option value="${escapeHtml(it.id)}">${escapeHtml(it.filename)} (X=${(it.xVal * scale).toFixed(3).replace(/\.?0+$/, "") || "0"})</option>`);
    });
    refSel.innerHTML = opts.join("");
    refSel.value = (prev === "auto" || POST_DATA_STATE.items.some(it => it.id === prev)) ? prev : "auto";
  }

  const res = computePostDataAnalysis();
  POST_DATA_STATE.lastResult = res;
  _pdRenderActiveWorkspaceSidebar(res);

  // Toggle Custom Layer-Pair Bar (in Interlayer mode with >= 3 layers) & Custom Bond Bar (in Bonds mode)
  const customLayerWrap = document.getElementById("pd-custom-layer-row");
  if (customLayerWrap) {
    const showLay = res && res.opts.measureMode === "interlayer" && res.refLayers && res.refLayers.layers.length >= 3;
    customLayerWrap.style.display = showLay ? "flex" : "none";
    if (showLay) {
      const aSel = document.getElementById("pd-custom-layer-a");
      const bSel = document.getElementById("pd-custom-layer-b");
      const sig = `${res.refItem.id}_${res.refLayers.layers.map(l => l.elLabel).join("-")}_${res.opts.order}`;
      if (aSel && bSel && aSel.dataset.layerSig !== sig) {
        const layOpts = res.refLayers.layers.map((L, idx) =>
          `<option value="${idx}">L${idx + 1}: ${escapeHtml(L.elLabel)} (${L.meanH.toFixed(2)} Å)</option>`
        ).join("");
        aSel.innerHTML = layOpts;
        bSel.innerHTML = layOpts;
        aSel.selectedIndex = 0;
        bSel.selectedIndex = res.refLayers.layers.length - 1;
        aSel.dataset.layerSig = sig;
      }
      const outerBtn = document.getElementById("pd-outer-layer-btn");
      if (outerBtn) {
        const lFirst = res.refLayers.layers[0];
        const lLast = res.refLayers.layers[res.refLayers.layers.length - 1];
        outerBtn.textContent = `➕ ${lFirst.elLabel}–${lLast.elLabel} (L1–L${res.refLayers.layers.length})`;
      }
    }
  }

  const customBondWrap = document.getElementById("pd-custom-bond-row");
  if (customBondWrap) {
    const showBond = res && res.opts.measureMode === "bonds";
    customBondWrap.style.display = showBond ? "flex" : "none";
    if (showBond) {
      const aSel = document.getElementById("pd-custom-atom-a");
      const bSel = document.getElementById("pd-custom-atom-b");
      if (aSel && bSel && aSel.dataset.refId !== res.refItem.id) {
        const atomOpts = res.refItem.crystal.atoms.map((at, idx) =>
          `<option value="${idx}">${escapeHtml(at.label || at.element + (idx + 1))} (${escapeHtml(at.element)}, z=${at.z.toFixed(3)})</option>`
        ).join("");
        aSel.innerHTML = atomOpts;
        bSel.innerHTML = atomOpts;
        if (res.refItem.crystal.atoms.length > 1) bSel.selectedIndex = 1;
        aSel.dataset.refId = res.refItem.id;
      }
    }
  }

  // Reset hover readout text cleanly when metric/dataset changes so units never go stale
  const readoutEl = document.getElementById("post-data-plot-readout");
  if (readoutEl) {
    readoutEl.textContent = res ? "Hover over the plot to inspect exact values per structure." : "Load crystal structures to begin analysis.";
  }

  // 1) Top KPI Summary Strip
  const strip = document.getElementById("post-data-summary-strip");
  if (strip) {
    if (!res) {
      strip.innerHTML = `<span>Upload multiple optimized crystal structures (<code>*.cif</code>, <code>*.cell</code>, Materials Studio <code>*.xsd</code> / <code>*.msi</code> / <code>*.car</code>, <code>*.castep</code>, <code>POSCAR</code>, <code>*.xyz</code>) to automatically cluster atomic layers, track interlayer spacings <strong>d<sub>1</sub>, d<sub>2</sub>, …, d<sub>n</sub></strong> &amp; 3D bond distances, and generate publication-ready figures &amp; tables.</span>`;
    } else {
      const topMover = [...res.seriesStats].sort((a, b) => b.maxAbsDel - a.maxAbsDel)[0];
      const fmts = [...new Set(POST_DATA_STATE.items.filter(i => i.enabled).map(i => i.format || "CIF"))].join("/");
      strip.innerHTML = `
        <span><strong>System:</strong> ${escapeHtml(res.refItem.crystal.formula)} (${res.refItem.crystal.natoms} atoms/cell)</span>
        <span style="color:#0369a1;"><strong>Structures:</strong> ${res.rows.length} (${escapeHtml(fmts)} • X ∈ [${res.xMin}, ${res.xMax}])</span>
        <span style="color:#0f766e;"><strong>Ref (X<sub>0</sub>):</strong> ${escapeHtml(res.refItem.filename)} (X = ${res.refItem.xPlot})</span>
        <span style="color:#4f46e5;"><strong>Layers:</strong> ${res.refLayers.layers.length} (${res.refLayers.layers.map(l => l.elLabel).join("–")}) • D<sub>tot</sub> = ${res.refLayers.totalThicknessA.toFixed(3)} Å</span>
        ${topMover ? `<span style="color:#b45309;"><strong>Max Shift:</strong> ${escapeHtml(topMover.shortLabel)} (${escapeHtml(topMover.pairName)}) |Δ|<sub>max</sub> = ${topMover.maxAbsDel.toFixed(4)} Å</span>` : ""}
      `;
    }
  }

  // 2) Series Toggle Chips (Quick Show/Hide d1..dN + Removable Custom Layer Pairs!)
  const chipsEl = document.getElementById("post-data-series-chips");
  if (chipsEl) {
    if (!res || !res.seriesStats.length) {
      chipsEl.innerHTML = "";
    } else {
      chipsEl.innerHTML = `<span style="font-size:11px; font-weight:700; color:#475569; margin-right:4px;">Curves:</span>` +
        res.seriesStats.map(sd => {
          const off = POST_DATA_STATE.hiddenSeries.has(sd.id);
          const rmSpan = sd.kind === "custom_layer"
            ? `<span onclick="removePostDataCustomLayerPair(${sd.idxA}, ${sd.idxB}, event)" title="Remove custom layer pair" style="margin-left:5px; padding:0 3px; border-radius:3px; color:#dc2626; font-weight:900;">×</span>`
            : "";
          return `<button type="button" class="castep-preset-chip" onclick="togglePostDataSeries('${escapeHtml(sd.id)}')" style="border-color:${off ? "#cbd5e1" : sd.color}; color:${off ? "#94a3b8" : sd.color}; background:${off ? "#f8fafc" : "#ffffff"}; font-weight:700; opacity:${off ? 0.55 : 1};" title="Click to toggle ${escapeHtml(sd.fullLabel)} (d₀ = ${sd.refVal.toFixed(4)} Å)">
            <span style="display:inline-block; width:8px; height:8px; border-radius:50%; background:${sd.color}; margin-right:4px;"></span>${escapeHtml(sd.shortLabel)} (${escapeHtml(sd.pairName)})${rmSpan}
          </button>`;
        }).join("");
    }
  }

  // 3) Sync Trajectory Player Bar & Render Publication Dual Canvas
  syncPostDataPlayerUI(res);
  drawPostDataCanvas(res);

  // 4) Render Table 1: Complete Measured Data Table (drag-drop reorderable + auto-sort + inline X editor)
  _pdSyncSortButtonsUI();
  const thead = document.getElementById("post-data-table-head");
  const tbody = document.getElementById("post-data-table-body");
  const cntBadge = document.getElementById("post-data-rows-count");
  if (cntBadge) cntBadge.textContent = `${POST_DATA_STATE.items.length} structures`;
  if (thead && tbody) {
    if (!res) {
      thead.innerHTML = `<tr><th style="width:26px;"></th><th>On</th><th>Structure File</th><th>X Value</th><th>Interlayer Distances (Å)</th></tr>`;
      tbody.innerHTML = `<tr><td colspan="5" style="text-align:center; padding:18px; color:#64748b;">No structure files loaded yet. Drop or add <code>*.cif</code>, <code>*.cell</code>, <code>*.xsd</code>, <code>*.castep</code>, <code>*.msi</code>, <code>*.car</code>, or <code>POSCAR</code> files from the left panel.</td></tr>`;
    } else {
      const mMode = res.opts.metricMode;
      const unitLbl = mMode === "pct" ? "%" : "Å";
      const prefix = mMode === "abs" ? "" : (mMode === "pct" ? "Δ% " : "Δ");
      const orderedItems = POST_DATA_STATE.items;
      const rowById = new Map(res.rows.map(r => [r.id, r]));

      thead.innerHTML = `<tr>
        <th style="width:26px; text-align:center;" title="Drag rows vertically to reorder">⋮⋮</th>
        <th style="width:32px; text-align:center;">On</th>
        <th>Structure File</th>
        <th style="width:94px;">X Value</th>
        ${res.seriesStats.map(sd => `<th style="color:${sd.color};">${prefix}${escapeHtml(sd.shortLabel)}<br/><span style="font-size:9.5px; font-weight:600; color:#64748b;">${escapeHtml(sd.pairName)} (${unitLbl})</span></th>`).join("")}
        <th>D<sub>tot</sub> (Å)</th>
        <th>a / c (Å)</th>
        <th style="width:30px;"></th>
      </tr>`;

      const fmtBadgeStyle = {
        CIF: "background:#e0f2fe; color:#0369a1;",
        CELL: "background:#fef3c7; color:#b45309;",
        XSD: "background:#ede9fe; color:#6d28d9;",
        CASTEP: "background:#dcfce7; color:#15803d;",
        MSI: "background:#fae8ff; color:#a21caf;",
        CAR: "background:#fce7f3; color:#be185d;",
        VASP: "background:#e2e8f0; color:#334155;",
        XYZ: "background:#f1f5f9; color:#475569;"
      };

      tbody.innerHTML = orderedItems.map((it, idx) => {
        const r = rowById.get(it.id);
        const fmt = it.format || "CIF";
        const fmtTag = `<span class="pd-fmt-badge" style="${fmtBadgeStyle[fmt] || "background:#f1f5f9; color:#334155;"}">${escapeHtml(fmt)}</span>`;
        const refTag = r?.isRef ? `<span class="badge badge-blue" style="font-size:9px; margin-left:4px;">Ref</span>` : "";
        const rowIdxInRes = r ? res.rows.indexOf(r) : -1;
        const isActFrame = rowIdxInRes >= 0 && rowIdxInRes === POST_DATA_STATE.activeFrameIdx;
        const rowBg = isActFrame
          ? "background:#fdf3dc; font-weight:700;"
          : (r?.isRef ? "background:#eff6ff; font-weight:700;" : (!it.enabled ? "opacity:0.45; background:#f8fafc;" : ""));
        const cells = res.seriesStats.map(sd => {
          if (!r) return `<td style="color:#94a3b8;">—</td>`;
          const v = mMode === "abs" ? r.absVals[sd.id] : (mMode === "pct" ? r.pctVals[sd.id] : r.deltaVals[sd.id]);
          if (!isFinite(v)) return `<td>—</td>`;
          const txt = (mMode !== "abs" && v > 1e-7 ? "+" : "") + v.toFixed(mMode === "pct" ? 3 : 4);
          return `<td style="font-family:monospace; color:${sd.color}; font-weight:600;">${txt}</td>`;
        }).join("");
        return `<tr draggable="true" data-pd-idx="${idx}" data-pd-row-idx="${rowIdxInRes}" class="${isActFrame ? "sv-row-active" : ""}" style="cursor:pointer; ${rowBg}"
          onclick="${rowIdxInRes >= 0 ? `setPostDataActiveFrame(${rowIdxInRes})` : ""}"
          ondragstart="_pdRowDragStart(event, ${idx})"
          ondragover="_pdRowDragOver(event, ${idx})"
          ondragleave="_pdRowDragLeave(event)"
          ondrop="_pdRowDrop(event, ${idx})"
          ondragend="_pdRowDragEnd(event)">
          <td class="pd-drag-handle" onclick="event.stopPropagation()" title="Drag row up or down to reorder">⋮⋮</td>
          <td style="text-align:center;" onclick="event.stopPropagation()"><input type="checkbox" ${it.enabled ? "checked" : ""} onchange="togglePostDataItemEnabled('${escapeHtml(it.id)}', this.checked)" /></td>
          <td style="font-weight:700; white-space:nowrap;">${fmtTag}${escapeHtml(it.filename)}${refTag}</td>
          <td onclick="event.stopPropagation()"><input type="number" step="any" value="${it.xVal}" class="castep-input-sm" style="width:76px; font-family:monospace;" onchange="updatePostDataItemX('${escapeHtml(it.id)}', this.value)" title="Edit parameter X value for this structure" /></td>
          ${cells}
          <td style="font-family:monospace;">${r && isFinite(r.totalThicknessA) ? r.totalThicknessA.toFixed(4) : "—"}</td>
          <td style="font-family:monospace; font-size:10.5px; color:#475569;">${it.crystal.a.toFixed(3)} / ${it.crystal.c.toFixed(2)}</td>
          <td onclick="event.stopPropagation()"><button type="button" class="castep-preset-chip" style="padding:1px 6px; color:#dc2626;" onclick="removePostDataItem('${escapeHtml(it.id)}')" title="Remove structure">×</button></td>
        </tr>`;
      }).join("");
    }
  }

  // 5) Render Table 2: Atomic Layer Definitions, Linear Slope & Active Curve Fit Summary
  const sumTbody = document.getElementById("post-data-summary-tbody");
  if (sumTbody) {
    if (!res || !res.seriesStats.length) {
      sumTbody.innerHTML = `<tr><td colspan="8" style="text-align:center; padding:14px; color:#64748b;">Load crystal structures to inspect atomic layer definitions, linear slopes, and curve fits.</td></tr>`;
    } else {
      const activeFit = res.opts.fitMode || "connect";
      const useCurveR2 = /^poly[1-4]$/.test(activeFit) || activeFit === "smooth";
      sumTbody.innerHTML = res.seriesStats.map(sd => {
        const cf = sd.curveFit || {};
        const r2Disp = (useCurveR2 && isFinite(cf.r2)) ? cf.r2 : sd.r2;
        const eqDisp = cf.eqText || "Point-to-point";
        const customBadge = sd.kind === "custom_layer" ? ` <span class="pd-fmt-badge" style="background:#fef3c7; color:#b45309; margin-left:4px;">Custom</span>` : "";
        return `<tr>
          <td style="font-weight:800; color:${sd.color}; white-space:nowrap;"><span style="display:inline-block; width:8px; height:8px; border-radius:50%; background:${sd.color}; margin-right:5px;"></span>${escapeHtml(sd.shortLabel)}${customBadge}</td>
          <td style="font-weight:700; white-space:nowrap;">${escapeHtml(sd.pairName)}</td>
          <td style="font-family:monospace; font-weight:700;">${isFinite(sd.refVal) ? sd.refVal.toFixed(4) : "—"}</td>
          <td style="font-family:monospace;">${sd.minDel >= 0 ? "+" : ""}${sd.minDel.toFixed(4)}</td>
          <td style="font-family:monospace;">${sd.maxDel >= 0 ? "+" : ""}${sd.maxDel.toFixed(4)}</td>
          <td style="font-family:monospace; font-weight:700; color:#0369a1;">${sd.slope >= 0 ? "+" : ""}${sd.slope.toFixed(5)}</td>
          <td style="font-family:monospace; font-size:11px; color:#334155;">${escapeHtml(eqDisp)}</td>
          <td style="font-family:monospace; font-weight:700; color:${r2Disp >= 0.98 ? "#047857" : "#64748b"};">${isFinite(r2Disp) ? r2Disp.toFixed(4) : "—"}</td>
        </tr>`;
      }).join("");
    }
  }
}
window.renderPostDataTab = renderPostDataTab;

// ---------------- Publication Exports (Copy HD, Copy TSV, PNG, CSV, Multi-Tab Excel) ----------------

function buildPostDataExportTables() {
  const res = POST_DATA_STATE.lastResult;
  if (!res || !res.rows.length) return null;
  const xCol = res.opts.xAxisLabel.replace(/[^A-Za-z0-9_()/% .-]/g, "").trim() || "X_Param";
  const sIds = res.seriesStats;

  const deltaHeaders = ["CIF_File", xCol, ...sIds.map(s => `Delta_${s.shortLabel}_${s.pairName}_A`), "Delta_Dtot_A"];
  const deltaRows = res.rows.map(r => [
    r.filename, Number(r.xPlot.toFixed(6)),
    ...sIds.map(s => isFinite(r.deltaVals[s.id]) ? Number(r.deltaVals[s.id].toFixed(6)) : ""),
    isFinite(r.deltaThicknessA) ? Number(r.deltaThicknessA.toFixed(6)) : ""
  ]);

  const absHeaders = ["CIF_File", xCol, ...sIds.map(s => `${s.shortLabel}_${s.pairName}_A`), "Total_Thickness_A", "Lattice_a_A", "Lattice_b_A", "Lattice_c_A"];
  const absRows = res.rows.map(r => [
    r.filename, Number(r.xPlot.toFixed(6)),
    ...sIds.map(s => isFinite(r.absVals[s.id]) ? Number(r.absVals[s.id].toFixed(6)) : ""),
    isFinite(r.totalThicknessA) ? Number(r.totalThicknessA.toFixed(6)) : "",
    Number(r.a.toFixed(5)), Number(r.b.toFixed(5)), Number(r.c.toFixed(5))
  ]);

  const pctHeaders = ["CIF_File", xCol, ...sIds.map(s => `Pct_${s.shortLabel}_${s.pairName}`)];
  const pctRows = res.rows.map(r => [
    r.filename, Number(r.xPlot.toFixed(6)),
    ...sIds.map(s => isFinite(r.pctVals[s.id]) ? Number(r.pctVals[s.id].toFixed(4)) : "")
  ]);

  const summaryHeaders = ["Series", "Atomic_Pair", "Ref_d0_A", "Min_Delta_A", "Max_Delta_A", "Linear_Slope_A_per_X", "Active_Fit_Model", "Fit_R2"];
  const summaryRows = sIds.map(s => {
    const cf = s.curveFit || {};
    const r2Val = isFinite(cf.r2) ? cf.r2 : s.r2;
    return [
      s.shortLabel, s.pairName,
      Number(s.refVal.toFixed(6)), Number(s.minDel.toFixed(6)), Number(s.maxDel.toFixed(6)),
      Number(s.slope.toFixed(6)), cf.eqText || "Point-to-point", Number((isFinite(r2Val) ? r2Val : 0).toFixed(5))
    ];
  });

  // Also build dense Fitted Curve sheet when a Fit / Spline / Smooth curve is active!
  const fitMode = res.opts.fitMode || "connect";
  const hasFitCurve = fitMode !== "connect" && fitMode !== "scatter";
  let fitSheet = null;
  if (hasFitCurve) {
    const visibleAll = sIds.filter(sd => sd.curveFit && sd.curveFit.pts && sd.curveFit.pts.length >= 2);
    if (visibleAll.length) {
      const unitLbl = res.opts.metricMode === "pct" ? "%" : "Å";
      const fitLbl = visibleAll[0].curveFit.label || fitMode;
      const nFit = visibleAll[0].curveFit.pts.length;
      const fitHeaders = [
        `X_fit (${xCol})`,
        ...visibleAll.map(s => {
          const r2Str = isFinite(s.curveFit.r2) ? ` | R2=${s.curveFit.r2.toFixed(4)}` : "";
          return `${s.shortLabel}_${s.pairName}_Fit_${fitLbl} (${unitLbl}${r2Str})`;
        })
      ];
      const fitRows = [];
      for (let i = 0; i < nFit; i++) {
        const xVal = visibleAll[0].curveFit.pts[i][0];
        fitRows.push([
          Number(xVal.toFixed(6)),
          ...visibleAll.map(s => {
            const pt = s.curveFit.pts[i];
            return (pt && isFinite(pt[1])) ? Number(pt[1].toFixed(6)) : "";
          })
        ]);
      }
      fitSheet = { name: `Fitted_Curves_${fitLbl.replace(/\s+/g, "")}`, headers: fitHeaders, rows: fitRows };
    }
  }

  const seed = String(res.refItem.crystal.formula || "Crystal").replace(/[^A-Za-z0-9_-]/g, "_");
  return {
    seed,
    deltaSheet: { name: "Delta_d_vs_X", headers: deltaHeaders, rows: deltaRows },
    absSheet: { name: "Absolute_d_vs_X", headers: absHeaders, rows: absRows },
    pctSheet: { name: "Relative_Pct_vs_X", headers: pctHeaders, rows: pctRows },
    summarySheet: { name: "Layer_Slopes_Summary", headers: summaryHeaders, rows: summaryRows },
    fitSheet
  };
}
window.buildPostDataExportTables = buildPostDataExportTables;

function buildPostDataPlotClipboardTable(res) {
  if (!res || !res.rows || !res.rows.length) return null;
  const metric = res.opts.metricMode || "delta";
  const fitMode = res.opts.fitMode || "connect";
  const isBond = res.opts.measureMode === "bonds";
  const unit = metric === "pct" ? "%" : "Å";
  const metricTag = metric === "abs" ? "d" : (metric === "pct" ? "Δd/d0" : "Δd");
  const visible = res.seriesStats.filter(sd => !POST_DATA_STATE.hiddenSeries.has(sd.id));
  if (!visible.length) return null;

  const hasFit = fitMode !== "connect" && fitMode !== "scatter" &&
    visible.some(sd => sd.curveFit && sd.curveFit.pts && sd.curveFit.pts.length >= 2);
  const xLabel = res.opts.xAxisLabel || "X";
  const seriesName = (sd) => (res.opts.showPairLegend || isBond || sd.kind === "custom_layer") ? sd.fullLabel : `${sd.shortLabel} (${sd.pairName})`;

  const rawHeaders = [
    xLabel,
    ...visible.map(sd => `${seriesName(sd)} [${metricTag}, ${unit}]`)
  ];

  if (!hasFit) {
    const rows = res.rows.map(r => [
      Number(r.xPlot.toFixed(6)),
      ...visible.map(sd => {
        const v = metric === "abs" ? r.absVals[sd.id] : (metric === "pct" ? r.pctVals[sd.id] : r.deltaVals[sd.id]);
        return isFinite(v) ? Number(v.toFixed(6)) : "";
      })
    ]);
    return {
      title: isBond ? "Bond Distances vs. Parameter" : "Interlayer Distances vs. Parameter",
      headers: rawHeaders,
      rows
    };
  }

  // Side-by-side OriginPro-ready table: Raw DFT Scatter Data (left) + Dense Smooth Fitted Curves (right)!
  const fitRef = visible.find(sd => sd.curveFit && sd.curveFit.pts && sd.curveFit.pts.length >= 2);
  const fitLabel = fitRef?.curveFit?.label || fitMode;
  const nFit = fitRef ? fitRef.curveFit.pts.length : 0;
  const nRows = Math.max(res.rows.length, nFit);

  const fitHeaders = [
    `X_fit (${fitLabel})`,
    ...visible.map(sd => {
      const cf = sd.curveFit || {};
      const eqNote = (cf.eqText && cf.eqText !== "Point-to-point") ? ` | ${cf.eqText}` : "";
      const r2Note = isFinite(cf.r2) ? ` (R²=${cf.r2.toFixed(4)})` : "";
      return `${sd.shortLabel} Fit [${fitLabel}${r2Note}${eqNote}]`;
    })
  ];

  const headers = [...rawHeaders, ...fitHeaders];
  const rows = [];
  for (let i = 0; i < nRows; i++) {
    const r = res.rows[i];
    const leftCols = r
      ? [
          Number(r.xPlot.toFixed(6)),
          ...visible.map(sd => {
            const v = metric === "abs" ? r.absVals[sd.id] : (metric === "pct" ? r.pctVals[sd.id] : r.deltaVals[sd.id]);
            return isFinite(v) ? Number(v.toFixed(6)) : "";
          })
        ]
      : new Array(rawHeaders.length).fill("");

    const rightCols = (i < nFit && fitRef)
      ? [
          Number(fitRef.curveFit.pts[i][0].toFixed(6)),
          ...visible.map(sd => {
            const pt = sd.curveFit?.pts?.[i];
            return (pt && isFinite(pt[1])) ? Number(pt[1].toFixed(6)) : "";
          })
        ]
      : new Array(fitHeaders.length).fill("");

    rows.push([...leftCols, ...rightCols]);
  }

  return {
    title: `${isBond ? "Bond" : "Interlayer"} Plot Data + ${fitLabel} Curves`,
    headers,
    rows
  };
}
window.buildPostDataPlotClipboardTable = buildPostDataPlotClipboardTable;

async function copyPostDataTSV() {
  const res = POST_DATA_STATE.lastResult;
  if (!res) {
    if (typeof showToast === "function") showToast("No Post-Data results to copy.", "warning");
    return;
  }
  const tbl = buildPostDataPlotClipboardTable(res);
  if (!tbl || !tbl.rows.length) {
    if (typeof showToast === "function") showToast("No Post-Data results to copy.", "warning");
    return;
  }
  const tsv = [tbl.headers.join("\t"), ...tbl.rows.map(r => r.join("\t"))].join("\n");
  try {
    await navigator.clipboard.writeText(tsv);
    if (typeof showToast === "function") showToast(`Copied ${tbl.title} (${tbl.rows.length} rows × ${tbl.headers.length} cols, TSV) — paste directly into OriginPro / Excel!`, "success");
  } catch (_) {
    if (typeof showToast === "function") showToast("Clipboard blocked — use CSV or Excel export instead.", "warning");
  }
}
window.copyPostDataTSV = copyPostDataTSV;

function exportPostDataCSV() {
  const pkg = buildPostDataExportTables();
  const res = POST_DATA_STATE.lastResult;
  if (!pkg || !res) {
    if (typeof showToast === "function") showToast("No Post-Data results to export.", "warning");
    return;
  }
  const fitActive = res.opts.fitMode && res.opts.fitMode !== "connect" && res.opts.fitMode !== "scatter";
  const plotTbl = fitActive ? buildPostDataPlotClipboardTable(res) : null;
  const sheet = res.opts.metricMode === "abs" ? pkg.absSheet : (res.opts.metricMode === "pct" ? pkg.pctSheet : pkg.deltaSheet);
  const headers = plotTbl ? plotTbl.headers : sheet.headers;
  const rows = plotTbl ? plotTbl.rows : sheet.rows;
  const csv = (typeof buildCsvString === "function")
    ? buildCsvString(headers, rows)
    : [headers.join(","), ...rows.map(r => r.join(","))].join("\n");
  const fname = `${pkg.seed}_${sheet.name}${fitActive ? "_" + res.opts.fitMode : ""}.csv`;
  triggerBlobDownload(new Blob([csv], { type: "text/csv;charset=utf-8" }), fname);
  if (typeof showToast === "function") showToast(`Exported ${fname} (${rows.length} rows × ${headers.length} cols)!`, "success");
}
window.exportPostDataCSV = exportPostDataCSV;

function exportPostDataXLSX() {
  const pkg = buildPostDataExportTables();
  if (!pkg || typeof buildXlsxBlob !== "function") {
    if (typeof showToast === "function") showToast("No Post-Data results to export.", "warning");
    return;
  }
  const sheets = [pkg.deltaSheet, pkg.absSheet, pkg.pctSheet, pkg.summarySheet];
  if (pkg.fitSheet) sheets.push(pkg.fitSheet);
  const blob = buildXlsxBlob(sheets);
  const fname = `${pkg.seed}_PostData_Interlayer_Distances.xlsx`;
  triggerBlobDownload(blob, fname);
  if (typeof showToast === "function") {
    showToast(`Exported multi-tab Excel workbook ${fname} (${sheets.map(s => s.name).join(" | ")})!`, "success");
  }
}
window.exportPostDataXLSX = exportPostDataXLSX;

async function copyPostDataHD(subPanelKey = null) {
  const res = POST_DATA_STATE.lastResult;
  if (!res) {
    if (typeof showToast === "function") showToast("No Post-Data figure to copy yet.", "warning");
    return;
  }
  const st = (typeof getCastepPlotStyle === "function") ? getCastepPlotStyle() : { exportScale: 4 };
  const scale = Number(st.exportScale || 4);
  window._castepRenderDprOverride = scale;
  drawPostDataCanvas(res);
  try {
    if (typeof copyCastepCanvasHD === "function") {
      await copyCastepCanvasHD("post-data-main-canvas", "Post-Data Interlayer Distance Plot", subPanelKey);
    }
  } finally {
    window._castepRenderDprOverride = null;
    drawPostDataCanvas(res);
  }
}
window.copyPostDataHD = copyPostDataHD;

async function exportPostDataPNG(subPanelKey = null) {
  const res = POST_DATA_STATE.lastResult;
  if (!res) {
    if (typeof showToast === "function") showToast("No Post-Data figure to export yet.", "warning");
    return;
  }
  const st = (typeof getCastepPlotStyle === "function") ? getCastepPlotStyle() : { exportScale: 4 };
  const scale = Number(st.exportScale || 4);
  const seed = String(res.refItem?.crystal?.formula || "Crystal").replace(/[^A-Za-z0-9_-]/g, "_");
  const modeTag = res.opts.measureMode === "bonds" ? "Bonds" : "Interlayer";
  window._castepRenderDprOverride = scale;
  drawPostDataCanvas(res);
  try {
    if (typeof exportCastepCanvasPNG === "function") {
      await exportCastepCanvasPNG("post-data-main-canvas", `${seed}_PostData_${modeTag}.png`, subPanelKey);
    }
  } finally {
    window._castepRenderDprOverride = null;
    drawPostDataCanvas(res);
  }
}
window.exportPostDataPNG = exportPostDataPNG;

window.addEventListener("resize", () => {
  const pane = document.getElementById("tab-post-data");
  if (pane && pane.classList.contains("active") && POST_DATA_STATE.lastResult) {
    drawPostDataCanvas(POST_DATA_STATE.lastResult);
  }
});

// ============================================================================
// SHARED ZERO-DEPENDENCY FULL HD ADAPTIVE GIF89a & VIDEO (.mp4/.webm) EXPORTER (v210)
// Used by both Tab 1 (Atomic Structure Trajectory) & Tab 3 (Band Structure Sweep)
// Features:
//  - Per-animation 256-color Adaptive Palette (preserves crisp anti-aliased serif
//    typography + exact vibrant scientific curve/sphere RGB shades — zero 216-cube shift!)
//  - 6-bit (64x64x64) lazy RGB LUT + pure-white/black fast path
//  - Streaming single-frame LZW encoding (low RAM even at 2.0x Full HD / 3.0x 3K!)
// ============================================================================
window.PostDataMediaExporter = (function () {
  "use strict";

  function _accumulateHistogram(rgba, cnt, sumR, sumG, sumB) {
    for (let p = 0, len = rgba.length; p < len; p += 4) {
      const r = rgba[p], g = rgba[p + 1], b = rgba[p + 2];
      const k = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
      cnt[k]++;
      sumR[k] += r;
      sumG[k] += g;
      sumB[k] += b;
    }
  }

  function _buildAdaptivePaletteFromHistogram(cnt, sumR, sumG, sumB) {
    const buckets = [];
    for (let k = 0; k < 32768; k++) {
      const c = cnt[k];
      if (!c) continue;
      const r = Math.round(sumR[k] / c);
      const g = Math.round(sumG[k] / c);
      const b = Math.round(sumB[k] / c);
      const maxC = r > g ? (r > b ? r : b) : (g > b ? g : b);
      const minC = r < g ? (r < b ? r : b) : (g < b ? g : b);
      const sat = maxC > 0 ? (maxC - minC) / maxC : 0;
      buckets.push({ r, g, b, c, sat });
    }

    const pal = new Uint8Array(256 * 3);
    let palLen = 0;
    const addColor = (r, g, b, minSqDist = 0) => {
      if (palLen >= 256) return false;
      if (minSqDist > 0) {
        for (let i = 0; i < palLen; i++) {
          const dr = r - pal[i * 3];
          const dg = g - pal[i * 3 + 1];
          const db = b - pal[i * 3 + 2];
          if (dr * dr + dg * dg + db * db < minSqDist) return false;
        }
      }
      pal[palLen * 3] = r;
      pal[palLen * 3 + 1] = g;
      pal[palLen * 3 + 2] = b;
      palLen++;
      return true;
    };

    // Pin pure white (slot 0), pure black (slot 1), and 12 crisp serif AA neutral grays
    addColor(255, 255, 255, 0);
    addColor(0, 0, 0, 0);
    const aaGrays = [22, 44, 66, 88, 110, 132, 154, 176, 198, 218, 234, 246];
    for (let i = 0; i < aaGrays.length; i++) addColor(aaGrays[i], aaGrays[i], aaGrays[i], 0);

    // Phase A: Top most frequent distinct RGB centroids (panels, gridlines, muted tones, major series)
    const byFreq = [...buckets].sort((a, b) => b.c - a.c);
    for (let i = 0; i < byFreq.length && palLen < 120; i++) {
      const bk = byFreq[i];
      addColor(bk.r, bk.g, bk.b, 64);
    }

    // Phase B: Chromatic & vibrant shades weighted by saturation so thin curves & 3D glossy spheres get exact RGBs
    const byChroma = [...buckets].sort((a, b) => {
      const sa = Math.sqrt(a.c) * (1 + (a.sat > 0.10 ? 6.5 * a.sat : 0));
      const sb = Math.sqrt(b.c) * (1 + (b.sat > 0.10 ? 6.5 * b.sat : 0));
      return sb - sa;
    });
    for (let i = 0; i < byChroma.length && palLen < 224; i++) {
      const bk = byChroma[i];
      addColor(bk.r, bk.g, bk.b, 72);
    }
    for (let i = 0; i < byChroma.length && palLen < 252; i++) {
      const bk = byChroma[i];
      addColor(bk.r, bk.g, bk.b, 24);
    }

    // Phase C: Fill any remaining slots with highest-count remaining colors
    for (let i = 0; i < byFreq.length && palLen < 256; i++) {
      const bk = byFreq[i];
      addColor(bk.r, bk.g, bk.b, 10);
    }
    for (let i = 0; i < byFreq.length && palLen < 256; i++) {
      const bk = byFreq[i];
      addColor(bk.r, bk.g, bk.b, 1);
    }
    while (palLen < 256) {
      const v = Math.min(255, Math.round((palLen * 255) / 256));
      addColor(v, v, v, 0);
    }
    return pal;
  }

  function _createLazyQuantizer(pal) {
    // 6-bit per channel (64x64x64 = 262,144 entries, 512 KB) lazy nearest-color cache
    const cache = new Int16Array(262144);
    cache.fill(-1);
    return function quantize(rgba, nPixels) {
      const out = new Uint8Array(nPixels);
      for (let i = 0, p = 0; i < nPixels; i++, p += 4) {
        const r = rgba[p], g = rgba[p + 1], b = rgba[p + 2];
        if (r === 255 && g === 255 && b === 255) { out[i] = 0; continue; }
        if (r === 0 && g === 0 && b === 0) { out[i] = 1; continue; }
        const key = ((r >> 2) << 12) | ((g >> 2) << 6) | (b >> 2);
        let idx = cache[key];
        if (idx === -1) {
          let bestI = 0, bestD = 1e9;
          for (let q = 0; q < 256; q++) {
            const dr = r - pal[q * 3];
            const dg = g - pal[q * 3 + 1];
            const db = b - pal[q * 3 + 2];
            const d = dr * dr * 2 + dg * dg * 4 + db * db;
            if (d < bestD) { bestD = d; bestI = q; if (d === 0) break; }
          }
          cache[key] = bestI;
          idx = bestI;
        }
        out[i] = idx;
      }
      return out;
    };
  }

  function _buildAdaptivePalette(framesRgba) {
    const cnt = new Uint32Array(32768);
    const sumR = new Float64Array(32768);
    const sumG = new Float64Array(32768);
    const sumB = new Float64Array(32768);
    const n = framesRgba.length;
    const sampleStep = Math.max(1, Math.floor(n / 5));
    for (let i = 0; i < n; i += sampleStep) {
      _accumulateHistogram(framesRgba[i], cnt, sumR, sumG, sumB);
    }
    if (n > 1 && (n - 1) % sampleStep !== 0) {
      _accumulateHistogram(framesRgba[n - 1], cnt, sumR, sumG, sumB);
    }
    return _buildAdaptivePaletteFromHistogram(cnt, sumR, sumG, sumB);
  }

  // Exact spec-compliant GIF89a variable-width LZW encoder (minCodeSize = 8) with growable Uint8Array output
  function _lzwEncodeFrame(indices) {
    const clearCode = 256;
    const eoiCode = 257;
    let outBuf = new Uint8Array(65536);
    let outLen = 0;
    const ensureCap = (extra) => {
      if (outLen + extra <= outBuf.length) return;
      let nextCap = outBuf.length * 2;
      while (nextCap < outLen + extra) nextCap *= 2;
      const grown = new Uint8Array(nextCap);
      grown.set(outBuf.subarray(0, outLen));
      outBuf = grown;
    };

    const sub = new Uint8Array(256);
    let subLen = 0;
    let bitBuf = 0;
    let bitCnt = 0;

    const flushSub = () => {
      if (subLen > 0) {
        ensureCap(subLen + 1);
        outBuf[outLen++] = subLen;
        outBuf.set(sub.subarray(0, subLen), outLen);
        outLen += subLen;
        subLen = 0;
      }
    };
    const emitCode = (code, size) => {
      bitBuf |= (code << bitCnt);
      bitCnt += size;
      while (bitCnt >= 8) {
        sub[subLen++] = bitBuf & 0xFF;
        if (subLen === 255) flushSub();
        bitBuf >>>= 8;
        bitCnt -= 8;
      }
    };

    // Open-addressed hash table (size 8192) for zero-GC O(1) LZW lookup
    const TABLE_SIZE = 8192;
    const keys = new Int32Array(TABLE_SIZE).fill(-1);
    const vals = new Int16Array(TABLE_SIZE);
    const clearTable = () => { keys.fill(-1); };

    let codeSize = 9;
    let nextCode = 258;
    emitCode(clearCode, codeSize);

    let prefix = indices[0];
    for (let i = 1; i < indices.length; i++) {
      const k = indices[i];
      const key = (prefix << 8) | k;
      let h = ((key * 2654435761) >>> 19) & (TABLE_SIZE - 1);
      let found = -1;
      while (keys[h] !== -1) {
        if (keys[h] === key) { found = vals[h]; break; }
        h = (h + 1) & (TABLE_SIZE - 1);
      }
      if (found !== -1) {
        prefix = found;
      } else {
        emitCode(prefix, codeSize);
        if (nextCode < 4096) {
          keys[h] = key;
          vals[h] = nextCode;
          nextCode++;
          if (nextCode > (1 << codeSize) && codeSize < 12) {
            codeSize++;
          }
        } else {
          emitCode(clearCode, codeSize);
          clearTable();
          codeSize = 9;
          nextCode = 258;
        }
        prefix = k;
      }
    }
    emitCode(prefix, codeSize);
    emitCode(eoiCode, codeSize);
    if (bitCnt > 0) {
      sub[subLen++] = bitBuf & 0xFF;
    }
    flushSub();
    ensureCap(1);
    outBuf[outLen++] = 0x00; // Block terminator
    return outBuf.slice(0, outLen);
  }

  function _buildGifHeaderChunks(width, height, pal) {
    return [
      // 1) GIF89a Header + Logical Screen Descriptor
      new Uint8Array([
        0x47, 0x49, 0x46, 0x38, 0x39, 0x61,
        width & 0xFF, (width >> 8) & 0xFF,
        height & 0xFF, (height >> 8) & 0xFF,
        0xF7, 0x00, 0x00
      ]),
      // 2) Adaptive Global Color Table (256 * 3 bytes)
      pal,
      // 3) Netscape 2.0 Infinite Loop Application Extension
      new Uint8Array([
        0x21, 0xFF, 0x0B,
        0x4E, 0x45, 0x54, 0x53, 0x43, 0x41, 0x50, 0x45, 0x32, 0x2E, 0x30,
        0x03, 0x01, 0x00, 0x00, 0x00
      ])
    ];
  }

  function encodeGif89a(width, height, framesRgba, frameDelaysCs) {
    const pal = _buildAdaptivePalette(framesRgba);
    const quantize = _createLazyQuantizer(pal);
    const chunks = _buildGifHeaderChunks(width, height, pal);
    const nPixels = width * height;
    for (let f = 0; f < framesRgba.length; f++) {
      const delay = Math.max(2, Math.round(Array.isArray(frameDelaysCs) ? frameDelaysCs[f] : (frameDelaysCs || 10)));
      chunks.push(new Uint8Array([0x21, 0xF9, 0x04, 0x04, delay & 0xFF, (delay >> 8) & 0xFF, 0x00, 0x00]));
      chunks.push(new Uint8Array([
        0x2C, 0x00, 0x00, 0x00, 0x00,
        width & 0xFF, (width >> 8) & 0xFF,
        height & 0xFF, (height >> 8) & 0xFF,
        0x00, 0x08
      ]));
      chunks.push(_lzwEncodeFrame(quantize(framesRgba[f], nPixels)));
    }
    chunks.push(new Uint8Array([0x3B]));
    return new Blob(chunks, { type: "image/gif" });
  }

  function _downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 1500);
  }

  async function exportFramesAsGif({ width, height, scale = 2.0, totalFrames, renderFrame, delayCs = 10, endHoldCs = 45, filename = "animation.gif", onProgress = null }) {
    const effScale = Math.max(1.0, Math.min(3.0, Number(scale) || 2.0));
    const outW = Math.round(width * effScale);
    const outH = Math.round(height * effScale);
    const off = document.createElement("canvas");
    off.width = outW;
    off.height = outH;
    off.dataset.baseW = String(width);
    off.dataset.baseH = String(height);
    const ctx = off.getContext("2d", { willReadFrequently: true });

    // Pass 1: Sample up to 5 representative keyframes to build an exact 256-color Adaptive Palette
    const cnt = new Uint32Array(32768);
    const sumR = new Float64Array(32768);
    const sumG = new Float64Array(32768);
    const sumB = new Float64Array(32768);
    const sampleSet = new Set([0, Math.max(0, totalFrames - 1)]);
    const nSamples = Math.min(5, totalFrames);
    for (let s = 0; s < nSamples; s++) {
      sampleSet.add(Math.round((s / Math.max(1, nSamples - 1)) * (totalFrames - 1)));
    }
    const sampleIndices = [...sampleSet].sort((a, b) => a - b);
    for (let s = 0; s < sampleIndices.length; s++) {
      renderFrame(off, sampleIndices[s], totalFrames, effScale);
      const img = ctx.getImageData(0, 0, outW, outH);
      _accumulateHistogram(img.data, cnt, sumR, sumG, sumB);
      if (onProgress) onProgress(Math.round(((s + 1) / sampleIndices.length) * 12));
      await new Promise(r => setTimeout(r, 0));
    }
    const pal = _buildAdaptivePaletteFromHistogram(cnt, sumR, sumG, sumB);
    const quantize = _createLazyQuantizer(pal);

    // Pass 2: Stream-render, quantize & LZW-encode every Full HD frame (only 1 RGBA frame in RAM!)
    const chunks = _buildGifHeaderChunks(outW, outH, pal);
    const nPixels = outW * outH;
    for (let i = 0; i < totalFrames; i++) {
      renderFrame(off, i, totalFrames, effScale);
      const imgData = ctx.getImageData(0, 0, outW, outH);
      const delay = Math.max(2, Math.round((i === 0 || i === totalFrames - 1) ? Math.max(delayCs, endHoldCs) : delayCs));
      chunks.push(new Uint8Array([0x21, 0xF9, 0x04, 0x04, delay & 0xFF, (delay >> 8) & 0xFF, 0x00, 0x00]));
      chunks.push(new Uint8Array([
        0x2C, 0x00, 0x00, 0x00, 0x00,
        outW & 0xFF, (outW >> 8) & 0xFF,
        outH & 0xFF, (outH >> 8) & 0xFF,
        0x00, 0x08
      ]));
      chunks.push(_lzwEncodeFrame(quantize(imgData.data, nPixels)));
      if (onProgress) onProgress(14 + Math.round(((i + 1) / totalFrames) * 84));
      await new Promise(r => setTimeout(r, 0));
    }
    chunks.push(new Uint8Array([0x3B]));
    const blob = new Blob(chunks, { type: "image/gif" });
    if (onProgress) onProgress(100);
    _downloadBlob(blob, filename);
    return blob;
  }

  async function recordCanvasVideo({ width, height, scale = 2.0, totalFrames, renderFrame, fps = 24, filenameBase = "animation", onProgress = null }) {
    if (typeof MediaRecorder === "undefined" || !HTMLCanvasElement.prototype.captureStream) {
      throw new Error("MediaRecorder video recording is not supported in this browser — use GIF export instead.");
    }
    const candidates = [
      { mime: "video/mp4;codecs=avc1.42E01E", ext: "mp4" },
      { mime: "video/mp4", ext: "mp4" },
      { mime: "video/webm;codecs=vp9", ext: "webm" },
      { mime: "video/webm;codecs=vp8", ext: "webm" },
      { mime: "video/webm", ext: "webm" }
    ];
    const picked = candidates.find(c => MediaRecorder.isTypeSupported(c.mime)) || { mime: "", ext: "webm" };

    const effScale = Math.max(1.0, Math.min(3.0, Number(scale) || 2.0));
    const off = document.createElement("canvas");
    off.width = Math.round(width * effScale);
    off.height = Math.round(height * effScale);
    off.dataset.baseW = String(width);
    off.dataset.baseH = String(height);

    const stream = off.captureStream(fps);
    const bps = effScale >= 2.4 ? 18000000 : (effScale >= 1.9 ? 12000000 : 8000000);
    const recOpts = picked.mime ? { mimeType: picked.mime, videoBitsPerSecond: bps } : { videoBitsPerSecond: bps };
    const recorder = new MediaRecorder(stream, recOpts);
    const chunks = [];
    recorder.ondataavailable = (ev) => { if (ev.data && ev.data.size > 0) chunks.push(ev.data); };

    const stopped = new Promise((resolve, reject) => {
      recorder.onstop = () => resolve(new Blob(chunks, { type: picked.mime || "video/webm" }));
      recorder.onerror = (e) => reject(e.error || new Error("Video recording failed"));
    });

    const holdFrames = Math.max(4, Math.round(fps * 0.45));
    const sequence = [];
    for (let h = 0; h < holdFrames; h++) sequence.push(0);
    for (let i = 0; i < totalFrames; i++) sequence.push(i);
    for (let h = 0; h < holdFrames; h++) sequence.push(totalFrames - 1);

    recorder.start(250);
    const frameMs = Math.max(16, Math.round(1000 / fps));
    for (let s = 0; s < sequence.length; s++) {
      renderFrame(off, sequence[s], totalFrames, effScale);
      if (onProgress) onProgress(Math.round(((s + 1) / sequence.length) * 95));
      await new Promise(r => setTimeout(r, frameMs));
    }
    recorder.stop();
    const blob = await stopped;
    stream.getTracks().forEach(tr => tr.stop());
    if (onProgress) onProgress(100);
    const finalName = `${filenameBase}.${picked.ext}`;
    _downloadBlob(blob, finalName);
    return { blob, filename: finalName, ext: picked.ext };
  }

  return { encodeGif89a, exportFramesAsGif, recordCanvasVideo, _buildAdaptivePalette };
})();

// ============================================================================
// TAB 1: ATOMIC STRUCTURE TRAJECTORY PLAYER & VIDEO / GIF EXPORTER (v208)
// ============================================================================
function syncPostDataPlayerUI(res) {
  const bar = document.getElementById("pd-frame-scrub-bar");
  const sel = document.getElementById("pd-frame-select");
  const sl = document.getElementById("pd-frame-slider");
  const playBtn = document.getElementById("pd-play-btn");
  const badge = document.getElementById("pd-frame-delta-badge");
  const rows = res && res.rows ? res.rows : [];

  if (!rows.length) {
    stopPostDataPlayback();
    POST_DATA_STATE.activeFrameIdx = -1;
    if (bar) bar.style.display = "none";
    return;
  }
  if (bar) bar.style.display = "flex";
  if (POST_DATA_STATE.activeFrameIdx >= rows.length) {
    POST_DATA_STATE.activeFrameIdx = rows.length - 1;
  }
  if (POST_DATA_STATE.activeFrameIdx < 0) {
    const refIdx = rows.findIndex(r => r.isRef);
    POST_DATA_STATE.activeFrameIdx = refIdx >= 0 ? refIdx : 0;
  }
  const curIdx = POST_DATA_STATE.activeFrameIdx;
  if (sel) {
    sel.innerHTML = rows.map((r, i) => {
      const xTxt = Number(r.xPlot).toFixed(3).replace(/\.?0+$/, "") || "0";
      return `<option value="${i}" ${i === curIdx ? "selected" : ""}>#${i + 1} ${escapeHtml(r.filename)} (X=${xTxt})</option>`;
    }).join("");
    sel.value = String(curIdx);
  }
  if (sl) {
    sl.max = String(Math.max(0, rows.length - 1));
    sl.value = String(curIdx);
  }
  if (playBtn) {
    playBtn.textContent = POST_DATA_STATE.isPlaying ? "⏸ Pause" : "▶ Play";
    playBtn.classList.toggle("active", POST_DATA_STATE.isPlaying);
  }
  if (badge) {
    const r = rows[curIdx];
    const dt = r && isFinite(r.deltaThicknessA) ? r.deltaThicknessA : 0;
    const sign = dt >= 0 ? "+" : "−";
    badge.innerHTML = `D<sub>tot</sub>: ${r && isFinite(r.totalThicknessA) ? r.totalThicknessA.toFixed(3) : "—"} Å`;
    badge.title = `Total slab thickness: ${r && isFinite(r.totalThicknessA) ? r.totalThicknessA.toFixed(4) : "—"} Å (${sign}${Math.abs(dt).toFixed(4)} Å vs Ref)`;
  }
  const ampSel = document.getElementById("pd-motion-scale");
  if (ampSel) ampSel.value = String(POST_DATA_STATE.motionScale || 15);
  const spdSel = document.getElementById("pd-anim-speed");
  if (spdSel) spdSel.value = String(POST_DATA_STATE.animSpeed || 1);
  const smChk = document.getElementById("pd-anim-smooth");
  if (smChk) smChk.checked = POST_DATA_STATE.animSmooth !== false;
}
window.syncPostDataPlayerUI = syncPostDataPlayerUI;

function _pdHighlightActiveTableRow() {
  const cur = POST_DATA_STATE.activeFrameIdx;
  document.querySelectorAll("#post-data-table-body tr[data-pd-row-idx]").forEach(tr => {
    const ri = parseInt(tr.getAttribute("data-pd-row-idx"), 10);
    tr.classList.toggle("sv-row-active", ri === cur);
  });
}

function setPostDataActiveFrame(idx) {
  const res = POST_DATA_STATE.lastResult;
  if (!res || !res.rows || !res.rows.length) return;
  const n = Math.max(0, Math.min(res.rows.length - 1, parseInt(idx, 10) || 0));
  POST_DATA_STATE.activeFrameIdx = n;
  POST_DATA_STATE.animFloatIdx = null;
  POST_DATA_STATE.animClockIdx = POST_DATA_STATE.isPlaying ? n : null;
  syncPostDataPlayerUI(res);
  _pdHighlightActiveTableRow();
  drawPostDataCanvas(res);
}
window.setPostDataActiveFrame = setPostDataActiveFrame;

function stepPostDataFrame(dir) {
  const res = POST_DATA_STATE.lastResult;
  if (!res || !res.rows || res.rows.length < 2) return;
  stopPostDataPlayback();
  const next = (POST_DATA_STATE.activeFrameIdx + dir + res.rows.length) % res.rows.length;
  setPostDataActiveFrame(next);
}
window.stepPostDataFrame = stepPostDataFrame;

function onPostDataAnimOptionChange() {
  const ampEl = document.getElementById("pd-motion-scale");
  const spdEl = document.getElementById("pd-anim-speed");
  const smEl = document.getElementById("pd-anim-smooth");
  if (ampEl) POST_DATA_STATE.motionScale = Math.max(1, parseFloat(ampEl.value) || 15);
  if (spdEl) POST_DATA_STATE.animSpeed = Math.max(0.25, parseFloat(spdEl.value) || 1.0);
  if (smEl) POST_DATA_STATE.animSmooth = Boolean(smEl.checked);
  if (POST_DATA_STATE.lastResult) drawPostDataCanvas(POST_DATA_STATE.lastResult);
}
window.onPostDataAnimOptionChange = onPostDataAnimOptionChange;

function stopPostDataPlayback() {
  POST_DATA_STATE.isPlaying = false;
  POST_DATA_STATE.animFloatIdx = null;
  POST_DATA_STATE.animClockIdx = null;
  if (POST_DATA_STATE.animRafId) {
    cancelAnimationFrame(POST_DATA_STATE.animRafId);
    POST_DATA_STATE.animRafId = 0;
  }
  const playBtn = document.getElementById("pd-play-btn");
  if (playBtn) {
    playBtn.textContent = "▶ Play";
    playBtn.classList.remove("active");
  }
}
window.stopPostDataPlayback = stopPostDataPlayback;

function togglePostDataPlay() {
  const res = POST_DATA_STATE.lastResult;
  if (!res || !res.rows || res.rows.length < 2) {
    if (typeof showToast === "function") showToast("Load at least 2 structures to animate atomic structure motion.", "info");
    return;
  }
  if (POST_DATA_STATE.isPlaying) {
    stopPostDataPlayback();
    drawPostDataCanvas(res);
    return;
  }
  POST_DATA_STATE.isPlaying = true;
  if (POST_DATA_STATE.activeFrameIdx < 0) POST_DATA_STATE.activeFrameIdx = 0;
  POST_DATA_STATE.animClockIdx = POST_DATA_STATE.activeFrameIdx;
  POST_DATA_STATE.animFloatIdx = POST_DATA_STATE.activeFrameIdx;
  POST_DATA_STATE.animLastTs = performance.now();
  syncPostDataPlayerUI(res);
  drawPostDataCanvas(res);

  const tick = (now) => {
    if (!POST_DATA_STATE.isPlaying) return;
    const curRes = POST_DATA_STATE.lastResult;
    if (!curRes || !curRes.rows || curRes.rows.length < 2) { stopPostDataPlayback(); return; }
    const dtSec = Math.min(0.12, Math.max(0.001, (now - POST_DATA_STATE.animLastTs) / 1000));
    POST_DATA_STATE.animLastTs = now;
    const maxI = curRes.rows.length - 1;
    // Base rate: 1.8 structure-intervals per second * speed
    const rate = 1.8 * (POST_DATA_STATE.animSpeed || 1.0);
    let clk = (POST_DATA_STATE.animClockIdx ?? POST_DATA_STATE.activeFrameIdx) + dtSec * rate;
    const isSmooth = POST_DATA_STATE.animSmooth !== false;
    if (isSmooth) {
      if (clk > maxI + 0.35) clk = 0;
      POST_DATA_STATE.animClockIdx = clk;
      POST_DATA_STATE.animFloatIdx = Math.min(maxI, clk);
    } else {
      // Discrete frame stepping: advance continuously on clock and snap strictly to exact data frames 0..maxI
      const totalN = maxI + 1;
      if (clk >= totalN) clk = clk % totalN;
      POST_DATA_STATE.animClockIdx = clk;
      POST_DATA_STATE.animFloatIdx = Math.max(0, Math.min(maxI, Math.floor(clk)));
    }
    const nearest = Math.round(POST_DATA_STATE.animFloatIdx);
    const frameChanged = nearest !== POST_DATA_STATE.activeFrameIdx;
    if (frameChanged) {
      POST_DATA_STATE.activeFrameIdx = nearest;
      const sel = document.getElementById("pd-frame-select");
      if (sel) sel.value = String(nearest);
      const sl = document.getElementById("pd-frame-slider");
      if (sl) sl.value = String(nearest);
      const badge = document.getElementById("pd-frame-delta-badge");
      const r = curRes.rows[nearest];
      if (badge && r) {
        const dtV = isFinite(r.deltaThicknessA) ? r.deltaThicknessA : 0;
        badge.innerHTML = `D<sub>tot</sub>: ${isFinite(r.totalThicknessA) ? r.totalThicknessA.toFixed(3) : "—"} Å`;
        badge.title = `Total slab thickness: ${isFinite(r.totalThicknessA) ? r.totalThicknessA.toFixed(4) : "—"} Å (${dtV >= 0 ? "+" : "−"}${Math.abs(dtV).toFixed(4)} Å vs Ref)`;
      }
      _pdHighlightActiveTableRow();
    }
    if (isSmooth || frameChanged) {
      drawPostDataCanvas(curRes);
    }
    POST_DATA_STATE.animRafId = requestAnimationFrame(tick);
  };
  POST_DATA_STATE.animRafId = requestAnimationFrame(tick);
}
window.togglePostDataPlay = togglePostDataPlay;

async function exportPostDataGIF() {
  const res = POST_DATA_STATE.lastResult;
  if (!res || !res.rows || res.rows.length < 2) {
    if (typeof showToast === "function") showToast("Load at least 2 structures to export an animated GIF.", "warning");
    return;
  }
  if (POST_DATA_STATE.isExportingMedia) return;
  stopPostDataPlayback();
  POST_DATA_STATE.isExportingMedia = true;
  const statusEl = document.getElementById("pd-anim-status");
  try {
    const mainCv = document.getElementById("post-data-main-canvas");
    const baseW = Math.max(980, Number(mainCv?.dataset.baseW) || 980);
    const baseH = Math.max(500, Number(mainCv?.dataset.baseH) || 500);
    const nRows = res.rows.length;
    const subSteps = POST_DATA_STATE.animSmooth ? Math.max(1, Math.min(6, Math.round(36 / Math.max(1, nRows - 1)))) : 1;
    const totalFrames = (nRows - 1) * subSteps + 1;
    const spd = POST_DATA_STATE.animSpeed || 1.0;
    const delayCs = Math.max(4, Math.round((POST_DATA_STATE.animSmooth ? 9 : 36) / spd));
    const seed = String(res.refItem?.crystal?.formula || "Structure").replace(/[^A-Za-z0-9_-]/g, "_");

    const scale = typeof getPostDataMediaScale === "function" ? getPostDataMediaScale() : 2.0;
    const outW = Math.round(baseW * scale);
    const outH = Math.round(baseH * scale);

    await window.PostDataMediaExporter.exportFramesAsGif({
      width: baseW,
      height: baseH,
      scale,
      totalFrames,
      delayCs,
      endHoldCs: Math.max(40, delayCs * 4),
      filename: `${seed}_Atomic_Motion_${outW}px.gif`,
      renderFrame: (offCv, f, _tot, sc) => {
        const floatIdx = (f / Math.max(1, totalFrames - 1)) * (nRows - 1);
        drawPostDataCanvas(res, offCv, sc || scale, floatIdx);
      },
      onProgress: (pct) => {
        if (statusEl) { statusEl.style.display = "inline-flex"; statusEl.textContent = `🎞️ GIF ${pct}%`; }
      }
    });
    if (typeof showToast === "function") showToast(`🎞️ Exported Ultra-Sharp HD GIF (${outW}×${outH}px, ${totalFrames} frames) of ${seed}!`, "success");
  } catch (err) {
    console.error("[PostData GIF Export]", err);
    if (typeof showToast === "function") showToast(`GIF export error: ${err.message}`, "error");
  } finally {
    POST_DATA_STATE.isExportingMedia = false;
    if (statusEl) statusEl.style.display = "none";
  }
}
window.exportPostDataGIF = exportPostDataGIF;

async function exportPostDataVideo() {
  const res = POST_DATA_STATE.lastResult;
  if (!res || !res.rows || res.rows.length < 2) {
    if (typeof showToast === "function") showToast("Load at least 2 structures to export a trajectory video.", "warning");
    return;
  }
  if (POST_DATA_STATE.isExportingMedia) return;
  stopPostDataPlayback();
  POST_DATA_STATE.isExportingMedia = true;
  const statusEl = document.getElementById("pd-anim-status");
  try {
    const mainCv = document.getElementById("post-data-main-canvas");
    const baseW = Math.max(980, Number(mainCv?.dataset.baseW) || 980);
    const baseH = Math.max(500, Number(mainCv?.dataset.baseH) || 500);
    const nRows = res.rows.length;
    const fps = 24;
    const spd = POST_DATA_STATE.animSpeed || 1.0;
    const durSec = Math.max(2.5, Math.min(12, ((nRows - 1) * 0.55) / spd));
    const totalFrames = Math.max(24, Math.round(durSec * fps));
    const seed = String(res.refItem?.crystal?.formula || "Structure").replace(/[^A-Za-z0-9_-]/g, "_");

    const scale = typeof getPostDataMediaScale === "function" ? getPostDataMediaScale() : 2.0;
    const out = await window.PostDataMediaExporter.recordCanvasVideo({
      width: baseW,
      height: baseH,
      scale,
      totalFrames,
      fps,
      filenameBase: `${seed}_Atomic_Motion_${Math.round(baseW * scale)}px`,
      renderFrame: (offCv, f, _tot, sc) => {
        const useF = POST_DATA_STATE.animSmooth
          ? (f / Math.max(1, totalFrames - 1)) * (nRows - 1)
          : Math.min(nRows - 1, Math.floor((f / Math.max(1, totalFrames)) * nRows));
        drawPostDataCanvas(res, offCv, sc || scale, useF);
      },
      onProgress: (pct) => {
        if (statusEl) { statusEl.style.display = "inline-flex"; statusEl.textContent = `🎬 Video ${pct}%`; }
      }
    });
    if (typeof showToast === "function") showToast(`🎬 Exported Full HD Video (${out.filename}) of ${seed} structure motion!`, "success");
  } catch (err) {
    console.error("[PostData Video Export]", err);
    if (typeof showToast === "function") showToast(`Video export error: ${err.message}`, "error");
  } finally {
    POST_DATA_STATE.isExportingMedia = false;
    if (statusEl) statusEl.style.display = "none";
  }
}
window.exportPostDataVideo = exportPostDataVideo;
