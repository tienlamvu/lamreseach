// ============================================================================
// English Writing Studio — Zero-False-Positive Scientific & Technical Token Shield
// Works in both Browser Main Thread and Dedicated Web Worker (`importScripts`).
// Detects and masks equations, chemical formulas, crystal notations, physical
// units, citations, DOIs, URLs, emails, paths, and DFT/code tokens before
// proofreading so technical writing never suffers false spelling/grammar flags.
// ============================================================================

(function (global) {
  "use strict";

  const PERSONAL_DICT_KEY = "matsci_ews_personal_dict_v1";

  // Pre-loaded toggleable STEM / Physics / Materials / Medical Terminology Pack
  const STEM_TERMS = [
    // Condensed matter, DFT, 2D materials, magnetism, spintronics
    "monolayer", "monolayers", "bilayer", "bilayers", "trilayer", "multilayer", "multilayers",
    "heterostructure", "heterostructures", "homostructure", "superlattice", "superlattices",
    "supercell", "supercells", "nanoribbon", "nanoribbons", "nanosheet", "nanosheets",
    "nanotube", "nanotubes", "nanowire", "nanowires", "nanoparticle", "nanoparticles",
    "graphene", "silicene", "germanene", "phosphorene", "borophene", "stanene", "mxene", "mxenes",
    "chalcogenide", "chalcogenides", "dichalcogenide", "dichalcogenides", "pnictide", "pnictides",
    "perovskite", "perovskites", "spinel", "pyrochlore", "heusler", "kagome", "skutterudite",
    "janus", "van", "der", "waals", "vdw", "interlayer", "intralayer", "out-of-plane", "in-plane",
    "anisotropy", "anisotropic", "isotropic", "ferromagnetism", "ferromagnetic", "antiferromagnetism",
    "antiferromagnetic", "ferrimagnetic", "ferrimagnetism", "paramagnetic", "diamagnetic", "altermagnetic",
    "altermagnetism", "magnetocrystalline", "magnetostriction", "magnetostrictive", "magnetostatic",
    "spintronics", "spintronic", "valleytronics", "valleytronic", "orbitronics", "orbitronic",
    "ferroelectricity", "ferroelectric", "ferroelectrics", "antiferroelectric", "piezoelectric",
    "piezoelectricity", "pyroelectric", "multiferroic", "multiferroics", "dielectric", "dielectrics",
    "photovoltaic", "photovoltaics", "thermoelectric", "thermoelectrics", "photocatalysis",
    "photocatalytic", "electrocatalysis", "electrocatalytic", "superconductivity", "superconducting",
    "superconductor", "superconductors", "semiconductor", "semiconductors", "semimetallic", "semimetal",
    "insulator", "insulators", "topological", "chern", "berry", "rashba", "dresselhaus", "zeeman",
    "stark", "kondo", "hubbard", "heisenberg", "ising", "dzyaloshinskii", "moriya", "dmi", "skyrmion",
    "skyrmions", "meron", "magnon", "magnons", "phonon", "phonons", "exciton", "excitons",
    "trion", "trions", "polariton", "polaritons", "polaron", "polarons", "plasmon", "plasmons",
    "fermion", "fermions", "boson", "bosons", "dirac", "weyl", "majorana", "bloch", "brillouin",
    "wannier", "kohn", "sham", "hohenberg", "hartree", "fock", "hamiltonian", "hamiltonians",
    "eigenvalue", "eigenvalues", "eigenstate", "eigenstates", "eigenfunction", "eigenvector",
    "eigenvectors", "wavefunction", "wavefunctions", "pseudopotential", "pseudopotentials",
    "ultrasoft", "norm-conserving", "projector", "augmented", "planewave", "planewaves",
    "collinear", "noncollinear", "non-collinear", "spinor", "spinors", "spinful", "spinless",
    "bandgap", "bandgaps", "bandstructure", "subband", "subbands", "miniband", "valence", "conduction",
    "fermi", "vbm", "cbm", "dos", "pdos", "ldos", "jdos", "arpes", "vcma", "mae", "soc", "dft",
    "dftu", "gga", "lda", "pbe", "pbesol", "hse", "scan", "r2scan", "gw", "bse", "tddft", "dmft",
    "castep", "vasp", "espresso", "abinit", "siesta", "wien2k", "elk", "wannier90", "phonopy",
    "pymatgen", "ase", "vesta", "ovito", "originpro", "biovia", "lcao", "slater", "koster",
    "mulliken", "bader", "hirshfeld", "born", "hellmann", "feynman", "pulay", "broyden", "bfgs",
    "monkhorst", "pack", "smearing", "methfessel", "paxton", "marzari", "vanderbilt", "kramers",
    "kronig", "kubo", "greenwood", "landauer", "boltzmann", "drude", "lorentz", "bruno",
    "stoichiometry", "stoichiometric", "nonstoichiometric", "dopant", "dopants", "doping",
    "vacancy", "vacancies", "interstitial", "interstitials", "antisite", "substitutional",
    "adatom", "adatoms", "adsorption", "desorption", "chemisorption", "physisorption",
    "intercalation", "exfoliation", "epitaxial", "epitaxy", "annealing", "sintering",
    "crystallography", "crystallographic", "centrosymmetric", "noncentrosymmetric",
    "hexagonal", "trigonal", "tetragonal", "orthorhombic", "monoclinic", "triclinic", "rhombohedral",
    "zincblende", "wurtzite", "rocksalt", "fluorite", "corundum", "rutile", "anatase",
    "xrd", "sem", "tem", "hrtem", "stem", "afm", "stm", "sts", "xps", "ups", "eds", "edx",
    "eels", "raman", "pl", "ftir", "nmr", "epr", "esr", "squid", "vsm", "mke", "moke", "xmcd",
    "tga", "dsc", "bet", "cv", "eis", "lsv", "her", "oer", "orr", "co2rr", "nrr",
    // Math, computing & biomedical STEM
    "algorithm", "algorithms", "algorithmic", "benchmark", "benchmarks", "benchmarking",
    "parameterize", "parameterized", "parameterization", "discretize", "discretized", "discretization",
    "orthogonal", "orthogonality", "orthonormal", "hermitian", "unitary", "diagonalize",
    "diagonalization", "tridiagonal", "jacobi", "cholesky", "gaussian", "lorentzian", "voigt",
    "fourier", "laplace", "poisson", "schrodinger", "maxwell", "navier", "stokes",
    "stochastic", "bayesian", "markov", "monte", "carlo", "regression", "interpolation",
    "extrapolation", "differentiable", "nonlinear", "non-linear", "asymptotic", "monotonic",
    "histogram", "kurtosis", "skewness", "covariance", "autocorrelation", "heteroscedasticity",
    "genomics", "proteomics", "transcriptomics", "metabolomics", "bioinformatics", "biomarker",
    "biomarkers", "cytokine", "cytokines", "apoptosis", "homeostasis", "pathogenesis",
    "pharmacokinetics", "pharmacodynamics", "immunotherapy", "microbiome", "crispr", "mrna",
    "sirna", "pcr", "qpcr", "elisa", "histology", "pathology", "oncology", "neurology",
    "cardiology", "epidemiology", "meta-analysis", "placebo", "cohort", "in-vitro", "in-vivo",
    "in-silico", "ex-vivo", "biocompatible", "biocompatibility", "cytotoxicity", "nanomedicine",
    // Common modern tech/software/academic terms
    "dataset", "datasets", "metadata", "workflow", "workflows", "pipeline", "pipelines",
    "open-source", "opensource", "preprint", "preprints", "arxiv", "biorxiv", "chemrxiv",
    "github", "gitlab", "python", "numpy", "scipy", "pytorch", "tensorflow", "matlab", "latex",
    "katex", "mathjax", "bibtex", "endnote", "zotero", "mendeley", "orcid", "crossref", "openalex",
    "scopus", "pubmed", "springer", "elsevier", "wiley", "acs", "aps", "aip", "rsc", "ieee", "mdpi",
    "frontend", "backend", "runtime", "api", "json", "xml", "ooxml", "html", "css", "pdf", "docx",
    "pptx", "csv", "tsv", "svg", "png", "webp", "ocr", "utf", "ascii", "unicode", "regex"
  ];

  const STEM_SET = new Set(STEM_TERMS);

  // Periodic table element symbols (for exact chemical formula recognition)
  const ELEMENTS_2 = "He|Li|Be|Ne|Na|Mg|Al|Si|Cl|Ar|Ca|Sc|Ti|Cr|Mn|Fe|Co|Ni|Cu|Zn|Ga|Ge|As|Se|Br|Kr|Rb|Sr|Zr|Nb|Mo|Tc|Ru|Rh|Pd|Ag|Cd|In|Sn|Sb|Te|Xe|Cs|Ba|La|Ce|Pr|Nd|Pm|Sm|Eu|Gd|Tb|Dy|Ho|Er|Tm|Yb|Lu|Hf|Ta|Re|Os|Ir|Pt|Au|Hg|Tl|Pb|Bi|Po|At|Rn|Fr|Ra|Ac|Th|Pa|Np|Pu|Am|Cm|Bk|Cf|Es|Fm|Md|No|Lr";
  const ELEMENTS_1 = "H|B|C|N|O|F|P|S|K|V|Y|I|W|U";
  const CHEM_EL_RE = new RegExp(`^(?:(?:${ELEMENTS_2}|${ELEMENTS_1})(?:\\d+(?:\\.\\d+)?|[xXyYzZδ]|\\([0-9.+\\-]+\\))?)+$`);
  const SUB_DIGIT_MAP = { "₀": "0", "₁": "1", "₂": "2", "₃": "3", "₄": "4", "₅": "5", "₆": "6", "₇": "7", "₈": "8", "₉": "9" };

  function normalizeSubscripts(tok) {
    return String(tok || "").replace(/[₀-₉]/g, ch => SUB_DIGIT_MAP[ch] || ch);
  }

  function isChemicalFormula(token) {
    const raw = String(token || "").trim();
    if (raw.length < 2 || raw.length > 36) return false;
    const norm = normalizeSubscripts(raw).replace(/[·•\-]/g, "");
    // Exclude plain English words that accidentally match element symbols (e.g., "In", "As", "At", "No", "He", "Be", "Bi", "Co", "So", "Is", "Am", "Us", "If", "Of", "Or", "On", "To", "By", "Do", "Go", "It", "We", "Me", "My", "Up", "An", "Al", "Pa", "La", "Si", "Sc", "Ho", "Po", "Ba", "Ge", "Ne", "Re", "Se", "Te", "Ag", "Au", "Cu", "Fe", "Cr", "Ni", "Mn", "Mo", "Pt", "Ti", "Zn", "Li", "Na", "Mg", "Ca", "Sr", "Cs", "Rb", "Br", "Cl", "Ar", "Kr", "Xe", "Rn", "Ga", "Sn", "Pb", "Sb", "Hg", "Tl", "Cd", "Pd", "Rh", "Ru", "Os", "Ir", "Ta", "Hf", "Nb", "Zr", "Tc", "Ce", "Nd", "Sm", "Eu", "Gd", "Tb", "Dy", "Er", "Tm", "Yb", "Lu", "Th", "Pu")
    if (/^[A-Z][a-z]?$/.test(norm)) return false;
    // Must either contain a digit/decimal/subscript OR have >= 2 distinct uppercase starts (e.g. MoSSe, NaCl, GaAs, FePt, SiC, BN, TiN, AlN, ZnO, SiO2, Bi0.5Na0.5TiO3)
    const hasNum = /\d/.test(norm);
    const upperCount = (norm.match(/[A-Z]/g) || []).length;
    if (!hasNum && upperCount < 2) return false;
    // Reject all-caps English words like "IN", "ON", "US", "SO", "NO", "IS", "AS", "AT", "BE", "BY", "DO", "GO", "HE", "HI", "IF", "IT", "ME", "MY", "OF", "OK", "OR", "TO", "UP", "WE", "PIN", "SIN", "SON", "CON", "COP", "COS", "CAN", "CUP", "FUN", "ION", "NON", "PAN", "PEN", "SUN", "WIN", "BIN", "BUN", "BUS", "CUP", "FIN", "KIN", "MAN", "NAP", "NIP", "NUT", "PUN", "RUN", "SIP", "SPIN", "SCAN", "COIN", "ICON", "IRON", "NOON", "PAIN", "PLAN", "SIGN", "SKIN", "SNAP", "SOON", "SPAN", "SPUN", "THIN", "TWIN", "WORN"
    if (!hasNum && /^[A-Z]+$/.test(norm) && norm.length > 3) return false;
    if (!hasNum && /^(?:IN|ON|US|SO|NO|IS|AS|AT|BE|BY|DO|GO|HE|HI|IF|IT|ME|MY|OF|OK|OR|TO|UP|WE|PIN|SIN|SON|CON|COP|COS|CAN|CUP|FUN|ION|NON|PAN|PEN|SUN|WIN|BIN|BUN|BUS|FIN|KIN|MAN|NAP|NIP|NUT|PUN|RUN|SIP|PC|PS|NS|CS|NP|UP|OK|UK|EU|UN|US|PI|SI|BI|NI|CO|NO|SO|PO|MO|HO|BO|KO|YO|WO|FO|LO|TO|GO|DO|RO|VO|ZO|CN|SN|IN|BN|WN|FN|PN|VN|YN|KN|HN|UN)$/i.test(norm)) {
      if (!/^(?:BN|SiC|AlN|GaN|InN|TiN|VN|WN|ZnO|MgO|NiO|CoO|FeO|CuO|MnO|CrO|VO|TiO|ZrO|HfO|SnO|PbO|GeO|SiO|NaCl|KCl|KBr|LiF|NaF|KF|CsI|GaAs|InAs|InP|GaP|GaSb|InSb|AlAs|AlP|CdS|CdSe|CdTe|ZnS|ZnSe|ZnTe|PbS|PbSe|PbTe|HgTe|BiTe|SbTe|FePt|CoPt|FePd|MnBi|MnGa|MoS|WS|MoSe|WSe|MoTe|WTe|MoSSe|WSSe|MoSTe|WSTe|CrI|CrBr|CrCl|VI|NiI|FeCl|FeBr|FeI|TiS|TiSe|NbSe|TaS|TaSe|VS|VSe|PtSe|PdSe|SnS|SnSe|GeS|GeSe|InSe|GaSe|BiSe|SbSe|MoSiN|MoSiP)$/i.test(norm)) {
        return false;
      }
    }
    return CHEM_EL_RE.test(norm);
  }

  // Ordered patterns for shielded spans (highest priority first — non-overlapping merge)
  const SHIELD_PATTERNS = [
    // 1. Embedded OMML / Field / Drawing placeholders from Lossless .docx engine
    { kind: "omml",     re: /⟪(?:EQ|FLD|FIG|MATH):[^⟫]*⟫/g },
    // 2. LaTeX environments & Display/Inline math
    { kind: "math",     re: /\\begin\{(?:equation|align|gather|multline|eqnarray)\*?\}[\s\S]*?\\end\{(?:equation|align|gather|multline|eqnarray)\*?\}/g },
    { kind: "math",     re: /\$\$[\s\S]+?\$\$/g },
    { kind: "math",     re: /\\\[[\s\S]+?\\\]/g },
    { kind: "math",     re: /\\\([\s\S]+?\\\)/g },
    { kind: "math",     re: /(?<!\\)\$(?!\s)(?:[^$\n\\]|\\.)+?(?<!\s)\$/g },
    // 3. URLs, DOIs, emails, file paths
    { kind: "url",      re: /\bhttps?:\/\/[^\s<>()]+/gi },
    { kind: "doi",      re: /\b(?:doi:\s*)?10\.\d{4,9}\/[-._;()/:A-Za-z0-9]+/gi },
    { kind: "email",    re: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g },
    { kind: "path",     re: /(?:[A-Za-z]:\\|\/(?:usr|home|opt|etc|var|tmp|mnt|static)\/)[^\s,;)]+/g },
    // 4. Inline academic citations: [1], [12–15], [3, 7, 11–14], (Smith et al., 2024), (Wang & Lee, 2023)
    { kind: "citation", re: /\[\s*\d+(?:\s*[-–—]\s*\d+)?(?:\s*[,;]\s*\d+(?:\s*[-–—]\s*\d+)?)*\s*\]/g },
    { kind: "citation", re: /\([A-Z][A-Za-z\-']+(?:\s+(?:and|&)\s+[A-Z][A-Za-z\-']+|\s+et\s+al\.)?,?\s*(?:19|20)\d{2}[a-z]?(?:\s*;\s*[A-Z][A-Za-z\-']+(?:\s+(?:and|&)\s+[A-Z][A-Za-z\-']+|\s+et\s+al\.)?,?\s*(?:19|20)\d{2}[a-z]?)*\)/g },
    // 5. Space groups & Miller indices: Fd-3m, P6_3/mmc, P63/mmc, Fm-3m, I4/mmm, (111), [001], <110>, {100}
    { kind: "crystal",  re: /\b(?:[PIFCAR](?:[1-6]|-?[1-6])(?:_[1-6])?(?:\/[a-z0-9\-]+)?(?:[a-z0-9\-]{1,4})?)\b/g, validate: (s) => /^(?:[PIFCAR](?:-?[1-6](?:_[1-6])?(?:\/[mnabcd]+)?(?:-?[1-6]|[mnabcd]){0,3}))$/.test(s) && (/[\/\-_]/.test(s) || /\d/.test(s)) && s.length >= 3 },
    { kind: "crystal",  re: /(?:\(\s*-?\d\s*-?\d\s*-?\d\s*\)|\[\s*-?\d\s*-?\d\s*-?\d\s*\]|<\s*-?\d\s*-?\d\s*-?\d\s*>|\{\s*-?\d\s*-?\d\s*-?\d\s*\})/g },
    // 6. Compound physical units & quantities: eV/Å, meV/f.u., cm⁻², fJ/(V·m), mJ/m², μB, GPa, Å⁻¹, V/Å, kJ/mol, etc.
    { kind: "unit",     re: /(?:^|[\s(])(?:[+-]?\d+(?:\.\d+)?(?:×10[⁻⁺⁰-⁹\-+0-9]+|e[+-]?\d+)?\s*)?(?:meV\/f\.u\.|μeV\/f\.u\.|ueV\/f\.u\.|eV\/Å|eV\/ang(?:\/e)?|V\/Å|V\/nm|mV\/nm|fJ\/\(V[·⋅*]m\)|mJ\/m[²2]|kJ\/m[³3]|MJ\/m[³3]|kJ\/mol|kcal\/mol|eV\/atom|meV\/atom|mA\/cm[²2]|A\/cm[²2]|cm[⁻\-][²³23]|Å[⁻\-][¹²12]|μB|µB|μ_B|μm|µm|Ω·cm|S\/cm|W\/mK|GPa|MPa|kPa|THz|GHz|MHz|kHz|eV|meV|μeV|fs|ps|ns|μs|ms|nm|pm|Å|°C|°F)(?=[\s.,;:)!?]|$)/g },
    // 7. Code / DFT input tags in ALL_CAPS with underscore or known DFT tags
    { kind: "code",     re: /\b(?:INCAR|POSCAR|KPOINTS|POTCAR|OUTCAR|CHGCAR|WAVECAR|EIGENVAL|DOSCAR|PROCAR|OSZICAR|CONTCAR|LOCPOT|ELFCAR|ISMEAR|SIGMA|ENCUT|EDIFF|EDIFFG|ISPIN|LNONCOLLINEAR|LSORBIT|MAGMOM|SAXIS|LDIPOL|IDIPOL|EFIELD|LORBIT|NEDOS|LCHARG|LWAVE|IBRION|ISIF|NSW|ALGO|PREC|NELM|AMIX|BMIX|GGA|LHFCALC|HFSCREEN|IVDW|LDAU|LDAUL|LDAUU|LDAUJ|SPECIES_POT|POSITIONS_FRAC|LATTICE_CART|EXTERNAL_EFIELD|SYMMETRY_GENERATE|RunCASTEP|castep\.mpi|vasp_ncl|vasp_std|vasp_gam)\b/g },
    { kind: "code",     re: /\b[a-z]+_[a-z0-9_]{2,}\b/g }, // snake_case identifiers like elec_energy_tol, spin_orbit_coupling
    // 8. Inline backtick code spans
    { kind: "code",     re: /`[^`\n]+`/g }
  ];

  function loadPersonalDictionary() {
    try {
      if (typeof localStorage === "undefined") return [];
      const raw = localStorage.getItem(PERSONAL_DICT_KEY);
      if (!raw) return [];
      const arr = JSON.parse(raw);
      return Array.isArray(arr) ? arr.map(s => String(s).trim()).filter(Boolean) : [];
    } catch (_) {
      return [];
    }
  }

  function savePersonalDictionary(words) {
    try {
      if (typeof localStorage === "undefined") return;
      const uniq = Array.from(new Set((words || []).map(s => String(s).trim()).filter(Boolean)));
      localStorage.setItem(PERSONAL_DICT_KEY, JSON.stringify(uniq));
    } catch (_) {}
  }

  function addWordToPersonalDictionary(word) {
    const clean = String(word || "").trim();
    if (!clean) return loadPersonalDictionary();
    const cur = loadPersonalDictionary();
    if (!cur.some(w => w.toLowerCase() === clean.toLowerCase())) {
      cur.push(clean);
      savePersonalDictionary(cur);
    }
    return cur;
  }

  function removeWordFromPersonalDictionary(word) {
    const low = String(word || "").trim().toLowerCase();
    const next = loadPersonalDictionary().filter(w => w.toLowerCase() !== low);
    savePersonalDictionary(next);
    return next;
  }

  // Build non-overlapping shielded spans for a text string
  function shieldText(text, opts = {}) {
    const src = String(text || "");
    const rawSpans = [];

    for (const pat of SHIELD_PATTERNS) {
      pat.re.lastIndex = 0;
      let m;
      while ((m = pat.re.exec(src)) !== null) {
        let start = m.index;
        let val = m[0];
        // Trim leading whitespace/paren captured by unit boundary regex
        if (pat.kind === "unit" && /^[\s(]/.test(val)) {
          start += 1;
          val = val.slice(1);
        }
        if (!val) continue;
        if (pat.validate && !pat.validate(val)) continue;
        rawSpans.push({ start, end: start + val.length, kind: pat.kind, text: val });
      }
    }

    // Scan word-like tokens for chemical formulas (e.g. MoSSe, Bi0.5Na0.5TiO3, MoSi2N2P2, Al2O3, Fe3GeTe2)
    if (opts.shieldChemistry !== false) {
      const tokRe = /\b[A-Z][A-Za-z0-9.₀-₉·•\-]{1,35}\b/g;
      let m;
      while ((m = tokRe.exec(src)) !== null) {
        const tok = m[0];
        if (isChemicalFormula(tok)) {
          rawSpans.push({ start: m.index, end: m.index + tok.length, kind: "chemistry", text: tok });
        }
      }
    }

    // Sort by start asc, longer span first on tie, and merge/deduplicate overlaps
    rawSpans.sort((a, b) => (a.start - b.start) || ((b.end - b.start) - (a.end - a.start)));
    const spans = [];
    let lastEnd = -1;
    for (const sp of rawSpans) {
      if (sp.start < lastEnd) continue;
      spans.push(sp);
      lastEnd = sp.end;
    }

    // Produce same-length space-padded masked string (preserves exact 1:1 character offsets!)
    // AND placeholder-masked string for external contextual APIs (Layer 2 LanguageTool in Phase 2)
    const chars = src.split("");
    for (const sp of spans) {
      for (let i = sp.start; i < sp.end; i++) {
        chars[i] = src[i] === "\n" ? "\n" : " ";
      }
    }

    const isOffsetShielded = (s, e) => {
      for (let i = 0; i < spans.length; i++) {
        const sp = spans[i];
        if (sp.end <= s) continue;
        if (sp.start >= e) break;
        return true;
      }
      return false;
    };

    return {
      original: src,
      maskedSameLen: chars.join(""),
      spans,
      isOffsetShielded
    };
  }

  function isStemOrPersonalWord(word, opts = {}) {
    const clean = String(word || "").trim();
    if (!clean) return false;
    const low = clean.toLowerCase();
    if (opts.stemPack !== false && STEM_SET.has(low)) return true;
    if (opts.shieldChemistry !== false && isChemicalFormula(clean)) return true;
    const pDict = opts.personalDict;
    if (pDict && typeof pDict.has === "function" && pDict.has(low)) return true;
    if (Array.isArray(pDict) && pDict.some(w => w.toLowerCase() === low)) return true;
    return false;
  }

  global.ENGLISH_TOKEN_SHIELD = {
    PERSONAL_DICT_KEY,
    STEM_TERMS,
    STEM_SET,
    isChemicalFormula,
    shieldText,
    isStemOrPersonalWord,
    loadPersonalDictionary,
    savePersonalDictionary,
    addWordToPersonalDictionary,
    removeWordFromPersonalDictionary
  };
})(typeof self !== "undefined" ? self : window);
