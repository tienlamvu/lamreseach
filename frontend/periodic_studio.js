// ============================================================================
// Periodic Studio — Materials Discovery, Crystal Prototype Generator &
// Modern DFT / Materials Science Calculators (v288)
// ============================================================================

const PT_STUDIO_STATE = {
  activeSubTab: "discover", // "discover" | "dft" | "stoich" | "spec"
  finderView: "atlas",      // "atlas" | "novel"
  multiSelectMode: false,
  heatmapMode: "family",    // "family" | "en" | "radius" | "mass" | "mp" | "mag" | "soc"
  searchQuery: "",
  selectedSymbols: ["Mo", "Si", "N", "P"],
  onlineCodResults: [],
  onlineCodQuery: "",
  initialized: false
};
window.PT_STUDIO_STATE = PT_STUDIO_STATE;

// Empirical covalent radii (pm), typical primary ionic radii (pm), valence e-,
// and role tags across Z = 1..118 (Cordero et al. / Shannon reference values)
const PT_EXT_PROPS = {
  H:  { rCov: 31,  rIon: 10,  val: 1,  oxList: [1, -1], role: "ligand" },
  He: { rCov: 28,  rIon: null, val: 2, oxList: [0], role: "noble" },
  Li: { rCov: 128, rIon: 76,  val: 1,  oxList: [1], role: "alkali" },
  Be: { rCov: 96,  rIon: 45,  val: 2,  oxList: [2], role: "cation" },
  B:  { rCov: 84,  rIon: 27,  val: 3,  oxList: [3], role: "network" },
  C:  { rCov: 76,  rIon: 16,  val: 4,  oxList: [-4, 4], role: "anion" },
  N:  { rCov: 71,  rIon: 146, val: 5,  oxList: [-3], role: "pnictogen" },
  O:  { rCov: 66,  rIon: 140, val: 6,  oxList: [-2], role: "chalcogen" },
  F:  { rCov: 57,  rIon: 133, val: 7,  oxList: [-1], role: "halogen" },
  Ne: { rCov: 58,  rIon: null, val: 8, oxList: [0], role: "noble" },
  Na: { rCov: 166, rIon: 102, val: 1,  oxList: [1], role: "alkali" },
  Mg: { rCov: 141, rIon: 72,  val: 2,  oxList: [2], role: "cation" },
  Al: { rCov: 121, rIon: 54,  val: 3,  oxList: [3], role: "cation" },
  Si: { rCov: 111, rIon: 40,  val: 4,  oxList: [4, -4], role: "network" },
  P:  { rCov: 107, rIon: 212, val: 5,  oxList: [-3, 5], role: "pnictogen" },
  S:  { rCov: 105, rIon: 184, val: 6,  oxList: [-2], role: "chalcogen" },
  Cl: { rCov: 102, rIon: 181, val: 7,  oxList: [-1], role: "halogen" },
  Ar: { rCov: 106, rIon: null, val: 8, oxList: [0], role: "noble" },
  K:  { rCov: 203, rIon: 138, val: 1,  oxList: [1], role: "alkali" },
  Ca: { rCov: 176, rIon: 100, val: 2,  oxList: [2], role: "cation" },
  Sc: { rCov: 170, rIon: 75,  val: 3,  oxList: [3], role: "tm3d" },
  Ti: { rCov: 160, rIon: 61,  val: 4,  oxList: [4, 3], role: "tm3d" },
  V:  { rCov: 153, rIon: 58,  val: 5,  oxList: [3, 4, 5], role: "tm3d_mag" },
  Cr: { rCov: 139, rIon: 62,  val: 6,  oxList: [3, 2, 6], role: "tm3d_mag" },
  Mn: { rCov: 139, rIon: 65,  val: 7,  oxList: [2, 3, 4], role: "tm3d_mag" },
  Fe: { rCov: 132, rIon: 65,  val: 8,  oxList: [2, 3], role: "tm3d_mag" },
  Co: { rCov: 126, rIon: 61,  val: 9,  oxList: [2, 3], role: "tm3d_mag" },
  Ni: { rCov: 124, rIon: 69,  val: 10, oxList: [2, 3], role: "tm3d_mag" },
  Cu: { rCov: 132, rIon: 73,  val: 11, oxList: [1, 2], role: "tm3d" },
  Zn: { rCov: 122, rIon: 74,  val: 12, oxList: [2], role: "cation" },
  Ga: { rCov: 122, rIon: 62,  val: 3,  oxList: [3], role: "cation" },
  Ge: { rCov: 120, rIon: 53,  val: 4,  oxList: [4, 2], role: "network" },
  As: { rCov: 119, rIon: 222, val: 5,  oxList: [-3, 3], role: "pnictogen" },
  Se: { rCov: 120, rIon: 198, val: 6,  oxList: [-2], role: "chalcogen" },
  Br: { rCov: 120, rIon: 196, val: 7,  oxList: [-1], role: "halogen" },
  Kr: { rCov: 116, rIon: null, val: 8, oxList: [0], role: "noble" },
  Rb: { rCov: 220, rIon: 152, val: 1,  oxList: [1], role: "alkali" },
  Sr: { rCov: 195, rIon: 118, val: 2,  oxList: [2], role: "cation" },
  Y:  { rCov: 190, rIon: 90,  val: 3,  oxList: [3], role: "tm4d" },
  Zr: { rCov: 175, rIon: 72,  val: 4,  oxList: [4], role: "tm4d" },
  Nb: { rCov: 164, rIon: 64,  val: 5,  oxList: [4, 5], role: "tm4d" },
  Mo: { rCov: 154, rIon: 65,  val: 6,  oxList: [4, 6], role: "tm4d" },
  Tc: { rCov: 147, rIon: 65,  val: 7,  oxList: [4, 7], role: "tm4d" },
  Ru: { rCov: 146, rIon: 62,  val: 8,  oxList: [3, 4], role: "tm4d" },
  Rh: { rCov: 142, rIon: 67,  val: 9,  oxList: [3], role: "tm4d" },
  Pd: { rCov: 139, rIon: 86,  val: 10, oxList: [2, 4], role: "tm4d" },
  Ag: { rCov: 145, rIon: 115, val: 11, oxList: [1], role: "cation" },
  Cd: { rCov: 144, rIon: 95,  val: 12, oxList: [2], role: "cation" },
  In: { rCov: 142, rIon: 80,  val: 3,  oxList: [3], role: "cation" },
  Sn: { rCov: 139, rIon: 69,  val: 4,  oxList: [2, 4], role: "network" },
  Sb: { rCov: 139, rIon: 245, val: 5,  oxList: [-3, 3], role: "pnictogen_soc" },
  Te: { rCov: 138, rIon: 221, val: 6,  oxList: [-2], role: "chalcogen_soc" },
  I:  { rCov: 139, rIon: 220, val: 7,  oxList: [-1], role: "halogen_soc" },
  Xe: { rCov: 140, rIon: null, val: 8, oxList: [0], role: "noble" },
  Cs: { rCov: 244, rIon: 167, val: 1,  oxList: [1], role: "alkali" },
  Ba: { rCov: 215, rIon: 135, val: 2,  oxList: [2], role: "cation" },
  La: { rCov: 207, rIon: 103, val: 3,  oxList: [3], role: "lanth" },
  Ce: { rCov: 204, rIon: 101, val: 4,  oxList: [3, 4], role: "lanth" },
  Pr: { rCov: 203, rIon: 99,  val: 5,  oxList: [3], role: "lanth" },
  Nd: { rCov: 201, rIon: 98,  val: 6,  oxList: [3], role: "lanth_mag" },
  Sm: { rCov: 198, rIon: 96,  val: 8,  oxList: [3, 2], role: "lanth_mag" },
  Eu: { rCov: 198, rIon: 95,  val: 9,  oxList: [3, 2], role: "lanth_mag" },
  Gd: { rCov: 196, rIon: 94,  val: 10, oxList: [3], role: "lanth_mag" },
  Tb: { rCov: 194, rIon: 92,  val: 11, oxList: [3], role: "lanth_mag" },
  Dy: { rCov: 192, rIon: 91,  val: 12, oxList: [3], role: "lanth_mag" },
  Ho: { rCov: 192, rIon: 90,  val: 13, oxList: [3], role: "lanth_mag" },
  Er: { rCov: 189, rIon: 89,  val: 14, oxList: [3], role: "lanth_mag" },
  Yb: { rCov: 187, rIon: 87,  val: 16, oxList: [3, 2], role: "lanth" },
  Lu: { rCov: 187, rIon: 86,  val: 3,  oxList: [3], role: "lanth" },
  Hf: { rCov: 175, rIon: 71,  val: 4,  oxList: [4], role: "tm5d_soc" },
  Ta: { rCov: 170, rIon: 64,  val: 5,  oxList: [5], role: "tm5d_soc" },
  W:  { rCov: 162, rIon: 60,  val: 6,  oxList: [4, 6], role: "tm5d_soc" },
  Re: { rCov: 151, rIon: 55,  val: 7,  oxList: [4, 7], role: "tm5d_soc" },
  Os: { rCov: 144, rIon: 63,  val: 8,  oxList: [4], role: "tm5d_soc" },
  Ir: { rCov: 141, rIon: 63,  val: 9,  oxList: [3, 4], role: "tm5d_soc" },
  Pt: { rCov: 136, rIon: 63,  val: 10, oxList: [2, 4], role: "tm5d_soc" },
  Au: { rCov: 136, rIon: 85,  val: 11, oxList: [1, 3], role: "tm5d_soc" },
  Hg: { rCov: 132, rIon: 102, val: 12, oxList: [2], role: "cation" },
  Tl: { rCov: 145, rIon: 89,  val: 3,  oxList: [1, 3], role: "cation" },
  Pb: { rCov: 146, rIon: 119, val: 4,  oxList: [2, 4], role: "heavy_p" },
  Bi: { rCov: 148, rIon: 103, val: 5,  oxList: [3, 5], role: "pnictogen_soc" }
};

const PT_R12_MAP = {
  Li: 92, Na: 139, K: 164, Rb: 172, Cs: 188,
  Ca: 134, Sr: 144, Ba: 161, Pb: 149, Bi: 138,
  La: 136, Ce: 134, Pr: 132, Nd: 127, Sm: 124, Eu: 123, Gd: 122, Y: 119
};

function getPtExtProp(sym) {
  const s = String(sym || "").trim();
  const base = typeof ELEMENT_BY_SYMBOL !== "undefined" ? ELEMENT_BY_SYMBOL[s] : null;
  const ex = PT_EXT_PROPS[s] || {};
  const z = base ? base.n : 0;
  let rCov = ex.rCov;
  if (!rCov && base) {
    rCov = z <= 18 ? 95 : (z <= 54 ? 140 : 170);
  }
  const oxParsed = ex.oxList || (base && base.ox
    ? String(base.ox).split(",").map(t => parseInt(t.trim(), 10)).filter(n => !isNaN(n))
    : [2]);
  const rIon6 = ex.rIon || rCov || 100;
  const rIon12 = PT_R12_MAP[s] || Math.round(rIon6 * 1.19);
  return {
    rCov: rCov || 135,
    rIon: rIon6,
    rIon12,
    val: ex.val ?? (base ? Math.min(12, Math.max(1, base.g <= 2 ? base.g : (base.g >= 13 ? base.g - 10 : base.g))) : 4),
    oxList: oxParsed.length ? oxParsed : [2],
    role: ex.role || (base?.cat || "metal"),
    isHeavySoc: (ex.role?.includes("soc") || (z >= 41 && z <= 53) || (z >= 72 && z <= 84)) && !["alkali", "alkaline", "noble"].includes(base?.cat),
    isMagnetic: (z >= 23 && z <= 28) || (z >= 60 && z <= 69) || ex.role?.includes("mag")
  };
}

// ============================================================================
// Curated Reference Quantum & Functional Materials Atlas (72 Materials)
// ============================================================================
const PT_MATERIALS_ATLAS = [
  // 2D MA2Z4 & Janus Derivatives
  { formula: "MoSi2N4", name: "2H-MoSi₂N₄ Monolayer", family: "MA2Z4 Layered Family", dim: "2D", sg: "P -6 m 2", it: 187, polar: false, eg: 1.94, props: ["Semiconductor", "Piezoelectric", "High-Mobility"], proto: "ma2z4", note: "Air-stable septuple-layer 2D semiconductor with high carrier mobility." },
  { formula: "WSi2N4", name: "2H-WSi₂N₄ Monolayer", family: "MA2Z4 Layered Family", dim: "2D", sg: "P -6 m 2", it: 187, polar: false, eg: 2.08, props: ["Semiconductor", "Rashba", "Piezoelectric"], proto: "ma2z4", note: "Strong SOC valence splitting & broadband optical response." },
  { formula: "MoSi2N2P2", name: "Janus MoSi₂N₂P₂ Monolayer", family: "Janus Asymmetric", dim: "2D", sg: "P 3 m 1", it: 156, polar: true, eg: 0.72, props: ["Ferroelectric", "Piezoelectric", "Rashba", "Semiconductor"], proto: "janus_ma2z4", note: "Intrinsic out-of-plane dipole, strong E-field tunable bandgap & Rashba splitting." },
  { formula: "WSi2N2As2", name: "Janus WSi₂N₂As₂ Monolayer", family: "Janus Asymmetric", dim: "2D", sg: "P 3 m 1", it: 156, polar: true, eg: 0.85, props: ["Rashba", "Piezoelectric", "Semiconductor", "High-MAE"], proto: "janus_ma2z4", note: "Broken mirror symmetry + heavy W/As SOC." },
  { formula: "VSi2N4", name: "2D Ferromagnetic VSi₂N₄", family: "MA2Z4 Layered Family", dim: "2D", sg: "P -6 m 2", it: 187, polar: false, eg: 0.35, props: ["Ferromagnetic", "Half-Metal", "High-MAE"], proto: "ma2z4", note: "Spin-gapless / half-metallic 2D V-based MA₂Z₄ ferromagnet (~1.0 μ_B/f.u.)." },
  { formula: "CrSi2N4", name: "2D Magnetic CrSi₂N₄", family: "MA2Z4 Layered Family", dim: "2D", sg: "P -6 m 2", it: 187, polar: false, eg: 0.55, props: ["Ferromagnetic", "Semiconductor", "High-MAE"], proto: "ma2z4", note: "2D magnetic semiconductor candidate in MA₂Z₄ family." },
  { formula: "MoSi2P4", name: "2D MoSi₂P₄ Monolayer", family: "MA2Z4 Layered Family", dim: "2D", sg: "P -6 m 2", it: 187, polar: false, eg: 0.65, props: ["Semiconductor", "Thermoelectric", "Catalysis"], proto: "ma2z4", note: "Narrow-gap 2D phosphide with high infrared absorption." },
  // 2D TMDs & Janus TMDs
  { formula: "MoS2", name: "2H-MoS₂ Monolayer", family: "TMD (MX2)", dim: "2D", sg: "P -6 m 2", it: 187, polar: false, eg: 1.82, props: ["Semiconductor", "Piezoelectric", "Rashba"], proto: "tmd_2h", note: "Archetypal direct-gap valleytronic TMD monolayer." },
  { formula: "WS2", name: "2H-WS₂ Monolayer", family: "TMD (MX2)", dim: "2D", sg: "P -6 m 2", it: 187, polar: false, eg: 2.02, props: ["Semiconductor", "Rashba", "Piezoelectric"], proto: "tmd_2h", note: "Large spin-valley splitting (~420 meV) from W 5d SOC." },
  { formula: "MoSe2", name: "2H-MoSe₂ Monolayer", family: "TMD (MX2)", dim: "2D", sg: "P -6 m 2", it: 187, polar: false, eg: 1.56, props: ["Semiconductor", "Piezoelectric"], proto: "tmd_2h", note: "Near-IR direct bandgap TMD for excitonic photonics." },
  { formula: "WSe2", name: "2H-WSe₂ Monolayer", family: "TMD (MX2)", dim: "2D", sg: "P -6 m 2", it: 187, polar: false, eg: 1.65, props: ["Semiconductor", "Rashba", "Piezoelectric"], proto: "tmd_2h", note: "Ambipolar 2D TMD with ~460 meV valence spin-orbit splitting." },
  { formula: "MoSSe", name: "Janus MoSSe Monolayer", family: "Janus Asymmetric", dim: "2D", sg: "P 3 m 1", it: 156, polar: true, eg: 1.68, props: ["Piezoelectric", "Rashba", "Semiconductor", "Ferroelectric"], proto: "janus_tmd", note: "Out-of-plane d₃₁ piezoelectric response & Rashba spin texture." },
  { formula: "WSSe", name: "Janus WSSe Monolayer", family: "Janus Asymmetric", dim: "2D", sg: "P 3 m 1", it: 156, polar: true, eg: 1.81, props: ["Rashba", "Piezoelectric", "Semiconductor"], proto: "janus_tmd", note: "Strong Rashba parameter α_R & broken z-mirror inversion." },
  { formula: "WTe2", name: "1T'-WTe₂ Weyl Semimetal", family: "TMD (MX2)", dim: "2D", sg: "P m n 21", it: 31, polar: true, eg: 0.00, props: ["Topological", "Ferroelectric", "Metal"], proto: "wte2", note: "Type-II Weyl semimetal & 2D metallic sliding ferroelectric." },
  { formula: "NbSe2", name: "2H-NbSe₂ CDW Superconductor", family: "TMD (MX2)", dim: "2D", sg: "P -6 m 2", it: 187, polar: false, eg: 0.00, props: ["Metal", "Topological"], proto: "tmd_2h", note: "Ising superconductor & charge density wave (CDW) metal." },
  { formula: "PtSe2", name: "1T-PtSe₂ Ultrafast Sensor", family: "TMD (MX2)", dim: "2D", sg: "P -3 m 1", it: 164, polar: false, eg: 1.25, props: ["Semiconductor", "Catalysis", "Thermoelectric"], proto: "tmd_1t", note: "Layer-tunable semiconductor-to-semimetal TMD with helical spin texture." },
  { formula: "SnS2", name: "1T-SnS₂ Photocatalyst", family: "TMD (MX2)", dim: "2D", sg: "P -3 m 1", it: 164, polar: false, eg: 2.24, props: ["Semiconductor", "Catalysis"], proto: "tmd_1t", note: "Earth-abundant visible-light 2D layered sulfide." },
  { formula: "ReS2", name: "1T'-ReS₂ Anisotropic", family: "TMD (MX2)", dim: "2D", sg: "P -1", it: 2, polar: false, eg: 1.50, props: ["Semiconductor", "Piezoelectric"], proto: "tmd_1t", note: "In-plane anisotropic optical & transport TMD." },
  // 2D Magnets & Spintronics
  { formula: "CrI3", name: "CrI₃ Monolayer Ferromagnet", family: "2D Monolayer / Nanosheet", dim: "2D", sg: "P -3 1 m", it: 162, polar: false, eg: 1.20, props: ["Ferromagnetic", "High-MAE", "Semiconductor"], proto: "cri3", note: "Ising OOP ferromagnet (T_C ≈ 45 K) with strong I 5p ligand SOC." },
  { formula: "CrBr3", name: "CrBr₃ 2D Ferromagnet", family: "2D Monolayer / Nanosheet", dim: "2D", sg: "P -3 1 m", it: 162, polar: false, eg: 1.68, props: ["Ferromagnetic", "High-MAE", "Semiconductor"], proto: "cri3", note: "Layered ferromagnetic trihalide semiconductor." },
  { formula: "VI3", name: "VI₃ 2D Magnetic Insulator", family: "2D Monolayer / Nanosheet", dim: "2D", sg: "R -3", it: 148, polar: false, eg: 0.90, props: ["Ferromagnetic", "High-MAE", "Semiconductor"], proto: "cri3", note: "Strong orbital moment & perpendicular MAE in V³⁺ 3d²." },
  { formula: "Fe3GeTe2", name: "Fe₃GeTe₂ Metallic PMA", family: "2D Monolayer / Nanosheet", dim: "2D", sg: "P 63/m m c", it: 194, polar: false, eg: 0.00, props: ["Ferromagnetic", "High-MAE", "Metal"], proto: "fgt", note: "Itinerant 2D ferromagnet with giant PMA (~1.8 meV/f.u.) & gate-tunable T_C." },
  { formula: "Fe3GaTe2", name: "Fe₃GaTe₂ Room-Temp 2D Magnet", family: "2D Monolayer / Nanosheet", dim: "2D", sg: "P 63/m m c", it: 194, polar: false, eg: 0.00, props: ["Ferromagnetic", "High-MAE", "Metal"], proto: "fgt", note: "Above-room-temperature intrinsic 2D ferromagnet (T_C ~ 350–380 K)." },
  { formula: "Cr2Ge2Te6", name: "Cr₂Ge₂Te₆ 2D Magnet", family: "2D Monolayer / Nanosheet", dim: "2D", sg: "R -3", it: 148, polar: false, eg: 0.72, props: ["Ferromagnetic", "High-MAE", "Semiconductor"], proto: "cgt", note: "Soft Heisenberg-to-Ising 2D ferromagnetic semiconductor." },
  { formula: "MnBi2Te4", name: "MnBi₂Te₄ Axion Insulator", family: "Topological / Semimetal", dim: "2D", sg: "R -3 m", it: 166, polar: false, eg: 0.18, props: ["Topological", "Ferromagnetic", "High-MAE", "Semiconductor"], proto: "mbt", note: "Intrinsic antiferromagnetic topological insulator exhibiting QAHE." },
  { formula: "CrOCl", name: "CrOCl Antiferromagnet", family: "2D Monolayer / Nanosheet", dim: "2D", sg: "P m m n", it: 59, polar: false, eg: 2.15, props: ["Ferromagnetic", "Semiconductor", "Piezoelectric"], proto: "crocl", note: "Air-stable magnetoelectric oxyhalide van der Waals crystal." },
  { formula: "NiPS3", name: "NiPS₃ Zigzag AFM", family: "2D Monolayer / Nanosheet", dim: "2D", sg: "C 2/m", it: 12, polar: false, eg: 1.80, props: ["Ferromagnetic", "Semiconductor"], proto: "mps3", note: "Spin-correlated exciton & zigzag antiferromagnet." },
  { formula: "FePS3", name: "FePS₃ Ising 2D AFM", family: "2D Monolayer / Nanosheet", dim: "2D", sg: "C 2/m", it: 12, polar: false, eg: 1.50, props: ["Ferromagnetic", "High-MAE", "Semiconductor"], proto: "mps3", note: "Strong OOP Ising anisotropy 2D antiferromagnet." },
  // 2D Ferroelectrics & Monochalcogenides
  { formula: "In2Se3", name: "α-In₂Se₃ 2D Ferroelectric", family: "2D Monolayer / Nanosheet", dim: "2D", sg: "R 3 m", it: 160, polar: true, eg: 1.45, props: ["Ferroelectric", "Piezoelectric", "Semiconductor"], proto: "in2se3", note: "Locked intercoupled in-plane & out-of-plane 2D ferroelectricity." },
  { formula: "CuInP2S6", name: "CuInP₂S₆ (CIPS) Ferroelectric", family: "2D Monolayer / Nanosheet", dim: "2D", sg: "C c", it: 9, polar: true, eg: 2.78, props: ["Ferroelectric", "Piezoelectric", "Semiconductor"], proto: "cips", note: "Room-temperature van der Waals ferroelectric (T_C ≈ 315 K)." },
  { formula: "SnTe", name: "Few-Layer SnTe Ferroelectric", family: "Topological / Semimetal", dim: "2D", sg: "P m n 21", it: 31, polar: true, eg: 0.90, props: ["Ferroelectric", "Topological", "Thermoelectric"], proto: "ortho_ab", note: "In-plane 2D ferroelectric & topological crystalline insulator." },
  { formula: "GeS", name: "2D Phosphorene-like GeS", family: "2D Monolayer / Nanosheet", dim: "2D", sg: "P m n 21", it: 31, polar: true, eg: 1.65, props: ["Ferroelectric", "Piezoelectric", "Semiconductor", "Thermoelectric"], proto: "ortho_ab", note: "Giant in-plane piezoelectricity & shift-current photovoltaics." },
  { formula: "GeSe", name: "2D GeSe Anisotropic", family: "2D Monolayer / Nanosheet", dim: "2D", sg: "P m n 21", it: 31, polar: true, eg: 1.18, props: ["Ferroelectric", "Piezoelectric", "Semiconductor", "Thermoelectric"], proto: "ortho_ab", note: "High-anisotropy solar absorber & ferroelectric." },
  { formula: "SnSe", name: "Layered SnSe Ultralow κ", family: "2D Monolayer / Nanosheet", dim: "2D", sg: "P n m a", it: 62, polar: false, eg: 0.86, props: ["Thermoelectric", "Semiconductor"], proto: "ortho_ab", note: "Record ZT ~ 2.6 thermoelectric along b-axis." },
  { formula: "Bi2O2Se", name: "Bi₂O₂Se Ultrahigh Mobility", family: "2D Monolayer / Nanosheet", dim: "2D", sg: "I 4/m m m", it: 139, polar: false, eg: 0.85, props: ["Semiconductor", "High-Mobility"], proto: "bi2o2se", note: "Air-stable 2D semiconductor with high electron mobility (>20,000 cm²/Vs low-T)." },
  // MXenes
  { formula: "Ti3C2O2", name: "Ti₃C₂O₂ Oxygen-Term. MXene", family: "MXene (Mn+1XnTx)", dim: "2D", sg: "P -3 m 1", it: 164, polar: false, eg: 0.00, props: ["Metal", "Battery", "Catalysis"], proto: "mxene_32", note: "High-conductivity 2D MXene electrode & EMI shielding benchmark." },
  { formula: "Ti2CO2", name: "Ti₂CO₂ Semiconducting MXene", family: "MXene (Mn+1XnTx)", dim: "2D", sg: "P -3 m 1", it: 164, polar: false, eg: 0.92, props: ["Semiconductor", "Thermoelectric", "Catalysis"], proto: "mxene_21", note: "Bandgap-opened functionalized Ti₂C MXene." },
  { formula: "Sc2CF2", name: "Sc₂CF₂ Polarizable MXene", family: "MXene (Mn+1XnTx)", dim: "2D", sg: "P -3 m 1", it: 164, polar: false, eg: 1.05, props: ["Semiconductor", "Thermoelectric"], proto: "mxene_21", note: "Dielectric 2D MXene insulator." },
  { formula: "V2CO2", name: "V₂CO₂ Li-Ion MXene", family: "MXene (Mn+1XnTx)", dim: "2D", sg: "P -3 m 1", it: 164, polar: false, eg: 0.00, props: ["Metal", "Battery", "Catalysis"], proto: "mxene_21", note: "Ultrahigh-rate pseudocapacitive MXene anode." },
  { formula: "Cr2CO2", name: "Cr₂CO₂ Magnetic MXene", family: "MXene (Mn+1XnTx)", dim: "2D", sg: "P -3 m 1", it: 164, polar: false, eg: 0.40, props: ["Ferromagnetic", "High-MAE", "Half-Metal"], proto: "mxene_21", note: "Spintronic magnetic MXene." },
  { formula: "Nb2CF2", name: "Nb₂CF₂ Superconducting MXene", family: "MXene (Mn+1XnTx)", dim: "2D", sg: "P -3 m 1", it: 164, polar: false, eg: 0.00, props: ["Metal", "Catalysis"], proto: "mxene_21", note: "2D niobium carbide MXene superconductor." },
  // 3D Perovskites (Ferroelectric, Magnetic, Photovoltaics)
  { formula: "BaTiO3", name: "Tetragonal BaTiO₃ Ferroelectric", family: "Perovskite (ABO3 / ABX3)", dim: "3D", sg: "P 4 m m", it: 99, polar: true, eg: 3.20, props: ["Ferroelectric", "Piezoelectric", "Wide-Bandgap"], proto: "perov_tet", note: "Classic lead-free ferroelectric capacitor (Ps ~ 26 μC/cm²)." },
  { formula: "PbTiO3", name: "PbTiO₃ High-Ps Ferroelectric", family: "Perovskite (ABO3 / ABX3)", dim: "3D", sg: "P 4 m m", it: 99, polar: true, eg: 3.40, props: ["Ferroelectric", "Piezoelectric", "Wide-Bandgap"], proto: "perov_tet", note: "Large tetragonality c/a = 1.063 & high Curie temp 490 °C." },
  { formula: "BiFeO3", name: "BiFeO₃ Multiferroic", family: "Perovskite (ABO3 / ABX3)", dim: "3D", sg: "R 3 c", it: 161, polar: true, eg: 2.60, props: ["Ferroelectric", "Ferromagnetic", "Piezoelectric"], proto: "perov_rhomb", note: "Room-temp multiferroic coupling ferroelectric Ps > 90 μC/cm² + canted AFM." },
  { formula: "SrTiO3", name: "SrTiO₃ Quantum Paraelectric", family: "Perovskite (ABO3 / ABX3)", dim: "3D", sg: "P m -3 m", it: 221, polar: false, eg: 3.25, props: ["Wide-Bandgap", "Semiconductor", "Thermoelectric"], proto: "perov_cub", note: "Benchmark perovskite substrate & 2DEG oxide interface." },
  { formula: "KNbO3", name: "KNbO₃ Lead-Free Piezoelectric", family: "Perovskite (ABO3 / ABX3)", dim: "3D", sg: "A m m 2", it: 38, polar: true, eg: 3.20, props: ["Ferroelectric", "Piezoelectric", "Wide-Bandgap"], proto: "perov_tet", note: "Lead-free NLO & electro-optic perovskite." },
  { formula: "LaMnO3", name: "LaMnO₃ Jahn-Teller Perovskite", family: "Perovskite (ABO3 / ABX3)", dim: "3D", sg: "P n m a", it: 62, polar: false, eg: 1.10, props: ["Ferromagnetic", "Semiconductor", "Catalysis"], proto: "perov_cub", note: "A-type AFM parent of CMR manganites." },
  { formula: "CsPbI3", name: "α-CsPbI₃ Halide Perovskite", family: "Perovskite (ABO3 / ABX3)", dim: "3D", sg: "P m -3 m", it: 221, polar: false, eg: 1.73, props: ["Semiconductor", "Rashba"], proto: "perov_cub", note: "All-inorganic halide perovskite solar absorber." },
  { formula: "CsSnI3", name: "CsSnI₃ Lead-Free Halide", family: "Perovskite (ABO3 / ABX3)", dim: "3D", sg: "P m -3 m", it: 221, polar: false, eg: 1.30, props: ["Semiconductor", "Thermoelectric"], proto: "perov_cub", note: "Lead-free IR perovskite photovoltaic." },
  // Heuslers & Hard Magnets
  { formula: "Co2MnSi", name: "Co₂MnSi Half-Metallic Heusler", family: "Heusler / Intermetallic", dim: "3D", sg: "F m -3 m", it: 225, polar: false, eg: 0.00, props: ["Half-Metal", "Ferromagnetic", "Metal"], proto: "heusler_full", note: "100% spin-polarized MTJ electrode; Slater-Pauling 5.0 μ_B/f.u. (T_C = 985 K)." },
  { formula: "NiMnSb", name: "NiMnSb Half-Heusler", family: "Heusler / Intermetallic", dim: "3D", sg: "F -4 3 m", it: 216, polar: true, eg: 0.00, props: ["Half-Metal", "Ferromagnetic", "Metal"], proto: "heusler_half", note: "First predicted half-metal (de Groot, 1983); non-centrosymmetric C1b, 4.0 μ_B/f.u." },
  { formula: "TiNiSn", name: "TiNiSn Half-Heusler TE", family: "Heusler / Intermetallic", dim: "3D", sg: "F -4 3 m", it: 216, polar: true, eg: 0.45, props: ["Thermoelectric", "Semiconductor", "Piezoelectric"], proto: "heusler_half", note: "18-electron non-magnetic high-power-factor thermoelectric." },
  { formula: "FePt", name: "L1₀-FePt Ultrahigh-MAE Magnet", family: "Heusler / Intermetallic", dim: "3D", sg: "P 4/m m m", it: 123, polar: false, eg: 0.00, props: ["Ferromagnetic", "High-MAE", "Metal"], proto: "l10", note: "Benchmark hard magnet for HAMR (K_u ~ 7 MJ/m³) driven by Pt 5d SOC." },
  { formula: "CoPt", name: "L1₀-CoPt Hard Magnet", family: "Heusler / Intermetallic", dim: "3D", sg: "P 4/m m m", it: 123, polar: false, eg: 0.00, props: ["Ferromagnetic", "High-MAE", "Metal"], proto: "l10", note: "High coercivity & perpendicular magnetic anisotropy alloy." },
  { formula: "Fe3O4", name: "Magnetite Fe₃O₄ Spinel", family: "Oxide / Battery / Solid Electrolyte", dim: "3D", sg: "F d -3 m", it: 227, polar: false, eg: 0.15, props: ["Ferromagnetic", "Half-Metal", "Catalysis"], proto: "rocksalt", note: "Half-metallic ferrimagnet (T_C = 858 K)." },
  // Topological, Wide-Gap, Energy & Reference Bulk
  { formula: "Bi2Se3", name: "Bi₂Se₃ 3D Topological Insulator", family: "Topological / Semimetal", dim: "2D", sg: "R -3 m", it: 166, polar: false, eg: 0.30, props: ["Topological", "Thermoelectric", "Rashba", "Semiconductor"], proto: "mbt", note: "Single Dirac cone surface state topological insulator quintuple layer." },
  { formula: "Bi2Te3", name: "Bi₂Te₃ TI & Peltier Benchmark", family: "Topological / Semimetal", dim: "2D", sg: "R -3 m", it: 166, polar: false, eg: 0.17, props: ["Topological", "Thermoelectric", "Rashba"], proto: "mbt", note: "Room-temp thermoelectric & topological surface Dirac cone." },
  { formula: "TaAs", name: "TaAs Weyl Semimetal", family: "Topological / Semimetal", dim: "3D", sg: "I 41 m d", it: 109, polar: true, eg: 0.00, props: ["Topological", "Metal"], proto: "zincblende", note: "Non-centrosymmetric Weyl fermion nodes & Fermi arcs." },
  { formula: "GaN", name: "Wurtzite GaN Wide-Gap", family: "Oxide / Battery / Solid Electrolyte", dim: "3D", sg: "P 63 m c", it: 186, polar: true, eg: 3.42, props: ["Wide-Bandgap", "Piezoelectric", "Semiconductor"], proto: "wurtzite", note: "Polar wurtzite HEMT & blue LED power semiconductor." },
  { formula: "AlN", name: "Wurtzite AlN Piezoelectric", family: "Oxide / Battery / Solid Electrolyte", dim: "3D", sg: "P 63 m c", it: 186, polar: true, eg: 6.20, props: ["Wide-Bandgap", "Piezoelectric"], proto: "wurtzite", note: "Ultra-wide-bandgap BAW filter & high-thermal-conductivity ceramic." },
  { formula: "ZnO", name: "Wurtzite ZnO Polar Oxide", family: "Oxide / Battery / Solid Electrolyte", dim: "3D", sg: "P 63 m c", it: 186, polar: true, eg: 3.37, props: ["Wide-Bandgap", "Piezoelectric", "Ferroelectric"], proto: "wurtzite", note: "Transparent piezoelectric & UV optoelectronic oxide." },
  { formula: "SiC", name: "4H-SiC Power Semiconductor", family: "Oxide / Battery / Solid Electrolyte", dim: "3D", sg: "P 63 m c", it: 186, polar: true, eg: 3.26, props: ["Wide-Bandgap", "Semiconductor", "Catalysis"], proto: "wurtzite", note: "High-voltage EV inverter & spin-qubit defect host." },
  { formula: "TiO2", name: "Anatase TiO₂ Photocatalyst", family: "Oxide / Battery / Solid Electrolyte", dim: "3D", sg: "I 41/a m d", it: 141, polar: false, eg: 3.20, props: ["Catalysis", "Wide-Bandgap", "Semiconductor"], proto: "tio2", note: "Benchmark H₂ evolution photocatalyst & dye-sensitized oxide." },
  { formula: "LiFePO4", name: "LiFePO₄ Olivine Cathode", family: "Oxide / Battery / Solid Electrolyte", dim: "3D", sg: "P n m a", it: 62, polar: false, eg: 3.80, props: ["Battery", "Wide-Bandgap"], proto: "perov_cub", note: "High-safety 170 mAh/g LFP lithium-ion cathode." },
  { formula: "LiCoO2", name: "LiCoO₂ Layered Cathode", family: "Oxide / Battery / Solid Electrolyte", dim: "3D", sg: "R -3 m", it: 166, polar: false, eg: 2.50, props: ["Battery", "Semiconductor"], proto: "mbt", note: "High-energy-density commercial Li-ion layered oxide." },
  { formula: "Li7La3Zr2O12", name: "LLZO Cubic Garnet Electrolyte", family: "Oxide / Battery / Solid Electrolyte", dim: "3D", sg: "I a -3 d", it: 230, polar: false, eg: 5.50, props: ["Battery", "Wide-Bandgap"], proto: "perov_cub", note: "Fast Li-ion conducting solid-state battery electrolyte (~1 mS/cm)." },
  { formula: "MgB2", name: "MgB₂ Phonon Superconductor", family: "Topological / Semimetal", dim: "2D", sg: "P 6/m m m", it: 191, polar: false, eg: 0.00, props: ["Metal", "Thermoelectric"], proto: "mgb2", note: "39 K BCS two-gap phonon-mediated superconductor." },
  { formula: "Si", name: "Silicon (Diamond Cubic)", family: "Oxide / Battery / Solid Electrolyte", dim: "3D", sg: "F d -3 m", it: 227, polar: false, eg: 1.12, props: ["Semiconductor"], proto: "diamond", note: "CMOS semiconductor & diffraction standard reference." }
];

// ============================================================================
// Combinatorial New Formula & Crystal Prototype Discovery Engine
// ============================================================================
const PT_PARTNER_POOLS = {
  anionChalc: ["S", "Se", "Te", "O"],
  anionPnict: ["N", "P", "As", "Sb"],
  anionHalog: ["F", "Cl", "Br", "I"],
  cationMain: ["Si", "Ge", "Sn", "Ga", "In", "Bi"],
  cationA:    ["Ba", "Sr", "Ca", "Pb", "Bi", "La", "Cs", "K"],
  metalTM:    ["Mo", "W", "Cr", "V", "Ti", "Mn", "Fe", "Co", "Ni", "Nb", "Hf", "Zr"]
};

function _ptGcd(a, b) {
  a = Math.abs(Math.round(a)); b = Math.abs(Math.round(b));
  while (b) { const t = a % b; a = b; b = t; }
  return a || 1;
}

function _ptComputeFormulaDescriptors(counts) {
  const syms = Object.keys(counts);
  if (!syms.length) return null;
  let mass = 0, totalAtoms = 0, totalVal = 0, ens = [], maxZ = 0, hasMag = false, hasHeavySoc = false;
  syms.forEach(s => {
    const cnt = counts[s];
    const base = typeof ELEMENT_BY_SYMBOL !== "undefined" ? ELEMENT_BY_SYMBOL[s] : null;
    const ex = getPtExtProp(s);
    mass += cnt * (base?.m || 50);
    totalAtoms += cnt;
    totalVal += cnt * ex.val;
    if (base?.en) ens.push(base.en);
    if (base?.n > maxZ) maxZ = base.n;
    if (ex.isMagnetic) hasMag = true;
    if (ex.isHeavySoc) hasHeavySoc = true;
  });
  const dEn = ens.length >= 2 ? (Math.max(...ens) - Math.min(...ens)) : 0;
  const ionicity = 100 * (1 - Math.exp(-0.25 * dEn * dEn));
  const vec = totalVal / Math.max(1, totalAtoms);

  // Check if at least one oxidation state assignment sums to 0
  let chargeBalanced = syms.length === 1;
  let bestOxDesc = "";
  if (syms.length >= 2 && syms.length <= 4) {
    const oxArrays = syms.map(s => getPtExtProp(s).oxList);
    const search = (idx, sum, chosen) => {
      if (idx === syms.length) {
        if (Math.abs(sum) < 1e-5 && (syms.length === 1 || chosen.some(q => q > 0) && chosen.some(q => q < 0))) {
          chargeBalanced = true;
          bestOxDesc = syms.map((s, i) => `${s}${chosen[i] >= 0 ? `+${chosen[i]}` : chosen[i]}`).join(" ");
          return true;
        }
        return false;
      }
      for (const q of oxArrays[idx]) {
        if (search(idx + 1, sum + q * counts[syms[idx]], [...chosen, q])) return true;
      }
      return false;
    };
    search(0, 0, []);
  }
  return { mass, totalAtoms, totalVal, vec, dEn, ionicity, maxZ, hasMag, hasHeavySoc, chargeBalanced, bestOxDesc };
}

function _ptBuildPrototypeCif(item) {
  const counts = typeof parseChemicalFormula === "function" ? parseChemicalFormula(item.formula) : null;
  const syms = counts ? Object.keys(counts) : ["Si"];
  const proto = item.proto || "tmd_2h";
  const r0 = getPtExtProp(syms[0]).rCov / 100; // Angstrom
  const r1 = syms[1] ? getPtExtProp(syms[1]).rCov / 100 : r0;
  const r2 = syms[2] ? getPtExtProp(syms[2]).rCov / 100 : r1;
  const safeName = item.formula.replace(/[^A-Za-z0-9_]/g, "");

  if (proto === "janus_tmd" || proto === "tmd_2h") {
    const a = Number((2.05 * (r0 + 0.5 * (r1 + r2)) * 0.92).toFixed(4)) || 3.22;
    const isJanus = proto === "janus_tmd" && syms.length >= 3;
    const zTop = Number((0.5 + (r0 + r1) * 0.045 / 20).toFixed(5));
    const zBot = Number((0.5 - (r0 + r2) * 0.045 / 20).toFixed(5));
    return `data_${safeName}
_chemical_name_common '${item.name || item.formula}'
_chemical_formula_sum '${item.formula}'
_cell_length_a ${a}
_cell_length_b ${a}
_cell_length_c 20.0000
_cell_angle_alpha 90.0
_cell_angle_beta 90.0
_cell_angle_gamma 120.0
_space_group_IT_number ${isJanus ? 156 : 187}
_symmetry_space_group_name_H-M '${isJanus ? "P 3 m 1" : "P -6 m 2"}'
loop_
_atom_site_label
_atom_site_type_symbol
_atom_site_fract_x
_atom_site_fract_y
_atom_site_fract_z
_atom_site_occupancy
${syms[0]}1 ${syms[0]} 0.333333 0.666667 0.500000 1.0
${syms[1] || syms[0]}1 ${syms[1] || syms[0]} 0.666667 0.333333 ${zTop} 1.0
${isJanus ? syms[2] : (syms[1] || syms[0])}2 ${isJanus ? syms[2] : (syms[1] || syms[0])} 0.666667 0.333333 ${zBot} 1.0
`;
  }

  if (proto === "ma2z4" || proto === "janus_ma2z4") {
    const M = syms[0], A = syms[1] || "Si", Z1 = syms[2] || "N", Z2 = syms[3] || Z1;
    const a = Number((1.95 * (getPtExtProp(M).rCov + getPtExtProp(Z1).rCov) / 145).toFixed(4)) || 2.91;
    const isJanus = Z2 !== Z1 || proto === "janus_ma2z4";
    return `data_${safeName}
_chemical_name_common '${item.name || item.formula}'
_chemical_formula_sum '${item.formula}'
_cell_length_a ${a}
_cell_length_b ${a}
_cell_length_c 24.0000
_cell_angle_alpha 90.0
_cell_angle_beta 90.0
_cell_angle_gamma 120.0
_space_group_IT_number ${isJanus ? 156 : 187}
_symmetry_space_group_name_H-M '${isJanus ? "P 3 m 1" : "P -6 m 2"}'
loop_
_atom_site_label
_atom_site_type_symbol
_atom_site_fract_x
_atom_site_fract_y
_atom_site_fract_z
_atom_site_occupancy
${M}1 ${M} 0.333333 0.666667 0.500000 1.0
${Z1}1 ${Z1} 0.666667 0.333333 0.555000 1.0
${Z2}2 ${Z2} 0.666667 0.333333 0.440000 1.0
${A}1 ${A} 0.333333 0.666667 0.625000 1.0
${A}2 ${A} 0.333333 0.666667 0.370000 1.0
${Z1}3 ${Z1} 0.000000 0.000000 0.665000 1.0
${Z2}4 ${Z2} 0.000000 0.000000 0.325000 1.0
`;
  }

  if (proto === "perov_tet" || proto === "perov_cub" || proto === "perov_rhomb") {
    const A = syms[0], B = syms[1] || "Ti", X = syms[2] || "O";
    const a = Number((2.0 * (getPtExtProp(B).rIon + getPtExtProp(X).rIon) / 100).toFixed(4)) || 4.00;
    const isPolar = proto === "perov_tet" || item.polar;
    const c = isPolar ? Number((a * 1.028).toFixed(4)) : a;
    const dz = isPolar ? 0.018 : 0.0;
    return `data_${safeName}
_chemical_name_common '${item.name || item.formula}'
_chemical_formula_sum '${item.formula}'
_cell_length_a ${a}
_cell_length_b ${a}
_cell_length_c ${c}
_cell_angle_alpha 90.0
_cell_angle_beta 90.0
_cell_angle_gamma 90.0
_space_group_IT_number ${isPolar ? 99 : 221}
_symmetry_space_group_name_H-M '${isPolar ? "P 4 m m" : "P m -3 m"}'
loop_
_atom_site_label
_atom_site_type_symbol
_atom_site_fract_x
_atom_site_fract_y
_atom_site_fract_z
_atom_site_occupancy
${A}1 ${A} 0.000000 0.000000 0.000000 1.0
${B}1 ${B} 0.500000 0.500000 ${(0.5 + dz).toFixed(6)} 1.0
${X}1 ${X} 0.500000 0.500000 ${(0.0 - dz).toFixed(6)} 1.0
${X}2 ${X} 0.500000 0.000000 ${(0.5 - dz).toFixed(6)} 1.0
`;
  }

  if (proto === "heusler_half" || proto === "heusler_full") {
    const X = syms[0], Y = syms[1] || "Mn", Z = syms[2] || "Sb";
    const a = Number((2.08 * (r0 + r1 + r2) / 1.35).toFixed(4)) || 5.88;
    const isFull = proto === "heusler_full";
    return `data_${safeName}
_chemical_name_common '${item.name || item.formula}'
_chemical_formula_sum '${item.formula}'
_cell_length_a ${a}
_cell_length_b ${a}
_cell_length_c ${a}
_cell_angle_alpha 90.0
_cell_angle_beta 90.0
_cell_angle_gamma 90.0
_space_group_IT_number ${isFull ? 225 : 216}
_symmetry_space_group_name_H-M '${isFull ? "F m -3 m" : "F -4 3 m"}'
loop_
_atom_site_label
_atom_site_type_symbol
_atom_site_fract_x
_atom_site_fract_y
_atom_site_fract_z
_atom_site_occupancy
${X}1 ${X} 0.250000 0.250000 0.250000 1.0
${isFull ? `${X}2 ${X} 0.750000 0.750000 0.750000 1.0\n` : ""}${Y}1 ${Y} 0.500000 0.500000 0.500000 1.0
${Z}1 ${Z} 0.000000 0.000000 0.000000 1.0
`;
  }

  if (proto === "l10") {
    const a = Number((1.42 * (r0 + r1) * 1.0).toFixed(4)) || 3.85;
    const c = Number((a * 0.96).toFixed(4));
    return `data_${safeName}
_chemical_name_common '${item.name || item.formula}'
_chemical_formula_sum '${item.formula}'
_cell_length_a ${a}
_cell_length_b ${a}
_cell_length_c ${c}
_cell_angle_alpha 90.0
_cell_angle_beta 90.0
_cell_angle_gamma 90.0
_space_group_IT_number 123
_symmetry_space_group_name_H-M 'P 4/m m m'
loop_
_atom_site_label
_atom_site_type_symbol
_atom_site_fract_x
_atom_site_fract_y
_atom_site_fract_z
_atom_site_occupancy
${syms[0]}1 ${syms[0]} 0.000000 0.000000 0.000000 1.0
${syms[1] || syms[0]}1 ${syms[1] || syms[0]} 0.500000 0.500000 0.500000 1.0
`;
  }

  if (proto === "mxene_21" || proto === "cri3" || proto === "fgt") {
    const a = Number((1.98 * (r0 + r1)).toFixed(4)) || 3.15;
    return `data_${safeName}
_chemical_name_common '${item.name || item.formula}'
_chemical_formula_sum '${item.formula}'
_cell_length_a ${a}
_cell_length_b ${a}
_cell_length_c 20.0000
_cell_angle_alpha 90.0
_cell_angle_beta 90.0
_cell_angle_gamma 120.0
_space_group_IT_number 164
_symmetry_space_group_name_H-M 'P -3 m 1'
loop_
_atom_site_label
_atom_site_type_symbol
_atom_site_fract_x
_atom_site_fract_y
_atom_site_fract_z
_atom_site_occupancy
${syms[0]}1 ${syms[0]} 0.333333 0.666667 0.558000 1.0
${syms[0]}2 ${syms[0]} 0.666667 0.333333 0.442000 1.0
${syms[1] || syms[0]}1 ${syms[1] || syms[0]} 0.000000 0.000000 0.500000 1.0
${syms[2] ? `${syms[2]}1 ${syms[2]} 0.333333 0.666667 0.660000 1.0\n${syms[2]}2 ${syms[2]} 0.666667 0.333333 0.340000 1.0` : ""}
`;
  }

  // General Wurtzite / Layered Polar AB or Orthogonal Fallback
  const a = Number((2.2 * (r0 + r1) * 0.72).toFixed(4)) || 3.80;
  const c = Number((a * 1.63).toFixed(4));
  const sites = syms.map((s, idx) => `${s}1 ${s} ${(idx * 0.333333) % 1} ${((idx * 0.666667) % 1).toFixed(6)} ${(0.12 + idx * 0.24).toFixed(6)} 1.0`).join("\n");
  return `data_${safeName}
_chemical_name_common '${item.name || item.formula}'
_chemical_formula_sum '${item.formula}'
_cell_length_a ${a}
_cell_length_b ${a}
_cell_length_c ${c}
_cell_angle_alpha 90.0
_cell_angle_beta 90.0
_cell_angle_gamma ${item.polar || syms.length === 2 ? "120.0" : "90.0"}
_space_group_IT_number ${item.it || 186}
_symmetry_space_group_name_H-M '${item.sg || "P 63 m c"}'
loop_
_atom_site_label
_atom_site_type_symbol
_atom_site_fract_x
_atom_site_fract_y
_atom_site_fract_z
_atom_site_occupancy
${sites}
`;
}

// Combinatorial New Formula Generator based on selected elements + desired property
function generateNovelCandidatesFromBasket() {
  const basket = [...PT_STUDIO_STATE.selectedSymbols];
  const exInput = (document.getElementById("pt-exclude-el")?.value || "").split(/[,;\s]+/).map(s => s.trim()).filter(Boolean);
  const excludeSet = new Set(exInput.map(s => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase()));
  const targetProp = document.getElementById("pt-prop-filter")?.value || "all";
  const targetClass = document.getElementById("pt-class-filter")?.value || "all";
  const symFilter = document.getElementById("pt-sym-filter")?.value || "all";

  // Expand pool intelligently if user picked 0, 1, or 2 elements
  let seeds = basket.filter(s => !excludeSet.has(s) && ELEMENT_BY_SYMBOL[s]);
  if (!seeds.length) {
    if (targetProp === "Ferromagnetic" || targetProp === "High-MAE") seeds = ["Fe", "Cr", "Co", "Ge", "Te", "I"];
    else if (targetProp === "Ferroelectric" || targetProp === "Piezoelectric") seeds = ["Mo", "Si", "N", "P", "Ba", "Ti", "O"];
    else seeds = ["Mo", "W", "Si", "N", "S", "Se"];
  }

  const cations = seeds.filter(s => (ELEMENT_BY_SYMBOL[s]?.en || 2.0) <= 2.25);
  const anions = seeds.filter(s => (ELEMENT_BY_SYMBOL[s]?.en || 1.5) >= 2.0 || ["Si", "Ge", "B", "P", "As", "Sb", "Bi"].includes(s));
  const netFormers = seeds.filter(s => ["Si", "Ge", "Sn", "Al", "Ga", "B"].includes(s));

  const useCations = cations.length ? cations : (seeds.length ? [seeds[0]] : ["Mo", "W", "Cr"]);
  const useAnions = anions.length ? anions : PT_PARTNER_POOLS.anionChalc.filter(x => !excludeSet.has(x));
  const usePnict = seeds.filter(s => ["N", "P", "As", "Sb", "Bi", "C"].includes(s));
  const partnerAnions = useAnions.length ? useAnions : ["S", "Se", "Te", "O"];
  const partnerPnict = usePnict.length ? usePnict : ["N", "P", "As"].filter(x => !excludeSet.has(x));
  const partnerNet = netFormers.length ? netFormers : ["Si", "Ge"].filter(x => !excludeSet.has(x));

  const knownFormulas = new Set(PT_MATERIALS_ATLAS.map(m => m.formula));
  if (typeof STATE !== "undefined" && Array.isArray(STATE.structures)) {
    STATE.structures.forEach(s => { if (s.chemical_formula) knownFormulas.add(s.chemical_formula.replace(/\s+/g, "")); });
  }

  const candMap = new Map();
  const pushCand = (formula, name, family, dim, sg, it, polar, proto, extraNote = "", tolInfo = null) => {
    if (!formula || candMap.has(formula)) return;
    const counts = typeof parseChemicalFormula === "function" ? parseChemicalFormula(formula) : null;
    if (!counts) return;
    const syms = Object.keys(counts);
    if (syms.some(s => excludeSet.has(s))) return;
    // Enforce >= 1 selected seed if user explicitly picked elements
    if (basket.length > 0 && !basket.some(b => counts[b])) return;

    const desc = _ptComputeFormulaDescriptors(counts);
    if (!desc) return;

    // Score match & stability
    let score = 45;
    if (desc.chargeBalanced) score += 26;
    if (desc.dEn >= 0.45 && desc.dEn <= 2.4) score += 10;
    if (tolInfo && Number.isFinite(tolInfo.t)) {
      if (tolInfo.t >= 0.80 && tolInfo.t <= 1.05) score += 16;
      else if (tolInfo.t >= 0.72 && tolInfo.t <= 1.12) score += 6;
      else score -= 18;
    }
    const overlapCount = basket.filter(b => counts[b]).length;
    score += Math.min(18, overlapCount * 6);
    if (polar && (targetProp === "Ferroelectric" || targetProp === "Piezoelectric" || targetProp === "Rashba")) score += 12;
    if (desc.hasMag && (targetProp === "Ferromagnetic" || targetProp === "High-MAE" || targetProp === "Half-Metal")) score += 14;
    if (desc.hasHeavySoc && (targetProp === "High-MAE" || targetProp === "Rashba" || targetProp === "Topological")) score += 10;
    score = Math.max(15, Math.min(99, Math.round(score)));

    const propList = [];
    if (polar) propList.push("Polar / Piezoelectric");
    if (polar && desc.chargeBalanced) propList.push("Ferroelectric Candidate");
    if (desc.hasMag) propList.push(desc.chargeBalanced ? "Magnetic Semicond." : "Itinerant Magnet");
    if (desc.hasHeavySoc) propList.push("Strong SOC / Rashba");
    if (desc.chargeBalanced && desc.dEn > 0.5) propList.push("Semiconductor");
    else if (!desc.chargeBalanced && desc.dEn < 1.2) propList.push("Metallic / Half-Metal");
    if (tolInfo && Number.isFinite(tolInfo.spMu)) propList.push(`Slater-Pauling ${tolInfo.spMu.toFixed(1)} μ_B`);

    const isKnown = knownFormulas.has(formula);
    candMap.set(formula, {
      formula, name, family, dim, sg, it, polar, proto,
      score, isKnown, counts, syms, desc, propList, tolInfo,
      note: extraNote || (desc.chargeBalanced ? `Charge-balanced (${desc.bestOxDesc})` : "Mixed-valence / itinerant alloy")
    });
  };

  // 1) Binary TMD MX2 & Janus MXY
  const chalcs = partnerAnions.filter(x => ["S", "Se", "Te", "O"].includes(x));
  const useCh = chalcs.length ? chalcs : ["S", "Se", "Te"];
  useCations.slice(0, 6).forEach(m => {
    useCh.slice(0, 4).forEach(x => {
      if (m !== x) pushCand(`${m}${x}2`, `2D ${m}${x}₂ Dichalcogenide`, "TMD (MX2)", "2D", "P -6 m 2", 187, false, "tmd_2h", `2H-TMD monolayer with M=${m}, X=${x}`);
    });
    for (let i = 0; i < useCh.length; i++) {
      for (let j = i + 1; j < useCh.length; j++) {
        if (m !== useCh[i] && m !== useCh[j]) {
          pushCand(`${m}${useCh[i]}${useCh[j]}`, `Janus 2D ${m}${useCh[i]}${useCh[j]}`, "Janus Asymmetric", "2D", "P 3 m 1", 156, true, "janus_tmd", "Broken mirror symmetry (out-of-plane dipole, Rashba SOC & d₃₁ piezo)");
        }
      }
    }
  });

  // 2) Septuple-Layer MA2Z4 & Janus MA2Z2Z'2 (like MoSi2N4 / MoSi2N2P2)
  useCations.slice(0, 5).forEach(m => {
    partnerNet.slice(0, 2).forEach(a => {
      partnerPnict.slice(0, 4).forEach(z1 => {
        if (m !== a && a !== z1 && m !== z1) {
          pushCand(`${m}${a}2${z1}4`, `2D ${m}${a}₂${z1}₄ Prototype`, "MA2Z4 Layered Family", "2D", "P -6 m 2", 187, false, "ma2z4", "7-atomic-layer sandwiched honeycomb monolayer");
        }
      });
      for (let i = 0; i < partnerPnict.length; i++) {
        for (let j = i + 1; j < partnerPnict.length; j++) {
          const z1 = partnerPnict[i], z2 = partnerPnict[j];
          if (new Set([m, a, z1, z2]).size === 4) {
            pushCand(`${m}${a}2${z1}2${z2}2`, `Janus ${m}${a}₂${z1}₂${z2}₂`, "Janus Asymmetric", "2D", "P 3 m 1", 156, true, "janus_ma2z4", "Asymmetric top/bottom pnictide sublayers creating switchable polarization & Rashba");
          }
        }
      }
    });
  });

  // 3) Perovskites ABO3 & ABX3 with Goldschmidt t, mu stability evaluation
  const halAndOx = seeds.filter(s => ["O", "F", "Cl", "Br", "I", "S", "Se"].includes(s));
  const perovXPool = halAndOx.length ? halAndOx : ["O", "I", "Br"];
  const perovA = seeds.filter(s => getPtExtProp(s).rIon >= 100);
  const perovAPool = perovA.length ? perovA : ["Ba", "Sr", "Cs"].filter(x => !excludeSet.has(x));
  const perovBPool = useCations.filter(s => getPtExtProp(s).rIon < 105);
  (perovAPool.length ? perovAPool : ["Ba", "Sr"]).slice(0, 4).forEach(A => {
    (perovBPool.length ? perovBPool : ["Ti", "Fe", "Zr"]).slice(0, 4).forEach(B => {
      perovXPool.slice(0, 2).forEach(X => {
        if (A !== B && B !== X && A !== X) {
          const rA = getPtExtProp(A).rIon12, rB = getPtExtProp(B).rIon, rX = getPtExtProp(X).rIon;
          const t = (rA + rX) / (Math.SQRT2 * (rB + rX));
          const mu = rB / rX;
          const polarDist = t >= 1.00 && t <= 1.08;
          pushCand(`${A}${B}${X}3`, `${A}${B}${X}₃ Perovskite`, "Perovskite (ABO3 / ABX3)", "3D", polarDist ? "P 4 m m" : "P m -3 m", polarDist ? 99 : 221, polarDist, polarDist ? "perov_tet" : "perov_cub",
            `Goldschmidt t=${t.toFixed(3)}, μ=${mu.toFixed(2)} (${t >= 0.8 && t <= 1.05 ? "Stable Perovskite" : "Distorted"})`, { t, mu });
        }
      });
    });
  });

  // 4) 2D Magnets MX3 / M2CT2 & Spintronic Heuslers X2YZ / XYZ
  const magTMs = useCations.filter(s => getPtExtProp(s).isMagnetic || ["Mo", "W", "Nb", "Ti"].includes(s));
  const halogs = seeds.filter(s => ["F", "Cl", "Br", "I"].includes(s));
  const useHal = halogs.length ? halogs : ["I", "Br", "Cl"].filter(x => !excludeSet.has(x));
  magTMs.slice(0, 4).forEach(m => {
    useHal.slice(0, 2).forEach(h => {
      pushCand(`${m}${h}3`, `2D ${m}${h}₃ Magnetic Trihalide`, "2D Monolayer / Nanosheet", "2D", "P -3 1 m", 162, false, "cri3", "Honeycomb Heisenberg/Ising 2D magnet prototype");
    });
    if (seeds.includes("C") || targetClass.includes("MXene")) {
      const term = partnerAnions.find(x => ["O", "F", "Cl"].includes(x)) || "O";
      pushCand(`${m}2C${term}2`, `2D ${m}₂C${term}₂ MXene`, "MXene (Mn+1XnTx)", "2D", "P -3 m 1", 164, false, "mxene_21", "Surface-functionalized 2D carbide MXene");
    }
  });

  if (useCations.length >= 2) {
    const mainPool = [...new Set([...partnerNet, ...partnerPnict, "Sn", "Sb", "Al", "Si", "Ge"].filter(x => !excludeSet.has(x)))];
    for (let i = 0; i < Math.min(3, useCations.length); i++) {
      for (let j = i + 1; j < Math.min(4, useCations.length); j++) {
        mainPool.slice(0, 3).forEach(Z => {
          const X = useCations[i], Y = useCations[j];
          if (new Set([X, Y, Z]).size === 3) {
            const nvFull = 2 * getPtExtProp(X).val + getPtExtProp(Y).val + getPtExtProp(Z).val;
            const nvHalf = getPtExtProp(X).val + getPtExtProp(Y).val + getPtExtProp(Z).val;
            const spFull = Math.abs(nvFull - 24);
            const spHalf = Math.abs(nvHalf - 18);
            pushCand(`${X}2${Y}${Z}`, `${X}₂${Y}${Z} Full-Heusler`, "Heusler / Intermetallic", "3D", "F m -3 m", 225, false, "heusler_full",
              `Slater-Pauling M = |N_v − 24| = ${spFull.toFixed(1)} μ_B/f.u. (N_v=${nvFull})`, { spMu: spFull });
            pushCand(`${X}${Y}${Z}`, `${X}${Y}${Z} Half-Heusler`, "Heusler / Intermetallic", "3D", "F -4 3 m", 216, true, "heusler_half",
              `Non-centrosymmetric C1b; N_v=${nvHalf} → M ≈ ${spHalf.toFixed(1)} μ_B/f.u.`, { spMu: spHalf });
          }
        });
      }
    }
  }

  // Filter generated candidates by user filters
  let results = [...candMap.values()];
  if (targetClass !== "all") {
    results = results.filter(c => c.family.toLowerCase().includes(targetClass.toLowerCase().split(" ")[0]));
  }
  if (symFilter === "polar") results = results.filter(c => c.polar);
  else if (symFilter === "centro") results = results.filter(c => !c.polar);

  if (targetProp !== "all") {
    const pLow = targetProp.toLowerCase();
    const matched = results.filter(c =>
      c.propList.some(p => p.toLowerCase().includes(pLow.split(" ")[0])) ||
      (pLow.includes("ferroelectric") && c.polar) ||
      (pLow.includes("piezo") && c.polar) ||
      (pLow.includes("ferromag") && c.desc.hasMag) ||
      (pLow.includes("mae") && (c.desc.hasMag || c.desc.hasHeavySoc)) ||
      (pLow.includes("rashba") && (c.polar || c.desc.hasHeavySoc)) ||
      (pLow.includes("semi") && c.desc.chargeBalanced)
    );
    if (matched.length) results = matched;
  }

  results.sort((a, b) => (b.score - a.score) || (Number(a.isKnown) - Number(b.isKnown)));
  return results.slice(0, 36);
}

// ============================================================================
// Periodic Table Controls: Sub-Tabs, Heatmaps, Multi-Select Basket & Search
// ============================================================================

function switchToolkitSubTab(subId, btnEl) {
  PT_STUDIO_STATE.activeSubTab = subId || "discover";
  const root = document.getElementById("tab-toolkit");
  if (!root) return;
  root.querySelectorAll(".tk-subtab-btn").forEach(b => {
    b.classList.toggle("active", b.dataset.tkSub === PT_STUDIO_STATE.activeSubTab);
  });
  if (btnEl) btnEl.classList.add("active");
  root.querySelectorAll(".tk-subpane").forEach(p => {
    p.style.display = p.id === `tk-sub-${PT_STUDIO_STATE.activeSubTab}` ? "block" : "none";
  });
  if (PT_STUDIO_STATE.activeSubTab === "discover") runMaterialsDiscovery();
  if (PT_STUDIO_STATE.activeSubTab === "dft") {
    updateDftUnitMatrix("ev");
    updateEfieldMatrix("va");
    updateMaeUnitMatrix();
    updateCrystalBuilder();
    updateBondAndPerovskiteCalc();
    updateMagneticSpinEstimator();
  }
}
window.switchToolkitSubTab = switchToolkitSubTab;

function switchFinderViewMode(mode, btnEl) {
  PT_STUDIO_STATE.finderView = mode === "novel" ? "novel" : "atlas";
  document.querySelectorAll(".pt-finder-mode-btn").forEach(b => {
    b.classList.toggle("active", b.dataset.finderMode === PT_STUDIO_STATE.finderView);
  });
  if (btnEl) btnEl.classList.add("active");
  runMaterialsDiscovery();
}
window.switchFinderViewMode = switchFinderViewMode;

function togglePtMultiSelectMode() {
  PT_STUDIO_STATE.multiSelectMode = !PT_STUDIO_STATE.multiSelectMode;
  const btn = document.getElementById("pt-multiselect-btn");
  if (btn) {
    btn.classList.toggle("active", PT_STUDIO_STATE.multiSelectMode);
    btn.textContent = PT_STUDIO_STATE.multiSelectMode ? "✓ Multi-Select: ON" : "🎯 Multi-Select Mode";
  }
}
window.togglePtMultiSelectMode = togglePtMultiSelectMode;

function handlePtCellClick(atomicNumber, evt) {
  if (typeof ELEMENTS_DATA === "undefined") return;
  const el = ELEMENTS_DATA.find(x => x.n === atomicNumber);
  if (!el) return;
  if (PT_STUDIO_STATE.multiSelectMode || (evt && (evt.ctrlKey || evt.metaKey || evt.shiftKey))) {
    toggleElementInBasket(el.s);
  }
  if (typeof inspectElement === "function") inspectElement(atomicNumber);
}
window.handlePtCellClick = handlePtCellClick;

function toggleElementInBasket(sym) {
  const s = String(sym || "").trim();
  if (!s) return;
  const idx = PT_STUDIO_STATE.selectedSymbols.indexOf(s);
  if (idx >= 0) PT_STUDIO_STATE.selectedSymbols.splice(idx, 1);
  else PT_STUDIO_STATE.selectedSymbols.push(s);
  renderPtBasketAndHighlights();
  if (typeof inspectElement === "function" && typeof STATE !== "undefined" && STATE.selectedElement) {
    enhanceElementInspector(STATE.selectedElement);
  }
  runMaterialsDiscovery();
}
window.toggleElementInBasket = toggleElementInBasket;

function ptQuickPickGroup(key) {
  const presets = {
    tm3d: ["Cr", "Mn", "Fe", "Co", "Ni"],
    chalc: ["S", "Se", "Te"],
    pnict: ["N", "P", "As", "Sb"],
    heavy_soc: ["W", "Pt", "Bi", "Te", "I"],
    janus_demo: ["Mo", "Si", "N", "P"],
    perov_demo: ["Ba", "Bi", "Ti", "Fe", "O"],
    clear: []
  };
  if (key === "clear") PT_STUDIO_STATE.selectedSymbols = [];
  else if (presets[key]) {
    // Union or set cleanly
    PT_STUDIO_STATE.selectedSymbols = [...presets[key]];
  }
  renderPtBasketAndHighlights();
  runMaterialsDiscovery();
}
window.ptQuickPickGroup = ptQuickPickGroup;

function findMaterialsWithElement(sym) {
  if (!PT_STUDIO_STATE.selectedSymbols.includes(sym)) {
    PT_STUDIO_STATE.selectedSymbols.push(sym);
  }
  const modeEl = document.getElementById("pt-el-mode");
  if (modeEl && PT_STUDIO_STATE.selectedSymbols.length === 1) modeEl.value = "all_selected";
  switchToolkitSubTab("discover");
  renderPtBasketAndHighlights();
  runMaterialsDiscovery();
  document.getElementById("tk-sub-discover")?.scrollIntoView({ behavior: "smooth", block: "start" });
}
window.findMaterialsWithElement = findMaterialsWithElement;

function onPtSearchInput(val) {
  PT_STUDIO_STATE.searchQuery = String(val || "").trim().toLowerCase();
  applyPtGridOverlays();
}
window.onPtSearchInput = onPtSearchInput;

function onPtHeatmapChange(mode) {
  PT_STUDIO_STATE.heatmapMode = mode || "family";
  const sel = document.getElementById("pt-heatmap-select");
  if (sel && sel.value !== PT_STUDIO_STATE.heatmapMode) sel.value = PT_STUDIO_STATE.heatmapMode;
  applyPtGridOverlays();
}
window.onPtHeatmapChange = onPtHeatmapChange;

function _ptInterpolateHeatmap(t) {
  const c = Math.max(0, Math.min(1, t));
  // Cool sky-cream -> warm amber -> deep vermilion
  const r = Math.round(239 - c * 19 + (1 - Math.abs(c - 0.5) * 2) * 16);
  const g = Math.round(246 - c * 155);
  const b = Math.round(255 - c * 215);
  return { bg: `rgb(${r},${g},${b})`, fg: c > 0.65 ? "#ffffff" : "#0f172a" };
}

function applyPtGridOverlays() {
  const grid = document.getElementById("periodic-table-grid");
  if (!grid || typeof ELEMENTS_DATA === "undefined") return;
  const q = PT_STUDIO_STATE.searchQuery;
  const mode = PT_STUDIO_STATE.heatmapMode;
  const selSet = new Set(PT_STUDIO_STATE.selectedSymbols);
  const legendBox = document.getElementById("pt-heatmap-legend");

  const modeMeta = {
    family: { text: "Chemical Family View — Click any tile to inspect, Ctrl+Click (or enable Multi-Select) to add to Material Discovery.", bar: "" },
    en:     { min: 0.7, max: 3.98, unit: "χ (Pauling)", get: e => e.en },
    radius: { min: 28,  max: 250,  unit: "pm (Covalent r)", get: e => getPtExtProp(e.s).rCov },
    mass:   { min: 1,   max: 244,  unit: "g/mol", get: e => e.m },
    mp:     { min: -270, max: 3550, unit: "°C (Melting Pt)", get: e => e.mp },
    mag:    { text: "Spin-Bearing Elements Highlighted: 3d Transition Metals (Cr–Ni) & 4f Rare Earths.", bar: "" },
    soc:    { text: "Strong Spin–Orbit Coupling Elements Highlighted (Heavy p/d block Z ≥ 50).", bar: "" }
  };

  if (legendBox) {
    const mm = modeMeta[mode] || modeMeta.family;
    if (Number.isFinite(mm.min)) {
      legendBox.innerHTML = `<span style="font-weight:700;">Heatmap: ${escapeHtml(mm.unit)}</span>
        <span style="font-size:10.5px; color:#64748b;">${mm.min}</span>
        <span class="pt-heat-bar"></span>
        <span style="font-size:10.5px; color:#64748b;">${mm.max}</span>`;
    } else {
      legendBox.textContent = mm.text;
    }
  }

  grid.querySelectorAll(".pt-cell[data-sym]").forEach(cell => {
    const sym = cell.dataset.sym;
    const z = parseInt(cell.dataset.z, 10);
    const el = ELEMENTS_DATA.find(x => x.n === z);
    if (!el) return;
    const ex = getPtExtProp(sym);

    cell.classList.toggle("pt-cell-selected", selSet.has(sym));
    const exactSymMatch = q && ELEMENTS_DATA.some(e => e.s.toLowerCase() === q);
    const matchesQ = !q || (exactSymMatch
      ? (el.s.toLowerCase() === q || el.name.toLowerCase().startsWith(q))
      : (el.s.toLowerCase().includes(q) || el.name.toLowerCase().includes(q) || String(el.n) === q || el.cat.toLowerCase().includes(q) || el.crys.toLowerCase().includes(q)));
    cell.classList.toggle("pt-cell-dim", Boolean(q && !matchesQ));

    // Reset inline heatmap overrides first
    cell.style.background = "";
    cell.style.color = "";
    const enSpan = cell.querySelector(".pt-en");

    if (mode === "mag") {
      if (ex.isMagnetic) {
        cell.style.background = "linear-gradient(135deg, #fee2e2, #fecaca)";
        cell.style.color = "#991b1b";
      } else {
        cell.style.background = "#f8fafc";
        cell.style.color = "#94a3b8";
      }
      if (enSpan) enSpan.textContent = ex.isMagnetic ? "Spin" : `${ex.val}e`;
    } else if (mode === "soc") {
      if (ex.isHeavySoc) {
        cell.style.background = "linear-gradient(135deg, #ede9fe, #ddd6fe)";
        cell.style.color = "#5b21b6";
      } else {
        cell.style.background = "#f8fafc";
        cell.style.color = "#94a3b8";
      }
      if (enSpan) enSpan.textContent = ex.isHeavySoc ? `Z${el.n}` : (el.en !== null ? el.en.toFixed(1) : "-");
    } else if (modeMeta[mode] && Number.isFinite(modeMeta[mode].min)) {
      const mm = modeMeta[mode];
      const v = mm.get(el);
      if (v === null || !Number.isFinite(v)) {
        cell.style.background = "#f1f5f9";
        cell.style.color = "#64748b";
        if (enSpan) enSpan.textContent = "—";
      } else {
        const t = (v - mm.min) / Math.max(1e-6, mm.max - mm.min);
        const col = _ptInterpolateHeatmap(t);
        cell.style.background = col.bg;
        cell.style.color = col.fg;
        if (enSpan) enSpan.textContent = mode === "radius" ? `${Math.round(v)}` : (Math.abs(v) >= 100 ? `${Math.round(v)}` : v.toFixed(1));
      }
    } else {
      if (enSpan) enSpan.textContent = el.en !== null ? el.en.toFixed(1) : "-";
    }
  });
}

function renderPtBasketAndHighlights() {
  applyPtGridOverlays();
  const tray = document.getElementById("pt-basket-chips");
  if (!tray) return;
  if (!PT_STUDIO_STATE.selectedSymbols.length) {
    tray.innerHTML = `<span style="font-size:11.5px; color:#64748b;">No elements selected — showing broad functional materials (Ctrl+Click any element above to filter).</span>`;
    return;
  }
  tray.innerHTML = PT_STUDIO_STATE.selectedSymbols.map(s => `
    <span class="pt-el-chip" title="Remove ${escapeHtml(s)} from Discovery Query">
      <strong>${escapeHtml(s)}</strong>
      <button type="button" onclick="toggleElementInBasket('${escapeHtml(s)}')">✕</button>
    </span>
  `).join("");
}

function enhanceElementInspector(el) {
  const box = document.getElementById("element-inspector");
  if (!box || !el) return;
  const ex = getPtExtProp(el.s);
  const inBasket = PT_STUDIO_STATE.selectedSymbols.includes(el.s);

  // Cleanly append enriched radius / SOC badges & quick discovery controls if not duplicated
  let extraEl = box.querySelector(".pt-inspector-extras");
  if (!extraEl) {
    extraEl = document.createElement("div");
    extraEl.className = "pt-inspector-extras";
    box.appendChild(extraEl);
  }
  extraEl.innerHTML = `
    <div style="display:flex; gap:10px; flex-wrap:wrap; align-items:center; width:100%; border-top:1px dashed #cbd5e1; padding-top:10px; margin-top:4px; justify-content:space-between;">
      <div style="display:flex; gap:8px; flex-wrap:wrap; font-size:12px; color:#334155;">
        <span><strong>Covalent r:</strong> ${ex.rCov} pm</span>
        <span>•</span>
        <span><strong>Ionic r:</strong> ${ex.rIon} pm</span>
        <span>•</span>
        <span><strong>Valence e⁻:</strong> ${ex.val}</span>
        ${ex.isMagnetic ? `<span class="badge badge-amber" style="font-size:10.5px;">🧲 Spin-Bearing</span>` : ""}
        ${ex.isHeavySoc ? `<span class="badge badge-purple" style="font-size:10.5px; background:#ede9fe; color:#5b21b6; border-color:#ddd6fe;">⚡ Strong SOC (Z=${el.n})</span>` : ""}
      </div>
      <div style="display:flex; gap:6px; flex-wrap:wrap;">
        <button type="button" class="btn btn-outline btn-sm ${inBasket ? "pt-btn-active" : ""}" onclick="toggleElementInBasket('${escapeHtml(el.s)}')">
          ${inBasket ? `✓ ${el.s} in Basket` : `+ Add ${el.s} to Discovery`}
        </button>
        <button type="button" class="btn btn-outline btn-sm" style="border-color:#0f766e; color:#0f766e;" onclick="findMaterialsWithElement('${escapeHtml(el.s)}')">
          🔍 Discover Materials with ${escapeHtml(el.s)}
        </button>
      </div>
    </div>
  `;
}
window.enhanceElementInspector = enhanceElementInspector;

// ============================================================================
// Discovery Search Execution & Cross-Tab Actions (3D Viewer, XRD, CIF, Calc)
// ============================================================================

function _ptFormatFormulaHtml(raw) {
  return escapeHtml(String(raw || "")).replace(/(\d+(?:\.\d+)?)/g, "<sub>$1</sub>");
}

function runMaterialsDiscovery() {
  const outEl = document.getElementById("pt-discovery-results");
  const countBadge = document.getElementById("pt-discovery-count");
  if (!outEl) return;

  const basket = PT_STUDIO_STATE.selectedSymbols;
  const elMode = document.getElementById("pt-el-mode")?.value || "any_selected";
  const exInput = (document.getElementById("pt-exclude-el")?.value || "").split(/[,;\s]+/).map(s => s.trim().toLowerCase()).filter(Boolean);
  const kw = (document.getElementById("pt-search-text")?.value || "").trim().toLowerCase();
  const classF = document.getElementById("pt-class-filter")?.value || "all";
  const propF = document.getElementById("pt-prop-filter")?.value || "all";
  const dimF = document.getElementById("pt-dim-filter")?.value || "all";
  const symF = document.getElementById("pt-sym-filter")?.value || "all";
  const egF = document.getElementById("pt-eg-filter")?.value || "all";

  if (PT_STUDIO_STATE.finderView === "novel") {
    const cands = generateNovelCandidatesFromBasket();
    if (countBadge) countBadge.textContent = `${cands.length} candidate${cands.length === 1 ? "" : "s"}`;
    if (!cands.length) {
      outEl.innerHTML = `<div class="pt-empty-state">No new candidate compositions matched those constraints. Try clearing Exclude Elements or broadening Family/Symmetry filters.</div>`;
      return;
    }
    outEl.innerHTML = cands.map((c, idx) => {
      const payloadAttr = encodeURIComponent(JSON.stringify({ formula: c.formula, name: c.name, sg: c.sg, it: c.it, polar: c.polar, proto: c.proto }));
      return `
        <div class="pt-mat-card ${c.isKnown ? "" : "pt-mat-novel"}">
          <div class="pt-mat-top">
            <div>
              <div class="pt-mat-formula">${_ptFormatFormulaHtml(c.formula)}</div>
              <div class="pt-mat-name">${escapeHtml(c.name)}</div>
            </div>
            <div style="text-align:right;">
              <span class="badge ${c.isKnown ? "badge-slate" : "badge-amber"}" style="font-size:10.5px;">
                ${c.isKnown ? "Reference Known" : "✨ Novel Candidate"}
              </span>
              <div style="font-size:11px; font-weight:800; color:#0f766e; margin-top:3px;">Fit Score: ${c.score}%</div>
            </div>
          </div>
          <div class="pt-score-bar"><div class="pt-score-fill" style="width:${c.score}%; background:${c.score >= 80 ? "#0f766e" : (c.score >= 60 ? "#d97706" : "#64748b")};"></div></div>
          <div class="pt-mat-meta">
            <span><strong>${escapeHtml(c.dim)}</strong> · <code>${escapeHtml(c.sg)}</code> (#${c.it})</span>
            <span>${c.polar ? '<span style="color:#be185d; font-weight:700;">Polar (NCS)</span>' : "Centrosymmetric"}</span>
            <span>${c.desc.chargeBalanced ? '<span style="color:#047857; font-weight:700;">Charge Balanced ✓</span>' : "Metallic / Mixed-Val."}</span>
          </div>
          <div class="pt-mat-stats">
            <span>Δχ = ${c.desc.dEn.toFixed(2)} (${c.desc.ionicity.toFixed(0)}% ionic)</span>
            <span>VEC = ${c.desc.vec.toFixed(2)} e⁻/at</span>
            <span>M = ${c.desc.mass.toFixed(1)} g/mol</span>
          </div>
          <div class="pt-mat-tags">
            ${c.propList.slice(0, 4).map(p => `<span class="pt-prop-tag">${escapeHtml(p)}</span>`).join("")}
          </div>
          <div class="pt-mat-note">${escapeHtml(c.note)}</div>
          <div class="pt-mat-actions">
            <button type="button" class="btn btn-outline btn-sm" onclick="ptSendToCastepStudio(decodeURIComponent('${payloadAttr}'))">⚡ Build 3D</button>
            <button type="button" class="btn btn-outline btn-sm" onclick="ptSendToXrd(decodeURIComponent('${payloadAttr}'))">📡 Sim XRD</button>
            <button type="button" class="btn btn-outline btn-sm" onclick="setQuickFormula('${escapeHtml(c.formula)}', 2.0); switchToolkitSubTab('stoich')">⚖️ Weigh</button>
            <button type="button" class="btn btn-outline btn-sm" onclick="ptDownloadPrototypeCif(decodeURIComponent('${payloadAttr}'))">💾 .CIF</button>
          </div>
        </div>
      `;
    }).join("");
    return;
  }

  // Combined Atlas + Live Site Database (STATE.structures)
  const dbRows = [];
  if (typeof STATE !== "undefined" && Array.isArray(STATE.structures)) {
    STATE.structures.forEach(s => {
      const f = (s.chemical_formula || s.formula || s.name || "").replace(/\s+/g, "");
      if (!f) return;
      const sgStr = s.space_group || "P 1";
      const isPolar = /P\s*3\s*m\s*1|P\s*4\s*m\s*m|P\s*63\s*m\s*c|R\s*3\s*m|R\s*3\s*c|P\s*m\s*n\s*21|C\s*c|F\s*-4\s*3\s*m|P\s*1\b/i.test(sgStr);
      const is2d = Number(s.c) > 15 || /2D|Janus|Mo2Si|MoSi/i.test(`${s.name || ""} ${s.crystal_system || ""}`);
      const props = [];
      if (Number(s.bandgap_ev) > 0.05) props.push("Semiconductor"); else props.push("Metal");
      if (Number(s.bandgap_ev) >= 3.0) props.push("Wide-Bandgap");
      if (isPolar) props.push("Polar", "Piezoelectric", "Ferroelectric");
      if (/janus/i.test(s.name || "")) props.push("Rashba");
      dbRows.push({
        source: "site",
        structId: s.id,
        formula: f,
        name: s.name || f,
        family: /janus|Mo2Si|MoSi/i.test(`${s.name} ${f}`) ? "Janus / MA2Z4" : (s.crystal_system || "Crystal DB"),
        dim: is2d ? "2D" : "3D",
        sg: sgStr,
        it: Number(s.space_group_it) || 1,
        polar: isPolar,
        eg: Number(s.bandgap_ev) || 0,
        props,
        note: `${s.dft_code || "DFT"} · ${s.dft_functional || "PBE"} (${s.project_folder || "Website DB"})`,
        rawCif: s.cif_content || s.raw_cif || ""
      });
    });
  }

  const allItems = [
    ...dbRows,
    ...PT_MATERIALS_ATLAS.map(m => ({ ...m, source: "atlas" }))
  ];

  const filtered = allItems.filter(item => {
    let counts = {};
    try { counts = typeof parseChemicalFormula === "function" ? parseChemicalFormula(item.formula) : {}; } catch {}
    const syms = Object.keys(counts);
    const symsLow = syms.map(x => x.toLowerCase());
    if (exInput.length && symsLow.some(s => exInput.includes(s))) return false;

    if (basket.length && elMode !== "ignore") {
      if (elMode === "all_selected" && !basket.every(b => counts[b])) return false;
      if (elMode === "any_selected" && !basket.some(b => counts[b])) return false;
      if (elMode === "exact_subset" && !(syms.length > 0 && syms.every(s => basket.includes(s)))) return false;
    }

    if (kw) {
      const hay = `${item.formula} ${item.name} ${item.family} ${item.sg} ${item.props.join(" ")} ${item.note}`.toLowerCase();
      if (!hay.includes(kw)) return false;
    }
    if (classF !== "all") {
      const cfKey = classF.toLowerCase().split(" ")[0];
      if (!`${item.family} ${item.name}`.toLowerCase().includes(cfKey)) return false;
    }
    if (propF !== "all") {
      const pfKey = propF.toLowerCase().split(" ")[0];
      if (!item.props.some(p => p.toLowerCase().includes(pfKey)) && !item.note.toLowerCase().includes(pfKey)) return false;
    }
    if (dimF !== "all" && item.dim !== dimF) return false;
    if (symF === "polar" && !item.polar) return false;
    if (symF === "centro" && item.polar) return false;
    if (egF === "metal" && item.eg > 0.05) return false;
    if (egF === "narrow" && (item.eg <= 0.05 || item.eg > 1.5)) return false;
    if (egF === "visible" && (item.eg <= 1.5 || item.eg > 3.2)) return false;
    if (egF === "wide" && item.eg <= 3.2) return false;
    return true;
  });

  if (countBadge) countBadge.textContent = `${filtered.length} match${filtered.length === 1 ? "" : "es"}`;
  if (!filtered.length) {
    outEl.innerHTML = `<div class="pt-empty-state">
      No saved or reference structures matched your current element basket (${escapeHtml(elMode.replace("_", " "))}).
      <div style="margin-top:8px;">
        <button type="button" class="btn btn-primary btn-sm" onclick="switchFinderViewMode('novel')">🧬 Generate New Candidate Formulas from Basket</button>
      </div>
    </div>`;
    return;
  }

  outEl.innerHTML = filtered.slice(0, 48).map(item => {
    let counts = {};
    try { counts = typeof parseChemicalFormula === "function" ? parseChemicalFormula(item.formula) : {}; } catch {}
    const desc = _ptComputeFormulaDescriptors(counts) || { dEn: 0, ionicity: 0, vec: 0, mass: 0 };
    const payloadAttr = encodeURIComponent(JSON.stringify({
      structId: item.structId || null, formula: item.formula, name: item.name,
      sg: item.sg, it: item.it, polar: item.polar, proto: item.proto, rawCif: item.rawCif || ""
    }));
    return `
      <div class="pt-mat-card ${item.source === "site" ? "pt-mat-sitedb" : ""}">
        <div class="pt-mat-top">
          <div>
            <div class="pt-mat-formula">${_ptFormatFormulaHtml(item.formula)}</div>
            <div class="pt-mat-name">${escapeHtml(item.name)}</div>
          </div>
          <span class="badge ${item.source === "site" ? "badge-amber" : "badge-slate"}" style="font-size:10.5px;">
            ${item.source === "site" ? "🗄️ Site DB" : "📘 Ref Atlas"}
          </span>
        </div>
        <div class="pt-mat-meta">
          <span><strong>${escapeHtml(item.dim)}</strong> · <code>${escapeHtml(item.sg)}</code> (#${item.it})</span>
          <span>${item.polar ? '<span style="color:#be185d; font-weight:700;">Polar (NCS)</span>' : "Centrosym."}</span>
          <span><strong>E_g:</strong> ${item.eg > 0 ? `${Number(item.eg).toFixed(2)} eV` : "Metallic"}</span>
        </div>
        <div class="pt-mat-stats">
          <span>Δχ = ${desc.dEn.toFixed(2)} (${desc.ionicity.toFixed(0)}% ionic)</span>
          <span>M = ${desc.mass.toFixed(1)} g/mol</span>
        </div>
        <div class="pt-mat-tags">
          ${item.props.slice(0, 4).map(p => `<span class="pt-prop-tag">${escapeHtml(p)}</span>`).join("")}
        </div>
        <div class="pt-mat-note">${escapeHtml(item.note)}</div>
        <div class="pt-mat-actions">
          <button type="button" class="btn btn-outline btn-sm" onclick="ptSendToCastepStudio(decodeURIComponent('${payloadAttr}'))">⚡ Open 3D</button>
          <button type="button" class="btn btn-outline btn-sm" onclick="ptSendToXrd(decodeURIComponent('${payloadAttr}'))">📡 Sim XRD</button>
          <button type="button" class="btn btn-outline btn-sm" onclick="setQuickFormula('${escapeHtml(item.formula)}', 2.0); switchToolkitSubTab('stoich')">⚖️ Weigh</button>
          <button type="button" class="btn btn-outline btn-sm" onclick="ptDownloadPrototypeCif(decodeURIComponent('${payloadAttr}'))">💾 .CIF</button>
        </div>
      </div>
    `;
  }).join("");
}
window.runMaterialsDiscovery = runMaterialsDiscovery;

function _ptResolveCifFromPayload(jsonStr) {
  const item = typeof jsonStr === "string" ? JSON.parse(jsonStr) : jsonStr;
  if (item.structId && typeof STATE !== "undefined" && Array.isArray(STATE.structures)) {
    const found = STATE.structures.find(x => Number(x.id) === Number(item.structId));
    if (found && (found.cif_content || found.raw_cif)) {
      return { item, cif: found.cif_content || found.raw_cif, foundStruct: found };
    }
  }
  const cif = item.rawCif || _ptBuildPrototypeCif(item);
  return { item, cif, foundStruct: null };
}

function ptSendToCastepStudio(jsonStr) {
  const { item, cif, foundStruct } = _ptResolveCifFromPayload(jsonStr);
  if (foundStruct && typeof openStructureInCastepStudio === "function") {
    openStructureInCastepStudio(foundStruct.id);
    return;
  }
  if (typeof switchTab === "function") switchTab("castep");
  if (typeof parseCifFullCrystal === "function" && typeof buildCastepStructureFromParsedCif === "function") {
    const parsed = parseCifFullCrystal(cif, `${item.formula}.cif`);
    const built = buildCastepStructureFromParsedCif(parsed, item.name || item.formula);
    if (typeof CASTEP_STUDIO_STATE !== "undefined") {
      CASTEP_STUDIO_STATE.structure = built;
      CASTEP_STUDIO_STATE.originalStructureBackup = JSON.parse(JSON.stringify(built));
      if (typeof afterCastepStructureModified === "function") {
        afterCastepStructureModified(`Loaded prototype "${item.formula}" (${built.spaceGroup}) into 3D Structure Builder!`, true);
      }
    }
  }
}
window.ptSendToCastepStudio = ptSendToCastepStudio;

function ptSendToXrd(jsonStr) {
  const { item, cif } = _ptResolveCifFromPayload(jsonStr);
  if (typeof switchTab === "function") switchTab("xrd");
  if (typeof window.importXrdFromCifText === "function") {
    window.importXrdFromCifText(item.name || item.formula, cif);
  }
}
window.ptSendToXrd = ptSendToXrd;

function ptDownloadPrototypeCif(jsonStr) {
  const { item, cif } = _ptResolveCifFromPayload(jsonStr);
  const blob = new Blob([cif], { type: "chemical/x-cif;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `${(item.formula || "crystal").replace(/[^A-Za-z0-9_]/g, "")}_prototype.cif`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
window.ptDownloadPrototypeCif = ptDownloadPrototypeCif;

// Optional Online OPTIMADE / COD Lookup (Progressive Enhancement)
async function queryOnlineOptimadeCod() {
  const statusEl = document.getElementById("pt-cod-status");
  const basket = PT_STUDIO_STATE.selectedSymbols;
  if (!basket.length) {
    if (statusEl) statusEl.textContent = "Pick at least 1–2 elements in the Periodic Table first to query COD OPTIMADE.";
    return;
  }
  const elQuery = basket.slice(0, 4).map(s => `"${s}"`).join(",");
  const url = `https://www.crystallography.net/cod/optimade/v1/structures?filter=elements%20HAS%20ALL%20${encodeURIComponent(elQuery)}&page_limit=12`;
  if (statusEl) statusEl.innerHTML = `⏳ Querying Crystallography Open Database (COD OPTIMADE) for <code>${basket.slice(0, 4).join("+")}</code>...`;
  try {
    const resp = await fetch(url);
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const data = await resp.json();
    const list = Array.isArray(data?.data) ? data.data : [];
    if (!list.length) {
      if (statusEl) statusEl.textContent = `No COD entries found containing all of: ${basket.slice(0, 4).join(", ")}.`;
      return;
    }
    const linksHtml = list.slice(0, 8).map(r => {
      const f = r.attributes?.chemical_formula_reduced || r.attributes?.chemical_formula_descriptive || "COD";
      const sg = r.attributes?.space_group_symbol || r.attributes?.nperiodic_dimensions ? `${r.attributes.nperiodic_dimensions}D` : "";
      const codUrl = `https://www.crystallography.net/cod/${encodeURIComponent(r.id)}.html`;
      return `<a href="${codUrl}" target="_blank" rel="noopener" class="pt-cod-pill">COD #${escapeHtml(r.id)}: <strong>${escapeHtml(f)}</strong> ${sg ? `(${escapeHtml(sg)})` : ""} ↗</a>`;
    }).join(" ");
    if (statusEl) statusEl.innerHTML = `<div style="margin-bottom:4px; font-weight:700; color:#047857;">🌐 Live COD OPTIMADE Matches (${list.length} returned):</div><div style="display:flex; flex-wrap:wrap; gap:6px;">${linksHtml}</div>`;
  } catch (err) {
    if (statusEl) statusEl.textContent = `Live COD OPTIMADE query unavailable in current network/CORS environment (${err.message}). Built-in Reference Atlas & Novel Generator remain active offline.`;
  }
}
window.queryOnlineOptimadeCod = queryOnlineOptimadeCod;

// ============================================================================
// Modern Physics, DFT, Crystal, Strain, Goldschmidt & Magnetism Calculators
// ============================================================================

function updateDftUnitMatrix(src) {
  const num = id => parseFloat(document.getElementById(id)?.value);
  let ev = 1.0;
  if (src === "ev") ev = num("dft-u-ev");
  else if (src === "ha") ev = num("dft-u-ha") * 27.211386245988;
  else if (src === "ry") ev = num("dft-u-ry") * 13.605693122994;
  else if (src === "kj") ev = num("dft-u-kj") / 96.48533212;
  else if (src === "kcal") ev = num("dft-u-kcal") / 23.06054783;
  else if (src === "mev") ev = num("dft-u-mev") / 1000.0;
  if (!Number.isFinite(ev)) return;
  const set = (id, v, d = 6) => {
    const el = document.getElementById(id);
    if (el && id !== `dft-u-${src}`) el.value = Number(v.toFixed(d));
  };
  set("dft-u-ev", ev, 6);
  set("dft-u-mev", ev * 1000, 3);
  set("dft-u-ha", ev / 27.211386245988, 6);
  set("dft-u-ry", ev / 13.605693122994, 6);
  set("dft-u-kj", ev * 96.48533212, 3);
  set("dft-u-kcal", ev * 23.06054783, 3);
}
window.updateDftUnitMatrix = updateDftUnitMatrix;

function updateEfieldMatrix(src) {
  const num = id => parseFloat(document.getElementById(id)?.value);
  let va = 1.0;
  if (src === "va") va = num("dft-ef-va");
  else if (src === "vnm") va = num("dft-ef-vnm") * 0.1;
  else if (src === "mvcm") va = num("dft-ef-mvcm") * 0.01;
  if (!Number.isFinite(va)) return;
  const set = (id, v, d = 4) => {
    const el = document.getElementById(id);
    if (el && id !== `dft-ef-${src}`) el.value = Number(v.toFixed(d));
  };
  set("dft-ef-va", va, 4);
  set("dft-ef-vnm", va * 10.0, 3);
  set("dft-ef-mvcm", va * 100.0, 2);
}
window.updateEfieldMatrix = updateEfieldMatrix;

function updateMaeUnitMatrix() {
  const maeMev = parseFloat(document.getElementById("dft-mae-mev")?.value) || 0;
  const areaA2 = Math.max(1e-4, parseFloat(document.getElementById("dft-mae-area")?.value) || 12.5);
  const thickNm = Math.max(1e-4, parseFloat(document.getElementById("dft-mae-thick")?.value) || 0.7);
  const tempK = Math.max(1, parseFloat(document.getElementById("dft-mae-temp")?.value) || 300);

  const eJ = maeMev * 1e-3 * 1.602176634e-19;
  const ksMjM2 = (eJ / (areaA2 * 1e-20)) * 1e3; // mJ/m^2 == erg/cm^2
  const kvKjM3 = (eJ / (areaA2 * 1e-20 * thickNm * 1e-9)) * 1e-3;
  const diskArea = Math.PI * 25e-18; // 10 nm lateral MRAM disk
  const delta10nm = Math.abs(ksMjM2 * 1e-3 * diskArea) / (1.380649e-23 * tempK);
  const out = document.getElementById("dft-mae-out");
  if (out) {
    out.innerHTML = `<strong>K<sub>s</sub>:</strong> ${ksMjM2.toFixed(3)} mJ/m² (${ksMjM2.toFixed(3)} erg/cm²) &nbsp;|&nbsp; <strong>K<sub>v</sub>:</strong> ${kvKjM3.toFixed(1)} kJ/m³ (${(kvKjM3 / 1000).toFixed(3)} MJ/m³) &nbsp;|&nbsp; <strong>Δ<sub>10nm</sub>(${tempK}K):</strong> ${delta10nm.toFixed(1)} ${delta10nm >= 60 ? "✓ (>60k_BT)" : "(<60k_BT)"}`;
  }
}
window.updateMaeUnitMatrix = updateMaeUnitMatrix;

function updateCrystalBuilder() {
  const sys = document.getElementById("crys-sys")?.value || "hexagonal";
  const fStr = (document.getElementById("crys-formula")?.value || "MoSi2N4").trim();
  const zFu = Math.max(1, parseFloat(document.getElementById("crys-z")?.value) || 1);
  let a = Math.max(0.5, parseFloat(document.getElementById("crys-a")?.value) || 2.91);
  let b = Math.max(0.5, parseFloat(document.getElementById("crys-b")?.value) || 2.91);
  let c = Math.max(0.5, parseFloat(document.getElementById("crys-c")?.value) || 22.0);
  let al = parseFloat(document.getElementById("crys-al")?.value) || 90;
  let be = parseFloat(document.getElementById("crys-be")?.value) || 90;
  let ga = parseFloat(document.getElementById("crys-ga")?.value) || 120;
  const strainPct = parseFloat(document.getElementById("crys-strain")?.value) || 0;
  const poisson = parseFloat(document.getElementById("crys-poisson")?.value) || 0.25;
  const dkTarget = Math.max(0.005, parseFloat(document.getElementById("crys-dk")?.value) || 0.03);
  const is2D = Boolean(document.getElementById("crys-is2d")?.checked);

  if (sys === "cubic") { b = a; c = a; al = 90; be = 90; ga = 90; }
  else if (sys === "hexagonal") { b = a; al = 90; be = 90; ga = 120; }
  else if (sys === "tetragonal") { b = a; al = 90; be = 90; ga = 90; }

  const r = d => d * Math.PI / 180;
  const eps = strainPct / 100.0;
  const aS = a * (1 + eps), bS = b * (1 + eps);
  const cS = is2D ? c : c * (1 - 2 * poisson * eps / Math.max(0.1, 1 - poisson));
  const cosA = Math.cos(r(al)), cosB = Math.cos(r(be)), cosG = Math.cos(r(ga));
  const volFactor = Math.sqrt(Math.max(1e-6, 1 - cosA*cosA - cosB*cosB - cosG*cosG + 2*cosA*cosB*cosG));
  const volA3 = aS * bS * cS * volFactor;

  let molarMass = 100;
  try {
    const cnt = typeof parseChemicalFormula === "function" ? parseChemicalFormula(fStr) : {};
    const mCalc = Object.entries(cnt).reduce((acc, [s, n]) => acc + n * (ELEMENT_BY_SYMBOL[s]?.m || 0), 0);
    if (mCalc > 0) molarMass = mCalc;
  } catch {}
  const densityGcm3 = (molarMass * zFu) / (volA3 * 0.602214076);
  const areaA2 = aS * bS * Math.sin(r(ga));
  const arealMgM2 = (molarMass * zFu) / (6.02214076e23) / (areaA2 * 1e-20) * 1000;

  // Standard CASTEP kpoint_mp_spacing S is in units of 2*pi / A (so N_k = ceil(1 / (a_proj * S)))
  const kx = Math.max(1, Math.ceil(1.0 / (aS * Math.sin(r(ga)) * dkTarget)));
  const ky = Math.max(1, Math.ceil(1.0 / (bS * Math.sin(r(ga)) * dkTarget)));
  const kz = is2D ? 1 : Math.max(1, Math.ceil(1.0 / (cS * dkTarget)));
  const vaspKspacing = (2 * Math.PI * dkTarget).toFixed(3);

  const out = document.getElementById("crys-results-box");
  if (out) {
    out.innerHTML = `
      <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(150px,1fr)); gap:8px; margin-bottom:8px;">
        <div class="pt-mini-kpi"><span>Strained a', b', c'</span><strong>${aS.toFixed(3)} · ${bS.toFixed(3)} · ${cS.toFixed(3)} Å</strong></div>
        <div class="pt-mini-kpi"><span>Cell Volume V</span><strong>${volA3.toFixed(2)} Å³</strong></div>
        <div class="pt-mini-kpi"><span>X-ray Density ρ</span><strong>${densityGcm3.toFixed(3)} g/cm³</strong></div>
        <div class="pt-mini-kpi"><span>2D Areal Mass</span><strong>${arealMgM2.toFixed(3)} mg/m²</strong></div>
      </div>
      <div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:7px; padding:8px 10px; font-size:12px;">
        <strong>Monkhorst-Pack k-Mesh (CASTEP Δk = ${dkTarget} Å⁻¹ · VASP KSPACING = ${vaspKspacing} Å⁻¹):</strong><br/>
        <code>kpoint_mp_grid : ${kx} ${ky} ${kz}</code> &nbsp;|&nbsp; VASP <code>KPOINTS: ${kx}×${ky}×${kz}</code>
      </div>
    `;
  }
}
window.updateCrystalBuilder = updateCrystalBuilder;

function updateBondAndPerovskiteCalc() {
  const elAStr = (document.getElementById("bond-el-a")?.value || "Mo").trim();
  const elBStr = (document.getElementById("bond-el-b")?.value || "S").trim();
  const clean = s => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
  const aS = clean(elAStr), bS = clean(elBStr);
  const elA = typeof ELEMENT_BY_SYMBOL !== "undefined" ? ELEMENT_BY_SYMBOL[aS] : null;
  const elB = typeof ELEMENT_BY_SYMBOL !== "undefined" ? ELEMENT_BY_SYMBOL[bS] : null;
  const bOut = document.getElementById("bond-analysis-box");
  if (bOut) {
    if (!elA || !elB) {
      bOut.innerHTML = `<span style="color:#b91c1c;">Enter valid element symbols (e.g. Mo and S).</span>`;
    } else {
      const enA = elA.en ?? 1.5, enB = elB.en ?? 2.5;
      const dEn = Math.abs(enA - enB);
      const avgEn = 0.5 * (enA + enB);
      const fi = 100 * (1 - Math.exp(-0.25 * dEn * dEn));
      const rSumA = (getPtExtProp(aS).rCov + getPtExtProp(bS).rCov) / 100.0;
      let bClass = "Polar Covalent";
      if (fi >= 50) bClass = "Predominantly Ionic";
      else if (dEn < 0.45 && avgEn < 1.95) bClass = "Metallic / Intermetallic";
      else if (dEn < 0.45) bClass = "Non-Polar Covalent";
      bOut.innerHTML = `<strong>${escapeHtml(aS)}–${escapeHtml(bS)}:</strong> Δχ = <strong>${dEn.toFixed(2)}</strong> &nbsp;|&nbsp; Ionicity <i>f</i><sub>i</sub> = <strong>${fi.toFixed(1)}%</strong> (${bClass}) &nbsp;|&nbsp; Sum Covalent Bond ≈ <strong>${rSumA.toFixed(2)} Å</strong>`;
    }
  }

  // Goldschmidt tolerance t = (rA(XII) + rX) / (sqrt(2)*(rB(VI) + rX))
  const pA = clean(document.getElementById("perov-a")?.value || "Ba");
  const pB = clean(document.getElementById("perov-b")?.value || "Ti");
  const pX = clean(document.getElementById("perov-x")?.value || "O");
  const rA = getPtExtProp(pA).rIon12, rB = getPtExtProp(pB).rIon, rX = getPtExtProp(pX).rIon;
  const t = (rA + rX) / (Math.SQRT2 * (rB + rX));
  const mu = rB / rX;
  let stability = "Hexagonal / Non-Perovskite (t > 1.07)";
  if (t < 0.71) stability = "Ilmenite / Non-Perovskite (t < 0.71)";
  else if (t < 0.90) stability = "Orthorhombic / Rhombohedral Tilted (0.71–0.90)";
  else if (t <= 1.005) stability = "Ideal Cubic / Pseudo-Cubic Perovskite (0.90–1.00 ✓)";
  else if (t <= 1.075) stability = "Tetragonal Polar Ferroelectric Favorite (1.00–1.07 ✓)";
  const pOut = document.getElementById("perov-tol-box");
  if (pOut) {
    pOut.innerHTML = `<strong>${escapeHtml(pA)}${escapeHtml(pB)}${escapeHtml(pX)}₃</strong> (r<sub>A,XII</sub>=${rA}, r<sub>B,VI</sub>=${rB}, r<sub>X</sub>=${rX} pm): <strong><i>t</i> = ${t.toFixed(3)}</strong>, <strong>μ = ${mu.toFixed(2)}</strong> → <span style="color:#0f766e; font-weight:700;">${stability}</span>`;
  }
}
window.updateBondAndPerovskiteCalc = updateBondAndPerovskiteCalc;

function updateMagneticSpinEstimator() {
  const fStr = (document.getElementById("mag-formula")?.value || "Co2MnSi").trim();
  const nUnpaired = Math.max(0, parseFloat(document.getElementById("mag-unpaired")?.value) || 0);
  const volA3 = Math.max(1.0, parseFloat(document.getElementById("mag-vol")?.value) || 182.0);
  const out = document.getElementById("mag-results-box");
  if (!out) return;
  try {
    const cnt = typeof parseChemicalFormula === "function" ? parseChemicalFormula(fStr) : {};
    const syms = Object.keys(cnt);
    if (!syms.length) { out.innerHTML = "Enter a valid formula."; return; }
    const desc = _ptComputeFormulaDescriptors(cnt);
    const totalN = desc.totalAtoms;
    // Check Heusler stoichiometry pattern X2YZ (4 atoms) or XYZ (3 atoms)
    const isFullH = totalN === 4 && syms.length === 3;
    const isHalfH = totalN === 3 && syms.length === 3;
    const spM = isFullH ? Math.abs(desc.totalVal - 24) : (isHalfH ? Math.abs(desc.totalVal - 18) : null);
    const spinOnlyMuB = Math.sqrt(nUnpaired * (nUnpaired + 2));
    const useMom = nUnpaired > 0 ? nUnpaired : (spM ?? 2.0);
    const msAm = (useMom * 9.2740100783e-24) / (volA3 * 1e-30);
    const msKm = msAm * 1e-3;
    out.innerHTML = `
      <strong>VEC:</strong> ${desc.vec.toFixed(2)} e⁻/atom (<i>N<sub>v</sub></i> = ${desc.totalVal} e⁻/f.u.) &nbsp;|&nbsp;
      ${spM !== null ? `<strong>Slater-Pauling M<sub>tot</sub>:</strong> <span style="color:#1d4ed8; font-weight:800;">${spM.toFixed(2)} μ<sub>B</sub>/f.u.</span> &nbsp;|&nbsp;` : ""}
      <strong>Paramagnetic μ<sub>eff</sub>:</strong> ${spinOnlyMuB.toFixed(2)} μ<sub>B</sub> (n=${nUnpaired}) &nbsp;|&nbsp;
      <strong>M<sub>s</sub>:</strong> ${msKm.toFixed(1)} kA/m (${msKm.toFixed(1)} emu/cm³)
    `;
  } catch {
    out.innerHTML = `<span style="color:#b91c1c;">Invalid formula syntax.</span>`;
  }
}
window.updateMagneticSpinEstimator = updateMagneticSpinEstimator;

function initPeriodicStudio() {
  if (!PT_STUDIO_STATE.initialized) {
    PT_STUDIO_STATE.initialized = true;
    renderPtBasketAndHighlights();
    runMaterialsDiscovery();
    updateDftUnitMatrix("ev");
    updateEfieldMatrix("va");
    updateMaeUnitMatrix();
    updateCrystalBuilder();
    updateBondAndPerovskiteCalc();
    updateMagneticSpinEstimator();
  } else {
    renderPtBasketAndHighlights();
    runMaterialsDiscovery();
  }
}
window.initPeriodicStudio = initPeriodicStudio;
