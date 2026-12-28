// ============================================================================
// Publication-Grade Powder XRD, Calibration & Reciprocal Space Suite (v380)
// Phase 1 Controller:
//   - Dedicated Web Worker compute dispatcher with progress & cancel control
//   - Full Waasmaier-Kirfel (Z=1..98) + IUCr Vol. C ionic form factors,
//     wavelength-dependent anomalous dispersion (f', f''), & Neutron NPD (b_c)
//   - Interactive Site Occupancy, Oxidation State & Thermal B_iso Editor
//   - 6 Certified NIST & Crystallographic Standards + 2D DFT Vacuum-Slab Mode
//   - Instant X/Y Axis Transforms (2theta, Q, d, sin(theta)/lambda;
//     Linear %, Absolute I_abs, sqrt(I), Log10)
//   - Smart collision-avoiding (hkl) peak labels with toggleable leader lines
//   - Upgraded 2x2 Reciprocal Space Studio: Realistic 2D Area Detector
//     (beamstop, colormaps, March-Dollase azimuthal modulation), Interactive
//     Reciprocal Lattice Slice (hk0/h0l/0kl with hollow-ring absences & hover
//     tooltips), Form Factor f0(s) + (f', f'') plot, and |F_hkl| / Cake I(chi)
// ============================================================================

const XRD_SIM_STATE = {
  subView: "powder",
  cases: [],
  activeCaseId: null,
  expData: null,
  sortCol: "twoTheta",
  sortDir: "asc",
  hoverInfo: null,
  saedHoverNode: null,
  dragBound: false,
  mouseBound: false,
  initialized: false,
  nextId: 1,
  worker: null,
  workerJobId: 0,
  workerBusy: false,
  workerBusyTimer: null
};
window.XRD_SIM_STATE = XRD_SIM_STATE;

function _xrdSD() {
  return window.XRD_SCATTERING_DATA;
}

// ============================================================================
// 1. Element, Metric Tensor & Crystallography Normalization Helpers
// ============================================================================

function _xrdCleanElementSymbol(raw) {
  const SD = _xrdSD();
  if (SD) return SD.cleanElementSymbol(raw);
  const s = String(raw || "").trim();
  const m = s.match(/^([A-Za-z]{1,2})/);
  return m ? (m[1][0].toUpperCase() + (m[1][1] ? m[1][1].toLowerCase() : "")) : "C";
}

function _xrdAtomicFormFactor(speciesOrEl, sInvA, useIonic = true) {
  const SD = _xrdSD();
  if (SD) return SD.evalFormFactor(speciesOrEl, sInvA, useIonic);
  return 6 * Math.exp(-2.5 * sInvA * sInvA);
}

function _xrdCellParamsToVectors(a, b, c, alpha, beta, gamma) {
  const deg = Math.PI / 180;
  const al = alpha * deg, be = beta * deg, ga = gamma * deg;
  const ax = a, ay = 0, az = 0;
  const bx = b * Math.cos(ga);
  const by = b * Math.sin(ga);
  const bz = 0;
  const cx = c * Math.cos(be);
  const cy = (Math.abs(Math.sin(ga)) > 1e-8)
    ? c * (Math.cos(al) - Math.cos(be) * Math.cos(ga)) / Math.sin(ga)
    : 0;
  const czSq = Math.max(1e-8, c * c - cx * cx - cy * cy);
  const cz = Math.sqrt(czSq);
  return [[ax, ay, az], [bx, by, bz], [cx, cy, cz]];
}

function _xrdVectorsToCellParams(vecs) {
  const dot = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
  const norm = u => Math.sqrt(dot(u, u));
  const v0 = vecs[0], v1 = vecs[1], v2 = vecs[2];
  const a = norm(v0), b = norm(v1), c = norm(v2);
  const rad = 180 / Math.PI;
  const clamp = x => Math.max(-1, Math.min(1, x));
  const alpha = Math.acos(clamp(dot(v1, v2) / (b * c))) * rad;
  const beta  = Math.acos(clamp(dot(v0, v2) / (a * c))) * rad;
  const gamma = Math.acos(clamp(dot(v0, v1) / (a * b))) * rad;
  return { a, b, c, alpha, beta, gamma };
}

function _xrdInferCrystalSystem(a, b, c, alpha, beta, gamma) {
  const eq = (x, y) => Math.abs(x - y) < 0.015;
  const eqA = (x, y) => Math.abs(x - y) < 0.35;
  const all90 = eqA(alpha, 90) && eqA(beta, 90) && eqA(gamma, 90);
  if (all90 && eq(a, b) && eq(b, c)) return "Cubic";
  if (all90 && eq(a, b)) return "Tetragonal";
  if (all90) return "Orthorhombic";
  if (eq(a, b) && eqA(alpha, 90) && eqA(beta, 90) && eqA(gamma, 120)) return "Hexagonal";
  if (eq(a, b) && eq(b, c) && eqA(alpha, beta) && eqA(beta, gamma)) return "Trigonal";
  if ((eqA(alpha, 90) && eqA(gamma, 90)) || (eqA(alpha, 90) && eqA(beta, 90))) return "Monoclinic";
  return "Triclinic";
}

function _xrdReciprocalBasis(vectors) {
  const [a1, a2, a3] = vectors;
  const cross = (u, v) => [
    u[1] * v[2] - u[2] * v[1],
    u[2] * v[0] - u[0] * v[2],
    u[0] * v[1] - u[1] * v[0]
  ];
  const dot = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
  const a2xa3 = cross(a2, a3);
  const vSigned = dot(a1, a2xa3);
  const volume = Math.abs(vSigned);
  if (volume < 1e-6) return null;
  const invV = 1 / vSigned;
  return {
    b1: a2xa3.map(x => x * invV),
    b2: cross(a3, a1).map(x => x * invV),
    b3: cross(a1, a2).map(x => x * invV),
    volume
  };
}

function _xrdExtractSweepX(filename) {
  const base = String(filename || "").replace(/^.*[\\/]/, "").replace(/\.[^/.]+$/, "");
  const m = base.match(/([+-]?\d+(?:\.\d+)?)\s*(?:v_a|vpa|gpa|k|c|nm|pct|a|ang)?$/i)
    || base.match(/(?:e|efield|ef|p|strain|eps|temp|t|step|frame)[_\-=]?([+-]?\d+(?:\.\d+)?)/i)
    || base.match(/([+-]?\d+(?:\.\d+)?)/);
  return m ? parseFloat(m[1]) : NaN;
}

function _xrdFormatFormula(atoms) {
  if (!atoms || !atoms.length) return "Crystal";
  const counts = new Map();
  atoms.forEach(a => {
    const occ = Number.isFinite(a.occ) ? a.occ : 1;
    if (occ <= 0) return;
    const el = _xrdCleanElementSymbol(a.element);
    counts.set(el, (counts.get(el) || 0) + occ);
  });
  if (!counts.size) return "Crystal";
  const gcd = (x, y) => y < 1e-6 ? x : gcd(y, x % y);
  const ints = [];
  counts.forEach(v => { if (Math.abs(v - Math.round(v)) < 0.02) ints.push(Math.max(1, Math.round(v))); });
  let div = 1;
  if (ints.length === counts.size && ints.length > 0) {
    div = ints.reduce((g, v) => gcd(g, v), ints[0]);
  }
  const anionOrder = { Si: 1, B: 2, C: 3, Ge: 4, As: 5, Sb: 6, P: 7, N: 8, H: 9, Te: 10, Se: 11, S: 12, I: 13, Br: 14, Cl: 15, O: 16, F: 17 };
  const hasC = counts.has("C"), hasH = counts.has("H");
  const syms = Array.from(counts.keys()).sort((a, b) => {
    if (hasC && hasH) {
      if (a === "C") return -1;
      if (b === "C") return 1;
      if (a === "H") return -1;
      if (b === "H") return 1;
    }
    const ra = anionOrder[a] || 0, rb = anionOrder[b] || 0;
    if (ra !== rb) return ra - rb;
    return a.localeCompare(b);
  });
  return syms.map(s => {
    const n = counts.get(s) / (div || 1);
    const rounded = Math.abs(n - Math.round(n)) < 0.02 ? Math.round(n) : Number(n.toFixed(2));
    return rounded === 1 ? s : `${s}${rounded}`;
  }).join("");
}

function _xrdComputeDensityGcm3(atoms, volA3) {
  if (!atoms || !atoms.length || !(volA3 > 0)) return 0;
  const SD = _xrdSD();
  let massAmu = 0;
  atoms.forEach(a => {
    const occ = Number.isFinite(a.occ) ? a.occ : 1;
    if (occ <= 0) return;
    const sym = _xrdCleanElementSymbol(a.element);
    const m = SD ? SD.getAtomicWeight(sym)
      : (typeof ELEMENT_BY_SYMBOL !== "undefined" && ELEMENT_BY_SYMBOL[sym]?.m ? ELEMENT_BY_SYMBOL[sym].m : 12.011);
    massAmu += m * occ;
  });
  return (massAmu * 1.6605390666) / volA3;
}

function _xrdNormalizeCrystalObject(raw, fallbackName = "Crystal", rawText = "") {
  if (!raw || !Array.isArray(raw.atoms) || !raw.atoms.length) return null;
  let vecs = Array.isArray(raw.vectors) && raw.vectors.length === 3 ? raw.vectors : null;
  const a = Number(raw.a), b = Number(raw.b), c = Number(raw.c);
  const alpha = Number(raw.alpha) || 90, beta = Number(raw.beta) || 90, gamma = Number(raw.gamma) || 90;
  if (!vecs && a > 0 && b > 0 && c > 0) vecs = _xrdCellParamsToVectors(a, b, c, alpha, beta, gamma);
  if (!vecs) return null;
  const lat = _xrdVectorsToCellParams(vecs);
  const recip = _xrdReciprocalBasis(vecs);
  if (!recip) return null;

  const SD = _xrdSD();
  const mod1 = v => {
    let r = v - Math.floor(v);
    if (r >= 0.9999995) r = 0;
    return r;
  };

  const normAtoms = raw.atoms.map((at, idx) => {
    const rawSym = at.type_symbol || at.symbol || at.element || at.label || "C";
    const sym = _xrdCleanElementSymbol(at.element || rawSym);
    const ionSymbol = SD ? (SD.normalizeIonSymbol(at.ionSymbol || at.type_symbol || "") || "") : "";
    let fx = Number(at.x), fy = Number(at.y), fz = Number(at.z);
    if (!Number.isFinite(fx) && Number.isFinite(at.cx)) {
      const rx = Number(at.cx) || 0, ry = Number(at.cy) || 0, rz = Number(at.cz) || 0;
      fx = rx * recip.b1[0] + ry * recip.b1[1] + rz * recip.b1[2];
      fy = rx * recip.b2[0] + ry * recip.b2[1] + rz * recip.b2[2];
      fz = rx * recip.b3[0] + ry * recip.b3[1] + rz * recip.b3[2];
    }
    if (!Number.isFinite(fx)) fx = 0;
    if (!Number.isFinite(fy)) fy = 0;
    if (!Number.isFinite(fz)) fz = 0;

    const occRaw = at.occupancy !== undefined ? Number(at.occupancy) : (at.occ !== undefined ? Number(at.occ) : 1.0);
    const occ = Number.isFinite(occRaw) ? Math.max(0, Math.min(1, occRaw)) : 1.0;

    let bSite = null;
    if (Number.isFinite(Number(at.b_iso)) && Number(at.b_iso) > 0) {
      bSite = Number(at.b_iso);
    } else if (Number.isFinite(Number(at.bSite)) && Number(at.bSite) > 0) {
      bSite = Number(at.bSite);
    } else {
      const uisoRaw = Number(at.uiso);
      if (Number.isFinite(uisoRaw) && uisoRaw > 0 && uisoRaw < 2.0) {
        bSite = Math.round(8 * Math.PI * Math.PI * uisoRaw * 10000) / 10000;
      }
    }
    const siteLabel = at.site_label || at.label || `${sym}${idx + 1}`;
    return {
      element: sym,
      ionSymbol,
      type_symbol: ionSymbol || sym,
      siteLabel,
      x: mod1(fx), y: mod1(fy), z: mod1(fz),
      occ,
      bSite
    };
  });

  if (!normAtoms.length) return null;

  const crystalSystem = raw.crystal_system || raw.crystalSystem ||
    _xrdInferCrystalSystem(lat.a, lat.b, lat.c, lat.alpha, lat.beta, lat.gamma);
  const spaceGroup = raw.space_group || raw.spaceGroup || "P 1 (1)";
  const spaceGroupIt = Number(raw.space_group_it || raw.spaceGroupIt) ||
    (String(spaceGroup).match(/\((\d+)\)/) ? parseInt(String(spaceGroup).match(/\((\d+)\)/)[1], 10) : 1);
  const formula = _xrdFormatFormula(normAtoms);
  const zUnits = Number(raw.formula_units_Z || raw.formulaUnitsZ) || 1;
  const density = _xrdComputeDensityGcm3(normAtoms, recip.volume);

  return {
    name: raw.name || fallbackName || formula,
    formula,
    crystalSystem,
    spaceGroup,
    spaceGroupIt,
    formulaUnitsZ: zUnits,
    a: lat.a, b: lat.b, c: lat.c,
    alpha: lat.alpha, beta: lat.beta, gamma: lat.gamma,
    volume: recip.volume,
    density,
    vectors: vecs,
    recip,
    atoms: normAtoms,
    origAtoms: normAtoms.map(a => ({ ...a })),
    rawText
  };
}

function parseXrdStructureText(text, filename) {
  const low = String(filename || "").toLowerCase();
  if (low.endsWith(".cif") && typeof parseCifFullCrystal === "function") {
    try {
      const c = parseCifFullCrystal(text, filename);
      const norm = _xrdNormalizeCrystalObject(c, filename, text);
      if (norm) return norm;
    } catch (_) {}
  }
  if (typeof parsePostDataStructureFile === "function") {
    try {
      const p = parsePostDataStructureFile(text, filename);
      const norm = _xrdNormalizeCrystalObject(p, filename, text);
      if (norm) return norm;
    } catch (_) {}
  }
  return null;
}

// ============================================================================
// 2. Simulation Parameters & Dedicated Web Worker Compute Dispatcher
// ============================================================================

function getXrdSimulationParams() {
  const SD = _xrdSD();
  const presets = SD ? SD.ANODE_PRESETS : (window.XRD_ANODE_PRESETS || {});
  const anodeKey = document.getElementById("xrd-anode")?.value || "Cu_Ka1";
  const preset = presets[anodeKey] || presets.Cu_Ka1 || { label: "Cu Kα₁", ka1: 1.540598, ka2: null, ratio: 0, mode: "xray" };
  const lambdaInput = parseFloat(document.getElementById("xrd-lambda")?.value);
  const isCustomOrTunable = anodeKey === "custom" || anodeKey === "synchrotron" || anodeKey === "neutron";
  const lambda1 = (isCustomOrTunable && Number.isFinite(lambdaInput) && lambdaInput > 0.04)
    ? lambdaInput : preset.ka1;
  const radiationMode = preset.mode === "neutron" ? "neutron" : "xray";

  const twoThetaMin = Math.max(0.5, Math.min(165, parseFloat(document.getElementById("xrd-2t-min")?.value) || 5));
  const twoThetaMax = Math.max(twoThetaMin + 5, Math.min(175, parseFloat(document.getElementById("xrd-2t-max")?.value) || 110));
  const step = Math.max(0.002, Math.min(0.25, parseFloat(document.getElementById("xrd-step")?.value) || 0.02));
  const zeroShift = Math.max(-5, Math.min(5, parseFloat(document.getElementById("xrd-zero-shift")?.value) || 0));
  const displacementMm = Math.max(-5, Math.min(5, parseFloat(document.getElementById("xrd-disp-mm")?.value) || 0));
  const lpMode = document.getElementById("xrd-lp-mode")?.value || "bragg_brentano";
  const mono2tM = Math.max(2, Math.min(120, parseFloat(document.getElementById("xrd-mono-2tm")?.value) || 26.57));
  const muR = Math.max(0, Math.min(6, parseFloat(document.getElementById("xrd-cap-mur")?.value) || 0.5));

  const profileShape = document.getElementById("xrd-profile-shape")?.value || "tch_pvoigt";
  const eta = Math.max(0, Math.min(1, parseFloat(document.getElementById("xrd-eta")?.value) ?? 0.35));
  const pearsonM = Math.max(1, Math.min(20, parseFloat(document.getElementById("xrd-pearson-m")?.value) || 2.0));
  const useCaglioti = document.getElementById("xrd-use-caglioti")?.checked !== false;
  const fwhmInst = Math.max(0.01, Math.min(4.0, parseFloat(document.getElementById("xrd-fwhm")?.value) || 0.14));
  const uvwU = parseFloat(document.getElementById("xrd-uvw-u")?.value);
  const uvwV = parseFloat(document.getElementById("xrd-uvw-v")?.value);
  const uvwW = parseFloat(document.getElementById("xrd-uvw-w")?.value);
  const sizeNm = Math.max(0, Math.min(2000, parseFloat(document.getElementById("xrd-size-nm")?.value) || 0));
  const strainPct = Math.max(0, Math.min(5.0, parseFloat(document.getElementById("xrd-strain-pct")?.value) || 0));
  const bIso = Math.max(0, Math.min(15, parseFloat(document.getElementById("xrd-biso")?.value) ?? 0.5));

  const fcjAsym = Boolean(document.getElementById("xrd-fcj-asym")?.checked);
  const fcjSL = Math.max(0.002, Math.min(0.08, parseFloat(document.getElementById("xrd-fcj-sl")?.value) || 0.022));
  const fcjHL = Math.max(0.002, Math.min(0.08, parseFloat(document.getElementById("xrd-fcj-hl")?.value) || 0.022));

  const marchR = Math.max(0.15, Math.min(4.0, parseFloat(document.getElementById("xrd-march-r")?.value) || 1.0));
  const prefStr = document.getElementById("xrd-pref-hkl")?.value || "0,0,1";
  const prefNums = prefStr.split(/[\s,;]+/).map(Number).filter(Number.isFinite);
  const prefHkl = prefNums.length === 3 && (prefNums[0] || prefNums[1] || prefNums[2]) ? prefNums : [0, 0, 1];
  const mergeSym = document.getElementById("xrd-merge-sym")?.checked !== false;
  const useIonic = document.getElementById("xrd-use-ionic")?.checked !== false;
  const useAnomalous = document.getElementById("xrd-use-anomalous")?.checked !== false;
  const slabMode = document.getElementById("xrd-slab-mode")?.value || "off";

  let anodeLabel = preset.label;
  if (anodeKey === "synchrotron") {
    const kev = (SD ? SD.HC_KEV_A : 12.39842) / lambda1;
    anodeLabel = `Synchrotron ${kev.toFixed(2)} keV`;
  } else if (anodeKey === "neutron") {
    anodeLabel = `Neutron NPD (λ=${lambda1.toFixed(3)} Å)`;
  } else if (anodeKey === "custom") {
    anodeLabel = `Custom X-Ray (${lambda1.toFixed(4)} Å)`;
  }

  return {
    anodeKey, anodeLabel, radiationMode,
    lambda1, lambda2: preset.ka2, ka2Ratio: preset.ratio || 0,
    twoThetaMin, twoThetaMax, step, zeroShift, displacementMm, gonioRadiusMm: 240.0,
    lpMode, mono2tM, muR,
    profileShape, eta, pearsonM, useCaglioti, fwhmInst,
    u: Number.isFinite(uvwU) ? uvwU : 0.008,
    v: Number.isFinite(uvwV) ? uvwV : -0.004,
    w: Number.isFinite(uvwW) ? uvwW : 0.012,
    sizeNm, strainPct, bIso,
    fcjAsym, fcjSL, fcjHL,
    marchR, prefHkl, mergeSym, useIonic, useAnomalous, slabMode
  };
}

function _xrdPeakFwhm(twoThetaDeg, params, lambdaUse) {
  if (window.XRD_PHYSICS_ENGINE && typeof window.XRD_PHYSICS_ENGINE.evalProfileFwhm === "function") {
    return window.XRD_PHYSICS_ENGINE.evalProfileFwhm(twoThetaDeg, params, lambdaUse);
  }
  return params.fwhmInst || 0.14;
}

function _setXrdWorkerPill(mode, text = "") {
  const pill = document.getElementById("xrd-worker-pill");
  if (!pill) return;
  if (mode === "busy") {
    pill.className = "xrd-worker-pill is-busy";
    pill.innerHTML = `⏳ ${escapeHtml(text || "Computing in Web Worker…")} <button type="button" class="xrd-worker-cancel-btn" onclick="cancelXrdWorkerJob()">✕ Cancel</button>`;
  } else if (mode === "error") {
    pill.className = "xrd-worker-pill";
    pill.textContent = `⚠ ${text || "Worker fallback"}`;
  } else {
    pill.className = "xrd-worker-pill is-ready";
    pill.textContent = text || "⚡ Worker ready";
  }
}

function _ensureXrdWorker() {
  if (XRD_SIM_STATE.worker) return XRD_SIM_STATE.worker;
  if (typeof Worker === "undefined" || window.location.protocol === "file:") return null;
  try {
    const w = new Worker("xrd_physics_worker.js?v=380");
    w.onmessage = _onXrdWorkerMessage;
    w.onerror = () => {
      try { w.terminate(); } catch (_) {}
      XRD_SIM_STATE.worker = null;
      _setXrdWorkerPill("error", "Main-thread fallback");
    };
    XRD_SIM_STATE.worker = w;
    return w;
  } catch (_) {
    return null;
  }
}

function cancelXrdWorkerJob() {
  if (XRD_SIM_STATE.worker) {
    try { XRD_SIM_STATE.worker.terminate(); } catch (_) {}
    XRD_SIM_STATE.worker = null;
  }
  XRD_SIM_STATE.workerJobId++;
  XRD_SIM_STATE.workerBusy = false;
  if (XRD_SIM_STATE.workerBusyTimer) {
    clearTimeout(XRD_SIM_STATE.workerBusyTimer);
    XRD_SIM_STATE.workerBusyTimer = null;
  }
  _setXrdWorkerPill("ready", "⚡ Cancelled");
}
window.cancelXrdWorkerJob = cancelXrdWorkerJob;

function _onXrdWorkerMessage(ev) {
  const msg = ev.data || {};
  if (msg.jobId !== XRD_SIM_STATE.workerJobId) return; // Stale superseded job

  if (msg.type === "progress") {
    _setXrdWorkerPill("busy", `Worker ${msg.done + 1}/${msg.total}: ${msg.currentName || ""}`);
  } else if (msg.type === "result") {
    XRD_SIM_STATE.workerBusy = false;
    if (XRD_SIM_STATE.workerBusyTimer) {
      clearTimeout(XRD_SIM_STATE.workerBusyTimer);
      XRD_SIM_STATE.workerBusyTimer = null;
    }
    const map = new Map();
    (msg.results || []).forEach(r => map.set(r.id, r.sim));
    XRD_SIM_STATE.cases.forEach(c => {
      if (map.has(c.id)) {
        const sim = map.get(c.id);
        if (sim) sim.crystal = c.crystal;
        c.sim = sim;
      }
    });
    const active = _xrdGetActiveCase();
    const nRef = active?.sim ? active.sim.allowedCount : 0;
    _setXrdWorkerPill("ready", `⚡ Worker ready · ${nRef} peaks`);
    _syncXrdSlabBanner();
    renderXrdCasesList();
    renderXrdSiteEditor();
    renderXrdPlotAndTables();
  } else if (msg.type === "error") {
    XRD_SIM_STATE.workerBusy = false;
    _setXrdWorkerPill("error", msg.message || "Worker error");
  }
}

function recomputeAndRenderXrd() {
  const params = getXrdSimulationParams();
  if (!XRD_SIM_STATE.cases.length) {
    _setXrdWorkerPill("ready", "⚡ Worker ready");
    _syncXrdSlabBanner();
    renderXrdCasesList();
    renderXrdSiteEditor();
    renderXrdPlotAndTables();
    return;
  }

  const jobId = ++XRD_SIM_STATE.workerJobId;
  const worker = _ensureXrdWorker();
  if (worker) {
    XRD_SIM_STATE.workerBusy = true;
    if (XRD_SIM_STATE.workerBusyTimer) clearTimeout(XRD_SIM_STATE.workerBusyTimer);
    XRD_SIM_STATE.workerBusyTimer = setTimeout(() => {
      if (XRD_SIM_STATE.workerBusy && XRD_SIM_STATE.workerJobId === jobId) {
        _setXrdWorkerPill("busy", `Computing ${XRD_SIM_STATE.cases.length} structure(s)…`);
      }
    }, 55);

    const payloadCases = XRD_SIM_STATE.cases.map(c => ({
      id: c.id,
      name: c.name,
      crystal: {
        name: c.crystal.name,
        formula: c.crystal.formula,
        spaceGroup: c.crystal.spaceGroup,
        spaceGroupIt: c.crystal.spaceGroupIt,
        a: c.crystal.a, b: c.crystal.b, c: c.crystal.c,
        volume: c.crystal.volume,
        recip: c.crystal.recip,
        atoms: c.crystal.atoms
      }
    }));
    worker.postMessage({ type: "simulate_batch", jobId, cases: payloadCases, params });
    return;
  }

  // Fallback synchronous execution when Web Workers are unavailable (e.g. file://)
  const eng = window.XRD_PHYSICS_ENGINE;
  if (eng && typeof eng.simulateXrdCrystal === "function") {
    XRD_SIM_STATE.cases.forEach(c => {
      const sim = eng.simulateXrdCrystal(c.crystal, params);
      if (sim) sim.crystal = c.crystal;
      c.sim = sim;
    });
  }
  _syncXrdSlabBanner();
  renderXrdCasesList();
  renderXrdSiteEditor();
  renderXrdPlotAndTables();
}
window.recomputeAndRenderXrd = recomputeAndRenderXrd;

function _syncXrdSlabBanner() {
  const banner = document.getElementById("xrd-slab-banner");
  const c = _xrdGetActiveCase();
  const slab = c?.sim?.slabInfo;
  if (!banner) return;
  if (slab && slab.isSlab) {
    const suppressed = c.sim.suppressedSlabCount || 0;
    const mode = c.sim.params?.slabMode || "off";
    banner.style.display = "block";
    banner.innerHTML = `<strong>2D DFT slab detected:</strong> ${slab.vacuumGapA.toFixed(1)} Å vacuum along <strong>${slab.axis}</strong> (slab ≈ ${slab.slabThicknessA.toFixed(1)} Å).${mode !== "off" ? ` Filtered ${suppressed} vacuum/out-of-plane Miller nodes.` : " Switch filter below to suppress artificial vacuum (00l) peaks or isolate GIXRD (hk0)."}`;
  } else {
    banner.style.display = "none";
  }
}

// ============================================================================
// 3. Multi-Format Loaders, Standards, Site Editor & UI Event Handlers
// ============================================================================

async function handleXrdFilesUpload(event, append = true, isFolder = false) {
  const rawFiles = Array.from(event?.target?.files || []);
  if (event?.target) event.target.value = "";
  const supportedRe = /\.(cif|cell|xsd|castep|msi|car|vasp|xyz|extxyz)$/i;
  const vaspNameRe = /^(poscar|contcar)($|[._\-])/i;
  let files = rawFiles.filter(f => {
    const n = f.name || "";
    return supportedRe.test(n) || vaspNameRe.test(n);
  });
  if (!files.length) {
    if (typeof showToast === "function") showToast("No supported structure files (*.cif, *.cell, *.xsd, *.castep, *.msi, *.car, POSCAR, *.xyz) found.", "warning");
    return;
  }

  if (isFolder) {
    const main = files.filter(f => !/_(bandstr|dos|optics|efield|phonon)\.(cell|castep)$/i.test(f.name));
    if (main.length) files = main;
    const prio = (name) => {
      const low = name.toLowerCase();
      if (low.endsWith(".cif")) return 1;
      if (low.endsWith(".xsd")) return 2;
      if (low.endsWith(".castep")) return 3;
      if (low.endsWith(".cell")) return 4;
      if (low.endsWith(".msi")) return 5;
      if (low.endsWith(".car")) return 6;
      if (low.endsWith(".vasp") || vaspNameRe.test(low)) return 7;
      return 8;
    };
    const byStem = new Map();
    files.forEach(f => {
      const rel = (f.webkitRelativePath || f.name).replace(/\\/g, "/");
      const stemKey = rel.replace(/\.[^/.]+$/, "").toLowerCase();
      const prev = byStem.get(stemKey);
      if (!prev || prio(f.name) < prio(prev.name)) byStem.set(stemKey, f);
    });
    files = Array.from(byStem.values());
  }

  if (!append || XRD_SIM_STATE.cases.every(c => c.isDemo)) XRD_SIM_STATE.cases = [];

  let added = 0;
  for (const f of files) {
    const text = await f.text();
    const crystal = parseXrdStructureText(text, f.name);
    if (!crystal) continue;
    const dispName = f.webkitRelativePath ? f.webkitRelativePath.replace(/^[^/]+\//, "") : f.name;
    const xVal = _xrdExtractSweepX(f.name);
    const id = `xrd_${XRD_SIM_STATE.nextId++}`;
    XRD_SIM_STATE.cases.push({
      id, name: dispName,
      xVal: Number.isFinite(xVal) ? xVal : XRD_SIM_STATE.cases.length,
      checked: true, isDemo: false, crystal, sim: null
    });
    XRD_SIM_STATE.activeCaseId = id;
    added++;
  }

  if (!added) {
    if (typeof showToast === "function") showToast("Could not parse atomic structure from selected file(s).", "warning");
    return;
  }
  if (XRD_SIM_STATE.cases.length > 1 && XRD_SIM_STATE.cases.every(c => Number.isFinite(c.xVal))) {
    XRD_SIM_STATE.cases.sort((a, b) => a.xVal - b.xVal);
  }
  recomputeAndRenderXrd();
  if (typeof showToast === "function") showToast(`📡 Loaded ${added} crystal structure${added > 1 ? "s" : ""} for XRD analysis.`, "success");
}
window.handleXrdFilesUpload = handleXrdFilesUpload;

function importXrdFromLibrarySelect() {
  populateXrdLibrarySelect();
  const sel = document.getElementById("xrd-library-select");
  const idx = sel && sel.value !== "" ? Number(sel.value) : 0;
  const list = Array.isArray(window.STATE?.structures) ? window.STATE.structures : [];
  if (!list.length) {
    if (typeof showToast === "function") showToast("No crystal structures are currently loaded in the Library.", "warning");
    return;
  }
  const s = list[idx] || list[0];
  let crystal = null;
  if (s.cif_content || s.raw_cif) crystal = parseXrdStructureText(s.cif_content || s.raw_cif, (s.name || "Library") + ".cif");
  if (!crystal && (s.poscar_text || s.poscar_content)) crystal = parseXrdStructureText(s.poscar_text || s.poscar_content, (s.name || "POSCAR") + ".vasp");
  if (!crystal && Array.isArray(s.atoms) && s.atoms.length) crystal = _xrdNormalizeCrystalObject(s, s.name || s.chemical_formula || "Library Crystal", "");
  if (!crystal) {
    if (typeof showToast === "function") showToast("Selected library entry lacks valid coordinates.", "warning");
    return;
  }
  if (XRD_SIM_STATE.cases.every(c => c.isDemo)) XRD_SIM_STATE.cases = [];
  const id = `xrd_${XRD_SIM_STATE.nextId++}`;
  XRD_SIM_STATE.cases.push({
    id, name: `${s.structural_id ? s.structural_id + " · " : ""}${s.name || crystal.formula}`,
    xVal: XRD_SIM_STATE.cases.length, checked: true, isDemo: false, crystal, sim: null
  });
  XRD_SIM_STATE.activeCaseId = id;
  recomputeAndRenderXrd();
  if (typeof showToast === "function") showToast(`💎 Imported "${crystal.formula}" into XRD Simulator.`, "success");
}
window.importXrdFromLibrarySelect = importXrdFromLibrarySelect;

function importXrdFromCifText(name, cifText) {
  if (!cifText) return;
  if (typeof initXrdSimulatorTab === "function") initXrdSimulatorTab();
  const crystal = parseXrdStructureText(cifText, `${name || "Prototype"}.cif`);
  if (!crystal) {
    if (typeof showToast === "function") showToast("Could not parse prototype CIF for XRD simulation.", "warning");
    return;
  }
  if (XRD_SIM_STATE.cases.every(c => c.isDemo)) XRD_SIM_STATE.cases = [];
  const id = `xrd_${XRD_SIM_STATE.nextId++}`;
  XRD_SIM_STATE.cases.push({
    id, name: `${name || crystal.formula}`,
    xVal: XRD_SIM_STATE.cases.length, checked: true, isDemo: false, crystal, sim: null
  });
  XRD_SIM_STATE.activeCaseId = id;
  recomputeAndRenderXrd();
  if (typeof showToast === "function") showToast(`📡 Simulating XRD for "${crystal.formula}" (${crystal.spaceGroup}).`, "success");
}
window.importXrdFromCifText = importXrdFromCifText;

function importXrdFromCastAn() {
  const studio = window.CASTEP_STUDIO_STATE;
  let crystal = null;
  if (studio && Array.isArray(studio.jobs)) {
    const job = studio.jobs.find(j => j.id === studio.activeJobId) || studio.jobs[0];
    if (job) {
      if (job.castep_text) crystal = parseXrdStructureText(job.castep_text, job.castep_file || `${job.seed || "CastAn"}.castep`);
      if (!crystal && job.xsd_text) crystal = parseXrdStructureText(job.xsd_text, job.xsd_file || `${job.seed || "CastAn"}.xsd`);
      if (!crystal && job.cell_text) crystal = parseXrdStructureText(job.cell_text, job.cell_file || `${job.seed || "CastAn"}.cell`);
    }
  }
  if (!crystal && studio?.structure) crystal = _xrdNormalizeCrystalObject(studio.structure, studio.structure.name || "CastAn Structure", "");
  if (!crystal && window.CURRENT_VIEW_CIF) {
    const cv = window.CURRENT_VIEW_CIF;
    crystal = (cv.cif_content || cv.raw_cif)
      ? parseXrdStructureText(cv.cif_content || cv.raw_cif, (cv.name || "Viewer") + ".cif")
      : _xrdNormalizeCrystalObject(cv, cv.name || "Viewer Crystal", "");
  }
  if (!crystal) {
    if (typeof showToast === "function") showToast("No crystal structure found in CastAn (load a job or open a crystal first).", "warning");
    return;
  }
  if (XRD_SIM_STATE.cases.every(c => c.isDemo)) XRD_SIM_STATE.cases = [];
  const id = `xrd_${XRD_SIM_STATE.nextId++}`;
  XRD_SIM_STATE.cases.push({
    id, name: `CastAn · ${crystal.name}`,
    xVal: XRD_SIM_STATE.cases.length, checked: true, isDemo: false, crystal, sim: null
  });
  XRD_SIM_STATE.activeCaseId = id;
  recomputeAndRenderXrd();
  if (typeof showToast === "function") showToast(`🔬 Imported "${crystal.formula}" from CastAn.`, "success");
}
window.importXrdFromCastAn = importXrdFromCastAn;

function populateXrdLibrarySelect() {
  const sel = document.getElementById("xrd-library-select");
  if (!sel) return;
  const list = Array.isArray(window.STATE?.structures) ? window.STATE.structures : [];
  const prev = sel.value;
  if (!list.length) {
    sel.innerHTML = '<option value="">(No structures in Library yet)</option>';
    return;
  }
  sel.innerHTML = list.map((s, idx) => {
    const lbl = `${s.structural_id || ""} ${s.name || s.chemical_formula || "Crystal"} (${s.space_group || s.crystal_system || ""})`.trim();
    return `<option value="${idx}">${escapeHtml(lbl)}</option>`;
  }).join("");
  if (prev !== "" && list[Number(prev)]) sel.value = prev;
}

function populateXrdDemoSelect() {
  const sel = document.getElementById("xrd-demo-select");
  const groups = window.XRD_STANDARD_GROUPS;
  if (!sel || !Array.isArray(groups) || !groups.length) return;
  const prev = sel.value;
  sel.innerHTML = groups.map(g =>
    `<optgroup label="${escapeHtml(g.label)}">${g.items.map(it =>
      `<option value="${escapeHtml(it.key)}">${escapeHtml(it.label)}</option>`
    ).join("")}</optgroup>`
  ).join("");
  if (prev && window.XRD_DEMO_CIFS?.[prev]) sel.value = prev;
}

function loadXrdDemoPreset(keyOverride = null) {
  const sel = document.getElementById("xrd-demo-select");
  const key = keyOverride || (sel ? sel.value : "si_srm640f");
  if (sel && keyOverride) sel.value = keyOverride;
  const catalog = window.XRD_DEMO_CIFS || {};
  const items = catalog[key] || catalog.si_srm640f || [];
  if (!items.length) return;

  XRD_SIM_STATE.cases = [];
  items.forEach((it, i) => {
    const crystal = parseXrdStructureText(it.cif, it.name + ".cif");
    if (!crystal) return;
    const id = `xrd_${XRD_SIM_STATE.nextId++}`;
    XRD_SIM_STATE.cases.push({
      id, name: it.name,
      xVal: Number.isFinite(it.xVal) ? it.xVal : i,
      checked: true, isDemo: true, crystal, sim: null
    });
    if (i === 0) XRD_SIM_STATE.activeCaseId = id;
  });

  // Contextual sensible defaults for specific benchmarks (preserving user freedom afterward)
  const first = items[0];
  const rInp = document.getElementById("xrd-march-r");
  const rRng = document.getElementById("xrd-march-r-range");
  if (rInp) {
    const rTarget = first.recommendedMarchR !== undefined ? first.recommendedMarchR : 1.00;
    rInp.value = rTarget.toFixed(2);
    if (rRng) rRng.value = String(rTarget);
  }
  const maxInp = document.getElementById("xrd-2t-max");
  if (maxInp && first.recommended2tMax) {
    maxInp.value = String(first.recommended2tMax);
  }
  const slabSel = document.getElementById("xrd-slab-mode");
  if (slabSel) {
    slabSel.value = key === "mos2_monolayer_slab" ? "suppress_vacuum" : "off";
  }

  if (items.length > 1 && XRD_SIM_STATE.subView === "powder" && !keyOverride) {
    switchXrdSubView("overlay");
  }
  recomputeAndRenderXrd();
}
window.loadXrdDemoPreset = loadXrdDemoPreset;

async function handleXrdExperimentalUpload(event) {
  const f = event?.target?.files?.[0];
  if (event?.target) event.target.value = "";
  if (!f) return;
  const text = await f.text();
  const xs = [], ys = [];
  let yMax = -Infinity, yMin = Infinity;
  text.split(/\r?\n/).forEach(ln => {
    const s = ln.trim();
    if (!s || s.startsWith("#") || s.startsWith("!")) return;
    const parts = s.split(/[\s,;]+/).map(Number);
    if (parts.length >= 2 && Number.isFinite(parts[0]) && Number.isFinite(parts[1])) {
      xs.push(parts[0]); ys.push(parts[1]);
      if (parts[1] > yMax) yMax = parts[1];
      if (parts[1] < yMin) yMin = parts[1];
    }
  });
  if (xs.length < 10) {
    if (typeof showToast === "function") showToast("Experimental file must contain at least 10 valid (2θ, Intensity) rows.", "warning");
    return;
  }
  const base = Math.max(0, yMin);
  const span = Math.max(1e-9, yMax - base);
  const normYs = ys.map(y => Math.max(0, ((y - base) / span) * 100));
  XRD_SIM_STATE.expData = { name: f.name, xs, ys: normYs, rawYs: ys };
  const stEl = document.getElementById("xrd-exp-status");
  if (stEl) stEl.textContent = `${f.name} (${xs.length} pts)`;
  if (XRD_SIM_STATE.subView !== "compare") switchXrdSubView("compare");
  else renderXrdPlotAndTables();
}
window.handleXrdExperimentalUpload = handleXrdExperimentalUpload;

function clearXrdExperimental() {
  XRD_SIM_STATE.expData = null;
  const stEl = document.getElementById("xrd-exp-status");
  if (stEl) stEl.textContent = "None";
  renderXrdPlotAndTables();
}
window.clearXrdExperimental = clearXrdExperimental;

function clearXrdStructures() {
  XRD_SIM_STATE.cases = [];
  XRD_SIM_STATE.activeCaseId = null;
  XRD_SIM_STATE.hoverInfo = null;
  XRD_SIM_STATE.saedHoverNode = null;
  recomputeAndRenderXrd();
}
window.clearXrdStructures = clearXrdStructures;

function setXrdActiveCase(id) {
  XRD_SIM_STATE.activeCaseId = id;
  _syncXrdSlabBanner();
  renderXrdCasesList();
  renderXrdSiteEditor();
  renderXrdPlotAndTables();
}
window.setXrdActiveCase = setXrdActiveCase;

function toggleXrdCaseChecked(id, checked) {
  const c = XRD_SIM_STATE.cases.find(x => x.id === id);
  if (c) c.checked = Boolean(checked);
  renderXrdCasesList();
  renderXrdPlotAndTables();
}
window.toggleXrdCaseChecked = toggleXrdCaseChecked;

function setAllXrdCasesChecked(val) {
  XRD_SIM_STATE.cases.forEach(c => { c.checked = Boolean(val); });
  renderXrdCasesList();
  renderXrdPlotAndTables();
}
window.setAllXrdCasesChecked = setAllXrdCasesChecked;

function updateXrdCaseXVal(id, rawVal) {
  const c = XRD_SIM_STATE.cases.find(x => x.id === id);
  const v = parseFloat(rawVal);
  if (c && Number.isFinite(v)) {
    c.xVal = v;
    renderXrdCasesTable();
    renderXrdPlotAndTables();
  }
}
window.updateXrdCaseXVal = updateXrdCaseXVal;

function deleteXrdCase(id) {
  XRD_SIM_STATE.cases = XRD_SIM_STATE.cases.filter(x => x.id !== id);
  if (XRD_SIM_STATE.activeCaseId === id) XRD_SIM_STATE.activeCaseId = XRD_SIM_STATE.cases[0]?.id || null;
  _syncXrdSlabBanner();
  renderXrdCasesList();
  renderXrdSiteEditor();
  renderXrdPlotAndTables();
}
window.deleteXrdCase = deleteXrdCase;

function sortXrdCasesByParam() {
  XRD_SIM_STATE.cases.sort((a, b) => (a.xVal || 0) - (b.xVal || 0));
  renderXrdCasesList();
  renderXrdPlotAndTables();
}
window.sortXrdCasesByParam = sortXrdCasesByParam;

// Radiation wavelength <-> photon/neutron energy synchronization
function _syncXrdEnergyFromLambda() {
  const SD = _xrdSD();
  const hc = SD ? SD.HC_KEV_A : 12.39841984;
  const anodeKey = document.getElementById("xrd-anode")?.value || "Cu_Ka1";
  const lam = parseFloat(document.getElementById("xrd-lambda")?.value) || 1.540598;
  const eInp = document.getElementById("xrd-energy-kev");
  const eLbl = document.getElementById("xrd-energy-lbl");
  if (!eInp) return;
  if (anodeKey === "neutron") {
    if (eLbl) eLbl.textContent = "Energy E_n (meV)";
    eInp.value = (81.8042 / (lam * lam)).toFixed(2);
  } else {
    if (eLbl) eLbl.textContent = "Energy E (keV)";
    eInp.value = (hc / lam).toFixed(4);
  }
}

function onXrdAnodeChange() {
  const SD = _xrdSD();
  const key = document.getElementById("xrd-anode")?.value || "Cu_Ka1";
  const preset = SD?.ANODE_PRESETS?.[key];
  const lamInp = document.getElementById("xrd-lambda");
  if (lamInp && preset && key !== "custom") {
    lamInp.value = preset.ka1.toFixed(5);
  }
  _syncXrdEnergyFromLambda();
  recomputeAndRenderXrd();
}
window.onXrdAnodeChange = onXrdAnodeChange;

function onXrdCustomLambdaChange() {
  const sel = document.getElementById("xrd-anode");
  if (sel && sel.value !== "custom" && sel.value !== "synchrotron" && sel.value !== "neutron") {
    sel.value = "custom";
  }
  _syncXrdEnergyFromLambda();
  recomputeAndRenderXrd();
}
window.onXrdCustomLambdaChange = onXrdCustomLambdaChange;

function onXrdEnergyChange() {
  const SD = _xrdSD();
  const hc = SD ? SD.HC_KEV_A : 12.39841984;
  const sel = document.getElementById("xrd-anode");
  const eVal = parseFloat(document.getElementById("xrd-energy-kev")?.value);
  const lamInp = document.getElementById("xrd-lambda");
  if (!Number.isFinite(eVal) || eVal <= 0 || !lamInp) return;
  if (sel?.value === "neutron") {
    lamInp.value = Math.sqrt(81.8042 / eVal).toFixed(5);
  } else {
    if (sel && sel.value !== "synchrotron" && sel.value !== "custom") sel.value = "synchrotron";
    lamInp.value = (hc / eVal).toFixed(5);
  }
  recomputeAndRenderXrd();
}
window.onXrdEnergyChange = onXrdEnergyChange;

function onXrdLpModeChange() {
  const mode = document.getElementById("xrd-lp-mode")?.value || "bragg_brentano";
  const row = document.getElementById("xrd-lp-extra-row");
  const mWrap = document.getElementById("xrd-mono-2tm-wrap");
  const cWrap = document.getElementById("xrd-cap-mur-wrap");
  const showMono = mode === "mono_graphite" || mode === "mono_custom";
  const showCap = mode === "debye_scherrer" || mode === "transmission";
  if (row) row.style.display = (showMono || showCap) ? "block" : "none";
  if (mWrap) mWrap.style.display = showMono ? "flex" : "none";
  if (cWrap) cWrap.style.display = showCap ? "flex" : "none";
  recomputeAndRenderXrd();
}
window.onXrdLpModeChange = onXrdLpModeChange;

function setXrdMono2tM(val) {
  const inp = document.getElementById("xrd-mono-2tm");
  if (inp) { inp.value = String(val); recomputeAndRenderXrd(); }
}
window.setXrdMono2tM = setXrdMono2tM;

function onXrdProfileShapeChange() {
  const shape = document.getElementById("xrd-profile-shape")?.value || "tch_pvoigt";
  const etaW = document.getElementById("xrd-eta-wrap");
  const pW = document.getElementById("xrd-pearson-m-wrap");
  if (etaW) etaW.style.display = shape === "pearson7" ? "none" : "flex";
  if (pW) pW.style.display = shape === "pearson7" ? "flex" : "none";
  recomputeAndRenderXrd();
}
window.onXrdProfileShapeChange = onXrdProfileShapeChange;

function onXrdCagliotiToggle() {
  const on = document.getElementById("xrd-use-caglioti")?.checked !== false;
  const cagRow = document.getElementById("xrd-caglioti-row");
  const fwhmW = document.getElementById("xrd-const-fwhm-wrap");
  if (cagRow) cagRow.style.display = on ? "grid" : "none";
  if (fwhmW) fwhmW.style.display = on ? "none" : "flex";
  recomputeAndRenderXrd();
}
window.onXrdCagliotiToggle = onXrdCagliotiToggle;

function onXrdFcjToggle() {
  const on = Boolean(document.getElementById("xrd-fcj-asym")?.checked);
  const row = document.getElementById("xrd-fcj-row");
  if (row) row.style.display = on ? "grid" : "none";
  recomputeAndRenderXrd();
}
window.onXrdFcjToggle = onXrdFcjToggle;

function syncXrdMarchR(val, src) {
  const v = Math.max(0.15, Math.min(3.5, parseFloat(val) || 1.0));
  const num = document.getElementById("xrd-march-r");
  const rng = document.getElementById("xrd-march-r-range");
  if (src === "range" && num) num.value = v.toFixed(2);
  if (src === "num" && rng) rng.value = String(Math.max(0.2, Math.min(2.5, v)));
  recomputeAndRenderXrd();
}
window.syncXrdMarchR = syncXrdMarchR;

function onXrdAxisTransformChange() {
  resetXrdViewport(true);
  renderXrdPlotAndTables();
}
window.onXrdAxisTransformChange = onXrdAxisTransformChange;

function switchXrdSubView(viewKey, btnEl = null) {
  XRD_SIM_STATE.subView = viewKey || "powder";
  XRD_SIM_STATE.hoverInfo = null;
  XRD_SIM_STATE.saedHoverNode = null;
  document.querySelectorAll("#tab-xrd .pd-subtab-btn").forEach(b => {
    b.classList.toggle("active", b.getAttribute("data-xrd-view") === XRD_SIM_STATE.subView);
  });
  const recipCtrl = document.getElementById("xrd-recip-controls");
  if (recipCtrl) recipCtrl.style.display = XRD_SIM_STATE.subView === "reciprocal" ? "flex" : "none";
  resetXrdViewport(true);
  renderXrdPlotAndTables();
}
window.switchXrdSubView = switchXrdSubView;

function resetXrdViewport(silent = false) {
  if (typeof PlotViewportEngine !== "undefined") {
    const canvas = document.getElementById("xrd-main-canvas");
    if (canvas) PlotViewportEngine.reset(canvas, XRD_SIM_STATE.subView);
  }
  if (!silent) renderXrdPlotAndTables();
}
window.resetXrdViewport = resetXrdViewport;

function focusXrdPlotFormat() {
  if (typeof toggleCastepPlotStyleBar === "function") toggleCastepPlotStyleBar(true);
  else if (typeof showToast === "function") showToast("Plot Style Bar uses global CASTEP/Post-Data font & DPI settings.", "info");
}
window.focusXrdPlotFormat = focusXrdPlotFormat;

async function copyXrdToolShareUrl(btnEl = null) {
  const url = `${window.location.origin}${window.location.pathname}?tab=computation/other-tools/x-ray-diffraction`;
  try {
    if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(url);
    if (btnEl) {
      const old = btnEl.innerHTML;
      btnEl.innerHTML = "✅ Copied Link";
      setTimeout(() => { btnEl.innerHTML = old; }, 1500);
    }
    if (typeof showToast === "function") showToast(`🔗 Copied direct link: ${url}`, "success");
  } catch (_) {}
}
window.copyXrdToolShareUrl = copyXrdToolShareUrl;

// ============================================================================
// 4. Interactive Site Occupancy, Oxidation State & B_iso Inspector / Editor
// ============================================================================

function _xrdGroupActiveSites(crystal) {
  if (!crystal || !crystal.atoms) return [];
  const groups = new Map();
  crystal.atoms.forEach((at, idx) => {
    const key = `${at.siteLabel || at.element}|${at.element}`;
    if (!groups.has(key)) {
      groups.set(key, {
        key,
        siteLabel: at.siteLabel || at.element,
        element: at.element,
        ionSymbol: at.ionSymbol || "",
        occ: at.occ,
        bSite: at.bSite,
        rep: at,
        indices: []
      });
    }
    groups.get(key).indices.push(idx);
  });
  return Array.from(groups.values());
}

function openXrdSiteEditor() {
  const det = document.getElementById("xrd-site-editor-details");
  if (det) {
    det.open = true;
    det.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }
}
window.openXrdSiteEditor = openXrdSiteEditor;

function renderXrdSiteEditor() {
  const tbody = document.getElementById("xrd-site-editor-tbody");
  const badge = document.getElementById("xrd-site-count-badge");
  const c = _xrdGetActiveCase();
  const cr = c?.crystal;
  if (!tbody) return;
  if (!cr || !cr.atoms.length) {
    if (badge) badge.textContent = "0 sites";
    tbody.innerHTML = '<tr><td colspan="8" style="text-align:center; padding:12px; color:#64748b;">Load a structure to inspect or edit atomic sites.</td></tr>';
    return;
  }

  const SD = _xrdSD();
  const params = getXrdSimulationParams();
  const groups = _xrdGroupActiveSites(cr);
  if (badge) badge.textContent = `${groups.length} site${groups.length === 1 ? "" : "s"} (${cr.atoms.length} atoms)`;

  tbody.innerHTML = groups.map((g, gIdx) => {
    const ions = SD?.IONS_BY_ELEMENT?.[g.element] || [];
    const curIon = g.ionSymbol || "";
    const optHtml = [`<option value="" ${!curIon ? "selected" : ""}>${escapeHtml(g.element)} (neutral)</option>`]
      .concat(ions.map(ion => `<option value="${escapeHtml(ion)}" ${curIon === ion ? "selected" : ""}>${escapeHtml(ion)}</option>`))
      .join("");
    const bVal = g.bSite !== null && Number.isFinite(g.bSite) ? g.bSite : params.bIso;
    const uVal = bVal / (8 * Math.PI * Math.PI);

    let scatStr = "";
    if (params.radiationMode === "neutron") {
      const bc = SD ? SD.getNeutronScatteringLength(g.element) : 5.0;
      scatStr = `b_c = <strong>${bc >= 0 ? "+" : ""}${bc.toFixed(3)} fm</strong>`;
    } else {
      const anom = SD ? SD.getAnomalousDispersion(g.element, params.lambda1) : { fp: 0, fpp: 0 };
      const f0 = SD ? SD.evalFormFactor(curIon || g.element, 0, params.useIonic) : 0;
      scatStr = `f₀(0)=${f0.toFixed(1)} · f'=${anom.fp >= 0 ? "+" : ""}${anom.fp.toFixed(2)}, f''=${anom.fpp.toFixed(2)}`;
    }

    return `
      <tr>
        <td style="font-weight:700;">${escapeHtml(g.siteLabel)}</td>
        <td>${g.indices.length}</td>
        <td style="font-family:monospace; font-size:11px;">(${g.rep.x.toFixed(4)}, ${g.rep.y.toFixed(4)}, ${g.rep.z.toFixed(4)})</td>
        <td>
          <select class="castep-input-sm" style="height:24px; min-width:96px;"
            onchange="updateXrdSiteProp(${gIdx}, 'ion', this.value)">${optHtml}</select>
        </td>
        <td>
          <input type="number" class="castep-input-sm" style="width:68px; height:24px;" min="0" max="1" step="0.05"
            value="${g.occ.toFixed(3)}" onchange="updateXrdSiteProp(${gIdx}, 'occ', this.value)" />
        </td>
        <td>
          <input type="number" class="castep-input-sm" style="width:68px; height:24px;" min="0" max="15" step="0.05"
            value="${bVal.toFixed(2)}" onchange="updateXrdSiteProp(${gIdx}, 'biso', this.value)" />
        </td>
        <td style="font-family:monospace; color:#475569;">${uVal.toFixed(4)}</td>
        <td style="font-size:11px; color:#334155;">${scatStr}</td>
      </tr>`;
  }).join("");
}
window.renderXrdSiteEditor = renderXrdSiteEditor;

function updateXrdSiteProp(groupIdx, prop, rawVal) {
  const c = _xrdGetActiveCase();
  const cr = c?.crystal;
  if (!cr) return;
  const groups = _xrdGroupActiveSites(cr);
  const g = groups[groupIdx];
  if (!g) return;

  g.indices.forEach(idx => {
    const at = cr.atoms[idx];
    if (!at) return;
    if (prop === "ion") {
      at.ionSymbol = rawVal || "";
      at.type_symbol = at.ionSymbol || at.element;
    } else if (prop === "occ") {
      const v = parseFloat(rawVal);
      if (Number.isFinite(v)) at.occ = Math.max(0, Math.min(1, v));
    } else if (prop === "biso") {
      const v = parseFloat(rawVal);
      if (Number.isFinite(v)) at.bSite = Math.max(0, Math.min(15, v));
    }
  });
  cr.formula = _xrdFormatFormula(cr.atoms);
  cr.density = _xrdComputeDensityGcm3(cr.atoms, cr.volume);
  recomputeAndRenderXrd();
}
window.updateXrdSiteProp = updateXrdSiteProp;

function resetXrdActiveSites() {
  const c = _xrdGetActiveCase();
  const cr = c?.crystal;
  if (!cr || !cr.origAtoms) return;
  cr.atoms = cr.origAtoms.map(a => ({ ...a }));
  cr.formula = _xrdFormatFormula(cr.atoms);
  cr.density = _xrdComputeDensityGcm3(cr.atoms, cr.volume);
  recomputeAndRenderXrd();
  if (typeof showToast === "function") showToast("↺ Restored original parsed occupancy, ionic states, and B_iso.", "info");
}
window.resetXrdActiveSites = resetXrdActiveSites;

// ============================================================================
// 5. KPI Cards, Reflections Table & Comparison Summary
// ============================================================================

function _xrdGetActiveCase() {
  return XRD_SIM_STATE.cases.find(c => c.id === XRD_SIM_STATE.activeCaseId) || XRD_SIM_STATE.cases[0] || null;
}

function _xrdComputeExpComparison(sim, expData) {
  if (!sim || !expData || !expData.xs.length) return null;
  const xsS = sim.xs2t, ysS = sim.ysNorm;
  if (!xsS || !xsS.length) return null;
  const xMin = xsS[0], xMax = xsS[xsS.length - 1], step = sim.params.step;
  const interpSim = (x) => {
    if (x < xMin || x > xMax) return 0;
    const f = (x - xMin) / step;
    const i0 = Math.max(0, Math.min(xsS.length - 2, Math.floor(f)));
    const t = f - i0;
    return ysS[i0] * (1 - t) + ysS[i0 + 1] * t;
  };
  let sumAbsDiff = 0, sumObs = 0, sumSqObs = 0, sumWResid = 0, dotProd = 0, normCalcSq = 0;
  const diffXs = [], diffObs = [], diffCalc = [], diffRes = [];
  for (let i = 0; i < expData.xs.length; i++) {
    const x = expData.xs[i];
    if (x < xMin || x > xMax) continue;
    const yo = expData.ys[i];
    const yc = interpSim(x);
    const d = yo - yc;
    const w = 1 / Math.max(1.0, yo + 1.0);
    sumAbsDiff += Math.abs(d);
    sumObs += yo;
    sumSqObs += w * yo * yo;
    sumWResid += w * d * d;
    dotProd += yo * yc;
    normCalcSq += yc * yc;
    diffXs.push(x); diffObs.push(yo); diffCalc.push(yc); diffRes.push(d);
  }
  if (!diffXs.length || sumObs <= 0) return null;
  const rp = (sumAbsDiff / sumObs) * 100;
  const rwp = Math.sqrt(sumWResid / Math.max(1e-9, sumSqObs)) * 100;
  const cosSim = dotProd / (Math.sqrt(diffObs.reduce((s, v) => s + v * v, 0) * normCalcSq) || 1);
  return { rp, rwp, cosSim, diffXs, diffObs, diffCalc, diffRes };
}

function renderXrdCasesList() {
  const listEl = document.getElementById("xrd-cases-list");
  const cntEl = document.getElementById("xrd-cases-count");
  if (cntEl) cntEl.textContent = String(XRD_SIM_STATE.cases.length);
  if (!listEl) return;
  if (!XRD_SIM_STATE.cases.length) {
    listEl.innerHTML = '<div style="font-size:11px; color:#64748b; padding:6px 2px;">Load files, a folder, or a NIST standard.</div>';
    return;
  }
  const active = _xrdGetActiveCase();
  listEl.innerHTML = XRD_SIM_STATE.cases.map(c => {
    const isAct = active && c.id === active.id;
    const cr = c.crystal;
    return `
      <div class="xrd-case-row ${isAct ? "xrd-case-active" : ""}">
        <input type="radio" name="xrd-active-case" ${isAct ? "checked" : ""}
          onchange="setXrdActiveCase('${c.id}')" title="Select primary crystal to analyze" />
        <input type="checkbox" ${c.checked ? "checked" : ""}
          onchange="toggleXrdCaseChecked('${c.id}', this.checked)" title="Include in Multi-Phase Overlay" />
        <div class="xrd-case-meta" onclick="setXrdActiveCase('${c.id}')">
          <span class="xrd-case-name" title="${escapeHtml(c.name)}">${escapeHtml(c.name)}</span>
          <span class="xrd-case-sub">${escapeHtml(cr.formula)} · ${escapeHtml(cr.spaceGroup)} (${cr.atoms.length} atoms)</span>
        </div>
        <input type="number" class="xrd-case-x-inp" value="${c.xVal}" step="any"
          onchange="updateXrdCaseXVal('${c.id}', this.value)" title="Sweep Parameter X" />
        <button type="button" class="xrd-case-del" onclick="deleteXrdCase('${c.id}')" title="Remove structure">✕</button>
      </div>`;
  }).join("");
}

function renderXrdKpis() {
  const c = _xrdGetActiveCase();
  const sim = c?.sim;
  const cr = c?.crystal;
  const setHtml = (id, html) => { const el = document.getElementById(id); if (el) el.innerHTML = html; };

  if (!c || !cr || !sim) {
    setHtml("xrd-kpi-phase", "—");
    setHtml("xrd-kpi-phase-rows", "Load a structure or select a NIST standard.");
    setHtml("xrd-kpi-cell", "—");
    setHtml("xrd-kpi-cell-rows", "Unit cell parameters, volume &amp; density.");
    setHtml("xrd-kpi-peak", "—");
    setHtml("xrd-kpi-peak-rows", "Dominant Bragg reflection &amp; statistics.");
    setHtml("xrd-kpi-match", "—");
    setHtml("xrd-kpi-match-rows", "Profile FWHM, preferred orientation &amp; match.");
    return;
  }

  setHtml("xrd-kpi-phase", `${escapeHtml(cr.formula)} <span class="tr-unit">(${escapeHtml(cr.crystalSystem)})</span>`);
  setHtml("xrd-kpi-phase-rows", `
    <div>Space group: <strong>${escapeHtml(cr.spaceGroup)}</strong></div>
    <div>Unit cell sites: <strong>${cr.atoms.length}</strong> (Z = ${cr.formulaUnitsZ})</div>
  `);

  setHtml("xrd-kpi-cell", `${cr.volume.toFixed(2)} <span class="tr-unit">Å³ · ${cr.density.toFixed(3)} g/cm³</span>`);
  setHtml("xrd-kpi-cell-rows", `
    <div>a=${cr.a.toFixed(4)}, b=${cr.b.toFixed(4)}, c=${cr.c.toFixed(4)} Å</div>
    <div>α=${cr.alpha.toFixed(1)}°, β=${cr.beta.toFixed(1)}°, γ=${cr.gamma.toFixed(1)}°</div>
  `);

  const top = sim.topPeak;
  setHtml("xrd-kpi-peak", top ? `${escapeHtml(top.hkl)} @ ${top.twoTheta.toFixed(2)}°` : "None");
  setHtml("xrd-kpi-peak-rows", top ? `
    <div>d = <strong>${top.d.toFixed(4)} Å</strong> · Q = ${top.q.toFixed(3)} Å⁻¹</div>
    <div>Allowed: <strong>${sim.allowedCount}</strong> · Extinct: <strong>${sim.extinctCount}</strong></div>
  ` : `<div>No peaks in range [${sim.params.twoThetaMin}°, ${sim.params.twoThetaMax}°]</div>`);

  const cmp = _xrdComputeExpComparison(sim, XRD_SIM_STATE.expData);
  const shapeLbl = sim.params.profileShape === "tch_pvoigt" ? "TCH-pV"
    : (sim.params.profileShape === "pearson7" ? `PVII(m=${sim.params.pearsonM})` : sim.params.profileShape);
  if (cmp) {
    setHtml("xrd-kpi-match", `R_wp = ${cmp.rwp.toFixed(2)}% <span class="tr-unit">(cos=${cmp.cosSim.toFixed(3)})</span>`);
    setHtml("xrd-kpi-match-rows", `
      <div>R_p = <strong>${cmp.rp.toFixed(2)}%</strong> · ${escapeHtml(sim.params.anodeLabel)}</div>
      <div>${shapeLbl}${sim.params.fcjAsym ? " + FCJ" : ""} · March r = <strong>${sim.params.marchR.toFixed(2)}</strong></div>
    `);
  } else {
    const fwhmTop = top ? _xrdPeakFwhm(top.twoTheta, sim.params, sim.params.lambda1) : sim.params.fwhmInst;
    setHtml("xrd-kpi-match", `${escapeHtml(sim.params.anodeLabel)}`);
    setHtml("xrd-kpi-match-rows", `
      <div>${shapeLbl}${sim.params.fcjAsym ? " + FCJ" : ""} · FWHM₁ = <strong>${fwhmTop.toFixed(3)}°</strong></div>
      <div>D_c = ${sim.params.sizeNm > 0 ? sim.params.sizeNm + " nm" : "Inst."} · ε = ${sim.params.strainPct.toFixed(2)}% · r = ${sim.params.marchR.toFixed(2)}</div>
    `);
  }
}

function sortXrdReflectionsTable(col) {
  if (XRD_SIM_STATE.sortCol === col) {
    XRD_SIM_STATE.sortDir = XRD_SIM_STATE.sortDir === "asc" ? "desc" : "asc";
  } else {
    XRD_SIM_STATE.sortCol = col;
    XRD_SIM_STATE.sortDir = (col === "irel" || col === "absF" || col === "intAbs") ? "desc" : "asc";
  }
  document.querySelectorAll("#tab-xrd .xrd-th-sort").forEach(th => {
    th.classList.remove("sorted-asc", "sorted-desc");
    if (th.getAttribute("data-sort") === XRD_SIM_STATE.sortCol) {
      th.classList.add(XRD_SIM_STATE.sortDir === "asc" ? "sorted-asc" : "sorted-desc");
    }
  });
  renderXrdTableOnly();
}
window.sortXrdReflectionsTable = sortXrdReflectionsTable;

function renderXrdTableOnly() {
  const tbody = document.getElementById("xrd-hkl-tbody");
  const badge = document.getElementById("xrd-hkl-count");
  const c = _xrdGetActiveCase();
  const sim = c?.sim;
  if (!tbody) return;
  if (!sim || !sim.allRefs.length) {
    if (badge) badge.textContent = "0 peaks";
    tbody.innerHTML = '<tr><td colspan="13" style="text-align:center; padding:18px; color:#64748b;">Load a crystal structure or select a NIST standard to compute Bragg reflections.</td></tr>';
    return;
  }

  const statusFilter = document.getElementById("xrd-hkl-status-filter")?.value || "allowed";
  const showExtChk = document.getElementById("xrd-show-extinct")?.checked;
  const effFilter = (statusFilter === "allowed" && showExtChk) ? "all" : statusFilter;
  const textFilter = (document.getElementById("xrd-hkl-filter")?.value || "").trim().toLowerCase();

  let list = sim.allRefs.filter(r => {
    if (effFilter === "allowed" && r.isExtinct) return false;
    if (effFilter === "extinct" && !r.isExtinct) return false;
    if (textFilter) {
      const s = `${r.hkl} ${r.d.toFixed(4)} ${r.twoTheta.toFixed(3)} ${r.extReason || ""} ${r.isExtinct ? "extinct" : "allowed"}`.toLowerCase();
      if (!s.includes(textFilter)) return false;
    }
    return true;
  });

  const col = XRD_SIM_STATE.sortCol;
  const dir = XRD_SIM_STATE.sortDir === "asc" ? 1 : -1;
  list = list.slice().sort((a, b) => {
    if (col === "hkl") return a.hkl.localeCompare(b.hkl) * dir;
    if (col === "status") return ((a.isExtinct ? 1 : 0) - (b.isExtinct ? 1 : 0)) * dir;
    return ((a[col] ?? 0) - (b[col] ?? 0)) * dir;
  });

  if (badge) badge.textContent = `${list.length} peak${list.length === 1 ? "" : "s"}`;
  const capped = list.slice(0, 400);
  tbody.innerHTML = capped.map(r => {
    const stHtml = r.isExtinct
      ? `<span class="xrd-status-pill xrd-status-extinct">Extinct</span><span class="xrd-ext-rule">${escapeHtml(r.extReason || "Absent")}</span>`
      : (r.irel >= 20 ? '<span class="xrd-status-pill xrd-status-strong">Major</span>' : '<span class="xrd-status-pill xrd-status-allowed">Allowed</span>');
    return `
      <tr>
        <td style="font-weight:700; font-family:monospace;">${escapeHtml(r.hkl)}</td>
        <td>${r.mult}</td>
        <td style="font-weight:700; color:var(--primary);">${r.twoTheta.toFixed(3)}</td>
        <td>${r.d.toFixed(4)}</td>
        <td>${r.q.toFixed(4)}</td>
        <td>${(r.fRe ?? 0).toFixed(2)}</td>
        <td>${(r.fIm ?? 0).toFixed(2)}</td>
        <td>${r.absF.toFixed(2)}</td>
        <td>${r.phaseDeg.toFixed(1)}</td>
        <td>${(r.intAbs ?? 0) >= 1000 ? (r.intAbs).toExponential(2) : (r.intAbs ?? 0).toFixed(1)}</td>
        <td style="font-weight:700;">${r.irel.toFixed(2)}</td>
        <td>${r.lp.toFixed(2)}</td>
        <td>${stHtml}</td>
      </tr>`;
  }).join("") + (list.length > 400
    ? `<tr><td colspan="13" style="text-align:center; font-size:11px; color:#64748b;">Showing first 400 of ${list.length} reflections (use CSV / Excel export for full list).</td></tr>`
    : "");
}
window.renderXrdTableOnly = renderXrdTableOnly;

function renderXrdCasesTable() {
  const tbody = document.getElementById("xrd-cases-tbody");
  const badge = document.getElementById("xrd-cases-summary-badge");
  const list = XRD_SIM_STATE.cases.filter(c => c.sim);
  if (badge) badge.textContent = `${list.length} structure${list.length === 1 ? "" : "s"}`;
  if (!tbody) return;
  if (!list.length) {
    tbody.innerHTML = '<tr><td colspan="10" style="text-align:center; padding:14px; color:#64748b;">Upload multiple files or a calculation folder to compare peak shifts, unit cells, and phases.</td></tr>';
    return;
  }
  const refTheta = list[0]?.sim?.topPeak?.twoTheta;
  tbody.innerHTML = list.map((c, idx) => {
    const cr = c.crystal;
    const top = c.sim.topPeak;
    const dShift = (top && Number.isFinite(refTheta)) ? (top.twoTheta - refTheta) : 0;
    const shiftStr = idx === 0 ? "0.000 (ref)" : `${dShift >= 0 ? "+" : ""}${dShift.toFixed(3)}`;
    return `
      <tr style="${c.id === XRD_SIM_STATE.activeCaseId ? "background:var(--primary-tint);" : ""}" onclick="setXrdActiveCase('${c.id}')">
        <td style="font-weight:700;">${escapeHtml(c.name)}</td>
        <td>${c.xVal}</td>
        <td>${escapeHtml(cr.formula)}</td>
        <td>${escapeHtml(cr.spaceGroup)}</td>
        <td>${cr.a.toFixed(4)}, ${cr.b.toFixed(4)}, ${cr.c.toFixed(4)}</td>
        <td>${cr.volume.toFixed(2)}</td>
        <td style="font-family:monospace; font-weight:700;">${top ? escapeHtml(top.hkl) : "—"}</td>
        <td>${top ? top.twoTheta.toFixed(3) : "—"}</td>
        <td>${top ? top.d.toFixed(4) : "—"}</td>
        <td style="font-weight:700; color:${Math.abs(dShift) > 0.01 ? "var(--primary)" : "var(--text-secondary)"};">${shiftStr}</td>
      </tr>`;
  }).join("");
}

function renderXrdPlotAndTables() {
  renderXrdKpis();
  renderXrdTableOnly();
  renderXrdCasesTable();
  renderXrdPlotCanvas();
}
window.renderXrdPlotAndTables = renderXrdPlotAndTables;

// ============================================================================
// 6. Axis Coordinate & Intensity Transforms + Colormaps
// ============================================================================

function _xrdGetXCoord(twoThetaDeg, lambda, mode) {
  const sinT = Math.max(1e-6, Math.sin((twoThetaDeg * Math.PI) / 360));
  if (mode === "q") return (4 * Math.PI * sinT) / lambda;
  if (mode === "sin_lam") return sinT / lambda;
  if (mode === "d") return lambda / (2 * sinT);
  return twoThetaDeg;
}

function _xrdXCoordToTwoTheta(xVal, lambda, mode) {
  if (mode === "q") {
    const s = Math.min(0.9999, Math.max(0, (xVal * lambda) / (4 * Math.PI)));
    return (360 / Math.PI) * Math.asin(s);
  }
  if (mode === "sin_lam") {
    const s = Math.min(0.9999, Math.max(0, xVal * lambda));
    return (360 / Math.PI) * Math.asin(s);
  }
  if (mode === "d") {
    if (!(xVal > 0)) return 175;
    const s = Math.min(0.9999, Math.max(0, lambda / (2 * xVal)));
    return (360 / Math.PI) * Math.asin(s);
  }
  return xVal;
}

function _xrdGetXRange(sim, mode) {
  if (mode === "d") {
    const dLow = _xrdGetXCoord(sim.params.twoThetaMax, sim.params.lambda1, "d");
    const dHighRaw = _xrdGetXCoord(sim.params.twoThetaMin, sim.params.lambda1, "d");
    const maxRefD = sim.allowedRefs.length ? Math.max(...sim.allowedRefs.map(r => r.d)) * 1.15 : dHighRaw;
    return [Math.max(0.4, dLow), Math.min(dHighRaw, Math.max(dLow + 1.5, Math.min(25, maxRefD)))];
  }
  return [
    _xrdGetXCoord(sim.params.twoThetaMin, sim.params.lambda1, mode),
    _xrdGetXCoord(sim.params.twoThetaMax, sim.params.lambda1, mode)
  ];
}

function _xrdTransformIntensity(yNorm, yRaw, scaleMode) {
  if (scaleMode === "linear_abs") return Math.max(0, yRaw);
  if (scaleMode === "sqrt") return Math.sqrt(Math.max(0, yNorm));
  if (scaleMode === "log") return Math.log10(Math.max(1e-2, yNorm));
  return yNorm;
}

function _xrdColormapRGB(t, cmapName) {
  const u = Math.max(0, Math.min(1, t));
  if (cmapName === "grayscale") {
    const g = Math.round(u * 255);
    return [g, g, g];
  }
  if (cmapName === "inverted") {
    const g = Math.round((1 - u) * 255);
    return [g, g, g];
  }
  const stops = cmapName === "viridis"
    ? [[68,1,84],[59,82,139],[33,145,140],[94,201,98],[253,231,37]]
    : [[8,6,22],[87,16,110],[188,55,84],[249,142,9],[252,255,164]]; // inferno
  const scaled = u * (stops.length - 1);
  const i0 = Math.min(stops.length - 2, Math.floor(scaled));
  const f = scaled - i0;
  const a = stops[i0], b = stops[i0 + 1];
  return [
    Math.round(a[0] + (b[0] - a[0]) * f),
    Math.round(a[1] + (b[1] - a[1]) * f),
    Math.round(a[2] + (b[2] - a[2]) * f)
  ];
}

function _xrdNiceTicks(lo, hi, nTarget = 6) {
  const span = Math.max(1e-9, hi - lo);
  const raw = span / Math.max(2, nTarget);
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const norm = raw / mag;
  let step = mag;
  if (norm <= 1.35) step = 1 * mag;
  else if (norm <= 3.0) step = 2 * mag;
  else if (norm <= 6.8) step = 5 * mag;
  else step = 10 * mag;
  const first = Math.ceil(lo / step - 1e-9) * step;
  const vals = [];
  for (let v = first; v <= hi + step * 1e-6; v += step) {
    vals.push(Math.abs(v) < step * 1e-6 ? 0 : Number(v.toPrecision(8)));
  }
  return { vals, step };
}

function _xrdFmtTick(v, step) {
  if (Math.abs(v) < 1e-9) return "0";
  if (Math.abs(v) >= 1e5 || (Math.abs(v) > 0 && Math.abs(v) < 1e-3)) return v.toExponential(1);
  const dec = step >= 1 ? 0 : (step >= 0.1 ? 1 : (step >= 0.01 ? 2 : 3));
  return (v < 0 ? "\u2212" : "") + Math.abs(v).toFixed(dec);
}

function _xrdFormatFormulaSci(f) {
  return String(f || "Crystal").replace(/([A-Za-z\)])(\d+(?:\.\d+)?)/g, "$1_{$2}");
}

function _xrdGetPalette() {
  if (typeof getPostDataColorPalette === "function") return getPostDataColorPalette();
  return ["#b45309", "#0f766e", "#2563eb", "#7c3aed", "#dc2626", "#059669", "#db2777", "#ea580c"];
}

function _xrdDrawSciOrText(ctx, text, x, y) {
  if (typeof drawSciText === "function") drawSciText(ctx, text, x, y);
  else ctx.fillText(String(text || "").replace(/[_{}]/g, ""), x, y);
}

function _xrdDrawSmartLegend(ctx, items, px, py, pw, ph, sampledPts, st) {
  if (typeof isPlotLegendVisible === "function" && !isPlotLegendVisible("xrd-main-canvas")) return;
  if (!items.length) return;
  const fPx = Math.max(9.8, Math.min(12.0, st.legendSize || 11.0));
  ctx.save();
  ctx.font = `600 ${fPx}px ${st.fontFamily}`;
  const maxW = Math.max(...items.map(it => ctx.measureText(String(it.label).replace(/[_{}]/g, "")).width));
  const boxW = Math.min(pw * 0.54, maxW + 38);
  const rowH = 17;
  const boxH = items.length * rowH + 10;

  let lx = px + pw - boxW - 10;
  let ly = py + 10;
  if (window.PlotLegendPlacer && typeof PlotLegendPlacer.findBestPos === "function") {
    const pos = PlotLegendPlacer.findBestPos(px, py, pw, ph, boxW, boxH, sampledPts || [], { prefer: "tr", pad: 7 });
    if (pos) { lx = pos.x; ly = pos.y; }
  }
  ctx.fillStyle = "rgba(255, 255, 255, 0.93)";
  ctx.strokeStyle = "#cbd5e1";
  ctx.lineWidth = 1;
  ctx.fillRect(lx, ly, boxW, boxH);
  ctx.strokeRect(lx, ly, boxW, boxH);

  items.forEach((it, idx) => {
    const ry = ly + 14 + idx * rowH;
    ctx.strokeStyle = it.color;
    ctx.lineWidth = it.dash ? 1.7 : 2.1;
    if (it.dash) ctx.setLineDash([4, 3]); else ctx.setLineDash([]);
    ctx.beginPath(); ctx.moveTo(lx + 8, ry - 4); ctx.lineTo(lx + 24, ry - 4); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = st.inkColor || "#0f172a";
    ctx.textAlign = "left";
    _xrdDrawSciOrText(ctx, it.label, lx + 29, ry);
  });
  ctx.restore();
}

function _xrdDrawSingleAxisFrame(ctx, px, py, pw, ph, xLo, xHi, yLo, yHi, title, xLabel, yLabel, st) {
  const axWeight = st.boldAxes === false ? "" : "700 ";
  const xTkObj = _xrdNiceTicks(xLo, xHi, 7);
  const yTkObj = _xrdNiceTicks(yLo, yHi, 6);
  const toX = x => px + ((x - xLo) / (xHi - xLo)) * pw;
  const toY = y => py + ph - ((y - yLo) / (yHi - yLo)) * ph;
  const xPx = xTkObj.vals.map(toX);
  const yPx = yTkObj.vals.map(toY);

  if (typeof drawPubGridLines === "function") drawPubGridLines(ctx, px, py, pw, ph, st, xPx, yPx);

  ctx.save();
  ctx.fillStyle = st.inkColor || "#000000";
  ctx.font = `${axWeight}${st.titleSize}px ${st.fontFamily}`;
  ctx.textAlign = "center";
  _xrdDrawSciOrText(ctx, title, px + pw / 2, py - 11);

  ctx.font = `${st.tickSize}px ${st.fontFamily}`;
  ctx.textBaseline = "top";
  xTkObj.vals.forEach((v, idx) => {
    const xp = xPx[idx];
    if (xp >= px - 2 && xp <= px + pw + 2) ctx.fillText(_xrdFmtTick(v, xTkObj.step), xp, py + ph + 5);
  });
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  yTkObj.vals.forEach((v, idx) => {
    const yp = yPx[idx];
    if (yp >= py - 2 && yp <= py + ph + 2) ctx.fillText(_xrdFmtTick(v, yTkObj.step), px - 7, yp);
  });

  ctx.font = `${axWeight}${st.axisLabelSize}px ${st.fontFamily}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  _xrdDrawSciOrText(ctx, xLabel, px + pw / 2, py + ph + (st.tickSize || 12) + 23);
  ctx.save();
  ctx.translate(px - 46, py + ph / 2);
  ctx.rotate(-Math.PI / 2);
  _xrdDrawSciOrText(ctx, yLabel, 0, 0);
  ctx.restore();
  ctx.restore();

  if (typeof drawPubAxisBox === "function") {
    drawPubAxisBox(ctx, px, py, pw, ph, st, { xTicks: xPx, yTicks: yPx });
  } else {
    ctx.strokeStyle = st.inkColor || "#000000";
    ctx.lineWidth = st.borderWidth || 1.6;
    ctx.strokeRect(px, py, pw, ph);
  }
  return { toX, toY };
}

// Smart multi-tier collision-avoiding (hkl) peak label placer with callout leaders
function _xrdDrawCollisionFreePeakLabels(ctx, sim, px, py, pw, ph, xLo, xHi, xMode, yScale, toX, toY, st, labelThresh, showLeaders) {
  const candidates = sim.allowedRefs
    .filter(r => r.irel >= labelThresh)
    .sort((a, b) => b.irel - a.irel)
    .slice(0, 32);

  const placedBoxes = [];
  const fPx = Math.max(9.2, (st.tickSize || 11.5) - 1.2);
  ctx.save();
  ctx.font = `700 ${fPx}px ${st.fontFamily}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "bottom";

  const yTiers = [5, 19, 33, 47, 61];
  const xNudges = [0, -14, 14, -28, 28];

  candidates.forEach(r => {
    const xv = _xrdGetXCoord(r.twoTheta, sim.params.lambda1, xMode);
    if (xv < xLo || xv > xHi) return;
    const idx = Math.max(0, Math.min(sim.ysNorm.length - 1, Math.round((r.twoTheta - sim.params.twoThetaMin) / sim.params.step)));
    const yPeakNorm = Math.max(r.irel * 0.92, sim.ysNorm[idx]);
    const yPeakRaw = sim.ysRaw ? sim.ysRaw[idx] : r.intAbs;
    const yVal = _xrdTransformIntensity(yPeakNorm, yPeakRaw, yScale);
    const peakX = toX(xv);
    const peakY = toY(yVal);
    if (peakX < px + 14 || peakX > px + pw - 14 || peakY > py + ph - 8) return;

    const tw = ctx.measureText(r.hkl).width + 6;
    const th = fPx + 2.5;
    let chosen = null;

    for (let ti = 0; ti < yTiers.length && !chosen; ti++) {
      for (let xi = 0; xi < xNudges.length && !chosen; xi++) {
        if (ti === 0 && xi > 0) continue; // Prefer centered at tier 0
        const cx = peakX + xNudges[xi];
        const cy = Math.max(py + th + 3, peakY - yTiers[ti]);
        if (cx - tw / 2 < px + 3 || cx + tw / 2 > px + pw - 3) continue;
        if (cy - th < py + 2) continue;
        const box = { x1: cx - tw / 2, x2: cx + tw / 2, y1: cy - th, y2: cy };
        const hit = placedBoxes.some(b => !(box.x2 < b.x1 || box.x1 > b.x2 || box.y2 < b.y1 || box.y1 > b.y2));
        if (!hit) chosen = { cx, cy, box, needsLeader: (ti > 0 || xi > 0) && (peakY - cy > 9) };
      }
    }
    if (!chosen) return;
    placedBoxes.push(chosen.box);

    if (showLeaders && chosen.needsLeader) {
      ctx.strokeStyle = "rgba(100, 116, 139, 0.72)";
      ctx.lineWidth = 0.85;
      ctx.setLineDash([2, 2]);
      ctx.beginPath();
      ctx.moveTo(peakX, Math.max(py + 2, peakY - 2));
      ctx.lineTo(chosen.cx, chosen.cy + 1);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.fillStyle = "rgba(255, 255, 255, 0.78)";
    ctx.fillRect(chosen.box.x1 + 1, chosen.box.y1 + 1, tw - 2, th - 1);
    ctx.fillStyle = "#0f172a";
    ctx.fillText(r.hkl, chosen.cx, chosen.cy);
  });
  ctx.restore();
}

// ============================================================================
// 7. Publication Multi-View Canvas Renderer (4 Views + Reciprocal Studio)
// ============================================================================

function renderXrdPlotCanvas(targetCanvas = null, dprOverride = null) {
  const canvas = targetCanvas || document.getElementById("xrd-main-canvas");
  if (!canvas) return;
  const isOffscreen = Boolean(targetCanvas);
  const st = typeof getCastepPlotStyle === "function"
    ? getCastepPlotStyle()
    : { fontFamily: '"Times New Roman", serif', titleSize: 14, axisLabelSize: 13, tickSize: 12, legendSize: 11, lineWidth: 1.8, borderWidth: 1.8, tickDir: "in", gridMode: "subtle", boldAxes: true, inkColor: "#000000" };

  const parentW = canvas.parentElement?.clientWidth || 880;
  const width = isOffscreen ? (Number(canvas.dataset.baseW) || 900) : Math.max(600, Math.min(1000, parentW - 14));
  const subView = XRD_SIM_STATE.subView;
  const height = isOffscreen ? (Number(canvas.dataset.baseH) || (subView === "reciprocal" ? 680 : 490))
    : (subView === "reciprocal" ? 680 : 490);

  const dpr = dprOverride || (window._castepRenderDprOverride || ((typeof getCastepCanvasDpr === "function") ? getCastepCanvasDpr(width, height) : 2));
  if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
  }
  if (!isOffscreen) {
    canvas.style.width = "100%";
    canvas.style.maxWidth = `${width}px`;
    canvas.style.height = "auto";
    canvas.dataset.baseW = String(width);
    canvas.dataset.baseH = String(height);
    canvas._logicalW = width;
    canvas._logicalH = height;
  }

  const activeCase = _xrdGetActiveCase();
  const sim = activeCase?.sim;
  if (!isOffscreen && !sim && typeof syncCanvasEmptyOverlay === "function") {
    syncCanvasEmptyOverlay(canvas, {
      icon: "📡",
      title: "Powder X-Ray & Neutron Diffraction Suite",
      subtitle: "Upload *.cif, *.cell, *.xsd, *.castep, POSCAR files/folders, or select a NIST Standard.",
      minHeight: 360
    });
  } else if (!isOffscreen && typeof syncCanvasEmptyOverlay === "function") {
    syncCanvasEmptyOverlay(canvas, null);
  }

  const ctx = canvas.getContext("2d");
  ctx.save();
  ctx.scale(dpr, dpr);
  if (typeof applyCrispCanvasQuality === "function") applyCrispCanvasQuality(ctx);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, height);

  if (!sim) {
    canvas._vpPanels = [];
    canvas._subPanelRects = [];
    canvas._singlePanelExactTable = null;
    canvas._plotMeta = null;
    canvas._saedNodes = [];
    ctx.restore();
    return;
  }

  const xMode = document.getElementById("xrd-xaxis")?.value || "2theta";
  const yScale = document.getElementById("xrd-yscale")?.value || "linear";
  const showSticks = document.getElementById("xrd-show-sticks")?.checked !== false;
  const showLabels = document.getElementById("xrd-show-labels")?.checked !== false;
  const showLeaders = document.getElementById("xrd-label-leaders")?.checked !== false;
  const labelThresh = Math.max(1, parseFloat(document.getElementById("xrd-label-thresh")?.value) || 5);
  const pal = _xrdGetPalette();

  const xLabel = xMode === "q" ? "Scattering Vector Q (Å^{-1})"
    : (xMode === "d" ? "Interplanar Spacing d (Å)"
      : (xMode === "sin_lam" ? "sinθ / λ (Å^{-1})" : "Diffraction Angle 2θ (deg.)"));
  const yLabel = yScale === "linear_abs" ? "Absolute Intensity I_{abs} (a.u.)"
    : (yScale === "sqrt" ? "Square-Root Intensity (√I)"
      : (yScale === "log" ? "Log_{10} Relative Intensity" : "Relative Intensity (%)"));

  const [baseXLo, baseXHi] = _xrdGetXRange(sim, xMode);
  const titleEl = document.getElementById("xrd-canvas-title");
  canvas._saedNodes = [];

  // ---------------- VIEW A: POWDER PROFILE ----------------
  if (subView === "powder") {
    if (titleEl) titleEl.textContent = `📡 Powder Diffraction Profile — ${activeCase.crystal.formula} (${sim.params.anodeLabel})`;
    const px = 74, py = 44, pw = width - 104, ph = height - 104;
    const absMax = Math.max(1, sim.yPeakMax || 100);
    const baseYLo = yScale === "log" ? -1.8 : (showSticks ? (yScale === "linear_abs" ? -absMax * 0.11 : (yScale === "sqrt" ? -1.3 : -12)) : 0);
    const baseYHi = yScale === "log" ? 2.4 : (yScale === "linear_abs" ? absMax * 1.18 : (yScale === "sqrt" ? 11.8 : 118));
    let xLo = baseXLo, xHi = baseXHi, yLo = baseYLo, yHi = baseYHi;
    const vp = (!isOffscreen && typeof PlotViewportEngine !== "undefined")
      ? PlotViewportEngine.getViewport("xrd-main-canvas", "powder", "A") : null;
    if (vp) {
      [xLo, xHi] = PlotViewportEngine.applyRange(baseXLo, baseXHi, vp, "x");
      [yLo, yHi] = PlotViewportEngine.applyRange(baseYLo, baseYHi, vp, "y");
    }

    const titleTxt = `${_xrdFormatFormulaSci(activeCase.crystal.formula)} (${activeCase.crystal.spaceGroup}) · ${sim.params.anodeLabel} (λ = ${sim.params.lambda1.toFixed(4)} Å)`;
    const { toX, toY } = _xrdDrawSingleAxisFrame(ctx, px, py, pw, ph, xLo, xHi, yLo, yHi, titleTxt, xLabel, yLabel, st);

    ctx.save();
    ctx.beginPath(); ctx.rect(px, py, pw, ph); ctx.clip();

    const yBase = toY(yScale === "log" ? -1.4 : 0);
    ctx.strokeStyle = "#94a3b8";
    ctx.lineWidth = 1.0;
    ctx.beginPath(); ctx.moveTo(px, yBase); ctx.lineTo(px + pw, yBase); ctx.stroke();

    // Build ordered polyline points (reverse order for d-spacing so fill polygon is clean left-to-right)
    const polyPts = [];
    const nPts = sim.xs2t.length;
    const drawIndices = xMode === "d"
      ? Array.from({ length: nPts }, (_, i) => nPts - 1 - i)
      : Array.from({ length: nPts }, (_, i) => i);

    ctx.beginPath();
    let started = false;
    for (let k = 0; k < drawIndices.length; k++) {
      const i = drawIndices[k];
      const xv = _xrdGetXCoord(sim.xs2t[i], sim.params.lambda1, xMode);
      if (xv < xLo - (xHi - xLo) * 0.1 || xv > xHi + (xHi - xLo) * 0.1) continue;
      const yv = _xrdTransformIntensity(sim.ysNorm[i], sim.ysRaw ? sim.ysRaw[i] : sim.ysNorm[i], yScale);
      const cx = toX(xv), cy = toY(yv);
      polyPts.push([cx, cy]);
      if (!started) { ctx.moveTo(cx, cy); started = true; } else ctx.lineTo(cx, cy);
    }
    ctx.strokeStyle = pal[0];
    ctx.lineWidth = Math.max(1.4, st.lineWidth || 1.8);
    ctx.stroke();

    if (polyPts.length > 2) {
      ctx.save();
      ctx.lineTo(polyPts[polyPts.length - 1][0], yBase);
      ctx.lineTo(polyPts[0][0], yBase);
      ctx.closePath();
      ctx.fillStyle = "rgba(180, 83, 9, 0.08)";
      ctx.fill();
      ctx.restore();
    }

    if (showSticks) {
      const yTickTop = toY(yScale === "log" ? -1.45 : (yScale === "linear_abs" ? -absMax * 0.02 : (yScale === "sqrt" ? -0.2 : -2)));
      const yTickBot = toY(yScale === "log" ? -1.74 : (yScale === "linear_abs" ? -absMax * 0.095 : (yScale === "sqrt" ? -1.1 : -10)));
      ctx.strokeStyle = "#0f766e";
      ctx.lineWidth = 1.25;
      sim.allowedRefs.forEach(r => {
        const rx = toX(_xrdGetXCoord(r.twoTheta, sim.params.lambda1, xMode));
        if (rx >= px && rx <= px + pw) {
          ctx.beginPath(); ctx.moveTo(rx, yTickTop); ctx.lineTo(rx, yTickBot); ctx.stroke();
        }
      });
    }

    if (showLabels) {
      _xrdDrawCollisionFreePeakLabels(ctx, sim, px, py, pw, ph, xLo, xHi, xMode, yScale, toX, toY, st, labelThresh, showLeaders);
    }

    if (XRD_SIM_STATE.hoverInfo && !window._castepExportHideSelection) {
      const hx = toX(XRD_SIM_STATE.hoverInfo.xCoord);
      if (hx >= px && hx <= px + pw) {
        ctx.strokeStyle = "rgba(37, 99, 235, 0.52)";
        ctx.lineWidth = 1.2;
        ctx.setLineDash([4, 3]);
        ctx.beginPath(); ctx.moveTo(hx, py); ctx.lineTo(hx, py + ph); ctx.stroke();
        ctx.setLineDash([]);
      }
    }
    ctx.restore();

    const legPts = [];
    if (window.PlotLegendPlacer) PlotLegendPlacer.samplePolyline(polyPts, px, py, pw, ph, legPts, 8);
    _xrdDrawSmartLegend(ctx, [
      { label: `${activeCase.crystal.formula} (${sim.params.radiationMode === "neutron" ? "NPD" : "Calc."})`, color: pal[0] },
      ...(showSticks ? [{ label: `Bragg Positions (${sim.allowedCount})`, color: "#0f766e" }] : [])
    ], px, py, pw, ph, legPts, st);

    canvas._vpPanels = [{ key: "A", label: "Powder XRD", px, py, pw, ph, hitX: 0, hitY: 0, hitW: width, hitH: height, baseX: [baseXLo, baseXHi], baseY: [baseYLo, baseYHi] }];
    canvas._subPanelRects = [];
    canvas._plotMeta = { px, py, pw, ph, xLo, xHi, xMode, toX, toY };
    canvas._singlePanelExactTable = () => ({
      title: `${activeCase.name} Powder XRD`,
      headers: [xMode === "q" ? "Q (A^-1)" : (xMode === "d" ? "d (A)" : (xMode === "sin_lam" ? "sin(theta)/lambda (A^-1)" : "2theta (deg)")), "I_rel (%)", "I_abs"],
      rows: Array.from(sim.xs2t, (t, i) => [
        Number(_xrdGetXCoord(t, sim.params.lambda1, xMode).toFixed(5)),
        Number(sim.ysNorm[i].toFixed(4)),
        Number((sim.ysRaw ? sim.ysRaw[i] : sim.ysNorm[i]).toFixed(4))
      ])
    });

  // ---------------- VIEW B: MULTI-PHASE & FOLDER OVERLAY ----------------
  } else if (subView === "overlay") {
    const selected = XRD_SIM_STATE.cases.filter(c => c.checked && c.sim);
    const list = selected.length ? selected : [activeCase];
    const overlayMode = document.getElementById("xrd-overlay-mode")?.value || "stack";
    const isStack = overlayMode === "stack";
    if (titleEl) titleEl.textContent = `📚 Multi-Structure & Folder Overlay (${list.length} Phase${list.length > 1 ? "s" : ""})`;
    const px = 74, py = 44, pw = width - 104, ph = height - 104;
    const maxAbsAll = Math.max(1, ...list.map(c => c.sim.yPeakMax || 100));
    const stepOff = yScale === "log" ? 3.2 : (yScale === "linear_abs" ? maxAbsAll * 1.12 : (yScale === "sqrt" ? 11.6 : 108));
    const baseYLo = yScale === "log" ? -1.8 : 0;
    const baseYHi = isStack ? (baseYLo + list.length * stepOff + stepOff * 0.16)
      : (yScale === "log" ? 2.4 : (yScale === "linear_abs" ? maxAbsAll * 1.15 : (yScale === "sqrt" ? 11.6 : 116)));
    let xLo = baseXLo, xHi = baseXHi, yLo = baseYLo, yHi = baseYHi;
    const vp = (!isOffscreen && typeof PlotViewportEngine !== "undefined")
      ? PlotViewportEngine.getViewport("xrd-main-canvas", "overlay", "A") : null;
    if (vp) {
      [xLo, xHi] = PlotViewportEngine.applyRange(baseXLo, baseXHi, vp, "x");
      [yLo, yHi] = PlotViewportEngine.applyRange(baseYLo, baseYHi, vp, "y");
    }

    const { toX, toY } = _xrdDrawSingleAxisFrame(
      ctx, px, py, pw, ph, xLo, xHi, yLo, yHi,
      `Multi-Structure ${isStack ? "Waterfall Stack" : "Superimposed Overlay"} (${sim.params.anodeLabel}, λ = ${sim.params.lambda1.toFixed(4)} Å)`,
      xLabel, isStack ? "Intensity + Stack Offset" : yLabel, st
    );

    ctx.save();
    ctx.beginPath(); ctx.rect(px, py, pw, ph); ctx.clip();
    const legItems = [], legPts = [];

    list.forEach((c, idx) => {
      const col = pal[idx % pal.length];
      const off = isStack ? idx * stepOff : 0;
      const cs = c.sim;
      const pts = [];
      ctx.beginPath();
      let started = false;
      for (let i = 0; i < cs.xs2t.length; i++) {
        const xv = _xrdGetXCoord(cs.xs2t[i], cs.params.lambda1, xMode);
        if (xv < xLo - (xHi - xLo) * 0.1 || xv > xHi + (xHi - xLo) * 0.1) continue;
        const yv = off + _xrdTransformIntensity(cs.ysNorm[i], cs.ysRaw ? cs.ysRaw[i] : cs.ysNorm[i], yScale);
        const cx = toX(xv), cy = toY(yv);
        pts.push([cx, cy]);
        if (!started) { ctx.moveTo(cx, cy); started = true; } else ctx.lineTo(cx, cy);
      }
      ctx.strokeStyle = col;
      ctx.lineWidth = Math.max(1.4, st.lineWidth || 1.7);
      ctx.stroke();
      if (window.PlotLegendPlacer) PlotLegendPlacer.samplePolyline(pts, px, py, pw, ph, legPts, 10);

      if (isStack) {
        const labelTxt = (!c.isDemo && Number.isFinite(c.xVal) && list.length > 1) ? `${c.name} (X=${c.xVal})` : c.name;
        ctx.fillStyle = col;
        ctx.font = `700 ${Math.max(10, (st.tickSize || 11) - 0.5)}px ${st.fontFamily}`;
        ctx.textAlign = "right";
        ctx.fillText(labelTxt, px + pw - 8, toY(off + stepOff * 0.62));
      } else {
        legItems.push({ label: c.name, color: col });
      }
    });
    ctx.restore();

    if (!isStack && legItems.length) _xrdDrawSmartLegend(ctx, legItems, px, py, pw, ph, legPts, st);

    canvas._vpPanels = [{ key: "A", label: "Multi-Phase Overlay", px, py, pw, ph, hitX: 0, hitY: 0, hitW: width, hitH: height, baseX: [baseXLo, baseXHi], baseY: [baseYLo, baseYHi] }];
    canvas._subPanelRects = [];
    canvas._plotMeta = { px, py, pw, ph, xLo, xHi, xMode, toX, toY };
    canvas._singlePanelExactTable = () => ({
      title: "Multi-Phase XRD Overlay",
      headers: [xMode === "q" ? "Q (A^-1)" : (xMode === "d" ? "d (A)" : (xMode === "sin_lam" ? "sin(theta)/lambda" : "2theta (deg)")), ...list.map(c => `${c.name}_I(%)`)],
      rows: Array.from(sim.xs2t, (t, i) => [
        Number(_xrdGetXCoord(t, sim.params.lambda1, xMode).toFixed(5)),
        ...list.map(c => Number((c.sim.ysNorm[i] ?? 0).toFixed(4)))
      ])
    });

  // ---------------- VIEW C: UPGRADED 2x2 RECIPROCAL SPACE & 2D DETECTOR STUDIO ----------------
  } else if (subView === "reciprocal") {
    if (titleEl) titleEl.textContent = `🎯 2D Area Detector, Reciprocal Lattice Slice, Form Factors & |F_hkl| — ${activeCase.crystal.formula}`;
    const halfW = width * 0.5, halfH = height * 0.5;
    const padL = 62, padR = 20, padT = 34, padB = 46;
    const pW = halfW - padL - padR, pH = halfH - padT - padB;

    const detDist = Math.max(30, parseFloat(document.getElementById("xrd-det-dist")?.value) || 120);
    const detSize = Math.max(50, parseFloat(document.getElementById("xrd-det-size")?.value) || 200);
    const detHalf = detSize * 0.5;
    const beamstopR = Math.max(0, parseFloat(document.getElementById("xrd-det-beamstop")?.value) || 8);
    const cmapName = document.getElementById("xrd-det-cmap")?.value || "inferno";
    const zone = document.getElementById("xrd-saed-zone")?.value || "001";
    const showExtRings = document.getElementById("xrd-saed-show-extinct")?.checked !== false;
    const panelDMode = document.getElementById("xrd-recip-panel-d")?.value || "sf";

    // ----- Panel (a) Top-Left: Realistic 2D Debye-Scherrer / Area-Detector Simulation -----
    // Enforce exact 1:1 isotropic mm/px aspect ratio so Debye-Scherrer rings & beamstop are true circles
    const aX = padL, aY = padT;
    const aspectAB = pW / Math.max(1, pH);
    const detHalfY = detHalf;
    const detHalfX = detHalf * aspectAB;
    const vpA = (!isOffscreen && typeof PlotViewportEngine !== "undefined")
      ? PlotViewportEngine.getViewport("xrd-main-canvas", "reciprocal", "A") : null;
    const [dxLo, dxHi] = vpA ? PlotViewportEngine.applyRange(-detHalfX, detHalfX, vpA, "x") : [-detHalfX, detHalfX];
    const [dyLo, dyHi] = vpA ? PlotViewportEngine.applyRange(-detHalfY, detHalfY, vpA, "y") : [-detHalfY, detHalfY];
    const mA = _xrdDrawSingleAxisFrame(
      ctx, aX, aY, pW, pH, dxLo, dxHi, dyLo, dyHi,
      `(a) 2D Area Detector (L=${detDist} mm, ${cmapName})`, "Detector X (mm)", "Detector Y (mm)", st
    );

    ctx.save();
    ctx.beginPath(); ctx.rect(aX, aY, pW, pH); ctx.clip();
    const bgCol = cmapName === "inverted" ? "#ffffff" : (cmapName === "viridis" ? "#260033" : "#070514");
    ctx.fillStyle = bgCol;
    ctx.fillRect(aX, aY, pW, pH);

    // Draw flat-panel Debye-Scherrer rings with true r = L * tan(2theta) and March-Dollase azimuthal modulation
    const rTex = sim.params.marchR;
    const hasTex = Math.abs(rTex - 1.0) > 1e-3;
    const maxAngleDet = Math.atan((Math.SQRT2 * detHalf) / detDist) * (180 / Math.PI);
    const pxPerMmX = pW / Math.max(1e-6, dxHi - dxLo);
    const pxPerMmY = pH / Math.max(1e-6, dyHi - dyLo);
    const cx0 = mA.toX(0), cy0 = mA.toY(0);

    // Faint radial 2theta guide circles
    ctx.strokeStyle = cmapName === "inverted" ? "rgba(100,116,139,0.28)" : "rgba(255,255,255,0.16)";
    ctx.lineWidth = 0.8;
    ctx.setLineDash([3, 3]);
    [15, 30, 45, 60].forEach(ang => {
      if (ang > maxAngleDet * 0.98) return;
      const rMm = detDist * Math.tan((ang * Math.PI) / 180);
      ctx.beginPath();
      ctx.ellipse(cx0, cy0, rMm * pxPerMmX, rMm * pxPerMmY, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = cmapName === "inverted" ? "rgba(71,85,105,0.75)" : "rgba(226,232,240,0.65)";
      ctx.font = `600 9px ${st.fontFamily}`;
      ctx.textAlign = "left";
      ctx.fillText(`${ang}°`, cx0 + rMm * pxPerMmX * 0.71 + 2, cy0 - rMm * pxPerMmY * 0.71);
    });
    ctx.setLineDash([]);

    // Render Bragg rings with azimuthal texture modulation (72 segments when textured, crisp ellipse when isotropic)
    const detRefs = sim.allowedRefs.filter(r => r.twoTheta < Math.min(82, maxAngleDet) && r.irel >= 0.4);
    detRefs.forEach(r => {
      const rMm = detDist * Math.tan((r.twoTheta * Math.PI) / 180);
      const rxPx = rMm * pxPerMmX, ryPx = rMm * pxPerMmY;
      const normI = Math.pow(Math.min(1, r.irel / 100), 0.48);
      const baseLw = Math.max(1.0, 0.9 + normI * 3.0);

      if (!hasTex) {
        const [cr, cg, cb] = _xrdColormapRGB(0.2 + 0.8 * normI, cmapName);
        ctx.strokeStyle = `rgba(${cr},${cg},${cb},${(0.25 + 0.75 * normI).toFixed(3)})`;
        ctx.lineWidth = baseLw;
        ctx.beginPath();
        ctx.ellipse(cx0, cy0, rxPx, ryPx, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        const nSeg = 72;
        const dPhi = (2 * Math.PI) / nSeg;
        for (let sIdx = 0; sIdx < nSeg; sIdx++) {
          const phiMid = (sIdx + 0.5) * dPhi;
          // March-Dollase azimuthal pole-figure intensity around detector azimuth chi
          const cosChi = Math.sin(phiMid); // Fiber axis vertical (meridional)
          const sin2Chi = 1 - cosChi * cosChi;
          const pChi = Math.pow(rTex * rTex * cosChi * cosChi + sin2Chi / rTex, -1.5);
          const pNorm = Math.min(1.6, pChi / Math.max(0.4, Math.pow(rTex, -1.5)));
          const segT = Math.min(1, 0.14 + 0.86 * normI * Math.pow(pNorm, 0.55));
          const [cr, cg, cb] = _xrdColormapRGB(segT, cmapName);
          ctx.strokeStyle = `rgba(${cr},${cg},${cb},${(0.18 + 0.82 * segT).toFixed(3)})`;
          ctx.lineWidth = Math.max(0.8, baseLw * (0.55 + 0.65 * segT));
          ctx.beginPath();
          ctx.ellipse(cx0, cy0, rxPx, ryPx, 0, sIdx * dPhi, (sIdx + 1) * dPhi + 0.015);
          ctx.stroke();
        }
      }
    });

    // Beamstop mask & support stem
    if (beamstopR > 0) {
      ctx.fillStyle = cmapName === "inverted" ? "#1e293b" : "#020617";
      ctx.strokeStyle = "#94a3b8";
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.ellipse(cx0, cy0, beamstopR * pxPerMmX, beamstopR * pxPerMmY, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx0, cy0 + beamstopR * pxPerMmY);
      ctx.lineTo(cx0, aY + pH);
      ctx.lineWidth = 2.0;
      ctx.strokeStyle = cmapName === "inverted" ? "#334155" : "#0f172a";
      ctx.stroke();
    }
    ctx.restore();

    // ----- Panel (b) Top-Right: Reciprocal Lattice Slice (hk0 / h0l / 0kl) -----
    const bX = halfW + padL, bY = padT;
    const b1 = activeCase.crystal.recip.b1, b2 = activeCase.crystal.recip.b2, b3 = activeCase.crystal.recip.b3;
    const norm3 = v => Math.sqrt(v[0]*v[0] + v[1]*v[1] + v[2]*v[2]) || 1;
    let uVec = b1, vVec = b2, sliceName = "hk0", uLbl = "a*", vLbl = "b*";
    if (zone === "100") { uVec = b2; vVec = b3; sliceName = "0kl"; uLbl = "b*"; vLbl = "c*"; }
    else if (zone === "010") { uVec = b1; vVec = b3; sliceName = "h0l"; uLbl = "a*"; vLbl = "c*"; }
    const eU = uVec.map(x => x / norm3(uVec));
    const dotV = vVec[0]*eU[0] + vVec[1]*eU[1] + vVec[2]*eU[2];
    const vOrth = [vVec[0] - dotV*eU[0], vVec[1] - dotV*eU[1], vVec[2] - dotV*eU[2]];
    const eV = vOrth.map(x => x / norm3(vOrth));

    const maxRecipY = Math.min(1.65, Math.max(0.65, 1.05 / Math.max(0.55, sim.dMin)));
    const maxRecipX = maxRecipY * aspectAB;
    const vpB = (!isOffscreen && typeof PlotViewportEngine !== "undefined")
      ? PlotViewportEngine.getViewport("xrd-main-canvas", "reciprocal", "B") : null;
    const [bxLo, bxHi] = vpB ? PlotViewportEngine.applyRange(-maxRecipX, maxRecipX, vpB, "x") : [-maxRecipX, maxRecipX];
    const [byLo, byHi] = vpB ? PlotViewportEngine.applyRange(-maxRecipY, maxRecipY, vpB, "y") : [-maxRecipY, maxRecipY];
    const mB = _xrdDrawSingleAxisFrame(
      ctx, bX, bY, pW, pH, bxLo, bxHi, byLo, byHi,
      `(b) Reciprocal Slice ${sliceName} [${zone}]* (SAED)`, `g_{${uLbl}} (Å^{-1})`, `g_{${vLbl}} (Å^{-1})`, st
    );

    ctx.save();
    ctx.beginPath(); ctx.rect(bX, bY, pW, pH); ctx.clip();
    ctx.fillStyle = "#0b1120";
    ctx.fillRect(bX, bY, pW, pH);

    // Subtle origin crosshairs
    ctx.strokeStyle = "rgba(148,163,184,0.22)";
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(bX, mB.toY(0)); ctx.lineTo(bX + pW, mB.toY(0));
    ctx.moveTo(mB.toX(0), bY); ctx.lineTo(mB.toX(0), bY + pH);
    ctx.stroke();

    const maxFSq = Math.max(1, ...sim.rawVectors.map(v => v.fSq || (v.absF * v.absF)));
    const saedNodes = [];
    const sliceVecs = sim.rawVectors.filter(rv =>
      (zone === "001" && rv.l === 0) || (zone === "100" && rv.h === 0) || (zone === "010" && rv.k === 0)
    );

    sliceVecs.forEach(rv => {
      const pu = rv.gx * eU[0] + rv.gy * eU[1] + rv.gz * eU[2];
      const pv = rv.gx * eV[0] + rv.gy * eV[1] + rv.gz * eV[2];
      [1, -1].forEach(sgn => {
        const gu = sgn * pu, gv = sgn * pv;
        const sx = mB.toX(gu), sy = mB.toY(gv);
        if (sx < bX + 3 || sx > bX + pW - 3 || sy < bY + 3 || sy > bY + pH - 3) return;
        const hS = sgn * rv.h, kS = sgn * rv.k, lS = sgn * rv.l;
        const fSqRatio = (rv.fSq || rv.absF * rv.absF) / maxFSq;
        saedNodes.push({
          sx, sy, h: hS, k: kS, l: lS, d: rv.d, twoTheta: rv.twoTheta1,
          absF: rv.absF, fSq: rv.fSq, phaseDeg: rv.phaseDeg, isExtinct: rv.isExtinct,
          extReason: rv.extReason || ""
        });
        if (rv.isExtinct) {
          if (showExtRings) {
            ctx.strokeStyle = "rgba(148, 163, 184, 0.55)";
            ctx.lineWidth = 1.0;
            ctx.beginPath(); ctx.arc(sx, sy, 3.0, 0, Math.PI * 2); ctx.stroke();
          }
        } else {
          const rad = 2.0 + 6.2 * Math.pow(fSqRatio, 0.36);
          ctx.fillStyle = fSqRatio > 0.35 ? "#fde047" : "#38bdf8";
          ctx.beginPath(); ctx.arc(sx, sy, rad, 0, Math.PI * 2); ctx.fill();
          if (fSqRatio > 0.22 && Math.hypot(gu, gv) < maxRecipY * 0.78) {
            ctx.fillStyle = "rgba(11, 17, 32, 0.72)";
            const lbl = `(${hS}${kS}${lS})`;
            ctx.font = `600 8.8px monospace`;
            const lw = ctx.measureText(lbl).width + 3;
            ctx.fillRect(sx + rad + 1, sy - 10, lw, 10);
            ctx.fillStyle = "rgba(241, 245, 249, 0.92)";
            ctx.textAlign = "left";
            ctx.fillText(lbl, sx + rad + 2.5, sy - 2);
          }
        }
      });
    });

    // Transmitted (000) direct beam
    ctx.fillStyle = "#ffffff";
    ctx.beginPath(); ctx.arc(mB.toX(0), mB.toY(0), 4.6, 0, Math.PI * 2); ctx.fill();

    // Highlight hovered reciprocal node
    if (XRD_SIM_STATE.saedHoverNode && !window._castepExportHideSelection) {
      const hn = XRD_SIM_STATE.saedHoverNode;
      ctx.strokeStyle = "#f97316";
      ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.arc(hn.sx, hn.sy, 8.5, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.restore();
    canvas._saedNodes = saedNodes;

    // ----- Panel (c) Bottom-Left: Atomic Form Factors f0(s) & Anomalous Dispersion (f', f'') -----
    const cX = padL, cY = halfH + padT;
    const SD = _xrdSD();
    const isNeutron = sim.params.radiationMode === "neutron";
    const uniqSpecies = [];
    const seenSp = new Set();
    activeCase.crystal.atoms.forEach(a => {
      const sp = (!isNeutron && sim.params.useIonic && a.ionSymbol) ? a.ionSymbol : a.element;
      if (!seenSp.has(sp)) { seenSp.add(sp); uniqSpecies.push({ sp, el: a.element }); }
    });

    const fYMax = isNeutron
      ? Math.max(12, ...uniqSpecies.map(u => Math.abs(SD.getNeutronScatteringLength(u.el)) * 1.25))
      : Math.max(10, ...uniqSpecies.map(u => _xrdAtomicFormFactor(u.sp, 0, sim.params.useIonic) * 1.15));
    const fYMin = isNeutron ? -Math.max(4.5, ...uniqSpecies.map(u => Math.max(0, -SD.getNeutronScatteringLength(u.el)) * 1.3)) : 0;

    const vpC = (!isOffscreen && typeof PlotViewportEngine !== "undefined")
      ? PlotViewportEngine.getViewport("xrd-main-canvas", "reciprocal", "C") : null;
    const [cxLo, cxHi] = vpC ? PlotViewportEngine.applyRange(0, 1.4, vpC, "x") : [0, 1.4];
    const [cyLo, cyHi] = vpC ? PlotViewportEngine.applyRange(fYMin, fYMax, vpC, "y") : [fYMin, fYMax];

    const mC = _xrdDrawSingleAxisFrame(
      ctx, cX, cY, pW, pH, cxLo, cxHi, cyLo, cyHi,
      isNeutron ? "(c) Neutron Coherent Scattering Lengths b_c" : "(c) Form Factors f_{0}(s) & Anomalous (f', f'')",
      "sinθ / λ (Å^{-1})",
      isNeutron ? "b_c (fm)" : "f_{0}(s) (electrons)", st
    );

    const fLegItems = [], fPts = [];
    ctx.save(); ctx.beginPath(); ctx.rect(cX, cY, pW, pH); ctx.clip();
    if (isNeutron) {
      ctx.strokeStyle = "#94a3b8"; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(cX, mC.toY(0)); ctx.lineTo(cX + pW, mC.toY(0)); ctx.stroke();
    }
    uniqSpecies.forEach((u, idx) => {
      const col = pal[idx % pal.length];
      const curvePts = [];
      ctx.beginPath();
      for (let i = 0; i <= 70; i++) {
        const sv = cxLo + (i / 70) * (cxHi - cxLo);
        const fv = isNeutron ? SD.getNeutronScatteringLength(u.el) : _xrdAtomicFormFactor(u.sp, Math.max(0, sv), sim.params.useIonic);
        const pxPt = mC.toX(sv), pyPt = mC.toY(fv);
        curvePts.push([pxPt, pyPt]);
        if (i === 0) ctx.moveTo(pxPt, pyPt); else ctx.lineTo(pxPt, pyPt);
      }
      ctx.strokeStyle = col; ctx.lineWidth = 2.0; ctx.stroke();
      if (window.PlotLegendPlacer) PlotLegendPlacer.samplePolyline(curvePts, cX, cY, pW, pH, fPts, 8);
      if (isNeutron) {
        const bc = SD.getNeutronScatteringLength(u.el);
        fLegItems.push({ label: `${u.el}: b_c=${bc >= 0 ? "+" : ""}${bc.toFixed(2)} fm`, color: col });
      } else {
        const anom = sim.params.useAnomalous ? SD.getAnomalousDispersion(u.el, sim.params.lambda1) : { fp: 0, fpp: 0 };
        fLegItems.push({ label: `${u.sp} (f'=${anom.fp.toFixed(1)}, f''=${anom.fpp.toFixed(1)})`, color: col });
      }
    });
    ctx.restore();
    _xrdDrawSmartLegend(ctx, fLegItems, cX, cY, pW, pH, fPts, st);

    // ----- Panel (d) Bottom-Right: |F_hkl| vs s OR 1D Azimuthal Cake I(chi) -----
    const dX = halfW + padL, dY = halfH + padT;
    let vpDDef;
    if (panelDMode === "cake") {
      // Azimuthal intensity variation I(chi) around strongest ring under March-Dollase texture
      const vpD = (!isOffscreen && typeof PlotViewportEngine !== "undefined")
        ? PlotViewportEngine.getViewport("xrd-main-canvas", "reciprocal", "D") : null;
      const [dx2Lo, dx2Hi] = vpD ? PlotViewportEngine.applyRange(0, 360, vpD, "x") : [0, 360];
      const cakeVals = [];
      let cMax = 1.2;
      for (let deg = 0; deg <= 360; deg += 3) {
        const chi = (deg * Math.PI) / 180;
        const cosC = Math.sin(chi);
        const sin2C = 1 - cosC * cosC;
        const pC = Math.pow(rTex * rTex * cosC * cosC + sin2C / rTex, -1.5);
        cakeVals.push([deg, pC]);
        if (pC > cMax) cMax = pC;
      }
      const [dy2Lo, dy2Hi] = vpD ? PlotViewportEngine.applyRange(0, cMax * 1.15, vpD, "y") : [0, cMax * 1.15];
      const mD = _xrdDrawSingleAxisFrame(
        ctx, dX, dY, pW, pH, dx2Lo, dx2Hi, dy2Lo, dy2Hi,
        `(d) Azimuthal Cake Profile I(χ) · March r = ${rTex.toFixed(2)}`, "Detector Azimuth χ (deg.)", "P_{MD}(χ) Texture Factor", st
      );
      ctx.save(); ctx.beginPath(); ctx.rect(dX, dY, pW, pH); ctx.clip();
      ctx.strokeStyle = "#94a3b8"; ctx.setLineDash([4, 3]); ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(dX, mD.toY(1)); ctx.lineTo(dX + pW, mD.toY(1)); ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath();
      cakeVals.forEach(([deg, v], idx) => {
        const cx = mD.toX(deg), cy = mD.toY(v);
        if (idx === 0) ctx.moveTo(cx, cy); else ctx.lineTo(cx, cy);
      });
      ctx.strokeStyle = pal[1] || "#0f766e"; ctx.lineWidth = 2.0; ctx.stroke();
      ctx.restore();
      vpDDef = { key: "D", label: "Azimuthal Cake I(chi)", px: dX, py: dY, pw: pW, ph: pH, hitX: halfW, hitY: halfH, hitW: halfW, hitH: halfH, baseX: [0, 360], baseY: [0, cMax * 1.15] };
    } else {
      const sHi = Math.max(0.5, ...sim.allRefs.map(r => r.s * 1.05));
      const fHi = Math.max(10, ...sim.allRefs.map(r => r.absF * 1.12));
      const vpD = (!isOffscreen && typeof PlotViewportEngine !== "undefined")
        ? PlotViewportEngine.getViewport("xrd-main-canvas", "reciprocal", "D") : null;
      const [dx2Lo, dx2Hi] = vpD ? PlotViewportEngine.applyRange(0, sHi, vpD, "x") : [0, sHi];
      const [dy2Lo, dy2Hi] = vpD ? PlotViewportEngine.applyRange(0, fHi, vpD, "y") : [0, fHi];
      const mD = _xrdDrawSingleAxisFrame(
        ctx, dX, dY, pW, pH, dx2Lo, dx2Hi, dy2Lo, dy2Hi,
        "(d) Structure Factor Amplitude |F_{hkl}|", "sinθ / λ (Å^{-1})",
        isNeutron ? "|F_{hkl}| (fm)" : "|F_{hkl}| (electrons)", st
      );
      ctx.save(); ctx.beginPath(); ctx.rect(dX, dY, pW, pH); ctx.clip();
      sim.allowedRefs.forEach(r => {
        const sx = mD.toX(r.s), sy = mD.toY(r.absF), sy0 = mD.toY(0);
        ctx.strokeStyle = pal[0]; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(sx, sy0); ctx.lineTo(sx, sy); ctx.stroke();
        ctx.fillStyle = pal[0];
        ctx.beginPath(); ctx.arc(sx, sy, r.irel >= 20 ? 3.5 : 2.3, 0, Math.PI * 2); ctx.fill();
      });
      sim.allRefs.filter(r => r.isExtinct).slice(0, 70).forEach(r => {
        const sx = mD.toX(r.s), sy0 = mD.toY(0);
        ctx.strokeStyle = "#94a3b8"; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(sx, sy0, 2.5, 0, Math.PI * 2); ctx.stroke();
      });
      ctx.restore();
      vpDDef = { key: "D", label: "|F_hkl| Structure Factor", px: dX, py: dY, pw: pW, ph: pH, hitX: halfW, hitY: halfH, hitW: halfW, hitH: halfH, baseX: [0, sHi], baseY: [0, fHi] };
    }

    canvas._vpPanels = [
      { key: "A", label: "2D Area Detector", px: aX, py: aY, pw: pW, ph: pH, hitX: 0, hitY: 0, hitW: halfW, hitH: halfH, baseX: [-detHalfX, detHalfX], baseY: [-detHalfY, detHalfY] },
      { key: "B", label: `Reciprocal Slice ${sliceName}`, px: bX, py: bY, pw: pW, ph: pH, hitX: halfW, hitY: 0, hitW: halfW, hitH: halfH, baseX: [-maxRecipX, maxRecipX], baseY: [-maxRecipY, maxRecipY] },
      { key: "C", label: "Form Factors f0(s)", px: cX, py: cY, pw: pW, ph: pH, hitX: 0, hitY: halfH, hitW: halfW, hitH: halfH, baseX: [0, 1.4], baseY: [fYMin, fYMax] },
      vpDDef
    ];
    canvas._subPanelRects = [
      { key: "A", label: "(a) 2D Area Detector", pngName: "XRD_2D_Detector.png", x: 0, y: 0, w: halfW, h: halfH,
        buildExactTable: () => ({ title: "2D Detector Rings", headers: ["hkl", "2theta (deg)", "d (A)", "r_det (mm)", "I_rel (%)"], rows: detRefs.map(r => [r.hkl, Number(r.twoTheta.toFixed(3)), Number(r.d.toFixed(4)), Number((detDist * Math.tan(r.twoTheta * Math.PI / 180)).toFixed(2)), Number(r.irel.toFixed(2))]) }) },
      { key: "B", label: `(b) Slice ${sliceName}`, pngName: `XRD_RecipSlice_${sliceName}.png`, x: halfW, y: 0, w: halfW, h: halfH,
        buildExactTable: () => ({ title: `Reciprocal Lattice Slice ${sliceName}`, headers: ["h", "k", "l", "d (A)", "2theta (deg)", "|F_hkl|", "status", "extinction_rule"], rows: sliceVecs.map(rv => [rv.h, rv.k, rv.l, Number(rv.d.toFixed(4)), Number(rv.twoTheta1.toFixed(3)), Number(rv.absF.toFixed(3)), rv.isExtinct ? "extinct" : "allowed", rv.extReason || ""]) }) },
      { key: "C", label: "(c) Form Factors f0(s)", pngName: "XRD_FormFactors.png", x: 0, y: halfH, w: halfW, h: halfH,
        buildExactTable: () => ({ title: "Atomic/Ionic Form Factors", headers: ["sin(theta)/lambda (A^-1)", ...uniqSpecies.map(u => u.sp)], rows: Array.from({ length: 57 }, (_, i) => { const sv = i * 0.025; return [Number(sv.toFixed(4)), ...uniqSpecies.map(u => Number((isNeutron ? SD.getNeutronScatteringLength(u.el) : _xrdAtomicFormFactor(u.sp, sv, sim.params.useIonic)).toFixed(4)))]; }) }) },
      { key: "D", label: "(d) |F_hkl| / Cake", pngName: "XRD_StructureFactors.png", x: halfW, y: halfH, w: halfW, h: halfH,
        buildExactTable: () => ({ title: "Structure Factors |F_hkl|", headers: ["hkl", "sin(theta)/lambda", "d (A)", "mult", "F_re", "F_im", "|F_hkl|", "I_rel (%)"], rows: sim.allowedRefs.map(r => [r.hkl, Number(r.s.toFixed(5)), Number(r.d.toFixed(4)), r.mult, Number((r.fRe||0).toFixed(3)), Number((r.fIm||0).toFixed(3)), Number(r.absF.toFixed(3)), Number(r.irel.toFixed(3))]) }) }
    ];
    canvas._plotMeta = null;
    canvas._singlePanelExactTable = null;

  // ---------------- VIEW D: EXPERIMENTAL VS SIMULATED MATCH ----------------
  } else if (subView === "compare") {
    if (titleEl) titleEl.textContent = `🔬 Experimental vs. Simulated Residual — ${activeCase.crystal.formula}`;
    const px = 74, py = 44, pw = width - 104, phTop = height * 0.59, gap = 24, phBot = height - py - phTop - gap - 48;
    const pyBot = py + phTop + gap;
    const cmp = _xrdComputeExpComparison(sim, XRD_SIM_STATE.expData);

    const vpA = (!isOffscreen && typeof PlotViewportEngine !== "undefined")
      ? PlotViewportEngine.getViewport("xrd-main-canvas", "compare", "A") : null;
    const [xLo, xHi] = vpA ? PlotViewportEngine.applyRange(sim.params.twoThetaMin, sim.params.twoThetaMax, vpA, "x") : [sim.params.twoThetaMin, sim.params.twoThetaMax];
    const [yLo, yHi] = vpA ? PlotViewportEngine.applyRange(-4, 114, vpA, "y") : [-4, 114];

    const mTop = _xrdDrawSingleAxisFrame(
      ctx, px, py, pw, phTop, xLo, xHi, yLo, yHi,
      cmp ? `${activeCase.crystal.formula}: Experimental vs. Simulated (R_p=${cmp.rp.toFixed(2)}%, R_{wp}=${cmp.rwp.toFixed(2)}%)`
          : `${activeCase.crystal.formula}: Load Experimental .xy / .csv to Compute R_p & R_{wp}`,
      "", "Normalized Intensity (%)", st
    );

    ctx.save(); ctx.beginPath(); ctx.rect(px, py, pw, phTop); ctx.clip();
    const legPts = [], legItems = [{ label: "Simulated I_{calc}", color: pal[0] }];
    const calcPts = [];
    ctx.beginPath();
    for (let i = 0; i < sim.xs2t.length; i++) {
      const cx = mTop.toX(sim.xs2t[i]), cy = mTop.toY(sim.ysNorm[i]);
      calcPts.push([cx, cy]);
      if (i === 0) ctx.moveTo(cx, cy); else ctx.lineTo(cx, cy);
    }
    ctx.strokeStyle = pal[0]; ctx.lineWidth = 2.0; ctx.stroke();
    if (window.PlotLegendPlacer) PlotLegendPlacer.samplePolyline(calcPts, px, py, pw, phTop, legPts, 8);

    if (cmp) {
      legItems.unshift({ label: `Exp: ${XRD_SIM_STATE.expData.name}`, color: "#1e293b", dash: true });
      const stride = Math.max(1, Math.floor(cmp.diffXs.length / 450));
      ctx.strokeStyle = "#1e293b"; ctx.fillStyle = "#ffffff"; ctx.lineWidth = 1.25;
      for (let i = 0; i < cmp.diffXs.length; i += stride) {
        const ex = mTop.toX(cmp.diffXs[i]), ey = mTop.toY(cmp.diffObs[i]);
        ctx.beginPath(); ctx.arc(ex, ey, 2.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
    }
    ctx.restore();
    _xrdDrawSmartLegend(ctx, legItems, px, py, pw, phTop, legPts, st);

    let rMaxAbs = 15;
    if (cmp) rMaxAbs = Math.max(10, ...cmp.diffRes.map(v => Math.abs(v) * 1.15));
    const mBot = _xrdDrawSingleAxisFrame(ctx, px, pyBot, pw, phBot, xLo, xHi, -rMaxAbs, rMaxAbs, "", "Diffraction Angle 2θ (deg.)", "I_{obs} − I_{calc}", st);
    ctx.save(); ctx.beginPath(); ctx.rect(px, pyBot, pw, phBot); ctx.clip();
    ctx.strokeStyle = "#94a3b8"; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(px, mBot.toY(0)); ctx.lineTo(px + pw, mBot.toY(0)); ctx.stroke();
    if (cmp) {
      ctx.beginPath();
      for (let i = 0; i < cmp.diffXs.length; i++) {
        const rx = mBot.toX(cmp.diffXs[i]), ry = mBot.toY(cmp.diffRes[i]);
        if (i === 0) ctx.moveTo(rx, ry); else ctx.lineTo(rx, ry);
      }
      ctx.strokeStyle = "#2563eb"; ctx.lineWidth = 1.5; ctx.stroke();
    } else {
      ctx.fillStyle = "#64748b"; ctx.font = `12px ${st.fontFamily}`; ctx.textAlign = "center";
      ctx.fillText("Load a 2-column (2θ, Intensity) experimental pattern in the sidebar to inspect residual profile.", px + pw / 2, pyBot + phBot / 2);
    }
    ctx.restore();

    canvas._vpPanels = [{ key: "A", label: "Exp vs Sim", px, py, pw, ph: phTop, hitX: 0, hitY: 0, hitW: width, hitH: pyBot + phBot, baseX: [sim.params.twoThetaMin, sim.params.twoThetaMax], baseY: [-4, 114] }];
    canvas._subPanelRects = [];
    canvas._plotMeta = { px, py, pw, ph: phTop, xLo, xHi, xMode: "2theta", toX: mTop.toX, toY: mTop.toY };
    canvas._singlePanelExactTable = cmp ? () => ({
      title: "Experimental vs Simulated XRD Profile",
      headers: ["2theta (deg)", "I_obs (%)", "I_calc (%)", "I_obs - I_calc"],
      rows: cmp.diffXs.map((x, i) => [Number(x.toFixed(4)), Number(cmp.diffObs[i].toFixed(4)), Number(cmp.diffCalc[i].toFixed(4)), Number(cmp.diffRes[i].toFixed(4))])
    }) : null;
  }

  ctx.restore();
}
window.renderXrdPlotCanvas = renderXrdPlotCanvas;

// ============================================================================
// 8. Clipboard Copy & Wide CSV / Multi-Sheet Native Excel Export
// ============================================================================

function copyXrdHD() {
  if (typeof copyCastepCanvasHD === "function") copyCastepCanvasHD("xrd-main-canvas", "XRD_Diffraction_Plot");
}
window.copyXrdHD = copyXrdHD;

function copyXrdTSV() {
  if (typeof copyCastepSubPanelData === "function") copyCastepSubPanelData("xrd-main-canvas", null);
}
window.copyXrdTSV = copyXrdTSV;

function exportXrdPNG() {
  const name = (_xrdGetActiveCase()?.crystal?.formula || "XRD") + "_Pattern.png";
  if (typeof exportCastepCanvasPNG === "function") exportCastepCanvasPNG("xrd-main-canvas", name);
}
window.exportXrdPNG = exportXrdPNG;

function exportXrdCSV() {
  const c = _xrdGetActiveCase();
  if (!c || !c.sim) {
    if (typeof showToast === "function") showToast("No XRD calculation available to export.", "warning");
    return;
  }
  const sim = c.sim;
  const headers = ["h", "k", "l", "hkl", "multiplicity", "two_theta_deg", "d_A", "Q_invA", "F_real", "F_imag", "abs_F", "phase_deg", "I_abs", "I_rel_pct", "LP_factor", "MarchDollase_tex", "status", "extinction_rule"];
  const rows = sim.allRefs.map(r => [
    r.h, r.k, r.l, r.hkl, r.mult,
    Number(r.twoTheta.toFixed(4)), Number(r.d.toFixed(5)), Number(r.q.toFixed(5)),
    Number((r.fRe ?? 0).toFixed(4)), Number((r.fIm ?? 0).toFixed(4)),
    Number(r.absF.toFixed(4)), Number(r.phaseDeg.toFixed(2)),
    Number((r.intAbs ?? 0).toFixed(4)), Number(r.irel.toFixed(3)),
    Number(r.lp.toFixed(4)), Number(r.texFactor.toFixed(4)),
    r.isExtinct ? "extinct" : "allowed", r.extReason || ""
  ]);
  const csv = typeof buildCsvString === "function" ? buildCsvString(headers, rows) : [headers.join(","), ...rows.map(r => r.join(","))].join("\n");
  if (typeof triggerBlobDownload === "function") {
    triggerBlobDownload(new Blob([csv], { type: "text/csv;charset=utf-8" }), `${c.crystal.formula}_XRD_Reflections.csv`);
  }
}
window.exportXrdCSV = exportXrdCSV;

function exportXrdXLSX() {
  const c = _xrdGetActiveCase();
  if (!c || !c.sim) {
    if (typeof showToast === "function") showToast("No XRD calculation available to export.", "warning");
    return;
  }
  const sim = c.sim;
  const sheets = [
    {
      name: "Profile_2theta_I",
      headers: ["2theta (deg)", "d (A)", "Q (A^-1)", "sin(theta)/lambda", "I_rel (%)", "I_abs"],
      rows: Array.from(sim.xs2t, (t, i) => {
        const s = Math.sin((t * Math.PI) / 360) / sim.params.lambda1;
        const d = s > 1e-6 ? 1 / (2 * s) : 0;
        const q = s * 4 * Math.PI;
        return [Number(t.toFixed(4)), Number(d.toFixed(5)), Number(q.toFixed(5)), Number(s.toFixed(5)), Number(sim.ysNorm[i].toFixed(4)), Number((sim.ysRaw ? sim.ysRaw[i] : 0).toFixed(4))];
      })
    },
    {
      name: "Bragg_Reflections",
      headers: ["h", "k", "l", "hkl", "m", "2theta (deg)", "d (A)", "Q (A^-1)", "F_real", "F_imag", "|F_hkl|", "phase (deg)", "I_abs", "I_rel (%)", "LP", "status", "extinction_rule"],
      rows: sim.allRefs.map(r => [
        r.h, r.k, r.l, r.hkl, r.mult,
        Number(r.twoTheta.toFixed(4)), Number(r.d.toFixed(5)), Number(r.q.toFixed(5)),
        Number((r.fRe ?? 0).toFixed(4)), Number((r.fIm ?? 0).toFixed(4)),
        Number(r.absF.toFixed(4)), Number(r.phaseDeg.toFixed(2)),
        Number((r.intAbs ?? 0).toFixed(4)), Number(r.irel.toFixed(3)),
        Number(r.lp.toFixed(4)), r.isExtinct ? "extinct" : "allowed", r.extReason || ""
      ])
    }
  ];
  if (XRD_SIM_STATE.cases.length > 1) {
    sheets.push({
      name: "Multi_Structure_Summary",
      headers: ["Case", "Sweep X", "Formula", "Space Group", "a (A)", "b (A)", "c (A)", "V (A^3)", "Top hkl", "Top 2theta (deg)", "Top d (A)"],
      rows: XRD_SIM_STATE.cases.filter(x => x.sim).map(x => [
        x.name, x.xVal, x.crystal.formula, x.crystal.spaceGroup,
        Number(x.crystal.a.toFixed(4)), Number(x.crystal.b.toFixed(4)), Number(x.crystal.c.toFixed(4)),
        Number(x.crystal.volume.toFixed(3)),
        x.sim.topPeak ? x.sim.topPeak.hkl : "", x.sim.topPeak ? Number(x.sim.topPeak.twoTheta.toFixed(4)) : "",
        x.sim.topPeak ? Number(x.sim.topPeak.d.toFixed(5)) : ""
      ])
    });
  }
  if (typeof buildXlsxBlob === "function" && typeof triggerBlobDownload === "function") {
    const blob = buildXlsxBlob(sheets);
    if (blob) triggerBlobDownload(blob, `${c.crystal.formula}_XRD_Analysis.xlsx`);
  }
}
window.exportXrdXLSX = exportXrdXLSX;

// ============================================================================
// 9. Initialization, Drag-Drop, Hover Readout (1D & SAED Nodes) & Context Menu
// ============================================================================

function initXrdSimulatorTab() {
  populateXrdLibrarySelect();
  populateXrdDemoSelect();
  _syncXrdEnergyFromLambda();

  const dz = document.getElementById("xrd-dropzone");
  if (dz && !XRD_SIM_STATE.dragBound) {
    XRD_SIM_STATE.dragBound = true;
    ["dragenter", "dragover"].forEach(ev => dz.addEventListener(ev, e => {
      e.preventDefault(); e.stopPropagation(); dz.classList.add("pd-drop-active");
    }));
    ["dragleave", "drop"].forEach(ev => dz.addEventListener(ev, e => {
      e.preventDefault(); e.stopPropagation(); dz.classList.remove("pd-drop-active");
    }));
    dz.addEventListener("drop", async e => {
      const files = Array.from(e.dataTransfer?.files || []);
      if (files.length) await handleXrdFilesUpload({ target: { files } }, true, false);
    });
  }

  const canvas = document.getElementById("xrd-main-canvas");
  if (canvas && !XRD_SIM_STATE.mouseBound) {
    XRD_SIM_STATE.mouseBound = true;
    canvas.title = "Ctrl+Scroll: Zoom • Left-Drag: Box Zoom • Middle-Drag: Pan • Double-Click: Reset • Right-Click: Copy HD/TSV";

    if (typeof CASTEP_PLOT_CTX_SPECS !== "undefined" && !CASTEP_PLOT_CTX_SPECS["xrd-main-canvas"]) {
      CASTEP_PLOT_CTX_SPECS["xrd-main-canvas"] = {
        label: "X-Ray & Neutron Diffraction Analysis",
        pngName: "XRD_Diffraction_Profile.png",
        dataItems: []
      };
    }
    canvas.addEventListener("contextmenu", ev => {
      if (typeof showCastepPlotContextMenu === "function") {
        ev.preventDefault();
        showCastepPlotContextMenu("xrd-main-canvas", ev.clientX, ev.clientY);
      }
    });

    if (typeof PlotViewportEngine !== "undefined") {
      PlotViewportEngine.attach(canvas, {
        isActive: () => Boolean(_xrdGetActiveCase()?.sim),
        getViewKey: () => XRD_SIM_STATE.subView,
        getPanels: () => canvas._vpPanels || [],
        onRender: () => renderXrdPlotCanvas()
      });
    }

    canvas.addEventListener("mousemove", ev => {
      const c = _xrdGetActiveCase();
      const sim = c?.sim;
      const readout = document.getElementById("xrd-plot-readout");
      if (!sim) return;
      const rect = canvas.getBoundingClientRect();
      const { w: cw, h: ch } = typeof getCanvasLogicalSize === "function"
        ? getCanvasLogicalSize(canvas) : { w: rect.width, h: rect.height };
      const mx = ((ev.clientX - rect.left) / (rect.width || 1)) * cw;
      const my = ((ev.clientY - rect.top) / (rect.height || 1)) * ch;

      // Reciprocal Space SAED Node Hover Inspection
      if (XRD_SIM_STATE.subView === "reciprocal" && Array.isArray(canvas._saedNodes) && canvas._saedNodes.length) {
        let best = null, bestDist = 14;
        for (let i = 0; i < canvas._saedNodes.length; i++) {
          const nd = canvas._saedNodes[i];
          const dist = Math.hypot(mx - nd.sx, my - nd.sy);
          if (dist < bestDist) { bestDist = dist; best = nd; }
        }
        if (best !== XRD_SIM_STATE.saedHoverNode) {
          XRD_SIM_STATE.saedHoverNode = best;
          renderXrdPlotCanvas();
        }
        if (best && readout) {
          const stTxt = best.isExtinct
            ? `<span style="color:#dc2626; font-weight:700;">Extinct (${escapeHtml(best.extReason)})</span>`
            : `|F| = <strong>${best.absF.toFixed(2)}</strong> · φ = ${best.phaseDeg.toFixed(1)}°`;
          readout.innerHTML = `Reciprocal node <strong style="color:var(--primary);">(${best.h} ${best.k} ${best.l})</strong> · d = <strong>${best.d.toFixed(4)} Å</strong> · 2θ = <strong>${best.twoTheta.toFixed(3)}°</strong> · ${stTxt}`;
        }
        return;
      }

      const meta = canvas._plotMeta;
      if (!meta) return;
      if (mx < meta.px || mx > meta.px + meta.pw || my < meta.py || my > meta.py + meta.ph) {
        if (XRD_SIM_STATE.hoverInfo) { XRD_SIM_STATE.hoverInfo = null; renderXrdPlotCanvas(); }
        return;
      }
      const xCoord = meta.xLo + ((mx - meta.px) / meta.pw) * (meta.xHi - meta.xLo);
      const twoTheta = _xrdXCoordToTwoTheta(xCoord, sim.params.lambda1, meta.xMode);
      const sinT = Math.sin((twoTheta * Math.PI) / 360);
      const d = sinT > 1e-6 ? sim.params.lambda1 / (2 * sinT) : Infinity;
      const q = sinT > 1e-6 ? (4 * Math.PI * sinT) / sim.params.lambda1 : 0;
      const sVal = sinT > 1e-6 ? sinT / sim.params.lambda1 : 0;

      let near = null, nearDist = Infinity;
      sim.allowedRefs.forEach(r => {
        const d2t = Math.abs(r.twoTheta - twoTheta);
        if (d2t < nearDist) { nearDist = d2t; near = r; }
      });
      XRD_SIM_STATE.hoverInfo = { xCoord };
      renderXrdPlotCanvas();
      if (readout) {
        const nearHtml = near && nearDist < 5.0
          ? `&nbsp;|&nbsp; Nearest Bragg: <strong style="color:var(--primary);">${escapeHtml(near.hkl)}</strong> @ <strong>${near.twoTheta.toFixed(3)}°</strong> (d=${near.d.toFixed(4)} Å, |F|=${near.absF.toFixed(2)}, m=${near.mult}, I=${near.irel.toFixed(1)}%)`
          : "";
        readout.innerHTML = `2θ = <strong>${twoTheta.toFixed(3)}°</strong> · d = <strong>${Number.isFinite(d) ? d.toFixed(4) : "∞"} Å</strong> · Q = <strong>${q.toFixed(4)} Å⁻¹</strong> · sinθ/λ = <strong>${sVal.toFixed(4)} Å⁻¹</strong>${nearHtml}`;
      }
    });

    canvas.addEventListener("mouseleave", () => {
      let dirty = false;
      if (XRD_SIM_STATE.hoverInfo) { XRD_SIM_STATE.hoverInfo = null; dirty = true; }
      if (XRD_SIM_STATE.saedHoverNode) { XRD_SIM_STATE.saedHoverNode = null; dirty = true; }
      if (dirty) renderXrdPlotCanvas();
    });
  }

  if (!XRD_SIM_STATE.initialized) {
    XRD_SIM_STATE.initialized = true;
    if (!XRD_SIM_STATE.cases.length) {
      loadXrdDemoPreset("si_srm640f");
      return;
    }
  }
  recomputeAndRenderXrd();
}
window.initXrdSimulatorTab = initXrdSimulatorTab;
