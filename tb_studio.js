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
  let _debounceTimer = null;

  const STATE = {
    activeSubTab: "bands", // builder | bands | surf_dos | topology | ribbon | optics | fit
    sidebarMode: "models", // models | pert
    modelId: "tmd_3band",
    customModel: null,
    customCutoff: 2.8,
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
    inspectKFrac: [1 / 3, -1 / 3, 0],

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
    // Standard physics symbols with underscores (e.g. λ_SO, α_R, M_z, ε_s, V_ssσ, E_g, E_F, ΔE_SO, c†_i, n_A, t_ab, Ω_n, σ_xy)
    s = s.replace(/c†_([A-Za-z0-9]+)/g, "c<sup>†</sup><sub>$1</sub>");
    s = s.replace(/([A-Za-zα-ωΑ-ΩΔεγλσΩτν])_([A-Za-z0-9α-ωΑ-Ω±−]+)/g, "$1<sub>$2</sub>");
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
      _worker = new Worker("tb_worker.js?v=406");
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
        efield: [0, 0, Number(STATE.pert.efieldZ) || 0],
        bzTesla: Number(STATE.pert.bzTesla) || 0
      }
    };
    if (STATE.modelId === "custom_crystal" && STATE.customModel) {
      return Object.assign({}, STATE.customModel.spec, extra);
    }
    const model = M.getModelById(STATE.modelId);
    const spec = model.build(STATE.params, extra);
    if (spec.spinful) extra.perturbations.spinful = true;
    return spec;
  }

  function selectModel(modelId, customObj = null) {
    const M = global.TB_MODELS;
    if (global.TB_PLOTS) global.TB_PLOTS.resetAllZooms();
    STATE.pickedPoint = null;
    STATE.surfContourE = null;
    STATE.dosTargetNe = null;

    if (modelId === "custom_crystal" && customObj) {
      STATE.modelId = "custom_crystal";
      STATE.customModel = customObj;
      STATE.params = {};
      STATE.kPath = customObj.kPath.map(p => ({ label: p.label, k: [...p.k] }));
      STATE.pert.spinful = false;
      STATE.bandColorMode = "orbital";
      STATE.surfBandIdx = Math.max(0, (customObj.spec.defaultFilling || 1) - 1);
      STATE.inspectKFrac = [...STATE.kPath[0].k];
    } else {
      const m = M.getModelById(modelId);
      STATE.modelId = m.id;
      STATE.params = M.getDefaultParamValues(m);
      STATE.kPath = m.defaultKPath.map(p => ({ label: p.label, k: [...p.k] }));
      STATE.pert.strain = { exx: 0, eyy: 0, ezz: 0, exy: 0 };
      STATE.pert.lambdaSoc = 0;
      STATE.pert.rashba = 0;
      STATE.pert.magX = 0;
      STATE.pert.magY = 0;
      STATE.pert.magZ = 0;
      STATE.pert.afm = false;
      STATE.pert.efieldZ = 0;
      STATE.pert.bzTesla = 0;
      const probeSpec = m.build(STATE.params, {});
      STATE.pert.spinful = Boolean(probeSpec.spinful);
      STATE.bandColorMode = probeSpec.spinful ? "spinZ" : (m.id === "graphene_sp3" || m.id === "silicon_sp3s" ? "orbital" : "standard");
      STATE.selectedOrb = "all";
      STATE.surfBandIdx = Math.max(0, (probeSpec.defaultFilling || 1) - 1);
      const kTick = STATE.kPath.find(t => t.label === "K") || STATE.kPath[0];
      STATE.inspectKFrac = [...kTick.k];
    }

    renderSidebarDynamic();
    renderSubTabStage();
    scheduleSolve({ immediate: true, includeAll: true });
  }

  // ---- Trigger Worker / Main-Thread Solve ----
  function scheduleSolve(opts = {}) {
    const run = () => {
      const spec = buildActiveSpec();
      try {
        STATE.compiled = global.TB_PHYSICS.compileModel(spec);
      } catch (e) {
        STATE.lastError = e.message || String(e);
        updateTelemetryAndViews();
        return;
      }

      const wantSurface = Boolean(opts.includeAll || STATE.activeSubTab === "surf_dos" || !STATE.surface);
      const wantDos = Boolean(opts.includeAll || STATE.activeSubTab === "surf_dos" || STATE.splitDos || !STATE.dos);
      const surfaceOpts = wantSurface ? { nGrid: STATE.surfNGrid, bandIdx: STATE.surfBandIdx } : null;
      const dosOpts = wantDos ? {
        mesh: STATE.compiled.dim === 1 ? 180 : STATE.compiled.dim === 3 ? Math.min(14, STATE.dosMesh) : STATE.dosMesh,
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

  // ---- K-Path Text Parser (preserves -X, -K, K', and custom (k1,k2,k3) coords!) ----
  function parseKPathString(text) {
    const dict = {
      "G": [0, 0, 0], "Γ": [0, 0, 0], "GAMMA": [0, 0, 0],
      "X": [0.5, 0, 0], "-X": [-0.5, 0, 0], "X'": [-0.5, 0, 0],
      "Y": [0, 0.5, 0], "-Y": [0, -0.5, 0],
      "M": [0.5, 0, 0], "-M": [-0.5, 0, 0],
      "K": [1 / 3, -1 / 3, 0], "K'": [-1 / 3, 1 / 3, 0], "-K": [-1 / 3, 1 / 3, 0], "K′": [-1 / 3, 1 / 3, 0],
      "W": [0.5, 0.25, 0.75], "L": [0.5, 0.5, 0.5], "U": [0.625, 0.25, 0.625], "Z": [0, 0, 0.5], "A": [0, 0, 0.5], "H": [1 / 3, -1 / 3, 0.5]
    };
    if (STATE.compiled && Math.abs(STATE.compiled.B[0][1]) < 1e-6 && Math.abs(STATE.compiled.B[1][0]) < 1e-6) {
      dict["M"] = [0.5, 0.5, 0];
      dict["-M"] = [-0.5, -0.5, 0];
    }
    if (STATE.compiled && STATE.compiled.dim === 3) {
      dict["X"] = [0.5, 0, 0.5];
      dict["-X"] = [-0.5, 0, -0.5];
      dict["K"] = [0.375, 0.375, 0.75];
      dict["-K"] = [-0.375, -0.375, -0.75];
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
      { label: "Γ–M–K–Γ", path: "Γ-M-K-Γ" },
      { label: "Γ–K–M–Γ", path: "Γ-K-M-Γ" },
      { label: "K'–Γ–K", path: "K'-Γ-K" }
    ];
  }

  // ---- Client-Side POSCAR / CIF Parser ----
  function parseStructureText(filename, text) {
    if ((filename || "").toLowerCase().endsWith(".cif") || text.includes("_cell_length_a")) return parseBasicCIF(filename, text);
    return parseBasicPOSCAR(filename, text);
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
              <span id="tb-status-pill-txt">Phase 1 • Web Worker Ready</span>
            </span>
          </div>
          <p style="margin:4px 0 0 0; font-size:12.5px; color:#475569;">
            100% client-side <code>Float64Array</code> Web Worker Bloch Hamiltonian solver with exact Slater–Koster
            <code>s/p/d/s*</code> integrals, non-orthogonal overlap <code>S(k)</code>, atomic &amp; Rashba SOC, mechanical strain scaling,
            interactive Box-Zoom &amp; 600 DPI publication exports.
          </p>
        </div>

        <div class="castep-header-actions">
          <input type="file" id="tb-file-struct" accept=".cif,.vasp,.poscar,.contcar,.txt,*" style="display:none" />
          <input type="file" id="tb-file-json" accept=".json" style="display:none" />
          <button type="button" class="btn btn-outline btn-sm castep-action-btn" id="tb-btn-from-lib" title="Build custom Slater-Koster TB model from Crystal Structures Library">💎 From Library</button>
          <button type="button" class="btn btn-outline btn-sm castep-action-btn" id="tb-btn-import-struct" title="Import POSCAR, CONTCAR, or CIF to auto-generate neighbor shells">📂 Import POSCAR / CIF</button>
          <button type="button" class="btn btn-outline btn-sm castep-action-btn" id="tb-btn-import-json" title="Import saved Tight-Binding Model JSON">📥 Import JSON</button>
          <button type="button" class="btn btn-outline btn-sm castep-action-btn" id="tb-btn-export-json" title="Save current model & parameters as JSON">💾 Export JSON</button>
          <button type="button" class="btn btn-primary btn-sm castep-action-btn" id="tb-btn-export-py" title="Export standalone NumPy + Matplotlib Python script">🐍 Export Python (.py)</button>
        </div>

        <div id="tb-lib-picker-bar" class="tb-lib-bar" style="display:none;"></div>
      </div>

      <!-- 4 KPI Telemetry Cards (Identical to CastAn & VaspAn) -->
      <div class="castep-kpi-grid" id="tb-kpi-grid"></div>

      <!-- Main Full-Page 2-Column Workbench (Identical to CastAn & VaspAn) -->
      <div class="castep-studio-workbench">
        <!-- LEFT SIDEBAR: Model Library + Live Hamiltonian Parameters + Perturbations -->
        <aside class="castep-jobs-sidebar">
          <div class="castep-sidebar-head">
            <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; flex-wrap:nowrap;">
              <span style="font-weight:800; font-size:13px; color:#0f172a; white-space:nowrap;">🕸️ TB Model Library</span>
              <span class="badge badge-blue" id="tb-basis-badge" style="white-space:nowrap;flex-shrink:0;">12 models</span>
            </div>
            <div class="castep-sb-mode-tabs" role="tablist">
              <button type="button" id="tb-sb-tab-models" class="castep-sb-mode-btn active" role="tab">
                📚 Models <span class="castep-sb-count-chip">12</span>
              </button>
              <button type="button" id="tb-sb-tab-pert" class="castep-sb-mode-btn" role="tab">
                ⚡ Strain &amp; Fields
              </button>
            </div>
            <div id="tb-sb-search-wrap" style="margin-top:7px;">
              <input type="text" id="tb-model-search" class="castep-input" placeholder="Filter models (TMD, Graphene, Si, SSH, Haldane...)" style="font-size:12px;" />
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
                    <option value="harrison">Harrison (r₀/r)^η</option>
                    <option value="exponential">Exponential</option>
                    <option value="gaussian_power">Gaussian–Power</option>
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
          <!-- Balanced 2-Row 4+4 Stage Tabs Bar -->
          <div class="castep-stage-tabs castep-stage-tabs-2row" id="tb-subtabs">
            <div class="castep-stage-tabs-row">
              <button type="button" class="castep-stage-tab" data-subtab="builder">🏗️ Model &amp; Lattice</button>
              <button type="button" class="castep-stage-tab active" data-subtab="bands">📈 Band Structure &amp; m*</button>
              <button type="button" class="castep-stage-tab" data-subtab="surf_dos">🗺️ 2D/3D BZ &amp; DOS</button>
              <button type="button" class="castep-stage-tab" data-subtab="topology">🌀 Topology &amp; Berry <span class="tb-phase-tag">P2</span></button>
            </div>
            <div class="castep-stage-tabs-row">
              <button type="button" class="castep-stage-tab" data-subtab="ribbon">📏 Nanoribbons &amp; Edge <span class="tb-phase-tag">P2</span></button>
              <button type="button" class="castep-stage-tab" data-subtab="optics">🌈 Optical &amp; CD <span class="tb-phase-tag">P3</span></button>
              <button type="button" class="castep-stage-tab" data-subtab="fit">🎯 DFT-to-TB Fitting <span class="tb-phase-tag">P3</span></button>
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

  function bindGlobalShellEvents() {
    document.getElementById("tb-sb-tab-models")?.addEventListener("click", () => switchSidebarMode("models"));
    document.getElementById("tb-sb-tab-pert")?.addEventListener("click", () => switchSidebarMode("pert"));

    document.querySelectorAll("#tb-subtabs .castep-stage-tab[data-subtab]").forEach(btn => {
      btn.addEventListener("click", () => {
        STATE.activeSubTab = btn.dataset.subtab;
        document.querySelectorAll("#tb-subtabs .castep-stage-tab[data-subtab]").forEach(b => b.classList.toggle("active", b === btn));
        renderSubTabStage();
        if (STATE.activeSubTab === "surf_dos" && (!STATE.surface || !STATE.dos)) {
          scheduleSolve({ immediate: true, includeAll: true });
        } else {
          redrawActiveCanvases();
        }
      });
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

    const bindPert = (id, handler) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener("input", () => {
        handler(el);
        scheduleSolve({ includeAll: STATE.activeSubTab === "surf_dos" });
      });
    };
    bindPert("tb-chk-spinful", el => { STATE.pert.spinful = el.checked; });
    bindPert("tb-sel-scaling", el => { STATE.pert.scalingLaw = el.value; });
    bindPert("tb-sel-gauge", el => { STATE.pert.gauge = el.value; });
    bindPert("tb-rng-exx", el => { STATE.pert.strain.exx = parseFloat(el.value); document.getElementById("tb-val-exx").textContent = `${STATE.pert.strain.exx.toFixed(1)}%`; });
    bindPert("tb-rng-eyy", el => { STATE.pert.strain.eyy = parseFloat(el.value); document.getElementById("tb-val-eyy").textContent = `${STATE.pert.strain.eyy.toFixed(1)}%`; });
    bindPert("tb-rng-exy", el => { STATE.pert.strain.exy = parseFloat(el.value); document.getElementById("tb-val-exy").textContent = `${STATE.pert.strain.exy.toFixed(1)}%`; });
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
    document.getElementById("tb-btn-import-struct")?.addEventListener("click", () => document.getElementById("tb-file-struct")?.click());
    document.getElementById("tb-btn-import-json")?.addEventListener("click", () => document.getElementById("tb-file-json")?.click());

    document.getElementById("tb-file-struct")?.addEventListener("change", (ev) => {
      const f = ev.target.files?.[0];
      if (!f) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const struct = parseStructureText(f.name, String(reader.result || ""));
          const built = global.TB_MODELS.buildCustomModelFromStructure(struct, { cutoff: STATE.customCutoff });
          built.struct = struct;
          selectModel("custom_crystal", built);
          switchSubTab("builder");
          notify(`Built custom Slater–Koster TB model from ${f.name} (${built.spec.sites.length} sites, ${built.spec.hoppings.length} bonds).`, "success");
        } catch (err) {
          notify(`Structure parse error: ${err.message}`, "error");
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
          const parsed = JSON.parse(String(reader.result || "{}"));
          if (parsed.spec && parsed.spec.lattice && parsed.spec.sites) {
            selectModel("custom_crystal", {
              id: "custom_crystal", name: parsed.name || f.name.replace(/\.json$/i, ""),
              dim: parsed.spec.dim || 2, kPath: parsed.kPath || global.TB_MODELS.KPATHS.hex2d_valley, spec: parsed.spec
            });
            notify(`Imported Tight-Binding JSON: ${f.name}`, "success");
          } else if (parsed.modelId && parsed.params) {
            selectModel(parsed.modelId);
            Object.assign(STATE.params, parsed.params);
            if (parsed.pert) Object.assign(STATE.pert, parsed.pert);
            renderSidebarDynamic();
            scheduleSolve({ immediate: true, includeAll: true });
            notify(`Restored model preset from ${f.name}`, "success");
          } else {
            throw new Error("Unrecognized Tight-Binding JSON schema.");
          }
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
        params: STATE.params, pert: STATE.pert, kPath: STATE.kPath, spec: buildActiveSpec()
      };
      global.TB_PLOTS.downloadBlob(JSON.stringify(payload, null, 2), `tb_${STATE.modelId}.json`, "application/json");
      notify("💾 Exported Tight-Binding model JSON.", "success");
    });

    document.getElementById("tb-btn-export-py")?.addEventListener("click", () => {
      if (!STATE.compiled) return;
      const py = global.TB_MODELS.generatePythonScript(getActiveModelTitle(), STATE.compiled, STATE.kPath);
      global.TB_PLOTS.downloadBlob(py, `tb_${STATE.modelId}.py`, "text/x-python;charset=utf-8");
      notify("🐍 Exported reproducible NumPy + Matplotlib Python script.", "success");
    });
  }

  function toggleCrystalLibraryPicker() {
    const bar = document.getElementById("tb-lib-picker-bar");
    if (!bar) return;
    STATE.libPickerOpen = !STATE.libPickerOpen;
    if (!STATE.libPickerOpen) { bar.style.display = "none"; return; }

    const structs = [];
    if (Array.isArray(global.appData?.structures)) {
      global.appData.structures.forEach((s, i) => {
        if (s && (s.cif || s.poscar || s.content)) structs.push({ id: `app_${i}`, name: s.name || s.formula || `Structure ${i + 1}`, raw: s.cif || s.poscar || s.content, fmt: s.cif ? "cif" : "poscar" });
      });
    }
    if (Array.isArray(global.VASPAN_DEMOS)) {
      global.VASPAN_DEMOS.forEach((d, i) => {
        if (d.poscar) structs.push({ id: `vasp_${i}`, name: `VASP Demo: ${d.title || d.name}`, raw: d.poscar, fmt: "poscar" });
      });
    }
    if (!structs.length) {
      structs.push({
        id: "builtin_mos2", name: "Built-in Monolayer MoS2 (2H, 3 atoms)", fmt: "poscar",
        raw: "MoS2 2H Monolayer\n1.0\n3.190 0.0 0.0\n-1.595 2.7626 0.0\n0.0 0.0 18.0\nMo S\n1 2\nDirect\n0.333333 0.666667 0.500000\n0.666667 0.333333 0.412500\n0.666667 0.333333 0.587500\n"
      });
    }

    bar.style.display = "flex";
    bar.innerHTML = `
      <span style="font-size:12px;font-weight:700;color:#334155;">💎 Crystal Library → Custom Slater–Koster TB:</span>
      <select class="castep-input" id="tb-lib-select" style="max-width:320px;">
        ${structs.map((s, i) => `<option value="${i}">${esc(s.name)}</option>`).join("")}
      </select>
      <label style="font-size:11.5px;color:#475569;font-weight:600;">Cutoff (Å):
        <input type="number" id="tb-lib-cutoff" value="${STATE.customCutoff}" min="1.2" max="6.0" step="0.1" class="castep-input-sm" style="width:62px;" />
      </label>
      <button type="button" class="btn btn-primary btn-sm" id="tb-lib-build-btn">Build Custom SK</button>
      <button type="button" class="btn btn-outline btn-sm" id="tb-lib-close-btn">✕ Close</button>
    `;
    document.getElementById("tb-lib-close-btn")?.addEventListener("click", () => { STATE.libPickerOpen = false; bar.style.display = "none"; });
    document.getElementById("tb-lib-build-btn")?.addEventListener("click", () => {
      const idx = parseInt(document.getElementById("tb-lib-select").value, 10) || 0;
      STATE.customCutoff = parseFloat(document.getElementById("tb-lib-cutoff").value) || 2.8;
      const chosen = structs[idx];
      try {
        const parsed = parseStructureText(chosen.fmt === "cif" ? "lib.cif" : "POSCAR", chosen.raw);
        parsed.comment = chosen.name;
        const built = global.TB_MODELS.buildCustomModelFromStructure(parsed, { cutoff: STATE.customCutoff });
        built.struct = parsed;
        selectModel("custom_crystal", built);
        STATE.libPickerOpen = false;
        bar.style.display = "none";
        notify(`Loaded ${chosen.name} into Custom SK Builder (${built.spec.hoppings.length} neighbor bonds).`, "success");
      } catch (err) {
        notify(`Library load failed: ${err.message}`, "error");
      }
    });
  }

  function getActiveModelTitle() {
    if (STATE.modelId === "custom_crystal" && STATE.customModel) return STATE.customModel.name;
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
        if (mid === "custom_crystal" && STATE.customModel) selectModel("custom_crystal", STATE.customModel);
        else selectModel(mid);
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
    const setSl = (rId, vId, val, txt) => {
      const r = document.getElementById(rId), v = document.getElementById(vId);
      if (r) r.value = String(val);
      if (v) v.textContent = txt;
    };
    setSl("tb-rng-exx", "tb-val-exx", STATE.pert.strain.exx, `${STATE.pert.strain.exx.toFixed(1)}%`);
    setSl("tb-rng-eyy", "tb-val-eyy", STATE.pert.strain.eyy, `${STATE.pert.strain.eyy.toFixed(1)}%`);
    setSl("tb-rng-exy", "tb-val-exy", STATE.pert.strain.exy, `${STATE.pert.strain.exy.toFixed(1)}%`);

    if (STATE.modelId === "custom_crystal" && STATE.customModel) {
      presetHost.innerHTML = "";
      paramHost.innerHTML = `
        <div class="tb-param-row">
          <div class="tb-param-top"><span>Neighbor cutoff radius (Å)</span><span class="tb-param-val" id="tb-cust-cut-val">${STATE.customCutoff.toFixed(2)} Å</span></div>
          <input type="range" class="tb-range" id="tb-cust-cut-rng" min="1.3" max="5.0" step="0.1" value="${STATE.customCutoff}" />
        </div>
      `;
      document.getElementById("tb-cust-cut-rng")?.addEventListener("input", (e) => {
        STATE.customCutoff = parseFloat(e.target.value);
        document.getElementById("tb-cust-cut-val").textContent = `${STATE.customCutoff.toFixed(2)} Å`;
        if (STATE.customModel.struct) {
          const rebuilt = M.buildCustomModelFromStructure(STATE.customModel.struct, { cutoff: STATE.customCutoff });
          rebuilt.struct = STATE.customModel.struct;
          STATE.customModel = rebuilt;
          scheduleSolve({ includeAll: true });
          if (STATE.activeSubTab === "builder") renderBuilderTables();
        }
      });
      refCard.innerHTML = `<div class="tb-ref-box"><div class="tb-formula-line">Custom Slater–Koster Crystal</div><div>${esc(STATE.customModel.name)} (${STATE.customModel.spec.sites.length} sites, ${STATE.customModel.spec.hoppings.length} bonds)</div></div>`;
      return;
    }

    const model = M.getModelById(STATE.modelId);
    let presetHtml = "";
    if (model.id === "tmd_3band") {
      Object.entries(M.TMD_PRESETS).forEach(([k, v]) => {
        const act = (STATE.params.material || "MoS2") === k;
        presetHtml += `<button type="button" class="vaspan-preset-btn ${act ? "active" : ""}" style="padding:4px 8px;width:auto;" data-tmd="${k}">${esc(v.label.split(" ")[0])}</button>`;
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
        STATE.params.material = key;
        if (M.TMD_PRESETS[key]) STATE.params.lambdaSoc = M.TMD_PRESETS[key].lambdaSoc;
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
    if (basisBadge && comp) basisBadge.textContent = `${comp.N}×${comp.N} ${comp.spinful ? "Spinful" : "Spinless"}`;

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
        <div class="castep-kpi-val">${fmtMathHtml(getActiveModelTitle())}</div>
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

  // ---- Render Active Stage Pane ----
  function renderSubTabStage() {
    const stage = document.getElementById("tb-stage-body");
    if (!stage) return;
    if (STATE.activeSubTab === "builder") renderBuilderTab(stage);
    else if (STATE.activeSubTab === "bands") renderBandsTab(stage);
    else if (STATE.activeSubTab === "surf_dos") renderSurfDosTab(stage);
    else if (STATE.activeSubTab === "topology") {
      stage.innerHTML = `<div class="tb-phase-preview">
        <h3>🌀 Topology, Berry Curvature &amp; Chern Number (Scheduled for Phase 2)</h3>
        <p>Will compute gauge-invariant Berry curvature Ω<sub>n</sub>(k) via Kubo velocity formula &amp; Fukui–Hatsugai–Suzuki plaquette integration, quantized Chern number C (Haldane C = ±1), Anomalous Hall σ<sub>xy</sub>(E<sub>F</sub>), and Spin/Valley Hall conductivity + Wannier90 (*_hr.dat) importer.</p>
        <div class="tb-phase-list"><span class="tb-phase-chip">Fukui–Hatsugai–Suzuki Chern C</span><span class="tb-phase-chip">Kubo Ω<sub>n</sub>(k) 2D Map</span><span class="tb-phase-chip">Hall σ<sub>xy</sub>(E<sub>F</sub>)</span><span class="tb-phase-chip">Wannier90 (*_hr.dat)</span></div>
      </div>`;
    } else if (STATE.activeSubTab === "ribbon") {
      stage.innerHTML = `<div class="tb-phase-preview">
        <h3>📏 Nanoribbons, Slabs &amp; Topological Edge States (Scheduled for Phase 2)</h3>
        <p>Will build open-boundary finite-width nanoribbons (N = 4–40 unit cells) for Zigzag/Armchair graphene, SSH zero modes, Haldane chiral edge modes, and Kane–Mele helical edge states with edge-localization fat-band coloring and real-space |ψ<sub>n</sub>(y)|² profiles.</p>
        <div class="tb-phase-list"><span class="tb-phase-chip">Zigzag &amp; Armchair Ribbons</span><span class="tb-phase-chip">Edge-Localization Coloring</span><span class="tb-phase-chip">SSH Zero Modes</span><span class="tb-phase-chip">Chiral &amp; Helical Edge Modes</span></div>
      </div>`;
    } else if (STATE.activeSubTab === "optics") {
      stage.innerHTML = `<div class="tb-phase-preview">
        <h3>🌈 Optical Conductivity &amp; Valley Circular Dichroism (Scheduled for Phase 3)</h3>
        <p>Will evaluate Kubo–Greenwood interband conductivity Re σ<sub>xx</sub>(ω), dielectric ε<sub>2</sub>(ω), absorption α(ω), and k-resolved valley circular dichroism η(k) across the 1st BZ for monolayer &amp; Janus TMDs.</p>
        <div class="tb-phase-list"><span class="tb-phase-chip">Kubo–Greenwood σ(ω)</span><span class="tb-phase-chip">Valley Circular Dichroism η(k)</span><span class="tb-phase-chip">Joint DOS</span></div>
      </div>`;
    } else if (STATE.activeSubTab === "fit") {
      stage.innerHTML = `<div class="tb-phase-preview">
        <h3>🎯 DFT-to-TB Parameter Fitting Workbench (Scheduled for Phase 3)</h3>
        <p>Will import reference DFT bands directly from CastAn (CASTEP .bands), VaspAn (VASP EIGENVAL), or CSV, overlay DFT vs TB live, and optimize Slater–Koster integrals &amp; SOC in the Web Worker with Nelder–Mead / Powell RMS minimization.</p>
        <div class="tb-phase-list"><span class="tb-phase-chip">CastAn &amp; VaspAn Band Bridge</span><span class="tb-phase-chip">Nelder–Mead / Powell Fit</span><span class="tb-phase-chip">Export wannier90_hr.dat</span></div>
      </div>`;
    }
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
      STATE.latView.mode === "bz" ? "1st Brillouin Zone & k-Path" : "3D Real-Space Lattice & Hopping Bonds",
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
          <div class="vp-card-bar"><span class="vp-card-title">Atomic Sites &amp; Orbital Basis (eV)</span></div>
          <div class="tb-table-scroll" id="tb-sites-table-box"></div>
        </div>
        <div class="vaspan-plot-card">
          <div class="vp-card-bar"><span class="vp-card-title">Compiled Real-Space Hopping Channels (Å, eV)</span></div>
          <div class="tb-table-scroll" id="tb-hops-table-box"></div>
        </div>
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
    let sHtml = `<table class="vaspan-data-table"><thead><tr><th>#</th><th>Site / Species</th><th>Fractional (x, y, z)</th><th>Orbitals &amp; ε₀ (eV)</th></tr></thead><tbody>`;
    comp.sites.forEach((s, i) => {
      const orbs = comp.orbitals.filter(o => o.siteIdx === i);
      sHtml += `<tr><td>${i + 1}</td><td><strong>${esc(s.label)}</strong> (${esc(s.species)})</td><td class="tb-mono">(${s.frac.map(v => v.toFixed(3)).join(", ")})</td><td class="tb-mono">${orbs.map(o => `${fmtOrbHtml(o.orb)}:${o.onsite.toFixed(2)}`).join(", ")}</td></tr>`;
    });
    sBox.innerHTML = sHtml + `</tbody></table>`;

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

    box.innerHTML = `
      <div class="tb-kpath-editor-head">
        <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
          <strong style="font-size:12px;color:#0f172a;">✏️ Interactive k-Path Coordinates (Fractional b<sub>1</sub>, b<sub>2</sub>, b<sub>3</sub>)</strong>
          <span style="font-size:11px;color:#64748b;">Accepts decimals or exact fractions (e.g. <code>1/3</code>, <code>-1/3</code>, <code>3/8</code>)</span>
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
      <!-- CastAn / VaspAn Electronic Metric Strip -->
      <div class="vaspan-metric-strip" id="tb-band-metric-strip"></div>

      <!-- Pane Controls Bar -->
      <div class="tb-pane-controls">
        <div class="tb-ctrl-group">
          <select class="castep-input" id="tb-band-colormode" style="width:auto;font-size:12px;">
            <option value="standard" ${STATE.bandColorMode === "standard" ? "selected" : ""}>Standard Bands</option>
            <option value="orbital" ${STATE.bandColorMode === "orbital" ? "selected" : ""}>Orbital Fat-Bands</option>
            <option value="sublattice" ${STATE.bandColorMode === "sublattice" ? "selected" : ""}>Sublattice Fat-Bands</option>
            <option value="spinZ" ${STATE.bandColorMode === "spinZ" ? "selected" : ""}>Spin Projection ⟨Sz⟩</option>
            <option value="spinX" ${STATE.bandColorMode === "spinX" ? "selected" : ""}>Spin Projection ⟨Sx⟩</option>
            <option value="spinY" ${STATE.bandColorMode === "spinY" ? "selected" : ""}>Spin Projection ⟨Sy⟩</option>
          </select>
          <select class="castep-input" id="tb-band-orbsel" style="width:auto;font-size:12px;display:${STATE.bandColorMode === "orbital" ? "inline-block" : "none"};">
            <option value="all" ${STATE.selectedOrb === "all" ? "selected" : ""}>All Orbitals</option>
            ${orbOpts}
          </select>
          <label class="castep-chk-lbl" style="margin-left:4px;">
            <input type="checkbox" id="tb-chk-splitdos" ${STATE.splitDos ? "checked" : ""} />
            Band + DOS Split
          </label>
        </div>
        <div class="tb-ctrl-group">
          <input type="text" class="castep-input tb-mono" id="tb-kpath-input" value="${esc(kStr)}" style="width:138px;font-size:12px;" title="High-symmetry k-path (e.g. K'-Γ-M-K-Γ, -X-Γ-X, or Γ->(0.25,0.25,0)->K) — press Enter to apply" />
          <button type="button" class="btn btn-outline btn-sm" id="tb-kpath-apply">Apply k-path</button>
          <button type="button" class="btn btn-outline btn-sm ${STATE.kPathEditorOpen ? "active" : ""}" id="tb-kpath-edit-toggle" title="Open interactive table to edit exact k-point fractional coordinates">✏️ Edit k-Points</button>
          <label style="display:inline-flex;align-items:center;gap:4px;font-size:11.5px;color:#475569;font-weight:600;" title="Number of k-points sampled per path segment (16–120)">
            Pts/seg:
            <input type="number" id="tb-kpath-nseg" class="castep-input-sm tb-mono" min="16" max="120" step="4" value="${STATE.nPerSeg}" style="width:52px;" />
          </label>
          <button type="button" class="btn btn-outline btn-sm" onclick="TB_PLOTS.exportCanvasPNG('tb-canvas-bands', 'tb_${esc(STATE.modelId)}_bands.png')">🖼️ PNG</button>
          <button type="button" class="btn btn-outline btn-sm" onclick="TB_PLOTS.exportCanvasSVG('tb-canvas-bands', 'tb_${esc(STATE.modelId)}_bands.svg')">📐 SVG</button>
          <button type="button" class="btn btn-outline btn-sm" onclick="TB_PLOTS.exportPlotCSV('tb-canvas-bands', 'tb_${esc(STATE.modelId)}_bands.csv')">📄 CSV</button>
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
      if (STATE.splitDos && !STATE.dos) scheduleSolve({ immediate: true, includeAll: true });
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
      vgMs: b.velMag[bestBand][ik], sz: b.spinful ? b.spinZ[bestBand][ik] : null, kf: b.ksFrac[ik]
    };
    drawBandCanvas();
  }

  function drawBandCanvas() {
    if (!STATE.bands || !document.getElementById("tb-canvas-bands")) return;
    const sm = STATE.bands.summary;
    const strip = document.getElementById("tb-band-metric-strip");
    if (strip) {
      strip.innerHTML = `
        <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">Band Gap E<sub>g</sub></div><div class="vaspan-metric-val">${sm.gap < 0.005 ? "0.000 eV (Metallic)" : `${fmt(sm.gap, 3)} eV (${sm.isDirect ? "Direct" : "Indirect"})`}</div></div>
        <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">Energy Window</div><div class="vaspan-metric-val">[${fmt(sm.eMin, 2)}, ${fmt(sm.eMax, 2)}] eV</div></div>
        <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">Band 1 Width</div><div class="vaspan-metric-val">${fmt(sm.bandwidth0, 3)} eV</div></div>
        <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">Effective Mass m<sub>e</sub><sup>*</sup> / m<sub>h</sub><sup>*</sup></div><div class="vaspan-metric-val">${sm.cbmMass != null ? fmt(sm.cbmMass, 2) : "—"} / ${sm.vbmMass != null ? fmt(Math.abs(sm.vbmMass), 2) : "—"} m<sub>0</sub></div></div>
        <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">VBM SOC Split ΔE<sub>SO</sub></div><div class="vaspan-metric-val">${sm.spinSplitK != null ? `${(sm.spinSplitK * 1000).toFixed(1)} meV` : "—"}</div></div>
        <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">Fermi Level E<sub>F</sub></div><div class="vaspan-metric-val">${STATE.dos ? fmt(STATE.dos.eFermi, 3) + " eV" : "—"}</div></div>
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
          <span class="tb-mono">E = ${fmt(p.E, 4)} eV · m<sup>*</sup>/m<sub>0</sub> = <strong>${p.mEff != null ? fmt(p.mEff, 3) : "linear"}</strong> · |v<sub>g</sub>| = ${(p.vgMs / 1e5).toFixed(2)}×10<sup>5</sup> m/s${p.sz != null ? ` · ⟨S<sub>z</sub>⟩ = ${fmt(p.sz, 3)}` : ""}</span>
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
    const nBands = STATE.bands?.nBands || 2;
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
      scheduleSolve({ immediate: true, includeAll: true });
    });
    document.getElementById("tb-dos-kmesh")?.addEventListener("change", (e) => {
      STATE.dosMesh = parseInt(e.target.value, 10) || 34;
      scheduleSolve({ immediate: true, includeAll: true });
    });

    document.getElementById("tb-surf-2d")?.addEventListener("click", () => { STATE.surfMode = "2d"; renderSurfDosTab(stage); });
    document.getElementById("tb-surf-3d")?.addEventListener("click", () => { STATE.surfMode = "3d"; renderSurfDosTab(stage); });
    document.getElementById("tb-surf-band")?.addEventListener("change", (e) => {
      STATE.surfBandIdx = parseInt(e.target.value, 10) || 0;
      scheduleSolve({ immediate: true, includeAll: true });
    });
    document.getElementById("tb-surf-spin")?.addEventListener("change", (e) => { STATE.surfShowSpin = e.target.checked; drawSurfCanvas(); });
    document.getElementById("tb-surf-erng")?.addEventListener("input", (e) => {
      STATE.surfContourE = parseFloat(e.target.value);
      document.getElementById("tb-surf-eval").textContent = STATE.surfContourE.toFixed(2);
      drawSurfCanvas();
    });
    document.getElementById("tb-dos-broaden")?.addEventListener("change", (e) => {
      STATE.dosBroaden = e.target.value;
      scheduleSolve({ immediate: true, includeAll: true });
    });
    document.getElementById("tb-dos-sig-rng")?.addEventListener("input", (e) => {
      STATE.dosSigma = parseFloat(e.target.value);
      document.getElementById("tb-dos-sig-val").textContent = STATE.dosSigma.toFixed(3);
      scheduleSolve({ includeAll: true });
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
    const nBands = STATE.bands?.nBands || Math.max(1, STATE.surface.bandIdx + 1);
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
    }
  }

  function updateTelemetryAndViews() {
    renderKpis();
    redrawActiveCanvases();
  }

  function switchSubTab(sub) {
    STATE.activeSubTab = sub;
    document.querySelectorAll("#tb-subtabs .castep-stage-tab[data-subtab]").forEach(b => b.classList.toggle("active", b.dataset.subtab === sub));
    renderSubTabStage();
    if (sub === "surf_dos" && (!STATE.surface || !STATE.dos)) scheduleSolve({ immediate: true, includeAll: true });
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
    switchSubTab,
    switchSidebarMode,
    togglePlotStyleBar,
    applyPlotPreset,
    updatePlotStyle
  };
  global.initTightBindingTab = initTightBindingTab;
})(typeof window !== "undefined" ? window : globalThis);
