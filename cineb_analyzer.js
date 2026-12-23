// ============================================================================
// Climbing-Image Nudged Elastic Band (CI-NEB) Analysis Engine for CASTEP (v362)
// Integrated with Post-Data Processing -> Sub-Tab 4 (Polarization & FE)
//
// Physics & Algorithms:
//  - Improved Upwind NEB Tangent (Henkelman & Jónsson, JCP 113, 9978, 2000)
//  - Climbing-Image Force Projection: F_|| = F·τ̂, F_⊥ = F - (F·τ̂)τ̂, F_CI = F - 2(F·τ̂)τ̂
//  - Force-Informed Cubic Hermite Spline MEP Interpolation (JCP 113, 9901, 2000)
//    with PCHIP (Fritsch-Carlson) fallback when DFT forces are absent
//  - Analytical Saddle Point Refinement, Curvature κ_TS & Imaginary Mode ν‡ (cm^-1)
//  - Harmonic Transition State Theory (Arrhenius / Eyring) rate k(T) & half-life t_1/2
//  - Per-Atom Trajectory, Cumulative Path & Transition-Mode Participation Weight (%)
//  - Automatic & Manual Role Detection (IS -> Intermediate Images -> CI/TS -> FS)
// ============================================================================

(function (global) {
  "use strict";

  const KB_EV_PER_K = 8.617333262e-5;
  const EV_TO_KJMOL = 96.48533212;
  // sqrt(eV / (amu * Å^2)) -> wavenumber in cm^-1: (1 / (2*pi*c_cm)) * sqrt(e * N_A * 1e23) = 521.47083
  const SQRT_EV_AMU_A2_TO_CM1 = 521.470834;

  // Standard atomic masses (amu) for reaction-mode reduced mass m_eff & imaginary frequency ν‡
  const ATOMIC_MASS_AMU = {
    H: 1.008, He: 4.003, Li: 6.941, Be: 9.012, B: 10.81, C: 12.011, N: 14.007, O: 15.999, F: 18.998,
    Na: 22.99, Mg: 24.305, Al: 26.982, Si: 28.085, P: 30.974, S: 32.06, Cl: 35.45, K: 39.098, Ca: 40.078,
    Sc: 44.956, Ti: 47.867, V: 50.942, Cr: 51.996, Mn: 54.938, Fe: 55.845, Co: 58.933, Ni: 58.693,
    Cu: 63.546, Zn: 65.38, Ga: 69.723, Ge: 72.63, As: 74.922, Se: 78.971, Br: 79.904, Rb: 85.468,
    Sr: 87.62, Y: 88.906, Zr: 91.224, Nb: 92.906, Mo: 95.95, Tc: 98.0, Ru: 101.07, Rh: 102.91,
    Pd: 106.42, Ag: 107.87, Cd: 112.41, In: 114.82, Sn: 118.71, Sb: 121.76, Te: 127.60, I: 126.90,
    Cs: 132.91, Ba: 137.33, La: 138.91, Ce: 140.12, Hf: 178.49, Ta: 180.95, W: 183.84, Re: 186.21,
    Os: 190.23, Ir: 192.22, Pt: 195.08, Au: 196.97, Hg: 200.59, Tl: 204.38, Pb: 207.2, Bi: 208.98
  };

  function _getMassAmu(el) {
    if (global.PRO_ELEMENT_BY_SYMBOL && global.PRO_ELEMENT_BY_SYMBOL[el]?.m) {
      return Number(global.PRO_ELEMENT_BY_SYMBOL[el].m);
    }
    return ATOMIC_MASS_AMU[el] || 40.0;
  }

  // Persistent CI-NEB view options stored cleanly on POL_SWEEP_STATE
  function ensureCinebState() {
    const S = global.POL_SWEEP_STATE;
    if (!S) return null;
    if (!S.cinebOpts) {
      S.cinebOpts = {
        subMode: "mep_forces", // "mep_forces" | "mep_polar" | "atoms_struct"
        xMode: "path_s",       // "path_s" | "xi" | "index"
        eUnit: "mev",          // "mev" | "ev" | "mev_atom" | "kjmol"
        kSpring: 5.0,          // eV/Å² for NEB elastic spring diagnostic
        tempK: 300.0,          // K for Arrhenius / Eyring TST rate & half-life
        attemptFreqHz: 1e13,   // Attempt frequency ν_0 (Hz)
        forceTolEvA: 0.05,     // Convergence tolerance (eV/Å)
        useHermite: true,      // Force-informed cubic Hermite spline vs PCHIP
        showSummaryBox: true,  // Toggle Panel (a) diagnostics callout box
        showBarrierLabels: true, // Toggle Panel (a) barrier arrows & TS/Ea pills
        playing: false,
        playTimer: null
      };
    }
    return S.cinebOpts;
  }

  // ---------- Smart CASTEP CI-NEB Folder Role & Ordering Detector ----------
  // Recognizes:
  //   IS / Initial / Reactant / Start / StateA / FE- / 00
  //   01..98 / img01 / image_2 / neb3 / mid / TS / CI / Saddle
  //   FS / Final / Product / End / StateB / FE+ / 0N (highest number)
  function detectCastepNebRoleAndOrder(folderPath, name, seed) {
    const raw = String(folderPath || name || seed || "").replace(/\\/g, "/");
    const parts = raw.split("/").filter(Boolean);
    // Walk from deepest meaningful folder segment upward (skip generic "CASTEP Energy" / "Polarization")
    const genericRe = /^(?:polarization\s+castep\s+energy|castep\s+(?:energy|geomopt|properties)|polarization|energy|polar|scf|singlepoint|opt)$/i;
    let target = parts[parts.length - 1] || raw;
    for (let i = parts.length - 1; i >= 0; i--) {
      if (!genericRe.test(parts[i].trim())) { target = parts[i].trim(); break; }
    }
    const low = target.toLowerCase();
    const fullLow = `${raw} ${name || ""} ${seed || ""}`.toLowerCase();

    // Explicit IS / Initial State
    if (/(?:^|[_\-\s/])(?:is|init|initial|reactant|start|state[_\-]?0|state[_\-]?a|p[_\-]?down|fe[_\-]?minus|fe-)(?:$|[_\-\s/.])/i.test(low)) {
      return { role: "IS", orderKey: -1000, imageNum: 0, isExplicitNeb: true };
    }
    // Explicit FS / Final State
    if (/(?:^|[_\-\s/])(?:fs|final|product|end|state[_\-]?f|state[_\-]?b|p[_\-]?up|fe[_\-]?plus|fe\+)(?:$|[_\-\s/.])/i.test(low)) {
      return { role: "FS", orderKey: 100000, imageNum: 999, isExplicitNeb: true };
    }
    // Explicit Climbing Image / Transition State label with optional index (e.g., "04_TS", "img03_CI", "TS", "saddle")
    const isTaggedTS = /(?:^|[_\-\s/])(?:ts|ci|climb|climbing|saddle|transition)(?:$|[_\-\s/.0-9])/i.test(low);
    // Numbered NEB image: "00", "01", "img02", "image_3", "neb-4", "step5", "frame06"
    const numM = low.match(/(?:^|[_\-\s/])(?:img|image|neb|step|frame|im|pt|point|conf|cfg)?[_\-]?(\d{1,3})(?:$|[_\-\s/._a-z])/i);
    if (numM) {
      const idx = parseInt(numM[1], 10);
      const isPureNum = /^\d{1,3}$/.test(low.trim()) || /(?:img|image|neb|step|frame|ts|ci|saddle)/i.test(fullLow);
      if (isPureNum && Number.isFinite(idx)) {
        return {
          role: isTaggedTS ? "CI" : "IMG",
          orderKey: idx,
          imageNum: idx,
          isExplicitNeb: true
        };
      }
    }
    if (isTaggedTS) {
      return { role: "CI", orderKey: 500, imageNum: null, isExplicitNeb: true };
    }
    return { role: "AUTO", orderKey: null, imageNum: null, isExplicitNeb: false };
  }

  // Energy unit converter from eV
  function convertEnergyFromEv(eEv, unit, nAtoms = 1) {
    if (!Number.isFinite(eEv)) return NaN;
    if (unit === "ev") return eEv;
    if (unit === "mev_atom") return (eEv * 1000.0) / Math.max(1, nAtoms);
    if (unit === "kjmol") return eEv * EV_TO_KJMOL;
    return eEv * 1000.0; // "mev"
  }

  function getEnergyUnitMeta(unit) {
    if (unit === "ev") return { label: "eV", axis: "Relative Energy ΔE (eV)", dec: 4 };
    if (unit === "mev_atom") return { label: "meV/atom", axis: "Relative Energy ΔE (meV/atom)", dec: 2 };
    if (unit === "kjmol") return { label: "kJ/mol", axis: "Relative Energy ΔE (kJ/mol)", dec: 2 };
    return { label: "meV/f.u.", axis: "Relative Energy ΔE (meV/f.u.)", dec: 1 };
  }

  // ---------- Monotone PCHIP Slopes (Fallback when DFT forces are absent) ----------
  function _computePchipSlopes(xs, ys) {
    const n = xs.length;
    const d = new Array(n).fill(0);
    if (n < 2) return d;
    if (n === 2) {
      const s = (ys[1] - ys[0]) / Math.max(1e-12, xs[1] - xs[0]);
      return [s, s];
    }
    const h = [], del = [];
    for (let i = 0; i < n - 1; i++) {
      h[i] = Math.max(1e-12, xs[i + 1] - xs[i]);
      del[i] = (ys[i + 1] - ys[i]) / h[i];
    }
    for (let i = 1; i < n - 1; i++) {
      if (del[i - 1] * del[i] <= 0) {
        d[i] = 0;
      } else {
        const w1 = 2 * h[i] + h[i - 1];
        const w2 = h[i] + 2 * h[i - 1];
        d[i] = (w1 + w2) / (w1 / del[i - 1] + w2 / del[i]);
      }
    }
    // Endpoints (standard Fritsch-Carlson one-sided shape-preserving)
    const endSlope = (h0, h1, d0, d1) => {
      let s = ((2 * h0 + h1) * d0 - h0 * d1) / (h0 + h1);
      if (Math.sign(s) !== Math.sign(d0)) s = 0;
      else if (Math.sign(d0) !== Math.sign(d1) && Math.abs(s) > Math.abs(3 * d0)) s = 3 * d0;
      return s;
    };
    d[0] = endSlope(h[0], h[1], del[0], del[1]);
    d[n - 1] = endSlope(h[n - 2], h[n - 3], del[n - 1], del[n - 2]);
    return d;
  }

  // ---------- Main CI-NEB Physics Analyzer ----------
  function computePolCinebAnalysis(enabledCases, S) {
    if (!enabledCases || enabledCases.length < 2) return null;
    const opts = ensureCinebState() || { kSpring: 5.0, tempK: 300, attemptFreqHz: 1e13, forceTolEvA: 0.05, useHermite: true, eUnit: "mev" };

    // 1. Order images cleanly: respect manual roles (IS first, FS last) + natural/param ordering
    const withMeta = enabledCases.map((c, origIdx) => {
      const autoDet = detectCastepNebRoleAndOrder(c.folderPath, c.name, c.seed);
      const role = (c.nebRole && c.nebRole !== "AUTO") ? c.nebRole : autoDet.role;
      return { c, origIdx, role, autoDet };
    });

    const hasExplicitISorFS = withMeta.some(x => x.role === "IS" || x.role === "FS");
    const orderedWrap = [...withMeta];
    if (S.sortMode === "manual") {
      // Keep user's exact drag-drop table order (only enforce explicit IS/FS endpoints if set manually)
      orderedWrap.sort((a, b) => {
        const ra = a.c.nebRole === "IS" ? -1 : (a.c.nebRole === "FS" ? 1 : 0);
        const rb = b.c.nebRole === "IS" ? -1 : (b.c.nebRole === "FS" ? 1 : 0);
        if (ra !== rb) return ra - rb;
        return a.origIdx - b.origIdx;
      });
    } else if (hasExplicitISorFS || withMeta.every(x => x.autoDet.isExplicitNeb)) {
      orderedWrap.sort((a, b) => {
        const rank = (x) => {
          if (x.role === "IS") return -1e9;
          if (x.role === "FS") return 1e9;
          if (x.autoDet.orderKey !== null) return x.autoDet.orderKey;
          return Number.isFinite(x.c.paramVal) ? x.c.paramVal : x.origIdx;
        };
        return rank(a) - rank(b) || a.origIdx - b.origIdx;
      });
    } else {
      // Fallback to sweep param X (if distinct) or current insertion order
      const distinctX = new Set(orderedWrap.map(x => Number((x.c.paramVal || 0).toFixed(6)))).size;
      if (distinctX >= 2) orderedWrap.sort((a, b) => a.c.paramVal - b.c.paramVal);
    }

    const n = orderedWrap.length;
    const cases = orderedWrap.map(x => x.c);

    // 2. Build unwrapped minimum-image Cartesian coordinate trajectory R_i in R^(3M)
    const refAtoms = cases[0].crys?.atoms || [];
    const nAtoms = refAtoms.length;
    const canTrackCoords = nAtoms > 0 && cases.every(c => (c.crys?.atoms?.length || 0) === nAtoms);
    const wrapHalf = (d) => ((d % 1) + 1.5) % 1 - 0.5;
    const getCellMat = (c) => c.polar?.cellVectors || [[c.crys.aLen, 0, 0], [0, c.crys.bLen, 0], [0, 0, c.crys.cLen]];

    // Unwrapped fractional coordinates u_unwrapped[i][a] so periodic boundary crossings stay smooth!
    const unwrapFrac = [];
    const cartCoords = []; // cartCoords[i][a] = [x, y, z] in Å
    if (canTrackCoords) {
      for (let i = 0; i < n; i++) {
        const ats = cases[i].crys.atoms;
        const H = getCellMat(cases[i]);
        const curFrac = [];
        const curCart = [];
        for (let a = 0; a < nAtoms; a++) {
          let u = ats[a].u, v = ats[a].v, w = ats[a].w;
          if (i > 0) {
            const p = unwrapFrac[i - 1][a];
            u = p[0] + wrapHalf(u - p[0]);
            v = p[1] + wrapHalf(v - p[1]);
            w = p[2] + wrapHalf(w - p[2]);
          }
          curFrac.push([u, v, w]);
          curCart.push([
            u * H[0][0] + v * H[1][0] + w * H[2][0],
            u * H[0][1] + v * H[1][1] + w * H[2][1],
            u * H[0][2] + v * H[1][2] + w * H[2][2]
          ]);
        }
        unwrapFrac.push(curFrac);
        cartCoords.push(curCart);
      }
    }

    // Remove uniform center-of-mass drift across images (prevents spurious rigid translation inflating s_i!)
    if (canTrackCoords && nAtoms > 1) {
      let totM = 0;
      const masses = refAtoms.map(a => { const m = _getMassAmu(a.el); totM += m; return m; });
      const com0 = [0, 0, 0];
      for (let a = 0; a < nAtoms; a++) {
        com0[0] += masses[a] * cartCoords[0][a][0] / totM;
        com0[1] += masses[a] * cartCoords[0][a][1] / totM;
        com0[2] += masses[a] * cartCoords[0][a][2] / totM;
      }
      for (let i = 1; i < n; i++) {
        const com = [0, 0, 0];
        for (let a = 0; a < nAtoms; a++) {
          com[0] += masses[a] * cartCoords[i][a][0] / totM;
          com[1] += masses[a] * cartCoords[i][a][1] / totM;
          com[2] += masses[a] * cartCoords[i][a][2] / totM;
        }
        const dCom = [com[0] - com0[0], com[1] - com0[1], com[2] - com0[2]];
        // Only remove rigid drift if NOT all atoms constrained individually
        const hasFixed = Boolean(cases[i].polar?.fixedAtomKeys?.size);
        if (!hasFixed && Math.hypot(dCom[0], dCom[1], dCom[2]) < 2.0) {
          for (let a = 0; a < nAtoms; a++) {
            cartCoords[i][a][0] -= dCom[0];
            cartCoords[i][a][1] -= dCom[1];
            cartCoords[i][a][2] -= dCom[2];
          }
        }
      }
    }

    // Compute step distances Δs_i, cumulative path s_i, and direct IS->FS straight-line geodesic distance
    const stepDistA = new Array(n).fill(0);
    const sPathA = new Array(n).fill(0);
    const diffVecs = []; // diffVecs[i] = R_{i+1} - R_i as flat Float64Array(3*nAtoms)
    let directDistIStoFS = 0;

    if (canTrackCoords) {
      for (let i = 0; i < n - 1; i++) {
        const dv = new Float64Array(3 * nAtoms);
        let sq = 0;
        for (let a = 0; a < nAtoms; a++) {
          const dx = cartCoords[i + 1][a][0] - cartCoords[i][a][0];
          const dy = cartCoords[i + 1][a][1] - cartCoords[i][a][1];
          const dz = cartCoords[i + 1][a][2] - cartCoords[i][a][2];
          dv[3 * a] = dx; dv[3 * a + 1] = dy; dv[3 * a + 2] = dz;
          sq += dx * dx + dy * dy + dz * dz;
        }
        diffVecs.push(dv);
        stepDistA[i + 1] = Math.sqrt(sq);
        sPathA[i + 1] = sPathA[i] + stepDistA[i + 1];
      }
      let sqDir = 0;
      for (let a = 0; a < nAtoms; a++) {
        const dx = cartCoords[n - 1][a][0] - cartCoords[0][a][0];
        const dy = cartCoords[n - 1][a][1] - cartCoords[0][a][1];
        const dz = cartCoords[n - 1][a][2] - cartCoords[0][a][2];
        sqDir += dx * dx + dy * dy + dz * dz;
      }
      directDistIStoFS = Math.sqrt(sqDir);
    }

    const totalPathA = sPathA[n - 1];
    const hasSpatialPath = canTrackCoords && totalPathA > 1e-4;
    // Fallback coordinate if structures were identical or missing coordinates
    const effectiveS = hasSpatialPath
      ? sPathA
      : cases.map((c, i) => i / Math.max(1, n - 1));
    const totalEffectiveS = effectiveS[n - 1] || 1;
    const xiArr = effectiveS.map(s => s / Math.max(1e-9, totalEffectiveS));
    const tortuosity = (hasSpatialPath && directDistIStoFS > 1e-5) ? (totalPathA / directDistIStoFS) : 1.0;

    // 3. Extract energies (prefer dispersion-corrected Ecor if available consistently across all images, else Final E)
    const allHaveDisp = cases.every(c => Number.isFinite(c.polar?.dispEnergyEv));
    const energiesEv = cases.map(c => {
      if (allHaveDisp) return c.polar.dispEnergyEv;
      if (Number.isFinite(c.metrics?.eCorEv)) return c.metrics.eCorEv;
      if (Number.isFinite(c.polar?.finalEnergyEv)) return c.polar.finalEnergyEv;
      return NaN;
    });
    const validEnergies = energiesEv.filter(Number.isFinite);
    if (validEnergies.length < 2) return null;

    const eIS = Number.isFinite(energiesEv[0]) ? energiesEv[0] : validEnergies[0];
    const eFS = Number.isFinite(energiesEv[n - 1]) ? energiesEv[n - 1] : validEnergies[validEnergies.length - 1];
    const relEvFromIS = energiesEv.map(e => Number.isFinite(e) ? (e - eIS) : NaN);

    // Identify Climbing Image / Transition State (explicit manual CI role, or highest-energy interior image)
    let tsIdx = -1;
    const manualCiIdx = orderedWrap.findIndex((x, i) => i > 0 && i < n - 1 && x.c.nebRole === "CI");
    if (manualCiIdx > 0 && manualCiIdx < n - 1) {
      tsIdx = manualCiIdx;
    } else if (n >= 3) {
      let bestE = -Infinity;
      for (let i = 1; i < n - 1; i++) {
        if (Number.isFinite(energiesEv[i]) && energiesEv[i] > bestE) {
          bestE = energiesEv[i];
          tsIdx = i;
        }
      }
    }
    if (tsIdx < 0) tsIdx = Math.floor(n / 2);

    // 4. Improved Upwind NEB Tangents τ̂_i & True CI-NEB Force Projections (Henkelman & Jónsson 2000)
    const tangents = new Array(n).fill(null);
    const dot3N = (u, v) => { let s = 0; for (let k = 0; k < u.length; k++) s += u[k] * v[k]; return s; };
    const norm3N = (u) => Math.sqrt(dot3N(u, u));
    const normalize3N = (u) => {
      const m = norm3N(u);
      if (m < 1e-12) return null;
      const o = new Float64Array(u.length);
      for (let k = 0; k < u.length; k++) o[k] = u[k] / m;
      return o;
    };

    if (hasSpatialPath) {
      tangents[0] = normalize3N(diffVecs[0]);
      tangents[n - 1] = normalize3N(diffVecs[n - 2]);
      for (let i = 1; i < n - 1; i++) {
        const tp = diffVecs[i];     // R_{i+1} - R_i
        const tm = diffVecs[i - 1]; // R_i - R_{i-1}
        const ePrev = energiesEv[i - 1], eCur = energiesEv[i], eNext = energiesEv[i + 1];
        let rawT;
        if (Number.isFinite(ePrev) && Number.isFinite(eCur) && Number.isFinite(eNext)) {
          if (eNext > eCur && eCur > ePrev) {
            rawT = tp;
          } else if (eNext < eCur && eCur < ePrev) {
            rawT = tm;
          } else {
            const dEmax = Math.max(Math.abs(eNext - eCur), Math.abs(ePrev - eCur));
            const dEmin = Math.min(Math.abs(eNext - eCur), Math.abs(ePrev - eCur));
            rawT = new Float64Array(3 * nAtoms);
            const wP = eNext > ePrev ? dEmax : dEmin;
            const wM = eNext > ePrev ? dEmin : dEmax;
            for (let k = 0; k < rawT.length; k++) rawT[k] = wP * tp[k] + wM * tm[k];
            if (norm3N(rawT) < 1e-12) {
              for (let k = 0; k < rawT.length; k++) rawT[k] = tp[k] + tm[k];
            }
          }
        } else {
          rawT = new Float64Array(3 * nAtoms);
          for (let k = 0; k < rawT.length; k++) rawT[k] = tp[k] + tm[k];
        }
        tangents[i] = normalize3N(rawT);
      }
    }

    // Extract 3N force vectors per image (zeroing constrained atoms if IONIC_CONSTRAINTS specified)
    const kSpring = Number.isFinite(opts.kSpring) ? opts.kSpring : 5.0;
    let imagesWithForces = 0;
    const imageRows = [];

    for (let i = 0; i < n; i++) {
      const c = cases[i];
      const fList = c.polar?.forces || [];
      const fixedSet = c.polar?.fixedAtomKeys instanceof Set ? c.polar.fixedAtomKeys : null;
      const hasForces = canTrackCoords && fList.length >= nAtoms;
      if (hasForces) imagesWithForces++;

      let fPar = NaN;         // F · τ̂ (eV/Å); note dE/ds = -F_||
      let fPerpNorm = NaN;    // ||F_⊥|| (eV/Å)
      let fPerpMaxAtom = NaN; // max_a ||F_⊥,a|| (eV/Å)
      let fTotMaxAtom = NaN;  // max_a ||F_a|| (eV/Å) — exact Climbing-Image convergence metric!
      let fTotNorm = NaN;
      let fSpring = (i > 0 && i < n - 1 && hasSpatialPath) ? kSpring * (stepDistA[i + 1] - stepDistA[i]) : 0;
      let fNebMaxAtom = NaN;
      let forceVec3N = null;

      if (hasForces) {
        forceVec3N = new Float64Array(3 * nAtoms);
        let maxTot = 0, sqTot = 0;
        for (let a = 0; a < nAtoms; a++) {
          const at = c.crys.atoms[a];
          const fObj = fList.find(f => f.el === at.el && f.ion === at.ion) || fList[a];
          const isFixed = fixedSet && fixedSet.has(`${at.el}_${at.ion}`);
          const fx = (!isFixed && fObj) ? fObj.fx : 0;
          const fy = (!isFixed && fObj) ? fObj.fy : 0;
          const fz = (!isFixed && fObj) ? fObj.fz : 0;
          forceVec3N[3 * a] = fx;
          forceVec3N[3 * a + 1] = fy;
          forceVec3N[3 * a + 2] = fz;
          const mag = Math.hypot(fx, fy, fz);
          if (mag > maxTot) maxTot = mag;
          sqTot += mag * mag;
        }
        fTotMaxAtom = maxTot;
        fTotNorm = Math.sqrt(sqTot);

        if (tangents[i]) {
          const tau = tangents[i];
          fPar = dot3N(forceVec3N, tau);
          let sqPerp = 0, maxPerp = 0, maxNeb = 0;
          for (let a = 0; a < nAtoms; a++) {
            const p0 = forceVec3N[3 * a] - fPar * tau[3 * a];
            const p1 = forceVec3N[3 * a + 1] - fPar * tau[3 * a + 1];
            const p2 = forceVec3N[3 * a + 2] - fPar * tau[3 * a + 2];
            const pm = Math.hypot(p0, p1, p2);
            if (pm > maxPerp) maxPerp = pm;
            sqPerp += pm * pm;

            if (i === tsIdx) {
              // Climbing image: F_CI = F - 2 (F·τ̂) τ̂  (has same per-atom magnitude as F on tangent reflection)
              const c0 = forceVec3N[3 * a] - 2 * fPar * tau[3 * a];
              const c1 = forceVec3N[3 * a + 1] - 2 * fPar * tau[3 * a + 1];
              const c2 = forceVec3N[3 * a + 2] - 2 * fPar * tau[3 * a + 2];
              const cm = Math.hypot(c0, c1, c2);
              if (cm > maxNeb) maxNeb = cm;
            } else if (i > 0 && i < n - 1) {
              const n0 = p0 + fSpring * tau[3 * a];
              const n1 = p1 + fSpring * tau[3 * a + 1];
              const n2 = p2 + fSpring * tau[3 * a + 2];
              const nm = Math.hypot(n0, n1, n2);
              if (nm > maxNeb) maxNeb = nm;
            } else {
              if (pm > maxNeb) maxNeb = pm;
            }
          }
          fPerpNorm = Math.sqrt(sqPerp);
          fPerpMaxAtom = maxPerp;
          fNebMaxAtom = (i === 0 || i === n - 1) ? maxTot : maxNeb;
        } else {
          fNebMaxAtom = maxTot;
        }
      } else if (Number.isFinite(c.polar?.geomMaxForceEvA)) {
        fTotMaxAtom = c.polar.geomMaxForceEvA;
        fNebMaxAtom = c.polar.geomMaxForceEvA;
      }

      const roleLabel = i === 0 ? "IS" : (i === n - 1 ? "FS" : (i === tsIdx ? "CI-TS" : `Img ${i}`));
      imageRows.push({
        idx: i,
        caseObj: c,
        role: roleLabel,
        isIS: i === 0,
        isFS: i === n - 1,
        isTS: i === tsIdx,
        sA: effectiveS[i],
        xi: xiArr[i],
        stepA: stepDistA[i],
        energyEv: energiesEv[i],
        relEv: relEvFromIS[i],
        relMev: Number.isFinite(relEvFromIS[i]) ? relEvFromIS[i] * 1000.0 : NaN,
        hasForces,
        fPar,          // F·τ̂ (eV/Å)
        dEds: Number.isFinite(fPar) ? -fPar : NaN, // dE/ds = -F·τ̂ (eV/Å)
        fPerpNorm,
        fPerpMaxAtom,
        fTotNorm,
        fTotMaxAtom,
        fSpring: (i === 0 || i === n - 1 || i === tsIdx) ? 0 : fSpring,
        fNebMaxAtom,
        pPrimary: c.metrics?.primaryVal ?? NaN,
        p2dZ: c.metrics?.p2dAxis ?? NaN,
        dElPrimary: c.metrics?.dElRefVal ?? NaN,
        dIonPrimary: c.metrics?.dIonRefVal ?? NaN,
        scfConverged: c.polar?.scfConverged !== false,
        geomConverged: Boolean(c.polar?.geomConverged),
        forceVec3N
      });
    }

    // 5. Force-Informed Cubic Hermite Spline MEP Interpolation (Henkelman & Jónsson 2000)
    //    Uses exact dE/ds = -F_|| where available (when useHermite=true and forces exist), else PCHIP slopes.
    const validIdx = imageRows.map((r, i) => Number.isFinite(r.relEv) ? i : -1).filter(i => i >= 0);
    const xsV = validIdx.map(i => imageRows[i].sA);
    const ysV = validIdx.map(i => imageRows[i].relEv);
    const pchipSlopes = _computePchipSlopes(xsV, ysV);
    const useForceSlopes = Boolean(opts.useHermite && hasSpatialPath && imagesWithForces >= Math.max(2, Math.ceil(n * 0.6)));

    const slopesEvPerA = validIdx.map((origI, k) => {
      if (useForceSlopes && Number.isFinite(imageRows[origI].dEds)) {
        // Clamp extreme unrelaxed forces ONLY if they wildly contradict interval scale (> 6× secant) to prevent Runge overshoot
        const rawSlope = imageRows[origI].dEds;
        const secL = k > 0 ? Math.abs((ysV[k] - ysV[k - 1]) / Math.max(1e-6, xsV[k] - xsV[k - 1])) : 0;
        const secR = k < xsV.length - 1 ? Math.abs((ysV[k + 1] - ysV[k]) / Math.max(1e-6, xsV[k + 1] - xsV[k])) : 0;
        const maxRef = Math.max(0.5, 6.0 * Math.max(secL, secR));
        return Math.max(-maxRef, Math.min(maxRef, rawSlope));
      }
      return pchipSlopes[k];
    });

    const evalHermiteAt = (sVal) => {
      if (xsV.length < 2) return { eEv: ysV[0] || 0, d1: 0, d2: 0 };
      let seg = 0;
      if (sVal <= xsV[0]) seg = 0;
      else if (sVal >= xsV[xsV.length - 1]) seg = xsV.length - 2;
      else {
        for (let k = 0; k < xsV.length - 1; k++) {
          if (sVal >= xsV[k] && sVal <= xsV[k + 1]) { seg = k; break; }
        }
      }
      const h = Math.max(1e-9, xsV[seg + 1] - xsV[seg]);
      const u = Math.max(0, Math.min(1, (sVal - xsV[seg]) / h));
      const y0 = ysV[seg], y1 = ysV[seg + 1];
      const m0 = slopesEvPerA[seg] * h, m1 = slopesEvPerA[seg + 1] * h;
      const u2 = u * u, u3 = u2 * u;
      const eEv = (2 * u3 - 3 * u2 + 1) * y0 + (u3 - 2 * u2 + u) * m0 + (-2 * u3 + 3 * u2) * y1 + (u3 - u2) * m1;
      const d1 = ((6 * u2 - 6 * u) * y0 + (3 * u2 - 4 * u + 1) * m0 + (-6 * u2 + 6 * u) * y1 + (3 * u2 - 2 * u) * m1) / h;
      const d2 = ((12 * u - 6) * y0 + (6 * u - 4) * m0 + (-12 * u + 6) * y1 + (6 * u - 2) * m1) / (h * h);
      return { eEv, d1, d2 };
    };

    // Sample dense spline MEP (240 points) & analytically locate exact maximum (refined TS!)
    const splineCurve = [];
    const nSamp = 240;
    const sMin = xsV[0], sMax = xsV[xsV.length - 1];
    let splineTsS = imageRows[tsIdx].sA;
    let splineTsEv = imageRows[tsIdx].relEv;
    let splineTsCurvEvA2 = -0.1;

    for (let k = 0; k <= nSamp; k++) {
      const s = sMin + (sMax - sMin) * (k / nSamp);
      const val = evalHermiteAt(s);
      splineCurve.push({ sA: s, xi: s / Math.max(1e-9, totalEffectiveS), relEv: val.eEv, dEds: val.d1, d2Eds2: val.d2 });
      if (k > 0 && k < nSamp && val.eEv > splineTsEv) {
        splineTsEv = val.eEv;
        splineTsS = s;
        splineTsCurvEvA2 = val.d2;
      }
    }
    // Also check analytical roots of dE/du = 0 on every interval for exact saddle peak!
    for (let k = 0; k < xsV.length - 1; k++) {
      const h = Math.max(1e-9, xsV[k + 1] - xsV[k]);
      const y0 = ysV[k], y1 = ysV[k + 1], m0 = slopesEvPerA[k] * h, m1 = slopesEvPerA[k + 1] * h;
      // dE/du = a*u^2 + b*u + c = 0
      const qa = 6 * y0 + 3 * m0 - 6 * y1 + 3 * m1;
      const qb = -6 * y0 - 4 * m0 + 6 * y1 - 2 * m1;
      const qc = m0;
      const roots = [];
      if (Math.abs(qa) < 1e-12) {
        if (Math.abs(qb) > 1e-12) roots.push(-qc / qb);
      } else {
        const disc = qb * qb - 4 * qa * qc;
        if (disc >= 0) {
          const sq = Math.sqrt(disc);
          roots.push((-qb + sq) / (2 * qa), (-qb - sq) / (2 * qa));
        }
      }
      for (const r of roots) {
        if (r > 0.001 && r < 0.999) {
          const sR = xsV[k] + r * h;
          const evR = evalHermiteAt(sR);
          if (evR.d2 < 0 && evR.eEv > splineTsEv) {
            splineTsEv = evR.eEv;
            splineTsS = sR;
            splineTsCurvEvA2 = evR.d2;
          }
        }
      }
    }
    // Ensure curvature at discrete TS is captured if spline peak coincided with discrete image
    const curvAtDiscrete = evalHermiteAt(imageRows[tsIdx].sA).d2;
    if (splineTsCurvEvA2 >= 0 && curvAtDiscrete < 0) splineTsCurvEvA2 = curvAtDiscrete;

    // 6. Reaction Energies, Barriers, Convergence Diagnostics & TST Kinetics
    const ciRow = imageRows[tsIdx];
    const eaFwdEv = ciRow.energyEv - eIS;
    const eaRevEv = ciRow.energyEv - eFS;
    const dErxnEv = eFS - eIS;
    const eaSplineFwdEv = splineTsEv;
    const eaSplineRevEv = splineTsEv - dErxnEv;
    const tsSplineDeltaMev = (eaSplineFwdEv - eaFwdEv) * 1000.0;

    // Effective reduced mass & imaginary transition-state wavenumber ν‡ along τ̂_TS
    let effMassAmu = NaN, imagFreqCm1 = NaN;
    if (hasSpatialPath && tangents[tsIdx] && splineTsCurvEvA2 < -1e-6) {
      const tauTS = tangents[tsIdx];
      let mSum = 0;
      for (let a = 0; a < nAtoms; a++) {
        const w2 = tauTS[3 * a] ** 2 + tauTS[3 * a + 1] ** 2 + tauTS[3 * a + 2] ** 2;
        mSum += _getMassAmu(refAtoms[a].el) * w2;
      }
      if (mSum > 0.1) {
        effMassAmu = mSum;
        imagFreqCm1 = SQRT_EV_AMU_A2_TO_CM1 * Math.sqrt(Math.abs(splineTsCurvEvA2) / mSum);
      }
    }

    // Arrhenius / Eyring Harmonic TST Kinetics at opts.tempK
    const T = Math.max(1, Number(opts.tempK) || 300);
    const nu0 = Math.max(1e6, Number(opts.attemptFreqHz) || 1e13);
    const kbTEv = KB_EV_PER_K * T;
    const eaEffFwd = Math.max(0, eaFwdEv);
    const eaEffRev = Math.max(0, eaRevEv);
    const kFwdHz = nu0 * Math.exp(-eaEffFwd / kbTEv);
    const kRevHz = nu0 * Math.exp(-eaEffRev / kbTEv);
    const halfLifeFwdSec = kFwdHz > 0 ? Math.LN2 / kFwdHz : Infinity;
    const halfLifeRevSec = kRevHz > 0 ? Math.LN2 / kRevHz : Infinity;
    const stabilityKbT = eaEffFwd / kbTEv;

    // Force Convergence Verdict
    const tol = Math.max(0.005, Number(opts.forceTolEvA) || 0.05);
    const interRows = imageRows.filter((_, i) => i > 0 && i < n - 1);
    const maxFperpInter = interRows.reduce((m, r) => Number.isFinite(r.fPerpMaxAtom) ? Math.max(m, r.fPerpMaxAtom) : m, -1);
    const maxFnebAll = interRows.reduce((m, r) => Number.isFinite(r.fNebMaxAtom) ? Math.max(m, r.fNebMaxAtom) : m, -1);
    const fCiMax = Number.isFinite(ciRow.fTotMaxAtom) ? ciRow.fTotMaxAtom : -1;
    const fIsMax = Number.isFinite(imageRows[0].fTotMaxAtom) ? imageRows[0].fTotMaxAtom : -1;
    const fFsMax = Number.isFinite(imageRows[n - 1].fTotMaxAtom) ? imageRows[n - 1].fTotMaxAtom : -1;

    let convStatus = "no_forces";
    let convLabel = "Energies Only (No Forces in .castep)";
    let convColor = "#64748b";
    if (imagesWithForces > 0 || fCiMax >= 0) {
      const worstKey = Math.max(fCiMax >= 0 ? fCiMax : 0, maxFperpInter >= 0 ? maxFperpInter : 0);
      if (worstKey <= tol) {
        convStatus = "converged";
        convLabel = `Converged (≤ ${tol.toFixed(2)} eV/Å)`;
        convColor = "#15803d";
      } else if (worstKey <= tol * 2.5) {
        convStatus = "near";
        convLabel = `Nearly Converged (max ${worstKey.toFixed(3)} eV/Å)`;
        convColor = "#b45309";
      } else {
        convStatus = "unconverged";
        convLabel = `Needs Relaxation (max ${worstKey.toFixed(3)} eV/Å)`;
        convColor = "#dc2626";
      }
    }

    // 7. Per-Atom Displacement Trajectory & Transition-Mode Participation Breakdown
    const atomTrajectories = [];
    if (canTrackCoords) {
      const tauTS = tangents[tsIdx];
      for (let a = 0; a < nAtoms; a++) {
        const at0 = refAtoms[a];
        const label = `${at0.el}${at0.ion}`;
        const pIS = cartCoords[0][a];
        const pTS = cartCoords[tsIdx][a];
        const pFS = cartCoords[n - 1][a];
        const netVec = [pFS[0] - pIS[0], pFS[1] - pIS[1], pFS[2] - pIS[2]];
        const netShiftA = Math.hypot(netVec[0], netVec[1], netVec[2]);
        const tsShiftA = Math.hypot(pTS[0] - pIS[0], pTS[1] - pIS[1], pTS[2] - pIS[2]);
        let cumAtomPath = 0;
        const perImgDispFromIS = [];
        for (let i = 0; i < n; i++) {
          const pi = cartCoords[i][a];
          perImgDispFromIS.push(Math.hypot(pi[0] - pIS[0], pi[1] - pIS[1], pi[2] - pIS[2]));
          if (i > 0) {
            const pp = cartCoords[i - 1][a];
            cumAtomPath += Math.hypot(pi[0] - pp[0], pi[1] - pp[1], pi[2] - pp[2]);
          }
        }
        const modeWeightPct = tauTS
          ? (tauTS[3 * a] ** 2 + tauTS[3 * a + 1] ** 2 + tauTS[3 * a + 2] ** 2) * 100.0
          : (totalPathA > 1e-6 ? (cumAtomPath / totalPathA) * 100 : 0);
        const fTsMag = ciRow.forceVec3N
          ? Math.hypot(ciRow.forceVec3N[3 * a], ciRow.forceVec3N[3 * a + 1], ciRow.forceVec3N[3 * a + 2])
          : NaN;

        atomTrajectories.push({
          idx: a,
          el: at0.el,
          ion: at0.ion,
          label,
          massAmu: _getMassAmu(at0.el),
          netShiftA,
          netVec,
          tsShiftA,
          cumPathA: cumAtomPath,
          modeWeightPct,
          fTsMag,
          perImgDispFromIS,
          coordsByImage: cartCoords.map(img => img[a])
        });
      }
      atomTrajectories.sort((a, b) => b.modeWeightPct - a.modeWeightPct || b.cumPathA - a.cumPathA);
    }

    const dominantAtom = atomTrajectories[0] || null;

    return {
      nImages: n,
      nAtoms,
      formula: cases[0].crys?.formula || "System",
      hasSpatialPath,
      imagesWithForces,
      useForceSlopes,
      interpolationMethod: useForceSlopes ? "Cubic Hermite (Force-Informed)" : "Monotone PCHIP Cubic",
      tsIdx,
      ciRow,
      imageRows,
      splineCurve,
      evalHermiteAt,
      totalPathA,
      directDistIStoFS,
      tortuosity,
      eIS, eFS, eTS: ciRow.energyEv,
      eaFwdEv, eaRevEv, dErxnEv,
      eaFwdMev: eaFwdEv * 1000.0,
      eaRevMev: eaRevEv * 1000.0,
      dErxnMev: dErxnEv * 1000.0,
      eaFwdPerAtomMev: (eaFwdEv * 1000.0) / Math.max(1, nAtoms),
      eaRevPerAtomMev: (eaRevEv * 1000.0) / Math.max(1, nAtoms),
      eaSplineFwdEv, eaSplineRevEv,
      splineTsS, splineTsXi: splineTsS / Math.max(1e-9, totalEffectiveS),
      tsSplineDeltaMev,
      splineTsCurvEvA2,
      effMassAmu,
      imagFreqCm1,
      tempK: T,
      attemptFreqHz: nu0,
      kFwdHz, kRevHz,
      halfLifeFwdSec, halfLifeRevSec,
      halfLifeFwdS: halfLifeFwdSec,
      halfLifeRevS: halfLifeRevSec,
      stabilityKbT,
      kSpring,
      forceTolEvA: tol,
      fCiMax, fIsMax, fFsMax,
      ciMaxF: fCiMax,
      maxFperpInter, maxFnebAll,
      maxPerpForceImages: maxFperpInter,
      convStatus, convLabel, convColor,
      atomTrajectories,
      dominantAtom,
      cartCoords
    };
  }

  function formatHalfLife(sec) {
    if (!Number.isFinite(sec)) return "∞";
    if (sec < 1e-12) return `${(sec * 1e15).toFixed(2)} fs`;
    if (sec < 1e-9)  return `${(sec * 1e12).toFixed(2)} ps`;
    if (sec < 1e-6)  return `${(sec * 1e9).toFixed(2)} ns`;
    if (sec < 1e-3)  return `${(sec * 1e6).toFixed(2)} μs`;
    if (sec < 1.0)   return `${(sec * 1e3).toFixed(2)} ms`;
    if (sec < 60)    return `${sec.toFixed(2)} s`;
    if (sec < 3600)  return `${(sec / 60).toFixed(1)} min`;
    if (sec < 86400) return `${(sec / 3600).toFixed(1)} hr`;
    if (sec < 3.156e7) return `${(sec / 86400).toFixed(1)} d`;
    const yrs = sec / 3.156e7;
    if (yrs > 1e6) return `${yrs.toExponential(1)} yr`;
    return `${yrs.toFixed(1)} yr`;
  }

  // ---------- Publication-Grade 2-Panel CI-NEB Canvas Renderer ----------
  function drawPolCinebCanvas(ctx, width, height, S, st, activeCase, vpA, vpB) {
    const neb = S.sweepSummary?.ciNeb;
    const opts = ensureCinebState();
    const halfW = Math.floor(width / 2);

    if (!neb || neb.nImages < 2) {
      ctx.fillStyle = "#64748b";
      ctx.font = `600 14px ${st.fontFamily}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("Load Initial State (IS), intermediate images (01..0N), and Final State (FS) CASTEP folders", width / 2, height / 2 - 12);
      ctx.font = `12.5px ${st.fontFamily}`;
      ctx.fillText("or click '⛰️ CI-NEB Demo' in the left sidebar to inspect a complete CI-NEB reaction pathway.", width / 2, height / 2 + 14);
      return;
    }

    const eMeta = getEnergyUnitMeta(opts.eUnit);
    const toE = (evVal) => convertEnergyFromEv(evVal, opts.eUnit, neb.nAtoms);
    const getX = (row) => opts.xMode === "xi" ? row.xi : (opts.xMode === "index" ? row.idx : row.sA);
    const getSplineX = (pt) => opts.xMode === "xi" ? pt.xi : (opts.xMode === "index" ? pt.xi * (neb.nImages - 1) : pt.sA);
    const xAxisLbl = opts.xMode === "xi"
      ? "Normalized Reaction Coordinate ξ"
      : (opts.xMode === "index" ? "NEB Image Index" : "Reaction Coordinate s (Å)");

    const subMode = opts.subMode || "mep_forces";
    const polLegOn = typeof global.isPlotLegendVisible !== "function" || global.isPlotLegendVisible("pol-main-canvas");

    // Helper: Panel (a) CI-NEB Minimum Energy Path ΔE(s) with Hermite Spline + Barrier Arrows
    const drawMepPanel = (x0, y0, pw, ph, titleStr, vp) => {
      const xs = neb.imageRows.map(getX);
      const ys = neb.imageRows.map(r => toE(r.relEv)).filter(Number.isFinite);
      const spYs = neb.splineCurve.map(pt => toE(pt.relEv)).filter(Number.isFinite);
      const xLo = Math.min(...xs), xHi = Math.max(...xs);
      const xSpan = Math.max(1e-6, xHi - xLo);
      const xPad = xSpan * 0.12;
      const yMinAll = Math.min(0, ...ys, ...spYs);
      const yMaxAll = Math.max(1e-3, ...ys, ...spYs);
      const ySpan = Math.max(1e-3, yMaxAll - yMinAll);
      const topHeadroom = (opts.showSummaryBox !== false) ? 0.44 : (opts.showBarrierLabels !== false ? 0.28 : 0.16);

      const gA = global._polDrawBoxAxes(
        ctx, x0, y0, pw, ph,
        xLo - xPad, xHi + xPad, yMinAll - ySpan * 0.14, yMaxAll + ySpan * topHeadroom,
        xAxisLbl, eMeta.axis, titleStr, st, { zeroYLine: true, vp }
      );

      ctx.save();
      global._polClipPlotBox(ctx, gA);
      const ptsAvoid = [];
      const obs = [];

      // Shaded fill under MEP curve
      const spPoly = [];
      ctx.beginPath();
      neb.splineCurve.forEach((pt, idx) => {
        const sx = gA.toX(getSplineX(pt)), sy = gA.toY(toE(pt.relEv));
        spPoly.push([sx, sy]);
        if (idx === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
      });
      const yZeroPx = gA.toY(0);
      ctx.lineTo(spPoly[spPoly.length - 1][0], yZeroPx);
      ctx.lineTo(spPoly[0][0], yZeroPx);
      ctx.closePath();
      const grad = ctx.createLinearGradient(0, gA.py, 0, gA.py + gA.ph);
      grad.addColorStop(0, "rgba(180, 83, 9, 0.22)");
      grad.addColorStop(1, "rgba(180, 83, 9, 0.02)");
      ctx.fillStyle = grad;
      ctx.fill();

      // Main Hermite / PCHIP MEP Curve
      ctx.strokeStyle = "#b45309";
      ctx.lineWidth = Math.max(2.2, st.lineWidth + 0.4);
      ctx.beginPath();
      spPoly.forEach(([sx, sy], idx) => { if (idx === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy); });
      ctx.stroke();
      if (global.PlotLegendPlacer) global.PlotLegendPlacer.samplePolyline(spPoly, gA.px, gA.py, gA.pw, gA.ph, ptsAvoid, 9);

      // Local force-tangent ticks at each intermediate image (visual proof of force-consistent Hermite slope!)
      if (neb.useForceSlopes) {
        const dxRange = Math.max(1e-6, xHi - xLo);
        const tickHalfX = dxRange * 0.032;
        const sToXScale = opts.xMode === "xi" ? (1 / Math.max(1e-9, neb.totalPathA || 1)) : (opts.xMode === "index" ? ((neb.nImages - 1) / Math.max(1e-9, neb.totalPathA || 1)) : 1);
        ctx.strokeStyle = "#0f766e";
        ctx.lineWidth = 1.6;
        neb.imageRows.forEach(r => {
          if (!Number.isFinite(r.dEds) || !Number.isFinite(r.relEv)) return;
          const xC = getX(r), yC = toE(r.relEv);
          const slopeYPerX = (convertEnergyFromEv(r.dEds, opts.eUnit, neb.nAtoms)) / Math.max(1e-9, sToXScale);
          ctx.beginPath();
          ctx.moveTo(gA.toX(xC - tickHalfX), gA.toY(yC - slopeYPerX * tickHalfX));
          ctx.lineTo(gA.toX(xC + tickHalfX), gA.toY(yC + slopeYPerX * tickHalfX));
          ctx.stroke();
        });
      }

      // Vertical Forward & Reverse Barrier Arrows at Climbing Image (CI-TS)
      const ciR = neb.imageRows[neb.tsIdx];
      if (opts.showBarrierLabels !== false && ciR && Number.isFinite(ciR.relEv)) {
        const sxTS = gA.toX(getX(ciR));
        const syTS = gA.toY(toE(ciR.relEv));
        const syIS = gA.toY(0);
        const syFS = gA.toY(toE(neb.dErxnEv));
        const hasAsym = Math.abs(neb.dErxnMev) > 2.0;
        const xArrFwd = hasAsym ? sxTS - 10 : sxTS;
        const xArrRev = hasAsym ? sxTS + 10 : sxTS;

        // Subtle horizontal reference dashed lines from IS, FS & TS apex cap
        ctx.strokeStyle = "#94a3b8";
        ctx.lineWidth = 1.0;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.moveTo(gA.toX(xs[0]), syIS); ctx.lineTo(xArrFwd, syIS);
        ctx.moveTo(xArrRev, syFS); ctx.lineTo(gA.toX(xs[xs.length - 1]), syFS);
        if (hasAsym) {
          ctx.moveTo(xArrFwd - 4, syTS); ctx.lineTo(xArrRev + 4, syTS);
        }
        ctx.stroke();
        ctx.setLineDash([]);

        // Forward barrier double arrow (slightly left of TS if ΔE_rxn != 0)
        ctx.strokeStyle = "#dc2626";
        ctx.lineWidth = 1.8;
        ctx.beginPath(); ctx.moveTo(xArrFwd, syIS - 2); ctx.lineTo(xArrFwd, syTS + 2); ctx.stroke();
        ctx.fillStyle = "#dc2626";
        ctx.beginPath(); ctx.moveTo(xArrFwd, syTS + 1); ctx.lineTo(xArrFwd - 3.5, syTS + 7); ctx.lineTo(xArrFwd + 3.5, syTS + 7); ctx.closePath(); ctx.fill();
        ctx.beginPath(); ctx.moveTo(xArrFwd, syIS - 1); ctx.lineTo(xArrFwd - 3.5, syIS - 7); ctx.lineTo(xArrFwd + 3.5, syIS - 7); ctx.closePath(); ctx.fill();
        if (global.PlotLegendPlacer) global.PlotLegendPlacer.samplePolyline([[xArrFwd, syTS], [xArrFwd, syIS]], gA.px, gA.py, gA.pw, gA.ph, ptsAvoid, 9);

        if (hasAsym) {
          ctx.strokeStyle = "#2563eb";
          ctx.lineWidth = 1.6;
          ctx.beginPath(); ctx.moveTo(xArrRev, syFS - 2); ctx.lineTo(xArrRev, syTS + 2); ctx.stroke();
          ctx.fillStyle = "#2563eb";
          ctx.beginPath(); ctx.moveTo(xArrRev, syTS + 1); ctx.lineTo(xArrRev - 3.2, syTS + 7); ctx.lineTo(xArrRev + 3.2, syTS + 7); ctx.closePath(); ctx.fill();
          ctx.beginPath(); ctx.moveTo(xArrRev, syFS - 1); ctx.lineTo(xArrRev - 3.2, syFS - 7); ctx.lineTo(xArrRev + 3.2, syFS - 7); ctx.closePath(); ctx.fill();
          if (global.PlotLegendPlacer) global.PlotLegendPlacer.samplePolyline([[xArrRev, syTS], [xArrRev, syFS]], gA.px, gA.py, gA.pw, gA.ph, ptsAvoid, 9);
        }

        const eaTxt = `E_{a}^{→} = ${toE(neb.eaFwdEv).toFixed(eMeta.dec)} ${eMeta.label}`;
        const syMid = Math.max(gA.py + 24, Math.min(gA.py + gA.ph - 22, 0.5 * (syTS + syIS)));
        global._polDrawPillLabel(ctx, eaTxt, sxTS, syMid, {
          font: `700 ${Math.max(10.5, st.legendSize - 0.5)}px ${st.fontFamily}`,
          fontPx: Math.max(10.5, st.legendSize - 0.5),
          color: "#991b1b",
          border: "#fca5a5",
          align: "center",
          valign: "middle",
          minX: gA.px + 6,
          maxX: gA.px + gA.pw - 6
        });
        obs.push({ x: sxTS - 68, y: syMid - 12, w: 136, h: 24 });

        // TS Crown Pill above saddle point
        const tsPillTxt = `CI-TS (${ciR.caseObj.name.slice(0, 14)})`;
        global._polDrawPillLabel(ctx, tsPillTxt, sxTS, syTS - 11, {
          font: `700 ${Math.max(9.8, st.legendSize - 1)}px ${st.fontFamily}`,
          fontPx: Math.max(9.8, st.legendSize - 1),
          color: "#7f1d1d",
          border: "#fca5a5",
          align: "center",
          valign: "bottom",
          minX: gA.px + 6,
          maxX: gA.px + gA.pw - 6
        });
        obs.push({ x: sxTS - 72, y: syTS - 36, w: 144, h: 42 });
        if (global.PlotLegendPlacer) {
          for (let dx = -66; dx <= 66; dx += 14) {
            ptsAvoid.push([sxTS + dx, syTS - 24], [sxTS + dx, syTS - 12], [sxTS + dx, syMid]);
          }
        }
      }

      // Discrete Image Nodes (IS green, FS blue, CI-TS red diamond/circle, Active amber halo)
      neb.imageRows.forEach(r => {
        if (!Number.isFinite(r.relEv)) return;
        const sx = gA.toX(getX(r)), sy = gA.toY(toE(r.relEv));
        const isAct = r.caseObj === activeCase;
        if (isAct) {
          ctx.fillStyle = "rgba(180, 83, 9, 0.24)";
          ctx.beginPath(); ctx.arc(sx, sy, 10.5, 0, Math.PI * 2); ctx.fill();
        }
        if (r.isTS) {
          // Red Diamond for Climbing Image TS
          const rad = isAct ? 6.8 : 6.0;
          ctx.fillStyle = "#dc2626";
          ctx.strokeStyle = "#ffffff";
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(sx, sy - rad); ctx.lineTo(sx + rad, sy);
          ctx.lineTo(sx, sy + rad); ctx.lineTo(sx - rad, sy);
          ctx.closePath(); ctx.fill(); ctx.stroke();
        } else {
          ctx.fillStyle = isAct ? "#b45309" : (r.isIS ? "#059669" : (r.isFS ? "#2563eb" : "#ffffff"));
          ctx.strokeStyle = isAct ? "#78350f" : (r.isIS ? "#065f46" : (r.isFS ? "#1e40af" : "#78350f"));
          ctx.lineWidth = isAct ? 2.4 : 2.0;
          ctx.beginPath(); ctx.arc(sx, sy, isAct ? 5.6 : 4.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        }
        // Subtle IS / FS endpoint tags (also register as obstacles so Info Box never covers them!)
        if (r.isIS || r.isFS) {
          ctx.fillStyle = r.isIS ? "#065f46" : "#1e40af";
          ctx.font = `800 10.5px ${st.fontFamily}`;
          ctx.textAlign = "center";
          ctx.textBaseline = "top";
          ctx.fillText(r.isIS ? "IS" : "FS", sx, sy + 8);
          obs.push({ x: sx - 16, y: sy - 10, w: 32, h: 34 });
        }
      });

      ctx.restore();

      // Summary Diagnostics Box (toggleable via Info Box checkbox or top Legend button; auto-placed cleanly avoiding curves, CI-TS & IS/FS!)
      if (polLegOn && opts.showSummaryBox !== false) {
        ctx.save();
        const sFmt = neb.totalPathA < 0.5 ? neb.totalPathA.toFixed(3) : neb.totalPathA.toFixed(2);
        const diagLines = [
          `${neb.useForceSlopes ? "Hermite MEP" : "PCHIP MEP"}  •  s = ${sFmt} Å`,
          `E_{a}^{→} / E_{a}^{←} = ${toE(neb.eaFwdEv).toFixed(eMeta.dec)} / ${toE(neb.eaRevEv).toFixed(eMeta.dec)} ${eMeta.label}`,
          `ΔE_{rxn} = ${global._polFmtSciSigned(toE(neb.dErxnEv), eMeta.dec)} ${eMeta.label}${Number.isFinite(neb.imagFreqCm1) ? `  •  ν^{‡}≈${neb.imagFreqCm1.toFixed(0)}i` : ""}`
        ];
        if (Number.isFinite(neb.halfLifeFwdSec)) {
          diagLines.push(`t_{1/2}(${neb.tempK}K) = ${formatHalfLife(neb.halfLifeFwdSec)}  •  ${neb.convStatus === "converged" ? "Conv." : "Check F"}`);
        }
        const boxPx = Math.max(9.2, st.legendSize - 1.3);
        ctx.font = `${boxPx}px ${st.fontFamily}`;
        const bw = Math.min(gA.pw - 14, Math.max(...diagLines.map(l => global._polMeasureSci(ctx, l))) + 14);
        const lH = boxPx + 3.8;
        const bh = diagLines.length * lH + 6;
        const pos = global.PlotLegendPlacer
          ? global.PlotLegendPlacer.findBestPos(gA.px, gA.py, gA.pw, gA.ph, bw, bh, ptsAvoid, { prefer: "tl", pad: 6, obstacles: obs })
          : { x: gA.px + 7, y: gA.py + 7 };
        ctx.fillStyle = "rgba(255,255,255,0.95)";
        ctx.strokeStyle = "#cbd5e1";
        ctx.lineWidth = 0.95;
        ctx.fillRect(pos.x, pos.y, bw, bh);
        ctx.strokeRect(pos.x, pos.y, bw, bh);
        ctx.fillStyle = st.inkColor;
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        diagLines.forEach((l, li) => global._polDrawSci(ctx, l, pos.x + 7, pos.y + 3 + (li + 0.5) * lH - 1.5));
        ctx.restore();
      }

      S.panelGeoms.push({ id: "CINEB_MEP", ...gA, neb, getX, toE, eMeta });
    };

    if (subMode === "mep_forces") {
      drawMepPanel(76, 44, halfW - 98, height - 100, "(a) CI-NEB Minimum Energy Path & Saddle Point", vpA);

      // PANEL (b): CI-NEB Force Projections (Tangential F_|| = -dE/ds, Perpendicular max|F_⊥|, & Climbing Image |F_CI|)
      const xs = neb.imageRows.map(getX);
      const xLo = Math.min(...xs), xHi = Math.max(...xs);
      const xPad = Math.max(1e-6, xHi - xLo) * 0.12;

      const fParVals = neb.imageRows.map(r => r.fPar).filter(Number.isFinite);
      const fPerpVals = neb.imageRows.map(r => r.fPerpMaxAtom).filter(Number.isFinite);
      const fTotVals = neb.imageRows.map(r => r.fTotMaxAtom).filter(Number.isFinite);
      const hasAnyForce = fParVals.length > 0 || fTotVals.length > 0;

      const yPool = [0, opts.forceTolEvA, ...fParVals, ...fPerpVals, ...fTotVals];
      const yLo = hasAnyForce ? Math.min(-0.08, ...yPool) : -0.5;
      const yHi = hasAnyForce ? Math.max(opts.forceTolEvA * 2.2, ...yPool) : 0.5;
      const yPad = Math.max(0.04, (yHi - yLo) * 0.18);

      const gB = global._polDrawBoxAxes(
        ctx, halfW + 70, 44, width - halfW - 94, height - 100,
        xLo - xPad, xHi + xPad, yLo - yPad * 0.7, yHi + yPad * 1.4,
        xAxisLbl, "Projected Force (eV/Å)",
        "(b) CI-NEB Forces: F_{∥} (Tangent), |F_{⊥}|_{max} & |F_{CI}|",
        st, { zeroYLine: true, vp: vpB }
      );

      ctx.save();
      global._polClipPlotBox(ctx, gB);
      const fPts = [];

      if (!hasAnyForce) {
        ctx.fillStyle = "#64748b";
        ctx.font = `600 12.5px ${st.fontFamily}`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("Cartesian atomic forces not found in loaded .castep files.", gB.px + gB.pw / 2, gB.py + gB.ph / 2 - 10);
        ctx.font = `11.5px ${st.fontFamily}`;
        ctx.fillText("Enable 'calculate_stress / forces' or upload GeomOpt/Energy .castep outputs.", gB.px + gB.pw / 2, gB.py + gB.ph / 2 + 12);
      } else {
        // Green convergence band |F| <= forceTolEvA
        const yTolHi = gB.toY(opts.forceTolEvA);
        const yTolLo = gB.toY(-opts.forceTolEvA);
        ctx.fillStyle = "rgba(22, 163, 74, 0.08)";
        ctx.fillRect(gB.px, yTolHi, gB.pw, Math.max(2, yTolLo - yTolHi));
        ctx.strokeStyle = "#16a34a";
        ctx.lineWidth = 1.2;
        ctx.setLineDash([5, 4]);
        ctx.beginPath(); ctx.moveTo(gB.px, yTolHi); ctx.lineTo(gB.px + gB.pw, yTolHi); ctx.stroke();
        ctx.setLineDash([]);

        // Draw series helper
        const drawSeries = (getter, col, dash, lw, marker) => {
          const poly = [];
          ctx.strokeStyle = col;
          ctx.lineWidth = lw;
          ctx.setLineDash(dash);
          ctx.beginPath();
          let started = false;
          neb.imageRows.forEach(r => {
            const v = getter(r);
            if (!Number.isFinite(v)) return;
            const sx = gB.toX(getX(r)), sy = gB.toY(v);
            poly.push([sx, sy, r]);
            if (!started) { ctx.moveTo(sx, sy); started = true; } else ctx.lineTo(sx, sy);
          });
          ctx.stroke();
          ctx.setLineDash([]);
          if (global.PlotLegendPlacer) global.PlotLegendPlacer.samplePolyline(poly.map(p => [p[0], p[1]]), gB.px, gB.py, gB.pw, gB.ph, fPts, 9);
          poly.forEach(([sx, sy, r]) => {
            const isAct = r.caseObj === activeCase;
            ctx.fillStyle = isAct ? "#b45309" : col;
            ctx.strokeStyle = "#ffffff";
            ctx.lineWidth = 1.3;
            if (marker === "diamond") {
              const rad = isAct ? 6.0 : 4.8;
              ctx.beginPath();
              ctx.moveTo(sx, sy - rad); ctx.lineTo(sx + rad, sy);
              ctx.lineTo(sx, sy + rad); ctx.lineTo(sx - rad, sy);
              ctx.closePath(); ctx.fill(); ctx.stroke();
            } else if (marker === "square") {
              const sz = isAct ? 4.8 : 3.8;
              ctx.fillRect(sx - sz, sy - sz, sz * 2, sz * 2);
              ctx.strokeRect(sx - sz, sy - sz, sz * 2, sz * 2);
            } else {
              ctx.beginPath(); ctx.arc(sx, sy, isAct ? 5.4 : 4.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
            }
          });
        };

        drawSeries(r => r.fPar, "#2563eb", [], Math.max(2.0, st.lineWidth + 0.2), "circle");
        drawSeries(r => r.fPerpMaxAtom, "#0f766e", [5, 3], Math.max(1.8, st.lineWidth), "square");
        drawSeries(r => r.fTotMaxAtom, "#dc2626", [2, 2], Math.max(1.6, st.lineWidth * 0.9), "diamond");
      }

      ctx.restore();

      // Legend for Panel (b)
      if (polLegOn && hasAnyForce) {
        ctx.save();
        const leg = [
          { col: "#2563eb", txt: "F_{∥} = F·τ̂ (Tangent, = −dE/ds)" },
          { col: "#0f766e", txt: "max|F_{⊥}| (Perp. residual)" },
          { col: "#dc2626", txt: "max|F_{tot}| (CI-TS target)" },
          { col: "#16a34a", txt: `Conv. tol ±${opts.forceTolEvA.toFixed(2)} eV/Å` }
        ];
        const lPx = Math.max(9.8, st.legendSize - 0.8);
        ctx.font = `700 ${lPx}px ${st.fontFamily}`;
        const lwB = Math.min(gB.pw - 14, Math.max(...leg.map(l => global._polMeasureSci(ctx, l.txt))) + 30);
        const lhB = lPx + 4.5;
        const bhB = leg.length * lhB + 8;
        const posB = global.PlotLegendPlacer
          ? global.PlotLegendPlacer.findBestPos(gB.px, gB.py, gB.pw, gB.ph, lwB, bhB, fPts, { prefer: "tr", pad: 6 })
          : { x: gB.px + gB.pw - lwB - 7, y: gB.py + 7 };
        ctx.fillStyle = "rgba(255,255,255,0.94)";
        ctx.strokeStyle = "#cbd5e1";
        ctx.lineWidth = 1.0;
        ctx.fillRect(posB.x, posB.y, lwB, bhB);
        ctx.strokeRect(posB.x, posB.y, lwB, bhB);
        ctx.textAlign = "left"; ctx.textBaseline = "middle";
        leg.forEach((l, li) => {
          const yr = posB.y + 4 + (li + 0.5) * lhB - 2;
          ctx.fillStyle = l.col;
          ctx.fillRect(posB.x + 7, yr - 2, 11, 3.5);
          ctx.fillStyle = st.inkColor;
          global._polDrawSci(ctx, l.txt, posB.x + 22, yr);
        });
        ctx.restore();
      }
      S.panelGeoms.push({ id: "CINEB_FORCES", ...gB, neb, getX });

    } else if (subMode === "mep_polar") {
      drawMepPanel(76, 44, halfW - 98, height - 100, "(a) CI-NEB Minimum Energy Path ΔE(s)", vpA);

      // PANEL (b): Polarization P(s) & Electronic / Ionic Evolution along CI-NEB Pathway
      const meta = global._polMetricMeta(S.unit, S.axis);
      const xs = neb.imageRows.map(getX);
      const xLo = Math.min(...xs), xHi = Math.max(...xs);
      const xPad = Math.max(1e-6, xHi - xLo) * 0.12;
      const ionVals = neb.imageRows.map(r => r.dIonPrimary).filter(Number.isFinite);
      const elVals  = neb.imageRows.map(r => r.dElPrimary).filter(Number.isFinite);
      const hasIonDecomp = ionVals.length >= 2 && Math.max(...ionVals.map(Math.abs)) > 1e-4;
      const hasElDecomp  = elVals.length >= 2  && Math.max(...elVals.map(Math.abs)) > 1e-4;
      const yPool = [];
      neb.imageRows.forEach(r => {
        if (Number.isFinite(r.pPrimary)) yPool.push(r.pPrimary);
        if (hasElDecomp && Number.isFinite(r.dElPrimary)) yPool.push(r.dElPrimary);
        if (hasIonDecomp && Number.isFinite(r.dIonPrimary)) yPool.push(r.dIonPrimary);
      });
      const yLo = yPool.length ? Math.min(...yPool) : -10;
      const yHi = yPool.length ? Math.max(...yPool) : 10;
      const yPad = Math.max(0.5, (yHi - yLo) * 0.18);
      const bTitle = (hasIonDecomp || hasElDecomp)
        ? `(b) Polarization ${meta.sci} & Ionic / Electronic Share Along CI-NEB`
        : `(b) Polarization ${meta.sci} Evolution Along CI-NEB Pathway`;

      const gB = global._polDrawBoxAxes(
        ctx, halfW + 70, 44, width - halfW - 94, height - 100,
        xLo - xPad, xHi + xPad, yLo - yPad, yHi + yPad,
        xAxisLbl, `${meta.sci} (${meta.unit})`,
        bTitle,
        st, { zeroYLine: true, vp: vpB }
      );
      ctx.save();
      global._polClipPlotBox(ctx, gB);
      const pPts = [];
      const drawP = (getter, col, dash, lw) => {
        const poly = [];
        ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.setLineDash(dash);
        ctx.beginPath();
        let st0 = false;
        neb.imageRows.forEach(r => {
          const yv = getter(r);
          if (!Number.isFinite(yv)) return;
          const sx = gB.toX(getX(r)), sy = gB.toY(yv);
          poly.push([sx, sy]);
          if (!st0) { ctx.moveTo(sx, sy); st0 = true; } else ctx.lineTo(sx, sy);
        });
        ctx.stroke(); ctx.setLineDash([]);
        if (global.PlotLegendPlacer) global.PlotLegendPlacer.samplePolyline(poly, gB.px, gB.py, gB.pw, gB.ph, pPts, 9);
      };
      if (hasIonDecomp) drawP(r => r.dIonPrimary, "#d97706", [5, 3], 1.6);
      if (hasElDecomp)  drawP(r => r.dElPrimary, "#2563eb", [3, 3], 1.6);
      drawP(r => r.pPrimary, "#059669", [], Math.max(2.2, st.lineWidth + 0.3));
      neb.imageRows.forEach(r => {
        if (!Number.isFinite(r.pPrimary)) return;
        const sx = gB.toX(getX(r)), sy = gB.toY(r.pPrimary);
        const isAct = r.caseObj === activeCase;
        ctx.fillStyle = isAct ? "#b45309" : (r.isTS ? "#dc2626" : "#059669");
        ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.arc(sx, sy, isAct ? 5.6 : 4.3, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      });
      ctx.restore();

      if (polLegOn) {
        ctx.save();
        const leg = [{ col: "#059669", txt: `Total ${meta.sci} (${meta.unit})` }];
        if (hasIonDecomp) leg.push({ col: "#d97706", txt: "Ionic ΔP_{ion}" });
        if (hasElDecomp)  leg.push({ col: "#2563eb", txt: "Electronic ΔP_{el}" });
        const lPx = Math.max(9.8, st.legendSize - 0.6);
        ctx.font = `700 ${lPx}px ${st.fontFamily}`;
        const lwB = Math.min(gB.pw - 14, Math.max(...leg.map(l => global._polMeasureSci(ctx, l.txt))) + 30);
        const lhB = lPx + 4.5;
        const bhB = leg.length * lhB + 8;
        const posB = global.PlotLegendPlacer
          ? global.PlotLegendPlacer.findBestPos(gB.px, gB.py, gB.pw, gB.ph, lwB, bhB, pPts, { prefer: "tl", pad: 6 })
          : { x: gB.px + 7, y: gB.py + 7 };
        ctx.fillStyle = "rgba(255,255,255,0.94)"; ctx.strokeStyle = "#cbd5e1"; ctx.lineWidth = 1.0;
        ctx.fillRect(posB.x, posB.y, lwB, bhB); ctx.strokeRect(posB.x, posB.y, lwB, bhB);
        ctx.textAlign = "left"; ctx.textBaseline = "middle";
        leg.forEach((l, li) => {
          const yr = posB.y + 4 + (li + 0.5) * lhB - 2;
          ctx.fillStyle = l.col; ctx.fillRect(posB.x + 7, yr - 2, 11, 3.5);
          ctx.fillStyle = st.inkColor; global._polDrawSci(ctx, l.txt, posB.x + 22, yr);
        });
        ctx.restore();
      }
      S.panelGeoms.push({ id: "CINEB_POLAR", ...gB, neb, getX, meta });

    } else {
      // subMode === "atoms_struct":
      // PANEL (a): Per-Atom Cumulative Displacement Δr_a(s) along CI-NEB Pathway
      const xs = neb.imageRows.map(getX);
      const xLo = Math.min(...xs), xHi = Math.max(...xs);
      const xPad = Math.max(1e-6, xHi - xLo) * 0.12;
      const topAtoms = neb.atomTrajectories.slice(0, 7);
      const maxDisp = Math.max(0.01, ...topAtoms.flatMap(a => a.perImgDispFromIS));
      const gA = global._polDrawBoxAxes(
        ctx, 76, 44, halfW - 98, height - 100,
        xLo - xPad, xHi + xPad, -maxDisp * 0.05, maxDisp * 1.25,
        xAxisLbl, "Atomic Displacement |Δr_{i}(s)| (Å)",
        "(a) Per-Atom Displacement Trajectory from IS",
        st, { vp: vpA }
      );
      const PAL = ["#dc2626", "#2563eb", "#059669", "#d97706", "#7c3aed", "#0891b2", "#be185d"];
      ctx.save();
      global._polClipPlotBox(ctx, gA);
      const aPts = [];
      topAtoms.forEach((at, ai) => {
        const col = PAL[ai % PAL.length];
        const poly = [];
        ctx.strokeStyle = col;
        ctx.lineWidth = ai === 0 ? 2.4 : 1.7;
        ctx.beginPath();
        neb.imageRows.forEach((r, ri) => {
          const sx = gA.toX(getX(r)), sy = gA.toY(at.perImgDispFromIS[ri] || 0);
          poly.push([sx, sy]);
          if (ri === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
        });
        ctx.stroke();
        if (global.PlotLegendPlacer) global.PlotLegendPlacer.samplePolyline(poly, gA.px, gA.py, gA.pw, gA.ph, aPts, 9);
        neb.imageRows.forEach((r, ri) => {
          const sx = gA.toX(getX(r)), sy = gA.toY(at.perImgDispFromIS[ri] || 0);
          ctx.fillStyle = r.caseObj === activeCase ? "#b45309" : col;
          ctx.beginPath(); ctx.arc(sx, sy, r.caseObj === activeCase ? 4.8 : 3.2, 0, Math.PI * 2); ctx.fill();
        });
      });
      ctx.restore();

      if (polLegOn && topAtoms.length) {
        ctx.save();
        const lPx = Math.max(9.5, st.legendSize - 1);
        ctx.font = `700 ${lPx}px ${st.fontFamily}`;
        const legA = topAtoms.map((at, ai) => ({ col: PAL[ai % PAL.length], txt: `${at.label} (${at.modeWeightPct.toFixed(0)}%)` }));
        const lwA = Math.min(gA.pw - 14, Math.max(90, ...legA.map(l => ctx.measureText(l.txt).width)) + 26);
        const lhA = lPx + 4.5;
        const bhA = legA.length * lhA + 8;
        const posA = global.PlotLegendPlacer
          ? global.PlotLegendPlacer.findBestPos(gA.px, gA.py, gA.pw, gA.ph, lwA, bhA, aPts, { prefer: "tl", pad: 6 })
          : { x: gA.px + 7, y: gA.py + 7 };
        ctx.fillStyle = "rgba(255,255,255,0.94)"; ctx.strokeStyle = "#cbd5e1"; ctx.lineWidth = 1.0;
        ctx.fillRect(posA.x, posA.y, lwA, bhA); ctx.strokeRect(posA.x, posA.y, lwA, bhA);
        ctx.textAlign = "left"; ctx.textBaseline = "middle";
        legA.forEach((l, li) => {
          const yr = posA.y + 4 + (li + 0.5) * lhA;
          ctx.fillStyle = l.col; ctx.fillRect(posA.x + 7, yr - 2, 10, 3.5);
          ctx.fillStyle = st.inkColor; ctx.fillText(l.txt, posA.x + 21, yr);
        });
        ctx.restore();
      }
      S.panelGeoms.push({ id: "CINEB_ATOMS", ...gA, neb, getX });

      // PANEL (b): Live Side-View Crystal Trajectory Overlay (IS ghost -> Active Image -> FS target + motion arrows!)
      const activeIdx = Math.max(0, neb.imageRows.findIndex(r => r.caseObj === activeCase));
      const actRow = neb.imageRows[activeIdx] || neb.imageRows[neb.tsIdx];
      if (neb.hasSpatialPath && neb.cartCoords.length === neb.nImages) {
        const allX = neb.cartCoords.flatMap(img => img.map(p => p[0]));
        const allZ = neb.cartCoords.flatMap(img => img.map(p => p[2]));
        const xMin = Math.min(...allX), xMax = Math.max(...allX);
        const zMin = Math.min(...allZ), zMax = Math.max(...allZ);
        const span = Math.max(3.5, xMax - xMin, zMax - zMin) * 1.32;
        const cx = 0.5 * (xMin + xMax), cz = 0.5 * (zMin + zMax);

        const gB = global._polDrawBoxAxes(
          ctx, halfW + 70, 44, width - halfW - 94, height - 100,
          cx - span * 0.55, cx + span * 0.55, cz - span * 0.5, cz + span * 0.5,
          "Cartesian x (Å)", "Cartesian z (Å)",
          `(b) Atomic Pathway Overlay [${actRow.role}: s = ${actRow.sA.toFixed(2)} Å]`,
          st, { vp: vpB }
        );

        ctx.save();
        global._polClipPlotBox(ctx, gB);
        const cpk = global.PP_CPK || {};
        // 1) Draw full dashed trajectory tracks IS -> ... -> FS for every atom
        for (let a = 0; a < neb.nAtoms; a++) {
          ctx.strokeStyle = "rgba(180, 83, 9, 0.45)";
          ctx.lineWidth = 1.6;
          ctx.setLineDash([3, 3]);
          ctx.beginPath();
          for (let i = 0; i < neb.nImages; i++) {
            const sx = gB.toX(neb.cartCoords[i][a][0]);
            const sy = gB.toY(neb.cartCoords[i][a][2]);
            if (i === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
          }
          ctx.stroke();
          ctx.setLineDash([]);

          // Ghost IS (green outline) & FS (blue outline)
          const pIS = neb.cartCoords[0][a], pFS = neb.cartCoords[neb.nImages - 1][a];
          ctx.strokeStyle = "rgba(5, 150, 105, 0.6)"; ctx.lineWidth = 1.4;
          ctx.beginPath(); ctx.arc(gB.toX(pIS[0]), gB.toY(pIS[2]), 6.5, 0, Math.PI * 2); ctx.stroke();
          ctx.strokeStyle = "rgba(37, 99, 235, 0.6)";
          ctx.beginPath(); ctx.arc(gB.toX(pFS[0]), gB.toY(pFS[2]), 6.5, 0, Math.PI * 2); ctx.stroke();
        }
        // 2) Draw active image glossy atoms + labels
        const actCoords = neb.cartCoords[actRow.idx];
        const refAts = neb.imageRows[0].caseObj.crys.atoms;
        for (let a = 0; a < neb.nAtoms; a++) {
          const sx = gB.toX(actCoords[a][0]);
          const sy = gB.toY(actCoords[a][2]);
          const col = cpk[refAts[a].el] || { fill: "#64748b", stroke: "#1e293b" };
          if (typeof global._ppDrawGlossyAtom === "function") {
            global._ppDrawGlossyAtom(ctx, sx, sy, 10.5, col.fill, col.stroke);
          } else {
            ctx.fillStyle = col.fill; ctx.beginPath(); ctx.arc(sx, sy, 10, 0, Math.PI * 2); ctx.fill();
          }
          ctx.fillStyle = "#0f172a";
          ctx.font = `700 10.5px ${st.fontFamily}`;
          ctx.textAlign = "left";
          ctx.textBaseline = "middle";
          ctx.fillText(`${refAts[a].el}${refAts[a].ion}`, sx + 13, sy);
        }
        ctx.restore();
        S.panelGeoms.push({ id: "CINEB_STRUCT", ...gB, neb, getX });
      }
    }
  }

  // ---------- Hover Handler for CI-NEB Canvas Panels ----------
  function handlePolCinebHover(g, mx, my, rd) {
    const neb = g.neb;
    if (!neb || !rd) return false;
    const opts = ensureCinebState();
    const xHover = g.fromX ? g.fromX(mx) : (g.xLo + ((mx - g.px) / Math.max(1, g.pw)) * (g.xHi - g.xLo));
    const yHover = g.fromY ? g.fromY(my) : (g.yLo + ((g.py + g.ph - my) / Math.max(1, g.ph)) * (g.yHi - g.yLo));

    if (g.id === "CINEB_STRUCT") {
      const S = global.POL_SWEEP_STATE;
      const actCase = S?.cases?.[S.activeCaseIdx] || neb.imageRows[neb.tsIdx]?.caseObj;
      const actRow = neb.imageRows.find(r => r.caseObj === actCase) || neb.imageRows[neb.tsIdx] || neb.imageRows[0];
      const coords = neb.cartCoords?.[actRow.idx] || [];
      let nearA = -1, nearPx = Infinity;
      for (let a = 0; a < coords.length; a++) {
        const dx = g.toX(coords[a][0]) - mx;
        const dy = g.toY(coords[a][2]) - my;
        const d = Math.hypot(dx, dy);
        if (d < nearPx) { nearPx = d; nearA = a; }
      }
      const traj = nearA >= 0 ? neb.atomTrajectories.find(t => t.idx === nearA) : null;
      if (traj && nearPx <= 28) {
        const r = coords[nearA];
        rd.innerHTML =
          `<strong>[${actRow.role}] Atom ${global._ppEsc(traj.label)}</strong> · ` +
          `(x, z) = (<strong>${r[0].toFixed(3)}</strong>, <strong>${r[2].toFixed(3)}</strong>) Å · ` +
          `Net IS→FS = <strong>${traj.netShiftA.toFixed(3)} Å</strong> · ` +
          `Shift @ TS = <strong>${traj.tsShiftA.toFixed(3)} Å</strong> · ` +
          `Mode participation = <strong>${traj.modeWeightPct.toFixed(1)}%</strong>`;
      } else {
        const dom = neb.dominantAtom;
        rd.innerHTML =
          `<strong>[${actRow.role}] ${global._ppEsc(actRow.caseObj.name)}</strong> · ` +
          `Cursor (x, z) = (${xHover.toFixed(2)}, ${yHover.toFixed(2)}) Å · ` +
          `s = <strong>${actRow.sA.toFixed(3)} Å</strong>` +
          `${dom ? ` · Lead mobile atom: <strong>${global._ppEsc(dom.label)}</strong> (Δr = ${dom.netShiftA.toFixed(3)} Å, ${dom.modeWeightPct.toFixed(1)}%)` : ""}`;
      }
      return true;
    }

    // Find nearest image along active X coordinate
    let bestRow = neb.imageRows[0], bestDist = Infinity;
    for (const r of neb.imageRows) {
      const d = Math.abs(g.getX(r) - xHover);
      if (d < bestDist) { bestDist = d; bestRow = r; }
    }

    if (g.id === "CINEB_MEP") {
      const sEval = opts.xMode === "xi"
        ? Math.max(0, Math.min(1, xHover)) * Math.max(1e-9, neb.totalPathA || 1)
        : (opts.xMode === "index" ? (xHover / Math.max(1, neb.nImages - 1)) * Math.max(1e-9, neb.totalPathA || 1) : xHover);
      const sp = neb.evalHermiteAt(sEval);
      const eSp = g.toE(sp.eEv);
      rd.innerHTML =
        `<strong>[${bestRow.role}] ${global._ppEsc(bestRow.caseObj.name)}</strong> · ` +
        `s = <strong>${bestRow.sA.toFixed(3)} Å</strong> (ξ=${bestRow.xi.toFixed(2)}) · ` +
        `ΔE = <strong>${g.toE(bestRow.relEv).toFixed(g.eMeta.dec)} ${g.eMeta.label}</strong> ` +
        `(Spline @ cursor: ${eSp.toFixed(g.eMeta.dec)} ${g.eMeta.label})` +
        `${Number.isFinite(bestRow.fPar) ? ` · F<sub>∥</sub> = <strong>${global._polFmtSigned(bestRow.fPar, 4)} eV/Å</strong>` : ""}`;
      return true;
    }
    if (g.id === "CINEB_FORCES") {
      rd.innerHTML =
        `<strong>[${bestRow.role}] ${global._ppEsc(bestRow.caseObj.name)}</strong> · ` +
        `F<sub>∥</sub> = <strong style="color:#2563eb;">${Number.isFinite(bestRow.fPar) ? global._polFmtSigned(bestRow.fPar, 4) : "—"} eV/Å</strong> · ` +
        `max|F<sub>⊥</sub>| = <strong style="color:#0f766e;">${Number.isFinite(bestRow.fPerpMaxAtom) ? bestRow.fPerpMaxAtom.toFixed(4) : "—"} eV/Å</strong> · ` +
        `max|F<sub>tot</sub>| = <strong style="color:#dc2626;">${Number.isFinite(bestRow.fTotMaxAtom) ? bestRow.fTotMaxAtom.toFixed(4) : "—"} eV/Å</strong> · ` +
        `F<sub>spring</sub> = ${global._polFmtSigned(bestRow.fSpring, 4)} eV/Å`;
      return true;
    }
    if (g.id === "CINEB_POLAR") {
      rd.innerHTML =
        `<strong>[${bestRow.role}] ${global._ppEsc(bestRow.caseObj.name)}</strong> · ` +
        `s = <strong>${bestRow.sA.toFixed(3)} Å</strong> · ` +
        `${g.meta.html} = <strong style="color:#059669;">${global._polFmtSigned(bestRow.pPrimary, g.meta.dec)} ${g.meta.unit}</strong> · ` +
        `ΔE = <strong>${bestRow.relMev.toFixed(1)} meV/f.u.</strong>`;
      return true;
    }
    if (g.id === "CINEB_ATOMS" || g.id === "CINEB_STRUCT") {
      const dom = neb.dominantAtom;
      rd.innerHTML =
        `<strong>[${bestRow.role}] ${global._ppEsc(bestRow.caseObj.name)}</strong> · ` +
        `s = <strong>${bestRow.sA.toFixed(3)} Å</strong> (step Δs = ${bestRow.stepA.toFixed(3)} Å)` +
        `${dom ? ` · Lead mobile atom: <strong>${dom.label}</strong> (|Δr| = ${(dom.perImgDispFromIS[bestRow.idx] || 0).toFixed(3)} Å, mode share ${dom.modeWeightPct.toFixed(1)}%)` : ""}`;
      return true;
    }
    return false;
  }

  // ---------- Render Dedicated CI-NEB Tables (Image Table + Atomic Trajectory Table) ----------
  function renderPolCinebTables() {
    const S = global.POL_SWEEP_STATE;
    const card = document.getElementById("pol-cineb-tables-wrap");
    const neb = S?.sweepSummary?.ciNeb;
    if (!card) return;
    const show = Boolean(neb && (S.activeView === "ci_neb" || neb.nImages >= 3));
    card.style.display = show ? "flex" : "none";
    if (!show) return;

    const opts = ensureCinebState();
    const eMeta = getEnergyUnitMeta(opts.eUnit);
    const toE = (ev) => convertEnergyFromEv(ev, opts.eUnit, neb.nAtoms);

    const metaEl = document.getElementById("pol-cineb-meta-summary");
    if (metaEl) {
      metaEl.innerHTML =
        `<strong>${neb.nImages} images</strong> (IS → ${Math.max(0, neb.nImages - 2)} intermediate → FS) · ` +
        `E<sub>a</sub><sup>→</sup> = <strong>${toE(neb.eaFwdEv).toFixed(eMeta.dec)} ${eMeta.label}</strong> · ` +
        `E<sub>a</sub><sup>←</sup> = <strong>${toE(neb.eaRevEv).toFixed(eMeta.dec)} ${eMeta.label}</strong> · ` +
        `<span style="color:${neb.convColor}; font-weight:700;">${neb.convLabel}</span>`;
    }

    const tbImg = document.getElementById("pol-cineb-images-tbody");
    if (tbImg) {
      const activeC = S.cases[S.activeCaseIdx];
      tbImg.innerHTML = neb.imageRows.map(r => {
        const isAct = r.caseObj === activeC;
        const caseIdxInS = S.cases.indexOf(r.caseObj);
        const roleBg = r.isTS ? "#fee2e2" : (r.isIS ? "#dcfce7" : (r.isFS ? "#dbeafe" : "#f1f5f9"));
        const roleCol = r.isTS ? "#991b1b" : (r.isIS ? "#166534" : (r.isFS ? "#1e40af" : "#334155"));
        const checkF = r.isTS ? r.fTotMaxAtom : (r.isIS || r.isFS ? r.fTotMaxAtom : r.fPerpMaxAtom);
        const fBadge = !Number.isFinite(checkF)
          ? `<span class="badge badge-slate" style="font-size:10px;">No F</span>`
          : (checkF <= opts.forceTolEvA
              ? `<span class="badge badge-green" style="font-size:10px;">✓ Conv</span>`
              : (checkF <= opts.forceTolEvA * 2.5
                  ? `<span class="badge badge-amber" style="font-size:10px;">~ Near</span>`
                  : `<span class="badge" style="background:#fee2e2; color:#991b1b; font-size:10px;">High F</span>`));
        const curRoleSel = r.caseObj.nebRole || "AUTO";
        return `
          <tr onclick="selectPolSweepCaseIdx(${caseIdxInS})" style="cursor:pointer; ${isAct ? "background:#fff7ed; font-weight:600;" : (r.isTS ? "background:#fef2f2;" : "")}">
            <td style="text-align:center; font-weight:700;">${r.idx}</td>
            <td onclick="event.stopPropagation()">
              <select class="castep-input-sm" style="padding:1px 5px; font-size:11px; font-weight:700; background:${roleBg}; color:${roleCol}; border-color:${roleCol}44; width:76px;"
                onchange="setPolCinebCaseRole(${caseIdxInS}, this.value)" title="Assign explicit NEB role (Auto, IS, Img, CI-TS, FS)">
                <option value="AUTO" ${curRoleSel === "AUTO" ? "selected" : ""}>${r.role} (Auto)</option>
                <option value="IS" ${curRoleSel === "IS" ? "selected" : ""}>IS (Start)</option>
                <option value="IMG" ${curRoleSel === "IMG" ? "selected" : ""}>Image</option>
                <option value="CI" ${curRoleSel === "CI" ? "selected" : ""}>CI-TS</option>
                <option value="FS" ${curRoleSel === "FS" ? "selected" : ""}>FS (End)</option>
              </select>
            </td>
            <td style="font-weight:700; white-space:nowrap;">${global._ppEsc(r.caseObj.name)}</td>
            <td style="font-variant-numeric:tabular-nums;">${r.sA.toFixed(3)}</td>
            <td style="font-variant-numeric:tabular-nums;">${r.xi.toFixed(3)}</td>
            <td style="font-variant-numeric:tabular-nums;">${r.idx === 0 ? "—" : r.stepA.toFixed(3)}</td>
            <td style="font-variant-numeric:tabular-nums;">${Number.isFinite(r.energyEv) ? r.energyEv.toFixed(5) : "—"}</td>
            <td style="font-variant-numeric:tabular-nums; font-weight:700; color:${r.isTS ? "#b91c1c" : "#0f172a"};">${Number.isFinite(r.relEv) ? global._polFmtSigned(toE(r.relEv), eMeta.dec) : "—"}</td>
            <td style="font-variant-numeric:tabular-nums; color:#2563eb; font-weight:600;">${Number.isFinite(r.fPar) ? global._polFmtSigned(r.fPar, 4) : "—"}</td>
            <td style="font-variant-numeric:tabular-nums; color:#0f766e; font-weight:600;">${Number.isFinite(r.fPerpMaxAtom) ? r.fPerpMaxAtom.toFixed(4) : "—"}</td>
            <td style="font-variant-numeric:tabular-nums; color:${r.isTS ? "#dc2626" : "#334155"}; font-weight:700;">${Number.isFinite(r.fTotMaxAtom) ? r.fTotMaxAtom.toFixed(4) : "—"}</td>
            <td style="font-variant-numeric:tabular-nums;">${(r.isIS || r.isFS || r.isTS) ? "0.0000" : global._polFmtSigned(r.fSpring, 4)}</td>
            <td style="font-variant-numeric:tabular-nums;">${Number.isFinite(r.p2dZ) ? global._polFmtSigned(r.p2dZ, 2) : "—"}</td>
            <td>${fBadge}</td>
          </tr>
        `;
      }).join("");
    }

    const tbAt = document.getElementById("pol-cineb-atoms-tbody");
    const atMeta = document.getElementById("pol-cineb-atoms-meta");
    if (atMeta) {
      atMeta.innerHTML = neb.hasSpatialPath
        ? `Total path <strong>s = ${neb.totalPathA.toFixed(3)} Å</strong> · Direct IS→FS = <strong>${neb.directDistIStoFS.toFixed(3)} Å</strong> · Curvature ratio = <strong>${neb.tortuosity.toFixed(3)}</strong>${Number.isFinite(neb.imagFreqCm1) ? ` · Mode m<sub>eff</sub> = <strong>${neb.effMassAmu.toFixed(1)} amu</strong>, ν<sup>‡</sup> ≈ <strong>${neb.imagFreqCm1.toFixed(0)}i cm<sup>−1</sup></strong>` : ""}`
        : "Coordinates required across all images for per-atom trajectory breakdown.";
    }
    if (tbAt) {
      if (!neb.atomTrajectories.length) {
        tbAt.innerHTML = `<tr><td colspan="8" style="text-align:center; padding:14px; color:#64748b;">Atomic coordinates not aligned across images.</td></tr>`;
      } else {
        const cpk = global.PP_CPK || {};
        tbAt.innerHTML = neb.atomTrajectories.map(a => {
          const dot = (cpk[a.el] || { fill: "#64748b" }).fill;
          const barW = Math.min(100, Math.max(2, a.modeWeightPct));
          return `
            <tr>
              <td style="font-weight:700; white-space:nowrap;">
                <span style="display:inline-block; width:9px; height:9px; border-radius:50%; background:${dot}; border:1px solid #334155; margin-right:5px;"></span>${global._ppEsc(a.label)}
              </td>
              <td style="font-variant-numeric:tabular-nums;">${a.massAmu.toFixed(2)}</td>
              <td style="font-variant-numeric:tabular-nums; font-weight:700;">${a.netShiftA.toFixed(4)}</td>
              <td style="font-family:ui-monospace, monospace; font-size:11px;">(${a.netVec.map(v => global._polFmtSigned(v, 3)).join(", ")})</td>
              <td style="font-variant-numeric:tabular-nums;">${a.tsShiftA.toFixed(4)}</td>
              <td style="font-variant-numeric:tabular-nums; font-weight:600;">${a.cumPathA.toFixed(4)}</td>
              <td style="font-variant-numeric:tabular-nums;">${Number.isFinite(a.fTsMag) ? a.fTsMag.toFixed(4) : "—"}</td>
              <td>
                <div style="display:flex; align-items:center; gap:6px;">
                  <div style="flex:1; min-width:56px; height:6px; background:#efe6d9; border-radius:999px; overflow:hidden;">
                    <div style="width:${barW}%; height:100%; background:${a.modeWeightPct > 25 ? "#b45309" : "#2f6f5e"};"></div>
                  </div>
                  <strong style="font-variant-numeric:tabular-nums; min-width:40px; text-align:right;">${a.modeWeightPct.toFixed(1)}%</strong>
                </div>
              </td>
            </tr>
          `;
        }).join("");
      }
    }
  }

  // ---------- Interactive CI-NEB Controls & Animated Pathway Playback ----------
  function syncPolCinebControlsBar() {
    const S = global.POL_SWEEP_STATE;
    const bar = document.getElementById("pol-cineb-ctrl-bar");
    if (!bar || !S) return;
    const show = S.activeView === "ci_neb";
    bar.style.display = show ? "flex" : "none";
    if (!show) { stopPolCinebPlay(); return; }
    const opts = ensureCinebState();
    const setV = (id, v) => { const el = document.getElementById(id); if (el) el.value = String(v); };
    setV("pol-cineb-submode", opts.subMode);
    setV("pol-cineb-xmode", opts.xMode);
    setV("pol-cineb-eunit", opts.eUnit);
    setV("pol-cineb-kspring", opts.kSpring);
    setV("pol-cineb-temp", opts.tempK);
    const hCb = document.getElementById("pol-cineb-hermite");
    if (hCb) hCb.checked = Boolean(opts.useHermite);
    const boxCb = document.getElementById("pol-cineb-infobox");
    if (boxCb) boxCb.checked = opts.showSummaryBox !== false;
    const lblCb = document.getElementById("pol-cineb-labels");
    if (lblCb) lblCb.checked = opts.showBarrierLabels !== false;
    const playBtn = document.getElementById("pol-cineb-play-btn");
    if (playBtn) playBtn.textContent = opts.playing ? "⏸ Pause" : "▶ Play";
  }

  function onPolCinebControlChange() {
    const opts = ensureCinebState();
    if (!opts) return;
    opts.subMode = document.getElementById("pol-cineb-submode")?.value || "mep_forces";
    opts.xMode = document.getElementById("pol-cineb-xmode")?.value || "path_s";
    opts.eUnit = document.getElementById("pol-cineb-eunit")?.value || "mev";
    const ks = parseFloat(document.getElementById("pol-cineb-kspring")?.value);
    if (Number.isFinite(ks) && ks >= 0) opts.kSpring = ks;
    const tk = parseFloat(document.getElementById("pol-cineb-temp")?.value);
    if (Number.isFinite(tk) && tk >= 1) opts.tempK = tk;
    opts.useHermite = Boolean(document.getElementById("pol-cineb-hermite")?.checked);
    const boxCb = document.getElementById("pol-cineb-infobox");
    if (boxCb) opts.showSummaryBox = Boolean(boxCb.checked);
    const lblCb = document.getElementById("pol-cineb-labels");
    if (lblCb) opts.showBarrierLabels = Boolean(lblCb.checked);
    if (typeof global._polRecomputeAll === "function") global._polRecomputeAll();
    if (typeof global.renderPolSweepAll === "function") global.renderPolSweepAll();
  }
  global.onPolCinebControlChange = onPolCinebControlChange;

  function setPolCinebCaseRole(caseIdx, roleVal) {
    const S = global.POL_SWEEP_STATE;
    if (!S || !S.cases[caseIdx]) return;
    // Only 1 explicit IS, 1 explicit FS, 1 explicit CI at a time
    if (roleVal === "IS" || roleVal === "FS" || roleVal === "CI") {
      S.cases.forEach((c, idx) => { if (idx !== caseIdx && c.nebRole === roleVal) c.nebRole = "AUTO"; });
    }
    S.cases[caseIdx].nebRole = roleVal;
    if (typeof global._polRecomputeAll === "function") global._polRecomputeAll();
    if (typeof global.renderPolSweepAll === "function") global.renderPolSweepAll();
  }
  global.setPolCinebCaseRole = setPolCinebCaseRole;

  function stopPolCinebPlay() {
    const opts = ensureCinebState();
    if (!opts) return;
    opts.playing = false;
    if (opts.playTimer) { clearInterval(opts.playTimer); opts.playTimer = null; }
    const playBtn = document.getElementById("pol-cineb-play-btn");
    if (playBtn) playBtn.textContent = "▶ Play";
  }

  function togglePolCinebPlay() {
    const S = global.POL_SWEEP_STATE;
    const opts = ensureCinebState();
    if (!S || !opts || !S.cases.length) return;
    if (opts.playing) {
      stopPolCinebPlay();
      return;
    }
    opts.playing = true;
    const playBtn = document.getElementById("pol-cineb-play-btn");
    if (playBtn) playBtn.textContent = "⏸ Pause";
    opts.playTimer = setInterval(() => {
      const neb = S.sweepSummary?.ciNeb;
      if (!neb || S.activeView !== "ci_neb") { stopPolCinebPlay(); return; }
      const curRowIdx = neb.imageRows.findIndex(r => r.caseObj === S.cases[S.activeCaseIdx]);
      const nextRow = neb.imageRows[(curRowIdx + 1) % neb.imageRows.length];
      const targetIdx = S.cases.indexOf(nextRow.caseObj);
      if (targetIdx >= 0 && typeof global.selectPolSweepCaseIdx === "function") {
        global.selectPolSweepCaseIdx(targetIdx);
      }
    }, 850);
  }
  global.togglePolCinebPlay = togglePolCinebPlay;

  // ---------- Dedicated CI-NEB Folder Upload Handler ----------
  async function handlePolCinebFolderUpload(event) {
    const input = event?.target;
    const files = Array.from(input?.files || []);
    if (input) input.value = "";
    if (!files.length) return;
    if (typeof global.loadPolSweepFileList === "function") {
      await global.loadPolSweepFileList(files, true, { autoSwitchCineb: true });
    }
  }
  global.handlePolCinebFolderUpload = handlePolCinebFolderUpload;

  // ---------- Realistic 9-Image CASTEP CI-NEB Demo (Asymmetric 2D Bilayer / Janus Polar Switching) ----------
  function loadPolCinebDemo() {
    const S = global.POL_SWEEP_STATE;
    if (!S) return;
    stopPolCinebPlay();
    S.cases = [];
    S.paramName = "CI-NEB Image";
    S.paramUnit = "";
    S.axis = "z";
    S.unit = "p2d";
    S.methodMode = "auto";
    S.dEffA = 6.70;
    S.sortMode = "param";
    S.sortAsc = true;

    const a = 4.106, c = 26.0;
    const area = a * a * Math.sin(Math.PI / 3);
    const vol = area * c;
    const cellVectors = [[a, 0, 0], [-0.5 * a, a * Math.sin(Math.PI / 3), 0], [0, 0, c]];
    const pqZ = (16.02176634 * c) / vol;

    // 9-image CI-NEB pathway (IS -> Img 1..3 -> Img 4 [CI-TS] -> Img 5..7 -> FS)
    // Asymmetric double-well (Janus / strained α-In2Se3): E_a^fwd = 82.4 meV/f.u., E_a^rev = 64.2 meV/f.u., ΔE_rxn = +18.2 meV/f.u.
    const xiPts = [0.0, 0.125, 0.25, 0.375, 0.50, 0.625, 0.75, 0.875, 1.0];
    const folderNames = ["00_IS", "01_Img1", "02_Img2", "03_Img3", "04_CI_TS", "05_Img5", "06_Img6", "07_Img7", "08_FS"];
    const roles = ["IS", "IMG", "IMG", "IMG", "CI", "IMG", "IMG", "IMG", "FS"];
    const baseE = -3124.81542;
    const dE_barrier = 0.0733; // eV symmetric barrier component
    const dE_asym = 0.0182;    // eV final-state asymmetry (E_FS - E_IS = +18.2 meV)

    xiPts.forEach((xi, idx) => {
      const lam = 2 * xi - 1; // [-1, +1]
      const eRelEv = dE_barrier * Math.pow(1 - lam * lam, 2) + dE_asym * (0.5 * (1 + Math.sin(0.5 * Math.PI * lam)));
      const eTot = baseE + eRelEv;

      // Exact analytical derivative dE/dxi -> realistic consistent forces along mobile Se2 path!
      const dEdLam = -4 * dE_barrier * lam * (1 - lam * lam) + dE_asym * 0.25 * Math.PI * Math.cos(0.5 * Math.PI * lam);
      // Curved in-plane + out-of-plane shift of central Se2 (real 2D zincblende->wurtzite lateral+vertical hop)
      const uSe2 = 0.33333 + 0.33333 * xi;
      const vSe2 = 0.66667 - 0.33333 * xi;
      const wSe2 = 0.5000 + 0.0220 * lam + 0.0085 * (1 - lam * lam); // buckles slightly outward at saddle!
      const wIn1 = 0.4408 + 0.0042 * lam;
      const wIn2 = 0.5592 + 0.0042 * lam;

      const atoms = [
        { el: "Se", ion: 1, u: 0.00000, v: 0.00000, w: 0.3712 },
        { el: "In", ion: 1, u: 0.33333, v: 0.66667, w: wIn1 },
        { el: "Se", ion: 2, u: uSe2,    v: vSe2,    w: wSe2 },
        { el: "In", ion: 2, u: 0.66667, v: 0.33333, w: wIn2 },
        { el: "Se", ion: 3, u: 0.00000, v: 0.00000, w: 0.6288 }
      ];

      // Path derivative scale ds/dlam ≈ 1.48 Å; F_|| = -dE/ds = -(dE/dlam) / 1.48 projected onto local hop vector
      const fParTarget = (idx === 0 || idx === 8) ? 0.0 : (idx === 4 ? -0.0018 : (-dEdLam / 1.48));
      const perpResid = (idx === 0 || idx === 8) ? 0.003 : (idx === 4 ? 0.011 : (0.014 + 0.007 * Math.sin(idx * 1.7)));
      // Unit tangent approximation for Se2 hop direction in Cartesian (x, y, z)
      const tx = 0.86, ty = -0.35, tz = 0.36;
      const forces = [
        { el: "Se", ion: 1, fx: 0.0012 * lam, fy: -0.0008, fz: -0.004 * (1 - lam * lam) },
        { el: "In", ion: 1, fx: -0.08 * fParTarget * tx, fy: -0.08 * fParTarget * ty, fz: 0.011 * lam },
        { el: "Se", ion: 2, fx: fParTarget * tx + perpResid * 0.35, fy: fParTarget * ty + perpResid * 0.65, fz: fParTarget * tz + perpResid * 0.45 },
        { el: "In", ion: 2, fx: -0.08 * fParTarget * tx, fy: -0.08 * fParTarget * ty, fz: -0.011 * lam },
        { el: "Se", ion: 3, fx: -0.0012 * lam, fy: 0.0008, fz: 0.004 * (1 - lam * lam) }
      ];

      const p2dZ = 11.40 * Math.tanh(1.55 * lam) / Math.tanh(1.55);
      const p3dZ = p2dZ / (c * 100.0);
      const pIonZ = 0.62 * p3dZ;
      const pElZ  = 0.38 * p3dZ;
      const isTS = idx === 4;

      const polar = {
        hasBerry: true,
        taskType: isTS ? "CI-NEB (TS)" : (idx === 0 ? "GeomOpt (IS)" : (idx === 8 ? "GeomOpt (FS)" : "CI-NEB")),
        recipRows: [
          { label: "G_1", dir: [1, 0, 0], elec: 0, ionic: 0, total: 0, quantum: (16.02176634 * a) / vol },
          { label: "G_2", dir: [0, 1, 0], elec: 0, ionic: 0, total: 0, quantum: (16.02176634 * a) / vol },
          { label: "G_3", dir: [0, 0, 1], elec: pElZ, ionic: pIonZ, total: p3dZ, quantum: pqZ }
        ],
        cartCm2: { ionic: [0, 0, pIonZ], elec: [0, 0, pElZ], total: [0, 0, p3dZ] },
        dipoleCorrMode: "Self-consistent",
        dipoleCorrParsed: true,
        dipoleCorrDir: "Z",
        appliedEfield: [0, 0, 0],
        fermiEv: -2.14 - 0.04 * (1 - lam * lam),
        finalEnergyEv: eTot,
        dispEnergyEv: eTot,
        xcFunctional: "PBE + TS",
        cutoffEv: 600,
        kmesh: "12×12×1",
        spinMode: "Non-Spin-Polarized",
        cellVectors,
        latticeParams: { a, b: a, c, alpha: 90, beta: 90, gamma: 120 },
        cellVolA3: vol,
        cellAreaA2: area,
        spaceGroup: isTS ? "164 (P-3m1)" : "160 (R3m)",
        activeSpaceGroup: isTS ? "164 (P-3m1)" : "160 (R3m)",
        formula: "In2Se3",
        atoms,
        forces,
        scfConverged: true,
        geomConverged: idx === 0 || idx === 4 || idx === 8,
        bonds: [
          { a: "In1", b: "Se2", pop: Number((0.64 - 0.14 * lam).toFixed(2)), lengthA: Number((2.64 + 0.25 * lam).toFixed(3)) },
          { a: "In2", b: "Se2", pop: Number((0.64 + 0.14 * lam).toFixed(2)), lengthA: Number((2.64 - 0.25 * lam).toFixed(3)) }
        ],
        hirshfeldCharges: [
          { el: "Se", ion: 1, charge: Number((-0.31 - 0.04 * lam).toFixed(3)) },
          { el: "In", ion: 1, charge: Number((0.49 - 0.02 * lam).toFixed(3)) },
          { el: "Se", ion: 2, charge: -0.360 },
          { el: "In", ion: 2, charge: Number((0.49 + 0.02 * lam).toFixed(3)) },
          { el: "Se", ion: 3, charge: Number((-0.31 + 0.04 * lam).toFixed(3)) }
        ],
        mullikenCharges: [
          { el: "Se", ion: 1, charge: Number((-0.24 - 0.04 * lam).toFixed(3)) },
          { el: "In", ion: 1, charge: Number((0.42 - 0.02 * lam).toFixed(3)) },
          { el: "Se", ion: 2, charge: -0.360 },
          { el: "In", ion: 2, charge: Number((0.42 + 0.02 * lam).toFixed(3)) },
          { el: "Se", ion: 3, charge: Number((-0.24 + 0.04 * lam).toFixed(3)) }
        ]
      };

      const crys = global._ppExtractCrystalInfo({ seed: folderNames[idx] }, polar);
      S.cases.push({
        id: `demo_cineb_${idx}`,
        name: folderNames[idx],
        folderName: folderNames[idx],
        folderPath: `In2Se3_CINEB/${folderNames[idx]}`,
        seed: folderNames[idx],
        paramVal: idx,
        paramSource: "neb_index",
        nebRole: roles[idx],
        enabled: true,
        filesLoaded: [`${folderNames[idx]}.castep`, `${folderNames[idx]}.cell`, `${folderNames[idx]}.param`],
        polar,
        crys,
        potRaw: null,
        pot: null,
        rhoRaw: null,
        rhoProfile: null,
        metrics: null,
        isDemo: true
      });
    });

    S.activeCaseIdx = 4; // Focus on Climbing Image TS!
    S.activeView = "ci_neb";
    S.xCoordMode = "path_s";
    const opts = ensureCinebState();
    opts.subMode = "mep_forces";
    opts.xMode = "path_s";
    opts.eUnit = "mev";

    if (typeof global._polSyncControlInputs === "function") global._polSyncControlInputs();
    if (typeof global._polRecomputeAll === "function") global._polRecomputeAll();
    document.querySelectorAll("#pol-view-tab-bar .sv-view-tab-btn").forEach(btn => {
      btn.classList.toggle("active", btn.getAttribute("data-pol-view") === "ci_neb");
    });
    if (typeof global.renderPolSweepAll === "function") global.renderPolSweepAll();
    if (typeof global.showToast === "function") {
      showToast("Loaded 9-image CASTEP CI-NEB Demo (IS → CI-TS → FS, E_a→ = 82.4 meV/f.u., E_a← = 64.2 meV/f.u., converged CI forces)!", "success");
    }
  }
  global.loadPolCinebDemo = loadPolCinebDemo;

  // ---------- CI-NEB Export Helpers (CSV / TSV / Excel Sheets) ----------
  function buildCinebExportSheets() {
    const S = global.POL_SWEEP_STATE;
    const neb = S?.sweepSummary?.ciNeb;
    if (!neb) return [];
    const sheetImages = {
      name: "CI_NEB_MEP_Forces",
      headers: [
        "Image_Idx", "Role", "Case_Name", "Path_s_A", "Norm_xi", "Step_ds_A",
        "Total_Energy_eV", "Rel_Energy_eV", "Rel_Energy_meV", "Rel_Energy_kJmol",
        "F_tangent_eVA", "Max_F_perp_eVA", "Max_F_tot_eVA", "F_spring_eVA", "P2D_pCm"
      ],
      rows: neb.imageRows.map(r => [
        r.idx, r.role, r.caseObj.name,
        Number(r.sA.toFixed(5)), Number(r.xi.toFixed(5)), Number(r.stepA.toFixed(5)),
        Number.isFinite(r.energyEv) ? Number(r.energyEv.toFixed(6)) : "",
        Number.isFinite(r.relEv) ? Number(r.relEv.toFixed(6)) : "",
        Number.isFinite(r.relMev) ? Number(r.relMev.toFixed(3)) : "",
        Number.isFinite(r.relEv) ? Number((r.relEv * EV_TO_KJMOL).toFixed(4)) : "",
        Number.isFinite(r.fPar) ? Number(r.fPar.toFixed(5)) : "",
        Number.isFinite(r.fPerpMaxAtom) ? Number(r.fPerpMaxAtom.toFixed(5)) : "",
        Number.isFinite(r.fTotMaxAtom) ? Number(r.fTotMaxAtom.toFixed(5)) : "",
        Number(r.fSpring.toFixed(5)),
        Number.isFinite(r.p2dZ) ? Number(r.p2dZ.toFixed(4)) : ""
      ])
    };
    const sheetSpline = {
      name: "CI_NEB_Hermite_Spline",
      headers: ["Path_s_A", "Norm_xi", "Spline_dE_eV", "Spline_dE_meV", "dE_ds_eVA"],
      rows: neb.splineCurve.filter((_, i) => i % 2 === 0).map(pt => [
        Number(pt.sA.toFixed(5)), Number(pt.xi.toFixed(5)),
        Number(pt.relEv.toFixed(6)), Number((pt.relEv * 1000).toFixed(3)),
        Number(pt.dEds.toFixed(5))
      ])
    };
    const sheetAtoms = {
      name: "CI_NEB_Atom_Trajectory",
      headers: ["Atom", "Mass_amu", "Net_IS_to_FS_A", "dX_A", "dY_A", "dZ_A", "Shift_at_TS_A", "Cum_Path_A", "Force_at_TS_eVA", "Mode_Weight_pct"],
      rows: neb.atomTrajectories.map(a => [
        a.label, Number(a.massAmu.toFixed(3)), Number(a.netShiftA.toFixed(5)),
        Number(a.netVec[0].toFixed(5)), Number(a.netVec[1].toFixed(5)), Number(a.netVec[2].toFixed(5)),
        Number(a.tsShiftA.toFixed(5)), Number(a.cumPathA.toFixed(5)),
        Number.isFinite(a.fTsMag) ? Number(a.fTsMag.toFixed(5)) : "",
        Number(a.modeWeightPct.toFixed(2))
      ])
    };
    return [sheetImages, sheetSpline, sheetAtoms];
  }

  global.PolCinebEngine = {
    ensureCinebState,
    detectCastepNebRoleAndOrder,
    convertEnergyFromEv,
    getEnergyUnitMeta,
    computePolCinebAnalysis,
    formatHalfLife,
    drawPolCinebCanvas,
    handlePolCinebHover,
    renderPolCinebTables,
    syncPolCinebControlsBar,
    stopPolCinebPlay,
    buildCinebExportSheets
  };
})(window);
