// ============================================================================
// CASTEP Electrostatic Potential Profile V(z) & Polarization Analytics Studio (v177)
// Supports raw CASTEP binary *.cst_esp (exact 3D FFT grid, spin-polarized or
// non-spin-polarized), Materials Studio *Potential Profile.xcd, CASTEP *.pot_fmt /
// *.epot_fmt, 2-col CSV/DAT, and CASTEP *.castep Berry-Phase Polarisation,
// PBC Dipole Correction, Iterative Hirshfeld, Mulliken (spin/non-spin) & Born Z*.
// ============================================================================

const PP_EPS0_E_PER_V_ANG = 5.526349406e-3; // ε0 in e / (V·Å)
const PP_EPS0_PC_PER_M_V  = 8.8541878128;   // ε0 in pC / (m·V) = 8.8541878e-12 C/(m·V)
const PP_E_ANG_TO_DEBYE   = 4.80320471257;  // 1 e·Å = 4.8032047 Debye
const PP_BOHR_TO_ANG      = 0.529177210903;
const PP_HA_TO_EV         = 27.211386245988;
const PP_CM2_TO_E_PER_A2  = 1.0 / 16.02176634; // 1 C/m² = 0.0624150907 e/Å²
const PP_E_BOHR2_TO_CM2   = 57.21476575;       // 1 e/bohr² = 57.214766 C/m²

const PP_VDW_RADII = {
  H: 1.20, B: 1.92, C: 1.70, N: 1.55, O: 1.52, F: 1.47,
  Si: 2.10, P: 1.80, S: 1.80, Cl: 1.75, Ga: 1.87, Ge: 2.11, As: 1.85, Se: 1.90, Br: 1.85,
  In: 1.93, Sn: 2.17, Sb: 2.06, Te: 2.06, I: 1.98,
  Ti: 2.00, V: 2.00, Cr: 2.00, Mn: 2.00, Fe: 2.00, Co: 2.00, Ni: 1.63, Cu: 1.40, Zn: 1.39,
  Nb: 2.05, Mo: 2.10, W: 2.10, Pt: 1.75, Au: 1.66, Al: 1.84, Bi: 2.07
};

// VESTA / CPK High-Contrast Palette (distinct colors for Si vs N, P vs Mo, S vs Se!)
const PP_CPK = {
  H:  { fill: "#f8fafc", stroke: "#64748b", r: 0.55 },
  B:  { fill: "#f472b6", stroke: "#9d174d", r: 0.85 },
  C:  { fill: "#4b5563", stroke: "#111827", r: 0.80 },
  N:  { fill: "#3b82f6", stroke: "#1e40af", r: 0.78 },
  O:  { fill: "#ef4444", stroke: "#991b1b", r: 0.76 },
  F:  { fill: "#2dd4bf", stroke: "#0f766e", r: 0.74 },
  Al: { fill: "#94a3b8", stroke: "#475569", r: 1.04 },
  Si: { fill: "#e6b86a", stroke: "#8f5b14", r: 1.02 },
  P:  { fill: "#fb923c", stroke: "#9a3412", r: 0.96 },
  S:  { fill: "#facc15", stroke: "#a16207", r: 0.96 },
  Cl: { fill: "#22c55e", stroke: "#166534", r: 0.96 },
  Se: { fill: "#84cc16", stroke: "#3f6212", r: 1.02 },
  Te: { fill: "#d97706", stroke: "#78350f", r: 1.10 },
  Ti: { fill: "#9ca3af", stroke: "#374151", r: 1.15 },
  V:  { fill: "#64748b", stroke: "#334155", r: 1.14 },
  Cr: { fill: "#60a5fa", stroke: "#1e40af", r: 1.12 },
  Mn: { fill: "#a855f7", stroke: "#581c87", r: 1.14 },
  Fe: { fill: "#ea580c", stroke: "#7c2d12", r: 1.12 },
  Co: { fill: "#ec4899", stroke: "#831843", r: 1.10 },
  Ni: { fill: "#10b981", stroke: "#065f46", r: 1.08 },
  Cu: { fill: "#c2410c", stroke: "#7c2d12", r: 1.10 },
  Zn: { fill: "#6366f1", stroke: "#312e81", r: 1.08 },
  Ga: { fill: "#c084fc", stroke: "#6b21a8", r: 1.08 },
  Ge: { fill: "#14b8a6", stroke: "#115e59", r: 1.08 },
  As: { fill: "#a78bfa", stroke: "#4c1d95", r: 1.04 },
  Nb: { fill: "#22d3ee", stroke: "#0e7490", r: 1.18 },
  Mo: { fill: "#7c3aed", stroke: "#4c1d95", r: 1.20 },
  In: { fill: "#a8a29e", stroke: "#44403c", r: 1.18 },
  Sn: { fill: "#64748b", stroke: "#1e293b", r: 1.16 },
  Sb: { fill: "#8b5cf6", stroke: "#4c1d95", r: 1.14 },
  W:  { fill: "#0ea5e9", stroke: "#075985", r: 1.22 },
  Pt: { fill: "#cbd5e1", stroke: "#475569", r: 1.18 },
  Au: { fill: "#eab308", stroke: "#854d0e", r: 1.18 },
  Bi: { fill: "#9333ea", stroke: "#581c87", r: 1.20 }
};

// Covalent radii (Å, Cordero et al. Dalton Trans. 2008) for exact real-3D crystallographic bonding
const PP_COV_RADII = {
  H: 0.31, B: 0.84, C: 0.76, N: 0.71, O: 0.66, F: 0.57,
  Al: 1.21, Si: 1.11, P: 1.07, S: 1.05, Cl: 1.02, Ga: 1.22, Ge: 1.20, As: 1.19, Se: 1.20, Br: 1.20,
  In: 1.42, Sn: 1.39, Sb: 1.39, Te: 1.38, I: 1.39,
  Ti: 1.60, V: 1.53, Cr: 1.39, Mn: 1.39, Fe: 1.32, Co: 1.26, Ni: 1.24, Cu: 1.32, Zn: 1.22,
  Nb: 1.64, Mo: 1.54, W: 1.62, Pt: 1.36, Au: 1.36, Bi: 1.48
};

window.CASTEP_POT_POL_STATE = {
  overridePotential: null,    // manually uploaded Potential file (overrides job's)
  overridePolarCastep: null,  // manually uploaded Polarization .castep text
  overrideBands: null,        // manually uploaded .bands parsed object (for exact VBM/Ef)
  overrideSourceName: "",
  lastAnalysis: null,
  zoom: 1.0,
  panX: 0,
  panelGeoms: [],
  bound: false
};

function _ppGetStudioState() {
  if (typeof CASTEP_STUDIO_STATE !== "undefined" && CASTEP_STUDIO_STATE) return CASTEP_STUDIO_STATE;
  return window.CASTEP_STUDIO_STATE || null;
}

function _ppEsc(s) {
  return String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function _ppFmtFormulaHtml(f) {
  return _ppEsc(f || "Material").replace(/([A-Za-z\)])(\d+)/g, "$1<sub>$2</sub>");
}

function _ppFmtFormulaSci(f) {
  return String(f || "Material").replace(/([A-Za-z\)])(\d+)/g, "$1_{$2}");
}

// ============================================================================
// 1. Parsers: Potential Profile (.xcd / .pot_fmt / .cube / LOCPOT / .csv)
//             & Polarization (.castep Berry Phase, Dipole, Hirshfeld, Mulliken)
// ============================================================================

function parseCastepPotentialXcdText(xmlText, filename = "Potential Profile.xcd") {
  if (!xmlText || typeof xmlText !== "string") return null;
  const trimmed = xmlText.trim();
  if (!trimmed.includes("<SERIES_2D") && !trimmed.includes("<POINT_2D")) return null;

  const seriesList = [];
  const serRe = /<SERIES_2D\b([^>]*)>([\s\S]*?)<\/SERIES_2D>/gi;
  let sm;
  while ((sm = serRe.exec(trimmed)) !== null) {
    const attrs = sm[1] || "";
    const body = sm[2] || "";
    const nameM = attrs.match(/Name\s*=\s*"([^"]*)"/i);
    const name = nameM ? nameM[1].trim() : "";
    const pts = [];
    const ptRe = /XY\s*=\s*"([+-]?[\d.eE+-]+)\s*,\s*([+-]?[\d.eE+-]+)"/gi;
    let pm;
    while ((pm = ptRe.exec(body)) !== null) {
      const x = parseFloat(pm[1]), y = parseFloat(pm[2]);
      if (Number.isFinite(x) && Number.isFinite(y)) pts.push([x, y]);
    }
    if (pts.length) seriesList.push({ name, pts });
  }
  if (!seriesList.length) return null;

  // Main profile is the longest series (typically 100-500 points)
  let mainSeries = seriesList[0];
  for (const s of seriesList) {
    if (s.pts.length > mainSeries.pts.length) mainSeries = s;
  }
  if (mainSeries.pts.length < 8) return null;

  let fermiEv = null, vacSingleEv = null, vacTopEv = null, vacBotEv = null;
  for (const s of seriesList) {
    if (s === mainSeries) continue;
    const low = s.name.toLowerCase();
    const yAvg = s.pts.reduce((a, p) => a + p[1], 0) / s.pts.length;
    if (low.includes("fermi")) fermiEv = yAvg;
    else if (low.includes("top") && low.includes("vac")) vacTopEv = yAvg;
    else if (low.includes("bot") && low.includes("vac")) vacBotEv = yAvg;
    else if (low.includes("vac")) vacSingleEv = yAvg;
  }

  const titleM = trimmed.match(/<TITLE\b[^>]*Text\s*=\s*"([^"]*)"/i);
  const titleText = titleM ? titleM[1].replace(/\\n/g, " | ").trim() : "";
  const xAxisM = trimmed.match(/<AXIS_X\b[^>]*Title\s*=\s*"([^"]*)"/i);
  const xAxisTitle = xAxisM ? xAxisM[1].trim() : "Fractional coordinate";
  const isFractional = /frac/i.test(xAxisTitle) || (Math.abs(mainSeries.pts[mainSeries.pts.length - 1][0] - mainSeries.pts[0][0] - 1.0) < 0.05);

  const axisM = titleText.match(/along\s+([ABC])\s+axis/i);
  const axis = axisM ? axisM[1].toLowerCase() : "c";

  // Extract reported work functions from XCD title if present
  let titleWfSingle = null, titleWfTop = null, titleWfBot = null;
  const wfPairM = titleText.match(/Top\s+([+-]?[\d.]+)\s*eV\s+Bottom\s+([+-]?[\d.]+)\s*eV/i);
  if (wfPairM) {
    titleWfTop = parseFloat(wfPairM[1]);
    titleWfBot = parseFloat(wfPairM[2]);
  } else {
    const wfOneM = titleText.match(/Work\s+Function\s+([+-]?[\d.]+)\s*eV/i);
    if (wfOneM) titleWfSingle = parseFloat(wfOneM[1]);
  }

  return {
    sourceFile: filename,
    sourceFormat: "CASTEP XCD",
    axis,
    isFractional,
    xRaw: mainSeries.pts.map(p => p[0]),
    vRawEv: mainSeries.pts.map(p => p[1]),
    fermiEv,
    vacSingleEv,
    vacTopEv,
    vacBotEv,
    titleText,
    titleWfSingle,
    titleWfTop,
    titleWfBot
  };
}
window.parseCastepPotentialXcdText = parseCastepPotentialXcdText;

function parseCastepCstEspArrayBuffer(arrayBuffer, filename = "Potential.cst_esp", axisPref = "c") {
  if (!arrayBuffer || arrayBuffer.byteLength < 36) return null;
  const dv = new DataView(arrayBuffer);
  const totalBytes = arrayBuffer.byteLength;

  // Detect Fortran unformatted record endianness & header layout:
  // Standard CASTEP .cst_esp: rec0 = int32 nspins (len=4), rec1 = int32 nx,ny,nz (len=12)
  // Legacy / headerless:      rec0 = int32 nx,ny,nz (len=12)
  let littleEndian = false;
  let nspins = 1;
  let nx = 0, ny = 0, nz = 0;
  let offset = 0;
  let headerOk = false;

  for (const le of [false, true]) {
    const r0 = dv.getInt32(0, le);
    if (r0 === 4 && totalBytes >= 36) {
      const sp = dv.getInt32(4, le);
      const r0e = dv.getInt32(8, le);
      const r1 = dv.getInt32(12, le);
      if (r0e === 4 && sp >= 1 && sp <= 4 && r1 === 12) {
        const a = dv.getInt32(16, le), b = dv.getInt32(20, le), c = dv.getInt32(24, le);
        const r1e = dv.getInt32(28, le);
        if (r1e === 12 && a >= 2 && b >= 2 && c >= 2 && a <= 2048 && b <= 2048 && c <= 2048) {
          littleEndian = le; nspins = sp; nx = a; ny = b; nz = c; offset = 32; headerOk = true;
          break;
        }
      }
    } else if (r0 === 12 && totalBytes >= 28) {
      const a = dv.getInt32(4, le), b = dv.getInt32(8, le), c = dv.getInt32(12, le);
      const r0e = dv.getInt32(16, le);
      if (r0e === 12 && a >= 2 && b >= 2 && c >= 2 && a <= 2048 && b <= 2048 && c <= 2048) {
        littleEndian = le; nspins = 1; nx = a; ny = b; nz = c; offset = 20; headerOk = true;
        break;
      }
    }
  }
  if (!headerOk || nx <= 0 || ny <= 0 || nz <= 0) return null;

  const nColsPerSpin = nx * ny;
  const sumZUp = new Float64Array(nz);
  const sumZDn = nspins >= 2 ? new Float64Array(nz) : null;
  const sumX = new Float64Array(nx);
  const sumY = new Float64Array(ny);
  let cntSpin0 = 0, cntSpin1 = 0;

  let recIdx = 0;
  const maxRecs = nspins * nColsPerSpin;
  while (offset + 12 <= totalBytes && recIdx < maxRecs) {
    const rlen = dv.getInt32(offset, littleEndian);
    if (rlen < 8 || offset + 8 + rlen > totalBytes) break;
    const ix = dv.getInt32(offset + 4, littleEndian);
    const iy = dv.getInt32(offset + 8, littleEndian);
    const spinIdx = Math.floor(recIdx / nColsPerSpin);
    const isComplex = (rlen === 8 + nz * 16);
    const isReal = (rlen === 8 + nz * 8);

    if ((isComplex || isReal) && ix >= 1 && ix <= nx && iy >= 1 && iy <= ny) {
      const stride = isComplex ? 16 : 8;
      let p = offset + 12;
      let colSum = 0.0;
      const targetZ = (spinIdx === 1 && sumZDn) ? sumZDn : sumZUp;
      for (let iz = 0; iz < nz; iz++) {
        const val = dv.getFloat64(p, littleEndian);
        targetZ[iz] += val;
        colSum += val;
        p += stride;
      }
      if (spinIdx === 0) {
        sumX[ix - 1] += colSum;
        sumY[iy - 1] += colSum;
        cntSpin0++;
      } else if (spinIdx === 1) {
        sumX[ix - 1] += colSum;
        sumY[iy - 1] += colSum;
        cntSpin1++;
      }
    }
    offset += 8 + rlen;
    recIdx++;
  }
  if (cntSpin0 < 4) return null;

  const buildPeriodicProfile = (rawEvArr, nGrid) => {
    // Exact Materials Studio Potential Profile 3-point periodic boxcar average (matches MS .xcd to < 3e-6 eV!)
    const smooth = new Array(nGrid);
    for (let i = 0; i < nGrid; i++) {
      smooth[i] = (rawEvArr[(i - 1 + nGrid) % nGrid] + rawEvArr[i] + rawEvArr[(i + 1) % nGrid]) / 3.0;
    }
    const xRaw = new Array(nGrid + 1);
    const vRawEv = new Array(nGrid + 1);
    const vUnsmoothedEv = new Array(nGrid + 1);
    for (let i = 0; i < nGrid; i++) {
      xRaw[i] = i / nGrid;
      vRawEv[i] = smooth[i];
      vUnsmoothedEv[i] = rawEvArr[i];
    }
    xRaw[nGrid] = 1.0;
    vRawEv[nGrid] = smooth[0];
    vUnsmoothedEv[nGrid] = rawEvArr[0];
    return { xRaw, vRawEv, vUnsmoothedEv };
  };

  const zUpEv = new Array(nz);
  const zDnEv = (sumZDn && cntSpin1 >= 4) ? new Array(nz) : null;
  const zAvgEv = new Array(nz);
  for (let iz = 0; iz < nz; iz++) {
    zUpEv[iz] = (sumZUp[iz] / cntSpin0) * PP_HA_TO_EV;
    if (zDnEv) {
      zDnEv[iz] = (sumZDn[iz] / cntSpin1) * PP_HA_TO_EV;
      zAvgEv[iz] = 0.5 * (zUpEv[iz] + zDnEv[iz]);
    } else {
      zAvgEv[iz] = zUpEv[iz];
    }
  }
  const spFactor = (zDnEv ? 2 : 1);
  const xAvgEv = Array.from(sumX, v => (v / (spFactor * ny * nz)) * PP_HA_TO_EV);
  const yAvgEv = Array.from(sumY, v => (v / (spFactor * nx * nz)) * PP_HA_TO_EV);

  const axes = {
    a: buildPeriodicProfile(xAvgEv, nx),
    b: buildPeriodicProfile(yAvgEv, ny),
    c: buildPeriodicProfile(zAvgEv, nz)
  };
  const chosenAxis = axes[axisPref] ? axisPref : "c";
  const chosen = axes[chosenAxis];

  return {
    sourceFile: filename,
    sourceFormat: `CASTEP .cst_esp (${nx}×${ny}×${nz}${nspins >= 2 ? ", Spin-Pol" : ""})`,
    axis: chosenAxis,
    grid: [nx, ny, nz],
    nspins,
    isFractional: true,
    xRaw: chosen.xRaw,
    vRawEv: chosen.vRawEv,
    vUnsmoothedEv: chosen.vUnsmoothedEv,
    axes,
    fermiEv: null,
    vacSingleEv: null,
    vacTopEv: null,
    vacBotEv: null,
    titleText: `CASTEP Raw Electrostatic Potential (${nx}×${ny}×${nz} FFT grid, ${nspins === 2 ? "2 spin channels" : "1 spin channel"})`
  };
}
window.parseCastepCstEspArrayBuffer = parseCastepCstEspArrayBuffer;

function _ppExtractFermiRefFromBands(bandsObj) {
  if (!bandsObj || !Number.isFinite(bandsObj.ef_ev) || !Array.isArray(bandsObj.kpoints) || !bandsObj.kpoints.length) return null;
  const efAbs = bandsObj.ef_ev;
  let vbmRel = -Infinity, cbmRel = Infinity;
  for (const kp of bandsObj.kpoints) {
    for (const sp of (kp.e || [])) {
      for (const eRel of sp) {
        if (eRel <= 0.05 && eRel > vbmRel) vbmRel = eRel;
        if (eRel > 0.05 && eRel < cbmRel) cbmRel = eRel;
      }
    }
  }
  const hasGap = Number.isFinite(vbmRel) && Number.isFinite(cbmRel) && (cbmRel - vbmRel) > 0.08 && vbmRel < -0.02;
  return {
    efAbsEv: efAbs,
    vbmAbsEv: Number.isFinite(vbmRel) ? (efAbs + vbmRel) : null,
    cbmAbsEv: Number.isFinite(cbmRel) ? (efAbs + cbmRel) : null,
    gapEv: hasGap ? (cbmRel - vbmRel) : 0,
    refEv: hasGap ? (efAbs + vbmRel) : efAbs,
    refLabel: hasGap ? "VBM" : "E_F"
  };
}

function parseCastepPotFmtText(txt, filename = "Potential.pot_fmt", axisPref = "c") {
  if (!txt || txt.length < 30) return null;
  const lines = txt.replace(/\r\n/g, "\n").split("\n");
  let ngx = 0, ngy = 0, ngz = 0;
  let isHartree = /hartree|ha\b|atomic\s+units/i.test(txt.slice(0, 1200));
  let isEv = /\bev\b/i.test(txt.slice(0, 1200));

  // Try header grid line: "nx ny nz ! fine FFT grid" or similar
  for (let i = 0; i < Math.min(40, lines.length); i++) {
    const l = lines[i].trim();
    const gm = l.match(/^(\d+)\s+(\d+)\s+(\d+)\s*(?:!.*grid|!.*fft|$)/i);
    if (gm) {
      const a = parseInt(gm[1], 10), b = parseInt(gm[2], 10), c = parseInt(gm[3], 10);
      if (a > 2 && b > 2 && c > 2 && a <= 1024 && b <= 1024 && c <= 1024) {
        ngx = a; ngy = b; ngz = c;
      }
    }
  }

  // Parse 4-column rows: ix iy iz V (1-based)
  const sumsZ = new Map(), cntsZ = new Map();
  let maxIx = 0, maxIy = 0, maxIz = 0, count = 0;
  let minV = Infinity, maxV = -Infinity;
  const axIdx = axisPref === "a" ? 0 : (axisPref === "b" ? 1 : 2);

  for (let i = 0; i < lines.length; i++) {
    const l = lines[i].trim();
    if (!l || l.charCodeAt(0) > 57) continue;
    const p = l.split(/\s+/);
    if (p.length >= 4) {
      const ia = parseInt(p[0], 10), ib = parseInt(p[1], 10), ic = parseInt(p[2], 10), v = parseFloat(p[3]);
      if (ia > 0 && ib > 0 && ic > 0 && Number.isFinite(v)) {
        if (ia > maxIx) maxIx = ia;
        if (ib > maxIy) maxIy = ib;
        if (ic > maxIz) maxIz = ic;
        const key = axIdx === 0 ? ia : (axIdx === 1 ? ib : ic);
        sumsZ.set(key, (sumsZ.get(key) || 0) + v);
        cntsZ.set(key, (cntsZ.get(key) || 0) + 1);
        if (v < minV) minV = v;
        if (v > maxV) maxV = v;
        count++;
      }
    }
  }
  if (count < 16) return null;

  const nAxis = axIdx === 0 ? (ngx || maxIx) : (axIdx === 1 ? (ngy || maxIy) : (ngz || maxIz));
  // Heuristic unit detection: CASTEP .pot_fmt writes Hartree (span ~0.5-2.0 Ha) whereas eV spans ~10-40 eV
  const span = maxV - minV;
  const scale = (!isEv && (isHartree || (span > 0.05 && span < 3.0))) ? PP_HA_TO_EV : 1.0;

  const xRaw = [], vRawEv = [];
  const keys = Array.from(sumsZ.keys()).sort((a, b) => a - b);
  for (const k of keys) {
    xRaw.push((k - 1) / Math.max(1, nAxis));
    vRawEv.push((sumsZ.get(k) / Math.max(1, cntsZ.get(k))) * scale);
  }
  if (xRaw.length < 8) return null;
  // Append periodic closing point at 1.0
  if (xRaw[xRaw.length - 1] < 0.999) {
    xRaw.push(1.0);
    vRawEv.push(vRawEv[0]);
  }
  return {
    sourceFile: filename,
    sourceFormat: scale > 1.5 ? "CASTEP .pot_fmt (Ha→eV)" : "CASTEP .pot_fmt",
    axis: axisPref,
    isFractional: true,
    xRaw,
    vRawEv,
    fermiEv: null,
    vacSingleEv: null,
    vacTopEv: null,
    vacBotEv: null,
    titleText: `Planar-averaged potential (${ngx || maxIx}×${ngy || maxIy}×${ngz || maxIz} FFT grid)`
  };
}
window.parseCastepPotFmtText = parseCastepPotFmtText;

function parseGenericPotentialTableText(txt, filename = "Potential.csv") {
  if (!txt || txt.length < 16) return null;
  const lines = txt.replace(/\r\n/g, "\n").split("\n").map(l => l.trim()).filter(l => l && !l.startsWith("#") && !l.startsWith("//"));
  const pts = [];
  for (const l of lines) {
    const parts = l.split(/[\s,;]+/).map(Number);
    if (parts.length >= 2 && Number.isFinite(parts[0]) && Number.isFinite(parts[1])) {
      pts.push([parts[0], parts[1]]);
    }
  }
  if (pts.length < 8) return null;
  const xSpan = Math.abs(pts[pts.length - 1][0] - pts[0][0]);
  const isFractional = xSpan > 0.5 && xSpan <= 1.05;
  return {
    sourceFile: filename,
    sourceFormat: "2-Col Table",
    axis: "c",
    isFractional,
    xRaw: pts.map(p => p[0]),
    vRawEv: pts.map(p => p[1]),
    fermiEv: null,
    vacSingleEv: null,
    vacTopEv: null,
    vacBotEv: null,
    titleText: filename
  };
}

function parseCastepPolarizationData(castepText, paramText = "", cellText = "") {
  const txt = String(castepText || "");
  const ptxt = String(paramText || "");
  const ctxt = String(cellText || "");
  const out = {
    hasBerry: false,
    recipRows: [],         // [{ label, dir:[a,b,c], elec, ionic, total, quantum }] in C/m²
    cartBohr: null,        // { ionic:[x,y,z], elec:[x,y,z], total:[x,y,z] } in e/bohr²
    cartCm2: null,         // { ionic:[x,y,z], elec:[x,y,z], total:[x,y,z] } in C/m²
    dipoleCorrMode: "None",
    dipoleCorrDir: "",
    dipoleCorrEnergyEv: null,
    appliedEfield: null,   // [Ex, Ey, Ez] in eV/Å/e = V/Å
    fermiEv: null,
    finalEnergyEv: null,
    dispEnergyEv: null,
    sedcCorrectionEv: null,
    xcFunctional: "",
    cutoffEv: null,
    kmesh: "",
    spinMode: "",
    cellVectors: null,     // 3x3 Å
    latticeParams: null,   // { a, b, c, alpha, beta, gamma }
    cellVolA3: null,
    cellAreaA2: null,
    spaceGroup: "",
    activeSpaceGroup: "",
    formula: "",
    atoms: [],             // [{ el, ion, u, v, w }]
    forces: [],            // [{ el, ion, fx, fy, fz }] in eV/Å
    bonds: [],             // [{ a, b, pop, lengthA }]
    mullikenCharges: [],   // [{ el, ion, charge }]
    hirshfeldCharges: [],  // [{ el, ion, charge }]
    bornCharges: [],       // [{ el, ion, tensor: [[...],[...],[...]] }]
    opticalEps: null,      // 3x3 optical dielectric (f -> inf) if present
    staticEps: null,       // 3x3 static/DC dielectric (f = 0) if present
    piezoTensor: null,     // 3x6 piezoelectric stress e_ij (C/m^2) if present
    elasticStiffness: null,// 6x6 elastic stiffness C_ij (GPa) if present
    piezoStrainD: null     // 3x6 piezoelectric strain d_ij (pC/N) if present/derived
  };

  if (!txt && !ptxt && !ctxt) return out;

  // 1) Dipole correction, E-field & calculation metadata
  const dipModeM = txt.match(/periodic dipole correction\s*:\s*([^\r\n]+)/i) || ptxt.match(/dipole_correction\s*[:=]\s*([^\r\n#]+)/i);
  if (dipModeM) out.dipoleCorrMode = dipModeM[1].trim();
  const dipDirM = txt.match(/correcting slab dipole in direction\s*:\s*([XYZxyz])/i) || ptxt.match(/dipole_dir\s*[:=]\s*([XYZxyz])/i);
  if (dipDirM) out.dipoleCorrDir = dipDirM[1].trim().toUpperCase();
  const dipDeMatches = [...txt.matchAll(/Correcting PBC dipole-dipole[^:\n]*:\s*dE\s*=\s*([+-]?[\d.eE+-]+)\s*eV/gi)];
  if (dipDeMatches.length) out.dipoleCorrEnergyEv = parseFloat(dipDeMatches[dipDeMatches.length - 1][1]);

  const efBlockRe = /%block\s+external_efield[\s\S]*?([+-]?[\d.eE+-]+)\s+([+-]?[\d.eE+-]+)\s+([+-]?[\d.eE+-]+)[\s\S]*?%endblock\s+external_efield/i;
  const efM = ctxt.match(efBlockRe)
    || txt.match(/External\s+electric\s+field[^\n]*?:\s*([+-]?[\d.eE+-]+)\s+([+-]?[\d.eE+-]+)\s+([+-]?[\d.eE+-]+)/i)
    || ptxt.match(efBlockRe);
  if (efM) {
    out.appliedEfield = [parseFloat(efM[1]), parseFloat(efM[2]), parseFloat(efM[3])];
  }

  const xcM = txt.match(/using functional\s*:\s*([^\r\n]+)/i);
  const sedcM = txt.match(/SEDC with\s*:\s*([^\r\n]+)/i);
  if (xcM) {
    const baseXc = xcM[1].trim().replace(/Perdew Burke Ernzerhof/i, "PBE");
    out.xcFunctional = sedcM ? `${baseXc} + ${sedcM[1].trim().replace(/\s+correction scheme/i, "")}` : baseXc;
  }
  const cutM = txt.match(/plane wave basis set cut-off\s*:\s*([\d.]+)\s*eV/i) || ptxt.match(/cut_off_energy\s*[:=]\s*([\d.]+)/i);
  if (cutM) out.cutoffEv = parseFloat(cutM[1]);
  const kmM = txt.match(/MP grid size for SCF calculation is\s+(\d+)\s+(\d+)\s+(\d+)/i);
  if (kmM) out.kmesh = `${kmM[1]}×${kmM[2]}×${kmM[3]}`;
  if (/treating system as non-collinear/i.test(txt) || /spin-orbit coupling\s*:\s*on/i.test(txt)) out.spinMode = "Non-Collinear SOC";
  else if (/treating system as spin-polarized/i.test(txt)) out.spinMode = "Collinear Spin-Pol";
  else if (/treating system as non-spin-polarized/i.test(txt)) out.spinMode = "Non-Spin-Polarized";

  // Final energies (raw E, SEDC correction, dispersion-corrected Ecor)
  const feMatches = [...txt.matchAll(/Final energy,\s*E\s*=\s*([+-]?[\d.eE+-]+)\s*eV/gi)];
  if (feMatches.length) out.finalEnergyEv = parseFloat(feMatches[feMatches.length - 1][1]);
  const sedcEvM = [...txt.matchAll(/\(SEDC\)\s*Total Energy Correction\s*:\s*([+-]?[\d.eE+-]+)\s*eV/gi)];
  if (sedcEvM.length) out.sedcCorrectionEv = parseFloat(sedcEvM[sedcEvM.length - 1][1]);
  const dispMatches = [...txt.matchAll(/Dispersion corrected final energy\*,\s*Ecor\s*=\s*([+-]?[\d.eE+-]+)\s*eV/gi)];
  if (dispMatches.length) out.dispEnergyEv = parseFloat(dispMatches[dispMatches.length - 1][1]);

  // Last SCF Fermi energy
  const scfLines = txt.split(/\r?\n/).filter(l => l.includes("<-- SCF"));
  for (let i = scfLines.length - 1; i >= 0; i--) {
    const fm = scfLines[i].match(/^\s*\d+\s+[+-]?[\d.eE+-]+\s+([+-]?[\d.eE+-]+)/);
    if (fm) {
      const fv = parseFloat(fm[1]);
      if (Number.isFinite(fv)) { out.fermiEv = fv; break; }
    }
  }
  const sgM = txt.match(/Full crystallographic space group\s*=\s*([^\r\n]+)/i) || txt.match(/Space group of crystal\s*=\s*([^\r\n]+)/i);
  if (sgM) out.spaceGroup = sgM[1].trim().split(",")[0].trim();
  const actSgM = txt.match(/Active space group of calculation\s*=\s*([^\r\n]+)/i);
  if (actSgM) out.activeSpaceGroup = actSgM[1].trim().split(",")[0].trim();

  // 2) Last Unit Cell block (Real Lattice, Lattice parameters, Volume, Fractional Atoms)
  const realLatMatches = [...txt.matchAll(/Real Lattice\(A\)[\s\S]*?\r?\n\s*([+-]?[\d.]+)\s+([+-]?[\d.]+)\s+([+-]?[\d.]+)[^\n]*\r?\n\s*([+-]?[\d.]+)\s+([+-]?[\d.]+)\s+([+-]?[\d.]+)[^\n]*\r?\n\s*([+-]?[\d.]+)\s+([+-]?[\d.]+)\s+([+-]?[\d.]+)/gi)];
  if (realLatMatches.length) {
    const m = realLatMatches[realLatMatches.length - 1];
    out.cellVectors = [
      [parseFloat(m[1]), parseFloat(m[2]), parseFloat(m[3])],
      [parseFloat(m[4]), parseFloat(m[5]), parseFloat(m[6])],
      [parseFloat(m[7]), parseFloat(m[8]), parseFloat(m[9])]
    ];
  }
  const abcMatches = [...txt.matchAll(/a\s*=\s*([\d.]+)\s+alpha\s*=\s*([\d.]+)[\s\S]*?b\s*=\s*([\d.]+)\s+beta\s*=\s*([\d.]+)[\s\S]*?c\s*=\s*([\d.]+)\s+gamma\s*=\s*([\d.]+)/gi)];
  if (abcMatches.length) {
    const m = abcMatches[abcMatches.length - 1];
    out.latticeParams = {
      a: parseFloat(m[1]), alpha: parseFloat(m[2]),
      b: parseFloat(m[3]), beta: parseFloat(m[4]),
      c: parseFloat(m[5]), gamma: parseFloat(m[6])
    };
  }
  const volMatches = [...txt.matchAll(/Current cell volume\s*=\s*([\d.]+)/gi)];
  if (volMatches.length) out.cellVolA3 = parseFloat(volMatches[volMatches.length - 1][1]);

  // Fractional coordinates of atoms (last occurrence)
  const atomBlocks = [...txt.matchAll(/Fractional coordinates of atoms[\s\S]*?x-+\s*x\r?\n([\s\S]*?)x{10,}/gi)];
  if (atomBlocks.length) {
    const body = atomBlocks[atomBlocks.length - 1][1];
    for (const line of body.split(/\r?\n/)) {
      const am = line.match(/x\s+([A-Za-z]{1,2})\s+(\d+)\s+([+-]?[\d.]+)\s+([+-]?[\d.]+)\s+([+-]?[\d.]+)\s+x/);
      if (am) {
        out.atoms.push({
          el: am[1], ion: parseInt(am[2], 10),
          u: parseFloat(am[3]), v: parseFloat(am[4]), w: parseFloat(am[5])
        });
      }
    }
  }

  // 3) Berry Phase Polarisation Block (exact CASTEP format!)
  const berryIdx = txt.lastIndexOf("Berry phase polarisation calculation");
  if (berryIdx !== -1) {
    const sec = txt.slice(berryIdx, berryIdx + 3500);
    const gRe = /G_(\d):\s*\(\s*([+-]?[\d.]+)\s*,\s*([+-]?[\d.]+)\s*,\s*([+-]?[\d.]+)\s*\)\s+([+-]?[\d.]+)\s+([+-]?[\d.]+)\s+([+-]?[\d.]+)\s*\(\s*([+-]?[\d.]+)\s*\)/g;
    let gm;
    while ((gm = gRe.exec(sec)) !== null) {
      out.recipRows.push({
        label: `G_${gm[1]}`,
        dir: [parseFloat(gm[2]), parseFloat(gm[3]), parseFloat(gm[4])],
        elec: parseFloat(gm[5]),
        ionic: parseFloat(gm[6]),
        total: parseFloat(gm[7]),
        quantum: parseFloat(gm[8])
      });
    }
    const parseCartSet = (unitRe) => {
      const iM = sec.match(new RegExp(`Ionic\\s+Polarisation\\s*\\(Cartesian Basis\\):\\s*([+-]?[\\d.]+)\\s+([+-]?[\\d.]+)\\s+([+-]?[\\d.]+)\\s*\\(${unitRe}\\)`, "i"));
      const eM = sec.match(new RegExp(`Elec\\s+Polarisation\\s*\\(Cartesian Basis\\):\\s*([+-]?[\\d.]+)\\s+([+-]?[\\d.]+)\\s+([+-]?[\\d.]+)\\s*\\(${unitRe}\\)`, "i"));
      const tM = sec.match(new RegExp(`Total\\s+Polarisation\\s*\\(Cartesian Basis\\):\\s*([+-]?[\\d.]+)\\s+([+-]?[\\d.]+)\\s+([+-]?[\\d.]+)\\s*\\(${unitRe}\\)`, "i"));
      if (!tM) return null;
      return {
        ionic: iM ? [parseFloat(iM[1]), parseFloat(iM[2]), parseFloat(iM[3])] : [0, 0, 0],
        elec:  eM ? [parseFloat(eM[1]), parseFloat(eM[2]), parseFloat(eM[3])] : [0, 0, 0],
        total: [parseFloat(tM[1]), parseFloat(tM[2]), parseFloat(tM[3])]
      };
    };
    out.cartBohr = parseCartSet("e/bohr\\^2");
    out.cartCm2  = parseCartSet("C/m\\^2");
    if (out.cartCm2 || out.cartBohr || out.recipRows.length) out.hasBerry = true;
  }

  // 4) Mulliken Atomic Charges (last table — handles BOTH non-spin and spin-polarized "up:/dn:" tables!)
  const mulBlocks = [...txt.matchAll(/Atomic Populations \(Mulliken\)[\s\S]*?={10,}\r?\n([\s\S]*?)={10,}/gi)];
  if (mulBlocks.length) {
    const body = mulBlocks[mulBlocks.length - 1][1];
    for (const line of body.split(/\r?\n/)) {
      const m = line.trim().match(/^([A-Za-z]{1,2})\s+(\d+)\s+(?:up:\s+)?([+-]?[\d.]+)\s+([+-]?[\d.]+)\s+([+-]?[\d.]+)\s+([+-]?[\d.]+)\s+([+-]?[\d.]+)\s+([+-]?[\d.]+)/i);
      if (m) {
        out.mullikenCharges.push({ el: m[1], ion: parseInt(m[2], 10), charge: parseFloat(m[8]) });
      }
    }
  }

  // 5) Iterative / Standard Hirshfeld Charges (last table)
  const hirBlocks = [...txt.matchAll(/Hirshfeld Analysis[\s\S]*?={10,}\r?\n([\s\S]*?)={10,}/gi)];
  if (hirBlocks.length) {
    const body = hirBlocks[hirBlocks.length - 1][1];
    for (const line of body.split(/\r?\n/)) {
      const m = line.trim().match(/^([A-Za-z]{1,2})\s+(\d+)\s+([+-]?[\d.]+)/);
      if (m) {
        out.hirshfeldCharges.push({ el: m[1], ion: parseInt(m[2], 10), charge: parseFloat(m[3]) });
      }
    }
  }

  // 6) Optional Born Effective Charges (from DFPT Phonon/E-field CASTEP runs)
  const bornIdx = txt.lastIndexOf("Born Effective Charges");
  if (bornIdx !== -1) {
    const bSec = txt.slice(bornIdx, bornIdx + 4000);
    const bLines = bSec.split(/\r?\n/);
    for (let i = 0; i < bLines.length - 2; i++) {
      const m1 = bLines[i].trim().match(/^([A-Za-z]{1,2})\s+(\d+)\s+([+-]?[\d.]+)\s+([+-]?[\d.]+)\s+([+-]?[\d.]+)/);
      if (m1) {
        const m2 = bLines[i + 1].trim().match(/^([+-]?[\d.]+)\s+([+-]?[\d.]+)\s+([+-]?[\d.]+)/);
        const m3 = bLines[i + 2].trim().match(/^([+-]?[\d.]+)\s+([+-]?[\d.]+)\s+([+-]?[\d.]+)/);
        if (m2 && m3) {
          out.bornCharges.push({
            el: m1[1], ion: parseInt(m1[2], 10),
            tensor: [
              [parseFloat(m1[3]), parseFloat(m1[4]), parseFloat(m1[5])],
              [parseFloat(m2[1]), parseFloat(m2[2]), parseFloat(m2[3])],
              [parseFloat(m3[1]), parseFloat(m3[2]), parseFloat(m3[3])]
            ]
          });
          i += 2;
        }
      }
    }
  }

  // 7) Cartesian Atomic Forces (last Forces block, eV/Å)
  const fBlocks = [...txt.matchAll(/\*{5,}\s*(?:Symmetrised\s+)?Forces\s*\*{5,}[\s\S]*?x\s+y\s+z\s*\*([\s\S]*?)\*{10,}/gi)];
  if (fBlocks.length) {
    const body = fBlocks[fBlocks.length - 1][1];
    for (const line of body.split(/\r?\n/)) {
      const fm = line.match(/\*\s*([A-Za-z]{1,2})\s+(\d+)\s+([+-]?[\d.]+)\s+([+-]?[\d.]+)\s+([+-]?[\d.]+)\s*\*/);
      if (fm) {
        out.forces.push({
          el: fm[1], ion: parseInt(fm[2], 10),
          fx: parseFloat(fm[3]), fy: parseFloat(fm[4]), fz: parseFloat(fm[5])
        });
      }
    }
  }

  // 8) Mulliken Bond Populations & Bond Lengths (last block)
  const bondBlocks = [...txt.matchAll(/Bond\s+Population\s+Length\s*\(A\)\s*\r?\n\s*={10,}\r?\n([\s\S]*?)={10,}/gi)];
  if (bondBlocks.length) {
    const body = bondBlocks[bondBlocks.length - 1][1];
    for (const line of body.split(/\r?\n/)) {
      const bm = line.trim().match(/^([A-Za-z]{1,2}\s+\d+)\s+--\s+([A-Za-z]{1,2}\s+\d+)\s+([+-]?[\d.]+)\s+([\d.]+)/);
      if (bm) {
        out.bonds.push({
          a: bm[1].replace(/\s+/g, ""),
          b: bm[2].replace(/\s+/g, ""),
          pop: parseFloat(bm[3]),
          lengthA: parseFloat(bm[4])
        });
      }
    }
  }

  // 8b) Optional DFPT Optical / DC Dielectric Tensors, Piezoelectric e_ij & Elastic C_ij
  const parse3x3After = (re) => {
    const mAll = [...txt.matchAll(re)];
    if (!mAll.length) return null;
    const idx = mAll[mAll.length - 1].index;
    const sec = txt.slice(idx, idx + 1200).split(/\r?\n/);
    const rows = [];
    for (const line of sec) {
      const rm = line.trim().match(/^(?:[xyzXYZ]\s+)?([+-]?[\d.]+(?:[eE][+-]?\d+)?)\s+([+-]?[\d.]+(?:[eE][+-]?\d+)?)\s+([+-]?[\d.]+(?:[eE][+-]?\d+)?)(?:\s|$)/);
      if (rm) {
        const vals = [parseFloat(rm[1]), parseFloat(rm[2]), parseFloat(rm[3])];
        if (vals.every(Number.isFinite)) rows.push(vals);
        if (rows.length === 3) break;
      }
    }
    return rows.length === 3 ? rows : null;
  };
  out.opticalEps = parse3x3After(/Optical\s+Permittivity\s*\([^)]*\)|Optical\s+Dielectric\s+(?:Constant|Tensor)|Electronic\s+Dielectric\s+Tensor/gi);
  out.staticEps  = parse3x3After(/DC\s+Permittivity\s*\([^)]*\)|Static\s+Dielectric\s+(?:Constant|Tensor)/gi);

  // Piezoelectric stress tensor e_ij (3x6 Voigt, C/m^2) — prefer Proper over Improper if both are printed
  const properPiezo = [...txt.matchAll(/Proper\s+Piezoelectric\s+(?:Tensor|Stress\s+Constants|Moduli)[^\r\n]*/gi)];
  const piezoRe = /Piezoelectric\s+(?:Tensor|Stress\s+Constants|Moduli)[^\r\n]*/gi;
  const piezoMatches = properPiezo.length ? properPiezo : [...txt.matchAll(piezoRe)];
  if (piezoMatches.length) {
    const sec = txt.slice(piezoMatches[piezoMatches.length - 1].index, piezoMatches[piezoMatches.length - 1].index + 2400).split(/\r?\n/);
    const rows = [];
    for (const line of sec) {
      const nums = line.trim().match(/[+-]?\d+\.\d+(?:[eE][+-]?\d+)?/g);
      if (nums && nums.length >= 6) {
        const row6 = nums.slice(0, 6).map(Number);
        if (row6.every(Number.isFinite)) rows.push(row6);
        if (rows.length === 3) break;
      }
    }
    if (rows.length === 3) out.piezoTensor = rows;
  }

  // Elastic stiffness tensor C_ij (6x6 Voigt, GPa)
  const elasRe = /Elastic\s+Stiffness\s+Constants\s*\(GPa\)|Elastic\s+Constants\s*\(GPa\)/gi;
  const elasMatches = [...txt.matchAll(elasRe)];
  if (elasMatches.length) {
    const sec = txt.slice(elasMatches[elasMatches.length - 1].index, elasMatches[elasMatches.length - 1].index + 3200).split(/\r?\n/);
    const rows = [];
    for (const line of sec) {
      const nums = line.trim().match(/[+-]?\d+\.\d+(?:[eE][+-]?\d+)?/g);
      if (nums && nums.length >= 6) {
        const row6 = nums.slice(0, 6).map(Number);
        if (row6.every(Number.isFinite)) rows.push(row6);
        if (rows.length === 6) break;
      }
    }
    if (rows.length === 6) out.elasticStiffness = rows;
  }

  // Compute piezoelectric strain tensor d_ij = sum_k e_ik * S_kj * 1000 (pC/N) when both e_ij and C_ij are available
  if (out.piezoTensor && out.elasticStiffness) {
    const inv6 = (M) => {
      const n = 6;
      const A = M.map((r, i) => [...r, ...Array.from({ length: n }, (_, j) => (i === j ? 1 : 0))]);
      for (let col = 0; col < n; col++) {
        let piv = col;
        for (let r = col + 1; r < n; r++) if (Math.abs(A[r][col]) > Math.abs(A[piv][col])) piv = r;
        if (Math.abs(A[piv][col]) < 1e-10) return null;
        [A[col], A[piv]] = [A[piv], A[col]];
        const div = A[col][col];
        for (let j = 0; j < 2 * n; j++) A[col][j] /= div;
        for (let r = 0; r < n; r++) {
          if (r === col) continue;
          const fac = A[r][col];
          for (let j = 0; j < 2 * n; j++) A[r][j] -= fac * A[col][j];
        }
      }
      return A.map(r => r.slice(n));
    };
    const S6 = inv6(out.elasticStiffness); // GPa^-1
    if (S6) {
      out.piezoStrainD = [0, 1, 2].map(i =>
        [0, 1, 2, 3, 4, 5].map(j => {
          let sum = 0;
          for (let k = 0; k < 6; k++) sum += out.piezoTensor[i][k] * S6[k][j];
          return sum * 1000.0; // (C/m^2)/(10^9 N/m^2) = 10^-9 C/N = 1000 pC/N
        })
      );
    }
  }

  // 9) In-plane Area A_xy (Å²) & chemical formula
  if (out.cellVectors && out.cellVectors.length === 3) {
    const a1 = out.cellVectors[0], a2 = out.cellVectors[1];
    const cx = a1[1] * a2[2] - a1[2] * a2[1];
    const cy = a1[2] * a2[0] - a1[0] * a2[2];
    const cz = a1[0] * a2[1] - a1[1] * a2[0];
    out.cellAreaA2 = Math.hypot(cx, cy, cz);
    if (!out.cellVolA3) {
      const a3 = out.cellVectors[2];
      out.cellVolA3 = Math.abs(cx * a3[0] + cy * a3[1] + cz * a3[2]);
    }
  } else if (out.cellVolA3 && out.latticeParams?.c) {
    out.cellAreaA2 = out.cellVolA3 / out.latticeParams.c;
  }
  if (out.atoms.length) {
    const cnt = {};
    out.atoms.forEach(a => { cnt[a.el] = (cnt[a.el] || 0) + 1; });
    out.formula = Object.entries(cnt).map(([e, n]) => n > 1 ? `${e}${n}` : e).join("");
  }

  return out;
}
window.parseCastepPolarizationData = parseCastepPolarizationData;

// ============================================================================
// 2. Core Physics Engine: Slab Auto-Centering, Work Functions, Potential Wells,
//    Helmholtz Dipole & Cross-Method Polarization Synthesis
// ============================================================================

function _ppGetActiveJob() {
  const st = _ppGetStudioState();
  if (!st || !Array.isArray(st.jobs)) return null;
  return st.jobs.find(j => j.id === st.activeJobId) || null;
}

function _ppExtractCrystalInfo(job, polar) {
  let vecs = polar?.cellVectors || null;
  let atoms = (polar?.atoms || []).map(a => ({ ...a }));
  let formula = "";
  let vol = polar?.cellVolA3 || null;

  // Fallback to active CASTEP_STUDIO_STATE structure or job cell/xsd
  const stStruct = _ppGetStudioState()?.structure;
  if ((!vecs || !atoms.length) && stStruct && stStruct.vectors && stStruct.atoms?.length) {
    if (!vecs) vecs = stStruct.vectors;
    if (!atoms.length) {
      atoms = stStruct.atoms.map((a, idx) => ({
        el: a.element || a.el || "X",
        ion: idx + 1,
        u: a.x ?? a.u ?? 0,
        v: a.y ?? a.v ?? 0,
        w: a.z ?? a.w ?? 0
      }));
    }
    if (stStruct.formula) formula = stStruct.formula;
  }
  if (!vecs && job?.cell_text && typeof parseCastepCellText === "function") {
    const ps = parseCastepCellText(job.cell_text, job.seed);
    if (ps?.vectors) vecs = ps.vectors;
    if (!atoms.length && ps?.atoms?.length) {
      atoms = ps.atoms.map((a, idx) => ({ el: a.element, ion: idx + 1, u: a.x, v: a.y, w: a.z }));
    }
    if (!formula && ps?.formula) formula = ps.formula;
  }
  if (!formula && atoms.length) {
    const cnt = {};
    atoms.forEach(a => { cnt[a.el] = (cnt[a.el] || 0) + 1; });
    formula = Object.entries(cnt).map(([e, n]) => n > 1 ? `${e}${n}` : e).join("");
  }
  if (!formula) formula = job?.material || job?.seed || "Structure";
  if (!vecs) vecs = [[3.268, 0, 0], [-1.634, 2.830, 0], [0, 0, 18.752]];

  const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
  const dot = (a, b) => a[0]*b[0] + a[1]*b[1] + a[2]*b[2];
  const norm = (a) => Math.hypot(a[0], a[1], a[2]);
  const aLen = norm(vecs[0]), bLen = norm(vecs[1]), cLen = norm(vecs[2]);
  if (!vol || vol <= 0) vol = Math.abs(dot(vecs[0], cross(vecs[1], vecs[2]))) || (aLen * bLen * cLen);
  const areaXY = norm(cross(vecs[0], vecs[1])) || (vol / Math.max(1e-6, cLen));

  // Unwrap atomic z coordinates across PBC so the slab is contiguous
  const mod1 = (x) => ((x % 1) + 1) % 1;
  let atomsUnwrapped = atoms.map(a => ({ ...a, wMod: mod1(a.w) }));
  if (atomsUnwrapped.length >= 2) {
    const sortedW = [...atomsUnwrapped].map(a => a.wMod).sort((a, b) => a - b);
    let maxGap = -1, cutW = 0;
    for (let i = 0; i < sortedW.length; i++) {
      const next = (i + 1 < sortedW.length) ? sortedW[i + 1] : (sortedW[0] + 1.0);
      const gap = next - sortedW[i];
      if (gap > maxGap) { maxGap = gap; cutW = mod1(sortedW[i] + gap * 0.5); }
    }
    atomsUnwrapped = atomsUnwrapped.map(a => {
      let wu = a.wMod - cutW;
      if (wu < 0) wu += 1.0;
      return { ...a, wSlab: wu, zSlabA: wu * cLen };
    });
    const meanZ = atomsUnwrapped.reduce((s, a) => s + a.zSlabA, 0) / atomsUnwrapped.length;
    atomsUnwrapped.forEach(a => { a.dzRelA = a.zSlabA - meanZ; });
  } else if (atomsUnwrapped.length === 1) {
    atomsUnwrapped[0].wSlab = 0.5;
    atomsUnwrapped[0].zSlabA = 0.5 * cLen;
    atomsUnwrapped[0].dzRelA = 0;
  }

  // Group atoms into distinct atomic layers along z (tolerance 0.20 Å)
  const sortedByZ = [...atomsUnwrapped].sort((a, b) => a.zSlabA - b.zSlabA);
  const layers = [];
  for (const at of sortedByZ) {
    const last = layers[layers.length - 1];
    if (last && Math.abs(at.zSlabA - last.meanZA) <= 0.22) {
      last.atoms.push(at);
      last.meanZA = last.atoms.reduce((s, x) => s + x.zSlabA, 0) / last.atoms.length;
      if (!last.els.includes(at.el)) last.els.push(at.el);
    } else {
      layers.push({ meanZA: at.zSlabA, els: [at.el], atoms: [at] });
    }
  }
  layers.forEach(L => { L.label = L.els.join("/"); });

  const dOuterA = layers.length >= 2 ? (layers[layers.length - 1].meanZA - layers[0].meanZA) : 0;
  const rTop = layers.length ? (PP_VDW_RADII[layers[layers.length - 1].els[0]] || 1.85) : 1.85;
  const rBot = layers.length ? (PP_VDW_RADII[layers[0].els[0]] || 1.85) : 1.85;
  const tEffAutoA = layers.length >= 2 ? (dOuterA + rTop + rBot) : Math.min(cLen, 6.5);

  // Build formula if missing
  if (!formula && atoms.length) {
    const cnt = {};
    atoms.forEach(a => { cnt[a.el] = (cnt[a.el] || 0) + 1; });
    formula = Object.entries(cnt).map(([e, n]) => n > 1 ? `${e}${n}` : e).join("");
  }

  return {
    formula: formula || "Structure",
    vecs, aLen, bLen, cLen, vol, areaXY,
    atoms: atomsUnwrapped,
    layers,
    dOuterA,
    tEffAutoA
  };
}

function _ppProcessPotentialCurve(rawPot, crys, opts) {
  if (!rawPot || !rawPot.xRaw || rawPot.xRaw.length < 8) return null;
  const cLen = rawPot.axis === "a" ? crys.aLen : (rawPot.axis === "b" ? crys.bLen : crys.cLen);

  // Normalize x to [0, 1) periodic grid
  const nRaw = rawPot.xRaw.length;
  const xMin0 = rawPot.xRaw[0], xMax0 = rawPot.xRaw[nRaw - 1];
  const rawSpan = Math.max(1e-6, xMax0 - xMin0);

  // Drop duplicate periodic endpoint if first and last coincide
  let uArr = [], vArr = [];
  for (let i = 0; i < nRaw; i++) {
    const u = rawPot.isFractional ? ((rawPot.xRaw[i] % 1) + 1) % 1 : (rawPot.xRaw[i] - xMin0) / rawSpan;
    if (i === nRaw - 1 && Math.abs(((rawPot.xRaw[i] - rawPot.xRaw[0]) % 1)) < 1e-3 && rawPot.isFractional) continue;
    uArr.push(u);
    vArr.push(rawPot.vRawEv[i]);
  }
  // Sort by u in [0, 1)
  const order = uArr.map((u, i) => ({ u, v: vArr[i] })).sort((a, b) => a.u - b.u);
  const N = order.length;

  // Auto-detect vacuum center: find the contiguous region where V(u) is near the top 18% of its range (vacuum plateau)
  // AND farthest from the deepest atomic potential well!
  const vMin = Math.min(...order.map(p => p.v));
  const vMax = Math.max(...order.map(p => p.v));
  const vSpan = Math.max(1e-4, vMax - vMin);

  // Compute circular center of mass strongly weighted toward deep atomic cores so asymmetric vacuum ringing never biases Auto-Center
  let sumSin = 0, sumCos = 0, sumW = 0;
  for (let i = 0; i < N; i++) {
    const depthFrac = Math.max(0, (vMax - order[i].v) / vSpan);
    const wSlab = depthFrac > 0.35 ? Math.pow(depthFrac, 3.5) : 0;
    const ang = order[i].u * 2 * Math.PI;
    sumCos += wSlab * Math.cos(ang);
    sumSin += wSlab * Math.sin(ang);
    sumW += wSlab;
  }
  let slabCenterU = 0.5;
  if (sumW > 1e-6 && Math.hypot(sumCos, sumSin) > 1e-5) {
    slabCenterU = (Math.atan2(sumSin, sumCos) / (2 * Math.PI) + 1) % 1;
  }
  // Putting the slab center at u = 0.50 means shifting u -> (u - slabCenterU + 0.5) mod 1
  const autoShiftU = opts.autoCenter ? ((0.5 - slabCenterU + 1) % 1) : 0;
  const userShiftU = ((opts.shiftPct || 0) / 100) % 1;
  const totalShiftU = (autoShiftU + userShiftU + 2) % 1;

  let shifted = order.map(p => {
    let uNew = (p.u + totalShiftU) % 1;
    if (opts.flipZ) uNew = (1.0 - uNew) % 1;
    return { u: uNew, v: p.v };
  }).sort((a, b) => a.u - b.u);

  // Append clean periodic closing point at u = 1.0
  if (shifted.length && shifted[shifted.length - 1].u < 0.999) {
    shifted.push({ u: 1.0, v: shifted[0].v });
  }

  // Helper: IRLS Huber linear fit y(z) = y0 + slope * (z - z0)
  const fitHuberLine = (ptsZ, z0) => {
    if (!ptsZ.length) return { intercept: 0, slope: 0 };
    if (ptsZ.length === 1) return { intercept: ptsZ[0].v, slope: 0 };
    const n = ptsZ.length;
    const w = new Array(n).fill(1.0);
    let intercept = ptsZ.reduce((s, p) => s + p.v, 0) / n;
    let slope = 0;
    for (let it = 0; it < 6; it++) {
      let sw = 0, sx = 0, sy = 0, sxx = 0, sxy = 0;
      for (let i = 0; i < n; i++) {
        const x = ptsZ[i].z - z0, y = ptsZ[i].v, wi = w[i];
        sw += wi; sx += wi * x; sy += wi * y; sxx += wi * x * x; sxy += wi * x * y;
      }
      const det = sw * sxx - sx * sx;
      if (Math.abs(det) > 1e-12) {
        slope = (sw * sxy - sx * sy) / det;
        intercept = (sy - slope * sx) / sw;
      } else {
        intercept = sw > 0 ? sy / sw : intercept;
        slope = 0;
      }
      const res = ptsZ.map(p => Math.abs(p.v - (intercept + slope * (p.z - z0))));
      const med = [...res].sort((a, b) => a - b)[Math.floor(n / 2)] || 0;
      const delta = Math.max(0.03, med * 1.6);
      for (let i = 0; i < n; i++) {
        w[i] = res[i] <= delta ? 1.0 : (delta / Math.max(1e-9, res[i]));
      }
    }
    return { intercept, slope };
  };

  // Smooth C2 quintic Hermite step: 0 at t<=0, 1 at t>=1, first & second derivatives = 0 at endpoints
  const quinticStep = (t) => {
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    return t * t * t * (10 + t * (-15 + 6 * t));
  };

  // Detect true atomic core bounds [uAtomL, uAtomR] immune to vacuum slopes or deep boundary sawtooth ringing!
  // Walk outward from deepest core minimum wellIdx with:
  //   1) tighter deep-core threshold (vMin + 0.50 * vSpan)
  //   2) total physical slab span guard (never wider than dOuterA + 1.4 Å across BOTH sides combined)
  //   3) vacuum-gap barrier guard (stop immediately if curve climbs onto a high vacuum plateau > 0.9 Å so outer ringing troughs can NEVER be annexed as core wells!)
  const M = shifted.length;
  const dzAvg = cLen / Math.max(8, M - 1);
  const wellIdx = shifted.reduce((bi, p, i) => (p.v < shifted[bi].v ? i : bi), 0);
  const coreWellThresh = vMin + 0.50 * vSpan;
  const highVacWall = vMin + 0.66 * vSpan;
  const highVacFloor = vMin + 0.56 * vSpan;
  const vacGapPts = Math.max(4, Math.round(0.95 / Math.max(0.025, dzAvg)));
  const maxTotalSlabU = (crys && crys.dOuterA > 0.5)
    ? Math.min(0.76, (crys.dOuterA + 1.4) / cLen)
    : 0.58;

  let iCoreL = wellIdx, iCoreR = wellIdx;
  {
    let vacRun = 0, hitVacBar = false;
    for (let i = wellIdx; i >= 0; i--) {
      if ((shifted[wellIdx].u - shifted[i].u) > maxTotalSlabU) break;
      if (shifted[i].v >= highVacWall) vacRun++;
      else if (shifted[i].v < highVacFloor) vacRun = 0;
      if (vacRun >= vacGapPts) { hitVacBar = true; break; }
      if (!hitVacBar && shifted[i].v <= coreWellThresh) iCoreL = i;
    }
  }
  {
    let vacRun = 0, hitVacBar = false;
    for (let i = wellIdx; i < M; i++) {
      if ((shifted[i].u - shifted[wellIdx].u) > maxTotalSlabU) break;
      if (shifted[i].v >= highVacWall) vacRun++;
      else if (shifted[i].v < highVacFloor) vacRun = 0;
      if (vacRun >= vacGapPts) { hitVacBar = true; break; }
      if (!hitVacBar && shifted[i].v <= coreWellThresh) iCoreR = i;
    }
  }
  // If both sides together still exceeded known crystal width (e.g. off-center wellIdx), trim whichever edge is shallower until total width fits
  while ((shifted[iCoreR].u - shifted[iCoreL].u) > maxTotalSlabU && (iCoreR - iCoreL) > 6) {
    if (shifted[iCoreL].v >= shifted[iCoreR].v) iCoreL++;
    else iCoreR--;
  }
  // Re-snap iCoreL / iCoreR strictly to actual local deep minima (rather than steep slope crossings)
  while (iCoreL > 1 && shifted[iCoreL - 1].v < shifted[iCoreL].v) iCoreL--;
  while (iCoreL < wellIdx && shifted[iCoreL + 1].v < shifted[iCoreL].v && shifted[iCoreL + 1].v <= coreWellThresh) iCoreL++;
  while (iCoreR < M - 2 && shifted[iCoreR + 1].v < shifted[iCoreR].v) iCoreR++;
  while (iCoreR > wellIdx && shifted[iCoreR - 1].v < shifted[iCoreR].v && shifted[iCoreR - 1].v <= coreWellThresh) iCoreR--;

  let uAtomL = shifted[iCoreL].u, uAtomR = shifted[iCoreR].u;
  if (uAtomR - uAtomL < 0.04 && crys && crys.dOuterA > 0.5) {
    const halfU = 0.5 * (crys.dOuterA / cLen);
    uAtomL = Math.max(0.05, shifted[wellIdx].u - halfU);
    uAtomR = Math.min(0.95, shifted[wellIdx].u + halfU);
  }

  // Electronic exit planes (~2.55 Å outside outermost atomic core minima)
  const tailPadU = Math.min(0.145, 2.55 / Math.max(4.0, cLen));
  const uSlabL = Math.max(0.035, uAtomL - tailPadU);
  const uSlabR = Math.min(0.965, uAtomR + tailPadU);

  // Precompute grid-invariant kink / sawtooth / ringing metrics across the entire grid
  const chordDev = new Array(M).fill(0);
  const slopeJump = new Array(M).fill(0);
  const s1Arr = new Array(M).fill(0);
  const s2Arr = new Array(M).fill(0);
  const excess5 = new Array(M).fill(0);
  const tv5Arr = new Array(M).fill(0);
  const excessWide = new Array(M).fill(0);
  const edgeSlopeArr = new Array(M).fill(0);
  for (let i = 1; i < M - 1; i++) {
    const dz1 = Math.max(1e-4, (shifted[i].u - shifted[i - 1].u) * cLen);
    const dz2 = Math.max(1e-4, (shifted[i + 1].u - shifted[i].u) * cLen);
    const s1 = (shifted[i].v - shifted[i - 1].v) / dz1;
    const s2 = (shifted[i + 1].v - shifted[i].v) / dz2;
    const vLin = shifted[i - 1].v + (shifted[i + 1].v - shifted[i - 1].v) * (dz1 / (dz1 + dz2));
    s1Arr[i] = s1; s2Arr[i] = s2;
    chordDev[i] = Math.abs(shifted[i].v - vLin); // grid-invariant energy deviation from local chord (eV)
    slopeJump[i] = Math.abs(s2 - s1);            // eV/Å slope kink magnitude
    edgeSlopeArr[i] = Math.max(Math.abs(s1), Math.abs(s2));
  }
  const winHalf = Math.max(2, Math.min(4, Math.round(0.16 / Math.max(0.02, dzAvg))));
  for (let i = winHalf; i < M - winHalf; i++) {
    let tv = 0;
    for (let k = i - winHalf; k < i + winHalf; k++) tv += Math.abs(shifted[k + 1].v - shifted[k].v);
    tv5Arr[i] = tv;
    excess5[i] = tv - Math.abs(shifted[i + winHalf].v - shifted[i - winHalf].v);
  }
  const winWide = Math.max(winHalf + 2, Math.min(9, Math.round(0.45 / Math.max(0.02, dzAvg))));
  for (let i = winWide; i < M - winWide; i++) {
    let tvW = 0;
    for (let k = i - winWide; k < i + winWide; k++) tvW += Math.abs(shifted[k + 1].v - shifted[k].v);
    excessWide[i] = tvW - Math.abs(shifted[i + winWide].v - shifted[i - winWide].v);
  }

  let idxExitL = shifted.findIndex(p => p.u >= uSlabL);
  if (idxExitL < 2) idxExitL = Math.min(M - 1, Math.max(2, Math.floor(uSlabL * M)));
  let idxExitR = shifted.findIndex(p => p.u >= uSlabR);
  if (idxExitR < 0) idxExitR = Math.max(2, M - 3);

  // Scan IMMEDIATELY outside the lower steep core well wall (starting ~1.05 Å outside uAtomL/R when V >= coreWellThresh)
  // while sparing natural concave-down atomic shoulder rolloff inside distA < 2.65 Å!
  const wallStartPadIdx = Math.max(2, Math.round(1.05 / Math.max(0.025, dzAvg)));
  const isVacKinkAt = (i, distFromAtomA, outCurvSign, seenReversals, dvSpanRecent) => {
    const isConcaveUpSpike = chordDev[i] > 0.042 && outCurvSign > 1.85;
    const isSharpVacKink = distFromAtomA >= 2.65 && chordDev[i] > 0.038 && slopeJump[i] > 1.75;
    const isLocalSawtooth = excess5[i] > 0.085 && tv5Arr[i] > 0.13;
    const isWideRipple = excessWide[i] > 0.22;
    const isBoundaryWall = edgeSlopeArr[i] > 4.5 && distFromAtomA > 2.4;
    const isMultiFlip = seenReversals >= 2 && dvSpanRecent > 0.16;
    return isConcaveUpSpike || isSharpVacKink || isLocalSawtooth || isWideRipple || isBoundaryWall || isMultiFlip;
  };

  // Right outward scan (starting at upper half of right wall -> M-2)
  const edgeCutMinR = Math.max(idxExitR + 2, Math.floor(0.965 * M));
  let idxWallScanR = Math.min(M - 3, iCoreR + wallStartPadIdx);
  while (idxWallScanR < idxExitR && shifted[idxWallScanR].v < vMin + 0.54 * vSpan) idxWallScanR++;
  let cleanEndR = Math.min(M - 2, edgeCutMinR);
  {
    let seenSign = 0, flips = 0;
    for (let i = idxWallScanR; i < Math.min(M - 1, edgeCutMinR + 2); i++) {
      const dvStep = shifted[i].v - shifted[i - 1].v;
      const curSign = dvStep > 0.018 ? 1 : (dvStep < -0.018 ? -1 : 0);
      if (curSign !== 0 && seenSign !== 0 && curSign !== seenSign) flips++;
      if (curSign !== 0) seenSign = curSign;
      const distA = (shifted[i].u - uAtomR) * cLen;
      if (shifted[i].v >= vMin + 0.56 * vSpan && distA >= 1.25) {
        const outCurv = s2Arr[i] - s1Arr[i]; // >0 means concave-up trough/spike; <0 means smooth concave-down core shoulder
        const dvSpan = Math.abs(shifted[i].v - shifted[Math.max(0, i - 2)].v);
        if (isVacKinkAt(i, distA, outCurv, flips, dvSpan)) {
          cleanEndR = Math.max(idxWallScanR + 1, i - Math.max(3, winHalf + 1));
          break;
        }
      }
    }
  }

  // Left outward scan (starting at upper half of left wall -> 1)
  const edgeCutMaxL = Math.min(idxExitL - 2, Math.ceil(0.035 * M));
  let idxWallScanL = Math.max(2, iCoreL - wallStartPadIdx);
  while (idxWallScanL > idxExitL && shifted[idxWallScanL].v < vMin + 0.54 * vSpan) idxWallScanL--;
  let cleanStartL = Math.max(1, edgeCutMaxL);
  {
    let seenSign = 0, flips = 0;
    for (let i = idxWallScanL; i > Math.max(1, edgeCutMaxL - 2); i--) {
      const dvStep = shifted[i].v - shifted[i + 1].v; // outward direction (right-to-left)
      const curSign = dvStep > 0.018 ? 1 : (dvStep < -0.018 ? -1 : 0);
      if (curSign !== 0 && seenSign !== 0 && curSign !== seenSign) flips++;
      if (curSign !== 0) seenSign = curSign;
      const distA = (uAtomL - shifted[i].u) * cLen;
      if (shifted[i].v >= vMin + 0.56 * vSpan && distA >= 1.25) {
        const outCurv = (-s1Arr[i]) - (-s2Arr[i]); // outward slope change going left: >0 means concave-up trough/spike!
        const dvSpan = Math.abs(shifted[i].v - shifted[Math.min(M - 1, i + 2)].v);
        if (isVacKinkAt(i, distA, outCurv, flips, dvSpan)) {
          cleanStartL = Math.min(idxWallScanL - 1, i + Math.max(3, winHalf + 1));
          break;
        }
      }
    }
  }

  // Gather smooth, uncorrupted regression points on Left and Right vacuum.
  // Primary window: [cleanStartL .. idxExitL] (or [idxExitR .. cleanEndR]).
  // If a localized near-slab kink truncated the primary window (< 1.15 Å), include calm zero-curvature outer vacuum islands so IRLS Huber still recovers the exact vacuum plateau/slope cleanly!
  const gatherCleanVacuumPts = (iFrom, iTo, iFullLo, iFullHi) => {
    const prim = [];
    for (let i = Math.max(0, iFrom); i <= Math.min(M - 1, iTo); i++) {
      prim.push({ z: shifted[i].u * cLen, v: shifted[i].v });
    }
    const primSpanA = prim.length >= 2 ? Math.abs(prim[prim.length - 1].z - prim[0].z) : 0;
    if (prim.length >= 6 && primSpanA >= 1.15) return { pts: prim, spanA: primSpanA };

    // Collect calm low-curvature points across outer vacuum island(s), excluding any sawtooth spikes
    const calm = [];
    for (let i = Math.max(1, iFullLo); i <= Math.min(M - 2, iFullHi); i++) {
      if (chordDev[i] < 0.032 && excess5[i] < 0.065 && excessWide[i] < 0.14 && slopeJump[i] < 1.35 && edgeSlopeArr[i] < 3.2) {
        calm.push({ z: shifted[i].u * cLen, v: shifted[i].v });
      }
    }
    const combined = calm.length >= 6 ? calm : prim;
    const combSpanA = combined.length >= 2 ? Math.abs(combined[combined.length - 1].z - combined[0].z) : 0;
    return { pts: combined, spanA: combSpanA };
  };

  const zExitL = uSlabL * cLen;
  const zExitR = uSlabR * cLen;
  const vacSampleL = gatherCleanVacuumPts(cleanStartL, Math.min(idxExitL, idxWallScanL), Math.ceil(0.04 * M), idxExitL);
  const vacSampleR = gatherCleanVacuumPts(Math.max(idxExitR, idxWallScanR), cleanEndR, idxExitR, Math.floor(0.96 * M));
  const cleanPtsL = vacSampleL.pts;
  const cleanPtsR = vacSampleR.pts;

  // Evaluate IRLS Huber fit; if extreme close-to-slab ringing left < 0.9 Å of smooth points anywhere, anchor cleanly to flat plateau crest
  let fitL = fitHuberLine(cleanPtsL, Math.min(zExitL, shifted[cleanStartL]?.u * cLen || zExitL));
  if (vacSampleL.spanA < 0.95 && cleanPtsL.length) {
    const medL = [...cleanPtsL].sort((a, b) => a.v - b.v)[Math.floor(cleanPtsL.length / 2)].v;
    fitL = { intercept: medL, slope: 0 };
  } else {
    fitL = fitHuberLine(cleanPtsL, zExitL);
  }
  let fitR = fitHuberLine(cleanPtsR, zExitR);
  if (vacSampleR.spanA < 0.95 && cleanPtsR.length) {
    const medR = [...cleanPtsR].sort((a, b) => a.v - b.v)[Math.floor(cleanPtsR.length / 2)].v;
    fitR = { intercept: medR, slope: 0 };
  }

  const hasLeftRinging = cleanStartL > Math.ceil(0.045 * M);
  const hasRightRinging = cleanEndR < Math.floor(0.955 * M);
  const maxVacSlope = Math.max(Math.abs(fitL.slope), Math.abs(fitR.slope));
  const needsSlopeFixHint = hasLeftRinging || hasRightRinging || maxVacSlope > 0.08;

  // Apply Vacuum Slope & Sawtooth Rectification when requested ("flat" or "linear")
  const fixMode = opts.vacFixMode || "off";
  const preFixV = shifted.map(p => p.v);
  if (fixMode === "flat" || fixMode === "linear") {
    const zAtomLA = uAtomL * cLen;
    const zAtomRA = uAtomR * cLen;
    const zCleanLimL = shifted[cleanStartL].u * cLen;
    const zCleanLimR = shifted[cleanEndR].u * cLen;

    // Locate bump-free C2 quintic Hermite collar anchors walking OUTWARD from [iCoreL, iCoreR],
    // strictly clamped BEFORE zCleanLimL / zCleanLimR so NO post-kink zigzag ever leaks inside the collar!
    const outPadIdx = Math.round(0.75 / Math.max(0.03, dzAvg));
    let zFlatL = Math.max(zCleanLimL, zExitL);
    {
      let peakIdxL = Math.max(cleanStartL, Math.min(idxExitL, idxWallScanL));
      for (let i = iCoreL; i >= Math.max(cleanStartL, idxExitL - outPadIdx); i--) {
        if (preFixV[i] > preFixV[peakIdxL]) peakIdxL = i;
        if (preFixV[i] >= fitL.intercept - 0.03) {
          peakIdxL = i;
          break;
        }
      }
      zFlatL = Math.max(zCleanLimL, Math.min(zAtomLA - 0.55, shifted[peakIdxL].u * cLen));
    }
    const zJoinInL = Math.min(zAtomLA - 0.10, zFlatL + 1.55);

    let zFlatR = Math.min(zCleanLimR, zExitR);
    {
      let peakIdxR = Math.min(cleanEndR, Math.max(idxExitR, idxWallScanR));
      for (let i = iCoreR; i <= Math.min(cleanEndR, idxExitR + outPadIdx); i++) {
        if (preFixV[i] > preFixV[peakIdxR]) peakIdxR = i;
        if (preFixV[i] >= fitR.intercept - 0.03) {
          peakIdxR = i;
          break;
        }
      }
      zFlatR = Math.min(zCleanLimR, Math.max(zAtomRA + 0.55, shifted[peakIdxR].u * cLen));
    }
    const zJoinInR = Math.max(zAtomRA + 0.10, zFlatR - 1.55);

    // Boundaries for "linear" mode C2 anti-ringing extrapolation (strictly anchored before zCleanLimL/R!)
    const zRingCutL = Math.max(zCleanLimL, Math.max(zExitL * 0.15, shifted[cleanStartL].u * cLen));
    const zRingCutR = Math.min(zCleanLimR, Math.min(cLen - (cLen - zExitR) * 0.15, shifted[cleanEndR].u * cLen));
    const blendLinSpanL = Math.max(0.35, Math.min(0.85, Math.max(0.35, (zAtomLA - 0.5) - zRingCutL)));
    const blendLinSpanR = Math.max(0.35, Math.min(0.85, Math.max(0.35, zRingCutR - (zAtomRA + 0.5))));

    for (let i = 0; i < M; i++) {
      const z = shifted[i].u * cLen;
      const vOrig = preFixV[i];
      if (fixMode === "flat") {
        if (z <= zFlatL) {
          shifted[i].v = fitL.intercept;
        } else if (z < zJoinInL) {
          const s = quinticStep((z - zFlatL) / Math.max(0.15, zJoinInL - zFlatL));
          const vSafeL = Math.min(vOrig, fitL.intercept);
          shifted[i].v = (1 - s) * fitL.intercept + s * vSafeL;
        } else if (z >= zFlatR) {
          shifted[i].v = fitR.intercept;
        } else if (z > zJoinInR) {
          const s = quinticStep((zFlatR - z) / Math.max(0.15, zFlatR - zJoinInR));
          const vSafeR = Math.min(vOrig, fitR.intercept);
          shifted[i].v = (1 - s) * fitR.intercept + s * vSafeR;
        }
      } else {
        const targetL = fitL.intercept + fitL.slope * (z - zExitL);
        const targetR = fitR.intercept + fitR.slope * (z - zExitR);
        if (z <= zRingCutL) {
          shifted[i].v = targetL;
        } else if (z < zRingCutL + blendLinSpanL) {
          const s = quinticStep((z - zRingCutL) / blendLinSpanL);
          shifted[i].v = (1 - s) * targetL + s * vOrig;
        } else if (z >= zRingCutR) {
          shifted[i].v = targetR;
        } else if (z > zRingCutR - blendLinSpanR) {
          const s = quinticStep((zRingCutR - z) / blendLinSpanR);
          shifted[i].v = (1 - s) * targetR + s * vOrig;
        }
      }
    }
  }

  // Re-evaluate Left & Right Vacuum Plateaus from clean rectified/uncorrupted windows (never inside sawtooth ringing!)
  const percentile = (arr, q = 0.50) => {
    if (!arr.length) return null;
    const s = [...arr].sort((a, b) => a - b);
    const idx = Math.min(s.length - 1, Math.max(0, Math.round((s.length - 1) * q)));
    return s[idx];
  };
  let vacLeftEv = (fixMode === "flat" || fixMode === "linear")
    ? fitL.intercept
    : (cleanPtsL.length ? percentile(cleanPtsL.slice(0, Math.max(2, Math.ceil(cleanPtsL.length * 0.65))).map(p => p.v), 0.50) : null);
  let vacRightEv = (fixMode === "flat" || fixMode === "linear")
    ? fitR.intercept
    : (cleanPtsR.length ? percentile(cleanPtsR.slice(-Math.max(2, Math.ceil(cleanPtsR.length * 0.65))).map(p => p.v), 0.50) : null);

  // Respect exact XCD vacuum levels when fixMode is off and XCD provides them (and no severe slope corruption detected)
  if (fixMode === "off" && !needsSlopeFixHint && Number.isFinite(rawPot.vacTopEv) && Number.isFinite(rawPot.vacBotEv) && Number.isFinite(vacLeftEv) && Number.isFinite(vacRightEv)) {
    const hiX = Math.max(rawPot.vacTopEv, rawPot.vacBotEv);
    const loX = Math.min(rawPot.vacTopEv, rawPot.vacBotEv);
    if (vacLeftEv >= vacRightEv) { vacLeftEv = hiX; vacRightEv = loX; }
    else { vacLeftEv = loX; vacRightEv = hiX; }
  } else if (fixMode === "off" && !needsSlopeFixHint && Number.isFinite(rawPot.vacSingleEv) && (vacLeftEv === null || vacRightEv === null || Math.abs(vacLeftEv - vacRightEv) < 0.28)) {
    vacLeftEv = rawPot.vacSingleEv;
    vacRightEv = rawPot.vacSingleEv;
  } else if (vacLeftEv === null && vacRightEv === null) {
    const fallbackVac = Number.isFinite(rawPot.vacSingleEv) ? rawPot.vacSingleEv : vMax;
    vacLeftEv = fallbackVac; vacRightEv = fallbackVac;
  } else {
    if (vacLeftEv === null) vacLeftEv = vacRightEv;
    if (vacRightEv === null) vacRightEv = vacLeftEv;
  }

  const vacAvgEv = 0.5 * (vacLeftEv + vacRightEv);
  const deltaPhiEv = vacLeftEv - vacRightEv; // signed: >0 means Left vacuum is higher -> E_in points Left -> Right

  const fermiEv = Number.isFinite(rawPot.fermiEv) ? rawPot.fermiEv : (Number.isFinite(opts.fallbackFermiEv) ? opts.fallbackFermiEv : null);
  const wfLeftEv = fermiEv !== null ? (vacLeftEv - fermiEv) : null;
  const wfRightEv = fermiEv !== null ? (vacRightEv - fermiEv) : null;

  // Find distinct atomic potential wells STRICTLY inside the physical slab atomic core [uAtomL - 1Å, uAtomR + 1Å]
  // (immune to spurious sawtooth vacuum oscillations like z=22..25 Å!)
  const wellPadU = Math.min(0.055, 1.15 / Math.max(4.0, cLen));
  const uWellMin = Math.max(0.04, uAtomL - wellPadU);
  const uWellMax = Math.min(0.96, uAtomR + wellPadU);
  const wells = [];
  for (let i = 2; i < shifted.length - 2; i++) {
    const p = shifted[i];
    if (p.u < uWellMin || p.u > uWellMax) continue;
    if (p.v > vMin + 0.62 * vSpan) continue;
    if (p.v <= shifted[i - 1].v && p.v <= shifted[i + 1].v && (p.v < shifted[i - 2].v || p.v < shifted[i + 2].v)) {
      const prev = wells[wells.length - 1];
      if (prev && Math.abs((p.u - prev.u) * cLen) < 0.45) {
        if (p.v < prev.v) wells[wells.length - 1] = { u: p.u, zA: p.u * cLen, v: p.v };
      } else {
        wells.push({ u: p.u, zA: p.u * cLen, v: p.v });
      }
    }
  }
  const outerWellLeft = wells.length >= 2 ? wells[0] : (wells[0] || null);
  const outerWellRight = wells.length >= 2 ? wells[wells.length - 1] : null;
  const deltaVWellEv = (outerWellLeft && outerWellRight) ? Math.abs(outerWellRight.v - outerWellLeft.v) : 0;

  // Apply zero reference shift for display
  let vRefOffset = 0;
  let yRefLabel = "Raw CASTEP";
  if (opts.zeroRef === "fermi" && fermiEv !== null) { vRefOffset = -fermiEv; yRefLabel = "E_F = 0"; }
  else if (opts.zeroRef === "vac_avg") { vRefOffset = -vacAvgEv; yRefLabel = "V_vac,avg = 0"; }
  else if (opts.zeroRef === "vac_left") { vRefOffset = -vacLeftEv; yRefLabel = "V_vac,L = 0"; }

  const pts = shifted.map(p => ({
    u: p.u,
    zA: p.u * cLen,
    vRaw: p.v,
    vPlot: p.v + vRefOffset
  }));

  // Helmholtz 2D Slab Dipole & Polarization directly from ΔΦ!
  // Exact electrostatics: ΔΦ (eV) = e * μ_z / (ε0 * A) = P_2D,z / ε0
  const dSlabA = Math.max(0.5, crys.dOuterA || (outerWellLeft && outerWellRight ? Math.abs(outerWellRight.zA - outerWellLeft.zA) : 3.2));
  const helmMuEAng = PP_EPS0_E_PER_V_ANG * crys.areaXY * deltaPhiEv;  // e·Å
  const helmMuDebye = helmMuEAng * PP_E_ANG_TO_DEBYE;                 // Debye
  const helmP2DpCm = PP_EPS0_PC_PER_M_V * deltaPhiEv;                 // pC/m
  const helmP3DCellCm2 = (helmP2DpCm * 1e-12) / (cLen * 1e-10);       // C/m²
  const helmEinVA = Math.abs(deltaPhiEv) / dSlabA;                    // V/Å
  const helmEinMVcm = helmEinVA * 100.0;                              // MV/cm (1 V/Å = 100 MV/cm)

  return {
    sourceFile: rawPot.sourceFile,
    sourceFormat: rawPot.sourceFormat,
    axis: rawPot.axis,
    cLen,
    pts,
    vRefOffset,
    yRefLabel,
    fermiEv,
    fermiPlot: fermiEv !== null ? fermiEv + vRefOffset : null,
    vacLeftEv, vacRightEv, vacAvgEv,
    vacLeftPlot: vacLeftEv + vRefOffset,
    vacRightPlot: vacRightEv + vRefOffset,
    wfLeftEv, wfRightEv,
    deltaPhiEv,
    uSlabL, uSlabR,
    wells: wells.map(w => ({ ...w, vPlot: w.v + vRefOffset })),
    outerWellLeft: outerWellLeft ? { ...outerWellLeft, vPlot: outerWellLeft.v + vRefOffset } : null,
    outerWellRight: outerWellRight ? { ...outerWellRight, vPlot: outerWellRight.v + vRefOffset } : null,
    deltaVWellEv,
    dSlabA,
    vacFixMode: fixMode,
    slopeLeftVA: fitL.slope,
    slopeRightVA: fitR.slope,
    hasRinging: hasLeftRinging || hasRightRinging,
    needsSlopeFixHint,
    helmholtz: {
      muEAng: helmMuEAng,
      muDebye: helmMuDebye,
      p2DpCm: helmP2DpCm,
      p3DCellCm2: helmP3DCellCm2,
      einVA: helmEinVA,
      einMVcm: helmEinMVcm
    }
  };
}

function computeCastepPotPolAnalysis() {
  const job = _ppGetActiveJob();
  const st = CASTEP_POT_POL_STATE;

  // Read UI options
  const opts = {
    layout: document.getElementById("castep-pot-layout")?.value || "dual",
    axis: document.getElementById("castep-pot-axis")?.value || "c",
    xUnit: document.getElementById("castep-pot-xunit")?.value || "angstrom",
    zeroRef: document.getElementById("castep-pot-zref")?.value || "raw",
    annotMode: document.getElementById("castep-pot-annot")?.value || "both",
    autoCenter: document.getElementById("castep-pot-autocenter")?.checked !== false,
    flipZ: !!document.getElementById("castep-pot-flipz")?.checked,
    shiftPct: parseFloat(document.getElementById("castep-pot-shift")?.value || "0") || 0,
    showInset: document.getElementById("castep-pot-inset")?.checked !== false,
    showFermiVac: document.getElementById("castep-pot-guides")?.checked !== false,
    vacFixMode: document.getElementById("castep-pot-fix")?.value || "off",
    curveColor: document.getElementById("castep-pot-color")?.value || "#7c5cb8",
    tEffInput: parseFloat(document.getElementById("castep-pot-teff")?.value || "0") || 0
  };

  const castepText = st.overridePolarCastep || job?.castep_text || "";
  const paramText = job?.param_text || "";
  const polar = parseCastepPolarizationData(castepText, paramText);
  const crys = _ppExtractCrystalInfo(job, polar);
  const tEffA = opts.tEffInput > 0.5 ? opts.tEffInput : crys.tEffAutoA;

  // Potential source priority: manual override -> job.potential_xcd -> job.potential_data (.cst_esp) -> non-empty job.potential_xcd_text
  let rawPot = st.overridePotential || null;
  if (!rawPot && job?.potential_xcd && job.potential_xcd.xRaw) rawPot = job.potential_xcd;
  if (!rawPot && job?.potential_data && job.potential_data.xRaw) rawPot = job.potential_data;
  if (!rawPot && job?.potential_xcd_text && job.potential_xcd_text.trim().length > 20) {
    rawPot = parseCastepPotentialXcdText(job.potential_xcd_text, job.potential_xcd_file || "Potential Profile.xcd");
  }
  // If 3D .cst_esp multi-axis data is available and user selects axis a / b / c, switch seamlessly!
  if (rawPot && rawPot.axes && rawPot.axes[opts.axis]) {
    const axObj = rawPot.axes[opts.axis];
    rawPot = { ...rawPot, axis: opts.axis, xRaw: axObj.xRaw, vRawEv: axObj.vRawEv };
  } else if (opts.axis !== "c" && job?.potential_data?.axes?.[opts.axis]) {
    const pd = job.potential_data;
    const axObj = pd.axes[opts.axis];
    rawPot = { ...pd, axis: opts.axis, xRaw: axObj.xRaw, vRawEv: axObj.vRawEv };
  }

  // Exact Materials Studio Work Function Reference Level (VBM for semiconductors, E_F for metals) from *.bands or *.castep!
  const bandsRef = _ppExtractFermiRefFromBands(st.overrideBands || job?.dos_bands || job?.bandstr_bands || null);
  const fallbackFermiEv = bandsRef ? bandsRef.refEv : polar.fermiEv;

  const pot = _ppProcessPotentialCurve(rawPot, crys, { ...opts, fallbackFermiEv });
  if (pot && bandsRef && !Number.isFinite(rawPot?.fermiEv)) {
    pot.fermiRefLabel = bandsRef.refLabel;
  }

  // Synthesize Berry-Phase Polarization across ALL scientific units
  let berrySummary = null;
  if (polar.hasBerry) {
    const cVec = polar.cartCm2 ? polar.cartCm2.total : (polar.cartBohr ? polar.cartBohr.total.map(v => v * PP_E_BOHR2_TO_CM2) : [0, 0, 0]);
    const cIonic = polar.cartCm2 ? polar.cartCm2.ionic : (polar.cartBohr ? polar.cartBohr.ionic.map(v => v * PP_E_BOHR2_TO_CM2) : [0, 0, 0]);
    const cElec = polar.cartCm2 ? polar.cartCm2.elec : (polar.cartBohr ? polar.cartBohr.elec.map(v => v * PP_E_BOHR2_TO_CM2) : [0, 0, 0]);
    const px = cVec[0], py = cVec[1], pz = cVec[2];
    const pMag = Math.hypot(px, py, pz);
    // 2D sheet polarization (C/m -> pC/m = *1e12): P_2D = P_3D_cell (C/m²) * c (Å * 1e-10 m) * 1e12 = P_3D_cell * c * 100
    const p2Dz_pCm = pz * crys.cLen * 100.0;
    const p2Dx_pCm = px * crys.cLen * 100.0;
    const p2Dy_pCm = py * crys.cLen * 100.0;
    // Effective 3D slab polarization (μC/cm² = C/m² * 100): P_3D_slab = P_3D_cell * (c / t_eff)
    const slabRatio = crys.cLen / Math.max(0.5, tEffA);
    const pSlabZ_uCcm2 = pz * slabRatio * 100.0;
    // Unit-cell dipole moment: μ (e·Å) = P_3D (e/Å²) * V_cell (Å³)
    const pz_eA2 = pz * PP_CM2_TO_E_PER_A2;
    const muZ_eAng = pz_eA2 * crys.vol;
    const muX_eAng = px * PP_CM2_TO_E_PER_A2 * crys.vol;
    const muY_eAng = py * PP_CM2_TO_E_PER_A2 * crys.vol;
    const muZ_Debye = muZ_eAng * PP_E_ANG_TO_DEBYE;
    const muMag_Debye = Math.hypot(muX_eAng, muY_eAng, muZ_eAng) * PP_E_ANG_TO_DEBYE;
    // Equivalent Helmholtz ΔΦ and built-in E_in implied by Berry P_2D,z
    const dPhiEquivEv = p2Dz_pCm / PP_EPS0_PC_PER_M_V;
    const einVA = Math.abs(dPhiEquivEv) / Math.max(0.5, crys.dOuterA || 3.2);

    berrySummary = {
      ionicCm2: cIonic, elecCm2: cElec, totalCm2: cVec,
      px, py, pz, pMag,
      pz_uCcm2: pz * 100.0,
      pz_eA2,
      p2Dx_pCm, p2Dy_pCm, p2Dz_pCm,
      pSlabZ_uCcm2,
      muX_eAng, muY_eAng, muZ_eAng,
      muZ_Debye, muMag_Debye,
      dPhiEquivEv,
      einVA,
      einMVcm: einVA * 100.0
    };
  }

  // Point-Charge Ionic Dipole Moments from Mulliken & Iterative Hirshfeld charges
  const computeChargeDipole = (chargeArr) => {
    if (!chargeArr || !chargeArr.length || !crys.atoms.length) return null;
    let muZ = 0, sumQ = 0;
    const perAtom = [];
    for (const qItem of chargeArr) {
      const at = crys.atoms.find(a => a.el === qItem.el && a.ion === qItem.ion);
      if (!at) continue;
      const contrib = qItem.charge * at.dzRelA;
      muZ += contrib;
      sumQ += qItem.charge;
      perAtom.push({ el: qItem.el, ion: qItem.ion, zSlabA: at.zSlabA, dzRelA: at.dzRelA, q: qItem.charge, muContrib: contrib });
    }
    if (!perAtom.length) return null;
    const muDebye = muZ * PP_E_ANG_TO_DEBYE;
    // pC/m: (muZ [e·Å] * 1.6021766e-19 * 1e-10) / (areaXY [Å²] * 1e-20) * 1e12 = (muZ / areaXY) * 1602.1766
    const p2DpCm = (muZ / Math.max(1e-4, crys.areaXY)) * 1602.176634;
    return { muEAng: muZ, muDebye, p2DpCm, sumQ, perAtom };
  };
  const hirshfeldDipole = computeChargeDipole(polar.hirshfeldCharges);
  const mullikenDipole = computeChargeDipole(polar.mullikenCharges);

  // Build atomic charge comparison rows
  const atomChargeRows = crys.atoms.map(at => {
    const mQ = polar.mullikenCharges.find(c => c.el === at.el && c.ion === at.ion)?.charge ?? null;
    const hQ = polar.hirshfeldCharges.find(c => c.el === at.el && c.ion === at.ion)?.charge ?? null;
    const bZ = polar.bornCharges.find(c => c.el === at.el && c.ion === at.ion)?.tensor?.[2]?.[2] ?? null;
    return {
      label: `${at.el}${at.ion}`, el: at.el, ion: at.ion,
      zSlabA: at.zSlabA, dzRelA: at.dzRelA,
      mullikenQ: mQ, hirshfeldQ: hQ, bornZzz: bZ,
      muHirsh: hQ !== null ? hQ * at.dzRelA : null
    };
  }).sort((a, b) => a.zSlabA - b.zSlabA);

  // Scan ALL loaded jobs in workspace for Multi-Job Polarization / ΔΦ comparison table!
  const multiJobRows = [];
  for (const j of (_ppGetStudioState()?.jobs || [])) {
    if (!j.castep_text && !j.potential_xcd && !j.potential_data && !j.potential_xcd_text) continue;
    const jp = parseCastepPolarizationData(j.castep_text || "", j.param_text || "");
    const jPotRaw = j.potential_xcd || j.potential_data || (j.potential_xcd_text && j.potential_xcd_text.trim().length > 20 ? parseCastepPotentialXcdText(j.potential_xcd_text, j.potential_xcd_file || "Potential.xcd") : null);
    if (!jp.hasBerry && !jPotRaw) continue;
    const jc = _ppExtractCrystalInfo(j, jp);
    const jBandsRef = _ppExtractFermiRefFromBands(j.dos_bands || j.bandstr_bands || null);
    const jPot = jPotRaw ? _ppProcessPotentialCurve(jPotRaw, jc, { autoCenter: true, flipZ: false, shiftPct: 0, zeroRef: "raw", fallbackFermiEv: jBandsRef ? jBandsRef.refEv : jp.fermiEv }) : null;
    const pzCm2 = jp.hasBerry ? (jp.cartCm2 ? jp.cartCm2.total[2] : (jp.cartBohr ? jp.cartBohr.total[2] * PP_E_BOHR2_TO_CM2 : null)) : null;
    const pz_eA2 = pzCm2 !== null ? pzCm2 * PP_CM2_TO_E_PER_A2 : null;
    const muZ_eA = pz_eA2 !== null ? pz_eA2 * jc.vol : (jPot ? jPot.helmholtz.muEAng : null);
    const muZ_D = muZ_eA !== null ? muZ_eA * PP_E_ANG_TO_DEBYE : null;
    const p2D_pCm = pzCm2 !== null ? (pzCm2 * jc.cLen * 100.0) : (jPot ? jPot.helmholtz.p2DpCm : null);
    multiJobRows.push({
      jobId: j.id,
      title: j.title || j.seed || "Job",
      efieldZ: jp.appliedEfield ? jp.appliedEfield[2] : null,
      deltaPhiEv: jPot ? jPot.deltaPhiEv : null,
      pzCm2, pz_eA2, p2D_pCm, muZ_eA, muZ_D,
      hasBerry: jp.hasBerry, hasPot: !!jPot
    });
  }

  return {
    jobTitle: st.overrideSourceName || job?.title || job?.seed || crys.formula,
    seed: (job?.seed || crys.formula || "CASTEP").replace(/[^\w.-]+/g, "_"),
    opts,
    crys,
    tEffA,
    polar,
    pot,
    berrySummary,
    hirshfeldDipole,
    mullikenDipole,
    atomChargeRows,
    multiJobRows
  };
}

// ============================================================================
// 3. Publication High-DPI Canvas Renderer (Matching PRB / Nature Figure (e)!)
// ============================================================================

function _ppDrawGlossyAtom(ctx, x, y, r, fillHex, strokeHex) {
  const grad = ctx.createRadialGradient(x - r * 0.34, y - r * 0.34, r * 0.08, x, y, r);
  grad.addColorStop(0.0, "#ffffff");
  grad.addColorStop(0.24, fillHex);
  grad.addColorStop(0.86, fillHex);
  grad.addColorStop(1.0, strokeHex);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = strokeHex;
  ctx.lineWidth = Math.max(0.65, r * 0.11);
  ctx.stroke();
}

function _ppDrawVestaBond(ctx, x1, y1, x2, y2, colA, colB, lw) {
  const dx = x2 - x1, dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 1.5) return;
  const xm = 0.5 * (x1 + x2), ym = 0.5 * (y1 + y2);
  ctx.save();
  ctx.lineCap = "round";
  // Crisp subtle dark contour for depth separation
  ctx.strokeStyle = "rgba(15, 23, 42, 0.32)";
  ctx.lineWidth = lw + 1.15;
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  // Bicolor cylindrical halves
  ctx.lineWidth = lw;
  ctx.strokeStyle = colA;
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(xm, ym); ctx.stroke();
  ctx.strokeStyle = colB;
  ctx.beginPath(); ctx.moveTo(xm, ym); ctx.lineTo(x2, y2); ctx.stroke();
  // Subtle cylindrical specular highlight along top edge
  const nx = -dy / len, ny = dx / len;
  const off = lw * 0.22;
  ctx.strokeStyle = "rgba(255, 255, 255, 0.42)";
  ctx.lineWidth = Math.max(0.7, lw * 0.26);
  ctx.beginPath();
  ctx.moveTo(x1 + nx * off, y1 + ny * off);
  ctx.lineTo(x2 + nx * off, y2 + ny * off);
  ctx.stroke();
  ctx.restore();
}

function _ppDrawDoubleArrowV(ctx, x, y1, y2, color, label, fontSpec, labelRight = true) {
  const top = Math.min(y1, y2), bot = Math.max(y1, y2);
  if (bot - top < 8) return;
  ctx.save();
  ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(x, top + 4); ctx.lineTo(x, bot - 4); ctx.stroke();
  const ah = 5.5, aw = 3.2;
  ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x - aw, top + ah); ctx.lineTo(x + aw, top + ah); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(x, bot); ctx.lineTo(x - aw, bot - ah); ctx.lineTo(x + aw, bot - ah); ctx.closePath(); ctx.fill();
  if (label) {
    ctx.font = fontSpec;
    ctx.fillStyle = "#0f172a";
    ctx.textAlign = labelRight ? "left" : "right";
    ctx.textBaseline = "middle";
    ctx.fillText(label, x + (labelRight ? 7 : -7), 0.5 * (top + bot));
  }
  ctx.restore();
}

function _ppDrawSlabInset(ctx, xBox, yBox, wBox, hBox, an, st) {
  const atoms = an.crys?.atoms || [];
  const vecs = an.crys?.vecs;
  if (atoms.length < 2 || !vecs || vecs.length !== 3) return;
  ctx.save();

  // 1) Exact VESTA [100] (a-axis) orthographic side-view basis:
  //    eZ = c / |c| (horizontal screen X, synchronized with V(z) & Flip z!)
  //    eV = unit projection of a perpendicular to eZ (viewing depth axis, into screen)
  //    eY = eZ × eV (vertical screen Y, in-plane periodic axis)
  const norm = (v) => Math.hypot(v[0], v[1], v[2]) || 1;
  const dot = (a, b) => a[0]*b[0] + a[1]*b[1] + a[2]*b[2];
  const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
  const scale = (v, s) => [v[0]*s, v[1]*s, v[2]*s];
  const add = (a, b) => [a[0]+b[0], a[1]+b[1], a[2]+b[2]];
  const sub = (a, b) => [a[0]-b[0], a[1]-b[1], a[2]-b[2]];

  const aVec = vecs[0], bVec = vecs[1], cVec = vecs[2];
  const eZ = scale(cVec, 1 / norm(cVec));
  const aPerp = sub(aVec, scale(eZ, dot(aVec, eZ)));
  const eV = scale(aPerp, 1 / norm(aPerp));
  const eY = cross(eZ, eV);
  const eYUnit = scale(eY, 1 / norm(eY));

  // Unwrapped slab Cartesian coordinates for base cell atoms (u, v in [0, 1), wSlab contiguous!)
  const mod1 = (x) => ((x % 1) + 1) % 1;
  const baseAtoms = atoms.map(at => {
    const u = mod1(at.u), v = mod1(at.v), w = at.wSlab;
    const r = [
      u * aVec[0] + v * bVec[0] + w * cVec[0],
      u * aVec[1] + v * bVec[1] + w * cVec[1],
      u * aVec[2] + v * bVec[2] + w * cVec[2]
    ];
    return { el: at.el, r, zA: at.zSlabA };
  });

  // 2) Replicate into a clean 3D neighborhood around the center to form a crisp ~6 Å vertical ribbon
  //    (2 primitive repeats for small cells a<4.8 Å; 1 supercell repeat for large cells a>=4.8 Å)
  const bProjY = Math.abs(dot(bVec, eYUnit)) || norm(bVec);
  const targetHeightA = bProjY < 4.5 ? Math.min(7.4, bProjY * 2.15) : Math.min(7.8, bProjY * 1.12);
  const repA = [-1, 0, 1];
  const repB = bProjY < 4.5 ? [-1, 0, 1, 2] : [-1, 0, 1];

  const raw3D = [];
  for (const ia of repA) {
    for (const ib of repB) {
      const shift = add(scale(aVec, ia), scale(bVec, ib));
      for (const ba of baseAtoms) {
        const r = add(ba.r, shift);
        raw3D.push({
          el: ba.el,
          r,
          xA: dot(r, eZ),
          yA: dot(r, eYUnit),
          depthA: dot(r, eV)
        });
      }
    }
  }

  // Center Y window around the middle of the unit cell so the motif is balanced & complete
  const baseYs = baseAtoms.map(ba => dot(ba.r, eYUnit));
  const yCenterA = 0.5 * (Math.min(...baseYs) + Math.max(...baseYs)) + (bProjY < 4.5 ? 0.5 * bProjY : 0);
  const yMinCut = yCenterA - 0.5 * targetHeightA;
  const yMaxCut = yCenterA + 0.5 * targetHeightA;

  // Keep atoms strictly within the clean vertical ribbon [yMinCut, yMaxCut] and within 1 front depth slice
  const inRibbon = raw3D.filter(p => p.yA >= yMinCut - 0.15 && p.yA <= yMaxCut + 0.15);
  if (inRibbon.length < 2) { ctx.restore(); return; }

  // 3) Compute REAL 3D covalent bonds between atoms in the ribbon:
  //    Use 1.18× covalent sum for heteronuclear/non-metal bonds, and tighter 0.98× sum for metal-metal pairs
  //    so 2D TMDs/MA2Z4 (e.g. Mo-Mo at 3.17 Å) NEVER draw false metal-metal sticks while real bulk metals still bond!
  const metalSet = new Set(["Ti","V","Cr","Mn","Fe","Co","Ni","Cu","Zn","Nb","Mo","W","Pt","Au","Al","Ga","In","Sn","Bi"]);
  const realBonds3D = [];
  for (let i = 0; i < inRibbon.length; i++) {
    const a = inRibbon[i];
    const rA = PP_COV_RADII[a.el] || 1.25;
    const mA = metalSet.has(a.el);
    for (let j = i + 1; j < inRibbon.length; j++) {
      const b = inRibbon[j];
      const d = Math.hypot(a.r[0] - b.r[0], a.r[1] - b.r[1], a.r[2] - b.r[2]);
      const rB = PP_COV_RADII[b.el] || 1.25;
      const factor = (mA && metalSet.has(b.el)) ? 0.98 : 1.18;
      if (d >= 0.65 && d <= factor * (rA + rB)) {
        realBonds3D.push([i, j, 0.5 * (a.depthA + b.depthA)]);
      }
    }
  }

  // 4) Collapse exact collinear viewing-depth duplicates (atoms sitting directly behind each other along a-axis!)
  //    so orthographic projection stays razor-clean like VESTA!
  const visibleMap = new Array(inRibbon.length).fill(-1);
  const visAtoms = [];
  // Sort indices front-to-back (largest depthA first) so we keep the front-most atom at each (xA, yA) column
  const idxByFront = inRibbon.map((_, i) => i).sort((i, j) => inRibbon[j].depthA - inRibbon[i].depthA);
  for (const idx of idxByFront) {
    const p = inRibbon[idx];
    let matched = -1;
    for (let vi = 0; vi < visAtoms.length; vi++) {
      const q = visAtoms[vi];
      if (q.el === p.el && Math.hypot(q.xA - p.xA, q.yA - p.yA) < 0.28) {
        matched = vi;
        break;
      }
    }
    if (matched === -1) {
      visibleMap[idx] = visAtoms.length;
      visAtoms.push({ el: p.el, xA: p.xA, yA: p.yA, depthA: p.depthA });
    } else {
      visibleMap[idx] = matched;
    }
  }

  // Deduplicate projected bonds between visible atoms
  const bondSeen = new Set();
  const visBonds = [];
  for (const [i, j, zDepth] of realBonds3D) {
    const vi = visibleMap[i], vj = visibleMap[j];
    if (vi < 0 || vj < 0 || vi === vj) continue;
    const key = vi < vj ? `${vi}_${vj}` : `${vj}_${vi}`;
    if (bondSeen.has(key)) continue;
    bondSeen.add(key);
    // Avoid ultra-short degenerate projected bonds when two bonded atoms overlap almost head-on
    const pa = visAtoms[vi], pb = visAtoms[vj];
    if (Math.hypot(pa.xA - pb.xA, pa.yA - pb.yA) < 0.35) continue;
    visBonds.push({ i: vi, j: vj, depthA: zDepth });
  }

  // Respect Flip z checkbox so crystal orientation ALWAYS matches the V(z) curve!
  const flipX = !!an.opts?.flipZ;
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  visAtoms.forEach(p => {
    const px = flipX ? -p.xA : p.xA;
    p.pxA = px;
    if (px < minX) minX = px;
    if (px > maxX) maxX = px;
    if (p.yA < minY) minY = p.yA;
    if (p.yA > maxY) maxY = p.yA;
  });
  const spanX = Math.max(1.2, maxX - minX);
  const spanY = Math.max(1.2, maxY - minY);

  // 5) Reserve clean top element-legend strip (16px) & bottom E_in arrow strip (28px), isotropic 1:1 Å-to-px scale!
  const legendH = 16;
  const arrowH = 28;
  const availW = Math.max(40, wBox - 18);
  const availH = Math.max(40, hBox - legendH - arrowH - 8);
  const pxPerAng = Math.min(availW / (spanX + 1.5), availH / (spanY + 1.5));

  const cx = xBox + wBox * 0.5;
  const cy = yBox + legendH + 4 + availH * 0.5;
  const midX = 0.5 * (minX + maxX);
  const midY = 0.5 * (minY + maxY);

  visAtoms.forEach(p => {
    p.sx = cx + (p.pxA - midX) * pxPerAng;
    p.sy = cy - (p.yA - midY) * pxPerAng;
    const cpk = PP_CPK[p.el] || { fill: "#94a3b8", stroke: "#334155", r: 0.95 };
    p.cpk = cpk;
    p.rPx = Math.max(3.6, Math.min(7.8, pxPerAng * (0.26 + 0.16 * cpk.r)));
  });

  // 6) Crisp clean element color legend row ABOVE the structure (ZERO colliding labels on spheres!)
  const uniqueEls = [];
  visAtoms.slice().sort((a, b) => a.sx - b.sx).forEach(p => {
    if (!uniqueEls.includes(p.el)) uniqueEls.push(p.el);
  });
  const legFont = `700 9.5px ${st.fontFamily || "Arial, sans-serif"}`;
  ctx.font = legFont;
  const itemW = uniqueEls.map(el => 12 + ctx.measureText(el).width + 6);
  const totalLegW = itemW.reduce((s, v) => s + v, 0) - 6;
  let lx = cx - totalLegW * 0.5;
  const ly = yBox + 8;
  uniqueEls.forEach((el, idx) => {
    const cpk = PP_CPK[el] || { fill: "#94a3b8", stroke: "#334155", r: 0.9 };
    _ppDrawGlossyAtom(ctx, lx + 4, ly, 3.8, cpk.fill, cpk.stroke);
    ctx.fillStyle = "#1e293b";
    ctx.font = legFont;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(el, lx + 10, ly + 0.5);
    lx += itemW[idx];
  });

  // 7) Draw real 3D bonds + spheres sorted cleanly back-to-front by depthA!
  const bondLw = Math.max(1.8, Math.min(3.4, pxPerAng * 0.17));
  const drawables = [];
  visBonds.forEach(b => drawables.push({ kind: "bond", depth: b.depthA - 0.05, b }));
  visAtoms.forEach(a => drawables.push({ kind: "atom", depth: a.depthA, a }));
  drawables.sort((u, v) => u.depth - v.depth);

  for (const item of drawables) {
    if (item.kind === "bond") {
      const pa = visAtoms[item.b.i], pb = visAtoms[item.b.j];
      _ppDrawVestaBond(ctx, pa.sx, pa.sy, pb.sx, pb.sy, pa.cpk.fill, pb.cpk.fill, bondLw);
    } else {
      const a = item.a;
      _ppDrawGlossyAtom(ctx, a.sx, a.sy, a.rPx, a.cpk.fill, a.cpk.stroke);
    }
  }

  // 8) Built-in Electric Field E_in arrow cleanly centered underneath the crystal structure!
  const dPhi = an.pot ? an.pot.deltaPhiEv : (an.berrySummary ? an.berrySummary.dPhiEquivEv : 0);
  if (Math.abs(dPhi) > 0.01) {
    const structBotY = Math.max(...visAtoms.map(p => p.sy + p.rPx));
    const ay = Math.min(yBox + hBox - 16, structBotY + 11);
    const halfArr = Math.max(24, Math.min(wBox * 0.36, spanX * pxPerAng * 0.46));
    const xL = cx - halfArr, xR = cx + halfArr;
    const goRight = dPhi > 0;
    const ax1 = goRight ? xL : xR, ax2 = goRight ? xR : xL;
    ctx.strokeStyle = "#0f172a"; ctx.fillStyle = "#0f172a"; ctx.lineWidth = 1.9;
    ctx.beginPath(); ctx.moveTo(ax1, ay); ctx.lineTo(ax2, ay); ctx.stroke();
    const dir = goRight ? 1 : -1;
    ctx.beginPath();
    ctx.moveTo(ax2, ay);
    ctx.lineTo(ax2 - dir * 6.5, ay - 3.6);
    ctx.lineTo(ax2 - dir * 6.5, ay + 3.6);
    ctx.closePath(); ctx.fill();
    ctx.font = `italic 700 11.5px ${st.fontFamily || '"Times New Roman", serif'}`;
    ctx.textAlign = "center"; ctx.textBaseline = "top";
    if (typeof drawSciText === "function") drawSciText(ctx, "E_{in}", cx, ay + 12);
    else ctx.fillText("E_in", cx, ay + 4);
  }
  ctx.restore();
}

function _ppDrawPotentialPanel(ctx, rx, ry, rw, rh, an, st) {
  const pot = an.pot;
  const padL = 68, padR = 24, padT = 36, padB = 52;
  const x0 = rx + padL, y0 = ry + padT, w = rw - padL - padR, h = rh - padT - padB;
  const ff = st.fontFamily || '"Times New Roman", Times, serif';
  const axWeight = st.boldAxes ? "700 " : "";

  if (!pot) {
    ctx.save();
    ctx.fillStyle = "#f8fafc"; ctx.fillRect(x0, y0, w, h);
    ctx.strokeStyle = "#cbd5e1"; ctx.lineWidth = 1; ctx.strokeRect(x0, y0, w, h);
    ctx.fillStyle = "#334155"; ctx.font = "700 13.5px Inter, sans-serif"; ctx.textAlign = "center";
    ctx.fillText("No Electrostatic Potential Profile Loaded", x0 + w / 2, y0 + h / 2 - 12);
    ctx.fillStyle = "#64748b"; ctx.font = "11.5px Inter, sans-serif";
    ctx.fillText("Load a CASTEP *.cst_esp (raw binary), *Potential Profile.xcd, or *.pot_fmt file via the toolbar button above.", x0 + w / 2, y0 + h / 2 + 12);
    ctx.restore();
    return { id: "POT", x0, y0, w, h };
  }

  const useAng = an.opts.xUnit !== "frac";
  const xFullMax = useAng ? pot.cLen : 1.0;
  const vals = pot.pts.map(p => p.vPlot);
  let yMinBase = Math.min(...vals), yMaxBase = Math.max(...vals);
  const ySpan = Math.max(2.0, yMaxBase - yMinBase);
  yMinBase -= ySpan * 0.14;
  yMaxBase += ySpan * 0.15;

  let xLo = 0, xHi = xFullMax, yMin = yMinBase, yMax = yMaxBase;
  const vpPot = an.opts.vpOverride || null;
  if (vpPot && typeof PlotViewportEngine !== "undefined") {
    [xLo, xHi] = PlotViewportEngine.applyRange(0, xFullMax, vpPot, "x", { minFloor: 0, preserveSpanOnClamp: true });
    [yMin, yMax] = PlotViewportEngine.applyRange(yMinBase, yMaxBase, vpPot, "y");
  } else {
    const hasOverride = Number.isFinite(an.opts.zoomOverride);
    const zFactor = hasOverride ? Math.max(0.4, an.opts.zoomOverride) : (CASTEP_POT_POL_STATE.zoom || 1.0);
    const xMid = 0.5 * xFullMax + (hasOverride ? 0 : (CASTEP_POT_POL_STATE.panX || 0));
    const xHalf = (0.5 * xFullMax) / zFactor;
    xLo = hasOverride ? (xMid - xHalf) : Math.max(0, xMid - xHalf);
    xHi = hasOverride ? (xMid + xHalf) : Math.min(xFullMax, xMid + xHalf);
    if (hasOverride && Math.abs(zFactor - 1.0) > 1e-3) {
      const yMid = 0.5 * (yMin + yMax), yHalf = 0.5 * (yMax - yMin) / zFactor;
      yMin = yMid - yHalf;
      yMax = yMid + yHalf;
    }
  }

  const toX = (xv) => x0 + ((xv - xLo) / Math.max(1e-6, xHi - xLo)) * w;
  const toY = (yv) => y0 + h * (1 - (yv - yMin) / Math.max(1e-6, yMax - yMin));

  // Nice ticks generator
  const niceTicks = (lo, hi, targetN = 6) => {
    const raw = (hi - lo) / Math.max(2, targetN);
    const mag = Math.pow(10, Math.floor(Math.log10(raw)));
    const norm = raw / mag;
    const step = norm <= 1.4 ? mag : (norm <= 3.0 ? 2 * mag : (norm <= 6.5 ? 5 * mag : 10 * mag));
    const start = Math.ceil(lo / step - 1e-9) * step;
    const major = [];
    for (let v = start; v <= hi + step * 1e-6; v += step) major.push(Math.abs(v) < step * 1e-6 ? 0 : Number(v.toPrecision(10)));
    return { major, step };
  };
  const xTickObj = niceTicks(xLo, xHi, useAng ? 6 : 5);
  const yTickObj = niceTicks(yMin, yMax, 5);

  // Optional grid
  if (typeof drawPubGridLines === "function") {
    drawPubGridLines(ctx, x0, y0, w, h, st, xTickObj.major.map(toX), yTickObj.major.map(toY));
  }

  ctx.save();
  ctx.beginPath(); ctx.rect(x0, y0, w, h); ctx.clip();

  // Optional Fermi Level & Left/Right Vacuum Level dashed guides
  if (an.opts.showFermiVac) {
    if (pot.fermiPlot !== null) {
      const pyF = toY(pot.fermiPlot);
      ctx.strokeStyle = "#dc2626"; ctx.lineWidth = 1.1; ctx.setLineDash([5, 3]);
      ctx.beginPath(); ctx.moveTo(x0, pyF); ctx.lineTo(x0 + w, pyF); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = "#dc2626"; ctx.font = `700 ${Math.max(9.5, (st.legendSize || 10.5))}px ${ff}`;
      ctx.textAlign = "right"; ctx.textBaseline = "bottom";
      if (typeof drawSciText === "function") drawSciText(ctx, `E_{F} (${pot.fermiPlot.toFixed(2)} eV)`, x0 + w - 6, pyF - 4);
      else ctx.fillText(`E_F (${pot.fermiPlot.toFixed(2)} eV)`, x0 + w - 6, pyF - 3);
    }
    const pyVL = toY(pot.vacLeftPlot), pyVR = toY(pot.vacRightPlot);
    ctx.strokeStyle = "rgba(15, 118, 110, 0.55)"; ctx.lineWidth = 1.0; ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(x0, pyVL); ctx.lineTo(toX(useAng ? pot.uSlabL * pot.cLen : pot.uSlabL), pyVL);
    ctx.moveTo(toX(useAng ? pot.uSlabR * pot.cLen : pot.uSlabR), pyVR); ctx.lineTo(x0 + w, pyVR);
    ctx.stroke(); ctx.setLineDash([]);
  }

  // Smooth Publication Potential Profile V(z) Curve (deep violet #7c5cb8 matching reference Fig. e!)
  ctx.strokeStyle = an.opts.curveColor || "#7c5cb8";
  ctx.lineWidth = Math.max(2.2, (st.lineWidth || 2.0) * 1.25);
  ctx.lineJoin = "round"; ctx.lineCap = "round";
  ctx.beginPath();
  pot.pts.forEach((p, i) => {
    const px = toX(useAng ? p.zA : p.u), py = toY(p.vPlot);
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  });
  ctx.stroke();

  // Annotations: (1) Outer-Well ΔV_well (like "2.66 eV" in Fig. e!) and/or (2) Vacuum Step ΔΦ!
  const annot = an.opts.annotMode;
  const annFont = `700 ${Math.max(11, (st.legendSize || 11) + 0.5)}px ${ff}`;
  if ((annot === "both" || annot === "well") && pot.outerWellLeft && pot.outerWellRight && pot.deltaVWellEv > 0.02) {
    const wL = pot.outerWellLeft, wR = pot.outerWellRight;
    const lowW = wL.vPlot <= wR.vPlot ? wL : wR;
    const hiW = wL.vPlot <= wR.vPlot ? wR : wL;
    const yLoW = toY(lowW.vPlot), yHiW = toY(hiW.vPlot);
    const xBarL = toX(useAng ? Math.min(wL.zA, wR.zA) : Math.min(wL.u, wR.u)) - 8;
    const xBarR = toX(useAng ? Math.max(wL.zA, wR.zA) : Math.max(wL.u, wR.u)) + 44;
    ctx.strokeStyle = "#0f172a"; ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(xBarL, yLoW); ctx.lineTo(xBarR, yLoW);
    ctx.moveTo(Math.max(xBarL, toX(useAng ? hiW.zA : hiW.u) - 10), yHiW); ctx.lineTo(xBarR, yHiW);
    ctx.stroke();
    const xArr = Math.min(x0 + w - 62, toX(useAng ? Math.max(wL.zA, wR.zA) : Math.max(wL.u, wR.u)) + 12);
    _ppDrawDoubleArrowV(ctx, xArr, yHiW, yLoW, "#2563eb", `${pot.deltaVWellEv.toFixed(2)} eV`, annFont, true);
  }
  if ((annot === "both" || annot === "vac") && Math.abs(pot.deltaPhiEv) > 0.015) {
    const yVL = toY(pot.vacLeftPlot), yVR = toY(pot.vacRightPlot);
    const xMidVac = x0 + w * 0.78;
    ctx.strokeStyle = "#0f766e"; ctx.lineWidth = 1.2; ctx.setLineDash([4, 2]);
    ctx.beginPath();
    ctx.moveTo(toX(useAng ? pot.uSlabL * pot.cLen : pot.uSlabL), yVL); ctx.lineTo(xMidVac + 16, yVL);
    ctx.moveTo(xMidVac - 12, yVR); ctx.lineTo(xMidVac + 16, yVR);
    ctx.stroke(); ctx.setLineDash([]);
    if (Math.abs(yVL - yVR) >= 10) {
      _ppDrawDoubleArrowV(ctx, xMidVac + 4, yVL, yVR, "#0f766e", `ΔΦ = ${Math.abs(pot.deltaPhiEv).toFixed(3)} eV`, annFont, false);
    } else {
      ctx.fillStyle = "#0f766e"; ctx.font = annFont; ctx.textAlign = "right"; ctx.textBaseline = "bottom";
      ctx.fillText(`ΔΦ = ${Math.abs(pot.deltaPhiEv).toFixed(3)} eV`, x0 + w - 8, Math.min(yVL, yVR) - 5);
    }
  }

  // Optional Real 3D VESTA-Grade Atomic Slab Inset + Built-in Field E_in Arrow inside Left Vacuum Space!
  if (an.opts.showInset && an.crys.layers.length >= 2) {
    const vacLeftPx = Math.max(102, toX(useAng ? pot.uSlabL * pot.cLen : pot.uSlabL) - x0 - 18);
    const insetW = Math.min(152, Math.max(102, Math.min(w * 0.33, vacLeftPx)));
    const insetH = Math.min(154, h * 0.47);
    const ix = x0 + 6;
    const iy = y0 + h * 0.42;
    _ppDrawSlabInset(ctx, ix, iy, insetW, insetH, an, st);
  }
  ctx.restore();

  // Axes Box + Major & Minor Ticks (OriginPro / PRB style!)
  ctx.save();
  ctx.strokeStyle = st.inkColor || "#000000";
  ctx.lineWidth = st.borderWidth || 1.6;
  ctx.strokeRect(x0, y0, w, h);
  if (st.tickDir !== "none") {
    const tl = st.tickLength || 5;
    const sgn = st.tickDir === "out" ? -1 : 1;
    ctx.lineWidth = Math.max(1.0, (st.borderWidth || 1.6) * 0.8);
    xTickObj.major.forEach(xv => {
      const px = toX(xv);
      if (px <= x0 + 1 || px >= x0 + w - 1) return;
      ctx.beginPath(); ctx.moveTo(px, y0 + h); ctx.lineTo(px, y0 + h - sgn * tl); ctx.moveTo(px, y0); ctx.lineTo(px, y0 + sgn * tl); ctx.stroke();
    });
    // Minor X ticks (midpoint)
    for (let i = 0; i < xTickObj.major.length - 1; i++) {
      const mx = toX(0.5 * (xTickObj.major[i] + xTickObj.major[i + 1]));
      if (mx > x0 + 2 && mx < x0 + w - 2) {
        ctx.beginPath(); ctx.moveTo(mx, y0 + h); ctx.lineTo(mx, y0 + h - sgn * (tl * 0.55)); ctx.moveTo(mx, y0); ctx.lineTo(mx, y0 + sgn * (tl * 0.55)); ctx.stroke();
      }
    }
    yTickObj.major.forEach(yv => {
      const py = toY(yv);
      if (py <= y0 + 1 || py >= y0 + h - 1) return;
      ctx.beginPath(); ctx.moveTo(x0, py); ctx.lineTo(x0 + sgn * tl, py); ctx.moveTo(x0 + w, py); ctx.lineTo(x0 + w - sgn * tl, py); ctx.stroke();
    });
    for (let i = 0; i < yTickObj.major.length - 1; i++) {
      const my = toY(0.5 * (yTickObj.major[i] + yTickObj.major[i + 1]));
      if (my > y0 + 2 && my < y0 + h - 2) {
        ctx.beginPath(); ctx.moveTo(x0, my); ctx.lineTo(x0 + sgn * (tl * 0.55), my); ctx.moveTo(x0 + w, my); ctx.lineTo(x0 + w - sgn * (tl * 0.55), my); ctx.stroke();
      }
    }
  }
  ctx.restore();

  // Title, Tick Labels & Axis Labels
  const tickPad = st.tickDir === "out" ? ((st.tickLength || 5) + 4) : 6;
  ctx.fillStyle = st.inkColor || "#000000";
  ctx.font = `${axWeight}${st.titleSize || 14}px ${ff}`;
  ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
  const potTitle = `${_ppFmtFormulaSci(an.crys.formula)}: Planar-Averaged Electrostatic Potential V(${pot.axis === "c" ? "z" : pot.axis})`;
  if (typeof drawSciText === "function") drawSciText(ctx, potTitle, x0 + w / 2, ry + 22);
  else ctx.fillText(potTitle, x0 + w / 2, ry + 22);

  ctx.font = `${st.tickSize || 12}px ${ff}`;
  ctx.textAlign = "center"; ctx.textBaseline = "top";
  const decX = useAng ? (xTickObj.step < 1 ? 1 : 0) : 2;
  xTickObj.major.forEach(xv => ctx.fillText(xv.toFixed(decX), toX(xv), y0 + h + tickPad));
  ctx.font = `${axWeight}${st.axisLabelSize || 13}px ${ff}`;
  const xLbl = useAng ? `Distance along ${pot.axis}-axis, z (Å)` : `Fractional Coordinate (${pot.axis}/|${pot.axis}|)`;
  ctx.fillText(xLbl, x0 + w / 2, y0 + h + tickPad + (st.tickSize || 12) + 6);

  ctx.font = `${st.tickSize || 12}px ${ff}`;
  ctx.textAlign = "right"; ctx.textBaseline = "middle";
  const decY = yTickObj.step < 1 ? 1 : 0;
  yTickObj.major.forEach(yv => {
    const s = yv.toFixed(decY);
    ctx.fillText(typeof formatPubMinus === "function" ? formatPubMinus(s) : s.replace("-", "−"), x0 - tickPad, toY(yv));
  });
  ctx.save();
  ctx.translate(rx + 18, y0 + h / 2);
  ctx.rotate(-Math.PI / 2);
  ctx.textAlign = "center"; ctx.font = `${axWeight}${st.axisLabelSize || 13}px ${ff}`;
  const yLbl = pot.yRefLabel === "Raw CASTEP" ? "Potential (eV)" : `Potential (${pot.yRefLabel}, eV)`;
  ctx.fillText(yLbl, 0, 0);
  ctx.restore();

  return { id: "POT", x0, y0, w, h, xLo, xHi, yMin, yMax, useAng };
}

function _ppDrawPolarizationPanel(ctx, rx, ry, rw, rh, an, st) {
  const ff = st.fontFamily || '"Times New Roman", Times, serif';
  const axWeight = st.boldAxes ? "700 " : "";
  const padL = 62, padR = 20, padT = 36, padB = 50;
  const x0 = rx + padL, y0 = ry + padT, w = rw - padL - padR, h = rh - padT - padB;

  // Build Cross-Method Out-of-Plane Dipole Moment |μ_z| (Debye) & Berry Cartesian Decomposition!
  const methods = [];
  if (an.berrySummary) {
    methods.push({ label: "Berry Phase\n(Exact)", muD: an.berrySummary.muZ_Debye, p2D: an.berrySummary.p2Dz_pCm, col: "#7c3aed" });
  }
  if (an.pot) {
    methods.push({ label: "Helmholtz\nV(z) ΔΦ", muD: an.pot.helmholtz.muDebye, p2D: an.pot.helmholtz.p2DpCm, col: "#0d9488" });
  }
  if (an.hirshfeldDipole) {
    methods.push({ label: "Hirshfeld\nIonic", muD: an.hirshfeldDipole.muDebye, p2D: an.hirshfeldDipole.p2DpCm, col: "#2563eb" });
  }
  if (an.mullikenDipole) {
    methods.push({ label: "Mulliken\nIonic", muD: an.mullikenDipole.muDebye, p2D: an.mullikenDipole.p2DpCm, col: "#d97706" });
  }

  if (!methods.length) {
    ctx.save();
    ctx.fillStyle = "#f8fafc"; ctx.fillRect(x0, y0, w, h);
    ctx.strokeStyle = "#cbd5e1"; ctx.strokeRect(x0, y0, w, h);
    ctx.fillStyle = "#334155"; ctx.font = "700 13px Inter, sans-serif"; ctx.textAlign = "center";
    ctx.fillText("No Polarization / Charge Data Found", x0 + w / 2, y0 + h / 2 - 10);
    ctx.fillStyle = "#64748b"; ctx.font = "11px Inter, sans-serif";
    ctx.fillText("Load a CASTEP *.castep with calculate_polarisation: true or *Potential Profile.xcd", x0 + w / 2, y0 + h / 2 + 12);
    ctx.restore();
    return { id: "POL", x0, y0, w, h };
  }

  // Top 52% = Out-of-plane Dipole Moment μ_z (Debye) Comparison across Methods;
  // Bottom 48% (if Berry Phase present) = Cartesian Berry Components (P_x, P_y, P_z in C/m²)!
  const splitTwo = !!an.berrySummary;
  const topH = splitTwo ? Math.floor(h * 0.50) : h;
  const botY = y0 + topH + 34;
  const botH = splitTwo ? Math.max(70, h - topH - 34) : 0;

  // --- Sub-chart 1: Dipole Moment μ_z (Debye) Cross-Method Bar Chart ---
  const maxAbsD = Math.max(0.05, ...methods.map(m => Math.abs(m.muD))) * 1.28;
  const hasNeg = methods.some(m => m.muD < -1e-4);
  const yLo1 = hasNeg ? -maxAbsD : 0;
  const yHi1 = maxAbsD;
  const toY1 = (v) => y0 + topH * (1 - (v - yLo1) / (yHi1 - yLo1));
  const yZero1 = toY1(0);

  ctx.save();
  ctx.strokeStyle = "#e2e8f0"; ctx.lineWidth = 0.9; ctx.setLineDash([3, 3]);
  [0.25, 0.5, 0.75].forEach(f => {
    const gy = y0 + topH * f;
    ctx.beginPath(); ctx.moveTo(x0, gy); ctx.lineTo(x0 + w, gy); ctx.stroke();
  });
  ctx.setLineDash([]);
  ctx.strokeStyle = "#64748b"; ctx.lineWidth = 1.0;
  ctx.beginPath(); ctx.moveTo(x0, yZero1); ctx.lineTo(x0 + w, yZero1); ctx.stroke();

  const slotW = w / methods.length;
  const barW = Math.min(48, slotW * 0.52);
  methods.forEach((m, i) => {
    const cx = x0 + (i + 0.5) * slotW;
    const yTop = Math.min(yZero1, toY1(m.muD));
    const bh = Math.max(2, Math.abs(toY1(m.muD) - yZero1));
    ctx.fillStyle = m.col;
    ctx.fillRect(cx - barW / 2, yTop, barW, bh);
    ctx.strokeStyle = "#0f172a"; ctx.lineWidth = 0.8;
    ctx.strokeRect(cx - barW / 2, yTop, barW, bh);

    // Value label
    ctx.fillStyle = "#0f172a"; ctx.font = `700 ${Math.max(9.5, (st.tickSize || 11) - 1)}px ${ff}`;
    ctx.textAlign = "center";
    if (m.muD >= 0) {
      ctx.textBaseline = "bottom";
      ctx.fillText(`${m.muD >= 0 ? "+" : ""}${m.muD.toFixed(3)} D`, cx, yTop - 3);
    } else {
      ctx.textBaseline = "top";
      ctx.fillText(`${m.muD.toFixed(3)} D`, cx, yTop + bh + 3);
    }

    // X Category Label
    ctx.fillStyle = "#334155"; ctx.font = `700 ${Math.max(9.5, (st.tickSize || 11) - 1)}px ${ff}`;
    ctx.textBaseline = "top";
    m.label.split("\n").forEach((ln, li) => {
      ctx.fillText(ln, cx, y0 + topH + 4 + li * 11.5);
    });
  });

  // Box & Y ticks for Sub-chart 1
  ctx.strokeStyle = st.inkColor || "#000000"; ctx.lineWidth = st.borderWidth || 1.5;
  ctx.strokeRect(x0, y0, w, topH);
  ctx.fillStyle = st.inkColor || "#000000"; ctx.font = `${Math.max(9.5, (st.tickSize || 11) - 0.5)}px ${ff}`;
  ctx.textAlign = "right"; ctx.textBaseline = "middle";
  [yLo1, 0.5 * (yLo1 + yHi1), yHi1].forEach(v => {
    const py = toY1(v);
    ctx.beginPath(); ctx.moveTo(x0, py); ctx.lineTo(x0 + 4, py); ctx.stroke();
    ctx.fillText(v.toFixed(2), x0 - 5, py);
  });

  ctx.save(); ctx.translate(rx + 16, y0 + topH / 2); ctx.rotate(-Math.PI / 2);
  ctx.textAlign = "center"; ctx.font = `${axWeight}${Math.max(10.5, (st.axisLabelSize || 12) - 0.5)}px ${ff}`;
  if (typeof drawSciText === "function") drawSciText(ctx, "Dipole μ_{z} (Debye)", 0, 0);
  else ctx.fillText("Dipole μ_z (Debye)", 0, 0);
  ctx.restore();

  ctx.font = `${axWeight}${st.titleSize || 13.5}px ${ff}`; ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
  ctx.fillText("Out-of-Plane Dipole & Berry Polarization", x0 + w / 2, ry + 22);

  // --- Sub-chart 2: Cartesian Berry-Phase Polarization Components (x, y, z) ---
  if (splitTwo && botH >= 65) {
    const bs = an.berrySummary;
    const comps = [
      { ax: "P_{x}", tot: bs.totalCm2[0], col: "#2563eb" },
      { ax: "P_{y}", tot: bs.totalCm2[1], col: "#0d9488" },
      { ax: "P_{z}", tot: bs.totalCm2[2], col: "#7c3aed" }
    ];
    const maxP = Math.max(0.01, ...comps.map(c => Math.abs(c.tot))) * 1.32;
    const toY2 = (v) => botY + botH * (1 - (v + maxP) / (2 * maxP));
    const yZ2 = toY2(0);

    ctx.strokeStyle = "#94a3b8"; ctx.lineWidth = 1.0;
    ctx.beginPath(); ctx.moveTo(x0, yZ2); ctx.lineTo(x0 + w, yZ2); ctx.stroke();

    const sW2 = w / 3, bW2 = Math.min(44, sW2 * 0.45);
    comps.forEach((c, i) => {
      const cx = x0 + (i + 0.5) * sW2;
      const yt = Math.min(yZ2, toY2(c.tot));
      const bh = Math.max(2, Math.abs(toY2(c.tot) - yZ2));
      ctx.fillStyle = c.col; ctx.fillRect(cx - bW2 / 2, yt, bW2, bh);
      ctx.strokeStyle = "#0f172a"; ctx.lineWidth = 0.8; ctx.strokeRect(cx - bW2 / 2, yt, bW2, bh);
      ctx.fillStyle = "#0f172a"; ctx.font = `700 ${Math.max(9, (st.tickSize || 11) - 1.5)}px ${ff}`;
      ctx.textAlign = "center";
      ctx.textBaseline = c.tot >= 0 ? "bottom" : "top";
      ctx.fillText(`${c.tot >= 0 ? "+" : ""}${c.tot.toFixed(4)}`, cx, c.tot >= 0 ? yt - 2 : yt + bh + 2);
      ctx.fillStyle = "#334155"; ctx.textBaseline = "top";
      if (typeof drawSciText === "function") drawSciText(ctx, c.ax, cx, botY + botH + 13);
      else ctx.fillText(c.ax.replace(/[{}]/g, ""), cx, botY + botH + 4);
    });

    ctx.strokeStyle = st.inkColor || "#000000"; ctx.lineWidth = st.borderWidth || 1.5;
    ctx.strokeRect(x0, botY, w, botH);
    ctx.fillStyle = st.inkColor || "#000000"; ctx.font = `${Math.max(9, (st.tickSize || 11) - 1)}px ${ff}`;
    ctx.textAlign = "right"; ctx.textBaseline = "middle";
    [-maxP, 0, maxP].forEach(v => ctx.fillText(v.toFixed(2), x0 - 5, toY2(v)));

    ctx.save(); ctx.translate(rx + 16, botY + botH / 2); ctx.rotate(-Math.PI / 2);
    ctx.textAlign = "center"; ctx.font = `${axWeight}${Math.max(10, (st.axisLabelSize || 12) - 1)}px ${ff}`;
    ctx.fillText("Berry P (C/m²)", 0, 0);
    ctx.restore();
  }
  ctx.restore();

  return { id: "POL", x0, y0, w, h };
}

function _ppDrawMainCanvas(canvas, an) {
  const st = (typeof getCastepPlotStyle === "function") ? getCastepPlotStyle() : {
    fontFamily: '"Times New Roman", Times, Georgia, serif',
    titleSize: 14, axisLabelSize: 13, tickSize: 12, legendSize: 11,
    borderWidth: 1.7, lineWidth: 2.0, tickDir: "in", tickLength: 5,
    gridMode: "off", inkColor: "#000000", boldAxes: true
  };
  const parentW = canvas.parentElement ? (canvas.parentElement.clientWidth - 20) : 920;
  const width = Math.max(720, Math.floor(parentW));
  const height = 470;
  const dpr = (typeof getCastepCanvasDpr === "function") ? getCastepCanvasDpr(width, height) : Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  canvas._logicalW = width;
  canvas._logicalH = height;
  canvas.style.width = "100%";
  canvas.style.maxWidth = `${width}px`;
  canvas.style.height = "auto";

  const ctx = canvas.getContext("2d");
  ctx.save();
  ctx.scale(dpr, dpr);
  if (typeof applyCrispCanvasQuality === "function") applyCrispCanvasQuality(ctx);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, height);

  const layout = an.opts.layout || "dual";
  const vpPot = typeof PlotViewportEngine !== "undefined" ? PlotViewportEngine.getViewport("castep-potential-canvas", layout, "POT") : null;
  const anWithVp = { ...an, opts: { ...an.opts, vpOverride: vpPot } };
  const geoms = [];
  const subRects = [];

  if (layout === "pot_only") {
    const gP = _ppDrawPotentialPanel(ctx, 0, 0, width, height, anWithVp, st);
    geoms.push(gP);
    subRects.push({ key: "pot_profile", label: "Electrostatic Potential V(z)", x: 0, y: 0, w: width, h: height, pngName: `${an.seed}_Potential_Profile.png`, buildExactTable: () => _ppBuildPotentialTable(an) });
  } else if (layout === "pol_only") {
    const gPol = _ppDrawPolarizationPanel(ctx, 0, 0, width, height, anWithVp, st);
    geoms.push(gPol);
    subRects.push({ key: "pol_summary", label: "Polarization & Dipole Comparison", x: 0, y: 0, w: width, h: height, pngName: `${an.seed}_Polarization.png`, buildExactTable: () => _ppBuildPolarizationTable(an) });
  } else {
    const leftW = Math.round(width * 0.58);
    const gP = _ppDrawPotentialPanel(ctx, 0, 0, leftW, height, anWithVp, st);
    const gPol = _ppDrawPolarizationPanel(ctx, leftW, 0, width - leftW, height, anWithVp, st);
    geoms.push(gP, gPol);
    subRects.push(
      { key: "pot_profile", label: "Electrostatic Potential V(z)", x: 0, y: 0, w: leftW, h: height, pngName: `${an.seed}_Potential_Profile.png`, buildExactTable: () => _ppBuildPotentialTable(an) },
      { key: "pol_summary", label: "Polarization & Dipole Comparison", x: leftW, y: 0, w: width - leftW, h: height, pngName: `${an.seed}_Polarization.png`, buildExactTable: () => _ppBuildPolarizationTable(an) }
    );
  }

  CASTEP_POT_POL_STATE.panelGeoms = geoms;
  canvas._subPanelRects = subRects;
  const potG = geoms.find(g => g && g.id === "POT");
  canvas._vpPanels = potG && an.pot ? [{
    key: "POT",
    label: "Electrostatic Potential V(z)",
    px: potG.x0, py: potG.y0, pw: potG.w, ph: potG.h,
    hitX: 0, hitY: 0, hitW: layout === "dual" ? Math.round(width * 0.58) : width, hitH: height,
    xFloor: 0,
    baseX: [0, an.opts.xUnit !== "frac" ? an.pot.cLen : 1.0],
    baseY: (() => {
      const vs = an.pot.pts.map(p => p.vPlot);
      const lo = Math.min(...vs), hi = Math.max(...vs), sp = Math.max(2.0, hi - lo);
      return [lo - sp * 0.14, hi + sp * 0.15];
    })()
  }] : [];
  ctx.restore();
}

// ============================================================================
// 4. Master UI Renderer, Event Binding, Uploads & Export Suite
// ============================================================================

function initCastepPotentialPane() {
  if (CASTEP_POT_POL_STATE.bound) return;
  const canvas = document.getElementById("castep-potential-canvas");
  if (!canvas) return;
  CASTEP_POT_POL_STATE.bound = true;

  if (typeof CASTEP_PLOT_CTX_SPECS !== "undefined" && !CASTEP_PLOT_CTX_SPECS["castep-potential-canvas"]) {
    CASTEP_PLOT_CTX_SPECS["castep-potential-canvas"] = {
      label: "Electrostatic Potential & Polarization",
      pngName: "CASTEP_Potential_Polarization.png",
      dataItems: []
    };
  }
  canvas.title = "Ctrl+Scroll: Zoom • Left-Drag: Box Zoom • Middle-Drag: Pan • Double-Click: Reset • Right-Click: Copy HD/TSV";
  canvas.addEventListener("contextmenu", (ev) => {
    if (typeof showCastepPlotContextMenu === "function") {
      ev.preventDefault();
      showCastepPlotContextMenu("castep-potential-canvas", ev.clientX, ev.clientY);
    }
  });
  canvas.addEventListener("mousemove", (ev) => {
    const an = CASTEP_POT_POL_STATE.lastAnalysis;
    const rd = document.getElementById("castep-pot-readout");
    if (!an || !an.pot || !rd) return;
    const g = (CASTEP_POT_POL_STATE.panelGeoms || []).find(p => p.id === "POT");
    if (!g) return;
    const br = canvas.getBoundingClientRect();
    const log = typeof getCanvasLogicalSize === "function" ? getCanvasLogicalSize(canvas) : { w: br.width, h: br.height };
    const mx = (ev.clientX - br.left) * (log.w / Math.max(1, br.width));
    const my = (ev.clientY - br.top) * (log.h / Math.max(1, br.height));
    if (mx < g.x0 || mx > g.x0 + g.w || my < g.y0 || my > g.y0 + g.h) return;
    const xVal = g.xLo + ((mx - g.x0) / g.w) * (g.xHi - g.xLo);
    const best = an.pot.pts.reduce((a, b) => {
      const xa = g.useAng ? a.zA : a.u, xb = g.useAng ? b.zA : b.u;
      return Math.abs(xb - xVal) < Math.abs(xa - xVal) ? b : a;
    });
    const relF = an.pot.fermiEv !== null ? ` • V − E<sub>F</sub> = <strong>${(best.vRaw - an.pot.fermiEv).toFixed(4)} eV</strong>` : "";
    rd.innerHTML = `<strong>Electrostatic Potential V(z)</strong> • z = <strong>${best.zA.toFixed(3)} Å</strong> (frac = ${best.u.toFixed(4)}) | <span style="color:#6d28d9; font-weight:700;">V(z) = ${best.vPlot.toFixed(4)} eV</span>${relF}`;
  });
  if (typeof PlotViewportEngine !== "undefined") {
    PlotViewportEngine.attach(canvas, {
      isActive: () => Boolean(CASTEP_POT_POL_STATE.lastAnalysis?.pot),
      getViewKey: () => CASTEP_POT_POL_STATE.lastAnalysis?.opts?.layout || "dual",
      getPanels: () => canvas._vpPanels || [],
      onRender: () => {
        if (CASTEP_POT_POL_STATE.lastAnalysis) _ppDrawMainCanvas(canvas, CASTEP_POT_POL_STATE.lastAnalysis);
      }
    });
  }
}

function renderCastepPotentialPane() {
  initCastepPotentialPane();
  const an = computeCastepPotPolAnalysis();
  CASTEP_POT_POL_STATE.lastAnalysis = an;

  // Populate default t_eff placeholder
  const teffEl = document.getElementById("castep-pot-teff");
  if (teffEl && !teffEl.value) teffEl.placeholder = `${an.crys.tEffAutoA.toFixed(2)} Å`;

  // 1) Top Compact Summary Strip
  const strip = document.getElementById("castep-pot-summary-strip");
  if (strip) {
    const potTag = an.pot ? `<span style="color:#6d28d9; font-weight:700;">● ${_ppEsc(an.pot.sourceFile)} (${_ppEsc(an.pot.sourceFormat)})</span>` : `<span style="color:#64748b;">No *.cst_esp / .xcd loaded</span>`;
    const polTag = an.berrySummary ? `<span style="color:#0f766e; font-weight:700;">● Berry Polarization: Active</span>` : `<span style="color:#64748b;">Berry Phase: Off</span>`;
    const dipTag = an.polar.dipoleCorrMode && an.polar.dipoleCorrMode !== "None"
      ? `<span><strong>Dipole Corr:</strong> ${_ppEsc(an.polar.dipoleCorrMode)} (${_ppEsc(an.polar.dipoleCorrDir || "Z")}${an.polar.dipoleCorrEnergyEv !== null ? `, dE=${an.polar.dipoleCorrEnergyEv.toFixed(5)} eV` : ""})</span>`
      : "";
    const vacFixTag = an.pot
      ? (an.pot.vacFixMode && an.pot.vacFixMode !== "off"
          ? `<span style="color:#0f766e; font-weight:700;">● Vac Rectified: ${an.pot.vacFixMode === "flat" ? "Flat Plateau + De-Ring" : "Smooth E-Slope + De-Ring"} (mL=${an.pot.slopeLeftVA.toFixed(2)}, mR=${an.pot.slopeRightVA.toFixed(2)} eV/Å)</span>`
          : (an.pot.needsSlopeFixHint
              ? `<span style="color:#b45309; font-weight:700;">⚠ Vacuum slope/ringing detected (m=${Math.max(Math.abs(an.pot.slopeLeftVA), Math.abs(an.pot.slopeRightVA)).toFixed(2)} eV/Å) — enable Vac Fix</span>`
              : ""))
      : "";
    strip.innerHTML = `
      <span><strong>System:</strong> ${_ppFmtFormulaHtml(an.crys.formula)} (c=${an.crys.cLen.toFixed(3)} Å, A=${an.crys.areaXY.toFixed(2)} Å², V=${an.crys.vol.toFixed(1)} Å³)</span>
      ${potTag}
      ${polTag}
      ${dipTag}
      ${vacFixTag}
    `;
  }

  // 2) 4 Scientific KPI Cards
  const kpiBox = document.getElementById("castep-pot-kpi-grid");
  if (kpiBox) {
    const pot = an.pot;
    const bs = an.berrySummary;
    const dPhiDisp = pot ? `${Math.abs(pot.deltaPhiEv).toFixed(3)}` : (bs ? `${Math.abs(bs.dPhiEquivEv).toFixed(3)}*` : "—");
    const wfLTxt = pot?.wfLeftEv != null ? `${pot.wfLeftEv.toFixed(3)} eV` : "—";
    const wfRTxt = pot?.wfRightEv != null ? `${pot.wfRightEv.toFixed(3)} eV` : "—";
    const wellTxt = pot && pot.deltaVWellEv > 0.01 ? `${pot.deltaVWellEv.toFixed(2)} eV` : "—";
    const efTxt = pot?.fermiEv != null ? `${pot.fermiEv.toFixed(3)} eV` : (an.polar.fermiEv != null ? `${an.polar.fermiEv.toFixed(3)} eV` : "—");

    const p2DMain = bs ? `${bs.p2Dz_pCm.toFixed(3)}` : (pot ? `${pot.helmholtz.p2DpCm.toFixed(3)}` : "—");
    const p2DSrc = bs ? "CASTEP Berry Phase (Exact)" : (pot ? "Helmholtz from V(z) ΔΦ" : "Load .castep or Potential.xcd");

    const muMainD = bs ? `${bs.muZ_Debye.toFixed(4)}` : (pot ? `${pot.helmholtz.muDebye.toFixed(4)}` : "—");
    const muMainEA = bs ? `${bs.muZ_eAng.toFixed(5)} e·Å` : (pot ? `${pot.helmholtz.muEAng.toFixed(5)} e·Å` : "—");
    const einVA = pot ? `${pot.helmholtz.einVA.toFixed(4)} V/Å` : (bs ? `${bs.einVA.toFixed(4)} V/Å` : "—");
    const einMV = pot ? `${pot.helmholtz.einMVcm.toFixed(2)} MV/cm` : (bs ? `${bs.einMVcm.toFixed(2)} MV/cm` : "—");

    kpiBox.innerHTML = `
      <div class="tr-kpi-card" style="border-top-color:#7c3aed;">
        <div class="tr-kpi-hd">⚡ Electrostatic Potential &amp; Work Function</div>
        <div class="tr-kpi-main" style="color:#6d28d9;">ΔΦ = ${dPhiDisp} <span class="tr-unit">eV</span></div>
        <div class="tr-kpi-grid-rows">
          <span>Φ<sub>Left</sub>: <strong>${wfLTxt}</strong></span>
          <span>Φ<sub>Right</sub>: <strong>${wfRTxt}</strong></span>
          <span>ΔV<sub>well</sub>: <strong>${wellTxt}</strong></span>
          <span>E<sub>F</sub>: <strong>${efTxt}</strong></span>
        </div>
        <div class="tr-kpi-note">${pot ? `${_ppEsc(pot.sourceFormat)} • ${pot.pts.length} pts • ${pot.wells.length} atomic well(s)${pot.fermiRefLabel ? ` • Ref: ${pot.fermiRefLabel}` : ""}` : "Upload *.cst_esp, *Potential Profile.xcd, or *.pot_fmt to resolve V(z)"}</div>
      </div>

      <div class="tr-kpi-card" style="border-top-color:#0d9488;">
        <div class="tr-kpi-hd">🧲 2D &amp; 3D Spontaneous Polarization</div>
        <div class="tr-kpi-main" style="color:#0f766e;">P<sub>2D,z</sub> = ${p2DMain} <span class="tr-unit">pC/m</span></div>
        <div class="tr-kpi-grid-rows">
          <span>P<sub>3D,z</sub> (cell): <strong>${bs ? bs.pz.toFixed(5) + " C/m²" : "—"}</strong></span>
          <span>P<sub>z</sub> (e/Å²): <strong>${bs ? bs.pz_eA2.toExponential(3) : "—"}</strong></span>
          <span>P<sub>3D,slab</sub>: <strong>${bs ? bs.pSlabZ_uCcm2.toFixed(3) + " μC/cm²" : "—"}</strong></span>
          <span>|P<sub>xy</sub>|: <strong>${bs ? Math.hypot(bs.px, bs.py).toFixed(4) + " C/m²" : "—"}</strong></span>
        </div>
        <div class="tr-kpi-note">${p2DSrc} • Slab t<sub>eff</sub> = ${an.tEffA.toFixed(2)} Å</div>
      </div>

      <div class="tr-kpi-card" style="border-top-color:#2563eb;">
        <div class="tr-kpi-hd">🔋 Dipole Moment μ<sub>z</sub> &amp; Built-In Field</div>
        <div class="tr-kpi-main" style="color:#1d4ed8;">μ<sub>z</sub> = ${muMainD} <span class="tr-unit">Debye</span></div>
        <div class="tr-kpi-grid-rows">
          <span>μ<sub>z</sub> (e·Å): <strong>${muMainEA}</strong></span>
          <span>E<sub>in</sub>: <strong>${einVA}</strong></span>
          <span>E<sub>in</sub> (MV/cm): <strong>${einMV}</strong></span>
          <span>Dipole dE: <strong>${an.polar.dipoleCorrEnergyEv !== null ? an.polar.dipoleCorrEnergyEv.toFixed(5) + " eV" : "—"}</strong></span>
        </div>
        <div class="tr-kpi-note">1 e·Å = 4.8032 D • d<sub>outer</sub> = ${an.crys.dOuterA.toFixed(3)} Å${an.polar.appliedEfield ? ` • E<sub>ext</sub>=(${an.polar.appliedEfield.map(v=>v.toFixed(2)).join(",")}) V/Å` : ""}</div>
      </div>

      <div class="tr-kpi-card" style="border-top-color:#d97706;">
        <div class="tr-kpi-hd">⚛️ Cross-Method Dipole Consistency</div>
        <div class="tr-kpi-main" style="color:#b45309;">${an.hirshfeldDipole ? `μ<sub>Hirsh</sub> = ${an.hirshfeldDipole.muDebye.toFixed(3)}` : (an.mullikenDipole ? `μ<sub>Mul</sub> = ${an.mullikenDipole.muDebye.toFixed(3)}` : "—")} <span class="tr-unit">Debye</span></div>
        <div class="tr-kpi-grid-rows">
          <span>Helmholtz: <strong>${pot ? pot.helmholtz.muDebye.toFixed(4) + " D" : "—"}</strong></span>
          <span>Berry Phase: <strong>${bs ? bs.muZ_Debye.toFixed(4) + " D" : "—"}</strong></span>
          <span>Hirshfeld: <strong>${an.hirshfeldDipole ? an.hirshfeldDipole.muDebye.toFixed(4) + " D" : "—"}</strong></span>
          <span>Mulliken: <strong>${an.mullikenDipole ? an.mullikenDipole.muDebye.toFixed(4) + " D" : "—"}</strong></span>
        </div>
        <div class="tr-kpi-note">Quantum Berry Phase &amp; Helmholtz ΔΦ include full electron-cloud redistribution; point-charge dipoles are ionic estimates.</div>
      </div>
    `;
  }

  // 3) Render High-DPI Canvas
  const canvas = document.getElementById("castep-potential-canvas");
  if (canvas) _ppDrawMainCanvas(canvas, an);

  // 4) Table 1: CASTEP Berry-Phase Polarization Tensor (Reciprocal + Cartesian)
  const berryTbody = document.getElementById("castep-pot-berry-tbody");
  if (berryTbody) {
    if (an.polar.hasBerry) {
      const rows = [];
      an.polar.recipRows.forEach(r => {
        const ratio = r.quantum > 1e-6 ? Math.abs(r.total) / r.quantum : 0;
        const flag = ratio > 0.35 ? ` <span style="color:#b45309; font-weight:700;" title="Close to ±Q/2 branch boundary — verify branch continuity">⚠️</span>` : "";
        rows.push(`
          <tr>
            <td><strong>${_ppEsc(r.label)}</strong> <span style="color:#64748b; font-size:10px;">(${r.dir.map(v=>v.toFixed(2)).join(",")})</span></td>
            <td>Recip.</td>
            <td>${r.ionic.toFixed(4)}</td>
            <td>${r.elec.toFixed(4)}</td>
            <td style="font-weight:800; color:#6d28d9;">${r.total.toFixed(4)}${flag}</td>
            <td>${r.quantum.toFixed(4)}</td>
            <td>${(r.total * an.crys.cLen * 100).toFixed(2)}</td>
          </tr>`);
      });
      if (an.berrySummary) {
        const bs = an.berrySummary;
        ["x", "y", "z"].forEach((ax, i) => {
          const tot = bs.totalCm2[i];
          const p2D = tot * an.crys.cLen * 100.0;
          rows.push(`
            <tr style="${ax === "z" ? "background:#f5f3ff;" : ""}">
              <td><strong>Cart. P<sub>${ax}</sub></strong></td>
              <td>Cartesian</td>
              <td>${bs.ionicCm2[i].toFixed(6)}</td>
              <td>${bs.elecCm2[i].toFixed(6)}</td>
              <td style="font-weight:800; color:${ax === "z" ? "#0f766e" : "#1e293b"};">${tot.toFixed(6)}</td>
              <td>${(tot * PP_CM2_TO_E_PER_A2).toExponential(3)} e/Å²</td>
              <td style="font-weight:700;">${p2D.toFixed(3)}</td>
            </tr>`);
        });
      }
      berryTbody.innerHTML = rows.join("");
    } else {
      berryTbody.innerHTML = `<tr><td colspan="7" style="text-align:center; padding:12px; color:#64748b;">No CASTEP Berry-Phase polarization block found in active <code>*.castep</code>. Set <code>calculate_polarisation : true</code> in CASTEP or upload a <code>Polarization.castep</code> file above.</td></tr>`;
    }
  }

  // 5) Table 2: Atomic Layer Positions, Hirshfeld/Mulliken Charges & Dipole Contributions
  const chargeTbody = document.getElementById("castep-pot-charges-tbody");
  if (chargeTbody) {
    if (an.atomChargeRows.length) {
      chargeTbody.innerHTML = an.atomChargeRows.map(a => `
        <tr>
          <td><strong>${_ppEsc(a.label)}</strong></td>
          <td>${a.zSlabA.toFixed(3)}</td>
          <td>${a.dzRelA >= 0 ? "+" : ""}${a.dzRelA.toFixed(3)}</td>
          <td style="color:${a.mullikenQ < 0 ? "#2563eb" : "#dc2626"}; font-weight:700;">${a.mullikenQ !== null ? (a.mullikenQ >= 0 ? "+" : "") + a.mullikenQ.toFixed(3) : "—"}</td>
          <td style="color:${a.hirshfeldQ < 0 ? "#2563eb" : "#dc2626"}; font-weight:700;">${a.hirshfeldQ !== null ? (a.hirshfeldQ >= 0 ? "+" : "") + a.hirshfeldQ.toFixed(3) : "—"}</td>
          <td>${a.muHirsh !== null ? (a.muHirsh >= 0 ? "+" : "") + a.muHirsh.toFixed(4) : "—"}</td>
          <td>${a.bornZzz !== null ? a.bornZzz.toFixed(3) : "—"}</td>
        </tr>`).join("");
    } else {
      chargeTbody.innerHTML = `<tr><td colspan="7" style="text-align:center; padding:12px; color:#64748b;">Load a CASTEP calculation to inspect atomic layer charges &amp; dipole contributions.</td></tr>`;
    }
  }

  // 6) Optional Table 3: Multi-Job Polarization & Electric-Field Sweep Summary (when >=2 workspace jobs have data!)
  const multiCard = document.getElementById("castep-pot-multijob-card");
  const multiTbody = document.getElementById("castep-pot-multijob-tbody");
  if (multiCard && multiTbody) {
    if (an.multiJobRows.length >= 2) {
      multiCard.style.display = "block";
      multiTbody.innerHTML = an.multiJobRows.map(r => `
        <tr style="cursor:pointer;" onclick="if(typeof loadCastepJobIntoStudio==='function') loadCastepJobIntoStudio('${_ppEsc(r.jobId)}')">
          <td><strong>${_ppEsc(r.title)}</strong></td>
          <td>${r.efieldZ !== null ? r.efieldZ.toFixed(2) : "—"}</td>
          <td>${r.deltaPhiEv !== null ? Math.abs(r.deltaPhiEv).toFixed(4) : "—"}</td>
          <td>${r.pzCm2 !== null ? r.pzCm2.toFixed(6) : "—"}</td>
          <td>${r.pz_eA2 !== null ? r.pz_eA2.toExponential(3) : "—"}</td>
          <td style="font-weight:700; color:#0f766e;">${r.p2D_pCm !== null ? r.p2D_pCm.toFixed(3) : "—"}</td>
          <td>${r.muZ_eA !== null ? r.muZ_eA.toFixed(5) : "—"}</td>
          <td style="font-weight:700; color:#6d28d9;">${r.muZ_D !== null ? r.muZ_D.toFixed(4) : "—"}</td>
        </tr>`).join("");
    } else {
      multiCard.style.display = "none";
    }
  }
}
window.renderCastepPotentialPane = renderCastepPotentialPane;

// ---------------- Interactive Controls, Uploads & Export ----------------

function zoomCastepPotentialPlot(factor) {
  CASTEP_POT_POL_STATE.zoom = Math.max(1.0, Math.min(8.0, Number(((CASTEP_POT_POL_STATE.zoom || 1.0) * factor).toFixed(3))));
  renderCastepPotentialPane();
}
window.zoomCastepPotentialPlot = zoomCastepPotentialPlot;

function resetCastepPotentialZoom() {
  CASTEP_POT_POL_STATE.zoom = 1.0;
  CASTEP_POT_POL_STATE.panX = 0;
  if (typeof PlotViewportEngine !== "undefined") PlotViewportEngine.reset("castep-potential-canvas");
  renderCastepPotentialPane();
}
window.resetCastepPotentialZoom = resetCastepPotentialZoom;

async function onCastepPotentialAxisChange() {
  const ax = document.getElementById("castep-pot-axis")?.value || "c";
  const job = _ppGetActiveJob();
  if (ax !== "c" && job && !job.potential_data && typeof ensureJobPotentialHydrated === "function") {
    await ensureJobPotentialHydrated(job, { forceCstEsp: true });
  }
  renderCastepPotentialPane();
}
window.onCastepPotentialAxisChange = onCastepPotentialAxisChange;

function resetCastepPotentialSettings() {
  const setV = (id, v) => {
    const el = document.getElementById(id);
    if (!el) return;
    if (el.type === "checkbox") el.checked = Boolean(v);
    else el.value = String(v);
  };
  setV("castep-pot-layout", "dual");
  setV("castep-pot-axis", "c");
  setV("castep-pot-xunit", "angstrom");
  setV("castep-pot-zref", "raw");
  setV("castep-pot-annot", "both");
  setV("castep-pot-fix", "off");
  setV("castep-pot-autocenter", true);
  setV("castep-pot-flipz", false);
  setV("castep-pot-shift", "0");
  setV("castep-pot-inset", true);
  setV("castep-pot-guides", true);
  setV("castep-pot-color", "#7c5cb8");
  setV("castep-pot-teff", "");
  CASTEP_POT_POL_STATE.zoom = 1.0;
  CASTEP_POT_POL_STATE.panX = 0;
  renderCastepPotentialPane();
}
window.resetCastepPotentialSettings = resetCastepPotentialSettings;

function clearCastepPotentialOverrides() {
  CASTEP_POT_POL_STATE.overridePotential = null;
  CASTEP_POT_POL_STATE.overridePolarCastep = null;
  CASTEP_POT_POL_STATE.overrideBands = null;
  CASTEP_POT_POL_STATE.overrideSourceName = "";
  renderCastepPotentialPane();
}
window.clearCastepPotentialOverrides = clearCastepPotentialOverrides;

async function handleCastepPotentialFileUpload(event) {
  const files = Array.from(event?.target?.files || []);
  if (event?.target) event.target.value = "";
  if (!files.length) return;
  await loadCastepPotentialFilesList(files);
}
window.handleCastepPotentialFileUpload = handleCastepPotentialFileUpload;

async function loadCastepPotentialFilesList(files) {
  let loadedPot = false, loadedCastep = false, loadedBands = false;
  const axisPref = document.getElementById("castep-pot-axis")?.value || "c";
  for (const f of files) {
    const low = f.name.toLowerCase();
    if (low.endsWith(".cst_esp")) {
      const buf = await f.arrayBuffer();
      const parsed = parseCastepCstEspArrayBuffer(buf, f.name, axisPref);
      if (parsed) {
        CASTEP_POT_POL_STATE.overridePotential = parsed;
        CASTEP_POT_POL_STATE.overrideSourceName = f.name;
        loadedPot = true;
      }
      continue;
    }
    const txt = await f.text();
    if (low.endsWith(".xcd")) {
      const parsed = parseCastepPotentialXcdText(txt, f.name);
      if (parsed) {
        CASTEP_POT_POL_STATE.overridePotential = parsed;
        CASTEP_POT_POL_STATE.overrideSourceName = f.name;
        loadedPot = true;
      }
    } else if (low.endsWith(".pot_fmt") || low.endsWith(".epot_fmt")) {
      const parsed = parseCastepPotFmtText(txt, f.name, axisPref);
      if (parsed) {
        CASTEP_POT_POL_STATE.overridePotential = parsed;
        CASTEP_POT_POL_STATE.overrideSourceName = f.name;
        loadedPot = true;
      }
    } else if (low.endsWith(".castep")) {
      CASTEP_POT_POL_STATE.overridePolarCastep = txt;
      if (!CASTEP_POT_POL_STATE.overrideSourceName) CASTEP_POT_POL_STATE.overrideSourceName = f.name;
      loadedCastep = true;
    } else if (low.endsWith(".bands") && typeof parseCastepBandsTextClient === "function") {
      const pb = parseCastepBandsTextClient(txt);
      if (pb) {
        CASTEP_POT_POL_STATE.overrideBands = pb;
        loadedBands = true;
      }
    } else if (low.endsWith(".csv") || low.endsWith(".dat") || low.endsWith(".tsv") || low.endsWith(".txt")) {
      const parsed = parseGenericPotentialTableText(txt, f.name);
      if (parsed) {
        CASTEP_POT_POL_STATE.overridePotential = parsed;
        CASTEP_POT_POL_STATE.overrideSourceName = f.name;
        loadedPot = true;
      }
    }
  }
  renderCastepPotentialPane();
  if (typeof showToast === "function") {
    if (loadedPot || loadedCastep || loadedBands) {
      const what = [
        loadedPot ? "Potential Profile V(z)" : "",
        loadedCastep ? "CASTEP Polarization/Charges" : "",
        loadedBands ? "VBM/E_F Reference" : ""
      ].filter(Boolean).join(" + ");
      showToast(`Loaded ${what}!`, "success");
    } else {
      showToast("No Potential (.cst_esp / .xcd / .pot_fmt / .csv) or CASTEP (.castep / .bands) data recognized in selected files.", "warning");
    }
  }
}
window.loadCastepPotentialFilesList = loadCastepPotentialFilesList;

function _ppBuildPotentialTable(an) {
  if (!an || !an.pot) return { title: "Electrostatic Potential V(z)", headers: ["z_A", "z_frac", "V_raw_eV", "V_plot_eV"], rows: [] };
  return {
    title: `Electrostatic Potential V(z) (${an.crys.formula})`,
    headers: ["z_A", "z_frac", "V_raw_eV", "V_plot_eV"],
    rows: an.pot.pts.map(p => [
      Number(p.zA.toFixed(6)), Number(p.u.toFixed(6)),
      Number(p.vRaw.toFixed(6)), Number(p.vPlot.toFixed(6))
    ])
  };
}

function _ppBuildPolarizationTable(an) {
  const rows = [];
  if (an.berrySummary) {
    const bs = an.berrySummary;
    rows.push(["Berry Phase (CASTEP Exact)", Number(bs.pz.toFixed(6)), Number(bs.pz_eA2.toExponential(4)), Number(bs.p2Dz_pCm.toFixed(4)), Number(bs.muZ_eAng.toFixed(6)), Number(bs.muZ_Debye.toFixed(5))]);
  }
  if (an.pot) {
    const h = an.pot.helmholtz;
    rows.push(["Helmholtz V(z) Delta_Phi", Number(h.p3DCellCm2.toFixed(6)), Number((h.p3DCellCm2 * PP_CM2_TO_E_PER_A2).toExponential(4)), Number(h.p2DpCm.toFixed(4)), Number(h.muEAng.toFixed(6)), Number(h.muDebye.toFixed(5))]);
  }
  if (an.hirshfeldDipole) {
    const hd = an.hirshfeldDipole;
    rows.push(["Iterative Hirshfeld Ionic", "", "", Number(hd.p2DpCm.toFixed(4)), Number(hd.muEAng.toFixed(6)), Number(hd.muDebye.toFixed(5))]);
  }
  if (an.mullikenDipole) {
    const md = an.mullikenDipole;
    rows.push(["Mulliken Ionic", "", "", Number(md.p2DpCm.toFixed(4)), Number(md.muEAng.toFixed(6)), Number(md.muDebye.toFixed(5))]);
  }
  return {
    title: `Polarization & Dipole Summary (${an.crys.formula})`,
    headers: ["Method", "P_3D_z_Cm2", "P_z_e_per_A2", "P_2D_z_pCm", "Dipole_mu_z_eA", "Dipole_mu_z_Debye"],
    rows
  };
}

async function copyCastepPotentialTSV() {
  const an = CASTEP_POT_POL_STATE.lastAnalysis;
  if (!an) return;
  const tbl = an.pot ? _ppBuildPotentialTable(an) : _ppBuildPolarizationTable(an);
  const tsv = [tbl.headers.join("\t"), ...tbl.rows.map(r => r.join("\t"))].join("\n");
  window._lastCastepPotExportInfo = { rows: tbl.rows.length, headers: tbl.headers };
  try {
    await navigator.clipboard.writeText(tsv);
    if (typeof showToast === "function") showToast(`Copied ${tbl.title} TSV (${tbl.rows.length} rows)!`, "success");
  } catch {
    if (typeof showToast === "function") showToast(`Prepared ${tbl.title} TSV (${tbl.rows.length} rows).`, "info");
  }
}
window.copyCastepPotentialTSV = copyCastepPotentialTSV;

function exportCastepPotentialCSV() {
  const an = CASTEP_POT_POL_STATE.lastAnalysis;
  if (!an) return;
  const tbl = an.pot ? _ppBuildPotentialTable(an) : _ppBuildPolarizationTable(an);
  const csv = [tbl.headers.join(","), ...tbl.rows.map(r => r.join(","))].join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `${an.seed}_Potential_Polarization.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
}
window.exportCastepPotentialCSV = exportCastepPotentialCSV;

function exportCastepPotentialXLSX() {
  const an = CASTEP_POT_POL_STATE.lastAnalysis;
  if (!an || typeof buildXlsxBlob !== "function") { exportCastepPotentialCSV(); return; }
  const summaryRows = [
    ["Material", an.crys.formula, ""],
    ["Cell c (A)", Number(an.crys.cLen.toFixed(5)), "A"],
    ["In-plane Area A (A^2)", Number(an.crys.areaXY.toFixed(5)), "A^2"],
    ["Cell Volume V (A^3)", Number(an.crys.vol.toFixed(5)), "A^3"],
    ["Outer Atomic Thickness d_outer", Number(an.crys.dOuterA.toFixed(4)), "A"],
    ["Effective Slab Thickness t_eff", Number(an.tEffA.toFixed(4)), "A"],
    ["Work Function Phi_Left", an.pot?.wfLeftEv != null ? Number(an.pot.wfLeftEv.toFixed(4)) : "", "eV"],
    ["Work Function Phi_Right", an.pot?.wfRightEv != null ? Number(an.pot.wfRightEv.toFixed(4)) : "", "eV"],
    ["Vacuum Dipole Step Delta_Phi", an.pot ? Number(an.pot.deltaPhiEv.toFixed(5)) : "", "eV"],
    ["Outer Well Difference Delta_V_well", an.pot ? Number(an.pot.deltaVWellEv.toFixed(4)) : "", "eV"],
    ["Dipole Correction Mode", an.polar.dipoleCorrMode, an.polar.dipoleCorrDir],
    ["Dipole Correction dE", an.polar.dipoleCorrEnergyEv !== null ? an.polar.dipoleCorrEnergyEv : "", "eV"]
  ];
  const sheets = [
    { name: "Summary", headers: ["Parameter", "Value", "Units"], rows: summaryRows },
    { name: "Polarization_Methods", ..._ppBuildPolarizationTable(an) }
  ];
  if (an.pot) sheets.push({ name: "Potential_Profile_Vz", ..._ppBuildPotentialTable(an) });
  if (an.atomChargeRows.length) {
    sheets.push({
      name: "Atomic_Charges_Dipole",
      headers: ["Atom", "z_slab_A", "dz_rel_A", "Mulliken_q_e", "Hirshfeld_q_e", "mu_Hirshfeld_eA", "Born_Zzz"],
      rows: an.atomChargeRows.map(a => [a.label, Number(a.zSlabA.toFixed(4)), Number(a.dzRelA.toFixed(4)), a.mullikenQ ?? "", a.hirshfeldQ ?? "", a.muHirsh != null ? Number(a.muHirsh.toFixed(5)) : "", a.bornZzz ?? ""])
    });
  }
  if (an.multiJobRows.length >= 2) {
    sheets.push({
      name: "Multi_Job_Polarization",
      headers: ["Job", "E_Field_VA", "Delta_Phi_eV", "P_z_Cm2", "P_z_eA2", "P_2D_pCm", "Dipole_mu_z_eA", "Dipole_mu_z_Debye"],
      rows: an.multiJobRows.map(r => [r.title, r.efieldZ ?? "", r.deltaPhiEv ?? "", r.pzCm2 ?? "", r.pz_eA2 ?? "", r.p2D_pCm ?? "", r.muZ_eA ?? "", r.muZ_D ?? ""])
    });
  }
  const blob = buildXlsxBlob(sheets);
  if (blob && typeof triggerBlobDownload === "function") {
    triggerBlobDownload(blob, `${an.seed}_Potential_Polarization.xlsx`);
    if (typeof showToast === "function") showToast(`Exported ${sheets.length}-sheet Excel workbook ${an.seed}_Potential_Polarization.xlsx!`, "success");
  }
}
window.exportCastepPotentialXLSX = exportCastepPotentialXLSX;


// ============================================================================
// POST-DATA PROCESSING — SUB-TAB 4: MULTI-FIELD CASTEP POLARIZATION,
// DIPOLE, DIELECTRIC RESPONSE & CHARGE/FORCE SWEEP STUDIO (v240)
// ============================================================================

const POL_CM2_TO_DEBYE_PER_A3 = 1.0 / 3.33564095; // μ[D] = P[C/m²] * V[Å³] / 3.33564095
const POL_ALPHA_D_VA_TO_A3 = 2.99792458;          // α_vol[Å³] = 2.99792458 * α[D/(V/Å)]

window.POL_SWEEP_STATE = {
  cases: [],
  activeCaseIdx: 0,
  activeView: "sweep_p", // "sweep_p" | "charges_forces" | "active_case" | "compare"
  axis: "z",             // "z" | "x" | "y" | "mag"
  unit: "p2d",           // "p2d" | "dipole_d" | "dipole_ea" | "p3d" | "peff"
  dEffA: 6.50,
  fitMode: "linear",     // "linear" | "quad" | "cubic" | "none"
  paramName: "Electric field",
  paramUnit: "V/Å",
  unwrapQ: true,
  showDecomp: false,
  showFit: true,
  showLabels: false,
  sortMode: "param",     // "param" | "name" | "manual"
  sortAsc: true,
  zoom: 1.0,
  zoomTarget: "all",     // "all" | "A" | "B"
  panelZooms: { A: 1.0, B: 1.0 },
  dragSrcIdx: -1,
  bound: false,
  sweepSummary: null,
  panelGeoms: []
};

function _polCleanZero(v, dec = 4) {
  if (!Number.isFinite(v)) return 0;
  const eps = 0.5 * Math.pow(10, -dec);
  return Math.abs(v) < eps ? 0 : v;
}

function _polFmtSigned(v, dec = 3) {
  if (!Number.isFinite(v)) return "—";
  const c = _polCleanZero(v, dec);
  return (c >= 0 ? "+" : "") + c.toFixed(dec);
}

function _polFmtFixed(v, dec = 3) {
  if (!Number.isFinite(v)) return "—";
  return _polCleanZero(v, dec).toFixed(dec);
}

function _polIsRelevantFile(file) {
  const low = String(file?.name || "").toLowerCase();
  if (!low || low.startsWith(".")) return false;
  if (/\.(check|castep_bin|wvfn|bib|xsd|msi|chdiff|ome_bin|cst_vel|geom|md|png|jpg|jpeg|gif|pdf|zip|rar|7z|xlsx|pptx|docx|trj|phonon|efield_check)$/i.test(low)) {
    return false;
  }
  if (/_dos\.(bands|castep|cell|param|xcd)$/i.test(low)) return false;
  return /\.(castep|cell|param|cst_esp|pot_fmt|epot_fmt|xcd|bands)$/i.test(low);
}

function _polExtractParamFromText(nameStr) {
  const s = String(nameStr || "");
  if (!s) return null;
  // Priority 1: Explicit E-field markers (E+0.4, E-0.2, Ef_0.6, Efield=-0.3, F+0.2, 0.4VA, -0.2V)
  const patterns = [
    /(?:^|[_\-\s/\\(])(?:efield|e_field|ef|e|field|ez|fz|f)\s*[=:_]?\s*([+-]?\d+(?:\.\d+)?)\s*(?:v\/?a|ev\/?a|v)?(?:$|[_\-\s/\\),])/i,
    /([+-]?\d+(?:\.\d+)?)\s*(?:v_?a|v\/a|ev\/a|v_?ang|mv\/cm|v\/nm)/i,
    /(?:^|[_\-\s/\\])([+-]\d+(?:\.\d+)?)(?:$|[_\-\s/\\])/
  ];
  for (const re of patterns) {
    const m = s.match(re);
    if (m) {
      const val = parseFloat(m[1]);
      if (Number.isFinite(val)) return val;
    }
  }
  // Priority 2: Pristine / zero markers
  if (/(?:^|[_\-\s/\\])(0|zero|pristine|bare|unstrained|no[_\-]?field)(?:$|[_\-\s/\\])/i.test(s)) {
    return 0;
  }
  // Priority 3: Standalone number in folder/file name (avoiding space-group/year numbers like 2026)
  const nums = [...s.matchAll(/([+-]?\d+(?:\.\d+)?)/g)]
    .map(m => parseFloat(m[1]))
    .filter(v => Number.isFinite(v) && Math.abs(v) < 500);
  if (nums.length) return nums[nums.length - 1];
  return null;
}

function _polFormatFolderDisplayName(relDir, seed) {
  const parts = String(relDir || "").replace(/\\/g, "/").split("/").filter(Boolean);
  if (!parts.length) return seed || "Polarization";
  const last = parts[parts.length - 1];
  const parent = parts.length >= 2 ? parts[parts.length - 2] : "";
  const isGenericLast = /^(polarization\s+castep\s+energy|castep\s+energy|polarization|energy|polar|pol|berry|scf)$/i.test(last.trim());
  if (isGenericLast && parent) {
    // Strip noisy Materials Studio suffixes like "CASTEP GeomOpt" on parent for clean short label
    const cleanParent = parent.replace(/\s+CASTEP\s+(?:GeomOpt|Energy|Properties)\b/i, "").trim() || parent;
    return `${cleanParent} / Polarization`;
  }
  if (isGenericLast && !parent) {
    return (seed && !/^polarization$/i.test(seed)) ? seed : "Polarization";
  }
  if (parts.length >= 2 && last.length < 18 && !parent.toLowerCase().includes(last.toLowerCase())) {
    return `${parent} / ${last}`;
  }
  return last;
}

function _polDisambiguateCaseName(baseName, existingCases, built) {
  const cleanBase = String(baseName || "Polarization").trim() || "Polarization";
  const hasName = (nm) => existingCases.some(c => String(c.name || "").trim().toLowerCase() === nm.toLowerCase());
  if (!hasName(cleanBase)) return cleanBase;
  // If EXTERNAL_EFIELD explicitly distinguishes this case, use the E-field label first!
  if (built && built.paramSource === "EXTERNAL_EFIELD" && Number.isFinite(built.paramVal)) {
    const eTag = `${cleanBase} (E=${_polFmtSigned(built.paramVal, 3)})`;
    if (!hasName(eTag)) return eTag;
  }
  // Otherwise append sequential #2, #3, #4... so same-name folders (e.g. "Polarization CASTEP Energy") NEVER collide!
  let n = 2;
  while (hasName(`${cleanBase} #${n}`)) n++;
  return `${cleanBase} #${n}`;
}

function _polSolvePolyFit(xs, ys, degree) {
  const n = xs.length;
  const deg = Math.max(1, Math.min(degree, n - 1));
  const m = deg + 1;
  const A = Array.from({ length: m }, () => new Float64Array(m));
  const b = new Float64Array(m);
  for (let i = 0; i < n; i++) {
    const x = xs[i], y = ys[i];
    const xp = new Float64Array(2 * deg + 1);
    xp[0] = 1;
    for (let k = 1; k <= 2 * deg; k++) xp[k] = xp[k - 1] * x;
    for (let r = 0; r < m; r++) {
      b[r] += xp[r] * y;
      for (let c = 0; c < m; c++) A[r][c] += xp[r + c];
    }
  }
  // Gaussian elimination with partial pivoting
  const aug = A.map((row, r) => [...row, b[r]]);
  for (let col = 0; col < m; col++) {
    let piv = col;
    for (let r = col + 1; r < m; r++) {
      if (Math.abs(aug[r][col]) > Math.abs(aug[piv][col])) piv = r;
    }
    if (Math.abs(aug[piv][col]) < 1e-18) return null;
    if (piv !== col) { const tmp = aug[col]; aug[col] = aug[piv]; aug[piv] = tmp; }
    const diag = aug[col][col];
    for (let c = col; c <= m; c++) aug[col][c] /= diag;
    for (let r = 0; r < m; r++) {
      if (r === col) continue;
      const f = aug[r][col];
      for (let c = col; c <= m; c++) aug[r][c] -= f * aug[col][c];
    }
  }
  const coeffs = aug.map(row => row[m]); // coeffs[0] + coeffs[1]*x + coeffs[2]*x^2 + ...
  const evalFn = (x) => {
    let s = 0, p = 1;
    for (let k = 0; k < coeffs.length; k++) { s += coeffs[k] * p; p *= x; }
    return s;
  };
  const yMean = ys.reduce((a, v) => a + v, 0) / n;
  let ssTot = 0, ssRes = 0;
  for (let i = 0; i < n; i++) {
    const yh = evalFn(xs[i]);
    ssRes += (ys[i] - yh) * (ys[i] - yh);
    ssTot += (ys[i] - yMean) * (ys[i] - yMean);
  }
  const r2 = ssTot > 1e-20 ? Math.max(0, 1 - ssRes / ssTot) : 1.0;
  return { degree: deg, coeffs, evalFn, r2 };
}

function _polAxisQuantumCm2(polar, crys, axis) {
  const axIdx = axis === "x" ? 0 : (axis === "y" ? 1 : 2);
  if (polar?.recipRows?.length) {
    // Match G_i row whose direction aligns best with requested axis
    let bestRow = null, bestScore = -1;
    for (const r of polar.recipRows) {
      const d = r.dir || [0, 0, 0];
      const norm = Math.hypot(d[0], d[1], d[2]) || 1;
      const score = Math.abs(d[axIdx]) / norm;
      if (score > bestScore && Number.isFinite(r.quantum) && r.quantum > 0) {
        bestScore = score;
        bestRow = r;
      }
    }
    if (bestRow && bestScore > 0.7) return bestRow.quantum;
  }
  // Exact formula fallback: P_Q,i = e * |a_i| / V_cell * 16.02176634 C/m²
  const lenA = axis === "x" ? crys.aLen : (axis === "y" ? crys.bLen : crys.cLen);
  return (16.02176634 * lenA) / Math.max(1e-6, crys.vol);
}

function _polMetricMeta(unit, axis) {
  const axLbl = axis === "mag" ? "|P|" : axis;
  const axSci = axis === "mag" ? "|P|" : axis;
  if (unit === "p2d")       return { short: `P_2D,${axLbl}`, sci: `P_{2D,${axSci}}`, html: `P<sub>2D,${axLbl}</sub>`, unit: "pC/m",    dec: 3 };
  if (unit === "dipole_d")  return { short: `μ_${axLbl}`,    sci: `μ_{${axSci}}`,    html: `μ<sub>${axLbl}</sub>`,    unit: "D",       dec: 4 };
  if (unit === "dipole_ea") return { short: `μ_${axLbl}`,    sci: `μ_{${axSci}}`,    html: `μ<sub>${axLbl}</sub>`,    unit: "e·Å",     dec: 5 };
  if (unit === "p3d")       return { short: `P_${axLbl}`,    sci: `P_{${axSci}}`,    html: `P<sub>${axLbl}</sub>`,    unit: "C/m²",    dec: 6 };
  return                           { short: `P_eff,${axLbl}`,sci: `P_{eff,${axSci}}`,html: `P<sub>eff,${axLbl}</sub>`,unit: "μC/cm²",  dec: 3 };
}

function _polConvertFromP3d(p3dCm2, crys, dEffA, unit) {
  if (!Number.isFinite(p3dCm2)) return NaN;
  const p2d = p3dCm2 * crys.cLen * 100.0;
  if (unit === "p2d")       return p2d;
  if (unit === "p3d")       return p3dCm2;
  if (unit === "peff")      return p2d / Math.max(0.5, dEffA);
  const muD = p3dCm2 * crys.vol * POL_CM2_TO_DEBYE_PER_A3;
  if (unit === "dipole_d")  return muD;
  return muD / PP_E_ANG_TO_DEBYE; // dipole_ea
}

function _polComputeChargeDipole(chargeArr, crys) {
  if (!chargeArr || !chargeArr.length || !crys?.atoms?.length) return null;
  let muZ = 0, sumQ = 0, matched = 0;
  for (const qItem of chargeArr) {
    const at = crys.atoms.find(a => a.el === qItem.el && a.ion === qItem.ion);
    if (!at) continue;
    muZ += qItem.charge * at.dzRelA;
    sumQ += qItem.charge;
    matched++;
  }
  if (!matched) return null;
  const muDebye = muZ * PP_E_ANG_TO_DEBYE;
  const p2DpCm = (muZ / Math.max(1e-4, crys.areaXY)) * 1602.176634;
  return { muEAng: muZ, muDebye, p2DpCm, sumQ };
}

function _polBuildCaseFromData({ id, name, folderName, folderPath, seed, filesLoaded, castepText, cellText, paramText, potRaw, bandsObj, paramOverride, isDemo }) {
  const polar = parseCastepPolarizationData(castepText || "", paramText || "", cellText || "");
  const crys = _ppExtractCrystalInfo({ seed, cell_text: cellText }, polar);

  let pot = null;
  if (potRaw) {
    const bandsRef = _ppExtractFermiRefFromBands(bandsObj || null);
    pot = _ppProcessPotentialCurve(potRaw, crys, {
      autoCenter: true, flipZ: false, shiftPct: 0, zeroRef: "raw",
      fallbackFermiEv: bandsRef ? bandsRef.refEv : polar.fermiEv
    });
  }

  // Determine sweep X parameter value (Priority: override -> CASTEP external E-field -> folder/filename)
  let paramVal = Number.isFinite(paramOverride) ? paramOverride : null;
  let paramSource = "manual";
  if (paramVal === null && Array.isArray(polar.appliedEfield)) {
    const [ex, ey, ez] = polar.appliedEfield;
    if (Math.abs(ez) >= Math.abs(ex) && Math.abs(ez) >= Math.abs(ey)) paramVal = ez;
    else if (Math.abs(ex) >= Math.abs(ey)) paramVal = ex;
    else paramVal = ey;
    paramSource = "EXTERNAL_EFIELD";
  }
  if (paramVal === null) {
    const parsedFromName = _polExtractParamFromText(folderPath || folderName || name || seed);
    if (Number.isFinite(parsedFromName)) {
      paramVal = parsedFromName;
      paramSource = "folder/name";
    } else {
      paramVal = 0;
      paramSource = "default";
    }
  }

  return {
    id: id || `pol_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    name: name || seed || "Polarization",
    folderName: folderName || "",
    folderPath: folderPath || "",
    seed: seed || polar.formula || "Polarization",
    paramVal,
    paramSource,
    enabled: true,
    filesLoaded: Array.isArray(filesLoaded) ? filesLoaded : [],
    polar,
    crys,
    potRaw: potRaw || null,
    pot,
    metrics: null,
    isDemo: Boolean(isDemo)
  };
}

// ============================================================================
// Ferroelectric Symmetry Classification (32 Point Groups + Real-Space Inversion)
// & Landau–Ginzburg–Devonshire (LGD) Switching Barrier Engine (v245)
// ============================================================================

const POL_CENTRIC_PG = new Set(["-1", "2/m", "mmm", "4/m", "4/mmm", "-3", "-3m", "6/m", "6/mmm", "m-3", "m-3m"]);
const POL_POLAR_PG = new Set(["1", "2", "m", "mm2", "4", "4mm", "3", "3m", "6", "6mm"]);
const POL_PIEZO_FORBIDDEN_PG = new Set([...POL_CENTRIC_PG, "432"]);

function _polPointGroupFromSgNum(sgNum) {
  const n = parseInt(sgNum, 10);
  if (!Number.isFinite(n) || n < 1 || n > 230) return null;
  const ranges = [
    [1, 1, "1", "Triclinic", "General (x,y,z)"],
    [2, 2, "-1", "Triclinic", "None"],
    [3, 5, "2", "Monoclinic", "Unique 2-axis"],
    [6, 9, "m", "Monoclinic", "Mirror plane"],
    [10, 15, "2/m", "Monoclinic", "None"],
    [16, 24, "222", "Orthorhombic", "None"],
    [25, 46, "mm2", "Orthorhombic", "c-axis [001]"],
    [47, 74, "mmm", "Orthorhombic", "None"],
    [75, 80, "4", "Tetragonal", "c-axis [001]"],
    [81, 82, "-4", "Tetragonal", "None"],
    [83, 88, "4/m", "Tetragonal", "None"],
    [89, 98, "422", "Tetragonal", "None"],
    [99, 110, "4mm", "Tetragonal", "c-axis [001]"],
    [111, 122, "-42m", "Tetragonal", "None"],
    [123, 142, "4/mmm", "Tetragonal", "None"],
    [143, 146, "3", "Trigonal", "c-axis [001]"],
    [147, 148, "-3", "Trigonal", "None"],
    [149, 155, "32", "Trigonal", "None"],
    [156, 161, "3m", "Trigonal", "c-axis [001]"],
    [162, 167, "-3m", "Trigonal", "None"],
    [168, 173, "6", "Hexagonal", "c-axis [001]"],
    [174, 174, "-6", "Hexagonal", "None"],
    [175, 176, "6/m", "Hexagonal", "None"],
    [177, 182, "622", "Hexagonal", "None"],
    [183, 186, "6mm", "Hexagonal", "c-axis [001]"],
    [187, 190, "-6m2", "Hexagonal", "None"],
    [191, 194, "6/mmm", "Hexagonal", "None"],
    [195, 199, "23", "Cubic", "None"],
    [200, 206, "m-3", "Cubic", "None"],
    [207, 214, "432", "Cubic", "None"],
    [215, 220, "-43m", "Cubic", "None"],
    [221, 230, "m-3m", "Cubic", "None"]
  ];
  for (const [lo, hi, pg, system, polarAxis] of ranges) {
    if (n >= lo && n <= hi) return { sgNum: n, pointGroup: pg, crystalSystem: system, polarAxis };
  }
  return null;
}

function _polAnalyzeCrystalSymmetry(polar, crys) {
  const sgStr = String(polar?.spaceGroup || polar?.activeSpaceGroup || "").trim();
  const sgNumM = sgStr.match(/\b(\d{1,3})\b/);
  const sgInfo = sgNumM ? _polPointGroupFromSgNum(parseInt(sgNumM[1], 10)) : null;

  // Direct real-space inversion test P: r -> 2*r0 - r (minimum-image periodic distance!)
  let deltaNcsRmsA = null;
  let maxInvErrA = null;
  let mirrorZBroken = null;
  const atoms = (crys?.atoms || []).filter(a => Number.isFinite(a.u) && Number.isFinite(a.v) && Number.isFinite(a.w));
  const vecs = polar?.cellVectors || [[crys?.aLen || 3.2, 0, 0], [0, crys?.bLen || 3.2, 0], [0, 0, crys?.cLen || 18.0]];

  if (atoms.length >= 2) {
    const fracToCartDist = (du, dv, dw) => {
      const a1 = vecs[0], a2 = vecs[1], a3 = vecs[2];
      const dx = du * a1[0] + dv * a2[0] + dw * a3[0];
      const dy = du * a1[1] + dv * a2[1] + dw * a3[1];
      const dz = du * a1[2] + dv * a2[2] + dw * a3[2];
      return Math.hypot(dx, dy, dz);
    };
    const wrapHalf = (x) => {
      let r = ((x % 1) + 1.5) % 1 - 0.5;
      return r;
    };

    // Group by element
    const byEl = {};
    atoms.forEach(a => { (byEl[a.el] = byEl[a.el] || []).push(a); });
    const elGroups = Object.values(byEl).sort((a, b) => a.length - b.length);
    const smallestGroup = elGroups[0] || [];

    // Candidate inversion centers: midpoints of pairs within smallest species + self-sites + high-sym origins
    const cands = [];
    const seenKey = new Set();
    const addCand = (u0, v0, w0) => {
      const uu = ((u0 % 1) + 1) % 1;
      const vv = ((v0 % 1) + 1) % 1;
      const ww = ((w0 % 1) + 1) % 1;
      const k = `${Math.round(uu * 200)}_${Math.round(vv * 200)}_${Math.round(ww * 200)}`;
      if (!seenKey.has(k)) { seenKey.add(k); cands.push([uu, vv, ww]); }
    };
    for (let i = 0; i < smallestGroup.length; i++) {
      for (let j = i; j < smallestGroup.length; j++) {
        const a = smallestGroup[i], b = smallestGroup[j];
        for (const su of [0, 0.5]) for (const sv of [0, 0.5]) for (const sw of [0, 0.5]) {
          addCand(0.5 * (a.u + b.u) + su, 0.5 * (a.v + b.v) + sv, 0.5 * (a.w + b.w) + sw);
        }
      }
    }
    addCand(0, 0, 0);
    addCand(0.5, 0.5, 0.5);
    addCand(0, 0, 0.5);
    addCand(0.5, 0.5, 0);

    let bestRms = Infinity, bestMax = Infinity;
    for (const [u0, v0, w0] of cands) {
      let sumSq = 0, mxD = 0;
      for (const a of atoms) {
        const iu = 2 * u0 - a.u;
        const iv = 2 * v0 - a.v;
        const iw = 2 * w0 - a.w;
        const peers = byEl[a.el];
        let minD = Infinity;
        for (const p of peers) {
          const d = fracToCartDist(wrapHalf(iu - p.u), wrapHalf(iv - p.v), wrapHalf(iw - p.w));
          if (d < minD) minD = d;
        }
        sumSq += minD * minD;
        if (minD > mxD) mxD = minD;
        if (mxD > bestMax + 0.05 && sumSq / atoms.length > bestRms * bestRms * 1.2) break;
      }
      const rms = Math.sqrt(sumSq / atoms.length);
      if (rms < bestRms) { bestRms = rms; bestMax = mxD; }
    }
    if (Number.isFinite(bestRms)) {
      deltaNcsRmsA = bestRms;
      maxInvErrA = bestMax;
    }

    // Check out-of-plane mirror symmetry sigma_h (z -> 2*z_mid - z)
    const zMid = atoms.reduce((s, a) => s + a.zSlabA, 0) / atoms.length;
    let maxMirrorZ = 0;
    for (const a of atoms) {
      const zMir = 2 * zMid - a.zSlabA;
      const peers = byEl[a.el];
      let minZ = Infinity;
      for (const p of peers) {
        const dz = Math.abs(p.zSlabA - zMir);
        if (dz < minZ) minZ = dz;
      }
      if (minZ > maxMirrorZ) maxMirrorZ = minZ;
    }
    mirrorZBroken = maxMirrorZ > 0.03;
  }

  let isCentrosymmetric = false;
  let isPolar = false;
  let isPiezoAllowed = false;
  let pointGroup = sgInfo?.pointGroup || "—";
  let crystalSystem = sgInfo?.crystalSystem || "—";
  let polarAxis = sgInfo?.polarAxis || "—";

  if (sgInfo) {
    isCentrosymmetric = POL_CENTRIC_PG.has(pointGroup);
    isPolar = POL_POLAR_PG.has(pointGroup);
    isPiezoAllowed = !POL_PIEZO_FORBIDDEN_PG.has(pointGroup);
  } else if (deltaNcsRmsA !== null) {
    isCentrosymmetric = deltaNcsRmsA < 0.02;
    isPolar = !isCentrosymmetric && (mirrorZBroken !== false);
    isPiezoAllowed = !isCentrosymmetric;
    pointGroup = isCentrosymmetric ? "Centric (geom)" : "NCS (geom)";
  }

  // Real-space geometric override: if SG says P1 (e.g. CASTEP with symmetry off / E-field) but geometry is strictly centrosymmetric!
  const geomCentric = (deltaNcsRmsA !== null && deltaNcsRmsA < 0.015);
  if (sgInfo && sgInfo.sgNum === 1 && geomCentric) {
    isCentrosymmetric = true;
    isPolar = false;
    isPiezoAllowed = false;
    pointGroup = "-1 (geom P1)";
    polarAxis = "None (P-sym)";
  }

  const centroLabel = isCentrosymmetric ? "Centrosymmetric" : "Non-Centrosymmetric (NCS)";
  const polarLabel = isPolar ? "Polar (FE-Allowed)" : (isPiezoAllowed ? "Non-Polar (Piezo)" : "Non-Polar (Paraelectric)");
  const shortTag = isPolar ? "NCS • Polar (FE)" : (isCentrosymmetric ? "Centric • Paraelectric" : "NCS • Non-Polar");

  return {
    sgStr: sgStr || "Unknown",
    sgNum: sgInfo?.sgNum || null,
    pointGroup,
    crystalSystem,
    polarAxis,
    isCentrosymmetric,
    isPolar,
    isPiezoAllowed,
    geomCentric,
    deltaNcsRmsA,
    maxInvErrA,
    mirrorZBroken,
    centroLabel,
    polarLabel,
    shortTag
  };
}
window._polAnalyzeCrystalSymmetry = _polAnalyzeCrystalSymmetry;

function _polComputeFerroelectricSwitching(enabledCases, S) {
  if (!enabledCases || enabledCases.length < 2) return null;
  const distinctRawX = new Set(enabledCases.map(c => Number((c.paramVal || 0).toFixed(6)))).size;
  const useIndexCoord = distinctRawX < 2;
  const sorted = useIndexCoord
    ? [...enabledCases]
    : [...enabledCases].sort((a, b) => a.paramVal - b.paramVal);

  const coordOf = (c, idx) => useIndexCoord ? idx : c.paramVal;
  const withE = sorted.filter(c => c.metrics.eCorEv !== null);
  const pValsAll = sorted.map(c => c.metrics.unwrappedP3d).filter(Number.isFinite);
  const pSignFlips = pValsAll.length >= 2 && (Math.min(...pValsAll) < -1e-6 && Math.max(...pValsAll) > 1e-6);

  // Detect whether EXTERNAL_EFIELD actually varies across cases (true E-field sweep vs zero-field structural pathway)
  const extFields = sorted.map(c => {
    const ef = c.polar?.appliedEfield;
    return Array.isArray(ef) ? Math.hypot(ef[0] || 0, ef[1] || 0, ef[2] || 0) : 0;
  });
  const extFieldSpan = extFields.length ? (Math.max(...extFields) - Math.min(...extFields)) : 0;
  const hasVaryingExtEfield = extFieldSpan > 1e-4;

  // Measure atomic structural displacement across cases (distinguishes real structural switching vs fixed-ion E-field)
  const wrapH = (x) => ((x % 1) + 1.5) % 1 - 0.5;
  const vecs0 = sorted[0].polar?.cellVectors || [[sorted[0].crys.aLen, 0, 0], [0, sorted[0].crys.bLen, 0], [0, 0, sorted[0].crys.cLen]];
  const cartDelta = (a, b, vecs = vecs0) => {
    const du = wrapH(b.u - a.u), dv = wrapH(b.v - a.v), dw = wrapH(b.w - a.w);
    const dx = du * vecs[0][0] + dv * vecs[1][0] + dw * vecs[2][0];
    const dy = du * vecs[0][1] + dv * vecs[1][1] + dw * vecs[2][1];
    const dz = du * vecs[0][2] + dv * vecs[1][2] + dw * vecs[2][2];
    return Math.hypot(dx, dy, dz);
  };

  let totalPathDistA = 0, maxSingleIonShiftA = 0, mobileIonLabel = "—";
  const pathCumS = new Array(sorted.length).fill(0);
  for (let i = 1; i < sorted.length; i++) {
    const prev = sorted[i - 1], ci = sorted[i];
    let stepSq = 0;
    const nA = Math.min(prev.crys.atoms.length, ci.crys.atoms.length);
    for (let k = 0; k < nA; k++) {
      const d = cartDelta(prev.crys.atoms[k], ci.crys.atoms[k]);
      stepSq += d * d;
    }
    totalPathDistA += Math.sqrt(stepSq);
    pathCumS[i] = totalPathDistA;
  }
  const cFirst = sorted[0], cLast = sorted[sorted.length - 1];
  if (cFirst.crys.atoms.length && cFirst.crys.atoms.length === cLast.crys.atoms.length) {
    for (let k = 0; k < cFirst.crys.atoms.length; k++) {
      const d = cartDelta(cFirst.crys.atoms[k], cLast.crys.atoms[k]);
      if (d > maxSingleIonShiftA) {
        maxSingleIonShiftA = d;
        mobileIonLabel = `${cFirst.crys.atoms[k].el}${cFirst.crys.atoms[k].ion}`;
      }
    }
  }

  // Zero-crossing / compensation X where P(X) = 0 (linear interpolation between sign-changing neighbors)
  let zeroCrossX = null;
  for (let i = 0; i < sorted.length - 1; i++) {
    const p1 = sorted[i].metrics.primaryVal, p2 = sorted[i + 1].metrics.primaryVal;
    if (Number.isFinite(p1) && Number.isFinite(p2) && ((p1 <= 0 && p2 >= 0) || (p1 >= 0 && p2 <= 0)) && Math.abs(p2 - p1) > 1e-12) {
      const t = -p1 / (p2 - p1);
      zeroCrossX = coordOf(sorted[i], i) + t * (coordOf(sorted[i + 1], i + 1) - coordOf(sorted[i], i));
      break;
    }
  }

  // Evaluate relative energy profile & test for genuine Double-Well Switching Barrier
  let isDoubleWell = false;
  let tsIdx = -1, leftIdx = 0, rightIdx = Math.max(0, withE.length - 1);
  let relE_meV = [];
  if (withE.length >= 3) {
    const energies = withE.map(c => c.metrics.eCorEv);
    const eMin = Math.min(...energies);
    relE_meV = energies.map(e => (e - eMin) * 1000.0);
    let tsVal = -Infinity;
    for (let i = 1; i < relE_meV.length - 1; i++) {
      if (relE_meV[i] > tsVal) { tsVal = relE_meV[i]; tsIdx = i; }
    }
    const leftEndMin = Math.min(...relE_meV.slice(0, Math.max(1, tsIdx)));
    const rightEndMin = Math.min(...relE_meV.slice(tsIdx + 1));
    // Lower threshold to 0.05 meV so 2D sliding ferroelectrics (E_b ~ 0.5-3 meV) are also detected,
    // while excluding pure Stark parabolic energy drop under external E_field without structural switching!
    const hasInteriorPeak = tsIdx > 0 && tsIdx < relE_meV.length - 1 && (tsVal - leftEndMin > 0.05) && (tsVal - rightEndMin > 0.05);
    const isStructuralPath = !hasVaryingExtEfield || totalPathDistA > 0.15;
    isDoubleWell = hasInteriorPeak && isStructuralPath;
  }

  // Scenario B: Multi-case Energy–Polarization Landscape & Field-Induced Reversal (e.g. Electric-Field Sweep!)
  if (!isDoubleWell) {
    const eAnchorCase = sorted.reduce((b, c) => (Math.abs(c.paramVal) < Math.abs(b.paramVal) ? c : b), sorted[0]);
    const eBase = eAnchorCase.metrics.eCorEv !== null ? eAnchorCase.metrics.eCorEv : (withE.length ? Math.min(...withE.map(c => c.metrics.eCorEv)) : null);
    const eSpanMev = withE.length >= 2
      ? (Math.max(...withE.map(c => c.metrics.eCorEv)) - Math.min(...withE.map(c => c.metrics.eCorEv))) * 1000.0
      : 0;
    const landscapePoints = sorted.map((ci, idx) => ({
      caseObj: ci,
      idxInSorted: idx,
      x: coordOf(ci, idx),
      sPathA: pathCumS[idx],
      relE_meV: (ci.metrics.eCorEv !== null && eBase !== null) ? (ci.metrics.eCorEv - eBase) * 1000.0 : NaN,
      pPrimary: ci.metrics.primaryVal,
      p3d: ci.metrics.unwrappedP3d,
      dElPrimary: Number.isFinite(eAnchorCase.metrics.elVal) ? (ci.metrics.elVal - eAnchorCase.metrics.elVal) : NaN,
      dIonPrimary: Number.isFinite(eAnchorCase.metrics.ionVal) ? (ci.metrics.ionVal - eAnchorCase.metrics.ionVal) : NaN
    }));
    const validEP = landscapePoints.filter(pt => Number.isFinite(pt.pPrimary) && Number.isFinite(pt.relE_meV));
    const distinctP = new Set(validEP.map(pt => Number(pt.pPrimary.toFixed(5)))).size;
    let landFit = null;
    if (validEP.length >= 3 && distinctP >= 3) {
      const deg = validEP.length >= 5 ? 2 : 1;
      landFit = _polSolvePolyFit(validEP.map(pt => pt.pPrimary), validEP.map(pt => pt.relE_meV), deg);
    } else if (validEP.length >= 2 && distinctP >= 2) {
      landFit = _polSolvePolyFit(validEP.map(pt => pt.pPrimary), validEP.map(pt => pt.relE_meV), 1);
    }
    const isConcaveDown = Boolean(landFit && landFit.degree >= 2 && landFit.coeffs[2] < -1e-6);
    const regimeLabel = hasVaryingExtEfield
      ? (isConcaveDown ? "E-Field Stark Landscape (ΔE = −μ₀E − ½αE²)" : "E-Field Energy–Polarization Sweep")
      : (pSignFlips ? "Polarization Reversal Pathway (No Interior Barrier)" : "Single-Well / Monotonic E(P) Landscape");

    return {
      detected: false,
      mode: "field_landscape",
      useIndexCoord,
      hasVaryingExtEfield,
      nImages: sorted.length,
      pSignFlips,
      zeroCrossX,
      eSpanMev,
      eAnchorCase,
      totalPathDistA,
      maxSingleIonShiftA,
      mobileIonLabel,
      regimeLabel,
      landFit,
      landscapePoints
    };
  }

  // Scenario A: Genuine Double-Well Ferroelectric Switching Pathway!
  leftIdx = 0;
  for (let i = 0; i < tsIdx; i++) if (relE_meV[i] < relE_meV[leftIdx]) leftIdx = i;
  rightIdx = tsIdx + 1;
  for (let i = tsIdx + 1; i < relE_meV.length; i++) if (relE_meV[i] < relE_meV[rightIdx]) rightIdx = i;

  const cLeft = withE[leftIdx];
  const cTS   = withE[tsIdx];
  const cRight = withE[rightIdx];

  const nAtoms = Math.max(1, cTS.crys.atoms.length || 1);
  const ebFwdMev = relE_meV[tsIdx] - relE_meV[leftIdx];   // meV/f.u. (left -> right)
  const ebRevMev = relE_meV[tsIdx] - relE_meV[rightIdx];  // meV/f.u. (right -> left)
  const ebAvgMev = 0.5 * (ebFwdMev + ebRevMev);
  const ebPerAtomMev = ebAvgMev / nAtoms;
  const asymMev = relE_meV[rightIdx] - relE_meV[leftIdx];

  const pL_3d = cLeft.metrics.unwrappedP3d;
  const pR_3d = cRight.metrics.unwrappedP3d;
  const pTS_3d = cTS.metrics.unwrappedP3d;
  const deltaPs_3d = (Number.isFinite(pL_3d) && Number.isFinite(pR_3d)) ? 0.5 * Math.abs(pR_3d - pL_3d) : NaN;
  const deltaPs_primary = (Number.isFinite(cLeft.metrics.primaryVal) && Number.isFinite(cRight.metrics.primaryVal))
    ? 0.5 * Math.abs(cRight.metrics.primaryVal - cLeft.metrics.primaryVal) : NaN;
  const deltaPs_p2d = _polConvertFromP3d(deltaPs_3d, cRight.crys, S.dEffA, "p2d");
  const deltaPs_peff = _polConvertFromP3d(deltaPs_3d, cRight.crys, S.dEffA, "peff");
  const deltaPs_muD = _polConvertFromP3d(deltaPs_3d, cRight.crys, S.dEffA, "dipole_d");

  const pathPoints = [];
  let cumDistA = 0;
  let dwMaxShiftA = 0;
  let dwMobileIon = "—";
  const vecsTS = cTS.polar?.cellVectors || vecs0;

  for (let i = 0; i < withE.length; i++) {
    const ci = withE[i];
    if (i > 0) {
      const prev = withE[i - 1];
      let stepSq = 0;
      const nA = Math.min(prev.crys.atoms.length, ci.crys.atoms.length);
      for (let k = 0; k < nA; k++) {
        const d = cartDelta(prev.crys.atoms[k], ci.crys.atoms[k], vecsTS);
        stepSq += d * d;
      }
      cumDistA += Math.sqrt(stepSq);
    }
    pathPoints.push({
      caseObj: ci,
      idxInSorted: i,
      x: useIndexCoord ? i : ci.paramVal,
      sPathA: cumDistA,
      relE_meV: relE_meV[i],
      pPrimary: ci.metrics.primaryVal,
      p3d: ci.metrics.unwrappedP3d,
      dElPrimary: Number.isFinite(cTS.metrics.elVal) ? (ci.metrics.elVal - cTS.metrics.elVal) : NaN,
      dIonPrimary: Number.isFinite(cTS.metrics.ionVal) ? (ci.metrics.ionVal - cTS.metrics.ionVal) : NaN
    });
  }

  if (cLeft.crys.atoms.length && cLeft.crys.atoms.length === cRight.crys.atoms.length) {
    for (let k = 0; k < cLeft.crys.atoms.length; k++) {
      const aL = cLeft.crys.atoms[k], aR = cRight.crys.atoms[k];
      const d = cartDelta(aL, aR, vecsTS);
      if (d > dwMaxShiftA) {
        dwMaxShiftA = d;
        dwMobileIon = `${aL.el}${aL.ion}`;
      }
    }
  }
  maxSingleIonShiftA = dwMaxShiftA;
  mobileIonLabel = dwMobileIon;

  // Landau–Ginzburg–Devonshire (LGD) Double-Well Fit:
  //   F(P) = F0 + (alpha/2)*P^2 + (beta/4)*P^4 + (gamma/6)*P^6 - h*P
  // Fit in normalized variable u = P / P_scale where P is effective slab polarization P_eff (C/m^2 = 0.01 * uC/cm^2)
  // and F is energy per effective volume (J/m^3) OR meV/f.u.
  let lgd = null;
  const lgdPts = pathPoints.filter(pt => Number.isFinite(pt.pPrimary) && Number.isFinite(pt.relE_meV));
  if (lgdPts.length >= 5 && Number.isFinite(deltaPs_primary) && deltaPs_primary > 1e-6) {
    const pScale = Math.max(1e-6, ...lgdPts.map(pt => Math.abs(pt.pPrimary)));
    // Solve linear least squares for basis [1, u, u^2, u^4, u^6] (or [1, u, u^2, u^4] if < 7 pts)
    const use6th = lgdPts.length >= 7;
    const basis = use6th
      ? [u => 1, u => u, u => 0.5 * u * u, u => 0.25 * Math.pow(u, 4), u => (1 / 6) * Math.pow(u, 6)]
      : [u => 1, u => u, u => 0.5 * u * u, u => 0.25 * Math.pow(u, 4)];
    const m = basis.length;
    const A = Array.from({ length: m }, () => new Array(m).fill(0));
    const b = new Array(m).fill(0);
    for (const pt of lgdPts) {
      const u = pt.pPrimary / pScale;
      const y = pt.relE_meV;
      const phi = basis.map(fn => fn(u));
      for (let r = 0; r < m; r++) {
        b[r] += phi[r] * y;
        for (let c = 0; c < m; c++) A[r][c] += phi[r] * phi[c];
      }
    }
    // Tiny Tikhonov regularization on highest term for numerical stability
    A[m - 1][m - 1] += 1e-9;
    const aug = A.map((row, r) => [...row, b[r]]);
    let ok = true;
    for (let col = 0; col < m; col++) {
      let piv = col;
      for (let r = col + 1; r < m; r++) if (Math.abs(aug[r][col]) > Math.abs(aug[piv][col])) piv = r;
      if (Math.abs(aug[piv][col]) < 1e-14) { ok = false; break; }
      [aug[col], aug[piv]] = [aug[piv], aug[col]];
      const div = aug[col][col];
      for (let j = col; j <= m; j++) aug[col][j] /= div;
      for (let r = 0; r < m; r++) {
        if (r === col) continue;
        const fac = aug[r][col];
        for (let j = col; j <= m; j++) aug[r][j] -= fac * aug[col][j];
      }
    }
    if (ok) {
      const coef = aug.map(r => r[m]);
      const evalMev = (pVal) => {
        const u = pVal / pScale;
        let v = coef[0] + coef[1] * u + 0.5 * coef[2] * u * u + 0.25 * coef[3] * Math.pow(u, 4);
        if (use6th) v += (1 / 6) * coef[4] * Math.pow(u, 6);
        return v;
      };
      const evalDerivMevPerP = (pVal) => {
        const u = pVal / pScale;
        let dvdu = coef[1] + coef[2] * u + coef[3] * Math.pow(u, 3);
        if (use6th) dvdu += coef[4] * Math.pow(u, 5);
        return dvdu / pScale;
      };
      const yMean = lgdPts.reduce((s, pt) => s + pt.relE_meV, 0) / lgdPts.length;
      let ssRes = 0, ssTot = 0;
      for (const pt of lgdPts) {
        const yh = evalMev(pt.pPrimary);
        ssRes += (pt.relE_meV - yh) ** 2;
        ssTot += (pt.relE_meV - yMean) ** 2;
      }
      const r2 = ssTot > 1e-12 ? Math.max(0, 1 - ssRes / ssTot) : 1.0;

      // Exact thermodynamic coercive field E_c = max_{|P| < Ps} |dF/dP| in physical units!
      // F[eV] = F[meV] * 1e-3; dF/d(mu_eA) = E [V/Å]!
      // Since P_primary / mu_eA is constant (for fixed lattice/dEff), convert slope directly via mu_eA scale:
      const muScaleEa = _polConvertFromP3d(
        Math.max(1e-9, Math.abs(pR_3d), Math.abs(pL_3d)),
        cRight.crys, S.dEffA, "dipole_ea"
      );
      const pRefPrimary = Math.max(1e-9, Math.abs(cRight.metrics.primaryVal), Math.abs(cLeft.metrics.primaryVal));
      const pPrimaryPerMuEa = pRefPrimary / Math.max(1e-9, muScaleEa);

      let maxSlopeMevPerP = 0;
      const pBound = Math.max(Math.abs(cLeft.metrics.primaryVal), Math.abs(cRight.metrics.primaryVal)) * 0.92;
      for (let i = 0; i <= 200; i++) {
        const pv = -pBound + (2 * pBound * i) / 200;
        const sl = Math.abs(evalDerivMevPerP(pv));
        if (sl > maxSlopeMevPerP) maxSlopeMevPerP = sl;
      }
      // dF[eV] / d(mu[e·Å]) = (maxSlope [meV / P_unit]) * 1e-3 * (P_unit / (e·Å)) [V/Å]
      const ecVA = maxSlopeMevPerP * 1e-3 * pPrimaryPerMuEa;
      const ecMVcm = ecVA * 100.0; // 1 V/Å = 100 MV/cm
      const kbT300Mev = 25.852;
      const stabilityRatio = ebAvgMev / kbT300Mev;

      lgd = {
        use6th,
        pScale,
        F0: coef[0],
        hTilt: -coef[1] / pScale,
        alpha: coef[2] / (pScale * pScale),
        beta: coef[3] / Math.pow(pScale, 4),
        gamma: use6th ? (coef[4] / Math.pow(pScale, 6)) : 0,
        r2,
        ecVA,
        ecMVcm,
        stabilityRatio,
        evalMev
      };
    }
  }

  return {
    detected: true,
    mode: "double_well",
    useIndexCoord,
    hasVaryingExtEfield,
    nImages: withE.length,
    leftIdx, tsIdx, rightIdx,
    cLeft, cTS, cRight,
    ebFwdMev, ebRevMev, ebAvgMev, ebPerAtomMev, asymMev,
    pL_3d, pR_3d, pTS_3d,
    deltaPs_3d, deltaPs_primary, deltaPs_p2d, deltaPs_peff, deltaPs_muD,
    totalPathDistA: cumDistA,
    maxSingleIonShiftA,
    mobileIonLabel,
    pathPoints,
    lgd
  };
}

function _polRecomputeAll() {
  const S = window.POL_SWEEP_STATE;
  const dEffA = Math.max(0.5, parseFloat(S.dEffA) || 6.5);
  const axis = S.axis || "z";
  const unit = S.unit || "p2d";

  // Step 1: Per-case raw metrics
  for (const c of S.cases) {
    const p = c.polar;
    const crys = c.crys;
    const cart = p.cartCm2 || (p.cartBohr ? {
      ionic: p.cartBohr.ionic.map(v => v * PP_E_BOHR2_TO_CM2),
      elec:  p.cartBohr.elec.map(v => v * PP_E_BOHR2_TO_CM2),
      total: p.cartBohr.total.map(v => v * PP_E_BOHR2_TO_CM2)
    } : null);

    const hasBerry = Boolean(cart && Array.isArray(cart.total));
    const px = hasBerry ? cart.total[0] : NaN;
    const py = hasBerry ? cart.total[1] : NaN;
    const pz = hasBerry ? cart.total[2] : NaN;
    const pMag = hasBerry ? Math.hypot(px, py, pz) : NaN;

    const axIdx = axis === "x" ? 0 : (axis === "y" ? 1 : 2);
    let rawP3d = hasBerry ? (axis === "mag" ? pMag : cart.total[axIdx]) : NaN;
    let rawEl3d = hasBerry ? (axis === "mag" ? Math.hypot(...cart.elec) : cart.elec[axIdx]) : NaN;
    let rawIon3d = hasBerry ? (axis === "mag" ? Math.hypot(...cart.ionic) : cart.ionic[axIdx]) : NaN;

    // Fallback to ESP Helmholtz if no Berry block exists
    const espP3dZ = c.pot?.helmholtz ? c.pot.helmholtz.p3DCellCm2 : NaN;
    const p3dZ = Number.isFinite(pz) ? pz : espP3dZ;
    if (!Number.isFinite(rawP3d) && axis === "z" && Number.isFinite(espP3dZ)) {
      rawP3d = espP3dZ;
    }

    const qAxis = _polAxisQuantumCm2(p, crys, axis === "mag" ? "z" : axis);
    const qZ = _polAxisQuantumCm2(p, crys, "z");

    const hirshDip = _polComputeChargeDipole(p.hirshfeldCharges, crys);
    const mullDip = _polComputeChargeDipole(p.mullikenCharges, crys);

    // Atomic combined rows sorted by zSlabA
    const atomRows = crys.atoms.map(at => {
      const label = `${at.el}${at.ion}`;
      const hQ = p.hirshfeldCharges.find(q => q.el === at.el && q.ion === at.ion)?.charge ?? null;
      const mQ = p.mullikenCharges.find(q => q.el === at.el && q.ion === at.ion)?.charge ?? null;
      const frc = p.forces.find(f => f.el === at.el && f.ion === at.ion) || null;
      const bonds = (p.bonds || []).filter(b => b.a === label || b.b === label);
      return {
        label, el: at.el, ion: at.ion,
        u: at.u, v: at.v, w: at.w,
        zSlabA: at.zSlabA, dzRelA: at.dzRelA,
        hirshfeldQ: hQ, mullikenQ: mQ,
        fx: frc ? frc.fx : null, fy: frc ? frc.fy : null, fz: frc ? frc.fz : null,
        bonds
      };
    }).sort((a, b) => a.zSlabA - b.zSlabA);

    const maxFz = atomRows.reduce((mx, a) => (a.fz !== null ? Math.max(mx, Math.abs(a.fz)) : mx), 0);
    const symmetry = _polAnalyzeCrystalSymmetry(p, crys);

    c.metrics = {
      hasBerry,
      cart,
      symmetry,
      qAxis, qZ,
      rawP3d, rawEl3d, rawIon3d,
      unwrappedP3d: rawP3d,
      branchShiftN: 0,
      p3dZ,
      unwrappedP3dZ: p3dZ,
      branchShiftNZ: 0,
      primaryVal: NaN,
      elVal: NaN,
      ionVal: NaN,
      p2dAxis: NaN,
      muDAxis: NaN,
      muEaAxis: NaN,
      pEffAxis: NaN,
      p2dZ: NaN,
      muDZ: NaN,
      muEaZ: NaN,
      pEffZ: NaN,
      pInPlane3d: NaN,
      pOutPlane3d: NaN,
      pMag3d: NaN,
      pInPlane2d: NaN,
      pOutPlane2d: NaN,
      pMag2d: NaN,
      pInPlaneEff: NaN,
      pOutPlaneEff: NaN,
      pMagEff: NaN,
      muInPlaneD: NaN,
      muOutPlaneD: NaN,
      muMagD: NaN,
      dirVec: [0, 0, 0],
      tiltDeg: NaN,
      azimDeg: NaN,
      polOrientLabel: "—",
      inPlaneSharePct: NaN,
      outPlaneSharePct: NaN,
      dElRefVal: NaN,
      dIonRefVal: NaN,
      elSharePct: NaN,
      ionSharePct: NaN,
      decompRefLabel: "raw",
      dPhiBerryEv: NaN,
      dPhiEspEv: c.pot ? c.pot.deltaPhiEv : null,
      wfLeftEv: c.pot?.wfLeftEv ?? null,
      wfRightEv: c.pot?.wfRightEv ?? null,
      dipCorrMev: Number.isFinite(p.dipoleCorrEnergyEv) ? p.dipoleCorrEnergyEv * 1000.0 : null,
      eFinalEv: Number.isFinite(p.finalEnergyEv) ? p.finalEnergyEv : null,
      eCorEv: Number.isFinite(p.dispEnergyEv) ? p.dispEnergyEv : (Number.isFinite(p.finalEnergyEv) ? p.finalEnergyEv : null),
      fermiEv: Number.isFinite(p.fermiEv) ? p.fermiEv : null,
      hirshDip,
      mullDip,
      atomRows,
      maxFz
    };
  }

  // Step 2: Berry-phase branch unwrapping (±n·P_Q) along sorted enabled cases
  const unwrapSeries = (items, getRaw, getQ, setUnwrapped) => {
    const valid = items.filter(c => Number.isFinite(getRaw(c)) && Number.isFinite(getQ(c)) && getQ(c) > 0);
    if (!valid.length) return 0;
    const sorted = [...valid].sort((a, b) => a.paramVal - b.paramVal);
    // Anchor on the case closest to X = 0 so the zero-field state remains on branch n = 0
    let anchorIdx = 0, bestAbs = Infinity;
    sorted.forEach((c, idx) => {
      const ab = Math.abs(c.paramVal);
      if (ab < bestAbs) { bestAbs = ab; anchorIdx = idx; }
    });
    let totalShifted = 0;
    setUnwrapped(sorted[anchorIdx], getRaw(sorted[anchorIdx]), 0);
    const stepFrom = (fromIdx, dir) => {
      let prevVal = getRaw(sorted[fromIdx]);
      for (let i = fromIdx + dir; i >= 0 && i < sorted.length; i += dir) {
        const cur = sorted[i];
        const raw = getRaw(cur);
        const q = getQ(cur);
        const diff = raw - prevVal;
        const nJump = (S.unwrapQ && Math.abs(diff) > 0.5 * q) ? -Math.round(diff / q) : 0;
        const unw = raw + nJump * q;
        if (nJump !== 0) totalShifted++;
        setUnwrapped(cur, unw, nJump);
        prevVal = unw;
      }
    };
    stepFrom(anchorIdx, +1);
    stepFrom(anchorIdx, -1);
    return totalShifted;
  };

  const enabledCases = S.cases.filter(c => c.enabled);
  let branchShiftsCount = 0;
  if (axis !== "mag") {
    branchShiftsCount = unwrapSeries(
      enabledCases,
      c => c.metrics.rawP3d,
      c => c.metrics.qAxis,
      (c, unw, n) => { c.metrics.unwrappedP3d = unw; c.metrics.branchShiftN = n; }
    );
  }
  unwrapSeries(
    enabledCases,
    c => c.metrics.p3dZ,
    c => c.metrics.qZ,
    (c, unw, n) => { c.metrics.unwrappedP3dZ = unw; c.metrics.branchShiftNZ = n; }
  );

  // Step 3: Populate derived physical quantities after unwrapping
  for (const c of S.cases) {
    const m = c.metrics;
    const crys = c.crys;
    const p3d = m.unwrappedP3d;
    const p3dZ = m.unwrappedP3dZ;
    m.p2dAxis  = _polConvertFromP3d(p3d, crys, dEffA, "p2d");
    m.muDAxis  = _polConvertFromP3d(p3d, crys, dEffA, "dipole_d");
    m.muEaAxis = _polConvertFromP3d(p3d, crys, dEffA, "dipole_ea");
    m.pEffAxis = _polConvertFromP3d(p3d, crys, dEffA, "peff");
    m.primaryVal = _polConvertFromP3d(p3d, crys, dEffA, unit);
    m.elVal    = _polConvertFromP3d(m.rawEl3d, crys, dEffA, unit);
    m.ionVal   = _polConvertFromP3d(m.rawIon3d, crys, dEffA, unit);

    m.p2dZ  = _polConvertFromP3d(p3dZ, crys, dEffA, "p2d");
    m.muDZ  = _polConvertFromP3d(p3dZ, crys, dEffA, "dipole_d");
    m.muEaZ = _polConvertFromP3d(p3dZ, crys, dEffA, "dipole_ea");
    m.pEffZ = _polConvertFromP3d(p3dZ, crys, dEffA, "peff");
    m.dPhiBerryEv = Number.isFinite(m.p2dZ) ? (m.p2dZ / PP_EPS0_PC_PER_M_V) : NaN;

    // Spontaneous Polarization Vector Decomposition: In-Plane (P_∥) vs Out-of-Plane (P_⊥), Direction & Angles
    // Apply Neumann's Principle Berry-phase lattice-quantum reduction when c-axis polar symmetry (e.g., 3m/4mm/6mm/mm2)
    // forbids spontaneous in-plane P and raw CASTEP P_xy carries a fractional ±(n/3)·P_Q lattice quantum offset!
    const pxRaw = m.cart ? m.cart.total[0] : 0;
    const pyRaw = m.cart ? m.cart.total[1] : 0;
    const pzV = Number.isFinite(p3dZ) ? p3dZ : (m.cart ? m.cart.total[2] : NaN);
    if (Number.isFinite(pzV)) {
      const pParRaw = m.cart ? Math.hypot(pxRaw, pyRaw) : 0;
      const qX = _polAxisQuantumCm2(c.polar, crys, "x");
      const ef = c.polar?.appliedEfield;
      const hasInPlaneE = Array.isArray(ef) && (Math.abs(ef[0] || 0) > 1e-4 || Math.abs(ef[1] || 0) > 1e-4);
      const isSymCOnly = (m.symmetry?.polarAxis === "c-axis [001]") && !hasInPlaneE;
      // In hexagonal/trigonal c-axis polar cells (like MoSSe P3m1), a raw P_xy > 0.25*P_Q,x is a lattice quantum (±1/3 P_Q)!
      const isBerryQuantumXY = isSymCOnly && pParRaw > Math.max(0.05, 0.22 * qX);
      const pxV = isBerryQuantumXY ? 0 : pxRaw;
      const pyV = isBerryQuantumXY ? 0 : pyRaw;
      const pPar = isBerryQuantumXY ? 0 : pParRaw;
      const pPerp = pzV;
      const pMag = Math.hypot(pPar, pPerp);
      m.rawPInPlane2d = _polConvertFromP3d(pParRaw, crys, dEffA, "p2d");
      m.inPlaneQuantumReduced = isBerryQuantumXY;
      m.pInPlane3d = pPar;
      m.pOutPlane3d = pPerp;
      m.pMag3d = pMag;
      m.pInPlane2d = _polConvertFromP3d(pPar, crys, dEffA, "p2d");
      m.pOutPlane2d = _polConvertFromP3d(pPerp, crys, dEffA, "p2d");
      m.pMag2d = _polConvertFromP3d(pMag, crys, dEffA, "p2d");
      m.pInPlaneEff = _polConvertFromP3d(pPar, crys, dEffA, "peff");
      m.pOutPlaneEff = _polConvertFromP3d(pPerp, crys, dEffA, "peff");
      m.pMagEff = _polConvertFromP3d(pMag, crys, dEffA, "peff");
      m.muInPlaneD = _polConvertFromP3d(pPar, crys, dEffA, "dipole_d");
      m.muOutPlaneD = _polConvertFromP3d(pPerp, crys, dEffA, "dipole_d");
      m.muMagD = _polConvertFromP3d(pMag, crys, dEffA, "dipole_d");
      if (pMag > 1e-8) {
        m.dirVec = [pxV / pMag, pyV / pMag, pPerp / pMag];
        m.tiltDeg = Math.acos(Math.min(1, Math.abs(pPerp) / pMag)) * (180 / Math.PI);
        m.azimDeg = pPar > 1e-8 ? Math.atan2(pyV, pxV) * (180 / Math.PI) : 0;
        const sumAbs = pPar + Math.abs(pPerp);
        m.inPlaneSharePct = sumAbs > 1e-12 ? (100 * pPar / sumAbs) : 0;
        m.outPlaneSharePct = sumAbs > 1e-12 ? (100 * Math.abs(pPerp) / sumAbs) : 0;
        if (m.pMag2d < 0.05) m.polOrientLabel = "Non-Polar (P ≈ 0)";
        else if (m.tiltDeg < 15) m.polOrientLabel = pPerp >= 0 ? "Out-of-Plane (+z)" : "Out-of-Plane (−z)";
        else if (m.tiltDeg > 75) m.polOrientLabel = "In-Plane (xy)";
        else m.polOrientLabel = pPerp >= 0 ? "Canted (+z/xy)" : "Canted (−z/xy)";
      } else {
        m.dirVec = [0, 0, 0];
        m.tiltDeg = 0;
        m.azimDeg = 0;
        m.inPlaneSharePct = 0;
        m.outPlaneSharePct = 0;
        m.polOrientLabel = "Non-Polar (P = 0)";
      }
    }

    // Raw Electronic vs Ionic shares (updated below if a paraelectric saddle reference exists)
    if (Number.isFinite(m.elVal) && Number.isFinite(m.ionVal)) {
      m.dElRefVal = m.elVal;
      m.dIonRefVal = m.ionVal;
      const totAbs = Math.abs(m.elVal) + Math.abs(m.ionVal);
      if (totAbs > 1e-12) {
        m.elSharePct = 100 * Math.abs(m.elVal) / totAbs;
        m.ionSharePct = 100 * Math.abs(m.ionVal) / totAbs;
      }
      m.decompRefLabel = "raw";
    }
  }

  // Step 3b: Ferroelectric Switching Pathway & LGD Double-Well Analysis
  const feSwitching = _polComputeFerroelectricSwitching(enabledCases, S);
  if (feSwitching?.detected && feSwitching.cTS) {
    const refEl = feSwitching.cTS.metrics.elVal;
    const refIon = feSwitching.cTS.metrics.ionVal;
    const refPx = feSwitching.cTS.metrics.cart ? feSwitching.cTS.metrics.cart.total[0] : 0;
    const refPy = feSwitching.cTS.metrics.cart ? feSwitching.cTS.metrics.cart.total[1] : 0;
    const refPz = Number.isFinite(feSwitching.cTS.metrics.unwrappedP3dZ) ? feSwitching.cTS.metrics.unwrappedP3dZ : 0;
    for (const c of S.cases) {
      const m = c.metrics;
      if (Number.isFinite(m.elVal) && Number.isFinite(refEl) && Number.isFinite(m.ionVal) && Number.isFinite(refIon)) {
        m.dElRefVal = m.elVal - refEl;
        m.dIonRefVal = m.ionVal - refIon;
        const totAbs = Math.abs(m.dElRefVal) + Math.abs(m.dIonRefVal);
        if (totAbs > 1e-9) {
          m.elSharePct = 100 * Math.abs(m.dElRefVal) / totAbs;
          m.ionSharePct = 100 * Math.abs(m.dIonRefVal) / totAbs;
          m.decompRefLabel = "vs PE saddle";
        }
      }
      // Also store PE-subtracted ΔP_∥ and ΔP_⊥ for clean lattice-quantum-free decomposition
      if (m.cart) {
        const dpx = m.cart.total[0] - refPx;
        const dpy = m.cart.total[1] - refPy;
        const dpz = (Number.isFinite(m.unwrappedP3dZ) ? m.unwrappedP3dZ : m.cart.total[2]) - refPz;
        m.dPInPlane2d = _polConvertFromP3d(Math.hypot(dpx, dpy), c.crys, dEffA, "p2d");
        m.dPOutPlane2d = _polConvertFromP3d(dpz, c.crys, dEffA, "p2d");
      }
    }
  }

  // Step 4: Sweep-level Curve Fit, Polarizability α, Susceptibility χ_2D, ε_r & Dynamic Born Z*
  const fitCases = enabledCases
    .filter(c => Number.isFinite(c.paramVal) && Number.isFinite(c.metrics.primaryVal))
    .sort((a, b) => a.paramVal - b.paramVal);

  const distinctX = new Set(fitCases.map(c => Number(c.paramVal.toFixed(6)))).size;
  const isEfield = /v\s*\/\s*[aå]|ev\s*\/\s*[aå]|v\s*\/\s*nm|mv\s*\/\s*cm/i.test(S.paramUnit || "") || /electric|field/i.test(S.paramName || "");
  let eUnitToVA = 1.0;
  if (/v\s*\/\s*nm/i.test(S.paramUnit || "")) eUnitToVA = 0.1;
  else if (/mv\s*\/\s*cm/i.test(S.paramUnit || "")) eUnitToVA = 0.01;

  let primaryFit = null;
  let alphaD_VA = null, alphaVolA3 = null, chi2dA = null, epsEff = null, epsLabel = axis === "z" ? "ε_⊥" : "ε_∥";
  let p0Primary = null, r2Primary = null;
  const bornZStarEst = [];

  if (fitCases.length >= 2 && distinctX >= 2) {
    const xs = fitCases.map(c => c.paramVal);
    const ys = fitCases.map(c => c.metrics.primaryVal);
    const deg = S.fitMode === "cubic" ? 3 : (S.fitMode === "quad" ? 2 : 1);
    if (S.fitMode !== "none") {
      primaryFit = _polSolvePolyFit(xs, ys, deg);
    }
    const linPrimary = _polSolvePolyFit(xs, ys, 1);
    if (primaryFit) {
      p0Primary = primaryFit.coeffs[0];
      r2Primary = primaryFit.r2;
    } else if (linPrimary) {
      p0Primary = linPrimary.coeffs[0];
      r2Primary = linPrimary.r2;
    }

    // Physical dielectric response from linear slopes vs E (V/Å)
    const muFit = _polSolvePolyFit(xs, fitCases.map(c => c.metrics.muDAxis), 1);
    const p2dFit = _polSolvePolyFit(xs, fitCases.map(c => c.metrics.p2dAxis), 1);
    if (isEfield && muFit && p2dFit && axis !== "mag") {
      alphaD_VA = muFit.coeffs[1] / eUnitToVA;
      alphaVolA3 = alphaD_VA * POL_ALPHA_D_VA_TO_A3;
      const dP2d_dE = p2dFit.coeffs[1] / eUnitToVA; // (pC/m) / (V/Å)
      chi2dA = dP2d_dE / PP_EPS0_PC_PER_M_V;        // Å
      if (axis === "z") {
        epsLabel = "ε_⊥";
        if (chi2dA > -dEffA && chi2dA < 0.98 * dEffA) {
          epsEff = 1.0 / (1.0 - chi2dA / dEffA);
        }
      } else {
        epsLabel = "ε_∥";
        epsEff = 1.0 + chi2dA / dEffA;
      }
    }

    // Dynamic Born effective charge Z*_i,zz = dF_i,z / dE_z across sweep
    if (isEfield && fitCases[0].metrics.atomRows.length) {
      for (const atomRef of fitCases[0].metrics.atomRows) {
        const fxPts = [], fzPts = [], hqPts = [];
        for (const fc of fitCases) {
          const at = fc.metrics.atomRows.find(a => a.label === atomRef.label);
          if (at && at.fz !== null) { fxPts.push(fc.paramVal * eUnitToVA); fzPts.push(at.fz); }
          if (at && at.hirshfeldQ !== null) { hqPts.push([fc.paramVal * eUnitToVA, at.hirshfeldQ]); }
        }
        if (fxPts.length >= 2) {
          const fFit = _polSolvePolyFit(fxPts, fzPts, 1);
          const qFit = hqPts.length >= 2 ? _polSolvePolyFit(hqPts.map(p => p[0]), hqPts.map(p => p[1]), 1) : null;
          if (fFit) {
            bornZStarEst.push({
              label: atomRef.label, el: atomRef.el,
              zStarZZ: fFit.coeffs[1],
              r2: fFit.r2,
              dqH_dE: qFit ? qFit.coeffs[1] : null
            });
          }
        }
      }
    }
  }

  // Reference energy E0 (closest to X = 0)
  let eRef = null;
  if (fitCases.length) {
    let bestC = fitCases[0], bestA = Infinity;
    for (const c of fitCases) {
      if (c.metrics.eCorEv !== null && Math.abs(c.paramVal) < bestA) {
        bestA = Math.abs(c.paramVal);
        bestC = c;
      }
    }
    eRef = bestC.metrics.eCorEv;
  }

  S.sweepSummary = {
    nTotal: S.cases.length,
    nEnabled: enabledCases.length,
    nFit: fitCases.length,
    distinctX,
    isEfield,
    branchShiftsCount,
    primaryFit,
    p0Primary,
    r2Primary,
    alphaD_VA,
    alphaVolA3,
    chi2dA,
    epsEff,
    epsLabel,
    bornZStarEst,
    eRef,
    feSwitching
  };

  if (S.activeCaseIdx >= S.cases.length) S.activeCaseIdx = Math.max(0, S.cases.length - 1);
}

// ============================================================================
// Upload, Folder Grouping, Active Job Import & Realistic MoSSe E-Field Demo
// ============================================================================

async function handlePolSweepUpload(event, append = true) {
  const input = event?.target;
  const files = Array.from(input?.files || []);
  if (input) input.value = "";
  if (!files.length) return;
  await loadPolSweepFileList(files, append);
}
window.handlePolSweepUpload = handlePolSweepUpload;

async function loadPolSweepFileList(fileList, append = true) {
  const S = window.POL_SWEEP_STATE;
  const allFiles = Array.from(fileList || []);
  const relevant = allFiles.filter(_polIsRelevantFile);
  const skipped = allFiles.length - relevant.length;
  if (!relevant.length) {
    if (typeof showToast === "function") {
      showToast("No CASTEP Polarization files (*.castep, *.cell, *.param, *.cst_esp, *.pot_fmt, *.xcd) found in selection.", "warning");
    }
    return;
  }

  // Group files by directory; if one flat directory has multiple .castep files with distinct stems, split by stem!
  const dirGroups = new Map();
  for (const f of relevant) {
    const rel = String(f.webkitRelativePath || f.name).replace(/\\/g, "/");
    const slash = rel.lastIndexOf("/");
    const dir = slash >= 0 ? rel.slice(0, slash) : "";
    if (!dirGroups.has(dir)) dirGroups.set(dir, []);
    dirGroups.get(dir).push({ file: f, rel, name: f.name });
  }

  const caseBuckets = [];
  for (const [dir, items] of dirGroups.entries()) {
    const castepItems = items.filter(it => it.name.toLowerCase().endsWith(".castep"));
    if (castepItems.length <= 1) {
      const seed = castepItems[0]
        ? castepItems[0].name.replace(/\.castep$/i, "")
        : (items[0].name.replace(/\.[^.]+$/, ""));
      caseBuckets.push({
        key: dir || seed,
        dir,
        seed,
        displayName: _polFormatFolderDisplayName(dir, seed),
        items
      });
    } else {
      // Multiple .castep files in the same folder -> split by stem!
      for (const ci of castepItems) {
        const stem = ci.name.replace(/\.castep$/i, "");
        const stemLow = stem.toLowerCase();
        const companions = items.filter(it => {
          const nLow = it.name.toLowerCase();
          return nLow === ci.name.toLowerCase() || nLow.startsWith(stemLow + ".") || nLow.startsWith(stemLow + "_");
        });
        caseBuckets.push({
          key: dir ? `${dir}/${stem}` : stem,
          dir,
          seed: stem,
          displayName: stem,
          items: companions
        });
      }
    }
  }

  // Clear demo cases automatically when real data is uploaded
  if (!append || S.cases.every(c => c.isDemo)) {
    S.cases = [];
  }

  const parsedBatch = [];
  for (const b of caseBuckets) {
    let castepText = "", cellText = "", paramText = "", potRaw = null, bandsObj = null;
    const loadedNames = [];

    for (const it of b.items) {
      const low = it.name.toLowerCase();
      loadedNames.push(it.name);
      try {
        if (low.endsWith(".castep")) {
          const t = await it.file.text();
          // Prefer the .castep containing Berry phase polarisation if multiple ever exist
          if (!castepText || t.includes("Berry phase polarisation")) castepText = t;
        } else if (low.endsWith(".cell")) {
          if (!cellText || !low.includes("bandstr")) cellText = await it.file.text();
        } else if (low.endsWith(".param")) {
          if (!paramText || !low.includes("bandstr")) paramText = await it.file.text();
        } else if (low.endsWith(".cst_esp")) {
          const buf = await it.file.arrayBuffer();
          const parsed = parseCastepCstEspArrayBuffer(buf, it.name, "c");
          if (parsed) potRaw = parsed;
        } else if (low.endsWith(".pot_fmt") || low.endsWith(".epot_fmt")) {
          if (!potRaw) {
            const parsed = parseCastepPotFmtText(await it.file.text(), it.name, "c");
            if (parsed) potRaw = parsed;
          }
        } else if (low.endsWith(".xcd")) {
          if (!potRaw) {
            const parsed = parseCastepPotentialXcdText(await it.file.text(), it.name);
            if (parsed) potRaw = parsed;
          }
        } else if (low.endsWith(".bands") && typeof parseCastepBandsTextClient === "function") {
          const pb = parseCastepBandsTextClient(await it.file.text());
          if (pb) bandsObj = pb;
        }
      } catch (err) {
        console.warn("[PolarSweep] Failed reading file:", it.name, err);
      }
    }

    if (!castepText && !potRaw) continue;
    const built = _polBuildCaseFromData({
      name: b.displayName,
      folderName: b.dir ? b.dir.split("/").pop() : "",
      folderPath: b.dir || b.seed,
      seed: b.seed,
      filesLoaded: loadedNames,
      castepText, cellText, paramText, potRaw, bandsObj
    });
    parsedBatch.push(built);
  }

  // If user selected a parent folder containing BOTH GeomOpt-only folders (no Berry/ESP) AND Polarization subfolders,
  // automatically keep ONLY the Polarization/ESP subfolders so GeomOpt parent .castep files never pollute the sweep!
  const hasPolarCases = parsedBatch.some(c => c.polar?.hasBerry || c.pot);
  const filteredBatch = hasPolarCases
    ? parsedBatch.filter(c => c.polar?.hasBerry || c.pot)
    : parsedBatch;
  const skippedNonPolar = parsedBatch.length - filteredBatch.length;

  let added = 0;
  for (const built of filteredBatch) {
    // NEVER overwrite an existing case just because two separately uploaded folders share the same name
    // (e.g. "Polarization CASTEP Energy" uploaded from MoSSe 0.1/, then MoSSe -0.1/, etc.)!
    built.name = _polDisambiguateCaseName(built.name, S.cases, built);
    // If no explicit E-field or folder number was detected and cases already exist, assign sequential next X
    // instead of piling every same-named upload onto X = 0!
    if (built.paramSource === "default" && S.cases.length > 0) {
      built.paramVal = S.cases.length;
    }
    S.cases.push(built);
    added++;
  }

  if (added === 0) {
    if (typeof showToast === "function") {
      showToast("Selected files did not contain readable CASTEP *.castep or electrostatic potential data.", "warning");
    }
    return;
  }

  if (S.sortMode === "param") _polApplySort(false);
  S.activeCaseIdx = Math.max(0, S.cases.length - 1);
  _polRecomputeAll();
  renderPolSweepAll();

  if (typeof showToast === "function") {
    const notes = [];
    if (skipped > 0) notes.push(`skipped ${skipped} non-essential aux/binary files`);
    if (skippedNonPolar > 0) notes.push(`ignored ${skippedNonPolar} non-Polarization GeomOpt folder(s)`);
    const noteTxt = notes.length ? ` (${notes.join("; ")})` : "";
    showToast(`Added ${added} CASTEP Polarization case(s) (${S.cases.length} total)${noteTxt}.`, "success");
  }
}
window.loadPolSweepFileList = loadPolSweepFileList;

async function importActiveCastepJobToPolSweep() {
  const S = window.POL_SWEEP_STATE;
  const job = _ppGetActiveJob();
  if (!job || (!job.castep_text && !job.potential_xcd && !job.potential_data)) {
    if (typeof showToast === "function") {
      showToast("No active CASTEP job with *.castep or Potential data found in Data Analysis.", "warning");
    }
    return;
  }
  if (S.cases.every(c => c.isDemo)) S.cases = [];

  let potRaw = job.potential_xcd || job.potential_data
    || (job.potential_xcd_text ? parseCastepPotentialXcdText(job.potential_xcd_text, job.potential_xcd_file || "Potential.xcd") : null);
  const loadedNames = [];
  if (job.castep_file || job.castep_text) loadedNames.push(job.castep_file || `${job.seed || "Job"}.castep`);
  if (job.cell_file || job.cell_text) loadedNames.push(job.cell_file || `${job.seed || "Job"}.cell`);
  if (job.param_file || job.param_text) loadedNames.push(job.param_file || `${job.seed || "Job"}.param`);

  if (!potRaw && job._fileMap) {
    for (const [k, f] of Object.entries(job._fileMap)) {
      const low = k.toLowerCase();
      if (low.endsWith(".cst_esp")) {
        potRaw = parseCastepCstEspArrayBuffer(await f.arrayBuffer(), f.name, "c");
        if (potRaw) { loadedNames.push(f.name); break; }
      } else if (low.endsWith(".pot_fmt") || low.endsWith(".epot_fmt")) {
        potRaw = parseCastepPotFmtText(await f.text(), f.name, "c");
        if (potRaw) { loadedNames.push(f.name); break; }
      } else if (low.endsWith(".xcd")) {
        potRaw = parseCastepPotentialXcdText(await f.text(), f.name);
        if (potRaw) { loadedNames.push(f.name); break; }
      }
    }
  }

  const folderPath = job.folder || job.folder_path || job.title || job.seed || "Active Job";
  const built = _polBuildCaseFromData({
    name: job.title || job.seed || "Active CASTEP Job",
    folderName: String(folderPath).replace(/\\/g, "/").split("/").filter(Boolean).pop() || "",
    folderPath,
    seed: job.seed || "CASTEP",
    filesLoaded: loadedNames,
    castepText: job.castep_text || "",
    cellText: job.cell_text || "",
    paramText: job.param_text || "",
    potRaw,
    bandsObj: job.dos_bands || job.bandstr_bands || null
  });

  S.cases.push(built);
  if (S.sortMode === "param") _polApplySort(false);
  S.activeCaseIdx = S.cases.indexOf(built);
  _polRecomputeAll();
  renderPolSweepAll();
  if (typeof showToast === "function") showToast(`Imported "${built.name}" into Polarization Sweep!`, "success");
}
window.importActiveCastepJobToPolSweep = importActiveCastepJobToPolSweep;

function loadPolSweepDemo() {
  const S = window.POL_SWEEP_STATE;
  // 9-point Janus monolayer MoSSe Electric-Field Sweep (−0.8 to +0.8 V/Å)
  // Calibrated exactly to CASTEP 2026 PBE+G06 Janus MoSSe Berry-phase output at E_z = 0:
  //   a = 3.268226 Å, c = 18.752411 Å, V = 173.464986 Å³, A = 9.250276 Å², SG 156 (P3m1)
  //   P_z(0) = +0.003269 C/m² (P_2D,z = +6.130 pC/m, μ_z = +0.1700 D, ΔΦ = +0.6924 eV)
  //   Physical out-of-plane polarizability α_zz ≈ 1.27 D/(V/Å) (χ_2D ≈ 5.19 Å, ε_⊥ ≈ 4.96, Laturia et al. 2018)
  const fields = [-0.8, -0.6, -0.4, -0.2, 0.0, 0.2, 0.4, 0.6, 0.8];
  const cLen = 18.752411;
  const vol = 173.464986;
  const pz0 = 0.003269;          // C/m² at E = 0
  const dpz_dE = 0.02450;        // C/m² per (V/Å) -> dP_2D/dE = 45.94 pC/m/(V/Å), α_zz = 1.27 D/(V/Å), ε_⊥ ≈ 4.96
  const dpz2 = -0.0009;          // gentle quadratic hyperpolarizability
  const eCor0 = -757.916004;
  const ef0 = -3.844841;

  S.cases = fields.map((Ez) => {
    const pzTot = pz0 + dpz_dE * Ez + dpz2 * Ez * Ez;
    const pzIon = 0.044681 + 0.0046 * Ez;
    const pzEl  = pzTot - pzIon;
    const pxTot = -0.174279 + 0.0004 * Ez;
    const pyTot =  0.301860 - 0.0007 * Ez;
    const p2dZ = pzTot * cLen * 100.0;
    const muEa = (pzTot * vol * POL_CM2_TO_DEBYE_PER_A3) / PP_E_ANG_TO_DEBYE;
    // Stark shift ΔE = -μ0*E - 0.5*α_eA*E² (in eV)
    const mu0Ea = 0.03539;
    const alphaEa = 1.274 / PP_E_ANG_TO_DEBYE;
    const eCor = eCor0 - mu0Ea * Ez - 0.5 * alphaEa * Ez * Ez;
    const dipDe = 0.00054 * Math.pow(Math.max(0.05, Math.abs(pzTot / pz0)), 1.9);
    const ef = ef0 + 0.042 * Ez;

    // Hirshfeld & Mulliken charges + Hellmann-Feynman forces F_i,z ≈ Z*_i,zz * E_z
    const qH_S  = -0.330 - 0.058 * Ez;
    const qH_Se = -0.260 + 0.064 * Ez;
    const qH_Mo = -(qH_S + qH_Se);
    const qM_S  = -0.087 - 0.041 * Ez;
    const qM_Se =  0.001 + 0.046 * Ez;
    const qM_Mo = -(qM_S + qM_Se);

    const fz_S  = -0.00277 - 0.42 * Ez;
    const fz_Se =  0.00358 + 0.39 * Ez;
    const fz_Mo = -(fz_S + fz_Se);

    // Subtle field-induced bond stretch (inverse piezoelectric d33)
    const dSMo = 2.44097 - 0.0035 * Ez;
    const dSeMo = 2.53304 + 0.0042 * Ez;

    // Synthetic smooth V(z) potential profile with accurate Helmholtz ΔΦ = vacLeft - vacRight = P_2D,z / ε0
    // Deep realistic DFT nuclear wells (~32–40 eV) so |ΔΦ| stays well below the 16% vacuum detection threshold across ±0.8 V/Å
    const dPhiEv = p2dZ / PP_EPS0_PC_PER_M_V;
    const nZ = 160;
    const xRaw = [], vRawEv = [];
    for (let i = 0; i <= nZ; i++) {
      const u = i / nZ;
      // Slab centered at u = 0.50: S at 0.417, Mo at 0.500, Se at 0.591 (matching user's Polarization.castep!)
      const gS  = -30.5 * Math.exp(-Math.pow((u - 0.417) / 0.026, 2));
      const gMo = -42.0 * Math.exp(-Math.pow((u - 0.500) / 0.030, 2));
      const gSe = -28.5 * Math.exp(-Math.pow((u - 0.591) / 0.027, 2));
      const step = -0.5 * dPhiEv * Math.tanh((u - 0.50) / 0.052);
      // Periodic kink smoothly returning at u=0/1 (CASTEP self-consistent dipole plane)
      const vacBase = 2.0 + step - (u < 0.025 ? (-0.5 * dPhiEv * (1 - u / 0.025)) : (u > 0.975 ? (0.5 * dPhiEv * (1 - (1 - u) / 0.025)) : 0));
      xRaw.push(u);
      vRawEv.push(vacBase + gS + gMo + gSe);
    }

    const polar = {
      hasBerry: true,
      recipRows: [
        { label: "G_1", dir: [1, 0, 0], elec: -0.089763, ionic: 0.251226, total: 0.161463 + 0.0002 * Ez, quantum: 0.5228 },
        { label: "G_2", dir: [0, 1, 0], elec: -0.648735, ionic: 0.675021, total: 0.026286 - 0.0003 * Ez, quantum: 0.6750 },
        { label: "G_3", dir: [0, 0, 1], elec: pzEl, ionic: pzIon, total: pzTot, quantum: 3.4641 }
      ],
      cartCm2: {
        ionic: [-0.251226, 0.435136, pzIon],
        elec:  [pxTot + 0.251226, pyTot - 0.435136, pzEl],
        total: [pxTot, pyTot, pzTot]
      },
      cartBohr: {
        ionic: [-0.251226 / PP_E_BOHR2_TO_CM2, 0.435136 / PP_E_BOHR2_TO_CM2, pzIon / PP_E_BOHR2_TO_CM2],
        elec:  [(pxTot + 0.251226) / PP_E_BOHR2_TO_CM2, (pyTot - 0.435136) / PP_E_BOHR2_TO_CM2, pzEl / PP_E_BOHR2_TO_CM2],
        total: [pxTot / PP_E_BOHR2_TO_CM2, pyTot / PP_E_BOHR2_TO_CM2, pzTot / PP_E_BOHR2_TO_CM2]
      },
      dipoleCorrMode: "SELF CONSISTENT",
      dipoleCorrDir: "Z",
      dipoleCorrEnergyEv: dipDe,
      appliedEfield: [0, 0, Ez],
      fermiEv: ef,
      finalEnergyEv: eCor + 0.671435,
      sedcCorrectionEv: -0.671435,
      dispEnergyEv: eCor,
      xcFunctional: "PBE + G06",
      cutoffEv: 650,
      kmesh: "9×9×1",
      spinMode: "Non-Spin-Polarized",
      cellVectors: [[3.268226, 0, 0], [-1.634113, 2.830367, 0], [0, 0, cLen]],
      latticeParams: { a: 3.268226, b: 3.268226, c: cLen, alpha: 90, beta: 90, gamma: 120 },
      cellVolA3: vol,
      cellAreaA2: 9.250276,
      spaceGroup: "156: P3m1",
      activeSpaceGroup: "156: P3m1",
      formula: "SSeMo",
      atoms: [
        { el: "S",  ion: 1, u: 0.666667, v: 0.333333, w: 0.416806 },
        { el: "Mo", ion: 1, u: 0.333333, v: 0.666667, w: 0.500000 },
        { el: "Se", ion: 1, u: 0.666667, v: 0.333333, w: 0.590948 }
      ],
      forces: [
        { el: "S",  ion: 1, fx: 0, fy: 0, fz: fz_S },
        { el: "Se", ion: 1, fx: 0, fy: 0, fz: fz_Se },
        { el: "Mo", ion: 1, fx: 0, fy: 0, fz: fz_Mo }
      ],
      bonds: [
        { a: "S1",  b: "Mo1", pop: 1.07, lengthA: dSMo },
        { a: "Se1", b: "Mo1", pop: 1.06, lengthA: dSeMo }
      ],
      mullikenCharges: [
        { el: "S",  ion: 1, charge: qM_S },
        { el: "Se", ion: 1, charge: qM_Se },
        { el: "Mo", ion: 1, charge: qM_Mo }
      ],
      hirshfeldCharges: [
        { el: "S",  ion: 1, charge: qH_S },
        { el: "Se", ion: 1, charge: qH_Se },
        { el: "Mo", ion: 1, charge: qH_Mo }
      ],
      bornCharges: []
    };

    const crys = _ppExtractCrystalInfo(null, polar);
    const potRaw = {
      sourceFile: `MoSSe_E${Ez >= 0 ? "+" : ""}${Ez.toFixed(1)}.cst_esp`,
      sourceFormat: "Demo V(z) Profile",
      axis: "c", isFractional: true, xRaw, vRawEv,
      fermiEv: ef, vacSingleEv: null, vacTopEv: null, vacBotEv: null,
      titleText: `Janus MoSSe V(z) at E_z = ${Ez >= 0 ? "+" : ""}${Ez.toFixed(1)} V/Å`
    };
    const pot = _ppProcessPotentialCurve(potRaw, crys, {
      autoCenter: true, flipZ: false, shiftPct: 0, zeroRef: "raw", fallbackFermiEv: ef
    });
    const tag = Ez === 0 ? "E=0.0 (Pristine)" : `E=${Ez > 0 ? "+" : ""}${Ez.toFixed(1)} V/Å`;
    return {
      id: `pol_demo_${Ez}`,
      name: `MoSSe_${tag}`,
      folderName: `MoSSe_Ez_${Ez >= 0 ? "+" : ""}${Ez.toFixed(1)}`,
      folderPath: `MoSSe_Efield_Sweep/Ez_${Ez >= 0 ? "+" : ""}${Ez.toFixed(1)}`,
      seed: "Polarization",
      paramVal: Ez,
      paramSource: "EXTERNAL_EFIELD",
      enabled: true,
      filesLoaded: ["Polarization.castep", "Polarization.cell", "Polarization.param", `MoSSe_Ez_${Ez.toFixed(1)}.cst_esp`],
      polar, crys, potRaw, pot, metrics: null, isDemo: true
    };
  });

  S.paramName = "Electric field";
  S.paramUnit = "V/Å";
  S.axis = "z";
  S.unit = "p2d";
  S.dEffA = 6.50;
  S.activeCaseIdx = 4; // Center E = 0.0 V/Å
  _polSyncControlInputs();
  _polRecomputeAll();
  renderPolSweepAll();
  if (typeof showToast === "function") {
    showToast("Loaded 9-point Janus MoSSe Electric-Field Polarization Sweep (−0.8 to +0.8 V/Å, calibrated to CASTEP 2026)!", "success");
  }
}
window.loadPolSweepDemo = loadPolSweepDemo;

function loadPolFeSwitchingDemo() {
  const S = window.POL_SWEEP_STATE;
  // 11-Image 2D Ferroelectric Monolayer α-In₂Se₃ Double-Well Switching Pathway (λ = −1.0 → 0.0 → +1.0)
  // Models interlinked out-of-plane (P_⊥) + in-plane (P_∥) dipole reversal via the centrosymmetric
  // β-In₂Se₃ paraelectric saddle state (SG 164: P-3m1, δ_NCS = 0.000 Å, P = 0) between opposite
  // polar FE phases (SG 160: R3m, E_b = 66.4 meV/f.u. = 13.3 meV/atom, Ding et al., Nat. Commun. 2017)!
  const lambdas = [-1.0, -0.8, -0.6, -0.4, -0.2, 0.0, 0.2, 0.4, 0.6, 0.8, 1.0];
  const aLen = 4.106;
  const cLen = 22.000;
  const areaXY = aLen * aLen * Math.sin(Math.PI / 3);
  const vol = areaXY * cLen;
  const eMinEv = -1482.5640;
  const ebEv = 0.0664; // 66.4 meV/f.u. barrier (exact double well ΔE(λ) = E_b * (1 - λ²)²)
  const pzSatCm2 = 0.005091; // P_2D,z = 11.20 pC/m (μ_z = 0.491 D, P_eff = 1.67 μC/cm² at d_eff = 6.7 Å)
  const pxSatCm2 = 0.008455; // P_2D,x = 18.60 pC/m (interlinked in-plane FE polarization!)

  S.cases = lambdas.map((lam, idx) => {
    const isPE = Math.abs(lam) < 1e-6;
    const relE = ebEv * Math.pow(1 - lam * lam, 2) + 0.0042 * ebEv * Math.pow(lam, 4) * Math.pow(1 - lam * lam, 2);
    const eCor = eMinEv + relE;

    // Smooth Berry polarization across pathway: P(λ) = P_s * (1.06*λ - 0.06*λ³)
    const pFactor = 1.06 * lam - 0.06 * Math.pow(lam, 3);
    const pzTot = pzSatCm2 * pFactor;
    const pxTot = pxSatCm2 * pFactor;
    const pyTot = 0.0;

    // Physical Ionic vs Electronic decomposition (referenced to PE saddle: Ionic ~63%, Electronic ~37%, reinforcing!)
    const pzIon = 0.011200 + 0.00321 * pFactor;
    const pzEl  = -0.011200 + (pzTot - 0.00321 * pFactor);
    const pxIon = 0.018500 + 0.00533 * pFactor;
    const pxEl  = -0.018500 + (pxTot - 0.00533 * pFactor);

    // Real 5-atom quintuple layer Se-In-Se(center)-In-Se atomic pathway:
    // At λ = 0: strictly centrosymmetric around (0, 0, 0.500) -> δ_NCS = 0.000 Å!
    // At λ = ±1: central Se shifts by Δz = ±0.44 Å & lateral shift Δu = ±0.167!
    const zShiftC = (0.44 / cLen) * lam;
    const uShiftC = 0.1667 * lam;
    const zInAsym = (0.08 / cLen) * lam;
    const atoms = [
      { el: "Se", ion: 1, u: 0.333333, v: 0.666667, w: 0.3480 },
      { el: "In", ion: 1, u: 0.666667, v: 0.333333, w: 0.4220 + zInAsym },
      { el: "Se", ion: 2, u: ((0.000000 + uShiftC) % 1 + 1) % 1, v: ((0.000000 - uShiftC) % 1 + 1) % 1, w: 0.5000 + zShiftC },
      { el: "In", ion: 2, u: 0.333333, v: 0.666667, w: 0.5780 + zInAsym },
      { el: "Se", ion: 3, u: 0.666667, v: 0.333333, w: 0.6520 }
    ];

    // Driving force along switching coordinate F_z ~ -dE/dz
    const dEdLam = -4 * ebEv * lam * (1 - lam * lam); // eV
    const fzSe2 = -dEdLam / 0.44;
    const forces = [
      { el: "Se", ion: 1, fx: 0, fy: 0, fz: -0.20 * fzSe2 },
      { el: "In", ion: 1, fx: 0, fy: 0, fz: -0.30 * fzSe2 },
      { el: "Se", ion: 2, fx: 0.35 * fzSe2, fy: 0, fz: fzSe2 },
      { el: "In", ion: 2, fx: 0, fy: 0, fz: -0.30 * fzSe2 },
      { el: "Se", ion: 3, fx: 0, fy: 0, fz: -0.20 * fzSe2 }
    ];

    const qSe1 = -0.31 - 0.04 * lam;
    const qSe3 = -0.31 + 0.04 * lam;
    const qSe2 = -0.36;
    const qIn1 = 0.49 + 0.02 * lam;
    const qIn2 = 0.49 - 0.02 * lam;

    const p2dZ = pzTot * cLen * 100.0;
    const dPhiEv = p2dZ / PP_EPS0_PC_PER_M_V;
    const nZ = 160, xRaw = [], vRawEv = [];
    for (let i = 0; i <= nZ; i++) {
      const u = i / nZ;
      const g1 = -26.0 * Math.exp(-Math.pow((u - 0.348) / 0.022, 2));
      const g2 = -36.0 * Math.exp(-Math.pow((u - (0.422 + zInAsym)) / 0.025, 2));
      const g3 = -28.0 * Math.exp(-Math.pow((u - (0.500 + zShiftC)) / 0.023, 2));
      const g4 = -36.0 * Math.exp(-Math.pow((u - (0.578 + zInAsym)) / 0.025, 2));
      const g5 = -26.0 * Math.exp(-Math.pow((u - 0.652) / 0.022, 2));
      const step = -0.5 * dPhiEv * Math.tanh((u - 0.50) / 0.06);
      const vacBase = 2.0 + step - (u < 0.025 ? (-0.5 * dPhiEv * (1 - u / 0.025)) : (u > 0.975 ? (0.5 * dPhiEv * (1 - (1 - u) / 0.025)) : 0));
      xRaw.push(u);
      vRawEv.push(vacBase + g1 + g2 + g3 + g4 + g5);
    }

    const polar = {
      hasBerry: true,
      recipRows: [
        { label: "G_1", dir: [1, 0, 0], elec: pxEl, ionic: pxIon, total: pxTot, quantum: 0.4152 },
        { label: "G_2", dir: [0, 1, 0], elec: 0.0,  ionic: 0.0,   total: 0.0,   quantum: 0.4152 },
        { label: "G_3", dir: [0, 0, 1], elec: pzEl, ionic: pzIon, total: pzTot, quantum: 2.2249 }
      ],
      cartCm2: {
        ionic: [pxIon, 0, pzIon],
        elec:  [pxEl,  0, pzEl],
        total: [pxTot, pyTot, pzTot]
      },
      cartBohr: {
        ionic: [pxIon / PP_E_BOHR2_TO_CM2, 0, pzIon / PP_E_BOHR2_TO_CM2],
        elec:  [pxEl  / PP_E_BOHR2_TO_CM2, 0, pzEl  / PP_E_BOHR2_TO_CM2],
        total: [pxTot / PP_E_BOHR2_TO_CM2, 0, pzTot / PP_E_BOHR2_TO_CM2]
      },
      dipoleCorrMode: "SELF CONSISTENT",
      dipoleCorrDir: "Z",
      dipoleCorrEnergyEv: 0.0012 * pFactor * pFactor,
      appliedEfield: [0, 0, 0],
      fermiEv: -4.12 + 0.03 * Math.abs(lam),
      finalEnergyEv: eCor + 0.92,
      sedcCorrectionEv: -0.92,
      dispEnergyEv: eCor,
      xcFunctional: "PBE + TS",
      cutoffEv: 600,
      kmesh: "12×12×1",
      spinMode: "Non-Spin-Polarized",
      cellVectors: [[aLen, 0, 0], [-0.5 * aLen, aLen * Math.sin(Math.PI / 3), 0], [0, 0, cLen]],
      latticeParams: { a: aLen, b: aLen, c: cLen, alpha: 90, beta: 90, gamma: 120 },
      cellVolA3: vol,
      cellAreaA2: areaXY,
      spaceGroup: isPE ? "164: P-3m1" : "160: R3m",
      activeSpaceGroup: isPE ? "164: P-3m1" : "160: R3m",
      formula: "In2Se3",
      atoms,
      forces,
      bonds: [
        { a: "In1", b: "Se2", pop: 0.62 - 0.14 * lam, lengthA: 2.66 + 0.24 * lam },
        { a: "In2", b: "Se2", pop: 0.62 + 0.14 * lam, lengthA: 2.66 - 0.24 * lam }
      ],
      mullikenCharges: [
        { el: "Se", ion: 1, charge: qSe1 * 0.45 },
        { el: "In", ion: 1, charge: qIn1 * 0.45 },
        { el: "Se", ion: 2, charge: qSe2 * 0.45 },
        { el: "In", ion: 2, charge: qIn2 * 0.45 },
        { el: "Se", ion: 3, charge: qSe3 * 0.45 }
      ],
      hirshfeldCharges: [
        { el: "Se", ion: 1, charge: qSe1 },
        { el: "In", ion: 1, charge: qIn1 },
        { el: "Se", ion: 2, charge: qSe2 },
        { el: "In", ion: 2, charge: qIn2 },
        { el: "Se", ion: 3, charge: qSe3 }
      ],
      bornCharges: [
        { el: "In", ion: 1, tensor: [[2.65, 0, 0], [0, 2.65, 0], [0, 0, 1.48]] },
        { el: "Se", ion: 2, tensor: [[-2.12, 0, 0], [0, -2.12, 0], [0, 0, -1.24]] }
      ]
    };

    const crys = _ppExtractCrystalInfo(null, polar);
    const potRaw = {
      sourceFile: `In2Se3_img${String(idx).padStart(2, "0")}.cst_esp`,
      sourceFormat: "Demo V(z) Profile",
      axis: "c", isFractional: true, xRaw, vRawEv,
      fermiEv: polar.fermiEv, vacSingleEv: null, vacTopEv: null, vacBotEv: null,
      titleText: `α-In₂Se₃ Switching Image λ=${lam.toFixed(1)}`
    };
    const pot = _ppProcessPotentialCurve(potRaw, crys, {
      autoCenter: true, flipZ: false, shiftPct: 0, zeroRef: "raw", fallbackFermiEv: polar.fermiEv
    });
    const label = isPE ? "PE Saddle (λ=0.0)" : (lam === -1 ? "FE− State (λ=−1.0)" : (lam === 1 ? "FE+ State (λ=+1.0)" : `Path λ=${lam > 0 ? "+" : ""}${lam.toFixed(1)}`));
    return {
      id: `pol_fe_demo_${idx}`,
      name: `In2Se3_${label}`,
      folderName: `In2Se3_NEB_img${String(idx).padStart(2, "0")}`,
      folderPath: `In2Se3_FE_Switching/img${String(idx).padStart(2, "0")}_lam${lam >= 0 ? "+" : ""}${lam.toFixed(1)}`,
      seed: "In2Se3_FE",
      paramVal: lam,
      paramSource: "manual",
      enabled: true,
      filesLoaded: ["In2Se3.castep", "In2Se3.cell", "In2Se3.param", `In2Se3_img${String(idx).padStart(2, "0")}.cst_esp`],
      polar, crys, potRaw, pot, metrics: null, isDemo: true
    };
  });

  S.paramName = "Switching coord λ";
  S.paramUnit = "";
  S.axis = "z";
  S.unit = "p2d";
  S.dEffA = 6.70;
  S.activeCaseIdx = 10; // Show +P_s ferroelectric ground state
  S.activeView = "fe_switching";
  document.querySelectorAll("#pol-view-tab-bar .sv-view-tab-btn").forEach(btn => {
    btn.classList.toggle("active", btn.getAttribute("data-pol-view") === "fe_switching");
  });
  _polSyncControlInputs();
  _polRecomputeAll();
  renderPolSweepAll();
  if (typeof showToast === "function") {
    showToast("Loaded 11-image 2D Ferroelectric α-In₂Se₃ Double-Well Switching Pathway (E_b = 66.4 meV/f.u., P_⊥ & P_∥ interlinked)!", "success");
  }
}
window.loadPolFeSwitchingDemo = loadPolFeSwitchingDemo;

function clearPolSweepData() {
  const S = window.POL_SWEEP_STATE;
  S.cases = [];
  S.activeCaseIdx = 0;
  S.sweepSummary = null;
  S.panelGeoms = [];
  renderPolSweepAll();
  if (typeof showToast === "function") showToast("Cleared all Polarization Sweep cases.", "info");
}
window.clearPolSweepData = clearPolSweepData;

function _polSyncControlInputs() {
  const S = window.POL_SWEEP_STATE;
  const setV = (id, v) => {
    const el = document.getElementById(id);
    if (!el) return;
    if (el.type === "checkbox") el.checked = Boolean(v);
    else el.value = String(v);
  };
  setV("pol-axis-select", S.axis);
  setV("pol-unit-select", S.unit);
  setV("pol-deff-input", S.dEffA.toFixed(2));
  setV("pol-fit-mode", S.fitMode);
  setV("pol-param-name", S.paramName);
  setV("pol-param-unit", S.paramUnit);
  setV("pol-unwrap-q", S.unwrapQ);
  setV("pol-show-decomp", S.showDecomp);
  setV("pol-show-fit", S.showFit);
  setV("pol-show-labels", S.showLabels);
}

function resetPolSweepSettings() {
  const S = window.POL_SWEEP_STATE;
  S.axis = "z";
  S.unit = "p2d";
  S.dEffA = 6.50;
  S.fitMode = "linear";
  S.paramName = "Electric field";
  S.paramUnit = "V/Å";
  S.unwrapQ = true;
  S.showDecomp = false;
  S.showFit = true;
  S.showLabels = false;
  S.zoom = 1.0;
  S.zoomTarget = "all";
  S.panelZooms = { A: 1.0, B: 1.0 };
  if (typeof PlotViewportEngine !== "undefined") PlotViewportEngine.reset("pol-main-canvas");
  _polSyncControlInputs();
  _polRecomputeAll();
  renderPolSweepAll();
}
window.resetPolSweepSettings = resetPolSweepSettings;

function onPolSweepControlChange() {
  const S = window.POL_SWEEP_STATE;
  S.axis = document.getElementById("pol-axis-select")?.value || "z";
  S.unit = document.getElementById("pol-unit-select")?.value || "p2d";
  const deff = parseFloat(document.getElementById("pol-deff-input")?.value);
  if (Number.isFinite(deff) && deff >= 0.5) S.dEffA = deff;
  S.fitMode = document.getElementById("pol-fit-mode")?.value || "linear";
  S.unwrapQ = !!document.getElementById("pol-unwrap-q")?.checked;
  S.showDecomp = !!document.getElementById("pol-show-decomp")?.checked;
  S.showFit = !!document.getElementById("pol-show-fit")?.checked;
  S.showLabels = !!document.getElementById("pol-show-labels")?.checked;
  _polRecomputeAll();
  renderPolSweepAll();
}
window.onPolSweepControlChange = onPolSweepControlChange;

function onPolSweepParamMetaChange() {
  const S = window.POL_SWEEP_STATE;
  S.paramName = (document.getElementById("pol-param-name")?.value || "Electric field").trim() || "Electric field";
  S.paramUnit = (document.getElementById("pol-param-unit")?.value || "").trim();
  _polRecomputeAll();
  renderPolSweepAll();
}
window.onPolSweepParamMetaChange = onPolSweepParamMetaChange;

function _polApplyAxisZoom(lo, hi, z, opts = {}) {
  const zoom = Number(z) || 1.0;
  if (Math.abs(zoom - 1.0) < 1e-3 || !Number.isFinite(lo) || !Number.isFinite(hi)) return [lo, hi];
  const mid = 0.5 * (lo + hi);
  const half = Math.max(1e-9, (0.5 * (hi - lo)) / zoom);
  let nLo = mid - half;
  let nHi = mid + half;
  if (opts.minFloor !== undefined && nLo < opts.minFloor) {
    const shift = opts.minFloor - nLo;
    nLo = opts.minFloor;
    if (opts.preserveSpanOnClamp) nHi += shift;
  }
  if (nHi <= nLo + 1e-9) nHi = nLo + 1e-6;
  return [nLo, nHi];
}

function _polClipPlotBox(ctx, g) {
  ctx.beginPath();
  ctx.rect(g.px + 0.5, g.py + 0.5, Math.max(1, g.pw - 1), Math.max(1, g.ph - 1));
  ctx.clip();
}

function syncPolSweepZoomUI() {
  const S = window.POL_SWEEP_STATE;
  const pz = S.panelZooms || (S.panelZooms = { A: 1.0, B: 1.0 });
  const t = ["all", "A", "B"].includes(S.zoomTarget) ? S.zoomTarget : "all";
  S.zoomTarget = t;
  const val = t === "all" ? (0.5 * ((pz.A || 1.0) + (pz.B || 1.0))) : (pz[t] || 1.0);
  S.zoom = val;
  const b = document.getElementById("pol-zoom-badge");
  if (b) b.textContent = `${Math.round(val * 100)}%`;
  const sel = document.getElementById("pol-zoom-target");
  if (sel) {
    const labelMap = {
      sweep_p:        ["(a) Polarization vs X", "(b) Energy & ΔΦ"],
      fe_switching:   ["(a) Double-Well ΔE(P)", "(b) Switching Path P"],
      charges_forces: ["(a) Atomic Charges",    "(b) Forces Fz"],
      active_case:    ["(a) Berry Breakdown",   "(b) Slab / V(z)"],
      compare:        ["(a) Cross-Method μ(X)", "(b) Active Case Bars"]
    };
    const [lblA, lblB] = labelMap[S.activeView] || ["(a) Left Panel", "(b) Right Panel"];
    const optA = sel.querySelector('option[value="A"]');
    const optB = sel.querySelector('option[value="B"]');
    if (optA) optA.textContent = lblA;
    if (optB) optB.textContent = lblB;
    if (sel.value !== t) sel.value = t;
  }
}
window.syncPolSweepZoomUI = syncPolSweepZoomUI;

function setPolSweepZoomTarget(target) {
  window.POL_SWEEP_STATE.zoomTarget = ["all", "A", "B"].includes(target) ? target : "all";
  syncPolSweepZoomUI();
}
window.setPolSweepZoomTarget = setPolSweepZoomTarget;

function setPolSweepView(view) {
  const S = window.POL_SWEEP_STATE;
  S.activeView = view || "sweep_p";
  document.querySelectorAll("#pol-view-tab-bar .sv-view-tab-btn").forEach(btn => {
    btn.classList.toggle("active", btn.getAttribute("data-pol-view") === S.activeView);
  });
  syncPolSweepZoomUI();
  _polDrawMainCanvas();
}
window.setPolSweepView = setPolSweepView;

function stepPolSweepZoom(dir, explicitTarget = null) {
  const S = window.POL_SWEEP_STATE;
  const pz = S.panelZooms || (S.panelZooms = { A: 1.0, B: 1.0 });
  const t = explicitTarget || S.zoomTarget || "all";
  const f = dir > 0 ? 1.2 : (1 / 1.2);
  const keys = t === "all" ? ["A", "B"] : [t];
  keys.forEach(k => {
    pz[k] = Math.max(0.4, Math.min(5.0, Number(((pz[k] || 1.0) * f).toFixed(3))));
  });
  if (explicitTarget && explicitTarget !== "all") S.zoomTarget = explicitTarget;
  syncPolSweepZoomUI();
  _polDrawMainCanvas();
}
window.stepPolSweepZoom = stepPolSweepZoom;

function resetPolSweepZoom(targetOverride = null) {
  const S = window.POL_SWEEP_STATE;
  const pz = S.panelZooms || (S.panelZooms = { A: 1.0, B: 1.0 });
  const t = targetOverride || S.zoomTarget || "all";
  const keys = t === "all" ? ["A", "B"] : [t];
  keys.forEach(k => { pz[k] = 1.0; });
  syncPolSweepZoomUI();
  _polDrawMainCanvas();
}
window.resetPolSweepZoom = resetPolSweepZoom;

function selectPolSweepCaseIdx(idx) {
  const S = window.POL_SWEEP_STATE;
  const i = parseInt(idx, 10);
  if (!Number.isFinite(i) || i < 0 || i >= S.cases.length) return;
  S.activeCaseIdx = i;
  renderPolSweepAll();
}
window.selectPolSweepCaseIdx = selectPolSweepCaseIdx;

function stepPolSweepCase(delta) {
  const S = window.POL_SWEEP_STATE;
  if (!S.cases.length) return;
  S.activeCaseIdx = (S.activeCaseIdx + delta + S.cases.length) % S.cases.length;
  renderPolSweepAll();
}
window.stepPolSweepCase = stepPolSweepCase;

function _polApplySort(toggleIfSame = false, mode = null) {
  const S = window.POL_SWEEP_STATE;
  if (mode) {
    if (toggleIfSame && S.sortMode === mode) S.sortAsc = !S.sortAsc;
    else { S.sortMode = mode; S.sortAsc = true; }
  }
  const activeId = S.cases[S.activeCaseIdx]?.id;
  const dir = S.sortAsc ? 1 : -1;
  if (S.sortMode === "param") {
    S.cases.sort((a, b) => (a.paramVal - b.paramVal) * dir || a.name.localeCompare(b.name, undefined, { numeric: true }));
  } else if (S.sortMode === "name") {
    S.cases.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }) * dir);
  }
  if (activeId) {
    const ni = S.cases.findIndex(c => c.id === activeId);
    if (ni >= 0) S.activeCaseIdx = ni;
  }
}

function sortPolSweepCases(mode) {
  _polApplySort(true, mode);
  _polRecomputeAll();
  renderPolSweepAll();
}
window.sortPolSweepCases = sortPolSweepCases;

function togglePolSweepCase(idx, checked) {
  const S = window.POL_SWEEP_STATE;
  if (!S.cases[idx]) return;
  S.cases[idx].enabled = Boolean(checked);
  _polRecomputeAll();
  renderPolSweepAll();
}
window.togglePolSweepCase = togglePolSweepCase;

function updatePolSweepCaseParam(idx, rawVal) {
  const S = window.POL_SWEEP_STATE;
  const v = parseFloat(rawVal);
  if (!S.cases[idx] || !Number.isFinite(v)) return;
  S.cases[idx].paramVal = v;
  S.cases[idx].paramSource = "edited";
  _polRecomputeAll();
  renderPolSweepAll();
}
window.updatePolSweepCaseParam = updatePolSweepCaseParam;

function updatePolSweepCaseName(idx, rawName) {
  const S = window.POL_SWEEP_STATE;
  const nm = String(rawName || "").trim();
  if (!S.cases[idx] || !nm) return;
  S.cases[idx].name = nm;
  renderPolSweepAll();
}
window.updatePolSweepCaseName = updatePolSweepCaseName;

function removePolSweepCase(idx) {
  const S = window.POL_SWEEP_STATE;
  if (!S.cases[idx]) return;
  S.cases.splice(idx, 1);
  if (S.activeCaseIdx >= S.cases.length) S.activeCaseIdx = Math.max(0, S.cases.length - 1);
  _polRecomputeAll();
  renderPolSweepAll();
}
window.removePolSweepCase = removePolSweepCase;

function _polRowDragStart(ev, idx) {
  window.POL_SWEEP_STATE.dragSrcIdx = idx;
  ev.dataTransfer.effectAllowed = "move";
  ev.currentTarget.style.opacity = "0.45";
}
function _polRowDragOver(ev) {
  ev.preventDefault();
  ev.currentTarget.style.boxShadow = "inset 0 2px 0 #b45309";
}
function _polRowDragLeave(ev) {
  ev.currentTarget.style.boxShadow = "";
}
function _polRowDrop(ev, destIdx) {
  ev.preventDefault();
  ev.currentTarget.style.boxShadow = "";
  const S = window.POL_SWEEP_STATE;
  const src = S.dragSrcIdx;
  if (src < 0 || src === destIdx || !S.cases[src]) return;
  const activeId = S.cases[S.activeCaseIdx]?.id;
  const [moved] = S.cases.splice(src, 1);
  S.cases.splice(destIdx, 0, moved);
  S.sortMode = "manual";
  if (activeId) S.activeCaseIdx = Math.max(0, S.cases.findIndex(c => c.id === activeId));
  _polRecomputeAll();
  renderPolSweepAll();
}
function _polRowDragEnd(ev) {
  ev.currentTarget.style.opacity = "";
  window.POL_SWEEP_STATE.dragSrcIdx = -1;
}
window._polRowDragStart = _polRowDragStart;
window._polRowDragOver = _polRowDragOver;
window._polRowDragLeave = _polRowDragLeave;
window._polRowDrop = _polRowDrop;
window._polRowDragEnd = _polRowDragEnd;

// ============================================================================
// Publication High-DPI Canvas Renderer (4 Interactive Views)
// ============================================================================

function _polGetPlotStyle() {
  const st = (typeof getCastepPlotStyle === "function") ? getCastepPlotStyle() : {};
  return {
    fontFamily: st.fontFamily || '"Times New Roman", Times, Georgia, serif',
    titleSize: st.titleSize || 14,
    axisLabelSize: st.axisLabelSize || 13,
    tickSize: st.tickSize || 12,
    legendSize: st.legendSize || 11,
    borderWidth: st.borderWidth || 1.8,
    lineWidth: st.lineWidth || 1.8,
    tickDir: st.tickDir || "in",
    tickLength: st.tickLength || 5,
    gridMode: st.gridMode || "off",
    boldAxes: st.boldAxes !== false,
    inkColor: st.inkColor || "#000000",
    exportScale: st.exportScale || 4
  };
}

function _polPubMinus(str) {
  const s = String(str ?? "");
  return (typeof formatPubMinus === "function") ? formatPubMinus(s) : s.replace(/^-/, "\u2212");
}

function _polFmtSciSigned(v, dec = 3) {
  if (!Number.isFinite(v)) return "—";
  const c = _polCleanZero(v, dec);
  return _polPubMinus((c >= 0 ? "+" : "") + c.toFixed(dec));
}

function _polDrawSci(ctx, text, x, y) {
  if (typeof drawSciText === "function") drawSciText(ctx, text, x, y);
  else ctx.fillText(String(text || "").replace(/[_{}]/g, ""), x, y);
}

function _polMeasureSci(ctx, text) {
  if (typeof measureSciText === "function") return measureSciText(ctx, text);
  return ctx.measureText(String(text || "").replace(/[_{}]/g, "")).width;
}

function _polDrawPillLabel(ctx, text, x, y, opts = {}) {
  const padX = opts.padX ?? 5;
  const padY = opts.padY ?? 2.5;
  const fontPx = opts.fontPx ?? 11.5;
  const align = opts.align || "center";
  const valign = opts.valign || "middle";
  ctx.save();
  if (opts.font) ctx.font = opts.font;
  const tw = _polMeasureSci(ctx, text);
  const bw = tw + padX * 2;
  const bh = fontPx + padY * 2;

  let bx = x - bw * 0.5;
  if (align === "left") bx = x;
  else if (align === "right") bx = x - bw;

  let by = y - bh * 0.5;
  if (valign === "top") by = y;
  else if (valign === "bottom") by = y - bh;

  // Optional horizontal clamp inside plot frame
  if (Number.isFinite(opts.minX) && bx < opts.minX) bx = opts.minX;
  if (Number.isFinite(opts.maxX) && bx + bw > opts.maxX) bx = opts.maxX - bw;
  if (Number.isFinite(opts.minY) && by < opts.minY) by = opts.minY;
  if (Number.isFinite(opts.maxY) && by + bh > opts.maxY) by = opts.maxY - bh;

  const r = opts.radius ?? 4;
  ctx.fillStyle = opts.bg || "rgba(255, 255, 255, 0.94)";
  ctx.beginPath();
  if (typeof ctx.roundRect === "function") ctx.roundRect(bx, by, bw, bh, r);
  else ctx.rect(bx, by, bw, bh);
  ctx.fill();
  if (opts.border) {
    ctx.strokeStyle = opts.border;
    ctx.lineWidth = opts.borderWidth ?? 0.9;
    ctx.stroke();
  }

  ctx.fillStyle = opts.color || "#0f172a";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  _polDrawSci(ctx, text, bx + bw * 0.5, by + bh * 0.5 + 0.5);
  ctx.restore();
  return { x: bx, y: by, w: bw, h: bh };
}

function _polNiceTicks(lo, hi, targetCount = 5) {
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) return { lo: 0, hi: 1, ticks: [0, 0.5, 1] };
  if (Math.abs(hi - lo) < 1e-12) {
    const pad = Math.abs(lo) > 1e-6 ? Math.abs(lo) * 0.2 : 1.0;
    lo -= pad; hi += pad;
  }
  const span = hi - lo;
  const rawStep = span / Math.max(2, targetCount);
  const mag = Math.pow(10, Math.floor(Math.log10(rawStep)));
  const norm = rawStep / mag;
  const niceNorm = norm <= 1.5 ? 1 : (norm <= 3 ? 2 : (norm <= 7 ? 5 : 10));
  const step = niceNorm * mag;
  const tStart = Math.ceil((lo - 1e-10 * step) / step) * step;
  const ticks = [];
  for (let v = tStart; v <= hi + 1e-9 * step && ticks.length < 16; v += step) {
    ticks.push(_polCleanZero(v, 8));
  }
  return { lo, hi, step, ticks };
}

function _polFmtTick(v, step) {
  const c = _polCleanZero(v, 7);
  if (Math.abs(c) < 1e-12) return "0";
  const dec = step >= 1 ? 0 : Math.min(4, Math.max(1, Math.ceil(-Math.log10(Math.max(1e-8, step)))));
  return _polPubMinus(c.toFixed(dec));
}

function _polDrawBoxAxes(ctx, px, py, pw, ph, xLoIn, xHiIn, yLoIn, yHiIn, xLabel, yLabel, title, st, opts = {}) {
  const doZoomX = opts.zoomX !== undefined ? Boolean(opts.zoomX) : !opts.hideXTicks;
  const doZoomY = opts.zoomY !== undefined ? Boolean(opts.zoomY) : true;
  let xLo = xLoIn, xHi = xHiIn, yLo = yLoIn, yHi = yHiIn;
  if (opts.vp && typeof PlotViewportEngine !== "undefined") {
    if (doZoomX) [xLo, xHi] = PlotViewportEngine.applyRange(xLoIn, xHiIn, opts.vp, "x", { minFloor: opts.xFloor, preserveSpanOnClamp: opts.xFloor !== undefined });
    if (doZoomY) [yLo, yHi] = PlotViewportEngine.applyRange(yLoIn, yHiIn, opts.vp, "y", { minFloor: opts.yFloor });
  } else {
    const zoom = Number(opts.zoom) || 1.0;
    if (doZoomX) [xLo, xHi] = _polApplyAxisZoom(xLoIn, xHiIn, zoom, { minFloor: opts.xFloor, preserveSpanOnClamp: opts.xFloor !== undefined });
    if (doZoomY) [yLo, yHi] = _polApplyAxisZoom(yLoIn, yHiIn, zoom, { minFloor: opts.yFloor });
  }
  const xTk = _polNiceTicks(xLo, xHi, opts.xTicks || 5);
  const yTk = _polNiceTicks(yLo, yHi, opts.yTicks || 5);
  const toX = (x) => px + ((x - xLo) / Math.max(1e-12, xHi - xLo)) * pw;
  const toY = (y) => py + ph - ((y - yLo) / Math.max(1e-12, yHi - yLo)) * ph;
  const axW = st.boldAxes ? "700 " : "";

  ctx.save();
  // Grid lines (honors shared Plot Format gridMode)
  if (st.gridMode !== "off") {
    ctx.strokeStyle = st.gridMode === "normal" ? "#cbd5e1" : "#e5e7eb";
    ctx.lineWidth = st.gridMode === "normal" ? 0.9 : 0.75;
    if (st.gridMode === "subtle") ctx.setLineDash([3, 3]);
    if (!opts.hideXTicks) {
      for (const xv of xTk.ticks) {
        const gx = toX(xv);
        if (gx > px + 2 && gx < px + pw - 2) {
          ctx.beginPath(); ctx.moveTo(Math.round(gx) + 0.5, py); ctx.lineTo(Math.round(gx) + 0.5, py + ph); ctx.stroke();
        }
      }
    }
    for (const yv of yTk.ticks) {
      const gy = toY(yv);
      if (gy > py + 2 && gy < py + ph - 2) {
        ctx.beginPath(); ctx.moveTo(px, Math.round(gy) + 0.5); ctx.lineTo(px + pw, Math.round(gy) + 0.5); ctx.stroke();
      }
    }
    ctx.setLineDash([]);
  }

  // Zero reference lines
  if (yLo < 0 && yHi > 0) {
    const zy = toY(0);
    ctx.strokeStyle = "rgba(71, 85, 105, 0.48)";
    ctx.lineWidth = 1.0;
    ctx.setLineDash([4, 4]);
    ctx.beginPath(); ctx.moveTo(px, zy); ctx.lineTo(px + pw, zy); ctx.stroke();
    ctx.setLineDash([]);
  }
  if (opts.zeroXLine && xLo < 0 && xHi > 0) {
    const zx = toX(0);
    ctx.strokeStyle = "rgba(71, 85, 105, 0.38)";
    ctx.lineWidth = 1.0;
    ctx.setLineDash([4, 4]);
    ctx.beginPath(); ctx.moveTo(zx, py); ctx.lineTo(zx, py + ph); ctx.stroke();
    ctx.setLineDash([]);
  }

  // Outer Frame Border
  ctx.strokeStyle = st.inkColor;
  ctx.lineWidth = st.borderWidth;
  ctx.strokeRect(px, py, pw, ph);

  // Ticks & Tick Labels (honors shared tickDir: in / out / none)
  const tLen = st.tickLength || 5;
  const drawTicks = st.tickDir !== "none";
  const dirIn = st.tickDir !== "out";
  const tickPad = st.tickDir === "out" ? (tLen + 4) : 6;
  ctx.fillStyle = st.inkColor;
  ctx.font = `${st.tickSize}px ${st.fontFamily}`;

  if (!opts.hideXTicks) {
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    for (const xv of xTk.ticks) {
      const gx = toX(xv);
      if (gx < px - 1 || gx > px + pw + 1) continue;
      if (drawTicks) {
        ctx.beginPath();
        ctx.moveTo(gx, py + ph); ctx.lineTo(gx, py + ph + (dirIn ? -tLen : tLen));
        ctx.moveTo(gx, py); ctx.lineTo(gx, py + (dirIn ? tLen : -tLen));
        ctx.stroke();
      }
      ctx.fillText(_polFmtTick(xv, xTk.step), gx, py + ph + tickPad);
    }
  }

  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  for (const yv of yTk.ticks) {
    const gy = toY(yv);
    if (gy < py - 1 || gy > py + ph + 1) continue;
    if (drawTicks) {
      ctx.beginPath();
      ctx.moveTo(px, gy); ctx.lineTo(px + (dirIn ? tLen : -tLen), gy);
      if (!opts.rightAxis) {
        ctx.moveTo(px + pw, gy); ctx.lineTo(px + pw + (dirIn ? -tLen : tLen), gy);
      }
      ctx.stroke();
    }
    ctx.fillText(_polFmtTick(yv, yTk.step), px - tickPad, gy);
  }

  // Axis labels & Title (using drawSciText for crisp scientific subscripts/superscripts!)
  ctx.fillStyle = st.inkColor;
  ctx.font = `${axW}${st.axisLabelSize}px ${st.fontFamily}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  _polDrawSci(ctx, xLabel, px + pw * 0.5, py + ph + tickPad + st.tickSize + 19);

  ctx.save();
  ctx.translate(px - 52, py + ph * 0.5);
  ctx.rotate(-Math.PI / 2);
  ctx.textAlign = "center";
  ctx.textBaseline = "bottom";
  _polDrawSci(ctx, yLabel, 0, 0);
  ctx.restore();

  if (title) {
    ctx.font = `${axW}${st.titleSize}px ${st.fontFamily}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    _polDrawSci(ctx, title, px + pw * 0.5, py - 11);
  }

  ctx.restore();
  return { px, py, pw, ph, xLo, xHi, yLo, yHi, baseX: [xLoIn, xHiIn], baseY: [yLoIn, yHiIn], lockX: !doZoomX, toX, toY };
}

function _polShortName(s, maxLen = 22) {
  const str = String(s || "");
  return str.length > maxLen ? `${str.slice(0, maxLen - 1)}…` : str;
}

function _polDrawSingleCaseBerryBars(ctx, x0, y0, w, h, c, st, titlePrefix = "(a)", vpOrZoom = null) {
  const m = c.metrics;
  const padL = 74, padR = 22, padT = 44, padB = 56;
  const px = x0 + padL, py = y0 + padT, pw = w - padL - padR, ph = h - padT - padB;
  const axW = st.boldAxes ? "700 " : "";
  const cart = m.cart;
  const axes = [
    { key: "x", label: "P_{x}", el: cart ? cart.elec[0] : 0, ion: cart ? cart.ionic[0] : 0, tot: cart ? cart.total[0] : 0 },
    { key: "y", label: "P_{y}", el: cart ? cart.elec[1] : 0, ion: cart ? cart.ionic[1] : 0, tot: cart ? cart.total[1] : 0 },
    { key: "z", label: "P_{z}", el: cart ? cart.elec[2] : 0, ion: cart ? cart.ionic[2] : 0, tot: cart ? cart.total[2] : 0 }
  ];
  const allVals = axes.flatMap(a => [a.el, a.ion, a.tot, 0]);
  const vMin = Math.min(...allVals), vMax = Math.max(...allVals);
  const pad = Math.max(0.08, (vMax - vMin) * 0.24);
  const yLoBase = vMin - pad, yHiBase = vMax + pad;
  const [yLo, yHi] = (vpOrZoom && typeof vpOrZoom === "object" && typeof PlotViewportEngine !== "undefined")
    ? PlotViewportEngine.applyRange(yLoBase, yHiBase, vpOrZoom, "y")
    : _polApplyAxisZoom(yLoBase, yHiBase, typeof vpOrZoom === "number" ? vpOrZoom : 1.0);
  const toY = (v) => py + ph - ((v - yLo) / Math.max(1e-9, yHi - yLo)) * ph;
  const yZero = toY(0);

  ctx.save();
  // Grid & Zero line
  const yTk = _polNiceTicks(yLo, yHi, 5);
  if (st.gridMode !== "off") {
    ctx.strokeStyle = st.gridMode === "normal" ? "#cbd5e1" : "#e5e7eb";
    ctx.lineWidth = 0.8;
    if (st.gridMode === "subtle") ctx.setLineDash([3, 3]);
    for (const yv of yTk.ticks) {
      const gy = toY(yv);
      if (gy > py + 2 && gy < py + ph - 2) {
        ctx.beginPath(); ctx.moveTo(px, Math.round(gy) + 0.5); ctx.lineTo(px + pw, Math.round(gy) + 0.5); ctx.stroke();
      }
    }
    ctx.setLineDash([]);
  }
  ctx.save();
  ctx.beginPath(); ctx.rect(px + 0.5, py + 0.5, pw - 1, ph - 1); ctx.clip();
  ctx.strokeStyle = "rgba(15, 23, 42, 0.55)";
  ctx.lineWidth = 1.0;
  ctx.beginPath(); ctx.moveTo(px, yZero); ctx.lineTo(px + pw, yZero); ctx.stroke();

  const grpW = pw / 3;
  const barW = Math.min(26, grpW * 0.20);
  const barGap = 4;
  const colors = [
    { key: "el",  name: "Electronic", fill: "#2563eb", stroke: "#1e3a8a" },
    { key: "ion", name: "Ionic",      fill: "#f59e0b", stroke: "#92400e" },
    { key: "tot", name: "Total",      fill: "#059669", stroke: "#064e3b" }
  ];

  // Pass 1: Draw ALL bars strictly in their true sign direction (positive UP, negative DOWN)
  const totalCallouts = [];
  const barSamplePts = [];
  axes.forEach((ax, i) => {
    const cx = px + (i + 0.5) * grpW;
    let ionTopY = yZero, ionBotY = yZero, ionRightX = cx;
    let totBarCx = cx, totBarTopY = yZero, totBarBotY = yZero;

    colors.forEach((col, j) => {
      const val = ax[col.key];
      const bx = cx + (j - 1) * (barW + barGap) - barW * 0.5;
      const by = toY(val);
      const bh = Math.max(2.5, Math.abs(by - yZero));
      // Strictly upward for val >= 0, strictly downward for val < 0!
      const top = val >= 0 ? (yZero - bh) : yZero;
      ctx.fillStyle = col.fill;
      ctx.globalAlpha = col.key === "tot" ? 0.94 : 0.84;
      ctx.fillRect(bx, top, barW, bh);
      ctx.globalAlpha = 1;
      ctx.strokeStyle = col.stroke;
      ctx.lineWidth = 1.0;
      ctx.strokeRect(bx, top, barW, bh);
      if (window.PlotLegendPlacer) PlotLegendPlacer.sampleRect(bx - 2, top - 16, barW + 4, bh + 32, px, py, pw, ph, barSamplePts, 14);

      if (col.key === "ion") {
        ionTopY = top; ionBotY = top + bh; ionRightX = bx + barW;
      }
      if (col.key === "tot") {
        totBarCx = bx + barW * 0.5;
        totBarTopY = top;
        totBarBotY = top + bh;
      }
    });

    totalCallouts.push({ ax, cx, totBarCx, totBarTopY, totBarBotY, ionTopY, ionBotY, ionRightX });
  });

  // Pass 2: Draw ALL Total value pill labels ON TOP of bars with zero bar-overlap!
  const lblPx = Math.max(11, st.legendSize);
  const lblFont = `700 ${lblPx}px ${st.fontFamily}`;
  totalCallouts.forEach(({ ax, totBarCx, totBarTopY, totBarBotY, ionTopY, ionBotY, ionRightX }) => {
    const valTxt = _polFmtSciSigned(ax.tot, 4);
    const isPos = ax.tot >= 0;
    const anchorY = isPos ? (totBarTopY - 5) : (totBarBotY + 5);
    const valign = isPos ? "bottom" : "top";
    // Check if centering on totBarCx would touch the adjacent tall Ionic bar!
    ctx.font = lblFont;
    const estW = _polMeasureSci(ctx, valTxt) + 10;
    const hitsIonHoriz = (totBarCx - estW * 0.5) < (ionRightX + 3);
    const hitsIonVert = isPos ? (ionTopY < totBarTopY - 2) : (ionBotY > totBarBotY + 2);
    const align = (hitsIonHoriz && hitsIonVert) ? "left" : "center";
    const anchorX = (align === "left") ? (ionRightX + 4) : totBarCx;

    _polDrawPillLabel(ctx, valTxt, anchorX, anchorY, {
      font: lblFont,
      fontPx: lblPx,
      color: "#065f46",
      bg: "rgba(255, 255, 255, 0.95)",
      border: "rgba(5, 150, 105, 0.40)",
      align,
      valign,
      padX: 4.5,
      padY: 2,
      minX: px + 4,
      maxX: px + pw - 4,
      minY: py + 26,
      maxY: py + ph - 4
    });
  });
  ctx.restore(); // End inner clip before drawing X labels, outer frame & ticks

  // Crisp scientific X category labels (P_x, P_y, P_z via drawSciText)
  axes.forEach((ax, i) => {
    const cx = px + (i + 0.5) * grpW;
    ctx.fillStyle = st.inkColor;
    ctx.font = `700 ${st.tickSize}px ${st.fontFamily}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    _polDrawSci(ctx, ax.label, cx, py + ph + 18);
  });

  // Outer Frame + Y Ticks
  ctx.strokeStyle = st.inkColor;
  ctx.lineWidth = st.borderWidth;
  ctx.strokeRect(px, py, pw, ph);

  const tLen = st.tickLength || 5;
  const drawTicks = st.tickDir !== "none";
  const dirIn = st.tickDir !== "out";
  const tickPad = st.tickDir === "out" ? (tLen + 4) : 6;
  ctx.fillStyle = st.inkColor;
  ctx.font = `${st.tickSize}px ${st.fontFamily}`;
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  for (const yv of yTk.ticks) {
    const gy = toY(yv);
    if (gy < py - 1 || gy > py + ph + 1) continue;
    if (drawTicks) {
      ctx.beginPath(); ctx.moveTo(px, gy); ctx.lineTo(px + (dirIn ? tLen : -tLen), gy); ctx.stroke();
    }
    ctx.fillText(_polFmtTick(yv, yTk.step), px - tickPad, gy);
  }

  // Y-axis Label
  ctx.save();
  ctx.translate(px - 52, py + ph * 0.5);
  ctx.rotate(-Math.PI / 2);
  ctx.font = `${axW}${st.axisLabelSize}px ${st.fontFamily}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "bottom";
  _polDrawSci(ctx, "Berry Polarization P (C/m^{2})", 0, 0);
  ctx.restore();

  // Centered Publication Title
  ctx.font = `${axW}${st.titleSize}px ${st.fontFamily}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  _polDrawSci(ctx, `${titlePrefix} Cartesian Berry-Phase Breakdown (${_ppFmtFormulaSci(c.crys.formula)})`, px + pw * 0.5, py - 11);

  // Legend (auto-avoids tall bars on zoom/pan!)
  ctx.font = `${st.legendSize}px ${st.fontFamily}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  const legTotalW = Math.min(pw - 12, colors.reduce((acc, col) => acc + ctx.measureText(col.name).width + 26, 8));
  const legBarH = 20;
  const barLegPos = window.PlotLegendPlacer
    ? PlotLegendPlacer.findBestPos(px, py, pw, ph, legTotalW, legBarH, barSamplePts, { prefer: "tl", pad: 5 })
    : { x: px + 5, y: py + 4 };
  ctx.fillStyle = "rgba(255, 255, 255, 0.94)";
  ctx.strokeStyle = "#cbd5e1";
  ctx.lineWidth = 0.85;
  ctx.fillRect(barLegPos.x, barLegPos.y, legTotalW, legBarH);
  ctx.strokeRect(barLegPos.x, barLegPos.y, legTotalW, legBarH);
  let lx = barLegPos.x + 6, ly = barLegPos.y + legBarH * 0.5;
  colors.forEach(col => {
    ctx.fillStyle = col.fill;
    ctx.fillRect(lx, ly - 5, 11, 10);
    ctx.strokeStyle = col.stroke;
    ctx.lineWidth = 0.8;
    ctx.strokeRect(lx, ly - 5, 11, 10);
    ctx.fillStyle = st.inkColor;
    ctx.fillText(col.name, lx + 15, ly);
    lx += ctx.measureText(col.name).width + 26;
  });

  // Out-of-plane physical summary caption (with crisp drawSciText subscripts!)
  const callTxt = `P_{2D,z} = ${_polFmtSciSigned(m.p2dZ, 3)} pC/m  •  μ_{z} = ${_polFmtSciSigned(m.muDZ, 4)} D  •  ΔΦ = ${_polFmtSciSigned(m.dPhiBerryEv, 3)} eV`;
  ctx.font = `700 ${Math.max(11, st.legendSize)}px ${st.fontFamily}`;
  ctx.fillStyle = "#1e293b";
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  _polDrawSci(ctx, callTxt, px + pw * 0.5, py + ph + 40);
  ctx.restore();
  return { id: "BERRY_BARS", px, py, pw, ph, xLo: 0, xHi: 3, yLo, yHi, baseX: [0, 3], baseY: [yLoBase, yHiBase], lockX: true, axes };
}

function _polDrawSlabProfilePanel(ctx, x0, y0, w, h, c, st, titlePrefix = "(b)", vpOrZoom = null) {
  const m = c.metrics;
  const atoms = m.atomRows || [];
  const padL = 68, padR = 22, padT = 44, padB = 56;
  const px = x0 + padL, py = y0 + padT, pw = w - padL - padR, ph = h - padT - padB;
  const axW = st.boldAxes ? "700 " : "";

  ctx.save();
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(px, py, pw, ph);

  ctx.fillStyle = st.inkColor;
  ctx.font = `${axW}${st.titleSize}px ${st.fontFamily}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  _polDrawSci(ctx, `${titlePrefix} Slab Dipole, Charges & Bonds (${_polShortName(c.name, 18)})`, px + pw * 0.5, py - 11);

  if (!atoms.length) {
    ctx.strokeStyle = st.inkColor;
    ctx.lineWidth = st.borderWidth;
    ctx.strokeRect(px, py, pw, ph);
    ctx.fillStyle = "#64748b";
    ctx.font = `${st.axisLabelSize}px ${st.fontFamily}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("No atomic coordinates parsed in *.castep", px + pw * 0.5, py + ph * 0.5);
    ctx.restore();
    return { id: "SLAB_VIEW", px, py, pw, ph };
  }

  // Vertical z-axis slab schematic (left 40%) + Horizontal Hirshfeld/Mulliken charge bars (right 58%)
  const zVals = atoms.map(a => a.zSlabA);
  const zMin = Math.min(...zVals), zMax = Math.max(...zVals);
  const zSpan = Math.max(2.0, zMax - zMin);
  const zLoBase = zMin - zSpan * 0.28, zHiBase = zMax + zSpan * 0.34;
  const [zLo, zHi] = (vpOrZoom && typeof vpOrZoom === "object" && typeof PlotViewportEngine !== "undefined")
    ? PlotViewportEngine.applyRange(zLoBase, zHiBase, vpOrZoom, "y")
    : _polApplyAxisZoom(zLoBase, zHiBase, typeof vpOrZoom === "number" ? vpOrZoom : 1.0);
  const toY = (z) => py + ph - ((z - zLo) / (zHi - zLo)) * ph;

  // Y ticks (z in Å)
  const yTk = _polNiceTicks(zLo, zHi, 5);
  const tLen = st.tickLength || 5;
  const drawTicks = st.tickDir !== "none";
  const dirIn = st.tickDir !== "out";
  const tickPad = st.tickDir === "out" ? (tLen + 4) : 6;
  ctx.font = `${st.tickSize}px ${st.fontFamily}`;
  ctx.fillStyle = st.inkColor;
  ctx.strokeStyle = st.inkColor;
  ctx.lineWidth = st.borderWidth;
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  for (const zv of yTk.ticks) {
    const gy = toY(zv);
    if (gy < py + 1 || gy > py + ph - 1) continue;
    if (drawTicks) {
      ctx.beginPath(); ctx.moveTo(px, gy); ctx.lineTo(px + (dirIn ? tLen : -tLen), gy); ctx.stroke();
    }
    ctx.fillText(_polFmtTick(zv, yTk.step), px - tickPad, gy);
  }
  ctx.save();
  ctx.translate(px - 48, py + ph * 0.5);
  ctx.rotate(-Math.PI / 2);
  ctx.font = `${axW}${st.axisLabelSize}px ${st.fontFamily}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "bottom";
  _polDrawSci(ctx, "Slab Coordinate z (Å)", 0, 0);
  ctx.restore();

  const xSlab = px + pw * 0.23;
  // Clip zoomed slab geometry & charge bars cleanly inside panel frame
  ctx.save();
  ctx.beginPath(); ctx.rect(px + 0.5, py + 0.5, pw - 1, ph - 1); ctx.clip();
  // Draw bonds between atoms listed in polar.bonds
  const bondPx = Math.max(10.5, st.legendSize - 0.5);
  for (const b of (c.polar.bonds || [])) {
    const a1 = atoms.find(a => a.label === b.a);
    const a2 = atoms.find(a => a.label === b.b);
    if (!a1 || !a2) continue;
    const x1 = xSlab + (a1.u > 0.5 ? 14 : -12);
    const x2 = xSlab + (a2.u > 0.5 ? 14 : -12);
    const y1 = toY(a1.zSlabA), y2 = toY(a2.zSlabA);
    const c1 = (PP_CPK[a1.el] || { fill: "#64748b" }).fill;
    const c2 = (PP_CPK[a2.el] || { fill: "#64748b" }).fill;
    _ppDrawVestaBond(ctx, x1, y1, x2, y2, c1, c2, 5.0);
    _polDrawPillLabel(ctx, `${b.lengthA.toFixed(3)} Å`, Math.max(x1, x2) + 8, 0.5 * (y1 + y2), {
      font: `700 ${bondPx}px ${st.fontFamily}`,
      fontPx: bondPx,
      color: "#334155",
      bg: "rgba(255, 255, 255, 0.90)",
      align: "left",
      valign: "middle",
      padX: 3.5,
      padY: 1.5
    });
  }

  // Draw atoms with clean non-overlapping labels
  atoms.forEach(a => {
    const ax = xSlab + (a.u > 0.5 ? 14 : -12);
    const ay = toY(a.zSlabA);
    const sty = PP_CPK[a.el] || { fill: "#94a3b8", stroke: "#334155", r: 1.0 };
    const rad = Math.max(9.5, Math.min(13.5, sty.r * 11.5));
    _ppDrawGlossyAtom(ctx, ax, ay, rad, sty.fill, sty.stroke);
    ctx.fillStyle = st.inkColor;
    ctx.font = `700 ${Math.max(11, st.legendSize)}px ${st.fontFamily}`;
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    ctx.fillText(a.label, ax - rad - 5, ay);
  });

  // Dipole vector μ_z arrow along left margin of slab
  if (Number.isFinite(m.muDZ) && Math.abs(m.muDZ) > 1e-5) {
    const xArr = px + 16;
    const yBot = toY(zMin), yTop = toY(zMax);
    const up = m.muDZ >= 0;
    const yFrom = up ? yBot : yTop;
    const yTo   = up ? yTop : yBot;
    ctx.strokeStyle = "#dc2626";
    ctx.fillStyle = "#dc2626";
    ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(xArr, yFrom); ctx.lineTo(xArr, yTo); ctx.stroke();
    const sgn = up ? 1 : -1;
    ctx.beginPath();
    ctx.moveTo(xArr, yTo);
    ctx.lineTo(xArr - 5, yTo + sgn * 10);
    ctx.lineTo(xArr + 5, yTo + sgn * 10);
    ctx.closePath();
    ctx.fill();
    _polDrawPillLabel(ctx, "μ_{z}", xArr + 2, yTo + (up ? -6 : 6), {
      font: `700 ${Math.max(11, st.legendSize)}px ${st.fontFamily}`,
      fontPx: Math.max(11, st.legendSize),
      color: "#dc2626",
      bg: "rgba(255, 255, 255, 0.92)",
      align: "center",
      valign: up ? "bottom" : "top",
      padX: 3.5,
      padY: 1.5,
      minX: px + 4
    });
  }

  // Right side: Hirshfeld & Mulliken charge bars with generous spacing & high-contrast pill labels!
  const xBarMid = px + pw * 0.67;
  const barHalfMax = pw * 0.125; // Leaves ample room on BOTH sides for crisp 11px value pills!
  const maxQ = Math.max(0.2, ...atoms.flatMap(a => [Math.abs(a.hirshfeldQ || 0), Math.abs(a.mullikenQ || 0)]));

  // Subtle vertical zero line (starts cleanly below the header legend)
  ctx.strokeStyle = "#94a3b8";
  ctx.lineWidth = 1.0;
  ctx.setLineDash([3, 3]);
  ctx.beginPath(); ctx.moveTo(xBarMid, py + 40); ctx.lineTo(xBarMid, py + ph - 10); ctx.stroke();
  ctx.setLineDash([]);

  // Clean 2-line header + swatch legend for Hirshfeld vs Mulliken
  ctx.fillStyle = st.inkColor;
  ctx.font = `700 ${Math.max(11, st.legendSize)}px ${st.fontFamily}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  ctx.fillText("Atomic Charge q (e)", xBarMid, py + 6);

  const legY = py + 25;
  ctx.font = `${Math.max(10.5, st.legendSize - 0.5)}px ${st.fontFamily}`;
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  const legStart = xBarMid - 86;
  ctx.fillStyle = "#dc2626"; ctx.fillRect(legStart, legY - 4, 8, 8);
  ctx.fillStyle = "#2563eb"; ctx.fillRect(legStart + 8, legY - 4, 8, 8);
  ctx.fillStyle = "#1e293b"; ctx.fillText("Hirshfeld (H)", legStart + 20, legY);
  const leg2 = legStart + 96;
  ctx.fillStyle = "#f97316"; ctx.fillRect(leg2, legY - 4, 8, 8);
  ctx.fillStyle = "#0ea5e9"; ctx.fillRect(leg2 + 8, legY - 4, 8, 8);
  ctx.fillStyle = "#475569"; ctx.fillText("Mulliken (M)", leg2 + 20, legY);

  // Pass 1: Draw all horizontal bars FIRST
  const qPills = [];
  const qLblPx = Math.max(11, st.legendSize);
  atoms.forEach(a => {
    const ay = toY(a.zSlabA);
    if (a.hirshfeldQ !== null) {
      const q = a.hirshfeldQ;
      const bw = Math.max(3, (Math.abs(q) / maxQ) * barHalfMax);
      const bx = q >= 0 ? xBarMid : (xBarMid - bw);
      ctx.fillStyle = q >= 0 ? "#dc2626" : "#2563eb";
      ctx.fillRect(bx, ay - 13, bw, 10);
      ctx.strokeStyle = q >= 0 ? "#991b1b" : "#1e3a8a";
      ctx.lineWidth = 0.85;
      ctx.strokeRect(bx, ay - 13, bw, 10);
      qPills.push({
        text: `H: ${_polFmtSciSigned(q, 2)}`,
        x: q >= 0 ? (xBarMid + bw + 5) : (xBarMid - bw - 5),
        y: ay - 8,
        align: q >= 0 ? "left" : "right",
        color: q >= 0 ? "#991b1b" : "#1e3a8a",
        border: q >= 0 ? "rgba(220, 38, 38, 0.30)" : "rgba(37, 99, 235, 0.30)",
        font: `700 ${qLblPx}px ${st.fontFamily}`
      });
    }
    if (a.mullikenQ !== null) {
      const q = a.mullikenQ;
      const bw = Math.max(3, (Math.abs(q) / maxQ) * barHalfMax);
      const bx = q >= 0 ? xBarMid : (xBarMid - bw);
      ctx.fillStyle = q >= 0 ? "#f97316" : "#0ea5e9";
      ctx.fillRect(bx, ay + 2, bw, 9);
      ctx.strokeStyle = q >= 0 ? "#9a3412" : "#0369a1";
      ctx.lineWidth = 0.8;
      ctx.strokeRect(bx, ay + 2, bw, 9);
      qPills.push({
        text: `M: ${_polFmtSciSigned(q, 3)}`,
        x: q >= 0 ? (xBarMid + bw + 5) : (xBarMid - bw - 5),
        y: ay + 7,
        align: q >= 0 ? "left" : "right",
        color: "#334155",
        border: "rgba(148, 163, 184, 0.40)",
        font: `600 ${Math.max(10.5, qLblPx - 0.5)}px ${st.fontFamily}`
      });
    }
  });

  // Pass 2: Draw ALL charge value pills cleanly ON TOP of bars & zero-line!
  qPills.forEach(p => {
    _polDrawPillLabel(ctx, p.text, p.x, p.y, {
      font: p.font,
      fontPx: qLblPx,
      color: p.color,
      bg: "rgba(255, 255, 255, 0.95)",
      border: p.border,
      align: p.align,
      valign: "middle",
      padX: 4,
      padY: 1.5,
      minX: px + pw * 0.42,
      maxX: px + pw - 4
    });
  });
  ctx.restore(); // End slab box clip

  // Crisp outer frame drawn last
  ctx.strokeStyle = st.inkColor;
  ctx.lineWidth = st.borderWidth;
  ctx.strokeRect(px, py, pw, ph);

  // Footer summary with proper scientific subscripts!
  ctx.fillStyle = "#1e293b";
  ctx.font = `700 ${Math.max(11, st.legendSize)}px ${st.fontFamily}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  const dStr = `d_{slab} = ${c.crys.dOuterA.toFixed(3)} Å  •  c = ${c.crys.cLen.toFixed(3)} Å  •  max|F_{z}| = ${m.maxFz.toFixed(4)} eV/Å`;
  _polDrawSci(ctx, dStr, px + pw * 0.5, py + ph + 40);
  ctx.restore();
  return { id: "SLAB_VIEW", px, py, pw, ph, yLo: zLo, yHi: zHi, baseX: [0, 1], baseY: [zLoBase, zHiBase], lockX: true };
}

function _polDrawMainCanvas() {
  const S = window.POL_SWEEP_STATE;
  const canvas = document.getElementById("pol-main-canvas");
  if (!canvas) return;
  const st = _polGetPlotStyle();
  const isEmpty = !S.cases.length;
  if (isEmpty && typeof syncCanvasEmptyOverlay === "function") {
    syncCanvasEmptyOverlay(canvas, {
      icon: "🧲",
      title: "Polarization, Ferroelectric &amp; Switching Studio",
      subtitle: "Analyze centrosymmetry, in-plane and out-of-plane polarization, switching barriers E<sub>b</sub>, and slab potential V(z).",
      minHeight: 340
    });
    S.panelGeoms = [];
    return;
  }
  if (typeof syncCanvasEmptyOverlay === "function") syncCanvasEmptyOverlay(canvas, null);

  const parentW = canvas.parentElement && canvas.parentElement.clientWidth > 120
    ? (canvas.parentElement.clientWidth - 20)
    : 920;
  // Loaded 2-panel figures use min 820px logical space with uniform `width: 100%; height: auto`
  // so aspect ratio is ALWAYS 100% preserved and zooming ONLY scales each sub-figure's data axes (NEVER the full image!).
  const baseW = Math.max(820, Math.min(1060, Math.floor(parentW)));
  const _getPolVp = (pk) => (typeof PlotViewportEngine !== "undefined" ? PlotViewportEngine.getViewport("pol-main-canvas", S.activeView || "sweep_p", pk) : { x0: 0, x1: 1, y0: 0, y1: 1 });
  const vpA = isEmpty ? null : _getPolVp("A");
  const vpB = isEmpty ? null : _getPolVp("B");
  const width = baseW;
  const height = isEmpty ? 340 : 455;
  const dpr = (typeof getCastepCanvasDpr === "function") ? getCastepCanvasDpr(width, height) : Math.min(window.devicePixelRatio || 1, 2);

  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  canvas._logicalW = width;
  canvas._logicalH = height;
  canvas.style.width = "100%";
  canvas.style.maxWidth = `${width}px`;
  canvas.style.height = "auto";

  const ctx = canvas.getContext("2d");
  ctx.save();
  ctx.scale(dpr, dpr);
  if (typeof applyCrispCanvasQuality === "function") applyCrispCanvasQuality(ctx);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, height);

  S.panelGeoms = [];
  const subRects = [];

  if (isEmpty) {
    // 100% identical clean UI font & palette as Tabs 1, 2 & 3 empty canvas placeholders (Inter sans-serif!)
    const uiSans = "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
    const titlePx = width < 680 ? 14 : 15;
    const subPx = width < 680 ? 11.5 : 12.5;
    ctx.fillStyle = "#334155";
    ctx.font = `700 ${titlePx}px ${uiSans}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("Polarization, Ferroelectric & Switching Studio", width * 0.5, height * 0.5 - 12);
    ctx.font = `${subPx}px ${uiSans}`;
    ctx.fillStyle = "#64748b";
    ctx.fillText("Analyze Berry-phase polarization, ferroelectric symmetry, switching barriers, and electrostatic potential.", width * 0.5, height * 0.5 + 12);
    ctx.restore();
    return;
  }

  const activeCase = S.cases[S.activeCaseIdx] || S.cases[0];
  const enabledSorted = S.cases.filter(c => c.enabled).sort((a, b) => a.paramVal - b.paramVal);
  const sum = S.sweepSummary || {};
  const meta = _polMetricMeta(S.unit, S.axis);
  const xUnitLbl = S.paramUnit ? `${S.paramName} (${S.paramUnit})` : S.paramName;
  const halfW = Math.floor(width * 0.5);

  if (S.activeView === "sweep_p") {
    if (enabledSorted.length < 2 || sum.distinctX < 2) {
      // Single-case rich Berry + Slab visualization
      const gA = _polDrawSingleCaseBerryBars(ctx, 0, 0, halfW, height, activeCase, st, "(a)", vpA);
      const gB = _polDrawSlabProfilePanel(ctx, halfW, 0, width - halfW, height, activeCase, st, "(b)", vpB);
      S.panelGeoms.push(gA, gB);
    } else {
      // PANEL (a): Primary Polarization / Dipole vs Sweep X
      const xs = enabledSorted.map(c => c.paramVal);
      const ys = enabledSorted.map(c => c.metrics.primaryVal);
      const xMin = Math.min(...xs), xMax = Math.max(...xs);
      const xPad = Math.max(0.05, (xMax - xMin) * 0.10);

      const p0Case = enabledSorted.reduce((b, c) => (Math.abs(c.paramVal) < Math.abs(b.paramVal) ? c : b), enabledSorted[0]);
      const yPool = [...ys];
      if (S.showDecomp) {
        enabledSorted.forEach(c => {
          const dEl = c.metrics.elVal - p0Case.metrics.elVal;
          const dIon = c.metrics.ionVal - p0Case.metrics.ionVal;
          if (Number.isFinite(dEl)) yPool.push(dEl);
          if (Number.isFinite(dIon)) yPool.push(dIon);
        });
      }
      const yMin = Math.min(...yPool), yMax = Math.max(...yPool);
      const yPad = Math.max(1e-4, (yMax - yMin) * 0.16);
      const gA = _polDrawBoxAxes(
        ctx, 76, 44, halfW - 100, height - 100,
        xMin - xPad, xMax + xPad, yMin - yPad, yMax + yPad,
        xUnitLbl, `${meta.sci} (${meta.unit})`,
        `(a) ${meta.sci} vs ${S.paramName}`, st, { zeroXLine: true, vp: vpA }
      );

      ctx.save();
      _polClipPlotBox(ctx, gA);
      const sweepAPts = [];
      if (S.showDecomp) {
        const drawShift = (vals, col, dash) => {
          const poly = [];
          ctx.save();
          ctx.strokeStyle = col;
          ctx.lineWidth = Math.max(1.4, st.lineWidth * 0.85);
          ctx.setLineDash(dash);
          ctx.beginPath();
          enabledSorted.forEach((c, idx) => {
            const sx = gA.toX(c.paramVal), sy = gA.toY(vals[idx]);
            poly.push([sx, sy]);
            if (idx === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
          });
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.restore();
          if (window.PlotLegendPlacer) PlotLegendPlacer.samplePolyline(poly, gA.px, gA.py, gA.pw, gA.ph, sweepAPts, 9);
        };
        drawShift(enabledSorted.map(c => c.metrics.elVal - p0Case.metrics.elVal), "#2563eb", [5, 3]);
        drawShift(enabledSorted.map(c => c.metrics.ionVal - p0Case.metrics.ionVal), "#d97706", [2, 3]);
      }

      if (sum.primaryFit && S.fitMode !== "none") {
        const poly = [];
        ctx.strokeStyle = "#4f46e5";
        ctx.lineWidth = st.lineWidth;
        ctx.beginPath();
        const steps = 120;
        for (let i = 0; i <= steps; i++) {
          const xv = xMin + (i / steps) * (xMax - xMin);
          const sx = gA.toX(xv), sy = gA.toY(sum.primaryFit.evalFn(xv));
          poly.push([sx, sy]);
          if (i === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
        }
        ctx.stroke();
        if (window.PlotLegendPlacer) PlotLegendPlacer.samplePolyline(poly, gA.px, gA.py, gA.pw, gA.ph, sweepAPts, 9);
      } else {
        const poly = [];
        ctx.strokeStyle = "#4f46e5";
        ctx.lineWidth = st.lineWidth;
        ctx.beginPath();
        enabledSorted.forEach((c, idx) => {
          const sx = gA.toX(c.paramVal), sy = gA.toY(c.metrics.primaryVal);
          poly.push([sx, sy]);
          if (idx === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
        });
        ctx.stroke();
        if (window.PlotLegendPlacer) PlotLegendPlacer.samplePolyline(poly, gA.px, gA.py, gA.pw, gA.ph, sweepAPts, 9);
      }

      enabledSorted.forEach(c => {
        const sx = gA.toX(c.paramVal), sy = gA.toY(c.metrics.primaryVal);
        sweepAPts.push([sx, sy]);
        const isAct = (c === activeCase);
        if (isAct) {
          ctx.fillStyle = "rgba(180, 83, 9, 0.22)";
          ctx.beginPath(); ctx.arc(sx, sy, 10, 0, Math.PI * 2); ctx.fill();
        }
        ctx.fillStyle = isAct ? "#b45309" : "#ffffff";
        ctx.strokeStyle = isAct ? "#78350f" : "#3730a3";
        ctx.lineWidth = isAct ? 2.4 : 2.0;
        ctx.beginPath(); ctx.arc(sx, sy, isAct ? 5.6 : 4.6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

        if (S.showLabels) {
          _polDrawPillLabel(ctx, _polFmtSciSigned(c.metrics.primaryVal, Math.min(2, meta.dec)), sx, sy - 8, {
            font: `700 ${Math.max(10.5, st.legendSize - 0.5)}px ${st.fontFamily}`,
            fontPx: Math.max(10.5, st.legendSize - 0.5),
            color: "#1e293b",
            align: "center",
            valign: "bottom",
            padX: 3.5,
            padY: 1.5
          });
        }
      });
      ctx.restore();

      // Fit & Dielectric Response Callout Box (auto-avoids curves on zoom/pan!)
      ctx.save();
      if (S.showFit && (sum.primaryFit || sum.alphaD_VA !== null)) {
        const lines = [];
        if (sum.primaryFit) {
          lines.push(`P_{0} = ${_polFmtSciSigned(sum.p0Primary, Math.min(3, meta.dec))} ${meta.unit}  (R^{2} = ${sum.r2Primary.toFixed(4)})`);
          lines.push(`d(${meta.sci})/dX = ${_polFmtSciSigned(sum.primaryFit.coeffs[1], 3)}`);
        }
        if (sum.alphaD_VA !== null) {
          lines.push(`α = ${sum.alphaD_VA.toFixed(3)} D/(V/Å) (${sum.alphaVolA3.toFixed(2)} Å^{3})`);
        }
        if (sum.chi2dA !== null) {
          const epsSci = sum.epsLabel === "ε_⊥" ? "ε_{⊥}" : "ε_{∥}";
          const epsStr = sum.epsEff !== null ? `  •  ${epsSci} = ${sum.epsEff.toFixed(2)}` : "";
          lines.push(`χ_{2D} = ${sum.chi2dA.toFixed(2)} Å${epsStr}`);
        }
        if (S.showDecomp) lines.push("Blue dashed: ΔP_{el} • Amber dotted: ΔP_{ion}");
        const boxFontPx = Math.max(10.5, st.legendSize);
        ctx.font = `${boxFontPx}px ${st.fontFamily}`;
        const boxW = Math.min(gA.pw - 18, Math.max(...lines.map(l => _polMeasureSci(ctx, l))) + 18);
        const lineH = boxFontPx + 6;
        const boxH = lines.length * lineH + 10;
        const posA = window.PlotLegendPlacer
          ? PlotLegendPlacer.findBestPos(gA.px, gA.py, gA.pw, gA.ph, boxW, boxH, sweepAPts, { prefer: "tl", pad: 8 })
          : { x: gA.px + 10, y: gA.py + 10 };
        const bx = posA.x, by = posA.y;
        ctx.fillStyle = "rgba(255, 255, 255, 0.94)";
        ctx.strokeStyle = "#cbd5e1";
        ctx.lineWidth = 1.0;
        ctx.fillRect(bx, by, boxW, boxH);
        ctx.strokeRect(bx, by, boxW, boxH);
        ctx.fillStyle = st.inkColor;
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        lines.forEach((l, li) => _polDrawSci(ctx, l, bx + 9, by + 6 + (li + 0.5) * lineH));
      }
      ctx.restore();
      S.panelGeoms.push({ id: "SWEEP_P", ...gA, cases: enabledSorted });

      // PANEL (b): Relative Energy ΔE_cor(X) (meV) & Dipole Step ΔΦ(X) (eV)
      const eCases = enabledSorted.filter(c => c.metrics.eCorEv !== null);
      const hasE = eCases.length >= 2 && sum.eRef !== null;
      const yB_vals = hasE
        ? eCases.map(c => (c.metrics.eCorEv - sum.eRef) * 1000.0)
        : enabledSorted.map(c => c.metrics.dPhiBerryEv);
      const yBMin = Math.min(...yB_vals), yBMax = Math.max(...yB_vals);
      const yBPad = Math.max(0.5, (yBMax - yBMin) * 0.18);
      const gB = _polDrawBoxAxes(
        ctx, halfW + 70, 44, width - halfW - 138, height - 100,
        xMin - xPad, xMax + xPad, yBMin - yBPad, yBMax + yBPad,
        xUnitLbl, hasE ? "Relative Energy ΔE_{cor} (meV)" : "Helmholtz Step ΔΦ (eV)",
        hasE ? "(b) Stark Energy ΔE_{cor} & Helmholtz ΔΦ" : "(b) Helmholtz Potential Step ΔΦ(X)",
        st, { zeroXLine: true, rightAxis: hasE, vp: vpB }
      );

      ctx.save();
      _polClipPlotBox(ctx, gB);
      const bCases = hasE ? eCases : enabledSorted;
      const sweepBPts = [];
      const polyB1 = [];
      ctx.strokeStyle = "#0f766e";
      ctx.lineWidth = st.lineWidth;
      ctx.beginPath();
      bCases.forEach((c, idx) => {
        const yv = hasE ? (c.metrics.eCorEv - sum.eRef) * 1000.0 : c.metrics.dPhiBerryEv;
        const sx = gB.toX(c.paramVal), sy = gB.toY(yv);
        polyB1.push([sx, sy]);
        if (idx === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
      });
      ctx.stroke();
      if (window.PlotLegendPlacer) PlotLegendPlacer.samplePolyline(polyB1, gB.px, gB.py, gB.pw, gB.ph, sweepBPts, 9);
      bCases.forEach(c => {
        const yv = hasE ? (c.metrics.eCorEv - sum.eRef) * 1000.0 : c.metrics.dPhiBerryEv;
        const sx = gB.toX(c.paramVal), sy = gB.toY(yv);
        const isAct = c === activeCase;
        ctx.fillStyle = isAct ? "#b45309" : "#0f766e";
        ctx.beginPath(); ctx.arc(sx, sy, isAct ? 5.4 : 4.2, 0, Math.PI * 2); ctx.fill();
      });

      let rightAxisMeta = null;
      if (hasE) {
        const phiVals = enabledSorted.map(c => c.metrics.dPhiEspEv !== null ? c.metrics.dPhiEspEv : c.metrics.dPhiBerryEv).filter(Number.isFinite);
        if (phiVals.length >= 2) {
          const pLo = Math.min(...phiVals), pHi = Math.max(...phiVals);
          const pPad = Math.max(0.05, (pHi - pLo) * 0.18);
          const [rLo, rHi] = (typeof PlotViewportEngine !== "undefined")
            ? PlotViewportEngine.applyRange(pLo - pPad, pHi + pPad, vpB, "y")
            : [pLo - pPad, pHi + pPad];
          const toYR = (v) => gB.py + gB.ph - ((v - rLo) / Math.max(1e-9, rHi - rLo)) * gB.ph;
          const polyB2 = [];
          ctx.strokeStyle = "#b45309";
          ctx.lineWidth = Math.max(1.6, st.lineWidth * 0.95);
          ctx.setLineDash([6, 3]);
          ctx.beginPath();
          enabledSorted.forEach((c, idx) => {
            const pv = c.metrics.dPhiEspEv !== null ? c.metrics.dPhiEspEv : c.metrics.dPhiBerryEv;
            const sx = gB.toX(c.paramVal), sy = toYR(pv);
            polyB2.push([sx, sy]);
            if (idx === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
          });
          ctx.stroke();
          ctx.setLineDash([]);
          if (window.PlotLegendPlacer) PlotLegendPlacer.samplePolyline(polyB2, gB.px, gB.py, gB.pw, gB.ph, sweepBPts, 9);
          enabledSorted.forEach(c => {
            const pv = c.metrics.dPhiEspEv !== null ? c.metrics.dPhiEspEv : c.metrics.dPhiBerryEv;
            const sx = gB.toX(c.paramVal), sy = toYR(pv);
            ctx.fillStyle = "#ffffff"; ctx.strokeStyle = "#b45309"; ctx.lineWidth = 1.8;
            ctx.fillRect(sx - 3.5, sy - 3.5, 7, 7); ctx.strokeRect(sx - 3.5, sy - 3.5, 7, 7);
          });
          rightAxisMeta = { rLo, rHi, toYR };
        }
      }
      ctx.restore();
      if (rightAxisMeta) {
        ctx.save();
        const dualLeg = [
          { col: "#0f766e", dash: [], txt: "ΔE_{cor} (Left)" },
          { col: "#b45309", dash: [5, 2], txt: "Helmholtz ΔΦ (Right)" }
        ];
        const lPx = Math.max(9.8, st.legendSize - 0.6);
        ctx.font = `700 ${lPx}px ${st.fontFamily}`;
        const bw = Math.min(gB.pw - 16, Math.max(...dualLeg.map(l => _polMeasureSci(ctx, l.txt))) + 30);
        const rowH = lPx + 5;
        const bh = dualLeg.length * rowH + 8;
        const posB = window.PlotLegendPlacer
          ? PlotLegendPlacer.findBestPos(gB.px, gB.py, gB.pw, gB.ph, bw, bh, sweepBPts, { prefer: "tl", pad: 7 })
          : { x: gB.px + 8, y: gB.py + 8 };
        ctx.fillStyle = "rgba(255,255,255,0.94)"; ctx.strokeStyle = "#cbd5e1"; ctx.lineWidth = 0.9;
        ctx.fillRect(posB.x, posB.y, bw, bh); ctx.strokeRect(posB.x, posB.y, bw, bh);
        ctx.textAlign = "left"; ctx.textBaseline = "middle";
        dualLeg.forEach((l, li) => {
          const yr = posB.y + 4 + (li + 0.5) * rowH;
          ctx.strokeStyle = l.col; ctx.lineWidth = 2.0; ctx.setLineDash(l.dash);
          ctx.beginPath(); ctx.moveTo(posB.x + 7, yr); ctx.lineTo(posB.x + 20, yr); ctx.stroke(); ctx.setLineDash([]);
          ctx.fillStyle = st.inkColor; _polDrawSci(ctx, l.txt, posB.x + 25, yr);
        });
        ctx.restore();
      }

      if (rightAxisMeta) {
        const { rLo, rHi, toYR } = rightAxisMeta;
        ctx.save();
        const rTk = _polNiceTicks(rLo, rHi, 5);
        ctx.fillStyle = "#b45309";
        ctx.strokeStyle = "#b45309";
        ctx.font = `${st.tickSize}px ${st.fontFamily}`;
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        for (const rv of rTk.ticks) {
          const gy = toYR(rv);
          if (gy < gB.py || gy > gB.py + gB.ph) continue;
          if (st.tickDir !== "none") {
            ctx.beginPath(); ctx.moveTo(gB.px + gB.pw, gy); ctx.lineTo(gB.px + gB.pw - 5, gy); ctx.stroke();
          }
          ctx.fillText(_polFmtTick(rv, rTk.step), gB.px + gB.pw + 6, gy);
        }
        ctx.save();
        ctx.translate(gB.px + gB.pw + 50, gB.py + gB.ph * 0.5);
        ctx.rotate(Math.PI / 2);
        ctx.font = `${st.boldAxes ? "700 " : ""}${st.axisLabelSize}px ${st.fontFamily}`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        _polDrawSci(ctx, "Helmholtz ΔΦ (eV)", 0, 0);
        ctx.restore();
        ctx.restore();
      }
      S.panelGeoms.push({ id: "SWEEP_E", ...gB, cases: enabledSorted, hasE });
    }
  } else if (S.activeView === "charges_forces") {
    const atomLabels = activeCase.metrics.atomRows.map(a => a.label);
    const palette = ["#2563eb", "#7c3aed", "#d97706", "#059669", "#dc2626", "#0891b2", "#db2777", "#4f46e5"];
    if (enabledSorted.length < 2 || sum.distinctX < 2) {
      const gA = _polDrawSlabProfilePanel(ctx, 0, 0, halfW, height, activeCase, st, "(a)", vpA);
      const fVals = activeCase.metrics.atomRows.map(a => a.fz || 0);
      const fMax = Math.max(0.01, ...fVals.map(Math.abs)) * 1.38;
      const gB = _polDrawBoxAxes(
        ctx, halfW + 72, 44, width - halfW - 96, height - 100,
        -0.6, Math.max(0.6, atomLabels.length - 0.4), -fMax, fMax,
        "Atomic Site", "Force F_{z} (eV/Å)",
        `(b) Out-of-Plane Forces F_{z} (${_polShortName(activeCase.name, 18)})`, st, { hideXTicks: true, vp: vpB, zoomX: false }
      );
      const y0F = gB.toY(0);
      const fPills = [];
      ctx.save();
      _polClipPlotBox(ctx, gB);
      activeCase.metrics.atomRows.forEach((a, i) => {
        const cx = gB.toX(i), fv = a.fz || 0, yv = gB.toY(fv);
        const bh = Math.max(3, Math.abs(yv - y0F));
        const top = fv >= 0 ? (y0F - bh) : y0F;
        ctx.fillStyle = fv >= 0 ? "#dc2626" : "#2563eb";
        ctx.fillRect(cx - 18, top, 36, bh);
        ctx.strokeStyle = fv >= 0 ? "#991b1b" : "#1e3a8a";
        ctx.lineWidth = 1.0;
        ctx.strokeRect(cx - 18, top, 36, bh);
        fPills.push({ text: _polFmtSciSigned(fv, 4), x: cx, y: fv >= 0 ? (top - 5) : (top + bh + 5), valign: fv >= 0 ? "bottom" : "top", color: fv >= 0 ? "#991b1b" : "#1e3a8a" });
      });
      fPills.forEach(p => {
        _polDrawPillLabel(ctx, p.text, p.x, p.y, {
          font: `700 ${Math.max(11, st.legendSize)}px ${st.fontFamily}`,
          fontPx: Math.max(11, st.legendSize),
          color: p.color,
          border: "rgba(148, 163, 184, 0.4)",
          align: "center",
          valign: p.valign,
          minX: gB.px + 4,
          maxX: gB.px + gB.pw - 4
        });
      });
      ctx.restore();
      activeCase.metrics.atomRows.forEach((a, i) => {
        const cx = gB.toX(i);
        ctx.fillStyle = st.inkColor;
        ctx.font = `700 ${st.tickSize}px ${st.fontFamily}`;
        ctx.textAlign = "center";
        ctx.textBaseline = "top";
        ctx.fillText(a.label, cx, gB.py + gB.ph + 7);
      });
      S.panelGeoms.push(gA, gB);
    } else {
      const xs = enabledSorted.map(c => c.paramVal);
      const xMin = Math.min(...xs), xMax = Math.max(...xs);
      const xPad = Math.max(0.05, (xMax - xMin) * 0.10);

      const qAll = [];
      enabledSorted.forEach(c => c.metrics.atomRows.forEach(a => {
        if (a.hirshfeldQ !== null) qAll.push(a.hirshfeldQ);
        else if (a.mullikenQ !== null) qAll.push(a.mullikenQ);
      }));
      const qLo = qAll.length ? Math.min(...qAll) : -0.5, qHi = qAll.length ? Math.max(...qAll) : 0.5;
      const qPad = Math.max(0.05, (qHi - qLo) * 0.18);
      const useHirsh = enabledSorted.some(c => c.metrics.atomRows.some(a => a.hirshfeldQ !== null));
      const gA = _polDrawBoxAxes(
        ctx, 76, 44, halfW - 100, height - 100,
        xMin - xPad, xMax + xPad, qLo - qPad, qHi + qPad,
        xUnitLbl, `${useHirsh ? "Hirshfeld" : "Mulliken"} Charge q (e)`,
        `(a) Atomic Charge Redistribution q(X)`, st, { zeroXLine: true, vp: vpA }
      );
      ctx.save();
      _polClipPlotBox(ctx, gA);
      const qPts = [];
      const qLabels = atomLabels.slice(0, 8);
      qLabels.forEach((lbl, idx) => {
        const col = palette[idx % palette.length];
        const poly = [];
        ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = st.lineWidth;
        ctx.beginPath();
        let started = false;
        enabledSorted.forEach(c => {
          const at = c.metrics.atomRows.find(a => a.label === lbl);
          const q = at ? (useHirsh ? at.hirshfeldQ : at.mullikenQ) : null;
          if (q === null) return;
          const sx = gA.toX(c.paramVal), sy = gA.toY(q);
          poly.push([sx, sy]);
          if (!started) { ctx.moveTo(sx, sy); started = true; } else ctx.lineTo(sx, sy);
        });
        ctx.stroke();
        if (window.PlotLegendPlacer) PlotLegendPlacer.samplePolyline(poly, gA.px, gA.py, gA.pw, gA.ph, qPts, 9);
        enabledSorted.forEach(c => {
          const at = c.metrics.atomRows.find(a => a.label === lbl);
          const q = at ? (useHirsh ? at.hirshfeldQ : at.mullikenQ) : null;
          if (q === null) return;
          ctx.beginPath(); ctx.arc(gA.toX(c.paramVal), gA.toY(q), 3.8, 0, Math.PI * 2); ctx.fill();
        });
      });
      ctx.restore();
      if (qLabels.length) {
        ctx.save();
        const qLegPx = Math.max(10, st.legendSize - 0.5);
        ctx.font = `700 ${qLegPx}px ${st.fontFamily}`;
        ctx.textAlign = "left"; ctx.textBaseline = "middle";
        const horizW = qLabels.reduce((acc, lbl) => acc + ctx.measureText(lbl).width + 24, 12);
        const useRow = horizW <= gA.pw - 18;
        const bwQ = useRow ? horizW : Math.min(gA.pw - 18, Math.max(...qLabels.map(l => ctx.measureText(l).width)) + 30);
        const rowHQ = qLegPx + 5;
        const bhQ = useRow ? 22 : (qLabels.length * rowHQ + 8);
        const posQ = window.PlotLegendPlacer
          ? PlotLegendPlacer.findBestPos(gA.px, gA.py, gA.pw, gA.ph, bwQ, bhQ, qPts, { prefer: "tl", pad: 7 })
          : { x: gA.px + 7, y: gA.py + 7 };
        ctx.fillStyle = "rgba(255,255,255,0.94)"; ctx.strokeStyle = "#cbd5e1"; ctx.lineWidth = 0.9;
        ctx.fillRect(posQ.x, posQ.y, bwQ, bhQ); ctx.strokeRect(posQ.x, posQ.y, bwQ, bhQ);
        if (useRow) {
          let lx = posQ.x + 8;
          const ly = posQ.y + bhQ * 0.5;
          qLabels.forEach((lbl, idx) => {
            ctx.fillStyle = palette[idx % palette.length]; ctx.fillRect(lx, ly - 2, 11, 4);
            ctx.fillStyle = st.inkColor; ctx.fillText(lbl, lx + 14, ly);
            lx += ctx.measureText(lbl).width + 24;
          });
        } else {
          qLabels.forEach((lbl, idx) => {
            const yr = posQ.y + 4 + (idx + 0.5) * rowHQ;
            ctx.fillStyle = palette[idx % palette.length]; ctx.fillRect(posQ.x + 7, yr - 2, 11, 4);
            ctx.fillStyle = st.inkColor; ctx.fillText(lbl, posQ.x + 22, yr);
          });
        }
        ctx.restore();
      }
      S.panelGeoms.push({ id: "SWEEP_Q", ...gA, cases: enabledSorted });

      const fAll = [];
      enabledSorted.forEach(c => c.metrics.atomRows.forEach(a => { if (a.fz !== null) fAll.push(a.fz); }));
      const fLo = fAll.length ? Math.min(...fAll) : -0.5, fHi = fAll.length ? Math.max(...fAll) : 0.5;
      const fPad = Math.max(0.02, (fHi - fLo) * 0.18);
      const gB = _polDrawBoxAxes(
        ctx, halfW + 70, 44, width - halfW - 94, height - 100,
        xMin - xPad, xMax + xPad, fLo - fPad, fHi + fPad,
        xUnitLbl, "Atomic Force F_{z} (eV/Å)",
        `(b) Forces F_{z}(X) & Dynamic Born Z*_{zz} = dF_{z}/dE_{z}`, st, { zeroXLine: true, vp: vpB }
      );
      ctx.save();
      _polClipPlotBox(ctx, gB);
      const fPts = [];
      atomLabels.slice(0, 8).forEach((lbl, idx) => {
        const col = palette[idx % palette.length];
        const poly = [];
        ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = st.lineWidth;
        ctx.beginPath();
        let started = false;
        enabledSorted.forEach(c => {
          const at = c.metrics.atomRows.find(a => a.label === lbl);
          if (!at || at.fz === null) return;
          const sx = gB.toX(c.paramVal), sy = gB.toY(at.fz);
          poly.push([sx, sy]);
          if (!started) { ctx.moveTo(sx, sy); started = true; } else ctx.lineTo(sx, sy);
        });
        ctx.stroke();
        if (window.PlotLegendPlacer) PlotLegendPlacer.samplePolyline(poly, gB.px, gB.py, gB.pw, gB.ph, fPts, 9);
        enabledSorted.forEach(c => {
          const at = c.metrics.atomRows.find(a => a.label === lbl);
          if (!at || at.fz === null) return;
          ctx.beginPath(); ctx.arc(gB.toX(c.paramVal), gB.toY(at.fz), 3.8, 0, Math.PI * 2); ctx.fill();
        });
      });
      ctx.restore();
      if (sum.bornZStarEst?.length) {
        const zLines = sum.bornZStarEst.slice(0, 6).map(z => `${z.label}: Z*_{zz} = ${_polFmtSciSigned(z.zStarZZ, 2)} e`);
        const zPx = Math.max(10.5, st.legendSize);
        ctx.font = `700 ${zPx}px ${st.fontFamily}`;
        const bw = Math.min(gB.pw - 16, Math.max(...zLines.map(l => _polMeasureSci(ctx, l))) + 18);
        const lineH = zPx + 5;
        const bh = zLines.length * lineH + 10;
        const posF = window.PlotLegendPlacer
          ? PlotLegendPlacer.findBestPos(gB.px, gB.py, gB.pw, gB.ph, bw, bh, fPts, { prefer: "tl", pad: 7 })
          : { x: gB.px + 10, y: gB.py + 10 };
        ctx.fillStyle = "rgba(255,255,255,0.94)";
        ctx.strokeStyle = "#cbd5e1";
        ctx.fillRect(posF.x, posF.y, bw, bh);
        ctx.strokeRect(posF.x, posF.y, bw, bh);
        ctx.textAlign = "left"; ctx.textBaseline = "middle";
        zLines.forEach((l, i) => {
          ctx.fillStyle = palette[i % palette.length];
          _polDrawSci(ctx, l, posF.x + 9, posF.y + 5 + (i + 0.5) * lineH - 4);
        });
      }
      S.panelGeoms.push({ id: "SWEEP_F", ...gB, cases: enabledSorted });
    }
  } else if (S.activeView === "fe_switching") {
    // View 5: Ferroelectric Double-Well Switching, LGD Fit & Spontaneous Polarization Vector Breakdown
    const fe = sum.feSwitching;
    if (fe?.detected && fe.pathPoints?.length >= 3) {
      // PANEL (a): Double-Well Potential Energy ΔE(P) + LGD Free-Energy Fit + Switching Barrier Arrows
      const pts = fe.pathPoints.filter(pt => Number.isFinite(pt.pPrimary) && Number.isFinite(pt.relE_meV));
      const pVals = pts.map(pt => pt.pPrimary);
      const eVals = pts.map(pt => pt.relE_meV);
      const pMin = Math.min(...pVals), pMax = Math.max(...pVals);
      const pPad = Math.max(0.2, (pMax - pMin) * 0.14);
      const eMax = Math.max(5.0, Math.max(...eVals) * 1.46);
      const gA = _polDrawBoxAxes(
        ctx, 76, 44, halfW - 98, height - 100,
        pMin - pPad, pMax + pPad, -eMax * 0.06, eMax,
        `Spontaneous Polarization ${meta.sci} (${meta.unit})`,
        "Relative Energy ΔE (meV/f.u.)",
        "(a) Ferroelectric Double-Well Potential & LGD Fit",
        st, { zeroXLine: true, vp: vpA }
      );

      ctx.save();
      _polClipPlotBox(ctx, gA);
      const dwPts = [];
      const dwObs = [];
      // Smooth LGD fit curve (crimson/amber)
      if (fe.lgd) {
        const poly = [];
        ctx.strokeStyle = "#b45309";
        ctx.lineWidth = Math.max(2.0, st.lineWidth + 0.3);
        ctx.beginPath();
        const nSteps = 140;
        for (let i = 0; i <= nSteps; i++) {
          const pv = pMin + (pMax - pMin) * (i / nSteps);
          const ev = fe.lgd.evalMev(pv);
          const sx = gA.toX(pv), sy = gA.toY(ev);
          poly.push([sx, sy]);
          if (i === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
        }
        ctx.stroke();
        if (window.PlotLegendPlacer) PlotLegendPlacer.samplePolyline(poly, gA.px, gA.py, gA.pw, gA.ph, dwPts, 9);
      } else {
        const poly = [];
        ctx.strokeStyle = "#b45309";
        ctx.lineWidth = st.lineWidth;
        ctx.beginPath();
        pts.forEach((pt, i) => {
          const sx = gA.toX(pt.pPrimary), sy = gA.toY(pt.relE_meV);
          poly.push([sx, sy]);
          if (i === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
        });
        ctx.stroke();
        if (window.PlotLegendPlacer) PlotLegendPlacer.samplePolyline(poly, gA.px, gA.py, gA.pw, gA.ph, dwPts, 9);
      }

      // Draw vertical switching barrier double-arrow at transition state (PE saddle)
      const ptTS = fe.pathPoints[fe.tsIdx];
      const ptR = fe.pathPoints[fe.rightIdx];
      const ptL = fe.pathPoints[fe.leftIdx];
      if (ptTS && ptR) {
        const sxTS = gA.toX(ptTS.pPrimary);
        const syTop = gA.toY(ptTS.relE_meV);
        const syBot = gA.toY(Math.min(ptL.relE_meV, ptR.relE_meV));
        // Dashed baseline across wells
        ctx.strokeStyle = "#94a3b8";
        ctx.lineWidth = 1.0;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.moveTo(gA.toX(ptL.pPrimary), syBot);
        ctx.lineTo(gA.toX(ptR.pPrimary), syBot);
        ctx.stroke();
        ctx.setLineDash([]);
        // Vertical barrier arrow
        ctx.strokeStyle = "#dc2626";
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(sxTS, syBot - 3);
        ctx.lineTo(sxTS, syTop + 3);
        ctx.stroke();
        if (window.PlotLegendPlacer) PlotLegendPlacer.samplePolyline([[sxTS, syTop], [sxTS, syBot]], gA.px, gA.py, gA.pw, gA.ph, dwPts, 9);
        // Arrowheads
        ctx.fillStyle = "#dc2626";
        ctx.beginPath(); ctx.moveTo(sxTS, syTop + 1); ctx.lineTo(sxTS - 4, syTop + 8); ctx.lineTo(sxTS + 4, syTop + 8); ctx.closePath(); ctx.fill();
        ctx.beginPath(); ctx.moveTo(sxTS, syBot - 1); ctx.lineTo(sxTS - 4, syBot - 8); ctx.lineTo(sxTS + 4, syBot - 8); ctx.closePath(); ctx.fill();
        const syEbLbl = Math.max(gA.py + 22, Math.min(gA.py + gA.ph - 22, 0.5 * (syTop + syBot)));
        _polDrawPillLabel(ctx, `E_{b} = ${fe.ebAvgMev.toFixed(1)} meV/f.u.`, sxTS, syEbLbl, {
          font: `700 ${Math.max(10.5, st.legendSize)}px ${st.fontFamily}`,
          fontPx: Math.max(10.5, st.legendSize),
          color: "#991b1b",
          border: "#fca5a5",
          align: "center",
          valign: "middle",
          minX: gA.px + 6,
          maxX: gA.px + gA.pw - 6
        });
        dwObs.push({ x: Math.max(gA.px + 6, Math.min(gA.px + gA.pw - 134, sxTS - 64)), y: syEbLbl - 12, w: 128, h: 24 });
      }

      // Data markers (highlight PE saddle + active case)
      pts.forEach(pt => {
        const sx = gA.toX(pt.pPrimary), sy = gA.toY(pt.relE_meV);
        const isAct = pt.caseObj === activeCase;
        const isTS = pt.idxInSorted === fe.tsIdx;
        if (isAct) {
          ctx.fillStyle = "rgba(180, 83, 9, 0.22)";
          ctx.beginPath(); ctx.arc(sx, sy, 10, 0, Math.PI * 2); ctx.fill();
        }
        ctx.fillStyle = isAct ? "#b45309" : (isTS ? "#dc2626" : "#ffffff");
        ctx.strokeStyle = isAct ? "#78350f" : (isTS ? "#7f1d1d" : "#4f46e5");
        ctx.lineWidth = isAct ? 2.4 : 2.0;
        ctx.beginPath(); ctx.arc(sx, sy, isAct ? 5.6 : (isTS ? 5.0 : 4.3), 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      });

      // PE Saddle pill placed cleanly to the right of peak
      if (ptTS) {
        const sxTS = gA.toX(ptTS.pPrimary), syTS = gA.toY(ptTS.relE_meV);
        dwObs.push({ x: sxTS + 6, y: syTS - 22, w: 112, h: 22 });
        _polDrawPillLabel(ctx, `PE Saddle (${fe.cTS.metrics.symmetry.pointGroup})`, sxTS + 10, syTS - 4, {
          font: `700 ${Math.max(10, st.legendSize - 0.5)}px ${st.fontFamily}`,
          fontPx: Math.max(10, st.legendSize - 0.5),
          color: "#991b1b",
          align: "left", valign: "bottom", minX: gA.px + 6, maxX: gA.px + gA.pw - 6
        });
      }

      // LGD diagnostics box (auto-avoids double-well curve & saddle labels on zoom/pan!)
      ctx.restore();
      ctx.save();
      const lgdLines = [
        `E_{b} = ${fe.ebAvgMev.toFixed(1)} meV/f.u. (${fe.ebPerAtomMev.toFixed(1)} meV/at)`,
        `ΔP_{s} = ${fe.deltaPs_primary.toFixed(2)} ${meta.unit}  •  s = ${fe.totalPathDistA.toFixed(2)} Å`
      ];
      if (fe.lgd) {
        lgdLines.push(`E_{c}^{LGD} = ${fe.lgd.ecMVcm.toFixed(2)} MV/cm  (R^{2} = ${fe.lgd.r2.toFixed(4)})`);
      }
      const boxPx = Math.max(10, st.legendSize - 0.5);
      ctx.font = `${boxPx}px ${st.fontFamily}`;
      const bw = Math.min(gA.pw - 18, Math.max(...lgdLines.map(l => _polMeasureSci(ctx, l))) + 16);
      const lH = boxPx + 5;
      const bh = lgdLines.length * lH + 8;
      const dwPos = window.PlotLegendPlacer
        ? PlotLegendPlacer.findBestPos(gA.px, gA.py, gA.pw, gA.ph, bw, bh, dwPts, { prefer: "tl", pad: 7, obstacles: dwObs })
        : { x: gA.px + 8, y: gA.py + 8 };
      ctx.fillStyle = "rgba(255, 255, 255, 0.94)";
      ctx.strokeStyle = "#cbd5e1";
      ctx.lineWidth = 1.0;
      ctx.fillRect(dwPos.x, dwPos.y, bw, bh);
      ctx.strokeRect(dwPos.x, dwPos.y, bw, bh);
      ctx.fillStyle = st.inkColor;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      lgdLines.forEach((l, li) => _polDrawSci(ctx, l, dwPos.x + 8, dwPos.y + 4 + (li + 0.5) * lH - 3));
      ctx.restore();
      S.panelGeoms.push({ id: "FE_DOUBLEWELL", ...gA, cases: fe.pathPoints.map(pt => pt.caseObj), isPcoord: true });

      // PANEL (b): Switching Pathway P(λ) + Electronic/Ionic Decomposition & P_∥ vs P_⊥ Inset
      const xVals = fe.pathPoints.map(pt => pt.x);
      const xLo = Math.min(...xVals), xHi = Math.max(...xVals);
      const xP = Math.max(0.05, (xHi - xLo) * 0.10);
      const yPool = [];
      fe.pathPoints.forEach(pt => {
        if (Number.isFinite(pt.pPrimary)) yPool.push(pt.pPrimary);
        if (Number.isFinite(pt.dElPrimary)) yPool.push(pt.dElPrimary);
        if (Number.isFinite(pt.dIonPrimary)) yPool.push(pt.dIonPrimary);
      });
      const yLo = yPool.length ? Math.min(...yPool) : -10;
      const yHi = yPool.length ? Math.max(...yPool) : 10;
      const yP = Math.max(0.5, (yHi - yLo) * 0.18);
      const gB = _polDrawBoxAxes(
        ctx, halfW + 70, 44, width - halfW - 94, height - 100,
        xLo - xP, xHi + xP, yLo - yP, yHi + yP,
        xUnitLbl, `${meta.sci} (${meta.unit})`,
        `(b) Switching Pathway P(λ) & Electronic / Ionic Share`,
        st, { zeroXLine: true, vp: vpB }
      );

      ctx.save();
      _polClipPlotBox(ctx, gB);
      const pathPtsB = [];
      const drawPathCurve = (getter, col, dash, lw) => {
        const poly = [];
        ctx.strokeStyle = col;
        ctx.lineWidth = lw;
        ctx.setLineDash(dash);
        ctx.beginPath();
        let started = false;
        fe.pathPoints.forEach(pt => {
          const yv = getter(pt);
          if (!Number.isFinite(yv)) return;
          const sx = gB.toX(pt.x), sy = gB.toY(yv);
          poly.push([sx, sy]);
          if (!started) { ctx.moveTo(sx, sy); started = true; } else ctx.lineTo(sx, sy);
        });
        ctx.stroke();
        ctx.setLineDash([]);
        if (window.PlotLegendPlacer) PlotLegendPlacer.samplePolyline(poly, gB.px, gB.py, gB.pw, gB.ph, pathPtsB, 9);
      };
      drawPathCurve(pt => pt.dIonPrimary, "#d97706", [5, 3], Math.max(1.5, st.lineWidth * 0.9));
      drawPathCurve(pt => pt.dElPrimary, "#2563eb", [3, 3], Math.max(1.5, st.lineWidth * 0.9));
      drawPathCurve(pt => pt.pPrimary, "#059669", [], Math.max(2.0, st.lineWidth + 0.3));

      fe.pathPoints.forEach(pt => {
        const sx = gB.toX(pt.x), sy = gB.toY(pt.pPrimary);
        const isAct = pt.caseObj === activeCase;
        ctx.fillStyle = isAct ? "#b45309" : "#059669";
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.arc(sx, sy, isAct ? 5.5 : 4.0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      });

      // Legend + Active In-Plane vs Out-of-Plane + Ionic/Electronic Share Summary Box (auto-avoids curves!)
      ctx.restore();
      ctx.save();
      const actM = activeCase.metrics;
      const legLines = [
        { col: "#059669", txt: `Total ΔP (${meta.unit})` },
        { col: "#d97706", txt: `Ionic ΔP_{ion}${Number.isFinite(actM.ionSharePct) ? ` (${actM.ionSharePct.toFixed(0)}%)` : ""}` },
        { col: "#2563eb", txt: `Electronic ΔP_{el}${Number.isFinite(actM.elSharePct) ? ` (${actM.elSharePct.toFixed(0)}%)` : ""}` }
      ];
      const legPx = Math.max(10, st.legendSize - 0.5);
      ctx.font = `700 ${legPx}px ${st.fontFamily}`;
      const lwB = Math.min(gB.pw - 18, Math.max(...legLines.map(l => _polMeasureSci(ctx, l.txt))) + 32);
      const lhB = legPx + 5;
      const bhB = legLines.length * lhB + 8;
      const posB = window.PlotLegendPlacer
        ? PlotLegendPlacer.findBestPos(gB.px, gB.py, gB.pw, gB.ph, lwB, bhB, pathPtsB, { prefer: "tl", pad: 7 })
        : { x: gB.px + 8, y: gB.py + 8 };
      ctx.fillStyle = "rgba(255,255,255,0.94)";
      ctx.strokeStyle = "#cbd5e1";
      ctx.lineWidth = 1.0;
      ctx.fillRect(posB.x, posB.y, lwB, bhB);
      ctx.strokeRect(posB.x, posB.y, lwB, bhB);
      ctx.textAlign = "left"; ctx.textBaseline = "middle";
      legLines.forEach((l, li) => {
        const yRow = posB.y + 4 + (li + 0.5) * lhB - 3;
        ctx.fillStyle = l.col;
        ctx.fillRect(posB.x + 7, yRow - 2, 11, 4);
        ctx.fillStyle = st.inkColor;
        _polDrawSci(ctx, l.txt, posB.x + 22, yRow);
      });

      // In-plane vs Out-of-plane pill badge (auto-avoids curves & legend!)
      if (Number.isFinite(actM.pInPlane2d) && Number.isFinite(actM.pOutPlane2d)) {
        const ipTxt = `P_{∥} = ${actM.pInPlane2d.toFixed(2)} • P_{⊥} = ${_polFmtSciSigned(actM.pOutPlane2d, 2)} pC/m  (θ = ${actM.tiltDeg.toFixed(1)}°)`;
        const ipPx = Math.max(10, st.legendSize - 0.5);
        ctx.font = `700 ${ipPx}px ${st.fontFamily}`;
        const ipW = Math.min(gB.pw - 14, _polMeasureSci(ctx, ipTxt) + 14);
        const ipH = ipPx + 10;
        const ipPos = window.PlotLegendPlacer
          ? PlotLegendPlacer.findBestPos(gB.px, gB.py, gB.pw, gB.ph, ipW, ipH, pathPtsB, { prefer: "br", pad: 7, obstacles: [{ x: posB.x, y: posB.y, w: lwB, h: bhB }] })
          : { x: gB.px + gB.pw - ipW - 8, y: gB.py + gB.ph - ipH - 8 };
        _polDrawPillLabel(ctx, ipTxt, ipPos.x + ipW * 0.5, ipPos.y + ipH * 0.5, {
          font: `700 ${ipPx}px ${st.fontFamily}`,
          fontPx: ipPx,
          color: "#0f172a",
          border: "#cbd5e1",
          align: "center",
          valign: "middle",
          minX: gB.px + 6,
          maxX: gB.px + gB.pw - 6
        });
      }
      ctx.restore();
      S.panelGeoms.push({ id: "FE_PATH_P", ...gB, cases: fe.pathPoints.map(pt => pt.caseObj) });
    } else if (fe?.mode === "field_landscape" && fe.landscapePoints?.length >= 2) {
      // Scenario B: Multi-Case Energy–Polarization Landscape ΔE(P) & Polarization Reversal P(X)
      const pts = fe.landscapePoints;
      const epPts = pts.filter(pt => Number.isFinite(pt.pPrimary) && Number.isFinite(pt.relE_meV));
      const xAxisLblB = fe.useIndexCoord ? "Case Index" : xUnitLbl;

      if (epPts.length >= 2) {
        const pVals = epPts.map(pt => pt.pPrimary);
        const eVals = epPts.map(pt => pt.relE_meV);
        const pMin = Math.min(...pVals), pMax = Math.max(...pVals);
        const pPad = Math.max(0.2, (pMax - pMin) * 0.16);
        const eMin = Math.min(...eVals), eMax = Math.max(...eVals);
        const eSpan = Math.max(0.5, eMax - eMin);
        const gA = _polDrawBoxAxes(
          ctx, 76, 44, halfW - 98, height - 100,
          pMin - pPad, pMax + pPad, eMin - eSpan * 0.18, eMax + eSpan * 0.42,
          `Polarization ${meta.sci} (${meta.unit})`,
          "Relative Energy ΔE (meV/f.u.)",
          "(a) Energy–Polarization Landscape ΔE(P)",
          st, { zeroXLine: true, vp: vpA }
        );

        ctx.save();
        _polClipPlotBox(ctx, gA);
        const landPtsA = [];
        // Smooth polynomial fit or connected curve
        if (fe.landFit) {
          const poly = [];
          ctx.strokeStyle = "#b45309";
          ctx.lineWidth = Math.max(2.0, st.lineWidth + 0.2);
          ctx.beginPath();
          const nS = 100;
          for (let i = 0; i <= nS; i++) {
            const pv = pMin + (pMax - pMin) * (i / nS);
            const ev = fe.landFit.evalFn(pv);
            const sx = gA.toX(pv), sy = gA.toY(ev);
            poly.push([sx, sy]);
            if (i === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
          }
          ctx.stroke();
          if (window.PlotLegendPlacer) PlotLegendPlacer.samplePolyline(poly, gA.px, gA.py, gA.pw, gA.ph, landPtsA, 9);
        } else {
          const byP = [...epPts].sort((a, b) => a.pPrimary - b.pPrimary);
          const poly = [];
          ctx.strokeStyle = "#b45309";
          ctx.lineWidth = st.lineWidth;
          ctx.beginPath();
          byP.forEach((pt, i) => {
            const sx = gA.toX(pt.pPrimary), sy = gA.toY(pt.relE_meV);
            poly.push([sx, sy]);
            if (i === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
          });
          ctx.stroke();
          if (window.PlotLegendPlacer) PlotLegendPlacer.samplePolyline(poly, gA.px, gA.py, gA.pw, gA.ph, landPtsA, 9);
        }

        epPts.forEach(pt => {
          const sx = gA.toX(pt.pPrimary), sy = gA.toY(pt.relE_meV);
          landPtsA.push([sx, sy]);
          const isAct = pt.caseObj === activeCase;
          if (isAct) {
            ctx.fillStyle = "rgba(180, 83, 9, 0.22)";
            ctx.beginPath(); ctx.arc(sx, sy, 10, 0, Math.PI * 2); ctx.fill();
          }
          ctx.fillStyle = isAct ? "#b45309" : "#ffffff";
          ctx.strokeStyle = isAct ? "#78350f" : "#4f46e5";
          ctx.lineWidth = isAct ? 2.4 : 2.0;
          ctx.beginPath(); ctx.arc(sx, sy, isAct ? 5.6 : 4.3, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        });

        // Diagnostic callout box (auto-avoids ΔE(P) curve!)
        ctx.restore();
        ctx.save();
        const diagLines = [
          fe.regimeLabel,
          `ΔE_{span} = ${fe.eSpanMev.toFixed(1)} meV/f.u.  •  ${epPts.length} cases${fe.landFit ? ` (R^{2} = ${fe.landFit.r2.toFixed(4)})` : ""}`,
          fe.zeroCrossX !== null
            ? `P = 0 Crossing: X_{comp} = ${_polFmtSciSigned(fe.zeroCrossX, 3)} ${fe.useIndexCoord ? "" : S.paramUnit}`.trim()
            : `No double-well barrier (load zero-field NEB path for E_{b})`
        ];
        const bPx = Math.max(9.8, st.legendSize - 0.8);
        ctx.font = `${bPx}px ${st.fontFamily}`;
        const bwA = Math.min(gA.pw - 14, Math.max(...diagLines.map(l => _polMeasureSci(ctx, l))) + 14);
        const lhA = bPx + 5;
        const bhA = diagLines.length * lhA + 8;
        const posLA = window.PlotLegendPlacer
          ? PlotLegendPlacer.findBestPos(gA.px, gA.py, gA.pw, gA.ph, bwA, bhA, landPtsA, { prefer: "tl", pad: 7 })
          : { x: gA.px + 7, y: gA.py + 7 };
        ctx.fillStyle = "rgba(255, 255, 255, 0.94)";
        ctx.strokeStyle = "#cbd5e1"; ctx.lineWidth = 1.0;
        ctx.fillRect(posLA.x, posLA.y, bwA, bhA);
        ctx.strokeRect(posLA.x, posLA.y, bwA, bhA);
        ctx.textAlign = "left"; ctx.textBaseline = "middle";
        diagLines.forEach((l, li) => {
          ctx.fillStyle = li === 0 ? "#92400e" : st.inkColor;
          ctx.font = `${li === 0 ? "700 " : ""}${bPx}px ${st.fontFamily}`;
          _polDrawSci(ctx, l, posLA.x + 7, posLA.y + 4 + (li + 0.5) * lhA - 3);
        });
        ctx.restore();
        S.panelGeoms.push({ id: "FE_LANDSCAPE", ...gA, cases: epPts.map(pt => pt.caseObj), isPcoord: true });
      } else {
        const gA = _polDrawSingleCaseBerryBars(ctx, 0, 0, halfW, height, activeCase, st, "(a)", vpA);
        S.panelGeoms.push(gA);
      }

      // PANEL (b): Polarization Reversal P(X) + Electronic / Ionic Shifts vs X
      const xVals = pts.map(pt => pt.x);
      const xLo = Math.min(...xVals), xHi = Math.max(...xVals);
      const xP = Math.max(0.05, (xHi - xLo) * 0.10);
      const yPool = [];
      pts.forEach(pt => {
        if (Number.isFinite(pt.pPrimary)) yPool.push(pt.pPrimary);
        if (Number.isFinite(pt.dElPrimary)) yPool.push(pt.dElPrimary);
        if (Number.isFinite(pt.dIonPrimary)) yPool.push(pt.dIonPrimary);
      });
      const yLo = yPool.length ? Math.min(...yPool) : -10;
      const yHi = yPool.length ? Math.max(...yPool) : 10;
      const yP = Math.max(0.5, (yHi - yLo) * 0.22);
      const gB = _polDrawBoxAxes(
        ctx, halfW + 70, 44, width - halfW - 94, height - 100,
        xLo - xP, xHi + xP, yLo - yP, yHi + yP,
        xAxisLblB, `${meta.sci} (${meta.unit})`,
        `(b) Polarization Reversal & ΔP_{ion} / ΔP_{el} vs ${fe.useIndexCoord ? "Index" : S.paramName}`,
        st, { zeroXLine: true, vp: vpB }
      );

      ctx.save();
      _polClipPlotBox(ctx, gB);
      const revPtsB = [];
      const drawCurveB = (getter, col, dash, lw) => {
        const poly = [];
        ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.setLineDash(dash);
        ctx.beginPath();
        let stB = false;
        pts.forEach(pt => {
          const yv = getter(pt);
          if (!Number.isFinite(yv)) return;
          const sx = gB.toX(pt.x), sy = gB.toY(yv);
          poly.push([sx, sy]);
          if (!stB) { ctx.moveTo(sx, sy); stB = true; } else ctx.lineTo(sx, sy);
        });
        ctx.stroke(); ctx.setLineDash([]);
        if (window.PlotLegendPlacer) PlotLegendPlacer.samplePolyline(poly, gB.px, gB.py, gB.pw, gB.ph, revPtsB, 9);
      };
      drawCurveB(pt => pt.dIonPrimary, "#d97706", [5, 3], Math.max(1.5, st.lineWidth * 0.9));
      drawCurveB(pt => pt.dElPrimary, "#2563eb", [3, 3], Math.max(1.5, st.lineWidth * 0.9));
      drawCurveB(pt => pt.pPrimary, "#059669", [], Math.max(2.0, st.lineWidth + 0.3));

      // Mark P = 0 compensation field if polarization crosses zero!
      if (fe.zeroCrossX !== null && fe.zeroCrossX >= xLo && fe.zeroCrossX <= xHi) {
        const zx = gB.toX(fe.zeroCrossX);
        ctx.strokeStyle = "#dc2626"; ctx.lineWidth = 1.3; ctx.setLineDash([4, 3]);
        ctx.beginPath(); ctx.moveTo(zx, gB.py); ctx.lineTo(zx, gB.py + gB.ph); ctx.stroke();
        ctx.setLineDash([]);
        _polDrawPillLabel(ctx, `P = 0 @ ${_polFmtSciSigned(fe.zeroCrossX, 2)} ${fe.useIndexCoord ? "" : S.paramUnit}`.trim(), zx, gB.py + gB.ph - 28, {
          font: `700 ${Math.max(9.8, st.legendSize - 0.8)}px ${st.fontFamily}`,
          fontPx: Math.max(9.8, st.legendSize - 0.8),
          color: "#991b1b", border: "#fca5a5",
          align: zx > gB.px + gB.pw * 0.65 ? "right" : "left", valign: "bottom",
          minX: gB.px + 6, maxX: gB.px + gB.pw - 6
        });
      }

      pts.forEach(pt => {
        if (!Number.isFinite(pt.pPrimary)) return;
        const sx = gB.toX(pt.x), sy = gB.toY(pt.pPrimary);
        const isAct = pt.caseObj === activeCase;
        ctx.fillStyle = isAct ? "#b45309" : "#059669";
        ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.arc(sx, sy, isAct ? 5.5 : 4.0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      });

      ctx.restore();
      ctx.save();
      const legB = [
        { col: "#059669", txt: `Total ${meta.sci} (${meta.unit})` },
        { col: "#d97706", txt: `Ionic shift ΔP_{ion} (vs X≈0)` },
        { col: "#2563eb", txt: `Electronic shift ΔP_{el} (vs X≈0)` }
      ];
      const legPx = Math.max(10, st.legendSize - 0.6);
      ctx.font = `700 ${legPx}px ${st.fontFamily}`;
      const lwB = Math.min(gB.pw - 18, Math.max(...legB.map(l => _polMeasureSci(ctx, l.txt))) + 30);
      const lhB = legPx + 5;
      const bhB = legB.length * lhB + 8;
      const posRB = window.PlotLegendPlacer
        ? PlotLegendPlacer.findBestPos(gB.px, gB.py, gB.pw, gB.ph, lwB, bhB, revPtsB, { prefer: "tl", pad: 7 })
        : { x: gB.px + 8, y: gB.py + 8 };
      ctx.fillStyle = "rgba(255,255,255,0.94)"; ctx.strokeStyle = "#cbd5e1"; ctx.lineWidth = 1.0;
      ctx.fillRect(posRB.x, posRB.y, lwB, bhB);
      ctx.strokeRect(posRB.x, posRB.y, lwB, bhB);
      ctx.textAlign = "left"; ctx.textBaseline = "middle";
      legB.forEach((l, li) => {
        const yRow = posRB.y + 4 + (li + 0.5) * lhB - 3;
        ctx.fillStyle = l.col; ctx.fillRect(posRB.x + 7, yRow - 2, 11, 4);
        ctx.fillStyle = st.inkColor; _polDrawSci(ctx, l.txt, posRB.x + 22, yRow);
      });

      const actM = activeCase.metrics;
      if (Number.isFinite(actM.pInPlane2d) && Number.isFinite(actM.pOutPlane2d)) {
        const ipTxt = `P_{∥} = ${actM.pInPlane2d.toFixed(2)} • P_{⊥} = ${_polFmtSciSigned(actM.pOutPlane2d, 2)} pC/m  (θ = ${actM.tiltDeg.toFixed(1)}°)`;
        const ipPx = Math.max(9.8, st.legendSize - 0.6);
        ctx.font = `700 ${ipPx}px ${st.fontFamily}`;
        const ipW = Math.min(gB.pw - 14, _polMeasureSci(ctx, ipTxt) + 14);
        const ipH = ipPx + 10;
        const ipPos = window.PlotLegendPlacer
          ? PlotLegendPlacer.findBestPos(gB.px, gB.py, gB.pw, gB.ph, ipW, ipH, revPtsB, { prefer: "br", pad: 7, obstacles: [{ x: posRB.x, y: posRB.y, w: lwB, h: bhB }] })
          : { x: gB.px + gB.pw - ipW - 8, y: gB.py + gB.ph - ipH - 8 };
        _polDrawPillLabel(ctx, ipTxt, ipPos.x + ipW * 0.5, ipPos.y + ipH * 0.5, {
          font: `700 ${ipPx}px ${st.fontFamily}`,
          fontPx: ipPx,
          color: "#0f172a", border: "#cbd5e1",
          align: "center", valign: "middle",
          minX: gB.px + 6, maxX: gB.px + gB.pw - 6
        });
      }
      ctx.restore();
      S.panelGeoms.push({ id: "FE_REVERSAL_P", ...gB, cases: pts.map(pt => pt.caseObj) });
    } else {
      // Single-case fallback (< 2 enabled cases):
      // PANEL (a): Symmetry-Reduced In-Plane P_∥ vs Out-of-Plane P_⊥ vs Total |P| Decomposition Bars
      const actM = activeCase.metrics;
      const compBars = [
        { label: "In-Plane P_{∥}", val: Number.isFinite(actM.pInPlane2d) ? actM.pInPlane2d : 0, color: "#0284c7" },
        { label: "Out-of-Plane P_{⊥}", val: Number.isFinite(actM.pOutPlane2d) ? actM.pOutPlane2d : 0, color: "#059669" },
        { label: "Total |P_{s}|", val: Number.isFinite(actM.pMag2d) ? actM.pMag2d : 0, color: "#4f46e5" }
      ];
      const vAll = compBars.map(b => b.val).concat([0]);
      const yMinA = Math.min(...vAll), yMaxA = Math.max(...vAll);
      const yPadA = Math.max(1.0, (yMaxA - yMinA) * 0.30);
      const gA = _polDrawBoxAxes(
        ctx, 76, 44, halfW - 98, height - 100,
        -0.6, 2.6, yMinA - yPadA, yMaxA + yPadA,
        `Symmetry: ${actM.symmetry.shortTag} (${actM.symmetry.pointGroup}) • θ = ${Number.isFinite(actM.tiltDeg) ? actM.tiltDeg.toFixed(1) : "—"}°`,
        "Spontaneous Polarization P_{2D} (pC/m)",
        `(a) In-Plane P_{∥} vs Out-of-Plane P_{⊥} (${_polShortName(activeCase.name, 16)})`,
        st, { hideXTicks: true, vp: vpA, zoomX: false }
      );
      const y0A = gA.toY(0);
      const aPills = [];
      ctx.save();
      _polClipPlotBox(ctx, gA);
      compBars.forEach((b, i) => {
        const cx = gA.toX(i), yv = gA.toY(b.val);
        const bh = Math.max(3, Math.abs(yv - y0A));
        const top = b.val >= 0 ? (y0A - bh) : y0A;
        ctx.fillStyle = b.color; ctx.globalAlpha = 0.88;
        ctx.fillRect(cx - 24, top, 48, bh);
        ctx.globalAlpha = 1;
        ctx.strokeStyle = "#0f172a"; ctx.lineWidth = 0.9;
        ctx.strokeRect(cx - 24, top, 48, bh);
        aPills.push({
          text: `${_polFmtSciSigned(b.val, 2)} pC/m`,
          x: cx, y: b.val >= 0 ? (top - 5) : (top + bh + 5),
          valign: b.val >= 0 ? "bottom" : "top", color: "#0f172a"
        });
      });
      aPills.forEach(p => {
        _polDrawPillLabel(ctx, p.text, p.x, p.y, {
          font: `700 ${Math.max(10.5, st.legendSize)}px ${st.fontFamily}`,
          fontPx: Math.max(10.5, st.legendSize),
          color: p.color, border: "rgba(148,163,184,0.45)",
          align: "center", valign: p.valign, minX: gA.px + 4, maxX: gA.px + gA.pw - 4
        });
      });
      ctx.restore();
      compBars.forEach((b, i) => {
        const cx = gA.toX(i);
        ctx.fillStyle = st.inkColor;
        ctx.font = `700 ${Math.max(10.5, st.legendSize)}px ${st.fontFamily}`;
        ctx.textAlign = "center"; ctx.textBaseline = "top";
        _polDrawSci(ctx, b.label, cx, gA.py + gA.ph + 7);
      });
      S.panelGeoms.push({ id: "FE_VEC_BARS", ...gA });

      // PANEL (b): Cartesian Berry-Phase Breakdown (zero bottom overlap!)
      const gB = _polDrawSingleCaseBerryBars(ctx, halfW, 0, width - halfW, height, activeCase, st, "(b)", vpB);
      S.panelGeoms.push(gB);
    }
  } else if (S.activeView === "active_case") {
    const gA = _polDrawSingleCaseBerryBars(ctx, 0, 0, halfW, height, activeCase, st, "(a)", vpA);
    S.panelGeoms.push(gA);
    if (activeCase.pot && typeof _ppDrawPotentialPanel === "function") {
      const fakeAn = {
        crys: activeCase.crys,
        pot: activeCase.pot,
        polar: activeCase.polar,
        opts: { showSlab: true, showFermi: true, showVacuum: true, showDeltaV: true, showFitLine: true, showDipoleArrow: true, flipZ: false, zeroRef: "raw", vpOverride: vpB }
      };
      const gB = _ppDrawPotentialPanel(ctx, halfW, 0, width - halfW, height, fakeAn, st);
      S.panelGeoms.push(gB);
    } else {
      const gB = _polDrawSlabProfilePanel(ctx, halfW, 0, width - halfW, height, activeCase, st, "(b)", vpB);
      S.panelGeoms.push(gB);
    }
  } else {
    // View 4: Multi-Method Quantitative Comparison (Berry vs ESP Helmholtz vs Hirshfeld vs Mulliken)
    const methods = [
      { key: "berry", name: "Berry Phase (Exact)", short: "Berry", color: "#4f46e5", get: c => c.metrics.muDZ },
      { key: "esp",   name: "Helmholtz V(z) ESP",  short: "Helmholtz", color: "#059669", get: c => c.pot?.helmholtz?.muDebye ?? NaN },
      { key: "hirsh", name: "Hirshfeld Ionic",     short: "Hirshfeld", color: "#d97706", get: c => c.metrics.hirshDip?.muDebye ?? NaN },
      { key: "mull",  name: "Mulliken Ionic",      short: "Mulliken",  color: "#0284c7", get: c => c.metrics.mullDip?.muDebye ?? NaN }
    ];
    if (enabledSorted.length >= 2 && sum.distinctX >= 2) {
      const xs = enabledSorted.map(c => c.paramVal);
      const xMin = Math.min(...xs), xMax = Math.max(...xs);
      const xPad = Math.max(0.05, (xMax - xMin) * 0.10);
      const allMu = [];
      methods.forEach(mt => enabledSorted.forEach(c => { const v = mt.get(c); if (Number.isFinite(v)) allMu.push(v); }));
      const yMin = allMu.length ? Math.min(...allMu) : -0.5, yMax = allMu.length ? Math.max(...allMu) : 0.5;
      const yPad = Math.max(0.05, (yMax - yMin) * 0.18);
      const gA = _polDrawBoxAxes(
        ctx, 74, 44, halfW - 98, height - 100,
        xMin - xPad, xMax + xPad, yMin - yPad, yMax + yPad,
        xUnitLbl, "Dipole Moment μ_{z} (Debye)", "(a) Cross-Method Dipole μ_{z}(X) Comparison", st, { zeroXLine: true, vp: vpA }
      );
      ctx.save();
      _polClipPlotBox(ctx, gA);
      const cmpPts = [];
      const drawnMethods = [];
      methods.forEach((mt, mi) => {
        const pts = enabledSorted.map(c => ({ x: c.paramVal, y: mt.get(c) })).filter(p => Number.isFinite(p.y));
        if (!pts.length) return;
        drawnMethods.push({ ...mt, dashed: mi >= 2 });
        const poly = [];
        ctx.strokeStyle = mt.color; ctx.fillStyle = mt.color; ctx.lineWidth = mi === 0 ? st.lineWidth + 0.5 : st.lineWidth * 0.9;
        if (mi >= 2) ctx.setLineDash([5, 3]);
        ctx.beginPath();
        pts.forEach((p, idx) => { const sx = gA.toX(p.x), sy = gA.toY(p.y); poly.push([sx, sy]); if (idx === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy); });
        ctx.stroke();
        ctx.setLineDash([]);
        if (window.PlotLegendPlacer) PlotLegendPlacer.samplePolyline(poly, gA.px, gA.py, gA.pw, gA.ph, cmpPts, 9);
        pts.forEach(p => { ctx.beginPath(); ctx.arc(gA.toX(p.x), gA.toY(p.y), mi === 0 ? 4.4 : 3.4, 0, Math.PI * 2); ctx.fill(); });
      });
      ctx.restore();
      if (drawnMethods.length) {
        ctx.save();
        const mPx = Math.max(10, st.legendSize - 0.4);
        ctx.font = `700 ${mPx}px ${st.fontFamily}`;
        ctx.textAlign = "left"; ctx.textBaseline = "middle";
        const bwM = Math.min(gA.pw - 18, Math.max(...drawnMethods.map(m => ctx.measureText(m.name).width)) + 32);
        const rHM = mPx + 5;
        const bhM = drawnMethods.length * rHM + 8;
        const posM = window.PlotLegendPlacer
          ? PlotLegendPlacer.findBestPos(gA.px, gA.py, gA.pw, gA.ph, bwM, bhM, cmpPts, { prefer: "tl", pad: 7 })
          : { x: gA.px + 8, y: gA.py + 8 };
        ctx.fillStyle = "rgba(255,255,255,0.94)"; ctx.strokeStyle = "#cbd5e1"; ctx.lineWidth = 0.95;
        ctx.fillRect(posM.x, posM.y, bwM, bhM); ctx.strokeRect(posM.x, posM.y, bwM, bhM);
        drawnMethods.forEach((mt, idx) => {
          const ly = posM.y + 4 + (idx + 0.5) * rHM;
          ctx.strokeStyle = mt.color; ctx.lineWidth = 2.2;
          if (mt.dashed) ctx.setLineDash([4, 2]);
          ctx.beginPath(); ctx.moveTo(posM.x + 7, ly); ctx.lineTo(posM.x + 20, ly); ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = st.inkColor; ctx.fillText(mt.name, posM.x + 25, ly);
        });
        ctx.restore();
      }
      S.panelGeoms.push({ id: "COMPARE_SWEEP", ...gA, cases: enabledSorted });
    } else {
      const gA = _polDrawSingleCaseBerryBars(ctx, 0, 0, halfW, height, activeCase, st, "(a)", vpA);
      S.panelGeoms.push(gA);
    }

    const activeBars = methods.map(mt => ({ ...mt, val: mt.get(activeCase) })).filter(b => Number.isFinite(b.val));
    const bVals = activeBars.map(b => b.val).concat([0]);
    const bMin = Math.min(...bVals), bMax = Math.max(...bVals);
    const bPad = Math.max(0.05, (bMax - bMin) * 0.30);
    const gB = _polDrawBoxAxes(
      ctx, halfW + 70, 44, width - halfW - 94, height - 100,
      -0.6, Math.max(0.6, activeBars.length - 0.4), bMin - bPad, bMax + bPad,
      `Active Case: ${_polShortName(activeCase.name, 22)}`, "Dipole Moment μ_{z} (Debye)",
      "(b) Active Case Cross-Method Dipole Comparison", st, { hideXTicks: true, vp: vpB, zoomX: false }
    );
    const y0B = gB.toY(0);
    const cPills = [];
    ctx.save();
    _polClipPlotBox(ctx, gB);
    activeBars.forEach((b, i) => {
      const cx = gB.toX(i), yv = gB.toY(b.val);
      const bh = Math.max(3, Math.abs(yv - y0B));
      const top = b.val >= 0 ? (y0B - bh) : y0B;
      ctx.fillStyle = b.color;
      ctx.globalAlpha = 0.88;
      ctx.fillRect(cx - 22, top, 44, bh);
      ctx.globalAlpha = 1;
      ctx.strokeStyle = "#0f172a";
      ctx.lineWidth = 0.9;
      ctx.strokeRect(cx - 22, top, 44, bh);
      cPills.push({
        text: `${_polFmtSciSigned(b.val, 4)} D`,
        x: cx,
        y: b.val >= 0 ? (top - 5) : (top + bh + 5),
        valign: b.val >= 0 ? "bottom" : "top",
        color: "#0f172a"
      });
    });
    cPills.forEach(p => {
      _polDrawPillLabel(ctx, p.text, p.x, p.y, {
        font: `700 ${Math.max(11, st.legendSize)}px ${st.fontFamily}`,
        fontPx: Math.max(11, st.legendSize),
        color: p.color,
        border: "rgba(148, 163, 184, 0.4)",
        align: "center",
        valign: p.valign,
        minX: gB.px + 4,
        maxX: gB.px + gB.pw - 4
      });
    });
    ctx.restore();
    activeBars.forEach((b, i) => {
      const cx = gB.toX(i);
      ctx.fillStyle = st.inkColor;
      ctx.font = `700 ${Math.max(11, st.legendSize)}px ${st.fontFamily}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      ctx.fillText(b.short, cx, gB.py + gB.ph + 7);
    });
    S.panelGeoms.push({ id: "COMPARE_BARS", ...gB });
  }

  // Build dedicated per-sub-plot exact TSV tables & bounding rects for EVERY view (Panel a & Panel b separately!)
  const fNum = (v, d = 5) => Number.isFinite(v) ? Number(v.toFixed(d)) : "";
  const buildBerryBarsTable = (cs) => {
    const cart = cs.metrics.cart;
    if (!cart) return { title: `Berry-Phase Breakdown (${cs.name})`, headers: ["Axis", "Total_Cm2"], rows: [] };
    return {
      title: `Cartesian Berry-Phase Breakdown (${cs.name})`,
      headers: ["Axis", "Electronic_Cm2", "Ionic_Cm2", "Total_Cm2", "P2D_pCm", "Dipole_D"],
      rows: ["x", "y", "z"].map((ax, i) => [
        `P_${ax}`,
        fNum(cart.elec[i], 6),
        fNum(cart.ionic[i], 6),
        fNum(cart.total[i], 6),
        fNum(cart.total[i] * cs.crys.cLen * 100.0, 4),
        fNum(cart.total[i] * cs.crys.vol * POL_CM2_TO_DEBYE_PER_A3, 5)
      ])
    };
  };
  const buildSlabAtomsTable = (cs) => ({
    title: `Slab Atomic Charges & Positions (${cs.name})`,
    headers: ["Atom", "z_A", "dz_rel_A", "Hirshfeld_q_e", "Mulliken_q_e", "Fz_eVA"],
    rows: (cs.metrics.atomRows || []).map(a => [
      a.label, fNum(a.zSlabA, 4), fNum(a.dzRelA, 4),
      a.hirshfeldQ !== null ? fNum(a.hirshfeldQ, 4) : "",
      a.mullikenQ !== null ? fNum(a.mullikenQ, 4) : "",
      a.fz !== null ? fNum(a.fz, 5) : ""
    ])
  });
  const xColHdr = S.paramUnit ? `${S.paramName} (${S.paramUnit})` : S.paramName;
  const fTag = activeCase.crys.formula || "Material";

  if (S.activeView === "sweep_p") {
    if (enabledSorted.length < 2 || sum.distinctX < 2) {
      subRects.push(
        {
          key: "pol_berry_bars", label: "(a) Cartesian Berry-Phase Breakdown",
          x: 0, y: 0, w: halfW, h: height, pngName: `${fTag}_Berry_Breakdown.png`,
          buildExactTable: () => buildBerryBarsTable(activeCase)
        },
        {
          key: "pol_slab_profile", label: "(b) Slab Dipole, Charges & Bonds",
          x: halfW, y: 0, w: width - halfW, h: height, pngName: `${fTag}_Slab_Charges.png`,
          buildExactTable: () => buildSlabAtomsTable(activeCase)
        }
      );
    } else {
      const p0Case = enabledSorted.reduce((b, c) => (Math.abs(c.paramVal) < Math.abs(b.paramVal) ? c : b), enabledSorted[0]);
      const eCases = enabledSorted.filter(c => c.metrics.eCorEv !== null);
      const hasE = eCases.length >= 2 && sum.eRef !== null;
      subRects.push(
        {
          key: "pol_sweep_primary", label: `(a) ${meta.short} vs ${S.paramName}`,
          x: 0, y: 0, w: halfW, h: height, pngName: `${fTag}_${meta.short}_vs_X.png`,
          buildExactTable: () => {
            const headers = [xColHdr, `${meta.short} (${meta.unit})`];
            if (S.showDecomp) headers.push(`Delta_P_el (${meta.unit})`, `Delta_P_ion (${meta.unit})`);
            if (sum.primaryFit && S.fitMode !== "none") headers.push(`Fit_${S.fitMode} (${meta.unit})`);
            const rows = enabledSorted.map(c => {
              const r = [fNum(c.paramVal, 6), fNum(c.metrics.primaryVal, 6)];
              if (S.showDecomp) {
                r.push(fNum(c.metrics.elVal - p0Case.metrics.elVal, 6), fNum(c.metrics.ionVal - p0Case.metrics.ionVal, 6));
              }
              if (sum.primaryFit && S.fitMode !== "none") r.push(fNum(sum.primaryFit.evalFn(c.paramVal), 6));
              return r;
            });
            return { title: `${meta.short} vs ${S.paramName}`, headers, rows };
          }
        },
        {
          key: "pol_sweep_energy_phi", label: hasE ? "(b) Stark Energy ΔE_cor & Helmholtz ΔΦ" : "(b) Helmholtz Potential Step ΔΦ(X)",
          x: halfW, y: 0, w: width - halfW, h: height, pngName: `${fTag}_Stark_Helmholtz.png`,
          buildExactTable: () => {
            const headers = hasE ? [xColHdr, "Delta_E_cor (meV)", "Helmholtz_DeltaPhi (eV)"] : [xColHdr, "Helmholtz_DeltaPhi (eV)"];
            const rows = enabledSorted.map(c => {
              const phi = c.metrics.dPhiEspEv !== null ? c.metrics.dPhiEspEv : c.metrics.dPhiBerryEv;
              if (hasE) {
                const dE = c.metrics.eCorEv !== null ? (c.metrics.eCorEv - sum.eRef) * 1000.0 : NaN;
                return [fNum(c.paramVal, 6), fNum(dE, 4), fNum(phi, 5)];
              }
              return [fNum(c.paramVal, 6), fNum(phi, 5)];
            });
            return { title: hasE ? "Stark Energy ΔE_cor & Helmholtz ΔΦ" : "Helmholtz Potential Step ΔΦ(X)", headers, rows };
          }
        }
      );
    }
  } else if (S.activeView === "fe_switching") {
    const fe = sum.feSwitching;
    if (fe?.detected && fe.pathPoints?.length >= 3) {
      subRects.push(
        {
          key: "pol_fe_doublewell", label: "(a) Ferroelectric Double-Well Potential & LGD Fit",
          x: 0, y: 0, w: halfW, h: height, pngName: `${fTag}_FE_DoubleWell_LGD.png`,
          buildExactTable: () => {
            const headers = [`${meta.short} (${meta.unit})`, "Delta_E (meV/f.u.)"];
            if (fe.lgd) headers.push("LGD_Fit (meV/f.u.)");
            headers.push(xColHdr, "Path_s (A)");
            const rows = fe.pathPoints.map(pt => {
              const r = [fNum(pt.pPrimary, 5), fNum(pt.relE_meV, 4)];
              if (fe.lgd) r.push(fNum(fe.lgd.evalMev(pt.pPrimary), 4));
              r.push(fNum(pt.x, 5), fNum(pt.sPathA, 4));
              return r;
            });
            return { title: "Ferroelectric Double-Well Potential & LGD Fit", headers, rows };
          }
        },
        {
          key: "pol_fe_pathway_p", label: "(b) Switching Pathway P(λ) & Electronic/Ionic Share",
          x: halfW, y: 0, w: width - halfW, h: height, pngName: `${fTag}_FE_Switching_Pathway.png`,
          buildExactTable: () => ({
            title: "Switching Pathway P(λ) & Electronic/Ionic Share",
            headers: [xColHdr, `Total_${meta.short} (${meta.unit})`, `Ionic_dP_ion (${meta.unit})`, `Electronic_dP_el (${meta.unit})`, "P_inplane (pC/m)", "P_outplane (pC/m)"],
            rows: fe.pathPoints.map(pt => [
              fNum(pt.x, 5), fNum(pt.pPrimary, 5), fNum(pt.dIonPrimary, 5), fNum(pt.dElPrimary, 5),
              fNum(pt.caseObj.metrics.pInPlane2d, 4), fNum(pt.caseObj.metrics.pOutPlane2d, 4)
            ])
          })
        }
      );
    } else if (fe?.mode === "field_landscape" && fe.landscapePoints?.length >= 2) {
      const xHdrL = fe.useIndexCoord ? "Case_Index" : xColHdr;
      const epPts = fe.landscapePoints.filter(pt => Number.isFinite(pt.pPrimary) && Number.isFinite(pt.relE_meV));
      subRects.push(
        {
          key: "pol_fe_field_landscape", label: "(a) Energy–Polarization Landscape ΔE(P)",
          x: 0, y: 0, w: halfW, h: height, pngName: `${fTag}_Energy_Polarization_Landscape.png`,
          buildExactTable: () => {
            const headers = [`${meta.short} (${meta.unit})`, "Delta_E (meV/f.u.)"];
            if (fe.landFit) headers.push("Fit_Delta_E (meV/f.u.)");
            headers.push(xHdrL);
            return {
              title: `Energy–Polarization Landscape ΔE(P) (${fe.regimeLabel})`,
              headers,
              rows: epPts.map(pt => {
                const r = [fNum(pt.pPrimary, 5), fNum(pt.relE_meV, 4)];
                if (fe.landFit) r.push(fNum(fe.landFit.evalFn(pt.pPrimary), 4));
                r.push(fNum(pt.x, 5));
                return r;
              })
            };
          }
        },
        {
          key: "pol_fe_field_reversal", label: "(b) Polarization Reversal & ΔP_ion / ΔP_el",
          x: halfW, y: 0, w: width - halfW, h: height, pngName: `${fTag}_Polarization_Reversal_Decomp.png`,
          buildExactTable: () => ({
            title: "Polarization Reversal & Electronic / Ionic Shifts",
            headers: [xHdrL, `Total_${meta.short} (${meta.unit})`, `Ionic_dP_ion (${meta.unit})`, `Electronic_dP_el (${meta.unit})`],
            rows: fe.landscapePoints.map(pt => [fNum(pt.x, 5), fNum(pt.pPrimary, 5), fNum(pt.dIonPrimary, 5), fNum(pt.dElPrimary, 5)])
          })
        }
      );
    } else {
      const m = activeCase.metrics;
      subRects.push(
        {
          key: "pol_fe_vec_bars", label: "(a) In-Plane P_∥ vs Out-of-Plane P_⊥ Decomposition",
          x: 0, y: 0, w: halfW, h: height, pngName: `${fTag}_InPlane_OutPlane_P.png`,
          buildExactTable: () => ({
            title: `In-Plane vs Out-of-Plane Spontaneous Polarization (${activeCase.name})`,
            headers: ["Component", "P2D (pC/m)", "P3D (C/m^2)", "Peff (uC/cm^2)", "Dipole (D)"],
            rows: [
              ["In-Plane P_parallel", fNum(m.pInPlane2d, 4), fNum(m.pInPlane3d, 6), fNum(m.pInPlaneEff, 4), fNum(m.muInPlaneD, 5)],
              ["Out-of-Plane P_perp", fNum(m.pOutPlane2d, 4), fNum(m.pOutPlane3d, 6), fNum(m.pOutPlaneEff, 4), fNum(m.muOutPlaneD, 5)],
              ["Total |P_s|", fNum(m.pMag2d, 4), fNum(m.pMag3d, 6), fNum(m.pMagEff, 4), fNum(m.muMagD, 5)]
            ]
          })
        },
        {
          key: "pol_berry_bars", label: "(b) Cartesian Berry-Phase Breakdown",
          x: halfW, y: 0, w: width - halfW, h: height, pngName: `${fTag}_Berry_Breakdown.png`,
          buildExactTable: () => buildBerryBarsTable(activeCase)
        }
      );
    }
  } else if (S.activeView === "charges_forces") {
    const atomLabels = activeCase.metrics.atomRows.map(a => a.label).slice(0, 8);
    if (enabledSorted.length < 2 || sum.distinctX < 2) {
      subRects.push(
        {
          key: "pol_slab_profile", label: "(a) Slab Dipole & Atomic Charges",
          x: 0, y: 0, w: halfW, h: height, pngName: `${fTag}_Slab_Charges.png`,
          buildExactTable: () => buildSlabAtomsTable(activeCase)
        },
        {
          key: "pol_single_fz", label: "(b) Out-of-Plane Atomic Forces F_z",
          x: halfW, y: 0, w: width - halfW, h: height, pngName: `${fTag}_Atomic_Forces_Fz.png`,
          buildExactTable: () => ({
            title: `Out-of-Plane Atomic Forces F_z (${activeCase.name})`,
            headers: ["Atom", "z_A", "Fx (eV/A)", "Fy (eV/A)", "Fz (eV/A)"],
            rows: activeCase.metrics.atomRows.map(a => [a.label, fNum(a.zSlabA, 4), a.fx !== null ? fNum(a.fx, 5) : "", a.fy !== null ? fNum(a.fy, 5) : "", a.fz !== null ? fNum(a.fz, 5) : ""])
          })
        }
      );
    } else {
      const useHirsh = enabledSorted.some(c => c.metrics.atomRows.some(a => a.hirshfeldQ !== null));
      const qKind = useHirsh ? "Hirshfeld" : "Mulliken";
      subRects.push(
        {
          key: "pol_sweep_charges", label: `(a) Atomic ${qKind} Charge Redistribution q(X)`,
          x: 0, y: 0, w: halfW, h: height, pngName: `${fTag}_${qKind}_Charges_vs_X.png`,
          buildExactTable: () => ({
            title: `Atomic ${qKind} Charges q(X)`,
            headers: [xColHdr, ...atomLabels.map(l => `${l}_${qKind}_q (e)`)],
            rows: enabledSorted.map(c => [
              fNum(c.paramVal, 6),
              ...atomLabels.map(lbl => {
                const at = c.metrics.atomRows.find(a => a.label === lbl);
                const q = at ? (useHirsh ? at.hirshfeldQ : at.mullikenQ) : null;
                return q !== null ? fNum(q, 5) : "";
              })
            ])
          })
        },
        {
          key: "pol_sweep_forces", label: "(b) Atomic Forces F_z(X) & Dynamic Born Z*",
          x: halfW, y: 0, w: width - halfW, h: height, pngName: `${fTag}_Forces_Fz_vs_X.png`,
          buildExactTable: () => ({
            title: "Out-of-Plane Forces F_z(X)",
            headers: [xColHdr, ...atomLabels.map(l => `${l}_Fz (eV/A)`)],
            rows: enabledSorted.map(c => [
              fNum(c.paramVal, 6),
              ...atomLabels.map(lbl => {
                const at = c.metrics.atomRows.find(a => a.label === lbl);
                return (at && at.fz !== null) ? fNum(at.fz, 6) : "";
              })
            ])
          })
        }
      );
    }
  } else if (S.activeView === "active_case") {
    subRects.push(
      {
        key: "pol_berry_bars", label: "(a) Cartesian Berry-Phase Breakdown",
        x: 0, y: 0, w: halfW, h: height, pngName: `${fTag}_Berry_Breakdown.png`,
        buildExactTable: () => buildBerryBarsTable(activeCase)
      },
      {
        key: "pol_active_right", label: activeCase.pot ? "(b) Electrostatic Potential Profile V(z)" : "(b) Slab Dipole, Charges & Bonds",
        x: halfW, y: 0, w: width - halfW, h: height, pngName: activeCase.pot ? `${fTag}_Potential_Vz.png` : `${fTag}_Slab_Charges.png`,
        buildExactTable: () => {
          if (activeCase.pot && Array.isArray(activeCase.pot.pts) && activeCase.pot.pts.length) {
            return {
              title: `Electrostatic Potential Profile V(z) (${activeCase.name})`,
              headers: ["z (A)", "z_frac", "V_raw (eV)", "V_plot (eV)"],
              rows: activeCase.pot.pts.map(pt => [fNum(pt.zA, 6), fNum(pt.u, 6), fNum(pt.vRaw, 6), fNum(pt.vPlot, 6)])
            };
          }
          return buildSlabAtomsTable(activeCase);
        }
      }
    );
  } else {
    // View: compare
    const methods = [
      { name: "Berry_Phase_D", get: c => c.metrics.muDZ },
      { name: "Helmholtz_ESP_D", get: c => c.pot?.helmholtz?.muDebye ?? NaN },
      { name: "Hirshfeld_Ionic_D", get: c => c.metrics.hirshDip?.muDebye ?? NaN },
      { name: "Mulliken_Ionic_D", get: c => c.metrics.mullDip?.muDebye ?? NaN }
    ];
    const activeMethods = methods.filter(mt => enabledSorted.some(c => Number.isFinite(mt.get(c))));
    const activeBars = methods.map(mt => ({ name: mt.name, val: mt.get(activeCase) })).filter(b => Number.isFinite(b.val));
    subRects.push(
      (enabledSorted.length >= 2 && sum.distinctX >= 2) ? {
        key: "pol_compare_sweep", label: "(a) Cross-Method Dipole μ_z(X) Comparison",
        x: 0, y: 0, w: halfW, h: height, pngName: `${fTag}_CrossMethod_Dipole_Sweep.png`,
        buildExactTable: () => ({
          title: "Cross-Method Dipole μ_z(X) Comparison",
          headers: [xColHdr, ...activeMethods.map(m => m.name)],
          rows: enabledSorted.map(c => [fNum(c.paramVal, 6), ...activeMethods.map(m => fNum(m.get(c), 5))])
        })
      } : {
        key: "pol_berry_bars", label: "(a) Cartesian Berry-Phase Breakdown",
        x: 0, y: 0, w: halfW, h: height, pngName: `${fTag}_Berry_Breakdown.png`,
        buildExactTable: () => buildBerryBarsTable(activeCase)
      },
      {
        key: "pol_compare_bars", label: "(b) Active Case Cross-Method Dipole Comparison",
        x: halfW, y: 0, w: width - halfW, h: height, pngName: `${fTag}_ActiveCase_Method_Bars.png`,
        buildExactTable: () => ({
          title: `Active Case Cross-Method Dipole (${activeCase.name})`,
          headers: ["Method", "Dipole_mu_z (Debye)"],
          rows: activeBars.map(b => [b.name, fNum(b.val, 5)])
        })
      }
    );
  }
  // Register exact interactive plot boxes for PlotViewportEngine!
  const pKeysPol = ["A", "B"];
  canvas._vpPanels = S.panelGeoms.map((g, idx) => ({
    key: pKeysPol[idx] || String(idx),
    label: subRects[idx]?.label || `Panel (${(pKeysPol[idx] || "a").toLowerCase()})`,
    px: g.px !== undefined ? g.px : (g.x0 || 0),
    py: g.py !== undefined ? g.py : (g.y0 || 0),
    pw: g.pw !== undefined ? g.pw : (g.w || halfW),
    ph: g.ph !== undefined ? g.ph : (g.h || height),
    hitX: subRects[idx]?.x, hitY: subRects[idx]?.y, hitW: subRects[idx]?.w, hitH: subRects[idx]?.h,
    lockX: Boolean(g.lockX),
    baseX: g.baseX || (Number.isFinite(g.xLo) && Number.isFinite(g.xHi) ? [g.xLo, g.xHi] : null),
    baseY: g.baseY || (Number.isFinite(g.yLo) && Number.isFinite(g.yHi) ? [g.yLo, g.yHi] : null)
  }));
  canvas._subPanelRects = subRects;
  ctx.restore();
}

function _polHandleCanvasHover(ev) {
  const S = window.POL_SWEEP_STATE;
  const rd = document.getElementById("pol-plot-readout");
  const canvas = document.getElementById("pol-main-canvas");
  if (!rd || !canvas || !S.panelGeoms.length) return;
  const br = canvas.getBoundingClientRect();
  const logSz = typeof getCanvasLogicalSize === "function" ? getCanvasLogicalSize(canvas) : { w: canvas._logicalW || br.width, h: canvas._logicalH || br.height };
  const mx = (ev.clientX - br.left) * (logSz.w / Math.max(1, br.width));
  const my = (ev.clientY - br.top) * (logSz.h / Math.max(1, br.height));

  for (const g of S.panelGeoms) {
    if (mx >= g.px && mx <= g.px + g.pw && my >= g.py && my <= g.py + g.ph && Array.isArray(g.cases) && g.cases.length) {
      const xVal = g.xLo + ((mx - g.px) / Math.max(1, g.pw)) * (g.xHi - g.xLo);
      const nearest = g.isPcoord
        ? g.cases.reduce((a, b) => (Math.abs(b.metrics.primaryVal - xVal) < Math.abs(a.metrics.primaryVal - xVal) ? b : a))
        : g.cases.reduce((a, b) => (Math.abs(b.paramVal - xVal) < Math.abs(a.paramVal - xVal) ? b : a));
      const m = nearest.metrics;
      const meta = _polMetricMeta(S.unit, S.axis);
      const fe = S.sweepSummary?.feSwitching;
      const ptE = fe?.detected ? fe.pathPoints.find(p => p.caseObj === nearest) : null;
      rd.innerHTML =
        `<strong>${_ppEsc(nearest.name)}</strong> (${_ppEsc(m.symmetry.shortTag)}) • ` +
        `${_ppEsc(S.paramName)}: <strong>${_polFmtSigned(nearest.paramVal, 3)} ${_ppEsc(S.paramUnit)}</strong> • ` +
        `${meta.html}: <strong>${_polFmtSigned(m.primaryVal, meta.dec)} ${meta.unit}</strong> • ` +
        (ptE ? `ΔE: <strong>${ptE.relE_meV.toFixed(2)} meV/f.u.</strong> • s: <strong>${ptE.sPathA.toFixed(3)} Å</strong> • ` : "") +
        `P<sub>∥</sub>/P<sub>⊥</sub>: <strong>${_polFmtFixed(m.pInPlane2d, 2)} / ${_polFmtSigned(m.pOutPlane2d, 2)} pC/m</strong> • ` +
        `μ<sub>z</sub>: <strong>${_polFmtSigned(m.muDZ, 4)} D</strong>`;
      return;
    }
  }
}

// ============================================================================
// UI Renderers: Sidebar Workspace, Summary Strip, 4 KPI Cards, 3 Tables
// ============================================================================

function _polRenderWorkspaceBox() {
  const S = window.POL_SWEEP_STATE;
  const box = document.getElementById("pol-active-workspace");
  if (!box) return;
  if (!S.cases.length) {
    box.style.display = "none";
    box.innerHTML = "";
    return;
  }
  const c = S.cases[S.activeCaseIdx] || S.cases[0];
  const p = c.polar;
  const sum = S.sweepSummary || {};
  const folderDisplay = c.folderPath || c.folderName || c.name;
  const filesHtml = (c.filesLoaded || []).map(fn => {
    const low = fn.toLowerCase();
    const tag = low.endsWith(".castep") ? "CASTEP" : (low.endsWith(".cell") ? "CELL" : (low.endsWith(".param") ? "PARAM" : (low.endsWith(".cst_esp") ? "ESP" : (low.endsWith(".xcd") ? "XCD" : "FILE"))));
    return `<div style="display:flex; align-items:center; gap:5px; padding:2px 6px; background:#fffdf9; border:1px solid #e4d8c8; border-radius:5px; font-size:10.5px;">
      <span style="font-weight:700; color:#b45309; font-size:9.5px;">${tag}</span>
      <span style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap; color:#2a1f18;" title="${_ppEsc(fn)}">${_ppEsc(fn)}</span>
    </div>`;
  }).join("");

  box.style.display = "block";
  box.innerHTML = `
    <div style="display:flex; align-items:center; justify-content:space-between; gap:6px; margin-bottom:4px;">
      <strong style="font-size:12.5px; color:#2a1f18;">${_ppFmtFormulaHtml(c.crys.formula)}</strong>
      <span class="badge badge-blue" style="font-size:10px;">${S.cases.length} case${S.cases.length > 1 ? "s" : ""}${c.isDemo ? " • Demo" : ""}</span>
    </div>
    <div style="font-size:10.5px; color:#5c493c; margin-bottom:5px;">
      ${p.spaceGroup ? `SG ${_ppEsc(p.spaceGroup)} • ` : ""}${p.xcFunctional ? `${_ppEsc(p.xcFunctional)} • ` : ""}${p.cutoffEv ? `${p.cutoffEv} eV` : ""}
    </div>
    <div style="display:flex; align-items:center; gap:5px; background:#fefce8; border:1px solid #fde047; border-radius:6px; padding:4px 7px; margin-bottom:5px; font-size:11px; font-weight:700; color:#713f12;" title="${_ppEsc(folderDisplay)}">
      <span>📁</span>
      <span style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${_ppEsc(folderDisplay)}</span>
    </div>
    <div style="font-size:10.5px; color:#0f766e; font-weight:600; margin-bottom:5px;">
      ${c.metrics.hasBerry ? "✅ Berry-Phase Polarisation" : "⚠️ No Berry Block"} ${c.pot ? " • ✅ V(z) ESP" : ""} ${sum.branchShiftsCount ? ` • 🔀 ${sum.branchShiftsCount} unwrapped` : ""}
    </div>
    <details style="font-size:10.5px;">
      <summary style="cursor:pointer; font-weight:700; color:#334155;">📄 Active Case Files (${c.filesLoaded.length})</summary>
      <div style="display:flex; flex-direction:column; gap:3px; margin-top:4px;">${filesHtml || "<span style='color:#94a3b8;'>None</span>"}</div>
    </details>
  `;
}

function _polRenderSummaryAndKpis() {
  const S = window.POL_SWEEP_STATE;
  const strip = document.getElementById("pol-summary-strip");
  const kpi = document.getElementById("pol-kpi-grid");
  const scrub = document.getElementById("pol-case-scrub-bar");
  if (!S.cases.length) {
    if (strip) {
      strip.innerHTML = `<span>Analyzes Berry-phase spontaneous polarization, ferroelectric symmetry, double-well switching barriers, and electrostatic potential.</span>`;
    }
    if (kpi) { kpi.style.display = "none"; kpi.innerHTML = ""; }
    if (scrub) scrub.style.display = "none";
    return;
  }

  const c = S.cases[S.activeCaseIdx] || S.cases[0];
  const m = c.metrics;
  const p = c.polar;
  const sum = S.sweepSummary || {};
  const meta = _polMetricMeta(S.unit, S.axis);

  if (strip) {
    const sym = m.symmetry || {};
    const symCol = sym.isPolar ? "#065f46" : (sym.isCentrosymmetric ? "#475569" : "#3730a3");
    const symBg  = sym.isPolar ? "#ecfdf5" : (sym.isCentrosymmetric ? "#f1f5f9" : "#eef2ff");
    const symBdr = sym.isPolar ? "#a7f3d0" : (sym.isCentrosymmetric ? "#cbd5e1" : "#c7d2fe");
    strip.innerHTML =
      `<span><strong>Material:</strong> ${_ppFmtFormulaHtml(c.crys.formula)} (${S.cases.length} case${S.cases.length > 1 ? "s" : ""})</span>` +
      `<span>• <strong>Active:</strong> ${_ppEsc(c.name)} (${_ppEsc(S.paramName)} = ${_polFmtSigned(c.paramVal, 3)} ${_ppEsc(S.paramUnit)})</span>` +
      `<span style="display:inline-flex; align-items:center; gap:4px; padding:1px 7px; border-radius:999px; font-weight:700; font-size:11px; color:${symCol}; background:${symBg}; border:1px solid ${symBdr};">${_ppEsc(sym.shortTag || "—")} • PG ${_ppEsc(sym.pointGroup || "—")}</span>` +
      (p.spaceGroup ? `<span>• <strong>SG:</strong> ${_ppEsc(p.spaceGroup)}</span>` : "") +
      `<span>• <strong>Cell:</strong> a=${c.crys.aLen.toFixed(3)} Å, c=${c.crys.cLen.toFixed(3)} Å</span>`;
  }

  // Case scrubber bar
  if (scrub) {
    scrub.style.display = "flex";
    const sel = document.getElementById("pol-case-select");
    const sld = document.getElementById("pol-case-slider");
    const badge = document.getElementById("pol-active-metric-badge");
    if (sel) {
      sel.innerHTML = S.cases.map((cs, i) =>
        `<option value="${i}" ${i === S.activeCaseIdx ? "selected" : ""}>${_ppEsc(cs.name)} (${_polFmtSigned(cs.paramVal, 2)} ${_ppEsc(S.paramUnit)})</option>`
      ).join("");
    }
    if (sld) {
      sld.min = "0";
      sld.max = String(Math.max(0, S.cases.length - 1));
      sld.value = String(S.activeCaseIdx);
    }
    if (badge) {
      badge.innerHTML = `${meta.html}: <strong>${_polFmtSigned(m.primaryVal, meta.dec)} ${meta.unit}</strong>`;
    }
  }

  // 4-Card KPI Grid (Ferroelectric Symmetry, Spontaneous P_s, Switching Barrier / Dielectric Response, Charges & Forces)
  if (kpi) {
    kpi.style.display = "grid";
    const qTop = m.atomRows.length ? m.atomRows[m.atomRows.length - 1] : null;
    const qBot = m.atomRows.length ? m.atomRows[0] : null;
    const sym = m.symmetry || {};
    const fe = sum.feSwitching;

    const card3Title = fe?.detected
      ? "🔄 Ferroelectric Switching &amp; Barrier"
      : (sum.nFit >= 2 && sum.distinctX >= 2 ? "📈 Dielectric &amp; Field Response" : "📐 Energetics &amp; Cell Parameters");

    const card3Body = fe?.detected ? `
      <div class="tr-kpi-main" style="color:#b45309;">E<sub>b</sub> = ${fe.ebAvgMev.toFixed(1)} <span class="tr-unit">meV/f.u.</span></div>
      <div class="tr-kpi-grid-rows">
        <span><strong>E<sub>b</sub> / atom:</strong> ${fe.ebPerAtomMev.toFixed(2)} meV</span>
        <span><strong>Switch ΔP<sub>s</sub>:</strong> ${fe.deltaPs_p2d.toFixed(2)} pC/m</span>
        <span><strong>E<sub>c</sub><sup>LGD</sup>:</strong> ${fe.lgd ? `${fe.lgd.ecMVcm.toFixed(2)} MV/cm` : "—"}</span>
        <span><strong>Path s / Δr<sub>max</sub>:</strong> ${fe.totalPathDistA.toFixed(2)} / ${fe.maxSingleIonShiftA.toFixed(2)} Å</span>
      </div>
      <div class="tr-kpi-note">Fwd/Rev: ${fe.ebFwdMev.toFixed(1)} / ${fe.ebRevMev.toFixed(1)} meV • Mobile: <strong>${_ppEsc(fe.mobileIonLabel)}</strong>${fe.lgd ? ` • E<sub>b</sub>/k<sub>B</sub>T = ${fe.lgd.stabilityRatio.toFixed(1)}` : ""}</div>
    ` : ((sum.nFit >= 2 && sum.distinctX >= 2) ? `
      <div class="tr-kpi-main" style="color:#b45309;">${sum.alphaD_VA !== null ? `α = ${sum.alphaD_VA.toFixed(3)} <span class="tr-unit">D/(V/Å)</span>` : `Slope = ${_polFmtSigned(sum.primaryFit?.coeffs[1] ?? NaN, 3)}`}</div>
      <div class="tr-kpi-grid-rows">
        <span><strong>χ<sub>2D</sub>:</strong> ${sum.chi2dA !== null ? `${sum.chi2dA.toFixed(2)} Å` : "—"}</span>
        <span><strong>${sum.epsLabel}:</strong> ${sum.epsEff !== null ? sum.epsEff.toFixed(2) : "—"}</span>
        <span><strong>α<sub>vol</sub>:</strong> ${sum.alphaVolA3 !== null ? `${sum.alphaVolA3.toFixed(2)} Å³` : "—"}</span>
        <span><strong>R² (${S.fitMode}):</strong> ${sum.r2Primary !== null ? sum.r2Primary.toFixed(4) : "—"}</span>
      </div>
      <div class="tr-kpi-note">Spontaneous ${meta.html}(0) = <strong>${_polFmtSigned(sum.p0Primary ?? NaN, Math.min(3, meta.dec))} ${meta.unit}</strong> • d<sub>eff</sub> = ${S.dEffA.toFixed(2)} Å</div>
    ` : `
      <div class="tr-kpi-main" style="color:#b45309;">${m.eCorEv !== null ? `${m.eCorEv.toFixed(4)} <span class="tr-unit">eV</span>` : "Single Case"}</div>
      <div class="tr-kpi-grid-rows">
        <span><strong>E<sub>F</sub>:</strong> ${m.fermiEv !== null ? `${m.fermiEv.toFixed(3)} eV` : "—"}</span>
        <span><strong>Cutoff / k:</strong> ${p.cutoffEv ? `${p.cutoffEv} eV` : "—"} / ${p.kmesh || "—"}</span>
        <span><strong>XC:</strong> ${_ppEsc(p.xcFunctional || "—")}</span>
        <span><strong>V / A:</strong> ${c.crys.vol.toFixed(1)} Å³ / ${c.crys.areaXY.toFixed(2)} Å²</span>
      </div>
      <div class="tr-kpi-note">Add ≥ 2 E-field folders for α/ε<sub>r</sub>, or NEB images (or <strong>🔄 FE Switch Demo</strong>) for double-well E<sub>b</sub>.</div>
    `);

    const bondTxt = (p.bonds || []).slice(0, 2).map(b => `${b.a}–${b.b}: ${b.lengthA.toFixed(3)} Å (${b.pop.toFixed(2)})`).join(" • ");
    const zStarTxt = sum.bornZStarEst?.length
      ? sum.bornZStarEst.slice(0, 3).map(z => `${z.label}: ${_polFmtSigned(z.zStarZZ, 2)} e`).join(" • ")
      : "";
    const shareStr = (Number.isFinite(m.ionSharePct) && Number.isFinite(m.elSharePct))
      ? `Ion ${m.ionSharePct.toFixed(0)}% / El ${m.elSharePct.toFixed(0)}% (${m.decompRefLabel})`
      : `P<sub>el</sub>/P<sub>ion</sub>: ${_polFmtSigned(m.rawEl3d, 3)}/${_polFmtSigned(m.rawIon3d, 3)}`;

    const symBadgeBg = sym.isPolar ? "#ecfdf5" : (sym.isCentrosymmetric ? "#f1f5f9" : "#eef2ff");
    const symBadgeCol = sym.isPolar ? "#065f46" : (sym.isCentrosymmetric ? "#475569" : "#3730a3");

    kpi.innerHTML = `
      <div class="tr-kpi-card" style="border-top-color:#4f46e5;">
        <div class="tr-kpi-hd" style="color:#4f46e5;">🧲 Spontaneous Polarization &amp; Direction (${S.axis.toUpperCase()})</div>
        <div class="tr-kpi-main" style="color:#3730a3;">${_polFmtSigned(m.p2dAxis, 3)} <span class="tr-unit">pC/m</span></div>
        <div class="tr-kpi-grid-rows">
          <span><strong>P<sub>∥</sub> (In-Plane):</strong> ${_polFmtFixed(m.pInPlane2d, 2)} pC/m</span>
          <span><strong>P<sub>⊥</sub> (Out-Plane):</strong> ${_polFmtSigned(m.pOutPlane2d, 2)} pC/m</span>
          <span><strong>P<sub>eff</sub> / |P|:</strong> ${_polFmtSigned(m.pEffAxis, 2)} μC/cm²</span>
          <span><strong>Direction / θ:</strong> ${Number.isFinite(m.tiltDeg) ? `${m.tiltDeg.toFixed(1)}°` : "—"} (${_ppEsc(m.polOrientLabel)})</span>
        </div>
        <div class="tr-kpi-note">${shareStr}${m.branchShiftN !== 0 ? ` • 🔀 ${m.branchShiftN > 0 ? "+" : ""}${m.branchShiftN}·P<sub>Q</sub>` : ""}</div>
      </div>

      <div class="tr-kpi-card" style="border-top-color:#059669;">
        <div class="tr-kpi-hd" style="color:#059669;">🏛️ Ferroelectric Symmetry, Dipole &amp; ΔΦ</div>
        <div class="tr-kpi-main" style="color:${symBadgeCol}; font-size:17px; display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
          <span>${_ppEsc(sym.centroLabel || "—")}</span>
          <span style="font-size:11px; padding:2px 7px; border-radius:999px; background:${symBadgeBg}; border:1px solid currentColor;">${_ppEsc(sym.polarLabel || "—")}</span>
        </div>
        <div class="tr-kpi-grid-rows">
          <span><strong>Point Group:</strong> ${_ppEsc(sym.pointGroup || "—")} (${_ppEsc(sym.crystalSystem || "—")})</span>
          <span><strong>Inversion δ<sub>NCS</sub>:</strong> ${sym.deltaNcsRmsA !== null ? `${sym.deltaNcsRmsA.toFixed(3)} Å` : "—"}</span>
          <span><strong>Dipole μ<sub>${S.axis}</sub>:</strong> ${_polFmtSigned(m.muDAxis, 4)} D</span>
          <span><strong>ΔΦ (Berry/ESP):</strong> ${_polFmtSigned(m.dPhiBerryEv, 3)} / ${m.dPhiEspEv !== null ? _polFmtSigned(m.dPhiEspEv, 3) : "—"} eV</span>
        </div>
        <div class="tr-kpi-note">Piezo: <strong>${sym.isPiezoAllowed ? "Allowed" : "Forbidden"}</strong> • Polar Axis: <strong>${_ppEsc(sym.polarAxis || "—")}</strong> • σ<sub>h</sub>(z): ${sym.mirrorZBroken === null ? "—" : (sym.mirrorZBroken ? "Broken" : "Preserved")}</div>
      </div>

      <div class="tr-kpi-card" style="border-top-color:#d97706;">
        <div class="tr-kpi-hd" style="color:#b45309;">${card3Title}</div>
        ${card3Body}
      </div>

      <div class="tr-kpi-card" style="border-top-color:#7c3aed;">
        <div class="tr-kpi-hd" style="color:#7c3aed;">⚛️ Charges, Forces &amp; Bonding</div>
        <div class="tr-kpi-main" style="color:#5b21b6;">max|F<sub>z</sub>| = ${m.maxFz.toFixed(4)} <span class="tr-unit">eV/Å</span></div>
        <div class="tr-kpi-grid-rows">
          <span><strong>Top (${qTop ? qTop.label : "—"}):</strong> H:${qTop?.hirshfeldQ != null ? _polFmtSigned(qTop.hirshfeldQ, 2) : "—"} / M:${qTop?.mullikenQ != null ? _polFmtSigned(qTop.mullikenQ, 3) : "—"}</span>
          <span><strong>Bot (${qBot ? qBot.label : "—"}):</strong> H:${qBot?.hirshfeldQ != null ? _polFmtSigned(qBot.hirshfeldQ, 2) : "—"} / M:${qBot?.mullikenQ != null ? _polFmtSigned(qBot.mullikenQ, 3) : "—"}</span>
          <span><strong>Slab d<sub>outer</sub>:</strong> ${c.crys.dOuterA.toFixed(3)} Å</span>
          <span><strong>Atoms / Bonds:</strong> ${m.atomRows.length} / ${(p.bonds || []).length}</span>
        </div>
        <div class="tr-kpi-note">${zStarTxt ? `Dynamic Z*<sub>zz</sub>: ${zStarTxt}` : (bondTxt || "Iterative Hirshfeld, Mulliken & Hellmann-Feynman Forces")}</div>
      </div>
    `;
  }
}

function _polRenderTables() {
  const S = window.POL_SWEEP_STATE;
  const badge = document.getElementById("pol-cases-badge");
  const thParam = document.getElementById("pol-th-param");
  const sortBadge = document.getElementById("pol-sort-badge");
  const btnParam = document.getElementById("pol-sort-param-btn");
  const btnName = document.getElementById("pol-sort-name-btn");
  if (badge) badge.textContent = `${S.cases.length} case${S.cases.length === 1 ? "" : "s"}`;
  if (thParam) thParam.textContent = S.paramUnit ? `${S.paramName} (${S.paramUnit})` : S.paramName;
  if (btnParam) {
    btnParam.classList.toggle("active", S.sortMode === "param");
    btnParam.textContent = `⇅ Sort by X ${S.sortMode === "param" ? (S.sortAsc ? "↑" : "↓") : "↑"}`;
  }
  if (btnName) {
    btnName.classList.toggle("active", S.sortMode === "name");
    btnName.textContent = `🔤 Sort by Name${S.sortMode === "name" ? (S.sortAsc ? " ↑" : " ↓") : ""}`;
  }
  if (sortBadge) {
    sortBadge.textContent = S.sortMode === "manual" ? "Sorted: Manual" : `Sorted: ${S.sortMode === "param" ? "X" : "Name"} ${S.sortAsc ? "↑" : "↓"}`;
  }

  // Table 1: Multi-Case Sweep Table
  const tb1 = document.getElementById("pol-cases-tbody");
  if (tb1) {
    if (!S.cases.length) {
      tb1.innerHTML = `<tr><td colspan="14" style="text-align:center; padding:18px; color:#64748b;">No polarization cases loaded yet.</td></tr>`;
    } else {
      tb1.innerHTML = S.cases.map((c, idx) => {
        const m = c.metrics;
        const isAct = idx === S.activeCaseIdx;
        const dPhi = m.dPhiEspEv !== null ? m.dPhiEspEv : m.dPhiBerryEv;
        const dPhiTag = m.dPhiEspEv !== null ? "ESP" : "Berry";
        const shiftMark = m.branchShiftNZ !== 0 ? `<span title="Branch unwrapped by ${m.branchShiftNZ}·P_Q" style="color:#7c3aed; font-size:10px; margin-left:3px;">(${m.branchShiftNZ > 0 ? "+" : ""}${m.branchShiftNZ}Q)</span>` : "";
        return `
          <tr draggable="true"
              ondragstart="_polRowDragStart(event, ${idx})"
              ondragover="_polRowDragOver(event)"
              ondragleave="_polRowDragLeave(event)"
              ondrop="_polRowDrop(event, ${idx})"
              ondragend="_polRowDragEnd(event)"
              onclick="selectPolSweepCaseIdx(${idx})"
              style="cursor:pointer; ${isAct ? "background:#fff7ed; font-weight:600;" : ""} ${!c.enabled ? "opacity:0.5;" : ""}">
            <td style="text-align:center; cursor:grab; color:#94a3b8; user-select:none;" title="Drag to reorder">⋮⋮</td>
            <td style="text-align:center;" onclick="event.stopPropagation()">
              <input type="checkbox" ${c.enabled ? "checked" : ""} onchange="togglePolSweepCase(${idx}, this.checked)" />
            </td>
            <td style="font-weight:700; color:#2a1f18; white-space:nowrap;" title="${_ppEsc(c.folderPath || c.name)}" onclick="event.stopPropagation()">
              <div style="display:flex; align-items:center; gap:4px;">
                ${isAct ? '<span style="color:#b45309; font-size:10px;">▶</span>' : ''}
                <input type="text" value="${_ppEsc(c.name)}"
                  class="castep-input-sm" style="width:168px; padding:2px 6px; font-weight:700; color:#2a1f18; background:${isAct ? '#fffdf9' : 'transparent'}; border-color:${isAct ? '#d97706' : 'transparent'};"
                  onfocus="this.style.background='#ffffff'; this.style.borderColor='#b45309'; selectPolSweepCaseIdx(${idx});"
                  onblur="this.style.background='${isAct ? '#fffdf9' : 'transparent'}'; this.style.borderColor='${isAct ? '#d97706' : 'transparent'}';"
                  onchange="updatePolSweepCaseName(${idx}, this.value)"
                  title="Click to rename case (e.g. MoSSe +0.1, MoSSe -0.1)" />
              </div>
            </td>
            <td onclick="event.stopPropagation()">
              <input type="number" step="0.05" value="${_polCleanZero(c.paramVal, 5)}"
                class="castep-input-sm" style="width:74px; padding:2px 5px; font-weight:700; text-align:right;"
                onchange="updatePolSweepCaseParam(${idx}, this.value)" />
            </td>
            <td style="font-variant-numeric:tabular-nums; color:#3730a3; font-weight:700;">${_polFmtSigned(m.unwrappedP3dZ, 6)}${shiftMark}</td>
            <td style="font-variant-numeric:tabular-nums; color:#4f46e5; font-weight:700;">${_polFmtSigned(m.p2dZ, 3)}</td>
            <td style="font-variant-numeric:tabular-nums; color:#065f46; font-weight:700;">${_polFmtSigned(m.muDZ, 4)}</td>
            <td style="font-variant-numeric:tabular-nums; color:#0f766e;">${_polFmtSigned(m.pEffZ, 3)}</td>
            <td style="font-variant-numeric:tabular-nums; color:#b45309; font-weight:600;" title="${dPhiTag}">${_polFmtSigned(dPhi, 4)}</td>
            <td style="font-variant-numeric:tabular-nums;">${m.dipCorrMev !== null ? m.dipCorrMev.toFixed(3) : "—"}</td>
            <td style="font-variant-numeric:tabular-nums;">${m.eCorEv !== null ? m.eCorEv.toFixed(4) : "—"}</td>
            <td style="font-variant-numeric:tabular-nums;">${m.fermiEv !== null ? m.fermiEv.toFixed(3) : "—"}</td>
            <td style="font-size:11px; white-space:nowrap;">
              <span class="pd-fmt-pill" style="font-size:10px;">${c.filesLoaded.length}f${c.pot ? " +V" : ""}</span>
            </td>
            <td style="text-align:center;" onclick="event.stopPropagation()">
              <button type="button" class="pd-side-mini-btn pd-side-mini-danger" style="padding:1px 6px;" onclick="removePolSweepCase(${idx})" title="Remove case">×</button>
            </td>
          </tr>
        `;
      }).join("");
    }
  }

  const c = S.cases[S.activeCaseIdx] || S.cases[0] || null;

  // Table 2: Active Case Berry-Phase Reciprocal G1-G3 & Cartesian Basis
  const tb2 = document.getElementById("pol-berry-tbody");
  const meta2 = document.getElementById("pol-berry-meta-summary");
  if (tb2) {
    if (!c || !c.metrics.hasBerry) {
      if (meta2) meta2.textContent = c ? `${c.name} — No Berry-Phase Polarisation block found in *.castep` : "";
      tb2.innerHTML = `<tr><td colspan="8" style="text-align:center; padding:14px; color:#64748b;">Load a CASTEP <code>*.castep</code> file with Berry-phase polarisation analysis.</td></tr>`;
    } else {
      const p = c.polar;
      const crys = c.crys;
      const cart = c.metrics.cart;
      if (meta2) {
        const bohrTxt = p.cartBohr ? ` • Total (a.u.): (${p.cartBohr.total.map(v => _polFmtSigned(v, 5)).join(", ")}) e/bohr²` : "";
        meta2.innerHTML = `<strong>${_ppEsc(c.name)}</strong> • a=${crys.aLen.toFixed(4)} Å, c=${crys.cLen.toFixed(4)} Å, V=${crys.vol.toFixed(3)} Å³${bohrTxt}`;
      }
      const rows = [];
      for (const r of (p.recipRows || [])) {
        const p2d = r.total * crys.cLen * 100.0;
        const muD = r.total * crys.vol * POL_CM2_TO_DEBYE_PER_A3;
        rows.push(`
          <tr>
            <td style="font-weight:700; color:#334155;">Reciprocal ${r.label}</td>
            <td style="font-family:ui-monospace, SFMono-Regular, Menlo, monospace; font-size:11.5px;">(${r.dir.map(v => v.toFixed(1)).join(", ")})</td>
            <td style="font-variant-numeric:tabular-nums; color:#2563eb;">${_polFmtSigned(r.elec, 6)}</td>
            <td style="font-variant-numeric:tabular-nums; color:#d97706;">${_polFmtSigned(r.ionic, 6)}</td>
            <td style="font-variant-numeric:tabular-nums; font-weight:700; color:#0f172a;">${_polFmtSigned(r.total, 6)}</td>
            <td style="font-variant-numeric:tabular-nums; color:#7c3aed;">${r.quantum.toFixed(4)}</td>
            <td style="font-variant-numeric:tabular-nums;">${_polFmtSigned(p2d, 3)}</td>
            <td style="font-variant-numeric:tabular-nums;">${_polFmtSigned(muD, 4)}</td>
          </tr>
        `);
      }
      ["x", "y", "z"].forEach((ax, i) => {
        const tot = cart.total[i];
        const q = _polAxisQuantumCm2(p, crys, ax);
        const p2d = tot * crys.cLen * 100.0;
        const muD = tot * crys.vol * POL_CM2_TO_DEBYE_PER_A3;
        const hi = ax === S.axis;
        rows.push(`
          <tr style="${hi ? "background:#eef2ff; font-weight:700;" : ""}">
            <td style="font-weight:700; color:${hi ? "#3730a3" : "#0f172a"};">Cartesian P<sub>${ax}</sub>${hi ? " ★" : ""}</td>
            <td style="color:#475569;">${ax.toUpperCase()}-axis</td>
            <td style="font-variant-numeric:tabular-nums; color:#2563eb;">${_polFmtSigned(cart.elec[i], 6)}</td>
            <td style="font-variant-numeric:tabular-nums; color:#d97706;">${_polFmtSigned(cart.ionic[i], 6)}</td>
            <td style="font-variant-numeric:tabular-nums; font-weight:700; color:#059669;">${_polFmtSigned(tot, 6)}</td>
            <td style="font-variant-numeric:tabular-nums; color:#7c3aed;">${q.toFixed(4)}</td>
            <td style="font-variant-numeric:tabular-nums; color:#4f46e5;">${_polFmtSigned(p2d, 3)}</td>
            <td style="font-variant-numeric:tabular-nums; color:#065f46;">${_polFmtSigned(muD, 4)}</td>
          </tr>
        `);
      });
      const pMag = Math.hypot(...cart.total);
      rows.push(`
        <tr style="background:#f8fafc;">
          <td style="font-weight:700; color:#475569;">Magnitude |P|</td>
          <td style="color:#475569;">Norm</td>
          <td style="font-variant-numeric:tabular-nums;">${Math.hypot(...cart.elec).toFixed(6)}</td>
          <td style="font-variant-numeric:tabular-nums;">${Math.hypot(...cart.ionic).toFixed(6)}</td>
          <td style="font-variant-numeric:tabular-nums; font-weight:700;">${pMag.toFixed(6)}</td>
          <td style="font-variant-numeric:tabular-nums;">—</td>
          <td style="font-variant-numeric:tabular-nums;">${(pMag * crys.cLen * 100.0).toFixed(3)}</td>
          <td style="font-variant-numeric:tabular-nums;">${(pMag * crys.vol * POL_CM2_TO_DEBYE_PER_A3).toFixed(4)}</td>
        </tr>
      `);
      tb2.innerHTML = rows.join("");
    }
  }

  // Table 3: Active Case Atomic Charges (Hirshfeld & Mulliken), Forces & Bonds
  const tb3 = document.getElementById("pol-atoms-tbody");
  const meta3 = document.getElementById("pol-atoms-meta-summary");
  if (tb3) {
    if (!c || !c.metrics.atomRows.length) {
      if (meta3) meta3.textContent = "";
      tb3.innerHTML = `<tr><td colspan="9" style="text-align:center; padding:14px; color:#64748b;">Load a CASTEP <code>*.castep</code> file to inspect atomic Hirshfeld/Mulliken charges, forces &amp; bonds.</td></tr>`;
    } else {
      const m = c.metrics;
      const sumH = m.atomRows.reduce((s, a) => s + (a.hirshfeldQ || 0), 0);
      const sumM = m.atomRows.reduce((s, a) => s + (a.mullikenQ || 0), 0);
      if (meta3) {
        meta3.innerHTML = `<strong>${_ppEsc(c.name)}</strong> • Σq<sub>H</sub> = ${_polFmtSigned(sumH, 3)} e • Σq<sub>M</sub> = ${_polFmtSigned(sumM, 3)} e • max|F<sub>z</sub>| = ${m.maxFz.toFixed(5)} eV/Å`;
      }
      tb3.innerHTML = m.atomRows.map(a => {
        const dotCol = (PP_CPK[a.el] || { fill: "#64748b" }).fill;
        const bStr = a.bonds.length
          ? a.bonds.map(b => `${b.a === a.label ? b.b : b.a}: <strong>${b.lengthA.toFixed(4)} Å</strong> (${b.pop.toFixed(2)})`).join(" · ")
          : "—";
        const qColor = (q) => q === null ? "#64748b" : (q > 0.005 ? "#dc2626" : (q < -0.005 ? "#2563eb" : "#334155"));
        return `
          <tr>
            <td style="font-weight:700; white-space:nowrap;">
              <span style="display:inline-block; width:9px; height:9px; border-radius:50%; background:${dotCol}; border:1px solid #334155; margin-right:5px;"></span>${_ppEsc(a.label)}
            </td>
            <td style="font-family:ui-monospace, SFMono-Regular, Menlo, monospace; font-size:11.5px;">(${a.u.toFixed(4)}, ${a.v.toFixed(4)}, ${a.w.toFixed(4)})</td>
            <td style="font-variant-numeric:tabular-nums; font-weight:600;">${a.zSlabA.toFixed(4)}</td>
            <td style="font-variant-numeric:tabular-nums; font-weight:700; color:${qColor(a.hirshfeldQ)};">${a.hirshfeldQ !== null ? _polFmtSigned(a.hirshfeldQ, 3) : "—"}</td>
            <td style="font-variant-numeric:tabular-nums; font-weight:700; color:${qColor(a.mullikenQ)};">${a.mullikenQ !== null ? _polFmtSigned(a.mullikenQ, 3) : "—"}</td>
            <td style="font-variant-numeric:tabular-nums;">${a.fx !== null ? _polFmtSigned(a.fx, 5) : "—"}</td>
            <td style="font-variant-numeric:tabular-nums;">${a.fy !== null ? _polFmtSigned(a.fy, 5) : "—"}</td>
            <td style="font-variant-numeric:tabular-nums; font-weight:700; color:${qColor(a.fz)};">${a.fz !== null ? _polFmtSigned(a.fz, 5) : "—"}</td>
            <td style="font-size:11.5px; white-space:nowrap;">${bStr}</td>
          </tr>
        `;
      }).join("");
    }
  }

  // Table 4: Ferroelectric Symmetry, Spontaneous P_s & Switching Pathway Diagnostics
  const tbFe = document.getElementById("pol-fe-tbody");
  const metaFe = document.getElementById("pol-fe-meta-summary");
  if (tbFe) {
    if (!c) {
      if (metaFe) metaFe.textContent = "";
      tbFe.innerHTML = `<tr><td colspan="4" style="text-align:center; padding:14px; color:#64748b;">Load polarization or switching cases to inspect ferroelectric symmetry and barriers.</td></tr>`;
    } else {
      const m = c.metrics;
      const sym = m.symmetry || {};
      const fe = S.sweepSummary?.feSwitching;
      const meta = _polMetricMeta(S.unit, S.axis);
      if (metaFe) {
        metaFe.innerHTML = `<strong>${_ppEsc(c.name)}</strong> • ${_ppEsc(sym.centroLabel)} • ${_ppEsc(sym.polarLabel)}${fe?.detected ? ` • Double-Well Barrier E<sub>b</sub> = <strong>${fe.ebAvgMev.toFixed(2)} meV/f.u.</strong>` : ""}`;
      }
      const feRows = [
        ["Symmetry &amp; Centrosymmetry", `<strong>${_ppEsc(sym.centroLabel)}</strong>`, `SG ${_ppEsc(sym.sgStr)} • PG <strong>${_ppEsc(sym.pointGroup)}</strong> (${_ppEsc(sym.crystalSystem)})`, sym.deltaNcsRmsA !== null ? `Real-space inversion RMS δ<sub>NCS</sub> = ${sym.deltaNcsRmsA.toFixed(4)} Å (max ${sym.maxInvErrA.toFixed(4)} Å)` : "From crystallographic space group"],
        ["Polarity &amp; Piezoelectricity", `<strong>${_ppEsc(sym.polarLabel)}</strong>`, `Piezo: <strong>${sym.isPiezoAllowed ? "Allowed" : "Forbidden"}</strong> • σ<sub>h</sub>(z): ${sym.mirrorZBroken === null ? "—" : (sym.mirrorZBroken ? "Broken" : "Preserved")}`, `Symmetry-allowed polar axis: ${_ppEsc(sym.polarAxis)}`],
        ["Spontaneous Magnitude |P<sub>s</sub>|", `<strong>${_polFmtFixed(m.pMag2d, 3)} pC/m</strong>`, `${_polFmtFixed(m.pMag3d, 6)} C/m² • ${_polFmtFixed(m.pMagEff, 3)} μC/cm² • ${_polFmtFixed(m.muMagD, 4)} D`, `d<sub>eff</sub> = ${S.dEffA.toFixed(2)} Å • V = ${c.crys.vol.toFixed(2)} Å³`],
        ["Polarization Direction &amp; Tilt", `<strong>${_ppEsc(m.polOrientLabel)}</strong>`, `p̂ = (${m.dirVec.map(v => _polFmtSigned(v, 3)).join(", ")})`, `Tilt θ from z = ${Number.isFinite(m.tiltDeg) ? m.tiltDeg.toFixed(1) : "—"}° • Azimuth φ = ${Number.isFinite(m.azimDeg) ? m.azimDeg.toFixed(1) : "—"}°`],
        ["In-Plane P<sub>∥</sub> vs Out-of-Plane P<sub>⊥</sub>", `P<sub>∥</sub> = <strong>${_polFmtFixed(m.pInPlane2d, 3)}</strong> | P<sub>⊥</sub> = <strong>${_polFmtSigned(m.pOutPlane2d, 3)}</strong> pC/m`, `Share: ${Number.isFinite(m.inPlaneSharePct) ? m.inPlaneSharePct.toFixed(1) : "—"}% in-plane / ${Number.isFinite(m.outPlaneSharePct) ? m.outPlaneSharePct.toFixed(1) : "—"}% out-of-plane`, m.inPlaneQuantumReduced ? `Symmetry-reduced (PG ${_ppEsc(sym.pointGroup)} forbids in-plane P; raw Berry xy = ${_polFmtFixed(m.rawPInPlane2d, 1)} pC/m is ±n/3·P<sub>Q</sub> lattice quantum)` : `|P<sub>⊥</sub> / P<sub>∥</sub>| = ${m.pInPlane2d > 1e-4 ? (Math.abs(m.pOutPlane2d) / m.pInPlane2d).toFixed(3) : "∞"}`],
        ["Ionic vs Electronic Contribution", `Ionic: <strong>${_polFmtSigned(m.dIonRefVal, 3)}</strong> | Elec: <strong>${_polFmtSigned(m.dElRefVal, 3)}</strong> ${meta.unit}`, `Share (${_ppEsc(m.decompRefLabel)}): <strong>${Number.isFinite(m.ionSharePct) ? m.ionSharePct.toFixed(1) : "—"}%</strong> Ionic / <strong>${Number.isFinite(m.elSharePct) ? m.elSharePct.toFixed(1) : "—"}%</strong> Electronic`, (Number.isFinite(m.dIonRefVal) && Number.isFinite(m.dElRefVal)) ? ((m.dIonRefVal * m.dElRefVal >= 0) ? "Cooperative (electronic &amp; ionic reinforce)" : "Screening / opposing signs (check Berry branch quantum)") : "—"]
      ];
      if (fe?.detected) {
        feRows.push(
          ["Double-Well Switching Barrier E<sub>b</sub>", `<strong>${fe.ebAvgMev.toFixed(2)} meV/f.u.</strong> (${fe.ebPerAtomMev.toFixed(2)} meV/atom)`, `Forward E<sub>b</sub><sup>→</sup> = ${fe.ebFwdMev.toFixed(2)} meV • Reverse E<sub>b</sub><sup>←</sup> = ${fe.ebRevMev.toFixed(2)} meV`, `Well asymmetry ΔE = ${_polFmtSigned(fe.asymMev, 2)} meV • Saddle: ${_ppEsc(fe.cTS.name)} (${_ppEsc(fe.cTS.metrics.symmetry.shortTag)})`],
          ["Switchable Polarization ΔP<sub>s</sub>", `<strong>${fe.deltaPs_p2d.toFixed(3)} pC/m</strong> (${fe.deltaPs_peff.toFixed(3)} μC/cm²)`, `Total reversal 2P<sub>s</sub> = ${(2 * fe.deltaPs_p2d).toFixed(3)} pC/m • Δμ<sub>s</sub> = ${fe.deltaPs_muD.toFixed(4)} D`, `Left well: ${_polFmtSigned(fe.cLeft.metrics.p2dAxis, 2)} pC/m → Right well: ${_polFmtSigned(fe.cRight.metrics.p2dAxis, 2)} pC/m`],
          ["Switching Pathway Trajectory", `Total path s = <strong>${fe.totalPathDistA.toFixed(3)} Å</strong>`, `Max ion displacement: <strong>${_ppEsc(fe.mobileIonLabel)}</strong> (Δr = ${fe.maxSingleIonShiftA.toFixed(3)} Å)`, `${fe.nImages} images across switching coordinate`],
          ["Landau–Ginzburg–Devonshire (LGD)", fe.lgd ? `E<sub>c</sub><sup>LGD</sup> = <strong>${fe.lgd.ecMVcm.toFixed(2)} MV/cm</strong> (${fe.lgd.ecVA.toFixed(4)} V/Å)` : "Insufficient points for LGD fit", fe.lgd ? `R² = ${fe.lgd.r2.toFixed(5)} • E<sub>b</sub> / k<sub>B</sub>T(300K) = <strong>${fe.lgd.stabilityRatio.toFixed(1)}</strong>` : "—", fe.lgd ? `α = ${fe.lgd.alpha.toExponential(2)}, β = ${fe.lgd.beta.toExponential(2)}${fe.lgd.use6th ? `, γ = ${fe.lgd.gamma.toExponential(2)}` : ""}` : "Requires ≥ 5 pathway images"]
        );
      } else if (fe?.mode === "field_landscape") {
        feRows.push(
          ["Energy–Polarization Landscape", `<strong>${_ppEsc(fe.regimeLabel)}</strong>`, `Energy span ΔE = <strong>${fe.eSpanMev.toFixed(2)} meV/f.u.</strong> (${fe.nImages} cases)`, fe.zeroCrossX !== null ? `Polarization flips sign at compensation field X(P=0) = <strong>${_polFmtSigned(fe.zeroCrossX, 3)} ${_ppEsc(fe.useIndexCoord ? "" : S.paramUnit)}</strong>` : "Polarization does not reverse sign within the loaded sweep range"],
          ["Double-Well Switching Barrier E<sub>b</sub>", `<span style="color:#b45309; font-weight:700;">Requires zero-field NEB switching pathway</span>`, fe.hasVaryingExtEfield ? "Current dataset is an external electric-field sweep (Stark ΔE = −μ₀E − ½αE²)" : "Loaded energies do not form an interior barrier maximum between two minima", "Load zero-field NEB / distortion images (−P<sub>s</sub> → PE saddle → +P<sub>s</sub>) to extract E<sub>b</sub>"]
        );
      } else {
        feRows.push(["Switching Barrier &amp; Double-Well", `<span style="color:#64748b;">Single structure loaded</span>`, "Load ≥ 2 E-field cases for E(P) landscape, or ≥ 3 zero-field NEB images for double-well E<sub>b</sub>", "—"]);
      }
      tbFe.innerHTML = feRows.map(([prop, val, det, note]) => `
        <tr>
          <td style="font-weight:700; color:#2a1f18;">${prop}</td>
          <td style="font-variant-numeric:tabular-nums; color:#3730a3;">${val}</td>
          <td style="font-variant-numeric:tabular-nums; color:#334155;">${det}</td>
          <td style="font-size:11.5px; color:#5c493c;">${note}</td>
        </tr>
      `).join("");
    }
  }
}

function renderPolSweepAll() {
  if (window.POL_SWEEP_STATE.cases.length && !window.POL_SWEEP_STATE.cases[0].metrics) {
    _polRecomputeAll();
  }
  _polRenderWorkspaceBox();
  _polRenderSummaryAndKpis();
  _polDrawMainCanvas();
  _polRenderTables();
}
window.renderPolSweepAll = renderPolSweepAll;

function initPolSweepTab() {
  const S = window.POL_SWEEP_STATE;
  if (S.bound) return;
  const dz = document.getElementById("pol-dropzone");
  if (dz) {
    dz.addEventListener("dragover", (e) => { e.preventDefault(); dz.classList.add("drag-over"); });
    dz.addEventListener("dragleave", () => dz.classList.remove("drag-over"));
    dz.addEventListener("drop", async (e) => {
      e.preventDefault();
      dz.classList.remove("drag-over");
      const files = (typeof _trCollectDroppedFiles === "function")
        ? await _trCollectDroppedFiles(e.dataTransfer)
        : Array.from(e.dataTransfer?.files || []);
      if (files.length) await loadPolSweepFileList(files, true);
    });
  }
  const canvas = document.getElementById("pol-main-canvas");
  if (canvas) {
    canvas.addEventListener("mousemove", _polHandleCanvasHover);
    canvas.addEventListener("mouseleave", () => {
      const rd = document.getElementById("pol-plot-readout");
      if (rd && S.cases.length) {
        rd.innerHTML = "Hover over any panel to inspect polarization, dipole, or potential values.";
      }
    });
    if (typeof CASTEP_PLOT_CTX_SPECS !== "undefined" && !CASTEP_PLOT_CTX_SPECS["pol-main-canvas"]) {
      CASTEP_PLOT_CTX_SPECS["pol-main-canvas"] = {
        label: "Polarization, Dipole & Dielectric Response",
        pngName: "CASTEP_Polarization_Sweep.png",
        dataItems: []
      };
    }
    canvas.title = "Ctrl+Scroll: Zoom • Left-Drag: Box Zoom • Middle-Drag: Pan • Double-Click: Reset Sub-Figure • Right-Click: Copy HD/TSV";
    canvas.addEventListener("contextmenu", (ev) => {
      if (typeof showCastepPlotContextMenu === "function") {
        ev.preventDefault();
        showCastepPlotContextMenu("pol-main-canvas", ev.clientX, ev.clientY);
      }
    });
    if (typeof PlotViewportEngine !== "undefined") {
      PlotViewportEngine.attach(canvas, {
        isActive: () => S.cases.length > 0,
        getViewKey: () => S.activeView || "sweep_p",
        getPanels: () => canvas._vpPanels || [],
        onRender: () => _polDrawMainCanvas()
      });
    }
  }
  let resizeTimer = 0;
  window.addEventListener("resize", () => {
    if (window.TOPO_RASHBA_STATE?.activeSubTab !== "polarization") return;
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => _polDrawMainCanvas(), 120);
  });
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => {
      if (window.TOPO_RASHBA_STATE?.activeSubTab === "polarization") _polDrawMainCanvas();
    });
  }
  S.bound = true;
}
window.initPolSweepTab = initPolSweepTab;

// ============================================================================
// Export Suite: Copy HD PNG, Copy TSV, PNG, CSV & Multi-Sheet Excel (.xlsx)
// ============================================================================

function _polBuildSweepExportTable() {
  const S = window.POL_SWEEP_STATE;
  const headers = [
    "Case", `${S.paramName} (${S.paramUnit})`,
    "Pz_Cm2", "P2D_z_pCm", "Dipole_mu_z_D", "Dipole_mu_z_eA", "Peff_z_uCcm2",
    "Px_Cm2", "Py_Cm2", "DeltaPhi_Berry_eV", "DeltaPhi_ESP_eV",
    "DipoleCorr_meV", "Ecor_eV", "Ef_eV", "Hirshfeld_mu_z_D", "Mulliken_mu_z_D", "Max_Fz_eVA"
  ];
  const rows = S.cases.map(c => {
    const m = c.metrics;
    return [
      c.name,
      Number(_polCleanZero(c.paramVal, 6)),
      Number.isFinite(m.unwrappedP3dZ) ? Number(m.unwrappedP3dZ.toFixed(6)) : "",
      Number.isFinite(m.p2dZ) ? Number(m.p2dZ.toFixed(4)) : "",
      Number.isFinite(m.muDZ) ? Number(m.muDZ.toFixed(5)) : "",
      Number.isFinite(m.muEaZ) ? Number(m.muEaZ.toFixed(6)) : "",
      Number.isFinite(m.pEffZ) ? Number(m.pEffZ.toFixed(4)) : "",
      m.cart ? Number(m.cart.total[0].toFixed(6)) : "",
      m.cart ? Number(m.cart.total[1].toFixed(6)) : "",
      Number.isFinite(m.dPhiBerryEv) ? Number(m.dPhiBerryEv.toFixed(5)) : "",
      m.dPhiEspEv !== null ? Number(m.dPhiEspEv.toFixed(5)) : "",
      m.dipCorrMev !== null ? Number(m.dipCorrMev.toFixed(4)) : "",
      m.eCorEv !== null ? Number(m.eCorEv.toFixed(6)) : "",
      m.fermiEv !== null ? Number(m.fermiEv.toFixed(5)) : "",
      m.hirshDip ? Number(m.hirshDip.muDebye.toFixed(5)) : "",
      m.mullDip ? Number(m.mullDip.muDebye.toFixed(5)) : "",
      Number(m.maxFz.toFixed(6))
    ];
  });
  return { title: "CASTEP Polarization Sweep", headers, rows };
}

async function copyPolSweepImageHD() {
  const canvas = document.getElementById("pol-main-canvas");
  if (!canvas || !window.POL_SWEEP_STATE.cases.length) return;
  try {
    const blob = await new Promise(res => canvas.toBlob(res, "image/png"));
    if (blob && navigator.clipboard && window.ClipboardItem) {
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
      if (typeof showToast === "function") showToast("Copied High-DPI Polarization figure to clipboard!", "success");
      return;
    }
  } catch (e) {}
  exportPolSweepPNG();
}
window.copyPolSweepImageHD = copyPolSweepImageHD;

async function copyPolSweepTSV() {
  if (!window.POL_SWEEP_STATE.cases.length) return;
  const tbl = _polBuildSweepExportTable();
  const tsv = [tbl.headers.join("\t"), ...tbl.rows.map(r => r.join("\t"))].join("\n");
  try {
    await navigator.clipboard.writeText(tsv);
    if (typeof showToast === "function") showToast(`Copied ${tbl.rows.length} Polarization sweep rows (TSV)!`, "success");
  } catch {
    if (typeof showToast === "function") showToast(`Prepared ${tbl.rows.length} rows.`, "info");
  }
}
window.copyPolSweepTSV = copyPolSweepTSV;

function exportPolSweepPNG() {
  const canvas = document.getElementById("pol-main-canvas");
  const S = window.POL_SWEEP_STATE;
  if (!canvas || !S.cases.length) return;
  const c = S.cases[S.activeCaseIdx] || S.cases[0];
  const a = document.createElement("a");
  a.href = canvas.toDataURL("image/png");
  a.download = `${c.crys.formula}_Polarization_${S.activeView}.png`;
  a.click();
}
window.exportPolSweepPNG = exportPolSweepPNG;

function exportPolSweepCSV() {
  const S = window.POL_SWEEP_STATE;
  if (!S.cases.length) return;
  const c = S.cases[S.activeCaseIdx] || S.cases[0];
  const tbl = _polBuildSweepExportTable();
  const csv = [tbl.headers.join(","), ...tbl.rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(","))].join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  if (typeof triggerBlobDownload === "function") {
    triggerBlobDownload(blob, `${c.crys.formula}_Polarization_Sweep.csv`);
  } else {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${c.crys.formula}_Polarization_Sweep.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1500);
  }
}
window.exportPolSweepCSV = exportPolSweepCSV;

function exportPolSweepXLSX() {
  const S = window.POL_SWEEP_STATE;
  if (!S.cases.length) return;
  if (typeof buildXlsxBlob !== "function") { exportPolSweepCSV(); return; }
  const c = S.cases[S.activeCaseIdx] || S.cases[0];
  const sum = S.sweepSummary || {};
  const sheets = [{ name: "Polarization_Sweep", ..._polBuildSweepExportTable() }];

  const respRows = [
    ["Material", c.crys.formula, ""],
    ["Space Group", c.polar.spaceGroup || "", ""],
    ["Point Group", c.metrics.symmetry?.pointGroup || "", ""],
    ["Centrosymmetry", c.metrics.symmetry?.centroLabel || "", ""],
    ["Polarity", c.metrics.symmetry?.polarLabel || "", ""],
    ["Inversion RMS delta_NCS", c.metrics.symmetry?.deltaNcsRmsA !== null ? Number(c.metrics.symmetry.deltaNcsRmsA.toFixed(5)) : "", "A"],
    ["Spontaneous |P_2D|", Number.isFinite(c.metrics.pMag2d) ? Number(c.metrics.pMag2d.toFixed(4)) : "", "pC/m"],
    ["In-Plane P_parallel", Number.isFinite(c.metrics.pInPlane2d) ? Number(c.metrics.pInPlane2d.toFixed(4)) : "", "pC/m"],
    ["Out-of-Plane P_perp", Number.isFinite(c.metrics.pOutPlane2d) ? Number(c.metrics.pOutPlane2d.toFixed(4)) : "", "pC/m"],
    ["Polar Tilt Angle theta", Number.isFinite(c.metrics.tiltDeg) ? Number(c.metrics.tiltDeg.toFixed(2)) : "", "deg"],
    ["Active Axis", S.axis.toUpperCase(), ""],
    ["Effective Slab d_eff", S.dEffA, "A"],
    ["Polarizability alpha", sum.alphaD_VA !== null ? Number(sum.alphaD_VA.toFixed(5)) : "", "D/(V/A)"],
    ["Volume Polarizability alpha_vol", sum.alphaVolA3 !== null ? Number(sum.alphaVolA3.toFixed(4)) : "", "A^3"],
    ["2D Susceptibility chi_2D", sum.chi2dA !== null ? Number(sum.chi2dA.toFixed(4)) : "", "A"],
    [`Effective Dielectric ${sum.epsLabel || "eps_r"}`, sum.epsEff !== null ? Number(sum.epsEff.toFixed(4)) : "", ""],
    ["Fit R^2", sum.r2Primary !== null ? Number(sum.r2Primary.toFixed(6)) : "", ""]
  ];
  if (sum.feSwitching?.detected) {
    const fe = sum.feSwitching;
    respRows.push(
      ["FE Barrier E_b (avg)", Number(fe.ebAvgMev.toFixed(4)), "meV/f.u."],
      ["FE Barrier E_b / atom", Number(fe.ebPerAtomMev.toFixed(4)), "meV/atom"],
      ["FE Barrier Forward", Number(fe.ebFwdMev.toFixed(4)), "meV/f.u."],
      ["FE Barrier Reverse", Number(fe.ebRevMev.toFixed(4)), "meV/f.u."],
      ["Switchable Delta P_s", Number(fe.deltaPs_p2d.toFixed(4)), "pC/m"],
      ["Total Switching Path s", Number(fe.totalPathDistA.toFixed(4)), "A"],
      ["Mobile Ion Shift", Number(fe.maxSingleIonShiftA.toFixed(4)), `A (${fe.mobileIonLabel})`],
      ["Intrinsic Coercive Field E_c (LGD)", fe.lgd ? Number(fe.lgd.ecMVcm.toFixed(4)) : "", "MV/cm"]
    );
  }
  sheets.push({ name: "Ferroelectric_Dielectric", headers: ["Metric", "Value", "Units"], rows: respRows });

  if (c.metrics.hasBerry) {
    const bRows = (c.polar.recipRows || []).map(r => [r.label, r.elec, r.ionic, r.total, r.quantum]);
    ["x", "y", "z"].forEach((ax, i) => {
      bRows.push([`Cart_${ax}`, c.metrics.cart.elec[i], c.metrics.cart.ionic[i], c.metrics.cart.total[i], _polAxisQuantumCm2(c.polar, c.crys, ax)]);
    });
    sheets.push({ name: "Active_Berry_Basis", headers: ["Axis", "Electronic_Cm2", "Ionic_Cm2", "Total_Cm2", "Quantum_Cm2"], rows: bRows });
  }

  if (c.metrics.atomRows.length) {
    sheets.push({
      name: "Active_Atoms_Forces",
      headers: ["Atom", "u", "v", "w", "z_A", "Hirshfeld_q_e", "Mulliken_q_e", "Fx_eVA", "Fy_eVA", "Fz_eVA"],
      rows: c.metrics.atomRows.map(a => [a.label, a.u, a.v, a.w, Number(a.zSlabA.toFixed(5)), a.hirshfeldQ ?? "", a.mullikenQ ?? "", a.fx ?? "", a.fy ?? "", a.fz ?? ""])
    });
  }

  const blob = buildXlsxBlob(sheets);
  if (blob && typeof triggerBlobDownload === "function") {
    triggerBlobDownload(blob, `${c.crys.formula}_Polarization_Sweep.xlsx`);
    if (typeof showToast === "function") showToast(`Exported ${sheets.length}-sheet Excel workbook!`, "success");
  }
}
window.exportPolSweepXLSX = exportPolSweepXLSX;
