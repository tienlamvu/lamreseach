// ============================================================================
// POST-DATA PROCESSING — SUB-TAB 7: CASTEP STRAIN ENGINEERING & MULTI-PROPERTY
// POST-PROCESSING STUDIO (v350)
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

  // Spin treatment & SOC detection (handles CASTEP "spin-orbit coupling : on" & param "spin_orbit_coupling : true")
  out.isSoc = /spin[-_\s]*orbit\s+coupling\s*[:=]\s*(?:on|true)|spin\s+treatment\s*:\s*vector|relativistic\s+treatment\s*:\s*Dirac|non-?collinear/i.test(s);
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

  // Tolerant fallback for CASTEP Fractional coordinates table (takes LAST relaxed configuration!)
  if (!out.atoms.length) {
    const fracRe = /Fractional\s+coordinates\s+of\s+atoms[^\n]*\n[^\n]*u\s+v\s+w[^\n]*\n\s*x-+\s*x[^\n]*\n([\s\S]*?)x{20,}/gi;
    let fm;
    while ((fm = fracRe.exec(s)) !== null) {
      const parsed = [];
      for (const ln of fm[1].split("\n")) {
        const m = ln.match(/x\s+([A-Za-z]{1,2})\s+(\d+)\s+([+-]?[\d.]+)\s+([+-]?[\d.]+)\s+([+-]?[\d.]+)/);
        if (m) {
          const el = m[1].charAt(0).toUpperCase() + m[1].slice(1).toLowerCase();
          parsed.push({ element: el, label: `${el}${m[2]}`, x: parseFloat(m[3]), y: parseFloat(m[4]), z: parseFloat(m[5]) });
        }
      }
      if (parsed.length) out.atoms = parsed;
    }
    if (out.atoms.length && !out.nAtoms) out.nAtoms = out.atoms.length;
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
    meanAngleDeg: null, pairBonds: {}, bondsList: [],
    vectors: null, atoms: [],
    formula: ""
  };
  if (!Array.isArray(vectors) || vectors.length < 3) return res;
  const vA = [Number(vectors[0][0]) || 0, Number(vectors[0][1]) || 0, Number(vectors[0][2]) || 0];
  const vB = [Number(vectors[1][0]) || 0, Number(vectors[1][1]) || 0, Number(vectors[1][2]) || 0];
  const vC = [Number(vectors[2][0]) || 0, Number(vectors[2][1]) || 0, Number(vectors[2][2]) || 0];
  res.vectors = [vA, vB, vC];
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

  if (Array.isArray(atoms) && atoms.length >= 1) {
    // Normalize fractional atoms & preserve clean labels
    const elCounters = {};
    res.atoms = atoms.map((at, idx) => {
      const el = String(at.element || at.el || "X").replace(/[^A-Za-z]/g, "") || "X";
      elCounters[el] = (elCounters[el] || 0) + 1;
      const u = Number(at.x ?? 0), v = Number(at.y ?? 0), w = Number(at.z ?? 0);
      return {
        idx,
        element: el,
        label: at.label || `${el}${elCounters[el]}`,
        x: ((u % 1) + 1) % 1,
        y: ((v % 1) + 1) % 1,
        z: ((w % 1) + 1) % 1
      };
    });

    // Formula
    const counts = {};
    res.atoms.forEach(at => { counts[at.element] = (counts[at.element] || 0) + 1; });
    res.formula = Object.entries(counts).map(([e, n]) => n > 1 ? `${e}${n}` : e).join("");
  }

  if (res.atoms.length >= 2) {
    // Unwrap slab along c-axis (handles periodic wrapping across z=0/1!)
    const zs = res.atoms.map(at => at.z).sort((x, y) => x - y);
    let maxGap = 0;
    for (let i = 0; i < zs.length; i++) {
      const nxt = i + 1 < zs.length ? zs[i + 1] : zs[0] + 1;
      const g = nxt - zs[i];
      if (g > maxGap) maxGap = g;
    }
    const slabFracSpan = Math.max(0, 1 - maxGap);
    res.thicknessA = slabFracSpan < 0.72 ? (slabFracSpan * res.c) : res.c;

    // Nearest-neighbor bond lengths, species-pair bond averages & bond angles using minimum-image PBC
    const nAt = res.atoms.length;
    const minDistPerAtom = new Array(nAt).fill(Infinity);
    const pairVectors = Array.from({ length: nAt }, () => []);
    for (let i = 0; i < nAt; i++) {
      const ai = res.atoms[i];
      for (let j = 0; j < nAt; j++) {
        if (i === j) continue;
        const aj = res.atoms[j];
        for (let su = -1; su <= 1; su++) {
          for (let sv = -1; sv <= 1; sv++) {
            let dw = aj.z - ai.z;
            dw -= Math.round(dw);
            const du = (aj.x - ai.x) + su;
            const dv = (aj.y - ai.y) + sv;
            const dx = du * vA[0] + dv * vB[0] + dw * vC[0];
            const dy = du * vA[1] + dv * vB[1] + dw * vC[1];
            const dz = du * vA[2] + dv * vB[2] + dw * vC[2];
            const d = Math.hypot(dx, dy, dz);
            if (d > 0.7 && d < 3.45) {
              if (d < minDistPerAtom[i]) minDistPerAtom[i] = d;
              pairVectors[i].push({ j, dx, dy, dz, d });
            }
          }
        }
      }
    }

    const bonds = [];
    const pairSums = {};
    const pairCounts = {};
    const seenPairs = new Set();
    const angleVals = [];
    const canonPair = (e1, e2) => {
      // Place transition/heavier cation first when possible (e.g., Mo-S, Mo-Se, W-S, Cr-I, Si-C)
      const nonMetals = new Set(["H", "B", "C", "N", "O", "F", "P", "S", "Cl", "Se", "Br", "Te", "I", "As"]);
      if (nonMetals.has(e1) && !nonMetals.has(e2)) return `${e2}-${e1}`;
      if (!nonMetals.has(e1) && nonMetals.has(e2)) return `${e1}-${e2}`;
      return e1 <= e2 ? `${e1}-${e2}` : `${e2}-${e1}`;
    };

    // Element covalent radii (Å, Cordero et al. / Alvarez) for exact covalent bond identification (excludes non-bonded S-Se across slab!)
    const covRad = {
      H: 0.31, B: 0.84, C: 0.76, N: 0.71, O: 0.66, F: 0.57, Si: 1.11, P: 1.07, S: 1.05, Cl: 1.02,
      Ti: 1.60, V: 1.53, Cr: 1.39, Mn: 1.50, Fe: 1.42, Co: 1.38, Ni: 1.24, Cu: 1.32, Zn: 1.22,
      Ga: 1.22, Ge: 1.20, As: 1.19, Se: 1.20, Br: 1.20, Zr: 1.75, Nb: 1.64, Mo: 1.54, Ru: 1.46,
      Pd: 1.39, Ag: 1.45, Cd: 1.44, In: 1.42, Sn: 1.39, Sb: 1.39, Te: 1.38, I: 1.39,
      Hf: 1.75, Ta: 1.70, W: 1.62, Re: 1.51, Pt: 1.36, Au: 1.36, Pb: 1.46, Bi: 1.48
    };
    const maxCovCut = (e1, e2) => (covRad[e1] || 1.35) + (covRad[e2] || 1.35) + 0.45;

    for (let i = 0; i < nAt; i++) {
      const dMin = minDistPerAtom[i];
      if (!Number.isFinite(dMin) || dMin >= 3.45) continue;
      bonds.push(dMin);
      const cutBase = Math.min(3.35, dMin * 1.22);
      const nbrs = pairVectors[i].filter(v => v.d <= Math.min(cutBase, maxCovCut(res.atoms[i].element, res.atoms[v.j].element)));
      for (const nb of nbrs) {
        const key = i < nb.j ? `${i}_${nb.j}_${nb.d.toFixed(3)}` : `${nb.j}_${i}_${nb.d.toFixed(3)}`;
        if (!seenPairs.has(key)) {
          seenPairs.add(key);
          const pName = canonPair(res.atoms[i].element, res.atoms[nb.j].element);
          pairSums[pName] = (pairSums[pName] || 0) + nb.d;
          pairCounts[pName] = (pairCounts[pName] || 0) + 1;
          res.bondsList.push({ i, j: nb.j, pair: pName, distA: nb.d });
        }
      }
      // Compute representative acute/chalcogen bond angles around highest-coordination atoms (>=3 neighbors)
      if (nbrs.length >= 2 && nbrs.length <= 8) {
        for (let a1 = 0; a1 < nbrs.length; a1++) {
          for (let a2 = a1 + 1; a2 < nbrs.length; a2++) {
            const u = nbrs[a1], w = nbrs[a2];
            const cosA = clamp((u.dx * w.dx + u.dy * w.dy + u.dz * w.dz) / (u.d * w.d || 1));
            const deg = Math.acos(cosA) * 180 / Math.PI;
            if (deg > 50 && deg < 145) angleVals.push(deg);
          }
        }
      }
    }
    if (bonds.length) {
      res.minBondA = Math.min(...bonds);
      res.meanBondA = bonds.reduce((a, b) => a + b, 0) / bonds.length;
    }
    for (const [k, s] of Object.entries(pairSums)) {
      res.pairBonds[k] = s / (pairCounts[k] || 1);
    }
    if (angleVals.length) {
      res.meanAngleDeg = angleVals.reduce((a, b) => a + b, 0) / angleVals.length;
    }
  }
  return res;
}

function _stnElementStyle(el) {
  const map = {
    Mo: { fill: "#4f46e5", hi: "#a5b4fc", rim: "#312e81", r: 10.5, text: "#ffffff" },
    W:  { fill: "#334155", hi: "#94a3b8", rim: "#0f172a", r: 11.0, text: "#ffffff" },
    S:  { fill: "#eab308", hi: "#fef08a", rim: "#a16207", r: 7.8,  text: "#1e293b" },
    Se: { fill: "#ea580c", hi: "#fed7aa", rim: "#9a3412", r: 8.6,  text: "#ffffff" },
    Te: { fill: "#b45309", hi: "#fde68a", rim: "#78350f", r: 9.4,  text: "#ffffff" },
    Si: { fill: "#d97706", hi: "#fde68a", rim: "#92400e", r: 8.8,  text: "#ffffff" },
    C:  { fill: "#475569", hi: "#cbd5e1", rim: "#0f172a", r: 7.4,  text: "#ffffff" },
    N:  { fill: "#2563eb", hi: "#93c5fd", rim: "#1e3a8a", r: 7.2,  text: "#ffffff" },
    P:  { fill: "#f97316", hi: "#ffedd5", rim: "#9a3412", r: 8.2,  text: "#ffffff" },
    O:  { fill: "#dc2626", hi: "#fecaca", rim: "#7f1d1d", r: 7.0,  text: "#ffffff" },
    B:  { fill: "#ec4899", hi: "#fbcfe8", rim: "#831843", r: 7.4,  text: "#ffffff" },
    Cr: { fill: "#0284c7", hi: "#7dd3fc", rim: "#0c4a6e", r: 10.0, text: "#ffffff" },
    Fe: { fill: "#c2410c", hi: "#fdba74", rim: "#7c2d12", r: 10.0, text: "#ffffff" },
    Co: { fill: "#1d4ed8", hi: "#93c5fd", rim: "#1e3a8a", r: 9.8,  text: "#ffffff" },
    Ni: { fill: "#16a34a", hi: "#86efac", rim: "#14532d", r: 9.6,  text: "#ffffff" },
    Mn: { fill: "#7c3aed", hi: "#ddd6fe", rim: "#4c1d95", r: 10.0, text: "#ffffff" },
    V:  { fill: "#0891b2", hi: "#67e8f9", rim: "#164e63", r: 10.0, text: "#ffffff" },
    Ti: { fill: "#64748b", hi: "#e2e8f0", rim: "#334155", r: 10.2, text: "#ffffff" },
    I:  { fill: "#7e22ce", hi: "#e9d5ff", rim: "#581c87", r: 9.4,  text: "#ffffff" },
    Br: { fill: "#991b1b", hi: "#fca5a5", rim: "#450a0a", r: 8.6,  text: "#ffffff" },
    Cl: { fill: "#15803d", hi: "#86efac", rim: "#14532d", r: 8.0,  text: "#ffffff" },
    F:  { fill: "#10b981", hi: "#a7f3d0", rim: "#065f46", r: 6.8,  text: "#ffffff" },
    H:  { fill: "#e2e8f0", hi: "#ffffff", rim: "#64748b", r: 5.5,  text: "#0f172a" },
    In: { fill: "#6366f1", hi: "#c7d2fe", rim: "#3730a3", r: 10.2, text: "#ffffff" },
    Ga: { fill: "#0d9488", hi: "#99f6e4", rim: "#115e59", r: 9.6,  text: "#ffffff" },
    Ge: { fill: "#0f766e", hi: "#99f6e4", rim: "#134e4a", r: 9.4,  text: "#ffffff" },
    Sn: { fill: "#475569", hi: "#cbd5e1", rim: "#1e293b", r: 10.4, text: "#ffffff" },
    Bi: { fill: "#9333ea", hi: "#e9d5ff", rim: "#581c87", r: 10.8, text: "#ffffff" },
    As: { fill: "#a855f7", hi: "#f3e8ff", rim: "#581c87", r: 8.8,  text: "#ffffff" }
  };
  return map[el] || { fill: "#0284c7", hi: "#bae6fd", rim: "#0369a1", r: 8.8, text: "#ffffff" };
}

function _stnUnwrapSlabZ(atoms) {
  if (!atoms || !atoms.length) return [];
  const sorted = atoms.map((a, i) => ({ i, z: ((a.z % 1) + 1) % 1 })).sort((p, q) => p.z - q.z);
  let maxGap = -1, cutAfter = sorted[sorted.length - 1].z;
  for (let k = 0; k < sorted.length; k++) {
    const nxt = k + 1 < sorted.length ? sorted[k + 1].z : sorted[0].z + 1;
    const g = nxt - sorted[k].z;
    if (g > maxGap) { maxGap = g; cutAfter = sorted[k].z; }
  }
  // Shift atoms above cutAfter down by 1 so the slab forms one contiguous cluster in z
  const unwrapped = atoms.map(a => {
    let w = ((a.z % 1) + 1) % 1;
    if (maxGap > 0.28 && w > cutAfter + 1e-6) w -= 1;
    return w;
  });
  const meanW = unwrapped.reduce((s, v) => s + v, 0) / unwrapped.length;
  return unwrapped.map(w => w - meanW);
}

function _stnComputeAtomicDisplacements(caseObj, refCase) {
  const cCrys = caseObj?.crys;
  const rCrys = refCase?.crys;
  if (!cCrys?.vectors || !cCrys?.atoms?.length || !rCrys?.vectors || !rCrys?.atoms?.length) return null;

  const rAtoms = rCrys.atoms;
  const cAtoms = cCrys.atoms;
  const rVec = rCrys.vectors;
  const cVec = cCrys.vectors;

  const rZUnw = _stnUnwrapSlabZ(rAtoms);
  const cZUnw = _stnUnwrapSlabZ(cAtoms);
  const wrapHalf = (d) => d - Math.round(d);

  // Match atoms 1-to-1 (prefer identical index + element, fallback nearest minimum-image same-element)
  const usedC = new Set();
  const matched = [];
  for (let i = 0; i < rAtoms.length; i++) {
    const ra = rAtoms[i];
    let pick = -1;
    if (i < cAtoms.length && !usedC.has(i) && cAtoms[i].element === ra.element) {
      pick = i;
    } else {
      let bestD = Infinity;
      for (let j = 0; j < cAtoms.length; j++) {
        if (usedC.has(j) || cAtoms[j].element !== ra.element) continue;
        const d = Math.hypot(wrapHalf(cAtoms[j].x - ra.x), wrapHalf(cAtoms[j].y - ra.y), cZUnw[j] - rZUnw[i]);
        if (d < bestD) { bestD = d; pick = j; }
      }
    }
    if (pick >= 0) {
      usedC.add(pick);
      matched.push({ rIdx: i, cIdx: pick, ra, ca: cAtoms[pick], rzFrac: rZUnw[i], czFrac: cZUnw[pick] });
    }
  }
  if (!matched.length) return null;

  // Remove uniform in-plane DFT rigid-body translation (mean fractional drift) so genuine strain displacements stand out cleanly!
  const meanDu = matched.reduce((s, m) => s + wrapHalf(m.ca.x - m.ra.x), 0) / matched.length;
  const meanDv = matched.reduce((s, m) => s + wrapHalf(m.ca.y - m.ra.y), 0) / matched.length;

  const toCart = (vec, u, v, w) => [
    u * vec[0][0] + v * vec[1][0] + w * vec[2][0],
    u * vec[0][1] + v * vec[1][1] + w * vec[2][1],
    u * vec[0][2] + v * vec[1][2] + w * vec[2][2]
  ];

  // Anchor slab Cartesian center of geometry to origin (0,0,0) for clean symmetric top & side views!
  const rRawPts = matched.map(m => toCart(rVec, m.ra.x, m.ra.y, m.rzFrac));
  const cRawPts = matched.map(m => {
    const uAligned = m.ra.x + wrapHalf(m.ca.x - m.ra.x) - meanDu;
    const vAligned = m.ra.y + wrapHalf(m.ca.y - m.ra.y) - meanDv;
    return {
      uAligned, vAligned,
      cart: toCart(cVec, uAligned, vAligned, m.czFrac),
      affine: toCart(cVec, m.ra.x, m.ra.y, m.rzFrac)
    };
  });

  // Compute exact cell center in XY for symmetric strain expansion around cell midpoint (0.5, 0.5)
  const rMidXY = [0.5 * (rVec[0][0] + rVec[1][0]), 0.5 * (rVec[0][1] + rVec[1][1])];
  const cMidXY = [0.5 * (cVec[0][0] + cVec[1][0]), 0.5 * (cVec[0][1] + cVec[1][1])];

  const rows = [];
  let sumR2 = 0, sumInt2 = 0, maxDispA = 0, maxDispAtom = "", maxDzAbs = 0, maxDzSigned = 0, maxDzAtom = "";
  for (let k = 0; k < matched.length; k++) {
    const m = matched[k];
    const r0 = [rRawPts[k][0] - rMidXY[0], rRawPts[k][1] - rMidXY[1], rRawPts[k][2]];
    const r1 = [cRawPts[k].cart[0] - cMidXY[0], cRawPts[k].cart[1] - cMidXY[1], cRawPts[k].cart[2]];
    const rAff = [cRawPts[k].affine[0] - cMidXY[0], cRawPts[k].affine[1] - cMidXY[1], cRawPts[k].affine[2]];

    const dx = r1[0] - r0[0];
    const dy = r1[1] - r0[1];
    const dz = r1[2] - r0[2];
    const dr = Math.hypot(dx, dy, dz);
    const drInt = Math.hypot(r1[0] - rAff[0], r1[1] - rAff[1], r1[2] - rAff[2]);

    sumR2 += dr * dr;
    sumInt2 += drInt * drInt;
    if (dr >= maxDispA) { maxDispA = dr; maxDispAtom = m.ra.label; }
    if (Math.abs(dz) >= maxDzAbs) { maxDzAbs = Math.abs(dz); maxDzSigned = dz; maxDzAtom = m.ra.label; }

    rows.push({
      idx: k,
      label: m.ra.label,
      element: m.ra.element,
      u0: m.ra.x, v0: m.ra.y, w0: m.ra.z,
      u1: m.ca.x, v1: m.ca.y, w1: m.ca.z,
      du: wrapHalf(m.ca.x - m.ra.x) - meanDu,
      dv: wrapHalf(m.ca.y - m.ra.y) - meanDv,
      dw: m.czFrac - m.rzFrac,
      x0: r0[0], y0: r0[1], z0: r0[2],
      x1: r1[0], y1: r1[1], z1: r1[2],
      dx, dy, dz,
      dr,
      drInt
    });
  }

  const h0 = rCrys.thicknessA;
  const h1 = cCrys.thicknessA;
  const deltaThicknessA = (Number.isFinite(h0) && Number.isFinite(h1)) ? (h1 - h0) : null;
  const deltaThicknessPct = (Number.isFinite(deltaThicknessA) && h0 > 0) ? (deltaThicknessA / h0) * 100 : null;

  return {
    refName: refCase.name,
    refVectors: rVec,
    curVectors: cVec,
    rows,
    nAtoms: rows.length,
    rmsDispA: Math.sqrt(sumR2 / rows.length),
    rmsInternalA: Math.sqrt(sumInt2 / rows.length),
    maxDispA,
    maxDispAtom,
    maxDzAbs,
    maxDzSigned,
    maxDzAtom,
    h0, h1, deltaThicknessA, deltaThicknessPct
  };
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
  // NOTE: parseCastepBandsTextClient ALREADY shifts kpts[k].e[s] relative to E_F = 0!
  // rawEfEv holds the raw absolute Fermi level (eV) for absolute deformation-potential comparisons.
  const rawEfEv = Number.isFinite(bandsObj.ef_ev) ? bandsObj.ef_ev : 0;

  // Extract band arrays (already relative to E_F = 0)
  const getE = (s, ki) => (kpts[ki].e && kpts[ki].e[s]) ? kpts[ki].e[s] : [];
  const nb = getE(0, 0).length;
  if (!nb) return null;

  // Authoritative SOC detection (handles CASTEP "spin-orbit coupling : on", g_spin === 1, and gapInfo.gSpin === 1)
  const nelec = Number(bandsObj.nelec) || 0;
  const isSoc = Boolean(
    isSocHint ||
    (ns === 1 && (bandsObj.g_spin === 1 || gapInfo?.gSpin === 1)) ||
    /spin[-_\s]*orbit\s+coupling\s*[:=]\s*(?:on|true)|spin\s+treatment\s*:\s*vector|relativistic\s+treatment\s*:\s*Dirac|non-?collinear/i.test(castepText || "")
  );
  const spinDeg = (ns === 1 && !isSoc) ? 2 : 1;

  const analyzeSpin = (sIdx) => {
    let vbmBand = -1;
    // Priority 1: authoritative band index from resolveCastepBandsVbmAndGap
    const chGap = (ns === 1) ? gapInfo : (sIdx === 0 ? gapInfo?.up : gapInfo?.dn);
    if (chGap && Number.isInteger(chGap.vbmBand) && chGap.vbmBand >= 0 && chGap.vbmBand < nb - 1) {
      vbmBand = chGap.vbmBand;
    } else if (Array.isArray(bandsObj.nelec_spins) && bandsObj.nelec_spins.length >= 2 && Number.isFinite(bandsObj.nelec_spins[sIdx])) {
      vbmBand = Math.round(bandsObj.nelec_spins[sIdx]) - 1;
    } else if (nelec > 0) {
      vbmBand = Math.round(nelec / (ns === 2 ? 2 : spinDeg)) - 1;
    } else {
      // Fallback: highest band with median <= 0.05 eV (since eigenvalues are already E - E_F)
      for (let b = 0; b < nb; b++) {
        let below = 0;
        for (let k = 0; k < nk; k++) if ((getE(sIdx, k)[b] ?? 99) <= 0.05) below++;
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

  // Overall gap & band edges (vbmE, cbmE are relative to E_F = 0)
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
      vbmRel: vTop,
      cbmRel: cBot,
      gapEv: Math.max(0, cBot - vTop),
      splitVbmMev: sv,
      splitCbmMev: sc
    };
  }

  // Splittings:
  // 1) Collinear spin splitting (ns == 2): |VBM_up - VBM_dn| and |CBM_up - CBM_dn| in meV
  // 2) SOC / Non-collinear splitting (ns == 1 & SOC): |E_vbm - E_{vbm-1}| at VBM (if Kramers-degenerate at TRIM Γ/M, fallback to K or max-k SOC splitting!)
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
    // If VBM sits at a Kramers TRIM (Γ/M) where splitting vanishes, report K-valley or peak SOC splitting!
    if ((splitVbmMev === null || splitVbmMev < 1.0)) {
      if (hsMap["K"] && Number.isFinite(hsMap["K"].splitVbmMev) && hsMap["K"].splitVbmMev > 1.5) {
        splitVbmMev = hsMap["K"].splitVbmMev;
        if (Number.isFinite(hsMap["K"].splitCbmMev)) splitCbmMev = hsMap["K"].splitCbmMev;
        splitKind = "SOC (K)";
      } else {
        let maxSv = 0, maxSc = 0;
        for (let k = 0; k < nk; k++) {
          const ek = getE(0, k);
          const sv = Math.abs((ek[sp0.vbmBand] ?? 0) - (ek[sp0.vbmBand - 1] ?? 0)) * 1000;
          const sc = Math.abs((ek[sp0.cbmBand + 1] ?? 0) - (ek[sp0.cbmBand] ?? 0)) * 1000;
          if (sv > maxSv) maxSv = sv;
          if (sc > maxSc) maxSc = sc;
        }
        if (maxSv > 1.5) { splitVbmMev = maxSv; splitCbmMev = maxSc; splitKind = "SOC (max)"; }
      }
    }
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

  // Compact band preview curves (±3.5 eV around VBM / E_F) for interactive Band Structure panel
  const eZero = isMetal ? 0 : vbmE;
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
    efEv: rawEfEv,
    vbmEv: vbmE + rawEfEv,
    cbmEv: cbmE + rawEfEv,
    vbmRelEf: vbmE,
    cbmRelEf: cbmE,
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
  return /^(?:castep\s*)?(?:geomopt|geom[_\s-]*opt|opt|relax|energy|scf|bandstr|bands?|dos|optical|optics?|polar(?:ization)?|soc|collinear|noncollinear|elastic|stress|pdos)(?:[_\s-]+(?:soc|nosoc|noncol|col|spin|pbe|hse|gga|lda|scf|opt|calc|run))*$/i.test(s)
    || /\bcastep\s+(?:geomopt|energy|bandstr|optical|optics|dos|polarization)\b/i.test(s);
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
    // Parse Band Structure (prefer *_BandStr.bands for dispersion/splitting, *_Optics.bands for ome_bin!)
    let bandStrObj = null, opticsBandsObj = null;
    const parsedBandsCache = new Map();
    const parseBandEntry = async (entry) => {
      if (!entry) return null;
      if (parsedBandsCache.has(entry.name)) return parsedBandsCache.get(entry.name);
      try {
        const obj = parseCastepBandsTextClient(await entry.file.text());
        parsedBandsCache.set(entry.name, obj);
        return obj;
      } catch (_) {
        parsedBandsCache.set(entry.name, null);
        return null;
      }
    };
    let sortedOpt = [];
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
        if (!l.endsWith("_bandstr.bands")) return 2;
        return 3;
      };
      const sortedBand = bandsEntries.slice().sort((a, b) => bandRank(a.name) - bandRank(b.name));
      sortedOpt = bandsEntries.slice().sort((a, b) => optRank(a.name) - optRank(b.name));
      bandStrObj = await parseBandEntry(sortedBand[0]);
      if (bandStrObj && !seed) seed = sortedBand[0].name.replace(/_?(BandStr|Optics|DOS)?\.bands$/i, "");
      opticsBandsObj = (sortedOpt[0] === sortedBand[0]) ? bandStrObj : await parseBandEntry(sortedOpt[0]);
    }

    // Fallback lattice vectors from *.bands header (vecs_bohr -> Angstrom) when no .castep/.cell exists!
    const refBandsForCell = opticsBandsObj || bandStrObj;
    if (!vectors && Array.isArray(refBandsForCell?.vecs_bohr) && refBandsForCell.vecs_bohr.length === 3) {
      const BOHR_A = 0.529177210903;
      vectors = refBandsForCell.vecs_bohr.map(v => [v[0] * BOHR_A, v[1] * BOHR_A, v[2] * BOHR_A]);
    }
    const crys = _stnComputeStructureMetrics(vectors, atoms);
    if (!crys.formula) crys.formula = seed || "Material";
    const nAtoms = thermo.nAtoms || atoms.length || null;

    const bandAnalysis = bandStrObj
      ? _stnAnalyzeBandsDetailed(bandStrObj, [bandCastep, optCastep, mainCastep, paramText].filter(Boolean).join("\n"), vectors, thermo.isSoc)
      : null;

    // Parse Optical Tensor (*.ome_bin + matching *.bands — tries _Optics.bands first, then fallbacks!)
    let opticalTensor = null;
    if (omeEntry && sortedOpt.length && typeof parseCastepOmeBinArrayBuffer === "function") {
      try {
        const ab = await omeEntry.file.arrayBuffer();
        const optCtxText = [optCastep, mainCastep, bandCastep, paramText].filter(Boolean).join("\n");
        for (const bEntry of sortedOpt) {
          const bObj = await parseBandEntry(bEntry);
          if (!bObj) continue;
          const ten = parseCastepOmeBinArrayBuffer(ab, bObj, optCell || mainCell, optCtxText, omeEntry.name, omeEntry.name);
          if (ten && ten.t6) { opticalTensor = ten; break; }
        }
      } catch (err) {
        console.warn("[StrainAnalyzer] .ome_bin parse error:", err);
      }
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
  const hasOme = Boolean(
    c.opticalTensor &&
    c.opticalTensor.t6 &&
    typeof projectOpticalTensor6 === "function" &&
    typeof solveOpticsFromRawHist === "function"
  );
  const hasXcd = Array.isArray(c.opticalXcds) && c.opticalXcds.length > 0 && typeof _optSolveFromXcds === "function";
  if (!hasOme && !hasXcd) return null;

  const emax = Math.max(3, Math.min(20, Number(S.emaxEv) || 8.0));
  const smearingEv = Math.max(0.02, Math.min(2.0, Number(S.smearingEv) || 0.12));
  const scissorsEv = Number(S.scissorsEv) || 0.0;
  const nGrid = 360;
  // Start at 0.02 eV (matching optics_sweep.js) to prevent 1/w singularity at hw = 0
  const hw = Array.from({ length: nGrid }, (_, i) => 0.02 + (emax - 0.02) * (i / (nGrid - 1)));
  const cLenA = c.crys?.c || 18.75;
  const dEffA = Math.max(0.5, Number(S.dEffA) || 6.5);
  const volA3 = c.crys?.volume || ((c.crys?.areaXY || 9.25) * cLenA);
  const ctxGeom = { cLenA, dEffA, volA3 };

  if (hasOme) {
    try {
      const T = c.opticalTensor;
      const hPar  = projectOpticalTensor6(T.t6, "unpolarized", 0, 0, 1);     // In-plane (xx + yy)/2
      const hPerp = projectOpticalTensor6(T.t6, "polarized", 0, 0, 1);       // Out-of-plane zz
      const hPoly = projectOpticalTensor6(T.t6, "polycrystalline", 0, 0, 1); // Polycrystalline average

      const sPar  = solveOpticsFromRawHist(hPar,  T.dE || 0.05, T.e_max || 80.0, hw, smearingEv, scissorsEv, false, 0, 0.05, STN_ALPHA_MS_CONST);
      const sPerp = solveOpticsFromRawHist(hPerp, T.dE || 0.05, T.e_max || 80.0, hw, smearingEv, scissorsEv, false, 0, 0.05, STN_ALPHA_MS_CONST);
      const sPoly = solveOpticsFromRawHist(hPoly, T.dE || 0.05, T.e_max || 80.0, hw, smearingEv, scissorsEv, false, 0, 0.05, STN_ALPHA_MS_CONST);

      if (sPar && Array.isArray(sPar.eps1) && typeof _optDeriveFullConstantsFromEps === "function") {
        const cellPar  = _optDeriveFullConstantsFromEps(hw, sPar.eps1,  sPar.eps2,  STN_ALPHA_MS_CONST, ctxGeom);
        const cellPerp = _optDeriveFullConstantsFromEps(hw, sPerp.eps1, sPerp.eps2, STN_ALPHA_MS_CONST, ctxGeom);
        const cellPoly = _optDeriveFullConstantsFromEps(hw, sPoly.eps1, sPoly.eps2, STN_ALPHA_MS_CONST, ctxGeom);

        const useRen = Boolean(S.use2dRenorm && cLenA > dEffA * 1.15 && typeof _optRenorm2dSpectra === "function");
        let spec = cellPar;
        if (useRen) {
          const ren = _optRenorm2dSpectra(cellPar, cellPerp, hw, cLenA, dEffA, volA3, STN_ALPHA_MS_CONST);
          const par2D = ren?.dirPar2D || cellPar;
          const perp2D = ren?.dirPerp2D || cellPerp;
          if (S.polMode === "outplane") {
            spec = perp2D;
          } else if (S.polMode === "poly") {
            const e1P = hw.map((_, i) => (2 * (par2D.eps1?.[i] ?? 1) + (perp2D.eps1?.[i] ?? 1)) / 3);
            const e2P = hw.map((_, i) => (2 * (par2D.eps2?.[i] ?? 0) + (perp2D.eps2?.[i] ?? 0)) / 3);
            spec = _optDeriveFullConstantsFromEps(hw, e1P, e2P, STN_ALPHA_MS_CONST, ctxGeom);
          } else {
            spec = par2D;
          }
        } else {
          if (S.polMode === "outplane") spec = cellPerp;
          else if (S.polMode === "poly") spec = cellPoly;
          else spec = cellPar;
        }
        return _stnNormalizeOpticsSpec(spec, hw);
      }
    } catch (err) {
      console.warn("[StrainAnalyzer] Optical tensor solve error:", err);
    }
  }
  if (hasXcd) {
    try {
      const zXcds = c.opticalXcds.filter(x => /(?:^|[_\-\s(])(z|zz|out|perp|001)(?:$|[_\-\s.)])/i.test(`${x.filename} ${x.title}`));
      const xyXcds = c.opticalXcds.filter(x => !zXcds.includes(x));
      const pick = (S.polMode === "outplane" && zXcds.length) ? zXcds : (xyXcds.length ? xyXcds : c.opticalXcds);
      const solved = _optSolveFromXcds(pick, hw, scissorsEv, ctxGeom, STN_ALPHA_MS_CONST);
      return _stnNormalizeOpticsSpec(solved, hw);
    } catch (err) {
      console.warn("[StrainAnalyzer] XCD optical solve error:", err);
    }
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

    // Optical spectra & Atomic Displacements vs 0% Reference
    c.opticsComputed = _stnComputeOpticsForCase(c);
    c.atomDisp = refCase ? _stnComputeAtomicDisplacements(c, refCase) : null;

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
      // Exact inverse of engineering shear strain γ_xy = (cos(γ0) - cos(γ)) / sin(γ0)
      const g0Rad = (120.0 * Math.PI) / 180;
      const cosG = Math.max(-0.95, Math.min(0.95, Math.cos(g0Rad) - e * Math.sin(g0Rad)));
      gamma = (Math.acos(cosG) * 180) / Math.PI;
      h = h0 * (1 - 0.14 * e * e);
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

    // Build exact 3D Janus MoSSe lattice vectors & relaxed atomic coordinates (asymmetric S vs Se buckling!)
    const gRad = gamma * Math.PI / 180;
    const demoVectors = [
      [a, 0, 0],
      [b * Math.cos(gRad), b * Math.sin(gRad), 0],
      [0, 0, c0]
    ];
    // Equilibrium heights: S sits +1.540 Å above Mo, Se sits -1.685 Å below Mo (total h0 = 3.225 Å).
    // Under strain, softer Mo-Se layer relaxes ~15% more vertically than stiffer Mo-S layer!
    const hRatio = h / h0;
    const hS  = 1.540 * (1 + (hRatio - 1) * 0.93);
    const hSe = 1.685 * (1 + (hRatio - 1) * 1.064);
    // Subtle internal non-affine in-plane shuffling under symmetry-breaking uniaxial / shear strains
    const duInt = (mode === "uniaxial_x" || mode === "shear_xy") ? 0.008 * e : 0;
    const dvInt = (mode === "uniaxial_y" || mode === "shear_xy") ? -0.007 * e : 0;
    const demoAtoms = [
      { element: "Mo", label: "Mo1", x: 1 / 3, y: 2 / 3, z: 0.500 },
      { element: "S",  label: "S1",  x: 2 / 3 + duInt, y: 1 / 3 + dvInt, z: 0.500 + hS / c0 },
      { element: "Se", label: "Se1", x: 2 / 3 - duInt * 0.8, y: 1 / 3 - dvInt * 0.8, z: 0.500 - hSe / c0 }
    ];
    const demoCrys = _stnComputeStructureMetrics(demoVectors, demoAtoms);
    demoCrys.formula = "MoSSe";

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
      crys: demoCrys,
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

function resetStrainAnalyzerSettings() {
  const S = window.STRAIN_ANALYZER_STATE;
  const modeWasDifferent = S.strainMode !== "biaxial";
  S.strainMode = "biaxial";
  S.strainSource = "auto";
  S.spectrumQty = "alpha";
  S.polMode = "inplane";
  S.emaxEv = 8.0;
  S.smearingEv = 0.12;
  S.scissorsEv = 0.0;
  S.dEffA = 6.50;
  S.fitMode = "quad";
  S.use2dRenorm = true;
  S.showVisibleBand = true;
  S.showTransitions = true;
  S.showLabels = false;

  const setV = (id, val) => { const el = document.getElementById(id); if (el) el.value = String(val); };
  const setC = (id, chk) => { const el = document.getElementById(id); if (el) el.checked = Boolean(chk); };
  setV("stn-mode-select", "biaxial");
  setV("stn-strain-source", "auto");
  setV("stn-deff-a", "6.50");
  setV("stn-fit-mode", "quad");
  setV("stn-pol-mode", "inplane");
  setV("stn-opt-qty", "alpha");
  setV("stn-emax-ev", "8.0");
  setV("stn-smear-ev", "0.12");
  setV("stn-scissors-ev", "0.00");
  setC("stn-2d-renorm", true);
  setC("stn-show-vis", true);
  setC("stn-show-trans", true);

  if (typeof PlotViewportEngine !== "undefined") {
    PlotViewportEngine.reset("stn-main-canvas");
  }
  if (modeWasDifferent && S.cases.length && S.cases.every(c => c.isDemo)) {
    loadStrainDemo();
  } else {
    _stnRecomputeAll();
    renderStrainAnalyzerAll();
  }
  if (typeof showToast === "function") {
    showToast("↺ Reset Strain Engineering & Optics settings to defaults.", "info");
  }
}
window.resetStrainAnalyzerSettings = resetStrainAnalyzerSettings;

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

function _stnApplyActiveVp(g, opts = {}) {
  const S = window.STRAIN_ANALYZER_STATE;
  g.baseX = [g.xLo, g.xHi];
  g.baseY = [g.yLo, g.yHi];
  if (opts.xFloor !== undefined) g.xFloor = opts.xFloor;
  if (opts.preserveAspect) g.preserveAspect = true;
  if (typeof PlotViewportEngine !== "undefined" && S._curSlotKey) {
    const vp = PlotViewportEngine.getViewport("stn-main-canvas", S._curRenderViewKey || S.activeView || "summary_4panel", S._curSlotKey);
    if (vp) {
      const [nx0, nx1] = PlotViewportEngine.applyRange(g.baseX[0], g.baseX[1], vp, "x", { minFloor: opts.xFloor });
      const [ny0, ny1] = PlotViewportEngine.applyRange(g.baseY[0], g.baseY[1], vp, "y", { minFloor: opts.yFloor });
      g.xLo = nx0; g.xHi = nx1; g.yLo = ny0; g.yHi = ny1;
    }
  }
}

function _stnDrawPanelBox(ctx, g, xLabel, yLabel, title, st, opts = {}) {
  _stnApplyActiveVp(g, opts);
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
      if (px < x - 1 || px > x + w + 1) continue;
      if (tLen) {
        ctx.beginPath(); ctx.moveTo(px, y + h); ctx.lineTo(px, y + h - tLen); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(px, y); ctx.lineTo(px, y + tLen); ctx.stroke();
      }
      ctx.fillText(t.label, px, y + h + (st.tickDir === "out" ? 7 : 4));
    }
  } else {
    for (const tx of xt.ticks) {
      const px = sx(tx);
      if (px < x - 1 || px > x + w + 1) continue;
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
    if (py < y - 1 || py > y + h + 1) continue;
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
  if (typeof isPlotLegendVisible === "function" && !isPlotLegendVisible("stn-main-canvas")) return;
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
      const xv = g.xLo + (g.xHi - g.xLo) * (i / 80);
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
    const sx = (v) => g.x + ((v - g.xLo) / (g.xHi - g.xLo || 1)) * g.w;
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

// ---------------- View 7: Scientific Atomic Position & Strain Displacement Panels ----------------

function _stnDrawArrowHead(ctx, x1, y1, x2, y2, color, lineW = 2.0, headLen = 8, dash = null) {
  const dx = x2 - x1, dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 1.5) return;
  const ang = Math.atan2(dy, dx);
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = lineW;
  ctx.lineCap = "round";
  if (dash) ctx.setLineDash(dash);
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2 - Math.cos(ang) * (headLen * 0.65), y2 - Math.sin(ang) * (headLen * 0.65));
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(x2 - headLen * Math.cos(ang - 0.42), y2 - headLen * Math.sin(ang - 0.42));
  ctx.lineTo(x2 - headLen * Math.cos(ang + 0.42), y2 - headLen * Math.sin(ang + 0.42));
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function _stnDrawShadedAtom(ctx, px, py, radius, el, labelText = "", alpha = 1.0) {
  const st = _stnElementStyle(el);
  const r = radius || st.r;
  ctx.save();
  ctx.globalAlpha = alpha;
  const grad = ctx.createRadialGradient(px - r * 0.32, py - r * 0.32, r * 0.12, px, py, r);
  grad.addColorStop(0, st.hi);
  grad.addColorStop(0.65, st.fill);
  grad.addColorStop(1, st.rim);
  ctx.beginPath();
  ctx.arc(px, py, r, 0, Math.PI * 2);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = st.rim;
  ctx.lineWidth = 1.15;
  ctx.stroke();
  if (labelText && r >= 6.5) {
    ctx.fillStyle = st.text;
    ctx.font = `700 ${Math.max(7.5, Math.min(9.5, r * 0.92)).toFixed(1)}px 'Inter', sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(labelText, px, py + 0.3);
  }
  ctx.restore();
}

function _stnDrawExternalStrainArrowsTop(ctx, box, mode, epsPct) {
  const { x, y, w, h } = box;
  const cx = x + w * 0.5, cy = y + h * 0.5;
  const isZero = Math.abs(epsPct) < 0.05;
  const tensile = epsPct >= 0;
  const priCol = isZero ? "#64748b" : (tensile ? "#ea580c" : "#2563eb");
  const poiCol = "#0d9488"; // Poisson transverse response arrow color
  const len = 22;

  ctx.save();
  ctx.font = "700 9.5px 'Inter', sans-serif";
  if (isZero) {
    // Neat equilibrium pill at top-right
    const txt = "0% Unstrained Reference";
    const tw = ctx.measureText(txt).width + 14;
    ctx.fillStyle = "rgba(241,245,249,0.94)";
    ctx.strokeStyle = "#cbd5e1";
    ctx.lineWidth = 1;
    ctx.fillRect(x + w - tw - 8, y + 7, tw, 18);
    ctx.strokeRect(x + w - tw - 8, y + 7, tw, 18);
    ctx.fillStyle = "#334155";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(txt, x + w - tw * 0.5 - 8, y + 16);
    ctx.restore();
    return;
  }

  const drawPairLR = (col, outward, lbl) => {
    const lx0 = x + 32, lx1 = x + 10;
    const rx0 = x + w - 32, rx1 = x + w - 10;
    if (outward) {
      _stnDrawArrowHead(ctx, lx0, cy, lx1, cy, col, 2.4, 8);
      _stnDrawArrowHead(ctx, rx0, cy, rx1, cy, col, 2.4, 8);
    } else {
      _stnDrawArrowHead(ctx, lx1, cy, lx0, cy, col, 2.4, 8);
      _stnDrawArrowHead(ctx, rx1, cy, rx0, cy, col, 2.4, 8);
    }
    if (lbl) {
      ctx.fillStyle = col;
      ctx.textAlign = "center";
      ctx.textBaseline = "bottom";
      ctx.fillText(lbl, x + w - 21, cy - 7);
    }
  };
  const drawPairTB = (col, outward, lbl) => {
    const ty0 = y + 32, ty1 = y + 10;
    const by0 = y + h - 34, by1 = y + h - 12;
    if (outward) {
      _stnDrawArrowHead(ctx, cx, ty0, cx, ty1, col, 2.4, 8);
      _stnDrawArrowHead(ctx, cx, by0, cx, by1, col, 2.4, 8);
    } else {
      _stnDrawArrowHead(ctx, cx, ty1, cx, ty0, col, 2.4, 8);
      _stnDrawArrowHead(ctx, cx, by1, cx, by0, col, 2.4, 8);
    }
    if (lbl) {
      ctx.fillStyle = col;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(lbl, cx + 8, y + 20);
    }
  };

  if (mode === "biaxial") {
    drawPairLR(priCol, tensile, "εx");
    drawPairTB(priCol, tensile, "εy");
  } else if (mode === "uniaxial_x") {
    drawPairLR(priCol, tensile, "εxx");
    drawPairTB(poiCol, !tensile, "ν·εyy");
  } else if (mode === "uniaxial_y") {
    drawPairTB(priCol, tensile, "εyy");
    drawPairLR(poiCol, !tensile, "ν·εxx");
  } else if (mode === "shear_xy") {
    const dir = tensile ? 1 : -1;
    // Anti-parallel tangential shear couple arrows on all 4 sides
    _stnDrawArrowHead(ctx, cx - 20 * dir, y + 14, cx + 20 * dir, y + 14, priCol, 2.4, 8);
    _stnDrawArrowHead(ctx, cx + 20 * dir, y + h - 16, cx - 20 * dir, y + h - 16, priCol, 2.4, 8);
    _stnDrawArrowHead(ctx, x + w - 14, cy + 18 * dir, x + w - 14, cy - 18 * dir, priCol, 2.2, 7.5);
    _stnDrawArrowHead(ctx, x + 14, cy - 18 * dir, x + 14, cy + 18 * dir, priCol, 2.2, 7.5);
    ctx.fillStyle = priCol;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText("γxy", cx + 26, y + 14);
  } else if (mode === "hydrostatic") {
    drawPairLR(priCol, tensile, "");
    drawPairTB(priCol, tensile, "");
    const diag = [[-1, -1], [1, -1], [-1, 1], [1, 1]];
    for (const [sx, sy] of diag) {
      const ix = cx + sx * (w * 0.37), iy = cy + sy * (h * 0.37);
      const ox = ix + sx * (len * 0.72), oy = iy + sy * (len * 0.72);
      if (tensile) _stnDrawArrowHead(ctx, ix, iy, ox, oy, priCol, 2.0, 7);
      else _stnDrawArrowHead(ctx, ox, oy, ix, iy, priCol, 2.0, 7);
    }
  } else if (mode === "vertical_z") {
    drawPairLR(poiCol, !tensile, "ν·εx");
    drawPairTB(poiCol, !tensile, "ν·εy");
  }

  // Status tag pill in top-right (Tensile vs Compressive)
  const tag = mode === "shear_xy"
    ? `Shear ${_stnFmtSigned(epsPct, 1)}%`
    : `${tensile ? "Tensile" : "Compressive"} ${_stnFmtSigned(epsPct, 1)}%`;
  const tw = ctx.measureText(tag).width + 14;
  ctx.fillStyle = tensile ? "rgba(255,247,237,0.95)" : "rgba(239,246,255,0.95)";
  ctx.strokeStyle = priCol;
  ctx.lineWidth = 1.1;
  ctx.fillRect(x + w - tw - 8, y + 7, tw, 18);
  ctx.strokeRect(x + w - tw - 8, y + 7, tw, 18);
  ctx.fillStyle = priCol;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(tag, x + w - tw * 0.5 - 8, y + 16);
  ctx.restore();
}

function _stnPanelAtomicTopView(ctx, box, activeCase, refCase, sum, st, panelTag) {
  const { x, y, w, h } = box;
  const ink = st.inkColor || "#000000";
  const fontFam = st.fontFamily || '"Times New Roman", Times, Georgia, serif';
  const epsPct = activeCase?.strainPct ?? 0;
  const title = `${panelTag} Top View (ab, 2×2): 0% Ref vs ${_stnFmtSigned(epsPct, 1)}%`;
  const g = { ...box, xLo: -1, xHi: 1, yLo: -1, yHi: 1, key: "atomic_top", label: "Top View (ab-plane, Å)" };

  // Clean box frame + title
  ctx.save();
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = ink;
  ctx.lineWidth = Number(st.borderWidth) || 1.7;
  ctx.strokeRect(x, y, w, h);
  ctx.font = `${st.boldAxes ? "700" : "600"} ${Number(st.titleSize) || 14}px ${fontFam}`;
  ctx.fillStyle = ink;
  ctx.textAlign = "left";
  ctx.textBaseline = "bottom";
  _stnDrawSci(ctx, title, x, y - 7);
  ctx.restore();

  const disp = activeCase?.atomDisp;
  if (!disp || !disp.rows.length || !disp.curVectors) {
    _stnDrawNoData(ctx, g, "Requires atomic coordinates (*.castep / *.cell / *.cif)");
    return g;
  }

  const rV = disp.refVectors, cV = disp.curVectors;
  const tilePts = [];
  const toXY = (vec, u, v) => [u * vec[0][0] + v * vec[1][0], u * vec[0][1] + v * vec[1][1]];
  // Center 2x2 supercell around (1, 1)
  const rCen = toXY(rV, 1, 1), cCen = toXY(cV, 1, 1);

  const cellPoly = (vec, cen, nx, ny) => [
    toXY(vec, 0, 0), toXY(vec, nx, 0), toXY(vec, nx, ny), toXY(vec, 0, ny)
  ].map(p => [p[0] - cen[0], p[1] - cen[1]]);

  const rPoly2 = cellPoly(rV, rCen, 2, 2);
  const cPoly2 = cellPoly(cV, cCen, 2, 2);
  const rPoly1 = [toXY(rV, 0.5, 0.5), toXY(rV, 1.5, 0.5), toXY(rV, 1.5, 1.5), toXY(rV, 0.5, 1.5)].map(p => [p[0] - rCen[0], p[1] - rCen[1]]);
  const cPoly1 = [toXY(cV, 0.5, 0.5), toXY(cV, 1.5, 0.5), toXY(cV, 1.5, 1.5), toXY(cV, 0.5, 1.5)].map(p => [p[0] - cCen[0], p[1] - cCen[1]]);

  const allCorners = [...rPoly2, ...cPoly2];
  const minX = Math.min(...allCorners.map(p => p[0])), maxX = Math.max(...allCorners.map(p => p[0]));
  const minY = Math.min(...allCorners.map(p => p[1])), maxY = Math.max(...allCorners.map(p => p[1]));
  const spanX = Math.max(2.0, maxX - minX);
  const spanY = Math.max(2.0, maxY - minY);

  // Leave clean 46px margin around crystal for external strain arrows & bottom legend
  const padX = 48, padTop = 42, padBot = 40;
  const scale0 = Math.min((w - padX * 2) / spanX, (h - padTop - padBot) / spanY);
  const midX = 0.5 * (minX + maxX), midY = 0.5 * (minY + maxY);
  const ox = x + w * 0.5, oy = y + padTop + (h - padTop - padBot) * 0.5;

  g.xLo = midX - (w * 0.5) / scale0;
  g.xHi = midX + (w * 0.5) / scale0;
  g.yLo = midY - ((y + h - oy)) / scale0;
  g.yHi = midY + ((oy - y)) / scale0;
  _stnApplyActiveVp(g, { preserveAspect: true });

  const scale = w / Math.max(1e-6, g.xHi - g.xLo);
  const px = (wx) => x + ((wx - g.xLo) / Math.max(1e-6, g.xHi - g.xLo)) * w;
  const py = (wy) => y + h - ((wy - g.yLo) / Math.max(1e-6, g.yHi - g.yLo)) * h;

  ctx.save();
  ctx.beginPath();
  ctx.rect(x + 1, y + 1, w - 2, h - 2);
  ctx.clip();

  // 1. Draw 2x2 Reference Lattice (dashed slate) & 2x2 Strained Lattice (soft fill + border)
  const drawPoly = (poly, stroke, lw, dash, fill) => {
    ctx.beginPath();
    poly.forEach((p, i) => i === 0 ? ctx.moveTo(px(p[0]), py(p[1])) : ctx.lineTo(px(p[0]), py(p[1])));
    ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lw;
    ctx.setLineDash(dash || []);
    ctx.stroke();
    ctx.setLineDash([]);
  };
  drawPoly(rPoly2, "rgba(148,163,184,0.65)", 1.2, [4, 3], null);
  drawPoly(cPoly2, "rgba(30,58,138,0.35)", 1.2, null, "rgba(248,250,252,0.55)");
  // Highlight central 1x1 unit cell clearly (dashed 0% vs solid strained)
  drawPoly(rPoly1, "#94a3b8", 1.5, [5, 3], null);
  drawPoly(cPoly1, "#1d4ed8", 1.8, null, "rgba(219,234,254,0.22)");

  // 2. Build 2x2 supercell atoms (both 0% ref & strained)
  const superAtoms = [];
  for (let iu = 0; iu < 2; iu++) {
    for (let iv = 0; iv < 2; iv++) {
      for (const row of disp.rows) {
        const rPos = toXY(rV, row.u0 + iu, row.v0 + iv);
        const cPos = toXY(cV, row.u0 + row.du + iu, row.v0 + row.dv + iv);
        const rx = rPos[0] - rCen[0], ry = rPos[1] - rCen[1];
        const cx = cPos[0] - cCen[0], cy = cPos[1] - cCen[1];
        superAtoms.push({
          ...row,
          rx, ry, cx, cy,
          dXY_x: cx - rx,
          dXY_y: cy - ry,
          dXY: Math.hypot(cx - rx, cy - ry),
          isCentral: (iu === 0 && iv === 0)
        });
      }
    }
  }

  // 3. Draw Strained Covalent Bonds across 2x2 supercell
  const dMin = activeCase.crys?.minBondA || 2.4;
  const bondCut = Math.min(3.35, dMin * 1.24);
  ctx.strokeStyle = "#94a3b8";
  ctx.lineWidth = 2.0;
  for (let i = 0; i < superAtoms.length; i++) {
    const a = superAtoms[i];
    for (let j = i + 1; j < superAtoms.length; j++) {
      const b = superAtoms[j];
      const d3 = Math.hypot(a.cx - b.cx, a.cy - b.cy, a.z1 - b.z1);
      if (d3 > 0.7 && d3 <= bondCut) {
        ctx.beginPath();
        ctx.moveTo(px(a.cx), py(a.cy));
        ctx.lineTo(px(b.cx), py(b.cy));
        ctx.stroke();
      }
    }
  }

  // 4. Draw 0% Reference Ghost Atoms (dashed pale rings)
  for (const a of superAtoms) {
    const rAtom = Math.max(5.2, Math.min(9.5, _stnElementStyle(a.element).r * 0.85));
    ctx.beginPath();
    ctx.arc(px(a.rx), py(a.ry), rAtom, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(148,163,184,0.16)";
    ctx.fill();
    ctx.strokeStyle = "rgba(100,116,139,0.72)";
    ctx.lineWidth = 1.15;
    ctx.setLineDash([2.5, 2]);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // 5. Draw Strained 3D-shaded CPK Atoms sorted bottom-to-top (z1 ascending)
  // If two atoms overlap in XY (like S directly above Se in 1H-MoSSe), give the lower atom a slightly larger halo ring so both are unmistakable!
  const sortedAtoms = superAtoms.slice().sort((a, b) => a.z1 - b.z1);
  const xyBuckets = new Map();
  for (const a of sortedAtoms) {
    const k = `${Math.round(a.cx * 4)}_${Math.round(a.cy * 4)}`;
    xyBuckets.set(k, (xyBuckets.get(k) || 0) + 1);
  }
  const xySeen = new Map();
  for (const a of sortedAtoms) {
    const k = `${Math.round(a.cx * 4)}_${Math.round(a.cy * 4)}`;
    const totStack = xyBuckets.get(k) || 1;
    const rank = xySeen.get(k) || 0;
    xySeen.set(k, rank + 1);
    const baseR = Math.max(6.2, Math.min(10.5, _stnElementStyle(a.element).r * (superAtoms.length > 24 ? 0.72 : 0.92)));
    const drawR = totStack > 1 ? (rank === 0 ? baseR + 2.6 : baseR - 1.2) : baseR;
    const showLbl = (rank === totStack - 1) && superAtoms.length <= 28;
    _stnDrawShadedAtom(ctx, px(a.cx), py(a.cy), drawR, a.element, showLbl ? a.element : "", 1.0);
  }

  // 6. Draw Magnified Atomic Displacement Vectors Δr_xy (crimson arrows from 0% ghost -> strained)
  const maxDxy = Math.max(0, ...superAtoms.map(a => a.dXY));
  let magFactor = 1;
  if (maxDxy > 0.002) {
    const targetPx = 22;
    const rawMag = targetPx / Math.max(1e-4, maxDxy * scale);
    const niceMags = [1, 2, 3, 4, 5, 6, 8, 10, 12];
    magFactor = niceMags.reduce((best, m) => Math.abs(m - rawMag) < Math.abs(best - rawMag) ? m : best, 1);
    // Avoid overlapping duplicate arrows for vertically stacked atoms
    const drawnArrKeys = new Set();
    for (const a of superAtoms) {
      if (a.dXY < 0.0015) continue;
      const ak = `${Math.round(a.rx * 4)}_${Math.round(a.ry * 4)}`;
      if (drawnArrKeys.has(ak)) continue;
      drawnArrKeys.add(ak);
      const sx0 = px(a.rx), sy0 = py(a.ry);
      const sx1 = px(a.rx + a.dXY_x * magFactor), sy1 = py(a.ry + a.dXY_y * magFactor);
      _stnDrawArrowHead(ctx, sx0, sy0, sx1, sy1, "#dc2626", 1.9, 6.5);
    }
  }

  // 7. External Strain Force Arrows around supercell boundary
  _stnDrawExternalStrainArrowsTop(ctx, box, sum.mode, epsPct);

  // 8. Top-Left Vector Magnification Pill
  ctx.font = "700 9.5px 'Inter', sans-serif";
  if (maxDxy > 0.002) {
    const pTxt = `Δr arrows ×${magFactor} (max ${_stnFmt(disp.maxDispA, 3)} Å)`;
    const pw2 = ctx.measureText(pTxt).width + 12;
    ctx.fillStyle = "rgba(254,242,242,0.94)";
    ctx.strokeStyle = "rgba(220,38,38,0.55)";
    ctx.lineWidth = 1;
    ctx.fillRect(x + 8, y + 7, pw2, 18);
    ctx.strokeRect(x + 8, y + 7, pw2, 18);
    ctx.fillStyle = "#b91c1c";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(pTxt, x + 14, y + 16);
  }

  // 9. Bottom-Left Adaptive Scale Bar (stays clean 36–96px across any zoom level!) & Bottom-Right Species Legend
  const niceBars = [0.2, 0.5, 1, 2, 4, 6, 10];
  const barA = niceBars.reduce((best, b) => Math.abs(b * scale - 62) < Math.abs(best * scale - 62) ? b : best, 2);
  const barPx = barA * scale;
  const bx = x + 12, by = y + h - 14;
  ctx.strokeStyle = "#0f172a";
  ctx.lineWidth = 2.2;
  ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx + barPx, by); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(bx, by - 3); ctx.lineTo(bx, by + 3); ctx.moveTo(bx + barPx, by - 3); ctx.lineTo(bx + barPx, by + 3); ctx.stroke();
  ctx.fillStyle = "#0f172a";
  ctx.font = "700 9.5px 'Inter', sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "bottom";
  ctx.fillText(`${barA} Å`, bx + barPx * 0.5, by - 3);

  const uniqEls = [...new Set(disp.rows.map(r => r.element))].slice(0, 5);
  let lx = x + w - 10;
  ctx.textBaseline = "middle";
  ctx.font = "700 9.5px 'Inter', sans-serif";
  // Dashed 0% ref swatch on far right
  const refLbl = "0% Ref";
  lx -= ctx.measureText(refLbl).width;
  ctx.fillStyle = "#475569";
  ctx.textAlign = "left";
  ctx.fillText(refLbl, lx, y + h - 14);
  lx -= 18;
  ctx.strokeStyle = "#64748b";
  ctx.lineWidth = 1.4;
  ctx.setLineDash([3, 2]);
  ctx.beginPath(); ctx.moveTo(lx, y + h - 14); ctx.lineTo(lx + 14, y + h - 14); ctx.stroke();
  ctx.setLineDash([]);
  lx -= 10;
  for (let i = uniqEls.length - 1; i >= 0; i--) {
    const el = uniqEls[i];
    const ew = ctx.measureText(el).width;
    lx -= ew;
    ctx.fillStyle = "#0f172a";
    ctx.fillText(el, lx, y + h - 14);
    lx -= 10;
    _stnDrawShadedAtom(ctx, lx, y + h - 14, 4.8, el, "", 1.0);
    lx -= 11;
  }

  ctx.restore();
  return g;
}

function _stnPanelAtomicSideView(ctx, box, activeCase, refCase, sum, st, panelTag) {
  const { x, y, w, h } = box;
  const ink = st.inkColor || "#000000";
  const fontFam = st.fontFamily || '"Times New Roman", Times, Georgia, serif';
  const epsPct = activeCase?.strainPct ?? 0;
  const title = `${panelTag} Side View (xz): Vertical Buckling Δz & Thickness h`;
  const g = { ...box, xLo: -1, xHi: 1, yLo: -1, yHi: 1, key: "atomic_side", label: "Side View (xz-plane, Å)" };

  ctx.save();
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = ink;
  ctx.lineWidth = Number(st.borderWidth) || 1.7;
  ctx.strokeRect(x, y, w, h);
  ctx.font = `${st.boldAxes ? "700" : "600"} ${Number(st.titleSize) || 14}px ${fontFam}`;
  ctx.fillStyle = ink;
  ctx.textAlign = "left";
  ctx.textBaseline = "bottom";
  _stnDrawSci(ctx, title, x, y - 7);
  ctx.restore();

  const disp = activeCase?.atomDisp;
  if (!disp || !disp.rows.length || !disp.curVectors) {
    _stnDrawNoData(ctx, g, "Requires atomic coordinates (*.castep / *.cell / *.cif)");
    return g;
  }

  const rV = disp.refVectors, cV = disp.curVectors;
  const a0Len = Math.hypot(rV[0][0], rV[0][1]) || 3.2;
  const nTileX = a0Len < 5.5 ? 3 : 2;
  const xHalfSpan = (nTileX * 0.5);
  const toXYZ = (vec, u, v, zCart) => [
    u * vec[0][0] + v * vec[1][0],
    u * vec[0][1] + v * vec[1][1],
    zCart
  ];
  const rMidX = xHalfSpan * rV[0][0] + 0.5 * rV[1][0];
  const cMidX = xHalfSpan * cV[0][0] + 0.5 * cV[1][0];

  const sideAtoms = [];
  for (let iu = 0; iu < nTileX; iu++) {
    for (const row of disp.rows) {
      const rp = toXYZ(rV, row.u0 + iu, row.v0, row.z0);
      const cp = toXYZ(cV, row.u0 + row.du + iu, row.v0 + row.dv, row.z1);
      sideAtoms.push({
        ...row,
        rx: rp[0] - rMidX, ry: rp[1], rz: rp[2],
        cx: cp[0] - cMidX, cy: cp[1], cz: cp[2],
        tile: iu
      });
    }
  }

  const allX = [...sideAtoms.map(a => a.rx), ...sideAtoms.map(a => a.cx)];
  const allZ = [...sideAtoms.map(a => a.rz), ...sideAtoms.map(a => a.cz)];
  const minX = Math.min(...allX), maxX = Math.max(...allX);
  const minZ = Math.min(...allZ), maxZ = Math.max(...allZ);
  const spanX = Math.max(3.5, maxX - minX);
  const spanZ = Math.max(2.6, maxZ - minZ);

  // Reserve clean right margin for thickness caliper h0 -> h(ε), left margin for strain arrows (clear of left-most atom!)
  const padL = 56, padR = 114, padT = 50, padB = 46;
  const scaleX = (w - padL - padR) / spanX;
  const scaleZ = (h - padT - padB) / spanZ;
  const scale0 = Math.min(scaleX, scaleZ * 0.92);
  const midX = 0.5 * (minX + maxX), midZ = 0.5 * (minZ + maxZ);
  const ox = x + padL + (w - padL - padR) * 0.5;
  const oy = y + padT + (h - padT - padB) * 0.5;

  g.xLo = midX - (ox - x) / scale0;
  g.xHi = midX + (x + w - ox) / scale0;
  g.yLo = midZ - (y + h - oy) / scale0;
  g.yHi = midZ + (oy - y) / scale0;
  _stnApplyActiveVp(g, { preserveAspect: true });

  const scale = w / Math.max(1e-6, g.xHi - g.xLo);
  const px = (wx) => x + ((wx - g.xLo) / Math.max(1e-6, g.xHi - g.xLo)) * w;
  const pz = (wz) => y + h - ((wz - g.yLo) / Math.max(1e-6, g.yHi - g.yLo)) * h;

  ctx.save();
  ctx.beginPath();
  ctx.rect(x + 1, y + 1, w - 2, h - 2);
  ctx.clip();

  // 1. Horizontal 0% Reference Top/Bottom Atomic Planes (dashed slate)
  const rTopZ = Math.max(...disp.rows.map(r => r.z0));
  const rBotZ = Math.min(...disp.rows.map(r => r.z0));
  const cTopZ = Math.max(...disp.rows.map(r => r.z1));
  const cBotZ = Math.min(...disp.rows.map(r => r.z1));
  const slabLeftPx = px(minX) - 14, slabRightPx = px(maxX) + 14;

  ctx.strokeStyle = "rgba(148,163,184,0.75)";
  ctx.lineWidth = 1.2;
  ctx.setLineDash([4, 3]);
  ctx.beginPath();
  ctx.moveTo(slabLeftPx, pz(rTopZ)); ctx.lineTo(slabRightPx + 18, pz(rTopZ));
  ctx.moveTo(slabLeftPx, pz(rBotZ)); ctx.lineTo(slabRightPx + 18, pz(rBotZ));
  ctx.stroke();
  ctx.setLineDash([]);

  // 2. Strained Covalent Bonds in Side Projection
  const dMin = activeCase.crys?.minBondA || 2.4;
  const bondCut = Math.min(3.35, dMin * 1.24);
  ctx.strokeStyle = "#94a3b8";
  ctx.lineWidth = 2.4;
  for (let i = 0; i < sideAtoms.length; i++) {
    const a = sideAtoms[i];
    for (let j = i + 1; j < sideAtoms.length; j++) {
      const b = sideAtoms[j];
      const d3 = Math.hypot(a.cx - b.cx, a.cy - b.cy, a.cz - b.cz);
      if (d3 > 0.7 && d3 <= bondCut) {
        ctx.beginPath();
        ctx.moveTo(px(a.cx), pz(a.cz));
        ctx.lineTo(px(b.cx), pz(b.cz));
        ctx.stroke();
      }
    }
  }

  // 3. Draw 0% Reference Ghost Atoms
  for (const a of sideAtoms) {
    const rAtom = Math.max(5.5, Math.min(9.5, _stnElementStyle(a.element).r * 0.85));
    ctx.beginPath();
    ctx.arc(px(a.rx), pz(a.rz), rAtom, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(148,163,184,0.16)";
    ctx.fill();
    ctx.strokeStyle = "rgba(100,116,139,0.75)";
    ctx.lineWidth = 1.15;
    ctx.setLineDash([2.5, 2]);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // 4. Draw Strained CPK Atoms (sorted back-to-front by cy)
  const sortedSide = sideAtoms.slice().sort((a, b) => a.cy - b.cy);
  for (const a of sortedSide) {
    const rAtom = Math.max(6.8, Math.min(11.2, _stnElementStyle(a.element).r * (sideAtoms.length > 24 ? 0.76 : 0.96)));
    _stnDrawShadedAtom(ctx, px(a.cx), pz(a.cz), rAtom, a.element, sideAtoms.length <= 24 ? a.element : "", 1.0);
  }

  // 5. Magnified Vertical Buckling Arrows Δz (crimson) on central tile
  const maxDz = disp.maxDzAbs || 0;
  let zMag = 1;
  if (maxDz > 0.0015) {
    const targetPx = 22;
    const rawMag = targetPx / Math.max(1e-4, maxDz * scale);
    const niceMags = [1, 2, 3, 4, 5, 6, 8, 10, 15, 20];
    zMag = niceMags.reduce((best, m) => Math.abs(m - rawMag) < Math.abs(best - rawMag) ? m : best, 1);
    const midTile = Math.floor(nTileX / 2);
    for (const a of sideAtoms) {
      if (a.tile !== midTile || Math.abs(a.dz) < 0.001) continue;
      const ax = px(a.cx);
      const y0 = pz(a.rz);
      const y1 = pz(a.rz + a.dz * zMag);
      _stnDrawArrowHead(ctx, ax, y0, ax, y1, "#dc2626", 2.1, 7);
    }
  }

  // 6. Scientific Thickness Caliper on Right Side: h0 (dashed) vs h(ε) (solid bold)
  const calX = slabRightPx + 18;
  const topY = pz(cTopZ), botY = pz(cBotZ);
  if (Math.abs(botY - topY) > 10) {
    ctx.strokeStyle = "#0f766e";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(slabRightPx + 4, topY); ctx.lineTo(calX + 6, topY);
    ctx.moveTo(slabRightPx + 4, botY); ctx.lineTo(calX + 6, botY);
    ctx.stroke();
    _stnDrawArrowHead(ctx, calX, (topY + botY) * 0.5, calX, topY, "#0f766e", 1.7, 6.5);
    _stnDrawArrowHead(ctx, calX, (topY + botY) * 0.5, calX, botY, "#0f766e", 1.7, 6.5);

    ctx.fillStyle = "#0f172a";
    ctx.font = "700 10px 'Inter', sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "bottom";
    ctx.fillText(`h = ${_stnFmt(disp.h1, 3)} Å`, calX + 9, (topY + botY) * 0.5 - 1);
    ctx.font = "600 9.5px 'Inter', sans-serif";
    ctx.fillStyle = Number.isFinite(disp.deltaThicknessA) && disp.deltaThicknessA < -0.0005 ? "#2563eb" : (disp.deltaThicknessA > 0.0005 ? "#ea580c" : "#64748b");
    ctx.textBaseline = "top";
    const dhStr = Number.isFinite(disp.deltaThicknessA)
      ? `Δh = ${_stnFmtSigned(disp.deltaThicknessA, 3)} Å`
      : "0% Ref";
    ctx.fillText(dhStr, calX + 9, (topY + botY) * 0.5 + 2);
    if (Number.isFinite(disp.deltaThicknessPct) && Math.abs(disp.deltaThicknessPct) > 0.01) {
      ctx.fillText(`(${_stnFmtSigned(disp.deltaThicknessPct, 2)}%)`, calX + 9, (topY + botY) * 0.5 + 14);
    }
  }

  // 7. Side-View External Strain Arrows (In-Plane vs Out-of-Plane Poisson response!)
  if (Math.abs(epsPct) >= 0.05) {
    const tensile = epsPct > 0;
    const priCol = tensile ? "#ea580c" : "#2563eb";
    const poiCol = "#0d9488";
    const midSlabY = oy;
    if (sum.mode === "vertical_z" || sum.mode === "hydrostatic") {
      // Primary vertical arrows above & below slab
      const ty0 = y + 34, ty1 = y + 12, by0 = y + h - 34, by1 = y + h - 12;
      if (tensile) {
        _stnDrawArrowHead(ctx, ox, ty0, ox, ty1, priCol, 2.4, 8);
        _stnDrawArrowHead(ctx, ox, by0, ox, by1, priCol, 2.4, 8);
      } else {
        _stnDrawArrowHead(ctx, ox, ty1, ox, ty0, priCol, 2.4, 8);
        _stnDrawArrowHead(ctx, ox, by1, ox, by0, priCol, 2.4, 8);
      }
      ctx.fillStyle = priCol;
      ctx.font = "700 9.5px 'Inter', sans-serif";
      ctx.textAlign = "left"; ctx.textBaseline = "middle";
      ctx.fillText("εzz", ox + 8, y + 22);
    } else if (sum.mode !== "shear_xy") {
      // In-plane pull/push arrows on left side + Poisson vertical thinning/thickening arrows top & bottom!
      const lx0 = x + 32, lx1 = x + 10;
      if (tensile) _stnDrawArrowHead(ctx, lx0, midSlabY, lx1, midSlabY, priCol, 2.4, 8);
      else _stnDrawArrowHead(ctx, lx1, midSlabY, lx0, midSlabY, priCol, 2.4, 8);
      ctx.fillStyle = priCol;
      ctx.font = "700 9.5px 'Inter', sans-serif";
      ctx.textAlign = "center"; ctx.textBaseline = "bottom";
      ctx.fillText("ε∥", x + 21, midSlabY - 6);

      // Vertical Poisson response arrows (inward thinning under tension, outward thickening under compression)
      const thins = (disp.deltaThicknessA ?? -epsPct) < 0;
      const tyOut = y + 12, tyIn = y + 32;
      const byOut = y + h - 14, byIn = y + h - 34;
      if (thins) {
        _stnDrawArrowHead(ctx, ox, tyOut, ox, tyIn, poiCol, 2.1, 7);
        _stnDrawArrowHead(ctx, ox, byOut, ox, byIn, poiCol, 2.1, 7);
      } else {
        _stnDrawArrowHead(ctx, ox, tyIn, ox, tyOut, poiCol, 2.1, 7);
        _stnDrawArrowHead(ctx, ox, byIn, ox, byOut, poiCol, 2.1, 7);
      }
      ctx.fillStyle = poiCol;
      ctx.textAlign = "left"; ctx.textBaseline = "middle";
      ctx.fillText(thins ? "Poisson thin" : "Poisson thick", ox + 8, y + 21);
    }
  }

  // 8. Top-Left Δz Arrow Scale Pill
  ctx.font = "700 9.5px 'Inter', sans-serif";
  if (maxDz > 0.0015) {
    const pTxt = `Δz arrows ×${zMag} (max ${_stnFmtSigned(disp.maxDzSigned, 3)} Å)`;
    const pw2 = ctx.measureText(pTxt).width + 12;
    ctx.fillStyle = "rgba(254,242,242,0.94)";
    ctx.strokeStyle = "rgba(220,38,38,0.55)";
    ctx.lineWidth = 1;
    ctx.fillRect(x + 8, y + 7, pw2, 18);
    ctx.strokeRect(x + 8, y + 7, pw2, 18);
    ctx.fillStyle = "#b91c1c";
    ctx.textAlign = "left"; ctx.textBaseline = "middle";
    ctx.fillText(pTxt, x + 14, y + 16);
  }

  // Bottom coordinate axes triad (x ->, z ^)
  const tx = x + 14, ty = y + h - 12;
  _stnDrawArrowHead(ctx, tx, ty, tx + 22, ty, "#334155", 1.5, 5.5);
  _stnDrawArrowHead(ctx, tx, ty, tx, ty - 22, "#334155", 1.5, 5.5);
  ctx.fillStyle = "#334155";
  ctx.font = "700 9.5px 'Inter', sans-serif";
  ctx.textAlign = "left"; ctx.textBaseline = "middle";
  ctx.fillText("x", tx + 25, ty);
  ctx.textAlign = "center"; ctx.textBaseline = "bottom";
  ctx.fillText("z", tx, ty - 24);

  ctx.restore();
  return g;
}

function _stnPanelAtomicDeltaZ(ctx, box, cases, activeCase, sum, st, panelTag) {
  const pts = cases.filter(c => c.atomDisp && c.atomDisp.rows.length);
  const [xLo, xHi] = _stnPadRange(cases.map(c => c.strainPct), 2, 0.08);
  const pal = typeof getPostDataColorPalette === "function" ? getPostDataColorPalette() : ["#1d4ed8", "#dc2626", "#059669", "#d97706", "#7c3aed", "#0891b2"];

  // Group atoms cleanly by (species + equilibrium z-plane within 0.15 Å) if > 6 atoms so supercells stay crisp & uncluttered!
  const refRows = pts[0]?.atomDisp?.rows || [];
  let seriesDefs = [];
  if (refRows.length <= 6) {
    seriesDefs = refRows.map((r, idx) => ({
      name: `${r.label} (z₀=${_stnFmtSigned(r.z0, 2)} Å)`,
      shortName: r.label,
      indices: [idx]
    }));
  } else {
    const groups = [];
    for (let i = 0; i < refRows.length; i++) {
      const r = refRows[i];
      let gMatch = groups.find(gr => gr.el === r.element && Math.abs(gr.zRef - r.z0) < 0.18);
      if (!gMatch) {
        gMatch = { el: r.element, zRef: r.z0, indices: [] };
        groups.push(gMatch);
      }
      gMatch.indices.push(i);
    }
    groups.sort((a, b) => b.zRef - a.zRef);
    seriesDefs = groups.slice(0, 6).map(gr => ({
      name: `${gr.el} layer (z₀=${_stnFmtSigned(gr.zRef, 2)} Å)`,
      shortName: `${gr.el} (${gr.zRef > 0.2 ? "top" : (gr.zRef < -0.2 ? "bot" : "mid")})`,
      indices: gr.indices
    }));
  }

  const allY = [];
  const curves = seriesDefs.map((sd, sIdx) => {
    const ys = pts.map(c => {
      const vals = sd.indices.map(i => c.atomDisp.rows[i]?.dz).filter(Number.isFinite);
      if (!vals.length) return NaN;
      const m = vals.reduce((a, b) => a + b, 0) / vals.length;
      allY.push(m);
      return m;
    });
    return { ...sd, ys, color: pal[sIdx % pal.length] };
  });

  const [yLo, yHi] = allY.length ? _stnPadRange(allY, 0.04, 0.18) : [-0.1, 0.1];
  const g = { ...box, xLo, xHi, yLo, yHi, key: "atom_dz", label: "Atomic Shift Δz (Å)" };
  _stnDrawPanelBox(ctx, g, sum.modeMeta.axisLabel, "Out-of-Plane Shift Δz_{i} (Å)", `${panelTag} Per-Atom Vertical Shift Δz_{i}(ε)`, st, { zeroX: true, zeroY: true });
  if (!pts.length || !curves.length) {
    _stnDrawNoData(ctx, g, "Requires atomic coordinates across ≥2 strains");
    return g;
  }

  // Active strain vertical highlight line
  if (activeCase && Number.isFinite(activeCase.strainPct)) {
    const pxAct = g.x + ((activeCase.strainPct - g.xLo) / (g.xHi - g.xLo || 1)) * g.w;
    if (pxAct > g.x + 2 && pxAct < g.x + g.w - 2) {
      ctx.save();
      ctx.strokeStyle = "rgba(217,119,6,0.65)";
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 3]);
      ctx.beginPath(); ctx.moveTo(pxAct, g.y); ctx.lineTo(pxAct, g.y + g.h); ctx.stroke();
      ctx.restore();
    }
  }

  const shapes = ["circle", "square", "triangle", "diamond"];
  const xs = pts.map(c => c.strainPct);
  const leg = [];
  curves.forEach((cv, idx) => {
    _stnDrawCurve(ctx, g, xs, cv.ys, cv.color, { lineWidth: st.lineWidth || 2.0, markers: true, shape: shapes[idx % shapes.length], radius: 4.0 });
    leg.push({ color: cv.color, label: cv.shortName });
  });
  _stnDrawLegend(ctx, g, leg, "tr");
  return g;
}

function _stnPanelPairBonds(ctx, box, cases, activeCase, sum, st, panelTag) {
  const pts = cases.filter(c => c.crys && c.crys.pairBonds && Object.keys(c.crys.pairBonds).length);
  const [xLo, xHi] = _stnPadRange(cases.map(c => c.strainPct), 2, 0.08);
  const pal = typeof getPostDataColorPalette === "function" ? getPostDataColorPalette() : ["#1d4ed8", "#dc2626", "#059669", "#d97706", "#7c3aed"];

  const pairKeys = [...new Set(pts.flatMap(c => Object.keys(c.crys.pairBonds)))].slice(0, 5);
  const allY = [];
  const curves = pairKeys.map((pk, idx) => {
    const ys = pts.map(c => {
      const v = c.crys.pairBonds[pk];
      if (Number.isFinite(v)) allY.push(v);
      return Number.isFinite(v) ? v : NaN;
    });
    return { key: pk, ys, color: pal[idx % pal.length] };
  });

  const [yLo, yHi] = allY.length ? _stnPadRange(allY, 0.08, 0.18) : [2.0, 2.8];
  const g = { ...box, xLo, xHi, yLo, yHi, key: "pair_bonds", label: "Bond Length d_ij (Å)" };
  _stnDrawPanelBox(ctx, g, sum.modeMeta.axisLabel, "Covalent Bond Length d_{ij} (Å)", `${panelTag} Species-Pair Bonds d_{ij}(ε) & Bond Angle`, st, { zeroX: true });
  if (!pts.length || !curves.length) {
    _stnDrawNoData(ctx, g, "Requires relaxed atomic coordinates (*.castep / *.cell)");
    return g;
  }

  // Active strain vertical highlight line
  if (activeCase && Number.isFinite(activeCase.strainPct)) {
    const pxAct = g.x + ((activeCase.strainPct - g.xLo) / (g.xHi - g.xLo || 1)) * g.w;
    if (pxAct > g.x + 2 && pxAct < g.x + g.w - 2) {
      ctx.save();
      ctx.strokeStyle = "rgba(217,119,6,0.65)";
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 3]);
      ctx.beginPath(); ctx.moveTo(pxAct, g.y); ctx.lineTo(pxAct, g.y + g.h); ctx.stroke();
      ctx.restore();
    }
  }

  const shapes = ["circle", "square", "diamond", "triangle"];
  const xs = pts.map(c => c.strainPct);
  const leg = [];
  curves.forEach((cv, idx) => {
    _stnDrawCurve(ctx, g, xs, cv.ys, cv.color, { lineWidth: st.lineWidth || 2.1, markers: true, shape: shapes[idx % shapes.length], radius: 4.2 });
    const actV = activeCase?.crys?.pairBonds?.[cv.key];
    leg.push({ color: cv.color, label: `${cv.key.replace("-", "–")}${Number.isFinite(actV) ? `: ${_stnFmt(actV, 3)} Å` : ""}` });
  });
  if (Number.isFinite(activeCase?.crys?.meanAngleDeg)) {
    leg.push({ color: "#64748b", dash: [3, 3], label: `Mean ∠θ = ${_stnFmt(activeCase.crys.meanAngleDeg, 1)}°` });
  }
  _stnDrawLegend(ctx, g, leg, "tl");
  return g;
}

// ---------------- Sub-Panel Exact Table Builder (Right-Click Copy Data TSV) & Zoom Helpers ----------------

function _stnBuildSubPanelTable(panelKey, cases, activeCase, sum) {
  const fv = (v, d = 4) => Number.isFinite(v) ? Number(v.toFixed(d)) : "";
  const S = window.STRAIN_ANALYZER_STATE;
  if (panelKey === "energy") {
    return {
      title: "Strain Energy ΔE(ε)",
      headers: ["Strain (%)", "dE (meV/atom)", "dE (eV)", "E_tot (eV)"],
      rows: cases.map(c => [fv(c.strainPct, 3), fv(c.derived?.dE_meV_atom, 3), fv(c.derived?.dE_eV, 6), fv(c.thermo?.totalEnergyEv, 6)])
    };
  }
  if (panelKey === "stress") {
    return {
      title: "Stress-Strain Curve σ(ε)",
      headers: ["Strain (%)", "Stress_CASTEP_2D (N/m)", "Stress_dEdEps_2D (N/m)", "Stress_Eff3D (GPa)"],
      rows: cases.map(c => [fv(c.strainPct, 3), fv(c.derived?.stress2D_Nm, 3), fv(c.derived?.stressNum2D_Nm, 3), fv(c.derived?.stressEff3D_Gpa, 3)])
    };
  }
  if (panelKey === "bandgap") {
    return {
      title: "Band Gap Eg(ε)",
      headers: ["Strain (%)", "Eg_Fundamental (eV)", "Eg_Direct (eV)", "Gap_Type"],
      rows: cases.filter(c => c.bandAnalysis).map(c => [fv(c.strainPct, 3), fv(c.bandAnalysis.indirectGap, 4), fv(c.bandAnalysis.directGap, 4), c.bandAnalysis.gapType])
    };
  }
  if (panelKey === "edges") {
    return {
      title: "VBM & CBM Band Edges",
      headers: ["Strain (%)", "VBM_relEF (eV)", "CBM_relEF (eV)", "VBM_abs (eV)", "CBM_abs (eV)"],
      rows: cases.filter(c => c.bandAnalysis).map(c => [fv(c.strainPct, 3), fv(c.bandAnalysis.vbmRelEf, 4), fv(c.bandAnalysis.cbmRelEf, 4), fv(c.bandAnalysis.vbmEv, 4), fv(c.bandAnalysis.cbmEv, 4)])
    };
  }
  if (panelKey === "spingap" || panelKey === "effmass") {
    const bPts = cases.filter(c => c.bandAnalysis);
    if (panelKey === "spingap") {
      return {
        title: "Spin-Resolved Band Gaps",
        headers: ["Strain (%)", "Eg_Up (eV)", "Eg_Down (eV)"],
        rows: bPts.map(c => [fv(c.strainPct, 3), fv(c.bandAnalysis.gapUpEv, 4), fv(c.bandAnalysis.gapDnEv, 4)])
      };
    }
    return {
      title: "Effective Masses m*/m0",
      headers: ["Strain (%)", "m_hole (m0)", "m_elec (m0)"],
      rows: bPts.map(c => [fv(c.strainPct, 3), fv(c.bandAnalysis.mHole, 3), fv(c.bandAnalysis.mElec, 3)])
    };
  }
  if (panelKey === "bandstr") {
    const prev = activeCase?.bandAnalysis?.preview;
    if (!prev || !prev.bands?.length) return null;
    const headers = ["k_dist (1/A)", ...prev.bands.map((b, i) => `Band_${b.bandIdx + 1}_s${b.spin + 1} (eV)`)];
    const rows = prev.kDist.map((kd, ki) => [fv(kd, 5), ...prev.bands.map(b => fv(b.e[ki], 4))]);
    return { title: `Active Band Structure (${activeCase.name})`, headers, rows };
  }
  if (panelKey === "poisson" || panelKey === "lattice") {
    return {
      title: "Lattice & Poisson Response",
      headers: ["Strain (%)", "a (A)", "b (A)", "gamma (deg)", "eps_x (%)", "eps_y (%)", "eps_z (%)"],
      rows: cases.map(c => [fv(c.strainPct, 3), fv(c.crys?.a, 4), fv(c.crys?.b, 4), fv(c.crys?.gamma, 3), fv(c.derived?.epsX_pct, 3), fv(c.derived?.epsY_pct, 3), fv(c.derived?.epsZ_pct, 3)])
    };
  }
  if (panelKey === "bonds") {
    return {
      title: "Thickness & Bond Lengths",
      headers: ["Strain (%)", "Thickness_h (A)", "Mean_Bond (A)", "Min_Bond (A)"],
      rows: cases.map(c => [fv(c.strainPct, 3), fv(c.crys?.thicknessA, 4), fv(c.crys?.meanBondA, 4), fv(c.crys?.minBondA, 4)])
    };
  }
  if (panelKey === "splitting") {
    return {
      title: "Spin / SOC Band Splitting",
      headers: ["Strain (%)", "Split_VBM (meV)", "Split_CBM (meV)"],
      rows: cases.filter(c => c.bandAnalysis).map(c => [fv(c.strainPct, 3), fv(c.bandAnalysis.splitVbmMev, 2), fv(c.bandAnalysis.splitCbmMev, 2)])
    };
  }
  if (panelKey === "valley" || panelKey === "rashba") {
    return {
      title: "Valley Splitting & Rashba Coupling",
      headers: ["Strain (%)", "Valley_VBM (meV)", "Valley_CBM (meV)", "Rashba_alpha (eV*A)"],
      rows: cases.filter(c => c.bandAnalysis).map(c => [fv(c.strainPct, 3), fv(c.bandAnalysis.valleyVbmMev, 2), fv(c.bandAnalysis.valleyCbmMev, 2), fv(c.bandAnalysis.rashbaAlphaEvA, 4)])
    };
  }
  if (panelKey === "mag") {
    return {
      title: "Magnetic Moment M(ε)",
      headers: ["Strain (%)", "Net_Mag (muB/cell)", "Max_Atom_Spin (muB)"],
      rows: cases.map(c => [fv(c.strainPct, 3), fv(c.thermo?.netSpinMag, 4), fv(c.thermo?.maxAtomSpin, 4)])
    };
  }
  if (panelKey === "highsym") {
    const keys = ["Γ", "K", "M", "K′"].filter(k => cases.some(c => c.bandAnalysis?.hsMap?.[k]));
    const headers = ["Strain (%)", ...keys.flatMap(k => [`${k}_VBM (eV)`, `${k}_CBM (eV)`])];
    const rows = cases.filter(c => c.bandAnalysis).map(c => [
      fv(c.strainPct, 3),
      ...keys.flatMap(k => [fv(c.bandAnalysis.hsMap?.[k]?.vbmRel, 4), fv(c.bandAnalysis.hsMap?.[k]?.cbmRel, 4)])
    ]);
    return { title: "High-Symmetry Band Edges", headers, rows };
  }
  if (panelKey.startsWith("opt_")) {
    const qty = panelKey.slice(4);
    const meta = _stnQtyMeta(qty);
    const scale = meta.scale || 1;
    const oPts = cases.filter(c => c.opticsComputed && Array.isArray(c.opticsComputed[qty]));
    if (!oPts.length) return null;
    const hw = oPts[0].opticsComputed.hw;
    return {
      title: `${meta.label} Across Strains`,
      headers: ["Photon_Energy (eV)", ...oPts.map(c => `${qty}_${_stnFmtSigned(c.strainPct, 1)}pct`)],
      rows: hw.map((E, i) => [fv(E, 4), ...oPts.map(c => fv((c.opticsComputed[qty][i] ?? NaN) * scale, 4))])
    };
  }
  if (panelKey === "optshift") {
    return {
      title: "Optical Absorption Edge Shift",
      headers: ["Strain (%)", "E_opt_Onset (eV)", "E_Peak_eps2 (eV)"],
      rows: cases.filter(c => c.opticsComputed).map(c => [fv(c.strainPct, 3), fv(c.opticsComputed.eOptOnset, 3), fv(c.opticsComputed.ePeakEps2, 3)])
    };
  }
  if (panelKey === "staticopt") {
    return {
      title: "Static Dielectric ε1(0) & n(0)",
      headers: ["Strain (%)", "eps1(0)", "n(0)"],
      rows: cases.filter(c => c.opticsComputed).map(c => [fv(c.strainPct, 3), fv(c.opticsComputed.eps1Zero, 3), fv(c.opticsComputed.nZero, 3)])
    };
  }
  if (panelKey.startsWith("act_")) {
    const opt = activeCase?.opticsComputed;
    if (!opt || !opt.hw) return null;
    const pairMap = { eps1: ["eps1", "eps2"], alpha: ["alpha", null], n: ["n", "k"], reflectivity: ["reflectivity", "loss"] };
    const [qA, qB] = pairMap[panelKey.slice(4)] || [panelKey.slice(4), null];
    const mA = _stnQtyMeta(qA), mB = qB ? _stnQtyMeta(qB) : null;
    const sA = mA.scale || 1, sB = mB?.scale || 1;
    const headers = qB ? ["Photon_Energy (eV)", qA, qB] : ["Photon_Energy (eV)", qA];
    const rows = opt.hw.map((E, i) => qB
      ? [fv(E, 4), fv((opt[qA]?.[i] ?? NaN) * sA, 4), fv((opt[qB]?.[i] ?? NaN) * sB, 4)]
      : [fv(E, 4), fv((opt[qA]?.[i] ?? NaN) * sA, 4)]);
    return { title: `${activeCase.name} Optical Suite (${qA}${qB ? `, ${qB}` : ""})`, headers, rows };
  }
  if (panelKey === "atomic_top" || panelKey === "atomic_side") {
    const disp = activeCase?.atomDisp;
    if (!disp || !disp.rows.length) return null;
    return {
      title: `Atomic Displacements (${activeCase.name} vs 0% Ref)`,
      headers: ["Atom", "El", "u0", "v0", "w0", "u", "v", "w", "dx (A)", "dy (A)", "dz (A)", "|dr| (A)", "|dr_int| (A)"],
      rows: disp.rows.map(r => [r.label, r.element, fv(r.u0, 5), fv(r.v0, 5), fv(r.w0, 5), fv(r.u1, 5), fv(r.v1, 5), fv(r.w1, 5), fv(r.dx, 5), fv(r.dy, 5), fv(r.dz, 5), fv(r.dr, 5), fv(r.drInt, 5)])
    };
  }
  if (panelKey === "atom_dz") {
    const pts = cases.filter(c => c.atomDisp && c.atomDisp.rows.length);
    if (!pts.length) return null;
    const refRows = pts[0].atomDisp.rows;
    return {
      title: "Per-Atom Vertical Shift Δz(ε)",
      headers: ["Strain (%)", ...refRows.map(r => `${r.label}_dz (A)`)],
      rows: pts.map(c => [fv(c.strainPct, 3), ...refRows.map((_, i) => fv(c.atomDisp.rows[i]?.dz, 5))])
    };
  }
  if (panelKey === "pair_bonds") {
    const pts = cases.filter(c => c.crys?.pairBonds && Object.keys(c.crys.pairBonds).length);
    const pairKeys = [...new Set(pts.flatMap(c => Object.keys(c.crys.pairBonds)))];
    return {
      title: "Species-Pair Covalent Bond Lengths",
      headers: ["Strain (%)", ...pairKeys.map(k => `${k} (A)`), "Mean_Angle (deg)"],
      rows: pts.map(c => [fv(c.strainPct, 3), ...pairKeys.map(k => fv(c.crys.pairBonds[k], 4)), fv(c.crys.meanAngleDeg, 2)])
    };
  }
  const full = _stnBuildSummaryRows();
  return { title: "Strain Summary", headers: full.headers, rows: full.rows };
}

function _stnSyncZoomButtonState() {
  const btn = document.getElementById("stn-reset-zoom-btn");
  if (!btn || typeof PlotViewportEngine === "undefined") return;
  const S = window.STRAIN_ANALYZER_STATE;
  const viewKey = S.activeView || "summary_4panel";
  const anyZoomed = ["A", "B", "C", "D"].some(pk => PlotViewportEngine.isZoomed(PlotViewportEngine.getViewport("stn-main-canvas", viewKey, pk)));
  btn.classList.toggle("active", anyZoomed);
}

function stepStrainZoom(dir) {
  const S = window.STRAIN_ANALYZER_STATE;
  if (!S.cases.length || typeof PlotViewportEngine === "undefined") return;
  const viewKey = S.activeView || "summary_4panel";
  const factor = dir > 0 ? 0.78 : (1 / 0.78);
  for (const pk of ["A", "B", "C", "D"]) {
    const vp = PlotViewportEngine.getViewport("stn-main-canvas", viewKey, pk);
    const cx = 0.5 * (vp.x0 + vp.x1), cy = 0.5 * (vp.y0 + vp.y1);
    const sx = Math.max(0.03, Math.min(2.5, (vp.x1 - vp.x0) * factor));
    const sy = Math.max(0.03, Math.min(2.5, (vp.y1 - vp.y0) * factor));
    PlotViewportEngine.setViewport("stn-main-canvas", viewKey, pk, {
      x0: cx - 0.5 * sx, x1: cx + 0.5 * sx,
      y0: cy - 0.5 * sy, y1: cy + 0.5 * sy
    });
  }
  renderStrainCanvas();
}
window.stepStrainZoom = stepStrainZoom;

function resetStrainZoom(panelSlot = null) {
  const S = window.STRAIN_ANALYZER_STATE;
  if (typeof PlotViewportEngine === "undefined") return;
  const viewKey = S.activeView || "summary_4panel";
  const changed = PlotViewportEngine.reset("stn-main-canvas", viewKey, panelSlot);
  renderStrainCanvas();
  if (changed && typeof showToast === "function") {
    showToast("↺ Reset Strain Engineering zoom & pan to 100%.", "info");
  }
}
window.resetStrainZoom = resetStrainZoom;

// ---------------- Master Canvas Renderer ----------------

function renderStrainCanvas(targetCanvas = null, scaleOverride = null) {
  const S = window.STRAIN_ANALYZER_STATE;
  const canvas = targetCanvas || document.getElementById("stn-main-canvas");
  if (!canvas) return;
  const st = _stnGetPlotStyle();
  const W = 1040, H = 740;
  const dpr = scaleOverride || window._castepRenderDprOverride || (typeof getCastepCanvasDpr === "function" ? getCastepCanvasDpr(W, H) : Math.min(2.5, window.devicePixelRatio || 1.5));
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  canvas._logicalW = W;
  canvas._logicalH = H;
  if (!targetCanvas) {
    canvas.style.width = "100%";
    canvas.style.maxWidth = `${W}px`;
    canvas.style.height = "auto";
  }
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (typeof applyCrispCanvasQuality === "function") applyCrispCanvasQuality(ctx);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, W, H);

  const cases = S.cases.filter(c => c.enabled);
  const sum = S.summary || { mode: S.strainMode, modeMeta: STN_MODE_META[S.strainMode], transitions: [] };
  const activeCase = S.cases[S.activeCaseIdx] || cases[0] || null;

  if (!cases.length) {
    if (!targetCanvas && typeof syncCanvasEmptyOverlay === "function") {
      syncCanvasEmptyOverlay(canvas, {
        icon: "📏",
        title: "CASTEP Strain Engineering Multi-Property Studio",
        subtitle: "Upload strained CASTEP folders or click Load Demo to analyze biaxial, uniaxial, shear, vertical, and hydrostatic strain effects on E_g, energy, splitting, optics, and atomic shifts.",
        minHeight: 380
      });
    } else {
      ctx.fillStyle = "#2a1f18";
      ctx.font = "700 15px Inter, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("CASTEP Strain Engineering Studio — Upload strain folders or click Load Demo", W / 2, H / 2 - 14, Math.max(200, W - 40));
      ctx.font = "500 12.5px Inter, sans-serif";
      ctx.fillStyle = "#5c493c";
      ctx.fillText("Supports Biaxial, Uniaxial-X/Y, Shear, Vertical & Hydrostatic Strain (*.castep, *.bands, *.ome_bin, *.cell, *.xcd)", W / 2, H / 2 + 14, Math.max(200, W - 40));
    }
    S.panelGeoms = [];
    canvas._vpPanels = [];
    canvas._subPanelRects = [];
    _stnSyncZoomButtonState();
    return;
  } else if (!targetCanvas && typeof syncCanvasEmptyOverlay === "function") {
    syncCanvasEmptyOverlay(canvas, null);
  }

  // Crisp 2x2 publication grid geometry
  const padL = 72, padR = 24, padT = 36, padB = 56, gapX = 76, gapY = 74;
  const pw = Math.floor((W - padL - padR - gapX) / 2);
  const ph = Math.floor((H - padT - padB - gapY) / 2);
  const bA = { x: padL,            y: padT,            w: pw, h: ph };
  const bB = { x: padL + pw + gapX, y: padT,            w: pw, h: ph };
  const bC = { x: padL,            y: padT + ph + gapY, w: pw, h: ph };
  const bD = { x: padL + pw + gapX, y: padT + ph + gapY, w: pw, h: ph };

  const v = S.activeView || "summary_4panel";
  S._curRenderViewKey = v;
  const geoms = [];
  const runSlot = (slotKey, fn) => {
    S._curSlotKey = slotKey;
    const res = fn();
    if (res) res.slotKey = slotKey;
    return res;
  };

  if (v === "summary_4panel") {
    geoms.push(runSlot("A", () => _stnPanelEnergy(ctx, bA, cases, sum, st, "(a)")));
    geoms.push(runSlot("B", () => _stnPanelBandGap(ctx, bB, cases, sum, st, "(b)")));
    geoms.push(runSlot("C", () => _stnPanelSplitting(ctx, bC, cases, sum, st, "(c)")));
    geoms.push(runSlot("D", () => _stnPanelOpticsOverlay(ctx, bD, cases, S.spectrumQty || "alpha", sum, st, "(d)")));
  } else if (v === "gap_edges") {
    geoms.push(runSlot("A", () => _stnPanelBandGap(ctx, bA, cases, sum, st, "(a)")));
    geoms.push(runSlot("B", () => _stnPanelBandEdges(ctx, bB, cases, sum, st, "(b)")));
    geoms.push(runSlot("C", () => _stnPanelEffMassOrSpinGap(ctx, bC, cases, sum, st, "(c)")));
    geoms.push(runSlot("D", () => _stnPanelActiveBandStructure(ctx, bD, activeCase, st, "(d)")));
  } else if (v === "energy_mech") {
    geoms.push(runSlot("A", () => _stnPanelEnergy(ctx, bA, cases, sum, st, "(a)")));
    geoms.push(runSlot("B", () => _stnPanelStress(ctx, bB, cases, sum, st, "(b)")));
    geoms.push(runSlot("C", () => _stnPanelPoissonLattice(ctx, bC, cases, sum, st, "(c)")));
    geoms.push(runSlot("D", () => _stnPanelThicknessBonds(ctx, bD, cases, sum, st, "(d)")));
  } else if (v === "splitting_mag") {
    geoms.push(runSlot("A", () => _stnPanelSplitting(ctx, bA, cases, sum, st, "(a)")));
    geoms.push(runSlot("B", () => _stnPanelValleyRashba(ctx, bB, cases, sum, st, "(b)")));
    geoms.push(runSlot("C", () => _stnPanelMagnetism(ctx, bC, cases, sum, st, "(c)")));
    geoms.push(runSlot("D", () => _stnPanelHighSymK(ctx, bD, cases, sum, st, "(d)")));
  } else if (v === "optics_overlay") {
    const secondQty = S.spectrumQty === "eps2" ? "eps1" : "eps2";
    geoms.push(runSlot("A", () => _stnPanelOpticsOverlay(ctx, bA, cases, S.spectrumQty || "alpha", sum, st, "(a)")));
    geoms.push(runSlot("B", () => _stnPanelOpticsOverlay(ctx, bB, cases, secondQty, sum, st, "(b)")));
    geoms.push(runSlot("C", () => _stnPanelOpticsShift(ctx, bC, cases, sum, st, "(c)")));
    geoms.push(runSlot("D", () => _stnPanelStaticOptics(ctx, bD, cases, sum, st, "(d)")));
  } else if (v === "optics_active") {
    const tag = activeCase ? `(${_stnFmtSigned(activeCase.strainPct, 1)}%)` : "";
    geoms.push(runSlot("A", () => _stnPanelActiveOpticsPair(ctx, bA, activeCase, "eps1", "eps2", `(a) Dielectric ε_{1}, ε_{2} ${tag}`, "Dielectric Function ε(ω)", st)));
    geoms.push(runSlot("B", () => _stnPanelActiveOpticsPair(ctx, bB, activeCase, "alpha", null, `(b) Absorption α(ω) ${tag}`, "Absorption α (10^{4} cm^{-1})", st)));
    geoms.push(runSlot("C", () => _stnPanelActiveOpticsPair(ctx, bC, activeCase, "n", "k", `(c) Optical Constants n, k ${tag}`, "n(ω), k(ω)", st)));
    geoms.push(runSlot("D", () => _stnPanelActiveOpticsPair(ctx, bD, activeCase, "reflectivity", "loss", `(d) Reflectivity R & Loss L ${tag}`, "R (%) / L(ω)", st)));
  } else if (v === "atomic_shift") {
    const refCase = S.cases.find(c => c.id === S.refCaseId) || cases[0] || null;
    geoms.push(runSlot("A", () => _stnPanelAtomicTopView(ctx, bA, activeCase, refCase, sum, st, "(a)")));
    geoms.push(runSlot("B", () => _stnPanelAtomicSideView(ctx, bB, activeCase, refCase, sum, st, "(b)")));
    geoms.push(runSlot("C", () => _stnPanelAtomicDeltaZ(ctx, bC, cases, activeCase, sum, st, "(c)")));
    geoms.push(runSlot("D", () => _stnPanelPairBonds(ctx, bD, cases, activeCase, sum, st, "(d)")));
  }
  S._curSlotKey = null;

  // Register exact interactive sub-panel boxes for PlotViewportEngine (Ctrl+Scroll, Left-Drag Box-Zoom, Middle/Alt-Drag Pan, DblClick Reset)
  // AND Right-Click Context Menu (Copy Sub-Plot 400-600 DPI HD Image / Copy Sub-Plot Data TSV / Save Sub-Plot PNG!)
  const halfW = Math.floor(W / 2), halfH = Math.floor(H / 2);
  const quadRects = [
    { x: 0,     y: 0,     w: halfW,     h: halfH },
    { x: halfW, y: 0,     w: W - halfW, h: halfH },
    { x: 0,     y: halfH, w: halfW,     h: H - halfH },
    { x: halfW, y: halfH, w: W - halfW, h: H - halfH }
  ];
  const fTag = (sum.formula || "Material").replace(/[^A-Za-z0-9_-]/g, "");
  const slotNames = ["A", "B", "C", "D"];
  const subRects = geoms.map((g, idx) => {
    const qr = quadRects[idx] || quadRects[0];
    const pk = g?.key || `panel_${idx}`;
    const pLbl = `(${slotNames[idx].toLowerCase()}) ${g?.label || "Sub-Plot"}`;
    return {
      key: `${v}_${slotNames[idx]}_${pk}`,
      label: pLbl,
      x: qr.x, y: qr.y, w: qr.w, h: qr.h,
      pngName: `${fTag}_Strain_${S.strainMode}_${pk}.png`,
      buildExactTable: () => _stnBuildSubPanelTable(pk, cases, activeCase, sum)
    };
  });

  canvas._subPanelRects = subRects;
  canvas._vpPanels = geoms.map((g, idx) => ({
    key: slotNames[idx],
    label: subRects[idx]?.label || `Panel (${slotNames[idx].toLowerCase()})`,
    px: g.x, py: g.y, pw: g.w, ph: g.h,
    hitX: subRects[idx]?.x, hitY: subRects[idx]?.y, hitW: subRects[idx]?.w, hitH: subRects[idx]?.h,
    preserveAspect: Boolean(g.preserveAspect),
    xFloor: (g.key?.startsWith("opt_") || g.key?.startsWith("act_")) ? 0 : g.xFloor,
    baseX: g.baseX || [g.xLo, g.xHi],
    baseY: g.baseY || [g.yLo, g.yHi]
  }));

  if (!targetCanvas) {
    S.panelGeoms = geoms;
    _stnSyncZoomButtonState();
  }
}

// ---------------- KPI Grid, Summary Strip, Scrubber & Tables ----------------

function _stnRenderAtomicTable() {
  const S = window.STRAIN_ANALYZER_STATE;
  const tbody = document.getElementById("stn-atoms-tbody");
  const sub = document.getElementById("stn-atoms-subtitle");
  if (!tbody) return;
  const cur = S.cases[S.activeCaseIdx] || S.cases[0] || null;
  const disp = cur?.atomDisp;
  if (!cur || !disp || !disp.rows.length) {
    if (sub) sub.textContent = "Upload *.castep / *.cell / *.cif structures across strains (or load Demo) to compare per-atom coordinates & displacements.";
    tbody.innerHTML = `<tr><td colspan="10" style="text-align:center; padding:14px; color:#64748b;">No atomic position data available for the active strain case.</td></tr>`;
    return;
  }
  if (sub) {
    const dhTxt = Number.isFinite(disp.deltaThicknessA)
      ? ` · Δh = ${_stnFmtSigned(disp.deltaThicknessA, 3)} Å (${_stnFmtSigned(disp.deltaThicknessPct, 2)}%)`
      : "";
    sub.innerHTML = `Active: <strong>${_stnEsc(cur.name)} (${_stnFmtSigned(cur.strainPct, 2)}%)</strong> vs 0% Ref (<code>${_stnEsc(disp.refName)}</code>) · RMS |Δr| = <strong>${_stnFmt(disp.rmsDispA, 4)} Å</strong> · Max |Δz| = <strong>${_stnFmtSigned(disp.maxDzSigned, 4)} Å</strong> (${_stnEsc(disp.maxDzAtom || "—")})${dhTxt}`;
  }
  tbody.innerHTML = disp.rows.map(r => {
    const stEl = _stnElementStyle(r.element);
    const dzCol = Math.abs(r.dz) < 0.0005 ? "#64748b" : (r.dz > 0 ? "#c2410c" : "#1d4ed8");
    const drCol = r.dr >= 0.05 ? "#b91c1c" : (r.dr >= 0.01 ? "#b45309" : "#334155");
    return `
      <tr>
        <td style="font-weight:800; white-space:nowrap;">
          <span style="display:inline-block; width:9px; height:9px; border-radius:50%; background:${stEl.fill}; border:1px solid ${stEl.rim}; margin-right:5px; vertical-align:middle;"></span>${_stnEsc(r.label)}
        </td>
        <td style="font-weight:700; color:#475569;">${_stnEsc(r.element)}</td>
        <td style="font-family:var(--font-mono); font-size:11px; white-space:nowrap;">(${_stnFmt(r.u0, 4)}, ${_stnFmt(r.v0, 4)}, ${_stnFmt(r.w0, 4)})</td>
        <td style="font-family:var(--font-mono); font-size:11px; white-space:nowrap;">(${_stnFmt(r.u1, 4)}, ${_stnFmt(r.v1, 4)}, ${_stnFmt(r.w1, 4)})</td>
        <td style="font-family:var(--font-mono);">${_stnFmtSigned(r.dx, 4)}</td>
        <td style="font-family:var(--font-mono);">${_stnFmtSigned(r.dy, 4)}</td>
        <td style="font-family:var(--font-mono); font-weight:700; color:${dzCol};">${_stnFmtSigned(r.dz, 4)}</td>
        <td style="font-family:var(--font-mono); font-weight:800; color:${drCol};">${_stnFmt(r.dr, 4)}</td>
        <td style="font-family:var(--font-mono); color:#475569;">${_stnFmt(r.drInt, 4)}</td>
        <td style="font-family:var(--font-mono); white-space:nowrap;">${_stnFmtSigned(r.z0, 3)} → ${_stnFmtSigned(r.z1, 3)}</td>
      </tr>
    `;
  }).join("");
}

function _stnSyncScrubBar() {
  const S = window.STRAIN_ANALYZER_STATE;
  const bar = document.getElementById("stn-case-scrub-bar");
  const sel = document.getElementById("stn-case-select");
  const rng = document.getElementById("stn-case-slider");
  const badge = document.getElementById("stn-active-metric-badge");
  if (!bar) return;
  if (!S.cases.length) {
    bar.style.display = "none";
    _stnRenderAtomicTable();
    return;
  }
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
    const opt = cur.opticsComputed ? ` · Opt ✓` : "";
    badge.innerHTML = `ε = ${_stnFmtSigned(cur.strainPct, 2)}% · ${eg}${sp}${opt}`;
  }
  _stnRenderAtomicTable();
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

async function exportStrainPNG() {
  const S = window.STRAIN_ANALYZER_STATE;
  if (!S.cases.length) return;
  const fname = `CASTEP_Strain_${S.strainMode}_${S.activeView}.png`;
  if (typeof exportCastepCanvasPNG === "function") {
    await exportCastepCanvasPNG("stn-main-canvas", fname);
    return;
  }
  const st = _stnGetPlotStyle();
  const off = document.createElement("canvas");
  renderStrainCanvas(off, Number(st.exportScale) || 4);
  const a = document.createElement("a");
  a.href = off.toDataURL("image/png");
  a.download = fname;
  a.click();
  if (typeof showToast === "function") showToast(`📷 Exported ${fname} (${(st.exportScale || 4) * 100} DPI)!`, "success");
}
window.exportStrainPNG = exportStrainPNG;

async function copyStrainImageHD() {
  const S = window.STRAIN_ANALYZER_STATE;
  if (!S.cases.length) return;
  if (typeof copyCastepCanvasHD === "function") {
    await copyCastepCanvasHD("stn-main-canvas", `Strain Engineering (${STN_MODE_META[S.strainMode]?.shortLabel || S.strainMode})`);
    return;
  }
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
  const ok = typeof copyTextToClipboardSafe === "function"
    ? await copyTextToClipboardSafe(tsv)
    : await navigator.clipboard.writeText(tsv).then(() => true).catch(() => false);
  if (typeof showToast === "function") {
    showToast(ok
      ? `📋 Copied Strain dataset (${rows.length} rows × ${headers.length} cols, TSV) — Ctrl+V into OriginPro / Excel!`
      : "Browser blocked clipboard write — try CSV or Excel export instead.",
      ok ? "success" : "warning");
  }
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

  // Sheet 3: Per-Atom Coordinates & Strain Displacements across all enabled strains
  const atomCases = S.cases.filter(c => c.enabled && c.atomDisp && c.atomDisp.rows.length);
  if (atomCases.length) {
    const aHdrs = [
      "Strain_pct", "Case_Name", "Atom", "Species",
      "Ref_u0", "Ref_v0", "Ref_w0", "Strained_u", "Strained_v", "Strained_w",
      "dx_A", "dy_A", "dz_A", "dr_Total_A", "dr_Internal_A", "z0_A", "z1_A"
    ];
    const aRows = [];
    for (const c of atomCases) {
      for (const r of c.atomDisp.rows) {
        aRows.push([
          Number(c.strainPct.toFixed(3)), c.name, r.label, r.element,
          Number(r.u0.toFixed(5)), Number(r.v0.toFixed(5)), Number(r.w0.toFixed(5)),
          Number(r.u1.toFixed(5)), Number(r.v1.toFixed(5)), Number(r.w1.toFixed(5)),
          Number(r.dx.toFixed(5)), Number(r.dy.toFixed(5)), Number(r.dz.toFixed(5)),
          Number(r.dr.toFixed(5)), Number(r.drInt.toFixed(5)),
          Number(r.z0.toFixed(4)), Number(r.z1.toFixed(4))
        ]);
      }
    }
    sheets.push(makeSheet("Atomic_Displacements", aHdrs, aRows));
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
    const defaultHint = "Ctrl+Scroll: Zoom · Left-Drag: Box Zoom · Middle/Alt-Drag: Pan · Double-Click: Reset Panel · Right-Click: Copy Sub-Plot HD / TSV";
    canvas.title = "Ctrl+Scroll: Zoom • Left-Drag: Box Zoom • Middle/Alt-Drag: Pan • Double-Click: Reset Sub-Figure • Right-Click: Copy HD/TSV";

    canvas.addEventListener("mousemove", (ev) => {
      const readout = document.getElementById("stn-plot-readout");
      if (!readout || !S.panelGeoms?.length) return;
      const rect = canvas.getBoundingClientRect();
      const logSz = typeof getCanvasLogicalSize === "function" ? getCanvasLogicalSize(canvas) : { w: 1040, h: 740 };
      const mx = (ev.clientX - rect.left) * (logSz.w / (rect.width || 1));
      const my = (ev.clientY - rect.top) * (logSz.h / (rect.height || 1));
      const hit = S.panelGeoms.find(g => g && mx >= g.x && mx <= g.x + g.w && my >= g.y && my <= g.y + g.h);
      if (!hit) return;
      const xv = hit.xLo + ((mx - hit.x) / (hit.w || 1)) * (hit.xHi - hit.xLo);
      const yv = hit.yHi - ((my - hit.y) / (hit.h || 1)) * (hit.yHi - hit.yLo);
      readout.innerHTML = `<strong>${_stnEsc(hit.label)}</strong> · X = <code>${_stnFmt(xv, 3)}</code> · Y = <code>${_stnFmt(yv, 3)}</code> <span style="color:#64748b; margin-left:10px;">(Ctrl+Scroll: Zoom · Drag: Box-Zoom · Alt/Mid-Drag: Pan · Right-Click: Copy)</span>`;
    });
    canvas.addEventListener("mouseleave", () => {
      const readout = document.getElementById("stn-plot-readout");
      if (readout && S.cases.length) readout.textContent = defaultHint;
    });

    // Unified Right-Click Context Menu (Copy Sub-Plot 400-600 DPI HD Image, Copy Sub-Plot TSV, Save Sub-Plot PNG, Copy Full HD)
    if (typeof CASTEP_PLOT_CTX_SPECS !== "undefined" && !CASTEP_PLOT_CTX_SPECS["stn-main-canvas"]) {
      CASTEP_PLOT_CTX_SPECS["stn-main-canvas"] = {
        label: "CASTEP Strain Engineering & Multi-Property Studio",
        pngName: "CASTEP_Strain_Engineering.png",
        dataItems: []
      };
    }
    canvas.addEventListener("contextmenu", (ev) => {
      if (typeof showCastepPlotContextMenu === "function") {
        ev.preventDefault();
        showCastepPlotContextMenu("stn-main-canvas", ev.clientX, ev.clientY);
      }
    });

    // Unified Site-Wide Interactive Viewport Engine (Ctrl+Scroll Zoom, Left-Drag Box-Zoom, Middle-Drag Pan, Double-Click Reset!)
    if (typeof PlotViewportEngine !== "undefined") {
      PlotViewportEngine.attach(canvas, {
        isActive: () => S.cases.length > 0,
        getViewKey: () => S.activeView || "summary_4panel",
        getPanels: () => canvas._vpPanels || [],
        onRender: () => renderStrainCanvas()
      });

      // Laptop-friendly Alt + Left-Drag 2D Pan (complements PlotViewportEngine's Middle-Click Pan!)
      let altPan = null;
      canvas.addEventListener("mousedown", (ev) => {
        if (ev.button !== 0 || !ev.altKey || !S.cases.length) return;
        const panels = canvas._vpPanels || [];
        const rect = canvas.getBoundingClientRect();
        const logSz = typeof getCanvasLogicalSize === "function" ? getCanvasLogicalSize(canvas) : { w: 1040, h: 740 };
        const sx = logSz.w / Math.max(1, rect.width), sy = logSz.h / Math.max(1, rect.height);
        const mx = (ev.clientX - rect.left) * sx, my = (ev.clientY - rect.top) * sy;
        const p = panels.find(q => mx >= q.px && mx <= q.px + q.pw && my >= q.py && my <= q.py + q.ph);
        if (!p) return;
        ev.preventDefault();
        const viewKey = S.activeView || "summary_4panel";
        const vp = PlotViewportEngine.getViewport(canvas, viewKey, p.key);
        altPan = { panel: p, viewKey, startX: ev.clientX, startY: ev.clientY, sx, sy, startVp: { ...vp } };
        canvas.style.cursor = "grabbing";
        document.body.style.userSelect = "none";
      });
      window.addEventListener("mousemove", (ev) => {
        if (!altPan) return;
        const p = altPan.panel;
        const dxLog = (ev.clientX - altPan.startX) * altPan.sx;
        const dyLog = (ev.clientY - altPan.startY) * altPan.sy;
        const spanX = altPan.startVp.x1 - altPan.startVp.x0;
        const spanY = altPan.startVp.y1 - altPan.startVp.y0;
        const nextVp = {
          x0: altPan.startVp.x0 - (dxLog / Math.max(1, p.pw)) * spanX,
          x1: altPan.startVp.x0 - (dxLog / Math.max(1, p.pw)) * spanX + spanX,
          y0: altPan.startVp.y0 + (dyLog / Math.max(1, p.ph)) * spanY,
          y1: altPan.startVp.y0 + (dyLog / Math.max(1, p.ph)) * spanY + spanY
        };
        PlotViewportEngine.setViewport(canvas, altPan.viewKey, p.key, nextVp);
        renderStrainCanvas();
      });
      window.addEventListener("mouseup", () => {
        if (!altPan) return;
        altPan = null;
        canvas.style.cursor = "crosshair";
        document.body.style.userSelect = "";
      });
    }
  }

  let resizeTimer = 0;
  window.addEventListener("resize", () => {
    if (window.TOPO_RASHBA_STATE?.activeSubTab !== "strain") return;
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => renderStrainCanvas(), 120);
  });
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => {
      if (window.TOPO_RASHBA_STATE?.activeSubTab === "strain") renderStrainCanvas();
    });
  }
}
window.initStrainAnalyzerTab = initStrainAnalyzerTab;
if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", () => setTimeout(initStrainAnalyzerTab, 350));
} else {
  setTimeout(initStrainAnalyzerTab, 350);
}
