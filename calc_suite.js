// ============================================================================
// Pro Scientific & Materials Calculator Suite (v357)
// 1. 11-Unit Bidirectional Energy & Spectroscopy Converter (CODATA 2022)
// 2. 5-Domain Physical & Condensed-Matter Unit Converter
// 3. Complex Chemical Formula, Stoichiometry & Valence Electron Calculator
// 4. Crystallography (Metric Tensor, Reciprocal Lattice, k-Grid) & Doping Converter
// 5. Safe Recursive-Descent Scientific Expression Calculator + CODATA Constants + History
// ============================================================================

(function (global) {
  "use strict";

  // Exact SI / CODATA 2018-2022 Fundamental Constants
  const CODATA = {
    h:     { sym: "h",     label: "Planck constant",        val: 6.62607015e-34,     unit: "J·s" },
    hbar:  { sym: "ħ",     label: "Reduced Planck",         val: 1.054571817e-34,    unit: "J·s" },
    c:     { sym: "c",     label: "Speed of light",         val: 299792458,          unit: "m/s" },
    k_B:   { sym: "k_B",   label: "Boltzmann constant",     val: 1.380649e-23,       unit: "J/K" },
    e:     { sym: "e",     label: "Elementary charge",      val: 1.602176634e-19,    unit: "C" },
    m_e:   { sym: "m_e",   label: "Electron rest mass",     val: 9.1093837015e-31,   unit: "kg" },
    mu_B:  { sym: "µ_B",   label: "Bohr magneton",          val: 9.2740100783e-24,   unit: "J/T" },
    eps_0: { sym: "ε_0",   label: "Vacuum permittivity",    val: 8.8541878128e-12,   unit: "F/m" },
    N_A:   { sym: "N_A",   label: "Avogadro constant",      val: 6.02214076e23,      unit: "mol⁻¹" },
    a_0:   { sym: "a_0",   label: "Bohr radius",            val: 5.29177210903e-11,  unit: "m" },
    Ha:    { sym: "Ha",    label: "Hartree energy (J)",     val: 4.3597447222071e-18,unit: "J" }
  };

  const EV_TO_J     = CODATA.e.val;                            // 1.602176634e-19 J/eV
  const HA_TO_EV    = 27.211386245988;                         // eV/Ha
  const RY_TO_EV    = 13.605693122994;                         // eV/Ry
  const EV_TO_KJMOL = (EV_TO_J * CODATA.N_A.val) / 1000.0;     // 96.48533212 kJ/mol per eV
  const EV_TO_KCAL  = EV_TO_KJMOL / 4.184;                     // 23.06054783 kcal/mol per eV
  const HC_EV_NM    = (CODATA.h.val * CODATA.c.val / EV_TO_J) * 1e9; // 1239.841984 eV·nm
  const EV_TO_CM1   = 1e7 / HC_EV_NM;                          // 8065.543937 cm⁻¹ per eV
  const EV_TO_THZ   = (EV_TO_J / CODATA.h.val) * 1e-12;        // 241.7989242 THz per eV
  const EV_TO_K     = EV_TO_J / CODATA.k_B.val;                // 11604.51812 K per eV

  const BOHR_TO_ANG = 0.529177210903;
  const EV_A3_TO_GPA = 160.2176634;
  const HA_BOHR_TO_EV_A = HA_TO_EV / BOHR_TO_ANG;              // 51.422067476 eV/Å
  const EV_A_TO_NN  = 1.602176634;                             // nN per (eV/Å)

  const HISTORY_KEY = "matsci_sci_calc_history_v1";

  function _esc(s) {
    if (typeof escapeHtml === "function") return escapeHtml(s ?? "");
    return String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  function _fmtNum(val, sig = 7) {
    if (!Number.isFinite(val)) return "";
    if (val === 0) return "0";
    const abs = Math.abs(val);
    if (abs < 1e-4 || abs >= 1e7) {
      return Number(val.toPrecision(sig)).toExponential().replace(/e\+?/, "e");
    }
    return String(Number(val.toPrecision(sig)));
  }

  function _getElBySym(sym) {
    if (typeof PRO_ELEMENT_BY_SYMBOL !== "undefined" && PRO_ELEMENT_BY_SYMBOL[sym]) return PRO_ELEMENT_BY_SYMBOL[sym];
    if (typeof ELEMENT_BY_SYMBOL !== "undefined" && ELEMENT_BY_SYMBOL[sym]) return ELEMENT_BY_SYMBOL[sym];
    return null;
  }

  // ==========================================================================
  // 1. Energy & Spectroscopy 11-Unit Live Bidirectional Converter
  // ==========================================================================

  const ENERGY_FIELDS = ["ev", "mev", "ha", "ry", "j", "kjmol", "kcalmol", "cm1", "thz", "nm", "k"];

  function updateProEnergyConverter(srcKey) {
    const inp = document.getElementById(`calc-en-${srcKey}`);
    if (!inp) return;
    const raw = parseFloat(inp.value);
    if (!Number.isFinite(raw)) return;

    let ev = NaN;
    if (srcKey === "ev") ev = raw;
    else if (srcKey === "mev") ev = raw / 1000.0;
    else if (srcKey === "ha") ev = raw * HA_TO_EV;
    else if (srcKey === "ry") ev = raw * RY_TO_EV;
    else if (srcKey === "j") ev = raw / EV_TO_J;
    else if (srcKey === "kjmol") ev = raw / EV_TO_KJMOL;
    else if (srcKey === "kcalmol") ev = raw / EV_TO_KCAL;
    else if (srcKey === "cm1") ev = raw / EV_TO_CM1;
    else if (srcKey === "thz") ev = raw / EV_TO_THZ;
    else if (srcKey === "nm") ev = raw > 0 ? HC_EV_NM / raw : NaN;
    else if (srcKey === "k") ev = raw / EV_TO_K;

    if (!Number.isFinite(ev)) return;

    const vals = {
      ev,
      mev: ev * 1000.0,
      ha: ev / HA_TO_EV,
      ry: ev / RY_TO_EV,
      j: ev * EV_TO_J,
      kjmol: ev * EV_TO_KJMOL,
      kcalmol: ev * EV_TO_KCAL,
      cm1: ev * EV_TO_CM1,
      thz: ev * EV_TO_THZ,
      nm: ev > 0 ? HC_EV_NM / ev : NaN,
      k: ev * EV_TO_K
    };

    ENERGY_FIELDS.forEach(k => {
      if (k === srcKey) return;
      const el = document.getElementById(`calc-en-${k}`);
      if (!el) return;
      el.value = Number.isFinite(vals[k]) ? _fmtNum(vals[k], 6) : "";
    });

    const badge = document.getElementById("calc-en-regime-badge");
    if (badge) {
      let regime = "Low-energy / Sub-thermal";
      let color = "#475569";
      const aEv = Math.abs(ev);
      if (aEv >= 1000) { regime = "Hard X-Ray / Core Spectroscopy (XPS, XAS)"; color = "#6d28d9"; }
      else if (aEv >= 100) { regime = "Soft X-Ray / Extreme UV (XAS, Synchrotron)"; color = "#4338ca"; }
      else if (aEv >= 3.1) { regime = "Ultraviolet (UV) — Wide-bandgap semiconductors (GaN, ZnO, TiO₂)"; color = "#2563eb"; }
      else if (aEv >= 1.65) { regime = "Visible Spectrum (400–750 nm) — Optoelectronics, TMDs, Perovskites"; color = "#0f766e"; }
      else if (aEv >= 0.4) { regime = "Near-Infrared (NIR) — Narrow-gap semiconductors (Si, Ge, InAs)"; color = "#b45309"; }
      else if (aEv >= 0.004) { regime = "Mid / Far-Infrared (FTIR, Raman phonons, THz)"; color = "#c2410c"; }
      else if (aEv > 0) { regime = "Microwave / Spin-resonance / Sub-meV (ESR, MAE)"; color = "#475569"; }
      badge.innerHTML = `<span style="color:${color}; font-weight:700;">Spectral regime:</span> ${regime}`;
    }
  }

  function setProEnergyPreset(evVal) {
    const el = document.getElementById("calc-en-ev");
    if (!el) return;
    el.value = String(evVal);
    updateProEnergyConverter("ev");
  }

  // ==========================================================================
  // 2. Physical & Condensed-Matter 5-Domain Unit Converter
  // ==========================================================================

  const PHYS_UNIT_DEFS = {
    length: {
      base: "ang",
      units: {
        ang:  1.0,
        bohr: BOHR_TO_ANG,
        nm:   10.0,
        um:   1e4
      }
    },
    pressure: {
      base: "gpa",
      units: {
        gpa:  1.0,
        eva3: EV_A3_TO_GPA,
        kbar: 0.1,
        mpa:  0.001,
        atm:  0.000101325
      }
    },
    efield: {
      base: "va",
      units: {
        va:   1.0,
        vnm:  0.1,
        mvcm: 0.01,
        vm:   1e-10
      }
    },
    force: {
      base: "eva",
      units: {
        eva:    1.0,
        habohr: HA_BOHR_TO_EV_A,
        nn:     1.0 / EV_A_TO_NN
      }
    },
    mag: {
      base: "tesla",
      units: {
        tesla: 1.0,
        gauss: 1e-4,
        oe:    1e-4
      }
    }
  };

  function updateProPhysicalUnit(domain, srcUnit) {
    const def = PHYS_UNIT_DEFS[domain];
    if (!def || !def.units[srcUnit]) return;
    const inp = document.getElementById(`calc-u-${domain}-${srcUnit}`);
    if (!inp) return;
    const raw = parseFloat(inp.value);
    if (!Number.isFinite(raw)) return;
    const baseVal = raw * def.units[srcUnit];
    Object.entries(def.units).forEach(([u, factor]) => {
      if (u === srcUnit) return;
      const el = document.getElementById(`calc-u-${domain}-${u}`);
      if (el) el.value = _fmtNum(baseVal / factor, 6);
    });
  }

  // ==========================================================================
  // 3. Complex Chemical Formula & Stoichiometry Parser (Decimals + Parentheses)
  // ==========================================================================

  function parseProChemicalFormula(rawFormula) {
    const subMap = { "₀": "0", "₁": "1", "₂": "2", "₃": "3", "₄": "4", "₅": "5", "₆": "6", "₇": "7", "₈": "8", "₉": "9" };
    let s = String(rawFormula || "").trim().replace(/[₀-₉]/g, ch => subMap[ch] || ch).replace(/\s+/g, "");
    if (!s) throw new Error("Please enter a chemical formula (e.g. MoSSe, Bi0.5Na0.5TiO3, Al2(SO4)3).");

    const mergeInto = (target, src, mult) => {
      Object.entries(src).forEach(([el, cnt]) => {
        target[el] = (target[el] || 0) + cnt * mult;
      });
    };

    const hydrateSegments = s.split(/[·•*]/).filter(Boolean);
    const totalCounts = {};

    for (const seg of hydrateSegments) {
      let i = 0;
      let leadMult = 1.0;
      const mLead = seg.match(/^\d+(?:\.\d+)?/);
      if (mLead) {
        leadMult = parseFloat(mLead[0]);
        i += mLead[0].length;
      }

      const readNum = () => {
        const m = seg.slice(i).match(/^\d+(?:\.\d+)?/);
        if (!m) return 1.0;
        i += m[0].length;
        return parseFloat(m[0]);
      };

      const parseGroup = (expectedClose) => {
        const counts = {};
        while (i < seg.length) {
          const ch = seg[i];
          if (ch === "(" || ch === "[" || ch === "{") {
            const closeChar = ch === "(" ? ")" : (ch === "[" ? "]" : "}");
            i++;
            const sub = parseGroup(closeChar);
            const mult = readNum();
            mergeInto(counts, sub, mult);
          } else if (ch === ")" || ch === "]" || ch === "}") {
            if (!expectedClose || ch !== expectedClose) {
              throw new Error(`Unmatched closing bracket "${ch}" in formula "${rawFormula}".`);
            }
            i++;
            return counts;
          } else if (/[A-Z]/.test(ch)) {
            let sym = "";
            if (i + 1 < seg.length && /[a-z]/.test(seg[i + 1])) {
              const two = seg.slice(i, i + 2);
              if (_getElBySym(two)) sym = two;
            }
            if (!sym && _getElBySym(ch)) sym = ch;
            if (!sym) {
              const bad = seg.slice(i, i + 2);
              throw new Error(`Unknown chemical element symbol "${bad}" in "${rawFormula}".`);
            }
            i += sym.length;
            const mult = readNum();
            counts[sym] = (counts[sym] || 0) + mult;
          } else {
            throw new Error(`Unexpected character "${ch}" at position ${i + 1} in "${rawFormula}".`);
          }
        }
        if (expectedClose) {
          throw new Error(`Missing closing bracket "${expectedClose}" in formula "${rawFormula}".`);
        }
        return counts;
      };

      const segCounts = parseGroup(null);
      mergeInto(totalCounts, segCounts, leadMult);
    }

    if (!Object.keys(totalCounts).length) {
      throw new Error(`No valid elements parsed from "${rawFormula}".`);
    }
    return totalCounts;
  }

  function runProStoichiometryDisplay(formulaOverride = null) {
    const fInp = document.getElementById("calc-formula");
    const mInp = document.getElementById("calc-target-mass");
    const out = document.getElementById("stoich-results-box");
    if (!fInp || !out) return;
    if (formulaOverride !== null) fInp.value = formulaOverride;
    const raw = fInp.value.trim();
    const targetMassG = Math.max(1e-6, parseFloat(mInp?.value) || 1.0);

    try {
      const counts = parseProChemicalFormula(raw);
      const syms = Object.keys(counts);
      let molarMass = 0, totalAtoms = 0, totalValence = 0;
      const rows = syms.map(sym => {
        const el = _getElBySym(sym);
        const stoich = counts[sym];
        const mass = stoich * (el?.m || 0);
        const val = (el && Number.isFinite(el.valence)) ? el.valence : (typeof getPtExtProp === "function" ? getPtExtProp(sym).val : 4);
        molarMass += mass;
        totalAtoms += stoich;
        totalValence += stoich * val;
        return { sym, el, stoich, mass, val, valContrib: stoich * val };
      });

      const targetMoles = targetMassG / molarMass;
      const targetMmol = targetMoles * 1000;
      const vec = totalValence / Math.max(1e-9, totalAtoms);
      const barColors = ["#b45309", "#0f766e", "#2563eb", "#7c3aed", "#dc2626", "#0284c7", "#16a34a", "#d97706"];

      const barHtml = rows.map((r, idx) => {
        const wt = (r.mass / molarMass) * 100;
        const col = barColors[idx % barColors.length];
        return `<div style="width:${wt.toFixed(2)}%; background:${col};" title="${r.sym}: ${wt.toFixed(2)} wt%">${wt >= 9 ? `${r.sym} ${wt.toFixed(0)}%` : ""}</div>`;
      }).join("");

      const tbody = rows.map((r, idx) => {
        const wt = (r.mass / molarMass) * 100;
        const at = (r.stoich / totalAtoms) * 100;
        const gBatch = (wt / 100) * targetMassG;
        const col = barColors[idx % barColors.length];
        return `
          <tr>
            <td><span class="calc-el-dot" style="background:${col};"></span><strong>${_esc(r.sym)}</strong> <span style="color:var(--text-muted);">(${_esc(r.el?.name || "")})</span></td>
            <td>${Number(r.stoich.toFixed(4))}</td>
            <td>${(r.el?.m || 0).toFixed(3)}</td>
            <td><strong>${at.toFixed(2)}%</strong></td>
            <td><strong>${wt.toFixed(2)}%</strong></td>
            <td>${r.val} <span style="color:var(--text-muted);">(${Number(r.valContrib.toFixed(2))})</span></td>
            <td><strong>${gBatch.toFixed(4)} g</strong> <span style="color:var(--text-muted);">(${(gBatch * 1000).toFixed(1)} mg)</span></td>
          </tr>
        `;
      }).join("");

      out.innerHTML = `
        <div class="calc-stoich-kpis">
          <div class="pt-mini-kpi"><span>Molar mass</span><strong>${molarMass.toFixed(3)} g/mol</strong></div>
          <div class="pt-mini-kpi"><span>Total valence e⁻ (per f.u.)</span><strong>${Number(totalValence.toFixed(2))} e⁻</strong></div>
          <div class="pt-mini-kpi"><span>Valence e⁻ / atom (VEC)</span><strong>${vec.toFixed(2)} e⁻/atom</strong></div>
          <div class="pt-mini-kpi"><span>Atoms per formula unit</span><strong>${Number(totalAtoms.toFixed(3))}</strong></div>
          <div class="pt-mini-kpi"><span>Batch moles (${targetMassG} g)</span><strong>${targetMmol.toFixed(3)} mmol</strong></div>
        </div>
        <div class="calc-mass-bar" aria-label="Element mass percentage breakdown">${barHtml}</div>
        <table class="data-table">
          <thead>
            <tr>
              <th>Element</th>
              <th>Count</th>
              <th>Atomic weight</th>
              <th>Atomic % (at%)</th>
              <th>Weight % (wt%)</th>
              <th>Valence e⁻</th>
              <th>Mass in ${targetMassG} g batch</th>
            </tr>
          </thead>
          <tbody>${tbody}</tbody>
        </table>
      `;

      if (typeof updatePrecursorMasses === "function") updatePrecursorMasses(targetMoles);
    } catch (err) {
      out.innerHTML = `<div class="calc-error-banner">⚠️ ${_esc(err.message)}</div>`;
    }
  }

  // ==========================================================================
  // 4. Crystallography (Unit Cell, Reciprocal Lattice, k-Grid) & Doping Converter
  // ==========================================================================

  function _cross(u, v) {
    return [
      u[1] * v[2] - u[2] * v[1],
      u[2] * v[0] - u[0] * v[2],
      u[0] * v[1] - u[1] * v[0]
    ];
  }
  function _dot(u, v) { return u[0] * v[0] + u[1] * v[1] + u[2] * v[2]; }
  function _norm(u) { return Math.sqrt(_dot(u, u)); }

  function computeLatticeMetrics(a, b, c, alDeg, beDeg, gaDeg) {
    const rad = Math.PI / 180;
    const al = alDeg * rad, be = beDeg * rad, ga = gaDeg * rad;
    const cosA = Math.cos(al), cosB = Math.cos(be), cosG = Math.cos(ga);
    const sinG = Math.sin(ga);

    // Direct lattice vectors in Cartesian Å
    const a1 = [a, 0, 0];
    const a2 = [b * cosG, b * sinG, 0];
    const cx = c * cosB;
    const cy = c * (cosA - cosB * cosG) / Math.max(1e-9, sinG);
    const czSq = Math.max(1e-12, c * c - cx * cx - cy * cy);
    const a3 = [cx, cy, Math.sqrt(czSq)];

    const vol = Math.abs(_dot(a1, _cross(a2, a3)));
    const area2D = _norm(_cross(a1, a2));

    // Reciprocal vectors b_i (2π convention) and crystallographic b_i* (1/d convention)
    const c23 = _cross(a2, a3), c31 = _cross(a3, a1), c12 = _cross(a1, a2);
    const b1_cryst = _norm(c23) / vol; // 1/Å
    const b2_cryst = _norm(c31) / vol;
    const b3_cryst = _norm(c12) / vol;
    const b1_phys = 2 * Math.PI * b1_cryst; // rad/Å (VASP KSPACING convention)
    const b2_phys = 2 * Math.PI * b2_cryst;
    const b3_phys = 2 * Math.PI * b3_cryst;

    return { vol, area2D, b1_cryst, b2_cryst, b3_cryst, b1_phys, b2_phys, b3_phys };
  }

  let _lastCellMetrics = { vol: 161.34, area2D: 8.81 };

  function applyProCrystalPreset(preset) {
    const set = (id, v) => { const e = document.getElementById(id); if (e) e.value = v; };
    const chk = document.getElementById("pro-crys-is2d");
    if (preset === "mosse") {
      set("pro-crys-a", "3.248"); set("pro-crys-b", "3.248"); set("pro-crys-c", "20.00");
      set("pro-crys-al", "90"); set("pro-crys-be", "90"); set("pro-crys-ga", "120");
      if (chk) chk.checked = true;
    } else if (preset === "mosi2n4") {
      set("pro-crys-a", "2.910"); set("pro-crys-b", "2.910"); set("pro-crys-c", "22.00");
      set("pro-crys-al", "90"); set("pro-crys-be", "90"); set("pro-crys-ga", "120");
      if (chk) chk.checked = true;
    } else if (preset === "batio3") {
      set("pro-crys-a", "3.992"); set("pro-crys-b", "3.992"); set("pro-crys-c", "4.036");
      set("pro-crys-al", "90"); set("pro-crys-be", "90"); set("pro-crys-ga", "90");
      if (chk) chk.checked = false;
    } else if (preset === "si") {
      set("pro-crys-a", "5.431"); set("pro-crys-b", "5.431"); set("pro-crys-c", "5.431");
      set("pro-crys-al", "90"); set("pro-crys-be", "90"); set("pro-crys-ga", "90");
      if (chk) chk.checked = false;
    }
    updateProCrystallographyCalc();
  }

  function updateProCrystallographyCalc() {
    const g = (id, fb) => {
      const v = parseFloat(document.getElementById(id)?.value);
      return Number.isFinite(v) ? v : fb;
    };
    const a = Math.max(0.1, g("pro-crys-a", 3.248));
    const b = Math.max(0.1, g("pro-crys-b", 3.248));
    const c = Math.max(0.1, g("pro-crys-c", 20.0));
    const al = Math.min(179, Math.max(1, g("pro-crys-al", 90)));
    const be = Math.min(179, Math.max(1, g("pro-crys-be", 90)));
    const ga = Math.min(179, Math.max(1, g("pro-crys-ga", 120)));
    const dk = Math.max(0.002, g("pro-crys-dk", 0.03));
    const kConv = document.getElementById("pro-crys-kconv")?.value || "cryst"; // "cryst" (CASTEP 1/Å) | "phys" (VASP 2π/Å)
    const is2D = Boolean(document.getElementById("pro-crys-is2d")?.checked);

    const m = computeLatticeMetrics(a, b, c, al, be, ga);
    _lastCellMetrics = { vol: m.vol, area2D: m.area2D };

    const na = Math.max(1, Math.ceil((kConv === "phys" ? m.b1_phys : m.b1_cryst) / dk));
    const nb = Math.max(1, Math.ceil((kConv === "phys" ? m.b2_phys : m.b2_cryst) / dk));
    const nc = is2D ? 1 : Math.max(1, Math.ceil((kConv === "phys" ? m.b3_phys : m.b3_cryst) / dk));

    const out = document.getElementById("pro-crys-output");
    if (!out) return;
    out.innerHTML = `
      <div class="calc-stoich-kpis" style="margin-bottom:10px;">
        <div class="pt-mini-kpi"><span>Unit cell volume V</span><strong>${m.vol.toFixed(3)} Å³</strong></div>
        <div class="pt-mini-kpi"><span>2D in-plane area A<sub>ab</sub></span><strong>${m.area2D.toFixed(3)} Å²</strong></div>
        <div class="pt-mini-kpi"><span>Reciprocal |b₁|, |b₂|, |b₃| (2π/d)</span><strong>${m.b1_phys.toFixed(3)}, ${m.b2_phys.toFixed(3)}, ${m.b3_phys.toFixed(3)} Å⁻¹</strong></div>
        <div class="pt-mini-kpi"><span>Reciprocal |b₁*|, |b₂*|, |b₃*| (1/d)</span><strong>${m.b1_cryst.toFixed(4)}, ${m.b2_cryst.toFixed(4)}, ${m.b3_cryst.toFixed(4)} Å⁻¹</strong></div>
      </div>
      <div class="calc-kmesh-banner">
        <div>
          <div style="font-size:12px; font-weight:700; color:#78350f;">Recommended Monkhorst-Pack k-point grid (${kConv === "phys" ? `KSPACING = ${dk} Å⁻¹` : `CASTEP Δk = ${dk} Å⁻¹`})</div>
          <div style="font-size:16px; font-weight:800; color:#0f172a; margin-top:2px;">${na} × ${nb} × ${nc} <span style="font-size:12px; font-weight:600; color:#64748b;">(${na * nb * nc} total mesh points${is2D ? ", 2D slab N_c = 1" : ""})</span></div>
        </div>
        <div style="display:flex; gap:6px; flex-wrap:wrap;">
          <button type="button" class="btn btn-outline btn-sm" onclick="copyTextWithToast('kpoint_mp_grid : ${na} ${nb} ${nc}', 'Copied CASTEP kpoint_mp_grid!')">Copy CASTEP</button>
          <button type="button" class="btn btn-outline btn-sm" onclick="copyTextWithToast('Automatic mesh\\n0\\nGamma\\n${na} ${nb} ${nc}\\n0 0 0', 'Copied VASP KPOINTS block!')">Copy VASP</button>
        </div>
      </div>
    `;
  }

  function syncDopingFromUnitCell() {
    const aEl = document.getElementById("pro-dope-area");
    const vEl = document.getElementById("pro-dope-vol");
    if (aEl) aEl.value = _lastCellMetrics.area2D.toFixed(3);
    if (vEl) vEl.value = _lastCellMetrics.vol.toFixed(3);
    updateProDopingCalc("ncell");
    if (typeof showToast === "function") showToast("Synced A_ab and V_cell from Unit Cell calculator.", "info");
  }

  function updateProDopingCalc(src) {
    const areaA2 = Math.max(1e-4, parseFloat(document.getElementById("pro-dope-area")?.value) || 9.14);
    const volA3  = Math.max(1e-4, parseFloat(document.getElementById("pro-dope-vol")?.value) || 182.8);
    const areaCm2 = areaA2 * 1e-16; // 1 Å² = 1e-16 cm²
    const volCm3  = volA3  * 1e-24; // 1 Å³ = 1e-24 cm³

    const elNcell = document.getElementById("pro-dope-ncell");
    const elN2d   = document.getElementById("pro-dope-n2d");
    const elN3d   = document.getElementById("pro-dope-n3d");
    if (!elNcell || !elN2d || !elN3d) return;

    let nCell = parseFloat(elNcell.value);
    if (src === "n2d") {
      const n2d = parseFloat(elN2d.value);
      if (!Number.isFinite(n2d)) return;
      nCell = n2d * areaCm2;
    } else if (src === "n3d") {
      const n3d = parseFloat(elN3d.value);
      if (!Number.isFinite(n3d)) return;
      nCell = n3d * volCm3;
    } else if (!Number.isFinite(nCell)) {
      return;
    }

    const n2dVal = nCell / areaCm2;
    const n3dVal = nCell / volCm3;
    if (src !== "ncell") elNcell.value = _fmtNum(nCell, 6);
    if (src !== "n2d")   elN2d.value   = _fmtNum(n2dVal, 5);
    if (src !== "n3d")   elN3d.value   = _fmtNum(n3dVal, 5);

    const out = document.getElementById("pro-dope-summary");
    if (out) {
      const chargeMicroC = (n2dVal * CODATA.e.val) * 1e6; // µC/cm²
      out.innerHTML = `<strong>${_fmtNum(nCell, 5)}</strong> carriers / cell &nbsp;↔&nbsp; <strong>${n2dVal.toExponential(3)} cm⁻²</strong> (2D) &nbsp;↔&nbsp; <strong>${n3dVal.toExponential(3)} cm⁻³</strong> (3D) &nbsp;·&nbsp; Surface charge σ = <strong>${chargeMicroC.toFixed(2)} µC/cm²</strong>`;
    }
  }

  // ==========================================================================
  // 5. Safe Recursive-Descent Scientific Expression Evaluator + CODATA + History
  // ==========================================================================

  const SCI_STATE = {
    angleMode: "rad", // "rad" | "deg"
    lastAns: 0,
    history: []
  };

  function _loadSciHistory() {
    try {
      const raw = localStorage.getItem(HISTORY_KEY);
      if (raw) {
        const arr = JSON.parse(raw);
        if (Array.isArray(arr)) SCI_STATE.history = arr.slice(0, 40);
      }
    } catch (_) {}
  }

  function _saveSciHistory() {
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(SCI_STATE.history.slice(0, 40)));
    } catch (_) {}
  }

  function evaluateScientificExpression(exprRaw, angleMode = "rad", ansVal = 0) {
    let expr = String(exprRaw || "").trim();
    if (!expr) throw new Error("Enter a mathematical expression.");

    // Normalize common Unicode operators & constants
    expr = expr
      .replace(/[×·]/g, "*")
      .replace(/[÷]/g, "/")
      .replace(/[−–]/g, "-")
      .replace(/π/g, "pi")
      .replace(/ħ/g, "hbar")
      .replace(/[µμ]_?B/g, "mu_B")
      .replace(/ε_?0/g, "eps_0")
      .replace(/k_?B/g, "k_B")
      .replace(/N_?A/g, "N_A")
      .replace(/m_?e/g, "m_e")
      .replace(/a_?0/g, "a_0");

    // Tokenize
    const tokens = [];
    let i = 0;
    while (i < expr.length) {
      const ch = expr[i];
      if (/\s/.test(ch)) { i++; continue; }
      if (/[0-9.]/.test(ch)) {
        const m = expr.slice(i).match(/^(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?/);
        if (!m) throw new Error(`Invalid number near "${expr.slice(i, i + 8)}".`);
        tokens.push({ type: "num", val: parseFloat(m[0]) });
        i += m[0].length;
        continue;
      }
      if (/[A-Za-z_]/.test(ch)) {
        const m = expr.slice(i).match(/^[A-Za-z_][A-Za-z0-9_]*/);
        tokens.push({ type: "id", val: m[0] });
        i += m[0].length;
        continue;
      }
      if ("+-*/^%(),".includes(ch)) {
        tokens.push({ type: "op", val: ch });
        i++;
        continue;
      }
      throw new Error(`Unsupported symbol "${ch}".`);
    }

    // Insert implicit multiplication: `2pi`, `2(3+4)`, `(2)(3)`, `pi(2)`
    const withMul = [];
    for (let k = 0; k < tokens.length; k++) {
      const cur = tokens[k];
      const prev = withMul[withMul.length - 1];
      if (prev) {
        const prevEndsVal = prev.type === "num" || (prev.type === "op" && prev.val === ")");
        const curStartsVal = cur.type === "id" || cur.type === "num" || (cur.type === "op" && cur.val === "(");
        if (prevEndsVal && curStartsVal) {
          withMul.push({ type: "op", val: "*" });
        }
      }
      withMul.push(cur);
    }

    const CONST_MAP = {
      h: CODATA.h.val,
      hbar: CODATA.hbar.val,
      c: CODATA.c.val,
      k_B: CODATA.k_B.val,
      kB: CODATA.k_B.val,
      e: CODATA.e.val,
      m_e: CODATA.m_e.val,
      me: CODATA.m_e.val,
      mu_B: CODATA.mu_B.val,
      muB: CODATA.mu_B.val,
      eps_0: CODATA.eps_0.val,
      eps0: CODATA.eps_0.val,
      N_A: CODATA.N_A.val,
      NA: CODATA.N_A.val,
      a_0: CODATA.a_0.val,
      a0: CODATA.a_0.val,
      Ha: CODATA.Ha.val,
      Ry: RY_TO_EV,
      pi: Math.PI,
      PI: Math.PI,
      E: Math.E,
      euler: Math.E,
      ans: Number.isFinite(ansVal) ? ansVal : 0,
      ANS: Number.isFinite(ansVal) ? ansVal : 0
    };

    const toRad = x => angleMode === "deg" ? (x * Math.PI / 180) : x;
    const fromRad = x => angleMode === "deg" ? (x * 180 / Math.PI) : x;
    const fact = n => {
      if (n < 0 || !Number.isInteger(n) || n > 170) throw new Error("fact(n) requires integer 0 ≤ n ≤ 170.");
      let r = 1;
      for (let j = 2; j <= n; j++) r *= j;
      return r;
    };

    const FUNCS = {
      sin: x => Math.sin(toRad(x)),
      cos: x => Math.cos(toRad(x)),
      tan: x => Math.tan(toRad(x)),
      asin: x => fromRad(Math.asin(x)),
      acos: x => fromRad(Math.acos(x)),
      atan: x => fromRad(Math.atan(x)),
      sinh: x => Math.sinh(x),
      cosh: x => Math.cosh(x),
      tanh: x => Math.tanh(x),
      log: x => Math.log10(x),
      log10: x => Math.log10(x),
      ln: x => Math.log(x),
      log2: x => Math.log2(x),
      exp: x => Math.exp(x),
      sqrt: x => Math.sqrt(x),
      cbrt: x => Math.cbrt(x),
      abs: x => Math.abs(x),
      floor: x => Math.floor(x),
      ceil: x => Math.ceil(x),
      round: x => Math.round(x),
      fact: x => fact(x),
      pow: (a, b) => Math.pow(a, b),
      min: (...a) => Math.min(...a),
      max: (...a) => Math.max(...a)
    };

    let pos = 0;
    const peek = () => withMul[pos];
    const consume = () => withMul[pos++];

    function parseExpr() {
      let left = parseTerm();
      while (peek() && peek().type === "op" && (peek().val === "+" || peek().val === "-")) {
        const op = consume().val;
        const right = parseTerm();
        left = op === "+" ? left + right : left - right;
      }
      return left;
    }

    function parseTerm() {
      let left = parseUnary();
      while (peek() && peek().type === "op" && (peek().val === "*" || peek().val === "/" || peek().val === "%")) {
        const op = consume().val;
        const right = parseUnary();
        if (op === "*") left *= right;
        else if (op === "/") {
          if (right === 0) throw new Error("Division by zero.");
          left /= right;
        } else {
          left %= right;
        }
      }
      return left;
    }

    function parseUnary() {
      if (peek() && peek().type === "op" && (peek().val === "+" || peek().val === "-")) {
        const op = consume().val;
        const v = parseUnary();
        return op === "-" ? -v : v;
      }
      return parsePower();
    }

    function parsePower() {
      const base = parsePrimary();
      if (peek() && peek().type === "op" && peek().val === "^") {
        consume();
        const exp = parseUnary();
        return Math.pow(base, exp);
      }
      return base;
    }

    function parsePrimary() {
      const tok = peek();
      if (!tok) throw new Error("Unexpected end of expression.");
      if (tok.type === "num") {
        consume();
        return tok.val;
      }
      if (tok.type === "op" && tok.val === "(") {
        consume();
        const val = parseExpr();
        if (!peek() || peek().type !== "op" || peek().val !== ")") {
          throw new Error("Missing closing parenthesis ')'.");
        }
        consume();
        return val;
      }
      if (tok.type === "id") {
        const name = consume().val;
        if (peek() && peek().type === "op" && peek().val === "(") {
          const fn = FUNCS[name.toLowerCase()];
          if (!fn) throw new Error(`Unknown function "${name}()".`);
          consume(); // '('
          const args = [];
          if (!peek() || peek().val !== ")") {
            args.push(parseExpr());
            while (peek() && peek().type === "op" && peek().val === ",") {
              consume();
              args.push(parseExpr());
            }
          }
          if (!peek() || peek().type !== "op" || peek().val !== ")") {
            throw new Error(`Missing closing ')' after ${name}(...).`);
          }
          consume();
          return fn(...args);
        }
        if (Object.prototype.hasOwnProperty.call(CONST_MAP, name)) {
          return CONST_MAP[name];
        }
        throw new Error(`Unknown constant or variable "${name}".`);
      }
      throw new Error(`Unexpected token "${tok.val}".`);
    }

    const result = parseExpr();
    if (pos < withMul.length) {
      throw new Error(`Unexpected trailing token "${withMul[pos].val}".`);
    }
    if (!Number.isFinite(result)) {
      throw new Error("Result is undefined or out of floating-point range.");
    }
    return result;
  }

  function insertSciCalcToken(token) {
    const inp = document.getElementById("sci-calc-input");
    if (!inp) return;
    const start = inp.selectionStart ?? inp.value.length;
    const end = inp.selectionEnd ?? inp.value.length;
    inp.value = inp.value.slice(0, start) + token + inp.value.slice(end);
    const nextPos = start + token.length;
    inp.focus();
    try { inp.setSelectionRange(nextPos, nextPos); } catch (_) {}
  }

  function setSciCalcAngleMode(mode) {
    SCI_STATE.angleMode = mode === "deg" ? "deg" : "rad";
    document.querySelectorAll(".sci-angle-btn").forEach(b => {
      b.classList.toggle("active", b.dataset.angle === SCI_STATE.angleMode);
    });
  }

  function runSciCalcEvaluate() {
    const inp = document.getElementById("sci-calc-input");
    const out = document.getElementById("sci-calc-result");
    if (!inp || !out) return;
    const expr = inp.value.trim();
    if (!expr) return;
    try {
      const val = evaluateScientificExpression(expr, SCI_STATE.angleMode, SCI_STATE.lastAns);
      SCI_STATE.lastAns = val;
      const formatted = _fmtNum(val, 10);
      const sciStr = val !== 0 ? val.toExponential(6) : "0";
      out.innerHTML = `
        <div class="sci-res-main">${_esc(formatted)}</div>
        <div class="sci-res-sub">Scientific: <code>${_esc(sciStr)}</code> &nbsp;·&nbsp; Mode: ${SCI_STATE.angleMode.toUpperCase()}
          <button type="button" class="castep-link-btn" style="margin-left:8px;" onclick="copyTextWithToast('${_esc(formatted)}', 'Copied result!')">Copy</button>
        </div>
      `;
      out.classList.remove("is-error");
      SCI_STATE.history.unshift({
        expr,
        result: formatted,
        sci: sciStr,
        ts: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
      });
      if (SCI_STATE.history.length > 40) SCI_STATE.history.length = 40;
      _saveSciHistory();
      renderSciCalcHistory();
    } catch (err) {
      out.classList.add("is-error");
      out.innerHTML = `<div style="color:#b91c1c; font-weight:700; font-size:13px;">⚠️ ${_esc(err.message)}</div>`;
    }
  }

  function clearSciCalcInput() {
    const inp = document.getElementById("sci-calc-input");
    const out = document.getElementById("sci-calc-result");
    if (inp) { inp.value = ""; inp.focus(); }
    if (out) { out.classList.remove("is-error"); out.innerHTML = `<div class="sci-res-sub">Enter an expression or click a CODATA constant and press Enter.</div>`; }
  }

  function clearSciCalcHistory() {
    SCI_STATE.history = [];
    _saveSciHistory();
    renderSciCalcHistory();
  }

  function renderSciCalcHistory() {
    const list = document.getElementById("sci-calc-history-list");
    if (!list) return;
    if (!SCI_STATE.history.length) {
      list.innerHTML = `<div style="font-size:12px; color:var(--text-muted); padding:10px 4px;">No calculations yet. Try <code>h*c / (532e-9 * e)</code> or <code>k_B * 300 / e</code>.</div>`;
      return;
    }
    list.innerHTML = SCI_STATE.history.map((item, idx) => `
      <div class="sci-hist-row" onclick="reuseSciCalcHistory(${idx})" title="Click to load expression into calculator">
        <div class="sci-hist-expr"><code>${_esc(item.expr)}</code></div>
        <div class="sci-hist-val"><strong>= ${_esc(item.result)}</strong> <span class="sci-hist-ts">${_esc(item.ts || "")}</span></div>
      </div>
    `).join("");
  }

  function reuseSciCalcHistory(idx) {
    const item = SCI_STATE.history[idx];
    const inp = document.getElementById("sci-calc-input");
    if (!item || !inp) return;
    inp.value = item.expr;
    inp.focus();
  }

  function renderCodataButtons() {
    const host = document.getElementById("sci-codata-grid");
    if (!host) return;
    host.innerHTML = Object.entries(CODATA).map(([key, c]) => `
      <button type="button" class="sci-const-btn" onclick="insertSciCalcToken('${key}')"
        title="${_esc(c.label)}: ${c.val} ${c.unit}">
        <span class="sci-const-sym">${_esc(c.sym)}</span>
        <span class="sci-const-val">${c.val.toExponential(3)}</span>
        <span class="sci-const-unit">${_esc(c.unit)}</span>
      </button>
    `).join("");
  }

  function copyTextWithToast(txt, msg = "Copied!") {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(String(txt)).then(() => {
        if (typeof showToast === "function") showToast(msg, "success");
      }).catch(() => {});
    }
  }

  function initProCalcSuite() {
    _loadSciHistory();
    renderCodataButtons();
    renderSciCalcHistory();
    updateProEnergyConverter("ev");
    Object.keys(PHYS_UNIT_DEFS).forEach(d => updateProPhysicalUnit(d, PHYS_UNIT_DEFS[d].base));
    updateProCrystallographyCalc();
    updateProDopingCalc("ncell");
    runProStoichiometryDisplay();
  }

  // Export globals
  global.CODATA_CONSTANTS = CODATA;
  global.updateProEnergyConverter = updateProEnergyConverter;
  global.setProEnergyPreset = setProEnergyPreset;
  global.updateProPhysicalUnit = updateProPhysicalUnit;
  global.parseProChemicalFormula = parseProChemicalFormula;
  global.runProStoichiometryDisplay = runProStoichiometryDisplay;
  global.applyProCrystalPreset = applyProCrystalPreset;
  global.updateProCrystallographyCalc = updateProCrystallographyCalc;
  global.syncDopingFromUnitCell = syncDopingFromUnitCell;
  global.updateProDopingCalc = updateProDopingCalc;
  global.evaluateScientificExpression = evaluateScientificExpression;
  global.insertSciCalcToken = insertSciCalcToken;
  global.setSciCalcAngleMode = setSciCalcAngleMode;
  global.runSciCalcEvaluate = runSciCalcEvaluate;
  global.clearSciCalcInput = clearSciCalcInput;
  global.clearSciCalcHistory = clearSciCalcHistory;
  global.reuseSciCalcHistory = reuseSciCalcHistory;
  global.copyTextWithToast = copyTextWithToast;
  global.initProCalcSuite = initProCalcSuite;
})(typeof window !== "undefined" ? window : globalThis);
