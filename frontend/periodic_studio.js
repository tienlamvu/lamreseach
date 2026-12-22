// ============================================================================
// Periodic Studio v290 — Clean Live Materials Explorer, Diverse Multi-Source
// Literature & Research Potential Analyzer, and Modern Scientific Calculators
// Criteria: ĐÚNG (Verified Data Only) · ĐỦ (Multi-DB & Diverse Papers) ·
//           SẠCH (Zero Fake CIFs & Clean Empty State) · SỐNG (Live APIs)
// ============================================================================

const PT_STUDIO_STATE = {
  activeSubTab: "discover", // "discover" | "energy" | "stoich" | "crystal" | "scicalc"
  multiSelectMode: false,
  heatmapMode: "family",    // "family" | "rAtom" | "en" | "ie1" | "mpK" | "rho" | "valence" | "radius" | "mag" | "soc"
  categoryFilter: "all",    // "all" | "alkali" | "alkaline" | "transition" | "post-transition" | "metalloid" | "nonmetal" | "halogen" | "noble" | "lanthanide" | "actinide"
  tempModeActive: false,
  tempK: 298,
  compareSymbols: [],       // Up to 4 pinned elements for side-by-side comparison
  searchQuery: "",
  selectedSymbols: [],      // Clean start: nothing pre-selected until user picks elements or formula
  sourceFilter: "all",      // "all" | "site" | "atlas" | "mc2d" | "mc3d" | "alexandria"
  liveMatResults: [],
  liveMatStatus: {},
  liveMatLoading: false,
  litManualQuery: false,
  litTopicFilter: "all",
  litDisplayLimit: 50,
  litDebounceTimer: null,
  litState: {
    query: "",
    keywords: "",
    filter: "all",          // "all" | "expt" | "dft" | "review" | "recent" | "cited"
    loading: false,
    invalidInfo: null,
    papers: [],
    totalIndexed: 0,
    stats: null,
    sourcesStatus: {},
    lastUpdated: ""
  },
  matCache: new Map(),
  litCache: new Map(),
  initialized: false
};
window.PT_STUDIO_STATE = PT_STUDIO_STATE;

// Empirical covalent radii (pm), Shannon 6-coord & 12-coord ionic radii (pm),
// and valence electrons across Z = 1..118
const PT_EXT_PROPS = {
  H:  { rCov: 31,  rIon: 10,  val: 1,  role: "ligand" },
  He: { rCov: 28,  rIon: null, val: 2, role: "noble" },
  Li: { rCov: 128, rIon: 76,  val: 1,  role: "alkali" },
  Be: { rCov: 96,  rIon: 45,  val: 2,  role: "cation" },
  B:  { rCov: 84,  rIon: 27,  val: 3,  role: "network" },
  C:  { rCov: 76,  rIon: 16,  val: 4,  role: "anion" },
  N:  { rCov: 71,  rIon: 146, val: 5,  role: "pnictogen" },
  O:  { rCov: 66,  rIon: 140, val: 6,  role: "chalcogen" },
  F:  { rCov: 57,  rIon: 133, val: 7,  role: "halogen" },
  Ne: { rCov: 58,  rIon: null, val: 8, role: "noble" },
  Na: { rCov: 166, rIon: 102, val: 1,  role: "alkali" },
  Mg: { rCov: 141, rIon: 72,  val: 2,  role: "cation" },
  Al: { rCov: 121, rIon: 54,  val: 3,  role: "cation" },
  Si: { rCov: 111, rIon: 40,  val: 4,  role: "network" },
  P:  { rCov: 107, rIon: 212, val: 5,  role: "pnictogen" },
  S:  { rCov: 105, rIon: 184, val: 6,  role: "chalcogen" },
  Cl: { rCov: 102, rIon: 181, val: 7,  role: "halogen" },
  Ar: { rCov: 106, rIon: null, val: 8, role: "noble" },
  K:  { rCov: 203, rIon: 138, val: 1,  role: "alkali" },
  Ca: { rCov: 176, rIon: 100, val: 2,  role: "cation" },
  Sc: { rCov: 170, rIon: 75,  val: 3,  role: "tm3d" },
  Ti: { rCov: 160, rIon: 61,  val: 4,  role: "tm3d" },
  V:  { rCov: 153, rIon: 58,  val: 5,  role: "tm3d_mag" },
  Cr: { rCov: 139, rIon: 62,  val: 6,  role: "tm3d_mag" },
  Mn: { rCov: 139, rIon: 65,  val: 7,  role: "tm3d_mag" },
  Fe: { rCov: 132, rIon: 65,  val: 8,  role: "tm3d_mag" },
  Co: { rCov: 126, rIon: 61,  val: 9,  role: "tm3d_mag" },
  Ni: { rCov: 124, rIon: 69,  val: 10, role: "tm3d_mag" },
  Cu: { rCov: 132, rIon: 73,  val: 11, role: "tm3d" },
  Zn: { rCov: 122, rIon: 74,  val: 12, role: "cation" },
  Ga: { rCov: 122, rIon: 62,  val: 3,  role: "cation" },
  Ge: { rCov: 120, rIon: 53,  val: 4,  role: "network" },
  As: { rCov: 119, rIon: 222, val: 5,  role: "pnictogen" },
  Se: { rCov: 120, rIon: 198, val: 6,  role: "chalcogen" },
  Br: { rCov: 120, rIon: 196, val: 7,  role: "halogen" },
  Kr: { rCov: 116, rIon: null, val: 8, role: "noble" },
  Rb: { rCov: 220, rIon: 152, val: 1,  role: "alkali" },
  Sr: { rCov: 195, rIon: 118, val: 2,  role: "cation" },
  Y:  { rCov: 190, rIon: 90,  val: 3,  role: "tm4d" },
  Zr: { rCov: 175, rIon: 72,  val: 4,  role: "tm4d" },
  Nb: { rCov: 164, rIon: 64,  val: 5,  role: "tm4d" },
  Mo: { rCov: 154, rIon: 65,  val: 6,  role: "tm4d" },
  Tc: { rCov: 147, rIon: 65,  val: 7,  role: "tm4d" },
  Ru: { rCov: 146, rIon: 62,  val: 8,  role: "tm4d" },
  Rh: { rCov: 142, rIon: 67,  val: 9,  role: "tm4d" },
  Pd: { rCov: 139, rIon: 86,  val: 10, role: "tm4d" },
  Ag: { rCov: 145, rIon: 115, val: 11, role: "cation" },
  Cd: { rCov: 144, rIon: 95,  val: 12, role: "cation" },
  In: { rCov: 142, rIon: 80,  val: 3,  role: "cation" },
  Sn: { rCov: 139, rIon: 69,  val: 4,  role: "network" },
  Sb: { rCov: 139, rIon: 245, val: 5,  role: "pnictogen_soc" },
  Te: { rCov: 138, rIon: 221, val: 6,  role: "chalcogen_soc" },
  I:  { rCov: 139, rIon: 220, val: 7,  role: "halogen_soc" },
  Xe: { rCov: 140, rIon: null, val: 8, role: "noble" },
  Cs: { rCov: 244, rIon: 167, val: 1,  role: "alkali" },
  Ba: { rCov: 215, rIon: 135, val: 2,  role: "cation" },
  La: { rCov: 207, rIon: 103, val: 3,  role: "lanth" },
  Ce: { rCov: 204, rIon: 101, val: 4,  role: "lanth" },
  Pr: { rCov: 203, rIon: 99,  val: 5,  role: "lanth" },
  Nd: { rCov: 201, rIon: 98,  val: 6,  role: "lanth_mag" },
  Sm: { rCov: 198, rIon: 96,  val: 8,  role: "lanth_mag" },
  Eu: { rCov: 198, rIon: 95,  val: 9,  role: "lanth_mag" },
  Gd: { rCov: 196, rIon: 94,  val: 10, role: "lanth_mag" },
  Tb: { rCov: 194, rIon: 92,  val: 11, role: "lanth_mag" },
  Dy: { rCov: 192, rIon: 91,  val: 12, role: "lanth_mag" },
  Ho: { rCov: 192, rIon: 90,  val: 13, role: "lanth_mag" },
  Er: { rCov: 189, rIon: 89,  val: 14, role: "lanth_mag" },
  Yb: { rCov: 187, rIon: 87,  val: 16, role: "lanth" },
  Lu: { rCov: 187, rIon: 86,  val: 3,  role: "lanth" },
  Hf: { rCov: 175, rIon: 71,  val: 4,  role: "tm5d_soc" },
  Ta: { rCov: 170, rIon: 64,  val: 5,  role: "tm5d_soc" },
  W:  { rCov: 162, rIon: 60,  val: 6,  role: "tm5d_soc" },
  Re: { rCov: 151, rIon: 55,  val: 7,  role: "tm5d_soc" },
  Os: { rCov: 144, rIon: 63,  val: 8,  role: "tm5d_soc" },
  Ir: { rCov: 141, rIon: 63,  val: 9,  role: "tm5d_soc" },
  Pt: { rCov: 136, rIon: 63,  val: 10, role: "tm5d_soc" },
  Au: { rCov: 136, rIon: 85,  val: 11, role: "tm5d_soc" },
  Hg: { rCov: 132, rIon: 102, val: 12, role: "cation" },
  Tl: { rCov: 145, rIon: 89,  val: 3,  role: "cation" },
  Pb: { rCov: 146, rIon: 119, val: 4,  role: "heavy_p" },
  Bi: { rCov: 148, rIon: 103, val: 5,  role: "pnictogen_soc" }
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
  if (!rCov && base) rCov = z <= 18 ? 95 : (z <= 54 ? 140 : 170);
  const rIon6 = ex.rIon || rCov || 100;
  const rIon12 = PT_R12_MAP[s] || Math.round(rIon6 * 1.19);
  return {
    rCov: rCov || 135,
    rIon: rIon6,
    rIon12,
    val: ex.val ?? (base ? Math.min(12, Math.max(1, base.g <= 2 ? base.g : (base.g >= 13 ? base.g - 10 : base.g))) : 4),
    role: ex.role || (base?.cat || "metal"),
    isHeavySoc: (ex.role?.includes("soc") || (z >= 41 && z <= 53) || (z >= 72 && z <= 84)) && !["alkali", "alkaline", "noble"].includes(base?.cat),
    isMagnetic: (z >= 23 && z <= 28) || (z >= 60 && z <= 69) || Boolean(ex.role?.includes("mag"))
  };
}

// Curated Verified Literature Reference Materials Atlas (Real Known Compounds Only)
const PT_MATERIALS_ATLAS = [
  { formula: "MoSi2N4", name: "2H-MoSi₂N₄ Monolayer", family: "MA2Z4 Layered Family", dim: "2D", sg: "P -6 m 2", it: 187, polar: false, eg: 1.94, props: ["Semiconductor", "Piezoelectric", "High-Mobility"], note: "Air-stable septuple-layer 2D semiconductor synthesized via CVD (Science 2020)." },
  { formula: "WSi2N4", name: "2H-WSi₂N₄ Monolayer", family: "MA2Z4 Layered Family", dim: "2D", sg: "P -6 m 2", it: 187, polar: false, eg: 2.08, props: ["Semiconductor", "Rashba", "Piezoelectric"], note: "Strong W 5d SOC valence splitting & broadband optical response." },
  { formula: "MoSi2N2P2", name: "Janus MoSi₂N₂P₂ Monolayer", family: "Janus Asymmetric", dim: "2D", sg: "P 3 m 1", it: 156, polar: true, eg: 0.72, props: ["Ferroelectric", "Piezoelectric", "Rashba", "Semiconductor"], note: "Asymmetric Janus MA₂Z₂Z'₂ with OOP dipole & E-field tunable gap." },
  { formula: "VSi2N4", name: "2D Magnetic VSi₂N₄", family: "MA2Z4 Layered Family", dim: "2D", sg: "P -6 m 2", it: 187, polar: false, eg: 0.35, props: ["Ferromagnetic", "Half-Metal", "High-MAE"], note: "2D ferromagnetic V-based MA₂Z₄ (~1.0 μ_B/f.u.)." },
  { formula: "CrSi2N4", name: "2D Magnetic CrSi₂N₄", family: "MA2Z4 Layered Family", dim: "2D", sg: "P -6 m 2", it: 187, polar: false, eg: 0.55, props: ["Ferromagnetic", "Semiconductor", "High-MAE"], note: "2D magnetic MA₂Z₄ semiconductor candidate." },
  { formula: "MoSi2P4", name: "2D MoSi₂P₄ Monolayer", family: "MA2Z4 Layered Family", dim: "2D", sg: "P -6 m 2", it: 187, polar: false, eg: 0.65, props: ["Semiconductor", "Thermoelectric", "Catalysis"], note: "Narrow-gap 2D phosphide with near-IR absorption." },
  { formula: "MoS2", name: "2H-MoS₂ Monolayer", family: "TMD (MX2)", dim: "2D", sg: "P -6 m 2", it: 187, polar: false, eg: 1.82, props: ["Semiconductor", "Piezoelectric", "Rashba"], note: "Archetypal direct-gap valleytronic TMD monolayer." },
  { formula: "WS2", name: "2H-WS₂ Monolayer", family: "TMD (MX2)", dim: "2D", sg: "P -6 m 2", it: 187, polar: false, eg: 2.02, props: ["Semiconductor", "Rashba", "Piezoelectric"], note: "Large spin-valley splitting (~420 meV) from W 5d SOC." },
  { formula: "MoSe2", name: "2H-MoSe₂ Monolayer", family: "TMD (MX2)", dim: "2D", sg: "P -6 m 2", it: 187, polar: false, eg: 1.56, props: ["Semiconductor", "Piezoelectric"], note: "Near-IR direct bandgap TMD for excitonic photonics." },
  { formula: "WSe2", name: "2H-WSe₂ Monolayer", family: "TMD (MX2)", dim: "2D", sg: "P -6 m 2", it: 187, polar: false, eg: 1.65, props: ["Semiconductor", "Rashba", "Piezoelectric"], note: "Ambipolar 2D TMD with ~460 meV valence SOC splitting." },
  { formula: "MoSSe", name: "Janus MoSSe Monolayer", family: "Janus Asymmetric", dim: "2D", sg: "P 3 m 1", it: 156, polar: true, eg: 1.68, props: ["Piezoelectric", "Rashba", "Semiconductor"], note: "Synthesized via selective H₂ plasma selenization (Nat. Nanotech. 2017)." },
  { formula: "WSSe", name: "Janus WSSe Monolayer", family: "Janus Asymmetric", dim: "2D", sg: "P 3 m 1", it: 156, polar: true, eg: 1.81, props: ["Rashba", "Piezoelectric", "Semiconductor"], note: "Out-of-plane dipole & Rashba spin texture." },
  { formula: "WTe2", name: "1T'-WTe₂ Weyl Semimetal", family: "TMD (MX2)", dim: "2D", sg: "P m n 21", it: 31, polar: true, eg: 0.00, props: ["Topological", "Ferroelectric", "Metal"], note: "Experimentally verified Type-II Weyl & metallic 2D ferroelectric." },
  { formula: "NbSe2", name: "2H-NbSe₂ CDW Superconductor", family: "TMD (MX2)", dim: "2D", sg: "P -6 m 2", it: 187, polar: false, eg: 0.00, props: ["Metal", "Topological"], note: "Ising superconductor & charge density wave (CDW) metal." },
  { formula: "PtSe2", name: "1T-PtSe₂ Ultrafast Sensor", family: "TMD (MX2)", dim: "2D", sg: "P -3 m 1", it: 164, polar: false, eg: 1.25, props: ["Semiconductor", "Catalysis", "Thermoelectric"], note: "Layer-tunable semiconductor-to-semimetal TMD." },
  { formula: "CrI3", name: "CrI₃ Monolayer Ferromagnet", family: "2D Monolayer", dim: "2D", sg: "P -3 1 m", it: 162, polar: false, eg: 1.20, props: ["Ferromagnetic", "High-MAE", "Semiconductor"], note: "Ising OOP ferromagnet (T_C ≈ 45 K) with strong I 5p SOC (Nature 2017)." },
  { formula: "CrBr3", name: "CrBr₃ 2D Ferromagnet", family: "2D Monolayer", dim: "2D", sg: "P -3 1 m", it: 162, polar: false, eg: 1.68, props: ["Ferromagnetic", "High-MAE", "Semiconductor"], note: "Layered ferromagnetic trihalide semiconductor." },
  { formula: "VI3", name: "VI₃ 2D Magnetic Insulator", family: "2D Monolayer", dim: "2D", sg: "R -3", it: 148, polar: false, eg: 0.90, props: ["Ferromagnetic", "High-MAE", "Semiconductor"], note: "Strong orbital moment & perpendicular MAE in V³⁺." },
  { formula: "Fe3GeTe2", name: "Fe₃GeTe₂ Metallic PMA", family: "2D Monolayer", dim: "2D", sg: "P 63/m m c", it: 194, polar: false, eg: 0.00, props: ["Ferromagnetic", "High-MAE", "Metal"], note: "Itinerant 2D ferromagnet with giant PMA & gate-tunable T_C (Nature 2018)." },
  { formula: "Fe3GaTe2", name: "Fe₃GaTe₂ Room-Temp 2D Magnet", family: "2D Monolayer", dim: "2D", sg: "P 63/m m c", it: 194, polar: false, eg: 0.00, props: ["Ferromagnetic", "High-MAE", "Metal"], note: "Above-room-temperature intrinsic 2D ferromagnet (Nat. Commun. 2022)." },
  { formula: "Cr2Ge2Te6", name: "Cr₂Ge₂Te₆ 2D Magnet", family: "2D Monolayer", dim: "2D", sg: "R -3", it: 148, polar: false, eg: 0.72, props: ["Ferromagnetic", "High-MAE", "Semiconductor"], note: "2D ferromagnetic semiconductor (Nature 2017)." },
  { formula: "MnBi2Te4", name: "MnBi₂Te₄ Axion Insulator", family: "Topological / Semimetal", dim: "2D", sg: "R -3 m", it: 166, polar: false, eg: 0.18, props: ["Topological", "Ferromagnetic", "High-MAE", "Semiconductor"], note: "Intrinsic AFM topological insulator with QAHE." },
  { formula: "In2Se3", name: "α-In₂Se₃ 2D Ferroelectric", family: "2D Monolayer", dim: "2D", sg: "R 3 m", it: 160, polar: true, eg: 1.45, props: ["Ferroelectric", "Piezoelectric", "Semiconductor"], note: "Locked intercoupled IP & OOP 2D ferroelectricity." },
  { formula: "CuInP2S6", name: "CuInP₂S₆ (CIPS) Ferroelectric", family: "2D Monolayer", dim: "2D", sg: "C c", it: 9, polar: true, eg: 2.78, props: ["Ferroelectric", "Piezoelectric", "Semiconductor"], note: "Room-temperature van der Waals ferroelectric (T_C ≈ 315 K)." },
  { formula: "GeS", name: "2D Layered GeS", family: "2D Monolayer", dim: "2D", sg: "P m n 21", it: 31, polar: true, eg: 1.65, props: ["Ferroelectric", "Piezoelectric", "Semiconductor", "Thermoelectric"], note: "Giant in-plane piezoelectricity & shift-current response." },
  { formula: "SnSe", name: "Layered SnSe", family: "2D Monolayer", dim: "2D", sg: "P n m a", it: 62, polar: false, eg: 0.86, props: ["Thermoelectric", "Semiconductor"], note: "Record ZT ~ 2.6 thermoelectric single crystal (Nature 2014)." },
  { formula: "Bi2O2Se", name: "Bi₂O₂Se Ultrahigh Mobility", family: "2D Monolayer", dim: "2D", sg: "I 4/m m m", it: 139, polar: false, eg: 0.85, props: ["Semiconductor", "High-Mobility"], note: "Air-stable 2D semiconductor with high Hall mobility (Nat. Nanotech. 2017)." },
  { formula: "Ti3C2O2", name: "Ti₃C₂O₂ Oxygen-Term. MXene", family: "MXene", dim: "2D", sg: "P -3 m 1", it: 164, polar: false, eg: 0.00, props: ["Metal", "Battery", "Catalysis"], note: "High-conductivity 2D MXene electrode & EMI shield." },
  { formula: "Ti2CO2", name: "Ti₂CO₂ Semiconducting MXene", family: "MXene", dim: "2D", sg: "P -3 m 1", it: 164, polar: false, eg: 0.92, props: ["Semiconductor", "Thermoelectric", "Catalysis"], note: "Bandgap-opened functionalized Ti₂C MXene." },
  { formula: "BaTiO3", name: "BaTiO₃ Ferroelectric Perovskite", family: "Perovskite", dim: "3D", sg: "P 4 m m", it: 99, polar: true, eg: 3.20, props: ["Ferroelectric", "Piezoelectric", "Wide-Bandgap"], note: "Classic lead-free ferroelectric capacitor." },
  { formula: "PbTiO3", name: "PbTiO₃ Polar Perovskite", family: "Perovskite", dim: "3D", sg: "P 4 m m", it: 99, polar: true, eg: 3.40, props: ["Ferroelectric", "Piezoelectric", "Wide-Bandgap"], note: "Large tetragonality c/a = 1.063 & T_C = 490 °C." },
  { formula: "BiFeO3", name: "BiFeO₃ Multiferroic", family: "Perovskite", dim: "3D", sg: "R 3 c", it: 161, polar: true, eg: 2.60, props: ["Ferroelectric", "Ferromagnetic", "Piezoelectric"], note: "Room-temp multiferroic (P_s > 90 μC/cm²)." },
  { formula: "SrTiO3", name: "SrTiO₃ Quantum Paraelectric", family: "Perovskite", dim: "3D", sg: "P m -3 m", it: 221, polar: false, eg: 3.25, props: ["Wide-Bandgap", "Semiconductor", "Thermoelectric"], note: "Benchmark oxide substrate & 2DEG host." },
  { formula: "CsPbI3", name: "α-CsPbI₃ Halide Perovskite", family: "Perovskite", dim: "3D", sg: "P m -3 m", it: 221, polar: false, eg: 1.73, props: ["Semiconductor", "Rashba"], note: "All-inorganic perovskite solar absorber." },
  { formula: "Co2MnSi", name: "Co₂MnSi Half-Metallic Heusler", family: "Heusler / Magnet", dim: "3D", sg: "F m -3 m", it: 225, polar: false, eg: 0.00, props: ["Half-Metal", "Ferromagnetic", "Metal"], note: "Slater-Pauling 5.0 μ_B/f.u. MTJ spintronic electrode." },
  { formula: "NiMnSb", name: "NiMnSb Half-Heusler", family: "Heusler / Magnet", dim: "3D", sg: "F -4 3 m", it: 216, polar: true, eg: 0.00, props: ["Half-Metal", "Ferromagnetic", "Metal"], note: "Non-centrosymmetric half-metallic ferromagnet (4.0 μ_B/f.u.)." },
  { formula: "TiNiSn", name: "TiNiSn Half-Heusler TE", family: "Heusler / Magnet", dim: "3D", sg: "F -4 3 m", it: 216, polar: true, eg: 0.45, props: ["Thermoelectric", "Semiconductor", "Piezoelectric"], note: "18-electron high-power-factor thermoelectric." },
  { formula: "FePt", name: "L1₀-FePt Hard Magnet", family: "Heusler / Magnet", dim: "3D", sg: "P 4/m m m", it: 123, polar: false, eg: 0.00, props: ["Ferromagnetic", "High-MAE", "Metal"], note: "HAMR hard magnet (K_u ~ 7 MJ/m³) from Pt 5d SOC." },
  { formula: "Bi2Se3", name: "Bi₂Se₃ Topological Insulator", family: "Topological / Semimetal", dim: "2D", sg: "R -3 m", it: 166, polar: false, eg: 0.30, props: ["Topological", "Thermoelectric", "Rashba", "Semiconductor"], note: "Single Dirac-cone topological insulator." },
  { formula: "Bi2Te3", name: "Bi₂Te₃ TI & Thermoelectric", family: "Topological / Semimetal", dim: "2D", sg: "R -3 m", it: 166, polar: false, eg: 0.17, props: ["Topological", "Thermoelectric", "Rashba"], note: "Room-temp Peltier & topological surface Dirac cone." },
  { formula: "GaN", name: "Wurtzite GaN", family: "Oxide / Battery / Wide-Gap", dim: "3D", sg: "P 63 m c", it: 186, polar: true, eg: 3.42, props: ["Wide-Bandgap", "Piezoelectric", "Semiconductor"], note: "Polar wurtzite HEMT & optoelectronic semiconductor." },
  { formula: "TiO2", name: "Anatase TiO₂", family: "Oxide / Battery / Wide-Gap", dim: "3D", sg: "I 41/a m d", it: 141, polar: false, eg: 3.20, props: ["Catalysis", "Wide-Bandgap", "Semiconductor"], note: "Benchmark photocatalyst & wide-gap oxide." },
  { formula: "LiFePO4", name: "LiFePO₄ Olivine Cathode", family: "Oxide / Battery / Wide-Gap", dim: "3D", sg: "P n m a", it: 62, polar: false, eg: 3.80, props: ["Battery", "Wide-Bandgap"], note: "170 mAh/g Li-ion cathode standard." },
  { formula: "Li7La3Zr2O12", name: "LLZO Garnet Electrolyte", family: "Oxide / Battery / Wide-Gap", dim: "3D", sg: "I a -3 d", it: 230, polar: false, eg: 5.50, props: ["Battery", "Wide-Bandgap"], note: "Solid-state Li-ion conductor (~1 mS/cm)." }
];

// ============================================================================
// Scientific Formula Descriptor Helper (Exact Algebra Only)
// ============================================================================

function _ptComputeFormulaDescriptors(counts) {
  const syms = Object.keys(counts || {});
  if (!syms.length) return null;
  let mass = 0, totalAtoms = 0, totalVal = 0, ens = [];
  syms.forEach(s => {
    const cnt = counts[s];
    const base = typeof ELEMENT_BY_SYMBOL !== "undefined" ? ELEMENT_BY_SYMBOL[s] : null;
    const ex = getPtExtProp(s);
    mass += cnt * (base?.m || 50);
    totalAtoms += cnt;
    totalVal += cnt * ex.val;
    if (base?.en) ens.push(base.en);
  });
  const dEn = ens.length >= 2 ? (Math.max(...ens) - Math.min(...ens)) : 0;
  const ionicity = 100 * (1 - Math.exp(-0.25 * dEn * dEn));
  const vec = totalVal / Math.max(1, totalAtoms);
  return { mass, totalAtoms, totalVal, vec, dEn, ionicity };
}

function _ptFormatFormulaHtml(raw) {
  return escapeHtml(String(raw || "")).replace(/(\d+(?:\.\d+)?)/g, "<sub>$1</sub>");
}

function _ptNormalizeTextToken(s) {
  const subMap = { "₀": "0", "₁": "1", "₂": "2", "₃": "3", "₄": "4", "₅": "5", "₆": "6", "₇": "7", "₈": "8", "₉": "9" };
  return String(s || "")
    .replace(/<[^>]+>/g, " ")
    .replace(/[$^{}\\_]/g, "")
    .replace(/[₀-₉]/g, m => subMap[m] || m)
    .replace(/\s+/g, " ")
    .toLowerCase()
    .trim();
}

function _ptNormalizeCompactToken(s) {
  return _ptNormalizeTextToken(s)
    .replace(/([a-z])\s+(\d)/g, "$1$2")
    .replace(/(\d)\s+([a-z])/g, "$1$2")
    .replace(/(\d)\s+(\d)/g, "$1$2");
}

function ptParseStrictFormula(rawInput) {
  const txt = String(rawInput || "").trim();
  if (!txt) return null;
  const subMap = { "₀": "0", "₁": "1", "₂": "2", "₃": "3", "₄": "4", "₅": "5", "₆": "6", "₇": "7", "₈": "8", "₉": "9" };
  let s = txt.replace(/[₀-₉]/g, m => subMap[m] || m).replace(/[−–]/g, "-");
  // Reject accented/non-ASCII characters & unsupported punctuation immediately (kills "Mó", "Vũ Tiến Lâm", etc.)
  if (/[^A-Za-z0-9().\[\]*·•+\-,/\s]/.test(s)) return null;
  s = s.replace(/\s*([/*·•])\s*/g, "$1").trim();
  if (!s || /\s/.test(s)) return null;

  const crystalAliases = {
    "h-bn": { elements: ["B", "N"], canonical: "h-BN", isAlias: true },
    "hbn": { elements: ["B", "N"], canonical: "hBN", isAlias: true },
    "graphene": { elements: ["C"], canonical: "Graphene", isAlias: true },
    "silicene": { elements: ["Si"], canonical: "Silicene", isAlias: true },
    "phosphorene": { elements: ["P"], canonical: "Phosphorene", isAlias: true },
    "germanene": { elements: ["Ge"], canonical: "Germanene", isAlias: true },
    "borophene": { elements: ["B"], canonical: "Borophene", isAlias: true }
  };

  if (s.startsWith("/") || s.endsWith("/")) return null;
  const parts = s.split("/").filter(Boolean);
  if (!parts.length) return null;

  const allElems = [];
  const canonParts = [];
  const hasDigitAnywhere = /\d/.test(s);
  let hasAlias = false;

  const parseStrictUnit = seg => {
    const low = seg.toLowerCase();
    if (crystalAliases[low]) {
      hasAlias = true;
      return crystalAliases[low];
    }
    const hasUpper = /[A-Z]/.test(seg);
    const hasDig = /\d/.test(seg);
    const isAllCaps = hasUpper && !/[a-z]/.test(seg);
    // Reject all-lowercase words without digits ("hello", "spin", "test", "none", "in", "as")
    if (!hasUpper && !hasDig) return null;

    // Only use lowercase/all-caps DP for un-cased formulas WITH digits ("mosi2n2p2", "BATIO3"),
    // AFTER checking case-sensitive parsing so valid homonuclear molecules like "O2", "C60" pass cleanly!
    const runStrictDp = () => {
      const segLow = seg.toLowerCase();
      if (!/^[a-z0-9.()[\]]+$/.test(segLow)) return null;
      const memo = new Map();
      const solve = idx => {
        if (idx === segLow.length) return { elems: [], parts: [] };
        if (memo.has(idx)) return memo.get(idx);
        let best = null;
        if ("()[]".includes(segLow[idx])) {
          const tail = solve(idx + 1);
          if (tail) best = { elems: tail.elems, parts: [segLow[idx], ...tail.parts] };
        }
        for (const len of [2, 1]) {
          if (idx + len <= segLow.length) {
            const rawSym = segLow.slice(idx, idx + len);
            if (!/^[a-z]+$/.test(rawSym)) continue;
            const cap = rawSym[0].toUpperCase() + rawSym.slice(1);
            if (typeof ELEMENT_BY_SYMBOL !== "undefined" && ELEMENT_BY_SYMBOL[cap]) {
              const mNum = segLow.slice(idx + len).match(/^\d+(?:\.\d+)?/);
              const numStr = mNum ? mNum[0] : "";
              const tail = solve(idx + len + numStr.length);
              if (tail) {
                const cand = { elems: [cap, ...tail.elems], parts: [cap + numStr, ...tail.parts] };
                if (!best || cand.parts.length < best.parts.length) best = cand;
              }
            }
          }
        }
        memo.set(idx, best);
        return best;
      };
      const dp = solve(0);
      const uniqDp = dp ? [...new Set(dp.elems)] : [];
      if (!dp || uniqDp.length < 2) return null;
      return { elements: uniqDp, canonical: dp.parts.join("") };
    };

    if (!hasUpper && hasDig) {
      return runStrictDp();
    }

    // Strict case-sensitive parser requiring 100% character consumption across Z=1..118
    const hydrateParts = seg.split(/[*·•]/);
    let caseFailed = hydrateParts.some(hp => !hp);
    const hElems = [];
    const hCanon = [];
    if (!caseFailed) {
      for (const hp of hydrateParts) {
        let i = 0;
        let localCanon = "";
        let depth = 0;
        let countElems = 0;
        const mLead = hp.match(/^\d+(?:\.\d+)?(?=[A-Za-z(\[])/);
        if (mLead) {
          localCanon += mLead[0];
          i += mLead[0].length;
        }
        while (i < hp.length) {
          const ch = hp[i];
          if (ch === "(" || ch === "[") {
            depth++;
            localCanon += ch;
            i++;
          } else if (ch === ")" || ch === "]") {
            depth--;
            if (depth < 0) { caseFailed = true; break; }
            localCanon += ch;
            i++;
            const mAfter = hp.slice(i).match(/^(?:\d+(?:\.\d+)?(?:[-+][xyz\d.]+)?|[xyz](?![a-z]))/);
            if (mAfter) {
              localCanon += mAfter[0];
              i += mAfter[0].length;
            }
          } else if (ch === ",") {
            localCanon += ",";
            i++;
          } else if (/[A-Z]/.test(ch)) {
            let sym = "";
            if (i + 1 < hp.length && /[a-z]/.test(hp[i + 1])) {
              const two = hp.slice(i, i + 2);
              if (typeof ELEMENT_BY_SYMBOL !== "undefined" && ELEMENT_BY_SYMBOL[two]) sym = two;
            }
            if (!sym && typeof ELEMENT_BY_SYMBOL !== "undefined" && ELEMENT_BY_SYMBOL[ch]) sym = ch;
            if (!sym) { caseFailed = true; break; }
            hElems.push(sym);
            countElems++;
            i += sym.length;
            const mSub = hp.slice(i).match(/^(?:\d+(?:\.\d+)?(?:[-+][xyz\d.]+)?|[xyz](?![a-z]))/);
            const sub = mSub ? mSub[0] : "";
            i += sub.length;
            localCanon += sym + sub;
          } else {
            caseFailed = true;
            break;
          }
        }
        if (caseFailed || depth !== 0 || countElems === 0) {
          caseFailed = true;
          break;
        }
        hCanon.push(localCanon);
      }
    }
    if (!caseFailed) {
      return { elements: [...new Set(hElems)], canonical: hCanon.join("*") };
    }
    if (isAllCaps && hasDig) {
      return runStrictDp();
    }
    return null;
  };

  for (const part of parts) {
    const parsed = parseStrictUnit(part);
    if (!parsed || !parsed.elements.length) return null;
    allElems.push(...parsed.elements);
    canonParts.push(parsed.canonical);
  }

  return {
    elements: [...new Set(allElems)],
    canonical: canonParts.join("/"),
    hasDigit: hasDigitAnywhere,
    hasAlias
  };
}
window.ptParseStrictFormula = ptParseStrictFormula;

function ptValidateLiteratureQuery(queryRaw, extraKw) {
  const raw = String(queryRaw || "").trim();
  if (!raw) return { ok: false, kind: "empty", raw };
  const strict = ptParseStrictFormula(raw);
  if (!strict) {
    return { ok: false, kind: "invalid", raw };
  }
  if (strict.elements.length === 1 && !strict.hasDigit && !strict.hasAlias && String(extraKw || "").trim().length < 3) {
    const sym = strict.elements[0];
    const sugg = _ptBuildFormulaSuggestionsFromBasket([sym]).suggestions.filter(f => f !== sym);
    return { ok: false, kind: "too_broad", sym, raw, suggestions: sugg };
  }
  return { ok: true, query: strict.canonical, parsed: strict };
}

function _ptIsSpaceGroupPolar(sgStr, itNum) {
  const n = Number(itNum);
  const polarITs = new Set([1, 3, 4, 5, 6, 7, 8, 9, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 75, 76, 77, 78, 79, 80, 99, 100, 101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 143, 144, 145, 146, 156, 157, 158, 159, 160, 161, 168, 169, 170, 171, 172, 173, 183, 184, 185, 186]);
  if (polarITs.has(n)) return true;
  if (sgStr && /P\s*3\s*m\s*1|P\s*4\s*m\s*m|P\s*63\s*m\s*c|R\s*3\s*m|R\s*3\s*c|P\s*m\s*n\s*21|A\s*m\s*m\s*2|C\s*c\b/i.test(sgStr)) return true;
  return false;
}

// ============================================================================
// Live Multi-Database Crystal Explorer (Site DB + Atlas + MC2D + MC3D + Alexandria)
// ============================================================================

async function _ptFetchJsonWithTimeout(url, timeoutMs = 9000) {
  const ctrl = new AbortController();
  const tid = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const resp = await fetch(url, { signal: ctrl.signal });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    return await resp.json();
  } finally {
    clearTimeout(tid);
  }
}

function _ptGetSiteAndAtlasMatches(basket, elMode, excludeSet, kw, dimF, symF, egF, classF, propF) {
  const out = [];
  const seenKey = new Set();

  // 1) Real Saved Website Database Structures (STATE.structures)
  if (typeof STATE !== "undefined" && Array.isArray(STATE.structures)) {
    STATE.structures.forEach(s => {
      const f = (s.chemical_formula || s.formula || s.name || "").replace(/\s+/g, "");
      if (!f) return;
      const sgStr = s.space_group || "P 1";
      const itNum = Number(s.space_group_it) || null;
      const polar = _ptIsSpaceGroupPolar(sgStr, itNum);
      const is2d = Number(s.c) > 15 || /2D|Janus|Mo2Si|MoSi/i.test(`${s.name || ""} ${s.crystal_system || ""}`);
      const hasRealCif = Boolean(s.cif_content || s.raw_cif);
      const props = [];
      if (Number(s.bandgap_ev) > 0.05) props.push("Semiconductor"); else props.push("Metal");
      if (Number(s.bandgap_ev) >= 3.0) props.push("Wide-Bandgap");
      if (polar) props.push("Polar", "Piezoelectric");
      if (/janus/i.test(s.name || "")) props.push("Rashba");
      out.push({
        source: "site",
        structId: s.id,
        hasRealCif,
        formula: f,
        name: s.name || f,
        family: s.crystal_system || "Site Structure",
        dim: is2d ? "2D" : "3D",
        sg: sgStr,
        it: itNum,
        polar,
        eg: Number.isFinite(Number(s.bandgap_ev)) ? Number(s.bandgap_ev) : null,
        hull: null,
        mag: null,
        props,
        note: `${s.dft_code || "DFT"} · ${s.dft_functional || "PBE"} (${s.project_folder || "Website DB"})`,
        extUrl: null
      });
    });
  }

  // 2) Curated Verified Reference Atlas
  PT_MATERIALS_ATLAS.forEach(m => {
    out.push({ ...m, source: "atlas", hull: 0, mag: null, extUrl: null, hasRealCif: false });
  });

  return out.filter(item => {
    let counts = {};
    try { counts = typeof parseChemicalFormula === "function" ? parseChemicalFormula(item.formula) : {}; } catch {}
    const syms = Object.keys(counts);
    const symsLow = syms.map(x => x.toLowerCase());
    if (excludeSet.size && symsLow.some(s => excludeSet.has(s))) return false;
    if (basket.length && elMode !== "ignore") {
      if (elMode === "all_selected" && !basket.every(b => counts[b])) return false;
      if (elMode === "any_selected" && !basket.some(b => counts[b])) return false;
      if (elMode === "exact_subset" && !(syms.length > 0 && syms.every(s => basket.includes(s)))) return false;
    }
    if (kw) {
      const hay = `${item.formula} ${item.name} ${item.family} ${item.sg} ${item.props.join(" ")} ${item.note}`.toLowerCase();
      if (!hay.includes(kw)) return false;
    }
    if (classF !== "all" && !`${item.family} ${item.name}`.toLowerCase().includes(classF.toLowerCase().split(" ")[0])) return false;
    if (propF !== "all" && !item.props.some(p => p.toLowerCase().includes(propF.toLowerCase().split(" ")[0])) && !item.note.toLowerCase().includes(propF.toLowerCase().split(" ")[0])) return false;
    if (dimF !== "all" && item.dim !== dimF) return false;
    if (symF === "polar" && !item.polar) return false;
    if (symF === "centro" && item.polar) return false;
    if (egF !== "all" && item.eg !== null) {
      if (egF === "metal" && item.eg > 0.05) return false;
      if (egF === "narrow" && (item.eg <= 0.05 || item.eg > 1.5)) return false;
      if (egF === "visible" && (item.eg <= 1.5 || item.eg > 3.2)) return false;
      if (egF === "wide" && item.eg <= 3.2) return false;
    }
    const key = `${item.source}_${item.formula}_${item.name}`;
    if (seenKey.has(key)) return false;
    seenKey.add(key);
    return true;
  });
}

function _ptParseOptimadeRecord(dbKey, rec, excludeSet, strictBasket) {
  const a = rec?.attributes || {};
  const rawFormula = a.chemical_formula_reduced || a.chemical_formula_descriptive || "";
  if (!rawFormula) return null;
  const elems = Array.isArray(a.elements) ? a.elements : [];
  if (excludeSet.size && elems.some(e => excludeSet.has(e.toLowerCase()))) return null;
  if (strictBasket && !(elems.length > 0 && elems.every(e => strictBasket.includes(e)))) return null;

  const sgSym = a._alexandria_space_group || a.space_group_symbol_hermann_mauguin || a.space_group_it_number || null;
  const itNum = a.space_group_it_number || (typeof a._alexandria_space_group === "number" ? a._alexandria_space_group : null);
  const polar = _ptIsSpaceGroupPolar(String(sgSym || ""), itNum);
  const hull = Number.isFinite(a._alexandria_hull_distance) ? Number(a._alexandria_hull_distance) : null;
  const eForm = Number.isFinite(a._alexandria_formation_energy_per_atom) ? Number(a._alexandria_formation_energy_per_atom) : null;
  const egRaw = a._alexandria_band_gap ?? a._mcloud_band_gap;
  const eg = Number.isFinite(egRaw) ? Number(egRaw) : null;
  const magRaw = a._alexandria_magnetization ?? a._mcloud_total_magnetization;
  const mag = Number.isFinite(magRaw) ? Math.abs(Number(magRaw)) : null;

  let aLen = null, bLen = null, cLen = null;
  if (Array.isArray(a.lattice_vectors) && a.lattice_vectors.length === 3) {
    const nrm = v => Math.hypot(v[0] || 0, v[1] || 0, v[2] || 0);
    aLen = nrm(a.lattice_vectors[0]);
    bLen = nrm(a.lattice_vectors[1]);
    cLen = nrm(a.lattice_vectors[2]);
  }
  const dim = (dbKey === "mc2d" || a.nperiodic_dimensions === 2) ? "2D" : "3D";
  const srcDbInfo = a._mcloud_source_db ? `${a._mcloud_source_db} ${a._mcloud_source_db_id || ""}`.trim() : "";

  let extUrl = null;
  if (dbKey === "mc2d") extUrl = `https://www.materialscloud.org/discover/mc2d/details/${encodeURIComponent(rec.id)}`;
  else if (dbKey === "mc3d") extUrl = `https://www.materialscloud.org/discover/mc3d/details/${encodeURIComponent(a._mcloud_mc3d_id || rec.id)}`;
  else if (dbKey === "alexandria") extUrl = `https://alexandria.icams.rub.de/pbe/v1/structures/${encodeURIComponent(rec.id)}`;

  const props = [];
  if (eg !== null) props.push(eg > 0.05 ? `Semiconductor (${eg.toFixed(2)} eV)` : "Metallic");
  if (mag !== null && mag > 0.1) props.push(`Magnetic (${mag.toFixed(2)} μ_B)`);
  if (polar) props.push("Polar (NCS)");
  if (srcDbInfo) props.push(`Expt Src: ${srcDbInfo}`);

  return {
    source: dbKey,
    id: rec.id,
    hasRealCif: false,
    formula: rawFormula,
    name: dbKey === "mc2d" ? `MC2D Monolayer (${rawFormula})`
      : (dbKey === "mc3d" ? `MC3D Verified Crystal (${srcDbInfo || rawFormula})` : `Alexandria PBE Phase (${rawFormula})`),
    family: dbKey === "mc2d" ? "2D Monolayer" : "DFT Crystal",
    dim,
    sg: sgSym ? (typeof sgSym === "number" ? `IT #${sgSym}` : String(sgSym)) : "Symmetry Unassigned",
    it: itNum,
    polar,
    eg,
    hull,
    eForm,
    mag,
    nsites: a.nsites || null,
    latticeStr: aLen ? `a=${aLen.toFixed(2)}, b=${bLen.toFixed(2)}, c=${cLen.toFixed(2)} Å` : "",
    props,
    note: dbKey === "alexandria" && eForm !== null
      ? `ΔH_f = ${eForm.toFixed(3)} eV/at · E_hull = ${hull !== null ? hull.toFixed(3) : "?"} eV/at (${a.nsites || "?"} sites)`
      : `${dim} structure · ${a.nsites || "?"} sites${srcDbInfo ? ` · Provenance: ${srcDbInfo}` : ""}`,
    extUrl
  };
}

function _ptHasActiveMatCriteria() {
  const basket = PT_STUDIO_STATE.selectedSymbols || [];
  const kw = (document.getElementById("pt-search-text")?.value || "").trim();
  const ex = (document.getElementById("pt-exclude-el")?.value || "").trim();
  const classF = document.getElementById("pt-class-filter")?.value || "all";
  const propF = document.getElementById("pt-prop-filter")?.value || "all";
  const dimF = document.getElementById("pt-dim-filter")?.value || "all";
  const symF = document.getElementById("pt-sym-filter")?.value || "all";
  const egF = document.getElementById("pt-eg-filter")?.value || "all";
  const srcF = PT_STUDIO_STATE.sourceFilter || "all";
  return basket.length > 0 || kw.length > 0 || ex.length > 0
    || classF !== "all" || propF !== "all" || dimF !== "all"
    || symF !== "all" || egF !== "all" || srcF !== "all";
}

async function searchLiveMaterialsCombined(forceLive = true) {
  const basket = [...PT_STUDIO_STATE.selectedSymbols];
  const elMode = document.getElementById("pt-el-mode")?.value || "all_selected";
  const exInput = (document.getElementById("pt-exclude-el")?.value || "").split(/[,;\s]+/).map(s => s.trim().toLowerCase()).filter(Boolean);
  const excludeSet = new Set(exInput);
  const kw = (document.getElementById("pt-search-text")?.value || "").trim().toLowerCase();
  const classF = document.getElementById("pt-class-filter")?.value || "all";
  const propF = document.getElementById("pt-prop-filter")?.value || "all";
  const dimF = document.getElementById("pt-dim-filter")?.value || "all";
  const symF = document.getElementById("pt-sym-filter")?.value || "all";
  const egF = document.getElementById("pt-eg-filter")?.value || "all";
  const hullOnly = Boolean(document.getElementById("pt-hull-only")?.checked);

  if (!_ptHasActiveMatCriteria()) {
    PT_STUDIO_STATE.liveMatLoading = false;
    PT_STUDIO_STATE.liveMatResults = [];
    PT_STUDIO_STATE.liveMatStatus = {};
    updateLiveMatStatusBanner();
    renderMaterialsDiscoveryCards();
    return;
  }

  // Instant Local Results First
  const localMatches = _ptGetSiteAndAtlasMatches(basket, elMode, excludeSet, kw, dimF, symF, egF, classF, propF);
  PT_STUDIO_STATE.liveMatResults = localMatches;
  renderMaterialsDiscoveryCards();

  // Check if live OPTIMADE query is requested ONLY from selected basket or strictly valid chemical formula
  let queryElems = [...basket];
  if (!queryElems.length && kw) {
    const strictKw = ptParseStrictFormula(document.getElementById("pt-search-text")?.value || "");
    if (strictKw && strictKw.elements.length) {
      queryElems = strictKw.elements;
    }
  }
  if (!forceLive || !queryElems.length || elMode === "ignore") {
    PT_STUDIO_STATE.liveMatLoading = false;
    updateLiveMatStatusBanner();
    return;
  }

  const filterOp = (elMode === "any_selected") ? "HAS ANY" : "HAS ALL";
  const quotedElems = queryElems.map(e => `"${e}"`).join(",");
  let optFilter = `elements ${filterOp} ${quotedElems}`;
  if (elMode === "exact_subset" && queryElems.length >= 1) {
    optFilter = `elements HAS ALL ${quotedElems} AND nelements=${queryElems.length}`;
  }
  const cacheKey = `${optFilter}|${elMode}|${hullOnly}|${excludeSet.size}`;
  if (PT_STUDIO_STATE.matCache.has(cacheKey)) {
    const cached = PT_STUDIO_STATE.matCache.get(cacheKey);
    PT_STUDIO_STATE.liveMatStatus = cached.status;
    PT_STUDIO_STATE.liveMatResults = _ptMergeAndCleanMaterials(localMatches, cached.ext, dimF, symF, egF, hullOnly, kw);
    PT_STUDIO_STATE.liveMatLoading = false;
    updateLiveMatStatusBanner();
    renderMaterialsDiscoveryCards();
    _ptRefreshLitSuggestionsAfterLive();
    return;
  }

  PT_STUDIO_STATE.liveMatLoading = true;
  PT_STUDIO_STATE.liveMatStatus = { mc2d: "⏳", mc3d: "⏳", alexandria: "⏳" };
  updateLiveMatStatusBanner();

  const endpoints = [
    ["mc2d", `https://optimade.materialscloud.org/main/mc2d/v1/structures?filter=${encodeURIComponent(optFilter)}&page_limit=18`],
    ["mc3d", `https://optimade.materialscloud.org/main/mc3d-pbe-v1/v1/structures?filter=${encodeURIComponent(optFilter)}&page_limit=18`],
    ["alexandria", `https://alexandria.icams.rub.de/pbe/v1/structures?filter=${encodeURIComponent(optFilter)}&sort=_alexandria_hull_distance&page_limit=24`]
  ];

  const strictBasket = elMode === "exact_subset" ? queryElems : null;
  const extItems = [];
  const dbStatus = {};

  await Promise.all(endpoints.map(async ([dbKey, url]) => {
    try {
      const json = await _ptFetchJsonWithTimeout(url, 8500);
      const rows = Array.isArray(json?.data) ? json.data : [];
      let kept = 0;
      rows.forEach(rec => {
        const item = _ptParseOptimadeRecord(dbKey, rec, excludeSet, strictBasket);
        if (item) {
          extItems.push(item);
          kept++;
        }
      });
      dbStatus[dbKey] = `✓ ${kept}`;
    } catch {
      dbStatus[dbKey] = "offline";
    }
  }));

  // Cleanly deduplicate external results per (source + formula + space group), keeping lowest hull energy
  const dedupedExtMap = new Map();
  extItems.forEach(it => {
    const dk = `${it.source}|${it.formula}|${it.sg}`;
    const prev = dedupedExtMap.get(dk);
    if (!prev || ((it.hull ?? 99) < (prev.hull ?? 99))) dedupedExtMap.set(dk, it);
  });
  const dedupedExt = [...dedupedExtMap.values()];

  PT_STUDIO_STATE.matCache.set(cacheKey, { status: dbStatus, ext: dedupedExt });
  PT_STUDIO_STATE.liveMatStatus = dbStatus;
  PT_STUDIO_STATE.liveMatResults = _ptMergeAndCleanMaterials(localMatches, dedupedExt, dimF, symF, egF, hullOnly, kw);
  PT_STUDIO_STATE.liveMatLoading = false;
  updateLiveMatStatusBanner();
  renderMaterialsDiscoveryCards();
  _ptRefreshLitSuggestionsAfterLive();
}
window.searchLiveMaterialsCombined = searchLiveMaterialsCombined;

function _ptMergeAndCleanMaterials(localArr, extArr, dimF, symF, egF, hullOnly, kw) {
  const filteredExt = (extArr || []).filter(item => {
    if (hullOnly && item.hull !== null && item.hull > 0.15) return false;
    if (dimF !== "all" && item.dim !== dimF) return false;
    if (symF === "polar" && !item.polar) return false;
    if (symF === "centro" && item.polar) return false;
    if (kw && !`${item.formula} ${item.name} ${item.sg} ${item.note}`.toLowerCase().includes(kw)) {
      // keep OPTIMADE element match if kw looks like just symbols
      if (!/^[a-z0-9,\s]+$/i.test(kw)) return false;
    }
    if (egF !== "all" && item.eg !== null) {
      if (egF === "metal" && item.eg > 0.05) return false;
      if (egF === "narrow" && (item.eg <= 0.05 || item.eg > 1.5)) return false;
      if (egF === "visible" && (item.eg <= 1.5 || item.eg > 3.2)) return false;
      if (egF === "wide" && item.eg <= 3.2) return false;
    }
    return true;
  });
  return [...localArr, ...filteredExt];
}

function setPtSourceFilter(src) {
  PT_STUDIO_STATE.sourceFilter = src || "all";
  document.querySelectorAll(".pt-src-pill-btn").forEach(b => {
    b.classList.toggle("active", b.dataset.src === PT_STUDIO_STATE.sourceFilter);
  });
  if (PT_STUDIO_STATE.sourceFilter !== "all" && !PT_STUDIO_STATE.liveMatResults.length) {
    searchLiveMaterialsCombined(false);
  } else {
    renderMaterialsDiscoveryCards();
  }
}
window.setPtSourceFilter = setPtSourceFilter;

function updateLiveMatStatusBanner() {
  const el = document.getElementById("pt-live-db-status");
  if (!el) return;
  const st = PT_STUDIO_STATE.liveMatStatus || {};
  const chips = [
    ["MC2D (2D DFT)", st.mc2d],
    ["MC3D (ICSD/MPDS)", st.mc3d],
    ["Alexandria (Hull DFT)", st.alexandria]
  ].map(([lbl, val]) => {
    const v = val || "ready";
    const cls = v.startsWith("✓") ? "background:#ecfdf5; color:#047857; border-color:#a7f3d0;"
      : (v === "offline" ? "background:#f1f5f9; color:#64748b; border-color:#cbd5e1;" : "background:#fffbeb; color:#92400e; border-color:#fde68a;");
    return `<span style="font-size:11px; font-weight:700; padding:2px 8px; border-radius:999px; border:1px solid; ${cls}">${lbl}: ${escapeHtml(v)}</span>`;
  }).join(" ");
  el.innerHTML = `<span style="font-size:11.5px; font-weight:700; color:#475569;">Live Crystal DBs:</span> ${chips}`;
}

function renderMaterialsDiscoveryCards() {
  const outEl = document.getElementById("pt-discovery-results");
  const countBadge = document.getElementById("pt-discovery-count");
  if (!outEl) return;

  if (!_ptHasActiveMatCriteria()) {
    if (countBadge) {
      countBadge.textContent = "Select elements";
      countBadge.className = "badge badge-slate";
    }
    outEl.innerHTML = `<div class="pt-empty-state">
      Select one or more elements in the Periodic Table above (or type a formula / pick a property filter) to discover verified compounds across Site DB, Reference Atlas, and Live Crystal DBs.
    </div>`;
    return;
  }

  const srcF = PT_STUDIO_STATE.sourceFilter || "all";
  const all = PT_STUDIO_STATE.liveMatResults || [];
  const items = srcF === "all" ? all : all.filter(i => i.source === srcF);

  if (countBadge) {
    countBadge.textContent = `${items.length} real match${items.length === 1 ? "" : "es"}`;
    countBadge.className = "badge badge-amber";
  }
  if (!items.length) {
    const kwRaw = (document.getElementById("pt-search-text")?.value || "").trim();
    const hasBasket = (PT_STUDIO_STATE.selectedSymbols || []).length > 0;
    const msg = (!hasBasket && kwRaw && !ptParseStrictFormula(kwRaw))
      ? `No verified materials matched "<strong>${escapeHtml(kwRaw)}</strong>". Enter a valid chemical formula (e.g. <strong>MoSi₂N₂P₂</strong>, <strong>Fe₃GeTe₂</strong>, <strong>BaTiO₃</strong>), space group (e.g. <code>P3m1</code>), or select elements above.`
      : "No verified materials matched these exact criteria across local/live databases. Try switching Element Filter to <strong>Contains ALL</strong> / <strong>Match ANY</strong>, or adjust your formula.";
    outEl.innerHTML = `<div class="pt-empty-state">
      ${PT_STUDIO_STATE.liveMatLoading
        ? "⏳ Querying Materials Cloud (MC2D / MC3D) &amp; Alexandria DFT databases for verified compounds..."
        : msg}
    </div>`;
    return;
  }

  const srcBadgeMap = {
    site:       { label: "🗄️ Site DB", cls: "badge-amber" },
    atlas:      { label: "📘 Ref Atlas", cls: "badge-slate" },
    mc2d:       { label: "🟢 MC2D 2D", cls: "badge-green" },
    mc3d:       { label: "🏛️ MC3D Crystal", cls: "badge-blue" },
    alexandria: { label: "🧪 Alexandria", cls: "badge-purple" }
  };

  outEl.innerHTML = items.slice(0, 60).map(item => {
    let counts = {};
    try { counts = typeof parseChemicalFormula === "function" ? parseChemicalFormula(item.formula) : {}; } catch {}
    const desc = _ptComputeFormulaDescriptors(counts) || { dEn: 0, ionicity: 0, mass: 0, vec: 0 };
    const sb = srcBadgeMap[item.source] || { label: item.source, cls: "badge-slate" };
    const hullPill = item.hull !== null
      ? `<span class="pt-prop-tag" style="background:${item.hull <= 0.05 ? "#ecfdf5" : (item.hull <= 0.15 ? "#fefce8" : "#fff1f2")}; color:${item.hull <= 0.05 ? "#047857" : (item.hull <= 0.15 ? "#854d0e" : "#be185d")}; border-color:rgba(0,0,0,0.08);">E_hull = ${item.hull.toFixed(3)} eV/at ${item.hull <= 0.05 ? "✓ Stable" : ""}</span>`
      : "";
    return `
      <div class="pt-mat-card ${item.source === "site" ? "pt-mat-sitedb" : ""}">
        <div class="pt-mat-top">
          <div>
            <div class="pt-mat-formula">${_ptFormatFormulaHtml(item.formula)}</div>
            <div class="pt-mat-name">${escapeHtml(item.name)}</div>
          </div>
          <span class="badge ${sb.cls}" style="font-size:10.5px;">${sb.label}</span>
        </div>
        <div class="pt-mat-meta">
          <span><strong>${escapeHtml(item.dim)}</strong> · <code>${escapeHtml(item.sg)}</code>${item.it ? ` (#${item.it})` : ""}</span>
          <span>${item.polar ? '<span style="color:#be185d; font-weight:700;">Polar (NCS)</span>' : "Non-Polar / Unspec."}</span>
          <span><strong>E_g:</strong> ${item.eg !== null ? (item.eg > 0.05 ? `${item.eg.toFixed(2)} eV` : "Metallic") : "N/A"}</span>
        </div>
        <div class="pt-mat-stats">
          <span>Δχ = ${desc.dEn.toFixed(2)} (${desc.ionicity.toFixed(0)}% ionic)</span>
          <span>M = ${desc.mass.toFixed(1)} g/mol</span>
          ${item.latticeStr ? `<span>${escapeHtml(item.latticeStr)}</span>` : ""}
        </div>
        <div class="pt-mat-tags">
          ${hullPill}
          ${(item.props || []).slice(0, 3).map(p => `<span class="pt-prop-tag">${escapeHtml(p)}</span>`).join("")}
        </div>
        <div class="pt-mat-note">${escapeHtml(item.note)}</div>
        <div class="pt-mat-actions">
          <button type="button" class="btn btn-primary btn-sm" onclick="ptInspectMaterialLiterature('${escapeHtml(item.formula)}')">📚 Papers &amp; Potential</button>
          <button type="button" class="btn btn-outline btn-sm" onclick="setQuickFormula('${escapeHtml(item.formula)}', 2.0); switchToolkitSubTab('stoich')">⚖️ Weigh</button>
          ${item.source === "site" && item.hasRealCif && item.structId ? `<button type="button" class="btn btn-outline btn-sm" onclick="openStructureInCastepStudio(${item.structId})">⚡ Site 3D DB</button>` : ""}
          ${item.extUrl ? `<a href="${escapeHtml(item.extUrl)}" target="_blank" rel="noopener" class="btn btn-outline btn-sm" style="text-decoration:none;">🔗 Source ↗</a>` : ""}
        </div>
      </div>
    `;
  }).join("");
}

// ============================================================================
// Live Scientific Literature & Research Potential Engine (Expt vs DFT + Multi-Source)
// ============================================================================

function ptClassifyPaperMethod(title, abstract, venue, docType = "") {
  const txt = _ptNormalizeTextToken(`${title || ""} ${abstract || ""} ${venue || ""}`);
  const isRev = /\b(review|recent advances|progress in|perspectives on|overview of|state of the art|tutorial review)\b/i.test(txt)
    || /^(review|book-chapter)$/i.test(String(docType || ""));
  const isExpt = /\b(experiment\w*|synthesi[sz]\w*|fabricat\w*|chemical vapor deposition|cvd|pvd|mbe|molecular beam epitaxy|exfoliat\w*|hydrothermal|sol[- ]gel|solid[- ]state reaction|single crystals?|polycrystalline|thin films?|grown(?: on| by| via)?|growth|co[- ]?deposition|deposition|anneal\w*|epitax\w*|magnetotransport|hall bar|hall resistivity|moke|kerr effect|kerr rotation|squid|vsm|vibrating sample|arpes|stm|flakes?|nanoflakes?|bulk crystals?|xrd|x[- ]ray diffraction|tem|hrtem|stem|sem|afm|xps|raman spectro|photoluminescence|hall measurement|transistor|fet|photodetector|supercapacitor|lithium[- ]ion|electrocatal|in situ|measured|measurement\w*|flux[- ]ratio|sapphire|gaas|cyclic voltammetry|faradaic efficiency|prepared by)\b/i.test(txt);
  const isDft = /\b(dft|density functional|first[- ]principles?|ab[- ]initio|vasp|castep|quantum espresso|wien2k|siesta|fhi[- ]aims|kohn[- ]sham|hse06|pbe|gga\+u|hubbard|gw approximation|wannier|band structure|electronic structure|ab initio molecular|aimd|first principles|phonons?|magnetic anisotropy energy|berry curvature|theoretical\w*|computational\w*|predict(?:ed|ing|ion)\b|magnetic anisotropy|spin[- ]orbit|high[- ]throughput|monte carlo|tight[- ]binding|strain[- ]modulated|external electric field|half[- ]metallicity|bader charge|quantum capacitance|band alignment|work function|gibbs free energy|adsorbed \d*d transition)\b/i.test(txt)
    || (!isExpt && /\b(tunable .* properties of .* monolayer|electronic and optical .* monolayer|photocatalytic .* janus monolayer|hydrogen production on .* janus|ohmic contacts)\b/i.test(txt));
  if (isExpt && isDft) return { kind: "both", label: "🔬💻 Expt + DFT" };
  if (isExpt) return { kind: "expt", label: "🔬 Experimental" };
  if (isDft) return { kind: "dft", label: "💻 DFT / Theory" };
  if (isRev) return { kind: "review", label: "📖 Review" };
  return { kind: "general", label: "📄 Article" };
}

function ptExtractPaperTopics(title, abstract, oaTopics) {
  const txt = _ptNormalizeTextToken(`${title || ""} ${abstract || ""} ${(oaTopics || []).join(" ")}`);
  const tags = [];
  const rules = [
    ["Magnetism & Spin", /\b(magnet\w*|spin\w*|ferromagnet\w*|antiferro\w*|skyrmion\w*|dzyaloshinskii|dmi\b|anisotropy|curie temperature|spintronic\w*|hall effect|moke)\b/i],
    ["Ferroelectric & Piezo", /\b(ferroelectric\w*|piezoelectric\w*|polariz\w*|switching|dipole\b|multiferroic\w*|dielectric\w*|rashba)\b/i],
    ["Electronics & Heterostructure", /\b(electronic structure|band structure|bandgap|band gap|heterostructure\w*|vdw heterostructure|schottky|ohmic|transistor|fet\b|mobility|valley|topological|weyl|dirac|contact)\b/i],
    ["Optics & Photonics", /\b(optical|optoelectronic|photoluminesc\w*|absorption|exciton\w*|photodetect\w*|photovoltaic\w*|shg\b|nonlinear optic\w*|kerr)\b/i],
    ["Catalysis & Energy", /\b(cataly\w*|photocataly\w*|hydrogen production|hydrogen evolution|her\b|oer\b|orr\b|water[- ]splitting|battery|batteries|anode|capacitance|co2 reduction|fuel cell)\b/i],
    ["Growth, Film & Device", /\b(synthesi\w*|grown|growth|epitax\w*|cvd\b|mbe\b|thin film\w*|exfoliat\w*|xrd\b|tem\b|stm\b|device|fabricat\w*)\b/i],
    ["Strain, Defects & Thermal", /\b(strain\w*|defect\w*|vacanc\w*|doping|dopant|adsorb\w*|adatom|phonon\w*|thermal|thermoelectric|stability|aimd|molecular dynamics)\b/i]
  ];
  for (const [label, re] of rules) {
    if (re.test(txt)) tags.push(label);
  }
  return tags.slice(0, 3);
}

function _ptBuildFormulaSearchVariants(rawQuery) {
  const norm = _ptNormalizeTextToken(rawQuery);
  const compact = _ptNormalizeCompactToken(rawQuery);
  const tokens = norm.split(/\s+/).filter(Boolean);
  const compactTokens = compact.split(/\s+/).filter(Boolean);
  if (!tokens.length) return null;

  const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  // Build variant regexes for token sequence AND trailing anion swaps (e.g. MoSi2N2P2 <-> MoSi2P2N2)
  const regexListPerToken = compactTokens.map(tok => {
    const alts = [esc(tok)];
    // Handle trailing swapped pair e.g. ...n2p2 <-> ...p2n2
    const mSwap = tok.match(/^([a-z0-9]+)([a-z]+\d+)([a-z]+\d+)$/i);
    if (mSwap && mSwap[2] !== mSwap[3]) {
      alts.push(esc(`${mSwap[1]}${mSwap[3]}${mSwap[2]}`));
    }
    return new RegExp(`(?:^|[^a-z0-9])(?:${alts.join("|")})(?:[^a-z0-9]|$)`, "i");
  });

  return {
    norm,
    compact,
    tokens,
    regexes: regexListPerToken,
    matchesText(titleStr, absStr = "") {
      const n = _ptNormalizeTextToken(`${titleStr || ""} ${absStr || ""}`);
      const c = _ptNormalizeCompactToken(`${titleStr || ""} ${absStr || ""}`);
      return this.regexes.every(re => re.test(n) || re.test(c));
    }
  };
}

function _ptReconstructOpenAlexAbstract(invIdx) {
  if (!invIdx || typeof invIdx !== "object") return "";
  const words = [];
  Object.entries(invIdx).forEach(([word, positions]) => {
    if (Array.isArray(positions)) {
      positions.forEach(p => { words[p] = word; });
    }
  });
  return words.filter(Boolean).join(" ").slice(0, 900);
}

function _ptOpenAireStr(val) {
  if (!val) return "";
  if (typeof val === "string") return val.trim();
  if (Array.isArray(val)) return _ptOpenAireStr(val[0]);
  if (typeof val === "object" && typeof val.$ === "string") return val.$.trim();
  return "";
}

function _ptOrderSymbolsForFormula(syms) {
  const rank = sym => {
    const nonMetalOrder = { Si: 55, Ge: 56, B: 60, C: 65, N: 70, P: 71, As: 72, Sb: 73, Bi: 74, O: 80, S: 81, Se: 82, Te: 83, F: 90, Cl: 91, Br: 92, I: 93, H: 99 };
    if (nonMetalOrder[sym]) return nonMetalOrder[sym];
    const el = typeof ELEMENT_BY_SYMBOL !== "undefined" ? ELEMENT_BY_SYMBOL[sym] : null;
    if (!el) return 30;
    if (el.cat === "alkali" || el.cat === "alkaline") return 10;
    return 25;
  };
  return [...syms].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
}

function _ptBuildFormulaSuggestionsFromBasket(basket) {
  if (!Array.isArray(basket) || !basket.length) return { primaryFormula: "", suggestions: [] };
  const exactHits = [];
  const supersetHits = [];
  const seen = new Set();

  const pool = [
    ...(PT_STUDIO_STATE.liveMatResults || []),
    ...(typeof PT_MATERIALS_ATLAS !== "undefined" ? PT_MATERIALS_ATLAS : [])
  ];
  // Put Site DB / Atlas first, then lowest hull
  const scoreSource = it => (it.source === "site" ? 0 : (it.source === "atlas" ? 1 : 2));
  pool.sort((a, b) => scoreSource(a) - scoreSource(b) || ((a.hull ?? 9) - (b.hull ?? 9)));

  pool.forEach(it => {
    const f = String(it.formula || "").replace(/\s+/g, "").trim();
    if (!f || seen.has(f)) return;
    let cnt = {};
    try { cnt = typeof parseChemicalFormula === "function" ? parseChemicalFormula(f) : {}; } catch {}
    const syms = Object.keys(cnt);
    if (!syms.length) return;
    if (basket.every(b => cnt[b])) {
      seen.add(f);
      if (syms.length === basket.length) exactHits.push(f);
      else supersetHits.push(f);
    }
  });

  const combined = [...exactHits, ...supersetHits].slice(0, 7);
  if (!combined.length && basket.length <= 5) {
    combined.push(_ptOrderSymbolsForFormula(basket).join(""));
  }
  return {
    primaryFormula: combined[0] || _ptOrderSymbolsForFormula(basket).join(" "),
    suggestions: combined
  };
}

function renderPtLitSuggestions() {
  const box = document.getElementById("pt-lit-suggestions");
  if (!box) return;
  const basket = PT_STUDIO_STATE.selectedSymbols || [];
  if (!basket.length) {
    box.innerHTML = "";
    box.style.display = "none";
    return;
  }
  const { suggestions } = _ptBuildFormulaSuggestionsFromBasket(basket);
  if (!suggestions.length) {
    box.innerHTML = "";
    box.style.display = "none";
    return;
  }
  const currentQ = (document.getElementById("pt-lit-query")?.value || PT_STUDIO_STATE.litState.query || "").trim().toLowerCase();
  box.style.display = "flex";
  box.innerHTML = `
    <span style="font-size:11px; font-weight:700; color:#475569;">From selected elements (${escapeHtml(basket.join(" · "))}):</span>
    ${suggestions.map(f => `
      <button type="button" class="pt-sugg-chip ${f.toLowerCase() === currentQ ? "active" : ""}"
        onclick="ptSelectSuggestedFormula('${escapeHtml(f)}')">${_ptFormatFormulaHtml(f)}</button>
    `).join("")}
  `;
}

function _ptSyncLitFromBasket(triggerLitSearch = false) {
  if (PT_STUDIO_STATE.litDebounceTimer) {
    clearTimeout(PT_STUDIO_STATE.litDebounceTimer);
    PT_STUDIO_STATE.litDebounceTimer = null;
  }
  const qEl = document.getElementById("pt-lit-query");
  const basket = PT_STUDIO_STATE.selectedSymbols || [];
  renderPtLitSuggestions();

  if (!basket.length) {
    if (!PT_STUDIO_STATE.litManualQuery) {
      if (qEl) qEl.value = "";
      PT_STUDIO_STATE.litState.query = "";
      PT_STUDIO_STATE.litState.papers = [];
      PT_STUDIO_STATE.litState.totalIndexed = 0;
      PT_STUDIO_STATE.litState.sourcesStatus = {};
      PT_STUDIO_STATE.litState.lastUpdated = "";
      PT_STUDIO_STATE.litState.loading = false;
      PT_STUDIO_STATE.litTopicFilter = "all";
      renderLiveLiteratureReport();
    }
    return;
  }

  const { primaryFormula } = _ptBuildFormulaSuggestionsFromBasket(basket);
  if (!PT_STUDIO_STATE.litManualQuery && primaryFormula) {
    if (qEl) qEl.value = primaryFormula;
    PT_STUDIO_STATE.litState.query = primaryFormula;
    renderPtLitSuggestions();
    if (triggerLitSearch) {
      PT_STUDIO_STATE.litDebounceTimer = setTimeout(() => {
        const latest = _ptBuildFormulaSuggestionsFromBasket(PT_STUDIO_STATE.selectedSymbols).primaryFormula || primaryFormula;
        if (!PT_STUDIO_STATE.litManualQuery && latest && qEl) qEl.value = latest;
        runLiveLiteratureCheck(latest);
      }, basket.length >= 2 ? 950 : 1250);
    }
  }
}

function _ptRefreshLitSuggestionsAfterLive() {
  const basket = PT_STUDIO_STATE.selectedSymbols || [];
  if (!basket.length) return;
  const { primaryFormula } = _ptBuildFormulaSuggestionsFromBasket(basket);
  if (!PT_STUDIO_STATE.litManualQuery && primaryFormula) {
    const qEl = document.getElementById("pt-lit-query");
    if (qEl && qEl.value !== primaryFormula) {
      qEl.value = primaryFormula;
      PT_STUDIO_STATE.litState.query = primaryFormula;
    }
  }
  renderPtLitSuggestions();
}

function onPtLitManualInput(val) {
  const trimmed = String(val || "").trim();
  PT_STUDIO_STATE.litManualQuery = Boolean(trimmed);
  if (PT_STUDIO_STATE.litDebounceTimer) {
    clearTimeout(PT_STUDIO_STATE.litDebounceTimer);
    PT_STUDIO_STATE.litDebounceTimer = null;
  }
  if (!trimmed && !(PT_STUDIO_STATE.selectedSymbols || []).length) {
    PT_STUDIO_STATE.litState.query = "";
    PT_STUDIO_STATE.litState.invalidInfo = null;
    PT_STUDIO_STATE.litState.papers = [];
    PT_STUDIO_STATE.litState.totalIndexed = 0;
    PT_STUDIO_STATE.litState.sourcesStatus = {};
    PT_STUDIO_STATE.litState.lastUpdated = "";
    renderLiveLiteratureReport();
  }
  renderPtLitSuggestions();
}
window.onPtLitManualInput = onPtLitManualInput;

function ptSelectSuggestedFormula(formula) {
  const f = String(formula || "").trim();
  if (!f) return;
  if (PT_STUDIO_STATE.litDebounceTimer) {
    clearTimeout(PT_STUDIO_STATE.litDebounceTimer);
    PT_STUDIO_STATE.litDebounceTimer = null;
  }
  PT_STUDIO_STATE.litManualQuery = false;
  PT_STUDIO_STATE.litState.invalidInfo = null;
  const qEl = document.getElementById("pt-lit-query");
  if (qEl) qEl.value = f;
  renderPtLitSuggestions();
  runLiveLiteratureCheck(f);
}
window.ptSelectSuggestedFormula = ptSelectSuggestedFormula;

function ptInspectMaterialLiterature(formula) {
  PT_STUDIO_STATE.litManualQuery = true;
  PT_STUDIO_STATE.litState.invalidInfo = null;
  const inp = document.getElementById("pt-lit-query");
  if (inp) inp.value = formula || "";
  renderPtLitSuggestions();
  runLiveLiteratureCheck(formula);
  document.getElementById("pt-literature-section")?.scrollIntoView({ behavior: "smooth", block: "start" });
}
window.ptInspectMaterialLiterature = ptInspectMaterialLiterature;

async function runLiveLiteratureCheck(overrideFormula = null) {
  if (PT_STUDIO_STATE.litDebounceTimer) {
    clearTimeout(PT_STUDIO_STATE.litDebounceTimer);
    PT_STUDIO_STATE.litDebounceTimer = null;
  }
  const qEl = document.getElementById("pt-lit-query");
  const kwEl = document.getElementById("pt-lit-keywords");
  let queryRaw = (overrideFormula !== null ? overrideFormula : (qEl?.value || PT_STUDIO_STATE.litState.query || "")).trim();
  if (!queryRaw && PT_STUDIO_STATE.selectedSymbols.length) {
    queryRaw = _ptBuildFormulaSuggestionsFromBasket(PT_STUDIO_STATE.selectedSymbols).primaryFormula;
    if (qEl) qEl.value = queryRaw;
  }
  const extraKw = (kwEl?.value || "").trim();
  if (!queryRaw) {
    PT_STUDIO_STATE.litState.query = "";
    PT_STUDIO_STATE.litState.invalidInfo = null;
    PT_STUDIO_STATE.litState.papers = [];
    PT_STUDIO_STATE.litState.totalIndexed = 0;
    PT_STUDIO_STATE.litState.sourcesStatus = {};
    PT_STUDIO_STATE.litState.loading = false;
    renderLiveLiteratureReport();
    return;
  }

  // Strict Chemical Formula Validation BEFORE touching any external scholarly API!
  const validation = ptValidateLiteratureQuery(queryRaw, extraKw);
  if (!validation.ok) {
    PT_STUDIO_STATE.litState.query = queryRaw;
    PT_STUDIO_STATE.litState.keywords = extraKw;
    PT_STUDIO_STATE.litState.invalidInfo = validation;
    PT_STUDIO_STATE.litState.papers = [];
    PT_STUDIO_STATE.litState.totalIndexed = 0;
    PT_STUDIO_STATE.litState.sourcesStatus = {};
    PT_STUDIO_STATE.litState.loading = false;
    renderLiveLiteratureReport();
    return;
  }

  queryRaw = validation.query;
  const fullQuery = [queryRaw, extraKw].filter(Boolean).join(" ").trim();
  if (qEl && overrideFormula !== null) qEl.value = queryRaw;

  PT_STUDIO_STATE.litState.query = queryRaw;
  PT_STUDIO_STATE.litState.keywords = extraKw;
  PT_STUDIO_STATE.litState.invalidInfo = null;
  PT_STUDIO_STATE.litTopicFilter = "all";
  PT_STUDIO_STATE.litDisplayLimit = 50;

  const cacheKey = fullQuery.toLowerCase();
  if (PT_STUDIO_STATE.litCache.has(cacheKey)) {
    const c = PT_STUDIO_STATE.litCache.get(cacheKey);
    PT_STUDIO_STATE.litState.papers = c.papers;
    PT_STUDIO_STATE.litState.totalIndexed = c.totalIndexed || (c.papers ? c.papers.length : 0);
    PT_STUDIO_STATE.litState.sourcesStatus = c.sourcesStatus;
    PT_STUDIO_STATE.litState.lastUpdated = c.lastUpdated;
    PT_STUDIO_STATE.litState.loading = false;
    renderPtLitSuggestions();
    renderLiveLiteratureReport();
    return;
  }

  PT_STUDIO_STATE.litState.loading = true;
  PT_STUDIO_STATE.litState.totalIndexed = 0;
  PT_STUDIO_STATE.litState.sourcesStatus = { site: "✓", crossref: "⏳", openalex: "⏳", openaire: "⏳", hal: "⏳" };
  renderPtLitSuggestions();
  renderLiveLiteratureReport();

  const matcher = _ptBuildFormulaSearchVariants(queryRaw);
  const kwMatcher = extraKw ? _ptBuildFormulaSearchVariants(extraKw) : null;
  const collected = [];
  const srcStatus = { site: "✓ 0", crossref: "offline", openalex: "offline", openaire: "offline", hal: "offline" };
  let openAlexTotal = 0;

  // 1) Local Saved Website Papers (STATE.papers)
  if (typeof STATE !== "undefined" && Array.isArray(STATE.papers)) {
    let sCnt = 0;
    STATE.papers.forEach(p => {
      const hayTitle = p.title || "";
      const hayBody = `${p.abstract || p.notes || ""} ${p.material || ""} ${p.keywords || ""}`;
      if (matcher && matcher.matchesText(hayTitle, hayBody) && (!kwMatcher || kwMatcher.matchesText(hayTitle, hayBody))) {
        const cls = ptClassifyPaperMethod(p.title, p.abstract || p.notes, p.journal);
        const topics = ptExtractPaperTopics(p.title, p.abstract || p.notes, []);
        collected.push({
          title: p.title || "Saved Paper",
          authors: p.authors || "Saved Library",
          journal: p.journal || "Site Library",
          year: Number(p.year) || 2024,
          citations: Number(p.citations) || 0,
          doi: p.doi || "",
          url: p.doi ? `https://doi.org/${p.doi}` : "",
          abstractFull: p.abstract || p.notes || "",
          abstract: (p.abstract || p.notes || "").slice(0, 320),
          source: "Site Library",
          matchScope: "exact",
          method: cls.kind,
          methodLabel: cls.label,
          topics
        });
        sCnt++;
      }
    });
    srcStatus.site = `✓ ${sCnt}`;
  }

  // 2) Crossref Bibliographic Search (title + abstract + metadata, latest first)
  const crBibUrl = `https://api.crossref.org/works?query.bibliographic=${encodeURIComponent(fullQuery)}&rows=100&sort=published&order=desc&mailto=lamvt.skku@gmail.com&select=DOI,title,subtitle,published,is-referenced-by-count,container-title,abstract,author,type`;
  // 3) OpenAlex Quoted Exact Formula Search + Abstract Reconstruction + Subfield Topics (Physical Sciences guarded)
  const oaQueryExpr = extraKw ? `"${queryRaw}" ${extraKw}` : `"${queryRaw}"`;
  const oaUrl = `https://api.openalex.org/works?filter=title_and_abstract.search:${encodeURIComponent(oaQueryExpr)}&per-page=100&sort=cited_by_count:desc&mailto=lamvt.skku@gmail.com&select=doi,title,publication_year,cited_by_count,primary_location,abstract_inverted_index,authorships,topics,type`;
  // 4) OpenAIRE Research Graph (European/Asian OA journals, preprints, green repositories)
  const oaireUrl = `https://api.openaire.eu/search/publications?keywords=${encodeURIComponent(fullQuery)}&format=json&size=50`;
  // 5) HAL Open Archive (preprints, theses, European condensed-matter green OA)
  const halUrl = `https://api.archives-ouvertes.fr/search/?q=${encodeURIComponent(fullQuery)}&wt=json&rows=40&fl=title_s,doiId_s,uri_s,producedDateY_i,journalTitle_s,bookTitle_s,docType_s,authFullName_s,abstract_s`;

  await Promise.all([
    (async () => {
      try {
        const json = await _ptFetchJsonWithTimeout(crBibUrl, 10000);
        const items = json?.message?.items || [];
        let crKept = 0;
        items.forEach(it => {
          const titleBase = Array.isArray(it.title) ? it.title[0] : (it.title || "");
          const subTitle = Array.isArray(it.subtitle) ? it.subtitle[0] : (it.subtitle || "");
          const titleStr = [titleBase, subTitle].filter(Boolean).join(": ");
          const absClean = (it.abstract || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
          const hasMatch = (!matcher || matcher.matchesText(titleStr, absClean))
            && (!kwMatcher || kwMatcher.matchesText(titleStr, absClean));
          if (!hasMatch) return;
          const yr = Number(it.published?.["date-parts"]?.[0]?.[0]) || 0;
          const authors = Array.isArray(it.author)
            ? it.author.slice(0, 3).map(a => `${a.family || ""}`).filter(Boolean).join(", ") + (it.author.length > 3 ? " et al." : "")
            : "";
          const journal = Array.isArray(it["container-title"]) ? it["container-title"][0] : (it["container-title"] || "Crossref");
          const cls = ptClassifyPaperMethod(titleStr, absClean, journal, it.type);
          const topics = ptExtractPaperTopics(titleStr, absClean, []);
          collected.push({
            title: titleStr.replace(/<[^>]+>/g, ""),
            authors: authors || "See DOI",
            journal: journal || "Journal",
            year: yr || 2025,
            citations: Number(it["is-referenced-by-count"]) || 0,
            doi: (it.DOI || "").toLowerCase(),
            url: it.DOI ? `https://doi.org/${it.DOI}` : "",
            abstractFull: absClean,
            abstract: absClean.slice(0, 320),
            source: "Crossref",
            matchScope: "exact",
            method: cls.kind,
            methodLabel: cls.label,
            topics
          });
          crKept++;
        });
        srcStatus.crossref = `✓ ${crKept}`;
      } catch {
        srcStatus.crossref = "offline";
      }
    })(),
    (async () => {
      let oaKept = 0;
      const parseOaWorks = (works, scope) => {
        works.forEach(w => {
          const titleStr = w.title || "";
          const absText = _ptReconstructOpenAlexAbstract(w.abstract_inverted_index);
          const primaryDomain = w.topics?.[0]?.domain?.id || "";
          // Discard off-domain articles (e.g. biomedicine, forestry, social sciences, unrelated CS vision)
          if (primaryDomain && primaryDomain !== "https://openalex.org/domains/3") return;
          if (scope === "exact") {
            if (matcher && !matcher.matchesText(titleStr, absText)) return;
            if (kwMatcher && !kwMatcher.matchesText(titleStr, absText)) return;
          } else {
            // Even in broad fallback, require material/backbone or formula match cleanly (never unrelated papers!)
            if (kwMatcher && !kwMatcher.matchesText(titleStr, absText)) return;
            const normComb = _ptNormalizeCompactToken(`${titleStr} ${absText}`);
            const hasExact = matcher && matcher.matchesText(titleStr, absText);
            const isSameFamily = validation.parsed.elements.length >= 2
              && /\b(monolayer|janus|heterostructure|2d|crystal|dft|first[- ]principles|photocataly|ferroelectric|band|electronic|magnetic|epitax|thin film)\b/i.test(normComb);
            if (!hasExact && !isSameFamily) return;
          }
          const cleanDoi = String(w.doi || "").replace(/^https?:\/\/doi\.org\//i, "").toLowerCase();
          const journal = w.primary_location?.source?.display_name || "OpenAlex";
          const authors = Array.isArray(w.authorships)
            ? w.authorships.slice(0, 3).map(a => a.author?.display_name || "").filter(Boolean).join(", ") + (w.authorships.length > 3 ? " et al." : "")
            : "";
          const oaTopicNames = Array.isArray(w.topics) ? w.topics.slice(0, 3).map(t => t?.display_name || "").filter(Boolean) : [];
          const cls = ptClassifyPaperMethod(titleStr, absText, journal, w.type);
          const topics = ptExtractPaperTopics(titleStr, absText, oaTopicNames);
          collected.push({
            title: titleStr,
            authors: authors || "See DOI",
            journal,
            year: Number(w.publication_year) || 2025,
            citations: Number(w.cited_by_count) || 0,
            doi: cleanDoi,
            url: cleanDoi ? `https://doi.org/${cleanDoi}` : (w.primary_location?.landing_page_url || ""),
            abstractFull: absText,
            abstract: absText.slice(0, 320),
            source: "OpenAlex",
            matchScope: scope,
            method: cls.kind,
            methodLabel: cls.label,
            topics
          });
          oaKept++;
        });
      };
      try {
        const json = await _ptFetchJsonWithTimeout(oaUrl, 10000);
        openAlexTotal = Number(json?.meta?.count) || 0;
        parseOaWorks(json?.results || [], "exact");
        // For niche/emerging formulas (<15 title/abstract hits), pull 1 strictly quoted Physical-Sciences full-text query
        if (oaKept < 15 && !extraKw) {
          try {
            const broadUrl = `https://api.openalex.org/works?filter=default.search:${encodeURIComponent(`"${queryRaw}"`)}&per-page=40&sort=cited_by_count:desc&mailto=lamvt.skku@gmail.com&select=doi,title,publication_year,cited_by_count,primary_location,abstract_inverted_index,authorships,topics,type`;
            const broadJson = await _ptFetchJsonWithTimeout(broadUrl, 8500);
            openAlexTotal = Math.max(openAlexTotal, Number(broadJson?.meta?.count) || 0);
            parseOaWorks(broadJson?.results || [], "related");
          } catch {}
        }
        srcStatus.openalex = openAlexTotal > oaKept ? `✓ ${oaKept} / ${openAlexTotal} idx` : `✓ ${oaKept}`;
      } catch {
        srcStatus.openalex = "limit/offline";
      }
    })(),
    (async () => {
      try {
        const json = await _ptFetchJsonWithTimeout(oaireUrl, 9500);
        const rawRes = json?.response?.results?.result;
        const arr = Array.isArray(rawRes) ? rawRes : (rawRes ? [rawRes] : []);
        let oCnt = 0;
        arr.forEach(item => {
          const r = item?.metadata?.["oaf:entity"]?.["oaf:result"];
          if (!r) return;
          const titleStr = _ptOpenAireStr(r.title);
          if (!titleStr) return;
          const descStr = _ptOpenAireStr(r.description).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
          if (matcher && !matcher.matchesText(titleStr, descStr)) return;
          if (kwMatcher && !kwMatcher.matchesText(titleStr, descStr)) return;
          const pids = Array.isArray(r.pid) ? r.pid : (r.pid ? [r.pid] : []);
          const doiPid = pids.find(p => String(p?.["@classid"] || "").toLowerCase() === "doi");
          const cleanDoi = String(doiPid?.$ || "").replace(/^https?:\/\/doi\.org\//i, "").toLowerCase();
          const yrMatch = _ptOpenAireStr(r.dateofacceptance).match(/^(\d{4})/);
          const yr = yrMatch ? Number(yrMatch[1]) : 2024;
          const crArr = Array.isArray(r.creator) ? r.creator : (r.creator ? [r.creator] : []);
          const authors = crArr.slice(0, 3).map(c => _ptOpenAireStr(c)).filter(Boolean).join(", ") + (crArr.length > 3 ? " et al." : "");
          const journal = _ptOpenAireStr(r.journal) || _ptOpenAireStr(r.publisher) || "OpenAIRE";
          const cls = ptClassifyPaperMethod(titleStr, descStr, journal);
          const topics = ptExtractPaperTopics(titleStr, descStr, []);
          collected.push({
            title: titleStr,
            authors: authors || "See Link",
            journal,
            year: yr,
            citations: 0,
            doi: cleanDoi,
            url: cleanDoi ? `https://doi.org/${cleanDoi}` : "",
            abstractFull: descStr,
            abstract: descStr.slice(0, 320),
            source: "OpenAIRE",
            matchScope: "exact",
            method: cls.kind,
            methodLabel: cls.label,
            topics
          });
          oCnt++;
        });
        srcStatus.openaire = `✓ ${oCnt}`;
      } catch {
        srcStatus.openaire = "offline";
      }
    })(),
    (async () => {
      try {
        const json = await _ptFetchJsonWithTimeout(halUrl, 9000);
        const docs = Array.isArray(json?.response?.docs) ? json.response.docs : [];
        let hCnt = 0;
        docs.forEach(d => {
          const titleStr = Array.isArray(d.title_s) ? d.title_s[0] : (d.title_s || "");
          if (!titleStr) return;
          const absStr = (Array.isArray(d.abstract_s) ? d.abstract_s[0] : (d.abstract_s || "")).replace(/\s+/g, " ").trim();
          if (matcher && !matcher.matchesText(titleStr, absStr)) return;
          if (kwMatcher && !kwMatcher.matchesText(titleStr, absStr)) return;
          const cleanDoi = String(d.doiId_s || "").replace(/^https?:\/\/doi\.org\//i, "").toLowerCase();
          const journal = d.journalTitle_s || d.bookTitle_s || (d.docType_s === "THESE" ? "PhD Thesis (HAL)" : "HAL Archive");
          const authors = Array.isArray(d.authFullName_s)
            ? d.authFullName_s.slice(0, 3).join(", ") + (d.authFullName_s.length > 3 ? " et al." : "")
            : "";
          const cls = ptClassifyPaperMethod(titleStr, absStr, journal, d.docType_s);
          const topics = ptExtractPaperTopics(titleStr, absStr, []);
          collected.push({
            title: titleStr,
            authors: authors || "HAL Author",
            journal,
            year: Number(d.producedDateY_i) || 2024,
            citations: 0,
            doi: cleanDoi,
            url: cleanDoi ? `https://doi.org/${cleanDoi}` : (d.uri_s || ""),
            abstractFull: absStr,
            abstract: absStr.slice(0, 320),
            source: "HAL",
            matchScope: "exact",
            docType: d.docType_s || "",
            method: cls.kind,
            methodLabel: cls.label,
            topics
          });
          hCnt++;
        });
        srcStatus.hal = `✓ ${hCnt}`;
      } catch {
        srcStatus.hal = "offline";
      }
    })()
  ]);

  // Deduplicate cleanly by normalized DOI or normalized Title (merging full abstracts & diverse sources)
  const deduped = new Map();
  collected.forEach(p => {
    const key = p.doi ? `doi:${p.doi}` : `t:${_ptNormalizeTextToken(p.title).replace(/[^a-z0-9]/g, "")}`;
    const prev = deduped.get(key);
    if (!prev) {
      deduped.set(key, p);
    } else {
      prev.citations = Math.max(prev.citations, p.citations);
      if ((p.abstractFull || "").length > (prev.abstractFull || "").length) {
        prev.abstractFull = p.abstractFull;
        prev.abstract = p.abstract || p.abstractFull.slice(0, 320);
      }
      if (!prev.url && p.url) prev.url = p.url;
      if (prev.matchScope === "related" && p.matchScope === "exact") prev.matchScope = "exact";
      if (!prev.source.includes(p.source)) prev.source = `${prev.source} + ${p.source}`;
      // Re-classify on combined full text + merged topics for maximum accuracy
      const cls = ptClassifyPaperMethod(prev.title, prev.abstractFull || prev.abstract, prev.journal, prev.docType);
      prev.method = cls.kind;
      prev.methodLabel = cls.label;
      prev.topics = [...new Set([...(prev.topics || []), ...(p.topics || []), ...ptExtractPaperTopics(prev.title, prev.abstractFull || prev.abstract, [])])].slice(0, 3);
    }
  });

  const finalPapers = [...deduped.values()].sort((a, b) => (b.year - a.year) || (b.citations - a.citations));
  const totalIndexed = Math.max(finalPapers.length, openAlexTotal);
  const nowStr = new Date().toLocaleTimeString();

  PT_STUDIO_STATE.litCache.set(cacheKey, { papers: finalPapers, totalIndexed, sourcesStatus: srcStatus, lastUpdated: nowStr });
  PT_STUDIO_STATE.litState.papers = finalPapers;
  PT_STUDIO_STATE.litState.totalIndexed = totalIndexed;
  PT_STUDIO_STATE.litState.sourcesStatus = srcStatus;
  PT_STUDIO_STATE.litState.lastUpdated = nowStr;
  PT_STUDIO_STATE.litState.loading = false;
  renderLiveLiteratureReport();
}
window.runLiveLiteratureCheck = runLiveLiteratureCheck;

function setPtLitFilter(mode) {
  PT_STUDIO_STATE.litState.filter = mode || "all";
  document.querySelectorAll("#pt-lit-filter-row .pt-lit-filter-btn").forEach(b => {
    b.classList.toggle("active", b.dataset.litFilter === PT_STUDIO_STATE.litState.filter);
  });
  renderLiveLiteratureReport();
}
window.setPtLitFilter = setPtLitFilter;

function setPtLitTopicFilter(topic) {
  PT_STUDIO_STATE.litTopicFilter = PT_STUDIO_STATE.litTopicFilter === topic ? "all" : (topic || "all");
  renderLiveLiteratureReport();
}
window.setPtLitTopicFilter = setPtLitTopicFilter;

function setPtLitShowAll() {
  PT_STUDIO_STATE.litDisplayLimit = 250;
  renderLiveLiteratureReport();
}
window.setPtLitShowAll = setPtLitShowAll;

function renderLiveLiteratureReport() {
  const ls = PT_STUDIO_STATE.litState;
  const kpiEl = document.getElementById("pt-lit-kpis");
  const verdEl = document.getElementById("pt-lit-verdict");
  const feedEl = document.getElementById("pt-lit-feed");
  const srcEl = document.getElementById("pt-lit-sources");
  const histEl = document.getElementById("pt-lit-year-hist");
  const topicsEl = document.getElementById("pt-lit-topics");
  const filterRow = document.getElementById("pt-lit-filter-row");

  // Reject non-formula / nonsense / overly broad inputs cleanly without polluting UI or calling APIs
  if (ls.invalidInfo) {
    if (srcEl) srcEl.innerHTML = `<span style="font-size:11px; font-weight:700; padding:2px 8px; border-radius:999px; border:1px solid #fecaca; background:#fef2f2; color:#b91c1c;">⚠ Invalid / Broad Formula</span>`;
    if (kpiEl) kpiEl.innerHTML = "";
    if (verdEl) { verdEl.innerHTML = ""; verdEl.style.display = "none"; }
    if (histEl) histEl.innerHTML = "";
    if (topicsEl) { topicsEl.innerHTML = ""; topicsEl.style.display = "none"; }
    if (filterRow) filterRow.style.display = "none";
    if (feedEl) {
      if (ls.invalidInfo.kind === "too_broad") {
        const chips = (ls.invalidInfo.suggestions || []).map(f =>
          `<button type="button" class="pt-sugg-chip" onclick="ptSelectSuggestedFormula('${escapeHtml(f)}')">${_ptFormatFormulaHtml(f)}</button>`
        ).join("");
        feedEl.innerHTML = `<div class="pt-empty-state" style="background:#fffbeb; border-color:#fde68a; color:#92400e;">
          <div>ℹ️ Single element <strong>"${escapeHtml(ls.invalidInfo.sym)}"</strong> matches millions of generic non-material abbreviations. Please enter a 2+ element compound formula (e.g. <strong>${escapeHtml(ls.invalidInfo.sym)}S₂</strong>, <strong>MoSi₂N₂P₂</strong>) or add a specific topic keyword on the right.</div>
          ${chips ? `<div style="display:flex; gap:6px; flex-wrap:wrap; justify-content:center; margin-top:8px;">${chips}</div>` : ""}
        </div>`;
      } else {
        feedEl.innerHTML = `<div class="pt-empty-state" style="background:#fef2f2; border-color:#fecaca; color:#991b1b;">
          ❌ "<strong>${escapeHtml(ls.invalidInfo.raw)}</strong>" is not a valid chemical formula. Only real Periodic Table element formulas (e.g. <strong>MoSi₂N₂P₂</strong>, <strong>Fe₃GeTe₂</strong>, <strong>BaTiO₃</strong>, <strong>CrI₃</strong>, <strong>BP/MoSi₂N₂P₂</strong>) are accepted.
        </div>`;
      }
    }
    return;
  }

  // Clean empty state when no formula is entered / no elements selected
  if (!ls.query && !ls.loading) {
    if (srcEl) srcEl.innerHTML = "";
    if (kpiEl) kpiEl.innerHTML = "";
    if (verdEl) { verdEl.innerHTML = ""; verdEl.style.display = "none"; }
    if (histEl) histEl.innerHTML = "";
    if (topicsEl) { topicsEl.innerHTML = ""; topicsEl.style.display = "none"; }
    if (filterRow) filterRow.style.display = "none";
    if (feedEl) {
      feedEl.innerHTML = `<div class="pt-empty-state">
        Enter a material formula manually (e.g. <strong>MoSi<sub>2</sub>N<sub>2</sub>P<sub>2</sub></strong>, <strong>Fe<sub>3</sub>GeTe<sub>2</sub></strong>) or select elements in the Periodic Table above, then click <strong>Check Papers &amp; Potential</strong>.
      </div>`;
    }
    return;
  }

  if (filterRow) filterRow.style.display = "flex";
  if (verdEl) verdEl.style.display = "block";

  if (srcEl) {
    const ss = ls.sourcesStatus || {};
    const pill = (lbl, v) => {
      const ok = String(v || "").startsWith("✓");
      return `<span style="font-size:11px; font-weight:700; padding:2px 8px; border-radius:999px; border:1px solid; ${ok ? "background:#ecfdf5; color:#047857; border-color:#a7f3d0;" : "background:#f1f5f9; color:#64748b; border-color:#cbd5e1;"}">${lbl}: ${escapeHtml(v || "ready")}</span>`;
    };
    srcEl.innerHTML = `${pill("Crossref", ss.crossref)} ${pill("OpenAlex", ss.openalex)} ${pill("OpenAIRE", ss.openaire)} ${pill("HAL", ss.hal)} ${pill("Site Library", ss.site)}${ls.lastUpdated ? ` <span style="font-size:11px; color:#64748b;">(Updated ${escapeHtml(ls.lastUpdated)})</span>` : ""}`;
  }

  const papers = ls.papers || [];
  const total = papers.length;
  const totalUniverse = Math.max(total, Number(ls.totalIndexed) || 0);
  const nExpt = papers.filter(p => p.method === "expt" || p.method === "both").length;
  const nDft = papers.filter(p => p.method === "dft" || p.method === "both").length;
  const nRecent = papers.filter(p => p.year >= 2024).length;
  const maxCit = papers.reduce((m, p) => Math.max(m, p.citations || 0), 0);

  if (kpiEl) {
    kpiEl.innerHTML = `
      <div class="pt-mini-kpi"><span>${totalUniverse > total ? `Indexed Literature (${total} analyzed)` : "Unique Published Works"}</span><strong>${totalUniverse.toLocaleString()}${ls.loading ? " ⏳" : ""}</strong></div>
      <div class="pt-mini-kpi" style="border-left:3px solid #0f766e;"><span>🔬 Experimental / Synthesis</span><strong>${nExpt} (${total ? Math.round((nExpt / total) * 100) : 0}%)</strong></div>
      <div class="pt-mini-kpi" style="border-left:3px solid #2563eb;"><span>💻 DFT / First-Principles</span><strong>${nDft} (${total ? Math.round((nDft / total) * 100) : 0}%)</strong></div>
      <div class="pt-mini-kpi" style="border-left:3px solid #d97706;"><span>📈 2024–Present · Peak Cit.</span><strong>${nRecent} recent · ${maxCit} cites</strong></div>
    `;
  }

  // Year Histogram (yrMin -> max year in data or 2026)
  if (histEl) {
    if (!papers.length) {
      histEl.innerHTML = "";
    } else {
      const yrMax = Math.max(2026, ...papers.map(p => p.year || 2026));
      const yrMin = yrMax - 7;
      const counts = [];
      for (let y = yrMin; y <= yrMax; y++) {
        counts.push([y, papers.filter(p => p.year === y).length]);
      }
      const peak = Math.max(1, ...counts.map(c => c[1]));
      histEl.innerHTML = `
        <div style="font-size:11px; font-weight:700; color:#475569; margin-bottom:4px;">Yearly Publication Trajectory (${yrMin}–${yrMax}${totalUniverse > total ? `, across ${total} sampled works` : ""}):</div>
        <div style="display:flex; align-items:flex-end; gap:6px; height:54px; padding:4px 6px; background:#f8fafc; border:1px solid #e2e8f0; border-radius:8px;">
          ${counts.map(([y, c]) => {
            const hPct = Math.round((c / peak) * 100);
            return `
              <div style="flex:1; display:flex; flex-direction:column; align-items:center; justify-content:flex-end; height:100%;" title="${y}: ${c} paper(s)">
                <div style="font-size:9.5px; font-weight:700; color:#334155;">${c > 0 ? c : ""}</div>
                <div style="width:100%; max-width:28px; height:${Math.max(c > 0 ? 4 : 1, Math.round(hPct * 0.30))}px; background:${c > 0 ? (y >= 2024 ? "#d97706" : "#0f766e") : "#e2e8f0"}; border-radius:3px 3px 0 0;"></div>
                <div style="font-size:9.5px; color:#64748b; margin-top:2px;">${y}</div>
              </div>
            `;
          }).join("")}
        </div>
      `;
    }
  }

  // Diverse Research Subfields / Topic Breakdown
  if (topicsEl) {
    if (!papers.length) {
      topicsEl.innerHTML = "";
      topicsEl.style.display = "none";
    } else {
      const topicCounts = new Map();
      papers.forEach(p => (p.topics || []).forEach(t => topicCounts.set(t, (topicCounts.get(t) || 0) + 1)));
      const sortedTopics = [...topicCounts.entries()].sort((a, b) => b[1] - a[1]);
      if (sortedTopics.length) {
        topicsEl.style.display = "flex";
        topicsEl.innerHTML = `
          <span style="font-size:11px; font-weight:700; color:#475569;">Subfields:</span>
          <button type="button" class="pt-topic-chip ${PT_STUDIO_STATE.litTopicFilter === "all" ? "active" : ""}" onclick="setPtLitTopicFilter('all')">All (${total})</button>
          ${sortedTopics.map(([t, cnt]) => `
            <button type="button" class="pt-topic-chip ${PT_STUDIO_STATE.litTopicFilter === t ? "active" : ""}" onclick="setPtLitTopicFilter('${escapeHtml(t)}')">${escapeHtml(t)} (${cnt})</button>
          `).join("")}
        `;
      } else {
        topicsEl.innerHTML = "";
        topicsEl.style.display = "none";
      }
    }
  }

  // Research Potential & Gap Verdict
  if (verdEl) {
    if (ls.loading) {
      verdEl.innerHTML = `⏳ Checking live Crossref, OpenAlex, OpenAIRE, HAL &amp; Site Library for <strong>${escapeHtml(ls.query)}</strong>...`;
    } else if (!totalUniverse) {
      verdEl.innerHTML = `💎 <strong>Untapped / Zero Exact Papers Found for "${escapeHtml(ls.query)}":</strong> Either this exact stoichiometry has never been published with that formula string, or check its stability <i>E</i><sub>hull</sub> in Alexandria above.`;
    } else if (nDft >= 3 && nExpt <= 1 && totalUniverse <= 35) {
      verdEl.innerHTML = `🔬 <strong>High DFT–Experimental Gap Opportunity (${totalUniverse.toLocaleString()} indexed · ${total} analyzed: ${nDft} DFT vs ${nExpt} Expt):</strong> Strong theoretical coverage with virtually zero experimental synthesis yet — prime candidate for crystal growth/device verification OR advanced Janus/SOC/MAE engineering.`;
    } else if (totalUniverse <= 18) {
      verdEl.innerHTML = `🌟 <strong>Emerging Research Frontier (${totalUniverse} indexed · ${total} works analyzed, ${nRecent} recent 2024+):</strong> Low literature saturation — strong novelty potential for comprehensive DFT + experimental characterization.`;
    } else if (totalUniverse <= 80) {
      verdEl.innerHTML = `🔥 <strong>Active &amp; Growing Frontier (${totalUniverse} indexed · sample: ${nExpt} Expt / ${nDft} DFT):</strong> Well-active topic with clear benchmarks; strong opportunities in Janus asymmetry, strain, E-field/VCMA, heterostructures &amp; defect engineering.`;
    } else {
      verdEl.innerHTML = `📚 <strong>Mature / High-Competition Material (${totalUniverse.toLocaleString()}+ indexed works, peak ${maxCit} cites · sample: ${nExpt} Expt / ${nDft} DFT):</strong> Benchmark system extensively studied in both DFT &amp; experiment; focus novelty on advanced phenomena (Janus deriv., non-collinear SOC/MAE, ultrafast, or solid electrolyte interfaces).`;
    }
  }

  if (feedEl) {
    if (ls.loading && !papers.length) {
      feedEl.innerHTML = `<div class="pt-empty-state">⏳ Querying Crossref, OpenAlex, OpenAIRE &amp; HAL for <strong>${escapeHtml(ls.query)}</strong>...</div>`;
      return;
    }
    let shown = [...papers];
    if (ls.filter === "expt") shown = shown.filter(p => p.method === "expt" || p.method === "both");
    else if (ls.filter === "dft") shown = shown.filter(p => p.method === "dft" || p.method === "both");
    else if (ls.filter === "review") shown = shown.filter(p => p.method === "review");
    else if (ls.filter === "cited") shown.sort((a, b) => (b.citations - a.citations) || (b.year - a.year));
    else if (ls.filter === "recent") shown.sort((a, b) => (b.year - a.year) || (b.citations - a.citations));

    if (PT_STUDIO_STATE.litTopicFilter && PT_STUDIO_STATE.litTopicFilter !== "all") {
      shown = shown.filter(p => Array.isArray(p.topics) && p.topics.includes(PT_STUDIO_STATE.litTopicFilter));
    }

    if (!shown.length) {
      feedEl.innerHTML = `<div class="pt-empty-state">No papers matched current filter criteria. Switch to <strong>All Papers</strong> or <strong>All Topics</strong> above.</div>`;
      return;
    }

    const lim = PT_STUDIO_STATE.litDisplayLimit || 50;
    const cardsHtml = shown.slice(0, lim).map(p => {
      const mColor = p.method === "expt" ? "background:#ecfdf5; color:#047857; border-color:#a7f3d0;"
        : (p.method === "dft" ? "background:#eff6ff; color:#1d4ed8; border-color:#bfdbfe;"
        : (p.method === "both" ? "background:#fef3c7; color:#92400e; border-color:#fde68a;" : "background:#f1f5f9; color:#334155; border-color:#cbd5e1;"));
      const topicBadges = (p.topics || []).map(t => `<span style="font-size:10px; padding:1px 6px; border-radius:4px; background:#f8fafc; border:1px solid #e2e8f0; color:#475569;">${escapeHtml(t)}</span>`).join(" ");
      return `
        <div class="pt-lit-card">
          <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px; flex-wrap:wrap;">
            <div style="font-weight:700; font-size:13.5px; color:#0f172a; line-height:1.35; flex:1;">
              ${p.url ? `<a href="${escapeHtml(p.url)}" target="_blank" rel="noopener" style="color:#0f172a; text-decoration:none;">${escapeHtml(p.title)}</a>` : escapeHtml(p.title)}
            </div>
            <div style="display:flex; gap:5px; align-items:center; flex-shrink:0; flex-wrap:wrap;">
              <span style="font-size:10.5px; font-weight:700; padding:2px 7px; border-radius:999px; border:1px solid; ${mColor}">${p.methodLabel}</span>
              ${p.matchScope === "related" ? `<span style="font-size:10px; font-weight:700; padding:2px 6px; border-radius:999px; background:#f5f3ff; color:#6d28d9; border:1px solid #ddd6fe;">🔗 Related</span>` : ""}
              ${p.docType === "THESE" ? `<span style="font-size:10px; font-weight:700; padding:2px 6px; border-radius:999px; background:#fff7ed; color:#9a3412; border:1px solid #fed7aa;">🎓 Thesis</span>` : ""}
              <span class="badge badge-slate" style="font-size:10.5px;">${p.year || "N/A"}</span>
              ${p.citations > 0 ? `<span class="badge badge-amber" style="font-size:10.5px;">${p.citations} cites</span>` : ""}
            </div>
          </div>
          <div style="font-size:11.5px; color:#475569; margin-top:4px;">
            <strong>${escapeHtml(p.journal)}</strong> · ${escapeHtml(p.authors)} · <span style="color:#64748b;">via ${escapeHtml(p.source)}</span>
          </div>
          ${p.abstract ? `<div style="font-size:11.5px; color:#64748b; margin-top:5px; line-height:1.45;">${escapeHtml(p.abstract)}${(p.abstractFull || p.abstract).length > 320 ? "..." : ""}</div>` : ""}
          <div style="display:flex; gap:6px; align-items:center; flex-wrap:wrap; margin-top:6px;">
            ${p.url ? `<a href="${escapeHtml(p.url)}" target="_blank" rel="noopener" class="btn btn-outline btn-sm" style="text-decoration:none; font-size:11px; padding:2px 8px;">DOI / Paper ↗</a>` : ""}
            ${topicBadges}
          </div>
        </div>
      `;
    }).join("");
    const moreBtn = shown.length > lim
      ? `<div style="text-align:center; padding-top:4px;"><button type="button" class="btn btn-outline btn-sm" onclick="setPtLitShowAll()">Show All ${shown.length} Loaded Papers (+${shown.length - lim} more)</button></div>`
      : "";
    feedEl.innerHTML = cardsHtml + moreBtn;
  }
}

// ============================================================================
// Periodic Table UI Controls: Heatmaps, Multi-Select Basket & Search
// ============================================================================

function switchToolkitSubTab(subId, btnEl) {
  const aliasMap = { dft: "crystal", spec: "energy" };
  PT_STUDIO_STATE.activeSubTab = aliasMap[subId] || subId || "discover";
  const root = document.getElementById("tab-toolkit");
  if (!root) return;
  root.querySelectorAll(".tk-subtab-btn").forEach(b => {
    b.classList.toggle("active", b.dataset.tkSub === PT_STUDIO_STATE.activeSubTab);
  });
  if (btnEl) btnEl.classList.add("active");
  root.querySelectorAll(".tk-subpane").forEach(p => {
    p.style.display = p.id === `tk-sub-${PT_STUDIO_STATE.activeSubTab}` ? "block" : "none";
  });
  if (PT_STUDIO_STATE.activeSubTab === "discover") {
    searchLiveMaterialsCombined(false);
    renderLiveLiteratureReport();
  } else if (PT_STUDIO_STATE.activeSubTab === "energy") {
    if (typeof updateProEnergyConverter === "function") updateProEnergyConverter("ev");
    if (typeof updateProPhysicalUnit === "function") {
      ["length", "pressure", "efield", "force", "mag"].forEach((d, idx) => {
        const bases = ["ang", "gpa", "va", "eva", "tesla"];
        updateProPhysicalUnit(d, bases[idx]);
      });
    }
    if (typeof updateBragg === "function") updateBragg("twotheta");
  } else if (PT_STUDIO_STATE.activeSubTab === "stoich") {
    if (typeof runProStoichiometryDisplay === "function") runProStoichiometryDisplay();
    else if (typeof runStoichiometryCalc === "function") runStoichiometryCalc();
  } else if (PT_STUDIO_STATE.activeSubTab === "crystal") {
    if (typeof updateProCrystallographyCalc === "function") updateProCrystallographyCalc();
    if (typeof updateProDopingCalc === "function") updateProDopingCalc("ncell");
    updateBondAndPerovskiteCalc();
    updateMagneticSpinEstimator();
  } else if (PT_STUDIO_STATE.activeSubTab === "scicalc") {
    if (typeof initProCalcSuite === "function") {
      if (typeof renderSciCalcHistory === "function") renderSciCalcHistory();
    }
  }
}
window.switchToolkitSubTab = switchToolkitSubTab;

function togglePtMultiSelectMode() {
  PT_STUDIO_STATE.multiSelectMode = !PT_STUDIO_STATE.multiSelectMode;
  const btn = document.getElementById("pt-multiselect-btn");
  if (btn) {
    btn.classList.toggle("active", PT_STUDIO_STATE.multiSelectMode);
    btn.textContent = PT_STUDIO_STATE.multiSelectMode ? "✓ Multi-Select: ON" : "🎯 Multi-Select Mode";
  }
}
window.togglePtMultiSelectMode = togglePtMultiSelectMode;

function _ptGetRichElByZ(z) {
  if (typeof PRO_ELEMENT_BY_Z !== "undefined" && PRO_ELEMENT_BY_Z[z]) return PRO_ELEMENT_BY_Z[z];
  if (typeof ELEMENTS_DATA !== "undefined") return ELEMENTS_DATA.find(x => x.n === z) || null;
  return null;
}

function _ptGetRichElBySym(sym) {
  if (typeof PRO_ELEMENT_BY_SYMBOL !== "undefined" && PRO_ELEMENT_BY_SYMBOL[sym]) return PRO_ELEMENT_BY_SYMBOL[sym];
  if (typeof ELEMENT_BY_SYMBOL !== "undefined" && ELEMENT_BY_SYMBOL[sym]) return ELEMENT_BY_SYMBOL[sym];
  return null;
}

function handlePtCellClick(atomicNumber, evt) {
  const el = _ptGetRichElByZ(atomicNumber);
  if (!el) return;
  if (evt && evt.altKey) {
    toggleElementInCompare(el.s);
  } else if (PT_STUDIO_STATE.multiSelectMode || (evt && (evt.ctrlKey || evt.metaKey || evt.shiftKey))) {
    toggleElementInBasket(el.s);
  }
  if (typeof inspectElement === "function") inspectElement(atomicNumber);
}
window.handlePtCellClick = handlePtCellClick;

function setPtCategoryFilter(catKey) {
  const next = String(catKey || "all");
  PT_STUDIO_STATE.categoryFilter = (PT_STUDIO_STATE.categoryFilter === next && next !== "all") ? "all" : next;
  const sel = document.getElementById("pt-category-select");
  if (sel) sel.value = PT_STUDIO_STATE.categoryFilter;
  document.querySelectorAll(".pt-cat-legend-chip").forEach(chip => {
    chip.classList.toggle("is-cat-active", chip.dataset.cat === PT_STUDIO_STATE.categoryFilter);
  });
  applyPtGridOverlays();
}
window.setPtCategoryFilter = setPtCategoryFilter;

function togglePtTempSliderMode(forceState = null) {
  PT_STUDIO_STATE.tempModeActive = forceState !== null ? Boolean(forceState) : !PT_STUDIO_STATE.tempModeActive;
  const btn = document.getElementById("pt-temp-toggle-btn");
  const bar = document.getElementById("pt-temp-slider-bar");
  if (btn) {
    btn.classList.toggle("active", PT_STUDIO_STATE.tempModeActive);
    btn.textContent = PT_STUDIO_STATE.tempModeActive ? "🌡️ Phase Slider: ON" : "🌡️ Temp Phase (0–6000 K)";
  }
  if (bar) bar.style.display = PT_STUDIO_STATE.tempModeActive ? "flex" : "none";
  applyPtGridOverlays();
  if (typeof STATE !== "undefined" && STATE.selectedElement) {
    renderProElementInspector(_ptGetRichElByZ(STATE.selectedElement.n) || STATE.selectedElement);
  }
}
window.togglePtTempSliderMode = togglePtTempSliderMode;

function onPtTempSliderChange(valK) {
  const t = Math.max(0, Math.min(6000, Math.round(Number(valK) || 0)));
  PT_STUDIO_STATE.tempK = t;
  PT_STUDIO_STATE.tempModeActive = true;
  const btn = document.getElementById("pt-temp-toggle-btn");
  const bar = document.getElementById("pt-temp-slider-bar");
  if (btn) { btn.classList.add("active"); btn.textContent = "🌡️ Phase Slider: ON"; }
  if (bar) bar.style.display = "flex";
  const rng = document.getElementById("pt-temp-range");
  const num = document.getElementById("pt-temp-num");
  const cLbl = document.getElementById("pt-temp-celsius");
  if (rng && String(rng.value) !== String(t)) rng.value = String(t);
  if (num && String(num.value) !== String(t)) num.value = String(t);
  if (cLbl) cLbl.textContent = `${(t - 273.15).toFixed(1)} °C`;
  applyPtGridOverlays();
  if (typeof STATE !== "undefined" && STATE.selectedElement) {
    renderProElementInspector(_ptGetRichElByZ(STATE.selectedElement.n) || STATE.selectedElement);
  }
}
window.onPtTempSliderChange = onPtTempSliderChange;

// ---------- Element Comparison Tray (Pin 2–4 Elements Side-by-Side) ----------

function toggleElementInCompare(sym) {
  const s = String(sym || "").trim();
  if (!s || !_ptGetRichElBySym(s)) return;
  const idx = PT_STUDIO_STATE.compareSymbols.indexOf(s);
  if (idx >= 0) {
    PT_STUDIO_STATE.compareSymbols.splice(idx, 1);
  } else {
    if (PT_STUDIO_STATE.compareSymbols.length >= 4) {
      if (typeof showToast === "function") showToast("Comparison tray holds up to 4 elements. Remove one to pin another.", "warn");
      return;
    }
    PT_STUDIO_STATE.compareSymbols.push(s);
  }
  renderPtComparisonTray();
  applyPtGridOverlays();
  if (typeof STATE !== "undefined" && STATE.selectedElement) {
    renderProElementInspector(_ptGetRichElByZ(STATE.selectedElement.n) || STATE.selectedElement);
  }
}
window.toggleElementInCompare = toggleElementInCompare;

function loadPtComparePreset(syms) {
  PT_STUDIO_STATE.compareSymbols = (syms || []).filter(s => Boolean(_ptGetRichElBySym(s))).slice(0, 4);
  renderPtComparisonTray();
  applyPtGridOverlays();
  document.getElementById("pt-compare-tray")?.scrollIntoView({ behavior: "smooth", block: "nearest" });
}
window.loadPtComparePreset = loadPtComparePreset;

function clearPtCompareTray() {
  PT_STUDIO_STATE.compareSymbols = [];
  renderPtComparisonTray();
  applyPtGridOverlays();
  if (typeof STATE !== "undefined" && STATE.selectedElement) {
    renderProElementInspector(_ptGetRichElByZ(STATE.selectedElement.n) || STATE.selectedElement);
  }
}
window.clearPtCompareTray = clearPtCompareTray;

function renderPtComparisonTray() {
  const tray = document.getElementById("pt-compare-tray");
  if (!tray) return;
  const syms = PT_STUDIO_STATE.compareSymbols;
  if (!syms.length) {
    tray.innerHTML = `
      <div class="pt-compare-empty">
        <div>
          <strong style="color:var(--text-main);">Element Comparison Tray</strong>
          <span style="color:var(--text-muted); margin-left:6px;">Pin 2–4 elements (click <strong>Pin to Compare</strong> in the inspector or <strong>Alt+Click</strong> any tile) for side-by-side doping &amp; alloying analysis.</span>
        </div>
        <div style="display:flex; gap:5px; flex-wrap:wrap; align-items:center;">
          <span style="font-size:11px; color:var(--text-muted); font-weight:600;">Presets:</span>
          <button type="button" class="btn btn-outline btn-sm" onclick="loadPtComparePreset(['Mo','W','S','Se'])">Mo · W · S · Se</button>
          <button type="button" class="btn btn-outline btn-sm" onclick="loadPtComparePreset(['Fe','Co','Ni','Mn'])">Fe · Co · Ni · Mn</button>
          <button type="button" class="btn btn-outline btn-sm" onclick="loadPtComparePreset(['Bi','Na','Ti','O'])">Bi · Na · Ti · O</button>
          <button type="button" class="btn btn-outline btn-sm" onclick="loadPtComparePreset(['Si','Ge','Sn','Pb'])">Si · Ge · Sn · Pb</button>
        </div>
      </div>
    `;
    return;
  }

  const els = syms.map(s => _ptGetRichElBySym(s)).filter(Boolean);
  const fmt = (v, unit = "") => (v === null || v === undefined || v === "") ? "—" : `${v}${unit ? " " + unit : ""}`;
  const propsSpec = [
    ["Atomic number (Z)", e => e.n],
    ["Standard atomic weight", e => `${e.m} g/mol`],
    ["Category", e => e.catLabel || e.cat],
    ["Group · Period · Block", e => `G${e.g} · P${e.period || e.p} · ${e.block || "—"}-block`],
    ["Phase at STP", e => e.phaseStp || "—"],
    ["Electron configuration", e => `<code>${escapeHtml(e.conf || "—")}</code>`],
    ["Valence electrons", e => fmt(e.valence)],
    ["Oxidation states", e => escapeHtml(e.ox || "—")],
    ["Pauling electronegativity (χ)", e => fmt(e.en)],
    ["Electron affinity", e => e.eaKj !== null && e.eaKj !== undefined ? `${e.eaKj} kJ/mol (${e.eaEv} eV)` : "—"],
    ["1st / 2nd / 3rd ionization (eV)", e => Array.isArray(e.ie) ? e.ie.map(v => v !== null ? v.toFixed(2) : "—").join(" / ") : "—"],
    ["Atomic / Covalent / vdW radius", e => `${fmt(e.rAtom)} / ${fmt(e.rCov)} / ${fmt(e.rVdw)} pm`],
    ["Crystal structure", e => escapeHtml(e.crys || "—")],
    ["Lattice constants", e => escapeHtml(e.lattice || (e.a ? `a=${e.a} Å` : "—"))],
    ["Density", e => fmt(e.rho, "g/cm³")],
    ["Melting point", e => e.mpK !== null ? `${e.mpK} K (${e.mp} °C)` : "—"],
    ["Boiling point", e => e.bpK !== null ? `${e.bpK} K (${e.bp} °C)` : "—"],
    ["Thermal conductivity", e => fmt(e.kTherm, "W/(m·K)")],
    ["Magnetic ordering", e => escapeHtml(e.mag || "—")]
  ];

  const headerCells = els.map(e => `
    <th>
      <div style="display:flex; align-items:center; justify-content:space-between; gap:6px;">
        <span style="display:inline-flex; align-items:center; gap:6px;">
          <span class="cat-${e.cat}" style="display:inline-flex; align-items:center; justify-content:center; width:26px; height:26px; border-radius:6px; font-weight:800; font-size:12px;">${e.s}</span>
          <span>${escapeHtml(e.name)} <small style="color:var(--text-muted); font-weight:500;">(Z=${e.n})</small></span>
        </span>
        <button type="button" class="castep-job-icon-btn del" onclick="toggleElementInCompare('${e.s}')" title="Remove ${e.s}">✕</button>
      </div>
    </th>
  `).join("");

  const rowsHtml = propsSpec.map(([label, getter]) => `
    <tr>
      <td style="font-weight:600; color:var(--text-secondary); white-space:nowrap;">${label}</td>
      ${els.map(e => `<td>${getter(e)}</td>`).join("")}
    </tr>
  `).join("");

  tray.innerHTML = `
    <div class="pt-compare-card">
      <div class="pt-compare-hdr">
        <div>
          <strong>Side-by-Side Element Comparison (${els.length}/4)</strong>
          <span style="font-size:11.5px; color:var(--text-muted); margin-left:6px;">Compare radii, valence, electronegativity &amp; lattice compatibility for doping and heterostructures</span>
        </div>
        <button type="button" class="btn btn-outline btn-sm" onclick="clearPtCompareTray()">Clear tray</button>
      </div>
      <div style="overflow-x:auto;">
        <table class="data-table pt-compare-table">
          <thead>
            <tr>
              <th style="min-width:190px;">Property</th>
              ${headerCells}
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
    </div>
  `;
}
window.renderPtComparisonTray = renderPtComparisonTray;

function toggleElementInBasket(sym) {
  const s = String(sym || "").trim();
  if (!s) return;
  const idx = PT_STUDIO_STATE.selectedSymbols.indexOf(s);
  if (idx >= 0) PT_STUDIO_STATE.selectedSymbols.splice(idx, 1);
  else PT_STUDIO_STATE.selectedSymbols.push(s);
  PT_STUDIO_STATE.litManualQuery = false;
  PT_STUDIO_STATE.litState.invalidInfo = null;
  renderPtBasketAndHighlights();
  if (typeof inspectElement === "function" && typeof STATE !== "undefined" && STATE.selectedElement) {
    enhanceElementInspector(STATE.selectedElement);
  }
  searchLiveMaterialsCombined(true);
  _ptSyncLitFromBasket(PT_STUDIO_STATE.selectedSymbols.length > 0);
}
window.toggleElementInBasket = toggleElementInBasket;

function ptQuickPickGroup(key) {
  const presets = {
    tm3d: ["Cr", "Mn", "Fe", "Co", "Ni"],
    chalc: ["S", "Se", "Te"],
    pnict: ["N", "P", "As", "Sb"],
    heavy_soc: ["W", "Pt", "Bi", "Te", "I"],
    janus_demo: ["Mo", "Si", "N", "P"],
    fgt_demo: ["Fe", "Ge", "Te"],
    perov_demo: ["Ba", "Ti", "O"],
    clear: []
  };
  PT_STUDIO_STATE.litManualQuery = false;
  PT_STUDIO_STATE.litState.invalidInfo = null;
  if (key === "clear") {
    PT_STUDIO_STATE.selectedSymbols = [];
    PT_STUDIO_STATE.sourceFilter = "all";
    document.querySelectorAll(".pt-src-pill-btn").forEach(b => b.classList.toggle("active", b.dataset.src === "all"));
    ["pt-search-text", "pt-exclude-el", "pt-lit-query", "pt-lit-keywords"].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.value = "";
    });
    ["pt-el-mode"].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.value = "all_selected";
    });
    ["pt-class-filter", "pt-prop-filter", "pt-dim-filter", "pt-sym-filter", "pt-eg-filter"].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.value = "all";
    });
  } else if (presets[key]) {
    PT_STUDIO_STATE.selectedSymbols = [...presets[key]];
  }
  renderPtBasketAndHighlights();
  if (typeof inspectElement === "function" && typeof STATE !== "undefined" && STATE.selectedElement) {
    enhanceElementInspector(STATE.selectedElement);
  }
  searchLiveMaterialsCombined(key !== "clear");
  _ptSyncLitFromBasket(key !== "clear");
}
window.ptQuickPickGroup = ptQuickPickGroup;

function findMaterialsWithElement(sym) {
  PT_STUDIO_STATE.litManualQuery = false;
  if (!PT_STUDIO_STATE.selectedSymbols.includes(sym)) PT_STUDIO_STATE.selectedSymbols.push(sym);
  const modeEl = document.getElementById("pt-el-mode");
  if (modeEl && PT_STUDIO_STATE.selectedSymbols.length === 1) modeEl.value = "all_selected";
  switchToolkitSubTab("discover");
  renderPtBasketAndHighlights();
  searchLiveMaterialsCombined(true);
  _ptSyncLitFromBasket(true);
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
  const r = Math.round(239 - c * 19 + (1 - Math.abs(c - 0.5) * 2) * 16);
  const g = Math.round(246 - c * 155);
  const b = Math.round(255 - c * 215);
  return { bg: `rgb(${r},${g},${b})`, fg: c > 0.65 ? "#ffffff" : "#0f172a" };
}

function applyPtGridOverlays() {
  const grid = document.getElementById("periodic-table-grid");
  const dataset = (typeof PRO_ELEMENTS_DATA !== "undefined" && PRO_ELEMENTS_DATA.length)
    ? PRO_ELEMENTS_DATA
    : (typeof ELEMENTS_DATA !== "undefined" ? ELEMENTS_DATA : []);
  if (!grid || !dataset.length) return;

  const q = PT_STUDIO_STATE.searchQuery;
  const mode = PT_STUDIO_STATE.heatmapMode;
  const catF = PT_STUDIO_STATE.categoryFilter || "all";
  const tempOn = Boolean(PT_STUDIO_STATE.tempModeActive);
  const tempK = Number(PT_STUDIO_STATE.tempK ?? 298);
  const selSet = new Set(PT_STUDIO_STATE.selectedSymbols);
  const cmpSet = new Set(PT_STUDIO_STATE.compareSymbols);
  const legendBox = document.getElementById("pt-heatmap-legend");

  const modeMeta = {
    family:  { text: "Chemical category view — Click any element to inspect, Ctrl+Click for Material Basket, Alt+Click to pin to Comparison Tray." },
    rAtom:   { min: 31,   max: 300,  unit: "Atomic radius (pm)", get: e => e.rAtom },
    radius:  { min: 28,   max: 250,  unit: "Covalent radius (pm)", get: e => e.rCov ?? getPtExtProp(e.s).rCov },
    en:      { min: 0.7,  max: 3.98, unit: "Pauling electronegativity (χ)", get: e => e.en },
    ie1:     { min: 3.89, max: 24.6, unit: "1st ionization energy (eV)", get: e => e.ie1 },
    mpK:     { min: 14,   max: 3823, unit: "Melting point (K)", get: e => e.mpK },
    rho:     { min: 0.01, max: 22.6, unit: "Density (g/cm³)", get: e => e.rho, log: true },
    valence: { min: 1,    max: 16,   unit: "Valence electrons", get: e => e.valence ?? getPtExtProp(e.s).val },
    mag:     { text: "Spin-bearing elements highlighted: 3d transition metals (V–Ni) and 4f lanthanides (Nd–Er)." },
    soc:     { text: "Strong spin–orbit coupling elements highlighted (heavy 4d/5d/p-block, Z ≥ 41)." }
  };

  let solidCnt = 0, liquidCnt = 0, gasCnt = 0, unkCnt = 0;

  const exactSymMatch = q && dataset.some(e => e.s.toLowerCase() === q);
  grid.querySelectorAll(".pt-cell[data-sym]").forEach(cell => {
    const sym = cell.dataset.sym;
    const z = parseInt(cell.dataset.z, 10);
    const el = _ptGetRichElByZ(z);
    if (!el) return;
    const ex = getPtExtProp(sym);

    cell.classList.toggle("pt-cell-selected", selSet.has(sym));
    cell.classList.toggle("pt-cell-compared", cmpSet.has(sym));

    const matchesCat = catF === "all" || el.cat === catF;
    const matchesQ = !q || (exactSymMatch
      ? (el.s.toLowerCase() === q || el.name.toLowerCase().startsWith(q))
      : (el.s.toLowerCase().includes(q) || el.name.toLowerCase().includes(q) || String(el.n) === q || (el.catLabel || el.cat).toLowerCase().includes(q) || (el.crys || "").toLowerCase().includes(q)));
    cell.classList.toggle("pt-cell-dim", Boolean((q && !matchesQ) || !matchesCat));

    cell.style.background = "";
    cell.style.color = "";
    cell.style.borderColor = "";
    const enSpan = cell.querySelector(".pt-en");

    if (tempOn && typeof getElementPhaseAtTempK === "function") {
      const ph = getElementPhaseAtTempK(el, tempK);
      if (ph === "Solid") {
        solidCnt++;
        cell.style.background = "#e0e7ff";
        cell.style.color = "#1e3a8a";
        cell.style.borderColor = "#a5b4fc";
        if (enSpan) enSpan.textContent = "S";
      } else if (ph === "Liquid") {
        liquidCnt++;
        cell.style.background = "#fed7aa";
        cell.style.color = "#9a3412";
        cell.style.borderColor = "#fb923c";
        if (enSpan) enSpan.textContent = "L";
      } else if (ph === "Gas") {
        gasCnt++;
        cell.style.background = "#d1fae5";
        cell.style.color = "#065f46";
        cell.style.borderColor = "#6ee7b7";
        if (enSpan) enSpan.textContent = "G";
      } else {
        unkCnt++;
        cell.style.background = "#f1f5f9";
        cell.style.color = "#64748b";
        if (enSpan) enSpan.textContent = "?";
      }
    } else if (mode === "mag") {
      cell.style.background = ex.isMagnetic ? "linear-gradient(135deg, #fee2e2, #fecaca)" : "#f8fafc";
      cell.style.color = ex.isMagnetic ? "#991b1b" : "#94a3b8";
      if (enSpan) enSpan.textContent = ex.isMagnetic ? "Spin" : `${el.valence ?? ex.val}e`;
    } else if (mode === "soc") {
      cell.style.background = ex.isHeavySoc ? "linear-gradient(135deg, #ede9fe, #ddd6fe)" : "#f8fafc";
      cell.style.color = ex.isHeavySoc ? "#5b21b6" : "#94a3b8";
      if (enSpan) enSpan.textContent = ex.isHeavySoc ? `Z${el.n}` : (el.en !== null ? el.en.toFixed(1) : "-");
    } else if (modeMeta[mode] && Number.isFinite(modeMeta[mode].min)) {
      const mm = modeMeta[mode];
      const v = mm.get(el);
      if (v === null || v === undefined || !Number.isFinite(v)) {
        cell.style.background = "#f1f5f9";
        cell.style.color = "#64748b";
        if (enSpan) enSpan.textContent = "—";
      } else {
        let t;
        if (mm.log) {
          const lv = Math.log10(Math.max(mm.min, v));
          t = (lv - Math.log10(mm.min)) / Math.max(1e-6, Math.log10(mm.max) - Math.log10(mm.min));
        } else {
          t = (v - mm.min) / Math.max(1e-6, mm.max - mm.min);
        }
        const col = _ptInterpolateHeatmap(t);
        cell.style.background = col.bg;
        cell.style.color = col.fg;
        if (enSpan) {
          if (mode === "rAtom" || mode === "radius" || mode === "mpK" || mode === "valence") enSpan.textContent = `${Math.round(v)}`;
          else enSpan.textContent = Math.abs(v) >= 100 ? `${Math.round(v)}` : v.toFixed(1);
        }
      }
    } else {
      if (enSpan) enSpan.textContent = el.en !== null ? el.en.toFixed(1) : "-";
    }
  });

  if (legendBox) {
    if (tempOn) {
      legendBox.innerHTML = `
        <span style="font-weight:700; color:#0f172a;">Phase state at ${tempK} K (${(tempK - 273.15).toFixed(1)} °C):</span>
        <span class="pt-phase-pill is-solid">Solid (${solidCnt})</span>
        <span class="pt-phase-pill is-liquid">Liquid (${liquidCnt})</span>
        <span class="pt-phase-pill is-gas">Gas (${gasCnt})</span>
        ${unkCnt ? `<span class="pt-phase-pill is-unk">Unknown (${unkCnt})</span>` : ""}
      `;
    } else {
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
  }
}

function renderPtBasketAndHighlights() {
  applyPtGridOverlays();
  const tray = document.getElementById("pt-basket-chips");
  if (!tray) return;
  if (!PT_STUDIO_STATE.selectedSymbols.length) {
    tray.innerHTML = `<span style="font-size:11.5px; color:#64748b;">No elements selected — Ctrl+Click any element above or search by formula.</span>`;
    return;
  }
  tray.innerHTML = PT_STUDIO_STATE.selectedSymbols.map(s => `
    <span class="pt-el-chip">
      <strong>${escapeHtml(s)}</strong>
      <button type="button" onclick="toggleElementInBasket('${escapeHtml(s)}')">✕</button>
    </span>
  `).join("");
}
window.renderPtBasketAndHighlights = renderPtBasketAndHighlights;

function renderProElementInspector(rawEl) {
  const box = document.getElementById("element-inspector");
  if (!box || !rawEl) return;
  const el = _ptGetRichElByZ(rawEl.n) || rawEl;
  const ex = getPtExtProp(el.s);
  const inBasket = PT_STUDIO_STATE.selectedSymbols.includes(el.s);
  const inCmp = PT_STUDIO_STATE.compareSymbols.includes(el.s);
  const fmt = (v, u = "") => (v === null || v === undefined || v === "") ? "—" : `${v}${u ? " " + u : ""}`;
  const phaseNow = PT_STUDIO_STATE.tempModeActive && typeof getElementPhaseAtTempK === "function"
    ? `${getElementPhaseAtTempK(el, PT_STUDIO_STATE.tempK)} at ${PT_STUDIO_STATE.tempK} K`
    : (el.phaseStp || "—");
  const ieList = Array.isArray(el.ie)
    ? el.ie.map((v, idx) => `<span class="pt-ie-chip">IE<sub>${idx + 1}</sub>: <strong>${v !== null ? v.toFixed(2) + " eV" : "—"}</strong></span>`).join(" ")
    : "—";

  box.innerHTML = `
    <div class="pt-pro-inspector">
      <div class="pt-pro-insp-head">
        <div style="display:flex; align-items:center; gap:14px; flex-wrap:wrap;">
          <div class="cat-${el.cat} pt-pro-tile-lg">
            <div style="font-size:11px; font-weight:700; opacity:0.85;">${el.n}</div>
            <div style="font-size:26px; font-weight:800; line-height:1;">${el.s}</div>
            <div style="font-size:10px; font-weight:600; opacity:0.85;">${el.m}</div>
          </div>
          <div>
            <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
              <h3 style="margin:0; font-size:19px; font-weight:800; color:var(--text-main);">${escapeHtml(el.name)} (${el.s})</h3>
              <span class="badge cat-${el.cat}" style="font-size:11.5px;">${escapeHtml(el.catLabel || el.cat)}</span>
              <span class="badge badge-slate" style="font-size:11.5px;">Group ${el.g} · Period ${el.period || el.p} · ${el.block || "—"}-block</span>
              <span class="badge badge-amber" style="font-size:11.5px;">Phase: ${escapeHtml(phaseNow)}</span>
              ${ex.isMagnetic ? `<span class="badge badge-amber" style="font-size:11px;">🧲 Spin-bearing</span>` : ""}
              ${ex.isHeavySoc ? `<span class="badge badge-purple" style="font-size:11px; background:#ede9fe; color:#5b21b6; border-color:#ddd6fe;">⚡ Strong SOC</span>` : ""}
            </div>
            <div style="font-size:12.5px; color:var(--text-secondary); margin-top:5px;">
              <strong>Standard atomic weight:</strong> ${el.m} g/mol &nbsp;·&nbsp;
              <strong>STP phase:</strong> ${escapeHtml(el.phaseStp || "—")} &nbsp;·&nbsp;
              <strong>Valence electrons:</strong> ${fmt(el.valence ?? ex.val)} &nbsp;·&nbsp;
              <strong>Magnetic ordering:</strong> ${escapeHtml(el.mag || "—")}
            </div>
          </div>
        </div>
        <div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center;">
          <button type="button" class="btn btn-outline btn-sm ${inCmp ? "pt-btn-active" : ""}" onclick="toggleElementInCompare('${escapeHtml(el.s)}')" title="Pin up to 4 elements for side-by-side comparison">
            ${inCmp ? `✓ Pinned (${PT_STUDIO_STATE.compareSymbols.length}/4)` : `📌 Pin to Compare`}
          </button>
          <button type="button" class="btn btn-outline btn-sm ${inBasket ? "pt-btn-active" : ""}" onclick="toggleElementInBasket('${escapeHtml(el.s)}')">
            ${inBasket ? `✓ In Basket` : `+ Material Basket`}
          </button>
          <button type="button" class="btn btn-outline btn-sm" style="border-color:#0f766e; color:#0f766e;" onclick="findMaterialsWithElement('${escapeHtml(el.s)}')">
            🔍 Materials DB
          </button>
          <button type="button" class="btn btn-primary btn-sm" onclick="appendElementToFormula('${escapeHtml(el.s)}')">
            + Append to Formula
          </button>
        </div>
      </div>

      <div class="pt-pro-insp-cols">
        <div class="pt-pro-insp-card">
          <div class="pt-pro-insp-sec-title">Electronic properties</div>
          <div class="pt-pro-kv"><span>Noble-gas config</span><code>${escapeHtml(el.conf || "—")}</code></div>
          <div class="pt-pro-kv"><span>Full configuration</span><code style="font-size:11px;">${escapeHtml(el.fullConf || el.conf || "—")}</code></div>
          <div class="pt-pro-kv"><span>Valence electrons</span><strong>${fmt(el.valence ?? ex.val)}</strong></div>
          <div class="pt-pro-kv"><span>Oxidation states</span><strong>${escapeHtml(el.ox || "—")}</strong></div>
          <div class="pt-pro-kv"><span>Pauling electronegativity (χ)</span><strong>${fmt(el.en)}</strong></div>
          <div class="pt-pro-kv"><span>Electron affinity</span><strong>${el.eaKj !== null && el.eaKj !== undefined ? `${el.eaKj} kJ/mol (${el.eaEv} eV)` : "—"}</strong></div>
          <div class="pt-pro-kv" style="flex-direction:column; align-items:flex-start; gap:4px;">
            <span>Ionization energies (1st – 3rd)</span>
            <div style="display:flex; gap:5px; flex-wrap:wrap;">${ieList}</div>
          </div>
        </div>

        <div class="pt-pro-insp-card">
          <div class="pt-pro-insp-sec-title">Structural &amp; atomic radii</div>
          <div class="pt-pro-kv"><span>Atomic radius</span><strong>${fmt(el.rAtom, "pm")}</strong></div>
          <div class="pt-pro-kv"><span>Covalent radius</span><strong>${fmt(el.rCov ?? ex.rCov, "pm")}</strong></div>
          <div class="pt-pro-kv"><span>van der Waals radius</span><strong>${fmt(el.rVdw, "pm")}</strong></div>
          <div class="pt-pro-kv"><span>Shannon ionic radius (VI)</span><strong>${fmt(ex.rIon, "pm")}</strong></div>
          <div class="pt-pro-kv"><span>Crystal structure</span><strong>${escapeHtml(el.crys || "—")}</strong></div>
          <div class="pt-pro-kv"><span>Lattice constants</span><strong>${escapeHtml(el.lattice || (el.a ? `a = ${el.a} Å` : "—"))}</strong></div>
        </div>

        <div class="pt-pro-insp-card">
          <div class="pt-pro-insp-sec-title">Physical &amp; thermal properties</div>
          <div class="pt-pro-kv"><span>Density (STP)</span><strong>${fmt(el.rho, "g/cm³")}</strong></div>
          <div class="pt-pro-kv"><span>Melting point</span><strong>${el.mpK !== null ? `${el.mpK} K (${el.mp} °C)` : "—"}</strong></div>
          <div class="pt-pro-kv"><span>Boiling point</span><strong>${el.bpK !== null ? `${el.bpK} K (${el.bp} °C)` : "—"}</strong></div>
          <div class="pt-pro-kv"><span>Thermal conductivity</span><strong>${fmt(el.kTherm, "W/(m·K)")}</strong></div>
          <div class="pt-pro-kv"><span>Magnetic ordering</span><strong>${escapeHtml(el.mag || "—")}</strong></div>
          <div class="pt-pro-kv"><span>Phase at STP</span><strong>${escapeHtml(el.phaseStp || "—")}</strong></div>
        </div>
      </div>
    </div>
  `;
}

function enhanceElementInspector(el) {
  renderProElementInspector(el);
}
window.enhanceElementInspector = enhanceElementInspector;
window.renderProElementInspector = renderProElementInspector;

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
  const ksMjM2 = (eJ / (areaA2 * 1e-20)) * 1e3;
  const kvKjM3 = (eJ / (areaA2 * 1e-20 * thickNm * 1e-9)) * 1e-3;
  const diskArea = Math.PI * 25e-18;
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
  const arealMgM2 = (molarMass * zFu) / 6.02214076e23 / (areaA2 * 1e-20) * 1000;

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
    const isFullH = totalN === 4 && syms.length === 3;
    const isHalfH = totalN === 3 && syms.length === 3;
    const spM = isFullH ? Math.abs(desc.totalVal - 24) : (isHalfH ? Math.abs(desc.totalVal - 18) : null);
    const spinOnlyMuB = Math.sqrt(nUnpaired * (nUnpaired + 2));
    const useMom = nUnpaired > 0 ? nUnpaired : (spM ?? 2.0);
    const msKm = ((useMom * 9.2740100783e-24) / (volA3 * 1e-30)) * 1e-3;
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
  if (typeof syncLegacyElementsGlobals === "function") syncLegacyElementsGlobals();
  renderPtBasketAndHighlights();
  renderPtComparisonTray();
  renderPtLitSuggestions();
  if (typeof STATE !== "undefined" && !STATE.selectedElement && typeof inspectElement === "function") {
    inspectElement(42); // Default to Mo (Molybdenum) for instant rich scientific showcase
  }
  const isActive = Boolean(document.querySelector("#tab-toolkit.active"));
  searchLiveMaterialsCombined(isActive && _ptHasActiveMatCriteria() && PT_STUDIO_STATE.matCache.size === 0);
  if (isActive && PT_STUDIO_STATE.litState.query && PT_STUDIO_STATE.litCache.size === 0) {
    runLiveLiteratureCheck();
  } else {
    renderLiveLiteratureReport();
  }
  if (!PT_STUDIO_STATE.initialized) {
    PT_STUDIO_STATE.initialized = true;
    if (typeof initProCalcSuite === "function") initProCalcSuite();
    updateDftUnitMatrix("ev");
    updateEfieldMatrix("va");
    updateMaeUnitMatrix();
    updateCrystalBuilder();
    updateBondAndPerovskiteCalc();
    updateMagneticSpinEstimator();
  }
}
window.initPeriodicStudio = initPeriodicStudio;
