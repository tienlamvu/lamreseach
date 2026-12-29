// ============================================================================
// Tight-Binding Suite — Interactive Workbench Controller (v403, Phase 1)
// Exposes: window.TB_STUDIO, window.initTightBindingTab
//
// Features:
//  - Dedicated Web Worker solver (tb_worker.js?v=403) with automatic main-thread
//    fallback and monotonic request-ID debouncing (smooth 60fps parameter drags)
//  - 12 Curated Benchmark & Research Models + Custom Crystal SK Builder
//  - Tab 1: Model & Lattice Builder (3D Lattice/1st BZ, Live H(k) Matrix, SK Editor)
//  - Tab 2: Band Structure, Fat-Bands, Spin <Sx,Sy,Sz> & Clickable Effective Mass
//  - Tab 3: 2D/3D BZ Dispersion, Fermi Contours, Spin Texture & Total/PDOS + E_F
//  - Phase 2/3 roadmap previews (Topology/Berry, Nanoribbons, Optics, DFT Fitting)
//  - Unified Publication Plot Format Drawer + PNG(600 DPI) / SVG / CSV / JSON / .py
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
    modelId: "tmd_3band",
    customModel: null,     // { id, name, dim, kPath, spec, struct }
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
    bandColorMode: "spinZ", // standard | orbital | sublattice | spinZ | spinX | spinY
    selectedOrb: "all",
    splitDos: true,
    bandView: {},
    pickedPoint: null,
    hoverPoint: null,
    lastBandRect: null,

    // Lattice 3D viewer state
    latView: { mode: "real", yaw: 0.54, pitch: 0.68, zoom: 1.0 },
    inspectKFrac: [1 / 3, -1 / 3, 0],

    // 2D/3D Surface & DOS options
    surfMode: "2d",         // 2d | 3d
    surfBandIdx: 1,
    surfNGrid: 42,
    surfContourE: null,
    surfShowContours: true,
    surfShowSpin: false,
    surfYaw: 0.65,
    surfPitch: 0.62,

    dosMesh: 34,
    dosSigma: 0.055,
    dosBroaden: "gaussian",
    dosTargetNe: null,
    dosShowPdos: true,
    dosView: {},

    // Publication Plot Format
    formatOpen: false,
    format: null,

    // UI state
    searchQuery: "",
    pertOpen: false,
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

  function notify(msg) {
    if (typeof global.showToast === "function") {
      global.showToast(msg);
      return;
    }
    const el = document.getElementById("tb-status-msg");
    if (el) {
      el.textContent = msg;
      setTimeout(() => { if (el.textContent === msg) el.textContent = ""; }, 3200);
    }
  }

  // ---- Web Worker Lifecycle ----
  function ensureWorker() {
    if (_workerFailed || typeof Worker === "undefined") return null;
    if (_worker) return _worker;
    try {
      _worker = new Worker("tb_worker.js?v=403");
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
    if (msg.id !== _reqId) return; // drop stale slider frames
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

  // ---- Build Active Model Spec from Current Params & Perturbations ----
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
    // Keep model's intrinsic spinful if it requires spin (e.g. tmd_3band, kane_mele)
    if (spec.spinful) extra.perturbations.spinful = true;
    return spec;
  }

  function selectModel(modelId, customObj = null) {
    const M = global.TB_MODELS;
    STATE.bandView = {};
    STATE.dosView = {};
    STATE.pickedPoint = null;
    STATE.hoverPoint = null;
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
      // Reset perturbations cleanly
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

  // ---- Trigger Worker or Main-Thread Computation ----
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
        w.postMessage({
          id: reqId,
          type: "solve_all",
          spec,
          kPath: STATE.kPath,
          nPerSeg: STATE.nPerSeg,
          surfaceOpts,
          dosOpts,
          kf
        });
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

  function solveInspectMatrixOnly() {
    const spec = buildActiveSpec();
    const reqId = ++_reqId;
    const w = ensureWorker();
    if (w) {
      w.postMessage({ id: reqId, type: "inspect_hk", spec, kf: STATE.inspectKFrac });
    } else {
      STATE.hk = global.TB_PHYSICS.inspectMatrixAtK(spec, STATE.inspectKFrac);
      renderHkMatrixTable();
    }
  }

  // ---- K-Path Text Parser (e.g. "K'-Γ-M-K-Γ") ----
  function parseKPathString(text) {
    const dict = {
      "G": [0, 0, 0], "Γ": [0, 0, 0], "GAMMA": [0, 0, 0],
      "X": [0.5, 0, 0], "-X": [-0.5, 0, 0],
      "Y": [0, 0.5, 0], "M": [0.5, 0, 0],
      "K": [1 / 3, -1 / 3, 0], "K'": [-1 / 3, 1 / 3, 0], "-K": [-1 / 3, 1 / 3, 0],
      "W": [0.5, 0.25, 0.75], "L": [0.5, 0.5, 0.5]
    };
    // Context-aware M for rectangular/square lattices
    if (STATE.compiled && Math.abs(STATE.compiled.B[0][1]) < 1e-6 && Math.abs(STATE.compiled.B[1][0]) < 1e-6) {
      dict["M"] = [0.5, 0.5, 0];
    }
    if (STATE.compiled && STATE.compiled.dim === 3) {
      dict["X"] = [0.5, 0, 0.5];
      dict["K"] = [0.375, 0.375, 0.75];
    }
    const tokens = String(text || "").split(/[-–—>,\s]+/).map(t => t.trim()).filter(Boolean);
    const pts = [];
    tokens.forEach(tok => {
      const up = tok.toUpperCase();
      if (dict[tok]) pts.push({ label: tok === "G" || up === "GAMMA" ? "Γ" : tok, k: [...dict[tok]] });
      else if (dict[up]) pts.push({ label: up === "G" || up === "GAMMA" ? "Γ" : tok, k: [...dict[up]] });
    });
    return pts.length >= 2 ? pts : null;
  }

  // ---- Simple Client-Side POSCAR / CIF Parser for Custom SK Builder ----
  function parseStructureText(filename, text) {
    const ext = (filename || "").toLowerCase();
    if (ext.endsWith(".cif") || text.includes("_cell_length_a")) {
      return parseBasicCIF(filename, text);
    }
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
    if (/^[A-Za-z]/.test(species[0])) {
      idx++;
      counts = lines[idx].split(/\s+/).map(n => parseInt(n, 10));
    } else {
      counts = species.map(n => parseInt(n, 10));
      species = counts.map((_, k) => `X${k + 1}`);
    }
    idx++;
    if (/^[Ss]/.test(lines[idx])) idx++; // Selective dynamics
    const isCart = /^[CcKk]/.test(lines[idx]);
    idx++;
    const atoms = [];
    species.forEach((sp, si) => {
      const cnt = counts[si] || 0;
      for (let c = 0; c < cnt && idx < lines.length; c++, idx++) {
        const parts = lines[idx].split(/\s+/).slice(0, 3).map(parseFloat);
        atoms.push({ el: sp, frac: isCart ? [parts[0] / (lattice[0][0] || 1), parts[1] / (lattice[1][1] || 1), parts[2] / (lattice[2][2] || 1)] : parts });
      }
    });
    return { comment, lattice, atoms };
  }

  function parseBasicCIF(filename, text) {
    const num = (re, def) => {
      const m = text.match(re);
      return m ? parseFloat(m[1].replace(/\(.+\)/, "")) : def;
    };
    const a = num(/_cell_length_a\s+([\d.()]+)/, 4.0);
    const b = num(/_cell_length_b\s+([\d.()]+)/, a);
    const c = num(/_cell_length_c\s+([\d.()]+)/, 15.0);
    const alpha = (num(/_cell_angle_alpha\s+([\d.()]+)/, 90) * Math.PI) / 180;
    const beta = (num(/_cell_angle_beta\s+([\d.()]+)/, 90) * Math.PI) / 180;
    const gamma = (num(/_cell_angle_gamma\s+([\d.()]+)/, 90) * Math.PI) / 180;

    const ax = a, ay = 0, az = 0;
    const bx = b * Math.cos(gamma), by = b * Math.sin(gamma), bz = 0;
    const cx = c * Math.cos(beta);
    const cy = c * (Math.cos(alpha) - Math.cos(beta) * Math.cos(gamma)) / (Math.sin(gamma) || 1);
    const cz = Math.sqrt(Math.max(0.01, c * c - cx * cx - cy * cy));
    const lattice = [[ax, ay, az], [bx, by, bz], [cx, cy, cz]];

    const atoms = [];
    const lines = text.replace(/\r/g, "").split("\n");
    let inAtomLoop = false, cols = [];
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i].trim();
      if (l === "loop_") { inAtomLoop = false; cols = []; continue; }
      if (l.startsWith("_atom_site_")) { inAtomLoop = true; cols.push(l); continue; }
      if (inAtomLoop) {
        if (!l || l.startsWith("_") || l.startsWith("#") || l.startsWith("loop_")) {
          if (atoms.length) break;
          continue;
        }
        const parts = l.split(/\s+/);
        const iSym = cols.findIndex(k => k.includes("type_symbol") || k.includes("label"));
        const iX = cols.findIndex(k => k.includes("fract_x"));
        const iY = cols.findIndex(k => k.includes("fract_y"));
        const iZ = cols.findIndex(k => k.includes("fract_z"));
        if (iX >= 0 && iY >= 0 && iZ >= 0 && parts.length > Math.max(iX, iY, iZ)) {
          const rawEl = (parts[iSym >= 0 ? iSym : 0] || "X").replace(/[^A-Za-z]/g, "").slice(0, 2);
          atoms.push({
            el: rawEl || "X",
            frac: [iX, iY, iZ].map(idx => parseFloat(parts[idx].replace(/\(.+\)/, "")) || 0)
          });
        }
      }
    }
    if (!atoms.length) throw new Error("No fractional _atom_site coordinates found in CIF.");
    return { comment: filename.replace(/\.cif$/i, ""), lattice, atoms };
  }

  // ---- Build Initial Shell DOM ----
  function buildRootDOM() {
    const root = document.getElementById("tb-app-root");
    if (!root) return;
    if (!STATE.format) STATE.format = Object.assign({}, global.TB_PLOTS.DEFAULT_FORMAT);

    root.innerHTML = `
      <div class="tb-shell">
        <!-- Hero Banner -->
        <div class="tb-hero">
          <div class="tb-hero-top">
            <div>
              <div class="tb-hero-title-wrap">
                <h2 class="tb-hero-title">🕸️ Tight-Binding Suite — LCAO, Slater–Koster &amp; Electronic Topology</h2>
                <span class="tb-phase-pill">Phase 1 • Physics Core, 12 Models, Fat-Bands &amp; DOS</span>
              </div>
              <p class="tb-hero-sub">
                100% client-side Float64Array Web Worker Bloch Hamiltonian solver with exact Slater–Koster integrals, non-orthogonal overlap, spin-orbit coupling, mechanical strain scaling, and publication exports.
              </p>
            </div>
            <span id="tb-status-msg" style="font-size:0.8rem;font-weight:600;color:#0f766e;"></span>
          </div>
          <div class="tb-hero-actions">
            <button type="button" class="tb-btn" id="tb-btn-from-lib">💎 Load From Library</button>
            <button type="button" class="tb-btn" id="tb-btn-import-struct">📂 Import POSCAR / CIF</button>
            <button type="button" class="tb-btn" id="tb-btn-import-json">📥 Import Model JSON</button>
            <button type="button" class="tb-btn" id="tb-btn-export-json">💾 Export Model JSON</button>
            <button type="button" class="tb-btn tb-btn-teal" id="tb-btn-export-py">🐍 Export Python (.py)</button>
            <input type="file" id="tb-file-struct" accept=".cif,.vasp,.poscar,.contcar,.txt,*" style="display:none" />
            <input type="file" id="tb-file-json" accept=".json" style="display:none" />
          </div>
          <div id="tb-lib-picker-bar" style="display:none;margin-top:10px;padding-top:10px;border-top:1px solid #e6d8c3;gap:8px;align-items:center;flex-wrap:wrap;"></div>
        </div>

        <!-- 4 KPI Telemetry Cards -->
        <div class="tb-kpi-grid" id="tb-kpi-grid"></div>

        <!-- Main 2-Column Workbench -->
        <div class="tb-workbench">
          <!-- Left Sidebar -->
          <aside class="tb-sidebar">
            <!-- Curated Model Library -->
            <div class="tb-card">
              <div class="tb-card-head">
                <h3 class="tb-card-title">Model Library (12 Built-In)</h3>
                <button type="button" class="tb-btn tb-btn-sm" id="tb-btn-reset-params" title="Reset current model parameters">↺ Reset</button>
              </div>
              <input type="text" class="tb-search-input" id="tb-model-search" placeholder="Filter models (Graphene, TMD, Si, SSH, Haldane…)" />
              <div class="tb-model-list" id="tb-model-list"></div>
            </div>

            <!-- Live Hamiltonian Parameters -->
            <div class="tb-card">
              <div class="tb-card-head">
                <h3 class="tb-card-title">Hamiltonian Parameters</h3>
                <span class="tb-dim-badge" id="tb-basis-badge">—</span>
              </div>
              <div id="tb-preset-pills" class="tb-preset-pills"></div>
              <div id="tb-param-list" class="tb-param-list"></div>
            </div>

            <!-- Live Perturbations & Strain -->
            <div class="tb-card">
              <button type="button" class="tb-accordion-btn" id="tb-pert-toggle">
                <span>⚡ Strain, SOC, Field &amp; Magnetism</span>
                <span id="tb-pert-arrow">▾</span>
              </button>
              <div class="tb-accordion-body collapsed" id="tb-pert-body">
                <label class="tb-check-label">
                  <input type="checkbox" id="tb-chk-spinful" />
                  Enable spinful 2N × 2N basis (↑, ↓)
                </label>

                <div class="tb-inline-2">
                  <div>
                    <label class="tb-field-lbl">Strain scaling law</label>
                    <select class="tb-select" id="tb-sel-scaling">
                      <option value="harrison">Harrison (r₀/r)^η</option>
                      <option value="exponential">Exponential exp(-βΔr/r₀)</option>
                      <option value="gaussian_power">Gaussian–Power (Roy)</option>
                      <option value="gsp">GSP (Goodwin–Skinner)</option>
                      <option value="none">No distance scaling</option>
                    </select>
                  </div>
                  <div>
                    <label class="tb-field-lbl">Bloch phase gauge</label>
                    <select class="tb-select" id="tb-sel-gauge">
                      <option value="atomic">Atomic exp(ik·(R+Δτ))</option>
                      <option value="lattice">Lattice exp(ik·R)</option>
                    </select>
                  </div>
                </div>

                <div class="tb-param-row">
                  <div class="tb-param-top"><span>Strain ε_xx (%)</span><span class="tb-param-val" id="tb-val-exx">0.0%</span></div>
                  <input type="range" class="tb-range" id="tb-rng-exx" min="-8" max="8" step="0.5" value="0" />
                </div>
                <div class="tb-param-row">
                  <div class="tb-param-top"><span>Strain ε_yy (%)</span><span class="tb-param-val" id="tb-val-eyy">0.0%</span></div>
                  <input type="range" class="tb-range" id="tb-rng-eyy" min="-8" max="8" step="0.5" value="0" />
                </div>
                <div class="tb-param-row">
                  <div class="tb-param-top"><span>Shear strain ε_xy (%)</span><span class="tb-param-val" id="tb-val-exy">0.0%</span></div>
                  <input type="range" class="tb-range" id="tb-rng-exy" min="-6" max="6" step="0.5" value="0" />
                </div>
                <div class="tb-param-row">
                  <div class="tb-param-top"><span>Atomic SOC λ_SO (eV)</span><span class="tb-param-val" id="tb-val-soc">0.00</span></div>
                  <input type="range" class="tb-range" id="tb-rng-soc" min="0" max="0.6" step="0.01" value="0" />
                </div>
                <div class="tb-param-row">
                  <div class="tb-param-top"><span>Rashba SOC α_R (eV)</span><span class="tb-param-val" id="tb-val-rashba">0.00</span></div>
                  <input type="range" class="tb-range" id="tb-rng-rashba" min="0" max="0.4" step="0.01" value="0" />
                </div>
                <div class="tb-param-row">
                  <div class="tb-param-top"><span>Exchange / Zeeman M_z (eV)</span><span class="tb-param-val" id="tb-val-mz">0.00</span></div>
                  <input type="range" class="tb-range" id="tb-rng-mz" min="-0.6" max="0.6" step="0.02" value="0" />
                </div>
                <label class="tb-check-label">
                  <input type="checkbox" id="tb-chk-afm" />
                  Staggered AFM ordering (alternating sublattice sign)
                </label>
                <div class="tb-param-row">
                  <div class="tb-param-top"><span>Out-of-plane E_z (V/Å)</span><span class="tb-param-val" id="tb-val-ez">0.00</span></div>
                  <input type="range" class="tb-range" id="tb-rng-ez" min="-0.8" max="0.8" step="0.02" value="0" />
                </div>
                <div class="tb-param-row">
                  <div class="tb-param-top"><span>Magnetic field B_z (T)</span><span class="tb-param-val" id="tb-val-bz">0</span></div>
                  <input type="range" class="tb-range" id="tb-rng-bz" min="0" max="40" step="1" value="0" />
                </div>
              </div>
            </div>

            <!-- Active Model Reference Card -->
            <div class="tb-card" id="tb-ref-card"></div>
          </aside>

          <!-- Right Main Stage -->
          <main class="tb-stage">
            <!-- Sub-Tabs Navigation + Plot Format Toggle -->
            <div class="tb-subtabs" id="tb-subtabs">
              <button type="button" class="tb-subtab" data-subtab="builder">🏗️ Model &amp; Lattice Builder</button>
              <button type="button" class="tb-subtab active" data-subtab="bands">📈 Band Structure &amp; m*</button>
              <button type="button" class="tb-subtab" data-subtab="surf_dos">🗺️ 2D/3D BZ &amp; DOS/PDOS</button>
              <button type="button" class="tb-subtab" data-subtab="topology">🌀 Topology &amp; Berry <span class="tb-subtab-badge">Phase 2</span></button>
              <button type="button" class="tb-subtab" data-subtab="ribbon">📏 Nanoribbons &amp; Edge <span class="tb-subtab-badge">Phase 2</span></button>
              <button type="button" class="tb-subtab" data-subtab="optics">🌈 Optical &amp; CD <span class="tb-subtab-badge">Phase 3</span></button>
              <button type="button" class="tb-subtab" data-subtab="fit">🎯 DFT-to-TB Fitting <span class="tb-subtab-badge">Phase 3</span></button>
              <button type="button" class="tb-btn tb-btn-sm" id="tb-btn-format-toggle" style="margin-left:auto;">🎨 Plot Format</button>
            </div>

            <!-- Unified Publication Plot Format Bar -->
            <div class="tb-format-bar hidden" id="tb-format-bar">
              <div>
                <label class="tb-field-lbl">Band line color</label>
                <input type="color" class="tb-input" id="tb-fmt-bandcolor" value="#0f766e" style="height:31px;padding:2px;" />
              </div>
              <div>
                <label class="tb-field-lbl">Line width (px)</label>
                <input type="range" class="tb-range" id="tb-fmt-lw" min="1.0" max="3.8" step="0.2" value="2.1" />
              </div>
              <div>
                <label class="tb-field-lbl">Font size (px)</label>
                <input type="range" class="tb-range" id="tb-fmt-fs" min="10" max="16" step="1" value="12" />
              </div>
              <div>
                <label class="tb-field-lbl">2D/3D Colormap</label>
                <select class="tb-select" id="tb-fmt-cmap">
                  <option value="viridis">Viridis</option>
                  <option value="plasma">Plasma</option>
                  <option value="inferno">Inferno</option>
                  <option value="coolwarm">Coolwarm</option>
                  <option value="amber">Academic Amber</option>
                </select>
              </div>
              <label class="tb-check-label"><input type="checkbox" id="tb-fmt-grid" checked /> Show grid</label>
              <label class="tb-check-label"><input type="checkbox" id="tb-fmt-legend" checked /> Show legend</label>
              <label class="tb-check-label"><input type="checkbox" id="tb-fmt-fermi" checked /> Show E_F line</label>
              <label class="tb-check-label"><input type="checkbox" id="tb-fmt-gap" checked /> Gap badge</label>
            </div>

            <!-- Dynamic Sub-Tab Stage Container -->
            <div id="tb-stage-body"></div>
          </main>
        </div>
      </div>
    `;

    bindGlobalShellEvents();
  }

  function bindGlobalShellEvents() {
    // Sub-tabs
    document.querySelectorAll("#tb-subtabs .tb-subtab").forEach(btn => {
      btn.addEventListener("click", () => {
        STATE.activeSubTab = btn.dataset.subtab;
        document.querySelectorAll("#tb-subtabs .tb-subtab").forEach(b => b.classList.toggle("active", b === btn));
        renderSubTabStage();
        if (STATE.activeSubTab === "surf_dos" && (!STATE.surface || !STATE.dos)) {
          scheduleSolve({ immediate: true, includeAll: true });
        } else {
          redrawActiveCanvases();
        }
      });
    });

    // Plot Format drawer toggle
    document.getElementById("tb-btn-format-toggle")?.addEventListener("click", () => {
      STATE.formatOpen = !STATE.formatOpen;
      document.getElementById("tb-format-bar")?.classList.toggle("hidden", !STATE.formatOpen);
    });

    // Plot Format live bindings
    const bindFmt = (id, fn) => {
      const el = document.getElementById(id);
      if (el) el.addEventListener("input", () => { fn(el); redrawActiveCanvases(); });
    };
    bindFmt("tb-fmt-bandcolor", el => { STATE.format.bandColor = el.value; });
    bindFmt("tb-fmt-lw", el => { STATE.format.lineWidth = parseFloat(el.value); });
    bindFmt("tb-fmt-fs", el => { STATE.format.fontSize = parseInt(el.value, 10); });
    bindFmt("tb-fmt-cmap", el => { STATE.format.colormap = el.value; });
    bindFmt("tb-fmt-grid", el => { STATE.format.showGrid = el.checked; });
    bindFmt("tb-fmt-legend", el => { STATE.format.showLegend = el.checked; });
    bindFmt("tb-fmt-fermi", el => { STATE.format.showFermi = el.checked; });
    bindFmt("tb-fmt-gap", el => { STATE.format.showGapBadge = el.checked; });

    // Search models
    document.getElementById("tb-model-search")?.addEventListener("input", (e) => {
      STATE.searchQuery = e.target.value.trim().toLowerCase();
      renderModelList();
    });

    // Reset params
    document.getElementById("tb-btn-reset-params")?.addEventListener("click", () => {
      if (STATE.modelId === "custom_crystal" && STATE.customModel) selectModel("custom_crystal", STATE.customModel);
      else selectModel(STATE.modelId);
      notify("Parameters reset to benchmark defaults.");
    });

    // Perturbation accordion
    document.getElementById("tb-pert-toggle")?.addEventListener("click", () => {
      STATE.pertOpen = !STATE.pertOpen;
      document.getElementById("tb-pert-body")?.classList.toggle("collapsed", !STATE.pertOpen);
      const arrow = document.getElementById("tb-pert-arrow");
      if (arrow) arrow.textContent = STATE.pertOpen ? "▴" : "▾";
    });

    // Perturbation controls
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
    bindPert("tb-rng-exx", el => {
      STATE.pert.strain.exx = parseFloat(el.value);
      document.getElementById("tb-val-exx").textContent = `${STATE.pert.strain.exx.toFixed(1)}%`;
    });
    bindPert("tb-rng-eyy", el => {
      STATE.pert.strain.eyy = parseFloat(el.value);
      document.getElementById("tb-val-eyy").textContent = `${STATE.pert.strain.eyy.toFixed(1)}%`;
    });
    bindPert("tb-rng-exy", el => {
      STATE.pert.strain.exy = parseFloat(el.value);
      document.getElementById("tb-val-exy").textContent = `${STATE.pert.strain.exy.toFixed(1)}%`;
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
    bindPert("tb-rng-ez", el => {
      STATE.pert.efieldZ = parseFloat(el.value);
      document.getElementById("tb-val-ez").textContent = STATE.pert.efieldZ.toFixed(2);
    });
    bindPert("tb-rng-bz", el => {
      STATE.pert.bzTesla = parseFloat(el.value);
      document.getElementById("tb-val-bz").textContent = String(STATE.pert.bzTesla);
    });

    // Header Actions: Load From Library, Import POSCAR/CIF, Import/Export JSON, Export Python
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
          STATE.activeSubTab = "builder";
          document.querySelectorAll("#tb-subtabs .tb-subtab").forEach(b => b.classList.toggle("active", b.dataset.subtab === "builder"));
          renderSubTabStage();
          notify(`Built custom Slater–Koster TB model from ${f.name} (${built.spec.sites.length} sites, ${built.spec.hoppings.length} bonds).`);
        } catch (err) {
          notify(`Structure parse error: ${err.message}`);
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
              id: "custom_crystal",
              name: parsed.name || f.name.replace(/\.json$/i, ""),
              dim: parsed.spec.dim || 2,
              kPath: parsed.kPath || global.TB_MODELS.KPATHS.hex2d_valley,
              spec: parsed.spec
            });
            notify(`Imported Tight-Binding JSON: ${f.name}`);
          } else if (parsed.modelId && parsed.params) {
            selectModel(parsed.modelId);
            Object.assign(STATE.params, parsed.params);
            if (parsed.pert) Object.assign(STATE.pert, parsed.pert);
            renderSidebarDynamic();
            scheduleSolve({ immediate: true, includeAll: true });
            notify(`Restored model preset from ${f.name}`);
          } else {
            throw new Error("Unrecognized Tight-Binding JSON schema.");
          }
        } catch (err) {
          notify(`JSON import error: ${err.message}`);
        }
      };
      reader.readAsText(f);
      ev.target.value = "";
    });

    document.getElementById("tb-btn-export-json")?.addEventListener("click", () => {
      const spec = buildActiveSpec();
      const payload = {
        schema: "lamresearch-tb-model-v1",
        modelId: STATE.modelId,
        name: getActiveModelTitle(),
        params: STATE.params,
        pert: STATE.pert,
        kPath: STATE.kPath,
        spec
      };
      global.TB_PLOTS.downloadBlob(JSON.stringify(payload, null, 2), `tb_${STATE.modelId}.json`, "application/json");
      notify("Exported Tight-Binding model JSON.");
    });

    document.getElementById("tb-btn-export-py")?.addEventListener("click", () => {
      if (!STATE.compiled) return;
      const py = global.TB_MODELS.generatePythonScript(getActiveModelTitle(), STATE.compiled, STATE.kPath);
      global.TB_PLOTS.downloadBlob(py, `tb_${STATE.modelId}.py`, "text/x-python;charset=utf-8");
      notify("Exported reproducible NumPy + Matplotlib Python script.");
    });
  }

  function toggleCrystalLibraryPicker() {
    const bar = document.getElementById("tb-lib-picker-bar");
    if (!bar) return;
    STATE.libPickerOpen = !STATE.libPickerOpen;
    if (!STATE.libPickerOpen) { bar.style.display = "none"; return; }

    // Gather structures from global CRYSTAL_LIBRARY or appData.structures
    const structs = [];
    if (Array.isArray(global.appData?.structures)) {
      global.appData.structures.forEach((s, i) => {
        if (s && (s.cif || s.poscar || s.content)) structs.push({ id: `app_${i}`, name: s.name || s.formula || `Structure ${i + 1}`, raw: s.cif || s.poscar || s.content, fmt: s.cif ? "cif" : "poscar" });
      });
    }
    if (global.VASPAN_DEMOS && Array.isArray(global.VASPAN_DEMOS)) {
      global.VASPAN_DEMOS.forEach((d, i) => {
        if (d.poscar) structs.push({ id: `vasp_${i}`, name: `VASP Demo: ${d.title || d.name}`, raw: d.poscar, fmt: "poscar" });
      });
    }
    // Always include a quick built-in Graphene + MoS2 POSCAR starter if library is empty
    if (!structs.length) {
      structs.push({
        id: "builtin_mos2",
        name: "Built-in Monolayer MoS2 (2H, 3 atoms)",
        fmt: "poscar",
        raw: "MoS2 2H Monolayer\n1.0\n3.190 0.0 0.0\n-1.595 2.7626 0.0\n0.0 0.0 18.0\nMo S\n1 2\nDirect\n0.333333 0.666667 0.500000\n0.666667 0.333333 0.412500\n0.666667 0.333333 0.587500\n"
      });
    }

    bar.style.display = "flex";
    bar.innerHTML = `
      <span style="font-size:0.8rem;font-weight:700;color:#44403c;">Crystal Library → Custom Slater–Koster TB:</span>
      <select class="tb-select" id="tb-lib-select" style="max-width:340px;">
        ${structs.map((s, i) => `<option value="${i}">${esc(s.name)}</option>`).join("")}
      </select>
      <label style="font-size:0.78rem;color:#57534e;">Cutoff (Å):
        <input type="number" id="tb-lib-cutoff" value="${STATE.customCutoff}" min="1.2" max="6.0" step="0.1" class="tb-input" style="width:72px;display:inline-block;" />
      </label>
      <button type="button" class="tb-btn tb-btn-primary tb-btn-sm" id="tb-lib-build-btn">Build Custom SK Model</button>
      <button type="button" class="tb-btn tb-btn-sm" id="tb-lib-close-btn">✕ Close</button>
    `;
    document.getElementById("tb-lib-close-btn")?.addEventListener("click", () => { STATE.libPickerOpen = false; bar.style.display = "none"; });
    document.getElementById("tb-lib-build-btn")?.addEventListener("click", () => {
      const idx = parseInt(document.getElementById("tb-lib-select").value, 10) || 0;
      const cut = parseFloat(document.getElementById("tb-lib-cutoff").value) || 2.8;
      STATE.customCutoff = cut;
      const chosen = structs[idx];
      try {
        const parsed = parseStructureText(chosen.fmt === "cif" ? "lib.cif" : "POSCAR", chosen.raw);
        parsed.comment = chosen.name;
        const built = global.TB_MODELS.buildCustomModelFromStructure(parsed, { cutoff: cut });
        built.struct = parsed;
        selectModel("custom_crystal", built);
        STATE.libPickerOpen = false;
        bar.style.display = "none";
        notify(`Loaded ${chosen.name} into Custom SK Builder (${built.spec.hoppings.length} neighbor bonds).`);
      } catch (err) {
        notify(`Library load failed: ${err.message}`);
      }
    });
  }

  function getActiveModelTitle() {
    if (STATE.modelId === "custom_crystal" && STATE.customModel) return STATE.customModel.name;
    return global.TB_MODELS.getModelById(STATE.modelId).name;
  }

  // ---- Render Sidebar (Models, Parameter Sliders, Presets, Reference Card) ----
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
      html += `<div class="tb-model-group-hdr">Custom Imported Crystal</div>
        <button type="button" class="tb-model-item ${STATE.modelId === "custom_crystal" ? "active" : ""}" data-mid="custom_crystal">
          <div class="tb-model-name"><span>${esc(STATE.customModel.name)}</span><span class="tb-dim-badge">${STATE.customModel.dim}D SK</span></div>
          <div class="tb-model-formula">${STATE.customModel.spec.sites.length} sites • ${STATE.customModel.spec.hoppings.length} bonds</div>
        </button>`;
    }
    groups.forEach((arr, cat) => {
      html += `<div class="tb-model-group-hdr">${esc(cat)}</div>`;
      arr.forEach(m => {
        html += `<button type="button" class="tb-model-item ${STATE.modelId === m.id ? "active" : ""}" data-mid="${esc(m.id)}">
          <div class="tb-model-name"><span>${esc(m.shortName)}</span><span class="tb-dim-badge">${m.dim}D</span></div>
          <div class="tb-model-formula">${esc(m.formula)}</div>
        </button>`;
      });
    });
    if (!html) html = `<div style="padding:10px;font-size:0.8rem;color:#78716c;">No matching models.</div>`;
    host.innerHTML = html;

    host.querySelectorAll(".tb-model-item").forEach(btn => {
      btn.addEventListener("click", () => {
        const mid = btn.dataset.mid;
        if (mid === "custom_crystal" && STATE.customModel) selectModel("custom_crystal", STATE.customModel);
        else selectModel(mid);
      });
    });
    const actEl = host.querySelector(".tb-model-item.active");
    if (actEl) actEl.scrollIntoView({ block: "nearest" });
  }

  function renderSidebarDynamic() {
    renderModelList();
    const M = global.TB_MODELS;
    const presetHost = document.getElementById("tb-preset-pills");
    const paramHost = document.getElementById("tb-param-list");
    const refCard = document.getElementById("tb-ref-card");

    // Sync perturbation checkboxes/sliders
    const chkSpin = document.getElementById("tb-chk-spinful");
    if (chkSpin) chkSpin.checked = Boolean(STATE.pert.spinful);
    document.getElementById("tb-rng-exx").value = STATE.pert.strain.exx;
    document.getElementById("tb-val-exx").textContent = `${STATE.pert.strain.exx.toFixed(1)}%`;
    document.getElementById("tb-rng-eyy").value = STATE.pert.strain.eyy;
    document.getElementById("tb-val-eyy").textContent = `${STATE.pert.strain.eyy.toFixed(1)}%`;
    document.getElementById("tb-rng-exy").value = STATE.pert.strain.exy;
    document.getElementById("tb-val-exy").textContent = `${STATE.pert.strain.exy.toFixed(1)}%`;

    if (STATE.modelId === "custom_crystal" && STATE.customModel) {
      presetHost.innerHTML = "";
      paramHost.innerHTML = `
        <div class="tb-param-row">
          <div class="tb-param-top"><span>Neighbor cutoff radius (Å)</span><span class="tb-param-val" id="tb-cust-cut-val">${STATE.customCutoff.toFixed(2)} Å</span></div>
          <input type="range" class="tb-range" id="tb-cust-cut-rng" min="1.3" max="5.0" step="0.1" value="${STATE.customCutoff}" />
        </div>
        <p style="margin:6px 0 0;font-size:0.78rem;color:#57534e;">Edit site orbitals and Slater–Koster integrals directly in <strong>Model &amp; Lattice Builder</strong>.</p>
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
      refCard.innerHTML = `<div class="tb-ref-box"><div class="tb-formula-line">Custom Slater–Koster Crystal</div><div>${esc(STATE.customModel.name)} — ${STATE.customModel.spec.sites.length} atomic sites, ${STATE.customModel.spec.hoppings.length} neighbor bonds.</div></div>`;
      return;
    }

    const model = M.getModelById(STATE.modelId);

    // Material sub-presets (TMD, Zincblende, Kagome/Lieb)
    let presetHtml = "";
    if (model.id === "tmd_3band") {
      Object.entries(M.TMD_PRESETS).forEach(([k, v]) => {
        presetHtml += `<button type="button" class="tb-btn tb-btn-sm ${Math.abs(STATE.params.lambdaSoc - v.lambdaSoc) < 0.002 ? "active" : ""}" data-tmd="${k}">${esc(v.label.split(" ")[0])}</button>`;
      });
    } else if (model.id === "silicon_sp3s") {
      presetHtml = `
        <button type="button" class="tb-btn tb-btn-sm ${STATE.params.material === "Si" ? "active" : ""}" data-zb="Si">Bulk Si</button>
        <button type="button" class="tb-btn tb-btn-sm ${STATE.params.material === "GaAs" ? "active" : ""}" data-zb="GaAs">Bulk GaAs</button>
      `;
    } else if (model.id === "kagome_lieb") {
      presetHtml = `
        <button type="button" class="tb-btn tb-btn-sm ${STATE.params.geom === "kagome" ? "active" : ""}" data-kl="kagome">Kagome Lattice</button>
        <button type="button" class="tb-btn tb-btn-sm ${STATE.params.geom === "lieb" ? "active" : ""}" data-kl="lieb">Lieb Lattice</button>
      `;
    }
    presetHost.innerHTML = presetHtml;

    presetHost.querySelectorAll("[data-tmd]").forEach(btn => {
      btn.addEventListener("click", () => {
        const pr = M.TMD_PRESETS[btn.dataset.tmd];
        Object.assign(STATE.params, pr);
        renderSidebarDynamic();
        scheduleSolve({ immediate: true, includeAll: true });
      });
    });
    presetHost.querySelectorAll("[data-zb]").forEach(btn => {
      btn.addEventListener("click", () => {
        const mat = btn.dataset.zb;
        STATE.params.material = mat;
        STATE.params.a = M.ZB_PRESETS[mat].a;
        renderSidebarDynamic();
        scheduleSolve({ immediate: true, includeAll: true });
      });
    });
    presetHost.querySelectorAll("[data-kl]").forEach(btn => {
      btn.addEventListener("click", () => {
        STATE.params.geom = btn.dataset.kl;
        STATE.kPath = (btn.dataset.kl === "lieb" ? M.KPATHS.rect2d : M.KPATHS.hex2d_valley).map(p => ({ label: p.label, k: [...p.k] }));
        renderSidebarDynamic();
        scheduleSolve({ immediate: true, includeAll: true });
      });
    });

    // Numeric sliders for active model
    paramHost.innerHTML = model.params.filter(p => p.type !== "select").map(p => {
      const val = STATE.params[p.key] ?? p.val;
      const dec = p.step < 0.01 ? 3 : p.step < 0.1 ? 2 : 1;
      return `
        <div class="tb-param-row">
          <div class="tb-param-top">
            <span>${esc(p.label)}</span>
            <span class="tb-param-val" id="tb-pval-${esc(p.key)}">${Number(val).toFixed(dec)}</span>
          </div>
          <input type="range" class="tb-range" data-pkey="${esc(p.key)}" data-dec="${dec}" min="${p.min}" max="${p.max}" step="${p.step}" value="${val}" />
        </div>
      `;
    }).join("");

    paramHost.querySelectorAll("input[data-pkey]").forEach(inp => {
      inp.addEventListener("input", () => {
        const k = inp.dataset.pkey;
        const dec = parseInt(inp.dataset.dec, 10) || 2;
        const v = parseFloat(inp.value);
        STATE.params[k] = v;
        const lbl = document.getElementById(`tb-pval-${k}`);
        if (lbl) lbl.textContent = v.toFixed(dec);
        scheduleSolve({ includeAll: STATE.activeSubTab === "surf_dos" });
      });
    });

    refCard.innerHTML = `
      <div class="tb-ref-box">
        <div class="tb-formula-line">${esc(model.formula)}</div>
        <div style="margin-bottom:4px;">${esc(model.description)}</div>
        <div style="font-size:0.74rem;color:#78716c;"><strong>Reference:</strong> ${esc(model.reference)}</div>
      </div>
    `;
  }

  // ---- Update 4 KPI Telemetry Cards ----
  function renderKpis() {
    const host = document.getElementById("tb-kpi-grid");
    if (!host) return;
    const comp = STATE.compiled;
    const b = STATE.bands;
    const d = STATE.dos;
    const sm = b?.summary;

    const basisBadge = document.getElementById("tb-basis-badge");
    if (basisBadge && comp) {
      basisBadge.textContent = `${comp.N}×${comp.N} ${comp.spinful ? "Spinful" : "Spinless"}`;
    }

    const gapText = !sm ? "—"
      : sm.gap < 0.005 ? "0.000 eV (Metallic / Dirac)"
      : `${fmt(sm.gap, 3)} eV (${sm.isDirect ? "Direct" : "Indirect"})`;

    const bwText = sm ? `Total span ${fmt(sm.totalSpan, 3)} eV • Band 1 BW ${fmt(sm.bandwidth0, 3)} eV` : "—";

    let spinValleyMain = "—";
    let spinValleySub = "Click any band point for m*/m₀";
    if (sm) {
      if (sm.spinSplitK != null && sm.spinSplitK > 1e-4) {
        spinValleyMain = `ΔE_SO(K) = ${(sm.spinSplitK * 1000).toFixed(1)} meV`;
        spinValleySub = `⟨Sz⟩(K)=${fmt(sm.spinSzK, 2)}, ⟨Sz⟩(K')=${fmt(sm.spinSzKp, 2)}`;
      } else if (sm.cbmMass != null || sm.vbmMass != null) {
        spinValleyMain = `m*_e=${sm.cbmMass != null ? fmt(sm.cbmMass, 2) : "—"} • m*_h=${sm.vbmMass != null ? fmt(Math.abs(sm.vbmMass), 2) : "—"} m₀`;
        spinValleySub = `Parabolic band-edge mass fit`;
      } else {
        spinValleyMain = `E_F = ${d ? fmt(d.eFermi, 3) + " eV" : "—"}`;
        spinValleySub = `${b.orbNames.join(", ")} orbitals`;
      }
    }

    host.innerHTML = `
      <div class="tb-kpi-card">
        <div class="tb-kpi-label">Active Model &amp; Basis</div>
        <div class="tb-kpi-val">${esc(getActiveModelTitle())}</div>
        <div class="tb-kpi-sub">${comp ? `${comp.dim}D • ${comp.N}×${comp.N} ${comp.spinful ? "Spinful" : "Spinless"} • ${comp.hasOverlap ? "Non-orthogonal S(k)" : "Orthogonal"}` : "Compiling…"}</div>
      </div>
      <div class="tb-kpi-card">
        <div class="tb-kpi-label">Band Gap &amp; Bandwidth</div>
        <div class="tb-kpi-val">${esc(gapText)}</div>
        <div class="tb-kpi-sub">${esc(bwText)}</div>
      </div>
      <div class="tb-kpi-card">
        <div class="tb-kpi-label">Spin-Valley &amp; Effective Mass</div>
        <div class="tb-kpi-val">${esc(spinValleyMain)}</div>
        <div class="tb-kpi-sub">${esc(spinValleySub)}</div>
      </div>
      <div class="tb-kpi-card">
        <div class="tb-kpi-label">Solver Telemetry</div>
        <div class="tb-kpi-val" style="color:${STATE.lastError ? "#b91c1c" : "#0f766e"};">${STATE.lastError ? "Solver Notice" : `${STATE.lastElapsedMs.toFixed(1)} ms (${STATE.solverMode})`}</div>
        <div class="tb-kpi-sub">${STATE.lastError ? esc(STATE.lastError) : (b ? `${b.nk} k-points • ${comp?.M || 0} real-space terms` : "Ready")}</div>
      </div>
    `;
  }

  // ---- Render Active Sub-Tab DOM ----
  function renderSubTabStage() {
    const stage = document.getElementById("tb-stage-body");
    if (!stage) return;

    if (STATE.activeSubTab === "builder") {
      renderBuilderTab(stage);
    } else if (STATE.activeSubTab === "bands") {
      renderBandsTab(stage);
    } else if (STATE.activeSubTab === "surf_dos") {
      renderSurfDosTab(stage);
    } else if (STATE.activeSubTab === "topology") {
      stage.innerHTML = `
        <div class="tb-phase-preview">
          <h3>🌀 Topology, Berry Curvature &amp; Chern Number (Scheduled for Phase 2)</h3>
          <p>Will compute gauge-invariant Berry curvature Ω_n(k) via Kubo velocity formula &amp; Fukui–Hatsugai–Suzuki plaquette integration, quantized Chern number C (Haldane C = ±1), Anomalous Hall conductivity σ_xy(E_F), and Spin/Valley Hall conductivity for TMDs &amp; Kane–Mele.</p>
          <div class="tb-phase-list">
            <span class="tb-phase-chip">Fukui–Hatsugai–Suzuki Chern C</span>
            <span class="tb-phase-chip">Kubo Ω_n(k) 2D BZ Map</span>
            <span class="tb-phase-chip">Hall Conductivity σ_xy(E_F)</span>
            <span class="tb-phase-chip">Wannier90 (*_hr.dat) Importer</span>
          </div>
        </div>
      `;
    } else if (STATE.activeSubTab === "ribbon") {
      stage.innerHTML = `
        <div class="tb-phase-preview">
          <h3>📏 Nanoribbons, Slabs &amp; Topological Edge States (Scheduled for Phase 2)</h3>
          <p>Will construct finite-width open-boundary supercells (N = 4–40 unit cells) for Zigzag/Armchair graphene, SSH chains, Haldane chiral edge modes, and Kane–Mele helical edge states, color-coded by edge-localization weight with real-space |ψ_n(y)|² wavefunction inspection.</p>
          <div class="tb-phase-list">
            <span class="tb-phase-chip">Zigzag &amp; Armchair Ribbons</span>
            <span class="tb-phase-chip">Edge-Localization Fat-Bands</span>
            <span class="tb-phase-chip">SSH Zero Modes</span>
            <span class="tb-phase-chip">Chiral &amp; Helical Edge Crossing</span>
          </div>
        </div>
      `;
    } else if (STATE.activeSubTab === "optics") {
      stage.innerHTML = `
        <div class="tb-phase-preview">
          <h3>🌈 Optical Conductivity &amp; Valley Circular Dichroism (Scheduled for Phase 3)</h3>
          <p>Will evaluate Kubo–Greenwood interband optical conductivity Re σ_xx(ω), dielectric ε₂(ω), absorption α(ω), and k-resolved valley-selective circular dichroism η(k) = (|P₊|² − |P₋|²)/(|P₊|² + |P₋|²) across the 1st BZ for monolayer &amp; Janus TMDs.</p>
          <div class="tb-phase-list">
            <span class="tb-phase-chip">Kubo–Greenwood σ(ω)</span>
            <span class="tb-phase-chip">Valley Circular Dichroism η(k)</span>
            <span class="tb-phase-chip">Joint DOS &amp; Transition Dipoles</span>
          </div>
        </div>
      `;
    } else if (STATE.activeSubTab === "fit") {
      stage.innerHTML = `
        <div class="tb-phase-preview">
          <h3>🎯 DFT-to-TB Parameter Fitting Workbench (Scheduled for Phase 3)</h3>
          <p>Will import reference DFT bands directly from CastAn (CASTEP .bands), VaspAn (VASP EIGENVAL), or CSV, overlay DFT vs TB live, and optimize on-site energies, Slater–Koster integrals &amp; SOC in the Web Worker using Nelder–Mead / Powell RMS minimization with Wannier90 *_hr.dat export.</p>
          <div class="tb-phase-list">
            <span class="tb-phase-chip">CastAn &amp; VaspAn Band Bridge</span>
            <span class="tb-phase-chip">Nelder–Mead / Powell Optimizer</span>
            <span class="tb-phase-chip">Live RMS Error Curve</span>
            <span class="tb-phase-chip">Export wannier90_hr.dat</span>
          </div>
        </div>
      `;
    }
  }

  // ---- TAB 1: Model & Lattice Builder ----
  function renderBuilderTab(stage) {
    const selIdx = Math.max(0, STATE.kPath.findIndex(pt =>
      Math.hypot(pt.k[0] - STATE.inspectKFrac[0], pt.k[1] - STATE.inspectKFrac[1], pt.k[2] - STATE.inspectKFrac[2]) < 1e-3
    ));
    const kTickOptions = STATE.kPath.map((pt, i) => `<option value="${i}" ${i === selIdx ? "selected" : ""}>${esc(pt.label)} (${pt.k.map(v => fmt(v, 2)).join(", ")})</option>`).join("");
    stage.innerHTML = `
      <div class="tb-grid-builder">
        <!-- Left: 3D Real-Space Lattice & 1st Brillouin Zone Viewer -->
        <div class="tb-card">
          <div class="tb-toolbar">
            <div class="tb-toolbar-group">
              <button type="button" class="tb-btn tb-btn-sm ${STATE.latView.mode === "real" ? "active" : ""}" id="tb-lat-mode-real">Lattice &amp; Bonds</button>
              <button type="button" class="tb-btn tb-btn-sm ${STATE.latView.mode === "bz" ? "active" : ""}" id="tb-lat-mode-bz">1st Brillouin Zone</button>
            </div>
            <div class="tb-toolbar-group">
              <button type="button" class="tb-btn tb-btn-sm" id="tb-lat-reset">↺ Reset</button>
              <button type="button" class="tb-btn tb-btn-sm" id="tb-lat-copy">📋 Copy HD</button>
              <button type="button" class="tb-btn tb-btn-sm" id="tb-lat-png">🖼️ PNG</button>
            </div>
          </div>
          <div class="tb-canvas-wrap">
            <canvas id="tb-canvas-lattice" class="tb-canvas tb-canvas-sm"></canvas>
          </div>
          <div class="tb-readout-strip">
            <span>Drag to rotate • Scroll to zoom • Dashed orange box = home unit cell</span>
            <span class="tb-mono" id="tb-lat-metrics"></span>
          </div>
        </div>

        <!-- Right: Live Numerical H(k) Matrix Inspector -->
        <div class="tb-card">
          <div class="tb-toolbar">
            <div class="tb-toolbar-group">
              <h3 class="tb-card-title">Live H(k) Matrix Inspector</h3>
            </div>
            <div class="tb-toolbar-group">
              <select class="tb-select" id="tb-hk-preset" style="width:auto;padding:4px 8px;">
                ${kTickOptions}
              </select>
            </div>
          </div>
          <div style="display:flex;gap:6px;align-items:center;margin-bottom:8px;flex-wrap:wrap;">
            <span style="font-size:0.78rem;font-weight:600;color:#57534e;">Fractional k =</span>
            <input type="number" step="0.05" id="tb-hk-k1" class="tb-input" style="width:74px;padding:4px 6px;" value="${fmt(STATE.inspectKFrac[0], 3)}" />
            <input type="number" step="0.05" id="tb-hk-k2" class="tb-input" style="width:74px;padding:4px 6px;" value="${fmt(STATE.inspectKFrac[1], 3)}" />
            <input type="number" step="0.05" id="tb-hk-k3" class="tb-input" style="width:74px;padding:4px 6px;" value="${fmt(STATE.inspectKFrac[2], 3)}" />
            <button type="button" class="tb-btn tb-btn-sm tb-btn-primary" id="tb-hk-eval">Evaluate H(k)</button>
          </div>
          <div class="tb-matrix-scroll" id="tb-hk-matrix-box"></div>
          <div class="tb-readout-strip" id="tb-hk-eigs-box" style="margin-top:8px;"></div>
        </div>
      </div>

      <!-- Bottom: Sites, Orbitals & Slater-Koster / Hopping Table -->
      <div class="tb-card" style="margin-top:12px;">
        <div class="tb-card-head">
          <h3 class="tb-card-title">Atomic Sites, Orbital Basis &amp; Real-Space Hoppings</h3>
          <span style="font-size:0.78rem;color:#57534e;">Live compiled basis &amp; hopping shells (in eV &amp; Å)</span>
        </div>
        <div class="tb-grid-2">
          <div class="tb-table-wrap" id="tb-sites-table-box"></div>
          <div class="tb-table-wrap" id="tb-hops-table-box"></div>
        </div>
      </div>
    `;

    // Lattice mode buttons
    document.getElementById("tb-lat-mode-real")?.addEventListener("click", () => {
      STATE.latView.mode = "real";
      document.getElementById("tb-lat-mode-real").classList.add("active");
      document.getElementById("tb-lat-mode-bz").classList.remove("active");
      drawLatticeCanvas();
    });
    document.getElementById("tb-lat-mode-bz")?.addEventListener("click", () => {
      STATE.latView.mode = "bz";
      document.getElementById("tb-lat-mode-bz").classList.add("active");
      document.getElementById("tb-lat-mode-real").classList.remove("active");
      drawLatticeCanvas();
    });
    document.getElementById("tb-lat-reset")?.addEventListener("click", () => {
      STATE.latView.yaw = 0.54; STATE.latView.pitch = 0.68; STATE.latView.zoom = 1.0;
      drawLatticeCanvas();
    });
    document.getElementById("tb-lat-copy")?.addEventListener("click", async () => {
      const ok = await global.TB_PLOTS.copyCanvasHD(document.getElementById("tb-canvas-lattice"));
      notify(ok ? "Copied Lattice/BZ PNG to clipboard." : "Clipboard unavailable — use PNG export.");
    });
    document.getElementById("tb-lat-png")?.addEventListener("click", () => {
      const c = document.getElementById("tb-canvas-lattice");
      if (c) c.toBlob(b => global.TB_PLOTS.downloadBlob(b, `tb_${STATE.modelId}_${STATE.latView.mode}.png`, "image/png"));
    });

    // Interactive drag-orbit & zoom on Lattice canvas
    const cLat = document.getElementById("tb-canvas-lattice");
    if (cLat) {
      let dragging = false, lx = 0, ly = 0;
      cLat.addEventListener("pointerdown", e => { dragging = true; lx = e.clientX; ly = e.clientY; cLat.setPointerCapture(e.pointerId); });
      cLat.addEventListener("pointermove", e => {
        if (!dragging) return;
        STATE.latView.yaw += (e.clientX - lx) * 0.01;
        STATE.latView.pitch = Math.max(-1.45, Math.min(1.45, STATE.latView.pitch + (e.clientY - ly) * 0.01));
        lx = e.clientX; ly = e.clientY;
        drawLatticeCanvas();
      });
      cLat.addEventListener("pointerup", () => { dragging = false; });
      cLat.addEventListener("wheel", e => {
        e.preventDefault();
        STATE.latView.zoom = Math.max(0.45, Math.min(2.8, STATE.latView.zoom * (e.deltaY > 0 ? 0.92 : 1.09)));
        drawLatticeCanvas();
      }, { passive: false });
    }

    // H(k) inspector bindings
    document.getElementById("tb-hk-preset")?.addEventListener("change", (e) => {
      const pt = STATE.kPath[parseInt(e.target.value, 10) || 0];
      if (!pt) return;
      STATE.inspectKFrac = [...pt.k];
      document.getElementById("tb-hk-k1").value = fmt(pt.k[0], 3);
      document.getElementById("tb-hk-k2").value = fmt(pt.k[1], 3);
      document.getElementById("tb-hk-k3").value = fmt(pt.k[2], 3);
      solveInspectMatrixOnly();
    });
    document.getElementById("tb-hk-eval")?.addEventListener("click", () => {
      STATE.inspectKFrac = [
        parseFloat(document.getElementById("tb-hk-k1").value) || 0,
        parseFloat(document.getElementById("tb-hk-k2").value) || 0,
        parseFloat(document.getElementById("tb-hk-k3").value) || 0
      ];
      solveInspectMatrixOnly();
    });

    drawLatticeCanvas();
    renderHkMatrixTable();
    renderBuilderTables();
  }

  function drawLatticeCanvas() {
    const c = document.getElementById("tb-canvas-lattice");
    if (!c || !STATE.compiled) return;
    global.TB_PLOTS.renderLattice3D(c, STATE.compiled, STATE.latView, { kPath: STATE.kPath, format: STATE.format });
    const met = document.getElementById("tb-lat-metrics");
    if (met) {
      const P = global.TB_PHYSICS;
      const a1 = P.vNorm(STATE.compiled.A[0]), a2 = P.vNorm(STATE.compiled.A[1]);
      met.textContent = `|a₁|=${fmt(a1, 2)} Å, |a₂|=${fmt(a2, 2)} Å`;
    }
  }

  function renderHkMatrixTable() {
    const box = document.getElementById("tb-hk-matrix-box");
    const eigsBox = document.getElementById("tb-hk-eigs-box");
    if (!box || !STATE.hk) return;
    const hk = STATE.hk;
    const N = hk.N;
    const fmtC = (re, im) => {
      const aRe = Math.abs(re) < 1e-4 ? 0 : re;
      const aIm = Math.abs(im) < 1e-4 ? 0 : im;
      if (aRe === 0 && aIm === 0) return "0";
      if (aIm === 0) return aRe.toFixed(3);
      if (aRe === 0) return `${aIm >= 0 ? "" : "−"}${Math.abs(aIm).toFixed(3)}i`;
      return `${aRe.toFixed(2)}${aIm >= 0 ? "+" : "−"}${Math.abs(aIm).toFixed(2)}i`;
    };

    let html = `<table class="tb-matrix-table"><thead><tr><th>H(k)</th>${hk.labels.map(l => `<th>${esc(l)}</th>`).join("")}</tr></thead><tbody>`;
    for (let i = 0; i < N; i++) {
      html += `<tr><th>${esc(hk.labels[i])}</th>`;
      for (let j = 0; j < N; j++) {
        const re = hk.Hre[i * N + j], im = hk.Him[i * N + j];
        const nz = Math.hypot(re, im) > 1e-4;
        html += `<td class="${nz ? "tb-mat-nz" : ""}">${fmtC(re, im)}</td>`;
      }
      html += `</tr>`;
    }
    html += `</tbody></table>`;
    box.innerHTML = html;

    if (eigsBox) {
      eigsBox.innerHTML = `<span><strong>Eigenvalues E_n(k) (eV):</strong></span><span class="tb-mono">${hk.evals.map(v => v.toFixed(4)).join(",  ")}</span>`;
    }
  }

  function renderBuilderTables() {
    const sBox = document.getElementById("tb-sites-table-box");
    const hBox = document.getElementById("tb-hops-table-box");
    if (!sBox || !hBox || !STATE.compiled) return;
    const comp = STATE.compiled;

    // Sites & Orbitals table
    let sHtml = `<table class="tb-data-table"><thead><tr><th>#</th><th>Site / Species</th><th>Fractional (x, y, z)</th><th>Orbitals &amp; ε₀ (eV)</th></tr></thead><tbody>`;
    comp.sites.forEach((s, i) => {
      const orbs = comp.orbitals.filter(o => o.siteIdx === i);
      sHtml += `<tr>
        <td>${i + 1}</td>
        <td><strong>${esc(s.label)}</strong> (${esc(s.species)})</td>
        <td class="tb-mono">(${s.frac.map(v => v.toFixed(3)).join(", ")})</td>
        <td class="tb-mono">${orbs.map(o => `${o.orb}:${o.onsite.toFixed(2)}`).join(", ")}</td>
      </tr>`;
    });
    sHtml += `</tbody></table>`;
    sBox.innerHTML = sHtml;

    // Top unique non-zero off-site hopping terms
    const rows = [];
    for (let i = 0; i < comp.M && rows.length < 40; i++) {
      const d = Math.hypot(comp.tDx[i], comp.tDy[i], comp.tDz[i]);
      const mag = Math.hypot(comp.tRe[i], comp.tIm[i]);
      if (d < 1e-4 || mag < 1e-5) continue;
      if (comp.tA[i] >= comp.nOrb || comp.tB[i] >= comp.nOrb) continue;
      const oa = comp.orbitals[comp.tA[i]], ob = comp.orbitals[comp.tB[i]];
      rows.push({
        pair: `${oa.sublattice}:${oa.orb} → ${ob.sublattice}:${ob.orb}`,
        d: d.toFixed(3),
        t: `${comp.tRe[i].toFixed(3)}${Math.abs(comp.tIm[i]) > 1e-4 ? (comp.tIm[i] >= 0 ? "+" : "−") + Math.abs(comp.tIm[i]).toFixed(3) + "i" : ""}`
      });
    }
    let hHtml = `<table class="tb-data-table"><thead><tr><th>Hopping Channel</th><th>|d| (Å)</th><th>t_ab (eV)</th></tr></thead><tbody>`;
    rows.forEach(r => {
      hHtml += `<tr><td class="tb-mono">${esc(r.pair)}</td><td class="tb-mono">${r.d}</td><td class="tb-mono">${r.t}</td></tr>`;
    });
    if (!rows.length) hHtml += `<tr><td colspan="3">No inter-site hoppings.</td></tr>`;
    hHtml += `</tbody></table>`;
    hBox.innerHTML = hHtml;
  }

  // ---- TAB 2: Band Structure, Fat-Bands & Effective Mass ----
  function renderBandsTab(stage) {
    const kStr = STATE.kPath.map(p => p.label).join("-");
    const orbOpts = (STATE.bands?.orbNames || []).map(nm => `<option value="${esc(nm)}" ${STATE.selectedOrb === nm ? "selected" : ""}>Orbital: ${esc(nm)}</option>`).join("");
    stage.innerHTML = `
      <div class="tb-card">
        <div class="tb-toolbar">
          <div class="tb-toolbar-group">
            <select class="tb-select" id="tb-band-colormode" style="width:auto;padding:5px 8px;">
              <option value="standard" ${STATE.bandColorMode === "standard" ? "selected" : ""}>Standard Bands</option>
              <option value="orbital" ${STATE.bandColorMode === "orbital" ? "selected" : ""}>Orbital Fat-Bands</option>
              <option value="sublattice" ${STATE.bandColorMode === "sublattice" ? "selected" : ""}>Sublattice Fat-Bands</option>
              <option value="spinZ" ${STATE.bandColorMode === "spinZ" ? "selected" : ""}>Spin Projection ⟨Sz⟩</option>
              <option value="spinX" ${STATE.bandColorMode === "spinX" ? "selected" : ""}>Spin Projection ⟨Sx⟩</option>
              <option value="spinY" ${STATE.bandColorMode === "spinY" ? "selected" : ""}>Spin Projection ⟨Sy⟩</option>
            </select>
            <select class="tb-select" id="tb-band-orbsel" style="width:auto;padding:5px 8px;display:${STATE.bandColorMode === "orbital" ? "inline-block" : "none"};">
              <option value="all" ${STATE.selectedOrb === "all" ? "selected" : ""}>All Orbitals (Dominant)</option>
              ${orbOpts}
            </select>
            <label class="tb-check-label" style="margin-left:4px;">
              <input type="checkbox" id="tb-chk-splitdos" ${STATE.splitDos ? "checked" : ""} />
              Band + DOS Split
            </label>
          </div>
          <div class="tb-toolbar-group">
            <input type="text" class="tb-input" id="tb-kpath-input" value="${esc(kStr)}" style="width:142px;padding:4px 8px;" title="Editable high-symmetry k-path (e.g. K'-Γ-M-K-Γ)" />
            <button type="button" class="tb-btn tb-btn-sm" id="tb-kpath-apply">Apply k-path</button>
            <button type="button" class="tb-btn tb-btn-sm" id="tb-band-reset">↺ Reset</button>
            <button type="button" class="tb-btn tb-btn-sm" id="tb-band-copy">📋 Copy HD</button>
            <button type="button" class="tb-btn tb-btn-sm" id="tb-band-png">🖼️ PNG 600 DPI</button>
            <button type="button" class="tb-btn tb-btn-sm" id="tb-band-svg">📐 SVG</button>
            <button type="button" class="tb-btn tb-btn-sm" id="tb-band-csv">📊 CSV</button>
          </div>
        </div>

        <div class="tb-canvas-wrap">
          <canvas id="tb-canvas-bands" class="tb-canvas"></canvas>
        </div>

        <div class="tb-readout-strip" id="tb-band-readout">
          <span>Scroll to zoom • Drag to pan • <strong>Click any band curve</strong> to fit local Effective Mass m*/m₀ &amp; group velocity v_g(k).</span>
        </div>
      </div>
    `;

    // Toolbar controls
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
    document.getElementById("tb-kpath-apply")?.addEventListener("click", () => {
      const pts = parseKPathString(document.getElementById("tb-kpath-input").value);
      if (!pts) { notify("Invalid k-path. Try e.g. K'-Γ-M-K-Γ or Γ-X-M-Y-Γ."); return; }
      STATE.kPath = pts;
      STATE.bandView = {};
      STATE.pickedPoint = null;
      scheduleSolve({ immediate: true });
    });
    document.getElementById("tb-band-reset")?.addEventListener("click", () => {
      STATE.bandView = {};
      STATE.pickedPoint = null;
      drawBandCanvas();
    });
    document.getElementById("tb-band-copy")?.addEventListener("click", async () => {
      const ok = await global.TB_PLOTS.copyCanvasHD(document.getElementById("tb-canvas-bands"));
      notify(ok ? "Copied high-DPI band structure to clipboard." : "Clipboard blocked — use PNG or SVG export.");
    });
    document.getElementById("tb-band-png")?.addEventListener("click", () => {
      if (!STATE.bands) return;
      const off = document.createElement("canvas");
      global.TB_PLOTS.renderBandPlot(off, STATE.bands, STATE.dos, {
        w: 960, h: 560, scaleOverride: 4,
        colorMode: STATE.bandColorMode, selectedOrb: STATE.selectedOrb,
        splitDos: STATE.splitDos, eFermi: STATE.dos?.eFermi,
        title: getActiveModelTitle(), format: STATE.format, view: STATE.bandView,
        pickedPoint: STATE.pickedPoint
      });
      off.toBlob(b => global.TB_PLOTS.downloadBlob(b, `tb_${STATE.modelId}_bands_600dpi.png`, "image/png"));
      notify("Exported 600 DPI publication PNG.");
    });
    document.getElementById("tb-band-svg")?.addEventListener("click", () => {
      if (!STATE.bands) return;
      const svg = global.TB_PLOTS.generateBandSVG(STATE.bands, { title: getActiveModelTitle(), eFermi: STATE.dos?.eFermi, format: STATE.format });
      global.TB_PLOTS.downloadBlob(svg, `tb_${STATE.modelId}_bands.svg`, "image/svg+xml;charset=utf-8");
      notify("Exported vector SVG band structure.");
    });
    document.getElementById("tb-band-csv")?.addEventListener("click", () => {
      if (!STATE.bands) return;
      global.TB_PLOTS.exportBandCSV(STATE.bands, `tb_${STATE.modelId}_bands.csv`);
      notify("Exported band structure CSV.");
    });

    bindBandCanvasInteraction();
    drawBandCanvas();
  }

  function bindBandCanvasInteraction() {
    const c = document.getElementById("tb-canvas-bands");
    if (!c) return;
    let dragging = false, moved = false, startX = 0, startY = 0, startView = null;

    c.addEventListener("wheel", (e) => {
      const r = STATE.lastBandRect;
      if (!r) return;
      e.preventDefault();
      const rect = c.getBoundingClientRect();
      const mx = e.clientX - rect.left, my = e.clientY - rect.top;
      if (mx < r.padL || mx > r.padL + r.plotW || my < r.padT || my > r.padT + r.plotH) return;
      const fx = (mx - r.padL) / r.plotW;
      const fy = (r.padT + r.plotH - my) / r.plotH;
      const factor = e.deltaY > 0 ? 1.15 : 0.86;
      const curXSpan = r.xMax - r.xMin, curYSpan = r.yMax - r.yMin;
      const newXSpan = Math.min(r.kMaxFull - r.kMinFull, Math.max(0.05, curXSpan * factor));
      const newYSpan = Math.min((r.eMaxFull - r.eMinFull) * 2.5, Math.max(0.08, curYSpan * factor));
      const xCenter = r.xMin + fx * curXSpan;
      const yCenter = r.yMin + fy * curYSpan;
      STATE.bandView = {
        xMin: Math.max(r.kMinFull, xCenter - fx * newXSpan),
        xMax: Math.min(r.kMaxFull, xCenter + (1 - fx) * newXSpan),
        yMin: yCenter - fy * newYSpan,
        yMax: yCenter + (1 - fy) * newYSpan
      };
      drawBandCanvas();
    }, { passive: false });

    c.addEventListener("pointerdown", (e) => {
      const r = STATE.lastBandRect;
      if (!r) return;
      dragging = true; moved = false;
      startX = e.clientX; startY = e.clientY;
      startView = { xMin: r.xMin, xMax: r.xMax, yMin: r.yMin, yMax: r.yMax };
      c.setPointerCapture(e.pointerId);
    });

    c.addEventListener("pointermove", (e) => {
      const r = STATE.lastBandRect;
      if (!r || !STATE.bands) return;
      const rect = c.getBoundingClientRect();
      const mx = e.clientX - rect.left, my = e.clientY - rect.top;

      if (dragging && startView) {
        const dxPx = e.clientX - startX, dyPx = e.clientY - startY;
        if (Math.hypot(dxPx, dyPx) > 4) moved = true;
        if (moved) {
          const dxVal = -(dxPx / r.plotW) * (startView.xMax - startView.xMin);
          const dyVal = (dyPx / r.plotH) * (startView.yMax - startView.yMin);
          STATE.bandView = {
            xMin: startView.xMin + dxVal,
            xMax: startView.xMax + dxVal,
            yMin: startView.yMin + dyVal,
            yMax: startView.yMax + dyVal
          };
          drawBandCanvas();
          return;
        }
      }

      if (mx >= r.padL && mx <= r.padL + r.plotW && my >= r.padT && my <= r.padT + r.plotH) {
        const s = r.xMin + ((mx - r.padL) / r.plotW) * (r.xMax - r.xMin);
        const E = r.yMax - ((my - r.padT) / r.plotH) * (r.yMax - r.yMin);
        STATE.hoverPoint = { s, E };
        drawBandCanvas();
      } else if (STATE.hoverPoint) {
        STATE.hoverPoint = null;
        drawBandCanvas();
      }
    });

    c.addEventListener("pointerup", (e) => {
      const wasClick = dragging && !moved;
      dragging = false;
      if (!wasClick || !STATE.bands || !STATE.lastBandRect) return;
      const r = STATE.lastBandRect;
      const rect = c.getBoundingClientRect();
      const mx = e.clientX - rect.left, my = e.clientY - rect.top;
      if (mx < r.padL || mx > r.padL + r.plotW || my < r.padT || my > r.padT + r.plotH) return;

      // Snap to nearest band point (ik, b) and fit local parabolic Effective Mass m*/m0
      const b = STATE.bands;
      const sClick = r.xMin + ((mx - r.padL) / r.plotW) * (r.xMax - r.xMin);
      const eClick = r.yMax - ((my - r.padT) / r.plotH) * (r.yMax - r.yMin);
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
      const ds1 = b.kDist[ik] - b.kDist[ik - 1];
      const ds2 = b.kDist[ik + 1] - b.kDist[ik];
      const e0 = b.bands[bestBand][ik - 1], e1 = b.bands[bestBand][ik], e2 = b.bands[bestBand][ik + 1];
      const dE = (e2 - e0) / Math.max(1e-8, ds1 + ds2);
      const d2E = 2 * ((e2 - e1) / Math.max(1e-8, ds2) - (e1 - e0) / Math.max(1e-8, ds1)) / Math.max(1e-8, ds1 + ds2);
      const mEff = Math.abs(d2E) > 1e-4 ? global.TB_PHYSICS.HBAR_EV_A_OVER_M0 / d2E : null;
      const vgMs = b.velMag[bestBand][ik];
      STATE.pickedPoint = {
        band: bestBand, ik, s: b.kDist[ik], E: e1, dE, d2E, mEff, vgMs,
        sz: b.spinful ? b.spinZ[bestBand][ik] : null,
        kf: b.ksFrac[ik]
      };
      drawBandCanvas();
    });

    c.addEventListener("dblclick", () => {
      STATE.bandView = {};
      STATE.pickedPoint = null;
      drawBandCanvas();
    });
  }

  function drawBandCanvas() {
    const c = document.getElementById("tb-canvas-bands");
    if (!c || !STATE.bands) return;
    // Refresh orbital dropdown options cleanly
    const os = document.getElementById("tb-band-orbsel");
    if (os && os.options.length !== STATE.bands.orbNames.length + 1) {
      os.innerHTML = `<option value="all">All Orbitals (Dominant)</option>` +
        STATE.bands.orbNames.map(nm => `<option value="${esc(nm)}">Orbital: ${esc(nm)}</option>`).join("");
      os.value = STATE.selectedOrb;
    }

    STATE.lastBandRect = global.TB_PLOTS.renderBandPlot(c, STATE.bands, STATE.dos, {
      colorMode: STATE.bandColorMode,
      selectedOrb: STATE.selectedOrb,
      splitDos: STATE.splitDos,
      eFermi: STATE.dos?.eFermi,
      title: `${getActiveModelTitle()} — Electronic Band Structure`,
      format: STATE.format,
      view: STATE.bandView,
      pickedPoint: STATE.pickedPoint,
      hover: STATE.hoverPoint
    });

    const rd = document.getElementById("tb-band-readout");
    if (rd) {
      if (STATE.pickedPoint) {
        const p = STATE.pickedPoint;
        rd.innerHTML = `
          <span><strong>Picked Band ${p.band + 1}</strong> at k_frac=(${p.kf.map(v => v.toFixed(2)).join(", ")})</span>
          <span class="tb-mono">E = ${fmt(p.E, 4)} eV • m*/m₀ = <strong>${p.mEff != null ? fmt(p.mEff, 3) : "linear"}</strong> • |v_g| = ${(p.vgMs / 1e5).toFixed(2)}×10⁵ m/s${p.sz != null ? ` • ⟨Sz⟩ = ${fmt(p.sz, 3)}` : ""}</span>
        `;
      } else if (STATE.hoverPoint) {
        rd.innerHTML = `<span>Cursor along k-path: <strong class="tb-mono">s = ${fmt(STATE.hoverPoint.s, 3)} Å⁻¹, E = ${fmt(STATE.hoverPoint.E, 3)} eV</strong></span><span>Click any band curve to fit parabolic Effective Mass m*/m₀</span>`;
      } else {
        const sm = STATE.bands.summary;
        rd.innerHTML = `
          <span>Scroll to zoom • Drag to pan • Double-click to reset • <strong>Click any band</strong> for local Effective Mass m*/m₀</span>
          <span class="tb-mono">E ∈ [${fmt(sm.eMin, 3)}, ${fmt(sm.eMax, 3)}] eV • Gap = ${fmt(sm.gap, 3)} eV</span>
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

    stage.innerHTML = `
      <div class="tb-grid-2">
        <!-- Left: 2D BZ Heatmap & Fermi Contours / 3D Surface -->
        <div class="tb-card">
          <div class="tb-toolbar">
            <div class="tb-toolbar-group">
              <button type="button" class="tb-btn tb-btn-sm ${STATE.surfMode === "2d" ? "active" : ""}" id="tb-surf-2d">2D BZ Heatmap</button>
              <button type="button" class="tb-btn tb-btn-sm ${STATE.surfMode === "3d" ? "active" : ""}" id="tb-surf-3d">3D Surface</button>
              <select class="tb-select" id="tb-surf-band" style="width:auto;padding:4px 8px;">${bandOpts}</select>
            </div>
            <div class="tb-toolbar-group">
              <label class="tb-check-label" title="Overlay spin texture <Sx, Sy, Sz> arrows (spinful models)">
                <input type="checkbox" id="tb-surf-spin" ${STATE.surfShowSpin ? "checked" : ""} /> Spin Texture
              </label>
              <button type="button" class="tb-btn tb-btn-sm" id="tb-surf-copy">📋 Copy HD</button>
              <button type="button" class="tb-btn tb-btn-sm" id="tb-surf-png">🖼️ PNG</button>
            </div>
          </div>

          <div style="display:flex;align-items:center;gap:10px;margin-bottom:8px;flex-wrap:wrap;">
            <span style="font-size:0.78rem;font-weight:600;color:#44403c;">Fermi / Iso-Energy Contour E = <span class="tb-mono" id="tb-surf-eval">${fmt(STATE.surfContourE ?? 0, 2)}</span> eV</span>
            <input type="range" class="tb-range" id="tb-surf-erng" style="flex:1;min-width:120px;" min="${STATE.surface ? STATE.surface.eMin : -4}" max="${STATE.surface ? STATE.surface.eMax : 4}" step="0.02" value="${STATE.surfContourE ?? 0}" />
          </div>

          <div class="tb-canvas-wrap">
            <canvas id="tb-canvas-surf" class="tb-canvas tb-canvas-sq"></canvas>
          </div>
          <div class="tb-readout-strip">
            <span>White dashed polygon = Wigner–Seitz 1st Brillouin Zone • Yellow/orange line = E contour</span>
          </div>
        </div>

        <!-- Right: Total & Projected DOS + E_F Auto-Solver -->
        <div class="tb-card">
          <div class="tb-toolbar">
            <div class="tb-toolbar-group">
              <h3 class="tb-card-title">Total &amp; Orbital PDOS</h3>
              <select class="tb-select" id="tb-dos-broaden" style="width:auto;padding:4px 8px;">
                <option value="gaussian" ${STATE.dosBroaden === "gaussian" ? "selected" : ""}>Gaussian</option>
                <option value="lorentzian" ${STATE.dosBroaden === "lorentzian" ? "selected" : ""}>Lorentzian</option>
              </select>
            </div>
            <div class="tb-toolbar-group">
              <button type="button" class="tb-btn tb-btn-sm" id="tb-dos-copy">📋 Copy HD</button>
              <button type="button" class="tb-btn tb-btn-sm" id="tb-dos-png">🖼️ PNG</button>
              <button type="button" class="tb-btn tb-btn-sm" id="tb-dos-csv">📊 CSV</button>
            </div>
          </div>

          <div class="tb-inline-2" style="margin-bottom:8px;">
            <div class="tb-param-row">
              <div class="tb-param-top"><span>Smearing σ (eV)</span><span class="tb-param-val" id="tb-dos-sig-val">${STATE.dosSigma.toFixed(3)}</span></div>
              <input type="range" class="tb-range" id="tb-dos-sig-rng" min="0.015" max="0.25" step="0.005" value="${STATE.dosSigma}" />
            </div>
            <div class="tb-param-row">
              <div class="tb-param-top"><span>Filling N_e (auto E_F)</span><span class="tb-param-val" id="tb-dos-ne-val">${Number(curNe).toFixed(1)} / ${maxNe}</span></div>
              <input type="range" class="tb-range" id="tb-dos-ne-rng" min="0.1" max="${Math.max(0.5, maxNe - 0.1)}" step="0.1" value="${curNe}" />
            </div>
          </div>

          <div class="tb-canvas-wrap">
            <canvas id="tb-canvas-dos" class="tb-canvas tb-canvas-sq"></canvas>
          </div>
          <div class="tb-readout-strip" id="tb-dos-vhs-strip"></div>
        </div>
      </div>
    `;

    // 2D/3D Surface controls
    document.getElementById("tb-surf-2d")?.addEventListener("click", () => {
      STATE.surfMode = "2d";
      document.getElementById("tb-surf-2d").classList.add("active");
      document.getElementById("tb-surf-3d").classList.remove("active");
      drawSurfCanvas();
    });
    document.getElementById("tb-surf-3d")?.addEventListener("click", () => {
      STATE.surfMode = "3d";
      document.getElementById("tb-surf-3d").classList.add("active");
      document.getElementById("tb-surf-2d").classList.remove("active");
      drawSurfCanvas();
    });
    document.getElementById("tb-surf-band")?.addEventListener("change", (e) => {
      STATE.surfBandIdx = parseInt(e.target.value, 10) || 0;
      scheduleSolve({ immediate: true, includeAll: true });
    });
    document.getElementById("tb-surf-spin")?.addEventListener("change", (e) => {
      STATE.surfShowSpin = e.target.checked;
      drawSurfCanvas();
    });
    document.getElementById("tb-surf-erng")?.addEventListener("input", (e) => {
      STATE.surfContourE = parseFloat(e.target.value);
      document.getElementById("tb-surf-eval").textContent = STATE.surfContourE.toFixed(2);
      drawSurfCanvas();
    });
    document.getElementById("tb-surf-copy")?.addEventListener("click", async () => {
      const ok = await global.TB_PLOTS.copyCanvasHD(document.getElementById("tb-canvas-surf"));
      notify(ok ? "Copied 2D/3D BZ surface PNG." : "Clipboard blocked — use PNG.");
    });
    document.getElementById("tb-surf-png")?.addEventListener("click", () => {
      const c = document.getElementById("tb-canvas-surf");
      if (c) c.toBlob(b => global.TB_PLOTS.downloadBlob(b, `tb_${STATE.modelId}_bz_${STATE.surfMode}.png`, "image/png"));
    });

    // 3D drag orbit on surface canvas
    const cSurf = document.getElementById("tb-canvas-surf");
    if (cSurf) {
      let dragging = false, lx = 0, ly = 0;
      cSurf.addEventListener("pointerdown", e => { if (STATE.surfMode !== "3d") return; dragging = true; lx = e.clientX; ly = e.clientY; cSurf.setPointerCapture(e.pointerId); });
      cSurf.addEventListener("pointermove", e => {
        if (!dragging || STATE.surfMode !== "3d") return;
        STATE.surfYaw += (e.clientX - lx) * 0.01;
        STATE.surfPitch = Math.max(0.1, Math.min(1.45, STATE.surfPitch + (e.clientY - ly) * 0.01));
        lx = e.clientX; ly = e.clientY;
        drawSurfCanvas();
      });
      cSurf.addEventListener("pointerup", () => { dragging = false; });
    }

    // DOS controls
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
      document.getElementById("tb-dos-ne-val").textContent = `${STATE.dosTargetNe.toFixed(1)} / ${maxNe}`;
      scheduleSolve({ includeAll: true });
    });
    document.getElementById("tb-dos-copy")?.addEventListener("click", async () => {
      const ok = await global.TB_PLOTS.copyCanvasHD(document.getElementById("tb-canvas-dos"));
      notify(ok ? "Copied DOS/PDOS PNG." : "Clipboard blocked — use PNG.");
    });
    document.getElementById("tb-dos-png")?.addEventListener("click", () => {
      const c = document.getElementById("tb-canvas-dos");
      if (c) c.toBlob(b => global.TB_PLOTS.downloadBlob(b, `tb_${STATE.modelId}_dos.png`, "image/png"));
    });
    document.getElementById("tb-dos-csv")?.addEventListener("click", () => {
      if (STATE.dos) global.TB_PLOTS.exportDosCSV(STATE.dos, `tb_${STATE.modelId}_dos_pdos.csv`);
    });

    drawSurfCanvas();
    drawDosCanvas();
  }

  function drawSurfCanvas() {
    const c = document.getElementById("tb-canvas-surf");
    if (!c || !STATE.surface) return;
    // Sync contour slider range if band changed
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
    global.TB_PLOTS.render2DSurface(c, STATE.surface, {
      mode: STATE.surfMode,
      colormap: STATE.format.colormap,
      contourEnergy: STATE.surfContourE,
      showContours: STATE.surfShowContours,
      showSpinTexture: STATE.surfShowSpin,
      yaw: STATE.surfYaw,
      pitch: STATE.surfPitch,
      title: `${STATE.surfMode === "3d" ? "3D Dispersion" : "2D BZ Dispersion"} — Band ${STATE.surface.bandIdx + 1}`,
      format: STATE.format
    });
  }

  function drawDosCanvas() {
    const c = document.getElementById("tb-canvas-dos");
    if (!c || !STATE.dos) return;
    global.TB_PLOTS.renderDosPlot(c, STATE.dos, {
      showPdos: STATE.dosShowPdos,
      eFermi: STATE.dos.eFermi,
      format: STATE.format,
      view: STATE.dosView
    });
    const strip = document.getElementById("tb-dos-vhs-strip");
    if (strip) {
      const peaks = (STATE.dos.vhsPeaks || []).slice(0, 3).map(p => `${p.E.toFixed(2)} eV`).join(", ");
      strip.innerHTML = `
        <span><strong>Solved E_F = ${fmt(STATE.dos.eFermi, 3)} eV</strong> (${STATE.dos.totalK} k-pts)</span>
        <span>van Hove peaks: <strong class="tb-mono">${peaks || "—"}</strong></span>
      `;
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

  // ---- Public Initializer (called by app.js switchTab("tight-binding")) ----
  function initTightBindingTab() {
    if (!_initialized) {
      _initialized = true;
      buildRootDOM();
      selectModel("tmd_3band"); // Start on flagship Monolayer MoS2 3-Band + SOC model!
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
    switchSubTab(sub) {
      STATE.activeSubTab = sub;
      document.querySelectorAll("#tb-subtabs .tb-subtab").forEach(b => b.classList.toggle("active", b.dataset.subtab === sub));
      renderSubTabStage();
      scheduleSolve({ immediate: true, includeAll: sub === "surf_dos" });
    }
  };
  global.initTightBindingTab = initTightBindingTab;
})(typeof window !== "undefined" ? window : globalThis);
