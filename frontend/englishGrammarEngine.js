// ============================================================================
// English Writing Studio — Syntax-Aware Academic & General Grammar Engine (v452)
// Works in both Dedicated Web Worker (`importScripts`) and Main Thread.
//
// Solves classic naive-regex false positives (e.g., "The data supporting the
// findings of this paper are available..." -> "of this paper" is a PP modifier,
// head subject is plural "data", so "are" is 100% CORRECT!) while catching real
// local AND long-distance grammar errors with high precision:
//   1. Smart abbreviation-aware sentence segmentation (Fig., Eq., et al., etc.)
//   2. Clause / NP / PP / Participial Phrase Subject–Verb Agreement resolver
//   3. Modal, Auxiliary, Infinitive & Perfect/Passive verb-form validator
//   4. Determiner–Noun number, irregular Greek/Latin scientific plurals &
//      uncountable noun checks
//   5. Academic prepositions, correlative conjunctions & double comparisons
//   6. Context-guarded confusables (fixed its/it's, their/there, affect/effect,
//      cite/site, peak/peek, discrete/discreet, stationary/stationery, etc.)
//   7. Upgraded phonetic a/an engine (STEM acronyms, initialisms, numbers)
//   8. Punctuation, conjunctive-adverb commas, capitalization & paired brackets
// ============================================================================

(function (global) {
  "use strict";

  // --------------------------------------------------------------------------
  // 1. Linguistic Lexicons
  // --------------------------------------------------------------------------
  const ABBREVIATIONS = new Set([
    "fig", "figs", "eq", "eqs", "ref", "refs", "sec", "secs", "ch", "vol", "no", "nos",
    "dr", "prof", "mr", "mrs", "ms", "jr", "sr", "st", "vs", "etc", "al", "approx", "ca",
    "cf", "inc", "ltd", "corp", "dept", "univ", "inst", "est", "min", "max", "avg", "std",
    "jan", "feb", "mar", "apr", "jun", "jul", "aug", "sep", "sept", "oct", "nov", "dec",
    "u.s", "u.k", "e.g", "i.e", "ph.d", "m.s", "b.s", "a.m", "p.m", "f.u"
  ]);

  const PREPOSITIONS = new Set([
    "of", "in", "on", "for", "from", "by", "with", "to", "at", "into", "onto",
    "through", "throughout", "under", "underneath", "beneath", "below", "over", "above",
    "between", "among", "amongst", "across", "within", "without", "during", "about",
    "against", "toward", "towards", "near", "beyond", "behind", "beside", "besides",
    "via", "using", "regarding", "concerning", "including", "excluding", "despite",
    "than", "as", "like", "after", "before", "since", "until", "till", "per", "upon",
    "around", "along", "outside", "inside", "off", "past", "versus", "vs", "amid", "amidst"
  ]);

  const CLAUSE_SUBORDINATORS = new Set([
    "that", "which", "who", "whom", "whose", "because", "although", "though",
    "whereas", "while", "if", "unless", "when", "whenever", "where", "wherever",
    "whether", "once"
  ]);

  const DETERMINERS_SG = new Set(["this", "that", "a", "an", "each", "every", "another", "either", "neither", "one"]);
  const DETERMINERS_PL = new Set(["these", "those", "many", "several", "various", "numerous", "multiple", "both", "few", "fewer", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"]);
  const DETERMINERS_NEUTRAL = new Set(["the", "my", "our", "your", "his", "her", "its", "their", "some", "any", "all", "most", "no", "such", "other", "certain", "different", "additional", "further", "more", "most", "less", "least", "much", "little", "enough", "what", "whose"]);

  const ADVERBS_PREVERB = new Set([
    "not", "never", "always", "often", "usually", "typically", "generally", "commonly",
    "frequently", "rarely", "seldom", "sometimes", "occasionally", "also", "still", "already",
    "just", "only", "merely", "simply", "even", "now", "then", "here", "there", "further",
    "strongly", "weakly", "significantly", "substantially", "dramatically", "markedly",
    "slightly", "modestly", "moderately", "greatly", "highly", "largely", "mostly", "mainly",
    "primarily", "chiefly", "essentially", "basically", "partially", "partly", "completely",
    "fully", "entirely", "totally", "directly", "indirectly", "clearly", "evidently",
    "obviously", "apparently", "unambiguously", "consistently", "systematically", "accurately",
    "precisely", "closely", "well", "better", "rapidly", "slowly", "gradually", "smoothly",
    "monotonically", "linearly", "nonlinearly", "exponentially", "sharply", "steeply",
    "positively", "negatively", "adversely", "favorably", "favourably", "effectively",
    "efficiently", "readily", "easily", "naturally", "inherently", "intrinsically",
    "predominantly", "exclusively", "simultaneously", "independently", "jointly", "mutually",
    "locally", "globally", "experimentally", "theoretically", "computationally", "numerically",
    "analytically", "qualitatively", "quantitatively", "thermodynamically", "energetically",
    "dynamically", "mechanically", "magnetically", "electrically", "optically", "chemically",
    "structurally", "electronically", "indeed", "actually", "virtually", "nearly", "almost",
    "approximately", "roughly", "about", "likely", "probably", "possibly", "potentially",
    "presumably", "seemingly", "undoubtedly", "certainly", "definitely", "surely", "truly",
    "really", "very", "quite", "rather", "somewhat", "fairly", "too", "so", "thus", "hence",
    "therefore", "however", "moreover", "furthermore", "consequently", "nonetheless", "nevertheless"
  ]);

  const MODALS = new Set(["can", "could", "will", "would", "shall", "should", "may", "might", "must"]);
  const CAUSATIVE_OR_PERCEPTION = new Set(["let", "lets", "make", "makes", "made", "help", "helps", "helped", "have", "has", "had", "see", "sees", "saw", "watch", "watches", "watched", "hear", "hears", "heard", "feel", "feels", "felt", "notice", "notices", "noticed", "observe", "observes", "observed"]);
  const CAUSATIVE_INVARIANT_STOP = new Set(["let", "made", "helped", "saw", "watched", "heard", "felt", "noticed", "observed"]);
  const SUBJUNCTIVE_TRIGGERS = new Set(["suggest", "suggests", "suggested", "recommend", "recommends", "recommended", "require", "requires", "required", "insist", "insists", "insisted", "demand", "demands", "demanded", "propose", "proposes", "proposed", "request", "requests", "requested", "essential", "vital", "important", "necessary", "crucial", "critical", "imperative", "mandatory", "advisable", "preferable"]);

  // Common post-nominal past participles introducing reduced relative clauses:
  // "The values calculated in this paper are..." / "The data reported here show..."
  const POST_NOMINAL_PAST_PARTICIPLES = new Set([
    "reported", "observed", "obtained", "calculated", "measured", "computed", "simulated",
    "predicted", "presented", "shown", "listed", "plotted", "summarized", "summarised",
    "described", "discussed", "proposed", "introduced", "developed", "synthesized",
    "synthesised", "prepared", "fabricated", "grown", "annealed", "doped", "strained",
    "applied", "induced", "caused", "generated", "produced", "found", "detected",
    "identified", "discovered", "extracted", "derived", "fitted", "used", "employed",
    "utilized", "utilised", "adopted", "performed", "conducted", "carried", "investigated",
    "examined", "analyzed", "analysed", "studied", "explored", "tested", "verified",
    "validated", "confirmed", "published", "cited", "included", "contained", "stored",
    "given", "taken", "made", "built", "formed", "based", "located", "situated",
    "positioned", "aligned", "coupled", "bonded", "attached", "connected", "linked",
    "associated", "related", "compared", "normalized", "normalised", "projected",
    "restricted", "confined", "exposed", "subjected", "collected", "recorded", "acquired",
    "selected", "chosen", "defined", "considered", "assumed", "expected", "required",
    "needed", "involved", "encountered", "manifested", "exhibited", "displayed", "revealed",
    "indicated", "suggested", "demonstrated", "established", "implemented", "constructed",
    "designed", "engineered", "optimized", "optimised", "relaxed", "converged", "screened",
    "evaluated", "assessed", "quantified", "determined", "estimated", "approximated", "noted",
    "available", "accessible", "applicable", "comparable", "compatible", "consistent",
    "relevant", "similar", "identical", "equivalent", "proportional", "sensitive", "subject",
    "responsible", "suitable", "sufficient", "necessary", "essential", "critical", "present",
    "absent", "visible", "evident", "apparent", "clear", "distinct", "different", "separate"
  ]);

  // Strict plural nouns (regular & irregular scientific + general)
  const STRICT_PLURAL_NOUNS = new Set([
    "results", "findings", "calculations", "measurements", "experiments", "observations",
    "simulations", "authors", "studies", "values", "curves", "spectra", "bands",
    "phenomena", "criteria", "analyses", "hypotheses", "bases", "axes", "matrices",
    "indices", "vertices", "radii", "nuclei", "moduli", "stimuli", "foci", "strata",
    "bacteria", "quanta", "electrons", "protons", "neutrons", "holes", "atoms", "ions",
    "molecules", "layers", "monolayers", "bilayers", "trilayers", "multilayers",
    "heterostructures", "superlattices", "supercells", "materials", "compounds", "alloys",
    "crystals", "structures", "lattices", "defects", "vacancies", "interstitials", "dopants",
    "impurities", "states", "orbitals", "phonons", "magnons", "excitons", "polarons",
    "plasmons", "skyrmions", "spins", "valleys", "energies", "gaps", "barriers", "potentials",
    "fields", "forces", "stresses", "strains", "temperatures", "pressures", "frequencies",
    "wavelengths", "velocities", "masses", "charges", "currents", "voltages", "powers",
    "densities", "concentrations", "rates", "ratios", "coefficients", "parameters", "constants",
    "variables", "functions", "equations", "formulas", "expressions", "figures", "tables",
    "plots", "graphs", "charts", "diagrams", "maps", "profiles", "distributions", "patterns",
    "trends", "shifts", "splittings", "transitions", "peaks", "dips", "modes", "branches",
    "paths", "points", "sites", "bonds", "angles", "distances", "lengths", "widths", "heights",
    "thicknesses", "areas", "volumes", "surfaces", "interfaces", "edges", "boundaries",
    "corners", "regions", "domains", "phases", "regimes", "limits", "conditions", "effects",
    "mechanisms", "interactions", "couplings", "contributions", "components", "factors",
    "features", "properties", "characteristics", "behaviors", "behaviours", "differences",
    "variations", "fluctuations", "changes", "modifications", "enhancements", "reductions",
    "increases", "decreases", "improvements", "discrepancies", "deviations", "errors",
    "uncertainties", "samples", "specimens", "devices", "substrates", "films", "sheets",
    "ribbons", "nanoribbons", "nanosheets", "nanotubes", "nanowires", "nanoparticles",
    "clusters", "complexes", "models", "methods", "approaches", "techniques", "algorithms",
    "schemes", "protocols", "procedures", "frameworks", "tools", "packages", "programs",
    "codes", "scripts", "files", "folders", "datasets", "records", "references", "citations",
    "papers", "articles", "manuscripts", "reports", "reviews", "books", "chapters", "sections",
    "paragraphs", "sentences", "words", "terms", "symbols", "numbers", "digits", "steps",
    "stages", "cycles", "iterations", "runs", "cases", "trials", "tests", "benchmarks",
    "comparisons", "conclusions", "implications", "applications", "opportunities", "challenges",
    "limitations", "issues", "problems", "solutions", "strategies", "designs", "configurations",
    "geometries", "orientations", "directions", "dimensions", "coordinates", "vectors",
    "tensors", "operators", "eigenvalues", "eigenstates", "wavefunctions", "people", "men",
    "women", "children", "researchers", "scientists", "physicists", "chemists", "engineers",
    "students", "colleagues", "reviewers", "editors", "readers", "users", "members", "teams",
    "groups", "labs", "laboratories", "institutions", "universities", "companies", "systems",
    "networks", "processes", "reactions", "pathways", "channels", "reasons", "causes",
    "origins", "sources", "levels", "details", "aspects", "benefits", "advantages", "goals",
    "objectives", "questions", "tasks", "items", "entries", "rows", "columns", "cells",
    "nodes", "edges", "links", "signals", "waves", "pulses", "beams", "rays", "photons",
    "carriers", "dipoles", "moments", "torques", "fluxes", "gradients", "slopes", "offsets",
    "corrections", "approximations", "assumptions", "predictions", "estimates", "computations",
    "evaluations", "assessments", "investigations", "examinations", "explorations", "checks"
  ]);

  // Strict singular nouns (count + uncountable + -ics fields)
  const STRICT_SINGULAR_NOUNS = new Set([
    "paper", "study", "work", "article", "manuscript", "report", "review", "thesis",
    "dissertation", "chapter", "section", "paragraph", "sentence", "abstract", "introduction",
    "conclusion", "summary", "overview", "discussion", "analysis", "comparison", "evaluation",
    "assessment", "investigation", "examination", "exploration", "observation", "measurement",
    "calculation", "simulation", "computation", "optimization", "optimisation", "minimization",
    "convergence", "derivation", "formulation", "implementation", "verification", "validation",
    "confirmation", "demonstration", "illustration", "visualization", "interpretation",
    "explanation", "description", "characterization", "characterisation", "classification",
    "identification", "detection", "discovery", "synthesis", "fabrication", "preparation",
    "growth", "deposition", "annealing", "exfoliation", "model", "method", "approach",
    "technique", "algorithm", "scheme", "protocol", "procedure", "framework", "strategy",
    "design", "architecture", "pipeline", "workflow", "tool", "package", "software",
    "hardware", "program", "code", "script", "system", "platform", "database", "portal",
    "interface", "module", "engine", "solver", "parser", "library", "figure", "table", "plot",
    "graph", "chart", "diagram", "map", "profile", "spectrum", "curve", "line", "band", "gap",
    "bandgap", "peak", "dip", "mode", "branch", "state", "level", "orbital", "wavefunction",
    "eigenvalue", "eigenstate", "hamiltonian", "operator", "matrix", "tensor", "vector",
    "scalar", "equation", "formula", "expression", "relation", "relationship", "correlation",
    "dependence", "trend", "shift", "splitting", "transition", "mechanism", "interaction",
    "coupling", "hybridization", "hybridisation", "effect", "phenomenon", "property",
    "characteristic", "behavior", "behaviour", "performance", "stability", "anisotropy",
    "magnetism", "ferromagnetism", "antiferromagnetism", "ferroelectricity", "piezoelectricity",
    "conductivity", "resistivity", "mobility", "permeability", "permittivity", "susceptibility",
    "polarizability", "polarization", "polarisation", "magnetization", "magnetisation",
    "symmetry", "asymmetry", "topology", "chirality", "dimensionality", "stoichiometry",
    "concentration", "density", "energy", "enthalpy", "entropy", "potential", "barrier",
    "threshold", "limit", "boundary", "edge", "surface", "layer", "monolayer", "bilayer",
    "trilayer", "heterostructure", "superlattice", "supercell", "lattice", "crystal",
    "structure", "geometry", "configuration", "phase", "regime", "material", "compound",
    "alloy", "oxide", "nitride", "carbide", "sulfide", "selenide", "telluride", "perovskite",
    "semiconductor", "insulator", "metal", "semimetal", "magnet", "ferromagnet",
    "superconductor", "substrate", "film", "sheet", "ribbon", "nanoribbon", "nanotube",
    "nanowire", "nanoparticle", "atom", "ion", "electron", "hole", "proton", "neutron",
    "phonon", "magnon", "exciton", "skyrmion", "spin", "valley", "charge", "dipole", "moment",
    "current", "voltage", "field", "force", "stress", "strain", "pressure", "temperature",
    "frequency", "wavelength", "velocity", "mass", "radius", "length", "width", "height",
    "thickness", "area", "volume", "angle", "distance", "ratio", "rate", "factor",
    "coefficient", "parameter", "constant", "variable", "value", "number", "amount",
    "quantity", "fraction", "percentage", "proportion", "set", "group", "sequence", "range",
    "distribution", "average", "mean", "median", "variance", "deviation", "error",
    "uncertainty", "accuracy", "precision", "reliability", "sensitivity", "efficiency",
    "capacity", "capability", "strength", "magnitude", "amplitude", "intensity", "slope",
    "intercept", "criterion", "hypothesis", "basis", "axis", "index", "vertex", "nucleus",
    "medium", "modulus", "stimulus", "focus", "stratum", "quantum", "datum", "information",
    "evidence", "research", "equipment", "advice", "feedback", "knowledge", "progress",
    "literature", "physics", "mathematics", "thermodynamics", "electrodynamics", "mechanics",
    "optics", "acoustics", "spintronics", "valleytronics", "electronics", "kinetics",
    "dynamics", "economics", "genetics", "author", "researcher", "scientist", "physicist",
    "chemist", "engineer", "student", "reviewer", "editor", "reader", "user", "team", "lab",
    "laboratory", "university", "institute", "problem", "issue", "challenge", "limitation",
    "bottleneck", "question", "task", "goal", "objective", "purpose", "aim", "scope",
    "finding", "result", "outcome", "consequence", "implication", "impact", "influence",
    "role", "advantage", "benefit", "feature", "aspect", "detail", "point", "step", "stage",
    "process", "reaction", "pathway", "channel", "reason", "cause", "origin", "source",
    "nature", "presence", "absence", "existence", "emergence", "occurrence", "appearance",
    "formation", "generation", "induction", "enhancement", "reduction", "suppression",
    "increase", "decrease", "improvement", "degradation", "variation", "change", "evolution",
    "progression", "difference", "discrepancy", "agreement", "consistency", "disagreement",
    "mismatch", "contrast", "similarity", "equivalence", "sum", "total", "collection", "list",
    "pair", "subset", "combination", "mixture", "sample", "specimen", "device", "defect",
    "vacancy", "dopant", "impurity", "cluster", "complex", "matrix", "network", "signal",
    "wave", "pulse", "beam", "ray", "photon", "carrier", "torque", "flux", "gradient",
    "offset", "correction", "approximation", "assumption", "prediction", "estimate", "check",
    "benchmark", "test", "trial", "case", "run", "cycle", "iteration", "file", "folder",
    "dataset", "record", "reference", "citation", "entry", "row", "column", "cell", "node",
    "link", "man", "woman", "child", "person", "everyone", "everybody", "everything",
    "someone", "somebody", "something", "anyone", "anybody", "anything", "no one", "nobody",
    "nothing", "each", "either", "neither"
  ]);

  // Nouns that are legitimately BOTH singular & plural (or mass/plural in science)
  const AMBIGUOUS_NUMBER_NOUNS = new Set([
    "data", "series", "species", "means", "statistics", "politics", "ethics", "acoustics",
    "staff", "faculty", "committee", "family", "audience", "majority", "minority", "rest",
    "half", "percent", "all", "most", "some", "none", "any", "more", "plenty", "lot", "lots"
  ]);

  // Singular nouns that take plural -s when pluralized, or irregular scientific plurals
  const IRREGULAR_SG_TO_PL = {
    phenomenon: "phenomena", criterion: "criteria", spectrum: "spectra",
    analysis: "analyses", hypothesis: "hypotheses", basis: "bases", axis: "axes",
    matrix: "matrices", index: "indices", vertex: "vertices", radius: "radii",
    nucleus: "nuclei", medium: "media", modulus: "moduli", stimulus: "stimuli",
    focus: "foci", stratum: "strata", bacterium: "bacteria", quantum: "quanta",
    datum: "data", thesis: "theses", crisis: "crises", parenthesis: "parentheses",
    synopsis: "synopses", diagnosis: "diagnoses", appendix: "appendices",
    formula: "formulas", study: "studies", property: "properties", vacancy: "vacancies",
    density: "densities", energy: "energies", frequency: "frequencies", symmetry: "symmetries",
    boundary: "boundaries", impurity: "impurities", cavity: "cavities", quantity: "quantities",
    velocity: "velocities", trajectory: "trajectories", geometry: "geometries",
    anomaly: "anomalies", family: "families", theory: "theories", category: "categories",
    methodology: "methodologies", discrepancy: "discrepancies", uncertainty: "uncertainties",
    capability: "capabilities", opportunity: "opportunities", possibility: "possibilities",
    activity: "activities", stability: "stabilities", conductivity: "conductivities",
    efficiency: "efficiencies", tendency: "tendencies", entry: "entries", summary: "summaries"
  };

  // Words that can be BOTH noun and verb (requires extra context guard before flagging!)
  const NOUN_VERB_AMBIGUOUS = new Set([
    "study", "studies", "work", "works", "model", "models", "result", "results",
    "report", "reports", "design", "designs", "shift", "shifts", "change", "changes",
    "increase", "increases", "decrease", "decreases", "split", "splits", "measure", "measures",
    "support", "supports", "form", "forms", "order", "orders", "state", "states",
    "level", "levels", "point", "points", "force", "forces", "stress", "stresses",
    "strain", "strains", "charge", "charges", "field", "fields", "phase", "phases",
    "rate", "rates", "range", "ranges", "limit", "limits", "focus", "focuses",
    "note", "notes", "cause", "causes", "effect", "effects", "impact", "impacts",
    "influence", "influences", "value", "values", "number", "numbers", "count", "counts",
    "set", "sets", "group", "groups", "list", "lists", "plot", "plots", "map", "maps",
    "profile", "profiles", "match", "matches", "test", "tests", "run", "runs",
    "step", "steps", "stage", "stages", "case", "cases", "process", "processes",
    "function", "functions", "structure", "structures", "feature", "features",
    "factor", "factors", "surface", "surfaces", "edge", "edges", "bound", "bounds",
    "gap", "gaps", "peak", "peaks", "dip", "dips", "mode", "modes", "band", "bands",
    "curve", "curves", "line", "lines", "path", "paths", "site", "sites", "bond", "bonds",
    "angle", "angles", "scale", "scales", "trend", "trends", "drop", "drops",
    "rise", "rises", "fall", "falls", "decay", "decays", "flow", "flows", "drift", "drifts",
    "spin", "spins", "couple", "couples", "pair", "pairs", "link", "links", "play", "plays",
    "use", "uses", "need", "needs", "lack", "lacks", "offer", "offers", "help", "helps",
    "show", "shows", "display", "displays", "exhibit", "exhibits", "yield", "yields",
    "control", "controls", "contrast", "contrasts", "balance", "balances", "estimate", "estimates",
    "approach", "approaches", "present", "presents", "lead", "leads", "hold", "holds",
    "record", "records", "check", "checks", "benchmark", "benchmarks", "review", "reviews",
    "fit", "fits", "transfer", "transfers", "transport", "transports", "switch", "switches",
    "wave", "waves", "signal", "signals", "trace", "traces", "track", "tracks",
    "project", "projects", "object", "objects", "subject", "subjects", "target", "targets"
  ]);

  // Finite verb agreement table: base (plural / 1st / 2nd) <-> sg3 (3rd singular)
  const VERB_PAIRS_LIST = [
    ["show", "shows"], ["demonstrate", "demonstrates"], ["indicate", "indicates"],
    ["reveal", "reveals"], ["confirm", "confirms"], ["suggest", "suggests"],
    ["prove", "proves"], ["exhibit", "exhibits"], ["display", "displays"],
    ["increase", "increases"], ["decrease", "decreases"], ["remain", "remains"],
    ["depend", "depends"], ["vary", "varies"], ["occur", "occurs"], ["arise", "arises"],
    ["originate", "originates"], ["result", "results"], ["lead", "leads"],
    ["provide", "provides"], ["yield", "yields"], ["contain", "contains"],
    ["consist", "consists"], ["comprise", "comprises"], ["correspond", "corresponds"],
    ["agree", "agrees"], ["differ", "differs"], ["support", "supports"],
    ["require", "requires"], ["allow", "allows"], ["enable", "enables"],
    ["affect", "affects"], ["influence", "influences"], ["determine", "determines"],
    ["govern", "governs"], ["contribute", "contributes"], ["play", "plays"],
    ["make", "makes"], ["take", "takes"], ["give", "gives"], ["become", "becomes"],
    ["appear", "appears"], ["seem", "seems"], ["represent", "represents"],
    ["describe", "describes"], ["explain", "explains"], ["predict", "predicts"],
    ["verify", "verifies"], ["validate", "validates"], ["produce", "produces"],
    ["generate", "generates"], ["induce", "induces"], ["enhance", "enhances"],
    ["reduce", "reduces"], ["suppress", "suppresses"], ["improve", "improves"],
    ["change", "changes"], ["shift", "shifts"], ["split", "splits"], ["break", "breaks"],
    ["preserve", "preserves"], ["maintain", "maintains"], ["cause", "causes"],
    ["prevent", "prevents"], ["form", "forms"], ["create", "creates"], ["exist", "exists"],
    ["lie", "lies"], ["follow", "follows"], ["reflect", "reflects"], ["imply", "implies"],
    ["compare", "compares"], ["include", "includes"], ["involve", "involves"],
    ["belong", "belongs"], ["hold", "holds"], ["fail", "fails"], ["exceed", "exceeds"],
    ["reach", "reaches"], ["approach", "approaches"], ["dominate", "dominates"],
    ["stabilize", "stabilizes"], ["stabilise", "stabilises"], ["destabilize", "destabilizes"],
    ["couple", "couples"], ["interact", "interacts"], ["hybridize", "hybridizes"],
    ["hybridise", "hybridises"], ["converge", "converges"], ["diverge", "diverges"],
    ["transform", "transforms"], ["transition", "transitions"], ["behave", "behaves"],
    ["operate", "operates"], ["perform", "performs"], ["function", "functions"],
    ["work", "works"], ["serve", "serves"], ["act", "acts"], ["offer", "offers"],
    ["present", "presents"], ["report", "reports"], ["discuss", "discusses"],
    ["examine", "examines"], ["investigate", "investigates"], ["analyze", "analyzes"],
    ["analyse", "analyses"], ["explore", "explores"], ["evaluate", "evaluates"],
    ["assess", "assesses"], ["measure", "measures"], ["calculate", "calculates"],
    ["compute", "computes"], ["simulate", "simulates"], ["model", "models"],
    ["solve", "solves"], ["propose", "proposes"], ["introduce", "introduces"],
    ["develop", "develops"], ["establish", "establishes"], ["identify", "identifies"],
    ["observe", "observes"], ["detect", "detects"], ["find", "finds"],
    ["discover", "discovers"], ["obtain", "obtains"], ["achieve", "achieves"],
    ["attain", "attains"], ["undergo", "undergoes"], ["experience", "experiences"],
    ["possess", "possesses"], ["lack", "lacks"], ["need", "needs"], ["use", "uses"],
    ["employ", "employs"], ["utilize", "utilizes"], ["utilise", "utilises"],
    ["apply", "applies"], ["adopt", "adopts"], ["combine", "combines"],
    ["integrate", "integrates"], ["separate", "separates"], ["extend", "extends"],
    ["expand", "expands"], ["grow", "grows"], ["drop", "drops"], ["fall", "falls"],
    ["rise", "rises"], ["decline", "declines"], ["decay", "decays"], ["vanish", "vanishes"],
    ["persist", "persists"], ["emerge", "emerges"], ["disappear", "disappears"],
    ["go", "goes"], ["come", "comes"], ["know", "knows"], ["think", "thinks"],
    ["want", "wants"], ["keep", "keeps"], ["run", "runs"], ["mean", "means"],
    ["believe", "believes"], ["continue", "continues"], ["start", "starts"],
    ["begin", "begins"], ["stop", "stops"], ["help", "helps"], ["tell", "tells"],
    ["clarify", "clarifies"], ["highlight", "highlights"], ["emphasize", "emphasizes"],
    ["emphasise", "emphasises"], ["illustrate", "illustrates"], ["summarize", "summarizes"],
    ["summarise", "summarises"], ["capture", "captures"], ["reproduce", "reproduces"],
    ["match", "matches"], ["align", "aligns"], ["overlap", "overlaps"],
    ["correlate", "correlates"], ["scale", "scales"], ["saturate", "saturates"],
    ["oscillate", "oscillates"], ["fluctuate", "fluctuates"], ["propagate", "propagates"],
    ["scatter", "scatters"], ["diffuse", "diffuses"], ["migrate", "migrates"],
    ["absorb", "absorbs"], ["emit", "emits"], ["relax", "relaxes"], ["polarize", "polarizes"],
    ["polarise", "polarises"], ["magnetize", "magnetizes"], ["magnetise", "magnetises"],
    ["modulate", "modulates"], ["tune", "tunes"], ["switch", "switches"], ["reverse", "reverses"],
    ["enhance", "enhances"], ["weaken", "weakens"], ["strengthen", "strengthens"],
    ["promote", "promotes"], ["inhibit", "inhibits"], ["facilitate", "facilitates"],
    ["hinder", "hinders"], ["accompany", "accompanies"], ["underlie", "underlies"]
  ];

  const BASE_TO_SG3 = new Map([
    ["are", "is"], ["were", "was"], ["have", "has"], ["do", "does"]
  ]);
  const SG3_TO_BASE = new Map([
    ["is", "are"], ["was", "were"], ["has", "have"], ["does", "do"]
  ]);
  VERB_PAIRS_LIST.forEach(([base, sg3]) => {
    BASE_TO_SG3.set(base, sg3);
    SG3_TO_BASE.set(sg3, base);
  });

  // Irregular simple past -> [base, pastParticiple] for modal/auxiliary/perfect validation
  const IRREGULAR_PAST = {
    wrote: ["write", "written"],
    broke: ["break", "broken"],
    chose: ["choose", "chosen"],
    took: ["take", "taken"],
    gave: ["give", "given"],
    fell: ["fall", "fallen"],
    rose: ["rise", "risen"],
    grew: ["grow", "grown"],
    ran: ["run", "run"],
    began: ["begin", "begun"],
    went: ["go", "gone"],
    saw: ["see", "seen"],
    did: ["do", "done"],
    drove: ["drive", "driven"],
    spoke: ["speak", "spoken"],
    drew: ["draw", "drawn"],
    flew: ["fly", "flown"],
    threw: ["throw", "thrown"],
    wore: ["wear", "worn"],
    stole: ["steal", "stolen"],
    froze: ["freeze", "frozen"],
    knew: ["know", "known"],
    shook: ["shake", "shaken"],
    forgave: ["forgive", "forgiven"],
    forgot: ["forget", "forgotten"],
    hid: ["hide", "hidden"],
    bit: ["bite", "bitten"],
    blew: ["blow", "blown"],
    woke: ["wake", "woken"],
    sang: ["sing", "sung"],
    sank: ["sink", "sunk"],
    drank: ["drink", "drunk"],
    swam: ["swim", "swum"],
    rode: ["ride", "ridden"],
    strove: ["strive", "striven"],
    arose: ["arise", "arisen"]
  };

  // Unambiguous non-noun transitive verbs for detecting "has/was/is/were + base verb" errors
  const STRICT_BASE_ONLY_VERBS = {
    calculate: "calculated", investigate: "investigated", demonstrate: "demonstrated",
    indicate: "indicated", reveal: "revealed", confirm: "confirmed", perform: "performed",
    observe: "observed", obtain: "obtained", achieve: "achieved", determine: "determined",
    evaluate: "evaluated", analyze: "analyzed", analyse: "analysed", simulate: "simulated",
    compute: "computed", predict: "predicted", verify: "verified", validate: "validated",
    synthesize: "synthesized", synthesise: "synthesised", characterize: "characterized",
    characterise: "characterised", optimize: "optimized", optimise: "optimised",
    propose: "proposed", introduce: "introduced", develop: "developed", establish: "established",
    identify: "identified", detect: "detected", discover: "discovered", examine: "examined",
    explore: "explored", discuss: "discussed", explain: "explained", describe: "described",
    generate: "generated", induce: "induced", enhance: "enhanced", reduce: "reduced",
    suppress: "suppressed", improve: "improved", modulate: "modulated", preserve: "preserved",
    maintain: "maintained", employ: "employed", utilize: "utilized", utilise: "utilised",
    apply: "applied", adopt: "adopted", combine: "combined", integrate: "integrated",
    consider: "considered", assume: "assumed", conclude: "concluded", summarize: "summarized",
    summarise: "summarised", illustrate: "illustrated", clarify: "clarified", emphasize: "emphasized",
    emphasise: "emphasised", quantify: "quantified", extract: "extracted", derive: "derived",
    construct: "constructed", fabricate: "fabricated", prepare: "prepared", relax: "relaxed",
    converge: "converged", compare: "compared", include: "included", involve: "involved",
    provide: "provided", require: "required", allow: "allowed", enable: "enabled",
    receive: "received", achieve: "achieved", create: "created", produce: "produced",
    complete: "completed", finish: "finished", submit: "submitted", publish: "published"
  };

  // Words preceding "to" where "to" is a PREPOSITION (NOT an infinitive marker!)
  const PREP_TO_TRIGGERS = new Set([
    "due", "prior", "subsequent", "compared", "similar", "related", "according", "addition",
    "attributed", "attribute", "attributes", "attributable", "lead", "leads", "led", "leading",
    "contribute", "contributes", "contributed", "contributing", "correspond", "corresponds",
    "corresponded", "corresponding", "refer", "refers", "referred", "referring", "subject",
    "subjected", "sensitive", "close", "closer", "closest", "equal", "equivalent", "analogous",
    "proportional", "inversely", "up", "down", "from", "dedicated", "devoted", "committed",
    "exposed", "limited", "restricted", "confined", "coupled", "bonded", "attached", "applied",
    "added", "fitted", "normalized", "normalised", "aligned", "parallel", "perpendicular",
    "orthogonal", "contrary", "opposed", "adjacent", "next", "relative", "thanks", "owing",
    "respect", "regard", "forward", "accustomed", "used", "prone", "vulnerable", "susceptible",
    "identical", "superior", "inferior", "essential", "crucial", "key", "central", "relevant",
    "applicable", "accessible", "available", "linked", "connected", "tied", "bound", "pinned",
    "back", "return", "returned", "returns", "transition", "transitions", "shift", "shifts",
    "path", "paths", "approach", "approaches", "introduction", "guide", "response", "reaction",
    "resistance", "affinity", "proximity", "access", "exposure", "sensitivity", "attention"
  ]);

  // Helper: preserve original casing
  function matchCase(orig, replacement) {
    if (!orig || !replacement) return replacement;
    if (orig === orig.toUpperCase() && orig !== orig.toLowerCase() && orig.length > 1) {
      return replacement.toUpperCase();
    }
    if (orig[0] === orig[0].toUpperCase() && orig[0] !== orig[0].toLowerCase()) {
      return replacement[0].toUpperCase() + replacement.slice(1);
    }
    return replacement;
  }

  // --------------------------------------------------------------------------
  // 2. Smart Abbreviation-Aware Sentence Segmentation
  // --------------------------------------------------------------------------
  function splitSentences(text, shieldSpans = []) {
    const src = String(text || "");
    if (!src.trim()) return [];
    const isShieldedPos = (idx) => {
      for (let i = 0; i < shieldSpans.length; i++) {
        if (idx >= shieldSpans[i].start && idx < shieldSpans[i].end) return true;
        if (shieldSpans[i].start > idx) break;
      }
      return false;
    };

    const sents = [];
    let start = 0;
    const n = src.length;

    for (let i = 0; i < n; i++) {
      const ch = src[i];
      if (ch === "\n") {
        const seg = src.slice(start, i);
        if (seg.trim()) {
          const lead = seg.length - seg.trimStart().length;
          sents.push({ start: start + lead, end: start + seg.trimEnd().length, text: seg.trim() });
        }
        start = i + 1;
        continue;
      }
      if (ch !== "." && ch !== "!" && ch !== "?") continue;
      if (isShieldedPos(i)) continue;

      // Consume trailing ellipsis / multiple marks / closing quotes/parens
      let endIdx = i + 1;
      if (ch === "." && src[i + 1] === "." && src[i + 2] === ".") {
        i += 2;
        continue;
      }
      // Decimal number: 3.14
      if (ch === "." && i > 0 && /\d/.test(src[i - 1]) && i + 1 < n && /\d/.test(src[i + 1])) {
        continue;
      }
      // Must be followed by whitespace, closing quote/paren + whitespace, or end of text
      let after = endIdx;
      while (after < n && /['"”’)\]]/.test(src[after])) after++;
      if (after < n && !/\s/.test(src[after])) continue;

      // Check abbreviation right before '.'
      if (ch === ".") {
        const before = src.slice(Math.max(start, i - 14), i);
        const abbrM = before.match(/([A-Za-z](?:\.[A-Za-z])*|[A-Za-z]{1,8})$/);
        if (abbrM) {
          const tok = abbrM[1].toLowerCase();
          // Single-letter middle initial like "J. K. Smith" or known abbreviation
          if (ABBREVIATIONS.has(tok) || (tok.length === 1 && /^[A-Z]$/.test(abbrM[1]))) {
            // Only treat as abbreviation if next non-space token is digit, lowercase, or proper name after title/initial
            const nextSlice = src.slice(after).trimStart();
            if (tok === "fig" || tok === "eq" || tok === "ref" || tok === "sec" || tok === "ch" ||
                tok === "vol" || tok === "no" || tok === "dr" || tok === "prof" || tok === "mr" ||
                tok === "mrs" || tok === "ms" || tok === "e.g" || tok === "i.e" || tok === "vs" ||
                tok === "approx" || tok === "ca" || tok === "cf" || tok.length === 1) {
              continue;
            }
            // "et al." or "etc." followed by lowercase/comma/paren continues the sentence
            if (nextSlice && /^[a-z,(;]/.test(nextSlice)) continue;
          }
        }
      }

      const rawSeg = src.slice(start, after);
      if (rawSeg.trim()) {
        const lead = rawSeg.length - rawSeg.trimStart().length;
        sents.push({ start: start + lead, end: start + rawSeg.trimEnd().length, text: rawSeg.trim() });
      }
      start = after;
      i = after - 1;
    }

    if (start < n) {
      const rawSeg = src.slice(start);
      if (rawSeg.trim()) {
        const lead = rawSeg.length - rawSeg.trimStart().length;
        sents.push({ start: start + lead, end: start + rawSeg.trimEnd().length, text: rawSeg.trim() });
      }
    }
    return sents;
  }

  // --------------------------------------------------------------------------
  // 3. Sentence Tokenizer (Preserving Exact Character Offsets & Shielded Spans)
  // --------------------------------------------------------------------------
  function tokenizeSentence(origText, sentStart, sentEnd, shieldSpans = []) {
    const tokens = [];
    const relevantSpans = shieldSpans.filter(sp => sp.start >= sentStart && sp.end <= sentEnd);
    let spIdx = 0;
    let pos = sentStart;

    while (pos < sentEnd) {
      // Emit shielded token if we reached one
      if (spIdx < relevantSpans.length && pos >= relevantSpans[spIdx].start) {
        const sp = relevantSpans[spIdx++];
        tokens.push({
          type: sp.kind === "citation" ? "shield_cit" : "shield_np",
          kind: sp.kind,
          text: origText.slice(sp.start, sp.end),
          low: "",
          start: sp.start,
          end: sp.end
        });
        pos = Math.max(pos, sp.end);
        continue;
      }

      const nextBarrier = spIdx < relevantSpans.length ? relevantSpans[spIdx].start : sentEnd;
      const chunk = origText.slice(pos, nextBarrier);
      const tokRe = /[A-Za-z]+(?:['’-][A-Za-z]+)*|\d+(?:[.,]\d+)?|[,;:()[\]—–!?."“”]/g;
      let m;
      while ((m = tokRe.exec(chunk)) !== null) {
        const raw = m[0];
        const absS = pos + m.index;
        const absE = absS + raw.length;
        if (/^[A-Za-z]/.test(raw)) {
          tokens.push({ type: "word", text: raw, low: raw.toLowerCase().replace(/’/g, "'"), start: absS, end: absE });
        } else if (/^\d/.test(raw)) {
          tokens.push({ type: "num", text: raw, low: raw, start: absS, end: absE });
        } else {
          tokens.push({ type: "punct", text: raw, low: raw, start: absS, end: absE });
        }
      }
      pos = nextBarrier;
    }
    return tokens;
  }

  // Classify a word token's grammatical number if it functions as a noun head
  function classifyNounNumber(tok) {
    if (!tok) return null;
    if (tok.type === "shield_np") return "sg";
    if (tok.type !== "word") return null;
    const w = tok.low;
    if (AMBIGUOUS_NUMBER_NOUNS.has(w)) return w === "data" ? "data" : "ambig";
    if (STRICT_PLURAL_NOUNS.has(w)) return "pl";
    if (STRICT_SINGULAR_NOUNS.has(w)) return "sg";
    // Pronouns
    if (w === "they" || w === "we" || w === "you") return "pl";
    if (w === "he" || w === "she" || w === "it") return "sg";
    if (w === "i") return "1sg";
    // Morphological heuristic for regular plural nouns (avoid verbs/adjectives/singular -s words)
    if (w.length >= 5 && /s$/.test(w) && !/(?:ss|us|is|ics|ous|ness|less|sis|tus|pus)$/.test(w)) {
      if (!SG3_TO_BASE.has(w) && !ADVERBS_PREVERB.has(w) && !PREPOSITIONS.has(w)) {
        return "pl_morph";
      }
    }
    return null;
  }

  // Determine whether a token can act as a finite present/past-be/have/do verb
  function classifyFiniteVerb(tok) {
    if (!tok || tok.type !== "word") return null;
    const w = tok.low;
    if (w === "is" || w === "was" || w === "has" || w === "does") {
      return { num: "sg", strict: true, base: SG3_TO_BASE.get(w), sg3: w, isBeHaveDo: true };
    }
    if (w === "are" || w === "were" || w === "have" || w === "do") {
      return { num: "pl", strict: true, base: w, sg3: BASE_TO_SG3.get(w), isBeHaveDo: true };
    }
    if (SG3_TO_BASE.has(w)) {
      return { num: "sg", strict: !NOUN_VERB_AMBIGUOUS.has(w), base: SG3_TO_BASE.get(w), sg3: w, isBeHaveDo: false };
    }
    if (BASE_TO_SG3.has(w)) {
      return { num: "pl", strict: !NOUN_VERB_AMBIGUOUS.has(w), base: w, sg3: BASE_TO_SG3.get(w), isBeHaveDo: false };
    }
    return null;
  }

  // --------------------------------------------------------------------------
  // 4. Syntax-Aware Clause Subject–Verb Agreement Engine
  //    Handles PPs, participial modifiers, parentheticals, compound subjects,
  //    quantifiers ("one of", "a/the number of"), existentials ("there is/are"),
  //    inversions ("Does this paper show?"), and subjunctives ("if it were").
  // --------------------------------------------------------------------------
  function splitIntoClauses(tokens) {
    // First collapse comma-enclosed non-restrictive relative/additive modifiers
    // (e.g., ", which focuses on MoS2," or ", along with its properties,") so the
    // outer main clause's subject-verb link stays 100% intact!
    const cleanedToks = stripParentheticalModifiers(tokens);
    const clauses = [];
    let cur = [];
    let parenDepth = 0;

    for (let i = 0; i < cleanedToks.length; i++) {
      const t = cleanedToks[i];
      // Transparently skip citations & parenthetical (...) blocks from clause syntax
      if (t.type === "shield_cit") continue;
      if (t.type === "punct" && (t.text === "(" || t.text === "[")) { parenDepth++; continue; }
      if (t.type === "punct" && (t.text === ")" || t.text === "]")) { parenDepth = Math.max(0, parenDepth - 1); continue; }
      if (parenDepth > 0) continue;

      // Hard clause boundaries: ; : — and subordinating conjunctions
      if (t.type === "punct" && (t.text === ";" || t.text === ":" || t.text === "—")) {
        if (cur.length) clauses.push({ tokens: cur, introducer: t.low, prevWord: i > 0 ? cleanedToks[i - 1].low : "" });
        cur = [];
        continue;
      }

      if (t.type === "word" && CLAUSE_SUBORDINATORS.has(t.low)) {
        // Don't split on determiner "that" before a noun (e.g., "that paper", "that model", "of that study")
        const prev = i > 0 ? cleanedToks[i - 1] : null;
        const next = i + 1 < cleanedToks.length ? cleanedToks[i + 1] : null;
        const isDemThat = t.low === "that" && (
          !prev || prev.type === "punct" || PREPOSITIONS.has(prev.low) ||
          (next && (STRICT_SINGULAR_NOUNS.has(next.low) || STRICT_PLURAL_NOUNS.has(next.low) || next.low === "is" || next.low === "was" || next.low === "can" || next.low === "may" || next.low === "will"))
        );
        // Only treat "that" as subordinator when preceded by verb/noun/adj/comma and NOT acting as demonstrative subject!
        if (t.low === "that" && isDemThat && (!prev || prev.type === "punct" || PREPOSITIONS.has(prev.low))) {
          cur.push(t);
          continue;
        }
        // Keep relative pronoun "which/who" attached only as boundary marker; start new clause
        if (cur.length) clauses.push({ tokens: cur, introducer: "", prevWord: "" });
        cur = [];
        // Note the subordinator + preceding trigger word (for mandative subjunctive "suggest that X remain")
        const prevWord = prev && prev.type === "word" ? prev.low : "";
        clauses.push({ tokens: [], _pendingIntro: t.low, _prevTrigger: prevWord });
        continue;
      }

      // Comma + coordinating conjunction (", and", ", but", ", yet", ", so") when next clause has its own verb
      if (t.type === "punct" && t.text === "," && i + 1 < cleanedToks.length &&
          cleanedToks[i + 1].type === "word" && (cleanedToks[i + 1].low === "and" || cleanedToks[i + 1].low === "but" || cleanedToks[i + 1].low === "yet" || cleanedToks[i + 1].low === "so")) {
        if (cur.length) clauses.push({ tokens: cur, introducer: "", prevWord: "" });
        cur = [];
        i++; // consume conjunction
        continue;
      }

      cur.push(t);
    }

    if (cur.length) clauses.push({ tokens: cur, introducer: "", prevWord: "" });

    // Merge _pendingIntro metadata onto the following non-empty clause
    const cleanClauses = [];
    let pendingIntro = "", pendingTrigger = "";
    for (const c of clauses) {
      if (c._pendingIntro) {
        pendingIntro = c._pendingIntro;
        pendingTrigger = c._prevTrigger || "";
        continue;
      }
      if (c.tokens.length) {
        cleanClauses.push({ tokens: c.tokens, introducer: pendingIntro, prevTrigger: pendingTrigger });
        pendingIntro = "";
        pendingTrigger = "";
      }
    }
    return cleanClauses;
  }

  // Strip comma-enclosed non-restrictive / additive parentheticals inside a clause:
  // e.g., "The crystal structure, along with its electronic properties, was investigated."
  function stripParentheticalModifiers(tokens) {
    const out = [];
    let i = 0;
    while (i < tokens.length) {
      const t = tokens[i];
      if (t.type === "punct" && t.text === ",") {
        const n1 = tokens[i + 1]?.low || "";
        const n2 = tokens[i + 2]?.low || "";
        const isAdditiveOrPart =
          n1 === "along" || n1 === "together" || n1 === "including" || n1 === "excluding" ||
          n1 === "especially" || n1 === "particularly" || n1 === "namely" || n1 === "like" ||
          n1 === "unlike" || n1 === "besides" || n1 === "not" ||
          n1 === "which" || n1 === "who" || n1 === "whose" || n1 === "where" ||
          (n1 === "as" && n2 === "well") || (n1 === "in" && n2 === "addition") ||
          (n1 === "such" && n2 === "as") || (n1 === "rather" && n2 === "than") ||
          (n1 === "accompanied" && n2 === "by") || (n1 === "coupled" && n2 === "with") ||
          POST_NOMINAL_PAST_PARTICIPLES.has(n1) ||
          (tokens[i + 1]?.type === "word" && /ing$/.test(n1) && n1.length >= 5);
        if (isAdditiveOrPart) {
          // Find matching closing comma before a finite verb
          let closeIdx = -1;
          for (let j = i + 2; j < Math.min(tokens.length, i + 18); j++) {
            if (tokens[j].type === "punct" && tokens[j].text === ",") { closeIdx = j; break; }
          }
          if (closeIdx !== -1) {
            i = closeIdx + 1;
            continue;
          }
        }
      }
      out.push(t);
      i++;
    }
    return out;
  }

  function analyzeClauseSVA(clause, emit) {
    const rawTokens = stripParentheticalModifiers(clause.tokens);
    if (rawTokens.length < 2) return;

    // 1. Skip leading introductory adverbial / prepositional phrases before comma:
    //    "In this study, the results show..." / "However, this paper demonstrates..."
    let idx = 0;
    const firstComma = rawTokens.findIndex(t => t.type === "punct" && t.text === ",");
    if (firstComma > 0 && firstComma <= 9) {
      const leadFirst = rawTokens[0].low;
      const isIntroPhrase =
        PREPOSITIONS.has(leadFirst) || ADVERBS_PREVERB.has(leadFirst) ||
        leadFirst === "here" || leadFirst === "recently" || leadFirst === "historically" ||
        leadFirst === "interestingly" || leadFirst === "notably" || leadFirst === "specifically" ||
        leadFirst === "conversely" || leadFirst === "similarly" || leadFirst === "meanwhile" ||
        leadFirst === "overall" || leadFirst === "finally" || leadFirst === "first" ||
        leadFirst === "second" || leadFirst === "third" || leadFirst === "next" ||
        leadFirst === "importantly" || leadFirst === "remarkably" || leadFirst === "surprisingly" ||
        leadFirst === "given" || leadFirst === "compared" || leadFirst === "based" ||
        (rawTokens[0].type === "word" && /ing$/.test(leadFirst) && leadFirst.length >= 5);
      // Make sure there's no finite verb already in the intro phrase
      const hasVerbInLead = rawTokens.slice(0, firstComma).some(t => {
        const fv = classifyFiniteVerb(t);
        return fv && fv.isBeHaveDo;
      });
      if (isIntroPhrase && !hasVerbInLead) {
        idx = firstComma + 1;
      }
    }

    const toks = rawTokens.slice(idx);
    if (toks.length < 2) return;

    // 2. Skip inverted auxiliary questions / inversions & subject-relative clauses ("which focuses...", "that shows...")
    const firstLow = toks[0].low;
    if (MODALS.has(firstLow) || firstLow === "do" || firstLow === "does" || firstLow === "did" ||
        firstLow === "is" || firstLow === "are" || firstLow === "was" || firstLow === "were" ||
        firstLow === "has" || firstLow === "have" || firstLow === "had" ||
        firstLow === "let" || firstLow === "please") {
      return;
    }
    if ((clause.introducer === "which" || clause.introducer === "who" || clause.introducer === "that") &&
        classifyFiniteVerb(toks[0])) {
      return;
    }

    // 3. Existential "there is / there are / there was / there were"
    if (firstLow === "there" && toks.length >= 3) {
      const vTok = toks[1];
      const vLow = vTok.low;
      if (vLow === "is" || vLow === "was" || vLow === "are" || vLow === "were") {
        // Inspect the post-verbal NP head (toks[2..]) up to first preposition/clause boundary
        let j = 2;
        if (toks[j] && ADVERBS_PREVERB.has(toks[j].low)) j++;
        if (j < toks.length) {
          const dLow = toks[j].low;
          if ((vLow === "is" || vLow === "was") && (
              dLow === "many" || dLow === "several" || dLow === "numerous" ||
              dLow === "multiple" || dLow === "few" || dLow === "various" || dLow === "both" ||
              dLow === "two" || dLow === "three" || dLow === "four" || dLow === "five"
          )) {
            const fixed = matchCase(vTok.text, vLow === "is" ? "are" : "were");
            emit(toks[0].start, vTok.end, `${toks[0].text} ${vTok.text}`, `${toks[0].text} ${fixed}`,
              "correctness", "sva_existential", "Subject–verb agreement",
              `Use '${toks[0].text} ${fixed}' before the plural quantifier '${toks[j].text}'.`,
              true
            );
          } else if ((vLow === "are" || vLow === "were") && (dLow === "a" || dLow === "an") &&
                     !(toks[j + 1] && (toks[j + 1].low === "number" || toks[j + 1].low === "few" || toks[j + 1].low === "lot" || toks[j + 1].low === "variety" || toks[j + 1].low === "couple" || toks[j + 1].low === "range" || toks[j + 1].low === "series" || toks[j + 1].low === "dozen" || toks[j + 1].low === "handful" || toks[j + 1].low === "pair" || toks[j + 1].low === "group" || toks[j + 1].low === "large" || toks[j + 1].low === "great"))) {
            const fixed = matchCase(vTok.text, vLow === "are" ? "is" : "was");
            emit(toks[0].start, vTok.end, `${toks[0].text} ${vTok.text}`, `${toks[0].text} ${fixed}`,
              "correctness", "sva_existential", "Subject–verb agreement",
              `Use '${toks[0].text} ${fixed}' before a singular noun phrase.`,
              true
            );
          }
        }
      }
      return;
    }

    // 4. Parse Subject NP Head & Skip Intervening PPs / Participial Modifiers to find Main Finite Verb!
    //    State machine:
    //      mode = "head"     : reading the main subject NP (and any coordinated 'and' NP at depth 0)
    //      mode = "modifier" : inside a PP ("of this paper") or Participial phrase ("supporting the findings")
    let mode = "head";
    let headDet = null;
    let headNoun = null;
    let headNumber = null; // "sg" | "pl" | "data" | "ambig" | "1sg"
    let hasCoordinatedAnd = false;
    let hasCorrelativeOrNor = false;
    let modifierStartIdx = -1;
    let sawModalOrAux = false;
    let verbIdx = -1;
    let verbInfo = null;

    // Check special leading quantifier patterns:
    //   "a number of + PL" -> pl
    //   "the number of + PL" -> sg
    //   "one / each / either / neither of + NP" -> sg
    //   "a summary / comparison / analysis / set / list / pair / collection / combination / subset of + NP" -> sg
    const w0 = toks[0]?.low || "", w1 = toks[1]?.low || "", w2 = toks[2]?.low || "";
    if (w0 === "a" && w1 === "number" && w2 === "of") {
      headNoun = toks[1];
      headNumber = "pl";
      mode = "modifier";
      modifierStartIdx = 2;
    } else if (w0 === "the" && w1 === "number" && w2 === "of") {
      headNoun = toks[1];
      headNumber = "sg";
      mode = "modifier";
      modifierStartIdx = 2;
    } else if ((w0 === "one" || w0 === "each" || w0 === "either" || w0 === "neither") && w1 === "of") {
      headNoun = toks[0];
      headNumber = "sg";
      mode = "modifier";
      modifierStartIdx = 1;
    } else if ((w0 === "none" || w0 === "some" || w0 === "most" || w0 === "all" || w0 === "half" || w0 === "part") && w1 === "of") {
      // Modern English allows flexible agreement depending on object; don't false-flag
      return;
    }

    const startScan = mode === "modifier" ? modifierStartIdx + 1 : 0;

    for (let i = startScan; i < toks.length; i++) {
      const t = toks[i];
      const low = t.low;
      const next = i + 1 < toks.length ? toks[i + 1] : null;
      const prev = i > 0 ? toks[i - 1] : null;

      // Comma inside subject zone (not stripped earlier): stop if appositive is unclear
      if (t.type === "punct" && t.text === ",") {
        if (mode === "modifier") {
          // Closing comma of a modifier phrase might precede the main verb
          continue;
        }
        // Comma in head subject could be a list ("A, B, and C are...")
        continue;
      }

      if (t.type !== "word" && t.type !== "shield_np") continue;

      // Modal verb or active past-tense/causative finite verb encountered after subject ->
      // predicate starts here, STOP scanning so objects ("We let the model show...") are never mistaken for subjects!
      // Note: Do NOT stop on 'have'/'has' — they carry singular/plural SVA and must be checked below!
      if (t.type === "word" && headNoun && (
        MODALS.has(low) || low === "had" || low === "did" ||
        CAUSATIVE_INVARIANT_STOP.has(low) || IRREGULAR_PAST[low] ||
        (mode === "head" && (
          headNoun.low === "i" || headNoun.low === "we" || headNoun.low === "you" ||
          headNoun.low === "they" || headNoun.low === "he" || headNoun.low === "she" || headNoun.low === "it" ||
          headNoun.low === "authors" || headNoun.low === "researchers" || headNoun.low === "scientists"
        ) && (/ed$/.test(low) && low.length >= 4))
      )) {
        sawModalOrAux = true;
        break;
      }

      // Active past-tense verb taking a direct object NP ("The authors studied this paper...", "This work showed that...")
      if (mode === "head" && t.type === "word" && headNoun && /ed$/.test(low) && low.length >= 5 &&
          next && (DETERMINERS_SG.has(next.low) || DETERMINERS_PL.has(next.low) || DETERMINERS_NEUTRAL.has(next.low))) {
        sawModalOrAux = true;
        break;
      }

      // Skip adverbs between subject/modifier and finite verb
      if (t.type === "word" && ADVERBS_PREVERB.has(low) && (headNoun || mode === "modifier")) {
        continue;
      }

      // Detect start of Prepositional Phrase modifier ("of this paper", "in the table", "for these models")
      if (t.type === "word" && PREPOSITIONS.has(low) && headNoun) {
        if (mode === "head") modifierStartIdx = i;
        mode = "modifier";
        continue;
      }

      // Detect start of Present Participial modifier ("supporting the findings...", "describing...")
      if (t.type === "word" && headNoun && /ing$/.test(low) && low.length >= 5 &&
          (!prev || prev.low !== "is" && prev.low !== "are" && prev.low !== "was" && prev.low !== "were")) {
        if (mode === "head") modifierStartIdx = i;
        mode = "modifier";
        continue;
      }

      // Detect start of Post-Nominal Past Participial modifier ("calculated in this work", "observed in Fig. 1")
      if (t.type === "word" && headNoun && POST_NOMINAL_PAST_PARTICIPLES.has(low) &&
          !(prev && (prev.low === "is" || prev.low === "are" || prev.low === "was" || prev.low === "were" || prev.low === "has" || prev.low === "have" || prev.low === "had"))) {
        if (mode === "head") modifierStartIdx = i;
        mode = "modifier";
        continue;
      }

      // Coordination at depth 0 inside Subject NP ("The model and this paper are...")
      if (mode === "head" && t.type === "word" && low === "and" && headNoun) {
        hasCoordinatedAnd = true;
        continue;
      }
      if (mode === "head" && t.type === "word" && (low === "or" || low === "nor") && headNoun) {
        hasCorrelativeOrNor = true;
        continue;
      }

      // Check if this token is the Clause's MAIN FINITE VERB!
      const fv = classifyFiniteVerb(t);
      if (fv && headNoun) {
        // Guard 1: If this word is ambiguous (noun/verb like "study", "model", "results", "findings", "work", "report", "changes", "shifts")
        // AND it's preceded by a determiner/preposition/adjective, it is a NOUN, NOT the main verb!
        const prevIsDetOrPrep = prev && (
          DETERMINERS_SG.has(prev.low) || DETERMINERS_PL.has(prev.low) ||
          DETERMINERS_NEUTRAL.has(prev.low) || PREPOSITIONS.has(prev.low)
        );
        if (!fv.isBeHaveDo && prevIsDetOrPrep) {
          // Functioning as a noun inside head NP or inside PP modifier!
          if (mode === "head") {
            const nn = classifyNounNumber(t);
            if (nn) { headNoun = t; headNumber = nn; }
          }
          continue;
        }
        // Guard 2: If this word is noun/verb ambiguous AND followed by a clear finite verb (e.g. "this study design is", "these model results show"), keep scanning!
        if (!fv.isBeHaveDo && next && next.type === "word") {
          const nextFv = classifyFiniteVerb(next);
          if (nextFv && nextFv.isBeHaveDo) {
            if (mode === "head") {
              const nn = classifyNounNumber(t);
              if (nn) { headNoun = t; headNumber = nn; }
            }
            continue;
          }
          // Also if we are in a modifier PP (e.g. "supporting the findings of this paper are"), a noun like "findings" or "paper" is NOT the main verb
          if (mode === "modifier" && !fv.isBeHaveDo && (STRICT_PLURAL_NOUNS.has(low) || STRICT_SINGULAR_NOUNS.has(low))) {
            continue;
          }
        }
        // Guard 3: Inside a PP modifier, a bare/ambiguous verb right after a preposition or determiner is a noun (e.g., "in our work", "of this study")
        if (mode === "modifier" && !fv.isBeHaveDo && !fv.strict) {
          // Only trust strict unambiguous verbs OR be/have/do when breaking out of a long modifier!
          continue;
        }

        verbIdx = i;
        verbInfo = fv;
        break;
      }

      // Otherwise, accumulate head subject NP tokens when at depth 0
      if (mode === "head") {
        if (t.type === "word" && (DETERMINERS_SG.has(low) || DETERMINERS_PL.has(low) || DETERMINERS_NEUTRAL.has(low))) {
          if (!headDet || hasCoordinatedAnd) headDet = t;
          // Pronoun-determiners "these"/"those"/"this"/"that" can stand alone as head ("These are...", "This shows...")
          if (low === "these" || low === "those") {
            headNoun = t;
            headNumber = "pl";
          } else if (low === "this" || low === "that" || low === "each" || low === "either" || low === "neither") {
            headNoun = t;
            headNumber = "sg";
          }
          continue;
        }

        const nn = classifyNounNumber(t);
        if (nn) {
          headNoun = t;
          headNumber = nn;
        } else if (t.type === "word") {
          // Could be an adjective or unknown noun before the actual head noun; keep last word only if no head yet
          if (!headNoun) headNoun = t;
        }
      }
    }

    if (sawModalOrAux || verbIdx === -1 || !verbInfo || !headNoun) return;

    // 5. Special Syntactic Guardrails BEFORE emitting any SVA error!
    // (a) Mandative subjunctive: "It is essential that this study demonstrate..." / "We recommend that the model have..."
    if (clause.introducer === "that" && SUBJUNCTIVE_TRIGGERS.has(clause.prevTrigger) && verbInfo.num === "pl") {
      return;
    }
    // (b) Counterfactual subjunctive: "If it were...", "as if he were...", "wish it were..."
    if (toks[verbIdx].low === "were" && (clause.introducer === "if" || clause.introducer === "whether" || clause.prevTrigger === "wish" || clause.prevTrigger === "wishes" || clause.prevTrigger === "wished" || clause.prevTrigger === "suppose")) {
      return;
    }
    // (c) Causative / Perception verb before subject in previous fragment (e.g., "let this paper show")
    if (CAUSATIVE_OR_PERCEPTION.has(clause.prevTrigger) && verbInfo.num === "pl") {
      return;
    }
    // (d) Correlative "or"/"nor" compound subjects use proximity agreement — skip conservative ambiguity
    if (hasCorrelativeOrNor) return;
    // (e) Pronouns "I" (1st person sg takes base/am/was/have/do — handle separately)
    if (headNumber === "1sg") {
      const vLow = toks[verbIdx].low;
      if (vLow === "is" || vLow === "are" || vLow === "has" || vLow === "does") {
        const map1 = { is: "am", are: "am", has: "have", does: "do" };
        const rep = matchCase(toks[verbIdx].text, map1[vLow]);
        emit(headNoun.start, toks[verbIdx].end, `${headNoun.text} ${toks[verbIdx].text}`, `${headNoun.text} ${rep}`,
          "correctness", "sva_pronoun", "Subject–verb agreement",
          `First-person singular 'I' requires '${rep}', not '${toks[verbIdx].text}'.`,
          true
        );
      }
      return;
    }

    // Determine effective subject number!
    let effectiveNum = headNumber;
    if (hasCoordinatedAnd) {
      effectiveNum = "pl";
    } else if (headNumber === "data") {
      // Scientific English nuance:
      //   - "these/those data" -> STRICTLY PLURAL
      //   - "this/that data"   -> singular determiner (caught in determiner-noun check if paired with "are")
      //   - "the data ..." / bare "data ..." -> plural 'are' is 100% VALID; singular 'is' is accepted in general prose (don't false-flag!)
      if (headDet && (headDet.low === "these" || headDet.low === "those")) effectiveNum = "pl";
      else if (headDet && (headDet.low === "this" || headDet.low === "that")) effectiveNum = "sg";
      else effectiveNum = "ambig";
    } else if (headNumber === "pl_morph") {
      // Only trust morphological plural when corroborated by plural determiner or unambiguous verb
      if (headDet && DETERMINERS_SG.has(headDet.low)) effectiveNum = "ambig";
      else effectiveNum = "pl";
    } else if (headNumber === "sg" && headDet && DETERMINERS_PL.has(headDet.low)) {
      // E.g. "these study ..." — determiner/noun conflict handled by determiner checker, don't double-flag
      return;
    }

    if (effectiveNum !== "sg" && effectiveNum !== "pl") return;

    // Avoid false flag on "he/she/it do not" vs genuine "it do" — wait: "it do not" IS wrong ("it does not")!
    // What about "what we do is..." or "all they have is..." -> clause introducer "what"/"all" -> skip!
    if (toks[0].low === "what" || toks[0].low === "whatever" || toks[0].low === "all" || toks[0].low === "how" || toks[0].low === "why") {
      return;
    }
    // Gerund subject ("Analyzing the results shows...", "Using these methods is...") -> always SINGULAR!
    if (toks[0].type === "word" && /ing$/.test(toks[0].low) && toks[0].low.length >= 5) {
      effectiveNum = "sg";
      headNoun = toks[0];
    }

    // 6. Compare Effective Subject Number vs Main Finite Verb Number!
    const vTok = toks[verbIdx];
    const isAdjacent = (verbIdx === toks.indexOf(headNoun) + 1) && !hasCoordinatedAnd;

    if (effectiveNum === "pl" && verbInfo.num === "sg") {
      const fixedVerb = matchCase(vTok.text, verbInfo.base);
      const subjLabel = hasCoordinatedAnd ? "compound subject" : `plural subject '${headNoun.text}'`;
      if (isAdjacent) {
        emit(headNoun.start, vTok.end, `${headNoun.text} ${vTok.text}`, `${headNoun.text} ${fixedVerb}`,
          "correctness", "sva_agreement", "Subject–verb agreement",
          `The ${subjLabel} requires the plural verb '${fixedVerb}' instead of '${vTok.text}'.`,
          true
        );
      } else {
        emit(vTok.start, vTok.end, vTok.text, fixedVerb,
          "correctness", "sva_agreement_long", "Subject–verb agreement",
          `The ${subjLabel} requires the plural verb '${fixedVerb}' instead of '${vTok.text}' (intervening modifiers do not change subject number).`,
          true
        );
      }
    } else if (effectiveNum === "sg" && verbInfo.num === "pl") {
      // Extra guard: if headNoun is a non-strict unknown noun (not in STRICT_SINGULAR_NOUNS & not pronoun/shield), skip to guarantee 0% false positives!
      const isTrustedSg = STRICT_SINGULAR_NOUNS.has(headNoun.low) ||
        headNoun.low === "he" || headNoun.low === "she" || headNoun.low === "it" ||
        headNoun.low === "this" || headNoun.low === "that" || headNoun.low === "one" ||
        headNoun.low === "each" || headNoun.low === "either" || headNoun.low === "neither" ||
        (headNoun.type === "word" && /ing$/.test(headNoun.low)) ||
        headNoun.type === "shield_np";
      if (!isTrustedSg) return;

      // Extra guard for "this/that" + noun: highlight "this paper are" -> "this paper is" when adjacent!
      const fixedVerb = matchCase(vTok.text, verbInfo.sg3);
      const phraseStart = (isAdjacent && headDet && toks.indexOf(headDet) === toks.indexOf(headNoun) - 1)
        ? headDet.start : headNoun.start;
      const subjPhrase = (isAdjacent && headDet && toks.indexOf(headDet) === toks.indexOf(headNoun) - 1)
        ? `${headDet.text} ${headNoun.text}` : headNoun.text;

      if (isAdjacent) {
        emit(phraseStart, vTok.end, `${subjPhrase} ${vTok.text}`, `${subjPhrase} ${fixedVerb}`,
          "correctness", "sva_agreement", "Subject–verb agreement",
          `Singular subject '${subjPhrase}' requires the singular verb '${fixedVerb}' instead of '${vTok.text}'.`,
          true
        );
      } else {
        emit(vTok.start, vTok.end, vTok.text, fixedVerb,
          "correctness", "sva_agreement_long", "Subject–verb agreement",
          `Singular subject '${subjPhrase}' requires the singular verb '${fixedVerb}' instead of '${vTok.text}' (intervening modifiers do not change subject number).`,
          true
        );
      }
    }
  }

  // --------------------------------------------------------------------------
  // 5. Verb Form, Auxiliary, Modal & Infinitive Rules
  // --------------------------------------------------------------------------
  function checkVerbForms(tokens, origText, emit) {
    for (let i = 0; i < tokens.length - 1; i++) {
      const t = tokens[i];
      if (t.type !== "word") continue;
      const w = t.low;

      // 5A. Modal + (optional 1 adverb) + wrong finite/past form:
      //     "can shows" -> "can show", "will leads" -> "will lead", "can observed" -> "can be observed"
      if (MODALS.has(w) || w === "does" || w === "did" || w === "do") {
        let j = i + 1;
        if (j < tokens.length && tokens[j].type === "word" && ADVERBS_PREVERB.has(tokens[j].low)) j++;
        if (j >= tokens.length || tokens[j].type !== "word") continue;
        const vTok = tokens[j];
        const vLow = vTok.low;
        const nextAfter = j + 1 < tokens.length ? tokens[j + 1] : null;

        // "could/should/would/might/must of" -> "... have"
        if (MODALS.has(w) && j === i + 1 && vLow === "of") {
          emit(t.start, vTok.end, origText.slice(t.start, vTok.end), `${t.text} have`,
            "correctness", "modal_of", "Use 'have' after modal verb",
            `Write '${t.text} have' instead of '${t.text} of'.`, true
          );
          continue;
        }

        // Modal / do-support + 3rd-person singular -s verb (e.g., "can shows", "does not demonstrates")
        if (SG3_TO_BASE.has(vLow) && vLow !== "is" && vLow !== "was" && vLow !== "has" && vLow !== "does" &&
            !NOUN_VERB_AMBIGUOUS.has(vLow)) {
          const base = matchCase(vTok.text, SG3_TO_BASE.get(vLow));
          emit(vTok.start, vTok.end, vTok.text, base,
            "correctness", "modal_verb_form", "Use base verb after auxiliary",
            `After '${t.text}', use the base form '${base}' instead of '${vTok.text}'.`, true
          );
          continue;
        }
        // Special check for ambiguous -s verbs only when NOT preceded by "do/does/did" noun object (e.g., "can shows" / "will results" / "may leads")
        if (MODALS.has(w) && SG3_TO_BASE.has(vLow) && vLow !== "is" && vLow !== "was" && vLow !== "has" && vLow !== "does") {
          const base = matchCase(vTok.text, SG3_TO_BASE.get(vLow));
          emit(vTok.start, vTok.end, vTok.text, base,
            "correctness", "modal_verb_form", "Use base verb after modal",
            `After modal '${t.text}', use the base verb '${base}' instead of '${vTok.text}'.`, true
          );
          continue;
        }
        // "can/will/should/may/must" + "is/are/was/were/been" -> "be"
        if (MODALS.has(w) && (vLow === "is" || vLow === "are" || vLow === "was" || vLow === "were" || vLow === "been")) {
          emit(vTok.start, vTok.end, vTok.text, matchCase(vTok.text, "be"),
            "correctness", "modal_be", "Use 'be' after modal verb",
            `After '${t.text}', use the base form 'be' instead of '${vTok.text}'.`, true
          );
          continue;
        }
        // "can/will/should/may/must" + "has" -> "have"
        if (MODALS.has(w) && vLow === "has") {
          emit(vTok.start, vTok.end, vTok.text, matchCase(vTok.text, "have"),
            "correctness", "modal_have", "Use 'have' after modal verb",
            `After '${t.text}', use the base form 'have' instead of 'has'.`, true
          );
          continue;
        }
        // "did not" + simple past ("did not showed", "did not found", "did not observed", "did not went")
        if ((w === "did" || w === "does" || w === "do") && j === i + 2 && tokens[i + 1].low === "not") {
          if (IRREGULAR_PAST[vLow]) {
            const base = matchCase(vTok.text, IRREGULAR_PAST[vLow][0]);
            emit(vTok.start, vTok.end, vTok.text, base,
              "correctness", "did_not_past", "Use base verb after 'did not'",
              `After '${t.text} not', use the base verb '${base}' instead of past tense '${vTok.text}'.`, true
            );
            continue;
          }
          const pastRegularMap = {
            showed: "show", found: "find", observed: "observe", demonstrated: "demonstrate",
            calculated: "calculate", measured: "measure", obtained: "obtain", achieved: "achieve",
            revealed: "reveal", confirmed: "confirm", indicated: "indicate", investigated: "investigate",
            performed: "perform", converged: "converge", changed: "change", increased: "increase",
            decreased: "decrease", occurred: "occur", appeared: "appear", existed: "exist",
            agreed: "agree", differed: "differ", matched: "match", worked: "work", helped: "help",
            used: "use", needed: "need", wanted: "want", included: "include", contained: "contain"
          };
          if (pastRegularMap[vLow]) {
            const base = matchCase(vTok.text, pastRegularMap[vLow]);
            emit(vTok.start, vTok.end, vTok.text, base,
              "correctness", "did_not_past", "Use base verb after auxiliary",
              `After '${t.text} not', use the base verb '${base}' instead of '${vTok.text}'.`, true
            );
            continue;
          }
        }
        // Missing "be" in modal passive: "can observed", "will investigated", "should noted", "must considered", "may induced"
        if (MODALS.has(w) && POST_NOMINAL_PAST_PARTICIPLES.has(vLow) && /ed$/.test(vLow) &&
            !(nextAfter && nextAfter.type === "word" && (STRICT_SINGULAR_NOUNS.has(nextAfter.low) || STRICT_PLURAL_NOUNS.has(nextAfter.low)))) {
          emit(vTok.start, vTok.end, vTok.text, `be ${vTok.text}`,
            "correctness", "modal_missing_be", "Missing 'be' in modal passive",
            `Passive construction after '${t.text}' requires 'be': '${t.text} be ${vTok.text}'.`, false
          );
          continue;
        }
      }

      // 5B. Perfect auxiliary "have/has/had" + irregular simple past OR -s verb OR strict base verb
      if (w === "have" || w === "has" || w === "had") {
        let j = i + 1;
        if (j < tokens.length && tokens[j].type === "word" && ADVERBS_PREVERB.has(tokens[j].low)) j++;
        if (j >= tokens.length || tokens[j].type !== "word") continue;
        const vTok = tokens[j];
        const vLow = vTok.low;
        if (IRREGULAR_PAST[vLow] && IRREGULAR_PAST[vLow][1] !== vLow) {
          const pp = matchCase(vTok.text, IRREGULAR_PAST[vLow][1]);
          emit(vTok.start, vTok.end, vTok.text, pp,
            "correctness", "perfect_participle", "Use past participle after 'have/has/had'",
            `After '${t.text}', use the past participle '${pp}' instead of simple past '${vTok.text}'.`, true
          );
          continue;
        }
        if (vLow === "lead" && tokens[j + 1]?.low === "to") {
          emit(vTok.start, vTok.end, vTok.text, matchCase(vTok.text, "led"),
            "correctness", "lead_led", "Past participle of 'lead' is 'led'",
            `Use 'led' (past participle of 'lead') after '${t.text}'.`, true
          );
          continue;
        }
        if (STRICT_BASE_ONLY_VERBS[vLow]) {
          const pp = matchCase(vTok.text, STRICT_BASE_ONLY_VERBS[vLow]);
          emit(vTok.start, vTok.end, vTok.text, pp,
            "correctness", "perfect_base_verb", "Use past participle after 'have/has/had'",
            `After '${t.text}', use the past participle '${pp}' instead of base form '${vTok.text}'.`, true
          );
          continue;
        }
      }

      // 5C. Passive "is/are/was/were/be/been" + strict base verb ("was perform" -> "was performed", "is calculate" -> "is calculated")
      if (w === "is" || w === "are" || w === "was" || w === "were" || w === "be" || w === "been") {
        let j = i + 1;
        if (j < tokens.length && tokens[j].type === "word" && ADVERBS_PREVERB.has(tokens[j].low)) j++;
        if (j >= tokens.length || tokens[j].type !== "word") continue;
        const vTok = tokens[j];
        const vLow = vTok.low;
        if (vLow === "lead" && tokens[j + 1]?.low === "by") {
          emit(vTok.start, vTok.end, vTok.text, matchCase(vTok.text, "led"),
            "correctness", "lead_led", "Past participle of 'lead' is 'led'",
            "Use 'led' instead of 'lead' in passive voice.", true
          );
          continue;
        }
        if (STRICT_BASE_ONLY_VERBS[vLow] && vLow !== "complete" && vLow !== "separate") {
          const pp = matchCase(vTok.text, STRICT_BASE_ONLY_VERBS[vLow]);
          emit(vTok.start, vTok.end, vTok.text, pp,
            "correctness", "passive_base_verb", "Use past participle in passive voice",
            `After '${t.text}', use the past participle '${pp}' instead of '${vTok.text}'.`, true
          );
          continue;
        }
      }

      // 5D. Infinitive "to" + conjugated -s verb (ONLY when "to" is genuinely infinitive, NOT preposition!)
      if (w === "to") {
        const prev = i > 0 ? tokens[i - 1] : null;
        if (prev && prev.type === "word" && PREP_TO_TRIGGERS.has(prev.low)) continue;
        const next = tokens[i + 1];
        if (!next || next.type !== "word") continue;
        const nLow = next.low;
        if (SG3_TO_BASE.has(nLow) && !NOUN_VERB_AMBIGUOUS.has(nLow) &&
            nLow !== "is" && nLow !== "was" && nLow !== "has" && nLow !== "does") {
          const base = matchCase(next.text, SG3_TO_BASE.get(nLow));
          emit(t.start, next.end, origText.slice(t.start, next.end), `${t.text} ${base}`,
            "correctness", "infinitive_form", "Use base verb after 'to'",
            `An infinitive requires the base verb: '${t.text} ${base}' instead of '${t.text} ${next.text}'.`, true
          );
        }
      }
    }
  }

  // --------------------------------------------------------------------------
  // 6. Determiner–Noun Agreement, Irregular Scientific Plurals & Uncountables
  // --------------------------------------------------------------------------
  function checkDeterminerAndNouns(tokens, origText, emit) {
    // Attributive plural nouns that validly modify a following singular noun:
    // "this materials science", "this systems approach", "a results section", "this optics setup"
    const ATTRIBUTIVE_PLURALS = new Set([
      "materials", "systems", "results", "methods", "findings", "data", "physics", "optics",
      "electronics", "mechanics", "thermodynamics", "dynamics", "kinetics", "spintronics",
      "valleytronics", "economics", "statistics", "mathematics", "operations", "communications",
      "publications", "calculations", "simulations", "measurements", "experiments", "applications",
      "properties", "parameters", "references", "resources", "services", "analytics", "diagnostics",
      "graphics", "metrics", "logistics", "savings", "earnings", "sales", "goods", "arms", "customs"
    ]);

    const UNCOUNTABLE_PLURALS = {
      informations: "information",
      equipments: "equipment",
      softwares: "software",
      hardwares: "hardware",
      advices: "advice",
      feedbacks: "feedback",
      knowledges: "knowledge",
      datas: "data",
      evidences: "evidence"
    };

    const UNCOUNTABLE_NO_INDEF_ART = new Set([
      "information", "equipment", "advice", "feedback", "knowledge", "evidence", "machinery", "luggage", "baggage", "furniture"
    ]);

    for (let i = 0; i < tokens.length; i++) {
      const t = tokens[i];
      if (t.type !== "word") continue;
      const w = t.low;
      const next = i + 1 < tokens.length ? tokens[i + 1] : null;
      const next2 = i + 2 < tokens.length ? tokens[i + 2] : null;

      // 6A. Uncountable nouns mistakenly pluralized ("informations", "datas", "equipments", "softwares")
      if (UNCOUNTABLE_PLURALS[w]) {
        const rep = matchCase(t.text, UNCOUNTABLE_PLURALS[w]);
        emit(t.start, t.end, t.text, rep,
          "correctness", "uncountable_plural", "Uncountable noun",
          `'${rep}' is an uncountable noun in English and does not take a plural '-s'.`, true
        );
        continue;
      }

      if (!next || next.type !== "word") continue;
      const nLow = next.low;

      // 6B. "a/an" + uncountable noun (unless modifying a countable head noun like "an information system")
      if ((w === "a" || w === "an") && UNCOUNTABLE_NO_INDEF_ART.has(nLow)) {
        const nextIsNounHead = next2 && next2.type === "word" && (STRICT_SINGULAR_NOUNS.has(next2.low) || STRICT_PLURAL_NOUNS.has(next2.low) || /^(?:system|package|tool|piece|item|set|source|platform|network|center|centre|model|theory|portal|hub|channel|loop|mechanism|session)$/i.test(next2.low));
        if (!nextIsNounHead) {
          emit(t.start, next.end, origText.slice(t.start, next.end), matchCase(t.text, next.text),
            "correctness", "uncountable_article", "Article before uncountable noun",
            `'${next.text}' is uncountable; omit '${t.text}' (or write 'a piece of ${nLow}').`, false
          );
          continue;
        }
      }

      // 6C. "this/that" + strictly plural noun ("this results" -> "these results", "this phenomena" -> "these phenomena")
      if ((w === "this" || w === "that") && STRICT_PLURAL_NOUNS.has(nLow)) {
        // Guard against attributive plural compound ("this materials science", "this systems framework")
        const isCompoundMod = ATTRIBUTIVE_PLURALS.has(nLow) && next2 && next2.type === "word" &&
          (STRICT_SINGULAR_NOUNS.has(next2.low) || /^(?:science|engineering|research|design|section|table|figure|box|panel|tab|page|view|mode|approach|setup|lab|group|center|centre|journal|database|library|portal|suite|studio|framework|architecture|department)$/i.test(next2.low));
        if (!isCompoundMod) {
          const plDet = matchCase(t.text, w === "this" ? "these" : "those");
          emit(t.start, next.end, origText.slice(t.start, next.end), `${plDet} ${next.text}`,
            "correctness", "det_noun_number", "Determiner–noun agreement",
            `Use plural '${plDet}' with the plural noun '${next.text}'.`, true
          );
          continue;
        }
      }

      // 6D. "this/that data are/were/have/show" -> "these/those data ..."
      if ((w === "this" || w === "that") && nLow === "data" && next2 && next2.type === "word") {
        const fv2 = classifyFiniteVerb(next2);
        if (fv2 && fv2.num === "pl" && fv2.strict) {
          const plDet = matchCase(t.text, w === "this" ? "these" : "those");
          emit(t.start, next.end, origText.slice(t.start, next.end), `${plDet} ${next.text}`,
            "correctness", "det_data_number", "Determiner–verb agreement with 'data'",
            `Since the verb '${next2.text}' is plural, use '${plDet} data' instead of '${t.text} data'.`, true
          );
          continue;
        }
      }

      // 6E. "a/an" + irregular scientific plural ("a phenomena", "a criteria", "a spectra", "an analyses")
      const IRREG_PL_TO_SG = {
        phenomena: "phenomenon", criteria: "criterion", spectra: "spectrum",
        analyses: "analysis", hypotheses: "hypothesis", matrices: "matrix",
        indices: "index", vertices: "vertex", radii: "radius", nuclei: "nucleus",
        moduli: "modulus", stimuli: "stimulus", bacteria: "bacterium", quanta: "quantum"
      };
      if ((w === "a" || w === "an" || w === "each" || w === "every" || w === "one") && IRREG_PL_TO_SG[nLow]) {
        const sg = matchCase(next.text, IRREG_PL_TO_SG[nLow]);
        emit(t.start, next.end, origText.slice(t.start, next.end), `${t.text} ${sg}`,
          "correctness", "irregular_scientific_plural", "Singular vs. plural scientific noun",
          `'${next.text}' is plural; after '${t.text}', use the singular form '${sg}'.`, true
        );
        continue;
      }

      // 6F. "these/those/several/many/various/numerous/multiple/both/few" + strict singular noun
      //     (ONLY when the singular noun is NOT a verb like "both work" / "these shift" AND NOT modifying a following noun!)
      if (DETERMINERS_PL.has(w) && STRICT_SINGULAR_NOUNS.has(nLow) &&
          !AMBIGUOUS_NUMBER_NOUNS.has(nLow) && !UNCOUNTABLE_NO_INDEF_ART.has(nLow) &&
          !NOUN_VERB_AMBIGUOUS.has(nLow) && !BASE_TO_SG3.has(nLow)) {
        // Must be end of NP (next token is punctuation, finite plural/be/have/do verb, preposition, conjunction, or end of sentence)
        const nextFv = next2 && next2.type === "word" ? classifyFiniteVerb(next2) : null;
        const nextIsEndOfNp = !next2 || next2.type === "punct" ||
          (next2.type === "word" && (PREPOSITIONS.has(next2.low) || CLAUSE_SUBORDINATORS.has(next2.low) ||
            MODALS.has(next2.low) || next2.low === "and" || next2.low === "or" ||
            (nextFv && (nextFv.isBeHaveDo || nextFv.num === "pl"))));
        if (nextIsEndOfNp && !/(?:ics|ness|ism|ity|tion|sion|ment)$/.test(nLow)) {
          const plForm = IRREGULAR_SG_TO_PL[nLow] || (/(?:s|x|z|ch|sh)$/.test(nLow) ? `${nLow}es` : `${nLow}s`);
          const repPl = matchCase(next.text, plForm);
          emit(t.start, next.end, origText.slice(t.start, next.end), `${t.text} ${repPl}`,
            "correctness", "det_noun_number", "Determiner–noun agreement",
            `Plural determiner '${t.text}' requires a plural noun: '${t.text} ${repPl}'.`, true
          );
          continue;
        }
      }
    }
  }

  // --------------------------------------------------------------------------
  // 7. Phonetic "a" vs "an" (STEM Acronyms, Initialisms, Numbers & US/UK)
  // --------------------------------------------------------------------------
  const AN_CONSONANT_SOUND = /^(?:uni(?:form|t|ts|versal|verse|versity|que|on|fy|lateral|axial|directional|molecular|cellular|modal|valent)|use(?:d|ful|less|r|rs)?|usag|usal|usual|utensil|utilit|eu(?:rope|ro|ler|tectic|phoria)|one(?:-|$)|once|ubiq|ukulele|uranium|urea|urolog|uv(?:-|$)|u\.?s\.?a?$|u\.?k\.?$)/i;
  const A_VOWEL_SOUND = /^(?:hour|hours|hourly|honest|honestly|honesty|honor|honors|honorable|honour|honourable|heir|heirs|heiress|homage)/i;
  const ACRONYM_VOWEL_INITIAL_LETTERS = new Set(["A", "E", "F", "H", "I", "L", "M", "N", "O", "R", "S", "X"]);
  // Acronyms pronounced as WORDS (not letter-by-letter!) so standard initial-letter phonetics apply
  const WORD_PRONOUNCED_ACRONYMS = new Set([
    "NASA", "LASER", "RADAR", "SCUBA", "ASCII", "VASP", "CASTEP", "SIESTA", "WANNIER",
    "STEM", "SCAN", "RAM", "ROM", "BAND", "DOS", "PDOS", "SPIN", "SLAB", "BULK", "CELL",
    "ATOM", "DATA", "FIG", "REF", "LAB", "MAT", "MAX", "MIN", "NET", "SET", "HEX", "POSCAR",
    "POTCAR", "CHGCAR", "LOCPOT", "WAVECAR", "CONTCAR", "OSZICAR", "PROCAR", "DOSCAR",
    "EIGENVAL", "KPOINTS", "MAGMOM", "SAXIS", "SOC", "SIM", "MOD", "MAC", "GIF", "JPEG",
    "JSON", "YAML", "CUDA", "LINUX", "UNIX", "SWIFT", "RUST", "JAVA", "PERL", "BASH",
    "MATLAB", "VESTA", "OVITO", "PHONOPY", "QUARTZ", "JANUS", "DIRAC", "WEYL", "BLOCH",
    "FERMI", "HUBBARD", "KONDO", "ISING", "RASHBA", "ZEEMAN", "STARK", "HALL", "BERRY"
  ]);

  function checkArticleAAn(orig, shield, effectiveVariant, emit) {
    const artRe = /\b(a|an)\s+([A-Za-z0-9][A-Za-z0-9\-]*)\b/gi;
    let m;
    while ((m = artRe.exec(orig)) !== null) {
      if (shield && shield.isOffsetShielded(m.index, m.index + m[1].length)) continue;
      const art = m[1], artLow = art.toLowerCase();
      const nextW = m[2];
      // Skip "a historical / an historical" (both accepted in editorial English)
      if (/^historic(?:al|ally)?$/i.test(nextW)) continue;
      // Handle "herb" dialect-sensitively (US = silent h -> "an herb", UK = "a herb")
      if (/^herb(?:s|al)?$/i.test(nextW)) {
        const wantsAnHerb = effectiveVariant !== "uk";
        if (wantsAnHerb && artLow === "a") {
          emit(m.index, m.index + m[0].length, m[0], `${matchCase(art, "an")} ${nextW}`,
            "correctness", "article_a_an", "Use 'an' before silent 'h' (US)",
            `In American English, '${nextW}' begins with a silent 'h'; use 'an'.`, true, { allowShieldedTail: true }
          );
        }
        continue;
      }

      // Skip single lowercase letter variables unless vowel (e.g., "a k-point", "a z-axis", "an x-axis" -> x starts with /ɛ/!)
      if (nextW.length === 1) {
        if (/^[aefhilmnorsx]$/i.test(nextW)) {
          if (artLow === "a") {
            emit(m.index, m.index + m[0].length, m[0], `${matchCase(art, "an")} ${nextW}`,
              "correctness", "article_a_an", "Use 'an' before a vowel sound",
              `The letter '${nextW}' starts with a vowel sound; use 'an'.`, true, { allowShieldedTail: true }
            );
          }
        } else if (/^[bcdfgjkpqtuvwzy]$/i.test(nextW) && artLow === "an") {
          emit(m.index, m.index + m[0].length, m[0], `${matchCase(art, "a")} ${nextW}`,
            "correctness", "article_a_an", "Use 'a' before a consonant sound",
            `The letter '${nextW}' starts with a consonant sound; use 'a'.`, true, { allowShieldedTail: true }
          );
        }
        continue;
      }

      let wantsAn = false;
      // Numeric leading token: 8, 11, 18, 80-89 -> "an"; 1, 2, 3, 4, 5, 6, 7, 9, 10, 12..17, 19..79, 90.. -> "a"
      if (/^\d/.test(nextW)) {
        const numHead = nextW.match(/^(\d+)/)[1];
        wantsAn = numHead === "8" || numHead === "11" || numHead === "18" || /^8\d$/.test(numHead) || /^800/.test(numHead) || /^8000/.test(numHead);
      } else if (/^[A-Z]{2,6}s?$/.test(nextW) && !WORD_PRONOUNCED_ACRONYMS.has(nextW.replace(/s$/, ""))) {
        // Spelled-out initialism (XRD, XPS, NMR, AFM, STM, HSE, LDA, MAE, ML, FCC, HCP, XML, API, SQL...)
        wantsAn = ACRONYM_VOWEL_INITIAL_LETTERS.has(nextW[0]);
      } else if (/^(?:MSc|MA|MBA|MD|MP|MS|MFA|LLM|LLB|NGO|NRA|MRI|LCD|LED|SQL|HTML|HTTP|HTTPS|SSH|SSL|XML|XSD|XRD|XPS|NMR|AFM|STM|STS|HSE|LDA|MAE|NCP|OTFG|EELS|ESR|EPR|EDS|EDX|EIS|LSV|HER|OER|ORR|NRR|UPS|IR|UV|AC|DC|RF|SI|FCC|HCP|SCF|AIMD)(?:-|$)/.test(nextW)) {
        wantsAn = ACRONYM_VOWEL_INITIAL_LETTERS.has(nextW[0]);
      } else if (/^(?:URL|UN|US|USA|UK|EU|UFO|USB|UTC|UTF|DFT|BCC|PAW|GGA|PBE|GW|BSE|CV|DMFT|TDDFT|VBM|CBM|PhD|BSc|BA)(?:-|$)/.test(nextW)) {
        wantsAn = false;
      } else if (A_VOWEL_SOUND.test(nextW)) {
        wantsAn = true;
      } else if (AN_CONSONANT_SOUND.test(nextW)) {
        wantsAn = false;
      } else {
        wantsAn = /^[aeiou]/i.test(nextW);
      }

      if (wantsAn && artLow === "a") {
        emit(m.index, m.index + m[0].length, m[0], `${matchCase(art, "an")} ${nextW}`,
          "correctness", "article_a_an", "Use 'an' before a vowel sound",
          `'${nextW}' begins with a vowel sound; use 'an' instead of 'a'.`,
          true, { allowShieldedTail: true }
        );
      } else if (!wantsAn && artLow === "an") {
        emit(m.index, m.index + m[0].length, m[0], `${matchCase(art, "a")} ${nextW}`,
          "correctness", "article_a_an", "Use 'a' before a consonant sound",
          `'${nextW}' begins with a consonant sound; use 'a' instead of 'an'.`,
          true, { allowShieldedTail: true }
        );
      }
    }
  }

  // --------------------------------------------------------------------------
  // 8. Context-Guarded Academic Prepositions, Correlatives, Confusables & Mechanics
  // --------------------------------------------------------------------------
  const CONTEXT_GRAMMAR_PATTERNS = [
    // Academic Prepositions & Transitive Verbs
    {
      re: /\b(comprise|comprises|comprised|comprising)\s+of\b/gi,
      fixFn: (m) => m[1],
      ruleId: "prep_comprise_of",
      title: "Omit 'of' after 'comprise'",
      msg: "'Comprise' already means 'consist of'; write 'comprises X' (or 'consists of X')."
    },
    {
      re: /\b(discuss|discusses|discussed|discussing)\s+about\b/gi,
      fixFn: (m) => m[1],
      ruleId: "prep_discuss_about",
      title: "Omit 'about' after 'discuss'",
      msg: "'Discuss' is transitive and takes a direct object without 'about'."
    },
    {
      re: /\b(emphasize|emphasizes|emphasized|emphasizing|emphasise|emphasises|emphasised|emphasising)\s+on\b/gi,
      fixFn: (m) => m[1],
      ruleId: "prep_emphasize_on",
      title: "Omit 'on' after 'emphasize'",
      msg: "The verb 'emphasize' takes a direct object without 'on' (use 'place emphasis on' for the noun)."
    },
    {
      re: /\b(mention|mentions|mentioned|mentioning|describe|describes|described|describing|explain|explains|explained|explaining|consider|considers|considered|considering|investigate|investigates|investigated|investigating)\s+about\b/gi,
      fixFn: (m) => m[1],
      ruleId: "prep_transitive_about",
      title: "Unnecessary preposition 'about'",
      msg: "This verb takes a direct object directly without 'about'."
    },
    {
      re: /\b(depend|depends|depended|depending)\s+of\b/gi,
      fixFn: (m) => `${m[1]} on`,
      ruleId: "prep_depend_on",
      title: "Use 'depend on'",
      msg: "The correct English collocation is 'depend on' (or 'depend upon'), not 'depend of'."
    },
    {
      re: /\b(in\s+accordance|in\s+agreement|consistent)\s+to\b/gi,
      fixFn: (m) => `${m[1]} with`,
      ruleId: "prep_consistent_with",
      title: "Use 'with' in this collocation",
      msg: "Use 'with' here (e.g., 'consistent with', 'in agreement with', 'in accordance with')."
    },
    {
      re: /\bdespite\s+of\b/gi,
      rep: "despite",
      ruleId: "prep_despite_of",
      title: "Omit 'of' after 'despite'",
      msg: "Write 'despite' (without 'of') or 'in spite of'."
    },
    {
      re: /\bregardless\s+to\b/gi,
      rep: "regardless of",
      ruleId: "prep_regardless_of",
      title: "Use 'regardless of'",
      msg: "The correct preposition after 'regardless' is 'of'."
    },
    {
      re: /\bdue\s+of\b/gi,
      rep: "due to",
      ruleId: "prep_due_to",
      title: "Use 'due to'",
      msg: "The correct expression is 'due to', not 'due of'."
    },
    {
      re: /\bas\s+a\s+result\s+from\b/gi,
      rep: "as a result of",
      ruleId: "prep_result_of",
      title: "Use 'as a result of'",
      msg: "The correct idiom is 'as a result of'."
    },
    {
      re: /\bin\s+contrast\s+of\b/gi,
      rep: "in contrast to",
      ruleId: "prep_contrast_to",
      title: "Use 'in contrast to'",
      msg: "Use 'in contrast to' (or 'in contrast with'), not 'in contrast of'."
    },
    {
      re: /\binstead\s+from\b/gi,
      rep: "instead of",
      ruleId: "prep_instead_of",
      title: "Use 'instead of'",
      msg: "The correct preposition is 'instead of'."
    },
    {
      re: /\bbetween\s+([+-]?\d+(?:\.\d+)?(?:\s*[A-Za-z%°Å]+)?)\s+to\s+([+-]?\d+(?:\.\d+)?)/gi,
      fixFn: (m) => `between ${m[1]} and ${m[2]}`,
      ruleId: "correl_between_and",
      title: "Use 'between X and Y'",
      msg: "Pair 'between' with 'and' (not 'to'), or use 'from X to Y'."
    },
    {
      re: /\bboth\s+([A-Za-z0-9\-]+(?:\s+[A-Za-z0-9\-]+){0,3})\s+as\s+well\s+as\b/gi,
      fixFn: (m) => `both ${m[1]} and`,
      ruleId: "correl_both_and",
      title: "Correlative conjunction: 'both ... and'",
      msg: "Pair 'both' with 'and', not 'as well as'."
    },
    {
      re: /\bneither\s+([A-Za-z0-9\-]+(?:\s+[A-Za-z0-9\-]+){0,3})\s+or\b/gi,
      fixFn: (m) => `neither ${m[1]} nor`,
      ruleId: "correl_neither_nor",
      title: "Correlative conjunction: 'neither ... nor'",
      msg: "Pair 'neither' with 'nor', not 'or'."
    },
    {
      re: /\beither\s+([A-Za-z0-9\-]+(?:\s+[A-Za-z0-9\-]+){0,3})\s+nor\b/gi,
      fixFn: (m) => `either ${m[1]} or`,
      ruleId: "correl_either_or",
      title: "Correlative conjunction: 'either ... or'",
      msg: "Pair 'either' with 'or', not 'nor'."
    },
    // Double conjunctions (classic ESL academic error!)
    {
      re: /\b(?:Although|Though|Even\s+though)\b[^.!?;]{4,140},\s+(but)\b/g,
      fixFn: (m) => m[0].replace(/,\s+but\b/, ","),
      ruleId: "double_conj_although_but",
      title: "Remove redundant 'but' after 'Although'",
      msg: "Do not use both 'Although/Though' and 'but' in the same sentence; omit 'but'."
    },
    {
      re: /\b(?:Because|Since)\b[^.!?;]{4,140},\s+(so)\b/g,
      fixFn: (m) => m[0].replace(/,\s+so\b/, ","),
      ruleId: "double_conj_because_so",
      title: "Remove redundant 'so' after 'Because'",
      msg: "Do not use both 'Because/Since' and 'so' in the same sentence; omit 'so'."
    },
    // Double comparatives & superlatives
    {
      re: /\bmore\s+(better|worse|higher|lower|greater|smaller|larger|faster|slower|stronger|weaker|easier|harder|clearer|closer|wider|deeper|longer|shorter|thinner|thicker|richer|poorer|sharper|smoother|broader|narrower)\b/gi,
      fixFn: (m) => matchCase(m[0], m[1]),
      ruleId: "double_comparative",
      title: "Double comparative",
      msg: "Remove 'more' before an adjective that is already in comparative form."
    },
    {
      re: /\bmost\s+(best|worst|highest|lowest|greatest|smallest|largest|fastest|slowest|strongest|weakest|easiest|hardest|clearest|closest|widest|deepest|longest|shortest)\b/gi,
      fixFn: (m) => matchCase(m[0], m[1]),
      ruleId: "double_superlative",
      title: "Double superlative",
      msg: "Remove 'most' before an adjective that is already in superlative form."
    },
    // Countable plural with 'less' or 'amount of'
    {
      re: /\bless\s+(atoms|electrons|holes|ions|states|bands|orbitals|phonons|defects|vacancies|points|samples|studies|papers|errors|issues|parameters|layers|iterations|cycles|steps|cases|files|words|sentences|authors|trials|modes|peaks)\b/gi,
      fixFn: (m) => `${matchCase(m[0].split(/\s+/)[0], "fewer")} ${m[1]}`,
      ruleId: "less_fewer",
      title: "Use 'fewer' with countable plural nouns",
      msg: "Use 'fewer' rather than 'less' before countable plural nouns."
    },
    {
      re: /\bamount\s+of\s+(atoms|electrons|ions|defects|vacancies|samples|studies|papers|parameters|layers|iterations|cycles|steps|cases|files|words|errors|trials|nodes|points)\b/gi,
      fixFn: (m) => `${matchCase(m[0].split(/\s+/)[0], "number")} of ${m[1]}`,
      ruleId: "amount_number",
      title: "Use 'number of' with countable nouns",
      msg: "Use 'number of' instead of 'amount of' before countable plural nouns."
    },
    // High-Precision Confusables
    {
      re: /\b(more|less|better|worse|higher|lower|greater|smaller|larger|faster|slower|stronger|weaker|older|younger|earlier|later|rather|other)\s+then\b/gi,
      fixFn: (m) => `${m[1]} than`,
      ruleId: "confusable_then_than",
      title: "Use 'than' for comparisons",
      msg: "Use 'than' for comparisons, not time adverb 'then'."
    },
    {
      re: /\b(the|a|an|this|that|its|their|our|strong|significant|pronounced|direct|indirect|net|overall|quantum|Hall|Rashba|Zeeman|Stark|piezoelectric|ferroelectric|thermal|size|strain|doping|field|substrate|interfacial)\s+affect\b(?=\s+(?:of|on|in|is|was|can|may|from|under|at)\b)/gi,
      fixFn: (m) => `${m[1]} effect`,
      ruleId: "confusable_affect_effect",
      title: "Use noun 'effect'",
      msg: "Use the noun 'effect' (outcome/phenomenon) rather than the verb 'affect'."
    },
    {
      re: /\b(can|will|may|might|could|would|strongly|significantly|directly|adversely|positively|negatively|dramatically|substantially|markedly|to)\s+effect\b(?=\s+(?:the|a|an|our|its|their|this|these|performance|stability|anisotropy|magnetism|properties|results|behavior|behaviour|how)\b)/gi,
      fixFn: (m) => `${m[1]} affect`,
      ruleId: "confusable_effect_affect",
      title: "Use verb 'affect'",
      msg: "Use the verb 'affect' (to influence) rather than 'effect'."
    },
    // FIXED its vs it is: ONLY at clause start AND before determiner/not OR predicative adj + clause complement (NEVER "its very high stability" or "its well-known properties"!)
    {
      re: /(?:^|[.!?;:,]\s+|\b(?:that|because|although|though|since|while|whereas|if|when|whether|and|but|so)\s+)(its)\s+(?:(a|an|the|not)\b|(clear|evident|obvious|important|essential|crucial|possible|impossible|necessary|worth|notable|interesting|likely|unlikely|true|well-known|known|expected|observed|found|shown)(?=\s+(?:that|to|for|whether|if|how|why|when|noting|mentioning)\b))/gi,
      fixFn: (m) => m[0].replace(/\bits\b/i, (v) => matchCase(v, "it is")),
      ruleId: "confusable_its_itis",
      title: "Use 'it is' (not possessive 'its')",
      msg: "'its' is possessive; use 'it is' (or 'it's' in informal prose) here."
    },
    {
      re: /\btheir\s+(is|are|was|were)\b/gi,
      fixFn: (m) => `${matchCase(m[0].split(/\s+/)[0], "there")} ${m[1]}`,
      ruleId: "confusable_their_there",
      title: "Use 'there' before 'is/are/was/were'",
      msg: "Use existential 'there' instead of possessive 'their'."
    },
    {
      re: /\bthere\s+own\b/gi,
      rep: "their own",
      ruleId: "confusable_there_own",
      title: "Use possessive 'their own'",
      msg: "Use possessive 'their own' instead of 'there own'."
    },
    {
      re: /\b(and|or|of|for|with|in|to|from|on|by|through|about|regarding|improves|affects|reduces|enhances|limits|shapes|reflects)\s+(there)\s+(comprehension|focus|attention|results|findings|study|work|paper|method|model|properties|authors|team|effort|approach|performance|stability|data|values|observations|conclusions|measurements)\b/gi,
      fixFn: (m) => `${m[1]} ${matchCase(m[2], "their")} ${m[3]}`,
      ruleId: "confusable_there_their",
      title: "Use possessive 'their'",
      msg: "Use possessive 'their' before a noun instead of 'there'."
    },
    {
      re: /\bfirst[- ]principal\b/gi,
      rep: "first-principles",
      ruleId: "confusable_first_principles",
      title: "Use 'first-principles'",
      msg: "Scientific calculations are 'first-principles' (fundamental laws), not 'principal'."
    },
    {
      re: /\bin\s+principal\b/gi,
      rep: "in principle",
      ruleId: "confusable_in_principle",
      title: "Use 'in principle'",
      msg: "The idiom meaning 'in theory' is 'in principle', not 'in principal'."
    },
    {
      re: /\b(does|did|do|can|could|will|would|may|might|should|must|to)\s+loose\b/gi,
      fixFn: (m) => `${m[1]} lose`,
      ruleId: "confusable_loose_lose",
      title: "Use verb 'lose'",
      msg: "Use the verb 'lose' (forfeit/decrease) rather than the adjective 'loose'."
    },
    {
      re: /\b(insure)\s+that\b/gi,
      fixFn: (m) => `${matchCase(m[1], "ensure")} that`,
      ruleId: "confusable_insure_ensure",
      title: "Use 'ensure that'",
      msg: "Use 'ensure' (make certain) rather than 'insure' (financial insurance)."
    },
    {
      re: /\bweather\s+or\s+not\b/gi,
      rep: "whether or not",
      ruleId: "confusable_weather_whether",
      title: "Use 'whether or not'",
      msg: "Use the conjunction 'whether', not atmospheric 'weather'."
    },
    {
      re: /\bdiscreet\s+(states|levels|energies|values|modes|points|bands|spectra|steps|grid|mesh|frequencies|eigenvalues|variables)\b/gi,
      fixFn: (m) => `${matchCase(m[0].split(/\s+/)[0], "discrete")} ${m[1]}`,
      ruleId: "confusable_discrete",
      title: "Use 'discrete' (separate/quantized)",
      msg: "In science/math, 'discrete' means distinct/quantized ('discreet' means tactful/private)."
    },
    {
      re: /\bstationery\s+(state|states|point|points|wave|waves|distribution|solution|solutions|phase|regime)\b/gi,
      fixFn: (m) => `${matchCase(m[0].split(/\s+/)[0], "stationary")} ${m[1]}`,
      ruleId: "confusable_stationary",
      title: "Use 'stationary' (not moving)",
      msg: "'Stationary' means fixed/time-independent ('stationery' refers to writing paper)."
    },
    {
      re: /\b(adsorption|active|lattice|vacancy|defect|binding|doping|substitution|interstitial|atomic|surface|catalytic|reaction)\s+cite(s)?\b/gi,
      fixFn: (m) => `${m[1]} site${m[2] || ""}`,
      ruleId: "confusable_cite_site",
      title: "Use 'site' (position/location)",
      msg: "Use 'site' for a spatial/atomic position ('cite' means to quote a reference)."
    },
    {
      re: /\b(diffraction|absorption|emission|raman|xrd|dos|pdos|optical|resonance|sharp|broad|main|primary|secondary|prominent|dominant)\s+peek(s)?\b/gi,
      fixFn: (m) => `${m[1]} peak${m[2] || ""}`,
      ruleId: "confusable_peek_peak",
      title: "Use 'peak' (maximum)",
      msg: "Use 'peak' for a spectral/curve maximum ('peek' means a quick glance)."
    },
    {
      re: /\bcomplimentary\s+(metal|oxide|semiconductor|method|methods|approach|study|analysis|technique|experiment|calculation|view|role|effect|property|properties|information)\b/gi,
      fixFn: (m) => `${matchCase(m[0].split(/\s+/)[0], "complementary")} ${m[1]}`,
      ruleId: "confusable_complementary",
      title: "Use 'complementary' (completing)",
      msg: "Use 'complementary' (mutually enhancing/completing) rather than 'complimentary' (free/praising)."
    },
    {
      re: /\b(an|the|our|their|its|this)\s+every\s+day\s+(life|use|usage|practice|routine|task|tasks|language|speech|experience|work|application|applications)\b/gi,
      fixFn: (m) => `${m[1]} everyday ${m[2]}`,
      ruleId: "confusable_everyday",
      title: "Use compound adjective 'everyday'",
      msg: "Before a noun, write 'everyday' as one word ('every day' is an adverbial phrase)."
    }
  ];

  // Sentence-initial conjunctive adverb comma rule (strictly guarded against "However small/large/fast...")
  const CONJ_ADV_COMMA_RE = /^(However|Therefore|Furthermore|Moreover|Consequently|Nevertheless|Nonetheless|Additionally|Notably|Specifically|Conversely|Similarly|Meanwhile|Accordingly|Importantly|Remarkably|Interestingly|In addition|In contrast|For example|For instance|As a result)\s+(the|this|these|those|our|their|its|we|they|it|a|an|all|most|many|several|both|each|such|previous|recent|earlier|experimental|theoretical|computational|first-principles)\b/;

  function checkPunctuationAndMechanics(orig, masked, shield, sentences, emit) {
    // 1. Sentence-initial conjunctive adverb missing comma + sentence-start capitalization
    for (let sIdx = 0; sIdx < sentences.length; sIdx++) {
      const s = sentences[sIdx];
      const sTxt = s.text;
      if (!sTxt || sTxt.length < 3) continue;

      // Conjunctive adverb missing comma: "However the..." -> "However, the..."
      const caM = CONJ_ADV_COMMA_RE.exec(sTxt);
      if (caM) {
        const adv = caM[1];
        const absS = s.start;
        const absE = s.start + adv.length;
        if (!shield || !shield.isOffsetShielded(absS, absE)) {
          emit(absS, absE, adv, `${adv},`,
            "correctness", "conj_adverb_comma", "Comma after introductory transition",
            `Place a comma after the introductory transition '${adv}'.`, true
          );
        }
      }

      // Lowercase sentence start (skip headings/first short fragment & shielded tokens & standard lowercase prefixes like pH, eV, mRNA, iPhone)
      if (sIdx > 0 && /^[a-z]/.test(sTxt) && !/^(?:pH|pK|mRNA|siRNA|tRNA|miRNA|cDNA|qPCR|kB|eV|meV|dB|iOS|iPhone|iPad|macOS|et\s+al\.)\b/.test(sTxt)) {
        const firstWordM = sTxt.match(/^([a-z][a-zA-Z\-']*)\b/);
        if (firstWordM && (!shield || !shield.isOffsetShielded(s.start, s.start + firstWordM[1].length))) {
          const fw = firstWordM[1];
          const cap = fw[0].toUpperCase() + fw.slice(1);
          emit(s.start, s.start + fw.length, fw, cap,
            "correctness", "sentence_capitalization", "Capitalize start of sentence",
            `Capitalize '${fw}' at the beginning of a sentence.`, true
          );
        }
      }
    }

    // 2. Doubled punctuation (,, or ;; — never ellipsis ...)
    const dblPunctRe = /(,,|;;|\?\?|!!)/g;
    let m;
    while ((m = dblPunctRe.exec(orig)) !== null) {
      if (shield && shield.isOffsetShielded(m.index, m.index + m[0].length)) continue;
      emit(m.index, m.index + m[0].length, m[0], m[0][0],
        "correctness", "double_punct", "Duplicated punctuation",
        `Remove the repeated '${m[0][0]}'.`, true
      );
    }

    // 3. Missing space after comma/semicolon between words (outside numbers 1,000 and shielded tokens)
    const missSpaceRe = /([A-Za-z])([,;])([A-Za-z])/g;
    while ((m = missSpaceRe.exec(orig)) !== null) {
      const pPos = m.index + 1;
      if (shield && shield.isOffsetShielded(pPos, pPos + 2)) continue;
      emit(m.index, m.index + m[0].length, m[0], `${m[1]}${m[2]} ${m[3]}`,
        "correctness", "missing_space_punct", "Missing space after punctuation",
        `Insert a space after '${m[2]}'.`, true
      );
    }

    // 4. Unbalanced parentheses inside a paragraph (strictly ignoring shielded spans!)
    let depth = 0, firstOpenPos = -1, extraClosePos = -1;
    for (let i = 0; i < orig.length; i++) {
      if (shield && shield.isOffsetShielded(i, i + 1)) continue;
      const ch = orig[i];
      if (ch === "(") {
        if (depth === 0) firstOpenPos = i;
        depth++;
      } else if (ch === ")") {
        depth--;
        if (depth < 0) { extraClosePos = i; break; }
      }
    }
    if (extraClosePos !== -1) {
      emit(extraClosePos, extraClosePos + 1, ")", null,
        "correctness", "unmatched_paren", "Unmatched closing parenthesis",
        "This ')' does not have a matching opening '(' in this paragraph.", false
      );
    } else if (depth > 0 && firstOpenPos !== -1) {
      const spanEnd = Math.min(orig.length, firstOpenPos + 12);
      emit(firstOpenPos, spanEnd, orig.slice(firstOpenPos, spanEnd), null,
        "correctness", "unmatched_paren", "Unclosed parenthesis",
        "An opening '(' in this paragraph appears to be missing its closing ')'.", false
      );
    }
  }

  // --------------------------------------------------------------------------
  // 9. Public Entry Point: Analyze One Block
  // --------------------------------------------------------------------------
  function analyzeBlockGrammar(origText, maskedSameLen, shield, opts = {}) {
    const out = [];
    const effectiveVariant = opts.effectiveVariant || "us";
    const spans = (shield && shield.spans) || [];

    const emit = (start, end, origSub, replacement, category, ruleId, title, explanation, safeAutoFix, extra = {}) => {
      if (start < 0 || end <= start) return;
      if (shield && !extra.allowShieldedTail && shield.isOffsetShielded(start, end)) return;
      // Avoid exact-span duplicate inside grammar engine
      if (out.some(it => it.start < end && it.end > start && it.category === category)) return;
      out.push({
        start, end, origText: origSub, replacement, category, ruleId, title, explanation,
        safeAutoFix: Boolean(safeAutoFix),
        allowShieldedTail: Boolean(extra.allowShieldedTail)
      });
    };

    const sentences = splitSentences(origText, spans);

    // 1. Phonetic a/an check (STEM & numeric aware)
    checkArticleAAn(origText, shield, effectiveVariant, emit);

    // 2. Per-sentence syntax-aware clause analysis (SVA, verb forms, determiner-noun)
    for (const s of sentences) {
      const tokens = tokenizeSentence(origText, s.start, s.end, spans);
      if (tokens.length < 2) continue;

      checkVerbForms(tokens, origText, emit);
      checkDeterminerAndNouns(tokens, origText, emit);

      const clauses = splitIntoClauses(tokens);
      for (const cl of clauses) {
        analyzeClauseSVA(cl, emit);
      }
    }

    // 3. Context-guarded academic prepositions, correlatives & confusables
    for (const r of CONTEXT_GRAMMAR_PATTERNS) {
      r.re.lastIndex = 0;
      let gm;
      while ((gm = r.re.exec(maskedSameLen)) !== null) {
        // Use original text slice so capitalization & shielded tokens remain faithful
        const sliceOrig = origText.slice(gm.index, gm.index + gm[0].length);
        const rep = r.fixFn ? r.fixFn(gm) : matchCase(sliceOrig, r.rep);
        if (!rep || rep === sliceOrig) continue;
        // For rules with leading clause-boundary context (e.g. its vs it's), trim leading delimiter from highlight span!
        let sOff = gm.index, eOff = gm.index + gm[0].length, oTxt = sliceOrig, rTxt = rep;
        if (r.ruleId === "confusable_its_itis") {
          const itsPos = oTxt.search(/\bits\b/i);
          if (itsPos > 0) {
            const lead = oTxt.slice(0, itsPos);
            if (rTxt.startsWith(lead)) {
              sOff += itsPos;
              oTxt = oTxt.slice(itsPos);
              rTxt = rTxt.slice(itsPos);
            }
          }
        }
        emit(sOff, eOff, oTxt, rTxt, "correctness", r.ruleId, r.title, r.msg, true);
      }
    }

    // 4. Punctuation, conjunctive-adverb commas, capitalization & paired parentheses
    checkPunctuationAndMechanics(origText, maskedSameLen, shield, sentences, emit);

    return { sentences, issues: out };
  }

  global.ENGLISH_GRAMMAR_ENGINE = {
    splitSentences,
    tokenizeSentence,
    analyzeBlockGrammar
  };
})(typeof self !== "undefined" ? self : window);
