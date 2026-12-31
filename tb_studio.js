// ============================================================================
// Tight-Binding Suite — CastAn/VaspAn-Unified Workbench Controller (v404)
// Exposes: window.TB_STUDIO, window.initTightBindingTab
//
// Full Visual & Interactive Parity with CastAn & VaspAn:
//  - Shared .castep-studio-header, .castep-kpi-grid, .castep-studio-workbench,
//    .castep-jobs-sidebar, .castep-main-stage, balanced 4+4 .castep-stage-tabs-2row,
//    and identical CastAn/VaspAn Publication Plot Format Bar (300–600 DPI presets)
//  - Every plot card wrapped in .vaspan-plot-card + .vp-card-bar with live cursor
//    coordinates, Zoomed pill, ＋ / － / ↺ / 🏷️ / 📋 HD / 📊 Data + Right-click menu
//  - Rubber-Band Box-Zoom, Ctrl+Wheel Zoom, Shift/Middle-Drag Pan & Double-click Reset
//    across Band Structure, 2D BZ Heatmap, Total/PDOS, and 1st Brillouin Zone!
// ============================================================================

(function (global) {
  "use strict";

  let _initialized = false;
  let _worker = null;
  let _workerFailed = false;
  let _reqId = 0;
  let _auxReqId = 0;
  let _debounceTimer = null;

  const STATE = {
    activeSubTab: "bands", // builder | bands | surf_dos | topology | ribbon | optics | fit
    sidebarMode: "models", // models | pert
    modelId: "tmd_3band",
    customModel: null,
    customCutoff: 3.1,
    params: {},
    pert: {
      spinful: false,
      lambdaSoc: 0.0,
      rashba: 0.0,
      magX: 0.0,
      magY: 0.0,
      magZ: 0.0,
      afm: false,
      efieldZ: 0.0,
      bzTesla: 0.0,
      gauge: "atomic",
      scalingLaw: "harrison",
      scalingEta: 2.0,
      strain: { exx: 0, eyy: 0, ezz: 0, exy: 0 }
    },
    kPath: [],
    nPerSeg: 52,

    // View & plot options
    bandColorMode: "spinZ",
    selectedOrb: "all",
    splitDos: true,
    pickedPoint: null,

    // Lattice 3D viewer state
    latView: { mode: "real", yaw: 0.54, pitch: 0.68, zoom: 1.0, panX: 0, panY: 0 },
    inspectKFrac: [1 / 3, 1 / 3, 0],

    // 2D/3D Surface & DOS options
    surfMode: "2d",
    surfBandIdx: 1,
    surfNGrid: 42,
    surfContourE: null,
    surfShowContours: true,
    surfShowSpin: false,
    surfView3D: { yaw: 0.65, pitch: 0.62, zoom: 1.0, panX: 0, panY: 0 },

    dosMesh: 34,
    dosSigma: 0.055,
    dosBroaden: "gaussian",
    dosTargetNe: null,
    dosShowPdos: true,

    // Phase 2A: Topology, Berry Curvature, Wilson Loop Z2, Quantum Metric, BCD & Orbital Hall
    topo: null,
    topoBusy: false,
    topoOpts: { nOcc: null, nk: 24, eta: 0.015, nMap: 34, rightMode: "hall", mapMode: "berry", showSpinMap: false, asinhScale: true },

    // Phase 2B & 2C: Nanoribbons, Slabs, Edge States & Sancho-Rubio Semi-Infinite ARPES
    ribbon: null,
    surfaceGreen: null,
    ribbonBusy: false,
    ribbonOpts: { mode: "finite", edgeType: "zigzag", surfaceSide: "top", arpesSlice: "edc", width: 18, nk: 60, vTop: 0.0, vBot: 0.0 },

    // Phase 3A: Optical Conductivity & Valley Circular Dichroism
    optics: null,
    opticsBusy: false,
    opticsOpts: { mode: "linear", nk: 24, gamma: 0.055, wMax: 5.5, nMap: 32 },

    // Phase 3B: DFT-to-TB Parameter Fitting (Global DE + Local Polish) & 4-Pillar Validation
    fitRef: null,      // { source, label, kDist, ksFrac, refBands: [{tbBandIdx, energies}] }
    fitResult: null,   // { initialRmseMeV, finalRmseMeV, energyShift, evalCount, fittedParams, history, fittedBands }
    fitBusy: false,
    fitProgress: null, // live worker progress telemetry { phase, phaseLabel, detail, pct, evalCount, estTotalEvals, initialRmseMeV, bestRmseMeV, bestParams, history, elapsedMs, etaMs }
    auxProgress: null, // live worker progress telemetry for Topology / Ribbon / Optics { job, phaseLabel, detail, pct, elapsedMs, etaMs }
    _activeFitOpts: null,
    fitOpts: { autoShift: true, eMin: -3.0, eMax: 3.5, maxIter: 180, bandScope: "frontier", algorithm: "de_hybrid", gapWeight: 2.5, crossingAware: true, selectedKeys: {} },
    validation: null,
    validationBusy: false,

    // Recognized Uploaded CASTEP/VASP Crystal & Multi-Method Context
    uploadedCrystal: null, // { struct, recognition, dftKind, folderName, activeMethod, hasDftBands }

    // UI state
    formatOpen: false,
    kPathEditorOpen: false,
    searchQuery: "",
    libPickerOpen: false,

    // Cached physics results
    compiled: null,
    bands: null,
    surface: null,
    dos: null,
    hk: null,
    lastElapsedMs: 0,
    solverMode: "Web Worker",
    lastError: null
  };

  function esc(s) {
    return String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function fmt(v, d = 3) {
    if (v == null || !Number.isFinite(v)) return "—";
    if (Math.abs(v) < 1e-10) return (0).toFixed(d);
    return Number(v).toFixed(d);
  }

  // ---- Universal Scientific Math & Subscript/Superscript HTML Formatter ----
  function fmtOrbHtml(orb) {
    const map = {
      s: "s", "s*": "s<sup>*</sup>",
      px: "p<sub>x</sub>", py: "p<sub>y</sub>", pz: "p<sub>z</sub>",
      dxy: "d<sub>xy</sub>", dyz: "d<sub>yz</sub>", dzx: "d<sub>zx</sub>",
      "dx2-y2": "d<sub>x²−y²</sub>", dz2: "d<sub>z²</sub>"
    };
    return map[String(orb || "").trim()] || esc(orb);
  }

  function fmtMathHtml(raw) {
    let s = esc(raw);
    // Angle-bracket spin notations like <S_z>
    s = s.replace(/&lt;S_([xyz])&gt;/g, "⟨S<sub>$1</sub>⟩");
    s = s.replace(/⟨S([xyz])⟩/g, "⟨S<sub>$1</sub>⟩");
    // Braced ^{...} and _{...}
    s = s.replace(/\^\{([^}]+)\}/g, "<sup>$1</sup>");
    s = s.replace(/_\{([^}]+)\}/g, "<sub>$1</sub>");
    // Explicit orbital codes (standalone or after colon, e.g. M:dz2↑ or M:dx2-y2↓)
    s = s.replace(/(^|[\s:(,])dx2-y2(?=$|[\s),:;↑↓])/g, "$1d<sub>x²−y²</sub>");
    s = s.replace(/(^|[\s:(,])dz2(?=$|[\s),:;↑↓])/g, "$1d<sub>z²</sub>");
    s = s.replace(/(^|[\s:(,])d(xy|yz|zx)(?=$|[\s),:;↑↓])/g, "$1d<sub>$2</sub>");
    s = s.replace(/(^|[\s:(,])p([xyz])(?=$|[\s),:;↑↓])/g, "$1p<sub>$2</sub>");
    // Standard single-letter physics symbols with underscores (e.g. λ_SO, α_R, M_z, ε_s, V_ssσ, E_g, E_F, ΔE_SO, c†_i, t_ab, Ω_n, σ_xy)
    // Word-boundary guard prevents mangling underscore filenames like WSe2_Gr_BandStr or WS2_MoSe2!
    s = s.replace(/c†_([A-Za-z0-9]+)/g, "c<sup>†</sup><sub>$1</sub>");
    s = s.replace(/(^|[\s([,\/+\-−=⟨:])([A-Za-zα-ωΑ-ΩΔεγλσΩτν])_([A-Za-z0-9α-ωΑ-Ω±−]{1,3})(?=$|[\s)\],\/+\-−=⟩:;*·])/g, "$1$2<sub>$3</sub>");
    // Superscripts like s*, m*, m_e*, m_h*
    s = s.replace(/\bm<sub>([eh])<\/sub>\*/g, "m<sub>$1</sub><sup>*</sup>");
    s = s.replace(/\bm\*/g, "m<sup>*</sup>");
    s = s.replace(/\bs\*/g, "s<sup>*</sup>");
    return s;
  }

  function renderLatexFormulaHtml(model) {
    if (model && model.formulaLatex && global.katex && typeof global.katex.renderToString === "function") {
      try {
        return `<div class="tb-katex-formula">${global.katex.renderToString(model.formulaLatex, { displayMode: false, throwOnError: false })}</div>`;
      } catch (_) {}
    }
    return `<div class="tb-formula-line">${fmtMathHtml(model?.formula || "")}</div>`;
  }

  function notify(msg, type = "info") {
    if (typeof global.showToast === "function") {
      global.showToast(msg, type);
      return;
    }
    const el = document.getElementById("tb-status-pill-txt");
    if (el) el.textContent = msg;
  }

  // ---- CastAn / VaspAn Identical Plot Card Helper (with Zoom, Legend, Copy HD & Copy TSV Data) ----
  function buildPlotCard(cid, label, canvasCls = "tb-canvas", extraTop = "", extraBottom = "") {
    const safeTitle = esc(label.replace(/[_{}]/g, "")).replace(/'/g, "");
    const legOn = global.TB_PLOTS ? global.TB_PLOTS.isLegendVisible(cid) : true;
    return `
      <div class="vaspan-plot-card">
        <div class="vp-card-bar">
          <span class="vp-card-title">${fmtMathHtml(label)}</span>
          <span id="${cid}-coord-readout" class="vp-coord-readout"></span>
          <span id="${cid}-zoom-badge" class="vp-zoom-badge" style="display:none;">Zoomed</span>
          <div class="vp-card-tools">
            <button type="button" class="vp-mini-btn" onclick="TB_PLOTS.zoomByFactor('${cid}', 0.72)" title="Zoom In (or Drag Box / Ctrl+Wheel)">＋</button>
            <button type="button" class="vp-mini-btn" onclick="TB_PLOTS.zoomByFactor('${cid}', 1.38)" title="Zoom Out">－</button>
            <button type="button" class="vp-mini-btn" onclick="TB_PLOTS.resetZoom('${cid}')" title="Reset Zoom (or Double-Click)">↺</button>
            <button type="button" class="vp-mini-btn vaspan-legend-btn ${legOn ? "is-on" : ""}" data-tb-legend="${cid}" onclick="TB_PLOTS.toggleLegend('${cid}')" title="Show / Hide Legend">🏷️</button>
            <button type="button" class="vp-mini-btn vp-mini-accent" onclick="TB_PLOTS.copyCanvasHD('${cid}', '${safeTitle}')" title="Copy High-DPI Image (300–600 DPI PNG)">📋 HD</button>
            <button type="button" class="vp-mini-btn" onclick="TB_PLOTS.copyPlotDataTSV('${cid}')" title="Copy Numerical Data (TSV — paste into Origin / Excel)">📊 Data</button>
          </div>
        </div>
        ${extraTop}
        <canvas id="${cid}" class="${canvasCls}"></canvas>
        ${extraBottom}
      </div>
    `;
  }

  // ---- Web Worker Lifecycle ----
  function ensureWorker() {
    if (_workerFailed || typeof Worker === "undefined") return null;
    if (_worker) return _worker;
    try {
      _worker = new Worker("tb_worker.js?v=443");
      _worker.onmessage = handleWorkerMessage;
      _worker.onerror = () => {
        _workerFailed = true;
        try { _worker.terminate(); } catch (_) {}
        _worker = null;
        STATE.solverMode = "Main Thread";
        scheduleSolve({ immediate: true });
      };
      STATE.solverMode = "Web Worker";
      return _worker;
    } catch (_) {
      _workerFailed = true;
      STATE.solverMode = "Main Thread";
      return null;
    }
  }

  function handleWorkerMessage(ev) {
    const msg = ev.data || {};
    if (msg.type === "fit_progress") {
      if (msg.id !== _auxReqId || !STATE.fitBusy) return;
      STATE.fitProgress = msg.progress || null;
      updateFitProgressUI();
      return;
    }
    if (msg.type === "aux_progress") {
      if (msg.id !== _auxReqId) return;
      STATE.auxProgress = msg.progress || null;
      updateAuxProgressUI(msg.progress?.job || "");
      return;
    }
    const isAux = msg.type === "solve_topology" || msg.type === "solve_ribbon" || msg.type === "solve_surface_green" || msg.type === "solve_optics" || msg.type === "run_fit" || msg.type === "eval_fitted_snapshot" || msg.type === "validate_model";
    if (isAux) {
      if (msg.id !== _auxReqId) return;
      STATE.lastElapsedMs = msg.elapsedMs || 0;
      if (msg.type === "solve_topology") { STATE.topoBusy = false; STATE.auxProgress = null; updateAuxProgressUI("topology"); }
      if (msg.type === "solve_ribbon" || msg.type === "solve_surface_green") { STATE.ribbonBusy = false; STATE.auxProgress = null; updateAuxProgressUI("ribbon"); }
      if (msg.type === "solve_optics") { STATE.opticsBusy = false; STATE.auxProgress = null; updateAuxProgressUI("optics"); }
      if (msg.type === "run_fit") { STATE.fitBusy = false; STATE.fitProgress = null; }
      if (msg.type === "validate_model") STATE.validationBusy = false;
      if (!msg.ok) {
        STATE.lastError = msg.error || "Solver error";
        if (msg.type === "run_fit") updateFitProgressUI();
        notify(`Tight-Binding solver notice: ${STATE.lastError}`, "error");
        updateTelemetryAndViews();
        return;
      }
      STATE.lastError = null;
      if (msg.type === "solve_topology") {
        STATE.topo = msg.result;
        if (STATE.activeSubTab === "topology") drawTopologyCanvases();
      } else if (msg.type === "solve_ribbon") {
        STATE.ribbon = msg.result;
        if (STATE.activeSubTab === "ribbon") drawRibbonCanvases();
      } else if (msg.type === "solve_surface_green") {
        STATE.surfaceGreen = msg.result;
        if (STATE.activeSubTab === "ribbon") drawRibbonCanvases();
      } else if (msg.type === "solve_optics") {
        STATE.optics = msg.result;
        if (STATE.activeSubTab === "optics") drawOpticsCanvases();
      } else if (msg.type === "validate_model") {
        STATE.validation = msg.result;
        renderValidationScorecardBox();
        notify(`🔬 4-Pillar Validation complete: ${msg.result.scorePct}% (${msg.result.passCount}/${msg.result.totalCount} checks passed).`, msg.result.scorePct >= 80 ? "success" : "info");
      } else if (msg.type === "eval_fitted_snapshot") {
        if (STATE.fitResult && msg.result) {
          STATE.fitResult.fittedBands = msg.result.fittedBands;
          STATE.fitResult.fittedOnRefKs = msg.result.fittedOnRefKs;
        }
        if (STATE.activeSubTab === "fit") drawFitCanvases();
      } else if (msg.type === "run_fit") {
        STATE.fitResult = msg.result;
        updateFitProgressUI();
        const shouldAutoApply = Boolean(STATE._autoApplyNextFit && msg.result.finalRmseMeV < msg.result.initialRmseMeV);
        STATE._autoApplyNextFit = false;
        if (shouldAutoApply) {
          applyFittedParamsToActiveModel(false);
        }
        if (STATE.activeSubTab === "fit") drawFitCanvases();
        const secStr = msg.elapsedMs ? ` in ${(msg.elapsedMs / 1000).toFixed(1)}s` : "";
        notify(`🎯 Fit converged (${msg.result.algorithmUsed || "Hybrid"})${secStr}: RMSE ${msg.result.initialRmseMeV.toFixed(1)} → ${msg.result.finalRmseMeV.toFixed(2)} meV (${msg.result.evalCount} evals)${shouldAutoApply ? " — applied to all tabs!" : "."}`, "success");
      }
      renderKpis();
      return;
    }

    if (msg.id !== _reqId) return;
    STATE.lastElapsedMs = msg.elapsedMs || 0;
    if (!msg.ok) {
      STATE.lastError = msg.error || "Solver error";
      updateTelemetryAndViews();
      return;
    }
    STATE.lastError = null;
    const r = msg.result;
    if (msg.type === "solve_all") {
      STATE.bands = r.bands;
      if (r.surface) STATE.surface = r.surface;
      if (r.dos) STATE.dos = r.dos;
      if (r.hk) STATE.hk = r.hk;
    } else if (msg.type === "solve_bands") {
      STATE.bands = r;
    } else if (msg.type === "solve_surface") {
      STATE.surface = r;
    } else if (msg.type === "solve_dos") {
      STATE.dos = r;
    } else if (msg.type === "inspect_hk") {
      STATE.hk = r;
    }
    syncAutoDefaultsAfterSolve();
    updateTelemetryAndViews();
    if (STATE.activeSubTab === "topology") solveTopology();
    else if (STATE.activeSubTab === "ribbon") solveRibbon();
    else if (STATE.activeSubTab === "optics") solveOptics();
  }

  function syncAutoDefaultsAfterSolve() {
    if (STATE.bands && STATE.surfBandIdx >= STATE.bands.nBands) {
      STATE.surfBandIdx = Math.max(0, STATE.bands.summary.nOcc - 1);
    }
    if (STATE.dos && STATE.surfContourE == null) {
      STATE.surfContourE = Number(STATE.dos.eFermi.toFixed(3));
    }
  }

  // ---- Build Active Model Spec ----
  function buildActiveSpec() {
    const M = global.TB_MODELS;
    const extra = {
      gauge: STATE.pert.gauge,
      scalingLaw: STATE.pert.scalingLaw,
      scalingParams: { eta: STATE.pert.scalingEta },
      strain: { ...STATE.pert.strain },
      perturbations: {
        spinful: Boolean(STATE.pert.spinful),
        lambdaSoc: Number(STATE.pert.lambdaSoc) || 0,
        rashba: Number(STATE.pert.rashba) || 0,
        magX: Number(STATE.pert.magX) || 0,
        magY: Number(STATE.pert.magY) || 0,
        magZ: Number(STATE.pert.magZ) || 0,
        afm: Boolean(STATE.pert.afm),
        Ex: 0,
        Ey: 0,
        Ez: Number(STATE.pert.efieldZ) || 0,
        Bz: Number(STATE.pert.bzTesla) || 0,
        efield: [0, 0, Number(STATE.pert.efieldZ) || 0],
        bzTesla: Number(STATE.pert.bzTesla) || 0
      }
    };
    if (STATE.modelId === "custom_crystal" && STATE.customModel) {
      const merged = Object.assign({}, STATE.customModel.spec, extra);
      if (STATE.customModel.kind === "wannier90") merged.gauge = "lattice";
      return merged;
    }
    const model = M.getModelById(STATE.modelId);
    const spec = model.build(STATE.params, extra);
    if (spec.spinful) extra.perturbations.spinful = true;
    return spec;
  }

  function selectModel(modelId, customObj = null, opts = {}) {
    const M = global.TB_MODELS;
    if (STATE.fitBusy && _worker) {
      try { _worker.terminate(); } catch (_) {}
      _worker = null;
      ++_auxReqId;
      STATE.fitBusy = false;
      STATE.fitProgress = null;
    }
    if (global.TB_PLOTS) global.TB_PLOTS.resetAllZooms();
    STATE.pickedPoint = null;
    STATE.surfContourE = null;
    STATE.dosTargetNe = null;
    STATE.bands = null;
    STATE.surface = null;
    STATE.dos = null;
    STATE.topo = null;
    STATE.topoOpts.nOcc = null;
    STATE.topoOpts.mapMode = "berry";
    STATE.topoOpts.showSpinMap = false;
    STATE.ribbon = null;
    STATE.surfaceGreen = null;
    STATE.optics = null;
    STATE.fitRef = null;
    STATE.fitResult = null;
    STATE.validation = null;
    STATE.fitOpts.selectedKeys = {};
    STATE.pert.strain = { exx: 0, eyy: 0, ezz: 0, exy: 0 };
    STATE.pert.lambdaSoc = 0;
    STATE.pert.rashba = 0;
    STATE.pert.magX = 0;
    STATE.pert.magY = 0;
    STATE.pert.magZ = 0;
    STATE.pert.afm = false;
    STATE.pert.efieldZ = 0;
    STATE.pert.bzTesla = 0;

    if (modelId === "custom_crystal" && customObj) {
      STATE.modelId = "custom_crystal";
      STATE.customModel = customObj;
      if (customObj.cutoff) STATE.customCutoff = customObj.cutoff;
      STATE.params = {};
      STATE.kPath = customObj.kPath.map(p => ({ label: p.label, k: [...p.k] }));
      STATE.pert.spinful = Boolean(customObj.spec.spinful);
      STATE.pert.gauge = customObj.kind === "wannier90" ? "lattice" : "atomic";
      STATE.bandColorMode = "orbital";
      STATE.surfBandIdx = Math.max(0, (customObj.spec.defaultFilling || 1) - 1);
      const kTick = STATE.kPath.find(t => t.label === "K") || STATE.kPath[0];
      STATE.inspectKFrac = [...kTick.k];
    } else {
      const m = M.getModelById(modelId);
      STATE.modelId = m.id;
      STATE.params = M.getDefaultParamValues(m);
      STATE.kPath = m.defaultKPath.map(p => ({ label: p.label, k: [...p.k] }));
      STATE.pert.gauge = "atomic";
      const probeSpec = m.build(STATE.params, {});
      STATE.pert.spinful = Boolean(probeSpec.spinful);
      STATE.bandColorMode = probeSpec.spinful ? "spinZ" : (m.id === "graphene_sp3" || m.id === "silicon_sp3s" ? "orbital" : "standard");
      STATE.selectedOrb = "all";
      STATE.surfBandIdx = Math.max(0, (probeSpec.defaultFilling || 1) - 1);
      const kTick = STATE.kPath.find(t => t.label === "K") || STATE.kPath[0];
      STATE.inspectKFrac = [...kTick.k];
    }

    try { STATE.compiled = global.TB_PHYSICS.compileModel(buildActiveSpec()); } catch (_) {}
    if (!opts.skipSolve) {
      renderSidebarDynamic();
      renderKpis();
      renderSubTabStage();
      scheduleSolve({ immediate: true });
    }
  }

  // ---- Unified Live Progress & Cancellation Helpers for Topology / Ribbon / Optics ----
  function buildAuxProgressBannerHtml(prefix, busy) {
    return `
      <div id="tb-${prefix}-progress-box" class="tb-fit-progress-box tb-aux-progress-box" style="display:${busy ? "block" : "none"};">
        <div class="tb-fit-prog-top">
          <span class="tb-fit-prog-dot"></span>
          <strong id="tb-${prefix}-prog-phase" class="tb-fit-prog-phase">Computing in Web Worker...</strong>
          <span id="tb-${prefix}-prog-detail" class="tb-fit-prog-detail"></span>
          <span id="tb-${prefix}-prog-time" class="tb-fit-prog-time tb-mono"></span>
          <button type="button" class="btn btn-outline btn-sm tb-btn-stop" id="tb-${prefix}-prog-stop" title="Cancel active Web Worker computation">⏹ Cancel</button>
        </div>
        <div class="tb-fit-prog-bar-row">
          <div class="tb-fit-prog-bar-wrap"><div id="tb-${prefix}-prog-fill" class="tb-fit-prog-bar-fill" style="width:3%;"></div></div>
          <span id="tb-${prefix}-prog-pct" class="tb-fit-prog-pct tb-mono">3%</span>
        </div>
      </div>
    `;
  }

  function updateAuxProgressUI(job) {
    const map = {
      topology: { prefix: "topo", busy: STATE.topoBusy, stId: "tb-topo-status" },
      ribbon:   { prefix: "rib",  busy: STATE.ribbonBusy, stId: "tb-rib-status" },
      optics:   { prefix: "opt",  busy: STATE.opticsBusy, stId: "tb-opt-status" }
    };
    const cfg = map[job];
    if (!cfg) return;
    const box = document.getElementById(`tb-${cfg.prefix}-progress-box`);
    const p = STATE.auxProgress && STATE.auxProgress.job === job ? STATE.auxProgress : null;
    if (!cfg.busy) {
      if (box) box.style.display = "none";
      return;
    }
    if (box) {
      box.style.display = "block";
      const pct = Math.max(1, Math.min(99, Math.round(p?.pct || 3)));
      const phaseEl = document.getElementById(`tb-${cfg.prefix}-prog-phase`);
      const detailEl = document.getElementById(`tb-${cfg.prefix}-prog-detail`);
      const timeEl = document.getElementById(`tb-${cfg.prefix}-prog-time`);
      const fillEl = document.getElementById(`tb-${cfg.prefix}-prog-fill`);
      const pctEl = document.getElementById(`tb-${cfg.prefix}-prog-pct`);
      if (phaseEl) phaseEl.textContent = p?.phaseLabel || "Computing in Web Worker...";
      if (detailEl) detailEl.textContent = p?.detail || "";
      if (timeEl) {
        const etaPart = p?.etaMs != null ? ` · ETA ~${fmtDurationMs(p.etaMs)}` : "";
        timeEl.textContent = p ? `Elapsed ${fmtDurationMs(p.elapsedMs || 0)}${etaPart}` : "";
      }
      if (fillEl) fillEl.style.width = `${pct}%`;
      if (pctEl) pctEl.textContent = `${pct}%`;
    }
    const stEl = document.getElementById(cfg.stId);
    if (stEl && p) stEl.textContent = `${p.pct || 0}% · ${p.phaseLabel}`;
  }

  function cancelAuxJob(job) {
    if (_worker) {
      try { _worker.terminate(); } catch (_) {}
      _worker = null;
    }
    ++_auxReqId;
    STATE.topoBusy = false;
    STATE.ribbonBusy = false;
    STATE.opticsBusy = false;
    STATE.auxProgress = null;
    updateAuxProgressUI(job);
    const labelMap = { topology: "Topology & Berry", ribbon: "Nanoribbon", optics: "Optical & CD" };
    if (job === "topology") drawTopologyCanvases();
    else if (job === "ribbon") drawRibbonCanvases();
    else if (job === "optics") drawOpticsCanvases();
    notify(`⏹ Cancelled ${labelMap[job] || "computation"} job.`, "info");
  }

  // ---- Auxiliary Phase 2 & Phase 3 Web Worker Dispatchers ----
  function solveTopology() {
    if ((STATE.topoBusy || STATE.ribbonBusy || STATE.opticsBusy || STATE.fitBusy) && _worker) {
      try { _worker.terminate(); } catch (_) {}
      _worker = null;
      STATE.ribbonBusy = false; STATE.opticsBusy = false; STATE.fitBusy = false; STATE.fitProgress = null;
    }
    const spec = buildActiveSpec();
    const topoOpts = {
      nOcc: STATE.topoOpts.nOcc,
      nk: STATE.topoOpts.nk,
      eta: STATE.topoOpts.eta,
      nMap: STATE.topoOpts.nMap,
      kPath: STATE.kPath
    };
    STATE.topoBusy = true;
    STATE.auxProgress = { job: "topology", phaseLabel: "Starting FHS Chern & Kubo Berry solver...", detail: "", pct: 3, elapsedMs: 0, etaMs: null };
    updateAuxProgressUI("topology");
    const stEl = document.getElementById("tb-topo-status");
    if (stEl) stEl.textContent = "Computing FHS & Berry...";
    const id = ++_auxReqId;
    const w = ensureWorker();
    if (w) {
      w.postMessage({ id, type: "solve_topology", spec, topoOpts });
    } else {
      setTimeout(() => {
        try {
          const t0 = performance.now();
          STATE.topo = global.TB_PHYSICS.computeTopology(spec, topoOpts);
          STATE.lastElapsedMs = Number((performance.now() - t0).toFixed(2));
          STATE.topoBusy = false; STATE.auxProgress = null; updateAuxProgressUI("topology");
          if (STATE.activeSubTab === "topology") drawTopologyCanvases();
          renderKpis();
        } catch (err) { STATE.topoBusy = false; STATE.auxProgress = null; updateAuxProgressUI("topology"); STATE.lastError = err.message; renderKpis(); }
      }, 10);
    }
  }

  function solveRibbon(pickOverride = null) {
    if ((STATE.topoBusy || STATE.ribbonBusy || STATE.opticsBusy || STATE.fitBusy) && _worker) {
      try { _worker.terminate(); } catch (_) {}
      _worker = null;
      STATE.topoBusy = false; STATE.opticsBusy = false; STATE.fitBusy = false; STATE.fitProgress = null;
    }
    const spec = buildActiveSpec();
    const isArpes = (STATE.compiled?.dim || 2) >= 2 && STATE.ribbonOpts.mode === "arpes";
    const ribbonOpts = Object.assign({}, STATE.ribbonOpts, pickOverride || {});
    STATE.ribbonBusy = true;
    STATE.auxProgress = {
      job: "ribbon",
      phaseLabel: isArpes ? "Computing Sancho–Rubio Surface Green's Function..." : "Diagonalizing open-boundary nanoribbon...",
      detail: "", pct: 3, elapsedMs: 0, etaMs: null
    };
    updateAuxProgressUI("ribbon");
    const stEl = document.getElementById("tb-rib-status");
    if (stEl) stEl.textContent = isArpes ? "Sancho–Rubio ARPES..." : "Diagonalizing ribbon...";
    const id = ++_auxReqId;
    const w = ensureWorker();
    if (w) {
      w.postMessage({ id, type: isArpes ? "solve_surface_green" : "solve_ribbon", spec, ribbonOpts });
    } else {
      setTimeout(() => {
        try {
          const t0 = performance.now();
          if (isArpes) STATE.surfaceGreen = global.TB_PHYSICS.computeSurfaceGreen(spec, ribbonOpts);
          else STATE.ribbon = global.TB_PHYSICS.computeRibbon(spec, ribbonOpts);
          STATE.lastElapsedMs = Number((performance.now() - t0).toFixed(2));
          STATE.ribbonBusy = false; STATE.auxProgress = null; updateAuxProgressUI("ribbon");
          if (STATE.activeSubTab === "ribbon") drawRibbonCanvases();
          renderKpis();
        } catch (err) { STATE.ribbonBusy = false; STATE.auxProgress = null; updateAuxProgressUI("ribbon"); STATE.lastError = err.message; renderKpis(); }
      }, 10);
    }
  }

  function solveOptics() {
    if ((STATE.topoBusy || STATE.ribbonBusy || STATE.opticsBusy || STATE.fitBusy) && _worker) {
      try { _worker.terminate(); } catch (_) {}
      _worker = null;
      STATE.topoBusy = false; STATE.ribbonBusy = false; STATE.fitBusy = false; STATE.fitProgress = null;
    }
    const spec = buildActiveSpec();
    const efEst = STATE.dos ? STATE.dos.eFermi : (STATE.bands?.summary?.eFermi ?? null);
    const opticsOpts = {
      nk: STATE.opticsOpts.nk,
      gamma: STATE.opticsOpts.gamma,
      wMax: STATE.opticsOpts.wMax,
      nMap: STATE.opticsOpts.nMap,
      eFermi: efEst
    };
    STATE.opticsBusy = true;
    STATE.auxProgress = { job: "optics", phaseLabel: "Integrating Kubo–Greenwood conductivity...", detail: "", pct: 3, elapsedMs: 0, etaMs: null };
    updateAuxProgressUI("optics");
    const stEl = document.getElementById("tb-opt-status");
    if (stEl) stEl.textContent = "Integrating Kubo–Greenwood...";
    const id = ++_auxReqId;
    const w = ensureWorker();
    if (w) {
      w.postMessage({ id, type: "solve_optics", spec, opticsOpts });
    } else {
      setTimeout(() => {
        try {
          const t0 = performance.now();
          STATE.optics = global.TB_PHYSICS.computeOptics(spec, opticsOpts);
          STATE.lastElapsedMs = Number((performance.now() - t0).toFixed(2));
          STATE.opticsBusy = false; STATE.auxProgress = null; updateAuxProgressUI("optics");
          if (STATE.activeSubTab === "optics") drawOpticsCanvases();
          renderKpis();
        } catch (err) { STATE.opticsBusy = false; STATE.auxProgress = null; updateAuxProgressUI("optics"); STATE.lastError = err.message; renderKpis(); }
      }, 10);
    }
  }

  function getFittableParamSpecs() {
    if (STATE.modelId === "custom_crystal" && STATE.customModel && STATE.customModel.struct) {
      const cm = STATE.customModel;
      const cs = cm.channelScales || { pp: 1.0, pd: 1.0, dd: 1.0 };
      const list = [{ key: "skScale", label: "Global SK Scale (×)", val: cm.skScale || 1.0, min: 0.35, max: 2.4 }];
      const hasD = (cm.speciesList || []).some(sp => ["d3", "d5", "spd"].includes(cm.speciesBasis?.[sp]));
      const hasP = (cm.speciesList || []).some(sp => ["pz", "p", "sp3", "spd"].includes(cm.speciesBasis?.[sp]));
      if (hasP) list.push({ key: "ppScale", label: "p–p / s–p Hopping Scale (×)", val: cs.pp ?? 1.0, min: 0.3, max: 2.5 });
      if (hasD && hasP) list.push({ key: "pdScale", label: "p–d Hybridization Scale (×)", val: cs.pd ?? 1.0, min: 0.3, max: 2.5 });
      if (hasD) list.push({ key: "ddScale", label: "d–d Hopping Scale (×)", val: cs.dd ?? 1.0, min: 0.3, max: 2.5 });
      (cm.speciesList || []).forEach(sp => {
        list.push({
          key: `onsite_${sp}`,
          label: `On-site shift Δε(${sp}) (eV)`,
          val: Number(cm.onsiteShift?.[sp]) || 0,
          min: -4.0,
          max: 4.0
        });
      });
      return list;
    }
    if (STATE.modelId === "tmd_3band" && STATE.params.useTnn) {
      const mat = STATE.params.material || "MoS2";
      const d = global.TB_MODELS.TMD_TNN_PRESETS?.[mat] || global.TB_MODELS.TMD_TNN_PRESETS?.MoS2 || {};
      const g = (k) => Number(STATE.params[k] ?? d[k] ?? 0);
      return [
        { key: "eps1",      label: "On-site ε₁ (d_z²) (eV)",         val: g("eps1"),      min: -4.0,  max: 4.0 },
        { key: "eps2",      label: "On-site ε₂ (d_xy/x²−y²) (eV)",   val: g("eps2"),      min: -4.0,  max: 5.0 },
        { key: "t0",        label: "NN t₀ (d_z²–d_z²) (eV)",         val: g("t0"),        min: -1.2,  max: 1.2 },
        { key: "t1",        label: "NN t₁ (d_z²–d_xy) (eV)",         val: g("t1"),        min: -1.2,  max: 1.2 },
        { key: "t2",        label: "NN t₂ (d_z²–d_x²−y²) (eV)",      val: g("t2"),        min: -1.2,  max: 1.2 },
        { key: "t11",       label: "NN t₁₁ (d_xy–d_xy) (eV)",        val: g("t11"),       min: -1.2,  max: 1.2 },
        { key: "t12",       label: "NN t₁₂ (d_xy–d_x²−y²) (eV)",     val: g("t12"),       min: -1.2,  max: 1.2 },
        { key: "t22",       label: "NN t₂₂ (d_x²−y²–d_x²−y²) (eV)",  val: g("t22"),       min: -1.2,  max: 1.2 },
        { key: "r0",        label: "2nd-NN r₀ (eV)",                 val: g("r0"),        min: -0.6,  max: 0.6 },
        { key: "r1",        label: "2nd-NN r₁ (eV)",                 val: g("r1"),        min: -0.6,  max: 0.6 },
        { key: "r2",        label: "2nd-NN r₂ (eV)",                 val: g("r2"),        min: -0.6,  max: 0.6 },
        { key: "r11",       label: "2nd-NN r₁₁ (eV)",                val: g("r11"),       min: -0.6,  max: 0.6 },
        { key: "r22",       label: "2nd-NN r₂₂ (eV)",                val: g("r22"),       min: -0.6,  max: 0.6 },
        { key: "u0",        label: "3rd-NN u₀ (eV)",                 val: g("u0"),        min: -0.6,  max: 0.6 },
        { key: "u1",        label: "3rd-NN u₁ (eV)",                 val: g("u1"),        min: -0.6,  max: 0.6 },
        { key: "u2",        label: "3rd-NN u₂ (eV)",                 val: g("u2"),        min: -0.6,  max: 0.6 },
        { key: "u11",       label: "3rd-NN u₁₁ (eV)",                val: g("u11"),       min: -0.6,  max: 0.6 },
        { key: "u12",       label: "3rd-NN u₁₂ (eV)",                val: g("u12"),       min: -0.6,  max: 0.6 },
        { key: "u22",       label: "3rd-NN u₂₂ (eV)",                val: g("u22"),       min: -0.6,  max: 0.6 },
        { key: "lambdaSoc", label: "VBM SOC λ_SO (eV)",              val: g("lambdaSoc"), min: 0.0,   max: 0.40 },
        { key: "deltaC",    label: "CBM Ising SOC Δ_c (eV)",         val: g("deltaC"),    min: -0.08, max: 0.08 },
        { key: "rashba",    label: "Janus Rashba t_R (eV)",          val: g("rashba"),    min: 0.0,   max: 0.06 }
      ];
    }
    const m = global.TB_MODELS.getModelById(STATE.modelId);
    return (m.params || []).filter(p => p.type !== "select").map(p => ({
      key: p.key, label: p.label, val: Number(STATE.params[p.key] ?? p.val), min: p.min, max: p.max
    }));
  }

  function fmtDurationMs(ms) {
    if (ms == null || !Number.isFinite(ms) || ms < 0) return "—";
    if (ms < 1000) return `${Math.round(ms)} ms`;
    const s = ms / 1000;
    if (s < 60) return `${s.toFixed(1)}s`;
    const m = Math.floor(s / 60);
    const rem = Math.round(s - m * 60);
    return `${m}m ${rem}s`;
  }

  function updateFitProgressUI() {
    const box = document.getElementById("tb-fit-progress-box");
    const runBtn = document.getElementById("tb-fit-run");
    const stopBtn = document.getElementById("tb-fit-stop");
    const stEl = document.getElementById("tb-fit-status");
    const convHead = document.getElementById("tb-fit-conv-head");
    const p = STATE.fitProgress;

    if (runBtn) {
      runBtn.disabled = Boolean(STATE.fitBusy);
      runBtn.textContent = STATE.fitBusy ? "⏳ Fitting..." : "🚀 Run Fit";
    }
    if (!STATE.fitBusy || !p) {
      if (box) box.style.display = "none";
      return;
    }

    if (box) {
      box.style.display = "block";
      const pct = Math.max(0, Math.min(100, Math.round(p.pct || 0)));
      const phaseEl = document.getElementById("tb-fit-prog-phase");
      const detailEl = document.getElementById("tb-fit-prog-detail");
      const timeEl = document.getElementById("tb-fit-prog-time");
      const fillEl = document.getElementById("tb-fit-prog-fill");
      const pctEl = document.getElementById("tb-fit-prog-pct");
      const evalEl = document.getElementById("tb-fit-prog-evals");
      const rmseEl = document.getElementById("tb-fit-prog-rmse");

      if (phaseEl) phaseEl.textContent = p.phaseLabel || "Optimizing Tight-Binding parameters...";
      if (detailEl) detailEl.textContent = p.detail || "";
      if (timeEl) {
        const etaPart = p.etaMs != null ? ` · ETA ~${fmtDurationMs(p.etaMs)}` : "";
        timeEl.textContent = `Elapsed ${fmtDurationMs(p.elapsedMs || 0)}${etaPart}`;
      }
      if (fillEl) fillEl.style.width = `${pct}%`;
      if (pctEl) pctEl.textContent = `${pct}%`;
      if (evalEl) evalEl.textContent = p.estTotalEvals ? `${p.evalCount || 0} / ~${p.estTotalEvals} evals` : `${p.evalCount || 0} evals`;
      if (rmseEl) {
        rmseEl.innerHTML = (p.initialRmseMeV != null && p.bestRmseMeV != null)
          ? `RMSE: <strong>${p.initialRmseMeV.toFixed(1)} → ${p.bestRmseMeV.toFixed(2)} meV</strong>`
          : "Evaluating baseline...";
      }
    }

    if (stEl) {
      stEl.textContent = (p.bestRmseMeV != null)
        ? `${p.pct || 0}% · Live RMSE ${p.bestRmseMeV.toFixed(1)} meV`
        : `${p.phaseLabel || "Optimizing..."}`;
    }
    if (convHead) {
      convHead.innerHTML = `<strong>${esc(p.phaseLabel || "Optimizing...")}</strong>${p.bestShift != null ? ` · Shift ΔE = <strong>${p.bestShift >= 0 ? "+" : ""}${Number(p.bestShift).toFixed(3)} eV</strong>` : ""} · ${p.evalCount || 0} evals`;
    }

    // Stream live best parameters into the parameter table so user watches convergence in real time
    if (p.bestParams && STATE.activeSubTab === "fit") {
      const rows = document.querySelectorAll(".tb-fit-param-wrap tbody tr");
      const specs = getFittableParamSpecs();
      rows.forEach((tr, i) => {
        const sp = specs[i];
        if (sp && p.bestParams[sp.key] != null && tr.children[4]) {
          tr.children[4].textContent = Number(p.bestParams[sp.key]).toFixed(4);
        }
      });
    }

    // Stream live RMSE convergence curve onto right canvas!
    if (STATE.activeSubTab === "fit" && document.getElementById("tb-canvas-fit-conv")) {
      global.TB_PLOTS.renderFitConvergencePlot("tb-canvas-fit-conv", {
        isRunning: true,
        pct: p.pct || 0,
        phaseLabel: p.phaseLabel || "",
        initialRmseMeV: p.initialRmseMeV ?? 0,
        finalRmseMeV: p.bestRmseMeV ?? (p.initialRmseMeV ?? 0),
        history: p.history || []
      }, {});
    }
  }

  function stopDftFitJob() {
    if (!STATE.fitBusy) return;
    const prog = STATE.fitProgress;
    const lastOpts = STATE._activeFitOpts;
    // Immediately terminate active Web Worker so CPU stops cleanly at once
    if (_worker) {
      try { _worker.terminate(); } catch (_) {}
      _worker = null;
    }
    ++_auxReqId;
    STATE.fitBusy = false;
    STATE.fitProgress = null;
    STATE._autoApplyNextFit = false;
    updateFitProgressUI();

    if (prog && prog.bestParams && Object.keys(prog.bestParams).length) {
      STATE.fitResult = {
        initialRmseMeV: prog.initialRmseMeV ?? 0,
        finalRmseMeV: prog.bestRmseMeV ?? prog.initialRmseMeV ?? 0,
        energyShift: prog.bestShift ?? 0,
        evalCount: prog.evalCount || 0,
        algorithmUsed: `Stopped at ${prog.pct || 0}% (Best Kept)`,
        fittedParams: { ...prog.bestParams },
        history: prog.history || [],
        fittedBands: null,
        fittedOnRefKs: null
      };
      if (STATE.activeSubTab === "fit") drawFitCanvases();
      // Compute full-path band overlay for kept best params on a fresh Web Worker
      const w = ensureWorker();
      if (w && lastOpts) {
        const snapId = ++_auxReqId;
        w.postMessage({
          id: snapId,
          type: "eval_fitted_snapshot",
          fitOpts: { ...lastOpts, fittedParams: STATE.fitResult.fittedParams },
          kPath: STATE.kPath,
          nPerSeg: STATE.nPerSeg
        });
      }
      notify(`⏹ Fitting stopped at ${prog.pct || 0}% — kept best parameters (RMSE = ${Number(STATE.fitResult.finalRmseMeV).toFixed(2)} meV). Click 'Apply Fit' to use them across all tabs.`, "info");
    } else {
      if (STATE.activeSubTab === "fit") drawFitCanvases();
      notify("⏹ DFT-to-TB fitting cancelled.", "info");
    }
  }

  function runDftFitJob() {
    if (!STATE.fitRef || !STATE.fitRef.refBands?.length) {
      notify("Load reference DFT bands first (Synthetic ±20% Benchmark, VaspAn, CastAn, or EIGENVAL/.bands/CSV).", "warning");
      return;
    }
    const allSpecs = getFittableParamSpecs();
    const fitParams = allSpecs.filter(p => STATE.fitOpts.selectedKeys[p.key] !== false);
    if (!fitParams.length) {
      notify("Select at least 1 parameter checkbox to optimize.", "warning");
      return;
    }
    // If a previous fit is still running, abort its worker cleanly before launching a new one
    if (STATE.fitBusy && _worker) {
      try { _worker.terminate(); } catch (_) {}
      _worker = null;
    }
    const extraPert = {
      gauge: STATE.pert.gauge,
      scalingLaw: STATE.pert.scalingLaw,
      scalingParams: { eta: STATE.pert.scalingEta },
      strain: { ...STATE.pert.strain },
      perturbations: {
        spinful: Boolean(STATE.pert.spinful),
        lambdaSoc: Number(STATE.pert.lambdaSoc) || 0,
        rashba: Number(STATE.pert.rashba) || 0,
        magX: Number(STATE.pert.magX) || 0,
        magY: Number(STATE.pert.magY) || 0,
        magZ: Number(STATE.pert.magZ) || 0,
        afm: Boolean(STATE.pert.afm),
        Ex: 0,
        Ey: 0,
        Ez: Number(STATE.pert.efieldZ) || 0,
        Bz: Number(STATE.pert.bzTesla) || 0,
        efield: [0, 0, Number(STATE.pert.efieldZ) || 0],
        bzTesla: Number(STATE.pert.bzTesla) || 0
      }
    };
    const fitOpts = {
      modelId: STATE.modelId,
      baseParams: { ...STATE.params },
      extraPert,
      customModel: STATE.modelId === "custom_crystal" && STATE.customModel ? {
        struct: STATE.customModel.struct,
        cutoff: STATE.customModel.cutoff,
        shellMode: STATE.customModel.shellMode || "1nn",
        overlapStrength: STATE.customModel.overlapStrength || 0,
        basisMode: STATE.customModel.basisMode,
        speciesBasis: STATE.customModel.speciesBasis,
        onsiteShift: STATE.customModel.onsiteShift,
        skScale: STATE.customModel.skScale,
        channelScales: STATE.customModel.channelScales || { pp: 1, pd: 1, dd: 1 },
        recognition: STATE.customModel.recognition
      } : null,
      fitParams,
      refKsFrac: STATE.fitRef.ksFrac,
      refBands: STATE.fitRef.refBands,
      autoShift: STATE.fitOpts.autoShift,
      eMin: STATE.fitOpts.eMin,
      eMax: STATE.fitOpts.eMax,
      maxIter: STATE.fitOpts.maxIter,
      algorithm: STATE.fitOpts.algorithm || "de_hybrid",
      gapWeight: Number(STATE.fitOpts.gapWeight ?? 2.5),
      crossingAware: STATE.fitOpts.crossingAware !== false
    };

    const comp = STATE.compiled;
    const matLabel = comp
      ? `${comp.N}×${comp.N} ${comp.spinful ? "Spinful" : "Spinless"}${comp.spinBlockMode === "degenerate" ? ` (1×${comp.nOrb} spin-deg)` : comp.spinBlockMode === "decoupled" ? ` (2×${comp.nOrb} decoupled)` : ""}`
      : "";
    const algoLabel = fitOpts.algorithm === "de_only" ? "Differential Evolution Global"
      : fitOpts.algorithm === "local_fast" ? "Fast Nelder–Mead / Powell"
      : "Differential Evolution + Local Polish";

    STATE._activeFitOpts = fitOpts;
    STATE.fitBusy = true;
    STATE.fitProgress = {
      phase: "init",
      phaseLabel: `Initializing ${algoLabel} (${fitParams.length} params)...`,
      detail: `${matLabel}${matLabel ? " · " : ""}${fitOpts.refKsFrac?.length || 0} DFT k-pts`,
      pct: 2,
      evalCount: 0,
      estTotalEvals: 0,
      initialRmseMeV: null,
      bestRmseMeV: null,
      bestShift: null,
      bestParams: null,
      history: [],
      elapsedMs: 0,
      etaMs: null
    };
    updateFitProgressUI();

    const id = ++_auxReqId;
    const w = ensureWorker();
    if (w) {
      w.postMessage({ id, type: "run_fit", fitOpts, kPath: STATE.kPath, nPerSeg: STATE.nPerSeg });
    } else {
      setTimeout(() => {
        try {
          const t0 = performance.now();
          const fastCustomBuilder = (STATE.modelId === "custom_crystal" && STATE.customModel?.struct && global.TB_MODELS.createFastCustomFitBuilder)
            ? global.TB_MODELS.createFastCustomFitBuilder(STATE.customModel, extraPert)
            : null;
          const buildSpecFn = (candMap) => {
            if (fastCustomBuilder) return fastCustomBuilder(candMap);
            const m = global.TB_MODELS.getModelById(STATE.modelId);
            return m.build(Object.assign({}, STATE.params, candMap), extraPert);
          };
          const res = global.TB_PHYSICS.runParameterFit(buildSpecFn, fitOpts);
          const fittedSpec = buildSpecFn(res.fittedParams);
          const fittedBands = global.TB_PHYSICS.computeBandPath(fittedSpec, STATE.kPath, STATE.nPerSeg);
          let fittedOnRefKs = null;
          if (Array.isArray(fitOpts.refKsFrac) && fitOpts.refKsFrac.length) {
            fittedOnRefKs = global.TB_PHYSICS.evalBandEnergiesAtFracKs(fittedSpec, fitOpts.refKsFrac).map(a => Array.from(a));
          }
          STATE.fitResult = { ...res, fittedBands, fittedOnRefKs };
          STATE.lastElapsedMs = Number((performance.now() - t0).toFixed(2));
          STATE.fitBusy = false;
          STATE.fitProgress = null;
          updateFitProgressUI();
          if (STATE.activeSubTab === "fit") drawFitCanvases();
          renderKpis();
        } catch (err) { STATE.fitBusy = false; STATE.fitProgress = null; STATE.lastError = err.message; updateFitProgressUI(); renderKpis(); }
      }, 15);
    }
  }

  function runValidationScorecardJob() {
    // If on Tab 7 with a fresh fitted result, validate the fitted spec directly; otherwise validate active spec!
    let spec = buildActiveSpec();
    if (STATE.activeSubTab === "fit" && STATE.fitResult?.fittedParams && STATE.fitResult?.fittedBands) {
      try {
        const fp = STATE.fitResult.fittedParams;
        if (STATE.modelId === "custom_crystal" && STATE.customModel?.struct) {
          const cs = Object.assign({ pp: 1, pd: 1, dd: 1 }, STATE.customModel.channelScales || {});
          if (fp.ppScale != null) cs.pp = fp.ppScale;
          if (fp.pdScale != null) cs.pd = fp.pdScale;
          if (fp.ddScale != null) cs.dd = fp.ddScale;
          const os = Object.assign({}, STATE.customModel.onsiteShift || {});
          Object.keys(fp).forEach(k => { if (k.startsWith("onsite_")) os[k.slice(7)] = fp[k]; });
          const built = global.TB_MODELS.buildCustomModelFromStructure(STATE.customModel.struct, {
            cutoff: STATE.customModel.cutoff, shellMode: STATE.customModel.shellMode || "1nn",
            overlapStrength: STATE.customModel.overlapStrength || 0, basisMode: STATE.customModel.basisMode,
            speciesBasis: STATE.customModel.speciesBasis, onsiteShift: os,
            skScale: fp.skScale ?? STATE.customModel.skScale, channelScales: cs
          });
          spec = Object.assign({}, built.spec, { gauge: STATE.pert.gauge, strain: { ...STATE.pert.strain }, perturbations: spec.perturbations });
        } else {
          const m = global.TB_MODELS.getModelById(STATE.modelId);
          spec = m.build(Object.assign({}, STATE.params, fp), { gauge: STATE.pert.gauge, strain: { ...STATE.pert.strain }, perturbations: spec.perturbations });
        }
      } catch (_) {}
    }
    let dftGapEv = null;
    if (STATE.fitRef?.refBands?.length >= 2) {
      const refBands = STATE.fitRef.refBands;
      const nOcc = STATE.compiled?.defaultFilling || Math.floor(refBands.length / 2);
      const vb = refBands.find(b => b.tbBandIdx === nOcc - 1) || refBands[Math.max(0, Math.floor(refBands.length / 2) - 1)];
      const cb = refBands.find(b => b.tbBandIdx === nOcc) || refBands[Math.min(refBands.length - 1, Math.floor(refBands.length / 2))];
      if (vb && cb && vb.energies?.length && cb.energies?.length) {
        const vMax = Math.max(...vb.energies.filter(Number.isFinite));
        const cMin = Math.min(...cb.energies.filter(Number.isFinite));
        if (Number.isFinite(vMax) && Number.isFinite(cMin)) dftGapEv = Math.max(0, cMin - vMax);
      }
    }
    const valOpts = { kPath: STATE.kPath, dftGapEv };
    STATE.validationBusy = true;
    renderValidationScorecardBox();
    const id = ++_auxReqId;
    const w = ensureWorker();
    if (w) {
      w.postMessage({ id, type: "validate_model", spec, valOpts });
    } else {
      setTimeout(() => {
        try {
          STATE.validation = global.TB_PHYSICS.computeValidationScorecard(spec, valOpts);
          STATE.validationBusy = false;
          renderValidationScorecardBox();
        } catch (err) {
          STATE.validationBusy = false;
          notify(`Validation error: ${err.message}`, "error");
          renderValidationScorecardBox();
        }
      }, 12);
    }
  }

  // ---- Trigger Worker / Main-Thread Solve ----
  function scheduleSolve(opts = {}) {
    const run = () => {
      const spec = buildActiveSpec();
      if (!opts.keepAux) {
        STATE.topo = null;
        STATE.ribbon = null;
        STATE.surfaceGreen = null;
        STATE.optics = null;
      }
      try {
        STATE.compiled = global.TB_PHYSICS.compileModel(spec);
      } catch (e) {
        STATE.lastError = e.message || String(e);
        updateTelemetryAndViews();
        return;
      }

      const wantSurface = Boolean(opts.includeAll || STATE.activeSubTab === "surf_dos");
      const wantDos = Boolean(opts.includeAll || STATE.activeSubTab === "surf_dos" || (STATE.activeSubTab === "bands" && STATE.splitDos) || !STATE.dos);
      const surfaceOpts = wantSurface ? {
        nGrid: STATE.compiled.N >= 48 ? Math.min(20, STATE.surfNGrid) : (STATE.compiled.N >= 16 ? Math.min(26, STATE.surfNGrid) : STATE.surfNGrid),
        bandIdx: STATE.surfBandIdx,
        showSpin: Boolean(STATE.surfShowSpin)
      } : null;
      const dosMeshEff = STATE.compiled.dim === 1 ? 180
        : STATE.compiled.dim === 3 ? Math.min(14, STATE.dosMesh)
        : (STATE.compiled.N >= 48 ? Math.min(14, STATE.dosMesh) : (STATE.compiled.N >= 16 ? Math.min(18, STATE.dosMesh) : STATE.dosMesh));
      const dosOpts = wantDos ? {
        mesh: dosMeshEff,
        sigma: STATE.dosSigma,
        broadening: STATE.dosBroaden,
        targetElectrons: STATE.dosTargetNe
      } : null;
      const kf = STATE.inspectKFrac;

      const reqId = ++_reqId;
      const w = ensureWorker();
      if (w) {
        w.postMessage({ id: reqId, type: "solve_all", spec, kPath: STATE.kPath, nPerSeg: STATE.nPerSeg, surfaceOpts, dosOpts, kf });
      } else {
        const t0 = performance.now();
        try {
          STATE.bands = global.TB_PHYSICS.computeBandPath(spec, STATE.kPath, STATE.nPerSeg);
          if (surfaceOpts) STATE.surface = global.TB_PHYSICS.compute2DSurface(spec, surfaceOpts);
          if (dosOpts) STATE.dos = global.TB_PHYSICS.computeDOS(spec, dosOpts);
          if (kf) STATE.hk = global.TB_PHYSICS.inspectMatrixAtK(spec, kf);
          STATE.lastElapsedMs = Number((performance.now() - t0).toFixed(2));
          STATE.lastError = null;
          syncAutoDefaultsAfterSolve();
        } catch (err) {
          STATE.lastError = err.message || String(err);
        }
        updateTelemetryAndViews();
        if (STATE.activeSubTab === "topology") solveTopology();
        else if (STATE.activeSubTab === "ribbon") solveRibbon();
        else if (STATE.activeSubTab === "optics") solveOptics();
      }
    };

    if (_debounceTimer) clearTimeout(_debounceTimer);
    if (opts.immediate) run();
    else _debounceTimer = setTimeout(run, 18);
  }

  function parseKCoord(raw) {
    const s = String(raw ?? "").trim().replace(/−/g, "-").replace(/,/g, ".");
    if (!s) return 0;
    const fracMatch = s.match(/^([+-]?\d*\.?\d+)\s*\/\s*([+-]?\d*\.?\d+)$/);
    if (fracMatch) {
      const num = parseFloat(fracMatch[1]), den = parseFloat(fracMatch[2]);
      if (Number.isFinite(num) && Number.isFinite(den) && Math.abs(den) > 1e-12) return num / den;
    }
    const v = parseFloat(s);
    return Number.isFinite(v) ? v : 0;
  }

  function solveInspectMatrixOnly() {
    // Synchronous single-k evaluation (<0.2ms): zero worker race condition, 100% instant!
    try {
      const spec = buildActiveSpec();
      STATE.hk = global.TB_PHYSICS.inspectMatrixAtK(spec, [...STATE.inspectKFrac]);
      renderHkMatrixTable();
      if (STATE.activeSubTab === "builder" && STATE.latView.mode === "bz") drawLatticeCanvas();
    } catch (err) {
      STATE.lastError = err.message || String(err);
      renderKpis();
    }
  }

  function getActiveHexConvention() {
    if (!STATE.compiled || STATE.compiled.dim !== 2 || !STATE.compiled.A) return null;
    const A = STATE.compiled.A;
    const a1 = Math.hypot(A[0][0], A[0][1], A[0][2]);
    const a2 = Math.hypot(A[1][0], A[1][1], A[1][2]);
    if (Math.abs(a1 - a2) / Math.max(a1, a2, 1e-6) > 0.08) return null;
    const cosG = (A[0][0] * A[1][0] + A[0][1] * A[1][1] + A[0][2] * A[1][2]) / ((a1 * a2) || 1);
    if (Math.abs(cosG + 0.5) < 0.12) return 120;
    if (Math.abs(cosG - 0.5) < 0.12) return 60;
    return null;
  }

  // ---- K-Path Text Parser (preserves -X, -K, K', and custom (k1,k2,k3) coords!) ----
  function parseKPathString(text) {
    const hexAng = getActiveHexConvention();
    const isHex60 = hexAng === 60;
    const kVal = isHex60 ? [1 / 3, -1 / 3, 0] : [1 / 3, 1 / 3, 0];
    const kpVal = isHex60 ? [-1 / 3, 1 / 3, 0] : [-1 / 3, -1 / 3, 0];
    const hVal = isHex60 ? [1 / 3, -1 / 3, 0.5] : [1 / 3, 1 / 3, 0.5];
    const dict = {
      "G": [0, 0, 0], "Γ": [0, 0, 0], "GAMMA": [0, 0, 0],
      "X": [0.5, 0, 0], "-X": [-0.5, 0, 0], "X'": [-0.5, 0, 0],
      "Y": [0, 0.5, 0], "-Y": [0, -0.5, 0],
      "M": [0.5, 0, 0], "-M": [-0.5, 0, 0],
      "K": kVal, "K'": kpVal, "-K": kpVal, "K′": kpVal,
      "W": [0.5, 0.25, 0.75], "L": [0.5, 0.5, 0.5], "U": [0.625, 0.25, 0.625], "Z": [0, 0, 0.5], "A": [0, 0, 0.5], "H": hVal
    };
    if (STATE.compiled && Math.abs(STATE.compiled.B[0][1]) < 1e-6 && Math.abs(STATE.compiled.B[1][0]) < 1e-6) {
      dict["M"] = [0.5, 0.5, 0];
      dict["-M"] = [-0.5, -0.5, 0];
    }
    if (STATE.compiled && STATE.compiled.dim === 3) {
      const B = STATE.compiled.B;
      const isSimpleCubic = Math.abs(B[0][1]) < 1e-6 && Math.abs(B[0][2]) < 1e-6 && Math.abs(B[1][2]) < 1e-6;
      if (isSimpleCubic) {
        dict["X"] = [0.5, 0, 0];
        dict["-X"] = [-0.5, 0, 0];
        dict["M"] = [0.5, 0.5, 0];
        dict["-M"] = [-0.5, -0.5, 0];
        dict["R"] = [0.5, 0.5, 0.5];
        dict["-R"] = [-0.5, -0.5, -0.5];
      } else {
        dict["X"] = [0.5, 0, 0.5];
        dict["-X"] = [-0.5, 0, -0.5];
        dict["K"] = [0.375, 0.375, 0.75];
        dict["-K"] = [-0.375, -0.375, -0.75];
        dict["R"] = [0.5, 0.5, 0.5];
      }
    }

    // Paren-aware tokenizer: preserves leading "-" in "-X"/"-K" AND spaces/commas inside "(1/3, -1/3, 0)"
    const norm = String(text || "")
      .replace(/−/g, "-")
      .replace(/->|→|–|—|;/g, " | ")
      .trim();
    const parts = [];
    let cur = "", depth = 0;
    for (let i = 0; i < norm.length; i++) {
      const ch = norm[i];
      if (ch === "(") { depth++; cur += ch; continue; }
      if (ch === ")") { depth = Math.max(0, depth - 1); cur += ch; continue; }
      if (depth === 0 && (ch === "|" || ch === "," || /\s/.test(ch))) {
        if (cur) { parts.push(cur); cur = ""; }
        continue;
      }
      if (depth === 0 && ch === "-" && cur.length > 0 && /[A-Za-zΓ0-9'′)]/.test(cur[cur.length - 1])) {
        parts.push(cur);
        cur = "";
        continue;
      }
      cur += ch;
    }
    if (cur) parts.push(cur);

    const pts = [];
    parts.forEach(tok => {
      const t = tok.trim();
      if (!t) return;
      // Custom coordinate syntax: Label(k1,k2,k3) or (k1,k2,k3)
      const cm = t.match(/^([A-Za-zΓ0-9'′+-]*)\(([^)]+)\)$/);
      if (cm) {
        const coords = cm[2].split(/[,;\s]+/).filter(Boolean).map(parseKCoord);
        if (coords.length >= 2) {
          pts.push({ label: cm[1] || `k${pts.length + 1}`, k: [coords[0] || 0, coords[1] || 0, coords[2] || 0] });
          return;
        }
      }
      const up = t.toUpperCase();
      if (dict[t]) pts.push({ label: (up === "G" || up === "GAMMA") ? "Γ" : t, k: [...dict[t]] });
      else if (dict[up]) pts.push({ label: (up === "G" || up === "GAMMA") ? "Γ" : up, k: [...dict[up]] });
    });
    return pts.length >= 2 ? pts : null;
  }

  function getCanonicalKPathPresets() {
    const dim = STATE.compiled?.dim || 2;
    if (dim === 1) {
      return [
        { label: "-X–Γ–X", path: "-X-Γ-X" },
        { label: "Γ–X", path: "Γ-X" }
      ];
    }
    if (dim === 3) {
      const B = STATE.compiled?.B;
      const isSimpleCubic = B && Math.abs(B[0][1]) < 1e-6 && Math.abs(B[0][2]) < 1e-6 && Math.abs(B[1][2]) < 1e-6;
      if (isSimpleCubic) {
        return [
          { label: "Γ–X–M–Γ–R–X", path: "Γ-X-M-Γ-R-X" },
          { label: "Γ–X–M–R–Γ", path: "Γ-X-M-R-Γ" },
          { label: "X–Γ–R", path: "X-Γ-R" }
        ];
      }
      return [
        { label: "Γ–X–W–K–Γ–L", path: "Γ-X-W-K-Γ-L" },
        { label: "L–Γ–X–W–K", path: "L-Γ-X-W-K" },
        { label: "L–Γ–X", path: "L-Γ-X" }
      ];
    }
    const isRect = STATE.compiled && Math.abs(STATE.compiled.B[0][1]) < 1e-6 && Math.abs(STATE.compiled.B[1][0]) < 1e-6;
    if (isRect) {
      return [
        { label: "Γ–X–M–Y–Γ", path: "Γ-X-M-Y-Γ" },
        { label: "Γ–X–M–Γ", path: "Γ-X-M-Γ" },
        { label: "-X–Γ–X", path: "-X-Γ-X" }
      ];
    }
    return [
      { label: "K'–Γ–M–K–Γ", path: "K'-Γ-M-K-Γ" },
      { label: "M–K–Γ–K'–M", path: "M-K-Γ-K'-M" },
      { label: "Γ–M–K–Γ", path: "Γ-M-K-Γ" },
      { label: "Γ–K–M–Γ", path: "Γ-K-M-Γ" },
      { label: "K'–Γ–K", path: "K'-Γ-K" }
    ];
  }

  // ---- Universal Structure Parser (POSCAR, CONTCAR, CIF, CASTEP .cell, XYZ) ----
  function parseStructureText(filename, text) {
    const low = (filename || "").toLowerCase();
    if (low.endsWith(".cell") || /%block\s+lattice_/i.test(text)) return parseBasicCastepCell(filename, text);
    if (low.endsWith(".xyz") && !text.includes("_cell_length_a")) return parseBasicXYZ(filename, text);
    if (low.endsWith(".cif") || text.includes("_cell_length_a")) return parseBasicCIF(filename, text);
    return parseBasicPOSCAR(filename, text);
  }

  function parseBasicCastepCell(filename, text) {
    const getBlock = (name) => {
      const m = text.match(new RegExp(`%block\\s+${name}([\\s\\S]*?)%endblock\\s+${name}`, "i"));
      return m ? m[1].replace(/\r/g, "").split("\n").map(l => l.replace(/[!#].*$/, "").trim()).filter(Boolean) : null;
    };
    let lattice = null;
    const bCart = getBlock("lattice_cart");
    if (bCart) {
      const rows = bCart.filter(l => /^[+-]?\d/.test(l)).slice(0, 3).map(l => l.split(/\s+/).slice(0, 3).map(parseFloat));
      if (rows.length === 3) lattice = rows;
    }
    if (!lattice) {
      const bAbc = getBlock("lattice_abc");
      if (bAbc) {
        const nums = bAbc.filter(l => /^[+-]?\d/.test(l)).join(" ").split(/\s+/).map(parseFloat);
        if (nums.length >= 6) {
          const [a, b, c, al, be, ga] = nums;
          const ar = al * Math.PI / 180, br = be * Math.PI / 180, gr = ga * Math.PI / 180;
          const bx = b * Math.cos(gr), by = b * Math.sin(gr);
          const cx = c * Math.cos(br), cy = c * (Math.cos(ar) - Math.cos(br) * Math.cos(gr)) / (Math.sin(gr) || 1);
          const cz = Math.sqrt(Math.max(0.01, c * c - cx * cx - cy * cy));
          lattice = [[a, 0, 0], [bx, by, 0], [cx, cy, cz]];
        }
      }
    }
    if (!lattice) throw new Error("No LATTICE_CART or LATTICE_ABC block found in CASTEP .cell file.");
    const atoms = [];
    const bFrac = getBlock("positions_frac");
    if (bFrac) {
      bFrac.forEach(l => {
        const p = l.split(/\s+/);
        if (p.length >= 4 && /^[A-Za-z]/.test(p[0])) atoms.push({ el: p[0].replace(/[^A-Za-z]/g, "").slice(0, 2), frac: [parseFloat(p[1]) || 0, parseFloat(p[2]) || 0, parseFloat(p[3]) || 0] });
      });
    } else {
      const bAbs = getBlock("positions_abs");
      if (!bAbs) throw new Error("No POSITIONS_FRAC or POSITIONS_ABS block found in .cell file.");
      const B = global.TB_PHYSICS.reciprocalLattice(lattice);
      const inv2Pi = 1 / (2 * Math.PI);
      bAbs.forEach(l => {
        const p = l.split(/\s+/);
        if (p.length >= 4 && /^[A-Za-z]/.test(p[0])) {
          const r = [parseFloat(p[1]) || 0, parseFloat(p[2]) || 0, parseFloat(p[3]) || 0];
          atoms.push({ el: p[0].replace(/[^A-Za-z]/g, "").slice(0, 2), frac: [0, 1, 2].map(i => global.TB_PHYSICS.vDot(r, B[i]) * inv2Pi) });
        }
      });
    }
    if (!atoms.length) throw new Error("No atomic coordinates parsed from CASTEP .cell.");
    return { comment: (filename || "CASTEP").replace(/\.cell$/i, ""), lattice, atoms };
  }

  function parseBasicXYZ(filename, text) {
    const lines = text.replace(/\r/g, "").split("\n").map(l => l.trim()).filter(Boolean);
    const n = parseInt(lines[0], 10);
    if (!Number.isFinite(n) || n < 1 || lines.length < n + 2) throw new Error("Invalid .xyz file.");
    const coords = [];
    for (let i = 2; i < Math.min(lines.length, n + 2); i++) {
      const p = lines[i].split(/\s+/);
      if (p.length >= 4) coords.push({ el: p[0].replace(/[^A-Za-z]/g, "").slice(0, 2) || "X", r: [parseFloat(p[1]) || 0, parseFloat(p[2]) || 0, parseFloat(p[3]) || 0] });
    }
    const xs = coords.map(c => c.r[0]), ys = coords.map(c => c.r[1]), zs = coords.map(c => c.r[2]);
    const x0 = Math.min(...xs), y0 = Math.min(...ys), z0 = Math.min(...zs);
    const Lx = Math.max(4.0, (Math.max(...xs) - x0) + 3.0);
    const Ly = Math.max(4.0, (Math.max(...ys) - y0) + 3.0);
    const Lz = Math.max(14.0, (Math.max(...zs) - z0) + 10.0);
    return {
      comment: lines[1] || filename.replace(/\.xyz$/i, ""),
      lattice: [[Lx, 0, 0], [0, Ly, 0], [0, 0, Lz]],
      atoms: coords.map(c => ({ el: c.el, frac: [(c.r[0] - x0 + 1.5) / Lx, (c.r[1] - y0 + 1.5) / Ly, (c.r[2] - z0 + 5.0) / Lz] }))
    };
  }

  function parseBasicPOSCAR(filename, text) {
    const lines = text.replace(/\r/g, "").split("\n").map(l => l.trim()).filter(Boolean);
    if (lines.length < 8) throw new Error("POSCAR file is too short.");
    const comment = lines[0] || filename;
    const scale = parseFloat(lines[1]) || 1.0;
    const lattice = [2, 3, 4].map(i => lines[i].split(/\s+/).slice(0, 3).map(v => parseFloat(v) * scale));
    let idx = 5;
    let species = lines[idx].split(/\s+/);
    let counts;
    if (/^[A-Za-z]/.test(species[0])) { idx++; counts = lines[idx].split(/\s+/).map(n => parseInt(n, 10)); }
    else { counts = species.map(n => parseInt(n, 10)); species = counts.map((_, k) => `X${k + 1}`); }
    idx++;
    if (/^[Ss]/.test(lines[idx])) idx++;
    const isCart = /^[CcKk]/.test(lines[idx]);
    idx++;
    const atoms = [];
    species.forEach((sp, si) => {
      for (let c = 0; c < (counts[si] || 0) && idx < lines.length; c++, idx++) {
        const parts = lines[idx].split(/\s+/).slice(0, 3).map(parseFloat);
        atoms.push({ el: sp, frac: isCart ? [parts[0] / (lattice[0][0] || 1), parts[1] / (lattice[1][1] || 1), parts[2] / (lattice[2][2] || 1)] : parts });
      }
    });
    return { comment, lattice, atoms };
  }

  function parseBasicCIF(filename, text) {
    const num = (re, def) => { const m = text.match(re); return m ? parseFloat(m[1].replace(/\(.+\)/, "")) : def; };
    const a = num(/_cell_length_a\s+([\d.()]+)/, 4.0);
    const b = num(/_cell_length_b\s+([\d.()]+)/, a);
    const c = num(/_cell_length_c\s+([\d.()]+)/, 15.0);
    const alpha = (num(/_cell_angle_alpha\s+([\d.()]+)/, 90) * Math.PI) / 180;
    const beta = (num(/_cell_angle_beta\s+([\d.()]+)/, 90) * Math.PI) / 180;
    const gamma = (num(/_cell_angle_gamma\s+([\d.()]+)/, 90) * Math.PI) / 180;
    const bx = b * Math.cos(gamma), by = b * Math.sin(gamma);
    const cx = c * Math.cos(beta), cy = c * (Math.cos(alpha) - Math.cos(beta) * Math.cos(gamma)) / (Math.sin(gamma) || 1);
    const cz = Math.sqrt(Math.max(0.01, c * c - cx * cx - cy * cy));
    const lattice = [[a, 0, 0], [bx, by, 0], [cx, cy, cz]];
    const atoms = [];
    const lines = text.replace(/\r/g, "").split("\n");
    let inAtomLoop = false, cols = [];
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i].trim();
      if (l === "loop_") { inAtomLoop = false; cols = []; continue; }
      if (l.startsWith("_atom_site_")) { inAtomLoop = true; cols.push(l); continue; }
      if (inAtomLoop) {
        if (!l || l.startsWith("_") || l.startsWith("#") || l.startsWith("loop_")) { if (atoms.length) break; continue; }
        const parts = l.split(/\s+/);
        const iSym = cols.findIndex(k => k.includes("type_symbol") || k.includes("label"));
        const iX = cols.findIndex(k => k.includes("fract_x")), iY = cols.findIndex(k => k.includes("fract_y")), iZ = cols.findIndex(k => k.includes("fract_z"));
        if (iX >= 0 && iY >= 0 && iZ >= 0 && parts.length > Math.max(iX, iY, iZ)) {
          const rawEl = (parts[iSym >= 0 ? iSym : 0] || "X").replace(/[^A-Za-z]/g, "").slice(0, 2);
          atoms.push({ el: rawEl || "X", frac: [iX, iY, iZ].map(idx => parseFloat(parts[idx].replace(/\(.+\)/, "")) || 0) });
        }
      }
    }
    if (!atoms.length) throw new Error("No fractional _atom_site coordinates found in CIF.");
    return { comment: filename.replace(/\.cif$/i, ""), lattice, atoms };
  }

  // ---- Build CastAn / VaspAn Unified Shell DOM ----
  function buildRootDOM() {
    const root = document.getElementById("tb-app-root");
    if (!root) return;

    root.innerHTML = `
      <!-- Top CastAn / VaspAn-Matched Studio Header -->
      <div class="castep-studio-header">
        <div class="castep-studio-title-wrap">
          <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap;">
            <span class="castep-badge-logo tb-badge-logo">TB STUDIO</span>
            <h2 style="margin:0; font-size:20px; font-weight:800; color:#0f172a; letter-spacing:-0.02em;">
              Tight-Binding Suite — LCAO, Slater–Koster &amp; Electronic Topology
            </h2>
            <span id="tb-status-pill" class="castep-live-pill" style="background:#f1f5f9; color:#334155; border-color:#cbd5e1;">
              <span class="castep-pulse-dot" style="background:#0f766e;"></span>
              <span id="tb-status-pill-txt">All 7 Tabs Live • Web Worker Ready</span>
            </span>
          </div>
          <p style="margin:4px 0 0 0; font-size:12.5px; color:#475569;">
            All-in-one <code>Float64Array</code> Web Worker Tight-Binding engine — Universal 1NN/2NN/3NN Harrison Slater–Koster + Non-Orthogonal <code>S(k)</code>,
            Wannier90 <code>*_hr.dat</code> &amp; <code>.win</code> symmetrizer, Global DE + Local DFT fitting, 4-Pillar validation &amp; 1-click export to <strong>Wannier90, PythTB, TBmodels, chinook &amp; NumPy/SciPy</strong>.
          </p>
        </div>

        <div class="castep-header-actions">
          <input type="file" id="tb-file-struct" accept=".cif,.vasp,.poscar,.contcar,.cell,.xyz,.dat,.json,.txt,*" style="display:none" />
          <input type="file" id="tb-folder-dft" webkitdirectory directory multiple style="display:none" />
          <input type="file" id="tb-file-json" accept=".json" style="display:none" />
          <button type="button" class="btn btn-primary btn-sm castep-action-btn" id="tb-btn-import-folder" title="Upload a CASTEP or VASP calculation folder — auto-recognizes crystal, builds TB model & loads DFT bands across all 7 tabs">📁 Import CASTEP / VASP Folder</button>
          <button type="button" class="btn btn-outline btn-sm castep-action-btn" id="tb-btn-from-lib" title="Pull active CastAn / VaspAn crystal, Crystal Library, or Scratch Template">💎 Library &amp; Active DFT</button>
          <button type="button" class="btn btn-outline btn-sm castep-action-btn" id="tb-btn-import-struct" title="Import single POSCAR, CONTCAR, CIF, CASTEP .cell, XYZ, Wannier90 *_hr.dat, or Model JSON">📂 Crystal / *_hr.dat</button>
          <div class="tb-export-wrap">
            <button type="button" class="btn btn-outline btn-sm castep-action-btn" id="tb-btn-export-menu" aria-haspopup="true" aria-expanded="false">💾 Export ▾</button>
            <div class="tb-export-menu" id="tb-export-menu">
              <div class="tb-export-sec">Wannier90 Ecosystem</div>
              <button type="button" class="tb-export-item" id="tb-btn-export-w90">📄 Wannier90 (*_hr.dat)</button>
              <button type="button" class="tb-export-item" id="tb-btn-export-win">🧾 Wannier90 Input (.win)</button>
              <div class="tb-export-sec">Python TB Frameworks</div>
              <button type="button" class="tb-export-item" id="tb-btn-export-py">🐍 NumPy / SciPy Script (.py)</button>
              <button type="button" class="tb-export-item" id="tb-btn-export-pythtb">🧩 PythTB Script (.py)</button>
              <button type="button" class="tb-export-item" id="tb-btn-export-tbmodels">📐 TBmodels Script (.py)</button>
              <button type="button" class="tb-export-item" id="tb-btn-export-chinook">🔭 chinook ARPES/TB (.py)</button>
              <div class="tb-export-sec">Session Snapshot</div>
              <button type="button" class="tb-export-item" id="tb-btn-export-json">💾 Save TB Model (.json)</button>
              <button type="button" class="tb-export-item" id="tb-btn-import-json">📥 Load Saved Model (.json)</button>
            </div>
          </div>
          <span class="studio-fs-sep studio-fs-only" aria-hidden="true"></span>
          <button type="button" id="tight-binding-fs-sb-btn" class="btn btn-outline btn-sm castep-action-btn studio-fs-only studio-fs-chip is-on" onclick="StudioFullscreen.toggleSidebar()" title="Show or hide the left Model &amp; Parameters sidebar">◧ Sidebar</button>
          <button type="button" id="tight-binding-fs-kpi-btn" class="btn btn-outline btn-sm castep-action-btn studio-fs-only studio-fs-chip" onclick="StudioFullscreen.toggleKpi()" title="Show or hide the 4 KPI telemetry cards">📊 KPI</button>
          <button type="button" id="tight-binding-fs-os-btn" class="btn btn-outline btn-sm castep-action-btn studio-fs-only studio-fs-chip" onclick="StudioFullscreen.toggleNativeFullscreen()" title="Toggle native monitor fullscreen (F11)">🖥️</button>
          <button type="button" id="tight-binding-studio-fs-btn" class="btn btn-outline btn-sm castep-action-btn studio-fs-btn" onclick="StudioFullscreen.toggle('tight-binding')" title="Expand Tight-Binding Suite to Full Screen (Shift+F)">⛶ Fullscreen</button>
        </div>

        <div id="tb-lib-picker-bar" class="tb-lib-bar" style="display:none;"></div>
      </div>

      <!-- 4 KPI Telemetry Cards (Identical to CastAn & VaspAn) -->
      <div class="castep-kpi-grid" id="tb-kpi-grid"></div>

      <!-- Smart Auto-Recognized DFT Material Banner (Visible when a CASTEP/VASP/Custom Crystal is Active) -->
      <div id="tb-recognized-banner" style="display:none;"></div>

      <!-- Main Full-Page 2-Column Workbench (Identical to CastAn & VaspAn) -->
      <div class="castep-studio-workbench">
        <!-- LEFT SIDEBAR: Model Library + Live Hamiltonian Parameters + Perturbations -->
        <aside class="castep-jobs-sidebar">
          <div class="castep-sidebar-head">
            <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; flex-wrap:nowrap;">
              <span style="font-weight:800; font-size:13px; color:#0f172a; white-space:nowrap;">🕸️ TB Model Library</span>
              <span class="badge badge-blue" id="tb-basis-badge" style="white-space:nowrap;flex-shrink:0;">${global.TB_MODELS.MODELS.length} models</span>
            </div>
            <div class="castep-sb-mode-tabs" role="tablist">
              <button type="button" id="tb-sb-tab-models" class="castep-sb-mode-btn active" role="tab">
                📚 Models <span class="castep-sb-count-chip">${global.TB_MODELS.MODELS.length}</span>
              </button>
              <button type="button" id="tb-sb-tab-pert" class="castep-sb-mode-btn" role="tab">
                ⚡ Strain &amp; Fields
              </button>
            </div>
            <div id="tb-sb-search-wrap" style="margin-top:7px;">
              <input type="text" id="tb-model-search" class="castep-input" placeholder="Filter models (TMD, MA2Z4, BP, Perovskite, CrI3...)" style="font-size:12px;" />
            </div>
          </div>

          <!-- Sidebar Mode A: 12 Built-In Curated Models -->
          <div id="tb-sb-pane-models" class="tb-sb-scroll">
            <div id="tb-model-list"></div>
          </div>

          <!-- Sidebar Mode B: Live Strain, SOC, Rashba, Magnetism & E-Field Controls -->
          <div id="tb-sb-pane-pert" class="tb-sb-section" style="display:none;">
            <div class="tb-param-list">
              <label class="castep-chk-lbl">
                <input type="checkbox" id="tb-chk-spinful" />
                Enable spinful 2N × 2N basis (↑, ↓)
              </label>

              <div class="tb-inline-2">
                <div>
                  <label class="castep-field-lbl" style="display:block;margin-bottom:2px;">Strain scaling</label>
                  <select class="castep-input" id="tb-sel-scaling">
                    <option value="harrison">Harrison (Auto η)</option>
                    <option value="exponential">Exponential</option>
                    <option value="gaussian_power">Gauss–Power</option>
                    <option value="gsp">GSP Scaling</option>
                    <option value="none">No scaling</option>
                  </select>
                </div>
                <div>
                  <label class="castep-field-lbl" style="display:block;margin-bottom:2px;">Bloch gauge</label>
                  <select class="castep-input" id="tb-sel-gauge">
                    <option value="atomic">Atomic (R+Δτ)</option>
                    <option value="lattice">Lattice (R)</option>
                  </select>
                </div>
              </div>

              <div style="display:flex;align-items:center;justify-content:space-between;gap:4px;flex-wrap:wrap;">
                <label class="castep-chk-lbl" style="font-size:11px;">
                  <input type="checkbox" id="tb-chk-biaxial" />
                  Biaxial (ε<sub>xx</sub>=ε<sub>yy</sub>)
                </label>
                <div style="display:flex;gap:3px;align-items:center;">
                  <button type="button" class="vp-mini-btn tb-strain-qbtn" data-st="-4">-4%</button>
                  <button type="button" class="vp-mini-btn tb-strain-qbtn" data-st="-2">-2%</button>
                  <button type="button" class="vp-mini-btn tb-strain-qbtn" data-st="0">0%</button>
                  <button type="button" class="vp-mini-btn tb-strain-qbtn" data-st="2">+2%</button>
                  <button type="button" class="vp-mini-btn tb-strain-qbtn" data-st="4">+4%</button>
                </div>
              </div>

              <div class="tb-param-row">
                <div class="tb-param-top"><span>Strain ε<sub>xx</sub> (%)</span><span class="tb-param-val" id="tb-val-exx">0.0%</span></div>
                <input type="range" class="tb-range" id="tb-rng-exx" min="-8" max="8" step="0.5" value="0" />
              </div>
              <div class="tb-param-row">
                <div class="tb-param-top"><span>Strain ε<sub>yy</sub> (%)</span><span class="tb-param-val" id="tb-val-eyy">0.0%</span></div>
                <input type="range" class="tb-range" id="tb-rng-eyy" min="-8" max="8" step="0.5" value="0" />
              </div>
              <div class="tb-param-row">
                <div class="tb-param-top"><span>Shear strain ε<sub>xy</sub> (%)</span><span class="tb-param-val" id="tb-val-exy">0.0%</span></div>
                <input type="range" class="tb-range" id="tb-rng-exy" min="-6" max="6" step="0.5" value="0" />
              </div>
              <div class="tb-param-row">
                <div class="tb-param-top"><span>Atomic SOC λ<sub>SO</sub> (eV)</span><span class="tb-param-val" id="tb-val-soc">0.00</span></div>
                <input type="range" class="tb-range" id="tb-rng-soc" min="0" max="0.6" step="0.01" value="0" />
              </div>
              <div class="tb-param-row">
                <div class="tb-param-top"><span>Rashba SOC α<sub>R</sub> (eV)</span><span class="tb-param-val" id="tb-val-rashba">0.00</span></div>
                <input type="range" class="tb-range" id="tb-rng-rashba" min="0" max="0.4" step="0.01" value="0" />
              </div>
              <div class="tb-param-row">
                <div class="tb-param-top"><span>Exchange / Zeeman M<sub>z</sub> (eV)</span><span class="tb-param-val" id="tb-val-mz">0.00</span></div>
                <input type="range" class="tb-range" id="tb-rng-mz" min="-0.6" max="0.6" step="0.02" value="0" />
              </div>
              <label class="castep-chk-lbl">
                <input type="checkbox" id="tb-chk-afm" />
                Staggered AFM ordering (alternating sublattice)
              </label>
              <div class="tb-param-row">
                <div class="tb-param-top"><span>Out-of-plane E<sub>z</sub> (V/Å)</span><span class="tb-param-val" id="tb-val-ez">0.00</span></div>
                <input type="range" class="tb-range" id="tb-rng-ez" min="-0.8" max="0.8" step="0.02" value="0" />
              </div>
              <div class="tb-param-row">
                <div class="tb-param-top"><span>Magnetic field B<sub>z</sub> (T)</span><span class="tb-param-val" id="tb-val-bz">0</span></div>
                <input type="range" class="tb-range" id="tb-rng-bz" min="0" max="40" step="1" value="0" />
              </div>
            </div>
          </div>

          <!-- Always-Visible Active Hamiltonian Parameters -->
          <div class="tb-sb-section">
            <div class="tb-sb-section-head">
              <span class="tb-sb-section-title">⚙️ Hamiltonian Parameters</span>
              <button type="button" class="castep-preset-chip" id="tb-btn-reset-params" title="Reset model parameters">↺ Reset</button>
            </div>
            <div id="tb-preset-pills" class="tb-preset-pills"></div>
            <div id="tb-param-list" class="tb-param-list"></div>
          </div>

          <!-- Active Model Reference & Formula -->
          <div class="tb-sb-section tb-sb-section-subtle" id="tb-ref-card"></div>
        </aside>

        <!-- RIGHT MAIN STAGE (Identical to CastAn & VaspAn) -->
        <div class="castep-main-stage">
          <!-- Balanced 2-Row 4+4 Stage Tabs Bar (All 7 Analysis Tabs + Plot Format Live!) -->
          <div class="castep-stage-tabs castep-stage-tabs-2row" id="tb-subtabs">
            <div class="castep-stage-tabs-row">
              <button type="button" class="castep-stage-tab" data-subtab="builder">🏗️ Model &amp; Lattice</button>
              <button type="button" class="castep-stage-tab active" data-subtab="bands">📈 Band Structure &amp; m*</button>
              <button type="button" class="castep-stage-tab" data-subtab="surf_dos">🗺️ 2D/3D BZ &amp; DOS</button>
              <button type="button" class="castep-stage-tab" data-subtab="topology">🌀 Topology &amp; Berry</button>
            </div>
            <div class="castep-stage-tabs-row">
              <button type="button" class="castep-stage-tab" data-subtab="ribbon">📏 Nanoribbons &amp; Edge</button>
              <button type="button" class="castep-stage-tab" data-subtab="optics">🌈 Optical &amp; CD</button>
              <button type="button" class="castep-stage-tab" data-subtab="fit">🎯 DFT-to-TB Fitting</button>
              <button type="button" id="tb-plot-style-toggle-btn" class="castep-stage-tab castep-stage-tab-fmt">🎨 Plot Format</button>
            </div>
          </div>

          <!-- Unified Publication Plot Style Customizer Bar (Exact Match to CastAn & VaspAn) -->
          <div id="tb-plot-style-bar" class="castep-plot-toolbar" style="display:none; border-radius:0!important; border-left:none!important; border-right:none!important; border-top:none!important; margin-bottom:0!important; background:#f8fafc!important;">
            <div class="castep-tb-row">
              <span class="castep-ctrl-pill">
                <strong style="color:#0f172a;font-size:11.5px;">🎨 Preset:</strong>
                <span class="castep-seg-bar">
                  <button type="button" class="castep-preset-chip" onclick="TB_STUDIO.applyPlotPreset('journal_tnr')">Journal (TNR)</button>
                  <button type="button" class="castep-preset-chip" onclick="TB_STUDIO.applyPlotPreset('acs_arial')">Nature / ACS</button>
                  <button type="button" class="castep-preset-chip" onclick="TB_STUDIO.applyPlotPreset('presentation')">Presentation</button>
                  <button type="button" class="castep-preset-chip" onclick="TB_STUDIO.applyPlotPreset('origin_grid')">Origin Grid</button>
                </span>
              </span>
              <div class="castep-tb-actions">
                <button type="button" class="btn btn-outline btn-sm" onclick="TB_STUDIO.applyPlotPreset('journal_tnr')">↺ Reset</button>
                <button type="button" class="btn btn-outline btn-sm" onclick="TB_STUDIO.togglePlotStyleBar(false)">✕ Hide</button>
              </div>
            </div>
            <div class="castep-tb-row">
              <span class="castep-ctrl-pill">
                <label class="castep-field-lbl">Font:</label>
                <select id="tb-ps-font" class="castep-input" style="max-width:132px;" onchange="TB_STUDIO.updatePlotStyle()">
                  <option value='"Times New Roman", Times, Georgia, serif' selected>Times New Roman</option>
                  <option value="Arial, Helvetica, sans-serif">Arial / Helvetica</option>
                  <option value='Georgia, "Times New Roman", serif'>Georgia Serif</option>
                  <option value='Calibri, "Segoe UI", sans-serif'>Calibri / Segoe UI</option>
                  <option value="'Inter', system-ui, sans-serif">Inter UI</option>
                </select>
                <span class="castep-pill-sep"></span>
                <label class="castep-field-lbl">Title:</label><input id="tb-ps-title" type="number" min="10" max="22" value="14" class="castep-input-sm" style="width:40px;" oninput="TB_STUDIO.updatePlotStyle()"/>
                <label class="castep-field-lbl">Axis:</label><input id="tb-ps-axis" type="number" min="9" max="20" value="13" class="castep-input-sm" style="width:40px;" oninput="TB_STUDIO.updatePlotStyle()"/>
                <label class="castep-field-lbl">Ticks:</label><input id="tb-ps-tick" type="number" min="8" max="18" value="12" class="castep-input-sm" style="width:40px;" oninput="TB_STUDIO.updatePlotStyle()"/>
                <label class="castep-field-lbl">Legend:</label><input id="tb-ps-legend" type="number" min="8" max="16" value="11" class="castep-input-sm" style="width:40px;" oninput="TB_STUDIO.updatePlotStyle()"/>
              </span>
              <span class="castep-ctrl-pill">
                <label class="castep-field-lbl">DPI:</label>
                <select id="tb-ps-dpi" class="castep-input" style="font-weight:700;" onchange="TB_STUDIO.updatePlotStyle()">
                  <option value="3">300 DPI</option><option value="4" selected>400 DPI</option><option value="6">600 DPI</option>
                </select>
                <label class="castep-chk-lbl"><input id="tb-ps-bold" type="checkbox" checked onchange="TB_STUDIO.updatePlotStyle()"/> Bold</label>
                <label class="castep-field-lbl">Border:</label><input id="tb-ps-border" type="number" min="0.8" max="3.5" step="0.2" value="1.8" class="castep-input-sm" style="width:42px;" oninput="TB_STUDIO.updatePlotStyle()"/>
                <label class="castep-field-lbl">Line:</label><input id="tb-ps-line" type="number" min="0.8" max="4.0" step="0.2" value="1.9" class="castep-input-sm" style="width:42px;" oninput="TB_STUDIO.updatePlotStyle()"/>
                <label class="castep-field-lbl">Ticks:</label>
                <select id="tb-ps-tickdir" class="castep-input" style="max-width:74px;" onchange="TB_STUDIO.updatePlotStyle()"><option value="in" selected>Inward</option><option value="out">Outward</option><option value="none">None</option></select>
                <label class="castep-field-lbl">Grid:</label>
                <select id="tb-ps-grid" class="castep-input" style="max-width:68px;" onchange="TB_STUDIO.updatePlotStyle()"><option value="off">Off</option><option value="subtle" selected>Subtle</option><option value="normal">Visible</option></select>
                <label class="castep-field-lbl">Cmap:</label>
                <select id="tb-ps-cmap" class="castep-input" style="max-width:86px;" onchange="TB_STUDIO.updatePlotStyle()">
                  <option value="viridis" selected>Viridis</option><option value="plasma">Plasma</option><option value="inferno">Inferno</option><option value="coolwarm">Coolwarm</option><option value="amber">Amber</option>
                </select>
                <label class="castep-chk-lbl"><input id="tb-ps-fermi" type="checkbox" checked onchange="TB_STUDIO.updatePlotStyle()"/> E<sub>F</sub></label>
                <label class="castep-chk-lbl"><input id="tb-ps-gap" type="checkbox" checked onchange="TB_STUDIO.updatePlotStyle()"/> Gap</label>
              </span>
            </div>
          </div>

          <!-- Dynamic Sub-Tab Stage Body -->
          <div id="tb-stage-body"></div>
        </div>
      </div>
    `;

    bindGlobalShellEvents();
  }

  function switchSidebarMode(mode) {
    STATE.sidebarMode = mode;
    document.getElementById("tb-sb-tab-models")?.classList.toggle("active", mode === "models");
    document.getElementById("tb-sb-tab-pert")?.classList.toggle("active", mode === "pert");
    const pm = document.getElementById("tb-sb-pane-models");
    const pp = document.getElementById("tb-sb-pane-pert");
    const sw = document.getElementById("tb-sb-search-wrap");
    if (pm) pm.style.display = mode === "models" ? "block" : "none";
    if (sw) sw.style.display = mode === "models" ? "block" : "none";
    if (pp) pp.style.display = mode === "pert" ? "block" : "none";
  }

  function togglePlotStyleBar(force) {
    STATE.formatOpen = typeof force === "boolean" ? force : !STATE.formatOpen;
    const bar = document.getElementById("tb-plot-style-bar");
    if (bar) bar.style.display = STATE.formatOpen ? "block" : "none";
    document.getElementById("tb-plot-style-toggle-btn")?.classList.toggle("active", STATE.formatOpen);
  }

  function syncPlotStyleControlsFromState() {
    const ps = global.TB_PLOTS.PLOT_STYLE;
    const set = (id, v) => { const el = document.getElementById(id); if (el) el.value = String(v); };
    const chk = (id, v) => { const el = document.getElementById(id); if (el) el.checked = Boolean(v); };
    set("tb-ps-font", ps.font);
    set("tb-ps-title", ps.titleSize);
    set("tb-ps-axis", ps.axisSize);
    set("tb-ps-tick", ps.tickSize);
    set("tb-ps-legend", ps.legendSize);
    set("tb-ps-dpi", ps.dpiScale);
    chk("tb-ps-bold", ps.boldAxes);
    set("tb-ps-border", ps.borderW);
    set("tb-ps-line", ps.lineW);
    set("tb-ps-tickdir", ps.tickDir);
    set("tb-ps-grid", ps.grid);
    set("tb-ps-cmap", ps.colormap);
    chk("tb-ps-fermi", ps.showFermi);
    chk("tb-ps-gap", ps.showGapBadge);
  }

  function applyPlotPreset(key) {
    global.TB_PLOTS.applyPreset(key);
    syncPlotStyleControlsFromState();
    notify(`🎨 Applied publication preset: ${key.replace("_", " ")}`, "info");
  }

  function updatePlotStyle() {
    const ps = global.TB_PLOTS.PLOT_STYLE;
    const val = id => document.getElementById(id)?.value;
    const chk = id => Boolean(document.getElementById(id)?.checked);
    ps.font = val("tb-ps-font") || ps.font;
    ps.titleSize = Math.max(9, Number(val("tb-ps-title")) || 14);
    ps.axisSize = Math.max(9, Number(val("tb-ps-axis")) || 13);
    ps.tickSize = Math.max(8, Number(val("tb-ps-tick")) || 12);
    ps.legendSize = Math.max(8, Number(val("tb-ps-legend")) || 11);
    ps.dpiScale = Math.max(2, Number(val("tb-ps-dpi")) || 4);
    ps.boldAxes = chk("tb-ps-bold");
    ps.borderW = Math.max(0.8, Number(val("tb-ps-border")) || 1.8);
    ps.lineW = Math.max(0.8, Number(val("tb-ps-line")) || 1.9);
    ps.tickDir = val("tb-ps-tickdir") || "in";
    ps.grid = val("tb-ps-grid") || "subtle";
    ps.colormap = val("tb-ps-cmap") || "viridis";
    ps.showFermi = chk("tb-ps-fermi");
    ps.showGapBadge = chk("tb-ps-gap");
    global.TB_PLOTS.redrawAll();
  }

  function importTightBindingJson(filename, parsed) {
    if (!parsed || typeof parsed !== "object") throw new Error("Empty Tight-Binding JSON.");
    const M = global.TB_MODELS;
    // 1. Built-in / parameterized model JSON (including fitted 3-band TNN, Graphene, Silicon, Haldane, etc.)
    if (parsed.modelId && parsed.modelId !== "custom_crystal" && parsed.params && M.MODELS.some(m => m.id === parsed.modelId)) {
      selectModel(parsed.modelId, null, { skipSolve: true });
      Object.assign(STATE.params, parsed.params);
      if (parsed.pert && typeof parsed.pert === "object") {
        const prevStrain = STATE.pert.strain;
        Object.assign(STATE.pert, parsed.pert);
        STATE.pert.strain = Object.assign({ exx: 0, eyy: 0, ezz: 0, exy: 0 }, prevStrain, parsed.pert.strain || {});
      }
      if (Array.isArray(parsed.kPath) && parsed.kPath.length >= 2) {
        STATE.kPath = parsed.kPath.map(p => ({ label: p.label, k: [...p.k] }));
        const kTick = STATE.kPath.find(t => t.label === "K") || STATE.kPath[0];
        if (kTick) STATE.inspectKFrac = [...kTick.k];
      }
      if (parsed.uploadedCrystal && parsed.uploadedCrystal.struct && parsed.uploadedCrystal.recognition) {
        STATE.uploadedCrystal = parsed.uploadedCrystal;
      } else {
        STATE.uploadedCrystal = null;
      }
      try { STATE.compiled = global.TB_PHYSICS.compileModel(buildActiveSpec()); } catch (_) {}
      renderSidebarDynamic();
      renderRecognizedBanner();
      renderKpis();
      renderSubTabStage();
      scheduleSolve({ immediate: true, includeAll: true });
      notify(`✓ Restored ${getActiveModelTitle()} from ${filename}`, "success");
      return;
    }
    // 2. Saved Universal Harrison SK custom crystal JSON with full struct metadata
    if (parsed.customModel && parsed.customModel.struct && parsed.customModel.struct.lattice && parsed.customModel.struct.atoms) {
      const cm = parsed.customModel;
      const rebuilt = M.buildCustomModelFromStructure(cm.struct, {
        cutoff: cm.cutoff, shellMode: cm.shellMode || "1nn", overlapStrength: cm.overlapStrength || 0,
        basisMode: cm.basisMode, speciesBasis: cm.speciesBasis,
        onsiteShift: cm.onsiteShift, skScale: cm.skScale, channelScales: cm.channelScales,
        tbMethod: cm.tbMethod, recognition: cm.recognition
      });
      selectModel("custom_crystal", rebuilt, { skipSolve: true });
      if (parsed.pert && typeof parsed.pert === "object") {
        Object.assign(STATE.pert, parsed.pert);
        STATE.pert.strain = Object.assign({ exx: 0, eyy: 0, ezz: 0, exy: 0 }, parsed.pert.strain || {});
      }
      if (Array.isArray(parsed.kPath) && parsed.kPath.length >= 2) {
        STATE.kPath = parsed.kPath.map(p => ({ label: p.label, k: [...p.k] }));
      }
      STATE.uploadedCrystal = parsed.uploadedCrystal || null;
      try { STATE.compiled = global.TB_PHYSICS.compileModel(buildActiveSpec()); } catch (_) {}
      renderSidebarDynamic();
      renderRecognizedBanner();
      renderKpis();
      renderSubTabStage();
      scheduleSolve({ immediate: true, includeAll: true });
      notify(`✓ Restored Custom SK Crystal (${rebuilt.name}) from ${filename}`, "success");
      return;
    }
    // 3. Raw spec Tight-Binding JSON (e.g. Wannier90 or external TB spec)
    if (parsed.spec && parsed.spec.lattice && parsed.spec.sites) {
      STATE.uploadedCrystal = null;
      renderRecognizedBanner();
      selectModel("custom_crystal", {
        id: "custom_crystal", kind: "wannier90", numWann: parsed.spec.sites.reduce((a, s) => a + (s.orbitals?.length || 1), 0),
        nrpts: (parsed.spec.hoppings || []).length,
        name: parsed.name || filename.replace(/\.json$/i, ""),
        dim: parsed.spec.dim || 2, kPath: parsed.kPath || M.KPATHS.hex2d_valley, spec: parsed.spec
      });
      notify(`✓ Imported Tight-Binding JSON: ${filename}`, "success");
      return;
    }
    throw new Error("Unrecognized Tight-Binding JSON schema.");
  }

  function bindGlobalShellEvents() {
    document.getElementById("tb-sb-tab-models")?.addEventListener("click", () => switchSidebarMode("models"));
    document.getElementById("tb-sb-tab-pert")?.addEventListener("click", () => switchSidebarMode("pert"));

    document.querySelectorAll("#tb-subtabs .castep-stage-tab[data-subtab]").forEach(btn => {
      btn.addEventListener("click", () => switchSubTab(btn.dataset.subtab));
    });

    document.getElementById("tb-plot-style-toggle-btn")?.addEventListener("click", () => togglePlotStyleBar());

    document.getElementById("tb-model-search")?.addEventListener("input", (e) => {
      STATE.searchQuery = e.target.value.trim().toLowerCase();
      renderModelList();
    });

    document.getElementById("tb-btn-reset-params")?.addEventListener("click", () => {
      if (STATE.modelId === "custom_crystal" && STATE.customModel) selectModel("custom_crystal", STATE.customModel);
      else selectModel(STATE.modelId);
      notify("↺ Parameters reset to benchmark defaults.", "info");
    });

    const invalidateFrozenFitOverlay = () => {
      if (STATE.fitResult) {
        STATE.fitResult.fittedBands = null;
        STATE.fitResult.fittedOnRefKs = null;
      }
    };
    const bindPert = (id, handler) => {
      const el = document.getElementById(id);
      if (!el) return;
      const onMut = () => {
        handler(el);
        invalidateFrozenFitOverlay();
        scheduleSolve({ includeAll: STATE.activeSubTab === "surf_dos" });
      };
      el.addEventListener("input", onMut);
      if (el.tagName === "SELECT" || el.type === "checkbox") el.addEventListener("change", onMut);
    };
    bindPert("tb-chk-spinful", el => { STATE.pert.spinful = el.checked; });
    bindPert("tb-sel-scaling", el => { STATE.pert.scalingLaw = el.value; });
    bindPert("tb-sel-gauge", el => { STATE.pert.gauge = el.value; });
    bindPert("tb-rng-exx", el => {
      STATE.pert.strain.exx = parseFloat(el.value);
      document.getElementById("tb-val-exx").textContent = `${STATE.pert.strain.exx.toFixed(1)}%`;
      if (document.getElementById("tb-chk-biaxial")?.checked) {
        STATE.pert.strain.eyy = STATE.pert.strain.exx;
        const ry = document.getElementById("tb-rng-eyy");
        if (ry) ry.value = String(STATE.pert.strain.eyy);
        document.getElementById("tb-val-eyy").textContent = `${STATE.pert.strain.eyy.toFixed(1)}%`;
      }
    });
    bindPert("tb-rng-eyy", el => {
      STATE.pert.strain.eyy = parseFloat(el.value);
      document.getElementById("tb-val-eyy").textContent = `${STATE.pert.strain.eyy.toFixed(1)}%`;
      if (document.getElementById("tb-chk-biaxial")?.checked) {
        STATE.pert.strain.exx = STATE.pert.strain.eyy;
        const rx = document.getElementById("tb-rng-exx");
        if (rx) rx.value = String(STATE.pert.strain.exx);
        document.getElementById("tb-val-exx").textContent = `${STATE.pert.strain.exx.toFixed(1)}%`;
      }
    });
    bindPert("tb-rng-exy", el => { STATE.pert.strain.exy = parseFloat(el.value); document.getElementById("tb-val-exy").textContent = `${STATE.pert.strain.exy.toFixed(1)}%`; });
    document.getElementById("tb-chk-biaxial")?.addEventListener("change", (e) => {
      if (e.target.checked && STATE.pert.strain.eyy !== STATE.pert.strain.exx) {
        STATE.pert.strain.eyy = STATE.pert.strain.exx;
        const ry = document.getElementById("tb-rng-eyy");
        if (ry) ry.value = String(STATE.pert.strain.eyy);
        document.getElementById("tb-val-eyy").textContent = `${STATE.pert.strain.eyy.toFixed(1)}%`;
        invalidateFrozenFitOverlay();
        scheduleSolve({ includeAll: STATE.activeSubTab === "surf_dos" });
      }
    });
    document.querySelectorAll(".tb-strain-qbtn").forEach(btn => {
      btn.addEventListener("click", () => {
        const v = parseFloat(btn.dataset.st) || 0;
        const isBiax = document.getElementById("tb-chk-biaxial")?.checked || v === 0;
        STATE.pert.strain.exx = v;
        if (isBiax) STATE.pert.strain.eyy = v;
        if (v === 0) STATE.pert.strain.exy = 0;
        const rx = document.getElementById("tb-rng-exx"), ry = document.getElementById("tb-rng-eyy"), rxy = document.getElementById("tb-rng-exy");
        if (rx) rx.value = String(STATE.pert.strain.exx);
        if (ry) ry.value = String(STATE.pert.strain.eyy);
        if (rxy) rxy.value = String(STATE.pert.strain.exy);
        document.getElementById("tb-val-exx").textContent = `${STATE.pert.strain.exx.toFixed(1)}%`;
        document.getElementById("tb-val-eyy").textContent = `${STATE.pert.strain.eyy.toFixed(1)}%`;
        document.getElementById("tb-val-exy").textContent = `${STATE.pert.strain.exy.toFixed(1)}%`;
        invalidateFrozenFitOverlay();
        scheduleSolve({ includeAll: STATE.activeSubTab === "surf_dos" });
      });
    });
    bindPert("tb-rng-soc", el => {
      STATE.pert.lambdaSoc = parseFloat(el.value);
      if (STATE.pert.lambdaSoc > 0) { STATE.pert.spinful = true; document.getElementById("tb-chk-spinful").checked = true; }
      document.getElementById("tb-val-soc").textContent = STATE.pert.lambdaSoc.toFixed(2);
    });
    bindPert("tb-rng-rashba", el => {
      STATE.pert.rashba = parseFloat(el.value);
      if (STATE.pert.rashba > 0) { STATE.pert.spinful = true; document.getElementById("tb-chk-spinful").checked = true; }
      document.getElementById("tb-val-rashba").textContent = STATE.pert.rashba.toFixed(2);
    });
    bindPert("tb-rng-mz", el => {
      STATE.pert.magZ = parseFloat(el.value);
      if (Math.abs(STATE.pert.magZ) > 0) { STATE.pert.spinful = true; document.getElementById("tb-chk-spinful").checked = true; }
      document.getElementById("tb-val-mz").textContent = STATE.pert.magZ.toFixed(2);
    });
    bindPert("tb-chk-afm", el => { STATE.pert.afm = el.checked; });
    bindPert("tb-rng-ez", el => { STATE.pert.efieldZ = parseFloat(el.value); document.getElementById("tb-val-ez").textContent = STATE.pert.efieldZ.toFixed(2); });
    bindPert("tb-rng-bz", el => { STATE.pert.bzTesla = parseFloat(el.value); document.getElementById("tb-val-bz").textContent = String(STATE.pert.bzTesla); });

    document.getElementById("tb-btn-from-lib")?.addEventListener("click", toggleCrystalLibraryPicker);
    document.getElementById("tb-btn-import-folder")?.addEventListener("click", () => {
      const inp = document.getElementById("tb-folder-dft");
      if (inp) { inp.dataset.targetMode = "full"; inp.click(); }
    });
    document.getElementById("tb-folder-dft")?.addEventListener("change", async (ev) => {
      const files = Array.from(ev.target.files || []);
      const mode = ev.target.dataset.targetMode || "full";
      ev.target.value = "";
      if (!files.length) return;
      await importDftCalculationFolder(files, mode);
    });
    document.getElementById("tb-btn-import-struct")?.addEventListener("click", () => document.getElementById("tb-file-struct")?.click());
    const expBtn = document.getElementById("tb-btn-export-menu");
    const expMenu = document.getElementById("tb-export-menu");
    if (expBtn && expMenu) {
      expBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        const open = !expMenu.classList.contains("open");
        expMenu.classList.toggle("open", open);
        expBtn.setAttribute("aria-expanded", String(open));
      });
      document.addEventListener("click", () => {
        expMenu.classList.remove("open");
        expBtn.setAttribute("aria-expanded", "false");
      });
    }

    document.getElementById("tb-btn-import-json")?.addEventListener("click", () => { expMenu?.classList.remove("open"); document.getElementById("tb-file-json")?.click(); });

    document.getElementById("tb-file-struct")?.addEventListener("change", (ev) => {
      const f = ev.target.files?.[0];
      if (!f) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const rawTxt = String(reader.result || "");
          const lowName = f.name.toLowerCase();
          if (lowName.endsWith("_hr.dat") || lowName.endsWith(".dat") && /wannier/i.test(rawTxt.slice(0, 200))) {
            const w90 = global.TB_MODELS.parseWannier90HR(f.name, rawTxt);
            STATE.uploadedCrystal = null;
            renderRecognizedBanner();
            selectModel("custom_crystal", w90);
            switchSubTab("bands");
            notify(`Loaded Wannier90 Hamiltonian ${f.name} (${w90.numWann} Wannier functions, ${w90.nrpts} R-points).`, "success");
            return;
          }
          if (lowName.endsWith(".json")) {
            importTightBindingJson(f.name, JSON.parse(rawTxt));
            return;
          }
          const struct = parseStructureText(f.name, rawTxt);
          activateRecognizedCrystal(struct, { dftKind: lowName.endsWith(".cell") ? "CASTEP" : "Crystal", folderName: f.name.replace(/\.[^.]+$/, ""), targetTab: "builder" });
        } catch (err) {
          notify(`Import error: ${err.message}`, "error");
        }
      };
      reader.readAsText(f);
      ev.target.value = "";
    });

    document.getElementById("tb-file-json")?.addEventListener("change", (ev) => {
      const f = ev.target.files?.[0];
      if (!f) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          importTightBindingJson(f.name, JSON.parse(String(reader.result || "{}")));
        } catch (err) {
          notify(`JSON import error: ${err.message}`, "error");
        }
      };
      reader.readAsText(f);
      ev.target.value = "";
    });

    document.getElementById("tb-btn-export-json")?.addEventListener("click", () => {
      const payload = {
        schema: "lamresearch-tb-model-v1", modelId: STATE.modelId, name: getActiveModelTitle(),
        params: STATE.params, pert: STATE.pert, kPath: STATE.kPath,
        customModel: STATE.modelId === "custom_crystal" && STATE.customModel?.struct ? {
          struct: STATE.customModel.struct, cutoff: STATE.customModel.cutoff,
          shellMode: STATE.customModel.shellMode || "1nn", overlapStrength: STATE.customModel.overlapStrength || 0,
          basisMode: STATE.customModel.basisMode,
          speciesBasis: STATE.customModel.speciesBasis, onsiteShift: STATE.customModel.onsiteShift,
          skScale: STATE.customModel.skScale, channelScales: STATE.customModel.channelScales,
          tbMethod: STATE.customModel.tbMethod, recognition: STATE.customModel.recognition
        } : null,
        uploadedCrystal: STATE.uploadedCrystal ? {
          struct: STATE.uploadedCrystal.struct, recognition: STATE.uploadedCrystal.recognition,
          dftKind: STATE.uploadedCrystal.dftKind, folderName: STATE.uploadedCrystal.folderName,
          activeMethod: STATE.uploadedCrystal.activeMethod
        } : null,
        spec: buildActiveSpec()
      };
      global.TB_PLOTS.downloadBlob(JSON.stringify(payload, null, 2), `tb_${STATE.modelId}.json`, "application/json");
      notify("💾 Exported Tight-Binding model JSON.", "success");
    });

    document.getElementById("tb-btn-export-w90")?.addEventListener("click", () => {
      if (!STATE.compiled) return;
      const hr = global.TB_MODELS.generateWannier90HR(getActiveModelTitle(), STATE.compiled);
      global.TB_PLOTS.downloadBlob(hr, `${STATE.modelId}_hr.dat`, "text/plain;charset=utf-8");
      notify(`📄 Exported standard Wannier90 file (${STATE.modelId}_hr.dat).`, "success");
    });

    document.getElementById("tb-btn-export-win")?.addEventListener("click", () => {
      if (!STATE.compiled) return;
      const hrInfo = global.TB_PHYSICS.analyzeRealSpaceHR(STATE.compiled, STATE.bands?.summary);
      const win = global.TB_MODELS.generateWannier90Win(getActiveModelTitle(), STATE.compiled, STATE.kPath, hrInfo);
      global.TB_PLOTS.downloadBlob(win, `${STATE.modelId}.win`, "text/plain;charset=utf-8");
      notify(`🧾 Exported Wannier90 input (${STATE.modelId}.win) with disentanglement windows & k-path.`, "success");
    });

    document.getElementById("tb-btn-export-py")?.addEventListener("click", () => {
      if (!STATE.compiled) return;
      const py = global.TB_MODELS.generatePythonScript(getActiveModelTitle(), STATE.compiled, STATE.kPath);
      global.TB_PLOTS.downloadBlob(py, `tb_${STATE.modelId}_scipy.py`, "text/x-python;charset=utf-8");
      notify("🐍 Exported reproducible NumPy + SciPy script.", "success");
    });

    document.getElementById("tb-btn-export-pythtb")?.addEventListener("click", () => {
      if (!STATE.compiled) return;
      const py = global.TB_MODELS.generatePythTBScript(getActiveModelTitle(), STATE.compiled, STATE.kPath);
      global.TB_PLOTS.downloadBlob(py, `tb_${STATE.modelId}_pythtb.py`, "text/x-python;charset=utf-8");
      notify("🧩 Exported PythTB script (tb_model + k_path + band solve).", "success");
    });

    document.getElementById("tb-btn-export-tbmodels")?.addEventListener("click", () => {
      if (!STATE.compiled) return;
      const py = global.TB_MODELS.generateTBmodelsScript(getActiveModelTitle(), STATE.compiled, STATE.kPath);
      global.TB_PLOTS.downloadBlob(py, `tb_${STATE.modelId}_tbmodels.py`, "text/x-python;charset=utf-8");
      notify("📐 Exported TBmodels script (tbmodels.Model + Wannier90/Z2Pack ready).", "success");
    });

    document.getElementById("tb-btn-export-chinook")?.addEventListener("click", () => {
      if (!STATE.compiled) return;
      const py = global.TB_MODELS.generateChinookScript(getActiveModelTitle(), STATE.compiled, STATE.kPath);
      global.TB_PLOTS.downloadBlob(py, `tb_${STATE.modelId}_chinook.py`, "text/x-python;charset=utf-8");
      notify("🔭 Exported chinook ARPES & Tight-Binding script.", "success");
    });
  }

  function toggleCrystalLibraryPicker() {
    const bar = document.getElementById("tb-lib-picker-bar");
    if (!bar) return;
    STATE.libPickerOpen = !STATE.libPickerOpen;
    if (!STATE.libPickerOpen) { bar.style.display = "none"; return; }

    const structs = [];
    // 1. Live active VaspAn crystal structure
    if (global.VASPAN_STUDIO?.state?.struct?.atoms?.length) {
      const vs = global.VASPAN_STUDIO.state.struct;
      structs.push({
        id: "vaspan_active",
        name: `⚡ Active VaspAn Structure: ${vs.comment || vs.formula || "VASP"} (${vs.atoms.length} atoms)`,
        structObj: { comment: vs.comment || vs.formula || "VaspAn Crystal", lattice: vs.lattice.map(r => [...r]), atoms: vs.atoms.map(a => ({ el: a.el || a.element, frac: [...a.frac] })) }
      });
    }
    // 2. Live active CastAn crystal structure (exact CASTEP_STUDIO_STATE.structure & active job schema!)
    const csState = global.CASTEP_STUDIO_STATE;
    const cJob = getActiveCastepJob();
    const cStruct = extractCastepStructureObj(csState, cJob);
    if (cStruct && cStruct.atoms.length) {
      structs.push({
        id: "castep_active",
        name: `📊 Active CastAn Structure: ${cStruct.comment || "CASTEP"} (${cStruct.atoms.length} atoms)`,
        structObj: cStruct
      });
    }
    // 3. Site Crystal Structures Library
    if (Array.isArray(global.appData?.structures)) {
      global.appData.structures.forEach((s, i) => {
        if (s && (s.cif || s.poscar || s.content)) structs.push({ id: `app_${i}`, name: `💎 Library: ${s.name || s.formula || `Structure ${i + 1}`}`, raw: s.cif || s.poscar || s.content, fmt: s.cif ? "cif" : "poscar" });
      });
    }
    // 4. Built-in VASP Demo Crystals
    if (Array.isArray(global.VASPAN_DEMOS)) {
      global.VASPAN_DEMOS.forEach((d, i) => {
        if (d.poscar) structs.push({ id: `vasp_${i}`, name: `⚛️ VASP Demo: ${d.title || d.name}`, raw: d.poscar, fmt: "poscar" });
      });
    }
    // 5. Starter Scratch Templates (always available for designing any material from zero!)
    [
      { key: "hex2d", label: "🧪 Scratch Template: 2D Janus MoSSe (Hexagonal)" },
      { key: "square2d", label: "🧪 Scratch Template: 2D Square CuO₂ Layer" },
      { key: "cubic3d", label: "🧪 Scratch Template: 3D Perovskite TiO₃" },
      { key: "chain1d", label: "🧪 Scratch Template: 1D Atomic Chain (C–N)" }
    ].forEach(t => structs.push({ id: `tpl_${t.key}`, name: t.label, structObj: global.TB_MODELS.makeScratchCrystal(t.key) }));

    bar.style.display = "flex";
    bar.innerHTML = `
      <span style="font-size:12px;font-weight:700;color:#334155;">💎 Build Universal Tight-Binding Model for Any Material:</span>
      <select class="castep-input" id="tb-lib-select" style="max-width:340px;">
        ${structs.map((s, i) => `<option value="${i}">${esc(s.name)}</option>`).join("")}
      </select>
      <label style="font-size:11.5px;color:#475569;font-weight:600;">Basis:
        <select id="tb-lib-basis" class="castep-input" style="width:auto;padding:2px 6px;font-size:11.5px;">
          <option value="auto" selected>Auto Harrison (Smart)</option>
          <option value="minimal">Minimal (Fast)</option>
          <option value="sp3">sp³ (4-orb)</option>
          <option value="d5_p">5d + p</option>
          <option value="spd">Full spd</option>
        </select>
      </label>
      <button type="button" class="btn btn-primary btn-sm" id="tb-lib-build-btn">⚡ Build Universal TB</button>
      <button type="button" class="btn btn-outline btn-sm" id="tb-lib-close-btn">✕ Close</button>
    `;
    document.getElementById("tb-lib-close-btn")?.addEventListener("click", () => { STATE.libPickerOpen = false; bar.style.display = "none"; });
    document.getElementById("tb-lib-build-btn")?.addEventListener("click", () => {
      const idx = parseInt(document.getElementById("tb-lib-select").value, 10) || 0;
      const basisMode = document.getElementById("tb-lib-basis").value || "auto";
      const chosen = structs[idx];
      try {
        const parsed = chosen.structObj
          ? chosen.structObj
          : parseStructureText(chosen.fmt === "cif" ? "lib.cif" : "POSCAR", chosen.raw);
        if (!parsed.comment) parsed.comment = chosen.name;
        activateRecognizedCrystal(parsed, {
          dftKind: chosen.id === "castep_active" ? "CastAn" : chosen.id === "vaspan_active" ? "VaspAn" : "Library",
          folderName: parsed.comment,
          basisMode,
          targetTab: "bands"
        });
        STATE.libPickerOpen = false;
        bar.style.display = "none";
      } catch (err) {
        notify(`Crystal build failed: ${err.message}`, "error");
      }
    });
  }

  function getActiveModelTitle() {
    if (STATE.modelId === "custom_crystal" && STATE.customModel) return STATE.customModel.name;
    const uc = STATE.uploadedCrystal;
    if (uc?.recognition?.formulaFull) {
      if (STATE.modelId === "tmd_hetero_bilayer") {
        const sc = uc.recognition.supercellFactor > 1 ? ` (${uc.recognition.supercellFold[0]}×${uc.recognition.supercellFold[1]} Folded)` : "";
        return `${uc.recognition.formulaFull} — vdW Bilayer TNN${sc}`;
      }
      if (STATE.modelId === "tmd_3band") return `${uc.recognition.formulaFull} — 3-Band d + SOC${STATE.params.useTnn ? " (TNN)" : ""}`;
      if (STATE.modelId === "mosi2n4_2d") return `${uc.recognition.formulaFull} — Septuple-Layer MA₂Z₄ 2NN d+SOC+Rashba`;
      if (STATE.modelId === "perovskite_3d") return `${uc.recognition.formulaFull} — 14-Band Cubic Perovskite (d + O-2p)`;
      if (STATE.modelId === "graphene_pz") return `${uc.recognition.formulaFull} — Honeycomb pz TB`;
      if (STATE.modelId === "silicon_sp3s") return `${uc.recognition.formulaFull} — 10-Band sp³s* TB`;
    }
    return global.TB_MODELS.getModelById(STATE.modelId).name;
  }

  // ---- Sidebar Renderers ----
  function renderModelList() {
    const host = document.getElementById("tb-model-list");
    if (!host) return;
    const M = global.TB_MODELS;
    const q = STATE.searchQuery;
    const groups = new Map();
    M.MODELS.forEach(m => {
      const hay = `${m.name} ${m.shortName} ${m.category} ${m.formula} ${m.description}`.toLowerCase();
      if (q && !hay.includes(q)) return;
      if (!groups.has(m.category)) groups.set(m.category, []);
      groups.get(m.category).push(m);
    });

    let html = "";
    if (STATE.customModel) {
      html += `<div class="tb-sb-group-hdr">💎 Custom Imported Crystal</div>
        <div class="vaspan-run-card ${STATE.modelId === "custom_crystal" ? "active" : ""}" data-mid="custom_crystal">
          <div class="vaspan-run-title" style="display:flex;justify-content:space-between;gap:6px;">
            <span>${esc(STATE.customModel.name)}</span><span class="tb-dim-pill">${STATE.customModel.dim}D SK</span>
          </div>
          <div class="vaspan-run-meta"><span>${STATE.customModel.spec.sites.length} sites · ${STATE.customModel.spec.hoppings.length} bonds</span></div>
        </div>`;
    }
    groups.forEach((arr, cat) => {
      html += `<div class="tb-sb-group-hdr">✨ ${esc(cat)}</div>`;
      arr.forEach(m => {
        html += `<div class="vaspan-run-card ${STATE.modelId === m.id ? "active" : ""}" data-mid="${esc(m.id)}">
          <div class="vaspan-run-title" style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
            <span>${fmtMathHtml(m.shortName)}</span><span class="tb-dim-pill">${m.dim}D</span>
          </div>
          <div class="vaspan-run-meta" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;display:block;">${fmtMathHtml(m.formula)}</div>
        </div>`;
      });
    });
    if (!html) html = `<div style="padding:10px;font-size:12px;color:#64748b;">No matching models.</div>`;
    host.innerHTML = html;

    host.querySelectorAll(".vaspan-run-card").forEach(card => {
      card.addEventListener("click", () => {
        const mid = card.dataset.mid;
        if (mid === "custom_crystal" && STATE.customModel) {
          selectModel("custom_crystal", STATE.customModel);
        } else {
          if (STATE.uploadedCrystal) {
            STATE.uploadedCrystal = null;
            renderRecognizedBanner();
          }
          selectModel(mid);
        }
      });
    });
    const actEl = host.querySelector(".vaspan-run-card.active");
    const scroller = host.parentElement;
    if (actEl && scroller) {
      scroller.scrollTop = Math.max(0, actEl.offsetTop - scroller.offsetTop - scroller.clientHeight * 0.4);
    }
  }

  function renderSidebarDynamic() {
    renderModelList();
    const M = global.TB_MODELS;
    const presetHost = document.getElementById("tb-preset-pills");
    const paramHost = document.getElementById("tb-param-list");
    const refCard = document.getElementById("tb-ref-card");

    const chkSpin = document.getElementById("tb-chk-spinful");
    if (chkSpin) chkSpin.checked = Boolean(STATE.pert.spinful);
    const selScale = document.getElementById("tb-sel-scaling");
    if (selScale && STATE.pert.scalingLaw) selScale.value = STATE.pert.scalingLaw;
    const selGauge = document.getElementById("tb-sel-gauge");
    if (selGauge && STATE.pert.gauge) selGauge.value = STATE.pert.gauge;
    const setSl = (rId, vId, val, txt) => {
      const r = document.getElementById(rId), v = document.getElementById(vId);
      if (r) r.value = String(val);
      if (v) v.textContent = txt;
    };
    setSl("tb-rng-exx", "tb-val-exx", STATE.pert.strain.exx, `${STATE.pert.strain.exx.toFixed(1)}%`);
    setSl("tb-rng-eyy", "tb-val-eyy", STATE.pert.strain.eyy, `${STATE.pert.strain.eyy.toFixed(1)}%`);
    setSl("tb-rng-exy", "tb-val-exy", STATE.pert.strain.exy, `${STATE.pert.strain.exy.toFixed(1)}%`);
    setSl("tb-rng-soc", "tb-val-soc", STATE.pert.lambdaSoc, STATE.pert.lambdaSoc.toFixed(2));
    setSl("tb-rng-rashba", "tb-val-rashba", STATE.pert.rashba, STATE.pert.rashba.toFixed(2));
    setSl("tb-rng-mz", "tb-val-mz", STATE.pert.magZ, STATE.pert.magZ.toFixed(2));
    setSl("tb-rng-ez", "tb-val-ez", STATE.pert.efieldZ, STATE.pert.efieldZ.toFixed(2));
    setSl("tb-rng-bz", "tb-val-bz", STATE.pert.bzTesla, String(STATE.pert.bzTesla));
    const chkAfm = document.getElementById("tb-chk-afm");
    if (chkAfm) chkAfm.checked = Boolean(STATE.pert.afm);

    if (STATE.modelId === "custom_crystal" && STATE.customModel) {
      const cm = STATE.customModel;
      presetHost.innerHTML = "";
      if (cm.kind === "wannier90") {
        paramHost.innerHTML = `
          <div style="font-size:11.5px;color:#334155;line-height:1.5;">
            <div><strong>Wannier90 Hamiltonian</strong></div>
            <div>Orbitals: <code>num_wann = ${cm.numWann}</code> · <code>nrpts = ${cm.nrpts}</code></div>
            <div>Terms kept: <code>${cm.spec.hoppings.length}</code> · Gauge: <code>Lattice exp(i k·R)</code></div>
          </div>
        `;
        refCard.innerHTML = `<div class="tb-ref-box"><div class="tb-formula-line">Wannier90 Ab-Initio TB</div><div style="font-size:11px;color:#475569;">${esc(cm.header || cm.name)}</div></div>`;
        return;
      }

      const basisOpts = ["s", "pz", "p", "sp3", "d3", "d5", "spd"];
      const speciesControls = (cm.speciesList || []).map(sp => {
        const curB = cm.speciesBasis?.[sp] || "p";
        const curShift = Number(cm.onsiteShift?.[sp]) || 0;
        return `
          <div class="tb-param-row" style="padding-top:4px;border-top:1px dashed #e7ded4;">
            <div class="tb-param-top">
              <span><strong>${esc(sp)}</strong> basis &amp; Δε (eV)</span>
              <span class="tb-param-val" id="tb-cust-shv-${esc(sp)}">${curShift >= 0 ? "+" : ""}${curShift.toFixed(2)}</span>
            </div>
            <div style="display:flex;gap:6px;align-items:center;">
              <select class="castep-input tb-cust-sp-basis" data-sp="${esc(sp)}" style="width:72px;padding:2px 4px;font-size:11px;">
                ${basisOpts.map(b => `<option value="${b}" ${curB === b ? "selected" : ""}>${b}</option>`).join("")}
              </select>
              <input type="range" class="tb-range tb-cust-sp-shift" data-sp="${esc(sp)}" min="-4.0" max="4.0" step="0.05" value="${curShift}" />
            </div>
          </div>
        `;
      }).join("");

      const curShell = cm.shellMode || "1nn";
      const curOv = Number(cm.overlapStrength) || 0;
      const shInfo = cm.recognition?.shellInfo;
      const shellHint = shInfo ? `1NN=${shInfo.r1NN}Å · 2NN=${shInfo.r2NN}Å · 3NN=${shInfo.r3NN}Å` : "Auto-detected shells";

      paramHost.innerHTML = `
        <div class="tb-param-row">
          <div class="tb-param-top"><span>Global Basis Preset</span></div>
          <select class="castep-input" id="tb-cust-bmode" style="font-size:11.5px;">
            <option value="auto" ${cm.basisMode === "auto" ? "selected" : ""}>Auto Harrison (Smart)</option>
            <option value="minimal" ${cm.basisMode === "minimal" ? "selected" : ""}>Minimal (Fast)</option>
            <option value="sp3" ${cm.basisMode === "sp3" ? "selected" : ""}>sp³ (4-orbital)</option>
            <option value="d5_p" ${cm.basisMode === "d5_p" ? "selected" : ""}>5d (TM) + p</option>
            <option value="spd" ${cm.basisMode === "spd" ? "selected" : ""}>Full spd</option>
          </select>
        </div>
        <div class="tb-param-row">
          <div class="tb-param-top">
            <span>Neighbor Shells</span>
            <span class="tb-param-val" style="font-size:10px;color:#64748b;" title="${esc(shellHint)}">${curShell.toUpperCase()}</span>
          </div>
          <div class="tb-shell-bar" id="tb-cust-shells">
            <button type="button" class="tb-shell-btn ${curShell === "1nn" ? "active" : ""}" data-shell="1nn" title="First-nearest neighbors (${shInfo ? shInfo.r1NN + " Å" : "covalent"})">1NN</button>
            <button type="button" class="tb-shell-btn ${curShell === "2nn" ? "active" : ""}" data-shell="2nn" title="1NN + 2NN damped shell (${shInfo ? shInfo.r2NN + " Å" : "medium-range"})">1NN+2NN</button>
            <button type="button" class="tb-shell-btn ${curShell === "3nn" ? "active" : ""}" data-shell="3nn" title="1NN + 2NN + 3NN extended shell (${shInfo ? shInfo.r3NN + " Å" : "long-range"})">1NN–3NN</button>
          </div>
        </div>
        <div class="tb-param-row">
          <div class="tb-param-top"><span>Neighbor cutoff radius (Å)</span><span class="tb-param-val" id="tb-cust-cut-val">${STATE.customCutoff.toFixed(2)} Å</span></div>
          <input type="range" class="tb-range" id="tb-cust-cut-rng" min="1.3" max="7.2" step="0.1" value="${STATE.customCutoff}" />
        </div>
        <div class="tb-param-row">
          <div class="tb-param-top"><span>Harrison SK Hopping Scale (×)</span><span class="tb-param-val" id="tb-cust-sk-val">${(cm.skScale || 1.0).toFixed(2)}×</span></div>
          <input type="range" class="tb-range" id="tb-cust-sk-rng" min="0.4" max="2.0" step="0.02" value="${cm.skScale || 1.0}" />
        </div>
        <div class="tb-param-row">
          <div class="tb-param-top">
            <span>DFTB Overlap S(k)</span>
            <span class="tb-param-val" id="tb-cust-ov-val">${curOv > 1e-4 ? `${curOv.toFixed(2)} (Non-Orth)` : "0.00 (Orth)"}</span>
          </div>
          <input type="range" class="tb-range" id="tb-cust-ov-rng" min="0.00" max="0.30" step="0.02" value="${curOv}" title="Enable generalized eigenvalue solver H(k)c = E S(k)c with Wolfsberg–Helmholz non-orthogonal overlap" />
        </div>
        ${speciesControls}
      `;

      const rebuildCustom = (overrideOpts = {}, refreshSb = false) => {
        if (!cm.struct) return;
        const nextShell = overrideOpts.shellMode || cm.shellMode || "1nn";
        const nextCutoff = overrideOpts.useAutoShellCut ? null : STATE.customCutoff;
        const rebuilt = M.buildCustomModelFromStructure(cm.struct, {
          cutoff: nextCutoff,
          shellMode: nextShell,
          overlapStrength: cm.overlapStrength || 0,
          basisMode: cm.basisMode,
          speciesBasis: overrideOpts.clearSpeciesBasis ? {} : cm.speciesBasis,
          onsiteShift: cm.onsiteShift,
          skScale: cm.skScale,
          channelScales: cm.channelScales,
          tbMethod: cm.tbMethod,
          recognition: cm.recognition
        });
        STATE.customModel = rebuilt;
        STATE.customCutoff = rebuilt.cutoff;
        if (refreshSb) renderSidebarDynamic();
        scheduleSolve({ includeAll: STATE.activeSubTab === "surf_dos" });
        if (STATE.activeSubTab === "builder") renderBuilderTables();
      };

      document.getElementById("tb-cust-bmode")?.addEventListener("change", (e) => {
        cm.basisMode = e.target.value;
        rebuildCustom({ clearSpeciesBasis: true }, true);
      });
      paramHost.querySelectorAll(".tb-shell-btn").forEach(btn => {
        btn.addEventListener("click", () => {
          cm.shellMode = btn.dataset.shell || "1nn";
          rebuildCustom({ shellMode: cm.shellMode, useAutoShellCut: true }, true);
        });
      });
      document.getElementById("tb-cust-cut-rng")?.addEventListener("input", (e) => {
        STATE.customCutoff = parseFloat(e.target.value);
        cm.shellMode = "custom";
        document.getElementById("tb-cust-cut-val").textContent = `${STATE.customCutoff.toFixed(2)} Å`;
        rebuildCustom();
      });
      document.getElementById("tb-cust-sk-rng")?.addEventListener("input", (e) => {
        cm.skScale = parseFloat(e.target.value);
        document.getElementById("tb-cust-sk-val").textContent = `${cm.skScale.toFixed(2)}×`;
        rebuildCustom();
      });
      document.getElementById("tb-cust-ov-rng")?.addEventListener("input", (e) => {
        cm.overlapStrength = parseFloat(e.target.value) || 0;
        const lbl = document.getElementById("tb-cust-ov-val");
        if (lbl) lbl.textContent = cm.overlapStrength > 1e-4 ? `${cm.overlapStrength.toFixed(2)} (Non-Orth)` : "0.00 (Orth)";
        rebuildCustom();
      });
      paramHost.querySelectorAll(".tb-cust-sp-basis").forEach(sel => {
        sel.addEventListener("change", () => {
          cm.speciesBasis[sel.dataset.sp] = sel.value;
          rebuildCustom();
        });
      });
      paramHost.querySelectorAll(".tb-cust-sp-shift").forEach(rng => {
        rng.addEventListener("input", () => {
          const sp = rng.dataset.sp, v = parseFloat(rng.value);
          cm.onsiteShift[sp] = v;
          const lbl = document.getElementById(`tb-cust-shv-${sp}`);
          if (lbl) lbl.textContent = `${v >= 0 ? "+" : ""}${v.toFixed(2)}`;
          rebuildCustom();
        });
      });
      refCard.innerHTML = `<div class="tb-ref-box"><div class="tb-formula-line">Universal Harrison Slater–Koster${curOv > 1e-4 ? " + S(k)" : ""}</div><div>${esc(cm.name)} · ${cm.spec.sites.length} atoms · ${cm.spec.hoppings.length} neighbor bonds (${cm.dim}D · ${curShell.toUpperCase()})</div><div style="font-size:10.5px;color:#64748b;margin-top:4px;">${esc(shellHint)} · Fit to DFT bands in Tab 7.</div></div>`;
      return;
    }

    const model = M.getModelById(STATE.modelId);
    let presetHtml = "";
    if (model.id === "tmd_3band") {
      Object.entries(M.TMD_PRESETS).forEach(([k, v]) => {
        const act = (STATE.params.material || "MoS2") === k;
        presetHtml += `<button type="button" class="vaspan-preset-btn ${act ? "active" : ""}" style="padding:4px 8px;width:auto;" data-tmd="${k}">${esc(v.label.split(" ")[0])}</button>`;
      });
    } else if (model.id === "tmd_hetero_bilayer" && Array.isArray(model.subVariants)) {
      model.subVariants.forEach(sv => {
        const act = (STATE.params.heteroPair || "MoSe2_WS2") === sv.id;
        const lblHtml = esc(sv.id.replace("_", "/")).replace(/(\d+)/g, "<sub>$1</sub>");
        presetHtml += `<button type="button" class="vaspan-preset-btn ${act ? "active" : ""}" style="padding:4px 7px;width:auto;" data-hetero="${esc(sv.id)}" title="${esc(sv.label)}">${lblHtml}</button>`;
      });
    } else if (model.id === "mosi2n4_2d" && M.MA2Z4_PRESETS) {
      Object.entries(M.MA2Z4_PRESETS).forEach(([k, v]) => {
        const act = (STATE.params.material || "MoSi2N4") === k;
        const formulaHtml = esc(k).replace(/(\d+)/g, "<sub>$1</sub>");
        presetHtml += `<button type="button" class="vaspan-preset-btn ${act ? "active" : ""}" style="padding:4px 7px;width:auto;" data-ma2z4="${k}" title="${esc(v.label)}">${formulaHtml}</button>`;
      });
    } else if (model.id === "perovskite_3d" && M.PEROVSKITE_PRESETS) {
      Object.entries(M.PEROVSKITE_PRESETS).forEach(([k, v]) => {
        const act = (STATE.params.oxide || "SrTiO3") === k;
        presetHtml += `<button type="button" class="vaspan-preset-btn ${act ? "active" : ""}" style="padding:4px 8px;width:auto;" data-perov="${k}">${fmtMathHtml(v.label.split(" ")[0])}</button>`;
      });
    } else if (model.id === "silicon_sp3s") {
      const curZb = STATE.params.crystal || "Si";
      presetHtml = `
        <button type="button" class="vaspan-preset-btn ${curZb === "Si" ? "active" : ""}" style="padding:4px 8px;width:auto;" data-zb="Si">Bulk Si</button>
        <button type="button" class="vaspan-preset-btn ${curZb === "GaAs" ? "active" : ""}" style="padding:4px 8px;width:auto;" data-zb="GaAs">Bulk GaAs</button>
      `;
    } else if (model.id === "kagome_lieb") {
      const curKl = STATE.params.latticeType || "kagome";
      presetHtml = `
        <button type="button" class="vaspan-preset-btn ${curKl === "kagome" ? "active" : ""}" style="padding:4px 8px;width:auto;" data-kl="kagome">Kagome</button>
        <button type="button" class="vaspan-preset-btn ${curKl === "lieb" ? "active" : ""}" style="padding:4px 8px;width:auto;" data-kl="lieb">Lieb</button>
      `;
    }
    presetHost.innerHTML = presetHtml;

    presetHost.querySelectorAll("[data-tmd]").forEach(btn => {
      btn.addEventListener("click", () => {
        const key = btn.dataset.tmd;
        const pr = M.TMD_PRESETS[key] || {};
        STATE.params = { material: key, lambdaSoc: pr.lambdaSoc || 0.073, deltaC: pr.deltaC ?? 0, rashba: 0, magZ: 0, tScale: 1.0 };
        renderSidebarDynamic();
        scheduleSolve({ immediate: true });
      });
    });
    presetHost.querySelectorAll("[data-hetero]").forEach(btn => {
      btn.addEventListener("click", () => {
        const key = btn.dataset.hetero;
        const parts = key.split("_");
        STATE.params.heteroPair = key;
        STATE.params.layer1 = parts[0];
        STATE.params.layer2 = parts[1];
        renderSidebarDynamic();
        scheduleSolve({ immediate: true });
      });
    });
    presetHost.querySelectorAll("[data-ma2z4]").forEach(btn => {
      btn.addEventListener("click", () => {
        const key = btn.dataset.ma2z4;
        const pr = M.MA2Z4_PRESETS[key] || {};
        STATE.params = { material: key, lambdaSoc: pr.lambdaSoc ?? 0.065, deltaC: pr.deltaC ?? 0, rashba: pr.rashba ?? 0, magZ: 0, tScale: 1.0 };
        renderSidebarDynamic();
        scheduleSolve({ immediate: true });
      });
    });
    presetHost.querySelectorAll("[data-perov]").forEach(btn => {
      btn.addEventListener("click", () => {
        const key = btn.dataset.perov;
        const pr = M.PEROVSKITE_PRESETS[key] || {};
        STATE.params = { oxide: key, Vpd_s: pr.Vpd_s ?? -2.2, Vpd_p: pr.Vpd_p ?? 1.15, dq: Number(((pr.eEg ?? 2.15) - (pr.eT2g ?? 0.6)).toFixed(2)) };
        renderSidebarDynamic();
        scheduleSolve({ immediate: true, includeAll: true });
      });
    });
    presetHost.querySelectorAll("[data-zb]").forEach(btn => {
      btn.addEventListener("click", () => {
        STATE.params.crystal = btn.dataset.zb;
        renderSidebarDynamic();
        scheduleSolve({ immediate: true, includeAll: true });
      });
    });
    presetHost.querySelectorAll("[data-kl]").forEach(btn => {
      btn.addEventListener("click", () => {
        STATE.params.latticeType = btn.dataset.kl;
        STATE.kPath = (btn.dataset.kl === "lieb" ? M.KPATHS.rect2d : M.KPATHS.hex2d_valley).map(p => ({ label: p.label, k: [...p.k] }));
        renderSidebarDynamic();
        scheduleSolve({ immediate: true, includeAll: true });
      });
    });

    paramHost.innerHTML = model.params.filter(p => p.type !== "select").map(p => {
      const val = STATE.params[p.key] ?? p.val;
      const dec = p.step < 0.01 ? 3 : p.step < 0.1 ? 2 : 1;
      return `
        <div class="tb-param-row">
          <div class="tb-param-top">
            <span>${fmtMathHtml(p.label)}</span>
            <span class="tb-param-val" id="tb-pval-${esc(p.key)}">${Number(val).toFixed(dec)}</span>
          </div>
          <input type="range" class="tb-range" data-pkey="${esc(p.key)}" data-dec="${dec}" min="${p.min}" max="${p.max}" step="${p.step}" value="${val}" />
        </div>
      `;
    }).join("");

    paramHost.querySelectorAll("input[data-pkey]").forEach(inp => {
      inp.addEventListener("input", () => {
        const k = inp.dataset.pkey, dec = parseInt(inp.dataset.dec, 10) || 2, v = parseFloat(inp.value);
        STATE.params[k] = v;
        const lbl = document.getElementById(`tb-pval-${k}`);
        if (lbl) lbl.textContent = v.toFixed(dec);
        if (STATE.fitResult) { STATE.fitResult.fittedBands = null; STATE.fitResult.fittedOnRefKs = null; }
        scheduleSolve({ includeAll: STATE.activeSubTab === "surf_dos" });
      });
    });

    refCard.innerHTML = `
      <div class="tb-ref-box">
        ${renderLatexFormulaHtml(model)}
        <div style="margin:6px 0 4px;">${fmtMathHtml(model.description)}</div>
        <div style="font-size:10.8px;color:#64748b;"><strong>Ref:</strong> ${fmtMathHtml(model.reference)}</div>
      </div>
    `;
  }

  // ---- 4 CastAn/VaspAn-Matched KPI Telemetry Cards ----
  function renderKpis() {
    const host = document.getElementById("tb-kpi-grid");
    if (!host) return;
    const comp = STATE.compiled, b = STATE.bands, d = STATE.dos, sm = b?.summary;

    const basisBadge = document.getElementById("tb-basis-badge");
    if (basisBadge && comp) {
      basisBadge.textContent = comp.foldFactor > 1
        ? `${comp.N}×${comp.N} (${comp.supercellFold[0]}×${comp.supercellFold[1]}→${comp.Nfold})`
        : `${comp.N}×${comp.N} ${comp.spinful ? "Spinful" : "Spinless"}`;
    }

    const gapText = !sm ? "—"
      : sm.gap < 0.005 ? "0.000 eV (Dirac / Metallic)"
      : `${fmt(sm.gap, 3)} eV (${sm.isDirect ? "Direct" : "Indirect"})`;
    const bwText = sm ? `Total span ${fmt(sm.totalSpan, 3)} eV · Band 1 BW ${fmt(sm.bandwidth0, 3)} eV` : "—";

    let svMain = "—", svSub = "Click any band curve for m<sup>*</sup>/m<sub>0</sub>";
    if (sm) {
      if (sm.spinSplitK != null && sm.spinSplitK > 1e-4) {
        svMain = `ΔE<sub>SO</sub>(K) = ${(sm.spinSplitK * 1000).toFixed(1)} meV`;
        svSub = `⟨S<sub>z</sub>⟩(K)=${fmt(sm.spinSzK, 2)} · ⟨S<sub>z</sub>⟩(K')=${fmt(sm.spinSzKp, 2)}`;
      } else if (sm.cbmMass != null || sm.vbmMass != null) {
        svMain = `m<sub>e</sub><sup>*</sup>=${sm.cbmMass != null ? fmt(sm.cbmMass, 2) : "—"} · m<sub>h</sub><sup>*</sup>=${sm.vbmMass != null ? fmt(Math.abs(sm.vbmMass), 2) : "—"} m<sub>0</sub>`;
        svSub = "Parabolic band-edge mass fit";
      } else {
        svMain = `E<sub>F</sub> = ${d ? fmt(d.eFermi, 3) + " eV" : "—"}`;
        svSub = `${b.orbNames.map(fmtOrbHtml).join(", ")} orbital basis`;
      }
    }

    host.innerHTML = `
      <div class="castep-kpi-card">
        <div class="castep-kpi-label">🕸️ Active Tight-Binding Model</div>
        <div class="castep-kpi-val">${STATE.modelId === "custom_crystal" ? esc(getActiveModelTitle()) : fmtMathHtml(getActiveModelTitle())}</div>
        <div class="castep-kpi-sub">${comp ? `${comp.dim}D · ${comp.N}×${comp.N} ${comp.spinful ? "Spinful" : "Spinless"} · ${comp.hasOverlap ? "Non-orthogonal S(k)" : "Orthogonal"}` : "Compiling..."}</div>
      </div>
      <div class="castep-kpi-card">
        <div class="castep-kpi-label">⚡ Band Gap &amp; Bandwidth</div>
        <div class="castep-kpi-val">${esc(gapText)}</div>
        <div class="castep-kpi-sub">${esc(bwText)}</div>
      </div>
      <div class="castep-kpi-card">
        <div class="castep-kpi-label">🧲 Spin-Valley &amp; Effective Mass</div>
        <div class="castep-kpi-val">${svMain}</div>
        <div class="castep-kpi-sub">${svSub}</div>
      </div>
      <div class="castep-kpi-card">
        <div class="castep-kpi-label">🚀 Web Worker Telemetry</div>
        <div class="castep-kpi-val" style="color:${STATE.lastError ? "#b91c1c" : "#0f766e"};">${STATE.lastError ? "Solver Notice" : `${STATE.lastElapsedMs.toFixed(1)} ms (${STATE.solverMode})`}</div>
        <div class="castep-kpi-sub">${STATE.lastError ? esc(STATE.lastError) : (b ? `${b.nk} k-points · ${comp?.M || 0} real-space terms` : "Ready")}</div>
      </div>
    `;
  }

  // ---- Render Active Stage Pane (All 7 Tabs Live!) ----
  function renderSubTabStage() {
    const stage = document.getElementById("tb-stage-body");
    if (!stage) return;
    if (STATE.activeSubTab === "builder") renderBuilderTab(stage);
    else if (STATE.activeSubTab === "bands") renderBandsTab(stage);
    else if (STATE.activeSubTab === "surf_dos") renderSurfDosTab(stage);
    else if (STATE.activeSubTab === "topology") renderTopologyTab(stage);
    else if (STATE.activeSubTab === "ribbon") renderRibbonTab(stage);
    else if (STATE.activeSubTab === "optics") renderOpticsTab(stage);
    else if (STATE.activeSubTab === "fit") renderFitTab(stage);
  }

  // ---- TAB 1: Model & Lattice Builder ----
  function getUniqueInspectPresets() {
    const seen = new Set();
    const out = [];
    STATE.kPath.forEach(pt => {
      const key = `${pt.label}_${pt.k.map(v => Number(v).toFixed(3)).join(",")}`;
      if (!seen.has(key)) { seen.add(key); out.push(pt); }
    });
    return out;
  }

  function syncHkPresetSelectFromCoords() {
    const sel = document.getElementById("tb-hk-preset");
    if (!sel) return;
    const presets = getUniqueInspectPresets();
    const idx = presets.findIndex(pt =>
      Math.hypot(pt.k[0] - STATE.inspectKFrac[0], pt.k[1] - STATE.inspectKFrac[1], pt.k[2] - STATE.inspectKFrac[2]) < 1.5e-3
    );
    sel.value = idx >= 0 ? String(idx) : "custom";
    document.querySelectorAll(".tb-hk-chip").forEach(btn => {
      btn.classList.toggle("active", idx >= 0 && Number(btn.dataset.pidx) === idx);
    });
  }

  function renderBuilderTab(stage) {
    const presets = getUniqueInspectPresets();
    const selIdx = presets.findIndex(pt =>
      Math.hypot(pt.k[0] - STATE.inspectKFrac[0], pt.k[1] - STATE.inspectKFrac[1], pt.k[2] - STATE.inspectKFrac[2]) < 1.5e-3
    );
    const kTickOptions =
      presets.map((pt, i) => `<option value="${i}" ${i === selIdx ? "selected" : ""}>${esc(pt.label)} (${pt.k.map(v => fmt(v, 2)).join(", ")})</option>`).join("") +
      `<option value="custom" ${selIdx < 0 ? "selected" : ""}>Custom k-point</option>`;
    const quickChips = presets.map((pt, i) =>
      `<button type="button" class="castep-preset-chip tb-hk-chip ${i === selIdx ? "active" : ""}" data-pidx="${i}" title="Inspect H(k) at ${esc(pt.label)} (${pt.k.map(v => fmt(v, 3)).join(", ")})">${esc(pt.label)}</button>`
    ).join("");

    const latCard = buildPlotCard(
      "tb-canvas-lattice",
      STATE.latView.mode === "bz" ? "1st BZ & k-Path" : "3D Lattice & Bonds",
      "tb-canvas tb-canvas-sm",
      `<div style="display:flex;gap:5px;margin-bottom:6px;flex-wrap:wrap;align-items:center;">
        <button type="button" class="vaspan-subtab-btn ${STATE.latView.mode === "real" ? "active" : ""}" id="tb-lat-mode-real">Lattice &amp; Bonds</button>
        <button type="button" class="vaspan-subtab-btn ${STATE.latView.mode === "bz" ? "active" : ""}" id="tb-lat-mode-bz">1st Brillouin Zone</button>
        <span class="tb-mono" id="tb-lat-metrics" style="margin-left:auto;font-size:11px;color:#64748b;"></span>
      </div>`,
      `<div class="tb-readout-strip"><span>${STATE.latView.mode === "bz" ? "<strong>Click BZ</strong> to evaluate H(k) • Drag Box-Zoom • Ctrl+Wheel Zoom • Right-click Copy" : "Drag to orbit 3D • Shift+Drag Pan • Scroll / ＋－ Zoom • Right-click Copy HD"}</span></div>`
    );

    stage.innerHTML = `
      <div class="vaspan-plot-grid-2">
        ${latCard}
        <div class="vaspan-plot-card">
          <div class="vp-card-bar">
            <span class="vp-card-title">Live H(k) Matrix Inspector</span>
            <div class="vp-card-tools">
              <select class="castep-input" id="tb-hk-preset" style="width:auto;padding:2px 6px;font-size:11.5px;">${kTickOptions}</select>
            </div>
          </div>
          <div style="display:flex;gap:5px;align-items:center;margin:4px 0 6px;flex-wrap:wrap;">
            <span style="font-size:11.5px;font-weight:700;color:#475569;">Fractional k =</span>
            <input type="text" inputmode="decimal" id="tb-hk-k1" class="castep-input-sm tb-mono" style="width:76px;" value="${fmt(STATE.inspectKFrac[0], 4)}" title="Fractional k₁ (accepts decimals like 0.3333 or fractions like 1/3)" />
            <input type="text" inputmode="decimal" id="tb-hk-k2" class="castep-input-sm tb-mono" style="width:76px;" value="${fmt(STATE.inspectKFrac[1], 4)}" title="Fractional k₂ (accepts decimals or fractions like -1/3)" />
            <input type="text" inputmode="decimal" id="tb-hk-k3" class="castep-input-sm tb-mono" style="width:68px;" value="${fmt(STATE.inspectKFrac[2], 4)}" title="Fractional k₃ (accepts decimals or fractions)" />
            <button type="button" class="btn btn-primary btn-sm" style="padding:3px 9px;font-size:11.5px;" id="tb-hk-eval">Evaluate H(k)</button>
          </div>
          <div style="display:flex;gap:4px;align-items:center;margin-bottom:7px;flex-wrap:wrap;">
            <span style="font-size:10.8px;font-weight:700;color:#64748b;">Quick k-point:</span>
            ${quickChips}
            <span style="font-size:10.5px;color:#64748b;margin-left:auto;">Supports decimals &amp; fractions (e.g. <code>1/3</code>)</span>
          </div>
          <div class="tb-matrix-scroll" id="tb-hk-matrix-box"></div>
          <div class="tb-readout-strip" id="tb-hk-eigs-box" style="flex-direction:column;align-items:flex-start;gap:3px;"></div>
        </div>
      </div>
      <div class="vaspan-plot-grid-2" style="padding-top:0;">
        <div class="vaspan-plot-card">
          <div class="vp-card-bar">
            <span class="vp-card-title">Atomic Sites &amp; Orbital Basis (eV)</span>
            <div class="vp-card-tools">
              ${STATE.modelId === "custom_crystal" && STATE.customModel?.struct
                ? `<button type="button" class="vp-mini-btn" id="tb-site-add-btn" title="Add an atom to custom crystal">＋ Atom</button>
                   <button type="button" class="vp-mini-btn vp-mini-accent" id="tb-site-apply-btn" title="Rebuild Harrison SK Hamiltonian from edited atoms">✓ Apply</button>`
                : `<button type="button" class="vp-mini-btn vp-mini-accent" id="tb-convert-custom-btn" title="Convert active model into an editable Universal SK crystal (add/substitute any element)">🧪 Customize Crystal</button>`}
            </div>
          </div>
          <div class="tb-table-scroll" id="tb-sites-table-box" data-keep-table-vscroll="1"></div>
        </div>
        <div class="vaspan-plot-card">
          <div class="vp-card-bar"><span class="vp-card-title">Compiled Real-Space Hopping Channels (Å, eV)</span></div>
          <div class="tb-table-scroll" id="tb-hops-table-box" data-keep-table-vscroll="1"></div>
        </div>
      </div>
      <div style="padding:0 12px 12px;">
        <div class="vaspan-plot-card" id="tb-hr-diag-box"></div>
      </div>
    `;

    document.getElementById("tb-lat-mode-real")?.addEventListener("click", () => {
      STATE.latView.mode = "real";
      renderBuilderTab(stage);
      drawLatticeCanvas();
    });
    document.getElementById("tb-lat-mode-bz")?.addEventListener("click", () => {
      STATE.latView.mode = "bz";
      renderBuilderTab(stage);
      drawLatticeCanvas();
    });

    const applyPresetIndex = (idx) => {
      const pt = presets[idx];
      if (!pt) return;
      STATE.inspectKFrac = [...pt.k];
      document.getElementById("tb-hk-k1").value = fmt(pt.k[0], 4);
      document.getElementById("tb-hk-k2").value = fmt(pt.k[1], 4);
      document.getElementById("tb-hk-k3").value = fmt(pt.k[2], 4);
      syncHkPresetSelectFromCoords();
      solveInspectMatrixOnly();
    };

    document.getElementById("tb-hk-preset")?.addEventListener("change", (e) => {
      if (e.target.value === "custom") return;
      applyPresetIndex(parseInt(e.target.value, 10) || 0);
    });
    stage.querySelectorAll(".tb-hk-chip").forEach(btn => {
      btn.addEventListener("click", () => applyPresetIndex(parseInt(btn.dataset.pidx, 10) || 0));
    });

    let hkInputTimer = null;
    const evalFromInputs = (normalizeText = false) => {
      const k1 = parseKCoord(document.getElementById("tb-hk-k1")?.value);
      const k2 = parseKCoord(document.getElementById("tb-hk-k2")?.value);
      const k3 = parseKCoord(document.getElementById("tb-hk-k3")?.value);
      STATE.inspectKFrac = [k1, k2, k3];
      if (normalizeText) {
        document.getElementById("tb-hk-k1").value = fmt(k1, 4);
        document.getElementById("tb-hk-k2").value = fmt(k2, 4);
        document.getElementById("tb-hk-k3").value = fmt(k3, 4);
      }
      syncHkPresetSelectFromCoords();
      solveInspectMatrixOnly();
    };

    ["tb-hk-k1", "tb-hk-k2", "tb-hk-k3"].forEach(id => {
      const inp = document.getElementById(id);
      if (!inp) return;
      inp.addEventListener("input", () => {
        if (hkInputTimer) clearTimeout(hkInputTimer);
        hkInputTimer = setTimeout(() => evalFromInputs(false), 90);
      });
      inp.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter") { ev.preventDefault(); evalFromInputs(true); }
      });
    });
    document.getElementById("tb-hk-eval")?.addEventListener("click", () => evalFromInputs(true));

    document.getElementById("tb-convert-custom-btn")?.addEventListener("click", () => {
      if (!STATE.compiled) return;
      const struct = {
        comment: `${getActiveModelTitle()} (Editable)`,
        lattice: STATE.compiled.A.map(v => [...v]),
        atoms: STATE.compiled.sites.map(s => ({ el: s.species, frac: [...s.frac] }))
      };
      const smartCut = global.TB_MODELS.guessSmartCutoff(struct);
      STATE.customCutoff = smartCut;
      const built = global.TB_MODELS.buildCustomModelFromStructure(struct, { cutoff: smartCut, basisMode: "auto" });
      selectModel("custom_crystal", built);
      notify("🧪 Converted to Editable Universal SK Crystal — modify elements, coordinates, orbitals or cutoff freely!", "success");
    });

    // Ensure H(k) reflects current inspectKFrac immediately on entering Tab 1
    solveInspectMatrixOnly();
    drawLatticeCanvas();
    renderBuilderTables();
  }

  function pickBZPointCart(kx, ky) {
    if (!STATE.compiled) return;
    // Convert Cartesian (kx, ky, 0) -> Fractional k_f = k_cart . a_i / (2*pi)
    const A = STATE.compiled.A;
    const twoPi = 2 * Math.PI;
    const f1 = (kx * A[0][0] + ky * A[0][1]) / twoPi;
    const f2 = STATE.compiled.dim >= 2 ? (kx * A[1][0] + ky * A[1][1]) / twoPi : 0;
    STATE.inspectKFrac = [f1, f2, 0];
    const i1 = document.getElementById("tb-hk-k1");
    const i2 = document.getElementById("tb-hk-k2");
    const i3 = document.getElementById("tb-hk-k3");
    if (i1) i1.value = fmt(f1, 4);
    if (i2) i2.value = fmt(f2, 4);
    if (i3) i3.value = fmt(0, 4);
    syncHkPresetSelectFromCoords();
    solveInspectMatrixOnly();
  }

  function drawLatticeCanvas() {
    if (!STATE.compiled || !document.getElementById("tb-canvas-lattice")) return;
    global.TB_PLOTS.renderLattice3D("tb-canvas-lattice", STATE.compiled, STATE.latView, {
      kPath: STATE.kPath,
      inspectKFrac: STATE.inspectKFrac,
      onPickBZPoint: pickBZPointCart
    });
    const met = document.getElementById("tb-lat-metrics");
    if (met) {
      const P = global.TB_PHYSICS;
      met.textContent = `|a₁|=${fmt(P.vNorm(STATE.compiled.A[0]), 2)} Å, |a₂|=${fmt(P.vNorm(STATE.compiled.A[1]), 2)} Å`;
    }
  }

  function renderHkMatrixTable() {
    const box = document.getElementById("tb-hk-matrix-box");
    const eigsBox = document.getElementById("tb-hk-eigs-box");
    if (!box || !STATE.hk) return;
    const hk = STATE.hk, N = hk.N;
    const fmtC = (re, im) => {
      const aRe = Math.abs(re) < 1e-4 ? 0 : re, aIm = Math.abs(im) < 1e-4 ? 0 : im;
      if (aRe === 0 && aIm === 0) return "0";
      if (aIm === 0) return aRe.toFixed(3);
      if (aRe === 0) return `${aIm >= 0 ? "" : "−"}${Math.abs(aIm).toFixed(3)}i`;
      return `${aRe.toFixed(2)}${aIm >= 0 ? "+" : "−"}${Math.abs(aIm).toFixed(2)}i`;
    };
    let html = `<table class="tb-matrix-table"><thead><tr><th>H(k)</th>${hk.labels.map(l => `<th>${fmtMathHtml(l)}</th>`).join("")}</tr></thead><tbody>`;
    for (let i = 0; i < N; i++) {
      html += `<tr><th>${fmtMathHtml(hk.labels[i])}</th>`;
      for (let j = 0; j < N; j++) {
        const re = hk.Hre[i * N + j], im = hk.Him[i * N + j];
        html += `<td class="${Math.hypot(re, im) > 1e-4 ? "tb-mat-nz" : ""}">${fmtC(re, im)}</td>`;
      }
      html += `</tr>`;
    }
    html += `</tbody></table>`;
    box.innerHTML = html;
    if (eigsBox) {
      const kfStr = (hk.kf || STATE.inspectKFrac).map(v => Number(v).toFixed(4)).join(", ");
      const kcStr = (hk.kc || [0, 0, 0]).map(v => Number(v).toFixed(3)).join(", ");
      eigsBox.innerHTML = `
        <div style="font-size:11px;color:#475569;"><strong>Evaluated at k<sub>frac</sub></strong> = <span class="tb-mono">(${kfStr})</span> &nbsp;·&nbsp; <strong>k<sub>cart</sub></strong> = <span class="tb-mono">(${kcStr}) Å<sup>−1</sup></span></div>
        <div><strong>Eigenvalues E<sub>n</sub>(k) (eV):</strong> <span class="tb-mono">${hk.evals.map(v => v.toFixed(4)).join(",  ")}</span></div>
      `;
    }
  }

  function renderBuilderTables() {
    const sBox = document.getElementById("tb-sites-table-box");
    const hBox = document.getElementById("tb-hops-table-box");
    if (!sBox || !hBox || !STATE.compiled) return;
    const comp = STATE.compiled;
    const isEditable = STATE.modelId === "custom_crystal" && Boolean(STATE.customModel?.struct);

    if (isEditable) {
      const atoms = STATE.customModel.struct.atoms;
      let sHtml = `<table class="vaspan-data-table tb-kpath-table"><thead><tr><th>#</th><th>El</th><th>x</th><th>y</th><th>z</th><th>Orbitals &amp; ε₀</th><th>Del</th></tr></thead><tbody>`;
      atoms.forEach((at, i) => {
        const orbs = comp.orbitals.filter(o => o.siteIdx === i);
        sHtml += `<tr data-atom-row="${i}">
          <td>${i + 1}</td>
          <td><input type="text" class="castep-input-sm tb-mono tb-at-el" value="${esc(at.el)}" style="width:42px;text-align:center;" /></td>
          <td><input type="text" class="castep-input-sm tb-mono tb-at-x" value="${fmt(at.frac[0], 3)}" style="width:54px;" /></td>
          <td><input type="text" class="castep-input-sm tb-mono tb-at-y" value="${fmt(at.frac[1], 3)}" style="width:54px;" /></td>
          <td><input type="text" class="castep-input-sm tb-mono tb-at-z" value="${fmt(at.frac[2], 3)}" style="width:54px;" /></td>
          <td class="tb-mono" style="font-size:10.5px;">${orbs.map(o => `${fmtOrbHtml(o.orb)}:${o.onsite.toFixed(1)}`).join(", ")}</td>
          <td style="text-align:center;"><button type="button" class="vp-mini-btn tb-at-del" data-idx="${i}" ${atoms.length <= 1 ? "disabled" : ""}>✕</button></td>
        </tr>`;
      });
      sBox.innerHTML = sHtml + `</tbody></table>`;

      const commitEditedAtoms = () => {
        const nextAtoms = [];
        sBox.querySelectorAll("tr[data-atom-row]").forEach(tr => {
          const el = (tr.querySelector(".tb-at-el")?.value || "X").replace(/[^A-Za-z]/g, "").slice(0, 2) || "C";
          const x = parseKCoord(tr.querySelector(".tb-at-x")?.value);
          const y = parseKCoord(tr.querySelector(".tb-at-y")?.value);
          const z = parseKCoord(tr.querySelector(".tb-at-z")?.value);
          nextAtoms.push({ el: el[0].toUpperCase() + el.slice(1).toLowerCase(), frac: [x, y, z] });
        });
        if (!nextAtoms.length) return;
        const cm = STATE.customModel;
        cm.struct = { ...cm.struct, atoms: nextAtoms };
        const rebuilt = global.TB_MODELS.buildCustomModelFromStructure(cm.struct, {
          cutoff: STATE.customCutoff, basisMode: cm.basisMode, speciesBasis: cm.speciesBasis, onsiteShift: cm.onsiteShift, skScale: cm.skScale
        });
        STATE.customModel = rebuilt;
        renderSidebarDynamic();
        scheduleSolve({ immediate: true, includeAll: true });
        renderBuilderTables();
        notify(`✓ Updated custom crystal (${nextAtoms.length} atoms, ${rebuilt.spec.hoppings.length} neighbor bonds).`, "success");
      };

      const addBtn = document.getElementById("tb-site-add-btn");
      if (addBtn) addBtn.onclick = () => {
        const cm = STATE.customModel;
        const last = cm.struct.atoms[cm.struct.atoms.length - 1] || { el: "C", frac: [0, 0, 0.5] };
        cm.struct.atoms.push({ el: last.el, frac: [(last.frac[0] + 0.333) % 1, (last.frac[1] + 0.333) % 1, last.frac[2]] });
        const rebuilt = global.TB_MODELS.buildCustomModelFromStructure(cm.struct, {
          cutoff: STATE.customCutoff, basisMode: cm.basisMode, speciesBasis: cm.speciesBasis, onsiteShift: cm.onsiteShift, skScale: cm.skScale
        });
        STATE.customModel = rebuilt;
        renderSidebarDynamic();
        scheduleSolve({ immediate: true, includeAll: true });
        renderBuilderTables();
      };
      const appBtn = document.getElementById("tb-site-apply-btn");
      if (appBtn) appBtn.onclick = commitEditedAtoms;
      sBox.querySelectorAll(".tb-at-del").forEach(btn => {
        btn.addEventListener("click", () => {
          const idx = parseInt(btn.dataset.idx, 10);
          const cm = STATE.customModel;
          if (cm.struct.atoms.length <= 1) return;
          cm.struct.atoms.splice(idx, 1);
          STATE.customModel = global.TB_MODELS.buildCustomModelFromStructure(cm.struct, {
            cutoff: STATE.customCutoff, basisMode: cm.basisMode, speciesBasis: cm.speciesBasis, onsiteShift: cm.onsiteShift, skScale: cm.skScale
          });
          renderSidebarDynamic();
          scheduleSolve({ immediate: true, includeAll: true });
          renderBuilderTables();
        });
      });
    } else {
      let sHtml = `<table class="vaspan-data-table"><thead><tr><th>#</th><th>Site / Species</th><th>Fractional (x, y, z)</th><th>Orbitals &amp; ε₀ (eV)</th></tr></thead><tbody>`;
      comp.sites.forEach((s, i) => {
        const orbs = comp.orbitals.filter(o => o.siteIdx === i);
        sHtml += `<tr><td>${i + 1}</td><td><strong>${esc(s.label)}</strong> (${esc(s.species)})</td><td class="tb-mono">(${s.frac.map(v => v.toFixed(3)).join(", ")})</td><td class="tb-mono">${orbs.map(o => `${fmtOrbHtml(o.orb)}:${o.onsite.toFixed(2)}`).join(", ")}</td></tr>`;
      });
      sBox.innerHTML = sHtml + `</tbody></table>`;
    }

    const rows = [];
    for (let i = 0; i < comp.M && rows.length < 40; i++) {
      const d = Math.hypot(comp.tDx[i], comp.tDy[i], comp.tDz[i]), mag = Math.hypot(comp.tRe[i], comp.tIm[i]);
      if (d < 1e-4 || mag < 1e-5 || comp.tA[i] >= comp.nOrb || comp.tB[i] >= comp.nOrb) continue;
      const oa = comp.orbitals[comp.tA[i]], ob = comp.orbitals[comp.tB[i]];
      rows.push({
        pair: `${esc(oa.sublattice)}:${fmtOrbHtml(oa.orb)} → ${esc(ob.sublattice)}:${fmtOrbHtml(ob.orb)}`, d: d.toFixed(3),
        t: `${comp.tRe[i].toFixed(3)}${Math.abs(comp.tIm[i]) > 1e-4 ? (comp.tIm[i] >= 0 ? "+" : "−") + Math.abs(comp.tIm[i]).toFixed(3) + "i" : ""}`
      });
    }
    hBox.innerHTML = `<table class="vaspan-data-table"><thead><tr><th>Hopping Channel</th><th>|d| (Å)</th><th>t<sub>ab</sub> (eV)</th></tr></thead><tbody>` +
      (rows.length ? rows.map(r => `<tr><td class="tb-mono">${r.pair}</td><td class="tb-mono">${r.d}</td><td class="tb-mono">${r.t}</td></tr>`).join("") : `<tr><td colspan="3">No inter-site hoppings.</td></tr>`) +
      `</tbody></table>`;

    renderRealSpaceHRCard();
  }

  function renderRealSpaceHRCard() {
    const box = document.getElementById("tb-hr-diag-box");
    if (!box || !STATE.compiled) return;
    const hr = global.TB_PHYSICS.analyzeRealSpaceHR(STATE.compiled, STATE.bands?.summary);
    const isW90 = STATE.modelId === "custom_crystal" && STATE.customModel?.kind === "wannier90";
    const locCls = String(hr.localizationQuality || "").startsWith("Excellent") ? "pass"
      : (String(hr.localizationQuality || "").startsWith("Good") ? "warn" : "fail");
    const locShort = String(hr.localizationQuality || "").split(" (")[0] || "—";
    const maxMag = Math.max(1e-6, ...hr.decayShells.map(s => s.maxAbs || 0));
    const decayBarsHtml = hr.decayShells.slice(0, 7).map(sh => {
      const pct = Math.max(4, Math.min(100, ((sh.maxAbs || 0) / maxMag) * 100));
      return `
        <div class="tb-hr-decay-row">
          <span class="tb-mono" style="width:58px;color:#475569;">${Number(sh.rAng || 0).toFixed(2)} Å</span>
          <div class="tb-hr-decay-track"><div class="tb-hr-decay-fill" style="width:${pct.toFixed(1)}%;"></div></div>
          <span class="tb-mono" style="width:68px;text-align:right;font-weight:700;color:#0f172a;">${Number(sh.maxAbs || 0).toFixed(3)} eV</span>
        </div>
      `;
    }).join("");

    box.innerHTML = `
      <div class="vp-card-bar">
        <span class="vp-card-title">🧲 Real-Space H(R) Diagnostics, Wannier90 Symmetrizer &amp; Ecosystem Export</span>
        <div class="vp-card-tools">
          ${isW90 ? `<button type="button" class="vp-mini-btn vp-mini-accent" id="tb-hr-sym-btn" title="Enforce H(R) = H†(-R) Hermiticity & prune numerical noise below 1e-4 eV">⚖️ Symmetrize H(R)</button>` : ""}
          <button type="button" class="vp-mini-btn" id="tb-hr-win-btn" title="Export Wannier90 .win input file with auto-detected disentanglement windows">🧾 .win</button>
          <button type="button" class="vp-mini-btn" id="tb-hr-dat-btn" title="Export Wannier90 *_hr.dat real-space Hamiltonian">📄 _hr.dat</button>
          <button type="button" class="vp-mini-btn" id="tb-hr-pythtb-btn" title="Export PythTB script">🧩 PythTB</button>
          <button type="button" class="vp-mini-btn" id="tb-hr-tbmodels-btn" title="Export TBmodels script">📐 TBmodels</button>
          <button type="button" class="vp-mini-btn" id="tb-hr-chinook-btn" title="Export chinook ARPES/TB script">🔭 chinook</button>
        </div>
      </div>
      <div class="tb-hr-grid">
        <div class="tb-hr-metrics">
          <div class="tb-hr-stat"><span>R-Vectors</span><strong>${hr.nR}</strong></div>
          <div class="tb-hr-stat"><span>Localization</span><span class="tb-val-pill tb-val-${locCls}" title="${esc(hr.localizationQuality)}">${esc(locShort)}</span></div>
          <div class="tb-hr-stat"><span>Hermiticity |H−H†|</span><strong class="tb-mono">${hr.hermiticityErr.toExponential(1)}</strong></div>
          <div class="tb-hr-stat"><span>Max Im/Re</span><strong class="tb-mono">${hr.maxImagRatio.toFixed(3)}</strong></div>
          <div class="tb-hr-stat"><span>Basis Solver</span><strong>${STATE.compiled.hasOverlap ? "Generalized Hc=ESc" : "Orthogonal Hc=Ec"}</strong></div>
          <div class="tb-hr-stat"><span>Gauge</span><strong>${STATE.compiled.gauge === "atomic" ? "Atomic (r+τ)" : "Lattice (R)"}</strong></div>
          <div class="tb-hr-win-box">
            <strong>Auto Wannier90 Windows:</strong>
            <code>dis_win = [${hr.suggestedWindows.dis_win_min}, ${hr.suggestedWindows.dis_win_max}] eV</code> ·
            <code>dis_froz_win = [${hr.suggestedWindows.dis_froz_min}, ${hr.suggestedWindows.dis_froz_max}] eV</code>
          </div>
        </div>
        <div class="tb-hr-decay-list">
          <div style="font-size:11px;font-weight:700;color:#475569;margin-bottom:4px;">Real-Space Exponential Decay max|H<sub>mn</sub>(R)| vs |R| (Fourier Wiggle Check)</div>
          ${decayBarsHtml || `<div style="font-size:11.5px;color:#64748b;">On-site only (R = 0).</div>`}
        </div>
      </div>
    `;

    document.getElementById("tb-hr-sym-btn")?.addEventListener("click", () => {
      if (!isW90 || !STATE.customModel?.spec?.hoppings) return;
      const before = STATE.customModel.spec.hoppings.length;
      const symHops = global.TB_PHYSICS.symmetrizeWannierHoppings(STATE.customModel.spec.hoppings, { hermitian: true, timeReversalReal: false, cutoffEv: 1e-4 });
      STATE.customModel.spec.hoppings = symHops;
      scheduleSolve({ immediate: true, includeAll: true });
      renderBuilderTables();
      notify(`⚖️ Symmetrized Wannier90 H(R): enforced H(R)=H†(-R) (${before} → ${symHops.length} terms).`, "success");
    });
    document.getElementById("tb-hr-win-btn")?.addEventListener("click", () => document.getElementById("tb-btn-export-win")?.click());
    document.getElementById("tb-hr-dat-btn")?.addEventListener("click", () => document.getElementById("tb-btn-export-w90")?.click());
    document.getElementById("tb-hr-pythtb-btn")?.addEventListener("click", () => document.getElementById("tb-btn-export-pythtb")?.click());
    document.getElementById("tb-hr-tbmodels-btn")?.addEventListener("click", () => document.getElementById("tb-btn-export-tbmodels")?.click());
    document.getElementById("tb-hr-chinook-btn")?.addEventListener("click", () => document.getElementById("tb-btn-export-chinook")?.click());
  }

  // ---- TAB 2: Band Structure, Fat-Bands & Effective Mass ----
  function renderKPathEditorBody() {
    const box = document.getElementById("tb-kpath-editor");
    if (!box) return;
    box.style.display = STATE.kPathEditorOpen ? "block" : "none";
    if (!STATE.kPathEditorOpen) return;

    const presets = getCanonicalKPathPresets();
    const curStr = STATE.kPath.map(p => p.label).join("-");
    const presetHtml = presets.map(pr =>
      `<button type="button" class="castep-preset-chip tb-kp-preset-btn ${curStr === pr.path ? "active" : ""}" data-kppath="${esc(pr.path)}">${esc(pr.label)}</button>`
    ).join("");

    const rowsHtml = STATE.kPath.map((pt, idx) => `
      <tr data-kp-row="${idx}">
        <td style="text-align:center;color:#64748b;font-weight:700;">${idx + 1}</td>
        <td><input type="text" class="castep-input-sm tb-mono tb-kp-lbl" value="${esc(pt.label)}" style="width:62px;text-align:center;" /></td>
        <td><input type="text" inputmode="decimal" class="castep-input-sm tb-mono tb-kp-k1" value="${fmt(pt.k[0], 4)}" style="width:76px;" /></td>
        <td><input type="text" inputmode="decimal" class="castep-input-sm tb-mono tb-kp-k2" value="${fmt(pt.k[1], 4)}" style="width:76px;" /></td>
        <td><input type="text" inputmode="decimal" class="castep-input-sm tb-mono tb-kp-k3" value="${fmt(pt.k[2], 4)}" style="width:68px;" /></td>
        <td style="text-align:center;white-space:nowrap;">
          <button type="button" class="vp-mini-btn tb-kp-del" data-idx="${idx}" title="Remove k-point" ${STATE.kPath.length <= 2 ? "disabled" : ""}>✕</button>
        </td>
      </tr>
    `).join("");

    const hexAng = getActiveHexConvention();
    const basisNoteHtml = hexAng === 120
      ? `<span style="font-size:10.8px;font-weight:600;color:#92400e;background:#fffbeb;border:1px solid #f0c987;border-radius:6px;padding:1px 7px;">Hexagonal γ = 120° (CASTEP/VASP): K = (1/3, 1/3, 0) · K' = (−1/3, −1/3, 0) ≡ (2/3, −1/3, 0) · M = (1/2, 0, 0)</span>`
      : (hexAng === 60
        ? `<span style="font-size:10.8px;font-weight:600;color:#92400e;background:#fffbeb;border:1px solid #f0c987;border-radius:6px;padding:1px 7px;">Hexagonal γ = 60°: K = (1/3, −1/3, 0) · K' = (−1/3, 1/3, 0) · M = (1/2, 0, 0)</span>`
        : `<span style="font-size:11px;color:#64748b;">Accepts decimals or exact fractions (e.g. <code>1/3</code>, <code>-1/3</code>, <code>3/8</code>)</span>`);

    box.innerHTML = `
      <div class="tb-kpath-editor-head">
        <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
          <strong style="font-size:12px;color:#0f172a;">✏️ Interactive k-Path Coordinates (Fractional b<sub>1</sub>, b<sub>2</sub>, b<sub>3</sub>)</strong>
          ${basisNoteHtml}
        </div>
        <div style="display:flex;align-items:center;gap:5px;flex-wrap:wrap;">
          <span style="font-size:11px;font-weight:700;color:#64748b;">Presets:</span>
          ${presetHtml}
        </div>
      </div>
      <div class="tb-kpath-editor-table-wrap">
        <table class="vaspan-data-table tb-kpath-table">
          <thead>
            <tr><th style="width:34px;">#</th><th style="width:78px;">Label</th><th>k<sub>1</sub> (b<sub>1</sub>)</th><th>k<sub>2</sub> (b<sub>2</sub>)</th><th>k<sub>3</sub> (b<sub>3</sub>)</th><th style="width:46px;">Del</th></tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
      <div class="tb-kpath-editor-foot">
        <button type="button" class="btn btn-outline btn-sm" id="tb-kp-add-row">＋ Add k-Point</button>
        <button type="button" class="btn btn-outline btn-sm" id="tb-kp-reset-def">↺ Default Path</button>
        <span style="margin-left:auto;font-size:11px;color:#64748b;">Updates Band Structure, 1st BZ path &amp; Live H(k) presets</span>
        <button type="button" class="btn btn-primary btn-sm" id="tb-kp-save-apply">✓ Apply k-Path</button>
      </div>
    `;

    const collectTablePoints = () => {
      const out = [];
      box.querySelectorAll("tr[data-kp-row]").forEach((tr, i) => {
        const lbl = (tr.querySelector(".tb-kp-lbl")?.value || "").trim() || `k${i + 1}`;
        const k1 = parseKCoord(tr.querySelector(".tb-kp-k1")?.value);
        const k2 = parseKCoord(tr.querySelector(".tb-kp-k2")?.value);
        const k3 = parseKCoord(tr.querySelector(".tb-kp-k3")?.value);
        out.push({ label: lbl, k: [k1, k2, k3] });
      });
      return out;
    };

    const commitKPath = (pts, msg) => {
      if (!pts || pts.length < 2) {
        notify("k-path requires at least 2 k-points.", "warning");
        return;
      }
      STATE.kPath = pts;
      STATE.pickedPoint = null;
      const kInp = document.getElementById("tb-kpath-input");
      if (kInp) kInp.value = STATE.kPath.map(p => p.label).join("-");
      global.TB_PLOTS.resetZoom("tb-canvas-bands");
      renderKPathEditorBody();
      scheduleSolve({ immediate: true });
      if (msg) notify(msg, "success");
    };

    box.querySelectorAll(".tb-kp-preset-btn").forEach(btn => {
      btn.addEventListener("click", () => {
        const pts = parseKPathString(btn.dataset.kppath);
        if (pts) commitKPath(pts, `Applied k-path: ${pts.map(p => p.label).join("–")}`);
      });
    });

    box.querySelectorAll(".tb-kp-del").forEach(btn => {
      btn.addEventListener("click", () => {
        const idx = parseInt(btn.dataset.idx, 10);
        const pts = collectTablePoints();
        if (pts.length <= 2) return;
        pts.splice(idx, 1);
        STATE.kPath = pts;
        renderKPathEditorBody();
      });
    });

    document.getElementById("tb-kp-add-row")?.addEventListener("click", () => {
      const pts = collectTablePoints();
      const last = pts[pts.length - 1] || { k: [0, 0, 0] };
      pts.push({ label: `P${pts.length + 1}`, k: [last.k[0] * 0.5, last.k[1] * 0.5, last.k[2] * 0.5] });
      STATE.kPath = pts;
      renderKPathEditorBody();
    });

    document.getElementById("tb-kp-reset-def")?.addEventListener("click", () => {
      const M = global.TB_MODELS;
      let defPath;
      if (STATE.modelId === "custom_crystal" && STATE.customModel) defPath = STATE.customModel.kPath;
      else if (STATE.modelId === "kagome_lieb" && STATE.params.latticeType === "lieb") defPath = M.KPATHS.rect2d;
      else defPath = M.getModelById(STATE.modelId).defaultKPath;
      commitKPath(defPath.map(p => ({ label: p.label, k: [...p.k] })), "↺ Restored canonical high-symmetry k-path.");
    });

    document.getElementById("tb-kp-save-apply")?.addEventListener("click", () => {
      const pts = collectTablePoints();
      commitKPath(pts, `Applied custom k-path (${pts.map(p => p.label).join("–")}).`);
    });

    box.querySelectorAll("input").forEach(inp => {
      inp.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter") {
          ev.preventDefault();
          const pts = collectTablePoints();
          commitKPath(pts, `Applied custom k-path (${pts.map(p => p.label).join("–")}).`);
        }
      });
    });
  }

  function renderBandsTab(stage) {
    const kStr = STATE.kPath.map(p => p.label).join("-");
    const orbOpts = (STATE.bands?.orbNames || []).map(nm => `<option value="${esc(nm)}" ${STATE.selectedOrb === nm ? "selected" : ""}>Orbital: ${esc(nm)}</option>`).join("");

    const bandCard = buildPlotCard(
      "tb-canvas-bands",
      `${getActiveModelTitle()} — Band Structure${STATE.splitDos ? " & DOS" : ""}`,
      "tb-canvas",
      "",
      `<div class="tb-readout-strip" id="tb-band-readout"></div>`
    );

    stage.innerHTML = `
      <!-- Sleek Single-Line Electronic Summary Bar -->
      <div class="tb-metric-inline-bar" id="tb-band-metric-strip"></div>

      <!-- Unified Clean Band & k-Path Control Toolbar -->
      <div class="tb-pane-controls tb-bands-toolbar">
        <div class="tb-ctrl-group">
          <select class="castep-input tb-ctrl-sel" id="tb-band-colormode" title="Band coloring mode">
            <option value="standard" ${STATE.bandColorMode === "standard" ? "selected" : ""}>Standard Bands</option>
            <option value="orbital" ${STATE.bandColorMode === "orbital" ? "selected" : ""}>Orbital Fat-Bands</option>
            <option value="sublattice" ${STATE.bandColorMode === "sublattice" ? "selected" : ""}>Layer / Sublattice</option>
            <option value="orbLz" ${STATE.bandColorMode === "orbLz" ? "selected" : ""}>Orbital ⟨Lz⟩ (Orbitronics)</option>
            <option value="spinZ" ${STATE.bandColorMode === "spinZ" ? "selected" : ""}>Spin ⟨Sz⟩</option>
            <option value="spinX" ${STATE.bandColorMode === "spinX" ? "selected" : ""}>Spin ⟨Sx⟩</option>
            <option value="spinY" ${STATE.bandColorMode === "spinY" ? "selected" : ""}>Spin ⟨Sy⟩</option>
          </select>
          <select class="castep-input tb-ctrl-sel" id="tb-band-orbsel" style="display:${STATE.bandColorMode === "orbital" ? "inline-block" : "none"};">
            <option value="all" ${STATE.selectedOrb === "all" ? "selected" : ""}>All Orbitals</option>
            ${orbOpts}
          </select>
          <label class="castep-chk-lbl tb-ctrl-chk" title="Display side-by-side Density of States">
            <input type="checkbox" id="tb-chk-splitdos" ${STATE.splitDos ? "checked" : ""} />
            DOS
          </label>
        </div>

        <div class="tb-ctrl-group tb-ctrl-kpath-cluster">
          <input type="text" class="castep-input tb-mono tb-kpath-inp" id="tb-kpath-input" value="${esc(kStr)}" title="High-symmetry k-path (e.g. K'-Γ-M-K-Γ, M-K-Γ-K'-M, or Γ->(0.25,0.25,0)->K) — press Enter to apply" />
          <button type="button" class="btn btn-outline btn-sm tb-ctrl-btn" id="tb-kpath-apply">Apply</button>
          <button type="button" class="btn btn-outline btn-sm tb-ctrl-btn ${STATE.kPathEditorOpen ? "active" : ""}" id="tb-kpath-edit-toggle" title="Open interactive table to edit exact fractional k-point coordinates">✏️ k-Points</button>
          <label class="tb-ctrl-pts" title="k-points per segment (16–120)">
            <span>Pts</span>
            <input type="number" id="tb-kpath-nseg" class="castep-input-sm tb-mono" min="16" max="120" step="4" value="${STATE.nPerSeg}" style="width:46px;" />
          </label>
        </div>

        <div class="tb-export-seg" role="group" aria-label="Export band plot">
          <button type="button" class="tb-seg-btn" onclick="TB_PLOTS.exportCanvasPNG('tb-canvas-bands', 'tb_${esc(STATE.modelId)}_bands.png')" title="Download High-DPI PNG">PNG</button>
          <button type="button" class="tb-seg-btn" onclick="TB_PLOTS.exportCanvasSVG('tb-canvas-bands', 'tb_${esc(STATE.modelId)}_bands.svg')" title="Download Vector SVG">SVG</button>
          <button type="button" class="tb-seg-btn" onclick="TB_PLOTS.exportPlotCSV('tb-canvas-bands', 'tb_${esc(STATE.modelId)}_bands.csv')" title="Download Numerical CSV">CSV</button>
        </div>
      </div>

      <!-- Collapsible Interactive k-Path Coordinates Editor -->
      <div id="tb-kpath-editor" class="tb-kpath-editor" style="display:${STATE.kPathEditorOpen ? "block" : "none"};"></div>

      <div class="vaspan-plot-grid-1">
        ${bandCard}
      </div>
    `;

    document.getElementById("tb-band-colormode")?.addEventListener("change", (e) => {
      STATE.bandColorMode = e.target.value;
      const os = document.getElementById("tb-band-orbsel");
      if (os) os.style.display = STATE.bandColorMode === "orbital" ? "inline-block" : "none";
      drawBandCanvas();
    });
    document.getElementById("tb-band-orbsel")?.addEventListener("change", (e) => {
      STATE.selectedOrb = e.target.value;
      drawBandCanvas();
    });
    document.getElementById("tb-chk-splitdos")?.addEventListener("change", (e) => {
      STATE.splitDos = e.target.checked;
      if (STATE.splitDos && !STATE.dos) scheduleSolve({ immediate: true, includeAll: true, keepAux: true });
      else drawBandCanvas();
    });

    const applyKPathFromText = () => {
      const pts = parseKPathString(document.getElementById("tb-kpath-input")?.value);
      if (!pts) { notify("Invalid k-path. Try e.g. K'-Γ-M-K-Γ, -X-Γ-X, or Γ->(0.25,0.25,0)->K.", "warning"); return; }
      STATE.kPath = pts;
      STATE.pickedPoint = null;
      const kInp = document.getElementById("tb-kpath-input");
      if (kInp) kInp.value = STATE.kPath.map(p => p.label).join("-");
      global.TB_PLOTS.resetZoom("tb-canvas-bands");
      if (STATE.kPathEditorOpen) renderKPathEditorBody();
      scheduleSolve({ immediate: true });
      notify(`Applied k-path: ${pts.map(p => p.label).join("–")}`, "success");
    };

    document.getElementById("tb-kpath-apply")?.addEventListener("click", applyKPathFromText);
    document.getElementById("tb-kpath-input")?.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter") { ev.preventDefault(); applyKPathFromText(); }
    });
    document.getElementById("tb-kpath-edit-toggle")?.addEventListener("click", (e) => {
      STATE.kPathEditorOpen = !STATE.kPathEditorOpen;
      e.currentTarget.classList.toggle("active", STATE.kPathEditorOpen);
      renderKPathEditorBody();
    });
    document.getElementById("tb-kpath-nseg")?.addEventListener("change", (e) => {
      const val = Math.max(16, Math.min(120, parseInt(e.target.value, 10) || 52));
      STATE.nPerSeg = val;
      e.target.value = String(val);
      STATE.pickedPoint = null;
      scheduleSolve({ immediate: true });
    });

    if (STATE.kPathEditorOpen) renderKPathEditorBody();
    drawBandCanvas();
  }

  function pickBandPointAt(sClick, eClick) {
    const b = STATE.bands;
    if (!b) return;
    let bestIk = 0, bestS = Infinity;
    for (let ik = 0; ik < b.nk; ik++) {
      const d = Math.abs(b.kDist[ik] - sClick);
      if (d < bestS) { bestS = d; bestIk = ik; }
    }
    let bestBand = 0, bestE = Infinity;
    for (let bi = 0; bi < b.nBands; bi++) {
      const d = Math.abs(b.bands[bi][bestIk] - eClick);
      if (d < bestE) { bestE = d; bestBand = bi; }
    }
    const ik = Math.max(1, Math.min(b.nk - 2, bestIk));
    const ds1 = b.kDist[ik] - b.kDist[ik - 1], ds2 = b.kDist[ik + 1] - b.kDist[ik];
    const e0 = b.bands[bestBand][ik - 1], e1 = b.bands[bestBand][ik], e2 = b.bands[bestBand][ik + 1];
    const dE = (e2 - e0) / Math.max(1e-8, ds1 + ds2);
    const d2E = 2 * ((e2 - e1) / Math.max(1e-8, ds2) - (e1 - e0) / Math.max(1e-8, ds1)) / Math.max(1e-8, ds1 + ds2);
    const mEff = Math.abs(d2E) > 1e-4 ? global.TB_PHYSICS.HBAR_EV_A_OVER_M0 / d2E : null;
    STATE.pickedPoint = {
      band: bestBand, ik, s: b.kDist[ik], E: e1, dE, d2E, mEff,
      vgMs: b.velMag[bestBand][ik],
      sz: b.spinful ? b.spinZ[bestBand][ik] : null,
      lz: (b.hasLz && b.orbLz) ? b.orbLz[bestBand][ik] : null,
      kf: b.ksFrac[ik]
    };
    drawBandCanvas();
  }

  function drawBandCanvas() {
    if (!STATE.bands || !document.getElementById("tb-canvas-bands")) return;
    const sm = STATE.bands.summary;
    const strip = document.getElementById("tb-band-metric-strip");
    if (strip) {
      const gapBadge = sm.gap < 0.005 ? "0.000 eV (Metallic)" : `${fmt(sm.gap, 3)} eV (${sm.isDirect ? "Direct" : "Indirect"})`;
      const mStr = `${sm.cbmMass != null ? fmt(sm.cbmMass, 2) : "—"} / ${sm.vbmMass != null ? fmt(Math.abs(sm.vbmMass), 2) : "—"} m<sub>0</sub>`;
      strip.innerHTML = `
        <span class="tb-mi-item"><span class="tb-mi-lbl">E<sub>g</sub></span><strong class="tb-mono">${gapBadge}</strong></span>
        <span class="tb-mi-sep"></span>
        <span class="tb-mi-item"><span class="tb-mi-lbl">E<sub>F</sub></span><strong class="tb-mono">${STATE.dos ? fmt(STATE.dos.eFermi, 3) + " eV" : "—"}</strong></span>
        <span class="tb-mi-sep"></span>
        <span class="tb-mi-item"><span class="tb-mi-lbl">Window</span><strong class="tb-mono">[${fmt(sm.eMin, 2)}, ${fmt(sm.eMax, 2)}] eV</strong></span>
        <span class="tb-mi-sep"></span>
        <span class="tb-mi-item"><span class="tb-mi-lbl">m<sub>e</sub><sup>*</sup>/m<sub>h</sub><sup>*</sup></span><strong class="tb-mono">${mStr}</strong></span>
        ${sm.spinSplitK != null ? `<span class="tb-mi-sep"></span><span class="tb-mi-item"><span class="tb-mi-lbl">ΔE<sub>SO</sub>(K)</span><strong class="tb-mono">${(sm.spinSplitK * 1000).toFixed(1)} meV</strong></span>` : ""}
        <span class="tb-mi-sep"></span>
        <span class="tb-mi-item"><span class="tb-mi-lbl">BW<sub>1</sub></span><strong class="tb-mono">${fmt(sm.bandwidth0, 3)} eV</strong></span>
      `;
    }

    const os = document.getElementById("tb-band-orbsel");
    if (os && os.options.length !== STATE.bands.orbNames.length + 1) {
      os.innerHTML = `<option value="all">All Orbitals</option>` + STATE.bands.orbNames.map(nm => `<option value="${esc(nm)}">Orbital: ${esc(nm)}</option>`).join("");
      os.value = STATE.selectedOrb;
    }

    global.TB_PLOTS.renderBandPlot("tb-canvas-bands", STATE.bands, STATE.dos, {
      colorMode: STATE.bandColorMode,
      selectedOrb: STATE.selectedOrb,
      splitDos: STATE.splitDos,
      eFermi: STATE.dos?.eFermi,
      title: `${getActiveModelTitle()} — Electronic Band Structure`,
      filename: `TB_${STATE.modelId}_Bands`,
      pickedPoint: STATE.pickedPoint,
      onPickBandPoint: pickBandPointAt
    });

    const rd = document.getElementById("tb-band-readout");
    if (rd) {
      if (STATE.pickedPoint) {
        const p = STATE.pickedPoint;
        rd.innerHTML = `
          <span><strong>Picked Band ${p.band + 1}</strong> at k<sub>frac</sub>=(${p.kf.map(v => v.toFixed(2)).join(", ")})</span>
          <span class="tb-mono">E = ${fmt(p.E, 4)} eV · m<sup>*</sup>/m<sub>0</sub> = <strong>${p.mEff != null ? fmt(p.mEff, 3) : "linear"}</strong> · |v<sub>g</sub>| = ${(p.vgMs / 1e5).toFixed(2)}×10<sup>5</sup> m/s${p.sz != null ? ` · ⟨S<sub>z</sub>⟩ = ${fmt(p.sz, 3)}` : ""}${p.lz != null ? ` · ⟨L<sub>z</sub>⟩ = ${fmt(p.lz, 3)}ħ` : ""}</span>
        `;
      } else {
        rd.innerHTML = `
          <span><strong>Drag Box-Zoom</strong> · Ctrl+Wheel Zoom · Shift+Drag Pan · Double-Click Reset · <strong>Click band</strong> for m<sup>*</sup>/m<sub>0</sub> · <strong>Right-Click</strong> to Copy HD / TSV</span>
          <span class="tb-mono">E<sub>g</sub> = ${fmt(sm.gap, 3)} eV</span>
        `;
      }
    }
  }

  // ---- TAB 3: 2D/3D BZ Dispersion, Fermi Surface & DOS/PDOS ----
  function renderSurfDosTab(stage) {
    const nBands = STATE.compiled?.N || STATE.bands?.nBands || 2;
    const bandOpts = Array.from({ length: nBands }, (_, i) => `<option value="${i}" ${STATE.surfBandIdx === i ? "selected" : ""}>Band ${i + 1}</option>`).join("");
    const maxNe = STATE.dos?.maxElectrons || (STATE.compiled ? (STATE.compiled.spinful ? STATE.compiled.N : 2 * STATE.compiled.N) : 2);
    const curNe = STATE.dosTargetNe != null ? STATE.dosTargetNe : (STATE.dos?.targetNe ?? maxNe / 2);

    const surfTop = `
      <div class="tb-card-slider-row">
        <button type="button" class="vaspan-subtab-btn ${STATE.surfMode === "2d" ? "active" : ""}" id="tb-surf-2d" style="padding:3px 7px;font-size:11px;">2D BZ</button>
        <button type="button" class="vaspan-subtab-btn ${STATE.surfMode === "3d" ? "active" : ""}" id="tb-surf-3d" style="padding:3px 7px;font-size:11px;">3D</button>
        <select class="castep-input" id="tb-surf-band" style="width:auto;padding:2px 5px;font-size:11px;">${bandOpts}</select>
        <label class="castep-chk-lbl" style="font-size:11px;"><input type="checkbox" id="tb-surf-spin" ${STATE.surfShowSpin ? "checked" : ""} /> Spin</label>
        <span style="margin-left:auto;font-size:11px;">E<sub>iso</sub>=<strong class="tb-mono" id="tb-surf-eval">${fmt(STATE.surfContourE ?? 0, 2)}</strong></span>
        <input type="range" class="tb-range" id="tb-surf-erng" style="width:74px;" min="${STATE.surface ? STATE.surface.eMin : -4}" max="${STATE.surface ? STATE.surface.eMax : 4}" step="0.02" value="${STATE.surfContourE ?? 0}" />
      </div>
    `;

    const dosTop = `
      <div class="tb-card-slider-row">
        <select class="castep-input" id="tb-dos-broaden" style="width:auto;padding:2px 6px;font-size:11.5px;">
          <option value="gaussian" ${STATE.dosBroaden === "gaussian" ? "selected" : ""}>Gaussian</option>
          <option value="lorentzian" ${STATE.dosBroaden === "lorentzian" ? "selected" : ""}>Lorentzian</option>
        </select>
        <span>σ=<strong class="tb-mono" id="tb-dos-sig-val">${STATE.dosSigma.toFixed(3)}</strong></span>
        <input type="range" class="tb-range" id="tb-dos-sig-rng" style="width:82px;" min="0.015" max="0.25" step="0.005" value="${STATE.dosSigma}" />
        <span style="margin-left:auto;">N<sub>e</sub>=<strong class="tb-mono" id="tb-dos-ne-val">${Number(curNe).toFixed(1)}/${maxNe}</strong></span>
        <input type="range" class="tb-range" id="tb-dos-ne-rng" style="width:86px;" min="0.1" max="${Math.max(0.5, maxNe - 0.1)}" step="0.1" value="${curNe}" />
      </div>
    `;

    const surfCard = buildPlotCard("tb-canvas-surf", `(a) 2D/3D BZ (Band ${STATE.surfBandIdx + 1})`, "tb-canvas tb-canvas-sq", surfTop, `<div class="tb-readout-strip"><span>White dashed = 1st BZ • Yellow/orange = E<sub>iso</sub> contour • Drag Box-Zoom / Right-click Copy</span></div>`);
    const dosCard = buildPlotCard("tb-canvas-dos", "(b) DOS & Orbital PDOS", "tb-canvas tb-canvas-sq", dosTop, `<div class="tb-readout-strip" id="tb-dos-vhs-strip"></div>`);

    stage.innerHTML = `
      <div class="tb-pane-controls">
        <div class="tb-ctrl-group">
          <span style="font-size:12px;font-weight:700;color:#334155;">🗺️ BZ Dispersion &amp; PDOS</span>
          <label style="display:inline-flex;align-items:center;gap:4px;font-size:11.5px;color:#475569;font-weight:600;">
            BZ Grid:
            <select class="castep-input" id="tb-surf-ngrid" style="width:auto;padding:2px 6px;font-size:11.5px;">
              <option value="28" ${STATE.surfNGrid === 28 ? "selected" : ""}>28×28 (Fast)</option>
              <option value="42" ${STATE.surfNGrid === 42 ? "selected" : ""}>42×42 (Balanced)</option>
              <option value="60" ${STATE.surfNGrid === 60 ? "selected" : ""}>60×60 (Fine)</option>
            </select>
          </label>
          <label style="display:inline-flex;align-items:center;gap:4px;font-size:11.5px;color:#475569;font-weight:600;">
            DOS k-Mesh:
            <select class="castep-input" id="tb-dos-kmesh" style="width:auto;padding:2px 6px;font-size:11.5px;">
              <option value="20" ${STATE.dosMesh === 20 ? "selected" : ""}>20×20</option>
              <option value="34" ${STATE.dosMesh === 34 ? "selected" : ""}>34×34</option>
              <option value="48" ${STATE.dosMesh === 48 ? "selected" : ""}>48×48 (Dense)</option>
            </select>
          </label>
        </div>
        <div class="tb-ctrl-group">
          <button type="button" class="btn btn-teal btn-sm" onclick="TB_PLOTS.copyCanvasPairHD(['tb-canvas-surf','tb-canvas-dos'], 'TB_${esc(STATE.modelId)}_BZ_DOS')">📋 Copy Pair HD</button>
          <button type="button" class="btn btn-outline btn-sm" onclick="TB_PLOTS.resetZoom('tb-canvas-surf'); TB_PLOTS.resetZoom('tb-canvas-dos');">↺ Reset Both Zooms</button>
          <button type="button" class="btn btn-outline btn-sm" onclick="TB_PLOTS.exportCanvasSVG('tb-canvas-dos', 'tb_${esc(STATE.modelId)}_dos.svg')">📐 DOS SVG</button>
          <button type="button" class="btn btn-outline btn-sm" onclick="TB_PLOTS.exportPlotCSV('tb-canvas-dos', 'tb_${esc(STATE.modelId)}_dos.csv')">📄 DOS CSV</button>
        </div>
      </div>

      <div class="vaspan-plot-grid-2">
        ${surfCard}
        ${dosCard}
      </div>
    `;

    document.getElementById("tb-surf-ngrid")?.addEventListener("change", (e) => {
      STATE.surfNGrid = parseInt(e.target.value, 10) || 42;
      scheduleSolve({ immediate: true, includeAll: true, keepAux: true });
    });
    document.getElementById("tb-dos-kmesh")?.addEventListener("change", (e) => {
      STATE.dosMesh = parseInt(e.target.value, 10) || 34;
      scheduleSolve({ immediate: true, includeAll: true, keepAux: true });
    });

    document.getElementById("tb-surf-2d")?.addEventListener("click", () => { STATE.surfMode = "2d"; renderSurfDosTab(stage); });
    document.getElementById("tb-surf-3d")?.addEventListener("click", () => { STATE.surfMode = "3d"; renderSurfDosTab(stage); });
    document.getElementById("tb-surf-band")?.addEventListener("change", (e) => {
      STATE.surfBandIdx = parseInt(e.target.value, 10) || 0;
      scheduleSolve({ immediate: true, includeAll: true, keepAux: true });
    });
    document.getElementById("tb-surf-spin")?.addEventListener("change", (e) => {
      STATE.surfShowSpin = e.target.checked;
      if (STATE.surfShowSpin && STATE.compiled?.spinful) scheduleSolve({ immediate: true, includeAll: true, keepAux: true });
      else drawSurfCanvas();
    });
    document.getElementById("tb-surf-erng")?.addEventListener("input", (e) => {
      STATE.surfContourE = parseFloat(e.target.value);
      document.getElementById("tb-surf-eval").textContent = STATE.surfContourE.toFixed(2);
      drawSurfCanvas();
    });
    document.getElementById("tb-dos-broaden")?.addEventListener("change", (e) => {
      STATE.dosBroaden = e.target.value;
      scheduleSolve({ immediate: true, includeAll: true, keepAux: true });
    });
    document.getElementById("tb-dos-sig-rng")?.addEventListener("input", (e) => {
      STATE.dosSigma = parseFloat(e.target.value);
      document.getElementById("tb-dos-sig-val").textContent = STATE.dosSigma.toFixed(3);
      scheduleSolve({ includeAll: true, keepAux: true });
    });
    document.getElementById("tb-dos-ne-rng")?.addEventListener("input", (e) => {
      STATE.dosTargetNe = parseFloat(e.target.value);
      const curMaxNe = STATE.dos?.maxElectrons || maxNe;
      document.getElementById("tb-dos-ne-val").textContent = `${STATE.dosTargetNe.toFixed(1)}/${curMaxNe}`;
      scheduleSolve({ includeAll: true });
    });

    drawSurfCanvas();
    drawDosCanvas();
  }

  function drawSurfCanvas() {
    if (!STATE.surface || !document.getElementById("tb-canvas-surf")) return;
    const bandSel = document.getElementById("tb-surf-band");
    const nBands = STATE.compiled?.N || STATE.bands?.nBands || Math.max(1, STATE.surface.bandIdx + 1);
    if (bandSel) {
      if (bandSel.options.length !== nBands) {
        bandSel.innerHTML = Array.from({ length: nBands }, (_, i) => `<option value="${i}">Band ${i + 1}</option>`).join("");
      }
      bandSel.value = String(STATE.surface.bandIdx);
    }
    const surfCardTitle = document.getElementById("tb-canvas-surf")?.closest(".vaspan-plot-card")?.querySelector(".vp-card-title");
    if (surfCardTitle) surfCardTitle.textContent = `(a) 2D/3D BZ (Band ${STATE.surface.bandIdx + 1})`;
    const rng = document.getElementById("tb-surf-erng");
    if (rng) {
      rng.min = STATE.surface.eMin.toFixed(3);
      rng.max = STATE.surface.eMax.toFixed(3);
      if (STATE.surfContourE == null || STATE.surfContourE < STATE.surface.eMin || STATE.surfContourE > STATE.surface.eMax) {
        STATE.surfContourE = 0.5 * (STATE.surface.eMin + STATE.surface.eMax);
      }
      rng.value = STATE.surfContourE.toFixed(3);
      const lbl = document.getElementById("tb-surf-eval");
      if (lbl) lbl.textContent = STATE.surfContourE.toFixed(2);
    }
    global.TB_PLOTS.render2DSurface("tb-canvas-surf", STATE.surface, STATE.surfView3D, {
      mode: STATE.surfMode,
      contourEnergy: STATE.surfContourE,
      showContours: STATE.surfShowContours,
      showSpinTexture: STATE.surfShowSpin,
      title: `${STATE.surfMode === "3d" ? "3D Dispersion" : "2D BZ Dispersion"} — Band ${STATE.surface.bandIdx + 1}`
    });
  }

  function drawDosCanvas() {
    if (!STATE.dos || !document.getElementById("tb-canvas-dos")) return;
    const neRng = document.getElementById("tb-dos-ne-rng");
    const neVal = document.getElementById("tb-dos-ne-val");
    const maxNe = STATE.dos.maxElectrons || 2;
    const curNe = STATE.dosTargetNe != null ? Math.min(maxNe - 0.1, STATE.dosTargetNe) : (STATE.dos.targetNe ?? maxNe / 2);
    if (neRng) {
      neRng.max = String(Math.max(0.5, maxNe - 0.1));
      neRng.value = String(curNe);
    }
    if (neVal) neVal.textContent = `${Number(curNe).toFixed(1)}/${maxNe}`;
    global.TB_PLOTS.renderDosPlot("tb-canvas-dos", STATE.dos, {
      showPdos: STATE.dosShowPdos,
      eFermi: STATE.dos.eFermi,
      title: "Density of States (DOS & Orbital PDOS)",
      filename: `TB_${STATE.modelId}_DOS`
    });
    const strip = document.getElementById("tb-dos-vhs-strip");
    if (strip) {
      const peaks = (STATE.dos.vhsPeaks || []).slice(0, 3).map(p => `${p.E.toFixed(2)} eV`).join(", ");
      strip.innerHTML = `<span><strong>E<sub>F</sub> = ${fmt(STATE.dos.eFermi, 3)} eV</strong> (${STATE.dos.totalK} k-pts)</span><span>van Hove peaks: <strong class="tb-mono">${peaks || "—"}</strong></span>`;
    }
  }

  function redrawActiveCanvases() {
    if (STATE.activeSubTab === "builder") {
      drawLatticeCanvas();
      renderHkMatrixTable();
      renderBuilderTables();
    } else if (STATE.activeSubTab === "bands") {
      drawBandCanvas();
    } else if (STATE.activeSubTab === "surf_dos") {
      drawSurfCanvas();
      drawDosCanvas();
    } else if (STATE.activeSubTab === "topology") {
      drawTopologyCanvases();
    } else if (STATE.activeSubTab === "ribbon") {
      drawRibbonCanvases();
    } else if (STATE.activeSubTab === "optics") {
      drawOpticsCanvases();
    } else if (STATE.activeSubTab === "fit") {
      drawFitCanvases();
    }
  }

  // ==========================================================================
  // TAB 4: Topology, Berry Curvature, Wilson Loop Z2, Quantum Metric, BCD & Orbitronics
  // ==========================================================================
  function renderTopologyTab(stage) {
    const N = STATE.compiled?.N || 2;
    const curOcc = STATE.topoOpts.nOcc != null ? Math.min(N - 1, Math.max(1, STATE.topoOpts.nOcc)) : Math.max(1, Math.min(N - 1, STATE.compiled?.defaultFilling || 1));
    STATE.topoOpts.nOcc = curOcc;
    const occOpts = Array.from({ length: Math.max(1, N - 1) }, (_, i) => `<option value="${i + 1}" ${curOcc === i + 1 ? "selected" : ""}>${i + 1} / ${N} bands</option>`).join("");
    const hasSpin = Boolean(STATE.compiled?.spinful);
    const hasLz = Boolean(STATE.compiled?.hasLz);
    if (STATE.topoOpts.mapMode === "spin" && !hasSpin) STATE.topoOpts.mapMode = "berry";
    if (STATE.topoOpts.mapMode === "orbital" && !hasLz) STATE.topoOpts.mapMode = "berry";
    const mm = STATE.topoOpts.mapMode || "berry";
    const rm = STATE.topoOpts.rightMode || "hall";

    const mapTitle = mm === "spin" ? "(a) 2D Spin Berry Ω^{s}(k)"
      : mm === "orbital" ? "(a) 2D Orbital Berry Ω^{L}(k)"
      : mm === "metric" ? "(a) 2D Quantum Metric Tr g(k)"
      : "(a) 2D Berry Curvature Ω(k)";
    const mapFooter = mm === "metric"
      ? `<span>Quantum Metric Tr g(k) ≥ |Ω(k)| · Marzari–Vanderbilt invariant Wannier spread Ω<sub>I</sub> • Drag Box-Zoom • Right-click Copy</span>`
      : mm === "orbital"
        ? `<span>Orbital Berry Ω<sup>L</sup>(k) drives giant intrinsic Orbital Hall Effect σ<sup>OH</sup><sub>xy</sub> even without SOC • Drag Box-Zoom</span>`
        : `<span>Red = +Ω(k) · Blue = −Ω(k) · Dashed = 1st BZ • Drag Box-Zoom • Right-click Copy HD / TSV</span>`;

    const mapCard = buildPlotCard(
      "tb-canvas-berry-map",
      mapTitle,
      "tb-canvas tb-canvas-sq",
      `<div class="tb-card-slider-row" style="gap:4px;">
        <button type="button" class="vaspan-subtab-btn ${mm === "berry" ? "active" : ""}" id="tb-topo-mm-berry" style="padding:2px 6px;font-size:10.8px;" title="Charge Berry Curvature Ω(k)">Ω(k)</button>
        ${hasSpin ? `<button type="button" class="vaspan-subtab-btn ${mm === "spin" ? "active" : ""}" id="tb-topo-mm-spin" style="padding:2px 6px;font-size:10.8px;" title="Spin Berry Curvature Ω^s(k)">Ω<sup>s</sup></button>` : ""}
        ${hasLz ? `<button type="button" class="vaspan-subtab-btn ${mm === "orbital" ? "active" : ""}" id="tb-topo-mm-orb" style="padding:2px 6px;font-size:10.8px;" title="Orbital Berry Curvature Ω^L(k) (Orbitronics)">Ω<sup>L</sup></button>` : ""}
        <button type="button" class="vaspan-subtab-btn ${mm === "metric" ? "active" : ""}" id="tb-topo-mm-metric" style="padding:2px 6px;font-size:10.8px;" title="Fubini–Study Quantum Metric Tr g(k)">Tr g</button>
        <label class="castep-chk-lbl" style="font-size:10.8px;margin-left:4px;"><input type="checkbox" id="tb-topo-asinh" ${STATE.topoOpts.asinhScale ? "checked" : ""} /> Asinh</label>
        <span id="tb-topo-status" style="margin-left:auto;font-size:10.8px;color:#0f766e;font-weight:600;"></span>
      </div>`,
      `<div class="tb-readout-strip">${mapFooter}</div>`
    );

    const rightTitle = rm === "wilson" ? "(b) Wilson Loop WCC & Z_{2}"
      : rm === "bcd" ? "(b) Berry Curvature Dipole D(E_{F})"
      : rm === "path" ? "(b) 1D Berry Ω(k) Path"
      : "(b) Charge / Spin / Orbital Hall";
    const rightFooter = rm === "wilson"
      ? `<span>Non-Abelian Wilson Loop WCC (Soluyanov–Vanderbilt Z<sub>2</sub> invariant, valid even with Rashba S<sub>z</sub>-breaking!)</span>`
      : rm === "bcd"
        ? `<span>Berry Curvature Dipole D<sub>αz</sub>(E<sub>F</sub>) = ∫ f(E) ∂<sub>α</sub>Ω d²k/(2π)² — Nonlinear Hall Effect under strain / broken C<sub>3</sub></span>`
        : rm === "path"
          ? `<span>Kubo analytical velocity + orbital current Ω(k), Ω<sup>s</sup>(k), Ω<sup>L</sup>(k) along active k-path</span>`
          : `<span>Intrinsic Charge Hall σ<sub>xy</sub> (e²/h), Spin Hall σ<sub>xy</sub><sup>s</sup> (e/4π) &amp; Orbital Hall σ<sub>xy</sub><sup>OH</sup> (e/2π)</span>`;

    const hallCard = buildPlotCard(
      "tb-canvas-hall",
      rightTitle,
      "tb-canvas tb-canvas-sq",
      `<div class="tb-card-slider-row" style="gap:4px;">
        <button type="button" class="vaspan-subtab-btn ${rm === "hall" ? "active" : ""}" id="tb-topo-mode-hall" style="padding:2px 6px;font-size:10.8px;">Hall / OHE</button>
        <button type="button" class="vaspan-subtab-btn ${rm === "wilson" ? "active" : ""}" id="tb-topo-mode-wilson" style="padding:2px 6px;font-size:10.8px;">Wilson Z<sub>2</sub></button>
        <button type="button" class="vaspan-subtab-btn ${rm === "bcd" ? "active" : ""}" id="tb-topo-mode-bcd" style="padding:2px 6px;font-size:10.8px;">BCD</button>
        <button type="button" class="vaspan-subtab-btn ${rm === "path" ? "active" : ""}" id="tb-topo-mode-path" style="padding:2px 6px;font-size:10.8px;">1D Path</button>
        <span id="tb-topo-chern-bands" class="tb-mono" style="margin-left:auto;font-size:10.5px;color:#475569;"></span>
      </div>`,
      `<div class="tb-readout-strip" id="tb-topo-readout">${rightFooter}</div>`
    );

    stage.innerHTML = `
      <div class="vaspan-metric-strip" id="tb-topo-metric-strip"></div>
      <div class="tb-pane-controls">
        <div class="tb-ctrl-group">
          <label style="display:inline-flex;align-items:center;gap:4px;font-size:11.5px;font-weight:600;color:#475569;">
            Occupied N<sub>occ</sub>:
            <select class="castep-input" id="tb-topo-nocc" style="width:auto;padding:2px 6px;font-size:11.5px;">${occOpts}</select>
          </label>
          <label style="display:inline-flex;align-items:center;gap:4px;font-size:11.5px;font-weight:600;color:#475569;">
            FHS Grid:
            <select class="castep-input" id="tb-topo-nk" style="width:auto;padding:2px 6px;font-size:11.5px;">
              <option value="16" ${STATE.topoOpts.nk === 16 ? "selected" : ""}>16×16 (Fast)</option>
              <option value="24" ${STATE.topoOpts.nk === 24 ? "selected" : ""}>24×24 (Balanced)</option>
              <option value="36" ${STATE.topoOpts.nk === 36 ? "selected" : ""}>36×36 (High)</option>
            </select>
          </label>
          <label style="display:inline-flex;align-items:center;gap:4px;font-size:11.5px;font-weight:600;color:#475569;">
            η (eV):
            <input type="number" id="tb-topo-eta" class="castep-input-sm tb-mono" min="0.002" max="0.1" step="0.005" value="${STATE.topoOpts.eta}" style="width:68px;" />
          </label>
          <button type="button" class="btn btn-primary btn-sm" id="tb-topo-recompute">↻ Compute</button>
        </div>
        <div class="tb-ctrl-group">
          <button type="button" class="btn btn-teal btn-sm" onclick="TB_PLOTS.copyCanvasPairHD(['tb-canvas-berry-map','tb-canvas-hall'], 'TB_${esc(STATE.modelId)}_Topology')">📋 Copy Pair HD</button>
          <button type="button" class="btn btn-outline btn-sm" onclick="TB_PLOTS.resetZoom('tb-canvas-berry-map'); TB_PLOTS.resetZoom('tb-canvas-hall');">↺ Reset Both Zooms</button>
        </div>
      </div>
      <div class="vaspan-plot-grid-2">
        ${mapCard}
        ${hallCard}
      </div>
      ${buildAuxProgressBannerHtml("topo", STATE.topoBusy)}
    `;

    document.getElementById("tb-topo-prog-stop")?.addEventListener("click", () => cancelAuxJob("topology"));
    document.getElementById("tb-topo-nocc")?.addEventListener("change", e => { STATE.topoOpts.nOcc = parseInt(e.target.value, 10) || 1; solveTopology(); });
    document.getElementById("tb-topo-nk")?.addEventListener("change", e => { STATE.topoOpts.nk = parseInt(e.target.value, 10) || 24; solveTopology(); });
    document.getElementById("tb-topo-eta")?.addEventListener("change", e => { STATE.topoOpts.eta = Math.max(0.002, parseFloat(e.target.value) || 0.015); solveTopology(); });
    document.getElementById("tb-topo-recompute")?.addEventListener("click", () => solveTopology());
    document.getElementById("tb-topo-asinh")?.addEventListener("change", e => { STATE.topoOpts.asinhScale = e.target.checked; drawTopologyCanvases(); });

    const setMapMode = (m) => { STATE.topoOpts.mapMode = m; STATE.topoOpts.showSpinMap = (m === "spin"); renderTopologyTab(stage); };
    document.getElementById("tb-topo-mm-berry")?.addEventListener("click", () => setMapMode("berry"));
    document.getElementById("tb-topo-mm-spin")?.addEventListener("click", () => setMapMode("spin"));
    document.getElementById("tb-topo-mm-orb")?.addEventListener("click", () => setMapMode("orbital"));
    document.getElementById("tb-topo-mm-metric")?.addEventListener("click", () => setMapMode("metric"));

    const setRightMode = (m) => { STATE.topoOpts.rightMode = m; renderTopologyTab(stage); };
    document.getElementById("tb-topo-mode-hall")?.addEventListener("click", () => setRightMode("hall"));
    document.getElementById("tb-topo-mode-wilson")?.addEventListener("click", () => setRightMode("wilson"));
    document.getElementById("tb-topo-mode-bcd")?.addEventListener("click", () => setRightMode("bcd"));
    document.getElementById("tb-topo-mode-path")?.addEventListener("click", () => setRightMode("path"));

    if (!STATE.topo) solveTopology();
    else drawTopologyCanvases();
  }

  function drawTopologyCanvases() {
    const t = STATE.topo;
    const stEl = document.getElementById("tb-topo-status");
    if (stEl) stEl.textContent = STATE.topoBusy ? "Computing..." : (t ? `${t.nk}×${t.nk} FHS` : "");
    if (!t) return;
    const strip = document.getElementById("tb-topo-metric-strip");
    if (strip) {
      const cInt = Math.round(t.chernTotal);
      const isGapped = t.isGappedOcc !== false;
      const isChern = isGapped && Math.abs(t.chernTotal) > 0.5;
      const isZ2 = isGapped && t.z2 === 1;
      let invDisp = "Metallic (gapless)";
      let invCol = "#b45309";
      if (isGapped) {
        if (isChern) { invDisp = `C = ${cInt >= 0 ? "+" : ""}${cInt} (Chern)`; invCol = "#0f766e"; }
        else if (isZ2) { invDisp = `Z₂ = 1 (QSH)`; invCol = "#7c3aed"; }
        else if (t.z2 === 0) { invDisp = `C = 0 · Z₂ = 0`; invCol = "#334155"; }
        else { invDisp = `C = ${t.chernTotal.toFixed(2)} (Trivial)`; invCol = "#334155"; }
      }
      const ohDisp = t.hasLz && t.ohcPeak != null
        ? `${t.ohcPeak.toFixed(2)} e/2π`
        : (t.spinful ? "Spin Hall Only" : "s / p_z Basis");
      strip.innerHTML = `
        <div class="vaspan-metric-pill" title="FHS Chern C = ${t.chernTotal.toFixed(3)}, Kubo C = ${t.chernKubo.toFixed(3)}${t.z2 != null ? `, Wilson Loop Z2 = ${t.z2}` : ""}"><div class="vaspan-metric-lbl">Topological Invariant</div><div class="vaspan-metric-val" style="color:${invCol};">${invDisp}</div></div>
        <div class="vaspan-metric-pill" title="Voronoi half-BZ Valley Berry Flux"><div class="vaspan-metric-lbl">Valley Flux C<sub>K</sub> / C<sub>K'</sub></div><div class="vaspan-metric-val">${t.valleyChernPos >= 0 ? "+" : ""}${t.valleyChernPos.toFixed(2)} / ${t.valleyChernNeg >= 0 ? "+" : ""}${t.valleyChernNeg.toFixed(2)}</div></div>
        <div class="vaspan-metric-pill" title="Marzari–Vanderbilt gauge-invariant Wannier spread Ω_I = ∫ Tr g(k) d²k / A_BZ"><div class="vaspan-metric-lbl">Quantum Spread Ω<sub>I</sub></div><div class="vaspan-metric-val">${t.wannierSpreadOmegaI != null ? t.wannierSpreadOmegaI.toFixed(2) + " Å²" : "—"}</div></div>
        <div class="vaspan-metric-pill" title="Peak Intrinsic Orbital Hall Conductivity σ^OH_xy (Orbitronics)"><div class="vaspan-metric-lbl">Peak Orbital Hall σ<sup>OH</sup></div><div class="vaspan-metric-val" style="color:${(t.ohcPeak || 0) > 0.5 ? "#7c3aed" : "#334155"};">${ohDisp}</div></div>
        <div class="vaspan-metric-pill" title="Peak Berry Curvature Dipole |D_xz|, |D_yz| (Nonlinear Hall Effect)"><div class="vaspan-metric-lbl">Berry Dipole |D|<sub>max</sub></div><div class="vaspan-metric-val">${t.bcdPeak != null ? t.bcdPeak.toFixed(3) + " Å" : "—"}</div></div>
        <div class="vaspan-metric-pill" title="Maximum Berry Curvature Magnitude across 1st BZ"><div class="vaspan-metric-lbl">Peak |Ω|<sub>max</sub></div><div class="vaspan-metric-val">${t.omAbsMax.toFixed(2)} Å<sup>2</sup></div></div>
      `;
    }
    const cbEl = document.getElementById("tb-topo-chern-bands");
    if (cbEl && t.chernPerBand) {
      const fmtC = v => v == null ? "—" : (Math.abs(v) < 0.02 ? "0" : String(Math.round(v)));
      cbEl.title = "Single-band FHS Chern numbers (— indicates bands crossing/entangled with neighbors)";
      cbEl.innerHTML = `C<sub>n</sub>=[${t.chernPerBand.slice(0, 5).map(fmtC).join(",")}]`;
    }
    if (document.getElementById("tb-canvas-berry-map")) {
      global.TB_PLOTS.renderBerryMap2D("tb-canvas-berry-map", t, {
        mapMode: STATE.topoOpts.mapMode || (STATE.topoOpts.showSpinMap ? "spin" : "berry"),
        asinhScale: STATE.topoOpts.asinhScale
      });
    }
    if (document.getElementById("tb-canvas-hall")) {
      global.TB_PLOTS.renderHallOrBerryPathPlot("tb-canvas-hall", t, {
        mode: STATE.topoOpts.rightMode,
        eFermi: STATE.dos?.eFermi ?? STATE.bands?.summary?.eFermi
      });
    }
  }

  // ==========================================================================
  // TAB 5: Nanoribbons, Slabs, Edge States & Sancho-Rubio Semi-Infinite ARPES
  // ==========================================================================
  function renderRibbonTab(stage) {
    const dim = STATE.compiled?.dim || 2;
    const N = STATE.compiled?.N || 2;
    const sbMode = STATE.compiled?.spinBlockMode;
    const effBlockN = (sbMode === "degenerate" || sbMode === "decoupled") ? (STATE.compiled?.nOrb || N) : N;
    const maxSafeW = Math.max(2, Math.min(40, Math.floor(144 / Math.max(1, effBlockN))));
    const minSafeW = Math.min(4, maxSafeW);
    if (STATE.ribbonOpts.width > maxSafeW) STATE.ribbonOpts.width = maxSafeW;
    if (STATE.ribbonOpts.width < minSafeW) STATE.ribbonOpts.width = minSafeW;
    const isArpes = dim >= 2 && STATE.ribbonOpts.mode === "arpes";

    const ribCard = isArpes
      ? buildPlotCard(
          "tb-canvas-ribbon",
          `(a) Semi-Infinite ${STATE.ribbonOpts.edgeType === "armchair" ? "Armchair" : "Zigzag"} ARPES A_{surf}(k_{∥}, E)`,
          "tb-canvas tb-canvas-sq",
          `<div class="tb-card-slider-row">
            <span>Bright = Surface / Edge Mode (${STATE.ribbonOpts.surfaceSide === "bot" ? "Bottom" : "Top"}) · Dim = Bulk Continuum</span>
            <span id="tb-rib-status" style="margin-left:auto;font-size:11px;color:#0f766e;font-weight:600;"></span>
          </div>`,
          `<div class="tb-readout-strip"><span><strong>Click any k<sub>∥</sub></strong> to slice Surface vs Bulk EDC • Drag Box-Zoom • Right-click Copy HD / TSV</span></div>`
        )
      : buildPlotCard(
          "tb-canvas-ribbon",
          dim === 1 ? `(a) 1D Chain (W=${STATE.ribbonOpts.width})` : `(a) ${STATE.ribbonOpts.edgeType === "armchair" ? "Armchair" : "Zigzag"} Ribbon (W=${STATE.ribbonOpts.width})`,
          "tb-canvas tb-canvas-sq",
          `<div class="tb-card-slider-row">
            <span>Red = ${dim === 1 ? "Left End" : "Top Edge"} · Blue = ${dim === 1 ? "Right End" : "Bottom Edge"} · Gray = Bulk</span>
            <span id="tb-rib-status" style="margin-left:auto;font-size:11px;color:#0f766e;font-weight:600;"></span>
          </div>`,
          `<div class="tb-readout-strip"><span><strong>Click any edge state</strong> to inspect |ψ(y)|² • Drag Box-Zoom • Right-click Copy HD / TSV</span></div>`
        );

    const profCard = isArpes
      ? buildPlotCard(
          "tb-canvas-edge-prof",
          "(b) Surface vs Bulk LDOS(E)",
          "tb-canvas tb-canvas-sq",
          `<div class="tb-card-slider-row" style="gap:4px;">
            <button type="button" class="vaspan-subtab-btn ${STATE.ribbonOpts.arpesSlice !== "integrated" ? "active" : ""}" id="tb-arpes-edc" style="padding:2px 6px;font-size:10.8px;">EDC Slice</button>
            <button type="button" class="vaspan-subtab-btn ${STATE.ribbonOpts.arpesSlice === "integrated" ? "active" : ""}" id="tb-arpes-int" style="padding:2px 6px;font-size:10.8px;">k-Integrated</button>
            <span id="tb-rib-state-info" class="tb-mono" style="margin-left:auto;font-size:10.8px;color:#334155;">Iterative Sancho–Rubio (2¹⁶ layers)</span>
          </div>`,
          `<div class="tb-readout-strip"><span>Red = Semi-infinite surface spectral weight A<sub>surf</sub> · Gray dashed = Bulk A<sub>bulk</sub></span></div>`
        )
      : buildPlotCard(
          "tb-canvas-edge-prof",
          "(b) Edge Profile |ψ(y)|^{2}",
          "tb-canvas tb-canvas-sq",
          `<div class="tb-card-slider-row">
            <span id="tb-rib-state-info" class="tb-mono" style="font-size:11px;color:#334155;">Auto-highlighted strongest mid-gap edge mode</span>
          </div>`,
          `<div class="tb-readout-strip"><span>Blue bars = Bottom/Left edge cells · Red bars = Top/Right edge cells</span></div>`
        );

    stage.innerHTML = `
      <div class="vaspan-metric-strip" id="tb-rib-metric-strip"></div>
      <div class="tb-pane-controls">
        <div class="tb-ctrl-group">
          ${dim >= 2 ? `
            <button type="button" class="vaspan-subtab-btn ${!isArpes ? "active" : ""}" id="tb-rib-mode-fin" title="Finite-width nanoribbon exact diagonalization">Finite Ribbon</button>
            <button type="button" class="vaspan-subtab-btn ${isArpes ? "active" : ""}" id="tb-rib-mode-arpes" title="Semi-infinite crystal Surface Green's Function (Sancho–Rubio ARPES)">Semi-Inf ARPES</button>
            <span style="width:1px;height:18px;background:#e2e8f0;margin:0 2px;"></span>
            <button type="button" class="vaspan-subtab-btn ${STATE.ribbonOpts.edgeType === "zigzag" ? "active" : ""}" id="tb-rib-zz">Zigzag</button>
            <button type="button" class="vaspan-subtab-btn ${STATE.ribbonOpts.edgeType === "armchair" ? "active" : ""}" id="tb-rib-ac">Armchair</button>
          ` : `<span style="font-size:12px;font-weight:700;color:#0f766e;">1D Finite Open-Boundary Chain</span>`}
          ${isArpes ? `
            <select class="castep-input" id="tb-rib-surfside" style="width:auto;padding:2px 6px;font-size:11.5px;" title="Exposed semi-infinite crystal termination">
              <option value="top" ${STATE.ribbonOpts.surfaceSide !== "bot" ? "selected" : ""}>Top Surface</option>
              <option value="bot" ${STATE.ribbonOpts.surfaceSide === "bot" ? "selected" : ""}>Bottom Surface</option>
            </select>
            <label style="display:inline-flex;align-items:center;gap:4px;font-size:11.5px;font-weight:600;color:#475569;">
              V<sub>surf</sub>:
              <input type="number" id="tb-rib-vsurf" class="castep-input-sm tb-mono" min="-2" max="2" step="0.1" value="${STATE.ribbonOpts.surfaceSide === "bot" ? STATE.ribbonOpts.vBot : STATE.ribbonOpts.vTop}" style="width:54px;" />
            </label>
            <button type="button" class="btn btn-primary btn-sm" id="tb-rib-recompute">↻ Compute</button>
          ` : `
            <label style="display:inline-flex;align-items:center;gap:5px;font-size:11.5px;font-weight:600;color:#475569;">
              W=<strong class="tb-mono" id="tb-rib-wval">${STATE.ribbonOpts.width}</strong>:
              <input type="range" class="tb-range" id="tb-rib-wrng" style="width:82px;" min="${minSafeW}" max="${maxSafeW}" step="1" value="${STATE.ribbonOpts.width}" />
            </label>
            <label style="display:inline-flex;align-items:center;gap:4px;font-size:11.5px;font-weight:600;color:#475569;">
              V<sub>top</sub>:
              <input type="number" id="tb-rib-vtop" class="castep-input-sm tb-mono" min="-2" max="2" step="0.1" value="${STATE.ribbonOpts.vTop}" style="width:52px;" />
            </label>
            <label style="display:inline-flex;align-items:center;gap:4px;font-size:11.5px;font-weight:600;color:#475569;">
              V<sub>bot</sub>:
              <input type="number" id="tb-rib-vbot" class="castep-input-sm tb-mono" min="-2" max="2" step="0.1" value="${STATE.ribbonOpts.vBot}" style="width:52px;" />
            </label>
          `}
        </div>
        <div class="tb-ctrl-group">
          <button type="button" class="btn btn-teal btn-sm" onclick="TB_PLOTS.copyCanvasPairHD(['tb-canvas-ribbon','tb-canvas-edge-prof'], 'TB_${esc(STATE.modelId)}_${isArpes ? "ARPES" : "Ribbon"}')">📋 Copy Pair HD</button>
          <button type="button" class="btn btn-outline btn-sm" onclick="TB_PLOTS.resetZoom('tb-canvas-ribbon'); TB_PLOTS.resetZoom('tb-canvas-edge-prof');">↺ Reset Both Zooms</button>
        </div>
      </div>
      <div class="vaspan-plot-grid-2">
        ${ribCard}
        ${profCard}
      </div>
      ${buildAuxProgressBannerHtml("rib", STATE.ribbonBusy)}
    `;

    document.getElementById("tb-rib-prog-stop")?.addEventListener("click", () => cancelAuxJob("ribbon"));
    document.getElementById("tb-rib-mode-fin")?.addEventListener("click", () => {
      STATE.ribbonOpts.mode = "finite";
      global.TB_PLOTS.resetZoom("tb-canvas-ribbon"); global.TB_PLOTS.resetZoom("tb-canvas-edge-prof");
      renderRibbonTab(stage);
      if (!STATE.ribbon) solveRibbon(); else drawRibbonCanvases();
    });
    document.getElementById("tb-rib-mode-arpes")?.addEventListener("click", () => {
      STATE.ribbonOpts.mode = "arpes";
      global.TB_PLOTS.resetZoom("tb-canvas-ribbon"); global.TB_PLOTS.resetZoom("tb-canvas-edge-prof");
      renderRibbonTab(stage);
      if (!STATE.surfaceGreen) solveRibbon(); else drawRibbonCanvases();
    });
    document.getElementById("tb-rib-zz")?.addEventListener("click", () => { STATE.ribbonOpts.edgeType = "zigzag"; STATE.ribbon = null; STATE.surfaceGreen = null; renderRibbonTab(stage); solveRibbon(); });
    document.getElementById("tb-rib-ac")?.addEventListener("click", () => { STATE.ribbonOpts.edgeType = "armchair"; STATE.ribbon = null; STATE.surfaceGreen = null; renderRibbonTab(stage); solveRibbon(); });
    document.getElementById("tb-rib-surfside")?.addEventListener("change", e => { STATE.ribbonOpts.surfaceSide = e.target.value; STATE.surfaceGreen = null; renderRibbonTab(stage); solveRibbon(); });
    document.getElementById("tb-rib-vsurf")?.addEventListener("change", e => {
      const v = parseFloat(e.target.value) || 0;
      if (STATE.ribbonOpts.surfaceSide === "bot") STATE.ribbonOpts.vBot = v; else STATE.ribbonOpts.vTop = v;
      solveRibbon();
    });
    document.getElementById("tb-rib-recompute")?.addEventListener("click", () => solveRibbon());
    document.getElementById("tb-arpes-edc")?.addEventListener("click", () => { STATE.ribbonOpts.arpesSlice = "edc"; renderRibbonTab(stage); drawRibbonCanvases(); });
    document.getElementById("tb-arpes-int")?.addEventListener("click", () => { STATE.ribbonOpts.arpesSlice = "integrated"; renderRibbonTab(stage); drawRibbonCanvases(); });
    document.getElementById("tb-rib-wrng")?.addEventListener("input", e => {
      STATE.ribbonOpts.width = parseInt(e.target.value, 10) || 14;
      document.getElementById("tb-rib-wval").textContent = String(STATE.ribbonOpts.width);
    });
    document.getElementById("tb-rib-wrng")?.addEventListener("change", () => solveRibbon());
    document.getElementById("tb-rib-vtop")?.addEventListener("change", e => { STATE.ribbonOpts.vTop = parseFloat(e.target.value) || 0; solveRibbon(); });
    document.getElementById("tb-rib-vbot")?.addEventListener("change", e => { STATE.ribbonOpts.vBot = parseFloat(e.target.value) || 0; solveRibbon(); });

    if (isArpes) {
      if (!STATE.surfaceGreen) solveRibbon();
      else drawRibbonCanvases();
    } else {
      if (!STATE.ribbon) solveRibbon();
      else drawRibbonCanvases();
    }
  }

  function pickArpesKParAt(xv) {
    const sg = STATE.surfaceGreen;
    if (!sg || !sg.kArr?.length) return;
    let bestIk = 0, bestD = Infinity;
    for (let ik = 0; ik < sg.nk; ik++) {
      const d = Math.abs(sg.kArr[ik] - xv);
      if (d < bestD) { bestD = d; bestIk = ik; }
    }
    sg.pickIk = bestIk;
    sg.pickKPar = sg.kArr[bestIk];
    sg.sliceSurf = Array.from({ length: sg.nE }, (_, ie) => sg.aSurf[ie * sg.nk + bestIk]);
    sg.sliceBulk = Array.from({ length: sg.nE }, (_, ie) => sg.aBulk[ie * sg.nk + bestIk]);
    STATE.ribbonOpts.arpesSlice = "edc";
    drawRibbonCanvases();
  }

  function pickRibbonStateAt(xv, yv) {
    const r = STATE.ribbon;
    if (!r) return;
    if (r.dim === 1) {
      const idx = Math.max(0, Math.min(r.nBands - 1, Math.round(xv) - 1));
      r.highlightIdx = idx;
      r.highlightProfile = r.profiles[idx];
      r.highlightEnergy = r.evals[idx];
      r.highlightEdgeWeight = r.edgeTotal[idx];
      drawRibbonCanvases();
      return;
    }
    let bestIk = 0, bestDk = Infinity;
    for (let ik = 0; ik < r.nk; ik++) {
      const d = Math.abs(r.kArr[ik] - xv);
      if (d < bestDk) { bestDk = d; bestIk = ik; }
    }
    let bestB = 0, bestDe = Infinity;
    for (let b = 0; b < r.nBands; b++) {
      const d = Math.abs(r.bands[b][bestIk] - yv);
      if (d < bestDe) { bestDe = d; bestB = b; }
    }
    solveRibbon({ pickKPar: r.kArr[bestIk], pickBand: bestB });
  }

  function drawRibbonCanvases() {
    const isArpes = (STATE.compiled?.dim || 2) >= 2 && STATE.ribbonOpts.mode === "arpes";
    const stEl = document.getElementById("tb-rib-status");
    if (isArpes) {
      const sg = STATE.surfaceGreen;
      if (stEl) stEl.textContent = STATE.ribbonBusy ? "Sancho–Rubio..." : (sg ? `${sg.nk}×${sg.nE} ARPES` : "");
      if (!sg) return;
      const strip = document.getElementById("tb-rib-metric-strip");
      if (strip) {
        strip.innerHTML = `
          <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">Surface Method</div><div class="vaspan-metric-val" style="color:#0f766e;">Sancho–Rubio (∞)</div></div>
          <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">Termination</div><div class="vaspan-metric-val">${sg.edgeType === "armchair" ? "Armchair" : "Zigzag"} (${sg.surfaceSide === "bot" ? "Bot" : "Top"})</div></div>
          <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">Principal Layer</div><div class="vaspan-metric-val">${sg.Lpl} cell (${sg.Mpl}×${sg.Mpl})</div></div>
          <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">ARPES Grid</div><div class="vaspan-metric-val">${sg.nk} k<sub>∥</sub> × ${sg.nE} E</div></div>
          <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">Broadening η</div><div class="vaspan-metric-val">${(sg.eta * 1000).toFixed(0)} meV</div></div>
          <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">EDC Slice k<sub>∥</sub>a</div><div class="vaspan-metric-val">${fmt(sg.pickKPar, 2)} rad</div></div>
        `;
      }
      const infoEl = document.getElementById("tb-rib-state-info");
      if (infoEl) {
        infoEl.innerHTML = STATE.ribbonOpts.arpesSlice === "integrated"
          ? `k-integrated Surface vs Bulk LDOS(E) (${sg.nk} k<sub>∥</sub>-pts)`
          : `EDC at k<sub>∥</sub>a = ${fmt(sg.pickKPar, 2)} rad · Peak A<sub>surf</sub> = ${sg.maxA.toFixed(1)} eV<sup>−1</sup>`;
      }
      if (document.getElementById("tb-canvas-ribbon")) {
        global.TB_PLOTS.renderSurfaceGreenPlot("tb-canvas-ribbon", sg, {
          eFermi: STATE.dos?.eFermi ?? STATE.bands?.summary?.eFermi,
          onPickKPar: pickArpesKParAt
        });
      }
      if (document.getElementById("tb-canvas-edge-prof")) {
        global.TB_PLOTS.renderSurfaceLdosPlot("tb-canvas-edge-prof", sg, {
          sliceMode: STATE.ribbonOpts.arpesSlice
        });
      }
      return;
    }

    const r = STATE.ribbon;
    if (stEl) stEl.textContent = STATE.ribbonBusy ? "Diagonalizing..." : (r ? `${r.nBands}×${r.nBands} ribbon` : "");
    if (!r) return;

    const strip = document.getElementById("tb-rib-metric-strip");
    const hlE = r.dim === 1 ? r.highlightEnergy : r.highlight?.E;
    const hlW = r.dim === 1 ? r.highlightEdgeWeight : r.highlight?.edgeW;
    if (strip) {
      strip.innerHTML = `
        <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">Geometry</div><div class="vaspan-metric-val">${r.dim === 1 ? "1D Open Chain" : (r.edgeType === "armchair" ? "Armchair Ribbon" : "Zigzag Ribbon")}</div></div>
        <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">Width W</div><div class="vaspan-metric-val">${r.width} unit cells</div></div>
        <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">Ribbon Basis</div><div class="vaspan-metric-val">${r.nBands} states</div></div>
        <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">Selected State E</div><div class="vaspan-metric-val">${fmt(hlE, 4)} eV</div></div>
        <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">Edge Weight</div><div class="vaspan-metric-val" style="color:${(hlW || 0) > 0.5 ? "#dc2626" : "#334155"};">${((hlW || 0) * 100).toFixed(1)}%</div></div>
        <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">${r.dim === 1 ? "Edge Modes (>55%)" : "Edge Potential"}</div><div class="vaspan-metric-val">${r.dim === 1 ? `${r.nEdgeStates} state${r.nEdgeStates !== 1 ? "s" : ""}` : `${STATE.ribbonOpts.vTop.toFixed(1)} / ${STATE.ribbonOpts.vBot.toFixed(1)} eV`}</div></div>
      `;
    }
    const infoEl = document.getElementById("tb-rib-state-info");
    if (infoEl) {
      infoEl.innerHTML = r.dim === 1
        ? `State #${r.highlightIdx + 1}: E = ${fmt(hlE, 4)} eV · Edge weight = ${((hlW || 0) * 100).toFixed(1)}%`
        : `Band ${r.highlight.band + 1} at k<sub>∥</sub>a = ${fmt(r.highlight.kPar, 2)} rad · E = ${fmt(hlE, 4)} eV · Edge = ${((hlW || 0) * 100).toFixed(1)}%`;
    }
    if (document.getElementById("tb-canvas-ribbon")) {
      global.TB_PLOTS.renderRibbonPlot("tb-canvas-ribbon", r, { eFermi: STATE.dos?.eFermi ?? STATE.bands?.summary?.eFermi, onPickState: pickRibbonStateAt });
    }
    if (document.getElementById("tb-canvas-edge-prof")) {
      global.TB_PLOTS.renderEdgeProfilePlot("tb-canvas-edge-prof", r, {});
    }
  }

  // ==========================================================================
  // TAB 6: Kubo-Greenwood Optical Conductivity, Kramers-Kronig, Nonlinear Shift Current & Valley CD
  // ==========================================================================
  function renderOpticsTab(stage) {
    const om = STATE.opticsOpts.mode || "linear";
    const optTitle = om === "complex" ? "(a) Complex σ_{xx}(ω) (Re & Im)"
      : om === "circular" ? "(a) Circular σ_{+}(ω) / σ_{−}(ω)"
      : om === "shift" ? "(a) Nonlinear Shift Current σ^{abc}(ω)"
      : om === "jdos" ? "(a) Joint DOS JDOS(ω)"
      : "(a) Optical Conductivity σ(ω)";
    const optFoot = om === "complex"
      ? `<span>Causal Kramers–Kronig Re σ<sub>xx</sub> (absorption) &amp; Im σ<sub>xx</sub> (dispersion, Im σ(0) → 0)</span>`
      : om === "shift"
        ? `<span>2nd-order bulk photovoltaic shift current σ<sup>yyy</sup>, σ<sup>xxx</sup> (Sipe–Shkrebtii / WannierBerri, μA·nm/V²)</span>`
        : `<span>Normalized to universal 2D σ<sub>0</sub> = e²/4ħ (2D absorbance A = πα ≈ 2.293% × Re σ/σ<sub>0</sub>)</span>`;

    const specCard = buildPlotCard(
      "tb-canvas-optics",
      optTitle,
      "tb-canvas tb-canvas-sq",
      `<div class="tb-card-slider-row" style="gap:4px;">
        <button type="button" class="vaspan-subtab-btn ${om === "linear" ? "active" : ""}" id="tb-opt-lin" style="padding:2px 6px;font-size:10.8px;">Re σ</button>
        <button type="button" class="vaspan-subtab-btn ${om === "complex" ? "active" : ""}" id="tb-opt-cplx" style="padding:2px 6px;font-size:10.8px;" title="Causal Complex Conductivity Re σ + i Im σ">Re/Im</button>
        <button type="button" class="vaspan-subtab-btn ${om === "circular" ? "active" : ""}" id="tb-opt-circ" style="padding:2px 6px;font-size:10.8px;">σ<sub>±</sub></button>
        <button type="button" class="vaspan-subtab-btn ${om === "shift" ? "active" : ""}" id="tb-opt-shift" style="padding:2px 6px;font-size:10.8px;" title="2nd-Order Nonlinear Shift Current (Bulk Photovoltaic Effect)">Shift σ<sup>3</sup></button>
        <button type="button" class="vaspan-subtab-btn ${om === "jdos" ? "active" : ""}" id="tb-opt-jdos" style="padding:2px 6px;font-size:10.8px;">JDOS</button>
        <span id="tb-opt-status" style="margin-left:auto;font-size:10.8px;color:#0f766e;font-weight:600;"></span>
      </div>`,
      `<div class="tb-readout-strip">${optFoot}</div>`
    );

    const cdCard = buildPlotCard(
      "tb-canvas-cd-map",
      "(b) Valley CD Map η(k)",
      "tb-canvas tb-canvas-sq",
      `<div class="tb-card-slider-row">
        <span title="η(k) = (|P+|² − |P−|²) / (|P+|² + |P−|²) · Red = +100% σ+, Blue = −100% σ−">η(k) = (|P<sub>+</sub>|² − |P<sub>−</sub>|²) / (|P<sub>+</sub>|² + |P<sub>−</sub>|²) · Red = +100% σ<sub>+</sub>, Blue = −100% σ<sub>−</sub></span>
      </div>`,
      `<div class="tb-readout-strip" id="tb-opt-cd-readout"><span>Valley-selective optical selection rule across 1st Brillouin Zone</span></div>`
    );

    stage.innerHTML = `
      <div class="vaspan-metric-strip" id="tb-opt-metric-strip"></div>
      <div class="tb-pane-controls">
        <div class="tb-ctrl-group">
          <label style="display:inline-flex;align-items:center;gap:4px;font-size:11.5px;font-weight:600;color:#475569;">
            ω<sub>max</sub> (eV):
            <input type="number" id="tb-opt-wmax" class="castep-input-sm tb-mono" min="1.5" max="12" step="0.5" value="${STATE.opticsOpts.wMax}" style="width:64px;" />
          </label>
          <label style="display:inline-flex;align-items:center;gap:4px;font-size:11.5px;font-weight:600;color:#475569;">
            γ (eV):
            <input type="number" id="tb-opt-gamma" class="castep-input-sm tb-mono" min="0.015" max="0.25" step="0.01" value="${STATE.opticsOpts.gamma}" style="width:68px;" />
          </label>
          <label style="display:inline-flex;align-items:center;gap:4px;font-size:11.5px;font-weight:600;color:#475569;">
            k-Mesh:
            <select class="castep-input" id="tb-opt-nk" style="width:auto;padding:2px 6px;font-size:11.5px;">
              <option value="16" ${STATE.opticsOpts.nk === 16 ? "selected" : ""}>16×16</option>
              <option value="24" ${STATE.opticsOpts.nk === 24 ? "selected" : ""}>24×24</option>
              <option value="34" ${STATE.opticsOpts.nk === 34 ? "selected" : ""}>34×34 (Fine)</option>
            </select>
          </label>
          <button type="button" class="btn btn-primary btn-sm" id="tb-opt-recompute">↻ Compute</button>
        </div>
        <div class="tb-ctrl-group">
          <button type="button" class="btn btn-teal btn-sm" onclick="TB_PLOTS.copyCanvasPairHD(['tb-canvas-optics','tb-canvas-cd-map'], 'TB_${esc(STATE.modelId)}_Optics')">📋 Copy Pair HD</button>
          <button type="button" class="btn btn-outline btn-sm" onclick="TB_PLOTS.resetZoom('tb-canvas-optics'); TB_PLOTS.resetZoom('tb-canvas-cd-map');">↺ Reset Both Zooms</button>
        </div>
      </div>
      <div class="vaspan-plot-grid-2">
        ${specCard}
        ${cdCard}
      </div>
      ${buildAuxProgressBannerHtml("opt", STATE.opticsBusy)}
    `;

    document.getElementById("tb-opt-prog-stop")?.addEventListener("click", () => cancelAuxJob("optics"));
    const setOptMode = (m) => { STATE.opticsOpts.mode = m; renderOpticsTab(stage); };
    document.getElementById("tb-opt-lin")?.addEventListener("click", () => setOptMode("linear"));
    document.getElementById("tb-opt-cplx")?.addEventListener("click", () => setOptMode("complex"));
    document.getElementById("tb-opt-circ")?.addEventListener("click", () => setOptMode("circular"));
    document.getElementById("tb-opt-shift")?.addEventListener("click", () => setOptMode("shift"));
    document.getElementById("tb-opt-jdos")?.addEventListener("click", () => setOptMode("jdos"));
    document.getElementById("tb-opt-wmax")?.addEventListener("change", e => { STATE.opticsOpts.wMax = Math.max(1.5, parseFloat(e.target.value) || 5.5); solveOptics(); });
    document.getElementById("tb-opt-gamma")?.addEventListener("change", e => { STATE.opticsOpts.gamma = Math.max(0.015, parseFloat(e.target.value) || 0.055); solveOptics(); });
    document.getElementById("tb-opt-nk")?.addEventListener("change", e => { STATE.opticsOpts.nk = parseInt(e.target.value, 10) || 24; solveOptics(); });
    document.getElementById("tb-opt-recompute")?.addEventListener("click", () => solveOptics());

    if (!STATE.optics) solveOptics();
    else drawOpticsCanvases();
  }

  function drawOpticsCanvases() {
    const o = STATE.optics;
    const stEl = document.getElementById("tb-opt-status");
    if (stEl) stEl.textContent = STATE.opticsBusy ? "Integrating..." : (o ? `${o.nk}×${o.nk} BZ` : "");
    if (!o) return;
    const strip = document.getElementById("tb-opt-metric-strip");
    if (strip) {
      const absPct = o.peakAbsPct != null ? o.peakAbsPct : (o.peakSig * 2.2925);
      const shiftDisp = o.shiftYYY
        ? (o.peakShift < 1e-4 ? "0.00 (Inv. Sym)" : `${o.peakShift.toFixed(1)} μA·nm/V²`)
        : "N > 24";
      strip.innerHTML = `
        <div class="vaspan-metric-pill" title="Peak optical conductivity Re σ_xx in σ₀ = e²/4ħ and 2D sheet absorbance A = πα Re σ/σ₀"><div class="vaspan-metric-lbl">Peak Re σ<sub>xx</sub> (Abs)</div><div class="vaspan-metric-val">${o.peakSig.toFixed(2)} σ<sub>0</sub> (${absPct.toFixed(1)}%)</div></div>
        <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">Peak Energy ħω</div><div class="vaspan-metric-val">${o.peakW.toFixed(2)} eV</div></div>
        <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">Valley CD η(K)</div><div class="vaspan-metric-val" style="color:#dc2626;">${(o.etaK * 100 >= 0 ? "+" : "") + (o.etaK * 100).toFixed(1)}%</div></div>
        <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">Valley CD η(K')</div><div class="vaspan-metric-val" style="color:#1d4ed8;">${(o.etaKp * 100 >= 0 ? "+" : "") + (o.etaKp * 100).toFixed(1)}%</div></div>
        <div class="vaspan-metric-pill" title="Peak 2nd-order bulk photovoltaic shift current conductivity |σ^yyy|, |σ^xxx|"><div class="vaspan-metric-lbl">Peak Shift |σ<sup>3</sup>|</div><div class="vaspan-metric-val" style="color:${(o.peakShift || 0) > 1 ? "#b45309" : "#334155"};">${shiftDisp}</div></div>
        <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">Fermi Level E<sub>F</sub></div><div class="vaspan-metric-val">${fmt(o.eFermi, 3)} eV</div></div>
      `;
    }
    if (document.getElementById("tb-canvas-optics")) {
      global.TB_PLOTS.renderOpticsSpectraPlot("tb-canvas-optics", o, { mode: STATE.opticsOpts.mode });
    }
    if (document.getElementById("tb-canvas-cd-map")) {
      global.TB_PLOTS.renderCircularDichroismMap("tb-canvas-cd-map", o, {});
    }
  }

  // ==========================================================================
  // TAB 7: DFT-to-TB Parameter Fitting Workbench (Nelder-Mead in Web Worker)
  // ==========================================================================
  function resampleBandRows(srcRows, targetLen) {
    return srcRows.map(row => {
      if (!row || !row.length) return new Array(targetLen).fill(0);
      if (row.length === targetLen) return [...row];
      const out = new Array(targetLen);
      for (let i = 0; i < targetLen; i++) {
        const u = (i * (row.length - 1)) / Math.max(1, targetLen - 1);
        const i0 = Math.floor(u), i1 = Math.min(row.length - 1, i0 + 1), frac = u - i0;
        out[i] = row[i0] * (1 - frac) + row[i1] * frac;
      }
      return out;
    });
  }

  function loadSyntheticBenchmarkFit() {
    if (!STATE.bands) return;
    // Snapshot current model bands as exact DFT target, then perturb fittable parameters by ±18–20%!
    const targetBands = STATE.bands.bands.map((arr, bIdx) => ({ tbBandIdx: bIdx, energies: [...arr] }));
    STATE.fitRef = {
      source: "synthetic",
      label: `Ground-Truth ${getActiveModelTitle()} (Active Params Perturbed ±20%)`,
      kDist: [...STATE.bands.kDist],
      ksFrac: STATE.bands.ksFrac.map(k => [...k]),
      refBands: targetBands
    };
    const specs = getFittableParamSpecs();
    specs.forEach((p, idx) => {
      if (p.key === "a" || p.key === "b") return; // Keep fixed crystal lattice constants unchanged during Hamiltonian fitting
      const sign = idx % 2 === 0 ? 1 : -1;
      const span = Math.max(0.2, p.max - p.min);
      const pertVal = Math.abs(p.val) > 0.12 ? p.val * (1 + sign * 0.20) : (p.val + sign * 0.08 * span);
      const clamped = Number(Math.max(p.min, Math.min(p.max, pertVal)).toFixed(4));
      if (STATE.modelId === "custom_crystal" && STATE.customModel) {
        if (p.key === "skScale") STATE.customModel.skScale = clamped;
        else if (p.key.startsWith("onsite_")) STATE.customModel.onsiteShift[p.key.slice(7)] = clamped;
      } else {
        STATE.params[p.key] = clamped;
      }
    });
    if (STATE.modelId === "custom_crystal" && STATE.customModel?.struct) {
      STATE.customModel = global.TB_MODELS.buildCustomModelFromStructure(STATE.customModel.struct, {
        cutoff: STATE.customModel.cutoff, basisMode: STATE.customModel.basisMode,
        speciesBasis: STATE.customModel.speciesBasis, onsiteShift: STATE.customModel.onsiteShift, skScale: STATE.customModel.skScale
      });
    }
    STATE.fitResult = null;
    renderSidebarDynamic();
    scheduleSolve({ immediate: true });
    renderFitTab(document.getElementById("tb-stage-body"));
    notify("⚡ Loaded ±20% perturbed benchmark — click 'Run Web Worker Fit' to recover ground truth (< 5 meV).", "info");
  }

  // ==========================================================================
  // CASTEP & VASP Live Bridge + Manual Folder Importer (Crystal + DFT Bands)
  // ==========================================================================
  function getActiveCastepJob() {
    const cs = global.CASTEP_STUDIO_STATE;
    if (!cs) return null;
    const jobs = Array.isArray(cs.jobs) ? cs.jobs : [];
    const byId = cs.activeJobId ? jobs.find(j => j.id === cs.activeJobId) : null;
    if (byId) return byId;
    return jobs.find(j => j.bandstr_bands || j.band_xcd || j.dos_bands) || jobs[0] || null;
  }

  function extractCastepStructureObj(cs, job) {
    // 1. Live CASTEP_STUDIO_STATE.structure (vectors: 3x3 Å, atoms: [{element, x, y, z}])
    const st = cs?.structure;
    if (st && Array.isArray(st.vectors) && st.vectors.length === 3 && Array.isArray(st.atoms) && st.atoms.length) {
      return {
        comment: job?.title || job?.material || st.formula || st.name || "CASTEP Structure",
        lattice: st.vectors.map(r => [Number(r[0]) || 0, Number(r[1]) || 0, Number(r[2]) || 0]),
        atoms: st.atoms.map(a => ({
          el: String(a.element || a.el || a.species || "X").replace(/[^A-Za-z]/g, "").slice(0, 2) || "X",
          frac: Array.isArray(a.frac)
            ? [Number(a.frac[0]) || 0, Number(a.frac[1]) || 0, Number(a.frac[2]) || 0]
            : [Number(a.x) || 0, Number(a.y) || 0, Number(a.z) || 0]
        }))
      };
    }
    // 2. Fallback: raw .cell text or .xsd text attached to active CastAn job
    const cellTxt = job?.bandstr_cell_text || job?.cell_text;
    if (cellTxt) {
      try { return parseBasicCastepCell(job?.title || "castep.cell", cellTxt); } catch (_) {}
    }
    if (job?.xsd_text && typeof global.parseMaterialsStudioXsd === "function") {
      try {
        const x = global.parseMaterialsStudioXsd(job.xsd_text, job?.title || "CASTEP");
        if (x?.vectors?.length === 3 && x?.atoms?.length) {
          return {
            comment: job?.title || x.formula || "CASTEP XSD",
            lattice: x.vectors.map(r => [...r]),
            atoms: x.atoms.map(a => ({ el: a.element || "X", frac: [a.x || 0, a.y || 0, a.z || 0] }))
          };
        }
      } catch (_) {}
    }
    return null;
  }

  function parseCastepBandsFallback(text) {
    if (typeof global.parseCastepBandsTextClient === "function") {
      const p = global.parseCastepBandsTextClient(text);
      if (p && p.kpoints?.length) return p;
    }
    const HA_EV = 27.211386245988;
    const toNum = s => parseFloat(String(s).trim().replace(/d([+-]?\d+)/gi, "e$1"));
    const lines = String(text || "").replace(/\r\n/g, "\n").split("\n");
    let nk = 0, ns = 1, neig = 0, nelec = 0, efHa = 0;
    const vecsBohr = [];
    let i = 0;
    while (i < lines.length) {
      const l = lines[i].trim();
      if (l.startsWith("Number of k-points")) nk = parseInt(l.split(/\s+/).pop(), 10) || 0;
      else if (l.startsWith("Number of spin components")) ns = parseInt(l.split(/\s+/).pop(), 10) || 1;
      else if (l.startsWith("Number of electrons")) nelec = parseFloat(l.split(/\s+/).pop()) || 0;
      else if (l.startsWith("Number of eigenvalues")) neig = parseInt(l.split(/\s+/).slice(3)[0], 10) || 0;
      else if (l.startsWith("Fermi energ")) {
        const nums = l.split(/\s+/).map(toNum).filter(Number.isFinite);
        if (nums.length) efHa = nums.reduce((a, b) => a + b, 0) / nums.length;
      } else if (l.startsWith("Unit cell vectors")) {
        for (let k = 1; k <= 3 && i + k < lines.length; k++) {
          const vp = lines[i + k].trim().split(/\s+/).map(toNum).filter(Number.isFinite);
          if (vp.length >= 3) vecsBohr.push([vp[0], vp[1], vp[2]]);
        }
        i += 4; break;
      }
      i++;
    }
    const kpts = new Array(Math.max(1, nk)).fill(null);
    while (i < lines.length) {
      const l = lines[i].trim();
      if (l.startsWith("K-point")) {
        const p = l.split(/\s+/);
        const kidx = (parseInt(p[1], 10) || 1) - 1;
        const kf = [toNum(p[2]) || 0, toNum(p[3]) || 0, toNum(p[4]) || 0];
        i++;
        const spins = [];
        for (let s = 0; s < ns; s++) {
          if (i < lines.length && lines[i].trim().startsWith("Spin component")) i++;
          const evs = [];
          while (evs.length < neig && i < lines.length) {
            const sl = lines[i].trim();
            if (sl.startsWith("K-point") || sl.startsWith("Spin component")) break;
            if (sl) { const v = toNum(sl); if (Number.isFinite(v)) evs.push((v - efHa) * HA_EV); }
            i++;
          }
          spins.push(evs);
        }
        if (kidx >= 0 && kidx < kpts.length) kpts[kidx] = { k: kf, w: 1, e: spins };
      } else i++;
    }
    const valid = kpts.filter(Boolean);
    return valid.length ? { nk: valid.length, ns, neig, nelec, ef_ev: efHa * HA_EV, vecs_bohr: vecsBohr, kpoints: valid } : null;
  }

  function guessSymLabelForFracK(kf, isEndpoint = false) {
    // Wrap fractional coords modulo 1 into (-0.5, 0.5] so equivalent BZ images like (0.667, -0.333) map cleanly to K' (-1/3, -1/3)!
    const wrap = (v) => {
      let r = (Number(v) || 0) - Math.round(Number(v) || 0);
      if (Math.abs(r + 0.5) < 0.025) r = 0.5;
      return r;
    };
    const x = wrap(kf[0]), y = wrap(kf[1]), z = wrap(kf[2]);
    const tol = isEndpoint ? 0.038 : 0.020;
    const near = (a, b) => Math.abs(a - b) < tol;
    const zZero = (STATE.compiled?.dim === 2) || near(z, 0);
    if (near(x, 0) && near(y, 0) && zZero) return "Γ";
    if (near(x, 0.5) && near(y, 0) && zZero) return "M";
    if (near(x, 0) && near(y, 0.5) && zZero) return "M";
    if (near(x, 0.5) && near(y, 0.5) && zZero) return "M";
    if ((near(x, 1 / 3) && near(y, 1 / 3)) || (near(x, 1 / 3) && near(y, -1 / 3))) return "K";
    if ((near(x, -1 / 3) && near(y, -1 / 3)) || (near(x, -1 / 3) && near(y, 1 / 3))) return "K'";
    if (near(x, 0.5) && near(y, 0.5) && near(z, 0.5)) return "L";
    if (near(x, 0) && near(y, 0) && near(z, 0.5)) return "A";
    return `(${x.toFixed(2)},${y.toFixed(2)})`;
  }

  function buildKDistAndTicksFromFracKs(ksFrac, latticeAng = null) {
    const P = global.TB_PHYSICS;
    const B = latticeAng ? P.reciprocalLattice(latticeAng) : (STATE.compiled ? STATE.compiled.B : [[1, 0, 0], [0, 1, 0], [0, 0, 1]]);
    const kDist = [0];
    const kCarts = ksFrac.map(kf => P.kFracToCart(B, kf));
    for (let i = 1; i < kCarts.length; i++) {
      kDist.push(kDist[i - 1] + P.vNorm(P.vSub(kCarts[i], kCarts[i - 1])));
    }
    const ticks = [];
    if (ksFrac.length >= 2) {
      ticks.push({ s: 0, label: guessSymLabelForFracK(ksFrac[0], true), k: [...ksFrac[0]] });
      for (let i = 1; i < ksFrac.length - 1; i++) {
        const d1 = P.vSub(kCarts[i], kCarts[i - 1]);
        const d2 = P.vSub(kCarts[i + 1], kCarts[i]);
        const n1 = P.vNorm(d1), n2 = P.vNorm(d2);
        if (n1 > 1e-6 && n2 > 1e-6) {
          const cosAng = P.vDot(d1, d2) / (n1 * n2);
          if (cosAng < 0.96) {
            ticks.push({ s: kDist[i], label: guessSymLabelForFracK(ksFrac[i], false), k: [...ksFrac[i]] });
          }
        }
      }
      ticks.push({ s: kDist[kDist.length - 1], label: guessSymLabelForFracK(ksFrac[ksFrac.length - 1], true), k: [...ksFrac[ksFrac.length - 1]] });
    }
    return { kDist, ticks };
  }

  // Band-Gap-Anchored (VBM/CBM) DFT-to-TB Band Alignment!
  // Pairs DFT VBM -> TB nOccTB-1 and DFT CBM -> TB nOccTB so occupied/unoccupied manifolds NEVER misalign!
  function alignDftToTbBands(rawSpin0, rawSpin1, compiled, scope = "frontier", nelec = 0) {
    let pool = (rawSpin0 || []).filter(r => Array.isArray(r) && r.length >= 2);
    if (compiled?.spinful && rawSpin1 && rawSpin1.length) {
      pool = pool.concat(rawSpin1.filter(r => Array.isArray(r) && r.length >= 2));
      pool.sort((a, b) => (a.reduce((s, v) => s + v, 0) / a.length) - (b.reduce((s, v) => s + v, 0) / b.length));
    }
    if (!pool.length) return { refBands: [], vbmIdx: 0, cbmIdx: 0, dftGapEv: 0, winMin: -3, winMax: 3.5 };

    const stats = pool.map(row => {
      let mn = Infinity, mx = -Infinity, sum = 0;
      for (let i = 0; i < row.length; i++) {
        const v = row[i];
        if (v < mn) mn = v;
        if (v > mx) mx = v;
        sum += v;
      }
      return { min: mn, max: mx, mean: sum / row.length };
    });

    // 1. Detect exact DFT VBM / CBM straddling E_F = 0 eV
    let vbmIdx = -1, bestGap = -1;
    for (let b = 0; b < stats.length - 1; b++) {
      if (stats[b].max <= 0.25 && stats[b + 1].min >= -0.25) {
        const g = stats[b + 1].min - stats[b].max;
        if (g > bestGap) { bestGap = g; vbmIdx = b; }
      }
    }
    if (vbmIdx < 0) {
      // Metallic / zero-gap fallback (e.g. Graphene Dirac cone at E=0)
      if (nelec > 0 && nelec < pool.length && Math.abs(nelec - Math.round(nelec)) < 0.05) {
        vbmIdx = Math.max(0, Math.min(pool.length - 2, Math.round(nelec) - 1));
      } else {
        vbmIdx = stats.findIndex(s => s.mean > 0) - 1;
        if (vbmIdx < 0) vbmIdx = Math.max(0, Math.floor(pool.length / 2) - 1);
      }
      bestGap = Math.max(0, (stats[vbmIdx + 1]?.min ?? 0) - (stats[vbmIdx]?.max ?? 0));
    }
    const cbmIdx = Math.min(pool.length - 1, vbmIdx + 1);

    // 2. Pair around TB Fermi filling nOccTB (zone-folded aware!)
    const tbN = compiled?.Nfold || compiled?.N || 6;
    const nOccTB = Math.max(1, Math.min(tbN - 1, compiled?.defaultFillingFolded || compiled?.defaultFilling || Math.floor(tbN / 2)));
    const nUnoccTB = Math.max(1, tbN - nOccTB);
    const spinMul = compiled?.spinful ? 2 : 1;

    let wantV, wantC;
    if (scope === "frontier") {
      wantV = tbN <= 4 ? nOccTB : Math.min(nOccTB, spinMul === 2 ? 2 : 2);
      wantC = tbN <= 4 ? nUnoccTB : Math.min(nUnoccTB, spinMul === 2 ? 2 : 2);
    } else if (scope === "neargap") {
      wantV = Math.min(nOccTB, spinMul === 2 ? 2 : 3);
      wantC = Math.min(nUnoccTB, spinMul === 2 ? 4 : 3);
    } else {
      wantV = nOccTB;
      wantC = nUnoccTB;
    }

    const pairs = [];
    const nVal = Math.min(wantV, nOccTB, vbmIdx + 1);
    for (let k = 0; k < nVal; k++) {
      const dIdx = vbmIdx - k;
      const tIdx = nOccTB - 1 - k;
      pairs.push({ tbBandIdx: tIdx, dftBandIdx: dIdx, weight: k < spinMul ? 2.0 : 1.0, energies: pool[dIdx] });
    }
    const nCond = Math.min(wantC, nUnoccTB, pool.length - cbmIdx);
    for (let k = 0; k < nCond; k++) {
      const dIdx = cbmIdx + k;
      const tIdx = nOccTB + k;
      pairs.push({ tbBandIdx: tIdx, dftBandIdx: dIdx, weight: k < spinMul ? 2.0 : 1.0, energies: pool[dIdx] });
    }
    pairs.sort((a, b) => a.tbBandIdx - b.tbBandIdx);

    let loE = Infinity, hiE = -Infinity;
    pairs.forEach(p => p.energies.forEach(e => { if (e < loE) loE = e; if (e > hiE) hiE = e; }));
    const winMin = Number.isFinite(loE) ? Number((loE - 0.35).toFixed(1)) : -3.0;
    const winMax = Number.isFinite(hiE) ? Number((hiE + 0.35).toFixed(1)) : 3.5;

    return { refBands: pairs, vbmIdx, cbmIdx, dftGapEv: Math.max(0, bestGap), winMin, winMax, totalDftBands: pool.length };
  }

  function realignFitRefBands(fitRefObj = STATE.fitRef) {
    if (!fitRefObj || !fitRefObj._rawBandsSpin0?.length) return;
    const comp = STATE.compiled || (() => { try { return global.TB_PHYSICS.compileModel(buildActiveSpec()); } catch (_) { return null; } })();
    const aligned = alignDftToTbBands(fitRefObj._rawBandsSpin0, fitRefObj._rawBandsSpin1, comp, STATE.fitOpts.bandScope || "frontier", fitRefObj._nelec || 0);
    fitRefObj.refBands = aligned.refBands;
    fitRefObj.dftGapEv = aligned.dftGapEv;
    const baseLbl = fitRefObj._baseLabel || fitRefObj.label.replace(/\s*\([^)]*bands[^)]*\)\s*$/, "");
    fitRefObj._baseLabel = baseLbl;
    fitRefObj.label = `${baseLbl} (${aligned.refBands.length}/${aligned.totalDftBands} bands × ${fitRefObj.ksFrac?.length || 0} k-pts${aligned.dftGapEv > 0.05 ? ` · DFT Eg=${aligned.dftGapEv.toFixed(2)} eV` : ""})`;
    STATE.fitOpts.eMin = aligned.winMin;
    STATE.fitOpts.eMax = aligned.winMax;
  }

  function buildFitRefFromCastepBandsObj(bObj, label, latticeAng = null, extraMeta = {}) {
    if (!bObj || !Array.isArray(bObj.kpoints) || bObj.kpoints.length < 2) return null;
    const kptsRaw = bObj.kpoints.slice();
    // CASTEP BS_KPOINT_PATH often omits duplicating the closing k-point (e.g. Γ…Γ or M…M).
    // If the final segment extrapolates in 1 equal step directly onto k#0 (modulo 1), close the loop cleanly!
    if (kptsRaw.length >= 3) {
      const k0 = kptsRaw[0].k || [0, 0, 0];
      const kn1 = kptsRaw[kptsRaw.length - 1].k || [0, 0, 0];
      const kn2 = kptsRaw[kptsRaw.length - 2].k || [0, 0, 0];
      const pred = [2 * kn1[0] - kn2[0], 2 * kn1[1] - kn2[1], 2 * (kn1[2] || 0) - (kn2[2] || 0)];
      const stepNorm = Math.hypot(kn1[0] - kn2[0], kn1[1] - kn2[1], (kn1[2] || 0) - (kn2[2] || 0));
      const modDiff = (a, b) => { let d = (a - b) - Math.round(a - b); return d; };
      const distToK0 = Math.hypot(modDiff(pred[0], k0[0]), modDiff(pred[1], k0[1]), modDiff(pred[2], k0[2] || 0));
      if (stepNorm > 1e-4 && distToK0 < 0.025) {
        kptsRaw.push({ k: [k0[0], k0[1], k0[2] || 0], w: kptsRaw[0].w || 1, e: kptsRaw[0].e });
      }
    }
    const ksFrac = kptsRaw.map(kp => [kp.k?.[0] || 0, kp.k?.[1] || 0, kp.k?.[2] || 0]);
    const nb0 = (kptsRaw[0]?.e?.[0] || []).length;
    if (!nb0) return null;
    const bandsSpin0 = Array.from({ length: nb0 }, (_, b) => kptsRaw.map(kp => kp.e[0][b]));
    let bandsSpin1 = null;
    if ((bObj.ns || 1) >= 2 && kptsRaw[0]?.e?.[1]?.length) {
      const nb1 = kptsRaw[0].e[1].length;
      bandsSpin1 = Array.from({ length: nb1 }, (_, b) => kptsRaw.map(kp => kp.e[1][b]));
    }
    const BOHR_ANG = 0.529177210903;
    const lat = latticeAng || (bObj.vecs_bohr?.length === 3 ? bObj.vecs_bohr.map(v => v.map(x => x * BOHR_ANG)) : null);
    const { kDist, ticks } = buildKDistAndTicksFromFracKs(ksFrac, lat);
    const refObj = {
      source: extraMeta.source || "castep",
      _baseLabel: label,
      label,
      exactKsFrac: true,
      kDist,
      ticks,
      ksFrac,
      _nelec: bObj.nelec || 0,
      _rawBandsSpin0: bandsSpin0,
      _rawBandsSpin1: bandsSpin1,
      refBands: [],
      folderStruct: extraMeta.folderStruct || null
    };
    realignFitRefBands(refObj);
    return refObj;
  }

  function buildFitRefFromXcdObj(xcdObj, label, extraMeta = {}) {
    if (!xcdObj || !Array.isArray(xcdObj.series) || !xcdObj.series.length || !STATE.bands) return null;
    const targetNk = STATE.bands.nk;
    const rawRows = [];
    xcdObj.series.forEach(ser => {
      (ser.segments || []).forEach(seg => {
        if (seg.length >= 4) rawRows.push(seg.map(pt => pt[1]));
      });
    });
    if (!rawRows.length) return null;
    const resampledAll = resampleBandRows(rawRows, targetNk);
    const refObj = {
      source: extraMeta.source || "castep_xcd",
      _baseLabel: label,
      label,
      exactKsFrac: false,
      kDist: [...STATE.bands.kDist],
      ticks: STATE.bands.ticks,
      ksFrac: STATE.bands.ksFrac.map(k => [...k]),
      _rawBandsSpin0: resampledAll,
      _rawBandsSpin1: null,
      refBands: [],
      folderStruct: extraMeta.folderStruct || null
    };
    realignFitRefBands(refObj);
    return refObj;
  }

  function buildFitRefFromVaspEigenval(vb, label, latticeAng = null, extraMeta = {}) {
    if (!vb || !Array.isArray(vb.bandsUp) || !vb.bandsUp.length) return null;
    const hasKs = Array.isArray(vb.kpts) && vb.kpts.length === (vb.bandsUp[0]?.length || 0);
    if (hasKs) {
      const ksFrac = vb.kpts.map(k => [k[0] || 0, k[1] || 0, k[2] || 0]);
      const built = buildKDistAndTicksFromFracKs(ksFrac, latticeAng);
      const ticks = (Array.isArray(vb.ticks) && vb.ticks.length >= 2)
        ? vb.ticks.map(t => ({ s: t.x != null ? t.x : (t.s || 0), label: t.label }))
        : built.ticks;
      const kDist = (Array.isArray(vb.kDist) && vb.kDist.length === ksFrac.length) ? vb.kDist : built.kDist;
      const refObj = {
        source: extraMeta.source || "vaspan",
        _baseLabel: label,
        label,
        exactKsFrac: true,
        kDist, ticks, ksFrac,
        _rawBandsSpin0: vb.bandsUp,
        _rawBandsSpin1: vb.bandsDn,
        refBands: [],
        folderStruct: extraMeta.folderStruct || null
      };
      realignFitRefBands(refObj);
      return refObj;
    }
    const resampledAll = resampleBandRows(vb.bandsUp, STATE.bands.nk);
    const refObj = {
      source: extraMeta.source || "vaspan",
      _baseLabel: label,
      label,
      exactKsFrac: false,
      kDist: [...STATE.bands.kDist],
      ticks: STATE.bands.ticks,
      ksFrac: STATE.bands.ksFrac.map(k => [...k]),
      _rawBandsSpin0: resampledAll,
      _rawBandsSpin1: vb.bandsDn ? resampleBandRows(vb.bandsDn, STATE.bands.nk) : null,
      refBands: [],
      folderStruct: extraMeta.folderStruct || null
    };
    realignFitRefBands(refObj);
    return refObj;
  }

  function parseVaspEigenvalFallback(text, kpointsText = "", efermi = 0, lattice = null) {
    if (global.VASPAN_PARSERS?.parseVaspEigenval) {
      const p = global.VASPAN_PARSERS.parseVaspEigenval(text, kpointsText, efermi, lattice);
      if (p && p.bandsUp?.length) return p;
    }
    const lines = String(text || "").split(/\r?\n/);
    if (lines.length < 8) return null;
    const head1 = lines[0].trim().split(/\s+/).map(Number);
    const ispin = head1[3] === 2 ? 2 : 1;
    const head5 = lines[5].trim().split(/\s+/).map(Number);
    const nk = head5[1] || 0, nb = head5[2] || 0;
    if (!nk || !nb) return null;
    const kpts = [];
    const bandsUp = Array.from({ length: nb }, () => []);
    const bandsDn = ispin === 2 ? Array.from({ length: nb }, () => []) : null;
    let idx = 6;
    for (let ik = 0; ik < nk && idx < lines.length; ik++) {
      while (idx < lines.length && !lines[idx].trim()) idx++;
      if (idx >= lines.length) break;
      const kp = lines[idx++].trim().split(/\s+/).map(parseFloat);
      kpts.push([kp[0] || 0, kp[1] || 0, kp[2] || 0]);
      for (let ib = 0; ib < nb && idx < lines.length; ib++) {
        const bp = lines[idx++].trim().split(/\s+/).map(parseFloat);
        bandsUp[ib].push((bp[1] || 0) - efermi);
        if (ispin === 2) bandsDn[ib].push((bp[2] || 0) - efermi);
      }
    }
    return { ispin, nk: kpts.length, nb, efermi, kpts, bandsUp, bandsDn };
  }

  // ==========================================================================
  // Auto-Recognition & Multi-Method TB Synthesis for Any Uploaded Crystal
  // ==========================================================================
  function renderRecognizedBanner() {
    const host = document.getElementById("tb-recognized-banner");
    if (!host) return;
    const uc = STATE.uploadedCrystal;
    if (!uc || !uc.recognition) {
      host.style.display = "none";
      host.innerHTML = "";
      return;
    }
    const r = uc.recognition;
    const methodOpts = (r.availableMethods || []).map(m =>
      `<option value="${esc(m.id)}" ${uc.activeMethod === m.id ? "selected" : ""}>${esc(m.label)}</option>`
    ).join("");
    const chipsHtml = (r.tags || []).map(t => `<span class="tb-recog-chip">${esc(t)}</span>`).join("") +
      (STATE.fitRef ? `<span class="tb-recog-chip tb-recog-chip-accent">📊 DFT Bands Loaded</span>` : "");

    host.style.display = "block";
    host.innerHTML = `
      <div class="tb-recog-banner">
        <div class="tb-recog-main">
          <span class="tb-recog-title">🔬 Recognized (${esc(uc.dftKind || "DFT")}): ${fmtMathHtml(r.familyLabel)}</span>
          ${chipsHtml}
        </div>
        <div class="tb-recog-actions">
          <label style="display:inline-flex;align-items:center;gap:5px;font-size:11.5px;font-weight:700;color:#334155;">
            TB Method:
            <select id="tb-recog-method-sel" class="castep-input" style="width:auto;padding:2px 7px;font-size:11.5px;">${methodOpts}</select>
          </label>
          ${r.hasHeavySOC && !STATE.pert.spinful
            ? `<button type="button" class="btn btn-outline btn-sm" id="tb-recog-enable-soc" title="Enable spinful atomic SOC (and Janus Rashba if applicable)">⚡ Enable SOC</button>`
            : ""}
          ${STATE.fitRef && STATE.activeSubTab !== "fit"
            ? `<button type="button" class="btn btn-primary btn-sm" id="tb-recog-goto-fit">🎯 Fit to DFT</button>`
            : ""}
          <button type="button" class="vp-mini-btn" id="tb-recog-dismiss" title="Dismiss banner">✕</button>
        </div>
      </div>
    `;

    document.getElementById("tb-recog-method-sel")?.addEventListener("change", (e) => {
      applyRecognizedTbMethod(e.target.value);
    });
    document.getElementById("tb-recog-enable-soc")?.addEventListener("click", () => {
      STATE.pert.spinful = true;
      STATE.pert.lambdaSoc = Number(Math.min(0.35, r.maxSoc || 0.08).toFixed(3));
      if (r.isJanus) STATE.pert.rashba = 0.04;
      const chk = document.getElementById("tb-chk-spinful");
      if (chk) chk.checked = true;
      const sl = document.getElementById("tb-rng-soc");
      if (sl) { sl.value = String(STATE.pert.lambdaSoc); document.getElementById("tb-val-soc").textContent = STATE.pert.lambdaSoc.toFixed(2); }
      if (r.isJanus) {
        const rs = document.getElementById("tb-rng-rashba");
        if (rs) { rs.value = "0.04"; document.getElementById("tb-val-rashba").textContent = "0.04"; }
      }
      renderRecognizedBanner();
      scheduleSolve({ immediate: true, includeAll: true });
      notify(`⚡ Enabled spinful SOC (λSO = ${STATE.pert.lambdaSoc} eV${r.isJanus ? ", Janus αR = 0.04 eV" : ""}) for ${r.formulaFull}!`, "success");
    });
    document.getElementById("tb-recog-goto-fit")?.addEventListener("click", () => switchSubTab("fit"));
    document.getElementById("tb-recog-dismiss")?.addEventListener("click", () => {
      STATE.uploadedCrystal = null;
      renderRecognizedBanner();
    });
  }

  function applyRecognizedTbMethod(methodId, opts = {}) {
    const uc = STATE.uploadedCrystal;
    if (!uc || !uc.struct) return;
    const M = global.TB_MODELS;
    const r = uc.recognition;
    const savedFitRef = opts.fitRef !== undefined ? opts.fitRef : STATE.fitRef;
    const keepTab = opts.targetTab || STATE.activeSubTab;
    uc.activeMethod = methodId;

    if (methodId === "effective_tmd_hetero") {
      selectModel("tmd_hetero_bilayer", null, { skipSolve: true });
      const h = r.recommendedHetero || { layer1: "MoSe2", layer2: "WS2", fold: r.supercellFold || [1, 1, 1], aPrim: r.aLen };
      STATE.params.layer1 = h.layer1;
      STATE.params.layer2 = h.layer2;
      STATE.params.heteroPair = `${h.layer1}_${h.layer2}`;
      STATE.params.a = Number((h.aPrim || r.aLen || 3.24).toFixed(4));
      STATE.params.hexAngle = r.hexAngle || 120;
      STATE.params.supercellFold = Array.isArray(h.fold) ? [...h.fold] : [1, 1, 1];
      STATE.params.spinful = Boolean(r.hasDftSoc);
      STATE.pert.spinful = Boolean(r.hasDftSoc);
      STATE.bandColorMode = r.hasDftSoc ? "spinZ" : "sublattice";
    } else if (methodId === "effective_ma2z4") {
      selectModel("mosi2n4_2d", null, { skipSolve: true });
      const matKey = (r.recommendedPresetKey && M.MA2Z4_PRESETS?.[r.recommendedPresetKey]) ? r.recommendedPresetKey : "MoSi2N4";
      const pr = M.MA2Z4_PRESETS?.[matKey] || {};
      STATE.params.material = matKey;
      STATE.params.lambdaSoc = pr.lambdaSoc ?? 0.065;
      STATE.params.deltaC = pr.deltaC ?? (matKey.startsWith("W") ? +0.028 : -0.012);
      STATE.params.rashba = r.isJanus ? (pr.rashba || 0.009) : 0.0;
      STATE.params.magZ = r.hasMagnetic ? 0.05 : 0;
      STATE.params.tScale = 1.0;
    } else if (methodId === "effective_perovskite") {
      selectModel("perovskite_3d", null, { skipSolve: true });
      const matKey = (r.recommendedPresetKey && M.PEROVSKITE_PRESETS?.[r.recommendedPresetKey]) ? r.recommendedPresetKey : "SrTiO3";
      const pr = M.PEROVSKITE_PRESETS?.[matKey] || {};
      STATE.params.oxide = matKey;
      STATE.params.Vpd_s = pr.Vpd_s ?? -2.20;
      STATE.params.Vpd_p = pr.Vpd_p ?? 1.15;
      STATE.params.dq = Number(((pr.eEg ?? 2.15) - (pr.eT2g ?? 0.60)).toFixed(2));
    } else if (methodId === "effective_tmd") {
      selectModel("tmd_3band", null, { skipSolve: true });
      const matKey = (r.recommendedPresetKey && M.TMD_TNN_PRESETS?.[r.recommendedPresetKey]) ? r.recommendedPresetKey : "MoS2";
      const tnnDef = M.TMD_TNN_PRESETS?.[matKey] || M.TMD_PRESETS?.[matKey] || {};
      STATE.params.material = matKey;
      STATE.params.a = Number(r.aLen.toFixed(4));
      STATE.params.hexAngle = r.hexAngle || 120;
      STATE.params.useTnn = true;
      Object.assign(STATE.params, tnnDef);
      // Realistic Janus TMD Ising CBM SOC (deltaC) & Rashba hopping t_R (alpha_R(Gamma) = 3*a*t_R ~ 0.077 eV*A for MoSSe!)
      if (r.isJanus) {
        STATE.params.deltaC = matKey.startsWith("W") ? +0.033 : -0.012;
        STATE.params.rashba = matKey.startsWith("W") ? 0.014 : 0.008;
      } else {
        STATE.params.deltaC = tnnDef.deltaC ?? (matKey.startsWith("W") ? +0.030 : -0.003);
        STATE.params.rashba = 0.0;
      }
      STATE.params.magZ = r.hasMagnetic ? 0.05 : 0.0;
      if (r.hexAngle === 60) {
        STATE.kPath = [
          { label: "M",  k: [0.5, 0, 0] },
          { label: "K",  k: [1 / 3, -1 / 3, 0] },
          { label: "Γ",  k: [0, 0, 0] },
          { label: "K'", k: [-1 / 3, 1 / 3, 0] },
          { label: "M",  k: [0.5, 0, 0] }
        ];
        STATE.inspectKFrac = [1 / 3, -1 / 3, 0];
      } else {
        STATE.kPath = [
          { label: "M",  k: [0.5, 0, 0] },
          { label: "K",  k: [1 / 3, 1 / 3, 0] },
          { label: "Γ",  k: [0, 0, 0] },
          { label: "K'", k: [-1 / 3, -1 / 3, 0] },
          { label: "M",  k: [0.5, 0, 0] }
        ];
        STATE.inspectKFrac = [1 / 3, 1 / 3, 0];
      }
    } else if (methodId === "effective_honeycomb") {
      selectModel("graphene_pz", null, { skipSolve: true });
      STATE.params.a = Number(r.aLen.toFixed(4));
      STATE.params.hexAngle = r.hexAngle || 120;
      if (r.formulaFull === "BN") STATE.params.delta = 2.20;
      if (r.hexAngle === 60) {
        STATE.kPath = [
          { label: "Γ",  k: [0, 0, 0] },
          { label: "M",  k: [0.5, 0, 0] },
          { label: "K",  k: [1 / 3, -1 / 3, 0] },
          { label: "Γ",  k: [0, 0, 0] }
        ];
        STATE.inspectKFrac = [1 / 3, -1 / 3, 0];
      } else {
        STATE.kPath = [
          { label: "Γ",  k: [0, 0, 0] },
          { label: "M",  k: [0.5, 0, 0] },
          { label: "K",  k: [1 / 3, 1 / 3, 0] },
          { label: "Γ",  k: [0, 0, 0] }
        ];
        STATE.inspectKFrac = [1 / 3, 1 / 3, 0];
      }
    } else if (methodId === "effective_zb") {
      selectModel("silicon_sp3s", null, { skipSolve: true });
      STATE.params.crystal = r.species.includes("Ga") ? "GaAs" : "Si";
    } else {
      const smartCut = opts.cutoff || M.guessSmartCutoff(uc.struct);
      STATE.customCutoff = smartCut;
      const basisMode = opts.basisMode || (methodId === "frontier_sk" ? "minimal" : "auto");
      const built = M.buildCustomModelFromStructure(uc.struct, {
        cutoff: smartCut,
        basisMode,
        tbMethod: methodId,
        recognition: r
      });
      selectModel("custom_crystal", built, { skipSolve: true });
      if (r.hasDftSoc) {
        STATE.pert.spinful = true;
        STATE.pert.lambdaSoc = Number(Math.min(0.25, r.maxSoc || 0.08).toFixed(3));
        if (r.isJanus) STATE.pert.rashba = 0.025;
      }
    }

    try { STATE.compiled = global.TB_PHYSICS.compileModel(buildActiveSpec()); } catch (_) {}

    // Preserve DFT reference bands, adopt exact DFT k-path ticks, and align VBM/CBM to new TB basis!
    if (savedFitRef) {
      STATE.fitRef = savedFitRef;
      STATE.fitResult = null;
      if (savedFitRef.ticks?.length >= 2 && savedFitRef.ticks.every(t => Array.isArray(t.k))) {
        STATE.kPath = savedFitRef.ticks.map(t => ({ label: t.label, k: [...t.k] }));
      }
      realignFitRefBands(STATE.fitRef);
    }

    renderSidebarDynamic();
    renderKpis();
    renderRecognizedBanner();
    switchSubTab(keepTab);
    scheduleSolve({ immediate: true });
    if (opts.autoRunFit && STATE.fitRef?.refBands?.length && keepTab === "fit") {
      STATE._autoApplyNextFit = true;
      setTimeout(() => runDftFitJob(), 90);
    }
  }

  function activateRecognizedCrystal(struct, opts = {}) {
    const M = global.TB_MODELS;
    const recognition = M.classifyCrystalStructure(struct, opts.dftMeta || {});
    const chosenMethod = opts.method || recognition.recommendedMethod || "universal_sk";
    STATE.uploadedCrystal = {
      struct,
      recognition,
      dftKind: opts.dftKind || "DFT",
      folderName: opts.folderName || struct.comment || recognition.formulaFull,
      activeMethod: chosenMethod,
      hasDftBands: Boolean(opts.fitRef)
    };
    applyRecognizedTbMethod(chosenMethod, {
      fitRef: opts.fitRef || null,
      basisMode: opts.basisMode,
      targetTab: opts.targetTab || (opts.fitRef ? "fit" : "bands"),
      autoRunFit: Boolean(opts.autoRunFit)
    });
    notify(`🔬 Recognized ${recognition.familyLabel} (${recognition.tags.join(" · ")}) — TB model ready across all 7 tabs!`, "success");
  }

  async function importDftCalculationFolder(files, targetMode = "full") {
    try {
      const firstPath = files[0]?.webkitRelativePath || files[0]?.name || "DFT_Folder";
      const folderName = firstPath.includes("/") ? firstPath.split("/")[0] : firstPath.replace(/\.[^.]+$/, "");

      const byDepth = [...files].sort((a, b) => {
        const da = (a.webkitRelativePath || a.name).split("/").length;
        const db = (b.webkitRelativePath || b.name).split("/").length;
        return da - db;
      });
      const findFile = (pred) => byDepth.find(f => pred(f.name.toLowerCase(), (f.webkitRelativePath || f.name).toLowerCase()));

      // 0. Check Wannier90 *_hr.dat directly
      const hrFile = findFile(n => n.endsWith("_hr.dat"));
      if (hrFile) {
        const w90 = global.TB_MODELS.parseWannier90HR(hrFile.name, await hrFile.text());
        STATE.uploadedCrystal = null;
        renderRecognizedBanner();
        selectModel("custom_crystal", w90);
        switchSubTab("bands");
        notify(`📁 Loaded Wannier90 folder "${folderName}" (${hrFile.name}: ${w90.numWann} orbitals, ${w90.nrpts} R-pts).`, "success");
        return;
      }

      // 1. Detect Crystal Structure (CONTCAR -> POSCAR -> *_BandStr.cell -> *.cell -> *.cif -> *.xsd)
      const structFile =
        findFile(n => n === "contcar" || n.endsWith(".contcar")) ||
        findFile(n => n === "poscar" || n.endsWith(".poscar") || n.endsWith(".vasp")) ||
        findFile(n => n.endsWith("_bandstr.cell")) ||
        findFile(n => n.endsWith(".cell")) ||
        findFile(n => n.endsWith(".cif")) ||
        findFile(n => n.endsWith(".xsd"));

      let folderStruct = null;
      if (structFile) {
        const txt = await structFile.text();
        if (structFile.name.toLowerCase().endsWith(".xsd") && typeof global.parseMaterialsStudioXsd === "function") {
          const x = global.parseMaterialsStudioXsd(txt, folderName);
          if (x?.vectors?.length === 3 && x?.atoms?.length) {
            folderStruct = { comment: folderName, lattice: x.vectors.map(r => [...r]), atoms: x.atoms.map(a => ({ el: a.element || "X", frac: [a.x || 0, a.y || 0, a.z || 0] })) };
          }
        } else {
          folderStruct = parseStructureText(structFile.name, txt);
          if (!folderStruct.comment || folderStruct.comment === "CASTEP") folderStruct.comment = folderName;
        }
      }

      // 2. Detect DFT Settings (.param / INCAR for SOC & spin polarization) + DFT Bands
      const paramFile = findFile(n => n.endsWith("_bandstr.param")) || findFile(n => n.endsWith(".param"));
      const incarFile = findFile(n => n === "incar" || n.endsWith(".incar"));
      const bandStrFile = findFile(n => n.endsWith("_bandstr.bands")) || findFile(n => n.endsWith(".bands") && !n.endsWith("_dos.bands") && !n.endsWith("_optics.bands"));
      const dosBandsFile = findFile(n => n.endsWith("_dos.bands") || n.endsWith(".bands"));
      const bandXcdFile = findFile(n => n.endsWith(".xcd") && /band/i.test(n));
      const eigenvalFile = findFile(n => n === "eigenval" || n.endsWith(".eigenval"));
      const kpointsFile = findFile(n => n === "kpoints");
      const doscarFile = findFile(n => n === "doscar");
      const outcarFile = findFile(n => n === "outcar");

      const dftKind = eigenvalFile || incarFile || (structFile && /poscar|contcar|vasp/i.test(structFile.name)) ? "VASP" : "CASTEP";
      let isSpinPolarized = false;
      let hasSOC = false;
      if (paramFile) {
        const pt = await paramFile.text();
        if (/spin_orbit_coupling\s*[:=]\s*true/i.test(pt) || /spin_treatment\s*[:=]\s*vector/i.test(pt)) hasSOC = true;
        if (/spin_polarized\s*[:=]\s*true/i.test(pt)) isSpinPolarized = true;
      }
      if (incarFile) {
        const it = await incarFile.text();
        if (/^\s*LSORBIT\s*=\s*\.?T/im.test(it)) hasSOC = true;
        if (/^\s*ISPIN\s*=\s*2\b/im.test(it)) isSpinPolarized = true;
      }

      let fitRef = null;

      if (bandStrFile || dosBandsFile) {
        const bf = bandStrFile || dosBandsFile;
        const bObj = parseCastepBandsFallback(await bf.text());
        if (bObj) {
          if ((bObj.ns || 1) >= 2) isSpinPolarized = true;
          fitRef = buildFitRefFromCastepBandsObj(bObj, `${dftKind}: ${folderName} (${bf.name})`, folderStruct?.lattice || null, { source: "castep_folder", folderStruct });
        }
      } else if (bandXcdFile && typeof global.parseCastepXcdXmlClient === "function") {
        const xObj = global.parseCastepXcdXmlClient(await bandXcdFile.text(), true);
        if (xObj) fitRef = buildFitRefFromXcdObj(xObj, `${dftKind}: ${folderName} (${bandXcdFile.name})`, { source: "castep_folder", folderStruct });
      } else if (eigenvalFile) {
        let efermi = 0;
        if (doscarFile) {
          const dLines = (await doscarFile.text()).split(/\r?\n/);
          const ef = parseFloat((dLines[5] || "").trim().split(/\s+/)[3]);
          if (Number.isFinite(ef)) efermi = ef;
        } else if (outcarFile) {
          const ot = await outcarFile.text();
          const ms = [...ot.matchAll(/E-fermi\s*:\s*([+-]?\d+\.?\d*)/gi)];
          if (ms.length) efermi = parseFloat(ms[ms.length - 1][1]) || 0;
        }
        const kpTxt = kpointsFile ? await kpointsFile.text() : "";
        const vb = parseVaspEigenvalFallback(await eigenvalFile.text(), kpTxt, efermi, folderStruct?.lattice || null);
        if (vb) {
          if (vb.ispin === 2) isSpinPolarized = true;
          fitRef = buildFitRefFromVaspEigenval(vb, `VASP: ${folderName} (EIGENVAL)`, folderStruct?.lattice || null, { source: "vasp_folder", folderStruct });
        }
      }

      if (!folderStruct && !fitRef) {
        notify(`No readable CASTEP (.cell/.bands/.xcd) or VASP (POSCAR/CONTCAR/EIGENVAL) files found in "${folderName}".`, "warning");
        return;
      }

      // 3. Auto-Recognize Uploaded Crystal, Apply Optimal TB Model & Auto-Run DFT Fit!
      if (folderStruct) {
        activateRecognizedCrystal(folderStruct, {
          dftKind,
          folderName,
          dftMeta: { hasSOC, isSpinPolarized, hasBands: Boolean(fitRef), dftKind, folderName },
          fitRef,
          targetTab: targetMode === "fit" || fitRef ? "fit" : "bands",
          autoRunFit: Boolean(fitRef)
        });
      } else if (fitRef) {
        STATE.fitRef = fitRef;
        STATE.fitResult = null;
        switchSubTab("fit");
        notify(`📁 Imported ${fitRef.label} into DFT-to-TB Fitting!`, "success");
      }
    } catch (err) {
      notify(`Folder import error: ${err.message}`, "error");
    }
  }

  async function pullExternalDftBands(source) {
    if (!STATE.bands) return;
    if (source === "vaspan") {
      const vState = global.VASPAN_STUDIO?.state;
      const ds = vState?.dataset;
      const vb = ds?.band || ds?.bands || vState?.parsed?.bands;
      if (!vb || !vb.bandsUp?.length) {
        notify("No active DFT bands found in VaspAn yet — open VaspAn (or load a VASP project/demo with EIGENVAL), or use '📁 Import CASTEP / VASP Folder'.", "warning");
        return;
      }
      const stSrc = vState.struct || ds?.struct;
      const vStruct = stSrc?.atoms?.length ? { comment: ds?.name || stSrc.comment || ds?.formula || "VASP", lattice: stSrc.lattice.map(r => [...r]), atoms: stSrc.atoms.map(a => ({ el: a.el || a.element, frac: [...a.frac] })) } : null;
      const fitRef = buildFitRefFromVaspEigenval(vb, `VaspAn: ${ds?.formula || ds?.name || stSrc?.comment || "VASP"}`, vStruct?.lattice || null, { source: "vaspan", folderStruct: vStruct });
      if (!fitRef) { notify("Could not extract VaspAn bands.", "warning"); return; }
      STATE.fitRef = fitRef;
      STATE.fitResult = null;
      renderFitTab(document.getElementById("tb-stage-body"));
      notify(`⚡ Pulled ${fitRef.label} from VaspAn!`, "success");
      return;
    }

    if (source === "castep") {
      const cs = global.CASTEP_STUDIO_STATE;
      let job = getActiveCastepJob();
      // Auto-hydrate local mounted CASTEP folder if .bands/.xcd wasn't parsed yet (e.g. CastAn stayed on 3D View)
      if (job && !job.bandstr_bands && !job.band_xcd && !job.dos_bands && job._fileMap && typeof global.hydrateCastepJobFromFileMap === "function") {
        try { await global.hydrateCastepJobFromFileMap(job, { fastFirst: false }); } catch (_) {}
      }
      // If active CastAn job is a GeomOpt without bands, check if another CastAn job in the same mounted workspace has BandStr!
      if (job && !job.bandstr_bands && !job.band_xcd && !job.dos_bands && Array.isArray(cs?.jobs)) {
        const alt = cs.jobs.find(j => j.id !== job.id && (j.bandstr_bands || j.band_xcd || j.dos_bands || j.has_band_dos));
        if (alt) {
          if (!alt.bandstr_bands && !alt.band_xcd && !alt.dos_bands && alt._fileMap && typeof global.hydrateCastepJobFromFileMap === "function") {
            try { await global.hydrateCastepJobFromFileMap(alt, { fastFirst: false }); } catch (_) {}
          }
          if (alt.bandstr_bands || alt.band_xcd || alt.dos_bands) job = alt;
        }
      }
      const cStruct = extractCastepStructureObj(cs, job);
      let fitRef = null;
      const jobTitle = job?.title || job?.material || cs?.structure?.formula || "CastAn";
      if (job?.bandstr_bands?.kpoints?.length) {
        fitRef = buildFitRefFromCastepBandsObj(job.bandstr_bands, `CastAn: ${jobTitle}`, cStruct?.lattice || null, { source: "castep", folderStruct: cStruct });
      } else if (job?.band_xcd?.series?.length) {
        fitRef = buildFitRefFromXcdObj(job.band_xcd, `CastAn: ${jobTitle}`, { source: "castep_xcd", folderStruct: cStruct });
      } else if (job?.dos_bands?.kpoints?.length) {
        fitRef = buildFitRefFromCastepBandsObj(job.dos_bands, `CastAn DOS.bands: ${jobTitle}`, cStruct?.lattice || null, { source: "castep_dos", folderStruct: cStruct });
      }
      if (!fitRef) {
        notify("No *_BandStr.bands or Band Structure .xcd found in the active CastAn job — click '📁 Import CASTEP / VASP Folder' to pick your CASTEP/VASP Energy/BandStr folder directly!", "warning");
        return;
      }
      STATE.fitRef = fitRef;
      STATE.fitResult = null;
      renderFitTab(document.getElementById("tb-stage-body"));
      notify(`📊 Pulled ${fitRef.label} directly from CastAn!`, "success");
    }
  }

  function parseUploadedDftBands(filename, text) {
    if (!STATE.bands) return;
    const low = (filename || "").toLowerCase();
    // 1. CASTEP .bands direct upload
    if (low.endsWith(".bands") || /Number of k-points/i.test(text.slice(0, 400))) {
      const bObj = parseCastepBandsFallback(text);
      if (!bObj) throw new Error("Failed to parse CASTEP .bands file.");
      const fitRef = buildFitRefFromCastepBandsObj(bObj, `CASTEP: ${filename}`);
      STATE.fitRef = fitRef; STATE.fitResult = null;
      renderFitTab(document.getElementById("tb-stage-body"));
      notify(`Loaded ${fitRef.label}!`, "success");
      return;
    }
    // 2. Materials Studio .xcd direct upload
    if (low.endsWith(".xcd") && typeof global.parseCastepXcdXmlClient === "function") {
      const xObj = global.parseCastepXcdXmlClient(text, true);
      if (!xObj) throw new Error("Failed to parse Materials Studio .xcd file.");
      const fitRef = buildFitRefFromXcdObj(xObj, `CASTEP XCD: ${filename}`);
      STATE.fitRef = fitRef; STATE.fitResult = null;
      renderFitTab(document.getElementById("tb-stage-body"));
      notify(`Loaded ${fitRef.label}!`, "success");
      return;
    }
    // 3. VASP EIGENVAL direct upload
    if (low === "eigenval" || low.endsWith(".eigenval") || (text.split(/\r?\n/).length > 8 && /^\s*\d+\s+\d+\s+\d+\s+[12]\s*$/.test(text.split(/\r?\n/)[0]))) {
      const vb = parseVaspEigenvalFallback(text, "", 0, STATE.compiled?.A || null);
      if (!vb) throw new Error("Failed to parse VASP EIGENVAL file.");
      const fitRef = buildFitRefFromVaspEigenval(vb, `VASP: ${filename}`);
      STATE.fitRef = fitRef; STATE.fitResult = null;
      renderFitTab(document.getElementById("tb-stage-body"));
      notify(`Loaded ${fitRef.label}!`, "success");
      return;
    }
    // 4. Generic CSV / TSV / .dat table (col 0 = k-dist, cols 1.. = band energies in eV)
    const lines = String(text || "").replace(/\r/g, "").split("\n").map(l => l.trim()).filter(Boolean);
    const rows = [];
    lines.forEach(l => {
      if (/^[#%]/.test(l)) return;
      const nums = l.split(/[\s,;]+/).map(parseFloat).filter(Number.isFinite);
      if (nums.length >= 2) rows.push(nums);
    });
    if (rows.length < 4) throw new Error("Could not parse numeric band columns (supported: CASTEP .bands, .xcd, VASP EIGENVAL, CSV/DAT).");
    const nCols = Math.min(...rows.map(r => r.length));
    const nB = Math.min(STATE.bands.nBands, nCols - 1);
    const bandArrays = Array.from({ length: nB }, (_, b) => rows.map(r => r[b + 1]));
    const resampled = resampleBandRows(bandArrays, STATE.bands.nk);
    STATE.fitRef = {
      source: "upload",
      label: `Uploaded ${filename} (${nB} bands × ${rows.length} k-pts)`,
      exactKsFrac: false,
      kDist: [...STATE.bands.kDist],
      ticks: STATE.bands.ticks,
      ksFrac: STATE.bands.ksFrac.map(k => [...k]),
      refBands: resampled.map((energies, bIdx) => ({ tbBandIdx: bIdx, energies }))
    };
    STATE.fitResult = null;
    renderFitTab(document.getElementById("tb-stage-body"));
    notify(`Loaded ${nB} reference DFT bands from ${filename}.`, "success");
  }

  function renderFitTab(stage) {
    const specs = getFittableParamSpecs();
    specs.forEach(p => {
      if (STATE.fitOpts.selectedKeys[p.key] === undefined) {
        STATE.fitOpts.selectedKeys[p.key] = !(p.key === "a" || p.key === "b");
      }
    });
    const fRes = STATE.fitResult;

    const paramRowsHtml = specs.length ? specs.map(p => {
      const checked = STATE.fitOpts.selectedKeys[p.key] !== false;
      const fitted = fRes?.fittedParams?.[p.key];
      return `
        <tr>
          <td style="text-align:center;"><input type="checkbox" class="tb-fit-chk" data-fkey="${esc(p.key)}" ${checked ? "checked" : ""} /></td>
          <td>${fmtMathHtml(p.label)}</td>
          <td class="tb-mono" style="text-align:right;">${p.val.toFixed(4)}</td>
          <td class="tb-mono" style="text-align:right;color:#64748b;">[${p.min}, ${p.max}]</td>
          <td class="tb-mono" style="text-align:right;font-weight:700;color:#0f766e;">${fitted != null ? fitted.toFixed(4) : "—"}</td>
        </tr>
      `;
    }).join("") : `<tr><td colspan="5" style="text-align:center;color:#64748b;">No tunable scalar parameters for this Wannier90 file.</td></tr>`;

    const overlayCard = buildPlotCard(
      "tb-canvas-fit-overlay",
      "(a) DFT vs TB Overlay",
      "tb-canvas tb-canvas-sq",
      `<div class="tb-card-slider-row">
        <span style="font-size:11.5px;color:#334155;" title="${esc(STATE.fitRef?.label || "Import CASTEP/VASP folder, pull CastAn/VaspAn, or run ±20% test")}">${STATE.fitRef ? `<strong>Ref:</strong> ${STATE.fitRef.source === "synthetic" ? fmtMathHtml(STATE.fitRef.label) : esc(STATE.fitRef.label)}` : "Import CASTEP/VASP folder, pull CastAn/VaspAn, or run ±20% test"}</span>
        <span id="tb-fit-status" style="margin-left:auto;flex-shrink:0;font-size:11px;color:#0f766e;font-weight:700;"></span>
      </div>`,
      `<div class="tb-readout-strip"><span>Shaded amber window = weighted energy region [E<sub>min</sub>, E<sub>max</sub>] • Box-Zoom • Right-click Copy</span></div>`
    );

    const convCard = buildPlotCard(
      "tb-canvas-fit-conv",
      "(b) RMSE Convergence (meV)",
      "tb-canvas tb-canvas-sq",
      `<div class="tb-card-slider-row">
        <span id="tb-fit-conv-head">${fRes ? `${esc(fRes.algorithmUsed || "Hybrid")} · Shift ΔE = <strong>${fRes.energyShift >= 0 ? "+" : ""}${fRes.energyShift.toFixed(3)} eV</strong> · ${fRes.evalCount} evals` : "Global Differential Evolution + Local Powell/Nelder–Mead Polish (Web Worker)"}</span>
      </div>`,
      `<div class="tb-readout-strip" id="tb-fit-summary-strip"><span>Target accuracy: &lt; 5 meV RMSE · High-symmetry &amp; Fermi-window weighted loss</span></div>`
    );

    stage.innerHTML = `
      <div class="tb-fit-toolbar">
        <div class="tb-fit-toolbar-row">
          <div class="tb-ctrl-group">
            <input type="file" id="tb-fit-file" accept=".bands,.xcd,.csv,.tsv,.dat,.txt,*" style="display:none;" />
            <button type="button" class="btn btn-primary btn-sm" id="tb-fit-folder" title="Select a CASTEP or VASP folder — auto-recognizes crystal, builds TB model & loads DFT bands">📁 CASTEP / VASP Folder</button>
            <button type="button" class="btn btn-outline btn-sm" id="tb-fit-castep" title="Pull active crystal & DFT bands from CastAn">📊 Pull CastAn</button>
            <button type="button" class="btn btn-outline btn-sm" id="tb-fit-vasp" title="Pull active crystal & DFT bands from VaspAn">⚡ Pull VaspAn</button>
            <button type="button" class="btn btn-outline btn-sm" id="tb-fit-upload" title="Upload CASTEP .bands, .xcd, VASP EIGENVAL, or CSV/DAT">📂 Band File</button>
            <button type="button" class="btn btn-outline btn-sm" id="tb-fit-synth" title="Perturb active model by ±20% to verify optimizer convergence">🧪 ±20% Test</button>
          </div>
          ${STATE.fitRef?.folderStruct && STATE.uploadedCrystal?.struct !== STATE.fitRef.folderStruct
            ? `<button type="button" class="btn btn-teal btn-sm" id="tb-fit-use-struct">🔬 Auto-Build TB from DFT Crystal</button>`
            : ""}
        </div>
        <div class="tb-fit-toolbar-row">
          <div class="tb-ctrl-group">
            <label style="font-size:11.5px;font-weight:600;color:#475569;">Optimizer:
              <select id="tb-fit-algo" class="castep-input" style="width:auto;padding:2px 6px;font-size:11.5px;">
                <option value="de_hybrid" ${(STATE.fitOpts.algorithm || "de_hybrid") === "de_hybrid" ? "selected" : ""}>DE Global + Local</option>
                <option value="de_only" ${STATE.fitOpts.algorithm === "de_only" ? "selected" : ""}>DE Global Only</option>
                <option value="local_fast" ${STATE.fitOpts.algorithm === "local_fast" ? "selected" : ""}>Fast Local (NM/Powell)</option>
              </select>
            </label>
            <label style="font-size:11.5px;font-weight:600;color:#475569;">Bands:
              <select id="tb-fit-scope" class="castep-input" style="width:auto;padding:2px 6px;font-size:11.5px;">
                <option value="frontier" ${(STATE.fitOpts.bandScope || "frontier") === "frontier" ? "selected" : ""}>Frontier (VBM+CBM)</option>
                <option value="neargap" ${STATE.fitOpts.bandScope === "neargap" ? "selected" : ""}>Near-Gap (6 Bands)</option>
                <option value="all" ${STATE.fitOpts.bandScope === "all" ? "selected" : ""}>All TB Bands</option>
              </select>
            </label>
            <label class="castep-chk-lbl" style="font-size:11.5px;"><input type="checkbox" id="tb-fit-autoshift" ${STATE.fitOpts.autoShift ? "checked" : ""} /> Auto E<sub>F</sub></label>
            <label class="castep-chk-lbl" style="font-size:11.5px;" title="Prevent artificial band swapping at crossings during fitting"><input type="checkbox" id="tb-fit-cross" ${STATE.fitOpts.crossingAware !== false ? "checked" : ""} /> Crossing-Safe</label>
            <label style="font-size:11.5px;font-weight:600;color:#475569;">Window:
              <input type="number" id="tb-fit-emin" class="castep-input-sm tb-mono" value="${STATE.fitOpts.eMin}" step="0.5" style="width:58px;" />…<input type="number" id="tb-fit-emax" class="castep-input-sm tb-mono" value="${STATE.fitOpts.eMax}" step="0.5" style="width:58px;" /> eV
            </label>
            <label style="font-size:11.5px;font-weight:600;color:#475569;">Iter:
              <input type="number" id="tb-fit-iter" class="castep-input-sm tb-mono" value="${STATE.fitOpts.maxIter}" min="40" max="500" step="20" style="width:52px;" />
            </label>
          </div>
          <div class="tb-ctrl-group">
            <button type="button" class="btn btn-primary btn-sm" id="tb-fit-run" ${STATE.fitBusy ? "disabled" : ""}>${STATE.fitBusy ? "⏳ Fitting..." : "🚀 Run Fit"}</button>
            <button type="button" class="btn btn-teal btn-sm" id="tb-fit-apply" ${fRes ? "" : "disabled"}>✓ Apply Fit</button>
          </div>
        </div>
      </div>

      <div class="vaspan-plot-grid-2">
        ${overlayCard}
        ${convCard}
      </div>

      <div id="tb-fit-progress-box" class="tb-fit-progress-box" style="display:${STATE.fitBusy ? "block" : "none"};">
        <div class="tb-fit-prog-top">
          <span class="tb-fit-prog-dot"></span>
          <strong id="tb-fit-prog-phase" class="tb-fit-prog-phase">Initializing DFT-to-TB Optimizer...</strong>
          <span id="tb-fit-prog-detail" class="tb-fit-prog-detail"></span>
          <span id="tb-fit-prog-time" class="tb-fit-prog-time tb-mono"></span>
          <button type="button" class="btn btn-outline btn-sm tb-btn-stop" id="tb-fit-prog-stop" title="Stop now and keep the best parameters found so far">⏹ Stop &amp; Keep Best</button>
        </div>
        <div class="tb-fit-prog-bar-row">
          <div class="tb-fit-prog-bar-wrap"><div id="tb-fit-prog-fill" class="tb-fit-prog-bar-fill" style="width:2%;"></div></div>
          <span id="tb-fit-prog-pct" class="tb-fit-prog-pct tb-mono">2%</span>
          <span id="tb-fit-prog-evals" class="tb-fit-prog-evals tb-mono">0 evals</span>
          <span id="tb-fit-prog-rmse" class="tb-fit-prog-rmse tb-mono">Evaluating baseline...</span>
        </div>
      </div>

      <div class="tb-fit-param-wrap">
        <table class="vaspan-data-table tb-kpath-table">
          <thead><tr><th style="width:36px;">Fit</th><th>Parameter (${specs.length})</th><th style="text-align:right;">Current</th><th style="text-align:right;">Bounds</th><th style="text-align:right;">Fitted Result</th></tr></thead>
          <tbody>${paramRowsHtml}</tbody>
        </table>
      </div>

      <div style="padding:0 12px 12px;">
        <div class="vaspan-plot-card" id="tb-val-scorecard-box"></div>
      </div>
    `;

    document.getElementById("tb-fit-synth")?.addEventListener("click", loadSyntheticBenchmarkFit);
    document.getElementById("tb-fit-vasp")?.addEventListener("click", () => pullExternalDftBands("vaspan"));
    document.getElementById("tb-fit-castep")?.addEventListener("click", () => pullExternalDftBands("castep"));
    document.getElementById("tb-fit-folder")?.addEventListener("click", () => {
      const inp = document.getElementById("tb-folder-dft");
      if (inp) { inp.dataset.targetMode = "fit"; inp.click(); }
    });
    document.getElementById("tb-fit-use-struct")?.addEventListener("click", () => {
      const fs = STATE.fitRef?.folderStruct;
      if (!fs) return;
      activateRecognizedCrystal(fs, {
        dftKind: STATE.fitRef.source?.includes("vasp") ? "VaspAn" : "CastAn",
        folderName: fs.comment,
        fitRef: STATE.fitRef,
        targetTab: "fit"
      });
    });
    document.getElementById("tb-fit-upload")?.addEventListener("click", () => document.getElementById("tb-fit-file")?.click());
    document.getElementById("tb-fit-file")?.addEventListener("change", (ev) => {
      const f = ev.target.files?.[0];
      if (!f) return;
      const rd = new FileReader();
      rd.onload = () => {
        try { parseUploadedDftBands(f.name, String(rd.result || "")); }
        catch (err) { notify(`Band upload error: ${err.message}`, "error"); }
      };
      rd.readAsText(f);
      ev.target.value = "";
    });
    stage.querySelectorAll(".tb-fit-chk").forEach(chk => {
      chk.addEventListener("change", () => { STATE.fitOpts.selectedKeys[chk.dataset.fkey] = chk.checked; });
    });
    document.getElementById("tb-fit-algo")?.addEventListener("change", e => { STATE.fitOpts.algorithm = e.target.value || "de_hybrid"; });
    document.getElementById("tb-fit-scope")?.addEventListener("change", e => {
      STATE.fitOpts.bandScope = e.target.value || "frontier";
      if (STATE.fitRef?._rawBandsSpin0?.length) {
        realignFitRefBands(STATE.fitRef);
        STATE.fitResult = null;
        renderFitTab(stage);
      }
    });
    document.getElementById("tb-fit-autoshift")?.addEventListener("change", e => { STATE.fitOpts.autoShift = e.target.checked; });
    document.getElementById("tb-fit-cross")?.addEventListener("change", e => { STATE.fitOpts.crossingAware = e.target.checked; });
    document.getElementById("tb-fit-emin")?.addEventListener("change", e => { STATE.fitOpts.eMin = parseFloat(e.target.value) || -3; drawFitCanvases(); });
    document.getElementById("tb-fit-emax")?.addEventListener("change", e => { STATE.fitOpts.eMax = parseFloat(e.target.value) || 3.5; drawFitCanvases(); });
    document.getElementById("tb-fit-iter")?.addEventListener("change", e => { STATE.fitOpts.maxIter = Math.max(40, Math.min(500, parseInt(e.target.value, 10) || 180)); });
    document.getElementById("tb-fit-run")?.addEventListener("click", runDftFitJob);
    document.getElementById("tb-fit-stop")?.addEventListener("click", stopDftFitJob);
    document.getElementById("tb-fit-prog-stop")?.addEventListener("click", stopDftFitJob);
    document.getElementById("tb-fit-apply")?.addEventListener("click", () => {
      applyFittedParamsToActiveModel(true);
    });

    drawFitCanvases();
    if (STATE.fitBusy) updateFitProgressUI();
    renderValidationScorecardBox();
  }

  function renderValidationScorecardBox() {
    const box = document.getElementById("tb-val-scorecard-box");
    if (!box) return;
    const v = STATE.validation;
    const busy = STATE.validationBusy;
    const scoreCls = !v ? "neutral" : (v.scorePct >= 80 ? "pass" : v.scorePct >= 55 ? "warn" : "fail");
    const fmtOrbs = (arr) => (arr && arr.length) ? arr.map(o => `${fmtOrbHtml(o.orb)} (${o.pct}%)`).join(", ") : "—";
    const fmtDeg = (arr) => (arr && arr.length) ? arr.slice(0, 4).map(d => `${esc(d.label)}:[${(d.multiplets || []).join(",")}]`).join(" · ") : "—";
    const hrInfo = v?.pillar4?.hrInfo;
    const offPathWarn = v ? v.pillar3.pathVsBzGapDiffMeV >= 80 : false;

    box.innerHTML = `
      <div class="vp-card-bar">
        <span class="vp-card-title">🔬 4-Pillar Scientific Validation Scorecard (Beyond RMSE)</span>
        <div class="vp-card-tools">
          ${v ? `<span class="tb-val-pill tb-val-${scoreCls}">${v.scorePct}% Verified (${v.passCount}/${v.totalCount})</span>` : ""}
          <button type="button" class="btn btn-primary btn-sm" id="tb-val-run-btn" style="padding:3px 10px;font-size:11.5px;" ${busy ? "disabled" : ""}>${busy ? "⏳ Checking 4 Pillars..." : "🔬 Run 4-Pillar Check"}</button>
        </div>
      </div>
      ${!v ? `
        <div style="padding:10px 12px;font-size:12px;color:#475569;display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;">
          <span>Audits <strong>(1)</strong> Band Gap &amp; m*, <strong>(2)</strong> VBM/CBM Orbital Fatband Character, <strong>(3)</strong> Out-of-Sample Full-BZ Uniform Mesh (off-path extrema &amp; wiggles), and <strong>(4)</strong> Hermiticity, Time-Reversal, Gauge Invariance, Degeneracies &amp; Real-Space H(R) Localization.</span>
        </div>
      ` : `
        <div class="tb-val-grid">
          <div class="tb-val-pillar">
            <div class="tb-val-phead"><span>1. Key Observables</span><span class="tb-val-pill tb-val-${v.pillar1.gapErrMeV == null || Math.abs(v.pillar1.gapErrMeV) < 35 ? "pass" : "warn"}">${v.pillar1.isMetal ? "Metal" : `E<sub>g</sub>=${v.pillar1.gapEv.toFixed(3)} eV`}</span></div>
            <div class="tb-val-prow"><span>Gap Type</span><strong>${v.pillar1.isMetal ? "Metallic" : (v.pillar1.isDirect ? "Direct" : "Indirect")}</strong></div>
            <div class="tb-val-prow"><span>m<sub>e</sub>* / m<sub>h</sub>* (m₀)</span><strong class="tb-mono">${v.pillar1.cbmMass != null ? v.pillar1.cbmMass.toFixed(2) : "—"} / ${v.pillar1.vbmMass != null ? v.pillar1.vbmMass.toFixed(2) : "—"}</strong></div>
            ${v.pillar1.gapErrMeV != null
              ? `<div class="tb-val-prow"><span>ΔE<sub>g</sub> vs DFT</span><strong class="tb-mono">${v.pillar1.gapErrMeV >= 0 ? "+" : ""}${v.pillar1.gapErrMeV} meV</strong></div>`
              : `<div class="tb-val-prow"><span>VBM / CBM</span><strong class="tb-mono">${v.pillar1.vbmE != null ? v.pillar1.vbmE.toFixed(2) : "—"} / ${v.pillar1.cbmE != null ? v.pillar1.cbmE.toFixed(2) : "—"} eV</strong></div>`}
          </div>
          <div class="tb-val-pillar">
            <div class="tb-val-phead"><span>2. Orbital Character</span><span class="tb-val-pill tb-val-pass">Fatbands</span></div>
            <div class="tb-val-prow"><span>VBM |c|²</span><strong>${fmtOrbs(v.pillar2.vbmOrbs)}</strong></div>
            <div class="tb-val-prow"><span>CBM |c|²</span><strong>${fmtOrbs(v.pillar2.cbmOrbs)}</strong></div>
            <div class="tb-val-prow"><span>Basis Size</span><strong class="tb-mono">${v.pillar2.nOrbitals}×${v.pillar2.nOrbitals}${v.pillar2.nonOrthogonal ? " (S≠I)" : ""}</strong></div>
          </div>
          <div class="tb-val-pillar">
            <div class="tb-val-phead"><span>3. Full-BZ Out-of-Sample</span><span class="tb-val-pill tb-val-${offPathWarn ? "warn" : "pass"}">${offPathWarn ? "Off-Path Gap" : "Clean BZ"}</span></div>
            <div class="tb-val-prow"><span>BZ Mesh (${esc(v.pillar3.meshLabel)})</span><strong class="tb-mono">E<sub>g</sub>=${v.pillar3.bzGapEv.toFixed(3)} eV</strong></div>
            <div class="tb-val-prow"><span>Path vs BZ ΔE<sub>g</sub></span><strong class="tb-mono">${v.pillar3.pathVsBzGapDiffMeV} meV</strong></div>
            <div class="tb-val-prow"><span>H(R) Decay</span><strong title="${esc(hrInfo?.localizationQuality || "")}">${esc(String(hrInfo?.localizationQuality || "—").split(" (")[0])} (${hrInfo?.nR || 0} R)</strong></div>
          </div>
          <div class="tb-val-pillar">
            <div class="tb-val-phead"><span>4. Symmetry &amp; Exactness</span><span class="tb-val-pill tb-val-${v.checks.hermiticityOk && v.checks.gaugeInvariantOk ? "pass" : "fail"}">${v.checks.hermiticityOk && v.checks.gaugeInvariantOk ? "Exact" : "Check"}</span></div>
            <div class="tb-val-prow"><span>|H−H†| / Gauge</span><strong class="tb-mono">${Number(v.pillar4.hermiticityErr).toExponential(0)} / ${Number(v.pillar4.gaugeErr).toExponential(0)}</strong></div>
            <div class="tb-val-prow"><span>TR |E(k)−E(−k)|</span><strong class="tb-mono">${v.pillar4.hasBrokenTR ? "Broken (M/B/φ)" : `${v.pillar4.trErrMeV} meV`}</strong></div>
            <div class="tb-val-prow"><span>Degeneracies</span><strong class="tb-mono" style="font-size:10.2px;">${fmtDeg(v.pillar4.degReports)}</strong></div>
          </div>
        </div>
      `}
    `;

    document.getElementById("tb-val-run-btn")?.addEventListener("click", runValidationScorecardJob);
  }

  function applyFittedParamsToActiveModel(showNotice = true) {
    if (!STATE.fitResult?.fittedParams) return;
    const fp = STATE.fitResult.fittedParams;
    if (STATE.modelId === "custom_crystal" && STATE.customModel?.struct) {
      if (fp.skScale != null) STATE.customModel.skScale = fp.skScale;
      const cs = Object.assign({ pp: 1, pd: 1, dd: 1 }, STATE.customModel.channelScales || {});
      if (fp.ppScale != null) cs.pp = fp.ppScale;
      if (fp.pdScale != null) cs.pd = fp.pdScale;
      if (fp.ddScale != null) cs.dd = fp.ddScale;
      STATE.customModel.channelScales = cs;
      Object.keys(fp).forEach(k => { if (k.startsWith("onsite_")) STATE.customModel.onsiteShift[k.slice(7)] = fp[k]; });
      STATE.customModel = global.TB_MODELS.buildCustomModelFromStructure(STATE.customModel.struct, {
        cutoff: STATE.customModel.cutoff,
        shellMode: STATE.customModel.shellMode || "1nn",
        overlapStrength: STATE.customModel.overlapStrength || 0,
        basisMode: STATE.customModel.basisMode,
        speciesBasis: STATE.customModel.speciesBasis, onsiteShift: STATE.customModel.onsiteShift,
        skScale: STATE.customModel.skScale, channelScales: cs,
        tbMethod: STATE.customModel.tbMethod, recognition: STATE.customModel.recognition
      });
    } else {
      Object.assign(STATE.params, fp);
    }
    renderSidebarDynamic();
    scheduleSolve({ immediate: true });
    if (STATE.activeSubTab === "fit") {
      const rows = document.querySelectorAll(".tb-fit-param-wrap tbody tr");
      const specs = getFittableParamSpecs();
      rows.forEach((tr, i) => {
        const sp = specs[i];
        if (sp && fp[sp.key] != null && tr.children[2]) tr.children[2].textContent = Number(fp[sp.key]).toFixed(4);
      });
    }
    if (showNotice) notify("✓ Applied fitted Tight-Binding parameters across all tabs!", "success");
  }

  function drawFitCanvases() {
    const fRes = STATE.fitResult;
    const isLivePerturbed = Boolean(fRes && !fRes.fittedOnRefKs && !fRes.fittedBands);
    const tbBands = fRes?.fittedBands || STATE.bands;
    const stEl = document.getElementById("tb-fit-status");
    // Update fitted column values without wiping table scroll
    if (fRes && document.getElementById("tb-fit-apply")) {
      document.getElementById("tb-fit-apply").disabled = false;
      const rows = document.querySelectorAll(".tb-fit-param-wrap tbody tr");
      const specs = getFittableParamSpecs();
      rows.forEach((tr, i) => {
        const sp = specs[i];
        if (sp && fRes.fittedParams[sp.key] != null) {
          const td = tr.children[4];
          if (td) td.textContent = fRes.fittedParams[sp.key].toFixed(4);
        }
      });
      const sumStrip = document.getElementById("tb-fit-summary-strip");
      if (sumStrip) {
        const mInfo = fRes.matrixDesc ? ` · ${esc(fRes.matrixDesc)}` : "";
        sumStrip.innerHTML = `<span>RMSE: <strong>${fRes.initialRmseMeV.toFixed(1)} → ${fRes.finalRmseMeV.toFixed(2)} meV</strong> · Shift ΔE = <strong>${fRes.energyShift >= 0 ? "+" : ""}${fRes.energyShift.toFixed(3)} eV</strong> · ${fRes.evalCount} evals${mInfo}</span>`;
      }
      const convHead = document.getElementById("tb-fit-conv-head");
      if (convHead && !STATE.fitBusy) {
        convHead.innerHTML = `${esc(fRes.algorithmUsed || "Hybrid")} · Shift ΔE = <strong>${fRes.energyShift >= 0 ? "+" : ""}${fRes.energyShift.toFixed(3)} eV</strong> · ${fRes.evalCount} evals`;
      }
    }
    let liveRmseMeV = null;
    if (document.getElementById("tb-canvas-fit-overlay") && tbBands) {
      let tbOnRefKs = fRes?.fittedOnRefKs || null;
      if (!tbOnRefKs && STATE.fitRef?.exactKsFrac && STATE.fitRef.ksFrac?.length && STATE.compiled) {
        try {
          tbOnRefKs = global.TB_PHYSICS.evalBandEnergiesAtFracKs(buildActiveSpec(), STATE.fitRef.ksFrac).map(a => Array.from(a));
          // Compute live RMSE against reference DFT bands using active shift!
          const shiftUse = fRes?.energyShift || 0;
          let sse = 0, cnt = 0;
          (STATE.fitRef.refBands || []).forEach(rb => {
            const br = tbOnRefKs[rb.tbBandIdx];
            if (!br) return;
            const n = Math.min(br.length, rb.energies.length);
            for (let ik = 0; ik < n; ik++) {
              const d = (br[ik] + shiftUse) - rb.energies[ik];
              if (Number.isFinite(d)) { sse += d * d; cnt++; }
            }
          });
          if (cnt > 0) liveRmseMeV = Math.sqrt(sse / cnt) * 1000;
        } catch (_) {}
      }
      global.TB_PLOTS.renderFitOverlayPlot("tb-canvas-fit-overlay", tbBands, STATE.fitRef, {
        energyShift: fRes?.energyShift || 0,
        eMin: STATE.fitOpts.eMin,
        eMax: STATE.fitOpts.eMax,
        tbOnRefKs
      });
    }
    if (stEl) {
      if (STATE.fitBusy) {
        const p = STATE.fitProgress;
        stEl.textContent = (p && p.bestRmseMeV != null) ? `${p.pct || 0}% · Live RMSE ${p.bestRmseMeV.toFixed(1)} meV` : "Optimizing...";
      } else if (isLivePerturbed && liveRmseMeV != null) stEl.textContent = `Live RMSE = ${liveRmseMeV.toFixed(1)} meV`;
      else if (fRes) stEl.textContent = `RMSE = ${fRes.finalRmseMeV.toFixed(2)} meV`;
      else stEl.textContent = "";
    }
    if (document.getElementById("tb-canvas-fit-conv")) {
      if (STATE.fitBusy && STATE.fitProgress) {
        const p = STATE.fitProgress;
        global.TB_PLOTS.renderFitConvergencePlot("tb-canvas-fit-conv", {
          isRunning: true,
          pct: p.pct || 0,
          phaseLabel: p.phaseLabel || "",
          initialRmseMeV: p.initialRmseMeV ?? 0,
          finalRmseMeV: p.bestRmseMeV ?? (p.initialRmseMeV ?? 0),
          history: p.history || []
        }, {});
      } else {
        global.TB_PLOTS.renderFitConvergencePlot("tb-canvas-fit-conv", fRes, {});
      }
    }
  }

  function updateTelemetryAndViews() {
    renderKpis();
    redrawActiveCanvases();
  }

  function switchSubTab(sub) {
    STATE.activeSubTab = sub;
    document.querySelectorAll("#tb-subtabs .castep-stage-tab[data-subtab]").forEach(b => b.classList.toggle("active", b.dataset.subtab === sub));
    if (STATE.uploadedCrystal) renderRecognizedBanner();
    renderSubTabStage();
    if (sub === "surf_dos" && (!STATE.surface || !STATE.dos)) scheduleSolve({ immediate: true, includeAll: true });
    else if (sub === "topology" && !STATE.topo) solveTopology();
    else if (sub === "ribbon" && !STATE.ribbon) solveRibbon();
    else if (sub === "optics" && !STATE.optics) solveOptics();
    else redrawActiveCanvases();
  }

  function initTightBindingTab() {
    if (!_initialized) {
      _initialized = true;
      buildRootDOM();
      selectModel("tmd_3band");
      window.addEventListener("resize", () => {
        const pane = document.getElementById("tab-tight-binding");
        if (pane && pane.classList.contains("active")) redrawActiveCanvases();
      });
    } else {
      setTimeout(() => redrawActiveCanvases(), 30);
    }
  }

  global.TB_STUDIO = {
    STATE,
    initTightBindingTab,
    selectModel,
    scheduleSolve,
    redrawActiveCanvases,
    switchSubTab,
    switchSidebarMode,
    togglePlotStyleBar,
    applyPlotPreset,
    updatePlotStyle,
    importDftCalculationFolder,
    pullExternalDftBands,
    activateRecognizedCrystal,
    applyRecognizedTbMethod,
    importTightBindingJson
  };
  global.initTightBindingTab = initTightBindingTab;
})(typeof window !== "undefined" ? window : globalThis);
