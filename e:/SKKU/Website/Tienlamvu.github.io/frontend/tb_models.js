// ============================================================================
// Tight-Binding Suite — 12 Curated Built-In Benchmark & Research Models (v403)
// + Visual Crystal-to-TB Slater-Koster Builder + Model JSON / PythTB Exporters
//
// Models:
//   Foundational LCAO (Mervyn Roy / Ashcroft & Mermin):
//     1. chain_1d_s       — 1D Single s-Band Chain (BW = 4|gamma|)
//     2. rect_2d_s        — 2D Rectangular / Square s-Band Lattice (BW = 4|ga|+4|gb|)
//     3. fcc_3d_s         — 3D FCC s-Band Crystal (12 NN, Gamma-X-W-K-Gamma-L)
//     4. ssh_1d           — 1D Trans-Polyacetylene / SSH Dimerized Chain
//     5. graphene_pz      — Graphene pz (1st & 2nd NN + h-BN mass Delta + optional S0)
//     6. graphene_sp3     — Graphene 8-Band Orthogonal sp3 (Popov et al. PRB 70, 115407)
//   Advanced 2D Materials, Semiconductors & Topological Models:
//     7. tmd_3band        — Monolayer TMD / Janus TMD 3-Band d-Orbital + SOC/Rashba/Mz (Liu et al. PRB 88, 085433)
//     8. bilayer_graphene — AB-Stacked Bilayer Graphene (gamma0,1,3,4 + interlayer E_z bias)
//     9. silicon_sp3s     — Bulk Silicon / GaAs Diamond-Zincblende sp3s* (Vogl et al. 1983)
//    10. haldane          — Haldane Chern Insulator (t1, t2*exp(i*phi), M -> C = +/-1, 0)
//    11. kane_mele        — Kane-Mele Quantum Spin Hall Insulator (lambda_SO, Rashba, M)
//    12. kagome_lieb      — Kagome & Lieb Exact Flat-Band Lattices
// ============================================================================

(function (global) {
  "use strict";

  const TMD_PRESETS = {
    MoS2:  { label: "MoS₂ (GGA)",  a: 3.190, eps1: 1.046, eps2: 2.104, t0: -0.184, t1: 0.401, t2: 0.507, t11: 0.218, t12: 0.338, t22: 0.057, lambdaSoc: 0.073, deltaC: -0.003 },
    WS2:   { label: "WS₂ (GGA)",   a: 3.191, eps1: 1.130, eps2: 2.275, t0: -0.206, t1: 0.567, t2: 0.536, t11: 0.286, t12: 0.384, t22: -0.061, lambdaSoc: 0.211, deltaC: +0.030 },
    MoSe2: { label: "MoSe₂ (GGA)", a: 3.326, eps1: 0.919, eps2: 2.065, t0: -0.188, t1: 0.317, t2: 0.456, t11: 0.211, t12: 0.290, t22: 0.130, lambdaSoc: 0.091, deltaC: -0.020 },
    WSe2:  { label: "WSe₂ (GGA)",  a: 3.325, eps1: 0.943, eps2: 2.179, t0: -0.207, t1: 0.457, t2: 0.486, t11: 0.263, t12: 0.329, t22: 0.034, lambdaSoc: 0.228, deltaC: +0.037 }
  };

  // Liu et al. PRB 88, 085433 (2013) Table III (GGA TNN 3-Band d-Orbital Parameters: NN + NNN + TNN)
  // + Kormanyos et al. 2D Mater. 2, 022001 (2015) CBM intrinsic Ising SOC deltaC (bright Mo < 0, dark W > 0)
  const TMD_TNN_PRESETS = {
    MoS2:  { eps1: 0.683, eps2: 1.707, t0: -0.146, t1: -0.114, t2: 0.506, t11: 0.085, t12: 0.162, t22: 0.073, r0: 0.060, r1: -0.236, r2: 0.067, r11: 0.016, r22: 0.087, u0: -0.038, u1: 0.046, u2: 0.001, u11: 0.266, u12: -0.176, u22: -0.150, lambdaSoc: 0.073, deltaC: -0.003 },
    WS2:   { eps1: 0.717, eps2: 1.916, t0: -0.152, t1: -0.097, t2: 0.590, t11: 0.047, t12: 0.178, t22: 0.016, r0: 0.069, r1: -0.261, r2: 0.107, r11: -0.003, r22: 0.109, u0: -0.054, u1: 0.045, u2: 0.002, u11: 0.325, u12: -0.206, u22: -0.163, lambdaSoc: 0.211, deltaC: +0.030 },
    MoSe2: { eps1: 0.684, eps2: 1.546, t0: -0.146, t1: -0.130, t2: 0.432, t11: 0.144, t12: 0.117, t22: 0.075, r0: 0.039, r1: -0.209, r2: 0.069, r11: 0.052, r22: 0.060, u0: -0.042, u1: 0.036, u2: 0.008, u11: 0.272, u12: -0.172, u22: -0.150, lambdaSoc: 0.091, deltaC: -0.020 },
    WSe2:  { eps1: 0.728, eps2: 1.655, t0: -0.146, t1: -0.124, t2: 0.507, t11: 0.117, t12: 0.127, t22: 0.015, r0: 0.036, r1: -0.234, r2: 0.107, r11: 0.044, r22: 0.075, u0: -0.061, u1: 0.032, u2: 0.007, u11: 0.329, u12: -0.202, u22: -0.164, lambdaSoc: 0.228, deltaC: +0.037 }
  };

  function makeHexLattice120(a, c = 18.0) {
    return [
      [a, 0, 0],
      [-0.5 * a, 0.5 * Math.sqrt(3) * a, 0],
      [0, 0, c]
    ];
  }

  function mat3Mul(A, B) {
    const C = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 3; j++) {
        C[i][j] = A[i][0] * B[0][j] + A[i][1] * B[1][j] + A[i][2] * B[2][j];
      }
    }
    return C;
  }

  function mat3T(A) {
    return [
      [A[0][0], A[1][0], A[2][0]],
      [A[0][1], A[1][1], A[2][1]],
      [A[0][2], A[1][2], A[2][2]]
    ];
  }

  const MA2Z4_PRESETS = {
    MoSi2N4:   { label: "MoSi₂N₄ (PBE)",        a: 2.910, eps1: 0.920, eps2: 2.150, t0: -0.215, t1: 0.365, t2: 0.495, t11: 0.195, t12: 0.310, t22: 0.045, r0: 0.045, r1: -0.180, r2: 0.055, r11: 0.014, r22: 0.068, lambdaSoc: 0.072, deltaC: -0.005, rashba: 0.000 },
    WSi2N4:    { label: "WSi₂N₄ (PBE+SOC)",     a: 2.912, eps1: 0.985, eps2: 2.340, t0: -0.235, t1: 0.510, t2: 0.530, t11: 0.255, t12: 0.355, t22: -0.045, r0: 0.052, r1: -0.205, r2: 0.085, r11: -0.004, r22: 0.082, lambdaSoc: 0.215, deltaC: +0.025, rashba: 0.000 },
    MoSi2N2P2: { label: "Janus MoSi₂N₂P₂",      a: 3.165, eps1: 0.760, eps2: 1.880, t0: -0.190, t1: 0.315, t2: 0.430, t11: 0.168, t12: 0.270, t22: 0.065, r0: 0.036, r1: -0.155, r2: 0.048, r11: 0.022, r22: 0.055, lambdaSoc: 0.078, deltaC: -0.014, rashba: 0.009 },
    WSi2N2P2:  { label: "Janus WSi₂N₂P₂ (SOC)", a: 3.168, eps1: 0.810, eps2: 2.020, t0: -0.205, t1: 0.440, t2: 0.465, t11: 0.218, t12: 0.305, t22: 0.012, r0: 0.042, r1: -0.175, r2: 0.070, r11: 0.008, r22: 0.064, lambdaSoc: 0.220, deltaC: +0.032, rashba: 0.016 }
  };

  const PEROVSKITE_PRESETS = {
    SrTiO3: { label: "SrTiO₃ (d⁰ Insulator)", a: 3.905, eO: -3.20, eT2g: 0.60, eEg: 2.15, Vpd_s: -2.20, Vpd_p: 1.15, Vpp_s: 0.55, Vpp_p: -0.15, filling: 9 },
    BaTiO3: { label: "BaTiO₃ (Ferroelectric)", a: 4.000, eO: -3.10, eT2g: 0.55, eEg: 2.05, Vpd_s: -2.05, Vpd_p: 1.05, Vpp_s: 0.50, Vpp_p: -0.14, filling: 9 },
    SrVO3:  { label: "SrVO₃ (d¹ Metal)",       a: 3.842, eO: -4.10, eT2g: 0.00, eEg: 1.85, Vpd_s: -2.35, Vpd_p: 1.25, Vpp_s: 0.60, Vpp_p: -0.16, filling: 10 }
  };

  const ZB_PRESETS = {
    Si: {
      label: "Bulk Silicon (Fd-3m)", a: 5.431,
      esA: -4.20, epA: 1.715, estA: 6.685,
      esC: -4.20, epC: 1.715, estC: 6.685,
      Vss_s: -2.075, Vsp_s: 2.4808, Vps_s: 2.4808,
      Vpp_s: 2.71625, Vpp_p: -0.715, Vsp_star: 2.3274
    },
    GaAs: {
      label: "Bulk GaAs (F-43m)", a: 5.653,
      esA: -8.3431, epA: 1.0414, estA: 8.5914,
      esC: -2.6569, epC: 3.6686, estC: 6.7386,
      Vss_s: -1.6128, Vsp_s: 1.9400, Vps_s: 2.5044,
      Vpp_s: 2.9665, Vpp_p: -0.7850, Vsp_star: 2.0968
    }
  };

  // Canonical high-symmetry k-paths per crystal family
  const KPATHS = {
    chain1d: [
      { label: "-X", k: [-0.5, 0, 0] },
      { label: "Γ",  k: [0, 0, 0] },
      { label: "X",  k: [0.5, 0, 0] }
    ],
    rect2d: [
      { label: "Γ", k: [0, 0, 0] },
      { label: "X", k: [0.5, 0, 0] },
      { label: "M", k: [0.5, 0.5, 0] },
      { label: "Y", k: [0, 0.5, 0] },
      { label: "Γ", k: [0, 0, 0] }
    ],
    // Standard crystallographic γ = 120° hexagonal basis (CASTEP, VASP, Materials Studio, SeekPath):
    //   a1 = a(1, 0), a2 = a(-1/2, √3/2)  =>  b1 = (2π/a)(1, 1/√3), b2 = (2π/a)(0, 2/√3) [60°]
    //   K = (1/3, 1/3, 0),  K' = (-1/3, -1/3, 0) ≡ (2/3, -1/3, 0),  M = (1/2, 0, 0)
    hex2d_valley: [
      { label: "K'", k: [-1 / 3, -1 / 3, 0] },
      { label: "Γ",  k: [0, 0, 0] },
      { label: "M",  k: [0.5, 0, 0] },
      { label: "K",  k: [1 / 3, 1 / 3, 0] },
      { label: "Γ",  k: [0, 0, 0] }
    ],
    hex2d_std: [
      { label: "Γ", k: [0, 0, 0] },
      { label: "M", k: [0.5, 0, 0] },
      { label: "K", k: [1 / 3, 1 / 3, 0] },
      { label: "Γ", k: [0, 0, 0] }
    ],
    // Alternate γ = 60° hexagonal basis (used only if an imported DFT crystal uses γ = 60°)
    hex2d_valley_60: [
      { label: "K'", k: [-1 / 3, 1 / 3, 0] },
      { label: "Γ",  k: [0, 0, 0] },
      { label: "M",  k: [0.5, 0, 0] },
      { label: "K",  k: [1 / 3, -1 / 3, 0] },
      { label: "Γ",  k: [0, 0, 0] }
    ],
    fcc3d: [
      { label: "Γ", k: [0, 0, 0] },
      { label: "X", k: [0.5, 0, 0.5] },
      { label: "W", k: [0.5, 0.25, 0.75] },
      { label: "K", k: [0.375, 0.375, 0.75] },
      { label: "Γ", k: [0, 0, 0] },
      { label: "L", k: [0.5, 0.5, 0.5] }
    ],
    cubic3d: [
      { label: "Γ", k: [0, 0, 0] },
      { label: "X", k: [0.5, 0, 0] },
      { label: "M", k: [0.5, 0.5, 0] },
      { label: "Γ", k: [0, 0, 0] },
      { label: "R", k: [0.5, 0.5, 0.5] },
      { label: "X", k: [0.5, 0, 0] }
    ]
  };

  function makeHexLattice(a, c = 16.0) {
    // Standard 60-deg hexagonal lattice: a1=(a,0,0), a2=(a/2, sqrt(3)a/2, 0)
    // Reciprocal vectors: b1=(2pi/a)(1, -1/sqrt(3)), b2=(2pi/a)(0, 2/sqrt(3))
    // Dirac K points sit at frac (1/3, 1/3) and (-1/3, -1/3) -> wait! Let's check:
    //   1 + e^{i k.a1} + e^{i k.a2} = 0 when k.a1 = 2pi/3 and k.a2 = -2pi/3 (i.e. kf = (1/3, -1/3))!
    //   Let's check K = (1/3)b1 - (1/3)b2 = (2pi/a)(1/3, -1/sqrt(3)) -> |K| = 4pi/(3a).
    //   And K' = (-1/3, 1/3) = -K!
    return [
      [a, 0, 0],
      [0.5 * a, 0.5 * Math.sqrt(3) * a, 0],
      [0, 0, c]
    ];
  }

  // ---- All 12 Built-In Model Definitions ----
  const MODELS = [
    // 1. 1D Single s-Band Chain
    {
      id: "chain_1d_s",
      category: "Foundational LCAO",
      name: "1D Single s-Band Chain",
      shortName: "1D s-Band Chain",
      dim: 1,
      formula: "E(k) = ε_{s} + 2γ cos(k a_{0})",
      formulaLatex: "E(k) = \\varepsilon_s + 2\\gamma\\cos(k a_0)",
      reference: "M. Roy, The Tight Binding Method (Eq. 15); Ashcroft & Mermin Ch. 10",
      description: "Fundamental 1D monoatomic chain with nearest-neighbor s-orbital overlap γ. Bandwidth is exactly 4|γ|.",
      defaultKPath: KPATHS.chain1d,
      params: [
        { key: "a",     label: "Lattice constant a₀ (Å)", min: 2.0,  max: 10.0, step: 0.1,  val: 4.0 },
        { key: "eps_s", label: "On-site energy ε_s (eV)", min: -4.0, max: 4.0,  step: 0.1,  val: 0.0 },
        { key: "gamma", label: "NN hopping γ (eV)",       min: -3.0, max: 3.0,  step: 0.05, val: -1.0 },
        { key: "gamma2",label: "2nd-NN hopping γ₂ (eV)",  min: -1.0, max: 1.0,  step: 0.05, val: 0.0 }
      ],
      build(p, extra) {
        const a = p.a;
        const hoppings = [
          { a: 0, b: 0, R: [1, 0, 0], re: p.gamma, im: 0, addHermitian: true }
        ];
        if (Math.abs(p.gamma2) > 1e-9) {
          hoppings.push({ a: 0, b: 0, R: [2, 0, 0], re: p.gamma2, im: 0, addHermitian: true });
        }
        return {
          dim: 1,
          lattice: [[a, 0, 0], [0, 8, 0], [0, 0, 8]],
          sites: [{ species: "H", label: "A", sublattice: "A", frac: [0, 0, 0], orbitals: [{ orb: "s", onsite: p.eps_s }] }],
          hoppings,
          defaultFilling: 1,
          ...extra
        };
      }
    },

    // 2. 2D Rectangular / Square s-Band Lattice
    {
      id: "rect_2d_s",
      category: "Foundational LCAO",
      name: "2D Rectangular / Square s-Band Lattice",
      shortName: "2D Rectangular s-Band",
      dim: 2,
      formula: "E(k_{x}, k_{y}) = ε_{s} + 2γ_{a} cos(k_{x} a) + 2γ_{b} cos(k_{y} b)",
      formulaLatex: "E(k_x, k_y) = \\varepsilon_s + 2\\gamma_a\\cos(k_x a) + 2\\gamma_b\\cos(k_y b)",
      reference: "M. Roy, The Tight Binding Method (Eq. 16, Figs. 3–5)",
      description: "Anisotropic 2D rectangular s-band lattice. Defaults match Roy Fig. 4 (a=10 Å, b=5 Å, γ_a=0.5, γ_b=1.0, ε_s=2 eV → exact BW = 6.000 eV).",
      defaultKPath: KPATHS.rect2d,
      params: [
        { key: "a",     label: "Lattice a (Å)",           min: 2.5,  max: 12.0, step: 0.25, val: 10.0 },
        { key: "b",     label: "Lattice b (Å)",           min: 2.5,  max: 12.0, step: 0.25, val: 5.0 },
        { key: "eps_s", label: "On-site energy ε_s (eV)", min: -4.0, max: 4.0,  step: 0.1,  val: 2.0 },
        { key: "ga",    label: "Hopping γ(a) along x (eV)",min: -3.0, max: 3.0, step: 0.05, val: 0.5 },
        { key: "gb",    label: "Hopping γ(b) along y (eV)",min: -3.0, max: 3.0, step: 0.05, val: 1.0 }
      ],
      build(p, extra) {
        return {
          dim: 2,
          lattice: [[p.a, 0, 0], [0, p.b, 0], [0, 0, 12]],
          sites: [{ species: "Cu", label: "A", sublattice: "A", frac: [0, 0, 0], orbitals: [{ orb: "s", onsite: p.eps_s }] }],
          hoppings: [
            { a: 0, b: 0, R: [1, 0, 0], re: p.ga, im: 0, addHermitian: true },
            { a: 0, b: 0, R: [0, 1, 0], re: p.gb, im: 0, addHermitian: true }
          ],
          rashbaBonds: [
            { siteA: 0, siteB: 0, R: [1, 0, 0], addHermitian: true },
            { siteA: 0, siteB: 0, R: [0, 1, 0], addHermitian: true }
          ],
          defaultFilling: 1,
          ...extra
        };
      }
    },

    // 3. 3D FCC s-Band Crystal
    {
      id: "fcc_3d_s",
      category: "Foundational LCAO",
      name: "3D FCC s-Band Crystal (12 NN)",
      shortName: "3D FCC s-Band",
      dim: 3,
      formula: "E(k) = ε_{s} + 4γ [cos(k_{x}a/2)cos(k_{y}a/2) + cyc.]",
      formulaLatex: "E(\\mathbf{k}) = \\varepsilon_s + 4\\gamma\\left[\\cos\\tfrac{k_x a}{2}\\cos\\tfrac{k_y a}{2} + \\cos\\tfrac{k_y a}{2}\\cos\\tfrac{k_z a}{2} + \\cos\\tfrac{k_z a}{2}\\cos\\tfrac{k_x a}{2}\\right]",
      reference: "M. Roy, The Tight Binding Method (Eq. 17)",
      description: "3D face-centered cubic monoatomic s-band crystal with 12 nearest neighbors at |τ| = a/√2 and exact bandwidth 16|γ|.",
      defaultKPath: KPATHS.fcc3d,
      params: [
        { key: "a",     label: "Cubic lattice a (Å)",     min: 3.0,  max: 6.5, step: 0.05, val: 4.05 },
        { key: "eps_s", label: "On-site energy ε_s (eV)", min: -4.0, max: 4.0, step: 0.1,  val: 0.0 },
        { key: "gamma", label: "NN hopping γ (eV)",       min: -2.0, max: 2.0, step: 0.05, val: -0.5 }
      ],
      build(p, extra) {
        const h = 0.5 * p.a;
        // Primitive FCC vectors: a1=(0,h,h), a2=(h,0,h), a3=(h,h,0)
        // 6 independent NN pairs (with +R and -R giving all 12 NN vectors (±h,±h,0), etc.):
        const nnR = [[1, 0, 0], [0, 1, 0], [0, 0, 1], [1, -1, 0], [0, 1, -1], [1, 0, -1]];
        return {
          dim: 3,
          lattice: [[0, h, h], [h, 0, h], [h, h, 0]],
          sites: [{ species: "Al", label: "FCC", sublattice: "A", frac: [0, 0, 0], orbitals: [{ orb: "s", onsite: p.eps_s }] }],
          hoppings: nnR.map(R => ({ a: 0, b: 0, R, re: p.gamma, im: 0, addHermitian: true })),
          defaultFilling: 1,
          ...extra
        };
      }
    },

    // 4. 1D Trans-Polyacetylene / SSH Model
    {
      id: "ssh_1d",
      category: "Foundational LCAO",
      name: "1D Trans-Polyacetylene / SSH Chain",
      shortName: "1D SSH / Polyacetylene",
      dim: 1,
      formula: "H_{12}(k) = t_{1} + t_{2} e^{-ika},  diag = ε_{p} ± Δ",
      formulaLatex: "H(k) = \\begin{pmatrix} \\varepsilon_p + \\Delta & t_1 + t_2 e^{-ika} \\\\ t_1 + t_2 e^{ika} & \\varepsilon_p - \\Delta \\end{pmatrix}",
      reference: "Su–Schrieffer–Heeger (1979); M. Roy Sec. 3.7.1 (Eq. 29)",
      description: "2-atom dimerized 1D chain with intracell t₁ and intercell t₂ hoppings. Transitions from trivial (|t₁|>|t₂|) to topological phase (|t₁|<|t₂|) at |t₁|=|t₂|.",
      defaultKPath: KPATHS.chain1d,
      params: [
        { key: "a",      label: "Unit cell a (Å)",         min: 2.0,  max: 10.0, step: 0.1,  val: 2.46 },
        { key: "t1",     label: "Intracell hopping t₁ (eV)", min: -3.0, max: 3.0, step: 0.05, val: -0.80 },
        { key: "t2",     label: "Intercell hopping t₂ (eV)", min: -3.0, max: 3.0, step: 0.05, val: -1.40 },
        { key: "gammaA", label: "NNN same-sublattice γ(a)",  min: -1.0, max: 1.0, step: 0.05, val: 0.0 },
        { key: "delta",  label: "Staggered mass Δ (eV)",     min: -2.0, max: 2.0, step: 0.05, val: 0.0 }
      ],
      build(p, extra) {
        const hoppings = [
          { a: 0, b: 1, R: [0, 0, 0],  re: p.t1, im: 0, addHermitian: true },
          { a: 0, b: 1, R: [-1, 0, 0], re: p.t2, im: 0, addHermitian: true }
        ];
        if (Math.abs(p.gammaA) > 1e-9) {
          hoppings.push({ a: 0, b: 0, R: [1, 0, 0], re: p.gammaA, im: 0, addHermitian: true });
          hoppings.push({ a: 1, b: 1, R: [1, 0, 0], re: p.gammaA, im: 0, addHermitian: true });
        }
        return {
          dim: 1,
          lattice: [[p.a, 0, 0], [0, 8, 0], [0, 0, 8]],
          sites: [
            { species: "C", label: "A", sublattice: "A", frac: [0.0, 0.05, 0], orbitals: [{ orb: "pz", onsite: p.delta }] },
            { species: "C", label: "B", sublattice: "B", frac: [0.46, -0.05, 0], orbitals: [{ orb: "pz", onsite: -p.delta }] }
          ],
          hoppings,
          defaultFilling: 1,
          ...extra
        };
      }
    },

    // 5. Graphene pz (1st & 2nd NN + h-BN mass Delta + optional non-orthogonal overlap S0)
    {
      id: "graphene_pz",
      category: "Foundational LCAO",
      name: "Graphene p_{z} (1st/2nd NN & h-BN Gap)",
      shortName: "Graphene p_{z} / h-BN",
      dim: 2,
      formula: "E_{±}(k) = ±√[Δ^{2} + |t f(k)|^{2}] + t'(|f(k)|^{2} − 3)",
      formulaLatex: "E_{\\pm}(\\mathbf{k}) = \\pm\\sqrt{\\Delta^2 + |t\\,f(\\mathbf{k})|^2} + t'(|f(\\mathbf{k})|^2 - 3)",
      reference: "Wallace (1947); Castro Neto et al., Rev. Mod. Phys. 81, 109 (2009)",
      description: "Honeycomb p_z tight-binding model with massless Dirac fermions at K/K' (Δ=0), h-BN bandgap 2|Δ|, e–h asymmetry t', and optional non-orthogonal overlap s₀.",
      defaultKPath: KPATHS.hex2d_valley,
      params: [
        { key: "a",     label: "Lattice constant a (Å)", min: 2.1,  max: 3.2, step: 0.02, val: 2.46 },
        { key: "t1",    label: "1st-NN hopping t (eV)",  min: -4.0, max: -0.5, step: 0.05, val: -2.70 },
        { key: "t2",    label: "2nd-NN hopping t' (eV)", min: -0.8, max: 0.8, step: 0.02, val: 0.0 },
        { key: "delta", label: "Sublattice mass Δ (eV)", min: 0.0,  max: 3.0, step: 0.05, val: 0.0 },
        { key: "s0",    label: "Overlap integral s₀",    min: 0.0,  max: 0.25, step: 0.01, val: 0.0 }
      ],
      build(p, extra) {
        const is120 = Number(p.hexAngle) !== 60;
        const A = is120 ? makeHexLattice120(p.a, 16.0) : makeHexLattice(p.a, 16.0);
        const fracB = is120 ? [1 / 3, 2 / 3, 0] : [1 / 3, 1 / 3, 0];
        const nnR = is120 ? [[0, 0, 0], [0, -1, 0], [-1, -1, 0]] : [[0, 0, 0], [-1, 0, 0], [0, -1, 0]];
        const nnnR = is120 ? [[1, 0, 0], [0, 1, 0], [1, 1, 0]] : [[1, 0, 0], [0, 1, 0], [1, -1, 0]];
        const hoppings = nnR.map(R => ({ a: 0, b: 1, R, re: p.t1, im: 0, sRe: p.s0, sIm: 0, addHermitian: true }));
        if (Math.abs(p.t2) > 1e-9) {
          nnnR.forEach(R => {
            hoppings.push({ a: 0, b: 0, R, re: p.t2, im: 0, addHermitian: true });
            hoppings.push({ a: 1, b: 1, R, re: p.t2, im: 0, addHermitian: true });
          });
        }
        return {
          dim: 2,
          lattice: A,
          nonOrthogonal: Math.abs(p.s0) > 1e-6,
          sites: [
            { species: p.delta > 0.3 ? "B" : "C", label: "A", sublattice: "A", frac: [0, 0, 0], orbitals: [{ orb: "pz", onsite: p.delta }] },
            { species: p.delta > 0.3 ? "N" : "C", label: "B", sublattice: "B", frac: fracB, orbitals: [{ orb: "pz", onsite: -p.delta }] }
          ],
          hoppings,
          rashbaBonds: nnR.map(R => ({ siteA: 0, siteB: 1, R, addHermitian: true })),
          defaultFilling: 1,
          ...extra
        };
      }
    },

    // 6. Graphene 8-Band Orthogonal sp3 Model (Popov et al. PRB 70, 115407 (2004))
    {
      id: "graphene_sp3",
      category: "Foundational LCAO",
      name: "Graphene 8-Band Orthogonal sp³ (Popov)",
      shortName: "Graphene 8-Band sp³",
      dim: 2,
      formula: "8×8 H(k) = H_{σ}(s, p_{x}, p_{y}) ⊕ H_{π}(p_{z})",
      formulaLatex: "H_{8\\times 8}(\\mathbf{k}) = H_{\\sigma}(s, p_x, p_y) \\oplus H_{\\pi}(p_z)",
      reference: "Popov et al., Phys. Rev. B 70, 115407 (2004); M. Roy Sec. 3.8 (Fig. 9)",
      description: "Full 8-band sp³ Slater–Koster model of graphene. Planar symmetry separates 6 hybridized σ-bands (s, p_x, p_y) from 2 Dirac π-bands (p_z) crossing at K.",
      defaultKPath: KPATHS.hex2d_valley,
      params: [
        { key: "a",     label: "Lattice constant a (Å)", min: 2.2,  max: 2.8,  step: 0.02, val: 2.46 },
        { key: "eps_s", label: "On-site ε_s (eV)",       min: -12,  max: -4,   step: 0.1,  val: -8.868 },
        { key: "eps_p", label: "On-site ε_p (eV)",       min: -4,   max: 4,    step: 0.1,  val: 0.0 },
        { key: "Vss_s", label: "V_ssσ (eV)",             min: -10,  max: -2,   step: 0.1,  val: -6.769 },
        { key: "Vsp_s", label: "V_spσ (eV)",             min: 2,    max: 9,    step: 0.1,  val: 5.580 },
        { key: "Vpp_s", label: "V_ppσ (eV)",             min: 2,    max: 9,    step: 0.1,  val: 5.037 },
        { key: "Vpp_p", label: "V_ppπ (eV)",             min: -5,   max: -1,   step: 0.05, val: -3.033 }
      ],
      build(p, extra) {
        const A = makeHexLattice120(p.a, 16.0);
        const nnR = [[0, 0, 0], [0, -1, 0], [-1, -1, 0]];
        const skP = { Vss_s: p.Vss_s, Vsp_s: p.Vsp_s, Vpp_s: p.Vpp_s, Vpp_p: p.Vpp_p };
        const orbs = [
          { orb: "s", onsite: p.eps_s },
          { orb: "px", onsite: p.eps_p },
          { orb: "py", onsite: p.eps_p },
          { orb: "pz", onsite: p.eps_p }
        ];
        return {
          dim: 2,
          lattice: A,
          sites: [
            { species: "C", label: "A", sublattice: "A", frac: [0, 0, 0], orbitals: orbs },
            { species: "C", label: "B", sublattice: "B", frac: [1 / 3, 2 / 3, 0], orbitals: orbs }
          ],
          hoppings: nnR.map(R => ({ slaterKoster: true, siteA: 0, siteB: 1, R, skParams: skP, addHermitian: true })),
          rashbaBonds: nnR.map(R => ({ siteA: 0, siteB: 1, R, addHermitian: true })),
          defaultFilling: 4,
          ...extra
        };
      }
    },

    // 7. Monolayer TMD / Janus TMD 3-Band d-Orbital Model (Liu et al. PRB 88, 085433 (2013))
    {
      id: "tmd_3band",
      category: "2D Materials & Spin-Valley",
      name: "Monolayer TMD / Janus 3-Band d-Orbital + SOC",
      shortName: "TMD / Janus 3-Band + SOC",
      dim: 2,
      formula: "H_{TMD}(k) = H_{0}(d_{z²}, d_{xy}, d_{x²−y²}) ⊗ I_{2} + λ_{SO} L_{z} S_{z} + α_{R}(σ×k)_{z} + M_{z} σ_{z}",
      formulaLatex: "H_{\\text{TMD}}(\\mathbf{k}) = H_0(d_{z^2}, d_{xy}, d_{x^2-y^2}) \\otimes I_2 + \\lambda_{\\text{SO}} L_z S_z + \\alpha_R(\\boldsymbol{\\sigma}\\times\\mathbf{k})_z + M_z \\sigma_z",
      reference: "G.-B. Liu et al., Phys. Rev. B 88, 085433 (2013) — MoS₂, WS₂, MoSe₂, WSe₂",
      description: "Minimal 3-band d-orbital triangular-lattice model of 2H-MX₂ monolayers with exact spin-valley locking (<S_z> flips at K vs K'), tunable Janus Rashba α_R, and magnetic exchange M_z.",
      defaultKPath: KPATHS.hex2d_valley,
      subVariantKey: "material",
      subVariants: Object.entries(TMD_PRESETS).map(([k, v]) => ({ id: k, label: v.label })),
      params: [
        { key: "material",  label: "TMD Material",            type: "select", val: "MoS2", options: Object.keys(TMD_PRESETS) },
        { key: "lambdaSoc", label: "VBM SOC λ_SO (eV)",       min: 0.0,   max: 0.35,  step: 0.005, val: 0.073 },
        { key: "deltaC",    label: "CBM Ising SOC Δ_c (eV)",  min: -0.08, max: 0.08,  step: 0.002, val: -0.003 },
        { key: "rashba",    label: "Janus Rashba t_R (eV)",   min: 0.0,   max: 0.06,  step: 0.002, val: 0.0 },
        { key: "magZ",      label: "Exchange M_z (eV)",       min: -0.2,  max: 0.2,   step: 0.005, val: 0.0 },
        { key: "tScale",    label: "Hopping scale (×)",       min: 0.7,   max: 1.3,   step: 0.02,  val: 1.0 }
      ],
      onVariantChange(variantId, paramObj) {
        const m = TMD_PRESETS[variantId];
        if (m) { paramObj.lambdaSoc = m.lambdaSoc; paramObj.deltaC = m.deltaC ?? 0; }
      },
      build(p, extra) {
        const matKey = p.material || "MoS2";
        const useTnn = Boolean(p.useTnn);
        const m = useTnn ? (TMD_TNN_PRESETS[matKey] || TMD_TNN_PRESETS.MoS2) : (TMD_PRESETS[matKey] || TMD_PRESETS.MoS2);
        const baseA = (TMD_PRESETS[matKey] || TMD_PRESETS.MoS2).a;
        const aLat = Number(p.a) > 1.5 ? Number(p.a) : baseA;
        const is120 = Number(p.hexAngle) !== 60;
        const sc = p.tScale != null ? Number(p.tScale) : 1.0;

        const pick = (key, defVal, scaleIt = true) => {
          if (p[key] != null && Number.isFinite(Number(p[key]))) return Number(p[key]) * (scaleIt ? sc : 1.0);
          return (defVal || 0) * (scaleIt ? sc : 1.0);
        };

        const eps1 = pick("eps1", m.eps1, false);
        const eps2 = pick("eps2", m.eps2, false);
        const t0 = pick("t0", m.t0), t1 = pick("t1", m.t1), t2 = pick("t2", m.t2);
        const t11 = pick("t11", m.t11), t12 = pick("t12", m.t12), t22 = pick("t22", m.t22);
        const r0 = pick("r0", m.r0 || 0), r1 = pick("r1", m.r1 || 0), r2 = pick("r2", m.r2 || 0), r11 = pick("r11", m.r11 || 0), r22 = pick("r22", m.r22 || 0);
        const u0 = pick("u0", m.u0 || 0), u1 = pick("u1", m.u1 || 0), u2 = pick("u2", m.u2 || 0), u11 = pick("u11", m.u11 || 0), u12 = pick("u12", m.u12 || 0), u22 = pick("u22", m.u22 || 0);

        const s3 = Math.sqrt(3);
        const A = is120 ? makeHexLattice120(aLat, 18.0) : makeHexLattice(aLat, 18.0);

        // Exact C3 (+120 deg) representation on (dz2, dxy, dx2-y2): reproduces Liu 2013 Eq.(5)-(16) to 1e-16!
        const D3 = [
          [1, 0, 0],
          [0, -0.5, -0.5 * s3],
          [0,  0.5 * s3, -0.5]
        ];
        const D3T = mat3T(D3);
        const D3_2 = mat3Mul(D3, D3);
        const D3_2T = mat3T(D3_2);

        // Exact C3-related lattice vectors matching Liu et al. PRB 88, 085433 Cartesian axes:
        // NN (+0, +120, +240 deg), NNN (+90, +210, +330 deg), TNN (2*NN)
        const NN_R  = is120 ? [[1, 0, 0], [0, 1, 0], [-1, -1, 0]] : [[1, 0, 0], [-1, 1, 0], [0, -1, 0]];
        const NNN_R = is120 ? [[1, 2, 0], [-2, -1, 0], [1, -1, 0]] : [[-1, 2, 0], [-1, -1, 0], [2, -1, 0]];
        const TNN_R = is120 ? [[2, 0, 0], [0, 2, 0], [-2, -2, 0]] : [[2, 0, 0], [-2, 2, 0], [0, -2, 0]];

        const hoppings = [];
        const addMatPair = (R, M3) => {
          const mR = [-R[0], -R[1], -R[2]];
          for (let i = 0; i < 3; i++) {
            for (let j = 0; j < 3; j++) {
              const v = M3[i][j];
              if (Math.abs(v) > 1e-12) {
                hoppings.push({ a: i, b: j, R, re: v, im: 0 });
                hoppings.push({ a: j, b: i, R: mR, re: v, im: 0 });
              }
            }
          }
        };
        const addC3Shell = (Rlist, E1) => {
          const E2 = mat3Mul(mat3Mul(D3, E1), D3T);
          const E3 = mat3Mul(mat3Mul(D3_2, E1), D3_2T);
          addMatPair(Rlist[0], E1);
          addMatPair(Rlist[1], E2);
          addMatPair(Rlist[2], E3);
        };

        // 1st-NN shell
        addC3Shell(NN_R, [
          [t0,   t1,   t2],
          [-t1,  t11,  t12],
          [t2,   -t12, t22]
        ]);
        // 2nd-NN shell (active in TNN mode or when any r-parameter is non-zero)
        if (Math.abs(r0) + Math.abs(r1) + Math.abs(r2) + Math.abs(r11) + Math.abs(r22) > 1e-12) {
          addC3Shell(NNN_R, [
            [r0, 0,   r1],
            [0,  r11, 0],
            [r2, 0,   r22]
          ]);
        }
        // 3rd-NN shell (active in TNN mode or when any u-parameter is non-zero)
        if (Math.abs(u0) + Math.abs(u1) + Math.abs(u2) + Math.abs(u11) + Math.abs(u12) + Math.abs(u22) > 1e-12) {
          addC3Shell(TNN_R, [
            [u0,   u1,   u2],
            [-u1,  u11,  u12],
            [u2,   -u12, u22]
          ]);
        }

        // Intrinsic CBM Ising SOC on d_z2 (second-order chalcogen-p + d_xz/yz mixing; exact C3 + TR invariant!):
        // H_Ising(k) = -(deltaC / (3*sqrt(3))) * sigma_z * sum_{j=1..3} sin(k.R_j)
        // Gives exact vertical spin splitting |deltaC| at K/K' (zero at Gamma/M), bright (deltaC<0) vs dark (deltaC>0)!
        const deltaCVal = (p.deltaC != null && Number.isFinite(Number(p.deltaC))) ? Number(p.deltaC) : (m.deltaC || 0);
        if (Math.abs(deltaCVal) > 1e-9) {
          const tIsing = -deltaCVal / (6 * s3);
          NN_R.forEach(R => {
            hoppings.push({ a: 0, b: 0, R, re: 0, im: -tIsing, spinA: 0, spinB: 0, addHermitian: true });
            hoppings.push({ a: 0, b: 0, R, re: 0, im: +tIsing, spinA: 1, spinB: 1, addHermitian: true });
          });
        }

        const basePert = (extra && extra.perturbations) || {};
        return {
          dim: 2,
          spinful: true,
          lattice: A,
          sites: [{
            species: matKey.startsWith("W") ? "W" : "Mo",
            label: "M",
            sublattice: "M",
            frac: [0, 0, 0],
            orbitals: [
              { orb: "dz2",    onsite: eps1 },
              { orb: "dxy",    onsite: eps2 },
              { orb: "dx2-y2", onsite: eps2 }
            ]
          }],
          hoppings,
          rashbaBonds: NN_R.map(R => ({ siteA: 0, siteB: 0, R, addHermitian: true })),
          defaultFilling: 2,
          ...extra,
          perturbations: {
            ...basePert,
            lambdaSoc: (Number(p.lambdaSoc) || 0) + (basePert.lambdaSoc || 0),
            rashba: (Number(p.rashba) || 0) + (basePert.rashba || 0),
            magZ: (Number(p.magZ) || 0) + (basePert.magZ || 0)
          }
        };
      }
    },

    // 8. AB-Stacked (Bernal) Bilayer Graphene
    {
      id: "bilayer_graphene",
      category: "2D Materials & Spin-Valley",
      name: "AB-Stacked Bilayer Graphene (Tunable Gap)",
      shortName: "AB Bilayer Graphene",
      dim: 2,
      formula: "4-Band SWMc (γ_{0}, γ_{1}, γ_{3}, γ_{4} + interlayer bias U)",
      formulaLatex: "H_{\\text{AB}}(\\mathbf{k}) = H_{\\text{SWMc}}(\\gamma_0, \\gamma_1, \\gamma_3, \\gamma_4) \\pm \\tfrac{U}{2}\\tau_z",
      reference: "McCann & Koshino, Rep. Prog. Phys. 76, 056503 (2013)",
      description: "Bernal-stacked bilayer graphene with parabolic band touching at K/K' (U=0) and live Mexican-hat bandgap opening under perpendicular bias U / electric field E_z.",
      defaultKPath: KPATHS.hex2d_valley,
      params: [
        { key: "g0", label: "Intralayer γ₀ (eV)",     min: -3.6, max: -2.0, step: 0.05, val: -3.16 },
        { key: "g1", label: "Dimer γ₁ (B1–A2, eV)",   min: 0.0,  max: 0.8,  step: 0.02, val: 0.381 },
        { key: "g3", label: "Trigonal γ₃ (A1–B2, eV)",min: 0.0,  max: 0.6,  step: 0.02, val: 0.38 },
        { key: "g4", label: "Asymmetry γ₄ (eV)",      min: 0.0,  max: 0.4,  step: 0.02, val: 0.14 },
        { key: "U",  label: "Interlayer bias U (eV)", min: -0.8, max: 0.8,  step: 0.02, val: 0.25 }
      ],
      build(p, extra) {
        const a = 2.46, dz = 3.35, c = 20.0;
        const A = makeHexLattice120(a, c);
        const z1 = -0.5 * dz / c, z2 = +0.5 * dz / c;
        // Standard γ = 120° AB-stacked Bernal bilayer:
        //   Bottom layer: A1=(0,0,z1), B1=(1/3,2/3,z1)
        //   Top layer (AB): A2 directly over B1 -> (1/3,2/3,z2); B2 at (2/3,1/3,z2)
        const nn1 = [[0, 0, 0], [0, -1, 0], [-1, -1, 0]];
        const nn2 = [[0, 0, 0], [-1, 0, 0], [0, 1, 0]];
        const hoppings = [];
        // Intralayer bottom (A1=0 -> B1=1) and top (A2=2 -> B2=3)
        nn1.forEach(R => hoppings.push({ a: 0, b: 1, R, re: p.g0, im: 0, addHermitian: true }));
        nn2.forEach(R => hoppings.push({ a: 2, b: 3, R, re: p.g0, im: 0, addHermitian: true }));
        // Vertical dimer B1(1) -> A2(2) at R=(0,0,0)
        hoppings.push({ a: 1, b: 2, R: [0, 0, 0], re: p.g1, im: 0, addHermitian: true });
        // Skew trigonal warping A1(0) -> B2(3) (3 in-plane vectors of length a/sqrt(3) at +30, +150, -90 deg)
        if (Math.abs(p.g3) > 1e-6) {
          [[0, 0, 0], [-1, 0, 0], [-1, -1, 0]].forEach(R => {
            hoppings.push({ a: 0, b: 3, R, re: p.g3, im: 0, addHermitian: true });
          });
        }
        if (Math.abs(p.g4) > 1e-6) {
          // A1(0) -> A2(2) (same in-plane vectors as A1->B1) and B1(1) -> B2(3) (same as A2->B2)
          nn1.forEach(R => hoppings.push({ a: 0, b: 2, R, re: p.g4, im: 0, addHermitian: true }));
          nn2.forEach(R => hoppings.push({ a: 1, b: 3, R, re: p.g4, im: 0, addHermitian: true }));
        }
        const halfU = 0.5 * p.U;
        return {
          dim: 2,
          lattice: A,
          sites: [
            { species: "C", label: "A1", sublattice: "L1", frac: [0, 0, z1], orbitals: [{ orb: "pz", onsite: -halfU }] },
            { species: "C", label: "B1", sublattice: "L1", frac: [1 / 3, 2 / 3, z1], orbitals: [{ orb: "pz", onsite: -halfU + 0.015 }] },
            { species: "C", label: "A2", sublattice: "L2", frac: [1 / 3, 2 / 3, z2], orbitals: [{ orb: "pz", onsite: halfU + 0.015 }] },
            { species: "C", label: "B2", sublattice: "L2", frac: [2 / 3, 1 / 3, z2], orbitals: [{ orb: "pz", onsite: halfU }] }
          ],
          hoppings,
          defaultFilling: 2,
          ...extra
        };
      }
    },

    // 9. Bulk Silicon / GaAs Diamond-Zincblende sp3s* (Vogl et al. 1983)
    {
      id: "silicon_sp3s",
      category: "Semiconductors (3D)",
      name: "Bulk Silicon / GaAs sp³s* (Vogl 10-Band)",
      shortName: "Bulk Si / GaAs sp³s*",
      dim: 3,
      formula: "10-Band Zincblende SK (s, p_{x}, p_{y}, p_{z}, s^{*} × 2 atoms)",
      formulaLatex: "H_{10\\times 10}(\\mathbf{k}) = H_{\\text{SK}}(s, p_x, p_y, p_z, s^*) \\;(\\text{Zincblende})",
      reference: "P. Vogl, H. P. Hjalmarson & J. D. Dow, J. Phys. Chem. Solids 44, 365 (1983)",
      description: "Classic 10-band tetrahedral semiconductor benchmark reproducing Silicon's indirect bandgap (~1.17 eV along Γ–X) and GaAs's direct bandgap (~1.52 eV at Γ).",
      defaultKPath: KPATHS.fcc3d,
      subVariantKey: "crystal",
      subVariants: Object.entries(ZB_PRESETS).map(([k, v]) => ({ id: k, label: v.label })),
      params: [
        { key: "crystal", label: "Crystal", type: "select", val: "Si", options: Object.keys(ZB_PRESETS) },
        { key: "vScale",  label: "Hopping scale (×)", min: 0.8, max: 1.2, step: 0.01, val: 1.0 },
        { key: "esStarShift", label: "s* shift (eV)", min: -2.0, max: 2.0, step: 0.1, val: 0.0 }
      ],
      build(p, extra) {
        const z = ZB_PRESETS[p.crystal] || ZB_PRESETS.Si;
        const h = 0.5 * z.a;
        const sc = p.vScale || 1.0;
        const skP = {
          Vss_s: z.Vss_s * sc,
          Vsp_s: z.Vsp_s * sc,
          Vps_s: z.Vps_s * sc,
          Vpp_s: z.Vpp_s * sc,
          Vpp_p: z.Vpp_p * sc,
          Vsp_star: z.Vsp_star * sc
        };
        const nnR = [[0, 0, 0], [-1, 0, 0], [0, -1, 0], [0, 0, -1]];
        const sp0 = p.crystal === "GaAs" ? "As" : "Si";
        const sp1 = p.crystal === "GaAs" ? "Ga" : "Si";
        return {
          dim: 3,
          lattice: [[0, h, h], [h, 0, h], [h, h, 0]],
          sites: [
            {
              species: sp0, label: `${sp0}1`, sublattice: sp0, frac: [0, 0, 0],
              orbitals: [
                { orb: "s", onsite: z.esA },
                { orb: "px", onsite: z.epA }, { orb: "py", onsite: z.epA }, { orb: "pz", onsite: z.epA },
                { orb: "s*", onsite: z.estA + (p.esStarShift || 0) }
              ]
            },
            {
              species: sp1, label: `${sp1}2`, sublattice: sp1, frac: [0.25, 0.25, 0.25],
              orbitals: [
                { orb: "s", onsite: z.esC },
                { orb: "px", onsite: z.epC }, { orb: "py", onsite: z.epC }, { orb: "pz", onsite: z.epC },
                { orb: "s*", onsite: z.estC + (p.esStarShift || 0) }
              ]
            }
          ],
          hoppings: nnR.map(R => ({ slaterKoster: true, siteA: 0, siteB: 1, R, skParams: skP, addHermitian: true })),
          defaultFilling: 4, // 8 valence electrons -> 4 occupied spinless bands!
          ...extra
        };
      }
    },

    // 10. Haldane Chern Insulator
    {
      id: "haldane",
      category: "Topological & Flat-Band",
      name: "Haldane Chern Insulator (C = ±1, 0)",
      shortName: "Haldane Chern Insulator",
      dim: 2,
      formula: "H = t_{1}∑⟨ij⟩ c^{†}_{i} c_{j} + t_{2}∑⟪ij⟫ e^{±iφ} c^{†}_{i} c_{j} + M(n_{A} − n_{B})",
      formulaLatex: "H = t_1\\sum_{\\langle ij\\rangle} c_i^\\dagger c_j + t_2\\sum_{\\langle\\!\\langle ij\\rangle\\!\\rangle} e^{\\pm i\\phi} c_i^\\dagger c_j + M(n_A - n_B)",
      reference: "F. D. M. Haldane, Phys. Rev. Lett. 61, 2015 (1988)",
      description: "Archetypal Chern insulator with broken time-reversal symmetry (complex NNN flux φ). Topological Chern phase (C = ±1) occurs for |M| < 3√3 |t₂ sin φ|.",
      defaultKPath: KPATHS.hex2d_valley,
      params: [
        { key: "t1",  label: "1st-NN hopping t₁ (eV)", min: 0.2,  max: 3.0,  step: 0.05, val: 1.0 },
        { key: "t2",  label: "2nd-NN hopping t₂ (eV)", min: 0.0,  max: 0.6,  step: 0.02, val: 0.20 },
        { key: "phi", label: "Haldane phase φ (deg)",  min: -180, max: 180,  step: 5,    val: 90 },
        { key: "M",   label: "Staggered mass M (eV)",  min: -2.0, max: 2.0,  step: 0.05, val: 0.50 }
      ],
      build(p, extra) {
        const A = makeHexLattice120(2.46, 16.0);
        const nnR = [[0, 0, 0], [0, -1, 0], [-1, -1, 0]];
        // Oriented clockwise NNN vectors around A-site triangle in γ = 120°: a1=(1,0), a2=(0,1), -(a1+a2)=(-1,-1)
        const nnnCW = [[1, 0, 0], [0, 1, 0], [-1, -1, 0]];
        const rad = (p.phi * Math.PI) / 180;
        const c = p.t2 * Math.cos(rad);
        const s = p.t2 * Math.sin(rad);
        const hoppings = nnR.map(R => ({ a: 0, b: 1, R, re: p.t1, im: 0, addHermitian: true }));
        nnnCW.forEach(R => {
          // Opposite Haldane flux chirality on A (+phi) vs B (-phi) sublattices!
          hoppings.push({ a: 0, b: 0, R, re: c, im: +s, addHermitian: true });
          hoppings.push({ a: 1, b: 1, R, re: c, im: -s, addHermitian: true });
        });
        return {
          dim: 2,
          lattice: A,
          sites: [
            { species: "C", label: "A", sublattice: "A", frac: [0, 0, 0], orbitals: [{ orb: "pz", onsite: p.M }] },
            { species: "C", label: "B", sublattice: "B", frac: [1 / 3, 2 / 3, 0], orbitals: [{ orb: "pz", onsite: -p.M }] }
          ],
          hoppings,
          defaultFilling: 1,
          ...extra
        };
      }
    },

    // 11. Kane-Mele Quantum Spin Hall (QSH) Insulator
    {
      id: "kane_mele",
      category: "Topological & Flat-Band",
      name: "Kane–Mele Quantum Spin Hall (Z₂ QSH)",
      shortName: "Kane–Mele QSH Insulator",
      dim: 2,
      formula: "H = t∑⟨ij⟩ c^{†}_{i} c_{j} + iλ_{SO}∑⟪ij⟫ ν_{ij} s_{z} c^{†}_{i} c_{j} + iλ_{R}(s×d̂)_{z} + M(n_{A}−n_{B})",
      formulaLatex: "H = t\\sum_{\\langle ij\\rangle} c_i^\\dagger c_j + i\\lambda_{\\text{SO}}\\sum_{\\langle\\!\\langle ij\\rangle\\!\\rangle} \\nu_{ij} s_z c_i^\\dagger c_j + i\\lambda_R\\sum_{\\langle ij\\rangle}(\\mathbf{s}\\times\\hat{\\mathbf{d}})_z + M(n_A - n_B)",
      reference: "C. L. Kane & E. J. Mele, Phys. Rev. Lett. 95, 226801 (2005)",
      description: "Time-reversal-invariant Z₂ topological insulator composed of two opposite-chirality Haldane copies for ↑ and ↓ spins, perturbed by Rashba SOC λ_R and sublattice mass M.",
      defaultKPath: KPATHS.hex2d_valley,
      params: [
        { key: "t1",     label: "NN hopping t (eV)",      min: 0.2, max: 3.0, step: 0.05, val: 1.0 },
        { key: "lamSO",  label: "Intrinsic SOC λ_SO (eV)",min: 0.0, max: 0.4, step: 0.01, val: 0.12 },
        { key: "rashba", label: "Rashba SOC λ_R (eV)",    min: 0.0, max: 0.4, step: 0.01, val: 0.05 },
        { key: "M",      label: "Sublattice mass M (eV)", min: 0.0, max: 1.5, step: 0.05, val: 0.10 }
      ],
      build(p, extra) {
        const A = makeHexLattice120(2.46, 16.0);
        const nnR = [[0, 0, 0], [0, -1, 0], [-1, -1, 0]];
        const nnnCW = [[1, 0, 0], [0, 1, 0], [-1, -1, 0]];
        const hoppings = nnR.map(R => ({ a: 0, b: 1, R, re: p.t1, im: 0, addHermitian: true }));
        // Spin-dependent Haldane NNN SOC: +i*lamSO for (A,up) & (B,dn), -i*lamSO for (A,dn) & (B,up)
        nnnCW.forEach(R => {
          hoppings.push({ a: 0, b: 0, spinA: 0, spinB: 0, R, re: 0, im: +p.lamSO, addHermitian: true });
          hoppings.push({ a: 0, b: 0, spinA: 1, spinB: 1, R, re: 0, im: -p.lamSO, addHermitian: true });
          hoppings.push({ a: 1, b: 1, spinA: 0, spinB: 0, R, re: 0, im: -p.lamSO, addHermitian: true });
          hoppings.push({ a: 1, b: 1, spinA: 1, spinB: 1, R, re: 0, im: +p.lamSO, addHermitian: true });
        });
        const basePert = (extra && extra.perturbations) || {};
        return {
          dim: 2,
          spinful: true,
          lattice: A,
          sites: [
            { species: "Bi", label: "A", sublattice: "A", frac: [0, 0, 0], orbitals: [{ orb: "pz", onsite: p.M }] },
            { species: "Bi", label: "B", sublattice: "B", frac: [1 / 3, 2 / 3, 0], orbitals: [{ orb: "pz", onsite: -p.M }] }
          ],
          hoppings,
          rashbaBonds: nnR.map(R => ({ siteA: 0, siteB: 1, R, addHermitian: true })),
          defaultFilling: 2,
          ...extra,
          perturbations: {
            ...basePert,
            rashba: (p.rashba || 0) + (basePert.rashba || 0)
          }
        };
      }
    },

    // 12. Kagome & Lieb Flat-Band Lattices
    {
      id: "kagome_lieb",
      category: "Topological & Flat-Band",
      name: "Kagome & Lieb Exact Flat-Band Lattices",
      shortName: "Kagome / Lieb Flat Band",
      dim: 2,
      formula: "3-Site Frustrated Lattice — Exact Flat Band + Dirac Cone + vHS",
      formulaLatex: "H = t_1\\sum_{\\langle ij\\rangle} c_i^\\dagger c_j + t_2\\sum_{\\langle\\!\\langle ij\\rangle\\!\\rangle} c_i^\\dagger c_j + \\Delta_A n_A",
      reference: "Mielke (1991); Lieb (1989); Kang et al., Nature Mater. 19, 163 (2020)",
      description: "Destructive quantum interference creates a completely dispersionless flat band alongside Dirac cones and logarithmic van Hove singularities.",
      defaultKPath: KPATHS.hex2d_valley,
      subVariantKey: "latticeType",
      subVariants: [{ id: "kagome", label: "Kagome (3-Site Hex)" }, { id: "lieb", label: "Lieb (3-Site Square)" }],
      params: [
        { key: "latticeType", label: "Lattice Type", type: "select", val: "kagome", options: ["kagome", "lieb"] },
        { key: "t1",   label: "1st-NN hopping t₁ (eV)", min: -2.5, max: 2.5, step: 0.05, val: -1.0 },
        { key: "t2",   label: "2nd-NN hopping t₂ (eV)", min: -0.6, max: 0.6, step: 0.02, val: 0.0 },
        { key: "epsA", label: "Site-A offset Δ_A (eV)", min: -1.5, max: 1.5, step: 0.05, val: 0.0 }
      ],
      getKPath(p) {
        return p.latticeType === "lieb" ? KPATHS.rect2d : KPATHS.hex2d_valley;
      },
      build(p, extra) {
        if (p.latticeType === "lieb") {
          const a = 4.0;
          const hoppings = [
            // Corner A(0) -> B(1) at (0,0) and (-1,0); A(0) -> C(2) at (0,0) and (0,-1)
            { a: 0, b: 1, R: [0, 0, 0],  re: p.t1, im: 0, addHermitian: true },
            { a: 0, b: 1, R: [-1, 0, 0], re: p.t1, im: 0, addHermitian: true },
            { a: 0, b: 2, R: [0, 0, 0],  re: p.t1, im: 0, addHermitian: true },
            { a: 0, b: 2, R: [0, -1, 0], re: p.t1, im: 0, addHermitian: true }
          ];
          if (Math.abs(p.t2) > 1e-6) {
            [[0, 0, 0], [1, 0, 0], [0, -1, 0], [1, -1, 0]].forEach(R => {
              hoppings.push({ a: 1, b: 2, R, re: p.t2, im: 0, addHermitian: true });
            });
          }
          return {
            dim: 2,
            lattice: [[a, 0, 0], [0, a, 0], [0, 0, 14]],
            sites: [
              { species: "Cu", label: "A", sublattice: "A", frac: [0, 0, 0],     orbitals: [{ orb: "s", onsite: p.epsA }] },
              { species: "O",  label: "B", sublattice: "B", frac: [0.5, 0, 0],   orbitals: [{ orb: "s", onsite: 0 }] },
              { species: "O",  label: "C", sublattice: "C", frac: [0, 0.5, 0],   orbitals: [{ orb: "s", onsite: 0 }] }
            ],
            hoppings,
            defaultFilling: 2,
            ...extra
          };
        }
        // Kagome 3-site hexagonal lattice in standard γ = 120° cell: A=(0,0), B=(0.5,0), C=(0.5,0.5)
        const A = makeHexLattice120(5.2, 16.0);
        const hoppings = [
          // Upward equilateral triangle (side a/2) inside unit cell
          { a: 0, b: 1, R: [0, 0, 0],   re: p.t1, im: 0, addHermitian: true },
          { a: 0, b: 2, R: [0, 0, 0],   re: p.t1, im: 0, addHermitian: true },
          { a: 1, b: 2, R: [0, 0, 0],   re: p.t1, im: 0, addHermitian: true },
          // Downward equilateral triangle bridging adjacent cells
          { a: 0, b: 1, R: [-1, 0, 0],  re: p.t1, im: 0, addHermitian: true },
          { a: 0, b: 2, R: [-1, -1, 0], re: p.t1, im: 0, addHermitian: true },
          { a: 1, b: 2, R: [0, -1, 0],  re: p.t1, im: 0, addHermitian: true }
        ];
        if (Math.abs(p.t2) > 1e-6) {
          // 6 NNN bonds of length (sqrt(3)/2)*a
          hoppings.push({ a: 0, b: 1, R: [0, 1, 0],   re: p.t2, im: 0, addHermitian: true });
          hoppings.push({ a: 0, b: 1, R: [-1, -1, 0], re: p.t2, im: 0, addHermitian: true });
          hoppings.push({ a: 0, b: 2, R: [0, -1, 0],  re: p.t2, im: 0, addHermitian: true });
          hoppings.push({ a: 0, b: 2, R: [-1, 0, 0],  re: p.t2, im: 0, addHermitian: true });
          hoppings.push({ a: 1, b: 2, R: [1, 0, 0],   re: p.t2, im: 0, addHermitian: true });
          hoppings.push({ a: 1, b: 2, R: [-1, -1, 0], re: p.t2, im: 0, addHermitian: true });
        }
        return {
          dim: 2,
          lattice: A,
          sites: [
            { species: "Fe", label: "A", sublattice: "A", frac: [0, 0, 0],     orbitals: [{ orb: "s", onsite: p.epsA }] },
            { species: "Fe", label: "B", sublattice: "B", frac: [0.5, 0, 0],   orbitals: [{ orb: "s", onsite: 0 }] },
            { species: "Fe", label: "C", sublattice: "C", frac: [0.5, 0.5, 0], orbitals: [{ orb: "s", onsite: 0 }] }
          ],
          hoppings,
          defaultFilling: 2,
          ...extra
        };
      }
    },

    // 13. 2D Septuple-Layer MA2Z4 & Janus MoSi2N2P2 (2NN/3NN d-Orbital + SOC + Rashba)
    {
      id: "mosi2n4_2d",
      category: "2D Materials & Spin-Valley",
      name: "2D Septuple-Layer MA₂Z₄ & Janus MoSi₂N₂P₂",
      shortName: "MA₂Z₄ / Janus MoSi₂N₂P₂",
      dim: 2,
      formula: "H_{MA₂Z₄}(k) = H_{d}^{2NN}(d_{z²}, d_{xy}, d_{x²−y²}) ⊗ I_{2} + λ_{SO} L_{z} S_{z} + α_{R}(σ×k)_{z} + M_{z} σ_{z}",
      formulaLatex: "H_{\\text{MA}_2\\text{Z}_4}(\\mathbf{k}) = H_d^{\\text{2NN}}(\\mathbf{k})\\otimes I_2 + \\lambda_{\\text{SO}}L_z S_z + \\alpha_R(\\boldsymbol{\\sigma}\\times\\mathbf{k})_z + M_z\\sigma_z",
      reference: "Y.-L. Hong et al., Science 369, 670 (2020); Janus MA₂X₂Y₂ Spin-Valley + Rashba",
      description: "2D air-stable septuple-layer MoSi₂N₄, WSi₂N₄, and broken-mirror Janus MoSi₂N₂P₂ / WSi₂N₂P₂ with 2NN d-orbital dispersion, spin-valley locking, and tunable Rashba SOC.",
      defaultKPath: KPATHS.hex2d_valley,
      subVariantKey: "material",
      subVariants: Object.entries(MA2Z4_PRESETS).map(([k, v]) => ({ id: k, label: v.label })),
      params: [
        { key: "material",  label: "MA₂Z₄ Variant",           type: "select", val: "MoSi2N4", options: Object.keys(MA2Z4_PRESETS) },
        { key: "lambdaSoc", label: "VBM SOC λ_SO (eV)",       min: 0.0,   max: 0.35,  step: 0.005, val: 0.072 },
        { key: "deltaC",    label: "CBM Ising SOC Δ_c (eV)",  min: -0.08, max: 0.08,  step: 0.002, val: -0.005 },
        { key: "rashba",    label: "Janus Rashba t_R (eV)",   min: 0.0,   max: 0.06,  step: 0.002, val: 0.000 },
        { key: "magZ",      label: "Zeeman / M_z (eV)",       min: -0.2,  max: 0.2,   step: 0.005, val: 0.000 },
        { key: "tScale",    label: "Hopping scale (×)",       min: 0.7,   max: 1.3,   step: 0.02,  val: 1.0 }
      ],
      onVariantChange(variantId, paramObj) {
        const m = MA2Z4_PRESETS[variantId];
        if (m) { paramObj.lambdaSoc = m.lambdaSoc; paramObj.deltaC = m.deltaC ?? 0; paramObj.rashba = m.rashba; }
      },
      build(p, extra) {
        const mk = p.material || "MoSi2N4";
        const m = MA2Z4_PRESETS[mk] || MA2Z4_PRESETS.MoSi2N4;
        const sc = p.tScale != null ? Number(p.tScale) : 1.0;
        const s3 = Math.sqrt(3);
        const A = makeHexLattice120(m.a, 22.0);
        const D3 = [[1, 0, 0], [0, -0.5, -0.5 * s3], [0, 0.5 * s3, -0.5]];
        const D3T = mat3T(D3), D3_2 = mat3Mul(D3, D3), D3_2T = mat3T(D3_2);
        const NN_R = [[1, 0, 0], [0, 1, 0], [-1, -1, 0]];
        const NNN_R = [[1, 2, 0], [-2, -1, 0], [1, -1, 0]];
        const hoppings = [];
        const addMatPair = (R, M3) => {
          const mR = [-R[0], -R[1], -R[2]];
          for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
            const v = M3[i][j] * sc;
            if (Math.abs(v) > 1e-12) {
              hoppings.push({ a: i, b: j, R, re: v, im: 0 });
              hoppings.push({ a: j, b: i, R: mR, re: v, im: 0 });
            }
          }
        };
        const addC3 = (Rs, E1) => {
          addMatPair(Rs[0], E1);
          addMatPair(Rs[1], mat3Mul(mat3Mul(D3, E1), D3T));
          addMatPair(Rs[2], mat3Mul(mat3Mul(D3_2, E1), D3_2T));
        };
        addC3(NN_R, [[m.t0, m.t1, m.t2], [-m.t1, m.t11, m.t12], [m.t2, -m.t12, m.t22]]);
        addC3(NNN_R, [[m.r0, 0, m.r1], [0, m.r11, 0], [m.r2, 0, m.r22]]);
        const deltaCVal = (p.deltaC != null && Number.isFinite(Number(p.deltaC))) ? Number(p.deltaC) : (m.deltaC || 0);
        if (Math.abs(deltaCVal) > 1e-9) {
          const tIsing = -deltaCVal / (6 * s3);
          NN_R.forEach(R => {
            hoppings.push({ a: 0, b: 0, R, re: 0, im: -tIsing, spinA: 0, spinB: 0, addHermitian: true });
            hoppings.push({ a: 0, b: 0, R, re: 0, im: +tIsing, spinA: 1, spinB: 1, addHermitian: true });
          });
        }
        const basePert = (extra && extra.perturbations) || {};
        return {
          dim: 2,
          spinful: true,
          lattice: A,
          sites: [{
            species: mk.startsWith("W") ? "W" : "Mo",
            label: "M", sublattice: "M", frac: [0, 0, 0],
            orbitals: [
              { orb: "dz2", onsite: m.eps1 },
              { orb: "dxy", onsite: m.eps2 },
              { orb: "dx2-y2", onsite: m.eps2 }
            ]
          }],
          hoppings,
          rashbaBonds: NN_R.map(R => ({ siteA: 0, siteB: 0, R, addHermitian: true })),
          defaultFilling: 2,
          ...extra,
          perturbations: {
            ...basePert,
            lambdaSoc: (Number(p.lambdaSoc) || 0) + (basePert.lambdaSoc || 0),
            rashba: (Number(p.rashba) || 0) + (basePert.rashba || 0),
            magZ: (Number(p.magZ) || 0) + (basePert.magZ || 0)
          }
        };
      }
    },

    // 14. 2D Monolayer Phosphorene / Black Phosphorus (4-Band Rudenko–Katsnelson)
    {
      id: "phosphorene_4band",
      category: "2D Materials & Spin-Valley",
      name: "Monolayer Phosphorene (4-Band Anisotropic)",
      shortName: "Phosphorene (Black P)",
      dim: 2,
      formula: "H_{BP}(k) = ∑_{i=1}^{5} t_{i} e^{i k·d_{i}} ± (U/2) σ_{z}  (m*_{x} ≪ m*_{y})",
      formulaLatex: "H_{\\text{BP}}(\\mathbf{k}) = \\sum_{n=1}^5 t_n \\sum_{\\langle ij\\rangle_n} c_i^\\dagger c_j \\pm \\tfrac{U}{2}\\sigma_z",
      reference: "A. N. Rudenko & M. I. Katsnelson, Phys. Rev. B 89, 201408(R) (2014)",
      description: "Strongly anisotropic puckered 2D monolayer Black Phosphorus with exact direct gap E_g ≈ 1.52 eV at Γ, huge armchair-vs-zigzag effective mass anisotropy, and Stark gap tuning under E_z.",
      defaultKPath: KPATHS.rect2d,
      params: [
        { key: "t1", label: "Zigzag NN t₁ (eV)",     min: -2.0, max: -0.5, step: 0.02, val: -1.220 },
        { key: "t2", label: "Bridge NN t₂ (eV)",     min: 2.0,  max: 4.8,  step: 0.02, val: 3.665 },
        { key: "t3", label: "Armchair 2NN t₃ (eV)",  min: -0.6, max: 0.2,  step: 0.01, val: -0.205 },
        { key: "t4", label: "Diagonal t₄ (eV)",      min: -0.4, max: 0.2,  step: 0.01, val: -0.105 },
        { key: "U",  label: "Vertical bias U (eV)",  min: -1.5, max: 1.5,  step: 0.05, val: 0.0 }
      ],
      build(p, extra) {
        const ax = 4.58, ay = 3.31, c = 16.0, zp = 2.13 / (2 * c);
        const t5 = -0.055;
        const hoppings = [
          // t1: in-plane zigzag NN
          { a: 0, b: 1, R: [0, 0, 0],  re: p.t1, im: 0, addHermitian: true },
          { a: 0, b: 1, R: [0, -1, 0], re: p.t1, im: 0, addHermitian: true },
          { a: 2, b: 3, R: [0, 0, 0],  re: p.t1, im: 0, addHermitian: true },
          { a: 2, b: 3, R: [0, 1, 0],  re: p.t1, im: 0, addHermitian: true },
          // t2: out-of-plane armchair bridge NN
          { a: 1, b: 2, R: [0, 0, 0],  re: p.t2, im: 0, addHermitian: true },
          { a: 0, b: 3, R: [-1, 0, 0], re: p.t2, im: 0, addHermitian: true },
          // t3: in-plane armchair 2NN
          { a: 0, b: 1, R: [-1, 0, 0],  re: p.t3, im: 0, addHermitian: true },
          { a: 0, b: 1, R: [-1, -1, 0], re: p.t3, im: 0, addHermitian: true },
          { a: 2, b: 3, R: [-1, 0, 0],  re: p.t3, im: 0, addHermitian: true },
          { a: 2, b: 3, R: [-1, 1, 0],  re: p.t3, im: 0, addHermitian: true },
          // t4: inter-sublayer diagonal 3NN
          { a: 0, b: 2, R: [0, 0, 0],   re: p.t4, im: 0, addHermitian: true },
          { a: 0, b: 2, R: [0, -1, 0],  re: p.t4, im: 0, addHermitian: true },
          { a: 0, b: 2, R: [-1, 0, 0],  re: p.t4, im: 0, addHermitian: true },
          { a: 0, b: 2, R: [-1, -1, 0], re: p.t4, im: 0, addHermitian: true },
          { a: 1, b: 3, R: [0, 0, 0],   re: p.t4, im: 0, addHermitian: true },
          { a: 1, b: 3, R: [0, 1, 0],   re: p.t4, im: 0, addHermitian: true },
          { a: 1, b: 3, R: [-1, 0, 0],  re: p.t4, im: 0, addHermitian: true },
          { a: 1, b: 3, R: [-1, 1, 0],  re: p.t4, im: 0, addHermitian: true },
          // t5: across-groove coupling
          { a: 1, b: 2, R: [-1, 0, 0], re: t5, im: 0, addHermitian: true },
          { a: 0, b: 3, R: [0, 0, 0],  re: t5, im: 0, addHermitian: true }
        ];
        const halfU = 0.5 * (Number(p.U) || 0);
        return {
          dim: 2,
          lattice: [[ax, 0, 0], [0, ay, 0], [0, 0, c]],
          sites: [
            { species: "P", label: "P1", sublattice: "Bot", frac: [0.000, 0.0, -zp], orbitals: [{ orb: "pz", onsite: -halfU }] },
            { species: "P", label: "P2", sublattice: "Bot", frac: [0.338, 0.5, -zp], orbitals: [{ orb: "pz", onsite: -halfU }] },
            { species: "P", label: "P3", sublattice: "Top", frac: [0.500, 0.5, +zp], orbitals: [{ orb: "pz", onsite: +halfU }] },
            { species: "P", label: "P4", sublattice: "Top", frac: [0.838, 0.0, +zp], orbitals: [{ orb: "pz", onsite: +halfU }] }
          ],
          hoppings,
          defaultFilling: 2,
          ...extra
        };
      }
    },

    // 15. 3D Cubic Perovskite ABO3 (14-Band B-d + O-2p Slater-Koster)
    {
      id: "perovskite_3d",
      category: "Semiconductors (3D)",
      name: "3D Cubic Perovskite ABO₃ (14-Band d–p SK)",
      shortName: "3D Perovskite ABO₃",
      dim: 3,
      formula: "H_{ABO₃}(k) = H_{SK}(B: t_{2g}, e_{g} + 3×O: 2p_{x,y,z})",
      formulaLatex: "H_{\\text{ABO}_3}(\\mathbf{k}) = H_{\\text{SK}}(B\\text{-}3d,\\;\\text{O}\\text{-}2p) + 10Dq\\,P_{e_g}",
      reference: "L. F. Mattheiss, Phys. Rev. B 6, 4718 (1972) — SrTiO₃, BaTiO₃, SrVO₃",
      description: "Full 14-band 3D cubic perovskite Slater–Koster model coupling transition-metal t₂g/eg d-orbitals to three octahedral oxygen 2p ligands along Γ–X–M–Γ–R–X.",
      defaultKPath: KPATHS.cubic3d,
      subVariantKey: "oxide",
      subVariants: Object.entries(PEROVSKITE_PRESETS).map(([k, v]) => ({ id: k, label: v.label })),
      params: [
        { key: "oxide", label: "Perovskite Oxide", type: "select", val: "SrTiO3", options: Object.keys(PEROVSKITE_PRESETS) },
        { key: "Vpd_s", label: "V_pdσ (eV)",       min: -3.5, max: -0.8, step: 0.05, val: -2.20 },
        { key: "Vpd_p", label: "V_pdπ (eV)",       min: 0.4,  max: 2.2,  step: 0.05, val: 1.15 },
        { key: "dq",    label: "Crystal field 10Dq (eV)", min: 0.0, max: 3.5, step: 0.05, val: 1.55 }
      ],
      onVariantChange(variantId, paramObj) {
        const m = PEROVSKITE_PRESETS[variantId];
        if (m) { paramObj.Vpd_s = m.Vpd_s; paramObj.Vpd_p = m.Vpd_p; paramObj.dq = Number((m.eEg - m.eT2g).toFixed(2)); }
      },
      build(p, extra) {
        const pr = PEROVSKITE_PRESETS[p.oxide] || PEROVSKITE_PRESETS.SrTiO3;
        const a = pr.a;
        const bSp = p.oxide === "SrVO3" ? "V" : "Ti";
        const eEg = pr.eT2g + (Number(p.dq) || 1.55);
        const skBO = { Vdp_s: p.Vpd_s, Vdp_p: p.Vpd_p, Vpd_s: p.Vpd_s, Vpd_p: p.Vpd_p };
        const skOO = { Vpp_s: pr.Vpp_s, Vpp_p: pr.Vpp_p };
        const hoppings = [
          // 6 octahedral B–O bonds
          { slaterKoster: true, siteA: 0, siteB: 1, R: [0, 0, 0],  skParams: skBO, addHermitian: true },
          { slaterKoster: true, siteA: 0, siteB: 1, R: [-1, 0, 0], skParams: skBO, addHermitian: true },
          { slaterKoster: true, siteA: 0, siteB: 2, R: [0, 0, 0],  skParams: skBO, addHermitian: true },
          { slaterKoster: true, siteA: 0, siteB: 2, R: [0, -1, 0], skParams: skBO, addHermitian: true },
          { slaterKoster: true, siteA: 0, siteB: 3, R: [0, 0, 0],  skParams: skBO, addHermitian: true },
          { slaterKoster: true, siteA: 0, siteB: 3, R: [0, 0, -1], skParams: skBO, addHermitian: true },
          // 12 octahedral edge O–O bonds
          { slaterKoster: true, siteA: 1, siteB: 2, R: [0, 0, 0],  skParams: skOO, addHermitian: true },
          { slaterKoster: true, siteA: 1, siteB: 2, R: [1, 0, 0],  skParams: skOO, addHermitian: true },
          { slaterKoster: true, siteA: 1, siteB: 2, R: [0, -1, 0], skParams: skOO, addHermitian: true },
          { slaterKoster: true, siteA: 1, siteB: 2, R: [1, -1, 0], skParams: skOO, addHermitian: true },
          { slaterKoster: true, siteA: 1, siteB: 3, R: [0, 0, 0],  skParams: skOO, addHermitian: true },
          { slaterKoster: true, siteA: 1, siteB: 3, R: [1, 0, 0],  skParams: skOO, addHermitian: true },
          { slaterKoster: true, siteA: 1, siteB: 3, R: [0, 0, -1], skParams: skOO, addHermitian: true },
          { slaterKoster: true, siteA: 1, siteB: 3, R: [1, 0, -1], skParams: skOO, addHermitian: true },
          { slaterKoster: true, siteA: 2, siteB: 3, R: [0, 0, 0],  skParams: skOO, addHermitian: true },
          { slaterKoster: true, siteA: 2, siteB: 3, R: [0, 1, 0],  skParams: skOO, addHermitian: true },
          { slaterKoster: true, siteA: 2, siteB: 3, R: [0, 0, -1], skParams: skOO, addHermitian: true },
          { slaterKoster: true, siteA: 2, siteB: 3, R: [0, 1, -1], skParams: skOO, addHermitian: true }
        ];
        const oOrbs = [{ orb: "px", onsite: pr.eO }, { orb: "py", onsite: pr.eO }, { orb: "pz", onsite: pr.eO }];
        return {
          dim: 3,
          lattice: [[a, 0, 0], [0, a, 0], [0, 0, a]],
          sites: [
            {
              species: bSp, label: bSp, sublattice: bSp, frac: [0, 0, 0],
              orbitals: [
                { orb: "dxy", onsite: pr.eT2g }, { orb: "dyz", onsite: pr.eT2g }, { orb: "dzx", onsite: pr.eT2g },
                { orb: "dx2-y2", onsite: eEg },  { orb: "dz2", onsite: eEg }
              ]
            },
            { species: "O", label: "Ox", sublattice: "O", frac: [0.5, 0, 0], orbitals: oOrbs },
            { species: "O", label: "Oy", sublattice: "O", frac: [0, 0.5, 0], orbitals: oOrbs },
            { species: "O", label: "Oz", sublattice: "O", frac: [0, 0, 0.5], orbitals: oOrbs }
          ],
          hoppings,
          defaultFilling: pr.filling,
          ...extra
        };
      }
    },

    // 16. 2D Ferromagnetic Honeycomb CrI3 / Quantum Anomalous Hall (QAH) Insulator
    {
      id: "cri3_qah",
      category: "Topological & Flat-Band",
      name: "2D Ferromagnetic Honeycomb / QAH (CrI₃)",
      shortName: "2D FM Honeycomb / QAH",
      dim: 2,
      formula: "H_{QAH} = t∑⟨ij⟩c_{i}^{†}c_{j} + iλ_{SO}∑⟪ij⟫ν_{ij}s_{z} + M_{z}s_{z} + iλ_{R}(s×d̂)_{z}",
      formulaLatex: "H_{\\text{QAH}} = t\\sum_{\\langle ij\\rangle} c_i^\\dagger c_j + i\\lambda_{\\text{SO}}\\sum_{\\langle\\!\\langle ij\\rangle\\!\\rangle}\\nu_{ij}s_z c_i^\\dagger c_j + M_z s_z + i\\lambda_R(\\mathbf{s}\\times\\hat{\\mathbf{d}})_z",
      reference: "Z. Qiao et al., PRB 82, 161414(R) (2010); 2D FM CrI₃ / Magnetic Chern Insulator",
      description: "2D ferromagnetic honeycomb Chern insulator combining exchange field M_z, Rashba SOC λ_R, and intrinsic SOC λ_SO to realize quantized Hall conductivity σ_xy = C e²/h.",
      defaultKPath: KPATHS.hex2d_valley,
      params: [
        { key: "t1",     label: "NN hopping t (eV)",       min: -2.5, max: -0.2, step: 0.05, val: -1.10 },
        { key: "magZ",   label: "FM Exchange M_z (eV)",    min: 0.0,  max: 1.2,  step: 0.02, val: 0.35 },
        { key: "rashba", label: "Rashba SOC λ_R (eV)",     min: 0.0,  max: 0.6,  step: 0.02, val: 0.22 },
        { key: "lamSO",  label: "Intrinsic SOC λ_SO (eV)", min: 0.0,  max: 0.3,  step: 0.01, val: 0.06 }
      ],
      build(p, extra) {
        const A = makeHexLattice120(6.87, 18.0);
        const nnR = [[0, 0, 0], [0, -1, 0], [-1, -1, 0]];
        const nnnCW = [[1, 0, 0], [0, 1, 0], [-1, -1, 0]];
        const hoppings = nnR.map(R => ({ a: 0, b: 1, R, re: p.t1, im: 0, addHermitian: true }));
        if (Math.abs(p.lamSO) > 1e-6) {
          nnnCW.forEach(R => {
            hoppings.push({ a: 0, b: 0, spinA: 0, spinB: 0, R, re: 0, im: +p.lamSO, addHermitian: true });
            hoppings.push({ a: 0, b: 0, spinA: 1, spinB: 1, R, re: 0, im: -p.lamSO, addHermitian: true });
            hoppings.push({ a: 1, b: 1, spinA: 0, spinB: 0, R, re: 0, im: -p.lamSO, addHermitian: true });
            hoppings.push({ a: 1, b: 1, spinA: 1, spinB: 1, R, re: 0, im: +p.lamSO, addHermitian: true });
          });
        }
        const basePert = (extra && extra.perturbations) || {};
        return {
          dim: 2,
          spinful: true,
          lattice: A,
          sites: [
            { species: "Cr", label: "Cr1", sublattice: "A", frac: [0, 0, 0],         orbitals: [{ orb: "pz", onsite: 0 }] },
            { species: "Cr", label: "Cr2", sublattice: "B", frac: [1 / 3, 2 / 3, 0], orbitals: [{ orb: "pz", onsite: 0 }] }
          ],
          hoppings,
          rashbaBonds: nnR.map(R => ({ siteA: 0, siteB: 1, R, addHermitian: true })),
          defaultFilling: 2,
          ...extra,
          perturbations: {
            ...basePert,
            rashba: (Number(p.rashba) || 0) + (basePert.rashba || 0),
            magZ: (Number(p.magZ) || 0) + (basePert.magZ || 0)
          }
        };
      }
    },

    // 17. 2D vdW Bilayer TMD Heterostructure (6-Band / 12-Band Type-II + Exact Supercell Zone Folding)
    {
      id: "tmd_hetero_bilayer",
      category: "2D Materials & Spin-Valley",
      name: "2D vdW Bilayer TMD Heterostructure (MoSe₂/WS₂)",
      shortName: "vdW Bilayer Heterostructure",
      dim: 2,
      formula: "H_{het}(k) = H_{L1}^{TNN}(k) ⊕ [H_{L2}^{TNN}(k) + ΔE_{off}] + V_{⊥}(t_{⊥z}, t_{⊥xy})",
      formulaLatex: "H_{\\text{het}}(\\mathbf{k}) = \\begin{pmatrix} H_{L_1}^{\\text{TNN}}(\\mathbf{k}) & V_{\\perp} \\\\ V_{\\perp}^\\dagger & H_{L_2}^{\\text{TNN}}(\\mathbf{k}) + \\Delta E_{\\text{off}} \\end{pmatrix}",
      reference: "Type-II vdW TMD Heterostructures (MoSe₂/WS₂, MoS₂/WSe₂, MoS₂/WS₂) — Liu TNN + Interlayer Coupling",
      description: "6-band (or 12-band spinful) 2D van der Waals bilayer TMD heterostructure coupling two transition-metal d-orbital layers with tunable band offset ΔE_off, interlayer vdW hopping V_⊥, and exact n×m supercell Bloch zone-folding.",
      defaultKPath: KPATHS.hex2d_valley,
      subVariantKey: "heteroPair",
      subVariants: [
        { id: "MoSe2_WS2",  label: "MoSe₂ / WS₂ (Type-II)" },
        { id: "MoS2_WSe2",  label: "MoS₂ / WSe₂ (Type-II)" },
        { id: "MoS2_WS2",   label: "MoS₂ / WS₂ (Type-II)" },
        { id: "MoSe2_WSe2", label: "MoSe₂ / WSe₂ (Type-II)" }
      ],
      params: [
        { key: "heteroPair", label: "Bilayer Pair",                type: "select", val: "MoSe2_WS2", options: ["MoSe2_WS2", "MoS2_WSe2", "MoS2_WS2", "MoSe2_WSe2"] },
        { key: "offset",     label: "Band Offset ΔE_off (eV)",     min: -1.5, max: 1.5,  step: 0.02,  val: 0.16 },
        { key: "tPerpZ",     label: "Interlayer t_⊥(dz²) (eV)",    min: -0.6, max: 0.6,  step: 0.01,  val: 0.22 },
        { key: "tPerpXY",    label: "Interlayer t_⊥(dxy) (eV)",    min: -0.3, max: 0.3,  step: 0.01,  val: -0.05 },
        { key: "eps1A",      label: "L1 Δε₁ (d_z²) (eV)",          min: -1.0, max: 1.0,  step: 0.02,  val: 0.00 },
        { key: "eps2A",      label: "L1 Δε₂ (d_xy/x²−y²) (eV)",    min: -1.0, max: 1.0,  step: 0.02,  val: 0.00 },
        { key: "eps1B",      label: "L2 Δε₁ (d_z²) (eV)",          min: -1.0, max: 1.0,  step: 0.02,  val: -0.25 },
        { key: "eps2B",      label: "L2 Δε₂ (d_xy/x²−y²) (eV)",    min: -1.0, max: 1.0,  step: 0.02,  val: 0.10 },
        { key: "sc1",        label: "Layer 1 Hopping Scale (×)",   min: 0.65, max: 1.45, step: 0.02,  val: 1.00 },
        { key: "sc2",        label: "Layer 2 Hopping Scale (×)",   min: 0.65, max: 1.45, step: 0.02,  val: 1.00 }
      ],
      build(p, extra) {
        const pairStr = String(p.heteroPair || "MoSe2_WS2");
        const parts = pairStr.split("_");
        const key1 = TMD_TNN_PRESETS[p.layer1 || parts[0]] ? (p.layer1 || parts[0]) : "MoSe2";
        const key2 = TMD_TNN_PRESETS[p.layer2 || parts[1]] ? (p.layer2 || parts[1]) : "WS2";
        const m1 = TMD_TNN_PRESETS[key1] || TMD_TNN_PRESETS.MoSe2;
        const m2 = TMD_TNN_PRESETS[key2] || TMD_TNN_PRESETS.WS2;
        const a1 = (TMD_PRESETS[key1] || TMD_PRESETS.MoSe2).a;
        const a2 = (TMD_PRESETS[key2] || TMD_PRESETS.WS2).a;
        const aLat = Number(p.a) > 1.5 ? Number(p.a) : 0.5 * (a1 + a2);
        const is120 = Number(p.hexAngle) !== 60;
        const s3 = Math.sqrt(3);
        const A = is120 ? makeHexLattice120(aLat, 24.0) : makeHexLattice(aLat, 24.0);
        const D3 = [[1, 0, 0], [0, -0.5, -0.5 * s3], [0, 0.5 * s3, -0.5]];
        const D3T = mat3T(D3), D3_2 = mat3Mul(D3, D3), D3_2T = mat3T(D3_2);
        const NN_R  = is120 ? [[1, 0, 0], [0, 1, 0], [-1, -1, 0]] : [[1, 0, 0], [-1, 1, 0], [0, -1, 0]];
        const NNN_R = is120 ? [[1, 2, 0], [-2, -1, 0], [1, -1, 0]] : [[-1, 2, 0], [-1, -1, 0], [2, -1, 0]];
        const TNN_R = is120 ? [[2, 0, 0], [0, 2, 0], [-2, -2, 0]] : [[2, 0, 0], [-2, 2, 0], [0, -2, 0]];

        const hoppings = [];
        const addLayer = (m, orbOff, sc) => {
          const addMatPair = (R, M3) => {
            const mR = [-R[0], -R[1], -R[2]];
            for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
              const v = M3[i][j] * sc;
              if (Math.abs(v) > 1e-12) {
                hoppings.push({ a: orbOff + i, b: orbOff + j, R, re: v, im: 0 });
                hoppings.push({ a: orbOff + j, b: orbOff + i, R: mR, re: v, im: 0 });
              }
            }
          };
          const addC3 = (Rs, E1) => {
            addMatPair(Rs[0], E1);
            addMatPair(Rs[1], mat3Mul(mat3Mul(D3, E1), D3T));
            addMatPair(Rs[2], mat3Mul(mat3Mul(D3_2, E1), D3_2T));
          };
          addC3(NN_R,  [[m.t0, m.t1, m.t2], [-m.t1, m.t11, m.t12], [m.t2, -m.t12, m.t22]]);
          addC3(NNN_R, [[m.r0, 0, m.r1], [0, m.r11, 0], [m.r2, 0, m.r22]]);
          addC3(TNN_R, [[m.u0, m.u1, m.u2], [-m.u1, m.u11, m.u12], [m.u2, -m.u12, m.u22]]);
        };

        const sc1 = Number(p.sc1 ?? 1.0), sc2 = Number(p.sc2 ?? 1.0);
        addLayer(m1, 0, sc1);
        addLayer(m2, 3, sc2);

        // Interlayer vdW coupling V_perp between Layer 1 (0,1,2) and Layer 2 (3,4,5)
        const tz = Number(p.tPerpZ ?? 0.22);
        const txy = Number(p.tPerpXY ?? -0.05);
        if (Math.abs(tz) > 1e-10) hoppings.push({ a: 0, b: 3, R: [0, 0, 0], re: tz, im: 0, addHermitian: true });
        if (Math.abs(txy) > 1e-10) {
          hoppings.push({ a: 1, b: 4, R: [0, 0, 0], re: txy, im: 0, addHermitian: true });
          hoppings.push({ a: 2, b: 5, R: [0, 0, 0], re: txy, im: 0, addHermitian: true });
        }

        const off = Number(p.offset ?? 0.16);
        const e1A = m1.eps1 + Number(p.eps1A ?? 0);
        const e2A = m1.eps2 + Number(p.eps2A ?? 0);
        const e1B = m2.eps1 + Number(p.eps1B ?? -0.25) + off;
        const e2B = m2.eps2 + Number(p.eps2B ?? 0.10) + off;
        const basePert = (extra && extra.perturbations) || {};
        const wantSpin = Boolean(p.spinful || basePert.spinful || Math.abs(Number(basePert.lambdaSoc) || 0) > 1e-9);
        const sp1 = key1.startsWith("W") ? "W" : "Mo";
        const sp2 = key2.startsWith("W") ? "W" : "Mo";
        const fold = Array.isArray(p.supercellFold) && p.supercellFold.length === 3 ? p.supercellFold : [1, 1, 1];

        return {
          dim: 2,
          spinful: wantSpin,
          supercellFold: fold,
          lattice: A,
          sites: [
            {
              species: sp1, label: `${key1} (${sp1})`, sublattice: key1, socScale: (m1.lambdaSoc || 0.08) / 0.08,
              frac: [1 / 3, 2 / 3, 0.36],
              orbitals: [{ orb: "dz2", onsite: e1A }, { orb: "dxy", onsite: e2A }, { orb: "dx2-y2", onsite: e2A }]
            },
            {
              species: sp2, label: `${key2} (${sp2})`, sublattice: key2, socScale: (m2.lambdaSoc || 0.08) / 0.08,
              frac: [1 / 3, 2 / 3, 0.64],
              orbitals: [{ orb: "dz2", onsite: e1B }, { orb: "dxy", onsite: e2B }, { orb: "dx2-y2", onsite: e2B }]
            }
          ],
          hoppings,
          rashbaBonds: NN_R.map(R => ({ siteA: 0, siteB: 0, R, addHermitian: true }))
            .concat(NN_R.map(R => ({ siteA: 1, siteB: 1, R, addHermitian: true }))),
          defaultFilling: wantSpin ? 4 : 2,
          ...extra,
          perturbations: {
            ...basePert,
            spinful: wantSpin,
            lambdaSoc: wantSpin ? (Number(basePert.lambdaSoc) || 0.08) : 0
          }
        };
      }
    }
  ];

  function getModelById(id) {
    return MODELS.find(m => m.id === id) || MODELS[0];
  }

  function getDefaultParamValues(model) {
    const out = {};
    (model.params || []).forEach(p => { out[p.key] = p.val; });
    return out;
  }

  // ==========================================================================
  // Universal Periodic-Table Harrison Atomic TB Database (Any Arbitrary Crystal)
  // Energies in eV (relative to universal vacuum/valence reference), rCov/rd in Å
  // ==========================================================================
  const ATOMIC_TB_DB = {
    H:  { Z: 1,  rCov: 0.37, es: -13.6, ep:  0.0,  ed:  0.0,  rd: 0.0,  soc: 0.000, zVal: 1,  def: "s" },
    Li: { Z: 3,  rCov: 1.28, es: -5.4,  ep: -3.5,  ed:  0.0,  rd: 0.0,  soc: 0.000, zVal: 1,  def: "s" },
    Be: { Z: 4,  rCov: 0.96, es: -8.4,  ep: -4.2,  ed:  0.0,  rd: 0.0,  soc: 0.000, zVal: 2,  def: "sp3" },
    B:  { Z: 5,  rCov: 0.84, es: -12.5, ep: -6.6,  ed:  0.0,  rd: 0.0,  soc: 0.002, zVal: 3,  def: "p" },
    C:  { Z: 6,  rCov: 0.76, es: -17.5, ep: -8.9,  ed:  0.0,  rd: 0.0,  soc: 0.004, zVal: 4,  def: "pz" },
    N:  { Z: 7,  rCov: 0.71, es: -23.0, ep: -11.5, ed:  0.0,  rd: 0.0,  soc: 0.009, zVal: 5,  def: "p" },
    O:  { Z: 8,  rCov: 0.66, es: -29.1, ep: -14.1, ed:  0.0,  rd: 0.0,  soc: 0.018, zVal: 6,  def: "p" },
    F:  { Z: 9,  rCov: 0.57, es: -36.0, ep: -17.0, ed:  0.0,  rd: 0.0,  soc: 0.032, zVal: 7,  def: "p" },
    Na: { Z: 11, rCov: 1.66, es: -5.1,  ep: -3.0,  ed:  0.0,  rd: 0.0,  soc: 0.002, zVal: 1,  def: "s" },
    Mg: { Z: 12, rCov: 1.41, es: -6.9,  ep: -3.0,  ed:  0.0,  rd: 0.0,  soc: 0.005, zVal: 2,  def: "s" },
    Al: { Z: 13, rCov: 1.21, es: -10.1, ep: -4.9,  ed:  0.0,  rd: 0.0,  soc: 0.014, zVal: 3,  def: "p" },
    Si: { Z: 14, rCov: 1.11, es: -13.5, ep: -6.5,  ed:  0.0,  rd: 0.0,  soc: 0.020, zVal: 4,  def: "sp3" },
    P:  { Z: 15, rCov: 1.07, es: -17.1, ep: -8.3,  ed:  0.0,  rd: 0.0,  soc: 0.035, zVal: 5,  def: "p" },
    S:  { Z: 16, rCov: 1.05, es: -20.8, ep: -10.3, ed:  0.0,  rd: 0.0,  soc: 0.050, zVal: 6,  def: "p" },
    Cl: { Z: 17, rCov: 1.02, es: -24.6, ep: -12.3, ed:  0.0,  rd: 0.0,  soc: 0.072, zVal: 7,  def: "p" },
    K:  { Z: 19, rCov: 2.03, es: -4.3,  ep: -2.4,  ed:  0.0,  rd: 0.0,  soc: 0.006, zVal: 1,  def: "s" },
    Ca: { Z: 20, rCov: 1.76, es: -5.3,  ep: -2.5,  ed: -2.0,  rd: 1.25, soc: 0.010, zVal: 2,  def: "s" },
    Sc: { Z: 21, rCov: 1.70, es: -5.7,  ep: -2.8,  ed: -4.7,  rd: 1.24, soc: 0.015, zVal: 3,  def: "d3" },
    Ti: { Z: 22, rCov: 1.60, es: -6.0,  ep: -3.0,  ed: -5.5,  rd: 1.08, soc: 0.020, zVal: 4,  def: "d3" },
    V:  { Z: 23, rCov: 1.53, es: -6.3,  ep: -3.2,  ed: -6.3,  rd: 0.98, soc: 0.028, zVal: 5,  def: "d3" },
    Cr: { Z: 24, rCov: 1.39, es: -6.5,  ep: -3.3,  ed: -7.0,  rd: 0.90, soc: 0.036, zVal: 6,  def: "d3" },
    Mn: { Z: 25, rCov: 1.39, es: -6.7,  ep: -3.5,  ed: -7.7,  rd: 0.86, soc: 0.045, zVal: 7,  def: "d3" },
    Fe: { Z: 26, rCov: 1.32, es: -7.0,  ep: -3.7,  ed: -8.3,  rd: 0.80, soc: 0.055, zVal: 8,  def: "d3" },
    Co: { Z: 27, rCov: 1.26, es: -7.3,  ep: -3.8,  ed: -8.9,  rd: 0.76, soc: 0.068, zVal: 9,  def: "d3" },
    Ni: { Z: 28, rCov: 1.24, es: -7.5,  ep: -3.9,  ed: -9.5,  rd: 0.71, soc: 0.082, zVal: 10, def: "d3" },
    Cu: { Z: 29, rCov: 1.32, es: -7.7,  ep: -4.0,  ed: -10.5, rd: 0.67, soc: 0.100, zVal: 11, def: "d3" },
    Zn: { Z: 30, rCov: 1.22, es: -8.4,  ep: -4.2,  ed: -14.0, rd: 0.60, soc: 0.040, zVal: 2,  def: "s" },
    Ga: { Z: 31, rCov: 1.22, es: -11.4, ep: -4.9,  ed: -18.0, rd: 0.0,  soc: 0.058, zVal: 3,  def: "sp3" },
    Ge: { Z: 32, rCov: 1.20, es: -14.4, ep: -6.4,  ed:  0.0,  rd: 0.0,  soc: 0.095, zVal: 4,  def: "sp3" },
    As: { Z: 33, rCov: 1.19, es: -17.3, ep: -7.9,  ed:  0.0,  rd: 0.0,  soc: 0.140, zVal: 5,  def: "p" },
    Se: { Z: 34, rCov: 1.20, es: -20.3, ep: -9.5,  ed:  0.0,  rd: 0.0,  soc: 0.195, zVal: 6,  def: "p" },
    Br: { Z: 35, rCov: 1.20, es: -23.4, ep: -11.2, ed:  0.0,  rd: 0.0,  soc: 0.270, zVal: 7,  def: "p" },
    Sr: { Z: 38, rCov: 1.95, es: -4.9,  ep: -2.4,  ed: -2.0,  rd: 1.40, soc: 0.030, zVal: 2,  def: "s" },
    Y:  { Z: 39, rCov: 1.90, es: -5.3,  ep: -2.6,  ed: -4.5,  rd: 1.58, soc: 0.045, zVal: 3,  def: "d3" },
    Zr: { Z: 40, rCov: 1.75, es: -5.6,  ep: -2.8,  ed: -5.4,  rd: 1.41, soc: 0.060, zVal: 4,  def: "d3" },
    Nb: { Z: 41, rCov: 1.64, es: -5.9,  ep: -3.0,  ed: -6.4,  rd: 1.28, soc: 0.075, zVal: 5,  def: "d3" },
    Mo: { Z: 42, rCov: 1.54, es: -6.2,  ep: -3.2,  ed: -7.4,  rd: 1.20, soc: 0.090, zVal: 6,  def: "d3" },
    Ru: { Z: 44, rCov: 1.46, es: -6.8,  ep: -3.5,  ed: -8.6,  rd: 1.05, soc: 0.125, zVal: 8,  def: "d3" },
    Rh: { Z: 45, rCov: 1.42, es: -7.1,  ep: -3.6,  ed: -9.3,  rd: 0.99, soc: 0.145, zVal: 9,  def: "d3" },
    Pd: { Z: 46, rCov: 1.39, es: -7.4,  ep: -3.8,  ed: -10.1, rd: 0.94, soc: 0.170, zVal: 10, def: "d3" },
    Ag: { Z: 47, rCov: 1.45, es: -7.5,  ep: -3.8,  ed: -11.5, rd: 0.89, soc: 0.195, zVal: 11, def: "d3" },
    Cd: { Z: 48, rCov: 1.44, es: -7.7,  ep: -3.9,  ed: -14.5, rd: 0.80, soc: 0.120, zVal: 2,  def: "s" },
    In: { Z: 49, rCov: 1.42, es: -10.1, ep: -4.7,  ed:  0.0,  rd: 0.0,  soc: 0.170, zVal: 3,  def: "sp3" },
    Sn: { Z: 50, rCov: 1.39, es: -12.5, ep: -5.9,  ed:  0.0,  rd: 0.0,  soc: 0.250, zVal: 4,  def: "sp3" },
    Sb: { Z: 51, rCov: 1.39, es: -14.8, ep: -7.2,  ed:  0.0,  rd: 0.0,  soc: 0.340, zVal: 5,  def: "p" },
    Te: { Z: 52, rCov: 1.38, es: -17.1, ep: -8.6,  ed:  0.0,  rd: 0.0,  soc: 0.440, zVal: 6,  def: "p" },
    I:  { Z: 53, rCov: 1.39, es: -19.4, ep: -9.9,  ed:  0.0,  rd: 0.0,  soc: 0.540, zVal: 7,  def: "p" },
    Ba: { Z: 56, rCov: 2.15, es: -4.4,  ep: -2.2,  ed: -2.5,  rd: 1.60, soc: 0.080, zVal: 2,  def: "s" },
    Hf: { Z: 72, rCov: 1.75, es: -6.1,  ep: -3.1,  ed: -5.8,  rd: 1.44, soc: 0.180, zVal: 4,  def: "d3" },
    Ta: { Z: 73, rCov: 1.70, es: -6.4,  ep: -3.2,  ed: -6.8,  rd: 1.34, soc: 0.220, zVal: 5,  def: "d3" },
    W:  { Z: 74, rCov: 1.62, es: -6.7,  ep: -3.4,  ed: -7.8,  rd: 1.27, soc: 0.260, zVal: 6,  def: "d3" },
    Re: { Z: 75, rCov: 1.51, es: -7.0,  ep: -3.5,  ed: -8.6,  rd: 1.20, soc: 0.300, zVal: 7,  def: "d3" },
    Ir: { Z: 77, rCov: 1.41, es: -7.6,  ep: -3.8,  ed: -10.1, rd: 1.08, soc: 0.410, zVal: 9,  def: "d3" },
    Pt: { Z: 78, rCov: 1.36, es: -8.0,  ep: -4.0,  ed: -10.9, rd: 1.04, soc: 0.470, zVal: 10, def: "d3" },
    Au: { Z: 79, rCov: 1.36, es: -8.2,  ep: -4.1,  ed: -12.0, rd: 1.01, soc: 0.550, zVal: 11, def: "d3" },
    Pb: { Z: 82, rCov: 1.46, es: -12.1, ep: -5.8,  ed:  0.0,  rd: 0.0,  soc: 0.720, zVal: 4,  def: "p" },
    Bi: { Z: 83, rCov: 1.48, es: -14.2, ep: -6.9,  ed:  0.0,  rd: 0.0,  soc: 0.900, zVal: 5,  def: "p" }
  };

  const BASIS_PRESETS = {
    s:   ["s"],
    pz:  ["pz"],
    p:   ["px", "py", "pz"],
    sp3: ["s", "px", "py", "pz"],
    d3:  ["dz2", "dxy", "dx2-y2"],
    d5:  ["dxy", "dyz", "dzx", "dx2-y2", "dz2"],
    spd: ["s", "px", "py", "pz", "dxy", "dyz", "dzx", "dx2-y2", "dz2"]
  };

  function getAtomicTB(species) {
    const sym = String(species || "X").replace(/[^A-Za-z]/g, "");
    const norm = sym.length ? sym[0].toUpperCase() + sym.slice(1).toLowerCase() : "X";
    return ATOMIC_TB_DB[norm] || { Z: 14, rCov: 1.25, es: -11.0, ep: -5.5, ed: -7.0, rd: 0.9, soc: 0.05, zVal: 4, def: "p" };
  }

  function computeHarrisonSK(elA, elB, dist, skScale = 1.0, skOverrides = null, channelScales = null) {
    const A = getAtomicTB(elA), B = getAtomicTB(elB);
    const d = Math.max(0.85, Number(dist) || 2.5);
    const h2m = 7.619964; // hbar^2 / m_0 in eV * A^2
    const invD2 = h2m / (d * d);
    const rdA = A.rd > 0.1 ? A.rd : 0.9, rdB = B.rd > 0.1 ? B.rd : 0.9;
    const invD35A = h2m * Math.pow(rdA, 1.5) / Math.pow(d, 3.5);
    const invD35B = h2m * Math.pow(rdB, 1.5) / Math.pow(d, 3.5);
    const invD5 = h2m * Math.pow(rdA * rdB, 1.5) / Math.pow(d, 5.0);
    const cs = channelScales || {};
    const ppS = Number.isFinite(cs.pp) ? cs.pp : 1.0;
    const pdS = Number.isFinite(cs.pd) ? cs.pd : 1.0;
    const ddS = Number.isFinite(cs.dd) ? cs.dd : 1.0;
    // Clamp magnitudes gently for very short bonds so arbitrary unrelaxed inputs never blow up
    const cap = (v, lim = 6.5) => Math.max(-lim, Math.min(lim, v * skScale));
    const sk = {
      Vss_s: cap(-1.40 * invD2 * ppS),
      Vsp_s: cap(+1.84 * invD2 * ppS),
      Vps_s: cap(+1.84 * invD2 * ppS),
      Vpp_s: cap(+3.24 * invD2 * ppS),
      Vpp_p: cap(-0.81 * invD2 * ppS),
      Vsd_s: cap(-3.16 * invD35B * pdS),
      Vds_s: cap(-3.16 * invD35A * pdS),
      Vpd_s: cap(-2.95 * invD35B * pdS),
      Vpd_p: cap(+1.36 * invD35B * pdS),
      Vdp_s: cap(-2.95 * invD35A * pdS),
      Vdp_p: cap(+1.36 * invD35A * pdS),
      Vdd_s: cap(-16.2 * invD5 * ddS, 4.5),
      Vdd_p: cap(+8.75 * invD5 * ddS, 3.5),
      Vdd_d: cap(-1.62 * invD5 * ddS, 2.0)
    };
    if (skOverrides && typeof skOverrides === "object") {
      Object.keys(skOverrides).forEach(k => {
        if (Number.isFinite(skOverrides[k])) sk[k] = skOverrides[k];
      });
    }
    return sk;
  }

  // ---- Neighbor Shell Analyzer (1NN / 2NN / 3NN Radii) & Inversion Symmetry Check ----
  function analyzeCrystalShells(struct) {
    const P = global.TB_PHYSICS;
    if (!struct?.lattice || !struct?.atoms?.length) return { shells: [], r1NN: 2.8, r2NN: 4.2, r3NN: 5.5, hasInversion: false };
    const A = struct.lattice;
    const atoms = struct.atoms.slice(0, 24);
    const n = atoms.length;
    const pos = atoms.map(a => P.fracToCart(A, a.frac));

    // Check spatial inversion symmetry P around cell origin or midpoint of any pair of like atoms
    const wrap1 = (v) => ((v % 1) + 1) % 1;
    const fracDist = (f1, f2) => {
      let dx = Math.abs(wrap1(f1[0]) - wrap1(f2[0])); if (dx > 0.5) dx = 1 - dx;
      let dy = Math.abs(wrap1(f1[1]) - wrap1(f2[1])); if (dy > 0.5) dy = 1 - dy;
      let dz = Math.abs(wrap1(f1[2]) - wrap1(f2[2])); if (dz > 0.5) dz = 1 - dz;
      return Math.hypot(dx, dy, dz);
    };
    let hasInversion = false;
    const el0 = atoms[0].el || atoms[0].element;
    const candidates = [];
    for (let j = 0; j < n; j++) {
      if ((atoms[j].el || atoms[j].element) === el0) {
        candidates.push([
          0.5 * (atoms[0].frac[0] + atoms[j].frac[0]),
          0.5 * (atoms[0].frac[1] + atoms[j].frac[1]),
          0.5 * (atoms[0].frac[2] + atoms[j].frac[2])
        ]);
      }
    }
    for (const c of candidates) {
      let allMatch = true;
      for (let i = 0; i < n; i++) {
        const inv = [2 * c[0] - atoms[i].frac[0], 2 * c[1] - atoms[i].frac[1], 2 * c[2] - atoms[i].frac[2]];
        const eli = atoms[i].el || atoms[i].element;
        const found = atoms.some(a => (a.el || a.element) === eli && fracDist(a.frac, inv) < 0.035);
        if (!found) { allMatch = false; break; }
      }
      if (allMatch) { hasInversion = true; break; }
    }

    // Collect distinct pair distances up to 6.8 A
    const dists = [];
    for (let i = 0; i < n; i++) {
      for (let j = i; j < n; j++) {
        for (let rx = -2; rx <= 2; rx++) {
          for (let ry = -2; ry <= 2; ry++) {
            for (let rz = -1; rz <= 1; rz++) {
              if (i === j && rx === 0 && ry === 0 && rz === 0) continue;
              const d = P.vNorm(P.vSub(P.vAdd(P.fracToCart(A, [rx, ry, rz]), pos[j]), pos[i]));
              if (d > 0.6 && d <= 6.8) dists.push({ d, pair: `${atoms[i].el || "X"}–${atoms[j].el || "X"}` });
            }
          }
        }
      }
    }
    dists.sort((a, b) => a.d - b.d);
    const shells = [];
    dists.forEach(item => {
      const last = shells[shells.length - 1];
      if (last && Math.abs(item.d - last.r) < 0.22) {
        last.count++;
        last.rMax = Math.max(last.rMax, item.d);
      } else if (shells.length < 5) {
        shells.push({ idx: shells.length + 1, r: item.d, rMax: item.d, count: 1, pair: item.pair });
      }
    });
    const r1 = shells[0] ? Number((shells[0].rMax + 0.16).toFixed(2)) : 2.8;
    const r2 = shells[1] ? Number((shells[1].rMax + 0.16).toFixed(2)) : Number((r1 * 1.45).toFixed(2));
    const r3 = shells[2] ? Number((shells[2].rMax + 0.16).toFixed(2)) : Number((r2 * 1.30).toFixed(2));
    return { shells, r1NN: r1, r2NN: Math.min(6.2, r2), r3NN: Math.min(7.2, r3), hasInversion };
  }

  // ---- Automatic Exact Supercell / Primitive-Cell Reduction Detector ----
  // Detects if an uploaded N-atom supercell (e.g. 54-atom 3x3 WS2/MoSe2) is an exact n1 x n2 x n3
  // commensurate repetition of a smaller primitive unit cell (within 0.18 A relaxation tolerance).
  function detectSupercellReduction(struct, tolAng = 0.18) {
    const P = global.TB_PHYSICS;
    if (!struct?.lattice || !Array.isArray(struct.atoms) || struct.atoms.length < 4) {
      return { fold: [1, 1, 1], factor: 1, primStruct: struct };
    }
    const A = struct.lattice;
    const atoms = struct.atoms.map(a => {
      const el = String(a.el || a.element || "X").replace(/[^A-Za-z]/g, "");
      const sym = el ? el[0].toUpperCase() + el.slice(1).toLowerCase() : "X";
      const f = a.frac || [0, 0, 0];
      return { el: sym, frac: [((f[0] % 1) + 1) % 1, ((f[1] % 1) + 1) % 1, ((f[2] % 1) + 1) % 1] };
    });
    const N = atoms.length;

    const checkShift = (sx, sy, sz) => {
      for (let i = 0; i < N; i++) {
        const ai = atoms[i];
        const tx = (ai.frac[0] + sx) % 1, ty = (ai.frac[1] + sy) % 1, tz = (ai.frac[2] + sz) % 1;
        let found = false;
        for (let j = 0; j < N; j++) {
          if (atoms[j].el !== ai.el) continue;
          let dx = atoms[j].frac[0] - tx; dx -= Math.round(dx);
          let dy = atoms[j].frac[1] - ty; dy -= Math.round(dy);
          let dz = atoms[j].frac[2] - tz; dz -= Math.round(dz);
          const dc = P.fracToCart(A, [dx, dy, dz]);
          if (P.vNorm(dc) <= tolAng) { found = true; break; }
        }
        if (!found) return false;
      }
      return true;
    };

    // Prioritize largest commensurate factor first (4x4, 3x3, 2x2, 3x2, 2x3, 3x1, 1x3, 2x1, 1x2, 2x2x2)
    const candidates = [
      [4, 4, 1], [3, 3, 1], [2, 2, 2], [3, 2, 1], [2, 3, 1],
      [2, 2, 1], [4, 1, 1], [1, 4, 1], [3, 1, 1], [1, 3, 1],
      [2, 1, 1], [1, 2, 1], [1, 1, 2]
    ];
    for (const [nx, ny, nz] of candidates) {
      const fac = nx * ny * nz;
      if (N % fac !== 0 || N / fac < 2) continue;
      if (nx > 1 && !checkShift(1 / nx, 0, 0)) continue;
      if (ny > 1 && !checkShift(0, 1 / ny, 0)) continue;
      if (nz > 1 && !checkShift(0, 0, 1 / nz)) continue;

      const Aprim = [P.vScale(A[0], 1 / nx), P.vScale(A[1], 1 / ny), P.vScale(A[2], 1 / nz)];
      const primAtoms = [];
      for (let i = 0; i < N; i++) {
        const ai = atoms[i];
        const fp = [(ai.frac[0] * nx) % 1, (ai.frac[1] * ny) % 1, (ai.frac[2] * nz) % 1];
        let dup = false;
        for (let k = 0; k < primAtoms.length; k++) {
          if (primAtoms[k].el !== ai.el) continue;
          let dx = primAtoms[k].frac[0] - fp[0]; dx -= Math.round(dx);
          let dy = primAtoms[k].frac[1] - fp[1]; dy -= Math.round(dy);
          let dz = primAtoms[k].frac[2] - fp[2]; dz -= Math.round(dz);
          if (P.vNorm(P.fracToCart(Aprim, [dx, dy, dz])) <= tolAng * 1.35) { dup = true; break; }
        }
        if (!dup) primAtoms.push({ el: ai.el, frac: fp });
      }
      if (primAtoms.length === N / fac) {
        return {
          fold: [nx, ny, nz],
          factor: fac,
          primStruct: { comment: struct.comment || "Primitive", lattice: Aprim, atoms: primAtoms }
        };
      }
    }
    return { fold: [1, 1, 1], factor: 1, primStruct: struct };
  }

  // ---- Intelligent Crystal Fingerprint & Material Family Classifier ----
  function classifyCrystalStructure(struct, dftMeta = {}) {
    const P = global.TB_PHYSICS;
    const scInfo = detectSupercellReduction(struct);
    const effStruct = scInfo.factor > 1 ? scInfo.primStruct : struct;
    const A = effStruct.lattice;
    const atoms = effStruct.atoms || [];
    const origAtoms = struct.atoms || [];
    const counts = {};
    origAtoms.forEach(a => {
      const el = String(a.el || a.element || "X").replace(/[^A-Za-z]/g, "");
      const sym = el ? el[0].toUpperCase() + el.slice(1).toLowerCase() : "X";
      counts[sym] = (counts[sym] || 0) + 1;
    });
    const CHEM_RANK = (sym) => {
      if (["F","Cl","Br","I","At"].includes(sym)) return 500 + getAtomicTB(sym).Z;
      if (["O","S","Se","Te","Po"].includes(sym)) return 400 + getAtomicTB(sym).Z;
      if (["N","P","As","Sb","Bi"].includes(sym)) return 300 + getAtomicTB(sym).Z;
      if (["B","Al","Ga","In","Tl","C","Si","Ge","Sn","Pb"].includes(sym)) return 200 + getAtomicTB(sym).Z;
      return 100 + getAtomicTB(sym).Z;
    };
    const species = Object.keys(counts).sort((a, b) => CHEM_RANK(a) - CHEM_RANK(b));
    const gcd = (x, y) => (y === 0 ? x : gcd(y, x % y));
    const allCounts = Object.values(counts);
    const g = allCounts.reduce((acc, v) => gcd(acc, v), allCounts[0] || 1) || 1;
    const formulaFull = species.map(s => `${s}${counts[s] > 1 ? counts[s] : ""}`).join("");
    const formulaReduced = species.map(s => `${s}${counts[s] / g > 1 ? counts[s] / g : ""}`).join("");

    const aLen = P.vNorm(A[0]), bLen = P.vNorm(A[1]), cLen = P.vNorm(A[2]);
    const cosGam = P.vDot(A[0], A[1]) / ((aLen * bLen) || 1);
    const gamDeg = Math.acos(Math.max(-1, Math.min(1, cosGam))) * 180 / Math.PI;
    const { dim, kPath } = detectDimAndKPath(A, atoms);

    // Periodic-aware vacuum thickness & Janus mirror-symmetry check along z for 2D materials
    const zArr = atoms.map(a => ({ fz: ((a.frac?.[2] ?? 0) % 1 + 1) % 1, el: a.el || "" })).sort((u, v) => u.fz - v.fz);
    let maxGapZ = zArr.length ? (1.0 - zArr[zArr.length - 1].fz + zArr[0].fz) : 1.0;
    let vacEndIdx = 0; // index of first atom AFTER the largest vacuum gap (bottom of slab)
    for (let i = 1; i < zArr.length; i++) {
      const g = zArr[i].fz - zArr[i - 1].fz;
      if (g > maxGapZ) { maxGapZ = g; vacEndIdx = i; }
    }
    const slabSpanZ = Math.max(0, (1.0 - maxGapZ) * cLen);
    const vacuumA = dim === 2 ? Math.max(0, maxGapZ * cLen) : 0;
    const botEl = zArr.length ? zArr[vacEndIdx].el : "";
    const topEl = zArr.length ? zArr[(vacEndIdx - 1 + zArr.length) % zArr.length].el : "";
    // Detect internal vdW interlayer gap (2.4 - 5.2 A) to distinguish a 2D vdW heterostructure from a single Janus monolayer!
    let hasInternalVdwGap = false;
    if (dim === 2 && zArr.length >= 4) {
      for (let i = 0; i < zArr.length; i++) {
        const nxt = (i + 1) % zArr.length;
        if (nxt === vacEndIdx) continue; // skip external vacuum gap
        let dz = zArr[nxt].fz - zArr[i].fz;
        if (dz < 0) dz += 1.0;
        const dzAng = dz * cLen;
        if (dzAng >= 2.4 && dzAng <= 5.5) { hasInternalVdwGap = true; break; }
      }
    }
    const isJanus = dim === 2 && !hasInternalVdwGap && atoms.length >= 3 && topEl && botEl && topEl !== botEl && slabSpanZ > 1.2;

    const isHex = Math.abs(aLen - bLen) / Math.max(aLen, bLen, 1e-6) < 0.08 && (Math.abs(gamDeg - 60) < 6 || Math.abs(gamDeg - 120) < 6);
    const isSquare = Math.abs(aLen - bLen) / Math.max(aLen, bLen, 1e-6) < 0.06 && Math.abs(gamDeg - 90) < 5;
    const bravais = dim === 1 ? "1D Chain"
      : isHex ? `Hexagonal (${Math.round(gamDeg)}°)`
      : isSquare ? (dim === 3 && Math.abs(aLen - cLen) / Math.max(aLen, 1e-6) < 0.06 ? "Cubic" : "Square / Tetragonal")
      : Math.abs(gamDeg - 90) < 5 ? "Orthorhombic / Rectangular" : "Oblique / Triclinic";

    const TM_SET = new Set(["Sc","Ti","V","Cr","Mn","Fe","Co","Ni","Cu","Y","Zr","Nb","Mo","Ru","Rh","Pd","Hf","Ta","W","Re","Ir","Pt"]);
    const CHALC_SET = new Set(["S","Se","Te"]);
    const PNICT_SET = new Set(["N","P","As","Sb","Bi"]);
    const MAG_SET = new Set(["Fe","Co","Ni","Mn","Cr","V"]);

    const tmList = species.filter(s => TM_SET.has(s));
    const chalcList = species.filter(s => CHALC_SET.has(s));
    const pnictList = species.filter(s => PNICT_SET.has(s));
    const maxSoc = Math.max(...species.map(s => getAtomicTB(s).soc), 0);
    const hasDftSoc = Boolean(dftMeta.hasSOC);
    const hasHeavySOC = maxSoc >= 0.07 || hasDftSoc;
    const hasMagnetic = species.some(s => MAG_SET.has(s)) || Boolean(dftMeta.isSpinPolarized);
    const hexAngle = isHex ? (gamDeg > 90 ? 120 : 60) : 90;

    // Identify crystal family & best TB strategies
    let family = "UNIVERSAL_CRYSTAL";
    let familyLabel = `${dim}D ${bravais} Crystal`;
    let recommendedMethod = "universal_sk";
    let recommendedBasis = "auto";
    let recommendedPresetKey = null;
    const availableMethods = [
      { id: "universal_sk", label: "Universal Harrison SK (Full Crystal)" },
      { id: "frontier_sk",  label: "Frontier Minimal SK (Fast Near-EF)" }
    ];

    let recommendedHetero = null;
    if (dim === 2 && isHex && atoms.length === 3 && tmList.length === 1 && chalcList.length >= 1) {
      if (chalcList.length === 1 && ["Mo","W"].includes(tmList[0]) && ["S","Se"].includes(chalcList[0])) {
        family = "2H_TMD";
        familyLabel = `2H-${tmList[0]}${chalcList[0]}₂ Monolayer TMD${scInfo.factor > 1 ? ` (${scInfo.fold[0]}×${scInfo.fold[1]} Supercell)` : ""}`;
        recommendedPresetKey = `${tmList[0]}${chalcList[0]}2`;
        recommendedMethod = "effective_tmd";
        availableMethods.unshift({ id: "effective_tmd", label: `3-Band ${tmList[0]}-d + SOC (TNN Frontier Fit)` });
      } else {
        family = "JANUS_TMD";
        familyLabel = `2D Janus ${formulaReduced} Monolayer (Broken Mirror)`;
        recommendedPresetKey = tmList[0] === "W" ? "WS2" : "MoS2";
        recommendedMethod = "effective_tmd";
        availableMethods.unshift({ id: "effective_tmd", label: `3-Band ${tmList[0]}-d + SOC + Rashba (TNN Frontier)` });
      }
    } else if (dim === 2 && isHex && atoms.length === 6 && tmList.length >= 1 && tmList.every(t => ["Mo", "W"].includes(t)) && chalcList.length >= 1) {
      // Check if 2 vertically separated MX2 monolayers (vdW Bilayer / Heterostructure!)
      const tmAtoms = atoms.filter(a => ["Mo", "W"].includes(a.el)).map(a => ({ ...a, z: (((a.frac[2] % 1) + 1) % 1) * cLen }));
      const chAtoms = atoms.filter(a => CHALC_SET.has(a.el)).map(a => ({ ...a, z: (((a.frac[2] % 1) + 1) % 1) * cLen }));
      if (tmAtoms.length === 2 && chAtoms.length === 4) {
        let dzTm = Math.abs(tmAtoms[0].z - tmAtoms[1].z);
        dzTm = Math.min(dzTm, cLen - dzTm);
        if (dzTm >= 4.0) {
          tmAtoms.sort((u, v) => u.z - v.z);
          const layerKeyFor = (tm) => {
            const nearCh = chAtoms.filter(ch => {
              let dz = Math.abs(ch.z - tm.z); dz = Math.min(dz, cLen - dz);
              return dz < 2.6;
            });
            const chEl = nearCh.length ? nearCh[0].el : (chalcList[0] || "S");
            const k = `${tm.el}${chEl}2`;
            return TMD_TNN_PRESETS[k] ? k : (tm.el === "W" ? "WS2" : "MoS2");
          };
          const l1 = layerKeyFor(tmAtoms[0]);
          const l2 = layerKeyFor(tmAtoms[1]);
          family = "TMD_HETEROSTRUCTURE";
          familyLabel = `2D vdW Bilayer ${l2} / ${l1} Heterostructure${scInfo.factor > 1 ? ` (${scInfo.fold[0]}×${scInfo.fold[1]} Supercell)` : ""}`;
          recommendedHetero = { layer1: l1, layer2: l2, fold: scInfo.fold, aPrim: aLen };
          recommendedMethod = "effective_tmd_hetero";
          availableMethods.unshift({
            id: "effective_tmd_hetero",
            label: `6-Band ${l1}/${l2} vdW Bilayer TNN${scInfo.factor > 1 ? ` (${scInfo.fold[0]}×${scInfo.fold[1]} Folded)` : ""}`
          });
        }
      }
    } else if (dim === 2 && isHex && atoms.length >= 6 && atoms.length <= 8 && tmList.length === 1 && (species.includes("Si") || species.includes("Ge")) && pnictList.length >= 1) {
      family = "MA2Z4";
      familyLabel = isJanus ? `2D Janus Septuple-Layer ${formulaFull}` : `2D Septuple-Layer MA₂Z₄ (${formulaFull})`;
      const hasP = species.includes("P"), hasN = species.includes("N");
      recommendedPresetKey = tmList[0] === "W"
        ? ((hasN && hasP) ? "WSi2N2P2" : "WSi2N4")
        : ((hasN && hasP) ? "MoSi2N2P2" : "MoSi2N4");
      recommendedMethod = "effective_ma2z4";
      availableMethods.unshift(
        { id: "effective_ma2z4", label: `Septuple-Layer ${recommendedPresetKey} (2NN d+SOC+Rashba)` },
        { id: "effective_tmd", label: `3-Band ${tmList[0]}-d + SOC + Rashba (TNN Frontier)` }
      );
    } else if (dim === 2 && isHex && atoms.length === 2 && (formulaFull === "C2" || formulaFull === "BN" || formulaFull === "Si2" || formulaFull === "Ge2")) {
      family = "HONEYCOMB_2D";
      familyLabel = formulaFull === "C2" ? "2D Graphene Honeycomb" : formulaFull === "BN" ? "2D Hexagonal BN" : `2D Buckled ${formulaFull}`;
      recommendedMethod = "effective_honeycomb";
      availableMethods.unshift({ id: "effective_honeycomb", label: "Honeycomb pz Dirac/Gapped TB" });
    } else if (dim === 3 && atoms.length <= 8 && (formulaReduced === "Si" || formulaReduced === "Ge" || formulaReduced === "GaAs" || formulaReduced === "AsGa")) {
      family = "ZINCBLENDE_DIAMOND_3D";
      familyLabel = `3D Tetrahedral ${formulaReduced} Semiconductor`;
      recommendedMethod = "effective_zb";
      availableMethods.unshift({ id: "effective_zb", label: "10-Band Vogl sp³s* Zincblende" });
    } else if (dim === 3 && species.includes("O") && tmList.length >= 1 && atoms.length >= 4 && atoms.length <= 10) {
      family = "PEROVSKITE_3D";
      familyLabel = `3D Transition-Metal Oxide (${formulaFull})`;
      recommendedPresetKey = species.includes("V") ? "SrVO3" : (species.includes("Ba") ? "BaTiO3" : "SrTiO3");
      availableMethods.unshift({ id: "effective_perovskite", label: `14-Band Cubic Perovskite (${recommendedPresetKey} d+O-2p)` });
    } else if (dim === 2 && hasMagnetic) {
      family = "MAGNETIC_2D";
      familyLabel = `2D Magnetic ${formulaFull} Layer`;
    }

    const shellInfo = analyzeCrystalShells(effStruct);
    const tags = [
      `${dim}D ${bravais}`,
      scInfo.factor > 1 ? `${origAtoms.length} atoms (${scInfo.fold[0]}×${scInfo.fold[1]} → ${atoms.length} prim)` : `${origAtoms.length} atoms`,
      dim === 2 ? `${vacuumA.toFixed(1)} Å vac` : `a=${aLen.toFixed(2)} Å`,
      shellInfo.hasInversion ? "Centrosymmetric (P)" : "Broken Inversion (¬P)"
    ];
    if (isJanus && family !== "TMD_HETEROSTRUCTURE") tags.push("Janus / Rashba");
    if (family === "TMD_HETEROSTRUCTURE") tags.push("Type-II vdW Bilayer");
    else if (hasInternalVdwGap) tags.push("2D vdW Heterostructure");
    if (hasDftSoc) tags.push("SOC Enabled (DFT)");
    else if (hasHeavySOC) tags.push(`SOC λ≈${maxSoc.toFixed(2)} eV`);
    if (hasMagnetic) tags.push("Spin-Polarized");

    return {
      formulaFull, formulaReduced, species, counts,
      dim, bravais, aLen, bLen, cLen, gamDeg, hexAngle, vacuumA,
      isHex, isJanus, hasHeavySOC, hasDftSoc, hasMagnetic, maxSoc,
      hasInversion: shellInfo.hasInversion, shellInfo,
      supercellFold: scInfo.fold, supercellFactor: scInfo.factor, primStruct: effStruct,
      recommendedHetero,
      family, familyLabel, tags,
      recommendedMethod, recommendedBasis, recommendedPresetKey,
      availableMethods, kPath
    };
  }

  function guessSmartCutoff(struct) {
    const P = global.TB_PHYSICS;
    if (!struct?.lattice || !struct?.atoms?.length) return 3.2;
    const A = struct.lattice;
    const n = Math.min(struct.atoms.length, 24);
    const pos = [];
    const rCovs = [];
    for (let i = 0; i < n; i++) {
      pos.push(P.fracToCart(A, struct.atoms[i].frac));
      rCovs.push(getAtomicTB(struct.atoms[i].el || struct.atoms[i].element).rCov || 1.2);
    }
    // Compute max covalent-bond distance actually realized in the crystal so heavy-atom bonds (e.g. Mo-P 2.42 A)
    // are NEVER severed by a shorter light-atom bond (e.g. Si-N 1.76 A)!
    let maxCovBond = 0;
    let maxAtomMinD = 0;
    for (let i = 0; i < n; i++) {
      let atomMinD = Infinity;
      for (let j = 0; j < n; j++) {
        const covLim = 1.28 * (rCovs[i] + rCovs[j]);
        for (let rx = -1; rx <= 1; rx++) {
          for (let ry = -1; ry <= 1; ry++) {
            for (let rz = -1; rz <= 1; rz++) {
              if (i === j && rx === 0 && ry === 0 && rz === 0) continue;
              const d = P.vNorm(P.vSub(P.vAdd(P.fracToCart(A, [rx, ry, rz]), pos[j]), pos[i]));
              if (d > 0.60) {
                if (d < atomMinD) atomMinD = d;
                if (d <= covLim && d > maxCovBond) maxCovBond = d;
              }
            }
          }
        }
      }
      if (Number.isFinite(atomMinD) && atomMinD < 5.2 && atomMinD > maxAtomMinD) maxAtomMinD = atomMinD;
    }
    const rawCut = Math.max(maxCovBond * 1.08, maxAtomMinD * 1.15);
    if (!Number.isFinite(rawCut) || rawCut < 1.2) return 3.2;
    return Number(Math.max(1.5, Math.min(5.2, rawCut)).toFixed(2));
  }

  function detectDimAndKPath(A, atoms) {
    const P = global.TB_PHYSICS;
    const aLen = P.vNorm(A[0]), bLen = P.vNorm(A[1]), cLen = P.vNorm(A[2]);
    const periodicMaxGap = (vals) => {
      if (!vals.length) return 1.0;
      const s = [...vals].sort((u, v) => u - v);
      let mg = 1.0 - s[s.length - 1] + s[0];
      for (let i = 1; i < s.length; i++) {
        const g = s[i] - s[i - 1];
        if (g > mg) mg = g;
      }
      return mg;
    };
    const ys = [], zs = [];
    (atoms || []).forEach(at => {
      const f = at.frac || [0, 0, 0];
      ys.push(((f[1] % 1) + 1) % 1);
      zs.push(((f[2] % 1) + 1) % 1);
    });
    const vacZ = cLen > 9.5 && periodicMaxGap(zs) * cLen >= 4.5;
    const vacY = bLen > 9.5 && periodicMaxGap(ys) * bLen >= 4.5;
    const dim = (vacZ && vacY) ? 1 : (vacZ ? 2 : 3);
    if (dim === 1) return { dim: 1, kPath: KPATHS.chain1d.map(p => ({ label: p.label, k: [...p.k] })) };
    const cosGam = P.vDot(A[0], A[1]) / ((aLen * bLen) || 1);
    if (dim === 2) {
      const isHex = Math.abs(aLen - bLen) / Math.max(aLen, bLen, 1e-6) < 0.08 && (Math.abs(cosGam - 0.5) < 0.08 || Math.abs(cosGam + 0.5) < 0.08);
      if (isHex) {
        // If 120-deg hex (cosGam ≈ -0.5), K sits at (1/3, 1/3, 0); if 60-deg hex (cosGam ≈ +0.5), K sits at (1/3, -1/3, 0)!
        if (cosGam < 0) {
          return { dim: 2, kPath: KPATHS.hex2d_valley.map(p => ({ label: p.label, k: [...p.k] })) };
        }
        return { dim: 2, kPath: KPATHS.hex2d_valley_60.map(p => ({ label: p.label, k: [...p.k] })) };
      }
      return { dim: 2, kPath: KPATHS.rect2d.map(p => ({ label: p.label, k: [...p.k] })) };
    }
    const isCubic = Math.abs(cosGam) < 0.08 && Math.abs(aLen - bLen) / Math.max(aLen, bLen, 1e-6) < 0.08 && Math.abs(aLen - cLen) / Math.max(aLen, cLen, 1e-6) < 0.08;
    if (isCubic) {
      return {
        dim: 3,
        kPath: [
          { label: "Γ", k: [0, 0, 0] },
          { label: "X", k: [0.5, 0, 0] },
          { label: "M", k: [0.5, 0.5, 0] },
          { label: "Γ", k: [0, 0, 0] },
          { label: "R", k: [0.5, 0.5, 0.5] },
          { label: "X", k: [0.5, 0, 0] }
        ]
      };
    }
    return { dim: 3, kPath: KPATHS.fcc3d.map(p => ({ label: p.label, k: [...p.k] })) };
  }

  // ---- Universal Crystal-to-TB Slater-Koster Builder (Works for ANY Material!) ----
  function buildCustomModelFromStructure(struct, opts = {}) {
    const P = global.TB_PHYSICS;
    if (!struct || !struct.lattice || !struct.atoms || !struct.atoms.length) return null;
    const recognition = opts.recognition || classifyCrystalStructure(struct, opts.dftMeta || {});
    const scFold = recognition.supercellFactor > 1 ? recognition.supercellFold : [1, 1, 1];
    const workStruct = (recognition.supercellFactor > 1 && recognition.primStruct) ? recognition.primStruct : struct;
    const A = workStruct.lattice.map(v => [...v]);
    const shellInfo = recognition.shellInfo || analyzeCrystalShells(workStruct);
    const shellMode = opts.shellMode || "1nn"; // "1nn" | "2nn" | "3nn" | "custom"
    const overlapStrength = Math.max(0, Math.min(0.35, Number(opts.overlapStrength) || 0));
    const smartCut = guessSmartCutoff(workStruct);
    const autoCut = shellMode === "3nn" ? Math.max(smartCut, shellInfo.r3NN)
      : shellMode === "2nn" ? Math.max(smartCut, shellInfo.r2NN)
      : smartCut;
    const cutoff = Math.max(1.2, Math.min(7.5, shellMode === "custom" ? (Number(opts.cutoff) || smartCut) : (opts.cutoff != null ? Number(opts.cutoff) : autoCut)));
    // Keep ALL atoms up to 64 (never truncate away transition metals in supercells/heterostructures!)
    const maxAtoms = Math.min(workStruct.atoms.length, 64);
    const basisMode = opts.basisMode || "auto"; // auto | minimal | sp3 | d5_p | spd | custom
    const speciesBasis = opts.speciesBasis || {}; // { Mo: "d3", S: "p", ... }
    const onsiteShift = opts.onsiteShift || {};   // { Mo: 0.0, S: 0.0, ... }
    const skScale = Number.isFinite(opts.skScale) ? Number(opts.skScale) : 1.0;
    const channelScales = opts.channelScales || { pp: 1.0, pd: 1.0, dd: 1.0 };
    const skOverrides = opts.skOverrides || null;

    const { dim, kPath } = detectDimAndKPath(A, workStruct.atoms);

    // Center mean atomic on-site energy around 0 eV so band window is clean & intuitive
    const uniqueSpecies = [...new Set(workStruct.atoms.slice(0, maxAtoms).map(a => a.el || a.element || "X"))];
    const resolvedBasis = {};
    uniqueSpecies.forEach(sp => {
      if (speciesBasis[sp] && BASIS_PRESETS[speciesBasis[sp]]) {
        resolvedBasis[sp] = speciesBasis[sp];
      } else if (basisMode === "minimal") {
        const at = getAtomicTB(sp);
        resolvedBasis[sp] = at.rd > 0.2 ? "d3" : (at.Z === 1 ? "s" : "pz");
      } else if (basisMode === "sp3") {
        resolvedBasis[sp] = "sp3";
      } else if (basisMode === "d5_p") {
        resolvedBasis[sp] = getAtomicTB(sp).rd > 0.2 ? "d5" : "p";
      } else if (basisMode === "spd") {
        resolvedBasis[sp] = getAtomicTB(sp).rd > 0.2 ? "spd" : "sp3";
      } else {
        // Smart compact "auto": realistic valence orbitals while keeping total N manageable for fast real-time solving
        const at = getAtomicTB(sp);
        resolvedBasis[sp] = maxAtoms > 12 ? (at.rd > 0.2 ? "d3" : (at.Z <= 2 ? "s" : "pz")) : (maxAtoms > 8 ? (at.rd > 0.2 ? "d3" : (at.Z <= 2 ? "s" : "pz")) : at.def);
      }
    });

    // Compute average on-site energy across chosen active orbitals to center E=0 near valence band
    let sumOnsite = 0, cntOnsite = 0;
    for (let i = 0; i < maxAtoms; i++) {
      const sp = workStruct.atoms[i].el || workStruct.atoms[i].element || "X";
      const at = getAtomicTB(sp);
      const orbs = BASIS_PRESETS[resolvedBasis[sp]] || ["pz"];
      orbs.forEach(o => {
        sumOnsite += (o === "s" ? at.es : o[0] === "p" ? at.ep : at.ed);
        cntOnsite++;
      });
    }
    const eRef = cntOnsite ? sumOnsite / cntOnsite : 0;

    const sites = [];
    for (let i = 0; i < maxAtoms; i++) {
      const atRaw = workStruct.atoms[i];
      const sp = atRaw.el || atRaw.element || "X";
      const at = getAtomicTB(sp);
      const bKey = resolvedBasis[sp];
      const orbList = BASIS_PRESETS[bKey] || ["pz"];
      const shift = Number(onsiteShift[sp]) || 0;
      sites.push({
        species: sp,
        label: atRaw.label || `${sp}${i + 1}`,
        sublattice: sp,
        socScale: Math.max(0.05, at.soc / 0.08),
        frac: [...atRaw.frac],
        orbitals: orbList.map(o => ({
          orb: o,
          onsite: Number(((o === "s" ? at.es : o[0] === "p" ? at.ep : at.ed) - eRef + shift).toFixed(4))
        }))
      });
    }

    // Auto-detect neighbor shells (1NN / 2NN / 3NN) with optional DFTB-style Wolfsberg-Helmholz overlap S(k)
    const useCovFilter = shellMode === "1nn" && cutoff <= smartCut + 0.14;
    const hoppings = [];
    const rashbaBonds = [];
    const rMaxX = (shellMode === "2nn" || shellMode === "3nn" || cutoff > 4.2) ? 2 : 1;
    const rMaxY = dim >= 2 ? rMaxX : 0;
    const rMaxZ = dim === 3 ? 1 : 0;
    const seen = new Set();

    for (let i = 0; i < sites.length; i++) {
      const pi = P.fracToCart(A, sites[i].frac);
      const rCovI = getAtomicTB(sites[i].species).rCov || 1.2;
      for (let j = i; j < sites.length; j++) {
        const pj = P.fracToCart(A, sites[j].frac);
        const rCovJ = getAtomicTB(sites[j].species).rCov || 1.2;
        const covLim = 1.28 * (rCovI + rCovJ);
        for (let rx = -rMaxX; rx <= rMaxX; rx++) {
          for (let ry = -rMaxY; ry <= rMaxY; ry++) {
            for (let rz = -rMaxZ; rz <= rMaxZ; rz++) {
              if (i === j && rx === 0 && ry === 0 && rz === 0) continue;
              if (i === j && (rx < 0 || (rx === 0 && ry < 0) || (rx === 0 && ry === 0 && rz < 0))) continue;
              const Rcart = P.fracToCart(A, [rx, ry, rz]);
              const d = P.vSub(P.vAdd(Rcart, pj), pi);
              const dist = P.vNorm(d);
              const withinShell = dist > 0.55 && dist <= cutoff && (!useCovFilter || dist <= covLim);
              if (withinShell) {
                const key = `${i}_${j}_${rx}_${ry}_${rz}`;
                if (seen.has(key)) continue;
                seen.add(key);
                // Smooth exponential damping beyond covalent 1NN shell so 2NN/3NN decay physically like DFTB!
                const damp = dist > covLim ? Math.exp(-0.55 * (dist - covLim)) : 1.0;
                const skParams = computeHarrisonSK(sites[i].species, sites[j].species, dist, skScale * damp, skOverrides, channelScales);
                let ovParams = null;
                if (overlapStrength > 1e-4) {
                  // Positive-definite Wolfsberg-Helmholz non-orthogonal overlap S_ij proportional to signed SK
                  const ovS = overlapStrength * 0.085 * damp * Math.exp(-0.45 * Math.max(0, dist - 1.5));
                  ovParams = {
                    Vss_s: Math.min(0.28, Math.abs(skParams.Vss_s) * ovS),
                    Vsp_s: -skParams.Vsp_s * ovS * 0.65,
                    Vps_s: -skParams.Vps_s * ovS * 0.65,
                    Vpp_s: -skParams.Vpp_s * ovS * 0.65,
                    Vpp_p: -skParams.Vpp_p * ovS * 0.65,
                    Vpd_s: -skParams.Vpd_s * ovS * 0.55,
                    Vpd_p: -skParams.Vpd_p * ovS * 0.55,
                    Vdp_s: -skParams.Vdp_s * ovS * 0.55,
                    Vdp_p: -skParams.Vdp_p * ovS * 0.55,
                    Vdd_s: -skParams.Vdd_s * ovS * 0.50,
                    Vdd_p: -skParams.Vdd_p * ovS * 0.50,
                    Vdd_d: -skParams.Vdd_d * ovS * 0.50
                  };
                }
                hoppings.push({
                  slaterKoster: true,
                  siteA: i, siteB: j, R: [rx, ry, rz],
                  dist: Number(dist.toFixed(3)),
                  _distRaw: dist,
                  _damp: damp,
                  skParams,
                  ovParams,
                  addHermitian: true
                });
                if (dim <= 2 && dist <= covLim * 1.15 && Math.hypot(d[0], d[1]) > 0.4) {
                  rashbaBonds.push({ siteA: i, siteB: j, R: [rx, ry, rz], addHermitian: true });
                }
              }
            }
          }
        }
      }
    }

    const totalOrbs = sites.reduce((acc, s) => acc + s.orbitals.length, 0);
    const rawLabel = (struct.comment || "").replace(/(_BandStr|_DOS|_GeomOpt|_Energy|_Optics)$/i, "").trim();
    const displayName = !rawLabel ? (recognition.formulaFull || "Custom Crystal")
      : rawLabel.toLowerCase().includes((recognition.formulaFull || "").toLowerCase()) ? rawLabel
      : `${rawLabel} (${recognition.formulaFull})`;
    return {
      id: "custom_crystal",
      kind: "slater_koster",
      tbMethod: opts.tbMethod || (basisMode === "minimal" ? "frontier_sk" : "universal_sk"),
      name: displayName,
      dim,
      kPath,
      cutoff,
      shellMode,
      overlapStrength,
      basisMode,
      speciesList: uniqueSpecies,
      speciesBasis: { ...resolvedBasis },
      onsiteShift: Object.fromEntries(uniqueSpecies.map(sp => [sp, Number(onsiteShift[sp]) || 0])),
      skScale,
      channelScales: { pp: Number(channelScales.pp ?? 1), pd: Number(channelScales.pd ?? 1), dd: Number(channelScales.dd ?? 1) },
      recognition,
      struct,
      spec: {
        dim,
        nonOrthogonal: overlapStrength > 1e-4,
        supercellFold: scFold,
        lattice: A,
        sites,
        hoppings,
        rashbaBonds,
        defaultFilling: Math.max(1, Math.floor(totalOrbs / 2))
      }
    };
  }

  // ---- Fast Cached Custom-Crystal Fit Evaluator (Skips Repeated O(N^2*27) Neighbor Discovery) ----
  // Precomputes structure recognition, primitive reduction, and exact neighbor bonds ONCE before fitting;
  // each optimizer evaluation updates only on-site shifts & Harrison SK channel scales (<0.2 ms, exact parity!).
  function createFastCustomFitBuilder(customModel, extraPert = {}) {
    if (!customModel || !customModel.struct) return null;
    const baseOpts = {
      cutoff: customModel.cutoff,
      shellMode: customModel.shellMode || "1nn",
      overlapStrength: customModel.overlapStrength || 0,
      basisMode: customModel.basisMode,
      speciesBasis: customModel.speciesBasis,
      onsiteShift: {},
      skScale: 1.0,
      channelScales: { pp: 1, pd: 1, dd: 1 },
      recognition: customModel.recognition
    };
    const template = buildCustomModelFromStructure(customModel.struct, baseOpts);
    if (!template || !template.spec) return null;
    const baseSpec = template.spec;
    const baseSites = baseSpec.sites;
    const baseHops = baseSpec.hoppings || [];
    const overlapStrength = template.overlapStrength || 0;
    const baseShiftMap = Object.assign({}, customModel.onsiteShift || {});
    const baseSkScale = Number.isFinite(customModel.skScale) ? Number(customModel.skScale) : 1.0;
    const baseChan = Object.assign({ pp: 1, pd: 1, dd: 1 }, customModel.channelScales || {});

    return function buildFastSpec(candMap = {}) {
      const skScale = candMap.skScale != null ? Number(candMap.skScale) : baseSkScale;
      const channelScales = {
        pp: candMap.ppScale != null ? Number(candMap.ppScale) : baseChan.pp,
        pd: candMap.pdScale != null ? Number(candMap.pdScale) : baseChan.pd,
        dd: candMap.ddScale != null ? Number(candMap.ddScale) : baseChan.dd
      };
      const onsiteShift = Object.assign({}, baseShiftMap);
      const keys = Object.keys(candMap);
      for (let i = 0; i < keys.length; i++) {
        const k = keys[i];
        if (k.startsWith("onsite_")) onsiteShift[k.slice(7)] = Number(candMap[k]) || 0;
      }

      const sites = new Array(baseSites.length);
      for (let i = 0; i < baseSites.length; i++) {
        const bs = baseSites[i];
        const sh = Number(onsiteShift[bs.species]) || 0;
        const orbs = new Array(bs.orbitals.length);
        for (let j = 0; j < bs.orbitals.length; j++) {
          orbs[j] = { orb: bs.orbitals[j].orb, onsite: bs.orbitals[j].onsite + sh };
        }
        sites[i] = {
          species: bs.species,
          label: bs.label,
          sublattice: bs.sublattice,
          socScale: bs.socScale,
          frac: bs.frac,
          orbitals: orbs
        };
      }

      const hoppings = new Array(baseHops.length);
      for (let i = 0; i < baseHops.length; i++) {
        const bh = baseHops[i];
        const dist = bh._distRaw || bh.dist || 2.5;
        const damp = bh._damp != null ? bh._damp : 1.0;
        const skParams = computeHarrisonSK(baseSites[bh.siteA].species, baseSites[bh.siteB].species, dist, skScale * damp, null, channelScales);
        let ovParams = null;
        if (overlapStrength > 1e-4) {
          const ovS = overlapStrength * 0.085 * damp * Math.exp(-0.45 * Math.max(0, dist - 1.5));
          ovParams = {
            Vss_s: Math.min(0.28, Math.abs(skParams.Vss_s) * ovS),
            Vsp_s: -skParams.Vsp_s * ovS * 0.65,
            Vps_s: -skParams.Vps_s * ovS * 0.65,
            Vpp_s: -skParams.Vpp_s * ovS * 0.65,
            Vpp_p: -skParams.Vpp_p * ovS * 0.65,
            Vpd_s: -skParams.Vpd_s * ovS * 0.55,
            Vpd_p: -skParams.Vpd_p * ovS * 0.55,
            Vdp_s: -skParams.Vdp_s * ovS * 0.55,
            Vdp_p: -skParams.Vdp_p * ovS * 0.55,
            Vdd_s: -skParams.Vdd_s * ovS * 0.50,
            Vdd_p: -skParams.Vdd_p * ovS * 0.50,
            Vdd_d: -skParams.Vdd_d * ovS * 0.50
          };
        }
        hoppings[i] = {
          slaterKoster: true,
          siteA: bh.siteA,
          siteB: bh.siteB,
          R: bh.R,
          dist: bh.dist,
          skParams,
          ovParams,
          addHermitian: true
        };
      }

      return Object.assign({}, baseSpec, { sites, hoppings }, extraPert || {});
    };
  }

  // ---- Build Starter Scratch Templates for Designing Any Material From Zero ----
  function makeScratchCrystal(template = "hex2d") {
    if (template === "square2d") {
      return {
        comment: "Custom 2D Square Crystal",
        lattice: [[3.5, 0, 0], [0, 3.5, 0], [0, 0, 16.0]],
        atoms: [
          { el: "Cu", frac: [0.0, 0.0, 0.5] },
          { el: "O",  frac: [0.5, 0.0, 0.5] },
          { el: "O",  frac: [0.0, 0.5, 0.5] }
        ]
      };
    }
    if (template === "cubic3d") {
      return {
        comment: "Custom 3D Perovskite (BaTiO3-like)",
        lattice: [[4.0, 0, 0], [0, 4.0, 0], [0, 0, 4.0]],
        atoms: [
          { el: "Ti", frac: [0.5, 0.5, 0.5] },
          { el: "O",  frac: [0.5, 0.5, 0.0] },
          { el: "O",  frac: [0.5, 0.0, 0.5] },
          { el: "O",  frac: [0.0, 0.5, 0.5] }
        ]
      };
    }
    if (template === "chain1d") {
      return {
        comment: "Custom 1D Atomic Wire",
        lattice: [[3.2, 0, 0], [0, 14.0, 0], [0, 0, 14.0]],
        atoms: [
          { el: "C", frac: [0.0, 0.5, 0.5] },
          { el: "N", frac: [0.45, 0.5, 0.5] }
        ]
      };
    }
    // Default: 2D Hexagonal MX2-like Janus/TMD starter (standard γ = 120° CASTEP/VASP cell)
    const a = 3.19;
    return {
      comment: "Custom 2D Janus MoSSe",
      lattice: makeHexLattice120(a, 18.0),
      atoms: [
        { el: "Mo", frac: [1 / 3, 2 / 3, 0.500] },
        { el: "S",  frac: [2 / 3, 1 / 3, 0.586] },
        { el: "Se", frac: [2 / 3, 1 / 3, 0.408] }
      ]
    };
  }

  // ---- Direct Ab-Initio Wannier90 (*_hr.dat) Importer & Standard Exporter ----
  function parseWannier90HR(filename, text, opts = {}) {
    const lines = String(text || "").replace(/\r/g, "").split("\n").map(l => l.trim()).filter(Boolean);
    if (lines.length < 5) throw new Error("Wannier90 *_hr.dat file is too short.");
    const header = lines[0];
    const numWann = parseInt(lines[1], 10);
    const nrpts = parseInt(lines[2], 10);
    if (!Number.isFinite(numWann) || numWann < 1 || numWann > 128) throw new Error(`Invalid num_wann (${lines[1]}) in *_hr.dat.`);
    if (!Number.isFinite(nrpts) || nrpts < 1 || nrpts > 20000) throw new Error(`Invalid nrpts (${lines[2]}) in *_hr.dat.`);

    // Read Wigner-Seitz degeneracies (15 integers per line typically)
    const degen = [];
    let li = 3;
    while (degen.length < nrpts && li < lines.length) {
      const nums = lines[li].split(/\s+/).map(n => parseInt(n, 10)).filter(Number.isFinite);
      degen.push(...nums);
      li++;
    }
    if (degen.length < nrpts) throw new Error(`Expected ${nrpts} Wigner–Seitz degeneracy weights, found ${degen.length}.`);

    const minAmp = opts.minAmp != null ? Number(opts.minAmp) : 1e-4;
    const hoppings = [];
    const onsites = new Float64Array(numWann);
    const rDegMap = new Map();
    let maxRx = 0, maxRy = 0, maxRz = 0;
    let rOrderIdx = 0;

    for (; li < lines.length; li++) {
      const parts = lines[li].split(/\s+/);
      if (parts.length < 7) continue;
      const rx = parseInt(parts[0], 10), ry = parseInt(parts[1], 10), rz = parseInt(parts[2], 10);
      const m = parseInt(parts[3], 10) - 1, n = parseInt(parts[4], 10) - 1;
      const re = parseFloat(parts[5]), im = parseFloat(parts[6]);
      if (!Number.isFinite(rx) || !Number.isFinite(re) || m < 0 || n < 0 || m >= numWann || n >= numWann) continue;
      const rKey = `${rx}_${ry}_${rz}`;
      if (!rDegMap.has(rKey)) {
        rDegMap.set(rKey, degen[Math.min(rOrderIdx, degen.length - 1)] || 1);
        rOrderIdx++;
      }
      const w = rDegMap.get(rKey) || 1;
      const tre = re / w, tim = im / w;
      if (rx === 0 && ry === 0 && rz === 0 && m === n) {
        onsites[m] += tre;
        continue;
      }
      if (Math.hypot(tre, tim) < minAmp) continue;
      maxRx = Math.max(maxRx, Math.abs(rx));
      maxRy = Math.max(maxRy, Math.abs(ry));
      maxRz = Math.max(maxRz, Math.abs(rz));
      hoppings.push({ a: m, b: n, R: [rx, ry, rz], re: tre, im: tim, addHermitian: false });
    }

    const dim = maxRz > 0 ? 3 : (maxRy > 0 ? 2 : 1);
    const A = opts.lattice || (dim === 3
      ? [[4.0, 0, 0], [0, 4.0, 0], [0, 0, 4.0]]
      : dim === 2
        ? makeHexLattice120(3.2, 18.0)
        : [[3.5, 0, 0], [0, 12.0, 0], [0, 0, 12.0]]);
    const kPath = dim === 1 ? KPATHS.chain1d : dim === 2 ? KPATHS.hex2d_valley : KPATHS.fcc3d;

    const sites = [{
      species: "W",
      label: "WF",
      sublattice: "WF",
      frac: [0, 0, 0],
      orbitals: Array.from({ length: numWann }, (_, i) => ({
        orb: i < 9 ? ["s", "px", "py", "pz", "dxy", "dyz", "dzx", "dx2-y2", "dz2"][i] : `w${i + 1}`,
        onsite: onsites[i]
      }))
    }];

    return {
      id: "custom_crystal",
      kind: "wannier90",
      name: `Wannier90: ${(filename || "wannier90_hr.dat").replace(/_hr\.dat$/i, "")}`,
      header,
      numWann,
      nrpts,
      dim,
      kPath: kPath.map(p => ({ label: p.label, k: [...p.k] })),
      spec: {
        dim,
        gauge: "lattice", // Exact Wannier90 exp(i k.R) convention!
        lattice: A,
        sites,
        hoppings,
        defaultFilling: Math.max(1, Math.floor(numWann / 2))
      }
    };
  }

  function generateWannier90HR(modelTitle, compiled) {
    // Convert compiled real-space hopping terms to standard wannier90_hr.dat format!
    const P = global.TB_PHYSICS;
    const N = compiled.N;
    const A = compiled.A;
    // Compute A^{-1} rows = B / (2*pi) to recover integer lattice vectors R = round(d . B_i / 2pi)
    const B = compiled.B;
    const inv2Pi = 1 / (2 * Math.PI);
    const mapR = new Map();
    const getBucket = (rx, ry, rz) => {
      const key = `${rx}_${ry}_${rz}`;
      if (!mapR.has(key)) mapR.set(key, { R: [rx, ry, rz], re: new Float64Array(N * N), im: new Float64Array(N * N) });
      return mapR.get(key);
    };
    // Always include R = (0,0,0)
    getBucket(0, 0, 0);

    for (let i = 0; i < compiled.M; i++) {
      const a = compiled.tA[i], b = compiled.tB[i];
      const oa = compiled.orbitals[a % compiled.nOrb], ob = compiled.orbitals[b % compiled.nOrb];
      const dTau = compiled.gauge === "atomic" ? P.vSub(compiled.sites[ob.siteIdx].pos, compiled.sites[oa.siteIdx].pos) : [0, 0, 0];
      const Rcart = [compiled.tDx[i] - dTau[0], compiled.tDy[i] - dTau[1], compiled.tDz[i] - dTau[2]];
      const rx = Math.round(P.vDot(Rcart, B[0]) * inv2Pi);
      const ry = Math.round(P.vDot(Rcart, B[1]) * inv2Pi);
      const rz = Math.round(P.vDot(Rcart, B[2]) * inv2Pi);
      const bk = getBucket(rx, ry, rz);
      bk.re[a * N + b] += compiled.tRe[i];
      bk.im[a * N + b] += compiled.tIm[i];
    }

    const rList = Array.from(mapR.values()).sort((u, v) =>
      (u.R[0] - v.R[0]) || (u.R[1] - v.R[1]) || (u.R[2] - v.R[2])
    );
    const lines = [
      `Generated by Computational Database Tight-Binding Suite — ${modelTitle}`,
      String(N),
      String(rList.length)
    ];
    for (let i = 0; i < rList.length; i += 15) {
      lines.push(" " + rList.slice(i, i + 15).map(() => "   1").join(""));
    }
    const padI = (n, w = 5) => String(n).padStart(w, " ");
    const padF = (v) => (Math.abs(v) < 1e-10 ? 0 : v).toFixed(6).padStart(12, " ");
    rList.forEach(bk => {
      const [rx, ry, rz] = bk.R;
      for (let n = 0; n < N; n++) {
        for (let m = 0; m < N; m++) {
          lines.push(`${padI(rx)}${padI(ry)}${padI(rz)}${padI(m + 1)}${padI(n + 1)}${padF(bk.re[m * N + n])}${padF(bk.im[m * N + n])}`);
        }
      }
    });
    return lines.join("\n") + "\n";
  }

  // ---- Ecosystem Generators: Wannier90 (.win), PythTB, TBmodels, chinook, NumPy/SciPy ----
  function _extractIntegerHRList(compiled) {
    const P = global.TB_PHYSICS;
    const N = compiled.N, B = compiled.B, inv2Pi = 1 / (2 * Math.PI);
    const mapR = new Map();
    for (let i = 0; i < compiled.M; i++) {
      const a = compiled.tA[i], b = compiled.tB[i];
      const oa = compiled.orbitals[a % compiled.nOrb], ob = compiled.orbitals[b % compiled.nOrb];
      const dTau = compiled.gauge === "atomic" ? P.vSub(compiled.sites[ob.siteIdx].pos, compiled.sites[oa.siteIdx].pos) : [0, 0, 0];
      const Rcart = [compiled.tDx[i] - dTau[0], compiled.tDy[i] - dTau[1], compiled.tDz[i] - dTau[2]];
      const rx = Math.round(P.vDot(Rcart, B[0]) * inv2Pi);
      const ry = Math.round(P.vDot(Rcart, B[1]) * inv2Pi);
      const rz = Math.round(P.vDot(Rcart, B[2]) * inv2Pi);
      const key = `${rx}_${ry}_${rz}_${a}_${b}`;
      const cur = mapR.get(key) || { R: [rx, ry, rz], a, b, re: 0, im: 0 };
      cur.re += compiled.tRe[i];
      cur.im += compiled.tIm[i];
      mapR.set(key, cur);
    }
    return Array.from(mapR.values()).filter(t => Math.hypot(t.re, t.im) > 1e-9);
  }

  function generateWannier90Win(modelTitle, compiled, kPathPts, hrInfo = null) {
    const win = hrInfo?.suggestedWindows || { dis_win_min: -5.0, dis_win_max: 5.0, dis_froz_min: -2.5, dis_froz_max: 2.5 };
    const mpGrid = compiled.dim === 1 ? "24 1 1" : (compiled.dim === 2 ? "12 12 1" : "8 8 8");
    const projLines = [];
    const seenProj = new Set();
    compiled.sites.forEach(s => {
      const orbs = compiled.orbitals.filter(o => o.siteIdx === s.idx).map(o => o.orb);
      const key = `${s.species}:${orbs.join(",")}`;
      if (!seenProj.has(key)) {
        seenProj.add(key);
        projLines.push(`  ${s.species} : ${orbs.join(";")}`);
      }
    });
    const kpathLines = [];
    for (let i = 0; i < (kPathPts || []).length - 1; i++) {
      const p0 = kPathPts[i], p1 = kPathPts[i + 1];
      const lbl0 = p0.label === "Γ" ? "G" : p0.label;
      const lbl1 = p1.label === "Γ" ? "G" : p1.label;
      kpathLines.push(`  ${lbl0.padEnd(3)} ${p0.k.map(v => v.toFixed(5).padStart(8)).join(" ")}    ${lbl1.padEnd(3)} ${p1.k.map(v => v.toFixed(5).padStart(8)).join(" ")}`);
    }
    return [
      `! Wannier90 input file (.win) — ${modelTitle}`,
      `! Generated by Computational Database Tight-Binding Suite (v437)`,
      `num_wann        = ${compiled.N}`,
      `num_bands       = ${Math.max(compiled.N + 4, Math.ceil(compiled.N * 1.4))}`,
      `spinors         = ${compiled.spinful ? ".true." : ".false."}`,
      `write_hr        = .true.`,
      `use_ws_distance = .true.`,
      `site_symmetry   = .true.`,
      `dis_win_min     = ${win.dis_win_min}`,
      `dis_win_max     = ${win.dis_win_max}`,
      `dis_froz_min    = ${win.dis_froz_min}`,
      `dis_froz_max    = ${win.dis_froz_max}`,
      `dis_num_iter    = 400`,
      `num_iter        = 300`,
      `mp_grid         = ${mpGrid}`,
      `bands_plot      = .true.`,
      ``,
      `begin unit_cell_cart`,
      `  Ang`,
      ...compiled.A.map(v => `  ${v.map(x => x.toFixed(6).padStart(11)).join(" ")}`),
      `end unit_cell_cart`,
      ``,
      `begin atoms_frac`,
      ...compiled.sites.map(s => `  ${s.species.padEnd(3)} ${s.frac.map(x => x.toFixed(6).padStart(10)).join(" ")}`),
      `end atoms_frac`,
      ``,
      `begin projections`,
      ...projLines,
      `end projections`,
      ``,
      `begin kpoint_path`,
      ...kpathLines,
      `end kpoint_path`,
      ``
    ].join("\n");
  }

  function generatePythTBScript(modelTitle, compiled, kPathPts) {
    const terms = _extractIntegerHRList(compiled);
    const fmtA = a => "[" + a.map(v => Number(v).toFixed(6)).join(", ") + "]";
    const orbFracs = [];
    for (let i = 0; i < compiled.N; i++) {
      const o = compiled.orbitals[i % compiled.nOrb];
      orbFracs.push(compiled.sites[o.siteIdx].frac);
    }
    const hopLines = [];
    const onsites = new Array(compiled.N).fill(0);
    const seenPair = new Set();
    terms.forEach(t => {
      const [rx, ry, rz] = t.R;
      if (rx === 0 && ry === 0 && rz === 0 && t.a === t.b) {
        onsites[t.a] += t.re;
      } else {
        const oppKey = `${-rx}_${-ry}_${-rz}_${t.b}_${t.a}`;
        if (seenPair.has(oppKey)) return;
        seenPair.add(`${rx}_${ry}_${rz}_${t.a}_${t.b}`);
        const amp = Math.abs(t.im) > 1e-8 ? `complex(${t.re.toFixed(6)}, ${t.im.toFixed(6)})` : t.re.toFixed(6);
        hopLines.push(`model.set_hop(${amp}, ${t.a}, ${t.b}, [${rx}, ${ry}, ${rz}], mode="add")`);
      }
    });
    return [
      `#!/usr/bin/env python3`,
      `"""PythTB Exact Model — ${modelTitle} (Generated by Tight-Binding Suite v437)"""`,
      `import numpy as np`,
      `import matplotlib.pyplot as plt`,
      `from pythtb import tb_model`,
      ``,
      `lat = [`,
      ...compiled.A.map(v => `    ${fmtA(v)},`),
      `]`,
      `orb = [`,
      ...orbFracs.map(f => `    ${fmtA(f)},`),
      `]`,
      `model = tb_model(3, 3, lat, orb)`,
      `model.set_onsite(${fmtA(onsites)})`,
      ...hopLines,
      ``,
      `path = [${kPathPts.map(p => fmtA(p.k)).join(", ")}]`,
      `labels = [${kPathPts.map(p => `"${p.label}"`).join(", ")}]`,
      `(k_vec, k_dist, k_node) = model.k_path(path, 201)`,
      `evals = model.solve_all(k_vec)`,
      `fig, ax = plt.subplots(figsize=(6.8, 4.6), dpi=180)`,
      `for n in range(evals.shape[0]): ax.plot(k_dist, evals[n], lw=1.6, color="#0f766e")`,
      `for x in k_node: ax.axvline(x, color="#94a3b8", lw=0.7, ls="--")`,
      `ax.set_xticks(k_node); ax.set_xticklabels(labels)`,
      `ax.set_ylabel("Energy (eV)"); ax.set_title("${modelTitle} (PythTB)")`,
      `ax.set_xlim(k_dist[0], k_dist[-1]); plt.tight_layout(); plt.show()`,
      ``
    ].join("\n");
  }

  function generateTBmodelsScript(modelTitle, compiled, kPathPts) {
    const terms = _extractIntegerHRList(compiled);
    const fmtA = a => "[" + a.map(v => Number(v).toFixed(6)).join(", ") + "]";
    const orbFracs = [];
    for (let i = 0; i < compiled.N; i++) {
      const o = compiled.orbitals[i % compiled.nOrb];
      orbFracs.push(compiled.sites[o.siteIdx].frac);
    }
    const hopLines = [];
    const seenPair = new Set();
    terms.forEach(t => {
      const [rx, ry, rz] = t.R;
      if (rx === 0 && ry === 0 && rz === 0 && t.a === t.b) {
        hopLines.push(`model.add_on_site([${t.re.toFixed(6)}] * 1)  # orb ${t.a}`);
      } else {
        const oppKey = `${-rx}_${-ry}_${-rz}_${t.b}_${t.a}`;
        if (seenPair.has(oppKey)) return;
        seenPair.add(`${rx}_${ry}_${rz}_${t.a}_${t.b}`);
        const amp = Math.abs(t.im) > 1e-8 ? `complex(${t.re.toFixed(6)}, ${t.im.toFixed(6)})` : t.re.toFixed(6);
        hopLines.push(`model.add_hop(${amp}, ${t.a}, ${t.b}, (${rx}, ${ry}, ${rz}))`);
      }
    });
    const onsites = new Array(compiled.N).fill(0);
    terms.forEach(t => { if (t.R[0] === 0 && t.R[1] === 0 && t.R[2] === 0 && t.a === t.b) onsites[t.a] += t.re; });
    return [
      `#!/usr/bin/env python3`,
      `"""TBmodels Exact Script — ${modelTitle} (Generated by Tight-Binding Suite v437)"""`,
      `import numpy as np`,
      `import tbmodels`,
      `import matplotlib.pyplot as plt`,
      ``,
      `model = tbmodels.Model(`,
      `    on_site=${fmtA(onsites)},`,
      `    uc=[${compiled.A.map(fmtA).join(", ")}],`,
      `    pos=[${orbFracs.map(fmtA).join(", ")}]`,
      `)`,
      ...hopLines.filter(l => !l.startsWith("model.add_on_site")),
      ``,
      `# Save to HDF5 / JSON or evaluate along k-path`,
      `k_nodes = [${kPathPts.map(p => fmtA(p.k)).join(", ")}]`,
      `ks = np.vstack([np.linspace(k_nodes[i], k_nodes[i+1], 50, endpoint=(i==len(k_nodes)-2)) for i in range(len(k_nodes)-1)])`,
      `evals = np.array([model.eigenval(k) for k in ks])`,
      `for n in range(evals.shape[1]): plt.plot(evals[:, n], lw=1.6, color="#b45309")`,
      `plt.ylabel("Energy (eV)"); plt.title("${modelTitle} (TBmodels)"); plt.tight_layout(); plt.show()`,
      ``
    ].join("\n");
  }

  function generateChinookScript(modelTitle, compiled, kPathPts) {
    const fmtA = a => "[" + a.map(v => Number(v).toFixed(6)).join(", ") + "]";
    const orbLabels = [];
    for (let i = 0; i < compiled.nOrb; i++) {
      const o = compiled.orbitals[i];
      const s = compiled.sites[o.siteIdx];
      orbLabels.push(`"${s.species}:${o.orb}"`);
    }
    return [
      `#!/usr/bin/env python3`,
      `"""chinook ARPES & Tight-Binding Script — ${modelTitle} (Tight-Binding Suite v437)"""`,
      `import numpy as np`,
      `import chinook.build_lib as build_lib`,
      `import chinook.klib as klib`,
      ``,
      `avec = np.array([${compiled.A.map(fmtA).join(", ")}], dtype=float)`,
      `# Export Wannier90 *_hr.dat from TB Studio and load directly into chinook with full SOC + ARPES matrix elements:`,
      `spin_args = {"bool": ${compiled.spinful ? "True" : "False"}, "soc": True, "lam": {${[...new Set(compiled.sites.map(s => s.species))].map(sp => `"${sp}": ${getAtomicTB(sp).soc.toFixed(3)}`).join(", ")}}}`,
      `basis_args = {`,
      `    "atoms": [${compiled.sites.map((s, idx) => idx).join(", ")}],`,
      `    "Z": {${compiled.sites.map((s, idx) => `${idx}: ${getAtomicTB(s.species).Z}`).join(", ")}},`,
      `    "orbs": [${orbLabels.join(", ")}],`,
      `    "pos": np.array([${compiled.sites.map(s => fmtA(s.pos)).join(", ")}]),`,
      `    "spin": spin_args`,
      `}`,
      `basis = build_lib.gen_basis(basis_args)`,
      `# Load the exported *_hr.dat into chinook TB_model(basis, ham_args={"type": "Wannier", "filename": "model_hr.dat", "avec": avec})`,
      `k_pts = np.array([${kPathPts.map(p => fmtA(p.k)).join(", ")}])`,
      `k_obj = klib.kpath(k_pts, [50] * (len(k_pts) - 1), labels=[${kPathPts.map(p => `"${p.label}"`).join(", ")}], avec=avec)`,
      `print("chinook basis initialized:", len(basis), "orbitals along", k_obj.labels)`,
      ``
    ].join("\n");
  }

  // ---- Export Reproducible Python (NumPy + SciPy Solver & DE Fitter) Script ----
  function generatePythonScript(modelTitle, compiled, kPathPts) {
    const fmtArr = arr => "[" + arr.map(v => Number(v).toFixed(6)).join(", ") + "]";
    const lines = [
      `#!/usr/bin/env python3`,
      `"""`,
      `Reproducible Tight-Binding Band Structure Script — ${modelTitle}`,
      `Generated by Computational Database Tight-Binding Suite (v437)`,
      `Dependencies: numpy, scipy, matplotlib`,
      `Supports orthogonal H(k)c = E c and generalized non-orthogonal H(k)c = E S(k)c!`,
      `"""`,
      `import numpy as np`,
      `from scipy.linalg import eigh`,
      `import matplotlib.pyplot as plt`,
      ``,
      `A = np.array([`,
      ...compiled.A.map(v => `    ${fmtArr(v)},`),
      `], dtype=float)`,
      `B = 2.0 * np.pi * np.linalg.inv(A).T`,
      `N = ${compiled.N}  # Matrix dimension (${compiled.spinful ? "spinful" : "spinless"}, ${compiled.hasOverlap ? "non-orthogonal S(k)" : "orthogonal"})`,
      `HAS_OVERLAP = ${compiled.hasOverlap ? "True" : "False"}`,
      ``,
      `# Real-space hopping list: (row, col, dx, dy, dz, t_re, t_im, s_re, s_im)`,
      `TERMS = [`
    ];
    for (let i = 0; i < compiled.M; i++) {
      lines.push(`    (${compiled.tA[i]}, ${compiled.tB[i]}, ${compiled.tDx[i].toFixed(6)}, ${compiled.tDy[i].toFixed(6)}, ${compiled.tDz[i].toFixed(6)}, ${compiled.tRe[i].toFixed(6)}, ${compiled.tIm[i].toFixed(6)}, ${compiled.sRe[i].toFixed(6)}, ${compiled.sIm[i].toFixed(6)}),`);
    }
    lines.push(
      `]`,
      ``,
      `def solve_k(k_cart):`,
      `    H = np.zeros((N, N), dtype=np.complex128)`,
      `    S = np.zeros((N, N), dtype=np.complex128) if HAS_OVERLAP else None`,
      `    kx, ky, kz = k_cart`,
      `    for a, b, dx, dy, dz, tr, ti, sr, si in TERMS:`,
      `        ph = np.exp(1j * (kx * dx + ky * dy + kz * dz))`,
      `        H[a, b] += (tr + 1j * ti) * ph`,
      `        if HAS_OVERLAP and (abs(sr) > 1e-14 or abs(si) > 1e-14):`,
      `            S[a, b] += (sr + 1j * si) * ph`,
      `    H = 0.5 * (H + H.conj().T)`,
      `    if HAS_OVERLAP:`,
      `        S = 0.5 * (S + S.conj().T)`,
      `        return eigh(H, S, eigvals_only=True)`,
      `    return eigh(H, eigvals_only=True)`,
      ``,
      `K_PTS = [${kPathPts.map(p => `("${p.label}", ${fmtArr(p.k)})`).join(", ")}]`,
      `N_SEG = 50`,
      `ks, dists, ticks, labels = [], [], [], []`,
      `cum = 0.0`,
      `for i, (lbl, kf) in enumerate(K_PTS):`,
      `    kc = np.array(kf) @ B`,
      `    if i == 0:`,
      `        ks.append(kc); dists.append(0.0); ticks.append(0.0); labels.append(lbl)`,
      `    else:`,
      `        prev_kc = np.array(K_PTS[i-1][1]) @ B`,
      `        seg_len = np.linalg.norm(kc - prev_kc)`,
      `        for m in range(1, N_SEG + 1):`,
      `            t = m / N_SEG`,
      `            ks.append(prev_kc + t * (kc - prev_kc))`,
      `            cum += seg_len / N_SEG`,
      `            dists.append(cum)`,
      `        ticks.append(cum); labels.append(lbl)`,
      ``,
      `evals = np.array([solve_k(k) for k in ks])`,
      `fig, ax = plt.subplots(figsize=(6.8, 4.6), dpi=180)`,
      `for n in range(N):`,
      `    ax.plot(dists, evals[:, n], lw=1.7, color="#0f766e")`,
      `for t in ticks:`,
      `    ax.axvline(t, color="#94a3b8", lw=0.7, ls="--")`,
      `ax.set_xticks(ticks); ax.set_xticklabels(labels)`,
      `ax.set_ylabel("Energy (eV)"); ax.set_title("${modelTitle}")`,
      `ax.set_xlim(dists[0], dists[-1]); plt.tight_layout(); plt.show()`
    );
    return lines.join("\n");
  }

  global.TB_MODELS = {
    MODELS,
    TMD_PRESETS,
    TMD_TNN_PRESETS,
    MA2Z4_PRESETS,
    PEROVSKITE_PRESETS,
    ZB_PRESETS,
    KPATHS,
    ATOMIC_TB_DB,
    BASIS_PRESETS,
    getAtomicTB,
    computeHarrisonSK,
    analyzeCrystalShells,
    detectSupercellReduction,
    classifyCrystalStructure,
    guessSmartCutoff,
    detectDimAndKPath,
    getModelById,
    getDefaultParamValues,
    buildCustomModelFromStructure,
    createFastCustomFitBuilder,
    makeScratchCrystal,
    parseWannier90HR,
    generateWannier90HR,
    generateWannier90Win,
    generatePythTBScript,
    generateTBmodelsScript,
    generateChinookScript,
    generatePythonScript
  };
})(typeof self !== "undefined" ? self : (typeof window !== "undefined" ? window : globalThis));
