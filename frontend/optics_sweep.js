// ============================================================================
// POST-DATA PROCESSING — SUB-TAB 5: MULTI-CASE CASTEP OPTICAL SPECTRA,
// DIELECTRIC ANISOTROPY, BIREFRINGENCE & PIEZOELECTRIC SWEEP STUDIO (v245)
// Supports CASTEP *.ome_bin + *_Optics.bands, Materials Studio *Optical*.xcd,
// optical CSV/DAT/TXT tables, and companion *.castep (DFPT Optical/DC
// Permittivity, Piezoelectric e_ij, Elastic C_ij, Born Z*, Space Group),
// *.cell (EXTERNAL_EFIELD & lattice), and *.param files.
// ============================================================================

const OPT_ALPHA_MS_CONST = 16131.087;     // Materials Studio 2*k/lambda convention (cm^-1)
const OPT_SIGMA1_S_CM_CONST = 134.5044;   // sigma_1(S/cm) = eps0 * (E/hbar) * eps2 = 134.5044 * E[eV] * eps2

window.OPTICS_SWEEP_STATE = {
  cases: [],
  activeCaseIdx: 0,
  activeView: "spectra_overlay", // "spectra_overlay" | "dielectric_gap" | "active_suite" | "piezo_biref"
  spectrumQty: "eps2",           // "eps1" | "eps2" | "alpha" | "n" | "k" | "reflectivity" | "loss" | "sigma1"
  polMode: "inplane",            // "inplane" | "outplane" | "poly" | "anisotropy"
  emaxEv: 10.0,
  smearingEv: 0.12,
  scissorsEv: 0.0,
  dEffA: 6.50,
  use2dRenorm: true,
  fitMode: "linear",             // "linear" | "quad" | "none"
  paramName: "Electric field",
  paramUnit: "V/Å",
  showGapMarkers: true,
  showLabels: false,
  sortMode: "param",             // "param" | "name" | "manual"
  sortAsc: true,
  zoom: 1.0,
  zoomTarget: "all",             // "all" | "A" | "B" | "C" | "D"
  panelZooms: { A: 1.0, B: 1.0, C: 1.0, D: 1.0 },
  dragSrcIdx: -1,
  bound: false,
  sweepSummary: null,
  panelGeoms: []
};

function _optEsc(s) {
  return String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function _optFmtFormulaHtml(f) {
  return _optEsc(f || "Material").replace(/([A-Za-z\)])(\d+)/g, "$1<sub>$2</sub>");
}

function _optCleanZero(v, dec = 4) {
  if (!Number.isFinite(v)) return 0;
  const eps = 0.5 * Math.pow(10, -dec);
  return Math.abs(v) < eps ? 0 : v;
}

function _optFmtSigned(v, dec = 3) {
  if (!Number.isFinite(v)) return "—";
  const c = _optCleanZero(v, dec);
  return (c >= 0 ? "+" : "") + c.toFixed(dec);
}

function _optFmtFixed(v, dec = 3) {
  if (!Number.isFinite(v)) return "—";
  return _optCleanZero(v, dec).toFixed(dec);
}

function _optPubMinus(str) {
  if (typeof formatPubMinus === "function") return formatPubMinus(str);
  return String(str ?? "").replace(/-/g, "\u2212");
}

function _optFmtSciSigned(v, dec = 3) {
  return _optPubMinus(_optFmtSigned(v, dec));
}

function _optShortName(s, maxLen = 22) {
  const str = String(s || "");
  return str.length <= maxLen ? str : `${str.slice(0, maxLen - 1)}…`;
}

function _optQtyMeta(qty) {
  const map = {
    eps1:         { label: "Real Dielectric ε₁(ω)",       sci: "ε_{1}(ω)",      unit: "",            yAxis: "Real Dielectric ε_{1}(ω)" },
    eps2:         { label: "Imag Dielectric ε₂(ω)",       sci: "ε_{2}(ω)",      unit: "",            yAxis: "Imaginary Dielectric ε_{2}(ω)" },
    alpha:        { label: "Absorption α(ω)",             sci: "α(ω)",          unit: "10⁴ cm⁻¹",    yAxis: "Absorption α(ω) (10^{4} cm^{-1})", scale: 1e-4 },
    abs2d:        { label: "2D Sheet Absorbance A₂D(ω)",  sci: "A_{2D}(ω)",     unit: "%",           yAxis: "2D Sheet Absorbance A_{2D}(ω) (%)" },
    sigma2d:      { label: "2D Sheet Cond. σ₂D(ω)/σ₀",    sci: "σ_{2D}(ω)/σ_{0}", unit: "σ₀",        yAxis: "Normalized Sheet Cond. σ_{2D}/σ_{0}" },
    n:            { label: "Refractive Index n(ω)",       sci: "n(ω)",          unit: "",            yAxis: "Refractive Index n(ω)" },
    k:            { label: "Extinction Coeff k(ω)",       sci: "k(ω)",          unit: "",            yAxis: "Extinction Coefficient k(ω)" },
    reflectivity: { label: "Reflectivity R(ω)",           sci: "R(ω)",          unit: "%",           yAxis: "Reflectivity R(ω) (%)", scale: 100.0 },
    loss:         { label: "Loss Function L(ω)",          sci: "L(ω)",          unit: "",            yAxis: "Energy Loss Function L(ω)" },
    sigma1:       { label: "Optical Cond. σ₁(ω)",         sci: "σ_{1}(ω)",      unit: "10³ S/cm",    yAxis: "Optical Conductivity σ_{1} (10^{3} S/cm)", scale: 1e-3 }
  };
  return map[qty] || map.eps2;
}

function _optGetPlotStyle() {
  if (typeof getCastepPlotStyle === "function") return getCastepPlotStyle();
  return {
    preset: "journal_tnr",
    fontFamily: '"Times New Roman", Times, Georgia, serif',
    titleSize: 14,
    axisLabelSize: 13,
    tickSize: 12,
    legendSize: 11,
    borderWidth: 1.8,
    lineWidth: 1.8,
    tickDir: "in",
    gridMode: "subtle",
    inkColor: "#000000",
    boldAxes: true,
    exportScale: 4
  };
}

function _optDrawSci(ctx, text, x, y) {
  if (typeof drawSciText === "function") drawSciText(ctx, text, x, y);
  else ctx.fillText(String(text || "").replace(/[_^{}]/g, ""), x, y);
}

function _optMeasureSci(ctx, text) {
  if (typeof measureSciText === "function") return measureSciText(ctx, text);
  return ctx.measureText(String(text || "").replace(/[_^{}]/g, "")).width;
}

function _optDrawPillLabel(ctx, text, x, y, opts = {}) {
  if (typeof _polDrawPillLabel === "function") return _polDrawPillLabel(ctx, text, x, y, opts);
  ctx.save();
  ctx.font = opts.font || "700 11px 'Inter', sans-serif";
  ctx.fillStyle = opts.color || "#0f172a";
  ctx.textAlign = opts.align || "center";
  ctx.textBaseline = opts.valign || "bottom";
  _optDrawSci(ctx, text, x, y);
  ctx.restore();
}

function _optNiceTicks(lo, hi, targetCount = 5) {
  if (typeof _polNiceTicks === "function") return _polNiceTicks(lo, hi, targetCount);
  if (!Number.isFinite(lo) || !Number.isFinite(hi) || hi <= lo) return { ticks: [0, 1], step: 1 };
  const span = hi - lo;
  const raw = span / Math.max(2, targetCount);
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const norm = raw / mag;
  const mult = norm <= 1.2 ? 1 : (norm <= 2.5 ? 2 : (norm <= 5.5 ? 5 : 10));
  const step = mult * mag;
  const start = Math.ceil(lo / step - 1e-9) * step;
  const ticks = [];
  for (let v = start; v <= hi + step * 1e-6; v += step) {
    ticks.push(Math.abs(v) < step * 1e-6 ? 0 : Number(v.toPrecision(10)));
    if (ticks.length > 24) break;
  }
  return { ticks, step };
}

function _optFmtTick(v, step) {
  if (Math.abs(v) < 1e-10) return "0";
  const dec = step >= 1 ? 0 : Math.min(4, Math.max(1, -Math.floor(Math.log10(step)) + 1));
  return _optPubMinus(Number(v.toFixed(dec)).toString());
}

function _optSolvePolyFit(xs, ys, degree) {
  if (typeof _polSolvePolyFit === "function") return _polSolvePolyFit(xs, ys, degree);
  const n = Math.min(xs.length, ys.length);
  if (n < 2) return null;
  const deg = Math.min(degree, n - 1);
  const m = deg + 1;
  const A = Array.from({ length: m }, () => new Array(m).fill(0));
  const b = new Array(m).fill(0);
  for (let i = 0; i < n; i++) {
    let xp = 1;
    const pows = [];
    for (let k = 0; k < m; k++) { pows.push(xp); xp *= xs[i]; }
    for (let r = 0; r < m; r++) {
      b[r] += pows[r] * ys[i];
      for (let c = 0; c < m; c++) A[r][c] += pows[r] * pows[c];
    }
  }
  const aug = A.map((row, r) => [...row, b[r]]);
  for (let col = 0; col < m; col++) {
    let piv = col;
    for (let r = col + 1; r < m; r++) if (Math.abs(aug[r][col]) > Math.abs(aug[piv][col])) piv = r;
    if (Math.abs(aug[piv][col]) < 1e-14) return null;
    [aug[col], aug[piv]] = [aug[piv], aug[col]];
    const div = aug[col][col];
    for (let j = col; j <= m; j++) aug[col][j] /= div;
    for (let r = 0; r < m; r++) {
      if (r === col) continue;
      const fac = aug[r][col];
      for (let j = col; j <= m; j++) aug[r][j] -= fac * aug[col][j];
    }
  }
  const coeffs = aug.map(r => r[m]);
  const evalFn = (x) => coeffs.reduce((s, c, k) => s + c * Math.pow(x, k), 0);
  const yMean = ys.reduce((s, y) => s + y, 0) / n;
  let ssRes = 0, ssTot = 0;
  for (let i = 0; i < n; i++) {
    ssRes += (ys[i] - evalFn(xs[i])) ** 2;
    ssTot += (ys[i] - yMean) ** 2;
  }
  return { degree: deg, coeffs, evalFn, r2: ssTot > 1e-20 ? Math.max(0, 1 - ssRes / ssTot) : 1.0 };
}

function _optDrawBoxAxes(ctx, px, py, pw, ph, xLo, xHi, yLo, yHi, xLabel, yLabel, title, st, opts = {}) {
  if (typeof _polDrawBoxAxes === "function") {
    return _polDrawBoxAxes(ctx, px, py, pw, ph, xLo, xHi, yLo, yHi, xLabel, yLabel, title, st, opts);
  }
  const toX = (x) => px + ((x - xLo) / Math.max(1e-12, xHi - xLo)) * pw;
  const toY = (y) => py + ph - ((y - yLo) / Math.max(1e-12, yHi - yLo)) * ph;
  ctx.strokeStyle = st.inkColor; ctx.lineWidth = st.borderWidth;
  ctx.strokeRect(px, py, pw, ph);
  return { px, py, pw, ph, xLo, xHi, yLo, yHi, toX, toY };
}

function _optRampColor(idx, total) {
  if (total <= 1) return "#4f46e5";
  const palette = ["#1d4ed8", "#2563eb", "#0284c7", "#0d9488", "#059669", "#ca8a04", "#d97706", "#ea580c", "#dc2626", "#9333ea", "#be123c"];
  if (total <= palette.length) {
    const pos = Math.round((idx / Math.max(1, total - 1)) * (palette.length - 1));
    return palette[pos];
  }
  const t = idx / Math.max(1, total - 1);
  const hue = 225 - t * 215; // Royal Blue -> Teal -> Amber -> Crimson
  return `hsl(${Math.round(hue)}, 76%, 44%)`;
}

// ============================================================================
// 1. Optical Spectrum Derivation, 2D Vacuum Dielectric Renormalization &
//    Piezoelectric / Electro-Optic Coupling Physics Engine
// ============================================================================

function _optDeriveFullConstantsFromEps(hwGrid, eps1, eps2, alphaConst = OPT_ALPHA_MS_CONST, ctxGeom = null) {
  const N = hwGrid.length;
  const nArr = new Array(N);
  const kArr = new Array(N);
  const alphaCm = new Array(N);
  const reflPct = new Array(N);
  const lossArr = new Array(N);
  const sigma1SCm = new Array(N);
  const abs2dPct = new Array(N);
  const sigma2dRatio = new Array(N);
  const nEffArr = new Array(N);
  const taucDirect = new Array(N);

  const cLenA = Number(ctxGeom?.cLenA) || 18.75;
  const volA3 = Number(ctxGeom?.volA3) || 175.0;
  const eps1CellSrc = Array.isArray(ctxGeom?.eps1Cell) ? ctxGeom.eps1Cell : eps1;
  const eps2CellSrc = Array.isArray(ctxGeom?.eps2Cell) ? ctxGeom.eps2Cell : eps2;

  let intWe2 = 0;
  let kkInt = 0;
  for (let i = 0; i < N; i++) {
    const w = hwGrid[i];
    const e1 = eps1[i];
    const e2 = Math.max(0, eps2[i]);
    const e2Cell = Math.max(0, eps2CellSrc[i]);
    const modE = Math.hypot(e1, e2);
    const n = Math.sqrt(Math.max(0, 0.5 * (modE + e1)));
    const k = Math.sqrt(Math.max(0, 0.5 * (modE - e1)));
    const alpha = alphaConst * w * k;
    const denomR = Math.max(1e-9, (n + 1) * (n + 1) + k * k);
    const refl = ((n - 1) * (n - 1) + k * k) / denomR;
    const loss = e2 / Math.max(1e-9, e1 * e1 + e2 * e2);
    const sig1 = OPT_SIGMA1_S_CM_CONST * w * e2;
    // Exact 2D vacuum-invariant optical sheet observables (Matthes-Pulci-Bechstedt PRB 2016)
    abs2dPct[i] = ((w * cLenA) / 1973.269804) * e2Cell * 100.0;
    sigma2dRatio[i] = ((w * cLenA) / 45.24212) * e2Cell;
    if (i > 0) {
      const dw = hwGrid[i] - hwGrid[i - 1];
      const wPrev = hwGrid[i - 1];
      const e2Prev = Math.max(0, eps2CellSrc[i - 1]);
      intWe2 += 0.5 * (wPrev * e2Prev + w * e2Cell) * dw;
      kkInt += 0.5 * (Math.max(0, eps2[i - 1]) / Math.max(0.02, wPrev) + e2 / Math.max(0.02, w)) * dw;
    }
    // Effective valence electron f-sum rule count: N_eff = 4.61942e-4 * V_A3 * int w*eps2 dw
    nEffArr[i] = 4.61942e-4 * volA3 * intWe2;

    nArr[i] = n;
    kArr[i] = k;
    alphaCm[i] = alpha;
    reflPct[i] = refl;
    lossArr[i] = loss;
    sigma1SCm[i] = sig1;
    const aw = alpha * w;
    taucDirect[i] = aw * aw;
  }

  let taucGapEv = 0;
  if (typeof fitTaucLinearEdge === "function") {
    const taucArrUse = Array.isArray(ctxGeom?.taucRef) ? ctxGeom.taucRef : taucDirect;
    const eps2FitUse = Array.isArray(ctxGeom?.eps2Fit) ? ctxGeom.eps2Fit : eps2;
    const fit = fitTaucLinearEdge(hwGrid, taucArrUse, 0, eps2FitUse);
    if (fit && Number.isFinite(fit.gapEv) && fit.gapEv > 0.05) taucGapEv = fit.gapEv;
  } else {
    const mx = Math.max(...eps2, 0);
    for (let i = 0; i < N; i++) {
      if (hwGrid[i] > 0.15 && eps2[i] >= mx * 0.05) { taucGapEv = hwGrid[i]; break; }
    }
  }

  let maxAlpha = 0, maxAlphaE = 0, maxEps2 = 0, maxEps2E = 0, maxAbs2dPct = 0, maxAbs2dE = 0;
  for (let i = 0; i < N; i++) {
    if (alphaCm[i] > maxAlpha) { maxAlpha = alphaCm[i]; maxAlphaE = hwGrid[i]; }
    if (eps2[i] > maxEps2) { maxEps2 = eps2[i]; maxEps2E = hwGrid[i]; }
    if (abs2dPct[i] > maxAbs2dPct) { maxAbs2dPct = abs2dPct[i]; maxAbs2dE = hwGrid[i]; }
  }
  const eps1Static = eps1[0];
  const eps1StaticCell = eps1CellSrc[0];
  const nStatic = nArr[0];
  // Exact 2D Rytova-Keldysh screening length r0 = (c/2)*(eps1_cell(0) - 1) [A] & polarizability alpha_2D = r0/(2*pi)
  const r0Ang = Math.max(0, 0.5 * cLenA * (eps1StaticCell - 1.0));
  const alpha2dAng = r0Ang / (2.0 * Math.PI);
  const kkCheckEv = 1.0 + (2.0 / Math.PI) * kkInt;
  const kkCoverageRatio = Math.abs(eps1Static - 1.0) > 1e-4
    ? Math.min(1.5, Math.max(0.0, (kkCheckEv - 1.0) / (eps1Static - 1.0)))
    : 1.0;

  let nVis550 = nArr[0];
  for (let i = 0; i < N - 1; i++) {
    if (hwGrid[i] <= 2.254 && hwGrid[i + 1] >= 2.254) {
      const t = (2.254 - hwGrid[i]) / Math.max(1e-9, hwGrid[i + 1] - hwGrid[i]);
      nVis550 = nArr[i] + t * (nArr[i + 1] - nArr[i]);
      break;
    }
  }

  return {
    hwGrid, eps1, eps2, nArr, kArr, alphaCm,
    reflectivity: reflPct,
    loss: lossArr,
    sigma1: sigma1SCm,
    abs2dPct,
    sigma2dRatio,
    nEffArr,
    nEffMax: nEffArr[N - 1] || 0,
    taucDirect,
    taucGapEv,
    eps1Static,
    eps1StaticCell,
    nStatic,
    nVis550,
    r0Ang,
    alpha2dAng,
    kkCoverageRatio,
    maxAlpha,
    maxAlphaE,
    maxEps2,
    maxEps2E,
    maxAbs2dPct,
    maxAbs2dE
  };
}

// Frequency-dependent Laturia (2018) complex 2D vacuum renormalization for in-plane (||) and out-of-plane (perp)
function _optRenorm2dSpectra(cellPar, cellPerp, hwGrid, cLenA, dEffA, volA3) {
  const N = hwGrid.length;
  const is2D = Number.isFinite(cLenA) && Number.isFinite(dEffA) && cLenA > dEffA * 1.15;
  if (!is2D || !cellPar || !cellPerp) return { dirPar2D: cellPar, dirPerp2D: cellPerp };
  const ratio = cLenA / Math.max(0.5, dEffA);

  const e1Par2D = new Array(N), e2Par2D = new Array(N);
  const e1Perp2D = new Array(N), e2Perp2D = new Array(N);
  for (let i = 0; i < N; i++) {
    e1Par2D[i] = 1.0 + ratio * (cellPar.eps1[i] - 1.0);
    e2Par2D[i] = Math.max(0, ratio * cellPar.eps2[i]);

    // Complex capacitor-in-series: 1/eps_perp_2D = 1 - ratio*(1 - 1/eps_perp_cell)
    const ep1 = cellPerp.eps1[i];
    const ep2 = Math.max(0, cellPerp.eps2[i]);
    const mag2 = Math.max(1e-9, ep1 * ep1 + ep2 * ep2);
    const eta1 = ep1 / mag2;
    const eta2 = -ep2 / mag2; // <= 0
    const a = 1.0 - ratio * (1.0 - eta1);
    const b = ratio * eta2;    // <= 0
    const aSafe = a >= 0 ? Math.max(0.03, a) : Math.min(-0.03, a);
    const den2 = Math.max(1e-6, aSafe * aSafe + b * b);
    e1Perp2D[i] = aSafe / den2;
    e2Perp2D[i] = Math.max(0, -b / den2);
  }
  const dirPar2D = _optDeriveFullConstantsFromEps(hwGrid, e1Par2D, e2Par2D, OPT_ALPHA_MS_CONST, {
    cLenA, volA3, eps1Cell: cellPar.eps1, eps2Cell: cellPar.eps2, taucRef: cellPar.taucDirect, eps2Fit: cellPar.eps2
  });
  const dirPerp2D = _optDeriveFullConstantsFromEps(hwGrid, e1Perp2D, e2Perp2D, OPT_ALPHA_MS_CONST, {
    cLenA, volA3, eps1Cell: cellPerp.eps1, eps2Cell: cellPerp.eps2, taucRef: cellPerp.taucDirect, eps2Fit: cellPerp.eps2
  });
  return { dirPar2D, dirPerp2D };
}

function _optSolveFromXcds(xcdList, hwGrid, scissorsEv, ctxGeom = null) {
  const N = hwGrid.length;
  const interp = typeof interpSortedXY === "function" ? interpSortedXY : ((pts, x) => pts[0]?.[1] || 0);
  const kk = typeof kramersKronigTransform === "function" ? kramersKronigTransform : ((w, e2, off) => w.map(() => off));

  const normPts = (pts, xLabel) => {
    const isNm = /nm|wavelength/i.test(xLabel || "");
    return pts
      .map(pt => [isNm ? (1239.84193 / Math.max(1.0, pt[0])) : pt[0], pt[1]])
      .filter(pt => Number.isFinite(pt[0]) && Number.isFinite(pt[1]) && pt[0] > 0)
      .sort((a, b) => a[0] - b[0]);
  };

  let e1Pts = null, e2Pts = null, absPts = null, nPts = null, kPts = null;
  for (const xcd of xcdList) {
    const yLbl = (xcd.yLabel || "").toLowerCase();
    for (const ser of (xcd.series || [])) {
      const pts = ser.segments?.[0];
      if (!pts || pts.length < 4) continue;
      const sName = (ser.name || "").toLowerCase();
      const np = normPts(pts, xcd.xLabel);
      if (sName.includes("re(eps") || sName.includes("eps1") || (yLbl.includes("dielectric") && sName.includes("real"))) e1Pts = np;
      else if (sName.includes("im(eps") || sName.includes("eps2") || (yLbl.includes("dielectric") && sName.includes("imag"))) e2Pts = np;
      else if (sName.includes("absorp") || yLbl.includes("absorption")) absPts = np;
      else if (sName === "n" || sName.includes("refractive") || (yLbl.includes("refractive") && sName.includes("real"))) nPts = np;
      else if (sName === "k" || sName.includes("extinction") || (yLbl.includes("refractive") && sName.includes("imag"))) kPts = np;
    }
  }

  const eps1 = new Array(N).fill(1.0);
  const eps2 = new Array(N).fill(0.0);
  if (e1Pts && e2Pts) {
    if (Math.abs(scissorsEv) < 1e-6) {
      for (let i = 0; i < N; i++) {
        eps1[i] = interp(e1Pts, hwGrid[i]);
        eps2[i] = Math.max(0, interp(e2Pts, hwGrid[i]));
      }
    } else {
      const fullMax = Math.max(hwGrid[N - 1], e2Pts[e2Pts.length - 1][0] + Math.abs(scissorsEv));
      const M = 420;
      const wF = new Array(M), e2F = new Array(M);
      for (let i = 0; i < M; i++) {
        wF[i] = 0.02 + (fullMax - 0.02) * (i / (M - 1));
        const sh = wF[i] - scissorsEv;
        e2F[i] = sh > 0.01 ? Math.max(0, interp(e2Pts, sh)) : 0;
      }
      const e1F = kk(wF, e2F, 1.0);
      const p1 = wF.map((w, i) => [w, e1F[i]]), p2 = wF.map((w, i) => [w, e2F[i]]);
      for (let i = 0; i < N; i++) { eps1[i] = interp(p1, hwGrid[i]); eps2[i] = interp(p2, hwGrid[i]); }
    }
    return _optDeriveFullConstantsFromEps(hwGrid, eps1, eps2, OPT_ALPHA_MS_CONST, ctxGeom);
  }
  if (nPts && kPts) {
    for (let i = 0; i < N; i++) {
      const w = Math.max(0.01, hwGrid[i] - scissorsEv);
      const n = Math.max(0, interp(nPts, w));
      const k = Math.max(0, interp(kPts, w));
      eps1[i] = n * n - k * k;
      eps2[i] = 2 * n * k;
    }
    return _optDeriveFullConstantsFromEps(hwGrid, eps1, eps2, OPT_ALPHA_MS_CONST, ctxGeom);
  }
  if (absPts) {
    const fullMax = Math.max(hwGrid[N - 1], absPts[absPts.length - 1][0]);
    const M = 420;
    const wF = new Array(M), kF = new Array(M);
    for (let i = 0; i < M; i++) {
      const w = 0.02 + (fullMax - 0.02) * (i / (M - 1));
      wF[i] = w;
      const sh = w - scissorsEv;
      const aV = sh > 0.01 ? Math.max(0, interp(absPts, sh)) : 0;
      kF[i] = aV / (OPT_ALPHA_MS_CONST * Math.max(0.05, w));
    }
    const nF = kk(wF, kF, 1.0);
    const nMap = wF.map((w, i) => [w, Math.max(0.01, nF[i])]);
    for (let i = 0; i < N; i++) {
      const w = hwGrid[i];
      const sh = w - scissorsEv;
      const aV = sh > 0.01 ? Math.max(0, interp(absPts, sh)) : 0;
      const k = aV / (OPT_ALPHA_MS_CONST * Math.max(0.05, w));
      const n = Math.max(0.01, interp(nMap, w));
      eps1[i] = n * n - k * k;
      eps2[i] = 2 * n * k;
    }
    return _optDeriveFullConstantsFromEps(hwGrid, eps1, eps2, OPT_ALPHA_MS_CONST, ctxGeom);
  }
  return null;
}

// Exact 2D Slab Vacuum-Renormalized Dielectric Formula (Laturia et al., npj 2D Mater. Appl. 2018):
//   eps_par_2D  = 1 + (c / d_eff) * (eps_par_cell - 1)
//   eps_perp_2D = [ 1 - (c / d_eff) * (1 - 1 / eps_perp_cell) ]^-1
function _optRenorm2dDielectric(epsParCell, epsPerpCell, cLenA, dEffA) {
  const is2D = Number.isFinite(cLenA) && Number.isFinite(dEffA) && cLenA > dEffA * 1.15;
  const ratio = is2D ? (cLenA / Math.max(0.5, dEffA)) : 1.0;
  const epsPar2D = Number.isFinite(epsParCell) ? (1.0 + ratio * (epsParCell - 1.0)) : NaN;
  let epsPerp2D = NaN;
  if (Number.isFinite(epsPerpCell) && epsPerpCell > 0.05) {
    if (!is2D) {
      epsPerp2D = epsPerpCell;
    } else {
      const denom = 1.0 - ratio * (1.0 - 1.0 / epsPerpCell);
      epsPerp2D = denom > 0.025 ? (1.0 / denom) : NaN;
    }
  }
  return { is2D, ratio, epsPar2D, epsPerp2D };
}

function _optRecomputeAll() {
  const S = window.OPTICS_SWEEP_STATE;
  const N = 300;
  const emax = Math.max(2.0, Math.min(30.0, parseFloat(S.emaxEv) || 10.0));
  const smearingEv = Math.max(0.02, Math.min(1.0, parseFloat(S.smearingEv) || 0.12));
  const scissorsEv = parseFloat(S.scissorsEv) || 0.0;
  const dEffA = Math.max(0.5, parseFloat(S.dEffA) || 6.50);

  const hwGrid = new Array(N);
  for (let i = 0; i < N; i++) hwGrid[i] = 0.02 + (emax - 0.02) * (i / (N - 1));

  // Step 1: Solve directional optical spectra + 2D vacuum renormalization + dielectric + piezo + symmetry
  for (const c of S.cases) {
    const p = c.polar || {};
    const crys = c.crys || { aLen: 3.27, bLen: 3.27, cLen: 18.75, areaXY: 9.25, vol: 173.5, dOuterA: 3.25, formula: "Material", atoms: [] };
    const cLenA = Number(crys.cLen) || 18.75;
    const volA3 = Number(crys.vol) || ((Number(crys.areaXY) || 9.25) * cLenA);
    const ctxGeom = { cLenA, volA3 };

    let cellPar = null, cellPerp = null, cellPoly = null;
    let wpParEv = null, wpPerpEv = null;
    let sourceTag = "None";

    if (c.opticalTensor && typeof projectOpticalTensor6 === "function" && typeof solveOpticsFromRawHist === "function") {
      const T = c.opticalTensor;
      const hPar  = projectOpticalTensor6(T.t6, "unpolarized", 0, 0, 1); // Exact in-plane (xx + yy)/2
      const hPerp = projectOpticalTensor6(T.t6, "polarized", 0, 0, 1);   // Exact out-of-plane zz
      const hPoly = projectOpticalTensor6(T.t6, "polycrystalline", 0, 0, 1);
      const sPar  = solveOpticsFromRawHist(hPar,  T.dE || 0.05, T.e_max || 60, hwGrid, smearingEv, scissorsEv, false, 0, 0.05, OPT_ALPHA_MS_CONST);
      const sPerp = solveOpticsFromRawHist(hPerp, T.dE || 0.05, T.e_max || 60, hwGrid, smearingEv, scissorsEv, false, 0, 0.05, OPT_ALPHA_MS_CONST);
      const sPoly = solveOpticsFromRawHist(hPoly, T.dE || 0.05, T.e_max || 60, hwGrid, smearingEv, scissorsEv, false, 0, 0.05, OPT_ALPHA_MS_CONST);
      cellPar  = _optDeriveFullConstantsFromEps(hwGrid, sPar.eps1,  sPar.eps2,  OPT_ALPHA_MS_CONST, ctxGeom);
      cellPerp = _optDeriveFullConstantsFromEps(hwGrid, sPerp.eps1, sPerp.eps2, OPT_ALPHA_MS_CONST, ctxGeom);
      cellPoly = _optDeriveFullConstantsFromEps(hwGrid, sPoly.eps1, sPoly.eps2, OPT_ALPHA_MS_CONST, ctxGeom);
      if (Array.isArray(T.plasma_ev) && T.plasma_ev.length >= 3) {
        const wx = Number(T.plasma_ev[0]) || 0, wy = Number(T.plasma_ev[1]) || 0, wz = Number(T.plasma_ev[2]) || 0;
        wpParEv = Math.sqrt(Math.max(0, 0.5 * (wx * wx + wy * wy)));
        wpPerpEv = Math.abs(wz);
      }
      sourceTag = "Exact 3×3 *.ome_bin";
    } else if (c.demoSpecGenerator) {
      const gen = c.demoSpecGenerator(hwGrid, smearingEv, scissorsEv);
      cellPar  = _optDeriveFullConstantsFromEps(hwGrid, gen.eps1Par,  gen.eps2Par,  OPT_ALPHA_MS_CONST, ctxGeom);
      cellPerp = _optDeriveFullConstantsFromEps(hwGrid, gen.eps1Perp, gen.eps2Perp, OPT_ALPHA_MS_CONST, ctxGeom);
      const e1P = hwGrid.map((_, i) => (2 * gen.eps1Par[i] + gen.eps1Perp[i]) / 3);
      const e2P = hwGrid.map((_, i) => (2 * gen.eps2Par[i] + gen.eps2Perp[i]) / 3);
      cellPoly = _optDeriveFullConstantsFromEps(hwGrid, e1P, e2P, OPT_ALPHA_MS_CONST, ctxGeom);
      sourceTag = "Demo 3×3 Tensor";
    } else if (Array.isArray(c.opticalXcds) && c.opticalXcds.length) {
      // Separate in-plane vs out-of-plane XCD files if user exported directional XCDs
      const zXcds = c.opticalXcds.filter(x => /(?:^|[_\-\s(])(z|zz|out|perp|001)(?:$|[_\-\s.)])/i.test(`${x.filename} ${x.title}`));
      const xyXcds = c.opticalXcds.filter(x => !zXcds.includes(x));
      const base = _optSolveFromXcds(xyXcds.length ? xyXcds : c.opticalXcds, hwGrid, scissorsEv, ctxGeom);
      const zSol = zXcds.length ? _optSolveFromXcds(zXcds, hwGrid, scissorsEv, ctxGeom) : null;
      cellPar = base;
      cellPerp = zSol || base;
      cellPoly = base;
      sourceTag = zSol ? "Directional .xcd (∥ & ⊥)" : "Exported .xcd / CSV";
    }

    const symmetry = typeof _polAnalyzeCrystalSymmetry === "function"
      ? _polAnalyzeCrystalSymmetry(p, crys)
      : { sgStr: p.spaceGroup || "—", pointGroup: "—", crystalSystem: "—", isCentrosymmetric: false, isPolar: false, isPiezoAllowed: false, shortTag: "—", centroLabel: "—", polarLabel: "—", deltaNcsRmsA: null };

    // Electronic static dielectric ε_∞ (prefer DFPT opticalEps if present in .castep, else KK ε1(0) of simulation cell)
    const optMat = p.opticalEps;
    const dcMat  = p.staticEps;
    const epsInfXX = optMat ? optMat[0][0] : (cellPar ? cellPar.eps1Static : NaN);
    const epsInfYY = optMat ? optMat[1][1] : (cellPar ? cellPar.eps1Static : NaN);
    const epsInfZZ = optMat ? optMat[2][2] : (cellPerp ? cellPerp.eps1Static : NaN);
    const epsParCellInf  = (Number.isFinite(epsInfXX) && Number.isFinite(epsInfYY)) ? 0.5 * (epsInfXX + epsInfYY) : NaN;
    const epsPerpCellInf = epsInfZZ;

    const eps0ParCell  = dcMat ? 0.5 * (dcMat[0][0] + dcMat[1][1]) : NaN;
    const eps0PerpCell = dcMat ? dcMat[2][2] : NaN;
    const epsIonParCell  = (Number.isFinite(eps0ParCell) && Number.isFinite(epsParCellInf)) ? (eps0ParCell - epsParCellInf) : NaN;
    const epsIonPerpCell = (Number.isFinite(eps0PerpCell) && Number.isFinite(epsPerpCellInf)) ? (eps0PerpCell - epsPerpCellInf) : NaN;

    // 2D Vacuum-Renormalized Effective Dielectric Constants (Laturia et al., 2018)
    const renInf = _optRenorm2dDielectric(epsParCellInf, epsPerpCellInf, cLenA, dEffA);
    const renDC  = dcMat ? _optRenorm2dDielectric(eps0ParCell, eps0PerpCell, cLenA, dEffA) : null;

    // Full frequency-dependent complex 2D slab spectra (Laturia 2018) when enabled & 2D vacuum detected
    let dirPar = cellPar, dirPerp = cellPerp, dirPoly = cellPoly;
    if (S.use2dRenorm && renInf.is2D && cellPar && cellPerp) {
      const r2 = _optRenorm2dSpectra(cellPar, cellPerp, hwGrid, cLenA, dEffA, volA3);
      dirPar = r2.dirPar2D;
      if (Number.isFinite(renInf.epsPerp2D)) dirPerp = r2.dirPerp2D;
      if (cellPoly) {
        const e1Poly2D = hwGrid.map((_, i) => (2 * dirPar.eps1[i] + dirPerp.eps1[i]) / 3);
        const e2Poly2D = hwGrid.map((_, i) => (2 * dirPar.eps2[i] + dirPerp.eps2[i]) / 3);
        dirPoly = _optDeriveFullConstantsFromEps(hwGrid, e1Poly2D, e2Poly2D, OPT_ALPHA_MS_CONST, {
          cLenA, volA3, eps1Cell: cellPoly.eps1, eps2Cell: cellPoly.eps2, taucRef: cellPoly.taucDirect, eps2Fit: cellPoly.eps2
        });
      }
    }

    const epsParActive  = (S.use2dRenorm && renInf.is2D && Number.isFinite(renInf.epsPar2D))  ? renInf.epsPar2D  : epsParCellInf;
    const epsPerpActive = (S.use2dRenorm && renInf.is2D && Number.isFinite(renInf.epsPerp2D)) ? renInf.epsPerp2D : epsPerpCellInf;
    const eps0ParActive  = (S.use2dRenorm && renDC?.is2D && Number.isFinite(renDC.epsPar2D))  ? renDC.epsPar2D   : eps0ParCell;
    const eps0PerpActive = (S.use2dRenorm && renDC?.is2D && Number.isFinite(renDC.epsPerp2D)) ? renDC.epsPerp2D  : eps0PerpCell;

    const deltaEps = (Number.isFinite(epsParActive) && Number.isFinite(epsPerpActive)) ? (epsParActive - epsPerpActive) : NaN;
    const anisoRatio = (Number.isFinite(epsParActive) && Number.isFinite(epsPerpActive) && Math.abs(epsPerpActive) > 1e-6) ? (epsParActive / epsPerpActive) : NaN;

    // Birefringence Δn(ω) = n_∥(ω) - n_⊥(ω) (and 2D-effective static Δn_2D = sqrt(ε_∥) - sqrt(ε_⊥))
    const birefArr = (dirPar && dirPerp) ? hwGrid.map((_, i) => dirPar.nArr[i] - dirPerp.nArr[i]) : null;
    const birefStaticCell = (cellPar && cellPerp) ? (cellPar.nStatic - cellPerp.nStatic) : NaN;
    const birefStatic2D = (Number.isFinite(epsParActive) && Number.isFinite(epsPerpActive) && epsParActive > 0 && epsPerpActive > 0)
      ? (Math.sqrt(epsParActive) - Math.sqrt(epsPerpActive)) : NaN;
    const birefVis550 = (dirPar && dirPerp) ? (dirPar.nVis550 - dirPerp.nVis550) : NaN;

    // Piezoelectric summary (DFPT e_ij & derived/direct d_ij + 2D e_ij^2D = e_ij * c [10^-10 C/m])
    const eMat = p.piezoTensor || null;
    const dMat = p.piezoStrainD || null;
    let piezoSummary = null;
    if (eMat) {
      const cFactor2D = cLenA; // 1 C/m^2 * 1 Å = 10^-10 C/m!
      piezoSummary = {
        eMat,
        dMat,
        e11_3d: eMat[0][0],
        e31_3d: eMat[2][0],
        e33_3d: eMat[2][2],
        e11_2d: eMat[0][0] * cFactor2D, // in 10^-10 C/m
        e31_2d: eMat[2][0] * cFactor2D,
        e33_2d: eMat[2][2] * cFactor2D,
        d11_pCN: dMat ? dMat[0][0] : NaN,
        d31_pCN: dMat ? dMat[2][0] : NaN,
        d33_pCN: dMat ? dMat[2][2] : NaN,
        source: "DFPT (.castep)"
      };
    }

    const activeSpec = S.polMode === "outplane" ? dirPerp : (S.polMode === "poly" ? dirPoly : dirPar);
    const dftGapEv = Number.isFinite(c.opticalTensor?.band_gap_ev)
      ? c.opticalTensor.band_gap_ev
      : (Number.isFinite(c.bandGapDft) ? c.bandGapDft : null);
    const dftDirectGapEv = Number.isFinite(c.opticalTensor?.direct_gap_ev)
      ? c.opticalTensor.direct_gap_ev
      : (Number.isFinite(c.bandDirectGapDft) ? c.bandDirectGapDft : null);
    const dftIsDirect = (dftGapEv !== null && dftDirectGapEv !== null)
      ? (Math.abs(dftGapEv - dftDirectGapEv) <= 0.025)
      : (typeof c.dftIsDirect === "boolean" ? c.dftIsDirect : null);
    const hasExplicitNoGap = (c.opticalTensor?.occ_mode === "fermi_smear") || (c.opticalTensor?.has_gap === false) || (c.bandGapInfo && c.bandGapInfo.hasGap === false);
    const isMetallic = Boolean(hasExplicitNoGap || (dftGapEv !== null && dftGapEv <= 0.03));

    const r0Ang = cellPar ? cellPar.r0Ang : (Number.isFinite(epsParCellInf) ? Math.max(0, 0.5 * cLenA * (epsParCellInf - 1.0)) : NaN);
    const alpha2dAng = Number.isFinite(r0Ang) ? (r0Ang / (2.0 * Math.PI)) : NaN;

    c.metrics = {
      hwGrid,
      cellPar,
      cellPerp,
      cellPoly,
      dirPar,
      dirPerp,
      dirPoly,
      activeSpec,
      sourceTag,
      symmetry,
      hasDfptOpticalEps: Boolean(optMat),
      hasDfptStaticEps: Boolean(dcMat),
      epsInfXX, epsInfYY, epsInfZZ,
      epsParCellInf, epsPerpCellInf,
      eps0ParCell, eps0PerpCell,
      epsIonParCell, epsIonPerpCell,
      renInf, renDC,
      epsParActive, epsPerpActive,
      eps0ParActive, eps0PerpActive,
      deltaEps,
      anisoRatio,
      birefArr,
      birefStaticCell,
      birefStatic2D,
      birefVis550,
      r0Ang,
      alpha2dAng,
      nEffMax: cellPar ? cellPar.nEffMax : NaN,
      kkCoverageRatio: cellPar ? cellPar.kkCoverageRatio : NaN,
      maxAbs2dPct: activeSpec ? activeSpec.maxAbs2dPct : (cellPar ? cellPar.maxAbs2dPct : NaN),
      maxAbs2dE: activeSpec ? activeSpec.maxAbs2dE : (cellPar ? cellPar.maxAbs2dE : NaN),
      egOptPar: dirPar ? dirPar.taucGapEv : NaN,
      egOptPerp: dirPerp ? dirPerp.taucGapEv : NaN,
      egOptActive: activeSpec ? activeSpec.taucGapEv : NaN,
      dftGapEv,
      dftDirectGapEv,
      dftIsDirect,
      wpParEv,
      wpPerpEv,
      isMetallic,
      maxAlphaActive: activeSpec ? activeSpec.maxAlpha : NaN,
      maxAlphaEActive: activeSpec ? activeSpec.maxAlphaE : NaN,
      piezoSummary,
      bornCharges: p.bornCharges || []
    };
  }

  // Step 2: Sweep-Level Electro-Optic Tuning (Pockels + Kerr), Dielectric Tunability, Stark Shift & Electrostriction
  const enabled = S.cases.filter(c => c.enabled && c.metrics).sort((a, b) => a.paramVal - b.paramVal);
  const semiPts = enabled.filter(c => !c.metrics.isMetallic);
  const fitPool = semiPts.length >= 2 ? semiPts : enabled;
  const distinctX = new Set(fitPool.map(c => Number(c.paramVal.toFixed(6)))).size;
  const isEfield = /v\s*\/\s*[aå]|ev\s*\/\s*[aå]|v\s*\/\s*nm|mv\s*\/\s*cm/i.test(S.paramUnit || "") || /electric|field/i.test(S.paramName || "");

  let epsParFit = null, epsPerpFit = null, egFit = null;
  let tunabilityParPct = null, tunabilityPerpPct = null;
  let dEg_dE = null, d2Eg_dE2 = null;
  let dnPar_dE = null, pockelsEffPmV = null, pockelsPerpPmV = null, pockelsRcPmV = null, kerrEff_1e20 = null;
  let invPiezoD33_pmV = null, electrostrictionM33 = null;

  if (fitPool.length >= 2 && distinctX >= 2) {
    const deg = S.fitMode === "quad" ? 2 : 1;

    const parPts = fitPool.filter(c => Number.isFinite(c.metrics.epsParActive));
    if (parPts.length >= 2) {
      epsParFit = _optSolvePolyFit(parPts.map(c => c.paramVal), parPts.map(c => c.metrics.epsParActive), deg);
      const vals = parPts.map(c => c.metrics.epsParActive);
      const ref0 = parPts.reduce((b, c) => (Math.abs(c.paramVal) < Math.abs(b.paramVal) ? c : b), parPts[0]).metrics.epsParActive;
      if (ref0 > 1e-6) tunabilityParPct = 100.0 * (Math.max(...vals) - Math.min(...vals)) / ref0;
    }

    const perpPts = fitPool.filter(c => Number.isFinite(c.metrics.epsPerpActive));
    if (perpPts.length >= 2) {
      epsPerpFit = _optSolvePolyFit(perpPts.map(c => c.paramVal), perpPts.map(c => c.metrics.epsPerpActive), deg);
      const vals = perpPts.map(c => c.metrics.epsPerpActive);
      const ref0 = perpPts.reduce((b, c) => (Math.abs(c.paramVal) < Math.abs(b.paramVal) ? c : b), perpPts[0]).metrics.epsPerpActive;
      if (ref0 > 1e-6) tunabilityPerpPct = 100.0 * (Math.max(...vals) - Math.min(...vals)) / ref0;
    }

    const egPts = fitPool.filter(c => Number.isFinite(c.metrics.egOptPar) && c.metrics.egOptPar > 0.05);
    if (egPts.length >= 2) {
      egFit = _optSolvePolyFit(egPts.map(c => c.paramVal), egPts.map(c => c.metrics.egOptPar), deg);
      const linEg = _optSolvePolyFit(egPts.map(c => c.paramVal), egPts.map(c => c.metrics.egOptPar), 1);
      if (linEg) dEg_dE = linEg.coeffs[1];
      if (egPts.length >= 3 && new Set(egPts.map(c => Number(c.paramVal.toFixed(6)))).size >= 3) {
        const quadEg = _optSolvePolyFit(egPts.map(c => c.paramVal), egPts.map(c => c.metrics.egOptPar), 2);
        if (quadEg) d2Eg_dE2 = 2.0 * quadEg.coeffs[2];
      }
    }

    // Linear Pockels (r_eff,|| = r_13, r_eff,perp = r_33, r_c = r_33 - (n_par/n_perp)^3 r_13) & Quadratic Kerr s_eff
    if (isEfield && parPts.length >= 2) {
      const nParVals = parPts.map(c => Math.sqrt(Math.max(1.0, c.metrics.epsParActive)));
      const linN = _optSolvePolyFit(parPts.map(c => c.paramVal), nParVals, 1);
      let nPar0 = null;
      if (linN) {
        dnPar_dE = linN.coeffs[1]; // (Å/V)
        nPar0 = Math.max(1.0, linN.coeffs[0]);
        pockelsEffPmV = -(2.0 / (nPar0 * nPar0 * nPar0)) * dnPar_dE * 100.0; // 1 Å/V = 100 pm/V
      }
      if (parPts.length >= 3 && new Set(parPts.map(c => Number(c.paramVal.toFixed(6)))).size >= 3) {
        const quadN = _optSolvePolyFit(parPts.map(c => c.paramVal), nParVals, 2);
        if (quadN && nPar0) {
          // Δ(1/n^2) = s_eff * E^2 -> s_eff = -(2 / n0^3) * c2 [Å^2/V^2 = 10^-20 m^2/V^2]
          kerrEff_1e20 = -(2.0 / (nPar0 * nPar0 * nPar0)) * quadN.coeffs[2];
        }
      }
      if (perpPts.length >= 2) {
        const nPerpVals = perpPts.map(c => Math.sqrt(Math.max(1.0, c.metrics.epsPerpActive)));
        const linNPerp = _optSolvePolyFit(perpPts.map(c => c.paramVal), nPerpVals, 1);
        if (linNPerp) {
          const nPerp0 = Math.max(1.0, linNPerp.coeffs[0]);
          pockelsPerpPmV = -(2.0 / (nPerp0 * nPerp0 * nPerp0)) * linNPerp.coeffs[1] * 100.0;
          if (pockelsEffPmV !== null && nPar0) {
            const nr3 = Math.pow(nPar0 / nPerp0, 3);
            pockelsRcPmV = pockelsPerpPmV - nr3 * pockelsEffPmV;
          }
        }
      }

      // Symmetry-guarded inverse piezoelectric d33 & purely-allowed electrostriction M33 from slab thickness strain
      const dSlabPts = enabled.filter(c => Number.isFinite(c.crys?.dOuterA) && c.crys.dOuterA > 0.5);
      if (dSlabPts.length >= 2 && new Set(dSlabPts.map(c => Number(c.paramVal.toFixed(6)))).size >= 2) {
        const dVals = dSlabPts.map(c => c.crys.dOuterA);
        if (Math.max(...dVals) - Math.min(...dVals) > 1e-5) {
          const linD = _optSolvePolyFit(dSlabPts.map(c => c.paramVal), dVals, 1);
          const d0 = dSlabPts.reduce((b, c) => (Math.abs(c.paramVal) < Math.abs(b.paramVal) ? c : b), dSlabPts[0]).crys.dOuterA;
          const allCentro = dSlabPts.every(c => c.metrics.symmetry?.isCentrosymmetric && !c.metrics.symmetry?.isPiezoAllowed);
          if (linD && d0 > 0.5 && !allCentro) {
            invPiezoD33_pmV = (linD.coeffs[1] / d0) * 100.0; // pm/V = pC/N
          }
          if (dSlabPts.length >= 3 && d0 > 0.5 && new Set(dSlabPts.map(c => Number(c.paramVal.toFixed(6)))).size >= 3) {
            const quadD = _optSolvePolyFit(dSlabPts.map(c => c.paramVal), dVals, 2);
            if (quadD) electrostrictionM33 = quadD.coeffs[2] / d0; // Å^2/V^2 = 10^-20 m^2/V^2
          }
        }
      }
    }
  }

  S.sweepSummary = {
    nTotal: S.cases.length,
    nEnabled: enabled.length,
    nMetallic: enabled.length - semiPts.length,
    distinctX,
    isEfield,
    epsParFit,
    epsPerpFit,
    egFit,
    tunabilityParPct,
    tunabilityPerpPct,
    dEg_dE,
    d2Eg_dE2,
    dnPar_dE,
    pockelsEffPmV,
    pockelsPerpPmV,
    pockelsRcPmV,
    kerrEff_1e20,
    invPiezoD33_pmV,
    electrostrictionM33
  };

  if (S.activeCaseIdx >= S.cases.length) S.activeCaseIdx = Math.max(0, S.cases.length - 1);
}

// ============================================================================
// 2. Multi-Folder / File Upload, Active Job Import & Realistic MoSSe Optics Demo
// ============================================================================

function _optIsRelevantFile(file) {
  const low = String(file?.name || "").toLowerCase();
  if (!low || low.startsWith(".")) return false;
  if (/\.(check|castep_bin|wvfn|bib|xsd|msi|chdiff|cst_esp|cst_vel|geom|md|png|jpg|jpeg|gif|pdf|zip|rar|7z|xlsx|pptx|docx|trj|phonon)$/i.test(low)) {
    return false;
  }
  return /\.(ome_bin|cst_ome|bands|castep|cell|param|xcd|csv|dat|txt)$/i.test(low);
}

function _optExtractParamFromText(nameStr) {
  if (typeof _polExtractParamFromText === "function") return _polExtractParamFromText(nameStr);
  const m = String(nameStr || "").match(/([+-]?\d+(?:\.\d+)?)/);
  return m ? parseFloat(m[1]) : null;
}

function _optFormatFolderDisplayName(relDir, seed) {
  if (typeof _polFormatFolderDisplayName === "function") return _polFormatFolderDisplayName(relDir, seed);
  return String(relDir || seed || "Optics").split("/").filter(Boolean).slice(-2).join(" / ");
}

function _optDisambiguateCaseName(baseName, existingCases, built) {
  const existing = new Set(existingCases.map(c => c.name));
  if (!existing.has(baseName)) return baseName;
  if (built && Number.isFinite(built.paramVal) && built.paramSource === "EXTERNAL_EFIELD") {
    const tag = `${baseName} (E=${built.paramVal >= 0 ? "+" : ""}${built.paramVal.toFixed(2)})`;
    if (!existing.has(tag)) return tag;
  }
  let n = 2;
  while (existing.has(`${baseName} #${n}`)) n++;
  return `${baseName} #${n}`;
}

async function handleOptSweepUpload(event, append = true) {
  const input = event?.target;
  const files = Array.from(input?.files || []);
  if (input) input.value = "";
  if (!files.length) return;
  await loadOptSweepFileList(files, append);
}
window.handleOptSweepUpload = handleOptSweepUpload;

async function loadOptSweepFileList(files, append = true) {
  const S = window.OPTICS_SWEEP_STATE;
  const relFiles = files.filter(_optIsRelevantFile);
  if (!relFiles.length) {
    if (typeof showToast === "function") showToast("No CASTEP Optical files (*.ome_bin, *_Optics.bands, *.xcd, *.castep, *.cell, CSV) found.", "warning");
    return;
  }

  // Group files by parent folder path (matching Tab 4 multi-folder architecture!)
  const byDir = new Map();
  for (const f of relFiles) {
    const rel = String(f.webkitRelativePath || f.name || "").replace(/\\/g, "/");
    const parts = rel.split("/").filter(Boolean);
    const dirKey = parts.length > 1 ? parts.slice(0, -1).join("/") : "__root__";
    if (!byDir.has(dirKey)) byDir.set(dirKey, []);
    byDir.get(dirKey).push({ file: f, rel, name: parts[parts.length - 1] || f.name });
  }

  // If user selected a parent folder containing both GeomOpt and Optics subfolders, skip pure GeomOpt folders
  let dirEntries = Array.from(byDir.entries());
  if (dirEntries.length > 1) {
    const optDirs = dirEntries.filter(([k, list]) =>
      /optic|dielec|piezo|efield/i.test(k) || list.some(it => /\.(ome_bin|xcd)$/i.test(it.name) || /_optics\.bands$/i.test(it.name))
    );
    if (optDirs.length >= 1) dirEntries = optDirs;
  }

  if (!append) S.cases = [];
  // Clear demo cases when user uploads their first real dataset
  if (S.cases.length && S.cases.every(c => c.isDemo)) S.cases = [];

  let added = 0;
  for (const [dirKey, list] of dirEntries) {
    let mainCastepText = "", optCastepText = "", mainCellText = "", optCellText = "", paramText = "";
    let bandsObj = null;
    let omeEntry = null;
    const opticalXcds = [];
    const filesLoaded = [];
    let seed = "";

    // Pass 1: read text files (.castep, .cell, .param, .bands, .xcd, .csv/.dat)
    const bandsEntries = [];
    for (const item of list) {
      const low = item.name.toLowerCase();
      filesLoaded.push(item.name);
      if (low.endsWith(".ome_bin") || low.endsWith(".cst_ome")) {
        if (!omeEntry || /_optics\.(ome_bin|cst_ome)$/i.test(low)) {
          omeEntry = item;
        }
        if (!seed) seed = item.name.replace(/(_optics)?\.(ome_bin|cst_ome)$/i, "");
      } else if (low.endsWith(".bands")) {
        bandsEntries.push(item);
      } else if (low.endsWith(".castep")) {
        const txt = await item.file.text();
        if (low.endsWith("_optics.castep")) {
          if (txt.length > optCastepText.length) optCastepText = txt;
        } else if (txt.length > mainCastepText.length) {
          mainCastepText = txt;
        }
        if (!seed) seed = item.name.replace(/(_optics)?\.castep$/i, "");
      } else if (low.endsWith(".cell")) {
        const txt = await item.file.text();
        if (low.endsWith("_optics.cell")) {
          if (txt.length > optCellText.length) optCellText = txt;
        } else if (txt.length > mainCellText.length) {
          mainCellText = txt;
        }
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
      }
    }

    // Inherit parent-folder .castep / .cell / .param when case has nested Optics/ subfolder (e.g., E_0.2/Optics/)
    if (dirKey !== "__root__" && dirKey.includes("/")) {
      const parentKey = dirKey.slice(0, dirKey.lastIndexOf("/"));
      const parentList = byDir.get(parentKey);
      if (parentList) {
        for (const pItem of parentList) {
          const pLow = pItem.name.toLowerCase();
          if (pLow.endsWith(".castep")) {
            const txt = await pItem.file.text();
            if (!mainCastepText || txt.length > mainCastepText.length) {
              mainCastepText = txt;
              if (!filesLoaded.includes(pItem.name)) filesLoaded.push(`../${pItem.name}`);
            }
          } else if (pLow.endsWith(".cell")) {
            const txt = await pItem.file.text();
            if (!mainCellText || txt.length > mainCellText.length) {
              mainCellText = txt;
              if (!filesLoaded.includes(pItem.name)) filesLoaded.push(`../${pItem.name}`);
            }
          } else if (pLow.endsWith(".param")) {
            const txt = await pItem.file.text();
            if (!paramText || txt.length > paramText.length) {
              paramText = txt;
              if (!filesLoaded.includes(pItem.name)) filesLoaded.push(`../${pItem.name}`);
            }
          }
        }
      }
    }

    const castepForOptics = optCastepText || mainCastepText;
    const castepCtxForOptics = [optCastepText, mainCastepText, paramText].filter(Boolean).join("\n");
    const castepForPolar  = (mainCastepText && /Optical\s+Permittivity|Piezo|Static\s+Permittivity|EXTERNAL_EFIELD/i.test(mainCastepText))
      ? mainCastepText
      : (optCastepText || mainCastepText);
    const cellForOptics   = optCellText || mainCellText;
    const cellForPolar    = (mainCellText && /EXTERNAL_EFIELD|POSITIONS_FRAC/i.test(mainCellText))
      ? mainCellText
      : (optCellText || mainCellText);
    const castepText = castepForPolar;
    const cellText   = cellForPolar;

    // Prefer *_Optics.bands > *_DOS.bands > *.bands > *_BandStr.bands
    const bandRank = (nm) => {
      const l = String(nm || "").toLowerCase();
      if (l.endsWith("_optics.bands")) return 0;
      if (l.endsWith("_dos.bands")) return 1;
      if (!l.endsWith("_bandstr.bands")) return 2;
      return 3;
    };
    bandsEntries.sort((a, b) => bandRank(a.name) - bandRank(b.name));
    if (bandsEntries.length && typeof parseCastepBandsTextClient === "function") {
      try {
        const bTxt = await bandsEntries[0].file.text();
        bandsObj = parseCastepBandsTextClient(bTxt);
        if (!seed) seed = bandsEntries[0].name.replace(/_?(Optics|BandStr|DOS)?\.bands$/i, "");
      } catch (_) {}
    }

    let opticalTensor = null;
    if (omeEntry && bandsObj && typeof parseCastepOmeBinArrayBuffer === "function") {
      try {
        const ab = await omeEntry.file.arrayBuffer();
        opticalTensor = parseCastepOmeBinArrayBuffer(ab, bandsObj, cellForOptics, castepCtxForOptics, omeEntry.name, omeEntry.name);
      } catch (_) {}
    }

    const bandGapInfo = (bandsObj && typeof resolveCastepBandsVbmAndGap === "function")
      ? resolveCastepBandsVbmAndGap(bandsObj, { castepText: castepCtxForOptics })
      : null;
    const bandGapDft = (bandGapInfo && bandGapInfo.hasGap && Number.isFinite(bandGapInfo.gapEv)) ? bandGapInfo.gapEv : null;
    const bandDirectGapDft = (bandGapInfo && bandGapInfo.hasGap && Number.isFinite(bandGapInfo.directGapEv)) ? bandGapInfo.directGapEv : null;
    const dftIsDirect = bandGapInfo ? Boolean(bandGapInfo.isDirect) : null;

    const polar = typeof parseCastepPolarizationData === "function"
      ? parseCastepPolarizationData(castepText, paramText, cellText)
      : { appliedEfield: null, spaceGroup: "", formula: seed || "Material", atoms: [] };
    const crys = typeof _ppExtractCrystalInfo === "function"
      ? _ppExtractCrystalInfo({ seed, cell_text: cellText }, polar)
      : { aLen: 3.27, bLen: 3.27, cLen: 18.75, areaXY: 9.25, vol: 173.5, dOuterA: 3.25, formula: polar.formula || seed || "Material", atoms: polar.atoms || [] };

    // Skip folders with neither optical spectra nor DFPT dielectric/piezo data
    if (!opticalTensor && !opticalXcds.length && !polar.opticalEps && !polar.staticEps && !polar.piezoTensor) continue;

    // Extract sweep X parameter
    let paramVal = null, paramSource = "default";
    if (Array.isArray(polar.appliedEfield)) {
      const [ex, ey, ez] = polar.appliedEfield;
      if (Math.abs(ez) >= Math.abs(ex) && Math.abs(ez) >= Math.abs(ey)) paramVal = ez;
      else if (Math.abs(ex) >= Math.abs(ey)) paramVal = ex;
      else paramVal = ey;
      paramSource = "EXTERNAL_EFIELD";
    }
    if (paramVal === null) {
      const fromName = _optExtractParamFromText(dirKey !== "__root__" ? dirKey : seed);
      if (Number.isFinite(fromName)) { paramVal = fromName; paramSource = "folder/name"; }
      else { paramVal = 0; paramSource = "default"; }
    }

    const folderPath = dirKey === "__root__" ? (seed || "Uploaded Files") : dirKey;
    const baseName = _optFormatFolderDisplayName(dirKey === "__root__" ? "" : dirKey, seed || polar.formula || "Optics");
    const built = {
      id: `opt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      name: baseName,
      folderName: dirKey === "__root__" ? "" : dirKey.split("/").pop(),
      folderPath,
      seed: seed || polar.formula || "Optics",
      paramVal,
      paramSource,
      enabled: true,
      filesLoaded,
      opticalTensor,
      bandGapInfo,
      bandGapDft,
      bandDirectGapDft,
      dftIsDirect,
      opticalXcds,
      polar,
      crys,
      metrics: null,
      isDemo: false
    };
    built.name = _optDisambiguateCaseName(baseName, S.cases, built);
    S.cases.push(built);
    added++;
  }

  if (!added) {
    if (typeof showToast === "function") showToast("No readable optical spectra (*.ome_bin + .bands, *.xcd, CSV) or DFPT dielectric/piezo data found.", "warning");
    return;
  }

  if (S.sortMode === "param") _optApplySort(false);
  S.activeCaseIdx = Math.max(0, S.cases.length - 1);
  _optRecomputeAll();
  renderOptSweepAll();
  if (typeof showToast === "function") {
    showToast(`Added ${added} Optical/Dielectric case${added > 1 ? "s" : ""} (total: ${S.cases.length})!`, "success");
  }
}
window.loadOptSweepFileList = loadOptSweepFileList;

function importActiveCastepJobToOptSweep() {
  const S = window.OPTICS_SWEEP_STATE;
  const st = (typeof CASTEP_STUDIO_STATE !== "undefined" ? CASTEP_STUDIO_STATE : window.CASTEP_STUDIO_STATE);
  const job = st?.jobs?.find(j => j.id === st.activeJobId) || st?.jobs?.[0];
  if (!job) {
    if (typeof showToast === "function") showToast("No active CASTEP job loaded in Data Analysis.", "warning");
    return;
  }
  const opticalXcds = Array.isArray(job.optical_xcds) && job.optical_xcds.length
    ? job.optical_xcds
    : (job.optical_xcd ? [job.optical_xcd] : []);
  const opticalTensor = job.optical_tensor || null;
  const polar = typeof parseCastepPolarizationData === "function"
    ? parseCastepPolarizationData(job.castep_text || "", job.param_text || "", job.cell_text || "")
    : { appliedEfield: null, spaceGroup: "", formula: job.seed || "Material", atoms: [] };
  const crys = typeof _ppExtractCrystalInfo === "function"
    ? _ppExtractCrystalInfo(job, polar)
    : { aLen: 3.27, bLen: 3.27, cLen: 18.75, areaXY: 9.25, vol: 173.5, dOuterA: 3.25, formula: job.seed || "Material", atoms: [] };

  if (!opticalTensor && !opticalXcds.length && !polar.opticalEps && !polar.staticEps && !polar.piezoTensor) {
    if (typeof showToast === "function") showToast("Active CASTEP job has no optical spectra (*.ome_bin / *.xcd) or DFPT dielectric/piezo block.", "warning");
    return;
  }
  if (S.cases.length && S.cases.every(c => c.isDemo)) S.cases = [];

  let paramVal = 0, paramSource = "default";
  if (Array.isArray(polar.appliedEfield)) {
    const [ex, ey, ez] = polar.appliedEfield;
    paramVal = Math.abs(ez) >= Math.abs(ex) && Math.abs(ez) >= Math.abs(ey) ? ez : (Math.abs(ex) >= Math.abs(ey) ? ex : ey);
    paramSource = "EXTERNAL_EFIELD";
  } else {
    const fromN = _optExtractParamFromText(job.folder || job.seed || "");
    if (Number.isFinite(fromN)) { paramVal = fromN; paramSource = "folder/name"; }
  }
  const baseName = _optFormatFolderDisplayName(job.folder || "", job.seed || "CASTEP");
  const built = {
    id: `opt_job_${Date.now()}`,
    name: baseName,
    folderName: job.folder || job.seed || "",
    folderPath: job.folder || job.seed || "",
    seed: job.seed || "CASTEP",
    paramVal,
    paramSource,
    enabled: true,
    filesLoaded: (job.files || []).map(f => typeof f === "string" ? f : (f.name || "")).filter(Boolean),
    opticalTensor,
    bandGapDft: Number.isFinite(opticalTensor?.band_gap_ev) ? opticalTensor.band_gap_ev : null,
    bandDirectGapDft: Number.isFinite(opticalTensor?.direct_gap_ev) ? opticalTensor.direct_gap_ev : null,
    opticalXcds,
    polar,
    crys,
    metrics: null,
    isDemo: false
  };
  built.name = _optDisambiguateCaseName(baseName, S.cases, built);
  S.cases.push(built);
  if (S.sortMode === "param") _optApplySort(false);
  S.activeCaseIdx = S.cases.indexOf(built);
  _optRecomputeAll();
  renderOptSweepAll();
  if (typeof showToast === "function") showToast(`Imported "${built.name}" into Optical & Dielectric Sweep!`, "success");
}
window.importActiveCastepJobToOptSweep = importActiveCastepJobToOptSweep;

function loadOptSweepDemo() {
  const S = window.OPTICS_SWEEP_STATE;
  // 9-Point Janus MoSSe Monolayer Electric-Field Optical, Dielectric & Piezoelectric Sweep (−0.8 to +0.8 V/Å)
  // Physically calibrated to DFT/CASTEP 2D Janus MoSSe (SG 156: P3m1, a = 3.268 Å, c = 18.752 Å, d_eff = 6.50 Å):
  //   • Optical Band Gap E_g^opt(0) ≈ 1.56 eV with Quantum-Confined Stark Shift under E_z
  //   • Strong 2D Optical Anisotropy: In-plane ε_∥,2D^∞ ≈ 14.3, Out-of-plane ε_⊥,2D^∞ ≈ 5.6 (Δε ≈ +8.7, ratio 2.55×)
  //   • DFPT Ionic Dielectric Contribution: ε_∥,2D^0 ≈ 15.8, ε_⊥,2D^0 ≈ 6.1
  //   • Linear Electro-Optic (Pockels) birefringence tuning Δn(E_z) & 2D Piezoelectric Tensor (Dong et al., ACS Nano 2017):
  //       e_11^2D = 3.74 × 10⁻¹⁰ C/m (d_11 = 3.76 pm/V), out-of-plane e_31^2D = 0.032 × 10⁻¹⁰ C/m (d_31 = 0.029 pm/V)!
  const fields = [-0.8, -0.6, -0.4, -0.2, 0.0, 0.2, 0.4, 0.6, 0.8];
  const aLen = 3.268226, cLen = 18.752411, areaXY = 9.250276, vol = 173.464986;

  // Build exact causal Kramers–Kronig oscillator dielectric spectrum for each E_z
  const makeDemoSpecGen = (Ez) => (hwGrid, smearingEv, scissorsEv) => {
    const N = hwGrid.length;
    // Stark shift narrows gap asymmetrically in polar Janus MoSSe: ΔEg ≈ -0.09*Ez - 0.14*Ez²
    const egShift = -0.095 * Ez - 0.145 * Ez * Ez + scissorsEv;
    const oscPar = [
      // [E_0 (eV), amplitude_cell, gamma (eV)] -> calibrated to 2D Janus MoSSe fundamental gap E_g^opt ≈ 1.56 eV
      [1.76 + egShift, 7.80 * (1 + 0.035 * Ez + 0.04 * Ez * Ez), 0.14 + smearingEv],
      [2.68 + 0.85 * egShift, 8.40 * (1 + 0.028 * Ez + 0.03 * Ez * Ez), 0.34 + smearingEv],
      [3.85 + 0.55 * egShift, 6.80 * (1 + 0.015 * Ez), 0.54 + smearingEv],
      [5.40 + 0.30 * egShift, 4.00, 0.78 + smearingEv],
      [7.60, 2.20, 1.10 + smearingEv]
    ];
    const oscPerp = [
      [2.65 + 0.80 * egShift, 1.05 * (1 + 0.022 * Ez + 0.025 * Ez * Ez), 0.34 + smearingEv],
      [4.20 + 0.50 * egShift, 1.95 * (1 + 0.018 * Ez), 0.52 + smearingEv],
      [6.15 + 0.25 * egShift, 2.45, 0.78 + smearingEv],
      [8.30, 1.65, 1.05 + smearingEv]
    ];

    const evalLorentz = (oscs, w) => {
      let e1 = 1.0, e2 = 0.0;
      for (const [w0Raw, A, g] of oscs) {
        const w0 = Math.max(0.45, w0Raw);
        const f = A * w0 * g;
        const d = w0 * w0 - w * w;
        const den = d * d + (w * g) * (w * g);
        e1 += (f * d) / den;
        e2 += (f * w * g) / den;
      }
      // Smooth interband onset cutoff below optical gap (keeps exact KK positivity & crisp Tauc edge!)
      const onset = Math.max(0.4, oscs[0][0] - 0.28);
      const gate = 1.0 / (1.0 + Math.exp(-(w - onset) / Math.max(0.04, 0.45 * smearingEv)));
      return [e1, Math.max(0, e2 * gate)];
    };

    const eps1Par = new Array(N), eps2Par = new Array(N);
    const eps1Perp = new Array(N), eps2Perp = new Array(N);
    for (let i = 0; i < N; i++) {
      const w = hwGrid[i];
      const [rP, iP] = evalLorentz(oscPar, w);
      const [rZ, iZ] = evalLorentz(oscPerp, w);
      eps1Par[i] = rP; eps2Par[i] = iP;
      eps1Perp[i] = rZ; eps2Perp[i] = iZ;
    }
    return { eps1Par, eps2Par, eps1Perp, eps2Perp };
  };

  S.cases = fields.map((Ez) => {
    // DFPT Cell-averaged optical & DC permittivity tensors (exact match to 2D renormalization at d_eff = 6.50 Å!)
    const epsPar2dInf  = 14.32 * (1 + 0.026 * Ez + 0.055 * Ez * Ez);
    const epsPerp2dInf =  5.58 * (1 + 0.018 * Ez + 0.042 * Ez * Ez);
    const epsPar2dDC   = epsPar2dInf + 1.48 * (1 + 0.03 * Ez * Ez);
    const epsPerp2dDC  = epsPerp2dInf + 0.54 * (1 + 0.04 * Ez * Ez);

    const invR = 6.50 / cLen;
    const toCellPar  = (e2d) => 1.0 + invR * (e2d - 1.0);
    const toCellPerp = (e2d) => 1.0 / (1.0 - invR * (1.0 - 1.0 / e2d));

    const optParC  = toCellPar(epsPar2dInf);
    const optPerpC = toCellPerp(epsPerp2dInf);
    const dcParC   = toCellPar(epsPar2dDC);
    const dcPerpC  = toCellPerp(epsPerp2dDC);

    // Janus MoSSe Piezoelectric Tensor (C3v / 3m symmetry: e11=-e12=-e26, e31=e32, e33, e15=e24)
    // 2D values: e11^2D = 3.74e-10 C/m -> e11_cell = 3.74 / 18.752 = 0.1994 C/m^2
    const e11 = (3.74 * (1 + 0.015 * Ez)) / cLen;
    const e31 = (0.032 * (1 + 0.045 * Ez)) / cLen;
    const e33 = (0.068 * (1 + 0.035 * Ez)) / cLen;
    const e15 = (0.045 * (1 + 0.020 * Ez)) / cLen;
    const piezoTensor = [
      [e11, -e11, 0, 0, e15, 0],
      [0, 0, 0, e15, 0, -e11],
      [e31, e31, e33, 0, 0, 0]
    ];
    // Piezoelectric strain coefficients d_ij (pC/N = pm/V)
    const d11 = 3.76 * (1 + 0.015 * Ez);
    const d31 = 0.029 * (1 + 0.045 * Ez);
    const d33 = 0.058 * (1 + 0.035 * Ez);
    const piezoStrainD = [
      [d11, -d11, 0, 0, 0.18, 0],
      [0, 0, 0, 0.18, 0, -2 * d11],
      [d31, d31, d33, 0, 0, 0]
    ];

    // Subtle inverse-piezo slab thickness expansion with E_z
    const dSlab = 3.247 + 0.0019 * Ez;
    const polar = {
      hasBerry: false,
      appliedEfield: [0, 0, Ez],
      xcFunctional: "PBE + G06",
      cutoffEv: 650,
      kmesh: "15×15×1",
      spinMode: "Non-Spin-Polarized",
      cellVectors: [[aLen, 0, 0], [-0.5 * aLen, aLen * Math.sin(Math.PI / 3), 0], [0, 0, cLen]],
      latticeParams: { a: aLen, b: aLen, c: cLen, alpha: 90, beta: 90, gamma: 120 },
      cellVolA3: vol,
      cellAreaA2: areaXY,
      spaceGroup: "156: P3m1",
      activeSpaceGroup: "156: P3m1",
      formula: "SSeMo",
      atoms: [
        { el: "S",  ion: 1, u: 0.666667, v: 0.333333, w: 0.500 - 0.48 * dSlab / cLen },
        { el: "Mo", ion: 1, u: 0.333333, v: 0.666667, w: 0.500 },
        { el: "Se", ion: 1, u: 0.666667, v: 0.333333, w: 0.500 + 0.52 * dSlab / cLen }
      ],
      opticalEps: [[optParC, 0, 0], [0, optParC, 0], [0, 0, optPerpC]],
      staticEps:  [[dcParC,  0, 0], [0, dcParC,  0], [0, 0, dcPerpC]],
      piezoTensor,
      piezoStrainD,
      bornCharges: [
        { el: "Mo", ion: 1, tensor: [[-1.08, 0, 0], [0, -1.08, 0], [0, 0, -0.34]] },
        { el: "S",  ion: 1, tensor: [[ 0.52, 0, 0], [0,  0.52, 0], [0, 0,  0.19]] },
        { el: "Se", ion: 1, tensor: [[ 0.56, 0, 0], [0,  0.56, 0], [0, 0,  0.15]] }
      ]
    };
    const crys = typeof _ppExtractCrystalInfo === "function"
      ? _ppExtractCrystalInfo(null, polar)
      : { aLen, bLen: aLen, cLen, areaXY, vol, dOuterA: dSlab, formula: "SSeMo", atoms: polar.atoms };

    const tag = Ez === 0 ? "E=0.0 (Pristine)" : `E=${Ez > 0 ? "+" : ""}${Ez.toFixed(1)} V/Å`;
    return {
      id: `opt_demo_${Ez}`,
      name: `MoSSe_${tag}`,
      folderName: `MoSSe_Optics_Ez_${Ez >= 0 ? "+" : ""}${Ez.toFixed(1)}`,
      folderPath: `MoSSe_Optics_Sweep/Ez_${Ez >= 0 ? "+" : ""}${Ez.toFixed(1)}`,
      seed: "MoSSe_Optics",
      paramVal: Ez,
      paramSource: "EXTERNAL_EFIELD",
      enabled: true,
      filesLoaded: ["MoSSe_Optics.ome_bin", "MoSSe_Optics.bands", "MoSSe_Optics.castep", "MoSSe_Optics.cell", "MoSSe_Optics.param"],
      opticalTensor: null,
      opticalXcds: [],
      demoSpecGenerator: makeDemoSpecGen(Ez),
      polar,
      crys,
      metrics: null,
      isDemo: true
    };
  });

  S.paramName = "Electric field";
  S.paramUnit = "V/Å";
  S.emaxEv = 10.0;
  S.smearingEv = 0.12;
  S.scissorsEv = 0.0;
  S.dEffA = 6.50;
  S.use2dRenorm = true;
  S.activeCaseIdx = 4; // Pristine E = 0.0 V/Å
  _optSyncControlInputs();
  _optRecomputeAll();
  renderOptSweepAll();
  if (typeof showToast === "function") {
    showToast("Loaded 9-point Janus MoSSe Optical, Dielectric Anisotropy & Piezoelectric E-Field Demo (−0.8 to +0.8 V/Å)!", "success");
  }
}
window.loadOptSweepDemo = loadOptSweepDemo;

function clearOptSweepData() {
  const S = window.OPTICS_SWEEP_STATE;
  S.cases = [];
  S.activeCaseIdx = 0;
  S.sweepSummary = null;
  S.panelGeoms = [];
  renderOptSweepAll();
  if (typeof showToast === "function") showToast("Cleared all Optical & Dielectric Sweep cases.", "info");
}
window.clearOptSweepData = clearOptSweepData;

// ============================================================================
// 3. Controls, Sorting, Inline Edit & Drag-Reorder
// ============================================================================

function _optSyncControlInputs() {
  const S = window.OPTICS_SWEEP_STATE;
  const setV = (id, v) => {
    const el = document.getElementById(id);
    if (!el) return;
    if (el.type === "checkbox") el.checked = Boolean(v);
    else el.value = String(v);
  };
  setV("opt-qty-select", S.spectrumQty);
  setV("opt-pol-select", S.polMode);
  setV("opt-emax-input", S.emaxEv.toFixed(1));
  setV("opt-smear-input", S.smearingEv.toFixed(2));
  setV("opt-scissors-input", S.scissorsEv.toFixed(2));
  setV("opt-deff-input", S.dEffA.toFixed(2));
  setV("opt-fit-mode", S.fitMode);
  setV("opt-param-name", S.paramName);
  setV("opt-param-unit", S.paramUnit);
  setV("opt-use-2d-renorm", S.use2dRenorm);
  setV("opt-show-gap", S.showGapMarkers);
  setV("opt-show-labels", S.showLabels);
}

function resetOptSweepSettings() {
  const S = window.OPTICS_SWEEP_STATE;
  S.spectrumQty = "eps2";
  S.polMode = "inplane";
  S.emaxEv = 10.0;
  S.smearingEv = 0.12;
  S.scissorsEv = 0.0;
  S.dEffA = 6.50;
  S.use2dRenorm = true;
  S.fitMode = "linear";
  S.paramName = "Electric field";
  S.paramUnit = "V/Å";
  S.showGapMarkers = true;
  S.showLabels = false;
  S.zoom = 1.0;
  S.zoomTarget = "all";
  S.panelZooms = { A: 1.0, B: 1.0, C: 1.0, D: 1.0 };
  if (typeof PlotViewportEngine !== "undefined") PlotViewportEngine.reset("opt-main-canvas");
  _optSyncControlInputs();
  _optRecomputeAll();
  renderOptSweepAll();
}
window.resetOptSweepSettings = resetOptSweepSettings;

function onOptSweepControlChange() {
  const S = window.OPTICS_SWEEP_STATE;
  S.spectrumQty = document.getElementById("opt-qty-select")?.value || "eps2";
  S.polMode = document.getElementById("opt-pol-select")?.value || "inplane";
  const em = parseFloat(document.getElementById("opt-emax-input")?.value);
  if (Number.isFinite(em) && em >= 2.0) S.emaxEv = Math.min(30, em);
  const sm = parseFloat(document.getElementById("opt-smear-input")?.value);
  if (Number.isFinite(sm) && sm >= 0.02) S.smearingEv = Math.min(1.0, sm);
  const sc = parseFloat(document.getElementById("opt-scissors-input")?.value);
  if (Number.isFinite(sc)) S.scissorsEv = Math.max(-5, Math.min(5, sc));
  const de = parseFloat(document.getElementById("opt-deff-input")?.value);
  if (Number.isFinite(de) && de >= 0.5) S.dEffA = de;
  S.fitMode = document.getElementById("opt-fit-mode")?.value || "linear";
  S.use2dRenorm = !!document.getElementById("opt-use-2d-renorm")?.checked;
  S.showGapMarkers = !!document.getElementById("opt-show-gap")?.checked;
  S.showLabels = !!document.getElementById("opt-show-labels")?.checked;
  _optRecomputeAll();
  renderOptSweepAll();
}
window.onOptSweepControlChange = onOptSweepControlChange;

function onOptSweepParamMetaChange() {
  const S = window.OPTICS_SWEEP_STATE;
  S.paramName = (document.getElementById("opt-param-name")?.value || "Electric field").trim() || "Electric field";
  S.paramUnit = (document.getElementById("opt-param-unit")?.value || "").trim();
  _optRecomputeAll();
  renderOptSweepAll();
}
window.onOptSweepParamMetaChange = onOptSweepParamMetaChange;

function _optApplyAxisZoom(lo, hi, z, opts = {}) {
  if (typeof _polApplyAxisZoom === "function") return _polApplyAxisZoom(lo, hi, z, opts);
  const zoom = Number(z) || 1.0;
  if (Math.abs(zoom - 1.0) < 1e-3 || !Number.isFinite(lo) || !Number.isFinite(hi)) return [lo, hi];
  const mid = 0.5 * (lo + hi);
  const half = Math.max(1e-9, (0.5 * (hi - lo)) / zoom);
  let nLo = mid - half, nHi = mid + half;
  if (opts.minFloor !== undefined && nLo < opts.minFloor) {
    const shift = opts.minFloor - nLo;
    nLo = opts.minFloor;
    if (opts.preserveSpanOnClamp) nHi += shift;
  }
  return [nLo, Math.max(nLo + 1e-6, nHi)];
}

function _optClipPlotBox(ctx, g) {
  ctx.beginPath();
  ctx.rect(g.px + 0.5, g.py + 0.5, Math.max(1, g.pw - 1), Math.max(1, g.ph - 1));
  ctx.clip();
}

function _optActivePanelKeys() {
  return window.OPTICS_SWEEP_STATE.activeView === "active_suite" ? ["A", "B", "C", "D"] : ["A", "B"];
}

function syncOptSweepZoomUI() {
  const S = window.OPTICS_SWEEP_STATE;
  const pz = S.panelZooms || (S.panelZooms = { A: 1.0, B: 1.0, C: 1.0, D: 1.0 });
  const keys = _optActivePanelKeys();
  const valid = ["all", ...keys];
  if (!valid.includes(S.zoomTarget)) S.zoomTarget = "all";
  const t = S.zoomTarget;
  const val = t === "all"
    ? (keys.reduce((s, k) => s + (pz[k] || 1.0), 0) / keys.length)
    : (pz[t] || 1.0);
  S.zoom = val;
  const b = document.getElementById("opt-zoom-badge");
  if (b) b.textContent = `${Math.round(val * 100)}%`;
  const sel = document.getElementById("opt-zoom-target");
  if (sel) {
    const optsMap = {
      spectra_overlay: [["all", "All Panels"], ["A", "(a) Sweep Overlay"], ["B", "(b) In/Out Anisotropy"]],
      dielectric_gap:  [["all", "All Panels"], ["A", "(a) ε∥ & ε⊥ vs X"], ["B", "(b) Δε & Gap Eg"]],
      active_suite:    [["all", "All 4 Panels"], ["A", "(a) ε₁, ε₂"], ["B", "(b) Absorption α"], ["C", "(c) Index n & k"], ["D", "(d) R(%) & Loss"]],
      piezo_biref:     [["all", "All Panels"], ["A", "(a) Birefringence Δn"], ["B", "(b) Piezo / ε Bars"]]
    };
    const items = optsMap[S.activeView] || optsMap.spectra_overlay;
    const sig = items.map(x => `${x[0]}:${x[1]}`).join("|");
    if (sel.dataset.optSig !== sig) {
      sel.innerHTML = items.map(([v, lbl]) => `<option value="${v}">${lbl}</option>`).join("");
      sel.dataset.optSig = sig;
    }
    if (sel.value !== t) sel.value = t;
  }
}
window.syncOptSweepZoomUI = syncOptSweepZoomUI;

function setOptSweepZoomTarget(target) {
  const valid = ["all", ..._optActivePanelKeys()];
  window.OPTICS_SWEEP_STATE.zoomTarget = valid.includes(target) ? target : "all";
  syncOptSweepZoomUI();
}
window.setOptSweepZoomTarget = setOptSweepZoomTarget;

function setOptSweepView(view) {
  const S = window.OPTICS_SWEEP_STATE;
  S.activeView = view || "spectra_overlay";
  document.querySelectorAll("#opt-view-tab-bar .sv-view-tab-btn").forEach(btn => {
    btn.classList.toggle("active", btn.getAttribute("data-opt-view") === S.activeView);
  });
  syncOptSweepZoomUI();
  _optDrawMainCanvas();
}
window.setOptSweepView = setOptSweepView;

function stepOptSweepZoom(dir, explicitTarget = null) {
  const S = window.OPTICS_SWEEP_STATE;
  const pz = S.panelZooms || (S.panelZooms = { A: 1.0, B: 1.0, C: 1.0, D: 1.0 });
  const keys = _optActivePanelKeys();
  const t = explicitTarget || S.zoomTarget || "all";
  const f = dir > 0 ? 1.2 : (1 / 1.2);
  const targets = t === "all" ? keys : [t];
  targets.forEach(k => {
    pz[k] = Math.max(0.4, Math.min(5.0, Number(((pz[k] || 1.0) * f).toFixed(3))));
  });
  if (explicitTarget && explicitTarget !== "all") S.zoomTarget = explicitTarget;
  syncOptSweepZoomUI();
  _optDrawMainCanvas();
}
window.stepOptSweepZoom = stepOptSweepZoom;

function resetOptSweepZoom(targetOverride = null) {
  const S = window.OPTICS_SWEEP_STATE;
  const pz = S.panelZooms || (S.panelZooms = { A: 1.0, B: 1.0, C: 1.0, D: 1.0 });
  const keys = _optActivePanelKeys();
  const t = targetOverride || S.zoomTarget || "all";
  const targets = t === "all" ? ["A", "B", "C", "D"] : [t];
  targets.forEach(k => { pz[k] = 1.0; });
  syncOptSweepZoomUI();
  _optDrawMainCanvas();
}
window.resetOptSweepZoom = resetOptSweepZoom;

function selectOptSweepCaseIdx(idx) {
  const S = window.OPTICS_SWEEP_STATE;
  const i = parseInt(idx, 10);
  if (!Number.isFinite(i) || i < 0 || i >= S.cases.length) return;
  S.activeCaseIdx = i;
  renderOptSweepAll();
}
window.selectOptSweepCaseIdx = selectOptSweepCaseIdx;

function stepOptSweepCase(delta) {
  const S = window.OPTICS_SWEEP_STATE;
  if (!S.cases.length) return;
  S.activeCaseIdx = (S.activeCaseIdx + delta + S.cases.length) % S.cases.length;
  renderOptSweepAll();
}
window.stepOptSweepCase = stepOptSweepCase;

function _optApplySort(toggleIfSame = false, mode = null) {
  const S = window.OPTICS_SWEEP_STATE;
  if (mode) {
    if (toggleIfSame && S.sortMode === mode) S.sortAsc = !S.sortAsc;
    else { S.sortMode = mode; S.sortAsc = true; }
  }
  const activeObj = S.cases[S.activeCaseIdx] || null;
  const dir = S.sortAsc ? 1 : -1;
  if (S.sortMode === "param") {
    S.cases.sort((a, b) => (a.paramVal - b.paramVal) * dir || a.name.localeCompare(b.name, undefined, { numeric: true }));
  } else if (S.sortMode === "name") {
    S.cases.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }) * dir);
  }
  if (activeObj) {
    const ni = S.cases.indexOf(activeObj);
    if (ni >= 0) S.activeCaseIdx = ni;
  }
}

function sortOptSweepCases(mode) {
  _optApplySort(true, mode);
  _optRecomputeAll();
  renderOptSweepAll();
}
window.sortOptSweepCases = sortOptSweepCases;

function toggleOptSweepCase(idx, checked) {
  const S = window.OPTICS_SWEEP_STATE;
  if (!S.cases[idx]) return;
  S.cases[idx].enabled = Boolean(checked);
  _optRecomputeAll();
  renderOptSweepAll();
}
window.toggleOptSweepCase = toggleOptSweepCase;

function updateOptSweepCaseName(idx, val) {
  const S = window.OPTICS_SWEEP_STATE;
  if (!S.cases[idx]) return;
  const clean = String(val || "").trim();
  if (!clean) return;
  S.cases[idx].name = clean;
  renderOptSweepAll();
}
window.updateOptSweepCaseName = updateOptSweepCaseName;

function updateOptSweepCaseParam(idx, val) {
  const S = window.OPTICS_SWEEP_STATE;
  if (!S.cases[idx]) return;
  const num = parseFloat(val);
  if (!Number.isFinite(num)) return;
  S.cases[idx].paramVal = num;
  S.cases[idx].paramSource = "manual";
  if (S.sortMode === "param") _optApplySort(false);
  _optRecomputeAll();
  renderOptSweepAll();
}
window.updateOptSweepCaseParam = updateOptSweepCaseParam;

function removeOptSweepCase(idx) {
  const S = window.OPTICS_SWEEP_STATE;
  if (!S.cases[idx]) return;
  S.cases.splice(idx, 1);
  if (S.activeCaseIdx >= S.cases.length) S.activeCaseIdx = Math.max(0, S.cases.length - 1);
  _optRecomputeAll();
  renderOptSweepAll();
}
window.removeOptSweepCase = removeOptSweepCase;

function _optRowDragStart(ev, idx) {
  window.OPTICS_SWEEP_STATE.dragSrcIdx = idx;
  if (ev.dataTransfer) { ev.dataTransfer.effectAllowed = "move"; ev.dataTransfer.setData("text/plain", String(idx)); }
}
function _optRowDragOver(ev) { ev.preventDefault(); ev.currentTarget?.classList?.add("pd-row-drag-over"); }
function _optRowDragLeave(ev) { ev.currentTarget?.classList?.remove("pd-row-drag-over"); }
function _optRowDrop(ev, destIdx) {
  ev.preventDefault();
  ev.currentTarget?.classList?.remove("pd-row-drag-over");
  const S = window.OPTICS_SWEEP_STATE;
  const srcIdx = S.dragSrcIdx;
  if (srcIdx < 0 || srcIdx === destIdx || !S.cases[srcIdx] || !S.cases[destIdx]) return;
  const activeObj = S.cases[S.activeCaseIdx];
  const [moved] = S.cases.splice(srcIdx, 1);
  S.cases.splice(destIdx, 0, moved);
  S.sortMode = "manual";
  if (activeObj) S.activeCaseIdx = Math.max(0, S.cases.indexOf(activeObj));
  _optRecomputeAll();
  renderOptSweepAll();
}
function _optRowDragEnd() { window.OPTICS_SWEEP_STATE.dragSrcIdx = -1; }
window._optRowDragStart = _optRowDragStart;
window._optRowDragOver = _optRowDragOver;
window._optRowDragLeave = _optRowDragLeave;
window._optRowDrop = _optRowDrop;
window._optRowDragEnd = _optRowDragEnd;

// ============================================================================
// 4. High-DPI Interactive Publication Canvas Studio (4 Views)
// ============================================================================

function _optGetSpecSeries(specObj, qty) {
  if (!specObj) return null;
  const meta = _optQtyMeta(qty);
  const scale = meta.scale || 1.0;
  let arr = specObj.eps2;
  if (qty === "eps1") arr = specObj.eps1;
  else if (qty === "alpha") arr = specObj.alphaCm;
  else if (qty === "abs2d") arr = specObj.abs2dPct;
  else if (qty === "sigma2d") arr = specObj.sigma2dRatio;
  else if (qty === "n") arr = specObj.nArr;
  else if (qty === "k") arr = specObj.kArr;
  else if (qty === "reflectivity") arr = specObj.reflectivity;
  else if (qty === "loss") arr = specObj.loss;
  else if (qty === "sigma1") arr = specObj.sigma1;
  return scale === 1.0 ? arr : arr.map(v => v * scale);
}

function _optDrawMainCanvas() {
  const S = window.OPTICS_SWEEP_STATE;
  const canvas = document.getElementById("opt-main-canvas");
  if (!canvas) return;
  const st = _optGetPlotStyle();
  const isEmpty = !S.cases.length;

  if (isEmpty && typeof syncCanvasEmptyOverlay === "function") {
    syncCanvasEmptyOverlay(canvas, {
      icon: "🌈",
      title: "Optical Spectra, Dielectric &amp; Piezoelectric Studio",
      subtitle: "Compare directional optical spectra, dielectric anisotropy Δε, birefringence Δn, and piezoelectric moduli.",
      minHeight: 340
    });
    S.panelGeoms = [];
    return;
  }
  if (typeof syncCanvasEmptyOverlay === "function") syncCanvasEmptyOverlay(canvas, null);

  const parentW = canvas.parentElement && canvas.parentElement.clientWidth > 120
    ? (canvas.parentElement.clientWidth - 20)
    : 920;
  const baseW = Math.max(820, Math.min(1060, Math.floor(parentW)));
  const _getOptVp = (pk) => (typeof PlotViewportEngine !== "undefined" ? PlotViewportEngine.getViewport("opt-main-canvas", S.activeView || "spectra_overlay", pk) : { x0: 0, x1: 1, y0: 0, y1: 1 });
  const vpA = _getOptVp("A"), vpB = _getOptVp("B"), vpC = _getOptVp("C"), vpD = _getOptVp("D");
  const width = baseW;
  const height = S.activeView === "active_suite" ? 660 : 455;
  const dpr = typeof getCastepCanvasDpr === "function" ? getCastepCanvasDpr(width, height) : Math.min(window.devicePixelRatio || 1, 2);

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
  const activeCase = S.cases[S.activeCaseIdx] || S.cases[0];
  const enabledSorted = S.cases.filter(c => c.enabled && c.metrics).sort((a, b) => a.paramVal - b.paramVal);
  const sum = S.sweepSummary || {};
  const qMeta = _optQtyMeta(S.spectrumQty);
  const xUnitLbl = S.paramUnit ? `${S.paramName} (${S.paramUnit})` : S.paramName;
  const halfW = Math.floor(width * 0.5);
  const hwGrid = activeCase.metrics.hwGrid;
  const emax = hwGrid[hwGrid.length - 1];

  if (S.activeView === "spectra_overlay") {
    // PANEL (a): Multi-Case Spectrum Overlay across Electric Field / Parameter
    const specCases = enabledSorted.filter(c => c.metrics.activeSpec);
    let yMin = Infinity, yMax = -Infinity;
    specCases.forEach(c => {
      const arr = _optGetSpecSeries(c.metrics.activeSpec, S.spectrumQty);
      if (!arr) return;
      for (const v of arr) { if (v < yMin) yMin = v; if (v > yMax) yMax = v; }
    });
    if (!Number.isFinite(yMin) || !Number.isFinite(yMax)) { yMin = 0; yMax = 1; }
    const yPad = Math.max(0.15, (yMax - yMin) * 0.14);
    const yLo = S.spectrumQty === "eps1" ? (yMin - yPad) : Math.max(0, yMin - yPad * 0.25);
    const yHi = yMax + yPad;
    const polTag = S.polMode === "outplane" ? "E ∥ z (⊥)" : (S.polMode === "poly" ? "Polycryst." : "E ∥ xy (∥)");

    const gA = _optDrawBoxAxes(
      ctx, 74, 44, halfW - 96, height - 100,
      0, emax, yLo, yHi,
      "Photon Energy ħω (eV)", qMeta.yAxis,
      `(a) ${qMeta.sci} Sweep [${polTag}] (${specCases.length} case${specCases.length > 1 ? "s" : ""})`,
      st, { vp: vpA, xFloor: 0 }
    );

    ctx.save();
    _optClipPlotBox(ctx, gA);
    const optOverlayPts = [];
    const optOverlayObs = [];
    specCases.forEach((c, idx) => {
      const arr = _optGetSpecSeries(c.metrics.activeSpec, S.spectrumQty);
      if (!arr) return;
      const isAct = c === activeCase;
      const col = _optRampColor(idx, specCases.length);
      const poly = [];
      ctx.strokeStyle = col;
      ctx.lineWidth = isAct ? Math.max(2.4, st.lineWidth + 0.6) : Math.max(1.2, st.lineWidth * 0.8);
      ctx.globalAlpha = isAct ? 1.0 : 0.72;
      ctx.beginPath();
      for (let i = 0; i < hwGrid.length; i++) {
        const sx = gA.toX(hwGrid[i]), sy = gA.toY(arr[i]);
        if (i % 2 === 0 || i === hwGrid.length - 1) poly.push([sx, sy]);
        if (i === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
      }
      ctx.stroke();
      if (window.PlotLegendPlacer) PlotLegendPlacer.samplePolyline(poly, gA.px, gA.py, gA.pw, gA.ph, optOverlayPts, 10);

      if (S.showGapMarkers && isAct && Number.isFinite(c.metrics.egOptActive) && c.metrics.egOptActive > 0.1 && c.metrics.egOptActive < emax) {
        const gx = gA.toX(c.metrics.egOptActive);
        optOverlayObs.push({ x: gx - (gx > gA.px + gA.pw * 0.7 ? 96 : 2), y: gA.py + 8, w: 98, h: 24 });
        ctx.save();
        ctx.globalAlpha = 0.9;
        ctx.strokeStyle = "#b45309";
        ctx.lineWidth = 1.3;
        ctx.setLineDash([4, 3]);
        ctx.beginPath(); ctx.moveTo(gx, gA.py); ctx.lineTo(gx, gA.py + gA.ph); ctx.stroke();
        ctx.setLineDash([]);
        _optDrawPillLabel(ctx, `E_{g}^{opt} = ${c.metrics.egOptActive.toFixed(2)} eV`, gx, gA.py + 12, {
          font: `700 ${Math.max(10, st.legendSize - 0.5)}px ${st.fontFamily}`,
          fontPx: Math.max(10, st.legendSize - 0.5),
          color: "#92400e", border: "#fcd34d",
          align: gx > gA.px + gA.pw * 0.7 ? "right" : "left", valign: "top",
          minX: gA.px + 4, maxX: gA.px + gA.pw - 4
        });
        ctx.restore();
      }
    });
    ctx.globalAlpha = 1.0;
    ctx.restore();
    ctx.save();

    // Compact legend (auto-avoids spectrum curves & gap pill on zoom/pan!)
    if (specCases.length) {
      const pickIdx = specCases.length <= 6
        ? specCases.map((_, i) => i)
        : [0, Math.floor(specCases.length * 0.25), Math.floor(specCases.length * 0.5), Math.floor(specCases.length * 0.75), specCases.length - 1];
      const legPx = Math.max(9.5, st.legendSize - 1);
      ctx.font = `700 ${legPx}px ${st.fontFamily}`;
      const entries = pickIdx.map(i => ({
        col: _optRampColor(i, specCases.length),
        txt: `${_optFmtSciSigned(specCases[i].paramVal, 2)} ${S.paramUnit}`.trim(),
        isAct: specCases[i] === activeCase
      }));
      const bw = Math.min(gA.pw * 0.44, Math.max(...entries.map(e => ctx.measureText(e.txt).width)) + 28);
      const lH = legPx + 4.5;
      const bh = entries.length * lH + 8;
      const posOv = window.PlotLegendPlacer
        ? PlotLegendPlacer.findBestPos(gA.px, gA.py, gA.pw, gA.ph, bw, bh, optOverlayPts, { prefer: "tr", pad: 7, obstacles: optOverlayObs })
        : { x: gA.px + gA.pw - bw - 8, y: gA.py + 8 };
      const bx = posOv.x, by = posOv.y;
      ctx.fillStyle = "rgba(255,255,255,0.93)";
      ctx.strokeStyle = "#cbd5e1"; ctx.lineWidth = 1.0;
      ctx.fillRect(bx, by, bw, bh); ctx.strokeRect(bx, by, bw, bh);
      ctx.textAlign = "left"; ctx.textBaseline = "middle";
      entries.forEach((e, li) => {
        const yr = by + 4 + (li + 0.5) * lH;
        ctx.fillStyle = e.col;
        ctx.fillRect(bx + 7, yr - 2, 11, e.isAct ? 4.5 : 3);
        ctx.fillStyle = e.isAct ? "#0f172a" : "#475569";
        ctx.fillText(e.txt, bx + 22, yr);
      });
    }
    ctx.restore();
    S.panelGeoms.push({ id: "OPT_OVERLAY", ...gA, hwGrid, activeCase });

    // PANEL (b): Active Case In-Plane (E ∥ xy) vs Out-of-Plane (E ∥ z) Anisotropy Comparison
    const mAct = activeCase.metrics;
    const arrPar  = _optGetSpecSeries(mAct.dirPar, S.spectrumQty);
    const arrPerp = _optGetSpecSeries(mAct.dirPerp, S.spectrumQty);
    let yMinB = Infinity, yMaxB = -Infinity;
    [arrPar, arrPerp].forEach(arr => {
      if (!arr) return;
      for (const v of arr) { if (v < yMinB) yMinB = v; if (v > yMaxB) yMaxB = v; }
    });
    if (!Number.isFinite(yMinB)) { yMinB = 0; yMaxB = 1; }
    const yPadB = Math.max(0.15, (yMaxB - yMinB) * 0.16);
    const gB = _optDrawBoxAxes(
      ctx, halfW + 70, 44, width - halfW - 92, height - 100,
      0, emax, S.spectrumQty === "eps1" ? (yMinB - yPadB) : Math.max(0, yMinB - yPadB * 0.25), yMaxB + yPadB,
      "Photon Energy ħω (eV)", qMeta.yAxis,
      `(b) Directional Anisotropy: In-Plane (∥) vs Out-of-Plane (⊥)`,
      st, { vp: vpB, xFloor: 0 }
    );

    ctx.save();
    _optClipPlotBox(ctx, gB);
    if (arrPar && arrPerp) {
      // Soft anisotropy difference fill between ∥ and ⊥
      ctx.fillStyle = "rgba(79, 70, 229, 0.08)";
      ctx.beginPath();
      for (let i = 0; i < hwGrid.length; i++) {
        const sx = gB.toX(hwGrid[i]), sy = gB.toY(arrPar[i]);
        if (i === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
      }
      for (let i = hwGrid.length - 1; i >= 0; i--) {
        ctx.lineTo(gB.toX(hwGrid[i]), gB.toY(arrPerp[i]));
      }
      ctx.closePath();
      ctx.fill();
    }
    const anisoPtsB = [];
    const drawDirLine = (arr, col, dash) => {
      if (!arr) return;
      const poly = [];
      ctx.strokeStyle = col; ctx.lineWidth = Math.max(2.0, st.lineWidth + 0.2); ctx.setLineDash(dash);
      ctx.beginPath();
      for (let i = 0; i < hwGrid.length; i++) {
        const sx = gB.toX(hwGrid[i]), sy = gB.toY(arr[i]);
        if (i % 2 === 0 || i === hwGrid.length - 1) poly.push([sx, sy]);
        if (i === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
      }
      ctx.stroke(); ctx.setLineDash([]);
      if (window.PlotLegendPlacer) PlotLegendPlacer.samplePolyline(poly, gB.px, gB.py, gB.pw, gB.ph, anisoPtsB, 10);
    };
    drawDirLine(arrPar, "#4f46e5", []);
    drawDirLine(arrPerp, "#d97706", [6, 3]);
    ctx.restore();
    ctx.save();

    // Anisotropy Callout Box (auto-avoids ∥ & ⊥ curves on zoom/pan!)
    const anisoLines = [
      `In-Plane (E ∥ xy): ε_{∥} = ${_optFmtFixed(mAct.epsParActive, 2)}`,
      `Out-of-Plane (E ∥ z): ε_{⊥} = ${_optFmtFixed(mAct.epsPerpActive, 2)}`,
      `Δε = ${_optFmtSciSigned(mAct.deltaEps, 2)}  •  ε_{∥}/ε_{⊥} = ${_optFmtFixed(mAct.anisoRatio, 2)}×`
    ];
    const bPx = Math.max(10, st.legendSize - 0.5);
    ctx.font = `700 ${bPx}px ${st.fontFamily}`;
    const bwB = Math.min(gB.pw - 18, Math.max(...anisoLines.map(l => _optMeasureSci(ctx, l))) + 28);
    const lHB = bPx + 5;
    const bhB = anisoLines.length * lHB + 8;
    const posAn = window.PlotLegendPlacer
      ? PlotLegendPlacer.findBestPos(gB.px, gB.py, gB.pw, gB.ph, bwB, bhB, anisoPtsB, { prefer: "tr", pad: 7 })
      : { x: gB.px + gB.pw - bwB - 8, y: gB.py + 8 };
    const bxB = posAn.x, byB = posAn.y;
    ctx.fillStyle = "rgba(255,255,255,0.94)"; ctx.strokeStyle = "#cbd5e1"; ctx.lineWidth = 1.0;
    ctx.fillRect(bxB, byB, bwB, anisoLines.length * lHB + 8);
    ctx.strokeRect(bxB, byB, bwB, anisoLines.length * lHB + 8);
    ctx.textAlign = "left"; ctx.textBaseline = "middle";
    const colsB = ["#4f46e5", "#d97706", "#0f766e"];
    anisoLines.forEach((l, li) => {
      const yr = byB + 4 + (li + 0.5) * lHB;
      if (li < 2) {
        ctx.fillStyle = colsB[li];
        ctx.fillRect(bxB + 7, yr - 2, 11, 4);
      }
      ctx.fillStyle = li === 2 ? "#0f766e" : st.inkColor;
      _optDrawSci(ctx, l, bxB + (li < 2 ? 22 : 9), yr);
    });
    ctx.restore();
    S.panelGeoms.push({ id: "OPT_ANISO", ...gB, hwGrid, activeCase });

  } else if (S.activeView === "dielectric_gap") {
    // VIEW 2: Dielectric Response ε_∥(X), ε_⊥(X) & Anisotropy Δε(X) + Optical Gap E_g^opt(X)
    const xs = enabledSorted.map(c => c.paramVal);
    const xMin = xs.length ? Math.min(...xs) : -1;
    const xMax = xs.length ? Math.max(...xs) : 1;
    const xPad = Math.max(0.05, (xMax - xMin) * 0.12);
    const renTag = S.use2dRenorm ? "2D Slab" : "Cell";

    // PANEL (a): ε_∥(X) & ε_⊥(X)
    const eVals = [];
    enabledSorted.forEach(c => {
      if (Number.isFinite(c.metrics.epsParActive)) eVals.push(c.metrics.epsParActive);
      if (Number.isFinite(c.metrics.epsPerpActive)) eVals.push(c.metrics.epsPerpActive);
      if (Number.isFinite(c.metrics.eps0ParActive)) eVals.push(c.metrics.eps0ParActive);
    });
    const yLoA = eVals.length ? Math.max(0, Math.min(...eVals) - (Math.max(...eVals) - Math.min(...eVals)) * 0.22 - 0.5) : 0;
    const yHiA = eVals.length ? Math.max(...eVals) + (Math.max(...eVals) - Math.min(...eVals)) * 0.26 + 0.5 : 15;
    const gA = _optDrawBoxAxes(
      ctx, 74, 44, halfW - 96, height - 100,
      xMin - xPad, xMax + xPad, yLoA, yHiA,
      xUnitLbl, `Dielectric Constant ε (${renTag})`,
      `(a) In-Plane ε_{∥} & Out-of-Plane ε_{⊥} vs ${S.paramName}`,
      st, { zeroXLine: true, vp: vpA }
    );

    ctx.save();
    _optClipPlotBox(ctx, gA);
    const epsPtsA = [];
    const plotSeriesA = (getter, col, dash, marker) => {
      const pts = enabledSorted.map(c => ({ c, x: c.paramVal, y: getter(c) })).filter(p => Number.isFinite(p.y));
      if (!pts.length) return;
      const poly = [];
      ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = st.lineWidth; ctx.setLineDash(dash);
      ctx.beginPath();
      pts.forEach((p, i) => { const sx = gA.toX(p.x), sy = gA.toY(p.y); poly.push([sx, sy]); if (i === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy); });
      ctx.stroke(); ctx.setLineDash([]);
      if (window.PlotLegendPlacer) PlotLegendPlacer.samplePolyline(poly, gA.px, gA.py, gA.pw, gA.ph, epsPtsA, 9);
      pts.forEach(p => {
        const sx = gA.toX(p.x), sy = gA.toY(p.y);
        const isAct = p.c === activeCase;
        const isMet = Boolean(p.c.metrics?.isMetallic);
        ctx.fillStyle = isAct ? "#b45309" : (isMet ? "#fef2f2" : "#ffffff");
        ctx.strokeStyle = isAct ? "#78350f" : (isMet ? "#dc2626" : col);
        ctx.lineWidth = isAct ? 2.4 : 1.8;
        if (isMet) {
          ctx.beginPath();
          ctx.moveTo(sx, sy - 5.2); ctx.lineTo(sx + 5.2, sy); ctx.lineTo(sx, sy + 5.2); ctx.lineTo(sx - 5.2, sy);
          ctx.closePath(); ctx.fill(); ctx.stroke();
        } else if (marker === "sq") {
          ctx.fillRect(sx - 4, sy - 4, 8, 8); ctx.strokeRect(sx - 4, sy - 4, 8, 8);
        } else {
          ctx.beginPath(); ctx.arc(sx, sy, isAct ? 5.2 : 4.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        }
        if (S.showLabels) {
          _optDrawPillLabel(ctx, p.y.toFixed(2), sx, sy - 7, {
            font: `700 10px ${st.fontFamily}`, fontPx: 10, color: isMet ? "#dc2626" : col, align: "center", valign: "bottom",
            minX: gA.px + 4, maxX: gA.px + gA.pw - 4
          });
        }
      });
    };
    const drawTrendFitA = (fitObj, col) => {
      if (!fitObj || S.fitMode === "none" || !enabledSorted.length) return;
      ctx.save();
      ctx.globalAlpha = 0.72;
      ctx.strokeStyle = col;
      ctx.lineWidth = 1.45;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      const x0 = Math.min(...xs), x1 = Math.max(...xs);
      for (let i = 0; i <= 50; i++) {
        const xv = x0 + (x1 - x0) * (i / 50);
        const sx = gA.toX(xv), sy = gA.toY(fitObj.evalFn(xv));
        if (i === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
      }
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    };
    plotSeriesA(c => c.metrics.eps0ParActive, "#0f766e", [4, 3], "sq");
    plotSeriesA(c => c.metrics.epsParActive,  "#4f46e5", [], "circ");
    plotSeriesA(c => c.metrics.epsPerpActive, "#d97706", [], "sq");
    drawTrendFitA(sum.epsParFit, "#312e81");
    drawTrendFitA(sum.epsPerpFit, "#92400e");
    ctx.restore();
    ctx.save();

    // Legend + Tunability Box (auto-avoids curves!)
    const fitTagA = (S.fitMode !== "none" && sum.epsParFit) ? ` (R²=${sum.epsParFit.r2.toFixed(2)})` : "";
    const legA = [
      { col: "#4f46e5", txt: `ε_{∥}^{∞} (${renTag})${sum.tunabilityParPct != null ? `  [Δ=${sum.tunabilityParPct.toFixed(1)}%]` : ""}${fitTagA}` },
      { col: "#d97706", txt: `ε_{⊥}^{∞} (${renTag})${sum.tunabilityPerpPct != null ? `  [Δ=${sum.tunabilityPerpPct.toFixed(1)}%]` : ""}` }
    ];
    if (enabledSorted.some(c => Number.isFinite(c.metrics.eps0ParActive))) {
      legA.push({ col: "#0f766e", txt: `Static ε_{∥}^{0} = ε_{∞} + ε_{ion}` });
    }
    if (sum.nMetallic > 0) {
      legA.push({ col: "#dc2626", txt: `◇ Metallic Closure (${sum.nMetallic} pt${sum.nMetallic > 1 ? "s" : ""})` });
    }
    const pxA = Math.max(10, st.legendSize - 0.5);
    ctx.font = `700 ${pxA}px ${st.fontFamily}`;
    const bwA = Math.min(gA.pw - 18, Math.max(...legA.map(l => _optMeasureSci(ctx, l.txt))) + 28);
    const lhA = pxA + 5;
    const bhA = legA.length * lhA + 8;
    const posEps = window.PlotLegendPlacer
      ? PlotLegendPlacer.findBestPos(gA.px, gA.py, gA.pw, gA.ph, bwA, bhA, epsPtsA, { prefer: "tl", pad: 7 })
      : { x: gA.px + 8, y: gA.py + 8 };
    ctx.fillStyle = "rgba(255,255,255,0.94)"; ctx.strokeStyle = "#cbd5e1"; ctx.lineWidth = 1.0;
    ctx.fillRect(posEps.x, posEps.y, bwA, bhA);
    ctx.strokeRect(posEps.x, posEps.y, bwA, bhA);
    ctx.textAlign = "left"; ctx.textBaseline = "middle";
    legA.forEach((l, li) => {
      const yr = posEps.y + 4 + (li + 0.5) * lhA - 3;
      ctx.fillStyle = l.col; ctx.fillRect(posEps.x + 6, yr - 2, 11, 4);
      ctx.fillStyle = st.inkColor; _optDrawSci(ctx, l.txt, posEps.x + 21, yr);
    });
    ctx.restore();
    S.panelGeoms.push({ id: "OPT_EPS_SWEEP", ...gA, cases: enabledSorted });

    // PANEL (b): Dielectric Anisotropy Δε(X) (left axis) & Optical Band Gap E_g^opt(X) (right axis)
    const dEpsVals = enabledSorted.map(c => c.metrics.deltaEps).filter(Number.isFinite);
    const egVals = enabledSorted.map(c => c.metrics.egOptPar).filter(v => Number.isFinite(v) && v > 0.05);
    const yLoB = dEpsVals.length ? Math.min(...dEpsVals) - Math.max(0.2, (Math.max(...dEpsVals) - Math.min(...dEpsVals)) * 0.25) : 0;
    const yHiB = dEpsVals.length ? Math.max(...dEpsVals) + Math.max(0.2, (Math.max(...dEpsVals) - Math.min(...dEpsVals)) * 0.25) : 5;
    const hasEg = egVals.length >= 2;
    const gB = _optDrawBoxAxes(
      ctx, halfW + 70, 44, width - halfW - (hasEg ? 136 : 92), height - 100,
      xMin - xPad, xMax + xPad, yLoB, yHiB,
      xUnitLbl, `Dielectric Anisotropy Δε = ε_{∥} − ε_{⊥}`,
      hasEg ? `(b) Anisotropy Δε & Optical Gap E_{g}^{opt}` : `(b) Dielectric Anisotropy Δε(X)`,
      st, { zeroXLine: true, rightAxis: hasEg, vp: vpB }
    );

    ctx.save();
    _optClipPlotBox(ctx, gB);
    const gapPtsB = [];
    const polyDe = [];
    ctx.strokeStyle = "#7c3aed"; ctx.lineWidth = st.lineWidth;
    ctx.beginPath();
    let startedB = false;
    enabledSorted.forEach(c => {
      if (!Number.isFinite(c.metrics.deltaEps)) return;
      const sx = gB.toX(c.paramVal), sy = gB.toY(c.metrics.deltaEps);
      polyDe.push([sx, sy]);
      if (!startedB) { ctx.moveTo(sx, sy); startedB = true; } else ctx.lineTo(sx, sy);
    });
    ctx.stroke();
    if (window.PlotLegendPlacer) PlotLegendPlacer.samplePolyline(polyDe, gB.px, gB.py, gB.pw, gB.ph, gapPtsB, 9);
    enabledSorted.forEach(c => {
      if (!Number.isFinite(c.metrics.deltaEps)) return;
      const sx = gB.toX(c.paramVal), sy = gB.toY(c.metrics.deltaEps);
      const isAct = c === activeCase;
      ctx.fillStyle = isAct ? "#b45309" : "#7c3aed";
      ctx.beginPath(); ctx.arc(sx, sy, isAct ? 5.2 : 4.0, 0, Math.PI * 2); ctx.fill();
    });

    let optRightMeta = null;
    if (hasEg) {
      const eLo = Math.min(...egVals), eHi = Math.max(...egVals);
      const ePad = Math.max(0.05, (eHi - eLo) * 0.25);
      const [rLo, rHi] = (typeof PlotViewportEngine !== "undefined")
        ? PlotViewportEngine.applyRange(eLo - ePad, eHi + ePad, vpB, "y")
        : [eLo - ePad, eHi + ePad];
      const toYR = (v) => gB.py + gB.ph - ((v - rLo) / Math.max(1e-9, rHi - rLo)) * gB.ph;
      const polyEg = [];
      ctx.strokeStyle = "#dc2626"; ctx.lineWidth = Math.max(1.6, st.lineWidth * 0.95); ctx.setLineDash([6, 3]);
      ctx.beginPath();
      let stEg = false;
      enabledSorted.forEach(c => {
        if (!Number.isFinite(c.metrics.egOptPar) || c.metrics.egOptPar <= 0.05) return;
        const sx = gB.toX(c.paramVal), sy = toYR(c.metrics.egOptPar);
        polyEg.push([sx, sy]);
        if (!stEg) { ctx.moveTo(sx, sy); stEg = true; } else ctx.lineTo(sx, sy);
      });
      ctx.stroke(); ctx.setLineDash([]);
      if (window.PlotLegendPlacer) PlotLegendPlacer.samplePolyline(polyEg, gB.px, gB.py, gB.pw, gB.ph, gapPtsB, 9);
      if (S.fitMode !== "none" && sum.egFit && enabledSorted.length) {
        ctx.save();
        ctx.globalAlpha = 0.72;
        ctx.strokeStyle = "#991b1b";
        ctx.lineWidth = 1.4;
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        const x0 = Math.min(...xs), x1 = Math.max(...xs);
        for (let i = 0; i <= 50; i++) {
          const xv = x0 + (x1 - x0) * (i / 50);
          const sx = gB.toX(xv), sy = toYR(sum.egFit.evalFn(xv));
          if (i === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
        }
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }
      enabledSorted.forEach(c => {
        if (!Number.isFinite(c.metrics.egOptPar) || c.metrics.egOptPar <= 0.05) return;
        const sx = gB.toX(c.paramVal), sy = toYR(c.metrics.egOptPar);
        ctx.fillStyle = "#ffffff"; ctx.strokeStyle = c.metrics.isMetallic ? "#f59e0b" : "#dc2626"; ctx.lineWidth = 1.8;
        ctx.fillRect(sx - 3.5, sy - 3.5, 7, 7); ctx.strokeRect(sx - 3.5, sy - 3.5, 7, 7);
      });
      optRightMeta = { rLo, rHi, toYR };
    }
    ctx.restore();

    if (optRightMeta) {
      ctx.save();
      const legEg = [
        { col: "#7c3aed", dash: [], txt: "Anisotropy Δε (Left)" },
        { col: "#dc2626", dash: [5, 2], txt: "Optical Gap E_{g}^{opt} (Right)" }
      ];
      const egPx = Math.max(9.6, st.legendSize - 0.8);
      ctx.font = `700 ${egPx}px ${st.fontFamily}`;
      const bwE = Math.min(gB.pw - 16, Math.max(...legEg.map(l => _optMeasureSci(ctx, l.txt))) + 30);
      const rHE = egPx + 4.5;
      const bhE = legEg.length * rHE + 8;
      const posEg = window.PlotLegendPlacer
        ? PlotLegendPlacer.findBestPos(gB.px, gB.py, gB.pw, gB.ph, bwE, bhE, gapPtsB, { prefer: "tr", pad: 7 })
        : { x: gB.px + gB.pw - bwE - 7, y: gB.py + 7 };
      ctx.fillStyle = "rgba(255,255,255,0.94)"; ctx.strokeStyle = "#cbd5e1"; ctx.lineWidth = 0.9;
      ctx.fillRect(posEg.x, posEg.y, bwE, bhE); ctx.strokeRect(posEg.x, posEg.y, bwE, bhE);
      ctx.textAlign = "left"; ctx.textBaseline = "middle";
      legEg.forEach((l, li) => {
        const yr = posEg.y + 4 + (li + 0.5) * rHE;
        ctx.strokeStyle = l.col; ctx.lineWidth = 2.0; ctx.setLineDash(l.dash);
        ctx.beginPath(); ctx.moveTo(posEg.x + 7, yr); ctx.lineTo(posEg.x + 20, yr); ctx.stroke(); ctx.setLineDash([]);
        ctx.fillStyle = st.inkColor; _optDrawSci(ctx, l.txt, posEg.x + 25, yr);
      });
      ctx.restore();
    }

    if (optRightMeta) {
      const { rLo, rHi, toYR } = optRightMeta;
      ctx.save();
      const rTk = _optNiceTicks(rLo, rHi, 5);
      ctx.fillStyle = "#dc2626"; ctx.strokeStyle = "#dc2626";
      ctx.font = `${st.tickSize}px ${st.fontFamily}`; ctx.textAlign = "left"; ctx.textBaseline = "middle";
      for (const rv of rTk.ticks) {
        const gy = toYR(rv);
        if (gy < gB.py || gy > gB.py + gB.ph) continue;
        if (st.tickDir !== "none") { ctx.beginPath(); ctx.moveTo(gB.px + gB.pw, gy); ctx.lineTo(gB.px + gB.pw - 5, gy); ctx.stroke(); }
        ctx.fillText(_optFmtTick(rv, rTk.step), gB.px + gB.pw + 6, gy);
      }
      ctx.save();
      ctx.translate(gB.px + gB.pw + 48, gB.py + gB.ph * 0.5);
      ctx.rotate(Math.PI / 2);
      ctx.font = `${st.boldAxes ? "700 " : ""}${st.axisLabelSize}px ${st.fontFamily}`;
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      _optDrawSci(ctx, "Optical Gap E_{g}^{opt} (eV)", 0, 0);
      ctx.restore();
      ctx.restore();
    }
    S.panelGeoms.push({ id: "OPT_ANISO_EG", ...gB, cases: enabledSorted });

  } else if (S.activeView === "active_suite") {
    // VIEW 3: 4-Panel Single-Case Publication Suite (ε1/ε2, α(ω), n/k, R/L comparing ∥ vs ⊥)
    const mAct = activeCase.metrics;
    const halfH = Math.floor(height * 0.5);
    const drawMiniPanel = (ox, oy, pwTot, phTot, title, yLabel, seriesDefs, panelId, panelVp = null) => {
      let yMin = Infinity, yMax = -Infinity;
      seriesDefs.forEach(sd => {
        if (!sd.arr) return;
        for (const v of sd.arr) { if (v < yMin) yMin = v; if (v > yMax) yMax = v; }
      });
      if (!Number.isFinite(yMin)) { yMin = 0; yMax = 1; }
      const yPad = Math.max(0.1, (yMax - yMin) * 0.16);
      const g = _optDrawBoxAxes(
        ctx, ox + 72, oy + 38, pwTot - 92, phTot - 86,
        0, emax, yMin < 0 ? (yMin - yPad) : Math.max(0, yMin - yPad * 0.2), yMax + yPad,
        "Photon Energy ħω (eV)", yLabel, title, st, { vp: panelVp, xFloor: 0 }
      );
      ctx.save();
      _optClipPlotBox(ctx, g);
      const miniPts = [];
      seriesDefs.forEach(sd => {
        if (!sd.arr) return;
        const poly = [];
        ctx.strokeStyle = sd.col; ctx.lineWidth = Math.max(1.5, st.lineWidth * (sd.bold ? 1.05 : 0.85));
        ctx.setLineDash(sd.dash || []);
        ctx.beginPath();
        for (let i = 0; i < hwGrid.length; i++) {
          const sx = g.toX(hwGrid[i]), sy = g.toY(sd.arr[i]);
          if (i % 2 === 0 || i === hwGrid.length - 1) poly.push([sx, sy]);
          if (i === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
        }
        ctx.stroke(); ctx.setLineDash([]);
        if (window.PlotLegendPlacer) PlotLegendPlacer.samplePolyline(poly, g.px, g.py, g.pw, g.ph, miniPts, 9);
      });
      ctx.restore();
      ctx.save();
      // Auto-placing collision-free legend (flows into open whitespace on every zoom/pan!)
      const legPx = Math.max(9.5, st.legendSize - 1);
      ctx.font = `700 ${legPx}px ${st.fontFamily}`;
      const bw = Math.min(g.pw - 14, Math.max(...seriesDefs.map(sd => _optMeasureSci(ctx, sd.name))) + 26);
      const lH = legPx + 4;
      const bh = seriesDefs.length * lH + 6;
      const posM = window.PlotLegendPlacer
        ? PlotLegendPlacer.findBestPos(g.px, g.py, g.pw, g.ph, bw, bh, miniPts, { prefer: "tr", pad: 6 })
        : { x: g.px + g.pw - bw - 6, y: g.py + 6 };
      const bx = posM.x, by = posM.y;
      ctx.fillStyle = "rgba(255,255,255,0.94)"; ctx.strokeStyle = "#cbd5e1"; ctx.lineWidth = 0.9;
      ctx.fillRect(bx, by, bw, bh); ctx.strokeRect(bx, by, bw, bh);
      ctx.textAlign = "left"; ctx.textBaseline = "middle";
      seriesDefs.forEach((sd, li) => {
        const yr = by + 3 + (li + 0.5) * lH;
        ctx.fillStyle = sd.col; ctx.fillRect(bx + 6, yr - 2, 10, 3.5);
        ctx.fillStyle = st.inkColor; _optDrawSci(ctx, sd.name, bx + 20, yr);
      });
      ctx.restore();
      S.panelGeoms.push({ id: panelId, ...g, hwGrid, activeCase });
    };

    const sPar = mAct.dirPar, sPerp = mAct.dirPerp;
    drawMiniPanel(0, 0, halfW, halfH, `(a) Dielectric Function ε_{1}, ε_{2}`, "Dielectric Function ε", [
      { name: "ε_{1} (∥)", arr: sPar?.eps1,  col: "#2563eb", bold: true },
      { name: "ε_{2} (∥)", arr: sPar?.eps2,  col: "#dc2626", bold: true },
      { name: "ε_{1} (⊥)", arr: sPerp?.eps1, col: "#0284c7", dash: [5, 3] },
      { name: "ε_{2} (⊥)", arr: sPerp?.eps2, col: "#d97706", dash: [5, 3] }
    ], "SUITE_EPS", vpA);
    drawMiniPanel(halfW, 0, width - halfW, halfH, `(b) Absorption α(ω) [E_{g} = ${_optFmtFixed(mAct.egOptPar, 2)} eV]`, "Absorption α (10^{4} cm^{-1})", [
      { name: "α_{∥}(ω)", arr: sPar?.alphaCm?.map(v => v * 1e-4),  col: "#4f46e5", bold: true },
      { name: "α_{⊥}(ω)", arr: sPerp?.alphaCm?.map(v => v * 1e-4), col: "#d97706", dash: [5, 3] }
    ], "SUITE_ABS", vpB);
    drawMiniPanel(0, halfH, halfW, height - halfH, `(c) Refractive Index n & Extinction k`, "n(ω), k(ω)", [
      { name: "n_{∥}", arr: sPar?.nArr,  col: "#059669", bold: true },
      { name: "k_{∥}", arr: sPar?.kArr,  col: "#7c3aed", bold: true },
      { name: "n_{⊥}", arr: sPerp?.nArr, col: "#0d9488", dash: [5, 3] },
      { name: "k_{⊥}", arr: sPerp?.kArr, col: "#db2777", dash: [5, 3] }
    ], "SUITE_NK", vpC);
    drawMiniPanel(halfW, halfH, width - halfW, height - halfH, `(d) Reflectivity R(%) & Loss Function L`, "R (%)  /  L×100", [
      { name: "R_{∥} (%)", arr: sPar?.reflectivity?.map(v => v * 100),  col: "#b45309", bold: true },
      { name: "R_{⊥} (%)", arr: sPerp?.reflectivity?.map(v => v * 100), col: "#64748b", dash: [5, 3] },
      { name: "L_{∥}×100", arr: sPar?.loss?.map(v => v * 100),          col: "#0284c7", dash: [3, 2] }
    ], "SUITE_RL", vpD);

  } else {
    // VIEW 4: Optical Birefringence Δn(ω) & Piezoelectric / Dielectric Tensor Moduli
    // PANEL (a): Birefringence Δn(ω) = n_∥(ω) − n_⊥(ω) across cases
    const bCases = enabledSorted.filter(c => c.metrics.birefArr);
    let yMinA = Infinity, yMaxA = -Infinity;
    bCases.forEach(c => { for (const v of c.metrics.birefArr) { if (v < yMinA) yMinA = v; if (v > yMaxA) yMaxA = v; } });
    if (!Number.isFinite(yMinA)) { yMinA = -0.5; yMaxA = 0.5; }
    const yPadA = Math.max(0.08, (yMaxA - yMinA) * 0.16);
    const gA = _optDrawBoxAxes(
      ctx, 74, 44, halfW - 96, height - 100,
      0, emax, yMinA - yPadA, yMaxA + yPadA,
      "Photon Energy ħω (eV)", "Optical Birefringence Δn = n_{∥} − n_{⊥}",
      `(a) Optical Birefringence Δn(ω) Across ${S.paramName}`,
      st, { vp: vpA, xFloor: 0 }
    );
    ctx.save();
    _optClipPlotBox(ctx, gA);
    const birefPts = [];
    const birefObs = [];
    // 550 nm visible reference vertical line (2.254 eV)
    if (2.254 < emax) {
      const gxVis = gA.toX(2.254);
      birefObs.push({ x: gxVis - 2, y: gA.py + 8, w: 108, h: 22 });
      ctx.strokeStyle = "#059669"; ctx.lineWidth = 1.2; ctx.setLineDash([4, 3]);
      ctx.beginPath(); ctx.moveTo(gxVis, gA.py); ctx.lineTo(gxVis, gA.py + gA.ph); ctx.stroke();
      ctx.setLineDash([]);
      _optDrawPillLabel(ctx, "550 nm (2.25 eV)", gxVis, gA.py + 12, {
        font: `700 10px ${st.fontFamily}`, fontPx: 10, color: "#065f46", border: "#6ee7b7",
        align: "left", valign: "top", minX: gA.px + 4, maxX: gA.px + gA.pw - 4
      });
    }
    bCases.forEach((c, idx) => {
      const arr = c.metrics.birefArr;
      const isAct = c === activeCase;
      const poly = [];
      ctx.strokeStyle = _optRampColor(idx, bCases.length);
      ctx.lineWidth = isAct ? Math.max(2.3, st.lineWidth + 0.5) : Math.max(1.2, st.lineWidth * 0.78);
      ctx.globalAlpha = isAct ? 1.0 : 0.7;
      ctx.beginPath();
      for (let i = 0; i < hwGrid.length; i++) {
        const sx = gA.toX(hwGrid[i]), sy = gA.toY(arr[i]);
        if (i % 2 === 0 || i === hwGrid.length - 1) poly.push([sx, sy]);
        if (i === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
      }
      ctx.stroke();
      if (window.PlotLegendPlacer) PlotLegendPlacer.samplePolyline(poly, gA.px, gA.py, gA.pw, gA.ph, birefPts, 10);
    });
    ctx.globalAlpha = 1.0;
    ctx.restore();
    if (bCases.length) {
      ctx.save();
      const pickIdx = bCases.length <= 6
        ? bCases.map((_, i) => i)
        : [0, Math.floor(bCases.length * 0.25), Math.floor(bCases.length * 0.5), Math.floor(bCases.length * 0.75), bCases.length - 1];
      const legPx = Math.max(9.5, st.legendSize - 1);
      ctx.font = `700 ${legPx}px ${st.fontFamily}`;
      const entries = pickIdx.map(i => ({
        col: _optRampColor(i, bCases.length),
        txt: `${_optFmtSciSigned(bCases[i].paramVal, 2)} ${S.paramUnit}`.trim(),
        isAct: bCases[i] === activeCase
      }));
      const bw = Math.min(gA.pw * 0.44, Math.max(...entries.map(e => ctx.measureText(e.txt).width)) + 28);
      const lH = legPx + 4.5;
      const bh = entries.length * lH + 8;
      const posBr = window.PlotLegendPlacer
        ? PlotLegendPlacer.findBestPos(gA.px, gA.py, gA.pw, gA.ph, bw, bh, birefPts, { prefer: "tr", pad: 7, obstacles: birefObs })
        : { x: gA.px + gA.pw - bw - 8, y: gA.py + 8 };
      ctx.fillStyle = "rgba(255,255,255,0.93)"; ctx.strokeStyle = "#cbd5e1"; ctx.lineWidth = 0.95;
      ctx.fillRect(posBr.x, posBr.y, bw, bh); ctx.strokeRect(posBr.x, posBr.y, bw, bh);
      ctx.textAlign = "left"; ctx.textBaseline = "middle";
      entries.forEach((e, li) => {
        const yr = posBr.y + 4 + (li + 0.5) * lH;
        ctx.fillStyle = e.col; ctx.fillRect(posBr.x + 7, yr - 2, 11, e.isAct ? 4.5 : 3);
        ctx.fillStyle = e.isAct ? "#0f172a" : "#475569";
        ctx.fillText(e.txt, posBr.x + 22, yr);
      });
      ctx.restore();
    }
    S.panelGeoms.push({ id: "OPT_BIREF", ...gA, hwGrid, activeCase });

    // PANEL (b): Piezoelectric Moduli (d_ij / e_ij^2D) OR Dielectric Tensor Breakdown Bars
    const mAct = activeCase.metrics;
    const pz = mAct.piezoSummary;
    const bars = [];
    let panelTitleB = "(b) Dielectric Tensor Breakdown (Electronic vs Static)";
    let yLblB = "Dielectric Constant ε";
    if (pz) {
      panelTitleB = `(b) Piezoelectric Tensor Moduli (e_{ij}^{2D} & d_{ij})`;
      yLblB = "Piezoelectric Modulus (pC/N or 10^{-10} C/m)";
      if (Number.isFinite(pz.e11_2d)) bars.push({ lbl: "e_{11}^{2D}", val: pz.e11_2d, unit: "×10⁻¹⁰C/m", col: "#4f46e5" });
      if (Number.isFinite(pz.d11_pCN)) bars.push({ lbl: "d_{11}", val: pz.d11_pCN, unit: "pC/N", col: "#059669" });
      if (Number.isFinite(pz.e31_2d)) bars.push({ lbl: "e_{31}^{2D}", val: pz.e31_2d, unit: "×10⁻¹⁰C/m", col: "#0284c7" });
      if (Number.isFinite(pz.d31_pCN)) bars.push({ lbl: "d_{31}", val: pz.d31_pCN, unit: "pC/N", col: "#d97706" });
      if (Number.isFinite(pz.d33_pCN)) bars.push({ lbl: "d_{33}", val: pz.d33_pCN, unit: "pC/N", col: "#7c3aed" });
    } else {
      bars.push(
        { lbl: "ε_{∥}^{∞}", val: Number.isFinite(mAct.epsParActive) ? mAct.epsParActive : 0, unit: "", col: "#4f46e5" },
        { lbl: "ε_{⊥}^{∞}", val: Number.isFinite(mAct.epsPerpActive) ? mAct.epsPerpActive : 0, unit: "", col: "#d97706" }
      );
      if (Number.isFinite(mAct.eps0ParActive)) bars.push({ lbl: "ε_{∥}^{0}", val: mAct.eps0ParActive, unit: "", col: "#059669" });
      if (Number.isFinite(mAct.eps0PerpActive)) bars.push({ lbl: "ε_{⊥}^{0}", val: mAct.eps0PerpActive, unit: "", col: "#0284c7" });
      if (Number.isFinite(mAct.deltaEps)) bars.push({ lbl: "Δε", val: mAct.deltaEps, unit: "", col: "#7c3aed" });
    }
    const bVals = bars.map(b => b.val).concat([0]);
    const bLo = Math.min(...bVals), bHi = Math.max(...bVals);
    const bPad = Math.max(0.2, (bHi - bLo) * 0.30);
    const gB = _optDrawBoxAxes(
      ctx, halfW + 70, 44, width - halfW - 92, height - 100,
      -0.6, Math.max(0.6, bars.length - 0.4), bLo - bPad, bHi + bPad,
      `Symmetry: ${mAct.symmetry.shortTag} (${mAct.symmetry.pointGroup}) • Piezo: ${mAct.symmetry.isPiezoAllowed ? "Allowed" : "Forbidden"}`,
      yLblB, panelTitleB, st, { hideXTicks: true, vp: vpB, zoomX: false }
    );
    const y0B = gB.toY(0);
    const bPills = [];
    ctx.save();
    _optClipPlotBox(ctx, gB);
    bars.forEach((b, i) => {
      const cx = gB.toX(i), yv = gB.toY(b.val);
      const bh = Math.max(3, Math.abs(yv - y0B));
      const top = b.val >= 0 ? (y0B - bh) : y0B;
      ctx.fillStyle = b.col; ctx.globalAlpha = 0.88;
      ctx.fillRect(cx - 20, top, 40, bh);
      ctx.globalAlpha = 1;
      ctx.strokeStyle = "#0f172a"; ctx.lineWidth = 0.9;
      ctx.strokeRect(cx - 20, top, 40, bh);
      const dec = Math.abs(b.val) < 0.2 ? 3 : 2;
      bPills.push({
        text: `${_optFmtSciSigned(b.val, dec)}`,
        x: cx, y: b.val >= 0 ? (top - 5) : (top + bh + 5),
        valign: b.val >= 0 ? "bottom" : "top", color: "#0f172a"
      });
    });
    bPills.forEach(p => {
      _optDrawPillLabel(ctx, p.text, p.x, p.y, {
        font: `700 ${Math.max(10.5, st.legendSize)}px ${st.fontFamily}`,
        fontPx: Math.max(10.5, st.legendSize),
        color: p.color, border: "rgba(148,163,184,0.45)",
        align: "center", valign: p.valign, minX: gB.px + 4, maxX: gB.px + gB.pw - 4
      });
    });
    ctx.restore();
    bars.forEach((b, i) => {
      const cx = gB.toX(i);
      ctx.fillStyle = st.inkColor;
      ctx.font = `700 ${Math.max(10.5, st.legendSize)}px ${st.fontFamily}`;
      ctx.textAlign = "center"; ctx.textBaseline = "top";
      _optDrawSci(ctx, b.lbl, cx, gB.py + gB.ph + 7);
    });
    S.panelGeoms.push({ id: "OPT_PIEZO_BARS", ...gB });
  }

  // Build dedicated per-sub-plot exact TSV tables & bounding rects for EVERY view (Panel a/b/c/d separately!)
  const fOpt = (v, d = 5) => Number.isFinite(v) ? Number(v.toFixed(d)) : "";
  const xColHdr = S.paramUnit ? `${S.paramName} (${S.paramUnit})` : S.paramName;
  const fTag = activeCase.crys.formula || "Material";
  const subRects = [];

  if (S.activeView === "spectra_overlay") {
    const specCases = enabledSorted.filter(c => c.metrics.activeSpec);
    const mAct = activeCase.metrics;
    const arrPar = _optGetSpecSeries(mAct.dirPar, S.spectrumQty);
    const arrPerp = _optGetSpecSeries(mAct.dirPerp, S.spectrumQty);
    const uSfx = qMeta.unit ? ` (${qMeta.unit})` : "";
    subRects.push(
      {
        key: "opt_spectra_overlay",
        label: `(a) ${qMeta.label} Sweep Overlay`,
        x: 0, y: 0, w: halfW, h: height,
        pngName: `${fTag}_${S.spectrumQty}_Sweep_Overlay.png`,
        buildExactTable: () => {
          const allSeries = specCases.map(c => _optGetSpecSeries(c.metrics.activeSpec, S.spectrumQty));
          return {
            title: `${qMeta.label} Sweep Overlay`,
            headers: ["Photon_Energy (eV)", ...specCases.map(c => `${c.name}${uSfx}`)],
            rows: hwGrid.map((w, i) => [fOpt(w, 4), ...allSeries.map(arr => arr ? fOpt(arr[i], 5) : "")])
          };
        }
      },
      {
        key: "opt_dir_aniso",
        label: `(b) In-Plane (∥) vs Out-of-Plane (⊥) ${qMeta.label}`,
        x: halfW, y: 0, w: width - halfW, h: height,
        pngName: `${fTag}_${S.spectrumQty}_Anisotropy.png`,
        buildExactTable: () => ({
          title: `Directional ${qMeta.label} (${activeCase.name})`,
          headers: ["Photon_Energy (eV)", `InPlane_par${uSfx}`, `OutOfPlane_perp${uSfx}`, `Diff_par_minus_perp${uSfx}`],
          rows: hwGrid.map((w, i) => [
            fOpt(w, 4),
            arrPar ? fOpt(arrPar[i], 5) : "",
            arrPerp ? fOpt(arrPerp[i], 5) : "",
            (arrPar && arrPerp) ? fOpt(arrPar[i] - arrPerp[i], 5) : ""
          ])
        })
      }
    );
  } else if (S.activeView === "dielectric_gap") {
    const renTag = S.use2dRenorm ? "2D_Slab" : "Cell";
    const hasStatic = enabledSorted.some(c => Number.isFinite(c.metrics.eps0ParActive));
    const hasEg = enabledSorted.filter(c => Number.isFinite(c.metrics.egOptPar) && c.metrics.egOptPar > 0.05).length >= 2;
    subRects.push(
      {
        key: "opt_eps_vs_x",
        label: `(a) In-Plane ε_∥ & Out-of-Plane ε_⊥ vs ${S.paramName}`,
        x: 0, y: 0, w: halfW, h: height,
        pngName: `${fTag}_Dielectric_vs_X.png`,
        buildExactTable: () => {
          const headers = [xColHdr, `eps_par_inf_${renTag}`, `eps_perp_inf_${renTag}`];
          if (hasStatic) headers.push(`eps_par_static0_${renTag}`);
          return {
            title: `Dielectric Constants (${renTag}) vs ${S.paramName}`,
            headers,
            rows: enabledSorted.map(c => {
              const r = [fOpt(c.paramVal, 6), fOpt(c.metrics.epsParActive, 4), fOpt(c.metrics.epsPerpActive, 4)];
              if (hasStatic) r.push(fOpt(c.metrics.eps0ParActive, 4));
              return r;
            })
          };
        }
      },
      {
        key: "opt_aniso_eg_vs_x",
        label: hasEg ? "(b) Dielectric Anisotropy Δε & Optical Gap E_g^opt" : "(b) Dielectric Anisotropy Δε(X)",
        x: halfW, y: 0, w: width - halfW, h: height,
        pngName: `${fTag}_Anisotropy_Gap_vs_X.png`,
        buildExactTable: () => {
          const headers = hasEg ? [xColHdr, "Delta_eps (par-perp)", "Optical_Gap_Eg_par (eV)"] : [xColHdr, "Delta_eps (par-perp)"];
          return {
            title: hasEg ? "Dielectric Anisotropy Δε & Optical Gap E_g^opt" : "Dielectric Anisotropy Δε(X)",
            headers,
            rows: enabledSorted.map(c => hasEg
              ? [fOpt(c.paramVal, 6), fOpt(c.metrics.deltaEps, 4), fOpt(c.metrics.egOptPar, 4)]
              : [fOpt(c.paramVal, 6), fOpt(c.metrics.deltaEps, 4)]
            )
          };
        }
      }
    );
  } else if (S.activeView === "active_suite") {
    const mAct = activeCase.metrics;
    const sPar = mAct.dirPar, sPerp = mAct.dirPerp;
    const halfH = Math.floor(height * 0.5);
    subRects.push(
      {
        key: "opt_suite_eps", label: "(a) Dielectric Function ε₁(ω), ε₂(ω)",
        x: 0, y: 0, w: halfW, h: halfH, pngName: `${fTag}_Dielectric_eps1_eps2.png`,
        buildExactTable: () => ({
          title: `Dielectric Function ε1, ε2 (${activeCase.name})`,
          headers: ["Photon_Energy (eV)", "eps1_par", "eps2_par", "eps1_perp", "eps2_perp"],
          rows: hwGrid.map((w, i) => [fOpt(w, 4), fOpt(sPar?.eps1[i], 5), fOpt(sPar?.eps2[i], 5), fOpt(sPerp?.eps1[i], 5), fOpt(sPerp?.eps2[i], 5)])
        })
      },
      {
        key: "opt_suite_abs", label: "(b) Optical Absorption α(ω)",
        x: halfW, y: 0, w: width - halfW, h: halfH, pngName: `${fTag}_Absorption_alpha.png`,
        buildExactTable: () => ({
          title: `Optical Absorption α(ω) (${activeCase.name})`,
          headers: ["Photon_Energy (eV)", "alpha_par (1e4 cm^-1)", "alpha_perp (1e4 cm^-1)"],
          rows: hwGrid.map((w, i) => [fOpt(w, 4), sPar ? fOpt(sPar.alphaCm[i] * 1e-4, 5) : "", sPerp ? fOpt(sPerp.alphaCm[i] * 1e-4, 5) : ""])
        })
      },
      {
        key: "opt_suite_nk", label: "(c) Refractive Index n(ω) & Extinction k(ω)",
        x: 0, y: halfH, w: halfW, h: height - halfH, pngName: `${fTag}_Refractive_n_k.png`,
        buildExactTable: () => ({
          title: `Refractive Index n & Extinction k (${activeCase.name})`,
          headers: ["Photon_Energy (eV)", "n_par", "k_par", "n_perp", "k_perp"],
          rows: hwGrid.map((w, i) => [fOpt(w, 4), fOpt(sPar?.nArr[i], 5), fOpt(sPar?.kArr[i], 5), fOpt(sPerp?.nArr[i], 5), fOpt(sPerp?.kArr[i], 5)])
        })
      },
      {
        key: "opt_suite_rl", label: "(d) Reflectivity R(%) & Loss Function L(ω)",
        x: halfW, y: halfH, w: width - halfW, h: height - halfH, pngName: `${fTag}_Reflectivity_Loss.png`,
        buildExactTable: () => ({
          title: `Reflectivity R(%) & Loss Function L (${activeCase.name})`,
          headers: ["Photon_Energy (eV)", "R_par (%)", "R_perp (%)", "Loss_par_x100"],
          rows: hwGrid.map((w, i) => [fOpt(w, 4), sPar ? fOpt(sPar.reflectivity[i] * 100, 4) : "", sPerp ? fOpt(sPerp.reflectivity[i] * 100, 4) : "", sPar ? fOpt(sPar.loss[i] * 100, 5) : ""])
        })
      }
    );
  } else {
    // View: piezo_biref
    const bCases = enabledSorted.filter(c => c.metrics.birefArr);
    const mAct = activeCase.metrics;
    const pz = mAct.piezoSummary;
    subRects.push(
      {
        key: "opt_biref_overlay",
        label: `(a) Optical Birefringence Δn(ω) Across ${S.paramName}`,
        x: 0, y: 0, w: halfW, h: height,
        pngName: `${fTag}_Birefringence_dn.png`,
        buildExactTable: () => ({
          title: `Optical Birefringence Δn(ω) Sweep`,
          headers: ["Photon_Energy (eV)", ...bCases.map(c => `Delta_n_${c.name}`)],
          rows: hwGrid.map((w, i) => [fOpt(w, 4), ...bCases.map(c => fOpt(c.metrics.birefArr[i], 5))])
        })
      },
      {
        key: "opt_piezo_bars",
        label: pz ? "(b) Piezoelectric Tensor Moduli (e_ij^2D & d_ij)" : "(b) Dielectric Tensor Breakdown",
        x: halfW, y: 0, w: width - halfW, h: height,
        pngName: pz ? `${fTag}_Piezoelectric_Moduli.png` : `${fTag}_Dielectric_Tensor_Bars.png`,
        buildExactTable: () => {
          if (pz) {
            const rows = [];
            if (Number.isFinite(pz.e11_2d)) rows.push(["e_11^2D", fOpt(pz.e11_2d, 4), "10^-10 C/m"]);
            if (Number.isFinite(pz.d11_pCN)) rows.push(["d_11", fOpt(pz.d11_pCN, 4), "pC/N (pm/V)"]);
            if (Number.isFinite(pz.e31_2d)) rows.push(["e_31^2D", fOpt(pz.e31_2d, 4), "10^-10 C/m"]);
            if (Number.isFinite(pz.d31_pCN)) rows.push(["d_31", fOpt(pz.d31_pCN, 4), "pC/N (pm/V)"]);
            if (Number.isFinite(pz.d33_pCN)) rows.push(["d_33", fOpt(pz.d33_pCN, 4), "pC/N (pm/V)"]);
            return { title: `Piezoelectric Tensor Moduli (${activeCase.name})`, headers: ["Modulus", "Value", "Units"], rows };
          }
          const rows = [
            ["eps_par_inf", fOpt(mAct.epsParActive, 4), ""],
            ["eps_perp_inf", fOpt(mAct.epsPerpActive, 4), ""]
          ];
          if (Number.isFinite(mAct.eps0ParActive)) rows.push(["eps_par_0", fOpt(mAct.eps0ParActive, 4), ""]);
          if (Number.isFinite(mAct.eps0PerpActive)) rows.push(["eps_perp_0", fOpt(mAct.eps0PerpActive, 4), ""]);
          if (Number.isFinite(mAct.deltaEps)) rows.push(["Delta_eps", fOpt(mAct.deltaEps, 4), ""]);
          return { title: `Dielectric Tensor Breakdown (${activeCase.name})`, headers: ["Component", "Value", "Units"], rows };
        }
      }
    );
  }
  // Register exact interactive plot boxes for PlotViewportEngine (Ctrl+Scroll, Left-Drag Box Zoom, Middle-Drag Pan, DblClick Reset!)
  const pKeysOpt = S.activeView === "active_suite" ? ["A", "B", "C", "D"] : ["A", "B"];
  canvas._vpPanels = S.panelGeoms.map((g, idx) => ({
    key: pKeysOpt[idx] || String(idx),
    label: subRects[idx]?.label || `Panel (${(pKeysOpt[idx] || "a").toLowerCase()})`,
    px: g.px, py: g.py, pw: g.pw, ph: g.ph,
    hitX: subRects[idx]?.x, hitY: subRects[idx]?.y, hitW: subRects[idx]?.w, hitH: subRects[idx]?.h,
    lockX: g.id === "OPT_PIEZO_BARS",
    xFloor: (g.id === "OPT_OVERLAY" || g.id === "OPT_ANISO" || g.id === "OPT_BIREF" || String(g.id).startsWith("SUITE_")) ? 0 : undefined,
    baseX: g.baseX || [g.xLo, g.xHi],
    baseY: g.baseY || [g.yLo, g.yHi]
  }));

  canvas._subPanelRects = subRects;
  ctx.restore();
}

function _optHandleCanvasHover(ev) {
  const S = window.OPTICS_SWEEP_STATE;
  const rd = document.getElementById("opt-plot-readout");
  const canvas = document.getElementById("opt-main-canvas");
  if (!rd || !canvas || !S.panelGeoms.length) return;
  const br = canvas.getBoundingClientRect();
  const logSz = typeof getCanvasLogicalSize === "function" ? getCanvasLogicalSize(canvas) : { w: canvas._logicalW || br.width, h: canvas._logicalH || br.height };
  const mx = (ev.clientX - br.left) * (logSz.w / Math.max(1, br.width));
  const my = (ev.clientY - br.top) * (logSz.h / Math.max(1, br.height));

  for (const g of S.panelGeoms) {
    if (mx < g.px || mx > g.px + g.pw || my < g.py || my > g.py + g.ph) continue;
    if (g.hwGrid && g.activeCase) {
      const hw = g.xLo + ((mx - g.px) / Math.max(1, g.pw)) * (g.xHi - g.xLo);
      let bestI = 0, bestD = Infinity;
      for (let i = 0; i < g.hwGrid.length; i++) {
        const d = Math.abs(g.hwGrid[i] - hw);
        if (d < bestD) { bestD = d; bestI = i; }
      }
      const m = g.activeCase.metrics;
      const eVal = g.hwGrid[bestI];
      const lamNm = 1239.84193 / Math.max(0.05, eVal);
      const sp = m.dirPar, sz = m.dirPerp;
      rd.innerHTML =
        `<strong>${_optEsc(g.activeCase.name)}</strong> • ` +
        `ħω = <strong>${eVal.toFixed(2)} eV</strong> (${lamNm.toFixed(0)} nm) • ` +
        `ε<sub>1,∥</sub>/ε<sub>2,∥</sub>: <strong>${sp ? `${sp.eps1[bestI].toFixed(2)} / ${sp.eps2[bestI].toFixed(2)}` : "—"}</strong> • ` +
        `ε<sub>1,⊥</sub>/ε<sub>2,⊥</sub>: <strong>${sz ? `${sz.eps1[bestI].toFixed(2)} / ${sz.eps2[bestI].toFixed(2)}` : "—"}</strong> • ` +
        `A<sub>2D</sub>: <strong>${sp ? `${sp.abs2dPct[bestI].toFixed(2)}%` : "—"}</strong> • ` +
        `Δn: <strong>${m.birefArr ? _optFmtSigned(m.birefArr[bestI], 3) : "—"}</strong>`;
      return;
    }
    if (Array.isArray(g.cases) && g.cases.length) {
      const xVal = g.xLo + ((mx - g.px) / Math.max(1, g.pw)) * (g.xHi - g.xLo);
      const nearest = g.cases.reduce((a, b) => (Math.abs(b.paramVal - xVal) < Math.abs(a.paramVal - xVal) ? b : a));
      const m = nearest.metrics;
      rd.innerHTML =
        `<strong>${_optEsc(nearest.name)}</strong> • ` +
        `${_optEsc(S.paramName)}: <strong>${_optFmtSigned(nearest.paramVal, 3)} ${_optEsc(S.paramUnit)}</strong> • ` +
        `ε<sub>∥</sub>: <strong>${_optFmtFixed(m.epsParActive, 2)}</strong> • ` +
        `ε<sub>⊥</sub>: <strong>${_optFmtFixed(m.epsPerpActive, 2)}</strong> • ` +
        `Δε: <strong>${_optFmtSigned(m.deltaEps, 2)}</strong> • ` +
        `E<sub>g</sub><sup>opt</sup>: <strong>${_optFmtFixed(m.egOptPar, 3)} eV</strong>`;
      return;
    }
  }
}

// ============================================================================
// 5. UI Renderers: Sidebar Workspace, Summary Strip, 4 KPI Cards, 3 Tables
// ============================================================================

function _optRenderWorkspaceBox() {
  const S = window.OPTICS_SWEEP_STATE;
  const box = document.getElementById("opt-active-workspace");
  if (!box) return;
  if (!S.cases.length) { box.style.display = "none"; box.innerHTML = ""; return; }
  const c = S.cases[S.activeCaseIdx] || S.cases[0];
  const m = c.metrics;
  const folderDisplay = c.folderPath || c.folderName || c.name;
  const filesHtml = (c.filesLoaded || []).map(fn => {
    const low = fn.toLowerCase();
    const tag = low.endsWith(".ome_bin") ? "OME" : (low.endsWith(".bands") ? "BANDS" : (low.endsWith(".xcd") ? "XCD" : (low.endsWith(".castep") ? "CASTEP" : (low.endsWith(".cell") ? "CELL" : "FILE"))));
    return `<div style="display:flex; align-items:center; gap:5px; padding:2px 6px; background:#fffdf9; border:1px solid #e4d8c8; border-radius:5px; font-size:10.5px;">
      <span style="font-weight:700; color:#b45309; font-size:9.5px;">${tag}</span>
      <span style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap; color:#2a1f18;" title="${_optEsc(fn)}">${_optEsc(fn)}</span>
    </div>`;
  }).join("");

  box.style.display = "block";
  box.innerHTML = `
    <div style="display:flex; align-items:center; justify-content:space-between; gap:6px; margin-bottom:4px;">
      <strong style="font-size:12.5px; color:#2a1f18;">${_optFmtFormulaHtml(c.crys.formula)}</strong>
      <span class="badge badge-blue" style="font-size:10px;">${S.cases.length} case${S.cases.length > 1 ? "s" : ""}${c.isDemo ? " • Demo" : ""}</span>
    </div>
    <div style="font-size:10.5px; color:#5c493c; margin-bottom:5px;">
      ${c.polar?.spaceGroup ? `SG ${_optEsc(c.polar.spaceGroup)} • ` : ""}${_optEsc(m.sourceTag)}
    </div>
    <div style="display:flex; align-items:center; gap:5px; background:#fefce8; border:1px solid #fde047; border-radius:6px; padding:4px 7px; margin-bottom:5px; font-size:11px; font-weight:700; color:#713f12;" title="${_optEsc(folderDisplay)}">
      <span>📁</span>
      <span style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${_optEsc(folderDisplay)}</span>
    </div>
    <div style="font-size:10.5px; color:#0f766e; font-weight:600; margin-bottom:2px;">
      ${m.hasDfptStaticEps ? "✅ DFPT ε₀ & ε∞" : "✅ KK ε∞"} ${m.piezoSummary ? " • ✅ Piezo e/d" : ""} ${m.bornCharges?.length ? " • ✅ Born Z*" : ""}
    </div>
    <div style="font-size:10.5px; color:#475569; font-weight:600; margin-bottom:5px;">
      r₀=${_optFmtFixed(m.r0Ang, 1)} Å • A₂D=${_optFmtFixed(m.maxAbs2dPct, 1)}% • KK=${Number.isFinite(m.kkCoverageRatio) ? `${Math.round(Math.min(150, m.kkCoverageRatio * 100))}%` : "—"}
    </div>
    <details style="font-size:10.5px;">
      <summary style="cursor:pointer; font-weight:700; color:#334155;">📄 Active Case Files (${c.filesLoaded.length})</summary>
      <div style="display:flex; flex-direction:column; gap:3px; margin-top:4px;">${filesHtml || "<span style='color:#94a3b8;'>None</span>"}</div>
    </details>
  `;
}

function _optRenderSummaryAndKpis() {
  const S = window.OPTICS_SWEEP_STATE;
  const strip = document.getElementById("opt-summary-strip");
  const kpi = document.getElementById("opt-kpi-grid");
  const scrub = document.getElementById("opt-case-scrub-bar");

  if (!S.cases.length) {
    if (strip) {
      strip.innerHTML = `<span>Compares optical spectra, in-plane and out-of-plane dielectric response, birefringence, and piezoelectric tensors across external fields.</span>`;
    }
    if (kpi) { kpi.style.display = "none"; kpi.innerHTML = ""; }
    if (scrub) scrub.style.display = "none";
    return;
  }

  const c = S.cases[S.activeCaseIdx] || S.cases[0];
  const m = c.metrics;
  const sum = S.sweepSummary || {};
  const sym = m.symmetry || {};
  const renLbl = S.use2dRenorm && m.renInf?.is2D ? `2D Slab (d=${S.dEffA.toFixed(1)} Å)` : "Unit Cell";

  if (strip) {
    const symCol = sym.isPolar ? "#065f46" : (sym.isCentrosymmetric ? "#475569" : "#3730a3");
    const symBg  = sym.isPolar ? "#ecfdf5" : (sym.isCentrosymmetric ? "#f1f5f9" : "#eef2ff");
    const symBdr = sym.isPolar ? "#a7f3d0" : (sym.isCentrosymmetric ? "#cbd5e1" : "#c7d2fe");
    strip.innerHTML =
      `<span><strong>Material:</strong> ${_optFmtFormulaHtml(c.crys.formula)} (${S.cases.length} case${S.cases.length > 1 ? "s" : ""})</span>` +
      `<span>• <strong>Active:</strong> ${_optEsc(c.name)} (${_optEsc(S.paramName)} = ${_optFmtSigned(c.paramVal, 3)} ${_optEsc(S.paramUnit)})</span>` +
      `<span style="display:inline-flex; align-items:center; gap:4px; padding:1px 7px; border-radius:999px; font-weight:700; font-size:11px; color:${symCol}; background:${symBg}; border:1px solid ${symBdr};">${_optEsc(sym.shortTag)} • Piezo: ${sym.isPiezoAllowed ? "Allowed" : "Forbidden"}</span>` +
      `<span>• <strong>Mode:</strong> ${renLbl}</span>`;
  }

  if (scrub) {
    scrub.style.display = "flex";
    const sel = document.getElementById("opt-case-select");
    const sld = document.getElementById("opt-case-slider");
    const badge = document.getElementById("opt-active-metric-badge");
    if (sel) {
      sel.innerHTML = S.cases.map((cs, i) =>
        `<option value="${i}" ${i === S.activeCaseIdx ? "selected" : ""}>${_optEsc(cs.name)} (${_optFmtSigned(cs.paramVal, 2)} ${_optEsc(S.paramUnit)})</option>`
      ).join("");
    }
    if (sld) { sld.min = "0"; sld.max = String(Math.max(0, S.cases.length - 1)); sld.value = String(S.activeCaseIdx); }
    if (badge) {
      badge.innerHTML = `ε<sub>∥</sub>/ε<sub>⊥</sub>: <strong>${_optFmtFixed(m.epsParActive, 2)} / ${_optFmtFixed(m.epsPerpActive, 2)}</strong>`;
    }
  }

  if (kpi) {
    kpi.style.display = "grid";
    const pz = m.piezoSummary;
    const pzMain = pz
      ? `e<sub>11</sub><sup>2D</sup> = ${_optFmtFixed(pz.e11_2d, 2)} <span class="tr-unit">×10⁻¹⁰ C/m</span>`
      : (sum.invPiezoD33_pmV !== null
        ? `d<sub>33</sub><sup>eff</sup> = ${_optFmtSigned(sum.invPiezoD33_pmV, 2)} <span class="tr-unit">pm/V</span>`
        : (sum.electrostrictionM33 !== null
          ? `M<sub>33</sub> = ${_optFmtSigned(sum.electrostrictionM33, 2)} <span class="tr-unit">×10⁻²⁰ m²/V²</span>`
          : (sym.isPiezoAllowed ? "Piezo Allowed" : "Centrosymmetric")));
    const kkPctStr = Number.isFinite(m.kkCoverageRatio) ? `${Math.round(Math.min(150, m.kkCoverageRatio * 100))}%` : "—";
    const starkSlopeStr = sum.dEg_dE != null
      ? (sum.d2Eg_dE2 != null ? `${_optFmtSigned(sum.dEg_dE, 3)} | ${_optFmtSigned(sum.d2Eg_dE2, 2)}` : `${_optFmtSigned(sum.dEg_dE, 3)} eV/unit`)
      : "—";
    const pockelsStr = sum.pockelsEffPmV != null
      ? (sum.pockelsRcPmV != null ? `${_optFmtSigned(sum.pockelsEffPmV, 2)} / r<sub>c</sub> ${_optFmtSigned(sum.pockelsRcPmV, 2)}` : `${_optFmtSigned(sum.pockelsEffPmV, 2)} pm/V`)
      : "—";
    const dftGapNote = m.isMetallic
      ? ` • Metallic (DFT E<sub>g</sub>=0${Number.isFinite(m.wpParEv) && m.wpParEv > 0.05 ? `, ω<sub>p,∥</sub>=${m.wpParEv.toFixed(2)}eV` : ""})`
      : (Number.isFinite(m.dftGapEv) ? ` • DFT E<sub>g</sub>=${m.dftGapEv.toFixed(3)}eV${m.dftIsDirect === true ? " (Dir)" : (m.dftIsDirect === false ? " (Indir)" : "")}` : "");

    kpi.innerHTML = `
      <div class="tr-kpi-card" style="border-top-color:#4f46e5;">
        <div class="tr-kpi-hd" style="color:#4f46e5;">📡 Dielectric Response (${renLbl})</div>
        <div class="tr-kpi-main" style="color:#3730a3;">ε<sub>∥</sub> = ${_optFmtFixed(m.epsParActive, 2)} <span class="tr-unit">• ε<sub>⊥</sub> = ${_optFmtFixed(m.epsPerpActive, 2)}</span></div>
        <div class="tr-kpi-grid-rows">
          <span><strong>Static ε<sub>∥</sub><sup>0</sup> / ε<sub>⊥</sub><sup>0</sup>:</strong> ${Number.isFinite(m.eps0ParActive) ? `${m.eps0ParActive.toFixed(2)} / ${m.eps0PerpActive.toFixed(2)}` : "—"}</span>
          <span><strong>Tunability:</strong> ${sum.tunabilityParPct != null ? `${sum.tunabilityParPct.toFixed(1)}% (∥)` : "—"}</span>
          <span><strong>Keldysh r₀ / α₂D:</strong> ${Number.isFinite(m.r0Ang) ? `${m.r0Ang.toFixed(1)} / ${m.alpha2dAng.toFixed(2)} Å` : "—"}</span>
          <span><strong>Cell ε<sub>∥</sub> / ε<sub>⊥</sub>:</strong> ${_optFmtFixed(m.epsParCellInf, 2)} / ${_optFmtFixed(m.epsPerpCellInf, 2)}</span>
        </div>
        <div class="tr-kpi-note">${m.renInf?.is2D ? `Laturia 2D c/d<sub>eff</sub> = ${m.renInf.ratio.toFixed(2)}×` : "Bulk 3D cell dielectric tensor"} • KK Sum: ${kkPctStr} • N<sub>eff</sub>=${Number.isFinite(m.nEffMax) ? m.nEffMax.toFixed(1) : "—"}e</div>
      </div>

      <div class="tr-kpi-card" style="border-top-color:#059669;">
        <div class="tr-kpi-hd" style="color:#059669;">💎 Anisotropy, Pockels &amp; Kerr</div>
        <div class="tr-kpi-main" style="color:#065f46;">Δε = ${_optFmtSigned(m.deltaEps, 2)} <span class="tr-unit">(${_optFmtFixed(m.anisoRatio, 2)}× ratio)</span></div>
        <div class="tr-kpi-grid-rows">
          <span><strong>Δn(0) / 550nm:</strong> ${_optFmtSigned(m.birefStatic2D, 3)} / ${_optFmtSigned(m.birefVis550, 3)}</span>
          <span><strong>n<sub>∥</sub> / n<sub>⊥</sub> (0):</strong> ${_optFmtFixed(Math.sqrt(Math.max(0, m.epsParActive)), 2)} / ${_optFmtFixed(Math.sqrt(Math.max(0, m.epsPerpActive)), 2)}</span>
          <span><strong>Pockels r<sub>eff</sub>:</strong> ${pockelsStr}</span>
          <span><strong>Kerr s<sub>eff</sub>:</strong> ${sum.kerrEff_1e20 != null ? `${_optFmtSigned(sum.kerrEff_1e20, 2)}×10⁻²⁰` : "—"}</span>
        </div>
        <div class="tr-kpi-note">Uniaxial Δε = ε<sub>∥</sub>−ε<sub>⊥</sub> • r<sub>c</sub> = r<sub>33</sub>−(n<sub>∥</sub>/n<sub>⊥</sub>)³r<sub>13</sub> • s (m²/V²)</div>
      </div>

      <div class="tr-kpi-card" style="border-top-color:#d97706;">
        <div class="tr-kpi-hd" style="color:#b45309;">🌈 Optical Gap &amp; 2D Absorption</div>
        <div class="tr-kpi-main" style="color:#b45309;">E<sub>g</sub><sup>opt</sup> = ${_optFmtFixed(m.egOptPar, 3)} <span class="tr-unit">eV (∥)${m.isMetallic ? " • Metal" : ""}</span></div>
        <div class="tr-kpi-grid-rows">
          <span><strong>E<sub>g</sub><sup>opt</sup> (⊥):</strong> ${_optFmtFixed(m.egOptPerp, 3)} eV</span>
          <span><strong>Stark dE<sub>g</sub>/dX:</strong> ${starkSlopeStr}</span>
          <span><strong>Peak A<sub>2D</sub>:</strong> ${Number.isFinite(m.maxAbs2dPct) ? `${m.maxAbs2dPct.toFixed(2)}% @ ${m.maxAbs2dE.toFixed(2)}eV` : "—"}</span>
          <span><strong>Peak α<sub>max</sub>:</strong> ${Number.isFinite(m.maxAlphaActive) ? `${(m.maxAlphaActive * 1e-4).toFixed(1)}×10⁴ cm⁻¹` : "—"}</span>
        </div>
        <div class="tr-kpi-note">Tauc (αħω)² onset${dftGapNote} • Smear ${S.smearingEv.toFixed(2)} eV</div>
      </div>

      <div class="tr-kpi-card" style="border-top-color:#7c3aed;">
        <div class="tr-kpi-hd" style="color:#7c3aed;">⚡ Piezo &amp; Electrostriction Coupling</div>
        <div class="tr-kpi-main" style="color:#5b21b6; font-size:18px;">${pzMain}</div>
        <div class="tr-kpi-grid-rows">
          <span><strong>d<sub>11</sub> / d<sub>31</sub>:</strong> ${pz && Number.isFinite(pz.d11_pCN) ? `${pz.d11_pCN.toFixed(2)} / ${pz.d31_pCN.toFixed(2)}` : "—"} pC/N</span>
          <span><strong>e<sub>31</sub><sup>2D</sup> / d<sub>33</sub>:</strong> ${pz && Number.isFinite(pz.e31_2d) ? `${pz.e31_2d.toFixed(2)} / ${pz.d33_pCN.toFixed(2)}` : "—"}</span>
          <span><strong>M<sub>33</sub> (Electrostr.):</strong> ${sum.electrostrictionM33 != null ? `${_optFmtSigned(sum.electrostrictionM33, 2)}×10⁻²⁰` : "—"}</span>
          <span><strong>Symmetry:</strong> ${_optEsc(sym.pointGroup)} (${sym.isPiezoAllowed ? "Piezo ✓" : "Forbidden"})</span>
        </div>
        <div class="tr-kpi-note">${m.bornCharges?.length ? `Born Z*: ${m.bornCharges.slice(0, 3).map(b => `${b.el}${b.ion}=${b.tensor[0][0].toFixed(2)}`).join(" • ")}` : "DFPT e_ij, C_ij, Born Z* & 2nd-order Electrostriction M_33 (m²/V²)"}</div>
      </div>
    `;
  }
}

function _optRenderTables() {
  const S = window.OPTICS_SWEEP_STATE;
  const badge = document.getElementById("opt-cases-badge");
  const thParam = document.getElementById("opt-th-param");
  const sortBadge = document.getElementById("opt-sort-badge");
  const btnParam = document.getElementById("opt-sort-param-btn");
  const btnName = document.getElementById("opt-sort-name-btn");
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

  // Table 1: Multi-Case Optical & Dielectric Sweep Table
  const tb1 = document.getElementById("opt-cases-tbody");
  if (tb1) {
    if (!S.cases.length) {
      tb1.innerHTML = `<tr><td colspan="15" style="text-align:center; padding:18px; color:#64748b;">No optical cases loaded yet.</td></tr>`;
    } else {
      tb1.innerHTML = S.cases.map((c, idx) => {
        const m = c.metrics;
        const isAct = idx === S.activeCaseIdx;
        return `
          <tr draggable="true"
              ondragstart="_optRowDragStart(event, ${idx})"
              ondragover="_optRowDragOver(event)"
              ondragleave="_optRowDragLeave(event)"
              ondrop="_optRowDrop(event, ${idx})"
              ondragend="_optRowDragEnd(event)"
              onclick="selectOptSweepCaseIdx(${idx})"
              style="cursor:pointer; ${isAct ? "background:#fff7ed; font-weight:600;" : ""} ${!c.enabled ? "opacity:0.5;" : ""}">
            <td style="text-align:center; cursor:grab; color:#94a3b8; user-select:none;" title="Drag to reorder">⋮⋮</td>
            <td style="text-align:center;" onclick="event.stopPropagation()">
              <input type="checkbox" ${c.enabled ? "checked" : ""} onchange="toggleOptSweepCase(${idx}, this.checked)" />
            </td>
            <td style="font-weight:700; color:#2a1f18; white-space:nowrap;" title="${_optEsc(c.folderPath || c.name)}" onclick="event.stopPropagation()">
              <div style="display:flex; align-items:center; gap:4px;">
                ${isAct ? '<span style="color:#b45309; font-size:10px;">▶</span>' : ''}
                <input type="text" value="${_optEsc(c.name)}"
                  class="castep-input-sm" style="width:162px; padding:2px 6px; font-weight:700; color:#2a1f18; background:${isAct ? '#fffdf9' : 'transparent'}; border-color:${isAct ? '#d97706' : 'transparent'};"
                  onfocus="this.style.background='#ffffff'; this.style.borderColor='#b45309'; selectOptSweepCaseIdx(${idx});"
                  onblur="this.style.background='${isAct ? '#fffdf9' : 'transparent'}'; this.style.borderColor='${isAct ? '#d97706' : 'transparent'}';"
                  onchange="updateOptSweepCaseName(${idx}, this.value)" />
              </div>
            </td>
            <td onclick="event.stopPropagation()">
              <input type="number" step="0.05" value="${_optCleanZero(c.paramVal, 5)}"
                class="castep-input-sm" style="width:74px; padding:2px 5px; font-weight:700; text-align:right;"
                onchange="updateOptSweepCaseParam(${idx}, this.value)" />
            </td>
            <td style="font-variant-numeric:tabular-nums; color:#3730a3; font-weight:700;">${_optFmtFixed(m.epsParActive, 3)}</td>
            <td style="font-variant-numeric:tabular-nums; color:#d97706; font-weight:700;">${_optFmtFixed(m.epsPerpActive, 3)}</td>
            <td style="font-variant-numeric:tabular-nums; color:#7c3aed; font-weight:700;">${_optFmtSigned(m.deltaEps, 3)}</td>
            <td style="font-variant-numeric:tabular-nums; color:#065f46;">${_optFmtFixed(m.anisoRatio, 2)}×</td>
            <td style="font-variant-numeric:tabular-nums; color:#0f766e;">${_optFmtSigned(m.birefStatic2D, 3)}</td>
            <td style="font-variant-numeric:tabular-nums; color:#0284c7;">${_optFmtFixed(m.r0Ang, 1)}</td>
            <td style="font-variant-numeric:tabular-nums; color:#b45309; font-weight:700;">${_optFmtFixed(m.egOptPar, 3)}${m.isMetallic ? ' <span style="font-size:10px; color:#dc2626;" title="DFT Fermi closure">(M)</span>' : ""}</td>
            <td style="font-variant-numeric:tabular-nums; color:#be123c; font-weight:600;">${_optFmtFixed(m.maxAbs2dPct, 2)}</td>
            <td style="font-variant-numeric:tabular-nums;">${Number.isFinite(m.maxAlphaActive) ? `${(m.maxAlphaActive * 1e-4).toFixed(1)}` : "—"}</td>
            <td style="font-size:11px; white-space:nowrap;"><span class="pd-fmt-pill" style="font-size:10px;">${_optEsc(m.sourceTag)}</span></td>
            <td style="text-align:center;" onclick="event.stopPropagation()">
              <button type="button" class="pd-side-mini-btn pd-side-mini-danger" style="padding:1px 6px;" onclick="removeOptSweepCase(${idx})" title="Remove case">×</button>
            </td>
          </tr>
        `;
      }).join("");
    }
  }

  const c = S.cases[S.activeCaseIdx] || S.cases[0] || null;

  // Table 2: Active Case Dielectric Tensor, 2D Renormalization & Anisotropy Breakdown
  const tb2 = document.getElementById("opt-dielec-tbody");
  const meta2 = document.getElementById("opt-dielec-meta-summary");
  if (tb2) {
    if (!c) {
      if (meta2) meta2.textContent = "";
      tb2.innerHTML = `<tr><td colspan="6" style="text-align:center; padding:14px; color:#64748b;">Load optical cases to inspect directional dielectric tensors and anisotropy.</td></tr>`;
    } else {
      const m = c.metrics;
      if (meta2) {
        meta2.innerHTML = `<strong>${_optEsc(c.name)}</strong> • c = ${c.crys.cLen.toFixed(3)} Å, d<sub>eff</sub> = ${S.dEffA.toFixed(2)} Å • c/d<sub>eff</sub> = ${m.renInf.ratio.toFixed(2)}×`;
      }
      const kkPctT2 = Number.isFinite(m.kkCoverageRatio) ? `${Math.round(Math.min(150, m.kkCoverageRatio * 100))}%` : "—";
      const rows = [
        ["Electronic / Optical ε<sub>∞</sub> (In-Plane ∥)", _optFmtFixed(m.epsParCellInf, 4), _optFmtFixed(m.renInf.epsPar2D, 4), _optFmtFixed(Math.sqrt(Math.max(0, m.epsParActive)), 4), m.hasDfptOpticalEps ? "DFPT (.castep)" : "KK ε₁(0)", "ε<sub>∥,2D</sub> = 1 + (c/d<sub>eff</sub>)(ε<sub>∥,cell</sub> − 1)"],
        ["Electronic / Optical ε<sub>∞</sub> (Out-of-Plane ⊥)", _optFmtFixed(m.epsPerpCellInf, 4), _optFmtFixed(m.renInf.epsPerp2D, 4), _optFmtFixed(Math.sqrt(Math.max(0, m.epsPerpActive)), 4), m.hasDfptOpticalEps ? "DFPT (.castep)" : "KK ε₁(0)", "ε<sub>⊥,2D</sub> = [1 − (c/d<sub>eff</sub>)(1 − 1/ε<sub>⊥,cell</sub>)]⁻¹"],
        ["Static / DC ε<sub>0</sub> = ε<sub>∞</sub> + ε<sub>ion</sub> (In-Plane ∥)", Number.isFinite(m.eps0ParCell) ? m.eps0ParCell.toFixed(4) : "—", Number.isFinite(m.renDC?.epsPar2D) ? m.renDC.epsPar2D.toFixed(4) : "—", Number.isFinite(m.eps0ParActive) ? Math.sqrt(Math.max(0, m.eps0ParActive)).toFixed(4) : "—", m.hasDfptStaticEps ? "DFPT DC (.castep)" : "Needs DFPT E-field", Number.isFinite(m.epsIonParCell) ? `Ionic Δε<sub>ion,cell</sub> = +${m.epsIonParCell.toFixed(4)}` : "—"],
        ["Static / DC ε<sub>0</sub> = ε<sub>∞</sub> + ε<sub>ion</sub> (Out-of-Plane ⊥)", Number.isFinite(m.eps0PerpCell) ? m.eps0PerpCell.toFixed(4) : "—", Number.isFinite(m.renDC?.epsPerp2D) ? m.renDC.epsPerp2D.toFixed(4) : "—", Number.isFinite(m.eps0PerpActive) ? Math.sqrt(Math.max(0, m.eps0PerpActive)).toFixed(4) : "—", m.hasDfptStaticEps ? "DFPT DC (.castep)" : "Needs DFPT E-field", Number.isFinite(m.epsIonPerpCell) ? `Ionic Δε<sub>ion,cell</sub> = +${m.epsIonPerpCell.toFixed(4)}` : "—"],
        ["Dielectric Anisotropy Δε &amp; Ratio", _optFmtSigned(m.epsParCellInf - m.epsPerpCellInf, 4), _optFmtSigned(m.deltaEps, 4), `Δn = ${_optFmtSigned(m.birefStatic2D, 4)}`, `Ratio ${_optFmtFixed(m.anisoRatio, 3)}×`, `Visible 550 nm Δn = ${_optFmtSigned(m.birefVis550, 4)}`],
        ["2D Rytova–Keldysh Screening (r₀, α₂D)", `r₀ = ${_optFmtFixed(m.r0Ang, 2)} Å`, `α₂D = ${_optFmtFixed(m.alpha2dAng, 3)} Å`, `r₀/d<sub>eff</sub> = ${Number.isFinite(m.r0Ang) ? (m.r0Ang / Math.max(0.5, S.dEffA)).toFixed(2) : "—"}×`, "Vacuum-Invariant", "r₀ = (c/2)(ε<sub>∥,cell</sub> − 1); α₂D = r₀/(2π)"],
        ["f-Sum Rule &amp; 2D Absorbance Weight", `N<sub>eff</sub> = ${Number.isFinite(m.nEffMax) ? m.nEffMax.toFixed(2) : "—"} e`, `KK = ${kkPctT2}`, `Peak A₂D = ${_optFmtFixed(m.maxAbs2dPct, 2)}%`, `ħω ≤ ${S.emaxEv} eV`, m.isMetallic ? `Metallic closure (ω<sub>p,∥</sub> = ${_optFmtFixed(m.wpParEv, 2)} eV)` : (Number.isFinite(m.dftGapEv) ? `DFT E<sub>g</sub> = ${m.dftGapEv.toFixed(3)} eV${m.dftIsDirect === true ? " (Direct)" : (m.dftIsDirect === false ? " (Indirect)" : "")}` : "Interband oscillator weight")]
      ];
      tb2.innerHTML = rows.map(r => `
        <tr>
          <td style="font-weight:700; color:#2a1f18;">${r[0]}</td>
          <td style="font-variant-numeric:tabular-nums;">${r[1]}</td>
          <td style="font-variant-numeric:tabular-nums; font-weight:700; color:#3730a3;">${r[2]}</td>
          <td style="font-variant-numeric:tabular-nums; color:#065f46; font-weight:600;">${r[3]}</td>
          <td style="font-size:11.5px; color:#475569;">${r[4]}</td>
          <td style="font-size:11.5px; color:#5c493c;">${r[5]}</td>
        </tr>
      `).join("");
    }
  }

  // Table 3: Piezoelectric Tensor e_ij / d_ij & Born Effective Charges Z*
  const tb3 = document.getElementById("opt-piezo-tbody");
  const meta3 = document.getElementById("opt-piezo-meta-summary");
  if (tb3) {
    if (!c) {
      if (meta3) meta3.textContent = "";
      tb3.innerHTML = `<tr><td colspan="8" style="text-align:center; padding:14px; color:#64748b;">Load DFPT calculations to inspect piezoelectric tensors e<sub>ij</sub>/d<sub>ij</sub> and Born charges Z*.</td></tr>`;
    } else {
      const m = c.metrics;
      const pz = m.piezoSummary;
      const sym = m.symmetry || {};
      if (meta3) {
        meta3.innerHTML = `<strong>${_optEsc(c.name)}</strong> • PG <strong>${_optEsc(sym.pointGroup)}</strong> • Piezoelectricity: <strong>${sym.isPiezoAllowed ? "Symmetry-Allowed" : "Forbidden (Centrosymmetric)"}</strong>`;
      }
      const rows = [];
      if (pz && pz.eMat) {
        const axes = ["x (1)", "y (2)", "z (3)"];
        const cFac = c.crys.cLen;
        for (let i = 0; i < 3; i++) {
          const vals2d = pz.eMat[i].map(v => `${_optFmtSigned(v * cFac, 3)}`);
          rows.push(`
            <tr>
              <td style="font-weight:700; color:#3730a3;">Stress e<sub>${i + 1}j</sub><sup>2D</sup> (10⁻¹⁰ C/m)</td>
              <td style="color:#475569;">${axes[i]}</td>
              ${vals2d.map(v => `<td style="font-variant-numeric:tabular-nums; font-weight:600;">${v}</td>`).join("")}
            </tr>
          `);
        }
        if (pz.dMat) {
          for (let i = 0; i < 3; i++) {
            const valsD = pz.dMat[i].map(v => `${_optFmtSigned(v, 3)}`);
            rows.push(`
              <tr style="background:#f8fafc;">
                <td style="font-weight:700; color:#065f46;">Strain d<sub>${i + 1}j</sub> (pC/N = pm/V)</td>
                <td style="color:#475569;">${axes[i]}</td>
                ${valsD.map(v => `<td style="font-variant-numeric:tabular-nums; font-weight:700; color:#065f46;">${v}</td>`).join("")}
              </tr>
            `);
          }
        }
      } else {
        const swNotes = [];
        if (S.sweepSummary?.invPiezoD33_pmV != null) swNotes.push(`Sweep d<sub>33</sub><sup>eff</sup> = <strong>${_optFmtSigned(S.sweepSummary.invPiezoD33_pmV, 3)} pm/V</strong>`);
        if (S.sweepSummary?.electrostrictionM33 != null) swNotes.push(`Electrostriction M<sub>33</sub> = <strong>${_optFmtSigned(S.sweepSummary.electrostrictionM33, 3)}×10⁻²⁰ m²/V²</strong>`);
        rows.push(`<tr><td colspan="8" style="text-align:center; padding:12px; color:#64748b;">No DFPT Piezoelectric Tensor block found in <code>*.castep</code>. ${swNotes.length ? swNotes.join(" • ") : "Requires CASTEP DFPT piezoelectric output."}</td></tr>`);
      }
      if (m.bornCharges?.length) {
        m.bornCharges.forEach(b => {
          rows.push(`
            <tr>
              <td style="font-weight:700; color:#7c3aed;">Born Z* (${_optEsc(b.el)}${b.ion})</td>
              <td style="color:#475569;">diag (xx, yy, zz)</td>
              <td style="font-variant-numeric:tabular-nums; font-weight:700;">${_optFmtSigned(b.tensor[0][0], 3)}</td>
              <td style="font-variant-numeric:tabular-nums; font-weight:700;">${_optFmtSigned(b.tensor[1][1], 3)}</td>
              <td style="font-variant-numeric:tabular-nums; font-weight:700;">${_optFmtSigned(b.tensor[2][2], 3)}</td>
              <td colspan="3" style="font-size:11.5px; color:#5c493c;">Anisotropy Z*<sub>xx</sub> − Z*<sub>zz</sub> = ${_optFmtSigned(b.tensor[0][0] - b.tensor[2][2], 3)} e</td>
            </tr>
          `);
        });
      }
      tb3.innerHTML = rows.join("");
    }
  }
}

function renderOptSweepAll() {
  if (window.OPTICS_SWEEP_STATE.cases.length && !window.OPTICS_SWEEP_STATE.cases[0].metrics) {
    _optRecomputeAll();
  }
  _optRenderWorkspaceBox();
  _optRenderSummaryAndKpis();
  _optDrawMainCanvas();
  _optRenderTables();
}
window.renderOptSweepAll = renderOptSweepAll;

function initOptSweepTab() {
  const S = window.OPTICS_SWEEP_STATE;
  if (S.bound) return;
  const dz = document.getElementById("opt-dropzone");
  if (dz) {
    dz.addEventListener("dragover", (e) => { e.preventDefault(); dz.classList.add("drag-over"); });
    dz.addEventListener("dragleave", () => dz.classList.remove("drag-over"));
    dz.addEventListener("drop", async (e) => {
      e.preventDefault();
      dz.classList.remove("drag-over");
      const files = typeof _trCollectDroppedFiles === "function"
        ? await _trCollectDroppedFiles(e.dataTransfer)
        : Array.from(e.dataTransfer?.files || []);
      if (files.length) await loadOptSweepFileList(files, true);
    });
  }
  const canvas = document.getElementById("opt-main-canvas");
  if (canvas) {
    canvas.addEventListener("mousemove", _optHandleCanvasHover);
    canvas.addEventListener("mouseleave", () => {
      const rd = document.getElementById("opt-plot-readout");
      if (rd && S.cases.length) {
        rd.innerHTML = "Hover over any panel to inspect optical and dielectric values.";
      }
    });
    if (typeof CASTEP_PLOT_CTX_SPECS !== "undefined" && !CASTEP_PLOT_CTX_SPECS["opt-main-canvas"]) {
      CASTEP_PLOT_CTX_SPECS["opt-main-canvas"] = {
        label: "Optical Spectra, Dielectric Anisotropy & Piezoelectric Studio",
        pngName: "CASTEP_Optics_Dielectric_Sweep.png",
        dataItems: []
      };
    }
    canvas.title = "Ctrl+Scroll: Zoom • Left-Drag: Box Zoom • Middle-Drag: Pan • Double-Click: Reset Sub-Figure • Right-Click: Copy HD/TSV";
    canvas.addEventListener("contextmenu", (ev) => {
      if (typeof showCastepPlotContextMenu === "function") {
        ev.preventDefault();
        showCastepPlotContextMenu("opt-main-canvas", ev.clientX, ev.clientY);
      }
    });
    if (typeof PlotViewportEngine !== "undefined") {
      PlotViewportEngine.attach(canvas, {
        isActive: () => S.cases.length > 0,
        getViewKey: () => S.activeView || "spectra_overlay",
        getPanels: () => canvas._vpPanels || [],
        onRender: () => _optDrawMainCanvas()
      });
    }
  }
  let resizeTimer = 0;
  window.addEventListener("resize", () => {
    if (window.TOPO_RASHBA_STATE?.activeSubTab !== "optics") return;
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => _optDrawMainCanvas(), 120);
  });
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => {
      if (window.TOPO_RASHBA_STATE?.activeSubTab === "optics") _optDrawMainCanvas();
    });
  }
  S.bound = true;
}
window.initOptSweepTab = initOptSweepTab;

// ============================================================================
// 6. Export Suite: Copy HD PNG, Copy TSV, PNG, CSV & Multi-Sheet Excel (.xlsx)
// ============================================================================

function _optBuildSweepExportTable() {
  const S = window.OPTICS_SWEEP_STATE;
  const headers = [
    "Case", `${S.paramName} (${S.paramUnit})`,
    "eps_par_active", "eps_perp_active", "Delta_eps", "Aniso_ratio",
    "eps_par_cell", "eps_perp_cell", "eps0_par", "eps0_perp",
    "Birefringence_dn0", "Birefringence_550nm", "Eg_opt_par_eV", "Eg_opt_perp_eV", "DFT_Gap_eV",
    "r0_Ang", "alpha2D_Ang", "Peak_A2D_pct", "N_eff_e", "KK_Coverage_pct",
    "Max_alpha_cm-1", "e11_2D_1e-10Cm", "d11_pCN", "d31_pCN", "d33_pCN"
  ];
  const rows = S.cases.map(c => {
    const m = c.metrics;
    const pz = m.piezoSummary;
    const f = (v, d = 4) => Number.isFinite(v) ? Number(v.toFixed(d)) : "";
    return [
      c.name, Number(_optCleanZero(c.paramVal, 6)),
      f(m.epsParActive), f(m.epsPerpActive), f(m.deltaEps), f(m.anisoRatio, 3),
      f(m.epsParCellInf), f(m.epsPerpCellInf), f(m.eps0ParActive), f(m.eps0PerpActive),
      f(m.birefStatic2D), f(m.birefVis550), f(m.egOptPar), f(m.egOptPerp), f(m.dftGapEv),
      f(m.r0Ang, 3), f(m.alpha2dAng, 4), f(m.maxAbs2dPct, 3), f(m.nEffMax, 3),
      Number.isFinite(m.kkCoverageRatio) ? Number((m.kkCoverageRatio * 100).toFixed(1)) : "",
      Number.isFinite(m.maxAlphaActive) ? Math.round(m.maxAlphaActive) : "",
      pz ? f(pz.e11_2d) : "", pz ? f(pz.d11_pCN) : "", pz ? f(pz.d31_pCN) : "", pz ? f(pz.d33_pCN) : ""
    ];
  });
  return { title: "CASTEP Optical & Dielectric Sweep", headers, rows };
}

async function copyOptSweepImageHD() {
  const canvas = document.getElementById("opt-main-canvas");
  if (!canvas || !window.OPTICS_SWEEP_STATE.cases.length) return;
  try {
    const blob = await new Promise(res => canvas.toBlob(res, "image/png"));
    if (blob && navigator.clipboard && window.ClipboardItem) {
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
      if (typeof showToast === "function") showToast("Copied High-DPI Optical & Dielectric figure to clipboard!", "success");
      return;
    }
  } catch (_) {}
  exportOptSweepPNG();
}
window.copyOptSweepImageHD = copyOptSweepImageHD;

async function copyOptSweepTSV() {
  if (!window.OPTICS_SWEEP_STATE.cases.length) return;
  const tbl = _optBuildSweepExportTable();
  const tsv = [tbl.headers.join("\t"), ...tbl.rows.map(r => r.join("\t"))].join("\n");
  try {
    await navigator.clipboard.writeText(tsv);
    if (typeof showToast === "function") showToast(`Copied ${tbl.rows.length} Optical/Dielectric sweep rows (TSV)!`, "success");
  } catch {
    if (typeof showToast === "function") showToast(`Prepared ${tbl.rows.length} rows.`, "info");
  }
}
window.copyOptSweepTSV = copyOptSweepTSV;

function exportOptSweepPNG() {
  const canvas = document.getElementById("opt-main-canvas");
  const S = window.OPTICS_SWEEP_STATE;
  if (!canvas || !S.cases.length) return;
  const c = S.cases[S.activeCaseIdx] || S.cases[0];
  const a = document.createElement("a");
  a.href = canvas.toDataURL("image/png");
  a.download = `${c.crys.formula}_Optics_Dielectric_${S.activeView}.png`;
  a.click();
}
window.exportOptSweepPNG = exportOptSweepPNG;

function exportOptSweepCSV() {
  const S = window.OPTICS_SWEEP_STATE;
  if (!S.cases.length) return;
  const c = S.cases[S.activeCaseIdx] || S.cases[0];
  const tbl = _optBuildSweepExportTable();
  const csv = [tbl.headers.join(","), ...tbl.rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(","))].join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  if (typeof triggerBlobDownload === "function") triggerBlobDownload(blob, `${c.crys.formula}_Optics_Dielectric_Sweep.csv`);
}
window.exportOptSweepCSV = exportOptSweepCSV;

function exportOptSweepXLSX() {
  const S = window.OPTICS_SWEEP_STATE;
  if (!S.cases.length) return;
  if (typeof buildXlsxBlob !== "function") { exportOptSweepCSV(); return; }
  const c = S.cases[S.activeCaseIdx] || S.cases[0];
  const m = c.metrics;
  const sheets = [{ name: "Optics_Dielectric_Sweep", ..._optBuildSweepExportTable() }];

  if (m.dirPar && m.dirPerp) {
    const sRows = m.hwGrid.map((w, i) => [
      Number(w.toFixed(4)),
      Number(m.dirPar.eps1[i].toFixed(5)), Number(m.dirPar.eps2[i].toFixed(5)),
      Number(m.dirPerp.eps1[i].toFixed(5)), Number(m.dirPerp.eps2[i].toFixed(5)),
      Math.round(m.dirPar.alphaCm[i]), Math.round(m.dirPerp.alphaCm[i]),
      Number(m.dirPar.abs2dPct[i].toFixed(5)), Number(m.dirPerp.abs2dPct[i].toFixed(5)),
      Number(m.dirPar.sigma2dRatio[i].toFixed(5)), Number(m.dirPerp.sigma2dRatio[i].toFixed(5)),
      Number(m.dirPar.nArr[i].toFixed(5)), Number(m.dirPerp.nArr[i].toFixed(5)),
      Number((m.dirPar.nArr[i] - m.dirPerp.nArr[i]).toFixed(5)),
      Number((m.dirPar.reflectivity[i] * 100).toFixed(4)), Number(m.dirPar.loss[i].toFixed(5)),
      Number(m.dirPar.nEffArr[i].toFixed(5))
    ]);
    sheets.push({
      name: "Active_Spectra",
      headers: [
        "Energy_eV", "eps1_par", "eps2_par", "eps1_perp", "eps2_perp",
        "alpha_par_cm-1", "alpha_perp_cm-1", "A2D_par_pct", "A2D_perp_pct",
        "sigma2D_par_s0", "sigma2D_perp_s0", "n_par", "n_perp", "Biref_dn",
        "R_par_pct", "Loss_par", "Neff_par_e"
      ],
      rows: sRows
    });
  }

  const sum = S.sweepSummary || {};
  const eoRows = [
    ["Tunability_eps_par (%)", sum.tunabilityParPct != null ? Number(sum.tunabilityParPct.toFixed(4)) : ""],
    ["Tunability_eps_perp (%)", sum.tunabilityPerpPct != null ? Number(sum.tunabilityPerpPct.toFixed(4)) : ""],
    ["Stark_dEg_dE (eV per X-unit)", sum.dEg_dE != null ? Number(sum.dEg_dE.toFixed(5)) : ""],
    ["Stark_d2Eg_dE2 (eV per X-unit^2)", sum.d2Eg_dE2 != null ? Number(sum.d2Eg_dE2.toFixed(5)) : ""],
    ["Pockels_r_eff_par_r13 (pm/V)", sum.pockelsEffPmV != null ? Number(sum.pockelsEffPmV.toFixed(4)) : ""],
    ["Pockels_r_eff_perp_r33 (pm/V)", sum.pockelsPerpPmV != null ? Number(sum.pockelsPerpPmV.toFixed(4)) : ""],
    ["Pockels_combined_r_c (pm/V)", sum.pockelsRcPmV != null ? Number(sum.pockelsRcPmV.toFixed(4)) : ""],
    ["Kerr_quadratic_s_eff (1e-20 m^2/V^2)", sum.kerrEff_1e20 != null ? Number(sum.kerrEff_1e20.toFixed(5)) : ""],
    ["Inverse_Piezo_d33_eff (pm/V)", sum.invPiezoD33_pmV != null ? Number(sum.invPiezoD33_pmV.toFixed(4)) : ""],
    ["Electrostriction_M33 (1e-20 m^2/V^2)", sum.electrostrictionM33 != null ? Number(sum.electrostrictionM33.toFixed(5)) : ""]
  ];
  sheets.push({ name: "ElectroOptic_Summary", headers: ["Sweep_Observable", "Fitted_Value"], rows: eoRows });

  if (m.piezoSummary?.eMat) {
    const pz = m.piezoSummary;
    const pRows = [];
    for (let i = 0; i < 3; i++) pRows.push([`e_${i + 1}j_2D (1e-10 C/m)`, ...pz.eMat[i].map(v => Number((v * c.crys.cLen).toFixed(5)))]);
    if (pz.dMat) {
      for (let i = 0; i < 3; i++) pRows.push([`d_${i + 1}j (pC/N)`, ...pz.dMat[i].map(v => Number(v.toFixed(5)))]);
    }
    sheets.push({ name: "Piezoelectric_Tensor", headers: ["Component", "1 (xx)", "2 (yy)", "3 (zz)", "4 (yz)", "5 (xz)", "6 (xy)"], rows: pRows });
  }

  const blob = buildXlsxBlob(sheets);
  if (blob && typeof triggerBlobDownload === "function") {
    triggerBlobDownload(blob, `${c.crys.formula}_Optics_Dielectric_Sweep.xlsx`);
    if (typeof showToast === "function") showToast(`Exported ${sheets.length}-sheet Optical & Dielectric Excel workbook!`, "success");
  }
}
window.exportOptSweepXLSX = exportOptSweepXLSX;
