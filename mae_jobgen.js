// ============================================================================
// Version- & Pseudopotential-Aware CASTEP MAE Job Generator (v446)
// Inside MAE Studio: supports BIOVIA Materials Studio CASTEP (2020–2026) and
// Academic CASTEP (22.x–26.x), strict OTFG NCP / NCP19 vs OTFG Ultrasoft SOC
// guardrail, optional 2-Stage (Non-SOC Pre-Relax + SOC MAE) workflow, exact
// rotated non-collinear SPIN=(Sx Sy Sz) vectors, P1 k-mesh preservation,
// multi-angle / multi-E-field / multi-doping batch matrix, live tabbed
// .cell / .param / launcher preview, and MAE-Studio-compatible .zip export.
// ============================================================================

(function (global) {
  "use strict";

  const HARD_1000_SPECIES = new Set(["F", "B", "Be", "Li", "Ne", "He"]);
  const HARD_900_SPECIES = new Set([
    "O", "N", "C",
    "Sc", "Ti", "V", "Cr", "Mn", "Fe", "Co", "Ni", "Cu", "Zn"
  ]);
  const TRANSITION_3D = new Set(["Sc", "Ti", "V", "Cr", "Mn", "Fe", "Co", "Ni", "Cu", "Zn"]);

  const DEFAULT_SPIN_MAG = {
    Fe: 3.0, Co: 2.0, Ni: 1.0, Mn: 4.0, Cr: 3.0, V: 2.0, Ti: 1.0,
    Mo: 2.0, W: 1.0, Ru: 2.0, Os: 2.0, Re: 2.0, Tc: 2.0,
    Gd: 7.0, Eu: 7.0, Tb: 6.0, Dy: 5.0, Ho: 4.0, Er: 3.0, Nd: 3.0, Sm: 5.0, Ce: 1.0
  };

  // Ready-to-use benchmark magnetic crystal templates (exact lattice & fractional positions)
  const BUILTIN_STRUCTURES = {
    janus_mosi2n2p2: {
      id: "janus_mosi2n2p2",
      label: "Janus MoSi₂N₂P₂ (2D Hexagonal Slab)",
      seed: "MoSi2N2P2_MAE",
      zFu: 1,
      vectors: [
        [3.16500000, 0.00000000, 0.00000000],
        [-1.58250000, 2.74097059, 0.00000000],
        [0.00000000, 0.00000000, 24.00000000]
      ],
      atoms: [
        { element: "Mo", x: 0.33333333, y: 0.66666667, z: 0.50000000, spin0: 2.0 },
        { element: "Si", x: 0.00000000, y: 0.00000000, z: 0.63120000, spin0: 0.0 },
        { element: "Si", x: 0.00000000, y: 0.00000000, z: 0.35180000, spin0: 0.0 },
        { element: "N",  x: 0.66666667, y: 0.33333333, z: 0.55650000, spin0: 0.0 },
        { element: "N",  x: 0.33333333, y: 0.66666667, z: 0.65400000, spin0: 0.0 },
        { element: "P",  x: 0.66666667, y: 0.33333333, z: 0.43100000, spin0: 0.0 },
        { element: "P",  x: 0.33333333, y: 0.66666667, z: 0.31250000, spin0: 0.0 }
      ]
    },
    monolayer_cri3: {
      id: "monolayer_cri3",
      label: "Monolayer CrI₃ (2D Ferromagnetic Honeycomb)",
      seed: "CrI3_MAE",
      zFu: 2,
      vectors: [
        [6.86700000, 0.00000000, 0.00000000],
        [-3.43350000, 5.94700000, 0.00000000],
        [0.00000000, 0.00000000, 22.00000000]
      ],
      atoms: [
        { element: "Cr", x: 0.33333333, y: 0.66666667, z: 0.50000000, spin0: 3.0 },
        { element: "Cr", x: 0.66666667, y: 0.33333333, z: 0.50000000, spin0: 3.0 },
        { element: "I",  x: 0.33333333, y: 0.00000000, z: 0.57150000, spin0: 0.0 },
        { element: "I",  x: 0.00000000, y: 0.33333333, z: 0.57150000, spin0: 0.0 },
        { element: "I",  x: 0.66666667, y: 0.66666667, z: 0.57150000, spin0: 0.0 },
        { element: "I",  x: 0.66666667, y: 0.00000000, z: 0.42850000, spin0: 0.0 },
        { element: "I",  x: 0.00000000, y: 0.66666667, z: 0.42850000, spin0: 0.0 },
        { element: "I",  x: 0.33333333, y: 0.33333333, z: 0.42850000, spin0: 0.0 }
      ]
    },
    fe3gete2_mono: {
      id: "fe3gete2_mono",
      label: "Monolayer Fe₃GeTe₂ (2D Metallic PMA)",
      seed: "Fe3GeTe2_MAE",
      zFu: 1,
      vectors: [
        [3.99100000, 0.00000000, 0.00000000],
        [-1.99550000, 3.45630750, 0.00000000],
        [0.00000000, 0.00000000, 22.00000000]
      ],
      atoms: [
        { element: "Fe", x: 0.33333333, y: 0.66666667, z: 0.55650000, spin0: 2.5 },
        { element: "Fe", x: 0.33333333, y: 0.66666667, z: 0.44350000, spin0: 2.5 },
        { element: "Fe", x: 0.66666667, y: 0.33333333, z: 0.50000000, spin0: 1.5 },
        { element: "Ge", x: 0.00000000, y: 0.00000000, z: 0.50000000, spin0: 0.0 },
        { element: "Te", x: 0.00000000, y: 0.00000000, z: 0.61850000, spin0: 0.0 },
        { element: "Te", x: 0.00000000, y: 0.00000000, z: 0.38150000, spin0: 0.0 }
      ]
    },
    l10_fept: {
      id: "l10_fept",
      label: "Bulk L1₀-FePt (Tetragonal Giant PMA)",
      seed: "L10_FePt_MAE",
      zFu: 1,
      vectors: [
        [2.72200000, 0.00000000, 0.00000000],
        [0.00000000, 2.72200000, 0.00000000],
        [0.00000000, 0.00000000, 3.71400000]
      ],
      atoms: [
        { element: "Fe", x: 0.00000000, y: 0.00000000, z: 0.00000000, spin0: 3.0 },
        { element: "Pt", x: 0.50000000, y: 0.50000000, z: 0.50000000, spin0: 0.35 }
      ]
    },
    bcc_fe: {
      id: "bcc_fe",
      label: "Bulk BCC Fe (Cubic Standard)",
      seed: "BCC_Fe_MAE",
      zFu: 2,
      vectors: [
        [2.86650000, 0.00000000, 0.00000000],
        [0.00000000, 2.86650000, 0.00000000],
        [0.00000000, 0.00000000, 2.86650000]
      ],
      atoms: [
        { element: "Fe", x: 0.00000000, y: 0.00000000, z: 0.00000000, spin0: 2.2 },
        { element: "Fe", x: 0.50000000, y: 0.50000000, z: 0.50000000, spin0: 2.2 }
      ]
    }
  };

  // ==========================================================================
  // State
  // ==========================================================================
  const JG_STATE = {
    initialized: false,
    // 1. CASTEP Flavor, Version & Pseudopotential Profile
    flavor: "ms",            // "ms" (BIOVIA Materials Studio 2020-2026) | "academic" (Academic CASTEP 22.x-26.x)
    ppFamily: "ncp",         // "ncp" (OTFG Norm-Conserving Fully Relativistic) | "usp" (OTFG Ultrasoft)
    overrideSocUsp: false,   // Explicit user override (blocked by default!)
    twoStage: false,         // Optional Stage 1 Non-SOC Pre-Relax + Stage 2 SOC MAE
    stage1Pp: "usp",         // "usp" | "ncp"
    stage1Cutoff: 550,       // eV
    stage1ForceTol: 0.01,    // eV/ang
    stage1StressTol: 0.02,   // GPa

    // 2. Structure & Species Settings
    seedName: "MoSi2N2P2_MAE",
    structSourceLabel: "Template: Janus MoSi₂N₂P₂ (2D Hexagonal Slab)",
    zFu: 1,
    vectors: BUILTIN_STRUCTURES.janus_mosi2n2p2.vectors.map(v => [...v]),
    atoms: BUILTIN_STRUCTURES.janus_mosi2n2p2.atoms.map(a => ({ ...a })),
    speciesSpin: { Mo: 2.0, Si: 0.0, N: 0.0, P: 0.0 },
    speciesPotOverride: {},  // element -> custom OTFG string or .recpot filename

    // 3. .param Electronic, SOC & Precision Controls
    xcFunctional: "PBE",           // PBE | PBESOL | LDA | HSE06
    spinOrbitCoupling: true,
    cutoffEv: 900,                 // auto-computed from species + ppFamily
    cutoffAuto: true,
    gridScale: 2.0,
    fineGridScale: 2.0,
    elecEnergyTol: "1e-9",         // 1e-8 | 1e-9 | 1e-10
    maxScfCycles: 200,
    fixOccupancy: false,
    metalsMethod: "dm",            // dm | edft
    smearingScheme: "gaussian",    // gaussian | fermi-dirac | methfessel-paxton | cold
    smearingWidth: 0.05,
    mixingScheme: "pulay",
    mixChargeAmp: 0.5,
    mixSpinAmp: 2.0,
    mixHistoryLength: 20,
    spinFix: 10,                   // 0 (free) | 10 (initial axis) | -1 (constrained)
    dipoleCorrection: true,        // auto-enabled for 2D slabs or E-field
    dipoleAuto: true,
    dipoleDir: "z",
    popnCalculate: true,
    pdosWeights: true,
    calculateStress: false,
    numDumpCycles: 0,
    writeCheckpoint: "minimal",    // none | minimal | all

    // 4. .cell k-Grid & Field Controls
    kGrid: [12, 12, 1],
    kOffset: [0.0, 0.0, 0.0],
    efieldUnit: "eV/ang/e",        // eV/ang/e | V/ang

    // 5. Angle Presets & Multi-Condition Batch Matrix
    anglePreset: "polar",          // 2axis | 3axis | polar | azimuthal | polar_azim | grid2d
    polarStep: 15,                 // deg (0..180, step 15 -> 13 points!)
    polarFixedPhi: 90,             // deg (y-z plane 90 or x-z plane 0)
    azimStep: 30,                  // deg (0..360 at theta=90)
    azimInclude360: false,
    gridThetaStep: 30,
    gridPhiStep: 30,
    efieldListStr: "0.0",          // comma-separated V/A e.g. "-1.0, 0.0, +1.0"
    dopingMode: "e_fu",            // "e_fu" (e / f.u.) | "n2d" (10^13 cm^-2)
    dopingListStr: "0.0",          // comma-separated values

    // 6. Launcher Script Options
    mpiCores: 32,
    slurmPartition: "normal",
    slurmTime: "24:00:00",

    // 7. Live Tabbed Preview Selection
    previewTab: "cell",            // cell | param | script | stage1_cell | stage1_param | tree
    previewCondIdx: 0,
    previewAngleIdx: 0
  };

  // ==========================================================================
  // Geometry, Vacuum, Cutoff & Validation Helpers
  // ==========================================================================
  function _esc(s) {
    return String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function _cleanZero(v, dec = 6) {
    const n = Number(v);
    if (!Number.isFinite(n) || Math.abs(n) < Math.pow(10, -(dec + 1))) return (0).toFixed(dec);
    return n.toFixed(dec);
  }

  function _sanitizeSeed(raw) {
    const cleaned = String(raw || "CASTEP_MAE")
      .trim()
      .replace(/[^A-Za-z0-9_-]+/g, "_")
      .replace(/^_+|_+$/g, "");
    return cleaned || "CASTEP_MAE";
  }

  function _vecNorm(v) {
    return Math.hypot(Number(v[0]) || 0, Number(v[1]) || 0, Number(v[2]) || 0);
  }

  function computeStructureGeometry(vectors, atoms) {
    const v = Array.isArray(vectors) && vectors.length === 3
      ? vectors
      : [[3.165, 0, 0], [-1.5825, 2.741, 0], [0, 0, 24.0]];
    const aLen = _vecNorm(v[0]);
    const bLen = _vecNorm(v[1]);
    const cLen = _vecNorm(v[2]);
    const cx = v[0][1] * v[1][2] - v[0][2] * v[1][1];
    const cy = v[0][2] * v[1][0] - v[0][0] * v[1][2];
    const cz = v[0][0] * v[1][1] - v[0][1] * v[1][0];
    const areaAb = Math.hypot(cx, cy, cz);
    const volA3 = Math.abs(cx * v[2][0] + cy * v[2][1] + cz * v[2][2]);

    // Periodic max gap along fractional c to detect 2D vacuum slabs reliably
    let vacuumAng = 0;
    if (Array.isArray(atoms) && atoms.length > 0 && cLen > 1e-6) {
      const zs = atoms
        .map(at => {
          let zf = Number(at.z ?? at.frac?.[2] ?? 0);
          if (!Number.isFinite(zf)) zf = 0;
          zf = zf - Math.floor(zf);
          return zf;
        })
        .sort((p, q) => p - q);
      let maxGap = 0;
      for (let i = 0; i < zs.length; i++) {
        const next = i + 1 < zs.length ? zs[i + 1] : zs[0] + 1.0;
        const gap = next - zs[i];
        if (gap > maxGap) maxGap = gap;
      }
      vacuumAng = maxGap * cLen;
    }
    const is2DSlab = vacuumAng > 8.0;
    const elements = [];
    const counts = {};
    (atoms || []).forEach(at => {
      const el = String(at.element || at.el || "X").replace(/[^A-Za-z]/g, "").slice(0, 2) || "X";
      if (!counts[el]) { counts[el] = 0; elements.push(el); }
      counts[el]++;
    });
    const formula = elements.map(el => counts[el] > 1 ? `${el}${counts[el]}` : el).join("");
    return { aLen, bLen, cLen, areaAb, volA3, vacuumAng, is2DSlab, elements, counts, formula };
  }

  function computeRecommendedCutoff(elements, ppFamily) {
    const els = Array.isArray(elements) ? elements : [];
    const has1000 = els.some(e => HARD_1000_SPECIES.has(e));
    const hasO = els.includes("O");
    const has3d = els.some(e => TRANSITION_3D.has(e));
    const has900 = els.some(e => HARD_900_SPECIES.has(e));
    if (ppFamily === "usp") {
      if (has1000 || (hasO && has3d)) return { ev: 600, reason: "Hard species (F/B/O+3d) under OTFG Ultrasoft" };
      if (has900) return { ev: 550, reason: "3d transition metal / C,N,O under OTFG Ultrasoft" };
      return { ev: 500, reason: "Standard OTFG Ultrasoft pre-relaxation cutoff" };
    }
    // OTFG Norm-Conserving (NCP / NCP19)
    if (has1000 || (hasO && has3d)) {
      return { ev: 1000, reason: "Hard species (F/B/Li or O+3d TM) under OTFG NCP" };
    }
    if (has900) {
      return { ev: 900, reason: "3d transition metal or C/N/O under OTFG NCP" };
    }
    return { ev: 800, reason: "Standard high-precision OTFG NCP SOC MAE default" };
  }

  function computeRecommendedKGrid(geo) {
    const targetDensity = 36.0; // k * a >= 36 A for tight MAE integration
    const na = Math.max(4, Math.min(24, Math.round(targetDensity / Math.max(2.0, geo.aLen))));
    const nb = Math.max(4, Math.min(24, Math.round(targetDensity / Math.max(2.0, geo.bLen))));
    const nc = geo.is2DSlab ? 1 : Math.max(4, Math.min(24, Math.round(targetDensity / Math.max(2.0, geo.cLen))));
    return [na, nb, nc];
  }

  function getDefaultPotTag(flavor, ppFamily) {
    if (flavor === "academic") return ppFamily === "usp" ? "C19" : "NCP19";
    return ppFamily === "usp" ? "USP" : "NCP";
  }

  function parseNumberList(rawStr, fallback = [0]) {
    const parts = String(rawStr ?? "")
      .split(/[,\s;]+/)
      .map(s => s.trim())
      .filter(Boolean);
    const vals = [];
    for (const p of parts) {
      const n = parseFloat(p);
      if (Number.isFinite(n) && !vals.some(x => Math.abs(x - n) < 1e-7)) {
        vals.push(n);
      }
    }
    return vals.length ? vals : fallback;
  }

  function buildAngleList(st = JG_STATE) {
    const out = [];
    const seen = new Set();
    const pushAngle = (theta, phi, tag = "") => {
      const th = Number(theta);
      let ph = Number(phi) % 360;
      if (ph < 0) ph += 360;
      // Normalize poles (theta = 0 or 180) to phi = 0 to prevent duplicate polar runs
      const normPh = (Math.abs(th) < 1e-6 || Math.abs(th - 180) < 1e-6) ? 0 : ph;
      const key = `${th.toFixed(3)}_${normPh.toFixed(3)}`;
      if (seen.has(key)) return;
      seen.add(key);
      const thPad = String(Math.round(th)).padStart(3, "0");
      const phPad = String(Math.round(normPh)).padStart(3, "0");
      out.push({
        theta: th,
        phi: normPh,
        folder: `theta_${thPad}_phi_${phPad}`,
        label: tag || `θ=${th}°, φ=${normPh}°`
      });
    };

    const p = st.anglePreset || "polar";
    if (p === "2axis") {
      pushAngle(0, 0, "[001] (θ=0°, φ=0°)");
      pushAngle(90, 0, "[100] (θ=90°, φ=0°)");
    } else if (p === "3axis") {
      pushAngle(0, 0, "[001] (θ=0°, φ=0°)");
      pushAngle(90, 0, "[100] (θ=90°, φ=0°)");
      pushAngle(90, 90, "[010] (θ=90°, φ=90°)");
    } else if (p === "polar") {
      const step = Math.max(5, Math.min(90, Number(st.polarStep) || 15));
      const fixPhi = Number(st.polarFixedPhi) || 0;
      for (let th = 0; th <= 180 + 1e-6; th += step) {
        pushAngle(Math.min(180, Math.round(th * 100) / 100), fixPhi);
      }
      pushAngle(180, fixPhi);
    } else if (p === "azimuthal") {
      const step = Math.max(5, Math.min(90, Number(st.azimStep) || 30));
      const endPhi = st.azimInclude360 ? 360 : (360 - step);
      for (let ph = 0; ph <= endPhi + 1e-6; ph += step) {
        pushAngle(90, Math.round(ph * 100) / 100);
      }
    } else if (p === "polar_azim") {
      const pStep = Math.max(5, Math.min(90, Number(st.polarStep) || 15));
      const fixPhi = Number(st.polarFixedPhi) || 90;
      for (let th = 0; th <= 180 + 1e-6; th += pStep) {
        pushAngle(Math.min(180, Math.round(th * 100) / 100), fixPhi);
      }
      const aStep = Math.max(5, Math.min(90, Number(st.azimStep) || 30));
      const endPhi = st.azimInclude360 ? 360 : (360 - aStep);
      for (let ph = 0; ph <= endPhi + 1e-6; ph += aStep) {
        pushAngle(90, Math.round(ph * 100) / 100);
      }
    } else if (p === "grid2d") {
      const tStep = Math.max(10, Math.min(90, Number(st.gridThetaStep) || 30));
      const pStep = Math.max(15, Math.min(90, Number(st.gridPhiStep) || 30));
      for (let th = 0; th <= 180 + 1e-6; th += tStep) {
        const cTh = Math.min(180, Math.round(th * 100) / 100);
        if (Math.abs(cTh) < 1e-6 || Math.abs(cTh - 180) < 1e-6) {
          pushAngle(cTh, 0);
        } else {
          for (let ph = 0; ph < 360 - 1e-6; ph += pStep) {
            pushAngle(cTh, Math.round(ph * 100) / 100);
          }
        }
      }
    }
    return out;
  }

  // Convert doping input value to CASTEP net cell `charge`
  // Sign convention: +q = hole doping (electrons removed -> positive CASTEP charge),
  //                  -q = electron doping (electrons added -> negative CASTEP charge)
  function dopingValToCastepCharge(val, st, geo) {
    const num = Number(val) || 0;
    if (Math.abs(num) < 1e-9) return 0;
    if (st.dopingMode === "n2d") {
      // val in 10^13 cm^-2 (+ = hole doping, - = electron doping)
      // Q_cell = n_2D * 10^13 cm^-2 * A_ab * 10^-16 cm^2 = n_2D * A_ab * 1e-3
      return num * geo.areaAb * 1e-3;
    }
    // Direct e / f.u. multiplied by Z formula units per cell
    return num * Math.max(0.25, Number(st.zFu) || 1);
  }

  function formatConditionFolder(ef, dopVal, st) {
    const eStr = Math.abs(ef) < 1e-9 ? "0.0" : (ef > 0 ? `+${ef.toFixed(2).replace(/0$/, "")}` : ef.toFixed(2).replace(/0$/, ""));
    const qStr = Math.abs(dopVal) < 1e-9 ? "0.0" : (dopVal > 0 ? `+${dopVal.toFixed(3).replace(/0+$/, "").replace(/\.$/, "")}` : dopVal.toFixed(3).replace(/0+$/, "").replace(/\.$/, ""));
    const qUnit = st.dopingMode === "n2d" ? "e13" : "";
    return `E_${eStr}VA_q_${qStr}${qUnit}`;
  }

  function buildConditionList(st = JG_STATE, geo = null) {
    const g = geo || computeStructureGeometry(st.vectors, st.atoms);
    const eList = parseNumberList(st.efieldListStr, [0.0]);
    const dList = parseNumberList(st.dopingListStr, [0.0]);
    const conds = [];
    for (const ef of eList) {
      for (const dv of dList) {
        const charge = dopingValToCastepCharge(dv, st, g);
        const eLabel = Math.abs(ef) < 1e-9 ? "0.0 V/Å" : `${ef > 0 ? "+" : ""}${ef} V/Å`;
        const dLabel = Math.abs(dv) < 1e-9
          ? "q = 0"
          : (st.dopingMode === "n2d" ? `n2D = ${dv > 0 ? "+" : ""}${dv}×10¹³ cm⁻² (charge ${charge >= 0 ? "+" : ""}${charge.toFixed(4)})` : `q = ${dv > 0 ? "+" : ""}${dv} e/f.u.`);
        conds.push({
          efield: ef,
          dopingVal: dv,
          charge,
          folder: formatConditionFolder(ef, dv, st),
          label: `E = ${eLabel}, ${dLabel}`
        });
      }
    }
    return conds;
  }

  // Exact unit-norm rotated 3D non-collinear spin vector:
  // S_x = S_0 * sin(theta) * cos(phi), S_y = S_0 * sin(theta) * sin(phi), S_z = S_0 * cos(theta)
  function computeRotatedSpinVector(s0, thetaDeg, phiDeg) {
    const th = (Number(thetaDeg) || 0) * Math.PI / 180;
    const ph = (Number(phiDeg) || 0) * Math.PI / 180;
    const sinT = Math.sin(th), cosT = Math.cos(th);
    const cosP = Math.cos(ph), sinP = Math.sin(ph);
    return [s0 * sinT * cosP, s0 * sinT * sinP, s0 * cosT];
  }

  // Strict CASTEP Physics & Syntax Linter
  function evaluatePhysicsLinter(st = JG_STATE, geo = null, conds = null) {
    const g = geo || computeStructureGeometry(st.vectors, st.atoms);
    const cList = conds || buildConditionList(st, g);
    const errors = [];
    const warnings = [];
    const passes = [];

    // 1. HARD SOC + Ultrasoft Guardrail (Stage 2 / Primary MAE)
    const socUspConflict = Boolean(st.spinOrbitCoupling) && st.ppFamily === "usp";
    if (socUspConflict) {
      errors.push({
        code: "SOC_USP_FORBIDDEN",
        title: "Invalid CASTEP Physics Configuration: SOC + OTFG Ultrasoft",
        message: "CASTEP does not support Spin–Orbit Coupling with Ultrasoft pseudopotentials (OTFG Ultrasoft). Switch to OTFG Norm-Conserving (NCP / NCP19) for SOC MAE, or use Ultrasoft strictly for Stage 1 non-SOC geometry relaxation."
      });
    } else if (st.spinOrbitCoupling) {
      passes.push(`SOC + ${getDefaultPotTag(st.flavor, "ncp")} (Dirac)`);
    } else {
      warnings.push("Spin–Orbit Coupling is OFF — collinear calculations cannot produce magnetocrystalline anisotropy energy (MAE). Enable SOC + OTFG NCP for MAE.");
    }

    // 2. P1 Symmetry Removal
    passes.push("P1 k-Mesh (No Symm.)");

    // 3. Magnetic Atoms Present
    const magAtoms = (st.atoms || []).filter(a => Math.abs(Number(a.spin0) || 0) > 1e-6);
    if (!magAtoms.length) {
      warnings.push("All atoms currently have initial spin S₀ = 0. Assign a non-zero initial magnetic moment (e.g. Fe: 3.0, Cr: 3.0, Mo: 2.0) to at least one magnetic species.");
    } else {
      passes.push(`${magAtoms.length} Mag Site${magAtoms.length > 1 ? "s" : ""} (SPIN Vec)`);
    }

    // 4. Cutoff Adequacy
    const recCut = computeRecommendedCutoff(g.elements, st.ppFamily);
    if (Number(st.cutoffEv) < recCut.ev - 50) {
      warnings.push(`Cutoff ${st.cutoffEv} eV is below recommended ${recCut.ev} eV (${recCut.reason}) for μeV–meV MAE stability.`);
    } else {
      passes.push(`Cutoff ${st.cutoffEv} eV`);
    }

    // 5. SCF Energy Tolerance
    const tolVal = parseFloat(st.elecEnergyTol);
    if (Number.isFinite(tolVal) && tolVal > 1.01e-8) {
      warnings.push(`elec_energy_tol (${st.elecEnergyTol} eV) may be too loose for sub-meV MAE. Use 1e-9 or 1e-10 eV.`);
    } else {
      passes.push(`Tol ${st.elecEnergyTol} eV`);
    }

    // 6. Dipole Correction & Electric Field Sync
    const anyEfield = cList.some(c => Math.abs(c.efield) > 1e-9);
    if (anyEfield) {
      passes.push("E-Field + Dipole Sync");
    } else if (g.is2DSlab && !st.dipoleCorrection) {
      warnings.push(`2D vacuum slab (${g.vacuumAng.toFixed(1)} Å) detected — enabling self-consistent dipole correction is recommended for Janus/asymmetric slabs.`);
    } else if (g.is2DSlab && st.dipoleCorrection) {
      passes.push(`2D Slab (${g.vacuumAng.toFixed(1)} Å) · Nc=${st.kGrid[2]} · Dipole`);
    }

    // 7. 2D Slab k_z Check
    if (g.is2DSlab && Number(st.kGrid[2]) > 1) {
      warnings.push(`2D vacuum slab detected (${g.vacuumAng.toFixed(1)} Å), but kpoint_mp_grid N_c = ${st.kGrid[2]}. Setting N_c = 1 avoids wasted compute along vacuum.`);
    }

    return {
      socUspConflict,
      exportBlocked: socUspConflict && !st.overrideSocUsp,
      errors,
      warnings,
      passes
    };
  }

  // ==========================================================================
  // Exact CASTEP File Generators (.cell, .param, Run Scripts, README)
  // ==========================================================================
  function generateCellText(st, opts = {}) {
    const isStage1 = Boolean(opts.stage1);
    const theta = isStage1 ? 0 : (Number(opts.theta) || 0);
    const phi = isStage1 ? 0 : (Number(opts.phi) || 0);
    const efield = isStage1 ? 0 : (Number(opts.efield) || 0);
    const ppFam = isStage1 ? st.stage1Pp : st.ppFamily;
    const isVectorSpin = !isStage1 && Boolean(st.spinOrbitCoupling);
    const geo = computeStructureGeometry(st.vectors, st.atoms);
    const flavorLabel = st.flavor === "academic"
      ? "Academic CASTEP (22.x-26.x)"
      : "BIOVIA Materials Studio CASTEP (2020-2026)";
    const defaultPot = getDefaultPotTag(st.flavor, ppFam);

    const lines = [];
    lines.push(`# ============================================================================`);
    lines.push(`# CASTEP .cell generated by MAE Studio Job Generator`);
    lines.push(`# Target Flavor : ${flavorLabel}`);
    lines.push(`# Workflow      : ${isStage1 ? "Stage 1 — Non-SOC Geometry Pre-Relaxation (Collinear)" : `Stage 2 — SOC MAE Single-Point (theta=${theta} deg, phi=${phi} deg)`}`);
    lines.push(`# Formula / Dim : ${geo.formula} (${geo.is2DSlab ? `2D Slab, vacuum ~ ${geo.vacuumAng.toFixed(1)} A` : "3D Bulk"})`);
    lines.push(`# P1 symmetry enforced (symmetry generation intentionally omitted)`);
    lines.push(`# so every (theta, phi) spin orientation shares the exact same irreducible k-mesh.`);
    lines.push(`# ============================================================================`);
    lines.push("");

    lines.push("%BLOCK LATTICE_CART");
    lines.push("ang");
    st.vectors.forEach(vec => {
      lines.push(`  ${_cleanZero(vec[0], 8).padStart(14)}  ${_cleanZero(vec[1], 8).padStart(14)}  ${_cleanZero(vec[2], 8).padStart(14)}`);
    });
    lines.push("%ENDBLOCK LATTICE_CART");
    lines.push("");

    lines.push("%BLOCK POSITIONS_FRAC");
    st.atoms.forEach(at => {
      const el = String(at.element || "X").padEnd(3, " ");
      const fx = _cleanZero(at.x, 8).padStart(12);
      const fy = _cleanZero(at.y, 8).padStart(12);
      const fz = _cleanZero(at.z, 8).padStart(12);
      const s0 = Number(at.spin0) || 0;
      if (Math.abs(s0) > 1e-6) {
        if (isVectorSpin) {
          const [sx, sy, sz] = computeRotatedSpinVector(s0, theta, phi);
          lines.push(`  ${el} ${fx}  ${fy}  ${fz}  SPIN=(${_cleanZero(sx, 6)} ${_cleanZero(sy, 6)} ${_cleanZero(sz, 6)})`);
        } else {
          lines.push(`  ${el} ${fx}  ${fy}  ${fz}  SPIN=${_cleanZero(s0, 6)}`);
        }
      } else {
        lines.push(`  ${el} ${fx}  ${fy}  ${fz}`);
      }
    });
    lines.push("%ENDBLOCK POSITIONS_FRAC");
    lines.push("");

    // %BLOCK SPECIES_POT — supports NCP / NCP19 / USP / C19 & custom per-element OTFG or .recpot overrides
    lines.push("%BLOCK SPECIES_POT");
    geo.elements.forEach(el => {
      const custom = !isStage1 && st.speciesPotOverride?.[el] ? String(st.speciesPotOverride[el]).trim() : "";
      const potSpec = custom || defaultPot;
      lines.push(`  ${el.padEnd(4, " ")} ${potSpec}`);
    });
    lines.push("%ENDBLOCK SPECIES_POT");
    lines.push("");

    // Gamma-centered Monkhorst-Pack k-point grid
    const ka = Math.max(1, parseInt(st.kGrid[0], 10) || 1);
    const kb = Math.max(1, parseInt(st.kGrid[1], 10) || 1);
    const kc = Math.max(1, parseInt(st.kGrid[2], 10) || 1);
    lines.push(`kpoint_mp_grid   : ${ka} ${kb} ${kc}`);
    lines.push(`kpoint_mp_offset : ${_cleanZero(st.kOffset[0], 1)} ${_cleanZero(st.kOffset[1], 1)} ${_cleanZero(st.kOffset[2], 1)}`);
    lines.push("");

    // External electric field block when active
    if (!isStage1 && Math.abs(efield) > 1e-9) {
      const unitStr = st.efieldUnit === "V/ang" ? "V/ang" : "eV/ang/e";
      lines.push("%BLOCK EXTERNAL_EFIELD");
      lines.push(unitStr);
      lines.push(`  0.000000  0.000000  ${_cleanZero(efield, 6)}`);
      lines.push("%ENDBLOCK EXTERNAL_EFIELD");
      lines.push("");
    }

    if (isStage1) {
      lines.push("# Stage 1 pre-relaxation allows ionic & cell relaxation (fix_com prevents drift)");
      lines.push("FIX_COM          : true");
    } else {
      lines.push("# Fixed geometry guard for consistent multi-angle MAE single-point sweeps");
      lines.push("FIX_ALL_CELL     : true");
      lines.push("FIX_ALL_IONS     : true");
    }

    return lines.join("\n") + "\n";
  }

  function generateParamText(st, opts = {}) {
    const isStage1 = Boolean(opts.stage1);
    const efield = isStage1 ? 0 : (Number(opts.efield) || 0);
    const charge = isStage1 ? 0 : (Number(opts.charge) || 0);
    const theta = isStage1 ? 0 : (Number(opts.theta) || 0);
    const phi = isStage1 ? 0 : (Number(opts.phi) || 0);
    const geo = computeStructureGeometry(st.vectors, st.atoms);
    const flavorLabel = st.flavor === "academic"
      ? "Academic CASTEP (22.x-26.x)"
      : "BIOVIA Materials Studio CASTEP (2020-2026)";
    const isSoc = !isStage1 && Boolean(st.spinOrbitCoupling);
    const activeDipole = !isStage1 && (Boolean(st.dipoleCorrection) || Math.abs(efield) > 1e-9);

    const lines = [];
    lines.push(`# ============================================================================`);
    lines.push(`# CASTEP .param generated by MAE Studio Job Generator`);
    lines.push(`# Target Flavor : ${flavorLabel}`);
    lines.push(`# Workflow      : ${isStage1 ? "Stage 1 — Non-SOC Geometry Pre-Relaxation" : `Stage 2 — High-Precision SOC MAE (theta=${theta} deg, phi=${phi} deg)`}`);
    lines.push(`# Pseudopot.    : ${isStage1 ? `${st.stage1Pp.toUpperCase()} (${getDefaultPotTag(st.flavor, st.stage1Pp)})` : `${st.ppFamily.toUpperCase()} (${getDefaultPotTag(st.flavor, st.ppFamily)})`}`);
    lines.push(`# ============================================================================`);
    lines.push("");

    lines.push("# --- Core Electronic & Spin-Orbit Coupling Setup ---");
    lines.push(`task                   : ${isStage1 ? "geometryoptimization" : "singlepoint"}`);
    lines.push(`xc_functional          : ${st.xcFunctional || "PBE"}`);
    lines.push(`spin_polarized         : true`);
    lines.push(`spin_treatment         : ${isSoc ? "vector" : "collinear"}`);
    lines.push(`spin_orbit_coupling    : ${isSoc ? "true" : "false"}`);
    lines.push(`relativistic_treatment : ${isSoc ? "dirac" : "koelling-harmon"}`);
    lines.push("");

    lines.push("# --- Precision & SCF Convergence (Critical for ueV-meV MAE) ---");
    lines.push(`cut_off_energy         : ${isStage1 ? st.stage1Cutoff : st.cutoffEv} eV`);
    lines.push(`grid_scale             : ${Number(st.gridScale || 2.0).toFixed(1)}`);
    lines.push(`fine_grid_scale        : ${Number(st.fineGridScale || 2.0).toFixed(1)}`);
    lines.push(`elec_energy_tol        : ${isStage1 ? "1e-7" : (st.elecEnergyTol || "1e-9")} eV`);
    lines.push(`max_scf_cycles         : ${Math.max(40, parseInt(st.maxScfCycles, 10) || 200)}`);
    lines.push(`fix_occupancy          : ${st.fixOccupancy ? "true" : "false"}`);
    if (!st.fixOccupancy) {
      lines.push(`metals_method          : ${st.metalsMethod || "dm"}`);
      lines.push(`smearing_scheme        : ${st.smearingScheme || "gaussian"}`);
      lines.push(`smearing_width         : ${Number(st.smearingWidth || 0.05).toFixed(3)} eV`);
    }
    lines.push(`mixing_scheme          : ${st.mixingScheme || "pulay"}`);
    lines.push(`mix_charge_amp         : ${Number(st.mixChargeAmp || 0.5).toFixed(2)}`);
    lines.push(`mix_spin_amp           : ${Number(st.mixSpinAmp || 2.0).toFixed(2)}`);
    lines.push(`mix_history_length     : ${Math.max(5, parseInt(st.mixHistoryLength, 10) || 20)}`);
    if (!isStage1) {
      lines.push(`spin_fix               : ${parseInt(st.spinFix, 10) || 0}`);
    }
    lines.push("");

    if (isStage1) {
      lines.push("# --- Stage 1 Geometry Optimization Tolerances ---");
      lines.push(`geom_method            : BFGS`);
      lines.push(`geom_max_iter          : 100`);
      lines.push(`geom_energy_tol        : 5e-6 eV`);
      lines.push(`geom_force_tol         : ${Number(st.stage1ForceTol || 0.01).toFixed(3)} eV/ang`);
      lines.push(`geom_stress_tol        : ${Number(st.stage1StressTol || 0.02).toFixed(3)} GPa`);
      lines.push(`geom_disp_tol          : 5e-4 ang`);
      lines.push("");
    }

    lines.push("# --- 2D Slab Dipole, Doping & Post-Analysis Controls ---");
    if (!isStage1 && Math.abs(charge) > 1e-7) {
      lines.push(`charge                 : ${_cleanZero(charge, 6)}`);
    }
    if (activeDipole || (isStage1 && geo.is2DSlab && st.dipoleCorrection)) {
      lines.push(`dipole_correction      : selfconsistent`);
      lines.push(`dipole_dir             : ${st.dipoleDir || "z"}`);
    }
    lines.push(`popn_calculate         : ${st.popnCalculate ? "true" : "false"}`);
    lines.push(`pdos_calculate_weights : ${st.pdosWeights ? "true" : "false"}`);
    lines.push(`calculate_stress       : ${(isStage1 || st.calculateStress) ? "true" : "false"}`);
    lines.push(`num_dump_cycles        : ${Math.max(0, parseInt(st.numDumpCycles, 10) || 0)}`);
    lines.push(`write_checkpoint       : ${st.writeCheckpoint || "minimal"}`);
    if (st.flavor === "academic") {
      lines.push(`# Academic CASTEP 22.x-26.x: set write_checkpoint : all to enable MFT/restart continuation`);
      lines.push(`iprint                 : 1`);
    }

    return lines.join("\n") + "\n";
  }

  function generateRunScriptText(st, kind = "auto") {
    const seed = _sanitizeSeed(st.seedName);
    const geo = computeStructureGeometry(st.vectors, st.atoms);
    const conds = buildConditionList(st, geo);
    const angles = buildAngleList(st);
    const np = Math.max(1, parseInt(st.mpiCores, 10) || 32);
    const useAcademic = kind === "slurm" || kind === "mpi" || (kind === "auto" && st.flavor === "academic");
    const stage2Prefix = st.twoStage ? "02_Stage2_SOC_MAE/" : "";

    if (!useAcademic) {
      // BIOVIA Materials Studio RunCASTEP.sh batch runner
      const lines = [
        "#!/usr/bin/env bash",
        "# ============================================================================",
        `# BIOVIA Materials Studio CASTEP (2020-2026) Batch MAE Runner`,
        `# Seed: ${seed}  |  Conditions: ${conds.length}  |  Angles: ${angles.length}  |  Total SOC jobs: ${conds.length * angles.length}`,
        "# Usage: chmod +x run_mae_ms.sh && ./run_mae_ms.sh [NCORES]",
        "# ============================================================================",
        "set -euo pipefail",
        `NP="\${1:-${np}}"`,
        `RUNCASTEP="\${RUNCASTEP:-RunCASTEP.sh}"`,
        `ROOT_DIR="$(pwd)"`,
        ""
      ];
      if (st.twoStage) {
        lines.push(`echo ">>> [Stage 1] Running Non-SOC Pre-Relaxation (${st.stage1Pp.toUpperCase()})..."`);
        lines.push(`(cd "$ROOT_DIR/01_Stage1_PreRelax_NonSOC" && "$RUNCASTEP" -np "$NP" "${seed}")`);
        lines.push(`echo ">>> [Stage 1] Complete. Verify relaxed coordinates before launching Stage 2 SOC sweep!"`);
        lines.push("");
      }
      lines.push(`CONDS=(${conds.map(c => `"${c.folder}"`).join(" ")})`);
      lines.push(`ANGLES=(${angles.map(a => `"${a.folder}"`).join(" ")})`);
      lines.push(`TOTAL=$(( \${#CONDS[@]} * \${#ANGLES[@]} ))`);
      lines.push(`IDX=0`);
      lines.push("");
      lines.push(`for C in "\${CONDS[@]}"; do`);
      lines.push(`  for A in "\${ANGLES[@]}"; do`);
      lines.push(`    IDX=$((IDX + 1))`);
      lines.push(`    JOB_DIR="$ROOT_DIR/${stage2Prefix}$C/$A"`);
      lines.push(`    echo "[$IDX/$TOTAL] Running Materials Studio CASTEP: $C/$A"`);
      lines.push(`    (cd "$JOB_DIR" && "$RUNCASTEP" -np "$NP" "${seed}")`);
      lines.push(`  done`);
      lines.push(`done`);
      lines.push(`echo "All $TOTAL MAE calculations completed. Upload the root folder directly into MAE Studio!"`);
      return lines.join("\n") + "\n";
    }

    // Academic CASTEP (22.x-26.x) SLURM or Local MPI script
    const isSlurm = kind !== "mpi";
    const lines = ["#!/usr/bin/env bash"];
    if (isSlurm) {
      lines.push(`#SBATCH --job-name=${seed}_MAE`);
      lines.push(`#SBATCH --partition=${st.slurmPartition || "normal"}`);
      lines.push(`#SBATCH --ntasks=${np}`);
      lines.push(`#SBATCH --time=${st.slurmTime || "24:00:00"}`);
      lines.push(`#SBATCH --output=mae_%j.out`);
      lines.push(`#SBATCH --error=mae_%j.err`);
      lines.push("");
      lines.push("# Academic CASTEP (22.x-26.x) SLURM Batch MAE Sweep Script");
      lines.push("# module load castep/24.1   # <-- uncomment for your HPC cluster");
    } else {
      lines.push("# Academic CASTEP (22.x-26.x) Local MPI Batch MAE Sweep Script");
    }
    lines.push("set -euo pipefail");
    lines.push(isSlurm ? `NP="\${SLURM_NTASKS:-${np}}"` : `NP="\${1:-${np}}"`);
    lines.push(`CASTEP_EXE="\${CASTEP_EXE:-castep.mpi}"`);
    lines.push(`MPIRUN="\${MPIRUN:-mpirun}"`);
    lines.push(`ROOT_DIR="$(pwd)"`);
    lines.push("");
    if (st.twoStage) {
      lines.push(`echo ">>> [Stage 1] Running Non-SOC Pre-Relaxation (${getDefaultPotTag("academic", st.stage1Pp)})..."`);
      lines.push(`(cd "$ROOT_DIR/01_Stage1_PreRelax_NonSOC" && "$MPIRUN" -np "$NP" "$CASTEP_EXE" "${seed}")`);
      lines.push("");
    }
    lines.push(`CONDS=(${conds.map(c => `"${c.folder}"`).join(" ")})`);
    lines.push(`ANGLES=(${angles.map(a => `"${a.folder}"`).join(" ")})`);
    lines.push(`TOTAL=$(( \${#CONDS[@]} * \${#ANGLES[@]} ))`);
    lines.push(`IDX=0`);
    lines.push("");
    lines.push(`for C in "\${CONDS[@]}"; do`);
    lines.push(`  for A in "\${ANGLES[@]}"; do`);
    lines.push(`    IDX=$((IDX + 1))`);
    lines.push(`    JOB_DIR="$ROOT_DIR/${stage2Prefix}$C/$A"`);
    lines.push(`    echo "[$IDX/$TOTAL] Running $CASTEP_EXE: $C/$A"`);
    lines.push(`    (cd "$JOB_DIR" && "$MPIRUN" -np "$NP" "$CASTEP_EXE" "${seed}")`);
    lines.push(`  done`);
    lines.push(`done`);
    lines.push(`echo "All $TOTAL Academic CASTEP MAE calculations completed. Drag this folder into MAE Studio!"`);
    return lines.join("\n") + "\n";
  }

  function generateReadmeText(st) {
    const seed = _sanitizeSeed(st.seedName);
    const geo = computeStructureGeometry(st.vectors, st.atoms);
    const conds = buildConditionList(st, geo);
    const angles = buildAngleList(st);
    const defaultPot = getDefaultPotTag(st.flavor, st.ppFamily);
    const flavorName = st.flavor === "academic"
      ? "Academic CASTEP (22.x–26.x)"
      : "BIOVIA Materials Studio CASTEP (2020–2026)";
    const lines = [
      "============================================================================",
      `CASTEP MAGNETIC ANISOTROPY ENERGY (MAE) JOB BUNDLE — ${seed}`,
      "Generated by MAE Studio (Version- & Pseudopotential-Aware CASTEP Generator)",
      "============================================================================",
      "",
      `1. CASTEP Distribution : ${flavorName}`,
      `2. Crystal System      : ${geo.formula} (${st.atoms.length} atoms, A_ab = ${geo.areaAb.toFixed(3)} A^2, ${geo.is2DSlab ? `2D Slab, vacuum = ${geo.vacuumAng.toFixed(1)} A` : `3D Bulk, V = ${geo.volA3.toFixed(2)} A^3`})`,
      `3. Pseudopotential     : ${st.ppFamily === "ncp" ? "OTFG Norm-Conserving — Fully Relativistic" : "OTFG Ultrasoft"} (${defaultPot})`,
      `4. Electronic Setup    : xc = ${st.xcFunctional}, SOC = ${st.spinOrbitCoupling}, spin_treatment = ${st.spinOrbitCoupling ? "vector" : "collinear"}, relativistic = ${st.spinOrbitCoupling ? "dirac" : "koelling-harmon"}`,
      `5. Precision Settings  : cut_off_energy = ${st.cutoffEv} eV, grid_scale = ${st.gridScale}, fine_grid_scale = ${st.fineGridScale}`,
      `                         elec_energy_tol = ${st.elecEnergyTol} eV, max_scf_cycles = ${st.maxScfCycles}, spin_fix = ${st.spinFix}`,
      `6. k-Point Mesh (P1)   : kpoint_mp_grid = ${st.kGrid.join(" ")}  |  kpoint_mp_offset = ${st.kOffset.map(v => _cleanZero(v, 1)).join(" ")}`,
      `                         (Symmetry generation strictly omitted so every angle shares the identical k-mesh.)`,
      `7. Workflow Mode       : ${st.twoStage ? `2-Stage (Stage 1 Non-SOC Pre-Relax [${getDefaultPotTag(st.flavor, st.stage1Pp)}, ${st.stage1Cutoff} eV] + Stage 2 SOC MAE)` : "Direct Single-Point SOC MAE Sweep"}`,
      `8. Sweep Matrix        : ${conds.length} condition(s) x ${angles.length} angle(s) = ${conds.length * angles.length} SOC jobs${st.twoStage ? " + 1 Stage-1 pre-relax job" : ""}`,
      "",
      "--- Per-Element Pseudopotential & Initial Spin Magnitude (S0) ---"
    ];
    geo.elements.forEach(el => {
      const custom = st.speciesPotOverride?.[el] ? String(st.speciesPotOverride[el]).trim() : "";
      const s0 = Number(st.speciesSpin?.[el]) || 0;
      lines.push(`  ${el.padEnd(4)} (x${String(geo.counts[el]).padEnd(2)})  POT = ${(custom || defaultPot).padEnd(24)}  S0 = ${s0.toFixed(2)} muB`);
    });
    lines.push("");
    lines.push("--- Conditions Matrix ---");
    conds.forEach((c, i) => lines.push(`  [${i + 1}] ${c.folder}   (${c.label})`));
    lines.push("");
    lines.push("--- Spin Orientation Angles (theta, phi) ---");
    angles.forEach((a, i) => {
      const [ux, uy, uz] = computeRotatedSpinVector(1.0, a.theta, a.phi);
      lines.push(`  [${String(i + 1).padStart(2, "0")}] ${a.folder}   theta=${String(a.theta).padStart(5)} deg, phi=${String(a.phi).padStart(5)} deg   u=(${_cleanZero(ux, 4)}, ${_cleanZero(uy, 4)}, ${_cleanZero(uz, 4)})`);
    });
    lines.push("");
    lines.push("--- Seamless Re-Import into MAE Studio ---");
    lines.push("  After CASTEP completes, drag-and-drop the completed folder directly into");
    lines.push("  MAE Studio -> 'Add Folder'. All E-field conditions, (theta, phi) angles,");
    lines.push("  non-collinear SPIN vectors, and energies auto-parse without manual renaming.");
    return lines.join("\n") + "\n";
  }

  function generateFolderTreePreview(st) {
    const seed = _sanitizeSeed(st.seedName);
    const geo = computeStructureGeometry(st.vectors, st.atoms);
    const conds = buildConditionList(st, geo);
    const angles = buildAngleList(st);
    const lines = [`${seed}_MAE_Pack/`];
    lines.push(`├── MAE_SETUP_README.txt`);
    if (st.flavor === "academic") {
      lines.push(`├── submit_mae_slurm.sh`);
      lines.push(`├── run_mae_mpi.sh`);
    } else {
      lines.push(`├── run_mae_ms.sh`);
    }
    if (st.twoStage) {
      lines.push(`├── 01_Stage1_PreRelax_NonSOC/`);
      lines.push(`│   ├── ${seed}.cell   (${getDefaultPotTag(st.flavor, st.stage1Pp)}, collinear)`);
      lines.push(`│   └── ${seed}.param  (geometryoptimization, ${st.stage1Cutoff} eV)`);
      lines.push(`└── 02_Stage2_SOC_MAE/`);
    }
    const baseInd = st.twoStage ? "    " : "";
    const maxCondsShow = Math.min(conds.length, 6);
    for (let ci = 0; ci < maxCondsShow; ci++) {
      const c = conds[ci];
      const isLastC = ci === conds.length - 1;
      const cBr = isLastC ? "└──" : "├──";
      const cSub = isLastC ? "    " : "│   ";
      lines.push(`${baseInd}${cBr} ${c.folder}/`);
      const maxAngShow = Math.min(angles.length, 5);
      for (let ai = 0; ai < maxAngShow; ai++) {
        const a = angles[ai];
        const isLastA = ai === angles.length - 1 && maxAngShow === angles.length;
        lines.push(`${baseInd}${cSub}${isLastA ? "└──" : "├──"} ${a.folder}/  (${seed}.cell, ${seed}.param)`);
      }
      if (angles.length > maxAngShow) {
        lines.push(`${baseInd}${cSub}└── ... (${angles.length - maxAngShow} more angles up to ${angles[angles.length - 1].folder}/)`);
      }
    }
    if (conds.length > maxCondsShow) {
      lines.push(`${baseInd}└── ... (${conds.length - maxCondsShow} more conditions)`);
    }
    lines.push("");
    lines.push(generateReadmeText(st));
    return lines.join("\n");
  }

  // ==========================================================================
  // Structure Import & Sync Helpers
  // ==========================================================================
  function applyStructureToJobGen(vectors, atoms, opts = {}) {
    if (!Array.isArray(vectors) || vectors.length !== 3 || !Array.isArray(atoms) || !atoms.length) return false;
    JG_STATE.vectors = vectors.map(r => [Number(r[0]) || 0, Number(r[1]) || 0, Number(r[2]) || 0]);
    const nextSpeciesSpin = {};
    JG_STATE.atoms = atoms.map(at => {
      const el = String(at.element || at.el || at.species || "X").replace(/[^A-Za-z]/g, "").slice(0, 2) || "X";
      const fx = Number(at.x ?? at.frac?.[0] ?? 0) || 0;
      const fy = Number(at.y ?? at.frac?.[1] ?? 0) || 0;
      const fz = Number(at.z ?? at.frac?.[2] ?? 0) || 0;
      const initSpin = Number.isFinite(Number(at.spin0))
        ? Number(at.spin0)
        : (Number.isFinite(Number(at.spin)) && Math.abs(Number(at.spin)) > 1e-6
            ? Number(at.spin)
            : (DEFAULT_SPIN_MAG[el] || 0));
      if (nextSpeciesSpin[el] === undefined) nextSpeciesSpin[el] = initSpin;
      return { element: el, x: fx, y: fy, z: fz, spin0: initSpin };
    });
    JG_STATE.speciesSpin = nextSpeciesSpin;
    JG_STATE.speciesPotOverride = {};
    const geo = computeStructureGeometry(JG_STATE.vectors, JG_STATE.atoms);
    JG_STATE.seedName = _sanitizeSeed(opts.seed || `${geo.formula}_MAE`);
    JG_STATE.structSourceLabel = opts.label || `${geo.formula} (${JG_STATE.atoms.length} atoms)`;
    if (opts.zFu) JG_STATE.zFu = opts.zFu;

    // Auto-update cutoff, k-grid & dipole for newly loaded structure
    const recCut = computeRecommendedCutoff(geo.elements, JG_STATE.ppFamily);
    if (JG_STATE.cutoffAuto) JG_STATE.cutoffEv = recCut.ev;
    JG_STATE.stage1Cutoff = computeRecommendedCutoff(geo.elements, JG_STATE.stage1Pp).ev;
    JG_STATE.kGrid = computeRecommendedKGrid(geo);
    if (JG_STATE.dipoleAuto) JG_STATE.dipoleCorrection = geo.is2DSlab;
    JG_STATE.previewCondIdx = 0;
    JG_STATE.previewAngleIdx = 0;
    return true;
  }

  function loadBuiltinTemplate(key) {
    const tpl = BUILTIN_STRUCTURES[key];
    if (!tpl) return;
    applyStructureToJobGen(tpl.vectors, tpl.atoms, {
      seed: tpl.seed,
      label: `Template: ${tpl.label}`,
      zFu: tpl.zFu
    });
    renderJobGen();
    if (typeof showToast === "function") showToast(`🧲 Loaded template ${tpl.label}`, "success");
  }

  function importFromActiveMaeCase() {
    const st = global.MAE_STATE;
    if (!st || !Array.isArray(st.series) || !st.series.length) {
      if (typeof showToast === "function") showToast("No MAE Case loaded yet. Load a CASTEP folder or Demo in the sidebar first.", "warning");
      return;
    }
    const act = st.series.find(s => s.id === st.activeSeriesId) || st.series[0];
    if (!act?.vectors || !act?.atoms?.length) {
      if (typeof showToast === "function") showToast("Active MAE Case has no crystal coordinates. Upload a .cell/.cif or pick a structure template.", "warning");
      return;
    }
    applyStructureToJobGen(act.vectors, act.atoms, {
      seed: `${act.name}_MAE`,
      label: `MAE Case: ${act.name}`,
      zFu: act.zFu || 1
    });
    renderJobGen();
    if (typeof showToast === "function") showToast(`🧲 Imported crystal structure from MAE Case "${act.name}"!`, "success");
  }

  function importFromCastAn() {
    const cs = global.CASTEP_STUDIO_STATE;
    const s = cs?.structure;
    if (!s || !Array.isArray(s.vectors) || s.vectors.length !== 3 || !Array.isArray(s.atoms) || !s.atoms.length) {
      if (typeof showToast === "function") showToast("No structure currently loaded in CastAn (Data Analysis).", "warning");
      return;
    }
    applyStructureToJobGen(s.vectors, s.atoms, {
      seed: `${s.formula || s.name || "CastAn"}_MAE`,
      label: `CastAn: ${s.formula || s.name || "Active Job"}`
    });
    renderJobGen();
    if (typeof showToast === "function") showToast(`🔬 Imported structure from CastAn (${s.formula || s.atoms.length + " atoms"})!`, "success");
  }

  function importFromLibraryStruct(idxStr) {
    const idx = parseInt(idxStr, 10);
    const list = Array.isArray(global.STATE?.structures) ? global.STATE.structures : [];
    const item = list[idx];
    if (!item) return;
    let parsed = null;
    if (item.cif_content && typeof global.parseCifFullCrystal === "function") {
      try { parsed = global.parseCifFullCrystal(item.cif_content, item.name || item.chemical_formula); } catch (_) {}
    } else if (item.cell_content && typeof global.parseCastepCellText === "function") {
      try { parsed = global.parseCastepCellText(item.cell_content, item.name || item.chemical_formula); } catch (_) {}
    }
    if (parsed?.vectors?.length === 3 && parsed?.atoms?.length) {
      applyStructureToJobGen(parsed.vectors, parsed.atoms, {
        seed: `${item.chemical_formula || item.name || "LibStruct"}_MAE`,
        label: `Library: ${item.chemical_formula || item.name}`
      });
      renderJobGen();
      if (typeof showToast === "function") showToast(`📚 Loaded "${item.chemical_formula || item.name}" from Crystal Library!`, "success");
    } else {
      if (typeof showToast === "function") showToast("Selected library entry does not contain full atomic coordinates (.cif/.cell).", "warning");
    }
  }

  async function handleStructureFileUpload(event) {
    const f = event?.target?.files?.[0];
    if (event?.target) event.target.value = "";
    if (!f) return;
    const txt = await f.text();
    const low = f.name.toLowerCase();
    const stem = f.name.replace(/\.[^/.]+$/, "");
    let parsed = null;
    try {
      if (low.endsWith(".cell") && typeof global.parseCastepCellText === "function") {
        parsed = global.parseCastepCellText(txt, stem);
      } else if (low.endsWith(".cif") && typeof global.parseCifFullCrystal === "function") {
        parsed = global.parseCifFullCrystal(txt, stem);
      } else if (low.endsWith(".xsd") && typeof global.parseMaterialsStudioXsd === "function") {
        parsed = global.parseMaterialsStudioXsd(txt, stem);
      } else if (low.endsWith(".castep") && typeof global.parseCastepOutputLog === "function") {
        parsed = global.parseCastepOutputLog(txt);
      } else if (typeof global.parsePoscarTextClient === "function") {
        parsed = global.parsePoscarTextClient(txt, stem);
      } else if (global.VASPAN_STRUCTURE?.parsePoscar) {
        const vp = global.VASPAN_STRUCTURE.parsePoscar(txt, stem);
        if (vp) parsed = { vectors: vp.lattice, atoms: vp.atoms.map(a => ({ element: a.el, x: a.frac[0], y: a.frac[1], z: a.frac[2] })) };
      }
    } catch (err) {
      if (typeof showToast === "function") showToast(`Structure parse error: ${err.message}`, "error");
      return;
    }
    if (!parsed?.vectors || parsed.vectors.length !== 3 || !parsed.atoms?.length) {
      if (typeof showToast === "function") showToast(`Could not parse lattice/atoms from ${f.name}. Supported: .cell, .cif, .xsd, .castep, POSCAR.`, "error");
      return;
    }
    applyStructureToJobGen(parsed.vectors, parsed.atoms, {
      seed: `${stem}_MAE`,
      label: `Uploaded: ${f.name}`
    });
    renderJobGen();
    if (typeof showToast === "function") showToast(`📂 Loaded structure "${f.name}" (${parsed.atoms.length} atoms)!`, "success");
  }

  // ==========================================================================
  // Export (.zip Bundle, Single File Download, Clipboard Copy)
  // ==========================================================================
  function getActivePreviewContent() {
    const geo = computeStructureGeometry(JG_STATE.vectors, JG_STATE.atoms);
    const conds = buildConditionList(JG_STATE, geo);
    const angles = buildAngleList(JG_STATE);
    const ci = Math.max(0, Math.min(conds.length - 1, JG_STATE.previewCondIdx));
    const ai = Math.max(0, Math.min(angles.length - 1, JG_STATE.previewAngleIdx));
    const cond = conds[ci] || { efield: 0, charge: 0, folder: "E_0.0VA_q_0.0", label: "E = 0.0 V/Å" };
    const ang = angles[ai] || { theta: 0, phi: 0, folder: "theta_000_phi_000", label: "θ=0°, φ=0°" };
    const seed = _sanitizeSeed(JG_STATE.seedName);
    const tab = JG_STATE.previewTab || "cell";

    if (tab === "param") {
      return {
        filename: `${seed}.param`,
        subtitle: `${cond.folder}/${ang.folder}/${seed}.param`,
        text: generateParamText(JG_STATE, { theta: ang.theta, phi: ang.phi, efield: cond.efield, charge: cond.charge })
      };
    }
    if (tab === "script") {
      const fn = JG_STATE.flavor === "academic" ? "submit_mae_slurm.sh" : "run_mae_ms.sh";
      return {
        filename: fn,
        subtitle: `${seed}_MAE_Pack/${fn}`,
        text: generateRunScriptText(JG_STATE, "auto")
      };
    }
    if (tab === "stage1_cell") {
      return {
        filename: `${seed}_stage1.cell`,
        subtitle: `01_Stage1_PreRelax_NonSOC/${seed}.cell`,
        text: generateCellText(JG_STATE, { stage1: true })
      };
    }
    if (tab === "stage1_param") {
      return {
        filename: `${seed}_stage1.param`,
        subtitle: `01_Stage1_PreRelax_NonSOC/${seed}.param`,
        text: generateParamText(JG_STATE, { stage1: true })
      };
    }
    if (tab === "tree") {
      return {
        filename: "MAE_SETUP_README.txt",
        subtitle: `${seed}_MAE_Pack/MAE_SETUP_README.txt`,
        text: generateFolderTreePreview(JG_STATE)
      };
    }
    return {
      filename: `${seed}.cell`,
      subtitle: `${cond.folder}/${ang.folder}/${seed}.cell`,
      text: generateCellText(JG_STATE, { theta: ang.theta, phi: ang.phi, efield: cond.efield })
    };
  }

  async function copyActivePreview() {
    const pv = getActivePreviewContent();
    try {
      await navigator.clipboard.writeText(pv.text);
      if (typeof showToast === "function") showToast(`📋 Copied ${pv.filename} to clipboard!`, "success");
    } catch (_) {
      const ta = document.createElement("textarea");
      ta.value = pv.text;
      ta.style.position = "fixed";
      ta.style.left = "-9999px";
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand("copy"); } catch (__) {}
      ta.remove();
      if (typeof showToast === "function") showToast(`📋 Copied ${pv.filename}!`, "success");
    }
  }

  function downloadActivePreview() {
    const pv = getActivePreviewContent();
    const blob = new Blob([pv.text], { type: "text/plain;charset=utf-8" });
    if (typeof global.triggerBlobDownload === "function") {
      global.triggerBlobDownload(blob, pv.filename);
    } else {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = pv.filename;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1500);
    }
    if (typeof showToast === "function") showToast(`💾 Downloaded ${pv.filename}`, "success");
  }

  // Build in-memory JSZip bundle (also directly testable by automated verification!)
  async function buildJobZipBundle(st = JG_STATE) {
    const geo = computeStructureGeometry(st.vectors, st.atoms);
    const conds = buildConditionList(st, geo);
    const angles = buildAngleList(st);
    const lint = evaluatePhysicsLinter(st, geo, conds);
    if (lint.exportBlocked) {
      throw new Error(lint.errors[0]?.message || "Export blocked by CASTEP SOC + Ultrasoft physics guardrail.");
    }
    if (typeof global.JSZip === "undefined") {
      throw new Error("JSZip library is not loaded yet. Please retry in a moment.");
    }
    const zip = new global.JSZip();
    const seed = _sanitizeSeed(st.seedName);
    const rootName = `${seed}_MAE_Pack`;
    const root = zip.folder(rootName);

    root.file("MAE_SETUP_README.txt", generateReadmeText(st));
    if (st.flavor === "academic") {
      root.file("submit_mae_slurm.sh", generateRunScriptText(st, "slurm"));
      root.file("run_mae_mpi.sh", generateRunScriptText(st, "mpi"));
    } else {
      root.file("run_mae_ms.sh", generateRunScriptText(st, "ms"));
    }

    if (st.twoStage) {
      const s1 = root.folder("01_Stage1_PreRelax_NonSOC");
      s1.file(`${seed}.cell`, generateCellText(st, { stage1: true }));
      s1.file(`${seed}.param`, generateParamText(st, { stage1: true }));
    }

    const s2Root = st.twoStage ? root.folder("02_Stage2_SOC_MAE") : root;
    let totalFiles = 0;
    for (const c of conds) {
      const cDir = s2Root.folder(c.folder);
      for (const a of angles) {
        const aDir = cDir.folder(a.folder);
        aDir.file(`${seed}.cell`, generateCellText(st, { theta: a.theta, phi: a.phi, efield: c.efield }));
        aDir.file(`${seed}.param`, generateParamText(st, { theta: a.theta, phi: a.phi, efield: c.efield, charge: c.charge }));
        totalFiles += 2;
      }
    }

    return { zip, rootName, seed, conds, angles, totalJobs: conds.length * angles.length + (st.twoStage ? 1 : 0), totalFiles };
  }

  async function exportZipPack() {
    const lint = evaluatePhysicsLinter(JG_STATE);
    if (lint.exportBlocked) {
      if (typeof showToast === "function") showToast("🚫 Blocked: Switch to OTFG Norm-Conserving (NCP / NCP19) before exporting SOC MAE jobs!", "error");
      return false;
    }
    try {
      const bundle = await buildJobZipBundle(JG_STATE);
      const blob = await bundle.zip.generateAsync({ type: "blob", compression: "DEFLATE", compressionOptions: { level: 6 } });
      const fname = `${bundle.rootName}.zip`;
      if (typeof global.triggerBlobDownload === "function") {
        global.triggerBlobDownload(blob, fname);
      } else {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = fname;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      }
      if (typeof showToast === "function") {
        showToast(`📦 Exported ${fname} (${bundle.totalJobs} CASTEP jobs — ${bundle.conds.length} cond × ${bundle.angles.length} angles)!`, "success");
      }
      return true;
    } catch (err) {
      if (typeof showToast === "function") showToast(`Export error: ${err.message}`, "error");
      return false;
    }
  }

  // ==========================================================================
  // UI Event Mutators (Fast, Re-renders cleanly without scrolling jump)
  // ==========================================================================
  function setFlavor(val) {
    JG_STATE.flavor = val === "academic" ? "academic" : "ms";
    renderJobGen();
  }

  function setPpFamily(val) {
    JG_STATE.ppFamily = val === "usp" ? "usp" : "ncp";
    if (JG_STATE.ppFamily === "ncp") {
      JG_STATE.overrideSocUsp = false;
      JG_STATE.spinOrbitCoupling = true;
    }
    const geo = computeStructureGeometry(JG_STATE.vectors, JG_STATE.atoms);
    if (JG_STATE.cutoffAuto) {
      JG_STATE.cutoffEv = computeRecommendedCutoff(geo.elements, JG_STATE.ppFamily).ev;
    }
    renderJobGen();
  }

  function quickSwitchToNcp() {
    JG_STATE.ppFamily = "ncp";
    JG_STATE.spinOrbitCoupling = true;
    JG_STATE.overrideSocUsp = false;
    const geo = computeStructureGeometry(JG_STATE.vectors, JG_STATE.atoms);
    JG_STATE.cutoffEv = computeRecommendedCutoff(geo.elements, "ncp").ev;
    JG_STATE.cutoffAuto = true;
    renderJobGen();
    if (typeof showToast === "function") {
      showToast(`✅ Switched to OTFG Norm-Conserving (${getDefaultPotTag(JG_STATE.flavor, "ncp")}) · Dirac SOC · Cutoff ${JG_STATE.cutoffEv} eV!`, "success");
    }
  }

  function updateField(key, val, opts = {}) {
    JG_STATE[key] = val;
    if (key === "cutoffEv") JG_STATE.cutoffAuto = false;
    if (key === "dipoleCorrection") JG_STATE.dipoleAuto = false;
    if (key === "stage1Pp") {
      const geo = computeStructureGeometry(JG_STATE.vectors, JG_STATE.atoms);
      JG_STATE.stage1Cutoff = computeRecommendedCutoff(geo.elements, val).ev;
    }
    if (key === "twoStage" && !val && (JG_STATE.previewTab === "stage1_cell" || JG_STATE.previewTab === "stage1_param")) {
      JG_STATE.previewTab = "cell";
    }
    if (opts.previewOnly) {
      updatePreviewOnly();
    } else {
      renderJobGen();
    }
  }

  function updateSpeciesSpin(el, rawVal) {
    const v = parseFloat(rawVal);
    const spinVal = Number.isFinite(v) ? v : 0;
    JG_STATE.speciesSpin[el] = spinVal;
    JG_STATE.atoms.forEach(a => {
      if (a.element === el) a.spin0 = spinVal;
    });
    updatePreviewOnly();
  }

  function updateAtomSpin(idx, rawVal) {
    const v = parseFloat(rawVal);
    if (JG_STATE.atoms[idx]) {
      JG_STATE.atoms[idx].spin0 = Number.isFinite(v) ? v : 0;
    }
    updatePreviewOnly();
  }

  function updateSpeciesPotOverride(el, rawVal) {
    const s = String(rawVal || "").trim();
    if (s) JG_STATE.speciesPotOverride[el] = s;
    else delete JG_STATE.speciesPotOverride[el];
    updatePreviewOnly();
  }

  function resetPotOverrides() {
    JG_STATE.speciesPotOverride = {};
    renderJobGen();
  }

  function applyAutoCutoff() {
    const geo = computeStructureGeometry(JG_STATE.vectors, JG_STATE.atoms);
    JG_STATE.cutoffEv = computeRecommendedCutoff(geo.elements, JG_STATE.ppFamily).ev;
    JG_STATE.cutoffAuto = true;
    renderJobGen();
  }

  function updateKGrid(axisIdx, rawVal) {
    const v = Math.max(1, Math.min(48, parseInt(rawVal, 10) || 1));
    JG_STATE.kGrid[axisIdx] = v;
    renderJobGen();
  }

  function updateKOffset(axisIdx, rawVal) {
    const v = parseFloat(rawVal);
    JG_STATE.kOffset[axisIdx] = Number.isFinite(v) ? v : 0;
    updatePreviewOnly();
  }

  function setPreviewTab(tab) {
    JG_STATE.previewTab = tab;
    renderJobGen();
  }

  function updatePreviewOnly() {
    const pv = getActivePreviewContent();
    const codeEl = document.getElementById("mae-jg-preview-code");
    const subEl = document.getElementById("mae-jg-preview-sub");
    if (codeEl) codeEl.textContent = pv.text;
    if (subEl) subEl.textContent = pv.subtitle;

    // Refresh linter & job count pills live
    const geo = computeStructureGeometry(JG_STATE.vectors, JG_STATE.atoms);
    const conds = buildConditionList(JG_STATE, geo);
    const angles = buildAngleList(JG_STATE);
    const countEl = document.getElementById("mae-jg-total-jobs-badge");
    if (countEl) {
      const nSoc = conds.length * angles.length;
      countEl.textContent = `${nSoc} SOC Job${nSoc === 1 ? "" : "s"}${JG_STATE.twoStage ? " + 1 Stage-1" : ""}`;
    }
    const lintHost = document.getElementById("mae-jg-linter-host");
    if (lintHost) lintHost.innerHTML = buildLinterHtml(evaluatePhysicsLinter(JG_STATE, geo, conds));
  }

  // ==========================================================================
  // Renderer (Clean, Cohesive Card Grid Matching MAE Studio Design System)
  // ==========================================================================
  function buildLinterHtml(lint) {
    const parts = [];
    if (lint.socUspConflict) {
      parts.push(`
        <div id="mae-jg-soc-error" class="mae-jg-alert-error" role="alert">
          <div class="mae-jg-alert-main">
            <div class="mae-jg-alert-title">🚫 CASTEP Physics Error: Spin–Orbit Coupling is Incompatible with OTFG Ultrasoft Pseudopotentials</div>
            <div class="mae-jg-alert-body">
              CASTEP does not support Spin–Orbit Coupling with Ultrasoft pseudopotentials (<code>OTFG Ultrasoft</code>).
              Switch to <strong><code>OTFG Norm-Conserving (NCP / NCP19)</code></strong> for SOC MAE, or use Ultrasoft strictly for <strong>Stage 1 non-SOC geometry relaxation</strong>.
            </div>
          </div>
          <div class="mae-jg-alert-actions">
            <button type="button" id="mae-jg-fix-ncp-btn" class="btn btn-primary btn-sm" onclick="MAE_JOBGEN.quickSwitchToNcp()">⚡ Switch to OTFG NCP</button>
            <label class="mae-jg-override-chk" title="Power-user override — NOT recommended for CASTEP SOC runs">
              <input type="checkbox" id="mae-jg-override-chk" ${JG_STATE.overrideSocUsp ? "checked" : ""} onchange="MAE_JOBGEN.updateField('overrideSocUsp', this.checked)" />
              Override block
            </label>
          </div>
        </div>
      `);
    }
    if (lint.warnings.length) {
      parts.push(`
        <div class="mae-jg-alert-warn">
          ${lint.warnings.map(w => `<div>⚠️ ${_esc(w)}</div>`).join("")}
        </div>
      `);
    }
    parts.push(`
      <div class="mae-jg-lint-strip">
        ${lint.passes.map(p => `<span class="mae-jg-lint-pill is-ok">✓ ${_esc(p)}</span>`).join("")}
        ${lint.socUspConflict ? `<span class="mae-jg-lint-pill is-err">✕ SOC + Ultrasoft Blocked</span>` : ""}
      </div>
    `);
    return parts.join("");
  }

  function renderJobGen() {
    const host = document.getElementById("mae-jobgen-stage");
    if (!host) return;
    JG_STATE.initialized = true;

    const geo = computeStructureGeometry(JG_STATE.vectors, JG_STATE.atoms);
    const conds = buildConditionList(JG_STATE, geo);
    const angles = buildAngleList(JG_STATE);
    if (JG_STATE.previewCondIdx >= conds.length) JG_STATE.previewCondIdx = 0;
    if (JG_STATE.previewAngleIdx >= angles.length) JG_STATE.previewAngleIdx = 0;

    const lint = evaluatePhysicsLinter(JG_STATE, geo, conds);
    const recCut = computeRecommendedCutoff(geo.elements, JG_STATE.ppFamily);
    const defaultPot = getDefaultPotTag(JG_STATE.flavor, JG_STATE.ppFamily);
    const pv = getActivePreviewContent();
    const nSocJobs = conds.length * angles.length;
    const totalJobs = nSocJobs + (JG_STATE.twoStage ? 1 : 0);

    const libStructs = Array.isArray(global.STATE?.structures) ? global.STATE.structures : [];
    const libOpts = libStructs.length
      ? libStructs.map((s, i) => `<option value="${i}">${_esc(s.chemical_formula || s.name || `Structure #${i + 1}`)}</option>`).join("")
      : "";

    const speciesRowsHtml = geo.elements.map(el => {
      const s0 = Number(JG_STATE.speciesSpin[el]) || 0;
      const customPot = JG_STATE.speciesPotOverride[el] || "";
      return `
        <tr>
          <td><strong>${_esc(el)}</strong> <span class="mae-jg-muted">×${geo.counts[el]}</span></td>
          <td>
            <input type="number" class="castep-input-sm mae-jg-num" step="0.5" min="-10" max="10"
              value="${s0}" data-spin-el="${_esc(el)}"
              oninput="MAE_JOBGEN.updateSpeciesSpin('${_esc(el)}', this.value)"
              title="Initial magnetic moment magnitude S₀ (μ_B) for ${_esc(el)} (0 = non-magnetic)" />
          </td>
          <td><span class="mae-jg-pot-tag">${_esc(defaultPot)}</span></td>
          <td>
            <input type="text" class="castep-input mae-jg-pot-inp"
              value="${_esc(customPot)}" data-pot-el="${_esc(el)}"
              placeholder="Default (${_esc(defaultPot)}) — or paste OTFG string / .recpot"
              oninput="MAE_JOBGEN.updateSpeciesPotOverride('${_esc(el)}', this.value)" />
          </td>
        </tr>
      `;
    }).join("");

    const atomRowsHtml = JG_STATE.atoms.map((a, idx) => `
      <tr>
        <td class="mae-jg-mono">${idx + 1}</td>
        <td><strong>${_esc(a.element)}</strong></td>
        <td class="mae-jg-mono">${_cleanZero(a.x, 5)}</td>
        <td class="mae-jg-mono">${_cleanZero(a.y, 5)}</td>
        <td class="mae-jg-mono">${_cleanZero(a.z, 5)}</td>
        <td>
          <input type="number" class="castep-input-sm mae-jg-num" step="0.5" min="-10" max="10"
            value="${Number(a.spin0) || 0}"
            oninput="MAE_JOBGEN.updateAtomSpin(${idx}, this.value)"
            title="Per-atom initial spin S₀ (use opposite signs e.g. +3 / -3 for AFM)" />
        </td>
      </tr>
    `).join("");

    host.innerHTML = `
      <div class="mae-jg-shell">
        <!-- Top Profile Bar: Distribution, Pseudopotential & Export CTA -->
        <div class="card mae-jg-top-card">
          <div class="mae-jg-top-head">
            <div>
              <div class="mae-jg-title-row">
                <span class="mae-jg-title">⚙️ CASTEP MAE Job Generator</span>
                <span class="badge badge-teal">${JG_STATE.flavor === "academic" ? "Academic CASTEP 22.x–26.x" : "BIOVIA Materials Studio 2020–2026"}</span>
                <span id="mae-jg-total-jobs-badge" class="badge badge-amber">${nSocJobs} SOC Job${nSocJobs === 1 ? "" : "s"}${JG_STATE.twoStage ? " + 1 Stage-1" : ""}</span>
              </div>
              <div class="mae-jg-sub">
                Strict version- &amp; pseudopotential-aware <code>.cell</code> / <code>.param</code> / batch launcher pack with P1 k-mesh preservation &amp; exact rotated non-collinear <code>SPIN=(S<sub>x</sub> S<sub>y</sub> S<sub>z</sub>)</code>.
              </div>
            </div>
            <div class="mae-jg-top-actions">
              <button type="button" id="mae-jg-export-zip-btn" class="btn btn-primary btn-sm mae-jg-export-btn"
                ${lint.exportBlocked ? "disabled" : ""}
                onclick="MAE_JOBGEN.exportZipPack()"
                title="${lint.exportBlocked ? "Blocked: Resolve SOC + Ultrasoft physics error first" : "Download complete .zip bundle with all .cell, .param, batch scripts & README"}">
                📦 Export .zip Pack (${totalJobs} Job${totalJobs === 1 ? "" : "s"})
              </button>
            </div>
          </div>

          <div class="mae-jg-profile-grid">
            <div class="mae-jg-field">
              <label class="castep-field-lbl" for="mae-jg-flavor">1. CASTEP Distribution / Version Target</label>
              <select id="mae-jg-flavor" class="castep-input" onchange="MAE_JOBGEN.setFlavor(this.value)">
                <option value="ms" ${JG_STATE.flavor === "ms" ? "selected" : ""}>BIOVIA Materials Studio (2020–2026) · NCP / RunCASTEP</option>
                <option value="academic" ${JG_STATE.flavor === "academic" ? "selected" : ""}>Academic CASTEP (22.x–26.x) · NCP19 / castep.mpi</option>
              </select>
            </div>
            <div class="mae-jg-field">
              <label class="castep-field-lbl" for="mae-jg-ppfamily">2. Pseudopotential Family (SOC Guardrail)</label>
              <select id="mae-jg-ppfamily" class="castep-input ${lint.socUspConflict ? "is-error" : ""}" onchange="MAE_JOBGEN.setPpFamily(this.value)">
                <option value="ncp" ${JG_STATE.ppFamily === "ncp" ? "selected" : ""}>OTFG Norm-Conserving (${JG_STATE.flavor === "academic" ? "NCP19" : "NCP"}) — Fully Relativistic SOC</option>
                <option value="usp" ${JG_STATE.ppFamily === "usp" ? "selected" : ""}>OTFG Ultrasoft (${JG_STATE.flavor === "academic" ? "C19" : "USP"}) — Non-SOC Pre-Relax Only</option>
              </select>
            </div>
            <div class="mae-jg-field mae-jg-field-seed">
              <label class="castep-field-lbl" for="mae-jg-seed">Seed Name</label>
              <input type="text" id="mae-jg-seed" class="castep-input mae-jg-mono"
                value="${_esc(JG_STATE.seedName)}"
                oninput="MAE_JOBGEN.updateField('seedName', this.value, { previewOnly: true })"
                placeholder="MoSi2N2P2_MAE" />
            </div>
          </div>

          <!-- Optional 2-Stage Workflow Strip -->
          <div class="mae-jg-stage2-bar">
            <label class="castep-chk-lbl" style="font-weight:700; color:#0f172a;">
              <input type="checkbox" id="mae-jg-twostage" ${JG_STATE.twoStage ? "checked" : ""}
                onchange="MAE_JOBGEN.updateField('twoStage', this.checked)" />
              2-Stage Workflow: Include Stage 1 Non-SOC Pre-Relaxation + Stage 2 SOC MAE Sweep
            </label>
            ${JG_STATE.twoStage ? `
              <div class="mae-jg-stage1-opts">
                <label class="mae-jg-inline-lbl">Stage 1 PP:
                  <select id="mae-jg-s1-pp" class="castep-input mae-jg-sm-sel" onchange="MAE_JOBGEN.updateField('stage1Pp', this.value)">
                    <option value="usp" ${JG_STATE.stage1Pp === "usp" ? "selected" : ""}>OTFG Ultrasoft (${getDefaultPotTag(JG_STATE.flavor, "usp")})</option>
                    <option value="ncp" ${JG_STATE.stage1Pp === "ncp" ? "selected" : ""}>OTFG NCP (${getDefaultPotTag(JG_STATE.flavor, "ncp")})</option>
                  </select>
                </label>
                <label class="mae-jg-inline-lbl">Cutoff (eV):
                  <input type="number" class="castep-input-sm mae-jg-num" min="300" max="1500" step="50"
                    value="${JG_STATE.stage1Cutoff}"
                    onchange="MAE_JOBGEN.updateField('stage1Cutoff', Number(this.value) || 550)" />
                </label>
                <label class="mae-jg-inline-lbl">Force tol:
                  <input type="number" class="castep-input-sm mae-jg-num" min="0.001" max="0.1" step="0.005"
                    value="${JG_STATE.stage1ForceTol}"
                    onchange="MAE_JOBGEN.updateField('stage1ForceTol', Number(this.value) || 0.01)" /> eV/Å
                </label>
              </div>
            ` : `<span class="mae-jg-muted">Generates Stage 2 multi-angle single-point SOC MAE pack directly.</span>`}
          </div>

          <div id="mae-jg-linter-host">${buildLinterHtml(lint)}</div>
        </div>

        <!-- Balanced 2-Column Configuration Workbench (Equal Height Cards) -->
        <div class="mae-jg-config-grid">
          <!-- LEFT: Crystal Structure & Initial Spin / Species POT -->
          <div class="card mae-jg-card">
              <div class="mae-jg-card-hd">
                <span>🧱 Crystal Structure, Initial Spin S<sub>0</sub> &amp; %BLOCK SPECIES_POT</span>
                <span class="badge badge-blue">${_esc(geo.formula)} · ${JG_STATE.atoms.length} atoms · ${geo.is2DSlab ? `2D (${geo.vacuumAng.toFixed(1)} Å vac)` : "3D Bulk"}</span>
              </div>

              <div class="mae-jg-struct-bar">
                <div class="mae-jg-struct-selects">
                  <select id="mae-jg-template-sel" class="castep-input mae-jg-sm-sel"
                    onchange="if(this.value) { MAE_JOBGEN.loadBuiltinTemplate(this.value); this.value=''; }">
                    <option value="">✨ Template...</option>
                    ${Object.values(BUILTIN_STRUCTURES).map(t => `<option value="${t.id}">${_esc(t.label)}</option>`).join("")}
                  </select>
                  ${libStructs.length ? `
                    <select class="castep-input mae-jg-sm-sel"
                      onchange="if(this.value!=='') { MAE_JOBGEN.importFromLibraryStruct(this.value); this.value=''; }">
                      <option value="">📚 Library (${libStructs.length})</option>
                      ${libOpts}
                    </select>
                  ` : ""}
                </div>
                <div class="mae-jg-struct-btns">
                  <button type="button" class="btn btn-outline btn-xs" onclick="MAE_JOBGEN.importFromActiveMaeCase()" title="Pull crystal from Active MAE Case">🧲 Active MAE</button>
                  <button type="button" class="btn btn-outline btn-xs" onclick="MAE_JOBGEN.importFromCastAn()" title="Pull crystal from CastAn">🔬 CastAn</button>
                  <label class="btn btn-outline btn-xs" style="cursor:pointer; margin:0;" title="Upload .cell, .cif, .xsd, .castep or POSCAR">
                    📂 Upload
                    <input type="file" id="mae-jg-struct-file" accept=".cell,.cif,.xsd,.castep,.vasp,.poscar,POSCAR" style="display:none;"
                      onchange="MAE_JOBGEN.handleStructureFileUpload(event)" />
                  </label>
                </div>
              </div>
              <div class="mae-jg-struct-meta">
                Source: <strong>${_esc(JG_STATE.structSourceLabel)}</strong> · a = ${geo.aLen.toFixed(3)} Å, b = ${geo.bLen.toFixed(3)} Å, c = ${geo.cLen.toFixed(3)} Å · A<sub>ab</sub> = ${geo.areaAb.toFixed(2)} Å²
              </div>

              <div class="mae-jg-table-wrap">
                <table class="data-table pd-data-table mae-jg-table">
                  <thead>
                    <tr>
                      <th style="width:72px;">Species</th>
                      <th style="width:72px;">Spin S<sub>0</sub> (μ<sub>B</sub>)</th>
                      <th style="width:62px;">Tag</th>
                      <th>Custom OTFG / <code>.recpot</code> <button type="button" class="mae-jg-link-btn" onclick="MAE_JOBGEN.resetPotOverrides()" title="Clear all custom overrides">↺ Reset</button></th>
                    </tr>
                  </thead>
                  <tbody>${speciesRowsHtml}</tbody>
                </table>
              </div>

              <details class="mae-jg-details">
                <summary>🔬 Per-Atom Fractional Coordinates &amp; Individual AFM Spin Signs (${JG_STATE.atoms.length} sites)</summary>
                <div class="mae-jg-table-wrap" style="max-height:170px; margin-top:6px;">
                  <table class="data-table pd-data-table mae-jg-table">
                    <thead><tr><th>#</th><th>El</th><th>f<sub>x</sub></th><th>f<sub>y</sub></th><th>f<sub>z</sub></th><th>S<sub>0</sub> (μ<sub>B</sub>)</th></tr></thead>
                    <tbody>${atomRowsHtml}</tbody>
                  </table>
                </div>
              </details>
          </div>

          <!-- RIGHT: .param & .cell Precision Controls -->
          <div class="card mae-jg-card">
              <div class="mae-jg-card-hd">
                <span>⚡ High-Precision CASTEP .param &amp; k-Grid Settings</span>
                <span class="mae-jg-muted">Target: μeV–meV MAE</span>
              </div>

              <div class="mae-jg-row-3">
                <div class="mae-jg-field">
                  <label class="castep-field-lbl" for="mae-jg-xc">XC Functional</label>
                  <select id="mae-jg-xc" class="castep-input" onchange="MAE_JOBGEN.updateField('xcFunctional', this.value)">
                    ${["PBE", "PBESOL", "LDA", "HSE06"].map(x => `<option value="${x}" ${JG_STATE.xcFunctional === x ? "selected" : ""}>${x}</option>`).join("")}
                  </select>
                </div>
                <div class="mae-jg-field">
                  <label class="castep-field-lbl mae-jg-lbl-split" for="mae-jg-cutoff">
                    <span>Cutoff (eV)</span><button type="button" class="mae-jg-link-btn" onclick="MAE_JOBGEN.applyAutoCutoff()" title="${_esc(recCut.reason)}">Auto ${recCut.ev}</button>
                  </label>
                  <input type="number" id="mae-jg-cutoff" class="castep-input mae-jg-mono" min="300" max="1600" step="50"
                    value="${JG_STATE.cutoffEv}" onchange="MAE_JOBGEN.updateField('cutoffEv', Math.max(300, Number(this.value) || 800))" />
                </div>
                <div class="mae-jg-field">
                  <label class="castep-field-lbl" for="mae-jg-maxscf">Max SCF Cycles</label>
                  <input type="number" id="mae-jg-maxscf" class="castep-input mae-jg-mono" min="40" max="1000" step="20"
                    value="${JG_STATE.maxScfCycles}" onchange="MAE_JOBGEN.updateField('maxScfCycles', parseInt(this.value, 10) || 200)" />
                </div>
              </div>

              <div class="mae-jg-row-2" style="margin-top:8px;">
                <div class="mae-jg-field">
                  <label class="castep-field-lbl">SCF Energy Tolerance (<code>elec_energy_tol</code>)</label>
                  <div class="mae-jg-seg-row">
                    ${[
                      ["1e-8", "1e-8"],
                      ["1e-9", "1e-9 (Std)"],
                      ["1e-10", "1e-10 (μeV)"]
                    ].map(([val, lbl]) => `
                      <button type="button" class="mae-jg-seg-btn ${JG_STATE.elecEnergyTol === val ? "active" : ""}"
                        onclick="MAE_JOBGEN.updateField('elecEnergyTol', '${val}')">${lbl}</button>
                    `).join("")}
                  </div>
                </div>
                <div class="mae-jg-field">
                  <label class="castep-field-lbl" title="0 = free spin relaxation; 10 = fix spin for first 10 SCF cycles to lock target axis then release; -1 = fully constrained">
                    Spin Fix (<code>spin_fix</code>)
                  </label>
                  <div class="mae-jg-seg-row">
                    ${[
                      [0, "0 Free"],
                      [10, "10 Init"],
                      [-1, "-1 Lock"]
                    ].map(([val, lbl]) => `
                      <button type="button" class="mae-jg-seg-btn ${Number(JG_STATE.spinFix) === val ? "active" : ""}"
                        onclick="MAE_JOBGEN.updateField('spinFix', ${val})">${lbl}</button>
                    `).join("")}
                    <input type="number" class="castep-input-sm mae-jg-num" style="width:44px !important;" value="${JG_STATE.spinFix}" min="-1" max="100"
                      onchange="MAE_JOBGEN.updateField('spinFix', parseInt(this.value, 10) || 0)" />
                  </div>
                </div>
              </div>

              <div class="mae-jg-row-3" style="margin-top:8px;">
                <div class="mae-jg-field">
                  <label class="castep-field-lbl" for="mae-jg-metals">metals_method</label>
                  <select id="mae-jg-metals" class="castep-input" ${JG_STATE.fixOccupancy ? "disabled" : ""} onchange="MAE_JOBGEN.updateField('metalsMethod', this.value)">
                    <option value="dm" ${JG_STATE.metalsMethod === "dm" ? "selected" : ""}>dm (Density Mix)</option>
                    <option value="edft" ${JG_STATE.metalsMethod === "edft" ? "selected" : ""}>edft (Ensemble)</option>
                  </select>
                </div>
                <div class="mae-jg-field">
                  <label class="castep-field-lbl">Smearing Scheme</label>
                  <select class="castep-input" ${JG_STATE.fixOccupancy ? "disabled" : ""} onchange="MAE_JOBGEN.updateField('smearingScheme', this.value)">
                    ${["gaussian", "fermi-dirac", "methfessel-paxton", "cold"].map(s => `<option value="${s}" ${JG_STATE.smearingScheme === s ? "selected" : ""}>${s}</option>`).join("")}
                  </select>
                </div>
                <div class="mae-jg-field">
                  <label class="castep-field-lbl">Smearing Width (eV)</label>
                  <input type="number" class="castep-input mae-jg-mono" min="0.005" max="0.2" step="0.01"
                    value="${JG_STATE.smearingWidth}" ${JG_STATE.fixOccupancy ? "disabled" : ""}
                    onchange="MAE_JOBGEN.updateField('smearingWidth', Math.max(0.005, Number(this.value) || 0.05))" />
                </div>
              </div>

              <div class="mae-jg-row-3" style="margin-top:8px;">
                <div class="mae-jg-field">
                  <label class="castep-field-lbl">grid_scale</label>
                  <select class="castep-input" onchange="MAE_JOBGEN.updateField('gridScale', Number(this.value))">
                    ${[1.75, 2.0, 2.5, 3.0].map(v => `<option value="${v}" ${Math.abs(JG_STATE.gridScale - v) < 0.01 ? "selected" : ""}>${v.toFixed(2).replace(/0$/, "")}</option>`).join("")}
                  </select>
                </div>
                <div class="mae-jg-field">
                  <label class="castep-field-lbl">fine_grid_scale</label>
                  <select class="castep-input" onchange="MAE_JOBGEN.updateField('fineGridScale', Number(this.value))">
                    ${[1.75, 2.0, 2.5, 3.0].map(v => `<option value="${v}" ${Math.abs(JG_STATE.fineGridScale - v) < 0.01 ? "selected" : ""}>${v.toFixed(2).replace(/0$/, "")}</option>`).join("")}
                  </select>
                </div>
                <div class="mae-jg-field">
                  <label class="castep-field-lbl">write_checkpoint</label>
                  <select class="castep-input" onchange="MAE_JOBGEN.updateField('writeCheckpoint', this.value)">
                    ${["none", "minimal", "all"].map(w => `<option value="${w}" ${JG_STATE.writeCheckpoint === w ? "selected" : ""}>${w}</option>`).join("")}
                  </select>
                </div>
              </div>

              <!-- k-Point Grid (Gamma-centered P1) -->
              <div class="mae-jg-row-2" style="margin-top:9px; padding-top:9px; border-top:1px dashed #e2e8f0;">
                <div class="mae-jg-field">
                  <label class="castep-field-lbl">k-Point Grid (<code>kpoint_mp_grid</code> · ${geo.is2DSlab ? "2D N_c=1" : "3D"})</label>
                  <div class="mae-jg-triple">
                    <input type="number" id="mae-jg-ka" class="castep-input mae-jg-mono" min="1" max="48" value="${JG_STATE.kGrid[0]}" onchange="MAE_JOBGEN.updateKGrid(0, this.value)" />
                    <input type="number" id="mae-jg-kb" class="castep-input mae-jg-mono" min="1" max="48" value="${JG_STATE.kGrid[1]}" onchange="MAE_JOBGEN.updateKGrid(1, this.value)" />
                    <input type="number" id="mae-jg-kc" class="castep-input mae-jg-mono" min="1" max="48" value="${JG_STATE.kGrid[2]}" onchange="MAE_JOBGEN.updateKGrid(2, this.value)" />
                  </div>
                </div>
                <div class="mae-jg-field">
                  <label class="castep-field-lbl">k-Offset (Gamma <code>0.0 0.0 0.0</code>)</label>
                  <div class="mae-jg-triple">
                    <input type="number" class="castep-input mae-jg-mono" step="0.5" min="-0.5" max="0.5" value="${JG_STATE.kOffset[0]}" onchange="MAE_JOBGEN.updateKOffset(0, this.value)" />
                    <input type="number" class="castep-input mae-jg-mono" step="0.5" min="-0.5" max="0.5" value="${JG_STATE.kOffset[1]}" onchange="MAE_JOBGEN.updateKOffset(1, this.value)" />
                    <input type="number" class="castep-input mae-jg-mono" step="0.5" min="-0.5" max="0.5" value="${JG_STATE.kOffset[2]}" onchange="MAE_JOBGEN.updateKOffset(2, this.value)" />
                  </div>
                </div>
              </div>

              <div class="mae-jg-chk-grid">
                <label class="castep-chk-lbl" title="Required for Magnetocrystalline Anisotropy Energy (Dirac + Vector Spin)">
                  <input type="checkbox" id="mae-jg-soc-chk" ${JG_STATE.spinOrbitCoupling ? "checked" : ""}
                    onchange="MAE_JOBGEN.updateField('spinOrbitCoupling', this.checked)" />
                  <code>spin_orbit_coupling</code>
                </label>
                <label class="castep-chk-lbl" title="Self-consistent dipole correction along z (auto-enabled for 2D slabs & E-fields)">
                  <input type="checkbox" id="mae-jg-dipole-chk" ${JG_STATE.dipoleCorrection ? "checked" : ""}
                    onchange="MAE_JOBGEN.updateField('dipoleCorrection', this.checked)" />
                  <code>dipole_correction : z</code>
                </label>
                <label class="castep-chk-lbl" title="Enable for wide-gap insulators (disables metallic smearing)">
                  <input type="checkbox" ${JG_STATE.fixOccupancy ? "checked" : ""}
                    onchange="MAE_JOBGEN.updateField('fixOccupancy', this.checked)" />
                  <code>fix_occupancy</code>
                </label>
                <label class="castep-chk-lbl" title="Needed for Mulliken vector spin & orbital post-analysis">
                  <input type="checkbox" ${JG_STATE.popnCalculate ? "checked" : ""}
                    onchange="MAE_JOBGEN.updateField('popnCalculate', this.checked)" />
                  <code>popn_calculate</code>
                </label>
                <label class="castep-chk-lbl" title="Needed for orbital-resolved Bruno SOC / PDOS analysis">
                  <input type="checkbox" ${JG_STATE.pdosWeights ? "checked" : ""}
                    onchange="MAE_JOBGEN.updateField('pdosWeights', this.checked)" />
                  <code>pdos_calculate_weights</code>
                </label>
                <label class="castep-chk-lbl" title="Default false for faster single-point MAE sweeps">
                  <input type="checkbox" ${JG_STATE.calculateStress ? "checked" : ""}
                    onchange="MAE_JOBGEN.updateField('calculateStress', this.checked)" />
                  <code>calculate_stress</code>
                </label>
              </div>

              <details class="mae-jg-details" style="margin-top:9px;">
                <summary>🎛️ Advanced Pulay Mixing &amp; HPC Launcher (${JG_STATE.mpiCores} cores · mix ${JG_STATE.mixChargeAmp}/${JG_STATE.mixSpinAmp})</summary>
                <div class="mae-jg-row-3" style="margin-top:8px;">
                  <div class="mae-jg-field">
                    <label class="castep-field-lbl">mix_charge_amp</label>
                    <input type="number" class="castep-input mae-jg-mono" min="0.05" max="1.0" step="0.05"
                      value="${JG_STATE.mixChargeAmp}" onchange="MAE_JOBGEN.updateField('mixChargeAmp', Number(this.value) || 0.5)" />
                  </div>
                  <div class="mae-jg-field">
                    <label class="castep-field-lbl">mix_spin_amp</label>
                    <input type="number" class="castep-input mae-jg-mono" min="0.1" max="4.0" step="0.2"
                      value="${JG_STATE.mixSpinAmp}" onchange="MAE_JOBGEN.updateField('mixSpinAmp', Number(this.value) || 2.0)" />
                  </div>
                  <div class="mae-jg-field">
                    <label class="castep-field-lbl">mix_history_length</label>
                    <input type="number" class="castep-input mae-jg-mono" min="5" max="50" step="5"
                      value="${JG_STATE.mixHistoryLength}" onchange="MAE_JOBGEN.updateField('mixHistoryLength', parseInt(this.value, 10) || 20)" />
                  </div>
                </div>
                <div class="mae-jg-row-3" style="margin-top:7px;">
                  <div class="mae-jg-field">
                    <label class="castep-field-lbl">MPI Cores (-np)</label>
                    <input type="number" class="castep-input mae-jg-mono" min="1" max="1024" value="${JG_STATE.mpiCores}"
                      onchange="MAE_JOBGEN.updateField('mpiCores', parseInt(this.value, 10) || 32, { previewOnly: true })" />
                  </div>
                  <div class="mae-jg-field">
                    <label class="castep-field-lbl">SLURM Partition</label>
                    <input type="text" class="castep-input mae-jg-mono" value="${_esc(JG_STATE.slurmPartition)}" ${JG_STATE.flavor !== "academic" ? "disabled" : ""}
                      oninput="MAE_JOBGEN.updateField('slurmPartition', this.value, { previewOnly: true })" />
                  </div>
                  <div class="mae-jg-field">
                    <label class="castep-field-lbl">SLURM Walltime</label>
                    <input type="text" class="castep-input mae-jg-mono" value="${_esc(JG_STATE.slurmTime)}" ${JG_STATE.flavor !== "academic" ? "disabled" : ""}
                      oninput="MAE_JOBGEN.updateField('slurmTime', this.value, { previewOnly: true })" />
                  </div>
                </div>
              </details>
          </div>
        </div>

        <!-- Full-Width Sweep Matrix Card (Angle Presets + Multi-Field + Doping) -->
        <div class="card mae-jg-card">
          <div class="mae-jg-card-hd">
            <span>🧭 Spin Orientation Sweep, Multi-Field (E<sub>z</sub>) &amp; Doping Batch Matrix</span>
            <span class="badge badge-amber">${angles.length} angle${angles.length === 1 ? "" : "s"} × ${conds.length} cond = ${nSocJobs} SOC job${nSocJobs === 1 ? "" : "s"}</span>
          </div>

          <div class="mae-jg-preset-pills" role="group" aria-label="Angle Sweep Presets">
            ${[
              ["2axis", "2-Axis ([001], [100])"],
              ["3axis", "3-Axis ([001], [100], [010])"],
              ["polar", "Polar θ (0°–180°)"],
              ["azimuthal", "Azimuthal φ (0°–360°)"],
              ["polar_azim", "Polar + Azimuthal"],
              ["grid2d", "Full 2D (θ, φ) Grid"]
            ].map(([k, lbl]) => `
              <button type="button" class="mae-jg-pill-btn ${JG_STATE.anglePreset === k ? "active" : ""}"
                data-angle-preset="${k}" onclick="MAE_JOBGEN.updateField('anglePreset', '${k}')">${lbl}</button>
            `).join("")}
          </div>

          <div class="mae-jg-sweep-grid">
            <div class="mae-jg-sweep-sub">
              ${(JG_STATE.anglePreset === "polar" || JG_STATE.anglePreset === "polar_azim") ? `
                <div class="mae-jg-row-2">
                  <div class="mae-jg-field">
                    <label class="castep-field-lbl">Polar Step Δθ (°)</label>
                    <select class="castep-input" onchange="MAE_JOBGEN.updateField('polarStep', Number(this.value))">
                      ${[10, 15, 30, 45, 90].map(s => `<option value="${s}" ${JG_STATE.polarStep === s ? "selected" : ""}>${s}° (${Math.round(180 / s) + 1} pts: 0°→180°)</option>`).join("")}
                    </select>
                  </div>
                  <div class="mae-jg-field">
                    <label class="castep-field-lbl">Polar Plane (Fixed φ)</label>
                    <select class="castep-input" onchange="MAE_JOBGEN.updateField('polarFixedPhi', Number(this.value))">
                      <option value="0" ${JG_STATE.polarFixedPhi === 0 ? "selected" : ""}>φ = 0° (x–z plane)</option>
                      <option value="90" ${JG_STATE.polarFixedPhi === 90 ? "selected" : ""}>φ = 90° (y–z plane)</option>
                      <option value="30" ${JG_STATE.polarFixedPhi === 30 ? "selected" : ""}>φ = 30°</option>
                      <option value="45" ${JG_STATE.polarFixedPhi === 45 ? "selected" : ""}>φ = 45°</option>
                    </select>
                  </div>
                </div>
              ` : ""}
              ${(JG_STATE.anglePreset === "azimuthal" || JG_STATE.anglePreset === "polar_azim") ? `
                <div class="mae-jg-row-2" style="${JG_STATE.anglePreset === "polar_azim" ? "margin-top:6px;" : ""}">
                  <div class="mae-jg-field">
                    <label class="castep-field-lbl">Azimuthal Step Δφ (° at θ = 90°)</label>
                    <select class="castep-input" onchange="MAE_JOBGEN.updateField('azimStep', Number(this.value))">
                      ${[15, 30, 45, 60].map(s => `<option value="${s}" ${JG_STATE.azimStep === s ? "selected" : ""}>${s}° (${Math.round(360 / s)} pts around x–y)</option>`).join("")}
                    </select>
                  </div>
                  <div class="mae-jg-field" style="justify-content:flex-end;">
                    <label class="castep-chk-lbl" style="margin-bottom:6px;">
                      <input type="checkbox" ${JG_STATE.azimInclude360 ? "checked" : ""}
                        onchange="MAE_JOBGEN.updateField('azimInclude360', this.checked)" />
                      Include closing φ = 360° point
                    </label>
                  </div>
                </div>
              ` : ""}
              ${JG_STATE.anglePreset === "grid2d" ? `
                <div class="mae-jg-row-2">
                  <div class="mae-jg-field">
                    <label class="castep-field-lbl">2D Grid Δθ (°)</label>
                    <select class="castep-input" onchange="MAE_JOBGEN.updateField('gridThetaStep', Number(this.value))">
                      ${[15, 30, 45, 60].map(s => `<option value="${s}" ${JG_STATE.gridThetaStep === s ? "selected" : ""}>${s}°</option>`).join("")}
                    </select>
                  </div>
                  <div class="mae-jg-field">
                    <label class="castep-field-lbl">2D Grid Δφ (°)</label>
                    <select class="castep-input" onchange="MAE_JOBGEN.updateField('gridPhiStep', Number(this.value))">
                      ${[15, 30, 45, 60].map(s => `<option value="${s}" ${JG_STATE.gridPhiStep === s ? "selected" : ""}>${s}°</option>`).join("")}
                    </select>
                  </div>
                </div>
              ` : ""}
              ${(JG_STATE.anglePreset === "2axis" || JG_STATE.anglePreset === "3axis") ? `
                <div class="mae-jg-struct-meta" style="margin:0;">
                  Selected axes: ${angles.map(a => `<code>${_esc(a.label)}</code>`).join(" · ")}
                </div>
              ` : ""}
            </div>

            <div class="mae-jg-row-4">
              <div class="mae-jg-field">
                <label class="castep-field-lbl mae-jg-lbl-split" for="mae-jg-efields">
                  <span>E<sub>z</sub> (V/Å)</span>
                  <span class="mae-jg-quick-links" style="margin:0;">
                    <button type="button" class="mae-jg-link-btn" onclick="MAE_JOBGEN.updateField('efieldListStr', '0.0')">0</button>
                    <button type="button" class="mae-jg-link-btn" onclick="MAE_JOBGEN.updateField('efieldListStr', '-0.5, 0.0, +0.5')">±0.5</button>
                    <button type="button" class="mae-jg-link-btn" onclick="MAE_JOBGEN.updateField('efieldListStr', '-1.0, 0.0, +1.0')">±1</button>
                  </span>
                </label>
                <input type="text" id="mae-jg-efields" class="castep-input mae-jg-mono"
                  value="${_esc(JG_STATE.efieldListStr)}" placeholder="-1.0, 0.0, +1.0"
                  onchange="MAE_JOBGEN.updateField('efieldListStr', this.value)" />
              </div>
              <div class="mae-jg-field">
                <label class="castep-field-lbl" for="mae-jg-efunit">E-Field Unit</label>
                <select id="mae-jg-efunit" class="castep-input" onchange="MAE_JOBGEN.updateField('efieldUnit', this.value)">
                  <option value="eV/ang/e" ${JG_STATE.efieldUnit === "eV/ang/e" ? "selected" : ""}>eV/ang/e</option>
                  <option value="V/ang" ${JG_STATE.efieldUnit === "V/ang" ? "selected" : ""}>V/ang</option>
                </select>
              </div>
              <div class="mae-jg-field">
                <label class="castep-field-lbl" for="mae-jg-doping-mode">Doping Mode</label>
                <select id="mae-jg-doping-mode" class="castep-input" onchange="MAE_JOBGEN.updateField('dopingMode', this.value)">
                  <option value="e_fu" ${JG_STATE.dopingMode === "e_fu" ? "selected" : ""}>e / f.u. (Z=${JG_STATE.zFu})</option>
                  <option value="n2d" ${JG_STATE.dopingMode === "n2d" ? "selected" : ""}>10¹³ cm⁻² (2D)</option>
                </select>
              </div>
              <div class="mae-jg-field">
                <label class="castep-field-lbl mae-jg-lbl-split" for="mae-jg-dopings">
                  <span>Doping (+h / −e)</span>
                  <span class="mae-jg-quick-links" style="margin:0;">
                    <button type="button" class="mae-jg-link-btn" onclick="MAE_JOBGEN.updateField('dopingListStr', '0.0')">0</button>
                    <button type="button" class="mae-jg-link-btn" onclick="MAE_JOBGEN.updateField('dopingListStr', '-0.2, 0.0, +0.2')">±0.2</button>
                  </span>
                </label>
                <input type="text" id="mae-jg-dopings" class="castep-input mae-jg-mono"
                  value="${_esc(JG_STATE.dopingListStr)}" placeholder="0.0"
                  onchange="MAE_JOBGEN.updateField('dopingListStr', this.value)" />
              </div>
            </div>
          </div>
        </div>

        <!-- Live Tabbed Code Preview (.cell | .param | run.sh | Stage 1 | Tree & README) -->
        <div class="card mae-jg-preview-card">
          <div class="mae-jg-preview-bar">
            <div class="mae-jg-preview-tabs" role="tablist">
              <button type="button" class="mae-jg-ptab ${JG_STATE.previewTab === "cell" ? "active" : ""}" data-pv="cell" onclick="MAE_JOBGEN.setPreviewTab('cell')">📄 ${_esc(_sanitizeSeed(JG_STATE.seedName))}.cell</button>
              <button type="button" class="mae-jg-ptab ${JG_STATE.previewTab === "param" ? "active" : ""}" data-pv="param" onclick="MAE_JOBGEN.setPreviewTab('param')">⚙️ ${_esc(_sanitizeSeed(JG_STATE.seedName))}.param</button>
              <button type="button" class="mae-jg-ptab ${JG_STATE.previewTab === "script" ? "active" : ""}" data-pv="script" onclick="MAE_JOBGEN.setPreviewTab('script')">🖥️ ${JG_STATE.flavor === "academic" ? "submit_mae_slurm.sh" : "run_mae_ms.sh"}</button>
              ${JG_STATE.twoStage ? `
                <button type="button" class="mae-jg-ptab ${JG_STATE.previewTab === "stage1_cell" ? "active" : ""}" data-pv="stage1_cell" onclick="MAE_JOBGEN.setPreviewTab('stage1_cell')">1️⃣ Stage1 .cell</button>
                <button type="button" class="mae-jg-ptab ${JG_STATE.previewTab === "stage1_param" ? "active" : ""}" data-pv="stage1_param" onclick="MAE_JOBGEN.setPreviewTab('stage1_param')">1️⃣ Stage1 .param</button>
              ` : ""}
              <button type="button" class="mae-jg-ptab ${JG_STATE.previewTab === "tree" ? "active" : ""}" data-pv="tree" onclick="MAE_JOBGEN.setPreviewTab('tree')">🗂️ Pack Tree &amp; README</button>
            </div>
            <div class="mae-jg-preview-ctrls">
              <select id="mae-jg-pv-cond" class="castep-input mae-jg-sm-sel" title="Inspect generated files for condition"
                onchange="MAE_JOBGEN.updateField('previewCondIdx', parseInt(this.value, 10) || 0, { previewOnly: true })">
                ${conds.map((c, i) => `<option value="${i}" ${i === JG_STATE.previewCondIdx ? "selected" : ""}>${_esc(c.folder)}</option>`).join("")}
              </select>
              <select id="mae-jg-pv-angle" class="castep-input mae-jg-sm-sel" title="Inspect generated .cell/.param for spin orientation (θ, φ)"
                onchange="MAE_JOBGEN.updateField('previewAngleIdx', parseInt(this.value, 10) || 0, { previewOnly: true })">
                ${angles.map((a, i) => `<option value="${i}" ${i === JG_STATE.previewAngleIdx ? "selected" : ""}>${_esc(a.folder)} (${_esc(a.label)})</option>`).join("")}
              </select>
              <button type="button" class="btn btn-outline btn-xs" onclick="MAE_JOBGEN.copyActivePreview()">📋 Copy</button>
              <button type="button" class="btn btn-outline btn-xs" onclick="MAE_JOBGEN.downloadActivePreview()">💾 Save File</button>
            </div>
          </div>
          <div class="mae-jg-preview-subbar">
            <span>Path: <code id="mae-jg-preview-sub">${_esc(pv.subtitle)}</code></span>
            <span class="mae-jg-muted">Zero SYMMETRY reduction · Exact rotated SPIN=(S<sub>x</sub> S<sub>y</sub> S<sub>z</sub>)</span>
          </div>
          <pre id="mae-jg-preview-code" class="mae-jg-code-box">${_esc(pv.text)}</pre>
        </div>
      </div>
    `;
  }

  // Expose clean public API
  global.MAE_JOBGEN = {
    STATE: JG_STATE,
    BUILTIN_STRUCTURES,
    render: renderJobGen,
    setFlavor,
    setPpFamily,
    quickSwitchToNcp,
    updateField,
    updateSpeciesSpin,
    updateAtomSpin,
    updateSpeciesPotOverride,
    resetPotOverrides,
    applyAutoCutoff,
    updateKGrid,
    updateKOffset,
    setPreviewTab,
    loadBuiltinTemplate,
    importFromActiveMaeCase,
    importFromCastAn,
    importFromLibraryStruct,
    handleStructureFileUpload,
    copyActivePreview,
    downloadActivePreview,
    exportZipPack,
    buildJobZipBundle,
    generateCellText,
    generateParamText,
    generateRunScriptText,
    generateReadmeText,
    buildAngleList,
    buildConditionList,
    computeStructureGeometry,
    computeRecommendedCutoff,
    computeRotatedSpinVector,
    evaluatePhysicsLinter
  };
})(window);
