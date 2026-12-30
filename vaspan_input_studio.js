// ============================================================================
// VaspAn — CastAn-Matched Full VASP DFT Calculation, Analysis & Input Workbench
// Architecture (v394):
//   • Identical visual layout & UX grammar to CastAn (.castep-* & .vesta-*)
//   • Left Sidebar: Lazy VASP Local Folder Tree + Loaded Runs & Built-In Demos
//   • 2-Row 6+6 Main Stage:
//       Row 1: 3D View (VESTA-grade) | Band & PDOS | m* & Spin/Valley | Optical | AIMD | Mag & Elastic
//       Row 2: Potential & Polar. | Charge Diff | Conv. | Input & Files | Multi-Run | Plot Format
//   • Live bidirectional sync between 3D View edits (Supercell/Slab/Strain/Adsorb/Defects/SelDyn)
//     and Reactive 4-File VASP Input Studio (INCAR / POSCAR / KPOINTS / POTCAR / submit.sh)
// ============================================================================

(function (global) {
  "use strict";

  const PRESETS = {
    relax_ions: { label: "Ionic Relax (ISIF=2)", tag: "IBRION=2, ISIF=2", apply: (c, a) => Object.assign(c, { ISTART: 0, ICHARG: 2, IBRION: 2, ISIF: 2, NSW: 120, EDIFFG: -0.01, EDIFF: "1E-6", ISMEAR: 0, SIGMA: 0.05, LORBIT: 11, LWAVE: false, LCHARG: true, LOPTICS: false, LCALCPOL: false, LNONCOLLINEAR: false, LSORBIT: false, LHFCALC: false, LDAU: false }) },
    relax_cell: { label: "Cell + Ions (ISIF=3)", tag: "Bulk full relax", apply: (c, a) => Object.assign(c, { ISTART: 0, ICHARG: 2, IBRION: 2, ISIF: a?.is2D ? 4 : 3, NSW: 120, EDIFFG: -0.01, EDIFF: "1E-6", ENCUT: Math.max(c.ENCUT, 520), ISMEAR: 0, SIGMA: 0.05, LWAVE: false, LCHARG: true, LOPTICS: false, LCALCPOL: false, LNONCOLLINEAR: false, LSORBIT: false, LHFCALC: false }) },
    static_scf: { label: "Static SCF (NSW=0)", tag: "High-accuracy E0", apply: (c) => Object.assign(c, { ISTART: 0, ICHARG: 2, IBRION: -1, NSW: 0, EDIFF: "1E-7", ISMEAR: -5, SIGMA: 0.05, LORBIT: 11, LWAVE: true, LCHARG: true, LOPTICS: false, LCALCPOL: false }) },
    band_str:   { label: "Band Structure", tag: "ICHARG=11 Line-mode", apply: (c) => { Object.assign(c, { ISTART: 1, ICHARG: 11, IBRION: -1, NSW: 0, EDIFF: "1E-6", ISMEAR: 0, SIGMA: 0.05, LORBIT: 11, LWAVE: false, LCHARG: false }); c.kMode = "line"; } },
    dense_dos:  { label: "Dense DOS / PDOS", tag: "NEDOS=3001, ISMEAR=-5", apply: (c) => Object.assign(c, { ISTART: 1, ICHARG: 11, IBRION: -1, NSW: 0, EDIFF: "1E-6", ISMEAR: -5, NEDOS: 3001, LORBIT: 11, LWAVE: false, LCHARG: false }) },
    soc_mag:    { label: "SOC + Magnetism", tag: "LSORBIT=.TRUE. vasp_ncl", apply: (c) => Object.assign(c, { ISPIN: 2, LNONCOLLINEAR: true, LSORBIT: true, SAXIS: "0 0 1", GGA_COMPAT: false, ISYM: -1, LORBIT: 11, IBRION: -1, NSW: 0, EDIFF: "1E-7", ISMEAR: 0, SIGMA: 0.03 }) },
    dft_u:      { label: "DFT+U (Dudarev)", tag: "LDAU=.TRUE. (Type 2)", apply: (c) => Object.assign(c, { ISPIN: 2, LDAU: true, LDAUTYPE: 2, LMAXMIX: 4, IBRION: 2, ISIF: 2, NSW: 100, LORBIT: 11 }) },
    hse06:      { label: "HSE06 Hybrid", tag: "HFSCREEN=0.2, AEXX=0.25", apply: (c) => Object.assign(c, { LHFCALC: true, HFSCREEN: 0.2, AEXX: 0.25, ALGO: "Damped", TIME: 0.4, PRECFOCK: "Fast", IBRION: -1, NSW: 0, EDIFF: "1E-6", ISMEAR: 0, SIGMA: 0.05 }) },
    optics:     { label: "Optical Spectra", tag: "LOPTICS=.TRUE., NBANDS×3", apply: (c) => Object.assign(c, { LOPTICS: true, CSHIFT: 0.1, NEDOS: 2001, IBRION: -1, NSW: 0, ISMEAR: 0, SIGMA: 0.05, EDIFF: "1E-7" }) },
    berry_pol:  { label: "Berry Polarization", tag: "LCALCPOL=.TRUE.", apply: (c) => Object.assign(c, { LCALCPOL: true, IBRION: -1, NSW: 0, ISMEAR: 0, SIGMA: 0.02, EDIFF: "1E-7", DIPOL: "0.5 0.5 0.5" }) },
    elastic:    { label: "Elastic Tensor Cij", tag: "IBRION=6, ISIF=3, NFREE=2", apply: (c) => Object.assign(c, { IBRION: 6, ISIF: 3, NFREE: 2, POTIM: 0.015, NSW: 1, EDIFF: "1E-7", ENCUT: Math.max(c.ENCUT, 550), ISMEAR: 0, SIGMA: 0.05 }) },
    aimd_nvt:   { label: "AIMD (NVT 300K)", tag: "IBRION=0, SMASS=0", apply: (c) => Object.assign(c, { IBRION: 0, ISIF: 2, NSW: 2000, POTIM: 1.5, TEBEG: 300, TEEND: 300, SMASS: 0, MDALGO: 2, ISYM: 0, EDIFF: "1E-5", ISMEAR: 0, SIGMA: 0.05, LWAVE: false, LCHARG: false }) }
  };

  function makeDefaultConfig() {
    return {
      preset: "relax_ions",
      SYSTEM: "Janus MoSSe 2D Monolayer",
      PREC: "Accurate",
      ENCUT: 500,
      ALGO: "Normal",
      EDIFF: "1E-6",
      NELM: 120,
      ISMEAR: 0,
      SIGMA: 0.05,
      ISYM: 2,
      LREAL: "False",
      ISTART: 0,
      ICHARG: 2,
      NELECT_DELTA: 0,
      NEDOS: 2001,
      LORBIT: 11,
      LWAVE: false,
      LCHARG: true,
      LVTOT: false,
      LVHAR: false,
      ISPIN: 1,
      LNONCOLLINEAR: false,
      LSORBIT: false,
      SAXIS: "0 0 1",
      GGA_COMPAT: true,
      LDAU: false,
      LDAUTYPE: 2,
      LMAXMIX: 4,
      hubbardU: {},
      IVDW: 12,
      EFIELD: 0,
      LDIPOL: false,
      IDIPOL: 3,
      DIPOL: "0.5 0.5 0.5",
      LHFCALC: false,
      HFSCREEN: 0.2,
      AEXX: 0.25,
      TIME: 0.4,
      PRECFOCK: "Fast",
      LOPTICS: false,
      CSHIFT: 0.1,
      LCALCPOL: false,
      IBRION: 2,
      ISIF: 2,
      NSW: 120,
      EDIFFG: -0.01,
      POTIM: 0.5,
      TEBEG: 300,
      TEEND: 300,
      SMASS: 0,
      MDALGO: 2,
      NFREE: 2,
      NCORE: 4,
      KPAR: 1,
      kMode: "gamma", // gamma | mp | spacing | line
      kMesh: [12, 12, 1],
      kSpacing: 0.03,
      kShift: [0, 0, 0],
      kLinePts: 30,
      kPath: [],
      xcFamily: "PAW_PBE",
      potVariants: {},
      potcarLocalFiles: {},
      hpcScheduler: "slurm",
      hpcNodes: 1,
      hpcCores: 32,
      hpcWalltime: "24:00:00",
      hpcPartition: "normal"
    };
  }

  const STATE = {
    initialized: false,
    sidebarMode: "tree", // "tree" | "runs"
    activeStagePane: "builder", // builder | electronic | transport | optics | aimd | magelastic | potential | chdiff | convergence | input | multirun
    activeVestaDock: "style", // style | cell | strain | adsorb | objects
    activeVestaBottom: "output", // output | coords | export
    activeInputSubtab: "electronic", // electronic | magnetism | vdw | ionic | kpoints | potcar
    activeCodeTab: "INCAR", // INCAR | POSCAR | KPOINTS | POTCAR | submit.sh | RAW
    dataset: null,
    struct: null,
    origStruct: null,
    undoStack: [],
    redoStack: [],
    config: makeDefaultConfig(),
    viewer: null,
    logLines: [],
    loadedRuns: [], // [{ id, name, folderPath, dataset }]
    multiRuns: [], // [{ name, paramLabel, paramVal, e0, gap, mag, phi }]
    strainRefStruct: null,
    strainMode: "biaxial",
    strainPct: 0,
    strainPoisson: 0,
    strainZMode: "cell_c",
    strainShearKind: "pure",
    strainCustom: { exx: 0, eyy: 0, ezz: 0, gxy: 0, gxz: 0, gyz: 0 },
    strainLivePreview: true,
    adsorbSites: [],
    trajPlaying: false,
    trajTimer: null,
    trajFrameIdx: 0,
    chgParts: { ab: null, a: null, b: null },
    rawFileSelected: "OUTCAR"
  };

  function _esc(s) {
    return String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  function appendLog(msg) {
    const ts = new Date().toTimeString().slice(0, 8);
    STATE.logLines.push(`[${ts}] ${msg}`);
    if (STATE.logLines.length > 180) STATE.logLines.shift();
    const pre = document.getElementById("vaspan-log-output-pre");
    if (pre) {
      pre.textContent = STATE.logLines.join("\n");
      pre.scrollTop = pre.scrollHeight;
    }
  }

  function toast(msg, type = "info") {
    if (typeof global.showToast === "function") global.showToast(msg, type);
  }

  // ---------- Reactive VASP File Generators (INCAR, KPOINTS, POTCAR, submit.sh) ----------
  function computeTotalNelect(struct, cfg) {
    const paw = global.VASPAN_PAW_DATA;
    const S = global.VASPAN_STRUCT;
    if (!struct || !S) return 0;
    const sp = S.getSpeciesSummary(struct);
    let base = 0;
    sp.order.forEach(el => {
      const info = paw ? paw.getPawInfo(el, cfg.xcFamily) : { zval: 4 };
      base += (info.zval || 4) * sp.counts[el];
    });
    return base + (Number(cfg.NELECT_DELTA) || 0);
  }

  function computeRecommendedEncut(struct, cfg) {
    const paw = global.VASPAN_PAW_DATA;
    const S = global.VASPAN_STRUCT;
    if (!struct || !S) return 500;
    const sp = S.getSpeciesSummary(struct);
    let maxE = 250;
    sp.order.forEach(el => {
      const info = paw ? paw.getPawInfo(el, cfg.xcFamily) : { enmax: 300 };
      if ((info.enmax || 300) > maxE) maxE = info.enmax;
    });
    return Math.ceil((maxE * 1.3) / 10) * 10;
  }

  function generateIncar() {
    const S = global.VASPAN_STRUCT;
    const paw = global.VASPAN_PAW_DATA;
    const c = STATE.config;
    const st = STATE.struct;
    const sp = st ? S.getSpeciesSummary(st) : { order: [], counts: {}, formula: "Structure" };
    const b = v => (v ? ".TRUE." : ".FALSE.");
    const lines = [
      `# VASP INCAR — Generated by VaspAn Studio (${c.preset})`,
      `SYSTEM = ${c.SYSTEM || sp.formula}`,
      ``,
      `# --- Start & Electronic Minimization ---`,
      `ISTART = ${c.ISTART}`,
      `ICHARG = ${c.ICHARG}`,
      `PREC   = ${c.PREC}`,
      `ENCUT  = ${c.ENCUT}`,
      `ALGO   = ${c.ALGO}`,
      `EDIFF  = ${c.EDIFF}`,
      `NELM   = ${c.NELM}`,
      `ISMEAR = ${c.ISMEAR}`,
      `SIGMA  = ${c.SIGMA}`,
      `LREAL  = ${c.LREAL}`,
      `ISYM   = ${c.ISYM}`
    ];
    if (Math.abs(Number(c.NELECT_DELTA) || 0) > 1e-6) {
      lines.push(`NELECT = ${computeTotalNelect(st, c).toFixed(4)}   # Charged cell (${c.NELECT_DELTA > 0 ? "+" : ""}${c.NELECT_DELTA} e)`);
    }
    lines.push(``, `# --- Output & Projection ---`, `LORBIT = ${c.LORBIT}`, `NEDOS  = ${c.NEDOS}`, `LWAVE  = ${b(c.LWAVE)}`, `LCHARG = ${b(c.LCHARG)}`);
    if (c.LVTOT) lines.push(`LVTOT  = .TRUE.`);
    if (c.LVHAR) lines.push(`LVHAR  = .TRUE.`);

    // Magnetism, SOC, DFT+U
    if (c.ISPIN === 2 || c.LNONCOLLINEAR || c.LSORBIT || c.LDAU) {
      lines.push(``, `# --- Magnetism, Spin-Orbit Coupling & DFT+U ---`);
      if (c.LNONCOLLINEAR || c.LSORBIT) {
        lines.push(`LNONCOLLINEAR = .TRUE.`);
        lines.push(`LSORBIT       = ${b(c.LSORBIT)}`);
        lines.push(`SAXIS         = ${c.SAXIS || "0 0 1"}`);
        lines.push(`GGA_COMPAT    = ${b(c.GGA_COMPAT)}`);
        const m3 = st ? st.atoms.map(a => `0 0 ${(a.mag != null ? a.mag : (paw ? paw.getPawInfo(a.el).defaultMag : 0))}`).join("  ") : "0 0 0";
        lines.push(`MAGMOM = ${m3}`);
      } else if (c.ISPIN === 2) {
        lines.push(`ISPIN  = 2`);
        const m1 = sp.order.map(el => `${sp.counts[el]}*${paw ? paw.getPawInfo(el).defaultMag : 0}`).join(" ");
        lines.push(`MAGMOM = ${m1}`);
      }
      if (c.LDAU) {
        const lArr = sp.order.map(el => (["Fe", "Co", "Ni", "Mn", "Cr", "V", "Ti", "Mo", "W", "Cu"].includes(el) ? 2 : -1));
        const uArr = sp.order.map((el, i) => (c.hubbardU[el] != null ? c.hubbardU[el] : (lArr[i] === 2 ? 4.0 : 0.0)));
        const jArr = sp.order.map(() => 0.0);
        lines.push(`LDAU     = .TRUE.`, `LDAUTYPE = ${c.LDAUTYPE}`, `LDAUL    = ${lArr.join(" ")}`, `LDAUU    = ${uArr.join(" ")}`, `LDAUJ    = ${jArr.join(" ")}`, `LMAXMIX  = ${c.LMAXMIX}`);
      }
    }

    // vdW & Electric Field / Dipole
    if (Number(c.IVDW) > 0 || Math.abs(Number(c.EFIELD) || 0) > 1e-6 || c.LDIPOL) {
      lines.push(``, `# --- van der Waals & Dipole / E-Field ---`);
      if (Number(c.IVDW) > 0) lines.push(`IVDW   = ${c.IVDW}   # DFT-D3(BJ)`);
      if (Math.abs(Number(c.EFIELD) || 0) > 1e-6) lines.push(`EFIELD = ${c.EFIELD}`);
      if (c.LDIPOL) {
        lines.push(`LDIPOL = .TRUE.`, `IDIPOL = ${c.IDIPOL}`, `DIPOL  = ${c.DIPOL}`);
      }
    }

    // Hybrid / Optics / Berry Polarization
    if (c.LHFCALC) {
      lines.push(``, `# --- HSE06 Hybrid Functional ---`, `LHFCALC  = .TRUE.`, `HFSCREEN = ${c.HFSCREEN}`, `AEXX     = ${c.AEXX}`, `TIME     = ${c.TIME}`, `PRECFOCK = ${c.PRECFOCK}`);
    }
    if (c.LOPTICS) {
      lines.push(``, `# --- Frequency-Dependent Optical Dielectric ---`, `LOPTICS = .TRUE.`, `CSHIFT  = ${c.CSHIFT}`);
    }
    if (c.LCALCPOL) {
      lines.push(``, `# --- Berry-Phase Polarization ---`, `LCALCPOL = .TRUE.`, `DIPOL    = ${c.DIPOL}`);
    }

    // Ionic Relaxation / AIMD / Elastic
    lines.push(``, `# --- Ionic Relaxation / Dynamics ---`, `IBRION = ${c.IBRION}`, `NSW    = ${c.NSW}`);
    if (c.IBRION >= 1 && c.IBRION <= 3) lines.push(`ISIF   = ${c.ISIF}`, `EDIFFG = ${c.EDIFFG}`, `POTIM  = ${c.POTIM}`);
    else if (c.IBRION === 0) lines.push(`POTIM  = ${c.POTIM}`, `TEBEG  = ${c.TEBEG}`, `TEEND  = ${c.TEEND}`, `SMASS  = ${c.SMASS}`, `MDALGO = ${c.MDALGO}`);
    else if (c.IBRION === 6) lines.push(`ISIF   = ${c.ISIF}`, `NFREE  = ${c.NFREE}`, `POTIM  = ${c.POTIM}`);

    lines.push(``, `# --- HPC Parallelization ---`, `NCORE  = ${c.NCORE}`, `KPAR   = ${c.KPAR}`);
    return lines.join("\n") + "\n";
  }

  function generateKpoints() {
    const S = global.VASPAN_STRUCT;
    const c = STATE.config;
    const st = STATE.struct;
    if (c.kMode === "line") {
      const pathObj = st ? S.getDefaultHighSymPath(st) : { segments: [] };
      const segs = Array.isArray(c.kPath) && c.kPath.length ? c.kPath : (pathObj.segments || []);
      const lines = [`K-Path for Band Structure (${pathObj.label || "VaspAn"})`, `${c.kLinePts || 30}`, `Line-mode`, `Reciprocal`];
      segs.forEach(seg => {
        const fk = seg.fromK || seg.from || [0, 0, 0];
        const tk = seg.toK || seg.to || [0.5, 0, 0];
        const fl = seg.fromLabel || (typeof seg.from === "string" ? seg.from : "G");
        const tl = seg.toLabel || (typeof seg.to === "string" ? seg.to : "K");
        lines.push(`  ${fk.map(v => Number(v).toFixed(5)).join("  ")}  ! ${fl}`);
        lines.push(`  ${tk.map(v => Number(v).toFixed(5)).join("  ")}  ! ${tl}`, ``);
      });
      return lines.join("\n");
    }
    let mesh = c.kMesh || [8, 8, 1];
    if (c.kMode === "spacing" && st) {
      const ana = S.analyzeStructure(st);
      const spc = Math.max(0.005, Number(c.kSpacing) || 0.03);
      mesh = [
        Math.max(1, Math.ceil(1 / (ana.params.a * spc))),
        Math.max(1, Math.ceil(1 / (ana.params.b * spc))),
        ana.is2D ? 1 : Math.max(1, Math.ceil(1 / (ana.params.c * spc)))
      ];
    }
    const modeTitle = c.kMode === "mp" ? "Monkhorst-Pack" : "Gamma";
    return `Automatic k-mesh (${c.kMode === "spacing" ? `spacing ${c.kSpacing} A^-1` : modeTitle})\n0\n${modeTitle}\n  ${mesh[0]}  ${mesh[1]}  ${mesh[2]}\n  ${c.kShift[0]}  ${c.kShift[1]}  ${c.kShift[2]}\n`;
  }

  function generatePotcarScript() {
    const S = global.VASPAN_STRUCT;
    const paw = global.VASPAN_PAW_DATA;
    const st = STATE.struct;
    const c = STATE.config;
    const sp = st ? S.getSpeciesSummary(st) : { order: [] };
    const fam = c.xcFamily === "PAW_LDA" ? "potpaw_LDA" : "potpaw_PBE";
    const paths = sp.order.map(el => {
      const info = paw ? paw.getPawInfo(el, c.xcFamily) : { rec: el };
      const chosen = c.potVariants[el] || info.rec || el;
      return `"$VASP_PP_PATH/${fam}/${chosen}/POTCAR"`;
    });
    const rows = sp.order.map(el => {
      const info = paw ? paw.getPawInfo(el, c.xcFamily) : { rec: el, zval: 4, enmax: 300 };
      const chosen = c.potVariants[el] || info.rec || el;
      return `#   ${el.padEnd(3)} -> ${chosen.padEnd(10)} (ZVAL=${info.zval}, ENMAX=${info.enmax} eV)`;
    });
    return `#!/usr/bin/env bash\n# License-Safe VASP POTCAR Assembly Script (${c.xcFamily})\n# Species order matches POSCAR exactly:\n${rows.join("\n")}\n\nVASP_PP_PATH="\${VASP_PP_PATH:-/opt/vasp/potentials}"\ncat ${paths.join(" \\\n    ")} > POTCAR\necho "Generated POTCAR for: ${sp.order.join(" ")}"\ngrep TITEL POTCAR\n`;
  }

  function generateSubmitScript() {
    const c = STATE.config;
    const exe = (c.LNONCOLLINEAR || c.LSORBIT) ? "vasp_ncl" : ((c.kMesh?.[0] === 1 && c.kMesh?.[1] === 1 && c.kMesh?.[2] === 1 && c.kMode !== "line") ? "vasp_gam" : "vasp_std");
    if (c.hpcScheduler === "pbs") {
      return `#!/bin/bash\n#PBS -N ${(c.SYSTEM || "vasp_job").replace(/\s+/g, "_")}\n#PBS -l nodes=${c.hpcNodes}:ppn=${c.hpcCores}\n#PBS -l walltime=${c.hpcWalltime}\n#PBS -q ${c.hpcPartition}\ncd "$PBS_O_WORKDIR"\nmpirun -np ${c.hpcNodes * c.hpcCores} ${exe} > vasp.out 2>&1\n`;
    }
    return `#!/bin/bash\n#SBATCH --job-name=${(c.SYSTEM || "vasp_job").replace(/\s+/g, "_")}\n#SBATCH --nodes=${c.hpcNodes}\n#SBATCH --ntasks-per-node=${c.hpcCores}\n#SBATCH --time=${c.hpcWalltime}\n#SBATCH --partition=${c.hpcPartition}\n\nmodule load vasp\nsrun ${exe} > vasp.out 2>&1\n`;
  }

  // ---------- Pre-Flight VASP Physics Linter (8 Rules + 1-Click Auto-Fix) ----------
  function runLinter() {
    const S = global.VASPAN_STRUCT;
    const st = STATE.struct;
    const c = STATE.config;
    if (!st || !S) return [];
    const ana = S.analyzeStructure(st);
    const issues = [];
    const recEncut = computeRecommendedEncut(st, c);

    if (ana.is2D && c.IBRION >= 1 && c.IBRION <= 3 && Number(c.ISIF) === 3) {
      issues.push({ id: "isif3_2d", sev: "error", title: "ISIF=3 on 2D Vacuum Slab", msg: "ISIF=3 collapses the vacuum axis c on 2D slabs! Use ISIF=2 (fixed cell) or ISIF=4 (fixed volume).", fix: () => { c.ISIF = 2; } });
    }
    const kProd = (c.kMesh?.[0] || 1) * (c.kMesh?.[1] || 1) * (c.kMesh?.[2] || 1);
    if (Number(c.ISMEAR) === -5 && (c.kMode === "line" || kProd < 4 || c.kMesh.some(k => k < 2))) {
      issues.push({ id: "ismear5_lowk", sev: "error", title: "ISMEAR=-5 Requires Dense 3D k-Mesh", msg: "Tetrahedron method (ISMEAR=-5) crashes on Line-mode band paths or sparse/2D k-meshes. Switch to Gaussian smearing (ISMEAR=0).", fix: () => { c.ISMEAR = 0; c.SIGMA = 0.05; } });
    }
    if (Math.abs(Number(c.EFIELD) || 0) > 1e-6 && (!c.LDIPOL || Number(c.IDIPOL) < 1)) {
      issues.push({ id: "efield_nodipol", sev: "error", title: "EFIELD Set Without Dipole Correction", msg: "Applied electric field requires LDIPOL=.TRUE. and IDIPOL=3 (slab normal) to prevent unphysical periodic potential sawtooth.", fix: () => { c.LDIPOL = true; c.IDIPOL = 3; } });
    }
    if (String(c.LREAL).toLowerCase() === "auto" && st.atoms.length < 20) {
      issues.push({ id: "lreal_small", sev: "warn", title: "LREAL=Auto on Small Unit Cell", msg: `Cell has only ${st.atoms.length} atoms (<20). Real-space projection reduces force accuracy; use LREAL=.FALSE.`, fix: () => { c.LREAL = "False"; } });
    }
    if (Number(c.ENCUT) < recEncut) {
      issues.push({ id: "encut_low", sev: "warn", title: `ENCUT Below 1.3×ENMAX (${recEncut} eV)`, msg: `Current ENCUT=${c.ENCUT} eV is below recommended 1.3×max(ENMAX)=${recEncut} eV for Pulay-stress-free accuracy.`, fix: () => { c.ENCUT = recEncut; } });
    }
    if (c.LSORBIT && Number(c.ISYM) >= 0) {
      issues.push({ id: "soc_isym", sev: "warn", title: "SOC Active With Symmetry On (ISYM≥0)", msg: "Spin-orbit coupling breaks crystal symmetries depending on SAXIS. Set ISYM=-1 and use vasp_ncl.", fix: () => { c.ISYM = -1; c.LNONCOLLINEAR = true; } });
    }
    if (c.kMode === "line" && Number(c.ICHARG) !== 11) {
      issues.push({ id: "band_icharg", sev: "warn", title: "Line-Mode Band Path Without ICHARG=11", msg: "Non-self-consistent band structure runs require ICHARG=11 reading converged CHGCAR.", fix: () => { c.ICHARG = 11; c.NSW = 0; c.IBRION = -1; } });
    }
    if (ana.is2D && c.kMode !== "line" && (c.kMesh?.[2] || 1) > 1) {
      issues.push({ id: "kmesh_2d_z", sev: "warn", title: "2D Vacuum Slab With N_z > 1 k-Points", msg: `Detected ${ana.vacuumAng.toFixed(1)} Å vacuum along c. Set k_z = 1 to avoid wasting HPC compute.`, fix: () => { c.kMesh[2] = 1; } });
    }
    return issues;
  }

  function autoFixLint(id) {
    const issues = runLinter();
    const target = id ? issues.filter(x => x.id === id) : issues;
    target.forEach(x => { if (typeof x.fix === "function") x.fix(); });
    renderInputControls();
    refreshAllOutputs();
    appendLog(`✅ Pre-Flight Linter auto-fixed ${target.length} issue(s).`);
  }

  // ---------- Structure Mutation & Undo/Redo Pipeline ----------
  function commitStructure(newStruct, logMsg = "", opts = {}) {
    const S = global.VASPAN_STRUCT;
    if (!newStruct) return;
    if (STATE.struct && !opts.skipUndo) {
      STATE.undoStack.push(S.cloneStruct(STATE.struct));
      if (STATE.undoStack.length > 30) STATE.undoStack.shift();
      STATE.redoStack = [];
    }
    STATE.struct = S.normalizeStructure(newStruct);
    if (STATE.dataset) {
      STATE.dataset.struct = STATE.struct;
      STATE.dataset.formula = S.getSpeciesSummary(STATE.struct).formula;
    }
    if (!opts.keepStrainRef) {
      STATE.strainRefStruct = S.cloneStruct(STATE.struct);
      STATE.strainPct = 0;
    }
    const ana = S.analyzeStructure(STATE.struct);
    STATE.config.SYSTEM = STATE.struct.comment || ana.species.formula;
    const hp = S.getDefaultHighSymPath(ana);
    STATE.config.kPath = (hp && hp.segments) ? hp.segments : [];
    if (ana.is2D) STATE.config.kMesh[2] = 1;

    syncViewerWithStructure({ fit: !!opts.fit });
    syncAllDockDisplays();
    refreshAllOutputs();
    if (logMsg) appendLog(logMsg);
  }

  function syncViewerWithStructure(opts = {}) {
    if (!STATE.viewer || !STATE.struct) return;
    const S = global.VASPAN_STRUCT;
    const siteType = document.getElementById("vaspan-ads-site-type")?.value || "top";
    const side = document.getElementById("vaspan-ads-side")?.value || "top";
    STATE.adsorbSites = S.detectAdsorptionSites(STATE.struct, siteType, side);
    const out = STATE.dataset?.outcar;
    const magArr = out?.magSites?.z?.length ? out.magSites.z.map(r => r.tot) : STATE.struct.atoms.map(a => a.mag || 0);
    const forces = out?.lastForces || [];
    STATE.viewer.setStructure(STATE.struct, {
      fit: !!opts.fit,
      magmoms: magArr,
      forces,
      chgdiff: STATE.dataset?.chgdiff || null,
      adsorptionSites: STATE.adsorbSites
    });
    update3DLegendAndHud();
    renderAdsorptionSitesDropdown();
  }

  function update3DLegendAndHud() {
    const S = global.VASPAN_STRUCT;
    const V3 = global.VASPAN_VIEWER3D;
    const paw = global.VASPAN_PAW_DATA;
    if (!STATE.struct || !S) return;
    const sp = S.getSpeciesSummary(STATE.struct);
    const ana = S.analyzeStructure(STATE.struct);
    const vSt = STATE.viewer?.state;
    const isWhite = !vSt || vSt.bgTheme !== "dark";

    const docLbl = document.getElementById("vaspan-active-doc-label");
    if (docLbl) docLbl.textContent = `📄 ${sp.formula} (${STATE.struct.atoms.length} atoms)`;

    const leg = document.getElementById("vaspan-3d-legend");
    if (leg) {
      leg.style.background = isWhite ? "rgba(255, 255, 255, 0.92)" : "rgba(15, 23, 42, 0.86)";
      leg.style.borderColor = isWhite ? "#cbd5e1" : "#334155";
      leg.style.color = isWhite ? "#0f172a" : "#f8fafc";
      leg.innerHTML = sp.order.map(el => {
        const col = vSt?.customColors?.[el] || (V3 ? V3.getVestaColor(el) : (paw ? paw.getPawInfo(el).color : "#64748b"));
        return `<span style="display:inline-flex;align-items:center;gap:4px;font-weight:700;color:${isWhite ? "#1e293b" : "#f8fafc"};"><span style="width:11px;height:11px;border-radius:50%;background:${col};border:1px solid rgba(15,23,42,0.35);display:inline-block;"></span>${_esc(el)}</span>`;
      }).join("");
    }

    const hud = document.getElementById("vaspan-3d-selection-hud");
    if (hud) {
      hud.style.background = isWhite ? "rgba(255, 255, 255, 0.90)" : "rgba(15, 23, 42, 0.86)";
      hud.style.borderColor = isWhite ? "#cbd5e1" : "#334155";
      hud.style.color = isWhite ? "#334155" : "#e2e8f0";
      const tool = vSt?.tool || "rotate";
      const sel = vSt ? Array.from(vSt.selectedIndices) : [];
      const stats = vSt?.lastStats || {};
      const atomsN = stats.atomsCount || STATE.struct.atoms.length;
      const bondsN = stats.bondsCount || 0;

      if (tool === "distance") {
        const n = (vSt.measurePick || []).length;
        hud.innerHTML = `📏 <strong>Distance Tool:</strong> ${n === 0 ? "Click 1st atom" : "Click 2nd atom"} (${(vSt.measurements || []).filter(m => m.type === "distance").length} measured)`;
      } else if (tool === "angle") {
        const n = (vSt.measurePick || []).length;
        hud.innerHTML = `📐 <strong>Bond Angle Tool:</strong> ${n === 0 ? "Click 1st atom" : (n === 1 ? "Click vertex (2nd) atom" : "Click 3rd atom")} (${(vSt.measurements || []).filter(m => m.type === "angle").length} measured)`;
      } else if (tool === "adsorb") {
        const adsSp = document.getElementById("vaspan-ads-species")?.value || "H";
        hud.innerHTML = `🎯 <strong>Click-to-Adsorb:</strong> Click surface atom to place <strong>${_esc(adsSp)}</strong>`;
      } else if (tool === "delete") {
        hud.innerHTML = `🗑️ <strong>Click-to-Delete:</strong> Click any atom to create a vacancy defect`;
      } else if (sel.length === 1) {
        const a = STATE.struct.atoms[sel[0]];
        const c = S.fracToCart(STATE.struct.lattice, a.frac);
        hud.innerHTML = `Selected <strong>#${sel[0] + 1} ${_esc(a.el)}${sel[0] + 1}</strong> (${a.frac.map(v => v.toFixed(4)).join(", ")}) • (${c.map(v => v.toFixed(2)).join(", ")} Å)`;
      } else if (sel.length === 2) {
        const a1 = STATE.struct.atoms[sel[0]], a2 = STATE.struct.atoms[sel[1]];
        const c1 = S.fracToCart(STATE.struct.lattice, a1.frac), c2 = S.fracToCart(STATE.struct.lattice, a2.frac);
        const dist = S.vNorm(S.vSub(c1, c2));
        hud.innerHTML = `<strong>${_esc(a1.el)}${sel[0] + 1} – ${_esc(a2.el)}${sel[1] + 1}</strong> • Distance d = <strong>${dist.toFixed(4)} Å</strong>`;
      } else if (sel.length > 2) {
        hud.innerHTML = `Selected <strong>${sel.length}</strong> atoms: ${sel.slice(0, 6).map(i => `${_esc(STATE.struct.atoms[i]?.el)}${i + 1}`).join(", ")}${sel.length > 6 ? "…" : ""}`;
      } else if (tool === "select") {
        hud.innerHTML = `⬚ <strong>Box Select:</strong> Drag box to multi-select • Shift+Click to add`;
      } else {
        hud.innerHTML = `View: <strong>${_esc(vSt?.currentAxisPreset || "a")}</strong> • <strong>${atomsN}</strong> atoms, <strong>${bondsN}</strong> bonds`;
      }
    }

    const statLine = document.getElementById("vaspan-status-summary-line");
    if (statLine) statLine.textContent = `${sp.formula} | ${STATE.struct.atoms.length} atoms | ${ana.crystalSystem} | a=${ana.params.a.toFixed(3)}, c=${ana.params.c.toFixed(3)} Å | V=${ana.volume.toFixed(1)} Å³`;
  }

  // ---------- Load Demo Project OR Real Local Folder / Files ----------
  function loadDemo(demoId = "janus_mosse_2d") {
    const P = global.VASPAN_PARSERS;
    const S = global.VASPAN_STRUCT;
    if (!P || !S) return;
    stopTrajPlayback();
    const ds = P.buildVaspDemoDataset(demoId);
    STATE.dataset = ds;
    STATE.origStruct = S.cloneStruct(ds.struct);
    STATE.undoStack = [];
    STATE.redoStack = [];
    STATE.config.ISPIN = ds.outcar?.isSpin ? 2 : 1;
    STATE.config.LSORBIT = !!ds.outcar?.isSoc;
    STATE.config.LNONCOLLINEAR = !!ds.outcar?.isSoc;
    STATE.config.ISYM = ds.outcar?.isSoc ? -1 : 2;
    STATE.config.ENCUT = computeRecommendedEncut(ds.struct, STATE.config);
    commitStructure(ds.struct, `✨ Loaded VASP Demo: ${ds.name} (${ds.struct.atoms.length} atoms, E0=${ds.convergence.finalE0.toFixed(4)} eV)`, { fit: true, skipUndo: true });
    updateStatusPill(`Demo Loaded • ${ds.name}`, "#0f766e");
    updateTrajectoryScrubber();
    if (ds.mae) {
      const m1 = document.getElementById("vaspan-mae-e001"), m2 = document.getElementById("vaspan-mae-e100"), m3 = document.getElementById("vaspan-mae-nmag");
      if (m1) m1.value = ds.mae.e001.toFixed(6);
      if (m2) m2.value = ds.mae.e100.toFixed(6);
      if (m3) m3.value = String(ds.mae.nMagAtoms || 1);
    }
    renderRunsSidebar();
    if (STATE.activeStagePane !== "builder" && STATE.activeStagePane !== "input" && global.VASPAN_ANALYSIS) {
      global.VASPAN_ANALYSIS.renderActivePane(STATE.activeStagePane, STATE);
    }
    toast(`Loaded VASP Demo: ${ds.name}`, "success");
  }

  function loadFolderFilesIntoWorkbench({ folderId, folderName, relPath, dirHandle, files, focusFile }) {
    const S = global.VASPAN_STRUCT;
    const P = global.VASPAN_PARSERS;
    if (!S || !P || !files || !files.length) {
      toast(`No readable VASP files found in ${folderName || "folder"}.`, "warning");
      return;
    }
    stopTrajPlayback();
    const byLow = {};
    const rawFiles = {};
    files.forEach(f => {
      byLow[f.name.toLowerCase()] = f;
      rawFiles[f.name] = f.text;
    });

    // 1. Structure priority: CONTCAR -> POSCAR -> *.vasp / *.cif / *.cell / *.xsd / *.xyz
    let struct = STATE.struct;
    const structCand = byLow["contcar"] || byLow["poscar"] || files.find(f => /\.(vasp|cif|cell|xsd|xyz)$/i.test(f.name));
    if (structCand) {
      try { struct = S.parseAnyStructure(structCand.text, structCand.name); } catch (e) { appendLog(`⚠️ Structure parse warning: ${e.message}`); }
    }

    // 2. Parse available VASP outputs cleanly (fault-tolerant for running/partial VASP folders!)
    const safe = (fn) => { try { return fn(); } catch (_) { return null; } };
    const osz = byLow["oszicar"] ? safe(() => P.parseVaspOszicar(byLow["oszicar"].text)) : null;
    const out = byLow["outcar"] ? safe(() => P.parseVaspOutcar(byLow["outcar"].text)) : null;
    const vr = byLow["vasprun.xml"] ? safe(() => P.parseVaspVasprunXml(byLow["vasprun.xml"].text)) : null;
    const efermi = out?.efermi ?? vr?.efermi ?? 0;

    const kptText = byLow["kpoints"] ? byLow["kpoints"].text : "";
    let band = byLow["eigenval"] ? safe(() => P.parseVaspEigenval(byLow["eigenval"].text, kptText, efermi, struct?.lattice)) : null;
    if (band && byLow["procar"]) {
      const pro = safe(() => P.parseVaspProcar(byLow["procar"].text));
      if (pro) band.procar = pro;
    }
    const dos = byLow["doscar"] ? safe(() => P.parseVaspDoscar(byLow["doscar"].text, struct)) : null;
    const locpot = byLow["locpot"] ? safe(() => P.parseVaspGridFile(byLow["locpot"].text, "LOCPOT", efermi)) : null;
    const bader = byLow["acf.dat"] ? safe(() => P.parseVaspBaderAcf(byLow["acf.dat"].text, struct, STATE.config.xcFamily)) : null;
    const chgdiff = (byLow["chgcar"] || byLow["parchg"]) ? safe(() => P.parseVaspGridFile((byLow["chgcar"] || byLow["parchg"]).text, "CHGCAR", 0)) : null;
    const elf = byLow["elfcar"] ? safe(() => P.parseVaspGridFile(byLow["elfcar"].text, "ELFCAR", 0)) : null;
    const phonon = byLow["total_dos.dat"]
      ? safe(() => P.parsePhonopyDos(byLow["total_dos.dat"].text))
      : (byLow["outcar"] ? safe(() => P.parseVaspPhononOutcar(byLow["outcar"].text)) : null);
    const aimd = byLow["xdatcar"] ? safe(() => P.parseVaspXdatcar(byLow["xdatcar"].text, STATE.config.POTIM || 1.0)) : null;
    const optics = vr?.optics || out?.optics || null;

    const sp = struct ? S.getSpeciesSummary(struct) : { formula: folderName || "VASP Run" };
    const convergence = {
      scfSteps: osz?.scfSteps || [],
      ionicSteps: osz?.ionicSteps?.length ? osz.ionicSteps : (out?.ionicEnergies || []).map((e, i) => ({ step: i + 1, F: e, E0: e, dE: 0, mag: null })),
      maxForces: out?.maxForces || [],
      finalE0: osz?.finalE0 ?? (out?.ionicEnergies?.length ? out.ionicEnergies[out.ionicEnergies.length - 1] : null),
      finalMag: osz?.finalMag ?? out?.totalMagZ ?? null
    };

    const ds = {
      id: folderId || `run_${Date.now().toString(36)}`,
      isDemo: false,
      name: folderName || sp.formula,
      relPath: relPath || folderName || "",
      formula: sp.formula,
      struct,
      efermi,
      convergence,
      outcar: out,
      band,
      dos,
      optics,
      locpot,
      bader,
      chgdiff,
      elf,
      phonon,
      eos: STATE.dataset?.eos || null,
      neb: STATE.dataset?.neb || null,
      mae: { e001: convergence.finalE0 ?? 0, e100: convergence.finalE0 ?? 0, nMagAtoms: 1 },
      catalysis: P.buildCatalysisFreeEnergy("oer", 0, 298.15),
      aimd,
      files: rawFiles
    };

    STATE.dataset = ds;
    STATE.origStruct = struct ? S.cloneStruct(struct) : null;
    STATE.undoStack = [];
    STATE.redoStack = [];
    if (struct) commitStructure(struct, `📂 Loaded local VASP folder "${ds.name}" (${files.length} files)`, { fit: true, skipUndo: true });

    // Track in loadedRuns & Multi-Run Comparator
    const existingIdx = STATE.loadedRuns.findIndex(r => r.id === ds.id);
    if (existingIdx >= 0) STATE.loadedRuns[existingIdx] = { id: ds.id, name: ds.name, relPath: ds.relPath, dataset: ds };
    else STATE.loadedRuns.unshift({ id: ds.id, name: ds.name, relPath: ds.relPath, dataset: ds });

    const mrIdx = STATE.multiRuns.findIndex(r => r.name === ds.name);
    const numMatch = String(ds.name).match(/([+-]?\d+\.?\d*)/);
    const mrRow = {
      name: ds.name,
      paramLabel: "Folder Parameter",
      paramVal: numMatch ? parseFloat(numMatch[1]) : STATE.multiRuns.length,
      e0: convergence.finalE0 ?? 0,
      gap: band?.summary?.gap ?? 0,
      mag: out?.totalMagZ ?? convergence.finalMag ?? 0,
      phi: locpot?.phiTop ?? 0
    };
    if (mrIdx >= 0) STATE.multiRuns[mrIdx] = mrRow;
    else STATE.multiRuns.push(mrRow);

    updateStatusPill(`Local Folder • ${ds.name} (${files.length} files)`, "#0369a1");
    updateTrajectoryScrubber();
    renderRunsSidebar();

    // Auto-route to matching pane if a specific file was clicked in Folder Tree
    if (focusFile) {
      const fl = focusFile.toLowerCase();
      if (/^(eigenval|procar|doscar)/.test(fl)) switchStagePane("electronic");
      else if (/^(locpot|acf\.dat)/.test(fl)) switchStagePane("potential");
      else if (/^(chgcar|parchg|elfcar)/.test(fl)) switchStagePane("chdiff");
      else if (/^(total_dos\.dat|band\.yaml|thermal_properties\.yaml)/.test(fl)) switchStagePane("phonon");
      else if (/^(xdatcar)/.test(fl)) switchStagePane("aimd");
      else if (/^(oszicar)/.test(fl)) switchStagePane("convergence");
      else if (/^(incar|kpoints|potcar|outcar|submit)/.test(fl)) {
        STATE.rawFileSelected = focusFile;
        STATE.activeCodeTab = "RAW";
        switchStagePane("input");
      } else switchStagePane("builder");
    } else if (STATE.activeStagePane !== "builder" && STATE.activeStagePane !== "input" && global.VASPAN_ANALYSIS) {
      global.VASPAN_ANALYSIS.renderActivePane(STATE.activeStagePane, STATE);
    }
    toast(`Loaded VASP folder "${ds.name}" (${files.length} files)`, "success");
  }

  async function handleFilesImport(ev) {
    const list = Array.from((ev && ev.target && ev.target.files) || []);
    if (!list.length) return;
    const files = [];
    for (const f of list) {
      if (f.size > 48 * 1024 * 1024) continue;
      files.push({ name: f.name, text: await f.text(), size: f.size });
    }
    const label = files.length === 1 ? files[0].name : `Imported (${files.length} files)`;
    loadFolderFilesIntoWorkbench({ folderId: `imp_${Date.now()}`, folderName: label, relPath: label, files, focusFile: files.length === 1 ? files[0].name : null });
    ev.target.value = "";
  }

  // ---------- 3-File CHGCAR Δρ = ρ_AB - ρ_A - ρ_B Uploader ----------
  async function handleChdiffPartUpload(part, ev) {
    const file = ev?.target?.files?.[0];
    if (!file) return;
    const P = global.VASPAN_PARSERS;
    const text = await file.text();
    const grid = P.parseVaspGridFile(text, "CHGCAR", 0);
    if (!grid) { toast(`Could not parse 3D VASP CHGCAR grid in ${file.name}.`, "error"); return; }
    STATE.chgParts[part] = { name: file.name, grid };
    const pill = document.getElementById(`vaspan-chdiff-lbl-${part}`);
    if (pill) pill.textContent = `${file.name} (${grid.ngx}×${grid.ngy}×${grid.ngz})`;

    if (STATE.chgParts.ab && STATE.chgParts.a && STATE.chgParts.b) {
      try {
        const diff = P.computeChargeDifference(STATE.chgParts.ab.grid, STATE.chgParts.a.grid, STATE.chgParts.b.grid, STATE.struct);
        STATE.dataset.chgdiff = diff;
        if (STATE.viewer) STATE.viewer.setOption("chgdiff", diff);
        global.VASPAN_ANALYSIS.renderChdiffPane(STATE);
        toast("✅ Computed exact Δρ = ρ(AB) − ρ(A) − ρ(B)!", "success");
      } catch (e) {
        toast(e.message, "error");
      }
    } else if (part === "ab") {
      STATE.dataset.chgdiff = grid;
      if (STATE.viewer) STATE.viewer.setOption("chgdiff", grid);
      global.VASPAN_ANALYSIS.renderChdiffPane(STATE);
      toast(`Loaded ${file.name} grid — upload A and B for exact difference Δρ.`, "info");
    }
    ev.target.value = "";
  }

  // ---------- KPI, Sidebar, Coordinates Table, Objects & Code Preview Updates ----------
  function updateStatusPill(text, color = "#0f766e") {
    const el = document.getElementById("vaspan-status-pill");
    if (!el) return;
    el.innerHTML = `<span class="castep-pulse-dot" style="background:${color};"></span>${_esc(text)}`;
  }

  function refreshAllOutputs() {
    const S = global.VASPAN_STRUCT;
    const ds = STATE.dataset;
    const st = STATE.struct;
    if (!st || !S) return;
    const ana = S.analyzeStructure(st);
    const sp = ana.species;
    const issues = runLinter();
    const errCnt = issues.filter(i => i.sev === "error").length;

    // 4 Top KPI Cards
    const setTxt = (id, v) => { const e = document.getElementById(id); if (e) e.textContent = v; };
    setTxt("vaspan-kpi-project", ds?.name || sp.formula);
    setTxt("vaspan-kpi-project-sub", ds?.isDemo ? "Built-in Full VASP Demo Dataset" : `${Object.keys(ds?.files || {}).length} loaded files • ${STATE.config.preset}`);
    setTxt("vaspan-kpi-formula", `${sp.formula} (${st.atoms.length} atoms)`);
    setTxt("vaspan-kpi-lattice", `a=${ana.params.a.toFixed(2)}, b=${ana.params.b.toFixed(2)}, c=${ana.params.c.toFixed(2)} Å • ${ana.is2D ? `2D (${ana.vacuumAng.toFixed(1)} Å vac)` : ana.crystalSystem}`);

    const e0 = ds?.convergence?.finalE0;
    const gap = ds?.band?.summary?.gap;
    setTxt("vaspan-kpi-energy", e0 != null ? `${e0.toFixed(4)} eV` : `NELECT=${computeTotalNelect(st, STATE.config).toFixed(0)} e⁻`);
    setTxt("vaspan-kpi-bandgap", gap != null ? `E_g = ${gap.toFixed(3)} eV (${ds.band.summary.isMetallic ? "Metallic" : (ds.band.summary.isDirect ? "Direct" : "Indirect")}) • E_F = ${(ds.efermi ?? 0).toFixed(2)} eV` : `ENCUT=${STATE.config.ENCUT} eV • ${STATE.config.xcFamily}`);

    const mag = ds?.outcar?.totalMagZ ?? ds?.convergence?.finalMag;
    const fMax = ds?.convergence?.maxForces?.length ? ds.convergence.maxForces[ds.convergence.maxForces.length - 1] : null;
    setTxt("vaspan-kpi-mag", mag != null ? `${mag.toFixed(2)} µB` : "Non-magnetic");
    setTxt("vaspan-kpi-linter", `${fMax != null ? `|F|max=${fMax.toFixed(4)} eV/Å • ` : ""}${issues.length === 0 ? "Linter: Ready ✅" : `Linter: ${errCnt} err / ${issues.length} total`}`);

    renderCoordinatesTable();
    renderObjectsDock();
    renderLinterBox();
    renderCodePreview();
  }

  function syncAllDockDisplays() {
    const S = global.VASPAN_STRUCT;
    if (!STATE.struct || !S) return;
    const p = S.latticeToCellParams(STATE.struct.lattice);
    const setVal = (id, v) => { const e = document.getElementById(id); if (e) e.value = v; };
    setVal("vaspan-lat-a", p.a.toFixed(3));
    setVal("vaspan-lat-b", p.b.toFixed(3));
    setVal("vaspan-lat-c", p.c.toFixed(3));
    setVal("vaspan-lat-alpha", p.alpha.toFixed(2));
    setVal("vaspan-lat-beta", p.beta.toFixed(2));
    setVal("vaspan-lat-gamma", p.gamma.toFixed(2));
    updateStrainDockUI();
  }

  function renderCoordinatesTable() {
    const tbody = document.getElementById("vaspan-atoms-tbody");
    const badge = document.getElementById("vaspan-atoms-count-badge");
    const S = global.VASPAN_STRUCT;
    if (!tbody || !STATE.struct || !S) return;
    if (badge) badge.textContent = `${STATE.struct.atoms.length} atoms`;
    const forces = STATE.dataset?.outcar?.lastForces || [];
    const mags = STATE.dataset?.outcar?.magSites?.z || [];
    const sel = STATE.viewer ? STATE.viewer.state.selectedIndices : new Set();

    tbody.innerHTML = STATE.struct.atoms.map((a, i) => {
      const c = S.fracToCart(STATE.struct.lattice, a.frac);
      const sd = a.sd || [true, true, true];
      const fVal = forces[i] ? forces[i].fmag.toFixed(4) : "—";
      const mVal = mags[i] ? mags[i].tot.toFixed(2) : (a.mag ? a.mag.toFixed(2) : "0.00");
      return `<tr style="${sel.has(i) ? "background:#fff7ed;" : ""}">
        <td><input type="checkbox" ${sel.has(i) ? "checked" : ""} onchange="VASPAN_APP.toggleAtomRowSelect(${i}, this.checked)"/></td>
        <td>${i + 1}</td>
        <td><strong>${_esc(a.el)}</strong></td>
        <td>${_esc(a.el)}${i + 1}</td>
        <td>${a.frac[0].toFixed(5)}</td>
        <td>${a.frac[1].toFixed(5)}</td>
        <td>${a.frac[2].toFixed(5)}</td>
        <td>${c[0].toFixed(4)}</td>
        <td>${c[1].toFixed(4)}</td>
        <td>${c[2].toFixed(4)}</td>
        <td>${fVal}</td>
        <td>${mVal}</td>
        <td style="white-space:nowrap;">
          <label title="Relax X"><input type="checkbox" ${sd[0] ? "checked" : ""} onchange="VASPAN_APP.toggleAtomSelDyn(${i}, 0, this.checked)"/>T</label>
          <label title="Relax Y"><input type="checkbox" ${sd[1] ? "checked" : ""} onchange="VASPAN_APP.toggleAtomSelDyn(${i}, 1, this.checked)"/>T</label>
          <label title="Relax Z"><input type="checkbox" ${sd[2] ? "checked" : ""} onchange="VASPAN_APP.toggleAtomSelDyn(${i}, 2, this.checked)"/>T</label>
        </td>
        <td><button type="button" class="castep-link-btn" style="color:#dc2626;" onclick="VASPAN_APP.deleteAtom(${i})" title="Delete atom">✕</button></td>
      </tr>`;
    }).join("");
  }

  function renderObjectsDock() {
    const el = document.getElementById("vaspan-objects-elements-list");
    const S = global.VASPAN_STRUCT;
    const V3 = global.VASPAN_VIEWER3D;
    const paw = global.VASPAN_PAW_DATA;
    if (!el || !STATE.struct || !S) return;
    const sp = S.getSpeciesSummary(STATE.struct);
    el.innerHTML = sp.order.map(sym => {
      const defCol = V3 ? V3.getVestaColor(sym) : (paw ? paw.getPawInfo(sym, STATE.config.xcFamily).color : "#64748b");
      const col = STATE.viewer?.state.customColors[sym] || defCol;
      const hidden = !!STATE.viewer?.state.hiddenElements[sym];
      const rScale = STATE.viewer?.state.customRadii[sym] ?? 1.0;
      return `<div style="display:flex;align-items:center;gap:6px;padding:5px 6px;border:1px solid #e2e8f0;border-radius:6px;background:#fff;">
        <input type="checkbox" ${hidden ? "" : "checked"} onchange="VASPAN_APP.toggleElementVis('${sym}', this.checked)" title="Show/hide ${sym}"/>
        <input type="color" value="${col}" style="width:24px;height:22px;border:none;padding:0;cursor:pointer;" onchange="VASPAN_APP.setElementColor('${sym}', this.value)"/>
        <strong style="font-size:12px;min-width:26px;">${sym}</strong>
        <span style="font-size:10.5px;color:#64748b;">×${sp.counts[sym]}</span>
        <input type="number" step="0.1" min="0.3" max="2.0" value="${rScale.toFixed(1)}" class="vesta-dock-input" style="width:48px;margin-left:auto;" title="Radius multiplier" onchange="VASPAN_APP.setElementRadius('${sym}', this.value)"/>
      </div>`;
    }).join("");
  }

  function renderAdsorptionSitesDropdown() {
    const sel = document.getElementById("vaspan-ads-site-select");
    if (!sel) return;
    sel.innerHTML = STATE.adsorbSites.map((s, i) => `<option value="${i}">${_esc(s.label)}</option>`).join("") || `<option value="-1">No surface sites detected</option>`;
  }

  function renderRunsSidebar() {
    const el = document.getElementById("vaspan-runs-list");
    const cnt = document.getElementById("vaspan-sb-runs-count");
    const badge = document.getElementById("vaspan-jobs-total-badge");
    const paw = global.VASPAN_PAW_DATA;
    const demos = paw ? Object.entries(paw.DEMO_STRUCTURES) : [];
    const total = STATE.loadedRuns.length + demos.length;
    if (cnt) cnt.textContent = String(total);
    if (badge) badge.textContent = STATE.loadedRuns.length ? `${STATE.loadedRuns.length} runs` : `${demos.length} demos`;
    if (!el) return;

    const q = (document.getElementById("vaspan-sidebar-search")?.value || "").trim().toLowerCase();
    let html = "";

    // Crystal Library Selector
    const lib = Array.isArray(global.CRYSTAL_LIBRARY) ? global.CRYSTAL_LIBRARY : [];
    html += `<div style="padding:8px 8px 10px;border-bottom:1px solid #e2e8f0;margin-bottom:8px;">
      <div style="font-size:11px;font-weight:800;color:#475569;margin-bottom:5px;">💎 From Crystal Library (${lib.length})</div>
      <div style="display:flex;gap:4px;">
        <select id="vaspan-lib-select" class="castep-input" style="font-size:11.5px;flex:1;">
          <option value="">Select library crystal...</option>
          ${lib.map((c, idx) => `<option value="${idx}">${_esc(c.name || c.formula || `Crystal #${idx + 1}`)}</option>`).join("")}
        </select>
        <button type="button" class="btn btn-outline btn-sm" style="padding:3px 8px;font-size:11px;" onclick="VASPAN_APP.loadFromLibrary()">Load</button>
      </div>
    </div>`;

    if (STATE.loadedRuns.length) {
      html += `<div style="font-size:11px;font-weight:800;color:#0369a1;padding:0 6px 5px;">📂 Loaded Local VASP Runs</div>`;
      STATE.loadedRuns.filter(r => !q || r.name.toLowerCase().includes(q)).forEach(r => {
        const act = STATE.dataset?.id === r.id;
        html += `<div class="vaspan-run-card ${act ? "active" : ""}" onclick="VASPAN_APP.activateLoadedRun('${_esc(r.id)}')">
          <div class="vaspan-run-title">📁 ${_esc(r.name)}</div>
          <div class="vaspan-run-meta"><span>${_esc(r.dataset.formula)}</span><span>${Object.keys(r.dataset.files || {}).length} files</span></div>
        </div>`;
      });
    }

    html += `<div style="font-size:11px;font-weight:800;color:#9a3412;padding:6px 6px 5px;">✨ Built-In Full VASP Demos</div>`;
    demos.filter(([id, d]) => {
      const title = d.name || d.label || id;
      return !q || title.toLowerCase().includes(q) || id.includes(q);
    }).forEach(([id, d]) => {
      const title = d.name || d.label || id;
      const act = STATE.dataset?.id === `demo_${id}`;
      html += `<div class="vaspan-run-card ${act ? "active" : ""}" onclick="VASPAN_APP.loadDemo('${_esc(id)}')">
        <div class="vaspan-run-title">${_esc(title)}</div>
        <div class="vaspan-run-meta"><span>Band · PDOS · Optics · LOCPOT · AIMD</span></div>
      </div>`;
    });
    el.innerHTML = html;
  }

  function renderLinterBox() {
    const box = document.getElementById("vaspan-linter-box");
    if (!box) return;
    const issues = runLinter();
    if (!issues.length) {
      box.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:center;">
        <strong style="font-size:12px;color:#166534;">🛡️ Pre-Flight VASP Physics Linter</strong>
        <span class="badge" style="background:#dcfce7;color:#166534;">All 8 Checks Passed</span>
      </div>
      <div class="vaspan-lint-item ok"><span>✅ INCAR, POSCAR, KPOINTS &amp; PAW settings are physically self-consistent and ready for HPC submission.</span></div>`;
      return;
    }
    box.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;">
      <strong style="font-size:12px;color:#9a3412;">🛡️ Pre-Flight VASP Physics Linter (${issues.length} Alert${issues.length > 1 ? "s" : ""})</strong>
      <button type="button" class="btn btn-primary btn-sm" style="padding:3px 9px;font-size:11px;" onclick="VASPAN_APP.autoFixLint()">⚡ Auto-Fix All</button>
    </div>` + issues.map(it => `
      <div class="vaspan-lint-item ${it.sev}">
        <div><strong>${it.sev === "error" ? "⛔" : "⚠️"} ${_esc(it.title)}:</strong> ${_esc(it.msg)}</div>
        <button type="button" class="btn btn-outline btn-sm" style="padding:2px 8px;font-size:11px;white-space:nowrap;flex-shrink:0;" onclick="VASPAN_APP.autoFixLint('${_esc(it.id)}')">Fix</button>
      </div>`).join("");
  }

  function highlightVaspCode(text) {
    return String(text || "").split("\n").map((line, idx) => {
      let esc = _esc(line);
      if (/^\s*[#!]/.test(line)) {
        esc = `<span class="vaspan-tok-cmt">${esc}</span>`;
      } else {
        esc = esc
          .replace(/^(\s*[A-Z0-9_]+)(\s*=)/, '<span class="vaspan-tok-key">$1</span>$2')
          .replace(/(\.TRUE\.|\.FALSE\.)/g, '<span class="vaspan-tok-bool">$1</span>')
          .replace(/(#.*)$/, '<span class="vaspan-tok-cmt">$1</span>');
      }
      return `<span class="vaspan-code-ln">${idx + 1}</span>${esc}`;
    }).join("\n");
  }

  function getActiveCodeText() {
    const S = global.VASPAN_STRUCT;
    if (STATE.activeCodeTab === "INCAR") return generateIncar();
    if (STATE.activeCodeTab === "POSCAR") return STATE.struct ? S.exportPoscar(STATE.struct) : "";
    if (STATE.activeCodeTab === "KPOINTS") return generateKpoints();
    if (STATE.activeCodeTab === "POTCAR") return generatePotcarScript();
    if (STATE.activeCodeTab === "submit.sh") return generateSubmitScript();
    const rawFiles = STATE.dataset?.files || {};
    const key = rawFiles[STATE.rawFileSelected] ? STATE.rawFileSelected : Object.keys(rawFiles)[0];
    return key ? rawFiles[key] : "# No raw files loaded yet. Mount a VASP folder or load a Demo Project.";
  }

  function renderCodePreview() {
    const pre = document.getElementById("vaspan-code-pre");
    if (!pre) return;
    document.querySelectorAll(".vaspan-code-tab").forEach(b => b.classList.toggle("active", b.dataset.ctab === STATE.activeCodeTab));
    const rawSel = document.getElementById("vaspan-raw-file-select");
    if (rawSel) {
      const keys = Object.keys(STATE.dataset?.files || {});
      rawSel.style.display = STATE.activeCodeTab === "RAW" ? "inline-block" : "none";
      rawSel.innerHTML = keys.map(k => `<option value="${_esc(k)}" ${k === STATE.rawFileSelected ? "selected" : ""}>${_esc(k)}</option>`).join("") || `<option value="">(none)</option>`;
    }
    pre.innerHTML = highlightVaspCode(getActiveCodeText());
  }

  function renderInputControls() {
    const box = document.getElementById("vaspan-input-subpane");
    if (!box) return;
    document.querySelectorAll(".vaspan-preset-btn").forEach(b => b.classList.toggle("active", b.dataset.preset === STATE.config.preset));
    document.querySelectorAll(".vaspan-subtab-btn").forEach(b => b.classList.toggle("active", b.dataset.istab === STATE.activeInputSubtab));

    const c = STATE.config;
    const S = global.VASPAN_STRUCT;
    const paw = global.VASPAN_PAW_DATA;
    const sp = STATE.struct ? S.getSpeciesSummary(STATE.struct) : { order: [], counts: {} };

    if (STATE.activeInputSubtab === "electronic") {
      box.innerHTML = `<div class="vaspan-form-grid">
        <div class="vaspan-field"><label>SYSTEM Title</label><input type="text" value="${_esc(c.SYSTEM)}" oninput="VASPAN_APP.setCfg('SYSTEM', this.value)"/></div>
        <div class="vaspan-field"><label>ENCUT (eV) · Rec ≥ ${computeRecommendedEncut(STATE.struct, c)}</label><input type="number" step="10" value="${c.ENCUT}" oninput="VASPAN_APP.setCfg('ENCUT', Number(this.value))"/></div>
        <div class="vaspan-field"><label>PREC (Accuracy)</label><select onchange="VASPAN_APP.setCfg('PREC', this.value)">${["Accurate", "Normal", "Single"].map(v => `<option ${c.PREC === v ? "selected" : ""}>${v}</option>`).join("")}</select></div>
        <div class="vaspan-field"><label>ALGO (Electronic Solver)</label><select onchange="VASPAN_APP.setCfg('ALGO', this.value)">${["Normal", "Fast", "VeryFast", "All", "Damped"].map(v => `<option ${c.ALGO === v ? "selected" : ""}>${v}</option>`).join("")}</select></div>
        <div class="vaspan-field"><label>EDIFF (eV)</label><select onchange="VASPAN_APP.setCfg('EDIFF', this.value)">${["1E-4", "1E-5", "1E-6", "1E-7", "1E-8"].map(v => `<option ${c.EDIFF === v ? "selected" : ""}>${v}</option>`).join("")}</select></div>
        <div class="vaspan-field"><label>ISMEAR (Smearing)</label><select onchange="VASPAN_APP.setCfg('ISMEAR', Number(this.value))">
          <option value="0" ${c.ISMEAR === 0 ? "selected" : ""}>0 — Gaussian (Semiconductors / 2D)</option>
          <option value="-5" ${c.ISMEAR === -5 ? "selected" : ""}>-5 — Tetrahedron w/ Blöchl</option>
          <option value="1" ${c.ISMEAR === 1 ? "selected" : ""}>1 — Methfessel-Paxton (Metals)</option>
        </select></div>
        <div class="vaspan-field"><label>SIGMA (eV)</label><input type="number" step="0.01" value="${c.SIGMA}" oninput="VASPAN_APP.setCfg('SIGMA', Number(this.value))"/></div>
        <div class="vaspan-field"><label>LREAL (Projection)</label><select onchange="VASPAN_APP.setCfg('LREAL', this.value)">${["False", "Auto", "True"].map(v => `<option ${String(c.LREAL) === v ? "selected" : ""}>${v}</option>`).join("")}</select></div>
        <div class="vaspan-field"><label>ICHARG</label><select onchange="VASPAN_APP.setCfg('ICHARG', Number(this.value))"><option value="2" ${c.ICHARG === 2 ? "selected" : ""}>2 — Atomic superposition</option><option value="1" ${c.ICHARG === 1 ? "selected" : ""}>1 — Read CHGCAR</option><option value="11" ${c.ICHARG === 11 ? "selected" : ""}>11 — Non-SCF (Band/DOS)</option></select></div>
        <div class="vaspan-field"><label>Carrier Doping ΔNELECT (e⁻)</label><input type="number" step="0.05" value="${c.NELECT_DELTA}" oninput="VASPAN_APP.setCfg('NELECT_DELTA', Number(this.value))"/></div>
      </div>
      <div style="display:flex;gap:14px;flex-wrap:wrap;margin-top:8px;font-size:12px;">
        <label><input type="checkbox" ${c.LWAVE ? "checked" : ""} onchange="VASPAN_APP.setCfg('LWAVE', this.checked)"/> LWAVE</label>
        <label><input type="checkbox" ${c.LCHARG ? "checked" : ""} onchange="VASPAN_APP.setCfg('LCHARG', this.checked)"/> LCHARG</label>
        <label><input type="checkbox" ${c.LVHAR ? "checked" : ""} onchange="VASPAN_APP.setCfg('LVHAR', this.checked)"/> LVHAR (LOCPOT)</label>
        <label><input type="checkbox" ${c.LOPTICS ? "checked" : ""} onchange="VASPAN_APP.setCfg('LOPTICS', this.checked)"/> LOPTICS</label>
        <label><input type="checkbox" ${c.LCALCPOL ? "checked" : ""} onchange="VASPAN_APP.setCfg('LCALCPOL', this.checked)"/> LCALCPOL (Berry)</label>
      </div>`;
    } else if (STATE.activeInputSubtab === "magnetism") {
      box.innerHTML = `<div class="vaspan-form-grid">
        <div class="vaspan-field"><label>ISPIN (Collinear Magnetism)</label><select onchange="VASPAN_APP.setCfg('ISPIN', Number(this.value))"><option value="1" ${c.ISPIN === 1 ? "selected" : ""}>1 — Non-Spin-Polarized</option><option value="2" ${c.ISPIN === 2 ? "selected" : ""}>2 — Spin-Polarized (FM/AFM)</option></select></div>
        <div class="vaspan-field"><label>SAXIS (Quantization Axis)</label><input type="text" value="${_esc(c.SAXIS)}" oninput="VASPAN_APP.setCfg('SAXIS', this.value)"/></div>
        <div class="vaspan-field"><label>ISYM (Symmetry)</label><select onchange="VASPAN_APP.setCfg('ISYM', Number(this.value))"><option value="2" ${c.ISYM === 2 ? "selected" : ""}>2 — Standard</option><option value="0" ${c.ISYM === 0 ? "selected" : ""}>0 — Off (K-inversion only)</option><option value="-1" ${c.ISYM === -1 ? "selected" : ""}>-1 — Completely Off (SOC)</option></select></div>
        <div class="vaspan-field"><label>LMAXMIX (d=4, f=6)</label><select onchange="VASPAN_APP.setCfg('LMAXMIX', Number(this.value))"><option value="2" ${c.LMAXMIX === 2 ? "selected" : ""}>2 (p)</option><option value="4" ${c.LMAXMIX === 4 ? "selected" : ""}>4 (d-orbitals)</option><option value="6" ${c.LMAXMIX === 6 ? "selected" : ""}>6 (f-orbitals)</option></select></div>
      </div>
      <div style="display:flex;gap:14px;flex-wrap:wrap;margin-top:10px;font-size:12px;">
        <label><input type="checkbox" ${c.LSORBIT ? "checked" : ""} onchange="VASPAN_APP.setCfg('LSORBIT', this.checked); if(this.checked){VASPAN_APP.setCfg('LNONCOLLINEAR', true);}"/> LSORBIT (Spin-Orbit Coupling · vasp_ncl)</label>
        <label><input type="checkbox" ${c.LDAU ? "checked" : ""} onchange="VASPAN_APP.setCfg('LDAU', this.checked)"/> LDAU (DFT+U Dudarev)</label>
        <label><input type="checkbox" ${c.LHFCALC ? "checked" : ""} onchange="VASPAN_APP.setCfg('LHFCALC', this.checked)"/> LHFCALC (HSE06 Hybrid)</label>
      </div>`;
    } else if (STATE.activeInputSubtab === "vdw") {
      box.innerHTML = `<div class="vaspan-form-grid">
        <div class="vaspan-field"><label>van der Waals Dispersion (IVDW)</label><select onchange="VASPAN_APP.setCfg('IVDW', Number(this.value))">
          <option value="0" ${c.IVDW === 0 ? "selected" : ""}>0 — None</option>
          <option value="11" ${c.IVDW === 11 ? "selected" : ""}>11 — DFT-D3 (Zero damping)</option>
          <option value="12" ${c.IVDW === 12 ? "selected" : ""}>12 — DFT-D3(BJ) (Recommended)</option>
          <option value="20" ${c.IVDW === 20 ? "selected" : ""}>20 — Tkatchenko-Scheffler</option>
          <option value="202" ${c.IVDW === 202 ? "selected" : ""}>202 — Many-Body Dispersion (MBD)</option>
        </select></div>
        <div class="vaspan-field"><label>External Electric Field EFIELD (eV/Å)</label><input type="number" step="0.05" value="${c.EFIELD}" oninput="VASPAN_APP.setCfg('EFIELD', Number(this.value))"/></div>
        <div class="vaspan-field"><label>Dipole Correction Axis (IDIPOL)</label><select onchange="VASPAN_APP.setCfg('IDIPOL', Number(this.value))"><option value="1" ${c.IDIPOL === 1 ? "selected" : ""}>1 — a-axis</option><option value="2" ${c.IDIPOL === 2 ? "selected" : ""}>2 — b-axis</option><option value="3" ${c.IDIPOL === 3 ? "selected" : ""}>3 — c-axis (2D Slab)</option><option value="4" ${c.IDIPOL === 4 ? "selected" : ""}>4 — All 3D (Molecule)</option></select></div>
        <div class="vaspan-field"><label>DIPOL Center (Fractional)</label><input type="text" value="${_esc(c.DIPOL)}" oninput="VASPAN_APP.setCfg('DIPOL', this.value)"/></div>
      </div>
      <div style="margin-top:8px;font-size:12px;">
        <label><input type="checkbox" ${c.LDIPOL ? "checked" : ""} onchange="VASPAN_APP.setCfg('LDIPOL', this.checked)"/> Enable Dipole &amp; Sawtooth Potential Correction (LDIPOL=.TRUE.)</label>
      </div>`;
    } else if (STATE.activeInputSubtab === "ionic") {
      box.innerHTML = `<div class="vaspan-form-grid">
        <div class="vaspan-field"><label>IBRION (Ionic / MD / Elastic)</label><select onchange="VASPAN_APP.setCfg('IBRION', Number(this.value))">
          <option value="-1" ${c.IBRION === -1 ? "selected" : ""}>-1 — Static (No ionic update)</option>
          <option value="2" ${c.IBRION === 2 ? "selected" : ""}>2 — Conjugate Gradient Relax</option>
          <option value="1" ${c.IBRION === 1 ? "selected" : ""}>1 — RMM-DIIS (Near minimum)</option>
          <option value="0" ${c.IBRION === 0 ? "selected" : ""}>0 — Ab-Initio MD (AIMD)</option>
          <option value="6" ${c.IBRION === 6 ? "selected" : ""}>6 — Finite Diff. Elastic / Hessian</option>
        </select></div>
        <div class="vaspan-field"><label>ISIF (Degrees of Freedom)</label><select onchange="VASPAN_APP.setCfg('ISIF', Number(this.value))">
          <option value="2" ${c.ISIF === 2 ? "selected" : ""}>2 — Ions Only (2D Slabs / Fixed Cell)</option>
          <option value="3" ${c.ISIF === 3 ? "selected" : ""}>3 — Ions + Cell Shape + Volume (Bulk)</option>
          <option value="4" ${c.ISIF === 4 ? "selected" : ""}>4 — Ions + Shape (Fixed Volume)</option>
        </select></div>
        <div class="vaspan-field"><label>NSW (Max Ionic Steps)</label><input type="number" value="${c.NSW}" oninput="VASPAN_APP.setCfg('NSW', Number(this.value))"/></div>
        <div class="vaspan-field"><label>EDIFFG (Force eV/Å if negative)</label><input type="number" step="0.005" value="${c.EDIFFG}" oninput="VASPAN_APP.setCfg('EDIFFG', Number(this.value))"/></div>
        <div class="vaspan-field"><label>POTIM (Step / fs)</label><input type="number" step="0.1" value="${c.POTIM}" oninput="VASPAN_APP.setCfg('POTIM', Number(this.value))"/></div>
        <div class="vaspan-field"><label>AIMD Temp TEBEG (K)</label><input type="number" step="50" value="${c.TEBEG}" oninput="VASPAN_APP.setCfg('TEBEG', Number(this.value)); VASPAN_APP.setCfg('TEEND', Number(this.value))"/></div>
        <div class="vaspan-field"><label>NCORE / KPAR</label><div style="display:flex;gap:4px;"><input type="number" value="${c.NCORE}" oninput="VASPAN_APP.setCfg('NCORE', Number(this.value))"/><input type="number" value="${c.KPAR}" oninput="VASPAN_APP.setCfg('KPAR', Number(this.value))"/></div></div>
        <div class="vaspan-field"><label>HPC Scheduler</label><select onchange="VASPAN_APP.setCfg('hpcScheduler', this.value)"><option value="slurm" ${c.hpcScheduler === "slurm" ? "selected" : ""}>SLURM (submit.sh)</option><option value="pbs" ${c.hpcScheduler === "pbs" ? "selected" : ""}>PBS / Torque</option></select></div>
      </div>`;
    } else if (STATE.activeInputSubtab === "kpoints") {
      box.innerHTML = `<div class="vaspan-form-grid">
        <div class="vaspan-field"><label>KPOINTS Generation Mode</label><select onchange="VASPAN_APP.setCfg('kMode', this.value)">
          <option value="gamma" ${c.kMode === "gamma" ? "selected" : ""}>Gamma-Centered (Recommended)</option>
          <option value="mp" ${c.kMode === "mp" ? "selected" : ""}>Monkhorst-Pack</option>
          <option value="spacing" ${c.kMode === "spacing" ? "selected" : ""}>Auto K-Spacing (Å⁻¹)</option>
          <option value="line" ${c.kMode === "line" ? "selected" : ""}>Line-Mode High-Symmetry Path</option>
        </select></div>
        <div class="vaspan-field"><label>Target K-Spacing (Å⁻¹)</label><input type="number" step="0.005" value="${c.kSpacing}" oninput="VASPAN_APP.setCfg('kSpacing', Number(this.value))"/></div>
        <div class="vaspan-field"><label>Mesh (N<sub>a</sub> × N<sub>b</sub> × N<sub>c</sub>)</label>
          <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:4px;">
            <input type="number" min="1" value="${c.kMesh[0]}" oninput="VASPAN_APP.setKMesh(0, this.value)"/>
            <input type="number" min="1" value="${c.kMesh[1]}" oninput="VASPAN_APP.setKMesh(1, this.value)"/>
            <input type="number" min="1" value="${c.kMesh[2]}" oninput="VASPAN_APP.setKMesh(2, this.value)"/>
          </div>
        </div>
        <div class="vaspan-field"><label>Line-Mode Points / Segment</label><input type="number" min="10" max="120" value="${c.kLinePts}" oninput="VASPAN_APP.setCfg('kLinePts', Number(this.value))"/></div>
      </div>`;
    } else {
      // POTCAR Builder
      const rows = sp.order.map(el => {
        const info = paw ? paw.getPawInfo(el, c.xcFamily) : { rec: el, zval: 4, enmax: 300, variants: [el] };
        const chosen = c.potVariants[el] || info.rec;
        const opts = (info.variants || [info.rec]).map(v => `<option value="${_esc(v)}" ${v === chosen ? "selected" : ""}>${_esc(v)}</option>`).join("");
        return `<tr>
          <td><strong>${el}</strong> (×${sp.counts[el]})</td>
          <td><select class="vesta-dock-select" onchange="VASPAN_APP.setPotVariant('${el}', this.value)">${opts}</select></td>
          <td>${info.zval} e⁻</td>
          <td>${info.enmax} eV</td>
        </tr>`;
      }).join("");
      box.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px;flex-wrap:wrap;">
        <div class="vaspan-field" style="min-width:140px;"><label>PAW Family</label><select onchange="VASPAN_APP.setCfg('xcFamily', this.value)"><option value="PAW_PBE" ${c.xcFamily === "PAW_PBE" ? "selected" : ""}>PAW_PBE (Recommended)</option><option value="PAW_LDA" ${c.xcFamily === "PAW_LDA" ? "selected" : ""}>PAW_LDA</option></select></div>
        <div style="font-size:11.5px;color:#475569;">Total <strong>NELECT = ${computeTotalNelect(STATE.struct, c).toFixed(1)} e⁻</strong> · Min ENCUT = <strong>${computeRecommendedEncut(STATE.struct, c)} eV</strong></div>
      </div>
      <table class="vaspan-data-table"><thead><tr><th>Species</th><th>Recommended Variant</th><th>ZVAL</th><th>ENMAX</th></tr></thead><tbody>${rows}</tbody></table>
      <div style="margin-top:8px;font-size:11px;color:#64748b;">License-safe POTCAR builder: generates exact species-ordered <code>make_potcar.sh</code> for your licensed HPC <code>$VASP_PP_PATH</code>.</div>`;
    }
  }

  // ---------- Strain Dock Helpers (Exact CastAn 3D View Strain Tab Parity) ----------
  function updateStrainDockUI() {
    const S = global.VASPAN_STRUCT;
    if (!S || !STATE.struct) return;
    if (!STATE.strainRefStruct) STATE.strainRefStruct = S.cloneStruct(STATE.struct);
    const meta = S.STRAIN_MODES_META[STATE.strainMode] || S.STRAIN_MODES_META.biaxial;
    const refBadge = document.getElementById("vaspan-strain-ref-badge");
    if (refBadge) refBadge.textContent = `0% Ref: ${S.getSpeciesSummary(STATE.strainRefStruct).formula}`;
    const svg = document.getElementById("vaspan-strain-svg");
    if (svg) svg.innerHTML = S.renderStrainSchematicSvg(STATE.strainMode, STATE.strainPct);
    const fEl = document.getElementById("vaspan-strain-formula");
    if (fEl) fEl.textContent = meta.formula;
    const dEl = document.getElementById("vaspan-strain-desc");
    if (dEl) dEl.textContent = meta.desc;

    const show = (id, flag) => { const e = document.getElementById(id); if (e) e.classList.toggle("vesta-strain-hidden", !flag); };
    show("vaspan-strain-single-row", !meta.isCustom);
    show("vaspan-strain-poisson-row", meta.hasPoisson);
    show("vaspan-strain-zmode-row", meta.hasZMode);
    show("vaspan-strain-shearkind-row", meta.hasShearKind);
    show("vaspan-strain-custom-box", meta.isCustom);

    const previewStruct = S.applyFullStrainTensor(STATE.strainRefStruct, {
      mode: STATE.strainMode, epsPct: STATE.strainPct, poissonGuess: STATE.strainPoisson,
      zMode: STATE.strainZMode, shearKind: STATE.strainShearKind, customTensor: STATE.strainCustom
    });
    const p0 = S.latticeToCellParams(STATE.strainRefStruct.lattice);
    const p1 = S.latticeToCellParams(previewStruct.lattice);
    const lp = document.getElementById("vaspan-strain-lattice-preview");
    if (lp) {
      lp.innerHTML = `<div>a: <strong>${p1.a.toFixed(3)}</strong> (${(p1.a - p0.a >= 0 ? "+" : "")}${(p1.a - p0.a).toFixed(3)} Å) · b: <strong>${p1.b.toFixed(3)}</strong> · c: <strong>${p1.c.toFixed(3)} Å</strong></div>
        <div>α=${p1.alpha.toFixed(1)}°, β=${p1.beta.toFixed(1)}°, γ=<strong>${p1.gamma.toFixed(2)}°</strong></div>`;
    }
    const bmin = parseFloat(document.getElementById("vaspan-strain-bmin")?.value) ?? -6;
    const bmax = parseFloat(document.getElementById("vaspan-strain-bmax")?.value) ?? 6;
    const bstep = Math.max(0.1, parseFloat(document.getElementById("vaspan-strain-bstep")?.value) || 2);
    const vals = [];
    for (let v = bmin; v <= bmax + 1e-6 && vals.length < 40; v += bstep) vals.push(Number(v.toFixed(2)));
    const bs = document.getElementById("vaspan-strain-batch-summary");
    if (bs) bs.textContent = `${vals.length} strained structures: ${vals.map(v => `${v >= 0 ? "+" : ""}${v}%`).join(", ")}`;
  }

  // ---------- AIMD / Relaxation Trajectory Scrubber ----------
  function updateTrajectoryScrubber() {
    const bar = document.getElementById("vaspan-geom-scrubber");
    const frames = STATE.dataset?.aimd?.frames;
    if (!bar) return;
    if (!frames || frames.length < 2) { bar.style.display = "none"; return; }
    bar.style.display = "block";
    const sl = document.getElementById("vaspan-geom-slider");
    if (sl) { sl.max = String(frames.length - 1); sl.value = "0"; }
    STATE.trajFrameIdx = 0;
    const lbl = document.getElementById("vaspan-geom-step-label");
    if (lbl) lbl.textContent = `Frame 1 / ${frames.length}`;
  }

  function selectTrajFrame(idx) {
    const md = STATE.dataset?.aimd;
    if (!md || !md.frames || !md.frames.length) return;
    const n = md.frames.length;
    const i = ((idx % n) + n) % n;
    STATE.trajFrameIdx = i;
    const sl = document.getElementById("vaspan-geom-slider");
    if (sl) sl.value = String(i);
    const lbl = document.getElementById("vaspan-geom-step-label");
    if (lbl) lbl.textContent = `Frame ${i + 1} / ${n}`;
    const met = document.getElementById("vaspan-geom-metrics-label");
    if (met) met.textContent = `t=${(md.timePs[i] || 0).toFixed(3)} ps | T=${(md.tempSeries[i] || 300).toFixed(0)} K | E0=${(md.energySeries[i] || 0).toFixed(4)} eV`;

    // Update atom positions cleanly in 3D viewer without polluting Undo stack
    const fr = md.frames[i];
    if (STATE.struct && fr.length === STATE.struct.atoms.length) {
      fr.forEach((f, ai) => { STATE.struct.atoms[ai].frac = [...f]; });
      if (STATE.viewer) STATE.viewer.setStructure(STATE.struct);
    }
  }

  function stopTrajPlayback() {
    STATE.trajPlaying = false;
    if (STATE.trajTimer) { clearInterval(STATE.trajTimer); STATE.trajTimer = null; }
    const btn = document.getElementById("vaspan-geom-play-btn");
    if (btn) btn.textContent = "▶️ Play";
  }

  function toggleTrajPlayback() {
    if (STATE.trajPlaying) { stopTrajPlayback(); return; }
    const md = STATE.dataset?.aimd;
    if (!md || !md.frames || md.frames.length < 2) return;
    STATE.trajPlaying = true;
    const btn = document.getElementById("vaspan-geom-play-btn");
    if (btn) btn.textContent = "⏸️ Pause";
    STATE.trajTimer = setInterval(() => { selectTrajFrame(STATE.trajFrameIdx + 1); }, 110);
  }

  // ---------- Stage & Dock Switching ----------
  function switchSidebarMode(mode) {
    const next = mode === "tree" ? "tree" : "runs";
    STATE.sidebarMode = next;
    document.getElementById("vaspan-sb-tab-tree")?.classList.toggle("active", next === "tree");
    document.getElementById("vaspan-sb-tab-runs")?.classList.toggle("active", next === "runs");
    const tt = document.getElementById("vaspan-tree-toolbar");
    const tc = document.getElementById("vaspan-tree-container");
    const rl = document.getElementById("vaspan-runs-list");
    if (tt) tt.style.display = next === "tree" ? "flex" : "none";
    if (tc) tc.style.display = next === "tree" ? "block" : "none";
    if (rl) rl.style.display = next === "runs" ? "block" : "none";
    const sInp = document.getElementById("vaspan-sidebar-search");
    if (sInp) {
      sInp.placeholder = next === "tree"
        ? "Filter loaded folders & files in tree..."
        : "Search VASP run name, material, demo...";
    }
    if (next === "tree" && global.VASPAN_TREE) global.VASPAN_TREE.renderTree();
    else renderRunsSidebar();
  }

  function switchStagePane(paneId) {
    STATE.activeStagePane = paneId;
    document.querySelectorAll("#tab-vaspan .castep-stage-tab[data-vpane]").forEach(b => b.classList.toggle("active", b.dataset.vpane === paneId));
    document.querySelectorAll("#tab-vaspan .castep-stage-pane").forEach(p => p.classList.toggle("active", p.id === `vaspan-pane-${paneId}`));
    document.getElementById("vaspan-header-term-btn")?.classList.toggle("is-active", paneId === "terminal");
    if (paneId === "builder") {
      if (STATE.viewer) setTimeout(() => STATE.viewer.render(), 20);
    } else if (paneId === "input") {
      renderInputControls();
      renderLinterBox();
      renderCodePreview();
    } else if (paneId === "terminal") {
      if (global.VASPAN_TERMINAL) {
        global.VASPAN_TERMINAL.init();
        global.VASPAN_TERMINAL.refreshFileInspector();
        setTimeout(() => document.getElementById("vaspan-term-input-full")?.focus(), 40);
      }
    } else if (global.VASPAN_ANALYSIS) {
      requestAnimationFrame(() => global.VASPAN_ANALYSIS.renderActivePane(paneId, STATE));
    }
  }

  function switchVestaDock(dockId) {
    STATE.activeVestaDock = dockId;
    document.querySelectorAll("#tab-vaspan .vesta-dock-tab[data-vdock]").forEach(b => b.classList.toggle("active", b.dataset.vdock === dockId));
    document.querySelectorAll("#tab-vaspan .vesta-dock-pane").forEach(p => p.classList.toggle("active", p.id === `vaspan-dock-${dockId}`));
    if (dockId === "strain") updateStrainDockUI();
    if (dockId === "objects") renderObjectsDock();
  }

  function switchVestaBottom(bpane) {
    STATE.activeVestaBottom = bpane;
    document.querySelectorAll("#tab-vaspan .vesta-btab[data-vbpane]").forEach(b => b.classList.toggle("active", b.dataset.vbpane === bpane));
    document.querySelectorAll("#tab-vaspan .vesta-bottom-pane").forEach(p => p.classList.toggle("active", p.id === `vaspan-bottom-pane-${bpane}`));
    if (bpane === "coords") renderCoordinatesTable();
    if (bpane === "terminal" && global.VASPAN_TERMINAL) {
      global.VASPAN_TERMINAL.init();
      setTimeout(() => document.getElementById("vaspan-term-input-mini")?.focus(), 30);
    }
  }

  // ---------- Exports (.zip Pack, Strain Series .zip, Save to Folder, XRD Bridge, Crystal Library) ----------
  async function exportZipPack() {
    const S = global.VASPAN_STRUCT;
    if (!STATE.struct || !S) return null;
    if (typeof global.JSZip === "undefined") { toast("JSZip library unavailable.", "error"); return null; }
    const zip = new global.JSZip();
    const sp = S.getSpeciesSummary(STATE.struct);
    const folder = zip.folder(`VASP_${sp.formula}_${STATE.config.preset}`);
    folder.file("POSCAR", S.exportPoscar(STATE.struct));
    folder.file("INCAR", generateIncar());
    folder.file("KPOINTS", generateKpoints());
    folder.file("make_potcar.sh", generatePotcarScript());
    folder.file("submit.sh", generateSubmitScript());
    folder.file(`${sp.formula}.cif`, S.exportCif(STATE.struct));
    const blob = await zip.generateAsync({ type: "blob" });
    global.VASPAN_PLOTS.downloadBlob(blob, `VASP_${sp.formula}_${STATE.config.preset}.zip`);
    appendLog(`📦 Exported complete VASP Input Pack (.zip) for ${sp.formula}.`);
    toast(`📦 Downloaded VASP_${sp.formula}_${STATE.config.preset}.zip`, "success");
    return blob;
  }

  async function exportStrainSeriesZip() {
    const S = global.VASPAN_STRUCT;
    if (!STATE.strainRefStruct || typeof global.JSZip === "undefined") return;
    const bmin = parseFloat(document.getElementById("vaspan-strain-bmin")?.value) ?? -6;
    const bmax = parseFloat(document.getElementById("vaspan-strain-bmax")?.value) ?? 6;
    const bstep = Math.max(0.1, parseFloat(document.getElementById("vaspan-strain-bstep")?.value) || 2);
    const bfmt = document.getElementById("vaspan-strain-bfmt")?.value || "vasp_bundle";
    const zip = new global.JSZip();
    const sp = S.getSpeciesSummary(STATE.strainRefStruct);
    let cnt = 0;
    for (let v = bmin; v <= bmax + 1e-6 && cnt < 40; v += bstep, cnt++) {
      const eps = Number(v.toFixed(2));
      const tag = `Strain_${STATE.strainMode}_${eps >= 0 ? "+" : ""}${eps}pct`;
      const st = S.applyFullStrainTensor(STATE.strainRefStruct, {
        mode: STATE.strainMode, epsPct: eps, poissonGuess: STATE.strainPoisson,
        zMode: STATE.strainZMode, shearKind: STATE.strainShearKind
      });
      const sub = zip.folder(tag);
      sub.file("POSCAR", S.exportPoscar(st));
      if (bfmt === "vasp_bundle" || bfmt === "all") {
        sub.file("INCAR", generateIncar());
        sub.file("KPOINTS", generateKpoints());
        sub.file("make_potcar.sh", generatePotcarScript());
        sub.file("submit.sh", generateSubmitScript());
      }
      if (bfmt === "cif" || bfmt === "all") sub.file(`${sp.formula}_${eps}pct.cif`, S.exportCif(st));
    }
    const blob = await zip.generateAsync({ type: "blob" });
    global.VASPAN_PLOTS.downloadBlob(blob, `VASP_${sp.formula}_${STATE.strainMode}_Series.zip`);
    toast(`📦 Exported ${cnt} strained VASP structures (.zip)!`, "success");
  }

  function downloadStructureFormat(fmt) {
    const S = global.VASPAN_STRUCT;
    if (!STATE.struct || !S) return;
    const sp = S.getSpeciesSummary(STATE.struct);
    const map = {
      poscar: { name: "POSCAR", txt: S.exportPoscar(STATE.struct) },
      incar:  { name: "INCAR", txt: generateIncar() },
      kpoints:{ name: "KPOINTS", txt: generateKpoints() },
      potcar: { name: "make_potcar.sh", txt: generatePotcarScript() },
      submit: { name: "submit.sh", txt: generateSubmitScript() },
      cif:    { name: `${sp.formula}.cif`, txt: S.exportCif(STATE.struct) },
      cell:   { name: `${sp.formula}.cell`, txt: S.exportCastepCell(STATE.struct) },
      xsd:    { name: `${sp.formula}.xsd`, txt: S.exportXsd(STATE.struct) },
      xyz:    { name: `${sp.formula}.xyz`, txt: S.exportXyz(STATE.struct) }
    };
    const item = map[fmt];
    if (!item) return;
    global.VASPAN_PLOTS.downloadBlob(new Blob([item.txt], { type: "text/plain" }), item.name);
    appendLog(`⬇ Downloaded ${item.name}`);
  }

  async function saveToMountedFolder() {
    const S = global.VASPAN_STRUCT;
    if (!STATE.struct || !global.VASPAN_TREE) return;
    const res = await global.VASPAN_TREE.saveFilesToActiveFolder({
      POSCAR: S.exportPoscar(STATE.struct),
      INCAR: generateIncar(),
      KPOINTS: generateKpoints(),
      "make_potcar.sh": generatePotcarScript(),
      "submit.sh": generateSubmitScript()
    });
    if (res.ok) {
      toast(`💾 Saved ${res.written.join(", ")} to ${res.folder}`, "success");
      appendLog(`💾 Wrote ${res.written.join(", ")} directly to ${res.folder}`);
    } else {
      toast(res.reason, "warning");
    }
  }

  function sendToXrd() {
    const S = global.VASPAN_STRUCT;
    if (!STATE.struct || !S) return;
    const cifText = S.exportCif(STATE.struct);
    const label = `${S.getSpeciesSummary(STATE.struct).formula} (VaspAn)`;
    if (typeof global.switchTab === "function") global.switchTab("xrd-simulator");
    setTimeout(() => {
      if (typeof global.importXrdFromCifText === "function") {
        global.importXrdFromCifText(cifText, label);
        toast(`🔬 Sent ${label} to Powder XRD Simulator!`, "success");
      }
    }, 120);
  }

  function saveToLibrary() {
    const S = global.VASPAN_STRUCT;
    if (!STATE.struct || !S) return;
    const ana = S.analyzeStructure(STATE.struct);
    const cifText = S.exportCif(STATE.struct);
    const entry = {
      id: `vaspan_${Date.now().toString(36)}`,
      name: `${ana.species.formula} (VaspAn)`,
      formula: ana.species.formula,
      crystalSystem: ana.crystalSystem,
      spaceGroup: "P1",
      a: ana.params.a, b: ana.params.b, c: ana.params.c,
      alpha: ana.params.alpha, beta: ana.params.beta, gamma: ana.params.gamma,
      volume: ana.volume,
      atomsCount: STATE.struct.atoms.length,
      cifText,
      source: "VaspAn Studio",
      createdAt: new Date().toISOString()
    };
    if (Array.isArray(global.CRYSTAL_LIBRARY)) {
      global.CRYSTAL_LIBRARY.unshift(entry);
      if (typeof global.renderCrystalLibrary === "function") global.renderCrystalLibrary();
      renderRunsSidebar();
      toast(`💎 Added "${entry.name}" to Crystal Structures Library!`, "success");
      appendLog(`💎 Saved "${entry.name}" to Crystal Structures Library.`);
    } else {
      toast("Crystal Library not initialized yet.", "warning");
    }
  }

  function loadFromLibrary() {
    const sel = document.getElementById("vaspan-lib-select");
    const idx = parseInt(sel?.value, 10);
    const lib = Array.isArray(global.CRYSTAL_LIBRARY) ? global.CRYSTAL_LIBRARY : [];
    const item = lib[idx];
    if (!item || !item.cifText) { toast("Please select a crystal with structure data.", "warning"); return; }
    try {
      const st = global.VASPAN_STRUCT.parseAnyStructure(item.cifText, `${item.name || "crystal"}.cif`);
      STATE.origStruct = global.VASPAN_STRUCT.cloneStruct(st);
      commitStructure(st, `💎 Loaded "${item.name || item.formula}" from Crystal Library`, { fit: true });
      toast(`Loaded "${item.name || item.formula}" from Crystal Library`, "success");
    } catch (e) {
      toast(`Could not parse library crystal: ${e.message}`, "error");
    }
  }

  function loadStrainSeriesDemo() {
    const base = STATE.dataset?.convergence?.finalE0 ?? -21.4826;
    const baseGap = STATE.dataset?.band?.summary?.gap ?? 1.56;
    const basePhi = STATE.dataset?.locpot?.phiTop ?? 5.88;
    const strains = [-4, -2, 0, 2, 4];
    STATE.multiRuns = strains.map(eps => ({
      name: `${STATE.dataset?.formula || "MoSSe"}_eps_${eps >= 0 ? "+" : ""}${eps}%`,
      paramLabel: "Biaxial Strain ε (%)",
      paramVal: eps,
      e0: base + 0.024 * eps * eps,
      gap: Math.max(0.05, baseGap - 0.145 * eps - 0.008 * eps * eps),
      mag: eps > 2.5 ? 0.32 * (eps - 2.5) : 0.0,
      phi: basePhi - 0.065 * eps
    }));
    if (STATE.activeStagePane === "convergence" && global.VASPAN_ANALYSIS) global.VASPAN_ANALYSIS.renderConvEosPane(STATE);
    toast("✨ Populated 5-point Biaxial Strain Series (-4% to +4%)!", "success");
  }

  // ---------- Build Complete CastAn-Matched VASP-Native Shell HTML ----------
  function buildWorkbenchHtml() {
    const plotExportMenu = (cid, fname) => `
      <details class="castep-export-menu">
        <summary>⬇ Export</summary>
        <div class="castep-export-popover">
          <button type="button" onclick="VASPAN_PLOTS.exportCanvasPNG('${cid}', '${fname}.png')"><span>📷 High-Res PNG</span></button>
          <button type="button" onclick="VASPAN_PLOTS.exportCanvasSVG('${cid}', '${fname}.svg')"><span>📐 Vector SVG</span></button>
          <button type="button" onclick="VASPAN_PLOTS.exportPlotCSV('${cid}', '${fname}.csv')"><span>📄 Data CSV</span></button>
        </div>
      </details>`;

    const plotCard = (cid, label, extraCls = "", extraBody = "", cardId = "") => `
      <div class="vaspan-plot-card"${cardId ? ` id="${cardId}"` : ""}>
        <div class="vp-card-bar">
          <span class="vp-card-title">${label}</span>
          <span id="${cid}-coord-readout" class="vp-coord-readout"></span>
          <span id="${cid}-zoom-badge" class="vp-zoom-badge" style="display:none;">Zoomed</span>
          <div class="vp-card-tools">
            <button type="button" class="vp-mini-btn" onclick="VASPAN_PLOTS.zoomByFactor('${cid}', 0.72)" title="Zoom In (or Drag Box / Ctrl+Wheel)">＋</button>
            <button type="button" class="vp-mini-btn" onclick="VASPAN_PLOTS.zoomByFactor('${cid}', 1.38)" title="Zoom Out">－</button>
            <button type="button" class="vp-mini-btn" onclick="VASPAN_PLOTS.resetZoom('${cid}')" title="Reset Zoom (or Double-click)">↺</button>
            <button type="button" class="vp-mini-btn vp-mini-accent" onclick="VASPAN_PLOTS.copyCanvasHD('${cid}', '${label.replace(/'/g, "")}')" title="Copy High-DPI Image (400–600 DPI PNG)">📋 HD</button>
            <button type="button" class="vp-mini-btn" onclick="VASPAN_PLOTS.copyPlotDataTSV('${cid}')" title="Copy Numerical Data (TSV — paste into Origin / Excel)">📊 Data</button>
          </div>
        </div>
        <canvas id="${cid}" class="vaspan-plot-canvas ${extraCls}"></canvas>
        ${extraBody}
      </div>`;

    return `
      <!-- Top CastAn-Matched Studio Header -->
      <div class="castep-studio-header">
        <div class="castep-studio-title-wrap">
          <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap;">
            <span class="castep-badge-logo vaspan-badge-logo">VASP STUDIO</span>
            <h2 style="margin:0; font-size:20px; font-weight:800; color:#0f172a; letter-spacing:-0.02em;">
              VaspAn — VASP DFT Calculation, Analysis &amp; Simulation Workbench
            </h2>
            <span id="vaspan-status-pill" class="castep-live-pill" style="background:#f1f5f9; color:#334155; border-color:#cbd5e1;">
              <span class="castep-pulse-dot" style="background:#0f766e;"></span>
              Ready • Mount Local Folder or Explore VASP Demo
            </span>
          </div>
          <p style="margin:4px 0 0 0; font-size:12.5px; color:#475569;">
            Full-page VASP workbench: VESTA-grade 3D builder, reactive 4-file Input Studio
            (<code>INCAR</code>, <code>POSCAR</code>, <code>KPOINTS</code>, <code>POTCAR</code>), and native VASP analyzers for
            <code>OSZICAR</code>, <code>OUTCAR</code>, <code>EIGENVAL</code>, <code>PROCAR</code>, <code>DOSCAR</code>,
            <code>vasprun.xml</code>, <code>LOCPOT</code>, <code>ACF.dat</code>, <code>CHGCAR</code>, <code>ELFCAR</code>,
            Phonopy/DFPT, <code>XDATCAR</code>, and VTST CI-NEB.
          </p>
        </div>
        <div class="castep-header-actions">
          <input type="file" id="vaspan-file-upload-input" multiple style="display:none;" onchange="VASPAN_APP.handleFilesImport(event)" />
          <input type="file" id="vaspan-tree-fallback-input" webkitdirectory directory multiple style="display:none;" onchange="VASPAN_TREE.handleFallbackFolderInput(event)" />
          <button type="button" class="btn btn-outline btn-sm castep-action-btn" onclick="VASPAN_APP.switchSidebarMode('tree'); VASPAN_TREE.mountRootFolder()" title="Mount a local VASP workspace directory with direct read &amp; write access">📂 Mount Folder</button>
          <button type="button" class="btn btn-outline btn-sm castep-action-btn" onclick="VASPAN_TREE.refreshActiveRoots()" title="Refresh mounted VASP folders from disk">🔄 Refresh</button>
          <button type="button" id="vaspan-header-term-btn" class="btn btn-sm castep-action-btn vaspan-term-hdr-btn" onclick="VASPAN_APP.toggleTerminalPane()" title="Open Interactive Local Folder &amp; Native OS Terminal">💻 Terminal</button>
          <button type="button" class="btn btn-outline btn-sm castep-action-btn" onclick="document.getElementById('vaspan-file-upload-input').click()" title="Import POSCAR, CONTCAR, OUTCAR, OSZICAR, EIGENVAL, PROCAR, DOSCAR, LOCPOT, CHGCAR, XDATCAR, CIF">📥 Import Files</button>
          <button type="button" class="btn btn-outline btn-sm castep-action-btn" onclick="VASPAN_APP.loadDemo('janus_mosse_2d')" title="Load full built-in VASP Demo dataset">✨ Load Demo</button>
          <button type="button" class="btn btn-teal btn-sm castep-action-btn" onclick="VASPAN_APP.saveToLibrary()" title="Add current 3D structure to Crystal Structures Library">💎 + Library</button>
          <button type="button" class="btn btn-primary btn-sm castep-action-btn" onclick="VASPAN_APP.exportZipPack()" title="Download complete VASP Input Pack (.zip)">📦 Export Pack (.zip)</button>
          <span class="studio-fs-sep studio-fs-only" aria-hidden="true"></span>
          <button type="button" id="vaspan-fs-sb-btn" class="btn btn-outline btn-sm castep-action-btn studio-fs-only studio-fs-chip is-on" onclick="StudioFullscreen.toggleSidebar()" title="Show or hide the left Folder Tree / Runs sidebar">◧ Sidebar</button>
          <button type="button" id="vaspan-fs-kpi-btn" class="btn btn-outline btn-sm castep-action-btn studio-fs-only studio-fs-chip" onclick="StudioFullscreen.toggleKpi()" title="Show or hide the 4 KPI telemetry cards">📊 KPI</button>
          <button type="button" id="vaspan-fs-os-btn" class="btn btn-outline btn-sm castep-action-btn studio-fs-only studio-fs-chip" onclick="StudioFullscreen.toggleNativeFullscreen()" title="Toggle native browser monitor fullscreen (F11)">🖥️</button>
          <button type="button" id="vaspan-studio-fs-btn" class="btn btn-outline btn-sm castep-action-btn studio-fs-btn" onclick="StudioFullscreen.toggle('vaspan')" title="Expand VaspAn Workbench to Full Screen (Shift+F)">⛶ Fullscreen</button>
        </div>
      </div>

      <!-- 4 KPI Telemetry Cards (Identical to CastAn) -->
      <div class="castep-kpi-grid">
        <div class="castep-kpi-card">
          <div class="castep-kpi-label">📁 Active VASP Project</div>
          <div class="castep-kpi-val" id="vaspan-kpi-project">—</div>
          <div class="castep-kpi-sub" id="vaspan-kpi-project-sub">Mount a folder or load demo</div>
        </div>
        <div class="castep-kpi-card">
          <div class="castep-kpi-label">🧱 Active 3D Structure</div>
          <div class="castep-kpi-val" id="vaspan-kpi-formula">—</div>
          <div class="castep-kpi-sub" id="vaspan-kpi-lattice">POSCAR / CONTCAR / CIF</div>
        </div>
        <div class="castep-kpi-card">
          <div class="castep-kpi-label">⚡ Energetics &amp; Band Gap</div>
          <div class="castep-kpi-val" id="vaspan-kpi-energy">—</div>
          <div class="castep-kpi-sub" id="vaspan-kpi-bandgap">Load OUTCAR / EIGENVAL / DOSCAR</div>
        </div>
        <div class="castep-kpi-card">
          <div class="castep-kpi-label">🧲 Magnetism &amp; Readiness</div>
          <div class="castep-kpi-val" id="vaspan-kpi-mag">—</div>
          <div class="castep-kpi-sub" id="vaspan-kpi-linter">Pre-flight VASP linter active</div>
        </div>
      </div>

      <!-- Main Full-Page 2-Column Workbench (Identical to CastAn) -->
      <div class="castep-studio-workbench">
        <!-- LEFT SIDEBAR: Local Machine VASP Explorer Tree & Runs/Demos (100% CastAn Parity) -->
        <aside class="castep-jobs-sidebar">
          <div class="castep-sidebar-head">
            <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; flex-wrap:nowrap;">
              <span style="font-weight:800; font-size:13px; color:#0f172a; white-space:nowrap;">📁 Local Machine VASP</span>
              <span id="vaspan-jobs-total-badge" class="badge badge-blue" style="white-space:nowrap; flex-shrink:0;">5 demos</span>
            </div>

            <!-- 2-Mode Switcher: Materials Studio Folder Tree vs Loaded Runs/Demos -->
            <div class="castep-sb-mode-tabs" role="tablist" aria-label="VASP Sidebar View Mode">
              <button type="button" id="vaspan-sb-tab-tree" class="castep-sb-mode-btn active" role="tab"
                onclick="VASPAN_APP.switchSidebarMode('tree')" title="Browse mounted root folders &amp; subfolders like Materials Studio Project Explorer">
                🌳 Folder Tree <span id="vaspan-sb-roots-count" class="castep-sb-count-chip">0</span>
              </button>
              <button type="button" id="vaspan-sb-tab-runs" class="castep-sb-mode-btn" role="tab"
                onclick="VASPAN_APP.switchSidebarMode('runs')" title="View loaded local VASP runs &amp; built-in demo datasets">
                📋 Runs <span id="vaspan-sb-runs-count" class="castep-sb-count-chip">5</span>
              </button>
            </div>

            <!-- Directory Path Bar (OS Bridge / Local Server Drive & Folder Scan) -->
            <div style="display:flex; gap:4px; margin-top:7px;">
              <input type="text" id="vaspan-root-path-input" class="castep-input" value=""
                placeholder="Drive / path (e.g. D:\ or Mount)..."
                onkeydown="if(event.key==='Enter'){event.preventDefault();VASPAN_TREE.scanPathOrMount();}"
                style="font-size:11.5px; font-family:monospace;" />
              <button type="button" class="btn btn-outline btn-sm"
                style="padding:4px 8px; font-size:11.5px; white-space:nowrap;"
                onclick="VASPAN_TREE.scanPathOrMount()">Scan</button>
            </div>

            <!-- TREE EXPLORER MODE TOOLBAR -->
            <div id="vaspan-tree-toolbar" class="castep-tree-toolbar">
              <button type="button" class="btn btn-primary btn-sm castep-tree-mount-btn"
                onclick="VASPAN_TREE.mountRootFolder()"
                title="Mount any workspace root folder or drive from your computer to browse subfolders lazily on demand">
                🌳 + Mount Root
              </button>
              <button type="button" class="castep-tree-tool-btn"
                onclick="VASPAN_TREE.refreshActiveRoots()" title="Refresh expanded folders from disk">↻</button>
              <button type="button" class="castep-tree-tool-btn"
                onclick="VASPAN_TREE.collapseAll()" title="Collapse all subfolders">⊟</button>
              <button type="button" id="vaspan-tree-filter-btn" class="castep-tree-tool-btn"
                onclick="VASPAN_TREE.toggleVaspOnly()" title="Showing all files (click to show VASP / DFT files only)">DFT</button>
            </div>

            <button type="button" class="btn btn-outline btn-sm"
              style="width:100%; margin-top:7px; font-size:11.5px; font-weight:700; color:#0369a1; border-color:#7dd3fc; background:#f0f9ff;"
              onclick="VASPAN_APP.switchStagePane('terminal')">
              💻 Local OS Terminal &amp; Bridge
            </button>

            <!-- Unified Search Box (filters Tree in Explorer mode or Runs in Runs mode) -->
            <div style="display:flex; gap:6px; align-items:center; margin-top:7px;">
              <input type="text" id="vaspan-sidebar-search" class="castep-input"
                placeholder="Filter loaded folders &amp; files in tree..."
                oninput="VASPAN_APP.onSidebarSearch(this.value)" style="font-size:12px;" />
            </div>
          </div>

          <!-- Scrollable Materials Studio Explorer Tree -->
          <div class="castep-tree-container" id="vaspan-tree-container"></div>

          <!-- Scrollable Runs & Built-In Demos List -->
          <div class="castep-jobs-list" id="vaspan-runs-list" style="display:none;"></div>
        </aside>

        <!-- RIGHT MAIN STAGE -->
        <div class="castep-main-stage">
          <!-- Balanced 2-Row 6+6 Authentic VASP-Native Stage Tabs -->
          <div class="castep-stage-tabs castep-stage-tabs-2row">
            <div class="castep-stage-tabs-row">
              <button type="button" class="castep-stage-tab active" data-vpane="builder" onclick="VASPAN_APP.switchStagePane('builder')">🧱 3D View</button>
              <button type="button" class="castep-stage-tab" data-vpane="convergence" onclick="VASPAN_APP.switchStagePane('convergence')">📉 Conv. &amp; EOS</button>
              <button type="button" class="castep-stage-tab" data-vpane="electronic" onclick="VASPAN_APP.switchStagePane('electronic')">📈 Band &amp; PDOS</button>
              <button type="button" class="castep-stage-tab" data-vpane="optics" onclick="VASPAN_APP.switchStagePane('optics')">🌈 Optical</button>
              <button type="button" class="castep-stage-tab" data-vpane="potential" onclick="VASPAN_APP.switchStagePane('potential')">⚡ Potential &amp; Bader</button>
              <button type="button" class="castep-stage-tab" data-vpane="chdiff" onclick="VASPAN_APP.switchStagePane('chdiff')">🔋 Charge &amp; ELF</button>
            </div>
            <div class="castep-stage-tabs-row">
              <button type="button" class="castep-stage-tab" data-vpane="phonon" onclick="VASPAN_APP.switchStagePane('phonon')">🎵 Phonon &amp; Thermo</button>
              <button type="button" class="castep-stage-tab" data-vpane="aimd" onclick="VASPAN_APP.switchStagePane('aimd')">🔥 AIMD</button>
              <button type="button" class="castep-stage-tab" data-vpane="magelastic" onclick="VASPAN_APP.switchStagePane('magelastic')">🧲 Mag, MAE &amp; Elastic</button>
              <button type="button" class="castep-stage-tab" data-vpane="neb" onclick="VASPAN_APP.switchStagePane('neb')">⛰️ NEB &amp; Catalysis</button>
              <button type="button" class="castep-stage-tab" data-vpane="input" onclick="VASPAN_APP.switchStagePane('input')">⚙️ Input &amp; Files</button>
              <button type="button" id="vaspan-plot-style-toggle-btn" class="castep-stage-tab castep-stage-tab-fmt" onclick="VASPAN_APP.togglePlotStyleBar()">🎨 Plot Format</button>
            </div>
          </div>

          <!-- Unified Publication Plot Style Customizer Bar (Exact Match to CastAn) -->
          <div id="vaspan-plot-style-bar" class="castep-plot-toolbar" style="display:none; border-radius:0!important; border-left:none!important; border-right:none!important; border-top:none!important; background:#f8fafc!important;">
            <div class="castep-tb-row">
              <span class="castep-ctrl-pill">
                <strong style="color:#0f172a;font-size:11.5px;">🎨 Preset:</strong>
                <span class="castep-seg-bar">
                  <button type="button" class="castep-preset-chip" onclick="VASPAN_APP.applyPlotPreset('journal_tnr')">Journal (TNR)</button>
                  <button type="button" class="castep-preset-chip" onclick="VASPAN_APP.applyPlotPreset('acs_arial')">Nature / ACS</button>
                  <button type="button" class="castep-preset-chip" onclick="VASPAN_APP.applyPlotPreset('presentation')">Presentation</button>
                  <button type="button" class="castep-preset-chip" onclick="VASPAN_APP.applyPlotPreset('origin_grid')">Origin Grid</button>
                </span>
              </span>
              <div class="castep-tb-actions">
                <button type="button" class="btn btn-outline btn-sm" onclick="VASPAN_APP.applyPlotPreset('journal_tnr')">↺ Reset</button>
                <button type="button" class="btn btn-outline btn-sm" onclick="VASPAN_APP.togglePlotStyleBar(false)">✕ Hide</button>
              </div>
            </div>
            <div class="castep-tb-row">
              <span class="castep-ctrl-pill">
                <label class="castep-field-lbl">Font:</label>
                <select id="vaspan-ps-font" class="castep-input" style="max-width:132px;" onchange="VASPAN_APP.updatePlotStyle()">
                  <option value='"Times New Roman", Times, Georgia, serif'>Times New Roman</option>
                  <option value="Arial, Helvetica, sans-serif">Arial / Helvetica</option>
                  <option value='Georgia, "Times New Roman", serif'>Georgia Serif</option>
                  <option value='Calibri, "Segoe UI", sans-serif'>Calibri / Segoe UI</option>
                </select>
                <span class="castep-pill-sep"></span>
                <label class="castep-field-lbl">Title:</label><input id="vaspan-ps-title" type="number" min="10" max="22" value="14" class="castep-input-sm" style="width:40px;" oninput="VASPAN_APP.updatePlotStyle()"/>
                <label class="castep-field-lbl">Axis:</label><input id="vaspan-ps-axis" type="number" min="9" max="20" value="13" class="castep-input-sm" style="width:40px;" oninput="VASPAN_APP.updatePlotStyle()"/>
                <label class="castep-field-lbl">Ticks:</label><input id="vaspan-ps-tick" type="number" min="8" max="18" value="12" class="castep-input-sm" style="width:40px;" oninput="VASPAN_APP.updatePlotStyle()"/>
                <label class="castep-field-lbl">Legend:</label><input id="vaspan-ps-legend" type="number" min="8" max="16" value="11" class="castep-input-sm" style="width:40px;" oninput="VASPAN_APP.updatePlotStyle()"/>
              </span>
              <span class="castep-ctrl-pill">
                <label class="castep-field-lbl">DPI:</label>
                <select id="vaspan-ps-dpi" class="castep-input" style="font-weight:700;" onchange="VASPAN_APP.updatePlotStyle()">
                  <option value="3">300 DPI</option><option value="4" selected>400 DPI</option><option value="6">600 DPI</option>
                </select>
                <label class="castep-chk-lbl"><input id="vaspan-ps-bold" type="checkbox" checked onchange="VASPAN_APP.updatePlotStyle()"/> Bold</label>
                <label class="castep-field-lbl">Border:</label><input id="vaspan-ps-border" type="number" min="0.8" max="3.5" step="0.2" value="1.8" class="castep-input-sm" style="width:42px;" oninput="VASPAN_APP.updatePlotStyle()"/>
                <label class="castep-field-lbl">Line:</label><input id="vaspan-ps-line" type="number" min="0.8" max="4.0" step="0.2" value="1.8" class="castep-input-sm" style="width:42px;" oninput="VASPAN_APP.updatePlotStyle()"/>
                <label class="castep-field-lbl">Ticks:</label>
                <select id="vaspan-ps-tickdir" class="castep-input" style="max-width:74px;" onchange="VASPAN_APP.updatePlotStyle()"><option value="in">Inward</option><option value="out">Outward</option><option value="none">None</option></select>
                <label class="castep-field-lbl">Grid:</label>
                <select id="vaspan-ps-grid" class="castep-input" style="max-width:68px;" onchange="VASPAN_APP.updatePlotStyle()"><option value="off">Off</option><option value="subtle">Subtle</option><option value="normal">Visible</option></select>
              </span>
            </div>
          </div>

          <!-- ================================================================ -->
          <!-- PANE 1: CASTAN-IDENTICAL VESTA 3D STRUCTURE VIEWER & BUILDER     -->
          <!-- ================================================================ -->
          <div id="vaspan-pane-builder" class="castep-stage-pane active" style="padding:0;">
            <!-- 1. TOP VESTA TOOLBAR -->
            <div class="vesta-top-toolbar">
              <div class="vesta-tb-group">
                <button type="button" class="vesta-ax-btn" onclick="VASPAN_APP.setView('a')" title="View along a-axis">a</button>
                <button type="button" class="vesta-ax-btn" onclick="VASPAN_APP.setView('b')" title="View along b-axis">b</button>
                <button type="button" class="vesta-ax-btn" onclick="VASPAN_APP.setView('c')" title="View along c-axis">c</button>
                <button type="button" class="vesta-ax-btn" onclick="VASPAN_APP.setView('a_star')" title="View along reciprocal a*">a*</button>
                <button type="button" class="vesta-ax-btn" onclick="VASPAN_APP.setView('b_star')" title="View along reciprocal b*">b*</button>
                <button type="button" class="vesta-ax-btn" onclick="VASPAN_APP.setView('c_star')" title="View along reciprocal c*">c*</button>
                <button type="button" class="vesta-ax-btn" onclick="VASPAN_APP.setView('iso')" title="Standard 3D Orientation">🌐</button>
              </div>
              <span class="vesta-tb-sep"></span>
              <div class="vesta-tb-group">
                <button type="button" class="vesta-icon-btn" onclick="VASPAN_APP.stepRot('up')" title="Rotate Up">⬆</button>
                <button type="button" class="vesta-icon-btn" onclick="VASPAN_APP.stepRot('down')" title="Rotate Down">⬇</button>
                <button type="button" class="vesta-icon-btn" onclick="VASPAN_APP.stepRot('left')" title="Rotate Left">⬅</button>
                <button type="button" class="vesta-icon-btn" onclick="VASPAN_APP.stepRot('right')" title="Rotate Right">➡</button>
                <button type="button" class="vesta-icon-btn" onclick="VASPAN_APP.stepRot('ccw')" title="Roll CCW">↺</button>
                <button type="button" class="vesta-icon-btn" onclick="VASPAN_APP.stepRot('cw')" title="Roll CW">↻</button>
                <span class="vesta-tb-lbl">°</span>
                <input type="number" id="vaspan-rot-step" class="vesta-tb-input" value="45" step="5" min="1" max="180" />
              </div>
              <span class="vesta-tb-sep"></span>
              <div class="vesta-tb-group">
                <button type="button" class="vesta-icon-btn" onclick="VASPAN_APP.stepPan(0,-1)" title="Pan Up">△</button>
                <button type="button" class="vesta-icon-btn" onclick="VASPAN_APP.stepPan(0,1)" title="Pan Down">▽</button>
                <button type="button" class="vesta-icon-btn" onclick="VASPAN_APP.stepPan(-1,0)" title="Pan Left">◁</button>
                <button type="button" class="vesta-icon-btn" onclick="VASPAN_APP.stepPan(1,0)" title="Pan Right">▷</button>
                <span class="vesta-tb-lbl">px</span>
                <input type="number" id="vaspan-pan-step" class="vesta-tb-input" value="15" step="5" min="1" max="200" style="width:42px;" />
              </div>
              <span class="vesta-tb-sep"></span>
              <div class="vesta-tb-group">
                <button type="button" class="vesta-icon-btn" onclick="VASPAN_APP.stepZoom(1)" title="Zoom In">＋</button>
                <button type="button" class="vesta-icon-btn" onclick="VASPAN_APP.stepZoom(-1)" title="Zoom Out">－</button>
                <button type="button" class="vesta-icon-btn" onclick="VASPAN_APP.fitView()" title="Fit to Screen">⊡</button>
                <span class="vesta-tb-lbl">%</span>
                <input type="number" id="vaspan-zoom-step" class="vesta-tb-input" value="15" step="5" min="5" max="100" style="width:42px;" />
              </div>
              <span class="vesta-tb-sep"></span>
              <div class="vesta-tb-group" style="margin-left:auto;">
                <button type="button" class="vesta-icon-btn" onclick="VASPAN_APP.undo()" title="Undo">↩ Undo</button>
                <button type="button" class="vesta-icon-btn" onclick="VASPAN_APP.redo()" title="Redo">↪ Redo</button>
                <button type="button" class="vesta-icon-btn" onclick="VASPAN_APP.resetStructure()" title="Reset to original">🔄 Reset</button>
                <button type="button" class="vesta-icon-btn" onclick="VASPAN_APP.copy3DHD()" title="Copy High-Res 3D Image">📋 Copy HD</button>
                <button type="button" class="vesta-icon-btn" onclick="VASPAN_APP.export3DPNG()" title="Export 3D PNG">📷 PNG</button>
              </div>
            </div>

            <!-- 2. MAIN VESTA 3-ZONE WORKSPACE -->
            <div class="vesta-workspace-body">
              <!-- Zone A: Vertical Left Tool Strip -->
              <div class="vesta-vertical-tools">
                <button type="button" class="vesta-vtool-btn active" data-vtool="rotate" onclick="VASPAN_APP.set3DTool('rotate', this)" title="Rotate Mode — Drag to orbit, click atom to select">✥</button>
                <button type="button" class="vesta-vtool-btn" data-vtool="select" onclick="VASPAN_APP.set3DTool('select', this)" title="Box Select Mode — Drag rectangle to multi-select atoms">
                  <svg width="18" height="18" viewBox="0 0 20 20" fill="none" style="display:block;"><path d="M3.5 2.5L3.5 14.2L6.9 11.1L9.3 15.8L11.2 14.8L8.8 10.2L13.1 10.2L3.5 2.5Z" fill="#ffffff" stroke="#0f172a" stroke-width="1.4" stroke-linejoin="round"/><rect x="10.5" y="12.5" width="7.5" height="5.5" rx="0.8" fill="rgba(37,99,235,0.14)" stroke="#1d4ed8" stroke-width="1.3" stroke-dasharray="2 1.5"/></svg>
                </button>
                <button type="button" class="vesta-vtool-btn" data-vtool="pan" onclick="VASPAN_APP.set3DTool('pan', this)" title="Pan View">✋</button>
                <button type="button" class="vesta-vtool-btn" data-vtool="zoom" onclick="VASPAN_APP.set3DTool('zoom', this)" title="Zoom View">🔍</button>
                <span class="vesta-vtool-sep"></span>
                <button type="button" class="vesta-vtool-btn" data-vtool="distance" onclick="VASPAN_APP.set3DTool('distance', this)" title="Measure Bond Distance d(i-j) — Click 2 atoms">📏</button>
                <button type="button" class="vesta-vtool-btn" data-vtool="angle" onclick="VASPAN_APP.set3DTool('angle', this)" title="Measure Bond Angle θ(i-j-k) — Click 3 atoms">📐</button>
                <button type="button" class="vesta-vtool-btn" data-vtool="adsorb" onclick="VASPAN_APP.set3DTool('adsorb', this)" title="Click-to-Adsorb above clicked surface atom">🎯</button>
                <button type="button" class="vesta-vtool-btn" data-vtool="delete" onclick="VASPAN_APP.set3DTool('delete', this)" title="Click-to-Delete Atom (Vacancy)">🗑️</button>
                <span class="vesta-vtool-sep"></span>
                <button type="button" class="vesta-vtool-btn" onclick="VASPAN_APP.clear3DMeasures()" title="Clear Selection &amp; Measurements">🧹</button>
              </div>

              <!-- Zone B: Exact 5-Tab VESTA Control Dock -->
              <div class="vesta-left-dock">
                <div class="vesta-dock-tabs">
                  <button type="button" class="vesta-dock-tab active" data-vdock="style" onclick="VASPAN_APP.switchVestaDock('style')">Style</button>
                  <button type="button" class="vesta-dock-tab" data-vdock="cell" onclick="VASPAN_APP.switchVestaDock('cell')">Cell</button>
                  <button type="button" class="vesta-dock-tab" data-vdock="strain" onclick="VASPAN_APP.switchVestaDock('strain')">Strain</button>
                  <button type="button" class="vesta-dock-tab" data-vdock="adsorb" onclick="VASPAN_APP.switchVestaDock('adsorb')">Adsorb</button>
                  <button type="button" class="vesta-dock-tab" data-vdock="objects" onclick="VASPAN_APP.switchVestaDock('objects')">Objects</button>
                </div>

                <!-- DOCK 1: STYLE -->
                <div id="vaspan-dock-style" class="vesta-dock-pane active">
                  <fieldset class="vesta-fieldset">
                    <legend>Structural models</legend>
                    <label class="vesta-chk-row"><input type="checkbox" checked onchange="VASPAN_APP.set3DOpt('showModels', this.checked)"/> Show models</label>
                    <div class="vesta-prop-row" style="margin:3px 0 4px 0;">
                      <span>Boundary:</span>
                      <select class="vesta-dock-select" onchange="VASPAN_APP.set3DOpt('boundaryMode', this.value)">
                        <option value="complete" selected>Complete</option>
                        <option value="in-cell">In-Cell</option>
                        <option value="asymmetric">Raw Cell</option>
                      </select>
                    </div>
                    <label class="vesta-chk-row"><input type="checkbox" checked onchange="VASPAN_APP.set3DOpt('showBonds', this.checked)"/> Show chemical bonds</label>
                    <label class="vesta-chk-row"><input type="checkbox" checked onchange="VASPAN_APP.set3DOpt('showBox', this.checked)"/> Show unit cell box</label>
                    <label class="vesta-chk-row"><input type="checkbox" onchange="VASPAN_APP.set3DOpt('showLabels', this.checked)"/> Show atom labels</label>
                    <label class="vesta-chk-row"><input type="checkbox" onchange="VASPAN_APP.set3DOpt('showAdsorptionSites', this.checked)"/> Show adsorption candidate sites</label>
                    <label class="vesta-chk-row"><input type="checkbox" onchange="VASPAN_APP.set3DOpt('showForces', this.checked)"/> Show atomic force vectors</label>
                    <label class="vesta-chk-row"><input type="checkbox" onchange="VASPAN_APP.set3DOpt('showSpins', this.checked)"/> Show magnetic spin arrows (↑/↓)</label>
                    <label class="vesta-chk-row"><input type="checkbox" checked onchange="VASPAN_APP.set3DOpt('showSelDyn', this.checked)"/> Highlight frozen Selective Dynamics</label>

                    <div class="vesta-sub-box">
                      <div class="vesta-sub-title">Display Style</div>
                      <label class="vesta-radio-row"><input type="radio" name="vaspan-model-style" value="ball-stick" checked onchange="VASPAN_APP.set3DOpt('style', this.value)"/> Ball-and-stick</label>
                      <label class="vesta-radio-row"><input type="radio" name="vaspan-model-style" value="stick" onchange="VASPAN_APP.set3DOpt('style', this.value)"/> Stick</label>
                      <label class="vesta-radio-row"><input type="radio" name="vaspan-model-style" value="space-fill" onchange="VASPAN_APP.set3DOpt('style', this.value)"/> Space-filling (CPK)</label>
                      <label class="vesta-radio-row"><input type="radio" name="vaspan-model-style" value="polyhedral" onchange="VASPAN_APP.set3DOpt('style', this.value)"/> Polyhedral</label>
                      <label class="vesta-radio-row"><input type="radio" name="vaspan-model-style" value="wireframe" onchange="VASPAN_APP.set3DOpt('style', this.value)"/> Wireframe</label>
                    </div>
                  </fieldset>

                  <fieldset class="vesta-fieldset">
                    <legend>Display Properties &amp; Bonds</legend>
                    <div class="vesta-slider-block">
                      <div class="vesta-slider-head">
                        <span>Ball radius:</span>
                        <div class="vesta-slider-num-wrap">
                          <input type="number" id="vaspan-atom-scale-num" class="vesta-slider-num" value="1.00" min="0.20" max="2.00" step="0.05" oninput="VASPAN_APP.setSliderProp('atomScale', this.value)"/>
                          <span class="vesta-slider-unit">×</span>
                        </div>
                      </div>
                      <input type="range" id="vaspan-atom-scale-slider" class="vesta-slider-range" min="0.25" max="1.75" step="0.05" value="1.00" oninput="VASPAN_APP.setSliderProp('atomScale', this.value)"/>
                      <div class="vesta-slider-ticks" id="vaspan-atom-scale-ticks">
                        ${[0.25, 0.5, 0.75, 1.0, 1.25, 1.5, 1.75].map(v => `<button type="button" class="vesta-tick-btn ${v === 1.0 ? "active" : ""}" data-val="${v}" onclick="VASPAN_APP.setSliderProp('atomScale', ${v})">${v === 0.25 ? ".25" : (v === 0.75 ? ".75" : (v % 1 === 0 ? v.toFixed(1) : String(v)))}</button>`).join("")}
                      </div>
                    </div>
                    <div class="vesta-slider-block">
                      <div class="vesta-slider-head">
                        <span>Stick width:</span>
                        <div class="vesta-slider-num-wrap">
                          <input type="number" id="vaspan-bond-scale-num" class="vesta-slider-num" value="1.00" min="0.20" max="2.00" step="0.05" oninput="VASPAN_APP.setSliderProp('bondScale', this.value)"/>
                          <span class="vesta-slider-unit">×</span>
                        </div>
                      </div>
                      <input type="range" id="vaspan-bond-scale-slider" class="vesta-slider-range" min="0.25" max="1.75" step="0.05" value="1.00" oninput="VASPAN_APP.setSliderProp('bondScale', this.value)"/>
                      <div class="vesta-slider-ticks" id="vaspan-bond-scale-ticks">
                        ${[0.25, 0.5, 0.75, 1.0, 1.25, 1.5, 1.75].map(v => `<button type="button" class="vesta-tick-btn ${v === 1.0 ? "active" : ""}" data-val="${v}" onclick="VASPAN_APP.setSliderProp('bondScale', ${v})">${v === 0.25 ? ".25" : (v === 0.75 ? ".75" : (v % 1 === 0 ? v.toFixed(1) : String(v)))}</button>`).join("")}
                      </div>
                    </div>
                    <div class="vesta-prop-row"><span>Bond cutoff:</span><input type="number" class="vesta-dock-input" value="1.15" step="0.02" min="0.8" max="1.6" onchange="VASPAN_APP.set3DOpt('bondFactor', Number(this.value))"/></div>
                    <div class="vesta-prop-row"><span>Bond color:</span><select class="vesta-dock-select" onchange="VASPAN_APP.set3DOpt('bondColorMode', this.value)"><option value="bicolor" selected>Bi-color</option><option value="uniform">Silver</option></select></div>
                    <div class="vesta-prop-row"><span>Background:</span><select class="vesta-dock-select" onchange="VASPAN_APP.set3DOpt('bgTheme', this.value)"><option value="white" selected>Pure White</option><option value="dark">Dark Slate</option></select></div>
                    <div class="vesta-prop-row"><span>Projection:</span><select class="vesta-dock-select" onchange="VASPAN_APP.set3DOpt('projection', this.value)"><option value="ortho" selected>Orthographic</option><option value="persp">Perspective</option></select></div>
                  </fieldset>

                  <fieldset class="vesta-fieldset">
                    <legend>Volumetric Δρ Clouds (CHGCAR / PARCHG)</legend>
                    <label class="vesta-chk-row"><input type="checkbox" id="vaspan-chk-show-chdiff" onchange="VASPAN_APP.set3DOpt('showChdiffIso', this.checked)"/> Show 3D Δρ Electron Clouds</label>
                    <label class="vesta-chk-row"><input type="checkbox" id="vaspan-chk-show-chdiff-slice" onchange="VASPAN_APP.set3DOpt('showChdiffSlice', this.checked)"/> Show 2D Volumetric Slice in Cell</label>
                    <div class="vesta-prop-row" style="margin-top:4px;"><span>Isovalue (e/Å³):</span><input type="number" id="vaspan-chdiff-iso-input" class="vesta-dock-input" value="0.018" step="0.002" min="0.0005" max="1.5" onchange="VASPAN_APP.set3DOpt('chdiffIso', Number(this.value))"/></div>
                    <div class="vesta-prop-row"><span>3D style:</span><select class="vesta-dock-select" onchange="VASPAN_APP.set3DOpt('chdiffStyle', this.value)"><option value="mesh" selected>💎 Smooth 3D Surface</option><option value="shaded">🫧 Shaded Iso</option><option value="clouds">☁️ Soft Clouds</option></select></div>
                  </fieldset>

                  <div class="vesta-dialog-btns">
                    <button type="button" class="vesta-dlg-btn" onclick="VASPAN_APP.switchVestaDock('cell')">Boundary...</button>
                    <button type="button" class="vesta-dlg-btn" onclick="VASPAN_APP.switchVestaDock('adsorb')">Adsorption...</button>
                    <button type="button" class="vesta-dlg-btn" onclick="VASPAN_APP.switchVestaDock('objects')">Objects...</button>
                  </div>
                </div>

                <!-- DOCK 2: CELL, BOUNDARY, SUPERCELL, LATTICE & SLAB CUTTER -->
                <div id="vaspan-dock-cell" class="vesta-dock-pane">
                  <fieldset class="vesta-fieldset">
                    <legend>Fractional Boundary Ranges</legend>
                    <div class="vesta-bnd-grid">
                      <span class="vesta-bnd-lbl">x:</span><input type="number" id="vaspan-bnd-xmin" class="vesta-dock-input" step="0.1" value="0.0"/><span class="vesta-bnd-dash">–</span><input type="number" id="vaspan-bnd-xmax" class="vesta-dock-input" step="0.1" value="1.0"/>
                      <span class="vesta-bnd-lbl">y:</span><input type="number" id="vaspan-bnd-ymin" class="vesta-dock-input" step="0.1" value="0.0"/><span class="vesta-bnd-dash">–</span><input type="number" id="vaspan-bnd-ymax" class="vesta-dock-input" step="0.1" value="1.0"/>
                      <span class="vesta-bnd-lbl">z:</span><input type="number" id="vaspan-bnd-zmin" class="vesta-dock-input" step="0.1" value="0.0"/><span class="vesta-bnd-dash">–</span><input type="number" id="vaspan-bnd-zmax" class="vesta-dock-input" step="0.1" value="1.0"/>
                    </div>
                    <button type="button" class="btn btn-primary btn-sm" style="width:100%;margin-top:6px;padding:4px 8px;font-size:11px;" onclick="VASPAN_APP.applyBoundaryFromInputs()">Apply Boundary Range</button>
                    <div class="vesta-chip-grid-2" style="margin-top:5px;">
                      <button type="button" class="castep-preset-chip" onclick="VASPAN_APP.setBoundaryPreset(0,1,0,1,0,1)">1×1×1</button>
                      <button type="button" class="castep-preset-chip" onclick="VASPAN_APP.setBoundaryPreset(0,2,0,2,0,1)">2×2×1 View</button>
                      <button type="button" class="castep-preset-chip" onclick="VASPAN_APP.setBoundaryPreset(0,3,0,3,0,1)">3×3×1 View</button>
                      <button type="button" class="castep-preset-chip" onclick="VASPAN_APP.setBoundaryPreset(-0.1,1.1,-0.1,1.1,0,1)">±0.1 Margin</button>
                    </div>
                  </fieldset>

                  <fieldset class="vesta-fieldset">
                    <legend>Supercell &amp; Lattice Parameters</legend>
                    <div class="vesta-sc-row">
                      <input type="number" id="vaspan-sc-na" class="vesta-dock-input vesta-num-center" value="2" min="1" max="8"/>
                      <span class="vesta-sc-x">×</span>
                      <input type="number" id="vaspan-sc-nb" class="vesta-dock-input vesta-num-center" value="2" min="1" max="8"/>
                      <span class="vesta-sc-x">×</span>
                      <input type="number" id="vaspan-sc-nc" class="vesta-dock-input vesta-num-center" value="1" min="1" max="8"/>
                      <button type="button" class="btn btn-primary btn-sm" style="padding:4px 7px;font-size:11px;" onclick="VASPAN_APP.applySupercellFromInputs()">Build</button>
                    </div>
                    <div class="vesta-chip-grid-4" style="margin-top:5px;">
                      <button type="button" class="castep-preset-chip" onclick="VASPAN_APP.applySupercell(2,2,1)">2×2×1</button>
                      <button type="button" class="castep-preset-chip" onclick="VASPAN_APP.applySupercell(3,3,1)">3×3×1</button>
                      <button type="button" class="castep-preset-chip" onclick="VASPAN_APP.applySupercell(4,4,1)">4×4×1</button>
                      <button type="button" class="castep-preset-chip" onclick="VASPAN_APP.applySupercell(2,2,2)">2×2×2</button>
                    </div>
                    <div class="vesta-lat-grid" style="margin-top:6px;">
                      <div><label class="castep-field-lbl">a (Å)</label><input type="number" id="vaspan-lat-a" class="vesta-dock-input" step="0.001"/></div>
                      <div><label class="castep-field-lbl">b (Å)</label><input type="number" id="vaspan-lat-b" class="vesta-dock-input" step="0.001"/></div>
                      <div><label class="castep-field-lbl">c (Å)</label><input type="number" id="vaspan-lat-c" class="vesta-dock-input" step="0.001"/></div>
                      <div><label class="castep-field-lbl">α (°)</label><input type="number" id="vaspan-lat-alpha" class="vesta-dock-input" step="0.1"/></div>
                      <div><label class="castep-field-lbl">β (°)</label><input type="number" id="vaspan-lat-beta" class="vesta-dock-input" step="0.1"/></div>
                      <div><label class="castep-field-lbl">γ (°)</label><input type="number" id="vaspan-lat-gamma" class="vesta-dock-input" step="0.1"/></div>
                    </div>
                    <button type="button" class="btn btn-outline btn-sm" style="width:100%;margin-top:6px;font-size:11px;padding:4px;" onclick="VASPAN_APP.applyLatticeFromInputs()">Apply Lattice Parameters</button>
                  </fieldset>

                  <fieldset class="vesta-fieldset">
                    <legend>Surface Slab Cutter (hkl) &amp; Vacuum</legend>
                    <div class="vesta-hkl-row">
                      <span style="font-size:10.5px;font-weight:700;">hkl:</span>
                      <input type="number" id="vaspan-slab-h" class="vesta-dock-input vesta-num-center" value="0"/>
                      <input type="number" id="vaspan-slab-k" class="vesta-dock-input vesta-num-center" value="0"/>
                      <input type="number" id="vaspan-slab-l" class="vesta-dock-input vesta-num-center" value="1"/>
                      <span style="font-size:10.5px;font-weight:700;">L:</span>
                      <input type="number" id="vaspan-slab-layers" class="vesta-dock-input vesta-num-center" value="1" min="1" max="8"/>
                      <button type="button" class="btn btn-primary btn-sm" style="padding:3px 6px;font-size:10.5px;" onclick="VASPAN_APP.cutSlabFromInputs()">Cut</button>
                    </div>
                    <div class="vesta-chip-grid-4" style="margin-top:5px;">
                      <button type="button" class="castep-preset-chip" onclick="VASPAN_APP.setMiller(0,0,1)">(001)</button>
                      <button type="button" class="castep-preset-chip" onclick="VASPAN_APP.setMiller(1,0,0)">(100)</button>
                      <button type="button" class="castep-preset-chip" onclick="VASPAN_APP.setMiller(1,1,0)">(110)</button>
                      <button type="button" class="castep-preset-chip" onclick="VASPAN_APP.setMiller(1,1,1)">(111)</button>
                    </div>
                    <div class="vesta-vac-grid" style="margin-top:6px;">
                      <div><label class="castep-field-lbl">Vacuum (Å)</label><input type="number" id="vaspan-vac-thickness" class="vesta-dock-input" step="0.5" value="20.0"/></div>
                      <div><label class="castep-field-lbl">Alignment</label><select id="vaspan-vac-align" class="vesta-dock-select"><option value="center">Center (z=0.5)</option><option value="bottom">Bottom (2.0Å)</option></select></div>
                    </div>
                    <button type="button" class="btn btn-teal btn-sm" style="width:100%;margin-top:6px;font-size:11px;padding:5px 8px;" onclick="VASPAN_APP.applyVacuumFromInputs()">🌌 Apply Vacuum &amp; Center Slab</button>
                  </fieldset>
                </div>

                <!-- DOCK 3: STRAIN ENGINEERING GENERATOR -->
                <div id="vaspan-dock-strain" class="vesta-dock-pane">
                  <div class="vesta-strain-ref-bar">
                    <div id="vaspan-strain-ref-badge" class="vesta-strain-ref-txt">0% Ref: Ready</div>
                    <div style="display:flex;gap:3px;">
                      <button type="button" class="castep-preset-chip" style="padding:2px 5px;font-size:9.8px;" onclick="VASPAN_APP.pinStrainRef()">📌 Pin 0%</button>
                      <button type="button" class="castep-preset-chip" style="padding:2px 5px;font-size:9.8px;" onclick="VASPAN_APP.restoreStrainRef()">↺ 0%</button>
                    </div>
                  </div>
                  <fieldset class="vesta-fieldset">
                    <legend>Strain Type &amp; Illustration</legend>
                    <select id="vaspan-strain-mode" class="vesta-dock-select" style="width:100%;font-weight:700;" onchange="VASPAN_APP.onStrainModeChange(this.value)">
                      <option value="biaxial" selected>Biaxial In-Plane (εxx = εyy)</option>
                      <option value="uniaxial_x">Uniaxial-X / Zigzag (εxx)</option>
                      <option value="uniaxial_y">Uniaxial-Y / Armchair (εyy)</option>
                      <option value="uniaxial_z">Out-of-Plane / Vertical (εzz)</option>
                      <option value="shear_xy">In-Plane Shear (γxy)</option>
                      <option value="hydrostatic">Hydrostatic / Volumetric (εV)</option>
                      <option value="custom">Custom 3×3 Voigt Tensor</option>
                    </select>
                    <div class="vesta-strain-svg-wrap"><svg id="vaspan-strain-svg" viewBox="0 0 236 114" width="100%" height="114"></svg></div>
                    <div id="vaspan-strain-formula" class="vesta-strain-formula"></div>
                    <div id="vaspan-strain-desc" class="vesta-strain-desc"></div>
                  </fieldset>
                  <fieldset class="vesta-fieldset">
                    <legend>Interactive Strain &amp; Live 3D</legend>
                    <div id="vaspan-strain-single-row">
                      <div class="vesta-prop-row" style="margin-bottom:4px;"><span style="font-weight:700;">Strain ε (%):</span><input type="number" id="vaspan-strain-val" class="vesta-dock-input vesta-num-center" value="0.0" step="0.5" min="-25" max="25" style="width:62px;" oninput="VASPAN_APP.onStrainValInput(this.value)"/></div>
                      <input type="range" id="vaspan-strain-slider" class="vesta-slider" min="-10" max="10" step="0.5" value="0" oninput="VASPAN_APP.onStrainValInput(this.value)"/>
                      <div class="vesta-strain-chips">
                        ${[-6, -4, -2, 0, 2, 4, 6].map(v => `<button type="button" class="castep-preset-chip" onclick="VASPAN_APP.onStrainValInput(${v})">${v > 0 ? "+" : ""}${v}%</button>`).join("")}
                      </div>
                    </div>
                    <div id="vaspan-strain-poisson-row" class="vesta-prop-row vesta-strain-hidden" style="margin-top:6px;"><span>Poisson ν:</span><input type="number" class="vesta-dock-input vesta-num-center" value="0.00" step="0.05" style="width:60px;" onchange="VASPAN_APP.setStrainOpt('strainPoisson', Number(this.value))"/></div>
                    <div id="vaspan-strain-zmode-row" class="vesta-prop-row vesta-strain-hidden" style="margin-top:6px;"><span>Apply ε<sub>zz</sub>:</span><select class="vesta-dock-select" onchange="VASPAN_APP.setStrainOpt('strainZMode', this.value)"><option value="cell_c">Cell c-axis</option><option value="slab_atoms">Slab Atoms</option></select></div>
                    <div id="vaspan-strain-shearkind-row" class="vesta-prop-row vesta-strain-hidden" style="margin-top:6px;"><span>Shear:</span><select class="vesta-dock-select" onchange="VASPAN_APP.setStrainOpt('strainShearKind', this.value)"><option value="pure">Pure (γ/2)</option><option value="simple">Simple (γ)</option></select></div>
                    <div id="vaspan-strain-custom-box" class="vesta-strain-hidden" style="margin-top:4px;">
                      <div class="vesta-lat-grid">
                        ${["exx", "eyy", "ezz", "gxy", "gxz", "gyz"].map(k => `<div><label class="castep-field-lbl">${k} (%)</label><input type="number" class="vesta-dock-input" step="0.5" value="0" oninput="VASPAN_APP.setStrainCustom('${k}', Number(this.value))"/></div>`).join("")}
                      </div>
                    </div>
                    <div id="vaspan-strain-lattice-preview" class="vesta-strain-lat-box"></div>
                    <div style="display:grid;grid-template-columns:1fr 1fr;gap:4px;margin-top:6px;">
                      <button type="button" class="btn btn-primary btn-sm" style="font-size:10.5px;padding:4px 6px;" onclick="VASPAN_APP.commitStrainTo3D()">✓ Apply to 3D</button>
                      <button type="button" class="btn btn-outline btn-sm" style="font-size:10.5px;padding:4px 6px;" onclick="VASPAN_APP.saveToLibrary()">💎 + Library</button>
                    </div>
                  </fieldset>
                  <fieldset class="vesta-fieldset">
                    <legend>Batch VASP Strain Series (.zip)</legend>
                    <div class="vesta-lat-grid">
                      <div><label class="castep-field-lbl">Min (%)</label><input type="number" id="vaspan-strain-bmin" class="vesta-dock-input" step="0.5" value="-6" oninput="VASPAN_APP.updateStrainDockUI()"/></div>
                      <div><label class="castep-field-lbl">Max (%)</label><input type="number" id="vaspan-strain-bmax" class="vesta-dock-input" step="0.5" value="6" oninput="VASPAN_APP.updateStrainDockUI()"/></div>
                      <div><label class="castep-field-lbl">Step (%)</label><input type="number" id="vaspan-strain-bstep" class="vesta-dock-input" step="0.5" min="0.1" value="2" oninput="VASPAN_APP.updateStrainDockUI()"/></div>
                    </div>
                    <div id="vaspan-strain-batch-summary" class="vesta-strain-batch-pill"></div>
                    <div style="margin-top:5px;">
                      <label class="castep-field-lbl">Export Bundle</label>
                      <select id="vaspan-strain-bfmt" class="vesta-dock-select" style="width:100%;">
                        <option value="vasp_bundle" selected>Full VASP Pack (POSCAR + INCAR + KPOINTS + submit.sh)</option>
                        <option value="poscar">POSCAR Only</option>
                        <option value="cif">CIF Files</option>
                        <option value="all">All Formats</option>
                      </select>
                    </div>
                    <button type="button" class="btn btn-teal btn-sm" style="width:100%;margin-top:7px;font-size:11px;padding:5px 8px;" onclick="VASPAN_APP.exportStrainSeriesZip()">📦 Export VASP Strain Series (.zip)</button>
                  </fieldset>
                </div>

                <!-- DOCK 4: ADSORPTION, DEFECTS, JANUS & SELECTIVE DYNAMICS -->
                <div id="vaspan-dock-adsorb" class="vesta-dock-pane">
                  <fieldset class="vesta-fieldset">
                    <legend>Surface Adsorption (Top / Bridge / Hollow)</legend>
                    <div><label class="castep-field-lbl">Site Type</label>
                      <select id="vaspan-ads-site-type" class="castep-input" onchange="VASPAN_APP.refreshAdsorbSites()">
                        <option value="top">🎯 Top (Atop) — Above Surface Atom</option>
                        <option value="bridge">🌉 Bridge — Midpoint of 2 Atoms</option>
                        <option value="hollow3">🔺 3-Fold Hollow (FCC / HCP)</option>
                        <option value="hollow4">💠 4-Fold Hollow</option>
                        <option value="custom">📍 Custom Fractional (u, v, w)</option>
                      </select>
                    </div>
                    <div style="margin-top:6px;"><label class="castep-field-lbl">Adsorbate Atom / Molecule</label>
                      <select id="vaspan-ads-species" class="castep-input">
                        <optgroup label="Single Atoms">
                          ${["H", "Li", "Na", "K", "O", "N", "P", "S", "Se", "Te", "C", "F", "Cl", "Pt", "Au", "Fe", "Co", "Ni", "Cu", "Mo", "W", "Si"].map(e => `<option value="${e}">${e}</option>`).join("")}
                        </optgroup>
                        <optgroup label="Molecules &amp; Catalytic Intermediates">
                          ${["H2", "O2", "H2O", "OH", "OOH", "CO", "CO2", "NH3", "N2", "NO"].map(m => `<option value="${m}">${m}</option>`).join("")}
                        </optgroup>
                      </select>
                    </div>
                    <div style="margin-top:6px;">
                      <div style="display:flex;justify-content:space-between;"><label class="castep-field-lbl">Candidate Sites</label><button type="button" class="castep-link-btn" onclick="VASPAN_APP.refreshAdsorbSites()">🔍 Refresh</button></div>
                      <select id="vaspan-ads-site-select" class="castep-input" style="font-family:monospace;font-size:11px;"></select>
                    </div>
                    <div class="castep-grid-3" style="margin-top:6px;">
                      <div><label class="castep-field-lbl">d<sub>z</sub> (Å)</label><input type="number" id="vaspan-ads-height" class="castep-input" step="0.1" value="1.80"/></div>
                      <div><label class="castep-field-lbl">Side</label><select id="vaspan-ads-side" class="castep-input" onchange="VASPAN_APP.refreshAdsorbSites()"><option value="top">Top (+z)</option><option value="bottom">Bottom (-z)</option></select></div>
                      <div><label class="castep-field-lbl">Orient</label><select id="vaspan-ads-orient" class="castep-input"><option value="vertical">Vertical</option><option value="horizontal">Flat</option></select></div>
                    </div>
                    <button type="button" class="btn btn-primary btn-sm" style="width:100%;margin-top:7px;font-size:11.5px;" onclick="VASPAN_APP.placeAdsorbateAtSelectedSite()">➕ Place Adsorbate at Site</button>
                    <button type="button" class="btn btn-outline btn-sm" style="width:100%;margin-top:4px;font-size:11px;" onclick="VASPAN_APP.placeAdsorbateAboveSelectedAtoms()">🎯 Place Above Clicked 3D Atom(s)</button>
                  </fieldset>

                  <fieldset class="vesta-fieldset">
                    <legend>Defects, Janus &amp; Selective Dynamics</legend>
                    <div style="display:flex;gap:4px;align-items:center;flex-wrap:wrap;">
                      <button type="button" class="btn btn-outline btn-sm" style="color:#dc2626;border-color:#fecaca;font-size:11px;padding:3px 7px;" onclick="VASPAN_APP.deleteSelectedAtoms()">🗑️ Vacancy</button>
                      <span style="font-size:11px;">Sub →</span>
                      <input type="text" id="vaspan-sub-el" class="castep-input-sm" value="Te" style="width:38px;text-align:center;font-weight:700;"/>
                      <button type="button" class="btn btn-outline btn-sm" style="font-size:11px;padding:3px 7px;" onclick="VASPAN_APP.subSelectedAtoms()">🔄 Replace</button>
                    </div>
                    <div style="display:flex;gap:3px;align-items:center;margin-top:6px;padding-top:6px;border-top:1px dashed #cbd5e1;">
                      <select id="vaspan-janus-side" class="castep-input-sm" style="width:68px;"><option value="top">Top</option><option value="bottom">Bottom</option></select>
                      <input type="text" id="vaspan-janus-from" class="castep-input-sm" value="S" style="width:34px;text-align:center;font-weight:700;"/>
                      <span>→</span>
                      <input type="text" id="vaspan-janus-to" class="castep-input-sm" value="Te" style="width:34px;text-align:center;font-weight:700;"/>
                      <button type="button" class="btn btn-teal btn-sm" style="padding:3px 7px;font-size:11px;" onclick="VASPAN_APP.applyJanusSub()">Janus</button>
                    </div>
                    <div style="display:flex;gap:3px;flex-wrap:wrap;margin-top:6px;padding-top:6px;border-top:1px dashed #cbd5e1;align-items:center;">
                      <span style="font-size:11px;font-weight:700;">Fix w&lt;</span>
                      <input type="number" id="vaspan-fix-z-thresh" class="castep-input-sm" step="0.05" value="0.45" style="width:48px;"/>
                      <button type="button" class="castep-preset-chip" onclick="VASPAN_APP.fixBottomZ()">F F F</button>
                      <button type="button" class="castep-preset-chip" onclick="VASPAN_APP.unfixAllAtoms()">T T T</button>
                      <button type="button" class="castep-preset-chip" onclick="VASPAN_APP.wrapAtoms()">Wrap</button>
                    </div>
                  </fieldset>
                </div>

                <!-- DOCK 5: OBJECTS -->
                <div id="vaspan-dock-objects" class="vesta-dock-pane">
                  <fieldset class="vesta-fieldset">
                    <legend>Elements, CPK Colors &amp; Radii</legend>
                    <div id="vaspan-objects-elements-list" style="display:flex;flex-direction:column;gap:6px;"></div>
                  </fieldset>
                </div>
              </div>

              <!-- Zone C: Main VESTA White 3D Stage + Bottom Console -->
              <div class="vesta-main-viewport-col">
                <div class="vesta-doc-tabbar">
                  <div class="vesta-doc-tab active"><span id="vaspan-active-doc-label">📄 No Structure Loaded</span></div>
                  <div id="vaspan-active-tool-badge" style="font-size:11px;font-weight:700;color:#9a3412;padding:0 10px;white-space:nowrap;">Tool: Rotate</div>
                  <div style="margin-left:auto;display:flex;gap:5px;align-items:center;flex-wrap:nowrap;padding-right:6px;">
                    <button type="button" class="castep-preset-chip" style="white-space:nowrap;" onclick="VASPAN_APP.sendToXrd()" title="Send active structure to Powder XRD Simulator">🔬 XRD</button>
                    <button type="button" class="castep-preset-chip" style="white-space:nowrap;" onclick="VASPAN_APP.saveToMountedFolder()" title="Save VASP files directly to mounted folder">💾 Save to Folder</button>
                    <button type="button" class="castep-preset-chip" style="white-space:nowrap;" onclick="VASPAN_APP.saveToLibrary()" title="Add structure to Crystal Structures Library">💎 + Library</button>
                  </div>
                </div>

                <div class="vesta-3d-canvas-wrap" id="vaspan-3d-container">
                  <canvas id="vaspan-3d-canvas" width="900" height="500"></canvas>
                  <div id="vaspan-3d-legend" class="vesta-3d-legend"></div>
                  <div id="vaspan-3d-selection-hud" class="vesta-3d-hud">3D Crystal Viewer • Click atom to inspect • Use a, b, c buttons above for projections</div>
                </div>

                <!-- XDATCAR / Ionic Trajectory Player -->
                <div id="vaspan-geom-scrubber" class="castep-geom-scrubber" style="display:none;">
                  <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
                    <div style="display:flex;align-items:center;gap:6px;">
                      <span style="font-size:11.5px;font-weight:800;color:#9a3412;">🎞️ Trajectory (XDATCAR):</span>
                      <button type="button" class="castep-tool-btn" onclick="VASPAN_APP.selectTrajFrame(0)">⏮️ Init</button>
                      <button type="button" class="castep-tool-btn" id="vaspan-geom-play-btn" onclick="VASPAN_APP.toggleTrajPlayback()">▶️ Play</button>
                      <button type="button" class="castep-tool-btn" onclick="VASPAN_APP.selectTrajFrame(-1)">⏭️ Final</button>
                    </div>
                    <div style="flex:1;min-width:150px;display:flex;align-items:center;gap:8px;">
                      <input type="range" id="vaspan-geom-slider" min="0" max="0" value="0" style="flex:1;" oninput="VASPAN_APP.selectTrajFrame(Number(this.value))"/>
                      <span id="vaspan-geom-step-label" style="font-size:11.5px;font-weight:700;white-space:nowrap;">Frame 1 / 1</span>
                    </div>
                    <div id="vaspan-geom-metrics-label" style="font-size:11px;color:#334155;font-family:monospace;"></div>
                  </div>
                </div>

                <!-- Bottom VESTA Tabbed Console -->
                <div class="vesta-bottom-console">
                  <div id="vaspan-bottom-pane-output" class="vesta-bottom-pane active">
                    <pre id="vaspan-log-output-pre" class="vesta-log-pre"></pre>
                  </div>
                  <div id="vaspan-bottom-pane-coords" class="vesta-bottom-pane">
                    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;padding:6px 10px;background:#f8fafc;border-bottom:1px solid #e2e8f0;">
                      <div><strong style="font-size:12px;">Atomic Coordinates &amp; VASP Selective Dynamics</strong><span id="vaspan-atoms-count-badge" class="badge badge-blue" style="margin-left:6px;">0 atoms</span></div>
                      <div style="display:flex;gap:5px;flex-wrap:wrap;">
                        <button type="button" class="castep-preset-chip" onclick="VASPAN_APP.addManualAtom()">+ Add Atom</button>
                        <button type="button" class="castep-preset-chip" onclick="VASPAN_APP.sortAtomsBy('z')">Sort by Z</button>
                        <button type="button" class="castep-preset-chip" onclick="VASPAN_APP.sortAtomsBy('element')">Sort by Element</button>
                      </div>
                    </div>
                    <div class="castep-atoms-table-scroll" style="border:none;">
                      <table class="castep-atoms-table">
                        <thead><tr><th></th><th>#</th><th>Elem</th><th>Label</th><th>u</th><th>v</th><th>w</th><th>X (Å)</th><th>Y (Å)</th><th>Z (Å)</th><th>|F|</th><th>Mag</th><th>Sel. Dyn. (X Y Z)</th><th>Del</th></tr></thead>
                        <tbody id="vaspan-atoms-tbody"></tbody>
                      </table>
                    </div>
                  </div>
                  <div id="vaspan-bottom-pane-export" class="vesta-bottom-pane" style="padding:10px 12px;">
                    <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;">
                      <button type="button" class="btn btn-primary btn-sm" onclick="VASPAN_APP.saveToMountedFolder()">💾 Save 4 VASP Files to Mounted Folder</button>
                      <button type="button" class="btn btn-teal btn-sm" onclick="VASPAN_APP.exportZipPack()">📦 Export Full VASP Pack (.zip)</button>
                      <button type="button" class="btn btn-outline btn-sm" onclick="VASPAN_APP.saveToLibrary()">💎 Add to Crystal Library</button>
                    </div>
                    <div style="display:flex;gap:5px;align-items:center;flex-wrap:wrap;margin-top:8px;">
                      <span style="font-size:11.5px;font-weight:700;color:#475569;">Single File Export:</span>
                      <button type="button" class="castep-dl-pill" onclick="VASPAN_APP.downloadStructureFormat('poscar')">⬇ POSCAR</button>
                      <button type="button" class="castep-dl-pill" onclick="VASPAN_APP.downloadStructureFormat('incar')">⬇ INCAR</button>
                      <button type="button" class="castep-dl-pill" onclick="VASPAN_APP.downloadStructureFormat('kpoints')">⬇ KPOINTS</button>
                      <button type="button" class="castep-dl-pill" onclick="VASPAN_APP.downloadStructureFormat('cif')">⬇ .cif</button>
                      <button type="button" class="castep-dl-pill" onclick="VASPAN_APP.downloadStructureFormat('cell')">⬇ .cell</button>
                      <button type="button" class="castep-dl-pill" onclick="VASPAN_APP.downloadStructureFormat('xsd')">⬇ .xsd</button>
                      <button type="button" class="castep-dl-pill" onclick="VASPAN_APP.downloadStructureFormat('xyz')">⬇ .xyz</button>
                    </div>
                  </div>
                  <div id="vaspan-bottom-pane-terminal" class="vesta-bottom-pane" style="padding:0;"></div>
                  <div class="vesta-bottom-tabstrip">
                    <button type="button" class="vesta-btab active" data-vbpane="output" onclick="VASPAN_APP.switchVestaBottom('output')">Output</button>
                    <button type="button" class="vesta-btab" data-vbpane="coords" onclick="VASPAN_APP.switchVestaBottom('coords')">Summary &amp; Coordinates</button>
                    <button type="button" class="vesta-btab" data-vbpane="export" onclick="VASPAN_APP.switchVestaBottom('export')">Save &amp; Export Files</button>
                    <button type="button" class="vesta-btab" data-vbpane="terminal" onclick="VASPAN_APP.switchVestaBottom('terminal')">💻 Terminal</button>
                    <span id="vaspan-status-summary-line" style="margin-left:auto;font-size:11px;color:#475569;font-family:monospace;padding-right:8px;"></span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <!-- PANE 2: CONV. & EOS (SCF/Ionic + Birch–Murnaghan EOS + Multi-Run Series) -->
          <div id="vaspan-pane-convergence" class="castep-stage-pane">
            <div id="vaspan-conv-summary" class="vaspan-metric-strip"></div>
            <div class="castep-plot-toolbar castep-plot-dock">
              <div class="castep-tb-row">
                <span class="castep-ctrl-pill">
                  <label class="castep-field-lbl">View:</label>
                  <select id="vaspan-conv-mode" class="castep-input" style="font-weight:700;" onchange="VASPAN_APP.refreshActivePlot()">
                    <option value="conv" selected>📉 SCF &amp; Ionic Convergence</option>
                    <option value="eos">📐 Birch–Murnaghan EOS E(V)</option>
                    <option value="multirun">📊 Multi-Run Series Comparator</option>
                  </select>
                </span>
                <div class="castep-tb-actions">
                  <button type="button" class="btn btn-outline btn-sm vaspan-legend-btn is-on" data-vaspan-legend="vaspan-scf-canvas" onclick="['vaspan-scf-canvas','vaspan-ionic-canvas','vaspan-eos-canvas','vaspan-multirun-canvas'].forEach(c=>VASPAN_PLOTS.toggleLegend(c))">🏷️ Legend</button>
                  <button type="button" class="btn btn-outline btn-sm" onclick="VASPAN_PLOTS.resetZoomMany(['vaspan-scf-canvas','vaspan-ionic-canvas','vaspan-eos-canvas','vaspan-multirun-canvas'])">↺ Reset Zoom</button>
                  <button type="button" class="btn btn-teal btn-sm" onclick="VASPAN_APP.copyConvActiveHD()">📋 Copy Full HD</button>
                  <button type="button" class="btn btn-outline btn-sm" onclick="VASPAN_APP.copyConvActiveData()">📋 Copy Data</button>
                  ${plotExportMenu("vaspan-ionic-canvas", "VASP_Convergence")}
                </div>
              </div>
            </div>
            <div id="vaspan-conv-sub-conv" class="vaspan-plot-grid-2">
              ${plotCard("vaspan-scf-canvas", "(a) SCF Convergence")}
              ${plotCard("vaspan-ionic-canvas", "(b) Ionic Relaxation & Max Force")}
            </div>
            <div id="vaspan-conv-sub-eos" class="vaspan-plot-grid-banddos" style="display:none;">
              ${plotCard("vaspan-eos-canvas", "Birch–Murnaghan 3rd-Order EOS E(V)")}
              <div class="vaspan-plot-card" style="overflow:auto;">
                <div class="vp-card-bar"><span class="vp-card-title">📐 Editable VASP E(V) Points (Live Fit)</span></div>
                <table class="vaspan-data-table">
                  <thead><tr><th>#</th><th>Volume (Å³)</th><th>Energy E₀ (eV)</th><th>ΔV/V₀</th><th>ΔE (meV)</th></tr></thead>
                  <tbody id="vaspan-eos-tbody"></tbody>
                </table>
              </div>
            </div>
            <div id="vaspan-conv-sub-mr" class="vaspan-plot-grid-2" style="display:none;">
              <div class="vaspan-plot-card" style="overflow:auto;">
                <div class="vp-card-bar">
                  <span class="vp-card-title">📊 Multi-Run Series Table</span>
                  <div class="vp-card-tools">
                    <select id="vaspan-mr-prop" class="castep-input-sm" onchange="VASPAN_APP.refreshActivePlot()">
                      <option value="gap" selected>Band Gap E_g</option><option value="energy">Rel. Energy ΔE</option><option value="mag">Magnetism µ_B</option><option value="phi">Work Func. Φ</option>
                    </select>
                    <button type="button" class="vp-mini-btn vp-mini-accent" onclick="VASPAN_APP.loadStrainSeriesDemo()">✨ Demo</button>
                    <button type="button" class="vp-mini-btn" onclick="VASPAN_APP.clearMultiRuns()">🗑️</button>
                  </div>
                </div>
                <table class="vaspan-data-table">
                  <thead><tr><th>#</th><th>Run / Folder</th><th>Param</th><th>E₀ (eV)</th><th>ΔE</th><th>E_g</th><th>M</th><th>Φ</th></tr></thead>
                  <tbody id="vaspan-mr-tbody"></tbody>
                </table>
              </div>
              ${plotCard("vaspan-multirun-canvas", "Multi-Run Trend")}
            </div>
          </div>

          <!-- PANE 3: BAND STRUCTURE, PROCAR FAT-BANDS & DOS / PDOS -->
          <div id="vaspan-pane-electronic" class="castep-stage-pane">
            <div id="vaspan-elec-summary" class="vaspan-metric-strip"></div>
            <div class="castep-plot-toolbar castep-plot-dock">
              <div class="castep-tb-row">
                <span class="castep-ctrl-pill">
                  <select id="vaspan-elec-layout" class="castep-input" style="font-weight:700;" onchange="VASPAN_APP.refreshActivePlot()">
                    <option value="joint" selected>📊 Band + PDOS</option>
                    <option value="band">📈 Band Only</option>
                    <option value="dos">🌊 DOS / PDOS Only</option>
                  </select>
                  <label class="castep-field-lbl">E:</label>
                  <input id="vaspan-elec-emin" type="number" step="0.5" value="-4" class="castep-input-sm" style="width:48px;" oninput="VASPAN_APP.refreshActivePlot()"/>
                  <span>to</span>
                  <input id="vaspan-elec-emax" type="number" step="0.5" value="4" class="castep-input-sm" style="width:48px;" oninput="VASPAN_APP.refreshActivePlot()"/>
                  <label class="castep-field-lbl">PROCAR:</label>
                  <select id="vaspan-elec-fat" class="castep-input" onchange="VASPAN_APP.refreshActivePlot()">
                    <option value="d" selected>d-orbital</option><option value="p">p-orbital</option><option value="s">s-orbital</option><option value="none">Off</option>
                  </select>
                  <label class="castep-field-lbl">PDOS:</label>
                  <select id="vaspan-elec-pdos-mode" class="castep-input" onchange="VASPAN_APP.refreshActivePlot()">
                    <option value="orbitals" selected>Orbitals (s/p/d)</option><option value="elements">Elements</option>
                  </select>
                </span>
                <div class="castep-tb-actions">
                  <button type="button" class="btn btn-outline btn-sm vaspan-legend-btn is-on" data-vaspan-legend="vaspan-band-canvas" onclick="VASPAN_PLOTS.toggleLegend('vaspan-band-canvas'); VASPAN_PLOTS.toggleLegend('vaspan-dos-canvas')">🏷️ Legend</button>
                  <button type="button" class="btn btn-outline btn-sm" onclick="VASPAN_PLOTS.resetZoomMany(['vaspan-band-canvas','vaspan-dos-canvas'])">↺ Reset Zoom</button>
                  <button type="button" class="btn btn-teal btn-sm" onclick="VASPAN_PLOTS.copyCanvasPairHD(['vaspan-band-canvas','vaspan-dos-canvas'], 'VASP_Band_PDOS')">📋 Copy Full HD</button>
                  <button type="button" class="btn btn-outline btn-sm" onclick="VASPAN_PLOTS.copyPlotDataTSV('vaspan-band-canvas')">📋 Copy Data</button>
                  ${plotExportMenu("vaspan-band-canvas", "VASP_Band_Structure")}
                </div>
              </div>
            </div>
            <div id="vaspan-elec-grid" class="vaspan-plot-grid-banddos">
              ${plotCard("vaspan-band-canvas", "Band Structure (EIGENVAL / PROCAR)", "tall", "", "vaspan-band-card")}
              ${plotCard("vaspan-dos-canvas", "Total & Projected DOS (DOSCAR)", "tall", "", "vaspan-dos-card")}
            </div>
          </div>

          <!-- PANE 4: OPTICAL PROPERTIES -->
          <div id="vaspan-pane-optics" class="castep-stage-pane">
            <div id="vaspan-opt-summary" class="vaspan-metric-strip"></div>
            <div class="castep-plot-toolbar castep-plot-dock">
              <div class="castep-tb-row">
                <span class="castep-ctrl-pill">
                  <label class="castep-field-lbl">Polarization:</label>
                  <select id="vaspan-opt-comp" class="castep-input" onchange="VASPAN_APP.refreshActivePlot()">
                    <option value="xx" selected>In-Plane (xx)</option><option value="yy">In-Plane (yy)</option><option value="zz">Out-of-Plane (zz)</option><option value="iso">Isotropic Avg</option><option value="compare">Compare xx vs zz</option>
                  </select>
                  <label class="castep-field-lbl">Max E (eV):</label>
                  <input id="vaspan-opt-emax" type="number" step="1" min="2" max="30" value="10" class="castep-input-sm" style="width:50px;" oninput="VASPAN_APP.refreshActivePlot()"/>
                </span>
                <div class="castep-tb-actions">
                  <button type="button" class="btn btn-outline btn-sm vaspan-legend-btn is-on" data-vaspan-legend="vaspan-opt-diel-canvas" onclick="['vaspan-opt-diel-canvas','vaspan-opt-abs-canvas','vaspan-opt-nk-canvas','vaspan-opt-re-canvas'].forEach(c=>VASPAN_PLOTS.toggleLegend(c))">🏷️ Legend</button>
                  <button type="button" class="btn btn-outline btn-sm" onclick="VASPAN_PLOTS.resetZoomMany(['vaspan-opt-diel-canvas','vaspan-opt-abs-canvas','vaspan-opt-nk-canvas','vaspan-opt-re-canvas'])">↺ Reset Zoom</button>
                  <button type="button" class="btn btn-teal btn-sm" onclick="VASPAN_PLOTS.copyCanvasPairHD(['vaspan-opt-diel-canvas','vaspan-opt-abs-canvas','vaspan-opt-nk-canvas','vaspan-opt-re-canvas'], 'VASP_Optical_4Panel')">📋 Copy Full HD</button>
                  <button type="button" class="btn btn-outline btn-sm" onclick="VASPAN_PLOTS.copyPlotDataTSV('vaspan-opt-abs-canvas')">📋 Copy Data</button>
                  ${plotExportMenu("vaspan-opt-abs-canvas", "VASP_Optical_Absorption")}
                </div>
              </div>
            </div>
            <div class="vaspan-plot-grid-2">
              ${plotCard("vaspan-opt-diel-canvas", "(a) Dielectric ε₁ & ε₂")}
              ${plotCard("vaspan-opt-abs-canvas", "(b) Absorption α(ω)")}
              ${plotCard("vaspan-opt-nk-canvas", "(c) Refractive n & κ")}
              ${plotCard("vaspan-opt-re-canvas", "(d) Reflectivity R & EELS")}
            </div>
          </div>

          <!-- PANE 5: ELECTROSTATIC POTENTIAL (LOCPOT), BADER CHARGE (ACF.dat) & BERRY POLARIZATION -->
          <div id="vaspan-pane-potential" class="castep-stage-pane">
            <div id="vaspan-pot-summary" class="vaspan-metric-strip"></div>
            <div class="castep-plot-toolbar castep-plot-dock">
              <div class="castep-tb-row">
                <input type="file" id="vaspan-bader-in" accept=".dat,.txt" style="display:none;" onchange="VASPAN_APP.handleBaderUpload(event)"/>
                <span class="castep-ctrl-pill">
                  <button type="button" class="castep-preset-chip" onclick="document.getElementById('vaspan-bader-in').click()">📂 Load ACF.dat (Bader)</button>
                  <label class="castep-chk-lbl"><input id="vaspan-locpot-macro" type="checkbox" checked onchange="VASPAN_APP.refreshActivePlot()"/> Macroscopic Avg</label>
                </span>
                <div class="castep-tb-actions">
                  <button type="button" class="btn btn-outline btn-sm vaspan-legend-btn is-on" data-vaspan-legend="vaspan-locpot-canvas" onclick="VASPAN_PLOTS.toggleLegend('vaspan-locpot-canvas'); VASPAN_PLOTS.toggleLegend('vaspan-bader-canvas')">🏷️ Legend</button>
                  <button type="button" class="btn btn-outline btn-sm" onclick="VASPAN_PLOTS.resetZoomMany(['vaspan-locpot-canvas','vaspan-bader-canvas'])">↺ Reset Zoom</button>
                  <button type="button" class="btn btn-teal btn-sm" onclick="VASPAN_PLOTS.copyCanvasPairHD(['vaspan-locpot-canvas','vaspan-bader-canvas'], 'VASP_LOCPOT_Bader')">📋 Copy Full HD</button>
                  <button type="button" class="btn btn-outline btn-sm" onclick="VASPAN_PLOTS.copyPlotDataTSV('vaspan-bader-canvas')">📋 Copy Bader TSV</button>
                  ${plotExportMenu("vaspan-locpot-canvas", "VASP_LOCPOT")}
                </div>
              </div>
            </div>
            <div class="vaspan-plot-grid-2">
              ${plotCard("vaspan-locpot-canvas", "(a) LOCPOT Planar Potential V(z) & Work Function")}
              ${plotCard("vaspan-bader-canvas", "(b) Henkelman Bader Charge Transfer Δq (ACF.dat)", "", `<div style="max-height:175px;overflow:auto;margin-top:8px;"><table class="vaspan-data-table"><thead><tr><th>Ion</th><th>Elem</th><th>ZVAL</th><th>Bader q</th><th>Δq (e⁻)</th><th>Ox.</th><th>Vol (Å³)</th></tr></thead><tbody id="vaspan-bader-tbody"></tbody></table></div>`)}
            </div>
          </div>

          <!-- PANE 6: CHARGE DENSITY DIFFERENCE Δρ (3-FILE CHGCAR) & ELFCAR -->
          <div id="vaspan-pane-chdiff" class="castep-stage-pane">
            <div id="vaspan-chdiff-summary" class="vaspan-metric-strip"></div>
            <div class="castep-plot-toolbar castep-plot-dock">
              <div class="castep-tb-row">
                <input type="file" id="vaspan-chg-ab-in" style="display:none;" onchange="VASPAN_APP.handleChdiffPartUpload('ab', event)"/>
                <input type="file" id="vaspan-chg-a-in" style="display:none;" onchange="VASPAN_APP.handleChdiffPartUpload('a', event)"/>
                <input type="file" id="vaspan-chg-b-in" style="display:none;" onchange="VASPAN_APP.handleChdiffPartUpload('b', event)"/>
                <input type="file" id="vaspan-elf-in" style="display:none;" onchange="VASPAN_APP.handleElfUpload(event)"/>
                <span class="castep-ctrl-pill">
                  <select id="vaspan-vol-mode" class="castep-input" style="font-weight:700;" onchange="VASPAN_APP.refreshActivePlot()">
                    <option value="chdiff" selected>🔋 Charge Diff Δρ (CHGCAR)</option>
                    <option value="elf">🧪 Bonding ELF (ELFCAR)</option>
                  </select>
                  <button type="button" class="castep-preset-chip" onclick="document.getElementById('vaspan-chg-ab-in').click()">📂 AB</button>
                  <button type="button" class="castep-preset-chip" onclick="document.getElementById('vaspan-chg-a-in').click()">− A</button>
                  <button type="button" class="castep-preset-chip" onclick="document.getElementById('vaspan-chg-b-in').click()">− B</button>
                  <button type="button" class="castep-preset-chip" onclick="document.getElementById('vaspan-elf-in').click()">📂 ELFCAR</button>
                </span>
                <span class="castep-ctrl-pill">
                  <label class="castep-field-lbl">Plane:</label>
                  <select id="vaspan-chdiff-plane" class="castep-input" onchange="VASPAN_APP.refreshActivePlot()"><option value="XZ" selected>XZ</option><option value="YZ">YZ</option><option value="XY">XY</option></select>
                  <label class="castep-field-lbl">Pos:</label>
                  <input id="vaspan-chdiff-slice-pct" type="range" min="0" max="100" value="50" style="width:68px;" oninput="VASPAN_APP.refreshActivePlot()"/>
                  <span id="vaspan-chdiff-slice-lbl" style="font-size:11px;font-weight:700;min-width:34px;display:inline-block;">50%</span>
                </span>
                <div class="castep-tb-actions">
                  <button type="button" class="btn btn-primary btn-sm" onclick="VASPAN_APP.pushChdiffTo3D()">🧊 3D Clouds</button>
                  <button type="button" class="btn btn-outline btn-sm" onclick="VASPAN_PLOTS.resetZoomMany(['vaspan-chdiff-1d-canvas','vaspan-chdiff-2d-canvas'])">↺ Reset</button>
                  <button type="button" class="btn btn-teal btn-sm" onclick="VASPAN_PLOTS.copyCanvasPairHD(['vaspan-chdiff-1d-canvas','vaspan-chdiff-2d-canvas'], 'VASP_Charge_ELF')">📋 Copy Full HD</button>
                  ${plotExportMenu("vaspan-chdiff-1d-canvas", "VASP_ChargeDiff_1D")}
                </div>
              </div>
            </div>
            <div class="vaspan-plot-grid-2">
              ${plotCard("vaspan-chdiff-1d-canvas", "(a) 1D Planar Profile")}
              ${plotCard("vaspan-chdiff-2d-canvas", "(b) 2D Volumetric Slice (Zoomable)")}
            </div>
          </div>

          <!-- PANE 7: PHONON DISPERSION, PHONON DOS & HARMONIC THERMODYNAMICS -->
          <div id="vaspan-pane-phonon" class="castep-stage-pane">
            <div id="vaspan-phonon-summary" class="vaspan-metric-strip"></div>
            <div class="castep-plot-toolbar castep-plot-dock">
              <div class="castep-tb-row">
                <input type="file" id="vaspan-phonon-in" style="display:none;" onchange="VASPAN_APP.handlePhononUpload(event)"/>
                <span class="castep-ctrl-pill">
                  <button type="button" class="castep-preset-chip" onclick="document.getElementById('vaspan-phonon-in').click()">📂 Load OUTCAR / Phonopy total_dos.dat</button>
                  <span style="font-size:11.5px;color:#475569;">DFPT / Finite-Diff Vibrations, ZPE &amp; T·S (for ΔG)</span>
                </span>
                <div class="castep-tb-actions">
                  <button type="button" class="btn btn-outline btn-sm vaspan-legend-btn is-on" data-vaspan-legend="vaspan-phonon-disp-canvas" onclick="VASPAN_PLOTS.toggleLegend('vaspan-phonon-disp-canvas'); VASPAN_PLOTS.toggleLegend('vaspan-phonon-thermo-canvas')">🏷️ Legend</button>
                  <button type="button" class="btn btn-outline btn-sm" onclick="VASPAN_PLOTS.resetZoomMany(['vaspan-phonon-disp-canvas','vaspan-phonon-thermo-canvas'])">↺ Reset Zoom</button>
                  <button type="button" class="btn btn-teal btn-sm" onclick="VASPAN_PLOTS.copyCanvasPairHD(['vaspan-phonon-disp-canvas','vaspan-phonon-thermo-canvas'], 'VASP_Phonon_Thermo')">📋 Copy Full HD</button>
                  <button type="button" class="btn btn-outline btn-sm" onclick="VASPAN_PLOTS.copyPlotDataTSV('vaspan-phonon-thermo-canvas')">📋 Copy Thermo TSV</button>
                  ${plotExportMenu("vaspan-phonon-disp-canvas", "VASP_Phonon_Dispersion")}
                </div>
              </div>
            </div>
            <div class="vaspan-plot-grid-2">
              ${plotCard("vaspan-phonon-disp-canvas", "(a) Phonon Dispersion / DOS")}
              ${plotCard("vaspan-phonon-thermo-canvas", "(b) Harmonic Thermodynamics F(T), S(T), C_V(T)")}
            </div>
          </div>

          <!-- PANE 8: AIMD TRAJECTORY -->
          <div id="vaspan-pane-aimd" class="castep-stage-pane">
            <div id="vaspan-aimd-summary" class="vaspan-metric-strip"></div>
            <div class="castep-plot-toolbar castep-plot-dock">
              <div class="castep-tb-row">
                <span class="castep-ctrl-pill"><strong style="font-size:12px;">🔥 VASP AIMD (XDATCAR / OSZICAR): T(t), MSD &amp; Diffusion D, RDF g(r) &amp; VDOS</strong></span>
                <div class="castep-tb-actions">
                  <button type="button" class="btn btn-primary btn-sm" onclick="VASPAN_APP.switchStagePane('builder'); VASPAN_APP.toggleTrajPlayback()">▶️ Animate 3D</button>
                  <button type="button" class="btn btn-outline btn-sm" onclick="VASPAN_PLOTS.resetZoomMany(['vaspan-aimd-te-canvas','vaspan-aimd-msd-canvas','vaspan-aimd-rdf-canvas','vaspan-aimd-vdos-canvas'])">↺ Reset Zoom</button>
                  <button type="button" class="btn btn-teal btn-sm" onclick="VASPAN_PLOTS.copyCanvasPairHD(['vaspan-aimd-te-canvas','vaspan-aimd-msd-canvas','vaspan-aimd-rdf-canvas','vaspan-aimd-vdos-canvas'], 'VASP_AIMD_4Panel')">📋 Copy Full HD</button>
                  ${plotExportMenu("vaspan-aimd-vdos-canvas", "VASP_AIMD_VDOS")}
                </div>
              </div>
            </div>
            <div class="vaspan-plot-grid-2">
              ${plotCard("vaspan-aimd-te-canvas", "(a) Temperature T(t)")}
              ${plotCard("vaspan-aimd-msd-canvas", "(b) Mean Squared Displacement MSD(t)")}
              ${plotCard("vaspan-aimd-rdf-canvas", "(c) Radial Distribution g(r)")}
              ${plotCard("vaspan-aimd-vdos-canvas", "(d) COM-Subtracted VDOS(ω)")}
            </div>
          </div>

          <!-- PANE 9: MAGNETISM, SOC MAE & ELASTIC TENSOR Cij -->
          <div id="vaspan-pane-magelastic" class="castep-stage-pane">
            <div id="vaspan-magel-summary" class="vaspan-metric-strip"></div>
            <div class="castep-plot-toolbar castep-plot-dock">
              <div class="castep-tb-row">
                <span class="castep-ctrl-pill">
                  <strong style="font-size:11.5px;">SOC MAE:</strong>
                  <label class="castep-field-lbl">E[001]:</label><input id="vaspan-mae-e001" type="number" step="0.0001" value="-21.4826" class="castep-input-sm" style="width:76px;" oninput="VASPAN_APP.refreshActivePlot()"/>
                  <label class="castep-field-lbl">E[100]:</label><input id="vaspan-mae-e100" type="number" step="0.0001" value="-21.4825" class="castep-input-sm" style="width:76px;" oninput="VASPAN_APP.refreshActivePlot()"/>
                  <label class="castep-field-lbl">N<sub>mag</sub>:</label><input id="vaspan-mae-nmag" type="number" min="1" value="1" class="castep-input-sm" style="width:40px;" oninput="VASPAN_APP.refreshActivePlot()"/>
                </span>
                <div class="castep-tb-actions">
                  <button type="button" class="btn btn-outline btn-sm vaspan-legend-btn is-on" data-vaspan-legend="vaspan-mag-canvas" onclick="VASPAN_PLOTS.toggleLegend('vaspan-mag-canvas')">🏷️ Legend</button>
                  <button type="button" class="btn btn-outline btn-sm" onclick="VASPAN_PLOTS.resetZoom('vaspan-mag-canvas')">↺ Reset</button>
                  <button type="button" class="btn btn-teal btn-sm" onclick="VASPAN_PLOTS.copyCanvasPairHD(['vaspan-mag-canvas','vaspan-elastic-canvas'], 'VASP_Mag_Elastic')">📋 Copy Full HD</button>
                  ${plotExportMenu("vaspan-elastic-canvas", "VASP_Elastic_Cij")}
                </div>
              </div>
            </div>
            <div class="vaspan-plot-grid-2">
              ${plotCard("vaspan-mag-canvas", "(a) Site-Resolved Magnetic Moments", "", `<div style="max-height:165px;overflow:auto;margin-top:8px;"><table class="vaspan-data-table"><thead><tr><th>Ion</th><th>Elem</th><th>s</th><th>p</th><th>d</th><th>Total</th></tr></thead><tbody id="vaspan-mag-tbody"></tbody></table></div>`)}
              ${plotCard("vaspan-elastic-canvas", "(b) Elastic Tensor Cᵢⱼ (GPa)", "", `<div style="margin-top:8px;"><div style="font-size:11.5px;font-weight:800;color:#1e293b;margin-bottom:5px;">Born Mechanical Stability Criteria</div><div id="vaspan-born-list"></div></div>`)}
            </div>
          </div>

          <!-- PANE 10: VTST CI-NEB DIFFUSION BARRIER & CATALYSIS ΔG DIAGRAM -->
          <div id="vaspan-pane-neb" class="castep-stage-pane">
            <div id="vaspan-neb-summary" class="vaspan-metric-strip"></div>
            <div class="castep-plot-toolbar castep-plot-dock">
              <div class="castep-tb-row">
                <input type="file" id="vaspan-neb-in" multiple style="display:none;" onchange="VASPAN_APP.handleNebUpload(event)"/>
                <span class="castep-ctrl-pill">
                  <button type="button" class="castep-preset-chip" onclick="document.getElementById('vaspan-neb-in').click()">📂 Load NEB OUTCARs (00..0N)</button>
                  <span class="castep-pill-sep"></span>
                  <label class="castep-field-lbl">Catalysis:</label>
                  <select id="vaspan-cat-pathway" class="castep-input" onchange="VASPAN_APP.refreshActivePlot()">
                    <option value="oer" selected>OER (4e⁻)</option>
                    <option value="her">HER (2e⁻)</option>
                    <option value="orr">ORR (4e⁻)</option>
                  </select>
                  <label class="castep-field-lbl">U (V):</label>
                  <input id="vaspan-cat-U" type="number" step="0.1" min="0" max="2.5" value="0.0" class="castep-input-sm" style="width:52px;" oninput="VASPAN_APP.refreshActivePlot()"/>
                  <label class="castep-field-lbl">T (K):</label>
                  <input id="vaspan-cat-T" type="number" step="25" min="100" max="800" value="298.15" class="castep-input-sm" style="width:62px;" oninput="VASPAN_APP.refreshActivePlot()"/>
                </span>
                <div class="castep-tb-actions">
                  <button type="button" class="btn btn-outline btn-sm vaspan-legend-btn is-on" data-vaspan-legend="vaspan-neb-canvas" onclick="VASPAN_PLOTS.toggleLegend('vaspan-neb-canvas'); VASPAN_PLOTS.toggleLegend('vaspan-cat-canvas')">🏷️ Legend</button>
                  <button type="button" class="btn btn-outline btn-sm" onclick="VASPAN_PLOTS.resetZoomMany(['vaspan-neb-canvas','vaspan-cat-canvas'])">↺ Reset Zoom</button>
                  <button type="button" class="btn btn-teal btn-sm" onclick="VASPAN_PLOTS.copyCanvasPairHD(['vaspan-neb-canvas','vaspan-cat-canvas'], 'VASP_NEB_Catalysis')">📋 Copy Full HD</button>
                  <button type="button" class="btn btn-outline btn-sm" onclick="VASPAN_PLOTS.copyPlotDataTSV('vaspan-neb-canvas')">📋 Copy NEB TSV</button>
                  ${plotExportMenu("vaspan-neb-canvas", "VASP_CINEB_MEP")}
                </div>
              </div>
            </div>
            <div class="vaspan-plot-grid-2">
              ${plotCard("vaspan-neb-canvas", "(a) VTST CI-NEB Activation Barrier")}
              ${plotCard("vaspan-cat-canvas", "(b) Catalysis Gibbs Free Energy ΔG")}
            </div>
          </div>

          <!-- PANE 11: REACTIVE 4-FILE VASP INPUT STUDIO & RAW FILES -->
          <div id="vaspan-pane-input" class="castep-stage-pane">
            <div class="vaspan-input-layout">
              <div>
                <div style="font-size:12px;font-weight:800;color:#0f172a;margin-bottom:6px;">⚡ Workflow Task Presets (Auto-Updates INCAR, KPOINTS &amp; submit.sh)</div>
                <div class="vaspan-preset-grid">
                  ${Object.entries(PRESETS).map(([k, p]) => `<button type="button" class="vaspan-preset-btn ${k === "relax_ions" ? "active" : ""}" data-preset="${k}" onclick="VASPAN_APP.applyPreset('${k}')">${_esc(p.label)}<div style="font-size:9.8px;font-weight:500;opacity:0.8;">${_esc(p.tag)}</div></button>`).join("")}
                </div>
                <div class="vaspan-subtab-bar">
                  <button type="button" class="vaspan-subtab-btn active" data-istab="electronic" onclick="VASPAN_APP.switchInputSubtab('electronic')">Electronic &amp; Doping</button>
                  <button type="button" class="vaspan-subtab-btn" data-istab="magnetism" onclick="VASPAN_APP.switchInputSubtab('magnetism')">Mag, SOC &amp; +U</button>
                  <button type="button" class="vaspan-subtab-btn" data-istab="vdw" onclick="VASPAN_APP.switchInputSubtab('vdw')">vdW &amp; E-Field</button>
                  <button type="button" class="vaspan-subtab-btn" data-istab="ionic" onclick="VASPAN_APP.switchInputSubtab('ionic')">Ionic / MD / HPC</button>
                  <button type="button" class="vaspan-subtab-btn" data-istab="kpoints" onclick="VASPAN_APP.switchInputSubtab('kpoints')">KPOINTS</button>
                  <button type="button" class="vaspan-subtab-btn" data-istab="potcar" onclick="VASPAN_APP.switchInputSubtab('potcar')">POTCAR</button>
                </div>
                <div id="vaspan-input-subpane"></div>
                <div id="vaspan-linter-box" class="vaspan-linter-box"></div>
              </div>

              <div class="vaspan-code-shell">
                <div class="vaspan-code-tabs">
                  ${["INCAR", "POSCAR", "KPOINTS", "POTCAR", "submit.sh", "RAW"].map(t => `<button type="button" class="vaspan-code-tab ${t === "INCAR" ? "active" : ""}" data-ctab="${t}" onclick="VASPAN_APP.switchCodeTab('${t}')">${t === "RAW" ? "Raw Loaded" : t}</button>`).join("")}
                  <select id="vaspan-raw-file-select" class="castep-input-sm" style="display:none;max-width:110px;background:#0f172a;color:#e2e8f0;border-color:#475569;" onchange="VASPAN_APP.selectRawFile(this.value)"></select>
                  <div style="margin-left:auto;display:flex;gap:4px;">
                    <button type="button" class="btn btn-sm" style="padding:3px 9px;font-size:11px;background:#334155;color:#f8fafc;border:1px solid #475569;" onclick="VASPAN_APP.copyActiveCode()">📋 Copy</button>
                    <button type="button" class="btn btn-primary btn-sm" style="padding:3px 9px;font-size:11px;" onclick="VASPAN_APP.exportZipPack()">📦 .zip</button>
                  </div>
                </div>
                <pre id="vaspan-code-pre" class="vaspan-code-pre"></pre>
              </div>
            </div>
          </div>

          <!-- PANE 12: DUAL-MODE INTERACTIVE LOCAL FOLDER & NATIVE OS TERMINAL -->
          <div id="vaspan-pane-terminal" class="castep-stage-pane" style="padding:0;"></div>
        </div>
      </div>
    `;
  }

  function loadFromTutorialLesson(payload = {}) {
    const S = global.VASPAN_STRUCT;
    if (!S) {
      toast("VaspAn Structure Engine is not ready yet.", "error");
      return false;
    }
    if (!STATE.initialized) initVaspAnTab();
    stopTrajPlayback();

    const poscarTxt = String(payload.poscar || "").trim();
    const incarTxt = String(payload.incar || "").trim();
    const kpointsTxt = String(payload.kpoints || "").trim();
    const potcarTxt = String(payload.potcarScript || "").trim();

    let struct = STATE.struct;
    if (poscarTxt) {
      try {
        struct = S.parseAnyStructure(poscarTxt, "POSCAR");
      } catch (err) {
        appendLog(`⚠️ Tutorial POSCAR parse note: ${err.message}`);
      }
    }

    // Build reactive config synced with the lesson's INCAR & KPOINTS
    const cfg = makeDefaultConfig();
    cfg.SYSTEM = payload.title || (struct ? S.getSpeciesSummary(struct).formula : "VASP Tutorial Lesson");
    if (payload.preset && PRESETS[payload.preset]) {
      cfg.preset = payload.preset;
      PRESETS[payload.preset].apply(cfg, struct ? S.analyzeStructure(struct) : null);
    }

    // Parse key = value pairs from INCAR text into reactive config fields
    if (incarTxt) {
      const boolSet = new Set(["LWAVE", "LCHARG", "LVTOT", "LVHAR", "LNONCOLLINEAR", "LSORBIT", "GGA_COMPAT", "LDAU", "LDIPOL", "LHFCALC", "LOPTICS", "LCALCPOL"]);
      const numSet = new Set(["ISTART", "ICHARG", "ENCUT", "NELM", "ISMEAR", "SIGMA", "ISYM", "NEDOS", "LORBIT", "ISPIN", "LDAUTYPE", "LMAXMIX", "IVDW", "EFIELD", "IDIPOL", "HFSCREEN", "AEXX", "TIME", "CSHIFT", "IBRION", "ISIF", "NSW", "EDIFFG", "POTIM", "TEBEG", "TEEND", "SMASS", "MDALGO", "NFREE", "NCORE", "KPAR"]);
      const strSet = new Set(["SYSTEM", "PREC", "ALGO", "EDIFF", "LREAL", "SAXIS", "DIPOL", "PRECFOCK"]);
      incarTxt.split(/\r?\n/).forEach(line => {
        const clean = line.split(/[#;!]/)[0].trim();
        if (!clean || !clean.includes("=")) return;
        const idx = clean.indexOf("=");
        const k = clean.slice(0, idx).trim().toUpperCase();
        const v = clean.slice(idx + 1).trim();
        if (!k || !v) return;
        if (boolSet.has(k)) {
          cfg[k] = /^(\.true\.|t|true|1)$/i.test(v);
        } else if (numSet.has(k)) {
          const n = parseFloat(v);
          if (Number.isFinite(n)) cfg[k] = n;
        } else if (strSet.has(k)) {
          cfg[k] = v;
        }
      });
    }

    // Parse KPOINTS text (Gamma / Monkhorst-Pack / Line-mode)
    if (kpointsTxt) {
      const kLines = kpointsTxt.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
      if (kLines.length >= 4) {
        const modeLine = kLines[2].toLowerCase();
        if (modeLine.startsWith("l")) {
          cfg.kMode = "line";
          const nPts = parseInt(kLines[1], 10);
          if (Number.isFinite(nPts) && nPts > 0) cfg.kLinePts = nPts;
        } else {
          cfg.kMode = modeLine.startsWith("m") ? "mp" : "gamma";
          const nums = kLines[3].split(/\s+/).map(x => parseInt(x, 10)).filter(n => Number.isFinite(n) && n > 0);
          if (nums.length >= 3) cfg.kMesh = [nums[0], nums[1], nums[2]];
        }
      }
    }

    if (payload.configOverrides && typeof payload.configOverrides === "object") {
      Object.assign(cfg, payload.configOverrides);
    }

    STATE.config = cfg;

    // Bundle exact raw tutorial files so Raw Loaded tab & .zip export match 1:1
    const rawFiles = {};
    if (incarTxt) rawFiles["INCAR"] = incarTxt;
    if (poscarTxt) rawFiles["POSCAR"] = poscarTxt;
    if (kpointsTxt) rawFiles["KPOINTS"] = kpointsTxt;
    if (potcarTxt) rawFiles["make_potcar.sh"] = potcarTxt;
    if (payload.extraFiles && typeof payload.extraFiles === "object") {
      Object.entries(payload.extraFiles).forEach(([fn, content]) => {
        if (content) rawFiles[fn] = String(content);
      });
    }

    const sp = struct ? S.getSpeciesSummary(struct) : { formula: "Tutorial" };
    const runId = `tut_${payload.lessonId || Date.now().toString(36)}`;
    const ds = {
      id: runId,
      isDemo: false,
      isTutorial: true,
      name: `Tutorial: ${payload.shortTitle || payload.title || sp.formula}`,
      relPath: payload.lessonId || "vasp-tutorial",
      formula: sp.formula,
      struct,
      efermi: 0,
      convergence: { scfSteps: [], ionicSteps: [], maxForces: [], finalE0: null, finalMag: null },
      outcar: null,
      band: null,
      dos: null,
      optics: null,
      locpot: null,
      bader: null,
      chgdiff: null,
      elf: null,
      phonon: null,
      eos: STATE.dataset?.eos || null,
      neb: STATE.dataset?.neb || null,
      aimd: null,
      files: rawFiles
    };

    STATE.dataset = ds;
    STATE.origStruct = struct ? S.cloneStruct(struct) : null;
    STATE.undoStack = [];
    STATE.redoStack = [];
    const existingIdx = STATE.loadedRuns.findIndex(r => r.id === runId);
    if (existingIdx >= 0) STATE.loadedRuns[existingIdx] = { id: runId, name: ds.name, relPath: ds.relPath, dataset: ds };
    else STATE.loadedRuns.unshift({ id: runId, name: ds.name, relPath: ds.relPath, dataset: ds });

    if (struct) {
      commitStructure(struct, `📘 Loaded VASP Tutorial lesson "${payload.title || sp.formula}" (${struct.atoms.length} atoms) into 3D View & 4-File Input Studio.`, { fit: true, skipUndo: true });
    }
    renderInputControls();
    refreshAllOutputs();
    renderRunsSidebar();
    updateStatusPill(`Tutorial Loaded • ${payload.shortTitle || sp.formula}`, "#b45309");

    // Open Input & Files pane (or Builder if explicitly requested) and show exact INCAR
    const targetPane = payload.targetPane || "input";
    STATE.activeCodeTab = "INCAR";
    switchStagePane(targetPane);
    renderCodePreview();
    toast(`⚡ Loaded "${payload.title || sp.formula}" into VaspAn Studio (3D Structure + 4-File Input & Linter ready)!`, "success");
    return true;
  }

  // ---------- Public Controller API (VASPAN_APP + Backward-Compatible VASPAN_STUDIO) ----------
  const APP = {
    state: STATE,
    loadDemo,
    loadFolderFilesIntoWorkbench,
    loadFromTutorialLesson,
    handleFilesImport,
    handleChdiffPartUpload,
    switchSidebarMode,
    switchStagePane,
    toggleTerminalPane: () => switchStagePane(STATE.activeStagePane === "terminal" ? "builder" : "terminal"),
    getGeneratedFileMap: () => {
      const S = global.VASPAN_STRUCT;
      if (!STATE.struct || !S) return {};
      return {
        POSCAR: S.exportPoscar(STATE.struct),
        INCAR: generateIncar(),
        KPOINTS: generateKpoints(),
        "make_potcar.sh": generatePotcarScript(),
        "submit.sh": generateSubmitScript()
      };
    },
    switchVestaDock,
    switchVestaBottom,
    updateStrainDockUI,
    exportZipPack,
    exportStrainSeriesZip,
    downloadStructureFormat,
    saveToMountedFolder,
    sendToXrd,
    saveToLibrary,
    loadFromLibrary,
    loadStrainSeriesDemo,
    runLinter,
    autoFixLint,
    generateIncar,
    generateKpoints,
    generatePotcarScript,
    generateSubmitScript,
    selectTrajFrame,
    toggleTrajPlayback,
    onSidebarSearch: (q) => {
      if (STATE.sidebarMode === "tree" && global.VASPAN_TREE) global.VASPAN_TREE.setSearchQuery(q);
      else renderRunsSidebar();
    },
    activateLoadedRun: (id) => {
      const item = STATE.loadedRuns.find(r => r.id === id);
      if (!item) return;
      STATE.dataset = item.dataset;
      if (item.dataset.struct) commitStructure(item.dataset.struct, `📂 Switched to run "${item.name}"`, { fit: true, skipUndo: true });
      renderRunsSidebar();
      if (STATE.activeStagePane !== "builder" && STATE.activeStagePane !== "input") global.VASPAN_ANALYSIS.renderActivePane(STATE.activeStagePane, STATE);
    },
    togglePlotStyleBar: (force) => {
      const bar = document.getElementById("vaspan-plot-style-bar");
      if (!bar) return;
      const show = force != null ? !!force : (bar.style.display === "none");
      bar.style.display = show ? "block" : "none";
      document.getElementById("vaspan-plot-style-toggle-btn")?.classList.toggle("active", show);
    },
    applyPlotPreset: (key) => {
      global.VASPAN_PLOTS.applyPreset(key);
      const ps = global.VASPAN_PLOTS.PLOT_STYLE;
      const set = (id, v) => { const e = document.getElementById(id); if (e) e.value = v; };
      set("vaspan-ps-font", ps.font); set("vaspan-ps-title", ps.titleSize); set("vaspan-ps-axis", ps.axisSize);
      set("vaspan-ps-tick", ps.tickSize); set("vaspan-ps-legend", ps.legendSize); set("vaspan-ps-dpi", ps.dpiScale);
      set("vaspan-ps-border", ps.borderW); set("vaspan-ps-line", ps.lineW); set("vaspan-ps-tickdir", ps.tickDir); set("vaspan-ps-grid", ps.grid);
      const b = document.getElementById("vaspan-ps-bold"); if (b) b.checked = !!ps.boldAxes;
    },
    updatePlotStyle: () => {
      const ps = global.VASPAN_PLOTS.PLOT_STYLE;
      ps.font = document.getElementById("vaspan-ps-font")?.value || ps.font;
      ps.titleSize = parseFloat(document.getElementById("vaspan-ps-title")?.value) || 14;
      ps.axisSize = parseFloat(document.getElementById("vaspan-ps-axis")?.value) || 13;
      ps.tickSize = parseFloat(document.getElementById("vaspan-ps-tick")?.value) || 12;
      ps.legendSize = parseFloat(document.getElementById("vaspan-ps-legend")?.value) || 11;
      ps.dpiScale = parseInt(document.getElementById("vaspan-ps-dpi")?.value, 10) || 4;
      ps.boldAxes = !!document.getElementById("vaspan-ps-bold")?.checked;
      ps.borderW = parseFloat(document.getElementById("vaspan-ps-border")?.value) || 1.8;
      ps.lineW = parseFloat(document.getElementById("vaspan-ps-line")?.value) || 1.8;
      ps.tickDir = document.getElementById("vaspan-ps-tickdir")?.value || "in";
      ps.grid = document.getElementById("vaspan-ps-grid")?.value || "off";
      global.VASPAN_PLOTS.redrawAll();
    },
    refreshActivePlot: () => {
      if (global.VASPAN_ANALYSIS) global.VASPAN_ANALYSIS.renderActivePane(STATE.activeStagePane, STATE);
    },
    // VESTA 3D Toolbar & Tools
    setView: (v) => STATE.viewer?.setViewPreset(v),
    stepRot: (dir) => STATE.viewer?.stepRotate(dir, parseFloat(document.getElementById("vaspan-rot-step")?.value) || 45),
    stepPan: (dx, dy) => STATE.viewer?.stepPan(dx, dy, parseFloat(document.getElementById("vaspan-pan-step")?.value) || 15),
    stepZoom: (dir) => STATE.viewer?.stepZoom(dir, parseFloat(document.getElementById("vaspan-zoom-step")?.value) || 15),
    fitView: () => STATE.viewer?.fitToScreen(),
    set3DTool: (tool, btnEl) => {
      STATE.viewer?.setOption("tool", tool);
      document.querySelectorAll("#tab-vaspan .vesta-vtool-btn[data-vtool]").forEach(b => b.classList.toggle("active", b.dataset.vtool === tool));
      const names = { rotate: "Rotate", select: "Box Select", pan: "Pan", zoom: "Zoom", distance: "Measure Distance (Click 2 atoms)", angle: "Measure Angle (Click 3 atoms)", adsorb: "Click-to-Adsorb", delete: "Click-to-Delete" };
      const b = document.getElementById("vaspan-active-tool-badge");
      if (b) b.textContent = `Tool: ${names[tool] || tool}`;
      update3DLegendAndHud();
    },
    clear3DMeasures: () => { STATE.viewer?.clearSelectionAndMeasurements(); update3DLegendAndHud(); },
    set3DOpt: (k, v) => {
      STATE.viewer?.setOption(k, v);
      if (k === "bgTheme" || k === "boundaryMode" || k === "showBonds" || k === "style") update3DLegendAndHud();
    },
    setSliderProp: (key, val) => {
      const v = Math.max(0.2, Math.min(2.0, parseFloat(val) || 1.0));
      STATE.viewer?.setOption(key, v);
      try { localStorage.setItem(key === "atomScale" ? "vaspan_3d_atom_scale" : "vaspan_3d_bond_scale", v.toFixed(2)); } catch (_) {}
      const pfx = key === "atomScale" ? "vaspan-atom-scale" : "vaspan-bond-scale";
      const n = document.getElementById(`${pfx}-num`), s = document.getElementById(`${pfx}-slider`);
      if (n) n.value = v.toFixed(2);
      if (s) s.value = String(v);
      document.querySelectorAll(`#${pfx}-ticks .vesta-tick-btn`).forEach(b => b.classList.toggle("active", Math.abs(parseFloat(b.dataset.val) - v) < 0.03));
    },
    copy3DHD: async () => {
      const blob = await STATE.viewer?.renderHDBlob(4);
      if (!blob) return;
      try {
        if (navigator.clipboard && typeof ClipboardItem !== "undefined") {
          await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
          toast("📋 Copied Ultra-HD 4× 3D Structure to clipboard!", "success");
          return;
        }
      } catch (_) {}
      global.VASPAN_PLOTS.downloadBlob(blob, "VaspAn_3D_Structure.png");
    },
    export3DPNG: async () => {
      const blob = await STATE.viewer?.renderHDBlob(4);
      if (blob) global.VASPAN_PLOTS.downloadBlob(blob, `VaspAn_3D_${STATE.dataset?.formula || "Crystal"}.png`);
    },
    undo: () => {
      if (!STATE.undoStack.length) { toast("Nothing to undo.", "info"); return; }
      STATE.redoStack.push(global.VASPAN_STRUCT.cloneStruct(STATE.struct));
      commitStructure(STATE.undoStack.pop(), "↩ Undid structure edit.", { skipUndo: true });
    },
    redo: () => {
      if (!STATE.redoStack.length) { toast("Nothing to redo.", "info"); return; }
      STATE.undoStack.push(global.VASPAN_STRUCT.cloneStruct(STATE.struct));
      commitStructure(STATE.redoStack.pop(), "↪ Redid structure edit.", { skipUndo: true });
    },
    resetStructure: () => {
      if (!STATE.origStruct) return;
      commitStructure(global.VASPAN_STRUCT.cloneStruct(STATE.origStruct), "🔄 Reset structure to original cell.", { fit: true });
    },
    // Cell Dock
    applyBoundaryFromInputs: () => {
      const g = id => parseFloat(document.getElementById(id)?.value);
      STATE.viewer?.setBoundaryRange(g("vaspan-bnd-xmin"), g("vaspan-bnd-xmax"), g("vaspan-bnd-ymin"), g("vaspan-bnd-ymax"), g("vaspan-bnd-zmin"), g("vaspan-bnd-zmax"));
    },
    setBoundaryPreset: (x0, x1, y0, y1, z0, z1) => {
      const s = (id, v) => { const e = document.getElementById(id); if (e) e.value = v; };
      s("vaspan-bnd-xmin", x0); s("vaspan-bnd-xmax", x1); s("vaspan-bnd-ymin", y0); s("vaspan-bnd-ymax", y1); s("vaspan-bnd-zmin", z0); s("vaspan-bnd-zmax", z1);
      STATE.viewer?.setBoundaryRange(x0, x1, y0, y1, z0, z1);
    },
    applySupercell: (na, nb, nc) => {
      const st = global.VASPAN_STRUCT.buildSupercell(STATE.struct, na, nb, nc);
      commitStructure(st, `🔲 Built ${na}×${nb}×${nc} supercell (${st.atoms.length} atoms).`, { fit: true });
    },
    applySupercellFromInputs: () => APP.applySupercell(
      parseInt(document.getElementById("vaspan-sc-na")?.value, 10) || 2,
      parseInt(document.getElementById("vaspan-sc-nb")?.value, 10) || 2,
      parseInt(document.getElementById("vaspan-sc-nc")?.value, 10) || 1
    ),
    applyLatticeFromInputs: () => {
      const g = id => parseFloat(document.getElementById(id)?.value);
      const st = global.VASPAN_STRUCT.updateLatticeParams(STATE.struct, {
        a: g("vaspan-lat-a"), b: g("vaspan-lat-b"), c: g("vaspan-lat-c"),
        alpha: g("vaspan-lat-alpha"), beta: g("vaspan-lat-beta"), gamma: g("vaspan-lat-gamma")
      });
      commitStructure(st, "📐 Updated lattice parameters.");
    },
    setMiller: (h, k, l) => {
      document.getElementById("vaspan-slab-h").value = h;
      document.getElementById("vaspan-slab-k").value = k;
      document.getElementById("vaspan-slab-l").value = l;
    },
    cutSlabFromInputs: () => {
      const h = parseInt(document.getElementById("vaspan-slab-h")?.value, 10) || 0;
      const k = parseInt(document.getElementById("vaspan-slab-k")?.value, 10) || 0;
      const l = parseInt(document.getElementById("vaspan-slab-l")?.value, 10) || 1;
      const lay = parseInt(document.getElementById("vaspan-slab-layers")?.value, 10) || 1;
      const st = global.VASPAN_STRUCT.cutSurfaceSlab(STATE.struct, h, k, l, lay);
      commitStructure(st, `🔪 Cut (${h}${k}${l}) surface slab (${lay} layer(s), ${st.atoms.length} atoms).`, { fit: true });
    },
    applyVacuum: (vacAng = 20, center = true) => {
      const st = global.VASPAN_STRUCT.applyVacuumAndCenter(STATE.struct, vacAng, center);
      commitStructure(st, `🌌 Set ${Number(vacAng).toFixed(1)} Å vacuum along c (${center ? "centered" : "bottom-aligned"}).`, { fit: true });
    },
    applyVacuumFromInputs: () => {
      const vac = parseFloat(document.getElementById("vaspan-vac-thickness")?.value) || 20;
      const align = document.getElementById("vaspan-vac-align")?.value || "center";
      APP.applyVacuum(vac, align === "center");
    },
    // Strain Dock
    pinStrainRef: () => { STATE.strainRefStruct = global.VASPAN_STRUCT.cloneStruct(STATE.struct); STATE.strainPct = 0; updateStrainDockUI(); toast("📌 Pinned current structure as 0% pristine reference.", "info"); },
    restoreStrainRef: () => { if (!STATE.strainRefStruct) return; STATE.strainPct = 0; const sv = document.getElementById("vaspan-strain-val"), sl = document.getElementById("vaspan-strain-slider"); if (sv) sv.value = "0.0"; if (sl) sl.value = "0"; commitStructure(STATE.strainRefStruct, "↺ Restored 0% unstrained reference.", { keepStrainRef: true }); },
    onStrainModeChange: (m) => { STATE.strainMode = m; updateStrainDockUI(); },
    onStrainValInput: (v) => {
      STATE.strainPct = parseFloat(v) || 0;
      const sv = document.getElementById("vaspan-strain-val"), sl = document.getElementById("vaspan-strain-slider");
      if (sv) sv.value = STATE.strainPct.toFixed(1);
      if (sl) sl.value = String(Math.max(-10, Math.min(10, STATE.strainPct)));
      updateStrainDockUI();
      if (STATE.strainLivePreview && STATE.strainRefStruct) {
        const preview = global.VASPAN_STRUCT.applyFullStrainTensor(STATE.strainRefStruct, {
          mode: STATE.strainMode, epsPct: STATE.strainPct, poissonGuess: STATE.strainPoisson,
          zMode: STATE.strainZMode, shearKind: STATE.strainShearKind, customTensor: STATE.strainCustom
        });
        STATE.viewer?.setStructure(preview);
      }
    },
    setStrainOpt: (k, v) => { STATE[k] = v; updateStrainDockUI(); },
    setStrainCustom: (k, v) => { STATE.strainCustom[k] = v; updateStrainDockUI(); },
    applyStrain: (mode = "biaxial", ex = 0, ey = 0, ez = 0) => {
      const st = global.VASPAN_STRUCT.applyStrain(STATE.struct, mode, ex, ey, ez);
      commitStructure(st, `📏 Applied ${mode} strain (${ex}% / ${ey}%).`);
    },
    commitStrainTo3D: () => {
      const st = global.VASPAN_STRUCT.applyFullStrainTensor(STATE.strainRefStruct || STATE.struct, {
        mode: STATE.strainMode, epsPct: STATE.strainPct, poissonGuess: STATE.strainPoisson,
        zMode: STATE.strainZMode, shearKind: STATE.strainShearKind, customTensor: STATE.strainCustom
      });
      commitStructure(st, `✓ Applied ${STATE.strainMode} strain (${STATE.strainPct >= 0 ? "+" : ""}${STATE.strainPct.toFixed(1)}%) to 3D structure.`, { keepStrainRef: true });
    },
    // Adsorb / Defects / Selective Dynamics
    refreshAdsorbSites: () => {
      const t = document.getElementById("vaspan-ads-site-type")?.value || "top";
      const s = document.getElementById("vaspan-ads-side")?.value || "top";
      STATE.adsorbSites = global.VASPAN_STRUCT.detectAdsorptionSites(STATE.struct, t, s);
      STATE.viewer?.setOption("adsorptionSites", STATE.adsorbSites);
      renderAdsorptionSitesDropdown();
    },
    placeAdsorbateAtSelectedSite: () => {
      const idx = parseInt(document.getElementById("vaspan-ads-site-select")?.value, 10);
      const site = STATE.adsorbSites[idx] || { u: 1 / 3, v: 2 / 3 };
      const sp = document.getElementById("vaspan-ads-species")?.value || "H";
      const dz = parseFloat(document.getElementById("vaspan-ads-height")?.value) || 1.8;
      const side = document.getElementById("vaspan-ads-side")?.value || "top";
      const orient = document.getElementById("vaspan-ads-orient")?.value || "vertical";
      const st = global.VASPAN_STRUCT.placeAdsorbate(STATE.struct, sp, site.u, site.v, dz, side, orient);
      commitStructure(st, `🎯 Adsorbed ${sp} at ${site.label || "site"} (dz=${dz.toFixed(2)} Å).`);
    },
    placeAdsorbateAboveSelectedAtoms: () => {
      const sel = Array.from(STATE.viewer?.state.selectedIndices || []);
      if (!sel.length) { toast("Click one or more atoms in the 3D view first.", "warning"); return; }
      const sp = document.getElementById("vaspan-ads-species")?.value || "H";
      const dz = parseFloat(document.getElementById("vaspan-ads-height")?.value) || 1.8;
      const side = document.getElementById("vaspan-ads-side")?.value || "top";
      const orient = document.getElementById("vaspan-ads-orient")?.value || "vertical";
      let st = STATE.struct;
      sel.forEach(i => { const a = STATE.struct.atoms[i]; if (a) st = global.VASPAN_STRUCT.placeAdsorbate(st, sp, a.frac[0], a.frac[1], dz, side, orient); });
      commitStructure(st, `🎯 Placed ${sp} above ${sel.length} clicked atom(s).`);
    },
    deleteAtom: (idx) => {
      if (STATE.struct.atoms.length <= 1) { toast("Cannot delete the last atom.", "warning"); return; }
      const el = STATE.struct.atoms[idx]?.el || "atom";
      commitStructure(global.VASPAN_STRUCT.deleteAtomAt(STATE.struct, idx), `🗑️ Created ${el}${idx + 1} vacancy.`);
    },
    deleteSelectedAtoms: () => {
      const sel = Array.from(STATE.viewer?.state.selectedIndices || []).sort((a, b) => b - a);
      if (!sel.length) { toast("Select atom(s) in 3D view or table first.", "warning"); return; }
      let st = global.VASPAN_STRUCT.cloneStruct(STATE.struct);
      sel.forEach(i => { if (st.atoms.length > 1) st = global.VASPAN_STRUCT.deleteAtomAt(st, i); });
      STATE.viewer?.state.selectedIndices.clear();
      commitStructure(st, `🗑️ Deleted ${sel.length} atom(s) (vacancy).`);
    },
    subSelectedAtoms: () => {
      const sel = Array.from(STATE.viewer?.state.selectedIndices || []);
      if (!sel.length) { toast("Select atom(s) in 3D view first.", "warning"); return; }
      const newEl = document.getElementById("vaspan-sub-el")?.value || "Te";
      let st = global.VASPAN_STRUCT.cloneStruct(STATE.struct);
      sel.forEach(i => { st = global.VASPAN_STRUCT.substituteAtomAt(st, i, newEl); });
      commitStructure(st, `🔄 Substituted ${sel.length} atom(s) → ${newEl}.`);
    },
    applyJanusSub: () => {
      const side = document.getElementById("vaspan-janus-side")?.value || "top";
      const f = document.getElementById("vaspan-janus-from")?.value || "S";
      const t = document.getElementById("vaspan-janus-to")?.value || "Te";
      commitStructure(global.VASPAN_STRUCT.applyJanusLayerSubstitution(STATE.struct, side, f, t), `✨ Janus ${side}-layer substitution ${f} → ${t}.`);
    },
    applyBatchSelectiveDynamics: (mode, opts) => {
      commitStructure(global.VASPAN_STRUCT.batchSelectiveDynamics(STATE.struct, mode, opts), `🔒 Updated Selective Dynamics (${mode}).`);
    },
    fixBottomZ: () => {
      const zt = parseFloat(document.getElementById("vaspan-fix-z-thresh")?.value) || 0.45;
      APP.applyBatchSelectiveDynamics("zrange", { zMin: 0, zMax: zt, flags: [false, false, false] });
    },
    unfixAllAtoms: () => APP.applyBatchSelectiveDynamics("all", { flags: [true, true, true] }),
    wrapAtoms: () => commitStructure(global.VASPAN_STRUCT.wrapAllAtoms(STATE.struct), "🔄 Wrapped all fractional coordinates into [0, 1)."),
    toggleAtomSelDyn: (idx, axis, val) => {
      const st = global.VASPAN_STRUCT.cloneStruct(STATE.struct);
      st.selectiveDynamics = true;
      if (!st.atoms[idx].sd) st.atoms[idx].sd = [true, true, true];
      st.atoms[idx].sd[axis] = !!val;
      commitStructure(st, `🔒 Atom #${idx + 1} Sel. Dyn. → ${st.atoms[idx].sd.map(b => b ? "T" : "F").join(" ")}`);
    },
    toggleAtomRowSelect: (idx, checked) => {
      if (!STATE.viewer) return;
      if (checked) STATE.viewer.state.selectedIndices.add(idx);
      else STATE.viewer.state.selectedIndices.delete(idx);
      STATE.viewer.render();
      update3DLegendAndHud();
    },
    addManualAtom: () => {
      const st = global.VASPAN_STRUCT.addAdatom(STATE.struct, "H", 0.5, 0.5, 1.8);
      commitStructure(st, "➕ Added H atom at cell center.");
    },
    sortAtomsBy: (by) => commitStructure(global.VASPAN_STRUCT.sortAtoms(STATE.struct, by), `↕ Sorted atoms by ${by}.`),
    // Objects Dock
    toggleElementVis: (el, show) => { if (STATE.viewer) { STATE.viewer.state.hiddenElements[el] = !show; STATE.viewer.render(); } },
    setElementColor: (el, hex) => { if (STATE.viewer) { STATE.viewer.state.customColors[el] = hex; STATE.viewer.render(); update3DLegendAndHud(); } },
    setElementRadius: (el, r) => { if (STATE.viewer) { STATE.viewer.state.customRadii[el] = Math.max(0.3, Math.min(2.0, parseFloat(r) || 1.0)); STATE.viewer.render(); } },
    // Charge Diff -> 3D Clouds
    pushChdiffTo3D: () => {
      switchStagePane("builder");
      switchVestaDock("style");
      const chk = document.getElementById("vaspan-chk-show-chdiff");
      if (chk) chk.checked = true;
      STATE.viewer?.setOption("showChdiffIso", true);
      toast("🧊 Enabled 3D Δρ Volumetric Clouds in 3D View!", "success");
    },
    // Input Studio actions
    applyPreset: (key) => {
      const p = PRESETS[key];
      if (!p) return;
      STATE.config.preset = key;
      const ana = STATE.struct ? global.VASPAN_STRUCT.analyzeStructure(STATE.struct) : null;
      p.apply(STATE.config, ana);
      renderInputControls();
      refreshAllOutputs();
      appendLog(`⚡ Applied VASP workflow preset: ${p.label}`);
    },
    switchInputSubtab: (tab) => { STATE.activeInputSubtab = tab; renderInputControls(); },
    switchCodeTab: (tab) => { STATE.activeCodeTab = tab; renderCodePreview(); },
    selectRawFile: (f) => { STATE.rawFileSelected = f; renderCodePreview(); },
    setCfg: (k, v) => { STATE.config[k] = v; refreshAllOutputs(); },
    setKMesh: (idx, v) => { STATE.config.kMesh[idx] = Math.max(1, parseInt(v, 10) || 1); refreshAllOutputs(); },
    setPotVariant: (el, v) => { STATE.config.potVariants[el] = v; refreshAllOutputs(); },
    copyActiveCode: async () => {
      try { await navigator.clipboard.writeText(getActiveCodeText()); toast(`📋 Copied ${STATE.activeCodeTab}!`, "success"); } catch (_) {}
    },
    updateMultiRunParam: (idx, val) => {
      if (STATE.multiRuns[idx]) { STATE.multiRuns[idx].paramVal = parseFloat(val) || 0; global.VASPAN_ANALYSIS.renderConvEosPane(STATE); }
    },
    clearMultiRuns: () => { STATE.multiRuns = []; global.VASPAN_ANALYSIS.renderConvEosPane(STATE); },
    copyConvActiveHD: () => {
      const m = document.getElementById("vaspan-conv-mode")?.value || "conv";
      if (m === "eos") global.VASPAN_PLOTS.copyCanvasHD("vaspan-eos-canvas", "VASP_Birch_Murnaghan_EOS");
      else if (m === "multirun") global.VASPAN_PLOTS.copyCanvasHD("vaspan-multirun-canvas", "VASP_MultiRun_Series");
      else global.VASPAN_PLOTS.copyCanvasPairHD(["vaspan-scf-canvas", "vaspan-ionic-canvas"], "VASP_SCF_Ionic_Convergence");
    },
    copyConvActiveData: () => {
      const m = document.getElementById("vaspan-conv-mode")?.value || "conv";
      global.VASPAN_PLOTS.copyPlotDataTSV(m === "eos" ? "vaspan-eos-canvas" : (m === "multirun" ? "vaspan-multirun-canvas" : "vaspan-ionic-canvas"));
    },
    updateEosPoint: (idx, field, val) => {
      const pts = STATE.dataset?.eos?.points;
      if (!pts || !pts[idx]) return;
      pts[idx][field] = parseFloat(val) || pts[idx][field];
      const fit = global.VASPAN_PARSERS.fitBirchMurnaghanEOS(pts);
      if (fit) { STATE.dataset.eos = fit; global.VASPAN_ANALYSIS.renderConvEosPane(STATE); }
    },
    handleBaderUpload: async (ev) => {
      const f = ev?.target?.files?.[0];
      if (!f) return;
      const bader = global.VASPAN_PARSERS.parseVaspBaderAcf(await f.text(), STATE.struct, STATE.config.xcFamily);
      if (!bader) { toast("Could not parse Bader ACF.dat file.", "error"); return; }
      STATE.dataset.bader = bader;
      global.VASPAN_ANALYSIS.renderPotentialBaderPane(STATE);
      toast(`✅ Parsed Bader charges for ${bader.atoms.length} atoms (${f.name})!`, "success");
      ev.target.value = "";
    },
    handleElfUpload: async (ev) => {
      const f = ev?.target?.files?.[0];
      if (!f) return;
      const elf = global.VASPAN_PARSERS.parseVaspGridFile(await f.text(), "ELFCAR", 0);
      if (!elf) { toast("Could not parse VASP ELFCAR 3D grid.", "error"); return; }
      STATE.dataset.elf = elf;
      const sel = document.getElementById("vaspan-vol-mode"); if (sel) sel.value = "elf";
      global.VASPAN_ANALYSIS.renderChdiffElfPane(STATE);
      toast(`✅ Loaded ELFCAR (${elf.ngx}×${elf.ngy}×${elf.ngz})!`, "success");
      ev.target.value = "";
    },
    handlePhononUpload: async (ev) => {
      const f = ev?.target?.files?.[0];
      if (!f) return;
      const txt = await f.text();
      const ph = f.name.toLowerCase().includes("dos") ? global.VASPAN_PARSERS.parsePhonopyDos(txt) : global.VASPAN_PARSERS.parseVaspPhononOutcar(txt);
      if (!ph) { toast("No VASP vibrational frequencies or Phonopy DOS found in file.", "error"); return; }
      STATE.dataset.phonon = ph;
      global.VASPAN_ANALYSIS.renderPhononThermoPane(STATE);
      toast(`🎵 Parsed phonon frequencies & thermodynamics from ${f.name}!`, "success");
      ev.target.value = "";
    },
    handleNebUpload: async (ev) => {
      const list = Array.from(ev?.target?.files || []);
      if (list.length < 3) { toast("Select at least 3 NEB image OUTCAR/OSZICAR files (e.g. 00..0N).", "warning"); return; }
      list.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
      const imgs = [];
      for (let i = 0; i < list.length; i++) {
        const txt = await list[i].text();
        const out = global.VASPAN_PARSERS.parseVaspOutcar(txt);
        const osz = global.VASPAN_PARSERS.parseVaspOszicar(txt);
        const E = out?.ionicEnergies?.length ? out.ionicEnergies[out.ionicEnergies.length - 1] : osz?.finalE0;
        if (E != null && Number.isFinite(E)) {
          imgs.push({ label: list[i].name.replace(/\.[^.]+$/, ""), coord: i / (list.length - 1), E, force: out?.maxForces?.[out.maxForces.length - 1] || 0 });
        }
      }
      const neb = global.VASPAN_PARSERS.analyzeNebImages(imgs);
      if (!neb) { toast("Could not extract final energies from the selected NEB files.", "error"); return; }
      STATE.dataset.neb = neb;
      global.VASPAN_ANALYSIS.renderNebCatalysisPane(STATE);
      toast(`⛰️ Computed CI-NEB barrier Ea = ${neb.forwardEa.toFixed(3)} eV across ${imgs.length} images!`, "success");
      ev.target.value = "";
    }
  };

  function initVaspAnTab() {
    const root = document.getElementById("vaspan-app-root");
    if (!root) return;
    if (!STATE.initialized) {
      STATE.initialized = true;
      root.innerHTML = buildWorkbenchHtml();
      const cv = document.getElementById("vaspan-3d-canvas");
      STATE.viewer = global.VASPAN_VIEWER3D.createViewer3D(cv, {
        onSelectionChange: () => { update3DLegendAndHud(); renderCoordinatesTable(); },
        onStatsUpdate: () => { update3DLegendAndHud(); },
        onDeleteAtom: (idx) => APP.deleteAtom(idx),
        onAdsorbAboveAtom: (idx) => {
          const a = STATE.struct?.atoms[idx];
          if (!a) return;
          const sp = document.getElementById("vaspan-ads-species")?.value || "H";
          const dz = parseFloat(document.getElementById("vaspan-ads-height")?.value) || 1.8;
          const st = global.VASPAN_STRUCT.placeAdsorbate(STATE.struct, sp, a.frac[0], a.frac[1], dz, "top", "vertical");
          commitStructure(st, `🎯 Click-adsorbed ${sp} above ${a.el}${idx + 1}.`);
        },
        onLog: (m) => appendLog(m)
      });
      // Restore saved Ball radius & Stick width scales (exact CastAn behavior)
      try {
        const sa = parseFloat(localStorage.getItem("vaspan_3d_atom_scale"));
        if (Number.isFinite(sa) && sa >= 0.2 && sa <= 2.0) APP.setSliderProp("atomScale", sa);
        const sb = parseFloat(localStorage.getItem("vaspan_3d_bond_scale"));
        if (Number.isFinite(sb) && sb >= 0.2 && sb <= 2.0) APP.setSliderProp("bondScale", sb);
      } catch (_) {}
      if (global.VASPAN_TREE) global.VASPAN_TREE.restoreSavedRoots();
      loadDemo("janus_mosse_2d");
      loadStrainSeriesDemo();
      if (global.VASPAN_TERMINAL) global.VASPAN_TERMINAL.init();
    } else {
      setTimeout(() => {
        if (STATE.activeStagePane === "builder" && STATE.viewer) STATE.viewer.render();
        else if (STATE.activeStagePane === "terminal" && global.VASPAN_TERMINAL) global.VASPAN_TERMINAL.refreshFileInspector();
        else if (global.VASPAN_ANALYSIS) global.VASPAN_ANALYSIS.renderActivePane(STATE.activeStagePane, STATE);
      }, 30);
    }
  }

  global.VASPAN_APP = APP;
  global.VASPAN_STUDIO = APP;
  global.initVaspAnTab = initVaspAnTab;
})(typeof window !== "undefined" ? window : globalThis);
