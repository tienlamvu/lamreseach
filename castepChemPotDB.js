// ============================================================================
// CASTEP Chemical Potential & Competing-Phase Thermodynamic Database (v450)
//
// Provides:
//   1. Curated 46-Element CASTEP OTFG Reference Library (PBE/LDA baseline μ_i^0,
//      standard reference phase, space group, gas-phase JANAF metadata).
//   2. Persistent Lab CASTEP Reference DB (localStorage + data.json-compatible
//      hydration, keyed by element + functional + cutoff + pseudopotential).
//   3. Built-In Competing-Phase Formation Enthalpy Database (ΔH_f in eV/f.u. —
//      pseudopotential-independent!) covering MA2Z4/Janus, 2D TMDs/Janus TMDs,
//      Perovskites, Oxides, and 2D semiconductors.
//   4. Optional BYOK Materials Project API fetcher for arbitrary chemical systems.
// ============================================================================

(function (global) {
  "use strict";

  const SAVED_LAB_DB_KEY = "castep_saved_elem_refs_db_v1";
  const MP_KEY_STORAGE = "castep_fe_mp_api_key_v1";

  // --------------------------------------------------------------------------
  // 1. Curated 46-Element CASTEP OTFG Elemental Reference Baseline (eV/atom)
  // --------------------------------------------------------------------------
  const OTFG_ELEMENT_REFS = {
    H:  { mu0PBE: -15.86,   mu0LDA: -15.72,   phase: "H2 gas (15 Å box)",      sg: "P1",       gas: true,  stdEntropyJ: 130.68 },
    B:  { mu0PBE: -78.15,   mu0LDA: -77.60,   phase: "α-B12 rhombohedral",     sg: "R-3m",     gas: false },
    C:  { mu0PBE: -155.82,  mu0LDA: -154.90,  phase: "Graphite (2H)",          sg: "P63/mmc",  gas: false },
    N:  { mu0PBE: -273.65,  mu0LDA: -272.10,  phase: "N2 gas (15 Å box)",      sg: "P1",       gas: true,  stdEntropyJ: 191.61 },
    O:  { mu0PBE: -435.12,  mu0LDA: -433.05,  phase: "O2 triplet gas",         sg: "P1",       gas: true,  stdEntropyJ: 205.15 },
    F:  { mu0PBE: -662.40,  mu0LDA: -659.80,  phase: "F2 gas (15 Å box)",      sg: "P1",       gas: true,  stdEntropyJ: 202.79 },
    Na: { mu0PBE: -1309.50, mu0LDA: -1305.40, phase: "BCC Na",                 sg: "Im-3m",    gas: false },
    Mg: { mu0PBE: -975.20,  mu0LDA: -972.10,  phase: "HCP Mg",                 sg: "P63/mmc",  gas: false },
    Al: { mu0PBE: -107.30,  mu0LDA: -106.50,  phase: "FCC Al",                 sg: "Fm-3m",    gas: false },
    Si: { mu0PBE: -108.45,  mu0LDA: -107.75,  phase: "Diamond Si",             sg: "Fd-3m",    gas: false },
    P:  { mu0PBE: -183.12,  mu0LDA: -182.05,  phase: "Black P",                sg: "Cmce",     gas: false },
    S:  { mu0PBE: -286.30,  mu0LDA: -284.70,  phase: "α-S8 / Cyclo-S6",        sg: "Fddd",     gas: false, gasAlt: "S2", stdEntropyJ: 228.17 },
    Cl: { mu0PBE: -409.10,  mu0LDA: -407.20,  phase: "Cl2 gas (15 Å box)",     sg: "P1",       gas: true,  stdEntropyJ: 223.08 },
    K:  { mu0PBE: -764.10,  mu0LDA: -761.50,  phase: "BCC K",                  sg: "Im-3m",    gas: false },
    Ca: { mu0PBE: -1005.30, mu0LDA: -1002.10, phase: "FCC Ca",                 sg: "Fm-3m",    gas: false },
    Ti: { mu0PBE: -1604.20, mu0LDA: -1599.80, phase: "HCP Ti",                 sg: "P63/mmc",  gas: false },
    V:  { mu0PBE: -1956.80, mu0LDA: -1951.40, phase: "BCC V",                  sg: "Im-3m",    gas: false },
    Cr: { mu0PBE: -2375.60, mu0LDA: -2369.50, phase: "BCC Cr (AFM)",           sg: "Im-3m",    gas: false },
    Mn: { mu0PBE: -644.10,  mu0LDA: -641.20,  phase: "α-Mn / FCC Mn",          sg: "Fm-3m",    gas: false },
    Fe: { mu0PBE: -867.20,  mu0LDA: -864.10,  phase: "BCC Fe (FM)",            sg: "Im-3m",    gas: false },
    Co: { mu0PBE: -1039.50, mu0LDA: -1036.00, phase: "HCP Co (FM)",            sg: "P63/mmc",  gas: false },
    Ni: { mu0PBE: -1356.10, mu0LDA: -1351.80, phase: "FCC Ni (FM)",            sg: "Fm-3m",    gas: false },
    Cu: { mu0PBE: -1336.90, mu0LDA: -1332.60, phase: "FCC Cu",                 sg: "Fm-3m",    gas: false },
    Zn: { mu0PBE: -1711.20, mu0LDA: -1706.50, phase: "HCP Zn",                 sg: "P63/mmc",  gas: false },
    Ga: { mu0PBE: -2062.80, mu0LDA: -2057.40, phase: "α-Ga",                   sg: "Cmce",     gas: false },
    Ge: { mu0PBE: -109.10,  mu0LDA: -108.35,  phase: "Diamond Ge",             sg: "Fd-3m",    gas: false },
    As: { mu0PBE: -179.40,  mu0LDA: -178.30,  phase: "Rhombohedral As",        sg: "R-3m",     gas: false },
    Se: { mu0PBE: -254.95,  mu0LDA: -253.50,  phase: "Trigonal Se",            sg: "P3121",    gas: false },
    Zr: { mu0PBE: -1291.40, mu0LDA: -1287.60, phase: "HCP Zr",                 sg: "P63/mmc",  gas: false },
    Nb: { mu0PBE: -1564.90, mu0LDA: -1560.40, phase: "BCC Nb",                 sg: "Im-3m",    gas: false },
    Mo: { mu0PBE: -1924.80, mu0LDA: -1919.60, phase: "BCC Mo",                 sg: "Im-3m",    gas: false },
    Pd: { mu0PBE: -3460.50, mu0LDA: -3452.90, phase: "FCC Pd",                 sg: "Fm-3m",    gas: false },
    Ag: { mu0PBE: -1035.70, mu0LDA: -1032.20, phase: "FCC Ag",                 sg: "Fm-3m",    gas: false },
    In: { mu0PBE: -128.90,  mu0LDA: -128.10,  phase: "Tetragonal In",          sg: "I4/mmm",   gas: false },
    Sn: { mu0PBE: -96.50,   mu0LDA: -95.85,   phase: "β-Sn",                   sg: "I41/amd",  gas: false },
    Sb: { mu0PBE: -151.30,  mu0LDA: -150.35,  phase: "Rhombohedral Sb",        sg: "R-3m",     gas: false },
    Te: { mu0PBE: -222.40,  mu0LDA: -221.15,  phase: "Trigonal Te",            sg: "P3121",    gas: false },
    Ba: { mu0PBE: -822.40,  mu0LDA: -819.70,  phase: "BCC Ba",                 sg: "Im-3m",    gas: false },
    Hf: { mu0PBE: -1220.40, mu0LDA: -1216.80, phase: "HCP Hf",                 sg: "P63/mmc",  gas: false },
    Ta: { mu0PBE: -1512.80, mu0LDA: -1508.40, phase: "BCC Ta",                 sg: "Im-3m",    gas: false },
    W:  { mu0PBE: -1868.40, mu0LDA: -1863.20, phase: "BCC W",                  sg: "Im-3m",    gas: false },
    Pt: { mu0PBE: -718.50,  mu0LDA: -715.80,  phase: "FCC Pt",                 sg: "Fm-3m",    gas: false },
    Au: { mu0PBE: -912.60,  mu0LDA: -909.40,  phase: "FCC Au",                 sg: "Fm-3m",    gas: false },
    Pb: { mu0PBE: -119.30,  mu0LDA: -118.55,  phase: "FCC Pb",                 sg: "Fm-3m",    gas: false },
    Bi: { mu0PBE: -162.80,  mu0LDA: -161.90,  phase: "Rhombohedral Bi",        sg: "R-3m",     gas: false }
  };

  // --------------------------------------------------------------------------
  // 2. Pseudopotential-Independent Formation Enthalpy Database (ΔH_f, eV/f.u.)
  //    Covers standard 2D/bulk hosts + competing binary/ternary phases!
  // --------------------------------------------------------------------------
  const THERMO_PHASES_DB = [
    // ---- MA2Z4 & Janus MA2Z2Z'2 Hosts ----
    { formula: "MoSi2N4",     counts: { Mo: 1, Si: 2, N: 4 },           dHfFu: -5.42, isHost: true, family: "MA2Z4", note: "2D MoSi2N4 monolayer (PBE)" },
    { formula: "MoSi2N2P2",   counts: { Mo: 1, Si: 2, N: 2, P: 2 },     dHfFu: -3.81, isHost: true, family: "MA2Z4", note: "Janus MoSi2N2P2 monolayer (PBE)" },
    { formula: "MoSi2P4",     counts: { Mo: 1, Si: 2, P: 4 },           dHfFu: -2.48, isHost: true, family: "MA2Z4", note: "2D MoSi2P4 monolayer (PBE)" },
    { formula: "WSi2N4",      counts: { W: 1, Si: 2, N: 4 },            dHfFu: -5.18, isHost: true, family: "MA2Z4", note: "2D WSi2N4 monolayer (PBE)" },
    // Competing phases for MA2Z4 / Mo-Si-N-P / W-Si-N
    { formula: "MoSi2",       counts: { Mo: 1, Si: 2 },                 dHfFu: -1.32, family: "MA2Z4-comp" },
    { formula: "Mo5Si3",      counts: { Mo: 5, Si: 3 },                 dHfFu: -3.15, family: "MA2Z4-comp" },
    { formula: "Si3N4",       counts: { Si: 3, N: 4 },                  dHfFu: -7.56, family: "MA2Z4-comp" },
    { formula: "MoN",         counts: { Mo: 1, N: 1 },                  dHfFu: -0.68, family: "MA2Z4-comp" },
    { formula: "Mo2N",        counts: { Mo: 2, N: 1 },                  dHfFu: -0.82, family: "MA2Z4-comp" },
    { formula: "MoP",         counts: { Mo: 1, P: 1 },                  dHfFu: -0.96, family: "MA2Z4-comp" },
    { formula: "Mo3P",        counts: { Mo: 3, P: 1 },                  dHfFu: -1.14, family: "MA2Z4-comp" },
    { formula: "SiP",         counts: { Si: 1, P: 1 },                  dHfFu: -0.44, family: "MA2Z4-comp" },
    { formula: "SiP2",        counts: { Si: 1, P: 2 },                  dHfFu: -0.58, family: "MA2Z4-comp" },
    { formula: "P3N5",        counts: { P: 3, N: 5 },                   dHfFu: -3.12, family: "MA2Z4-comp" },
    { formula: "PN",          counts: { P: 1, N: 1 },                   dHfFu: -0.62, family: "MA2Z4-comp" },
    { formula: "WSi2",        counts: { W: 1, Si: 2 },                  dHfFu: -0.92, family: "MA2Z4-comp" },
    { formula: "W5Si3",       counts: { W: 5, Si: 3 },                  dHfFu: -1.96, family: "MA2Z4-comp" },
    { formula: "WN",          counts: { W: 1, N: 1 },                   dHfFu: -0.54, family: "MA2Z4-comp" },

    // ---- 2D TMDs & Janus TMDs ----
    { formula: "MoS2",        counts: { Mo: 1, S: 2 },                  dHfFu: -2.70, isHost: true, family: "TMD", note: "2H-MoS2 monolayer/bulk (PBE benchmark)" },
    { formula: "MoSe2",       counts: { Mo: 1, Se: 2 },                 dHfFu: -2.36, isHost: true, family: "TMD", note: "2H-MoSe2 (PBE)" },
    { formula: "MoTe2",       counts: { Mo: 1, Te: 2 },                 dHfFu: -1.04, isHost: true, family: "TMD", note: "2H-MoTe2 (PBE)" },
    { formula: "WS2",         counts: { W: 1, S: 2 },                   dHfFu: -2.54, isHost: true, family: "TMD", note: "2H-WS2 (PBE)" },
    { formula: "WSe2",        counts: { W: 1, Se: 2 },                  dHfFu: -2.14, isHost: true, family: "TMD", note: "2H-WSe2 (PBE)" },
    { formula: "MoSSe",       counts: { Mo: 1, S: 1, Se: 1 },           dHfFu: -2.48, isHost: true, family: "Janus-TMD", note: "Janus MoSSe monolayer (PBE)" },
    { formula: "MoSTe",       counts: { Mo: 1, S: 1, Te: 1 },           dHfFu: -1.78, isHost: true, family: "Janus-TMD", note: "Janus MoSTe monolayer (PBE)" },
    { formula: "VSSe",        counts: { V: 1, S: 1, Se: 1 },            dHfFu: -2.72, isHost: true, family: "Janus-TMD", note: "Janus VSSe monolayer (PBE)" },
    { formula: "VS2",         counts: { V: 1, S: 2 },                   dHfFu: -2.98, isHost: true, family: "TMD", note: "1T/2H-VS2 (PBE)" },
    { formula: "VSe2",        counts: { V: 1, Se: 2 },                  dHfFu: -2.46, isHost: true, family: "TMD", note: "1T/2H-VSe2 (PBE)" },
    // Competing TMD phases
    { formula: "Mo2S3",       counts: { Mo: 2, S: 3 },                  dHfFu: -3.72, family: "TMD-comp" },
    { formula: "Mo3Se4",      counts: { Mo: 3, Se: 4 },                 dHfFu: -4.25, family: "TMD-comp" },
    { formula: "Mo3Te4",      counts: { Mo: 3, Te: 4 },                 dHfFu: -1.85, family: "TMD-comp" },
    { formula: "SSe",         counts: { S: 1, Se: 1 },                  dHfFu: -0.05, family: "TMD-comp" },
    { formula: "V2S3",        counts: { V: 2, S: 3 },                   dHfFu: -4.60, family: "TMD-comp" },
    { formula: "V3S4",        counts: { V: 3, S: 4 },                   dHfFu: -6.30, family: "TMD-comp" },
    { formula: "W2S3",        counts: { W: 2, S: 3 },                   dHfFu: -3.45, family: "TMD-comp" },

    // ---- Perovskites, Oxides & 2D Wide-Gap Materials ----
    { formula: "BaTiO3",      counts: { Ba: 1, Ti: 1, O: 3 },           dHfFu: -16.85, isHost: true, family: "Perovskite", note: "Tetragonal/Cubic BaTiO3 (PBE)" },
    { formula: "BiNaTi2O6",   counts: { Bi: 1, Na: 1, Ti: 2, O: 6 },    dHfFu: -27.40, isHost: true, family: "Perovskite", note: "Bi0.5Na0.5TiO3 (BNT, 2 f.u.)" },
    { formula: "BaZrO3",      counts: { Ba: 1, Zr: 1, O: 3 },           dHfFu: -17.92, isHost: true, family: "Perovskite", note: "Cubic BaZrO3 (PBE)" },
    { formula: "BN",          counts: { B: 1, N: 1 },                   dHfFu: -2.62,  isHost: true, family: "2D", note: "h-BN (PBE)" },
    { formula: "SiC",         counts: { Si: 1, C: 1 },                  dHfFu: -0.68,  isHost: true, family: "Semiconductor", note: "3C/4H-SiC (PBE)" },
    { formula: "GaN",         counts: { Ga: 1, N: 1 },                  dHfFu: -1.18,  isHost: true, family: "Semiconductor", note: "Wurtzite GaN (PBE)" },
    { formula: "ZnO",         counts: { Zn: 1, O: 1 },                  dHfFu: -3.52,  isHost: true, family: "Oxide", note: "Wurtzite ZnO (PBE)" },
    { formula: "TiO2",        counts: { Ti: 1, O: 2 },                  dHfFu: -9.68,  isHost: true, family: "Oxide", note: "Rutile/Anatase TiO2" },
    { formula: "Bi2O3",       counts: { Bi: 2, O: 3 },                  dHfFu: -6.12,  family: "Oxide" },
    { formula: "Na2O",        counts: { Na: 2, O: 1 },                  dHfFu: -4.22,  family: "Oxide" },
    { formula: "BaO",         counts: { Ba: 1, O: 1 },                  dHfFu: -5.65,  family: "Oxide" },
    { formula: "ZrO2",        counts: { Zr: 1, O: 2 },                  dHfFu: -11.35, family: "Oxide" },
    { formula: "Al2O3",       counts: { Al: 2, O: 3 },                  dHfFu: -16.95, isHost: true, family: "Oxide", note: "Corundum α-Al2O3" },
    { formula: "SiO2",        counts: { Si: 1, O: 2 },                  dHfFu: -9.28,  isHost: true, family: "Oxide", note: "α-Quartz SiO2" },
    { formula: "MgO",         counts: { Mg: 1, O: 1 },                  dHfFu: -6.18,  isHost: true, family: "Oxide", note: "Rocksalt MgO" },
    { formula: "Ti2O3",       counts: { Ti: 2, O: 3 },                  dHfFu: -15.40, family: "Oxide-comp" },
    { formula: "TiO",         counts: { Ti: 1, O: 1 },                  dHfFu: -5.28,  family: "Oxide-comp" },
    { formula: "Ba2TiO4",     counts: { Ba: 2, Ti: 1, O: 4 },           dHfFu: -22.65, family: "Perovskite-comp" },
    { formula: "Na2Ti3O7",    counts: { Na: 2, Ti: 3, O: 7 },           dHfFu: -34.10, family: "Perovskite-comp" },
    { formula: "Bi4Ti3O12",   counts: { Bi: 4, Ti: 3, O: 12 },          dHfFu: -41.55, family: "Perovskite-comp" }
  ];

  // --------------------------------------------------------------------------
  // 3. Stoichiometry Matching & Competing-Phase Lookup
  // --------------------------------------------------------------------------
  function gcd(a, b) {
    a = Math.abs(Math.round(a));
    b = Math.abs(Math.round(b));
    while (b) { const t = a % b; a = b; b = t; }
    return a || 1;
  }

  function reduceStoich(counts) {
    const clean = {};
    const vals = [];
    Object.entries(counts || {}).forEach(([el, n]) => {
      const v = Math.round(Number(n) || 0);
      if (v > 0) { clean[el] = v; vals.push(v); }
    });
    if (!vals.length) return { fu: {}, z: 1 };
    let g = vals[0];
    for (let i = 1; i < vals.length; i++) g = gcd(g, vals[i]);
    const fu = {};
    Object.entries(clean).forEach(([el, v]) => { fu[el] = Math.round(v / g); });
    return { fu, z: g };
  }

  function stoichKey(counts) {
    const { fu } = reduceStoich(counts);
    return Object.keys(fu).sort().map(el => `${el}:${fu[el]}`).join("|");
  }

  function findHostPhaseInDB(hostCounts) {
    const target = stoichKey(hostCounts);
    if (!target) return null;
    return THERMO_PHASES_DB.find(p => stoichKey(p.counts) === target) || null;
  }

  /**
   * Returns all built-in competing phases whose elements are a subset of
   * `hostElements`, excluding the host stoichiometry itself.
   */
  function findCompetingPhasesForElements(hostCounts) {
    const hostEls = new Set(Object.keys(hostCounts || {}).filter(k => (hostCounts[k] || 0) > 0));
    const hostKey = stoichKey(hostCounts);
    if (hostEls.size < 2) return [];
    return THERMO_PHASES_DB.filter(p => {
      const pEls = Object.keys(p.counts || {});
      if (pEls.length < 2) return false;
      if (!pEls.every(el => hostEls.has(el))) return false;
      if (stoichKey(p.counts) === hostKey) return false;
      return true;
    }).map(p => ({
      formula: p.formula,
      counts: { ...p.counts },
      fuCounts: reduceStoich(p.counts).fu,
      dHfPerFu: p.dHfFu,
      source: "Built-In Thermo DB",
      isDbPhase: true,
      checked: true
    }));
  }

  // --------------------------------------------------------------------------
  // 4. Persistent Saved Lab CASTEP Ref DB (localStorage + data.json hydration)
  // --------------------------------------------------------------------------
  function loadSavedLabRefDB() {
    let localEntries = [];
    try {
      const raw = localStorage.getItem(SAVED_LAB_DB_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) localEntries = parsed;
      }
    } catch (_) {}
    // Also merge read-only entries from synced data.json if present (never overwriting repo file)
    const cloudEntries = Array.isArray(global.STATE?.castepRefDb) ? global.STATE.castepRefDb : [];
    const merged = new Map();
    [...cloudEntries, ...localEntries].forEach(e => {
      if (e && e.element && Number.isFinite(e.mu0)) {
        const k = `${e.element}|${(e.xcCode || "PBE").toUpperCase()}|${Math.round(e.cutoffEv || 0)}|${e.potSig || ""}`;
        merged.set(k, e);
      }
    });
    return Array.from(merged.values());
  }

  function saveEntriesToLabRefDB(entries) {
    const existing = loadSavedLabRefDB();
    const map = new Map();
    existing.forEach(e => {
      const k = `${e.element}|${(e.xcCode || "PBE").toUpperCase()}|${Math.round(e.cutoffEv || 0)}|${e.potSig || ""}`;
      map.set(k, e);
    });
    let saved = 0;
    (entries || []).forEach(e => {
      if (!e || !e.element || !Number.isFinite(e.mu0)) return;
      const rec = {
        element: e.element,
        mu0: Number(e.mu0),
        xcCode: String(e.xcCode || "PBE").toUpperCase(),
        cutoffEv: Number.isFinite(e.cutoffEv) ? Math.round(e.cutoffEv) : 0,
        potSig: String(e.potSig || "").trim(),
        energyKind: e.energyKind || "auto",
        phaseName: e.phaseName || (OTFG_ELEMENT_REFS[e.element]?.phase || "CASTEP Ref"),
        savedAt: new Date().toISOString()
      };
      const k = `${rec.element}|${rec.xcCode}|${rec.cutoffEv}|${rec.potSig}`;
      map.set(k, rec);
      saved++;
    });
    const arr = Array.from(map.values());
    try {
      localStorage.setItem(SAVED_LAB_DB_KEY, JSON.stringify(arr));
    } catch (_) {}
    return { saved, total: arr.length, entries: arr };
  }

  function removeSavedLabRefEntry(element, xcCode, cutoffEv) {
    const arr = loadSavedLabRefDB().filter(e =>
      !(e.element === element && (e.xcCode || "PBE") === (xcCode || "PBE") && Math.round(e.cutoffEv || 0) === Math.round(cutoffEv || 0))
    );
    try { localStorage.setItem(SAVED_LAB_DB_KEY, JSON.stringify(arr)); } catch (_) {}
    return arr;
  }

  /**
   * Finds the best matching Saved Lab DB reference for an element given the
   * host's functional, cutoff energy, and pseudopotential signature.
   */
  function lookupSavedLabRef(element, hostCtx) {
    const entries = loadSavedLabRefDB().filter(e => e.element === element);
    if (!entries.length) return null;
    const xc = String(hostCtx?.xcCode || "PBE").toUpperCase();
    const cut = Number(hostCtx?.cutoffEv) || 0;
    const pot = String(hostCtx?.speciesPots?.[element] || "").trim();

    // Score matches: exact pot + exact xc + close cutoff wins!
    let best = null, bestScore = -1;
    for (const e of entries) {
      let sc = 0;
      if ((e.xcCode || "PBE").toUpperCase() === xc) sc += 4;
      if (pot && e.potSig && e.potSig === pot) sc += 6;
      if (cut > 0 && e.cutoffEv > 0 && Math.abs(e.cutoffEv - cut) <= 20) sc += 3;
      if (sc > bestScore) { bestScore = sc; best = e; }
    }
    return bestScore >= 4 ? best : null;
  }

  function getOtfgBaseline(element, xcCode) {
    const rec = OTFG_ELEMENT_REFS[element];
    if (!rec) return null;
    const isLda = /LDA|CA-PZ/i.test(String(xcCode || ""));
    return {
      mu0: isLda ? rec.mu0LDA : rec.mu0PBE,
      phase: rec.phase,
      sg: rec.sg,
      gas: Boolean(rec.gas),
      stdEntropyJ: rec.stdEntropyJ || null,
      functional: isLda ? "LDA" : "PBE"
    };
  }

  // --------------------------------------------------------------------------
  // 5. Optional BYOK Materials Project API Competing-Phase Fetcher
  // --------------------------------------------------------------------------
  function loadMpApiKey() {
    try { return localStorage.getItem(MP_KEY_STORAGE) || ""; } catch (_) { return ""; }
  }
  function saveMpApiKey(key) {
    try { localStorage.setItem(MP_KEY_STORAGE, String(key || "").trim()); } catch (_) {}
  }

  async function fetchCompetingPhasesFromMP(elements, apiKey) {
    const key = String(apiKey || loadMpApiKey() || "").trim();
    if (!key) throw new Error("Enter a Materials Project API key (next-gen.materialsproject.org/api).");
    const els = Array.from(new Set((elements || []).filter(Boolean))).sort();
    if (els.length < 2) throw new Error("Need at least 2 elements to query Materials Project.");

    const chemsys = els.join("-");
    const url = `https://api.materialsproject.org/materials/thermo/?chemsys=${encodeURIComponent(chemsys)}&_fields=formula_pretty,composition,formation_energy_per_atom,energy_above_hull,material_id&_limit=60`;
    const resp = await fetch(url, {
      headers: { "X-API-KEY": key, "Accept": "application/json" }
    });
    if (!resp.ok) throw new Error(`Materials Project API HTTP ${resp.status}`);
    const json = await resp.json();
    const rows = Array.isArray(json?.data) ? json.data : [];

    // Keep stable/near-hull phases (E_hull <= 0.05 eV/atom)
    const byFormula = new Map();
    for (const r of rows) {
      if (!r || !r.composition || !Number.isFinite(r.formation_energy_per_atom)) continue;
      if (Number.isFinite(r.energy_above_hull) && r.energy_above_hull > 0.05) continue;
      const counts = {};
      let tot = 0;
      Object.entries(r.composition).forEach(([el, v]) => {
        const n = Math.round(Number(v) || 0);
        if (n > 0) { counts[el] = n; tot += n; }
      });
      if (Object.keys(counts).length < 2 || tot <= 0) continue;
      const { fu } = reduceStoich(counts);
      const fuTot = Object.values(fu).reduce((a, b) => a + b, 0);
      const dHfFu = Number((r.formation_energy_per_atom * fuTot).toFixed(4));
      const fKey = stoichKey(fu);
      if (!byFormula.has(fKey) || dHfFu < byFormula.get(fKey).dHfPerFu) {
        byFormula.set(fKey, {
          formula: r.formula_pretty || Object.entries(fu).map(([e, n]) => `${e}${n > 1 ? n : ""}`).join(""),
          counts: fu,
          fuCounts: fu,
          dHfPerFu: dHfFu,
          source: `Materials Project (${r.material_id || "MP"})`,
          isDbPhase: true,
          checked: true
        });
      }
    }
    return Array.from(byFormula.values());
  }

  global.CASTEP_CHEM_POT_DB = {
    OTFG_ELEMENT_REFS,
    THERMO_PHASES_DB,
    reduceStoich,
    stoichKey,
    findHostPhaseInDB,
    findCompetingPhasesForElements,
    loadSavedLabRefDB,
    saveEntriesToLabRefDB,
    removeSavedLabRefEntry,
    lookupSavedLabRef,
    getOtfgBaseline,
    loadMpApiKey,
    saveMpApiKey,
    fetchCompetingPhasesFromMP
  };
})(typeof window !== "undefined" ? window : self);
