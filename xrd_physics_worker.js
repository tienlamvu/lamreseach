// ============================================================================
// XRD Kinematical Diffraction & Profile Physics Web Worker (v380)
// Runs 100% off-main-thread for large supercells and multi-phase batches.
// Also exports window.XRD_PHYSICS_ENGINE if loaded directly as fallback.
//
// Physics Features:
//   - Complex structure factor F_hkl = F_re + i*F_im with Waasmaier-Kirfel
//     neutral (Z=1..98) & IUCr Vol. C ionic form factors, wavelength-dependent
//     anomalous dispersion (f', f''), or coherent neutron scattering length b_c
//   - Per-site fractional occupancy & Debye-Waller B_iso thermal motion
//   - Explicit crystallographic systematic-absence & extinction-rule classifier
//   - Automatic 2D DFT vacuum-slab detector (> 8 A gap) + vacuum/GIXRD filters
//   - Zero-point offset, specimen displacement (-2s/R cos theta), LP modes
//     (Bragg-Brentano, configurable 2theta_M monochromator, Transmission,
//      Synchrotron, Debye-Scherrer capillary absorption mu*R, Neutron)
//   - Thompson-Cox-Hastings (TCH) Pseudo-Voigt, Pearson VII, Gaussian,
//     Lorentzian + Caglioti (U,V,W) + Scherrer D_c + Stokes-Wilson microstrain
//     + Finger-Cox-Jephcoat (FCJ) low-angle axial-divergence asymmetry
//   - March-Dollase preferred orientation P_MD(h0, k0, l0; r)
// ============================================================================

(function (globalScope) {
  "use strict";

  if (typeof importScripts === "function" && !globalScope.XRD_SCATTERING_DATA) {
    try {
      importScripts("xrd_scattering_data.js?v=380");
    } catch (_) {
      try { importScripts("/static/xrd_scattering_data.js?v=380"); } catch (__) {}
    }
  }

  function _getSD() {
    return globalScope.XRD_SCATTERING_DATA;
  }

  // Exact Lanczos Gamma approximation for Pearson VII normalization
  function _gammaFn(z) {
    const g = 7;
    const p = [
      0.99999999999980993, 676.5203681218851, -1259.1392167224028,
      771.32342877765313, -176.61502916214059, 12.507343278686905,
      -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7
    ];
    if (z < 0.5) return Math.PI / (Math.sin(Math.PI * z) * _gammaFn(1 - z));
    z -= 1;
    let x = p[0];
    for (let i = 1; i < g + 2; i++) x += p[i] / (z + i);
    const t = z + g + 0.5;
    return Math.sqrt(2 * Math.PI) * Math.pow(t, z + 0.5) * Math.exp(-t) * x;
  }

  // 11-point Gauss-Legendre quadrature nodes & weights on [0, 1] for FCJ asymmetry
  const GL11_X = [
    0.015919880246186955, 0.0819844463366821, 0.1933142836497048,
    0.33787328829809553, 0.5000000000000000, 0.6621267117019045,
    0.8066857163502952, 0.9180155536633179, 0.984080119753813
  ];
  const GL11_W = [
    0.040637194180787235, 0.0903240803474287, 0.13030534820146773,
    0.15617353852000142, 0.1651196775006299, 0.15617353852000142,
    0.13030534820146773, 0.0903240803474287, 0.040637194180787235
  ];

  // --------------------------------------------------------------------------
  // 1. Automatic 2D Layered / DFT Vacuum-Slab Detection (> 8 A gap)
  // --------------------------------------------------------------------------
  function detectVacuumSlab(crystal) {
    if (!crystal || !Array.isArray(crystal.atoms) || !crystal.atoms.length) {
      return { isSlab: false, axis: null, axisIndex: -1, vacuumGapA: 0, slabThicknessA: 0, cellLengthA: 0 };
    }
    const lengths = [crystal.a || 0, crystal.b || 0, crystal.c || 0];
    const axisNames = ["a", "b", "c"];
    let best = { isSlab: false, axis: null, axisIndex: -1, vacuumGapA: 0, slabThicknessA: 0, cellLengthA: 0 };

    for (let ax = 0; ax < 3; ax++) {
      const L = lengths[ax];
      if (!(L >= 10.0)) continue;
      const coords = crystal.atoms.map(at => {
        const v = ax === 0 ? at.x : (ax === 1 ? at.y : at.z);
        let r = v - Math.floor(v);
        if (r < 0) r += 1;
        return r;
      }).sort((u, v) => u - v);

      let maxGapFrac = 0;
      for (let i = 0; i < coords.length - 1; i++) {
        const g = coords[i + 1] - coords[i];
        if (g > maxGapFrac) maxGapFrac = g;
      }
      const wrapGap = 1.0 - coords[coords.length - 1] + coords[0];
      if (wrapGap > maxGapFrac) maxGapFrac = wrapGap;

      const gapA = maxGapFrac * L;
      if (gapA > best.vacuumGapA) {
        best = {
          isSlab: gapA >= 8.0,
          axis: axisNames[ax],
          axisIndex: ax,
          vacuumGapA: gapA,
          slabThicknessA: Math.max(0, L - gapA),
          cellLengthA: L
        };
      }
    }
    return best;
  }

  // --------------------------------------------------------------------------
  // 2. Explicit Systematic Absence & Extinction Rule Classifier
  // --------------------------------------------------------------------------
  function classifyExtinctionReason(h, k, l, spaceGroup, sgIt) {
    const sg = String(spaceGroup || "").trim();
    const hm = sg.replace(/\(\d+\)/g, "").trim();
    const hmNorm = hm.replace(/\s+/g, "").toLowerCase();
    const lat = hm ? hm[0].toUpperCase() : "P";
    const it = Number(sgIt) || (sg.match(/\((\d+)\)/) ? parseInt(sg.match(/\((\d+)\)/)[1], 10) : 0);

    const ah = Math.abs(h), ak = Math.abs(k), al = Math.abs(l);
    const mod2 = n => ((n % 2) + 2) % 2;
    const mod3 = n => ((n % 3) + 3) % 3;
    const mod4 = n => ((n % 4) + 4) % 4;
    const mod6 = n => ((n % 6) + 6) % 6;

    // 1. Lattice Centering Rules
    if (lat === "F") {
      const pH = mod2(h), pK = mod2(k), pL = mod2(l);
      if (!(pH === pK && pK === pL)) return "F-centering (mixed parity)";
    } else if (lat === "I") {
      if (mod2(h + k + l) !== 0) return "I-centering (h+k+l odd)";
    } else if (lat === "C") {
      if (mod2(h + k) !== 0) return "C-centering (h+k odd)";
    } else if (lat === "A") {
      if (mod2(k + l) !== 0) return "A-centering (k+l odd)";
    } else if (lat === "B") {
      if (mod2(h + l) !== 0) return "B-centering (h+l odd)";
    } else if (lat === "R") {
      if (mod3(-h + k + l) !== 0) return "R-centering (-h+k+l ≠ 3n)";
    }

    // 2. Space-group-specific Glide Planes & Screw Axes
    // Fd-3m (No. 227 — Silicon / Diamond / Spinel)
    if (it === 227 || hmNorm.startsWith("fd-3m") || hmNorm.startsWith("fd3m")) {
      const nZero = (h === 0 ? 1 : 0) + (k === 0 ? 1 : 0) + (l === 0 ? 1 : 0);
      if (nZero === 2 && mod4(ah + ak + al) !== 0) return "d-glide / 4₁ screw (h00: h ≠ 4n)";
      if (nZero === 1 && mod4(ah + ak + al) !== 0) return "d-glide (0kl: k+l ≠ 4n)";
      if (mod2(h) === 0 && mod2(k) === 0 && mod2(l) === 0 && mod4(h + k + l) === 2) {
        return "Diamond 8a Wyckoff (h+k+l = 4n+2)";
      }
    }

    // R-3c (No. 167 — Corundum alpha-Al2O3)
    if (it === 167 || hmNorm.startsWith("r-3c")) {
      if (h === 0 && k === 0 && mod6(l) !== 0) return "c-glide + R (00l: l ≠ 6n)";
      if ((k === 0 || h === 0 || h === -k) && mod2(l) !== 0) return "c-glide (h-h0l: l odd)";
    }

    // P6_3/mmc (No. 194 — 2H-MoS2, HCP metals)
    if (it === 194 || hmNorm.includes("63/mmc")) {
      if (h === 0 && k === 0 && mod2(l) !== 0) return "6₃ screw axis (00l: l odd)";
      if ((h === k || h === -2 * k || k === -2 * h) && mod2(l) !== 0) return "c-glide (hhl: l odd)";
    }

    // I4_1/amd (No. 141 — TiO2 Anatase)
    if (it === 141 || hmNorm.includes("41/amd")) {
      if (h === 0 && k === 0 && mod4(l) !== 0) return "4₁ screw axis (00l: l ≠ 4n)";
      if (l === 0 && (mod2(h) !== 0 || mod2(k) !== 0)) return "a-glide (hk0: h,k odd)";
      if (ah === ak && mod4(2 * h + l) !== 0) return "d-glide (hhl: 2h+l ≠ 4n)";
    }

    // P4_2/mnm (No. 136 — TiO2 Rutile)
    if (it === 136 || hmNorm.includes("42/mnm")) {
      if (h === 0 && k === 0 && mod2(l) !== 0) return "4₂ screw axis (00l: l odd)";
      if ((h === 0 || k === 0) && mod2(h + k + l) !== 0) return "n-glide (0kl: k+l odd)";
    }

    // Generic screw/glide heuristics from H-M symbol
    if (h === 0 && k === 0 && l !== 0) {
      if (hmNorm.includes("63") || hmNorm.includes("42") || hmNorm.includes("21")) {
        if (mod2(l) !== 0) return "Screw axis (00l: l odd)";
      }
      if (hmNorm.includes("41") || hmNorm.includes("43")) {
        if (mod4(l) !== 0) return "4₁/4₃ screw axis (00l: l ≠ 4n)";
      }
    }
    if ((h === 0 || k === 0 || l === 0) && hmNorm.includes("c") && mod2(l) !== 0) {
      return "c-glide plane (l odd)";
    }
    if ((h === 0 || k === 0) && hmNorm.includes("n") && mod2(h + k + l) !== 0) {
      return "n-glide plane";
    }
    if ((h === 0 || k === 0 || l === 0) && hmNorm.includes("a") && mod2(h) !== 0) {
      return "a-glide plane";
    }
    if ((h === 0 || k === 0 || l === 0) && hmNorm.includes("b") && mod2(k) !== 0) {
      return "b-glide plane";
    }

    return "Wyckoff / destructive interference";
  }

  // --------------------------------------------------------------------------
  // 3. Lorentz-Polarization, Absorption (Capillary mu*R) & Geometry
  // --------------------------------------------------------------------------
  function calcCapillaryAbsorption(twoThetaDeg, muR) {
    if (!(muR > 1e-5)) return 1.0;
    const tRad = (twoThetaDeg * Math.PI) / 360;
    const sinT = Math.sin(tRad);
    const cosT = Math.cos(tRad);
    // Analytical Sabine / Dwiggins cylindrical capillary transmission factor A*(theta, muR)
    const mr = Math.min(8.0, muR);
    const a0 = 1.0 / (1.0 + 1.56 * mr + 0.72 * mr * mr + 0.08 * mr * mr * mr);
    const a90 = 1.0 / (1.0 + 1.45 * mr + 0.25 * mr * mr);
    return a0 * cosT * cosT + a90 * sinT * sinT;
  }

  function calcLPAndAbsorption(twoThetaDeg, lambda, params) {
    if (params.lpMode === "none") return 1.0;
    const tRad = (twoThetaDeg * Math.PI) / 360;
    const sinT = Math.sin(tRad);
    const cosT = Math.cos(tRad);
    const denom = sinT * sinT * cosT;
    if (denom < 1e-6) return 1.0;

    // Neutron Powder Diffraction has NO X-ray polarization factor (pure Lorentz 1 / (sin^2 theta cos theta))
    if (params.radiationMode === "neutron") {
      const absN = params.lpMode === "debye_scherrer" ? calcCapillaryAbsorption(twoThetaDeg, params.muR || 0) : 1.0;
      return absN / denom;
    }

    const cos2t = Math.cos(2 * tRad);
    const cos2tSq = cos2t * cos2t;
    let pol = (1 + cos2tSq) * 0.5;
    let absFac = 1.0;

    if (params.lpMode === "mono_graphite" || params.lpMode === "mono_custom") {
      const twoTmDeg = Number.isFinite(params.mono2tM) && params.mono2tM > 0
        ? params.mono2tM
        : (2 * Math.asin(Math.min(0.95, lambda / 6.708)) * 180) / Math.PI;
      const cos2tm = Math.cos((twoTmDeg * Math.PI) / 180);
      const cos2tmSq = cos2tm * cos2tm;
      pol = (1 + cos2tmSq * cos2tSq) / (1 + cos2tmSq);
    } else if (params.lpMode === "synchrotron") {
      const P = 0.95;
      pol = P + (1 - P) * cos2tSq;
    } else if (params.lpMode === "transmission") {
      const muT = Math.max(0, Math.min(5, params.muR || 0.35));
      // Symmetric flat-plate transmission: A*(theta) = (1/cos theta) * exp(-mu*t / cos theta) / exp(-mu*t)
      absFac = cosT > 0.15 ? (Math.exp(-muT * (1 / cosT - 1)) / cosT) : 0.1;
    } else if (params.lpMode === "debye_scherrer") {
      absFac = calcCapillaryAbsorption(twoThetaDeg, params.muR || 0);
    }

    return (pol * absFac) / denom;
  }

  // --------------------------------------------------------------------------
  // 4. Thompson-Cox-Hastings (TCH) Pseudo-Voigt, Caglioti, Scherrer & Strain
  // --------------------------------------------------------------------------
  function calcTchParams(twoThetaDeg, params, lambdaUse) {
    const tRad = (twoThetaDeg * Math.PI) / 360;
    const cosT = Math.max(0.05, Math.cos(tRad));
    const tanT = Math.tan(tRad);
    const radToDeg = 180 / Math.PI;

    let hInstG = params.fwhmInst;
    let hInstL = 0;

    if (params.useCaglioti || params.profileShape === "caglioti") {
      const cagliotiSq = Math.max(1e-5, params.u * tanT * tanT + params.v * tanT + params.w);
      const hCag = Math.sqrt(cagliotiSq);
      // Partition instrumental width using base eta mixing so Caglioti + eta remain intuitive
      const eta0 = Math.max(0, Math.min(1, params.eta));
      hInstG = Math.max(0.005, hCag * (1 - 0.45 * eta0));
      hInstL = hCag * (0.55 * eta0);
    } else {
      const eta0 = Math.max(0, Math.min(1, params.eta));
      hInstG = Math.max(0.005, params.fwhmInst * (1 - 0.45 * eta0));
      hInstL = params.fwhmInst * (0.55 * eta0);
    }

    // Scherrer crystallite size broadening (Lorentzian component, K = 0.9)
    const hSizeL = params.sizeNm > 0
      ? radToDeg * (0.9 * lambdaUse) / (10.0 * params.sizeNm * cosT)
      : 0;

    // Stokes-Wilson microstrain broadening (Gaussian component, beta_eps = 4 * eps * tan(theta))
    const hStrainG = params.strainPct > 0
      ? radToDeg * 4.0 * (params.strainPct / 100.0) * tanT
      : 0;

    const hG = Math.sqrt(hInstG * hInstG + hStrainG * hStrainG);
    const hL = hInstL + hSizeL;

    // Exact Thompson-Cox-Hastings (1987) 5th-order mixing approximation
    const g2 = hG * hG, g3 = g2 * hG, g4 = g3 * hG, g5 = g4 * hG;
    const l2 = hL * hL, l3 = l2 * hL, l4 = l3 * hL, l5 = l4 * hL;
    const H = Math.max(0.012, Math.pow(
      g5 + 2.69269 * g4 * hL + 2.42843 * g3 * l2 + 4.47163 * g2 * l3 + 0.07842 * hG * l4 + l5,
      0.2
    ));
    const q = Math.min(1, Math.max(0, hL / H));
    let etaTch = 1.36603 * q - 0.47719 * q * q + 0.11116 * q * q * q;
    etaTch = Math.max(0, Math.min(1, etaTch));

    if (params.profileShape === "gaussian") etaTch = 0;
    else if (params.profileShape === "lorentzian") etaTch = 1;

    return { H, hG, hL, eta: etaTch };
  }

  function evalProfileFwhm(twoThetaDeg, params, lambdaUse) {
    return calcTchParams(twoThetaDeg, params, lambdaUse).H;
  }

  // Evaluate symmetric normalized profile kernel at offset dx = (2theta - center)
  function _evalSymKernel(dx, H, eta, shape, pearsonM, pearsonCm, pearsonAlpha) {
    if (shape === "pearson7") {
      const u = dx / H;
      return (pearsonCm / H) * Math.pow(1 + pearsonAlpha * u * u, -pearsonM);
    }
    const u2 = (4 * dx * dx) / (H * H);
    let val = 0;
    if (eta < 0.999) val += ((1 - eta) * 0.9394372786996513 / H) * Math.exp(-Math.LN2 * u2);
    if (eta > 0.001) val += (eta * 0.6366197723675814 / H) / (1 + u2);
    return val;
  }

  // Finger-Cox-Jephcoat (1994) axial-divergence asymmetric profile at 2theta for peak centered at center2t
  // Uses exact umbrella convolution over [phi_min, center2t] via 9-point Gauss-Legendre quadrature
  function _buildFcjKernelSamples(center2t, sl, hl) {
    if (!(center2t > 1.0 && center2t < 82.0)) return null;
    const rad = Math.PI / 180;
    const c2t = Math.cos(center2t * rad);
    const sumSH = Math.max(0.002, sl + hl);
    const diffSH = Math.abs(sl - hl);
    const cosPhiMin = Math.min(0.999999, c2t * Math.sqrt(1 + sumSH * sumSH));
    const phiMin = Math.acos(cosPhiMin) / rad;
    const span = center2t - phiMin;
    if (!(span > 0.005)) return null;

    const cosPhiInf = Math.min(0.999999, c2t * Math.sqrt(1 + diffSH * diffSH));
    const phiInf = Math.acos(cosPhiInf) / rad;
    const nodes = [];
    let wSum = 0;
    for (let i = 0; i < GL11_X.length; i++) {
      const phi = phiMin + GL11_X[i] * span;
      const cPhi = Math.cos(phi * rad);
      const arg = Math.max(1e-10, (cPhi * cPhi) / (c2t * c2t) - 1.0);
      const zVal = Math.sqrt(arg);
      let wAx = 0;
      if (phi >= phiInf) {
        wAx = (2 * Math.min(sl, hl)) / Math.max(1e-5, zVal);
      } else {
        wAx = Math.max(0, (sumSH - zVal) / Math.max(1e-5, zVal));
      }
      const wQuad = wAx * GL11_W[i];
      if (wQuad > 0) {
        nodes.push({ phi, w: wQuad });
        wSum += wQuad;
      }
    }
    if (wSum <= 0 || !nodes.length) return null;
    for (let i = 0; i < nodes.length; i++) nodes[i].w /= wSum;
    return { nodes, span };
  }

  function _canonicalRepScore(h, k, l) {
    const nPos = (h >= 0 ? 1 : 0) + (k >= 0 ? 1 : 0) + (l >= 0 ? 1 : 0);
    const nNonZeroPos = (h > 0 ? 1 : 0) + (k > 0 ? 1 : 0) + (l > 0 ? 1 : 0);
    const ah = Math.abs(h), ak = Math.abs(k), al = Math.abs(l);
    const descOrder = (ah >= ak ? 5000 : 0) + (ak >= al ? 2500 : 0) + (h >= k ? 500 : 0) + (k >= l ? 250 : 0);
    return nPos * 1e6 + nNonZeroPos * 1e5 + descOrder + ah * 40 + ak * 10 + h * 4 + k * 2 + l;
  }

  // --------------------------------------------------------------------------
  // 5. Full Kinematical Diffraction Kernel
  // --------------------------------------------------------------------------
  function simulateXrdCrystal(crystal, params) {
    const SD = _getSD();
    if (!crystal || !crystal.recip || !crystal.atoms || !crystal.atoms.length || !SD) return null;

    const { b1, b2, b3 } = crystal.recip;
    const isNeutron = params.radiationMode === "neutron";
    const useIonic = !isNeutron && params.useIonic !== false;
    const useAnom = !isNeutron && params.useAnomalous !== false;
    const slabInfo = detectVacuumSlab(crystal);
    const slabMode = slabInfo.isSlab ? (params.slabMode || "off") : "off";

    const minT = Math.max(0.5, params.twoThetaMin - 3.5);
    const maxT = Math.min(176, params.twoThetaMax + 3.5);
    const sMax = Math.sin((maxT * Math.PI) / 360) / params.lambda1;
    const sMin = Math.sin((minT * Math.PI) / 360) / params.lambda1;
    const invDmax = 2 * sMax;
    const invDmin = 2 * sMin;
    const dMin = 1 / Math.max(1e-6, invDmax);

    // Exact Cauchy-Schwarz Miller bounds: |h| <= |a1| / d_min
    let hMax = Math.min(40, Math.ceil(crystal.a * invDmax) + 1);
    let kMax = Math.min(40, Math.ceil(crystal.b * invDmax) + 1);
    let lMax = Math.min(40, Math.ceil(crystal.c * invDmax) + 1);
    while ((2 * hMax + 1) * (2 * kMax + 1) * (2 * lMax + 1) > 280000) {
      if (hMax >= kMax && hMax >= lMax && hMax > 6) hMax--;
      else if (kMax >= lMax && kMax > 6) kMax--;
      else if (lMax > 6) lMax--;
      else break;
    }

    // Group atoms by (species/ion + per-site B_iso) for blazing fast inner F_hkl loop
    const speciesGroups = new Map();
    let sumScatPower = 0;
    for (let idx = 0; idx < crystal.atoms.length; idx++) {
      const at = crystal.atoms[idx];
      const occ = Number.isFinite(at.occ) ? at.occ : 1.0;
      if (occ <= 0) continue;
      const el = SD.cleanElementSymbol(at.element);
      const ionKey = useIonic ? SD.normalizeIonSymbol(at.ionSymbol || at.type_symbol || "") : null;
      const speciesKey = ionKey || el;
      const bUse = (at.bSite !== null && at.bSite !== undefined && Number.isFinite(at.bSite)) ? at.bSite : params.bIso;

      const scat0 = isNeutron ? Math.abs(SD.getNeutronScatteringLength(at.element)) : SD.evalFormFactor(speciesKey, 0, useIonic);
      sumScatPower += scat0 * occ;

      const grpKey = `${speciesKey}|${el}|${bUse.toFixed(4)}`;
      if (!speciesGroups.has(grpKey)) {
        const anom = useAnom ? SD.getAnomalousDispersion(el, params.lambda1) : { fp: 0, fpp: 0 };
        const bc = isNeutron ? SD.getNeutronScatteringLength(at.element) : 0;
        speciesGroups.set(grpKey, {
          el,
          speciesKey,
          b: bUse,
          fp: anom.fp,
          fpp: anom.fpp,
          bc,
          sites: []
        });
      }
      speciesGroups.get(grpKey).sites.push({ x: at.x, y: at.y, z: at.z, occ });
    }
    const speciesArr = Array.from(speciesGroups.values());
    const absThresh = Math.max(1e-4, sumScatPower * 1e-4);

    // Preferred orientation vector (March-Dollase)
    const pH = params.prefHkl[0], pK = params.prefHkl[1], pL = params.prefHkl[2];
    const pVec = [
      pH * b1[0] + pK * b2[0] + pL * b3[0],
      pH * b1[1] + pK * b2[1] + pL * b3[1],
      pH * b1[2] + pK * b2[2] + pL * b3[2]
    ];
    const pNorm = Math.sqrt(pVec[0] * pVec[0] + pVec[1] * pVec[1] + pVec[2] * pVec[2]) || 1;
    const applyTexture = Math.abs(params.marchR - 1.0) > 1e-4;
    const rTex = params.marchR;

    // Specimen displacement error coefficient: Delta_2theta = -(2 * s_mm / R_mm) * cos(theta) * (180/pi)
    const dispMm = Number.isFinite(params.displacementMm) ? params.displacementMm : 0;
    const gonioR = Number.isFinite(params.gonioRadiusMm) && params.gonioRadiusMm > 20 ? params.gonioRadiusMm : 240.0;
    const dispCoeffDeg = -(2.0 * dispMm / gonioR) * (180 / Math.PI);

    const twoPi = 2 * Math.PI;
    const radToDeg = 180 / Math.PI;
    const rawVectors = [];
    const families = new Map();
    let suppressedSlabCount = 0;

    for (let h = 0; h <= hMax; h++) {
      for (let k = -kMax; k <= kMax; k++) {
        if (h === 0 && k < 0) continue;
        for (let l = -lMax; l <= lMax; l++) {
          if (h === 0 && k === 0 && l <= 0) continue;

          // 2D Vacuum-Slab reflection filter (optional)
          if (slabMode !== "off") {
            const idxArr = [h, k, l];
            const vIdx = idxArr[slabInfo.axisIndex];
            const otherNonZero = (slabInfo.axisIndex === 0 ? (k !== 0 || l !== 0)
              : (slabInfo.axisIndex === 1 ? (h !== 0 || l !== 0) : (h !== 0 || k !== 0)));
            if (slabMode === "suppress_vacuum" && !otherNonZero && vIdx !== 0) {
              suppressedSlabCount++;
              continue;
            }
            if (slabMode === "inplane_gixrd" && vIdx !== 0) {
              suppressedSlabCount++;
              continue;
            }
          }

          const gx = h * b1[0] + k * b2[0] + l * b3[0];
          const gy = h * b1[1] + k * b2[1] + l * b3[1];
          const gz = h * b1[2] + k * b2[2] + l * b3[2];
          const invDSq = gx * gx + gy * gy + gz * gz;
          if (invDSq < invDmin * invDmin * 0.88 || invDSq > invDmax * invDmax * 1.015) continue;

          const invD = Math.sqrt(invDSq);
          const d = 1 / invD;
          const s = 0.5 * invD;
          const s2 = s * s;
          const sinTheta = params.lambda1 * s;
          if (sinTheta <= 0 || sinTheta >= 0.9999) continue;

          // Evaluate complex F(+h) and Friedel mate F(-h)
          let reP = 0, imP = 0, reM = 0, imM = 0;
          for (let g = 0; g < speciesArr.length; g++) {
            const grp = speciesArr[g];
            const dw = Math.exp(-grp.b * s2);
            const fReal = isNeutron ? grp.bc : (SD.evalFormFactor(grp.speciesKey, s, useIonic) + grp.fp);
            const fImag = isNeutron ? 0 : grp.fpp;
            const wr = fReal * dw;
            const wi = fImag * dw;

            let cSum = 0, sSum = 0;
            const sites = grp.sites;
            for (let j = 0; j < sites.length; j++) {
              const st = sites[j];
              const ang = twoPi * (h * st.x + k * st.y + l * st.z);
              cSum += st.occ * Math.cos(ang);
              sSum += st.occ * Math.sin(ang);
            }
            // F(+h) = (wr + i*wi)*(cSum + i*sSum)
            reP += wr * cSum - wi * sSum;
            imP += wr * sSum + wi * cSum;
            // F(-h) = (wr + i*wi)*(cSum - i*sSum)
            reM += wr * cSum + wi * sSum;
            imM += -wr * sSum + wi * cSum;
          }

          const fSqP = reP * reP + imP * imP;
          const fSqM = reM * reM + imM * imM;
          const fSq = 0.5 * (fSqP + fSqM);
          const absF = Math.sqrt(fSq);
          const isExtinct = absF < absThresh;
          const phaseDeg = isExtinct ? 0 : Math.atan2(imP, reP) * radToDeg;

          let texP = 1.0;
          if (applyTexture && !isExtinct) {
            const cosA = Math.min(1, Math.abs(gx * pVec[0] + gy * pVec[1] + gz * pVec[2]) / (invD * pNorm));
            const sin2A = Math.max(0, 1 - cosA * cosA);
            texP = Math.pow(rTex * rTex * cosA * cosA + sin2A / rTex, -1.5);
          }

          const theta1Rad = Math.asin(sinTheta);
          const dispShift1 = dispCoeffDeg * Math.cos(theta1Rad);
          const twoTheta1 = 2 * theta1Rad * radToDeg + params.zeroShift + dispShift1;

          let twoTheta2 = null;
          if (params.lambda2 && params.ka2Ratio > 0 && params.lambda2 * s < 0.9999) {
            const theta2Rad = Math.asin(params.lambda2 * s);
            twoTheta2 = 2 * theta2Rad * radToDeg + params.zeroShift + dispCoeffDeg * Math.cos(theta2Rad);
          }

          // Collect reciprocal vectors for SAED / Reciprocal Lattice Slice (up to |h|,|k|,|l| <= 12)
          if (Math.abs(h) <= 12 && Math.abs(k) <= 12 && Math.abs(l) <= 12) {
            rawVectors.push({
              h, k, l, gx, gy, gz, d, s,
              fRe: reP, fIm: imP, absF, fSq, phaseDeg,
              isExtinct,
              twoTheta1,
              extReason: isExtinct ? classifyExtinctionReason(h, k, l, crystal.spaceGroup, crystal.spaceGroupIt) : ""
            });
          }

          const famKey = params.mergeSym
            ? `${Math.round(d * 1e5)}|${Math.round(absF * 180)}|${isExtinct ? 0 : 1}`
            : `${h}|${k}|${l}`;

          let fam = families.get(famKey);
          if (!fam) {
            fam = {
              h, k, l,
              hkl: `(${h} ${k} ${l})`,
              bestScore: _canonicalRepScore(h, k, l),
              d, q: twoPi * invD, s,
              twoTheta: twoTheta1,
              twoTheta2,
              mult: 0,
              texSum: 0,
              fRe: reP,
              fIm: imP,
              absF, fSq, phaseDeg,
              isExtinct
            };
            families.set(famKey, fam);
          } else {
            const sc = _canonicalRepScore(h, k, l);
            if (sc > fam.bestScore) {
              fam.bestScore = sc;
              fam.h = h; fam.k = k; fam.l = l;
              fam.hkl = `(${h} ${k} ${l})`;
              fam.fRe = reP; fam.fIm = imP; fam.phaseDeg = phaseDeg;
            }
          }
          fam.mult += 2;
          fam.texSum += 2 * texP;
        }
      }
    }

    // Compute physical absolute intensities I_abs = (m * |F|^2 * LP * A* * P_MD / V^2) * 1e4
    const volSq = Math.max(1.0, crystal.volume * crystal.volume);
    const absScale = 1e4 / volSq;
    const allRefs = [];
    let maxInt = 0;
    let allowedCount = 0;
    let extinctCount = 0;

    families.forEach(fam => {
      if (fam.twoTheta < params.twoThetaMin - 0.6 || fam.twoTheta > params.twoThetaMax + 0.6) return;
      const lp = calcLPAndAbsorption(fam.twoTheta, params.lambda1, params);
      const texMean = fam.mult > 0 ? fam.texSum / fam.mult : 1.0;
      const intAbs = fam.isExtinct ? 0 : fam.fSq * fam.texSum * lp * absScale;
      const extReason = fam.isExtinct
        ? classifyExtinctionReason(fam.h, fam.k, fam.l, crystal.spaceGroup, crystal.spaceGroupIt)
        : "";
      if (fam.isExtinct) extinctCount++;
      else {
        allowedCount++;
        if (intAbs > maxInt) maxInt = intAbs;
      }
      allRefs.push({
        h: fam.h, k: fam.k, l: fam.l,
        hkl: fam.hkl,
        d: fam.d,
        q: fam.q,
        s: fam.s,
        twoTheta: fam.twoTheta,
        twoTheta2: fam.twoTheta2,
        mult: fam.mult,
        fRe: fam.fRe,
        fIm: fam.fIm,
        absF: fam.absF,
        phaseDeg: fam.phaseDeg,
        lp,
        texFactor: texMean,
        intAbs,
        intRaw: intAbs,
        irel: 0,
        isExtinct: fam.isExtinct,
        extReason
      });
    });

    if (maxInt <= 0) maxInt = 1;
    for (let i = 0; i < allRefs.length; i++) {
      const r = allRefs[i];
      r.irel = r.isExtinct ? 0 : (r.intAbs / maxInt) * 100.0;
    }
    allRefs.sort((a, b) => a.twoTheta - b.twoTheta);

    // Evaluate continuous 1D diffraction profile
    const nPts = Math.min(30000, Math.floor((params.twoThetaMax - params.twoThetaMin) / params.step) + 1);
    const xs2t = new Float64Array(nPts);
    const ysRaw = new Float64Array(nPts);
    for (let i = 0; i < nPts; i++) xs2t[i] = params.twoThetaMin + i * params.step;

    const invStep = 1 / params.step;
    const shape = params.profileShape || "tch_pvoigt";
    const pearsonM = Math.max(1.0, Math.min(20.0, Number(params.pearsonM) || 2.0));
    const pearsonAlpha = 4 * (Math.pow(2, 1 / pearsonM) - 1);
    const pearsonCm = shape === "pearson7"
      ? (2 * Math.sqrt(Math.pow(2, 1 / pearsonM) - 1) * _gammaFn(pearsonM)) / (Math.sqrt(Math.PI) * _gammaFn(pearsonM - 0.5))
      : 1;
    const useFcj = Boolean(params.fcjAsym);
    const fcjSL = Math.max(0.002, Math.min(0.08, Number(params.fcjSL) || 0.022));
    const fcjHL = Math.max(0.002, Math.min(0.08, Number(params.fcjHL) || 0.022));

    const addPeakToGrid = (center2t, areaWeight, lambdaUse) => {
      if (!(areaWeight > 0)) return;
      const tch = calcTchParams(center2t, params, lambdaUse);
      const H = tch.H;
      const eta = tch.eta;
      const fcj = (useFcj && center2t < 65.0) ? _buildFcjKernelSamples(center2t, fcjSL, fcjHL) : null;
      const wingMult = (shape === "pearson7" || eta > 0.05) ? 14 : 5.5;
      const halfWin = H * wingMult + (fcj ? fcj.span * 1.4 : 0);

      const i0 = Math.max(0, Math.floor((center2t - halfWin - params.twoThetaMin) * invStep));
      const i1 = Math.min(nPts - 1, Math.ceil((center2t + halfWin - params.twoThetaMin) * invStep));

      if (fcj) {
        const nodes = fcj.nodes;
        const nNodes = nodes.length;
        for (let i = i0; i <= i1; i++) {
          const x = xs2t[i];
          let sum = 0;
          for (let q = 0; q < nNodes; q++) {
            sum += nodes[q].w * _evalSymKernel(x - nodes[q].phi, H, eta, shape, pearsonM, pearsonCm, pearsonAlpha);
          }
          ysRaw[i] += areaWeight * sum;
        }
      } else {
        for (let i = i0; i <= i1; i++) {
          ysRaw[i] += areaWeight * _evalSymKernel(xs2t[i] - center2t, H, eta, shape, pearsonM, pearsonCm, pearsonAlpha);
        }
      }
    };

    for (let idx = 0; idx < allRefs.length; idx++) {
      const r = allRefs[idx];
      if (r.isExtinct || r.intAbs <= 0) continue;
      if (params.lambda2 && params.ka2Ratio > 0 && r.twoTheta2 !== null) {
        const f1 = 1 / (1 + params.ka2Ratio);
        const f2 = params.ka2Ratio / (1 + params.ka2Ratio);
        addPeakToGrid(r.twoTheta, r.intAbs * f1, params.lambda1);
        addPeakToGrid(r.twoTheta2, r.intAbs * f2, params.lambda2);
      } else {
        addPeakToGrid(r.twoTheta, r.intAbs, params.lambda1);
      }
    }

    let yPeakMax = 0;
    for (let i = 0; i < nPts; i++) if (ysRaw[i] > yPeakMax) yPeakMax = ysRaw[i];
    const ysNorm = new Float64Array(nPts);
    const scaleOut = yPeakMax > 0 ? 100.0 / yPeakMax : 1;
    for (let i = 0; i < nPts; i++) ysNorm[i] = ysRaw[i] * scaleOut;

    const allowedRefs = allRefs.filter(r => !r.isExtinct);
    let topPeak = null;
    for (let i = 0; i < allowedRefs.length; i++) {
      if (!topPeak || allowedRefs[i].irel > topPeak.irel) topPeak = allowedRefs[i];
    }

    return {
      params,
      allRefs,
      allowedRefs,
      extinctCount,
      allowedCount,
      topPeak,
      rawVectors,
      xs2t,
      ysRaw,
      ysNorm,
      yPeakMax,
      dMin,
      slabInfo,
      suppressedSlabCount
    };
  }

  const ENGINE_API = {
    simulateXrdCrystal,
    detectVacuumSlab,
    classifyExtinctionReason,
    calcLPAndAbsorption,
    calcCapillaryAbsorption,
    calcTchParams,
    evalProfileFwhm
  };

  // Dedicated Web Worker Message Handler
  if (typeof WorkerGlobalScope !== "undefined" && globalScope instanceof WorkerGlobalScope) {
    globalScope.onmessage = function (ev) {
      const msg = ev.data || {};
      if (msg.type === "simulate_batch") {
        const jobId = msg.jobId;
        const cases = Array.isArray(msg.cases) ? msg.cases : [];
        const params = msg.params;
        const results = [];
        const transferables = [];

        try {
          for (let i = 0; i < cases.length; i++) {
            const c = cases[i];
            globalScope.postMessage({
              type: "progress",
              jobId,
              done: i,
              total: cases.length,
              currentName: c.name || c.crystal?.formula || "Crystal"
            });
            const sim = simulateXrdCrystal(c.crystal, params);
            if (sim) {
              transferables.push(sim.xs2t.buffer, sim.ysRaw.buffer, sim.ysNorm.buffer);
            }
            results.push({ id: c.id, sim });
          }
          globalScope.postMessage({ type: "result", jobId, results }, transferables);
        } catch (err) {
          globalScope.postMessage({
            type: "error",
            jobId,
            message: err && err.message ? err.message : String(err)
          });
        }
      }
    };
  } else {
    globalScope.XRD_PHYSICS_ENGINE = ENGINE_API;
  }
})(typeof self !== "undefined" ? self : (typeof window !== "undefined" ? window : globalThis));
