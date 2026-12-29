// ============================================================================
// VaspAn — Reactive 4-File VASP Input Studio, Pre-Flight Linter,
// Structure Engineer Controller & JSZip Pack Exporter (v393 — Phase 1)
// ============================================================================

(function (global) {
  "use strict";

  const VASPAN_TABS = [
    { id: "input_studio", icon: "⚡", label: "Structure & 4-File Input Studio", phase: "Phase 1" },
    { id: "convergence", icon: "📈", label: "Convergence & Structure", phase: "Phase 2" },
    { id: "bands", icon: "〰️", label: "Band Structure & Fat-Bands", phase: "Phase 2" },
    { id: "dos", icon: "📊", label: "DOS & PDOS", phase: "Phase 2" },
    { id: "pot_chg", icon: "🔋", label: "Potential & Charge (LOCPOT / CHGCAR)", phase: "Phase 3" },
    { id: "optics", icon: "🌈", label: "Optical Properties", phase: "Phase 3" },
    { id: "aimd", icon: "🔥", label: "AIMD & Thermal Analysis", phase: "Phase 3" },
    { id: "mag_elastic", icon: "🧲", label: "Magnetism, Elastic & Series", phase: "Phase 3" }
  ];

  const WORKFLOW_PRESETS = [
    { id: "relax_bulk", label: "Relax Bulk (ISIF=3)", desc: "Full cell + ionic relaxation for 3D bulk crystals" },
    { id: "relax_2d", label: "Relax 2D Slab (ISIF=2)", desc: "Fixed vacuum cell relaxation for 2D monolayers & slabs" },
    { id: "static_scf", label: "High-Precision SCF", desc: "Tight static total energy & CHGCAR/WAVECAR generation" },
    { id: "bands", label: "Band Structure", desc: "Non-SCF ICHARG=11 along high-symmetry k-path" },
    { id: "dos_pdos", label: "Dense DOS / PDOS", desc: "Tetrahedron ISMEAR=-5, LORBIT=11, NEDOS=3001" },
    { id: "hse06", label: "HSE06 Hybrid", desc: "Screened hybrid functional (LHFCALC, HFSCREEN=0.2)" },
    { id: "soc_noncol", label: "SOC & Non-Collinear", desc: "LSORBIT=.TRUE., LNONCOLLINEAR=.TRUE., 3-vector MAGMOM" },
    { id: "efield_2d", label: "2D E-Field & Dipole", desc: "Vertical EFIELD + LDIPOL + DIPOL auto-centered to slab" },
    { id: "doping_nelect", label: "Carrier Doping (NELECT)", desc: "Electron/hole doping from neutral ZVAL sum or cm⁻²" },
    { id: "optics", label: "Optical Properties", desc: "LOPTICS=.TRUE., CSHIFT, expanded NBANDS" },
    { id: "aimd", label: "AIMD (NVT)", desc: "IBRION=0, Nosé-Hoover / Langevin, Γ-only KPOINTS" },
    { id: "elastic_berry", label: "Elastic & Berry Pol.", desc: "IBRION=6 elastic tensor & LCALCPOL Berry polarization" }
  ];

  const STATE_VA = {
    initialized: false,
    activeSubTab: "input_studio",
    sidebarOpen: true,
    activeEngTab: "supercell", // supercell | slab | strain | defect | sd
    activeCfgTab: "electronic", // electronic | magnetism | vdw_efield | ionic_hpc | kpoints | potcar
    activeFileTab: "INCAR", // INCAR | POSCAR | KPOINTS | POTCAR | submit.sh
    activePreset: "efield_2d",
    struct: null,
    origStruct: null,
    undoStack: [],
    selectedAtomIdx: -1,
    viewer: null,
    // Reactive Input Studio Configuration
    cfg: {
      systemName: "Janus_MoSSe_2D",
      // Electronic & Functional
      gga: "PE",
      metagga: "None",
      encut: 520,
      encutAuto: true,
      prec: "Accurate",
      ediff: "1E-6",
      nelm: 120,
      algo: "Normal",
      ismear: 0,
      sigma: 0.05,
      lasph: true,
      lreal: "False",
      addgrid: true,
      icharg: 2,
      // Hybrid HSE06
      lhfcalc: false,
      hfscreen: 0.2,
      aexx: 0.25,
      // Magnetism, SOC & DFT+U
      ispin: 2,
      lorbit: 11,
      lsorbit: false,
      lnoncollinear: false,
      saxis: "0 0 1",
      magmomMode: "species", // species | custom
      speciesMagmom: {}, // { Mo: 2.0, S: 0.0 }
      customMagmom: "",
      ldau: false,
      ldautype: 2,
      speciesLdau: {}, // { Mo: { l: 2, u: 3.0, j: 0.0 } }
      // vdW & Electric Field / Dipole
      ivdw: 12, // 0, 10, 11, 12, 86 (optB86b)
      efieldEnable: true,
      efield: 0.2, // eV/A
      idipol: 3,
      ldipol: true,
      dipolAuto: true,
      dipolManual: "0.50 0.50 0.50",
      // Carrier Doping (NELECT)
      dopingEnable: false,
      dopingMode: "delta_e", // delta_e | areal_cm2 | vol_cm3
      dopingDeltaE: 0.1,
      dopingDensity: 1.0e13, // cm-2 or cm-3
      // Optics & Berry / Elastic
      loptics: false,
      cshift: 0.1,
      nbandsMult: 1.0,
      nedos: 2001,
      lcalcpol: false,
      // Ionic / MD
      ibrion: -1,
      isif: 2,
      nsw: 0,
      ediffg: "-0.01",
      mdalgo: 2,
      smass: 0,
      potim: 1.0,
      tebeg: 300,
      teend: 300,
      nfree: 2,
      // Parallelization & Outputs
      ncore: 4,
      kpar: 2,
      lwave: false,
      lcharg: true,
      lvhar: true,
      lvtot: false,
      lelf: false,
      laechg: false,
      // KPOINTS
      kMode: "kspacing", // gamma | mp | kspacing | linemode
      kSpacing: 0.03, // 2*pi/A or A^-1 (we use 2*pi * 0.03 convention / clear label!)
      kx: 9,
      ky: 9,
      kz: 1,
      kShiftX: 0,
      kShiftY: 0,
      kShiftZ: 0,
      kLineDensity: 30,
      kLineSegments: [],
      // POTCAR
      pawFamily: "PAW_PBE",
      speciesPaw: {}, // { Mo: "Mo_pv" }
      uploadedPotcars: {}, // { Mo: { filename, titel, content } }
      // HPC Submit Script
      scheduler: "slurm", // slurm | pbs
      jobName: "vasp_job",
      partition: "normal",
      nodes: 1,
      ntasks: 32,
      walltime: "24:00:00",
      vaspBin: "vasp_std"
    },
    filesCache: {
      INCAR: "",
      POSCAR: "",
      KPOINTS: "",
      POTCAR: "",
      "submit.sh": "",
      "make_potcar.sh": ""
    },
    lintIssues: []
  };

  global.VASPAN_STATE = STATE_VA;

  function _esc(s) {
    return String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function _toast(msg, type = "info") {
    if (typeof global.showToast === "function") global.showToast(msg, type);
  }

  // ---------- 1. Sync Structure-Dependent Defaults (PAW, MAGMOM, LDAU, KPOINTS, ENCUT) ----------
  function syncStructureMetadataToConfig(resetKPath = false) {
    const S = global.VASPAN_STRUCT;
    const PAW = global.VASPAN_PAW_DATA;
    if (!S || !PAW || !STATE_VA.struct) return;
    const an = S.analyzeStructure(STATE_VA.struct);
    const cfg = STATE_VA.cfg;

    // Ensure every species in POSCAR has PAW variant, MAGMOM & LDAU entry
    an.order.forEach(el => {
      const info = PAW.getPawInfo(el);
      if (!cfg.speciesPaw[el] || !info.variants[cfg.speciesPaw[el]]) {
        cfg.speciesPaw[el] = info.rec;
      }
      if (cfg.speciesMagmom[el] === undefined) {
        cfg.speciesMagmom[el] = info.mag;
      }
      if (!cfg.speciesLdau[el]) {
        const isD = info.mag > 0 || ["Sc","Ti","V","Cr","Mn","Fe","Co","Ni","Cu","Y","Zr","Nb","Mo","Ru","Rh","Pd","Hf","Ta","W","Re","Os","Ir","Pt"].includes(el);
        const isF = ["La","Ce","Pr","Nd","Sm","Eu","Gd","Tb","Dy","Er","Yb","Lu","Th","U","Pu"].includes(el);
        cfg.speciesLdau[el] = { l: isF ? 3 : (isD ? 2 : -1), u: isD ? 3.0 : (isF ? 5.0 : 0.0), j: 0.0 };
      }
    });

    // Auto ENCUT = ceil(1.3 * max(ENMAX) / 10) * 10
    const maxEnmax = getMaxEnmax();
    if (cfg.encutAuto) {
      cfg.encut = Math.max(400, Math.ceil((maxEnmax * 1.3) / 10) * 10);
    }

    // Auto K-mesh from K-spacing if kMode === "kspacing"
    if (cfg.kMode === "kspacing") {
      const mesh = computeKMeshFromSpacing(an, cfg.kSpacing);
      cfg.kx = mesh[0]; cfg.ky = mesh[1]; cfg.kz = mesh[2];
    }

    if (resetKPath || !Array.isArray(cfg.kLineSegments) || !cfg.kLineSegments.length) {
      cfg.kLineSegments = S.getDefaultHighSymPath(an).segments;
    }

    // Update default binary name for SOC
    if (cfg.lsorbit || cfg.lnoncollinear) {
      cfg.vaspBin = "vasp_ncl";
    } else if (cfg.kMode !== "linemode" && cfg.kx === 1 && cfg.ky === 1 && cfg.kz === 1 && cfg.kShiftX === 0 && cfg.kShiftY === 0 && cfg.kShiftZ === 0) {
      cfg.vaspBin = "vasp_gam";
    } else if (cfg.vaspBin === "vasp_ncl" || cfg.vaspBin === "vasp_gam") {
      cfg.vaspBin = "vasp_std";
    }
  }

  function getMaxEnmax() {
    const S = global.VASPAN_STRUCT;
    const PAW = global.VASPAN_PAW_DATA;
    if (!S || !PAW || !STATE_VA.struct) return 400;
    const sp = S.getSpeciesSummary(STATE_VA.struct);
    let maxE = 250;
    sp.order.forEach(el => {
      const m = PAW.getPawVariantMeta(el, STATE_VA.cfg.speciesPaw[el]);
      if (m.enmax > maxE) maxE = m.enmax;
    });
    return maxE;
  }

  function getNeutralNelect() {
    const S = global.VASPAN_STRUCT;
    const PAW = global.VASPAN_PAW_DATA;
    if (!S || !PAW || !STATE_VA.struct) return 0;
    const sp = S.getSpeciesSummary(STATE_VA.struct);
    let total = 0;
    sp.order.forEach(el => {
      const m = PAW.getPawVariantMeta(el, STATE_VA.cfg.speciesPaw[el]);
      total += m.zval * (sp.counts[el] || 0);
    });
    return total;
  }

  function getComputedNelect(analysis) {
    const neutral = getNeutralNelect();
    const cfg = STATE_VA.cfg;
    if (!cfg.dopingEnable) return { neutral, deltaE: 0, nelect: neutral };
    let deltaE = 0;
    if (cfg.dopingMode === "delta_e") {
      deltaE = Number(cfg.dopingDeltaE) || 0;
    } else if (cfg.dopingMode === "areal_cm2") {
      // 1 A^2 = 1e-16 cm^2 => delta_e = n_2D * Area(A^2) * 1e-16
      deltaE = (Number(cfg.dopingDensity) || 0) * (analysis.areaXY || 1) * 1e-16;
    } else if (cfg.dopingMode === "vol_cm3") {
      // 1 A^3 = 1e-24 cm^3 => delta_e = n_3D * Vol(A^3) * 1e-24
      deltaE = (Number(cfg.dopingDensity) || 0) * (analysis.volume || 1) * 1e-24;
    }
    return { neutral, deltaE, nelect: Math.max(0.1, neutral + deltaE) };
  }

  function computeKMeshFromSpacing(analysis, spacingInvA) {
    const dk = Math.max(0.005, Number(spacingInvA) || 0.03);
    // Standard reciprocal length |b_i| = 2*pi/d_i; k-points N_i = ceil(|b_i| / (2*pi * dk))
    const denom = 2 * Math.PI * dk;
    const nx = Math.max(1, Math.ceil((analysis.recipLengths[0] || 1) / denom));
    const ny = Math.max(1, Math.ceil((analysis.recipLengths[1] || 1) / denom));
    const nz = analysis.is2DSlab ? 1 : Math.max(1, Math.ceil((analysis.recipLengths[2] || 1) / denom));
    return [nx, ny, nz];
  }

  // ---------- 2. Workflow Task Presets (11 Smart Templates) ----------
  function applyWorkflowPreset(presetId, silent = false) {
    const S = global.VASPAN_STRUCT;
    if (!S || !STATE_VA.struct) return;
    const an = S.analyzeStructure(STATE_VA.struct);
    const c = STATE_VA.cfg;
    STATE_VA.activePreset = presetId;

    // Reset task-specific flags cleanly before applying preset
    c.lhfcalc = false;
    c.lsorbit = false;
    c.lnoncollinear = false;
    c.efieldEnable = false;
    c.ldipol = an.is2DSlab;
    c.idipol = an.is2DSlab ? 3 : 0;
    c.dopingEnable = false;
    c.loptics = false;
    c.lcalcpol = false;
    c.icharg = 2;
    c.nbandsMult = 1.0;
    c.encutAuto = true;
    c.prec = "Accurate";
    c.algo = "Normal";
    c.lasph = true;
    c.addgrid = true;
    c.lreal = STATE_VA.struct.atoms.length >= 24 ? "Auto" : "False";

    switch (presetId) {
      case "relax_bulk":
        c.ibrion = 2; c.isif = 3; c.nsw = 120; c.ediffg = "-0.01"; c.ediff = "1E-6";
        c.ismear = 0; c.sigma = 0.05; c.kMode = "kspacing"; c.kSpacing = 0.03;
        c.lwave = false; c.lcharg = false;
        break;
      case "relax_2d":
        c.ibrion = 2; c.isif = 2; c.nsw = 120; c.ediffg = "-0.01"; c.ediff = "1E-6";
        c.ismear = 0; c.sigma = 0.05; c.kMode = "kspacing"; c.kSpacing = 0.03;
        c.ldipol = true; c.idipol = 3; c.lwave = false; c.lcharg = false;
        break;
      case "static_scf":
        c.ibrion = -1; c.isif = 2; c.nsw = 0; c.ediff = "1E-7";
        c.ismear = 0; c.sigma = 0.05; c.kMode = "kspacing"; c.kSpacing = 0.025;
        c.lwave = true; c.lcharg = true; c.lvhar = true;
        break;
      case "bands":
        c.ibrion = -1; c.nsw = 0; c.icharg = 11; c.ediff = "1E-6";
        c.ismear = 0; c.sigma = 0.05; c.lorbit = 11;
        c.kMode = "linemode"; c.kLineDensity = 30;
        c.kLineSegments = S.getDefaultHighSymPath(an).segments;
        c.lwave = false; c.lcharg = false;
        break;
      case "dos_pdos":
        c.ibrion = -1; c.nsw = 0; c.icharg = 11; c.ediff = "1E-6";
        c.ismear = -5; c.sigma = 0.05; c.lorbit = 11; c.nedos = 3001;
        c.kMode = "kspacing"; c.kSpacing = 0.018;
        c.lwave = false; c.lcharg = false;
        break;
      case "hse06":
        c.ibrion = -1; c.nsw = 0; c.lhfcalc = true; c.hfscreen = 0.2; c.aexx = 0.25;
        c.algo = "Damped"; c.ediff = "1E-6"; c.ismear = 0; c.sigma = 0.05;
        c.kMode = "kspacing"; c.kSpacing = 0.04; c.lwave = true; c.lcharg = true;
        break;
      case "soc_noncol":
        c.ibrion = -1; c.nsw = 0; c.lsorbit = true; c.lnoncollinear = true; c.ispin = 2;
        c.saxis = "0 0 1"; c.lorbit = 11; c.ediff = "1E-7"; c.ismear = 0; c.sigma = 0.05;
        c.kMode = "kspacing"; c.kSpacing = 0.025; c.lwave = true; c.lcharg = true;
        break;
      case "efield_2d":
        c.ibrion = -1; c.nsw = 0; c.efieldEnable = true; c.efield = 0.20;
        c.idipol = 3; c.ldipol = true; c.dipolAuto = true;
        c.ediff = "1E-6"; c.ismear = 0; c.sigma = 0.05;
        c.kMode = "kspacing"; c.kSpacing = 0.03; c.lvhar = true; c.lcharg = true;
        break;
      case "doping_nelect":
        c.ibrion = -1; c.nsw = 0; c.dopingEnable = true;
        c.dopingMode = an.is2DSlab ? "areal_cm2" : "delta_e";
        c.dopingDensity = 1.0e13; c.dopingDeltaE = 0.1;
        c.ediff = "1E-6"; c.ismear = 0; c.sigma = 0.05;
        c.kMode = "kspacing"; c.kSpacing = 0.025; c.lcharg = true;
        break;
      case "optics":
        c.ibrion = -1; c.nsw = 0; c.loptics = true; c.cshift = 0.1; c.nbandsMult = 3.0;
        c.nedos = 2001; c.ediff = "1E-7"; c.ismear = 0; c.sigma = 0.05;
        c.kMode = "kspacing"; c.kSpacing = 0.02; c.lwave = false; c.lcharg = false;
        break;
      case "aimd":
        c.ibrion = 0; c.isif = 2; c.nsw = 5000; c.potim = 1.0; c.mdalgo = 2; c.smass = 0;
        c.tebeg = 300; c.teend = 300; c.ediff = "1E-5"; c.prec = "Normal"; c.algo = "Fast";
        c.ismear = 0; c.sigma = 0.05; c.kMode = "gamma"; c.kx = 1; c.ky = 1; c.kz = 1;
        c.lwave = false; c.lcharg = false; c.ispin = 1;
        break;
      case "elastic_berry":
        c.ibrion = 6; c.isif = an.is2DSlab ? 2 : 3; c.nfree = 2; c.nsw = 1;
        c.lcalcpol = true; c.ediff = "1E-7"; c.ismear = 0; c.sigma = 0.05;
        c.kMode = "kspacing"; c.kSpacing = 0.025; c.lwave = false; c.lcharg = false;
        break;
    }

    syncStructureMetadataToConfig(presetId === "bands");
    regenerateAllFilesAndUi();
    if (!silent) {
      const pObj = WORKFLOW_PRESETS.find(p => p.id === presetId);
      _toast(`⚡ Applied VASP preset: ${pObj ? pObj.label : presetId}`, "success");
    }
  }

  // ---------- 3. Reactive 4-File Generators (INCAR, POSCAR, KPOINTS, POTCAR, submit.sh) ----------
  function buildMagmomString() {
    const S = global.VASPAN_STRUCT;
    const cfg = STATE_VA.cfg;
    if (cfg.magmomMode === "custom" && String(cfg.customMagmom || "").trim()) {
      return String(cfg.customMagmom).trim();
    }
    const sp = S.getSpeciesSummary(STATE_VA.struct);
    const isSoc = Boolean(cfg.lsorbit || cfg.lnoncollinear);
    const parts = [];
    sp.order.forEach(el => {
      const cnt = sp.counts[el] || 0;
      const m = Number(cfg.speciesMagmom[el] ?? 0);
      if (isSoc) {
        for (let i = 0; i < cnt; i++) parts.push(`0 0 ${m.toFixed(1)}`);
      } else {
        parts.push(`${cnt}*${m.toFixed(1)}`);
      }
    });
    return parts.join(" ");
  }

  function getMagmomPerAtomArray() {
    const S = global.VASPAN_STRUCT;
    const cfg = STATE_VA.cfg;
    if (!STATE_VA.struct || (cfg.ispin === 1 && !cfg.lsorbit && !cfg.lnoncollinear)) return null;
    const isSoc = Boolean(cfg.lsorbit || cfg.lnoncollinear);
    return STATE_VA.struct.atoms.map(a => {
      const m = Number(cfg.speciesMagmom[a.el] ?? 0);
      return isSoc ? [0, 0, m] : [0, 0, m];
    });
  }

  function generateIncar(analysis) {
    const c = STATE_VA.cfg;
    const L = [];
    const sysName = String(c.systemName || analysis.formula || "VaspAn_Job").replace(/\s+/g, "_");
    L.push(`# Generated by VaspAn Reactive 4-File Input Studio`);
    L.push(`SYSTEM = ${sysName}`);
    L.push(``);
    L.push(`# --- Electronic & Exchange-Correlation ---`);
    if (c.metagga && c.metagga !== "None") {
      L.push(`METAGGA = ${c.metagga}`);
    } else if (c.gga && c.gga !== "PE") {
      L.push(`GGA     = ${c.gga}`);
    } else {
      L.push(`GGA     = PE            # PBE exchange-correlation`);
    }
    if (c.lhfcalc) {
      L.push(`LHFCALC  = .TRUE.       # HSE06 screened hybrid functional`);
      L.push(`HFSCREEN = ${Number(c.hfscreen || 0.2).toFixed(2)}`);
      L.push(`AEXX     = ${Number(c.aexx || 0.25).toFixed(2)}`);
      L.push(`PRECFOCK = Fast`);
    }
    L.push(`ENCUT   = ${Math.round(Number(c.encut) || 520)}`);
    L.push(`PREC    = ${c.prec}`);
    L.push(`ALGO    = ${c.algo}`);
    L.push(`EDIFF   = ${c.ediff}`);
    L.push(`NELM    = ${Math.round(Number(c.nelm) || 120)}`);
    L.push(`ISMEAR  = ${Number(c.ismear)}`);
    if (Number(c.ismear) !== -5) L.push(`SIGMA   = ${Number(c.sigma).toFixed(3)}`);
    if (Number(c.icharg) !== 2) L.push(`ICHARG  = ${Number(c.icharg)}`);
    L.push(`LASPH   = ${c.lasph ? ".TRUE." : ".FALSE."}`);
    L.push(`LREAL   = ${c.lreal}`);
    if (c.addgrid) L.push(`ADDGRID = .TRUE.`);

    if (c.dopingEnable) {
      const nel = getComputedNelect(analysis);
      L.push(`NELECT  = ${nel.nelect.toFixed(4)}   # Neutral=${nel.neutral.toFixed(1)}, Delta_e=${nel.deltaE >= 0 ? "+" : ""}${nel.deltaE.toFixed(4)}`);
    }

    if (c.nbandsMult > 1.01) {
      const neutral = getNeutralNelect();
      const baseBands = Math.ceil(neutral * 0.65) + analysis.totalAtoms * 2;
      const nb = Math.ceil(baseBands * c.nbandsMult / 8) * 8;
      L.push(`NBANDS  = ${nb}`);
    }

    L.push(``);
    L.push(`# --- Magnetism, SOC & DFT+U ---`);
    if (c.lsorbit || c.lnoncollinear) {
      L.push(`LSORBIT       = ${c.lsorbit ? ".TRUE." : ".FALSE."}`);
      L.push(`LNONCOLLINEAR = .TRUE.`);
      L.push(`SAXIS         = ${c.saxis || "0 0 1"}`);
      L.push(`MAGMOM        = ${buildMagmomString()}`);
      L.push(`ISYM          = -1`);
    } else {
      L.push(`ISPIN   = ${Number(c.ispin)}`);
      if (Number(c.ispin) === 2) {
        L.push(`MAGMOM  = ${buildMagmomString()}`);
      }
    }
    L.push(`LORBIT  = ${Number(c.lorbit)}`);
    if (c.nedos && (STATE_VA.activePreset === "dos_pdos" || c.loptics || Number(c.nedos) !== 2001)) {
      L.push(`NEDOS   = ${Math.round(Number(c.nedos) || 2001)}`);
    }
    if (c.ldau) {
      const ls = analysis.order.map(el => (c.speciesLdau[el]?.l ?? -1)).join("  ");
      const us = analysis.order.map(el => Number(c.speciesLdau[el]?.u ?? 0).toFixed(2)).join("  ");
      const js = analysis.order.map(el => Number(c.speciesLdau[el]?.j ?? 0).toFixed(2)).join("  ");
      L.push(`LDAU      = .TRUE.`);
      L.push(`LDAUTYPE  = ${Number(c.ldautype || 2)}`);
      L.push(`LDAUL     = ${ls}   # Species: ${analysis.order.join(" ")}`);
      L.push(`LDAUU     = ${us}`);
      L.push(`LDAUJ     = ${js}`);
      L.push(`LMAXMIX   = ${analysis.order.some(el => (c.speciesLdau[el]?.l ?? -1) === 3) ? 6 : 4}`);
    }

    if (Number(c.ivdw) > 0) {
      L.push(``);
      L.push(`# --- van der Waals Dispersion ---`);
      if (Number(c.ivdw) === 86) {
        L.push(`LUSE_VDW = .TRUE.`);
        L.push(`AGGAC    = 0.0000`);
        L.push(`PARAM1   = 0.1234`);
        L.push(`PARAM2   = 1.0000`);
      } else {
        const vdwLbl = Number(c.ivdw) === 12 ? "DFT-D3(BJ)" : (Number(c.ivdw) === 11 ? "DFT-D3(zero)" : "DFT-D2");
        L.push(`IVDW    = ${Number(c.ivdw)}            # ${vdwLbl}`);
      }
    }

    if (c.efieldEnable || c.ldipol) {
      L.push(``);
      L.push(`# --- Electric Field & Dipole Correction ---`);
      if (c.efieldEnable) L.push(`EFIELD  = ${Number(c.efield).toFixed(4)}       # eV/Angstrom`);
      if (Number(c.idipol) > 0) L.push(`IDIPOL  = ${Number(c.idipol)}`);
      L.push(`LDIPOL  = ${c.ldipol ? ".TRUE." : ".FALSE."}`);
      const dip = c.dipolAuto
        ? analysis.comFrac.map(v => v.toFixed(4)).join(" ")
        : (c.dipolManual || "0.50 0.50 0.50");
      L.push(`DIPOL   = ${dip}   # Slab center of mass`);
    }

    if (c.loptics || c.lcalcpol) {
      L.push(``);
      L.push(`# --- Response: Optics / Berry Phase Polarization ---`);
      if (c.loptics) {
        L.push(`LOPTICS = .TRUE.`);
        L.push(`CSHIFT  = ${Number(c.cshift || 0.1).toFixed(3)}`);
      }
      if (c.lcalcpol) {
        L.push(`LCALCPOL = .TRUE.`);
      }
    }

    L.push(``);
    L.push(`# --- Ionic Relaxation / Molecular Dynamics ---`);
    L.push(`IBRION  = ${Number(c.ibrion)}`);
    L.push(`NSW     = ${Math.round(Number(c.nsw) || 0)}`);
    if (Number(c.ibrion) >= 1 && Number(c.ibrion) !== 0) {
      L.push(`ISIF    = ${Number(c.isif)}`);
      L.push(`EDIFFG  = ${c.ediffg}`);
    }
    if (Number(c.ibrion) === 6) {
      L.push(`NFREE   = ${Math.round(Number(c.nfree) || 2)}`);
    }
    if (Number(c.ibrion) === 0) {
      L.push(`ISIF    = ${Number(c.isif)}`);
      L.push(`POTIM   = ${Number(c.potim || 1.0).toFixed(2)}         # fs`);
      L.push(`MDALGO  = ${Number(c.mdalgo || 2)}`);
      L.push(`SMASS   = ${Number(c.smass ?? 0)}`);
      L.push(`TEBEG   = ${Number(c.tebeg || 300)}`);
      L.push(`TEEND   = ${Number(c.teend || 300)}`);
      L.push(`ISYM    = 0`);
    }

    L.push(``);
    L.push(`# --- Parallelization & Output Controls ---`);
    if (Number(c.ncore) > 0) L.push(`NCORE   = ${Math.round(Number(c.ncore))}`);
    if (Number(c.kpar) > 1) L.push(`KPAR    = ${Math.round(Number(c.kpar))}`);
    L.push(`LWAVE   = ${c.lwave ? ".TRUE." : ".FALSE."}`);
    L.push(`LCHARG  = ${c.lcharg ? ".TRUE." : ".FALSE."}`);
    if (c.lvhar) L.push(`LVHAR   = .TRUE.        # Electrostatic potential (LOCPOT)`);
    if (c.lvtot) L.push(`LVTOT   = .TRUE.`);
    if (c.lelf) L.push(`LELF    = .TRUE.`);
    if (c.laechg) L.push(`LAECHG  = .TRUE.        # Bader all-electron charge`);

    return L.join("\n") + "\n";
  }

  function generateKpoints(analysis) {
    const c = STATE_VA.cfg;
    if (c.kMode === "linemode") {
      const segs = (Array.isArray(c.kLineSegments) && c.kLineSegments.length)
        ? c.kLineSegments
        : global.VASPAN_STRUCT.getDefaultHighSymPath(analysis).segments;
      const lines = [
        `High-Symmetry Band Path (${analysis.crystalSystem})`,
        `  ${Math.max(5, Math.round(Number(c.kLineDensity) || 30))}`,
        `Line-mode`,
        `Reciprocal`
      ];
      segs.forEach((seg, idx) => {
        const f = seg.fromK.map(v => Number(v).toFixed(6).padStart(10)).join(" ");
        const t = seg.toK.map(v => Number(v).toFixed(6).padStart(10)).join(" ");
        lines.push(` ${f}   ! ${seg.from}`);
        lines.push(` ${t}   ! ${seg.to}`);
        if (idx + 1 < segs.length) lines.push(``);
      });
      return lines.join("\n") + "\n";
    }

    const useGamma = c.kMode === "gamma" || (c.kMode === "kspacing" && analysis.recommendGammaK);
    const mesh = c.kMode === "kspacing"
      ? computeKMeshFromSpacing(analysis, c.kSpacing)
      : [Math.max(1, Math.round(Number(c.kx) || 1)), Math.max(1, Math.round(Number(c.ky) || 1)), Math.max(1, Math.round(Number(c.kz) || 1))];
    const title = c.kMode === "kspacing"
      ? `Automatic mesh (k-spacing = ${Number(c.kSpacing).toFixed(3)} A^-1${analysis.is2DSlab ? ", 2D Nz=1" : ""})`
      : `Automatic k-point mesh (${useGamma ? "Gamma-centered" : "Monkhorst-Pack"})`;
    return [
      title,
      `0`,
      useGamma ? `Gamma` : `Monkhorst-Pack`,
      `  ${mesh[0]}  ${mesh[1]}  ${mesh[2]}`,
      `  ${Number(c.kShiftX || 0)}  ${Number(c.kShiftY || 0)}  ${Number(c.kShiftZ || 0)}`
    ].join("\n") + "\n";
  }

  function generatePotcarSpecAndScript(analysis) {
    const PAW = global.VASPAN_PAW_DATA;
    const c = STATE_VA.cfg;
    const famDir = c.pawFamily === "PAW_LDA" ? "potpaw_LDA" : "potpaw_PBE";
    const chosen = analysis.order.map(el => {
      const meta = PAW.getPawVariantMeta(el, c.speciesPaw[el]);
      const up = c.uploadedPotcars[el];
      return { el, ...meta, uploaded: Boolean(up), upTitel: up?.titel || "" };
    });

    const neutral = getNeutralNelect();
    const maxE = getMaxEnmax();
    const recEncut = Math.ceil((maxE * 1.3) / 10) * 10;

    // Check if ALL species have local uploaded POTCAR files -> real concatenated POTCAR!
    const allUploaded = chosen.length > 0 && chosen.every(ch => ch.uploaded && c.uploadedPotcars[ch.el]?.content);
    const paths = chosen.map(ch => `"$VASP_PP_PATH/${famDir}/${ch.variant}/POTCAR"`).join(" \\\n    ");
    const makeScript = [
      `#!/usr/bin/env bash`,
      `# Auto-generated by VaspAn — strictly matches POSCAR species order: ${analysis.order.join(" ")}`,
      `set -euo pipefail`,
      `: "\${VASP_PP_PATH:?Please export VASP_PP_PATH=/path/to/vasp/potentials first}"`,
      `cat \\`,
      `    ${paths} \\`,
      `    > POTCAR`,
      `echo "Built POTCAR (${chosen.map(ch => ch.variant).join(" + ")}) — Neutral NELECT = ${neutral}, max(ENMAX) = ${maxE.toFixed(1)} eV"`
    ].join("\n") + "\n";

    const specLines = [
      `# VaspAn License-Safe POTCAR Specification (${c.pawFamily})`,
      `# Species order strictly matches POSCAR: ${analysis.order.join("  ")}`,
      `# Neutral valence electrons (NELECT) = ${neutral.toFixed(1)} | max(ENMAX) = ${maxE.toFixed(1)} eV | Suggested ENCUT >= ${recEncut} eV`,
      ``,
      ...chosen.map((ch, i) => `${i + 1}. ${ch.el.padEnd(4)} -> ${ch.variant.padEnd(8)} (ZVAL=${String(ch.zval).padStart(2)}, ENMAX=${ch.enmax.toFixed(1)} eV${ch.uploaded ? `, Local POTCAR loaded: ${ch.upTitel}` : ""})`),
      ``,
      `# Run the bundled make_potcar.sh on your HPC cluster:`,
      `#   chmod +x make_potcar.sh && ./make_potcar.sh`,
      allUploaded ? `# All local POTCAR files loaded in-browser — .zip export includes the real concatenated POTCAR!` : `# Tip: Drop your licensed local POTCAR files in the POTCAR tab to concatenate a real POTCAR directly in-browser.`
    ];

    const realConcat = allUploaded
      ? chosen.map(ch => c.uploadedPotcars[ch.el].content.trimEnd()).join("\n") + "\n"
      : null;

    return { specText: specLines.join("\n") + "\n", makeScript, realConcat, allUploaded };
  }

  function generateSubmitScript() {
    const c = STATE_VA.cfg;
    const jn = String(c.jobName || c.systemName || "vasp_job").replace(/[^A-Za-z0-9_.-]/g, "_");
    const ntasks = Math.max(1, Math.round(Number(c.ntasks) || 32));
    const nodes = Math.max(1, Math.round(Number(c.nodes) || 1));
    if (c.scheduler === "pbs") {
      return [
        `#!/bin/bash`,
        `#PBS -N ${jn}`,
        `#PBS -q ${c.partition || "normal"}`,
        `#PBS -l nodes=${nodes}:ppn=${Math.ceil(ntasks / nodes)}`,
        `#PBS -l walltime=${c.walltime || "24:00:00"}`,
        `#PBS -j oe`,
        ``,
        `cd "$PBS_O_WORKDIR"`,
        `# Uncomment and adjust for your cluster module system:`,
        `# module load vasp/6.4.2`,
        `[ -f POTCAR ] || bash make_potcar.sh`,
        `mpirun -np ${ntasks} ${c.vaspBin || "vasp_std"} > vasp.out 2>&1`
      ].join("\n") + "\n";
    }
    return [
      `#!/bin/bash`,
      `#SBATCH --job-name=${jn}`,
      `#SBATCH --partition=${c.partition || "normal"}`,
      `#SBATCH --nodes=${nodes}`,
      `#SBATCH --ntasks=${ntasks}`,
      `#SBATCH --time=${c.walltime || "24:00:00"}`,
      `#SBATCH --output=vasp_%j.out`,
      `#SBATCH --error=vasp_%j.err`,
      ``,
      `# Uncomment and adjust for your HPC environment:`,
      `# module load vasp/6.4.2`,
      `export OMP_NUM_THREADS=1`,
      `[ -f POTCAR ] || bash make_potcar.sh`,
      `srun ${c.vaspBin || "vasp_std"}`
    ].join("\n") + "\n";
  }

  // ---------- 4. Real-Time Pre-Flight VASP Physics Linter (7+ Checks + 1-Click Auto-Fix) ----------
  function runPreflightLinter(analysis) {
    const c = STATE_VA.cfg;
    const issues = [];
    const totalK = c.kMode === "linemode"
      ? (c.kLineSegments?.length || 1) * (Number(c.kLineDensity) || 30)
      : (c.kMode === "kspacing" ? computeKMeshFromSpacing(analysis, c.kSpacing) : [c.kx, c.ky, c.kz]).reduce((a, b) => a * b, 1);

    // 1. ISIF = 3 on detected 2D vacuum slab
    if (analysis.is2DSlab && Number(c.ibrion) >= 1 && Number(c.isif) === 3) {
      issues.push({
        id: "isif3_2d",
        level: "error",
        title: "ISIF = 3 enabled on a 2D vacuum slab",
        detail: `Detected ${analysis.vacuumA.toFixed(1)} Å vacuum along c. Full cell relaxation (ISIF=3) will collapse the vacuum layer.`,
        fixLabel: "Fix → ISIF = 2",
        fix: () => { c.isif = 2; }
      });
    }

    // 2. ISMEAR = -5 with < 4 k-points or single Gamma point
    if (Number(c.ismear) === -5 && (totalK < 4 || c.kMode === "linemode")) {
      issues.push({
        id: "ismear5_lowk",
        level: "error",
        title: "ISMEAR = -5 incompatible with current KPOINTS",
        detail: c.kMode === "linemode"
          ? "Tetrahedron method (ISMEAR=-5) crashes with Line-mode band KPOINTS."
          : `Tetrahedron method requires >= 4 irreducible k-points (current mesh has ${totalK}). VASP will abort.`,
        fixLabel: "Fix → ISMEAR = 0",
        fix: () => { c.ismear = 0; c.sigma = 0.05; }
      });
    }

    // 3. MAGMOM length mismatch with POSCAR atom count (or 3N when SOC/Non-collinear)
    if (Number(c.ispin) === 2 || c.lsorbit || c.lnoncollinear) {
      const magStr = buildMagmomString();
      const tokens = magStr.trim().split(/\s+/).filter(Boolean);
      let expandedCount = 0;
      tokens.forEach(tok => {
        const m = tok.match(/^(\d+)\*(.+)$/);
        expandedCount += m ? parseInt(m[1], 10) : 1;
      });
      const expected = (c.lsorbit || c.lnoncollinear) ? analysis.totalAtoms * 3 : analysis.totalAtoms;
      if (expandedCount !== expected) {
        issues.push({
          id: "magmom_len",
          level: "error",
          title: `MAGMOM count mismatch (${expandedCount} vs. ${expected} expected)`,
          detail: (c.lsorbit || c.lnoncollinear)
            ? `SOC/Non-collinear mode requires 3 components per atom (3 × ${analysis.totalAtoms} = ${expected}).`
            : `Collinear ISPIN=2 requires ${expected} entries matching POSCAR atom count.`,
          fixLabel: "Auto-Sync MAGMOM",
          fix: () => { c.magmomMode = "species"; c.customMagmom = ""; }
        });
      }
    }

    // 4. LDAUL/U/J array length mismatch with POSCAR species count
    if (c.ldau) {
      const missingSp = analysis.order.filter(el => !c.speciesLdau[el]);
      if (missingSp.length > 0) {
        issues.push({
          id: "ldau_len",
          level: "error",
          title: `LDAUL/U/J missing species (${missingSp.join(", ")})`,
          detail: "DFT+U arrays must exactly match the species count in POSCAR.",
          fixLabel: "Sync DFT+U",
          fix: () => { syncStructureMetadataToConfig(false); }
        });
      }
    }

    // 5. EFIELD set without LDIPOL = .TRUE. and valid IDIPOL
    if (c.efieldEnable && (!c.ldipol || Number(c.idipol) < 1 || Number(c.idipol) > 3)) {
      issues.push({
        id: "efield_nodipol",
        level: "error",
        title: "EFIELD requires LDIPOL = .TRUE. and IDIPOL = 1–3",
        detail: "Applying a sawtooth electric field without dipole correction causes unphysical periodic potential jumps.",
        fixLabel: "Enable LDIPOL + IDIPOL=3",
        fix: () => { c.ldipol = true; c.idipol = 3; }
      });
    }

    // 6. LREAL = Auto on small unit cell (< 20 atoms)
    if (String(c.lreal).toLowerCase() === "auto" && analysis.totalAtoms < 20) {
      issues.push({
        id: "lreal_small",
        level: "warn",
        title: `LREAL = Auto on small cell (${analysis.totalAtoms} atoms < 20)`,
        detail: "Real-space projection introduces small force/energy noise on small cells; LREAL = .FALSE. is faster and exact.",
        fixLabel: "Fix → LREAL = False",
        fix: () => { c.lreal = "False"; }
      });
    }

    // 7. ENCUT below max(ENMAX)
    const maxEnmax = getMaxEnmax();
    if (Number(c.encut) < maxEnmax) {
      issues.push({
        id: "encut_low",
        level: "error",
        title: `ENCUT (${c.encut} eV) is below max(ENMAX) (${maxEnmax.toFixed(1)} eV)`,
        detail: `Recommended safe cutoff is >= 1.3 × max(ENMAX) ≈ ${Math.ceil(maxEnmax * 1.3 / 10) * 10} eV.`,
        fixLabel: `Fix → ${Math.ceil(maxEnmax * 1.3 / 10) * 10} eV`,
        fix: () => { c.encutAuto = true; c.encut = Math.ceil(maxEnmax * 1.3 / 10) * 10; }
      });
    } else if (Number(c.encut) < maxEnmax * 1.25) {
      issues.push({
        id: "encut_tight",
        level: "warn",
        title: `ENCUT (${c.encut} eV) is tight for Pulay stress`,
        detail: `Consider 1.3 × max(ENMAX) ≈ ${Math.ceil(maxEnmax * 1.3 / 10) * 10} eV for accurate stresses and forces.`,
        fixLabel: `Set ${Math.ceil(maxEnmax * 1.3 / 10) * 10} eV`,
        fix: () => { c.encutAuto = false; c.encut = Math.ceil(maxEnmax * 1.3 / 10) * 10; }
      });
    }

    // 8. 2D slab with kz > 1 in KPOINTS
    if (analysis.is2DSlab && c.kMode !== "linemode" && c.kMode !== "kspacing" && Number(c.kz) > 1) {
      issues.push({
        id: "slab_kz",
        level: "warn",
        title: `2D vacuum slab has Nz = ${c.kz} k-points along vacuum axis`,
        detail: "Sampling k-points along a vacuum direction wastes CPU time without physical dispersion.",
        fixLabel: "Fix → Nz = 1",
        fix: () => { c.kz = 1; }
      });
    }

    STATE_VA.lintIssues = issues;
    return issues;
  }

  // ---------- 5. Syntax Highlighter for Live VASP Code Preview ----------
  function renderHighlightedCodeHtml(fileKey, text) {
    const lines = String(text || "").split("\n");
    if (lines.length > 1 && lines[lines.length - 1] === "") lines.pop();
    return lines.map((line, i) => {
      let html = _esc(line);
      if (fileKey === "INCAR" || fileKey === "POTCAR" || fileKey === "submit.sh") {
        const hashIdx = html.indexOf("#");
        const bangIdx = fileKey === "INCAR" ? html.indexOf("!") : -1;
        const cIdx = (hashIdx >= 0 && bangIdx >= 0) ? Math.min(hashIdx, bangIdx) : Math.max(hashIdx, bangIdx);
        let codePart = cIdx >= 0 ? html.slice(0, cIdx) : html;
        const commPart = cIdx >= 0 ? `<span class="vaspan-tok-comment">${html.slice(cIdx)}</span>` : "";
        if (fileKey === "INCAR") {
          codePart = codePart.replace(/^(\s*[A-Z0-9_]+)(\s*=)/, `<span class="vaspan-tok-key">$1</span>$2`);
          codePart = codePart.replace(/(\.TRUE\.|\.FALSE\.)/g, `<span class="vaspan-tok-bool">$1</span>`);
          codePart = codePart.replace(/\b(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)\b/g, `<span class="vaspan-tok-num">$1</span>`);
        }
        html = codePart + commPart;
      } else if (fileKey === "POSCAR") {
        if (i === 5) html = `<span class="vaspan-tok-sym">${html}</span>`;
        else if (i >= 1) html = html.replace(/\b(-?\d+(?:\.\d+)?)\b/g, `<span class="vaspan-tok-num">$1</span>`);
        html = html.replace(/\b(T|F)\b/g, `<span class="vaspan-tok-bool">$1</span>`);
      } else if (fileKey === "KPOINTS") {
        const bIdx = html.indexOf("!");
        let codePart = bIdx >= 0 ? html.slice(0, bIdx) : html;
        const commPart = bIdx >= 0 ? `<span class="vaspan-tok-sym">${html.slice(bIdx)}</span>` : "";
        codePart = codePart.replace(/\b(-?\d+(?:\.\d+)?)\b/g, `<span class="vaspan-tok-num">$1</span>`);
        html = codePart + commPart;
      }
      return `<div class="vaspan-code-line"><span class="vaspan-ln">${i + 1}</span><span>${html || " "}</span></div>`;
    }).join("");
  }

  // ---------- 6. Structure Mutations + Bridge Actions ----------
  function pushUndoSnapshot() {
    if (!STATE_VA.struct) return;
    STATE_VA.undoStack.push(global.VASPAN_STRUCT.cloneStruct(STATE_VA.struct));
    if (STATE_VA.undoStack.length > 20) STATE_VA.undoStack.shift();
  }

  function loadDemoStructure(demoKey = "janus_mosse_2d") {
    const PAW = global.VASPAN_PAW_DATA;
    const S = global.VASPAN_STRUCT;
    if (!PAW || !S) return;
    const demo = PAW.DEMO_STRUCTURES[demoKey] || PAW.DEMO_STRUCTURES.janus_mosse_2d;
    const parsed = S.parsePoscar(demo.poscar, demo.name);
    STATE_VA.struct = parsed;
    STATE_VA.origStruct = S.cloneStruct(parsed);
    STATE_VA.undoStack = [];
    STATE_VA.selectedAtomIdx = -1;
    STATE_VA.cfg.systemName = demo.id.replace(/[^A-Za-z0-9_]/g, "_");
    STATE_VA.cfg.jobName = STATE_VA.cfg.systemName;
    STATE_VA.cfg.speciesPaw = {};
    STATE_VA.cfg.speciesMagmom = {};
    STATE_VA.cfg.speciesLdau = {};
    applyWorkflowPreset(demo.preset || "relax_2d", true);
    _toast(`⚡ Loaded VASP Demo: ${demo.name}`, "success");
  }

  function loadStructureFromText(text, filename = "Structure") {
    const S = global.VASPAN_STRUCT;
    try {
      const parsed = S.parseAnyStructure(text, filename);
      STATE_VA.struct = parsed;
      STATE_VA.origStruct = S.cloneStruct(parsed);
      STATE_VA.undoStack = [];
      STATE_VA.selectedAtomIdx = -1;
      const an = S.analyzeStructure(parsed);
      STATE_VA.cfg.systemName = (an.formula || filename).replace(/[^A-Za-z0-9_]/g, "_");
      STATE_VA.cfg.jobName = STATE_VA.cfg.systemName;
      STATE_VA.cfg.speciesPaw = {};
      STATE_VA.cfg.speciesMagmom = {};
      STATE_VA.cfg.speciesLdau = {};
      applyWorkflowPreset(an.is2DSlab ? "relax_2d" : "relax_bulk", true);
      _toast(`✅ Imported ${filename} (${an.formula}, ${an.totalAtoms} atoms, ${an.crystalSystem})`, "success");
    } catch (err) {
      _toast(`Could not parse structure "${filename}": ${err.message}`, "error");
    }
  }

  function handleStructureFileDrop(files) {
    if (!files || !files.length) return;
    const file = files[0];
    const reader = new FileReader();
    reader.onload = () => loadStructureFromText(String(reader.result || ""), file.name);
    reader.readAsText(file);
  }

  function handlePotcarFilesDrop(files) {
    if (!files || !files.length) return;
    Array.from(files).forEach(file => {
      const reader = new FileReader();
      reader.onload = () => {
        const txt = String(reader.result || "");
        const m = txt.match(/TITEL\s*=\s*([^\r\n]+)/i);
        if (!m) {
          _toast(`"${file.name}" does not look like a VASP POTCAR (missing TITEL header).`, "warn");
          return;
        }
        const titel = m[1].trim();
        // Extract element token from e.g. "PAW_PBE Mo_pv 04Feb2005"
        const parts = titel.split(/\s+/);
        const potName = parts[1] || parts[0] || "";
        const sym = global.VASPAN_STRUCT.cleanElementSymbol(potName.split("_")[0]);
        STATE_VA.cfg.uploadedPotcars[sym] = { filename: file.name, titel, content: txt };
        regenerateAllFilesAndUi();
        _toast(`✅ Loaded local POTCAR for ${sym}: ${titel}`, "success");
      };
      reader.readAsText(file);
    });
  }

  function importFromCrystalLibrary(structIdx) {
    const list = Array.isArray(global.STATE?.structures) ? global.STATE.structures : [];
    const s = list[Number(structIdx)];
    if (!s) {
      _toast("Select a crystal structure from the Library dropdown first.", "warn");
      return;
    }
    const raw = s.cif_content || s.poscar_content || s.content || "";
    if (!raw.trim()) {
      _toast(`"${s.formula || s.name || "Structure"}" has no embedded CIF/POSCAR coordinates.`, "warn");
      return;
    }
    loadStructureFromText(raw, `${s.formula || s.name || "Library"}.cif`);
  }

  function sendStructureToXrd() {
    if (!STATE_VA.struct) return;
    const cif = global.VASPAN_STRUCT.exportCif(STATE_VA.struct);
    const sp = global.VASPAN_STRUCT.getSpeciesSummary(STATE_VA.struct);
    if (typeof global.switchTab === "function") global.switchTab("xrd");
    setTimeout(() => {
      if (typeof global.importXrdFromCifText === "function") {
        global.importXrdFromCifText(cif, `${sp.formula}_VaspAn.cif`);
        _toast(`📡 Sent ${sp.formula} from VaspAn to Powder XRD Simulator!`, "success");
      }
    }, 120);
  }

  function saveStructureToLibrary() {
    if (!STATE_VA.struct) return;
    if (global.AccessControl && !global.AccessControl.canAccessModule("structures")) {
      _toast("Crystal Structures Library access is required to save.", "warn");
      return;
    }
    const S = global.VASPAN_STRUCT;
    const an = S.analyzeStructure(STATE_VA.struct);
    const cif = S.exportCif(STATE_VA.struct);
    const poscar = S.exportPoscar(STATE_VA.struct);
    if (!global.STATE) return;
    if (!Array.isArray(global.STATE.structures)) global.STATE.structures = [];
    const nextId = Date.now();
    const rec = {
      id: nextId,
      structural_id: `VASP-${String(nextId).slice(-5)}`,
      formula: an.formula,
      name: STATE_VA.struct.comment || `${an.formula} (VaspAn)`,
      space_group: an.crystalSystem,
      crystal_system: an.crystalSystem,
      a: Number(an.a.toFixed(4)),
      b: Number(an.b.toFixed(4)),
      c: Number(an.c.toFixed(4)),
      alpha: Number(an.alpha.toFixed(2)),
      beta: Number(an.beta.toFixed(2)),
      gamma: Number(an.gamma.toFixed(2)),
      volume: Number(an.volume.toFixed(3)),
      functional: STATE_VA.cfg.gga || "PBE",
      dft_code: "VASP",
      project_folder: "VaspAn Engineered",
      cif_content: cif,
      poscar_content: poscar,
      notes: `Engineered in VaspAn (${an.totalAtoms} atoms${an.is2DSlab ? `, 2D vacuum ${an.vacuumA.toFixed(1)} Å` : ""}).`,
      visibility: "Private",
      created_at: new Date().toISOString()
    };
    global.STATE.structures.unshift(rec);
    if (typeof global.saveStaticDb === "function") global.saveStaticDb();
    if (typeof global.renderStructuresList === "function") global.renderStructuresList();
    _toast(`💎 Saved "${rec.name}" (${an.formula}) to Crystal Structures Library!`, "success");
  }

  // ---------- 7. Export Individual File & Full .zip Bundle (JSZip) ----------
  function copyActiveVaspFile() {
    const txt = STATE_VA.filesCache[STATE_VA.activeFileTab] || "";
    if (!txt) return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(txt).then(() => _toast(`📋 Copied ${STATE_VA.activeFileTab} to clipboard!`, "success"));
    } else {
      const ta = document.createElement("textarea");
      ta.value = txt; document.body.appendChild(ta); ta.select();
      document.execCommand("copy"); ta.remove();
      _toast(`📋 Copied ${STATE_VA.activeFileTab} to clipboard!`, "success");
    }
  }

  function downloadActiveVaspFile() {
    const key = STATE_VA.activeFileTab;
    const txt = STATE_VA.filesCache[key] || "";
    const dlName = key === "POTCAR" ? (STATE_VA._realPotcarConcat ? "POTCAR" : "POTCAR.spec") : (key === "submit.sh" ? `submit_${STATE_VA.cfg.scheduler}.sh` : key);
    const blob = new Blob([txt], { type: "text/plain;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = dlName;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1500);
    _toast(`⬇️ Downloaded ${dlName}`, "success");
  }

  async function downloadVaspZipPack() {
    if (typeof global.JSZip === "undefined") {
      _toast("JSZip library is still loading — please try again in a second.", "warn");
      return;
    }
    const zip = new global.JSZip();
    const folderName = String(STATE_VA.cfg.systemName || "VaspAn_Input_Pack").replace(/[^A-Za-z0-9_.-]/g, "_");
    const dir = zip.folder(folderName);
    dir.file("INCAR", STATE_VA.filesCache.INCAR);
    dir.file("POSCAR", STATE_VA.filesCache.POSCAR);
    dir.file("KPOINTS", STATE_VA.filesCache.KPOINTS);
    dir.file("make_potcar.sh", STATE_VA.filesCache["make_potcar.sh"]);
    if (STATE_VA._realPotcarConcat) {
      dir.file("POTCAR", STATE_VA._realPotcarConcat);
    } else {
      dir.file("POTCAR.spec", STATE_VA.filesCache.POTCAR);
    }
    dir.file(`submit_${STATE_VA.cfg.scheduler || "slurm"}.sh`, STATE_VA.filesCache["submit.sh"]);

    const blob = await zip.generateAsync({ type: "blob" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${folderName}_VASP_pack.zip`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    _toast(`📦 Downloaded ${folderName}_VASP_pack.zip (${STATE_VA._realPotcarConcat ? "with concatenated POTCAR" : "with POTCAR.spec + make_potcar.sh"})`, "success");
  }

  // ---------- 8. Reactive Regeneration & Full UI Rendering ----------
  function regenerateAllFiles() {
    const S = global.VASPAN_STRUCT;
    if (!S || !STATE_VA.struct) return null;
    const analysis = S.analyzeStructure(STATE_VA.struct);
    STATE_VA.filesCache.POSCAR = S.exportPoscar(STATE_VA.struct);
    STATE_VA.filesCache.INCAR = generateIncar(analysis);
    STATE_VA.filesCache.KPOINTS = generateKpoints(analysis);
    const pot = generatePotcarSpecAndScript(analysis);
    STATE_VA.filesCache.POTCAR = pot.realConcat || pot.specText;
    STATE_VA._realPotcarConcat = pot.realConcat;
    STATE_VA.filesCache["make_potcar.sh"] = pot.makeScript;
    STATE_VA.filesCache["submit.sh"] = generateSubmitScript();
    runPreflightLinter(analysis);
    return analysis;
  }

  function regenerateAllFilesAndUi() {
    const an = regenerateAllFiles();
    if (!an) return;
    renderVaspAnDynamicSections(an);
    if (STATE_VA.viewer) {
      STATE_VA.viewer.setStructure(STATE_VA.struct, getMagmomPerAtomArray());
    }
  }

  function renderVaspAnRoot() {
    const root = document.getElementById("vaspan-app-root");
    if (!root) return;
    if (!STATE_VA.struct) {
      loadDemoStructure("janus_mosse_2d");
      return;
    }
    const S = global.VASPAN_STRUCT;
    const PAW = global.VASPAN_PAW_DATA;
    const an = regenerateAllFiles();
    const libList = Array.isArray(global.STATE?.structures) ? global.STATE.structures : [];

    root.innerHTML = `
      <div class="vaspan-shell">
        <!-- Top Header & Bridge Actions -->
        <div class="vaspan-hero-bar">
          <div class="vaspan-hero-brand">
            <div class="vaspan-hero-title-row">
              <h2 class="vaspan-hero-title">⚡ VaspAn — VASP DFT Input &amp; Analysis Suite</h2>
              <span class="vaspan-phase-pill">Phase 1 · 3D Structure &amp; Reactive 4-File Studio</span>
            </div>
            <div class="vaspan-hero-sub">
              100% client-side VASP workbench: interactive 3D structure engineer, live INCAR / POSCAR / KPOINTS / POTCAR synthesis &amp; pre-flight physics linter.
            </div>
          </div>
          <div class="vaspan-hero-actions">
            <button type="button" class="btn btn-outline btn-sm" onclick="VaspAn.toggleSidebar()">
              ${STATE_VA.sidebarOpen ? "◧ Hide Project Bar" : "◧ Show Project Bar"}
            </button>
            <button type="button" class="btn btn-outline btn-sm" onclick="VaspAn.loadDemo('janus_mosse_2d')">
              ✨ Load VASP Demo Project
            </button>
            <button type="button" class="btn btn-outline btn-sm" onclick="VaspAn.sendToXrd()">
              📡 Send Structure to XRD
            </button>
            <button type="button" class="btn btn-outline btn-sm" onclick="VaspAn.saveToLibrary()">
              💎 Save to Library
            </button>
            <button type="button" class="btn btn-primary btn-sm" onclick="VaspAn.downloadZip()">
              📦 Download VASP Input Pack (.zip)
            </button>
          </div>
        </div>

        <!-- 8-Tab VaspAn Architecture Bar -->
        <div class="vaspan-subtabs-bar" role="tablist" aria-label="VaspAn Workspace Tabs">
          ${VASPAN_TABS.map(t => `
            <button type="button" class="vaspan-subtab-btn ${STATE_VA.activeSubTab === t.id ? "active" : ""}"
              role="tab" aria-selected="${STATE_VA.activeSubTab === t.id ? "true" : "false"}"
              onclick="VaspAn.setSubTab('${t.id}')">
              <span>${t.icon} ${t.label}</span>
              ${t.phase !== "Phase 1" ? `<span class="vaspan-subtab-tag">${t.phase}</span>` : ""}
            </button>
          `).join("")}
        </div>

        <!-- Main Body: Collapsible Project Sidebar + Active Tab Stage -->
        <div class="vaspan-body-grid ${STATE_VA.sidebarOpen ? "" : "sidebar-collapsed"}" id="vaspan-body-grid">
          <aside class="vaspan-project-sidebar">
            <div class="vaspan-sb-section">
              <div class="vaspan-sb-heading">
                <span>📂 Structure Import</span>
                <span style="font-size:10.5px; color:var(--text-muted);">${an.formula}</span>
              </div>
              <div class="vaspan-dropzone" id="vaspan-struct-drop"
                onclick="document.getElementById('vaspan-struct-file-inp').click()"
                ondragover="event.preventDefault(); this.classList.add('dragover')"
                ondragleave="this.classList.remove('dragover')"
                ondrop="event.preventDefault(); this.classList.remove('dragover'); VaspAn.handleStructureFiles(event.dataTransfer.files)">
                <div class="vaspan-drop-title">Drop POSCAR / CONTCAR / CIF</div>
                <div class="vaspan-drop-sub">POSCAR, CONTCAR, .cif, .xsd, .cell, .xyz</div>
              </div>
              <input type="file" id="vaspan-struct-file-inp" style="display:none;"
                onchange="VaspAn.handleStructureFiles(this.files); this.value='';" />
            </div>

            <div class="vaspan-sb-section">
              <div class="vaspan-sb-heading"><span>💎 From Crystal Library</span></div>
              <div style="display:flex; gap:6px;">
                <select id="vaspan-lib-select" class="form-input" style="flex:1; min-width:0; font-size:12px; padding:5px 7px;">
                  <option value="">Select library crystal (${libList.length})...</option>
                  ${libList.map((st, idx) => `<option value="${idx}">${_esc(st.formula || st.name || "Crystal")} ${st.space_group ? `(${_esc(st.space_group)})` : ""}</option>`).join("")}
                </select>
                <button type="button" class="btn btn-outline btn-sm" onclick="VaspAn.importFromLibrary(document.getElementById('vaspan-lib-select').value)">Load</button>
              </div>
            </div>

            <div class="vaspan-sb-section">
              <div class="vaspan-sb-heading"><span>🧪 Built-In VASP Demo Projects</span></div>
              <div style="display:flex; flex-direction:column; gap:5px;">
                ${Object.values(PAW.DEMO_STRUCTURES).map(d => `
                  <button type="button" class="btn btn-outline btn-sm" style="justify-content:flex-start; text-align:left; font-size:11.5px; padding:6px 8px;"
                    onclick="VaspAn.loadDemo('${d.id}')" title="${_esc(d.description)}">
                    ${_esc(d.name)}
                  </button>
                `).join("")}
              </div>
            </div>

            <div class="vaspan-sb-section">
              <div class="vaspan-sb-heading"><span>📌 Active Cell Summary</span></div>
              <div style="font-size:11.6px; color:var(--text-secondary); line-height:1.55;" id="vaspan-sb-summary"></div>
            </div>
          </aside>

          <div class="vaspan-stage" id="vaspan-stage">
            ${STATE_VA.activeSubTab === "input_studio" ? renderInputStudioTabSkeletonHtml(an) : renderUpcomingPhaseCardHtml(STATE_VA.activeSubTab)}
          </div>
        </div>
      </div>
    `;

    if (STATE_VA.activeSubTab === "input_studio") {
      const canvas = document.getElementById("vaspan-3d-canvas");
      STATE_VA.viewer = new global.VaspAnCrystalViewer3D(canvas, (idx) => {
        STATE_VA.selectedAtomIdx = idx;
        renderAtomInspectorPanel();
      });
      renderVaspAnDynamicSections(an);
      STATE_VA.viewer.setStructure(STATE_VA.struct, getMagmomPerAtomArray());
    } else {
      renderSidebarSummary(an);
    }
  }

  function renderUpcomingPhaseCardHtml(tabId) {
    const meta = VASPAN_TABS.find(t => t.id === tabId) || { icon: "⚡", label: tabId, phase: "Phase 2" };
    return `
      <div class="vaspan-roadmap-card">
        <div style="font-size:32px; margin-bottom:8px;">${meta.icon}</div>
        <h3 style="margin:0 0 6px; font-family:var(--font-display); color:var(--text-main);">${_esc(meta.label)}</h3>
        <div style="font-size:13px; color:var(--text-secondary); max-width:560px; margin:0 auto 14px; line-height:1.55;">
          Scheduled for <strong>${_esc(meta.phase)}</strong> of the VaspAn rollout (Web Worker VASP output parsers &amp; publication-grade plotting studio).
          Please verify Phase 1 (Computation menu hierarchy, 3D Structure Engineer, Reactive 4-File Input Studio, PAW table &amp; Pre-Flight Linter) before proceeding.
        </div>
        <button type="button" class="btn btn-primary btn-sm" onclick="VaspAn.setSubTab('input_studio')">
          ← Return to Structure &amp; 4-File Input Studio
        </button>
      </div>
    `;
  }

  function renderInputStudioTabSkeletonHtml(an) {
    return `
      <!-- PART 1: Interactive 3D Crystal Viewer + Structure Engineering Workbench -->
      <div class="vaspan-struct-grid">
        <div class="vaspan-panel-card">
          <div class="vaspan-panel-head">
            <h3 class="vaspan-panel-title">💎 Interactive 3D Crystal Structure Viewer</h3>
            <div style="display:flex; gap:5px; flex-wrap:wrap;">
              <button type="button" class="btn btn-outline btn-xs" onclick="VaspAn.undoStruct()" title="Undo last structure edit">↩ Undo</button>
              <button type="button" class="btn btn-outline btn-xs" onclick="VaspAn.resetStruct()" title="Reset structure to original import">↺ Reset</button>
            </div>
          </div>

          <div class="vaspan-viewer-toolbar">
            <div class="vaspan-btn-group" id="vaspan-v3d-modes">
              <button type="button" class="vaspan-seg-btn active" onclick="VaspAn.setViewerMode('ball_stick', this)">Ball &amp; Stick</button>
              <button type="button" class="vaspan-seg-btn" onclick="VaspAn.setViewerMode('polyhedral', this)">Polyhedral</button>
              <button type="button" class="vaspan-seg-btn" onclick="VaspAn.setViewerMode('space_fill', this)">Space-Fill</button>
            </div>
            <div class="vaspan-btn-group">
              <button type="button" class="vaspan-seg-btn" onclick="VaspAn.setCamera('a')">a</button>
              <button type="button" class="vaspan-seg-btn" onclick="VaspAn.setCamera('b')">b</button>
              <button type="button" class="vaspan-seg-btn" onclick="VaspAn.setCamera('c')">c</button>
              <button type="button" class="vaspan-seg-btn active" onclick="VaspAn.setCamera('iso')">Iso</button>
            </div>
            <div class="vaspan-btn-group">
              <button type="button" class="vaspan-seg-btn active" id="vaspan-proj-ortho" onclick="VaspAn.setProjection('ortho')">Ortho</button>
              <button type="button" class="vaspan-seg-btn" id="vaspan-proj-persp" onclick="VaspAn.setProjection('persp')">Persp</button>
              <button type="button" class="vaspan-seg-btn" id="vaspan-tile-btn" onclick="VaspAn.toggleTile()">2×2 Tile</button>
              <button type="button" class="vaspan-seg-btn active" id="vaspan-mag-btn" onclick="VaspAn.toggleMagArrows()">Spins</button>
            </div>
          </div>

          <div class="vaspan-canvas-wrap">
            <canvas id="vaspan-3d-canvas"></canvas>
            <div class="vaspan-canvas-hint">Drag: Orbit · Shift+Drag: Pan · Scroll: Zoom · Click Atom: Inspect</div>
          </div>

          <div class="vaspan-kpi-strip" id="vaspan-struct-kpis"></div>
          <div id="vaspan-atom-inspector-host"></div>
        </div>

        <!-- Visual Structure Engineering Tools -->
        <div class="vaspan-panel-card">
          <div class="vaspan-panel-head">
            <h3 class="vaspan-panel-title">🛠️ Visual Structure Engineer (Live POSCAR Sync)</h3>
          </div>
          <div class="vaspan-eng-tabs" id="vaspan-eng-tabs"></div>
          <div id="vaspan-eng-body"></div>
        </div>
      </div>

      <!-- PART 2: Reactive 4-File VASP Input Studio -->
      <div class="vaspan-input-split">
        <!-- Left Pane: Workflow Presets & Categorized Scientific Controls -->
        <div class="vaspan-panel-card">
          <div class="vaspan-panel-head">
            <h3 class="vaspan-panel-title">🎛️ Reactive VASP Input Settings</h3>
            <span style="font-size:11.2px; color:var(--text-muted);">Live-syncs INCAR, POSCAR, KPOINTS &amp; POTCAR</span>
          </div>

          <div style="font-size:11.4px; font-weight:700; color:var(--text-secondary); margin-bottom:6px;">Workflow task presets (1-click smart templates):</div>
          <div class="vaspan-preset-grid" id="vaspan-preset-grid"></div>

          <div class="vaspan-cat-tabs" id="vaspan-cat-tabs"></div>
          <div id="vaspan-cfg-body"></div>
        </div>

        <!-- Right Pane: Pre-Flight Linter + Live Tabbed Syntax-Highlighted Code Preview -->
        <div class="vaspan-panel-card">
          <div class="vaspan-panel-head">
            <h3 class="vaspan-panel-title">📄 Live 4-File VASP Preview &amp; Pre-Flight Linter</h3>
            <button type="button" class="btn btn-primary btn-xs" onclick="VaspAn.downloadZip()">📦 Download .zip</button>
          </div>

          <div id="vaspan-linter-host"></div>

          <div class="vaspan-code-shell">
            <div class="vaspan-code-tabs">
              <div class="vaspan-file-tabs" id="vaspan-file-tabs"></div>
              <div style="display:flex; gap:5px;">
                <button type="button" class="btn btn-outline btn-xs" style="background:#382d25; color:#f5efe6; border-color:#57463a;" onclick="VaspAn.copyActiveFile()">📋 Copy</button>
                <button type="button" class="btn btn-outline btn-xs" style="background:#382d25; color:#f5efe6; border-color:#57463a;" onclick="VaspAn.downloadActiveFile()">⬇️ Save File</button>
              </div>
            </div>
            <div class="vaspan-code-viewport" id="vaspan-code-viewport"></div>
          </div>
        </div>
      </div>
    `;
  }

  function renderVaspAnDynamicSections(an) {
    renderSidebarSummary(an);
    renderStructKpis(an);
    renderAtomInspectorPanel();
    renderStructureEngineerPanel(an);
    renderWorkflowPresetsBar();
    renderConfigTabsAndBody(an);
    renderLinterPanel();
    renderCodePreviewPanel();
  }

  function renderSidebarSummary(an) {
    const el = document.getElementById("vaspan-sb-summary");
    if (!el) return;
    const neutral = getNeutralNelect();
    const maxE = getMaxEnmax();
    el.innerHTML = `
      <div><strong>Formula:</strong> ${_esc(an.formula)} (${an.totalAtoms} atoms)</div>
      <div><strong>Species order:</strong> ${_esc(an.order.join(" · "))}</div>
      <div><strong>Crystal system:</strong> ${_esc(an.crystalSystem)}</div>
      <div><strong>Lattice:</strong> a=${an.a.toFixed(3)}, b=${an.b.toFixed(3)}, c=${an.c.toFixed(3)} Å</div>
      <div><strong>Angles:</strong> ${an.alpha.toFixed(1)}°, ${an.beta.toFixed(1)}°, ${an.gamma.toFixed(1)}°</div>
      <div><strong>Geometry:</strong> ${an.is2DSlab ? `<span style="color:#0f766e; font-weight:700;">2D Slab (${an.vacuumA.toFixed(1)} Å vac)</span>` : `3D Bulk (V = ${an.volume.toFixed(1)} Å³)`}</div>
      <div><strong>PAW NELECT / ENMAX:</strong> ${neutral.toFixed(0)} e⁻ / ${maxE.toFixed(1)} eV</div>
    `;
  }

  function renderStructKpis(an) {
    const el = document.getElementById("vaspan-struct-kpis");
    if (!el) return;
    el.innerHTML = `
      <div class="vaspan-kpi-box">
        <div class="vaspan-kpi-lbl">Formula &amp; Atoms</div>
        <div class="vaspan-kpi-val">${_esc(an.formula)} (${an.totalAtoms})</div>
      </div>
      <div class="vaspan-kpi-box">
        <div class="vaspan-kpi-lbl">Crystal System</div>
        <div class="vaspan-kpi-val">${_esc(an.crystalSystem)}</div>
      </div>
      <div class="vaspan-kpi-box">
        <div class="vaspan-kpi-lbl">Lattice (a / b / c Å)</div>
        <div class="vaspan-kpi-val">${an.a.toFixed(2)} / ${an.b.toFixed(2)} / ${an.c.toFixed(2)}</div>
      </div>
      <div class="vaspan-kpi-box">
        <div class="vaspan-kpi-lbl">${an.is2DSlab ? "2D Vacuum / Area" : "Cell Volume"}</div>
        <div class="vaspan-kpi-val">${an.is2DSlab ? `${an.vacuumA.toFixed(1)} Å · ${an.areaXY.toFixed(1)} Å²` : `${an.volume.toFixed(2)} Å³`}</div>
      </div>
    `;
  }

  function renderAtomInspectorPanel() {
    const host = document.getElementById("vaspan-atom-inspector-host");
    if (!host || !STATE_VA.struct) return;
    const idx = STATE_VA.selectedAtomIdx;
    if (idx < 0 || idx >= STATE_VA.struct.atoms.length) {
      host.innerHTML = `<div style="margin-top:8px; font-size:11.5px; color:var(--text-muted);">💡 Click any atom in the 3D crystal above to inspect fractional/Cartesian coordinates, bond lengths, bond angles, selective dynamics, or create vacancies/substitutions.</div>`;
      return;
    }
    const S = global.VASPAN_STRUCT;
    const at = STATE_VA.struct.atoms[idx];
    const cart = S.fracToCart(STATE_VA.struct.lattice, at.frac);
    const nb = S.computeAtomNeighbors(STATE_VA.struct, idx);
    const sdStr = (at.sd || [true, true, true]).map(b => b ? "T" : "F").join(" ");
    const isFrozen = STATE_VA.struct.selectiveDynamics && (!at.sd[0] || !at.sd[1] || !at.sd[2]);

    host.innerHTML = `
      <div class="vaspan-atom-insp">
        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:6px;">
          <strong>🎯 Selected Atom #${idx + 1}: ${_esc(at.el)} ${STATE_VA.struct.selectiveDynamics ? `(${sdStr})` : ""}</strong>
          <div style="display:flex; gap:5px; flex-wrap:wrap;">
            <button type="button" class="btn btn-outline btn-xs" onclick="VaspAn.toggleSelectedAtomFreeze()">${isFrozen ? "🔓 Unfreeze (T T T)" : "❄️ Freeze (F F F)"}</button>
            <button type="button" class="btn btn-outline btn-xs" onclick="VaspAn.promptSubstituteAtom(${idx})">🔁 Substitute</button>
            <button type="button" class="btn btn-outline btn-xs" style="color:#dc2626; border-color:#fca5a5;" onclick="VaspAn.deleteAtom(${idx})">🗑️ Vacancy</button>
          </div>
        </div>
        <div style="font-size:11.4px; color:var(--text-secondary); display:grid; grid-template-columns:1fr 1fr; gap:4px;">
          <div><strong>Direct:</strong> (${at.frac.map(v => v.toFixed(4)).join(", ")})</div>
          <div><strong>Cartesian (Å):</strong> (${cart.map(v => v.toFixed(3)).join(", ")})</div>
        </div>
        ${nb.bonds.length ? `
          <div style="margin-top:6px; font-size:11.3px; color:var(--text-main);">
            <strong>Nearest bonds:</strong> ${nb.bonds.slice(0, 5).map(b => `${_esc(at.el)}–${_esc(b.el)}${b.toIdx + 1}: ${b.dist.toFixed(3)} Å`).join(" · ")}
          </div>
        ` : ""}
        ${nb.angles.length ? `
          <div style="margin-top:3px; font-size:11.1px; color:var(--text-muted);">
            <strong>Bond angles:</strong> ${nb.angles.slice(0, 3).map(a => `${_esc(a.label)} = ${a.deg.toFixed(1)}°`).join(" · ")}
          </div>
        ` : ""}
      </div>
    `;
  }

  function renderStructureEngineerPanel(an) {
    const tabsEl = document.getElementById("vaspan-eng-tabs");
    const bodyEl = document.getElementById("vaspan-eng-body");
    if (!tabsEl || !bodyEl) return;
    const tabs = [
      { id: "supercell", lbl: "Supercell" },
      { id: "slab", lbl: "2D Slab & Vacuum" },
      { id: "strain", lbl: "Strain" },
      { id: "defect", lbl: "Defects & Adatom" },
      { id: "sd", lbl: "Selective Dynamics" }
    ];
    tabsEl.innerHTML = tabs.map(t => `
      <button type="button" class="vaspan-eng-tab ${STATE_VA.activeEngTab === t.id ? "active" : ""}"
        onclick="VaspAn.setEngTab('${t.id}')">${t.lbl}</button>
    `).join("");

    const cur = STATE_VA.activeEngTab;
    if (cur === "supercell") {
      bodyEl.innerHTML = `
        <div style="font-size:11.8px; color:var(--text-secondary); margin-bottom:8px;">
          Expand the current cell ($n_a \\times n_b \\times n_c$) and automatically rescale lattice vectors, coordinates, MAGMOM &amp; NELECT.
        </div>
        <div class="vaspan-field-grid-3">
          <div class="vaspan-field"><label>n_a</label><input type="number" id="va-sc-a" min="1" max="6" value="2" /></div>
          <div class="vaspan-field"><label>n_b</label><input type="number" id="va-sc-b" min="1" max="6" value="2" /></div>
          <div class="vaspan-field"><label>n_c</label><input type="number" id="va-sc-c" min="1" max="6" value="1" /></div>
        </div>
        <div style="margin-top:10px; display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
          <button type="button" class="btn btn-primary btn-sm" onclick="VaspAn.applySupercell()">Expand Supercell</button>
          <span style="font-size:11.4px; color:var(--text-muted);">Current: a=${an.a.toFixed(3)} Å, b=${an.b.toFixed(3)} Å, c=${an.c.toFixed(3)} Å (${an.totalAtoms} atoms)</span>
        </div>
      `;
    } else if (cur === "slab") {
      bodyEl.innerHTML = `
        <div style="font-size:11.8px; color:var(--text-secondary); margin-bottom:8px;">
          Set exact vacuum thickness along $c$ without distorting atomic bond lengths, center the slab at $z = 0.5$, or rotate slab orientation.
        </div>
        <div class="vaspan-field-grid-2">
          <div class="vaspan-field">
            <label>Target Vacuum Thickness (Å)</label>
            <input type="number" id="va-vac-a" min="6" max="50" step="0.5" value="${Math.max(15, Math.round(an.vacuumA || 18))}" />
          </div>
          <div class="vaspan-field" style="justify-content:flex-end;">
            <label class="vaspan-chk-row" style="margin-bottom:6px;">
              <input type="checkbox" id="va-vac-center" checked />
              <span>Center slab at z = 0.5</span>
            </label>
          </div>
        </div>
        <div style="margin-top:10px; display:flex; gap:6px; flex-wrap:wrap;">
          <button type="button" class="btn btn-primary btn-sm" onclick="VaspAn.applyVacuum()">Apply Vacuum &amp; Center</button>
          <button type="button" class="btn btn-outline btn-sm" onclick="VaspAn.swapAxes(0,2)">Swap a ↔ c</button>
          <button type="button" class="btn btn-outline btn-sm" onclick="VaspAn.swapAxes(1,2)">Swap b ↔ c</button>
        </div>
        <div style="margin-top:8px; font-size:11.3px; color:var(--text-muted);">
          Slab thickness: ${an.slabThicknessA.toFixed(2)} Å · Current vacuum: ${an.vacuumA.toFixed(2)} Å · Slab COM z = ${an.comFrac[2].toFixed(4)}
        </div>
      `;
    } else if (cur === "strain") {
      bodyEl.innerHTML = `
        <div style="font-size:11.8px; color:var(--text-secondary); margin-bottom:8px;">
          Apply controlled uniaxial or biaxial in-plane strain (e.g. -5% to +5%) with immediate lattice &amp; KPOINTS update.
        </div>
        <div class="vaspan-field-grid-3">
          <div class="vaspan-field"><label>ε_xx (%)</label><input type="number" id="va-str-x" step="0.5" min="-15" max="15" value="2.0" /></div>
          <div class="vaspan-field"><label>ε_yy (%)</label><input type="number" id="va-str-y" step="0.5" min="-15" max="15" value="2.0" /></div>
          <div class="vaspan-field"><label>ε_zz (%)</label><input type="number" id="va-str-z" step="0.5" min="-15" max="15" value="0.0" /></div>
        </div>
        <div style="margin-top:10px; display:flex; gap:6px; flex-wrap:wrap;">
          <button type="button" class="btn btn-primary btn-sm" onclick="VaspAn.applyStrain()">Apply Strain</button>
          <button type="button" class="btn btn-outline btn-xs" onclick="VaspAn.quickBiaxial(-3)">Biaxial -3%</button>
          <button type="button" class="btn btn-outline btn-xs" onclick="VaspAn.quickBiaxial(-1)">Biaxial -1%</button>
          <button type="button" class="btn btn-outline btn-xs" onclick="VaspAn.quickBiaxial(1)">Biaxial +1%</button>
          <button type="button" class="btn btn-outline btn-xs" onclick="VaspAn.quickBiaxial(3)">Biaxial +3%</button>
        </div>
      `;
    } else if (cur === "defect") {
      const atomOpts = STATE_VA.struct.atoms.map((a, i) => `<option value="${i}" ${i === STATE_VA.selectedAtomIdx ? "selected" : ""}>#${i + 1} ${a.el} (${a.frac.map(v => v.toFixed(2)).join(", ")})</option>`).join("");
      bodyEl.innerHTML = `
        <div class="vaspan-field-grid-2" style="margin-bottom:8px;">
          <div class="vaspan-field">
            <label>Target Atom (Vacancy / Substitute)</label>
            <select id="va-def-atom">${atomOpts}</select>
          </div>
          <div class="vaspan-field">
            <label>Substitute Element Symbol</label>
            <input type="text" id="va-def-subel" value="W" placeholder="e.g. W, Fe, N, O" />
          </div>
        </div>
        <div style="display:flex; gap:6px; flex-wrap:wrap; margin-bottom:12px; padding-bottom:10px; border-bottom:1px solid var(--border-color);">
          <button type="button" class="btn btn-outline btn-sm" onclick="VaspAn.substituteSelectedForm()">🔁 Substitute Atom</button>
          <button type="button" class="btn btn-outline btn-sm" style="color:#dc2626; border-color:#fca5a5;" onclick="VaspAn.deleteAtom(Number(document.getElementById('va-def-atom').value))">🗑️ Create Vacancy</button>
        </div>
        <div style="font-size:11.6px; font-weight:700; color:var(--text-main); margin-bottom:6px;">Insert Adatom / Interstitial (Direct Fractional):</div>
        <div class="vaspan-field-grid-2" style="margin-bottom:6px;">
          <div class="vaspan-field"><label>Element</label><input type="text" id="va-ad-el" value="Li" /></div>
          <div class="vaspan-field"><label>Fractional (u, v, w)</label>
            <div style="display:grid; grid-template-columns:1fr 1fr 1fr; gap:4px;">
              <input type="number" id="va-ad-u" step="0.05" value="0.333" />
              <input type="number" id="va-ad-v" step="0.05" value="0.667" />
              <input type="number" id="va-ad-w" step="0.05" value="0.680" />
            </div>
          </div>
        </div>
        <button type="button" class="btn btn-primary btn-sm" onclick="VaspAn.addAdatomFromForm()">➕ Insert Atom</button>
      `;
    } else if (cur === "sd") {
      const sdOn = STATE_VA.struct.selectiveDynamics;
      const frozenCnt = sdOn ? STATE_VA.struct.atoms.filter(a => !a.sd[0] || !a.sd[1] || !a.sd[2]).length : 0;
      bodyEl.innerHTML = `
        <label class="vaspan-chk-row" style="margin-bottom:10px;">
          <input type="checkbox" ${sdOn ? "checked" : ""} onchange="VaspAn.toggleSelectiveDynamics(this.checked)" />
          <span>Enable Selective dynamics (T/F flags in POSCAR)</span>
        </label>
        <div style="font-size:11.4px; color:var(--text-muted); margin-bottom:8px;">
          Frozen atoms shown with blue dashed ring in 3D viewer (${frozenCnt} / ${an.totalAtoms} atoms partially/fully frozen).
        </div>
        <div class="vaspan-field-grid-3" style="margin-bottom:8px;">
          <div class="vaspan-field"><label>Z_min (frac)</label><input type="number" id="va-sd-zmin" step="0.05" min="0" max="1" value="0.00" /></div>
          <div class="vaspan-field"><label>Z_max (frac)</label><input type="number" id="va-sd-zmax" step="0.05" min="0" max="1" value="0.48" /></div>
          <div class="vaspan-field"><label>By Species</label>
            <select id="va-sd-sp">${an.order.map(el => `<option value="${el}">${el}</option>`).join("")}</select>
          </div>
        </div>
        <div style="display:flex; gap:6px; flex-wrap:wrap;">
          <button type="button" class="btn btn-outline btn-xs" onclick="VaspAn.batchSd('zrange', [false,false,false])">❄️ Freeze Z-Range (F F F)</button>
          <button type="button" class="btn btn-outline btn-xs" onclick="VaspAn.batchSd('zrange', [true,true,false])">🔒 Fix Z Only (T T F)</button>
          <button type="button" class="btn btn-outline btn-xs" onclick="VaspAn.batchSd('species', [false,false,false])">❄️ Freeze Species</button>
          <button type="button" class="btn btn-outline btn-xs" onclick="VaspAn.batchSd('all', [true,true,true])">🔓 Unfreeze All (T T T)</button>
        </div>
      `;
    }
  }

  function renderWorkflowPresetsBar() {
    const el = document.getElementById("vaspan-preset-grid");
    if (!el) return;
    el.innerHTML = WORKFLOW_PRESETS.map(p => `
      <button type="button" class="vaspan-preset-chip ${STATE_VA.activePreset === p.id ? "active" : ""}"
        onclick="VaspAn.applyPreset('${p.id}')" title="${_esc(p.desc)}">${_esc(p.label)}</button>
    `).join("");
  }

  function renderConfigTabsAndBody(an) {
    const tabsEl = document.getElementById("vaspan-cat-tabs");
    const bodyEl = document.getElementById("vaspan-cfg-body");
    if (!tabsEl || !bodyEl) return;
    const cats = [
      { id: "electronic", lbl: "Electronic & Doping" },
      { id: "magnetism", lbl: "Magnetism, SOC & +U" },
      { id: "vdw_efield", lbl: "vdW & E-Field" },
      { id: "ionic_hpc", lbl: "Ionic / MD & HPC" },
      { id: "kpoints", lbl: "KPOINTS" },
      { id: "potcar", lbl: "POTCAR Spec" }
    ];
    tabsEl.innerHTML = cats.map(t => `
      <button type="button" class="vaspan-cat-btn ${STATE_VA.activeCfgTab === t.id ? "active" : ""}"
        onclick="VaspAn.setCfgTab('${t.id}')">${t.lbl}</button>
    `).join("");

    const c = STATE_VA.cfg;
    const cur = STATE_VA.activeCfgTab;
    const maxE = getMaxEnmax();
    const recEncut = Math.ceil((maxE * 1.3) / 10) * 10;

    if (cur === "electronic") {
      const nel = getComputedNelect(an);
      bodyEl.innerHTML = `
        <div class="vaspan-field-grid-3" style="margin-bottom:10px;">
          <div class="vaspan-field"><label>GGA Functional</label>
            <select onchange="VaspAn.setCfg('gga', this.value)">
              ${[["PE","PBE (PE)"],["PS","PBEsol (PS)"],["RP","RPBE (RP)"],["91","PW91 (91)"]].map(([v,l]) => `<option value="${v}" ${c.gga===v?"selected":""}>${l}</option>`).join("")}
            </select>
          </div>
          <div class="vaspan-field"><label>Meta-GGA</label>
            <select onchange="VaspAn.setCfg('metagga', this.value)">
              ${["None","SCAN","R2SCAN"].map(v => `<option value="${v}" ${c.metagga===v?"selected":""}>${v}</option>`).join("")}
            </select>
          </div>
          <div class="vaspan-field"><label>ENCUT (eV) <a href="javascript:void(0)" onclick="VaspAn.autoEncut()" style="font-size:10.5px;">Auto ${recEncut}</a></label>
            <input type="number" step="10" value="${c.encut}" onchange="VaspAn.setCfg('encutAuto', false); VaspAn.setCfg('encut', Number(this.value))" />
          </div>
          <div class="vaspan-field"><label>PREC</label>
            <select onchange="VaspAn.setCfg('prec', this.value)">
              ${["Accurate","Normal","Single"].map(v => `<option value="${v}" ${c.prec===v?"selected":""}>${v}</option>`).join("")}
            </select>
          </div>
          <div class="vaspan-field"><label>ALGO</label>
            <select onchange="VaspAn.setCfg('algo', this.value)">
              ${["Normal","Fast","VeryFast","All","Damped"].map(v => `<option value="${v}" ${c.algo===v?"selected":""}>${v}</option>`).join("")}
            </select>
          </div>
          <div class="vaspan-field"><label>EDIFF (eV)</label>
            <select onchange="VaspAn.setCfg('ediff', this.value)">
              ${["1E-4","1E-5","1E-6","1E-7","1E-8"].map(v => `<option value="${v}" ${c.ediff===v?"selected":""}>${v}</option>`).join("")}
            </select>
          </div>
          <div class="vaspan-field"><label>ISMEAR</label>
            <select onchange="VaspAn.setCfg('ismear', Number(this.value))">
              <option value="0" ${Number(c.ismear)===0?"selected":""}>0 (Gaussian)</option>
              <option value="-5" ${Number(c.ismear)===-5?"selected":""}>-5 (Tetrahedron Blöchl)</option>
              <option value="1" ${Number(c.ismear)===1?"selected":""}>1 (Methfessel-Paxton 1)</option>
              <option value="2" ${Number(c.ismear)===2?"selected":""}>2 (Methfessel-Paxton 2)</option>
            </select>
          </div>
          <div class="vaspan-field"><label>SIGMA (eV)</label>
            <input type="number" step="0.01" min="0.005" max="0.5" value="${c.sigma}" onchange="VaspAn.setCfg('sigma', Number(this.value))" />
          </div>
          <div class="vaspan-field"><label>LREAL</label>
            <select onchange="VaspAn.setCfg('lreal', this.value)">
              ${["False","Auto","On"].map(v => `<option value="${v}" ${c.lreal===v?"selected":""}>${v}</option>`).join("")}
            </select>
          </div>
        </div>
        <div style="display:flex; gap:14px; flex-wrap:wrap; margin-bottom:10px;">
          <label class="vaspan-chk-row"><input type="checkbox" ${c.lasph?"checked":""} onchange="VaspAn.setCfg('lasph', this.checked)" /><span>LASPH</span></label>
          <label class="vaspan-chk-row"><input type="checkbox" ${c.addgrid?"checked":""} onchange="VaspAn.setCfg('addgrid', this.checked)" /><span>ADDGRID</span></label>
          <label class="vaspan-chk-row"><input type="checkbox" ${c.lhfcalc?"checked":""} onchange="VaspAn.setCfg('lhfcalc', this.checked)" /><span>HSE06 Hybrid (LHFCALC)</span></label>
        </div>

        <!-- Carrier Doping (NELECT) Sub-Box -->
        <div style="padding:10px; border-radius:8px; background:var(--bg-subtle); border:1px solid var(--border-color);">
          <label class="vaspan-chk-row" style="margin-bottom:6px;">
            <input type="checkbox" ${c.dopingEnable?"checked":""} onchange="VaspAn.setCfg('dopingEnable', this.checked)" />
            <span>Enable Carrier Doping (Auto-Calculate NELECT from PAW ZVAL)</span>
          </label>
          ${c.dopingEnable ? `
            <div class="vaspan-field-grid-2" style="margin-top:6px;">
              <div class="vaspan-field"><label>Doping Input Mode</label>
                <select onchange="VaspAn.setCfg('dopingMode', this.value)">
                  <option value="delta_e" ${c.dopingMode==="delta_e"?"selected":""}>Direct Δe / cell (+e⁻, -h⁺)</option>
                  <option value="areal_cm2" ${c.dopingMode==="areal_cm2"?"selected":""}>2D Areal Density (cm⁻²)</option>
                  <option value="vol_cm3" ${c.dopingMode==="vol_cm3"?"selected":""}>3D Volumetric Density (cm⁻³)</option>
                </select>
              </div>
              <div class="vaspan-field"><label>${c.dopingMode==="delta_e" ? "Δe per unit cell" : (c.dopingMode==="areal_cm2" ? "Target n_2D (cm⁻²)" : "Target n_3D (cm⁻³)")}</label>
                <input type="text" value="${c.dopingMode==="delta_e" ? c.dopingDeltaE : Number(c.dopingDensity).toExponential(2)}"
                  onchange="VaspAn.setCfg('${c.dopingMode==="delta_e"?"dopingDeltaE":"dopingDensity"}', Number(this.value))" />
              </div>
            </div>
            <div style="font-size:11.4px; color:var(--primary-deep); font-weight:700; margin-top:6px;">
              Neutral ZVAL sum = ${nel.neutral.toFixed(1)} e⁻ · Δe = ${nel.deltaE >= 0 ? "+" : ""}${nel.deltaE.toFixed(4)} → NELECT = ${nel.nelect.toFixed(4)}
            </div>
          ` : `<div style="font-size:11.3px; color:var(--text-muted);">Neutral cell total valence electrons: <strong>${nel.neutral.toFixed(1)} e⁻</strong></div>`}
        </div>
      `;
    } else if (cur === "magnetism") {
      bodyEl.innerHTML = `
        <div class="vaspan-field-grid-3" style="margin-bottom:10px;">
          <div class="vaspan-field"><label>Spin Polarization (ISPIN)</label>
            <select onchange="VaspAn.setCfg('ispin', Number(this.value))">
              <option value="1" ${Number(c.ispin)===1?"selected":""}>1 (Non-Spin-Polarized)</option>
              <option value="2" ${Number(c.ispin)===2?"selected":""}>2 (Collinear Spin-Polarized)</option>
            </select>
          </div>
          <div class="vaspan-field"><label>LORBIT (Orbital Proj.)</label>
            <select onchange="VaspAn.setCfg('lorbit', Number(this.value))">
              <option value="11" ${Number(c.lorbit)===11?"selected":""}>11 (lm-decomposed PROCAR)</option>
              <option value="10" ${Number(c.lorbit)===10?"selected":""}>10 (s, p, d, f)</option>
              <option value="0" ${Number(c.lorbit)===0?"selected":""}>0 (Off)</option>
            </select>
          </div>
          <div class="vaspan-field"><label>SAXIS (SOC Quantization)</label>
            <input type="text" value="${_esc(c.saxis)}" onchange="VaspAn.setCfg('saxis', this.value)" />
          </div>
        </div>
        <div style="display:flex; gap:14px; flex-wrap:wrap; margin-bottom:10px;">
          <label class="vaspan-chk-row"><input type="checkbox" ${c.lsorbit?"checked":""} onchange="VaspAn.setSoc(this.checked)" /><span>Spin-Orbit Coupling (LSORBIT + LNONCOLLINEAR)</span></label>
          <label class="vaspan-chk-row"><input type="checkbox" ${c.ldau?"checked":""} onchange="VaspAn.setCfg('ldau', this.checked)" /><span>DFT+U (Dudarev LDAUTYPE=2)</span></label>
        </div>

        <div class="vaspan-table-wrap">
          <table class="vaspan-mini-table">
            <thead>
              <tr><th>Species (POSCAR order)</th><th>Count</th><th>MAGMOM (μ_B)</th><th>LDAUL</th><th>U (eV)</th><th>J (eV)</th></tr>
            </thead>
            <tbody>
              ${an.order.map(el => {
                const du = c.speciesLdau[el] || { l: -1, u: 0, j: 0 };
                return `<tr>
                  <td><strong>${_esc(el)}</strong></td>
                  <td>${an.counts[el]}</td>
                  <td><input type="number" step="0.5" style="width:72px; padding:3px 5px;" value="${c.speciesMagmom[el] ?? 0}" onchange="VaspAn.setSpeciesMag('${el}', Number(this.value))" /></td>
                  <td>
                    <select style="width:68px; padding:3px;" onchange="VaspAn.setSpeciesLdau('${el}', 'l', Number(this.value))">
                      <option value="-1" ${du.l===-1?"selected":""}>-1 (Off)</option>
                      <option value="1" ${du.l===1?"selected":""}>1 (p)</option>
                      <option value="2" ${du.l===2?"selected":""}>2 (d)</option>
                      <option value="3" ${du.l===3?"selected":""}>3 (f)</option>
                    </select>
                  </td>
                  <td><input type="number" step="0.5" min="0" max="12" style="width:64px; padding:3px 5px;" value="${du.u}" onchange="VaspAn.setSpeciesLdau('${el}', 'u', Number(this.value))" /></td>
                  <td><input type="number" step="0.1" min="0" max="3" style="width:60px; padding:3px 5px;" value="${du.j}" onchange="VaspAn.setSpeciesLdau('${el}', 'j', Number(this.value))" /></td>
                </tr>`;
              }).join("")}
            </tbody>
          </table>
        </div>
        <div class="vaspan-field" style="margin-top:8px;">
          <label>Optional Custom MAGMOM Override (leave blank to auto-sync with POSCAR)</label>
          <input type="text" value="${_esc(c.customMagmom)}" placeholder="Auto: ${_esc(buildMagmomString())}"
            onchange="VaspAn.setCfg('customMagmom', this.value); VaspAn.setCfg('magmomMode', this.value.trim() ? 'custom' : 'species');" />
        </div>
      `;
    } else if (cur === "vdw_efield") {
      bodyEl.innerHTML = `
        <div class="vaspan-field-grid-2" style="margin-bottom:12px;">
          <div class="vaspan-field"><label>van der Waals Dispersion (IVDW)</label>
            <select onchange="VaspAn.setCfg('ivdw', Number(this.value))">
              <option value="0" ${Number(c.ivdw)===0?"selected":""}>None (Standard DFT)</option>
              <option value="12" ${Number(c.ivdw)===12?"selected":""}>DFT-D3 with BJ damping (IVDW=12)</option>
              <option value="11" ${Number(c.ivdw)===11?"selected":""}>DFT-D3 zero damping (IVDW=11)</option>
              <option value="10" ${Number(c.ivdw)===10?"selected":""}>DFT-D2 Grimme (IVDW=10)</option>
              <option value="86" ${Number(c.ivdw)===86?"selected":""}>optB86b-vdW nonlocal functional</option>
            </select>
          </div>
          <div class="vaspan-field"><label>Dipole Correction Axis (IDIPOL)</label>
            <select onchange="VaspAn.setCfg('idipol', Number(this.value))">
              <option value="0" ${Number(c.idipol)===0?"selected":""}>0 (Off)</option>
              <option value="1" ${Number(c.idipol)===1?"selected":""}>1 (a-axis)</option>
              <option value="2" ${Number(c.idipol)===2?"selected":""}>2 (b-axis)</option>
              <option value="3" ${Number(c.idipol)===3?"selected":""}>3 (c-axis / 2D vertical)</option>
              <option value="4" ${Number(c.idipol)===4?"selected":""}>4 (All 3D directions)</option>
            </select>
          </div>
        </div>
        <div style="display:flex; gap:14px; flex-wrap:wrap; margin-bottom:10px;">
          <label class="vaspan-chk-row"><input type="checkbox" ${c.efieldEnable?"checked":""} onchange="VaspAn.setCfg('efieldEnable', this.checked)" /><span>Apply External Electric Field (EFIELD)</span></label>
          <label class="vaspan-chk-row"><input type="checkbox" ${c.ldipol?"checked":""} onchange="VaspAn.setCfg('ldipol', this.checked)" /><span>Enable Dipole Correction (LDIPOL)</span></label>
          <label class="vaspan-chk-row"><input type="checkbox" ${c.dipolAuto?"checked":""} onchange="VaspAn.setCfg('dipolAuto', this.checked)" /><span>Auto-Center DIPOL to Slab COM (${an.comFrac.map(v => v.toFixed(3)).join(", ")})</span></label>
        </div>
        <div class="vaspan-field-grid-2">
          <div class="vaspan-field"><label>EFIELD (eV/Å)</label>
            <input type="number" step="0.05" min="-2" max="2" value="${c.efield}" onchange="VaspAn.setCfg('efield', Number(this.value))" />
          </div>
          <div class="vaspan-field"><label>Manual DIPOL (if auto off)</label>
            <input type="text" value="${_esc(c.dipolManual)}" ${c.dipolAuto ? "disabled" : ""} onchange="VaspAn.setCfg('dipolManual', this.value)" />
          </div>
        </div>
      `;
    } else if (cur === "ionic_hpc") {
      bodyEl.innerHTML = `
        <div class="vaspan-field-grid-3" style="margin-bottom:10px;">
          <div class="vaspan-field"><label>IBRION</label>
            <select onchange="VaspAn.setCfg('ibrion', Number(this.value))">
              <option value="-1" ${Number(c.ibrion)===-1?"selected":""}>-1 (Static SCF)</option>
              <option value="2" ${Number(c.ibrion)===2?"selected":""}>2 (Conjugate Gradient)</option>
              <option value="1" ${Number(c.ibrion)===1?"selected":""}>1 (RMM-DIIS Quasi-Newton)</option>
              <option value="0" ${Number(c.ibrion)===0?"selected":""}>0 (AIMD Molecular Dynamics)</option>
              <option value="6" ${Number(c.ibrion)===6?"selected":""}>6 (Elastic Tensor / Hess.)</option>
            </select>
          </div>
          <div class="vaspan-field"><label>ISIF</label>
            <select onchange="VaspAn.setCfg('isif', Number(this.value))">
              <option value="2" ${Number(c.isif)===2?"selected":""}>2 (Ions only, fixed cell)</option>
              <option value="3" ${Number(c.isif)===3?"selected":""}>3 (Ions + cell shape &amp; vol)</option>
              <option value="4" ${Number(c.isif)===4?"selected":""}>4 (Ions + shape, fixed vol)</option>
            </select>
          </div>
          <div class="vaspan-field"><label>NSW (Max Ionic Steps)</label>
            <input type="number" min="0" max="50000" value="${c.nsw}" onchange="VaspAn.setCfg('nsw', Number(this.value))" />
          </div>
          <div class="vaspan-field"><label>EDIFFG (Force eV/Å)</label>
            <input type="text" value="${_esc(c.ediffg)}" onchange="VaspAn.setCfg('ediffg', this.value)" />
          </div>
          <div class="vaspan-field"><label>NCORE (Cores/Band)</label>
            <input type="number" min="1" max="64" value="${c.ncore}" onchange="VaspAn.setCfg('ncore', Number(this.value))" />
          </div>
          <div class="vaspan-field"><label>KPAR (k-point Groups)</label>
            <input type="number" min="1" max="32" value="${c.kpar}" onchange="VaspAn.setCfg('kpar', Number(this.value))" />
          </div>
        </div>
        ${Number(c.ibrion) === 0 ? `
          <div class="vaspan-field-grid-3" style="margin-bottom:10px; padding:8px; background:var(--bg-subtle); border-radius:8px;">
            <div class="vaspan-field"><label>POTIM (fs)</label><input type="number" step="0.5" value="${c.potim}" onchange="VaspAn.setCfg('potim', Number(this.value))" /></div>
            <div class="vaspan-field"><label>TEBEG (K)</label><input type="number" step="50" value="${c.tebeg}" onchange="VaspAn.setCfg('tebeg', Number(this.value))" /></div>
            <div class="vaspan-field"><label>TEEND (K)</label><input type="number" step="50" value="${c.teend}" onchange="VaspAn.setCfg('teend', Number(this.value))" /></div>
          </div>
        ` : ""}
        <div style="display:flex; gap:12px; flex-wrap:wrap; margin-bottom:10px;">
          <label class="vaspan-chk-row"><input type="checkbox" ${c.lwave?"checked":""} onchange="VaspAn.setCfg('lwave', this.checked)" /><span>LWAVE</span></label>
          <label class="vaspan-chk-row"><input type="checkbox" ${c.lcharg?"checked":""} onchange="VaspAn.setCfg('lcharg', this.checked)" /><span>LCHARG</span></label>
          <label class="vaspan-chk-row"><input type="checkbox" ${c.lvhar?"checked":""} onchange="VaspAn.setCfg('lvhar', this.checked)" /><span>LVHAR (LOCPOT)</span></label>
          <label class="vaspan-chk-row"><input type="checkbox" ${c.lvtot?"checked":""} onchange="VaspAn.setCfg('lvtot', this.checked)" /><span>LVTOT</span></label>
          <label class="vaspan-chk-row"><input type="checkbox" ${c.lelf?"checked":""} onchange="VaspAn.setCfg('lelf', this.checked)" /><span>LELF</span></label>
          <label class="vaspan-chk-row"><input type="checkbox" ${c.laechg?"checked":""} onchange="VaspAn.setCfg('laechg', this.checked)" /><span>LAECHG</span></label>
        </div>
        <div class="vaspan-field-grid-3" style="padding-top:8px; border-top:1px solid var(--border-color);">
          <div class="vaspan-field"><label>HPC Scheduler</label>
            <select onchange="VaspAn.setCfg('scheduler', this.value)">
              <option value="slurm" ${c.scheduler==="slurm"?"selected":""}>SLURM (submit_slurm.sh)</option>
              <option value="pbs" ${c.scheduler==="pbs"?"selected":""}>PBS / Torque (submit_pbs.sh)</option>
            </select>
          </div>
          <div class="vaspan-field"><label>MPI Tasks (ntasks)</label>
            <input type="number" min="1" max="1024" value="${c.ntasks}" onchange="VaspAn.setCfg('ntasks', Number(this.value))" />
          </div>
          <div class="vaspan-field"><label>VASP Executable</label>
            <select onchange="VaspAn.setCfg('vaspBin', this.value)">
              <option value="vasp_std" ${c.vaspBin==="vasp_std"?"selected":""}>vasp_std</option>
              <option value="vasp_ncl" ${c.vaspBin==="vasp_ncl"?"selected":""}>vasp_ncl (SOC)</option>
              <option value="vasp_gam" ${c.vaspBin==="vasp_gam"?"selected":""}>vasp_gam (Γ-only)</option>
            </select>
          </div>
        </div>
      `;
    } else if (cur === "kpoints") {
      const autoMesh = computeKMeshFromSpacing(an, c.kSpacing);
      bodyEl.innerHTML = `
        <div class="vaspan-field-grid-2" style="margin-bottom:10px;">
          <div class="vaspan-field"><label>KPOINTS Generation Mode</label>
            <select onchange="VaspAn.setKMode(this.value)">
              <option value="kspacing" ${c.kMode==="kspacing"?"selected":""}>Smart K-Spacing (Å⁻¹ → Auto Mesh)</option>
              <option value="gamma" ${c.kMode==="gamma"?"selected":""}>Gamma-Centered Manual Mesh</option>
              <option value="mp" ${c.kMode==="mp"?"selected":""}>Monkhorst-Pack Manual Mesh</option>
              <option value="linemode" ${c.kMode==="linemode"?"selected":""}>Line-Mode Band Structure Path</option>
            </select>
          </div>
          ${c.kMode === "kspacing" ? `
            <div class="vaspan-field"><label>Target K-Spacing (Å⁻¹, e.g. 0.03)</label>
              <input type="number" step="0.005" min="0.01" max="0.15" value="${c.kSpacing}" onchange="VaspAn.setCfg('kSpacing', Number(this.value))" />
            </div>
          ` : (c.kMode === "linemode" ? `
            <div class="vaspan-field"><label>Points per Segment</label>
              <input type="number" min="10" max="100" step="5" value="${c.kLineDensity}" onchange="VaspAn.setCfg('kLineDensity', Number(this.value))" />
            </div>
          ` : `
            <div class="vaspan-field"><label>Mesh (Nx × Ny × Nz)</label>
              <div style="display:grid; grid-template-columns:1fr 1fr 1fr; gap:4px;">
                <input type="number" min="1" max="50" value="${c.kx}" onchange="VaspAn.setCfg('kx', Number(this.value))" />
                <input type="number" min="1" max="50" value="${c.ky}" onchange="VaspAn.setCfg('ky', Number(this.value))" />
                <input type="number" min="1" max="50" value="${c.kz}" onchange="VaspAn.setCfg('kz', Number(this.value))" />
              </div>
            </div>
          `)}
        </div>
        ${c.kMode === "kspacing" ? `
          <div style="font-size:11.6px; color:var(--primary-deep); background:#fffbeb; border:1px solid #fcd34d; border-radius:8px; padding:8px 10px;">
            Reciprocal lengths |b₁|=${an.recipLengths[0].toFixed(3)}, |b₂|=${an.recipLengths[1].toFixed(3)}, |b₃|=${an.recipLengths[2].toFixed(3)} Å⁻¹ →
            Auto mesh: <strong>${autoMesh.join(" × ")}</strong> (${an.recommendGammaK ? "Gamma-centered recommended" : "Monkhorst-Pack"}${an.is2DSlab ? "; Nz=1 locked for 2D vacuum slab" : ""}).
          </div>
        ` : ""}
        ${c.kMode === "linemode" ? `
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
            <span style="font-size:11.6px; font-weight:700;">Auto-detected: ${_esc(global.VASPAN_STRUCT.getDefaultHighSymPath(an).label)}</span>
            <button type="button" class="btn btn-outline btn-xs" onclick="VaspAn.resetKPath()">↺ Auto Path</button>
          </div>
          <div style="font-size:11.3px; color:var(--text-muted);">
            Segments: ${(c.kLineSegments || []).map(s => `${s.from}→${s.to}`).join("  |  ")}
          </div>
        ` : ""}
      `;
    } else if (cur === "potcar") {
      const PAW = global.VASPAN_PAW_DATA;
      const neutral = getNeutralNelect();
      bodyEl.innerHTML = `
        <div class="vaspan-field-grid-2" style="margin-bottom:10px;">
          <div class="vaspan-field"><label>PAW Potential Family</label>
            <select onchange="VaspAn.setCfg('pawFamily', this.value)">
              <option value="PAW_PBE" ${c.pawFamily==="PAW_PBE"?"selected":""}>PAW_PBE (VASP Recommended)</option>
              <option value="PAW_LDA" ${c.pawFamily==="PAW_LDA"?"selected":""}>PAW_LDA</option>
            </select>
          </div>
          <div style="font-size:11.4px; color:var(--text-secondary); display:flex; flex-direction:column; justify-content:center;">
            <div>Neutral <strong>NELECT = ${neutral.toFixed(1)}</strong> · max(ENMAX) = <strong>${maxE.toFixed(1)} eV</strong></div>
            <div style="color:var(--text-muted);">Order strictly mirrors POSCAR: ${an.order.join(" → ")}</div>
          </div>
        </div>
        <div class="vaspan-table-wrap" style="margin-bottom:10px;">
          <table class="vaspan-mini-table">
            <thead>
              <tr><th>#</th><th>Species</th><th>PAW Variant</th><th>ZVAL</th><th>ENMAX (eV)</th><th>Local File</th></tr>
            </thead>
            <tbody>
              ${an.order.map((el, i) => {
                const info = PAW.getPawInfo(el);
                const meta = PAW.getPawVariantMeta(el, c.speciesPaw[el]);
                const up = c.uploadedPotcars[el];
                return `<tr>
                  <td>${i + 1}</td>
                  <td><strong>${_esc(el)}</strong> (×${an.counts[el]})</td>
                  <td>
                    <select style="padding:3px 6px; font-size:11.8px;" onchange="VaspAn.setSpeciesPaw('${el}', this.value)">
                      ${Object.keys(info.variants).map(vn => `<option value="${vn}" ${meta.variant===vn?"selected":""}>${vn}${vn===info.rec?" ★":""}</option>`).join("")}
                    </select>
                  </td>
                  <td>${meta.zval}</td>
                  <td>${meta.enmax.toFixed(1)}</td>
                  <td>${up ? `<span style="color:#15803d; font-weight:700;">✅ Loaded</span>` : `<span style="color:var(--text-muted);">Script only</span>`}</td>
                </tr>`;
              }).join("")}
            </tbody>
          </table>
        </div>
        <div class="vaspan-dropzone"
          onclick="document.getElementById('vaspan-potcar-file-inp').click()"
          ondragover="event.preventDefault(); this.classList.add('dragover')"
          ondragleave="this.classList.remove('dragover')"
          ondrop="event.preventDefault(); this.classList.remove('dragover'); VaspAn.handlePotcarFiles(event.dataTransfer.files)">
          <div class="vaspan-drop-title">Optional: Drop Your Local Licensed POTCAR Files Here</div>
          <div class="vaspan-drop-sub">Validates TITEL headers &amp; concatenates a real POTCAR in exact POSCAR order (100% in-browser, never uploaded). Otherwise .zip includes make_potcar.sh.</div>
        </div>
        <input type="file" id="vaspan-potcar-file-inp" multiple style="display:none;" onchange="VaspAn.handlePotcarFiles(this.files); this.value='';" />
      `;
    }
  }

  function renderLinterPanel() {
    const host = document.getElementById("vaspan-linter-host");
    if (!host) return;
    const issues = STATE_VA.lintIssues || [];
    const errCnt = issues.filter(i => i.level === "error").length;
    const warnCnt = issues.filter(i => i.level === "warn").length;
    const cls = errCnt > 0 ? "has-error" : (warnCnt > 0 ? "has-warn" : "is-clean");

    if (!issues.length) {
      host.innerHTML = `
        <div class="vaspan-linter-box is-clean">
          <div style="font-size:12.2px; font-weight:700; color:#15803d;">
            ✅ Pre-Flight VASP Linter: All checks passed — zero syntax or physics conflicts detected.
          </div>
        </div>
      `;
      return;
    }

    host.innerHTML = `
      <div class="vaspan-linter-box ${cls}">
        <div style="font-size:12.2px; font-weight:700; color:${errCnt ? "#b91c1c" : "#b45309"};">
          ${errCnt ? `⛔ ${errCnt} Critical Error${errCnt > 1 ? "s" : ""}` : ""}${errCnt && warnCnt ? " · " : ""}${warnCnt ? `⚠️ ${warnCnt} Physics Warning${warnCnt > 1 ? "s" : ""}` : ""} — Pre-Flight VASP Linter
        </div>
        ${issues.map((it, idx) => `
          <div class="vaspan-lint-item">
            <div class="vaspan-lint-msg">
              <strong>${it.level === "error" ? "⛔" : "⚠️"} ${_esc(it.title)}</strong><br />
              <span style="color:var(--text-secondary);">${_esc(it.detail)}</span>
            </div>
            ${it.fix ? `<button type="button" class="btn btn-primary btn-xs" onclick="VaspAn.autoFixLint(${idx})">${_esc(it.fixLabel || "Auto-Fix")}</button>` : ""}
          </div>
        `).join("")}
      </div>
    `;
  }

  function renderCodePreviewPanel() {
    const tabsEl = document.getElementById("vaspan-file-tabs");
    const viewEl = document.getElementById("vaspan-code-viewport");
    if (!tabsEl || !viewEl) return;
    const files = ["INCAR", "POSCAR", "KPOINTS", "POTCAR", "submit.sh"];
    tabsEl.innerHTML = files.map(f => `
      <button type="button" class="vaspan-file-tab ${STATE_VA.activeFileTab === f ? "active" : ""}"
        onclick="VaspAn.setFileTab('${f}')">${f}</button>
    `).join("");
    viewEl.innerHTML = renderHighlightedCodeHtml(STATE_VA.activeFileTab, STATE_VA.filesCache[STATE_VA.activeFileTab] || "");
  }

  // ---------- 9. Public Controller API ----------
  const VaspAnApi = {
    init() {
      if (!STATE_VA.initialized) {
        STATE_VA.initialized = true;
        loadDemoStructure("janus_mosse_2d");
      }
      renderVaspAnRoot();
    },
    toggleSidebar() {
      STATE_VA.sidebarOpen = !STATE_VA.sidebarOpen;
      renderVaspAnRoot();
    },
    setSubTab(id) {
      STATE_VA.activeSubTab = id;
      renderVaspAnRoot();
    },
    setEngTab(id) {
      STATE_VA.activeEngTab = id;
      renderStructureEngineerPanel(global.VASPAN_STRUCT.analyzeStructure(STATE_VA.struct));
    },
    setCfgTab(id) {
      STATE_VA.activeCfgTab = id;
      renderConfigTabsAndBody(global.VASPAN_STRUCT.analyzeStructure(STATE_VA.struct));
    },
    setFileTab(f) {
      STATE_VA.activeFileTab = f;
      renderCodePreviewPanel();
    },
    setCfg(key, val) {
      STATE_VA.cfg[key] = val;
      syncStructureMetadataToConfig(false);
      regenerateAllFilesAndUi();
    },
    setSoc(enabled) {
      STATE_VA.cfg.lsorbit = Boolean(enabled);
      STATE_VA.cfg.lnoncollinear = Boolean(enabled);
      if (enabled) STATE_VA.cfg.ispin = 2;
      syncStructureMetadataToConfig(false);
      regenerateAllFilesAndUi();
    },
    setKMode(mode) {
      STATE_VA.cfg.kMode = mode;
      syncStructureMetadataToConfig(mode === "linemode");
      regenerateAllFilesAndUi();
    },
    resetKPath() {
      syncStructureMetadataToConfig(true);
      regenerateAllFilesAndUi();
    },
    autoEncut() {
      STATE_VA.cfg.encutAuto = true;
      syncStructureMetadataToConfig(false);
      regenerateAllFilesAndUi();
    },
    setSpeciesMag(el, val) {
      STATE_VA.cfg.speciesMagmom[el] = val;
      STATE_VA.cfg.magmomMode = "species";
      regenerateAllFilesAndUi();
    },
    setSpeciesLdau(el, field, val) {
      if (!STATE_VA.cfg.speciesLdau[el]) STATE_VA.cfg.speciesLdau[el] = { l: -1, u: 0, j: 0 };
      STATE_VA.cfg.speciesLdau[el][field] = val;
      regenerateAllFilesAndUi();
    },
    setSpeciesPaw(el, variant) {
      STATE_VA.cfg.speciesPaw[el] = variant;
      syncStructureMetadataToConfig(false);
      regenerateAllFilesAndUi();
    },
    applyPreset: applyWorkflowPreset,
    autoFixLint(idx) {
      const it = STATE_VA.lintIssues[idx];
      if (it && typeof it.fix === "function") {
        it.fix();
        syncStructureMetadataToConfig(false);
        regenerateAllFilesAndUi();
        _toast(`✅ Auto-fixed: ${it.title}`, "success");
      }
    },
    // 3D Viewer Controls
    setViewerMode(mode, btn) {
      if (!STATE_VA.viewer) return;
      STATE_VA.viewer.mode = mode;
      STATE_VA.viewer.render();
      if (btn && btn.parentElement) {
        btn.parentElement.querySelectorAll(".vaspan-seg-btn").forEach(b => b.classList.remove("active"));
        btn.classList.add("active");
      }
    },
    setCamera(preset) {
      if (STATE_VA.viewer) STATE_VA.viewer.setCameraPreset(preset);
    },
    setProjection(p) {
      if (!STATE_VA.viewer) return;
      STATE_VA.viewer.projection = p;
      STATE_VA.viewer.render();
      document.getElementById("vaspan-proj-ortho")?.classList.toggle("active", p === "ortho");
      document.getElementById("vaspan-proj-persp")?.classList.toggle("active", p === "persp");
    },
    toggleTile() {
      if (!STATE_VA.viewer) return;
      STATE_VA.viewer.tileXY = STATE_VA.viewer.tileXY === 1 ? 2 : 1;
      STATE_VA.viewer.render();
      document.getElementById("vaspan-tile-btn")?.classList.toggle("active", STATE_VA.viewer.tileXY === 2);
    },
    toggleMagArrows() {
      if (!STATE_VA.viewer) return;
      STATE_VA.viewer.showMagArrows = !STATE_VA.viewer.showMagArrows;
      STATE_VA.viewer.render();
      document.getElementById("vaspan-mag-btn")?.classList.toggle("active", STATE_VA.viewer.showMagArrows);
    },
    // Structure Engineering Actions
    undoStruct() {
      if (!STATE_VA.undoStack.length) { _toast("Nothing to undo.", "info"); return; }
      STATE_VA.struct = STATE_VA.undoStack.pop();
      STATE_VA.selectedAtomIdx = -1;
      syncStructureMetadataToConfig(false);
      regenerateAllFilesAndUi();
      _toast("↩ Reverted last structure edit.", "info");
    },
    resetStruct() {
      if (!STATE_VA.origStruct) return;
      pushUndoSnapshot();
      STATE_VA.struct = global.VASPAN_STRUCT.cloneStruct(STATE_VA.origStruct);
      STATE_VA.selectedAtomIdx = -1;
      syncStructureMetadataToConfig(true);
      regenerateAllFilesAndUi();
      _toast("↺ Restored original crystal structure.", "info");
    },
    applySupercell() {
      pushUndoSnapshot();
      const na = Number(document.getElementById("va-sc-a")?.value || 1);
      const nb = Number(document.getElementById("va-sc-b")?.value || 1);
      const nc = Number(document.getElementById("va-sc-c")?.value || 1);
      STATE_VA.struct = global.VASPAN_STRUCT.buildSupercell(STATE_VA.struct, na, nb, nc);
      syncStructureMetadataToConfig(false);
      regenerateAllFilesAndUi();
      _toast(`✅ Built ${na}×${nb}×${nc} supercell (${STATE_VA.struct.atoms.length} atoms).`, "success");
    },
    applyVacuum() {
      pushUndoSnapshot();
      const vac = Number(document.getElementById("va-vac-a")?.value || 18);
      const cen = Boolean(document.getElementById("va-vac-center")?.checked);
      STATE_VA.struct = global.VASPAN_STRUCT.applyVacuumAndCenter(STATE_VA.struct, vac, cen);
      syncStructureMetadataToConfig(false);
      regenerateAllFilesAndUi();
      _toast(`✅ Set exact ${vac.toFixed(1)} Å vacuum${cen ? " and centered slab" : ""}.`, "success");
    },
    swapAxes(a, b) {
      pushUndoSnapshot();
      STATE_VA.struct = global.VASPAN_STRUCT.swapLatticeAxes(STATE_VA.struct, a, b);
      syncStructureMetadataToConfig(true);
      regenerateAllFilesAndUi();
    },
    applyStrain() {
      pushUndoSnapshot();
      const ex = Number(document.getElementById("va-str-x")?.value || 0);
      const ey = Number(document.getElementById("va-str-y")?.value || 0);
      const ez = Number(document.getElementById("va-str-z")?.value || 0);
      STATE_VA.struct = global.VASPAN_STRUCT.applyStrain(STATE_VA.struct, ex, ey, ez);
      syncStructureMetadataToConfig(false);
      regenerateAllFilesAndUi();
      _toast(`✅ Applied strain (${ex}%, ${ey}%, ${ez}%) — POSCAR & KPOINTS synced.`, "success");
    },
    quickBiaxial(pct) {
      const ix = document.getElementById("va-str-x"), iy = document.getElementById("va-str-y"), iz = document.getElementById("va-str-z");
      if (ix) ix.value = pct;
      if (iy) iy.value = pct;
      if (iz) iz.value = 0;
      this.applyStrain();
    },
    deleteAtom(idx) {
      pushUndoSnapshot();
      STATE_VA.struct = global.VASPAN_STRUCT.deleteAtomAt(STATE_VA.struct, idx);
      STATE_VA.selectedAtomIdx = -1;
      syncStructureMetadataToConfig(false);
      regenerateAllFilesAndUi();
      _toast(`🗑️ Created vacancy (removed atom #${idx + 1}).`, "info");
    },
    promptSubstituteAtom(idx) {
      const cur = STATE_VA.struct?.atoms[idx];
      if (!cur) return;
      const next = prompt(`Substitute atom #${idx + 1} (${cur.el}) with element symbol:`, "W");
      if (!next || !next.trim()) return;
      pushUndoSnapshot();
      STATE_VA.struct = global.VASPAN_STRUCT.substituteAtomAt(STATE_VA.struct, idx, next.trim());
      syncStructureMetadataToConfig(false);
      regenerateAllFilesAndUi();
      _toast(`🔁 Substituted atom #${idx + 1} → ${next.trim()}`, "success");
    },
    substituteSelectedForm() {
      const idx = Number(document.getElementById("va-def-atom")?.value ?? -1);
      const sym = (document.getElementById("va-def-subel")?.value || "").trim();
      if (idx < 0 || !sym) return;
      pushUndoSnapshot();
      STATE_VA.struct = global.VASPAN_STRUCT.substituteAtomAt(STATE_VA.struct, idx, sym);
      syncStructureMetadataToConfig(false);
      regenerateAllFilesAndUi();
      _toast(`🔁 Substituted atom #${idx + 1} → ${sym}`, "success");
    },
    addAdatomFromForm() {
      const el = (document.getElementById("va-ad-el")?.value || "").trim();
      const u = Number(document.getElementById("va-ad-u")?.value || 0);
      const v = Number(document.getElementById("va-ad-v")?.value || 0);
      const w = Number(document.getElementById("va-ad-w")?.value || 0.5);
      if (!el) return;
      pushUndoSnapshot();
      STATE_VA.struct = global.VASPAN_STRUCT.addAdatom(STATE_VA.struct, el, u, v, w);
      syncStructureMetadataToConfig(false);
      regenerateAllFilesAndUi();
      _toast(`➕ Inserted ${el} at (${u}, ${v}, ${w})`, "success");
    },
    toggleSelectiveDynamics(enabled) {
      pushUndoSnapshot();
      STATE_VA.struct.selectiveDynamics = Boolean(enabled);
      regenerateAllFilesAndUi();
    },
    toggleSelectedAtomFreeze() {
      const idx = STATE_VA.selectedAtomIdx;
      if (idx < 0 || !STATE_VA.struct?.atoms[idx]) return;
      pushUndoSnapshot();
      const cur = STATE_VA.struct.atoms[idx];
      const isFrozen = STATE_VA.struct.selectiveDynamics && (!cur.sd[0] || !cur.sd[1] || !cur.sd[2]);
      STATE_VA.struct = global.VASPAN_STRUCT.batchSelectiveDynamics(STATE_VA.struct, "atom", {
        atomIndex: idx,
        flags: isFrozen ? [true, true, true] : [false, false, false]
      });
      regenerateAllFilesAndUi();
    },
    batchSd(mode, flags) {
      pushUndoSnapshot();
      const zMin = Number(document.getElementById("va-sd-zmin")?.value ?? 0);
      const zMax = Number(document.getElementById("va-sd-zmax")?.value ?? 1);
      const species = document.getElementById("va-sd-sp")?.value || "";
      STATE_VA.struct = global.VASPAN_STRUCT.batchSelectiveDynamics(STATE_VA.struct, mode, { zMin, zMax, species, flags });
      regenerateAllFilesAndUi();
      _toast(`✅ Updated Selective dynamics flags in POSCAR.`, "success");
    },
    // Import / Export & Cross-Tool Bridges
    loadDemo: loadDemoStructure,
    handleStructureFiles: handleStructureFileDrop,
    handlePotcarFiles: handlePotcarFilesDrop,
    importFromLibrary: importFromCrystalLibrary,
    sendToXrd: sendStructureToXrd,
    saveToLibrary: saveStructureToLibrary,
    copyActiveFile: copyActiveVaspFile,
    downloadActiveFile: downloadActiveVaspFile,
    downloadZip: downloadVaspZipPack
  };

  global.VaspAn = VaspAnApi;
  global.initVaspAnTab = () => VaspAnApi.init();
})(typeof window !== "undefined" ? window : globalThis);
