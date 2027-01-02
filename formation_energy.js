// ============================================================================
// POST-DATA PROCESSING — SUB-TAB 6: FORMATION ENERGY & CHEMICAL POTENTIAL STUDIO
// Parses CASTEP *.castep / *.cell / *.param folders (GeomOpt & Energy runs) for:
//   1. Defect formation energies E_f vs chemical potential (Δμ_X) with multi-regime
//      thermodynamic stability bounds (e.g. N-rich / P-rich / Mo-rich)
//   2. Electric-field-dependent & strain-dependent formation energies ΔE_f(E_z)
//   3. Charged defect transition levels ε(q/q') vs electronic Fermi level E_F
//   4. Host formation enthalpy ΔH_f, equilibrium defect concentration c(T),
//      Publication canvas plots (PlotViewportEngine + PlotLegendPlacer), & XLSX/TSV
// ============================================================================

window.FE_STUDIO_STATE = {
  pristines: [],          // [{ id, name, folder, formula, counts, energyEv, corrEv, zeroKEv, freeEv, efieldVec, paramVal, paramUnit, paramSource, isDemo, source }]
  cases: [],              // [{ id, name, defectLabel, folder, formula, counts, deltaN, energyEv, corrEv, zeroKEv, freeEv, chargeQ, vbmEv, egapEv, efieldVec, paramVal, checked, color, dash, width, isDemo, source }]
  elementRefs: {},        // Element -> { mu0, slopeA, constB, minMu, maxMu, cutoffActive, source }
  activeView: "chem_pot", // "chem_pot" | "rich_poor" | "field_sweep" | "conc_temp"
  energyPref: "auto",     // "auto" | "disp" | "corrected" | "zeroK" | "final" | "free"
  resolvedAutoEnergyKey: "auto",
  axisElement: "Mo",      // Swept element X on x-axis (Δμ_X)
  formulaMode: "zn_std",  // "zn_std": E_doped - E_pure - Σ Δn_i μ_i | "eq1_paper": E_pure - E_doped + Σ Δn_i μ_i
  muMin: -1.52,
  muMax: 0.0,
  boundX: -1.02,
  boundLabel: "P-rich",
  leftLabel: "N-rich",
  rightLabel: "Mo-rich",
  showBoundLine: true,
  clipAtBound: true,
  tempK: 1000,
  fermiEv: 0.0,
  hostEgapEv: 2.0,
  hostVbmEv: 0.0,
  gasTempCorrEnabled: false,
  gasPressureAtm: 1.0,
  concDimMode: "auto",    // "auto" | "2d" | "3d"
  concNSite: null,        // null = auto (1e15 cm^-2 for 2D or 1e22 cm^-3 for 3D)
  concDegeneracy: 1,
  concDSvibKb: 0,
  concTMin: 300,
  concTMax: 1500,
  concPlotMode: "arrhenius_T", // "arrhenius_T" | "arrhenius_invT" | "conc_muX"
  useChargeNeutrality: false,
  meEff: 0.5,
  mhEff: 0.5,
  tab5Mode: "auto",       // "auto" | "ctl" | "efield"
  bindingComplexId: null,
  bindingAId: null,
  bindingBId: null,
  showBindingInset: true,
  ctlResult: null,
  bindingResult: null,
  neutralityResult: null,
  arrheniusResult: null,
  legendOutside: true,
  showZeroRef: false,
  showFieldDelta: false,
  fieldAxisName: "Electric field",
  fieldAxisUnit: "V/Å",
  sortMode: "min_ef",     // "min_ef" | "name" | "param"
  competingPhases: [],    // Competing binary/ternary CASTEP or DB phases for multiphase equilibrium bounds
  multiphaseInfo: null,
  hostScaleMode: "auto",  // "auto" | "manual"
  hostScaleOverride: null,
  resolvedHostScale: 1,
  stabilityResult: null,
  polyAxisA: "",
  polyAxisB: "",
  polySliceVal: null,
  selectedRegimeKey: "right",
  selectedCustomDmu: null,
  selectedCustomLabel: "",
  finalERelativeMode: false,
  useDbCompetingPhases: true,
  hoverMuX: null,
  auditReport: null,
  offsetAudit: null,
  mpDrawerOpen: false,
  bound: false,
  nextId: 1,
  activeDemo: "",
  diagnostics: null,
  summary: null
};

const FE_DEFAULT_LINE_PALETTE = [
  { color: "#0f172a", dash: [] },
  { color: "#475569", dash: [8, 4] },
  { color: "#1d4ed8", dash: [] },
  { color: "#0ea5e9", dash: [8, 4] },
  { color: "#15803d", dash: [10, 3, 2, 3] },
  { color: "#22c55e", dash: [2, 3] },
  { color: "#dc2626", dash: [2, 3] },
  { color: "#d946ef", dash: [10, 3, 2, 3] },
  { color: "#ec4899", dash: [2, 3] },
  { color: "#6b21a8", dash: [10, 3, 2, 3] },
  { color: "#581c87", dash: [2, 3] },
  { color: "#7f1d1d", dash: [10, 3, 2, 3] },
  { color: "#64748b", dash: [8, 4] },
  { color: "#0f766e", dash: [8, 4] },
  { color: "#c2410c", dash: [10, 3, 2, 3] }
];

// Standard approximate cohesive/molecular binding energies per atom relative to isolated pseudo-atom (eV/atom).
// Used ONLY as a provisional baseline together with each .castep file's exact pseudo-atomic energy when user has not uploaded bulk/gas + Element Refs.
const FE_COHESIVE_EV = {
  H: -2.26, He: 0.00, Li: -1.65, Be: -3.32, B: -5.81, C: -7.37, N: -4.92, O: -2.60, F: -1.60, Ne: 0.00,
  Na: -1.11, Mg: -1.51, Al: -3.39, Si: -4.63, P: -3.43, S: -2.85, Cl: -1.40, Ar: 0.00,
  K: -0.93, Ca: -1.84, Sc: -3.90, Ti: -4.85, V: -5.31, Cr: -4.10, Mn: -2.92, Fe: -4.28,
  Co: -4.39, Ni: -4.44, Cu: -3.49, Zn: -1.35, Ga: -2.81, Ge: -3.85, As: -2.96,
  Se: -2.46, Br: -1.18, Kr: 0.00, Rb: -0.85, Sr: -1.72, Y: -4.37, Zr: -6.25, Nb: -7.57,
  Mo: -6.82, Tc: -6.85, Ru: -6.74, Rh: -5.75, Pd: -3.89, Ag: -2.95, Cd: -1.16, In: -2.52,
  Sn: -3.14, Sb: -2.75, Te: -2.19, I: -1.11, Xe: 0.00, Cs: -0.80, Ba: -1.90,
  La: -4.47, Ce: -4.32, Pr: -3.70, Nd: -3.40, Pm: -3.00, Sm: -2.14, Eu: -1.86, Gd: -4.14,
  Tb: -4.05, Dy: -3.04, Ho: -3.14, Er: -3.29, Tm: -2.42, Yb: -1.60, Lu: -4.43,
  Hf: -6.44, Ta: -8.10, W: -8.90, Re: -8.03, Os: -8.17, Ir: -6.94, Pt: -5.84, Au: -3.81,
  Hg: -0.67, Tl: -1.88, Pb: -2.03, Bi: -2.18, Th: -6.20, U: -5.55
};

const FE_ANION_SET = new Set(["C", "N", "O", "F", "P", "S", "Cl", "As", "Se", "Br", "Te", "I"]);

const FE_COMMON_REF_HINTS = {
  H: "H2 gas", B: "α-B12", C: "Graphite", N: "N2 gas", O: "O2 triplet gas", F: "F2 gas",
  Si: "Diamond Si", P: "Black P", S: "Cyclo-S8/S6", Cl: "Cl2 gas", Ti: "HCP Ti", V: "BCC V",
  Cr: "BCC Cr", Mn: "FCC Mn", Fe: "BCC Fe", Co: "HCP Co", Ni: "FCC Ni", Cu: "FCC Cu",
  Zn: "HCP Zn", Ga: "α-Ga", Ge: "Diamond Ge", As: "R-3m As", Se: "Trigonal Se", Br: "Br2 gas",
  Y: "HCP Y", Zr: "HCP Zr", Nb: "BCC Nb", Mo: "BCC Mo", Ru: "HCP Ru", Rh: "FCC Rh",
  Pd: "FCC Pd", Ag: "FCC Ag", In: "Tetragonal In", Sn: "β-Sn", Sb: "R-3m Sb", Te: "Trigonal Te",
  I: "I2 gas", La: "HCP La", Ce: "FCC Ce", Gd: "HCP Gd", Lu: "HCP Lu",
  Hf: "HCP Hf", Ta: "BCC Ta", W: "BCC W", Re: "HCP Re", Os: "HCP Os", Ir: "FCC Ir", Pt: "FCC Pt", Au: "FCC Au", Bi: "R-3m Bi"
};

// Built-in PBE elemental reference energies (eV/atom) covering Z=1..83 + Th, U for automatic fallback when CASTEP pseudo-atom/bulk data is absent
const FE_FALLBACK_MU0 = {
  H: -15.86, He: -78.90, Li: -191.42, Be: -206.10, B: -78.15, C: -155.82, N: -273.65, O: -435.12, F: -662.40, Ne: -948.20,
  Na: -1309.50, Mg: -975.20, Al: -107.30, Si: -108.45, P: -183.12, S: -286.30, Cl: -409.10, Ar: -573.40,
  K: -764.10, Ca: -1005.30, Sc: -1272.40, Ti: -1604.20, V: -1956.80, Cr: -2375.60, Mn: -644.10, Fe: -867.20,
  Co: -1039.50, Ni: -1356.10, Cu: -1336.90, Zn: -1711.20, Ga: -2062.80, Ge: -109.10, As: -179.40,
  Se: -254.95, Br: -367.20, Kr: -511.80, Rb: -693.80, Sr: -897.60, Y: -1091.30, Zr: -1291.40, Nb: -1564.90,
  Mo: -1924.80, Tc: -2175.40, Ru: -2590.10, Rh: -3018.20, Pd: -3460.50, Ag: -1035.70, Cd: -1382.60, In: -128.90,
  Sn: -96.50, Sb: -151.30, Te: -222.40, I: -332.50, Xe: -438.90, Cs: -632.50, Ba: -822.40,
  La: -992.40, Ce: -1075.80, Pr: -1158.20, Nd: -1241.60, Pm: -1324.90, Sm: -1408.30, Eu: -1491.70, Gd: -1575.10,
  Tb: -1658.40, Dy: -1741.80, Ho: -1825.20, Er: -1908.50, Tm: -1991.90, Yb: -2075.30, Lu: -1542.60,
  Hf: -1220.40, Ta: -1512.80, W: -1868.40, Re: -2224.60, Os: -2630.50, Ir: -3096.20, Pt: -718.50, Au: -912.60,
  Hg: -1158.40, Tl: -135.20, Pb: -119.30, Bi: -162.80, Th: -1392.00, U: -1462.50
};

function _feEsc(s) {
  return String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function _feCleanZero(v, dec = 4) {
  if (!Number.isFinite(v)) return 0;
  const eps = 0.5 * Math.pow(10, -dec);
  return Math.abs(v) < eps ? 0 : v;
}

function _fePubMinus(str) {
  if (typeof formatPubMinus === "function") return formatPubMinus(str);
  return String(str ?? "").replace(/-/g, "\u2212");
}

function _feFmtSigned(v, dec = 3) {
  if (!Number.isFinite(v)) return "—";
  const c = _feCleanZero(v, dec);
  return _fePubMinus((c >= 0 ? "+" : "") + c.toFixed(dec));
}

function _feFmtFixed(v, dec = 3) {
  if (!Number.isFinite(v)) return "—";
  return _fePubMinus(_feCleanZero(v, dec).toFixed(dec));
}

function _feFmtSciHtml(v, dec = 2) {
  if (!Number.isFinite(v) || v <= 0) return v === 0 ? "0" : "—";
  const exp = Math.floor(Math.log10(v));
  const man = v / Math.pow(10, exp);
  return `${man.toFixed(dec)}×10<sup>${_fePubMinus(String(exp))}</sup>`;
}

function _feFmtSci(v, dec = 2) {
  if (!Number.isFinite(v) || v <= 0) return v === 0 ? "0" : "—";
  const exp = Math.floor(Math.log10(v));
  const man = v / Math.pow(10, exp);
  return `${man.toFixed(dec)}×10^${exp}`;
}

function _feFormatFormulaHtml(f) {
  return _feEsc(f || "Material").replace(/([A-Za-z\)])(\d+)/g, "$1<sub>$2</sub>");
}

function _feCountsToFormula(counts) {
  const entries = Object.entries(counts || {}).filter(([, n]) => n > 0);
  if (!entries.length) return "Unknown";
  const order = (el) => (el === "C" ? "000" : (el === "H" ? "001" : el));
  entries.sort((a, b) => order(a[0]).localeCompare(order(b[0])));
  return entries.map(([el, n]) => `${el}${n > 1 ? n : ""}`).join("");
}

function _feCountsReduceGcd(counts) {
  const vals = Object.values(counts || {}).filter(v => v > 0);
  if (!vals.length) return { fu: {}, zFu: 1 };
  const gcd2 = (a, b) => (b === 0 ? a : gcd2(b, a % b));
  let g = vals[0];
  for (let i = 1; i < vals.length; i++) g = gcd2(g, vals[i]);
  const fu = {};
  Object.entries(counts).forEach(([el, v]) => {
    if (v > 0) fu[el] = Math.round(v / g);
  });
  return { fu, zFu: g };
}

function _feGetPlotStyle() {
  if (typeof getCastepPlotStyle === "function") return getCastepPlotStyle();
  return {
    fontFamily: '"Times New Roman", Times, Georgia, serif',
    titleSize: 14, axisLabelSize: 13, tickSize: 12, legendSize: 11,
    borderWidth: 1.8, lineWidth: 1.8, tickDir: "in", gridMode: "subtle",
    inkColor: "#000000", boldAxes: true, exportScale: 4
  };
}

function _feDrawSci(ctx, text, x, y, opts = {}) {
  if (typeof _polDrawSci === "function") {
    return _polDrawSci(ctx, text, x, y, opts);
  }
  ctx.fillText(String(text ?? ""), x, y);
}

function _feDrawBoxAxes(ctx, px, py, pw, ph, xLo, xHi, yLo, yHi, xLbl, yLbl, title, st, opts = {}) {
  if (typeof _polDrawBoxAxes === "function") {
    return _polDrawBoxAxes(ctx, px, py, pw, ph, xLo, xHi, yLo, yHi, xLbl, yLbl, title, st, opts);
  }
  const toX = (x) => px + ((x - xLo) / Math.max(1e-12, xHi - xLo)) * pw;
  const toY = (y) => py + ph - ((y - yLo) / Math.max(1e-12, yHi - yLo)) * ph;
  ctx.strokeStyle = st.inkColor; ctx.lineWidth = st.borderWidth;
  ctx.strokeRect(px, py, pw, ph);
  return { px, py, pw, ph, xLo, xHi, yLo, yHi, toX, toY };
}

// ============================================================================
// 1. CASTEP Folder & File Parser (Energies, Species Counts, Charge, E-Field)
// ============================================================================

function _feCleanElement(raw) {
  if (typeof castepCleanElement === "function") return castepCleanElement(raw);
  const s = String(raw || "").trim().replace(/[^A-Za-z]/g, "");
  if (!s) return "";
  return s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
}

function _feParseCastepCaseTexts(nameHint, texts) {
  const cTxt = String(texts.castep || "");
  const cellTxt = String(texts.cell || "");
  const paramTxt = String(texts.param || "");

  // Reuse existing CASTEP parsers cleanly where available
  const logInfo = (cTxt && typeof parseCastepOutputLog === "function") ? parseCastepOutputLog(cTxt) : null;
  const polarInfo = ((cTxt || cellTxt || paramTxt) && typeof parseCastepPolarizationData === "function")
    ? parseCastepPolarizationData(cTxt, paramTxt, cellTxt)
    : null;
  const cellInfo = (cellTxt && typeof parseCastepCellText === "function")
    ? parseCastepCellText(cellTxt, nameHint)
    : null;

  const grabLast = (str, re) => {
    const m = [...str.matchAll(re)];
    return m.length ? parseFloat(m[m.length - 1][1]) : null;
  };

  // 1) Extract all CASTEP energy variants from *.castep
  const corrE = grabLast(cTxt, /Total energy corrected for finite basis set\s*=\s*([+-]?[\d.eE+-]+)\s*eV/gi);
  const zeroKE = grabLast(cTxt, /NB est\.\s*0K energy\s*\(E-0\.5TS\)\s*=\s*([+-]?[\d.eE+-]+)\s*eV/gi);
  const freeE = grabLast(cTxt, /Final free energy\s*\(E-TS\)\s*=\s*([+-]?[\d.eE+-]+)\s*eV/gi);
  const dispE = polarInfo?.dispEnergyEv ?? grabLast(cTxt, /Dispersion corrected final energy\*(?:,\s*Ecor)?\s*=\s*([+-]?[\d.eE+-]+)\s*eV/gi);
  let finalE = polarInfo?.finalEnergyEv ?? grabLast(cTxt, /Final energy(?:,\s*E)?\s*=\s*([+-]?[\d.eE+-]+)\s*eV/gi) ?? logInfo?.totalEnergyEv;
  if (!Number.isFinite(finalE) && Array.isArray(logInfo?.scfCycles) && logInfo.scfCycles.length) {
    finalE = logInfo.scfCycles[logInfo.scfCycles.length - 1].energy;
  }

  // Fallback energy parsing from simple numeric summary / CSV / DAT / XCD if *.castep omitted
  if (!Number.isFinite(finalE) && !Number.isFinite(corrE) && !Number.isFinite(zeroKE) && texts.extraTxt) {
    const m = String(texts.extraTxt).match(/(?:energy|etot|e_tot)\s*[:=,\t]\s*([+-]?[\d.eE+-]+)/i);
    if (m) finalE = parseFloat(m[1]);
  }

  // 1b) Extract exact per-element Pseudo-Atomic total energies printed at top of every *.castep file!
  const pseudoAtoms = {};
  if (cTxt) {
    const paRe = /Pseudo atomic calculation performed for\s+([A-Za-z]{1,2})\b[^\r\n]*[\r\n\s]+Converged in\s+\d+\s+iterations\s+to\s+a\s+total\s+energy\s+of\s+([+-]?[\d.eE+-]+)\s*eV/gi;
    let pm;
    while ((pm = paRe.exec(cTxt)) !== null) {
      const el = _feCleanElement(pm[1]);
      const val = parseFloat(pm[2]);
      if (el && Number.isFinite(val)) pseudoAtoms[el] = val;
    }
  }

  // 2) Extract per-species atom counts reliably — prefer symmetry-expanded .castep output first, fallback to .cell
  const counts = {};
  if (logInfo?.atoms?.length) {
    logInfo.atoms.forEach(a => {
      const el = _feCleanElement(a.element);
      if (el) counts[el] = (counts[el] || 0) + 1;
    });
  } else if (polarInfo?.atoms?.length) {
    polarInfo.atoms.forEach(a => {
      const el = _feCleanElement(a.el);
      if (el) counts[el] = (counts[el] || 0) + 1;
    });
  } else if (cTxt && /Fractional coordinates of atoms/i.test(cTxt)) {
    const lastFrac = cTxt.split(/Fractional coordinates of atoms/i).pop().split(/x{16,}/)[0] || "";
    const ionLines = [...lastFrac.matchAll(/^\s*x\s+([A-Za-z]{1,2})\s+\d+\s+[+-]?[\d.]+\s+[+-]?[\d.]+\s+[+-]?[\d.]+\s+x/gm)];
    for (const m of ionLines) {
      const el = _feCleanElement(m[1]);
      if (el) counts[el] = (counts[el] || 0) + 1;
    }
  } else if (cellInfo?.atoms?.length) {
    cellInfo.atoms.forEach(a => {
      const el = _feCleanElement(a.element);
      if (el) counts[el] = (counts[el] || 0) + 1;
    });
  }

  // 3) Charge q, E-field [Ex, Ey, Ez], Functional, Convergence, Bandgap / VBM
  let chargeQ = 0;
  const qParam = paramTxt.match(/^\s*charge\s*[:=]\s*([+-]?[\d.]+)/im);
  const qCastep = cTxt.match(/net charge of system\s*:\s*([+-]?[\d.]+)/i)
    || cTxt.match(/Total charge\s*[:=]\s*([+-]?[\d.]+)/i);
  if (qParam) chargeQ = Math.round(parseFloat(qParam[1]) * 100) / 100;
  else if (qCastep) chargeQ = Math.round(parseFloat(qCastep[1]) * 100) / 100;

  let efieldVec = polarInfo?.appliedEfield || null;
  if (!efieldVec) {
    const efRe = /%block\s+external_efield[\s\S]*?([+-]?[\d.eE+-]+)\s+([+-]?[\d.eE+-]+)\s+([+-]?[\d.eE+-]+)[\s\S]*?%endblock\s+external_efield/i;
    const efM = cellTxt.match(efRe) || paramTxt.match(efRe) || cTxt.match(/External\s+electric\s+field[^\n]*?:\s*([+-]?[\d.eE+-]+)\s+([+-]?[\d.eE+-]+)\s+([+-]?[\d.eE+-]+)/i);
    if (efM) efieldVec = [parseFloat(efM[1]), parseFloat(efM[2]), parseFloat(efM[3])];
  }

  // Extract sweep E_z / numeric tag from folder name if EXTERNAL_EFIELD isn't printed
  let paramVal = null, paramSource = "name";
  if (efieldVec && efieldVec.some(v => Number.isFinite(v))) {
    const ez = Number.isFinite(efieldVec[2]) ? efieldVec[2] : 0;
    const mag = Math.hypot(efieldVec[0] || 0, efieldVec[1] || 0, ez);
    paramVal = Math.abs(ez) >= 1e-6 ? ez : mag;
    paramSource = "EXTERNAL_EFIELD";
  } else {
    const nm = String(nameHint || "").match(/(?:^|[_\-\/\s])(?:E|Ef|Ez|field)[_=:\-\s]*([+-]?\d+(?:\.\d+)?)/i)
      || String(nameHint || "").match(/([+-]\d+(?:\.\d+)?)\s*(?:V|eV|VA)?/i);
    if (nm) {
      paramVal = parseFloat(nm[1]);
      paramSource = "folder_tag";
    }
  }

  const scfFailed = /Warning:\s*electronic minimisation did not converge|SCF cycle did not converge/i.test(cTxt);
  const geomMaxIterHit = /Warning:\s*Geometry optimization failed to converge|Geometry optimization did not converge|exceeded maximum number of geometry/i.test(cTxt);
  const converged = !scfFailed && !geomMaxIterHit && (Number.isFinite(corrE) || Number.isFinite(zeroKE) || Number.isFinite(finalE) || /SCF converged|Geometry optimization completed/i.test(cTxt));
  const formula = _feCountsToFormula(counts);
  const totalAtoms = Object.values(counts).reduce((a, b) => a + b, 0);

  // Extract cell volume, lattice lengths & 2D vacuum detection from .castep / .cell
  let cellVolumeA3 = null, areaAbA2 = null, latticeLengths = null, is2DSlab = false;
  const volM = [...cTxt.matchAll(/Current cell volume\s*=\s*([\d.]+)\s*A\*\*3/gi)];
  if (volM.length) cellVolumeA3 = parseFloat(volM[volM.length - 1][1]);
  const abcM = [...cTxt.matchAll(/a\s*=\s*([\d.]+)\s+alpha\s*=\s*([\d.]+)[\r\n\s]+b\s*=\s*([\d.]+)\s+beta\s*=\s*([\d.]+)[\r\n\s]+c\s*=\s*([\d.]+)\s+gamma\s*=\s*([\d.]+)/gi)];
  if (abcM.length) {
    const last = abcM[abcM.length - 1];
    const la = parseFloat(last[1]), lb = parseFloat(last[3]), lc = parseFloat(last[5]), gam = parseFloat(last[6]) * Math.PI / 180;
    latticeLengths = [la, lb, lc];
    areaAbA2 = Math.abs(la * lb * Math.sin(gam));
    if (!Number.isFinite(cellVolumeA3)) cellVolumeA3 = areaAbA2 * lc;
    if (lc > 13.0) is2DSlab = true;
  } else if (cellInfo && Array.isArray(cellInfo.lattice) && cellInfo.lattice.length === 3) {
    const [va, vb, vc] = cellInfo.lattice;
    const cross = [va[1]*vb[2] - va[2]*vb[1], va[2]*vb[0] - va[0]*vb[2], va[0]*vb[1] - va[1]*vb[0]];
    areaAbA2 = Math.hypot(cross[0], cross[1], cross[2]);
    const det = Math.abs(cross[0]*vc[0] + cross[1]*vc[1] + cross[2]*vc[2]);
    if (det > 1) cellVolumeA3 = det;
    const lc = Math.hypot(vc[0], vc[1], vc[2]);
    latticeLengths = [Math.hypot(va[0], va[1], va[2]), Math.hypot(vb[0], vb[1], vb[2]), lc];
    if (lc > 13.0) is2DSlab = true;
  }

  // Smearing / metallic detection & k-point MP grid parsing
  const smearM = paramTxt.match(/^\s*smearing_width\s*[:=]\s*([\d.]+)/im) || cTxt.match(/smearing width\s*:\s*([\d.]+)/i);
  const smearingWidthEv = smearM ? parseFloat(smearM[1]) : null;
  const fixOccM = paramTxt.match(/^\s*fix_occupancy\s*[:=]\s*(true|false)/im) || cTxt.match(/fix occupancy\s*:\s*(true|false)/i);
  const isMetallic = fixOccM ? !/true/i.test(fixOccM[1]) : (Number.isFinite(smearingWidthEv) && smearingWidthEv > 0 && Number.isFinite(zeroKE));
  const mpM = cellTxt.match(/kpoint_mp_grid\s*[:=]?\s*(\d+)\s+(\d+)\s+(\d+)/i) || cTxt.match(/MP grid size for SCF calculation is\s+(\d+)\s+(\d+)\s+(\d+)/i);
  const kpointMpGrid = mpM ? [parseInt(mpM[1], 10), parseInt(mpM[2], 10), parseInt(mpM[3], 10)] : null;

  // Extract per-element pseudopotential definitions from .cell (%BLOCK SPECIES_POT) and .castep ("Files used for pseudopotentials:")
  const speciesPots = {};
  const potBlkM = cellTxt.match(/%BLOCK\s+SPECIES_POT\s*[\r\n]+([\s\S]*?)%ENDBLOCK\s+SPECIES_POT/i);
  if (potBlkM) {
    potBlkM[1].split(/\r?\n/).forEach(ln => {
      const t = ln.trim();
      if (!t || t.startsWith("#") || t.startsWith("!")) return;
      const pm = t.match(/^([A-Za-z]{1,2})\s+(.+)$/);
      if (pm) speciesPots[_feCleanElement(pm[1])] = pm[2].trim();
    });
  }
  const cPotM = cTxt.match(/Files used for pseudopotentials:\s*[\r\n]+([\s\S]*?)(?:\r?\n\s*\r?\n|---|\*\*\*)/i);
  if (cPotM) {
    cPotM[1].split(/\r?\n/).forEach(ln => {
      const t = ln.trim();
      if (!t) return;
      const pm = t.match(/^([A-Za-z]{1,2})\s+(.+)$/);
      if (pm) {
        const el = _feCleanElement(pm[1]);
        if (!speciesPots[el]) speciesPots[el] = pm[2].trim();
      }
    });
  }

  // Extract CASTEP .param / runtime parameters for faithful reference input reproduction
  const pXcM = paramTxt.match(/^\s*xc_functional\s*[:=]\s*([^\r\n#]+)/im);
  const cXcRaw = logInfo?.functional || polarInfo?.xcFunctional || "";
  let xcCode = pXcM ? pXcM[1].trim().toUpperCase() : "PBE";
  if (!pXcM && cXcRaw) {
    if (/PBESOL/i.test(cXcRaw)) xcCode = "PBESOL";
    else if (/RPBE/i.test(cXcRaw)) xcCode = "RPBE";
    else if (/WC/i.test(cXcRaw)) xcCode = "WC";
    else if (/PW91/i.test(cXcRaw)) xcCode = "PW91";
    else if (/HSE06/i.test(cXcRaw)) xcCode = "HSE06";
    else if (/BLYP/i.test(cXcRaw)) xcCode = "BLYP";
    else if (/LDA|CA-PZ/i.test(cXcRaw)) xcCode = "LDA";
    else xcCode = "PBE";
  }
  const sedcApplyM = paramTxt.match(/^\s*sedc_apply\s*[:=]\s*(true|false)/im);
  const sedcSchemeM = paramTxt.match(/^\s*sedc_scheme\s*[:=]\s*([^\r\n#]+)/im) || cTxt.match(/SEDC with\s*:\s*([A-Za-z0-9]+)/i);
  const sedcApply = sedcApplyM ? /true/i.test(sedcApplyM[1]) : /DFT\+D:.*:\s*on/i.test(cTxt);
  const sedcScheme = sedcSchemeM ? sedcSchemeM[1].trim().replace(/\s+correction.*$/i, "") : (sedcApply ? "G06" : "");
  const spinM = paramTxt.match(/^\s*spin_polarized\s*[:=]\s*(true|false)/im);
  const spinPolarized = spinM ? /true/i.test(spinM[1]) : /treating system as (?:spin-polarized|non-collinear)/i.test(cTxt);
  const socM = paramTxt.match(/^\s*spin_orbit_coupling\s*[:=]\s*(true|false)/im);
  const soc = socM ? /true/i.test(socM[1]) : /spin-orbit coupling\s*:\s*on/i.test(cTxt);
  const pCutM = paramTxt.match(/^\s*cut_off_energy\s*[:=]\s*([\d.]+)/im);
  const cutoffEv = (pCutM ? parseFloat(pCutM[1]) : null) ?? logInfo?.cutoffEv ?? polarInfo?.cutoffEv ?? null;
  const gridM = paramTxt.match(/^\s*grid_scale\s*[:=]\s*([\d.]+)/im) || cTxt.match(/size of standard grid\s*:\s*([\d.]+)/i);
  const fGridM = paramTxt.match(/^\s*fine_grid_scale\s*[:=]\s*([\d.]+)/im) || cTxt.match(/size of\s+fine\s+grid\s*:\s*([\d.]+)/i);
  const fbcM = paramTxt.match(/^\s*finite_basis_corr\s*[:=]\s*([^\r\n#]+)/im) || cTxt.match(/finite basis set correction\s*:\s*([^\r\n]+)/i);

  // Optional VBM & Band Gap auto-extraction from .castep log when printed
  const egapM = cTxt.match(/(?:Band\s*gap|Electronic\s*band\s*gap)\s*[:=]\s*([\d.]+)\s*eV/i);
  const vbmM = cTxt.match(/(?:VBM|Valence\s*band\s*maximum|HOMO)\s*[:=]\s*([+-]?[\d.]+)\s*eV/i);
  const parsedEgapEv = egapM ? parseFloat(egapM[1]) : null;
  const parsedVbmEv = vbmM ? parseFloat(vbmM[1]) : (Number.isFinite(logInfo?.fermiEnergyEv) ? logInfo.fermiEnergyEv : null);

  return {
    name: nameHint,
    folder: nameHint,
    formula,
    counts,
    totalAtoms,
    energyEv: finalE,
    corrEv: corrE,
    zeroKEv: zeroKE,
    freeEv: freeE,
    dispEv: dispE,
    fermiEv: logInfo?.fermiEnergyEv ?? polarInfo?.fermiEv ?? null,
    parsedEgapEv,
    parsedVbmEv,
    functional: logInfo?.functional || polarInfo?.xcFunctional || "GGA-PBE",
    xcCode,
    sedcApply,
    sedcScheme,
    spinPolarized,
    soc,
    cutoffEv,
    gridScale: gridM ? parseFloat(gridM[1]) : null,
    fineGridScale: fGridM ? parseFloat(fGridM[1]) : null,
    finiteBasisCorr: fbcM ? fbcM[1].trim() : "",
    speciesPots,
    potSignature: Object.keys(speciesPots).sort().map(k => `${k}:${speciesPots[k]}`).join("|"),
    kmesh: logInfo?.kpointGrid || polarInfo?.kmesh || (kpointMpGrid ? kpointMpGrid.join("x") : ""),
    kpointMpGrid,
    cellVolumeA3,
    areaAbA2,
    latticeLengths,
    is2DSlab,
    smearingWidthEv,
    isMetallic,
    scfFailed,
    geomMaxIterHit,
    spaceGroup: logInfo?.spaceGroup || polarInfo?.spaceGroup || "",
    pseudoAtoms,
    chargeQ: Number.isFinite(chargeQ) ? chargeQ : 0,
    efieldVec,
    paramVal,
    paramSource,
    converged
  };
}

function _feSelectPreferredEnergy(rec, pref = "auto") {
  if (!rec) return { val: null, kind: "Missing" };
  const map = {
    corrected: { val: rec.corrEv, kind: "Finite-Basis Corr." },
    zeroK:     { val: rec.zeroKEv, kind: "Est. 0K (E−0.5TS)" },
    disp:      { val: rec.dispEv, kind: "Dispersion Corr. Ecor" },
    final:     { val: rec.energyEv, kind: "Final Energy E" },
    free:      { val: rec.freeEv, kind: "Free Energy (E−TS)" }
  };
  if (pref !== "auto" && map[pref] && Number.isFinite(map[pref].val)) {
    return map[pref];
  }
  for (const k of ["corrected", "zeroK", "disp", "final", "free"]) {
    if (Number.isFinite(map[k].val)) return map[k];
  }
  if (Number.isFinite(rec.customE)) return { val: rec.customE, kind: "Manual" };
  return { val: null, kind: "Missing" };
}

const FE_AUX_SEED_RE = /_(BandStr|DOS|PDOS|Optics|PhonDisp|PhonDOS|NMR|ELF|Forces)$/i;

function _feGroupUploadFiles(fileList) {
  const files = Array.from(fileList || []);
  const byDir = new Map();
  for (const f of files) {
    const rel = String(f.webkitRelativePath || f.name || "").replace(/\\/g, "/");
    const parts = rel.split("/").filter(Boolean);
    const dir = parts.length >= 2 ? parts.slice(0, -1).join("/") : "__FILES__";
    const baseRaw = f.name.replace(/\.(castep|cell|param|cif|xsd|txt|dat|csv|log)$/i, "");
    const primarySeed = baseRaw.replace(FE_AUX_SEED_RE, "");
    if (!byDir.has(dir)) byDir.set(dir, []);
    byDir.get(dir).push({ file: f, rel, base: f.name, baseRaw, primarySeed, isAux: FE_AUX_SEED_RE.test(baseRaw) });
  }

  const groups = new Map();
  for (const [dir, items] of byDir.entries()) {
    const primarySeeds = new Set(items.filter(x => /\.castep$/i.test(x.base) && !x.isAux).map(x => x.primarySeed));
    const cellSeeds = new Set(items.filter(x => /\.cell$/i.test(x.base) && !x.isAux).map(x => x.primarySeed));
    const distinctSeeds = primarySeeds.size ? primarySeeds : cellSeeds;
    if (dir === "__FILES__" || distinctSeeds.size >= 2) {
      for (const it of items) {
        const key = dir === "__FILES__" ? it.primarySeed : `${dir}/${it.primarySeed}`;
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(it);
      }
    } else {
      groups.set(dir, items);
    }
  }
  return groups;
}

async function _feReadGroupedCastepCases(fileList) {
  const groups = _feGroupUploadFiles(fileList);
  const parsed = [];
  for (const [grpPath, items] of groups.entries()) {
    const shortName = grpPath.split("/").pop() || grpPath;
    const buckets = { castep: "", cell: "", param: "", extraTxt: "" };
    // Prefer primary <seed>.castep / <seed>.cell over auxiliary _BandStr / _DOS / _Optics files, then larger size
    const sorted = [...items].sort((a, b) => (Number(a.isAux) - Number(b.isAux)) || ((b.file.size || 0) - (a.file.size || 0)));
    for (const it of sorted) {
      const low = it.base.toLowerCase();
      if (!/\.(castep|cell|param|txt|dat|csv|log)$/i.test(low)) continue;
      if (it.file.size > 40 * 1024 * 1024) continue; // skip huge files safely
      const txt = await it.file.text();
      if (low.endsWith(".castep") && !buckets.castep) buckets.castep = txt;
      else if (low.endsWith(".cell") && !buckets.cell) buckets.cell = txt;
      else if (low.endsWith(".param") && !buckets.param) buckets.param = txt;
      else if (!buckets.extraTxt) buckets.extraTxt = txt;
    }
    if (!buckets.castep && !buckets.cell && !buckets.param && !buckets.extraTxt) continue;
    const rec = _feParseCastepCaseTexts(shortName, buckets);
    rec.folder = grpPath;
    rec.source = buckets.castep ? "CASTEP *.castep" : "CASTEP *.cell/*.param";
    const eCheck = _feSelectPreferredEnergy(rec, "auto");
    if (Number.isFinite(eCheck.val) || rec.totalAtoms > 0) {
      parsed.push(rec);
    }
  }
  return parsed;
}

// Automatically format readable defect notation from deltaN map + fallback name
function _feInferDefectLabel(deltaN, rawName) {
  const cleanName = String(rawName || "").trim();
  const entries = Object.entries(deltaN || {}).filter(([, v]) => Math.abs(v) > 1e-6);
  if (!entries.length) {
    // Same stoichiometry -> Pristine or E-field / Strain case
    return cleanName || "Pristine";
  }
  const removed = entries.filter(([, v]) => v < 0).map(([el, v]) => [el, Math.round(-v)]);
  const added = entries.filter(([, v]) => v > 0).map(([el, v]) => [el, Math.round(v)]);
  // Extract optional site suffix like _1, _2, N1, P2 from folder name
  const siteSuffixM = cleanName.match(/([1-9])\s*$/);
  const siteIdx = siteSuffixM ? siteSuffixM[1] : "";

  // Single vacancy: 1 atom removed, 0 added -> V_El
  if (removed.length === 1 && removed[0][1] === 1 && !added.length) {
    return `V_${removed[0][0]}${siteIdx}`;
  }
  // Single antisite / substitution: 1 added, 1 removed -> Add_Rem
  if (added.length === 1 && added[0][1] === 1 && removed.length === 1 && removed[0][1] === 1) {
    return `${added[0][0]}_${removed[0][0]}${siteIdx}`;
  }
  // Single interstitial / adatom: 1 added, 0 removed -> El_i
  if (added.length === 1 && added[0][1] === 1 && !removed.length) {
    return `${added[0][0]}_i${siteIdx}`;
  }
  // Multi-defect fallback: keep clean folder name
  return cleanName || entries.map(([el, v]) => `${v > 0 ? "+" : ""}${v}${el}`).join(" ");
}

function _feFormatDefectCanvasLabel(lbl) {
  if (window.FE_PRO_PLOTS && typeof window.FE_PRO_PLOTS.formatDefectSciCanvas === "function") {
    return window.FE_PRO_PLOTS.formatDefectSciCanvas(lbl);
  }
  return String(lbl ?? "")
    .replace(/_(?!\{)([A-Za-z0-9]+)/g, "_{$1}")
    .replace(/\^(?!\{)([A-Za-z0-9+-]+)/g, "^{$1}");
}

function _feFormatDefectHtml(lbl) {
  if (window.FE_PRO_PLOTS && typeof window.FE_PRO_PLOTS.formatDefectSciHtml === "function") {
    return window.FE_PRO_PLOTS.formatDefectSciHtml(lbl);
  }
  const esc = _feEsc(lbl || "");
  const exact = esc.match(/^([A-Za-z0-9]+)_([A-Za-z]+)(\d+)$/);
  if (exact) {
    return `${exact[1]}<sub>${exact[2]}<sub>${exact[3]}</sub></sub>`;
  }
  return esc
    .replace(/_\{([^}]+)\}/g, "<sub>$1</sub>")
    .replace(/_([A-Za-z0-9]+)/g, "<sub>$1</sub>")
    .replace(/\^\{([^}]+)\}/g, "<sup>$1</sup>")
    .replace(/\^([A-Za-z0-9+-]+)/g, "<sup>$1</sup>");
}

function _feComputeSupercellFactor(defectRec, pristineRec) {
  const S = window.FE_STUDIO_STATE;
  if (S.hostScaleMode === "manual" && Number.isFinite(S.hostScaleOverride) && S.hostScaleOverride >= 1) {
    return Math.max(1, Math.round(S.hostScaleOverride));
  }
  if (!defectRec || !pristineRec || !pristineRec.totalAtoms || !defectRec.totalAtoms) return 1;

  // 1) Volume ratio detection (highest geometric precision when lattice vectors/volumes exist)
  if (Number.isFinite(defectRec.cellVolumeA3) && Number.isFinite(pristineRec.cellVolumeA3) && pristineRec.cellVolumeA3 > 1) {
    const rV = defectRec.cellVolumeA3 / pristineRec.cellVolumeA3;
    const nCand = Math.round(rV);
    if (nCand >= 2 && Math.abs(rV - nCand) / nCand < 0.08) {
      return nCand;
    }
  }
  // 2) Atom-count ratio detection (e.g. 1 f.u. MoS2 = 3 atoms vs 3x3x1 vacancy supercell = 26 atoms -> N_sc = 9!)
  const rN = defectRec.totalAtoms / pristineRec.totalAtoms;
  const nCand = Math.round(rN);
  if (nCand >= 2) {
    const maxPointDefects = Math.max(4, Math.ceil(0.15 * nCand * pristineRec.totalAtoms));
    if (Math.abs(defectRec.totalAtoms - nCand * pristineRec.totalAtoms) <= maxPointDefects) {
      return nCand;
    }
  }
  return 1;
}
window._feComputeSupercellFactor = _feComputeSupercellFactor;

function setFeHostScaleOverride(rawVal) {
  const S = window.FE_STUDIO_STATE;
  const n = parseInt(rawVal, 10);
  if (!rawVal || rawVal === "auto" || !Number.isFinite(n) || n < 1) {
    S.hostScaleMode = "auto";
    S.hostScaleOverride = null;
  } else {
    S.hostScaleMode = "manual";
    S.hostScaleOverride = n;
  }
  _feNormalizeElementRefsAndThermodynamics({ preserveCustomSlopes: true });
  renderFormationEnergyAll();
}
window.setFeHostScaleOverride = setFeHostScaleOverride;

// ============================================================================
// 2. Upload Handlers (Pristine Host, Defects, Elemental Refs, CastAn & Demos)
// ============================================================================

async function handleFeFolderUpload(evt, role = "defect", append = true) {
  const files = evt?.target?.files;
  if (!files || !files.length) return;
  try {
    const parsed = await _feReadGroupedCastepCases(files);
    if (!parsed.length) {
      if (typeof showToast === "function") showToast("No valid CASTEP *.castep / *.cell files found in selection.", "warn");
      return;
    }
    await _feIngestParsedRecords(parsed, role, append);
  } finally {
    if (evt?.target) evt.target.value = "";
  }
}
window.handleFeFolderUpload = handleFeFolderUpload;

async function _feIngestParsedRecords(parsed, role = "defect", append = true) {
  const S = window.FE_STUDIO_STATE;
  if (!append) {
    if (role === "pristine") S.pristines = [];
    else if (role === "defect") S.cases = [];
  }

  if (role === "reference") {
    let addedRefs = 0, addedPhases = 0;
    parsed.forEach(rec => {
      const els = Object.keys(rec.counts || {});
      const eObj = _feSelectPreferredEnergy(rec, S.energyPref);
      if (els.length === 1 && rec.totalAtoms > 0 && Number.isFinite(eObj.val)) {
        const el = els[0];
        const mu0 = eObj.val / rec.totalAtoms;
        const prev = S.elementRefs[el] || { slopeA: 0, constB: 0, minMu: null, maxMu: 0 };
        S.elementRefs[el] = {
          ...prev,
          mu0,
          refRec: rec,
          sourceKind: "ca_folder",
          source: `${rec.name} (${rec.totalAtoms} at.)`
        };
        addedRefs++;
      } else if (els.length >= 2 && rec.totalAtoms > 0 && Number.isFinite(eObj.val)) {
        const { fu, zFu } = _feCountsReduceGcd(rec.counts);
        S.competingPhases = (S.competingPhases || []).filter(p => p.formula !== rec.formula || p.name !== rec.name);
        S.competingPhases.push({
          id: S.nextId++,
          name: rec.name,
          formula: rec.formula || _feCountsToFormula(fu),
          counts: { ...rec.counts },
          fuCounts: fu,
          zFu: Math.max(1, zFu || 1),
          totalAtoms: rec.totalAtoms,
          rec,
          checked: true,
          source: rec.name
        });
        addedPhases++;
      }
    });
    _feNormalizeElementRefsAndThermodynamics();
    renderFormationEnergyAll();
    if (typeof showToast === "function") {
      const msg = (addedRefs || addedPhases)
        ? `Loaded ${addedRefs ? `${addedRefs} elemental ref(s) μ⁰` : ""}${addedRefs && addedPhases ? " & " : ""}${addedPhases ? `${addedPhases} competing phase(s)` : ""}!`
        : "No single-element refs or competing phase CASTEP runs detected.";
      showToast(msg, (addedRefs || addedPhases) ? "success" : "warn");
    }
    return;
  }

  if (role === "pristine") {
    parsed.forEach(rec => {
      S.pristines.push({ ...rec, id: S.nextId++, isDemo: false });
    });
    _feNormalizeElementRefsAndThermodynamics();
    renderFormationEnergyAll();
    if (typeof showToast === "function") showToast(`Loaded ${parsed.length} Pristine host calculation(s).`, "success");
    return;
  }

  // role === "defect" (auto-detects Pristine + Defects + pure Elemental Refs + Competing Phases if dropped together!)
  let addedPrist = 0, addedCases = 0, addedRefs = 0, addedPhases = 0;
  const hostElCount = S.pristines[0] ? Object.keys(S.pristines[0].counts || {}).length : 0;
  for (const rec of parsed) {
    const els = Object.keys(rec.counts || {});
    const nameSuggestsRef = /\b(ref|bulk|elem|gas|crystal|alpha|black|bcc|fcc|hcp|diamond|n2|o2|h2|mu0|phase|competing|secondary)\b/i.test(rec.name);
    const nameSuggestsDef = /defect|vac|v_|sub|inter|dop|\bimp\b/i.test(rec.name);
    if (els.length === 1 && rec.totalAtoms > 0 && !nameSuggestsDef && (nameSuggestsRef || hostElCount >= 2)) {
      const eObj = _feSelectPreferredEnergy(rec, S.energyPref);
      if (Number.isFinite(eObj.val)) {
        const el = els[0];
        const prev = S.elementRefs[el] || { slopeA: 0, constB: 0, minMu: null, maxMu: 0 };
        S.elementRefs[el] = {
          ...prev,
          mu0: eObj.val / rec.totalAtoms,
          refRec: rec,
          sourceKind: "ca_folder",
          source: `${rec.name} (${rec.totalAtoms} at.)`
        };
        addedRefs++;
        continue;
      }
    }
    if (els.length >= 2 && rec.totalAtoms > 0 && !nameSuggestsDef && nameSuggestsRef && !/pristine|perfect|host|pure|ideal/i.test(rec.name)) {
      const eObj = _feSelectPreferredEnergy(rec, S.energyPref);
      if (Number.isFinite(eObj.val)) {
        const { fu, zFu } = _feCountsReduceGcd(rec.counts);
        S.competingPhases.push({
          id: S.nextId++,
          name: rec.name,
          formula: rec.formula || _feCountsToFormula(fu),
          counts: { ...rec.counts },
          fuCounts: fu,
          zFu: Math.max(1, zFu || 1),
          totalAtoms: rec.totalAtoms,
          rec,
          checked: true,
          source: rec.name
        });
        addedPhases++;
        continue;
      }
    }
    if (/^(pristine|perfect|host|pure|ideal|bulk_host)(?:[_\-\s]|$)/i.test(rec.name) && !nameSuggestsDef) {
      S.pristines.push({ ...rec, id: S.nextId++, isDemo: false });
      addedPrist++;
    } else {
      const sty = FE_DEFAULT_LINE_PALETTE[S.cases.length % FE_DEFAULT_LINE_PALETTE.length];
      S.cases.push({
        ...rec,
        id: S.nextId++,
        defectLabel: rec.name,
        deltaN: {},
        checked: true,
        color: sty.color,
        dash: sty.dash,
        width: 2.0,
        vbmEv: rec.parsedVbmEv ?? S.hostVbmEv ?? 0,
        egapEv: rec.parsedEgapEv ?? S.hostEgapEv ?? 2.0,
        dVAlign: 0,
        eCorrQ: 0,
        degeneracy: 1,
        isDemo: false
      });
      addedCases++;
    }
  }
  _feNormalizeElementRefsAndThermodynamics();
  // Auto-select two-panel Final E & Formation E profile (a)(b) when comparing multiple doped/polymorph configurations of the same stoichiometry
  if (!S.activeDemo && !S.summary?.hasFieldSweep && S.cases.length >= 2) {
    const firstDnSig = JSON.stringify(Object.entries(S.cases[0].deltaN || {}).sort());
    const allSameDn = S.cases.every(c => JSON.stringify(Object.entries(c.deltaN || {}).sort()) === firstDnSig);
    if (allSameDn && firstDnSig !== "[]") {
      S.activeView = "stab_profile";
    }
  }
  renderFormationEnergyAll();
  if (typeof showToast === "function") {
    showToast(`Loaded ${addedCases} case(s)${addedPrist ? `, ${addedPrist} pristine` : ""}${addedRefs ? `, ${addedRefs} ref(s)` : ""}${addedPhases ? `, ${addedPhases} phase(s)` : ""}.`, "success");
  }
}

function clearFormationEnergyData() {
  const S = window.FE_STUDIO_STATE;
  S.pristines = [];
  S.cases = [];
  S.elementRefs = {};
  S.competingPhases = [];
  S.multiphaseInfo = null;
  S.activeDemo = "";
  S.resolvedAutoEnergyKey = "auto";
  S.axisElement = "Mo";
  S.muMin = -1.52;
  S.muMax = 0.0;
  S.boundX = -1.02;
  S.boundLabel = "Mid";
  S.leftLabel = "Left Limit";
  S.rightLabel = "Right Limit";
  S.showBoundLine = false;
  S.diagnostics = null;
  S.summary = null;
  S.ctlResult = null;
  S.bindingResult = null;
  S.neutralityResult = null;
  S.arrheniusResult = null;
  S.bindingComplexId = null;
  S.bindingAId = null;
  S.bindingBId = null;
  if (typeof PlotViewportEngine !== "undefined") PlotViewportEngine.reset("fe-main-canvas");
  renderFormationEnergyAll();
  if (typeof showToast === "function") showToast("Cleared Formation Energy workspace.", "info");
}
window.clearFormationEnergyData = clearFormationEnergyData;

function importActiveCastepJobToFe(role = "defect") {
  const job = typeof getActiveCastepJob === "function" ? getActiveCastepJob() : null;
  if (!job) {
    if (typeof showToast === "function") showToast("No active CASTEP job open in Data Analysis.", "warn");
    return;
  }
  const rec = _feParseCastepCaseTexts(job.seed || job.name || "CastAn_Job", {
    castep: job.castep_text || "",
    cell: job.cell_text || "",
    param: job.param_text || ""
  });
  rec.source = "CastAn Active Job";
  _feIngestParsedRecords([rec], role, true);
}
window.importActiveCastepJobToFe = importActiveCastepJobToFe;

function loadFormationEnergyDemo(mode = "mosi2n2p2") {
  const S = window.FE_STUDIO_STATE;
  S.pristines = [];
  S.cases = [];
  S.elementRefs = {};
  S.competingPhases = [];
  S.multiphaseInfo = null;
  S.stabilityResult = null;
  S.selectedCustomDmu = null;
  S.selectedCustomLabel = "";
  S.selectedRegimeKey = "right";
  S.hostScaleMode = "auto";
  S.hostScaleOverride = null;
  S.polyAxisA = "";
  S.polyAxisB = "";
  S.polySliceVal = null;
  S.ctlResult = null;
  S.bindingResult = null;
  S.neutralityResult = null;
  S.arrheniusResult = null;
  S.bindingComplexId = null;
  S.bindingAId = null;
  S.bindingBId = null;
  S.tab5Mode = "auto";
  S.useChargeNeutrality = false;
  S.gasTempCorrEnabled = false;
  S.concNSite = null;
  S.concDimMode = "auto";
  S.concDegeneracy = 1;
  S.concDSvibKb = 0;
  S.nextId = 1;
  if (typeof PlotViewportEngine !== "undefined") PlotViewportEngine.reset("fe-main-canvas");

  if (mode === "charged_ctl") {
    // Phase 2 Charged Defects, CTLs ε(q1/q2), Complex Binding E_b & Self-Consistent Charge Neutrality Demo
    // Includes exact Phase 2 verification benchmark: V_X (E_f(0)=2.0, E_f(+1,0)=1.2, E_f(-1,0)=3.6 across E_g=2.0 -> ε(+1/0)=0.80, ε(0/-1)=1.60 eV)
    const muMo0 = -1924.800, muS0 = -286.300;
    const hostDHfFu = -2.70;
    const hostCounts = { Mo: 16, S: 32 };
    const ePrist = 16 * (muMo0 + 2 * muS0 + hostDHfFu);
    S.pristines.push({
      id: S.nextId++,
      name: "Pristine_MoS2_4x4",
      folder: "MoS2_Charged_Pristine",
      formula: "Mo16S32",
      counts: { ...hostCounts },
      totalAtoms: 48,
      cellVolumeA3: 2480.0,
      areaAbA2: 138.0,
      is2DSlab: true,
      energyEv: ePrist, corrEv: ePrist, zeroKEv: ePrist, freeEv: ePrist,
      xcCode: "PBE", cutoffEv: 600, speciesPots: { Mo: "Mo_00PBE.usp", S: "S_00PBE.usp" },
      chargeQ: 0, efieldVec: [0, 0, 0], paramVal: null, paramSource: "name", converged: true,
      isDemo: true, source: "Demo (Charged Defects & CTL Benchmark)"
    });
    S.elementRefs = {
      Mo: { mu0: muMo0, slopeA: 1.0, constB: 0.0, minMu: -2.70, maxMu: 0.0, sourceKind: "demo", source: "BCC Mo (CASTEP)" },
      S:  { mu0: muS0,  slopeA: -0.5, constB: -1.35, minMu: -1.35, maxMu: 0.0, sourceKind: "demo", source: "α-S8 / S2 Gas" }
    };
    const chargedDefs = [
      // Exact benchmark amphoteric defect V_X: ε(+1/0) = 0.80 eV, ε(0/-1) = 1.60 eV across E_g = 2.00 eV!
      { label: "V_X+1", base: "V_X", delta: { S: -1 }, q: +1, ef0MoRich: 1.20, dV: 0.00, eCorr: 0.14, color: "#1d4ed8", dash: [] },
      { label: "V_X^0", base: "V_X", delta: { S: -1 }, q:  0, ef0MoRich: 2.00, dV: 0.00, eCorr: 0.00, color: "#1d4ed8", dash: [] },
      { label: "V_X-1", base: "V_X", delta: { S: -1 }, q: -1, ef0MoRich: 3.60, dV: 0.00, eCorr: 0.14, color: "#1d4ed8", dash: [] },
      // Sulfur vacancy V_S (shallow donor + deep acceptor)
      { label: "V_S+1", base: "V_S", delta: { S: -1 }, q: +1, ef0MoRich: 0.65, dV: 0.02, eCorr: 0.12, color: "#0f766e", dash: [] },
      { label: "V_S^0", base: "V_S", delta: { S: -1 }, q:  0, ef0MoRich: 1.00, dV: 0.00, eCorr: 0.00, color: "#0f766e", dash: [] },
      { label: "V_S-1", base: "V_S", delta: { S: -1 }, q: -1, ef0MoRich: 2.85, dV: -0.02, eCorr: 0.12, color: "#0f766e", dash: [] },
      // Molybdenum vacancy V_Mo (deep multi-acceptor 0/-1/-2)
      { label: "V_Mo^0", base: "V_Mo", delta: { Mo: -1 }, q:  0, ef0MoRich: 4.10, dV: 0.00, eCorr: 0.00, color: "#dc2626", dash: [] },
      { label: "V_Mo-1", base: "V_Mo", delta: { Mo: -1 }, q: -1, ef0MoRich: 4.75, dV: 0.00, eCorr: 0.15, color: "#dc2626", dash: [] },
      { label: "V_Mo-2", base: "V_Mo", delta: { Mo: -1 }, q: -2, ef0MoRich: 6.10, dV: 0.00, eCorr: 0.56, color: "#dc2626", dash: [] },
      // Isolated antisite Mo_S^0 & bound defect complex (V_S + Mo_S -> V_S-Mo_S with E_b = 1.00 + 2.95 - 3.33 = +0.62 eV!)
      { label: "Mo_S^0",     base: "Mo_S",     delta: { Mo: +1, S: -1 }, q: 0, ef0MoRich: 2.95, dV: 0.00, eCorr: 0.00, color: "#7c3aed", dash: [8, 4] },
      { label: "V_S-Mo_S^0", base: "V_S-Mo_S", delta: { Mo: +1, S: -2 }, q: 0, ef0MoRich: 3.33, dV: 0.00, eCorr: 0.00, color: "#b45309", dash: [10, 3, 2, 3] }
    ];
    let idVs0 = null, idMoS0 = null, idComplex = null;
    chargedDefs.forEach(item => {
      const counts = { ...hostCounts };
      let muSumMoRich = 0;
      Object.entries(item.delta).forEach(([el, dn]) => {
        counts[el] = (counts[el] || 0) + dn;
        const ref = S.elementRefs[el];
        muSumMoRich += dn * (ref.mu0 + ref.constB);
      });
      // E_f(q, E_F=0) = E_def - E_prist - Σ Δn_i μ_i + q*(VBM + dV) + eCorr  =>  E_def = E_prist + ef0 + Σ Δn_i μ_i - q*dV - eCorr
      const eDef = ePrist + item.ef0MoRich + muSumMoRich - item.q * item.dV - item.eCorr;
      const cid = S.nextId++;
      if (item.label === "V_S^0") idVs0 = cid;
      if (item.label === "Mo_S^0") idMoS0 = cid;
      if (item.label === "V_S-Mo_S^0") idComplex = cid;
      S.cases.push({
        id: cid,
        name: item.label,
        defectLabel: item.label,
        defaultLabel: item.label,
        baseDefect: item.base,
        folder: `MoS2_Charged/${item.label}`,
        formula: _feCountsToFormula(counts),
        counts,
        totalAtoms: Object.values(counts).reduce((a, b) => a + b, 0),
        cellVolumeA3: 2480.0,
        deltaN: { ...item.delta },
        energyEv: eDef, corrEv: eDef, zeroKEv: eDef, freeEv: eDef,
        xcCode: "PBE", cutoffEv: 600, speciesPots: { Mo: "Mo_00PBE.usp", S: "S_00PBE.usp" },
        chargeQ: item.q, dVAlign: item.dV, eCorrQ: item.eCorr, degeneracy: 1,
        efieldVec: [0, 0, 0], paramVal: null, paramSource: "name", converged: true,
        checked: true, color: item.color, dash: item.dash, width: 2.2,
        vbmEv: 0, egapEv: 2.00,
        isDemo: true, source: "Demo (Charged Defects & CTLs)"
      });
    });
    S.hostEgapEv = 2.00;
    S.hostVbmEv = 0.00;
    S.fermiEv = 1.00;
    S.tempK = 1000;
    S.concDimMode = "2d";
    S.concNSite = 1e15;
    S.concPlotMode = "arrhenius_T";
    S.useChargeNeutrality = true;
    S.bindingAId = idVs0;
    S.bindingBId = idMoS0;
    S.bindingComplexId = idComplex;
    S.axisElement = "Mo";
    S.muMin = -2.70;
    S.muMax = 0.00;
    S.leftLabel = "S-rich";
    S.rightLabel = "Mo-rich";
    S.showBoundLine = false;
    S.clipAtBound = false;
    S.activeDemo = "charged_ctl";
    S.tab5Mode = "ctl";
    S.activeView = "field_sweep";
    _feNormalizeElementRefsAndThermodynamics({ preserveCustomSlopes: true });
    renderFormationEnergyAll();
    if (typeof showToast === "function") showToast("Loaded Charged Defects, CTLs ε(q₁/q₂), Complex Binding E_b & Charge Neutrality Benchmark!", "success");
    return;
  }

  if (mode === "mos2_binary") {
    // 2H-MoS2 Binary Thermodynamic Benchmark (ΔH_f = -2.70 eV/f.u. -> Mo-rich: Δμ_Mo=0, Δμ_S=-1.35; S-rich: Δμ_S=0, Δμ_Mo=-2.70)
    const muMo0 = -1924.800, muS0 = -286.300;
    const hostDHfFu = -2.70;
    const hostCounts = { Mo: 16, S: 32 }; // 4x4x1 supercell (16 f.u.)
    const ePrist = 16 * (muMo0 + 2 * muS0 + hostDHfFu);
    S.pristines.push({
      id: S.nextId++,
      name: "Pristine_MoS2_4x4",
      folder: "MoS2_4x4_Pristine",
      formula: "Mo16S32",
      counts: { ...hostCounts },
      totalAtoms: 48,
      cellVolumeA3: 2480.0,
      areaAbA2: 138.0,
      is2DSlab: true,
      energyEv: ePrist, corrEv: ePrist, zeroKEv: ePrist, freeEv: ePrist,
      xcCode: "PBE", cutoffEv: 600, speciesPots: { Mo: "Mo_00PBE.usp", S: "S_00PBE.usp" },
      chargeQ: 0, efieldVec: [0, 0, 0], paramVal: null, paramSource: "name", converged: true,
      isDemo: true, source: "Demo (2H-MoS2 Binary Benchmark)"
    });
    S.elementRefs = {
      Mo: { mu0: muMo0, slopeA: 1.0, constB: 0.0, minMu: -2.70, maxMu: 0.0, sourceKind: "demo", source: "BCC Mo (CASTEP)" },
      S:  { mu0: muS0,  slopeA: -0.5, constB: -1.35, minMu: -1.35, maxMu: 0.0, sourceKind: "demo", source: "α-S8 (CASTEP)" }
    };
    const mos2Defects = [
      { label: "V_S",   delta: { S: -1 },          efMoRich: 1.32, color: "#1d4ed8", dash: [] },
      { label: "V_S2",  delta: { S: -2 },          efMoRich: 2.58, color: "#0ea5e9", dash: [8, 4] },
      { label: "V_Mo",  delta: { Mo: -1 },         efMoRich: 4.88, color: "#dc2626", dash: [2, 3] },
      { label: "Mo_S",  delta: { Mo: +1, S: -1 },  efMoRich: 3.15, color: "#0f766e", dash: [10, 3, 2, 3] },
      { label: "S_Mo",  delta: { S: +1, Mo: -1 },  efMoRich: 6.42, color: "#7c3aed", dash: [8, 4] },
      { label: "Mo_S2", delta: { Mo: +1, S: -2 },  efMoRich: 3.74, color: "#b45309", dash: [2, 3] }
    ];
    mos2Defects.forEach(item => {
      const counts = { ...hostCounts };
      let muSumMoRich = 0;
      Object.entries(item.delta).forEach(([el, dn]) => {
        counts[el] = (counts[el] || 0) + dn;
        const ref = S.elementRefs[el];
        muSumMoRich += dn * (ref.mu0 + ref.constB);
      });
      const eDef = ePrist + item.efMoRich + muSumMoRich;
      S.cases.push({
        id: S.nextId++,
        name: item.label,
        defectLabel: item.label,
        defaultLabel: item.label,
        folder: `MoS2_Defects/${item.label}`,
        formula: _feCountsToFormula(counts),
        counts,
        totalAtoms: Object.values(counts).reduce((a, b) => a + b, 0),
        cellVolumeA3: 2480.0,
        deltaN: { ...item.delta },
        energyEv: eDef, corrEv: eDef, zeroKEv: eDef, freeEv: eDef,
        xcCode: "PBE", cutoffEv: 600, speciesPots: { Mo: "Mo_00PBE.usp", S: "S_00PBE.usp" },
        chargeQ: 0, efieldVec: [0, 0, 0], paramVal: null, paramSource: "name", converged: true,
        checked: true, color: item.color, dash: item.dash, width: 2.1,
        vbmEv: 0, egapEv: 1.72, eCorrQ: 0,
        isDemo: true, source: "Demo (2H-MoS2 Binary Benchmark)"
      });
    });
    S.axisElement = "Mo";
    S.muMin = -2.70;
    S.muMax = 0.00;
    S.boundX = -1.35;
    S.boundLabel = "Mid";
    S.leftLabel = "S-rich";
    S.rightLabel = "Mo-rich";
    S.showBoundLine = false;
    S.clipAtBound = false;
    S.activeDemo = "mos2_binary";
    S.activeView = "chem_pot";
    _feNormalizeElementRefsAndThermodynamics({ preserveCustomSlopes: true });
    renderFormationEnergyAll();
    if (typeof showToast === "function") showToast("Loaded 2H-MoS₂ Binary Thermodynamic Benchmark (ΔH_f = −2.70 eV/f.u.)!", "success");
    return;
  }

  if (mode === "mosse_efield") {
    // 9-point Electric-Field Sweep on Janus MoSSe Vacancy & Pure Sheet (-0.8 to +0.8 V/Å)
    const fields = [-0.8, -0.6, -0.4, -0.2, 0.0, 0.2, 0.4, 0.6, 0.8];
    const refCounts = { Mo: 16, S: 16, Se: 16 };
    const ePrist0 = -43520.400;
    const muMo0 = -1924.800, muS0 = -286.300, muSe0 = -254.950;
    // Pristine MoSSe sheet response to E_z (intrinsic dipole p_z > 0 + polarizability alpha_z)
    fields.forEach(ez => {
      const ePrist = ePrist0 - 0.145 * ez - 0.195 * ez * ez;
      S.pristines.push({
        id: S.nextId++, name: `Pristine_MoSSe_Ez_${ez >= 0 ? "+" : ""}${ez.toFixed(1)}`,
        folder: `MoSSe_Pristine/E_${ez.toFixed(1)}`, formula: "Mo16S16Se16", counts: { ...refCounts },
        totalAtoms: 48, energyEv: ePrist, corrEv: ePrist, zeroKEv: ePrist, freeEv: ePrist,
        chargeQ: 0, efieldVec: [0, 0, ez], paramVal: ez, paramSource: "EXTERNAL_EFIELD", converged: true,
        isDemo: true, source: "Demo (CASTEP)"
      });
    });

    // Compare S-vacancy (V_S), Se-vacancy (V_Se), and S->Se antisite (Se_S) across fields
    const defectSpecs = [
      { key: "V_S", label: "V_S", counts: { Mo: 16, S: 15, Se: 16 }, ef0MoRich: 1.54, pShift: +0.085, color: "#1d4ed8", dash: [] },
      { key: "V_Se", label: "V_Se", counts: { Mo: 16, S: 16, Se: 15 }, ef0MoRich: 1.28, pShift: -0.095, color: "#dc2626", dash: [8, 4] },
      { key: "Se_S", label: "Se_S", counts: { Mo: 16, S: 15, Se: 17 }, ef0MoRich: 0.42, pShift: -0.140, color: "#0f766e", dash: [10, 3, 2, 3] },
      { key: "V_Mo", label: "V_Mo", counts: { Mo: 15, S: 16, Se: 16 }, ef0MoRich: 4.82, pShift: +0.110, color: "#7c3aed", dash: [2, 3] }
    ];
    defectSpecs.forEach(sp => {
      const dMo = sp.counts.Mo - refCounts.Mo;
      const dS = sp.counts.S - refCounts.S;
      const dSe = sp.counts.Se - refCounts.Se;
      fields.forEach(ez => {
        const ePrist = ePrist0 - 0.145 * ez - 0.195 * ez * ez;
        const efVal = sp.ef0MoRich + sp.pShift * ez - 0.042 * ez * ez;
        const eDef = ePrist + efVal + dMo * muMo0 + dS * muS0 + dSe * muSe0;
        S.cases.push({
          id: S.nextId++,
          name: `${sp.label}_E_${ez >= 0 ? "+" : ""}${ez.toFixed(1)}`,
          defectLabel: sp.label,
          defaultLabel: sp.label,
          folder: `MoSSe_${sp.label}/E_${ez.toFixed(1)}`,
          formula: _feCountsToFormula(sp.counts),
          counts: { ...sp.counts },
          deltaN: { Mo: dMo, S: dS, Se: dSe },
          energyEv: eDef, corrEv: eDef, zeroKEv: eDef, freeEv: eDef,
          chargeQ: 0, efieldVec: [0, 0, ez], paramVal: ez, paramSource: "EXTERNAL_EFIELD", converged: true,
          checked: true, color: sp.color, dash: sp.dash, width: 2.1, vbmEv: 0, egapEv: 1.47, eCorrQ: 0,
          isDemo: true, source: "Demo (CASTEP E-Field)"
        });
      });
    });

    const dHf = (ePrist0 / 16) - (muMo0 + muS0 + muSe0); // negative formation enthalpy per f.u. (~ -2.4 eV/f.u. benchmark)
    S.elementRefs = {
      Mo: { mu0: muMo0, slopeA: 1.0, constB: 0.0, minMu: -1.60, maxMu: 0.0, sourceKind: "demo", source: "BCC Mo (Demo)" },
      S:  { mu0: muS0,  slopeA: -0.5, constB: -0.80, minMu: -0.80, maxMu: 0.0, sourceKind: "demo", source: "α-S8 (Demo)" },
      Se: { mu0: muSe0, slopeA: -0.5, constB: -0.80, minMu: -0.80, maxMu: 0.0, sourceKind: "demo", source: "Trigonal Se (Demo)" }
    };
    // Make E_f at Mo-rich match sp.ef0MoRich cleanly by setting host dHf consistent or using exact μ_i
    // Note: E_prist0 matches 16*(muMo0 + muS0 + muSe0 + dHf_fu) if calibrated; calibrate ePrist relative to mu0:
    const targetDHfFu = -1.60;
    const calE0 = 16 * (muMo0 + muS0 + muSe0 + targetDHfFu);
    const shift = calE0 - ePrist0;
    S.pristines.forEach(p => { p.energyEv += shift; p.corrEv += shift; p.zeroKEv += shift; p.freeEv += shift; });
    S.cases.forEach(c => { c.energyEv += shift; c.corrEv += shift; c.zeroKEv += shift; c.freeEv += shift; });

    S.axisElement = "Mo";
    S.muMin = -1.60;
    S.muMax = 0.00;
    S.boundX = -0.80;
    S.boundLabel = "Balanced";
    S.leftLabel = "S/Se-rich";
    S.rightLabel = "Mo-rich";
    S.showBoundLine = false;
    S.clipAtBound = false;
    S.activeDemo = "mosse_efield";
    S.activeView = "field_sweep";
    _feNormalizeElementRefsAndThermodynamics({ preserveCustomSlopes: true });
    renderFormationEnergyAll();
    if (typeof showToast === "function") showToast("Loaded Janus MoSSe Electric-Field Formation Energy Demo (−0.8 to +0.8 V/Å)!", "success");
    return;
  }

  // Default Benchmark Demo: Janus MoSi2N2P2 Defect Formation Energy Landscape (15 Native Point Defects!)
  // Matches thermodynamic boundary conditions & exact slopes of MoSi2N2P2 (N-rich -> P-rich boundary -1.02 eV -> Mo-rich 0.00 eV)
  const muMo0 = -1924.800, muSi0 = -108.450, muN0 = -273.650, muP0 = -183.120;
  // Thermodynamic tie-line along μ_Mo ∈ [-1.52, 0.00]:
  //   Δμ_Mo(x) = x, Δμ_Si(x) = x, Δμ_N(x) = -0.75*x - 1.14, Δμ_P(x) = -0.75*x - 0.765
  // Note sum n_i Δμ_i = (1+2)*x + 2*(-0.75*x - 1.14) + 2*(-0.75*x - 0.765) = -3.81 eV/f.u. = ΔH_f(MoSi2N2P2)!
  // At x = -1.52 eV -> Δμ_N = 0.00 (N-rich!). At x = -1.02 eV -> Δμ_P = 0.00 (P-rich!). At x = 0.00 -> Δμ_Mo = 0.00 (Mo-rich!).
  const hostCounts = { Mo: 16, Si: 32, N: 32, P: 32 }; // 4x4 supercell (16 f.u.)
  const hostDHfPerFu = -3.81;
  const ePrist = 16 * (muMo0 + 2 * muSi0 + 2 * muN0 + 2 * muP0 + hostDHfPerFu);
  S.pristines.push({
    id: S.nextId++,
    name: "Pristine_MoSi2N2P2_4x4",
    folder: "MoSi2N2P2_4x4_Pristine",
    formula: "Mo16Si32N32P32",
    counts: { ...hostCounts },
    totalAtoms: 112,
    energyEv: ePrist, corrEv: ePrist, zeroKEv: ePrist, freeEv: ePrist,
    chargeQ: 0, efieldVec: [0, 0, 0], paramVal: 0, paramSource: "name", converged: true,
    isDemo: true, source: "Demo (MoSi2N2P2 Supercell)"
  });

  S.elementRefs = {
    Mo: { mu0: muMo0, slopeA: 1.00,  constB: 0.000, minMu: -1.52, maxMu: 0.0, sourceKind: "demo", source: "BCC Mo (CASTEP)" },
    Si: { mu0: muSi0, slopeA: 1.00,  constB: 0.000, minMu: -1.52, maxMu: 0.0, sourceKind: "demo", source: "Diamond Si (CASTEP)" },
    N:  { mu0: muN0,  slopeA: -0.75, constB: -1.140, minMu: -1.52, maxMu: 0.0, sourceKind: "demo", source: "α-N2 (CASTEP)" },
    P:  { mu0: muP0,  slopeA: -0.75, constB: -0.765, minMu: -1.02, maxMu: 0.0, sourceKind: "demo", source: "Black P (CASTEP)" }
  };

  // Evaluate defect energy cleanly so E_f(x) at x=0 matches exact CASTEP values from benchmark plot
  const defectCatalog = [
    { label: "V_N1",  delta: { N: -1 },          efAt0: 1.97, validMin: -1.52, color: "#0f172a", dash: [] },
    { label: "V_N2",  delta: { N: -1 },          efAt0: 2.67, validMin: -1.52, color: "#475569", dash: [8, 4] },
    { label: "V_P1",  delta: { P: -1 },          efAt0: 1.04, validMin: -1.02, color: "#1d4ed8", dash: [] },
    { label: "V_P2",  delta: { P: -1 },          efAt0: 1.83, validMin: -1.02, color: "#0ea5e9", dash: [8, 4] },
    { label: "V_Si1", delta: { Si: -1 },         efAt0: 4.70, validMin: -1.52, color: "#15803d", dash: [10, 3, 2, 3] },
    { label: "V_Si2", delta: { Si: -1 },         efAt0: 3.80, validMin: -1.02, color: "#22c55e", dash: [2, 3] },
    { label: "V_Mo",  delta: { Mo: -1 },         efAt0: 5.40, validMin: -1.52, color: "#dc2626", dash: [2, 3] },
    { label: "P_N1",  delta: { P: +1, N: -1 },   efAt0: 2.06, validMin: -1.02, color: "#d946ef", dash: [10, 3, 2, 3] },
    { label: "P_N2",  delta: { P: +1, N: -1 },   efAt0: 2.83, validMin: -1.02, color: "#ec4899", dash: [2, 3] },
    { label: "N_P1",  delta: { N: +1, P: -1 },   efAt0: 2.04, validMin: -1.02, color: "#6b21a8", dash: [10, 3, 2, 3] },
    { label: "N_P2",  delta: { N: +1, P: -1 },   efAt0: 2.66, validMin: -1.02, color: "#581c87", dash: [2, 3] },
    { label: "Mo_N2", delta: { Mo: +1, N: -1 },  efAt0: 5.07, validMin: -1.52, color: "#7f1d1d", dash: [10, 3, 2, 3] },
    { label: "Mo_P2", delta: { Mo: +1, P: -1 },  efAt0: 4.74, validMin: -1.02, color: "#64748b", dash: [8, 4] },
    { label: "N_Mo",  delta: { N: +1, Mo: -1 },  efAt0: 6.62, validMin: -1.52, color: "#0f766e", dash: [8, 4] },
    { label: "P_Mo",  delta: { P: +1, Mo: -1 },  efAt0: 6.06, validMin: -1.02, color: "#c2410c", dash: [10, 3, 2, 3] }
  ];

  defectCatalog.forEach(item => {
    const counts = { ...hostCounts };
    let mu0SumAt0 = 0;
    Object.entries(item.delta).forEach(([el, dn]) => {
      counts[el] = (counts[el] || 0) + dn;
      const ref = S.elementRefs[el];
      mu0SumAt0 += dn * (ref.mu0 + ref.constB);
    });
    const eDef = ePrist + item.efAt0 + mu0SumAt0;
    S.cases.push({
      id: S.nextId++,
      name: item.label,
      defectLabel: item.label,
      defaultLabel: item.label,
      folder: `MoSi2N2P2_Defects/${item.label}`,
      formula: _feCountsToFormula(counts),
      counts,
      deltaN: { ...item.delta },
      energyEv: eDef, corrEv: eDef, zeroKEv: eDef, freeEv: eDef,
      chargeQ: 0, efieldVec: [0, 0, 0], paramVal: null, paramSource: "name", converged: true,
      checked: true, color: item.color, dash: item.dash, width: 2.1,
      validMinMu: item.validMin,
      vbmEv: 0, egapEv: 0.72, eCorrQ: 0,
      isDemo: true, source: "Demo (MoSi2N2P2 Benchmark)"
    });
  });

  S.axisElement = "Mo";
  S.muMin = -1.52;
  S.muMax = 0.00;
  S.boundX = -1.02;
  S.boundLabel = "P-rich";
  S.leftLabel = "N-rich";
  S.rightLabel = "Mo-rich";
  S.showBoundLine = true;
  S.clipAtBound = true;
  S.activeDemo = "mosi2n2p2";
  S.activeView = "chem_pot";
  _feNormalizeElementRefsAndThermodynamics({ preserveCustomSlopes: true });
  renderFormationEnergyAll();
  if (typeof showToast === "function") showToast("Loaded Janus MoSi₂N₂P₂ Defect Formation Energy Benchmark (15 Defects)!", "success");
}
window.loadFormationEnergyDemo = loadFormationEnergyDemo;

// ============================================================================
// 3. Core Thermodynamic & Electric-Field Formation Energy Solver
// ============================================================================

function _feMatchPristineForCase(c) {
  const S = window.FE_STUDIO_STATE;
  if (!S.pristines.length) return null;
  if (S.pristines.length === 1) return S.pristines[0];

  // Match by exact / closest external electric field E_z (or sweep parameter) if multiple pristine runs loaded!
  if (Number.isFinite(c.paramVal)) {
    let best = S.pristines[0];
    let bestD = Infinity;
    for (const p of S.pristines) {
      if (!Number.isFinite(p.paramVal)) continue;
      const d = Math.abs(p.paramVal - c.paramVal);
      if (d < bestD) { bestD = d; best = p; }
    }
    if (bestD < 1e9) return best;
  }
  return S.pristines[0];
}

function _feNormalizeElementRefsAndThermodynamics(opts = {}) {
  const S = window.FE_STUDIO_STATE;
  const elementsSet = new Set();
  const pseudoAtomPool = {};
  const allRecs = [...S.pristines, ...S.cases];
  allRecs.forEach(r => {
    Object.keys(r.counts || {}).forEach(el => elementsSet.add(el));
    Object.entries(r.pseudoAtoms || {}).forEach(([el, val]) => {
      if (Number.isFinite(val)) pseudoAtomPool[el] = val;
    });
  });
  Object.entries(S.elementRefs || {}).forEach(([el, r]) => {
    if (r?.sourceKind === "manual") elementsSet.add(el);
    if (r?.sourceKind === "ca_folder" && r.refRec) {
      Object.entries(r.refRec.pseudoAtoms || {}).forEach(([pel, val]) => {
        if (Number.isFinite(val)) pseudoAtomPool[pel] = val;
      });
    }
  });
  (S.competingPhases || []).forEach(p => {
    Object.keys(p.counts || {}).forEach(el => elementsSet.add(el));
    Object.entries(p.rec?.pseudoAtoms || {}).forEach(([pel, val]) => {
      if (Number.isFinite(val)) pseudoAtomPool[pel] = val;
    });
  });
  const els = Array.from(elementsSet);
  if (!els.length) {
    S.diagnostics = null;
    S.summary = null;
    S.multiphaseInfo = null;
    return;
  }

  // Resolve ONE consistent energy convention across ALL runs when energyPref === "auto"
  let effectivePref = S.energyPref || "auto";
  if (effectivePref === "auto") {
    const checkRecs = [...S.pristines, ...S.cases, ...(S.competingPhases || []).map(p => p.rec).filter(Boolean)];
    Object.values(S.elementRefs || {}).forEach(r => {
      if (r?.sourceKind === "ca_folder" && r.refRec) checkRecs.push(r.refRec);
    });
    const fieldMap = { disp: "dispEv", corrected: "corrEv", zeroK: "zeroKEv", final: "energyEv", free: "freeEv" };
    const order = ["disp", "corrected", "zeroK", "final", "free"];
    let resolved = "corrected";
    if (checkRecs.length) {
      const common = order.find(k => checkRecs.every(r => Number.isFinite(r[fieldMap[k]])));
      if (common) resolved = common;
      else {
        let bestCnt = -1;
        for (const k of order) {
          const cnt = checkRecs.filter(r => Number.isFinite(r[fieldMap[k]])).length;
          if (cnt > bestCnt) { bestCnt = cnt; resolved = k; }
        }
      }
    }
    effectivePref = resolved;
    S.resolvedAutoEnergyKey = resolved;
  } else {
    S.resolvedAutoEnergyKey = effectivePref;
  }

  // Prune orphaned auto-estimated refs or update mu0 consistently per element (3-Tier Resolver!)
  const refP = S.pristines[0] || null;
  const hostCounts = refP ? (refP.counts || {}) : {};
  const { fu: hostFuCounts, zFu } = _feCountsReduceGcd(hostCounts);
  const hostEls = Object.keys(hostFuCounts);
  const chemDb = window.CASTEP_CHEM_POT_DB || null;

  els.forEach(el => {
    const prev = S.elementRefs[el];
    if (prev && prev.sourceKind === "ca_folder" && prev.refRec && prev.refRec.totalAtoms > 0) {
      const eObj = _feSelectPreferredEnergy(prev.refRec, effectivePref);
      if (Number.isFinite(eObj.val)) prev.mu0 = eObj.val / prev.refRec.totalAtoms;
    } else if (!prev || (prev.sourceKind !== "manual" && prev.sourceKind !== "demo" && prev.sourceKind !== "ca_folder" && prev.sourceKind !== "auto_calibrated")) {
      const isDopant = hostEls.length > 0 && !hostFuCounts[el];
      // Tier 1b: Check Permanent Saved Lab CASTEP Ref DB matching (element, XC, cutoff, SPECIES_POT)
      const labMatch = chemDb ? chemDb.lookupSavedLabRef(el, refP) : null;
      if (labMatch && Number.isFinite(labMatch.mu0)) {
        S.elementRefs[el] = {
          mu0: labMatch.mu0,
          slopeA: prev?.slopeA || 0,
          constB: prev?.constB || 0,
          minMu: null,
          maxMu: 0,
          sourceKind: "saved_lab_db",
          source: `Saved Lab DB (${labMatch.xcCode}${labMatch.cutoffEv ? `/${labMatch.cutoffEv}eV` : ""})${isDopant ? " • Dopant" : ""}`
        };
      } else if (Number.isFinite(pseudoAtomPool[el])) {
        const coh = FE_COHESIVE_EV[el] ?? -4.0;
        S.elementRefs[el] = {
          mu0: pseudoAtomPool[el] + coh,
          slopeA: prev?.slopeA || 0,
          constB: prev?.constB || 0,
          minMu: null,
          maxMu: 0,
          sourceKind: "pseudo_atom_est",
          source: `Pseudo-Atom + Ecoh (Est.)${isDopant ? " • Dopant" : ""}`
        };
      } else {
        // Tier 2: Built-In Curated CASTEP OTFG Elemental Reference Library
        const otfg = chemDb ? chemDb.getOtfgBaseline(el, refP?.xcCode || "PBE") : null;
        S.elementRefs[el] = {
          mu0: otfg ? otfg.mu0 : (FE_FALLBACK_MU0[el] ?? -150.0),
          slopeA: prev?.slopeA || 0,
          constB: prev?.constB || 0,
          minMu: null,
          maxMu: 0,
          sourceKind: otfg ? "otfg_db" : "fallback",
          source: otfg
            ? `Built-In OTFG Ref (${otfg.functional})${isDopant ? " • Dopant" : ""}`
            : `${FE_FALLBACK_MU0[el] !== undefined ? "PBE Generic Fallback" : "Uncalibrated"}${isDopant ? " • Dopant" : ""}`
        };
      }
    }
  });
  const axisPool = hostEls.length ? hostEls : els;
  if (!S.axisElement || !axisPool.includes(S.axisElement)) {
    S.axisElement = axisPool[0];
  }

  // Auto-hydrate built-in competing phases for the loaded host stoichiometry (preserving user-uploaded CASTEP phases!)
  if (chemDb && hostEls.length >= 2 && S.useDbCompetingPhases !== false) {
    const existingKeys = new Set((S.competingPhases || []).map(p => chemDb.stoichKey(p.fuCounts || p.counts)));
    const dbPhases = chemDb.findCompetingPhasesForElements(hostFuCounts);
    dbPhases.forEach(dp => {
      const k = chemDb.stoichKey(dp.fuCounts);
      if (!existingKeys.has(k)) {
        S.competingPhases.push({
          id: S.nextId++,
          name: dp.formula,
          formula: dp.formula,
          counts: { ...dp.counts },
          fuCounts: { ...dp.fuCounts },
          zFu: 1,
          totalAtoms: Object.values(dp.fuCounts).reduce((a, b) => a + b, 0),
          dHfPerFu: dp.dHfPerFu,
          dHfPerAtom: dp.dHfPerFu / Math.max(1, Object.values(dp.fuCounts).reduce((a, b) => a + b, 0)),
          checked: true,
          isDbPhase: true,
          source: dp.source
        });
        existingKeys.add(k);
      }
    });
  }

  // Compute Δn_i and Host Formation Enthalpy ΔH_f per formula unit (using host elements ONLY!)
  let dHfPerFu = null;
  if (refP) {
    const ePristObj = _feSelectPreferredEnergy(refP, effectivePref);
    if (Number.isFinite(ePristObj.val)) {
      let sumRef = 0;
      Object.entries(hostFuCounts).forEach(([el, nFu]) => {
        sumRef += nFu * (S.elementRefs[el]?.mu0 ?? 0);
      });
      dHfPerFu = (ePristObj.val / Math.max(1, zFu)) - sumRef;
    }
  }

  const allHostRefsCalibrated = hostEls.length > 0 && hostEls.every(el => {
    const k = S.elementRefs[el]?.sourceKind;
    return k === "ca_folder" || k === "saved_lab_db" || k === "manual" || k === "demo" || k === "auto_calibrated";
  });

  // Always compute ΔH_f for any loaded competing secondary phases (CASTEP-uploaded OR built-in DB!)
  const activePhases = (S.competingPhases || []).filter(p => p.checked !== false && (p.rec || Number.isFinite(p.dHfPerFu)));
  (S.competingPhases || []).forEach(p => {
    if (p.rec) {
      const eP = _feSelectPreferredEnergy(p.rec, effectivePref);
      let sumMu0P = 0;
      Object.entries(p.fuCounts || {}).forEach(([el, n]) => {
        sumMu0P += n * (S.elementRefs[el]?.mu0 ?? 0);
      });
      p.energyVal = eP.val;
      p.dHfPerFu = Number.isFinite(eP.val) ? ((eP.val / Math.max(1, p.zFu)) - sumMu0P) : null;
      p.dHfPerAtom = (Number.isFinite(p.dHfPerFu) && p.totalAtoms) ? (p.dHfPerFu * p.zFu / p.totalAtoms) : null;
    } else if (Number.isFinite(p.dHfPerFu)) {
      const nFuTot = Object.values(p.fuCounts || p.counts || {}).reduce((a, b) => a + b, 0);
      p.dHfPerAtom = nFuTot > 0 ? p.dHfPerFu / nFuTot : null;
    }
  });

  // Run Automatic Linear-Inequality Thermodynamic Stability Solver (2D Polygon & Vertices!)
  if (window.THERMO_STABILITY_SOLVER && hostEls.length >= 2 && Number.isFinite(dHfPerFu)) {
    const dbHostInfo = chemDb ? chemDb.findHostPhaseInDB(hostFuCounts) : null;
    const dHfForPoly = (dHfPerFu < -0.05) ? dHfPerFu : (dbHostInfo ? dbHostInfo.dHfFu : -2.5);
    const polyAxA = hostEls.includes(S.polyAxisA) ? S.polyAxisA : S.axisElement;
    const remEls = hostEls.filter(e => e !== polyAxA);
    const polyAxB = remEls.includes(S.polyAxisB) ? S.polyAxisB : (remEls[0] || hostEls[1]);
    S.polyAxisA = polyAxA;
    S.polyAxisB = polyAxB;
    S.stabilityResult = window.THERMO_STABILITY_SOLVER.solveThermodynamicStability({
      hostFu: hostFuCounts,
      dHfHost: dHfForPoly,
      competingPhases: activePhases,
      axisA: polyAxA,
      axisB: polyAxB,
      sliceValue: S.polySliceVal,
      useCompetingPhases: S.useDbCompetingPhases !== false
    });
  } else {
    S.stabilityResult = null;
  }

  // Auto-solve chemical potential tie-line along swept host axis xEl (keeping extrinsic dopants at Δμ=0 unless limited by competing phases)
  const xEl = S.axisElement;
  if (!opts.preserveCustomSlopes && hostEls.length >= 2 && Number.isFinite(dHfPerFu)) {
    const xCount = Math.max(1, hostFuCounts[xEl] || 1);
    const dHfEff = allHostRefsCalibrated
      ? Math.min(-0.20, dHfPerFu)
      : Math.max(-8.0, Math.min(-1.0, dHfPerFu));

    const xIsAnion = FE_ANION_SET.has(xEl);
    const samePolarity = hostEls.filter(el => FE_ANION_SET.has(el) === xIsAnion);
    const oppPolarity = hostEls.filter(el => FE_ANION_SET.has(el) !== xIsAnion);

    if (oppPolarity.length > 0) {
      let sameStoich = 0;
      samePolarity.forEach(el => {
        sameStoich += Math.max(1, hostFuCounts[el] || 1);
        S.elementRefs[el].slopeA = 1.0;
        S.elementRefs[el].constB = 0.0;
      });
      let oppStoich = 0;
      oppPolarity.forEach(el => { oppStoich += Math.max(1, hostFuCounts[el] || 1); });
      oppPolarity.forEach(el => {
        S.elementRefs[el].slopeA = Number((-sameStoich / Math.max(1, oppStoich)).toFixed(4));
        S.elementRefs[el].constB = Number((dHfEff / Math.max(1, oppStoich)).toFixed(4));
      });
      S.muMin = Number((dHfEff / Math.max(1, sameStoich)).toFixed(2));
      S.muMax = 0.0;
      if (!S.activeDemo) {
        S.leftLabel = oppPolarity.length === 1 ? `${oppPolarity[0]}-rich` : `${oppPolarity.join("/")}-rich`;
        S.rightLabel = `${xEl}-rich`;
        S.showBoundLine = false;
      }
    } else {
      const others = hostEls.filter(el => el !== xEl);
      S.elementRefs[xEl].slopeA = 1.0;
      S.elementRefs[xEl].constB = 0.0;
      const share = 1 / Math.max(1, others.length);
      others.forEach(el => {
        const nEl = Math.max(1, hostFuCounts[el] || 1);
        S.elementRefs[el].slopeA = Number((-(xCount * share) / nEl).toFixed(4));
        S.elementRefs[el].constB = Number(((dHfEff * share) / nEl).toFixed(4));
      });
      S.muMin = Number((dHfEff / xCount).toFixed(2));
      S.muMax = 0.0;
      if (!S.activeDemo) {
        S.leftLabel = `${others.join("/")}-rich`;
        S.rightLabel = `${xEl}-rich`;
        S.showBoundLine = false;
      }
    }

    // Apply Multiphase Equilibrium phase-diagram constraints (pymatgen-style) from competing secondary phases
    let multiphaseInfo = null;
    if (activePhases.length) {
      let xWinLo = S.muMin, xWinHi = S.muMax;
      const limitingHost = [];
      const limitingDopants = [];
      activePhases.forEach(p => {
        if (!Number.isFinite(p.dHfPerFu)) return;
        const pEls = Object.keys(p.fuCounts || {});
        const hostOnly = pEls.every(el => Boolean(hostFuCounts[el]));
        if (hostOnly && hostEls.length >= 2) {
          let coefA = 0, constSum = 0;
          pEls.forEach(el => {
            const ref = S.elementRefs[el];
            const nFu = p.fuCounts[el] || 0;
            coefA += nFu * (ref?.slopeA || 0);
            constSum += nFu * (ref?.constB || 0);
          });
          const rhs = p.dHfPerFu - constSum;
          if (Math.abs(coefA) > 1e-6) {
            const xLim = rhs / coefA;
            if (coefA > 0 && xLim < xWinHi) { xWinHi = xLim; limitingHost.push(`${p.formula} (max ${xLim.toFixed(2)})`); }
            if (coefA < 0 && xLim > xWinLo) { xWinLo = xLim; limitingHost.push(`${p.formula} (min ${xLim.toFixed(2)})`); }
          }
        }
      });
      if (xWinHi > xWinLo + 0.02) {
        if (xWinLo > S.muMin + 1e-3) { S.muMin = Number(xWinLo.toFixed(3)); if (!S.activeDemo && limitingHost.length) S.leftLabel = `${activePhases[0].formula}-eq`; }
        if (xWinHi < S.muMax - 1e-3) { S.muMax = Number(xWinHi.toFixed(3)); }
      }
      const xMidMp = 0.5 * (S.muMin + S.muMax);
      els.forEach(el => {
        if (hostFuCounts[el] || !S.elementRefs[el]) return;
        let bestMid = 0, bestA = 0, bestB = 0, bestPhi = null;
        activePhases.forEach(p => {
          const nD = p.fuCounts?.[el] || 0;
          if (nD <= 0 || !Number.isFinite(p.dHfPerFu)) return;
          const others = Object.keys(p.fuCounts || {}).filter(k => k !== el);
          if (!others.every(k => Boolean(hostFuCounts[k]))) return;
          let sumA = 0, sumB = 0;
          others.forEach(k => {
            const nK = p.fuCounts[k] || 0;
            const ref = S.elementRefs[k];
            sumA += nK * (ref?.slopeA || 0);
            sumB += nK * (ref?.constB || 0);
          });
          const candA = -sumA / nD;
          const candB = (p.dHfPerFu - sumB) / nD;
          const valMid = candA * xMidMp + candB;
          if (valMid < bestMid) {
            bestMid = valMid; bestA = candA; bestB = candB; bestPhi = p;
          }
        });
        if (bestPhi && bestMid < -1e-4) {
          S.elementRefs[el].slopeA = Number(bestA.toFixed(4));
          S.elementRefs[el].constB = Number(bestB.toFixed(4));
          S.elementRefs[el].limitingPhase = bestPhi.formula;
          limitingDopants.push(`${el}←${bestPhi.formula}`);
        } else {
          S.elementRefs[el].slopeA = 0;
          S.elementRefs[el].constB = 0;
          S.elementRefs[el].limitingPhase = "";
        }
      });
      multiphaseInfo = { activeCount: activePhases.length, limitingHost, limitingDopants };
    } else {
      els.forEach(el => {
        if (!hostFuCounts[el] && S.elementRefs[el]) {
          S.elementRefs[el].slopeA = 0;
          S.elementRefs[el].constB = 0;
          S.elementRefs[el].limitingPhase = "";
        }
      });
    }
    S.multiphaseInfo = multiphaseInfo;
  } else if (!opts.preserveCustomSlopes && hostEls.length === 1) {
    S.elementRefs[hostEls[0]].slopeA = 1.0;
    S.elementRefs[hostEls[0]].constB = 0.0;
    S.muMin = -1.0;
    S.muMax = 0.0;
    S.multiphaseInfo = null;
  }

  // Recompute Δn_i, Std ZN & Paper Eq.[1] formation energies, slopes & concentrations for all cases
  const phys = window.FE_PHYSICS_ENGINE || null;
  const kB_eVK = 8.617333262e-5;
  const T = Math.max(1, Number(S.tempK) || 1000);
  const Ef = Number(S.fermiEv) || 0;
  const hostVbm = Number(S.hostVbmEv) || 0;
  const hostEgap = Math.max(0.1, Number(S.hostEgapEv) || (refP?.parsedEgapEv) || (S.cases[0]?.egapEv) || 2.0);
  S.hostEgapEv = hostEgap;
  const muMid = 0.5 * (S.muMin + S.muMax);
  const useEq1 = S.formulaMode === "eq1_paper";

  // Apply optional NIST-JANAF gas-phase chemical potential correction Δμ_gas(T, p) per gas species
  const pAtm = Math.max(1e-18, Number(S.gasPressureAtm) || 1.0);
  els.forEach(el => {
    const ref = S.elementRefs[el];
    if (!ref) return;
    if (S.gasTempCorrEnabled && phys && phys.isGasElement(el)) {
      const sh = phys.computeGasChemPotShift(el, T, pAtm);
      ref.gasShiftEv = sh ? sh.dMuTotalPerAtomEv : 0;
      ref.gasInfo = sh;
    } else {
      ref.gasShiftEv = 0;
      ref.gasInfo = null;
    }
  });

  // Determine active concentration dimensionality (2D cm^-2 vs 3D cm^-3) & N_site
  const is2DConc = S.concDimMode === "2d"
    ? true
    : (S.concDimMode === "3d" ? false : (refP ? refP.is2DSlab !== false : true));
  const defaultNSite = is2DConc ? 1e15 : 1e22;
  const nSiteEff = (Number.isFinite(Number(S.concNSite)) && Number(S.concNSite) > 0) ? Number(S.concNSite) : defaultNSite;
  const gDegEff = Math.max(1e-4, Number(S.concDegeneracy) || 1);
  const dSvibEff = Number(S.concDSvibKb) || 0;

  let bestPhysMin = Infinity, bestDispVal = null, bestCaseLabel = "—", bestCond = "—", bestCaseObj = null;
  let hasFieldSweep = false;
  const uniqParams = new Set();
  let dominantHostScale = 1;

  S.cases.forEach(c => {
    const prist = _feMatchPristineForCase(c);
    const eDefObj = _feSelectPreferredEnergy(c, effectivePref);
    const ePristObj = prist ? _feSelectPreferredEnergy(prist, effectivePref) : { val: null };

    // Automatic Supercell Scaling Factor N_sc (e.g., 1 f.u. primitive pristine vs 3x3x1 vacancy supercell -> N_sc = 9!)
    const hostScale = prist ? _feComputeSupercellFactor(c, prist) : 1;
    c.hostScale = hostScale;
    if (hostScale > dominantHostScale) dominantHostScale = hostScale;
    const scaledPristE = Number.isFinite(ePristObj.val) ? (hostScale * ePristObj.val) : null;
    c.ePristScaledVal = scaledPristE;

    // Compute stoichiometry Δn_i = n_doped - N_sc * n_pure
    const deltaN = {};
    if (prist) {
      els.forEach(el => {
        const dn = (c.counts?.[el] || 0) - hostScale * (prist.counts?.[el] || 0);
        if (dn !== 0) deltaN[el] = dn;
      });
    }
    c.deltaN = deltaN;
    if (!c.isDemo && !c.isCustomLabel) {
      c.defectLabel = _feInferDefectLabel(deltaN, c.name);
    }

    // Check if defect touches a boundary-clipped element (e.g., P at boundX when clipAtBound is enabled)
    let curveStart = S.muMin;
    if (c.isDemo && Number.isFinite(c.validMinMu)) {
      curveStart = S.clipAtBound ? Math.max(S.muMin, c.validMinMu) : S.muMin;
    } else if (S.clipAtBound && S.showBoundLine && Number.isFinite(S.boundX)) {
      for (const [el] of Object.entries(deltaN)) {
        const ref = S.elementRefs[el];
        if (!ref) continue;
        const valAtMin = ref.slopeA * S.muMin + ref.constB;
        if (valAtMin > 1e-6 && Math.abs(ref.slopeA) > 1e-9) {
          const xZero = -ref.constB / ref.slopeA;
          curveStart = Math.max(curveStart, xZero);
        }
      }
    }
    c.xStart = Math.min(S.muMax, curveStart);

    // Physical Std DFT (Zhang-Northrup):
    //   E_f(X^q) = E_tot(X^q) - N_sc*E_tot(host) - Σ Δn_i (μ_i^0 + Δμ_gas + Δμ_i) + q*(E_VBM + E_F + ΔV_align) + E_corr
    let efStdIntercept = null, efStdSlopeX = 0;
    let efEq1Intercept = null, efEq1SlopeX = 0;
    let efStdBaseAtMu0 = null;
    let efStdAtEf0Base = null;
    const qVal = Number(c.chargeQ) || 0;
    const dVVal = Number(c.dVAlign) || 0;
    const eCorrVal = Number(c.eCorrQ) || 0;
    if (Number.isFinite(eDefObj.val) && Number.isFinite(scaledPristE)) {
      let sumMu0AndB = 0;
      let sumMu0Only = 0;
      Object.entries(deltaN).forEach(([el, dn]) => {
        const ref = S.elementRefs[el];
        if (ref) {
          const effMu0 = (ref.mu0 || 0) + (ref.gasShiftEv || 0);
          sumMu0Only += dn * effMu0;
          sumMu0AndB += dn * (effMu0 + (ref.constB || 0));
          efStdSlopeX -= dn * (ref.slopeA || 0);
          efEq1SlopeX += dn * (ref.slopeA || 0);
        }
      });
      const qTermEf0 = qVal * (hostVbm + dVVal) + eCorrVal;
      const qTerm = qTermEf0 + qVal * Ef;
      efStdAtEf0Base = eDefObj.val - scaledPristE - sumMu0Only + qTermEf0;
      efStdBaseAtMu0 = eDefObj.val - scaledPristE - sumMu0Only + qTerm;
      efStdIntercept = eDefObj.val - scaledPristE - sumMu0AndB + qTerm;
      efEq1Intercept = scaledPristE - eDefObj.val + sumMu0AndB - qTerm;
    }

    c.eDefVal = eDefObj.val;
    c.eDefKind = eDefObj.kind;
    c.ePristVal = scaledPristE;

    // Evaluate at E_F = 0 (for Charged Defect CTL Lower-Envelope & Charge Neutrality!)
    c.evalStdAtEf0ForDmuMap = (dmuMap) => {
      if (!Number.isFinite(efStdAtEf0Base)) return null;
      let shift = 0;
      Object.entries(deltaN).forEach(([el, dn]) => {
        const dv = dmuMap && Number.isFinite(dmuMap[el]) ? dmuMap[el] : 0;
        shift -= dn * dv;
      });
      return efStdAtEf0Base + shift;
    };
    c.evalStdAtEf0ForMuX = (x) => {
      if (!Number.isFinite(efStdIntercept)) return null;
      return (efStdIntercept - qVal * Ef) + efStdSlopeX * x;
    };

    // Arbitrary Δμ vector evaluator (used by Tab 2 Stability Polygon click-to-select & dynamic vertex columns!)
    c.evalStdAtDmuMap = (dmuMap) => {
      if (!Number.isFinite(efStdBaseAtMu0)) return null;
      let shift = 0;
      Object.entries(deltaN).forEach(([el, dn]) => {
        const dv = dmuMap && Number.isFinite(dmuMap[el]) ? dmuMap[el] : 0;
        shift -= dn * dv;
      });
      return efStdBaseAtMu0 + shift;
    };
    c.evalAtDmuMap = (dmuMap) => {
      const v = c.evalStdAtDmuMap(dmuMap);
      if (!Number.isFinite(v)) return null;
      return useEq1 ? -v : v;
    };

    c.efStdSlopeX = efStdSlopeX;
    c.efStdAtZero = efStdIntercept;
    c.evalStdAtMuX = (x) => (Number.isFinite(efStdIntercept) ? (efStdIntercept + efStdSlopeX * x) : null);
    c.efStdAtLeft = c.evalStdAtMuX(c.xStart);
    c.efStdAtBound = Number.isFinite(S.boundX) ? c.evalStdAtMuX(Math.max(c.xStart, S.boundX)) : c.evalStdAtMuX(muMid);
    c.efStdAtRight = c.evalStdAtMuX(S.muMax);

    c.efEq1SlopeX = efEq1SlopeX;
    c.efEq1AtZero = efEq1Intercept;
    c.evalEq1AtMuX = (x) => (Number.isFinite(efEq1Intercept) ? (efEq1Intercept + efEq1SlopeX * x) : null);

    // Active plotted / displayed evaluation according to S.formulaMode
    c.efSlopeX = useEq1 ? efEq1SlopeX : efStdSlopeX;
    c.efAtZero = useEq1 ? efEq1Intercept : efStdIntercept;
    c.evalAtMuX = useEq1 ? c.evalEq1AtMuX : c.evalStdAtMuX;
    c.efAtLeft = c.evalAtMuX(c.xStart);
    c.efAtBound = Number.isFinite(S.boundX) ? c.evalAtMuX(Math.max(c.xStart, S.boundX)) : c.evalAtMuX(muMid);
    c.efAtRight = c.evalAtMuX(S.muMax);

    // Physical minimum formation energy (lower = thermodynamically MORE STABLE regardless of display formula sign!)
    const physCands = [];
    if (c.xStart <= S.muMin + 0.05 && Number.isFinite(c.efStdAtLeft)) physCands.push({ v: c.efStdAtLeft, disp: c.efAtLeft, cond: S.leftLabel });
    if (Number.isFinite(c.efStdAtBound)) physCands.push({ v: c.efStdAtBound, disp: c.efAtBound, cond: S.showBoundLine ? S.boundLabel : "Mid" });
    if (Number.isFinite(c.efStdAtRight)) physCands.push({ v: c.efStdAtRight, disp: c.efAtRight, cond: S.rightLabel });
    const minPhysObj = physCands.length ? physCands.reduce((a, b) => (b.v < a.v ? b : a)) : { v: null, disp: null, cond: "—" };
    c.efStdMin = minPhysObj.v;
    if (phys) {
      const cObj = phys.computeDefectConcentration(c.efStdMin, T, {
        nSite: nSiteEff,
        degeneracy: (c.degeneracy || gDegEff),
        dSvib_kB: dSvibEff
      });
      c.concVal = cObj.conc;
      c.concLog10 = cObj.log10c;
      c.concMaxCm2 = cObj.conc;
    } else {
      c.concVal = (Number.isFinite(c.efStdMin) && c.efStdMin < 30) ? (nSiteEff * Math.exp(-c.efStdMin / (kB_eVK * T))) : 0;
      c.concLog10 = c.concVal > 0 ? Math.log10(c.concVal) : -Infinity;
      c.concMaxCm2 = c.concVal;
    }

    if (c.checked && Number.isFinite(c.efStdMin) && c.efStdMin < bestPhysMin) {
      bestPhysMin = c.efStdMin;
      bestDispVal = minPhysObj.disp;
      bestCaseLabel = c.defectLabel;
      bestCond = minPhysObj.cond;
      bestCaseObj = c;
    }
    if (Number.isFinite(c.paramVal)) {
      uniqParams.add(c.paramVal.toFixed(4));
      if (c.paramSource === "EXTERNAL_EFIELD" || uniqParams.size >= 2) hasFieldSweep = true;
    }
  });

  // Phase 2 Solvers: Charged Defect CTL Lower-Envelope, Defect Complex Binding E_b, Arrhenius c(T) & Self-Consistent Charge Neutrality!
  if (phys && S.cases.length) {
    const dynRegs = window.FE_PRO_PLOTS ? window.FE_PRO_PLOTS.getDynamicRegimes(S) : [];
    const actReg = dynRegs.find(r => r.key === S.selectedRegimeKey) || dynRegs[dynRegs.length - 1] || null;
    const evalEf0AtActiveRegime = (c) => {
      if (actReg && actReg.dmu && typeof c.evalStdAtEf0ForDmuMap === "function") return c.evalStdAtEf0ForDmuMap(actReg.dmu);
      if (actReg && Number.isFinite(actReg.muX) && typeof c.evalStdAtEf0ForMuX === "function") return c.evalStdAtEf0ForMuX(Math.max(c.xStart, actReg.muX));
      return typeof c.evalStdAtEf0ForMuX === "function" ? c.evalStdAtEf0ForMuX(S.muMax) : null;
    };
    const evalStdAtActiveRegime = (c) => {
      if (actReg && typeof actReg.evalStd === "function") {
        const v = actReg.evalStd(c);
        if (Number.isFinite(v)) return v;
      }
      return c.efStdAtRight;
    };

    // 1) Charged Defect Lower-Envelope & CTLs
    S.ctlResult = phys.solveAllChargedDefectFamilies(S.cases, {
      eGap: hostEgap,
      evalAtEf0: evalEf0AtActiveRegime
    });

    // 2) Defect Complex Binding Energy E_b = E_f(A) + E_f(B) - E_f(AB)
    const cA = S.cases.find(x => x.id === S.bindingAId);
    const cB = S.cases.find(x => x.id === S.bindingBId);
    const cAB = S.cases.find(x => x.id === S.bindingComplexId);
    S.bindingResult = (cA && cB && cAB)
      ? phys.computeComplexBindingEnergy(cA, cB, cAB, evalStdAtActiveRegime)
      : null;

    // 3) Self-Consistent Charge Neutrality & Arrhenius Temperature Sweep c(T)
    const activeCases = S.cases.filter(c => c.checked && Number.isFinite(evalStdAtActiveRegime(c)));
    const stateListForNeutrality = activeCases.map(c => ({
      label: c.defectLabel,
      baseName: c.baseDefect || phys.extractBaseDefectName(c.defectLabel),
      q: Math.round(Number(c.chargeQ) || 0),
      efAtEf0: evalEf0AtActiveRegime(c),
      efVal: evalStdAtActiveRegime(c),
      degeneracy: c.degeneracy || gDegEff,
      color: c.color,
      dash: c.dash
    }));
    const neutOpts = {
      eGap: hostEgap,
      is2D: is2DConc,
      nSite: nSiteEff,
      degeneracy: gDegEff,
      dSvib_kB: dSvibEff,
      meEff: S.meEff || 0.5,
      mhEff: S.mhEff || 0.5,
      tMin: S.concTMin || 300,
      tMax: S.concTMax || 1500
    };
    if (S.ctlResult.hasChargedStates) {
      S.neutralityResult = phys.solveChargeNeutrality(stateListForNeutrality, T, neutOpts);
    } else {
      S.neutralityResult = null;
    }
    S.arrheniusResult = phys.solveArrheniusTemperatureSweep(stateListForNeutrality, {
      ...neutOpts,
      useNeutrality: Boolean(S.useChargeNeutrality && S.ctlResult.hasChargedStates),
      hasChargedStates: S.ctlResult.hasChargedStates
    });
  } else {
    S.ctlResult = null;
    S.bindingResult = null;
    S.neutralityResult = null;
    S.arrheniusResult = null;
  }

  // Rank checked structures cleanly by physical thermodynamic stability (#1 Most Stable = lowest energy)
  const rankable = S.cases
    .filter(c => c.checked && Number.isFinite(c.efStdMin))
    .sort((a, b) => (a.efStdMin - b.efStdMin) || ((a.efStdAtRight ?? 9e9) - (b.efStdAtRight ?? 9e9)) || ((a.eDefVal ?? 9e9) - (b.eDefVal ?? 9e9)));
  S.cases.forEach(c => { c.stabRank = null; c.deltaEStab = null; });
  if (rankable.length) {
    const baseBest = rankable[0].efStdMin;
    rankable.forEach((c, idx) => {
      c.stabRank = idx + 1;
      c.deltaEStab = Math.max(0, c.efStdMin - baseBest);
    });
  }

  // Reference comparison for zero-ref ΔE_f(E) in field sweep
  let maxDeltaEf = 0;
  if (hasFieldSweep) {
    const byDefect = new Map();
    S.cases.forEach(c => {
      if (!c.checked || !Number.isFinite(c.efAtRight)) return;
      const k = c.defectLabel || c.name;
      if (!byDefect.has(k)) byDefect.set(k, []);
      byDefect.get(k).push(c);
    });
    byDefect.forEach(arr => {
      const vals = arr.map(x => x.efAtRight);
      const span = Math.max(...vals) - Math.min(...vals);
      if (span > maxDeltaEf) maxDeltaEf = span;
    });
  }

  const atomCountFu = Object.values(hostFuCounts).reduce((a, b) => a + b, 0);
  const clippedCount = S.cases.filter(c => c.checked && c.xStart > S.muMin + 0.05).length;
  const fieldVals = S.cases.filter(c => Number.isFinite(c.paramVal)).map(c => c.paramVal);
  const fieldMin = fieldVals.length ? Math.min(...fieldVals) : null;
  const fieldMax = fieldVals.length ? Math.max(...fieldVals) : null;

  S.resolvedHostScale = dominantHostScale;

  // Build Traffic-Light CASTEP Calculation Consistency Auditor + Pseudopotential Offset Self-Check
  const missingRefs = els.filter(el => {
    const k = S.elementRefs[el]?.sourceKind;
    return k !== "ca_folder" && k !== "saved_lab_db" && k !== "manual" && k !== "demo" && k !== "auto_calibrated";
  });
  const criticalAlerts = [];
  const warningAlerts = [];
  const passedChecks = [];
  const paramMismatches = [];

  if (refP) {
    const allAuditRecs = [
      ...S.cases.filter(c => !c.isDemo).map(c => ({ rec: c, tag: c.defectLabel || c.name })),
      ...Object.entries(S.elementRefs || {})
        .filter(([, r]) => r?.sourceKind === "ca_folder" && r.refRec)
        .map(([el, r]) => ({ rec: r.refRec, tag: `Ref ${el}` }))
    ];

    // Critical 1: cut_off_energy mismatch
    if (Number.isFinite(refP.cutoffEv)) {
      const diffCut = allAuditRecs.filter(x => Number.isFinite(x.rec.cutoffEv) && Math.abs(x.rec.cutoffEv - refP.cutoffEv) > 1.0);
      if (diffCut.length) {
        const msg = `cut_off_energy mismatch (${diffCut.map(x => `${x.tag}: ${x.rec.cutoffEv} eV`).slice(0, 4).join(", ")} vs Host: ${refP.cutoffEv} eV)`;
        criticalAlerts.push(msg);
        paramMismatches.push(msg);
      } else if (allAuditRecs.length) {
        passedChecks.push(`Cutoff (${refP.cutoffEv} eV)`);
      }
    }

    // Critical 2: xc_functional mismatch
    const refXc = String(refP.xcCode || "").toUpperCase();
    if (refXc) {
      const diffXc = allAuditRecs.filter(x => x.rec.xcCode && String(x.rec.xcCode).toUpperCase() !== refXc);
      if (diffXc.length) {
        const msg = `xc_functional mismatch (${diffXc.map(x => `${x.tag}: ${x.rec.xcCode}`).slice(0, 4).join(", ")} vs Host: ${refXc})`;
        criticalAlerts.push(msg);
        paramMismatches.push(msg);
      } else if (allAuditRecs.length) {
        passedChecks.push(`XC (${refXc})`);
      }
    }

    // Critical 3: %BLOCK SPECIES_POT pseudopotential mismatch
    const hostPots = refP.speciesPots || {};
    if (Object.keys(hostPots).length) {
      const diffPots = [];
      allAuditRecs.forEach(x => {
        Object.entries(x.rec.speciesPots || {}).forEach(([el, pot]) => {
          if (hostPots[el] && pot && hostPots[el].trim() !== pot.trim()) {
            diffPots.push(`${x.tag}[${el}]: ${pot} ≠ ${hostPots[el]}`);
          }
        });
      });
      if (diffPots.length) {
        const msg = `SPECIES_POT pseudopotential mismatch (${diffPots.slice(0, 3).join("; ")})`;
        criticalAlerts.push(msg);
        paramMismatches.push(msg);
      } else if (allAuditRecs.length) {
        passedChecks.push("SPECIES_POT matched");
      }
    }

    // Warning 1 & 2: SCF failure & geom_max_iter
    const scfBad = allAuditRecs.filter(x => x.rec.scfFailed).map(x => x.tag);
    if (scfBad.length) {
      warningAlerts.push(`SCF did not reach elec_energy_tol in: ${scfBad.slice(0, 5).join(", ")}`);
      paramMismatches.push(`Unconverged SCF in: ${scfBad.slice(0, 5).join(", ")}`);
    }
    const geomBad = allAuditRecs.filter(x => x.rec.geomMaxIterHit).map(x => x.tag);
    if (geomBad.length) {
      warningAlerts.push(`Ionic relaxation hit geom_max_iter in: ${geomBad.slice(0, 5).join(", ")}`);
    }
    if (!scfBad.length && !geomBad.length && allAuditRecs.length) {
      passedChecks.push("SCF & GeomOpt converged");
    }
  }
  if (S.cases.length && !S.pristines.length) {
    criticalAlerts.push("No Pristine Host folder loaded — upload Pristine CASTEP folder via 🏠 + Pristine Host.");
    paramMismatches.push("No Pristine Host folder loaded.");
  }

  // Pseudopotential Offset Self-Check (compares implied ΔH_f^calc vs built-in ΔH_f^DB!)
  let offsetAudit = null;
  if (chemDb && refP && !refP.isDemo && Number.isFinite(dHfPerFu) && atomCountFu > 0) {
    const dbHost = chemDb.findHostPhaseInDB(hostFuCounts);
    if (dbHost && Number.isFinite(dbHost.dHfFu)) {
      const calcPerAtom = dHfPerFu / atomCountFu;
      const dbPerAtom = dbHost.dHfFu / atomCountFu;
      const diffPerAtom = Math.abs(calcPerAtom - dbPerAtom);
      if (diffPerAtom > 0.5 && missingRefs.length > 0) {
        offsetAudit = {
          hasDiscrepancy: true,
          hostFormula: dbHost.formula,
          dHfCalcPerFu: dHfPerFu,
          dHfDbPerFu: dbHost.dHfFu,
          dHfCalcPerAtom: calcPerAtom,
          dHfDbPerAtom: dbPerAtom,
          diffPerAtom
        };
      }
    }
  }
  S.auditReport = { critical: criticalAlerts, warnings: warningAlerts, passed: passedChecks };
  S.offsetAudit = offsetAudit;

  S.diagnostics = {
    missingRefs,
    pseudoAtomUsed: missingRefs.some(el => S.elementRefs[el]?.sourceKind === "pseudo_atom_est"),
    fallbackUsed: missingRefs.some(el => S.elementRefs[el]?.sourceKind === "fallback" || S.elementRefs[el]?.sourceKind === "otfg_db"),
    paramMismatches,
    resolvedEnergyKey: effectivePref,
    dHfPositive: Number.isFinite(dHfPerFu) && dHfPerFu > 0.2
  };

  S.summary = {
    hostFormula: refP ? refP.formula : "—",
    zFu: zFu || 1,
    atomCountFu,
    hostElementsCount: els.length,
    activeCount: S.cases.filter(c => c.checked).length,
    totalCount: S.cases.length,
    clippedCount,
    dHfPerFu,
    dHfPerAtom: (Number.isFinite(dHfPerFu) && atomCountFu) ? dHfPerFu / atomCountFu : null,
    bestMinEf: Number.isFinite(bestDispVal) ? bestDispVal : null,
    bestStdEf: Number.isFinite(bestPhysMin) ? bestPhysMin : null,
    bestCaseLabel,
    bestCond,
    bestCaseObj,
    formulaMode: S.formulaMode || "zn_std",
    hasFieldSweep,
    maxDeltaEf,
    fieldMin,
    fieldMax
  };
}

// ============================================================================
// 4. Interactive Publication Plots (Chem Pot, Rich/Poor Bars, Field, Conc)
// ============================================================================

function _feSetView(viewKey) {
  window.FE_STUDIO_STATE.activeView = viewKey || "chem_pot";
  document.querySelectorAll("#fe-view-tab-bar .sv-view-tab-btn").forEach(b => {
    b.classList.toggle("active", b.dataset.feView === window.FE_STUDIO_STATE.activeView);
  });
  _feRenderViewSubbar();
  _feDrawMainCanvas();
  _feRenderPhase2ThermoPanel();
}
window.setFeStudioView = _feSetView;

function _feRenderViewSubbar() {
  const S = window.FE_STUDIO_STATE;
  const bar = document.getElementById("fe-view-subbar");
  if (!bar) return;
  const hasData = S.cases.length > 0 || S.pristines.length > 0;
  if (!hasData || S.activeView === "chem_pot") {
    bar.style.display = "none";
    bar.innerHTML = "";
    return;
  }

  const regimes = window.FE_PRO_PLOTS ? window.FE_PRO_PLOTS.getDynamicRegimes(S) : [];
  const curRegKey = regimes.some(r => r.key === S.selectedRegimeKey)
    ? S.selectedRegimeKey
    : (regimes.length ? regimes[regimes.length - 1].key : "right");
  S.selectedRegimeKey = curRegKey;

  if (S.activeView === "rich_poor") {
    if (!S.bindingResult) {
      bar.style.display = "none";
      bar.innerHTML = "";
      return;
    }
    bar.style.display = "flex";
    bar.innerHTML = `
      <div class="fe-subbar-group">
        <label style="display:inline-flex; align-items:center; gap:5px; font-weight:600; cursor:pointer;">
          <input type="checkbox" ${S.showBindingInset ? "checked" : ""} onchange="toggleFeBindingInset(this.checked)" />
          <span>Show Defect Complex Binding Energy (E<sub>b</sub> = ${_feFmtSigned(S.bindingResult.ebEv, 3)} eV) Inset</span>
        </label>
      </div>
    `;
    return;
  }

  if (S.activeView === "stab_profile") {
    bar.style.display = "flex";
    bar.innerHTML = `
      <div class="fe-subbar-group">
        <label style="font-weight:700; color:#5e5449;" for="fe-subbar-regime">Regime for E<sub>f</sub> panel:</label>
        <select id="fe-subbar-regime" class="castep-input" style="width:auto; min-width:140px; padding:2px 8px; font-size:11.5px; font-weight:700;"
          onchange="onFeSubbarRegimeChange(this.value)">
          ${regimes.map(r => `<option value="${_feEsc(r.key)}" ${r.key === curRegKey ? "selected" : ""}>${_feEsc(r.label)}${Number.isFinite(r.muX) ? ` (Δμ_${_feEsc(S.axisElement)}=${r.muX.toFixed(2)} eV)` : ""}</option>`).join("")}
        </select>
      </div>
      <div class="fe-subbar-group">
        <label style="display:inline-flex; align-items:center; gap:5px; font-weight:600; cursor:pointer;">
          <input type="checkbox" ${S.finalERelativeMode ? "checked" : ""} onchange="toggleFeFinalERelative(this.checked)" />
          <span>Show Relative ΔE = E − E<sub>pure</sub> (eV) on Left Bars</span>
        </label>
      </div>
    `;
    return;
  }

  if (S.activeView === "stability_poly") {
    const sr = S.stabilityResult;
    const els = (sr && sr.hostEls) || Object.keys(S.elementRefs || {});
    const axA = sr?.axisA || S.polyAxisA || els[0] || "";
    const axB = sr?.axisB || S.polyAxisB || els[1] || "";
    const sliceHtml = (sr && sr.dim === 4 && sr.sliceEl && sr.sliceRange)
      ? `<div class="fe-subbar-group">
          <label style="font-weight:700; color:#5e5449;">Slice Δμ<sub>${_feEsc(sr.sliceEl)}</sub> = <strong>${Number(sr.sliceValue).toFixed(2)} eV</strong></label>
          <input type="range" min="${sr.sliceRange.min}" max="${sr.sliceRange.max}" step="0.02" value="${sr.sliceValue}"
            style="width:110px; accent-color:#b45309;" oninput="onFePolySliceChange(this.value)" />
        </div>`
      : "";
    const selChip = S.selectedCustomDmu
      ? `<span class="fe-scale-badge">📍 ${_feEsc(S.selectedCustomLabel || "Custom Point")}: ${Object.entries(S.selectedCustomDmu).map(([k, v]) => `Δμ_${k}=${Number(v).toFixed(2)}`).join(", ")} <button type="button" style="border:none;background:none;cursor:pointer;font-weight:800;color:#0f766e;" onclick="clearFeSelectedPolygonPoint()">✕</button></span>`
      : `<span style="color:#64748b;">Click any vertex or interior point on the polygon to update E<sub>f</sub> everywhere.</span>`;

    bar.style.display = "flex";
    bar.innerHTML = `
      <div class="fe-subbar-group">
        <label style="font-weight:700; color:#5e5449;">Axes:</label>
        <select class="castep-input" style="width:auto; min-width:82px; padding:2px 8px; font-size:11.5px; font-weight:700;" onchange="onFePolyAxisChange('A', this.value)">
          ${els.map(e => `<option value="${_feEsc(e)}" ${e === axA ? "selected" : ""}>Δμ_${_feEsc(e)}</option>`).join("")}
        </select>
        <span>vs</span>
        <select class="castep-input" style="width:auto; min-width:82px; padding:2px 8px; font-size:11.5px; font-weight:700;" onchange="onFePolyAxisChange('B', this.value)">
          ${els.filter(e => e !== axA).map(e => `<option value="${_feEsc(e)}" ${e === axB ? "selected" : ""}>Δμ_${_feEsc(e)}</option>`).join("")}
        </select>
        <label style="display:inline-flex; align-items:center; gap:4px; margin-left:6px; font-weight:600; cursor:pointer;">
          <input type="checkbox" ${S.useDbCompetingPhases !== false ? "checked" : ""} onchange="toggleFeDbCompetingPhases(this.checked)" />
          <span>Competing Phases</span>
        </label>
        <button type="button" class="pd-sort-btn active" style="padding:2px 8px; font-size:11px;" onclick="applyFeAutoSolvedBounds()">⚡ Apply Bounds to Sweep</button>
      </div>
      ${sliceHtml}
      <div class="fe-subbar-group">${selChip}</div>
    `;
    return;
  }

  if (S.activeView === "field_sweep") {
    const fieldCount = S.cases.filter(c => c.checked && Number.isFinite(c.paramVal) && (c.paramSource === "EXTERNAL_EFIELD" || S.summary?.hasFieldSweep)).length;
    const isEfield = S.tab5Mode === "efield" || (S.tab5Mode === "auto" && fieldCount >= 2 && !S.ctlResult?.hasChargedStates);
    bar.style.display = "flex";
    bar.innerHTML = `
      <div class="fe-subbar-group">
        <button type="button" class="pd-sort-btn ${!isEfield ? "active" : ""}" onclick="setFeTab5Mode('ctl')">🔋 Charged Defects &amp; CTLs (E<sub>F</sub>)</button>
        <button type="button" class="pd-sort-btn ${isEfield ? "active" : ""}" onclick="setFeTab5Mode('efield')">⚡ Electric-Field Sweep (E<sub>z</sub>)</button>
      </div>
      <div class="fe-subbar-group">
        <label style="font-weight:700; color:#5e5449;">Regime:</label>
        <select class="castep-input" style="width:auto; min-width:120px; padding:2px 8px; font-size:11.5px; font-weight:700;" onchange="onFeSubbarRegimeChange(this.value)">
          ${regimes.map(r => `<option value="${_feEsc(r.key)}" ${r.key === curRegKey ? "selected" : ""}>${_feEsc(r.label)}</option>`).join("")}
        </select>
        ${!isEfield ? `
          <label style="font-weight:600; color:#5e5449;">E<sub>g</sub>:</label>
          <input type="number" class="fe-inline-num" value="${Number(S.hostEgapEv || 2.0).toFixed(2)}" min="0.1" max="12" step="0.05" onchange="onFeBandParamsChange('egap', this.value)" />
          <label style="font-weight:600; color:#5e5449;">VBM:</label>
          <input type="number" class="fe-inline-num" value="${Number(S.hostVbmEv || 0).toFixed(2)}" step="0.05" onchange="onFeBandParamsChange('vbm', this.value)" />
        ` : `
          <label style="display:inline-flex; align-items:center; gap:4px; font-weight:600; cursor:pointer;">
            <input type="checkbox" ${S.showFieldDelta ? "checked" : ""} onchange="toggleFeFieldDeltaInline(this.checked)" />
            <span>ΔE<sub>f</sub>(E<sub>z</sub>) = E<sub>f</sub>(E<sub>z</sub>) − E<sub>f</sub>(0)</span>
          </label>
        `}
      </div>
    `;
    return;
  }

  if (S.activeView === "conc_temp") {
    const is2D = !(S.concDimMode === "3d" || (S.concDimMode !== "2d" && S.pristines[0]?.is2DSlab === false));
    const nSiteShow = (Number.isFinite(Number(S.concNSite)) && Number(S.concNSite) > 0) ? Number(S.concNSite) : (is2D ? 1e15 : 1e22);
    const m = S.concPlotMode || "arrhenius_T";
    bar.style.display = "flex";
    bar.innerHTML = `
      <div class="fe-subbar-group">
        <button type="button" class="pd-sort-btn ${m === "arrhenius_T" ? "active" : ""}" onclick="setFeConcPlotMode('arrhenius_T')">🌡️ Arrhenius vs T</button>
        <button type="button" class="pd-sort-btn ${m === "arrhenius_invT" ? "active" : ""}" onclick="setFeConcPlotMode('arrhenius_invT')">📉 Arrhenius vs 1000/T</button>
        <button type="button" class="pd-sort-btn ${m === "conc_muX" ? "active" : ""}" onclick="setFeConcPlotMode('conc_muX')">⚗️ c(T) vs Δμ<sub>${_feEsc(S.axisElement)}</sub></button>
      </div>
      <div class="fe-subbar-group">
        <select class="castep-input" style="width:auto; min-width:96px; padding:2px 6px; font-size:11px; font-weight:700;" onchange="onFeConcParamsChange('dim', this.value)" title="2D Slab (cm^-2) vs 3D Bulk (cm^-3)">
          <option value="auto" ${S.concDimMode === "auto" ? "selected" : ""}>Auto (${is2D ? "2D cm⁻²" : "3D cm⁻³"})</option>
          <option value="2d" ${S.concDimMode === "2d" ? "selected" : ""}>2D Slab (cm⁻²)</option>
          <option value="3d" ${S.concDimMode === "3d" ? "selected" : ""}>3D Bulk (cm⁻³)</option>
        </select>
        <label style="font-weight:600; color:#5e5449;">N<sub>site</sub>:</label>
        <input type="text" class="fe-inline-num" style="width:68px;" value="${nSiteShow.toExponential(0)}" onchange="onFeConcParamsChange('nsite', this.value)" title="Site density (e.g. 1e15 or 1e22)" />
        <label style="font-weight:600; color:#5e5449;">g<sub>D</sub>:</label>
        <input type="number" class="fe-inline-num" style="width:44px;" value="${Number(S.concDegeneracy || 1)}" min="0.5" max="24" step="1" onchange="onFeConcParamsChange('deg', this.value)" />
        <label style="font-weight:600; color:#5e5449;">ΔS<sub>vib</sub>/k<sub>B</sub>:</label>
        <input type="number" class="fe-inline-num" style="width:48px;" value="${Number(S.concDSvibKb || 0)}" min="-20" max="20" step="0.5" onchange="onFeConcParamsChange('svib', this.value)" />
        <label style="display:inline-flex; align-items:center; gap:4px; font-weight:700; color:#0f766e; cursor:pointer;" title="Solve self-consistent charge neutrality p(E_F) - n(E_F) + Σ q c_{D^q}(E_F) = 0">
          <input type="checkbox" ${S.useChargeNeutrality ? "checked" : ""} ${!S.ctlResult?.hasChargedStates ? "disabled" : ""} onchange="onFeConcParamsChange('neut', this.checked)" />
          <span>Self-Consistent E<sub>F</sub>(T)</span>
        </label>
      </div>
    `;
  }
}

function onFeSubbarRegimeChange(key) {
  window.FE_STUDIO_STATE.selectedRegimeKey = key;
  _feNormalizeElementRefsAndThermodynamics({ preserveCustomSlopes: true });
  renderFormationEnergyAll();
}
window.onFeSubbarRegimeChange = onFeSubbarRegimeChange;

function toggleFeBindingInset(flag) {
  window.FE_STUDIO_STATE.showBindingInset = Boolean(flag);
  _feDrawMainCanvas();
}
window.toggleFeBindingInset = toggleFeBindingInset;

function setFeTab5Mode(mode) {
  window.FE_STUDIO_STATE.tab5Mode = mode || "auto";
  _feRenderViewSubbar();
  _feDrawMainCanvas();
}
window.setFeTab5Mode = setFeTab5Mode;

function onFeBandParamsChange(which, val) {
  const n = parseFloat(val);
  if (!Number.isFinite(n)) return;
  const S = window.FE_STUDIO_STATE;
  if (which === "egap") S.hostEgapEv = Math.max(0.1, n);
  else if (which === "vbm") S.hostVbmEv = n;
  _feNormalizeElementRefsAndThermodynamics({ preserveCustomSlopes: true });
  renderFormationEnergyAll();
}
window.onFeBandParamsChange = onFeBandParamsChange;

function toggleFeFieldDeltaInline(flag) {
  window.FE_STUDIO_STATE.showFieldDelta = Boolean(flag);
  _feSyncControlsFromState();
  _feDrawMainCanvas();
}
window.toggleFeFieldDeltaInline = toggleFeFieldDeltaInline;

function setFeConcPlotMode(mode) {
  window.FE_STUDIO_STATE.concPlotMode = mode || "arrhenius_T";
  _feRenderViewSubbar();
  _feDrawMainCanvas();
}
window.setFeConcPlotMode = setFeConcPlotMode;

function onFeConcParamsChange(field, val) {
  const S = window.FE_STUDIO_STATE;
  if (field === "dim") {
    S.concDimMode = val || "auto";
    S.concNSite = null; // reset to clean 2D/3D default when switching dimensionality
  } else if (field === "nsite") {
    const n = parseFloat(val);
    S.concNSite = (Number.isFinite(n) && n > 0) ? n : null;
  } else if (field === "deg") {
    const n = parseFloat(val);
    if (Number.isFinite(n) && n > 0) S.concDegeneracy = n;
  } else if (field === "svib") {
    const n = parseFloat(val);
    if (Number.isFinite(n)) S.concDSvibKb = n;
  } else if (field === "neut") {
    S.useChargeNeutrality = Boolean(val);
  } else if (field === "me") {
    const n = parseFloat(val);
    if (Number.isFinite(n) && n > 0.01) S.meEff = n;
  } else if (field === "mh") {
    const n = parseFloat(val);
    if (Number.isFinite(n) && n > 0.01) S.mhEff = n;
  }
  _feNormalizeElementRefsAndThermodynamics({ preserveCustomSlopes: true });
  renderFormationEnergyAll();
}
window.onFeConcParamsChange = onFeConcParamsChange;

function updateFeCaseChargeCorrection(id, field, rawVal) {
  const S = window.FE_STUDIO_STATE;
  const c = S.cases.find(x => x.id === id);
  const n = parseFloat(rawVal);
  if (!c || !Number.isFinite(n)) return;
  if (field === "q") c.chargeQ = Math.round(n);
  else if (field === "dV") c.dVAlign = n;
  else if (field === "eCorr") c.eCorrQ = n;
  _feNormalizeElementRefsAndThermodynamics({ preserveCustomSlopes: true });
  renderFormationEnergyAll();
}
window.updateFeCaseChargeCorrection = updateFeCaseChargeCorrection;

function onFeBindingSelectionChange(which, val) {
  const S = window.FE_STUDIO_STATE;
  const id = parseInt(val, 10);
  const cleanId = Number.isFinite(id) ? id : null;
  if (which === "A") S.bindingAId = cleanId;
  else if (which === "B") S.bindingBId = cleanId;
  else if (which === "AB") S.bindingComplexId = cleanId;
  _feNormalizeElementRefsAndThermodynamics({ preserveCustomSlopes: true });
  renderFormationEnergyAll();
}
window.onFeBindingSelectionChange = onFeBindingSelectionChange;

function toggleFeFinalERelative(flag) {
  window.FE_STUDIO_STATE.finalERelativeMode = Boolean(flag);
  _feDrawMainCanvas();
}
window.toggleFeFinalERelative = toggleFeFinalERelative;

function onFePolyAxisChange(which, el) {
  const S = window.FE_STUDIO_STATE;
  if (which === "A") {
    S.polyAxisA = el;
    if (S.polyAxisB === el) S.polyAxisB = "";
  } else {
    S.polyAxisB = el;
  }
  S.polySliceVal = null;
  _feNormalizeElementRefsAndThermodynamics({ preserveCustomSlopes: true });
  renderFormationEnergyAll();
}
window.onFePolyAxisChange = onFePolyAxisChange;

function onFePolySliceChange(val) {
  const n = parseFloat(val);
  if (!Number.isFinite(n)) return;
  window.FE_STUDIO_STATE.polySliceVal = n;
  _feNormalizeElementRefsAndThermodynamics({ preserveCustomSlopes: true });
  renderFormationEnergyAll();
}
window.onFePolySliceChange = onFePolySliceChange;

function toggleFeDbCompetingPhases(flag) {
  window.FE_STUDIO_STATE.useDbCompetingPhases = Boolean(flag);
  _feNormalizeElementRefsAndThermodynamics({ preserveCustomSlopes: true });
  renderFormationEnergyAll();
}
window.toggleFeDbCompetingPhases = toggleFeDbCompetingPhases;

function clearFeSelectedPolygonPoint() {
  const S = window.FE_STUDIO_STATE;
  S.selectedCustomDmu = null;
  S.selectedCustomLabel = "";
  if (S.selectedRegimeKey === "custom_point") S.selectedRegimeKey = "right";
  renderFormationEnergyAll();
}
window.clearFeSelectedPolygonPoint = clearFeSelectedPolygonPoint;

function applyFeAutoSolvedBounds() {
  const S = window.FE_STUDIO_STATE;
  const sr = S.stabilityResult;
  if (!sr || !sr.sweepBounds) {
    if (typeof showToast === "function") showToast("Load a multi-element host first to auto-solve thermodynamic stability bounds.", "warn");
    return;
  }
  S.axisElement = sr.sweepBounds.axis;
  S.muMin = Number(sr.sweepBounds.muMin.toFixed(2));
  S.muMax = Number(sr.sweepBounds.muMax.toFixed(2));
  S.leftLabel = sr.sweepBounds.leftLabel;
  S.rightLabel = sr.sweepBounds.rightLabel;
  Object.entries(sr.tieLineSlopes || {}).forEach(([el, sl]) => {
    if (S.elementRefs[el]) {
      S.elementRefs[el].slopeA = sl.slopeA;
      S.elementRefs[el].constB = sl.constB;
    }
  });
  _feNormalizeElementRefsAndThermodynamics({ preserveCustomSlopes: true });
  renderFormationEnergyAll();
  if (typeof showToast === "function") {
    showToast(`Applied auto-solved stability bounds: Δμ_${S.axisElement} ∈ [${S.muMin.toFixed(2)}, ${S.muMax.toFixed(2)}] eV (${S.leftLabel} → ${S.rightLabel})`, "success");
  }
}
window.applyFeAutoSolvedBounds = applyFeAutoSolvedBounds;

function saveFeRefsToLabDb() {
  const S = window.FE_STUDIO_STATE;
  const chemDb = window.CASTEP_CHEM_POT_DB;
  if (!chemDb) return;
  const refP = S.pristines[0] || {};
  const toSave = [];
  Object.entries(S.elementRefs || {}).forEach(([el, r]) => {
    if (r && Number.isFinite(r.mu0) && (r.sourceKind === "ca_folder" || r.sourceKind === "manual" || r.sourceKind === "saved_lab_db")) {
      toSave.push({
        element: el,
        mu0: r.mu0,
        xcCode: r.refRec?.xcCode || refP.xcCode || "PBE",
        cutoffEv: r.refRec?.cutoffEv || refP.cutoffEv || 600,
        potSig: r.refRec?.speciesPots?.[el] || refP.speciesPots?.[el] || "",
        energyKind: S.resolvedAutoEnergyKey || S.energyPref || "auto"
      });
    }
  });
  if (!toSave.length) {
    if (typeof showToast === "function") showToast("Upload CASTEP Element Refs or enter custom μᵢ⁰ values first before saving to Lab DB.", "warn");
    return;
  }
  const res = chemDb.saveEntriesToLabRefDB(toSave);
  if (typeof showToast === "function") showToast(`Saved ${res.saved} CASTEP elemental reference(s) permanently to Lab DB (${res.total} total stored)!`, "success");
}
window.saveFeRefsToLabDb = saveFeRefsToLabDb;

function autoCalibrateFeReferenceOffset() {
  const S = window.FE_STUDIO_STATE;
  const oa = S.offsetAudit;
  if (!oa || !S.pristines.length) return;
  const refP = S.pristines[0];
  const { fu } = _feCountsReduceGcd(refP.counts || {});
  const uncalEls = Object.keys(fu).filter(el => {
    const k = S.elementRefs[el]?.sourceKind;
    return k !== "ca_folder" && k !== "saved_lab_db" && k !== "manual";
  });
  const totalUncalAtoms = uncalEls.reduce((acc, el) => acc + (fu[el] || 0), 0);
  if (totalUncalAtoms <= 0) return;
  // Distribute (dHfCalc - dHfDb) evenly per uncalibrated atom so implied ΔH_f^calc == ΔH_f^DB
  const deltaPerAtom = (oa.dHfCalcPerFu - oa.dHfDbPerFu) / totalUncalAtoms;
  uncalEls.forEach(el => {
    S.elementRefs[el].mu0 += deltaPerAtom;
    S.elementRefs[el].sourceKind = "auto_calibrated";
    S.elementRefs[el].source = "Auto-Calibrated Estimate (ΔH_f matched)";
  });
  _feNormalizeElementRefsAndThermodynamics({ preserveCustomSlopes: false });
  renderFormationEnergyAll();
  if (typeof showToast === "function") {
    showToast(`Auto-calibrated ${uncalEls.join(", ")} reference offset by ${deltaPerAtom >= 0 ? "+" : ""}${deltaPerAtom.toFixed(3)} eV/at. (estimate — upload real CASTEP Element Refs for publication precision).`, "info");
  }
}
window.autoCalibrateFeReferenceOffset = autoCalibrateFeReferenceOffset;

function toggleFeMpDrawer() {
  window.FE_STUDIO_STATE.mpDrawerOpen = !window.FE_STUDIO_STATE.mpDrawerOpen;
  _feRenderMpDrawer();
}
window.toggleFeMpDrawer = toggleFeMpDrawer;

function _feRenderMpDrawer() {
  const box = document.getElementById("fe-mp-drawer");
  if (!box) return;
  if (!window.FE_STUDIO_STATE.mpDrawerOpen) {
    box.style.display = "none";
    box.innerHTML = "";
    return;
  }
  const chemDb = window.CASTEP_CHEM_POT_DB;
  const savedKey = chemDb ? chemDb.loadMpApiKey() : "";
  box.style.display = "flex";
  box.innerHTML = `
    <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap;">
      <strong>➕ Add Competing Phase (Manual ΔH<sub>f</sub>) or Fetch from Materials Project (BYOK)</strong>
      <button type="button" class="pd-side-mini-btn" onclick="toggleFeMpDrawer()">✕ Close</button>
    </div>
    <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
      <input type="text" id="fe-add-phase-formula" class="castep-input-sm" style="width:125px;" placeholder="Formula (e.g. Mo2S3)" />
      <input type="number" id="fe-add-phase-dhf" class="castep-input-sm" style="width:125px;" step="0.01" placeholder="ΔH_f (eV/f.u.)" />
      <button type="button" class="pd-sort-btn active" onclick="addManualFeCompetingPhase()">+ Add Phase</button>
    </div>
    <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap; border-top:1px solid #e4d8c8; padding-top:7px;">
      <input type="password" id="fe-mp-api-key" class="castep-input-sm" style="width:230px;" value="${_feEsc(savedKey)}" placeholder="Optional Materials Project API Key (BYOK)" />
      <button type="button" class="pd-sort-btn" onclick="fetchFeCompetingPhasesFromMP()">🌐 Query Materials Project</button>
      <span id="fe-mp-status" style="font-size:11px; color:#5e5449;">Key stays locally in your browser.</span>
    </div>
  `;
}

function addManualFeCompetingPhase() {
  const fStr = (document.getElementById("fe-add-phase-formula")?.value || "").trim();
  const dhf = parseFloat(document.getElementById("fe-add-phase-dhf")?.value);
  if (!fStr || !Number.isFinite(dhf)) {
    if (typeof showToast === "function") showToast("Enter a valid formula (e.g. Mo2S3) and ΔH_f in eV/f.u. (negative).", "warn");
    return;
  }
  const counts = {};
  const rx = /([A-Z][a-z]?)(\d*)/g;
  let m;
  while ((m = rx.exec(fStr)) !== null) {
    counts[m[1]] = (counts[m[1]] || 0) + (m[2] ? parseInt(m[2], 10) : 1);
  }
  if (Object.keys(counts).length < 2) {
    if (typeof showToast === "function") showToast("Competing phase must contain at least 2 elements.", "warn");
    return;
  }
  const S = window.FE_STUDIO_STATE;
  const { fu } = _feCountsReduceGcd(counts);
  const totAt = Object.values(fu).reduce((a, b) => a + b, 0);
  S.competingPhases.push({
    id: S.nextId++,
    name: fStr,
    formula: fStr,
    counts: fu,
    fuCounts: fu,
    zFu: 1,
    totalAtoms: totAt,
    dHfPerFu: dhf,
    dHfPerAtom: dhf / Math.max(1, totAt),
    checked: true,
    isDbPhase: true,
    source: "Manual ΔH_f"
  });
  _feNormalizeElementRefsAndThermodynamics({ preserveCustomSlopes: true });
  renderFormationEnergyAll();
  if (typeof showToast === "function") showToast(`Added competing phase ${fStr} (ΔH_f = ${dhf.toFixed(2)} eV/f.u.)`, "success");
}
window.addManualFeCompetingPhase = addManualFeCompetingPhase;

async function fetchFeCompetingPhasesFromMP() {
  const chemDb = window.CASTEP_CHEM_POT_DB;
  const S = window.FE_STUDIO_STATE;
  const key = (document.getElementById("fe-mp-api-key")?.value || "").trim();
  const stEl = document.getElementById("fe-mp-status");
  if (!chemDb) return;
  if (key) chemDb.saveMpApiKey(key);
  const hostEls = S.pristines[0] ? Object.keys(S.pristines[0].counts || {}) : Object.keys(S.elementRefs || {});
  if (hostEls.length < 2) {
    if (stEl) stEl.textContent = "Load a multi-element host first.";
    return;
  }
  if (stEl) stEl.textContent = `Querying Materials Project (${hostEls.join("-")})...`;
  try {
    const phases = await chemDb.fetchCompetingPhasesFromMP(hostEls, key);
    const hostKey = chemDb.stoichKey(S.pristines[0]?.counts || {});
    let added = 0;
    phases.forEach(p => {
      if (chemDb.stoichKey(p.fuCounts) === hostKey) return;
      S.competingPhases = S.competingPhases.filter(old => chemDb.stoichKey(old.fuCounts || old.counts) !== chemDb.stoichKey(p.fuCounts));
      const totAt = Object.values(p.fuCounts).reduce((a, b) => a + b, 0);
      S.competingPhases.push({
        id: S.nextId++,
        name: p.formula,
        formula: p.formula,
        counts: p.fuCounts,
        fuCounts: p.fuCounts,
        zFu: 1,
        totalAtoms: totAt,
        dHfPerFu: p.dHfPerFu,
        dHfPerAtom: p.dHfPerFu / Math.max(1, totAt),
        checked: true,
        isDbPhase: true,
        source: p.source
      });
      added++;
    });
    if (stEl) stEl.textContent = `Loaded ${added} stable competing phase(s) from Materials Project!`;
    _feNormalizeElementRefsAndThermodynamics({ preserveCustomSlopes: true });
    renderFormationEnergyAll();
  } catch (err) {
    if (stEl) stEl.textContent = `⚠️ ${err.message || err}`;
  }
}
window.fetchFeCompetingPhasesFromMP = fetchFeCompetingPhasesFromMP;

function onFeControlChange() {
  const S = window.FE_STUDIO_STATE;
  const gVal = (id, fb) => document.getElementById(id)?.value ?? fb;
  const gNum = (id, fb) => { const n = parseFloat(document.getElementById(id)?.value); return Number.isFinite(n) ? n : fb; };
  const gChk = (id, fb) => { const el = document.getElementById(id); return el ? Boolean(el.checked) : fb; };

  const newAxis = gVal("fe-axis-element", S.axisElement);
  const axisChanged = newAxis !== S.axisElement && !S.activeDemo;
  S.energyPref = gVal("fe-energy-pref", S.energyPref);
  S.formulaMode = gVal("fe-formula-mode", S.formulaMode || "zn_std");
  S.axisElement = newAxis;
  S.muMin = gNum("fe-mu-min", S.muMin);
  S.muMax = gNum("fe-mu-max", S.muMax);
  if (S.muMin >= S.muMax) S.muMin = S.muMax - 0.5;
  S.boundX = gNum("fe-bound-x", S.boundX);
  S.boundLabel = gVal("fe-bound-label", S.boundLabel);
  S.leftLabel = gVal("fe-left-label", S.leftLabel);
  S.rightLabel = gVal("fe-right-label", S.rightLabel);
  S.tempK = Math.max(10, gNum("fe-temp-input", S.tempK));
  S.fermiEv = gNum("fe-fermi-input", S.fermiEv);
  S.hostEgapEv = Math.max(0.1, gNum("fe-egap-input", S.hostEgapEv || 2.0));
  S.hostVbmEv = gNum("fe-vbm-input", S.hostVbmEv || 0.0);
  S.gasTempCorrEnabled = gChk("fe-gas-tp-toggle", S.gasTempCorrEnabled);
  S.gasPressureAtm = Math.max(1e-18, gNum("fe-gas-pressure", S.gasPressureAtm || 1.0));
  S.showBoundLine = gChk("fe-show-bound", S.showBoundLine);
  S.clipAtBound = gChk("fe-clip-at-bound", S.clipAtBound);
  S.legendOutside = gChk("fe-legend-outside", S.legendOutside);
  S.showFieldDelta = gChk("fe-show-field-delta", S.showFieldDelta);

  _feNormalizeElementRefsAndThermodynamics({ preserveCustomSlopes: !axisChanged });
  renderFormationEnergyAll();
}
window.onFeControlChange = onFeControlChange;

function resetFeStudioSettings() {
  const S = window.FE_STUDIO_STATE;
  S.formulaMode = "zn_std";
  S.energyPref = "auto";
  S.tempK = 1000;
  S.fermiEv = 0.0;
  S.showBoundLine = true;
  S.clipAtBound = true;
  S.legendOutside = true;
  S.showZeroRef = false;
  S.showFieldDelta = false;

  if (S.activeDemo === "mosi2n2p2") {
    S.axisElement = "Mo";
    S.muMin = -1.52;
    S.muMax = 0.0;
    S.boundX = -1.02;
    S.boundLabel = "P-rich";
    S.leftLabel = "N-rich";
    S.rightLabel = "Mo-rich";
  } else if (S.activeDemo === "mosse_efield") {
    S.axisElement = "Mo";
    S.muMin = -1.20;
    S.muMax = 0.0;
    S.boundX = -0.60;
    S.boundLabel = "Se-rich";
    S.leftLabel = "S-rich";
    S.rightLabel = "Mo-rich";
  } else {
    S.muMin = -1.52;
    S.muMax = 0.0;
    S.boundX = -1.02;
    S.boundLabel = "P-rich";
    S.leftLabel = "N-rich";
    S.rightLabel = "Mo-rich";
  }

  if (typeof PlotViewportEngine !== "undefined") {
    PlotViewportEngine.reset("fe-main-canvas");
  }
  _feNormalizeElementRefsAndThermodynamics({ preserveCustomSlopes: false });
  _feSyncControlsFromState();
  renderFormationEnergyAll();
  if (typeof showToast === "function") {
    showToast("↺ Reset Formation Energy & Chemical Potential settings to defaults.", "info");
  }
}
window.resetFeStudioSettings = resetFeStudioSettings;

function _feSyncControlsFromState() {
  const S = window.FE_STUDIO_STATE;
  const elSel = document.getElementById("fe-axis-element");
  const els = Object.keys(S.elementRefs || {});
  if (elSel) {
    elSel.innerHTML = (els.length ? els : ["Mo"]).map(el =>
      `<option value="${_feEsc(el)}" ${el === S.axisElement ? "selected" : ""}>${_feEsc(el)}</option>`
    ).join("");
  }
  const setV = (id, val) => { const el = document.getElementById(id); if (el && document.activeElement !== el) el.value = String(val); };
  const setC = (id, chk) => { const el = document.getElementById(id); if (el) el.checked = Boolean(chk); };
  setV("fe-energy-pref", S.energyPref);
  setV("fe-formula-mode", S.formulaMode || "zn_std");
  setV("fe-mu-min", S.muMin);
  setV("fe-mu-max", S.muMax);
  setV("fe-bound-x", S.boundX);
  setV("fe-bound-label", S.boundLabel);
  setV("fe-left-label", S.leftLabel);
  setV("fe-right-label", S.rightLabel);
  setV("fe-temp-input", S.tempK);
  setV("fe-fermi-input", S.fermiEv);
  setV("fe-egap-input", Number(S.hostEgapEv || 2.0).toFixed(2));
  setV("fe-vbm-input", Number(S.hostVbmEv || 0.0).toFixed(2));
  setC("fe-gas-tp-toggle", S.gasTempCorrEnabled);
  setV("fe-gas-pressure", S.gasPressureAtm || 1.0);
  setC("fe-show-bound", S.showBoundLine);
  setC("fe-clip-at-bound", S.clipAtBound);
  setC("fe-legend-outside", S.legendOutside);
  setC("fe-show-field-delta", S.showFieldDelta);
  document.querySelectorAll("#fe-view-tab-bar .sv-view-tab-btn").forEach(b => {
    b.classList.toggle("active", b.dataset.feView === S.activeView);
  });
}

function _feUpdateElementMu0(el, rawVal) {
  const n = parseFloat(rawVal);
  if (!Number.isFinite(n)) return;
  const S = window.FE_STUDIO_STATE;
  if (!S.elementRefs[el]) S.elementRefs[el] = { slopeA: 0, constB: 0, minMu: null, maxMu: 0 };
  S.elementRefs[el].mu0 = n;
  S.elementRefs[el].sourceKind = "manual";
  S.elementRefs[el].source = "Manual Input";
  _feNormalizeElementRefsAndThermodynamics({ preserveCustomSlopes: true });
  renderFormationEnergyAll();
}
window._feUpdateElementMu0 = _feUpdateElementMu0;

function _feUpdateElementSlope(el, field, rawVal) {
  const n = parseFloat(rawVal);
  if (!Number.isFinite(n)) return;
  const S = window.FE_STUDIO_STATE;
  if (S.elementRefs[el]) {
    S.elementRefs[el][field] = n;
    _feNormalizeElementRefsAndThermodynamics({ preserveCustomSlopes: true });
    renderFormationEnergyAll();
  }
}
window._feUpdateElementSlope = _feUpdateElementSlope;

function addFeManualElementRef(rawEl) {
  const S = window.FE_STUDIO_STATE;
  const inp = document.getElementById("fe-add-el-input");
  const clean = _feCleanElement(rawEl || inp?.value || "");
  if (!clean || !FE_FALLBACK_MU0[clean]) {
    if (typeof showToast === "function") showToast("Enter a valid element symbol (e.g. Ti, Fe, O, La, Se).", "warn");
    return;
  }
  if (!S.elementRefs[clean]) {
    S.elementRefs[clean] = {
      mu0: FE_FALLBACK_MU0[clean],
      slopeA: 0,
      constB: 0,
      minMu: null,
      maxMu: 0,
      sourceKind: "manual",
      source: `Auto PBE Ref (${_feGetElementCrystalSpec(clean).title})`
    };
  }
  if (inp) inp.value = "";
  _feNormalizeElementRefsAndThermodynamics({ preserveCustomSlopes: true });
  renderFormationEnergyAll();
  if (typeof showToast === "function") showToast(`Added ${clean} chemical potential μ⁰ = ${S.elementRefs[clean].mu0.toFixed(2)} eV/at. (${_feGetElementCrystalSpec(clean).title})!`, "success");
}
window.addFeManualElementRef = addFeManualElementRef;

function toggleFeCompetingPhaseChecked(id, chk) {
  const p = (window.FE_STUDIO_STATE.competingPhases || []).find(x => x.id === id);
  if (p) { p.checked = Boolean(chk); _feNormalizeElementRefsAndThermodynamics(); renderFormationEnergyAll(); }
}
window.toggleFeCompetingPhaseChecked = toggleFeCompetingPhaseChecked;

function removeFeCompetingPhaseById(id) {
  const S = window.FE_STUDIO_STATE;
  S.competingPhases = (S.competingPhases || []).filter(x => x.id !== id);
  _feNormalizeElementRefsAndThermodynamics();
  // Auto-select two-panel Final E & Formation E profile (a)(b) when comparing multiple doped/polymorph configurations of the same stoichiometry
  if (!S.activeDemo && !S.summary?.hasFieldSweep && S.cases.length >= 2) {
    const firstDnSig = JSON.stringify(Object.entries(S.cases[0].deltaN || {}).sort());
    const allSameDn = S.cases.every(c => JSON.stringify(Object.entries(c.deltaN || {}).sort()) === firstDnSig);
    if (allSameDn && firstDnSig !== "[]") {
      S.activeView = "stab_profile";
    }
  }
  renderFormationEnergyAll();
}
window.removeFeCompetingPhaseById = removeFeCompetingPhaseById;

function _feDrawLegendBox(ctx, legX, legY, legW, items, st, px, py, pw, ph) {
  if (typeof isPlotLegendVisible === "function" && !isPlotLegendVisible("fe-main-canvas")) return;
  if (!items.length) return;
  const legPx = Math.max(9.5, (st.legendSize || 11) - 0.3);
  const maxAvailH = Math.max(120, (ph || 420) - 16);
  const rowH = Math.min(Math.max(15, Math.round(legPx * 1.46)), Math.floor((maxAvailH - 10) / Math.max(1, items.length)));
  const boxH = items.length * rowH + 10;
  ctx.save();
  ctx.fillStyle = "rgba(255, 255, 255, 0.96)";
  ctx.strokeStyle = st.inkColor;
  ctx.lineWidth = Math.max(1.1, (st.borderWidth || 1.6) * 0.75);
  ctx.fillRect(legX, legY, legW, boxH);
  ctx.strokeRect(legX, legY, legW, boxH);
  items.forEach((it, idx) => {
    const cy = legY + 5 + rowH * (idx + 0.5);
    ctx.strokeStyle = it.color;
    ctx.lineWidth = it.width || st.lineWidth || 2.0;
    ctx.setLineDash(it.dash || []);
    ctx.beginPath();
    ctx.moveTo(legX + 8, cy);
    ctx.lineTo(legX + 34, cy);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = st.inkColor;
    ctx.font = `600 ${legPx}px ${st.fontFamily}`;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    _feDrawSci(ctx, it.sciLabel || it.label, legX + 41, cy);
  });
  ctx.restore();
}

function _feDrawMainCanvas(targetCanvas = null, dprOverride = null) {
  const canvas = targetCanvas || document.getElementById("fe-main-canvas");
  if (!canvas) return;
  const S = window.FE_STUDIO_STATE;
  const st = _feGetPlotStyle();
  const active = S.cases.filter(c => c.checked && Number.isFinite(c.efAtRight));

  const parentW = canvas.parentElement ? Math.max(660, canvas.parentElement.clientWidth - 18) : 920;
  const cssW = targetCanvas ? 980 : Math.min(980, parentW);
  const cssH = Math.max(460, Math.min(540, Math.round(cssW * 0.58)));
  const dpr = dprOverride || Math.min(3, window.devicePixelRatio || 2);
  canvas.width = Math.round(cssW * dpr);
  canvas.height = Math.round(cssH * dpr);
  canvas.style.width = `${cssW}px`;
  canvas.style.height = `${cssH}px`;

  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, cssW, cssH);

  if (!active.length) {
    canvas._vpPanels = [];
    canvas._fePlotMeta = null;
    if (!targetCanvas && typeof syncCanvasEmptyOverlay === "function") {
      syncCanvasEmptyOverlay(canvas, {
        icon: "🧪",
        title: "Formation Energy & Chemical Potential Studio",
        subtitle: "Upload pristine & defect/field CASTEP folders, or click Demo to analyze E_f(μ_X), rich/poor stability, and defect concentrations.",
        minHeight: 360
      });
    } else {
      ctx.fillStyle = "#5c493c";
      ctx.font = `600 13.5px ${st.fontFamily}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("Upload Pristine & Defect/Field CASTEP folders — or click Demo — to plot Formation Energy.", cssW / 2, cssH / 2, Math.max(200, cssW - 40));
    }
    return;
  } else if (!targetCanvas && typeof syncCanvasEmptyOverlay === "function") {
    syncCanvasEmptyOverlay(canvas, null);
  }

  canvas._logicalW = cssW;
  canvas._logicalH = cssH;
  const getVp = (pk) => (typeof PlotViewportEngine !== "undefined" && !targetCanvas)
    ? PlotViewportEngine.getViewport("fe-main-canvas", S.activeView || "chem_pot", pk)
    : { x0: 0, x1: 1, y0: 0, y1: 1 };

  const vp = getVp("A");
  const legFontPx = Math.max(9.5, (st.legendSize || 11) - 0.3);
  const legItems = active.slice(0, 22).map(c => ({
    label: c.defectLabel,
    sciLabel: _feFormatDefectCanvasLabel(c.defectLabel),
    color: c.color,
    dash: c.dash,
    width: c.width || st.lineWidth || 2.0
  }));
  ctx.font = `600 ${legFontPx}px ${st.fontFamily}`;
  const measureLegW = (it) => (typeof measureSciText === "function"
    ? measureSciText(ctx, it.sciLabel || it.label)
    : ctx.measureText(it.label || "").width);
  const maxLblW = legItems.length ? Math.max(...legItems.map(measureLegW)) : 60;
  const legW = Math.min(260, Math.max(92, Math.ceil(maxLblW) + 52));

  const feLegOn = typeof isPlotLegendVisible !== "function" || isPlotLegendVisible("fe-main-canvas");
  const useRightOutsideLeg = feLegOn && S.legendOutside && (S.activeView === "chem_pot" || S.activeView === "field_sweep" || S.activeView === "conc_temp");
  const padL = 74;
  const padT = 36;
  const padB = S.activeView === "chem_pot" ? 72 : 58;
  const padR = useRightOutsideLeg ? (legW + 26) : 28;
  const pw = Math.max(220, cssW - padL - padR);
  const ph = Math.max(240, cssH - padT - padB);

  const panels = [];
  const plotHelpers = {
    drawBoxAxes: _feDrawBoxAxes,
    drawLegendBox: _feDrawLegendBox
  };
  const plotDims = { cssW, cssH, padL, padT, legW, legItems, legFontPx, useRightOutsideLeg };

  if (S.activeView === "chem_pot" && window.FE_PRO_PLOTS) {
    const out = window.FE_PRO_PLOTS.drawTab1ChemPot(ctx, S, st, active, vp, plotDims, plotHelpers);
    panels.push(...out.panels);
    canvas._fePlotMeta = out.plotMeta;
  } else if (S.activeView === "stability_poly" && window.FE_PRO_PLOTS) {
    const out = window.FE_PRO_PLOTS.drawTab2StabilityPolygon(ctx, S, st, vp, plotDims, plotHelpers);
    panels.push(...out.panels);
    canvas._fePlotMeta = out.plotMeta;
  } else if (S.activeView === "stab_profile" && window.FE_PRO_PLOTS) {
    const out = window.FE_PRO_PLOTS.drawTab3FinalAndEf(ctx, S, st, active, getVp, plotDims, plotHelpers);
    panels.push(...out.panels);
    canvas._fePlotMeta = out.plotMeta;
  } else if (S.activeView === "rich_poor" && window.FE_PRO_PLOTS) {
    const out = window.FE_PRO_PLOTS.drawTab4RichPoor(ctx, S, st, active, vp, plotDims, plotHelpers);
    panels.push(...out.panels);
    canvas._fePlotMeta = out.plotMeta;
  } else if (S.activeView === "field_sweep" && window.FE_PRO_PLOTS && typeof window.FE_PRO_PLOTS.drawTab5FermiOrField === "function") {
    const out = window.FE_PRO_PLOTS.drawTab5FermiOrField(ctx, S, st, active, vp, plotDims, plotHelpers);
    panels.push(...out.panels);
    canvas._fePlotMeta = out.plotMeta;
  } else if (S.activeView === "conc_temp" && window.FE_PRO_PLOTS && typeof window.FE_PRO_PLOTS.drawTab6ConcTemp === "function") {
    const out = window.FE_PRO_PLOTS.drawTab6ConcTemp(ctx, S, st, active, vp, plotDims, plotHelpers);
    panels.push(...out.panels);
    canvas._fePlotMeta = out.plotMeta;
  } else if (S.activeView === "chem_pot") {
    // 1. E_f vs Chemical Potential (μ_X) — matches publication reference style cleanly!
    const xBaseLo = S.muMin, xBaseHi = S.muMax;
    const ysAll = [];
    active.forEach(c => {
      if (Number.isFinite(c.efAtLeft)) ysAll.push(c.efAtLeft);
      if (Number.isFinite(c.efAtRight)) ysAll.push(c.efAtRight);
    });
    const yMinRaw = ysAll.length ? Math.min(...ysAll) : 0;
    const yMaxRaw = ysAll.length ? Math.max(...ysAll) : 8;
    const yPad = Math.max(0.25, (yMaxRaw - yMinRaw) * 0.08);
    const yBaseLo = Math.floor((yMinRaw - yPad) * 4) / 4;
    const yBaseHi = Math.ceil((yMaxRaw + yPad) * 4) / 4;

    const yAxisEqLbl = S.formulaMode === "eq1_paper" ? "E_{defect} (eV)" : "E_{F} (eV)";
    const g = _feDrawBoxAxes(
      ctx, padL, padT, pw, ph, xBaseLo, xBaseHi, yBaseLo, yBaseHi,
      `μ_{${S.axisElement}} (eV)`, yAxisEqLbl, "", st, { vp, xTicks: 7, yTicks: 7, zeroXLine: false }
    );
    panels.push({ key: "A", px: g.px, py: g.py, pw: g.pw, ph: g.ph, zoomX: true, zoomY: true });

    // Clipped plot interior (lines + optional P-rich stability boundary)
    ctx.save();
    ctx.beginPath();
    ctx.rect(g.px, g.py, g.pw, g.ph);
    ctx.clip();

    if (S.showBoundLine && Number.isFinite(S.boundX) && S.boundX > g.xLo && S.boundX < g.xHi) {
      const bx = g.toX(S.boundX);
      ctx.strokeStyle = "#1e293b";
      ctx.lineWidth = 1.4;
      ctx.setLineDash([2, 3]);
      ctx.beginPath();
      ctx.moveTo(bx, g.py);
      ctx.lineTo(bx, g.py + g.ph);
      ctx.stroke();
      ctx.setLineDash([]);
      if (S.boundLabel) {
        ctx.fillStyle = st.inkColor;
        ctx.font = `700 ${Math.max(10.5, st.tickSize)}px ${st.fontFamily}`;
        ctx.textAlign = "center";
        ctx.textBaseline = "top";
        ctx.fillText(S.boundLabel, bx, g.py + 12);
      }
    }

    const screenPts = [];
    active.forEach(c => {
      const x1 = Math.max(g.xLo, c.xStart);
      const x2 = Math.min(g.xHi, S.muMax);
      if (x2 <= x1) return;
      const y1 = c.evalAtMuX(x1);
      const y2 = c.evalAtMuX(x2);
      if (!Number.isFinite(y1) || !Number.isFinite(y2)) return;
      const sx1 = g.toX(x1), sy1 = g.toY(y1), sx2 = g.toX(x2), sy2 = g.toY(y2);
      ctx.strokeStyle = c.color;
      ctx.lineWidth = c.width || st.lineWidth || 2.1;
      ctx.setLineDash(c.dash || []);
      ctx.beginPath();
      ctx.moveTo(sx1, sy1);
      ctx.lineTo(sx2, sy2);
      ctx.stroke();
      ctx.setLineDash([]);
      if (window.PlotLegendPlacer) {
        PlotLegendPlacer.samplePolyline([[sx1, sy1], [sx2, sy2]], g.px, g.py, g.pw, g.ph, screenPts, 10);
      }
    });
    ctx.restore();

    // Rich regime annotations outside lower corners (e.g. N-rich on left, Mo-rich on right)
    ctx.save();
    ctx.fillStyle = st.inkColor;
    ctx.font = `700 ${Math.max(10.5, st.tickSize)}px ${st.fontFamily}`;
    ctx.textBaseline = "top";
    if (S.leftLabel) {
      ctx.textAlign = "center";
      ctx.fillText(S.leftLabel, g.px + 12, g.py + g.ph + 44);
    }
    if (S.rightLabel) {
      ctx.textAlign = "center";
      ctx.fillText(S.rightLabel, g.px + g.pw - 12, g.py + g.ph + 44);
    }
    ctx.restore();

    if (useRightOutsideLeg) {
      const legY = Math.max(g.py, g.py + (g.ph - (legItems.length * Math.min(Math.max(15, Math.round(legFontPx * 1.46)), Math.floor((g.ph - 26) / Math.max(1, legItems.length))) + 10)) * 0.5);
      _feDrawLegendBox(ctx, g.px + g.pw + 14, legY, legW, legItems, st, g.px, g.py, g.pw, g.ph);
    } else if (legItems.length && window.PlotLegendPlacer) {
      const boxH = legItems.length * Math.max(15, Math.round(legFontPx * 1.46)) + 10;
      const pos = PlotLegendPlacer.findBestPos(g.px, g.py, g.pw, g.ph, legW, boxH, screenPts, { prefer: "tr", pad: 7 });
      _feDrawLegendBox(ctx, pos.x, pos.y, legW, legItems, st, g.px, g.py, g.pw, g.ph);
    }

    canvas._fePlotMeta = { view: "chem_pot", g, active };
    if (panels[0]) {
      panels[0].baseX = [xBaseLo, xBaseHi];
      panels[0].baseY = [yBaseLo, yBaseHi];
    }
  } else if (S.activeView === "stab_profile") {
    // 2-Panel Publication Profile: (a) Final Energy Bar Chart (Pure + Doped/Cases) & (b) Formation Energy Square-Marker Curve
    const padLA = 74;
    const gapMid = 74;
    const padRB = 24;
    const panelW = Math.max(150, Math.floor((cssW - padLA - gapMid - padRB) / 2));
    const xA = padLA;
    const xB = padLA + panelW + gapMid;
    const phStab = Math.max(240, cssH - padT - 44);
    const vpA = getVp("A");
    const vpB = getVp("B");
    const hitMidX = xA + panelW + Math.round(gapMid * 0.45);

    // Panel (a): Pure host(s) + checked doped/defect structures total energies
    const refP = S.pristines[0] || null;
    const barsA = [];
    const cleanPure = _feGetPristineDisplayLabel(refP);
    if (refP) {
      const ePrVal = _feSelectPreferredEnergy(refP, S.resolvedAutoEnergyKey || S.energyPref || "auto").val;
      if (Number.isFinite(ePrVal)) {
        barsA.push({
          label: cleanPure,
          sciLabel: _feFormatDefectCanvasLabel(cleanPure),
          eVal: ePrVal,
          isPure: true
        });
      }
    }
    active.slice(0, 14).forEach(c => {
      if (Number.isFinite(c.eDefVal)) {
        barsA.push({
          label: c.defectLabel,
          sciLabel: _feFormatDefectCanvasLabel(c.defectLabel),
          eVal: c.eDefVal,
          isPure: false,
          stabRank: c.stabRank
        });
      }
    });

    const maxAbsA = barsA.length ? Math.max(...barsA.map(b => Math.abs(b.eVal))) : 1;
    const useKevA = maxAbsA >= 1500;
    const scaleA = useKevA ? 0.001 : 1.0;
    const unitA = useKevA ? "keV" : "eV";
    const scaledValsA = barsA.map(b => b.eVal * scaleA);
    const minA = scaledValsA.length ? Math.min(...scaledValsA) : -1;
    const maxA = scaledValsA.length ? Math.max(...scaledValsA) : 0;
    const spanA = Math.max(useKevA ? 0.12 : 1.0, maxA - minA);
    const slotWEstA = panelW / Math.max(1, barsA.length);
    const barFontPxA = Math.max(9.5, st.tickSize - 0.5);
    ctx.font = `700 ${barFontPxA}px ${st.fontFamily}`;
    const maxBarLblWA = barsA.length ? Math.max(...barsA.map(b => (typeof measureSciText === "function" ? measureSciText(ctx, b.sciLabel) : ctx.measureText(b.label || "").width))) : 20;
    const tiltBarLabelsA = maxBarLblWA > slotWEstA - 4;
    const allNegA = maxA < 0;
    const yLoA = allNegA ? (minA - spanA * (tiltBarLabelsA ? 0.36 : 0.24)) : Math.min(0, minA - spanA * 0.2);
    const yHiA = allNegA ? (maxA + spanA * 0.34) : (maxA + spanA * 0.28);

    const gA = _feDrawBoxAxes(
      ctx, xA, padT, panelW, phStab, 0, Math.max(1, barsA.length), yLoA, yHiA,
      "", `Final Energy (${unitA})`, "", st, { vp: vpA, hideXTicks: true, zoomX: false, zoomY: true }
    );
    panels.push({
      key: "A", px: gA.px, py: gA.py, pw: gA.pw, ph: gA.ph,
      hitX: 0, hitY: 0, hitW: hitMidX, hitH: cssH,
      zoomX: false, zoomY: true, baseX: [0, Math.max(1, barsA.length)], baseY: [yLoA, yHiA],
      label: `Final Energy (${unitA})`
    });

    ctx.save();
    ctx.beginPath();
    ctx.rect(gA.px, gA.py, gA.pw, gA.ph);
    ctx.clip();
    const slotWA = gA.pw / Math.max(1, barsA.length);
    const barWA = Math.min(44, slotWA * 0.56);
    barsA.forEach((b, idx) => {
      const yv = b.eVal * scaleA;
      const cx = gA.px + slotWA * (idx + 0.5);
      const bx = cx - barWA * 0.5;
      let yStart, yEnd;
      if (allNegA) {
        yStart = gA.py - 1;
        yEnd = gA.toY(yv);
      } else {
        yStart = gA.toY(Math.max(gA.yLo, 0));
        yEnd = gA.toY(yv);
      }
      const rTop = Math.min(yStart, yEnd);
      const rH = Math.max(2, Math.abs(yEnd - yStart));
      ctx.fillStyle = "#ef4444";
      ctx.fillRect(bx, rTop, barWA, rH);
      // Publication diagonal red hatch inside bar
      ctx.save();
      ctx.beginPath();
      ctx.rect(bx, rTop, barWA, rH);
      ctx.clip();
      ctx.strokeStyle = "#991b1b";
      ctx.lineWidth = 0.85;
      for (let d = -rH; d < barWA + rH; d += 5) {
        ctx.beginPath();
        ctx.moveTo(bx + d, rTop + rH);
        ctx.lineTo(bx + d + rH * 0.75, rTop);
        ctx.stroke();
      }
      ctx.restore();
      ctx.strokeStyle = "#0f172a";
      ctx.lineWidth = 1.15;
      ctx.strokeRect(bx, rTop, barWA, rH);

      // Clean centered label directly under hanging bar (auto-tilts whenever text exceeds slot width)
      const lblW = (typeof measureSciText === "function" ? measureSciText(ctx, b.sciLabel) : ctx.measureText(b.label || "").width);
      const lblY = allNegA ? Math.min(gA.py + gA.ph - 12, rTop + rH + 11) : Math.max(gA.py + 12, rTop - 10);
      ctx.save();
      ctx.fillStyle = b.isPure ? "#991b1b" : st.inkColor;
      ctx.font = `700 ${Math.max(9.5, st.tickSize - 0.5)}px ${st.fontFamily}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      if (lblW > slotWA - 4) {
        const tiltY = allNegA ? Math.min(gA.py + gA.ph - 14, rTop + rH + 16) : Math.max(gA.py + 16, rTop - 14);
        ctx.translate(cx, tiltY);
        ctx.rotate(-Math.PI / 5);
        _feDrawSci(ctx, b.sciLabel, 0, 0);
      } else {
        _feDrawSci(ctx, b.sciLabel, cx, lblY);
      }
      ctx.restore();
    });
    ctx.restore();

    // Panel (b): Formation Energy Curve with Blue Square Markers
    const ptsB = active.slice(0, 20).map((c, idx) => ({
      idx,
      x: idx,
      y: c.efAtRight,
      rec: c,
      sciLabel: _feFormatDefectCanvasLabel(c.defectLabel)
    }));
    const yValsB = ptsB.map(p => p.y);
    const minB = yValsB.length ? Math.min(...yValsB) : 0;
    const maxB = yValsB.length ? Math.max(...yValsB) : 1;
    const spanB = Math.max(0.08, maxB - minB);
    const yLoB = minB - spanB * 0.22;
    const yHiB = maxB + spanB * 0.22;
    const xLoB = -0.45;
    const xHiB = Math.max(0.55, ptsB.length - 0.55);
    const yLblB = S.formulaMode === "eq1_paper" ? "Formation Energy E_{defect} (eV)" : "Formation Energy (eV)";

    const gB = _feDrawBoxAxes(
      ctx, xB, padT, panelW, phStab, xLoB, xHiB, yLoB, yHiB,
      "", yLblB, "", st, { vp: vpB, hideXTicks: true, zoomX: true, zoomY: true }
    );
    panels.push({
      key: "B", px: gB.px, py: gB.py, pw: gB.pw, ph: gB.ph,
      hitX: hitMidX, hitY: 0, hitW: cssW - hitMidX, hitH: cssH,
      zoomX: true, zoomY: true, baseX: [xLoB, xHiB], baseY: [yLoB, yHiB],
      label: `Formation Energy (eV)`
    });

    ctx.save();
    ctx.beginPath();
    ctx.rect(gB.px, gB.py, gB.pw, gB.ph);
    ctx.clip();
    const polyB = ptsB.map(p => [gB.toX(p.x), gB.toY(p.y)]);
    if (polyB.length >= 2) {
      ctx.strokeStyle = "#0000cc";
      ctx.lineWidth = Math.max(2.0, st.lineWidth || 2.1);
      ctx.beginPath();
      polyB.forEach((pt, i) => (i === 0 ? ctx.moveTo(pt[0], pt[1]) : ctx.lineTo(pt[0], pt[1])));
      ctx.stroke();
    }
    const placedB = [];
    ptsB.forEach((p, i) => {
      const [sx, sy] = polyB[i];
      const sz = 7;
      ctx.fillStyle = "#0000cc";
      ctx.fillRect(sx - sz / 2, sy - sz / 2, sz, sz);
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 1.0;
      ctx.strokeRect(sx - sz / 2, sy - sz / 2, sz, sz);

      // Place clean point label avoiding top/bottom frame clipping & previous point labels
      ctx.font = `700 ${Math.max(10, st.tickSize)}px ${st.fontFamily}`;
      const preferBelow = sy < gB.py + 26;
      const offsetDir = preferBelow ? 15 : -14;
      let lx = sx;
      if (i === 0 && sx < gB.px + 34) lx = sx + 12;
      else if (i === ptsB.length - 1 && sx > gB.px + gB.pw - 34) lx = sx - 12;
      let ly = Math.max(gB.py + 12, Math.min(gB.py + gB.ph - 12, sy + offsetDir));
      for (const prevP of placedB) {
        if (Math.abs(prevP.x - lx) < 42 && Math.abs(prevP.y - ly) < 14) {
          ly = Math.max(gB.py + 12, Math.min(gB.py + gB.ph - 12, sy - offsetDir));
          break;
        }
      }
      placedB.push({ x: lx, y: ly });
      ctx.fillStyle = st.inkColor;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      _feDrawSci(ctx, p.sciLabel, lx, ly);
    });
    ctx.restore();

    canvas._fePlotMeta = { view: "stab_profile", gA, gB, barsA, ptsB, unitA, scaleA };
  } else if (S.activeView === "rich_poor") {
    // 2. Grouped Column Chart comparing Limits (Left X-poor, Bound, Right X-rich), sorted most-stable-first
    const shown = [...active].sort((a, b) => (a.stabRank ?? 9e9) - (b.stabRank ?? 9e9) || (a.efAtRight ?? 99) - (b.efAtRight ?? 99)).slice(0, 14);
    const ysAll = [0];
    shown.forEach(c => {
      if (Number.isFinite(c.efAtLeft)) ysAll.push(c.efAtLeft);
      if (Number.isFinite(c.efAtBound)) ysAll.push(c.efAtBound);
      if (Number.isFinite(c.efAtRight)) ysAll.push(c.efAtRight);
    });
    const yLo = Math.floor(Math.min(...ysAll) * 2) / 2;
    const yHi = Math.ceil((Math.max(...ysAll) + 0.6) * 2) / 2;
    const yBarLbl = S.formulaMode === "eq1_paper" ? "E_{defect} (eV)" : "E_{F} (eV)";
    const g = _feDrawBoxAxes(
      ctx, padL, padT, pw, ph, 0, Math.max(1, shown.length), yLo, yHi,
      "Defect / Case Index", yBarLbl, `${S.summary?.hostFormula || "Host"} Formation Energy Across Synthesis Limits`,
      st, { vp, hideXTicks: true, zoomX: false, zoomY: true }
    );
    panels.push({ key: "A", px: g.px, py: g.py, pw: g.pw, ph: g.ph, zoomX: false, zoomY: true });

    const seriesDefs = [
      { key: "efAtLeft", name: S.leftLabel || "Left Limit", color: "#0f766e" },
      ...(S.showBoundLine ? [{ key: "efAtBound", name: S.boundLabel || "Boundary", color: "#d97706" }] : []),
      { key: "efAtRight", name: S.rightLabel || "Right Limit", color: "#1d4ed8" }
    ];
    const slotW = g.pw / Math.max(1, shown.length);
    const grpW = slotW * 0.74;
    const barW = grpW / seriesDefs.length;

    ctx.save();
    ctx.beginPath();
    ctx.rect(g.px, g.py, g.pw, g.ph);
    ctx.clip();
    const y0Px = g.toY(Math.max(g.yLo, Math.min(g.yHi, 0)));
    shown.forEach((c, idx) => {
      const startX = g.px + slotW * idx + (slotW - grpW) * 0.5;
      seriesDefs.forEach((sd, sIdx) => {
        const val = c[sd.key];
        if (!Number.isFinite(val)) return;
        const bx = startX + sIdx * barW + 1;
        const by = g.toY(val);
        const bh = Math.abs(y0Px - by);
        ctx.fillStyle = sd.color;
        ctx.fillRect(bx, Math.min(y0Px, by), Math.max(4, barW - 2), Math.max(2, bh));
      });
    });
    ctx.restore();

    // X-axis defect labels cleanly below frame
    ctx.save();
    ctx.fillStyle = st.inkColor;
    ctx.font = `700 ${Math.max(9.5, st.tickSize - 0.8)}px ${st.fontFamily}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    shown.forEach((c, idx) => {
      const cx = g.px + slotW * (idx + 0.5);
      _feDrawSci(ctx, _feFormatDefectCanvasLabel(c.defectLabel), cx, g.py + g.ph + 7);
    });
    ctx.restore();

    // Compact legend for Left / Bound / Right limits
    const barLeg = seriesDefs.map(sd => ({ label: sd.name, sciLabel: sd.name, color: sd.color, dash: [], width: 4 }));
    _feDrawLegendBox(ctx, g.px + g.pw - 134, g.py + 8, 126, barLeg, st);
    canvas._fePlotMeta = { view: "rich_poor", g, shown };
  } else if (S.activeView === "field_sweep") {
    // 3. E_f vs External Electric Field (or Parameter X / Fermi level)
    const fieldPts = active.filter(c => Number.isFinite(c.paramVal));
    if (!fieldPts.length) {
      // Fallback: plot Charged Defect E_f vs Electronic Fermi Level E_F (0 to E_g)
      const eGap = Math.max(0.5, active[0]?.egapEv || 1.5);
      const ysAll = [];
      active.forEach(c => {
        const q = c.chargeQ || 0;
        const e0 = (c.efAtRight ?? 0) - q * S.fermiEv;
        ysAll.push(e0, e0 + q * eGap);
      });
      const yLo = Math.floor(Math.min(...ysAll) * 4) / 4;
      const yHi = Math.ceil(Math.max(...ysAll) * 4) / 4;
      const yFermiLbl = S.formulaMode === "eq1_paper" ? "E_{defect} (eV)" : "E_{F} (eV)";
      const g = _feDrawBoxAxes(
        ctx, padL, padT, pw, ph, 0, eGap, yLo, yHi,
        "Fermi Level E_{F}^{elec} − E_{VBM} (eV)", yFermiLbl,
        `Defect Formation Energy vs Fermi Level (${S.rightLabel})`, st, { vp, xTicks: 6, yTicks: 6 }
      );
      panels.push({ key: "A", px: g.px, py: g.py, pw: g.pw, ph: g.ph, zoomX: true, zoomY: true });
      const screenPts = [];
      ctx.save(); ctx.beginPath(); ctx.rect(g.px, g.py, g.pw, g.ph); ctx.clip();
      active.forEach(c => {
        const q = c.chargeQ || 0;
        const e0 = (c.efAtRight ?? 0) - q * S.fermiEv;
        const sx1 = g.toX(g.xLo), sy1 = g.toY(e0 + q * g.xLo);
        const sx2 = g.toX(g.xHi), sy2 = g.toY(e0 + q * g.xHi);
        ctx.strokeStyle = c.color; ctx.lineWidth = c.width || st.lineWidth || 2.0; ctx.setLineDash(c.dash || []);
        ctx.beginPath(); ctx.moveTo(sx1, sy1); ctx.lineTo(sx2, sy2); ctx.stroke(); ctx.setLineDash([]);
        if (window.PlotLegendPlacer) PlotLegendPlacer.samplePolyline([[sx1, sy1], [sx2, sy2]], g.px, g.py, g.pw, g.ph, screenPts, 10);
      });
      ctx.restore();
      if (useRightOutsideLeg) {
        _feDrawLegendBox(ctx, g.px + g.pw + 14, g.py + 8, legW, legItems, st);
      } else if (window.PlotLegendPlacer) {
        const bh = legItems.length * Math.max(16, Math.round(legFontPx * 1.48)) + 10;
        const pos = PlotLegendPlacer.findBestPos(g.px, g.py, g.pw, g.ph, legW, bh, screenPts, { prefer: "tr", pad: 7 });
        _feDrawLegendBox(ctx, pos.x, pos.y, legW, legItems, st);
      }
      canvas._fePlotMeta = { view: "field_sweep", g, active };
    } else {
      // Group by defectLabel across E-field sweep
      const byDef = new Map();
      fieldPts.forEach(c => {
        const k = c.defectLabel || "Case";
        if (!byDef.has(k)) byDef.set(k, []);
        byDef.get(k).push(c);
      });
      const xsAll = fieldPts.map(c => c.paramVal);
      const xLoIn = Math.min(...xsAll), xHiIn = Math.max(...xsAll);
      const xPad = Math.max(0.05, (xHiIn - xLoIn) * 0.08);
      const ysAll = [];
      const series = [];
      byDef.forEach((arr, defKey) => {
        arr.sort((a, b) => a.paramVal - b.paramVal);
        const refZero = arr.find(a => Math.abs(a.paramVal) < 1e-6) || arr[0];
        const refE = refZero?.efAtRight ?? 0;
        const pts = arr.map(a => {
          const yv = S.showFieldDelta ? (a.efAtRight - refE) : a.efAtRight;
          ysAll.push(yv);
          return { x: a.paramVal, y: yv, rec: a };
        });
        series.push({ label: defKey, sciLabel: _feFormatDefectCanvasLabel(defKey), color: arr[0].color, dash: arr[0].dash, pts });
      });
      const yMinR = Math.min(...ysAll), yMaxR = Math.max(...ysAll);
      const yPad = Math.max(0.05, (yMaxR - yMinR) * 0.14);
      const yBaseFieldLbl = S.formulaMode === "eq1_paper" ? `E_{defect} (eV) [${S.rightLabel}]` : `E_{F} (eV) [${S.rightLabel}]`;
      const g = _feDrawBoxAxes(
        ctx, padL, padT, pw, ph, xLoIn - xPad, xHiIn + xPad, yMinR - yPad, yMaxR + yPad,
        `${S.fieldAxisName} (${S.fieldAxisUnit})`, S.showFieldDelta ? "ΔE_{F} = E_{F}(E) − E_{F}(0) (eV)" : yBaseFieldLbl,
        "Formation Energy vs Electric Field", st, { vp, xTicks: 6, yTicks: 6, zeroXLine: true }
      );
      panels.push({ key: "A", px: g.px, py: g.py, pw: g.pw, ph: g.ph, zoomX: true, zoomY: true });
      const screenPts = [];
      ctx.save(); ctx.beginPath(); ctx.rect(g.px, g.py, g.pw, g.ph); ctx.clip();
      series.forEach(sr => {
        const poly = sr.pts.map(p => [g.toX(p.x), g.toY(p.y)]);
        ctx.strokeStyle = sr.color; ctx.lineWidth = st.lineWidth || 2.1; ctx.setLineDash(sr.dash || []);
        ctx.beginPath();
        poly.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p[0], p[1]) : ctx.lineTo(p[0], p[1])));
        ctx.stroke(); ctx.setLineDash([]);
        poly.forEach(p => {
          ctx.fillStyle = sr.color;
          ctx.beginPath(); ctx.arc(p[0], p[1], 3.8, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 1.2; ctx.stroke();
        });
        if (window.PlotLegendPlacer) PlotLegendPlacer.samplePolyline(poly, g.px, g.py, g.pw, g.ph, screenPts, 10);
      });
      ctx.restore();
      const sLeg = series.map(sr => ({ label: sr.label, sciLabel: sr.sciLabel, color: sr.color, dash: sr.dash }));
      if (useRightOutsideLeg) {
        _feDrawLegendBox(ctx, g.px + g.pw + 14, g.py + 8, legW, sLeg, st);
      } else if (window.PlotLegendPlacer) {
        const bh = sLeg.length * Math.max(16, Math.round(legFontPx * 1.48)) + 10;
        const pos = PlotLegendPlacer.findBestPos(g.px, g.py, g.pw, g.ph, legW, bh, screenPts, { prefer: "tr", pad: 7 });
        _feDrawLegendBox(ctx, pos.x, pos.y, legW, sLeg, st);
      }
      canvas._fePlotMeta = { view: "field_sweep", g, series };
    }
  } else {
    // 4. Equilibrium Defect Concentration log10(c) vs Chemical Potential Δμ_X at T(K)
    const kB = 8.617333262e-5;
    const T = Math.max(10, Number(S.tempK) || 1000);
    const nSitesLog = 15.0; // log10(1e15 cm^-2)
    const yAll = [];
    active.forEach(c => {
      const l1 = nSitesLog - Math.max(-2, c.efAtLeft ?? 0) / (kB * T * Math.LN10);
      const l2 = nSitesLog - Math.max(-2, c.efAtRight ?? 0) / (kB * T * Math.LN10);
      yAll.push(l1, l2);
    });
    const yLo = Math.max(-20, Math.floor(Math.min(...yAll) - 1));
    const yHi = Math.min(18, Math.ceil(Math.max(...yAll) + 1));
    const g = _feDrawBoxAxes(
      ctx, padL, padT, pw, ph, S.muMin, S.muMax, yLo, yHi,
      `μ_{${S.axisElement}} (eV)`, `log_{10} c(T=${T} K) (cm^{-2})`,
      `Equilibrium Defect Concentration at T = ${T} K`, st, { vp, xTicks: 6, yTicks: 6 }
    );
    panels.push({ key: "A", px: g.px, py: g.py, pw: g.pw, ph: g.ph, zoomX: true, zoomY: true });
    const screenPts = [];
    ctx.save(); ctx.beginPath(); ctx.rect(g.px, g.py, g.pw, g.ph); ctx.clip();
    active.forEach(c => {
      const x1 = Math.max(g.xLo, c.xStart), x2 = Math.min(g.xHi, S.muMax);
      if (x2 <= x1) return;
      const f1 = c.evalAtMuX(x1), f2 = c.evalAtMuX(x2);
      const y1 = nSitesLog - Math.max(-2, f1) / (kB * T * Math.LN10);
      const y2 = nSitesLog - Math.max(-2, f2) / (kB * T * Math.LN10);
      const sx1 = g.toX(x1), sy1 = g.toY(y1), sx2 = g.toX(x2), sy2 = g.toY(y2);
      ctx.strokeStyle = c.color; ctx.lineWidth = c.width || st.lineWidth || 2.0; ctx.setLineDash(c.dash || []);
      ctx.beginPath(); ctx.moveTo(sx1, sy1); ctx.lineTo(sx2, sy2); ctx.stroke(); ctx.setLineDash([]);
      if (window.PlotLegendPlacer) PlotLegendPlacer.samplePolyline([[sx1, sy1], [sx2, sy2]], g.px, g.py, g.pw, g.ph, screenPts, 10);
    });
    ctx.restore();
    if (useRightOutsideLeg) {
      _feDrawLegendBox(ctx, g.px + g.pw + 14, g.py + 8, legW, legItems, st);
    } else if (window.PlotLegendPlacer) {
      const bh = legItems.length * Math.max(16, Math.round(legFontPx * 1.48)) + 10;
      const pos = PlotLegendPlacer.findBestPos(g.px, g.py, g.pw, g.ph, legW, bh, screenPts, { prefer: "tr", pad: 7 });
      _feDrawLegendBox(ctx, pos.x, pos.y, legW, legItems, st);
    }
    canvas._fePlotMeta = { view: "conc_temp", g, active };
  }

  canvas._vpPanels = panels.map(p => ({
    ...p,
    label: p.label || "Formation Energy Plot",
    hitX: p.hitX ?? 0,
    hitY: p.hitY ?? 0,
    hitW: p.hitW ?? cssW,
    hitH: p.hitH ?? cssH,
    baseX: p.baseX || [0, 1],
    baseY: p.baseY || [0, 1]
  }));
  canvas._subPanelRects = panels.length > 1
    ? panels.map(p => ({ x: p.hitX, y: p.hitY, w: p.hitW, h: p.hitH, label: p.label, panels: [p.key] }))
    : [{ x: 0, y: 0, w: cssW, h: cssH, label: panels[0]?.label || "Formation Energy Plot", panels: ["A"] }];
  if (typeof CASTEP_PLOT_CTX_SPECS !== "undefined" && CASTEP_PLOT_CTX_SPECS["fe-main-canvas"]) {
    CASTEP_PLOT_CTX_SPECS["fe-main-canvas"].dataItems = [{ label: "📊 Copy Active Plot Data (TSV)", action: copyFeStudioTSV }];
  }
}

function _feHandleCanvasHover(ev) {
  const canvas = document.getElementById("fe-main-canvas");
  const rd = document.getElementById("fe-plot-readout");
  const meta = canvas?._fePlotMeta;
  if (!canvas || !rd || !meta) return;
  const rect = canvas.getBoundingClientRect();
  const mx = (ev.clientX - rect.left) * (parseFloat(canvas.style.width) || rect.width) / Math.max(1, rect.width);
  const my = (ev.clientY - rect.top) * (parseFloat(canvas.style.height) || rect.height) / Math.max(1, rect.height);

  if (meta.view === "stab_profile") {
    if (meta.gA && mx >= meta.gA.px && mx <= meta.gA.px + meta.gA.pw && my >= meta.gA.py && my <= meta.gA.py + meta.gA.ph && meta.barsA.length) {
      const idx = Math.max(0, Math.min(meta.barsA.length - 1, Math.floor(((mx - meta.gA.px) / Math.max(1, meta.gA.pw)) * meta.barsA.length)));
      const b = meta.barsA[idx];
      rd.innerHTML = `<strong>${_feFormatDefectHtml(b.label)}</strong> &nbsp;|&nbsp; Final Energy: <strong>${(b.eVal * meta.scaleA).toFixed(4)} ${meta.unitA}</strong> (${b.eVal.toFixed(4)} eV)`;
      return;
    }
    if (meta.gB && mx >= meta.gB.px && mx <= meta.gB.px + meta.gB.pw && my >= meta.gB.py && my <= meta.gB.py + meta.gB.ph && meta.ptsB.length) {
      const xValB = meta.gB.xLo + ((mx - meta.gB.px) / Math.max(1, meta.gB.pw)) * (meta.gB.xHi - meta.gB.xLo);
      let bestP = meta.ptsB[0], bestDx = Infinity;
      for (const p of meta.ptsB) {
        const dx = Math.abs(p.x - xValB);
        if (dx < bestDx) { bestDx = dx; bestP = p; }
      }
      const feSym = window.FE_STUDIO_STATE.formulaMode === "eq1_paper" ? "E<sub>defect</sub>" : "E<sub>F</sub>";
      const rkBadge = bestP.rec.stabRank === 1 ? " • <strong>#1 Most Stable</strong>" : (bestP.rec.stabRank ? ` • #${bestP.rec.stabRank}` : "");
      rd.innerHTML = `<strong>${_feFormatDefectHtml(bestP.rec.defectLabel)}</strong>${rkBadge} &nbsp;|&nbsp; ${feSym} = <strong style="color:#1d4ed8;">${_feFmtFixed(bestP.y, 4)} eV</strong>`;
      return;
    }
    return;
  }

  if (meta.view === "stability_poly" && meta.g && meta.sr) {
    const g = meta.g;
    if (mx < g.px || mx > g.px + g.pw || my < g.py || my > g.py + g.ph) return;
    const xVal = g.xLo + ((mx - g.px) / Math.max(1, g.pw)) * (g.xHi - g.xLo);
    const yVal = g.yHi - ((my - g.py) / Math.max(1, g.ph)) * (g.yHi - g.yLo);
    rd.innerHTML = `Cursor: Δμ<sub>${_feEsc(meta.sr.axisA)}</sub> = <strong>${_feFmtFixed(xVal, 3)} eV</strong>, Δμ<sub>${_feEsc(meta.sr.axisB)}</sub> = <strong>${_feFmtFixed(yVal, 3)} eV</strong> &nbsp;•&nbsp; <em>Click any vertex or interior point to evaluate all defects</em>`;
    return;
  }

  const g = meta.g;
  if (!g) return;
  if (mx < g.px || mx > g.px + g.pw || my < g.py || my > g.py + g.ph) {
    if (window.FE_STUDIO_STATE.hoverMuX !== null) {
      window.FE_STUDIO_STATE.hoverMuX = null;
      if (meta.view === "chem_pot") _feDrawMainCanvas();
    }
    return;
  }
  const xVal = g.xLo + ((mx - g.px) / Math.max(1, g.pw)) * (g.xHi - g.xLo);
  const yVal = g.yHi - ((my - g.py) / Math.max(1, g.ph)) * (g.yHi - g.yLo);

  if (meta.view === "field_sweep" && meta.subMode === "ctl" && meta.families) {
    const efCur = Math.max(0, Math.min(meta.eGap, xVal));
    const items = meta.families.slice(0, 5).map(f => {
      const m = f.evalMin(efCur);
      const qStr = m.q > 0 ? `+${m.q}` : `${m.q}`;
      return `<span style="color:${f.color}; font-weight:700;">${_feFormatDefectHtml(f.baseName)}<sup>${qStr}</sup></span>: <strong>${_feFmtFixed(m.ef, 2)}</strong>`;
    }).join(" &nbsp;·&nbsp; ");
    rd.innerHTML = `E<sub>F</sub> − E<sub>VBM</sub> = <strong>${_feFmtFixed(efCur, 3)} eV</strong> &nbsp;|&nbsp; Lower Envelope E<sub>f</sub> (eV): ${items}`;
  } else if (meta.view === "conc_temp" && meta.arr && (meta.subMode === "arrhenius_T" || meta.subMode === "arrhenius_invT")) {
    const Tcur = meta.isInvT ? (1000 / Math.max(0.05, xVal)) : xVal;
    const is2D = !(window.FE_STUDIO_STATE.concDimMode === "3d" || (window.FE_STUDIO_STATE.concDimMode !== "2d" && window.FE_STUDIO_STATE.pristines[0]?.is2DSlab === false));
    const unit = is2D ? "cm⁻²" : "cm⁻³";
    rd.innerHTML = `T = <strong>${Math.round(Tcur)} K</strong> (1000/T = ${(1000 / Math.max(1, Tcur)).toFixed(2)} K⁻¹) &nbsp;|&nbsp; log<sub>10</sub> c = <strong>${_feFmtFixed(yVal, 2)}</strong> (${unit})`;
  } else if (meta.view === "chem_pot") {
    window.FE_STUDIO_STATE.hoverMuX = xVal;
    _feDrawMainCanvas();
    const feSym = window.FE_STUDIO_STATE.formulaMode === "eq1_paper" ? "E<sub>defect</sub>" : "E<sub>f</sub>";
    const ranked = meta.active
      .filter(c => !(window.FE_STUDIO_STATE.clipAtBound && xVal < c.xStart - 1e-4))
      .map(c => ({ c, yPred: c.evalAtMuX(xVal) }))
      .filter(x => Number.isFinite(x.yPred))
      .sort((a, b) => a.yPred - b.yPred);
    if (ranked.length) {
      const topStrip = ranked.slice(0, 5)
        .map(x => `<span style="color:${x.c.color}; font-weight:700;">${_feFormatDefectHtml(x.c.defectLabel)}</span>: <strong>${_feFmtFixed(x.yPred, 2)}</strong>`)
        .join(" &nbsp;·&nbsp; ");
      rd.innerHTML = `Δμ<sub>${_feEsc(window.FE_STUDIO_STATE.axisElement)}</sub> = <strong>${_feFmtFixed(xVal, 3)} eV</strong> &nbsp;|&nbsp; Lowest ${feSym} (eV): ${topStrip}`;
    }
  } else {
    rd.innerHTML = `Cursor: x = <strong>${_feFmtFixed(xVal, 3)}</strong>, y = <strong>${_feFmtFixed(yVal, 3)}</strong>`;
  }
}

function _feHandleCanvasClick(ev) {
  const canvas = document.getElementById("fe-main-canvas");
  const meta = canvas?._fePlotMeta;
  const S = window.FE_STUDIO_STATE;
  if (!canvas || !meta || meta.view !== "stability_poly" || !meta.g || !meta.sr) return;

  const rect = canvas.getBoundingClientRect();
  const mx = (ev.clientX - rect.left) * (parseFloat(canvas.style.width) || rect.width) / Math.max(1, rect.width);
  const my = (ev.clientY - rect.top) * (parseFloat(canvas.style.height) || rect.height) / Math.max(1, rect.height);
  const g = meta.g;
  if (mx < g.px || mx > g.px + g.pw || my < g.py || my > g.py + g.ph) return;

  // 1) Snap to nearest stability vertex within 16 px!
  let snapped = null, bestDist = 16;
  for (const vp of (meta.vertexScreenPts || [])) {
    const d = Math.hypot(vp.sx - mx, vp.sy - my);
    if (d < bestDist) { bestDist = d; snapped = vp.v; }
  }
  if (snapped) {
    S.selectedCustomDmu = { ...snapped.dmu };
    S.selectedCustomLabel = snapped.label;
    S.selectedRegimeKey = snapped.id;
    renderFormationEnergyAll();
    if (typeof showToast === "function") showToast(`Selected stability vertex: ${snapped.label}`, "info");
    return;
  }

  // 2) Otherwise select interior point (u, v) and solve dependent element via host equality!
  const u = Math.min(0, g.xLo + ((mx - g.px) / Math.max(1, g.pw)) * (g.xHi - g.xLo));
  const v = Math.min(0, g.yHi - ((my - g.py) / Math.max(1, g.ph)) * (g.yHi - g.yLo));
  const sr = meta.sr;
  const refP = S.pristines[0];
  const { fu } = _feCountsReduceGcd(refP?.counts || {});
  const dmu = {};
  if (sr.dim === 2) {
    const xA = fu[sr.axisA] || 1, xB = fu[sr.axisB] || 1;
    const uClamped = Math.max(sr.elementBounds[sr.axisA].min, Math.min(sr.elementBounds[sr.axisA].max, u));
    dmu[sr.axisA] = Number(uClamped.toFixed(4));
    dmu[sr.axisB] = Number(((sr.dHfHost - xA * uClamped) / xB).toFixed(4));
  } else {
    dmu[sr.axisA] = Number(u.toFixed(4));
    dmu[sr.axisB] = Number(v.toFixed(4));
    let usedSum = (fu[sr.axisA] || 0) * u + (fu[sr.axisB] || 0) * v;
    if (sr.dim === 4 && sr.sliceEl) {
      dmu[sr.sliceEl] = Number(sr.sliceValue);
      usedSum += (fu[sr.sliceEl] || 0) * sr.sliceValue;
    }
    if (sr.depEl && fu[sr.depEl]) {
      dmu[sr.depEl] = Number(((sr.dHfHost - usedSum) / fu[sr.depEl]).toFixed(4));
    }
  }
  S.selectedCustomDmu = dmu;
  S.selectedCustomLabel = `Custom (${sr.axisA}=${dmu[sr.axisA].toFixed(2)}, ${sr.axisB}=${dmu[sr.axisB].toFixed(2)})`;
  S.selectedRegimeKey = "custom_point";
  renderFormationEnergyAll();
}

// ============================================================================
// 5. Render KPIs, Case Tables, Chemical Potential Table & Export Suite
// ============================================================================

function toggleFeCaseChecked(id, chk) {
  const c = window.FE_STUDIO_STATE.cases.find(x => x.id === id);
  if (c) { c.checked = Boolean(chk); _feNormalizeElementRefsAndThermodynamics({ preserveCustomSlopes: true }); renderFormationEnergyAll(); }
}
window.toggleFeCaseChecked = toggleFeCaseChecked;

function removeFeCaseById(id) {
  const S = window.FE_STUDIO_STATE;
  S.cases = S.cases.filter(x => x.id !== id);
  _feNormalizeElementRefsAndThermodynamics({ preserveCustomSlopes: true });
  renderFormationEnergyAll();
}
window.removeFeCaseById = removeFeCaseById;

function updateFeCaseLabel(id, val) {
  const S = window.FE_STUDIO_STATE;
  const c = S.cases.find(x => x.id === id);
  if (!c) return;
  const clean = String(val ?? "").trim();
  if (clean) {
    c.defectLabel = clean;
    c.isCustomLabel = true;
  } else {
    c.isCustomLabel = false;
    c.defectLabel = c.defaultLabel || _feInferDefectLabel(c.deltaN, c.name);
  }
  _feNormalizeElementRefsAndThermodynamics({ preserveCustomSlopes: true });
  if (S.sortMode === "name") {
    S.cases.sort((a, b) => a.defectLabel.localeCompare(b.defectLabel));
  }
  renderFormationEnergyAll();
}
window.updateFeCaseLabel = updateFeCaseLabel;

function _feGetPristineDisplayLabel(p) {
  if (!p) return "Pure";
  if (p.isCustomPristineLabel && p.pristineLabel) return p.pristineLabel;
  const raw = String(p.name || "").trim();
  if (!raw) return p.formula || "Pure";
  const stripped = raw.replace(/^(?:pristine|perfect|pure|host|ideal|bulk_host)[_\-\s]*/i, "").trim();
  if (!stripped || /^(?:castep[\s_-]*energy|geom[\s_-]*opt|energy|scf|singlepoint|opt)$/i.test(stripped) || stripped.length > 12) {
    return "Pure";
  }
  return stripped;
}

function updateFePristineLabel(id, val) {
  const S = window.FE_STUDIO_STATE;
  const p = S.pristines.find(x => x.id === id);
  if (!p) return;
  const clean = String(val ?? "").trim();
  if (clean) {
    p.pristineLabel = clean;
    p.isCustomPristineLabel = true;
  } else {
    p.isCustomPristineLabel = false;
    delete p.pristineLabel;
  }
  renderFormationEnergyAll();
}
window.updateFePristineLabel = updateFePristineLabel;

function startFePristineLabelEdit(id, btnEl) {
  const S = window.FE_STUDIO_STATE;
  const p = S.pristines.find(x => x.id === id);
  if (!p || !btnEl || !btnEl.parentElement) return;
  const inp = document.createElement("input");
  inp.type = "text";
  inp.className = "castep-input-sm fe-label-edit-input";
  inp.value = _feGetPristineDisplayLabel(p);
  inp.setAttribute("aria-label", "Rename pristine host label");
  let committed = false;
  const finish = (save) => {
    if (committed) return;
    committed = true;
    if (save) updateFePristineLabel(id, inp.value);
    else renderFormationEnergyAll();
  };
  inp.addEventListener("keydown", ev => {
    if (ev.key === "Enter") { ev.preventDefault(); finish(true); }
    else if (ev.key === "Escape") { ev.preventDefault(); finish(false); }
  });
  inp.addEventListener("blur", () => finish(true));
  btnEl.replaceWith(inp);
  inp.focus();
  inp.select();
}
window.startFePristineLabelEdit = startFePristineLabelEdit;

function removeFePristineById(id) {
  const S = window.FE_STUDIO_STATE;
  S.pristines = S.pristines.filter(x => x.id !== id);
  _feNormalizeElementRefsAndThermodynamics({ preserveCustomSlopes: true });
  renderFormationEnergyAll();
}
window.removeFePristineById = removeFePristineById;

function startFeLabelEdit(id, btnEl) {
  const S = window.FE_STUDIO_STATE;
  const c = S.cases.find(x => x.id === id);
  if (!c || !btnEl || !btnEl.parentElement) return;
  const inp = document.createElement("input");
  inp.type = "text";
  inp.className = "castep-input-sm fe-label-edit-input";
  inp.value = c.defectLabel || "";
  inp.setAttribute("aria-label", "Rename defect and legend label");
  let committed = false;
  const finish = (save) => {
    if (committed) return;
    committed = true;
    if (save) updateFeCaseLabel(id, inp.value);
    else renderFormationEnergyAll();
  };
  inp.addEventListener("keydown", ev => {
    if (ev.key === "Enter") { ev.preventDefault(); finish(true); }
    else if (ev.key === "Escape") { ev.preventDefault(); finish(false); }
  });
  inp.addEventListener("blur", () => finish(true));
  btnEl.replaceWith(inp);
  inp.focus();
  inp.select();
}
window.startFeLabelEdit = startFeLabelEdit;

function toggleAllFeCases(flag) {
  window.FE_STUDIO_STATE.cases.forEach(c => { c.checked = Boolean(flag); });
  _feNormalizeElementRefsAndThermodynamics({ preserveCustomSlopes: true });
  renderFormationEnergyAll();
}
window.toggleAllFeCases = toggleAllFeCases;

function sortFeCases(mode) {
  const S = window.FE_STUDIO_STATE;
  S.sortMode = mode || "min_ef";
  if (mode === "name") S.cases.sort((a, b) => a.defectLabel.localeCompare(b.defectLabel));
  else if (mode === "param") S.cases.sort((a, b) => (a.paramVal ?? 9e9) - (b.paramVal ?? 9e9));
  else S.cases.sort((a, b) => ((a.stabRank ?? 9e9) - (b.stabRank ?? 9e9)) || ((a.efStdAtRight ?? 9e9) - (b.efStdAtRight ?? 9e9)));
  renderFormationEnergyAll();
}
window.sortFeCases = sortFeCases;

function renderFormationEnergyAll() {
  const S = window.FE_STUDIO_STATE;
  _feSyncControlsFromState();

  const ws = document.getElementById("fe-active-workspace");
  if (ws) {
    if (!S.pristines.length && !S.cases.length) {
      ws.style.display = "none";
    } else {
      ws.style.display = "flex";
      ws.style.flexWrap = "wrap";
      ws.style.alignItems = "center";
      ws.style.justifyContent = "space-between";
      ws.style.gap = "3px 8px";
      const caseLbl = S.cases.length === 1 ? "case" : "cases";
      const scaleBadge = (S.resolvedHostScale > 1 || S.hostScaleMode === "manual")
        ? `<span class="fe-scale-badge" title="Automatic supercell scaling factor N_sc applied to E_host and Δn_i">Host Scale: ${S.resolvedHostScale}× supercell <input type="number" min="1" max="100" value="${S.resolvedHostScale}" style="width:38px;border:1px solid #99f6e4;border-radius:4px;font-size:10px;padding:0 3px;" onchange="setFeHostScaleOverride(this.value)" title="Override supercell multiplier N_sc" /></span>`
        : "";
      ws.innerHTML = `<span style="white-space:nowrap;"><strong>${_feFormatFormulaHtml(S.summary?.hostFormula || "System")}</strong></span><span style="white-space:nowrap; font-size:11px; color:var(--text-secondary,#6b5d52);">${S.pristines.length} pristine &middot; ${S.cases.length} ${caseLbl}</span>${scaleBadge}`;
    }
  }

  const strip = document.getElementById("fe-summary-strip");
  const kpiGrid = document.getElementById("fe-kpi-grid");
  const sum = S.summary;
  const hasData = Boolean(sum && (S.cases.length || S.pristines.length));

  if (strip) {
    if (!hasData) {
      strip.innerHTML = `<span><strong>Formation E:</strong> Computes defect, doping, and electric-field formation energies from CASTEP folders across chemical potential stability regimes.</span>`;
    } else {
      const modeCol = sum.hasFieldSweep ? "#3730a3" : "#065f46";
      const modeBg  = sum.hasFieldSweep ? "#eef2ff" : "#ecfdf5";
      const modeBdr = sum.hasFieldSweep ? "#c7d2fe" : "#a7f3d0";
      const modeTxt = sum.hasFieldSweep
        ? `E-Field Sweep [${_feFmtFixed(sum.fieldMin, 2)}, ${_feFmtFixed(sum.fieldMax, 2)}] ${_feEsc(S.fieldAxisUnit)}`
        : `${_feEsc(S.leftLabel)}${S.showBoundLine && S.boundLabel ? ` → ${_feEsc(S.boundLabel)}` : ""} → ${_feEsc(S.rightLabel)}`;
      const feLblSym = S.formulaMode === "eq1_paper" ? "E<sub>defect</sub>" : "E<sub>F</sub>";
      const eqModePill = S.formulaMode === "eq1_paper"
        ? `E<sub>defect</sub> = E<sub>pure</sub> − E<sub>doped</sub> + ΣΔn<sub>i</sub>μ<sub>i</sub>`
        : `E<sub>F</sub> = E<sub>doped</sub> − E<sub>pure</sub> − ΣΔn<sub>i</sub>μ<sub>i</sub>`;
      strip.innerHTML =
        `<span><strong>Material:</strong> ${_feFormatFormulaHtml(sum.hostFormula)} (${S.pristines.length} pristine, ${S.cases.length} cases)</span>` +
        `<span>• <strong>Axis:</strong> Δμ<sub>${_feEsc(S.axisElement)}</sub> ∈ [${_feFmtFixed(S.muMin, 2)}, ${_feFmtFixed(S.muMax, 2)}] eV</span>` +
        `<span style="display:inline-flex; align-items:center; gap:4px; padding:1px 7px; border-radius:999px; font-weight:700; font-size:11px; color:${modeCol}; background:${modeBg}; border:1px solid ${modeBdr};"><span>${modeTxt}</span></span>` +
        `<span style="display:inline-flex; align-items:center; gap:4px; padding:1px 7px; border-radius:999px; font-weight:700; font-size:11px; color:#92400e; background:#fef3c7; border:1px solid #fcd34d;"><span>${eqModePill}</span></span>` +
        `<span>• <strong>#1 Most Stable:</strong> ${sum.bestMinEf !== null ? `${_feFormatDefectHtml(sum.bestCaseLabel)} (${feLblSym} = ${_feFmtFixed(sum.bestMinEf, 3)} eV)` : "—"}</span>`;
    }
  }

  const diagBanner = document.getElementById("fe-ref-warning-banner");
  if (diagBanner) {
    const d = S.diagnostics;
    const ar = S.auditReport || { critical: [], warnings: [], passed: [] };
    const oa = S.offsetAudit;
    const hasAlerts = Boolean(hasData && (ar.critical.length || ar.warnings.length || oa?.hasDiscrepancy || (d && (d.missingRefs.length || d.dHfPositive))));
    const showPassed = Boolean(hasData && !hasAlerts && ar.passed.length);
    if (!hasAlerts && !showPassed) {
      diagBanner.style.display = "none";
      diagBanner.innerHTML = "";
    } else if (showPassed) {
      diagBanner.classList.remove("is-error");
      diagBanner.classList.add("is-ok");
      diagBanner.innerHTML = `<div><strong>✅ CASTEP Consistency Auditor Passed:</strong> ${ar.passed.map(_feEsc).join(" · ")}</div>`;
      diagBanner.style.display = "flex";
    } else {
      const lines = [];
      ar.critical.forEach(msg => {
        lines.push(`<div><strong>🛑 Critical CASTEP Mismatch:</strong> ${_feEsc(msg)}</div>`);
      });
      if (oa && oa.hasDiscrepancy) {
        lines.push(
          `<div style="display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap;">` +
          `<span><strong>⚠️ Pseudopotential Offset Self-Check:</strong> Implied ΔH<sub>f</sub>(${_feFormatFormulaHtml(oa.hostFormula)}) = <strong>${oa.dHfCalcPerAtom.toFixed(2)} eV/at.</strong> differs from theoretical DB (${oa.dHfDbPerAtom.toFixed(2)} eV/at.) by <strong>${oa.diffPerAtom.toFixed(2)} eV/at.</strong> — likely different <code>SPECIES_POT</code> or <code>cut_off_energy</code>.</span>` +
          `<span style="display:inline-flex; gap:5px; flex-wrap:wrap;">` +
          `<button type="button" class="pd-sort-btn" style="padding:3px 9px; font-size:11px;" onclick="autoCalibrateFeReferenceOffset()">⚖️ Auto-Calibrate Offset (Estimate)</button>` +
          `<button type="button" class="pd-sort-btn active" style="padding:3px 9px; font-size:11px;" onclick="downloadAllFeRefInputsZip()">⚡ Generate Missing Ref Jobs (.zip)</button>` +
          `</span></div>`
        );
      }
      if (d && d.missingRefs.length) {
        const refExamples = d.missingRefs.map(el => `${_feEsc(el)}${FE_COMMON_REF_HINTS[el] ? ` (${_feEsc(FE_COMMON_REF_HINTS[el])})` : ""}`).join(", ");
        lines.push(
          `<div style="display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap;">` +
          `<span><strong>⚠️ Uncalibrated Elemental References:</strong> <strong>${d.missingRefs.map(_feEsc).join(", ")}</strong> ` +
          `${d.pseudoAtomUsed ? "use CASTEP pseudo-atom + cohesive estimate" : "use built-in OTFG baseline μ⁰"}. ` +
          `Upload computed refs (<strong>${refExamples}</strong>) via <strong>⚛️ + Element Refs</strong> or generate matched inputs.</span>` +
          `<button type="button" class="pd-sort-btn active" style="padding:3px 10px; font-size:11px; white-space:nowrap;" onclick="openFeRefGeneratorModal()">⚡ Generate Ref Inputs (.zip)</button>` +
          `</div>`
        );
      }
      ar.warnings.forEach(msg => {
        lines.push(`<div><strong>⚠️ Warning:</strong> ${_feEsc(msg)}</div>`);
      });
      if (d && d.dHfPositive && !d.missingRefs.length) {
        lines.push(`<div><strong>⚠️ Thermodynamic Check:</strong> Host ΔH<sub>f</sub> &gt; 0 (+${sum.dHfPerFu.toFixed(2)} eV/f.u.) — verify functional, DFT-D, and basis cutoff match.</div>`);
      }
      diagBanner.classList.remove("is-ok");
      diagBanner.classList.toggle("is-error", ar.critical.length > 0);
      diagBanner.innerHTML = lines.join("");
      diagBanner.style.display = "flex";
    }
  }

  if (kpiGrid) {
    if (!hasData) {
      kpiGrid.style.display = "none";
      kpiGrid.innerHTML = "";
    } else {
      kpiGrid.style.display = "grid";
      const bestCase = sum.bestCaseObj || S.cases.find(c => c.checked && c.stabRank === 1) || S.cases[0] || null;
      const ePrefMap = { auto: "Auto", disp: "Dispersion Ecor", corrected: "Finite-Basis", zeroK: "Est. 0K", final: "Final E", free: "Free (E−TS)" };
      const shownEnergyMode = S.energyPref === "auto"
        ? `Auto (${ePrefMap[S.resolvedAutoEnergyKey] || "Best"})`
        : (ePrefMap[S.energyPref] || S.energyPref);
      const isEq1 = S.formulaMode === "eq1_paper";
      const kpi1Title = "🏆 #1 Most Stable Structure";
      const kpi1Note = isEq1
        ? `E<sub>defect</sub> = E<sub>pure</sub> − E<sub>doped</sub> + ΣΔn<sub>i</sub>μ<sub>i</sub> (lowest physical energy = ${sum.bestStdEf !== null ? `${_feFmtFixed(sum.bestStdEf, 3)} eV` : "—"})`
        : "Thermodynamically favored defect (lowest formation energy) &amp; Boltzmann c(T)";

      kpiGrid.innerHTML = `
        <div class="tr-kpi-card" style="border-top-color:#4f46e5;">
          <div class="tr-kpi-hd" style="color:#4f46e5;">${kpi1Title}</div>
          <div class="tr-kpi-main" style="color:#3730a3;">${sum.bestMinEf !== null ? `${_feFmtFixed(sum.bestMinEf, 3)} <span class="tr-unit">eV (${_feFormatDefectHtml(sum.bestCaseLabel)} @ ${_feEsc(sum.bestCond)})</span>` : "—"}</div>
          <div class="tr-kpi-grid-rows">
            <span><strong>${_feEsc(S.leftLabel)}:</strong> ${bestCase ? (bestCase.xStart > S.muMin + 0.05 ? "Phase Clipped" : `${_feFmtFixed(bestCase.efAtLeft, 3)} eV`) : "—"}</span>
            <span><strong>${_feEsc(S.showBoundLine ? S.boundLabel : "Mid")}:</strong> ${bestCase ? `${_feFmtFixed(bestCase.efAtBound, 3)} eV` : "—"}</span>
            <span><strong>${_feEsc(S.rightLabel)}:</strong> ${bestCase ? `${_feFmtFixed(bestCase.efAtRight, 3)} eV` : "—"}</span>
            <span><strong>Max c(${S.tempK}K):</strong> ${bestCase ? `${_feFmtSciHtml(bestCase.concMaxCm2, 1)} cm⁻²` : "—"}</span>
          </div>
          <div class="tr-kpi-note">${kpi1Note}</div>
        </div>

        <div class="tr-kpi-card" style="border-top-color:#059669;">
          <div class="tr-kpi-hd" style="color:#059669;">⚛️ Host Enthalpy &amp; Reference State</div>
          <div class="tr-kpi-main" style="color:#065f46;">ΔH<sub>f</sub> = ${sum.dHfPerFu !== null ? `${_feFmtSigned(sum.dHfPerFu, 2)} <span class="tr-unit">eV/f.u.${sum.dHfPerAtom !== null ? ` • ${_feFmtSigned(sum.dHfPerAtom, 3)} eV/at.` : ""}</span>` : "—"}</div>
          <div class="tr-kpi-grid-rows">
            <span><strong>Host Cell:</strong> ${_feFormatFormulaHtml(sum.hostFormula)}</span>
            <span><strong>Formula Units:</strong> Z = ${sum.zFu} (${sum.atomCountFu || "—"} at./f.u.)</span>
            <span><strong>Swept Axis:</strong> μ<sub>${_feEsc(S.axisElement)}</sub> (${sum.hostElementsCount} els)</span>
            <span><strong>CASTEP E:</strong> ${_feEsc(shownEnergyMode)}</span>
          </div>
          <div class="tr-kpi-note">Host formation enthalpy E<sub>host</sub> − Σ n<sub>i</sub> μ<sub>i</sub>⁰ from pristine &amp; elemental references</div>
        </div>

        <div class="tr-kpi-card" style="border-top-color:#d97706;">
          <div class="tr-kpi-hd" style="color:#b45309;">⚖️ Chemical Stability Window</div>
          <div class="tr-kpi-main" style="color:#b45309;">Δμ<sub>${_feEsc(S.axisElement)}</sub> ∈ [${_feFmtFixed(S.muMin, 2)}, ${_feFmtFixed(S.muMax, 2)}] <span class="tr-unit">eV</span></div>
          <div class="tr-kpi-grid-rows">
            <span><strong>Left Regime:</strong> ${_feEsc(S.leftLabel)}</span>
            <span><strong>Phase Bound:</strong> ${S.showBoundLine ? `${_feEsc(S.boundLabel)} (${_feFmtFixed(S.boundX, 2)})` : "None"}</span>
            <span><strong>Right Regime:</strong> ${_feEsc(S.rightLabel)}</span>
            <span><strong>Clipped Curves:</strong> ${sum.clippedCount} / ${sum.totalCount} cases</span>
          </div>
          <div class="tr-kpi-note">Thermodynamic tie-line constraint Σ n<sub>i</sub><sup>fu</sup> Δμ<sub>i</sub> = ΔH<sub>f</sub> avoiding pure-phase precipitation</div>
        </div>

        <div class="tr-kpi-card" style="border-top-color:#7c3aed;">
          <div class="tr-kpi-hd" style="color:#7c3aed;">⚡ ${sum.hasFieldSweep ? "Electric-Field &amp; Defect Coupling" : "Active Defects &amp; Conditions"}</div>
          <div class="tr-kpi-main" style="color:#5b21b6;">${sum.hasFieldSweep ? `|ΔE<sub>F</sub>|<sub>max</sub> = ${_feFmtFixed(sum.maxDeltaEf, 3)} <span class="tr-unit">eV across E<sub>z</sub></span>` : `${sum.activeCount} / ${sum.totalCount} <span class="tr-unit">Active Defects</span>`}</div>
          <div class="tr-kpi-grid-rows">
            <span><strong>Temperature:</strong> ${S.tempK} K</span>
            <span><strong>Fermi Level E<sub>F</sub>:</strong> ${_feFmtFixed(S.fermiEv, 2)} eV</span>
            <span><strong>${sum.hasFieldSweep ? "Field Span" : "Pristine Host"}:</strong> ${sum.hasFieldSweep ? `[${_feFmtFixed(sum.fieldMin, 2)}, ${_feFmtFixed(sum.fieldMax, 2)}] ${_feEsc(S.fieldAxisUnit)}` : `${S.pristines.length} run${S.pristines.length === 1 ? "" : "s"}`}</span>
            <span><strong>Table Sort:</strong> ${S.sortMode === "name" ? "Defect Name" : "Lowest E<sub>F</sub>"}</span>
          </div>
          <div class="tr-kpi-note">Supports neutral defects, charge state q(E<sub>VBM</sub>+E<sub>F</sub>) &amp; external E<sub>z</sub> field coupling</div>
        </div>
      `;
    }
  }

  _feRenderViewSubbar();
  _feDrawMainCanvas();
  _feRenderPhase2ThermoPanel();

  // Table 1: Cases & Formation Energies (100% Dynamic Regime Columns — NO hardcoded MoSi2N2P2!)
  const casesBadge = document.getElementById("fe-cases-badge");
  if (casesBadge) casesBadge.textContent = `${S.cases.length} ${S.cases.length === 1 ? "case" : "cases"}`;
  const sortEfBtn = document.getElementById("fe-sort-ef-btn");
  const sortNameBtn = document.getElementById("fe-sort-name-btn");
  const sortPill = document.getElementById("fe-sort-badge");
  if (sortEfBtn) sortEfBtn.classList.toggle("active", S.sortMode !== "name");
  if (sortNameBtn) sortNameBtn.classList.toggle("active", S.sortMode === "name");
  if (sortPill) sortPill.innerHTML = S.sortMode === "name" ? "<span>Sorted: Name ↑</span>" : "<span>Sorted: E<sub>f</sub> ↑</span>";

  const dynRegimes = window.FE_PRO_PLOTS ? window.FE_PRO_PLOTS.getDynamicRegimes(S).slice(0, 5) : [
    { key: "left", label: S.leftLabel || "Left", evalCase: (c) => (c.xStart > S.muMin + 0.05 ? null : c.efAtLeft) },
    { key: "right", label: S.rightLabel || "Right", evalCase: (c) => c.efAtRight }
  ];
  const feSymCol = S.formulaMode === "eq1_paper" ? "E<sub>def</sub>" : "E<sub>f</sub>";
  const is2DTable = !(S.concDimMode === "3d" || (S.concDimMode !== "2d" && S.pristines[0]?.is2DSlab === false));
  const concUnit = is2DTable ? "cm⁻²" : "cm⁻³";

  const thead = document.getElementById("fe-cases-thead");
  if (thead) {
    thead.innerHTML = `<tr>
      <th style="width:32px; text-align:center; text-transform:none;">On</th>
      <th style="text-transform:none;">Stability</th>
      <th style="text-transform:none;">Defect / Legend</th>
      <th style="text-transform:none;">Folder / Case</th>
      <th style="text-transform:none;">Δn<sub>i</sub></th>
      <th style="text-transform:none;">E<sub>tot</sub> (eV)</th>
      <th style="text-transform:none;" title="Editable charge state q (or applied E_z)">q / E<sub>z</sub></th>
      <th style="text-transform:none;" title="Potential alignment ΔV_align &amp; image-charge correction E_corr (eV)">ΔV / E<sub>corr</sub></th>
      ${dynRegimes.map(r => `<th style="text-transform:none;${r.isCustom ? "color:#0f766e;" : ""}">${feSymCol} (${_feEsc(r.label)})</th>`).join("")}
      <th style="text-transform:none;">c(T) (${concUnit})</th>
      <th style="width:34px; text-align:center; text-transform:none;">Del</th>
    </tr>`;
  }

  const fBadge = document.getElementById("fe-table-formula-pill");
  if (fBadge) {
    fBadge.innerHTML = S.formulaMode === "eq1_paper"
      ? `<span>E<sub>defect</sub> = E<sub>pure</sub> − E<sub>doped</sub> + ΣΔn<sub>i</sub>μ<sub>i</sub></span>`
      : `<span>E<sub>f</sub> = E<sub>doped</sub> − N<sub>sc</sub>E<sub>pure</sub> − ΣΔn<sub>i</sub>μ<sub>i</sub> + q(E<sub>VBM</sub>+E<sub>F</sub>+ΔV) + E<sub>corr</sub></span>`;
  }

  const totalCols = 10 + dynRegimes.length;
  const tb = document.getElementById("fe-cases-tbody");
  if (tb) {
    if (!S.cases.length && !S.pristines.length) {
      tb.innerHTML = `<tr><td colspan="${totalCols}" style="text-align:center; padding:18px; color:#64748b;">No defect or electric-field cases loaded yet.</td></tr>`;
    } else {
      const ePrefActive = S.resolvedAutoEnergyKey || S.energyPref || "auto";
      const pristRows = S.pristines.map(p => {
        const pLbl = _feGetPristineDisplayLabel(p);
        const ePr = _feSelectPreferredEnergy(p, ePrefActive).val;
        const pEz = Number.isFinite(p.paramVal) ? `${_feFmtSigned(p.paramVal, 2)} V/Å` : "0";
        return `
          <tr style="background:#fffbeb;">
            <td style="text-align:center;"><span style="color:#b45309; font-weight:800;" title="Pristine Host Reference">★</span></td>
            <td><span class="badge badge-amber" style="font-size:10.5px; white-space:nowrap;">Pure Host</span></td>
            <td>
              <span style="display:inline-flex; align-items:center; gap:6px; font-weight:700; color:#991b1b;">
                <span style="width:18px; height:3px; background:#dc2626; display:inline-block; flex-shrink:0;"></span>
                <button type="button" class="fe-label-edit-btn" data-fe-prist-label-id="${p.id}"
                  onclick="startFePristineLabelEdit(${p.id}, this)"
                  title="Click to rename Pristine / Pure host label for plot &amp; table">
                  <span>${_feFormatDefectHtml(pLbl)}</span>
                  <span class="fe-label-edit-ico" aria-hidden="true">✎</span>
                </button>
              </span>
            </td>
            <td style="font-size:11.5px; color:#475569;">${_feEsc(p.name)}</td>
            <td style="font-size:11.5px; color:#64748b;">Pure (${_feFormatFormulaHtml(p.formula || "Host")})</td>
            <td style="font-variant-numeric:tabular-nums;">${Number.isFinite(ePr) ? ePr.toFixed(4) : "—"}</td>
            <td style="font-variant-numeric:tabular-nums;">${pEz}</td>
            <td style="font-size:11px; color:#94a3b8;">—</td>
            ${dynRegimes.map(() => `<td style="font-variant-numeric:tabular-nums; color:#64748b;">0.000</td>`).join("")}
            <td style="font-variant-numeric:tabular-nums; font-size:11.5px; color:#64748b;">—</td>
            <td style="text-align:center;"><button type="button" class="pd-side-mini-btn pd-side-mini-danger" onclick="removeFePristineById(${p.id})" title="Remove">✕</button></td>
          </tr>
        `;
      }).join("");
      const caseRows = S.cases.map(c => {
        const dnText = Object.entries(c.deltaN || {}).map(([el, v]) => `${v > 0 ? "+" : ""}${v}${el}`).join(", ") || "Pristine/Field";
        let stabCell = `<span style="color:#94a3b8;">—</span>`;
        if (c.stabRank === 1) {
          stabCell = `<span class="badge badge-green" style="font-size:10.5px; white-space:nowrap;">#1 Most Stable</span>`;
        } else if (c.stabRank > 1) {
          stabCell = `<span style="font-size:11px; color:#475569; white-space:nowrap; font-variant-numeric:tabular-nums;">#${c.stabRank} (+${_feFmtFixed(c.deltaEStab, 2)} eV)</span>`;
        }
        const scaleNote = c.hostScale > 1 ? ` <span style="font-size:10px;color:#0f766e;font-weight:700;">(${c.hostScale}×)</span>` : "";
        const qOrEzCell = Number.isFinite(c.paramVal)
          ? `${_feFmtSigned(c.paramVal, 2)} V/Å`
          : `<input type="number" class="fe-inline-num" style="width:44px;" step="1" value="${Math.round(c.chargeQ || 0)}" onchange="updateFeCaseChargeCorrection(${c.id}, 'q', this.value)" title="Defect charge state q" />`;
        const corrCell = Number.isFinite(c.paramVal)
          ? `<span style="color:#94a3b8;">—</span>`
          : `<span style="display:inline-flex; gap:3px; align-items:center;"><input type="number" class="fe-inline-num" style="width:46px;" step="0.01" value="${Number(c.dVAlign || 0).toFixed(2)}" onchange="updateFeCaseChargeCorrection(${c.id}, 'dV', this.value)" title="Potential alignment ΔV_align (eV)" /><input type="number" class="fe-inline-num" style="width:46px;" step="0.01" value="${Number(c.eCorrQ || 0).toFixed(2)}" onchange="updateFeCaseChargeCorrection(${c.id}, 'eCorr', this.value)" title="Image-charge / FNV correction E_corr (eV)" /></span>`;
        return `
          <tr style="${!c.checked ? "opacity:0.52;" : ""}">
            <td style="text-align:center;"><input type="checkbox" ${c.checked ? "checked" : ""} onchange="toggleFeCaseChecked(${c.id}, this.checked)" /></td>
            <td>${stabCell}</td>
            <td>
              <span style="display:inline-flex; align-items:center; gap:6px; font-weight:700; color:#0f172a;">
                <span style="width:18px; height:3px; background:${c.color}; display:inline-block; flex-shrink:0;"></span>
                <button type="button" class="fe-label-edit-btn" data-fe-label-id="${c.id}"
                  onclick="startFeLabelEdit(${c.id}, this)"
                  title="Click to rename defect &amp; legend label">
                  <span>${_feFormatDefectHtml(c.defectLabel)}</span>
                  <span class="fe-label-edit-ico" aria-hidden="true">✎</span>
                </button>
              </span>
            </td>
            <td style="font-size:11.5px; color:#475569;">${_feEsc(c.name)}${scaleNote}</td>
            <td style="font-size:11.5px; font-variant-numeric:tabular-nums; color:#334155;">${_feEsc(dnText)}</td>
            <td style="font-variant-numeric:tabular-nums;">${Number.isFinite(c.eDefVal) ? c.eDefVal.toFixed(4) : "—"}</td>
            <td style="font-variant-numeric:tabular-nums;">${qOrEzCell}</td>
            <td style="font-variant-numeric:tabular-nums;">${corrCell}</td>
            ${dynRegimes.map((r, rIdx) => {
              const rv = r.evalCase(c);
              const col = r.isCustom ? "#0f766e" : (rIdx === dynRegimes.length - 1 ? "#1d4ed8" : (rIdx === 0 ? "#0f172a" : "#b45309"));
              return `<td style="font-variant-numeric:tabular-nums; font-weight:700; color:${col};">${Number.isFinite(rv) ? _feFmtFixed(rv, 3) : "—"}</td>`;
            }).join("")}
            <td style="font-variant-numeric:tabular-nums; font-size:11.5px;">${_feFmtSciHtml(c.concVal ?? c.concMaxCm2, 2)}</td>
            <td style="text-align:center;"><button type="button" class="pd-side-mini-btn pd-side-mini-danger" onclick="removeFeCaseById(${c.id})" title="Remove">✕</button></td>
          </tr>
        `;
      }).join("");
      tb.innerHTML = pristRows + caseRows;
    }
  }

  // Table 2: Elemental Chemical Potential References μ_i^0 + Coupling Slopes + Auto-Generated Reference Crystal
  const refTb = document.getElementById("fe-refs-tbody");
  if (refTb) {
    const els = Object.keys(S.elementRefs || {});
    if (!els.length) {
      refTb.innerHTML = `<tr><td colspan="7" style="text-align:center; padding:14px; color:#64748b;">Load host/elemental structures or a benchmark demo to configure chemical potentials μ<sub>i</sub><sup>0</sup>.</td></tr>`;
    } else {
      refTb.innerHTML = els.map(el => {
        const ref = S.elementRefs[el];
        const spec = _feGetElementCrystalSpec(el);
        const dmuMin = ref.slopeA * S.muMin + ref.constB;
        const dmuMax = ref.slopeA * S.muMax + ref.constB;
        const pillCls = (ref.sourceKind === "ca_folder" || ref.sourceKind === "saved_lab_db" || ref.sourceKind === "manual" || ref.sourceKind === "demo")
          ? "is-ok"
          : (ref.sourceKind === "pseudo_atom_est" || ref.sourceKind === "otfg_db" || ref.sourceKind === "auto_calibrated" ? "is-est" : "is-warn");
        return `
          <tr>
            <td style="font-weight:800; color:#0f172a;">${_feEsc(el)} ${el === S.axisElement ? '<span class="badge badge-amber" style="font-size:10px; margin-left:4px;">X-Axis</span>' : ""}</td>
            <td style="font-size:11.5px; color:#334155;">
              <div style="font-weight:700; color:#0f172a;">${_feEsc(spec.title)}</div>
              <div style="font-size:10.5px; color:#64748b;">${_feEsc(spec.spaceGroup)} • ${spec.atoms.length} at.</div>
            </td>
            <td><input type="number" step="0.001" class="castep-input-sm" style="width:110px;" value="${Number(ref.mu0).toFixed(4)}" onchange="_feUpdateElementMu0('${_feEsc(el)}', this.value)" />${ref.gasShiftEv ? `<div style="font-size:10px; color:#0f766e; font-weight:700;" title="NIST-JANAF gas correction at ${S.tempK} K, ${S.gasPressureAtm} atm">Δμ<sub>gas</sub>: ${_feFmtSigned(ref.gasShiftEv, 3)} eV</div>` : ""}</td>
            <td><input type="number" step="0.05" class="castep-input-sm" style="width:76px;" value="${Number(ref.slopeA || 0).toFixed(3)}" onchange="_feUpdateElementSlope('${_feEsc(el)}', 'slopeA', this.value)" /></td>
            <td><input type="number" step="0.01" class="castep-input-sm" style="width:76px;" value="${Number(ref.constB || 0).toFixed(3)}" onchange="_feUpdateElementSlope('${_feEsc(el)}', 'constB', this.value)" /></td>
            <td style="font-variant-numeric:tabular-nums; font-size:11.5px;">[${_feFmtFixed(dmuMin, 3)}, ${_feFmtFixed(dmuMax, 3)}]</td>
            <td style="font-size:11.5px;">
              <div style="display:flex; align-items:center; gap:5px; flex-wrap:wrap;">
                <span class="fe-ref-pill ${pillCls}">${_feEsc(ref.source || "Standard")}${ref.limitingPhase ? ` (${_feEsc(ref.limitingPhase)})` : ""}</span>
                <button type="button" class="pd-side-mini-btn" onclick="openFeRefGeneratorModal('${_feEsc(el)}')" title="Preview or download CASTEP .cell &amp; .param inputs for ${_feEsc(spec.title)}">📄 .cell/.param</button>
              </div>
            </td>
          </tr>
        `;
      }).join("");
    }
  }

  // Table 2B: Multiphase Competing Phases (binary/ternary equilibrium constraints)
  const mpBox = document.getElementById("fe-competing-phases-box");
  if (mpBox) {
    const phases = S.competingPhases || [];
    if (!phases.length) {
      mpBox.style.display = "none";
      mpBox.innerHTML = "";
    } else {
      mpBox.style.display = "block";
      const mpSum = S.multiphaseInfo;
      const limitTags = [
        ...(mpSum?.limitingHost || []),
        ...(mpSum?.limitingDopants || [])
      ];
      mpBox.innerHTML = `
        <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap; margin:12px 0 6px;">
          <div style="font-size:12.5px; font-weight:800; color:#0f172a;">⚖️ Multiphase Equilibrium Competing Phases (${phases.length})</div>
          ${limitTags.length ? `<span class="badge badge-blue" style="font-size:10.5px;">Active constraints: ${_feEsc(limitTags.join(" • "))}</span>` : ""}
        </div>
        <div style="overflow-x:auto; border:1px solid #e2e8f0; border-radius:8px;">
          <table class="data-table pd-data-table" style="width:100%; font-size:11.5px; border-collapse:collapse;">
            <thead style="background:#f8fafc;">
              <tr>
                <th style="width:32px; text-align:center; text-transform:none;">On</th>
                <th style="text-transform:none;">Competing Phase</th>
                <th style="text-transform:none;">Folder / Source</th>
                <th style="text-transform:none;">E<sub>total</sub> (eV)</th>
                <th style="text-transform:none;">ΔH<sub>f</sub> (eV/f.u.)</th>
                <th style="text-transform:none;">ΔH<sub>f</sub> (eV/at.)</th>
                <th style="width:34px; text-align:center; text-transform:none;">Del</th>
              </tr>
            </thead>
            <tbody>
              ${phases.map(p => `
                <tr style="${p.checked === false ? "opacity:0.5;" : ""}">
                  <td style="text-align:center;"><input type="checkbox" ${p.checked !== false ? "checked" : ""} onchange="toggleFeCompetingPhaseChecked(${p.id}, this.checked)" /></td>
                  <td style="font-weight:700; color:#0f172a;">${_feFormatFormulaHtml(p.formula)}</td>
                  <td style="color:#475569;">${_feEsc(p.name)}</td>
                  <td style="font-variant-numeric:tabular-nums;">${Number.isFinite(p.energyVal) ? p.energyVal.toFixed(4) : "—"}</td>
                  <td style="font-variant-numeric:tabular-nums; font-weight:700; color:#065f46;">${Number.isFinite(p.dHfPerFu) ? _feFmtSigned(p.dHfPerFu, 3) : "—"}</td>
                  <td style="font-variant-numeric:tabular-nums;">${Number.isFinite(p.dHfPerAtom) ? _feFmtSigned(p.dHfPerAtom, 3) : "—"}</td>
                  <td style="text-align:center;"><button type="button" class="pd-side-mini-btn pd-side-mini-danger" onclick="removeFeCompetingPhaseById(${p.id})" title="Remove">✕</button></td>
                </tr>
              `).join("")}
            </tbody>
          </table>
        </div>
      `;
    }
  }

  // Table 2C: Solved Chemical Potential Summary Table (μ_i^0, Δμ_i at each stability vertex, and effective μ_i)
  const cpBox = document.getElementById("fe-chempot-summary-box");
  if (cpBox) {
    const sr = S.stabilityResult;
    if (!sr || !sr.vertices || !sr.vertices.length) {
      cpBox.style.display = "none";
      cpBox.innerHTML = "";
    } else {
      const verts = sr.vertices.slice(0, 6);
      cpBox.style.display = "block";
      cpBox.innerHTML = `
        <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap; margin:12px 0 6px;">
          <div style="font-size:12.5px; font-weight:800; color:#0f172a;">🔷 Solved Thermodynamic Stability Vertices &amp; Effective Chemical Potentials (μ<sub>i</sub> = μ<sub>i</sub>⁰ + Δμ<sub>i</sub>)</div>
          <button type="button" class="pd-sort-btn active" style="padding:2px 9px; font-size:11px;" onclick="applyFeAutoSolvedBounds()">⚡ Apply Auto-Solved Bounds</button>
        </div>
        <div style="overflow-x:auto; border:1px solid #e2e8f0; border-radius:8px;">
          <table class="data-table pd-data-table" style="width:100%; font-size:11.5px; border-collapse:collapse;">
            <thead style="background:#f8fafc;">
              <tr>
                <th style="text-transform:none;">Element</th>
                <th style="text-transform:none;">μ<sub>i</sub>⁰ (eV/at.)</th>
                ${verts.map(v => `<th style="text-transform:none;">${_feEsc(v.label)}<br><span style="font-weight:500;color:#64748b;font-size:10px;">Δμ<sub>i</sub> / μ<sub>i</sub> (eV)</span></th>`).join("")}
              </tr>
            </thead>
            <tbody>
              ${sr.hostEls.map(el => {
                const mu0 = S.elementRefs[el]?.mu0 ?? 0;
                return `<tr>
                  <td style="font-weight:800; color:#0f172a;">${_feEsc(el)}</td>
                  <td style="font-variant-numeric:tabular-nums;">${mu0.toFixed(3)}</td>
                  ${verts.map(v => {
                    const dm = v.dmu?.[el] ?? 0;
                    const eff = mu0 + dm;
                    return `<td style="font-variant-numeric:tabular-nums;"><strong>${_feFmtFixed(dm, 3)}</strong> <span style="color:#64748b;font-size:10.5px;">(${eff.toFixed(2)})</span></td>`;
                  }).join("")}
                </tr>`;
              }).join("")}
            </tbody>
          </table>
        </div>
      `;
    }
  }
}
window.renderFormationEnergyAll = renderFormationEnergyAll;

function _feBuildExportTables() {
  const S = window.FE_STUDIO_STATE;
  const fMode = S.formulaMode || "zn_std";
  const headers = [
    "Defect_Label", "Stability_Rank", "Delta_E_Stab_eV", "Formula_Mode", "Folder_Case", "Delta_n", "E_total_eV", "Charge_q", "Param_Val",
    `Ef_${S.leftLabel}_eV`, `Ef_${S.boundLabel}_eV`, `Ef_${S.rightLabel}_eV`, "Slope_dEf_dMuX", "Conc_cm-2"
  ];
  const rows = S.cases.map(c => {
    const dnText = Object.entries(c.deltaN || {}).map(([el, v]) => `${v > 0 ? "+" : ""}${v}${el}`).join(" ") || "0";
    const f = (v, d = 4) => Number.isFinite(v) ? Number(v.toFixed(d)) : "";
    return [
      c.defectLabel, c.stabRank ?? "", Number.isFinite(c.deltaEStab) ? Number(c.deltaEStab.toFixed(4)) : "", fMode,
      c.name, dnText, f(c.eDefVal, 6), c.chargeQ || 0,
      Number.isFinite(c.paramVal) ? Number(c.paramVal.toFixed(4)) : 0,
      c.xStart > S.muMin + 0.05 ? "" : f(c.efAtLeft), f(c.efAtBound), f(c.efAtRight),
      f(c.efSlopeX, 3), c.concMaxCm2 ? Number(c.concMaxCm2.toExponential(2)) : 0
    ];
  });
  return { headers, rows };
}

async function copyFeStudioImageHD() {
  const canvas = document.getElementById("fe-main-canvas");
  if (!canvas || !window.FE_STUDIO_STATE.cases.length) return;
  try {
    const blob = await new Promise(res => canvas.toBlob(res, "image/png"));
    if (blob && navigator.clipboard && window.ClipboardItem) {
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
      if (typeof showToast === "function") showToast("Copied High-DPI Formation Energy figure!", "success");
      return;
    }
  } catch (_) {}
  exportFeStudioPNG();
}
window.copyFeStudioImageHD = copyFeStudioImageHD;

async function copyFeStudioTSV() {
  if (!window.FE_STUDIO_STATE.cases.length) return;
  const tbl = _feBuildExportTables();
  const tsv = [tbl.headers.join("\t"), ...tbl.rows.map(r => r.join("\t"))].join("\n");
  try {
    await navigator.clipboard.writeText(tsv);
    if (typeof showToast === "function") showToast(`Copied ${tbl.rows.length} Formation Energy rows (TSV)!`, "success");
  } catch {
    if (typeof showToast === "function") showToast(`Prepared ${tbl.rows.length} TSV rows.`, "info");
  }
}
window.copyFeStudioTSV = copyFeStudioTSV;

function exportFeStudioPNG() {
  const canvas = document.getElementById("fe-main-canvas");
  const S = window.FE_STUDIO_STATE;
  if (!canvas || !S.cases.length) return;
  const a = document.createElement("a");
  a.href = canvas.toDataURL("image/png");
  a.download = `${S.summary?.hostFormula || "Material"}_Formation_Energy_${S.activeView}.png`;
  a.click();
}
window.exportFeStudioPNG = exportFeStudioPNG;

function exportFeStudioCSV() {
  const S = window.FE_STUDIO_STATE;
  if (!S.cases.length) return;
  const tbl = _feBuildExportTables();
  const csv = [tbl.headers.join(","), ...tbl.rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(","))].join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  if (typeof triggerBlobDownload === "function") triggerBlobDownload(blob, `${S.summary?.hostFormula || "Material"}_Formation_Energy.csv`);
}
window.exportFeStudioCSV = exportFeStudioCSV;

function exportFeStudioXLSX() {
  if (window.FE_EXPORT_SUITE && typeof window.FE_EXPORT_SUITE.exportFeStudioXLSXPro === "function") {
    return window.FE_EXPORT_SUITE.exportFeStudioXLSXPro();
  }
  const S = window.FE_STUDIO_STATE;
  if (!S.cases.length) return;
  if (typeof buildXlsxBlob !== "function") { exportFeStudioCSV(); return; }
  const tbl = _feBuildExportTables();
  const blob = buildXlsxBlob([{ name: "Formation_Energies", ...tbl }]);
  if (blob && typeof triggerBlobDownload === "function") {
    triggerBlobDownload(blob, `${S.summary?.hostFormula || "Material"}_Formation_Energy.xlsx`);
  }
}
window.exportFeStudioXLSX = exportFeStudioXLSX;

function _feRenderPhase2ThermoPanel() {
  const S = window.FE_STUDIO_STATE;
  const host = document.getElementById("fe-phase2-thermo-panel");
  if (!host) return;
  if (!S.cases.length) {
    host.style.display = "none";
    host.innerHTML = "";
    return;
  }
  host.style.display = "grid";

  // Card A: Charge Transition Levels ε(q1/q2)
  const ctl = S.ctlResult;
  const ctlRows = [];
  (ctl?.families || []).forEach(f => {
    f.transitions.forEach(tr => {
      const cls = /Neg-U/i.test(tr.role) ? "is-negu" : (/Shallow/i.test(tr.role) ? "is-shallow" : "is-deep");
      ctlRows.push(`
        <tr>
          <td style="font-weight:700;">${_feFormatDefectHtml(f.baseName)}</td>
          <td style="font-variant-numeric:tabular-nums; font-weight:700;">${_feEsc(tr.pairLabel)}</td>
          <td style="font-variant-numeric:tabular-nums; font-weight:800; color:#1d4ed8;">${tr.epsEv.toFixed(2)} eV</td>
          <td style="font-variant-numeric:tabular-nums; color:#5e5449;">${tr.distFromCbm.toFixed(2)} eV</td>
          <td><span class="fe-ctl-badge ${cls}">${_feEsc(tr.role)}</span></td>
        </tr>
      `);
    });
  });
  const cardCtl = `
    <div class="fe-phase2-card">
      <div class="fe-phase2-hd">
        <span>🔋 Charge Transition Levels ε(q₁/q₂)</span>
        <span style="font-size:11px; color:#5e5449; font-weight:600;">E<sub>g</sub> = ${Number(S.hostEgapEv || 2.0).toFixed(2)} eV</span>
      </div>
      ${ctlRows.length ? `
        <div style="overflow-x:auto;">
          <table class="data-table pd-data-table" style="width:100%; font-size:11px; border-collapse:collapse;">
            <thead><tr><th>Defect</th><th>(q₁/q₂)</th><th>ε vs VBM</th><th>E<sub>g</sub>−ε</th><th>Type</th></tr></thead>
            <tbody>${ctlRows.join("")}</tbody>
          </table>
        </div>
      ` : `<div style="color:#64748b; font-size:11.5px; line-height:1.45;">Set charge state <strong>q</strong> (+2, +1, 0, −1, −2) in the table below or click <strong>🔋 CTLs</strong> demo to compute lower envelopes &amp; exact ε(q₁/q₂).</div>`}
    </div>
  `;

  // Card B: Defect Complex Binding Energy E_b = E_f(A) + E_f(B) - E_f(AB)
  const optsHtml = (selId) => `<option value="">— Select —</option>` + S.cases.map(c =>
    `<option value="${c.id}" ${c.id === selId ? "selected" : ""}>${_feEsc(c.defectLabel)}${c.chargeQ ? ` (q=${c.chargeQ > 0 ? "+" : ""}${c.chargeQ})` : ""}</option>`
  ).join("");
  const b = S.bindingResult;
  const cardBind = `
    <div class="fe-phase2-card">
      <div class="fe-phase2-hd">
        <span>🔗 Defect Complex Binding Energy (E<sub>b</sub>)</span>
        <span style="font-size:11px; color:#5e5449; font-weight:600;">E<sub>b</sub> = E<sub>f</sub>(A) + E<sub>f</sub>(B) − E<sub>f</sub>(AB)</span>
      </div>
      <div class="fe-bind-row">
        <label style="font-weight:700;">A:</label>
        <select class="castep-input" style="width:auto; min-width:90px; padding:2px 6px; font-size:11px;" onchange="onFeBindingSelectionChange('A', this.value)">${optsHtml(S.bindingAId)}</select>
        <label style="font-weight:700;">B:</label>
        <select class="castep-input" style="width:auto; min-width:90px; padding:2px 6px; font-size:11px;" onchange="onFeBindingSelectionChange('B', this.value)">${optsHtml(S.bindingBId)}</select>
        <label style="font-weight:700;">AB:</label>
        <select class="castep-input" style="width:auto; min-width:105px; padding:2px 6px; font-size:11px;" onchange="onFeBindingSelectionChange('AB', this.value)">${optsHtml(S.bindingComplexId)}</select>
      </div>
      ${b ? `
        <div style="padding:7px 10px; border-radius:8px; background:${b.isBound ? "#ecfdf5" : "#fef2f2"}; border:1px solid ${b.isBound ? "#a7f3d0" : "#fecaca"};">
          <div style="font-size:13px; font-weight:800; color:${b.isBound ? "#065f46" : "#991b1b"};">
            E<sub>b</sub>(${_feFormatDefectHtml(b.labelAB)}) = ${_feFmtSigned(b.ebEv, 3)} eV (${_feFmtSigned(b.ebMev, 0)} meV) — ${b.isBound ? "Bound / Favorable" : "Unbound / Repulsive"}
          </div>
          <div style="font-size:11px; color:#475569; margin-top:2px;">
            ${b.efA.toFixed(3)} + ${b.efB.toFixed(3)} − ${b.efAB.toFixed(3)} eV
            ${b.stoichConserved ? ` · <span style="color:#065f46; font-weight:700;">✓ Stoichiometry &amp; charge conserved</span>` : ` · <span style="color:#b45309; font-weight:700;">⚠️ Check balance: ${_feEsc(b.mismatches.join(", "))}</span>`}
          </div>
        </div>
      ` : `<div style="color:#64748b; font-size:11.5px;">Select isolated constituents <strong>A</strong>, <strong>B</strong> and complex <strong>AB</strong> to evaluate binding energy E<sub>b</sub> &gt; 0.</div>`}
    </div>
  `;

  // Card C: Synthesis c(T), Gas Δμ(T,p) & Self-Consistent Charge Neutrality E_F^eq(T)
  const is2D = !(S.concDimMode === "3d" || (S.concDimMode !== "2d" && S.pristines[0]?.is2DSlab === false));
  const unit = is2D ? "cm⁻²" : "cm⁻³";
  const neut = S.neutralityResult;
  const topConc = [...S.cases].filter(c => c.checked && Number.isFinite(c.concVal)).sort((a, b) => b.concVal - a.concVal).slice(0, 3);
  const gasActive = Object.entries(S.elementRefs || {}).filter(([, r]) => r && Math.abs(r.gasShiftEv || 0) > 1e-6);
  const cardConc = `
    <div class="fe-phase2-card">
      <div class="fe-phase2-hd">
        <span>🌡️ Synthesis c(${S.tempK} K) &amp; Charge Neutrality</span>
        <span style="font-size:11px; color:#5e5449; font-weight:600;">${is2D ? "2D Slab" : "3D Bulk"} (${unit})</span>
      </div>
      ${neut ? `
        <div style="padding:7px 10px; border-radius:8px; background:#f0fdf4; border:1px solid #bbf7d0; font-size:11.5px;">
          <div><strong>Self-Consistent E<sub>F</sub><sup>eq</sup>(${neut.tempK} K):</strong> <strong style="color:#0f766e;">${neut.efEq.toFixed(3)} eV</strong> &nbsp;<span class="fe-ctl-badge is-shallow">${_feEsc(neut.carrierType)}</span></div>
          <div style="color:#475569; margin-top:2px;">n = ${_feFmtSciHtml(neut.nConc, 2)} ${unit} &nbsp;·&nbsp; p = ${_feFmtSciHtml(neut.pConc, 2)} ${unit}</div>
        </div>
      ` : ""}
      <div style="font-size:11.5px; color:#334155;">
        <strong>Dominant defects at ${S.tempK} K:</strong>
        ${topConc.length ? topConc.map(c => `<span style="margin-right:8px;">${_feFormatDefectHtml(c.defectLabel)}: <strong>${_feFmtSciHtml(c.concVal, 2)}</strong></span>`).join("") : "—"}
      </div>
      ${gasActive.length ? `
        <div style="font-size:11px; color:#0f766e; background:#f0fdfa; border:1px solid #99f6e4; border-radius:6px; padding:4px 8px;">
          <strong>NIST-JANAF Gas Δμ(${S.tempK} K, ${S.gasPressureAtm} atm):</strong>
          ${gasActive.map(([el, r]) => `${_feEsc(r.gasInfo?.molecule || el)}: ${_feFmtSigned(r.gasShiftEv, 3)} eV/at.`).join(" · ")}
        </div>
      ` : ""}
    </div>
  `;

  host.innerHTML = cardCtl + cardBind + cardConc;
}

// ============================================================================
// 6. Initialization & Interactive Gestures
// ============================================================================

function initFormationEnergyTab() {
  const S = window.FE_STUDIO_STATE;
  if (S.bound) return;
  S.bound = true;

  const dz = document.getElementById("fe-dropzone");
  if (dz) {
    dz.addEventListener("dragover", e => { e.preventDefault(); dz.classList.add("drag-over"); });
    dz.addEventListener("dragleave", () => dz.classList.remove("drag-over"));
    dz.addEventListener("drop", async e => {
      e.preventDefault();
      dz.classList.remove("drag-over");
      const files = typeof _trCollectDroppedFiles === "function"
        ? await _trCollectDroppedFiles(e.dataTransfer)
        : Array.from(e.dataTransfer?.files || []);
      if (files.length) {
        const parsed = await _feReadGroupedCastepCases(files);
        if (parsed.length) await _feIngestParsedRecords(parsed, "defect", true);
      }
    });
  }

  const canvas = document.getElementById("fe-main-canvas");
  if (canvas) {
    canvas.addEventListener("mousemove", _feHandleCanvasHover);
    canvas.addEventListener("click", _feHandleCanvasClick);
    canvas.addEventListener("mouseleave", () => {
      if (window.FE_STUDIO_STATE.hoverMuX !== null) {
        window.FE_STUDIO_STATE.hoverMuX = null;
        if (window.FE_STUDIO_STATE.activeView === "chem_pot") _feDrawMainCanvas();
      }
      const rd = document.getElementById("fe-plot-readout");
      if (rd && S.cases.length) rd.innerHTML = "Hover over the chart to inspect formation energies along μ<sub>X</sub>.";
    });
    if (typeof CASTEP_PLOT_CTX_SPECS !== "undefined" && !CASTEP_PLOT_CTX_SPECS["fe-main-canvas"]) {
      CASTEP_PLOT_CTX_SPECS["fe-main-canvas"] = {
        label: "Formation Energy & Chemical Potential Studio",
        pngName: "Formation_Energy_Diagram.png",
        dataItems: []
      };
    }
    canvas.title = "Ctrl+Scroll: Zoom • Left-Drag: Box Zoom • Middle-Drag: Pan • Double-Click: Reset Sub-Figure • Right-Click: Copy HD/TSV";
    canvas.addEventListener("contextmenu", ev => {
      if (typeof showCastepPlotContextMenu === "function") {
        ev.preventDefault();
        showCastepPlotContextMenu("fe-main-canvas", ev.clientX, ev.clientY);
      }
    });
    if (typeof PlotViewportEngine !== "undefined") {
      PlotViewportEngine.attach(canvas, {
        isActive: () => S.cases.length > 0,
        getViewKey: () => S.activeView || "chem_pot",
        getPanels: () => canvas._vpPanels || [],
        onRender: () => _feDrawMainCanvas()
      });
    }
  }

  let resizeTimer = 0;
  window.addEventListener("resize", () => {
    if (window.TOPO_RASHBA_STATE?.activeSubTab !== "formation") return;
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => _feDrawMainCanvas(), 120);
  });
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => {
      if (window.TOPO_RASHBA_STATE?.activeSubTab === "formation") _feDrawMainCanvas();
    });
  }
}
window.initFormationEnergyTab = initFormationEnergyTab;

// ============================================================================
// 7. Structure-Driven CASTEP Elemental Reference Crystal Database & Generator
// ============================================================================

const _FE_ATOMIC_MASS = {
  H: 1.008, He: 4.0026, Li: 6.94, Be: 9.0122, B: 10.81, C: 12.011, N: 14.007, O: 15.999, F: 18.998, Ne: 20.18,
  Na: 22.99, Mg: 24.305, Al: 26.982, Si: 28.085, P: 30.974, S: 32.06, Cl: 35.45, Ar: 39.948,
  K: 39.098, Ca: 40.078, Sc: 44.956, Ti: 47.867, V: 50.942, Cr: 51.996, Mn: 54.938, Fe: 55.845, Co: 58.933,
  Ni: 58.693, Cu: 63.546, Zn: 65.38, Ga: 69.723, Ge: 72.63, As: 74.922, Se: 78.971, Br: 79.904, Kr: 83.798,
  Rb: 85.468, Sr: 87.62, Y: 88.906, Zr: 91.224, Nb: 92.906, Mo: 95.95, Tc: 98.0, Ru: 101.07, Rh: 102.91,
  Pd: 106.42, Ag: 107.87, Cd: 112.41, In: 114.82, Sn: 118.71, Sb: 121.76, Te: 127.6, I: 126.9, Xe: 131.29,
  Cs: 132.91, Ba: 137.33, La: 138.91, Ce: 140.12, Pr: 140.91, Nd: 144.24, Pm: 145.0, Sm: 150.36, Eu: 151.96,
  Gd: 157.25, Tb: 158.93, Dy: 162.50, Ho: 164.93, Er: 167.26, Tm: 168.93, Yb: 173.05, Lu: 174.97,
  Hf: 178.49, Ta: 180.95, W: 183.84, Re: 186.21, Os: 190.23, Ir: 192.22, Pt: 195.08, Au: 196.97,
  Hg: 200.59, Tl: 204.38, Pb: 207.2, Bi: 208.98, Th: 232.04, U: 238.03
};

function _feGetElementCrystalSpec(rawEl) {
  const el = _feCleanElement(rawEl);
  const wrap01 = (v) => ((v % 1) + 1) % 1;
  const bcc = (a, title, mag = false) => ({
    el, seed: `${el}_BCC`, folder: `Ref_${el}`, title: title || `BCC ${el}`, spaceGroup: "Im-3m (229)",
    isMolecule: false, isNoble: false, spin: mag, kSpacing: 0.03,
    latticeCart: [[-a / 2, a / 2, a / 2], [a / 2, -a / 2, a / 2], [a / 2, a / 2, -a / 2]],
    atoms: [[el, 0, 0, 0]]
  });
  const fcc = (a, title, mag = false) => ({
    el, seed: `${el}_FCC`, folder: `Ref_${el}`, title: title || `FCC ${el}`, spaceGroup: "Fm-3m (225)",
    isMolecule: false, isNoble: false, spin: mag, kSpacing: 0.03,
    latticeCart: [[0, a / 2, a / 2], [a / 2, 0, a / 2], [a / 2, a / 2, 0]],
    atoms: [[el, 0, 0, 0]]
  });
  const hcp = (a, c, title, mag = false) => ({
    el, seed: `${el}_HCP`, folder: `Ref_${el}`, title: title || `HCP ${el}`, spaceGroup: "P63/mmc (194)",
    isMolecule: false, isNoble: false, spin: mag, kSpacing: 0.03,
    latticeAbc: [a, a, c, 90, 90, 120],
    atoms: [[el, 1 / 3, 2 / 3, 0.25], [el, 2 / 3, 1 / 3, 0.75]]
  });
  const diam = (a, title) => ({
    el, seed: `${el}_Diamond`, folder: `Ref_${el}`, title: title || `Diamond ${el}`, spaceGroup: "Fd-3m (227)",
    isMolecule: false, isNoble: false, spin: false, kSpacing: 0.035,
    latticeCart: [[0, a / 2, a / 2], [a / 2, 0, a / 2], [a / 2, a / 2, 0]],
    atoms: [[el, 0, 0, 0], [el, 0.25, 0.25, 0.25]]
  });
  const dimer = (d, title, mag = false) => ({
    el, seed: `${el}2_gas`, folder: `Ref_${el}2`, title: title || `${el}2 Molecule (15 Å Box)`, spaceGroup: "P1 (Box)",
    isMolecule: true, isNoble: false, spin: mag, kGrid: "1 1 1",
    latticeCart: [[15.0, 0, 0], [0, 15.0, 0], [0, 0, 15.0]],
    atoms: [[el, 0.5, 0.5, 0.5 - d / 30.0], [el, 0.5, 0.5, 0.5 + d / 30.0]]
  });
  const cmce8 = (a, b, c, u, v, title) => {
    const base4 = [[0, u, v], [0, -u, -v], [0, 0.5 + u, 0.5 - v], [0, 0.5 - u, 0.5 + v]];
    const atoms = [];
    base4.forEach(([x, y, z]) => {
      atoms.push([el, wrap01(x), wrap01(y), wrap01(z)]);
      atoms.push([el, wrap01(x + 0.5), wrap01(y + 0.5), wrap01(z)]);
    });
    return {
      el, seed: `${el}_Cmce`, folder: `Ref_${el}`, title, spaceGroup: "Cmce (64)",
      isMolecule: false, isNoble: false, spin: false, kSpacing: 0.035,
      latticeAbc: [a, b, c, 90, 90, 90], atoms
    };
  };
  const a7 = (ar, alpha, u, title) => ({
    el, seed: `${el}_R3m`, folder: `Ref_${el}`, title, spaceGroup: "R-3m (166)",
    isMolecule: false, isNoble: false, spin: false, kSpacing: 0.035,
    latticeAbc: [ar, ar, ar, alpha, alpha, alpha],
    atoms: [[el, u, u, u], [el, 1 - u, 1 - u, 1 - u]]
  });
  const trig3 = (a, c, u, title) => ({
    el, seed: `${el}_Trig`, folder: `Ref_${el}`, title, spaceGroup: "P3121 (152)",
    isMolecule: false, isNoble: false, spin: false, kSpacing: 0.035,
    latticeAbc: [a, a, c, 90, 90, 120],
    atoms: [[el, u, 0, 1 / 3], [el, 0, u, 2 / 3], [el, wrap01(-u), wrap01(-u), 0]]
  });

  const db = {
    H: () => dimer(0.7414, "H2 Gas (12 Å Box)"),
    He: () => ({ el, seed: "He_atom", folder: "Ref_He", title: "He Atom (12 Å Box)", spaceGroup: "P1", isMolecule: true, isNoble: true, spin: false, kGrid: "1 1 1", latticeCart: [[12,0,0],[0,12,0],[0,0,12]], atoms: [[el, 0.5, 0.5, 0.5]] }),
    Li: () => bcc(3.491, "BCC Li"), Be: () => hcp(2.286, 3.584, "HCP Be"),
    B: () => {
      const orb = (u, v) => [[u,u,v],[u,v,u],[v,u,u],[-u,-u,-v],[-u,-v,-u],[-v,-u,-u]].map(p => [el, wrap01(p[0]), wrap01(p[1]), wrap01(p[2])]);
      return {
        el, seed: "B_alpha12", folder: "Ref_B", title: "α-B12 (Rhombohedral)", spaceGroup: "R-3m (166)",
        isMolecule: false, isNoble: false, spin: false, kSpacing: 0.035,
        latticeAbc: [5.057, 5.057, 5.057, 58.06, 58.06, 58.06],
        atoms: [...orb(0.0104, -0.3427), ...orb(0.2211, -0.3693)]
      };
    },
    C: () => ({
      el, seed: "C_Graphite", folder: "Ref_C", title: "Graphite C", spaceGroup: "P63/mmc (194)",
      isMolecule: false, isNoble: false, spin: false, kSpacing: 0.03,
      latticeAbc: [2.464, 2.464, 6.711, 90, 90, 120],
      atoms: [[el, 0, 0, 0.25], [el, 0, 0, 0.75], [el, 1 / 3, 2 / 3, 0.25], [el, 2 / 3, 1 / 3, 0.75]]
    }),
    N: () => dimer(1.0977, "N2 Gas (12 Å Box)"),
    O: () => dimer(1.2075, "O2 Triplet Gas (12 Å Box)", true),
    F: () => dimer(1.4119, "F2 Gas (12 Å Box)"),
    Ne: () => ({ el, seed: "Ne_atom", folder: "Ref_Ne", title: "Ne Atom (12 Å Box)", spaceGroup: "P1", isMolecule: true, isNoble: true, spin: false, kGrid: "1 1 1", latticeCart: [[12,0,0],[0,12,0],[0,0,12]], atoms: [[el, 0.5, 0.5, 0.5]] }),
    Na: () => bcc(4.225, "BCC Na"), Mg: () => hcp(3.209, 5.211, "HCP Mg"), Al: () => fcc(4.049, "FCC Al"),
    Si: () => diam(5.4309, "Diamond Si"),
    P: () => cmce8(3.3136, 10.4780, 4.3763, 0.1017, 0.0806, "Black P (Cmce)"),
    S: () => {
      // Cyclo-S6 chair in 8.4x8.4x5.6 Å orthorhombic box (d_S-S = 2.057 Å, inter-cell > 4.2 Å)
      const ax = 8.4, az = 5.6, R = 1.849, dz = 0.451;
      const atoms = [];
      for (let k = 0; k < 6; k++) {
        const ang = (k * Math.PI) / 3;
        atoms.push([el, wrap01(0.5 + (R * Math.cos(ang)) / ax), wrap01(0.5 + (R * Math.sin(ang)) / ax), wrap01(0.5 + ((k % 2 === 0 ? 1 : -1) * dz) / az)]);
      }
      return { el, seed: "S6_ring", folder: "Ref_S", title: "Cyclo-S6 Crystal", spaceGroup: "P1 (Molecular)", isMolecule: false, isNoble: false, spin: false, kSpacing: 0.04, latticeAbc: [ax, ax, az, 90, 90, 90], atoms };
    },
    Cl: () => dimer(1.9879, "Cl2 Gas (12 Å Box)"),
    Ar: () => ({ el, seed: "Ar_atom", folder: "Ref_Ar", title: "Ar Atom (12 Å Box)", spaceGroup: "P1", isMolecule: true, isNoble: true, spin: false, kGrid: "1 1 1", latticeCart: [[12,0,0],[0,12,0],[0,0,12]], atoms: [[el, 0.5, 0.5, 0.5]] }),
    K: () => bcc(5.225, "BCC K"), Ca: () => fcc(5.588, "FCC Ca"),
    Sc: () => hcp(3.309, 5.273, "HCP Sc"), Ti: () => hcp(2.9508, 4.6855, "HCP Ti"),
    V: () => bcc(3.024, "BCC V"), Cr: () => bcc(2.884, "BCC Cr (AFM/Spin)", true),
    Mn: () => fcc(3.862, "FCC Mn (Spin)", true), Fe: () => bcc(2.8665, "BCC Fe (FM)", true),
    Co: () => hcp(2.5071, 4.0686, "HCP Co (FM)", true), Ni: () => fcc(3.524, "FCC Ni (FM)", true),
    Cu: () => fcc(3.6149, "FCC Cu"), Zn: () => hcp(2.6649, 4.9468, "HCP Zn"),
    Ga: () => cmce8(4.519, 7.657, 4.526, 0.1549, 0.0810, "α-Ga (Cmce)"),
    Ge: () => diam(5.6578, "Diamond Ge"), As: () => a7(4.131, 54.13, 0.2276, "Rhombohedral As"),
    Se: () => trig3(4.3662, 4.9536, 0.2254, "Trigonal Se"), Br: () => dimer(2.281, "Br2 (12 Å Box)"),
    Rb: () => bcc(5.585, "BCC Rb"), Sr: () => fcc(6.085, "FCC Sr"), Y: () => hcp(3.647, 5.731, "HCP Y"),
    Zr: () => hcp(3.232, 5.147, "HCP Zr"), Nb: () => bcc(3.3004, "BCC Nb"), Mo: () => bcc(3.147, "BCC Mo"),
    Tc: () => hcp(2.735, 4.388, "HCP Tc"), Ru: () => hcp(2.7059, 4.2815, "HCP Ru"),
    Rh: () => fcc(3.8034, "FCC Rh"), Pd: () => fcc(3.8907, "FCC Pd"), Ag: () => fcc(4.0853, "FCC Ag"),
    Cd: () => hcp(2.9794, 5.6186, "HCP Cd"),
    In: () => ({ el, seed: "In_I4mmm", folder: "Ref_In", title: "Tetragonal In", spaceGroup: "I4/mmm (139)", isMolecule: false, isNoble: false, spin: false, kSpacing: 0.03, latticeAbc: [3.2523, 3.2523, 4.9461, 90, 90, 90], atoms: [[el, 0, 0, 0], [el, 0.5, 0.5, 0.5]] }),
    Sn: () => ({ el, seed: "Sn_beta", folder: "Ref_Sn", title: "β-Sn (I41/amd)", spaceGroup: "I41/amd (141)", isMolecule: false, isNoble: false, spin: false, kSpacing: 0.03, latticeAbc: [5.8318, 5.8318, 3.1818, 90, 90, 90], atoms: [[el, 0, 0, 0], [el, 0, 0.5, 0.25], [el, 0.5, 0.5, 0.5], [el, 0.5, 0, 0.75]] }),
    Sb: () => a7(4.5067, 57.11, 0.2335, "Rhombohedral Sb"), Te: () => trig3(4.4572, 5.929, 0.2633, "Trigonal Te"),
    I: () => dimer(2.666, "I2 (12 Å Box)"),
    Kr: () => ({ el, seed: "Kr_atom", folder: "Ref_Kr", title: "Kr Atom (12 Å Box)", spaceGroup: "P1", isMolecule: true, isNoble: true, spin: false, kGrid: "1 1 1", latticeCart: [[12,0,0],[0,12,0],[0,0,12]], atoms: [[el, 0.5, 0.5, 0.5]] }),
    Xe: () => ({ el, seed: "Xe_atom", folder: "Ref_Xe", title: "Xe Atom (12 Å Box)", spaceGroup: "P1", isMolecule: true, isNoble: true, spin: false, kGrid: "1 1 1", latticeCart: [[12,0,0],[0,12,0],[0,0,12]], atoms: [[el, 0.5, 0.5, 0.5]] }),
    Cs: () => bcc(6.045, "BCC Cs"), Ba: () => bcc(5.023, "BCC Ba"),
    La: () => hcp(3.770, 6.070, "HCP La"), Ce: () => fcc(5.161, "FCC Ce"),
    Pr: () => hcp(3.672, 5.915, "HCP Pr"), Nd: () => hcp(3.658, 5.899, "HCP Nd"),
    Pm: () => hcp(3.650, 5.880, "HCP Pm"), Sm: () => hcp(3.621, 5.850, "HCP Sm"),
    Eu: () => bcc(4.581, "BCC Eu", true), Gd: () => hcp(3.636, 5.783, "HCP Gd (FM)", true),
    Tb: () => hcp(3.601, 5.694, "HCP Tb (FM)", true), Dy: () => hcp(3.593, 5.654, "HCP Dy (FM)", true),
    Ho: () => hcp(3.577, 5.616, "HCP Ho (FM)", true), Er: () => hcp(3.559, 5.587, "HCP Er (FM)", true),
    Tm: () => hcp(3.538, 5.554, "HCP Tm"), Yb: () => fcc(5.485, "FCC Yb"), Lu: () => hcp(3.503, 5.551, "HCP Lu"),
    Hf: () => hcp(3.1946, 5.0511, "HCP Hf"), Ta: () => bcc(3.3013, "BCC Ta"), W: () => bcc(3.1652, "BCC W"),
    Re: () => hcp(2.7609, 4.4576, "HCP Re"), Os: () => hcp(2.7341, 4.3197, "HCP Os"),
    Ir: () => fcc(3.8394, "FCC Ir"), Pt: () => fcc(3.9242, "FCC Pt"), Au: () => fcc(4.0782, "FCC Au"),
    Hg: () => ({ el, seed: "Hg_R3m", folder: "Ref_Hg", title: "Rhombohedral α-Hg", spaceGroup: "R-3m (166)", isMolecule: false, isNoble: false, spin: false, kSpacing: 0.03, latticeAbc: [3.005, 3.005, 3.005, 70.53, 70.53, 70.53], atoms: [[el, 0, 0, 0]] }), Tl: () => hcp(3.4566, 5.5248, "HCP Tl"),
    Pb: () => fcc(4.9508, "FCC Pb"), Bi: () => a7(4.7458, 57.23, 0.2340, "Rhombohedral Bi"),
    Th: () => fcc(5.084, "FCC Th"), U: () => bcc(3.524, "BCC U")
  };
  return (db[el] ? db[el]() : hcp(3.20, 5.15, `HCP ${el} (Std Ref)`));
}
window._feGetElementCrystalSpec = _feGetElementCrystalSpec;

function _feCollectStructureCastepSettings() {
  const S = window.FE_STUDIO_STATE;
  const srcList = [...S.pristines, ...S.cases];
  const pots = {};
  srcList.forEach(r => {
    Object.entries(r.speciesPots || {}).forEach(([el, pot]) => {
      if (el && pot && !pots[el]) pots[el] = pot;
    });
  });
  const ref = S.pristines[0] || S.cases[0] || {};
  return {
    hostFormula: S.summary?.hostFormula || ref.formula || "Material",
    xcCode: ref.xcCode || "PBE",
    sedcApply: Boolean(ref.sedcApply),
    sedcScheme: ref.sedcScheme || (ref.sedcApply ? "G06" : ""),
    spinPolarized: Boolean(ref.spinPolarized),
    soc: Boolean(ref.soc),
    cutoffEv: Number.isFinite(ref.cutoffEv) ? ref.cutoffEv : 600,
    gridScale: Number.isFinite(ref.gridScale) ? ref.gridScale : 2.0,
    fineGridScale: Number.isFinite(ref.fineGridScale) ? ref.fineGridScale : 3.0,
    finiteBasisCorr: ref.finiteBasisCorr || "",
    speciesPots: pots
  };
}

function _feGenerateRefInputFilesForElement(rawEl, opts = {}) {
  const el = _feCleanElement(rawEl);
  const spec = _feGetElementCrystalSpec(el);
  const cfg = _feCollectStructureCastepSettings();
  const task = opts.task || (spec.isNoble ? "SinglePoint" : "GeometryOptimization");
  const kSpacing = Number.isFinite(opts.kSpacing) ? opts.kSpacing : (spec.kSpacing || 0.03);
  const cutoffEv = Number.isFinite(opts.cutoffEv) ? opts.cutoffEv : cfg.cutoffEv;
  const mass = (typeof ELEMENTS_DATA !== "undefined" && ELEMENTS_DATA.find(e => e.s === el)?.m) || _FE_ATOMIC_MASS[el] || 28.085;
  const potStr = cfg.speciesPots[el] || `${el}_00PBE.usp`;
  const potMatched = Boolean(cfg.speciesPots[el]);

  // 1) Build <seed>.cell
  const cellLines = [];
  cellLines.push(`! Auto-generated CASTEP Elemental Reference for ${cfg.hostFormula}`);
  cellLines.push(`! Reference Phase: ${spec.title} [${spec.spaceGroup}, ${spec.atoms.length} atom(s)]`);
  if (spec.latticeCart) {
    cellLines.push("%BLOCK LATTICE_CART");
    spec.latticeCart.forEach(v => {
      cellLines.push(`  ${v[0].toFixed(10).padStart(18, " ")} ${v[1].toFixed(10).padStart(18, " ")} ${v[2].toFixed(10).padStart(18, " ")}`);
    });
    cellLines.push("%ENDBLOCK LATTICE_CART");
  } else if (spec.latticeAbc) {
    const [a, b, c, al, be, ga] = spec.latticeAbc;
    cellLines.push("%BLOCK LATTICE_ABC");
    cellLines.push(`  ${a.toFixed(10)}  ${b.toFixed(10)}  ${c.toFixed(10)}`);
    cellLines.push(`  ${al.toFixed(6)}  ${be.toFixed(6)}  ${ga.toFixed(6)}`);
    cellLines.push("%ENDBLOCK LATTICE_ABC");
  }
  cellLines.push("");
  cellLines.push("%BLOCK POSITIONS_FRAC");
  spec.atoms.forEach(([sp, u, v, w]) => {
    cellLines.push(`  ${sp.padEnd(3, " ")} ${u.toFixed(10)}  ${v.toFixed(10)}  ${w.toFixed(10)}`);
  });
  cellLines.push("%ENDBLOCK POSITIONS_FRAC");
  cellLines.push("");
  if (spec.isMolecule) {
    cellLines.push("FIX_ALL_CELL : true");
    cellLines.push("FIX_COM : true");
    cellLines.push(`KPOINT_MP_GRID : ${spec.kGrid || "1 1 1"}`);
    cellLines.push("KPOINT_MP_OFFSET : 0.000000 0.000000 0.000000");
  } else {
    cellLines.push("FIX_ALL_CELL : false");
    cellLines.push("SYMMETRY_GENERATE");
    cellLines.push(`KPOINT_MP_SPACING : ${kSpacing}`);
  }
  cellLines.push("");
  cellLines.push("%BLOCK SPECIES_MASS");
  cellLines.push(`  ${el.padEnd(3, " ")} ${Number(mass).toFixed(8)}`);
  cellLines.push("%ENDBLOCK SPECIES_MASS");
  cellLines.push("");
  cellLines.push("%BLOCK SPECIES_POT");
  cellLines.push(`  ${el.padEnd(3, " ")} ${potStr}`);
  cellLines.push("%ENDBLOCK SPECIES_POT");

  // 2) Build <seed>.param (matching XC, DFT-D, cutoff, grid & spin of user's host structure)
  const useSpin = Boolean(cfg.spinPolarized || spec.spin);
  const fbcVal = /none/i.test(cfg.finiteBasisCorr) ? "0" : "2";
  const paramLines = [
    `task : ${task}`,
    `comment : CASTEP Element Reference (${spec.title}) auto-matched to ${cfg.hostFormula}`,
    `xc_functional : ${cfg.xcCode || "PBE"}`,
    `spin_polarized : ${useSpin ? "true" : "false"}`,
    `spin_orbit_coupling : ${cfg.soc ? "true" : "false"}`,
    `cut_off_energy : ${Number(cutoffEv).toFixed(4)} eV`,
    `grid_scale : ${Number(cfg.gridScale).toFixed(4)}`,
    `fine_grid_scale : ${Number(cfg.fineGridScale).toFixed(4)}`,
    `finite_basis_corr : ${fbcVal}`,
    `elec_energy_tol : 1.0e-7 eV`,
    `max_scf_cycles : 150`,
    `fix_occupancy : false`,
    `smearing_width : 0.05 eV`
  ];
  if (cfg.sedcApply && cfg.sedcScheme) {
    paramLines.splice(3, 0, `sedc_apply : true`, `sedc_scheme : ${cfg.sedcScheme}`);
  }
  if (task === "GeometryOptimization") {
    paramLines.push(
      `geom_method : LBFGS`,
      `geom_max_iter : 100`,
      `geom_energy_tol : 5.0e-6 eV`,
      `geom_force_tol : 0.01 eV/ang`,
      `geom_stress_tol : 0.02 GPa`,
      `calculate_stress : ${spec.isMolecule ? "false" : "true"}`
    );
  }

  return {
    el,
    seed: spec.seed,
    folder: spec.folder,
    spec,
    potStr,
    potMatched,
    cfg,
    cellText: cellLines.join("\n") + "\n",
    paramText: paramLines.join("\n") + "\n"
  };
}
window._feGenerateRefInputFilesForElement = _feGenerateRefInputFilesForElement;

function _feCrc32Fallback(u8) {
  if (typeof _crc32Bytes === "function") return _crc32Bytes(u8);
  let crc = 0xFFFFFFFF;
  for (let i = 0; i < u8.length; i++) {
    crc ^= u8[i];
    for (let k = 0; k < 8; k++) crc = (crc & 1) ? ((crc >>> 1) ^ 0xEDB88320) : (crc >>> 1);
  }
  return (crc ^ 0xFFFFFFFF) >>> 0;
}

function _feBuildZipBlob(entries) {
  const enc = new TextEncoder();
  const localChunks = [];
  const centralChunks = [];
  let offset = 0;
  for (const ent of entries) {
    const nameBytes = enc.encode(String(ent.path || ent.name).replace(/\\/g, "/"));
    const data = typeof ent.content === "string" ? enc.encode(ent.content) : new Uint8Array(ent.content || []);
    const crc = _feCrc32Fallback(data);

    const lh = new ArrayBuffer(30);
    const lhv = new DataView(lh);
    lhv.setUint32(0, 0x04034b50, true);
    lhv.setUint16(4, 20, true);
    lhv.setUint16(6, 0x0800, true);
    lhv.setUint16(8, 0, true);
    lhv.setUint32(14, crc, true);
    lhv.setUint32(18, data.length, true);
    lhv.setUint32(22, data.length, true);
    lhv.setUint16(26, nameBytes.length, true);
    localChunks.push(new Uint8Array(lh), nameBytes, data);

    const ch = new ArrayBuffer(46);
    const chv = new DataView(ch);
    chv.setUint32(0, 0x02014b50, true);
    chv.setUint16(4, 20, true);
    chv.setUint16(6, 20, true);
    chv.setUint16(8, 0x0800, true);
    chv.setUint16(10, 0, true);
    chv.setUint32(16, crc, true);
    chv.setUint32(20, data.length, true);
    chv.setUint32(24, data.length, true);
    chv.setUint16(28, nameBytes.length, true);
    chv.setUint32(42, offset, true);
    centralChunks.push(new Uint8Array(ch), nameBytes);

    offset += 30 + nameBytes.length + data.length;
  }
  let cdSize = 0;
  centralChunks.forEach(c => { cdSize += c.length; });
  const eocd = new ArrayBuffer(22);
  const ev = new DataView(eocd);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, cdSize, true);
  ev.setUint32(16, offset, true);
  return new Blob([...localChunks, ...centralChunks, new Uint8Array(eocd)], { type: "application/zip" });
}
window._feBuildZipBlob = _feBuildZipBlob;

function _feGetRefGenElementsList() {
  const S = window.FE_STUDIO_STATE;
  const includeDopants = document.getElementById("fe-refgen-dopants") ? Boolean(document.getElementById("fe-refgen-dopants").checked) : true;
  const allEls = Object.keys(S.elementRefs || {});
  if (!allEls.length) return [];
  if (includeDopants || !S.pristines.length) return allEls;
  const hostEls = new Set(Object.keys(S.pristines[0].counts || {}));
  return allEls.filter(el => hostEls.has(el));
}

function downloadFeRefInputZip(el) {
  const S = window.FE_STUDIO_STATE;
  if (!Object.keys(S.elementRefs || {}).length) {
    if (typeof showToast === "function") showToast("Load a host/defect structure first to auto-generate CASTEP Element Refs.", "warn");
    return;
  }
  const task = document.getElementById("fe-refgen-task")?.value || undefined;
  const gen = _feGenerateRefInputFilesForElement(el, { task });
  const blob = _feBuildZipBlob([
    { path: `${gen.folder}/${gen.seed}.cell`, content: gen.cellText },
    { path: `${gen.folder}/${gen.seed}.param`, content: gen.paramText }
  ]);
  if (typeof triggerBlobDownload === "function") triggerBlobDownload(blob, `${gen.folder}_CASTEP.zip`);
  if (typeof showToast === "function") showToast(`Generated ${gen.seed}.cell & .param (${gen.spec.title})!`, "success");
}
window.downloadFeRefInputZip = downloadFeRefInputZip;

function downloadAllFeRefInputsZip() {
  const els = _feGetRefGenElementsList();
  if (!els.length) {
    if (typeof showToast === "function") showToast("Load structures or a demo first to auto-generate CASTEP Element Refs.", "warn");
    return;
  }
  const cfg = _feCollectStructureCastepSettings();
  const task = document.getElementById("fe-refgen-task")?.value || undefined;
  const entries = [];
  const summaryLines = [
    `CASTEP Elemental Reference Input Package for ${cfg.hostFormula}`,
    `Auto-matched settings: XC=${cfg.xcCode}${cfg.sedcApply ? ` + ${cfg.sedcScheme}` : ""}, Cutoff=${cfg.cutoffEv} eV, Spin=${cfg.spinPolarized ? "true" : "false"}`,
    "",
    "Folders generated:"
  ];
  els.forEach(el => {
    const gen = _feGenerateRefInputFilesForElement(el, { task });
    entries.push({ path: `${gen.folder}/${gen.seed}.cell`, content: gen.cellText });
    entries.push({ path: `${gen.folder}/${gen.seed}.param`, content: gen.paramText });
    summaryLines.push(`  - ${gen.folder}/ (${gen.spec.title}, ${gen.spec.spaceGroup}, ${gen.spec.atoms.length} atom(s), Pot: ${gen.potStr})`);
  });
  summaryLines.push(
    "",
    "Workflow:",
    "1. Run each Ref_* folder in BIOVIA Materials Studio / CASTEP.",
    "2. Return to Formation E and upload the parent folder containing all finished *.castep runs via '⚛️ + Element Refs'."
  );
  entries.push({ path: "README.txt", content: summaryLines.join("\n") + "\n" });

  const blob = _feBuildZipBlob(entries);
  const safeHost = String(cfg.hostFormula || "Material").replace(/[^A-Za-z0-9_+-]/g, "");
  if (typeof triggerBlobDownload === "function") triggerBlobDownload(blob, `${safeHost}_Element_Refs_CASTEP.zip`);
  if (typeof showToast === "function") showToast(`Downloaded ${els.length} CASTEP Element Reference input folder(s) (.zip)!`, "success");
}
window.downloadAllFeRefInputsZip = downloadAllFeRefInputsZip;

window._feRefGenActiveEl = "";
function openFeRefGeneratorModal(initialEl = "") {
  const els = _feGetRefGenElementsList();
  if (!els.length) {
    if (typeof showToast === "function") showToast("Load a structure or demo first so elements can be auto-detected.", "warn");
    return;
  }
  window._feRefGenActiveEl = (initialEl && els.includes(initialEl)) ? initialEl : els[0];
  _feRenderRefGenModal();
  const m = document.getElementById("fe-ref-gen-modal");
  if (m) {
    m.style.display = "";
    m.classList.add("open");
  }
}
window.openFeRefGeneratorModal = openFeRefGeneratorModal;

function closeFeRefGeneratorModal() {
  if (typeof closeModal === "function") closeModal("fe-ref-gen-modal");
  const m = document.getElementById("fe-ref-gen-modal");
  if (m) {
    m.classList.remove("open");
    m.style.display = "";
  }
}
window.closeFeRefGeneratorModal = closeFeRefGeneratorModal;

function selectFeRefGenElement(el) {
  window._feRefGenActiveEl = el;
  _feRenderRefGenModal();
}
window.selectFeRefGenElement = selectFeRefGenElement;

function _feRenderRefGenModal() {
  const els = _feGetRefGenElementsList();
  if (!els.length) return;
  if (!els.includes(window._feRefGenActiveEl)) window._feRefGenActiveEl = els[0];
  const activeEl = window._feRefGenActiveEl;
  const task = document.getElementById("fe-refgen-task")?.value || undefined;
  const gen = _feGenerateRefInputFilesForElement(activeEl, { task });
  const cfg = gen.cfg;

  const meta = document.getElementById("fe-refgen-meta");
  if (meta) {
    meta.innerHTML =
      `<span><strong>Host Structure:</strong> ${_feFormatFormulaHtml(cfg.hostFormula)}</span>` +
      `<span>• <strong>XC:</strong> ${_feEsc(cfg.xcCode)}${cfg.sedcApply ? ` + ${_feEsc(cfg.sedcScheme)}` : ""}</span>` +
      `<span>• <strong>Cutoff:</strong> ${_feEsc(cfg.cutoffEv)} eV</span>` +
      `<span class="fe-ref-pill ${gen.potMatched ? "is-ok" : "is-est"}">${gen.potMatched ? "Pseudopotential auto-matched from file" : "Default OTFG/USP name — verify .usp"}</span>`;
  }

  const tabs = document.getElementById("fe-refgen-el-tabs");
  if (tabs) {
    tabs.innerHTML = els.map(el => {
      const sp = _feGetElementCrystalSpec(el);
      const act = el === activeEl;
      return `<button type="button" class="pd-sort-btn ${act ? "active" : ""}" onclick="selectFeRefGenElement('${_feEsc(el)}')"><span>${_feEsc(el)} • ${_feEsc(sp.title)}</span></button>`;
    }).join("");
  }

  const cellPre = document.getElementById("fe-refgen-cell-code");
  const paramPre = document.getElementById("fe-refgen-param-code");
  const cellLbl = document.getElementById("fe-refgen-cell-fname");
  const paramLbl = document.getElementById("fe-refgen-param-fname");
  if (cellLbl) cellLbl.textContent = `${gen.folder}/${gen.seed}.cell`;
  if (paramLbl) paramLbl.textContent = `${gen.folder}/${gen.seed}.param`;
  if (cellPre) cellPre.textContent = gen.cellText;
  if (paramPre) paramPre.textContent = gen.paramText;
}
window._feRenderRefGenModal = _feRenderRefGenModal;

async function copyFeRefGenFile(kind = "cell") {
  const elId = kind === "param" ? "fe-refgen-param-code" : "fe-refgen-cell-code";
  const txt = document.getElementById(elId)?.textContent || "";
  if (!txt) return;
  try {
    await navigator.clipboard.writeText(txt);
    if (typeof showToast === "function") showToast(`Copied .${kind} content!`, "success");
  } catch (_) {}
}
window.copyFeRefGenFile = copyFeRefGenFile;
window._feParseCastepCaseTexts = _feParseCastepCaseTexts;
window._feIngestParsedRecords = _feIngestParsedRecords;
window._feDrawMainCanvas = _feDrawMainCanvas;

// Dedicated Web Worker runners for stability polygon & charge-neutrality c(T) solves
function _feRunThermoWorkerJob(type, payload, fallbackFn) {
  return new Promise((resolve) => {
    if (typeof Worker === "function") {
      try {
        if (!window._feThermoWorker) {
          window._feThermoWorker = new Worker("thermoStabilitySolver.js?v=451");
        }
        const reqId = (window._feThermoWorkerSeq = (window._feThermoWorkerSeq || 0) + 1);
        const onMsg = (ev) => {
          const msg = ev.data || {};
          if (msg.id !== reqId) return;
          window._feThermoWorker.removeEventListener("message", onMsg);
          if (msg.ok && msg.result) resolve({ ok: true, via: "worker", elapsedMs: msg.elapsedMs, result: msg.result });
          else resolve({ ok: true, via: "fallback", result: fallbackFn() });
        };
        window._feThermoWorker.addEventListener("message", onMsg);
        window._feThermoWorker.postMessage({ id: reqId, type, payload });
        return;
      } catch (_) {}
    }
    resolve({ ok: true, via: "main", result: fallbackFn() });
  });
}

window.solveFeStabilityInWorker = function solveFeStabilityInWorker(payload) {
  return _feRunThermoWorkerJob("solve_stability", payload, () => window.THERMO_STABILITY_SOLVER?.solveThermodynamicStability(payload));
};

window.solveFeNeutralityInWorker = function solveFeNeutralityInWorker(payload) {
  return _feRunThermoWorkerJob("solve_neutrality", payload, () => ({
    single: window.FE_PHYSICS_ENGINE?.solveChargeNeutrality(payload?.defectStates || [], payload?.tempK || 1000, payload?.opts || {}),
    sweep: payload?.includeSweep
      ? window.FE_PHYSICS_ENGINE?.solveArrheniusTemperatureSweep(payload?.defectStates || [], { ...(payload?.opts || {}), useNeutrality: true, hasChargedStates: true })
      : null
  }));
};
