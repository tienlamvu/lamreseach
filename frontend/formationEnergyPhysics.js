// ============================================================================
// Formation Energy & Chemical Potential Studio — Phase 2 Physics Engine (v451)
//
// Rigorous client-side defect thermodynamics & electronic-structure solvers:
//   1. NIST-JANAF Gas-Phase Chemical Potential Shift Δμ_gas(T, p) (per atom)
//      for standard diatomic gases (N2, O2, H2, S2, Cl2, F2)
//   2. Charged Defect Lower-Envelope & Exact Thermodynamic Charge Transition
//      Level (CTL) Solver ε(q1/q2) with ΔV_align, E_corr & Negative-U support
//   3. Defect Complex Binding Energy Calculator E_b = E_f(A) + E_f(B) - E_f(AB)
//   4. Exact Arrhenius Defect Concentration c(T) in cm⁻² (2D) or cm⁻³ (3D)
//   5. Self-Consistent Charge Neutrality Solver E_F^eq(T), n(T), p(T)
// ============================================================================

(function (global) {
  "use strict";

  const KB_EV_K = 8.617333262e-5;       // Boltzmann constant (eV/K)
  const EV_PER_KJ_MOL = 0.01036426965;  // 1 kJ/mol in eV
  const EV_PER_J_MOL = 1.036426965e-5;  // 1 J/mol in eV
  const HBAR_EV_S = 6.582119569e-16;    // Reduced Planck constant (eV*s)
  const H_EV_S = 4.135667696e-15;       // Planck constant (eV*s)
  const ME_EV_CM2_S2 = 5.6856301e-16;   // m_0 in eV * s^2 / cm^2  (m_0 c^2 / c^2 with c in cm/s)

  // --------------------------------------------------------------------------
  // 1. NIST-JANAF Gas-Phase Thermochemical Tables at p° = 1 atm
  //    Each row: [T (K), H°(T)-H°(0) (kJ/mol), S°(T) (J/(mol·K))]
  //    Note: Δμ_X(T, p) = 0.5 * [ (H°(T)-H°(0)) - T*S°(T) + k_B*T*ln(p/p°) ]
  //    in eV per atom (Reuter & Scheffler PRB 2001 / Freysoldt RMP 2014).
  // --------------------------------------------------------------------------
  const JANAF_GAS_TABLES = {
    N: {
      molecule: "N2",
      nAtoms: 2,
      rows: [
        [100,   2.90, 159.81],
        [200,   5.81, 179.99],
        [298.15, 8.67, 191.61],
        [400,  11.64, 200.18],
        [500,  14.58, 206.74],
        [600,  17.56, 212.18],
        [700,  20.60, 216.87],
        [800,  23.71, 221.02],
        [900,  26.89, 224.76],
        [1000, 30.13, 228.17],
        [1200, 36.78, 234.23],
        [1400, 43.61, 239.49],
        [1600, 50.57, 244.14],
        [1800, 57.64, 248.30],
        [2000, 64.78, 252.06]
      ]
    },
    O: {
      molecule: "O2",
      nAtoms: 2,
      rows: [
        [100,   2.91, 173.31],
        [200,   5.82, 193.49],
        [298.15, 8.68, 205.15],
        [400,  11.71, 213.87],
        [500,  14.77, 220.69],
        [600,  17.93, 226.45],
        [700,  21.18, 231.47],
        [800,  24.52, 235.92],
        [900,  27.93, 239.94],
        [1000, 31.39, 243.59],
        [1200, 38.45, 250.01],
        [1400, 45.64, 255.55],
        [1600, 52.96, 260.44],
        [1800, 60.37, 264.80],
        [2000, 67.88, 268.76]
      ]
    },
    H: {
      molecule: "H2",
      nAtoms: 2,
      rows: [
        [100,   2.60, 100.73],
        [200,   5.48, 119.41],
        [298.15, 8.47, 130.68],
        [400,  11.43, 139.22],
        [500,  14.35, 145.74],
        [600,  17.28, 151.08],
        [700,  20.22, 155.61],
        [800,  23.17, 159.55],
        [900,  26.15, 163.06],
        [1000, 29.15, 166.22],
        [1200, 35.26, 171.79],
        [1400, 41.55, 176.64],
        [1600, 48.01, 180.95],
        [1800, 54.63, 184.85],
        [2000, 61.40, 188.42]
      ]
    },
    S: {
      molecule: "S2",
      nAtoms: 2,
      rows: [
        [100,   2.91, 195.88],
        [200,   5.89, 216.32],
        [298.15, 9.13, 228.17],
        [400,  12.66, 238.12],
        [500,  16.21, 246.04],
        [600,  19.83, 252.64],
        [700,  23.49, 258.29],
        [800,  27.18, 263.22],
        [900,  30.90, 267.60],
        [1000, 34.64, 271.54],
        [1200, 42.19, 278.42],
        [1400, 49.82, 284.30],
        [1600, 57.52, 289.44],
        [1800, 65.28, 294.01],
        [2000, 73.11, 298.13]
      ]
    },
    Cl: {
      molecule: "Cl2",
      nAtoms: 2,
      rows: [
        [100,   2.92, 189.24],
        [200,   5.97, 210.22],
        [298.15, 9.18, 223.08],
        [400,  12.74, 233.34],
        [500,  16.31, 241.30],
        [600,  19.93, 247.90],
        [700,  23.59, 253.54],
        [800,  27.28, 258.47],
        [900,  30.99, 262.84],
        [1000, 34.72, 266.77],
        [1200, 42.22, 273.61],
        [1400, 49.77, 279.43],
        [1600, 57.37, 284.50],
        [1800, 65.01, 289.00],
        [2000, 72.70, 293.05]
      ]
    },
    F: {
      molecule: "F2",
      nAtoms: 2,
      rows: [
        [100,   2.91, 170.72],
        [200,   5.86, 191.02],
        [298.15, 8.83, 202.79],
        [400,  12.09, 212.19],
        [500,  15.46, 219.70],
        [600,  18.92, 226.01],
        [700,  22.45, 231.45],
        [800,  26.03, 236.23],
        [900,  29.66, 240.50],
        [1000, 33.32, 244.36],
        [1200, 40.71, 251.10],
        [1400, 48.18, 256.86],
        [1600, 55.72, 261.89],
        [1800, 63.33, 266.37],
        [2000, 71.01, 270.42]
      ]
    }
  };

  function isGasElement(el) {
    return Boolean(JANAF_GAS_TABLES[el]);
  }

  /**
   * Computes exact NIST-JANAF gas-phase chemical potential shift Δμ_gas(T, p)
   * per atom in eV relative to T = 0 K DFT gas molecule reference.
   *
   * @param {string} el Element symbol ('N', 'O', 'H', 'S', 'Cl', 'F')
   * @param {number} tempK Temperature in K (clamped cleanly to [10, 3000])
   * @param {number} pressureAtm Partial pressure in atm (default 1.0)
   */
  function computeGasChemPotShift(el, tempK = 300, pressureAtm = 1.0) {
    const tbl = JANAF_GAS_TABLES[el];
    if (!tbl) return null;
    const T = Math.max(10, Math.min(3500, Number(tempK) || 298.15));
    const p = Math.max(1e-18, Number(pressureAtm) || 1.0);
    const rows = tbl.rows;

    let H_kJ, S_J;
    if (T <= rows[0][0]) {
      const frac = T / rows[0][0];
      H_kJ = rows[0][1] * frac;
      S_J = rows[0][2] * Math.max(0.05, Math.pow(frac, 0.25));
    } else if (T >= rows[rows.length - 1][0]) {
      const r0 = rows[rows.length - 2];
      const r1 = rows[rows.length - 1];
      const dT = T - r1[0];
      const Cp_kJ = (r1[1] - r0[1]) / (r1[0] - r0[0]);
      H_kJ = r1[1] + Cp_kJ * dT;
      S_J = r1[2] + (Cp_kJ * 1000) * Math.log(T / r1[0]);
    } else {
      let idx = 0;
      for (let i = 0; i < rows.length - 1; i++) {
        if (T >= rows[i][0] && T <= rows[i + 1][0]) { idx = i; break; }
      }
      const r0 = rows[idx], r1 = rows[idx + 1];
      const u = (T - r0[0]) / Math.max(1e-9, r1[0] - r0[0]);
      H_kJ = r0[1] + u * (r1[1] - r0[1]);
      S_J = r0[2] + u * (r1[2] - r0[2]);
    }

    const dH_mol_eV = H_kJ * EV_PER_KJ_MOL;
    const TS_mol_eV = T * S_J * EV_PER_J_MOL;
    const dG_std_mol_eV = dH_mol_eV - TS_mol_eV;
    const pTerm_mol_eV = KB_EV_K * T * Math.log(p);
    const dMuPerAtom = (dG_std_mol_eV + pTerm_mol_eV) / tbl.nAtoms;

    return {
      element: el,
      molecule: tbl.molecule,
      tempK: T,
      pressureAtm: p,
      dH_kJ_mol: H_kJ,
      S_J_molK: S_J,
      dMuStdPerAtomEv: dG_std_mol_eV / tbl.nAtoms,
      dMuPressurePerAtomEv: pTerm_mol_eV / tbl.nAtoms,
      dMuTotalPerAtomEv: dMuPerAtom
    };
  }

  // --------------------------------------------------------------------------
  // 2. Base Defect Grouping & Exact Charge Transition Level (CTL) Solver
  // --------------------------------------------------------------------------

  /**
   * Extracts clean base defect species name by stripping trailing charge syntax
   * (e.g., "V_S+2", "V_S^2+", "V_S^{2+}", "V_S(q=+1)", "V_S_q+1", "V_S^0" -> "V_S").
   */
  function extractBaseDefectName(label, explicitBase) {
    if (explicitBase && String(explicitBase).trim()) return String(explicitBase).trim();
    let s = String(label ?? "").trim();
    if (!s) return "Defect";
    s = s.replace(/\s*\(q\s*=\s*[+-]?\d+\)\s*$/i, "");
    s = s.replace(/[_\s]*q[=]?[+-]?\d+\s*$/i, "");
    s = s.replace(/\^\{?[0-9]*[+-]\}?$/i, "");
    s = s.replace(/\^\{?[+-][0-9]*\}?$/i, "");
    s = s.replace(/\^\{?0\}?$/i, "");
    // Trailing +2, -1, 2+, 1- attached directly after element/subscript (only if non-empty prefix remains)
    const m1 = s.match(/^(.+?[A-Za-z0-9\}])([+-]\d+)$/);
    if (m1 && m1[1].length >= 2) s = m1[1];
    else {
      const m2 = s.match(/^(.+?[A-Za-z0-9\}])(\d+[+-])$/);
      if (m2 && m2[1].length >= 2) s = m2[1];
      else {
        const m3 = s.match(/^(.+?[A-Za-z0-9\}])([+-])$/);
        if (m3 && m3[1].length >= 2) s = m3[1];
      }
    }
    return s.trim() || String(label || "Defect").trim();
  }

  function formatChargeSup(q) {
    const n = Math.round(Number(q) || 0);
    if (n === 0) return "0";
    if (n > 0) return `+${n}`;
    return `${n}`;
  }

  function classifyCTL(q1, q2, epsEv, eGap) {
    const shallowTol = Math.min(0.15, Math.max(0.05, 0.08 * eGap));
    const isNegU = Math.abs(q1 - q2) >= 2;
    let role = "Amphoteric";
    if (q1 > 0 && q2 >= 0) {
      const distCbm = eGap - epsEv;
      role = distCbm <= shallowTol ? "Shallow Donor" : "Deep Donor";
    } else if (q1 <= 0 && q2 < 0) {
      const distVbm = epsEv;
      role = distVbm <= shallowTol ? "Shallow Acceptor" : "Deep Acceptor";
    } else if (q1 > 0 && q2 < 0) {
      role = "Amphoteric (Neg-U)";
    }
    if (isNegU && !/Neg-U/.test(role)) role += " (Neg-U)";
    return {
      role,
      isNegativeU: isNegU,
      distFromVbm: epsEv,
      distFromCbm: eGap - epsEv
    };
  }

  /**
   * Solves the exact piecewise-linear lower convex envelope & Charge Transition
   * Levels ε(q1/q2) for a single defect species' charge states across E_F ∈ [0, E_g].
   *
   * Input states: [{ q, efAtEf0, label, caseId, caseRec }]
   * where E_f(q, E_F) = efAtEf0 + q * E_F
   */
  function solveDefectLowerEnvelope(statesInput, eGapInput) {
    const eGap = Math.max(0.1, Number(eGapInput) || 2.0);
    // Deduplicate same charge q by keeping lowest E_f(q, E_F=0)
    const byQ = new Map();
    (statesInput || []).forEach(st => {
      if (!st || !Number.isFinite(st.efAtEf0)) return;
      const q = Math.round(Number(st.q) || 0);
      const prev = byQ.get(q);
      if (!prev || st.efAtEf0 < prev.efAtEf0) {
        byQ.set(q, { ...st, q });
      }
    });
    // Sort by descending q (highest positive slope first -> dominant at E_F -> -inf)
    const sorted = Array.from(byQ.values()).sort((a, b) => b.q - a.q);
    if (!sorted.length) {
      return { states: [], hull: [], segments: [], transitions: [], allTransitions: [], evalMin: () => null };
    }

    // Standard lower-envelope convex hull trick for lines y = q*x + b sorted by descending slope q
    // Intersection of line A (q1, b1) and line B (q2, b2): x = (b2 - b1) / (q1 - q2)
    const hull = []; // [{ state, xStart }]
    for (const st of sorted) {
      while (hull.length >= 2) {
        const last = hull[hull.length - 1];
        const prev = hull[hull.length - 2];
        // Intersection of prev & last: x1; intersection of last & st: x2
        const x1 = (last.state.efAtEf0 - prev.state.efAtEf0) / (prev.state.q - last.state.q);
        const x2 = (st.efAtEf0 - last.state.efAtEf0) / (last.state.q - st.q);
        // If x2 <= x1, `last` is completely above the lower envelope (e.g., negative-U intermediate charge state!)
        if (x2 <= x1 + 1e-10) {
          hull.pop();
        } else {
          break;
        }
      }
      if (hull.length === 0) {
        hull.push({ state: st, xStart: -Infinity });
      } else {
        const prev = hull[hull.length - 1];
        const xInt = (st.efAtEf0 - prev.state.efAtEf0) / (prev.state.q - st.q);
        hull.push({ state: st, xStart: xInt });
      }
    }

    // Build all exact transitions & clip segments cleanly to [0, eGap]
    const allTransitions = [];
    for (let i = 0; i < hull.length - 1; i++) {
      const s1 = hull[i].state;
      const s2 = hull[i + 1].state;
      const eps = (s2.efAtEf0 - s1.efAtEf0) / (s1.q - s2.q);
      const efAtEps = s1.efAtEf0 + s1.q * eps;
      const inGap = eps >= -1e-6 && eps <= eGap + 1e-6;
      const cls = classifyCTL(s1.q, s2.q, eps, eGap);
      allTransitions.push({
        q1: s1.q,
        q2: s2.q,
        pairLabel: `(${formatChargeSup(s1.q)}/${formatChargeSup(s2.q)})`,
        epsEv: Number(eps.toFixed(6)),
        efAtEps: Number(efAtEps.toFixed(6)),
        inGap,
        ...cls
      });
    }

    const segments = [];
    for (let i = 0; i < hull.length; i++) {
      const x0Raw = hull[i].xStart;
      const x1Raw = (i < hull.length - 1) ? hull[i + 1].xStart : Infinity;
      const x0 = Math.max(0, x0Raw);
      const x1 = Math.min(eGap, x1Raw);
      if (x1 > x0 + 1e-7) {
        const st = hull[i].state;
        segments.push({
          q: st.q,
          state: st,
          x0,
          x1,
          y0: st.efAtEf0 + st.q * x0,
          y1: st.efAtEf0 + st.q * x1
        });
      }
    }

    const transitions = allTransitions.filter(t => t.inGap);
    const evalMin = (ef) => {
      let best = Infinity, bestQ = 0;
      for (const st of sorted) {
        const v = st.efAtEf0 + st.q * ef;
        if (v < best) { best = v; bestQ = st.q; }
      }
      return { ef: best, q: bestQ };
    };

    return {
      states: sorted,
      hull,
      segments,
      transitions,
      allTransitions,
      evalMin
    };
  }

  /**
   * Groups all active defect cases into defect families and solves every family's
   * exact lower envelope & Charge Transition Levels at the chosen chemical potential regime.
   */
  function solveAllChargedDefectFamilies(cases, opts = {}) {
    const eGap = Math.max(0.1, Number(opts.eGap) || 2.0);
    const evalAtEf0Fn = opts.evalAtEf0;
    const familiesMap = new Map();

    (cases || []).forEach(c => {
      if (!c || c.checked === false) return;
      const baseName = extractBaseDefectName(c.defectLabel || c.name, c.baseDefect);
      const ef0 = typeof evalAtEf0Fn === "function" ? evalAtEf0Fn(c) : c.efAtEf0;
      if (!Number.isFinite(ef0)) return;
      if (!familiesMap.has(baseName)) {
        familiesMap.set(baseName, {
          baseName,
          color: c.color || "#1d4ed8",
          dash: c.dash || [],
          states: []
        });
      }
      familiesMap.get(baseName).states.push({
        q: Math.round(Number(c.chargeQ) || 0),
        efAtEf0: ef0,
        label: c.defectLabel || c.name,
        caseId: c.id,
        caseRec: c
      });
    });

    const families = [];
    let hasChargedStates = false;
    familiesMap.forEach(fam => {
      if (fam.states.some(s => s.q !== 0) || fam.states.length >= 2) {
        if (fam.states.some(s => s.q !== 0)) hasChargedStates = true;
      }
      const env = solveDefectLowerEnvelope(fam.states, eGap);
      families.push({
        baseName: fam.baseName,
        color: fam.color,
        dash: fam.dash,
        ...env
      });
    });

    return { eGap, hasChargedStates, families };
  }

  // --------------------------------------------------------------------------
  // 3. Defect Complex Binding Energy Calculator: E_b = E_f(A) + E_f(B) - E_f(AB)
  // --------------------------------------------------------------------------
  function computeComplexBindingEnergy(caseA, caseB, caseAB, evalFn) {
    if (!caseA || !caseB || !caseAB) return null;
    const efA = typeof evalFn === "function" ? evalFn(caseA) : caseA.efStdAtRight;
    const efB = typeof evalFn === "function" ? evalFn(caseB) : caseB.efStdAtRight;
    const efAB = typeof evalFn === "function" ? evalFn(caseAB) : caseAB.efStdAtRight;
    if (!Number.isFinite(efA) || !Number.isFinite(efB) || !Number.isFinite(efAB)) return null;

    const ebEv = efA + efB - efAB;
    // Stoichiometry & charge conservation check: Δn(A) + Δn(B) == Δn(AB), q(A) + q(B) == q(AB)
    const allEls = new Set([
      ...Object.keys(caseA.deltaN || {}),
      ...Object.keys(caseB.deltaN || {}),
      ...Object.keys(caseAB.deltaN || {})
    ]);
    const mismatches = [];
    allEls.forEach(el => {
      const lhs = (caseA.deltaN?.[el] || 0) + (caseB.deltaN?.[el] || 0);
      const rhs = (caseAB.deltaN?.[el] || 0);
      if (Math.abs(lhs - rhs) > 1e-4) {
        mismatches.push(`${el}: (${lhs}) ≠ (${rhs})`);
      }
    });
    const qSum = (caseA.chargeQ || 0) + (caseB.chargeQ || 0);
    const qAB = (caseAB.chargeQ || 0);
    const chargeConserved = Math.abs(qSum - qAB) < 1e-4;
    if (!chargeConserved) {
      mismatches.push(`q: (${qSum}) ≠ (${qAB})`);
    }

    return {
      labelA: caseA.defectLabel || caseA.name,
      labelB: caseB.defectLabel || caseB.name,
      labelAB: caseAB.defectLabel || caseAB.name,
      efA,
      efB,
      efAB,
      ebEv,
      ebMev: ebEv * 1000,
      isBound: ebEv > 0,
      stoichConserved: mismatches.length === 0,
      chargeConserved,
      mismatches
    };
  }

  // --------------------------------------------------------------------------
  // 4. Exact Equilibrium Defect Concentration c(T) (2D cm⁻² or 3D cm⁻³)
  // --------------------------------------------------------------------------

  /**
   * Computes c_D(T) = N_site * g_D * exp(ΔS_vib / k_B) * exp(-E_f / (k_B * T))
   * Returns both exact value and log10(c) cleanly (no underflow for large E_f!).
   */
  function computeDefectConcentration(efEv, tempK, opts = {}) {
    const T = Math.max(1, Number(tempK) || 1000);
    const nSite = Math.max(1, Number(opts.nSite) || 1e15);
    const gD = Math.max(1e-6, Number(opts.degeneracy) || 1);
    const dSvib_kB = Number(opts.dSvib_kB) || 0; // vibrational entropy in units of k_B

    if (!Number.isFinite(efEv)) return { conc: 0, log10c: -Infinity };
    const exponent = dSvib_kB - (efEv / (KB_EV_K * T));
    const log10c = Math.log10(nSite * gD) + exponent / Math.LN10;
    const conc = log10c < -300 ? 0 : (log10c > 300 ? Infinity : Math.pow(10, log10c));
    return { conc, log10c };
  }

  /**
   * Computes effective conduction/valence band densities of states N_c(T), N_v(T)
   * in cm⁻² (for 2D slabs) or cm⁻³ (for 3D bulks).
   */
  function computeEffectiveDOS(tempK, opts = {}) {
    const T = Math.max(1, Number(tempK) || 300);
    const is2D = opts.is2D !== false;
    const me = Math.max(0.01, Number(opts.meEff) || 0.5);
    const mh = Math.max(0.01, Number(opts.mhEff) || 0.5);
    const gv = Math.max(1, Number(opts.valleyDeg) || 2);

    if (is2D) {
      // N_c^{2D}(T) = g_v * m* * k_B * T / (pi * hbar^2)  [cm^-2]
      const pref = (gv * KB_EV_K * T) / (Math.PI * HBAR_EV_S * HBAR_EV_S);
      return {
        Nc: me * ME_EV_CM2_S2 * pref,
        Nv: mh * ME_EV_CM2_S2 * pref,
        unit: "cm⁻²"
      };
    }
    // N_c^{3D}(T) = 2 * (2 * pi * m* * k_B * T / h^2)^(3/2)  [cm^-3]
    const base = (2 * Math.PI * ME_EV_CM2_S2 * KB_EV_K * T) / (H_EV_S * H_EV_S);
    return {
      Nc: 2 * Math.pow(me * base, 1.5),
      Nv: 2 * Math.pow(mh * base, 1.5),
      unit: "cm⁻³"
    };
  }

  // --------------------------------------------------------------------------
  // 5. Self-Consistent Charge Neutrality Solver: p(E_F) - n(E_F) + Σ q c_{D^q}(E_F) = 0
  // --------------------------------------------------------------------------
  function solveChargeNeutrality(defectStates, tempK, opts = {}) {
    const T = Math.max(50, Number(tempK) || 1000);
    const eGap = Math.max(0.1, Number(opts.eGap) || 2.0);
    const is2D = opts.is2D !== false;
    const nSite = Math.max(1, Number(opts.nSite) || (is2D ? 1e15 : 1e22));
    const dSvib_kB = Number(opts.dSvib_kB) || 0;
    const { Nc, Nv, unit } = computeEffectiveDOS(T, opts);
    const kT = KB_EV_K * T;

    const states = (defectStates || []).filter(s => s && Number.isFinite(s.efAtEf0));

    // Evaluate net charge density Q_net(E_F) strictly monotonically decreasing in E_F!
    // Use log-sum-exp scaled comparison so huge/tiny exponentials NEVER overflow or underflow!
    const evalStateLogTerms = (ef) => {
      const posLogs = [Math.log(Nv) - ef / kT];          // holes p(E_F)
      const negLogs = [Math.log(Nc) - (eGap - ef) / kT]; // electrons n(E_F)
      for (const s of states) {
        const q = Math.round(Number(s.q) || 0);
        if (q === 0) continue;
        const gD = Math.max(1e-6, Number(s.degeneracy) || 1);
        const efVal = s.efAtEf0 + q * ef;
        const lnTerm = Math.log(Math.abs(q) * nSite * gD) + dSvib_kB - efVal / kT;
        if (q > 0) posLogs.push(lnTerm);
        else negLogs.push(lnTerm);
      }
      const logSumExp = (arr) => {
        const m = Math.max(...arr);
        if (!Number.isFinite(m)) return -Infinity;
        let sum = 0;
        for (const v of arr) sum += Math.exp(v - m);
        return m + Math.log(sum);
      };
      return { lnPos: logSumExp(posLogs), lnNeg: logSumExp(negLogs) };
    };

    // Bisection on f(E_F) = lnPos(E_F) - lnNeg(E_F) = 0  (strictly decreasing!)
    let lo = -0.5, hi = eGap + 0.5;
    for (let iter = 0; iter < 90; iter++) {
      const mid = 0.5 * (lo + hi);
      const { lnPos, lnNeg } = evalStateLogTerms(mid);
      if (lnPos > lnNeg) lo = mid;
      else hi = mid;
      if (hi - lo < 1e-10) break;
    }
    const efEq = 0.5 * (lo + hi);
    const nConc = Nc * Math.exp(-(eGap - efEq) / kT);
    const pConc = Nv * Math.exp(-efEq / kT);

    // Evaluate each defect state concentration at E_F^eq
    const defectConcs = states.map(s => {
      const q = Math.round(Number(s.q) || 0);
      const efVal = s.efAtEf0 + q * efEq;
      const cObj = computeDefectConcentration(efVal, T, {
        nSite, degeneracy: s.degeneracy || 1, dSvib_kB
      });
      return {
        label: s.label,
        baseName: s.baseName || extractBaseDefectName(s.label),
        q,
        efAtEq: efVal,
        conc: cObj.conc,
        log10c: cObj.log10c
      };
    });

    let carrierType = "Intrinsic";
    if (nConc > pConc * 5) carrierType = "n-type";
    else if (pConc > nConc * 5) carrierType = "p-type";

    return {
      tempK: T,
      eGap,
      unit,
      efEq: Number(efEq.toFixed(6)),
      nConc,
      pConc,
      log10n: nConc > 0 ? Math.log10(nConc) : -Infinity,
      log10p: pConc > 0 ? Math.log10(pConc) : -Infinity,
      carrierType,
      defectConcs
    };
  }

  function solveArrheniusTemperatureSweep(defectList, opts = {}) {
    const tMin = Math.max(100, Number(opts.tMin) || 300);
    const tMax = Math.max(tMin + 100, Number(opts.tMax) || 1500);
    const steps = Math.max(15, Math.min(120, Number(opts.steps) || 48));
    const useNeutrality = Boolean(opts.useNeutrality && opts.hasChargedStates);

    const temps = [];
    for (let i = 0; i <= steps; i++) {
      temps.push(tMin + (tMax - tMin) * (i / steps));
    }

    const efEqCurve = [];
    const nCurve = [];
    const pCurve = [];
    const seriesMap = new Map();

    if (useNeutrality) {
      // Group defect concentrations by base defect family (sum over charge states!)
      const baseColors = new Map();
      (defectList || []).forEach(s => {
        const b = s.baseName || extractBaseDefectName(s.label);
        if (!baseColors.has(b)) baseColors.set(b, { color: s.color, dash: s.dash });
        if (!seriesMap.has(b)) seriesMap.set(b, { label: b, color: s.color, dash: s.dash, pts: [] });
      });

      for (const T of temps) {
        const sol = solveChargeNeutrality(defectList, T, opts);
        efEqCurve.push({ T, invT1000: 1000 / T, efEq: sol.efEq });
        nCurve.push({ T, invT1000: 1000 / T, log10c: sol.log10n, conc: sol.nConc });
        pCurve.push({ T, invT1000: 1000 / T, log10c: sol.log10p, conc: sol.pConc });

        const sumByBase = new Map();
        sol.defectConcs.forEach(dc => {
          sumByBase.set(dc.baseName, (sumByBase.get(dc.baseName) || 0) + dc.conc);
        });
        seriesMap.forEach((sr, bName) => {
          const tot = sumByBase.get(bName) || 0;
          const log10c = tot > 0 ? Math.log10(tot) : -35;
          sr.pts.push({ T, invT1000: 1000 / T, conc: tot, log10c });
        });
      }
    } else {
      // Direct Boltzmann Arrhenius sweep at fixed chemical potential & E_F
      (defectList || []).forEach(d => {
        const pts = temps.map(T => {
          const cObj = computeDefectConcentration(d.efVal, T, {
            nSite: opts.nSite, degeneracy: d.degeneracy || opts.degeneracy || 1, dSvib_kB: opts.dSvib_kB || 0
          });
          return { T, invT1000: 1000 / T, conc: cObj.conc, log10c: cObj.log10c };
        });
        seriesMap.set(d.label, { label: d.label, color: d.color, dash: d.dash, efVal: d.efVal, pts });
      });
    }

    return {
      temps,
      tMin,
      tMax,
      useNeutrality,
      unit: opts.is2D !== false ? "cm⁻²" : "cm⁻³",
      series: Array.from(seriesMap.values()),
      efEqCurve,
      nCurve,
      pCurve
    };
  }

  global.FE_PHYSICS_ENGINE = {
    KB_EV_K,
    JANAF_GAS_TABLES,
    isGasElement,
    computeGasChemPotShift,
    extractBaseDefectName,
    formatChargeSup,
    classifyCTL,
    solveDefectLowerEnvelope,
    solveAllChargedDefectFamilies,
    computeComplexBindingEnergy,
    computeDefectConcentration,
    computeEffectiveDOS,
    solveChargeNeutrality,
    solveArrheniusTemperatureSweep
  };
})(typeof self !== "undefined" ? self : window);
