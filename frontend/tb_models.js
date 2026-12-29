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
    MoS2:  { label: "MoS₂ (GGA)",  a: 3.190, eps1: 1.046, eps2: 2.104, t0: -0.184, t1: 0.401, t2: 0.507, t11: 0.218, t12: 0.338, t22: 0.057, lambdaSoc: 0.073 },
    WS2:   { label: "WS₂ (GGA)",   a: 3.191, eps1: 1.130, eps2: 2.275, t0: -0.206, t1: 0.567, t2: 0.536, t11: 0.286, t12: 0.384, t22: -0.061, lambdaSoc: 0.211 },
    MoSe2: { label: "MoSe₂ (GGA)", a: 3.326, eps1: 0.919, eps2: 2.065, t0: -0.188, t1: 0.317, t2: 0.456, t11: 0.211, t12: 0.290, t22: 0.130, lambdaSoc: 0.091 },
    WSe2:  { label: "WSe₂ (GGA)",  a: 3.325, eps1: 0.943, eps2: 2.179, t0: -0.207, t1: 0.457, t2: 0.486, t11: 0.263, t12: 0.329, t22: 0.034, lambdaSoc: 0.228 }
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
    hex2d_valley: [
      { label: "K'", k: [-1 / 3, 1 / 3, 0] },
      { label: "Γ",  k: [0, 0, 0] },
      { label: "M",  k: [0.5, 0, 0] },
      { label: "K",  k: [1 / 3, -1 / 3, 0] },
      { label: "Γ",  k: [0, 0, 0] }
    ],
    hex2d_std: [
      { label: "Γ", k: [0, 0, 0] },
      { label: "M", k: [0.5, 0, 0] },
      { label: "K", k: [1 / 3, -1 / 3, 0] },
      { label: "Γ", k: [0, 0, 0] }
    ],
    fcc3d: [
      { label: "Γ", k: [0, 0, 0] },
      { label: "X", k: [0.5, 0, 0.5] },
      { label: "W", k: [0.5, 0.25, 0.75] },
      { label: "K", k: [0.375, 0.375, 0.75] },
      { label: "Γ", k: [0, 0, 0] },
      { label: "L", k: [0.5, 0.5, 0.5] }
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
        const A = makeHexLattice(p.a, 16.0);
        // Atom A at (0,0), Atom B at (1/3, 1/3). 3 NN A->B vectors: R=(0,0), (-1,0), (0,-1).
        // Check: tau_B - tau_A = (1/3)a1 + (1/3)a2 = (a/2, a/(2*sqrt(3))) -> |d| = a/sqrt(3)!
        // For R=(-1,0): (-2/3)a1 + (1/3)a2 = (-a/2, a/(2*sqrt(3))) -> |d| = a/sqrt(3)!
        // For R=(0,-1): (1/3)a1 - (2/3)a2 = (0, -a/sqrt(3)) -> |d| = a/sqrt(3)!
        const nnR = [[0, 0, 0], [-1, 0, 0], [0, -1, 0]];
        const nnnR = [[1, 0, 0], [0, 1, 0], [1, -1, 0]];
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
            { species: p.delta > 0.3 ? "N" : "C", label: "B", sublattice: "B", frac: [1 / 3, 1 / 3, 0], orbitals: [{ orb: "pz", onsite: -p.delta }] }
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
        const A = makeHexLattice(p.a, 16.0);
        const nnR = [[0, 0, 0], [-1, 0, 0], [0, -1, 0]];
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
            { species: "C", label: "B", sublattice: "B", frac: [1 / 3, 1 / 3, 0], orbitals: orbs }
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
        { key: "material",  label: "TMD Material",          type: "select", val: "MoS2", options: Object.keys(TMD_PRESETS) },
        { key: "lambdaSoc", label: "Atomic SOC λ_SO (eV)",  min: 0.0,  max: 0.35, step: 0.005, val: 0.073 },
        { key: "rashba",    label: "Janus Rashba α_R (eV)", min: 0.0,  max: 0.15, step: 0.005, val: 0.0 },
        { key: "magZ",      label: "Exchange M_z (eV)",     min: -0.2, max: 0.2,  step: 0.005, val: 0.0 },
        { key: "tScale",    label: "Hopping scale (×)",     min: 0.7,  max: 1.3,  step: 0.02,  val: 1.0 }
      ],
      onVariantChange(variantId, paramObj) {
        const m = TMD_PRESETS[variantId];
        if (m) paramObj.lambdaSoc = m.lambdaSoc;
      },
      build(p, extra) {
        const m = TMD_PRESETS[p.material] || TMD_PRESETS.MoS2;
        const sc = p.tScale || 1.0;
        const t0 = m.t0 * sc, t1 = m.t1 * sc, t2 = m.t2 * sc;
        const t11 = m.t11 * sc, t12 = m.t12 * sc, t22 = m.t22 * sc;
        const r3 = Math.sqrt(3);
        const A = makeHexLattice(m.a, 18.0);

        // Exact real-space 3x3 hopping matrices reproducing Liu et al. PRB 88, 085433 (2013) Eq. (5)-(10)
        // Basis order: 0 = dz2, 1 = dxy, 2 = dx2-y2
        // R1 = (1,0,0), R2 = (0,1,0), R3 = (-1,1,0)
        const hoppings = [];
        const addMat = (R, M3) => {
          for (let i = 0; i < 3; i++) {
            for (let j = 0; j < 3; j++) {
              if (Math.abs(M3[i][j]) > 1e-12) {
                hoppings.push({ a: i, b: j, R, re: M3[i][j], im: 0 });
              }
            }
          }
        };
        const T_pR1 = [
          [t0,   t1,   t2],
          [-t1,  t11,  t12],
          [t2,   -t12, t22]
        ];
        const T_mR1 = [
          [t0,   -t1,  t2],
          [t1,   t11,  -t12],
          [t2,   t12,  t22]
        ];
        const h11b = 0.25 * (t11 + 3 * t22);
        const h22b = 0.25 * (3 * t11 + t22);
        const d12 = 0.25 * r3 * (t22 - t11);

        const T_pR2 = [
          [t0,                      0.5 * t1 + 0.5 * r3 * t2,  -0.5 * t2 + 0.5 * r3 * t1],
          [-0.5 * t1 + 0.5 * r3 * t2, h11b,                    -t12 - d12],
          [-0.5 * t2 - 0.5 * r3 * t1, t12 - d12,               h22b]
        ];
        const T_mR2 = [
          [t0,                      -0.5 * t1 + 0.5 * r3 * t2, -0.5 * t2 - 0.5 * r3 * t1],
          [0.5 * t1 + 0.5 * r3 * t2,  h11b,                     t12 - d12],
          [-0.5 * t2 + 0.5 * r3 * t1, -t12 - d12,               h22b]
        ];
        const T_pR3 = [
          [t0,                      -0.5 * t1 - 0.5 * r3 * t2, -0.5 * t2 + 0.5 * r3 * t1],
          [0.5 * t1 - 0.5 * r3 * t2,  h11b,                     t12 + d12],
          [-0.5 * t2 - 0.5 * r3 * t1, -t12 + d12,               h22b]
        ];
        const T_mR3 = [
          [t0,                      0.5 * t1 - 0.5 * r3 * t2,  -0.5 * t2 - 0.5 * r3 * t1],
          [-0.5 * t1 - 0.5 * r3 * t2, h11b,                    -t12 + d12],
          [-0.5 * t2 + 0.5 * r3 * t1, t12 + d12,                h22b]
        ];

        addMat([1, 0, 0], T_pR1);
        addMat([-1, 0, 0], T_mR1);
        addMat([0, 1, 0], T_pR2);
        addMat([0, -1, 0], T_mR2);
        addMat([-1, 1, 0], T_pR3);
        addMat([1, -1, 0], T_mR3);

        const basePert = (extra && extra.perturbations) || {};
        return {
          dim: 2,
          spinful: true,
          lattice: A,
          sites: [{
            species: p.material.startsWith("W") ? "W" : "Mo",
            label: "M",
            sublattice: "M",
            frac: [0, 0, 0],
            orbitals: [
              { orb: "dz2",    onsite: m.eps1 },
              { orb: "dxy",    onsite: m.eps2 },
              { orb: "dx2-y2", onsite: m.eps2 }
            ]
          }],
          hoppings,
          rashbaBonds: [
            { siteA: 0, siteB: 0, R: [1, 0, 0], addHermitian: true },
            { siteA: 0, siteB: 0, R: [0, 1, 0], addHermitian: true },
            { siteA: 0, siteB: 0, R: [-1, 1, 0], addHermitian: true }
          ],
          defaultFilling: 2, // 2 spin-polarized valence electrons occupy 2 lowest bands (1 spinless band) -> direct gap between bands 2 & 3!
          ...extra,
          perturbations: {
            ...basePert,
            lambdaSoc: (p.lambdaSoc || 0) + (basePert.lambdaSoc || 0),
            rashba: (p.rashba || 0) + (basePert.rashba || 0),
            magZ: (p.magZ || 0) + (basePert.magZ || 0)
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
        const A = makeHexLattice(a, c);
        const z1 = -0.5 * dz / c, z2 = +0.5 * dz / c;
        // Bottom layer: A1=(0,0,z1), B1=(1/3,1/3,z1)
        // Top layer (AB): A2 directly over B1 -> (1/3,1/3,z2); B2 at (2/3,2/3,z2)
        const nn1 = [[0, 0, 0], [-1, 0, 0], [0, -1, 0]];
        const nn2 = [[0, 0, 0], [-1, 0, 0], [0, -1, 0]];
        const hoppings = [];
        // Intralayer bottom (A1=0 -> B1=1) and top (A2=2 -> B2=3)
        nn1.forEach(R => hoppings.push({ a: 0, b: 1, R, re: p.g0, im: 0, addHermitian: true }));
        nn2.forEach(R => hoppings.push({ a: 2, b: 3, R, re: p.g0, im: 0, addHermitian: true }));
        // Vertical dimer B1(1) -> A2(2) at R=(0,0,0)
        hoppings.push({ a: 1, b: 2, R: [0, 0, 0], re: p.g1, im: 0, addHermitian: true });
        // Skew trigonal warping A1(0) -> B2(3) (3 vectors: (0,0), (-1,0), (0,-1) shifted by (-1,-1) -> check!)
        // tau_B2 - tau_A1 = (2/3, 2/3) = (-1/3,-1/3) + (1,1), so R=(-1,-1), (0,-1), (-1,0) have in-plane length a/sqrt(3)!
        if (Math.abs(p.g3) > 1e-6) {
          [[-1, -1, 0], [0, -1, 0], [-1, 0, 0]].forEach(R => {
            hoppings.push({ a: 0, b: 3, R, re: p.g3, im: 0, addHermitian: true });
          });
        }
        if (Math.abs(p.g4) > 1e-6) {
          // A1(0) -> A2(2) and B1(1) -> B2(3)
          nn1.forEach(R => {
            hoppings.push({ a: 0, b: 2, R, re: p.g4, im: 0, addHermitian: true });
            hoppings.push({ a: 1, b: 3, R, re: p.g4, im: 0, addHermitian: true });
          });
        }
        const halfU = 0.5 * p.U;
        return {
          dim: 2,
          lattice: A,
          sites: [
            { species: "C", label: "A1", sublattice: "L1", frac: [0, 0, z1], orbitals: [{ orb: "pz", onsite: -halfU }] },
            { species: "C", label: "B1", sublattice: "L1", frac: [1 / 3, 1 / 3, z1], orbitals: [{ orb: "pz", onsite: -halfU + 0.015 }] },
            { species: "C", label: "A2", sublattice: "L2", frac: [1 / 3, 1 / 3, z2], orbitals: [{ orb: "pz", onsite: halfU + 0.015 }] },
            { species: "C", label: "B2", sublattice: "L2", frac: [2 / 3, 2 / 3, z2], orbitals: [{ orb: "pz", onsite: halfU }] }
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
        const A = makeHexLattice(2.46, 16.0);
        const nnR = [[0, 0, 0], [-1, 0, 0], [0, -1, 0]];
        // Oriented clockwise NNN vectors around A-site triangle: a1=(1,0), -a2=(0,-1), a2-a1=(-1,1)
        const nnnCW = [[1, 0, 0], [0, -1, 0], [-1, 1, 0]];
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
            { species: "C", label: "B", sublattice: "B", frac: [1 / 3, 1 / 3, 0], orbitals: [{ orb: "pz", onsite: -p.M }] }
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
        const A = makeHexLattice(2.46, 16.0);
        const nnR = [[0, 0, 0], [-1, 0, 0], [0, -1, 0]];
        const nnnCW = [[1, 0, 0], [0, -1, 0], [-1, 1, 0]];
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
            { species: "Bi", label: "B", sublattice: "B", frac: [1 / 3, 1 / 3, 0], orbitals: [{ orb: "pz", onsite: -p.M }] }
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
        // Kagome 3-site hexagonal lattice: A=(0,0), B=(0.5,0), C=(0,0.5)
        const A = makeHexLattice(5.2, 16.0);
        const hoppings = [
          // Upward triangle inside unit cell
          { a: 0, b: 1, R: [0, 0, 0],  re: p.t1, im: 0, addHermitian: true },
          { a: 0, b: 2, R: [0, 0, 0],  re: p.t1, im: 0, addHermitian: true },
          { a: 1, b: 2, R: [0, 0, 0],  re: p.t1, im: 0, addHermitian: true },
          // Downward triangle bridging adjacent cells
          { a: 0, b: 1, R: [-1, 0, 0], re: p.t1, im: 0, addHermitian: true },
          { a: 0, b: 2, R: [0, -1, 0], re: p.t1, im: 0, addHermitian: true },
          { a: 1, b: 2, R: [1, -1, 0], re: p.t1, im: 0, addHermitian: true }
        ];
        if (Math.abs(p.t2) > 1e-6) {
          hoppings.push({ a: 0, b: 1, R: [0, -1, 0], re: p.t2, im: 0, addHermitian: true });
          hoppings.push({ a: 0, b: 2, R: [-1, 0, 0], re: p.t2, im: 0, addHermitian: true });
          hoppings.push({ a: 1, b: 2, R: [0, -1, 0], re: p.t2, im: 0, addHermitian: true });
        }
        return {
          dim: 2,
          lattice: A,
          sites: [
            { species: "Fe", label: "A", sublattice: "A", frac: [0, 0, 0],   orbitals: [{ orb: "s", onsite: p.epsA }] },
            { species: "Fe", label: "B", sublattice: "B", frac: [0.5, 0, 0], orbitals: [{ orb: "s", onsite: 0 }] },
            { species: "Fe", label: "C", sublattice: "C", frac: [0, 0.5, 0], orbitals: [{ orb: "s", onsite: 0 }] }
          ],
          hoppings,
          defaultFilling: 2,
          ...extra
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

  // ---- Auto-Detect Neighbor Shells from Any Crystal Structure (for Visual SK Builder) ----
  function buildCustomModelFromStructure(struct, opts = {}) {
    const P = global.TB_PHYSICS;
    if (!struct || !struct.lattice || !struct.atoms || !struct.atoms.length) return null;
    const A = struct.lattice;
    const cutoff = Math.max(1.2, Math.min(8.0, Number(opts.cutoff) || 3.2));
    const maxAtoms = Math.min(struct.atoms.length, 16);
    const defaultOrbs = opts.orbitalsBySpecies || {};

    // Guess dimensionality (2D if c-axis > 10 A and atoms span < 60% of c)
    const cLen = P.vNorm(A[2]);
    let zMin = Infinity, zMax = -Infinity;
    struct.atoms.forEach(at => { const z = at.frac[2]; if (z < zMin) zMin = z; if (z > zMax) zMax = z; });
    const dim = (cLen > 10.5 && (zMax - zMin) * cLen < cLen - 5.0) ? 2 : 3;

    const sites = [];
    for (let i = 0; i < maxAtoms; i++) {
      const at = struct.atoms[i];
      const sp = at.el || at.element || "X";
      const orbList = defaultOrbs[sp] || (["Mo", "W", "Fe", "Co", "Ni", "Ti", "V", "Cr", "Mn"].includes(sp) ? ["dz2", "dxy", "dx2-y2"] : ["pz"]);
      sites.push({
        species: sp,
        label: `${sp}${i + 1}`,
        sublattice: sp,
        frac: [...at.frac],
        orbitals: orbList.map(o => ({ orb: o, onsite: 0.0 }))
      });
    }

    // Detect unique neighbor bonds within cutoff
    const skDefault = { Vss_s: -2.0, Vsp_s: 2.2, Vpp_s: 2.8, Vpp_p: -1.1, Vsd_s: -1.2, Vpd_s: -1.4, Vpd_p: 0.65, Vdd_s: -0.9, Vdd_p: 0.45, Vdd_d: -0.15 };
    const hoppings = [];
    const rMaxZ = dim === 2 ? 0 : 1;
    const seen = new Set();

    for (let i = 0; i < sites.length; i++) {
      const pi = P.fracToCart(A, sites[i].frac);
      for (let j = i; j < sites.length; j++) {
        const pj = P.fracToCart(A, sites[j].frac);
        for (let rx = -1; rx <= 1; rx++) {
          for (let ry = -1; ry <= 1; ry++) {
            for (let rz = -rMaxZ; rz <= rMaxZ; rz++) {
              if (i === j && rx === 0 && ry === 0 && rz === 0) continue;
              if (i === j && (rx < 0 || (rx === 0 && ry < 0) || (rx === 0 && ry === 0 && rz < 0))) continue;
              const Rcart = P.fracToCart(A, [rx, ry, rz]);
              const d = P.vSub(P.vAdd(Rcart, pj), pi);
              const dist = P.vNorm(d);
              if (dist > 0.5 && dist <= cutoff) {
                const key = `${i}_${j}_${rx}_${ry}_${rz}`;
                if (seen.has(key)) continue;
                seen.add(key);
                hoppings.push({
                  slaterKoster: true,
                  siteA: i, siteB: j, R: [rx, ry, rz],
                  dist: Number(dist.toFixed(3)),
                  skParams: { ...skDefault },
                  addHermitian: true
                });
              }
            }
          }
        }
      }
    }

    // Guess best k-path from lattice angles
    const aLen = P.vNorm(A[0]), bLen = P.vNorm(A[1]);
    const cosGam = P.vDot(A[0], A[1]) / ((aLen * bLen) || 1);
    const kPath = dim === 2
      ? (Math.abs(cosGam - 0.5) < 0.08 || Math.abs(cosGam + 0.5) < 0.08 ? KPATHS.hex2d_valley : KPATHS.rect2d)
      : KPATHS.fcc3d;

    return {
      id: "custom_crystal",
      name: `Custom SK Model: ${struct.comment || struct.formula || "Crystal"}`,
      dim,
      kPath,
      spec: {
        dim,
        lattice: A,
        sites,
        hoppings,
        defaultFilling: Math.max(1, Math.floor(sites.reduce((acc, s) => acc + s.orbitals.length, 0) / 2))
      }
    };
  }

  // ---- Export Reproducible Python (PythTB / NumPy) Script ----
  function generatePythonScript(modelTitle, compiled, kPathPts) {
    const fmtArr = arr => "[" + arr.map(v => Number(v).toFixed(6)).join(", ") + "]";
    const lines = [
      `#!/usr/bin/env python3`,
      `"""`,
      `Reproducible Tight-Binding Band Structure Script — ${modelTitle}`,
      `Generated by Computational Database Tight-Binding Suite (v403)`,
      `Dependencies: numpy, matplotlib (zero external TB libraries required!)`,
      `"""`,
      `import numpy as np`,
      `import matplotlib.pyplot as plt`,
      ``,
      `A = np.array([`,
      ...compiled.A.map(v => `    ${fmtArr(v)},`),
      `], dtype=float)`,
      `B = 2.0 * np.pi * np.linalg.inv(A).T`,
      `N = ${compiled.N}  # Matrix dimension (${compiled.spinful ? "spinful" : "spinless"})`,
      ``,
      `# Real-space hopping list: (row, col, dx, dy, dz, t_re, t_im)`,
      `TERMS = [`
    ];
    for (let i = 0; i < compiled.M; i++) {
      lines.push(`    (${compiled.tA[i]}, ${compiled.tB[i]}, ${compiled.tDx[i].toFixed(6)}, ${compiled.tDy[i].toFixed(6)}, ${compiled.tDz[i].toFixed(6)}, ${compiled.tRe[i].toFixed(6)}, ${compiled.tIm[i].toFixed(6)}),`);
    }
    lines.push(
      `]`,
      ``,
      `def build_H(k_cart):`,
      `    H = np.zeros((N, N), dtype=np.complex128)`,
      `    kx, ky, kz = k_cart`,
      `    for a, b, dx, dy, dz, tr, ti in TERMS:`,
      `        H[a, b] += (tr + 1j * ti) * np.exp(1j * (kx * dx + ky * dy + kz * dz))`,
      `    return 0.5 * (H + H.conj().T)`,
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
      `evals = np.array([np.linalg.eigvalsh(build_H(k)) for k in ks])`,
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
    ZB_PRESETS,
    KPATHS,
    getModelById,
    getDefaultParamValues,
    buildCustomModelFromStructure,
    generatePythonScript
  };
})(typeof window !== "undefined" ? window : globalThis);
