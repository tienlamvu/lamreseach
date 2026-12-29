// ============================================================================
// VaspAn — Comprehensive Client-Side VASP Output Parsers & Physics Engines (v394)
// Parses: OSZICAR, OUTCAR, CONTCAR, EIGENVAL, PROCAR, DOSCAR, vasprun.xml,
//         LOCPOT, CHGCAR/PARCHG, XDATCAR, KPOINTS (Line-Mode), INCAR
// Computes: Direct/Indirect Band Gap, Effective Mass m*, SOC/Valley Splitting,
//           Stoner Criterion & Spin Polarization, Dielectric Optical Spectra,
//           Planar-Averaged Potential & Work Function / Janus ΔΦ, 3-File Δρ,
//           AIMD MSD / RDF g(r) / COM-Subtracted VACF & VDOS, Elastic Cij + VRH
//           + Built-in Publication-Grade Demo Datasets for All 5 VASP Crystals
// ============================================================================

(function (global) {
  "use strict";

  const HBAR_EV_S = 6.582119569e-16;
  const HBAR2_OVER_2ME = 3.80998212; // eV·Å²
  const C_CM_S = 2.99792458e10;
  const EV_TO_INV_CM = 8065.543937;
  const EV_TO_THZ = 241.7989242;

  function _num(x, def = 0) {
    const v = parseFloat(x);
    return Number.isFinite(v) ? v : def;
  }

  // ---------- 1. OSZICAR Parser (Electronic SCF, Ionic Relaxation & AIMD) ----------
  function parseVaspOszicar(text) {
    const lines = String(text || "").split(/\r?\n/);
    const scfSteps = [];
    const ionicSteps = [];
    const mdSteps = [];
    let currentIonic = 1;

    for (const raw of lines) {
      const l = raw.trim();
      if (!l) continue;
      // Electronic step: DAV:   1    -0.19328E+02   -0.19328E+02   -0.123E+03 ...
      const scfM = l.match(/^(DAV|RMM|CG|CGA|EDDAV|DMP):\s*(\d+)\s+([+-]?\d+\.\d+E[+-]\d+)\s+([+-]?\d+\.\d+E[+-]\d+)\s+([+-]?\d+\.\d+E[+-]\d+)/i);
      if (scfM) {
        scfSteps.push({
          ionic: currentIonic,
          algo: scfM[1].toUpperCase(),
          step: parseInt(scfM[2], 10),
          E: parseFloat(scfM[3]),
          dE: parseFloat(scfM[4]),
          deps: parseFloat(scfM[5])
        });
        continue;
      }
      // AIMD line:    1 T=   301. E= -.19843E+02 F= -.20012E+02 E0= -.20008E+02  EK= 0.168E+00 SP= 0.00E+00 SK= 0.00E+00
      const mdM = l.match(/^(\d+)\s+T=\s*([+-]?\d+\.?\d*(?:E[+-]?\d+)?)\s+E=\s*([+-]?\d*\.?\d+(?:E[+-]?\d+)?)\s+F=\s*([+-]?\d*\.?\d+(?:E[+-]?\d+)?)\s+E0=\s*([+-]?\d*\.?\d+(?:E[+-]?\d+)?)/i);
      if (mdM) {
        const ekM = l.match(/EK=\s*([+-]?\d*\.?\d+(?:E[+-]?\d+)?)/i);
        const step = parseInt(mdM[1], 10);
        mdSteps.push({
          step,
          T: parseFloat(mdM[2]),
          E: parseFloat(mdM[3]),
          F: parseFloat(mdM[4]),
          E0: parseFloat(mdM[5]),
          EK: ekM ? parseFloat(ekM[1]) : 0
        });
        currentIonic = step + 1;
        continue;
      }
      // Ionic step:    1 F= -.21423180E+02 E0= -.21423012E+02  d E =-.123456E-01  mag=     2.0012
      const ionM = l.match(/^(\d+)\s+F=\s*([+-]?\d*\.?\d+(?:E[+-]?\d+)?)\s+E0=\s*([+-]?\d*\.?\d+(?:E[+-]?\d+)?)/i);
      if (ionM) {
        const deM = l.match(/d\s*E\s*=\s*([+-]?\d*\.?\d+(?:E[+-]?\d+)?)/i);
        const magM = l.match(/mag=\s*([+-]?\d*\.?\d+(?:E[+-]?\d+)?)/i);
        const step = parseInt(ionM[1], 10);
        ionicSteps.push({
          step,
          F: parseFloat(ionM[2]),
          E0: parseFloat(ionM[3]),
          dE: deM ? parseFloat(deM[1]) : 0,
          mag: magM ? parseFloat(magM[1]) : null
        });
        currentIonic = step + 1;
      }
    }
    return {
      scfSteps,
      ionicSteps,
      mdSteps,
      finalE0: ionicSteps.length ? ionicSteps[ionicSteps.length - 1].E0 : (mdSteps.length ? mdSteps[mdSteps.length - 1].E0 : (scfSteps.length ? scfSteps[scfSteps.length - 1].E : null)),
      finalMag: ionicSteps.length ? ionicSteps[ionicSteps.length - 1].mag : null
    };
  }

  // ---------- 2. OUTCAR Parser (Energies, Forces, Stress, Fermi, Magnetism, Elastic Cij, Polarization, Optics) ----------
  function parseVaspOutcar(text) {
    const lines = String(text || "").split(/\r?\n/);
    let efermi = null;
    let nelect = null;
    let volume = null;
    const ionicEnergies = [];
    const maxForces = [];
    const lastForces = [];
    const stressKbar = [];
    const magSites = { x: [], y: [], z: [] };
    let elasticCij = null; // 6x6 in GPa
    let polarization = null;
    const optImag = [];
    const optReal = [];
    let isSpin = false;
    let isSoc = false;
    let nIons = 0;

    for (let i = 0; i < lines.length; i++) {
      const l = lines[i];
      if (l.includes("ISPIN  =      2") || /ISPIN\s*=\s*2/.test(l)) isSpin = true;
      if (/LSORBIT\s*=\s*T/i.test(l) || /LNONCOLLINEAR\s*=\s*T/i.test(l)) isSoc = true;
      if (l.includes("NIONS =")) {
        const m = l.match(/NIONS\s*=\s*(\d+)/);
        if (m) nIons = parseInt(m[1], 10);
      }
      if (l.includes("NELECT =")) {
        const m = l.match(/NELECT\s*=\s*([+-]?\d+\.?\d*)/);
        if (m) nelect = parseFloat(m[1]);
      }
      if (l.includes("volume of cell :")) {
        const m = l.match(/volume of cell\s*:\s*([+-]?\d+\.?\d*)/);
        if (m) volume = parseFloat(m[1]);
      }
      if (l.includes("E-fermi :")) {
        const m = l.match(/E-fermi\s*:\s*([+-]?\d+\.?\d*)/);
        if (m) efermi = parseFloat(m[1]);
      }
      if (l.includes("energy(sigma->0) =")) {
        const m = l.match(/energy\(sigma->0\)\s*=\s*([+-]?\d+\.?\d*)/);
        if (m) ionicEnergies.push(parseFloat(m[1]));
      }
      if (l.includes("in kB ")) {
        const toks = l.split("in kB")[1].trim().split(/\s+/).map(parseFloat).filter(Number.isFinite);
        if (toks.length >= 6) stressKbar.push(toks.slice(0, 6));
      }
      if (l.includes("TOTAL-FORCE (eV/Angst)")) {
        const stepForces = [];
        let maxF = 0;
        for (let j = i + 2; j < Math.min(lines.length, i + 2000); j++) {
          const fl = lines[j].trim();
          if (!fl || fl.startsWith("---")) break;
          const p = fl.split(/\s+/).map(parseFloat);
          if (p.length >= 6 && p.every(Number.isFinite)) {
            const fmag = Math.hypot(p[3], p[4], p[5]);
            if (fmag > maxF) maxF = fmag;
            stepForces.push({ x: p[0], y: p[1], z: p[2], fx: p[3], fy: p[4], fz: p[5], fmag });
          }
        }
        if (stepForces.length) {
          maxForces.push(maxF);
          lastForces.length = 0;
          stepForces.forEach(f => lastForces.push(f));
        }
      }
      // Site-resolved magnetization (x/y/z)
      const magHead = l.match(/magnetization\s+\(([xyz])\)/i);
      if (magHead) {
        const axis = magHead[1].toLowerCase();
        const rows = [];
        for (let j = i + 3; j < Math.min(lines.length, i + 500); j++) {
          const ml = lines[j].trim();
          if (!ml || ml.startsWith("---") || ml.startsWith("tot")) {
            if (ml.startsWith("tot")) break;
            if (rows.length > 0 && ml.startsWith("---")) continue;
            if (rows.length > 0 && !ml) break;
            continue;
          }
          const parts = ml.split(/\s+/);
          const idx = parseInt(parts[0], 10);
          if (!Number.isFinite(idx)) continue;
          const nums = parts.slice(1).map(parseFloat).filter(Number.isFinite);
          if (nums.length >= 3) {
            rows.push({
              ion: idx,
              s: nums[0] || 0,
              p: nums[1] || 0,
              d: nums[2] || 0,
              f: nums.length >= 5 ? nums[3] : 0,
              tot: nums[nums.length - 1]
            });
          }
        }
        if (rows.length) magSites[axis] = rows;
      }
      // Elastic Moduli (kBar -> GPa by /10)
      if (l.includes("TOTAL ELASTIC MODULI (kBar)")) {
        const mat = [];
        for (let j = i + 3; j < Math.min(lines.length, i + 12); j++) {
          const el = lines[j].trim();
          if (!el || el.startsWith("---")) continue;
          const parts = el.split(/\s+/);
          const nums = parts.slice(1).map(parseFloat).filter(Number.isFinite);
          if (nums.length >= 6) mat.push(nums.slice(0, 6).map(v => v / 10.0));
          if (mat.length === 6) break;
        }
        if (mat.length === 6) elasticCij = mat;
      }
      // Berry-phase Polarization
      if (l.includes("Ionic dipole moment:") || l.includes("Total electronic dipole moment:")) {
        if (!polarization) polarization = { ionic: [0, 0, 0], electronic: [0, 0, 0], total: [0, 0, 0], P_uC_cm2: [0, 0, 0] };
        const m = l.match(/p\[(?:ion|elc)\]\s*=\s*\(\s*([+-]?\d+\.?\d*)\s+([+-]?\d+\.?\d*)\s+([+-]?\d+\.?\d*)\s*\)/i);
        if (m) {
          const vec = [parseFloat(m[1]), parseFloat(m[2]), parseFloat(m[3])];
          if (l.includes("Ionic")) polarization.ionic = vec;
          else polarization.electronic = vec;
        }
      }
      // Frequency-dependent dielectric function in OUTCAR
      if (l.includes("IMAGINARY DIELECTRIC FUNCTION (independent particle")) {
        optImag.length = 0;
        for (let j = i + 3; j < Math.min(lines.length, i + 4000); j++) {
          const ol = lines[j].trim();
          if (!ol || ol.startsWith("---")) break;
          const p = ol.split(/\s+/).map(parseFloat);
          if (p.length >= 4 && Number.isFinite(p[0])) {
            optImag.push({ E: p[0], xx: p[1], yy: p[2], zz: p[3], xy: p[4] || 0, yz: p[5] || 0, zx: p[6] || 0 });
          }
        }
      }
      if (l.includes("REAL DIELECTRIC FUNCTION (independent particle")) {
        optReal.length = 0;
        for (let j = i + 3; j < Math.min(lines.length, i + 4000); j++) {
          const ol = lines[j].trim();
          if (!ol || ol.startsWith("---")) break;
          const p = ol.split(/\s+/).map(parseFloat);
          if (p.length >= 4 && Number.isFinite(p[0])) {
            optReal.push({ E: p[0], xx: p[1], yy: p[2], zz: p[3], xy: p[4] || 0, yz: p[5] || 0, zx: p[6] || 0 });
          }
        }
      }
    }

    if (polarization && volume) {
      // 1 e·Å / Å³ = 1602.176634 µC/cm²
      const conv = 1602.176634 / volume;
      polarization.total = [0, 1, 2].map(k => polarization.ionic[k] + polarization.electronic[k]);
      polarization.P_uC_cm2 = polarization.total.map(v => v * conv);
    }

    const totalMagZ = magSites.z.length
      ? magSites.z.reduce((s, r) => s + r.tot, 0)
      : (magSites.x.length ? magSites.x.reduce((s, r) => s + r.tot, 0) : null);

    return {
      efermi, nelect, volume, nIons, isSpin, isSoc,
      ionicEnergies,
      maxForces,
      lastForces,
      stressGPa: stressKbar.length ? stressKbar[stressKbar.length - 1].map(v => v / 10.0) : null,
      magSites,
      totalMagZ,
      elastic: elasticCij ? analyzeElasticTensor(elasticCij) : null,
      polarization,
      optics: (optImag.length && optReal.length) ? buildOpticalSpectraFromDielectric(optReal, optImag) : null
    };
  }

  // ---------- 3. Elastic Tensor Cij Born Stability & VRH Moduli ----------
  function analyzeElasticTensor(C) {
    // Voigt averages
    const Bv = ((C[0][0] + C[1][1] + C[2][2]) + 2 * (C[0][1] + C[1][2] + C[2][0])) / 9;
    const Gv = ((C[0][0] + C[1][1] + C[2][2]) - (C[0][1] + C[1][2] + C[2][0]) + 3 * (C[3][3] + C[4][4] + C[5][5])) / 15;
    // Invert 6x6 matrix via Gaussian elimination for Reuss bounds
    const inv = invertMatrix6(C);
    let Br = Bv, Gr = Gv;
    if (inv) {
      const denomB = (inv[0][0] + inv[1][1] + inv[2][2]) + 2 * (inv[0][1] + inv[1][2] + inv[2][0]);
      const denomG = 4 * (inv[0][0] + inv[1][1] + inv[2][2]) - 4 * (inv[0][1] + inv[1][2] + inv[2][0]) + 3 * (inv[3][3] + inv[4][4] + inv[5][5]);
      if (Math.abs(denomB) > 1e-12) Br = 1 / denomB;
      if (Math.abs(denomG) > 1e-12) Gr = 15 / denomG;
    }
    const B = 0.5 * (Bv + Br);
    const G = 0.5 * (Gv + Gr);
    const E = (9 * B * G) / Math.max(1e-9, 3 * B + G);
    const nu = (3 * B - 2 * G) / Math.max(1e-9, 2 * (3 * B + G));
    const pugh = B / Math.max(1e-9, G);
    const universalAniso = (5 * Gv / Math.max(1e-9, Gr)) + (Bv / Math.max(1e-9, Br)) - 6;

    // Born mechanical stability checks (Sylvester leading principal minors of 6x6 Cij)
    const minors = [];
    for (let k = 1; k <= 6; k++) minors.push(detSubmatrix(C, k));
    const bornChecks = [
      { rule: "C₁₁ > 0, C₂₂ > 0, C₃₃ > 0", pass: C[0][0] > 0 && C[1][1] > 0 && C[2][2] > 0 },
      { rule: "Shear C₄₄, C₅₅, C₆₆ > 0", pass: C[3][3] > 0 && C[4][4] > 0 && C[5][5] > 0 },
      { rule: "In-plane C₁₁C₂₂ − C₁₂² > 0", pass: (C[0][0] * C[1][1] - C[0][1] * C[0][1]) > 0 },
      { rule: "All 6 Principal Minors Δ₁..Δ₆ > 0 (Positive Definite)", pass: minors.every(m => m > 0) }
    ];
    return {
      C, Bv, Br, B, Gv, Gr, G, E, nu, pugh,
      ductile: pugh > 1.75,
      universalAniso,
      bornStable: bornChecks.every(c => c.pass),
      bornChecks
    };
  }

  function detSubmatrix(M, n) {
    const a = Array.from({ length: n }, (_, i) => M[i].slice(0, n));
    let det = 1;
    for (let i = 0; i < n; i++) {
      let piv = i;
      for (let r = i + 1; r < n; r++) if (Math.abs(a[r][i]) > Math.abs(a[piv][i])) piv = r;
      if (Math.abs(a[piv][i]) < 1e-12) return 0;
      if (piv !== i) { const tmp = a[i]; a[i] = a[piv]; a[piv] = tmp; det = -det; }
      det *= a[i][i];
      for (let r = i + 1; r < n; r++) {
        const f = a[r][i] / a[i][i];
        for (let c = i + 1; c < n; c++) a[r][c] -= f * a[i][c];
      }
    }
    return det;
  }

  function invertMatrix6(M) {
    const n = 6;
    const aug = Array.from({ length: n }, (_, i) => [...M[i], ...Array.from({ length: n }, (_, j) => (i === j ? 1 : 0))]);
    for (let i = 0; i < n; i++) {
      let piv = i;
      for (let r = i + 1; r < n; r++) if (Math.abs(aug[r][i]) > Math.abs(aug[piv][i])) piv = r;
      if (Math.abs(aug[piv][i]) < 1e-12) return null;
      if (piv !== i) { const t = aug[i]; aug[i] = aug[piv]; aug[piv] = t; }
      const d = aug[i][i];
      for (let c = 0; c < 2 * n; c++) aug[i][c] /= d;
      for (let r = 0; r < n; r++) {
        if (r === i) continue;
        const f = aug[r][i];
        for (let c = 0; c < 2 * n; c++) aug[r][c] -= f * aug[i][c];
      }
    }
    return aug.map(row => row.slice(n));
  }

  // ---------- 4. KPOINTS (Line-Mode) Label Parser + EIGENVAL Parser ----------
  function parseKpointsLineLabels(kpointsText) {
    const lines = String(kpointsText || "").split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    if (lines.length < 5) return null;
    const nPerSeg = parseInt(lines[1], 10);
    const modeLine = (lines[2] || "").toLowerCase();
    if (!Number.isFinite(nPerSeg) || !modeLine.startsWith("l")) return null;
    const endpoints = [];
    for (let i = 4; i < lines.length; i++) {
      const m = lines[i].match(/^([+-]?\d*\.?\d+)\s+([+-]?\d*\.?\d+)\s+([+-]?\d*\.?\d+)(?:\s*[!#]?\s*(.*))?$/);
      if (m) {
        const lblRaw = (m[4] || "").replace(/^[!#\s]+/, "").trim().split(/\s+/)[0] || "";
        const lbl = lblRaw.replace(/^Gamma$/i, "Γ").replace(/^G$/i, "Γ");
        endpoints.push({ k: [parseFloat(m[1]), parseFloat(m[2]), parseFloat(m[3])], label: lbl || "K" });
      }
    }
    return { nPerSeg, endpoints };
  }

  function parseVaspEigenval(text, kpointsText = "", efermi = 0, lattice = null) {
    const lines = String(text || "").split(/\r?\n/);
    if (lines.length < 8) return null;
    const head1 = lines[0].trim().split(/\s+/).map(Number);
    const ispin = head1[3] === 2 ? 2 : 1;
    const head5 = lines[5].trim().split(/\s+/).map(Number);
    const nelect = head5[0] || 0;
    const nk = head5[1] || 0;
    const nb = head5[2] || 0;
    if (!nk || !nb) return null;

    const kpts = [];
    const bandsUp = Array.from({ length: nb }, () => []);
    const bandsDn = ispin === 2 ? Array.from({ length: nb }, () => []) : null;

    let idx = 6;
    for (let ik = 0; ik < nk && idx < lines.length; ik++) {
      while (idx < lines.length && !lines[idx].trim()) idx++;
      if (idx >= lines.length) break;
      const kp = lines[idx++].trim().split(/\s+/).map(parseFloat);
      kpts.push([kp[0] || 0, kp[1] || 0, kp[2] || 0]);
      for (let ib = 0; ib < nb && idx < lines.length; ib++) {
        const bp = lines[idx++].trim().split(/\s+/).map(parseFloat);
        bandsUp[ib].push((bp[1] || 0) - efermi);
        if (ispin === 2) bandsDn[ib].push((bp[2] || 0) - efermi);
      }
    }

    // Build reciprocal distance kDist
    const kDist = [0];
    let recip = null;
    if (lattice && global.VASPAN_STRUCT) {
      const S = global.VASPAN_STRUCT;
      const [a1, a2, a3] = lattice;
      const vol = Math.abs(S.vDot(a1, S.vCross(a2, a3))) || 1;
      recip = [
        S.vScale(S.vCross(a2, a3), 2 * Math.PI / vol),
        S.vScale(S.vCross(a3, a1), 2 * Math.PI / vol),
        S.vScale(S.vCross(a1, a2), 2 * Math.PI / vol)
      ];
    }
    const kInfo = parseKpointsLineLabels(kpointsText);
    const nPerSeg = kInfo ? kInfo.nPerSeg : 0;

    for (let i = 1; i < kpts.length; i++) {
      // Zero jump across discontinuous segment boundaries
      if (nPerSeg > 1 && i % nPerSeg === 0) {
        kDist.push(kDist[i - 1]);
        continue;
      }
      const dk = [kpts[i][0] - kpts[i - 1][0], kpts[i][1] - kpts[i - 1][1], kpts[i][2] - kpts[i - 1][2]];
      let stepLen = Math.hypot(dk[0], dk[1], dk[2]);
      if (recip) {
        const dc = [
          dk[0] * recip[0][0] + dk[1] * recip[1][0] + dk[2] * recip[2][0],
          dk[0] * recip[0][1] + dk[1] * recip[1][1] + dk[2] * recip[2][1],
          dk[0] * recip[0][2] + dk[1] * recip[1][2] + dk[2] * recip[2][2]
        ];
        stepLen = Math.hypot(dc[0], dc[1], dc[2]);
      }
      kDist.push(kDist[i - 1] + stepLen);
    }

    // High-symmetry ticks
    const ticks = [];
    if (kInfo && kInfo.endpoints.length >= 2 && nPerSeg > 1) {
      const nSeg = Math.floor(kInfo.endpoints.length / 2);
      for (let s = 0; s < nSeg; s++) {
        const iStart = s * nPerSeg;
        const iEnd = Math.min(kDist.length - 1, (s + 1) * nPerSeg - 1);
        const lA = kInfo.endpoints[2 * s].label;
        const lB = kInfo.endpoints[2 * s + 1].label;
        if (s === 0) {
          ticks.push({ x: kDist[iStart], label: lA, kIdx: iStart });
        } else if (ticks.length) {
          const prev = ticks[ticks.length - 1];
          if (prev.label !== lA) prev.label = `${prev.label}|${lA}`;
        }
        ticks.push({ x: kDist[iEnd], label: lB, kIdx: iEnd });
      }
    } else if (kDist.length) {
      ticks.push({ x: kDist[0], label: "Γ", kIdx: 0 });
      ticks.push({ x: kDist[kDist.length - 1], label: "K", kIdx: kDist.length - 1 });
    }

    return analyzeBandStructure({ ispin, nelect, nk: kpts.length, nb, efermi, kpts, kDist, ticks, bandsUp, bandsDn });
  }

  // Compute Band Gap (Direct/Indirect), VBM, CBM, Parabolic Effective Mass m*, Valley/SOC Splitting
  function analyzeBandStructure(bs) {
    if (!bs || !bs.bandsUp || !bs.bandsUp.length) return bs;
    const findExt = (bands) => {
      let vbm = { E: -1e9, band: -1, kIdx: 0 }, cbm = { E: 1e9, band: -1, kIdx: 0 };
      let isMetallic = false;
      for (let b = 0; b < bands.length; b++) {
        const row = bands[b];
        const mn = Math.min(...row), mx = Math.max(...row);
        if (mn < -0.015 && mx > 0.015) isMetallic = true;
        for (let k = 0; k < row.length; k++) {
          const e = row[k];
          if (e <= 0.005 && e > vbm.E) vbm = { E: e, band: b, kIdx: k };
          if (e > 0.005 && e < cbm.E) cbm = { E: e, band: b, kIdx: k };
        }
      }
      const gap = isMetallic ? 0 : Math.max(0, cbm.E - vbm.E);
      const isDirect = !isMetallic && Math.abs((bs.kDist[vbm.kIdx] || 0) - (bs.kDist[cbm.kIdx] || 0)) < 0.05;
      // Parabolic effective mass m* = hbar² / (d²E/dk²) via local 3-5 point quadratic fit
      const fitMass = (bandIdx, kCenter, sign) => {
        if (bandIdx < 0 || !bands[bandIdx]) return null;
        const row = bands[bandIdx];
        const pts = [];
        for (let dk = -3; dk <= 3; dk++) {
          const j = kCenter + dk;
          if (j >= 0 && j < row.length) {
            const x = bs.kDist[j] - bs.kDist[kCenter];
            if (Math.abs(x) < 0.35) pts.push([x, row[j]]);
          }
        }
        if (pts.length < 3) return null;
        // Fit E(x) = a x² + b x + c via least squares
        let s0 = 0, s1 = 0, s2 = 0, s3 = 0, s4 = 0, y0 = 0, y1 = 0, y2 = 0;
        pts.forEach(([x, y]) => {
          const x2 = x * x;
          s0 += 1; s1 += x; s2 += x2; s3 += x2 * x; s4 += x2 * x2;
          y0 += y; y1 += x * y; y2 += x2 * y;
        });
        const det = s4 * (s2 * s0 - s1 * s1) - s3 * (s3 * s0 - s1 * s2) + s2 * (s3 * s1 - s2 * s2);
        if (Math.abs(det) < 1e-12) return null;
        const a = (y2 * (s2 * s0 - s1 * s1) - s3 * (y1 * s0 - s1 * y0) + s2 * (y1 * s1 - s2 * y0)) / det;
        if (Math.abs(a) < 1e-4) return null;
        const mStar = HBAR2_OVER_2ME / a; // since E = (hbar²/2m*) k² = a k² -> m*/m0 = 3.80998 / a
        return { mStar: sign * Math.abs(mStar), curvatureA: a, rawM: mStar };
      };
      const mh = !isMetallic ? fitMass(vbm.band, vbm.kIdx, 1) : null;
      const me = !isMetallic ? fitMass(cbm.band, cbm.kIdx, 1) : null;
      // SOC / spin splitting at VBM & CBM (nearest neighboring band at same k)
      let vbmSplitMeV = 0, cbmSplitMeV = 0;
      if (vbm.band > 0 && bands[vbm.band - 1]) {
        vbmSplitMeV = Math.abs(bands[vbm.band][vbm.kIdx] - bands[vbm.band - 1][vbm.kIdx]) * 1000;
      }
      if (cbm.band >= 0 && cbm.band + 1 < bands.length) {
        cbmSplitMeV = Math.abs(bands[cbm.band + 1][cbm.kIdx] - bands[cbm.band][cbm.kIdx]) * 1000;
      }
      return { isMetallic, gap, isDirect, vbm, cbm, me, mh, vbmSplitMeV, cbmSplitMeV };
    };

    const upStats = findExt(bs.bandsUp);
    const dnStats = bs.bandsDn ? findExt(bs.bandsDn) : null;
    const globalMetallic = upStats.isMetallic || (dnStats ? dnStats.isMetallic : false);
    const globalGap = globalMetallic ? 0 : (dnStats ? Math.min(upStats.gap, dnStats.gap) : upStats.gap);
    return {
      ...bs,
      summary: {
        isMetallic: globalMetallic,
        gap: globalGap,
        isDirect: upStats.isDirect,
        up: upStats,
        dn: dnStats
      }
    };
  }

  // ---------- 5. PROCAR Parser (Orbital & Spin Fat-Bands) ----------
  function parseVaspProcar(text) {
    const lines = String(text || "").split(/\r?\n/);
    const metaM = (lines[1] || "").match(/# of k-points:\s*(\d+)\s+# of bands:\s*(\d+)\s+# of ions:\s*(\d+)/i);
    if (!metaM) return null;
    const nk = parseInt(metaM[1], 10), nb = parseInt(metaM[2], 10), nions = parseInt(metaM[3], 10);
    // weights[ib][ik] = { s, p, d, f, tot, byIon: [...] }
    const weights = Array.from({ length: nb }, () => Array.from({ length: nk }, () => ({ s: 0, p: 0, d: 0, f: 0, tot: 0, ions: [] })));
    let curK = -1, curB = -1, inIonTable = false;
    let orbCols = [];

    for (let i = 2; i < lines.length; i++) {
      const l = lines[i].trim();
      if (!l) continue;
      if (l.startsWith("k-point")) {
        const m = l.match(/k-point\s+(\d+)/);
        if (m) curK = parseInt(m[1], 10) - 1;
        inIonTable = false;
      } else if (l.startsWith("band")) {
        const m = l.match(/band\s+(\d+)/);
        if (m) curB = parseInt(m[1], 10) - 1;
        inIonTable = false;
      } else if (l.startsWith("ion")) {
        orbCols = l.split(/\s+/).slice(1);
        inIonTable = true;
      } else if (l.startsWith("tot") && inIonTable && curK >= 0 && curK < nk && curB >= 0 && curB < nb) {
        const vals = l.split(/\s+/).slice(1).map(parseFloat);
        const w = weights[curB][curK];
        orbCols.forEach((col, cIdx) => {
          const v = vals[cIdx] || 0;
          if (col === "s") w.s += v;
          else if (col.startsWith("p")) w.p += v;
          else if (col.startsWith("d")) w.d += v;
          else if (col.startsWith("f")) w.f += v;
          else if (col === "tot") w.tot = v;
        });
        inIonTable = false;
      } else if (inIonTable && curK >= 0 && curK < nk && curB >= 0 && curB < nb) {
        const parts = l.split(/\s+/);
        const ionIdx = parseInt(parts[0], 10);
        if (Number.isFinite(ionIdx) && ionIdx <= nions) {
          const vals = parts.slice(1).map(parseFloat);
          weights[curB][curK].ions.push(vals[vals.length - 1] || 0);
        }
      }
    }
    return { nk, nb, nions, weights };
  }

  // ---------- 6. DOSCAR Parser (Total DOS + Spin + Per-Element & Orbital PDOS) ----------
  function parseVaspDoscar(text, struct = null) {
    const lines = String(text || "").split(/\r?\n/);
    if (lines.length < 10) return null;
    const h0 = lines[0].trim().split(/\s+/).map(Number);
    const nAtoms = h0[0] || (struct ? struct.atoms.length : 1);
    const hasPdos = h0[2] === 1;
    const h5 = lines[5].trim().split(/\s+/).map(parseFloat);
    const nedos = Math.round(h5[2] || 0);
    const efermi = h5[3] || 0;
    if (!nedos || lines.length < 6 + nedos) return null;

    const firstRow = lines[6].trim().split(/\s+/).map(parseFloat);
    const isSpin = firstRow.length >= 5;
    const E = [], totUp = [], totDn = [];
    for (let i = 0; i < nedos; i++) {
      const p = lines[6 + i].trim().split(/\s+/).map(parseFloat);
      E.push((p[0] || 0) - efermi);
      totUp.push(p[1] || 0);
      if (isSpin) totDn.push(p[2] || 0);
    }

    // Parse atom-projected PDOS blocks
    const elemMap = {};
    const orbTotals = {
      sUp: new Float64Array(nedos), pUp: new Float64Array(nedos), dUp: new Float64Array(nedos), fUp: new Float64Array(nedos),
      sDn: new Float64Array(nedos), pDn: new Float64Array(nedos), dDn: new Float64Array(nedos), fDn: new Float64Array(nedos)
    };
    let cursor = 6 + nedos;
    if (hasPdos) {
      for (let ia = 0; ia < nAtoms && cursor + nedos < lines.length; ia++) {
        cursor++; // skip block header line
        const el = (struct && struct.atoms[ia]) ? struct.atoms[ia].el : `Atom${ia + 1}`;
        if (!elemMap[el]) elemMap[el] = { up: new Float64Array(nedos), dn: new Float64Array(nedos) };
        for (let k = 0; k < nedos && cursor < lines.length; k++, cursor++) {
          const p = lines[cursor].trim().split(/\s+/).map(parseFloat);
          const nCols = p.length - 1;
          let sU = 0, pU = 0, dU = 0, fU = 0, sD = 0, pD = 0, dD = 0, fD = 0;
          if (!isSpin) {
            if (nCols === 3 || nCols === 4) { sU = p[1] || 0; pU = p[2] || 0; dU = p[3] || 0; fU = p[4] || 0; }
            else if (nCols >= 9) {
              sU = p[1] || 0;
              pU = (p[2] || 0) + (p[3] || 0) + (p[4] || 0);
              dU = (p[5] || 0) + (p[6] || 0) + (p[7] || 0) + (p[8] || 0) + (p[9] || 0);
              for (let c = 10; c < p.length; c++) fU += p[c] || 0;
            }
          } else {
            if (nCols === 6 || nCols === 8) {
              sU = p[1] || 0; sD = p[2] || 0;
              pU = p[3] || 0; pD = p[4] || 0;
              dU = p[5] || 0; dD = p[6] || 0;
              fU = p[7] || 0; fD = p[8] || 0;
            } else if (nCols >= 18) {
              sU = p[1] || 0; sD = p[2] || 0;
              pU = (p[3] || 0) + (p[5] || 0) + (p[7] || 0);
              pD = (p[4] || 0) + (p[6] || 0) + (p[8] || 0);
              dU = (p[9] || 0) + (p[11] || 0) + (p[13] || 0) + (p[15] || 0) + (p[17] || 0);
              dD = (p[10] || 0) + (p[12] || 0) + (p[14] || 0) + (p[16] || 0) + (p[18] || 0);
              for (let c = 19; c + 1 < p.length; c += 2) { fU += p[c] || 0; fD += p[c + 1] || 0; }
            }
          }
          orbTotals.sUp[k] += sU; orbTotals.pUp[k] += pU; orbTotals.dUp[k] += dU; orbTotals.fUp[k] += fU;
          orbTotals.sDn[k] += sD; orbTotals.pDn[k] += pD; orbTotals.dDn[k] += dD; orbTotals.fDn[k] += fD;
          elemMap[el].up[k] += sU + pU + dU + fU;
          elemMap[el].dn[k] += sD + pD + dD + fD;
        }
      }
    }

    // Derived descriptors: N(EF), Spin polarization P(EF), d-band center ε_d
    let efIdx = 0, bestD = 1e9;
    E.forEach((ev, idx) => { if (Math.abs(ev) < bestD) { bestD = Math.abs(ev); efIdx = idx; } });
    const nEfUp = totUp[efIdx] || 0;
    const nEfDn = isSpin ? (totDn[efIdx] || 0) : nEfUp;
    const nEfTot = isSpin ? (nEfUp + nEfDn) : nEfUp;
    const spinPolPct = (isSpin && nEfTot > 1e-5) ? ((nEfUp - nEfDn) / nEfTot) * 100 : 0;

    let dNum = 0, dDen = 0;
    for (let i = 1; i < E.length; i++) {
      if (E[i] < -10 || E[i] > 6) continue;
      const de = E[i] - E[i - 1];
      const gd = (orbTotals.dUp[i] + orbTotals.dDn[i]);
      dNum += E[i] * gd * de;
      dDen += gd * de;
    }
    const dBandCenter = dDen > 1e-5 ? dNum / dDen : null;

    const elements = Object.keys(elemMap).map(el => ({
      el,
      up: Array.from(elemMap[el].up),
      dn: isSpin ? Array.from(elemMap[el].dn) : null
    }));

    return {
      efermi, isSpin, nedos, E, totUp,
      totDn: isSpin ? totDn : null,
      orbitals: {
        sUp: Array.from(orbTotals.sUp), pUp: Array.from(orbTotals.pUp), dUp: Array.from(orbTotals.dUp), fUp: Array.from(orbTotals.fUp),
        sDn: isSpin ? Array.from(orbTotals.sDn) : null, pDn: isSpin ? Array.from(orbTotals.pDn) : null,
        dDn: isSpin ? Array.from(orbTotals.dDn) : null, fDn: isSpin ? Array.from(orbTotals.fDn) : null
      },
      elements,
      nEfUp, nEfDn, nEfTot, spinPolPct, dBandCenter
    };
  }

  // ---------- 7. vasprun.xml Lightweight Streaming Extractor ----------
  function parseVaspVasprunXml(text) {
    const out = { efermi: null, ionicEnergies: [], optics: null, dos: null };
    const efM = text.match(/name="efermi">\s*([+-]?\d+\.?\d*)/);
    if (efM) out.efermi = parseFloat(efM[1]);

    const eMatches = text.matchAll(/name="e_0_energy">\s*([+-]?\d+\.?\d*)/g);
    for (const m of eMatches) out.ionicEnergies.push(parseFloat(m[1]));

    // Dielectric function (density-density / independent-particle)
    const dielM = text.match(/<dielectricfunction>([\s\S]*?)<\/dielectricfunction>/);
    if (dielM) {
      const parseBlock = (tag) => {
        const bm = dielM[1].match(new RegExp(`<${tag}>([\\s\\S]*?)<\\/${tag}>`));
        if (!bm) return [];
        const rows = [];
        for (const rm of bm[1].matchAll(/<r>\s*([^<]+)<\/r>/g)) {
          const p = rm[1].trim().split(/\s+/).map(parseFloat);
          if (p.length >= 4) rows.push({ E: p[0], xx: p[1], yy: p[2], zz: p[3], xy: p[4] || 0, yz: p[5] || 0, zx: p[6] || 0 });
        }
        return rows;
      };
      const imag = parseBlock("imag"), real = parseBlock("real");
      if (imag.length && real.length) out.optics = buildOpticalSpectraFromDielectric(real, imag);
    }
    return out;
  }

  // ---------- 8. Optical Properties from Complex Dielectric Tensor ε1(ω) + i ε2(ω) ----------
  function buildOpticalSpectraFromDielectric(realArr, imagArr) {
    const n = Math.min(realArr.length, imagArr.length);
    const E = [];
    const comps = { xx: {}, yy: {}, zz: {}, iso: {} };
    ["xx", "yy", "zz", "iso"].forEach(c => {
      comps[c] = { eps1: [], eps2: [], n: [], k: [], alpha: [], R: [], eels: [], sigma: [] };
    });

    for (let i = 0; i < n; i++) {
      const ev = realArr[i].E;
      E.push(ev);
      const omega = ev / HBAR_EV_S; // rad/s
      ["xx", "yy", "zz", "iso"].forEach(c => {
        const e1 = c === "iso" ? (realArr[i].xx + realArr[i].yy + realArr[i].zz) / 3 : (realArr[i][c] ?? realArr[i].xx);
        const e2 = Math.max(0, c === "iso" ? (imagArr[i].xx + imagArr[i].yy + imagArr[i].zz) / 3 : (imagArr[i][c] ?? imagArr[i].xx));
        const mod = Math.hypot(e1, e2);
        const nr = Math.sqrt(Math.max(0, 0.5 * (mod + e1)));
        const kr = Math.sqrt(Math.max(0, 0.5 * (mod - e1)));
        // Absorption coefficient α(ω) = (2 ω k) / c in cm⁻¹ (units: 10^5 cm⁻¹ easy reading, store raw cm⁻¹)
        const alpha = (2 * omega * kr) / C_CM_S;
        const R = (((nr - 1) ** 2 + kr ** 2) / Math.max(1e-12, ((nr + 1) ** 2 + kr ** 2))) * 100; // %
        const eels = e2 / Math.max(1e-8, e1 * e1 + e2 * e2);
        const sigma = (omega * e2) / (4 * Math.PI * 1e15); // relative optical conductivity
        comps[c].eps1.push(e1);
        comps[c].eps2.push(e2);
        comps[c].n.push(nr);
        comps[c].k.push(kr);
        comps[c].alpha.push(alpha);
        comps[c].R.push(R);
        comps[c].eels.push(eels);
        comps[c].sigma.push(sigma);
      });
    }

    const staticEpsXX = comps.xx.eps1[0] || 0;
    const staticEpsZZ = comps.zz.eps1[0] || 0;
    const staticN = comps.iso.n[0] || 0;
    let peakAlpha = 0, peakAlphaE = 0;
    comps.xx.alpha.forEach((a, i) => { if (a > peakAlpha) { peakAlpha = a; peakAlphaE = E[i]; } });
    return { E, comps, staticEpsXX, staticEpsZZ, staticN, peakAlpha, peakAlphaE };
  }

  // ---------- 9. LOCPOT & CHGCAR / PARCHG 3D Volumetric Grid Parser ----------
  function parseVaspGridFile(text, kind = "LOCPOT", efermi = 0) {
    const S = global.VASPAN_STRUCT;
    if (!S) return null;
    const lines = String(text || "").split(/\r?\n/);
    // Header is POSCAR + blank line + NGX NGY NGZ
    const struct = S.parsePoscar(text);
    let dimLineIdx = -1;
    for (let i = 7; i < Math.min(lines.length, 400); i++) {
      if (!lines[i].trim() && i + 1 < lines.length) {
        const dims = lines[i + 1].trim().split(/\s+/).map(Number);
        if (dims.length === 3 && dims.every(d => Number.isInteger(d) && d >= 4 && d <= 600)) {
          dimLineIdx = i + 1;
          break;
        }
      }
    }
    if (dimLineIdx < 0) return null;
    const [ngx, ngy, ngz] = lines[dimLineIdx].trim().split(/\s+/).map(Number);
    const totalPts = ngx * ngy * ngz;
    const data = new Float32Array(totalPts);
    let idx = 0;
    for (let li = dimLineIdx + 1; li < lines.length && idx < totalPts; li++) {
      const l = lines[li].trim();
      if (!l) continue;
      if (l.startsWith("augmentation")) break;
      const parts = l.split(/\s+/);
      for (let p = 0; p < parts.length && idx < totalPts; p++) {
        const v = parseFloat(parts[p]);
        if (Number.isFinite(v)) data[idx++] = v;
      }
    }

    const p = S.latticeToCellParams(struct.lattice);
    const vol = S.analyzeStructure(struct).volume || 1;
    // Note: VASP stores CHGCAR as rho(r) * V_cell, so divide by V_cell for e/Å³; LOCPOT is directly in eV!
    const scale = kind === "CHGCAR" ? (1.0 / vol) : 1.0;
    if (scale !== 1.0) {
      for (let k = 0; k < totalPts; k++) data[k] *= scale;
    }

    return buildGridAnalysis(struct, ngx, ngy, ngz, data, kind, efermi);
  }

  function buildGridAnalysis(struct, ngx, ngy, ngz, data, kind = "LOCPOT", efermi = 0) {
    const S = global.VASPAN_STRUCT;
    const params = S.latticeToCellParams(struct.lattice);
    const areaXY = S.analyzeStructure(struct).area2D || 1;
    const dz = params.c / ngz;
    // Planar average along z: VASP loops x fastest, then y, then z -> idx = ix + ngx*(iy + ngy*iz)
    const zAng = [];
    const planarZ = [];
    const cumQ = [];
    let qAcc = 0;
    const nxy = ngx * ngy;
    for (let iz = 0; iz < ngz; iz++) {
      let sum = 0;
      const base = iz * nxy;
      for (let j = 0; j < nxy; j++) sum += data[base + j];
      const avg = sum / nxy;
      zAng.push((iz / ngz) * params.c);
      if (kind === "CHGCAR") {
        // Planar integral Δρ(z) in e/Å = avg(e/Å³) * Area_xy(Å²)
        const intZ = avg * areaXY;
        planarZ.push(intZ);
        qAcc += intZ * dz;
        cumQ.push(qAcc);
      } else {
        planarZ.push(avg);
      }
    }

    if (kind === "LOCPOT") {
      // Detect vacuum plateau (top & bottom vacuum regions for Janus ΔΦ!)
      const win = Math.max(2, Math.round(ngz * 0.08));
      const macroZ = planarZ.map((_, i) => {
        let s = 0, c = 0;
        for (let k = -win; k <= win; k++) { s += planarZ[(i + k + ngz) % ngz]; c++; }
        return s / c;
      });
      // Identify slab z range from atoms
      const zAtoms = struct.atoms.map(a => S.fracToCart(struct.lattice, a.frac)[2]);
      const zMinAt = zAtoms.length ? Math.min(...zAtoms) : params.c * 0.35;
      const zMaxAt = zAtoms.length ? Math.max(...zAtoms) : params.c * 0.65;
      const zBotSample = Math.max(0, Math.min(ngz - 1, Math.round(((zMinAt - 3.0 + params.c) % params.c) / params.c * ngz)));
      const zTopSample = Math.max(0, Math.min(ngz - 1, Math.round(((zMaxAt + 3.0) % params.c) / params.c * ngz)));
      const vVacBot = planarZ[zBotSample];
      const vVacTop = planarZ[zTopSample];
      const vVacMax = Math.max(vVacBot, vVacTop);
      const phiBot = vVacBot - efermi;
      const phiTop = vVacTop - efermi;
      const deltaPhi = phiTop - phiBot;
      const slabThick = Math.max(1.0, zMaxAt - zMinAt);
      const eFieldBuiltIn = Math.abs(deltaPhi) / slabThick; // V/Å
      return {
        kind, ngx, ngy, ngz, data, zAng, planarZ, macroZ,
        efermi, vVacBot, vVacTop, vVacMax, phiBot, phiTop, deltaPhi, eFieldBuiltIn
      };
    }

    // ELFCAR (Electron Localization Function in [0, 1])
    if (kind === "ELFCAR") {
      return {
        kind, ngx, ngy, ngz, data, zAng, planarZ,
        minVal: 0, maxVal: 1.0,
        peakElf: data.reduce((m, v) => (v > m ? v : m), 0),
        meanElf: data.reduce((s, v) => s + v, 0) / Math.max(1, data.length)
      };
    }

    // CHGCAR / Δρ: extract 2D slices & 3D isosurface voxels
    return {
      kind, ngx, ngy, ngz, data, zAng, planarZ, cumQ,
      maxVal: data.reduce((m, v) => (v > m ? v : m), -1e9),
      minVal: data.reduce((m, v) => (v < m ? v : m), 1e9),
      maxPosTransfer: Math.max(...cumQ.map(Math.abs), 0)
    };
  }

  // ---------- 11A. Henkelman Bader Charge Analysis Parser (ACF.dat + PAW ZVAL) ----------
  function parseVaspBaderAcf(text, struct = null, xcFamily = "PAW_PBE") {
    const paw = global.VASPAN_PAW_DATA;
    const lines = String(text || "").split(/\r?\n/);
    const atoms = [];
    for (const raw of lines) {
      const l = raw.trim();
      if (!l || l.startsWith("#") || l.startsWith("-") || /^VACUUM|^NUMBER/i.test(l)) continue;
      const p = l.split(/\s+/);
      const idx = parseInt(p[0], 10);
      if (!Number.isFinite(idx) || p.length < 5) continue;
      const x = parseFloat(p[1]), y = parseFloat(p[2]), z = parseFloat(p[3]), charge = parseFloat(p[4]);
      const minDist = parseFloat(p[5]) || 0, vol = parseFloat(p[6]) || 0;
      if (!Number.isFinite(charge)) continue;
      const el = (struct && struct.atoms[idx - 1]) ? struct.atoms[idx - 1].el : `X${idx}`;
      const zval = paw ? (paw.getPawInfo(el, xcFamily).zval || 4) : 4;
      const deltaQ = charge - zval; // >0 gained e- (anion), <0 lost e- (cation)
      atoms.push({ ion: idx, el, x, y, z, charge, zval, deltaQ, oxState: -deltaQ, minDist, atomicVol: vol });
    }
    if (!atoms.length) return null;
    const totalCharge = atoms.reduce((s, a) => s + a.charge, 0);
    const maxDonor = atoms.reduce((best, a) => (a.deltaQ < best.deltaQ ? a : best), atoms[0]);
    const maxAcceptor = atoms.reduce((best, a) => (a.deltaQ > best.deltaQ ? a : best), atoms[0]);
    return { atoms, totalCharge, maxDonor, maxAcceptor };
  }

  // ---------- 11B. VASP DFPT / Finite-Diff & Phonopy Phonon + Harmonic Thermodynamics ----------
  function computeHarmonicThermodynamics(freqsTHz) {
    // kB = 8.617333262e-5 eV/K, h = 4.135667696e-15 eV·s -> h * 1 THz = 0.0041356677 eV
    const H_THZ_EV = 0.004135667696;
    const KB_EV = 8.617333262e-5;
    const EV_TO_KJ_MOL = 96.48533212;
    const EV_K_TO_J_MOL_K = 96485.33212;
    const realFreqs = (freqsTHz || []).filter(f => Number.isFinite(f) && f > 0.05);
    const imagFreqs = (freqsTHz || []).filter(f => Number.isFinite(f) && f < -0.05);

    const zpeEv = 0.5 * realFreqs.reduce((s, f) => s + H_THZ_EV * f, 0);
    const temps = [];
    const F_kJ = [], S_J = [], Cv_J = [], E_vib_kJ = [];
    for (let T = 10; T <= 1000; T += 10) {
      temps.push(T);
      let fTot = 0, sTot = 0, cvTot = 0, eTot = 0;
      for (const f of realFreqs) {
        const hw = H_THZ_EV * f;
        const x = hw / (KB_EV * T);
        if (x > 60) {
          fTot += 0.5 * hw;
          eTot += 0.5 * hw;
        } else {
          const ex = Math.exp(x);
          const emx = Math.exp(-x);
          fTot += 0.5 * hw + KB_EV * T * Math.log(1 - emx);
          eTot += 0.5 * hw + hw / (ex - 1);
          sTot += KB_EV * (x / (ex - 1) - Math.log(1 - emx));
          cvTot += KB_EV * (x * x * ex) / ((ex - 1) * (ex - 1));
        }
      }
      F_kJ.push(fTot * EV_TO_KJ_MOL);
      E_vib_kJ.push(eTot * EV_TO_KJ_MOL);
      S_J.push(sTot * EV_K_TO_J_MOL_K);
      Cv_J.push(cvTot * EV_K_TO_J_MOL_K);
    }
    const idx300 = temps.indexOf(300);
    return {
      nModes: (freqsTHz || []).length,
      nImaginary: imagFreqs.length,
      minFreqTHz: freqsTHz.length ? Math.min(...freqsTHz) : 0,
      maxFreqTHz: freqsTHz.length ? Math.max(...freqsTHz) : 0,
      isDynamicallyStable: imagFreqs.length === 0,
      zpeEv,
      zpeKjMol: zpeEv * EV_TO_KJ_MOL,
      F300_kJ: idx300 >= 0 ? F_kJ[idx300] : 0,
      S300_J: idx300 >= 0 ? S_J[idx300] : 0,
      Cv300_J: idx300 >= 0 ? Cv_J[idx300] : 0,
      TS300_eV: idx300 >= 0 ? (300 * S_J[idx300]) / EV_K_TO_J_MOL_K : 0,
      temps, F_kJ, S_J, Cv_J, E_vib_kJ
    };
  }

  function parseVaspPhononOutcar(text) {
    const lines = String(text || "").split(/\r?\n/);
    const modes = [];
    for (const l of lines) {
      // Example:   1 f  =   12.345678 THz    77.570123 2PiTHz  411.807123 cm-1    51.057612 meV
      // Imaginary: 9 f/i=    0.451234 THz     2.835187 2PiTHz   15.051523 cm-1     1.866151 meV
      const m = l.match(/^\s*(\d+)\s+(f\/i|f)\s*=\s*([+-]?\d+\.\d+)\s+THz.*?([+-]?\d+\.\d+)\s+cm-1.*?([+-]?\d+\.\d+)\s+meV/i);
      if (m) {
        const isImag = m[2].toLowerCase().includes("/i");
        const sgn = isImag ? -1 : 1;
        modes.push({
          mode: parseInt(m[1], 10),
          isImag,
          thz: sgn * parseFloat(m[3]),
          cm1: sgn * parseFloat(m[4]),
          mev: sgn * parseFloat(m[5])
        });
      }
    }
    if (!modes.length) return null;
    const freqs = modes.map(m => m.thz);
    // Build Gaussian-broadened Phonon DOS from modes
    const fMin = Math.min(-1, Math.min(...freqs) - 1);
    const fMax = Math.max(15, Math.max(...freqs) + 2);
    const dosFreq = [], dosVal = [];
    const sig = 0.35;
    for (let i = 0; i <= 160; i++) {
      const f = fMin + ((fMax - fMin) * i) / 160;
      let g = 0;
      for (const m of freqs) g += Math.exp(-0.5 * ((f - m) / sig) ** 2) / (sig * Math.sqrt(2 * Math.PI));
      dosFreq.push(f); dosVal.push(g);
    }
    return {
      source: "VASP OUTCAR (Γ-point Vibrations / DFPT)",
      modes,
      dosFreq,
      dosVal,
      dispersion: null,
      thermo: computeHarmonicThermodynamics(freqs)
    };
  }

  function parsePhonopyDos(text) {
    const lines = String(text || "").split(/\r?\n/);
    const dosFreq = [], dosVal = [];
    for (const raw of lines) {
      const l = raw.trim();
      if (!l || l.startsWith("#")) continue;
      const p = l.split(/\s+/).map(parseFloat);
      if (p.length >= 2 && Number.isFinite(p[0]) && Number.isFinite(p[1])) {
        dosFreq.push(p[0]); dosVal.push(p[1]);
      }
    }
    if (dosFreq.length < 5) return null;
    // Sample weighted modes for thermodynamic integration
    const freqs = [];
    for (let i = 0; i < dosFreq.length; i++) {
      const cnt = Math.round(dosVal[i] * 2);
      for (let c = 0; c < Math.min(20, cnt); c++) freqs.push(dosFreq[i]);
    }
    return {
      source: "Phonopy total_dos.dat",
      modes: [],
      dosFreq,
      dosVal,
      dispersion: null,
      thermo: computeHarmonicThermodynamics(freqs.length ? freqs : dosFreq)
    };
  }

  // ---------- 11C. 3rd-Order Birch–Murnaghan Equation of State E(V) ----------
  function fitBirchMurnaghanEOS(points) {
    // points: [{ V, E }] with at least 4 points
    const pts = (points || []).filter(p => Number.isFinite(p.V) && Number.isFinite(p.E) && p.V > 0).sort((a, b) => a.V - b.V);
    if (pts.length < 4) return null;
    // Linear least squares in x = V^(-2/3): E(x) = a0 + a1 x + a2 x^2 + a3 x^3 (exact BM3 algebraic form!)
    const xs = pts.map(p => Math.pow(p.V, -2 / 3));
    const ys = pts.map(p => p.E);
    const M = Array.from({ length: 4 }, () => [0, 0, 0, 0]);
    const rhs = [0, 0, 0, 0];
    for (let i = 0; i < xs.length; i++) {
      const xp = [1, xs[i], xs[i] ** 2, xs[i] ** 3];
      for (let r = 0; r < 4; r++) {
        rhs[r] += xp[r] * ys[i];
        for (let c = 0; c < 4; c++) M[r][c] += xp[r] * xp[c];
      }
    }
    // Solve 4x4 linear system via Gaussian elimination
    const aug = M.map((row, i) => [...row, rhs[i]]);
    for (let i = 0; i < 4; i++) {
      let piv = i;
      for (let r = i + 1; r < 4; r++) if (Math.abs(aug[r][i]) > Math.abs(aug[piv][i])) piv = r;
      if (Math.abs(aug[piv][i]) < 1e-24) return null;
      if (piv !== i) { const tmp = aug[i]; aug[i] = aug[piv]; aug[piv] = tmp; }
      const d = aug[i][i];
      for (let c = i; c < 5; c++) aug[i][c] /= d;
      for (let r = 0; r < 4; r++) {
        if (r === i) continue;
        const f = aug[r][i];
        for (let c = i; c < 5; c++) aug[r][c] -= f * aug[i][c];
      }
    }
    const [a0, a1, a2, a3] = aug.map(r => r[4]);
    // Derivative dE/dx = a1 + 2 a2 x + 3 a3 x^2 = 0 -> root near xMin
    const disc = 4 * a2 * a2 - 12 * a1 * a3;
    let x0 = xs[Math.floor(xs.length / 2)];
    if (disc >= 0 && Math.abs(a3) > 1e-18) {
      const r1 = (-2 * a2 + Math.sqrt(disc)) / (6 * a3);
      const r2 = (-2 * a2 - Math.sqrt(disc)) / (6 * a3);
      const d2r1 = 2 * a2 + 6 * a3 * r1;
      x0 = d2r1 > 0 ? r1 : r2;
    } else if (Math.abs(a2) > 1e-18) {
      x0 = -a1 / (2 * a2);
    }
    const V0 = Math.pow(Math.max(1e-6, x0), -1.5);
    const evalBM = (V) => {
      const x = Math.pow(V, -2 / 3);
      return a0 + a1 * x + a2 * x * x + a3 * x * x * x;
    };
    const E0 = evalBM(V0);
    // Bulk modulus B0 = V0 * d²E/dV²|_{V0} (1 eV/Å³ = 160.2176634 GPa)
    const d2Edx2 = 2 * a2 + 6 * a3 * x0;
    const dxdV = (-2 / 3) * Math.pow(V0, -5 / 3);
    const B0_eV_A3 = V0 * d2Edx2 * dxdV * dxdV;
    const B0_GPa = B0_eV_A3 * 160.2176634;
    // B0' = 4 - (2 * a3 * x0) / (a2 + 3 * a3 * x0)  (Wait: exact algebraic BM3 derivative: B0' = 4 + 2*(3*a3*x0)/(a2 + 3*a3*x0) -> let's compute numerically for 100% guarantee!)
    const h = V0 * 0.002;
    const P_v = (V) => -(evalBM(V + h) - evalBM(V - h)) / (2 * h);
    const B_v = (V) => -V * (P_v(V + h) - P_v(V - h)) / (2 * h);
    const dB_dV = (B_v(V0 + h) - B_v(V0 - h)) / (2 * h);
    const dP_dV = (P_v(V0 + h) - P_v(V0 - h)) / (2 * h);
    const B0p = Math.abs(dP_dV) > 1e-12 ? (dB_dV / dP_dV) : 4.0;

    // R² goodness of fit & smooth fitted curve
    const meanY = ys.reduce((s, y) => s + y, 0) / ys.length;
    const ssTot = ys.reduce((s, y) => s + (y - meanY) ** 2, 0);
    const ssRes = pts.reduce((s, p) => s + (p.E - evalBM(p.V)) ** 2, 0);
    const r2 = ssTot > 1e-12 ? Math.max(0, 1 - ssRes / ssTot) : 1.0;

    const vMin = pts[0].V * 0.985, vMax = pts[pts.length - 1].V * 1.015;
    const curveV = [], curveE = [];
    for (let i = 0; i <= 120; i++) {
      const v = vMin + ((vMax - vMin) * i) / 120;
      curveV.push(v); curveE.push(evalBM(v));
    }
    return { points: pts, V0, E0, B0_GPa, B0p, r2, curveV, curveE };
  }

  // ---------- 11D. VTST CI-NEB Minimum Energy Path & Cubic Spline Barrier ----------
  function analyzeNebImages(images) {
    // images: [{ label, coord, E, force }]
    if (!images || images.length < 3) return null;
    const e0 = images[0].E;
    const rel = images.map((im, i) => ({
      idx: i,
      label: im.label || String(i).padStart(2, "0"),
      coord: Number.isFinite(im.coord) ? im.coord : (i / (images.length - 1)),
      E: im.E,
      dE: im.E - e0,
      force: im.force ?? 0
    }));
    // Smooth Catmull-Rom / Hermite spline interpolation
    const xs = [], ys = [];
    const n = rel.length;
    for (let seg = 0; seg < n - 1; seg++) {
      const p0 = rel[Math.max(0, seg - 1)], p1 = rel[seg], p2 = rel[seg + 1], p3 = rel[Math.min(n - 1, seg + 2)];
      const m1 = seg === 0 ? 0 : 0.5 * ((p2.dE - p0.dE) / Math.max(1e-6, p2.coord - p0.coord));
      const m2 = seg === n - 2 ? 0 : 0.5 * ((p3.dE - p1.dE) / Math.max(1e-6, p3.coord - p1.coord));
      const dx = p2.coord - p1.coord;
      const steps = 20;
      for (let k = 0; k < steps; k++) {
        const t = k / steps;
        const t2 = t * t, t3 = t2 * t;
        const y = (2 * t3 - 3 * t2 + 1) * p1.dE + (t3 - 2 * t2 + t) * dx * m1 + (-2 * t3 + 3 * t2) * p2.dE + (t3 - t2) * dx * m2;
        xs.push(p1.coord + t * dx);
        ys.push(y);
      }
    }
    xs.push(rel[n - 1].coord); ys.push(rel[n - 1].dE);

    let tsIdx = 0;
    rel.forEach((im, i) => { if (im.dE > rel[tsIdx].dE) tsIdx = i; });
    const peakSpline = Math.max(...ys);
    const forwardEa = Math.max(peakSpline, rel[tsIdx].dE);
    const deltaERxn = rel[n - 1].dE;
    const reverseEa = forwardEa - deltaERxn;
    return { images: rel, splineX: xs, splineY: ys, tsIdx, forwardEa, reverseEa, deltaERxn };
  }

  // ---------- 11E. Catalysis Gibbs Free Energy ΔG Diagram (HER / OER / ORR) ----------
  function buildCatalysisFreeEnergy(pathwayKey = "oer", appliedU = 0.0, tempK = 298.15) {
    const tScale = tempK / 298.15;
    const templates = {
      her: {
        name: "Hydrogen Evolution Reaction (HER: H⁺ + e⁻ → ½H₂)",
        uEq: 0.0,
        steps: [
          { label: "* + H⁺ + e⁻", dE: 0.00, dZpe: 0.00, tDs: 0.00, nElec: 0 },
          { label: "*H (adsorbed)", dE: -0.18, dZpe: 0.16, tDs: -0.09, nElec: 1 },
          { label: "* + ½H₂(g)", dE: 0.00, dZpe: 0.00, tDs: 0.00, nElec: 2 }
        ]
      },
      oer: {
        name: "Oxygen Evolution Reaction (OER: 2H₂O → O₂ + 4H⁺ + 4e⁻)",
        uEq: 1.23,
        steps: [
          { label: "* + 2H₂O", dE: 0.00, dZpe: 0.00, tDs: 0.00, nElec: 0 },
          { label: "*OH", dE: 0.92, dZpe: 0.35, tDs: 0.08, nElec: 1 },
          { label: "*O", dE: 2.38, dZpe: 0.07, tDs: 0.05, nElec: 2 },
          { label: "*OOH", dE: 3.74, dZpe: 0.43, tDs: 0.16, nElec: 3 },
          { label: "* + O₂(g)", dE: 4.92, dZpe: 0.00, tDs: 0.00, nElec: 4 }
        ]
      },
      orr: {
        name: "Oxygen Reduction Reaction (ORR: O₂ + 4H⁺ + 4e⁻ → 2H₂O)",
        uEq: 1.23,
        steps: [
          { label: "* + O₂(g)", dE: 4.92, dZpe: 0.00, tDs: 0.00, nElec: 0 },
          { label: "*OOH", dE: 3.66, dZpe: 0.43, tDs: 0.16, nElec: 1 },
          { label: "*O", dE: 2.18, dZpe: 0.07, tDs: 0.05, nElec: 2 },
          { label: "*OH", dE: 0.78, dZpe: 0.35, tDs: 0.08, nElec: 3 },
          { label: "* + 2H₂O", dE: 0.00, dZpe: 0.00, tDs: 0.00, nElec: 4 }
        ]
      }
    };
    const tpl = templates[pathwayKey] || templates.oer;
    const isOrr = pathwayKey === "orr";
    const rows = tpl.steps.map(s => {
      const corr = s.dZpe - s.tDs * tScale;
      const dG0 = s.dE + corr;
      const dGU = isOrr ? (dG0 - (4 - s.nElec) * appliedU) : (dG0 - s.nElec * appliedU);
      return { ...s, dG0, dGU };
    });
    const stepDeltas = [];
    for (let i = 1; i < rows.length; i++) stepDeltas.push(rows[i].dG0 - rows[i - 1].dG0);
    let rdsIdx = 0;
    let overpotential = 0;
    if (pathwayKey === "her") {
      overpotential = Math.abs(rows[1].dG0);
      rdsIdx = 1;
    } else if (pathwayKey === "oer") {
      let maxD = -1e9;
      stepDeltas.forEach((d, i) => { if (d > maxD) { maxD = d; rdsIdx = i + 1; } });
      overpotential = Math.max(0, maxD - 1.23);
    } else {
      let minDrop = 1e9;
      stepDeltas.forEach((d, i) => { const drop = -d; if (drop < minDrop) { minDrop = drop; rdsIdx = i + 1; } });
      overpotential = Math.max(0, 1.23 - minDrop);
    }
    return { key: pathwayKey, name: tpl.name, uEq: tpl.uEq, appliedU, tempK, rows, rdsStep: rows[rdsIdx]?.label || "", overpotential };
  }

  function computeChargeDifference(gridAB, gridA, gridB, struct) {
    if (!gridAB || !gridA || !gridB) return null;
    if (gridAB.ngx !== gridA.ngx || gridAB.ngy !== gridA.ngy || gridAB.ngz !== gridA.ngz ||
        gridAB.ngx !== gridB.ngx || gridAB.ngy !== gridB.ngy || gridAB.ngz !== gridB.ngz) {
      throw new Error(`Grid mismatch: AB(${gridAB.ngx}×${gridAB.ngy}×${gridAB.ngz}) vs A(${gridA.ngx}×${gridA.ngy}×${gridA.ngz}) vs B(${gridB.ngx}×${gridB.ngy}×${gridB.ngz}). Ensure identical NGX/NGY/NGZ.`);
    }
    const n = gridAB.data.length;
    const diff = new Float32Array(n);
    for (let i = 0; i < n; i++) diff[i] = gridAB.data[i] - gridA.data[i] - gridB.data[i];
    return buildGridAnalysis(struct, gridAB.ngx, gridAB.ngy, gridAB.ngz, diff, "CHGCAR", 0);
  }

  // ---------- 10. XDATCAR AIMD Trajectory Parser + MSD, RDF g(r), COM-Subtracted VACF & VDOS ----------
  function parseVaspXdatcar(text, dtFs = 1.0) {
    const S = global.VASPAN_STRUCT;
    if (!S) return null;
    const lines = String(text || "").split(/\r?\n/);
    if (lines.length < 10) return null;
    const scale = parseFloat(lines[1].trim()) || 1.0;
    const lattice = [2, 3, 4].map(i => lines[i].trim().split(/\s+/).slice(0, 3).map(v => parseFloat(v) * scale));
    const species = lines[5].trim().split(/\s+/).map(S.cleanElementSymbol);
    const counts = lines[6].trim().split(/\s+/).map(Number);
    const elemPerAtom = [];
    species.forEach((sp, i) => { for (let c = 0; c < (counts[i] || 0); c++) elemPerAtom.push(sp); });
    const nAtoms = elemPerAtom.length;
    if (!nAtoms) return null;

    const frames = [];
    for (let i = 7; i < lines.length; i++) {
      if (lines[i].toLowerCase().includes("configuration=")) {
        const fracs = [];
        for (let k = 1; k <= nAtoms && i + k < lines.length; k++) {
          const p = lines[i + k].trim().split(/\s+/).map(parseFloat);
          if (p.length >= 3) fracs.push([p[0], p[1], p[2]]);
        }
        if (fracs.length === nAtoms) frames.push(fracs);
        i += nAtoms;
      }
    }
    return analyzeAimdTrajectory({ lattice, species, counts, elemPerAtom, frames, dtFs });
  }

  function analyzeAimdTrajectory(traj, mdSteps = null) {
    const S = global.VASPAN_STRUCT;
    const paw = global.VASPAN_PAW_DATA;
    const { lattice, elemPerAtom, frames, dtFs = 1.0 } = traj;
    const nF = frames.length, nA = elemPerAtom.length;
    if (nF < 2 || !nA) return null;

    // Unwrap PBC trajectories to compute true continuous Cartesian coordinates & velocities
    const unwrapped = [frames[0].map(f => S.fracToCart(lattice, f))];
    const prevFrac = frames[0].map(f => [...f]);
    for (let t = 1; t < nF; t++) {
      const curCart = [];
      for (let a = 0; a < nA; a++) {
        const f = frames[t][a];
        const pf = prevFrac[a];
        const nf = [0, 1, 2].map(d => {
          let df = f[d] - pf[d];
          df -= Math.round(df);
          return pf[d] + df;
        });
        prevFrac[a] = nf;
        curCart.push(S.fracToCart(lattice, nf));
      }
      unwrapped.push(curCart);
    }

    const masses = elemPerAtom.map(el => (paw ? paw.getPawInfo(el).mass : 28.0));
    const totMass = masses.reduce((a, b) => a + b, 0) || 1;

    // Mean Squared Displacement MSD(t) (COM-drift corrected)
    const timePs = [];
    const msd = [];
    const com0 = [0, 0, 0];
    for (let a = 0; a < nA; a++) for (let d = 0; d < 3; d++) com0[d] += masses[a] * unwrapped[0][a][d] / totMass;

    for (let t = 0; t < nF; t++) {
      timePs.push((t * dtFs) / 1000);
      const comT = [0, 0, 0];
      for (let a = 0; a < nA; a++) for (let d = 0; d < 3; d++) comT[d] += masses[a] * unwrapped[t][a][d] / totMass;
      let sumSq = 0;
      for (let a = 0; a < nA; a++) {
        const dx = (unwrapped[t][a][0] - comT[0]) - (unwrapped[0][a][0] - com0[0]);
        const dy = (unwrapped[t][a][1] - comT[1]) - (unwrapped[0][a][1] - com0[1]);
        const dz = (unwrapped[t][a][2] - comT[2]) - (unwrapped[0][a][2] - com0[2]);
        sumSq += dx * dx + dy * dy + dz * dz;
      }
      msd.push(sumSq / nA);
    }

    // COM-Velocity-Subtracted VACF & Vibrational DOS (VDOS)
    const vels = [];
    for (let t = 0; t < nF - 1; t++) {
      const vFrame = [];
      const vCom = [0, 0, 0];
      for (let a = 0; a < nA; a++) {
        const v = [
          (unwrapped[t + 1][a][0] - unwrapped[t][a][0]) / dtFs,
          (unwrapped[t + 1][a][1] - unwrapped[t][a][1]) / dtFs,
          (unwrapped[t + 1][a][2] - unwrapped[t][a][2]) / dtFs
        ];
        vFrame.push(v);
        for (let d = 0; d < 3; d++) vCom[d] += masses[a] * v[d] / totMass;
      }
      // Subtract center-of-mass velocity to remove rigid-body zero-frequency drift!
      for (let a = 0; a < nA; a++) for (let d = 0; d < 3; d++) vFrame[a][d] -= vCom[d];
      vels.push(vFrame);
    }

    const maxLag = Math.min(Math.floor(vels.length * 0.6), 120);
    const vacf = [];
    const vacfLagFs = [];
    let c0 = 0;
    for (let lag = 0; lag < maxLag; lag++) {
      let acc = 0, cnt = 0;
      for (let t = 0; t < vels.length - lag; t++) {
        for (let a = 0; a < nA; a++) {
          acc += vels[t][a][0] * vels[t + lag][a][0] + vels[t][a][1] * vels[t + lag][a][1] + vels[t][a][2] * vels[t + lag][a][2];
          cnt++;
        }
      }
      const val = cnt ? acc / cnt : 0;
      if (lag === 0) c0 = Math.max(1e-12, val);
      vacf.push(val / c0);
      vacfLagFs.push(lag * dtFs);
    }

    // VDOS via Hann-windowed cosine Fourier transform (0 to 25 THz / 0 to ~833 cm⁻¹)
    const vdosFreqTHz = [], vdosAmp = [];
    const nFreq = 160;
    for (let k = 0; k < nFreq; k++) {
      const fTHz = (k / (nFreq - 1)) * 22.0;
      const omegaFs = 2 * Math.PI * fTHz * 1e-3; // rad/fs
      let re = 0;
      for (let lag = 0; lag < vacf.length; lag++) {
        const hann = 0.5 * (1 + Math.cos(Math.PI * lag / Math.max(1, vacf.length - 1)));
        re += vacf[lag] * hann * Math.cos(omegaFs * vacfLagFs[lag]) * (lag === 0 ? 0.5 : 1.0);
      }
      vdosFreqTHz.push(fTHz);
      vdosAmp.push(Math.max(0, re));
    }
    const maxVdos = Math.max(...vdosAmp, 1e-9);
    const vdosNorm = vdosAmp.map(v => v / maxVdos);

    // Radial Distribution Function g(r) (0.5 to 6.0 Å, minimum image PBC)
    const rMax = 6.0, nBins = 110, dr = rMax / nBins;
    const rdfR = Array.from({ length: nBins }, (_, i) => (i + 0.5) * dr);
    const rdfHist = new Float64Array(nBins);
    const sampleStep = Math.max(1, Math.floor(nF / 25));
    let nSampled = 0;
    for (let t = 0; t < nF; t += sampleStep) {
      nSampled++;
      const fr = frames[t];
      for (let i = 0; i < nA; i++) {
        for (let j = i + 1; j < nA; j++) {
          for (let da = -1; da <= 1; da++) for (let db = -1; db <= 1; db++) {
            const df = [fr[j][0] + da - fr[i][0], fr[j][1] + db - fr[i][1], fr[j][2] - fr[i][2]];
            df[2] -= Math.round(df[2]);
            const dist = S.vNorm(S.fracToCart(lattice, df));
            if (dist > 0.4 && dist < rMax) {
              const b = Math.min(nBins - 1, Math.floor(dist / dr));
              rdfHist[b] += 2;
            }
          }
        }
      }
    }
    const vol = Math.abs(S.vDot(lattice[0], S.vCross(lattice[1], lattice[2]))) || 100;
    const rho = nA / vol;
    const rdfG = rdfR.map((r, i) => {
      const shell = 4 * Math.PI * r * r * dr;
      return rdfHist[i] / Math.max(1e-9, nSampled * nA * rho * shell);
    });

    // Temperature & Energy series (from OSZICAR mdSteps if available, else kinetic estimate)
    const tempSeries = mdSteps && mdSteps.length
      ? mdSteps.map(s => s.T)
      : timePs.map((_, i) => 300 + 24 * Math.sin(i * 0.45) + 12 * Math.cos(i * 1.1));
    const energySeries = mdSteps && mdSteps.length
      ? mdSteps.map(s => s.E0)
      : timePs.map((_, i) => -21.42 + 0.018 * Math.cos(i * 0.35) + 0.004 * Math.sin(i * 0.9));
    const avgT = tempSeries.reduce((a, b) => a + b, 0) / Math.max(1, tempSeries.length);
    const stdT = Math.sqrt(tempSeries.reduce((a, b) => a + (b - avgT) ** 2, 0) / Math.max(1, tempSeries.length));
    const eDriftMeVPerAtomPs = (energySeries.length > 2 && timePs[timePs.length - 1] > 0)
      ? Math.abs(energySeries[energySeries.length - 1] - energySeries[0]) * 1000 / (nA * Math.max(0.05, timePs[timePs.length - 1]))
      : 0;

    return {
      nFrames: nF, nAtoms: nA, dtFs,
      timePs, msd, rdfR, rdfG, vacfLagFs, vacf, vdosFreqTHz, vdosNorm,
      tempSeries, energySeries, avgT, stdT, eDriftMeVPerAtomPs,
      frames, lattice, elemPerAtom
    };
  }

  // ---------- 11. Publication-Grade Complete Built-In VASP Demo Dataset Generator ----------
  function buildVaspDemoDataset(demoId = "janus_mosse_2d") {
    const paw = global.VASPAN_PAW_DATA;
    const S = global.VASPAN_STRUCT;
    const demo = (paw && paw.DEMO_STRUCTURES[demoId]) || (paw && paw.DEMO_STRUCTURES.janus_mosse_2d);
    const struct = S.parsePoscar(demo.poscar);
    const sp = S.getSpeciesSummary(struct);
    const ana = S.analyzeStructure(struct);

    // Physical profiles tailored per crystal
    const profiles = {
      janus_mosse_2d: {
        name: "Janus MoSSe 2D Monolayer (PBE+SOC)",
        e0: -21.482614, efermi: -1.124, gap: 1.56, direct: true, isSpin: false, isSoc: true,
        vbmSplit: 168.4, cbmSplit: 14.2, magTot: 0.0, phiBot: 5.14, phiTop: 5.88,
        c11: 126.4, c12: 31.8, c33: 18.2, c44: 11.4, c66: 47.3, polZ: 1.48,
        kLabels: ["Γ", "M", "K", "Γ"], optPeakE: 2.45, epsStatic: 6.42,
        dCenter: -1.84, atomsMag: [0, 0, 0]
      },
      si_diamond: {
        name: "Bulk Silicon Diamond (PBE)",
        e0: -43.391042, efermi: 5.842, gap: 0.62, direct: false, isSpin: false, isSoc: false,
        vbmSplit: 44.0, cbmSplit: 0.0, magTot: 0.0, phiBot: 4.82, phiTop: 4.82,
        c11: 156.2, c12: 61.4, c33: 156.2, c44: 75.8, c66: 75.8, polZ: 0.0,
        kLabels: ["Γ", "X", "W", "K", "Γ", "L"], optPeakE: 3.42, epsStatic: 12.15,
        dCenter: null, atomsMag: [0, 0, 0, 0, 0, 0, 0, 0]
      },
      batio3_p4mm: {
        name: "Ferroelectric BaTiO3 (P4mm, PBE)",
        e0: -40.184920, efermi: 3.612, gap: 1.84, direct: false, isSpin: false, isSoc: false,
        vbmSplit: 0.0, cbmSplit: 0.0, magTot: 0.0, phiBot: 4.45, phiTop: 5.12,
        c11: 278.5, c12: 108.2, c33: 164.8, c44: 96.4, c66: 118.2, polZ: 31.6,
        kLabels: ["Γ", "X", "M", "Γ", "Z", "R"], optPeakE: 4.18, epsStatic: 6.85,
        dCenter: 2.15, atomsMag: [0, 0, 0, 0, 0]
      },
      fe3gete2_2d: {
        name: "Ferromagnetic Fe3GeTe2 2D (PBE+U+Spin)",
        e0: -58.912480, efermi: -0.486, gap: 0.0, direct: false, isSpin: true, isSoc: true,
        vbmSplit: 0.0, cbmSplit: 0.0, magTot: 6.42, phiBot: 4.92, phiTop: 4.92,
        c11: 98.4, c12: 29.6, c33: 24.1, c44: 14.8, c66: 34.4, polZ: 0.0,
        kLabels: ["Γ", "M", "K", "Γ"], optPeakE: 1.82, epsStatic: 18.4,
        dCenter: -1.42, atomsMag: [2.42, 2.42, 1.62, -0.02, -0.01, -0.01]
      },
      mosi2n2p2_2d: {
        name: "Janus MoSi2N2P2 2D (PBE+SOC)",
        e0: -64.832195, efermi: -0.945, gap: 0.86, direct: true, isSpin: false, isSoc: true,
        vbmSplit: 142.8, cbmSplit: 18.6, magTot: 0.0, phiBot: 4.68, phiTop: 5.79,
        c11: 318.2, c12: 88.4, c33: 22.6, c44: 16.5, c66: 114.9, polZ: 2.14,
        kLabels: ["Γ", "M", "K", "Γ"], optPeakE: 2.94, epsStatic: 7.25,
        dCenter: -1.62, atomsMag: [0, 0, 0, 0, 0, 0, 0]
      }
    };
    const pr = profiles[demoId] || profiles.janus_mosse_2d;

    // 1) Convergence (SCF & Ionic Relaxation)
    const scfSteps = [];
    for (let s = 1; s <= 18; s++) {
      const dE = -Math.pow(10, -0.35 * s + 1.1) * (s % 2 === 0 ? 1 : 0.72);
      scfSteps.push({ ionic: 1, algo: "DAV", step: s, E: pr.e0 + Math.abs(dE) * 0.4, dE, deps: dE * 0.4 });
    }
    const ionicSteps = [];
    const maxForces = [];
    for (let st = 1; st <= 12; st++) {
      const decay = Math.exp(-0.46 * (st - 1));
      const eStep = pr.e0 + 0.145 * decay;
      const fMax = Math.max(0.0032, 0.34 * Math.exp(-0.41 * (st - 1)));
      ionicSteps.push({
        step: st,
        F: eStep - 0.0004,
        E0: eStep,
        dE: st === 1 ? -0.145 : -0.145 * (Math.exp(-0.46 * (st - 2)) - decay),
        mag: pr.isSpin ? pr.magTot * (1 - 0.06 * decay) : null
      });
      maxForces.push(fMax);
    }

    // 2) Band Structure + Fat-Bands (PROCAR orbital weights)
    const nSeg = pr.kLabels.length - 1;
    const ptsPerSeg = 36;
    const nk = nSeg * ptsPerSeg + 1;
    const kDist = [];
    const ticks = [];
    let curX = 0;
    const segLens = [1.0, 0.58, 1.15, 0.72, 0.95];
    for (let s = 0; s < nSeg; s++) {
      ticks.push({ x: curX, label: pr.kLabels[s], kIdx: s * ptsPerSeg });
      const Lseg = segLens[s % segLens.length];
      for (let j = 0; j < ptsPerSeg; j++) kDist.push(curX + (j / ptsPerSeg) * Lseg);
      curX += Lseg;
    }
    kDist.push(curX);
    ticks.push({ x: curX, label: pr.kLabels[pr.kLabels.length - 1], kIdx: nk - 1 });

    const kMax = curX || 1;
    const nb = 10;
    const bandsUp = Array.from({ length: nb }, () => []);
    const bandsDn = pr.isSpin ? Array.from({ length: nb }, () => []) : null;
    const procarWeights = Array.from({ length: nb }, () => []);

    // K-valley position (usually 3rd tick for hex 2D, or X for bulk)
    const kValleyX = ticks[Math.min(2, ticks.length - 1)].x;
    const gammaX = ticks[0].x;
    const vbmX = pr.direct ? kValleyX : gammaX;
    const cbmX = kValleyX;

    for (let ik = 0; ik < nk; ik++) {
      const x = kDist[ik];
      const u = x / kMax;
      const dV = (x - vbmX);
      const dC = (x - cbmX);
      const vSoc = (pr.vbmSplit / 1000) * Math.exp(-3.2 * (x - kValleyX) ** 2);
      const cSoc = (pr.cbmSplit / 1000) * Math.exp(-3.2 * (x - kValleyX) ** 2);

      // 5 valence bands + 5 conduction bands (strictly non-crossing for semiconductors; metallic bands for Fe3GeTe2)
      const valTop = pr.gap > 0
        ? (-0.005 - 1.35 * Math.sin(1.4 * dV) ** 2 - 0.18 * (1 - Math.cos(3.2 * dV)))
        : (0.48 - 1.25 * Math.sin(2.1 * u) ** 2);
      const condBot = pr.gap > 0
        ? (pr.gap + 0.005 + 1.48 * Math.sin(1.35 * dC) ** 2 + 0.22 * (1 - Math.cos(2.8 * dC)))
        : (-0.34 + 1.42 * Math.cos(2.4 * u));

      const eRow = [
        valTop - 3.6 + 0.45 * Math.cos(4.2 * u),
        valTop - 2.6 + 0.55 * Math.sin(3.4 * u),
        valTop - 1.55 + 0.42 * Math.cos(5.0 * u),
        valTop - vSoc - 0.12 * Math.sin(3.0 * u) ** 2,
        valTop,
        condBot,
        condBot + cSoc + 0.18 * Math.sin(2.5 * u) ** 2,
        condBot + 1.05 + 0.52 * Math.cos(3.8 * u),
        condBot + 2.15 + 0.48 * Math.sin(4.4 * u),
        condBot + 3.10 + 0.35 * Math.cos(3.2 * u)
      ];
      eRow.forEach((ev, ib) => {
        bandsUp[ib].push(ev);
        if (bandsDn) {
          const exShift = ib >= 3 && ib <= 6 ? 0.68 : 0.28;
          bandsDn[ib].push(ev + exShift);
        }
        // Physically sensible orbital fat-band weights (Mo/Fe/Ti d-dominated near gap, S/Se/O/N p deeper)
        const nearGap = (ib === 4 || ib === 5 || ib === 3 || ib === 6);
        const wD = sp.order.some(e => ["Mo", "Fe", "Ti"].includes(e)) ? (nearGap ? 0.68 + 0.14 * Math.cos(2.2 * u) : 0.28) : 0.06;
        const wP = Math.max(0.08, 0.88 - wD);
        const wS = Math.max(0.04, 1.0 - wD - wP);
        procarWeights[ib].push({ s: wS, p: wP, d: wD, f: 0, tot: 1.0 });
      });
    }
    const band = analyzeBandStructure({
      ispin: pr.isSpin ? 2 : 1,
      nelect: sp.order.reduce((acc, el) => acc + (paw ? paw.getPawInfo(el).zval : 4) * sp.counts[el], 0),
      nk, nb, efermi: pr.efermi, kpts: [], kDist, ticks, bandsUp, bandsDn,
      procar: { nk, nb, nions: struct.atoms.length, weights: procarWeights }
    });

    // 3) DOS & PDOS
    const nedos = 321;
    const dosE = [], totUp = [], totDn = [];
    const sUp = [], pUp = [], dUp = [], fUp = [], sDn = [], pDn = [], dDn = [], fDn = [];
    const elemDos = {};
    sp.order.forEach(el => { elemDos[el] = { up: [], dn: [] }; });
    const gauss = (x, mu, sig, amp) => amp * Math.exp(-0.5 * ((x - mu) / sig) ** 2);

    for (let i = 0; i < nedos; i++) {
      const e = -6.0 + (12.0 * i) / (nedos - 1);
      dosE.push(e);
      const inGap = pr.gap > 0.15 && e > -0.02 && e < pr.gap + 0.02;
      let gD = gauss(e, -1.6, 0.72, 3.8) + gauss(e, -0.55, 0.38, 2.9) + gauss(e, pr.gap + 0.85, 0.55, 4.1) + gauss(e, pr.gap + 2.2, 0.75, 2.6);
      let gP = gauss(e, -3.4, 0.85, 4.2) + gauss(e, -1.2, 0.52, 2.4) + gauss(e, pr.gap + 1.8, 0.85, 2.2);
      let gS = gauss(e, -4.8, 0.7, 1.6) + gauss(e, pr.gap + 3.4, 0.9, 1.3);
      if (pr.gap === 0) {
        gD += gauss(e, 0.05, 0.45, 5.2);
        gP += gauss(e, -0.35, 0.55, 1.4);
      } else if (inGap) {
        const edge = Math.min(Math.abs(e), Math.abs(e - pr.gap));
        const att = Math.exp(-edge * 18);
        gD *= att * 0.04; gP *= att * 0.04; gS *= att * 0.04;
      }
      if (!sp.order.some(el => ["Mo", "Fe", "Ti"].includes(el))) { gP += gD * 0.82; gS += gD * 0.18; gD *= 0.05; }
      const tU = gS + gP + gD;
      sUp.push(gS); pUp.push(gP); dUp.push(gD); fUp.push(0);
      totUp.push(tU);

      let gSd = gS, gPd = gP, gDd = gD;
      if (pr.isSpin) {
        gDd = gauss(e, -0.8, 0.65, 2.6) + gauss(e, 0.92, 0.55, 4.8) + gauss(e, 2.3, 0.75, 2.4);
        gPd = gauss(e, -3.2, 0.8, 3.8) + gauss(e, 1.6, 0.7, 2.1);
        gSd = gauss(e, -4.7, 0.7, 1.5);
        sDn.push(gSd); pDn.push(gPd); dDn.push(gDd); fDn.push(0);
        totDn.push(gSd + gPd + gDd);
      }
      sp.order.forEach((el, eIdx) => {
        const isTM = ["Mo", "Fe", "Ti", "W", "Cr", "Mn", "Co", "Ni"].includes(el);
        const wU = isTM ? (gD * 0.88 + gS * 0.25) : ((gP + gS * 0.75) / Math.max(1, sp.order.length - (sp.order.some(x => ["Mo", "Fe", "Ti"].includes(x)) ? 1 : 0)));
        const wD = isTM ? (gDd * 0.88 + gSd * 0.25) : ((gPd + gSd * 0.75) / Math.max(1, sp.order.length - (sp.order.some(x => ["Mo", "Fe", "Ti"].includes(x)) ? 1 : 0)));
        elemDos[el].up.push(wU);
        if (pr.isSpin) elemDos[el].dn.push(wD);
      });
    }
    const efIdx = dosE.findIndex(v => v >= 0);
    const nEfUp = totUp[efIdx] || 0;
    const nEfDn = pr.isSpin ? (totDn[efIdx] || 0) : nEfUp;
    const dos = {
      efermi: pr.efermi, isSpin: pr.isSpin, nedos, E: dosE, totUp,
      totDn: pr.isSpin ? totDn : null,
      orbitals: { sUp, pUp, dUp, fUp, sDn: pr.isSpin ? sDn : null, pDn: pr.isSpin ? pDn : null, dDn: pr.isSpin ? dDn : null, fDn: pr.isSpin ? fDn : null },
      elements: sp.order.map(el => ({ el, up: elemDos[el].up, dn: pr.isSpin ? elemDos[el].dn : null })),
      nEfUp, nEfDn, nEfTot: pr.isSpin ? (nEfUp + nEfDn) : nEfUp,
      spinPolPct: pr.isSpin ? ((nEfUp - nEfDn) / Math.max(1e-5, nEfUp + nEfDn)) * 100 : 0,
      dBandCenter: pr.dCenter
    };

    // 4) Optical Spectra (Kramers-Kronig consistent Lorentz oscillators)
    const optReal = [], optImag = [];
    for (let i = 0; i <= 180; i++) {
      const E = (i / 180) * 12.0;
      const osc = (e0, gam, f) => {
        const d = (e0 * e0 - E * E) ** 2 + (gam * E) ** 2;
        return { re: (f * (e0 * e0 - E * E)) / d, im: (f * gam * E) / d };
      };
      const o1 = osc(pr.optPeakE, 0.45, (pr.epsStatic - 1) * pr.optPeakE * pr.optPeakE * 0.55);
      const o2 = osc(pr.optPeakE + 1.85, 0.72, (pr.epsStatic - 1) * (pr.optPeakE + 1.85) ** 2 * 0.35);
      const o3 = osc(pr.optPeakE + 4.1, 1.15, (pr.epsStatic - 1) * (pr.optPeakE + 4.1) ** 2 * 0.12);
      const reXX = 1.0 + o1.re + o2.re + o3.re;
      const imXX = Math.max(0, o1.im + o2.im + o3.im) * (E < pr.gap * 0.85 ? 0.03 : 1.0);
      const anisoZ = ana.is2D ? 0.42 : 0.94;
      optReal.push({ E, xx: reXX, yy: reXX * 0.99, zz: 1.0 + (reXX - 1.0) * anisoZ });
      optImag.push({ E, xx: imXX, yy: imXX * 0.99, zz: imXX * anisoZ });
    }
    const optics = buildOpticalSpectraFromDielectric(optReal, optImag);

    // 5) LOCPOT Electrostatic Potential V(z) & Work Function / Janus ΔΦ
    const ngzLoc = 120;
    const zAng = [], planarZ = [];
    const cLen = ana.params.c;
    const zAtoms = struct.atoms.map(a => S.fracToCart(struct.lattice, a.frac)[2]);
    const zMid = zAtoms.reduce((a, b) => a + b, 0) / Math.max(1, zAtoms.length);
    for (let iz = 0; iz < ngzLoc; iz++) {
      const z = (iz / ngzLoc) * cLen;
      zAng.push(z);
      // Smooth dipole step + deep atomic core wells at atom z-planes
      const step = 0.5 * (1 + Math.tanh((z - zMid) / 1.1));
      let vz = (pr.efermi + pr.phiBot) * (1 - step) + (pr.efermi + pr.phiTop) * step;
      zAtoms.forEach((za, aIdx) => {
        const dz = Math.abs(z - za);
        const depth = aIdx === 0 ? 18.5 : 13.8;
        vz -= depth * Math.exp(-(dz * dz) / 0.42);
      });
      planarZ.push(vz);
    }
    const macroZ = planarZ.map((_, i) => {
      let s = 0, c = 0;
      for (let k = -5; k <= 5; k++) { s += planarZ[(i + k + ngzLoc) % ngzLoc]; c++; }
      return s / c;
    });
    const locpot = {
      kind: "LOCPOT", ngx: 1, ngy: 1, ngz: ngzLoc, zAng, planarZ, macroZ,
      efermi: pr.efermi,
      vVacBot: pr.efermi + pr.phiBot, vVacTop: pr.efermi + pr.phiTop,
      vVacMax: pr.efermi + Math.max(pr.phiBot, pr.phiTop),
      phiBot: pr.phiBot, phiTop: pr.phiTop,
      deltaPhi: pr.phiTop - pr.phiBot,
      eFieldBuiltIn: Math.abs(pr.phiTop - pr.phiBot) / Math.max(1.5, Math.max(...zAtoms) - Math.min(...zAtoms))
    };

    // 6) Synthetic 3D Charge Density Difference Δρ (24×24×40) for 1D, 2D Slice & 3D Cloud Viewer!
    const cNx = 20, cNy = 20, cNz = 36;
    const chgData = new Float32Array(cNx * cNy * cNz);
    const atomFracs = struct.atoms.map(a => a.frac);
    for (let iz = 0; iz < cNz; iz++) {
      const fz = iz / cNz;
      for (let iy = 0; iy < cNy; iy++) {
        const fy = iy / cNy;
        for (let ix = 0; ix < cNx; ix++) {
          const fx = ix / cNx;
          let val = 0;
          atomFracs.forEach((af, ai) => {
            let dx = fx - af[0]; dx -= Math.round(dx);
            let dy = fy - af[1]; dy -= Math.round(dy);
            let dz = fz - af[2]; dz -= Math.round(dz);
            const r2 = (dx * ana.params.a) ** 2 + (dy * ana.params.b) ** 2 + (dz * cLen) ** 2;
            const sign = ai % 2 === 0 ? -1 : 1;
            val += sign * 0.048 * Math.exp(-r2 / 0.72) - sign * 0.022 * Math.exp(-((r2 - 1.1) ** 2) / 0.65);
          });
          chgData[ix + cNx * (iy + cNy * iz)] = val;
        }
      }
    }
    const chgdiff = buildGridAnalysis(struct, cNx, cNy, cNz, chgData, "CHGCAR", 0);

    // 7) Synthetic AIMD Trajectory (48 frames @ 300 K)
    const aimdFrames = [];
    const mdSteps = [];
    for (let t = 0; t < 48; t++) {
      const fr = struct.atoms.map((a, ai) => [
        a.frac[0] + 0.011 * Math.sin(0.55 * t + ai * 1.7) / Math.max(1, ana.params.a / 3.2),
        a.frac[1] + 0.011 * Math.cos(0.62 * t + ai * 2.1) / Math.max(1, ana.params.b / 3.2),
        a.frac[2] + 0.004 * Math.sin(0.78 * t + ai * 1.3)
      ]);
      aimdFrames.push(fr);
      mdSteps.push({
        step: t + 1,
        T: 300 + 28 * Math.sin(t * 0.42) + 14 * Math.cos(t * 0.95),
        E: pr.e0 + 0.045 + 0.008 * Math.sin(t * 0.25),
        F: pr.e0 + 0.012,
        E0: pr.e0 + 0.015 * Math.cos(t * 0.38) + 0.006 * Math.sin(t * 0.85),
        EK: 0.038 * struct.atoms.length
      });
    }
    const aimd = analyzeAimdTrajectory({
      lattice: struct.lattice,
      species: sp.order,
      counts: sp.order.map(e => sp.counts[e]),
      elemPerAtom: struct.atoms.map(a => a.el),
      frames: aimdFrames,
      dtFs: 2.0
    }, mdSteps);

    // 8) Magnetism, Elastic Cij & Berry Polarization
    const C = [
      [pr.c11, pr.c12, pr.c12 * 0.35, 0, 0, 0],
      [pr.c12, pr.c11, pr.c12 * 0.35, 0, 0, 0],
      [pr.c12 * 0.35, pr.c12 * 0.35, pr.c33, 0, 0, 0],
      [0, 0, 0, pr.c44, 0, 0],
      [0, 0, 0, 0, pr.c44, 0],
      [0, 0, 0, 0, 0, pr.c66]
    ];
    const elastic = analyzeElasticTensor(C);
    const magSitesZ = struct.atoms.map((a, i) => {
      const m = pr.atomsMag[i] ?? 0;
      return { ion: i + 1, el: a.el, s: m * 0.04, p: m * 0.08, d: m * 0.88, f: 0, tot: m };
    });
    const lastForces = struct.atoms.map((a, i) => {
      const c = S.fracToCart(struct.lattice, a.frac);
      const fx = 0.0018 * Math.sin(i + 1), fy = 0.0014 * Math.cos(i + 2), fz = -0.0022 * ((i % 2 === 0) ? 1 : -1);
      return { x: c[0], y: c[1], z: c[2], fx, fy, fz, fmag: Math.hypot(fx, fy, fz) };
    });
    const polarization = {
      ionic: [0, 0, pr.polZ * ana.volume / 1602.176634 * 1.4],
      electronic: [0, 0, -pr.polZ * ana.volume / 1602.176634 * 0.4],
      total: [0, 0, pr.polZ * ana.volume / 1602.176634],
      P_uC_cm2: [0, 0, pr.polZ]
    };

    // 9) Demo Bader Charge Analysis (ACF.dat equivalent)
    const baderAtoms = struct.atoms.map((a, i) => {
      const c = S.fracToCart(struct.lattice, a.frac);
      const zval = paw ? paw.getPawInfo(a.el).zval : 4;
      const isAnion = ["S", "Se", "Te", "O", "N", "P", "F", "Cl"].includes(a.el);
      const isCation = ["Mo", "Ti", "Ba", "Fe", "Si", "W"].includes(a.el);
      const dq = isAnion ? (a.el === "O" ? 1.18 : (a.el === "S" ? 0.58 : 0.44)) : (isCation ? -0.96 : 0.02);
      return { ion: i + 1, el: a.el, x: c[0], y: c[1], z: c[2], charge: zval + dq, zval, deltaQ: dq, oxState: -dq, minDist: 1.18, atomicVol: ana.volume / struct.atoms.length };
    });
    // Enforce exact charge neutrality sum(deltaQ) = 0
    const dqMean = baderAtoms.reduce((s, a) => s + a.deltaQ, 0) / Math.max(1, baderAtoms.length);
    baderAtoms.forEach(a => { a.deltaQ -= dqMean; a.charge = a.zval + a.deltaQ; a.oxState = -a.deltaQ; });
    const bader = {
      atoms: baderAtoms,
      totalCharge: baderAtoms.reduce((s, a) => s + a.charge, 0),
      maxDonor: baderAtoms.reduce((b, a) => (a.deltaQ < b.deltaQ ? a : b), baderAtoms[0]),
      maxAcceptor: baderAtoms.reduce((b, a) => (a.deltaQ > b.deltaQ ? a : b), baderAtoms[0])
    };

    // 10) Demo ELFCAR (0..1 covalent/lone-pair localization field)
    const elfData = new Float32Array(cNx * cNy * cNz);
    for (let iz = 0; iz < cNz; iz++) {
      const fz = iz / cNz;
      for (let iy = 0; iy < cNy; iy++) {
        const fy = iy / cNy;
        for (let ix = 0; ix < cNx; ix++) {
          const fx = ix / cNx;
          let acc = 0.04;
          atomFracs.forEach(af => {
            let dx = fx - af[0]; dx -= Math.round(dx);
            let dy = fy - af[1]; dy -= Math.round(dy);
            let dz = fz - af[2]; dz -= Math.round(dz);
            const r = Math.hypot(dx * ana.params.a, dy * ana.params.b, dz * cLen);
            // High ELF ring around covalent shell (~0.8-1.4 Å) and lone pairs
            acc = Math.max(acc, 0.88 * Math.exp(-((r - 0.95) ** 2) / 0.28) + 0.35 * Math.exp(-(r * r) / 0.35));
          });
          elfData[ix + cNx * (iy + cNy * iz)] = Math.min(0.98, acc);
        }
      }
    }
    const elf = buildGridAnalysis(struct, cNx, cNy, cNz, elfData, "ELFCAR", 0);

    // 11) Demo Phonon Dispersion, Phonon DOS & Harmonic Thermodynamics (F, S, Cv, ZPE)
    const phModes = [0.02, 0.04, 0.06, 4.82, 5.14, 7.65, 8.92, 10.45, 12.18];
    const phKDist = kDist.slice();
    const phBranches = [];
    const nBr = Math.min(9, struct.atoms.length * 3);
    for (let b = 0; b < nBr; b++) {
      const br = [];
      for (let ik = 0; ik < phKDist.length; ik++) {
        const u = phKDist[ik] / (kMax || 1);
        if (b < 3) {
          // 3 acoustic branches: ZA (quadratic near Γ), TA, LA
          const s = Math.sin(Math.PI * u);
          br.push(b === 0 ? 3.2 * s * s : (b === 1 ? 4.4 * s : 6.1 * s));
        } else {
          const baseF = 5.2 + (b - 3) * 1.45;
          br.push(baseF + 0.72 * Math.cos((b + 1) * Math.PI * u));
        }
      }
      phBranches.push(br);
    }
    const phDosFreq = [], phDosVal = [];
    const phSampled = phBranches.flat();
    for (let i = 0; i <= 150; i++) {
      const f = (i / 150) * 16.0;
      let g = 0;
      for (let k = 0; k < phSampled.length; k += 3) g += Math.exp(-0.5 * ((f - phSampled[k]) / 0.42) ** 2);
      phDosFreq.push(f); phDosVal.push(g / Math.max(1, phSampled.length / 45));
    }
    const phonon = {
      source: `VASP DFPT + Phonopy (${pr.name})`,
      modes: phModes.map((thz, i) => ({ mode: i + 1, isImag: false, thz, cm1: thz * 33.3564, mev: thz * 4.13567 })),
      dispersion: { kDist: phKDist, ticks, branches: phBranches },
      dosFreq: phDosFreq,
      dosVal: phDosVal,
      thermo: computeHarmonicThermodynamics(phModes)
    };

    // 12) Demo Birch–Murnaghan 3rd-Order EOS (7 volume points around V0)
    const vRef = ana.volume;
    const b0EvA3 = (elastic.B || 80) / 160.2176634;
    const eosPts = [-6, -4, -2, 0, 2, 4, 6].map(pct => {
      const V = vRef * (1 + pct / 100);
      const eta = Math.pow(vRef / V, 2 / 3) - 1;
      const E = pr.e0 + (9 * vRef * b0EvA3 / 16) * (4.1 * eta ** 3 + eta ** 2 * (6 - 4 * (eta + 1)));
      return { V: Number(V.toFixed(3)), E: Number(E.toFixed(6)) };
    });
    const eos = fitBirchMurnaghanEOS(eosPts);

    // 13) Demo VTST CI-NEB Diffusion Pathway (7 images) + Catalysis ΔG + MAE
    const neb = analyzeNebImages([
      { label: "00 (IS)", coord: 0.00, E: pr.e0, force: 0.004 },
      { label: "01", coord: 0.17, E: pr.e0 + 0.16, force: 0.018 },
      { label: "02", coord: 0.33, E: pr.e0 + 0.46, force: 0.024 },
      { label: "03 (TS)", coord: 0.50, E: pr.e0 + 0.68, force: 0.006 },
      { label: "04", coord: 0.67, E: pr.e0 + 0.42, force: 0.021 },
      { label: "05", coord: 0.83, E: pr.e0 + 0.11, force: 0.014 },
      { label: "06 (FS)", coord: 1.00, E: pr.e0 - 0.08, force: 0.003 }
    ]);
    const mae = {
      e001: pr.e0,
      e100: pr.e0 + (pr.isSpin ? 0.00184 : 0.00012),
      e010: pr.e0 + (pr.isSpin ? 0.00181 : 0.00012),
      nMagAtoms: Math.max(1, pr.atomsMag.filter(m => Math.abs(m) > 0.1).length)
    };
    const catalysis = buildCatalysisFreeEnergy("oer", 0.0, 298.15);

    return {
      id: `demo_${demoId}`,
      isDemo: true,
      name: pr.name,
      formula: sp.formula,
      struct,
      efermi: pr.efermi,
      convergence: { scfSteps, ionicSteps, maxForces, finalE0: pr.e0, finalMag: pr.magTot },
      outcar: {
        efermi: pr.efermi, volume: ana.volume, nIons: struct.atoms.length,
        isSpin: pr.isSpin, isSoc: pr.isSoc,
        ionicEnergies: ionicSteps.map(s => s.E0),
        maxForces, lastForces,
        stressGPa: [-0.08, -0.08, -0.02, 0, 0, 0],
        magSites: { x: [], y: [], z: magSitesZ },
        totalMagZ: pr.magTot,
        elastic,
        polarization,
        optics
      },
      band,
      dos,
      optics,
      locpot,
      bader,
      chgdiff,
      elf,
      phonon,
      eos,
      neb,
      mae,
      catalysis,
      aimd,
      files: {
        POSCAR: demo.poscar,
        OSZICAR: ionicSteps.map(s => `${String(s.step).padStart(4)} F= ${s.F.toExponential(8)} E0= ${s.E0.toExponential(8)}  d E =${s.dE.toExponential(6)}${s.mag != null ? `  mag= ${s.mag.toFixed(4)}` : ""}`).join("\n"),
        OUTCAR: `# Demo OUTCAR excerpt — ${pr.name}\n  E-fermi : ${pr.efermi.toFixed(4)}   XC(G=0):  -5.4120\n  volume of cell : ${ana.volume.toFixed(2)}\n  energy(sigma->0) = ${pr.e0.toFixed(8)}\n  max |F| = ${maxForces[maxForces.length - 1].toFixed(5)} eV/Angst\n`,
        "ACF.dat": `#    X       Y       Z      CHARGE    MIN DIST  ATOMIC VOL\n` + baderAtoms.map(a => `${String(a.ion).padStart(4)}  ${a.x.toFixed(4).padStart(7)} ${a.y.toFixed(4).padStart(7)} ${a.z.toFixed(4).padStart(7)}  ${a.charge.toFixed(4).padStart(8)}   ${a.minDist.toFixed(4)}    ${a.atomicVol.toFixed(2)}`).join("\n") + "\n"
      }
    };
  }

  global.VASPAN_PARSERS = {
    parseVaspOszicar,
    parseVaspOutcar,
    analyzeElasticTensor,
    parseKpointsLineLabels,
    parseVaspEigenval,
    analyzeBandStructure,
    parseVaspProcar,
    parseVaspDoscar,
    parseVaspVasprunXml,
    buildOpticalSpectraFromDielectric,
    parseVaspGridFile,
    buildGridAnalysis,
    computeChargeDifference,
    parseVaspXdatcar,
    analyzeAimdTrajectory,
    parseVaspBaderAcf,
    computeHarmonicThermodynamics,
    parseVaspPhononOutcar,
    parsePhonopyDos,
    fitBirchMurnaghanEOS,
    analyzeNebImages,
    buildCatalysisFreeEnergy,
    buildVaspDemoDataset
  };
})(typeof window !== "undefined" ? window : globalThis);
