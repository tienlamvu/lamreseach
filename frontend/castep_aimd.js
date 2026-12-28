// ============================================================================
// CastAn — CASTEP Ab Initio Molecular Dynamics (AIMD) Analysis Suite (v259)
// Parses *.castep (MolecularDynamics), *.md (atomic-unit trajectory),
// *_Constant.xcd / *_Temperature.xcd / MD *.xcd XML charts, *.param, *.cell.
// Computes thermodynamics, conservation drift, canonical chi^2(N_DOF) T fit,
// NVT heat capacity C_V, block-averaging error, COM-free RMSD/MSD/Lindemann,
// minimum-image bond lengths, partial/total RDF g(r), forces & VACF -> VDOS.
// ============================================================================

(function () {
  "use strict";

  // Exact CODATA / CASTEP physical conversion constants
  const HA_TO_EV = 27.211386245988;
  const BOHR_TO_A = 0.529177210903;
  const AU_TIME_TO_PS = 2.4188843265857e-5; // 1 a.u. time = 0.024188843 fs
  const HA_TO_K = 315775.02480407;          // E_h / k_B
  const KB_EV_PER_K = 8.617333262145e-5;
  const EV_PER_K_TO_J_MOL_K = 96485.33212;  // N_A * e (J/(mol*eV)) -> eV/K/atom * 96485.33 = J/(mol*K)
  const AU_VEL_TO_A_PER_PS = BOHR_TO_A / AU_TIME_TO_PS; // 21876.9126364 A/ps
  const AU_FORCE_TO_EVA = HA_TO_EV / BOHR_TO_A;         // 51.4220674763 eV/A
  const AU_PRESSURE_TO_GPA = 29421.015697;
  const THZ_TO_CM1 = 33.3564095198;

  const STD_ATOMIC_MASS = {
    H: 1.00794, He: 4.0026, Li: 6.941, Be: 9.0122, B: 10.811, C: 12.0107, N: 14.0067, O: 15.9994,
    F: 18.9984, Ne: 20.1797, Na: 22.9898, Mg: 24.305, Al: 26.9815, Si: 28.0855, P: 30.9738, S: 32.065,
    Cl: 35.453, Ar: 39.948, K: 39.0983, Ca: 40.078, Sc: 44.9559, Ti: 47.867, V: 50.9415, Cr: 51.9961,
    Mn: 54.938, Fe: 55.845, Co: 58.9332, Ni: 58.6934, Cu: 63.546, Zn: 65.38, Ga: 69.723, Ge: 72.64,
    As: 74.9216, Se: 78.96, Br: 79.904, Kr: 83.798, Rb: 85.4678, Sr: 87.62, Y: 88.9059, Zr: 91.224,
    Nb: 92.9064, Mo: 95.96, Ru: 101.07, Rh: 102.9055, Pd: 106.42, Ag: 107.8682, Cd: 112.411,
    In: 114.818, Sn: 118.71, Sb: 121.76, Te: 127.6, I: 126.9045, Xe: 131.293, Cs: 132.9055,
    Ba: 137.327, La: 138.9055, Ce: 140.116, Hf: 178.49, Ta: 180.9479, W: 183.84, Re: 186.207,
    Os: 190.23, Ir: 192.217, Pt: 195.084, Au: 196.9666, Hg: 200.59, Tl: 204.3833, Pb: 207.2, Bi: 208.9804
  };

  const STD_COVALENT_RAD = {
    H: 0.31, B: 0.84, C: 0.76, N: 0.71, O: 0.66, F: 0.57, Na: 1.66, Mg: 1.41, Al: 1.21, Si: 1.11,
    P: 1.07, S: 1.05, Cl: 1.02, K: 2.03, Ca: 1.76, Ti: 1.60, V: 1.53, Cr: 1.39, Mn: 1.39, Fe: 1.32,
    Co: 1.26, Ni: 1.24, Cu: 1.32, Zn: 1.22, Ga: 1.22, Ge: 1.20, As: 1.19, Se: 1.20, Br: 1.20,
    Zr: 1.75, Nb: 1.64, Mo: 1.54, Ru: 1.46, Pd: 1.39, Ag: 1.45, Cd: 1.44, In: 1.42, Sn: 1.39,
    Sb: 1.39, Te: 1.38, I: 1.39, Hf: 1.75, Ta: 1.70, W: 1.62, Pt: 1.36, Au: 1.36, Pb: 1.46, Bi: 1.48
  };

  const AIMD_PALETTE = [
    "#1d4ed8", // Royal blue
    "#dc2626", // Crimson
    "#059669", // Emerald
    "#d97706", // Amber
    "#7c3aed", // Violet
    "#0f766e", // Teal
    "#be185d", // Rose
    "#334155"  // Slate
  ];

  // Global AIMD module state (attached to window for inspection & hooks)
  const AIMD_STATE = {
    standaloneData: null,     // Loaded directly via AIMD pane loader or Demo
    lastAnalysis: null,       // Latest computeCastepAimdAnalysis result
    activeView: "overview",   // "overview" | "conservation" | "structure" | "dynamics"
    energyMode: "rel_mev_atom", // "rel_mev_atom" | "rel_ev" | "abs_ev"
    tEqPs: 0.50,              // Equilibration burn-in cutoff (ps)
    tEqAutoSetForKey: "",     // Avoid overwriting user's manual t_eq edit
    maWindow: 25,             // Running average window (steps)
    removeCom: true,          // Subtract COM drift & per-timestep COM velocity for MSD/VACF/VDOS
    vdosUnit: "cm1",          // "cm1" | "thz"
    maxLagFrac: 0.35,         // Default ~1/3 of production trajectory (0.8–1.2 ps on 2.7 ps run)
    maxLagPs: null,           // Optional explicit lag override in ps
    wavenumberMax: 1200,      // Configurable VDOS upper wavenumber bound (cm^-1)
    vdosWindow: "half_hann",  // "half_hann" | "gaussian"
    stepTableFilter: "all",   // "all" | "prod"
    stepTableLimit: 120,
    hoverInfo: null
  };
  window.CASTEP_AIMD_STATE = AIMD_STATE;

  function _esc(s) {
    if (typeof window.escapeHtml === "function") return window.escapeHtml(s);
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;")
      .replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  function _getPlotStyle() {
    if (typeof window.getCastepPlotStyle === "function") return window.getCastepPlotStyle();
    return {
      fontFamily: "Times New Roman, Times, serif",
      titleSize: 13, axisLabelSize: 12, tickSize: 11, legendSize: 10.5,
      borderWidth: 1.4, lineWidth: 1.8, tickDir: "in", tickLength: 5,
      gridMode: "light", inkColor: "#0f172a", boldAxes: true, exportScale: 4
    };
  }

  function _getCanvasDpr(w, h) {
    if (typeof window.getCastepCanvasDpr === "function") return window.getCastepCanvasDpr(w, h);
    return Math.min(3, Math.max(1.5, window.devicePixelRatio || 2));
  }

  // Exact in-place Radix-2 Cooley-Tukey FFT (O(N log N)) for multi-origin MSD, VACF & zero-padded VDOS
  function _nextPow2(n) {
    let p = 1;
    while (p < n) p <<= 1;
    return p;
  }

  function _fftRadix2(re, im, inverse = false) {
    const n = re.length;
    for (let i = 1, j = 0; i < n; i++) {
      let bit = n >> 1;
      for (; j & bit; bit >>= 1) j ^= bit;
      j ^= bit;
      if (i < j) {
        let tr = re[i]; re[i] = re[j]; re[j] = tr;
        let ti = im[i]; im[i] = im[j]; im[j] = ti;
      }
    }
    const sign = inverse ? 1 : -1;
    for (let len = 2; len <= n; len <<= 1) {
      const ang = (sign * 2 * Math.PI) / len;
      const wLenR = Math.cos(ang);
      const wLenI = Math.sin(ang);
      const half = len >> 1;
      for (let i = 0; i < n; i += len) {
        let wR = 1, wI = 0;
        for (let j = 0; j < half; j++) {
          const uR = re[i + j], uI = im[i + j];
          const vR = re[i + j + half] * wR - im[i + j + half] * wI;
          const vI = re[i + j + half] * wI + im[i + j + half] * wR;
          re[i + j] = uR + vR;
          im[i + j] = uI + vI;
          re[i + j + half] = uR - vR;
          im[i + j + half] = uI - vI;
          const nwR = wR * wLenR - wI * wLenI;
          wI = wR * wLenI + wI * wLenR;
          wR = nwR;
        }
      }
    }
    if (inverse) {
      const invN = 1 / n;
      for (let i = 0; i < n; i++) { re[i] *= invN; im[i] *= invN; }
    }
  }

  // Exact unnormalized lag autocorrelation sum S(lag) = sum_{t=0}^{N-1-lag} x[t] * x[t+lag] via FFT
  function _fftAutoCorrSums(series, maxLag, nFft, reBuf, imBuf) {
    const N = series.length;
    reBuf.fill(0);
    imBuf.fill(0);
    for (let i = 0; i < N; i++) reBuf[i] = series[i];
    _fftRadix2(reBuf, imBuf, false);
    for (let i = 0; i < nFft; i++) {
      reBuf[i] = reBuf[i] * reBuf[i] + imBuf[i] * imBuf[i];
      imBuf[i] = 0;
    }
    _fftRadix2(reBuf, imBuf, true);
    const out = new Float64Array(maxLag + 1);
    for (let lag = 0; lag <= maxLag; lag++) out[lag] = reBuf[lag];
    return out;
  }

  // Lanczos approximation for ln(Gamma(z)) for exact canonical chi^2(N_DOF) PDF
  function logGamma(z) {
    const g = 7;
    const p = [
      0.99999999999980993, 676.5203681218851, -1259.1392167224028,
      771.32342877765313, -176.61502916214059, 12.507343278686905,
      -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7
    ];
    if (z < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * z)) - logGamma(1 - z);
    z -= 1;
    let x = p[0];
    for (let i = 1; i < g + 2; i++) x += p[i] / (z + i);
    const t = z + g + 0.5;
    return 0.5 * Math.log(2 * Math.PI) + (z + 0.5) * Math.log(t) - t + Math.log(x);
  }

  function chiSqTempPdf(T, T0, dof) {
    if (T <= 0 || T0 <= 0 || dof <= 0) return 0;
    const a = 0.5 * dof;
    const u = T / T0;
    const logP = a * Math.log(a) - logGamma(a) - Math.log(T0) + (a - 1) * Math.log(u) - a * u;
    return Math.exp(logP);
  }

  function det3x3(m) {
    if (!m || m.length < 3) return 0;
    const [a, b, c] = m;
    return Math.abs(
      a[0] * (b[1] * c[2] - b[2] * c[1]) -
      a[1] * (b[0] * c[2] - b[2] * c[0]) +
      a[2] * (b[0] * c[1] - b[1] * c[0])
    );
  }

  function inv3x3(m) {
    const [a, b, c] = m;
    const c00 = b[1] * c[2] - b[2] * c[1];
    const c01 = -(b[0] * c[2] - b[2] * c[0]);
    const c02 = b[0] * c[1] - b[1] * c[0];
    const det = a[0] * c00 + a[1] * c01 + a[2] * c02;
    if (!Number.isFinite(det) || Math.abs(det) < 1e-12) return null;
    const invD = 1 / det;
    return [
      [c00 * invD, (-(a[1] * c[2] - a[2] * c[1])) * invD, (a[1] * b[2] - a[2] * b[1]) * invD],
      [c01 * invD, (a[0] * c[2] - a[2] * c[0]) * invD, (-(a[0] * b[2] - a[2] * b[0])) * invD],
      [c02 * invD, (-(a[0] * c[1] - a[1] * c[0])) * invD, (a[0] * b[1] - a[1] * b[0]) * invD]
    ];
  }

  function latticeParamsFromMatrix(h) {
    if (!h || h.length < 3) return null;
    const norm = v => Math.hypot(v[0], v[1], v[2]);
    const dot = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
    const a = norm(h[0]), b = norm(h[1]), c = norm(h[2]);
    const rad2deg = 180 / Math.PI;
    const clamp = x => Math.max(-1, Math.min(1, x));
    const alpha = Math.acos(clamp(dot(h[1], h[2]) / Math.max(1e-12, b * c))) * rad2deg;
    const beta = Math.acos(clamp(dot(h[0], h[2]) / Math.max(1e-12, a * c))) * rad2deg;
    const gamma = Math.acos(clamp(dot(h[0], h[1]) / Math.max(1e-12, a * b))) * rad2deg;
    return { a, b, c, alpha, beta, gamma, volumeA3: det3x3(h) };
  }

  function fracToCart(u, v, w, h) {
    // CASTEP Real Lattice rows are lattice vectors a, b, c
    return [
      u * h[0][0] + v * h[1][0] + w * h[2][0],
      u * h[0][1] + v * h[1][1] + w * h[2][1],
      u * h[0][2] + v * h[1][2] + w * h[2][2]
    ];
  }

  function buildFormulaFromSpecies(atoms) {
    if (!atoms || !atoms.length) return "";
    const counts = {};
    const order = [];
    for (const at of atoms) {
      const el = at.el || at.element || "X";
      if (!counts[el]) { counts[el] = 0; order.push(el); }
      counts[el]++;
    }
    return order.map(el => counts[el] > 1 ? `${el}${counts[el]}` : el).join("");
  }

  function getSpeciesMass(el, massMap) {
    if (massMap && Number.isFinite(massMap[el]) && massMap[el] > 0) return massMap[el];
    return STD_ATOMIC_MASS[el] || 28.0;
  }

  // ==========================================================================
  // 1. MULTI-FORMAT CASTEP AIMD PARSERS (.castep, .md, .xcd, .param, .cell)
  // ==========================================================================

  function parseCastepAimdParam(text) {
    const out = {};
    if (!text) return out;
    const lines = text.split(/\r?\n/);
    for (const raw of lines) {
      const line = raw.split(/[!#]/)[0].trim();
      if (!line) continue;
      const m = line.match(/^([A-Za-z0-9_]+)\s*[:=]\s*(.+)$/);
      if (!m) continue;
      const k = m[1].toLowerCase();
      const v = m[2].trim();
      if (k === "task") out.task = v;
      else if (k === "md_ensemble") out.ensemble = v.toUpperCase();
      else if (k === "md_temperature") {
        const n = parseFloat(v);
        if (Number.isFinite(n)) out.targetTempK = n;
      } else if (k === "md_num_iter") {
        const n = parseInt(v, 10);
        if (Number.isFinite(n)) out.nStepsPlanned = n;
      } else if (k === "md_delta_t") {
        const n = parseFloat(v);
        if (Number.isFinite(n)) out.dtPs = /fs/i.test(v) ? n * 1e-3 : n;
      } else if (k === "md_thermostat") out.thermostat = v;
      else if (k === "md_barostat") out.barostat = v;
      else if (k === "md_ion_t") {
        const n = parseFloat(v);
        if (Number.isFinite(n)) out.ionicTimePs = /fs/i.test(v) ? n * 1e-3 : n;
      } else if (k === "md_xlbomd") out.xlbomd = /true|on|yes|1/i.test(v);
      else if (k === "xc_functional") out.xcFunctional = v;
      else if (k === "cut_off_energy") {
        const n = parseFloat(v);
        if (Number.isFinite(n)) out.cutoffEv = n;
      } else if (k === "fix_com") out.fixCom = /true|on|yes|1/i.test(v);
    }
    return out;
  }
  window.parseCastepAimdParam = parseCastepAimdParam;

  function parseCastepAimdCell(text) {
    const out = { lattice: null, atoms: [], masses: {} };
    if (!text) return out;
    const latM = text.match(/%BLOCK\s+LATTICE_CART([\s\S]*?)%ENDBLOCK\s+LATTICE_CART/i);
    if (latM) {
      const vecs = [];
      for (const raw of latM[1].split(/\r?\n/)) {
        const t = raw.trim();
        if (!t || /^ang|^bohr|^[!#]/i.test(t)) continue;
        const nums = t.split(/\s+/).map(Number).filter(Number.isFinite);
        if (nums.length >= 3) vecs.push(nums.slice(0, 3));
      }
      if (vecs.length >= 3) out.lattice = vecs.slice(0, 3);
    }
    const massM = text.match(/%BLOCK\s+SPECIES_MASS([\s\S]*?)%ENDBLOCK\s+SPECIES_MASS/i);
    if (massM) {
      for (const raw of massM[1].split(/\r?\n/)) {
        const p = raw.trim().split(/\s+/);
        if (p.length >= 2 && Number.isFinite(parseFloat(p[1]))) {
          out.masses[p[0]] = parseFloat(p[1]);
        }
      }
    }
    const posM = text.match(/%BLOCK\s+POSITIONS_FRAC([\s\S]*?)%ENDBLOCK\s+POSITIONS_FRAC/i);
    if (posM) {
      const spCounts = {};
      for (const raw of posM[1].split(/\r?\n/)) {
        const t = raw.split(/[!#]/)[0].trim();
        if (!t) continue;
        const p = t.split(/\s+/);
        if (p.length >= 4 && Number.isFinite(parseFloat(p[1]))) {
          const el = p[0];
          spCounts[el] = (spCounts[el] || 0) + 1;
          out.atoms.push({
            el, idx: spCounts[el],
            u: parseFloat(p[1]), v: parseFloat(p[2]), w: parseFloat(p[3])
          });
        }
      }
    }
    const fixComM = text.match(/FIX_COM\s*[:=]\s*(\S+)/i);
    if (fixComM) out.fixCom = /true|on|yes|1/i.test(fixComM[1]);
    return out;
  }

  function parseCastepAimdOut(text, filename = "AIMD.castep") {
    if (!text || text.length < 100) return null;
    // Detect whether this .castep file contains MD data
    const hasMd = /Molecular Dynamics Parameters|Starting MD iteration|MD Data:/i.test(text);
    if (!hasMd) return null;

    const meta = {
      source: filename,
      task: "MolecularDynamics",
      ensemble: "NVT",
      targetTempK: null,
      thermostat: "",
      thermostatChain: null,
      barostat: "",
      ionicTimePs: null,
      dtPs: null,
      nStepsPlanned: null,
      xlbomd: false,
      xlbomdDesc: "",
      mdScfTol: null,
      xcFunctional: "",
      cutoffEv: null,
      totalTimeSec: null,
      lattice: null,
      latticeParams: null,
      volumeA3: null,
      densityGcm3: null,
      masses: {},
      fixCom: null
    };

    const lines = text.split(/\r?\n/);
    const nLines = lines.length;
    const frames = [];

    let curStep = 0;
    let curScf = 0;
    let curForces = null;
    let curFracAtoms = null;
    let curLattice = null;
    let lastScfTimer = 0;
    let initialFracAtoms = null;

    const readNum = s => {
      const m = s.match(/([+-]?\d+(?:\.\d+)?(?:[EeDd][+-]?\d+)?)/);
      return m ? parseFloat(m[1].replace(/[Dd]/, "E")) : NaN;
    };

    for (let i = 0; i < nLines; i++) {
      const ln = lines[i];

      // 1) Header metadata
      if (i < 420) {
        if (/^\s*type of calculation\s*:/i.test(ln)) meta.task = ln.split(":")[1].trim();
        else if (/^\s*using functional\s*:/i.test(ln)) meta.xcFunctional = ln.split(":")[1].trim();
        else if (/^\s*plane wave basis set cut-off\s*:/i.test(ln)) {
          const v = readNum(ln.split(":")[1] || "");
          if (Number.isFinite(v)) meta.cutoffEv = v;
        } else if (/^\s*ensemble\s*:/i.test(ln)) meta.ensemble = ln.split(":")[1].trim().toUpperCase();
        else if (/^\s*temperature\s*:/i.test(ln) && meta.targetTempK === null) {
          const v = readNum(ln.split(":")[1] || "");
          if (Number.isFinite(v)) meta.targetTempK = v;
        } else if (/^\s*using\s*:\s*.*thermostat/i.test(ln)) meta.thermostat = ln.split(":")[1].trim();
        else if (/^\s*with\s*:\s*\d+\s*thermostats/i.test(ln)) {
          const v = readNum(ln.split(":")[1] || "");
          if (Number.isFinite(v)) meta.thermostatChain = Math.round(v);
        } else if (/^\s*with characteristic ionic time\s*:/i.test(ln)) {
          const v = readNum(ln.split(":")[1] || "");
          if (Number.isFinite(v)) meta.ionicTimePs = v;
        } else if (/^\s*time step\s*:/i.test(ln)) {
          const v = readNum(ln.split(":")[1] || "");
          if (Number.isFinite(v)) meta.dtPs = /fs/i.test(ln) ? v * 1e-3 : v;
        } else if (/^\s*number of MD steps\s*:/i.test(ln)) {
          const v = readNum(ln.split(":")[1] || "");
          if (Number.isFinite(v)) meta.nStepsPlanned = Math.round(v);
        } else if (/^\s*using XL-BOMD\s*:/i.test(ln)) {
          meta.xlbomd = true;
          meta.xlbomdDesc = ln.split(":")[1].trim();
        } else if (/^\s*MD SCF energy \/ atom convergence tol\.\s*:/i.test(ln)) {
          const v = readNum(ln.split(":")[1] || "");
          if (Number.isFinite(v)) meta.mdScfTol = v;
        } else if (/Current cell volume\s*=/i.test(ln) && meta.volumeA3 === null) {
          const v = readNum(ln.split("=")[1] || "");
          if (Number.isFinite(v)) meta.volumeA3 = v;
        } else if (/g\/cm\^3/i.test(ln) && meta.densityGcm3 === null) {
          const v = readNum(ln.split("=")[1] || "");
          if (Number.isFinite(v)) meta.densityGcm3 = v;
        } else if (/Real Lattice\(A\)/i.test(ln)) {
          const lat = [];
          for (let k = 1; k <= 3 && i + k < nLines; k++) {
            const nums = lines[i + k].trim().split(/\s+/).map(Number).filter(Number.isFinite);
            if (nums.length >= 3) lat.push(nums.slice(0, 3));
          }
          if (lat.length === 3) {
            meta.lattice = lat;
            meta.latticeParams = latticeParamsFromMatrix(lat);
            curLattice = lat;
          }
        } else if (/Mass of species in AMU/i.test(ln)) {
          for (let k = 1; k <= 30 && i + k < nLines; k++) {
            const t = lines[i + k].trim();
            if (!t || /^-{3,}|^\*{3,}/.test(t)) break;
            const p = t.split(/\s+/);
            if (p.length >= 2 && /^[A-Z][a-z]?$/.test(p[0]) && Number.isFinite(parseFloat(p[1]))) {
              meta.masses[p[0]] = parseFloat(p[1]);
            }
          }
        }
      }

      // 2) Step marker
      if (ln.includes("Starting MD iteration")) {
        const m = ln.match(/Starting MD iteration\s+(\d+)/);
        if (m) curStep = parseInt(m[1], 10);
        curScf = 0;
        curForces = null;
        curFracAtoms = null;
        continue;
      }

      // 3) Updated Unit Cell (for NPT/NPH steps)
      if (i > 420 && ln.includes("Real Lattice(A)")) {
        const lat = [];
        for (let k = 1; k <= 3 && i + k < nLines; k++) {
          const nums = lines[i + k].trim().split(/\s+/).map(Number).filter(Number.isFinite);
          if (nums.length >= 3) lat.push(nums.slice(0, 3));
        }
        if (lat.length === 3) curLattice = lat;
        continue;
      }

      // 4) Per-step fractional coordinates (Cell Contents)
      if (ln.includes("Fractional coordinates of atoms")) {
        const atoms = [];
        for (let k = 3; k < 500 && i + k < nLines; k++) {
          const cl = lines[i + k];
          if (/x-{5,}x|x{10,}/.test(cl) || !cl.includes("x")) break;
          const m = cl.match(/x\s+([A-Za-z]{1,3})\s+(\d+)\s+([+-]?\d+\.\d+)\s+([+-]?\d+\.\d+)\s+([+-]?\d+\.\d+)/);
          if (m) {
            atoms.push({
              el: m[1], idx: parseInt(m[2], 10),
              u: parseFloat(m[3]), v: parseFloat(m[4]), w: parseFloat(m[5])
            });
          }
        }
        if (atoms.length) {
          curFracAtoms = atoms;
          if (!initialFracAtoms) initialFracAtoms = atoms;
        }
        continue;
      }

      // 5) SCF cycle counter
      if (ln.endsWith("<-- SCF")) {
        const m = ln.match(/^\s*(\d+)\s+[+-]?\d/);
        if (m) {
          curScf = Math.max(curScf, parseInt(m[1], 10));
          const tm = ln.match(/(\d+\.\d+)\s+<--\s*SCF/);
          if (tm) lastScfTimer = parseFloat(tm[1]);
        }
        continue;
      }

      // 6) Forces block
      if (ln.includes("**** Forces ****") || /\*{6,}\s*Forces\s*\*{6,}/.test(ln)) {
        const flist = [];
        for (let k = 1; k < 500 && i + k < nLines; k++) {
          const fl = lines[i + k];
          if (k > 6 && /^\s*\*{10,}/.test(fl)) break;
          const fm = fl.match(/\*\s+([A-Za-z]{1,3})\s+(\d+)\s+([+-]?\d+\.\d+)\s+([+-]?\d+\.\d+)\s+([+-]?\d+\.\d+)/);
          if (fm) {
            flist.push({
              el: fm[1], idx: parseInt(fm[2], 10),
              fx: parseFloat(fm[3]), fy: parseFloat(fm[4]), fz: parseFloat(fm[5])
            });
          }
        }
        if (flist.length) curForces = flist;
        continue;
      }

      // 7) MD Data summary box
      if (ln.includes("MD Data:")) {
        const rec = {
          step: curStep,
          timePs: NaN,
          ePotEv: NaN,
          eKinEv: NaN,
          eTotEv: NaN,
          eHamiltEv: NaN,
          tempK: NaN,
          pressureGPa: NaN,
          volumeA3: curLattice ? det3x3(curLattice) : (meta.volumeA3 || NaN),
          enthalpyEv: NaN,
          scfCycles: curScf,
          timerSec: lastScfTimer,
          maxForceEvA: NaN,
          rmsForceEvA: NaN,
          lattice: curLattice ? curLattice.map(r => r.slice()) : null,
          atoms: null
        };
        for (let k = 1; k <= 24 && i + k < nLines; k++) {
          const ml = lines[i + k];
          if (/x{15,}/.test(ml)) break;
          if (/\btime\s*:/i.test(ml)) rec.timePs = readNum(ml.split(":")[1] || "");
          else if (/Potential\s+Energy\s*:/i.test(ml)) rec.ePotEv = readNum(ml.split(":")[1] || "");
          else if (/Kinetic\s+Energy\s*:/i.test(ml)) rec.eKinEv = readNum(ml.split(":")[1] || "");
          else if (/Total\s+Energy\s*:/i.test(ml)) rec.eTotEv = readNum(ml.split(":")[1] || "");
          else if (/Hamilt\w*\s+Energy\s*:/i.test(ml)) rec.eHamiltEv = readNum(ml.split(":")[1] || "");
          else if (/Temperature\s*:/i.test(ml)) rec.tempK = readNum(ml.split(":")[1] || "");
          else if (/Pressure\s*:/i.test(ml)) rec.pressureGPa = readNum(ml.split(":")[1] || "");
          else if (/Cell\s+Volume\s*:/i.test(ml)) rec.volumeA3 = readNum(ml.split(":")[1] || "");
          else if (/Enthalpy\s*:/i.test(ml)) rec.enthalpyEv = readNum(ml.split(":")[1] || "");
        }
        // Attach forces & coordinates
        if (curForces && curForces.length) {
          let maxF = 0, sumSq = 0;
          for (const f of curForces) {
            const mag = Math.hypot(f.fx, f.fy, f.fz);
            if (mag > maxF) maxF = mag;
            sumSq += mag * mag;
          }
          rec.maxForceEvA = maxF;
          rec.rmsForceEvA = Math.sqrt(sumSq / curForces.length);
        }
        const lat = rec.lattice || meta.lattice;
        if (curFracAtoms && lat) {
          rec.atoms = curFracAtoms.map((a, idx) => {
            const [x, y, z] = fracToCart(a.u, a.v, a.w, lat);
            const f = curForces && curForces[idx] ? curForces[idx] : null;
            return {
              el: a.el, idx: a.idx,
              u: a.u, v: a.v, w: a.w,
              x, y, z,
              fx: f ? f.fx : NaN, fy: f ? f.fy : NaN, fz: f ? f.fz : NaN,
              _wrapped: true
            };
          });
        }
        if (Number.isFinite(rec.timePs) || Number.isFinite(rec.ePotEv)) {
          if (!Number.isFinite(rec.timePs)) rec.timePs = rec.step * (meta.dtPs || 0.01);
          frames.push(rec);
        }
        continue;
      }

      // 8) Total wall time
      if (/^\s*Total time\s*=/i.test(ln)) {
        const v = readNum(ln.split("=")[1] || "");
        if (Number.isFinite(v)) meta.totalTimeSec = v;
      }
    }

    if (!frames.length) return null;
    if (!meta.dtPs && frames.length >= 2) {
      meta.dtPs = Math.max(1e-6, frames[1].timePs - frames[0].timePs);
    }
    const refAtoms = frames[0].atoms || initialFracAtoms || [];
    meta.nAtoms = refAtoms.length || (curForces ? curForces.length : 0);
    meta.formula = buildFormulaFromSpecies(refAtoms);
    return { kind: "castep", meta, frames };
  }
  window.parseCastepAimdOut = parseCastepAimdOut;

  // Parse CASTEP ASCII *.md trajectory file (atomic units)
  function parseCastepMdTrajectory(text, filename = "AIMD.md") {
    if (!text || (!text.includes("<-- E") && !text.includes("<-- R"))) return null;
    const lines = text.split(/\r?\n/);
    const frames = [];
    let i = 0;
    const nLines = lines.length;

    // Skip optional BEGIN header ... END header
    while (i < nLines && !lines[i].includes("END header")) {
      if (lines[i].includes("<-- E")) { i = 0; break; }
      i++;
    }
    if (i < nLines && lines[i].includes("END header")) i++;

    let cur = null;
    const flushFrame = () => {
      if (!cur) return;
      if (cur.h.length === 3) {
        cur.lattice = cur.h;
        cur.volumeA3 = det3x3(cur.h);
      }
      if (cur.R.length) {
        cur.atoms = cur.R.map((r, idx) => {
          const v = cur.V[idx] || null;
          const f = cur.F[idx] || null;
          return {
            el: r.el, idx: r.idx,
            x: r.x, y: r.y, z: r.z,
            vx: v ? v.vx : NaN, vy: v ? v.vy : NaN, vz: v ? v.vz : NaN,
            fx: f ? f.fx : NaN, fy: f ? f.fy : NaN, fz: f ? f.fz : NaN,
            _wrapped: false
          };
        });
      }
      if (cur.F.length) {
        let maxF = 0, sumSq = 0;
        for (const f of cur.F) {
          const mag = Math.hypot(f.fx, f.fy, f.fz);
          if (mag > maxF) maxF = mag;
          sumSq += mag * mag;
        }
        cur.maxForceEvA = maxF;
        cur.rmsForceEvA = Math.sqrt(sumSq / cur.F.length);
      }
      if (Number.isFinite(cur.ePotEv) && Number.isFinite(cur.eKinEv) && !Number.isFinite(cur.eTotEv)) {
        cur.eTotEv = cur.ePotEv + cur.eKinEv;
      }
      frames.push({
        step: frames.length,
        timePs: cur.timePs,
        ePotEv: cur.ePotEv,
        eKinEv: cur.eKinEv,
        eTotEv: cur.eTotEv,
        eHamiltEv: cur.eHamiltEv,
        tempK: cur.tempK,
        pressureGPa: cur.pressureGPa,
        volumeA3: cur.volumeA3,
        maxForceEvA: cur.maxForceEvA,
        rmsForceEvA: cur.rmsForceEvA,
        lattice: cur.lattice,
        atoms: cur.atoms
      });
      cur = null;
    };

    const newFrame = (tPs) => ({
      timePs: tPs, ePotEv: NaN, eHamiltEv: NaN, eKinEv: NaN, eTotEv: NaN,
      tempK: NaN, pressureGPa: NaN, volumeA3: NaN,
      maxForceEvA: NaN, rmsForceEvA: NaN,
      h: [], R: [], V: [], F: [], lattice: null, atoms: null
    });

    for (; i < nLines; i++) {
      const raw = lines[i];
      const t = raw.trim();
      if (!t) continue;

      if (t.includes("<-- E")) {
        if (!cur) cur = newFrame(frames.length * 0.01);
        const parts = t.split("<--")[0].trim().split(/\s+/).map(Number);
        if (parts.length >= 3) {
          cur.ePotEv = parts[0] * HA_TO_EV;
          cur.eHamiltEv = parts[1] * HA_TO_EV;
          cur.eKinEv = parts[2] * HA_TO_EV;
          cur.eTotEv = cur.ePotEv + cur.eKinEv;
        }
      } else if (t.includes("<-- T")) {
        if (!cur) cur = newFrame(frames.length * 0.01);
        const v = parseFloat(t.split("<--")[0].trim());
        if (Number.isFinite(v)) cur.tempK = v * HA_TO_K;
      } else if (t.includes("<-- P")) {
        if (!cur) cur = newFrame(frames.length * 0.01);
        const v = parseFloat(t.split("<--")[0].trim());
        if (Number.isFinite(v)) cur.pressureGPa = v * AU_PRESSURE_TO_GPA;
      } else if (t.includes("<-- h")) {
        if (!cur) cur = newFrame(frames.length * 0.01);
        const parts = t.split("<--")[0].trim().split(/\s+/).map(Number);
        if (parts.length >= 3) {
          cur.h.push([parts[0] * BOHR_TO_A, parts[1] * BOHR_TO_A, parts[2] * BOHR_TO_A]);
        }
      } else if (t.includes("<-- R")) {
        if (!cur) cur = newFrame(frames.length * 0.01);
        const parts = t.split("<--")[0].trim().split(/\s+/);
        if (parts.length >= 5) {
          cur.R.push({
            el: parts[0], idx: parseInt(parts[1], 10) || 1,
            x: parseFloat(parts[2]) * BOHR_TO_A,
            y: parseFloat(parts[3]) * BOHR_TO_A,
            z: parseFloat(parts[4]) * BOHR_TO_A
          });
        }
      } else if (t.includes("<-- V")) {
        if (!cur) cur = newFrame(frames.length * 0.01);
        const parts = t.split("<--")[0].trim().split(/\s+/);
        if (parts.length >= 5) {
          cur.V.push({
            el: parts[0], idx: parseInt(parts[1], 10) || 1,
            vx: parseFloat(parts[2]) * AU_VEL_TO_A_PER_PS,
            vy: parseFloat(parts[3]) * AU_VEL_TO_A_PER_PS,
            vz: parseFloat(parts[4]) * AU_VEL_TO_A_PER_PS
          });
        }
      } else if (t.includes("<-- F")) {
        if (!cur) cur = newFrame(frames.length * 0.01);
        const parts = t.split("<--")[0].trim().split(/\s+/);
        if (parts.length >= 5) {
          cur.F.push({
            el: parts[0], idx: parseInt(parts[1], 10) || 1,
            fx: parseFloat(parts[2]) * AU_FORCE_TO_EVA,
            fy: parseFloat(parts[3]) * AU_FORCE_TO_EVA,
            fz: parseFloat(parts[4]) * AU_FORCE_TO_EVA
          });
        }
      } else if (/^[+-]?\d+(?:\.\d+)?(?:[EeDd][+-]?\d+)?$/.test(t)) {
        // Standalone timestamp line starts a new MD frame
        flushFrame();
        const tAu = parseFloat(t.replace(/[Dd]/, "E"));
        cur = newFrame(tAu * AU_TIME_TO_PS);
      }
    }
    flushFrame();

    if (!frames.length) return null;
    const first = frames[0];
    const dtPs = frames.length >= 2 ? Math.max(1e-6, frames[1].timePs - frames[0].timePs) : 0.01;
    return {
      kind: "md",
      meta: {
        source: filename,
        dtPs,
        lattice: first.lattice,
        latticeParams: first.lattice ? latticeParamsFromMatrix(first.lattice) : null,
        volumeA3: first.volumeA3,
        nAtoms: first.atoms ? first.atoms.length : 0,
        formula: buildFormulaFromSpecies(first.atoms || [])
      },
      frames
    };
  }
  window.parseCastepMdTrajectory = parseCastepMdTrajectory;

  // Parse Materials Studio MD *.xcd XML files (*_Constant.xcd, *_Temperature.xcd, etc.)
  function parseCastepAimdXcd(text, filename = "") {
    if (!text || !text.includes("<POINT_2D")) return null;
    const series = [];
    const serRe = /<SERIES_2D\b([^>]*)>([\s\S]*?)<\/SERIES_2D>/gi;
    let sm;
    while ((sm = serRe.exec(text)) !== null) {
      const attrs = sm[1];
      const body = sm[2];
      const nameM = attrs.match(/Name="([^"]*)"/i);
      const sName = nameM ? nameM[1] : filename;
      const pts = [];
      const ptRe = /<POINT_2D\b[^>]*XY="([^"]+)"/gi;
      let pm;
      while ((pm = ptRe.exec(body)) !== null) {
        const [xs, ys] = pm[1].split(",");
        const x = parseFloat(xs), y = parseFloat(ys);
        if (Number.isFinite(x) && Number.isFinite(y)) pts.push([x, y]);
      }
      if (!pts.length) continue;
      const hint = `${sName} ${filename}`.toLowerCase();
      let field = "unknown";
      if (/constant|hamilt|conserved/.test(hint)) field = "eHamiltEv";
      else if (/temp/.test(hint)) field = "tempK";
      else if (/potential/.test(hint)) field = "ePotEv";
      else if (/kinetic/.test(hint)) field = "eKinEv";
      else if (/total.*energ|energies/.test(hint)) field = "eTotEv";
      else if (/press/.test(hint)) field = "pressureGPa";
      else if (/vol/.test(hint)) field = "volumeA3";
      else if (/enthalp/.test(hint)) field = "enthalpyEv";
      series.push({ name: sName, field, filename, points: pts });
    }
    return series.length ? { kind: "xcd", filename, series } : null;
  }
  window.parseCastepAimdXcd = parseCastepAimdXcd;

  // Merge all available AIMD sources (.castep, .md, .xcd[], .param, .cell) into one unified dataset
  function mergeCastepAimdSources(sources = {}) {
    const outRes = sources.castepText ? parseCastepAimdOut(sources.castepText, sources.castepFile || "AIMD.castep") : null;
    const mdRes = sources.mdText ? parseCastepMdTrajectory(sources.mdText, sources.mdFile || "AIMD.md") : null;
    const paramMeta = sources.paramText ? parseCastepAimdParam(sources.paramText) : {};
    const cellMeta = sources.cellText ? parseCastepAimdCell(sources.cellText) : {};
    const xcdSeries = [];
    (sources.xcds || []).forEach(x => {
      const parsed = x.series ? x : parseCastepAimdXcd(x.text || "", x.filename || "");
      if (parsed && parsed.series) xcdSeries.push(...parsed.series);
    });

    if (!outRes && !mdRes && !xcdSeries.length) return null;

    const loadedSources = [];
    if (outRes) loadedSources.push(outRes.meta.source || "AIMD.castep");
    if (mdRes) loadedSources.push(mdRes.meta.source || "AIMD.md");
    const seenXcd = new Set();
    xcdSeries.forEach(s => {
      const fn = s.filename || s.name;
      if (fn && !seenXcd.has(fn)) { seenXcd.add(fn); loadedSources.push(fn); }
    });
    if (sources.paramText) loadedSources.push(sources.paramFile || "AIMD.param");
    if (sources.cellText) loadedSources.push(sources.cellFile || "AIMD.cell");

    // Combine metadata (priority: .castep header > .param > .md > .cell)
    const om = outRes?.meta || {};
    const mm = mdRes?.meta || {};
    const lattice = om.lattice || mm.lattice || cellMeta.lattice || null;
    const masses = Object.assign({}, cellMeta.masses || {}, om.masses || {});

    const meta = {
      title: sources.title || (sources.seed ? `${sources.seed} AIMD` : "CASTEP AIMD Trajectory"),
      seed: sources.seed || "AIMD",
      ensemble: om.ensemble || paramMeta.ensemble || "NVT",
      targetTempK: Number.isFinite(om.targetTempK) ? om.targetTempK : (Number.isFinite(paramMeta.targetTempK) ? paramMeta.targetTempK : null),
      thermostat: om.thermostat || paramMeta.thermostat || (om.ensemble === "NVE" ? "Microcanonical (None)" : "Thermostat"),
      thermostatChain: om.thermostatChain || null,
      ionicTimePs: om.ionicTimePs || paramMeta.ionicTimePs || null,
      dtPs: om.dtPs || paramMeta.dtPs || mm.dtPs || null,
      nStepsPlanned: om.nStepsPlanned || paramMeta.nStepsPlanned || null,
      xlbomd: Boolean(om.xlbomd || paramMeta.xlbomd),
      xlbomdDesc: om.xlbomdDesc || (paramMeta.xlbomd ? "Extended Lagrangian BOMD" : ""),
      mdScfTol: om.mdScfTol || null,
      xcFunctional: om.xcFunctional || paramMeta.xcFunctional || "",
      cutoffEv: om.cutoffEv || paramMeta.cutoffEv || null,
      totalTimeSec: om.totalTimeSec || null,
      lattice,
      latticeParams: lattice ? latticeParamsFromMatrix(lattice) : (om.latticeParams || mm.latticeParams || null),
      volumeA3: om.volumeA3 || mm.volumeA3 || (lattice ? det3x3(lattice) : null),
      densityGcm3: om.densityGcm3 || null,
      masses,
      fixCom: cellMeta.fixCom !== undefined ? cellMeta.fixCom : (paramMeta.fixCom !== undefined ? paramMeta.fixCom : null),
      nAtoms: mm.nAtoms || om.nAtoms || (cellMeta.atoms ? cellMeta.atoms.length : 0),
      formula: mm.formula || om.formula || buildFormulaFromSpecies(cellMeta.atoms || []),
      loadedSources,
      hasMdTrajectory: Boolean(mdRes),
      hasCastepOut: Boolean(outRes),
      hasVelocities: Boolean(mdRes && mdRes.frames[0]?.atoms?.some(a => Number.isFinite(a.vx))),
      hasPositions: Boolean((mdRes && mdRes.frames[0]?.atoms?.length) || (outRes && outRes.frames[0]?.atoms?.length)),
      hasForces: Boolean((mdRes && Number.isFinite(mdRes.frames[0]?.maxForceEvA)) || (outRes && Number.isFinite(outRes.frames[0]?.maxForceEvA)))
    };

    // Build unified frames array
    let frames = [];
    if (mdRes && outRes) {
      const n = Math.max(mdRes.frames.length, outRes.frames.length);
      for (let i = 0; i < n; i++) {
        const mf = mdRes.frames[i];
        const cf = outRes.frames[i];
        frames.push({
          step: i,
          timePs: mf && Number.isFinite(mf.timePs) ? mf.timePs : (cf ? cf.timePs : i * (meta.dtPs || 0.01)),
          ePotEv: mf && Number.isFinite(mf.ePotEv) ? mf.ePotEv : (cf ? cf.ePotEv : NaN),
          eKinEv: mf && Number.isFinite(mf.eKinEv) ? mf.eKinEv : (cf ? cf.eKinEv : NaN),
          eTotEv: mf && Number.isFinite(mf.eTotEv) ? mf.eTotEv : (cf ? cf.eTotEv : NaN),
          eHamiltEv: mf && Number.isFinite(mf.eHamiltEv) ? mf.eHamiltEv : (cf ? cf.eHamiltEv : NaN),
          tempK: mf && Number.isFinite(mf.tempK) ? mf.tempK : (cf ? cf.tempK : NaN),
          pressureGPa: cf && Number.isFinite(cf.pressureGPa) ? cf.pressureGPa : (mf ? mf.pressureGPa : NaN),
          volumeA3: mf && Number.isFinite(mf.volumeA3) ? mf.volumeA3 : (cf ? cf.volumeA3 : meta.volumeA3 || NaN),
          enthalpyEv: cf ? cf.enthalpyEv : NaN,
          scfCycles: cf ? cf.scfCycles : 0,
          timerSec: cf ? cf.timerSec : NaN,
          maxForceEvA: mf && Number.isFinite(mf.maxForceEvA) ? mf.maxForceEvA : (cf ? cf.maxForceEvA : NaN),
          rmsForceEvA: mf && Number.isFinite(mf.rmsForceEvA) ? mf.rmsForceEvA : (cf ? cf.rmsForceEvA : NaN),
          lattice: (mf && mf.lattice) || (cf && cf.lattice) || meta.lattice,
          atoms: (mf && mf.atoms) || (cf && cf.atoms) || null
        });
      }
    } else if (mdRes) {
      frames = mdRes.frames.map((mf, i) => Object.assign({ step: i, scfCycles: 0, timerSec: NaN, enthalpyEv: NaN }, mf));
    } else if (outRes) {
      frames = outRes.frames.map((cf, i) => Object.assign({ step: i }, cf));
    } else {
      // XCD-only mode: build step array from longest XCD series
      const baseSer = xcdSeries.reduce((best, s) => s.points.length > (best?.points?.length || 0) ? s : best, null);
      if (baseSer) {
        frames = baseSer.points.map(([t], i) => ({
          step: i, timePs: t,
          ePotEv: NaN, eKinEv: NaN, eTotEv: NaN, eHamiltEv: NaN,
          tempK: NaN, pressureGPa: NaN, volumeA3: meta.volumeA3 || NaN,
          enthalpyEv: NaN, scfCycles: 0, timerSec: NaN,
          maxForceEvA: NaN, rmsForceEvA: NaN, lattice: meta.lattice, atoms: null
        }));
      }
    }

    // Patch any missing fields from XCD series (e.g., *_Constant.xcd, *_Temperature.xcd)
    for (const s of xcdSeries) {
      if (s.field === "unknown") continue;
      for (let i = 0; i < Math.min(frames.length, s.points.length); i++) {
        if (!Number.isFinite(frames[i][s.field])) {
          frames[i][s.field] = s.points[i][1];
        }
        if (!Number.isFinite(frames[i].timePs)) {
          frames[i].timePs = s.points[i][0];
        }
      }
    }

    if (!meta.dtPs && frames.length >= 2) {
      meta.dtPs = Math.max(1e-6, frames[1].timePs - frames[0].timePs);
    }
    if (!meta.nAtoms) meta.nAtoms = 1;
    if (!meta.formula) meta.formula = `${meta.nAtoms} atoms`;

    return {
      key: `${meta.seed}_${frames.length}_${(frames[0]?.ePotEv || frames[0]?.eHamiltEv || 0).toFixed(3)}_${meta.loadedSources.length}`,
      meta,
      frames,
      xcdSeries
    };
  }
  window.mergeCastepAimdSources = mergeCastepAimdSources;

  // ==========================================================================
  // 2. STATISTICAL MECHANICS, STRUCTURAL & VIBRATIONAL PHYSICS ENGINE
  // ==========================================================================

  function calcSeriesStats(times, vals) {
    const pts = [];
    for (let i = 0; i < vals.length; i++) {
      if (Number.isFinite(vals[i]) && Number.isFinite(times[i])) pts.push([times[i], vals[i]]);
    }
    const n = pts.length;
    if (!n) return { n: 0, mean: NaN, std: NaN, sem: NaN, min: NaN, max: NaN, p2p: NaN, slopePerPs: NaN, intercept: NaN, r2: NaN, first: NaN, last: NaN, delta: NaN };

    let sum = 0, min = Infinity, max = -Infinity, sumT = 0;
    for (const [t, v] of pts) {
      sum += v; sumT += t;
      if (v < min) min = v;
      if (v > max) max = v;
    }
    const mean = sum / n;
    const meanT = sumT / n;
    let varSum = 0, covSum = 0, tVarSum = 0;
    for (const [t, v] of pts) {
      const dv = v - mean;
      const dt = t - meanT;
      varSum += dv * dv;
      covSum += dt * dv;
      tVarSum += dt * dt;
    }
    const variance = n > 1 ? varSum / (n - 1) : 0;
    const std = Math.sqrt(Math.max(0, variance));
    const slopePerPs = tVarSum > 1e-18 ? covSum / tVarSum : 0;
    const intercept = mean - slopePerPs * meanT;
    let ssRes = 0;
    for (const [t, v] of pts) {
      const r = v - (intercept + slopePerPs * t);
      ssRes += r * r;
    }
    const r2 = varSum > 1e-18 ? Math.max(0, 1 - ssRes / varSum) : 0;

    // Lag-1 autocorrelation corrected SEM estimate
    let acfNum = 0;
    for (let i = 1; i < n; i++) acfNum += (pts[i][1] - mean) * (pts[i - 1][1] - mean);
    const rho1 = varSum > 1e-18 ? Math.max(0, Math.min(0.95, acfNum / varSum)) : 0;
    const gStat = (1 + rho1) / Math.max(0.05, 1 - rho1);
    const sem = std * Math.sqrt(Math.min(n, gStat) / n);

    return {
      n, mean, std, sem, min, max, p2p: max - min,
      slopePerPs, intercept, r2,
      first: pts[0][1], last: pts[n - 1][1], delta: pts[n - 1][1] - pts[0][1]
    };
  }

  function movingAverage(arr, win) {
    const n = arr.length;
    if (!n) return [];
    const w = Math.max(1, Math.min(n, Math.round(win || 1) | 1));
    const half = (w - 1) >> 1;
    const out = new Array(n);
    for (let i = 0; i < n; i++) {
      const lo = Math.max(0, i - half);
      const hi = Math.min(n - 1, i + half);
      let s = 0, c = 0;
      for (let j = lo; j <= hi; j++) {
        if (Number.isFinite(arr[j])) { s += arr[j]; c++; }
      }
      out[i] = c ? s / c : NaN;
    }
    return out;
  }

  function computeBlockAveraging(vals) {
    const clean = vals.filter(Number.isFinite);
    const N = clean.length;
    if (N < 16) return [];
    const out = [];
    const sizes = [1, 2, 4, 6, 8, 12, 16, 24, 32, 48, 64, 96, 128];
    for (const B of sizes) {
      const nb = Math.floor(N / B);
      if (nb < 4) break;
      const means = [];
      for (let k = 0; k < nb; k++) {
        let s = 0;
        for (let j = 0; j < B; j++) s += clean[k * B + j];
        means.push(s / B);
      }
      const gm = means.reduce((a, b) => a + b, 0) / nb;
      const bv = means.reduce((a, b) => a + (b - gm) * (b - gm), 0) / (nb - 1);
      const err = Math.sqrt(Math.max(0, bv) / nb);
      out.push({ blockSize: B, numBlocks: nb, err });
    }
    return out;
  }

  // Exact minimum-image distance for arbitrary (including hexagonal 120 deg) 3x3 cell
  function minImageDelta(dx, dy, dz, h, hInv) {
    if (!h || !hInv) return [dx, dy, dz];
    // Convert Cartesian delta to fractional via r = f * h  =>  f = r * h^-1
    const fu = dx * hInv[0][0] + dy * hInv[1][0] + dz * hInv[2][0];
    const fv = dx * hInv[0][1] + dy * hInv[1][1] + dz * hInv[2][1];
    const fw = dx * hInv[0][2] + dy * hInv[1][2] + dz * hInv[2][2];
    const bu = fu - Math.round(fu);
    const bv = fv - Math.round(fv);
    const bw = fw - Math.round(fw);
    // Search immediate [-1, 0, 1] neighbors for non-orthogonal cells (e.g., gamma = 120 deg)
    let bestD2 = Infinity, bx = 0, by = 0, bz = 0;
    for (let su = -1; su <= 1; su++) {
      const u = bu + su;
      for (let sv = -1; sv <= 1; sv++) {
        const v = bv + sv;
        for (let sw = -1; sw <= 1; sw++) {
          const w = bw + sw;
          const cx = u * h[0][0] + v * h[1][0] + w * h[2][0];
          const cy = u * h[0][1] + v * h[1][1] + w * h[2][1];
          const cz = u * h[0][2] + v * h[1][2] + w * h[2][2];
          const d2 = cx * cx + cy * cy + cz * cz;
          if (d2 < bestD2) { bestD2 = d2; bx = cx; by = cy; bz = cz; }
        }
      }
    }
    return [bx, by, bz];
  }

  function computeCastepAimdAnalysis(dataset, opts = {}) {
    if (!dataset || !dataset.frames || !dataset.frames.length) return null;
    const frames = dataset.frames;
    const meta = dataset.meta || {};
    const N = frames.length;
    const nAtoms = Math.max(1, meta.nAtoms || (frames[0].atoms ? frames[0].atoms.length : 1));
    const dtPs = meta.dtPs || (N >= 2 ? Math.max(1e-6, frames[1].timePs - frames[0].timePs) : 0.01);
    const times = frames.map(f => f.timePs);
    const totalTimePs = Math.max(0, times[N - 1] - times[0]);

    // Equilibration window
    const tEqPs = Math.max(0, Math.min(totalTimePs * 0.85, Number.isFinite(opts.tEqPs) ? opts.tEqPs : AIMD_STATE.tEqPs));
    let prodStart = frames.findIndex(f => f.timePs >= times[0] + tEqPs - 1e-9);
    if (prodStart < 0 || prodStart > N - 4) prodStart = Math.max(0, Math.floor(N * 0.1));
    const prodFrames = frames.slice(prodStart);
    const prodTimes = times.slice(prodStart);

    const maWin = Math.max(3, Math.min(Math.floor(N / 3) | 1, opts.maWindow || AIMD_STATE.maWindow || 25));
    const removeCom = opts.removeCom !== undefined ? Boolean(opts.removeCom) : AIMD_STATE.removeCom;

    // Extract observable arrays
    const ePot = frames.map(f => f.ePotEv);
    const eKin = frames.map(f => f.eKinEv);
    const eTot = frames.map(f => f.eTotEv);
    const eHam = frames.map(f => f.eHamiltEv);
    const temp = frames.map(f => f.tempK);
    const press = frames.map(f => f.pressureGPa);
    const vol = frames.map(f => f.volumeA3);
    const maxF = frames.map(f => f.maxForceEvA);
    const rmsF = frames.map(f => f.rmsForceEvA);
    const scfArr = frames.map(f => f.scfCycles).filter(x => Number.isFinite(x) && x > 0);

    const hasEpot = ePot.some(Number.isFinite);
    const hasEkin = eKin.some(Number.isFinite);
    const hasEtot = eTot.some(Number.isFinite);
    const hasEham = eHam.some(Number.isFinite);
    const hasTemp = temp.some(Number.isFinite);
    const hasPress = press.some(Number.isFinite);
    const hasVol = vol.some(Number.isFinite) && (Math.max(...vol.filter(Number.isFinite)) - Math.min(...vol.filter(Number.isFinite)) > 1e-4);
    const hasForces = maxF.some(Number.isFinite);

    // Full & production statistics
    const stats = {
      full: {
        ePot: calcSeriesStats(times, ePot),
        eKin: calcSeriesStats(times, eKin),
        eTot: calcSeriesStats(times, eTot),
        eHam: calcSeriesStats(times, eHam),
        temp: calcSeriesStats(times, temp),
        press: calcSeriesStats(times, press),
        vol: calcSeriesStats(times, vol),
        maxF: calcSeriesStats(times, maxF),
        rmsF: calcSeriesStats(times, rmsF)
      },
      prod: {
        ePot: calcSeriesStats(prodTimes, ePot.slice(prodStart)),
        eKin: calcSeriesStats(prodTimes, eKin.slice(prodStart)),
        eTot: calcSeriesStats(prodTimes, eTot.slice(prodStart)),
        eHam: calcSeriesStats(prodTimes, eHam.slice(prodStart)),
        temp: calcSeriesStats(prodTimes, temp.slice(prodStart)),
        press: calcSeriesStats(prodTimes, press.slice(prodStart)),
        vol: calcSeriesStats(prodTimes, vol.slice(prodStart)),
        maxF: calcSeriesStats(prodTimes, maxF.slice(prodStart)),
        rmsF: calcSeriesStats(prodTimes, rmsF.slice(prodStart))
      }
    };

    // Infer exact DOF from equipartition 2*E_kin / (k_B * T)
    let dofSum = 0, dofCnt = 0;
    for (let i = 0; i < N; i++) {
      if (Number.isFinite(eKin[i]) && Number.isFinite(temp[i]) && temp[i] > 1) {
        dofSum += (2 * eKin[i]) / (KB_EV_PER_K * temp[i]);
        dofCnt++;
      }
    }
    const nDof = dofCnt > 0 ? Math.max(1, Math.round(dofSum / dofCnt)) : (meta.fixCom ? Math.max(1, 3 * nAtoms - 3) : 3 * nAtoms);
    const targetTempK = Number.isFinite(meta.targetTempK) ? meta.targetTempK : (Number.isFinite(stats.prod.temp.mean) ? stats.prod.temp.mean : 300);
    const theoryTempStdK = targetTempK * Math.sqrt(2 / Math.max(1, nDof));

    // Canonical NVT Heat Capacity C_V from energy fluctuations
    const tMeanProd = stats.prod.temp.mean;
    let cvTotKbAtom = NaN, cvPotKbAtom = NaN, cvTotJmolK = NaN, cvTotMeVKAtom = NaN;
    if (Number.isFinite(tMeanProd) && tMeanProd > 1) {
      const denom = KB_EV_PER_K * tMeanProd * tMeanProd;
      if (Number.isFinite(stats.prod.eTot.std)) {
        const cvTotEvK = (stats.prod.eTot.std * stats.prod.eTot.std) / denom; // eV/K (cell)
        cvTotKbAtom = cvTotEvK / (nAtoms * KB_EV_PER_K);
        cvTotMeVKAtom = (cvTotEvK * 1000) / nAtoms;
        cvTotJmolK = (cvTotEvK / nAtoms) * EV_PER_K_TO_J_MOL_K;
      }
      if (Number.isFinite(stats.prod.ePot.std)) {
        const cvPotEvK = (stats.prod.ePot.std * stats.prod.ePot.std) / denom + 0.5 * nDof * KB_EV_PER_K;
        cvPotKbAtom = cvPotEvK / (nAtoms * KB_EV_PER_K);
      }
    }

    // Drift metrics (meV / atom / ps)
    const hamDriftMeVAtomPs = Number.isFinite(stats.prod.eHam.slopePerPs)
      ? (stats.prod.eHam.slopePerPs * 1000) / nAtoms : NaN;
    const epotDriftMeVAtomPs = Number.isFinite(stats.prod.ePot.slopePerPs)
      ? (stats.prod.ePot.slopePerPs * 1000) / nAtoms : NaN;
    const etotDriftMeVAtomPs = Number.isFinite(stats.prod.eTot.slopePerPs)
      ? (stats.prod.eTot.slopePerPs * 1000) / nAtoms : NaN;

    // Running averages
    const ma = {
      ePot: movingAverage(ePot, maWin),
      eTot: movingAverage(eTot, maWin),
      eHam: movingAverage(eHam, maWin),
      eKin: movingAverage(eKin, maWin),
      temp: movingAverage(temp, maWin)
    };

    // Temperature histogram + exact canonical chi^2(N_DOF) overlay (on production window)
    const prodTValid = temp.slice(prodStart).filter(Number.isFinite);
    let tempHist = null;
    if (prodTValid.length >= 8) {
      const tLo = Math.max(0, Math.min(...prodTValid) * 0.9);
      const tHi = Math.max(...prodTValid, targetTempK * 1.35) * 1.06;
      const nBins = Math.max(12, Math.min(28, Math.round(Math.sqrt(prodTValid.length) * 1.2)));
      const bw = Math.max(1e-3, (tHi - tLo) / nBins);
      const counts = new Array(nBins).fill(0);
      for (const v of prodTValid) {
        const b = Math.min(nBins - 1, Math.max(0, Math.floor((v - tLo) / bw)));
        counts[b]++;
      }
      const density = counts.map(c => c / (prodTValid.length * bw));
      const centers = counts.map((_, idx) => tLo + (idx + 0.5) * bw);
      const curve = [];
      for (let k = 0; k <= 120; k++) {
        const tv = tLo + ((tHi - tLo) * k) / 120;
        curve.push([tv, chiSqTempPdf(tv, targetTempK, nDof)]);
      }
      tempHist = { tLo, tHi, bw, nBins, centers, counts, density, curve };
    }

    // Potential Energy distribution histogram & Block-averaging convergence
    const prodEpValid = ePot.slice(prodStart).filter(Number.isFinite);
    let epotHist = null;
    const epRef = Number.isFinite(ePot[0]) ? ePot[0] : (stats.prod.ePot.mean || 0);
    if (prodEpValid.length >= 8) {
      const relVals = prodEpValid.map(v => ((v - epRef) * 1000) / nAtoms);
      const lo = Math.min(...relVals), hi = Math.max(...relVals);
      const span = Math.max(1e-3, hi - lo);
      const nBins = Math.max(12, Math.min(26, Math.round(Math.sqrt(relVals.length) * 1.15)));
      const bw = span / nBins;
      const counts = new Array(nBins).fill(0);
      for (const v of relVals) {
        const b = Math.min(nBins - 1, Math.max(0, Math.floor((v - lo) / bw)));
        counts[b]++;
      }
      const density = counts.map(c => c / (relVals.length * bw));
      const centers = counts.map((_, idx) => lo + (idx + 0.5) * bw);
      const mu = relVals.reduce((a, b) => a + b, 0) / relVals.length;
      const sig = Math.sqrt(Math.max(1e-9, relVals.reduce((a, b) => a + (b - mu) * (b - mu), 0) / (relVals.length - 1)));
      const gauss = [];
      for (let k = 0; k <= 100; k++) {
        const xv = lo - span * 0.08 + (span * 1.16 * k) / 100;
        const g = Math.exp(-0.5 * ((xv - mu) / sig) ** 2) / (sig * Math.sqrt(2 * Math.PI));
        gauss.push([xv, g]);
      }
      epotHist = { lo, hi, bw, centers, counts, density, mu, sig, gauss };
    }

    const blockAvgEpot = computeBlockAveraging(
      prodEpValid.map(v => ((v - epRef) * 1000) / nAtoms)
    );
    const blockAvgTemp = computeBlockAveraging(prodTValid);

    // ========================================================================
    // STRUCTURAL, BOND, RDF, LINDEMANN, MSD & VIBRATIONAL (VDOS) ANALYSIS
    // ========================================================================
    const structFrames = frames.filter(f => f.atoms && f.atoms.length === nAtoms);
    let structural = null;

    if (structFrames.length >= 3) {
      const f0 = structFrames[0];
      const lat0 = f0.lattice || meta.lattice;
      const hInv0 = lat0 ? inv3x3(lat0) : null;
      const speciesOrder = [];
      const speciesIdx = {};
      const atomMasses = f0.atoms.map(a => getSpeciesMass(a.el, meta.masses));
      const totalMass = atomMasses.reduce((s, m) => s + m, 0) || nAtoms;

      f0.atoms.forEach((a, idx) => {
        if (!speciesIdx[a.el]) { speciesIdx[a.el] = []; speciesOrder.push(a.el); }
        speciesIdx[a.el].push(idx);
      });

      // 1) Unwrap positions consistently across PBC & remove mass-weighted COM drift
      const M = structFrames.length;
      const posUnwrapped = new Array(M);
      const comPos = new Array(M);
      for (let t = 0; t < M; t++) {
        const at = structFrames[t].atoms;
        const lat = structFrames[t].lattice || lat0;
        const hInv = lat ? inv3x3(lat) : hInv0;
        const arr = new Array(nAtoms);
        for (let a = 0; a < nAtoms; a++) {
          if (t === 0 || !lat || !hInv) {
            arr[a] = [at[a].x, at[a].y, at[a].z];
          } else {
            // Safe PBC unwrapping for both wrapped (.castep) and potentially wrapped (.md) frames
            const prev = posUnwrapped[t - 1][a];
            const [dx, dy, dz] = minImageDelta(at[a].x - prev[0], at[a].y - prev[1], at[a].z - prev[2], lat, hInv);
            arr[a] = [prev[0] + dx, prev[1] + dy, prev[2] + dz];
          }
        }
        posUnwrapped[t] = arr;
        let cx = 0, cy = 0, cz = 0;
        for (let a = 0; a < nAtoms; a++) {
          cx += atomMasses[a] * arr[a][0];
          cy += atomMasses[a] * arr[a][1];
          cz += atomMasses[a] * arr[a][2];
        }
        comPos[t] = [cx / totalMass, cy / totalMass, cz / totalMass];
      }

      const comDriftA = Math.hypot(
        comPos[M - 1][0] - comPos[0][0],
        comPos[M - 1][1] - comPos[0][1],
        comPos[M - 1][2] - comPos[0][2]
      );

      // Apply mass-weighted COM position subtraction consistently prior to RMSD & MSD(tau)
      const posCorr = posUnwrapped.map((arr, t) => {
        const dcx = removeCom ? (comPos[t][0] - comPos[0][0]) : 0;
        const dcy = removeCom ? (comPos[t][1] - comPos[0][1]) : 0;
        const dcz = removeCom ? (comPos[t][2] - comPos[0][2]) : 0;
        return arr.map(p => [p[0] - dcx, p[1] - dcy, p[2] - dcz]);
      });

      // 2) RMSD(t) total & per species
      const rmsdTimes = structFrames.map(f => f.timePs);
      const rmsdTotal = new Array(M);
      const rmsdBySpecies = {};
      speciesOrder.forEach(sp => { rmsdBySpecies[sp] = new Array(M); });

      for (let t = 0; t < M; t++) {
        let totSq = 0;
        for (let a = 0; a < nAtoms; a++) {
          const dx = posCorr[t][a][0] - posCorr[0][a][0];
          const dy = posCorr[t][a][1] - posCorr[0][a][1];
          const dz = posCorr[t][a][2] - posCorr[0][a][2];
          totSq += dx * dx + dy * dy + dz * dz;
        }
        rmsdTotal[t] = Math.sqrt(totSq / nAtoms);
        for (const sp of speciesOrder) {
          const idxs = speciesIdx[sp];
          let sSq = 0;
          for (const a of idxs) {
            const dx = posCorr[t][a][0] - posCorr[0][a][0];
            const dy = posCorr[t][a][1] - posCorr[0][a][1];
            const dz = posCorr[t][a][2] - posCorr[0][a][2];
            sSq += dx * dx + dy * dy + dz * dz;
          }
          rmsdBySpecies[sp][t] = Math.sqrt(sSq / idxs.length);
        }
      }

      // 3) Exact FFT All-Origin MSD(tau) & Self-Diffusion D (cm^2/s) on production frames
      //    Extended tau_max = ~1/3 of production trajectory (default maxLagFrac = 0.35 -> ~0.95-1.0 ps on 2.7 ps run)
      const pStartS = Math.min(Math.max(0, prodStart), Math.max(0, M - 8));
      const pLen = M - pStartS;
      const cfgLagFrac = Number.isFinite(opts.maxLagFrac) ? opts.maxLagFrac : (AIMD_STATE.maxLagFrac || 0.35);
      const cfgLagPs = Number.isFinite(opts.maxLagPs) ? opts.maxLagPs : AIMD_STATE.maxLagPs;
      const desiredLag = (Number.isFinite(cfgLagPs) && cfgLagPs > 0)
        ? Math.round(cfgLagPs / Math.max(1e-6, dtPs))
        : Math.round(pLen * Math.min(0.50, Math.max(0.10, cfgLagFrac)));
      const maxLag = Math.max(4, Math.min(Math.floor(pLen * 0.50), desiredLag));

      const msdLagPs = Array.from({ length: maxLag + 1 }, (_, k) => k * dtPs);
      const msdTotal = new Array(maxLag + 1).fill(0);
      const msdBySpecies = {};
      speciesOrder.forEach(sp => { msdBySpecies[sp] = new Array(maxLag + 1).fill(0); });

      // Calandrini (2011) exact O(N log N) multi-origin MSD identity over ALL origins t0 in [pStartS, M-1-lag]
      const nFftPos = _nextPow2(2 * pLen);
      const reBufP = new Float64Array(nFftPos);
      const imBufP = new Float64Array(nFftPos);
      const rxArr = new Float64Array(pLen);
      const ryArr = new Float64Array(pLen);
      const rzArr = new Float64Array(pLen);
      const dSqArr = new Float64Array(pLen);

      for (let a = 0; a < nAtoms; a++) {
        let mx = 0, my = 0, mz = 0;
        for (let k = 0; k < pLen; k++) {
          const p = posCorr[pStartS + k][a];
          mx += p[0]; my += p[1]; mz += p[2];
        }
        mx /= pLen; my /= pLen; mz /= pLen;
        let Q = 0;
        for (let k = 0; k < pLen; k++) {
          const p = posCorr[pStartS + k][a];
          const x = p[0] - mx, y = p[1] - my, z = p[2] - mz;
          rxArr[k] = x; ryArr[k] = y; rzArr[k] = z;
          const d2 = x * x + y * y + z * z;
          dSqArr[k] = d2;
          Q += 2 * d2;
        }
        const sx2 = _fftAutoCorrSums(rxArr, maxLag, nFftPos, reBufP, imBufP);
        const sy2 = _fftAutoCorrSums(ryArr, maxLag, nFftPos, reBufP, imBufP);
        const sz2 = _fftAutoCorrSums(rzArr, maxLag, nFftPos, reBufP, imBufP);
        const spName = f0.atoms[a].el;
        const spArr = msdBySpecies[spName];
        const spN = speciesIdx[spName].length;

        let s1 = Q;
        for (let lag = 1; lag <= maxLag; lag++) {
          s1 -= (dSqArr[lag - 1] + dSqArr[pLen - lag]);
          const s2 = sx2[lag] + sy2[lag] + sz2[lag];
          const msdAtom = Math.max(0, (s1 - 2 * s2) / (pLen - lag));
          msdTotal[lag] += msdAtom / nAtoms;
          spArr[lag] += msdAtom / spN;
        }
      }

      // Mean MSD plateau values over the second half of [0, tau_max]
      const platLo = Math.max(1, Math.floor(maxLag * 0.5));
      const meanSlice = (arr) => {
        let s = 0, c = 0;
        for (let k = platLo; k <= maxLag; k++) { s += arr[k]; c++; }
        return c ? s / c : 0;
      };
      const msdPlateauTotal = meanSlice(msdTotal);
      const msdPlateauBySpecies = {};
      speciesOrder.forEach(sp => { msdPlateauBySpecies[sp] = meanSlice(msdBySpecies[sp]); });

      // Einstein diffusion coefficient D = slope / 6 in A^2/ps -> * 1e-4 cm^2/s
      const fitLo = Math.max(1, Math.floor(maxLag * 0.25));
      const fitHi = Math.max(fitLo + 2, Math.floor(maxLag * 0.75));
      const msdFitStats = calcSeriesStats(msdLagPs.slice(fitLo, fitHi + 1), msdTotal.slice(fitLo, fitHi + 1));
      const diffusionCm2s = Number.isFinite(msdFitStats.slopePerPs)
        ? Math.max(0, (msdFitStats.slopePerPs / 6) * 1e-4) : 0;

      // 4) Lindemann Index delta_L (minimum-image pair distance fluctuations over production window)
      const lindemannPerAtom = new Array(nAtoms).fill(0);
      let lindemannGlobal = 0;
      if (nAtoms >= 2) {
        const sampleStep = pLen > 160 ? Math.floor(pLen / 160) : 1;
        const sampleFrames = [];
        for (let t = pStartS; t < M; t += sampleStep) sampleFrames.push(t);
        const nSamp = sampleFrames.length;
        // Limit atom pairs for huge supercells (> 60 atoms) to nearest 24 neighbors per atom
        const pairList = [];
        for (let a = 0; a < nAtoms; a++) {
          for (let b = a + 1; b < nAtoms; b++) {
            const [dx0, dy0, dz0] = minImageDelta(
              posUnwrapped[0][b][0] - posUnwrapped[0][a][0],
              posUnwrapped[0][b][1] - posUnwrapped[0][a][1],
              posUnwrapped[0][b][2] - posUnwrapped[0][a][2], lat0, hInv0
            );
            const d0 = Math.hypot(dx0, dy0, dz0);
            if (nAtoms <= 48 || d0 < 6.0) pairList.push([a, b]);
          }
        }
        const atomAcc = new Array(nAtoms).fill(0);
        const atomCnt = new Array(nAtoms).fill(0);
        let pairSum = 0, pairCnt = 0;
        for (const [a, b] of pairList) {
          let s1 = 0, s2 = 0;
          for (const t of sampleFrames) {
            const lat = structFrames[t].lattice || lat0;
            const hInv = lat ? inv3x3(lat) : hInv0;
            const [dx, dy, dz] = minImageDelta(
              posUnwrapped[t][b][0] - posUnwrapped[t][a][0],
              posUnwrapped[t][b][1] - posUnwrapped[t][a][1],
              posUnwrapped[t][b][2] - posUnwrapped[t][a][2], lat, hInv
            );
            const r = Math.hypot(dx, dy, dz);
            s1 += r; s2 += r * r;
          }
          const mr = s1 / nSamp;
          if (mr > 1e-6) {
            const vr = Math.max(0, s2 / nSamp - mr * mr);
            const dl = Math.sqrt(vr) / mr;
            pairSum += dl; pairCnt++;
            atomAcc[a] += dl; atomCnt[a]++;
            atomAcc[b] += dl; atomCnt[b]++;
          }
        }
        lindemannGlobal = pairCnt ? pairSum / pairCnt : 0;
        for (let a = 0; a < nAtoms; a++) lindemannPerAtom[a] = atomCnt[a] ? atomAcc[a] / atomCnt[a] : 0;
      }
      const lindemannBySpecies = {};
      for (const sp of speciesOrder) {
        const idxs = speciesIdx[sp];
        lindemannBySpecies[sp] = idxs.reduce((s, a) => s + lindemannPerAtom[a], 0) / idxs.length;
      }

      // 5) Nearest-Neighbor Bond-Length Evolution d_AB(t)
      const bondPairsMap = {};
      for (let a = 0; a < nAtoms; a++) {
        for (let b = a + 1; b < nAtoms; b++) {
          const elA = f0.atoms[a].el, elB = f0.atoms[b].el;
          const [dx0, dy0, dz0] = minImageDelta(
            posUnwrapped[0][b][0] - posUnwrapped[0][a][0],
            posUnwrapped[0][b][1] - posUnwrapped[0][a][1],
            posUnwrapped[0][b][2] - posUnwrapped[0][a][2], lat0, hInv0
          );
          const d0 = Math.hypot(dx0, dy0, dz0);
          const rCut = ((STD_COVALENT_RAD[elA] || 1.35) + (STD_COVALENT_RAD[elB] || 1.35)) * 1.28;
          if (d0 > 0.5 && d0 <= Math.max(2.95, rCut)) {
            const pKey = elA <= elB ? `${elA}–${elB}` : `${elB}–${elA}`;
            if (!bondPairsMap[pKey]) bondPairsMap[pKey] = [];
            bondPairsMap[pKey].push([a, b, d0]);
          }
        }
      }
      // Fallback: if no covalent bonds found, include shortest pair per species combination
      if (!Object.keys(bondPairsMap).length && nAtoms >= 2) {
        for (let a = 0; a < nAtoms; a++) {
          for (let b = a + 1; b < nAtoms; b++) {
            const elA = f0.atoms[a].el, elB = f0.atoms[b].el;
            const [dx0, dy0, dz0] = minImageDelta(
              posUnwrapped[0][b][0] - posUnwrapped[0][a][0],
              posUnwrapped[0][b][1] - posUnwrapped[0][a][1],
              posUnwrapped[0][b][2] - posUnwrapped[0][a][2], lat0, hInv0
            );
            const d0 = Math.hypot(dx0, dy0, dz0);
            if (d0 > 0.5 && d0 < 4.5) {
              const pKey = elA <= elB ? `${elA}–${elB}` : `${elB}–${elA}`;
              if (!bondPairsMap[pKey]) bondPairsMap[pKey] = [];
              bondPairsMap[pKey].push([a, b, d0]);
            }
          }
        }
      }

      const bondSeries = [];
      const sortedBondKeys = Object.keys(bondPairsMap).sort((k1, k2) => {
        const d1 = bondPairsMap[k1].reduce((s, p) => s + p[2], 0) / bondPairsMap[k1].length;
        const d2 = bondPairsMap[k2].reduce((s, p) => s + p[2], 0) / bondPairsMap[k2].length;
        return d1 - d2;
      }).slice(0, 5);

      let maxBondStrainPct = 0;
      for (const bKey of sortedBondKeys) {
        const pairs = bondPairsMap[bKey];
        const vals = new Array(M);
        for (let t = 0; t < M; t++) {
          const lat = structFrames[t].lattice || lat0;
          const hInv = lat ? inv3x3(lat) : hInv0;
          let sumD = 0;
          for (const [a, b] of pairs) {
            const [dx, dy, dz] = minImageDelta(
              posUnwrapped[t][b][0] - posUnwrapped[t][a][0],
              posUnwrapped[t][b][1] - posUnwrapped[t][a][1],
              posUnwrapped[t][b][2] - posUnwrapped[t][a][2], lat, hInv
            );
            sumD += Math.hypot(dx, dy, dz);
          }
          vals[t] = sumD / pairs.length;
        }
        const bStats = calcSeriesStats(rmsdTimes.slice(pStartS), vals.slice(pStartS));
        const d0 = vals[0] || bStats.mean;
        const strain = d0 > 1e-6 ? Math.max(Math.abs(bStats.max - d0), Math.abs(bStats.min - d0)) / d0 * 100 : 0;
        if (strain > maxBondStrainPct) maxBondStrainPct = strain;
        bondSeries.push({
          label: bKey,
          pairCount: pairs.length,
          values: vals,
          d0,
          mean: bStats.mean,
          std: bStats.std,
          min: bStats.min,
          max: bStats.max,
          maxStrainPct: strain
        });
      }

      // 6) Radial Distribution Function g(r) (Total + top partial species pairs)
      let rdf = null;
      if (lat0 && hInv0 && nAtoms >= 2) {
        const rMax = 6.0;
        const nR = 240;
        const dr = rMax / nR;
        const sigmaR = 0.055;
        const rGrid = Array.from({ length: nR }, (_, k) => (k + 0.5) * dr);
        const lp0 = latticeParamsFromMatrix(lat0);
        // Determine exact image shell range needed to cover rMax without truncation
        const nx = Math.min(3, Math.max(1, Math.ceil((rMax + 1.0) / Math.max(1.5, lp0.a))));
        const ny = Math.min(3, Math.max(1, Math.ceil((rMax + 1.0) / Math.max(1.5, lp0.b))));
        const nz = lp0.c > 12.0 ? 0 : Math.min(2, Math.max(1, Math.ceil((rMax + 1.0) / Math.max(1.5, lp0.c))));

        // Collect unique species pair keys (prioritize heteronuclear pairs first)
        const pairKeys = [];
        for (let i = 0; i < speciesOrder.length; i++) {
          for (let j = i; j < speciesOrder.length; j++) {
            const k = `${speciesOrder[i]}–${speciesOrder[j]}`;
            pairKeys.push(k);
          }
        }
        pairKeys.sort((a, b) => {
          const ha = a.split("–")[0] !== a.split("–")[1] ? 0 : 1;
          const hb = b.split("–")[0] !== b.split("–")[1] ? 0 : 1;
          return ha - hb;
        });
        const topPairs = pairKeys.slice(0, 4);

        const totalHist = new Float64Array(nR);
        const partialHist = {};
        topPairs.forEach(pk => { partialHist[pk] = new Float64Array(nR); });

        const rdfStride = pLen > 80 ? Math.floor(pLen / 80) : 1;
        let rdfFrames = 0;
        let meanVol = 0;

        for (let t = pStartS; t < M; t += rdfStride) {
          const lat = structFrames[t].lattice || lat0;
          const hInv = inv3x3(lat) || hInv0;
          const volT = det3x3(lat) || meta.volumeA3 || 100;
          meanVol += volT;
          rdfFrames++;

          // Wrap atoms into unit cell for fast periodic image tiling
          const fracA = posUnwrapped[t].map(p => {
            const fu = p[0] * hInv[0][0] + p[1] * hInv[1][0] + p[2] * hInv[2][0];
            const fv = p[0] * hInv[0][1] + p[1] * hInv[1][1] + p[2] * hInv[2][1];
            const fw = p[0] * hInv[0][2] + p[1] * hInv[1][2] + p[2] * hInv[2][2];
            const wu = fu - Math.floor(fu), wv = fv - Math.floor(fv), ww = fw - Math.floor(fw);
            return fracToCart(wu, wv, ww, lat);
          });

          for (let a = 0; a < nAtoms; a++) {
            const elA = f0.atoms[a].el;
            for (let b = 0; b < nAtoms; b++) {
              const elB = f0.atoms[b].el;
              const pKey = (speciesOrder.indexOf(elA) <= speciesOrder.indexOf(elB)) ? `${elA}–${elB}` : `${elB}–${elA}`;
              const pArr = partialHist[pKey] || null;
              const bx0 = fracA[b][0] - fracA[a][0];
              const by0 = fracA[b][1] - fracA[a][1];
              const bz0 = fracA[b][2] - fracA[a][2];

              for (let sx = -nx; sx <= nx; sx++) {
                for (let sy = -ny; sy <= ny; sy++) {
                  for (let sz = -nz; sz <= nz; sz++) {
                    if (a === b && sx === 0 && sy === 0 && sz === 0) continue;
                    const dx = bx0 + sx * lat[0][0] + sy * lat[1][0] + sz * lat[2][0];
                    const dy = by0 + sx * lat[0][1] + sy * lat[1][1] + sz * lat[2][1];
                    const dz = bz0 + sx * lat[0][2] + sy * lat[1][2] + sz * lat[2][2];
                    const r = Math.hypot(dx, dy, dz);
                    if (r > 0.3 && r < rMax - 0.1) {
                      const idx = Math.floor(r / dr);
                      if (idx >= 0 && idx < nR) {
                        totalHist[idx] += 1;
                        if (pArr) pArr[idx] += 1;
                      }
                    }
                  }
                }
              }
            }
          }
        }

        // Gaussian-smooth histograms and normalize to g(r)
        meanVol /= Math.max(1, rdfFrames);
        const kernelHalf = Math.ceil((3.5 * sigmaR) / dr);
        const smoothHist = (raw) => {
          const out = new Array(nR).fill(0);
          const normK = 1 / (Math.sqrt(2 * Math.PI) * sigmaR);
          for (let k = 0; k < nR; k++) {
            const c = raw[k];
            if (c <= 0) continue;
            const lo = Math.max(0, k - kernelHalf);
            const hi = Math.min(nR - 1, k + kernelHalf);
            for (let j = lo; j <= hi; j++) {
              const d = (j - k) * dr;
              out[j] += c * normK * Math.exp(-0.5 * (d / sigmaR) ** 2) * dr;
            }
          }
          return out;
        };

        const rhoTot = nAtoms / Math.max(1, meanVol);
        const totSm = smoothHist(totalHist);
        const gTotal = rGrid.map((r, k) => {
          const shell = 4 * Math.PI * r * r * dr * rhoTot * nAtoms * rdfFrames;
          return shell > 1e-12 ? totSm[k] / shell : 0;
        });

        const partials = topPairs.map(pk => {
          const [sA, sB] = pk.split("–");
          const nA = speciesIdx[sA].length, nB = speciesIdx[sB].length;
          const sm = smoothHist(partialHist[pk]);
          const mult = (sA === sB) ? (nA * nB) : (2 * nA * nB);
          const rhoPair = mult / Math.max(1, meanVol);
          const gVal = rGrid.map((r, k) => {
            const shell = 4 * Math.PI * r * r * dr * rhoPair * rdfFrames;
            return shell > 1e-12 ? sm[k] / shell : 0;
          });
          return { label: pk, values: gVal };
        });

        // First peak position
        let firstPeakR = NaN, firstPeakVal = 0;
        for (let k = 15; k < nR; k++) {
          if (gTotal[k] > firstPeakVal) { firstPeakVal = gTotal[k]; firstPeakR = rGrid[k]; }
          if (firstPeakVal > 1.5 && rGrid[k] > firstPeakR + 0.5 && gTotal[k] < firstPeakVal * 0.25) break;
        }
        rdf = { rGrid, gTotal, partials, firstPeakR, firstPeakVal };
      }

      // 7) Per-Timestep COM-Corrected VACF (Exact FFT Multi-Origin) -> Zero-Padded VDOS
      let vdos = null;
      let maxResidualVcom = 0;
      if (pLen >= 24) {
        const hasExactV = structFrames[pStartS].atoms.every(a => Number.isFinite(a.vx));
        const nV = M - pStartS;
        // Flat typed velocity arrays per atom [a][axis] of length nV for cache-friendly FFT correlation
        const velX = Array.from({ length: nAtoms }, () => new Float64Array(nV));
        const velY = Array.from({ length: nAtoms }, () => new Float64Array(nV));
        const velZ = Array.from({ length: nAtoms }, () => new Float64Array(nV));

        for (let k = 0; k < nV; k++) {
          const t = pStartS + k;
          let vcx = 0, vcy = 0, vcz = 0;
          for (let a = 0; a < nAtoms; a++) {
            let vx, vy, vz;
            if (hasExactV) {
              vx = structFrames[t].atoms[a].vx;
              vy = structFrames[t].atoms[a].vy;
              vz = structFrames[t].atoms[a].vz;
            } else {
              // Central finite differences on unwrapped PBC coordinates (one-sided only at trajectory endpoints)
              const tPrev = Math.max(0, t - 1);
              const tNext = Math.min(M - 1, t + 1);
              const dT = Math.max(1e-6, (tNext - tPrev) * dtPs);
              vx = (posUnwrapped[tNext][a][0] - posUnwrapped[tPrev][a][0]) / dT;
              vy = (posUnwrapped[tNext][a][1] - posUnwrapped[tPrev][a][1]) / dT;
              vz = (posUnwrapped[tNext][a][2] - posUnwrapped[tPrev][a][2]) / dT;
            }
            velX[a][k] = vx;
            velY[a][k] = vy;
            velZ[a][k] = vz;
            vcx += atomMasses[a] * vx;
            vcy += atomMasses[a] * vy;
            vcz += atomMasses[a] * vz;
          }
          // Mandatory per-timestep mass-weighted COM velocity subtraction when removeCom is enabled
          if (removeCom) {
            vcx /= totalMass; vcy /= totalMass; vcz /= totalMass;
            let rcx = 0, rcy = 0, rcz = 0;
            for (let a = 0; a < nAtoms; a++) {
              velX[a][k] -= vcx;
              velY[a][k] -= vcy;
              velZ[a][k] -= vcz;
              rcx += atomMasses[a] * velX[a][k];
              rcy += atomMasses[a] * velY[a][k];
              rcz += atomMasses[a] * velZ[a][k];
            }
            const resMag = Math.hypot(rcx / totalMass, rcy / totalMass, rcz / totalMass);
            if (resMag > maxResidualVcom) maxResidualVcom = resMag;
          } else {
            const resMag = Math.hypot(vcx / totalMass, vcy / totalMass, vcz / totalMass);
            if (resMag > maxResidualVcom) maxResidualVcom = resMag;
          }
        }

        // Extend VACF max lag consistently with MSD (~1/3 of production window, e.g., 0.8-1.2 ps on 2.7 ps)
        const maxLagV = Math.max(8, Math.min(Math.floor(nV * 0.50), desiredLag));
        const vacfTotal = new Float64Array(maxLagV + 1);
        const vacfSpecies = {};
        speciesOrder.forEach(sp => { vacfSpecies[sp] = new Float64Array(maxLagV + 1); });

        const nFftV = _nextPow2(2 * nV);
        const reBufV = new Float64Array(nFftV);
        const imBufV = new Float64Array(nFftV);

        for (let a = 0; a < nAtoms; a++) {
          const m = atomMasses[a];
          const spArr = vacfSpecies[f0.atoms[a].el];
          const cx = _fftAutoCorrSums(velX[a], maxLagV, nFftV, reBufV, imBufV);
          const cy = _fftAutoCorrSums(velY[a], maxLagV, nFftV, reBufV, imBufV);
          const cz = _fftAutoCorrSums(velZ[a], maxLagV, nFftV, reBufV, imBufV);
          for (let lag = 0; lag <= maxLagV; lag++) {
            const val = (m * (cx[lag] + cy[lag] + cz[lag])) / (nV - lag);
            vacfTotal[lag] += val;
            spArr[lag] += val;
          }
        }

        const c0 = vacfTotal[0] > 1e-18 ? vacfTotal[0] : 1;
        const vacfNorm = Array.from(vacfTotal, v => v / c0);
        const tauMaxVacfPs = maxLagV * dtPs;

        // Gentle tapering window W(tau): half-Hann cos^2(pi*tau/(2*tau_max)) or mild Gaussian (sigma_t = 0.45*tau_max)
        const winMode = opts.vdosWindow || AIMD_STATE.vdosWindow || "half_hann";
        const winWeights = new Float64Array(maxLagV + 1);
        winWeights[0] = 1.0;
        for (let lag = 1; lag <= maxLagV; lag++) {
          const frac = lag / maxLagV;
          if (winMode === "gaussian") {
            const u = frac / 0.45;
            winWeights[lag] = Math.exp(-0.5 * u * u);
          } else {
            const c = Math.cos(0.5 * Math.PI * frac);
            winWeights[lag] = c * c;
          }
        }

        // 4x to 8x Zero-Padded Real Fourier Cosine Transform via FFT (smooth interpolation, zero over-broadening!)
        const nPad = _nextPow2(Math.max(6 * (maxLagV + 1), 2048));
        const dfThz = 1.0 / (nPad * dtPs); // THz per FFT bin
        const fNyqThz = 0.5 / dtPs;
        const wMaxCfgCm1 = Number(opts.wavenumberMax || AIMD_STATE.wavenumberMax || 1200);
        const fMaxThz = Math.min(fNyqThz * 0.98, Math.max(wMaxCfgCm1 / THZ_TO_CM1, 36.0) * 1.05);
        const nBins = Math.min(Math.floor(nPad / 2), Math.max(16, Math.ceil(fMaxThz / dfThz) + 1));

        const freqThz = new Array(nBins);
        const freqCm1 = new Array(nBins);
        for (let k = 0; k < nBins; k++) {
          freqThz[k] = k * dfThz;
          freqCm1[k] = freqThz[k] * THZ_TO_CM1;
        }

        const rePad = new Float64Array(nPad);
        const imPad = new Float64Array(nPad);
        const cosineTransformZeroPadded = (vacfArr) => {
          rePad.fill(0);
          imPad.fill(0);
          const v0 = vacfArr[0] / c0;
          rePad[0] = v0;
          for (let lag = 1; lag <= maxLagV; lag++) {
            rePad[lag] = (vacfArr[lag] / c0) * winWeights[lag];
          }
          _fftRadix2(rePad, imPad, false);
          const spec = new Array(nBins);
          for (let k = 0; k < nBins; k++) {
            // Exact trapezoidal cosine integral: 2 * dt * [0.5*v0 + sum_{l=1..L} v[l]*W[l]*cos(2*pi*k*l/nPad)]
            const val = dtPs * (2 * rePad[k] - v0);
            spec[k] = Math.max(0, val);
          }
          return spec;
        };

        // Compute per-element partials first and sum cleanly to Total VDOS so sum_alpha g_alpha(w) === g_total(w)
        const rawPartials = speciesOrder.map(sp => ({ label: sp, raw: cosineTransformZeroPadded(vacfSpecies[sp]) }));
        const rawTotSpec = new Array(nBins).fill(0);
        for (let k = 0; k < nBins; k++) {
          let sumP = 0;
          for (const rp of rawPartials) sumP += rp.raw[k];
          rawTotSpec[k] = sumP;
        }

        // Normalize all curves by max(g_total(omega)) over [0, wMaxCfgCm1] so Total VDOS peak equals exactly 1.0
        let maxSpec = 1e-12;
        for (let k = 0; k < nBins; k++) {
          if (freqCm1[k] <= wMaxCfgCm1 + 1e-6 && rawTotSpec[k] > maxSpec) maxSpec = rawTotSpec[k];
        }
        const vdosTotal = rawTotSpec.map(v => v / maxSpec);
        const vdosPartials = rawPartials.map(rp => ({
          label: rp.label,
          values: rp.raw.map(v => v / maxSpec)
        }));

        // Locate dominant Total VDOS peaks (local maxima with height >= 0.15 and wavenumber >= 25 cm^-1)
        const localPeaks = [];
        for (let k = 2; k < nBins - 2; k++) {
          if (freqCm1[k] < 25 || freqCm1[k] > wMaxCfgCm1) continue;
          const v = vdosTotal[k];
          if (v >= 0.15 && v >= vdosTotal[k - 1] && v >= vdosTotal[k + 1] && v > vdosTotal[k - 2] && v > vdosTotal[k + 2]) {
            localPeaks.push({ cm1: freqCm1[k], thz: freqThz[k], val: v });
          }
        }
        localPeaks.sort((a, b) => b.val - a.val);
        const dominantPeaksCm1 = [];
        for (const pk of localPeaks) {
          if (dominantPeaksCm1.every(prev => Math.abs(prev - pk.cm1) >= 28)) {
            dominantPeaksCm1.push(Number(pk.cm1.toFixed(1)));
            if (dominantPeaksCm1.length >= 5) break;
          }
        }

        let peakIdx = 0, peakV = -1;
        for (let k = 2; k < nBins; k++) {
          if (freqCm1[k] <= wMaxCfgCm1 && vdosTotal[k] > peakV) { peakV = vdosTotal[k]; peakIdx = k; }
        }
        // Effective spectral resolution Delta_nu_tilde ~= 1 / (2 * c * tau_max) = 16.6782 / tau_max(ps) cm^-1
        const spectralResCm1 = tauMaxVacfPs > 1e-6 ? (16.67820476 / tauMaxVacfPs) : NaN;

        vdos = {
          hasExactVelocities: hasExactV,
          windowType: winMode,
          zeroPadFactor: Number((nPad / Math.max(1, maxLagV + 1)).toFixed(1)),
          tauMaxPs: tauMaxVacfPs,
          spectralResCm1,
          vdosZeroNorm: vdosTotal[0],
          dominantPeaksCm1,
          fNyqThz,
          fNyqCm1: fNyqThz * THZ_TO_CM1,
          freqThz,
          freqCm1,
          total: vdosTotal,
          partials: vdosPartials,
          vacfLagPs: Array.from({ length: maxLagV + 1 }, (_, k) => k * dtPs),
          vacfNorm,
          peakThz: freqThz[peakIdx],
          peakCm1: freqCm1[peakIdx]
        };
      }

      // 8) Per-species summary rows (now including exact Mean MSD Plateau over [0.5*tau_max, tau_max])
      const speciesSummary = speciesOrder.map(sp => {
        const idxs = speciesIdx[sp];
        const prodRmsd = rmsdBySpecies[sp].slice(pStartS);
        const rStats = calcSeriesStats(rmsdTimes.slice(pStartS), prodRmsd);
        let fSum = 0, fCnt = 0;
        for (let t = pStartS; t < M; t++) {
          for (const a of idxs) {
            const at = structFrames[t].atoms[a];
            if (Number.isFinite(at.fx)) {
              fSum += Math.hypot(at.fx, at.fy, at.fz);
              fCnt++;
            }
          }
        }
        const primaryBond = bondSeries.find(bs => bs.label.split("–").includes(sp));
        return {
          species: sp,
          count: idxs.length,
          massAmu: getSpeciesMass(sp, meta.masses),
          meanRmsdA: rStats.mean,
          maxRmsdA: rStats.max,
          msdPlateauA2: msdPlateauBySpecies[sp] || 0,
          lindemann: lindemannBySpecies[sp],
          meanForceEvA: fCnt ? fSum / fCnt : NaN,
          primaryBondLabel: primaryBond ? primaryBond.label : "—",
          primaryBondMean: primaryBond ? primaryBond.mean : NaN,
          primaryBondStd: primaryBond ? primaryBond.std : NaN
        };
      });

      const prodDurationPs = Math.max(0, (pLen - 1) * dtPs);
      const tauMaxMsdPs = maxLag * dtPs;
      const diagnostics = {
        prodDurationPs,
        dtFs: dtPs * 1000,
        tauMaxMsdPs,
        tauMaxVacfPs: vdos ? vdos.tauMaxPs : tauMaxMsdPs,
        spectralResCm1: vdos ? vdos.spectralResCm1 : NaN,
        maxResidualVcom,
        vdosZeroNorm: vdos ? vdos.vdosZeroNorm : NaN,
        dominantPeaksCm1: vdos ? vdos.dominantPeaksCm1 : [],
        msdPlateauTotal,
        msdPlateauBySpecies,
        zeroPadFactor: vdos ? vdos.zeroPadFactor : 0,
        windowType: vdos ? vdos.windowType : "half_hann"
      };

      // Concise Verification Diagnostics Console Output
      try {
        const platStr = [
          `Total=${msdPlateauTotal.toFixed(4)}`,
          ...speciesOrder.map(sp => `${sp}=${(msdPlateauBySpecies[sp] || 0).toFixed(4)}`)
        ].join(", ");
        console.info(
          `[CASTEP AIMD Diagnostics] Prod=${prodDurationPs.toFixed(3)} ps | dt=${(dtPs * 1000).toFixed(2)} fs | ` +
          `tau_max=${diagnostics.tauMaxVacfPs.toFixed(3)} ps | d_nu~=${Number.isFinite(diagnostics.spectralResCm1) ? diagnostics.spectralResCm1.toFixed(1) : "—"} cm^-1 | ` +
          `max|v_COM|=${maxResidualVcom.toExponential(2)} A/ps | g(0)=${Number.isFinite(diagnostics.vdosZeroNorm) ? diagnostics.vdosZeroNorm.toFixed(4) : "—"} | ` +
          `VDOS peaks=[${diagnostics.dominantPeaksCm1.join(", ")}] cm^-1 | MSD plateau (A^2): ${platStr}`
        );
      } catch (_) {}

      const prodRmsdTotStats = calcSeriesStats(rmsdTimes.slice(pStartS), rmsdTotal.slice(pStartS));
      structural = {
        speciesOrder,
        comDriftA,
        rmsdTimes,
        rmsdTotal,
        rmsdBySpecies,
        meanRmsdA: prodRmsdTotStats.mean,
        maxRmsdA: prodRmsdTotStats.max,
        msdLagPs,
        msdTotal,
        msdBySpecies,
        msdPlateauTotal,
        msdPlateauBySpecies,
        diffusionCm2s,
        lindemannGlobal,
        lindemannBySpecies,
        bondSeries,
        maxBondStrainPct,
        rdf,
        vdos,
        diagnostics,
        speciesSummary
      };
    }

    // ========================================================================
    // AUTOMATED THERMAL STABILITY & CONSERVATION VERDICT
    // ========================================================================
    const absHamDrift = Number.isFinite(hamDriftMeVAtomPs) ? Math.abs(hamDriftMeVAtomPs) : 0;
    const tempErrPct = (Number.isFinite(stats.prod.temp.mean) && targetTempK > 0)
      ? Math.abs(stats.prod.temp.mean - targetTempK) / targetTempK * 100 : 0;
    const dl = structural ? structural.lindemannGlobal : NaN;
    const maxStrain = structural ? structural.maxBondStrainPct : NaN;

    let stabilityLabel = "Thermally Stable";
    let stabilityTone = "good"; // good | warn | bad
    if (Number.isFinite(dl) && dl >= 0.15) {
      stabilityLabel = "Structural Melting / Rearrangement";
      stabilityTone = "bad";
    } else if ((Number.isFinite(dl) && dl >= 0.10) || (Number.isFinite(maxStrain) && maxStrain > 15)) {
      stabilityLabel = "Premelting / Large Thermal Strain";
      stabilityTone = "warn";
    } else if (absHamDrift > 2.5 || tempErrPct > 18) {
      stabilityLabel = "Equilibrating / Noticeable Drift";
      stabilityTone = "warn";
    } else if (Number.isFinite(dl) && dl < 0.10) {
      stabilityLabel = `Thermally Stable Crystal (${Math.round(targetTempK)} K)`;
      stabilityTone = "good";
    }

    let conservationLabel = "Conserved";
    if (!hasEham) conservationLabel = "N/A";
    else if (absHamDrift < 0.5) conservationLabel = "Excellent (<0.5 meV/at·ps)";
    else if (absHamDrift < 1.5) conservationLabel = "Good (<1.5 meV/at·ps)";
    else if (absHamDrift < 3.5) conservationLabel = "Moderate Drift";
    else conservationLabel = "High Energy Drift";

    return {
      dataset,
      meta,
      frames,
      nSteps: N,
      nAtoms,
      dtPs,
      totalTimePs,
      tEqPs,
      prodStart,
      prodCount: N - prodStart,
      maWin,
      removeCom,
      times,
      arrays: { ePot, eKin, eTot, eHam, temp, press, vol, maxF, rmsF },
      ma,
      flags: { hasEpot, hasEkin, hasEtot, hasEham, hasTemp, hasPress, hasVol, hasForces },
      stats,
      nDof,
      targetTempK,
      theoryTempStdK,
      cvTotKbAtom,
      cvPotKbAtom,
      cvTotMeVKAtom,
      cvTotJmolK,
      hamDriftMeVAtomPs,
      epotDriftMeVAtomPs,
      etotDriftMeVAtomPs,
      meanScfCycles: scfArr.length ? scfArr.reduce((a, b) => a + b, 0) / scfArr.length : NaN,
      tempHist,
      epotHist,
      blockAvgEpot,
      blockAvgTemp,
      structural,
      stabilityLabel,
      stabilityTone,
      conservationLabel
    };
  }
  window.computeCastepAimdAnalysis = computeCastepAimdAnalysis;

  // ==========================================================================
  // 3. BUILT-IN BENCHMARK DEMO (Janus MoSSe Monolayer, 300 K NVT XL-BOMD)
  // ==========================================================================

  function generateMoSSeAimdDemo() {
    // Deterministic PRNG for reproducible publication benchmark
    let seed = 20260301;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const randn = () => {
      const u1 = Math.max(1e-12, rand()), u2 = rand();
      return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
    };

    const nFrames = 501;
    const dtPs = 0.01; // 10 fs -> 5.0 ps total
    const lattice = [
      [2.8303666, -1.6341129, 0.0],
      [0.0, 3.2682255, 0.0],
      [0.0, 0.0, 18.7524110]
    ];
    const volumeA3 = det3x3(lattice);
    // Equilibrium MoSSe monolayer atomic coordinates (A)
    const baseFrac = [
      { el: "S", idx: 1, u: 0.333333, v: 0.666667, w: 0.4150, m: 32.065 },
      { el: "Se", idx: 1, u: 0.333333, v: 0.666667, w: 0.5875, m: 78.960 },
      { el: "Mo", idx: 1, u: 0.000000, v: 0.000000, w: 0.4982, m: 95.960 }
    ];
    const r0 = baseFrac.map(a => fracToCart(a.u, a.v, a.w, lattice));

    // Coupled normal modes mimicking MoSSe phonons (E ~ 280 cm^-1, A1 ~ 292 cm^-1, E' ~ 355 cm^-1, A1' ~ 440 cm^-1)
    const modes = [
      { fThz: 5.8,  amp: [0.055, 0.048, 0.032], ph: 0.4,  w: [0.65, -0.52, -0.13] }, // acoustic-like shear
      { fThz: 8.65, amp: [0.042, 0.040, 0.068], ph: 1.7,  w: [0.58, 0.36, -0.45] },  // A1 out-of-plane
      { fThz: 10.6, amp: [0.062, 0.056, 0.025], ph: 2.9,  w: [0.75, -0.25, -0.35] }, // E in-plane
      { fThz: 13.1, amp: [0.030, 0.028, 0.058], ph: 4.1,  w: [0.92, -0.18, -0.22] }  // Mo-S optical stretch
    ];

    const frames = [];
    const ePot0 = -757.242745;
    const eHam0 = -756.997151;
    let thermPhase = 0;

    for (let s = 0; s < nFrames; s++) {
      const t = s * dtPs;
      // Realistic Nose-Hoover temperature oscillation around 300 K (9 DOF -> sigma ~ 135 K)
      const env = 1.0 + 0.35 * Math.sin(2 * Math.PI * t / 0.42 + 0.5) + 0.25 * Math.cos(2 * Math.PI * t / 0.19);
      const atoms = [];
      let eKin = 0;
      let maxF = 0, sumF2 = 0;

      // Slight thermostat modulation for amplitudes (calibrated for 300 K canonical mean!)
      const ampScale = 1.36 * Math.sqrt(Math.max(0.35, 0.88 + 0.42 * Math.sin(2 * Math.PI * t / 0.28 + 0.2) + 0.22 * Math.cos(2 * Math.PI * t / 0.13)));
      let vcx = 0, vcy = 0, vcz = 0, totM = 0;
      const tmpPos = [], tmpVel = [], tmpFor = [];

      for (let a = 0; a < 3; a++) {
        let dx = 0, dy = 0, dz = 0;
        let vx = 0, vy = 0, vz = 0;
        let fx = 0, fy = 0, fz = 0;
        const m = baseFrac[a].m;
        const invSqrtM = Math.sqrt(32.065 / m);
        for (const md of modes) {
          const om = 2 * Math.PI * md.fThz; // rad/ps
          const theta = om * t + md.ph + a * 0.35;
          const wt = md.w[a] * invSqrtM * ampScale;
          const ux = wt * md.amp[0] * Math.cos(theta);
          const uy = wt * md.amp[1] * Math.sin(theta * 0.97 + 0.8);
          const uz = wt * md.amp[2] * Math.cos(theta * 1.03 + 1.4);
          dx += ux; dy += uy; dz += uz;
          vx += -wt * md.amp[0] * om * Math.sin(theta);
          vy += wt * md.amp[1] * om * 0.97 * Math.cos(theta * 0.97 + 0.8);
          vz += -wt * md.amp[2] * om * 1.03 * Math.sin(theta * 1.03 + 1.4);
          // Harmonic restoring force F = -m * omega^2 * u (1 amu * A / ps^2 = 1.036427e-4 eV/A)
          const kFac = m * om * om * 1.036427e-4;
          fx -= kFac * ux;
          fy -= kFac * uy;
          fz -= kFac * uz;
        }
        // Small thermal stochasticity
        dx += 0.008 * invSqrtM * randn();
        dy += 0.008 * invSqrtM * randn();
        dz += 0.008 * invSqrtM * randn();
        vx += 0.65 * invSqrtM * randn();
        vy += 0.65 * invSqrtM * randn();
        vz += 0.65 * invSqrtM * randn();
        fx += 0.05 * randn();
        fy += 0.05 * randn();
        fz += 0.05 * randn();

        tmpPos.push([r0[a][0] + dx, r0[a][1] + dy, r0[a][2] + dz]);
        tmpVel.push([vx, vy, vz]);
        tmpFor.push([fx, fy, fz]);
        vcx += m * vx; vcy += m * vy; vcz += m * vz; totM += m;
      }

      // Compute realistic kinetic energy & instantaneous temperature
      for (let a = 0; a < 3; a++) {
        const m = baseFrac[a].m;
        const [vx, vy, vz] = tmpVel[a];
        // 0.5 * m(amu) * v^2(A/ps)^2 * 1.0364269e-4 = eV
        eKin += 0.5 * m * (vx * vx + vy * vy + vz * vz) * 1.0364269e-4;
        const [fx, fy, fz] = tmpFor[a];
        const fmag = Math.hypot(fx, fy, fz);
        if (fmag > maxF) maxF = fmag;
        sumF2 += fmag * fmag;
        atoms.push({
          el: baseFrac[a].el, idx: baseFrac[a].idx,
          x: tmpPos[a][0], y: tmpPos[a][1], z: tmpPos[a][2],
          vx, vy, vz, fx, fy, fz, _wrapped: false
        });
      }

      // Scale step 0 to exact 300 K
      let tempK = (2 * eKin) / (9 * KB_EV_PER_K);
      if (s === 0) { tempK = 300.0; eKin = 4.5 * KB_EV_PER_K * 300.0; }
      const ePot = ePot0 + 0.083 * (1 - Math.exp(-t / 0.25)) + (0.116 - eKin) * 0.72 + 0.022 * Math.sin(2 * Math.PI * t / 0.31) * env + 0.006 * randn();
      const eTot = ePot + eKin;
      thermPhase += 0.0014 * dtPs * (1 + 0.4 * Math.sin(t * 2.5));
      const eHam = eHam0 + thermPhase + 0.0016 * Math.sin(2 * Math.PI * t / 0.14) + 0.0004 * randn();

      frames.push({
        step: s,
        timePs: t,
        ePotEv: ePot,
        eKinEv: eKin,
        eTotEv: eTot,
        eHamiltEv: eHam,
        tempK,
        pressureGPa: NaN,
        volumeA3,
        enthalpyEv: NaN,
        scfCycles: s === 0 ? 27 : (6 + Math.floor(rand() * 4)),
        timerSec: 14.39 + s * 12.8,
        maxForceEvA: maxF,
        rmsForceEvA: Math.sqrt(sumF2 / 3),
        lattice,
        atoms
      });
    }

    return {
      key: "demo_mosse_300k_501",
      meta: {
        title: "Janus MoSSe Monolayer — 300 K NVT AIMD Benchmark",
        seed: "MoSSe_AIMD_300K",
        ensemble: "NVT",
        targetTempK: 300.0,
        thermostat: "Nose-Hoover chain thermostat",
        thermostatChain: 5,
        ionicTimePs: 0.10,
        dtPs: 0.01,
        nStepsPlanned: 500,
        xlbomd: true,
        xlbomdDesc: "for wavefunctions and charge density",
        mdScfTol: 1e-6,
        xcFunctional: "PBE",
        cutoffEv: 650,
        totalTimeSec: 6440.98,
        lattice,
        latticeParams: latticeParamsFromMatrix(lattice),
        volumeA3,
        densityGcm3: 1.981236,
        masses: { S: 32.065, Se: 78.96, Mo: 95.96 },
        fixCom: false,
        nAtoms: 3,
        formula: "SSeMo",
        loadedSources: ["MoSSe_AIMD.castep (Demo)", "MoSSe_AIMD.md (Demo)", "MoSSe_Constant.xcd", "MoSSe_Temperature.xcd"],
        hasMdTrajectory: true,
        hasCastepOut: true,
        hasVelocities: true,
        hasPositions: true,
        hasForces: true,
        isDemo: true
      },
      frames,
      xcdSeries: []
    };
  }

  // ==========================================================================
  // 4. ACTIVE DATASET RESOLUTION (CastAn Active Job OR Standalone AIMD Upload)
  // ==========================================================================

  function getActiveAimdDataset() {
    // 1) Check active CastAn studio job first (unless user explicitly loaded standalone/demo more recently)
    const studio = window.CASTEP_STUDIO_STATE;
    const job = studio && Array.isArray(studio.jobs)
      ? studio.jobs.find(j => j.id === studio.activeJobId) : null;
    if (job && job.aimd_data && job.aimd_data.frames && job.aimd_data.frames.length) {
      if (!AIMD_STATE.standaloneData || !AIMD_STATE._preferStandalone) {
        return job.aimd_data;
      }
    }
    if (AIMD_STATE.standaloneData && AIMD_STATE.standaloneData.frames && AIMD_STATE.standaloneData.frames.length) {
      return AIMD_STATE.standaloneData;
    }
    if (job && job.aimd_data && job.aimd_data.frames && job.aimd_data.frames.length) {
      return job.aimd_data;
    }
    return null;
  }
  window.getActiveCastepAimdDataset = getActiveAimdDataset;

  // Build AIMD dataset from a hydrated CastAn job object
  function extractAimdFromCastepJob(job) {
    if (!job) return null;
    const sources = {
      seed: job.seed || job.material || "AIMD",
      title: job.title || job.seed || "CASTEP AIMD",
      castepText: job.castep_text || "",
      castepFile: `${job.seed || "AIMD"}.castep`,
      mdText: job.md_text || "",
      mdFile: job.md_file || `${job.seed || "AIMD"}.md`,
      paramText: job.param_text || "",
      paramFile: `${job.seed || "AIMD"}.param`,
      cellText: job.cell_text || "",
      cellFile: `${job.seed || "AIMD"}.cell`,
      xcds: job.aimd_xcds || []
    };
    const merged = mergeCastepAimdSources(sources);
    if (merged) {
      job.aimd_data = merged;
      job.has_aimd = true;
    }
    return merged;
  }
  window.extractAimdFromCastepJob = extractAimdFromCastepJob;

  // ==========================================================================
  // 5. PUBLICATION-QUALITY 2D PLOT RENDERER (Times New Roman + Smart Legends)
  // ==========================================================================

  function niceTicks(lo, hi, targetCount = 5) {
    if (!Number.isFinite(lo) || !Number.isFinite(hi) || hi <= lo) return [0, 1];
    const span = hi - lo;
    const rawStep = span / Math.max(2, targetCount);
    const mag = Math.pow(10, Math.floor(Math.log10(rawStep)));
    const norm = rawStep / mag;
    let step;
    if (norm <= 1.2) step = 1 * mag;
    else if (norm <= 2.2) step = 2 * mag;
    else if (norm <= 3.5) step = 2.5 * mag;
    else if (norm <= 6.5) step = 5 * mag;
    else step = 10 * mag;
    const start = Math.ceil((lo - 1e-12) / step) * step;
    const ticks = [];
    for (let v = start; v <= hi + step * 1e-6; v += step) {
      ticks.push(Math.abs(v) < step * 1e-7 ? 0 : v);
      if (ticks.length > 16) break;
    }
    return ticks.length >= 2 ? ticks : [lo, hi];
  }

  function fmtTickVal(v, span) {
    if (!Number.isFinite(v)) return "";
    if (Math.abs(v) < 1e-10) return "0";
    const absV = Math.abs(v);
    if (absV >= 10000 || (absV < 0.001 && span < 0.01)) return v.toExponential(1);
    if (span >= 100) return Math.round(v).toString();
    if (span >= 10) return v.toFixed(1).replace(/\.0$/, "");
    if (span >= 1) return v.toFixed(2).replace(/0$/, "").replace(/\.$/, "");
    if (span >= 0.08) return v.toFixed(3).replace(/0+$/, "").replace(/\.$/, "");
    return v.toFixed(4).replace(/0+$/, "").replace(/\.$/, "");
  }

  function drawPanelAxesAndTitle(ctx, box, cfg, st) {
    const { px, py, pw, ph, xMin, xMax, yMin, yMax, title, xLabel, yLabel } = cfg;
    const font = st.fontFamily || "Times New Roman, Times, serif";
    const ink = st.inkColor || "#0f172a";
    const bw = st.borderWidth || 1.4;
    const tDir = st.tickDir === "out" ? -1 : 1;
    const tLen = st.tickLength || 5;
    const xTicks = niceTicks(xMin, xMax, 5);
    const yTicks = niceTicks(yMin, yMax, 5);
    const sx = x => px + ((x - xMin) / Math.max(1e-12, xMax - xMin)) * pw;
    const sy = y => py + ph - ((y - yMin) / Math.max(1e-12, yMax - yMin)) * ph;

    // White plot background
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(px, py, pw, ph);

    // Optional light grid
    if (st.gridMode && st.gridMode !== "none") {
      ctx.save();
      ctx.strokeStyle = st.gridMode === "medium" ? "rgba(148,163,184,0.34)" : "rgba(148,163,184,0.20)";
      ctx.lineWidth = 0.8;
      ctx.setLineDash([3, 3]);
      for (const tx of xTicks) {
        const cx = sx(tx);
        if (cx <= px + 1 || cx >= px + pw - 1) continue;
        ctx.beginPath(); ctx.moveTo(cx, py); ctx.lineTo(cx, py + ph); ctx.stroke();
      }
      for (const ty of yTicks) {
        const cy = sy(ty);
        if (cy <= py + 1 || cy >= py + ph - 1) continue;
        ctx.beginPath(); ctx.moveTo(px, cy); ctx.lineTo(px + pw, cy); ctx.stroke();
      }
      ctx.restore();
    }

    // Frame border & ticks (drawn AFTER curves via returned callback)
    const finishFrame = () => {
      ctx.save();
      ctx.strokeStyle = ink;
      ctx.lineWidth = bw;
      ctx.strokeRect(px, py, pw, ph);

      // X ticks (bottom + top mirror)
      ctx.font = `${st.tickSize || 11}px ${font}`;
      ctx.fillStyle = ink;
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      const xSpan = xMax - xMin;
      for (const tx of xTicks) {
        const cx = sx(tx);
        if (cx < px - 0.5 || cx > px + pw + 0.5) continue;
        ctx.beginPath();
        ctx.moveTo(cx, py + ph); ctx.lineTo(cx, py + ph - tDir * tLen);
        ctx.moveTo(cx, py); ctx.lineTo(cx, py + tDir * tLen);
        ctx.stroke();
        ctx.fillText(fmtTickVal(tx, xSpan), cx, py + ph + (tDir < 0 ? tLen + 3 : 4));
      }

      // Y ticks (left + right mirror)
      ctx.textAlign = "right";
      ctx.textBaseline = "middle";
      const ySpan = yMax - yMin;
      for (const ty of yTicks) {
        const cy = sy(ty);
        if (cy < py - 0.5 || cy > py + ph + 0.5) continue;
        ctx.beginPath();
        ctx.moveTo(px, cy); ctx.lineTo(px + tDir * tLen, cy);
        ctx.moveTo(px + pw, cy); ctx.lineTo(px + pw - tDir * tLen, cy);
        ctx.stroke();
        ctx.fillText(fmtTickVal(ty, ySpan), px - (tDir < 0 ? tLen + 4 : 5), cy);
      }

      // Axis labels
      const wgt = st.boldAxes ? "bold " : "";
      ctx.font = `${wgt}${st.axisLabelSize || 12}px ${font}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "bottom";
      ctx.fillText(xLabel, px + pw * 0.5, box.y + box.h - 4);

      ctx.save();
      ctx.translate(box.x + 15, py + ph * 0.5);
      ctx.rotate(-Math.PI / 2);
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      ctx.fillText(yLabel, 0, 0);
      ctx.restore();

      // Panel title
      ctx.font = `bold ${st.titleSize || 13}px ${font}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      ctx.fillText(title, px + pw * 0.5, box.y + 6);
      ctx.restore();
    };

    return { sx, sy, finishFrame };
  }

  function drawSmartLegend(ctx, px, py, pw, ph, items, screenPts, st, prefer = "tr", obstacles = []) {
    if (typeof isPlotLegendVisible === "function" && !isPlotLegendVisible("castep-aimd-main-canvas")) return null;
    if (!items || !items.length) return null;
    const font = st.fontFamily || "Times New Roman, Times, serif";
    const fSize = Math.max(9.5, (st.legendSize || 10.5));
    ctx.save();
    ctx.font = `bold ${fSize}px ${font}`;
    const lineH = Math.round(fSize * 1.48);
    let maxTextW = 0;
    for (const it of items) {
      const w = ctx.measureText(it.label).width;
      if (w > maxTextW) maxTextW = w;
    }
    const padX = 9, padY = 6, swW = 20, gap = 6;
    const boxW = Math.min(pw - 16, Math.ceil(padX * 2 + swW + gap + maxTextW + 2));
    const boxH = Math.ceil(padY * 2 + items.length * lineH);

    let pos = { x: px + pw - boxW - 8, y: py + 8 };
    if (window.PlotLegendPlacer && typeof window.PlotLegendPlacer.findBestPos === "function") {
      pos = window.PlotLegendPlacer.findBestPos(px, py, pw, ph, boxW, boxH, screenPts, {
        pad: 7, prefer, obstacles
      });
    }

    ctx.fillStyle = "rgba(255,255,255,0.92)";
    ctx.strokeStyle = "rgba(148,163,184,0.72)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(pos.x, pos.y, boxW, boxH, 4) : ctx.rect(pos.x, pos.y, boxW, boxH);
    ctx.fill();
    ctx.stroke();

    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const ry = pos.y + padY + i * lineH + lineH * 0.5;
      const rx = pos.x + padX;
      ctx.save();
      if (it.kind === "bar") {
        ctx.fillStyle = it.color;
        ctx.globalAlpha = 0.45;
        ctx.fillRect(rx, ry - 4.5, swW, 9);
        ctx.globalAlpha = 1;
        ctx.strokeStyle = it.color;
        ctx.lineWidth = 1;
        ctx.strokeRect(rx, ry - 4.5, swW, 9);
      } else {
        ctx.strokeStyle = it.color;
        ctx.lineWidth = it.lw || 2.0;
        if (it.dash) ctx.setLineDash(it.dash);
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx + swW, ry);
        ctx.stroke();
        if (it.marker) {
          ctx.fillStyle = it.color;
          ctx.beginPath(); ctx.arc(rx + swW * 0.5, ry, 2.8, 0, Math.PI * 2); ctx.fill();
        }
      }
      ctx.restore();

      ctx.fillStyle = st.inkColor || "#0f172a";
      ctx.font = `bold ${fSize}px ${font}`;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(it.label, rx + swW + gap, ry);
    }
    ctx.restore();
    return { x: pos.x, y: pos.y, w: boxW, h: boxH };
  }

  function drawPolylineClipped(ctx, xs, ys, sx, sy, color, lw, dash, alpha, sampleTarget, px, py, pw, ph) {
    const pts = [];
    ctx.save();
    ctx.beginPath();
    ctx.rect(px, py, pw, ph);
    ctx.clip();
    ctx.strokeStyle = color;
    ctx.lineWidth = lw;
    ctx.globalAlpha = alpha !== undefined ? alpha : 1.0;
    if (dash && dash.length) ctx.setLineDash(dash);
    let started = false;
    for (let i = 0; i < xs.length; i++) {
      const x = xs[i], y = ys[i];
      if (!Number.isFinite(x) || !Number.isFinite(y)) { started = false; continue; }
      const cx = sx(x), cy = sy(y);
      pts.push([cx, cy]);
      if (!started) { ctx.moveTo(cx, cy); started = true; }
      else ctx.lineTo(cx, cy);
    }
    ctx.stroke();
    ctx.restore();

    if (sampleTarget && window.PlotLegendPlacer && pts.length) {
      window.PlotLegendPlacer.samplePolyline(pts, px, py, pw, ph, sampleTarget, 10);
    }
    return pts;
  }

  function shortXcName(xc) {
    const s = String(xc || "").trim();
    if (!s) return "DFT";
    if (/perdew\s+burke\s+ernzerhof/i.test(s)) return /sol/i.test(s) ? "PBEsol" : "PBE";
    if (/perdew\s+wang/i.test(s)) return "PW91";
    if (/local\s+density/i.test(s)) return "LDA";
    if (/revised\s+pbe|rpbe/i.test(s)) return "RPBE";
    if (/hse0?6/i.test(s)) return "HSE06";
    if (/b3lyp/i.test(s)) return "B3LYP";
    if (/r2scan|scan/i.test(s)) return "SCAN";
    return s.length > 10 ? s.slice(0, 10) : s;
  }

  function drawEqShading(ctx, t0, tEq, sx, py, ph, px, pw, st) {
    if (!(tEq > t0 + 1e-6)) return null;
    const xEnd = sx(tEq);
    const xStart = Math.max(px, sx(t0));
    if (xEnd <= px || xStart >= px + pw) return null;
    let labelInfo = null;
    ctx.save();
    ctx.beginPath();
    ctx.rect(px, py, pw, ph);
    ctx.clip();
    ctx.fillStyle = "rgba(245, 158, 11, 0.085)";
    ctx.fillRect(xStart, py, Math.max(0, Math.min(px + pw, xEnd) - xStart), ph);
    if (xEnd >= px && xEnd <= px + pw) {
      ctx.strokeStyle = "rgba(180, 83, 9, 0.65)";
      ctx.lineWidth = 1.15;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(xEnd, py);
      ctx.lineTo(xEnd, py + ph);
      ctx.stroke();
      const txt = `eq=${tEq.toFixed(2)} ps`;
      ctx.font = `italic ${Math.max(9, (st.tickSize || 11) - 1)}px ${st.fontFamily || "Times New Roman, serif"}`;
      const tw = ctx.measureText(txt).width + 6;
      const lx = Math.min(px + pw - tw - 2, xEnd + 4);
      labelInfo = { x: lx - 3, y: py + 3, w: tw + 4, h: 16, txt, lx, tw, py, ph, px, pw, st };
    }
    ctx.restore();
    return labelInfo;
  }

  function drawEqLabelSafe(ctx, eqInfo, legRect) {
    if (!eqInfo) return;
    const { txt, lx, tw, py, ph, px, pw, st } = eqInfo;
    const lh = 13;
    const overlaps = (bx, by) => {
      if (!legRect) return false;
      return !(bx + tw + 2 < legRect.x || bx > legRect.x + legRect.w + 2 || by + lh + 2 < legRect.y || by > legRect.y + legRect.h + 2);
    };
    let ly = py + 4;
    if (overlaps(lx, ly)) {
      const botY = py + ph - lh - 4;
      ly = !overlaps(lx, botY) ? botY : Math.min(py + ph - lh - 4, legRect.y + legRect.h + 4);
    }
    ctx.save();
    ctx.beginPath();
    ctx.rect(px, py, pw, ph);
    ctx.clip();
    ctx.font = `italic ${Math.max(9, (st.tickSize || 11) - 1)}px ${st.fontFamily || "Times New Roman, serif"}`;
    ctx.fillStyle = "rgba(255,251,235,0.92)";
    ctx.fillRect(lx - 2, ly - 1, tw, lh);
    ctx.fillStyle = "#92400e";
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText(txt, lx, ly);
    ctx.restore();
  }

  function convertEnergyArr(arr, refVal, nAtoms, mode) {
    return arr.map(v => {
      if (!Number.isFinite(v)) return NaN;
      if (mode === "abs_ev") return v;
      if (mode === "rel_ev") return v - refVal;
      return ((v - refVal) * 1000) / Math.max(1, nAtoms);
    });
  }

  function energyUnitLabel(mode) {
    if (mode === "abs_ev") return "Energy (eV)";
    if (mode === "rel_ev") return "ΔE = E(t) − E(0) (eV)";
    return "ΔE (meV/atom)";
  }

  function calcBounds(arrays, padFrac = 0.09) {
    let lo = Infinity, hi = -Infinity;
    for (const arr of arrays) {
      if (!arr) continue;
      for (const v of arr) {
        if (Number.isFinite(v)) {
          if (v < lo) lo = v;
          if (v > hi) hi = v;
        }
      }
    }
    if (!Number.isFinite(lo) || !Number.isFinite(hi)) return [0, 1];
    const span = hi - lo;
    const pad = span > 1e-12 ? span * padFrac : Math.max(0.1, Math.abs(lo) * 0.05 || 1);
    return [lo - pad, hi + pad];
  }

  function renderCastepAimdCanvas(analysis) {
    const canvas = document.getElementById("castep-aimd-main-canvas");
    if (!canvas) return;
    const st = _getPlotStyle();
    const view = AIMD_STATE.activeView || "overview";

    const parentW = canvas.parentElement ? Math.max(540, canvas.parentElement.clientWidth - 20) : 960;
    const isFourPanel = (view === "overview" || view === "structure");
    const cols = 2;
    const rows = isFourPanel ? 2 : 1;
    const width = Math.min(1380, Math.max(660, Math.floor(parentW)));
    const panelH = isFourPanel ? 320 : 375;
    const height = rows * panelH + (rows - 1) * 10 + 14;

    const dpr = _getCanvasDpr(width, height);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    canvas._logicalW = width;
    canvas._logicalH = height;

    const ctx = canvas.getContext("2d");
    ctx.save();
    ctx.scale(dpr, dpr);
    if (typeof window.applyCrispCanvasQuality === "function") window.applyCrispCanvasQuality(ctx);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, width, height);

    if (!analysis || !analysis.frames.length) {
      ctx.font = `600 14px Inter, sans-serif`;
      ctx.fillStyle = "#64748b";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("Load a CASTEP AIMD folder (*.castep, *.md, *_Constant.xcd, *_Temperature.xcd) or click MoSSe 300 K Demo.", width / 2, height / 2);
      ctx.restore();
      canvas._vpPanels = [];
      canvas._subPanelRects = [];
      return;
    }

    const viewKey = `aimd_${view}_${AIMD_STATE.energyMode}_${AIMD_STATE.vdosUnit}_${AIMD_STATE.wavenumberMax}_${AIMD_STATE.maxLagFrac}`;
    const vpPanels = [];
    const subRects = [];
    const gapX = 12, gapY = 10, outerPad = 7;
    const cellW = (width - outerPad * 2 - gapX * (cols - 1)) / cols;
    const cellH = panelH;

    const getCellBox = (col, row) => ({
      x: Math.round(outerPad + col * (cellW + gapX)),
      y: Math.round(outerPad + row * (cellH + gapY)),
      w: Math.round(cellW),
      h: Math.round(cellH)
    });

    const getPlotBox = (box, leftPad = 68, rightPad = 18, topPad = 30, botPad = 44) => ({
      px: box.x + leftPad,
      py: box.y + topPad,
      pw: Math.max(80, box.w - leftPad - rightPad),
      ph: Math.max(80, box.h - topPad - botPad)
    });

    const applyVp = (panelKey, baseX, baseY, lockX = false) => {
      if (!window.PlotViewportEngine) return { xMin: baseX[0], xMax: baseX[1], yMin: baseY[0], yMax: baseY[1] };
      const vp = window.PlotViewportEngine.getViewport(canvas, viewKey, panelKey);
      const [xMin, xMax] = lockX ? baseX : window.PlotViewportEngine.applyRange(baseX[0], baseX[1], vp, "x");
      const [yMin, yMax] = window.PlotViewportEngine.applyRange(baseY[0], baseY[1], vp, "y");
      return { xMin, xMax, yMin, yMax };
    };

    const registerPanel = (key, label, pngName, box, pbox, baseX, baseY, buildExactTable, lockX = false) => {
      vpPanels.push({ key, px: pbox.px, py: pbox.py, pw: pbox.pw, ph: pbox.ph, baseX, baseY, lockX });
      subRects.push({
        key, label, pngName,
        x: box.x, y: box.y, w: box.w, h: box.h,
        plotKey: "aimd", dataSubPart: key,
        buildExactTable
      });
    };

    const lw = st.lineWidth || 1.8;
    const times = analysis.times;
    const t0 = times[0], tMax = times[times.length - 1] || 1;
    const tEqAbs = t0 + analysis.tEqPs;
    const mode = AIMD_STATE.energyMode || "rel_mev_atom";
    const eUnitLbl = energyUnitLabel(mode);
    const { ePot, eKin, eTot, eHam, temp, press, vol, maxF, rmsF } = analysis.arrays;
    const { hasEpot, hasEkin, hasEtot, hasEham, hasTemp, hasPress, hasVol, hasForces } = analysis.flags;
    const nAtoms = analysis.nAtoms;

    // ------------------------------------------------------------------------
    // VIEW 1: OVERVIEW (2x2: Energy, Conserved Hamiltonian, Temperature, T Hist)
    // ------------------------------------------------------------------------
    if (view === "overview") {
      // (a) Potential & Total Energy vs Time
      {
        const box = getCellBox(0, 0);
        const pbox = getPlotBox(box, mode === "abs_ev" ? 78 : 66);
        const epRef = Number.isFinite(ePot[0]) ? ePot[0] : (analysis.stats.full.ePot.mean || 0);
        const epPlot = hasEpot ? convertEnergyArr(ePot, epRef, nAtoms, mode) : null;
        const etPlot = hasEtot ? convertEnergyArr(eTot, epRef, nAtoms, mode) : null;
        const epMa = hasEpot ? convertEnergyArr(analysis.ma.ePot, epRef, nAtoms, mode) : null;

        const baseX = [t0, tMax];
        const baseY = calcBounds([epPlot, etPlot], 0.12);
        const rng = applyVp("a_energy", baseX, baseY);
        const { sx, sy, finishFrame } = drawPanelAxesAndTitle(ctx, box, {
          ...pbox, ...rng,
          title: "(a) Potential & Total Energy vs. Time",
          xLabel: "Time t (ps)", yLabel: eUnitLbl
        }, st);

        const eqObsA = drawEqShading(ctx, t0, tEqAbs, sx, pbox.py, pbox.ph, pbox.px, pbox.pw, st);
        const pts = [];
        const leg = [];
        if (etPlot) {
          drawPolylineClipped(ctx, times, etPlot, sx, sy, "#94a3b8", Math.max(1.1, lw * 0.75), null, 0.72, pts, pbox.px, pbox.py, pbox.pw, pbox.ph);
          leg.push({ label: "Total Energy", color: "#64748b", lw: 1.5 });
        }
        if (epPlot) {
          drawPolylineClipped(ctx, times, epPlot, sx, sy, "#1d4ed8", lw, null, 0.92, pts, pbox.px, pbox.py, pbox.pw, pbox.ph);
          leg.push({ label: "Potential Energy", color: "#1d4ed8", lw });
        }
        if (epMa) {
          drawPolylineClipped(ctx, times, epMa, sx, sy, "#dc2626", Math.max(1.8, lw * 1.15), null, 0.95, pts, pbox.px, pbox.py, pbox.pw, pbox.ph);
          leg.push({ label: `Running Avg (${analysis.maWin}-step)`, color: "#dc2626", lw: 2.0 });
        }
        finishFrame();
        const legA = drawSmartLegend(ctx, pbox.px, pbox.py, pbox.pw, pbox.ph, leg, pts, st, "tr", eqObsA ? [eqObsA] : []);
        drawEqLabelSafe(ctx, eqObsA, legA);
        registerPanel("a_energy", "(a) Potential & Total Energy", "CASTEP_AIMD_Energy.png", box, pbox, baseX, baseY, () => ({
          title: "AIMD Potential & Total Energy vs. Time",
          headers: ["Time (ps)", `E_pot [${eUnitLbl}]`, `E_tot [${eUnitLbl}]`, `E_pot_MA [${eUnitLbl}]`, "E_pot_abs (eV)", "E_tot_abs (eV)"],
          rows: times.map((t, i) => [t, epPlot ? epPlot[i] : "", etPlot ? etPlot[i] : "", epMa ? epMa[i] : "", ePot[i], eTot[i]])
        }));
      }

      // (b) Conserved Hamiltonian / Constant of Motion Delta H(t)
      {
        const box = getCellBox(1, 0);
        const pbox = getPlotBox(box, mode === "abs_ev" ? 78 : 66);
        const hRef = Number.isFinite(eHam[0]) ? eHam[0] : (analysis.stats.full.eHam.mean || 0);
        const hPlot = hasEham ? convertEnergyArr(eHam, hRef, nAtoms, mode) : null;
        // Linear OLS drift line over production window
        const driftLineX = [tEqAbs, tMax];
        let driftLineY = null;
        if (hasEham && Number.isFinite(analysis.stats.prod.eHam.slopePerPs)) {
          const sl = analysis.stats.prod.eHam.slopePerPs;
          const ic = analysis.stats.prod.eHam.intercept;
          driftLineY = convertEnergyArr(driftLineX.map(t => ic + sl * t), hRef, nAtoms, mode);
        }

        const baseX = [t0, tMax];
        const baseY = calcBounds([hPlot, driftLineY], 0.16);
        const rng = applyVp("b_hamiltonian", baseX, baseY);
        const { sx, sy, finishFrame } = drawPanelAxesAndTitle(ctx, box, {
          ...pbox, ...rng,
          title: "(b) Conserved Hamiltonian ΔH(t) & Drift",
          xLabel: "Time t (ps)", yLabel: mode === "abs_ev" ? "Conserved H (eV)" : (mode === "rel_ev" ? "ΔH (eV)" : "ΔH (meV/atom)")
        }, st);

        const eqObsB = drawEqShading(ctx, t0, tEqAbs, sx, pbox.py, pbox.ph, pbox.px, pbox.pw, st);
        const pts = [];
        const leg = [];
        if (hPlot) {
          drawPolylineClipped(ctx, times, hPlot, sx, sy, "#059669", lw, null, 0.95, pts, pbox.px, pbox.py, pbox.pw, pbox.ph);
          leg.push({ label: "Constant of Motion H(t)", color: "#059669", lw });
        }
        if (driftLineY) {
          drawPolylineClipped(ctx, driftLineX, driftLineY, sx, sy, "#dc2626", 1.8, [6, 4], 0.95, pts, pbox.px, pbox.py, pbox.pw, pbox.ph);
          const drTxt = Number.isFinite(analysis.hamDriftMeVAtomPs)
            ? `Drift: ${analysis.hamDriftMeVAtomPs >= 0 ? "+" : ""}${analysis.hamDriftMeVAtomPs.toFixed(3)} meV/at·ps`
            : "Linear Drift Fit";
          leg.push({ label: drTxt, color: "#dc2626", lw: 1.8, dash: [6, 4] });
        }
        finishFrame();
        const legB = drawSmartLegend(ctx, pbox.px, pbox.py, pbox.pw, pbox.ph, leg, pts, st, "tl", eqObsB ? [eqObsB] : []);
        drawEqLabelSafe(ctx, eqObsB, legB);
        registerPanel("b_hamiltonian", "(b) Conserved Hamiltonian", "CASTEP_AIMD_Hamiltonian.png", box, pbox, baseX, baseY, () => ({
          title: "AIMD Conserved Hamiltonian (Constant of Motion)",
          headers: ["Time (ps)", "H_const_plot", "H_const_abs (eV)", "Delta_H (meV/atom)"],
          rows: times.map((t, i) => [t, hPlot ? hPlot[i] : "", eHam[i], Number.isFinite(eHam[i]) ? ((eHam[i] - hRef) * 1000) / nAtoms : ""])
        }));
      }

      // (c) Instantaneous Temperature T(t) & Running Mean
      {
        const box = getCellBox(0, 1);
        const pbox = getPlotBox(box, 66);
        const baseX = [t0, tMax];
        const baseY = hasTemp ? calcBounds([temp, [analysis.targetTempK]], 0.10) : [0, 600];
        baseY[0] = Math.max(0, baseY[0]);
        const rng = applyVp("c_temperature", baseX, baseY);
        const { sx, sy, finishFrame } = drawPanelAxesAndTitle(ctx, box, {
          ...pbox, ...rng,
          title: "(c) Ionic Temperature T(t) & Running Average",
          xLabel: "Time t (ps)", yLabel: "Temperature T (K)"
        }, st);

        const eqObsC = drawEqShading(ctx, t0, tEqAbs, sx, pbox.py, pbox.ph, pbox.px, pbox.pw, st);
        const pts = [];
        const leg = [];

        // Shaded +/- 1 sigma_prod band
        if (hasTemp && Number.isFinite(analysis.stats.prod.temp.mean) && Number.isFinite(analysis.stats.prod.temp.std)) {
          const tm = analysis.stats.prod.temp.mean, ts = analysis.stats.prod.temp.std;
          ctx.save();
          ctx.beginPath(); ctx.rect(pbox.px, pbox.py, pbox.pw, pbox.ph); ctx.clip();
          const yTop = sy(tm + ts), yBot = sy(Math.max(0, tm - ts));
          ctx.fillStyle = "rgba(37, 99, 235, 0.08)";
          ctx.fillRect(pbox.px, yTop, pbox.pw, Math.max(0, yBot - yTop));
          ctx.restore();
        }
        if (hasTemp) {
          drawPolylineClipped(ctx, times, temp, sx, sy, "#ea580c", Math.max(1.2, lw * 0.8), null, 0.82, pts, pbox.px, pbox.py, pbox.pw, pbox.ph);
          leg.push({ label: "Instantaneous T(t)", color: "#ea580c", lw: 1.5 });
          drawPolylineClipped(ctx, times, analysis.ma.temp, sx, sy, "#1d4ed8", Math.max(1.9, lw * 1.15), null, 0.98, pts, pbox.px, pbox.py, pbox.pw, pbox.ph);
          leg.push({ label: `Running Avg (${analysis.maWin}-step)`, color: "#1d4ed8", lw: 2.0 });
        }
        if (Number.isFinite(analysis.targetTempK)) {
          drawPolylineClipped(ctx, [t0, tMax], [analysis.targetTempK, analysis.targetTempK], sx, sy, "#0f172a", 1.4, [6, 4], 0.85, null, pbox.px, pbox.py, pbox.pw, pbox.ph);
          leg.push({ label: `Target T₀ = ${analysis.targetTempK.toFixed(0)} K`, color: "#0f172a", lw: 1.4, dash: [6, 4] });
        }
        finishFrame();
        const legC = drawSmartLegend(ctx, pbox.px, pbox.py, pbox.pw, pbox.ph, leg, pts, st, "tr", eqObsC ? [eqObsC] : []);
        drawEqLabelSafe(ctx, eqObsC, legC);
        registerPanel("c_temperature", "(c) Ionic Temperature T(t)", "CASTEP_AIMD_Temperature.png", box, pbox, baseX, baseY, () => ({
          title: "AIMD Ionic Temperature vs. Time",
          headers: ["Time (ps)", "T(t) (K)", `T_MA_${analysis.maWin} (K)`, "Target_T0 (K)"],
          rows: times.map((t, i) => [t, temp[i], analysis.ma.temp[i], analysis.targetTempK])
        }));
      }

      // (d) Temperature Distribution Histogram + Canonical chi^2(N_DOF) Overlay
      {
        const box = getCellBox(1, 1);
        const pbox = getPlotBox(box, 68);
        const th = analysis.tempHist;
        const baseX = th ? [th.tLo, th.tHi] : [0, 600];
        const maxD = th ? Math.max(...th.density, ...th.curve.map(p => p[1])) : 0.01;
        const baseY = [0, maxD * 1.18];
        const rng = applyVp("d_temp_dist", baseX, baseY);
        const { sx, sy, finishFrame } = drawPanelAxesAndTitle(ctx, box, {
          ...pbox, ...rng,
          title: `(d) Temperature Distribution & χ² Fit (${analysis.nDof} DOF)`,
          xLabel: "Temperature T (K)", yLabel: "Probability Density P(T) (K⁻¹)"
        }, st);

        const pts = [];
        const leg = [];
        if (th) {
          ctx.save();
          ctx.beginPath(); ctx.rect(pbox.px, pbox.py, pbox.pw, pbox.ph); ctx.clip();
          for (let i = 0; i < th.nBins; i++) {
            const xL = sx(th.tLo + i * th.bw);
            const xR = sx(th.tLo + (i + 1) * th.bw);
            const yTop = sy(th.density[i]);
            const yZero = sy(0);
            ctx.fillStyle = "rgba(37, 99, 235, 0.34)";
            ctx.strokeStyle = "#1d4ed8";
            ctx.lineWidth = 1.0;
            ctx.fillRect(xL + 0.5, yTop, Math.max(1, xR - xL - 1), Math.max(0, yZero - yTop));
            ctx.strokeRect(xL + 0.5, yTop, Math.max(1, xR - xL - 1), Math.max(0, yZero - yTop));
            if (window.PlotLegendPlacer && th.density[i] > 0) {
              window.PlotLegendPlacer.sampleRect(xL, yTop, Math.max(1, xR - xL), Math.max(1, yZero - yTop), pbox.px, pbox.py, pbox.pw, pbox.ph, pts, 14);
            }
          }
          ctx.restore();
          leg.push({ label: `AIMD Prod. (⟨T⟩=${analysis.stats.prod.temp.mean.toFixed(1)} K)`, color: "#1d4ed8", kind: "bar" });

          const cx = th.curve.map(p => p[0]);
          const cy = th.curve.map(p => p[1]);
          drawPolylineClipped(ctx, cx, cy, sx, sy, "#dc2626", Math.max(2.0, lw * 1.1), null, 0.96, pts, pbox.px, pbox.py, pbox.pw, pbox.ph);
          leg.push({ label: `Canonical χ² (σ = ${analysis.theoryTempStdK.toFixed(1)} K)`, color: "#dc2626", lw: 2.0 });

          // Mean T vertical line
          const tm = analysis.stats.prod.temp.mean;
          if (Number.isFinite(tm)) {
            drawPolylineClipped(ctx, [tm, tm], [0, maxD * 1.15], sx, sy, "#059669", 1.4, [5, 3], 0.9, null, pbox.px, pbox.py, pbox.pw, pbox.ph);
          }
        }
        finishFrame();
        drawSmartLegend(ctx, pbox.px, pbox.py, pbox.pw, pbox.ph, leg, pts, st, "tr");
        registerPanel("d_temp_dist", "(d) Temperature Distribution", "CASTEP_AIMD_TempDist.png", box, pbox, baseX, baseY, () => ({
          title: "AIMD Production Temperature Distribution & Canonical Chi^2 Fit",
          headers: ["Bin_Center_T (K)", "Counts", "Density_P(T) (1/K)", "Canonical_Chi2_PDF (1/K)"],
          rows: th ? th.centers.map((c, i) => [c, th.counts[i], th.density[i], chiSqTempPdf(c, analysis.targetTempK, analysis.nDof)]) : []
        }));
      }
    }

    // ------------------------------------------------------------------------
    // VIEW 2: CONSERVATION & PHASE (2x1: E_kin vs Delta E_pot, E_pot Dist & Block Avg)
    // ------------------------------------------------------------------------
    else if (view === "conservation") {
      // (a) Kinetic vs Potential Energy Exchange
      {
        const box = getCellBox(0, 0);
        const pbox = getPlotBox(box, 68);
        const epMean = analysis.stats.prod.ePot.mean || 0;
        const ekMean = analysis.stats.prod.eKin.mean || 0;
        const dEp = hasEpot ? ePot.map(v => Number.isFinite(v) ? ((v - epMean) * 1000) / nAtoms : NaN) : null;
        const dEk = hasEkin ? eKin.map(v => Number.isFinite(v) ? ((v - ekMean) * 1000) / nAtoms : NaN) : null;
        const dEt = hasEtot ? eTot.map(v => Number.isFinite(v) ? ((v - (epMean + ekMean)) * 1000) / nAtoms : NaN) : null;

        const baseX = [t0, tMax];
        const baseY = calcBounds([dEp, dEk, dEt], 0.14);
        const rng = applyVp("cons_exchange", baseX, baseY);
        const { sx, sy, finishFrame } = drawPanelAxesAndTitle(ctx, box, {
          ...pbox, ...rng,
          title: "(a) Kinetic–Potential Energy Fluctuation Exchange",
          xLabel: "Time t (ps)", yLabel: "Fluctuation E(t) − ⟨E⟩ (meV/atom)"
        }, st);

        const eqObsCons = drawEqShading(ctx, t0, tEqAbs, sx, pbox.py, pbox.ph, pbox.px, pbox.pw, st);
        drawPolylineClipped(ctx, [t0, tMax], [0, 0], sx, sy, "#94a3b8", 1.0, [4, 4], 0.7, null, pbox.px, pbox.py, pbox.pw, pbox.ph);
        const pts = [];
        const leg = [];
        if (dEp) {
          drawPolylineClipped(ctx, times, dEp, sx, sy, "#1d4ed8", lw, null, 0.92, pts, pbox.px, pbox.py, pbox.pw, pbox.ph);
          leg.push({ label: `δE(pot) (σ = ${((analysis.stats.prod.ePot.std || 0) * 1000 / nAtoms).toFixed(2)} meV/at)`, color: "#1d4ed8", lw });
        }
        if (dEk) {
          drawPolylineClipped(ctx, times, dEk, sx, sy, "#dc2626", lw, null, 0.88, pts, pbox.px, pbox.py, pbox.pw, pbox.ph);
          leg.push({ label: `δE(kin) (σ = ${((analysis.stats.prod.eKin.std || 0) * 1000 / nAtoms).toFixed(2)} meV/at)`, color: "#dc2626", lw });
        }
        if (dEt) {
          drawPolylineClipped(ctx, times, dEt, sx, sy, "#059669", Math.max(1.4, lw * 0.9), [5, 3], 0.9, pts, pbox.px, pbox.py, pbox.pw, pbox.ph);
          leg.push({ label: `δE(tot) (Cv = ${Number.isFinite(analysis.cvTotKbAtom) ? analysis.cvTotKbAtom.toFixed(2) : "—"} kB/at)`, color: "#059669", lw: 1.6, dash: [5, 3] });
        }
        finishFrame();
        const legCons = drawSmartLegend(ctx, pbox.px, pbox.py, pbox.pw, pbox.ph, leg, pts, st, "tr", eqObsCons ? [eqObsCons] : []);
        drawEqLabelSafe(ctx, eqObsCons, legCons);
        registerPanel("cons_exchange", "(a) Kinetic–Potential Energy Exchange", "CASTEP_AIMD_EnergyExchange.png", box, pbox, baseX, baseY, () => ({
          title: "AIMD Kinetic-Potential Energy Fluctuation Exchange",
          headers: ["Time (ps)", "dE_pot (meV/atom)", "dE_kin (meV/atom)", "dE_tot (meV/atom)"],
          rows: times.map((t, i) => [t, dEp ? dEp[i] : "", dEk ? dEk[i] : "", dEt ? dEt[i] : ""])
        }));
      }

      // (b) Block-Averaging Statistical Error Convergence (Flyvbjerg-Petersen)
      {
        const box = getCellBox(1, 0);
        const pbox = getPlotBox(box, 68);
        const baE = analysis.blockAvgEpot || [];
        const baT = analysis.blockAvgTemp || [];
        const bx = baE.map(b => b.blockSize * analysis.dtPs);
        const by = baE.map(b => b.err);
        const baseX = bx.length >= 2 ? [0, Math.max(...bx) * 1.08] : [0, 1];
        const baseY = by.length >= 2 ? [0, Math.max(...by) * 1.24] : [0, 1];
        const rng = applyVp("cons_blockavg", baseX, baseY);
        const { sx, sy, finishFrame } = drawPanelAxesAndTitle(ctx, box, {
          ...pbox, ...rng,
          title: "(b) Flyvbjerg–Petersen Block-Averaging Error",
          xLabel: "Block Duration τ (ps)", yLabel: "Blocked Std. Error σ(⟨E⟩) (meV/atom)"
        }, st);

        const pts = [];
        const leg = [];
        if (bx.length >= 2) {
          drawPolylineClipped(ctx, bx, by, sx, sy, "#7c3aed", Math.max(2.0, lw * 1.1), null, 0.95, pts, pbox.px, pbox.py, pbox.pw, pbox.ph);
          // Draw circular data points + error bars
          ctx.save();
          ctx.beginPath(); ctx.rect(pbox.px, pbox.py, pbox.pw, pbox.ph); ctx.clip();
          for (let i = 0; i < baE.length; i++) {
            const cx = sx(bx[i]), cy = sy(by[i]);
            const eb = by[i] / Math.sqrt(Math.max(2, 2 * (baE[i].numBlocks - 1)));
            ctx.strokeStyle = "#7c3aed"; ctx.lineWidth = 1.3;
            ctx.beginPath(); ctx.moveTo(cx, sy(by[i] - eb)); ctx.lineTo(cx, sy(by[i] + eb)); ctx.stroke();
            ctx.fillStyle = "#7c3aed";
            ctx.beginPath(); ctx.arc(cx, cy, 3.5, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = "#ffffff";
            ctx.beginPath(); ctx.arc(cx, cy, 1.5, 0, Math.PI * 2); ctx.fill();
          }
          ctx.restore();
          leg.push({ label: `Potential Energy SEM (max ≈ ${Math.max(...by).toFixed(2)} meV/at)`, color: "#7c3aed", lw: 2.0, marker: true });
          if (baT.length) {
            const maxTe = Math.max(...baT.map(b => b.err));
            leg.push({ label: `Ref: Temperature SEM max ≈ ${maxTe.toFixed(1)} K`, color: "#0f766e", lw: 1.5, dash: [4, 3] });
          }
        }
        finishFrame();
        drawSmartLegend(ctx, pbox.px, pbox.py, pbox.pw, pbox.ph, leg, pts, st, "br");
        registerPanel("cons_blockavg", "(b) Block-Averaging Error", "CASTEP_AIMD_BlockAvg.png", box, pbox, baseX, baseY, () => ({
          title: "AIMD Flyvbjerg-Petersen Block-Averaging Convergence",
          headers: ["Block_Steps", "Block_Duration (ps)", "Num_Blocks", "SEM_Epot (meV/atom)", "SEM_Temp (K)"],
          rows: baE.map((b, i) => [b.blockSize, b.blockSize * analysis.dtPs, b.numBlocks, b.err, baT[i] ? baT[i].err : ""])
        }));
      }
    }

    // ------------------------------------------------------------------------
    // VIEW 3: STRUCTURE & BONDS (2x2: RMSD, Bond Lengths, RDF g(r), MSD(tau))
    // ------------------------------------------------------------------------
    else if (view === "structure") {
      const str = analysis.structural;

      // (a) RMSD(t) by Species
      {
        const box = getCellBox(0, 0);
        const pbox = getPlotBox(box, 64);
        const baseX = str ? [str.rmsdTimes[0], str.rmsdTimes[str.rmsdTimes.length - 1]] : [t0, tMax];
        const allRmsd = str ? [str.rmsdTotal, ...str.speciesOrder.map(sp => str.rmsdBySpecies[sp])] : [];
        const baseY = str ? [0, calcBounds(allRmsd, 0.14)[1]] : [0, 0.5];
        const rng = applyVp("str_rmsd", baseX, baseY);
        const { sx, sy, finishFrame } = drawPanelAxesAndTitle(ctx, box, {
          ...pbox, ...rng,
          title: `(a) Atomic RMSD(t) ${analysis.removeCom ? "(COM-Corrected)" : "(Raw)"}`,
          xLabel: "Time t (ps)", yLabel: "RMSD (Å)"
        }, st);

        const pts = [];
        const leg = [];
        let eqObsRmsd = null;
        if (str) {
          eqObsRmsd = drawEqShading(ctx, baseX[0], tEqAbs, sx, pbox.py, pbox.ph, pbox.px, pbox.pw, st);
          drawPolylineClipped(ctx, str.rmsdTimes, str.rmsdTotal, sx, sy, "#0f172a", Math.max(2.0, lw * 1.15), null, 0.96, pts, pbox.px, pbox.py, pbox.pw, pbox.ph);
          leg.push({ label: `Total (⟨RMSD⟩=${str.meanRmsdA.toFixed(3)} Å)`, color: "#0f172a", lw: 2.0 });
          str.speciesOrder.slice(0, 5).forEach((sp, k) => {
            const col = AIMD_PALETTE[k % AIMD_PALETTE.length];
            drawPolylineClipped(ctx, str.rmsdTimes, str.rmsdBySpecies[sp], sx, sy, col, Math.max(1.3, lw * 0.85), null, 0.86, pts, pbox.px, pbox.py, pbox.pw, pbox.ph);
            leg.push({ label: sp, color: col, lw: 1.5 });
          });
        } else {
          ctx.fillStyle = "#64748b"; ctx.font = "12px Inter, sans-serif"; ctx.textAlign = "center";
          ctx.fillText("Load *.md or *.castep with atomic positions for RMSD(t).", pbox.px + pbox.pw / 2, pbox.py + pbox.ph / 2);
        }
        finishFrame();
        const legRmsd = drawSmartLegend(ctx, pbox.px, pbox.py, pbox.pw, pbox.ph, leg, pts, st, "tr", eqObsRmsd ? [eqObsRmsd] : []);
        drawEqLabelSafe(ctx, eqObsRmsd, legRmsd);
        registerPanel("str_rmsd", "(a) Atomic RMSD(t)", "CASTEP_AIMD_RMSD.png", box, pbox, baseX, baseY, () => ({
          title: "AIMD Atomic RMSD vs. Time",
          headers: str ? ["Time (ps)", "RMSD_Total (A)", ...str.speciesOrder.map(sp => `RMSD_${sp} (A)`)] : ["Time (ps)"],
          rows: str ? str.rmsdTimes.map((t, i) => [t, str.rmsdTotal[i], ...str.speciesOrder.map(sp => str.rmsdBySpecies[sp][i])]) : []
        }));
      }

      // (b) Nearest-Neighbor Bond Lengths d_AB(t)
      {
        const box = getCellBox(1, 0);
        const pbox = getPlotBox(box, 64);
        const bSer = str?.bondSeries || [];
        const baseX = str ? [str.rmsdTimes[0], str.rmsdTimes[str.rmsdTimes.length - 1]] : [t0, tMax];
        const baseY = bSer.length ? calcBounds(bSer.map(b => b.values), 0.14) : [1.5, 3.0];
        const rng = applyVp("str_bonds", baseX, baseY);
        const { sx, sy, finishFrame } = drawPanelAxesAndTitle(ctx, box, {
          ...pbox, ...rng,
          title: "(b) Nearest-Neighbor Bond Lengths d(t)",
          xLabel: "Time t (ps)", yLabel: "Bond Length d (Å)"
        }, st);

        const pts = [];
        const leg = [];
        let eqObsBond = null;
        if (bSer.length) {
          eqObsBond = drawEqShading(ctx, baseX[0], tEqAbs, sx, pbox.py, pbox.ph, pbox.px, pbox.pw, st);
          bSer.forEach((bs, k) => {
            const col = AIMD_PALETTE[k % AIMD_PALETTE.length];
            drawPolylineClipped(ctx, str.rmsdTimes, bs.values, sx, sy, col, lw, null, 0.92, pts, pbox.px, pbox.py, pbox.pw, pbox.ph);
            leg.push({ label: `${bs.label}: ${bs.mean.toFixed(3)}±${bs.std.toFixed(3)} Å`, color: col, lw });
          });
        } else {
          ctx.fillStyle = "#64748b"; ctx.font = "12px Inter, sans-serif"; ctx.textAlign = "center";
          ctx.fillText("No covalent bond trajectory detected in loaded files.", pbox.px + pbox.pw / 2, pbox.py + pbox.ph / 2);
        }
        finishFrame();
        const legBond = drawSmartLegend(ctx, pbox.px, pbox.py, pbox.pw, pbox.ph, leg, pts, st, "tr", eqObsBond ? [eqObsBond] : []);
        drawEqLabelSafe(ctx, eqObsBond, legBond);
        registerPanel("str_bonds", "(b) Bond Length Evolution", "CASTEP_AIMD_Bonds.png", box, pbox, baseX, baseY, () => ({
          title: "AIMD Nearest-Neighbor Bond Length Evolution",
          headers: ["Time (ps)", ...bSer.map(b => `d_${b.label} (A)`)],
          rows: str ? str.rmsdTimes.map((t, i) => [t, ...bSer.map(b => b.values[i])]) : []
        }));
      }

      // (c) Radial Distribution Function g(r) (Total & Partial)
      {
        const box = getCellBox(0, 1);
        const pbox = getPlotBox(box, 64);
        const rdf = str?.rdf || null;
        const baseX = rdf ? [1.0, 6.0] : [1.0, 6.0];
        const allG = rdf ? [rdf.gTotal, ...rdf.partials.map(p => p.values)] : [];
        const baseY = rdf ? [0, Math.max(2.0, calcBounds(allG, 0.12)[1])] : [0, 6];
        const rng = applyVp("str_rdf", baseX, baseY);
        const { sx, sy, finishFrame } = drawPanelAxesAndTitle(ctx, box, {
          ...pbox, ...rng,
          title: "(c) Radial Distribution Function g(r) (Production Avg.)",
          xLabel: "Interatomic Distance r (Å)", yLabel: "g(r) (arb. norm.)"
        }, st);

        const pts = [];
        const leg = [];
        if (rdf) {
          drawPolylineClipped(ctx, [baseX[0], baseX[1]], [1, 1], sx, sy, "#94a3b8", 1.0, [4, 4], 0.75, null, pbox.px, pbox.py, pbox.pw, pbox.ph);
          drawPolylineClipped(ctx, rdf.rGrid, rdf.gTotal, sx, sy, "#0f172a", Math.max(2.0, lw * 1.15), null, 0.96, pts, pbox.px, pbox.py, pbox.pw, pbox.ph);
          leg.push({ label: `Total g(r) (r₁=${Number.isFinite(rdf.firstPeakR) ? rdf.firstPeakR.toFixed(2) : "—"} Å)`, color: "#0f172a", lw: 2.0 });
          rdf.partials.forEach((p, k) => {
            const col = AIMD_PALETTE[k % AIMD_PALETTE.length];
            drawPolylineClipped(ctx, rdf.rGrid, p.values, sx, sy, col, Math.max(1.3, lw * 0.85), null, 0.85, pts, pbox.px, pbox.py, pbox.pw, pbox.ph);
            leg.push({ label: p.label, color: col, lw: 1.5 });
          });
        } else {
          ctx.fillStyle = "#64748b"; ctx.font = "12px Inter, sans-serif"; ctx.textAlign = "center";
          ctx.fillText("Load lattice + trajectory (*.md or *.castep) for RDF g(r).", pbox.px + pbox.pw / 2, pbox.py + pbox.ph / 2);
        }
        finishFrame();
        drawSmartLegend(ctx, pbox.px, pbox.py, pbox.pw, pbox.ph, leg, pts, st, "tr");
        registerPanel("str_rdf", "(c) Radial Distribution Function g(r)", "CASTEP_AIMD_RDF.png", box, pbox, baseX, baseY, () => ({
          title: "AIMD Radial Distribution Function g(r)",
          headers: rdf ? ["r (A)", "g_total(r)", ...rdf.partials.map(p => `g_${p.label}(r)`)] : ["r (A)"],
          rows: rdf ? rdf.rGrid.map((r, i) => [r, rdf.gTotal[i], ...rdf.partials.map(p => p.values[i])]) : []
        }));
      }

      // (d) Mean-Square Displacement MSD(tau)
      {
        const box = getCellBox(1, 1);
        const pbox = getPlotBox(box, 66);
        const baseX = str ? [0, str.msdLagPs[str.msdLagPs.length - 1] || 1] : [0, 1];
        const allM = str ? [str.msdTotal, ...str.speciesOrder.map(sp => str.msdBySpecies[sp])] : [];
        const baseY = str ? [0, Math.max(0.005, calcBounds(allM, 0.14)[1])] : [0, 0.2];
        const rng = applyVp("str_msd", baseX, baseY);
        const { sx, sy, finishFrame } = drawPanelAxesAndTitle(ctx, box, {
          ...pbox, ...rng,
          title: "(d) Mean-Square Displacement MSD(τ) & Lindemann",
          xLabel: "Lag Time τ (ps)", yLabel: "MSD (Å²)"
        }, st);

        const pts = [];
        const leg = [];
        if (str) {
          drawPolylineClipped(ctx, str.msdLagPs, str.msdTotal, sx, sy, "#0f172a", Math.max(2.0, lw * 1.15), null, 0.96, pts, pbox.px, pbox.py, pbox.pw, pbox.ph);
          leg.push({ label: `Total (δ = ${str.lindemannGlobal.toFixed(4)})`, color: "#0f172a", lw: 2.0 });
          str.speciesOrder.slice(0, 5).forEach((sp, k) => {
            const col = AIMD_PALETTE[k % AIMD_PALETTE.length];
            drawPolylineClipped(ctx, str.msdLagPs, str.msdBySpecies[sp], sx, sy, col, Math.max(1.3, lw * 0.85), null, 0.86, pts, pbox.px, pbox.py, pbox.pw, pbox.ph);
            leg.push({ label: `${sp} (δ = ${(str.lindemannBySpecies[sp] || 0).toFixed(4)})`, color: col, lw: 1.5 });
          });
        }
        finishFrame();
        drawSmartLegend(ctx, pbox.px, pbox.py, pbox.pw, pbox.ph, leg, pts, st, "br");
        registerPanel("str_msd", "(d) Mean-Square Displacement MSD(tau)", "CASTEP_AIMD_MSD.png", box, pbox, baseX, baseY, () => ({
          title: "AIMD Time-Origin Averaged MSD(tau)",
          headers: str ? ["Lag_tau (ps)", "MSD_Total (A^2)", ...str.speciesOrder.map(sp => `MSD_${sp} (A^2)`)] : ["Lag_tau (ps)"],
          rows: str ? str.msdLagPs.map((tau, i) => [tau, str.msdTotal[i], ...str.speciesOrder.map(sp => str.msdBySpecies[sp][i])]) : []
        }));
      }
    }

    // ------------------------------------------------------------------------
    // VIEW 4: FORCES, CELL & VDOS (2x1: Atomic Forces or P/V, Vibrational DOS)
    // ------------------------------------------------------------------------
    else if (view === "dynamics") {
      // (a) Atomic Forces |F|(t) (or Pressure/Volume if NPT without forces)
      {
        const box = getCellBox(0, 0);
        const pbox = getPlotBox(box, 68);
        const useForces = hasForces;
        const baseX = [t0, tMax];
        const baseY = useForces
          ? [0, calcBounds([maxF, rmsF], 0.14)[1]]
          : (hasPress ? calcBounds([press], 0.14) : (hasVol ? calcBounds([vol], 0.14) : [0, 2]));
        const rng = applyVp("dyn_forces", baseX, baseY);
        const titleA = useForces
          ? "(a) Atomic Force Evolution (Max & RMS |F|)"
          : (hasPress ? "(a) Instantaneous Pressure P(t)" : "(a) Cell Volume Evolution V(t)");
        const yLabA = useForces ? "Force Magnitude |F| (eV/Å)" : (hasPress ? "Pressure P (GPa)" : "Cell Volume (Å³)");
        const { sx, sy, finishFrame } = drawPanelAxesAndTitle(ctx, box, {
          ...pbox, ...rng, title: titleA, xLabel: "Time t (ps)", yLabel: yLabA
        }, st);

        const eqObsDyn = drawEqShading(ctx, t0, tEqAbs, sx, pbox.py, pbox.ph, pbox.px, pbox.pw, st);
        const pts = [];
        const leg = [];
        if (useForces) {
          drawPolylineClipped(ctx, times, maxF, sx, sy, "#dc2626", Math.max(1.4, lw * 0.9), null, 0.88, pts, pbox.px, pbox.py, pbox.pw, pbox.ph);
          leg.push({ label: `Max |F| (⟨max⟩=${(analysis.stats.prod.maxF.mean || 0).toFixed(3)} eV/Å)`, color: "#dc2626", lw: 1.6 });
          drawPolylineClipped(ctx, times, rmsF, sx, sy, "#1d4ed8", lw, null, 0.96, pts, pbox.px, pbox.py, pbox.pw, pbox.ph);
          leg.push({ label: `RMS |F| (⟨rms⟩=${(analysis.stats.prod.rmsF.mean || 0).toFixed(3)} eV/Å)`, color: "#1d4ed8", lw });
        } else if (hasPress) {
          drawPolylineClipped(ctx, times, press, sx, sy, "#0f766e", lw, null, 0.92, pts, pbox.px, pbox.py, pbox.pw, pbox.ph);
          leg.push({ label: `Pressure (⟨P⟩=${(analysis.stats.prod.press.mean || 0).toFixed(3)} GPa)`, color: "#0f766e", lw });
        } else if (hasVol) {
          drawPolylineClipped(ctx, times, vol, sx, sy, "#7c3aed", lw, null, 0.92, pts, pbox.px, pbox.py, pbox.pw, pbox.ph);
          leg.push({ label: `Volume (⟨V⟩=${(analysis.stats.prod.vol.mean || 0).toFixed(2)} Å³)`, color: "#7c3aed", lw });
        }
        finishFrame();
        const legDyn = drawSmartLegend(ctx, pbox.px, pbox.py, pbox.pw, pbox.ph, leg, pts, st, "tr", eqObsDyn ? [eqObsDyn] : []);
        drawEqLabelSafe(ctx, eqObsDyn, legDyn);
        registerPanel("dyn_forces", titleA, "CASTEP_AIMD_Forces.png", box, pbox, baseX, baseY, () => ({
          title: titleA,
          headers: useForces ? ["Time (ps)", "Max_|F| (eV/A)", "RMS_|F| (eV/A)"] : ["Time (ps)", hasPress ? "Pressure (GPa)" : "Volume (A^3)"],
          rows: times.map((t, i) => useForces ? [t, maxF[i], rmsF[i]] : [t, hasPress ? press[i] : vol[i]])
        }));
      }

      // (b) Vibrational Density of States VDOS(omega) from COM-Corrected VACF Zero-Padded FFT
      {
        const box = getCellBox(1, 0);
        const pbox = getPlotBox(box, 64);
        const vdos = analysis.structural?.vdos || null;
        const useCm1 = (AIMD_STATE.vdosUnit || "cm1") === "cm1";
        const wMaxCm1 = Number(AIMD_STATE.wavenumberMax || 1200);
        const xMaxLimit = useCm1 ? wMaxCm1 : (wMaxCm1 / THZ_TO_CM1);
        const freqArr = vdos ? (useCm1 ? vdos.freqCm1 : vdos.freqThz) : [0, xMaxLimit];
        const baseX = vdos ? [0, Math.min(xMaxLimit, freqArr[freqArr.length - 1])] : [0, xMaxLimit];
        const baseY = [0, 1.15];
        const rng = applyVp("dyn_vdos", baseX, baseY);
        const { sx, sy, finishFrame } = drawPanelAxesAndTitle(ctx, box, {
          ...pbox, ...rng,
          title: `(b) Vibrational DOS from VACF${vdos && !vdos.hasExactVelocities ? " (FD Vel.)" : ""}`,
          xLabel: useCm1 ? "Wavenumber ω (cm⁻¹)" : "Frequency ν (THz)",
          yLabel: "Normalized VDOS g(ω) (arb. units)"
        }, st);

        const pts = [];
        const leg = [];
        if (vdos) {
          // Subtle shaded total VDOS fill
          ctx.save();
          ctx.beginPath(); ctx.rect(pbox.px, pbox.py, pbox.pw, pbox.ph); ctx.clip();
          ctx.beginPath();
          ctx.moveTo(sx(freqArr[0]), sy(0));
          for (let i = 0; i < freqArr.length; i++) ctx.lineTo(sx(freqArr[i]), sy(vdos.total[i]));
          ctx.lineTo(sx(freqArr[freqArr.length - 1]), sy(0));
          ctx.closePath();
          ctx.fillStyle = "rgba(15, 23, 42, 0.08)";
          ctx.fill();
          ctx.restore();

          drawPolylineClipped(ctx, freqArr, vdos.total, sx, sy, "#0f172a", Math.max(2.0, lw * 1.15), null, 0.96, pts, pbox.px, pbox.py, pbox.pw, pbox.ph);
          const pkTxt = useCm1 ? `${vdos.peakCm1.toFixed(0)} cm⁻¹` : `${vdos.peakThz.toFixed(2)} THz`;
          leg.push({ label: `Total VDOS (peak ${pkTxt})`, color: "#0f172a", lw: 2.0 });

          vdos.partials.slice(0, 5).forEach((p, k) => {
            const col = AIMD_PALETTE[k % AIMD_PALETTE.length];
            drawPolylineClipped(ctx, freqArr, p.values, sx, sy, col, Math.max(1.4, lw * 0.9), null, 0.88, pts, pbox.px, pbox.py, pbox.pw, pbox.ph);
            leg.push({ label: `${p.label} partial`, color: col, lw: 1.6 });
          });
        } else {
          ctx.fillStyle = "#64748b"; ctx.font = "12px Inter, sans-serif"; ctx.textAlign = "center";
          ctx.fillText("Load *.md trajectory (with velocities) for Vibrational DOS.", pbox.px + pbox.pw / 2, pbox.py + pbox.ph / 2);
        }
        finishFrame();
        drawSmartLegend(ctx, pbox.px, pbox.py, pbox.pw, pbox.ph, leg, pts, st, "tr");
        registerPanel("dyn_vdos", "(b) Vibrational DOS (VDOS)", "CASTEP_AIMD_VDOS.png", box, pbox, baseX, baseY, () => ({
          title: "AIMD Vibrational Density of States (VACF Power Spectrum)",
          headers: vdos ? ["Wavenumber (cm^-1)", "Frequency (THz)", "VDOS_Total", ...vdos.partials.map(p => `VDOS_${p.label}`)] : ["Wavenumber (cm^-1)"],
          rows: vdos ? vdos.freqCm1.map((cm, i) => [cm, vdos.freqThz[i], vdos.total[i], ...vdos.partials.map(p => p.values[i])]) : []
        }));
      }
    }

    ctx.restore();
    canvas._vpPanels = vpPanels;
    canvas._subPanelRects = subRects;

    // Attach smooth PlotViewportEngine (Ctrl+Scroll Zoom, Left-Drag Box-Zoom, Middle-Drag Pan, Dbl-Click Reset)
    if (window.PlotViewportEngine && typeof window.PlotViewportEngine.attach === "function") {
      window.PlotViewportEngine.attach(canvas, {
        getPanels: () => canvas._vpPanels || [],
        getViewKey: () => viewKey,
        onRender: () => renderCastepAimdCanvas(AIMD_STATE.lastAnalysis)
      });
    }
  }

  // ==========================================================================
  // 6. KPI CARDS (4 Balanced .castep-mc-card) & DIAGNOSTIC TABLES RENDERER
  // ==========================================================================

  function fmtVal(v, dec = 3, suffix = "") {
    if (!Number.isFinite(v)) return "—";
    return `${v.toFixed(dec)}${suffix}`;
  }

  function renderCastepAimdKpiCards(a) {
    const grid = document.getElementById("castep-aimd-kpi-grid");
    if (!grid) return;
    if (!a) {
      grid.innerHTML = "";
      return;
    }
    const m = a.meta;
    const sp = a.stats.prod;
    const sf = a.stats.full;
    const str = a.structural;
    const nAt = a.nAtoms;

    const toneColor = a.stabilityTone === "good" ? "#047857" : (a.stabilityTone === "warn" ? "#b45309" : "#b91c1c");
    const toneBg = a.stabilityTone === "good" ? "#ecfdf5" : (a.stabilityTone === "warn" ? "#fffbeb" : "#fef2f2");
    const toneBd = a.stabilityTone === "good" ? "#a7f3d0" : (a.stabilityTone === "warn" ? "#fde68a" : "#fecaca");

    const epMeanProd = sp.ePot.mean;
    const epSigMeVAt = Number.isFinite(sp.ePot.std) ? (sp.ePot.std * 1000) / nAt : NaN;
    const hamDriftTxt = Number.isFinite(a.hamDriftMeVAtomPs)
      ? `${a.hamDriftMeVAtomPs >= 0 ? "+" : ""}${a.hamDriftMeVAtomPs.toFixed(3)} meV/at·ps` : "—";
    const tDriftTxt = Number.isFinite(sp.temp.slopePerPs)
      ? `${sp.temp.slopePerPs >= 0 ? "+" : ""}${sp.temp.slopePerPs.toFixed(2)} K/ps` : "—";
    const primBond = str && str.bondSeries && str.bondSeries[0] ? str.bondSeries[0] : null;
    const secBond = str && str.bondSeries && str.bondSeries[1] ? str.bondSeries[1] : null;

    const wallMin = Number.isFinite(m.totalTimeSec) ? `${(m.totalTimeSec / 60).toFixed(1)} min` : "—";
    const srcShort = (m.loadedSources || []).slice(0, 2).join(" • ") + ((m.loadedSources || []).length > 2 ? ` (+${m.loadedSources.length - 2})` : "");

    grid.innerHTML = `
      <div class="castep-mc-card" style="--mc-accent:#2563eb;">
        <div class="castep-mc-hd">
          <div class="castep-mc-title"><span class="castep-mc-dot"></span>Temperature &amp; Thermostat</div>
          <span class="castep-mc-pill">${_esc(m.ensemble || "NVT")} • T<sub>0</sub> = ${Number.isFinite(a.targetTempK) ? a.targetTempK.toFixed(0) : "—"} K</span>
        </div>
        <div class="castep-mc-hero">
          <div class="castep-mc-hero-tile">
            <span class="castep-mc-hero-lbl">Production ⟨T⟩</span>
            <span class="castep-mc-hero-val" style="color:#1d4ed8;">${fmtVal(sp.temp.mean, 1, " K")}</span>
          </div>
          <div class="castep-mc-hero-tile">
            <span class="castep-mc-hero-lbl">Fluctuation σ(T) / σ<sub>th</sub></span>
            <span class="castep-mc-hero-val">${fmtVal(sp.temp.std, 1)}<span class="castep-mc-sub">/ ${fmtVal(a.theoryTempStdK, 1, " K")}</span></span>
          </div>
        </div>
        <div class="castep-mc-rows">
          <div class="castep-mc-row"><span class="castep-mc-lbl">Min / Max T</span><span class="castep-mc-val">${fmtVal(sp.temp.min, 0)} / ${fmtVal(sp.temp.max, 0, " K")}</span></div>
          <div class="castep-mc-row"><span class="castep-mc-lbl">Temp. Drift</span><span class="castep-mc-val">${tDriftTxt}</span></div>
          <div class="castep-mc-row"><span class="castep-mc-lbl">Thermostat</span><span class="castep-mc-val">${_esc((m.thermostat || "—").replace(/ chain thermostat| thermostat/i, ""))}${m.thermostatChain ? ` (${m.thermostatChain})` : ""}</span></div>
          <div class="castep-mc-row"><span class="castep-mc-lbl">Ionic τ / DOF</span><span class="castep-mc-val">${m.ionicTimePs ? `${m.ionicTimePs} ps` : "—"} • ${a.nDof}</span></div>
        </div>
      </div>

      <div class="castep-mc-card" style="--mc-accent:#059669;">
        <div class="castep-mc-hd">
          <div class="castep-mc-title"><span class="castep-mc-dot"></span>Energy &amp; Conservation</div>
          <span class="castep-mc-pill">${m.xlbomd ? "XL-BOMD" : _esc(m.ensemble || "MD")} • ${_esc(a.conservationLabel)}</span>
        </div>
        <div class="castep-mc-hero">
          <div class="castep-mc-hero-tile">
            <span class="castep-mc-hero-lbl">Production ⟨E<sub>pot</sub>⟩</span>
            <span class="castep-mc-hero-val" style="color:#047857;">${fmtVal(epMeanProd, 4, " eV")}</span>
          </div>
          <div class="castep-mc-hero-tile">
            <span class="castep-mc-hero-lbl">Conserved H<sub>const</sub> Drift</span>
            <span class="castep-mc-hero-val" style="color:${Math.abs(a.hamDriftMeVAtomPs || 0) < 1.5 ? "#047857" : "#b45309"};">${hamDriftTxt}</span>
          </div>
        </div>
        <div class="castep-mc-rows">
          <div class="castep-mc-row"><span class="castep-mc-lbl">σ(E<sub>pot</sub>)</span><span class="castep-mc-val">${fmtVal(epSigMeVAt, 2, " meV/at")}</span></div>
          <div class="castep-mc-row"><span class="castep-mc-lbl">Mean ⟨E<sub>kin</sub>⟩</span><span class="castep-mc-val">${fmtVal(sp.eKin.mean, 4, " eV")}</span></div>
          <div class="castep-mc-row"><span class="castep-mc-lbl">Heat Cap. C<sub>V</sub></span><span class="castep-mc-val">${fmtVal(a.cvTotKbAtom, 2)} k<sub>B</sub>/at</span></div>
          <div class="castep-mc-row"><span class="castep-mc-lbl">Full-Run ΔH</span><span class="castep-mc-val">${Number.isFinite(sf.eHam.delta) ? `${sf.eHam.delta >= 0 ? "+" : ""}${(sf.eHam.delta * 1000).toFixed(2)} meV` : "—"}</span></div>
        </div>
      </div>

      <div class="castep-mc-card" style="--mc-accent:#d97706;">
        <div class="castep-mc-hd">
          <div class="castep-mc-title"><span class="castep-mc-dot"></span>Thermal Stability &amp; Structure</div>
          <span class="castep-mc-pill" style="background:${toneBg}; color:${toneColor}; border-color:${toneBd};">${_esc(a.stabilityLabel)}</span>
        </div>
        <div class="castep-mc-hero">
          <div class="castep-mc-hero-tile">
            <span class="castep-mc-hero-lbl">Lindemann Index δ<sub>L</sub></span>
            <span class="castep-mc-hero-val" style="color:${toneColor};">${str ? str.lindemannGlobal.toFixed(4) : "—"}</span>
          </div>
          <div class="castep-mc-hero-tile">
            <span class="castep-mc-hero-lbl">Mean / Max RMSD</span>
            <span class="castep-mc-hero-val">${str ? `${str.meanRmsdA.toFixed(3)} / ${str.maxRmsdA.toFixed(3)} Å` : "—"}</span>
          </div>
        </div>
        <div class="castep-mc-rows">
          <div class="castep-mc-row"><span class="castep-mc-lbl">Primary Bond</span><span class="castep-mc-val">${primBond ? `${_esc(primBond.label)} ${primBond.mean.toFixed(3)} Å` : "—"}</span></div>
          <div class="castep-mc-row"><span class="castep-mc-lbl">${secBond ? "Secondary Bond" : "Max Strain"}</span><span class="castep-mc-val">${secBond ? `${_esc(secBond.label)} ${secBond.mean.toFixed(3)} Å` : (str && primBond ? `${str.maxBondStrainPct.toFixed(2)}%` : "—")}</span></div>
          <div class="castep-mc-row"><span class="castep-mc-lbl">VDOS Peak ω</span><span class="castep-mc-val">${str?.vdos ? `${str.vdos.peakCm1.toFixed(0)} cm⁻¹` : "—"}</span></div>
          <div class="castep-mc-row"><span class="castep-mc-lbl">COM Drift / Strain</span><span class="castep-mc-val">${str ? `${str.comDriftA.toFixed(2)} Å • ${str.maxBondStrainPct.toFixed(1)}%` : "—"}</span></div>
        </div>
      </div>

      <div class="castep-mc-card" style="--mc-accent:#7c3aed;">
        <div class="castep-mc-hd">
          <div class="castep-mc-title"><span class="castep-mc-dot"></span>MD Run &amp; Convergence</div>
          <span class="castep-mc-pill">${_esc(m.formula || `${nAt} at`)} • ${a.nSteps} frames</span>
        </div>
        <div class="castep-mc-hero">
          <div class="castep-mc-hero-tile">
            <span class="castep-mc-hero-lbl">Total Time / Timestep</span>
            <span class="castep-mc-hero-val" style="color:#6d28d9;">${a.totalTimePs.toFixed(2)} ps<span class="castep-mc-sub">(${(a.dtPs * 1000).toFixed(1)} fs)</span></span>
          </div>
          <div class="castep-mc-hero-tile">
            <span class="castep-mc-hero-lbl">Production Window</span>
            <span class="castep-mc-hero-val">${a.tEqPs.toFixed(2)}–${a.totalTimePs.toFixed(2)} ps<span class="castep-mc-sub">(${a.prodCount})</span></span>
          </div>
        </div>
        <div class="castep-mc-rows">
          <div class="castep-mc-row"><span class="castep-mc-lbl">RMS / Max |F|</span><span class="castep-mc-val">${fmtVal(sp.rmsF.mean, 3)} / ${fmtVal(sp.maxF.max, 2, " eV/Å")}</span></div>
          <div class="castep-mc-row"><span class="castep-mc-lbl">XC / Cutoff</span><span class="castep-mc-val" title="${_esc(m.xcFunctional || "DFT")}">${_esc(shortXcName(m.xcFunctional))}${m.cutoffEv ? ` • ${m.cutoffEv} eV` : ""}</span></div>
          <div class="castep-mc-row"><span class="castep-mc-lbl">SCF / Wall</span><span class="castep-mc-val">${Number.isFinite(a.meanScfCycles) ? `${a.meanScfCycles.toFixed(1)} cyc` : "—"} • ${Number.isFinite(m.totalTimeSec) ? `${(m.totalTimeSec / 60).toFixed(1)} m` : "—"}</span></div>
          <div class="castep-mc-row"><span class="castep-mc-lbl">Sources</span><span class="castep-mc-val" title="${_esc((m.loadedSources || []).join(", "))}">${(m.loadedSources || []).length} file(s)</span></div>
        </div>
      </div>
    `;
  }

  function renderCastepAimdTables(a) {
    // 1) Thermodynamic & Conservation Diagnostics Table
    const thermoBody = document.getElementById("castep-aimd-thermo-tbody");
    if (thermoBody) {
      if (!a) {
        thermoBody.innerHTML = `<tr><td colspan="6" style="text-align:center; color:#64748b;">Load AIMD files or click MoSSe 300 K Demo to view thermodynamic diagnostics.</td></tr>`;
      } else {
        const sp = a.stats.prod, sf = a.stats.full, nAt = a.nAtoms;
        const rows = [];
        const addRow = (nameHtml, fullS, prodS, dec, unit, driftTxt, noteHtml) => {
          if (!fullS || !fullS.n) return;
          rows.push(`
            <tr>
              <td><strong>${nameHtml}</strong></td>
              <td>${fullS.mean.toFixed(dec)} ± ${fullS.std.toFixed(dec)} ${unit}</td>
              <td><strong>${prodS.mean.toFixed(dec)} ± ${prodS.std.toFixed(dec)}</strong> ${unit}</td>
              <td>${prodS.min.toFixed(dec)} / ${prodS.max.toFixed(dec)} ${unit}</td>
              <td>${_esc(driftTxt)}</td>
              <td>${noteHtml}</td>
            </tr>
          `);
        };
        addRow("Potential Energy E<sub>pot</sub>", sf.ePot, sp.ePot, 5, "eV",
          Number.isFinite(a.epotDriftMeVAtomPs) ? `${a.epotDriftMeVAtomPs >= 0 ? "+" : ""}${a.epotDriftMeVAtomPs.toFixed(3)} meV/at·ps` : "—",
          `σ = ${((sp.ePot.std || 0) * 1000 / nAt).toFixed(2)} meV/atom; SEM = ${((sp.ePot.sem || 0) * 1000 / nAt).toFixed(2)} meV/atom`);
        addRow("Kinetic Energy E<sub>kin</sub>", sf.eKin, sp.eKin, 5, "eV",
          Number.isFinite(sp.eKin.slopePerPs) ? `${(sp.eKin.slopePerPs * 1000 / nAt).toFixed(3)} meV/at·ps` : "—",
          `Equipartition check: ${a.nDof} active DOF (${(2 * sp.eKin.mean / (KB_EV_PER_K * Math.max(1, sp.temp.mean))).toFixed(2)} exact)`);
        addRow("Total Energy E<sub>tot</sub>", sf.eTot, sp.eTot, 5, "eV",
          Number.isFinite(a.etotDriftMeVAtomPs) ? `${a.etotDriftMeVAtomPs >= 0 ? "+" : ""}${a.etotDriftMeVAtomPs.toFixed(3)} meV/at·ps` : "—",
          Number.isFinite(a.cvTotKbAtom) ? `NVT C<sub>V</sub> = ${a.cvTotKbAtom.toFixed(2)} k<sub>B</sub>/atom (${a.cvTotJmolK.toFixed(1)} J/mol·K)` : "E<sub>pot</sub> + E<sub>kin</sub>");
        addRow("Conserved Hamiltonian H<sub>const</sub>", sf.eHam, sp.eHam, 5, "eV",
          Number.isFinite(a.hamDriftMeVAtomPs) ? `${a.hamDriftMeVAtomPs >= 0 ? "+" : ""}${a.hamDriftMeVAtomPs.toFixed(3)} meV/at·ps` : "—",
          `${_esc(a.conservationLabel)} (full-run ΔH = ${((sf.eHam.delta || 0) * 1000).toFixed(2)} meV)`);
        addRow("Ionic Temperature T", sf.temp, sp.temp, 2, "K",
          Number.isFinite(sp.temp.slopePerPs) ? `${sp.temp.slopePerPs >= 0 ? "+" : ""}${sp.temp.slopePerPs.toFixed(2)} K/ps` : "—",
          `Target ${a.targetTempK.toFixed(0)} K • Canonical σ<sub>th</sub> = ${a.theoryTempStdK.toFixed(1)} K (χ² with ${a.nDof} DOF)`);
        if (a.flags.hasForces) {
          addRow("Max Atomic Force |F|<sub>max</sub>", sf.maxF, sp.maxF, 4, "eV/Å",
            Number.isFinite(sp.maxF.slopePerPs) ? `${sp.maxF.slopePerPs.toFixed(4)} eV/(Å·ps)` : "—",
            `Production RMS |F| = ${(sp.rmsF.mean || 0).toFixed(4)} ± ${(sp.rmsF.std || 0).toFixed(4)} eV/Å`);
        }
        if (a.flags.hasPress) {
          addRow("Pressure P", sf.press, sp.press, 3, "GPa",
            `${sp.press.slopePerPs.toFixed(3)} GPa/ps`, "Instantaneous virial stress trace");
        }
        if (a.flags.hasVol) {
          addRow("Cell Volume V", sf.vol, sp.vol, 3, "Å³",
            `${sp.vol.slopePerPs.toFixed(3)} Å³/ps`, `Fluctuation ΔV/V = ${((sp.vol.std / Math.max(1e-6, sp.vol.mean)) * 100).toFixed(2)}%`);
        }
        const diag = a.structural?.diagnostics;
        if (diag) {
          const peaksTxt = diag.dominantPeaksCm1.length ? `${diag.dominantPeaksCm1.join(", ")} cm⁻¹` : "—";
          rows.push(`
            <tr style="background:#f8fafc;">
              <td><strong>MSD / VACF / VDOS Verification</strong></td>
              <td>Prod: ${diag.prodDurationPs.toFixed(3)} ps (Δt = ${diag.dtFs.toFixed(2)} fs)</td>
              <td><strong>τ<sub>max</sub> = ${diag.tauMaxVacfPs.toFixed(3)} ps</strong> (Δν̃ ≈ ${Number.isFinite(diag.spectralResCm1) ? diag.spectralResCm1.toFixed(1) : "—"} cm⁻¹)</td>
              <td>max|v<sub>COM</sub>| = ${diag.maxResidualVcom.toExponential(1)} Å/ps · g(0) = ${Number.isFinite(diag.vdosZeroNorm) ? diag.vdosZeroNorm.toFixed(4) : "—"}</td>
              <td>Total MSD plateau: ${diag.msdPlateauTotal.toFixed(4)} Å²</td>
              <td>Dominant VDOS peaks: <strong>${_esc(peaksTxt)}</strong> (${diag.zeroPadFactor}× zero-pad, ${diag.windowType === "gaussian" ? "Gaussian σ=0.45τ" : "half-Hann"})</td>
            </tr>
          `);
        }
        thermoBody.innerHTML = rows.join("");
      }
    }

    // 2) Per-Species Structural & Dynamical Summary Table
    const spBody = document.getElementById("castep-aimd-species-tbody");
    const spWrap = document.getElementById("castep-aimd-species-section");
    if (spBody) {
      const spList = a?.structural?.speciesSummary || [];
      if (spWrap) spWrap.style.display = spList.length ? "" : "none";
      spBody.innerHTML = spList.map(r => {
        const bondTxt = Number.isFinite(r.primaryBondMean)
          ? `${_esc(r.primaryBondLabel)}: ${r.primaryBondMean.toFixed(4)} ± ${r.primaryBondStd.toFixed(4)} Å` : "—";
        const stabTxt = r.lindemann < 0.10 ? "Solid / Crystalline" : (r.lindemann < 0.15 ? "Softening / Premelting" : "Disordered / Mobile");
        return `
          <tr>
            <td><strong>${_esc(r.species)}</strong></td>
            <td>${r.count}</td>
            <td>${r.massAmu.toFixed(3)}</td>
            <td>${r.meanRmsdA.toFixed(4)}</td>
            <td>${r.maxRmsdA.toFixed(4)}</td>
            <td><strong>${Number.isFinite(r.msdPlateauA2) ? r.msdPlateauA2.toFixed(4) : "—"}</strong></td>
            <td><strong>${r.lindemann.toFixed(4)}</strong> (${stabTxt})</td>
            <td>${Number.isFinite(r.meanForceEvA) ? r.meanForceEvA.toFixed(4) : "—"}</td>
            <td>${bondTxt}</td>
          </tr>
        `;
      }).join("");
    }

    // 3) Trajectory Step Log Preview Table
    const stepBody = document.getElementById("castep-aimd-steps-tbody");
    if (stepBody) {
      if (!a || !a.frames.length) {
        stepBody.innerHTML = `<tr><td colspan="9" style="text-align:center; color:#64748b;">No trajectory steps loaded.</td></tr>`;
      } else {
        const list = AIMD_STATE.stepTableFilter === "prod" ? a.frames.slice(a.prodStart) : a.frames;
        const limit = AIMD_STATE.stepTableLimit || 120;
        const stride = list.length > limit ? Math.ceil(list.length / limit) : 1;
        const rows = [];
        for (let i = 0; i < list.length; i += stride) {
          const f = list[i];
          const isEq = f.step < a.prodStart;
          rows.push(`
            <tr${isEq ? ' style="background:#fffbeb;"' : ""}>
              <td>${f.step}${isEq ? ' <span class="badge" style="font-size:9px; padding:1px 4px; background:#fef3c7; color:#92400e;">Eq</span>' : ""}</td>
              <td>${Number.isFinite(f.timePs) ? f.timePs.toFixed(3) : "—"}</td>
              <td>${Number.isFinite(f.ePotEv) ? f.ePotEv.toFixed(6) : "—"}</td>
              <td>${Number.isFinite(f.eKinEv) ? f.eKinEv.toFixed(6) : "—"}</td>
              <td>${Number.isFinite(f.eTotEv) ? f.eTotEv.toFixed(6) : "—"}</td>
              <td>${Number.isFinite(f.eHamiltEv) ? f.eHamiltEv.toFixed(6) : "—"}</td>
              <td><strong>${Number.isFinite(f.tempK) ? f.tempK.toFixed(2) : "—"}</strong></td>
              <td>${Number.isFinite(f.maxForceEvA) ? f.maxForceEvA.toFixed(4) : "—"}</td>
              <td>${f.scfCycles || "—"}</td>
            </tr>
          `);
        }
        if (stride > 1) {
          rows.push(`<tr><td colspan="9" style="text-align:center; font-size:11px; color:#64748b;">Showing every ${stride} steps (${rows.length} of ${list.length} frames). Use Copy Trajectory TSV to export all ${a.frames.length} steps.</td></tr>`);
        }
        stepBody.innerHTML = rows.join("");
      }
    }
  }

  // ==========================================================================
  // 7. MAIN PANE RENDERER, UI CONTROLS, FILE UPLOAD & EXPORT ACTIONS
  // ==========================================================================

  function syncAimdControlsUI(analysis) {
    const viewSel = document.querySelectorAll("#castep-aimd-view-bar .castep-aimd-view-btn");
    viewSel.forEach(b => b.classList.toggle("active", b.dataset.view === AIMD_STATE.activeView));

    const eqInput = document.getElementById("castep-aimd-teq");
    if (eqInput && analysis) {
      if (AIMD_STATE.tEqAutoSetForKey !== analysis.dataset.key) {
        AIMD_STATE.tEqAutoSetForKey = analysis.dataset.key;
        const autoEq = Math.round(analysis.totalTimePs * 0.10 * 100) / 100;
        AIMD_STATE.tEqPs = autoEq;
      }
      eqInput.value = AIMD_STATE.tEqPs.toFixed(2);
      eqInput.max = (analysis.totalTimePs * 0.85).toFixed(2);
    }

    const eModeEl = document.getElementById("castep-aimd-emode");
    if (eModeEl) eModeEl.value = AIMD_STATE.energyMode;

    const maEl = document.getElementById("castep-aimd-ma");
    if (maEl) maEl.value = String(AIMD_STATE.maWindow);

    const comEl = document.getElementById("castep-aimd-com");
    if (comEl) comEl.checked = AIMD_STATE.removeCom;

    const vdosPill = document.getElementById("castep-aimd-vdos-unit-wrap");
    if (vdosPill) vdosPill.style.display = AIMD_STATE.activeView === "dynamics" ? "inline-flex" : "none";
    const vdosWmaxEl = document.getElementById("castep-aimd-vdos-wmax");
    if (vdosWmaxEl) vdosWmaxEl.value = String(AIMD_STATE.wavenumberMax || 1200);

    const lagPill = document.getElementById("castep-aimd-lag-wrap");
    if (lagPill) lagPill.style.display = (AIMD_STATE.activeView === "structure" || AIMD_STATE.activeView === "dynamics") ? "inline-flex" : "none";
    const lagEl = document.getElementById("castep-aimd-maxlag");
    if (lagEl) lagEl.value = String(AIMD_STATE.maxLagFrac || 0.35);

    const eModeWrap = document.getElementById("castep-aimd-emode-wrap");
    if (eModeWrap) eModeWrap.style.display = AIMD_STATE.activeView === "overview" ? "inline-flex" : "none";

    const maInline = document.getElementById("castep-aimd-ma-inline");
    if (maInline) maInline.style.display = AIMD_STATE.activeView === "dynamics" ? "none" : "inline-flex";

    const statusBadge = document.getElementById("castep-aimd-source-pill");
    if (statusBadge) {
      if (analysis) {
        statusBadge.textContent = `${analysis.meta.formula || analysis.meta.seed} • ${analysis.nSteps} steps • ${analysis.totalTimePs.toFixed(2)} ps`;
        statusBadge.style.display = "inline-flex";
      } else {
        statusBadge.style.display = "none";
      }
    }
  }

  function renderCastepAimdPane() {
    const ds = getActiveAimdDataset();
    if (!ds) {
      AIMD_STATE.lastAnalysis = null;
      syncAimdControlsUI(null);
      renderCastepAimdKpiCards(null);
      renderCastepAimdCanvas(null);
      renderCastepAimdTables(null);
      return;
    }

    // Auto-initialize sensible equilibration cut (10% of run) when switching to a brand new dataset
    if (AIMD_STATE.tEqAutoSetForKey !== ds.key) {
      const t0 = ds.frames[0]?.timePs || 0;
      const tEnd = ds.frames[ds.frames.length - 1]?.timePs || 0;
      AIMD_STATE.tEqPs = Math.round(Math.max(0, tEnd - t0) * 0.10 * 100) / 100;
      AIMD_STATE.tEqAutoSetForKey = ds.key;
    }

    const analysis = computeCastepAimdAnalysis(ds, {
      tEqPs: AIMD_STATE.tEqPs,
      maWindow: AIMD_STATE.maWindow,
      removeCom: AIMD_STATE.removeCom,
      maxLagFrac: AIMD_STATE.maxLagFrac,
      maxLagPs: AIMD_STATE.maxLagPs,
      wavenumberMax: AIMD_STATE.wavenumberMax,
      vdosWindow: AIMD_STATE.vdosWindow
    });
    AIMD_STATE.lastAnalysis = analysis;

    syncAimdControlsUI(analysis);
    renderCastepAimdKpiCards(analysis);
    renderCastepAimdCanvas(analysis);
    renderCastepAimdTables(analysis);
  }
  window.renderCastepAimdPane = renderCastepAimdPane;

  window.setCastepAimdView = function (view) {
    AIMD_STATE.activeView = view || "overview";
    renderCastepAimdPane();
  };

  window.setCastepAimdTeq = function (valPs) {
    const n = parseFloat(valPs);
    if (Number.isFinite(n) && n >= 0) AIMD_STATE.tEqPs = n;
    renderCastepAimdPane();
  };

  window.setCastepAimdTeqFrac = function (frac) {
    const a = AIMD_STATE.lastAnalysis;
    if (!a) return;
    AIMD_STATE.tEqPs = Math.round(a.totalTimePs * frac * 100) / 100;
    renderCastepAimdPane();
  };

  window.updateCastepAimdOptionsFromUI = function () {
    const eqEl = document.getElementById("castep-aimd-teq");
    const emEl = document.getElementById("castep-aimd-emode");
    const maEl = document.getElementById("castep-aimd-ma");
    const comEl = document.getElementById("castep-aimd-com");
    const vuEl = document.getElementById("castep-aimd-vdos-unit");
    const wmaxEl = document.getElementById("castep-aimd-vdos-wmax");
    const lagEl = document.getElementById("castep-aimd-maxlag");
    if (eqEl && Number.isFinite(parseFloat(eqEl.value))) AIMD_STATE.tEqPs = Math.max(0, parseFloat(eqEl.value));
    if (emEl) AIMD_STATE.energyMode = emEl.value;
    if (maEl && Number.isFinite(parseInt(maEl.value, 10))) AIMD_STATE.maWindow = Math.max(3, parseInt(maEl.value, 10));
    if (comEl) AIMD_STATE.removeCom = !!comEl.checked;
    if (vuEl) AIMD_STATE.vdosUnit = vuEl.value;
    if (wmaxEl && Number.isFinite(parseFloat(wmaxEl.value))) AIMD_STATE.wavenumberMax = parseFloat(wmaxEl.value);
    if (lagEl && Number.isFinite(parseFloat(lagEl.value))) {
      AIMD_STATE.maxLagFrac = parseFloat(lagEl.value);
      AIMD_STATE.maxLagPs = null;
    }
    renderCastepAimdPane();
  };

  window.setCastepAimdStepFilter = function (f) {
    AIMD_STATE.stepTableFilter = f || "all";
    renderCastepAimdTables(AIMD_STATE.lastAnalysis);
  };

  window.loadCastepAimdDemo = function () {
    AIMD_STATE.standaloneData = generateMoSSeAimdDemo();
    AIMD_STATE._preferStandalone = true;
    AIMD_STATE.tEqAutoSetForKey = "";
    renderCastepAimdPane();
    if (typeof window.showToast === "function") {
      window.showToast("✨ Loaded Janus MoSSe 300 K NVT AIMD benchmark (501 steps, 5.0 ps).", "success");
    }
  };

  // Direct file upload inside the AIMD pane (supports multi-file selection: .castep, .md, .xcd, .param, .cell)
  window.handleCastepAimdFilesUpload = async function (event) {
    const files = Array.from(event?.target?.files || []);
    if (!files.length) return;
    await ingestCastepAimdFiles(files);
    if (event?.target) event.target.value = "";
  };

  async function ingestCastepAimdFiles(files) {
    const sources = { xcds: [], seed: "" };
    for (const f of files) {
      const low = f.name.toLowerCase();
      if (low.endsWith(".castep") && !low.endsWith("_optics.castep") && !low.endsWith("_bandstr.castep") && !low.endsWith("_dos.castep")) {
        sources.castepText = await f.text();
        sources.castepFile = f.name;
        sources.seed = f.name.replace(/\.castep$/i, "");
      } else if (low.endsWith(".md")) {
        sources.mdText = await f.text();
        sources.mdFile = f.name;
        if (!sources.seed) sources.seed = f.name.replace(/\.md$/i, "");
      } else if (low.endsWith(".xcd")) {
        const txt = await f.text();
        sources.xcds.push({ text: txt, filename: f.name });
        if (!sources.seed) sources.seed = f.name.replace(/(_constant|_temperature|_energy|_energies|_pressure|_volume)?\.xcd$/i, "");
      } else if (low.endsWith(".param")) {
        sources.paramText = await f.text();
        sources.paramFile = f.name;
      } else if (low.endsWith(".cell")) {
        sources.cellText = await f.text();
        sources.cellFile = f.name;
      }
    }
    const merged = mergeCastepAimdSources(sources);
    if (!merged) {
      if (typeof window.showToast === "function") {
        window.showToast("No CASTEP AIMD data found in the selected files (*.castep, *.md, *_Constant.xcd, *_Temperature.xcd).", "warning");
      }
      return null;
    }
    AIMD_STATE.standaloneData = merged;
    AIMD_STATE._preferStandalone = true;
    AIMD_STATE.tEqAutoSetForKey = "";
    renderCastepAimdPane();
    if (typeof window.showToast === "function") {
      window.showToast(`🔥 Loaded AIMD trajectory (${merged.meta.formula || merged.meta.seed}): ${merged.frames.length} steps from ${merged.meta.loadedSources.length} file(s).`, "success");
    }
    return merged;
  }
  window.ingestCastepAimdFiles = ingestCastepAimdFiles;

  // Active-view-only TSV data builder (used by toolbar Copy Data & CASTEP_PLOT_CTX_SPECS)
  function buildCastepAimdClipboardTable(subPart = "active") {
    const a = AIMD_STATE.lastAnalysis;
    if (!a || !a.frames.length) return null;
    const canvas = document.getElementById("castep-aimd-main-canvas");

    // If a specific sub-panel key matches a currently rendered sub-panel, copy ONLY that sub-panel!
    if (canvas && Array.isArray(canvas._subPanelRects)) {
      const hit = canvas._subPanelRects.find(r => r.key === subPart);
      if (hit && typeof hit.buildExactTable === "function") return hit.buildExactTable();
    }

    const view = AIMD_STATE.activeView || "overview";
    const t = a.times;
    const ar = a.arrays;
    const str = a.structural;

    if (subPart === "full" || subPart === "trajectory") {
      return {
        title: "Full AIMD Trajectory Log",
        headers: ["Step", "Time (ps)", "E_pot (eV)", "E_kin (eV)", "E_tot (eV)", "H_const (eV)", "Temperature (K)", "Max_|F| (eV/A)", "RMS_|F| (eV/A)", "SCF_Cycles"],
        rows: a.frames.map(f => [f.step, f.timePs, f.ePotEv, f.eKinEv, f.eTotEv, f.eHamiltEv, f.tempK, f.maxForceEvA, f.rmsForceEvA, f.scfCycles])
      };
    }

    if (view === "overview") {
      return {
        title: "AIMD Overview (Energy, Hamiltonian & Temperature)",
        headers: ["Time (ps)", "E_pot (eV)", "E_tot (eV)", "H_const (eV)", "Temperature (K)", `T_MA_${a.maWin} (K)`],
        rows: t.map((ti, i) => [ti, ar.ePot[i], ar.eTot[i], ar.eHam[i], ar.temp[i], a.ma.temp[i]])
      };
    }
    if (view === "conservation") {
      const epM = a.stats.prod.ePot.mean || 0, ekM = a.stats.prod.eKin.mean || 0;
      return {
        title: "AIMD Kinetic-Potential Energy Fluctuations",
        headers: ["Time (ps)", "dE_pot (meV/atom)", "dE_kin (meV/atom)", "dE_tot (meV/atom)"],
        rows: t.map((ti, i) => [ti, ((ar.ePot[i] - epM) * 1000) / a.nAtoms, ((ar.eKin[i] - ekM) * 1000) / a.nAtoms, ((ar.eTot[i] - epM - ekM) * 1000) / a.nAtoms])
      };
    }
    if (view === "structure" && str) {
      return {
        title: "AIMD Structural Dynamics (RMSD & Bond Lengths)",
        headers: ["Time (ps)", "RMSD_Total (A)", ...str.speciesOrder.map(sp => `RMSD_${sp} (A)`), ...str.bondSeries.map(b => `d_${b.label} (A)`)],
        rows: str.rmsdTimes.map((ti, i) => [ti, str.rmsdTotal[i], ...str.speciesOrder.map(sp => str.rmsdBySpecies[sp][i]), ...str.bondSeries.map(b => b.values[i])])
      };
    }
    if (view === "dynamics") {
      if (str?.vdos) {
        return {
          title: "AIMD Vibrational DOS (VDOS)",
          headers: ["Wavenumber (cm^-1)", "Frequency (THz)", "VDOS_Total", ...str.vdos.partials.map(p => `VDOS_${p.label}`)],
          rows: str.vdos.freqCm1.map((cm, i) => [cm, str.vdos.freqThz[i], str.vdos.total[i], ...str.vdos.partials.map(p => p.values[i])])
        };
      }
      return {
        title: "AIMD Atomic Forces vs. Time",
        headers: ["Time (ps)", "Max_|F| (eV/A)", "RMS_|F| (eV/A)"],
        rows: t.map((ti, i) => [ti, ar.maxF[i], ar.rmsF[i]])
      };
    }
    return null;
  }
  window.buildCastepAimdClipboardTable = buildCastepAimdClipboardTable;

  window.copyCastepAimdData = async function (subPart = "active") {
    const tbl = buildCastepAimdClipboardTable(subPart);
    if (!tbl || !tbl.rows || !tbl.rows.length) {
      if (typeof window.showToast === "function") window.showToast("No AIMD data available to copy.", "warning");
      return false;
    }
    const fmt = v => (typeof v === "number" ? (Number.isFinite(v) ? String(v) : "") : String(v == null ? "" : v));
    const tsv = typeof window.buildTsvString === "function"
      ? window.buildTsvString(tbl.headers, tbl.rows)
      : [tbl.headers.join("\t"), ...tbl.rows.map(r => r.map(fmt).join("\t"))].join("\n");
    window._lastCopiedPlotDataInfo = {
      canvasId: "castep-aimd-main-canvas", plotKey: "aimd", subPart,
      title: tbl.title, rows: tbl.rows.length, cols: tbl.headers.length,
      chars: tsv.length, headers: tbl.headers, preview: tsv.slice(0, 360)
    };
    const ok = typeof window.copyTextToClipboardSafe === "function"
      ? await window.copyTextToClipboardSafe(tsv)
      : (await navigator.clipboard.writeText(tsv).then(() => true).catch(() => false));
    if (typeof window.showToast === "function") {
      window.showToast(ok ? `📋 Copied ${tbl.title}: ${tbl.rows.length} rows × ${tbl.headers.length} cols (TSV).` : "Clipboard copy blocked.", ok ? "success" : "warning");
    }
    return ok;
  };

  window.exportCastepAimdCsv = function (subPart = "full") {
    const tbl = buildCastepAimdClipboardTable(subPart);
    if (!tbl || !tbl.rows || !tbl.rows.length) return;
    const csv = [tbl.headers.join(","), ...tbl.rows.map(r => r.map(v => (typeof v === "number" && !Number.isFinite(v)) ? "" : String(v ?? "")).join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${(AIMD_STATE.lastAnalysis?.meta?.seed || "CASTEP_AIMD")}_${subPart}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  // Register right-click context menu on #castep-aimd-main-canvas once DOM is ready
  function ensureAimdContextMenuRegistered() {
    if (window.CASTEP_PLOT_CTX_SPECS && !window.CASTEP_PLOT_CTX_SPECS["castep-aimd-main-canvas"]) {
      window.CASTEP_PLOT_CTX_SPECS["castep-aimd-main-canvas"] = {
        label: "CASTEP AIMD Trajectory Analysis",
        pngName: "CASTEP_AIMD_Analysis.png",
        fullDataItem: { label: "📊 Copy Active AIMD View Data (TSV)", plotKey: "aimd", subPart: "active" },
        dataItems: [
          { label: "🔥 Copy Full AIMD Trajectory Table (TSV)", plotKey: "aimd", subPart: "full" }
        ]
      };
    }
    const el = document.getElementById("castep-aimd-main-canvas");
    if (el && !el._plotCtxBound && typeof window.showCastepPlotContextMenu === "function") {
      el._plotCtxBound = true;
      el.addEventListener("contextmenu", (ev) => {
        ev.preventDefault();
        window.showCastepPlotContextMenu("castep-aimd-main-canvas", ev.clientX, ev.clientY);
      });
    }
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", ensureAimdContextMenuRegistered);
  } else {
    setTimeout(ensureAimdContextMenuRegistered, 50);
  }
  window.ensureAimdContextMenuRegistered = ensureAimdContextMenuRegistered;
})();
