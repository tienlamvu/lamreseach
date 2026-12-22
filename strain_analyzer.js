// ============================================================================
// POST-DATA PROCESSING — SUB-TAB 7: CASTEP STRAIN ENGINEERING & MULTI-PROPERTY
// POST-PROCESSING STUDIO (v349)
// Supports: Biaxial, Uniaxial-X (Zigzag), Uniaxial-Y (Armchair), In-Plane Shear,
//           Out-of-Plane Vertical (z), and Hydrostatic / Volumetric Strain.
// Inputs:   Multi-folder CASTEP runs (*.castep, *_BandStr.bands, *_Optics.bands,
//           *.ome_bin, *.cell, *.param, *.xcd, optical CSV/DAT) — auto-merges
//           GeomOpt + Energy + BandStr + Optics subfolders per strain point and
//           safely disambiguates identical leaf folder names across uploads.
// Outputs:  Band Gap Eg(ε) & Direct/Indirect/Metal Transitions, VBM/CBM Shifts &
//           Deformation Potentials (Dv, Dc, Dg), Effective Masses (me*, mh*),
//           Strain Energy ΔE(ε), Elastic Moduli (Y2D, Ybi, G2D, B0), Stress-Strain
//           σ(ε) & Ideal Strength, Poisson's Ratio ν, Thickness/Buckling/Bonds,
//           Spin/SOC/Valley/Rashba Splitting & Magnetic Moment M(ε), High-Symmetry
//           k-Point Tracking (Γ, M, K, K'), Full Optical & Absorption Spectra
//           (α, A2D, ε1, ε2, n, k, R, L, σ1) & Redshift/Blueshift Analysis, plus
//           Publication 4× HD PNG, TSV/Origin Copy, CSV & Multi-Sheet Excel Export.
// ============================================================================

const STN_EV_A2_TO_NM = 16.02176634;
const STN_EV_A3_TO_GPA = 160.2176634;
const STN_HBAR2_OVER_M0 = 7.619964; // eV * A^2
const STN_ALPHA_MS_CONST = 16131.087;

const STN_MODE_META = {
  biaxial: {
    key: "biaxial",
    label: "Biaxial In-Plane (ε_xx = ε_yy)",
    shortLabel: "Biaxial ε",
    axisLabel: "Biaxial Strain ε (%)",
    symbol: "ε",
    modulusName: "Biaxial Modulus Y_bi (C₁₁+C₁₂)",
    modulusSym: "Y_{bi}",
    modulusUnit2D: "N/m",
    poissonName: "Out-of-Plane ν_z (-Δh/h₀ε)"
  },
  uniaxial_x: {
    key: "uniaxial_x",
    label: "Uniaxial-X / Zigzag (ε_xx)",
    shortLabel: "Uniaxial ε_x",
    axisLabel: "Uniaxial-X Strain ε_{xx} (%)",
    symbol: "ε_x",
    modulusName: "Young's Modulus Y_x (2D)",
    modulusSym: "Y_{2D,x}",
    modulusUnit2D: "N/m",
    poissonName: "In-Plane Poisson ν_xy (-ε_yy/ε_xx)"
  },
  uniaxial_y: {
    key: "uniaxial_y",
    label: "Uniaxial-Y / Armchair (ε_yy)",
    shortLabel: "Uniaxial ε_y",
    axisLabel: "Uniaxial-Y Strain ε_{yy} (%)",
    symbol: "ε_y",
    modulusName: "Young's Modulus Y_y (2D)",
    modulusSym: "Y_{2D,y}",
    modulusUnit2D: "N/m",
    poissonName: "In-Plane Poisson ν_yx (-ε_xx/ε_yy)"
  },
  shear_xy: {
    key: "shear_xy",
    label: "In-Plane Shear (γ_xy)",
    shortLabel: "Shear γ_xy",
    axisLabel: "Shear Strain γ_{xy} (%)",
    symbol: "γ_xy",
    modulusName: "Shear Modulus G_2D (C₆₆)",
    modulusSym: "G_{2D}",
    modulusUnit2D: "N/m",
    poissonName: "Lattice Angle Shift Δγ (°)"
  },
  vertical_z: {
    key: "vertical_z",
    label: "Out-of-Plane / Interlayer (ε_zz)",
    shortLabel: "Vertical ε_z",
    axisLabel: "Vertical Strain ε_{zz} (%)",
    symbol: "ε_z",
    modulusName: "Out-of-Plane Stiffness C₃₃",
    modulusSym: "C_{33}",
    modulusUnit2D: "GPa",
    poissonName: "In-Plane Coupling ν_zx (-ε_xx/ε_zz)"
  },
  hydrostatic: {
    key: "hydrostatic",
    label: "Hydrostatic / Volumetric (ε_V)",
    shortLabel: "Hydrostatic ε_V",
    axisLabel: "Volumetric Strain ΔV/V₀ (%)",
    symbol: "ε_V",
    modulusName: "Bulk Modulus B₀ (EOS)",
    modulusSym: "B_{0}",
    modulusUnit2D: "GPa",
    poissonName: "Pressure Derivative B₀′"
  }
};

window.STRAIN_ANALYZER_STATE = {
  cases: [],
  activeCaseIdx: 0,
  refCaseId: null,
  strainMode: "biaxial",        // "biaxial" | "uniaxial_x" | "uniaxial_y" | "shear_xy" | "vertical_z" | "hydrostatic"
  strainSource: "auto",         // "auto" (lattice vs 0% ref -> fallback folder) | "lattice" | "folder"
  activeView: "summary_4panel", // "summary_4panel" | "gap_edges" | "energy_mech" | "splitting_mag" | "optics_overlay" | "optics_active"
  spectrumQty: "alpha",         // "alpha" | "abs2d" | "eps2" | "eps1" | "n" | "k" | "reflectivity" | "loss" | "sigma1"
  polMode: "inplane",           // "inplane" | "outplane" | "poly"
  emaxEv: 8.0,
  smearingEv: 0.12,
  scissorsEv: 0.0,
  dEffA: 6.50,
  use2dRenorm: true,
  fitMode: "quad",              // "quad" | "linear" | "none"
  showVisibleBand: true,
  showTransitions: true,
  showLabels: false,
  sortAsc: true,
  uploadBatchCounter: 0,
  bound: false,
  summary: null,
  panelGeoms: []
};

// ---------------- Formatting & Math Helpers ----------------

function _stnEsc(s) {
  return String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function _stnFmtFormulaHtml(f) {
  return _stnEsc(f || "Material").replace(/([A-Za-z\)])(\d+)/g, "$1<sub>$2</sub>");
}

function _stnCleanZero(v, dec = 4) {
  if (!Number.isFinite(v)) return 0;
  return Math.abs(v) < 0.5 * Math.pow(10, -dec) ? 0 : v;
}

function _stnFmt(v, dec = 3) {
  if (!Number.isFinite(v)) return "—";
  return _stnCleanZero(v, dec).toFixed(dec);
}

function _stnFmtSigned(v, dec = 2) {
  if (!Number.isFinite(v)) return "—";
  const c = _stnCleanZero(v, dec);
  return (c > 0 ? "+" : "") + c.toFixed(dec);
}

function _stnPubMinus(s) {
  return String(s ?? "").replace(/-/g, "\u2212");
}

function _stnGetPlotStyle() {
  if (typeof getCastepPlotStyle === "function") return getCastepPlotStyle();
  return {
    preset: "journal_tnr",
    fontFamily: '"Times New Roman", Times, Georgia, serif',
    titleSize: 14,
    axisLabelSize: 13,
    tickSize: 11.5,
    legendSize: 10.5,
    borderWidth: 1.7,
    lineWidth: 2.0,
    tickDir: "in",
    gridMode: "subtle",
    inkColor: "#000000",
    boldAxes: true,
    exportScale: 4
  };
}

function _stnDrawSci(ctx, text, x, y) {
  if (typeof drawSciText === "function") drawSciText(ctx, text, x, y);
  else ctx.fillText(String(text || "").replace(/[_^{}]/g, ""), x, y);
}

function _stnMeasureSci(ctx, text) {
  if (typeof measureSciText === "function") return measureSciText(ctx, text);
  return ctx.measureText(String(text || "").replace(/[_^{}]/g, "")).width;
}

function _stnNiceTicks(lo, hi, count = 5) {
  if (typeof _polNiceTicks === "function") return _polNiceTicks(lo, hi, count);
  if (!Number.isFinite(lo) || !Number.isFinite(hi) || hi <= lo) return { ticks: [0, 1], step: 1 };
  const span = hi - lo;
  const raw = span / Math.max(2, count);
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const norm = raw / mag;
  const mult = norm <= 1.2 ? 1 : (norm <= 2.5 ? 2 : (norm <= 5.5 ? 5 : 10));
  const step = mult * mag;
  const start = Math.ceil((lo - step * 1e-6) / step) * step;
  const ticks = [];
  for (let v = start; v <= hi + step * 1e-6 && ticks.length < 18; v += step) {
    ticks.push(Math.abs(v) < step * 1e-6 ? 0 : Number(v.toPrecision(10)));
  }
  return { ticks: ticks.length ? ticks : [lo, hi], step };
}

function _stnFmtTick(v, step) {
  if (!Number.isFinite(v)) return "";
  if (Math.abs(v) < 1e-9) return "0";
  const dec = step >= 1 ? 0 : (step >= 0.1 ? 1 : (step >= 0.01 ? 2 : 3));
  return _stnPubMinus(v.toFixed(dec).replace(/\.0+$/, "").replace(/(\.\d*?)0+$/, "$1"));
}

function _stnSolvePolyFit(xs, ys, deg) {
  if (typeof _optSolvePolyFit === "function") return _optSolvePolyFit(xs, ys, deg);
  const n = xs.length;
  if (n <= deg) return null;
  const m = deg + 1;
  const A = Array.from({ length: m }, () => new Array(m + 1).fill(0));
  for (let i = 0; i < m; i++) {
    for (let j = 0; j < m; j++) {
      let s = 0;
      for (let k = 0; k < n; k++) s += Math.pow(xs[k], i + j);
      A[i][j] = s;
    }
    let b = 0;
    for (let k = 0; k < n; k++) b += ys[k] * Math.pow(xs[k], i);
    A[i][m] = b;
  }
  for (let col = 0; col < m; col++) {
    let piv = col;
    for (let r = col + 1; r < m; r++) if (Math.abs(A[r][col]) > Math.abs(A[piv][col])) piv = r;
    if (Math.abs(A[piv][col]) < 1e-18) return null;
    [A[col], A[piv]] = [A[piv], A[col]];
    const d = A[col][col];
    for (let j = col; j <= m; j++) A[col][j] /= d;
    for (let r = 0; r < m; r++) {
      if (r === col) continue;
      const f = A[r][col];
      for (let j = col; j <= m; j++) A[r][j] -= f * A[col][j];
    }
  }
  const coeffs = A.map(row => row[m]);
  const meanY = ys.reduce((a, b) => a + b, 0) / n;
  let ssTot = 0, ssRes = 0;
  for (let k = 0; k < n; k++) {
    let yh = 0;
    for (let j = 0; j < m; j++) yh += coeffs[j] * Math.pow(xs[k], j);
    ssTot += (ys[k] - meanY) ** 2;
    ssRes += (ys[k] - yh) ** 2;
  }
  const r2 = ssTot > 1e-18 ? Math.max(0, 1 - ssRes / ssTot) : 1;
  return { coeffs, r2 };
}

function _stnRampColor(idx, total) {
  if (typeof _optRampColor === "function") return _optRampColor(idx, total);
  const stops = ["#1d4ed8", "#0284c7", "#0d9488", "#16a34a", "#d97706", "#ea580c", "#dc2626"];
  if (total <= 1) return stops[3];
  const t = Math.max(0, Math.min(1, idx / (total - 1)));
  const pos = t * (stops.length - 1);
  const i0 = Math.floor(pos), i1 = Math.min(stops.length - 1, i0 + 1);
  const f = pos - i0;
  const h2r = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const c0 = h2r(stops[i0]), c1 = h2r(stops[i1]);
  const r = Math.round(c0[0] + (c1[0] - c0[0]) * f);
  const g = Math.round(c0[1] + (c1[1] - c0[1]) * f);
  const b = Math.round(c0[2] + (c1[2] - c0[2]) * f);
  return `rgb(${r},${g},${b})`;
}

function _stnQtyMeta(qty) {
  if (typeof _optQtyMeta === "function") return _optQtyMeta(qty);
  const map = {
    alpha:        { label: "Absorption α(ω)",            sci: "α(ω)",           unit: "10⁴ cm⁻¹",   yAxis: "Absorption α(ω) (10^{4} cm^{-1})", scale: 1e-4 },
    abs2d:        { label: "2D Sheet Absorbance A₂D(ω)", sci: "A_{2D}(ω)",      unit: "%",          yAxis: "2D Absorbance A_{2D}(ω) (%)" },
    eps2:         { label: "Imag Dielectric ε₂(ω)",      sci: "ε_{2}(ω)",       unit: "",           yAxis: "Imaginary Dielectric ε_{2}(ω)" },
    eps1:         { label: "Real Dielectric ε₁(ω)",      sci: "ε_{1}(ω)",       unit: "",           yAxis: "Real Dielectric ε_{1}(ω)" },
    n:            { label: "Refractive Index n(ω)",      sci: "n(ω)",           unit: "",           yAxis: "Refractive Index n(ω)" },
    k:            { label: "Extinction Coeff k(ω)",      sci: "k(ω)",           unit: "",           yAxis: "Extinction Coefficient k(ω)" },
    reflectivity: { label: "Reflectivity R(ω)",          sci: "R(ω)",           unit: "%",          yAxis: "Reflectivity R(ω) (%)", scale: 100.0 },
    loss:         { label: "Loss Function L(ω)",         sci: "L(ω)",           unit: "",           yAxis: "Energy Loss Function L(ω)" },
    sigma1:       { label: "Optical Cond. σ₁(ω)",        sci: "σ_{1}(ω)",       unit: "10³ S/cm",   yAxis: "Optical Conductivity σ_{1} (10^{3} S/cm)", scale: 1e-3 }
  };
  return map[qty] || map.alpha;
}

// ---------------- CASTEP Physics Parsers (Stress, Energy, Magnetism, Geometry, Bands, Splitting) ----------------

function _stnParseCastepStressAndThermo(castepText) {
  const s = String(castepText || "").replace(/\r\n/g, "\n");
  const out = {
    totalEnergyEv: null,
    freeEnergyEv: null,
    dispEnergyEv: null,
    fermiEv: null,
    stressGpa: null,       // { xx, yy, zz, xy, xz, yz, pressure }
    netSpinMag: null,      // Integrated Spin Density (mu_B)
    absSpinMag: null,      // Integrated |Spin Density| (mu_B)
    maxAtomSpin: null,
    mullikenSpins: [],
    isSoc: false,
    isSpinPol: false,
    nAtoms: null,
    spaceGroup: "",
    functional: "",
    cutoffEv: null,
    vectors: null,
    lattice: null,
    atoms: []
  };
  if (!s) return out;

  // Reuse core parseCastepOutputLog when available
  if (typeof parseCastepOutputLog === "function") {
    try {
      const log = parseCastepOutputLog(s);
      if (Number.isFinite(log.totalEnergyEv)) out.totalEnergyEv = log.totalEnergyEv;
      if (Number.isFinite(log.dispersionEnergyEv)) out.dispEnergyEv = log.dispersionEnergyEv;
      if (Number.isFinite(log.fermiEnergyEv)) out.fermiEv = log.fermiEnergyEv;
      if (log.vectors) out.vectors = log.vectors;
      if (log.lattice) out.lattice = log.lattice;
      if (Array.isArray(log.atoms) && log.atoms.length) {
        out.atoms = log.atoms;
        out.nAtoms = log.atoms.length;
      }
      out.spaceGroup = log.spaceGroup || "";
      out.functional = log.functional || "";
      out.cutoffEv = log.cutoffEv || null;
    } catch (_) {}
  }

  // Fallback / authoritatively pick final enthalpy / dispersion-corrected energy / 0K energy
  const eDispMatches = [...s.matchAll(/Dispersion\s+corrected\s+final\s+(?:free\s+)?energy[\*\s,]*E(?:cor)?\s*=\s*([+-]?[\d.eE+-]+)\s*eV/gi)];
  if (eDispMatches.length) {
    const v = parseFloat(eDispMatches[eDispMatches.length - 1][1]);
    if (Number.isFinite(v)) out.dispEnergyEv = v;
  }
  const eFinMatches = [...s.matchAll(/Final\s+energy(?:,\s*E)?\s*=\s*([+-]?[\d.eE+-]+)\s*eV/gi)];
  if (eFinMatches.length) {
    const v = parseFloat(eFinMatches[eFinMatches.length - 1][1]);
    if (Number.isFinite(v)) out.totalEnergyEv = v;
  }
  const eFreeMatches = [...s.matchAll(/Final\s+free\s+energy\s*\(E-TS\)\s*=\s*([+-]?[\d.eE+-]+)\s*eV/gi)];
  if (eFreeMatches.length) {
    const v = parseFloat(eFreeMatches[eFreeMatches.length - 1][1]);
    if (Number.isFinite(v)) out.freeEnergyEv = v;
  }
  if (!Number.isFinite(out.totalEnergyEv) && Number.isFinite(out.freeEnergyEv)) {
    out.totalEnergyEv = out.freeEnergyEv;
  }
  // Prefer dispersion-corrected energy when DFT-D is active!
  if (Number.isFinite(out.dispEnergyEv)) {
    out.totalEnergyEv = out.dispEnergyEv;
  }

  // Spin treatment & SOC detection
  out.isSoc = /spin_orbit_coupling\s*[:=]\s*true|spin\s+treatment\s*:\s*vector|relativistic\s+treatment\s*:\s*Dirac|non-?collinear/i.test(s);
  out.isSpinPol = out.isSoc || /treat\s+system\s+as\s+spin-?polarized\s*:\s*true|spin\s+polarized\s*:\s*true/i.test(s);

  // Integrated Spin Density (mu_B)
  const magM = [...s.matchAll(/Integrated\s+Spin\s+Density\s*[:=]\s*([+-]?[\d.eE+-]+)/gi)];
  if (magM.length) {
    const v = parseFloat(magM[magM.length - 1][1]);
    if (Number.isFinite(v)) out.netSpinMag = v;
  }
  const absMagM = [...s.matchAll(/Integrated\s+\|Spin\s+Density\|\s*[:=]\s*([+-]?[\d.eE+-]+)/gi)];
  if (absMagM.length) {
    const v = parseFloat(absMagM[absMagM.length - 1][1]);
    if (Number.isFinite(v)) out.absSpinMag = v;
  }

  // Mulliken atomic spin populations
  if (typeof parseCastepMullikenAnalysis === "function") {
    try {
      const mul = parseCastepMullikenAnalysis(s);
      if (mul && Array.isArray(mul.atoms) && mul.atoms.length) {
        const spins = mul.atoms.map(a => Number(a.spin)).filter(Number.isFinite);
        if (spins.length) {
          out.mullikenSpins = mul.atoms.map(a => ({ label: `${a.species}${a.ion}`, spin: Number(a.spin) || 0, charge: Number(a.charge) || 0 }));
          out.maxAtomSpin = Math.max(...spins.map(Math.abs));
        }
      }
    } catch (_) {}
  }

  // Symmetrised Stress Tensor (take LAST occurrence for final relaxed structure!)
  const stressRe = /Cartesian\s+components\s*\(GPa\)[\s\S]{0,140}?\*\s*x\s+([+-]?[\d.]+)\s+([+-]?[\d.]+)\s+([+-]?[\d.]+)\s*\*[\s\S]{0,40}?\*\s*y\s+([+-]?[\d.]+)\s+([+-]?[\d.]+)\s+([+-]?[\d.]+)\s*\*[\s\S]{0,40}?\*\s*z\s+([+-]?[\d.]+)\s+([+-]?[\d.]+)\s+([+-]?[\d.]+)\s*\*/gi;
  let sm;
  while ((sm = stressRe.exec(s)) !== null) {
    const xx = parseFloat(sm[1]), xy = parseFloat(sm[2]), xz = parseFloat(sm[3]);
    const yy = parseFloat(sm[5]), yz = parseFloat(sm[6]), zz = parseFloat(sm[9]);
    if ([xx, yy, zz, xy].every(Number.isFinite)) {
      out.stressGpa = { xx, yy, zz, xy, xz, yz, pressure: -(xx + yy + zz) / 3 };
    }
  }
  const pMatches = [...s.matchAll(/\*\s*Pressure:\s*([+-]?[\d.]+)\s*\*/gi)];
  if (pMatches.length && out.stressGpa) {
    const pv = parseFloat(pMatches[pMatches.length - 1][1]);
    if (Number.isFinite(pv)) out.stressGpa.pressure = pv;
  }

  // Total number of ions fallback
  if (!out.nAtoms) {
    const ionM = s.match(/Total\s+number\s+of\s+ions\s+in\s+cell\s*=\s*(\d+)/i);
    if (ionM) out.nAtoms = parseInt(ionM[1], 10);
  }
  return out;
}

function _stnComputeStructureMetrics(vectors, atoms) {
  const res = {
    a: null, b: null, c: null, alpha: 90, beta: 90, gamma: 90,
    areaXY: null, volume: null, thicknessA: null, meanBondA: null, minBondA: null,
    formula: ""
  };
  if (!Array.isArray(vectors) || vectors.length < 3) return res;
  const vA = vectors[0], vB = vectors[1], vC = vectors[2];
  const norm = (v) => Math.hypot(v[0], v[1], v[2]);
  const dot = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
  const cross = (u, v) => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  res.a = norm(vA);
  res.b = norm(vB);
  res.c = norm(vC);
  const clamp = (x) => Math.max(-1, Math.min(1, x));
  res.alpha = Math.acos(clamp(dot(vB, vC) / (res.b * res.c || 1))) * 180 / Math.PI;
  res.beta  = Math.acos(clamp(dot(vA, vC) / (res.a * res.c || 1))) * 180 / Math.PI;
  res.gamma = Math.acos(clamp(dot(vA, vB) / (res.a * res.b || 1))) * 180 / Math.PI;
  const cr = cross(vA, vB);
  res.areaXY = norm(cr);
  res.volume = Math.abs(dot(cr, vC));

  if (Array.isArray(atoms) && atoms.length >= 2) {
    // Formula
    const counts = {};
    atoms.forEach(at => {
      const el = String(at.element || at.el || "X").replace(/[^A-Za-z]/g, "");
      if (el) counts[el] = (counts[el] || 0) + 1;
    });
    res.formula = Object.entries(counts).map(([e, n]) => n > 1 ? `${e}${n}` : e).join("");

    // Unwrap slab along c-axis (handles periodic wrapping across z=0/1!)
    const zs = atoms.map(at => {
      let fz = Number(at.z ?? at.fz ?? 0);
      fz = ((fz % 1) + 1) % 1;
      return fz;
    }).sort((x, y) => x - y);
    let maxGap = 0, gapIdx = 0;
    for (let i = 0; i < zs.length; i++) {
      const nxt = i + 1 < zs.length ? zs[i + 1] : zs[0] + 1;
      const g = nxt - zs[i];
      if (g > maxGap) { maxGap = g; gapIdx = i; }
    }
    const slabFracSpan = Math.max(0, 1 - maxGap);
    if (slabFracSpan < 0.72) {
      res.thicknessA = slabFracSpan * res.c;
    } else {
      res.thicknessA = res.c;
    }

    // Nearest-neighbor bond lengths using minimum-image PBC
    const bonds = [];
    for (let i = 0; i < atoms.length; i++) {
      const ai = atoms[i];
      let minD = Infinity;
      for (let j = 0; j < atoms.length; j++) {
        if (i === j) continue;
        const aj = atoms[j];
        let du = (ai.x ?? ai.fx ?? 0) - (aj.x ?? aj.fx ?? 0);
        let dv = (ai.y ?? ai.fy ?? 0) - (aj.y ?? aj.fy ?? 0);
        let dw = (ai.z ?? ai.fz ?? 0) - (aj.z ?? aj.fz ?? 0);
        du -= Math.round(du); dv -= Math.round(dv); dw -= Math.round(dw);
        const dx = du * vA[0] + dv * vB[0] + dw * vC[0];
        const dy = du * vA[1] + dv * vB[1] + dw * vC[1];
        const dz = du * vA[2] + dv * vB[2] + dw * vC[2];
        const d = Math.hypot(dx, dy, dz);
        if (d > 0.7 && d < minD) minD = d;
      }
      if (minD < 3.6) bonds.push(minD);
    }
    if (bonds.length) {
      res.minBondA = Math.min(...bonds);
      res.meanBondA = bonds.reduce((a, b) => a + b, 0) / bonds.length;
    }
  }
  return res;
}

function _stnComputeKPathDist(kpoints, vectorsA) {
  if (!Array.isArray(kpoints) || !kpoints.length) return [];
  // Compute reciprocal lattice B = 2*pi * (A^-1)^T
  const v = (Array.isArray(vectorsA) && vectorsA.length === 3)
    ? vectorsA
    : [[3.2, 0, 0], [-1.6, 2.7713, 0], [0, 0, 20]];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const vol = dot(v[0], cross(v[1], v[2])) || 1;
  const f = (2 * Math.PI) / vol;
  const b1 = cross(v[1], v[2]).map(x => x * f);
  const b2 = cross(v[2], v[0]).map(x => x * f);
  const b3 = cross(v[0], v[1]).map(x => x * f);
  const toCart = (k) => [
    k[0] * b1[0] + k[1] * b2[0] + k[2] * b3[0],
    k[0] * b1[1] + k[1] * b2[1] + k[2] * b3[1],
    k[0] * b1[2] + k[1] * b2[2] + k[2] * b3[2]
  ];
  const dists = [0];
  let prev = toCart(kpoints[0].k || [0, 0, 0]);
  for (let i = 1; i < kpoints.length; i++) {
    const cur = toCart(kpoints[i].k || [0, 0, 0]);
    const dk = Math.hypot(cur[0] - prev[0], cur[1] - prev[1], cur[2] - prev[2]);
    // Ignore discontinuous segment jumps > 1.2 A^-1
    dists.push(dists[i - 1] + (dk < 1.2 ? dk : 0));
    prev = cur;
  }
  return dists;
}

function _stnIdentifyHighSymLabel(kFrac) {
  if (!Array.isArray(kFrac) || kFrac.length < 3) return null;
  const wrap = (x) => {
    let r = x - Math.round(x);
    if (Math.abs(r) < 1e-3) r = 0;
    return r;
  };
  const [kx, ky, kz] = [wrap(kFrac[0]), wrap(kFrac[1]), wrap(kFrac[2])];
  const near = (a, b, tol = 0.025) => Math.abs(a - b) <= tol;
  if (near(kx, 0) && near(ky, 0) && near(kz, 0)) return "Γ";
  if ((near(Math.abs(kx), 0.5) && near(ky, 0)) || (near(kx, 0) && near(Math.abs(ky), 0.5))) return "M";
  if (near(kx, 1 / 3) && near(ky, 1 / 3)) return "K";
  if (near(kx, -1 / 3) && near(ky, -1 / 3)) return "K′";
  if ((near(kx, 1 / 3) && near(ky, -1 / 3)) || (near(kx, -1 / 3) && near(ky, 1 / 3))) return "K′";
  if (near(Math.abs(kx), 0.5) && near(Math.abs(ky), 0.5)) return "X/S";
  return null;
}

function _stnAnalyzeBandsDetailed(bandsObj, castepText, vectorsA, isSocHint = false) {
  if (!bandsObj || !Array.isArray(bandsObj.kpoints) || !bandsObj.kpoints.length) return null;
  const gapInfo = typeof resolveCastepBandsVbmAndGap === "function"
    ? resolveCastepBandsVbmAndGap(bandsObj, { castepText: castepText || "" })
    : null;

  const kpts = bandsObj.kpoints;
  const nk = kpts.length;
  const ns = Math.max(1, bandsObj.ns || 1);
  const kDist = _stnComputeKPathDist(kpts, vectorsA);
  const efEv = Number.isFinite(gapInfo?.efEv) ? gapInfo.efEv
    : (Number.isFinite(bandsObj.fermi_ev) ? bandsObj.fermi_ev : 0);

  // Extract raw band arrays relative to E_F
  const getE = (s, ki) => (kpts[ki].e && kpts[ki].e[s]) ? kpts[ki].e[s] : [];
  const nb = getE(0, 0).length;
  if (!nb) return null;

  // Determine VBM / CBM band indices per spin
  const nelec = Number(bandsObj.nelec) || 0;
  const isSoc = isSocHint || (ns === 1 && /spin_orbit_coupling\s*[:=]\s*true|spin\s+treatment\s*:\s*vector/i.test(castepText || ""));
  const spinDeg = (ns === 1 && !isSoc) ? 2 : 1;

  const analyzeSpin = (sIdx) => {
    let vbmBand = -1;
    if (Array.isArray(bandsObj.nelec_spins) && Number.isFinite(bandsObj.nelec_spins[sIdx])) {
      vbmBand = Math.round(bandsObj.nelec_spins[sIdx]) - 1;
    } else if (nelec > 0) {
      vbmBand = Math.round(nelec / (ns === 2 ? 2 : spinDeg)) - 1;
    } else {
      // Fallback: highest band with median <= efEv + 0.05
      for (let b = 0; b < nb; b++) {
        let below = 0;
        for (let k = 0; k < nk; k++) if ((getE(sIdx, k)[b] ?? 99) <= efEv + 0.05) below++;
        if (below > nk * 0.5) vbmBand = b;
      }
    }
    vbmBand = Math.max(0, Math.min(nb - 2, vbmBand));
    const cbmBand = Math.min(nb - 1, vbmBand + 1);

    let vbmE = -Infinity, vbmKi = 0, cbmE = Infinity, cbmKi = 0;
    let dirGap = Infinity, dirKi = 0;
    for (let k = 0; k < nk; k++) {
      const ek = getE(sIdx, k);
      const ev = ek[vbmBand];
      const ec = ek[cbmBand];
      if (Number.isFinite(ev) && ev > vbmE) { vbmE = ev; vbmKi = k; }
      if (Number.isFinite(ec) && ec < cbmE) { cbmE = ec; cbmKi = k; }
      if (Number.isFinite(ev) && Number.isFinite(ec) && (ec - ev) < dirGap) {
        dirGap = ec - ev; dirKi = k;
      }
    }
    const indGap = Math.max(0, cbmE - vbmE);
    return { vbmBand, cbmBand, vbmE, vbmKi, cbmE, cbmKi, indGap, dirGap: Math.max(0, dirGap), dirKi };
  };

  const sp0 = analyzeSpin(0);
  const sp1 = ns >= 2 ? analyzeSpin(1) : null;

  // Overall gap & band edges
  let vbmE = sp0.vbmE, vbmKi = sp0.vbmKi, cbmE = sp0.cbmE, cbmKi = sp0.cbmKi;
  let vbmSpin = 0, cbmSpin = 0;
  if (sp1) {
    if (sp1.vbmE > vbmE) { vbmE = sp1.vbmE; vbmKi = sp1.vbmKi; vbmSpin = 1; }
    if (sp1.cbmE < cbmE) { cbmE = sp1.cbmE; cbmKi = sp1.cbmKi; cbmSpin = 1; }
  }
  const indirectGap = Number.isFinite(gapInfo?.gapEv) ? Math.max(0, gapInfo.gapEv) : Math.max(0, cbmE - vbmE);
  let directGap = Number.isFinite(gapInfo?.directGapEv) ? Math.max(0, gapInfo.directGapEv) : sp0.dirGap;
  if (sp1 && sp1.dirGap < directGap) directGap = sp1.dirGap;

  // Check if Direct vs Indirect vs Metallic
  const kvVbm = kpts[vbmKi]?.k || [0, 0, 0];
  const kvCbm = kpts[cbmKi]?.k || [0, 0, 0];
  const dkEdge = Math.hypot(kvVbm[0] - kvCbm[0], kvVbm[1] - kvCbm[1], kvVbm[2] - kvCbm[2]);
  const isMetal = indirectGap <= 0.015;
  const isDirect = !isMetal && (gapInfo ? Boolean(gapInfo.isDirect) : (dkEdge < 0.03 || Math.abs(directGap - indirectGap) < 0.012));
  const gapType = isMetal ? "Metal" : (isDirect ? "Direct" : "Indirect");

  // Splittings:
  // 1) Collinear spin splitting (ns == 2): |VBM_up - VBM_dn| and |CBM_up - CBM_dn| in meV
  // 2) SOC / Non-collinear splitting (ns == 1 & SOC): |E_vbm - E_{vbm-1}| at VBM (and K point) in meV
  let splitVbmMev = null, splitCbmMev = null, splitKind = "None";
  if (sp1) {
    splitVbmMev = Math.abs(sp0.vbmE - sp1.vbmE) * 1000;
    splitCbmMev = Math.abs(sp0.cbmE - sp1.cbmE) * 1000;
    splitKind = "Spin (↑↓)";
  } else if (isSoc && sp0.vbmBand >= 1 && sp0.cbmBand + 1 < nb) {
    const evTop = getE(0, sp0.vbmKi)[sp0.vbmBand];
    const evSub = getE(0, sp0.vbmKi)[sp0.vbmBand - 1];
    const ecBot = getE(0, sp0.cbmKi)[sp0.cbmBand];
    const ecSup = getE(0, sp0.cbmKi)[sp0.cbmBand + 1];
    if (Number.isFinite(evTop) && Number.isFinite(evSub)) splitVbmMev = Math.abs(evTop - evSub) * 1000;
    if (Number.isFinite(ecBot) && Number.isFinite(ecSup)) splitCbmMev = Math.abs(ecSup - ecBot) * 1000;
    splitKind = "SOC";
  }

  // High-symmetry k-point tracking (Γ, M, K, K') for VBM & CBM + Valley Splitting ΔE_KK' + Rashba α_R
  const hsMap = {}; // label -> { ki, kFrac, vbmRel, cbmRel, splitVbmMev, splitCbmMev }
  for (let k = 0; k < nk; k++) {
    const lbl = _stnIdentifyHighSymLabel(kpts[k].k);
    if (!lbl || hsMap[lbl]) continue;
    const e0 = getE(0, k);
    const e1 = sp1 ? getE(1, k) : null;
    const v0 = e0[sp0.vbmBand], c0 = e0[sp0.cbmBand];
    const v1 = e1 ? e1[sp1.vbmBand] : null;
    const c1 = e1 ? e1[sp1.cbmBand] : null;
    const vTop = Number.isFinite(v1) ? Math.max(v0, v1) : v0;
    const cBot = Number.isFinite(c1) ? Math.min(c0, c1) : c0;
    let sv = null, sc = null;
    if (Number.isFinite(v1)) {
      sv = Math.abs(v0 - v1) * 1000;
      sc = Math.abs(c0 - c1) * 1000;
    } else if (isSoc && sp0.vbmBand >= 1 && sp0.cbmBand + 1 < nb) {
      sv = Math.abs(v0 - e0[sp0.vbmBand - 1]) * 1000;
      sc = Math.abs(e0[sp0.cbmBand + 1] - c0) * 1000;
    }
    hsMap[lbl] = {
      ki: k,
      kFrac: kpts[k].k,
      vbmRel: vTop - efEv,
      cbmRel: cBot - efEv,
      gapEv: Math.max(0, cBot - vTop),
      splitVbmMev: sv,
      splitCbmMev: sc
    };
  }

  let valleyVbmMev = null, valleyCbmMev = null;
  if (hsMap["K"] && hsMap["K′"]) {
    valleyVbmMev = (hsMap["K"].vbmRel - hsMap["K′"].vbmRel) * 1000;
    valleyCbmMev = (hsMap["K"].cbmRel - hsMap["K′"].cbmRel) * 1000;
  }

  // Rashba parameter α_R = 2 * E_R / k_0 near Γ (for SOC non-collinear bands)
  let rashbaAlphaEvA = null;
  if (isSoc && hsMap["Γ"]) {
    const gKi = hsMap["Γ"].ki;
    const eG = getE(0, gKi)[sp0.vbmBand];
    let bestEr = 0, bestK0 = 0;
    for (let dk = -12; dk <= 12; dk++) {
      const ki = gKi + dk;
      if (ki < 0 || ki >= nk || ki === gKi) continue;
      const dist = Math.abs(kDist[ki] - kDist[gKi]);
      if (dist > 0.002 && dist < 0.25) {
        const er = getE(0, ki)[sp0.vbmBand] - eG;
        if (er > bestEr) { bestEr = er; bestK0 = dist; }
      }
    }
    if (bestEr > 0.0005 && bestK0 > 0.002) {
      rashbaAlphaEvA = (2 * bestEr) / bestK0;
    }
  }

  // Local parabolic Effective Mass fit m* / m0 around VBM & CBM
  const fitEffMass = (sIdx, bandIdx, centerKi, isHole) => {
    const ptsX = [], ptsY = [];
    const k0 = kDist[centerKi];
    for (let dk = -4; dk <= 4; dk++) {
      const ki = centerKi + dk;
      if (ki < 0 || ki >= nk) continue;
      const dx = kDist[ki] - k0;
      if (Math.abs(dx) > 0.22) continue;
      const ev = getE(sIdx, ki)[bandIdx];
      if (Number.isFinite(ev)) { ptsX.push(dx); ptsY.push(ev); }
    }
    if (ptsX.length < 3) return null;
    const fit = _stnSolvePolyFit(ptsX, ptsY, 2);
    if (!fit || !Number.isFinite(fit.coeffs[2]) || Math.abs(fit.coeffs[2]) < 0.05) return null;
    const d2Edk2 = 2 * fit.coeffs[2];
    const m = STN_HBAR2_OVER_M0 / Math.abs(d2Edk2);
    if (isHole && d2Edk2 > 0) return null;
    if (!isHole && d2Edk2 < 0) return null;
    return (m > 0.02 && m < 30) ? m : null;
  };
  const mHole = !isMetal ? fitEffMass(vbmSpin, vbmSpin === 1 ? sp1.vbmBand : sp0.vbmBand, vbmKi, true) : null;
  const mElec = !isMetal ? fitEffMass(cbmSpin, cbmSpin === 1 ? sp1.cbmBand : sp0.cbmBand, cbmKi, false) : null;

  // Compact band preview curves (±3.5 eV around E_F) for interactive Band Structure panel
  const eZero = isMetal ? efEv : vbmE;
  const compactBands = [];
  for (let s = 0; s < ns; s++) {
    for (let b = 0; b < nb; b++) {
      let minE = Infinity, maxE = -Infinity;
      const arr = new Array(nk);
      for (let k = 0; k < nk; k++) {
        const val = (getE(s, k)[b] ?? 0) - eZero;
        arr[k] = val;
        if (val < minE) minE = val;
        if (val > maxE) maxE = val;
      }
      if (maxE >= -3.8 && minE <= 4.8) {
        compactBands.push({ spin: s, bandIdx: b, e: arr });
      }
    }
  }
  const hsTicks = [];
  for (let k = 0; k < nk; k++) {
    const lbl = _stnIdentifyHighSymLabel(kpts[k].k);
    if (lbl && (!hsTicks.length || Math.abs(kDist[k] - hsTicks[hsTicks.length - 1].x) > 0.04)) {
      hsTicks.push({ x: kDist[k], label: lbl });
    }
  }

  return {
    ns,
    isSoc,
    efEv,
    vbmEv: vbmE,
    cbmEv: cbmE,
    vbmRelEf: vbmE - efEv,
    cbmRelEf: cbmE - efEv,
    indirectGap,
    directGap,
    gapType,
    isDirect,
    isMetal,
    vbmLabel: _stnIdentifyHighSymLabel(kvVbm) || `(${kvVbm.map(x => x.toFixed(2)).join(",")})`,
    cbmLabel: _stnIdentifyHighSymLabel(kvCbm) || `(${kvCbm.map(x => x.toFixed(2)).join(",")})`,
    gapUpEv: sp0.indGap,
    gapDnEv: sp1 ? sp1.indGap : null,
    splitVbmMev,
    splitCbmMev,
    splitKind,
    valleyVbmMev,
    valleyCbmMev,
    rashbaAlphaEvA,
    mHole,
    mElec,
    hsMap,
    preview: { kDist, kMax: kDist[nk - 1] || 1, bands: compactBands, hsTicks, refIsVbm: !isMetal }
  };
}

// ---------------- Strain Value Parsing & Exact Lattice Deformation ----------------

function _stnExtractStrainFromPath(pathStr) {
  const raw = String(pathStr || "").replace(/\\/g, "/");
  // Check explicit percentage patterns first: -6%, +4%, 2.5%, s-4, eps_-2, strain_+6, neg4, pos2
  const patterns = [
    /(?:strain|biaxial|uniaxial|shear|eps|epsilon|str)[_\s=-]*([+-]?\d+(?:\.\d+)?)\s*%?/i,
    /([+-]\d+(?:\.\d+)?)\s*%/,
    /(?:^|\/|_|-)([+-]?\d+(?:\.\d+)?)\s*%(?:$|\/|_|-)/,
    /(?:^|\/|_)(?:neg|minus|m)(\d+(?:\.\d+)?)(?:%|$|\/|_)/i,
    /(?:^|\/|_)(?:pos|plus|p)(\d+(?:\.\d+)?)(?:%|$|\/|_)/i,
    /(?:^|\/)([+-]\d+(?:\.\d+)?)(?:$|\/)/,
    /(?:^|\/|_)s([+-]?\d+(?:\.\d+)?)(?:%|$|\/|_)/i
  ];
  for (let pi = 0; pi < patterns.length; pi++) {
    const m = raw.match(patterns[pi]);
    if (m) {
      let v = parseFloat(m[1]);
      if (pi === 3) v = -Math.abs(v);
      if (pi === 4) v = Math.abs(v);
      if (Number.isFinite(v)) {
        // If user wrote fractional strain like 0.04 or -0.02 (and not 0), detect carefully only if tagged eps
        if (Math.abs(v) > 0 && Math.abs(v) < 0.25 && /eps|epsilon/i.test(m[0]) && !m[0].includes("%")) {
          v *= 100;
        }
        return v;
      }
    }
  }
  if (/(?:^|\/|_|-)(?:pristine|unstrained|relaxed|zero|0%|0p|ref|eq)(?:$|\/|_|-)/i.test(raw)) {
    return 0;
  }
  return null;
}

function _stnComputeStrainFromLattice(crys, refCrys, mode) {
  if (!crys || !refCrys || !Number.isFinite(crys.a) || !Number.isFinite(refCrys.a)) return null;
  if (mode === "biaxial") {
    const ex = (crys.a - refCrys.a) / refCrys.a;
    const ey = Number.isFinite(crys.b) && Number.isFinite(refCrys.b) ? (crys.b - refCrys.b) / refCrys.b : ex;
    return 0.5 * (ex + ey) * 100;
  }
  if (mode === "uniaxial_x") {
    return ((crys.a - refCrys.a) / refCrys.a) * 100;
  }
  if (mode === "uniaxial_y") {
    if (!Number.isFinite(crys.b) || !Number.isFinite(refCrys.b)) return null;
    return ((crys.b - refCrys.b) / refCrys.b) * 100;
  }
  if (mode === "shear_xy") {
    const g0 = (refCrys.gamma || 90) * Math.PI / 180;
    const g  = (crys.gamma || 90) * Math.PI / 180;
    // Engineering shear strain gamma_xy = (cos(gamma0) - cos(gamma)) / sin(gamma0)
    return ((Math.cos(g0) - Math.cos(g)) / (Math.sin(g0) || 1)) * 100;
  }
  if (mode === "vertical_z") {
    const h0 = refCrys.thicknessA || refCrys.c;
    const h  = crys.thicknessA || crys.c;
    if (!Number.isFinite(h0) || !Number.isFinite(h) || h0 <= 0) return null;
    return ((h - h0) / h0) * 100;
  }
  if (mode === "hydrostatic") {
    if (!Number.isFinite(crys.volume) || !Number.isFinite(refCrys.volume) || refCrys.volume <= 0) return null;
    return ((crys.volume - refCrys.volume) / refCrys.volume) * 100;
  }
  return null;
}

// ---------------- Smart Multi-Folder CASTEP Ingestion ----------------

function _stnIsRelevantFile(file) {
  const low = String(file?.name || "").toLowerCase();
  if (!low || low.startsWith(".")) return false;
  if (/\.(check|castep_bin|wvfn|bib|xsd|msi|chdiff|cst_esp|cst_vel|geom|md|png|jpg|jpeg|gif|pdf|zip|rar|7z|xlsx|pptx|docx|trj|phonon)$/i.test(low)) {
    return false;
  }
  return /\.(castep|bands|ome_bin|cst_ome|cell|param|xcd|cif|csv|dat|txt)$/i.test(low);
}

function _stnIsTaskSubfolderName(folderName) {
  const s = String(folderName || "").trim();
  return /^(?:castep\s*)?(?:geomopt|geom[_\s-]*opt|opt|relax|energy|scf|bandstr|bands?|dos|optics?|polar(?:ization)?|soc|collinear|noncollinear|elastic|stress|pdos)$/i.test(s)
    || /\bcastep\s+(?:geomopt|energy|bandstr|optics|dos|polarization)\b/i.test(s);
}

function _stnResolveStrainGroupKey(relPath, batchTag) {
  const clean = String(relPath || "").replace(/\\/g, "/");
  const parts = clean.split("/").filter(Boolean);
  if (parts.length <= 1) return `${batchTag}::__root__`;
  const dirs = parts.slice(0, -1);
  // If leaf folder is a Materials Studio / CASTEP task subfolder (e.g., "Strain_-4%/CASTEP BandStr"),
  // group by its parent ("Strain_-4%") so GeomOpt + Energy + BandStr + Optics auto-merge into ONE strain case!
  if (dirs.length >= 2 && _stnIsTaskSubfolderName(dirs[dirs.length - 1])) {
    return `${batchTag}::${dirs.slice(0, -1).join("/")}`;
  }
  return `${batchTag}::${dirs.join("/")}`;
}

function _stnFormatCaseLabel(groupPath, seed, existingCases) {
  const clean = String(groupPath || "").replace(/^b\d+::/, "");
  const parts = clean.split("/").filter(Boolean).filter(p => p !== "__root__");
  let base = parts.length >= 2 ? parts.slice(-2).join(" / ") : (parts[0] || seed || "Strain Case");
  const used = new Set(existingCases.map(c => c.name));
  if (!used.has(base)) return base;
  let n = 2;
  while (used.has(`${base} #${n}`)) n++;
  return `${base} #${n}`;
}

async function handleStrainUpload(event, append = true) {
  const input = event?.target;
  const files = Array.from(input?.files || []);
  if (input) input.value = "";
  if (!files.length) return;
  await loadStrainFileList(files, append);
}
window.handleStrainUpload = handleStrainUpload;

async function loadStrainFileList(files, append = true) {
  const S = window.STRAIN_ANALYZER_STATE;
  const relFiles = files.filter(_stnIsRelevantFile);
  if (!relFiles.length) {
    if (typeof showToast === "function") {
      showToast("No CASTEP strain files (*.castep, *.bands, *.ome_bin, *.cell, *.xcd, *.cif) found.", "warning");
    }
    return;
  }

  S.uploadBatchCounter = (S.uploadBatchCounter || 0) + 1;
  const batchTag = `b${S.uploadBatchCounter}`;
  const byGroup = new Map();
  for (const f of relFiles) {
    const rel = String(f.webkitRelativePath || f.name || "").replace(/\\/g, "/");
    const parts = rel.split("/").filter(Boolean);
    const gKey = _stnResolveStrainGroupKey(rel, batchTag);
    if (!byGroup.has(gKey)) byGroup.set(gKey, { rawPath: gKey.replace(/^b\d+::/, ""), items: [] });
    byGroup.get(gKey).items.push({ file: f, rel, name: parts[parts.length - 1] || f.name });
  }

  if (!append) S.cases = [];
  if (S.cases.length && S.cases.every(c => c.isDemo)) S.cases = [];

  let added = 0;
  for (const [, grp] of byGroup.entries()) {
    let mainCastep = "", optCastep = "", bandCastep = "", mainCell = "", optCell = "", paramText = "";
    let omeEntry = null;
    const bandsEntries = [];
    const opticalXcds = [];
    const filesLoaded = [];
    let seed = "";

    for (const item of grp.items) {
      const low = item.name.toLowerCase();
      filesLoaded.push(item.name);
      if (low.endsWith(".ome_bin") || low.endsWith(".cst_ome")) {
        if (!omeEntry || /_optics\.(ome_bin|cst_ome)$/i.test(low)) omeEntry = item;
        if (!seed) seed = item.name.replace(/(_optics)?\.(ome_bin|cst_ome)$/i, "");
      } else if (low.endsWith(".bands")) {
        bandsEntries.push(item);
      } else if (low.endsWith(".castep")) {
        const txt = await item.file.text();
        if (low.endsWith("_optics.castep")) {
          if (txt.length > optCastep.length) optCastep = txt;
        } else if (low.endsWith("_bandstr.castep")) {
          if (txt.length > bandCastep.length) bandCastep = txt;
        } else if (txt.length > mainCastep.length) {
          mainCastep = txt;
        }
        if (!seed) seed = item.name.replace(/(_optics|_bandstr|_dos)?\.castep$/i, "");
      } else if (low.endsWith(".cell")) {
        const txt = await item.file.text();
        if (low.endsWith("_optics.cell")) {
          if (txt.length > optCell.length) optCell = txt;
        } else if (txt.length > mainCell.length) {
          mainCell = txt;
        }
        if (!seed) seed = item.name.replace(/(_optics|_bandstr)?\.cell$/i, "");
      } else if (low.endsWith(".param")) {
        const txt = await item.file.text();
        if (txt.length > paramText.length) paramText = txt;
      } else if (low.endsWith(".xcd")) {
        const txt = await item.file.text();
        if (/dielectric|absorp|refract|reflect|loss|optic|conduct|epsilon/i.test(`${item.name} ${txt.slice(0, 600)}`)) {
          if (typeof parseCastepXcdXmlClient === "function") {
            const parsed = parseCastepXcdXmlClient(txt, false);
            if (parsed && parsed.series?.length) {
              parsed.filename = item.name;
              opticalXcds.push(parsed);
            }
          }
        }
      } else if (/\.(csv|dat|txt)$/i.test(low)) {
        const txt = await item.file.text();
        if (typeof parseOpticalCsvTableClient === "function") {
          const parsed = parseOpticalCsvTableClient(txt, item.name);
          if (parsed && parsed.series?.length) opticalXcds.push(parsed);
        }
      } else if (low.endsWith(".cif")) {
        const txt = await item.file.text();
        if (!mainCell && typeof parsePostDataStructureFile === "function") {
          const parsedCif = parsePostDataStructureFile(txt, item.name);
          if (parsedCif && parsedCif.vectors) {
            grp._cifParsed = parsedCif;
          }
        }
        if (!seed) seed = item.name.replace(/\.cif$/i, "");
      }
    }

    const castepAll = [mainCastep, bandCastep, optCastep].filter(Boolean).join("\n");
    const primaryCastep = mainCastep || bandCastep || optCastep;
    const thermo = _stnParseCastepStressAndThermo(primaryCastep || castepAll);

    // Resolve crystal lattice & atoms (prefer relaxed *.castep -> *.cell -> *.cif)
    let vectors = thermo.vectors;
    let atoms = thermo.atoms;
    if ((!vectors || !atoms.length) && (mainCell || optCell) && typeof parseCastepCellText === "function") {
      try {
        const cp = parseCastepCellText(mainCell || optCell, seed || "Structure");
        if (!vectors && cp.vectors) vectors = cp.vectors;
        if (!atoms.length && cp.atoms?.length) atoms = cp.atoms;
      } catch (_) {}
    }
    if ((!vectors || !atoms.length) && grp._cifParsed) {
      if (!vectors) vectors = grp._cifParsed.vectors;
      if (!atoms.length) atoms = grp._cifParsed.atoms || [];
    }
    const crys = _stnComputeStructureMetrics(vectors, atoms);
    if (!crys.formula) crys.formula = seed || "Material";
    const nAtoms = thermo.nAtoms || atoms.length || null;

    // Parse Band Structure (prefer *_BandStr.bands for dispersion/splitting, *_Optics.bands for ome_bin!)
    let bandStrObj = null, opticsBandsObj = null;
    if (bandsEntries.length && typeof parseCastepBandsTextClient === "function") {
      const bandRank = (nm) => {
        const l = nm.toLowerCase();
        if (l.endsWith("_bandstr.bands")) return 0;
        if (!l.endsWith("_optics.bands") && !l.endsWith("_dos.bands")) return 1;
        if (l.endsWith("_optics.bands")) return 2;
        return 3;
      };
      const optRank = (nm) => {
        const l = nm.toLowerCase();
        if (l.endsWith("_optics.bands")) return 0;
        if (l.endsWith("_dos.bands")) return 1;
        return 2;
      };
      const sortedBand = bandsEntries.slice().sort((a, b) => bandRank(a.name) - bandRank(b.name));
      try {
        bandStrObj = parseCastepBandsTextClient(await sortedBand[0].file.text());
        if (!seed) seed = sortedBand[0].name.replace(/_?(BandStr|Optics|DOS)?\.bands$/i, "");
      } catch (_) {}
      const sortedOpt = bandsEntries.slice().sort((a, b) => optRank(a.name) - optRank(b.name));
      if (sortedOpt[0] === sortedBand[0]) {
        opticsBandsObj = bandStrObj;
      } else {
        try { opticsBandsObj = parseCastepBandsTextClient(await sortedOpt[0].file.text()); } catch (_) {}
      }
    }
    const bandAnalysis = bandStrObj
      ? _stnAnalyzeBandsDetailed(bandStrObj, [bandCastep, mainCastep, paramText].filter(Boolean).join("\n"), vectors, thermo.isSoc)
      : null;

    // Parse Optical Tensor (*.ome_bin + *_Optics.bands)
    let opticalTensor = null;
    if (omeEntry && opticsBandsObj && typeof parseCastepOmeBinArrayBuffer === "function") {
      try {
        const ab = await omeEntry.file.arrayBuffer();
        opticalTensor = parseCastepOmeBinArrayBuffer(
          ab, opticsBandsObj, optCell || mainCell,
          [optCastep, mainCastep, paramText].filter(Boolean).join("\n"),
          omeEntry.name, omeEntry.name
        );
      } catch (_) {}
    }

    // Parse companion Polarization / Dielectric / Piezo metadata when present
    const polar = (primaryCastep && typeof parseCastepPolarizationData === "function")
      ? parseCastepPolarizationData(primaryCastep, paramText, mainCell || optCell)
      : null;

    // Skip empty folders with no useful CASTEP data
    if (!Number.isFinite(thermo.totalEnergyEv) && !bandAnalysis && !opticalTensor && !opticalXcds.length && !Number.isFinite(crys.a)) {
      continue;
    }

    const strainFromName = _stnExtractStrainFromPath(`${grp.rawPath}/${seed}`);
    const label = _stnFormatCaseLabel(grp.rawPath, seed || crys.formula, S.cases);

    S.cases.push({
      id: `stn_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      name: label,
      folderPath: grp.rawPath,
      seed: seed || crys.formula,
      strainPct: Number.isFinite(strainFromName) ? strainFromName : 0,
      strainFromName,
      strainManual: false,
      strainSourceTag: Number.isFinite(strainFromName) ? "folder" : "default",
      enabled: true,
      filesLoaded,
      nAtoms,
      thermo,
      crys,
      bandAnalysis,
      opticalTensor,
      opticalXcds,
      polar,
      opticsComputed: null,
      derived: {},
      isDemo: false
    });
    added++;
  }

  if (!added) {
    if (typeof showToast === "function") {
      showToast("No readable CASTEP strain data (*.castep, *.bands, *.ome_bin, *.cell, *.xcd) found.", "warning");
    }
    return;
  }

  _stnAutoSelectRefCase();
  _stnRecomputeAll();
  S.activeCaseIdx = Math.max(0, Math.min(S.activeCaseIdx, S.cases.length - 1));
  renderStrainAnalyzerAll();
  if (typeof showToast === "function") {
    showToast(`📏 Loaded ${added} CASTEP strain case${added > 1 ? "s" : ""} (total: ${S.cases.length})!`, "success");
  }
}
window.loadStrainFileList = loadStrainFileList;

// ---------------- Reference Case Selection & Full Physics Recomputation ----------------

function _stnAutoSelectRefCase() {
  const S = window.STRAIN_ANALYZER_STATE;
  const enabled = S.cases.filter(c => c.enabled);
  if (!enabled.length) { S.refCaseId = null; return; }
  if (S.refCaseId && enabled.some(c => c.id === S.refCaseId)) return;

  // Priority 1: explicit 0% from folder/name
  let ref = enabled.find(c => Number.isFinite(c.strainFromName) && Math.abs(c.strainFromName) < 1e-6);
  // Priority 2: minimum total energy (equilibrium unstrained structure!)
  if (!ref) {
    const withE = enabled.filter(c => Number.isFinite(c.thermo?.totalEnergyEv));
    if (withE.length) {
      ref = withE.reduce((best, cur) => cur.thermo.totalEnergyEv < best.thermo.totalEnergyEv ? cur : best, withE[0]);
    }
  }
  // Priority 3: strain closest to 0
  if (!ref) {
    ref = enabled.reduce((best, cur) => Math.abs(cur.strainPct || 0) < Math.abs(best.strainPct || 0) ? cur : best, enabled[0]);
  }
  S.refCaseId = ref.id;
}

function _stnNormalizeOpticsSpec(rawSpec, hwFallback) {
  if (!rawSpec) return null;
  const hw = rawSpec.hw || rawSpec.hwGrid || hwFallback || [];
  const alpha = rawSpec.alpha || rawSpec.alphaCm || [];
  const n = rawSpec.n || rawSpec.nArr || [];
  const k = rawSpec.k || rawSpec.kArr || [];
  const abs2d = rawSpec.abs2d || rawSpec.abs2dPct || [];
  const sigma2d = rawSpec.sigma2d || rawSpec.sigma2dRatio || [];
  const eps1 = rawSpec.eps1 || [];
  const eps2 = rawSpec.eps2 || [];
  const reflectivity = rawSpec.reflectivity || [];
  const loss = rawSpec.loss || [];
  const sigma1 = rawSpec.sigma1 || [];
  if (!hw.length) return null;

  const eps1Zero = Number.isFinite(rawSpec.eps1Static) ? rawSpec.eps1Static : (Number.isFinite(eps1[0]) ? eps1[0] : (Number.isFinite(eps1[1]) ? eps1[1] : null));
  const nZero = Number.isFinite(rawSpec.nStatic) ? rawSpec.nStatic : (Number.isFinite(n[0]) ? n[0] : (Number.isFinite(eps1Zero) && eps1Zero > 0 ? Math.sqrt(eps1Zero) : null));

  let eOptOnset = null, alphaMax = 0, ePeakAlpha = null, eps2Max = 0, ePeakEps2 = null;
  let visSum = 0, visCnt = 0, visAbs2dSum = 0, visAbs2dCnt = 0;
  for (let i = 1; i < hw.length; i++) {
    const E = hw[i];
    if (!eOptOnset && E >= 0.08 && ((Number.isFinite(alpha[i]) && alpha[i] >= 1.0e4) || (Number.isFinite(eps2[i]) && eps2[i] >= 0.25))) {
      eOptOnset = E;
    }
    if (E >= 0.15 && E <= 6.5) {
      if (Number.isFinite(alpha[i]) && alpha[i] > alphaMax) { alphaMax = alpha[i]; ePeakAlpha = E; }
      if (Number.isFinite(eps2[i]) && eps2[i] > eps2Max) { eps2Max = eps2[i]; ePeakEps2 = E; }
    }
    if (E >= 1.65 && E <= 3.10) {
      if (Number.isFinite(alpha[i])) { visSum += alpha[i]; visCnt++; }
      if (Number.isFinite(abs2d[i])) { visAbs2dSum += abs2d[i]; visAbs2dCnt++; }
    }
  }
  return {
    hw, eps1, eps2, alpha, abs2d, sigma2d, n, k, reflectivity, loss, sigma1,
    eps1Zero, nZero, eOptOnset, alphaMax, ePeakAlpha, eps2Max, ePeakEps2,
    visMeanAlpha: visCnt ? visSum / visCnt : null,
    visMeanAbs2d: visAbs2dCnt ? visAbs2dSum / visAbs2dCnt : null
  };
}

function _stnComputeOpticsForCase(c) {
  const S = window.STRAIN_ANALYZER_STATE;
  if (c.demoOptics) return c.demoOptics;
  const hasOme = Boolean(c.opticalTensor && typeof computeCastepOpticsFromOmeBin === "function");
  const hasXcd = Array.isArray(c.opticalXcds) && c.opticalXcds.length > 0 && typeof _optSolveFromXcds === "function";
  if (!hasOme && !hasXcd) return null;

  const emax = Math.max(3, Math.min(20, Number(S.emaxEv) || 8.0));
  const nGrid = 360;
  const hw = Array.from({ length: nGrid }, (_, i) => (emax * i) / (nGrid - 1));
  const cLenA = c.crys?.c || 18.0;
  const dEffA = Number(S.dEffA) || 6.5;
  const volA3 = c.crys?.volume || ((c.crys?.areaXY || 9.2) * cLenA);

  let spec = null;
  if (hasOme) {
    try {
      const raw = computeCastepOpticsFromOmeBin(c.opticalTensor, {
        emaxEv: emax,
        nPoints: nGrid,
        smearingEv: Number(S.smearingEv) || 0.12,
        scissorsEv: Number(S.scissorsEv) || 0
      });
      if (raw && raw.hw && raw.eps1_par) {
        const useRen = Boolean(S.use2dRenorm && cLenA > dEffA * 1.15);
        if (useRen && typeof _optRenorm2dSpectra === "function" && typeof _optDeriveFullConstantsFromEps === "function") {
          const cellPar = _optDeriveFullConstantsFromEps(raw.hw, raw.eps1_par, raw.eps2_par, STN_ALPHA_MS_CONST, { cLenA, dEffA, volA3 });
          const cellPerp = _optDeriveFullConstantsFromEps(raw.hw, raw.eps1_perp || raw.eps1_par, raw.eps2_perp || raw.eps2_par, STN_ALPHA_MS_CONST, { cLenA, dEffA, volA3 });
          const ren = _optRenorm2dSpectra(cellPar, cellPerp, raw.hw, cLenA, dEffA, volA3, STN_ALPHA_MS_CONST);
          const par2D = ren.dirPar2D || ren.par || cellPar;
          const perp2D = ren.dirPerp2D || ren.perp || cellPerp;
          if (S.polMode === "outplane") spec = perp2D;
          else if (S.polMode === "poly") {
            const e1P = raw.hw.map((_, i) => (2 * (par2D.eps1?.[i] ?? 1) + (perp2D.eps1?.[i] ?? 1)) / 3);
            const e2P = raw.hw.map((_, i) => (2 * (par2D.eps2?.[i] ?? 0) + (perp2D.eps2?.[i] ?? 0)) / 3);
            spec = _optDeriveFullConstantsFromEps(raw.hw, e1P, e2P, STN_ALPHA_MS_CONST, { cLenA, dEffA, volA3 });
          } else spec = par2D;
        } else if (typeof _optDeriveFullConstantsFromEps === "function") {
          const e1 = S.polMode === "outplane" ? (raw.eps1_perp || raw.eps1_par) : raw.eps1_par;
          const e2 = S.polMode === "outplane" ? (raw.eps2_perp || raw.eps2_par) : raw.eps2_par;
          spec = _optDeriveFullConstantsFromEps(raw.hw, e1, e2, STN_ALPHA_MS_CONST, { cLenA, dEffA, volA3 });
        }
        return _stnNormalizeOpticsSpec(spec, raw.hw);
      }
    } catch (_) {}
  } else if (hasXcd) {
    try {
      const solved = _optSolveFromXcds(c.opticalXcds, hw, Number(S.scissorsEv) || 0, { cLenA, dEffA, volA3 }, STN_ALPHA_MS_CONST);
      return _stnNormalizeOpticsSpec(solved, hw);
    } catch (_) {}
  }
  return null;
}

function _stnRecomputeAll() {
  const S = window.STRAIN_ANALYZER_STATE;
  _stnAutoSelectRefCase();
  const refCase = S.cases.find(c => c.id === S.refCaseId) || S.cases[0] || null;
  const mode = S.strainMode || "biaxial";

  // 1. Resolve exact strain % for each case
  for (const c of S.cases) {
    if (!c.strainManual) {
      const fromLat = (refCase && c.crys && refCase.crys)
        ? _stnComputeStrainFromLattice(c.crys, refCase.crys, mode)
        : null;
      if (S.strainSource === "lattice" && Number.isFinite(fromLat)) {
        c.strainPct = Number(fromLat.toFixed(3));
        c.strainSourceTag = "lattice";
      } else if (S.strainSource === "folder" && Number.isFinite(c.strainFromName)) {
        c.strainPct = c.strainFromName;
        c.strainSourceTag = "folder";
      } else if (Number.isFinite(fromLat) && (Math.abs(fromLat) > 0.01 || c.id === refCase?.id)) {
        c.strainPct = Number(fromLat.toFixed(3));
        c.strainSourceTag = "lattice";
      } else if (Number.isFinite(c.strainFromName)) {
        c.strainPct = c.strainFromName;
        c.strainSourceTag = "folder";
      }
    }
  }

  // Sort cases cleanly by strain %
  S.cases.sort((a, b) => S.sortAsc ? (a.strainPct - b.strainPct) : (b.strainPct - a.strainPct));

  const activeCases = S.cases.filter(c => c.enabled);
  const e0 = refCase?.thermo?.totalEnergyEv;
  const A0 = refCase?.crys?.areaXY;
  const V0 = refCase?.crys?.volume;
  const a0 = refCase?.crys?.a;
  const b0 = refCase?.crys?.b;
  const h0 = refCase?.crys?.thicknessA;
  const dEffA = Number(S.dEffA) || 6.5;

  // 2. Per-case derived quantities (ΔE, strain energy density, transverse strain, 2D/3D stress, optics)
  for (const c of S.cases) {
    const d = {};
    const epsFrac = (Number(c.strainPct) || 0) / 100.0;
    d.epsFrac = epsFrac;

    if (Number.isFinite(c.thermo?.totalEnergyEv) && Number.isFinite(e0)) {
      d.dE_eV = c.thermo.totalEnergyEv - e0;
      const nAt = c.nAtoms || refCase?.nAtoms || 1;
      d.dE_meV_atom = (d.dE_eV * 1000) / nAt;
      if (Number.isFinite(A0) && A0 > 0) {
        d.strainEnergyDensity_Jm2 = (d.dE_eV / A0) * STN_EV_A2_TO_NM; // J/m^2 == N/m
      }
    }

    // Transverse / Poisson strains
    if (Number.isFinite(c.crys?.a) && Number.isFinite(a0) && a0 > 0) {
      d.epsX_pct = ((c.crys.a - a0) / a0) * 100;
    }
    if (Number.isFinite(c.crys?.b) && Number.isFinite(b0) && b0 > 0) {
      d.epsY_pct = ((c.crys.b - b0) / b0) * 100;
    }
    if (Number.isFinite(c.crys?.thicknessA) && Number.isFinite(h0) && h0 > 0) {
      d.epsZ_pct = ((c.crys.thicknessA - h0) / h0) * 100;
    }

    // CASTEP Stress tensor projected onto active strain mode
    const st = c.thermo?.stressGpa;
    const cLen = c.crys?.c || 18.0;
    if (st) {
      let sigCellGpa = null;
      if (mode === "biaxial") sigCellGpa = 0.5 * (st.xx + st.yy);
      else if (mode === "uniaxial_x") sigCellGpa = st.xx;
      else if (mode === "uniaxial_y") sigCellGpa = st.yy;
      else if (mode === "shear_xy") sigCellGpa = st.xy;
      else if (mode === "vertical_z") sigCellGpa = st.zz;
      else if (mode === "hydrostatic") sigCellGpa = -st.pressure;
      if (Number.isFinite(sigCellGpa)) {
        // Orient sign so tensile strain (>0) has positive engineering stress!
        d.stressCellGpa = sigCellGpa;
        d.stress2D_Nm = 0.1 * cLen * sigCellGpa;
        d.stressEff3D_Gpa = (10 * d.stress2D_Nm) / dEffA;
      }
    }

    // Optical spectra
    c.opticsComputed = _stnComputeOpticsForCase(c);

    // Polarization Pz if present
    if (c.polar && Number.isFinite(c.polar.pOutPlane_uCcm2)) {
      d.pz_uCcm2 = c.polar.pOutPlane_uCcm2;
    }
    c.derived = d;
  }

  // 3. Numerical Thermodynamic Stress σ_dE(ε) = (1/A0) dE/dε (exact central finite difference!)
  const ePts = activeCases.filter(c => Number.isFinite(c.derived?.dE_eV));
  for (let i = 0; i < ePts.length; i++) {
    let dEdEps = null;
    if (ePts.length >= 2) {
      if (i === 0) {
        const de = ePts[1].derived.epsFrac - ePts[0].derived.epsFrac;
        if (Math.abs(de) > 1e-6) dEdEps = (ePts[1].derived.dE_eV - ePts[0].derived.dE_eV) / de;
      } else if (i === ePts.length - 1) {
        const de = ePts[i].derived.epsFrac - ePts[i - 1].derived.epsFrac;
        if (Math.abs(de) > 1e-6) dEdEps = (ePts[i].derived.dE_eV - ePts[i - 1].derived.dE_eV) / de;
      } else {
        const de = ePts[i + 1].derived.epsFrac - ePts[i - 1].derived.epsFrac;
        if (Math.abs(de) > 1e-6) dEdEps = (ePts[i + 1].derived.dE_eV - ePts[i - 1].derived.dE_eV) / de;
      }
    }
    if (Number.isFinite(dEdEps)) {
      const denomA = (mode === "biaxial") ? (2 * (A0 || 1)) : (A0 || 1);
      if (mode === "vertical_z" || mode === "hydrostatic") {
        const vEff = (mode === "hydrostatic" ? V0 : (A0 * dEffA)) || V0 || 100;
        ePts[i].derived.stressNumGpa = (dEdEps / vEff) * STN_EV_A3_TO_GPA;
      } else if (Number.isFinite(A0) && A0 > 0) {
        ePts[i].derived.stressNum2D_Nm = (dEdEps / denomA) * STN_EV_A2_TO_NM;
        ePts[i].derived.stressNumEffGpa = (10 * ePts[i].derived.stressNum2D_Nm) / dEffA;
      }
    }
  }

  // Re-orient CASTEP tensor stress sign if anti-correlated with positive tensile thermodynamic stress
  const bothStress = activeCases.filter(c => Number.isFinite(c.derived.stress2D_Nm) && Number.isFinite(c.derived.stressNum2D_Nm) && Math.abs(c.strainPct) > 0.5);
  if (bothStress.length >= 2) {
    const dotS = bothStress.reduce((acc, c) => acc + c.derived.stress2D_Nm * c.derived.stressNum2D_Nm, 0);
    if (dotS < 0) {
      for (const c of S.cases) {
        if (Number.isFinite(c.derived.stress2D_Nm)) {
          c.derived.stress2D_Nm = -c.derived.stress2D_Nm;
          c.derived.stressEff3D_Gpa = -c.derived.stressEff3D_Gpa;
          c.derived.stressCellGpa = -c.derived.stressCellGpa;
        }
      }
    }
  }

  // 4. Global Elastic, Electronic, Magnetic & Optical Fits (Summary Constants!)
  const sum = {
    mode,
    modeMeta: STN_MODE_META[mode] || STN_MODE_META.biaxial,
    refName: refCase?.name || "—",
    formula: refCase?.crys?.formula || activeCases[0]?.crys?.formula || "Material",
    nCases: activeCases.length,
    strainMin: activeCases.length ? Math.min(...activeCases.map(c => c.strainPct)) : 0,
    strainMax: activeCases.length ? Math.max(...activeCases.map(c => c.strainPct)) : 0,
    modulus2D_Nm: null,
    modulus3D_Gpa: null,
    energyFitR2: null,
    energyQuadCoeffs: null,
    poissonRatio: null,
    poissonR2: null,
    idealStrength2D_Nm: null,
    idealStrengthGpa: null,
    criticalStrainPct: null,
    gapAtZeroEv: refCase?.bandAnalysis?.indirectGap ?? null,
    gapDirAtZeroEv: refCase?.bandAnalysis?.directGap ?? null,
    gapTypeAtZero: refCase?.bandAnalysis?.gapType || "—",
    dEg_dEps_meV_pct: null,
    defPot_Dv_eV: null,
    defPot_Dc_eV: null,
    defPot_Dg_eV: null,
    transitions: [],
    maxSplitMev: null,
    maxMagMuB: null,
    dEopt_dEps_meV_pct: null,
    piezoE31: null
  };

  // Elastic modulus fit on elastic regime (|ε| <= 4.5% when >=3 points exist, else all points)
  let fitPts = ePts.filter(c => Math.abs(c.strainPct) <= 4.5);
  if (fitPts.length < 3) fitPts = ePts;
  if (fitPts.length >= 3) {
    const xs = fitPts.map(c => c.derived.epsFrac);
    const ys = fitPts.map(c => c.derived.dE_eV);
    const qf = _stnSolvePolyFit(xs, ys, 2);
    if (qf && qf.coeffs[2] > 0) {
      sum.energyFitR2 = qf.r2;
      sum.energyQuadCoeffs = qf.coeffs;
      const c2 = qf.coeffs[2];
      if (mode === "biaxial" && Number.isFinite(A0) && A0 > 0) {
        // ΔE = A0 * (C11 + C12) * ε^2  =>  Y_bi = C11 + C12 = c2 / A0
        sum.modulus2D_Nm = (c2 / A0) * STN_EV_A2_TO_NM;
        sum.modulus3D_Gpa = (10 * sum.modulus2D_Nm) / dEffA;
      } else if ((mode === "uniaxial_x" || mode === "uniaxial_y" || mode === "shear_xy") && Number.isFinite(A0) && A0 > 0) {
        // ΔE = (1/2) * A0 * M * ε^2  =>  M = 2 * c2 / A0
        sum.modulus2D_Nm = ((2 * c2) / A0) * STN_EV_A2_TO_NM;
        sum.modulus3D_Gpa = (10 * sum.modulus2D_Nm) / dEffA;
      } else if (mode === "vertical_z" && Number.isFinite(A0) && A0 > 0) {
        sum.modulus3D_Gpa = ((2 * c2) / (A0 * dEffA)) * STN_EV_A3_TO_GPA;
      } else if (mode === "hydrostatic" && Number.isFinite(V0) && V0 > 0) {
        sum.modulus3D_Gpa = ((2 * c2) / V0) * STN_EV_A3_TO_GPA;
      }
    }
  }

  // Poisson's ratio linear fit (transverse strain vs applied strain!)
  const pXs = [], pYs = [];
  for (const c of activeCases) {
    if (Math.abs(c.strainPct) > 6.5) continue;
    let perp = null;
    if (mode === "uniaxial_x") perp = c.derived.epsY_pct;
    else if (mode === "uniaxial_y") perp = c.derived.epsX_pct;
    else if (mode === "biaxial") perp = c.derived.epsZ_pct;
    else if (mode === "vertical_z") perp = c.derived.epsX_pct;
    if (Number.isFinite(perp)) { pXs.push(c.strainPct); pYs.push(perp); }
  }
  if (pXs.length >= 2) {
    const lf = _stnSolvePolyFit(pXs, pYs, 1);
    if (lf && Number.isFinite(lf.coeffs[1])) {
      sum.poissonRatio = -lf.coeffs[1];
      sum.poissonR2 = lf.r2;
    }
  }

  // Ideal tensile strength σ_max & critical strain ε_c (on ε >= 0)
  const posStress = activeCases.filter(c => c.strainPct >= 0 && Number.isFinite(c.derived.stress2D_Nm ?? c.derived.stressNum2D_Nm));
  if (posStress.length) {
    let bestC = posStress[0], bestS = -Infinity;
    for (const c of posStress) {
      const sv = Number.isFinite(c.derived.stress2D_Nm) ? c.derived.stress2D_Nm : c.derived.stressNum2D_Nm;
      if (sv > bestS) { bestS = sv; bestC = c; }
    }
    if (bestS > 0) {
      sum.idealStrength2D_Nm = bestS;
      sum.idealStrengthGpa = (10 * bestS) / dEffA;
      sum.criticalStrainPct = bestC.strainPct;
    }
  }

  // Band-gap sensitivity dEg/dε, Deformation Potentials Dv/Dc/Dg, & Phase Transitions (Dir↔Ind, Semi↔Metal)
  const bCases = activeCases.filter(c => c.bandAnalysis);
  if (bCases.length >= 2) {
    const semiCases = bCases.filter(c => !c.bandAnalysis.isMetal);
    if (semiCases.length >= 2) {
      const xsPct = semiCases.map(c => c.strainPct);
      const gs = semiCases.map(c => c.bandAnalysis.indirectGap);
      const lfG = _stnSolvePolyFit(xsPct, gs, 1);
      if (lfG) {
        sum.dEg_dEps_meV_pct = lfG.coeffs[1] * 1000; // meV per 1% strain
        sum.defPot_Dg_eV = lfG.coeffs[1] * 100;      // eV per 100% strain
      }
      const xsFrac = semiCases.map(c => c.derived.epsFrac);
      const lfV = _stnSolvePolyFit(xsFrac, semiCases.map(c => c.bandAnalysis.vbmEv), 1);
      const lfC = _stnSolvePolyFit(xsFrac, semiCases.map(c => c.bandAnalysis.cbmEv), 1);
      if (lfV) sum.defPot_Dv_eV = lfV.coeffs[1];
      if (lfC) sum.defPot_Dc_eV = lfC.coeffs[1];
    }
    // Detect exact transitions along sorted strain sequence!
    for (let i = 1; i < bCases.length; i++) {
      const prev = bCases[i - 1], cur = bCases[i];
      if (prev.bandAnalysis.gapType !== cur.bandAnalysis.gapType) {
        const mid = 0.5 * (prev.strainPct + cur.strainPct);
        sum.transitions.push({
          epsPct: mid,
          from: prev.bandAnalysis.gapType,
          to: cur.bandAnalysis.gapType,
          label: `${prev.bandAnalysis.gapType} → ${cur.bandAnalysis.gapType} (~${_stnFmtSigned(mid, 1)}%)`
        });
      }
    }
  }

  // Max Splitting & Magnetism
  const splits = bCases.map(c => Math.max(c.bandAnalysis.splitVbmMev || 0, c.bandAnalysis.splitCbmMev || 0)).filter(v => v > 0);
  if (splits.length) sum.maxSplitMev = Math.max(...splits);
  const mags = activeCases.map(c => Math.abs(c.thermo?.netSpinMag ?? NaN)).filter(Number.isFinite);
  if (mags.length) sum.maxMagMuB = Math.max(...mags);

  // Optical absorption edge shift dE_opt / dε (meV / %)
  const optPts = activeCases.filter(c => Number.isFinite(c.opticsComputed?.eOptOnset));
  if (optPts.length >= 2) {
    const lfO = _stnSolvePolyFit(optPts.map(c => c.strainPct), optPts.map(c => c.opticsComputed.eOptOnset), 1);
    if (lfO) sum.dEopt_dEps_meV_pct = lfO.coeffs[1] * 1000;
  }

  // Piezoelectric e_31 = dP_z / dε if Berry-phase polarization available
  const polPts = activeCases.filter(c => Number.isFinite(c.derived?.pz_uCcm2));
  if (polPts.length >= 2) {
    const lfP = _stnSolvePolyFit(polPts.map(c => c.derived.epsFrac), polPts.map(c => c.derived.pz_uCcm2), 1);
    if (lfP) sum.piezoE31 = lfP.coeffs[1];
  }

  S.summary = sum;
}

// ---------------- Realistic Multi-Mode CASTEP Strain Demo Generator ----------------

function loadStrainDemo() {
  const S = window.STRAIN_ANALYZER_STATE;
  const mode = S.strainMode || "biaxial";
  const strains = mode === "shear_xy"
    ? [0, 2, 4, 6, 8, 10]
    : [-6, -4, -2, 0, 2, 4, 6];

  const a0 = 3.248, b0 = 3.248, c0 = 19.50, h0 = 3.225, dBond0 = 2.482;
  const A0 = a0 * b0 * Math.sin(Math.PI / 3); // 9.136 A^2 (hexagonal Janus MoSSe)
  const nAtoms = 3;
  const E0 = -2845.620;
  const Y2D = mode === "shear_xy" ? 49.5 : (mode === "uniaxial_y" ? 121.0 : 126.5);
  const nu = mode === "biaxial" ? 0.25 : (mode === "shear_xy" ? 0.0 : 0.242);

  S.cases = [];
  for (const epsPct of strains) {
    const e = epsPct / 100;
    let a = a0, b = b0, gamma = 120.0, h = h0, dBond = dBond0;
    let dE_eV = 0, sig2D_Nm = 0;

    if (mode === "biaxial") {
      a = a0 * (1 + e);
      b = b0 * (1 + e);
      h = h0 * (1 - 0.56 * e + 1.4 * e * e);
      dBond = dBond0 * (1 + 0.52 * e + 0.35 * e * e);
      // Realistic anharmonic strain energy: ΔE = A0*(Y/(1-nu))*e^2 - beta*e^3
      const Ybi = Y2D / (1 - nu); // ~168.7 N/m
      dE_eV = (A0 * (Ybi / STN_EV_A2_TO_NM)) * (e * e - 2.6 * e * e * e);
      sig2D_Nm = Ybi * (e - 3.9 * e * e);
    } else if (mode === "uniaxial_x") {
      a = a0 * (1 + e);
      b = b0 * (1 - nu * e + 0.4 * e * e);
      h = h0 * (1 - 0.27 * e);
      dBond = dBond0 * (1 + 0.28 * e);
      dE_eV = 0.5 * A0 * (Y2D / STN_EV_A2_TO_NM) * (e * e - 2.2 * e * e * e);
      sig2D_Nm = Y2D * (e - 3.3 * e * e);
    } else if (mode === "uniaxial_y") {
      b = b0 * (1 + e);
      a = a0 * (1 - nu * e + 0.4 * e * e);
      h = h0 * (1 - 0.26 * e);
      dBond = dBond0 * (1 + 0.27 * e);
      dE_eV = 0.5 * A0 * (Y2D / STN_EV_A2_TO_NM) * (e * e - 2.4 * e * e * e);
      sig2D_Nm = Y2D * (e - 3.6 * e * e);
    } else if (mode === "shear_xy") {
      gamma = 120.0 - (e * 180 / Math.PI) * 0.866;
      h = h0 * (1 - 0.12 * e * e);
      dBond = dBond0 * (1 + 0.35 * e * e);
      dE_eV = 0.5 * A0 * (Y2D / STN_EV_A2_TO_NM) * (e * e - 1.8 * e * e * e);
      sig2D_Nm = Y2D * (e - 2.7 * e * e);
    } else if (mode === "vertical_z") {
      h = h0 * (1 + e);
      a = a0 * (1 - 0.18 * e);
      b = b0 * (1 - 0.18 * e);
      dBond = dBond0 * (1 + 0.38 * e);
      dE_eV = 0.5 * (A0 * 6.5) * (42.0 / STN_EV_A3_TO_GPA) * (e * e - 3.2 * e * e * e);
      sig2D_Nm = 0.1 * 6.5 * 42.0 * (e - 4.8 * e * e);
    } else {
      const lin = Math.pow(1 + e, 1 / 3) - 1;
      a = a0 * (1 + lin); b = b0 * (1 + lin); h = h0 * (1 + lin);
      dE_eV = 0.5 * (A0 * c0) * (68.0 / STN_EV_A3_TO_GPA) * (e * e - 2.0 * e * e * e);
      sig2D_Nm = 0.1 * c0 * 68.0 * (e - 3.0 * e * e);
    }

    const areaXY = a * b * Math.sin(gamma * Math.PI / 180);
    const volume = areaXY * c0;
    const sigGpa = sig2D_Nm / (0.1 * c0);

    // Realistic Janus MoSSe Electronic Band Edges vs Strain (Direct K-K near 0% -> Indirect Γ-K at tensile/compressive!)
    const eVbmK = -0.35 - 3.1 * e;
    const eVbmG = -0.52 + 4.8 * e; // Γ rises sharply under tensile strain -> crosses K around +1.8%!
    const eCbmK = 1.24 - 11.5 * e;
    const eCbmM = 1.62 - 3.2 * e;  // Q/M valley drops under compressive strain -> crosses K around -3.6%!

    const vbmEv = Math.max(eVbmK, eVbmG);
    const cbmEv = Math.min(eCbmK, eCbmM);
    const vbmLabel = eVbmG > eVbmK ? "Γ" : "K";
    const cbmLabel = eCbmM < eCbmK ? "M" : "K";
    const indirectGap = Math.max(0, cbmEv - vbmEv);
    const dirK = Math.max(0, eCbmK - eVbmK);
    const dirG = Math.max(0, (eCbmK + 0.92) - eVbmG);
    const directGap = Math.min(dirK, dirG);
    const isMetal = indirectGap <= 0.015;
    const isDirect = !isMetal && vbmLabel === cbmLabel && Math.abs(directGap - indirectGap) < 0.015;
    const gapType = isMetal ? "Metal" : (isDirect ? "Direct" : "Indirect");

    // SOC / Rashba / Valley splitting & strain-induced magnetism
    const splitVbmMev = Math.max(95, 168.5 + 310 * e + 820 * e * e);
    const splitCbmMev = Math.max(8, 21.4 + 95 * e);
    const valleyVbmMev = 14.2 + 185 * e;
    const valleyCbmMev = 4.6 + 52 * e;
    const rashbaAlphaEvA = Math.max(0.08, 0.49 + 2.8 * e - 4.2 * e * e);
    const netSpinMag = epsPct >= 4 ? Number(((epsPct - 3.2) * 0.24).toFixed(3)) : 0.0;

    // Synthesize realistic 4-band E(k) preview along Γ -> M -> K -> Γ -> K'
    const nk = 61;
    const kDist = Array.from({ length: nk }, (_, i) => (i / (nk - 1)) * 3.8);
    const evalCurve = (vals, t) => {
      // Piecewise smooth cosine interpolation across nodes [0:Γ, 0.28:M, 0.52:K, 0.78:Γ, 1.0:K']
      const nodes = [0, 0.28, 0.52, 0.78, 1.0];
      let seg = 0;
      while (seg < nodes.length - 2 && t > nodes[seg + 1]) seg++;
      const u = (t - nodes[seg]) / (nodes[seg + 1] - nodes[seg]);
      const mu = (1 - Math.cos(u * Math.PI)) * 0.5;
      return vals[seg] * (1 - mu) + vals[seg + 1] * mu;
    };
    const eRef = isMetal ? 0 : vbmEv;
    const vTopNodes = [eVbmG, eVbmG - 0.65, eVbmK, eVbmG, eVbmK - valleyVbmMev / 1000];
    const vSubNodes = [eVbmG - 0.04, eVbmG - 0.78, eVbmK - splitVbmMev / 1000, eVbmG - 0.04, eVbmK - splitVbmMev / 1000 + valleyVbmMev / 1000];
    const cBotNodes = [eCbmK + 0.95, eCbmM, eCbmK, eCbmK + 0.95, eCbmK - valleyCbmMev / 1000];
    const cSupNodes = [eCbmK + 1.15, eCbmM + 0.16, eCbmK + splitCbmMev / 1000, eCbmK + 1.15, eCbmK + splitCbmMev / 1000 + valleyCbmMev / 1000];
    const mkBand = (nodes, spin, bIdx) => ({
      spin, bandIdx: bIdx,
      e: kDist.map((_, i) => evalCurve(nodes, i / (nk - 1)) - eRef)
    });

    // Synthesize realistic Optical Spectra (redshifting under tensile strain + blueshifting under compression!)
    const nOpt = 320, emax = 8.0;
    const hw = Array.from({ length: nOpt }, (_, i) => (emax * i) / (nOpt - 1));
    const eA = Math.max(0.65, directGap + 0.18);
    const eB = eA + splitVbmMev / 1000;
    const eC = eA + 1.25 - 2.4 * e;
    const eD = 4.95 - 5.5 * e;
    const osc = (E, E0p, amp, gam) => {
      const num = amp * E * gam;
      const den = Math.pow(E * E - E0p * E0p, 2) + Math.pow(E * gam, 2);
      return num / Math.max(den, 1e-4);
    };
    const eps2 = hw.map(E => {
      if (E < 0.05) return 0;
      const cut = 1 / (1 + Math.exp(-(E - Math.max(0.25, directGap - 0.08)) / 0.06));
      return cut * (
        osc(E, eA, 2.8, 0.24) +
        osc(E, eB, 2.2, 0.28) +
        osc(E, eC, 11.5, 0.55) +
        osc(E, eD, 16.0, 0.95)
      );
    });
    // Kramers–Kronig real dielectric eps1(w)
    const eps1 = hw.map((E, idx) => {
      let integral = 0;
      const dE = emax / (nOpt - 1);
      for (let j = 1; j < nOpt; j++) {
        if (j === idx) continue;
        const ep = hw[j];
        integral += (ep * eps2[j]) / (ep * ep - E * E);
      }
      return 1.0 + (2.0 / Math.PI) * integral * dE;
    });

    const fullOpt = typeof _optDeriveFullConstantsFromEps === "function"
      ? _optDeriveFullConstantsFromEps(hw, eps1, eps2, STN_ALPHA_MS_CONST, { cLenA: c0, dEffA: 6.5, volA3: volume })
      : null;
    const demoOptics = _stnNormalizeOpticsSpec(fullOpt, hw);

    const signLbl = epsPct > 0 ? `+${epsPct}%` : `${epsPct}%`;
    S.cases.push({
      id: `stn_demo_${mode}_${epsPct}`,
      name: `MoSSe_${mode}_${signLbl}`,
      folderPath: `Demo_MoSSe_${mode}/${signLbl}`,
      seed: `MoSSe_${signLbl}`,
      strainPct: epsPct,
      strainFromName: epsPct,
      strainManual: false,
      strainSourceTag: "lattice",
      enabled: true,
      filesLoaded: ["MoSSe.castep", "MoSSe_BandStr.bands", "MoSSe_Optics.ome_bin", "MoSSe.cell"],
      nAtoms,
      thermo: {
        totalEnergyEv: E0 + dE_eV,
        fermiEv: 0,
        stressGpa: {
          xx: (mode === "biaxial" || mode === "uniaxial_x" || mode === "hydrostatic") ? sigGpa : 0,
          yy: (mode === "biaxial" || mode === "uniaxial_y" || mode === "hydrostatic") ? sigGpa : 0,
          zz: (mode === "vertical_z" || mode === "hydrostatic") ? sigGpa : 0,
          xy: mode === "shear_xy" ? sigGpa : 0,
          xz: 0, yz: 0, pressure: -sigGpa * (mode === "biaxial" ? 2 / 3 : 1 / 3)
        },
        netSpinMag,
        maxAtomSpin: netSpinMag * 0.85,
        isSoc: true,
        isSpinPol: true,
        spaceGroup: mode === "biaxial" ? "P3m1 (156)" : "Cm (8)",
        functional: "PBE+SOC (Demo)"
      },
      crys: { a, b, c: c0, alpha: 90, beta: 90, gamma, areaXY, volume, thicknessA: h, meanBondA: dBond, minBondA: dBond - 0.04, formula: "MoSSe" },
      bandAnalysis: {
        ns: 1, isSoc: true, efEv: 0,
        vbmEv, cbmEv, vbmRelEf: vbmEv, cbmRelEf: cbmEv,
        indirectGap, directGap, gapType, isDirect, isMetal,
        vbmLabel, cbmLabel,
        gapUpEv: indirectGap, gapDnEv: null,
        splitVbmMev, splitCbmMev, splitKind: "SOC",
        valleyVbmMev, valleyCbmMev, rashbaAlphaEvA,
        mHole: Number((0.64 - 1.8 * e + 8 * e * e).toFixed(2)),
        mElec: Number((0.46 - 0.9 * e + 4 * e * e).toFixed(2)),
        hsMap: {
          "Γ": { vbmRel: eVbmG, cbmRel: eCbmK + 0.95, gapEv: eCbmK + 0.95 - eVbmG },
          "M": { vbmRel: eVbmG - 0.65, cbmRel: eCbmM, gapEv: eCbmM - (eVbmG - 0.65) },
          "K": { vbmRel: eVbmK, cbmRel: eCbmK, gapEv: Math.max(0, eCbmK - eVbmK) },
          "K′": { vbmRel: eVbmK - valleyVbmMev / 1000, cbmRel: eCbmK - valleyCbmMev / 1000, gapEv: Math.max(0, eCbmK - eVbmK) }
        },
        preview: {
          kDist, kMax: 3.8,
          bands: [mkBand(vSubNodes, 0, 0), mkBand(vTopNodes, 0, 1), mkBand(cBotNodes, 0, 2), mkBand(cSupNodes, 0, 3)],
          hsTicks: [{ x: 0, label: "Γ" }, { x: 1.06, label: "M" }, { x: 1.98, label: "K" }, { x: 2.96, label: "Γ" }, { x: 3.8, label: "K′" }],
          refIsVbm: !isMetal
        }
      },
      opticalTensor: null,
      opticalXcds: [],
      polar: { pOutPlane_uCcm2: Number((1.42 + 4.8 * e).toFixed(3)) },
      demoOptics,
      opticsComputed: demoOptics,
      derived: {},
      isDemo: true
    });
  }

  S.refCaseId = S.cases.find(c => Math.abs(c.strainPct) < 1e-6)?.id || S.cases[0].id;
  S.activeCaseIdx = S.cases.findIndex(c => c.id === S.refCaseId);
  _stnRecomputeAll();
  renderStrainAnalyzerAll();
  if (typeof showToast === "function") {
    showToast(`🧪 Loaded realistic Janus MoSSe (${STN_MODE_META[mode].shortLabel}) CASTEP Strain Demo!`, "success");
  }
}
window.loadStrainDemo = loadStrainDemo;

function clearStrainAnalyzer() {
  const S = window.STRAIN_ANALYZER_STATE;
  S.cases = [];
  S.refCaseId = null;
  S.activeCaseIdx = 0;
  S.summary = null;
  renderStrainAnalyzerAll();
}
window.clearStrainAnalyzer = clearStrainAnalyzer;

// ---------------- Interactive UI Controls & State Updates ----------------

function onStrainModeChange(modeKey) {
  const S = window.STRAIN_ANALYZER_STATE;
  if (!STN_MODE_META[modeKey]) return;
  S.strainMode = modeKey;
  // If user is currently viewing the built-in demo, regenerate demo tailored to the newly chosen strain mode!
  if (S.cases.length && S.cases.every(c => c.isDemo)) {
    loadStrainDemo();
    return;
  }
  _stnRecomputeAll();
  renderStrainAnalyzerAll();
}
window.onStrainModeChange = onStrainModeChange;

function onStrainControlChange() {
  const S = window.STRAIN_ANALYZER_STATE;
  const gVal = (id, fb) => { const el = document.getElementById(id); return el ? el.value : fb; };
  const gNum = (id, fb) => { const v = parseFloat(gVal(id, fb)); return Number.isFinite(v) ? v : fb; };
  const gChk = (id, fb) => { const el = document.getElementById(id); return el ? Boolean(el.checked) : fb; };

  S.strainSource = gVal("stn-strain-source", S.strainSource);
  S.spectrumQty = gVal("stn-opt-qty", S.spectrumQty);
  S.polMode = gVal("stn-pol-mode", S.polMode);
  S.emaxEv = Math.max(3, Math.min(20, gNum("stn-emax-ev", S.emaxEv)));
  S.smearingEv = Math.max(0.02, Math.min(0.8, gNum("stn-smear-ev", S.smearingEv)));
  S.scissorsEv = Math.max(-2, Math.min(5, gNum("stn-scissors-ev", S.scissorsEv)));
  S.dEffA = Math.max(1.5, Math.min(30, gNum("stn-deff-a", S.dEffA)));
  S.fitMode = gVal("stn-fit-mode", S.fitMode);
  S.use2dRenorm = gChk("stn-2d-renorm", S.use2dRenorm);
  S.showVisibleBand = gChk("stn-show-vis", S.showVisibleBand);
  S.showTransitions = gChk("stn-show-trans", S.showTransitions);
  S.showLabels = gChk("stn-show-labels", S.showLabels);

  _stnRecomputeAll();
  renderStrainAnalyzerAll();
}
window.onStrainControlChange = onStrainControlChange;

function setStrainView(viewKey) {
  const S = window.STRAIN_ANALYZER_STATE;
  S.activeView = viewKey;
  document.querySelectorAll("#stn-view-tab-bar .sv-view-tab-btn").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.stnView === viewKey);
  });
  renderStrainCanvas();
}
window.setStrainView = setStrainView;

function selectStrainCaseIdx(idx) {
  const S = window.STRAIN_ANALYZER_STATE;
  if (!S.cases.length) return;
  S.activeCaseIdx = Math.max(0, Math.min(S.cases.length - 1, parseInt(idx, 10) || 0));
  _stnSyncScrubBar();
  renderStrainCanvas();
}
window.selectStrainCaseIdx = selectStrainCaseIdx;

function stepStrainCase(delta) {
  const S = window.STRAIN_ANALYZER_STATE;
  if (!S.cases.length) return;
  S.activeCaseIdx = (S.activeCaseIdx + delta + S.cases.length) % S.cases.length;
  _stnSyncScrubBar();
  renderStrainCanvas();
}
window.stepStrainCase = stepStrainCase;

function setStrainRefCase(caseId) {
  const S = window.STRAIN_ANALYZER_STATE;
  S.refCaseId = caseId;
  S.cases.forEach(c => { if (!c.strainManual) c.strainManual = false; });
  _stnRecomputeAll();
  renderStrainAnalyzerAll();
  if (typeof showToast === "function") showToast("🎯 Updated 0% unstrained reference structure & recalculated all strain moduli!", "success");
}
window.setStrainRefCase = setStrainRefCase;

function toggleStrainCaseEnabled(caseId, checked) {
  const S = window.STRAIN_ANALYZER_STATE;
  const c = S.cases.find(x => x.id === caseId);
  if (!c) return;
  c.enabled = Boolean(checked);
  _stnRecomputeAll();
  renderStrainAnalyzerAll();
}
window.toggleStrainCaseEnabled = toggleStrainCaseEnabled;

function updateStrainCaseValue(caseId, val) {
  const S = window.STRAIN_ANALYZER_STATE;
  const c = S.cases.find(x => x.id === caseId);
  const num = parseFloat(val);
  if (!c || !Number.isFinite(num)) return;
  c.strainPct = num;
  c.strainManual = true;
  c.strainSourceTag = "manual";
  _stnRecomputeAll();
  renderStrainAnalyzerAll();
}
window.updateStrainCaseValue = updateStrainCaseValue;

function updateStrainCaseName(caseId, val) {
  const S = window.STRAIN_ANALYZER_STATE;
  const c = S.cases.find(x => x.id === caseId);
  if (!c) return;
  c.name = String(val || "").trim() || c.seed;
  renderStrainCanvas();
  _stnSyncScrubBar();
}
window.updateStrainCaseName = updateStrainCaseName;

function deleteStrainCase(caseId) {
  const S = window.STRAIN_ANALYZER_STATE;
  S.cases = S.cases.filter(x => x.id !== caseId);
  if (S.refCaseId === caseId) S.refCaseId = null;
  S.activeCaseIdx = Math.max(0, Math.min(S.activeCaseIdx, S.cases.length - 1));
  _stnRecomputeAll();
  renderStrainAnalyzerAll();
}
window.deleteStrainCase = deleteStrainCase;

// ---------------- Publication-Grade 2D Canvas Drawing Engine ----------------

function _stnDrawPanelBox(ctx, g, xLabel, yLabel, title, st, opts = {}) {
  const { x, y, w, h, xLo, xHi, yLo, yHi } = g;
  const ink = st.inkColor || "#000000";
  const bw = Number(st.borderWidth) || 1.7;
  const fontFam = st.fontFamily || '"Times New Roman", Times, Georgia, serif';
  const titleWeight = st.boldAxes ? "700" : "600";

  // Clean panel background
  ctx.save();
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(x, y, w, h);

  // Optional subtle Visible Spectrum Band (1.65 - 3.10 eV) for optical photon energy panels
  if (opts.visibleBand && xHi > 1.65 && xLo < 3.10) {
    const vx0 = x + ((Math.max(xLo, 1.65) - xLo) / (xHi - xLo)) * w;
    const vx1 = x + ((Math.min(xHi, 3.10) - xLo) / (xHi - xLo)) * w;
    const grad = ctx.createLinearGradient(vx0, 0, vx1, 0);
    grad.addColorStop(0.00, "rgba(239,68,68,0.13)");
    grad.addColorStop(0.22, "rgba(249,115,22,0.13)");
    grad.addColorStop(0.42, "rgba(234,179,8,0.13)");
    grad.addColorStop(0.62, "rgba(34,197,94,0.13)");
    grad.addColorStop(0.82, "rgba(59,130,246,0.13)");
    grad.addColorStop(1.00, "rgba(139,92,246,0.13)");
    ctx.fillStyle = grad;
    ctx.fillRect(vx0, y, Math.max(0, vx1 - vx0), h);
    ctx.font = `700 9.5px 'Inter', sans-serif`;
    ctx.fillStyle = "rgba(100,116,139,0.85)";
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    if (vx1 - vx0 > 38) ctx.fillText("Visible", (vx0 + vx1) / 2, y + 4);
  }

  // Grid & Ticks
  const xt = opts.customXTicks ? { ticks: opts.customXTicks.map(t => t.x), step: 1 } : _stnNiceTicks(xLo, xHi, 5);
  const yt = _stnNiceTicks(yLo, yHi, 5);
  const sx = (v) => x + ((v - xLo) / (xHi - xLo || 1)) * w;
  const sy = (v) => y + h - ((v - yLo) / (yHi - yLo || 1)) * h;

  if (st.gridMode && st.gridMode !== "off") {
    ctx.strokeStyle = st.gridMode === "normal" ? "#cbd5e1" : "#eef2f6";
    ctx.lineWidth = 0.9;
    ctx.setLineDash(st.gridMode === "normal" ? [] : [3, 3]);
    for (const tx of xt.ticks) {
      const px = sx(tx);
      if (px > x + 1 && px < x + w - 1) { ctx.beginPath(); ctx.moveTo(px, y); ctx.lineTo(px, y + h); ctx.stroke(); }
    }
    for (const ty of yt.ticks) {
      const py = sy(ty);
      if (py > y + 1 && py < y + h - 1) { ctx.beginPath(); ctx.moveTo(x, py); ctx.lineTo(x + w, py); ctx.stroke(); }
    }
    ctx.setLineDash([]);
  }

  // Zero reference line if inside range
  if (opts.zeroY && yLo < 0 && yHi > 0) {
    const py0 = sy(0);
    ctx.strokeStyle = "#94a3b8";
    ctx.lineWidth = 1.0;
    ctx.setLineDash([4, 4]);
    ctx.beginPath(); ctx.moveTo(x, py0); ctx.lineTo(x + w, py0); ctx.stroke();
    ctx.setLineDash([]);
  }
  if (opts.zeroX && xLo < 0 && xHi > 0) {
    const px0 = sx(0);
    ctx.strokeStyle = "#cbd5e1";
    ctx.lineWidth = 1.0;
    ctx.setLineDash([4, 4]);
    ctx.beginPath(); ctx.moveTo(px0, y); ctx.lineTo(px0, y + h); ctx.stroke();
    ctx.setLineDash([]);
  }

  // Box border
  ctx.strokeStyle = ink;
  ctx.lineWidth = bw;
  ctx.strokeRect(x, y, w, h);

  // Tick marks & numeric labels
  const tLen = st.tickDir === "none" ? 0 : (st.tickDir === "out" ? -5 : 5);
  const tSz = Number(st.tickSize) || 11.5;
  ctx.font = `400 ${tSz}px ${fontFam}`;
  ctx.fillStyle = ink;

  // X ticks
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  if (opts.customXTicks) {
    for (const t of opts.customXTicks) {
      const px = sx(t.x);
      if (tLen) {
        ctx.beginPath(); ctx.moveTo(px, y + h); ctx.lineTo(px, y + h - tLen); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(px, y); ctx.lineTo(px, y + tLen); ctx.stroke();
      }
      ctx.fillText(t.label, px, y + h + (st.tickDir === "out" ? 7 : 4));
    }
  } else {
    for (const tx of xt.ticks) {
      const px = sx(tx);
      if (tLen) {
        ctx.beginPath(); ctx.moveTo(px, y + h); ctx.lineTo(px, y + h - tLen); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(px, y); ctx.lineTo(px, y + tLen); ctx.stroke();
      }
      ctx.fillText(_stnFmtTick(tx, xt.step), px, y + h + (st.tickDir === "out" ? 7 : 4));
    }
  }

  // Y ticks
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  for (const ty of yt.ticks) {
    const py = sy(ty);
    if (tLen) {
      ctx.beginPath(); ctx.moveTo(x, py); ctx.lineTo(x + tLen, py); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x + w, py); ctx.lineTo(x + w - tLen, py); ctx.stroke();
    }
    ctx.fillText(_stnFmtTick(ty, yt.step), x - (st.tickDir === "out" ? 8 : 5), py);
  }

  // Panel Title
  ctx.font = `${titleWeight} ${Number(st.titleSize) || 14}px ${fontFam}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "bottom";
  ctx.fillStyle = ink;
  _stnDrawSci(ctx, title, x, y - 7);

  // X Axis Label
  ctx.font = `${titleWeight} ${Number(st.axisLabelSize) || 13}px ${fontFam}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  _stnDrawSci(ctx, xLabel, x + w / 2, y + h + tSz + 10);

  // Y Axis Label (rotated)
  ctx.save();
  ctx.translate(x - 44, y + h / 2);
  ctx.rotate(-Math.PI / 2);
  ctx.textAlign = "center";
  ctx.textBaseline = "bottom";
  _stnDrawSci(ctx, yLabel, 0, 0);
  ctx.restore();

  ctx.restore();
}

function _stnDrawCurve(ctx, g, xs, ys, color, opts = {}) {
  const { x, y, w, h, xLo, xHi, yLo, yHi } = g;
  const sx = (v) => x + ((v - xLo) / (xHi - xLo || 1)) * w;
  const sy = (v) => y + h - ((v - yLo) / (yHi - yLo || 1)) * h;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x + 1, y + 1, w - 2, h - 2);
  ctx.clip();

  if (opts.line !== false && xs.length >= 2) {
    ctx.strokeStyle = color;
    ctx.lineWidth = opts.lineWidth || 2.1;
    if (opts.dash) ctx.setLineDash(opts.dash);
    ctx.beginPath();
    let started = false;
    for (let i = 0; i < xs.length; i++) {
      if (!Number.isFinite(xs[i]) || !Number.isFinite(ys[i])) { started = false; continue; }
      const px = sx(xs[i]), py = sy(ys[i]);
      if (!started) { ctx.moveTo(px, py); started = true; } else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.setLineDash([]);
  }

  if (opts.markers) {
    const r = opts.radius || 4.2;
    for (let i = 0; i < xs.length; i++) {
      if (!Number.isFinite(xs[i]) || !Number.isFinite(ys[i])) continue;
      const px = sx(xs[i]), py = sy(ys[i]);
      ctx.beginPath();
      if (opts.shape === "square") {
        ctx.rect(px - r, py - r, r * 2, r * 2);
      } else if (opts.shape === "triangle") {
        ctx.moveTo(px, py - r * 1.15); ctx.lineTo(px + r * 1.05, py + r * 0.9); ctx.lineTo(px - r * 1.05, py + r * 0.9); ctx.closePath();
      } else if (opts.shape === "diamond") {
        ctx.moveTo(px, py - r * 1.15); ctx.lineTo(px + r * 1.05, py); ctx.lineTo(px, py + r * 1.15); ctx.lineTo(px - r * 1.05, py); ctx.closePath();
      } else {
        ctx.arc(px, py, r, 0, Math.PI * 2);
      }
      ctx.fillStyle = opts.hollow ? "#ffffff" : color;
      ctx.fill();
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
  }
  ctx.restore();
}

function _stnDrawLegend(ctx, g, items, pos = "tr") {
  if (!items || !items.length) return;
  ctx.save();
  ctx.font = "600 10.5px 'Inter', sans-serif";
  const lineH = 15;
  const padX = 8, padY = 5, swatchW = 16;
  const maxTw = Math.max(...items.map(it => _stnMeasureSci(ctx, it.label)));
  const boxW = padX * 2 + swatchW + 6 + maxTw;
  const boxH = padY * 2 + items.length * lineH;
  const bx = (pos === "tl" || pos === "bl") ? g.x + 8 : (g.x + g.w - boxW - 8);
  const by = (pos === "bl" || pos === "br") ? (g.y + g.h - boxH - 8) : g.y + 8;

  ctx.fillStyle = "rgba(255,255,255,0.90)";
  ctx.strokeStyle = "rgba(148,163,184,0.6)";
  ctx.lineWidth = 1;
  ctx.fillRect(bx, by, boxW, boxH);
  ctx.strokeRect(bx, by, boxW, boxH);

  items.forEach((it, idx) => {
    const cy = by + padY + idx * lineH + lineH * 0.5;
    ctx.strokeStyle = it.color;
    ctx.lineWidth = 2.2;
    ctx.setLineDash(it.dash || []);
    ctx.beginPath(); ctx.moveTo(bx + padX, cy); ctx.lineTo(bx + padX + swatchW, cy); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = "#0f172a";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    _stnDrawSci(ctx, it.label, bx + padX + swatchW + 6, cy);
  });
  ctx.restore();
}

function _stnDrawNoData(ctx, g, msg) {
  ctx.save();
  ctx.fillStyle = "#64748b";
  ctx.font = "600 12px 'Inter', sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(msg, g.x + g.w / 2, g.y + g.h / 2);
  ctx.restore();
}

function _stnPadRange(vals, minSpan = 0.2, padFrac = 0.12) {
  const f = vals.filter(Number.isFinite);
  if (!f.length) return [0, 1];
  let lo = Math.min(...f), hi = Math.max(...f);
  if (hi - lo < minSpan) {
    const mid = 0.5 * (lo + hi);
    lo = mid - minSpan * 0.5;
    hi = mid + minSpan * 0.5;
  }
  const pad = (hi - lo) * padFrac;
  return [lo - pad, hi + pad];
}

// ---------------- Panel Renderers ----------------

function _stnPanelEnergy(ctx, box, cases, sum, st, panelTag) {
  const pts = cases.filter(c => Number.isFinite(c.derived?.dE_meV_atom));
  const [xLo, xHi] = _stnPadRange(cases.map(c => c.strainPct), 2, 0.08);
  const [yLo, yHi] = pts.length ? _stnPadRange(pts.map(c => c.derived.dE_meV_atom), 20, 0.14) : [0, 100];
  const g = { ...box, xLo, xHi, yLo: Math.min(0, yLo), yHi, key: "energy", label: "Strain Energy ΔE" };
  _stnDrawPanelBox(ctx, g, sum.modeMeta.axisLabel, "Strain Energy ΔE (meV/atom)", `${panelTag} Strain Energy & Elastic Fit`, st, { zeroX: true, zeroY: true });
  if (!pts.length) { _stnDrawNoData(ctx, g, "Upload *.castep files with Total Energy"); return g; }

  const xs = pts.map(c => c.strainPct);
  const ys = pts.map(c => c.derived.dE_meV_atom);
  const pal = typeof getPostDataColorPalette === "function" ? getPostDataColorPalette() : ["#1d4ed8", "#dc2626", "#059669", "#d97706"];

  // Smooth quadratic harmonic elastic curve
  const qf = _stnSolvePolyFit(xs, ys, 2);
  if (qf && window.STRAIN_ANALYZER_STATE.fitMode !== "none") {
    const fxs = [], fys = [];
    for (let i = 0; i <= 80; i++) {
      const xv = xLo + (xHi - xLo) * (i / 80);
      fxs.push(xv);
      fys.push(qf.coeffs[0] + qf.coeffs[1] * xv + qf.coeffs[2] * xv * xv);
    }
    _stnDrawCurve(ctx, g, fxs, fys, "#94a3b8", { lineWidth: 1.6, dash: [5, 4] });
  }
  _stnDrawCurve(ctx, g, xs, ys, pal[0], { lineWidth: st.lineWidth || 2.1, markers: true, radius: 4.5 });

  const leg = [{ color: pal[0], label: "DFT ΔE (meV/atom)" }];
  if (Number.isFinite(sum.modulus2D_Nm)) {
    leg.push({ color: "#64748b", dash: [5, 4], label: `${sum.modeMeta.modulusSym} = ${_stnFmt(sum.modulus2D_Nm, 1)} N/m` });
  } else if (Number.isFinite(sum.modulus3D_Gpa)) {
    leg.push({ color: "#64748b", dash: [5, 4], label: `${sum.modeMeta.modulusSym} = ${_stnFmt(sum.modulus3D_Gpa, 1)} GPa` });
  }
  _stnDrawLegend(ctx, g, leg, "tl");
  return g;
}

function _stnPanelStress(ctx, box, cases, sum, st, panelTag) {
  const is3D = (sum.mode === "vertical_z" || sum.mode === "hydrostatic");
  const getTen = (c) => is3D ? c.derived?.stressCellGpa : c.derived?.stress2D_Nm;
  const getNum = (c) => is3D ? c.derived?.stressNumGpa : c.derived?.stressNum2D_Nm;
  const allY = [...cases.map(getTen), ...cases.map(getNum)].filter(Number.isFinite);
  const [xLo, xHi] = _stnPadRange(cases.map(c => c.strainPct), 2, 0.08);
  const [yLo, yHi] = allY.length ? _stnPadRange(allY, 2, 0.14) : [-10, 10];
  const unit = is3D ? "GPa" : "N/m";
  const g = { ...box, xLo, xHi, yLo, yHi, key: "stress", label: `Stress (${unit})` };
  _stnDrawPanelBox(ctx, g, sum.modeMeta.axisLabel, `Stress σ (${unit})`, `${panelTag} Stress–Strain Curve σ(ε)`, st, { zeroX: true, zeroY: true });
  if (!allY.length) { _stnDrawNoData(ctx, g, "Requires *.castep Stress Tensor or ≥2 Energy points"); return g; }

  const pal = typeof getPostDataColorPalette === "function" ? getPostDataColorPalette() : ["#1d4ed8", "#dc2626", "#059669", "#d97706"];
  const leg = [];
  const tenPts = cases.filter(c => Number.isFinite(getTen(c)));
  if (tenPts.length) {
    _stnDrawCurve(ctx, g, tenPts.map(c => c.strainPct), tenPts.map(getTen), pal[1], { lineWidth: st.lineWidth || 2.1, markers: true, shape: "circle" });
    leg.push({ color: pal[1], label: "CASTEP Stress Tensor" });
  }
  const numPts = cases.filter(c => Number.isFinite(getNum(c)));
  if (numPts.length) {
    _stnDrawCurve(ctx, g, numPts.map(c => c.strainPct), numPts.map(getNum), pal[0], { lineWidth: 1.7, dash: [5, 3], markers: true, shape: "square", hollow: true, radius: 3.6 });
    leg.push({ color: pal[0], dash: [5, 3], label: "(1/A_{0}) dE/dε" });
  }
  _stnDrawLegend(ctx, g, leg, "tl");
  return g;
}

function _stnPanelBandGap(ctx, box, cases, sum, st, panelTag) {
  const bPts = cases.filter(c => c.bandAnalysis);
  const [xLo, xHi] = _stnPadRange(cases.map(c => c.strainPct), 2, 0.08);
  const allG = [...bPts.map(c => c.bandAnalysis.indirectGap), ...bPts.map(c => c.bandAnalysis.directGap)].filter(Number.isFinite);
  const [yLo, yHi] = allG.length ? _stnPadRange([0, ...allG], 0.5, 0.14) : [0, 2.5];
  const g = { ...box, xLo, xHi, yLo: Math.max(0, yLo), yHi, key: "bandgap", label: "Band Gap Eg (eV)" };
  _stnDrawPanelBox(ctx, g, sum.modeMeta.axisLabel, "Band Gap E_{g} (eV)", `${panelTag} Band Gap E_{g}(ε) & Transitions`, st, { zeroX: true });
  if (!bPts.length) { _stnDrawNoData(ctx, g, "Upload *_BandStr.bands or *.bands files"); return g; }

  const pal = typeof getPostDataColorPalette === "function" ? getPostDataColorPalette() : ["#1d4ed8", "#dc2626", "#059669", "#d97706"];

  // Mark Direct <-> Indirect / Metallic transition vertical lines
  if (window.STRAIN_ANALYZER_STATE.showTransitions && sum.transitions.length) {
    const sx = (v) => g.x + ((v - xLo) / (xHi - xLo || 1)) * g.w;
    ctx.save();
    for (const tr of sum.transitions) {
      const px = sx(tr.epsPct);
      if (px > g.x + 4 && px < g.x + g.w - 4) {
        ctx.strokeStyle = "rgba(217,119,6,0.75)";
        ctx.lineWidth = 1.4;
        ctx.setLineDash([4, 3]);
        ctx.beginPath(); ctx.moveTo(px, g.y); ctx.lineTo(px, g.y + g.h); ctx.stroke();
        ctx.setLineDash([]);
        ctx.font = "700 9.5px 'Inter', sans-serif";
        ctx.fillStyle = "#b45309";
        ctx.textAlign = "center";
        ctx.textBaseline = "top";
        ctx.fillText(`${tr.from.slice(0, 3)}→${tr.to.slice(0, 3)}`, px, g.y + 4);
      }
    }
    ctx.restore();
  }

  _stnDrawCurve(ctx, g, bPts.map(c => c.strainPct), bPts.map(c => c.bandAnalysis.directGap), pal[1], {
    lineWidth: 1.7, dash: [5, 3], markers: true, shape: "triangle", hollow: true, radius: 4.2
  });
  _stnDrawCurve(ctx, g, bPts.map(c => c.strainPct), bPts.map(c => c.bandAnalysis.indirectGap), pal[0], {
    lineWidth: st.lineWidth || 2.2, markers: true, shape: "circle", radius: 4.5
  });

  const leg = [
    { color: pal[0], label: "Fundamental E_{g}" },
    { color: pal[1], dash: [5, 3], label: "Direct E_{g}^{dir}" }
  ];
  if (Number.isFinite(sum.dEg_dEps_meV_pct)) {
    leg.push({ color: "#b45309", dash: [3, 3], label: `dE_{g}/dε = ${_stnFmtSigned(sum.dEg_dEps_meV_pct, 1)} meV/%` });
  }
  _stnDrawLegend(ctx, g, leg, "tr");
  return g;
}

function _stnPanelBandEdges(ctx, box, cases, sum, st, panelTag) {
  const bPts = cases.filter(c => c.bandAnalysis);
  const [xLo, xHi] = _stnPadRange(cases.map(c => c.strainPct), 2, 0.08);
  const vals = [...bPts.map(c => c.bandAnalysis.vbmRelEf), ...bPts.map(c => c.bandAnalysis.cbmRelEf)].filter(Number.isFinite);
  const [yLo, yHi] = vals.length ? _stnPadRange(vals, 0.6, 0.16) : [-2, 2];
  const g = { ...box, xLo, xHi, yLo, yHi, key: "edges", label: "VBM & CBM (eV)" };
  _stnDrawPanelBox(ctx, g, sum.modeMeta.axisLabel, "E - E_{F} (eV)", `${panelTag} VBM & CBM Shifts (Deformation Pot.)`, st, { zeroX: true, zeroY: true });
  if (!bPts.length) { _stnDrawNoData(ctx, g, "Upload *.bands files to track VBM & CBM"); return g; }

  const pal = typeof getPostDataColorPalette === "function" ? getPostDataColorPalette() : ["#1d4ed8", "#dc2626", "#059669", "#d97706"];
  _stnDrawCurve(ctx, g, bPts.map(c => c.strainPct), bPts.map(c => c.bandAnalysis.cbmRelEf), pal[1], { lineWidth: st.lineWidth || 2.1, markers: true, shape: "square" });
  _stnDrawCurve(ctx, g, bPts.map(c => c.strainPct), bPts.map(c => c.bandAnalysis.vbmRelEf), pal[0], { lineWidth: st.lineWidth || 2.1, markers: true, shape: "circle" });
  _stnDrawLegend(ctx, g, [
    { color: pal[1], label: `CBM${Number.isFinite(sum.defPot_Dc_eV) ? ` (D_{c}=${_stnFmtSigned(sum.defPot_Dc_eV, 1)} eV)` : ""}` },
    { color: pal[0], label: `VBM${Number.isFinite(sum.defPot_Dv_eV) ? ` (D_{v}=${_stnFmtSigned(sum.defPot_Dv_eV, 1)} eV)` : ""}` }
  ], "tr");
  return g;
}

function _stnPanelEffMassOrSpinGap(ctx, box, cases, sum, st, panelTag) {
  const bPts = cases.filter(c => c.bandAnalysis);
  const [xLo, xHi] = _stnPadRange(cases.map(c => c.strainPct), 2, 0.08);
  const hasSpinGap = bPts.some(c => Number.isFinite(c.bandAnalysis.gapDnEv));
  const pal = typeof getPostDataColorPalette === "function" ? getPostDataColorPalette() : ["#1d4ed8", "#dc2626", "#059669", "#d97706"];

  if (hasSpinGap) {
    const ys = [...bPts.map(c => c.bandAnalysis.gapUpEv), ...bPts.map(c => c.bandAnalysis.gapDnEv)].filter(Number.isFinite);
    const [yLo, yHi] = _stnPadRange([0, ...ys], 0.4, 0.14);
    const g = { ...box, xLo, xHi, yLo: Math.max(0, yLo), yHi, key: "spingap", label: "Spin Gaps (eV)" };
    _stnDrawPanelBox(ctx, g, sum.modeMeta.axisLabel, "Spin-Resolved E_{g} (eV)", `${panelTag} Spin-Up / Spin-Down Gaps`, st, { zeroX: true });
    _stnDrawCurve(ctx, g, bPts.map(c => c.strainPct), bPts.map(c => c.bandAnalysis.gapUpEv), pal[1], { markers: true, shape: "circle" });
    _stnDrawCurve(ctx, g, bPts.map(c => c.strainPct), bPts.map(c => c.bandAnalysis.gapDnEv), pal[0], { dash: [5, 3], markers: true, shape: "triangle" });
    _stnDrawLegend(ctx, g, [{ color: pal[1], label: "Spin-Up E_{g}^{↑}" }, { color: pal[0], dash: [5, 3], label: "Spin-Down E_{g}^{↓}" }], "tr");
    return g;
  }

  const mPts = bPts.filter(c => Number.isFinite(c.bandAnalysis.mHole) || Number.isFinite(c.bandAnalysis.mElec));
  const vals = [...mPts.map(c => c.bandAnalysis.mHole), ...mPts.map(c => c.bandAnalysis.mElec)].filter(Number.isFinite);
  const [yLo, yHi] = vals.length ? _stnPadRange([0, ...vals], 0.3, 0.15) : [0, 2];
  const g = { ...box, xLo, xHi, yLo: Math.max(0, yLo), yHi, key: "effmass", label: "Effective Mass m*/m0" };
  _stnDrawPanelBox(ctx, g, sum.modeMeta.axisLabel, "Effective Mass m* / m_{0}", `${panelTag} Carrier Effective Masses (m_{e}*, m_{h}*)`, st, { zeroX: true });
  if (!mPts.length) { _stnDrawNoData(ctx, g, "Requires dense semiconductor *.bands path"); return g; }

  _stnDrawCurve(ctx, g, mPts.map(c => c.strainPct), mPts.map(c => c.bandAnalysis.mHole), pal[1], { markers: true, shape: "circle" });
  _stnDrawCurve(ctx, g, mPts.map(c => c.strainPct), mPts.map(c => c.bandAnalysis.mElec), pal[0], { markers: true, shape: "square" });
  _stnDrawLegend(ctx, g, [{ color: pal[1], label: "Hole m_{h}*" }, { color: pal[0], label: "Electron m_{e}*" }], "tr");
  return g;
}

function _stnPanelActiveBandStructure(ctx, box, activeCase, st, panelTag) {
  const prev = activeCase?.bandAnalysis?.preview;
  const g = { ...box, xLo: 0, xHi: prev?.kMax || 1, yLo: -2.6, yHi: 3.4, key: "bandstr", label: "Band E(k)" };
  const lbl = activeCase ? `${activeCase.name} (${_stnFmtSigned(activeCase.strainPct, 1)}%)` : "No Case";
  _stnDrawPanelBox(ctx, g, "High-Symmetry k-Path", prev?.refIsVbm ? "E - E_{VBM} (eV)" : "E - E_{F} (eV)", `${panelTag} Active Bands: ${lbl}`, st, {
    zeroY: true,
    customXTicks: prev?.hsTicks?.length ? prev.hsTicks : null
  });
  if (!prev || !prev.bands.length) { _stnDrawNoData(ctx, g, "Select a strain case with *.bands"); return g; }

  const pal = typeof getPostDataColorPalette === "function" ? getPostDataColorPalette() : ["#1d4ed8", "#dc2626", "#059669", "#d97706"];
  for (const b of prev.bands) {
    _stnDrawCurve(ctx, g, prev.kDist, b.e, b.spin === 1 ? pal[1] : pal[0], { lineWidth: 1.65 });
  }
  const ba = activeCase.bandAnalysis;
  _stnDrawLegend(ctx, g, [
    { color: pal[0], label: `${ba.gapType} E_{g} = ${_stnFmt(ba.indirectGap, 3)} eV` }
  ], "tr");
  return g;
}

function _stnPanelPoissonLattice(ctx, box, cases, sum, st, panelTag) {
  const [xLo, xHi] = _stnPadRange(cases.map(c => c.strainPct), 2, 0.08);
  const pal = typeof getPostDataColorPalette === "function" ? getPostDataColorPalette() : ["#1d4ed8", "#dc2626", "#059669", "#d97706"];

  // Plot transverse strain (for Poisson fit) or lattice a, b
  const getPerp = (c) => sum.mode === "uniaxial_x" ? c.derived.epsY_pct
    : (sum.mode === "uniaxial_y" ? c.derived.epsX_pct
      : (sum.mode === "biaxial" ? c.derived.epsZ_pct
        : (sum.mode === "vertical_z" ? c.derived.epsX_pct : null)));
  const pPts = cases.filter(c => Number.isFinite(getPerp(c)));
  if (pPts.length >= 2) {
    const ys = pPts.map(getPerp);
    const [yLo, yHi] = _stnPadRange(ys, 0.5, 0.16);
    const yLbl = sum.mode === "biaxial" ? "Thickness Strain Δh/h_{0} (%)" : "Transverse Strain ε_{⊥} (%)";
    const g = { ...box, xLo, xHi, yLo, yHi, key: "poisson", label: "Poisson Response" };
    _stnDrawPanelBox(ctx, g, sum.modeMeta.axisLabel, yLbl, `${panelTag} Poisson Transverse Response`, st, { zeroX: true, zeroY: true });
    _stnDrawCurve(ctx, g, pPts.map(c => c.strainPct), ys, pal[2], { markers: true, shape: "diamond" });
    const leg = [{ color: pal[2], label: Number.isFinite(sum.poissonRatio) ? `ν = ${_stnFmt(sum.poissonRatio, 3)}` : "Transverse Strain" }];
    _stnDrawLegend(ctx, g, leg, "tr");
    return g;
  }

  const aPts = cases.filter(c => Number.isFinite(c.crys?.a));
  const vals = [...aPts.map(c => c.crys.a), ...aPts.map(c => c.crys.b)].filter(Number.isFinite);
  const [yLo, yHi] = vals.length ? _stnPadRange(vals, 0.1, 0.14) : [2, 5];
  const g = { ...box, xLo, xHi, yLo, yHi, key: "lattice", label: "Lattice a, b (Å)" };
  _stnDrawPanelBox(ctx, g, sum.modeMeta.axisLabel, "Lattice Constant (Å)", `${panelTag} Relaxed Lattice Parameters (a, b)`, st, { zeroX: true });
  if (!aPts.length) { _stnDrawNoData(ctx, g, "Requires *.castep or *.cell lattice"); return g; }
  _stnDrawCurve(ctx, g, aPts.map(c => c.strainPct), aPts.map(c => c.crys.a), pal[0], { markers: true, shape: "circle" });
  _stnDrawCurve(ctx, g, aPts.map(c => c.strainPct), aPts.map(c => c.crys.b), pal[1], { dash: [5, 3], markers: true, shape: "square" });
  _stnDrawLegend(ctx, g, [{ color: pal[0], label: "a (Å)" }, { color: pal[1], dash: [5, 3], label: "b (Å)" }], "tl");
  return g;
}

function _stnPanelThicknessBonds(ctx, box, cases, sum, st, panelTag) {
  const pts = cases.filter(c => Number.isFinite(c.crys?.thicknessA) || Number.isFinite(c.crys?.meanBondA));
  const [xLo, xHi] = _stnPadRange(cases.map(c => c.strainPct), 2, 0.08);
  const vals = [...pts.map(c => c.crys.thicknessA), ...pts.map(c => c.crys.meanBondA)].filter(Number.isFinite);
  const [yLo, yHi] = vals.length ? _stnPadRange(vals, 0.2, 0.16) : [2, 4];
  const g = { ...box, xLo, xHi, yLo, yHi, key: "bonds", label: "Thickness & Bond (Å)" };
  _stnDrawPanelBox(ctx, g, sum.modeMeta.axisLabel, "Distance (Å)", `${panelTag} Layer Thickness h & Mean Bond Length`, st, { zeroX: true });
  if (!pts.length) { _stnDrawNoData(ctx, g, "Requires atomic coordinates (*.castep/*.cell/*.cif)"); return g; }

  const pal = typeof getPostDataColorPalette === "function" ? getPostDataColorPalette() : ["#1d4ed8", "#dc2626", "#059669", "#d97706"];
  const hPts = pts.filter(c => Number.isFinite(c.crys.thicknessA));
  const bPts = pts.filter(c => Number.isFinite(c.crys.meanBondA));
  const leg = [];
  if (hPts.length) { _stnDrawCurve(ctx, g, hPts.map(c => c.strainPct), hPts.map(c => c.crys.thicknessA), pal[3], { markers: true, shape: "circle" }); leg.push({ color: pal[3], label: "Thickness h (Å)" }); }
  if (bPts.length) { _stnDrawCurve(ctx, g, bPts.map(c => c.strainPct), bPts.map(c => c.crys.meanBondA), pal[4] || pal[2], { markers: true, shape: "square" }); leg.push({ color: pal[4] || pal[2], label: "Mean Bond d (Å)" }); }
  _stnDrawLegend(ctx, g, leg, "tr");
  return g;
}

function _stnPanelSplitting(ctx, box, cases, sum, st, panelTag) {
  const bPts = cases.filter(c => c.bandAnalysis && (Number.isFinite(c.bandAnalysis.splitVbmMev) || Number.isFinite(c.bandAnalysis.splitCbmMev)));
  const [xLo, xHi] = _stnPadRange(cases.map(c => c.strainPct), 2, 0.08);
  const vals = [...bPts.map(c => c.bandAnalysis.splitVbmMev), ...bPts.map(c => c.bandAnalysis.splitCbmMev)].filter(Number.isFinite);
  const [yLo, yHi] = vals.length ? _stnPadRange([0, ...vals], 15, 0.15) : [0, 200];
  const g = { ...box, xLo, xHi, yLo: Math.max(0, yLo), yHi, key: "splitting", label: "Splitting (meV)" };
  _stnDrawPanelBox(ctx, g, sum.modeMeta.axisLabel, "Band Splitting ΔE (meV)", `${panelTag} Spin / SOC Splitting (VBM & CBM)`, st, { zeroX: true });
  if (!bPts.length) { _stnDrawNoData(ctx, g, "Requires Spin-Polarized (ns=2) or SOC *.bands"); return g; }

  const pal = typeof getPostDataColorPalette === "function" ? getPostDataColorPalette() : ["#1d4ed8", "#dc2626", "#059669", "#d97706"];
  _stnDrawCurve(ctx, g, bPts.map(c => c.strainPct), bPts.map(c => c.bandAnalysis.splitVbmMev), pal[1], { markers: true, shape: "circle" });
  _stnDrawCurve(ctx, g, bPts.map(c => c.strainPct), bPts.map(c => c.bandAnalysis.splitCbmMev), pal[0], { dash: [5, 3], markers: true, shape: "square" });
  const kind = bPts[0]?.bandAnalysis?.splitKind || "SOC/Spin";
  _stnDrawLegend(ctx, g, [
    { color: pal[1], label: `Δ_{VBM} (${kind})` },
    { color: pal[0], dash: [5, 3], label: `Δ_{CBM} (${kind})` }
  ], "tl");
  return g;
}

function _stnPanelValleyRashba(ctx, box, cases, sum, st, panelTag) {
  const vPts = cases.filter(c => Number.isFinite(c.bandAnalysis?.valleyVbmMev) || Number.isFinite(c.bandAnalysis?.rashbaAlphaEvA));
  const [xLo, xHi] = _stnPadRange(cases.map(c => c.strainPct), 2, 0.08);
  const pal = typeof getPostDataColorPalette === "function" ? getPostDataColorPalette() : ["#1d4ed8", "#dc2626", "#059669", "#d97706"];

  const hasVal = vPts.some(c => Number.isFinite(c.bandAnalysis?.valleyVbmMev));
  if (hasVal) {
    const ys = [...vPts.map(c => c.bandAnalysis.valleyVbmMev), ...vPts.map(c => c.bandAnalysis.valleyCbmMev)].filter(Number.isFinite);
    const [yLo, yHi] = _stnPadRange(ys, 10, 0.16);
    const g = { ...box, xLo, xHi, yLo, yHi, key: "valley", label: "Valley Splitting (meV)" };
    _stnDrawPanelBox(ctx, g, sum.modeMeta.axisLabel, "Valley Splitting ΔE_{KK′} (meV)", `${panelTag} Valley Polarization ΔE_{KK′}(ε)`, st, { zeroX: true, zeroY: true });
    _stnDrawCurve(ctx, g, vPts.map(c => c.strainPct), vPts.map(c => c.bandAnalysis.valleyVbmMev), pal[4] || pal[2], { markers: true, shape: "diamond" });
    _stnDrawCurve(ctx, g, vPts.map(c => c.strainPct), vPts.map(c => c.bandAnalysis.valleyCbmMev), pal[0], { dash: [5, 3], markers: true, shape: "triangle" });
    _stnDrawLegend(ctx, g, [{ color: pal[4] || pal[2], label: "ΔE_{KK′}^{VBM}" }, { color: pal[0], dash: [5, 3], label: "ΔE_{KK′}^{CBM}" }], "tl");
    return g;
  }

  const rPts = vPts.filter(c => Number.isFinite(c.bandAnalysis?.rashbaAlphaEvA));
  const [yLo, yHi] = rPts.length ? _stnPadRange([0, ...rPts.map(c => c.bandAnalysis.rashbaAlphaEvA)], 0.1, 0.15) : [0, 1];
  const g = { ...box, xLo, xHi, yLo: Math.max(0, yLo), yHi, key: "rashba", label: "Rashba α_R (eV·Å)" };
  _stnDrawPanelBox(ctx, g, sum.modeMeta.axisLabel, "Rashba α_{R} (eV·Å)", `${panelTag} Rashba Coupling α_{R}(ε)`, st, { zeroX: true });
  if (!rPts.length) { _stnDrawNoData(ctx, g, "Requires K/K′ valley path or SOC Rashba bands"); return g; }
  _stnDrawCurve(ctx, g, rPts.map(c => c.strainPct), rPts.map(c => c.bandAnalysis.rashbaAlphaEvA), pal[2], { markers: true });
  return g;
}

function _stnPanelMagnetism(ctx, box, cases, sum, st, panelTag) {
  const mPts = cases.filter(c => Number.isFinite(c.thermo?.netSpinMag));
  const [xLo, xHi] = _stnPadRange(cases.map(c => c.strainPct), 2, 0.08);
  const vals = [...mPts.map(c => Math.abs(c.thermo.netSpinMag)), ...mPts.map(c => c.thermo.maxAtomSpin)].filter(Number.isFinite);
  const [yLo, yHi] = vals.length ? _stnPadRange([0, ...vals], 0.3, 0.16) : [0, 2];
  const g = { ...box, xLo, xHi, yLo: Math.max(0, yLo), yHi, key: "mag", label: "Magnetic Moment (μB)" };
  _stnDrawPanelBox(ctx, g, sum.modeMeta.axisLabel, "Magnetic Moment M (μ_{B})", `${panelTag} Strain-Tuned Magnetism M(ε)`, st, { zeroX: true });
  if (!mPts.length) { _stnDrawNoData(ctx, g, "Requires Spin-Polarized *.castep output"); return g; }
  const pal = typeof getPostDataColorPalette === "function" ? getPostDataColorPalette() : ["#1d4ed8", "#dc2626", "#059669", "#d97706"];
  _stnDrawCurve(ctx, g, mPts.map(c => c.strainPct), mPts.map(c => Math.abs(c.thermo.netSpinMag)), pal[1], { markers: true, shape: "circle" });
  const aPts = mPts.filter(c => Number.isFinite(c.thermo.maxAtomSpin));
  const leg = [{ color: pal[1], label: "|M_{tot}| (μ_{B}/cell)" }];
  if (aPts.length) {
    _stnDrawCurve(ctx, g, aPts.map(c => c.strainPct), aPts.map(c => c.thermo.maxAtomSpin), pal[0], { dash: [5, 3], markers: true, shape: "square" });
    leg.push({ color: pal[0], dash: [5, 3], label: "Max Atomic |m_{i}|" });
  }
  _stnDrawLegend(ctx, g, leg, "tl");
  return g;
}

function _stnPanelHighSymK(ctx, box, cases, sum, st, panelTag) {
  const bPts = cases.filter(c => c.bandAnalysis?.hsMap && Object.keys(c.bandAnalysis.hsMap).length);
  const [xLo, xHi] = _stnPadRange(cases.map(c => c.strainPct), 2, 0.08);
  const keys = ["Γ", "K", "M", "K′"].filter(k => bPts.some(c => c.bandAnalysis.hsMap[k]));
  const vals = [];
  keys.forEach(k => bPts.forEach(c => {
    const h = c.bandAnalysis.hsMap[k];
    if (h) { vals.push(h.vbmRel); vals.push(h.cbmRel); }
  }));
  const [yLo, yHi] = vals.length ? _stnPadRange(vals, 0.6, 0.14) : [-2, 2];
  const g = { ...box, xLo, xHi, yLo, yHi, key: "highsym", label: "High-Symmetry Band Edges" };
  _stnDrawPanelBox(ctx, g, sum.modeMeta.axisLabel, "E(k) - E_{F} (eV)", `${panelTag} High-Symmetry Valley Crossover (Γ, K, M)`, st, { zeroX: true, zeroY: true });
  if (!keys.length) { _stnDrawNoData(ctx, g, "Requires high-symmetry k-points (Γ, K, M) in *.bands"); return g; }

  const pal = typeof getPostDataColorPalette === "function" ? getPostDataColorPalette() : ["#1d4ed8", "#dc2626", "#059669", "#d97706"];
  const leg = [];
  keys.slice(0, 3).forEach((kLbl, idx) => {
    const pts = bPts.filter(c => c.bandAnalysis.hsMap[kLbl]);
    const col = pal[idx % pal.length];
    _stnDrawCurve(ctx, g, pts.map(c => c.strainPct), pts.map(c => c.bandAnalysis.hsMap[kLbl].vbmRel), col, { markers: true, shape: "circle", radius: 3.6 });
    _stnDrawCurve(ctx, g, pts.map(c => c.strainPct), pts.map(c => c.bandAnalysis.hsMap[kLbl].cbmRel), col, { dash: [4, 3], markers: true, shape: "square", hollow: true, radius: 3.6 });
    leg.push({ color: col, label: `${kLbl} (solid=VBM, dash=CBM)` });
  });
  _stnDrawLegend(ctx, g, leg, "bl");
  return g;
}

function _stnPanelOpticsOverlay(ctx, box, cases, qty, sum, st, panelTag) {
  const S = window.STRAIN_ANALYZER_STATE;
  const oPts = cases.filter(c => c.opticsComputed && Array.isArray(c.opticsComputed[qty]));
  const meta = _stnQtyMeta(qty);
  const scale = meta.scale || 1;
  const xLo = 0, xHi = Number(S.emaxEv) || 8.0;
  let yMax = 0, yMin = 0;
  for (const c of oPts) {
    const hw = c.opticsComputed.hw;
    const arr = c.opticsComputed[qty];
    for (let i = 0; i < hw.length; i++) {
      if (hw[i] <= xHi && Number.isFinite(arr[i])) {
        const v = arr[i] * scale;
        if (v > yMax) yMax = v;
        if (v < yMin) yMin = v;
      }
    }
  }
  const yHi = yMax > 0 ? yMax * 1.14 : 10;
  const yLo = yMin < 0 ? yMin * 1.14 : 0;
  const g = { ...box, xLo, xHi, yLo, yHi, key: `opt_${qty}`, label: meta.label };
  _stnDrawPanelBox(ctx, g, "Photon Energy ħω (eV)", meta.yAxis, `${panelTag} ${meta.label} Across Strains`, st, {
    visibleBand: S.showVisibleBand,
    zeroY: yLo < 0
  });
  if (!oPts.length) { _stnDrawNoData(ctx, g, "Upload *.ome_bin + *_Optics.bands or *.xcd optical files"); return g; }

  const leg = [];
  oPts.forEach((c, idx) => {
    const col = _stnRampColor(idx, oPts.length);
    const ys = c.opticsComputed[qty].map(v => Number.isFinite(v) ? v * scale : NaN);
    _stnDrawCurve(ctx, g, c.opticsComputed.hw, ys, col, { lineWidth: st.lineWidth || 1.9 });
    if (oPts.length <= 7 || idx === 0 || idx === oPts.length - 1 || Math.abs(c.strainPct) < 0.05) {
      leg.push({ color: col, label: `${_stnFmtSigned(c.strainPct, 1)}%` });
    }
  });
  _stnDrawLegend(ctx, g, leg, "tr");
  return g;
}

function _stnPanelOpticsShift(ctx, box, cases, sum, st, panelTag) {
  const oPts = cases.filter(c => c.opticsComputed && (Number.isFinite(c.opticsComputed.eOptOnset) || Number.isFinite(c.opticsComputed.ePeakAlpha)));
  const [xLo, xHi] = _stnPadRange(cases.map(c => c.strainPct), 2, 0.08);
  const vals = [...oPts.map(c => c.opticsComputed.eOptOnset), ...oPts.map(c => c.opticsComputed.ePeakEps2)].filter(Number.isFinite);
  const [yLo, yHi] = vals.length ? _stnPadRange(vals, 0.5, 0.16) : [0, 5];
  const g = { ...box, xLo, xHi, yLo: Math.max(0, yLo), yHi, key: "optshift", label: "Optical Edge Shift (eV)" };
  _stnDrawPanelBox(ctx, g, sum.modeMeta.axisLabel, "Photon Energy (eV)", `${panelTag} Absorption Edge Redshift / Blueshift`, st, { zeroX: true });
  if (!oPts.length) { _stnDrawNoData(ctx, g, "Requires optical spectra across ≥2 strains"); return g; }

  const pal = typeof getPostDataColorPalette === "function" ? getPostDataColorPalette() : ["#1d4ed8", "#dc2626", "#059669", "#d97706"];
  const leg = [];
  if (oPts.some(c => Number.isFinite(c.opticsComputed.eOptOnset))) {
    _stnDrawCurve(ctx, g, oPts.map(c => c.strainPct), oPts.map(c => c.opticsComputed.eOptOnset), pal[0], { markers: true, shape: "circle" });
    leg.push({ color: pal[0], label: `E_{opt} Onset${Number.isFinite(sum.dEopt_dEps_meV_pct) ? ` (${_stnFmtSigned(sum.dEopt_dEps_meV_pct, 1)} meV/%)` : ""}` });
  }
  if (oPts.some(c => Number.isFinite(c.opticsComputed.ePeakEps2))) {
    _stnDrawCurve(ctx, g, oPts.map(c => c.strainPct), oPts.map(c => c.opticsComputed.ePeakEps2), pal[1], { dash: [5, 3], markers: true, shape: "triangle" });
    leg.push({ color: pal[1], dash: [5, 3], label: "Peak E(ε_{2,max})" });
  }
  _stnDrawLegend(ctx, g, leg, "tr");
  return g;
}

function _stnPanelStaticOptics(ctx, box, cases, sum, st, panelTag) {
  const oPts = cases.filter(c => c.opticsComputed && (Number.isFinite(c.opticsComputed.eps1Zero) || Number.isFinite(c.opticsComputed.nZero)));
  const [xLo, xHi] = _stnPadRange(cases.map(c => c.strainPct), 2, 0.08);
  const vals = [...oPts.map(c => c.opticsComputed.eps1Zero), ...oPts.map(c => c.opticsComputed.nZero)].filter(Number.isFinite);
  const [yLo, yHi] = vals.length ? _stnPadRange([0, ...vals], 1, 0.16) : [0, 12];
  const g = { ...box, xLo, xHi, yLo: Math.max(0, yLo), yHi, key: "staticopt", label: "ε1(0) & n(0)" };
  _stnDrawPanelBox(ctx, g, sum.modeMeta.axisLabel, "Static ε_{1}(0) & n(0)", `${panelTag} Static Dielectric ε_{1}(0) & Refractive Index`, st, { zeroX: true });
  if (!oPts.length) { _stnDrawNoData(ctx, g, "Requires optical dielectric spectra"); return g; }

  const pal = typeof getPostDataColorPalette === "function" ? getPostDataColorPalette() : ["#1d4ed8", "#dc2626", "#059669", "#d97706"];
  _stnDrawCurve(ctx, g, oPts.map(c => c.strainPct), oPts.map(c => c.opticsComputed.eps1Zero), pal[0], { markers: true, shape: "circle" });
  _stnDrawCurve(ctx, g, oPts.map(c => c.strainPct), oPts.map(c => c.opticsComputed.nZero), pal[2], { dash: [5, 3], markers: true, shape: "diamond" });
  _stnDrawLegend(ctx, g, [{ color: pal[0], label: "Static ε_{1}(0)" }, { color: pal[2], dash: [5, 3], label: "Static n(0)" }], "tl");
  return g;
}

function _stnPanelActiveOpticsPair(ctx, box, activeCase, qtyA, qtyB, title, yLabel, st) {
  const S = window.STRAIN_ANALYZER_STATE;
  const opt = activeCase?.opticsComputed;
  const xLo = 0, xHi = Number(S.emaxEv) || 8.0;
  const mA = _stnQtyMeta(qtyA), mB = qtyB ? _stnQtyMeta(qtyB) : null;
  const sA = mA.scale || 1, sB = mB?.scale || 1;
  let yMin = 0, yMax = 1;
  if (opt && opt.hw) {
    const vals = [];
    for (let i = 0; i < opt.hw.length; i++) {
      if (opt.hw[i] > xHi) break;
      if (opt[qtyA] && Number.isFinite(opt[qtyA][i])) vals.push(opt[qtyA][i] * sA);
      if (qtyB && opt[qtyB] && Number.isFinite(opt[qtyB][i])) vals.push(opt[qtyB][i] * sB);
    }
    if (vals.length) {
      yMax = Math.max(...vals) * 1.14;
      yMin = Math.min(0, Math.min(...vals) * 1.14);
    }
  }
  const g = { ...box, xLo, xHi, yLo: yMin, yHi: yMax || 5, key: `act_${qtyA}`, label: title };
  _stnDrawPanelBox(ctx, g, "Photon Energy ħω (eV)", yLabel, title, st, { visibleBand: S.showVisibleBand, zeroY: yMin < 0 });
  if (!opt || !opt.hw) { _stnDrawNoData(ctx, g, "Select a strain case with optical spectra"); return g; }

  const pal = typeof getPostDataColorPalette === "function" ? getPostDataColorPalette() : ["#1d4ed8", "#dc2626", "#059669", "#d97706"];
  const leg = [];
  if (opt[qtyA]) {
    _stnDrawCurve(ctx, g, opt.hw, opt[qtyA].map(v => v * sA), pal[0], { lineWidth: st.lineWidth || 2.0 });
    leg.push({ color: pal[0], label: mA.sci });
  }
  if (qtyB && opt[qtyB]) {
    _stnDrawCurve(ctx, g, opt.hw, opt[qtyB].map(v => v * sB), pal[1], { lineWidth: st.lineWidth || 2.0, dash: [5, 3] });
    leg.push({ color: pal[1], dash: [5, 3], label: mB.sci });
  }
  _stnDrawLegend(ctx, g, leg, "tr");
  return g;
}

// ---------------- Master Canvas Renderer ----------------

function renderStrainCanvas(targetCanvas = null, scaleOverride = null) {
  const S = window.STRAIN_ANALYZER_STATE;
  const canvas = targetCanvas || document.getElementById("stn-main-canvas");
  if (!canvas) return;
  const st = _stnGetPlotStyle();
  const dpr = scaleOverride || Math.min(2.5, window.devicePixelRatio || 1.5);
  const W = 1040, H = 740;
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  if (!targetCanvas) {
    canvas.style.width = `${W}px`;
    canvas.style.height = `${H}px`;
  }
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, W, H);

  const cases = S.cases.filter(c => c.enabled);
  const sum = S.summary || { mode: S.strainMode, modeMeta: STN_MODE_META[S.strainMode], transitions: [] };
  const activeCase = S.cases[S.activeCaseIdx] || cases[0] || null;

  if (!cases.length) {
    ctx.fillStyle = "#475569";
    ctx.font = "700 15px 'Inter', sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("📏 CASTEP Strain Engineering Studio — Upload strain folders or click '🧪 Load Demo'", W / 2, H / 2 - 14);
    ctx.font = "500 12.5px 'Inter', sans-serif";
    ctx.fillStyle = "#64748b";
    ctx.fillText("Supports Biaxial, Uniaxial-X/Y, Shear, Vertical & Hydrostatic Strain (*.castep, *.bands, *.ome_bin, *.cell, *.xcd)", W / 2, H / 2 + 14);
    S.panelGeoms = [];
    return;
  }

  // Crisp 2x2 publication grid geometry
  const padL = 72, padR = 24, padT = 36, padB = 56, gapX = 76, gapY = 74;
  const pw = Math.floor((W - padL - padR - gapX) / 2);
  const ph = Math.floor((H - padT - padB - gapY) / 2);
  const bA = { x: padL,            y: padT,            w: pw, h: ph };
  const bB = { x: padL + pw + gapX, y: padT,            w: pw, h: ph };
  const bC = { x: padL,            y: padT + ph + gapY, w: pw, h: ph };
  const bD = { x: padL + pw + gapX, y: padT + ph + gapY, w: pw, h: ph };

  const geoms = [];
  const v = S.activeView || "summary_4panel";
  if (v === "summary_4panel") {
    geoms.push(_stnPanelEnergy(ctx, bA, cases, sum, st, "(a)"));
    geoms.push(_stnPanelBandGap(ctx, bB, cases, sum, st, "(b)"));
    geoms.push(_stnPanelSplitting(ctx, bC, cases, sum, st, "(c)"));
    geoms.push(_stnPanelOpticsOverlay(ctx, bD, cases, S.spectrumQty || "alpha", sum, st, "(d)"));
  } else if (v === "gap_edges") {
    geoms.push(_stnPanelBandGap(ctx, bA, cases, sum, st, "(a)"));
    geoms.push(_stnPanelBandEdges(ctx, bB, cases, sum, st, "(b)"));
    geoms.push(_stnPanelEffMassOrSpinGap(ctx, bC, cases, sum, st, "(c)"));
    geoms.push(_stnPanelActiveBandStructure(ctx, bD, activeCase, st, "(d)"));
  } else if (v === "energy_mech") {
    geoms.push(_stnPanelEnergy(ctx, bA, cases, sum, st, "(a)"));
    geoms.push(_stnPanelStress(ctx, bB, cases, sum, st, "(b)"));
    geoms.push(_stnPanelPoissonLattice(ctx, bC, cases, sum, st, "(c)"));
    geoms.push(_stnPanelThicknessBonds(ctx, bD, cases, sum, st, "(d)"));
  } else if (v === "splitting_mag") {
    geoms.push(_stnPanelSplitting(ctx, bA, cases, sum, st, "(a)"));
    geoms.push(_stnPanelValleyRashba(ctx, bB, cases, sum, st, "(b)"));
    geoms.push(_stnPanelMagnetism(ctx, bC, cases, sum, st, "(c)"));
    geoms.push(_stnPanelHighSymK(ctx, bD, cases, sum, st, "(d)"));
  } else if (v === "optics_overlay") {
    const secondQty = S.spectrumQty === "eps2" ? "eps1" : "eps2";
    geoms.push(_stnPanelOpticsOverlay(ctx, bA, cases, S.spectrumQty || "alpha", sum, st, "(a)"));
    geoms.push(_stnPanelOpticsOverlay(ctx, bB, cases, secondQty, sum, st, "(b)"));
    geoms.push(_stnPanelOpticsShift(ctx, bC, cases, sum, st, "(c)"));
    geoms.push(_stnPanelStaticOptics(ctx, bD, cases, sum, st, "(d)"));
  } else if (v === "optics_active") {
    const tag = activeCase ? `(${_stnFmtSigned(activeCase.strainPct, 1)}%)` : "";
    geoms.push(_stnPanelActiveOpticsPair(ctx, bA, activeCase, "eps1", "eps2", `(a) Dielectric ε_{1}, ε_{2} ${tag}`, "Dielectric Function ε(ω)", st));
    geoms.push(_stnPanelActiveOpticsPair(ctx, bB, activeCase, "alpha", null, `(b) Absorption α(ω) ${tag}`, "Absorption α (10^{4} cm^{-1})", st));
    geoms.push(_stnPanelActiveOpticsPair(ctx, bC, activeCase, "n", "k", `(c) Optical Constants n, k ${tag}`, "n(ω), k(ω)", st));
    geoms.push(_stnPanelActiveOpticsPair(ctx, bD, activeCase, "reflectivity", "loss", `(d) Reflectivity R & Loss L ${tag}`, "R (%) / L(ω)", st));
  }
  if (!targetCanvas) S.panelGeoms = geoms;
}

// ---------------- KPI Grid, Summary Strip, Scrubber & Tables ----------------

function _stnSyncScrubBar() {
  const S = window.STRAIN_ANALYZER_STATE;
  const bar = document.getElementById("stn-case-scrub-bar");
  const sel = document.getElementById("stn-case-select");
  const rng = document.getElementById("stn-case-slider");
  const badge = document.getElementById("stn-active-metric-badge");
  if (!bar) return;
  if (!S.cases.length) { bar.style.display = "none"; return; }
  bar.style.display = "flex";
  if (sel) {
    sel.innerHTML = S.cases.map((c, i) =>
      `<option value="${i}" ${i === S.activeCaseIdx ? "selected" : ""}>[${_stnFmtSigned(c.strainPct, 2)}%] ${_stnEsc(c.name)}</option>`
    ).join("");
  }
  if (rng) {
    rng.max = String(Math.max(0, S.cases.length - 1));
    rng.value = String(S.activeCaseIdx);
  }
  const cur = S.cases[S.activeCaseIdx];
  if (badge && cur) {
    const eg = cur.bandAnalysis ? `${cur.bandAnalysis.gapType} ${_stnFmt(cur.bandAnalysis.indirectGap, 3)} eV` : "No bands";
    const sp = cur.bandAnalysis?.splitVbmMev ? ` · Δ=${_stnFmt(cur.bandAnalysis.splitVbmMev, 1)} meV` : "";
    badge.innerHTML = `ε = ${_stnFmtSigned(cur.strainPct, 2)}% · ${eg}${sp}`;
  }
}

function renderStrainAnalyzerAll() {
  const S = window.STRAIN_ANALYZER_STATE;
  const sum = S.summary;
  const strip = document.getElementById("stn-summary-strip");
  const kpiGrid = document.getElementById("stn-kpi-grid");
  const tbody = document.getElementById("stn-cases-tbody");
  const constBody = document.getElementById("stn-constants-tbody");

  const modeSel = document.getElementById("stn-mode-select");
  if (modeSel && modeSel.value !== S.strainMode) modeSel.value = S.strainMode;

  if (!S.cases.length || !sum) {
    if (strip) strip.innerHTML = `<span>Upload CASTEP strain folders (<code>*.castep</code>, <code>*_BandStr.bands</code>, <code>*.ome_bin</code>, <code>*.cell</code>, <code>*.xcd</code>) or load the realistic Janus MoSSe demo to analyze all mechanical, electronic, splitting &amp; optical properties.</span>`;
    if (kpiGrid) kpiGrid.style.display = "none";
    if (tbody) tbody.innerHTML = `<tr><td colspan="14" style="text-align:center; padding:18px; color:#64748b;">No CASTEP strain folders loaded yet. Click <strong>📁 + Add Strain Folder</strong> or <strong>🧪 Load Demo</strong>.</td></tr>`;
    if (constBody) constBody.innerHTML = `<tr><td colspan="4" style="text-align:center; padding:14px; color:#64748b;">Derived elastic moduli, deformation potentials, phase transitions &amp; optical shifts will appear here.</td></tr>`;
    _stnSyncScrubBar();
    renderStrainCanvas();
    return;
  }

  // Summary strip
  const transTxt = sum.transitions.length
    ? ` · <strong>Transitions:</strong> ${sum.transitions.map(t => _stnEsc(t.label)).join("; ")}`
    : "";
  if (strip) {
    strip.innerHTML = `
      <span>
        <strong>${_stnFmtFormulaHtml(sum.formula)}</strong> ·
        <strong>${_stnEsc(sum.modeMeta.label)}</strong> ·
        Range: <strong>${_stnFmtSigned(sum.strainMin, 1)}% → ${_stnFmtSigned(sum.strainMax, 1)}%</strong> (${sum.nCases} cases, 0% Ref: <code>${_stnEsc(sum.refName)}</code>)${transTxt}
      </span>
    `;
  }

  // 4-Card KPI Grid (Unified 4-column Publication Metric Strip)
  if (kpiGrid) {
    kpiGrid.style.display = "grid";
    const modVal = Number.isFinite(sum.modulus2D_Nm)
      ? `${_stnFmt(sum.modulus2D_Nm, 1)} <span class="tr-unit">N/m</span>`
      : (Number.isFinite(sum.modulus3D_Gpa) ? `${_stnFmt(sum.modulus3D_Gpa, 1)} <span class="tr-unit">GPa</span>` : "—");
    const modSub = Number.isFinite(sum.modulus2D_Nm)
      ? `${_stnFmt(sum.modulus3D_Gpa, 1)} GPa (d=${_stnFmt(S.dEffA, 1)} Å)${Number.isFinite(sum.poissonRatio) ? ` · ν = ${_stnFmt(sum.poissonRatio, 3)}` : ""}`
      : (Number.isFinite(sum.energyFitR2) ? `Quadratic fit R² = ${_stnFmt(sum.energyFitR2, 4)}` : "Load ≥3 strain energies");

    const egVal = Number.isFinite(sum.gapAtZeroEv) ? `${_stnFmt(sum.gapAtZeroEv, 3)} <span class="tr-unit">eV</span>` : "—";
    const egSub = Number.isFinite(sum.dEg_dEps_meV_pct)
      ? `${sum.gapTypeAtZero} · dE<sub>g</sub>/dε = ${_stnFmtSigned(sum.dEg_dEps_meV_pct, 1)} meV/%`
      : `${sum.gapTypeAtZero} (at 0% Ref)`;

    const spVal = Number.isFinite(sum.maxSplitMev) ? `${_stnFmt(sum.maxSplitMev, 1)} <span class="tr-unit">meV</span>` : "—";
    const spSub = Number.isFinite(sum.maxMagMuB)
      ? `Max |M<sub>tot</sub>| = ${_stnFmt(sum.maxMagMuB, 2)} μ<sub>B</sub>`
      : "Peak SOC / Spin splitting";

    const optVal = Number.isFinite(sum.dEopt_dEps_meV_pct)
      ? `${_stnFmtSigned(sum.dEopt_dEps_meV_pct, 1)} <span class="tr-unit">meV/%</span>`
      : (S.cases.some(c => c.opticsComputed) ? "Loaded" : "—");
    const optSub = Number.isFinite(sum.dEopt_dEps_meV_pct)
      ? (sum.dEopt_dEps_meV_pct < 0 ? "Redshift (tension) · Blueshift (comp.)" : "Blueshift under tension")
      : "Add *.ome_bin + *_Optics.bands";

    const modTitleHtml = _stnEsc(sum.modeMeta.modulusName).replace(/_([A-Za-z0-9]+)/g, "<sub>$1</sub>");
    kpiGrid.innerHTML = `
      <div class="tr-kpi-card">
        <div class="tr-kpi-hd">⚖️ ${modTitleHtml}</div>
        <div class="tr-kpi-main" style="color:#1d4ed8;">${modVal}</div>
        <div class="tr-kpi-note">${modSub}</div>
      </div>
      <div class="tr-kpi-card">
        <div class="tr-kpi-hd">⚡ Band Gap E<sub>g</sub>(0%) &amp; Slope</div>
        <div class="tr-kpi-main" style="color:#b45309;">${egVal}</div>
        <div class="tr-kpi-note">${egSub}</div>
      </div>
      <div class="tr-kpi-card">
        <div class="tr-kpi-hd">🌀 Peak Splitting &amp; Magnetism</div>
        <div class="tr-kpi-main" style="color:#7c3aed;">${spVal}</div>
        <div class="tr-kpi-note">${spSub}</div>
      </div>
      <div class="tr-kpi-card">
        <div class="tr-kpi-hd">🌈 Optical Edge Shift dE<sub>opt</sub>/dε</div>
        <div class="tr-kpi-main" style="color:#059669;">${optVal}</div>
        <div class="tr-kpi-note">${optSub}</div>
      </div>
    `;
  }

  // Table 1: Master Strain Cases Table
  if (tbody) {
    tbody.innerHTML = S.cases.map((c, idx) => {
      const isRef = c.id === S.refCaseId;
      const ba = c.bandAnalysis;
      const opt = c.opticsComputed;
      const sig2d = Number.isFinite(c.derived?.stress2D_Nm) ? c.derived.stress2D_Nm : c.derived?.stressNum2D_Nm;
      const gapBadgeCls = !ba ? "" : (ba.isMetal ? "stn-pill-metal" : (ba.isDirect ? "stn-pill-dir" : "stn-pill-ind"));
      const spTxt = ba && Number.isFinite(ba.splitVbmMev)
        ? `${_stnFmt(ba.splitVbmMev, 1)} / ${_stnFmt(ba.splitCbmMev, 1)}`
        : "—";
      const optTxt = opt
        ? `${_stnFmt(opt.eOptOnset, 2)} eV · ε₁=${_stnFmt(opt.eps1Zero, 2)}`
        : "—";
      return `
        <tr class="${isRef ? "stn-row-ref" : ""}" onclick="selectStrainCaseIdx(${idx})" style="cursor:pointer;">
          <td style="text-align:center;" onclick="event.stopPropagation()">
            <input type="checkbox" ${c.enabled ? "checked" : ""} onchange="toggleStrainCaseEnabled('${c.id}', this.checked)" />
          </td>
          <td onclick="event.stopPropagation()">
            <div style="display:flex; align-items:center; gap:4px;">
              <input type="number" step="0.5" class="castep-input-sm" style="width:66px; font-weight:700; text-align:right;"
                value="${Number(c.strainPct).toFixed(2)}" onchange="updateStrainCaseValue('${c.id}', this.value)" />
              <button type="button" class="pd-sort-btn ${isRef ? "active" : ""}" style="padding:1px 5px; font-size:10px;"
                onclick="setStrainRefCase('${c.id}')" title="Set as 0% unstrained reference">${isRef ? "🎯 Ref" : "0%"}</button>
            </div>
          </td>
          <td onclick="event.stopPropagation()">
            <input type="text" class="castep-input-sm" style="width:145px; font-weight:700;"
              value="${_stnEsc(c.name)}" onchange="updateStrainCaseName('${c.id}', this.value)" />
          </td>
          <td style="white-space:nowrap;">${_stnFmt(c.crys?.a, 3)} / ${_stnFmt(c.crys?.b, 3)}</td>
          <td>${_stnFmt(c.crys?.gamma, 2)}°</td>
          <td>${_stnFmt(c.crys?.thicknessA, 3)}</td>
          <td>${_stnFmt(c.thermo?.totalEnergyEv, 3)}</td>
          <td style="font-weight:700; color:#1d4ed8;">${_stnFmtSigned(c.derived?.dE_meV_atom, 2)}</td>
          <td>${_stnFmtSigned(sig2d, 2)}</td>
          <td style="font-weight:700;">${ba ? `${_stnFmt(ba.indirectGap, 3)} / ${_stnFmt(ba.directGap, 3)}` : "—"}</td>
          <td>${ba ? `<span class="stn-gap-pill ${gapBadgeCls}">${ba.gapType}</span>` : "—"}</td>
          <td>${spTxt}</td>
          <td>${Number.isFinite(c.thermo?.netSpinMag) ? _stnFmt(c.thermo.netSpinMag, 3) : "—"}</td>
          <td style="white-space:nowrap;">${optTxt}</td>
          <td style="text-align:center;" onclick="event.stopPropagation()">
            <button type="button" class="pd-side-mini-btn pd-side-mini-danger" style="padding:2px 6px;" onclick="deleteStrainCase('${c.id}')" title="Remove case">✕</button>
          </td>
        </tr>
      `;
    }).join("");
  }

  // Table 2: Derived Physical & Engineering Constants
  if (constBody) {
    const rows = [
      [sum.modeMeta.modulusName, Number.isFinite(sum.modulus2D_Nm) ? `${_stnFmt(sum.modulus2D_Nm, 2)} N/m (${_stnFmt(sum.modulus3D_Gpa, 2)} GPa)` : `${_stnFmt(sum.modulus3D_Gpa, 2)} GPa`, Number.isFinite(sum.energyFitR2) ? `R² = ${_stnFmt(sum.energyFitR2, 5)}` : "—", "Harmonic quadratic elastic fit on ΔE(ε)"],
      [sum.modeMeta.poissonName, Number.isFinite(sum.poissonRatio) ? _stnFmt(sum.poissonRatio, 4) : "—", Number.isFinite(sum.poissonR2) ? `R² = ${_stnFmt(sum.poissonR2, 4)}` : "—", Number.isFinite(sum.poissonRatio) && sum.poissonRatio < 0 ? "Auxetic (Negative Poisson's Ratio!)" : "Linear transverse strain coupling"],
      ["Ideal Tensile Strength σ_max & ε_c", Number.isFinite(sum.idealStrength2D_Nm) ? `${_stnFmt(sum.idealStrength2D_Nm, 2)} N/m (${_stnFmt(sum.idealStrengthGpa, 1)} GPa)` : "—", Number.isFinite(sum.criticalStrainPct) ? `ε_c = +${_stnFmt(sum.criticalStrainPct, 1)}%` : "—", "Peak engineering stress across tensile range"],
      ["Band-Gap Sensitivity dE_g / dε", Number.isFinite(sum.dEg_dEps_meV_pct) ? `${_stnFmtSigned(sum.dEg_dEps_meV_pct, 2)} meV/%` : "—", Number.isFinite(sum.defPot_Dg_eV) ? `D_g = ${_stnFmtSigned(sum.defPot_Dg_eV, 2)} eV` : "—", "Linear band-gap tuning rate across semiconducting range"],
      ["Deformation Potentials (D_v, D_c)", (Number.isFinite(sum.defPot_Dv_eV) || Number.isFinite(sum.defPot_Dc_eV)) ? `D_v = ${_stnFmtSigned(sum.defPot_Dv_eV, 2)} eV · D_c = ${_stnFmtSigned(sum.defPot_Dc_eV, 2)} eV` : "—", "Absolute band-edge shifts", "Used for Bardeen–Shockley deformation potential mobility"],
      ["Electronic Phase Transitions", sum.transitions.length ? sum.transitions.map(t => t.label).join(" | ") : "No transition in loaded range", `${sum.nCases} strain points`, "Direct ↔ Indirect or Semiconductor ↔ Metal crossovers"],
      ["Optical Edge Shift dE_opt / dε", Number.isFinite(sum.dEopt_dEps_meV_pct) ? `${_stnFmtSigned(sum.dEopt_dEps_meV_pct, 2)} meV/%` : "—", Number.isFinite(sum.dEopt_dEps_meV_pct) ? (sum.dEopt_dEps_meV_pct < 0 ? "Redshift (tensile)" : "Blueshift (tensile)") : "—", "Absorption onset shift from α(ω) / ε₂(ω)"],
      ["Out-of-Plane Piezoelectric e_31 (if Polar)", Number.isFinite(sum.piezoE31) ? `${_stnFmtSigned(sum.piezoE31, 3)} μC/cm²` : "—", "dP_z / dε", "Requires CASTEP Berry-phase polarization in *.castep"]
    ];
    constBody.innerHTML = rows.map(r => `
      <tr>
        <td style="font-weight:700; color:#0f172a;">${_stnEsc(r[0])}</td>
        <td style="font-weight:800; color:#b45309;">${_stnEsc(r[1])}</td>
        <td style="font-family:var(--font-mono); font-size:11.5px;">${_stnEsc(r[2])}</td>
        <td style="color:#475569;">${_stnEsc(r[3])}</td>
      </tr>
    `).join("");
  }

  _stnSyncScrubBar();
  renderStrainCanvas();
}
window.renderStrainAnalyzerAll = renderStrainAnalyzerAll;

// ---------------- Exports (4× HD PNG, Clipboard HD, Origin TSV, CSV, Multi-Sheet Excel) ----------------

function _stnBuildSummaryRows() {
  const S = window.STRAIN_ANALYZER_STATE;
  const headers = [
    "Strain_pct", "Case_Name", "a_A", "b_A", "c_A", "gamma_deg", "Area_A2", "Thickness_A", "MeanBond_A",
    "TotalEnergy_eV", "dE_eV", "dE_meV_per_atom", "Stress2D_Nm", "StressNum2D_Nm", "StressEff3D_GPa",
    "Eg_ind_eV", "Eg_dir_eV", "GapType", "VBM_relEF_eV", "CBM_relEF_eV", "VBM_k", "CBM_k",
    "Split_VBM_meV", "Split_CBM_meV", "Valley_VBM_meV", "Rashba_eVA", "m_hole_m0", "m_elec_m0",
    "Mag_muB", "E_opt_eV", "eps1_0", "n_0", "Alpha_max_cm-1", "E_peak_eV", "Vis_Abs2D_pct"
  ];
  const rows = S.cases.filter(c => c.enabled).map(c => {
    const ba = c.bandAnalysis || {};
    const opt = c.opticsComputed || {};
    const d = c.derived || {};
    const cr = c.crys || {};
    const th = c.thermo || {};
    const fv = (v, dec = 5) => Number.isFinite(v) ? Number(v.toFixed(dec)) : "";
    return [
      fv(c.strainPct, 3), c.name, fv(cr.a, 4), fv(cr.b, 4), fv(cr.c, 4), fv(cr.gamma, 3),
      fv(cr.areaXY, 4), fv(cr.thicknessA, 4), fv(cr.meanBondA, 4),
      fv(th.totalEnergyEv, 6), fv(d.dE_eV, 6), fv(d.dE_meV_atom, 3),
      fv(d.stress2D_Nm, 3), fv(d.stressNum2D_Nm, 3), fv(d.stressEff3D_Gpa, 3),
      fv(ba.indirectGap, 4), fv(ba.directGap, 4), ba.gapType || "",
      fv(ba.vbmRelEf, 4), fv(ba.cbmRelEf, 4), ba.vbmLabel || "", ba.cbmLabel || "",
      fv(ba.splitVbmMev, 2), fv(ba.splitCbmMev, 2), fv(ba.valleyVbmMev, 2), fv(ba.rashbaAlphaEvA, 4),
      fv(ba.mHole, 3), fv(ba.mElec, 3), fv(th.netSpinMag, 4),
      fv(opt.eOptOnset, 3), fv(opt.eps1Zero, 3), fv(opt.nZero, 3),
      fv(opt.alphaMax, 1), fv(opt.ePeakAlpha, 3), fv(opt.visMeanAbs2d, 2)
    ];
  });
  return { headers, rows };
}

function exportStrainPNG() {
  const S = window.STRAIN_ANALYZER_STATE;
  if (!S.cases.length) return;
  const st = _stnGetPlotStyle();
  const off = document.createElement("canvas");
  renderStrainCanvas(off, Number(st.exportScale) || 4);
  const a = document.createElement("a");
  a.href = off.toDataURL("image/png");
  a.download = `CASTEP_Strain_${S.strainMode}_${S.activeView}.png`;
  a.click();
  if (typeof showToast === "function") showToast(`📷 Exported ${a.download} (${(st.exportScale || 4) * 100} DPI)!`, "success");
}
window.exportStrainPNG = exportStrainPNG;

async function copyStrainImageHD() {
  const S = window.STRAIN_ANALYZER_STATE;
  if (!S.cases.length) return;
  const st = _stnGetPlotStyle();
  const off = document.createElement("canvas");
  renderStrainCanvas(off, Number(st.exportScale) || 4);
  try {
    const blob = await new Promise(res => off.toBlob(res, "image/png"));
    await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
    if (typeof showToast === "function") showToast("📋 Copied High-DPI Strain figure to clipboard!", "success");
  } catch (_) {
    exportStrainPNG();
  }
}
window.copyStrainImageHD = copyStrainImageHD;

async function copyStrainTSV() {
  const { headers, rows } = _stnBuildSummaryRows();
  if (!rows.length) return;
  const tsv = [headers.join("\t"), ...rows.map(r => r.join("\t"))].join("\n");
  try {
    await navigator.clipboard.writeText(tsv);
    if (typeof showToast === "function") showToast("📋 Copied Strain dataset as TSV (ready to paste into OriginPro / Excel)!", "success");
  } catch (_) {}
}
window.copyStrainTSV = copyStrainTSV;

function exportStrainCSV() {
  const S = window.STRAIN_ANALYZER_STATE;
  const { headers, rows } = _stnBuildSummaryRows();
  if (!rows.length) return;
  const escCsv = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const csv = [headers.map(escCsv).join(","), ...rows.map(r => r.map(escCsv).join(","))].join("\n");
  const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `CASTEP_Strain_${S.strainMode}_Summary.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
window.exportStrainCSV = exportStrainCSV;

function exportStrainExcel() {
  const S = window.STRAIN_ANALYZER_STATE;
  const { headers, rows } = _stnBuildSummaryRows();
  if (!rows.length) return;

  // Build clean SpreadsheetML (.xls) multi-sheet workbook (zero external deps, opens cleanly in Excel & Origin!)
  const xmlEsc = (v) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const makeSheet = (name, hdrs, dataRows) => {
    const rowXml = (arr, isHdr = false) =>
      `<Row>${arr.map(v => {
        const isNum = !isHdr && v !== "" && Number.isFinite(Number(v));
        return `<Cell><Data ss:Type="${isNum ? "Number" : "String"}">${xmlEsc(v)}</Data></Cell>`;
      }).join("")}</Row>`;
    return `<Worksheet ss:Name="${xmlEsc(name.slice(0, 31))}"><Table>${rowXml(hdrs, true)}${dataRows.map(r => rowXml(r, false)).join("")}</Table></Worksheet>`;
  };

  const sheets = [makeSheet("Strain_Summary", headers, rows)];

  // Sheet 2: Optical Absorption α(ω) & ε2(ω) spectra across all strains
  const optCases = S.cases.filter(c => c.enabled && c.opticsComputed && c.opticsComputed.hw);
  if (optCases.length) {
    const hw = optCases[0].opticsComputed.hw;
    const oHdrs = ["PhotonEnergy_eV", ...optCases.flatMap(c => [`alpha_${_stnFmtSigned(c.strainPct, 1)}pct`, `eps2_${_stnFmtSigned(c.strainPct, 1)}pct`, `eps1_${_stnFmtSigned(c.strainPct, 1)}pct`])];
    const oRows = hw.map((E, i) => [
      Number(E.toFixed(4)),
      ...optCases.flatMap(c => [
        Number((c.opticsComputed.alpha?.[i] || 0).toFixed(2)),
        Number((c.opticsComputed.eps2?.[i] || 0).toFixed(4)),
        Number((c.opticsComputed.eps1?.[i] || 0).toFixed(4))
      ])
    ]);
    sheets.push(makeSheet("Optical_Spectra", oHdrs, oRows));
  }

  const wb = `<?xml version="1.0" encoding="UTF-8"?>` +
    `<?mso-application progid="Excel.Sheet"?>` +
    `<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">` +
    sheets.join("") + `</Workbook>`;
  const blob = new Blob([wb], { type: "application/vnd.ms-excel;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `CASTEP_Strain_${S.strainMode}_FullReport.xls`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  if (typeof showToast === "function") showToast(`📗 Exported multi-sheet Excel workbook (${sheets.length} sheets)!`, "success");
}
window.exportStrainExcel = exportStrainExcel;

// ---------------- Initialization, Drag-and-Drop & Interactive Hover Crosshair ----------------

function initStrainAnalyzerTab() {
  const S = window.STRAIN_ANALYZER_STATE;
  if (S.bound) return;
  S.bound = true;

  const dz = document.getElementById("stn-dropzone");
  if (dz) {
    dz.addEventListener("dragover", (ev) => { ev.preventDefault(); dz.classList.add("is-dragover"); });
    dz.addEventListener("dragleave", () => dz.classList.remove("is-dragover"));
    dz.addEventListener("drop", async (ev) => {
      ev.preventDefault();
      dz.classList.remove("is-dragover");
      const files = typeof _trCollectDroppedFiles === "function"
        ? await _trCollectDroppedFiles(ev.dataTransfer)
        : Array.from(ev.dataTransfer?.files || []);
      if (files.length) await loadStrainFileList(files, true);
    });
  }

  const canvas = document.getElementById("stn-main-canvas");
  if (canvas) {
    canvas.addEventListener("mousemove", (ev) => {
      const readout = document.getElementById("stn-plot-readout");
      if (!readout || !S.panelGeoms?.length) return;
      const rect = canvas.getBoundingClientRect();
      const mx = (ev.clientX - rect.left) * (1040 / (rect.width || 1));
      const my = (ev.clientY - rect.top) * (740 / (rect.height || 1));
      const hit = S.panelGeoms.find(g => g && mx >= g.x && mx <= g.x + g.w && my >= g.y && my <= g.y + g.h);
      if (!hit) return;
      const xv = hit.xLo + ((mx - hit.x) / (hit.w || 1)) * (hit.xHi - hit.xLo);
      const yv = hit.yHi - ((my - hit.y) / (hit.h || 1)) * (hit.yHi - hit.yLo);
      readout.innerHTML = `<strong>${_stnEsc(hit.label)}</strong> · X = <code>${_stnFmt(xv, 3)}</code> · Y = <code>${_stnFmt(yv, 3)}</code>`;
    });
  }
}
window.initStrainAnalyzerTab = initStrainAnalyzerTab;
