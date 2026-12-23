// ============================================================================
// CastAn — CASTEP Phonon & Lattice Dynamics Analysis Suite (v260)
// Parses *_PhonDisp.phonon, *_PhonDOS.phonon, *.phonon, *_PhonDisp.castep,
// *_PhonDOS.castep, *.param, *.cell, and optional Phonon *.xcd files.
// Computes closed-path Dispersion (with exact q->0 LO-TO matching), BZ-weighted
// Total & Species/Cartesian PDOS, exact Harmonic Thermodynamics (ZPE, E, F, S,
// Cv, Debye Theta_D(T)), Group & Sound Velocities, IR/Raman spectra, Born Z*,
// and Debye-Waller ADPs — 100% synchronized with CastAn plots & typography.
// ============================================================================

(function () {
  "use strict";

  const CM1_TO_THZ = 1 / 33.3564095198;
  const CM1_TO_MEV = 0.1239841984332;
  const CM1_TO_EV = 1.239841984332e-4;
  const KB_EV_PER_K = 8.617333262145e-5;
  const EV_TO_KJ_MOL = 96.48533212;
  const R_GAS_J_MOL_K = 8.31446261815;
  const EV_PER_K_TO_J_MOL_K = 96485.33212; // N_A * e

  const PHON_PALETTE = [
    "#1d4ed8", // Royal blue
    "#dc2626", // Crimson
    "#059669", // Emerald
    "#d97706", // Amber
    "#7c3aed", // Violet
    "#0f766e", // Teal
    "#be185d", // Rose
    "#334155"  // Slate
  ];

  const PHON_STATE = {
    standaloneData: null,
    _preferStandalone: false,
    lastAnalysis: null,
    activeView: "dispersion", // "dispersion" | "thermo" | "velocity" | "ir_modes"
    freqUnit: "cm1",          // "cm1" | "thz" | "mev"
    colorMode: "ac_opt",      // "ac_opt" | "species" | "polar"
    pdosMode: "species",      // "species" | "polar" (in-plane xy vs out-of-plane z)
    vgPathMode: "split",      // "split" | "full" | "seg_0" | "seg_1" | ...
    vgBranchScope: "acoustic",// "acoustic" | "all" (branches shown on k-path panels a/b)
    vgUnit: "ms",             // "ms" | "kms"
    vgFreqSource: "bz",       // "bz" (Full BZ Hellmann-Feynman + Path) | "path" (k-path only)
    sigmaCm1: 8.0,            // Gaussian DOS smearing (cm^-1)
    irFwhmCm1: 8.0,           // Lorentzian IR FWHM (cm^-1)
    tMaxK: 1000,              // Thermodynamics temperature max (K)
    tRefK: 298                // Reference temperature for KPIs (K)
  };
  window.CASTEP_PHONON_STATE = PHON_STATE;

  const VG_FAMILY_STYLE = {
    LA: { color: "#f97316", label: "LA" },
    TA: { color: "#15803d", label: "TA" },
    ZA: { color: "#7f1d1d", label: "ZA" },
    ZO: { color: "#1e3a8a", label: "ZO" },
    LO: { color: "#d946ef", label: "LO" },
    TO: { color: "#0f766e", label: "TO" }
  };
  const VG_FAMILY_ORDER = ["LA", "TA", "ZA", "ZO", "LO", "TO"];
  const CM1_PER_AINV_TO_MS = 2 * Math.PI * 2.99792458; // 18.836515673 m/s per (cm^-1 / A^-1)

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

  function shortXcName(xc) {
    const s = String(xc || "").trim();
    if (!s) return "DFT";
    if (/perdew\s+burke\s+ernzerhof/i.test(s)) return /sol/i.test(s) ? "PBEsol" : "PBE";
    if (/perdew\s+wang/i.test(s)) return "PW91";
    if (/local\s+density/i.test(s)) return "LDA";
    if (/hse0?6/i.test(s)) return "HSE06";
    if (/r2scan|scan/i.test(s)) return "SCAN";
    return s.length > 10 ? s.slice(0, 10) : s;
  }

  function freqScale(unit) {
    if (unit === "thz") return CM1_TO_THZ;
    if (unit === "mev") return CM1_TO_MEV;
    return 1.0;
  }

  function freqUnitText(unit) {
    if (unit === "thz") return "THz";
    if (unit === "mev") return "meV";
    return "cm⁻¹";
  }

  function freqAxisLabel(unit) {
    if (unit === "thz") return "Frequency ν (THz)";
    if (unit === "mev") return "Phonon Energy ħω (meV)";
    return "Frequency ω (cm⁻¹)";
  }

  // Linear algebra helpers for real & reciprocal lattices
  function cross3(a, b) {
    return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  }
  function dot3(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function norm3(a) { return Math.hypot(a[0], a[1], a[2]); }

  function reciprocalLattice2Pi(lat) {
    if (!lat || lat.length < 3) return [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
    const [a1, a2, a3] = lat;
    const v = dot3(a1, cross3(a2, a3));
    if (!Number.isFinite(v) || Math.abs(v) < 1e-12) return [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
    const f = (2 * Math.PI) / v;
    const b1 = cross3(a2, a3).map(x => x * f);
    const b2 = cross3(a3, a1).map(x => x * f);
    const b3 = cross3(a1, a2).map(x => x * f);
    return [b1, b2, b3];
  }

  function qFracToCart(qf, recLat) {
    return [
      qf[0] * recLat[0][0] + qf[1] * recLat[1][0] + qf[2] * recLat[2][0],
      qf[0] * recLat[0][1] + qf[1] * recLat[1][1] + qf[2] * recLat[2][1],
      qf[0] * recLat[0][2] + qf[1] * recLat[1][2] + qf[2] * recLat[2][2]
    ];
  }

  function latticeParamsFromMatrix(h) {
    if (!h || h.length < 3) return null;
    const a = norm3(h[0]), b = norm3(h[1]), c = norm3(h[2]);
    const rad2deg = 180 / Math.PI;
    const clamp = x => Math.max(-1, Math.min(1, x));
    const alpha = Math.acos(clamp(dot3(h[1], h[2]) / Math.max(1e-12, b * c))) * rad2deg;
    const beta = Math.acos(clamp(dot3(h[0], h[2]) / Math.max(1e-12, a * c))) * rad2deg;
    const gamma = Math.acos(clamp(dot3(h[0], h[1]) / Math.max(1e-12, a * b))) * rad2deg;
    const vol = Math.abs(dot3(h[0], cross3(h[1], h[2])));
    return { a, b, c, alpha, beta, gamma, volumeA3: vol };
  }

  function detectCrystalSystem(lp) {
    if (!lp) return "general";
    const eq = (x, y, tol = 0.025) => Math.abs(x - y) <= tol * Math.max(1, Math.abs(x), Math.abs(y));
    const ang = (x, target, tol = 1.2) => Math.abs(x - target) <= tol;
    if (eq(lp.a, lp.b) && ang(lp.alpha, 90) && ang(lp.beta, 90) && (ang(lp.gamma, 120) || ang(lp.gamma, 60))) return "hexagonal";
    if (eq(lp.a, lp.b) && eq(lp.b, lp.c) && ang(lp.alpha, 90) && ang(lp.beta, 90) && ang(lp.gamma, 90)) return "cubic";
    if (eq(lp.a, lp.b) && ang(lp.alpha, 90) && ang(lp.beta, 90) && ang(lp.gamma, 90)) return "tetragonal";
    if (ang(lp.alpha, 90) && ang(lp.beta, 90) && ang(lp.gamma, 90)) return "orthorhombic";
    return "general";
  }

  function labelHighSymmetryQ(qf, sys) {
    const [u, v, w] = qf;
    const near = (val, tgt, tol = 0.015) => Math.abs(val - tgt) <= tol;
    const nearAbs = (val, tgt, tol = 0.015) => Math.abs(Math.abs(val) - tgt) <= tol;
    if (near(u, 0) && near(v, 0) && near(w, 0)) return "Γ";

    if (sys === "hexagonal") {
      if ((nearAbs(u, 1 / 3) && nearAbs(v, 1 / 3) && near(w, 0)) ||
          (nearAbs(u, 2 / 3) && nearAbs(v, 1 / 3) && near(w, 0)) ||
          (nearAbs(u, 1 / 3) && nearAbs(v, 2 / 3) && near(w, 0))) return "K";
      if ((nearAbs(u, 0.5) && near(v, 0) && near(w, 0)) ||
          (near(u, 0) && nearAbs(v, 0.5) && near(w, 0)) ||
          (nearAbs(u, 0.5) && nearAbs(v, 0.5) && near(w, 0))) return "M";
      if (near(u, 0) && near(v, 0) && nearAbs(w, 0.5)) return "A";
      if ((nearAbs(u, 0.5) && near(v, 0) && nearAbs(w, 0.5)) || (near(u, 0) && nearAbs(v, 0.5) && nearAbs(w, 0.5))) return "L";
      if (nearAbs(u, 1 / 3) && nearAbs(v, 1 / 3) && nearAbs(w, 0.5)) return "H";
    } else if (sys === "cubic") {
      if ((nearAbs(u, 0.5) && near(v, 0) && near(w, 0)) || (near(u, 0) && nearAbs(v, 0.5) && near(w, 0)) || (near(u, 0) && near(v, 0) && nearAbs(w, 0.5))) return "X";
      if (nearAbs(u, 0.5) && nearAbs(v, 0.5) && near(w, 0)) return "M";
      if (nearAbs(u, 0.5) && nearAbs(v, 0.5) && nearAbs(w, 0.5)) return "R";
      if (nearAbs(u, 0.5) && nearAbs(v, 0.25) && nearAbs(w, 0.75)) return "W";
      if (nearAbs(u, 0.375) && nearAbs(v, 0.375) && nearAbs(w, 0.75)) return "K";
    } else {
      if (nearAbs(u, 0.5) && near(v, 0) && near(w, 0)) return "X";
      if (near(u, 0) && nearAbs(v, 0.5) && near(w, 0)) return sys === "tetragonal" ? "X" : "Y";
      if (near(u, 0) && near(v, 0) && nearAbs(w, 0.5)) return "Z";
      if (nearAbs(u, 0.5) && nearAbs(v, 0.5) && near(w, 0)) return sys === "tetragonal" ? "M" : "S";
      if (nearAbs(u, 0.5) && near(v, 0) && nearAbs(w, 0.5)) return "U";
      if (near(u, 0) && nearAbs(v, 0.5) && nearAbs(w, 0.5)) return "T";
      if (nearAbs(u, 0.5) && nearAbs(v, 0.5) && nearAbs(w, 0.5)) return "R";
    }
    return `(${u.toFixed(2)},${v.toFixed(2)},${w.toFixed(2)})`;
  }

  function buildFormula(ions) {
    const counts = {}, order = [];
    for (const ion of (ions || [])) {
      if (!counts[ion.el]) { counts[ion.el] = 0; order.push(ion.el); }
      counts[ion.el]++;
    }
    return order.map(el => counts[el] > 1 ? `${el}${counts[el]}` : el).join("");
  }

  // ==========================================================================
  // 1. MULTI-FORMAT CASTEP PHONON PARSERS (.phonon, .castep, .param, .cell)
  // ==========================================================================

  function parseCastepPhononFile(text, filename = "Phonon.phonon") {
    if (!text || !text.includes("q-pt=")) return null;
    const lines = text.split(/\r?\n/);
    const nLines = lines.length;

    let nIons = 0, nBranches = 0, nWavevectors = 0;
    let freqUnit = "cm-1";
    const lattice = [];
    const ions = [];

    // 1) Parse header
    let i = 0;
    while (i < nLines && !lines[i].includes("END header")) {
      const ln = lines[i].trim();
      if (/^Number of ions/i.test(ln)) nIons = parseInt(ln.split(/\s+/).pop(), 10) || 0;
      else if (/^Number of branches/i.test(ln)) nBranches = parseInt(ln.split(/\s+/).pop(), 10) || 0;
      else if (/^Number of wavevectors/i.test(ln)) nWavevectors = parseInt(ln.split(/\s+/).pop(), 10) || 0;
      else if (/^Frequencies in/i.test(ln)) freqUnit = ln.split(/\s+/).pop() || "cm-1";
      else if (/^Unit cell vectors/i.test(ln)) {
        for (let k = 1; k <= 3 && i + k < nLines; k++) {
          const nums = lines[i + k].trim().split(/\s+/).map(Number).filter(Number.isFinite);
          if (nums.length >= 3) lattice.push(nums.slice(0, 3));
        }
        i += 3;
      } else if (/^Fractional Co-ordinates/i.test(ln)) {
        for (let k = 1; i + k < nLines; k++) {
          const il = lines[i + k].trim();
          if (!il || il.includes("END header")) { i += k - 1; break; }
          const p = il.split(/\s+/);
          if (p.length >= 6 && Number.isFinite(parseFloat(p[1]))) {
            ions.push({
              idx: parseInt(p[0], 10) || k,
              u: parseFloat(p[1]), v: parseFloat(p[2]), w: parseFloat(p[3]),
              el: p[4], massAmu: parseFloat(p[5])
            });
          }
        }
      }
      i++;
    }
    if (i < nLines && lines[i].includes("END header")) i++;
    if (!nIons) nIons = ions.length;
    if (!nBranches) nBranches = nIons * 3;

    // Unit multiplier to cm^-1
    let toCm1 = 1.0;
    if (/thz/i.test(freqUnit)) toCm1 = 33.3564095198;
    else if (/mev/i.test(freqUnit)) toCm1 = 8.065543937;
    else if (/ev/i.test(freqUnit)) toCm1 = 8065.543937;

    // 2) Parse q-point blocks (frequencies, IR/Raman intensities, and complex eigenvectors)
    const qPoints = [];
    let hasIr = false, hasRaman = false, hasEigenvectors = false;

    while (i < nLines) {
      const ln = lines[i];
      if (!ln.includes("q-pt=")) { i++; continue; }
      const qm = ln.match(/q-pt=\s*(\d+)\s+([+-]?\d+\.\d+)\s+([+-]?\d+\.\d+)\s+([+-]?\d+\.\d+)\s+([+-]?\d+\.\d+)(?:\s+([+-]?\d+\.\d+)\s+([+-]?\d+\.\d+)\s+([+-]?\d+\.\d+))?/);
      if (!qm) { i++; continue; }

      const qRec = {
        qIdx: parseInt(qm[1], 10),
        qFrac: [parseFloat(qm[2]), parseFloat(qm[3]), parseFloat(qm[4])],
        weight: parseFloat(qm[5]),
        qDir: qm[6] !== undefined ? [parseFloat(qm[6]), parseFloat(qm[7]), parseFloat(qm[8])] : null,
        freqsCm1: [],
        ir: [],
        raman: [],
        eigenvectors: null // [mode][ion] -> { wTot, wXY, wZ }
      };
      i++;

      // Mode frequency lines
      while (i < nLines && !lines[i].includes("Phonon Eigenvectors") && !lines[i].includes("q-pt=")) {
        const fl = lines[i].trim();
        if (fl) {
          const p = fl.split(/\s+/);
          if (p.length >= 2 && /^\d+$/.test(p[0]) && Number.isFinite(parseFloat(p[1]))) {
            qRec.freqsCm1.push(parseFloat(p[1]) * toCm1);
            const irV = p.length >= 3 && Number.isFinite(parseFloat(p[2])) ? parseFloat(p[2]) : NaN;
            const rmV = p.length >= 4 && Number.isFinite(parseFloat(p[3])) ? parseFloat(p[3]) : NaN;
            qRec.ir.push(irV);
            qRec.raman.push(rmV);
            if (Number.isFinite(irV) && irV > 0) hasIr = true;
            if (Number.isFinite(rmV) && rmV > 0) hasRaman = true;
          }
        }
        i++;
      }

      // Eigenvector block
      if (i < nLines && lines[i].includes("Phonon Eigenvectors")) {
        i += 2; // skip "Phonon Eigenvectors" and "Mode Ion X Y Z" header
        const nB = qRec.freqsCm1.length || nBranches;
        const ev = Array.from({ length: nB }, () => new Array(nIons));
        let foundAny = false;
        while (i < nLines && !lines[i].includes("q-pt=")) {
          const el = lines[i].trim();
          if (!el) { i++; continue; }
          const p = el.split(/\s+/);
          if (p.length >= 8 && /^\d+$/.test(p[0]) && /^\d+$/.test(p[1])) {
            const mIdx = parseInt(p[0], 10) - 1;
            const ionIdx = parseInt(p[1], 10) - 1;
            if (mIdx >= 0 && mIdx < nB && ionIdx >= 0 && ionIdx < nIons) {
              const rx = parseFloat(p[2]), ix = parseFloat(p[3]);
              const ry = parseFloat(p[4]), iy = parseFloat(p[5]);
              const rz = parseFloat(p[6]), iz = parseFloat(p[7]);
              const wx = rx * rx + ix * ix;
              const wy = ry * ry + iy * iy;
              const wz = rz * rz + iz * iz;
              ev[mIdx][ionIdx] = { wTot: wx + wy + wz, wXY: wx + wy, wZ: wz, vec: [rx, ix, ry, iy, rz, iz] };
              foundAny = true;
            }
          }
          i++;
        }
        if (foundAny) {
          qRec.eigenvectors = ev;
          hasEigenvectors = true;
        }
      }
      qPoints.push(qRec);
    }

    if (!qPoints.length) return null;

    // Classify whether this .phonon file is a Dispersion path or a DOS q-mesh
    const low = filename.toLowerCase();
    let role = "unknown";
    if (/phondisp|disp/i.test(low)) role = "dispersion";
    else if (/phondos|dos/i.test(low)) role = "dos";
    else {
      // Heuristic: dispersion paths have mostly collinear consecutive steps; MP grids have many jumps & identical weights
      let collinear = 0, totalTriples = 0;
      const uniqQ = qPoints.filter((q, idx) => idx === 0 || q.qIdx !== qPoints[idx - 1].qIdx);
      for (let k = 1; k + 1 < uniqQ.length; k++) {
        const d1 = [uniqQ[k].qFrac[0] - uniqQ[k - 1].qFrac[0], uniqQ[k].qFrac[1] - uniqQ[k - 1].qFrac[1], uniqQ[k].qFrac[2] - uniqQ[k - 1].qFrac[2]];
        const d2 = [uniqQ[k + 1].qFrac[0] - uniqQ[k].qFrac[0], uniqQ[k + 1].qFrac[1] - uniqQ[k].qFrac[1], uniqQ[k + 1].qFrac[2] - uniqQ[k].qFrac[2]];
        const n1 = norm3(d1), n2 = norm3(d2);
        if (n1 > 1e-6 && n2 > 1e-6) {
          totalTriples++;
          if (dot3(d1, d2) / (n1 * n2) > 0.995) collinear++;
        }
      }
      role = (totalTriples > 4 && collinear / totalTriples > 0.65) ? "dispersion" : "dos";
    }

    const latMat = lattice.length === 3 ? lattice : null;
    return {
      kind: "phonon",
      role,
      filename,
      nIons,
      nBranches,
      nWavevectors: nWavevectors || qPoints.length,
      freqUnit,
      lattice: latMat,
      latticeParams: latMat ? latticeParamsFromMatrix(latMat) : null,
      recLattice: latMat ? reciprocalLattice2Pi(latMat) : null,
      ions,
      formula: buildFormula(ions),
      hasIr,
      hasRaman,
      hasEigenvectors,
      qPoints
    };
  }
  window.parseCastepPhononFile = parseCastepPhononFile;

  // Parse CASTEP Phonon *.castep log (Parameters, Born Z*, Permittivity, Thermodynamics, ADPs, Irreps)
  function parseCastepPhononCastep(text, filename = "Phonon.castep") {
    if (!text || text.length < 80) return null;
    const hasPhonon = /Phonon Parameters|Born Effective Charges|Acoustic sum rule|Zero-point energy|Atomic Displacement Parameters|task\s*:\s*Phonon/i.test(text);
    if (!hasPhonon) return null;

    const lines = text.split(/\r?\n/);
    const nLines = lines.length;
    const out = {
      filename,
      method: "",
      dfptSolver: "",
      fineMethod: "",
      forceCutoffA: null,
      loToSplitting: false,
      asrMethod: "",
      maxAsrCm1: 0,
      xcFunctional: "",
      cutoffEv: null,
      spaceGroup: "",
      totalTimeSec: null,
      bornCharges: [],
      opticalPermittivity: null,
      dcPermittivity: null,
      castepThermo: null, // { zpeEv, rows: [{ T, E, F, S, Cv }] }
      adps: [],           // [{ T, el, idx, U11, U22, U33, U23, U31, U12, Uiso, Biso }]
      gammaSymmetry: []   // optional irrep labels from CASTEP
    };

    const readNum = s => {
      const m = String(s || "").match(/([+-]?\d+(?:\.\d+)?(?:[EeDd][+-]?\d+)?)/);
      return m ? parseFloat(m[1].replace(/[Dd]/, "E")) : NaN;
    };

    for (let i = 0; i < nLines; i++) {
      const ln = lines[i];
      if (/^\s*using functional\s*:/i.test(ln)) out.xcFunctional = ln.split(":")[1].trim();
      else if (/^\s*plane wave basis set cut-off\s*:/i.test(ln)) {
        const v = readNum(ln.split(":")[1]); if (Number.isFinite(v)) out.cutoffEv = v;
      } else if (/^\s*phonon calculation method\s*:/i.test(ln)) out.method = ln.split(":")[1].trim();
      else if (/^\s*DFPT solver method\s*:/i.test(ln)) out.dfptSolver = ln.split(":")[1].trim();
      else if (/^\s*fine phonon calculation method\s*:/i.test(ln)) out.fineMethod = ln.split(":")[1].trim();
      else if (/force constant cutoff\s*:/i.test(ln)) {
        const v = readNum(ln.split(":")[1]); if (Number.isFinite(v)) out.forceCutoffA = v;
      } else if (/LO-TO splitting\s*:/i.test(ln) || /non-analytical/i.test(ln)) {
        if (/true|on|yes/i.test(ln)) out.loToSplitting = true;
      } else if (/Acoustic sum rule correction\s*<\s*([+-]?\d+\.\d+)/i.test(ln)) {
        const m = ln.match(/<\s*([+-]?\d+\.\d+)/);
        if (m) out.maxAsrCm1 = Math.max(out.maxAsrCm1, parseFloat(m[1]));
      } else if (/Full crystallographic space group\s*=/i.test(ln)) {
        out.spaceGroup = ln.split("=")[1].trim();
      } else if (/^\s*Total time\s*=/i.test(ln)) {
        const v = readNum(ln.split("=")[1]); if (Number.isFinite(v)) out.totalTimeSec = v;
      }

      // Born Effective Charges block
      else if (ln.includes("Born Effective Charges")) {
        const list = [];
        let k = i + 2;
        while (k < nLines && !/^={5,}/.test(lines[k].trim())) {
          const m = lines[k].match(/^\s*([A-Za-z]{1,3})\s+(\d+)\s+([+-]?\d+\.\d+)\s+([+-]?\d+\.\d+)\s+([+-]?\d+\.\d+)/);
          if (m && k + 2 < nLines) {
            const r1 = [parseFloat(m[3]), parseFloat(m[4]), parseFloat(m[5])];
            const r2 = lines[k + 1].trim().split(/\s+/).map(Number);
            const r3 = lines[k + 2].trim().split(/\s+/).map(Number);
            if (r2.length >= 3 && r3.length >= 3) {
              const tensor = [r1, r2.slice(0, 3), r3.slice(0, 3)];
              list.push({
                el: m[1], idx: parseInt(m[2], 10),
                tensor,
                zIso: (r1[0] + r2[1] + r3[2]) / 3,
                zInPlane: (r1[0] + r2[1]) / 2,
                zOutPlane: r3[2]
              });
              k += 3;
              continue;
            }
          }
          k++;
        }
        if (list.length) out.bornCharges = list;
      }

      // Optical / DC Permittivity tensors (when printed)
      else if (/Optical Permittivity/i.test(ln) || /DC Permittivity/i.test(ln)) {
        const isOpt = /Optical/i.test(ln);
        const mat = [];
        for (let k = i + 1; k < Math.min(nLines, i + 10); k++) {
          const nums = lines[k].trim().split(/\s+/).map(Number).filter(Number.isFinite);
          if (nums.length >= 3) mat.push(nums.slice(0, 3));
          if (mat.length === 3) break;
        }
        if (mat.length === 3) {
          if (isOpt) out.opticalPermittivity = mat;
          else out.dcPermittivity = mat;
        }
      }

      // Thermodynamics block
      else if (/^\s*Zero-point energy\s*=/i.test(ln)) {
        const zpeEv = readNum(ln.split("=")[1]);
        const rows = [];
        for (let k = i + 1; k < Math.min(nLines, i + 45); k++) {
          const t = lines[k].trim();
          if (/^={5,}/.test(t) || t.includes("Atomic Displacement")) break;
          const m = t.match(/^([+-]?\d+(?:\.\d+)?)\s+([+-]?\d+(?:\.\d+)?)\s+([+-]?\d+(?:\.\d+)?)\s+([+-]?\d+(?:\.\d+)?)\s+([+-]?\d+(?:\.\d+)?)/);
          if (m) {
            rows.push({
              T: parseFloat(m[1]), E: parseFloat(m[2]), F: parseFloat(m[3]),
              S: parseFloat(m[4]), Cv: parseFloat(m[5])
            });
          }
        }
        if (Number.isFinite(zpeEv)) out.castepThermo = { zpeEv, rows };
      }

      // Atomic Displacement Parameters (ADPs)
      else if (ln.includes("Atomic Displacement Parameters")) {
        const list = [];
        for (let k = i + 2; k < Math.min(nLines, i + 120); k++) {
          const t = lines[k].trim();
          if (k > i + 6 && (/^-{10,}/.test(t) && list.length > 0)) break;
          const m = t.match(/^([+-]?\d+(?:\.\d+)?)\s+([A-Za-z]{1,3})\s+(\d+)\s+([+-]?\d+\.\d+)\s+([+-]?\d+\.\d+)\s+([+-]?\d+\.\d+)\s+([+-]?\d+\.\d+)\s+([+-]?\d+\.\d+)\s+([+-]?\d+\.\d+)/);
          if (m) {
            const U11 = parseFloat(m[4]), U22 = parseFloat(m[5]), U33 = parseFloat(m[6]);
            const U23 = parseFloat(m[7]), U31 = parseFloat(m[8]), U12 = parseFloat(m[9]);
            const Uiso = (U11 + U22 + U33) / 3;
            list.push({
              T: parseFloat(m[1]), el: m[2], idx: parseInt(m[3], 10),
              U11, U22, U33, U23, U31, U12, Uiso, Biso: 8 * Math.PI * Math.PI * Uiso
            });
          }
        }
        if (list.length) out.adps = list;
      }
    }

    return out;
  }
  window.parseCastepPhononCastep = parseCastepPhononCastep;

  // Merge all uploaded/hydrated CASTEP Phonon sources into one unified object
  function mergeCastepPhononSources(sources = {}) {
    const parsedPhonons = [];
    for (const pf of (sources.phonons || [])) {
      const p = pf.qPoints ? pf : parseCastepPhononFile(pf.text || "", pf.filename || "Phonon.phonon");
      if (p) parsedPhonons.push(p);
    }
    const parsedLogs = [];
    for (const cf of (sources.casteps || [])) {
      const c = cf.bornCharges !== undefined ? cf : parseCastepPhononCastep(cf.text || "", cf.filename || "Phonon.castep");
      if (c) parsedLogs.push(c);
    }
    if (!parsedPhonons.length && !parsedLogs.length) return null;

    let dispPhon = parsedPhonons.find(p => p.role === "dispersion") || null;
    let dosPhon = parsedPhonons.find(p => p.role === "dos") || null;
    if (!dispPhon && parsedPhonons.length === 1) dispPhon = parsedPhonons[0];
    if (!dosPhon && parsedPhonons.length === 1) dosPhon = parsedPhonons[0];
    const refPhon = dispPhon || dosPhon;

    // Combine metadata from all phonon .castep logs (DOS log has thermodynamics/ADPs; Disp log has ASR/LO-TO)
    const meta = {
      seed: sources.seed || "Phonon",
      title: sources.title || `${sources.seed || "CASTEP"} Phonon Analysis`,
      formula: refPhon?.formula || "",
      nIons: refPhon?.nIons || 0,
      nBranches: refPhon?.nBranches || 0,
      lattice: refPhon?.lattice || null,
      latticeParams: refPhon?.latticeParams || null,
      recLattice: refPhon?.recLattice || null,
      ions: refPhon?.ions || [],
      crystalSystem: detectCrystalSystem(refPhon?.latticeParams),
      method: "",
      dfptSolver: "",
      fineMethod: "",
      forceCutoffA: null,
      loToSplitting: false,
      maxAsrCm1: 0,
      xcFunctional: "",
      cutoffEv: null,
      spaceGroup: "",
      totalTimeSec: 0,
      bornCharges: [],
      opticalPermittivity: null,
      dcPermittivity: null,
      castepThermo: null,
      adps: [],
      hasSeparateDisp: Boolean(dispPhon && dispPhon.role === "dispersion"),
      hasSeparateDos: Boolean(dosPhon && dosPhon.role === "dos"),
      loadedSources: []
    };

    const srcSet = new Set();
    parsedPhonons.forEach(p => srcSet.add(p.filename));
    parsedLogs.forEach(c => {
      srcSet.add(c.filename);
      if (c.method && !meta.method) meta.method = c.method;
      if (c.dfptSolver && !meta.dfptSolver) meta.dfptSolver = c.dfptSolver;
      if (c.fineMethod && !meta.fineMethod) meta.fineMethod = c.fineMethod;
      if (c.forceCutoffA && !meta.forceCutoffA) meta.forceCutoffA = c.forceCutoffA;
      if (c.loToSplitting) meta.loToSplitting = true;
      if (c.maxAsrCm1 > meta.maxAsrCm1) meta.maxAsrCm1 = c.maxAsrCm1;
      if (c.xcFunctional && !meta.xcFunctional) meta.xcFunctional = c.xcFunctional;
      if (c.cutoffEv && !meta.cutoffEv) meta.cutoffEv = c.cutoffEv;
      if (c.spaceGroup && !meta.spaceGroup) meta.spaceGroup = c.spaceGroup;
      if (c.totalTimeSec) meta.totalTimeSec = Math.max(meta.totalTimeSec, c.totalTimeSec);
      if (c.bornCharges?.length && !meta.bornCharges.length) meta.bornCharges = c.bornCharges;
      if (c.opticalPermittivity && !meta.opticalPermittivity) meta.opticalPermittivity = c.opticalPermittivity;
      if (c.dcPermittivity && !meta.dcPermittivity) meta.dcPermittivity = c.dcPermittivity;
      if (c.castepThermo && !meta.castepThermo) meta.castepThermo = c.castepThermo;
      if (c.adps?.length && !meta.adps.length) meta.adps = c.adps;
    });
    if (sources.paramFile) srcSet.add(sources.paramFile);
    if (sources.cellFile) srcSet.add(sources.cellFile);
    meta.loadedSources = Array.from(srcSet);

    // Check if LO-TO split entries exist in .phonon even without .castep flag
    if (dispPhon && dispPhon.qPoints.some(q => q.qDir)) meta.loToSplitting = true;

    return {
      key: `${meta.seed}_${dispPhon?.qPoints?.length || 0}_${dosPhon?.qPoints?.length || 0}_${meta.loadedSources.length}`,
      meta,
      dispPhon,
      dosPhon
    };
  }
  window.mergeCastepPhononSources = mergeCastepPhononSources;

  // ==========================================================================
  // 2. COMPLETE PHONON DISPERSION, PDOS, GROUP VELOCITY & THERMODYNAMICS ENGINE
  // ==========================================================================

  // Reconstruct ordered closed/open dispersion path handling CASTEP's duplicate q-pt=1 LO-TO entries!
  function buildOrderedDispersionPath(dispPhon, crystalSystem) {
    if (!dispPhon || !dispPhon.qPoints || !dispPhon.qPoints.length) return null;
    const raw = dispPhon.qPoints;
    const rec = dispPhon.recLattice || [[1, 0, 0], [0, 1, 0], [0, 0, 1]];

    // Group entries by qIdx so duplicate Gamma LO-TO entries (qIdx=1 appearing twice) are handled accurately!
    const gammaEntries = [];
    const bodyEntries = [];
    for (const q of raw) {
      const isGamma = Math.hypot(q.qFrac[0], q.qFrac[1], q.qFrac[2]) < 1e-5;
      if (q.qIdx === 1 && isGamma) gammaEntries.push(q);
      else bodyEntries.push(q);
    }

    let ordered = [];
    if (gammaEntries.length >= 2 && bodyEntries.length >= 2) {
      // Match each Gamma q->0 vector to outgoing first step (q_body[0] - Gamma) and incoming last step (Gamma - q_body[last])
      const firstDirCart = qFracToCart(bodyEntries[0].qFrac, rec);
      const firstDirFrac = bodyEntries[0].qFrac;
      const lastDirCart = qFracToCart(bodyEntries[bodyEntries.length - 1].qFrac, rec).map(x => -x);
      const lastDirFrac = bodyEntries[bodyEntries.length - 1].qFrac.map(x => -x);

      const alignScore = (qDir, targetFrac, targetCart) => {
        if (!qDir) return 0;
        const nd = norm3(qDir);
        if (nd < 1e-8) return 0;
        const sf = Math.abs(dot3(qDir, targetFrac) / (nd * Math.max(1e-8, norm3(targetFrac))));
        const sc = Math.abs(dot3(qDir, targetCart) / (nd * Math.max(1e-8, norm3(targetCart))));
        return Math.max(sf, sc);
      };

      // Pick best start Gamma
      let startIdx = 0, bestStart = -1;
      gammaEntries.forEach((g, idx) => {
        const sc = alignScore(g.qDir, firstDirFrac, firstDirCart);
        if (sc > bestStart) { bestStart = sc; startIdx = idx; }
      });
      // Pick best closing Gamma (prefer a different entry when available!)
      let endIdx = -1, bestEnd = -1;
      gammaEntries.forEach((g, idx) => {
        if (idx === startIdx) return;
        const sc = alignScore(g.qDir, lastDirFrac, lastDirCart);
        if (sc > bestEnd) { bestEnd = sc; endIdx = idx; }
      });
      if (endIdx < 0) endIdx = startIdx;

      ordered = [gammaEntries[startIdx], ...bodyEntries];
      // Close the loop at Gamma if the last body point was moving toward Gamma (within 0.15 reciprocal length)
      const lastQ = bodyEntries[bodyEntries.length - 1];
      const prevQ = bodyEntries[bodyEntries.length - 2];
      const dLastToG = norm3(lastQ.qFrac);
      const dPrevToG = norm3(prevQ.qFrac);
      if (dLastToG < dPrevToG && dLastToG < 0.20) {
        ordered.push(gammaEntries[endIdx]);
      }
    } else if (gammaEntries.length === 1) {
      ordered = [gammaEntries[0], ...bodyEntries];
      // Also close loop if final step approaches Gamma
      if (bodyEntries.length >= 2) {
        const dLast = norm3(bodyEntries[bodyEntries.length - 1].qFrac);
        const dPrev = norm3(bodyEntries[bodyEntries.length - 2].qFrac);
        if (dLast < dPrev && dLast < 0.12) ordered.push(gammaEntries[0]);
      }
    } else {
      ordered = raw.slice();
    }

    // Compute exact Cartesian reciprocal arc length s (A^-1) and detect high-symmetry corners
    const nQ = ordered.length;
    const sArr = new Array(nQ).fill(0);
    const qCarts = ordered.map(q => qFracToCart(q.qFrac, rec));
    for (let k = 1; k < nQ; k++) {
      const ds = Math.hypot(
        qCarts[k][0] - qCarts[k - 1][0],
        qCarts[k][1] - qCarts[k - 1][1],
        qCarts[k][2] - qCarts[k - 1][2]
      );
      // Detect discontinuous jump (e.g., X|U split path)
      sArr[k] = sArr[k - 1] + (ds > 1.8 ? 0 : ds);
    }

    const symTicks = [];
    const addTick = (idx) => {
      const lbl = labelHighSymmetryQ(ordered[idx].qFrac, crystalSystem);
      if (symTicks.length && Math.abs(symTicks[symTicks.length - 1].s - sArr[idx]) < 1e-4) {
        if (symTicks[symTicks.length - 1].label !== lbl) {
          symTicks[symTicks.length - 1].label += `|${lbl}`;
        }
        return;
      }
      symTicks.push({ idx, s: sArr[idx], label: lbl, qFrac: ordered[idx].qFrac });
    };

    addTick(0);
    for (let k = 1; k < nQ - 1; k++) {
      const v1 = [qCarts[k][0] - qCarts[k - 1][0], qCarts[k][1] - qCarts[k - 1][1], qCarts[k][2] - qCarts[k - 1][2]];
      const v2 = [qCarts[k + 1][0] - qCarts[k][0], qCarts[k + 1][1] - qCarts[k][1], qCarts[k + 1][2] - qCarts[k][2]];
      const n1 = norm3(v1), n2 = norm3(v2);
      if (n1 < 1e-6 || n2 < 1e-6) continue;
      const cosAng = dot3(v1, v2) / (n1 * n2);
      if (cosAng < 0.96) addTick(k);
    }
    if (nQ > 1) addTick(nQ - 1);

    // Build branch arrays [branch][qIdx] + per-segment eigenvector-tracked continuous branches,
    // clamped cubic splines, exact 2nd-order group velocities (m/s), and mode family classification!
    const nB = dispPhon.nBranches;
    const ions = dispPhon.ions || [];
    const speciesOrder = [];
    ions.forEach(ion => { if (!speciesOrder.includes(ion.el)) speciesOrder.push(ion.el); });

    const branches = Array.from({ length: nB }, (_, b) => ({
      idx: b,
      isAcoustic: b < 3,
      freqsCm1: ordered.map(q => q.freqsCm1[b]),
      vgKmS: new Array(nQ).fill(0),
      vgMs: new Array(nQ).fill(0),
      domSpeciesIdx: new Array(nQ).fill(0),
      zShare: new Array(nQ).fill(0)
    }));

    // Compute per-point eigenvector species & out-of-plane z share
    for (let k = 0; k < nQ; k++) {
      const ev = ordered[k].eigenvectors;
      if (!ev) continue;
      for (let b = 0; b < nB; b++) {
        const modeEv = ev[b];
        if (!modeEv) continue;
        let tot = 0, zTot = 0;
        const spW = new Array(speciesOrder.length).fill(0);
        for (let a = 0; a < ions.length; a++) {
          const item = modeEv[a];
          if (!item) continue;
          tot += item.wTot;
          zTot += item.wZ;
          const si = speciesOrder.indexOf(ions[a].el);
          if (si >= 0) spW[si] += item.wTot;
        }
        if (tot > 1e-12) {
          branches[b].zShare[k] = zTot / tot;
          let bestS = 0;
          for (let s = 1; s < spW.length; s++) if (spW[s] > spW[bestS]) bestS = s;
          branches[b].domSpeciesIdx[k] = bestS;
        }
      }
    }

    // Complex Hermitian eigenvector overlap |<e_a | e_b>|^2
    const evOverlapSq = (evA, evB) => {
      if (!evA || !evB) return 0;
      let re = 0, im = 0, nA = 0, nB2 = 0;
      for (let a = 0; a < evA.length; a++) {
        const va = evA[a]?.vec, vb = evB[a]?.vec;
        if (!va || !vb) continue;
        for (let c = 0; c < 3; c++) {
          const ar = va[c * 2], ai = va[c * 2 + 1];
          const br = vb[c * 2], bi = vb[c * 2 + 1];
          re += ar * br + ai * bi;
          im += ar * bi - ai * br;
          nA += ar * ar + ai * ai;
          nB2 += br * br + bi * bi;
        }
      }
      if (nA < 1e-14 || nB2 < 1e-14) return 0;
      return (re * re + im * im) / (nA * nB2);
    };

    const evModePolar = (modeEv, qHat) => {
      if (!modeEv) return { zSh: 0.33, lSh: 0.33 };
      let tot = 0, zTot = 0, lTot = 0;
      for (let a = 0; a < modeEv.length; a++) {
        const it = modeEv[a];
        if (!it) continue;
        tot += it.wTot;
        zTot += it.wZ;
        if (it.vec && qHat) {
          const v = it.vec;
          const lr = v[0] * qHat[0] + v[2] * qHat[1] + v[4] * qHat[2];
          const li = v[1] * qHat[0] + v[3] * qHat[1] + v[5] * qHat[2];
          lTot += lr * lr + li * li;
        }
      }
      return tot > 1e-12 ? { zSh: zTot / tot, lSh: lTot / tot } : { zSh: 0.33, lSh: 0.33 };
    };

    // Exact 2nd-order Lagrange clamped cubic spline (handles non-uniform knots & exact endpoint slopes!)
    const fitClampedCubicSpline = (xs, ys) => {
      const n = xs.length;
      if (n < 2) return { eval: () => (ys[0] || 0), deriv: () => 0 };
      if (n === 2) {
        const sl = (ys[1] - ys[0]) / Math.max(1e-12, xs[1] - xs[0]);
        return { eval: x => ys[0] + sl * (x - xs[0]), deriv: () => sl };
      }
      const h = new Array(n - 1);
      for (let i = 0; i < n - 1; i++) h[i] = Math.max(1e-9, xs[i + 1] - xs[i]);

      // Exact 3-point 2nd-order Lagrange endpoint slopes
      const h01 = h[0], h02 = xs[2] - xs[0];
      const dy0 = (-(h01 + h02) / (h01 * h02)) * ys[0]
        + (h02 / (h01 * (h02 - h01))) * ys[1]
        - (h01 / (h02 * (h02 - h01))) * ys[2];
      const hn1 = h[n - 2], hn2 = xs[n - 1] - xs[n - 3];
      const dyn = ((hn1 + hn2) / (hn1 * hn2)) * ys[n - 1]
        - (hn2 / (hn1 * (hn2 - hn1))) * ys[n - 2]
        + (hn1 / (hn2 * (hn2 - hn1))) * ys[n - 3];

      // Solve tridiagonal system for 2nd derivatives M[0..n-1]
      const a = new Array(n).fill(0), b = new Array(n).fill(0), c = new Array(n).fill(0), d = new Array(n).fill(0);
      b[0] = 2 * h[0]; c[0] = h[0];
      d[0] = 6 * ((ys[1] - ys[0]) / h[0] - dy0);
      for (let i = 1; i < n - 1; i++) {
        a[i] = h[i - 1]; b[i] = 2 * (h[i - 1] + h[i]); c[i] = h[i];
        d[i] = 6 * ((ys[i + 1] - ys[i]) / h[i] - (ys[i] - ys[i - 1]) / h[i - 1]);
      }
      a[n - 1] = h[n - 2]; b[n - 1] = 2 * h[n - 2];
      d[n - 1] = 6 * (dyn - (ys[n - 1] - ys[n - 2]) / h[n - 2]);

      // Thomas algorithm
      for (let i = 1; i < n; i++) {
        const w = a[i] / Math.max(1e-18, b[i - 1]);
        b[i] -= w * c[i - 1];
        d[i] -= w * d[i - 1];
      }
      const M = new Array(n).fill(0);
      M[n - 1] = d[n - 1] / Math.max(1e-18, b[n - 1]);
      for (let i = n - 2; i >= 0; i--) M[i] = (d[i] - c[i] * M[i + 1]) / Math.max(1e-18, b[i]);

      const findSeg = (x) => {
        if (x <= xs[0]) return 0;
        if (x >= xs[n - 1]) return n - 2;
        let lo = 0, hi = n - 2;
        while (lo <= hi) {
          const mid = (lo + hi) >> 1;
          if (x < xs[mid]) hi = mid - 1;
          else if (x > xs[mid + 1]) lo = mid + 1;
          else return mid;
        }
        return Math.max(0, Math.min(n - 2, lo));
      };
      return {
        eval: (x) => {
          const i = findSeg(x), hi = h[i], dx1 = xs[i + 1] - x, dx0 = x - xs[i];
          return (M[i] * dx1 * dx1 * dx1 + M[i + 1] * dx0 * dx0 * dx0) / (6 * hi)
            + (ys[i] / hi - (M[i] * hi) / 6) * dx1
            + (ys[i + 1] / hi - (M[i + 1] * hi) / 6) * dx0;
        },
        deriv: (x) => {
          const i = findSeg(x), hi = h[i], dx1 = xs[i + 1] - x, dx0 = x - xs[i];
          return (-M[i] * dx1 * dx1 + M[i + 1] * dx0 * dx0) / (2 * hi)
            + (ys[i + 1] - ys[i]) / hi - (hi / 6) * (M[i + 1] - M[i]);
        }
      };
    };

    // Build continuous tracked segments between consecutive symTicks
    const segments = [];
    const hasComplexEv = ordered.some(q => q.eigenvectors && q.eigenvectors[0]?.[0]?.vec);

    for (let si = 0; si + 1 < symTicks.length; si++) {
      const tA = symTicks[si], tB = symTicks[si + 1];
      const i0 = tA.idx, i1 = tB.idx;
      if (i1 <= i0) continue;
      const segLen = i1 - i0 + 1;
      const sLoc = [];
      for (let j = 0; j < segLen; j++) sLoc.push(sArr[i0 + j] - sArr[i0]);
      const segSpan = sLoc[segLen - 1] || 1e-6;
      const qDirVec = [
        qCarts[i1][0] - qCarts[i0][0],
        qCarts[i1][1] - qCarts[i0][1],
        qCarts[i1][2] - qCarts[i0][2]
      ];
      const qdn = norm3(qDirVec);
      const qHat = qdn > 1e-8 ? qDirVec.map(v => v / qdn) : [1, 0, 0];

      // Track branch permutation along segment via Hermitian eigenvector overlap
      let perm = Array.from({ length: nB }, (_, b) => b);
      const trackedFreqs = Array.from({ length: nB }, () => new Array(segLen));
      const trackedZ = Array.from({ length: nB }, () => new Array(segLen).fill(0.33));
      const trackedL = Array.from({ length: nB }, () => new Array(segLen).fill(0.33));
      const trackedOrigIdx = Array.from({ length: nB }, () => new Array(segLen));

      for (let j = 0; j < segLen; j++) {
        const k = i0 + j;
        if (j > 0 && hasComplexEv && ordered[k - 1].eigenvectors && ordered[k].eigenvectors) {
          const evPrev = ordered[k - 1].eigenvectors;
          const evCur = ordered[k].eigenvectors;
          const pairs = [];
          for (let a = 0; a < nB; a++) {
            const pa = perm[a];
            const fPrev = ordered[k - 1].freqsCm1[pa];
            for (let b = 0; b < nB; b++) {
              const ov = evOverlapSq(evPrev[pa], evCur[b]);
              const fPen = 1e-4 * Math.abs(ordered[k].freqsCm1[b] - fPrev);
              pairs.push({ sc: ov - fPen, a, b });
            }
          }
          pairs.sort((u, v) => v.sc - u.sc);
          const nextPerm = new Array(nB).fill(-1);
          const used = new Set();
          for (const pr of pairs) {
            if (nextPerm[pr.a] === -1 && !used.has(pr.b)) {
              nextPerm[pr.a] = pr.b;
              used.add(pr.b);
            }
          }
          perm = nextPerm;
        }
        for (let b = 0; b < nB; b++) {
          const ob = perm[b];
          trackedOrigIdx[b][j] = ob;
          trackedFreqs[b][j] = ordered[k].freqsCm1[ob];
          const pol = evModePolar(ordered[k].eigenvectors ? ordered[k].eigenvectors[ob] : null, qHat);
          trackedZ[b][j] = pol.zSh;
          trackedL[b][j] = pol.lSh;
        }
      }

      // Fit clamped cubic splines and evaluate both raw DFT knots & dense smooth curve
      const nDense = Math.max(36, Math.min(60, segLen * 4));
      const denseS = Array.from({ length: nDense }, (_, m) => (m / (nDense - 1)) * segSpan);

      const segBranches = [];
      for (let b = 0; b < nB; b++) {
        const ys = trackedFreqs[b];
        const spl = fitClampedCubicSpline(sLoc, ys);
        const rawVgMs = sLoc.map(sv => Math.abs(spl.deriv(sv)) * CM1_PER_AINV_TO_MS);
        const denseFreqCm1 = denseS.map(sv => spl.eval(sv));
        const denseVgMs = denseS.map(sv => Math.abs(spl.deriv(sv)) * CM1_PER_AINV_TO_MS);

        // Acoustic identity: modes connected to indices 0..2 (or omega < 15 cm^-1 at either end)
        const isAcoustic = b < 3 || Math.min(ys[0], ys[segLen - 1]) < 15.0;
        const meanZ = trackedZ[b].reduce((acc, v) => acc + v, 0) / segLen;
        const meanL = trackedL[b].reduce((acc, v) => acc + v, 0) / segLen;
        const maxVgMs = Math.max(...rawVgMs, ...denseVgMs);
        segBranches.push({
          idx: b, isAcoustic, meanZ, meanL,
          rawFreqCm1: ys, rawVgMs,
          denseFreqCm1, denseVgMs,
          maxVgMs, family: isAcoustic ? "TA" : "TO"
        });
      }

      // Classify exact physical families: ZA / TA / LA (among acoustic) and ZO / LO / TO (among optical)
      const acList = segBranches.filter(br => br.isAcoustic);
      if (acList.length >= 3) {
        const sortedZ = acList.slice().sort((u, v) => v.meanZ - u.meanZ);
        let zaBr = sortedZ[0];
        if (zaBr.meanZ < 0.35) {
          // 3D isotropic crystal without strong z separation -> lowest-frequency acoustic branch is TA1/ZA
          zaBr = acList.slice().sort((u, v) => (u.rawFreqCm1[segLen >> 1] - v.rawFreqCm1[segLen >> 1]))[0];
        }
        zaBr.family = "ZA";
        const remAc = acList.filter(br => br !== zaBr);
        // Longitudinal acoustic has higher |e . q_hat|^2 (and higher sound velocity!)
        const scoreLA = br => br.meanL + 0.0001 * br.maxVgMs;
        remAc.sort((u, v) => scoreLA(v) - scoreLA(u));
        remAc[0].family = "LA";
        for (let r = 1; r < remAc.length; r++) remAc[r].family = "TA";
      } else {
        acList.forEach(br => { br.family = br.meanZ > 0.5 ? "ZA" : (br.meanL > 0.5 ? "LA" : "TA"); });
      }
      segBranches.filter(br => !br.isAcoustic).forEach(br => {
        if (br.meanZ > 0.50) br.family = "ZO";
        else if (br.meanL >= 0.45) br.family = "LO";
        else br.family = "TO";
      });

      // Write back accurate velocities to global branches[] (mapped by trackedOrigIdx so dispersion indices align!)
      for (let b = 0; b < nB; b++) {
        for (let j = 0; j < segLen; j++) {
          const ob = trackedOrigIdx[b][j];
          const k = i0 + j;
          const vMs = segBranches[b].rawVgMs[j];
          if (k === i0 && si > 0) continue; // keep left-approaching value at interior corner; segments hold both sides!
          branches[ob].vgMs[k] = vMs;
          branches[ob].vgKmS[k] = vMs / 1000;
        }
      }

      const flipToGammaLeft = (tB.label === "Γ" && tA.label !== "Γ");
      segments.push({
        segIdx: si,
        i0, i1,
        sStart: sArr[i0], sEnd: sArr[i1], span: segSpan,
        startLabel: tA.label, endLabel: tB.label,
        rawLabel: `${tA.label} → ${tB.label}`,
        gammaOrientedLabel: flipToGammaLeft ? `${tB.label} → ${tA.label}` : `${tA.label} → ${tB.label}`,
        flipToGammaLeft,
        touchesGamma: tA.label === "Γ" || tB.label === "Γ",
        sLoc, denseS,
        branches: segBranches
      });
    }

    // Extract accurate 2nd-order sound velocities at Gamma (ZA, TA, LA in km/s & m/s)
    const soundVelocities = [0, 0, 0]; // [ZA, TA, LA] in km/s
    const gammaSeg = segments.find(s => s.touchesGamma);
    if (gammaSeg) {
      const atStart = gammaSeg.startLabel === "Γ";
      const gJ = atStart ? 0 : (gammaSeg.sLoc.length - 1);
      const zaB = gammaSeg.branches.find(b => b.family === "ZA");
      const taB = gammaSeg.branches.find(b => b.family === "TA");
      const laB = gammaSeg.branches.find(b => b.family === "LA");
      soundVelocities[0] = (zaB ? zaB.rawVgMs[gJ] : 0) / 1000;
      soundVelocities[1] = (taB ? taB.rawVgMs[gJ] : 0) / 1000;
      soundVelocities[2] = (laB ? laB.rawVgMs[gJ] : 0) / 1000;
    }

    return { ordered, sArr, symTicks, branches, segments, speciesOrder, soundVelocities, gammaEntries };
  }

  // Exact complex Hermitian matrix eigensolver (Jacobi unitary rotations) for Hellmann-Feynman BZ velocities
  function hermitianJacobiEigh(reA, imA, n) {
    // Copy matrix & initialize eigenvectors to identity
    const ar = reA.map(r => Float64Array.from(r));
    const ai = imA.map(r => Float64Array.from(r));
    const vr = Array.from({ length: n }, (_, i) => { const r = new Float64Array(n); r[i] = 1; return r; });
    const vi = Array.from({ length: n }, () => new Float64Array(n));

    const maxSweeps = 40;
    for (let sweep = 0; sweep < maxSweeps; sweep++) {
      let maxOff = 0;
      for (let p = 0; p < n; p++) {
        for (let q = p + 1; q < n; q++) {
          const m = Math.hypot(ar[p][q], ai[p][q]);
          if (m > maxOff) maxOff = m;
        }
      }
      if (maxOff < 1e-10) break;

      for (let p = 0; p < n; p++) {
        for (let q = p + 1; q < n; q++) {
          const apqr = ar[p][q], apqi = ai[p][q];
          const r = Math.hypot(apqr, apqi);
          if (r < 1e-12) continue;
          // Phase unit factor u = (apqr + i*apqi) / r so u* * a_pq = r (real positive)
          const ur = apqr / r, ui = apqi / r;
          const app = ar[p][p], aqq = ar[q][q];
          const tau = (aqq - app) / (2 * r);
          const t = (tau >= 0 ? 1 : -1) / (Math.abs(tau) + Math.sqrt(1 + tau * tau));
          const c = 1 / Math.sqrt(1 + t * t);
          const s = t * c;
          // Rotation matrix on (p, q):
          // e_p' = c*e_p - s*u*e_q,  e_q' = s*u^* e_p + c*e_q  (Wait: verify off-diag zeroing!)
          // Let G = [[c, s*u], [-s*u*, c]]. Then G^H A G has (p,q) = c*s*u*(aqq - app) + (c^2 - s^2)*u*r?
          // Wait: check explicitly:
          // (G^H A G)_{p,q} = c*s*u*(a_pp - a_qq)? Let's apply row update G^H * A then col update * G:
          // Step 1: Left-multiply rows p, q by G^H = [[c, -s*u], [s*u*, c]]
          //   row_p' = c*row_p - s*u*row_q   (Wait: a_pq' = c*a_pq - s*u*a_qq; a_qq' = s*u^* a_pq + c*a_qq)
          // Wait: with row_p' = c*row_p - s*u*row_q and col_p' = c*col_p - s*u^* col_q:
          //   new_apq = c^2 a_pq - c*s*u*a_qq + c*s*u*a_pp - s^2*u^2*a_qp
          //           = u * [ (c^2 - s^2)*r + c*s*(app - aqq) ]  (since a_pq = u*r and a_qp = u^* r, so u^2 a_qp = u*r!)
          //   Zeroing condition: (c^2 - s^2)*r = c*s*(aqq - app)  =>  (1 - t^2) = 2*t*tau  =>  t^2 + 2*tau*t - 1 = 0!
          //   EXACT MATCH to t = sgn(tau) / (|tau| + sqrt(1 + tau^2))!!
          const sur = s * ur, sui = s * ui; // s * u

          // Update rows p and q of A (left multiply by G^H: row_p' = c*row_p - (s*u)*row_q; row_q' = (s*u*)*row_p + c*row_q)
          for (let j = 0; j < n; j++) {
            const pr = ar[p][j], pi = ai[p][j];
            const qr = ar[q][j], qi = ai[q][j];
            ar[p][j] = c * pr - (sur * qr - sui * qi);
            ai[p][j] = c * pi - (sur * qi + sui * qr);
            ar[q][j] = (sur * pr + sui * pi) + c * qr;
            ai[q][j] = (sur * pi - sui * pr) + c * qi;
          }
          // Update cols p and q of A (right multiply by G: col_p' = c*col_p - (s*u*)*col_q; col_q' = (s*u)*col_p + c*col_q)
          for (let i = 0; i < n; i++) {
            const pr = ar[i][p], pi = ai[i][p];
            const qr = ar[i][q], qi = ai[i][q];
            ar[i][p] = c * pr - (sur * qr + sui * qi);
            ai[i][p] = c * pi - (sur * qi - sui * qr);
            ar[i][q] = (sur * pr - sui * pi) + c * qr;
            ai[i][q] = (sur * pi + sui * pr) + c * qi;
          }
          ar[p][q] = 0; ai[p][q] = 0; ar[q][p] = 0; ai[q][p] = 0;
          ai[p][p] = 0; ai[q][q] = 0;

          // Accumulate eigenvectors V <- V * G
          for (let i = 0; i < n; i++) {
            const pr = vr[i][p], pi = vi[i][p];
            const qr = vr[i][q], qi = vi[i][q];
            vr[i][p] = c * pr - (sur * qr + sui * qi);
            vi[i][p] = c * pi - (sur * qi - sui * qr);
            vr[i][q] = (sur * pr - sui * pi) + c * qr;
            vi[i][q] = (sur * pi + sui * pr) + c * qi;
          }
        }
      }
    }

    // Sort eigenvalues ascending
    const order = Array.from({ length: n }, (_, i) => i).sort((a, b) => ar[a][a] - ar[b][b]);
    const evals = order.map(i => ar[i][i]);
    const evecsRe = order.map(col => Float64Array.from({ length: n }, (_, row) => vr[row][col]));
    const evecsIm = order.map(col => Float64Array.from({ length: n }, (_, row) => vi[row][col]));
    return { evals, evecsRe, evecsIm };
  }

  // Exact Full-BZ Hellmann-Feynman Vector Group Velocity Engine from Phonon_PhonDOS.phonon!
  function computeFullBzGroupVelocities(dosPhon, meta, disp) {
    const out = { method: "kpath_spline", points: [], byFamily: { LA: [], TA: [], ZA: [], ZO: [], LO: [], TO: [] }, isFullBz: false };
    const addPt = (fam, freqCm1, vgMs, branchIdx) => {
      if (!Number.isFinite(freqCm1) || !Number.isFinite(vgMs) || freqCm1 < -2) return;
      const fKey = VG_FAMILY_STYLE[fam] ? fam : "TO";
      const pt = { fam: fKey, freqCm1: Math.max(0, freqCm1), vgMs, branchIdx };
      out.points.push(pt);
      out.byFamily[fKey].push(pt);
    };

    // Always collect dense spline-tracked k-path points (captures exact sound velocity right to f -> 0!)
    const pathPts = [];
    if (disp && disp.segments) {
      for (const seg of disp.segments) {
        for (const br of seg.branches) {
          for (let m = 0; m < br.denseFreqCm1.length; m++) {
            pathPts.push({ fam: br.family, freqCm1: br.denseFreqCm1[m], vgMs: br.denseVgMs[m], branchIdx: br.idx });
          }
        }
      }
    }

    // Attempt exact Full-BZ C(R) reconstruction & Hellmann-Feynman |vg| when dosPhon has a complete uniform grid
    const nB = dosPhon?.nBranches || 0;
    const lat = dosPhon?.lattice || meta?.lattice;
    const rec = dosPhon?.recLattice || meta?.recLattice;
    const hasVec = Boolean(dosPhon?.qPoints?.length >= 6 && dosPhon.qPoints[0]?.eigenvectors?.[0]?.[0]?.vec);

    if (hasVec && lat && rec && nB >= 3 && nB <= 18) {
      // Infer periodic grid dimensions (Nx, Ny, Nz) from smallest non-zero qFrac components
      const inferN = (axis) => {
        let minStep = 1.0;
        for (const q of dosPhon.qPoints) {
          const a = Math.abs(q.qFrac[axis]);
          if (a > 1e-4 && a < minStep) minStep = a;
        }
        const cand = Math.round(1 / minStep);
        return (cand >= 1 && cand <= 16 && Math.abs(cand * minStep - 1) < 0.04) ? cand : 1;
      };
      const Nx = inferN(0), Ny = inferN(1), Nz = inferN(2);
      const nGridTot = Nx * Ny * Nz;

      if (nGridTot >= 4 && nGridTot <= 220) {
        // Unfold D(q) using exact time-reversal symmetry q -> -q, e(-q) = e*(q)
        const filled = new Uint8Array(nGridTot);
        const DRe = new Array(nGridTot);
        const DIm = new Array(nGridTot);

        for (const q of dosPhon.qPoints) {
          if (!q.eigenvectors) continue;
          for (const sgn of [1, -1]) {
            const ix = ((Math.round(sgn * q.qFrac[0] * Nx) % Nx) + Nx) % Nx;
            const iy = ((Math.round(sgn * q.qFrac[1] * Ny) % Ny) + Ny) % Ny;
            const iz = ((Math.round(sgn * q.qFrac[2] * Nz) % Nz) + Nz) % Nz;
            const gIdx = (ix * Ny + iy) * Nz + iz;
            if (filled[gIdx]) continue;
            filled[gIdx] = 1;

            // Build D = E^H * diag(lam) * E  (C-type CASTEP convention, verified imag_ratio = 3e-17!)
            const dRe = Array.from({ length: nB }, () => new Float64Array(nB));
            const dIm = Array.from({ length: nB }, () => new Float64Array(nB));
            for (let m = 0; m < nB; m++) {
              const f = q.freqsCm1[m];
              const lam = (f >= 0 ? 1 : -1) * f * f;
              const evM = q.eigenvectors[m];
              if (!evM) continue;
              // Flatten complex eigenvector of mode m into (er[j], ei[j])
              const er = new Float64Array(nB), ei = new Float64Array(nB);
              for (let a = 0; a < evM.length; a++) {
                const v = evM[a]?.vec;
                if (!v) continue;
                er[a * 3 + 0] = v[0]; ei[a * 3 + 0] = sgn * v[1];
                er[a * 3 + 1] = v[2]; ei[a * 3 + 1] = sgn * v[3];
                er[a * 3 + 2] = v[4]; ei[a * 3 + 2] = sgn * v[5];
              }
              for (let r = 0; r < nB; r++) {
                const lr = lam * er[r], li = -lam * ei[r]; // lam * e_r^*
                for (let c = 0; c < nB; c++) {
                  dRe[r][c] += lr * er[c] - li * ei[c];
                  dIm[r][c] += lr * ei[c] + li * er[c];
                }
              }
            }
            DRe[gIdx] = dRe;
            DIm[gIdx] = dIm;
          }
        }

        const nFilled = filled.reduce((s, v) => s + v, 0);
        if (nFilled === nGridTot) {
          // Exact 3D/2D inverse DFT -> real-space force constants C(R) + Wigner-Seitz minimum-image R vectors
          const rList = [];
          let maxReal = 0, maxImag = 0;
          const twoPi = 2 * Math.PI;
          const rxArr = Array.from({ length: Nx }, (_, k) => k <= Nx / 2 ? k : k - Nx);
          const ryArr = Array.from({ length: Ny }, (_, k) => k <= Ny / 2 ? k : k - Ny);
          const rzArr = Array.from({ length: Nz }, (_, k) => k <= Nz / 2 ? k : k - Nz);

          for (let rxI = 0; rxI < Nx; rxI++) {
            for (let ryI = 0; ryI < Ny; ryI++) {
              for (let rzI = 0; rzI < Nz; rzI++) {
                const rx = rxArr[rxI], ry = ryArr[ryI], rz = rzArr[rzI];
                const cRe = Array.from({ length: nB }, () => new Float64Array(nB));
                const cIm = Array.from({ length: nB }, () => new Float64Array(nB));
                for (let ix = 0; ix < Nx; ix++) {
                  for (let iy = 0; iy < Ny; iy++) {
                    for (let iz = 0; iz < Nz; iz++) {
                      const gIdx = (ix * Ny + iy) * Nz + iz;
                      const ang = -twoPi * ((ix * rx) / Nx + (iy * ry) / Ny + (iz * rz) / Nz);
                      const cs = Math.cos(ang), sn = Math.sin(ang);
                      const dr = DRe[gIdx], di = DIm[gIdx];
                      for (let r = 0; r < nB; r++) {
                        for (let c = 0; c < nB; c++) {
                          cRe[r][c] += dr[r][c] * cs - di[r][c] * sn;
                          cIm[r][c] += dr[r][c] * sn + di[r][c] * cs;
                        }
                      }
                    }
                  }
                }
                const invN = 1 / nGridTot;
                for (let r = 0; r < nB; r++) {
                  for (let c = 0; c < nB; c++) {
                    cRe[r][c] *= invN; cIm[r][c] *= invN;
                    const ar = Math.abs(cRe[r][c]), ai = Math.abs(cIm[r][c]);
                    if (ar > maxReal) maxReal = ar;
                    if (ai > maxImag) maxImag = ai;
                  }
                }

                // Minimum-image Wigner-Seitz R_cart of the (Nx x Ny x Nz) supercell
                let bestD2 = Infinity, bestVs = [];
                const sxLim = Nx > 1 ? 1 : 0, syLim = Ny > 1 ? 1 : 0, szLim = Nz > 1 ? 1 : 0;
                for (let s1 = -sxLim; s1 <= sxLim; s1++) {
                  for (let s2 = -syLim; s2 <= syLim; s2++) {
                    for (let s3 = -szLim; s3 <= szLim; s3++) {
                      const vx = (rx + s1 * Nx) * lat[0][0] + (ry + s2 * Ny) * lat[1][0] + (rz + s3 * Nz) * lat[2][0];
                      const vy = (rx + s1 * Nx) * lat[0][1] + (ry + s2 * Ny) * lat[1][1] + (rz + s3 * Nz) * lat[2][1];
                      const vz = (rx + s1 * Nx) * lat[0][2] + (ry + s2 * Ny) * lat[1][2] + (rz + s3 * Nz) * lat[2][2];
                      const d2 = vx * vx + vy * vy + vz * vz;
                      if (d2 < bestD2 - 1e-6) { bestD2 = d2; bestVs = [[vx, vy, vz]]; }
                      else if (Math.abs(d2 - bestD2) < 1e-6) bestVs.push([vx, vy, vz]);
                    }
                  }
                }
                const rMean = [0, 0, 0];
                for (const bv of bestVs) { rMean[0] += bv[0]; rMean[1] += bv[1]; rMean[2] += bv[2]; }
                rMean[0] /= bestVs.length; rMean[1] /= bestVs.length; rMean[2] /= bestVs.length;
                rList.push({ rx, ry, rz, rCart: rMean, cRe });
              }
            }
          }

          // Verify real force constants before evaluating Hellmann-Feynman BZ velocities
          if (maxReal > 1 && maxImag / maxReal < 1e-2) {
            const is2D = Nz === 1;
            const Mx = is2D ? 26 : 8, My = is2D ? 26 : 8, Mz = is2D ? 1 : 8;

            // Helper: Wigner-Seitz 1st-BZ reduced Cartesian q_hat for clean LA/TA/LO/TO classification!
            const reducedQHat = (u, v, w) => {
              let bestD2 = Infinity, bestQ = [1, 0, 0];
              for (let g1 = -1; g1 <= 1; g1++) {
                for (let g2 = -1; g2 <= 1; g2++) {
                  for (let g3 = (is2D ? 0 : -1); g3 <= (is2D ? 0 : 1); g3++) {
                    const qc = qFracToCart([u + g1, v + g2, w + g3], rec);
                    const d2 = qc[0] * qc[0] + qc[1] * qc[1] + qc[2] * qc[2];
                    if (d2 < bestD2) { bestD2 = d2; bestQ = qc; }
                  }
                }
              }
              const qn = norm3(bestQ);
              return qn > 1e-8 ? bestQ.map(x => x / qn) : [1, 0, 0];
            };

            for (let iu = 0; iu < Mx; iu++) {
              const u = iu / Mx;
              for (let iv = 0; iv < My; iv++) {
                const v = iv / My;
                for (let iw = 0; iw < Mz; iw++) {
                  const w = iw / Mz;
                  if (iu === 0 && iv === 0 && iw === 0) continue;

                  const dRe = Array.from({ length: nB }, () => new Float64Array(nB));
                  const dIm = Array.from({ length: nB }, () => new Float64Array(nB));
                  const dxRe = Array.from({ length: nB }, () => new Float64Array(nB));
                  const dxIm = Array.from({ length: nB }, () => new Float64Array(nB));
                  const dyRe = Array.from({ length: nB }, () => new Float64Array(nB));
                  const dyIm = Array.from({ length: nB }, () => new Float64Array(nB));
                  const dzRe = is2D ? null : Array.from({ length: nB }, () => new Float64Array(nB));
                  const dzIm = is2D ? null : Array.from({ length: nB }, () => new Float64Array(nB));

                  for (let ri = 0; ri < rList.length; ri++) {
                    const R = rList[ri];
                    const ang = twoPi * (R.rx * u + R.ry * v + R.rz * w);
                    const cs = Math.cos(ang), sn = Math.sin(ang);
                    // i * exp(i*ang) = -sin(ang) + i*cos(ang)
                    const irx = -sn * R.rCart[0], iix = cs * R.rCart[0];
                    const iry = -sn * R.rCart[1], iiy = cs * R.rCart[1];
                    const irz = is2D ? 0 : -sn * R.rCart[2], iiz = is2D ? 0 : cs * R.rCart[2];
                    const cr = R.cRe;
                    for (let r = 0; r < nB; r++) {
                      const crr = cr[r];
                      for (let c = 0; c < nB; c++) {
                        const val = crr[c];
                        dRe[r][c] += val * cs; dIm[r][c] += val * sn;
                        dxRe[r][c] += val * irx; dxIm[r][c] += val * iix;
                        dyRe[r][c] += val * iry; dyIm[r][c] += val * iiy;
                        if (!is2D) { dzRe[r][c] += val * irz; dzIm[r][c] += val * iiz; }
                      }
                    }
                  }
                  // Enforce exact Hermiticity
                  for (let r = 0; r < nB; r++) {
                    dIm[r][r] = 0;
                    for (let c = r + 1; c < nB; c++) {
                      const sr = 0.5 * (dRe[r][c] + dRe[c][r]);
                      const si = 0.5 * (dIm[r][c] - dIm[c][r]);
                      dRe[r][c] = sr; dRe[c][r] = sr; dIm[r][c] = si; dIm[c][r] = -si;
                    }
                  }

                  const { evals, evecsRe, evecsIm } = hermitianJacobiEigh(dRe, dIm, nB);
                  const qHat = reducedQHat(u, v, w);

                  // Precompute per-mode polarization & Hellmann-Feynman velocity
                  const modeInfo = [];
                  for (let b = 0; b < nB; b++) {
                    if (evals[b] <= 1.0) { modeInfo.push(null); continue; }
                    const freq = Math.sqrt(evals[b]);
                    const er = evecsRe[b], ei = evecsIm[b];
                    let vx = 0, vy = 0, vz = 0;
                    for (let r = 0; r < nB; r++) {
                      const err = er[r], eir = ei[r];
                      let txr = 0, txi = 0, tyr = 0, tyi = 0, tzr = 0, tzi = 0;
                      for (let c = 0; c < nB; c++) {
                        const erc = er[c], eic = ei[c];
                        txr += dxRe[r][c] * erc - dxIm[r][c] * eic;
                        txi += dxRe[r][c] * eic + dxIm[r][c] * erc;
                        tyr += dyRe[r][c] * erc - dyIm[r][c] * eic;
                        tyi += dyRe[r][c] * eic + dyIm[r][c] * erc;
                        if (!is2D) {
                          tzr += dzRe[r][c] * erc - dzIm[r][c] * eic;
                          tzi += dzRe[r][c] * eic + dzIm[r][c] * erc;
                        }
                      }
                      vx += err * txr + eir * txi;
                      vy += err * tyr + eir * tyi;
                      if (!is2D) vz += err * tzr + eir * tzi;
                    }
                    const vgMs = (Math.hypot(vx, vy, vz) / (2 * freq)) * CM1_PER_AINV_TO_MS;
                    // Eigenvector polarization: z-share & longitudinal projection onto 1st-BZ qHat
                    let zTot = 0, lTot = 0, tot = 0;
                    for (let a = 0; a < nB; a += 3) {
                      const wx = er[a] * er[a] + ei[a] * ei[a];
                      const wy = er[a + 1] * er[a + 1] + ei[a + 1] * ei[a + 1];
                      const wz = er[a + 2] * er[a + 2] + ei[a + 2] * ei[a + 2];
                      tot += wx + wy + wz;
                      zTot += wz;
                      const lr = er[a] * qHat[0] + er[a + 1] * qHat[1] + er[a + 2] * qHat[2];
                      const li = ei[a] * qHat[0] + ei[a + 1] * qHat[1] + ei[a + 2] * qHat[2];
                      lTot += lr * lr + li * li;
                    }
                    modeInfo.push({ b, freq, vgMs, zSh: tot > 1e-12 ? zTot / tot : 0.33, lSh: tot > 1e-12 ? lTot / tot : 0.33 });
                  }

                  // Classify 3 acoustic modes (0..2) into ZA / TA / LA cleanly at this BZ point
                  const acM = modeInfo.slice(0, 3).filter(Boolean);
                  if (acM.length === 3) {
                    const za = acM.slice().sort((a, b) => b.zSh - a.zSh)[0];
                    addPt("ZA", za.freq, za.vgMs, za.b);
                    const rem = acM.filter(x => x !== za).sort((a, b) => b.lSh - a.lSh);
                    addPt("LA", rem[0].freq, rem[0].vgMs, rem[0].b);
                    addPt("TA", rem[1].freq, rem[1].vgMs, rem[1].b);
                  } else {
                    acM.forEach(m => addPt(m.zSh > 0.5 ? "ZA" : (m.lSh > 0.5 ? "LA" : "TA"), m.freq, m.vgMs, m.b));
                  }
                  // Classify optical modes (3..nB-1) into ZO / LO / TO
                  for (let b = 3; b < nB; b++) {
                    const m = modeInfo[b];
                    if (!m) continue;
                    const fam = m.zSh > 0.50 ? "ZO" : (m.lSh >= 0.45 ? "LO" : "TO");
                    addPt(fam, m.freq, m.vgMs, b);
                  }
                }
              }
            }
            out.isFullBz = true;
            out.method = `hellmann_feynman_bz_${Mx}x${My}${is2D ? "" : `x${Mz}`}`;
          }
        }
      }
    }

    // Merge spline k-path points (captures exact low-frequency sound speed limit & serves as full fallback!)
    out.pathPoints = pathPts;
    out.pathByFamily = { LA: [], TA: [], ZA: [], ZO: [], LO: [], TO: [] };
    for (const p of pathPts) {
      const fKey = VG_FAMILY_STYLE[p.fam] ? p.fam : "TO";
      out.pathByFamily[fKey].push(p);
      if (!out.isFullBz || p.freqCm1 < 35) addPt(fKey, p.freqCm1, p.vgMs, p.branchIdx);
    }

    return out;
  }

  // Debye function D_3(x) = (3/x^3) * int_0^x (t^4 e^t / (e^t - 1)^2) dt -> returns Cv / (3 N R)
  function debyeCvRatio(x) {
    if (x <= 1e-4) return 1.0;
    if (x > 60) return (4 * Math.PI ** 4) / (5 * x * x * x);
    const nSteps = 64;
    const h = x / nSteps;
    let sum = 0;
    for (let k = 1; k <= nSteps; k++) {
      const t = k * h;
      const w = (k === nSteps) ? 0.5 : 1.0;
      const em = Math.exp(-t);
      const denom = 1 - em;
      const val = (t * t * t * t * em) / (denom * denom);
      sum += w * val;
    }
    return Math.min(1.0, (3 / (x * x * x)) * sum * h);
  }

  function invertDebyeTemp(cvPerAtomOver3R, T) {
    if (!Number.isFinite(cvPerAtomOver3R) || cvPerAtomOver3R <= 0.002 || cvPerAtomOver3R >= 0.996 || T <= 1) return NaN;
    let lo = 0.01, hi = 40.0;
    for (let it = 0; it < 42; it++) {
      const mid = 0.5 * (lo + hi);
      if (debyeCvRatio(mid) > cvPerAtomOver3R) lo = mid;
      else hi = mid;
    }
    return 0.5 * (lo + hi) * T;
  }

  function computeCastepPhononAnalysis(dataset, opts = {}) {
    if (!dataset) return null;
    const meta = dataset.meta || {};
    const dispPhon = dataset.dispPhon;
    const dosPhon = dataset.dosPhon || dispPhon;
    const refPhon = dispPhon || dosPhon;
    if (!refPhon) return null;

    const nIons = refPhon.nIons || meta.nIons || 1;
    const nBranches = refPhon.nBranches || nIons * 3;
    const ions = refPhon.ions || [];
    const speciesOrder = [];
    ions.forEach(ion => { if (!speciesOrder.includes(ion.el)) speciesOrder.push(ion.el); });

    const sigmaCm1 = Math.max(1.0, Math.min(40.0, opts.sigmaCm1 || PHON_STATE.sigmaCm1 || 8.0));
    const irFwhmCm1 = Math.max(1.5, Math.min(40.0, opts.irFwhmCm1 || PHON_STATE.irFwhmCm1 || 8.0));
    const tMaxK = Math.max(300, Math.min(2000, opts.tMaxK || PHON_STATE.tMaxK || 1000));
    const tRefK = Math.max(10, Math.min(tMaxK, opts.tRefK || PHON_STATE.tRefK || 298));

    // 1) Ordered Dispersion Path
    const disp = dispPhon ? buildOrderedDispersionPath(dispPhon, meta.crystalSystem) : null;

    // 2) Global frequency bounds & Dynamical Stability check across ALL q-points
    let fMinCm1 = Infinity, fMaxCm1 = -Infinity;
    let minQInfo = null;
    const allQ = [...(dispPhon?.qPoints || []), ...(dosPhon && dosPhon !== dispPhon ? dosPhon.qPoints : [])];
    for (const q of allQ) {
      for (let b = 0; b < q.freqsCm1.length; b++) {
        const f = q.freqsCm1[b];
        if (f < fMinCm1) { fMinCm1 = f; minQInfo = { qFrac: q.qFrac, mode: b + 1 }; }
        if (f > fMaxCm1) fMaxCm1 = f;
      }
    }
    if (!Number.isFinite(fMinCm1)) { fMinCm1 = 0; fMaxCm1 = 500; }

    let stabilityLabel = "Dynamically Stable";
    let stabilityTone = "good";
    if (fMinCm1 <= -15.0) {
      stabilityLabel = "Dynamically Unstable (Imaginary)";
      stabilityTone = "bad";
    } else if (fMinCm1 <= -2.0) {
      stabilityLabel = "Minor Acoustic Softening";
      stabilityTone = "warn";
    }

    // Acoustic–Optical gap & Global Phonon Band Gap
    let maxAcousticCm1 = -Infinity, minOpticalCm1 = Infinity;
    for (const q of allQ) {
      for (let b = 0; b < Math.min(3, q.freqsCm1.length); b++) {
        if (q.freqsCm1[b] > maxAcousticCm1) maxAcousticCm1 = q.freqsCm1[b];
      }
      for (let b = 3; b < q.freqsCm1.length; b++) {
        if (q.freqsCm1[b] < minOpticalCm1) minOpticalCm1 = q.freqsCm1[b];
      }
    }
    const acousticOpticalGapCm1 = (nBranches > 3 && minOpticalCm1 > maxAcousticCm1) ? (minOpticalCm1 - maxAcousticCm1) : 0;

    // Scan for largest full phonon band gap between consecutive sorted branches
    let maxPhononGap = { gapCm1: 0, loCm1: 0, hiCm1: 0, between: "" };
    if (nBranches >= 2) {
      for (let b = 0; b < nBranches - 1; b++) {
        let hiB = -Infinity, loNext = Infinity;
        for (const q of allQ) {
          if (q.freqsCm1[b] > hiB) hiB = q.freqsCm1[b];
          if (q.freqsCm1[b + 1] < loNext) loNext = q.freqsCm1[b + 1];
        }
        const g = loNext - hiB;
        if (g > maxPhononGap.gapCm1 && hiB > 5) {
          maxPhononGap = { gapCm1: g, loCm1: hiB, hiCm1: loNext, between: `Mode ${b + 1}–${b + 2}` };
        }
      }
    }

    // 3) Exact BZ-Weighted Total DOS, Species PDOS & In-Plane/Out-of-Plane PDOS
    const dosQ = dosPhon.qPoints;
    const rawWSum = dosQ.reduce((s, q) => s + (q.weight > 0 ? q.weight : 0), 0);
    const zeroGammaCount = dosQ.filter(q => q.weight === 0 && norm3(q.qFrac) < 1e-5).length;
    const remW = (rawWSum > 0.5 && rawWSum < 0.9999 && zeroGammaCount > 0) ? (1.0 - rawWSum) / zeroGammaCount : 0;
    const effWeights = dosQ.map(q => {
      if (q.weight > 0) return q.weight;
      if (remW > 0 && norm3(q.qFrac) < 1e-5) return remW;
      return rawWSum <= 0 ? (1.0 / dosQ.length) : 0;
    });
    const normWSum = effWeights.reduce((s, w) => s + w, 0) || 1.0;
    const weightsNorm = effWeights.map(w => w / normWSum);

    const gridMin = Math.min(0, Math.floor(fMinCm1 / 10) * 10 - 15);
    const gridMax = Math.ceil((fMaxCm1 + sigmaCm1 * 3.5) / 10) * 10;
    const nGrid = 360;
    const dfGrid = (gridMax - gridMin) / (nGrid - 1);
    const freqGridCm1 = Array.from({ length: nGrid }, (_, k) => gridMin + k * dfGrid);

    const dosTotal = new Float64Array(nGrid);
    const dosXY = new Float64Array(nGrid);
    const dosZ = new Float64Array(nGrid);
    const dosSpecies = {};
    speciesOrder.forEach(sp => { dosSpecies[sp] = new Float64Array(nGrid); });

    const invSigSqrt2Pi = 1.0 / (sigmaCm1 * Math.sqrt(2 * Math.PI));
    const twoSig2 = 2 * sigmaCm1 * sigmaCm1;
    const halfWin = Math.ceil((4.0 * sigmaCm1) / dfGrid);

    let sumW2 = 0, totWeightPos = 0, totalZShare = 0;

    for (let qi = 0; qi < dosQ.length; qi++) {
      const q = dosQ[qi];
      const wq = weightsNorm[qi];
      if (wq <= 0) continue;
      for (let b = 0; b < q.freqsCm1.length; b++) {
        const f0 = q.freqsCm1[b];
        if (f0 > 1.0) {
          sumW2 += wq * f0 * f0;
          totWeightPos += wq;
        }
        // Compute species & directional fractions from eigenvectors
        const spFrac = {};
        speciesOrder.forEach(sp => { spFrac[sp] = 0; });
        let xyF = 2 / 3, zF = 1 / 3;
        const evMode = q.eigenvectors && q.eigenvectors[b];
        if (evMode) {
          let tot = 0, xy = 0, z = 0;
          for (let a = 0; a < ions.length; a++) {
            const it = evMode[a];
            if (!it) continue;
            tot += it.wTot; xy += it.wXY; z += it.wZ;
            spFrac[ions[a].el] += it.wTot;
          }
          if (tot > 1e-12) {
            xyF = xy / tot; zF = z / tot;
            speciesOrder.forEach(sp => { spFrac[sp] /= tot; });
          }
        } else {
          speciesOrder.forEach(sp => { spFrac[sp] = 1 / Math.max(1, speciesOrder.length); });
        }
        totalZShare += wq * zF;

        const cIdx = Math.round((f0 - gridMin) / dfGrid);
        const lo = Math.max(0, cIdx - halfWin);
        const hi = Math.min(nGrid - 1, cIdx + halfWin);
        for (let k = lo; k <= hi; k++) {
          const d = freqGridCm1[k] - f0;
          const g = wq * invSigSqrt2Pi * Math.exp(-(d * d) / twoSig2);
          dosTotal[k] += g;
          dosXY[k] += g * xyF;
          dosZ[k] += g * zF;
          for (const sp of speciesOrder) dosSpecies[sp][k] += g * spFrac[sp];
        }
      }
    }

    // High-T second-moment Debye temperature Theta_D(infinity) = (hbar / k_B) * sqrt(5/3 * <omega^2>)
    const meanF2 = totWeightPos > 0 ? sumW2 / totWeightPos : 0;
    const debyeInfK = (Math.sqrt((5 / 3) * meanF2) * CM1_TO_EV) / KB_EV_PER_K;

    // 4) Exact Harmonic Thermodynamics Curves (0 K -> tMaxK) directly from weighted q-mesh
    const evalThermoAtT = (T) => {
      let zpe = 0, E = 0, F = 0, S = 0, Cv = 0, activeModeW = 0;
      for (let qi = 0; qi < dosQ.length; qi++) {
        const wq = weightsNorm[qi];
        if (wq <= 0) continue;
        const freqs = dosQ[qi].freqsCm1;
        for (let b = 0; b < freqs.length; b++) {
          const nu = freqs[b];
          if (nu <= 1.0) continue;
          activeModeW += wq;
          const hw = nu * CM1_TO_EV;
          zpe += wq * 0.5 * hw;
          if (T <= 0.5) {
            E += wq * 0.5 * hw;
            F += wq * 0.5 * hw;
            continue;
          }
          const x = hw / (KB_EV_PER_K * T);
          if (x > 80) {
            E += wq * 0.5 * hw;
            F += wq * 0.5 * hw;
          } else {
            const ex = Math.exp(x);
            const em = Math.exp(-x);
            const bose = 1.0 / (ex - 1.0);
            E += wq * hw * (0.5 + bose);
            F += wq * (0.5 * hw + KB_EV_PER_K * T * Math.log(1.0 - em));
            S += wq * KB_EV_PER_K * (x * bose - Math.log(1.0 - em)) * EV_PER_K_TO_J_MOL_K;
            Cv += wq * KB_EV_PER_K * (x * x * ex / ((ex - 1.0) * (ex - 1.0))) * EV_PER_K_TO_J_MOL_K;
          }
        }
      }
      // Normalize by active vibrational mode weight so high-T Debye temperature converges cleanly to Theta_D(inf)
      const cvRatio = activeModeW > 0 ? Cv / (activeModeW * R_GAS_J_MOL_K) : 0;
      const debyeT = invertDebyeTemp(cvRatio, T);
      return {
        T, zpeEv: zpe, eEv: E, fEv: F,
        eKjMol: E * EV_TO_KJ_MOL, fKjMol: F * EV_TO_KJ_MOL,
        sJmolK: S, cvJmolK: Cv,
        cvKbAtom: Cv / (nIons * R_GAS_J_MOL_K),
        debyeK: debyeT
      };
    };

    const nT = 101;
    const thermoCurve = [];
    for (let k = 0; k < nT; k++) {
      const T = (k / (nT - 1)) * tMaxK;
      thermoCurve.push(evalThermoAtT(T));
    }
    const thermoRef = evalThermoAtT(tRefK);
    const thermo298 = evalThermoAtT(298.0);
    const thermoTableTemps = [0, 50, 100, 150, 200, 250, 298, 300, 400, 500, 600, 800, 1000]
      .filter(t => t <= tMaxK + 1)
      .map(t => evalThermoAtT(t));

    // 5) Zone-Center (Gamma) Modes, LO-TO Splitting & Lorentzian IR / Raman Spectrum
    const gammaEntryA = disp?.gammaEntries?.[0] || allQ.find(q => norm3(q.qFrac) < 1e-5) || refPhon.qPoints[0];
    const gammaEntryB = disp?.gammaEntries?.[1] || null;
    const gammaModes = [];

    if (gammaEntryA) {
      for (let b = 0; b < gammaEntryA.freqsCm1.length; b++) {
        const freq = gammaEntryA.freqsCm1[b];
        const freqB = gammaEntryB ? gammaEntryB.freqsCm1[b] : NaN;
        const irVal = gammaEntryA.ir[b];
        const ramanVal = gammaEntryA.raman[b];

        // Species composition & In-Plane (xy) vs Out-of-Plane (z) polarization
        const spPct = {};
        speciesOrder.forEach(sp => { spPct[sp] = 0; });
        let xyPct = 66.7, zPct = 33.3;
        const evM = gammaEntryA.eigenvectors && gammaEntryA.eigenvectors[b];
        if (evM) {
          let tot = 0, xy = 0, z = 0;
          for (let a = 0; a < ions.length; a++) {
            const it = evM[a];
            if (!it) continue;
            tot += it.wTot; xy += it.wXY; z += it.wZ;
            spPct[ions[a].el] += it.wTot;
          }
          if (tot > 1e-12) {
            xyPct = (xy / tot) * 100;
            zPct = (z / tot) * 100;
            speciesOrder.forEach(sp => { spPct[sp] = (spPct[sp] / tot) * 100; });
          }
        }
        const isAc = b < 3 && Math.abs(freq) < 25;
        let charLabel = "";
        if (isAc) {
          charLabel = zPct > 65 ? "Acoustic (ZA / Out-of-Plane)" : "Acoustic (TA/LA / In-Plane)";
        } else {
          charLabel = zPct > 65 ? "Optical A₁-like (Out-of-Plane z)" : (xyPct > 65 ? "Optical E-like (In-Plane xy)" : "Optical Mixed (xy + z)");
        }

        // Detect LO-TO partner pair (adjacent optical modes within 12 cm^-1 with same polarization)
        gammaModes.push({
          mode: b + 1,
          freqCm1: freq,
          freqThz: freq * CM1_TO_THZ,
          freqMeV: freq * CM1_TO_MEV,
          freqDirBCm1: freqB,
          ir: irVal,
          raman: ramanVal,
          isAcoustic: isAc,
          xyPct,
          zPct,
          spPct,
          character: charLabel
        });
      }
    }

    // Estimate LO-TO splitting at Gamma for polar optical E doublets (split between modes with strong IR > 0.05)
    let maxLoToSplitCm1 = 0;
    for (let k = 3; k + 1 < gammaModes.length; k++) {
      const m1 = gammaModes[k], m2 = gammaModes[k + 1];
      if (m1.xyPct > 65 && m2.xyPct > 65 && (m1.ir > 0.05 || m2.ir > 0.05)) {
        const diff = Math.abs(m2.freqCm1 - m1.freqCm1);
        if (diff > 0.2 && diff < 35 && diff > maxLoToSplitCm1) maxLoToSplitCm1 = diff;
      }
    }

    // Lorentzian broadened IR & Raman spectra on [0, fMax + 45 cm^-1]
    const irGridMax = Math.ceil((fMaxCm1 + 45) / 20) * 20;
    const nIr = 360;
    const irFreqCm1 = Array.from({ length: nIr }, (_, k) => (k / (nIr - 1)) * irGridMax);
    const irSpec = new Float64Array(nIr);
    const ramanSpec = new Float64Array(nIr);
    const hwhm = irFwhmCm1 * 0.5;
    let hasIrPeaks = false, hasRamanPeaks = false;
    let maxIrMode = null;

    for (const gm of gammaModes) {
      if (gm.freqCm1 < 10) continue;
      if (Number.isFinite(gm.ir) && gm.ir > 1e-4) {
        hasIrPeaks = true;
        if (!maxIrMode || gm.ir > maxIrMode.ir) maxIrMode = gm;
        for (let k = 0; k < nIr; k++) {
          const d = irFreqCm1[k] - gm.freqCm1;
          irSpec[k] += gm.ir * (hwhm * hwhm) / (d * d + hwhm * hwhm);
        }
      }
      if (Number.isFinite(gm.raman) && gm.raman > 1e-4) {
        hasRamanPeaks = true;
        for (let k = 0; k < nIr; k++) {
          const d = irFreqCm1[k] - gm.freqCm1;
          ramanSpec[k] += gm.raman * (hwhm * hwhm) / (d * d + hwhm * hwhm);
        }
      }
    }

    // Group velocity summary + Full-BZ Hellmann-Feynman v_g(omega) (cached per dataset!)
    if (!dataset._bzVgCache) {
      dataset._bzVgCache = computeFullBzGroupVelocities(dosPhon, meta, disp);
    }
    const bzVg = dataset._bzVgCache;
    let maxOpticalVg = 0;
    if (disp && disp.segments) {
      for (const seg of disp.segments) {
        for (const br of seg.branches) {
          if (!br.isAcoustic && br.maxVgMs / 1000 > maxOpticalVg) maxOpticalVg = br.maxVgMs / 1000;
        }
      }
    }
    if (bzVg && bzVg.byFamily) {
      for (const f of ["ZO", "LO", "TO"]) {
        for (const p of bzVg.byFamily[f]) if (p.vgMs / 1000 > maxOpticalVg) maxOpticalVg = p.vgMs / 1000;
      }
    }

    // Born effective charge summary
    let maxAbsBornZ = NaN, bornNeutralityErr = NaN;
    if (meta.bornCharges && meta.bornCharges.length) {
      let mx = 0, sxx = 0, syy = 0, szz = 0;
      for (const bc of meta.bornCharges) {
        mx = Math.max(mx, Math.abs(bc.zInPlane), Math.abs(bc.zOutPlane));
        sxx += bc.tensor[0][0]; syy += bc.tensor[1][1]; szz += bc.tensor[2][2];
      }
      maxAbsBornZ = mx;
      bornNeutralityErr = Math.max(Math.abs(sxx), Math.abs(syy), Math.abs(szz));
    }
    const meanUiso = meta.adps && meta.adps.length
      ? meta.adps.reduce((s, a) => s + a.Uiso, 0) / meta.adps.length : NaN;

    return {
      dataset,
      meta,
      nIons,
      nBranches,
      speciesOrder,
      sigmaCm1,
      irFwhmCm1,
      tMaxK,
      tRefK,
      fMinCm1,
      fMaxCm1,
      minQInfo,
      stabilityLabel,
      stabilityTone,
      maxAcousticCm1,
      minOpticalCm1,
      acousticOpticalGapCm1,
      maxPhononGap,
      disp,
      dos: {
        freqGridCm1,
        total: Array.from(dosTotal),
        xy: Array.from(dosXY),
        z: Array.from(dosZ),
        species: Object.fromEntries(speciesOrder.map(sp => [sp, Array.from(dosSpecies[sp])])),
        zGlobalSharePct: (totalZShare / Math.max(1, nBranches)) * 100
      },
      debyeInfK,
      thermoCurve,
      thermoRef,
      thermo298,
      thermoTableTemps,
      gammaModes,
      maxLoToSplitCm1,
      irSpectrum: {
        freqCm1: irFreqCm1,
        ir: Array.from(irSpec),
        raman: Array.from(ramanSpec),
        hasIrPeaks,
        hasRamanPeaks,
        maxIrMode
      },
      maxOpticalVg,
      bzVg,
      maxAbsBornZ,
      bornNeutralityErr,
      meanUiso
    };
  }
  window.computeCastepPhononAnalysis = computeCastepPhononAnalysis;

  // ==========================================================================
  // 3. BUILT-IN 1-CLICK DEMO BENCHMARK (Janus MoSSe Monolayer DFPT Phonon)
  // ==========================================================================

  function generateMoSSePhononDemo() {
    const lattice = [
      [2.830367, -1.634113, 0.0],
      [0.0, 3.268225, 0.0],
      [0.0, 0.0, 18.752411]
    ];
    const recLattice = reciprocalLattice2Pi(lattice);
    const ions = [
      { idx: 1, u: 0.333333, v: 0.666667, w: 0.414754, el: "S", massAmu: 32.06 },
      { idx: 2, u: 0.333333, v: 0.666667, w: 0.587449, el: "Se", massAmu: 78.96 },
      { idx: 3, u: 0.0, v: 0.0, w: 0.497331, el: "Mo", massAmu: 95.94 }
    ];

    // Smooth analytic Janus MoSSe dispersion along Gamma -> K -> M -> Gamma
    const pathNodes = [[0, 0, 0], [1 / 3, 1 / 3, 0], [0.5, 0, 0], [0, 0, 0]];
    const segCounts = [16, 10, 14];
    const qFracs = [];
    for (let seg = 0; seg < 3; seg++) {
      const a = pathNodes[seg], b = pathNodes[seg + 1], n = segCounts[seg];
      for (let k = 0; k < n; k++) {
        const f = k / n;
        qFracs.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, 0]);
      }
    }
    qFracs.push([0, 0, 0]);

    const evalMoSSeBranches = (qx, qy) => {
      // Hexagonal BZ structure factor s2 = 0 at Gamma, 1 at K, 0.89 at M
      const th1 = 2 * Math.PI * qx, th2 = 2 * Math.PI * qy, th3 = 2 * Math.PI * (qx - qy);
      const s2 = Math.max(0, Math.min(1, (3 - Math.cos(th1) - Math.cos(th2) - Math.cos(th3)) / 4.5));
      const qMag = Math.sqrt(s2);
      const za = 132 * s2 + 12 * Math.pow(s2, 1.5);
      const ta = 152 * qMag - 10 * s2;
      const la = 188 * qMag + 6 * s2;
      const e2_1 = 200.8 + 18 * s2 - 6 * Math.sin(Math.PI * s2);
      const e2_2 = 201.9 + 26 * s2;
      const a1_1 = 284.0 - 16 * s2 + 8 * s2 * s2;
      const e1_1 = 338.8 + 10 * s2 - 5 * Math.cos(Math.PI * s2);
      const e1_2 = 342.5 + 14 * s2;
      const a1_2 = 428.0 - 34 * s2;
      return [za, ta, la, e2_1, e2_2, a1_1, e1_1, e1_2, a1_2];
    };

    // Representative eigenvectors per mode with realistic 3D directional components for branch tracking
    const makeEv = (qx, qy) => {
      const qc = qFracToCart([qx, qy, 0], recLattice);
      const qn = norm3(qc);
      const qxH = qn > 1e-6 ? qc[0] / qn : 1;
      const qyH = qn > 1e-6 ? qc[1] / qn : 0;
      const txH = -qyH, tyH = qxH;
      const templates = [
        { shares: [0.15, 0.38, 0.47], dir: [0, 0, 1], sgn: [1, 1, 1] },          // ZA
        { shares: [0.16, 0.37, 0.47], dir: [txH, tyH, 0], sgn: [1, 1, 1] },      // TA
        { shares: [0.16, 0.37, 0.47], dir: [qxH, qyH, 0], sgn: [1, 1, 1] },      // LA
        { shares: [0.28, 0.57, 0.15], dir: [txH, tyH, 0], sgn: [-1, 1, -1] },    // TO1
        { shares: [0.29, 0.56, 0.15], dir: [qxH, qyH, 0], sgn: [-1, 1, -1] },    // LO1
        { shares: [0.19, 0.60, 0.21], dir: [0, 0, 1], sgn: [1, -1, 1] },         // ZO1
        { shares: [0.56, 0.05, 0.39], dir: [txH, tyH, 0], sgn: [1, 1, -1] },     // TO2
        { shares: [0.55, 0.05, 0.40], dir: [qxH, qyH, 0], sgn: [1, 1, -1] },     // LO2
        { shares: [0.65, 0.02, 0.33], dir: [0, 0, 1], sgn: [-1, -1, 1] }         // ZO2
      ];
      return templates.map(t => t.shares.map((w, a) => {
        const amp = Math.sqrt(w) * t.sgn[a];
        const rx = amp * t.dir[0], ry = amp * t.dir[1], rz = amp * t.dir[2];
        return { wTot: w, wXY: rx * rx + ry * ry, wZ: rz * rz, vec: [rx, 0, ry, 0, rz, 0] };
      }));
    };
    const gammaIr = [0, 0, 0, 0.2504, 0.2340, 0.0014, 1.2671, 1.2836, 0.0057];

    const dispQ = qFracs.map((qf, idx) => ({
      qIdx: idx === qFracs.length - 1 ? 1 : idx + 1,
      qFrac: qf,
      weight: 1 / qFracs.length,
      qDir: idx === 0 ? [0.7071, 0.7071, 0] : (idx === qFracs.length - 1 ? [-1, 0, 0] : null),
      freqsCm1: evalMoSSeBranches(qf[0], qf[1]),
      ir: (idx === 0 || idx === qFracs.length - 1) ? gammaIr.slice() : new Array(9).fill(NaN),
      raman: new Array(9).fill(NaN),
      eigenvectors: makeEv(qf[0], qf[1])
    }));

    // 9x9 uniform Monkhorst-Pack mesh for accurate DOS & thermodynamics
    const dosQ = [];
    let qid = 1;
    const ng = 9;
    for (let ix = 0; ix < ng; ix++) {
      for (let iy = 0; iy < ng; iy++) {
        const qx = ix / ng, qy = iy / ng;
        dosQ.push({
          qIdx: qid++,
          qFrac: [qx, qy, 0],
          weight: 1 / (ng * ng),
          qDir: null,
          freqsCm1: evalMoSSeBranches(qx, qy),
          ir: (ix === 0 && iy === 0) ? gammaIr.slice() : new Array(9).fill(NaN),
          raman: new Array(9).fill(NaN),
          eigenvectors: makeEv(qx, qy)
        });
      }
    }

    const dispPhon = {
      kind: "phonon", role: "dispersion", filename: "MoSSe_PhonDisp.phonon (Demo)",
      nIons: 3, nBranches: 9, nWavevectors: dispQ.length, freqUnit: "cm-1",
      lattice, latticeParams: latticeParamsFromMatrix(lattice), recLattice,
      ions, formula: "SSeMo", hasIr: true, hasRaman: false, hasEigenvectors: true, qPoints: dispQ
    };
    const dosPhon = {
      kind: "phonon", role: "dos", filename: "MoSSe_PhonDOS.phonon (Demo)",
      nIons: 3, nBranches: 9, nWavevectors: dosQ.length, freqUnit: "cm-1",
      lattice, latticeParams: latticeParamsFromMatrix(lattice), recLattice,
      ions, formula: "SSeMo", hasIr: true, hasRaman: false, hasEigenvectors: true, qPoints: dosQ
    };

    return {
      key: "demo_mosse_phonon_dfpt",
      meta: {
        seed: "MoSSe_Phonon",
        title: "Janus MoSSe Monolayer — DFPT Phonon Benchmark",
        formula: "SSeMo", nIons: 3, nBranches: 9,
        lattice, latticeParams: latticeParamsFromMatrix(lattice), recLattice, ions,
        crystalSystem: "hexagonal",
        method: "linear response", dfptSolver: "AllBands (Gonze)", fineMethod: "interpolation",
        forceCutoffA: 9.37, loToSplitting: true, maxAsrCm1: 5.65,
        xcFunctional: "PBE", cutoffEv: 720, spaceGroup: "156: P3m1", totalTimeSec: 20818,
        bornCharges: [
          { el: "S", idx: 1, tensor: [[0.68145, 0.00005, 0.00022], [0.00013, 0.68175, 0.00004], [-0.00009, -0.00010, 0.05225]], zIso: 0.47182, zInPlane: 0.68160, zOutPlane: 0.05225 },
          { el: "Se", idx: 1, tensor: [[1.14363, 0.00003, -0.00027], [0.0, 1.14351, -0.00023], [0.00021, 0.00001, 0.07137]], zIso: 0.78617, zInPlane: 1.14357, zOutPlane: 0.07137 },
          { el: "Mo", idx: 1, tensor: [[-1.82508, -0.00008, 0.00004], [-0.00013, -1.82527, 0.00019], [-0.00012, 0.00009, -0.12362]], zIso: -1.25799, zInPlane: -1.82518, zOutPlane: -0.12362 }
        ],
        castepThermo: { zpeEv: 0.133246, rows: [{ T: 298.0, E: 0.259114, F: 0.021464, S: 76.946, Cv: 65.810 }] },
        adps: [
          { T: 298.0, el: "S", idx: 1, U11: 0.005847, U22: 0.005849, U33: 0.011513, U23: 0, U31: 0, U12: 0, Uiso: 0.007736, Biso: 0.6108 },
          { T: 298.0, el: "Se", idx: 1, U11: 0.005643, U22: 0.005652, U33: 0.011585, U23: 0, U31: 0, U12: 0, Uiso: 0.007627, Biso: 0.6022 },
          { T: 298.0, el: "Mo", idx: 1, U11: 0.003033, U22: 0.003037, U33: 0.011190, U23: 0, U31: 0, U12: 0, Uiso: 0.005753, Biso: 0.4543 }
        ],
        hasSeparateDisp: true, hasSeparateDos: true,
        loadedSources: ["MoSSe_PhonDisp.phonon (Demo)", "MoSSe_PhonDOS.phonon (Demo)", "MoSSe_PhonDOS.castep"]
      },
      dispPhon,
      dosPhon
    };
  }

  // ==========================================================================
  // 4. ACTIVE DATASET RESOLUTION (CastAn Active Job OR Standalone Upload/Demo)
  // ==========================================================================

  function getActivePhononDataset() {
    const studio = window.CASTEP_STUDIO_STATE;
    const job = studio && Array.isArray(studio.jobs)
      ? studio.jobs.find(j => j.id === studio.activeJobId) : null;
    if (job && job.phonon_data && !PHON_STATE._preferStandalone) return job.phonon_data;
    if (PHON_STATE.standaloneData) return PHON_STATE.standaloneData;
    if (job && job.phonon_data) return job.phonon_data;
    return null;
  }
  window.getActiveCastepPhononDataset = getActivePhononDataset;

  function extractPhononFromCastepJob(job) {
    if (!job) return null;
    const phonons = Array.isArray(job.phonon_files) ? job.phonon_files : [];
    const casteps = Array.isArray(job.phonon_casteps) ? [...job.phonon_casteps] : [];
    if (job.castep_text && /Phonon Parameters|Born Effective Charges|Zero-point energy/i.test(job.castep_text)) {
      if (!casteps.some(c => c.filename === `${job.seed || "Phonon"}.castep`)) {
        casteps.push({ text: job.castep_text, filename: `${job.seed || "Phonon"}.castep` });
      }
    }
    if (!phonons.length && !casteps.length) return null;
    const merged = mergeCastepPhononSources({
      seed: job.seed || job.material || "Phonon",
      title: job.title || `${job.seed || "CASTEP"} Phonon`,
      phonons,
      casteps,
      paramFile: job.param_text ? `${job.seed || "Phonon"}.param` : "",
      cellFile: job.cell_text ? `${job.seed || "Phonon"}.cell` : ""
    });
    if (merged) {
      job.phonon_data = merged;
      job.has_phonon = true;
    }
    return merged;
  }
  window.extractPhononFromCastepJob = extractPhononFromCastepJob;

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

  function drawAxes(ctx, box, cfg, st) {
    const { px, py, pw, ph, xMin, xMax, yMin, yMax, title, xLabel, yLabel, customXTicks, hideYTickLabels, hideYLabel } = cfg;
    const font = st.fontFamily || "Times New Roman, Times, serif";
    const ink = st.inkColor || "#0f172a";
    const bw = st.borderWidth || 1.4;
    const tDir = st.tickDir === "out" ? -1 : 1;
    const tLen = st.tickLength || 5;
    const xTicks = customXTicks ? customXTicks.map(t => t.val) : niceTicks(xMin, xMax, 5);
    const yTicks = niceTicks(yMin, yMax, 5);
    const sx = x => px + ((x - xMin) / Math.max(1e-12, xMax - xMin)) * pw;
    const sy = y => py + ph - ((y - yMin) / Math.max(1e-12, yMax - yMin)) * ph;

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(px, py, pw, ph);

    if (st.gridMode && st.gridMode !== "none") {
      ctx.save();
      ctx.strokeStyle = st.gridMode === "medium" ? "rgba(148,163,184,0.34)" : "rgba(148,163,184,0.20)";
      ctx.lineWidth = 0.8;
      ctx.setLineDash([3, 3]);
      if (!customXTicks) {
        for (const tx of xTicks) {
          const cx = sx(tx);
          if (cx > px + 1 && cx < px + pw - 1) {
            ctx.beginPath(); ctx.moveTo(cx, py); ctx.lineTo(cx, py + ph); ctx.stroke();
          }
        }
      }
      for (const ty of yTicks) {
        const cy = sy(ty);
        if (cy > py + 1 && cy < py + ph - 1) {
          ctx.beginPath(); ctx.moveTo(px, cy); ctx.lineTo(px + pw, cy); ctx.stroke();
        }
      }
      ctx.restore();
    }

    // Solid vertical high-symmetry gridlines for q-paths
    if (customXTicks) {
      ctx.save();
      ctx.strokeStyle = "rgba(100,116,139,0.55)";
      ctx.lineWidth = 0.9;
      for (const ct of customXTicks) {
        const cx = sx(ct.val);
        if (cx > px + 1 && cx < px + pw - 1) {
          ctx.beginPath(); ctx.moveTo(cx, py); ctx.lineTo(cx, py + ph); ctx.stroke();
        }
      }
      ctx.restore();
    }

    const finishFrame = () => {
      ctx.save();
      ctx.strokeStyle = ink;
      ctx.lineWidth = bw;
      ctx.strokeRect(px, py, pw, ph);

      // X ticks
      ctx.fillStyle = ink;
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      if (customXTicks) {
        ctx.font = `bold ${(st.tickSize || 11) + 0.5}px ${font}`;
        for (const ct of customXTicks) {
          const cx = sx(ct.val);
          if (cx < px - 1 || cx > px + pw + 1) continue;
          ctx.beginPath();
          ctx.moveTo(cx, py + ph); ctx.lineTo(cx, py + ph - tDir * tLen);
          ctx.moveTo(cx, py); ctx.lineTo(cx, py + tDir * tLen);
          ctx.stroke();
          ctx.fillText(ct.label, cx, py + ph + (tDir < 0 ? tLen + 4 : 5));
        }
      } else {
        ctx.font = `${st.tickSize || 11}px ${font}`;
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
      }

      // Y ticks
      ctx.font = `${st.tickSize || 11}px ${font}`;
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
        if (!hideYTickLabels) ctx.fillText(fmtTickVal(ty, ySpan), px - (tDir < 0 ? tLen + 4 : 5), cy);
      }

      const wgt = st.boldAxes ? "bold " : "";
      ctx.font = `${wgt}${st.axisLabelSize || 12}px ${font}`;
      if (xLabel) {
        ctx.textAlign = "center";
        ctx.textBaseline = "bottom";
        ctx.fillText(xLabel, px + pw * 0.5, box.y + box.h - 4);
      }
      if (yLabel && !hideYLabel) {
        ctx.save();
        ctx.translate(box.x + 15, py + ph * 0.5);
        ctx.rotate(-Math.PI / 2);
        ctx.textAlign = "center";
        ctx.textBaseline = "top";
        ctx.fillText(yLabel, 0, 0);
        ctx.restore();
      }
      if (title) {
        ctx.font = `bold ${st.titleSize || 13}px ${font}`;
        ctx.textAlign = "center";
        ctx.textBaseline = "top";
        ctx.fillText(title, px + pw * 0.5, box.y + 6);
      }
      ctx.restore();
    };
    return { sx, sy, finishFrame };
  }

  function drawPolylineClipped(ctx, xs, ys, sx, sy, color, lw, dash, alpha, sampleTarget, px, py, pw, ph) {
    const pts = [];
    ctx.save();
    ctx.beginPath(); ctx.rect(px, py, pw, ph); ctx.clip();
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

  function drawSmartLegend(ctx, px, py, pw, ph, items, screenPts, st, prefer = "tr") {
    if (typeof isPlotLegendVisible === "function" && !isPlotLegendVisible("castep-phonon-main-canvas")) return null;
    if (!items || !items.length) return null;
    const font = st.fontFamily || "Times New Roman, Times, serif";
    const fSize = Math.max(9.5, (st.legendSize || 10.5));
    ctx.save();
    ctx.font = `bold ${fSize}px ${font}`;
    const lineH = Math.round(fSize * 1.48);
    let maxW = 0;
    for (const it of items) { const w = ctx.measureText(it.label).width; if (w > maxW) maxW = w; }
    const padX = 9, padY = 6, swW = 20, gap = 6;
    const boxW = Math.min(pw - 14, Math.ceil(padX * 2 + swW + gap + maxW + 2));
    const boxH = Math.ceil(padY * 2 + items.length * lineH);

    let pos = { x: px + pw - boxW - 8, y: py + 8 };
    if (window.PlotLegendPlacer && typeof window.PlotLegendPlacer.findBestPos === "function") {
      pos = window.PlotLegendPlacer.findBestPos(px, py, pw, ph, boxW, boxH, screenPts, { pad: 7, prefer });
    }

    ctx.fillStyle = "rgba(255,255,255,0.92)";
    ctx.strokeStyle = "rgba(148,163,184,0.72)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(pos.x, pos.y, boxW, boxH, 4) : ctx.rect(pos.x, pos.y, boxW, boxH);
    ctx.fill(); ctx.stroke();

    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const ry = pos.y + padY + i * lineH + lineH * 0.5;
      const rx = pos.x + padX;
      ctx.save();
      if (it.kind === "dot") {
        ctx.fillStyle = it.color;
        ctx.beginPath(); ctx.arc(rx + swW * 0.5, ry, 3.6, 0, Math.PI * 2); ctx.fill();
      } else if (it.kind === "fill") {
        ctx.fillStyle = it.color; ctx.globalAlpha = 0.25;
        ctx.fillRect(rx, ry - 4.5, swW, 9);
        ctx.globalAlpha = 1; ctx.strokeStyle = it.color; ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.moveTo(rx, ry); ctx.lineTo(rx + swW, ry); ctx.stroke();
      } else {
        ctx.strokeStyle = it.color; ctx.lineWidth = it.lw || 2.0;
        if (it.dash) ctx.setLineDash(it.dash);
        ctx.beginPath(); ctx.moveTo(rx, ry); ctx.lineTo(rx + swW, ry); ctx.stroke();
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

  function drawStar5(ctx, cx, cy, r, color) {
    const inner = r * 0.44;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const ang = -Math.PI / 2 + (i * Math.PI) / 5;
      const rad = (i & 1) === 0 ? r : inner;
      const x = cx + Math.cos(ang) * rad;
      const y = cy + Math.sin(ang) * rad;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  }

  function renderCastepPhononCanvas(a) {
    const canvas = document.getElementById("castep-phonon-main-canvas");
    if (!canvas) return;
    const st = _getPlotStyle();
    const view = PHON_STATE.activeView || "dispersion";
    const unit = PHON_STATE.freqUnit || "cm1";
    const fSc = freqScale(unit);
    const fLbl = freqAxisLabel(unit);
    const fUnit = freqUnitText(unit);

    const parentW = canvas.parentElement ? Math.max(540, canvas.parentElement.clientWidth - 20) : 960;
    const width = Math.min(1380, Math.max(660, Math.floor(parentW)));
    const is2x2 = (view === "thermo");
    const height = is2x2 ? 645 : (view === "velocity" ? 685 : (view === "dispersion" ? 450 : 380));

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

    if (!a) {
      ctx.font = "600 14px Inter, sans-serif";
      ctx.fillStyle = "#64748b";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("Load CASTEP Phonon files (*_PhonDisp.phonon, *_PhonDOS.phonon, *.castep) or click MoSSe Phonon Demo.", width / 2, height / 2);
      ctx.restore();
      canvas._vpPanels = [];
      canvas._subPanelRects = [];
      return;
    }

    const viewKey = `phonon_${view}_${unit}_${PHON_STATE.colorMode}_${PHON_STATE.pdosMode}_${PHON_STATE.vgPathMode}_${PHON_STATE.vgUnit}_${PHON_STATE.vgBranchScope}_${PHON_STATE.vgFreqSource}`;
    const vpPanels = [];
    const subRects = [];
    const lw = st.lineWidth || 1.8;

    const applyVp = (panelKey, baseX, baseY, lockX = false) => {
      if (!window.PlotViewportEngine) return { xMin: baseX[0], xMax: baseX[1], yMin: baseY[0], yMax: baseY[1] };
      const vp = window.PlotViewportEngine.getViewport(canvas, viewKey, panelKey);
      const [xMin, xMax] = lockX ? baseX : window.PlotViewportEngine.applyRange(baseX[0], baseX[1], vp, "x");
      const [yMin, yMax] = window.PlotViewportEngine.applyRange(baseY[0], baseY[1], vp, "y");
      return { xMin, xMax, yMin, yMax };
    };

    const regPanel = (key, label, pngName, box, pbox, baseX, baseY, buildExactTable, lockX = false) => {
      vpPanels.push({ key, px: pbox.px, py: pbox.py, pw: pbox.pw, ph: pbox.ph, baseX, baseY, lockX });
      subRects.push({
        key, label, pngName,
        x: box.x, y: box.y, w: box.w, h: box.h,
        plotKey: "phonon", dataSubPart: key, buildExactTable
      });
    };

    const yLoBase = Math.min(0, Math.floor((a.fMinCm1 - 8) / 20) * 20) * fSc;
    const yHiBase = Math.ceil((a.fMaxCm1 * 1.08 + 10) / 20) * 20 * fSc;

    // ------------------------------------------------------------------------
    // VIEW 1: JOINT PHONON DISPERSION (LEFT 64%) + ALIGNED DOS / PDOS (RIGHT 36%)
    // ------------------------------------------------------------------------
    if (view === "dispersion") {
      const pad = 8, gap = 8;
      const leftW = Math.round((width - pad * 2 - gap) * 0.64);
      const rightW = width - pad * 2 - gap - leftW;
      const boxL = { x: pad, y: pad, w: leftW, h: height - pad * 2 };
      const boxR = { x: pad + leftW + gap, y: pad, w: rightW, h: height - pad * 2 };
      const topPad = 30, botPad = 42;
      const pboxL = { px: boxL.x + 68, py: boxL.y + topPad, pw: boxL.w - 80, ph: boxL.h - topPad - botPad };
      const pboxR = { px: boxR.x + 14, py: boxR.y + topPad, pw: boxR.w - 28, ph: boxR.h - topPad - botPad };

      // (a) Phonon Dispersion
      const disp = a.disp;
      const sMax = disp ? (disp.sArr[disp.sArr.length - 1] || 1) : 1;
      const baseXL = [0, sMax];
      const baseYL = [yLoBase, yHiBase];
      const rngL = applyVp("disp_bands", baseXL, baseYL);
      const customX = disp ? disp.symTicks.map(t => ({ val: t.s, label: t.label })) : null;

      const { sx: sxL, sy: syL, finishFrame: finL } = drawAxes(ctx, boxL, {
        ...pboxL, ...rngL,
        title: `(a) Phonon Dispersion — ${a.meta.formula || a.meta.seed}`,
        xLabel: "Wavevector Path q", yLabel: fLbl, customXTicks: customX
      }, st);

      const ptsL = [];
      const legL = [];
      if (disp) {
        // Optional shaded phonon band gap
        if (a.maxPhononGap.gapCm1 > 5) {
          ctx.save();
          ctx.beginPath(); ctx.rect(pboxL.px, pboxL.py, pboxL.pw, pboxL.ph); ctx.clip();
          const yTop = syL(a.maxPhononGap.hiCm1 * fSc), yBot = syL(a.maxPhononGap.loCm1 * fSc);
          ctx.fillStyle = "rgba(16, 185, 129, 0.08)";
          ctx.fillRect(pboxL.px, yTop, pboxL.pw, Math.max(0, yBot - yTop));
          ctx.restore();
        }
        // Horizontal zero line
        drawPolylineClipped(ctx, [baseXL[0], baseXL[1]], [0, 0], sxL, syL, "#475569", 1.0, [5, 4], 0.8, null, pboxL.px, pboxL.py, pboxL.pw, pboxL.ph);

        const cMode = PHON_STATE.colorMode || "ac_opt";
        for (const br of disp.branches) {
          const ys = br.freqsCm1.map(f => f * fSc);
          if (cMode === "ac_opt") {
            const col = br.isAcoustic ? "#1d4ed8" : "#dc2626";
            drawPolylineClipped(ctx, disp.sArr, ys, sxL, syL, col, lw, null, 0.94, ptsL, pboxL.px, pboxL.py, pboxL.pw, pboxL.ph);
          } else {
            // Segment-by-segment coloring by species or polarization
            ctx.save();
            ctx.beginPath(); ctx.rect(pboxL.px, pboxL.py, pboxL.pw, pboxL.ph); ctx.clip();
            ctx.lineWidth = lw * 1.05;
            for (let k = 0; k < disp.sArr.length - 1; k++) {
              let col = "#1d4ed8";
              if (cMode === "species") {
                col = PHON_PALETTE[br.domSpeciesIdx[k] % PHON_PALETTE.length];
              } else {
                const zf = 0.5 * (br.zShare[k] + br.zShare[k + 1]);
                col = zf > 0.60 ? "#d97706" : (zf < 0.35 ? "#1d4ed8" : "#7c3aed");
              }
              const x1 = sxL(disp.sArr[k]), y1 = syL(ys[k]);
              const x2 = sxL(disp.sArr[k + 1]), y2 = syL(ys[k + 1]);
              ctx.strokeStyle = col;
              ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
              ptsL.push([x1, y1]);
            }
            ctx.restore();
          }
        }
        if (cMode === "ac_opt") {
          legL.push({ label: "Acoustic (ZA/TA/LA)", color: "#1d4ed8", lw });
          legL.push({ label: "Optical Branches", color: "#dc2626", lw });
        } else if (cMode === "species") {
          disp.speciesOrder.slice(0, 5).forEach((sp, k) => legL.push({ label: `${sp}-dominant`, color: PHON_PALETTE[k % PHON_PALETTE.length], lw }));
        } else {
          legL.push({ label: "In-Plane (xy)", color: "#1d4ed8", lw });
          legL.push({ label: "Out-of-Plane (z)", color: "#d97706", lw });
          legL.push({ label: "Mixed (xy + z)", color: "#7c3aed", lw });
        }
      }
      finL();
      drawSmartLegend(ctx, pboxL.px, pboxL.py, pboxL.pw, pboxL.ph, legL, ptsL, st, "tr");
      regPanel("disp_bands", "(a) Phonon Dispersion", "CASTEP_Phonon_Dispersion.png", boxL, pboxL, baseXL, baseYL, () => ({
        title: `Phonon Dispersion (${fUnit})`,
        headers: disp ? ["q_path (A^-1)", "qx", "qy", "qz", ...disp.branches.map(b => `Mode_${b.idx + 1} (${fUnit})`)] : ["q_path"],
        rows: disp ? disp.ordered.map((q, k) => [disp.sArr[k], q.qFrac[0], q.qFrac[1], q.qFrac[2], ...disp.branches.map(b => b.freqsCm1[k] * fSc)]) : []
      }));

      // (b) Side-Aligned Phonon DOS & Species PDOS (shares Y axis with Dispersion when not independently zoomed!)
      const dos = a.dos;
      const fGridScaled = dos.freqGridCm1.map(f => f * fSc);
      const maxDos = Math.max(...dos.total, 1e-6);
      const baseXR = [0, maxDos * 1.16];
      const baseYR = [rngL.yMin, rngL.yMax]; // Lock Y bounds cleanly to left dispersion panel!
      const rngR = applyVp("disp_dos", baseXR, baseYR);

      const isPolarPdos = PHON_STATE.pdosMode === "polar";
      const { sx: sxR, sy: syR, finishFrame: finR } = drawAxes(ctx, boxR, {
        ...pboxR, ...rngR,
        title: isPolarPdos ? "(b) Directional PDOS (xy vs. z)" : "(b) Phonon DOS & PDOS",
        xLabel: `DOS (states / ${fUnit})`, yLabel: "", hideYTickLabels: true, hideYLabel: true
      }, st);

      const ptsR = [];
      const legR = [];
      // Shaded Total DOS fill
      ctx.save();
      ctx.beginPath(); ctx.rect(pboxR.px, pboxR.py, pboxR.pw, pboxR.ph); ctx.clip();
      ctx.beginPath();
      ctx.moveTo(sxR(0), syR(fGridScaled[0]));
      for (let k = 0; k < fGridScaled.length; k++) ctx.lineTo(sxR(dos.total[k]), syR(fGridScaled[k]));
      ctx.lineTo(sxR(0), syR(fGridScaled[fGridScaled.length - 1]));
      ctx.closePath();
      ctx.fillStyle = "rgba(15, 23, 42, 0.08)";
      ctx.fill();
      ctx.restore();

      drawPolylineClipped(ctx, dos.total, fGridScaled, sxR, syR, "#0f172a", Math.max(1.9, lw * 1.05), null, 0.96, ptsR, pboxR.px, pboxR.py, pboxR.pw, pboxR.ph);
      legR.push({ label: "Total DOS", color: "#0f172a", kind: "fill" });
      if (isPolarPdos) {
        drawPolylineClipped(ctx, dos.xy, fGridScaled, sxR, syR, "#1d4ed8", Math.max(1.5, lw * 0.95), null, 0.92, ptsR, pboxR.px, pboxR.py, pboxR.pw, pboxR.ph);
        drawPolylineClipped(ctx, dos.z, fGridScaled, sxR, syR, "#d97706", Math.max(1.5, lw * 0.95), null, 0.92, ptsR, pboxR.px, pboxR.py, pboxR.pw, pboxR.ph);
        legR.push({ label: `In-Plane xy (${(100 - dos.zGlobalSharePct).toFixed(0)}%)`, color: "#1d4ed8", lw: 1.7 });
        legR.push({ label: `Out-of-Plane z (${dos.zGlobalSharePct.toFixed(0)}%)`, color: "#d97706", lw: 1.7 });
      } else {
        a.speciesOrder.slice(0, 5).forEach((sp, k) => {
          const col = PHON_PALETTE[k % PHON_PALETTE.length];
          drawPolylineClipped(ctx, dos.species[sp], fGridScaled, sxR, syR, col, Math.max(1.4, lw * 0.9), null, 0.9, ptsR, pboxR.px, pboxR.py, pboxR.pw, pboxR.ph);
          legR.push({ label: `${sp} PDOS`, color: col, lw: 1.6 });
        });
      }
      drawPolylineClipped(ctx, [0, rngR.xMax], [0, 0], sxR, syR, "#475569", 1.0, [5, 4], 0.8, null, pboxR.px, pboxR.py, pboxR.pw, pboxR.ph);
      finR();
      drawSmartLegend(ctx, pboxR.px, pboxR.py, pboxR.pw, pboxR.ph, legR, ptsR, st, "tr");
      regPanel("disp_dos", isPolarPdos ? "(b) Directional PDOS (xy vs z)" : "(b) Phonon DOS & PDOS", "CASTEP_Phonon_DOS_PDOS.png", boxR, pboxR, baseXR, baseYR, () => (isPolarPdos ? {
        title: `Directional Phonon PDOS xy vs z (${fUnit})`,
        headers: [`Frequency (${fUnit})`, "Total_DOS", "PDOS_InPlane_xy", "PDOS_OutOfPlane_z"],
        rows: fGridScaled.map((f, i) => [f, dos.total[i], dos.xy[i], dos.z[i]])
      } : {
        title: `Phonon DOS & Species PDOS (${fUnit})`,
        headers: [`Frequency (${fUnit})`, "Total_DOS", ...a.speciesOrder.map(sp => `PDOS_${sp}`)],
        rows: fGridScaled.map((f, i) => [f, dos.total[i], ...a.speciesOrder.map(sp => dos.species[sp][i])])
      }));
    }

    // ------------------------------------------------------------------------
    // VIEW 2: HARMONIC THERMODYNAMICS & DEBYE TEMPERATURE (2x2 GRID)
    // ------------------------------------------------------------------------
    else if (view === "thermo") {
      const gapX = 12, gapY = 10, pad = 7;
      const cw = (width - pad * 2 - gapX) / 2;
      const ch = (height - pad * 2 - gapY) / 2;
      const cell = (c, r) => ({ x: Math.round(pad + c * (cw + gapX)), y: Math.round(pad + r * (ch + gapY)), w: Math.round(cw), h: Math.round(ch) });
      const pbox = (b, lp = 66) => ({ px: b.x + lp, py: b.y + 30, pw: b.w - lp - 18, ph: b.h - 74 });

      const ts = a.thermoCurve.map(r => r.T);
      const tMax = a.tMaxK;
      const ct298 = a.meta.castepThermo?.rows?.[0] || null;

      // (a) Internal Energy E(T) & Helmholtz Free Energy F(T)
      {
        const b = cell(0, 0), pb = pbox(b, 66);
        const es = a.thermoCurve.map(r => r.eEv);
        const fs = a.thermoCurve.map(r => r.fEv);
        const yMin = Math.min(...fs) * 1.15 - 0.05;
        const yMax = Math.max(...es) * 1.12 + 0.04;
        const rng = applyVp("th_ef", [0, tMax], [yMin, yMax]);
        const { sx, sy, finishFrame } = drawAxes(ctx, b, {
          ...pb, ...rng, title: "(a) Vibrational Energy E(T) & Free Energy F(T)",
          xLabel: "Temperature T (K)", yLabel: "Energy per Cell (eV)"
        }, st);
        const pts = [];
        drawPolylineClipped(ctx, [0, tMax], [0, 0], sx, sy, "#94a3b8", 1.0, [4, 4], 0.75, null, pb.px, pb.py, pb.pw, pb.ph);
        drawPolylineClipped(ctx, ts, es, sx, sy, "#dc2626", lw * 1.05, null, 0.96, pts, pb.px, pb.py, pb.pw, pb.ph);
        drawPolylineClipped(ctx, ts, fs, sx, sy, "#1d4ed8", lw * 1.05, null, 0.96, pts, pb.px, pb.py, pb.pw, pb.ph);
        const leg = [
          { label: `Internal E(T) (ZPE=${a.thermo298.zpeEv.toFixed(4)} eV)`, color: "#dc2626", lw: 2.0 },
          { label: "Free Energy F(T) = E − TS", color: "#1d4ed8", lw: 2.0 }
        ];
        if (ct298) {
          ctx.save(); ctx.beginPath(); ctx.rect(pb.px, pb.py, pb.pw, pb.ph); ctx.clip();
          ctx.fillStyle = "#059669";
          ctx.beginPath(); ctx.arc(sx(ct298.T), sy(ct298.E), 4.2, 0, Math.PI * 2); ctx.fill();
          ctx.beginPath(); ctx.arc(sx(ct298.T), sy(ct298.F), 4.2, 0, Math.PI * 2); ctx.fill();
          ctx.restore();
          leg.push({ label: `CASTEP ${ct298.T.toFixed(0)} K Ref.`, color: "#059669", kind: "dot" });
        }
        finishFrame();
        drawSmartLegend(ctx, pb.px, pb.py, pb.pw, pb.ph, leg, pts, st, "bl");
        regPanel("th_ef", "(a) Vibrational E(T) & F(T)", "CASTEP_Phonon_Energy_FreeEnergy.png", b, pb, [0, tMax], [yMin, yMax], () => ({
          title: "Phonon Internal Energy E(T) & Free Energy F(T)",
          headers: ["T (K)", "E (eV/cell)", "F (eV/cell)", "E (kJ/mol)", "F (kJ/mol)"],
          rows: a.thermoCurve.map(r => [r.T, r.eEv, r.fEv, r.eKjMol, r.fKjMol])
        }));
      }

      // (b) Isochoric Heat Capacity Cv(T) + Dulong-Petit Limit
      {
        const b = cell(1, 0), pb = pbox(b, 66);
        const cvs = a.thermoCurve.map(r => r.cvJmolK);
        const dpLimit = 3 * a.nIons * R_GAS_J_MOL_K;
        const rng = applyVp("th_cv", [0, tMax], [0, dpLimit * 1.14]);
        const { sx, sy, finishFrame } = drawAxes(ctx, b, {
          ...pb, ...rng, title: "(b) Isochoric Heat Capacity Cv(T)",
          xLabel: "Temperature T (K)", yLabel: "Cv (J / mol·K)"
        }, st);
        const pts = [];
        drawPolylineClipped(ctx, [0, tMax], [dpLimit, dpLimit], sx, sy, "#475569", 1.4, [6, 4], 0.85, null, pb.px, pb.py, pb.pw, pb.ph);
        drawPolylineClipped(ctx, ts, cvs, sx, sy, "#059669", lw * 1.1, null, 0.96, pts, pb.px, pb.py, pb.pw, pb.ph);
        const leg = [
          { label: `Cv(T) (${a.thermoRef.cvJmolK.toFixed(2)} @ ${a.tRefK} K)`, color: "#059669", lw: 2.0 },
          { label: `Dulong–Petit 3NR = ${dpLimit.toFixed(1)}`, color: "#475569", lw: 1.4, dash: [6, 4] }
        ];
        if (ct298) {
          ctx.save(); ctx.beginPath(); ctx.rect(pb.px, pb.py, pb.pw, pb.ph); ctx.clip();
          ctx.fillStyle = "#dc2626";
          ctx.beginPath(); ctx.arc(sx(ct298.T), sy(ct298.Cv), 4.2, 0, Math.PI * 2); ctx.fill();
          ctx.restore();
          leg.push({ label: `CASTEP ${ct298.T.toFixed(0)} K (${ct298.Cv.toFixed(2)})`, color: "#dc2626", kind: "dot" });
        }
        finishFrame();
        drawSmartLegend(ctx, pb.px, pb.py, pb.pw, pb.ph, leg, pts, st, "br");
        regPanel("th_cv", "(b) Heat Capacity Cv(T)", "CASTEP_Phonon_Cv.png", b, pb, [0, tMax], [0, dpLimit * 1.14], () => ({
          title: "Phonon Heat Capacity Cv(T)",
          headers: ["T (K)", "Cv (J/mol/K)", "Cv (k_B/atom)", "Dulong_Petit_3NR (J/mol/K)"],
          rows: a.thermoCurve.map(r => [r.T, r.cvJmolK, r.cvKbAtom, dpLimit])
        }));
      }

      // (c) Vibrational Entropy S(T)
      {
        const b = cell(0, 1), pb = pbox(b, 66);
        const ss = a.thermoCurve.map(r => r.sJmolK);
        const sMax = Math.max(...ss, 10) * 1.14;
        const rng = applyVp("th_s", [0, tMax], [0, sMax]);
        const { sx, sy, finishFrame } = drawAxes(ctx, b, {
          ...pb, ...rng, title: "(c) Vibrational Entropy S(T)",
          xLabel: "Temperature T (K)", yLabel: "Entropy S (J / mol·K)"
        }, st);
        const pts = [];
        drawPolylineClipped(ctx, ts, ss, sx, sy, "#7c3aed", lw * 1.1, null, 0.96, pts, pb.px, pb.py, pb.pw, pb.ph);
        const leg = [{ label: `S(T) (${a.thermoRef.sJmolK.toFixed(2)} @ ${a.tRefK} K)`, color: "#7c3aed", lw: 2.0 }];
        if (ct298) {
          ctx.save(); ctx.beginPath(); ctx.rect(pb.px, pb.py, pb.pw, pb.ph); ctx.clip();
          ctx.fillStyle = "#dc2626";
          ctx.beginPath(); ctx.arc(sx(ct298.T), sy(ct298.S), 4.2, 0, Math.PI * 2); ctx.fill();
          ctx.restore();
          leg.push({ label: `CASTEP ${ct298.T.toFixed(0)} K (${ct298.S.toFixed(2)})`, color: "#dc2626", kind: "dot" });
        }
        finishFrame();
        drawSmartLegend(ctx, pb.px, pb.py, pb.pw, pb.ph, leg, pts, st, "tl");
        regPanel("th_s", "(c) Vibrational Entropy S(T)", "CASTEP_Phonon_Entropy.png", b, pb, [0, tMax], [0, sMax], () => ({
          title: "Phonon Vibrational Entropy S(T)",
          headers: ["T (K)", "S (J/mol/K)"],
          rows: a.thermoCurve.map(r => [r.T, r.sJmolK])
        }));
      }

      // (d) Effective Debye Temperature Theta_D(T)
      {
        const b = cell(1, 1), pb = pbox(b, 66);
        const dPts = a.thermoCurve.filter(r => r.T >= 20 && Number.isFinite(r.debyeK));
        const dTs = dPts.map(r => r.T);
        const dVals = dPts.map(r => r.debyeK);
        const dLo = Math.max(0, Math.min(...dVals, a.debyeInfK) * 0.85);
        const dHi = Math.max(...dVals, a.debyeInfK, 100) * 1.15;
        const rng = applyVp("th_debye", [0, tMax], [dLo, dHi]);
        const { sx, sy, finishFrame } = drawAxes(ctx, b, {
          ...pb, ...rng, title: "(d) Effective Debye Temperature ΘD(T)",
          xLabel: "Temperature T (K)", yLabel: "Debye Temperature ΘD (K)"
        }, st);
        const pts = [];
        drawPolylineClipped(ctx, [0, tMax], [a.debyeInfK, a.debyeInfK], sx, sy, "#475569", 1.3, [6, 4], 0.85, null, pb.px, pb.py, pb.pw, pb.ph);
        drawPolylineClipped(ctx, dTs, dVals, sx, sy, "#d97706", lw * 1.1, null, 0.96, pts, pb.px, pb.py, pb.pw, pb.ph);
        const leg = [
          { label: `ΘD(T) (${Number.isFinite(a.thermoRef.debyeK) ? a.thermoRef.debyeK.toFixed(1) : "—"} K @ ${a.tRefK} K)`, color: "#d97706", lw: 2.0 },
          { label: `High-T Limit ΘD(∞) = ${a.debyeInfK.toFixed(1)} K`, color: "#475569", lw: 1.3, dash: [6, 4] }
        ];
        finishFrame();
        drawSmartLegend(ctx, pb.px, pb.py, pb.pw, pb.ph, leg, pts, st, "br");
        regPanel("th_debye", "(d) Debye Temperature Theta_D(T)", "CASTEP_Phonon_Debye.png", b, pb, [0, tMax], [dLo, dHi], () => ({
          title: "Effective Debye Temperature Theta_D(T)",
          headers: ["T (K)", "Theta_D (K)", "Theta_D_Inf (K)"],
          rows: dPts.map(r => [r.T, r.debyeK, a.debyeInfK])
        }));
      }
    }

    // ------------------------------------------------------------------------
    // VIEW 3: PHONON GROUP VELOCITY — SPLIT / FULL / SINGLE k-PATH + FREQUENCY
    // Publication layout matching (a) Γ→M | (b) Γ→K | (c) v_g vs. Frequency!
    // ------------------------------------------------------------------------
    else if (view === "velocity") {
      const disp = a.disp;
      const segs = disp?.segments || [];
      const vgMode = PHON_STATE.vgPathMode || "split";
      const showOptOnPath = PHON_STATE.vgBranchScope === "all";
      const isKms = PHON_STATE.vgUnit === "kms";
      const vSc = isKms ? 0.001 : 1.0;
      const vUnit = isKms ? "km/s" : "m/s";
      const vAxisLbl = `Group Velocity vg (${vUnit})`;

      const pad = 8, gapY = 12, gapX = 10;
      const topH = Math.round((height - pad * 2 - gapY) * 0.49);
      const botH = height - pad * 2 - gapY - topH;

      // Determine global velocity Y max across k-paths and BZ frequency scatter
      let maxVgMs = 1000;
      for (const seg of segs) {
        for (const br of seg.branches) {
          if (!showOptOnPath && !br.isAcoustic) continue;
          if (br.maxVgMs > maxVgMs) maxVgMs = br.maxVgMs;
        }
      }
      const bzVg = a.bzVg;
      const useBz = (PHON_STATE.vgFreqSource !== "path") && bzVg && bzVg.isFullBz;
      const freqByFam = useBz ? bzVg.byFamily : (bzVg?.pathByFamily || { LA: [], TA: [], ZA: [], ZO: [], LO: [], TO: [] });
      let maxFreqVgMs = maxVgMs;
      for (const fKey of VG_FAMILY_ORDER) {
        for (const pt of (freqByFam[fKey] || [])) {
          if (pt.vgMs > maxFreqVgMs) maxFreqVgMs = pt.vgMs;
        }
      }
      const niceCeil = (v) => {
        const sc = isKms ? 1 : 500;
        return Math.ceil((v * vSc * 1.12) / sc) * sc;
      };
      const yMaxPath = niceCeil(maxVgMs);
      const yMaxFreq = niceCeil(Math.max(maxVgMs, maxFreqVgMs));

      // Helper: draw one continuous tracked k-path segment with crisp ★ star markers & spline curve
      const drawSegmentPanel = (panelKey, title, box, pbox, seg, orientGammaLeft, hideY) => {
        const flip = Boolean(orientGammaLeft && seg.flipToGammaLeft);
        const leftLbl = flip ? seg.endLabel : seg.startLabel;
        const rightLbl = flip ? seg.startLabel : seg.endLabel;
        const baseX = [0, seg.span];
        const baseY = [0, yMaxPath];
        const rng = applyVp(panelKey, baseX, baseY);
        const customX = [{ val: 0, label: leftLbl }, { val: seg.span, label: rightLbl }];
        const { sx, sy, finishFrame } = drawAxes(ctx, box, {
          ...pbox, ...rng, title,
          xLabel: "", yLabel: hideY ? "" : vAxisLbl,
          customXTicks: customX, hideYTickLabels: hideY, hideYLabel: hideY
        }, st);

        const pts = [];
        const famStats = new Map();
        const branchesToDraw = seg.branches.filter(br => showOptOnPath || br.isAcoustic);
        // Draw optical first (background), then acoustic ZA, TA, LA on top!
        const drawOrder = branchesToDraw.slice().sort((u, v) => (u.isAcoustic === v.isAcoustic ? 0 : (u.isAcoustic ? 1 : -1)));

        for (const br of drawOrder) {
          const fam = br.family;
          const col = (VG_FAMILY_STYLE[fam] || VG_FAMILY_STYLE.TO).color;
          const xsDense = flip ? seg.denseS.map(sv => seg.span - sv).reverse() : seg.denseS;
          const ysDense = (flip ? br.denseVgMs.slice().reverse() : br.denseVgMs).map(v => v * vSc);
          drawPolylineClipped(ctx, xsDense, ysDense, sx, sy, col, br.isAcoustic ? 1.35 : 1.0, null, br.isAcoustic ? 0.85 : 0.62, pts, pbox.px, pbox.py, pbox.pw, pbox.ph);

          // Crisp ★ star markers along evenly-spaced spline points (exact reference-figure visual!)
          const starStride = Math.max(1, Math.round(xsDense.length / 26));
          ctx.save();
          ctx.beginPath(); ctx.rect(pbox.px, pbox.py, pbox.pw, pbox.ph); ctx.clip();
          for (let m = 0; m < xsDense.length; m += starStride) {
            const cx = sx(xsDense[m]), cy = sy(ysDense[m]);
            drawStar5(ctx, cx, cy, br.isAcoustic ? 4.3 : 3.2, col);
            pts.push([cx, cy]);
          }
          // Always include endpoint star
          drawStar5(ctx, sx(xsDense[xsDense.length - 1]), sy(ysDense[ysDense.length - 1]), br.isAcoustic ? 4.3 : 3.2, col);
          ctx.restore();

          const v0 = ysDense[0], vMax = Math.max(...ysDense);
          const prev = famStats.get(fam);
          if (!prev) {
            famStats.set(fam, { v0, vMax, isAcoustic: br.isAcoustic, col });
          } else {
            if (v0 > prev.v0) prev.v0 = v0;
            if (vMax > prev.vMax) prev.vMax = vMax;
            prev.isAcoustic = prev.isAcoustic || br.isAcoustic;
          }
        }
        const leg = VG_FAMILY_ORDER.filter(f => famStats.has(f)).map(f => {
          const s = famStats.get(f);
          const useGammaSpeed = leftLbl === "Γ" && s.isAcoustic && s.v0 >= 0.4 * s.vMax;
          const valStr = useGammaSpeed
            ? `${f} (${isKms ? s.v0.toFixed(2) : Math.round(s.v0)} ${vUnit})`
            : `${f} (max ${isKms ? s.vMax.toFixed(2) : Math.round(s.vMax)} ${vUnit})`;
          return { label: valStr, color: s.col, lw: 2.0 };
        });
        finishFrame();
        drawSmartLegend(ctx, pbox.px, pbox.py, pbox.pw, pbox.ph, leg, pts, st, "tr");
        regPanel(panelKey, title, `CASTEP_Phonon_Vg_${leftLbl}_${rightLbl}.png`, box, pbox, baseX, baseY, () => ({
          title: `Phonon Group Velocity (${leftLbl} -> ${rightLbl}, ${vUnit})`,
          headers: ["q_dist (A^-1)", ...drawOrder.map(b => `${b.family}_Mode${b.idx + 1} (${vUnit})`)],
          rows: seg.denseS.map((sv, idx) => {
            const di = flip ? (seg.denseS.length - 1 - idx) : idx;
            return [sv, ...drawOrder.map(b => b.denseVgMs[di] * vSc)];
          })
        }));
        return rng;
      };

      // TOP ROW: Split (a)+(b) OR Full k-Path (a) OR Individual Segment (a)
      let bottomLetter = "(c)";
      if (vgMode === "split" && segs.length >= 2) {
        // Pick the best 2 distinct Gamma-originated paths: prefer Γ→M on left (a) & Γ→K on right (b) like reference!
        const gSegs = segs.filter(s => s.touchesGamma);
        let segA = gSegs.find(s => /M/.test(s.gammaOrientedLabel)) || gSegs[0] || segs[0];
        let segB = gSegs.find(s => s !== segA && /K/.test(s.gammaOrientedLabel)) || gSegs.find(s => s !== segA) || segs.find(s => s !== segA);
        const leftW = Math.round((width - pad * 2 - gapX) * 0.515);
        const rightW = width - pad * 2 - gapX - leftW;
        const boxA = { x: pad, y: pad, w: leftW, h: topH };
        const boxB = { x: pad + leftW + gapX, y: pad, w: rightW, h: topH };
        const pbA = { px: boxA.x + 70, py: boxA.y + 28, pw: boxA.w - 82, ph: boxA.h - 62 };
        const pbB = { px: boxB.x + 14, py: boxB.y + 28, pw: boxB.w - 28, ph: boxB.h - 62 };

        drawSegmentPanel("vg_seg_a", `(a) Group Velocity along ${segA.gammaOrientedLabel}`, boxA, pbA, segA, true, false);
        drawSegmentPanel("vg_seg_b", `(b) Group Velocity along ${segB.gammaOrientedLabel}`, boxB, pbB, segB, true, true);
      } else if (vgMode.startsWith("seg_") && segs[parseInt(vgMode.slice(4), 10)]) {
        bottomLetter = "(b)";
        const seg = segs[parseInt(vgMode.slice(4), 10)];
        const boxTop = { x: pad, y: pad, w: width - pad * 2, h: topH };
        const pbTop = { px: boxTop.x + 70, py: boxTop.y + 28, pw: boxTop.w - 88, ph: boxTop.h - 62 };
        drawSegmentPanel("vg_single_seg", `(a) Phonon Group Velocity along ${seg.gammaOrientedLabel}`, boxTop, pbTop, seg, true, false);
      } else {
        // Full k-path across ALL segments sequentially (Γ → K → M → Γ)
        bottomLetter = "(b)";
        const boxTop = { x: pad, y: pad, w: width - pad * 2, h: topH };
        const pbTop = { px: boxTop.x + 70, py: boxTop.y + 28, pw: boxTop.w - 88, ph: boxTop.h - 62 };
        const sMax = disp ? (disp.sArr[disp.sArr.length - 1] || 1) : 1;
        const rngTop = applyVp("vg_full_path", [0, sMax], [0, yMaxPath]);
        const customX = disp ? disp.symTicks.map(t => ({ val: t.s, label: t.label })) : null;
        const pathTitle = disp ? disp.symTicks.map(t => t.label).join(" → ") : "Full k-Path";
        const { sx, sy, finishFrame } = drawAxes(ctx, boxTop, {
          ...pbTop, ...rngTop, title: `(a) Phonon Group Velocity along Full k-Path (${pathTitle})`,
          xLabel: "", yLabel: vAxisLbl, customXTicks: customX
        }, st);

        const pts = [];
        const famMax = new Map();
        const exportRows = [];
        for (const seg of segs) {
          const brs = seg.branches.filter(br => showOptOnPath || br.isAcoustic)
            .sort((u, v) => (u.isAcoustic === v.isAcoustic ? 0 : (u.isAcoustic ? 1 : -1)));
          for (const br of brs) {
            const col = (VG_FAMILY_STYLE[br.family] || VG_FAMILY_STYLE.TO).color;
            const xs = seg.denseS.map(sv => seg.sStart + sv);
            const ys = br.denseVgMs.map(v => v * vSc);
            drawPolylineClipped(ctx, xs, ys, sx, sy, col, br.isAcoustic ? 1.45 : 1.0, null, br.isAcoustic ? 0.88 : 0.62, pts, pbTop.px, pbTop.py, pbTop.pw, pbTop.ph);
            const stStep = Math.max(1, Math.round(xs.length / 18));
            ctx.save(); ctx.beginPath(); ctx.rect(pbTop.px, pbTop.py, pbTop.pw, pbTop.ph); ctx.clip();
            for (let m = 0; m < xs.length; m += stStep) drawStar5(ctx, sx(xs[m]), sy(ys[m]), br.isAcoustic ? 3.8 : 2.8, col);
            ctx.restore();
            const vMax = Math.max(...ys);
            const prev = famMax.get(br.family);
            if (!prev || vMax > prev.vMax) famMax.set(br.family, { vMax, col });
          }
          for (let m = 0; m < seg.denseS.length; m++) {
            exportRows.push([seg.sStart + seg.denseS[m], ...seg.branches.map(b => b.denseVgMs[m] * vSc)]);
          }
        }
        const leg = VG_FAMILY_ORDER.filter(f => famMax.has(f)).map(f => {
          const s = famMax.get(f);
          return { label: `${f} (max ${isKms ? s.vMax.toFixed(2) : Math.round(s.vMax)} ${vUnit})`, color: s.col, lw: 2.0 };
        });
        finishFrame();
        drawSmartLegend(ctx, pbTop.px, pbTop.py, pbTop.pw, pbTop.ph, leg, pts, st, "tr");
        regPanel("vg_full_path", "(a) Full k-Path Group Velocity", "CASTEP_Phonon_Vg_FullPath.png", boxTop, pbTop, [0, sMax], [0, yMaxPath], () => ({
          title: `Phonon Group Velocity Full k-Path (${vUnit})`,
          headers: ["q_path (A^-1)", ...(segs[0] ? segs[0].branches.map(b => `Mode_${b.idx + 1}_${b.family} (${vUnit})`) : [])],
          rows: exportRows
        }));
      }

      // BOTTOM ROW: (c) or (b) — Phonon Group Velocity vs. Frequency (LA, TA, ZA, ZO, LO, TO)
      {
        const boxBot = { x: pad, y: pad + topH + gapY, w: width - pad * 2, h: botH };
        const pbBot = { px: boxBot.x + 70, py: boxBot.y + 30, pw: boxBot.w - 88, ph: boxBot.h - 74 };
        const fHiBase = Math.ceil((a.fMaxCm1 * 1.06 + 8) / 20) * 20 * fSc;
        const baseX = [0, fHiBase];
        const baseY = [0, yMaxFreq];
        const rng = applyVp("vg_vs_freq", baseX, baseY);
        const srcTag = useBz ? "Full BZ Hellmann–Feynman" : "k-Path Spline";
        const { sx, sy, finishFrame } = drawAxes(ctx, boxBot, {
          ...pbBot, ...rng,
          title: `${bottomLetter} Phonon Group Velocity vs. Frequency (${srcTag})`,
          xLabel: fLbl, yLabel: vAxisLbl
        }, st);

        const pts = [];
        const leg = [];
        // Draw optical families first, then acoustic (ZA, TA, LA) cleanly on top
        const drawFamOrder = ["ZO", "LO", "TO", "ZA", "TA", "LA"];
        ctx.save();
        ctx.beginPath(); ctx.rect(pbBot.px, pbBot.py, pbBot.pw, pbBot.ph); ctx.clip();
        for (const fKey of drawFamOrder) {
          const list = freqByFam[fKey] || [];
          if (!list.length) continue;
          const col = VG_FAMILY_STYLE[fKey].color;
          const isAc = (fKey === "LA" || fKey === "TA" || fKey === "ZA");
          const rad = useBz ? (isAc ? 2.75 : 2.35) : (isAc ? 3.4 : 3.0);
          ctx.globalAlpha = useBz ? 0.80 : 0.92;
          for (let i = 0; i < list.length; i++) {
            const cx = sx(list[i].freqCm1 * fSc);
            const cy = sy(list[i].vgMs * vSc);
            if (cx < pbBot.px - 6 || cx > pbBot.px + pbBot.pw + 6 || cy < pbBot.py - 6 || cy > pbBot.py + pbBot.ph + 6) continue;
            drawStar5(ctx, cx, cy, rad, col);
            if ((i & 7) === 0) pts.push([cx, cy]);
          }
        }
        ctx.restore();

        for (const fKey of VG_FAMILY_ORDER) {
          const list = freqByFam[fKey] || [];
          if (!list.length) continue;
          const mx = Math.max(...list.map(p => p.vgMs)) * vSc;
          leg.push({
            label: `${fKey} (max ${isKms ? mx.toFixed(2) : Math.round(mx)} ${vUnit})`,
            color: VG_FAMILY_STYLE[fKey].color, kind: "dot"
          });
        }
        finishFrame();
        drawSmartLegend(ctx, pbBot.px, pbBot.py, pbBot.pw, pbBot.ph, leg, pts, st, "tr");
        regPanel("vg_vs_freq", `${bottomLetter} Group Velocity vs. Frequency`, "CASTEP_Phonon_Vg_vs_Freq.png", boxBot, pbBot, baseX, baseY, () => {
          const rows = [];
          for (const fKey of VG_FAMILY_ORDER) {
            for (const pt of (freqByFam[fKey] || [])) {
              rows.push([fKey, pt.branchIdx + 1, pt.freqCm1 * fSc, pt.vgMs * vSc]);
            }
          }
          return {
            title: `Phonon Group Velocity vs. Frequency (${srcTag}, ${vUnit})`,
            headers: ["Branch_Family", "Mode_Index", `Frequency (${fUnit})`, `Group_Velocity (${vUnit})`],
            rows
          };
        });
      }
    }

    // ------------------------------------------------------------------------
    // VIEW 4: INFRARED / RAMAN SPECTRUM & GAMMA-MODE ATOMIC PARTICIPATION
    // ------------------------------------------------------------------------
    else if (view === "ir_modes") {
      const gap = 12, pad = 7;
      const cw = (width - pad * 2 - gap) / 2;
      const boxL = { x: pad, y: pad, w: Math.round(cw), h: height - pad * 2 };
      const boxR = { x: Math.round(pad + cw + gap), y: pad, w: Math.round(cw), h: height - pad * 2 };
      const pbL = { px: boxL.x + 66, py: boxL.y + 30, pw: boxL.w - 82, ph: boxL.h - 74 };
      const pbR = { px: boxR.x + 86, py: boxR.y + 30, pw: boxR.w - 102, ph: boxR.h - 74 };

      // (a) Simulated Infrared Absorption Spectrum (Lorentzian broadened)
      {
        const irS = a.irSpectrum;
        const fArr = irS.freqCm1.map(f => f * fSc);
        const xMax = fArr[fArr.length - 1] || 500;
        const yMax = Math.max(...irS.ir, 0.1) * 1.22;
        const rng = applyVp("ir_spec", [0, xMax], [0, yMax]);
        const { sx, sy, finishFrame } = drawAxes(ctx, boxL, {
          ...pbL, ...rng, title: `(a) Simulated IR Spectrum (FWHM = ${a.irFwhmCm1.toFixed(0)} cm⁻¹)`,
          xLabel: fLbl, yLabel: "IR Intensity ((D/Å)² / amu)"
        }, st);
        const pts = [];
        const leg = [];
        if (irS.hasIrPeaks) {
          ctx.save(); ctx.beginPath(); ctx.rect(pbL.px, pbL.py, pbL.pw, pbL.ph); ctx.clip();
          ctx.beginPath(); ctx.moveTo(sx(fArr[0]), sy(0));
          for (let k = 0; k < fArr.length; k++) ctx.lineTo(sx(fArr[k]), sy(irS.ir[k]));
          ctx.lineTo(sx(fArr[fArr.length - 1]), sy(0)); ctx.closePath();
          ctx.fillStyle = "rgba(220, 38, 38, 0.14)"; ctx.fill();
          // Vertical sticks for discrete Gamma modes
          for (const gm of a.gammaModes) {
            if (gm.freqCm1 < 10 || !Number.isFinite(gm.ir) || gm.ir < 0.01) continue;
            const gx = sx(gm.freqCm1 * fSc);
            ctx.strokeStyle = "rgba(15, 23, 42, 0.55)"; ctx.lineWidth = 1.2;
            ctx.beginPath(); ctx.moveTo(gx, sy(0)); ctx.lineTo(gx, sy(gm.ir)); ctx.stroke();
          }
          ctx.restore();
          drawPolylineClipped(ctx, fArr, irS.ir, sx, sy, "#dc2626", lw * 1.1, null, 0.96, pts, pbL.px, pbL.py, pbL.pw, pbL.ph);
          leg.push({ label: `IR Absorption (peak ${(irS.maxIrMode.freqCm1 * fSc).toFixed(1)} ${fUnit})`, color: "#dc2626", kind: "fill" });
          leg.push({ label: "Discrete Γ-Mode Sticks", color: "#334155", lw: 1.3 });
        } else {
          ctx.fillStyle = "#64748b"; ctx.font = "12px Inter, sans-serif"; ctx.textAlign = "center";
          ctx.fillText("No non-zero IR intensities in loaded .phonon file.", pbL.px + pbL.pw / 2, pbL.py + pbL.ph / 2);
        }
        finishFrame();
        drawSmartLegend(ctx, pbL.px, pbL.py, pbL.pw, pbL.ph, leg, pts, st, "tl");
        regPanel("ir_spec", "(a) Simulated IR Spectrum", "CASTEP_Phonon_IR.png", boxL, pbL, [0, xMax], [0, yMax], () => ({
          title: "Simulated CASTEP Infrared Absorption Spectrum",
          headers: [`Frequency (${fUnit})`, "IR_Intensity ((D/A)^2/amu)"],
          rows: fArr.map((f, i) => [f, irS.ir[i]])
        }));
      }

      // (b) Zone-Center Optical Mode Atomic Participation (Stacked Horizontal Bar Chart)
      {
        const optModes = a.gammaModes.filter(m => !m.isAcoustic);
        const nM = Math.max(1, optModes.length);
        const font = st.fontFamily || "Times New Roman, Times, serif";
        const ink = st.inkColor || "#0f172a";
        ctx.fillStyle = "#ffffff"; ctx.fillRect(pbR.px, pbR.py, pbR.pw, pbR.ph);

        const rowH = pbR.ph / nM;
        const barH = Math.min(24, Math.max(10, rowH * 0.56));
        const sx = pct => pbR.px + (pct / 100) * pbR.pw;

        // Vertical grid at 25, 50, 75%
        ctx.save();
        ctx.strokeStyle = "rgba(148,163,184,0.25)"; ctx.lineWidth = 0.8; ctx.setLineDash([3, 3]);
        for (const p of [25, 50, 75]) {
          const cx = sx(p);
          ctx.beginPath(); ctx.moveTo(cx, pbR.py); ctx.lineTo(cx, pbR.py + pbR.ph); ctx.stroke();
        }
        ctx.restore();

        // Draw stacked bars (top = highest frequency mode)
        for (let i = 0; i < optModes.length; i++) {
          const gm = optModes[optModes.length - 1 - i];
          const cy = pbR.py + (i + 0.5) * rowH;
          let acc = 0;
          a.speciesOrder.forEach((sp, si) => {
            const pct = gm.spPct[sp] || 0;
            if (pct <= 0.1) return;
            const x0 = sx(acc), x1 = sx(acc + pct);
            ctx.fillStyle = PHON_PALETTE[si % PHON_PALETTE.length];
            ctx.globalAlpha = 0.86;
            ctx.fillRect(x0, cy - barH * 0.5, Math.max(1, x1 - x0), barH);
            ctx.globalAlpha = 1;
            if (x1 - x0 > 30) {
              ctx.fillStyle = "#ffffff";
              ctx.font = `bold 9.5px Inter, sans-serif`;
              ctx.textAlign = "center"; ctx.textBaseline = "middle";
              ctx.fillText(`${sp} ${pct.toFixed(0)}%`, (x0 + x1) * 0.5, cy);
            }
            acc += pct;
          });
          // Left label: Mode # + frequency
          ctx.fillStyle = ink;
          ctx.font = `bold ${(st.tickSize || 11) - 0.5}px ${font}`;
          ctx.textAlign = "right"; ctx.textBaseline = "middle";
          ctx.fillText(`M${gm.mode} (${(gm.freqCm1 * fSc).toFixed(0)})`, pbR.px - 6, cy);
        }

        // Frame, X ticks & legend header
        ctx.save();
        ctx.strokeStyle = ink; ctx.lineWidth = st.borderWidth || 1.4;
        ctx.strokeRect(pbR.px, pbR.py, pbR.pw, pbR.ph);
        ctx.font = `${st.tickSize || 11}px ${font}`;
        ctx.fillStyle = ink; ctx.textAlign = "center"; ctx.textBaseline = "top";
        for (const p of [0, 25, 50, 75, 100]) {
          const cx = sx(p);
          ctx.beginPath(); ctx.moveTo(cx, pbR.py + pbR.ph); ctx.lineTo(cx, pbR.py + pbR.ph - 5); ctx.stroke();
          ctx.fillText(`${p}%`, cx, pbR.py + pbR.ph + 4);
        }
        ctx.font = `bold ${st.axisLabelSize || 12}px ${font}`;
        ctx.textBaseline = "bottom";
        ctx.fillText("Atomic Eigenvector Participation (%)", pbR.px + pbR.pw * 0.5, boxR.y + boxR.h - 4);
        ctx.font = `bold ${st.titleSize || 13}px ${font}`;
        ctx.textBaseline = "top";
        ctx.fillText(`(b) Γ-Point Optical Modes (${fUnit}) — Species Share`, pbR.px + pbR.pw * 0.5, boxR.y + 6);
        ctx.restore();

        regPanel("ir_modes", "(b) Gamma Optical Mode Composition", "CASTEP_Phonon_GammaModes.png", boxR, pbR, [0, 100], [0, nM], () => ({
          title: "Zone-Center Optical Mode Atomic Participation",
          headers: ["Mode", `Freq (${fUnit})`, "Character", "InPlane_xy (%)", "OutOfPlane_z (%)", ...a.speciesOrder.map(sp => `${sp} (%)`)],
          rows: optModes.map(m => [m.mode, m.freqCm1 * fSc, m.character, m.xyPct, m.zPct, ...a.speciesOrder.map(sp => m.spPct[sp] || 0)])
        }), true);
      }
    }

    ctx.restore();
    canvas._vpPanels = vpPanels;
    canvas._subPanelRects = subRects;

    if (window.PlotViewportEngine && typeof window.PlotViewportEngine.attach === "function") {
      window.PlotViewportEngine.attach(canvas, {
        getPanels: () => canvas._vpPanels || [],
        getViewKey: () => viewKey,
        onRender: () => renderCastepPhononCanvas(PHON_STATE.lastAnalysis)
      });
    }
  }

  // ==========================================================================
  // 6. 4 BALANCED KPI CARDS (.castep-mc-card) & 3 DIAGNOSTIC TABLES
  // ==========================================================================

  function fmtN(v, dec = 2, suf = "") {
    return Number.isFinite(v) ? `${v.toFixed(dec)}${suf}` : "—";
  }

  function renderCastepPhononKpiCards(a) {
    const grid = document.getElementById("castep-phonon-kpi-grid");
    if (!grid) return;
    if (!a) { grid.innerHTML = ""; return; }

    const m = a.meta;
    const unit = PHON_STATE.freqUnit || "cm1";
    const sc = freqScale(unit);
    const uTxt = freqUnitText(unit);
    const decF = unit === "cm1" ? 1 : 2;
    const th = a.thermoRef;
    const sv = a.disp?.soundVelocities || [0, 0, 0];

    const toneColor = a.stabilityTone === "good" ? "#047857" : (a.stabilityTone === "warn" ? "#b45309" : "#b91c1c");
    const toneBg = a.stabilityTone === "good" ? "#ecfdf5" : (a.stabilityTone === "warn" ? "#fffbeb" : "#fef2f2");
    const toneBd = a.stabilityTone === "good" ? "#a7f3d0" : (a.stabilityTone === "warn" ? "#fde68a" : "#fecaca");

    const gapTxt = a.maxPhononGap.gapCm1 > 1 ? `${(a.maxPhononGap.gapCm1 * sc).toFixed(decF)} ${uTxt}` : "Gapless";
    const acOptTxt = a.acousticOpticalGapCm1 > 1 ? `${(a.acousticOpticalGapCm1 * sc).toFixed(decF)} ${uTxt}` : "Overlap";
    const irPeak = a.irSpectrum.maxIrMode ? `${(a.irSpectrum.maxIrMode.freqCm1 * sc).toFixed(decF)} ${uTxt}` : "—";
    const lotoTxt = a.maxLoToSplitCm1 > 0.1 ? `${(a.maxLoToSplitCm1 * sc).toFixed(decF)} ${uTxt}` : (m.loToSplitting ? "Enabled" : "None");
    const pathTxt = a.disp ? a.disp.symTicks.map(t => t.label).join("→") : "—";

    grid.innerHTML = `
      <div class="castep-mc-card" style="--mc-accent:#2563eb;">
        <div class="castep-mc-hd">
          <div class="castep-mc-title"><span class="castep-mc-dot"></span>Dynamical Stability &amp; Spectrum</div>
          <span class="castep-mc-pill" style="background:${toneBg}; color:${toneColor}; border-color:${toneBd};">${_esc(a.stabilityLabel)}</span>
        </div>
        <div class="castep-mc-hero">
          <div class="castep-mc-hero-tile">
            <span class="castep-mc-hero-lbl">Min / Max Frequency</span>
            <span class="castep-mc-hero-val" style="color:#1d4ed8;">${(a.fMinCm1 * sc).toFixed(decF)} / ${(a.fMaxCm1 * sc).toFixed(decF)} ${uTxt}</span>
          </div>
          <div class="castep-mc-hero-tile">
            <span class="castep-mc-hero-lbl">Phonon Band Gap</span>
            <span class="castep-mc-hero-val">${gapTxt}</span>
          </div>
        </div>
        <div class="castep-mc-rows">
          <div class="castep-mc-row"><span class="castep-mc-lbl">Ac.–Opt. Gap</span><span class="castep-mc-val">${acOptTxt}</span></div>
          <div class="castep-mc-row"><span class="castep-mc-lbl">Max Acoustic</span><span class="castep-mc-val">${(a.maxAcousticCm1 * sc).toFixed(decF)} ${uTxt}</span></div>
          <div class="castep-mc-row"><span class="castep-mc-lbl">Branches / q-Path</span><span class="castep-mc-val">${a.nBranches} • ${_esc(pathTxt)}</span></div>
          <div class="castep-mc-row"><span class="castep-mc-lbl">LO–TO Split</span><span class="castep-mc-val">${lotoTxt}</span></div>
        </div>
      </div>

      <div class="castep-mc-card" style="--mc-accent:#059669;">
        <div class="castep-mc-hd">
          <div class="castep-mc-title"><span class="castep-mc-dot"></span>Lattice Thermodynamics</div>
          <span class="castep-mc-pill">T<sub>ref</sub> = ${a.tRefK} K • ZPE = ${th.zpeEv.toFixed(4)} eV</span>
        </div>
        <div class="castep-mc-hero">
          <div class="castep-mc-hero-tile">
            <span class="castep-mc-hero-lbl">Heat Capacity C<sub>V</sub> (${a.tRefK} K)</span>
            <span class="castep-mc-hero-val" style="color:#047857;">${th.cvJmolK.toFixed(2)} J/mol·K</span>
          </div>
          <div class="castep-mc-hero-tile">
            <span class="castep-mc-hero-lbl">Debye Temp. Θ<sub>D</sub>(${a.tRefK} K) / ∞</span>
            <span class="castep-mc-hero-val">${fmtN(th.debyeK, 0)}<span class="castep-mc-sub">/ ${a.debyeInfK.toFixed(0)} K</span></span>
          </div>
        </div>
        <div class="castep-mc-rows">
          <div class="castep-mc-row"><span class="castep-mc-lbl">Internal E</span><span class="castep-mc-val">${th.eEv.toFixed(4)} eV</span></div>
          <div class="castep-mc-row"><span class="castep-mc-lbl">Free Energy F</span><span class="castep-mc-val">${th.fEv.toFixed(4)} eV</span></div>
          <div class="castep-mc-row"><span class="castep-mc-lbl">Entropy S</span><span class="castep-mc-val">${th.sJmolK.toFixed(2)} J/mol·K</span></div>
          <div class="castep-mc-row"><span class="castep-mc-lbl">C<sub>V</sub> / Atom</span><span class="castep-mc-val">${th.cvKbAtom.toFixed(2)} k<sub>B</sub>/at</span></div>
        </div>
      </div>

      <div class="castep-mc-card" style="--mc-accent:#d97706;">
        <div class="castep-mc-hd">
          <div class="castep-mc-title"><span class="castep-mc-dot"></span>Acoustic Transport &amp; Vibrations</div>
          <span class="castep-mc-pill">${_esc(m.formula || `${a.nIons} at`)} • ${_esc(m.crystalSystem)}</span>
        </div>
        <div class="castep-mc-hero">
          <div class="castep-mc-hero-tile">
            <span class="castep-mc-hero-lbl">Sound Speed v<sub>LA</sub> / v<sub>TA</sub></span>
            <span class="castep-mc-hero-val" style="color:#b45309;">${sv[2].toFixed(2)} / ${sv[1].toFixed(2)} km/s</span>
          </div>
          <div class="castep-mc-hero-tile">
            <span class="castep-mc-hero-lbl">Strongest IR Peak</span>
            <span class="castep-mc-hero-val">${irPeak}</span>
          </div>
        </div>
        <div class="castep-mc-rows">
          <div class="castep-mc-row"><span class="castep-mc-lbl">Flexural v<sub>ZA</sub></span><span class="castep-mc-val">${sv[0].toFixed(2)} km/s</span></div>
          <div class="castep-mc-row"><span class="castep-mc-lbl">Max Optical v<sub>g</sub></span><span class="castep-mc-val">${a.maxOpticalVg.toFixed(2)} km/s</span></div>
          <div class="castep-mc-row"><span class="castep-mc-lbl">In-Plane xy</span><span class="castep-mc-val">${(100 - a.dos.zGlobalSharePct).toFixed(1)}%</span></div>
          <div class="castep-mc-row"><span class="castep-mc-lbl">Out-of-Plane z</span><span class="castep-mc-val">${a.dos.zGlobalSharePct.toFixed(1)}%</span></div>
        </div>
      </div>

      <div class="castep-mc-card" style="--mc-accent:#7c3aed;">
        <div class="castep-mc-hd">
          <div class="castep-mc-title"><span class="castep-mc-dot"></span>Born Charges &amp; DFPT Setup</div>
          <span class="castep-mc-pill">${_esc(m.spaceGroup ? m.spaceGroup.split(",")[0] : (m.method || "DFPT"))}</span>
        </div>
        <div class="castep-mc-hero">
          <div class="castep-mc-hero-tile">
            <span class="castep-mc-hero-lbl">Max Born |Z*|</span>
            <span class="castep-mc-hero-val" style="color:#6d28d9;">${fmtN(a.maxAbsBornZ, 3, " e")}</span>
          </div>
          <div class="castep-mc-hero-tile">
            <span class="castep-mc-hero-lbl">Mean ADP U<sub>iso</sub> (298 K)</span>
            <span class="castep-mc-hero-val">${fmtN(a.meanUiso, 5, " Å²")}</span>
          </div>
        </div>
        <div class="castep-mc-rows">
          <div class="castep-mc-row"><span class="castep-mc-lbl">XC / Cutoff</span><span class="castep-mc-val">${_esc(shortXcName(m.xcFunctional))}${m.cutoffEv ? ` • ${m.cutoffEv} eV` : ""}</span></div>
          <div class="castep-mc-row"><span class="castep-mc-lbl">ASR Corr.</span><span class="castep-mc-val">${m.maxAsrCm1 > 0 ? `< ${m.maxAsrCm1.toFixed(2)} cm⁻¹` : "—"}</span></div>
          <div class="castep-mc-row"><span class="castep-mc-lbl">ΣZ* Neutrality</span><span class="castep-mc-val">${fmtN(a.bornNeutralityErr, 5, " e")}</span></div>
          <div class="castep-mc-row"><span class="castep-mc-lbl">Sources</span><span class="castep-mc-val" title="${_esc(m.loadedSources.join(", "))}">${m.loadedSources.length} file(s)</span></div>
        </div>
      </div>
    `;
  }

  function renderCastepPhononTables(a) {
    // 1) Zone-Center (Gamma) Normal Modes Table
    const gmBody = document.getElementById("castep-phonon-gamma-tbody");
    if (gmBody) {
      if (!a || !a.gammaModes.length) {
        gmBody.innerHTML = `<tr><td colspan="7" style="text-align:center; color:#64748b;">Load CASTEP Phonon files or click MoSSe Phonon Demo to inspect Γ-point modes.</td></tr>`;
      } else {
        gmBody.innerHTML = a.gammaModes.map(gm => {
          const spTxt = a.speciesOrder.map(sp => `${sp}: ${(gm.spPct[sp] || 0).toFixed(0)}%`).join(" • ");
          const irTxt = Number.isFinite(gm.ir) ? `${gm.ir.toFixed(4)}${gm.ir > 0.1 ? " (Strong)" : (gm.ir > 0.001 ? " (Active)" : "")}` : "—";
          return `
            <tr${gm.isAcoustic ? ' style="background:#f8fafc;"' : ""}>
              <td><strong>Mode ${gm.mode}</strong></td>
              <td><strong>${gm.freqCm1.toFixed(2)}</strong></td>
              <td>${gm.freqThz.toFixed(3)} / ${gm.freqMeV.toFixed(2)}</td>
              <td>${_esc(gm.character)}</td>
              <td>${gm.xyPct.toFixed(1)}% xy / ${gm.zPct.toFixed(1)}% z</td>
              <td>${_esc(spTxt)}</td>
              <td>${_esc(irTxt)}</td>
            </tr>
          `;
        }).join("");
      }
    }

    // 2) Born Effective Charges Z* & Atomic Displacement Parameters (ADPs)
    const bzBody = document.getElementById("castep-phonon-born-tbody");
    const bzSec = document.getElementById("castep-phonon-born-section");
    if (bzBody) {
      const bcs = a?.meta?.bornCharges || [];
      const adps = a?.meta?.adps || [];
      const hasData = bcs.length > 0 || adps.length > 0;
      if (bzSec) bzSec.style.display = hasData ? "" : "none";
      const rows = [];
      const n = Math.max(bcs.length, adps.length);
      for (let i = 0; i < n; i++) {
        const bc = bcs[i] || null;
        const ad = adps[i] || null;
        const label = bc ? `${bc.el} ${bc.idx}` : (ad ? `${ad.el} ${ad.idx}` : `Ion ${i + 1}`);
        rows.push(`
          <tr>
            <td><strong>${_esc(label)}</strong></td>
            <td>${bc ? `${bc.tensor[0][0].toFixed(4)} / ${bc.tensor[1][1].toFixed(4)}` : "—"}</td>
            <td>${bc ? bc.tensor[2][2].toFixed(4) : "—"}</td>
            <td><strong>${bc ? bc.zIso.toFixed(4) : "—"}</strong></td>
            <td>${ad ? `${ad.U11.toFixed(5)} / ${ad.U22.toFixed(5)}` : "—"}</td>
            <td>${ad ? ad.U33.toFixed(5) : "—"}</td>
            <td><strong>${ad ? `${ad.Uiso.toFixed(5)} (B=${ad.Biso.toFixed(2)})` : "—"}</strong></td>
          </tr>
        `);
      }
      bzBody.innerHTML = rows.join("");
    }

    // 3) Harmonic Thermodynamics Table (0 -> T_max)
    const thBody = document.getElementById("castep-phonon-thermo-tbody");
    if (thBody) {
      if (!a || !a.thermoTableTemps.length) {
        thBody.innerHTML = `<tr><td colspan="7" style="text-align:center; color:#64748b;">No thermodynamic data available.</td></tr>`;
      } else {
        const ct = a.meta.castepThermo?.rows?.[0] || null;
        thBody.innerHTML = a.thermoTableTemps.map(r => {
          const is298 = Math.abs(r.T - 298) < 0.5;
          const note = is298 && ct
            ? `CASTEP ref: E=${ct.E.toFixed(4)}, F=${ct.F.toFixed(4)}, S=${ct.S.toFixed(2)}, Cv=${ct.Cv.toFixed(2)}`
            : (r.T === 0 ? `Zero-point energy (ZPE = ${r.zpeEv.toFixed(5)} eV)` : "Harmonic Bose–Einstein");
          return `
            <tr${is298 ? ' style="background:#f0fdf4;"' : ""}>
              <td><strong>${r.T.toFixed(0)} K</strong></td>
              <td>${r.eEv.toFixed(5)} (${r.eKjMol.toFixed(2)} kJ/mol)</td>
              <td>${r.fEv.toFixed(5)} (${r.fKjMol.toFixed(2)} kJ/mol)</td>
              <td>${r.sJmolK.toFixed(3)}</td>
              <td><strong>${r.cvJmolK.toFixed(3)}</strong> (${r.cvKbAtom.toFixed(2)} k<sub>B</sub>/at)</td>
              <td>${Number.isFinite(r.debyeK) ? `${r.debyeK.toFixed(1)} K` : "—"}</td>
              <td>${_esc(note)}</td>
            </tr>
          `;
        }).join("");
      }
    }
  }

  // ==========================================================================
  // 7. MAIN RENDERER, UI HANDLERS, FILE UPLOAD & ACTIVE-VIEW TSV EXPORT
  // ==========================================================================

  function syncPhononControlsUI(a) {
    document.querySelectorAll("#castep-phonon-view-bar .castep-aimd-view-btn").forEach(b => {
      b.classList.toggle("active", b.dataset.view === PHON_STATE.activeView);
    });
    const view = PHON_STATE.activeView || "dispersion";
    const uEl = document.getElementById("castep-phonon-unit");
    if (uEl) uEl.value = PHON_STATE.freqUnit;
    const cmEl = document.getElementById("castep-phonon-colormode");
    if (cmEl) cmEl.value = PHON_STATE.colorMode;
    const cmWrap = document.getElementById("castep-phonon-colormode-wrap");
    if (cmWrap) cmWrap.style.display = view === "dispersion" ? "inline-flex" : "none";
    const pdosEl = document.getElementById("castep-phonon-pdosmode");
    if (pdosEl) pdosEl.value = PHON_STATE.pdosMode;
    const pdosWrap = document.getElementById("castep-phonon-pdosmode-wrap");
    if (pdosWrap) pdosWrap.style.display = view === "dispersion" ? "inline-flex" : "none";

    const sigEl = document.getElementById("castep-phonon-sigma");
    if (sigEl) sigEl.value = PHON_STATE.sigmaCm1.toFixed(0);
    const sigWrap = document.getElementById("castep-phonon-sigma-wrap");
    if (sigWrap) sigWrap.style.display = (view === "dispersion" || view === "ir_modes") ? "inline-flex" : "none";

    const tEl = document.getElementById("castep-phonon-tmax");
    if (tEl) tEl.value = String(PHON_STATE.tMaxK);
    const tWrap = document.getElementById("castep-phonon-tmax-wrap");
    if (tWrap) tWrap.style.display = view === "thermo" ? "inline-flex" : "none";

    // Velocity-specific dynamic controls (Path selector, Branches, vg Unit, Freq Source)
    const vgWrap = document.getElementById("castep-phonon-vg-wrap");
    if (vgWrap) vgWrap.style.display = view === "velocity" ? "inline-flex" : "none";
    const vgOptWrap = document.getElementById("castep-phonon-vg-opts-wrap");
    if (vgOptWrap) vgOptWrap.style.display = view === "velocity" ? "inline-flex" : "none";

    const pathSel = document.getElementById("castep-phonon-vg-path");
    if (pathSel && a && a.disp && a.disp.segments) {
      const segs = a.disp.segments;
      const gSegs = segs.filter(s => s.touchesGamma);
      const splitA = gSegs.find(s => /M/.test(s.gammaOrientedLabel)) || gSegs[0] || segs[0];
      const splitB = gSegs.find(s => s !== splitA && /K/.test(s.gammaOrientedLabel)) || gSegs.find(s => s !== splitA) || segs.find(s => s !== splitA);
      const compactLbl = s => s.gammaOrientedLabel.replace(/\s*→\s*/g, "→");
      const splitTxt = (splitA && splitB)
        ? `Split (${compactLbl(splitA)} | ${compactLbl(splitB)})`
        : "Split Paths";
      const fullTxt = `Full (${a.disp.symTicks.map(t => t.label).join("→")})`;
      const sigKey = `${splitTxt}|${fullTxt}|${segs.map(compactLbl).join(",")}`;
      if (pathSel.dataset.sig !== sigKey) {
        pathSel.dataset.sig = sigKey;
        const opts = [
          `<option value="split">${_esc(splitTxt)}</option>`,
          `<option value="full">${_esc(fullTxt)}</option>`,
          ...segs.map(s => `<option value="seg_${s.segIdx}">${_esc(compactLbl(s))}</option>`)
        ];
        pathSel.innerHTML = opts.join("");
      }
      if (!Array.from(pathSel.options).some(o => o.value === PHON_STATE.vgPathMode)) {
        PHON_STATE.vgPathMode = "split";
      }
      pathSel.value = PHON_STATE.vgPathMode;
    }
    const brEl = document.getElementById("castep-phonon-vg-scope");
    if (brEl) brEl.value = PHON_STATE.vgBranchScope;
    const vuEl = document.getElementById("castep-phonon-vg-unit");
    if (vuEl) vuEl.value = PHON_STATE.vgUnit;
    const fsEl = document.getElementById("castep-phonon-vg-freqsrc");
    if (fsEl) fsEl.value = PHON_STATE.vgFreqSource;

    const pill = document.getElementById("castep-phonon-source-pill");
    if (pill) {
      if (a) {
        const qd = a.disp ? `${a.disp.ordered.length} q-pts` : "";
        const qm = a.dataset.dosPhon ? `${a.dataset.dosPhon.qPoints.length} DOS-q` : "";
        pill.textContent = `${a.meta.formula || a.meta.seed} • ${a.nBranches} modes • ${[qd, qm].filter(Boolean).join(" / ")}`;
        pill.style.display = "inline-flex";
      } else {
        pill.style.display = "none";
      }
    }
  }

  function renderCastepPhononPane() {
    const ds = getActivePhononDataset();
    if (!ds) {
      PHON_STATE.lastAnalysis = null;
      syncPhononControlsUI(null);
      renderCastepPhononKpiCards(null);
      renderCastepPhononCanvas(null);
      renderCastepPhononTables(null);
      return;
    }
    const analysis = computeCastepPhononAnalysis(ds, {
      sigmaCm1: PHON_STATE.sigmaCm1,
      irFwhmCm1: PHON_STATE.irFwhmCm1,
      tMaxK: PHON_STATE.tMaxK,
      tRefK: PHON_STATE.tRefK
    });
    PHON_STATE.lastAnalysis = analysis;
    syncPhononControlsUI(analysis);
    renderCastepPhononKpiCards(analysis);
    renderCastepPhononCanvas(analysis);
    renderCastepPhononTables(analysis);
  }
  window.renderCastepPhononPane = renderCastepPhononPane;

  window.setCastepPhononView = function (v) {
    PHON_STATE.activeView = v || "dispersion";
    renderCastepPhononPane();
  };

  window.setCastepPhononSigma = function (val) {
    const n = parseFloat(val);
    if (Number.isFinite(n) && n >= 1) PHON_STATE.sigmaCm1 = Math.min(40, n);
    renderCastepPhononPane();
  };

  window.updateCastepPhononOptionsFromUI = function () {
    const uEl = document.getElementById("castep-phonon-unit");
    const cmEl = document.getElementById("castep-phonon-colormode");
    const pdEl = document.getElementById("castep-phonon-pdosmode");
    const sigEl = document.getElementById("castep-phonon-sigma");
    const tEl = document.getElementById("castep-phonon-tmax");
    const vpEl = document.getElementById("castep-phonon-vg-path");
    const vsEl = document.getElementById("castep-phonon-vg-scope");
    const vuEl = document.getElementById("castep-phonon-vg-unit");
    const vfEl = document.getElementById("castep-phonon-vg-freqsrc");
    if (uEl) PHON_STATE.freqUnit = uEl.value;
    if (cmEl) PHON_STATE.colorMode = cmEl.value;
    if (pdEl) PHON_STATE.pdosMode = pdEl.value;
    if (sigEl && Number.isFinite(parseFloat(sigEl.value))) PHON_STATE.sigmaCm1 = Math.max(1, Math.min(40, parseFloat(sigEl.value)));
    if (tEl && Number.isFinite(parseFloat(tEl.value))) PHON_STATE.tMaxK = Math.max(300, Math.min(2000, parseFloat(tEl.value)));
    if (vpEl && vpEl.value) PHON_STATE.vgPathMode = vpEl.value;
    if (vsEl) PHON_STATE.vgBranchScope = vsEl.value;
    if (vuEl) PHON_STATE.vgUnit = vuEl.value;
    if (vfEl) PHON_STATE.vgFreqSource = vfEl.value;
    renderCastepPhononPane();
  };

  window.loadCastepPhononDemo = function () {
    PHON_STATE.standaloneData = generateMoSSePhononDemo();
    PHON_STATE._preferStandalone = true;
    renderCastepPhononPane();
    if (typeof window.showToast === "function") {
      window.showToast("✨ Loaded Janus MoSSe DFPT Phonon benchmark (Γ→K→M→Γ, 9 modes, Born Z* & thermodynamics).", "success");
    }
  };

  window.handleCastepPhononFilesUpload = async function (event) {
    const files = Array.from(event?.target?.files || []);
    if (!files.length) return;
    await ingestCastepPhononFiles(files);
    if (event?.target) event.target.value = "";
  };

  async function ingestCastepPhononFiles(files) {
    const sources = { phonons: [], casteps: [], seed: "" };
    for (const f of files) {
      const low = f.name.toLowerCase();
      if (low.endsWith(".phonon")) {
        sources.phonons.push({ text: await f.text(), filename: f.name });
        if (!sources.seed) sources.seed = f.name.replace(/(_phondisp|_phondos)?\.phonon$/i, "");
      } else if (low.endsWith(".castep")) {
        sources.casteps.push({ text: await f.text(), filename: f.name });
        if (!sources.seed) sources.seed = f.name.replace(/(_phondisp|_phondos)?\.castep$/i, "");
      } else if (low.endsWith(".param")) {
        sources.paramFile = f.name;
      } else if (low.endsWith(".cell")) {
        sources.cellFile = f.name;
      }
    }
    const merged = mergeCastepPhononSources(sources);
    if (!merged) {
      if (typeof window.showToast === "function") {
        window.showToast("No CASTEP Phonon data found in the selected files (*_PhonDisp.phonon, *_PhonDOS.phonon, *.castep).", "warning");
      }
      return null;
    }
    PHON_STATE.standaloneData = merged;
    PHON_STATE._preferStandalone = true;
    renderCastepPhononPane();
    if (typeof window.showToast === "function") {
      window.showToast(`🎵 Loaded CASTEP Phonon (${merged.meta.formula || merged.meta.seed}): ${merged.meta.nBranches} branches from ${merged.meta.loadedSources.length} file(s).`, "success");
    }
    return merged;
  }
  window.ingestCastepPhononFiles = ingestCastepPhononFiles;

  // Active-view-only TSV data builder (and exact sub-panel lookup)
  function buildCastepPhononClipboardTable(subPart = "active") {
    const a = PHON_STATE.lastAnalysis;
    if (!a) return null;
    const canvas = document.getElementById("castep-phonon-main-canvas");
    if (canvas && Array.isArray(canvas._subPanelRects)) {
      const hit = canvas._subPanelRects.find(r => r.key === subPart);
      if (hit && typeof hit.buildExactTable === "function") return hit.buildExactTable();
    }
    const unit = PHON_STATE.freqUnit || "cm1";
    const sc = freqScale(unit);
    const uTxt = freqUnitText(unit);
    const view = PHON_STATE.activeView || "dispersion";

    if (subPart === "thermo" || view === "thermo") {
      return {
        title: "Phonon Harmonic Thermodynamics (0–T_max)",
        headers: ["T (K)", "E (eV/cell)", "F (eV/cell)", "S (J/mol/K)", "Cv (J/mol/K)", "Theta_D (K)"],
        rows: a.thermoCurve.map(r => [r.T, r.eEv, r.fEv, r.sJmolK, r.cvJmolK, Number.isFinite(r.debyeK) ? r.debyeK : ""])
      };
    }
    if (subPart === "dos") {
      return {
        title: `Phonon DOS & PDOS (${uTxt})`,
        headers: [`Frequency (${uTxt})`, "Total_DOS", "PDOS_xy", "PDOS_z", ...a.speciesOrder.map(sp => `PDOS_${sp}`)],
        rows: a.dos.freqGridCm1.map((f, i) => [f * sc, a.dos.total[i], a.dos.xy[i], a.dos.z[i], ...a.speciesOrder.map(sp => a.dos.species[sp][i])])
      };
    }
    if (view === "velocity" && a.bzVg) {
      const isKms = PHON_STATE.vgUnit === "kms";
      const vSc = isKms ? 0.001 : 1.0;
      const vUnit = isKms ? "km/s" : "m/s";
      const useBz = (PHON_STATE.vgFreqSource !== "path") && a.bzVg.isFullBz;
      const freqByFam = useBz ? a.bzVg.byFamily : (a.bzVg.pathByFamily || {});
      const rows = [];
      for (const fKey of VG_FAMILY_ORDER) {
        for (const pt of (freqByFam[fKey] || [])) {
          rows.push([fKey, pt.branchIdx + 1, pt.freqCm1 * sc, pt.vgMs * vSc]);
        }
      }
      return {
        title: `Phonon Group Velocity vs. Frequency (${useBz ? "Full BZ" : "k-Path"}, ${vUnit})`,
        headers: ["Branch_Family", "Mode_Index", `Frequency (${uTxt})`, `Group_Velocity (${vUnit})`],
        rows
      };
    }
    if (view === "ir_modes") {
      return {
        title: `Phonon Gamma Modes & IR Spectrum (${uTxt})`,
        headers: ["Mode", `Freq (${uTxt})`, "Character", "InPlane_xy (%)", "OutOfPlane_z (%)", "IR ((D/A)^2/amu)", ...a.speciesOrder.map(sp => `${sp} (%)`)],
        rows: a.gammaModes.map(m => [m.mode, m.freqCm1 * sc, m.character, m.xyPct, m.zPct, Number.isFinite(m.ir) ? m.ir : "", ...a.speciesOrder.map(sp => m.spPct[sp] || 0)])
      };
    }
    if (a.disp) {
      return {
        title: `Phonon Dispersion (${uTxt})`,
        headers: ["q_path (A^-1)", "qx", "qy", "qz", ...a.disp.branches.map(b => `Mode_${b.idx + 1} (${uTxt})`)],
        rows: a.disp.ordered.map((q, k) => [a.disp.sArr[k], q.qFrac[0], q.qFrac[1], q.qFrac[2], ...a.disp.branches.map(b => b.freqsCm1[k] * sc)])
      };
    }
    return null;
  }
  window.buildCastepPhononClipboardTable = buildCastepPhononClipboardTable;

  window.copyCastepPhononData = async function (subPart = "active") {
    const tbl = buildCastepPhononClipboardTable(subPart);
    if (!tbl || !tbl.rows || !tbl.rows.length) {
      if (typeof window.showToast === "function") window.showToast("No phonon data available to copy.", "warning");
      return false;
    }
    const fmt = v => (typeof v === "number" ? (Number.isFinite(v) ? String(v) : "") : String(v == null ? "" : v));
    const tsv = typeof window.buildTsvString === "function"
      ? window.buildTsvString(tbl.headers, tbl.rows)
      : [tbl.headers.join("\t"), ...tbl.rows.map(r => r.map(fmt).join("\t"))].join("\n");
    window._lastCopiedPlotDataInfo = {
      canvasId: "castep-phonon-main-canvas", plotKey: "phonon", subPart,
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

  window.exportCastepPhononCsv = function (subPart = "active") {
    const tbl = buildCastepPhononClipboardTable(subPart);
    if (!tbl || !tbl.rows || !tbl.rows.length) return;
    const csv = [tbl.headers.join(","), ...tbl.rows.map(r => r.map(v => (typeof v === "number" && !Number.isFinite(v)) ? "" : String(v ?? "")).join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${(PHON_STATE.lastAnalysis?.meta?.seed || "CASTEP_Phonon")}_${subPart}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  function ensurePhononContextMenuRegistered() {
    if (window.CASTEP_PLOT_CTX_SPECS && !window.CASTEP_PLOT_CTX_SPECS["castep-phonon-main-canvas"]) {
      window.CASTEP_PLOT_CTX_SPECS["castep-phonon-main-canvas"] = {
        label: "CASTEP Phonon & Lattice Dynamics",
        pngName: "CASTEP_Phonon_Analysis.png",
        fullDataItem: { label: "📊 Copy Active Phonon View Data (TSV)", plotKey: "phonon", subPart: "active" },
        dataItems: [
          { label: "🎵 Copy Phonon DOS & PDOS (TSV)", plotKey: "phonon", subPart: "dos" },
          { label: "🔥 Copy Harmonic Thermodynamics Table (TSV)", plotKey: "phonon", subPart: "thermo" }
        ]
      };
    }
    const el = document.getElementById("castep-phonon-main-canvas");
    if (el && !el._plotCtxBound && typeof window.showCastepPlotContextMenu === "function") {
      el._plotCtxBound = true;
      el.addEventListener("contextmenu", (ev) => {
        ev.preventDefault();
        window.showCastepPlotContextMenu("castep-phonon-main-canvas", ev.clientX, ev.clientY);
      });
    }
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", ensurePhononContextMenuRegistered);
  } else {
    setTimeout(ensurePhononContextMenuRegistered, 50);
  }
  window.ensurePhononContextMenuRegistered = ensurePhononContextMenuRegistered;
})();
