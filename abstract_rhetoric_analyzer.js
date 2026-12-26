// ============================================================================
// Pro AI Journal Finder — Deep Abstract Phrasing, Rhetoric & Style Analyzer (v370)
// 100% Deterministic Scientific NLP + Editorial Rhetoric Engine (Zero External LLM Keys)
//
// Capabilities:
//   2.1 Sentence-by-Sentence 5-Move Rhetorical Anatomy (Context, Gap, Approach, Results, Impact)
//   2.2 6 Editorial Dimension Diagnostics (0–100 scored with explainable signals)
//   2.3 Style-to-Journal Alignment, Inline Phrase Annotations & House-Style Tailoring Blueprints
// ============================================================================

(function (global) {
  "use strict";

  const MOVE_META = {
    context:  { key: "context",  label: "Broad Context / Grand Challenge",      short: "Context",  color: "#1d4ed8", bg: "#dbeafe", border: "#93c5fd" },
    gap:      { key: "gap",      label: "Knowledge Gap / Bottleneck",           short: "Gap",      color: "#b45309", bg: "#fef3c7", border: "#fcd34d" },
    approach: { key: "approach", label: "Core Approach / Method Innovation",    short: "Approach", color: "#0f766e", bg: "#ccfbf1", border: "#5eead4" },
    results:  { key: "results",  label: "Quantitative Results / Mechanism",     short: "Results",  color: "#15803d", bg: "#dcfce7", border: "#86efac" },
    impact:   { key: "impact",   label: "Broader Conceptual / Tech Impact",     short: "Impact",   color: "#7e22ce", bg: "#f3e8ff", border: "#d8b4fe" }
  };

  const STYLE_FAMILIES = {
    nature_science: {
      key: "nature_science",
      name: "Nature / Science Portfolio",
      short: "Nature / Science",
      examples: "Nature, Nature Materials, Nature Communications, Science Advances",
      wordTarget: "130–165 words",
      maxWords: 165,
      idealMoves: { context: 1, gap: 1, approach: 1, results: 2, impact: 1 },
      idealProfile: { breadth: 84, calibration: 86, quantDensity: 78, activeVoice: 75, lowJargon: 82 },
      template: [
        { move: "context",  title: "Sentence 1 — Broad Grand Challenge (Non-Specialist Accessible)", sample: "Realizing [macroscopic capability / technological goal] in [broad material class] is central to advancing [clean energy / quantum electronics / sustainable computing]." },
        { move: "gap",      title: "Sentence 2 — Sharp Scientific Bottleneck / Tension", sample: "However, [fundamental physical limitation] has prevented [desired regime or performance], leaving [microscopic mechanism] unresolved." },
        { move: "approach", title: "Sentence 3 — Active Discovery Lead ('Here, we...')", sample: "Here, we demonstrate/discover [key concept/system] using [concise high-level method, moving software/functional parameters to Methods]." },
        { move: "results",  title: "Sentences 4–5 — Key Quantitative Discovery + Physical Mechanism", sample: "We find that [mechanism] yields [headline metric with exact units & benchmark], directly verified by [key signature or observable]." },
        { move: "impact",   title: "Sentence 6 — Broad Conceptual Paradigm Shift", sample: "These findings establish a general design principle for [cross-disciplinary frontier], opening routes toward [next-generation applications]." }
      ],
      transitions: [
        "Here, we show / demonstrate / uncover...",
        "However, a central bottleneck remains...",
        "Crucially, this mechanism enables...",
        "Our results establish a general paradigm for..."
      ],
      editorialRule: "Move software names (VASP/CASTEP), k-point meshes, and PBE/cutoff settings out of the abstract; lead with why a reader outside your sub-community should care."
    },
    wiley_advanced: {
      key: "wiley_advanced",
      name: "Wiley Advanced Family",
      short: "Wiley Advanced",
      examples: "Advanced Materials, Adv. Energy Mater., Adv. Funct. Mater., Small",
      wordTarget: "160–210 words",
      maxWords: 210,
      idealMoves: { context: 1, gap: 1, approach: 1, results: 2, impact: 1 },
      idealProfile: { breadth: 72, calibration: 80, quantDensity: 86, activeVoice: 70, lowJargon: 68 },
      template: [
        { move: "context",  title: "Sentence 1 — Functional Materials & Application Context", sample: "[Material class] holds immense promise for [target device / battery / electrocatalyst] due to [intrinsic advantage]." },
        { move: "gap",      title: "Sentence 2 — Performance or Stability Bottleneck", sample: "Nevertheless, [failure mode / sluggish kinetics / dendrite growth] severely restricts [key metric] under operating conditions." },
        { move: "approach", title: "Sentence 3 — Rational Materials Engineering Strategy", sample: "Herein, [material architecture / doping / heterostructure] is rationally engineered via [synthesis / multiscale design] to regulate [target interface/band]." },
        { move: "results",  title: "Sentences 4–5 — Benchmark Metrics + Mechanistic Proof", sample: "Consequently, the engineered [system] delivers [exact benchmark #1 + units], [benchmark #2], and [cycling/stability proof], corroborated by [in-situ/DFT insight]." },
        { move: "impact",   title: "Sentence 6 — Practical & Rational Design Takeaway", sample: "This work provides an actionable engineering strategy toward high-performance [device/application]." }
      ],
      transitions: [
        "Herein, we rationally design / construct...",
        "Nevertheless, practical deployment is hindered by...",
        "As a result, the optimized system achieves [metric]...",
        "This strategy offers a scalable route toward..."
      ],
      editorialRule: "Highlight concrete performance benchmarks (mS/cm, mA/cm², overpotential mV, cycling hours, mobility) alongside clear structure–property mechanistic proof."
    },
    aps_physics: {
      key: "aps_physics",
      name: "APS Physical Review Family",
      short: "APS Physical Review",
      examples: "PRL, PRX, PRB, Phys. Rev. Materials, Phys. Rev. Applied",
      wordTarget: "130–240 words",
      maxWords: 250,
      idealMoves: { context: 1, gap: 1, approach: 1, results: 3, impact: 1 },
      idealProfile: { breadth: 60, calibration: 88, quantDensity: 84, activeVoice: 68, lowJargon: 55 },
      template: [
        { move: "context",  title: "Sentence 1 — Crisp Physical Phenomenon & Symmetry Context", sample: "Broken [inversion/time-reversal] symmetry combined with [spin-orbit / electron-phonon / lattice] coupling governs [emergent physical phase] in [crystal class]." },
        { move: "approach", title: "Sentence 2 — First-Principles / Theoretical Framework", sample: "Using [first-principles calculations / symmetry analysis / effective Hamiltonian / Wannier interpolation], we investigate [physical observables] in [material]." },
        { move: "results",  title: "Sentences 3–5 — Quantitative Dispersion, Coupling & Physical Origin", sample: "We identify [phase transition / splitting magnitude in meV / Berry curvature / formation energy] arising from [orbital hybridization / band inversion], tunable via [strain / electric field]." },
        { move: "impact",   title: "Sentence 6 — Experimental Testability & Physical Significance", sample: "We propose concrete experimental signatures detectable by [ARPES / STS / PFM / transport], establishing [material] as a clean platform for [physical regime]." }
      ],
      transitions: [
        "Using first-principles calculations and symmetry analysis, we...",
        "We show that [microscopic mechanism] gives rise to...",
        "Remarkably, an external [field/strain] drives a transition from...",
        "These predictions can be directly probed via..."
      ],
      editorialRule: "Prioritize rigorous physical mechanisms, symmetry arguments, exact energy scales (meV, eV), and experimentally testable observables over marketing superlatives."
    },
    acs_rsc_materials: {
      key: "acs_rsc_materials",
      name: "ACS / RSC Materials & Chemistry",
      short: "ACS / RSC Materials",
      examples: "ACS Nano, Nano Letters, Chem. Mater., J. Phys. Chem. C, EES, JMCA/C",
      wordTarget: "150–230 words",
      maxWords: 240,
      idealMoves: { context: 1, gap: 1, approach: 1, results: 2, impact: 1 },
      idealProfile: { breadth: 68, calibration: 82, quantDensity: 82, activeVoice: 66, lowJargon: 64 },
      template: [
        { move: "context",  title: "Sentence 1 — Chemical / Materials Significance", sample: "[Material system] offers tunable [electronic / catalytic / ferroelectric] functionality for [chemical or energy application]." },
        { move: "gap",      title: "Sentence 2 — Structure–Property Question", sample: "Yet, how [atomic defects / interfacial charge transfer / surface termination] controls [activity / stability] remains poorly understood." },
        { move: "approach", title: "Sentence 3 — Integrated Chemical / Theoretical Approach", sample: "Here, we combine [first-principles DFT / spectroscopy / synthesis] to elucidate [structure–property correlation] in [specific formula]." },
        { move: "results",  title: "Sentences 4–5 — Quantitative Energetics & Bonding Mechanism", sample: "Quantitative analysis reveals [ΔG_H*, activation barrier eV, band offset, charge transfer], explaining why [design feature] enhances [target property]." },
        { move: "impact",   title: "Sentence 6 — Design Principles for Materials Chemists", sample: "These atomic-scale insights guide the rational chemical design of [next-generation catalysts / oxides / 2D interfaces]." }
      ],
      transitions: [
        "Yet, the atomic-level role of [feature] remains unclear.",
        "Here, we elucidate how [chemical motif] governs...",
        "Charge density and orbital analyses reveal that...",
        "These mechanistic insights guide rational design of..."
      ],
      editorialRule: "Connect atomic/electronic bonding (charge transfer, ΔG, defect thermodynamics, orbital hybridization) directly to measurable chemical or functional performance."
    },
    computational_methods: {
      key: "computational_methods",
      name: "Computational, Theory & Software Journals",
      short: "Computational / DFT",
      examples: "npj Comput. Mater., Comput. Mater. Sci., JCTC, Comput. Phys. Commun., Electronic Structure",
      wordTarget: "150–250 words",
      maxWords: 250,
      idealMoves: { context: 1, gap: 1, approach: 2, results: 2, impact: 1 },
      idealProfile: { breadth: 52, calibration: 84, quantDensity: 84, activeVoice: 62, lowJargon: 45 },
      template: [
        { move: "context",  title: "Sentence 1 — Computational Challenge or Screening Target", sample: "Accurate first-principles prediction of [property / phase stability / transport] in [material family] is essential for accelerating materials discovery." },
        { move: "gap",      title: "Sentence 2 — Methodological Accuracy or Efficiency Gap", sample: "However, standard [functional / workflow] often suffers from [error / computational bottleneck] when treating [SOC / defects / interfaces]." },
        { move: "approach", title: "Sentences 3–4 — Protocol, Validation & Convergence", sample: "We employ [DFT+U / HSE06 / SOC / Wannier / CI-NEB / ML potential] implemented in [CASTEP/VASP/open-source workflow] and benchmark against [experimental or higher-level data]." },
        { move: "results",  title: "Sentence 5 — Quantitative Predictions & Descriptors", sample: "Our calculations yield [quantified descriptors, barriers, band gaps, stability bounds] across [N compositions/strains], uncovering [scaling law]." },
        { move: "impact",   title: "Sentence 6 — Reusability, Screening Database & Design Guidelines", sample: "The resulting [descriptor / dataset / open-source code] provides a transferable framework for high-throughput screening of [material class]." }
      ],
      transitions: [
        "We perform systematic first-principles calculations using...",
        "Benchmarking against experimental values confirms accuracy within...",
        "We identify a physical descriptor linking [A] and [B]...",
        "This validated computational protocol enables rapid screening of..."
      ],
      editorialRule: "Explicitly state convergence/functional validation (e.g., HSE06, SOC, DFT+U, phonon/AIMD stability) and show transferability or quantitative physical descriptors."
    },
    multidisciplinary_oa: {
      key: "multidisciplinary_oa",
      name: "Broad Multidisciplinary / Sound-Science OA",
      short: "Multidisciplinary OA",
      examples: "Scientific Reports, iScience, Heliyon, RSC Advances, ACS Omega, Materials Today Comm.",
      wordTarget: "150–250 words",
      maxWords: 260,
      idealMoves: { context: 1, gap: 1, approach: 1, results: 2, impact: 1 },
      idealProfile: { breadth: 60, calibration: 78, quantDensity: 75, activeVoice: 60, lowJargon: 58 },
      template: [
        { move: "context",  title: "Sentence 1 — Clear Scientific Background", sample: "[Material/phenomenon] is widely investigated for [application] owing to its [key characteristics]." },
        { move: "approach", title: "Sentence 2 — Clear Experimental or Computational Setup", sample: "Here, we investigate [exact research question] in [material] using [clear methods]." },
        { move: "results",  title: "Sentences 3–4 — Specific Quantitative Findings", sample: "Our results show that [modification] modifies [property] from [X] to [Y units] while maintaining [structural/dynamical stability]." },
        { move: "impact",   title: "Sentence 5 — Practical Utility & Conclusions", sample: "These findings clarify [mechanism] and support the development of [practical application]." }
      ],
      transitions: [
        "In this study, we systematically investigate...",
        "Our results confirm that...",
        "Importantly, dynamical and thermal stability analyses verify...",
        "These findings provide useful insights for..."
      ],
      editorialRule: "Emphasize technical rigor, reproducibility, stability checks (phonon/AIMD/error bars), and clear quantitative reporting without overclaiming."
    }
  };

  // ---------- Safe Scientific Sentence Segmentation ----------

  function splitAbstractSentences(text) {
    const clean = String(text || "").replace(/\s+/g, " ").trim();
    if (!clean) return [];
    let rawParts = null;
    if (global.PlagiarismDocParser && typeof global.PlagiarismDocParser.splitScientificSentences === "function") {
      const res = global.PlagiarismDocParser.splitScientificSentences(clean);
      if (Array.isArray(res) && res.length) {
        rawParts = res.map(x => (typeof x === "string" ? x : String(x?.text || ""))).filter(Boolean);
      }
    }
    if (!rawParts) {
      const masked = clean
        .replace(/(\d)\.(\d)/g, "$1\uE005$2")
        .replace(/\b(Fig|Figs|Eq|Eqs|Ref|Refs|Tab|et\s+al|e\.g|i\.e|vs|Dr|Prof|Vol|No|approx|ca)\./gi, m => m.replace(/\./g, "\uE005"));
      rawParts = (masked.match(/[^.!?]+(?:[.!?]+|$)/g) || [masked]).map(s => s.replace(/\uE005/g, ".").trim()).filter(Boolean);
    }
    const out = [];
    let cursor = 0;
    for (const part of rawParts) {
      const idx = clean.indexOf(part, cursor);
      const start = idx >= 0 ? idx : cursor;
      const end = start + part.length;
      out.push({ text: part, start, end });
      cursor = end;
    }
    return out;
  }

  // ---------- 2.1 Rhetorical Move Classifier ----------

  const MOVE_PATTERNS = {
    context: [
      /\b(have attracted|has attracted|have emerged|has emerged|promise superior|plays a vital|plays a crucial|is central to|remain[s]? an? (?:elusive|central|grand|holy grail)|essential for|widely (?:studied|used|investigated)|next-generation|clean energy|modern \w+ technologies|increasing demand)\b/i,
      /\b(attracted (?:extensive|intense|growing|considerable) attention|promising candidates?|emerging class)\b/i
    ],
    gap: [
      /\b(however|nevertheless|nonetheless|yet|still remains?|remains? (?:a |an )?(?:elusive|catastrophic|major|critical|grand|key|unresolved|poorly understood|challenging|bottleneck|challenge|obstacle)|hindered by|limited by|severely restricts?|suffers? from|poorly understood|rarely explored|lack of|bottleneck|trade-off)\b/i
    ],
    approach: [
      /\b(here,?\s+we|herein,?\s+we|in this (?:work|study|paper|letter|article)|we (?:report|present|engineer|synthesize|design|propose|employ|perform|conduct|combine|investigate|explore|develop|introduce)|calculations? (?:were|are) (?:conducted|performed|carried out)|first-principles|density functional theory|\bdft\b|in-situ|operando|aberration-corrected|synchrotron|spectroscopy|spark plasma sintering|monte carlo|wannier)\b/i
    ],
    results: [
      /\b(reveal[s]?|demonstrate[s]?|show[s]?|indicate[s]?|confirm[s]?|uncover[s]?|discover[s]?|yield[s]?|deliver[s]?|exhibit[s]?|achieve[s]?|induce[s]?|lower[s]?|reduce[s]?|enhance[s]?|increase[s]?|shift[s]?|suppress(?:es)?|modulate[s]?|observe[s]?|display[s]?|reaching|exceeding)\b/i,
      /\b\d+(?:\.\d+)?\s*(?:eV|meV|K|°C|%|GPa|MPa|mS\/cm|S\/cm|mA\/cm|Å|nm|μm|um|pm|pC\/m|cm²|cm2|V\/Å|V\/nm|hours?|h\b|ns|ps|fs|THz|cm-1|mV|dec|μB|C\s*=\s*\d|180°)\b/i
    ],
    impact: [
      /\b(our findings|these findings|this work|our results|this study|taken together|in summary|overall)\b.*\b(establish|provide|offer|open|pave|unveil|guide|paradigm|strategy|strategies|design principles?|platform|commercialization|applications?|next-generation|rational design|promising route)\b/i,
      /\b(unveiling a|opening (?:new )?(?:routes|avenues|pathways)|paving the way|rational design strategies|robust structural paradigm|transformative platform|promising for future|device commercialization)\b/i
    ]
  };

  function classifySentenceMove(text, idx, total) {
    const pos = total > 1 ? idx / (total - 1) : 0;
    const scores = { context: 0, gap: 0, approach: 0, results: 0, impact: 0 };

    // Positional priors (natural academic abstract arc)
    if (idx === 0) { scores.context += 2.6; scores.gap += 0.4; }
    if (idx === 1 && total >= 4) { scores.gap += 1.4; scores.approach += 1.0; }
    if (pos >= 0.2 && pos <= 0.55) scores.approach += 1.0;
    if (pos >= 0.35 && pos <= 0.85) scores.results += 1.4;
    if (idx === total - 1 && total >= 3) scores.impact += 2.2;

    for (const [k, pats] of Object.entries(MOVE_PATTERNS)) {
      for (const re of pats) {
        if (re.test(text)) scores[k] += (k === "gap" || k === "impact") ? 3.4 : 2.6;
      }
    }

    // Disambiguate "Here, we discover X (Tc ~ 385 K)" (Approach vs Results)
    if (/^(here|herein),?\s+we\s+(discover|observe|uncover|report|engineer|synthesize|systematically investigate)/i.test(text.trim())) {
      scores.approach += 2.2;
    }
    if (/^(however|nevertheless|nonetheless|yet)\b/i.test(text.trim())) {
      scores.gap += 3.5;
    }
    if (idx === 0 && /\b(remains? an? elusive|bottleneck|challenge)\b/i.test(text)) {
      // First sentence combines grand challenge + gap
      scores.context += 1.5;
    }

    let best = "results";
    let bestVal = -1;
    for (const [k, v] of Object.entries(scores)) {
      if (v > bestVal) { bestVal = v; best = k; }
    }
    return { move: best, scores };
  }

  // ---------- 2.2 Deep 6-Dimension Linguistic & Editorial Diagnostics ----------

  const BROAD_IMPACT_RE = /\b(paradigm|transformative|next-generation|clean energy|quantum computing|spintronics|nonvolatile memory|valleytronics|commercialization|solid-state battery|solid-state batteries|dissipationless|room-temperature|lead-free|environmentally friendly|sustainable|topological|rational design|general strategy|broad|fundamental|universal)\b/gi;
  const GRANULAR_METHOD_RE = /\b(vasp|castep|quantum espresso|wien2k|siesta|gga-pbe|gga|pbe\+u|hse06|lda\+u|k-point|monkhorst-pack|cutoff energy|plane-wave|pseudopotential|paw|ultrasoft|supercell|vacuum layer|wannier90|boltztrap|phonopy|dft-d3|grimme|bader|hirshfeld|mulliken|ci-neb|encut|kpoints)\b/gi;

  const RED_FLAG_PHRASES = [
    {
      re: /\bin this (?:work|paper|study|research),?\s+(?:we\s+)?(?:studied|investigated|conducted|performed|calculated|explored|density functional theory)/gi,
      label: "Weak / Conventional Opening ('In this work...')",
      severity: "warn",
      tierImpact: "Acceptable for specialist/computational journals (Comput. Mater. Sci., Physica B), but reads routine to Nature Portfolio, Science Advances & Advanced Materials editors.",
      suggestion: "Replace with an active discovery lead highlighting the finding itself: e.g., 'Here, we demonstrate that [mechanism] reduces [metric] to [value]...'"
    },
    {
      re: /\b(?:for the first time|first time ever)\b/gi,
      label: "Priority Claim Red Flag ('for the first time')",
      severity: "warn",
      tierImpact: "Top-tier editors (Nature, PRL, ACS) strongly discourage explicit priority boasts and often view them as defensive or unsubstantiated.",
      suggestion: "Remove 'for the first time' and let the concrete scientific novelty and comparison against prior state-of-the-art speak for itself."
    },
    {
      re: /\b(?:novel|unprecedented|dramatically|significantly|remarkably|superior|excellent|outstanding|very good|greatly|effectively)\b/gi,
      label: "Qualitative Superlative / Uncalibrated Adjectives",
      severity: "info",
      tierImpact: "Allowed only when immediately anchored by a quantitative comparison or physical number; unsupported superlatives weaken credibility at APS/Nature/ACS.",
      suggestion: "Verify each superlative is immediately paired with an exact figure (e.g., 'reduces ΔG_H* to −0.06 eV' or '1.34 mS/cm, 3.2× higher than undoped')."
    },
    {
      re: /\b(?:might possibly|could potentially|may perhaps|seems to suggest|appears to indicate|was investigated|were conducted|were performed|were calculated|was studied)\b/gi,
      label: "Passive / Over-Hedged Phrasing",
      severity: "warn",
      tierImpact: "Heavy passive constructions dilute agency and signal incremental reporting rather than decisive scientific findings.",
      suggestion: "Convert to crisp active voice: e.g., 'We calculate...', 'Our DFT+U simulations reveal...', 'Spectroscopy directly confirms...'."
    },
    {
      re: /\b(?:holy grail|breakthrough|game-?changing|revolutionary)\b/gi,
      label: "High-Stakes Hyperbole Check",
      severity: "info",
      tierImpact: "Flagship journals tolerate bold framing ONLY when backed by extraordinary experimental + theoretical proof; otherwise it triggers editorial skepticism.",
      suggestion: "Use restrained, high-precision impact language ('long-standing challenge', 'key barrier') unless presenting a transformative experimental discovery."
    },
    {
      re: /\b(?:implemented in (?:vasp|castep|quantum espresso|wien2k)|within the generalized gradient approximation\s*\(gga-?pbe\)|within the generalized gradient approximation|plane-wave (?:kinetic )?energy cutoff|monkhorst-pack k-point)/gi,
      label: "Methods-Level Technical Jargon in Abstract",
      severity: "warn",
      tierImpact: "Fine for computational journals (Comput. Mater. Sci., JCTC), but Nature / Science / Wiley Advanced / PRL editors expect software & functional parameters in the Methods section.",
      suggestion: "Condense to 'first-principles calculations' or 'density functional theory' in the abstract and relocate VASP/CASTEP/GGA-PBE details to Methods."
    }
  ];

  const ACTIVE_DISCOVERY_RE = /\b(here,?\s+we\s+(?:demonstrate|discover|reveal|uncover|engineer|show|report|elucidate|identify|propose|establish)|herein,?\s+we|we\s+(?:demonstrate|discover|reveal|uncover|show|identify|achieve|observe|find|elucidate)|our\s+(?:findings|calculations|results|measurements|simulations)\s+(?:reveal|demonstrate|uncover|elucidate|show|confirm|establish))\b/gi;
  const PASSIVE_VOICE_RE = /\b(?:was|were|is|are|been|be)\s+(?:investigated|studied|conducted|performed|calculated|analyzed|observed|measured|synthesized|fabricated|obtained|found|used|employed|explored|demonstrated|achieved|reported)\b/gi;
  const QUANT_EVIDENCE_RE = /(?:[-+~≈<>≥≤]?\s*\d+(?:[.,]\d+)?)\s*(?:eV|meV|keV|K\b|°C|°|%|GPa|MPa|kbar|mS\/cm|S\/cm|mA\/cm²|mA\/cm2|mA\s*cm|Å|nm|μm|um|pm|pC\/m|μC\/cm²|cm²\/V|cm2\/V|V\/Å|V\/nm|MV\/cm|hours?|hrs?|h\b|min|ns|ps|fs|THz|GHz|MHz|cm⁻¹|cm-1|mV|dec|μB|mAh\/g|Wh\/kg|W\/mK)|(?:C\s*=\s*\d)|(?:\d+(?:\.\d+)?\s*(?:times|fold|×|x\b))/gi;

  const PHYSICS_DISCOVERY_RE = /\b(topological|berry curvature|chern|quantum anomalous hall|rashba|dresselhaus|spin-orbit|valley|valleytronics|ferromagnet|antiferromagnet|altermagnet|skyrmion|superconduct|band inversion|dirac|weyl|exciton|phonon|domain wall|polarization switching|coercive field|curie temperature|band alignment|spin splitting|symmetry breaking)\b/gi;
  const APPLICATION_PERF_RE = /\b(battery|batteries|solid electrolyte|ionic conductivity|critical current density|cycling|dendrite|overpotential|hydrogen evolution|\bher\b|\boer\b|\bco2rr\b|electrocataly|water splitting|photovoltaic|solar cell|efficiency|transistor|mobility|on\/off ratio|photodetector|sensor|commercialization|device|energy density|power conversion|capacitor|piezoelectric|actuator|transducer)\b/gi;
  const COMP_PROTOCOL_RE = /\b(first-principles|density functional theory|\bdft\b|vasp|castep|quantum espresso|gga|pbe|hse06|dft\+u|wannier|ci-neb|neb|ab initio|aimd|molecular dynamics|monte carlo|high-throughput|interatomic potential|machine learning|formation energy|gibbs free energy|electronic structure|band structure|density of states)\b/gi;
  const SOFTWARE_TOOL_RE = /\b(open-source|software|package|codebase|algorithm|web application|pipeline|automated workflow|python|c\+\+|fortran|post-processing|visualization tool|gui|library|benchmark suite|framework for automating)\b/gi;

  const EXPERIMENTAL_SIGNALS_RE = /\b(in-situ|in situ|operando|synchrotron|xrd|x-ray diffraction|xps|haadf-?stem|stem|hrtem|tem\b|sem\b|afm|pfm|piezoresponse force|sts|stm|scanning tunneling|arpes|raman spectroscopy|photoluminescence|impedance spectroscopy|\beis\b|spark plasma sintering|sintered|epitaxial(?:ly)? grown|cvd[- ]grown|fabricated|synthesized|symmetrical .* cells?|stripping\/plating|transport measurement|electrical cycling|measured experimentally|single crystal growth)\b/gi;
  const EXP_PREDICTION_RE = /\b(testable|observable|measurable|detectable by|probed by|experimental(?:ly)? (?:verifiable|realizable|accessible|feasible|realization|synthesis)|guide[s]? experimental|arpes signature|sts signature)\b/gi;

  const COMMON_KNOWN_ACRONYMS = new Set([
    "2D", "3D", "1D", "0D", "DFT", "DNA", "RNA", "LED", "UV", "IR", "AC", "DC", "AI", "ML", "UI", "API",
    "CPU", "GPU", "STEM", "TEM", "SEM", "XRD", "XPS", "AFM", "STM", "STS", "PFM", "EELS", "NMR", "EIS",
    "VASP", "CASTEP", "PBE", "GGA", "LDA", "HSE", "SOC", "DOS", "PDOS", "COHP", "ELF", "MD", "AIMD", "MC",
    "HER", "OER", "ORR", "CO2RR", "NRR", "CVD", "PVD", "ALD", "MBE", "PLD", "FET", "MOSFET", "CMOS",
    "LED", "OLED", "PCE", "SEI", "CEI", "CCD", "LIB", "ASSB", "SSB", "QAH", "QSH", "SOC", "MAE", "TMD", "TMDs", "BNT", "LLZO", "LLZTO"
  ]);

  function _countMatches(re, str) {
    const m = String(str || "").match(re);
    return m ? m.length : 0;
  }

  function _extractUniqueMatches(re, str) {
    const m = String(str || "").match(re) || [];
    return Array.from(new Set(m.map(x => x.trim())));
  }

  function detectAcronyms(text) {
    // Capture 2-6 uppercase acronyms excluding pure chemical formulas like MoS2, Bi0.5Na0.5TiO3
    const rawMatches = String(text || "").match(/\b[A-Z]{2,6}\b/g) || [];
    const seen = new Map();
    for (const ac of rawMatches) {
      if (/^(II|III|IV|VI|VII|NO|IN|TO|ON|OF|AT|BY|AS|OR|AN|IF|IS|IT|BE|WE)$/.test(ac)) continue;
      seen.set(ac, (seen.get(ac) || 0) + 1);
    }
    const defined = [];
    const undefinedList = [];
    for (const [ac] of seen.entries()) {
      const defRe = new RegExp(`\\(${ac}s?\\)`, "i");
      if (defRe.test(text) || COMMON_KNOWN_ACRONYMS.has(ac)) {
        defined.push(ac);
      } else {
        undefinedList.push(ac);
      }
    }
    return { totalUnique: seen.size, defined, undefinedAcronyms: undefinedList };
  }

  function analyzeAbstractRhetoric(title, abstract) {
    const cleanTitle = String(title || "").trim();
    const cleanAbs = String(abstract || "").trim();
    const combined = `${cleanTitle}. ${cleanAbs}`;
    const words = cleanAbs.split(/\s+/).filter(Boolean);
    const wordCount = words.length;

    const rawSents = splitAbstractSentences(cleanAbs);
    const sentences = rawSents.map((s, idx) => {
      const res = classifySentenceMove(s.text, idx, rawSents.length);
      const sWords = s.text.split(/\s+/).filter(Boolean).length;
      const hasNumbers = QUANT_EVIDENCE_RE.test(s.text);
      QUANT_EVIDENCE_RE.lastIndex = 0;
      return {
        index: idx,
        text: s.text,
        start: s.start,
        end: s.end,
        wordCount: sWords,
        move: res.move,
        moveMeta: MOVE_META[res.move],
        hasNumbers
      };
    });

    // Move distribution & balance
    const moveCounts = { context: 0, gap: 0, approach: 0, results: 0, impact: 0 };
    sentences.forEach(s => { moveCounts[s.move] = (moveCounts[s.move] || 0) + 1; });
    const nSents = Math.max(1, sentences.length);
    const movePcts = {};
    for (const k of Object.keys(moveCounts)) {
      movePcts[k] = Math.round((moveCounts[k] / nSents) * 100);
    }

    // Missing/weak move alerts
    const moveAlerts = [];
    if (wordCount < 65) {
      moveAlerts.push({
        severity: "high",
        title: `Abstract is very brief (${wordCount} words)`,
        detail: "Most top journals expect 130–250 words covering context, bottleneck, approach, quantitative results, and broader impact."
      });
    }
    if (moveCounts.gap === 0 && sentences.length >= 2) {
      moveAlerts.push({
        severity: "warn",
        title: "No explicit knowledge gap / scientific bottleneck detected",
        detail: "Nature Portfolio, Science Advances, and Wiley Advanced editors typically expect a crisp tension/gap ('However...', 'Yet...') in sentences 2–3."
      });
    }
    if (moveCounts.context === 0 && sentences.length >= 2) {
      moveAlerts.push({
        severity: "info",
        title: "Missing broad opening context sentence",
        detail: "Opening directly with methodology narrows readership; add 1 framing sentence explaining why the problem matters beyond specialists."
      });
    }
    if (moveCounts.impact === 0 && sentences.length >= 3) {
      moveAlerts.push({
        severity: "warn",
        title: "No closing broader conceptual / technological impact sentence",
        detail: "Ending on a raw detail misses an opportunity to anchor significance. Close with a concise takeaway establishing design principles or application value."
      });
    }
    if (moveCounts.results === 0 && sentences.length >= 2) {
      moveAlerts.push({
        severity: "high",
        title: "Weak or missing quantitative results statements",
        detail: "State your concrete numerical findings, physical mechanisms, and benchmark comparisons explicitly in the abstract."
      });
    }

    // --- Dimension 1: Conceptual Breadth vs Technical Granularity ---
    const broadHits = _extractUniqueMatches(BROAD_IMPACT_RE, combined);
    const jargonHits = _extractUniqueMatches(GRANULAR_METHOD_RE, cleanAbs);
    const breadthRaw = Math.min(100, 38 + broadHits.length * 11 - jargonHits.length * 9);
    const breadthScore = Math.max(15, Math.min(98, Math.round(breadthRaw)));

    // --- Dimension 2: Claim Calibration & Hedging vs Overclaiming ---
    const activeHits = _countMatches(ACTIVE_DISCOVERY_RE, cleanAbs);
    const passiveHits = _countMatches(PASSIVE_VOICE_RE, cleanAbs);
    const inlineAnnotations = [];
    let redFlagCount = 0;
    let unquantifiedSuperlatives = 0;

    for (const rule of RED_FLAG_PHRASES) {
      rule.re.lastIndex = 0;
      let m;
      while ((m = rule.re.exec(cleanAbs)) !== null) {
        const phrase = m[0];
        const start = m.index;
        const end = start + phrase.length;
        // Find owning sentence
        const sentObj = sentences.find(s => start >= s.start && start < s.end) || sentences[0];
        // For superlatives, only warn if the sentence lacks quantitative evidence!
        if (rule.label.includes("Superlative") && sentObj && sentObj.hasNumbers) {
          continue;
        }
        if (rule.label.includes("Superlative")) unquantifiedSuperlatives++;
        if (rule.severity === "warn") redFlagCount++;
        inlineAnnotations.push({
          id: `ann_${inlineAnnotations.length}`,
          phrase,
          start,
          end,
          sentenceIdx: sentObj ? sentObj.index : 0,
          label: rule.label,
          severity: rule.severity,
          tierImpact: rule.tierImpact,
          suggestion: rule.suggestion
        });
      }
    }
    inlineAnnotations.sort((a, b) => a.start - b.start);

    const calibrationScore = Math.max(
      25,
      Math.min(98, Math.round(74 + activeHits * 8 - redFlagCount * 10 - unquantifiedSuperlatives * 5 - Math.max(0, passiveHits - 1) * 5))
    );

    // --- Dimension 3: Quantitative Evidence Density ---
    const quantTokens = _extractUniqueMatches(QUANT_EVIDENCE_RE, cleanAbs);
    const sentsWithQuant = sentences.filter(s => s.hasNumbers).length;
    const quantScore = Math.max(12, Math.min(98, Math.round(22 + quantTokens.length * 14 + sentsWithQuant * 9)));

    // --- Dimension 4: Methodology vs Phenomenon Framing ---
    const physCnt = _countMatches(PHYSICS_DISCOVERY_RE, combined);
    const appCnt = _countMatches(APPLICATION_PERF_RE, combined);
    const compCnt = _countMatches(COMP_PROTOCOL_RE, combined);
    const softCnt = _countMatches(SOFTWARE_TOOL_RE, combined);
    const frameSum = Math.max(1, physCnt + appCnt + compCnt + softCnt);
    const framingVector = {
      physicsDiscovery: Math.round((physCnt / frameSum) * 100),
      materialApplication: Math.round((appCnt / frameSum) * 100),
      computationalProtocol: Math.round((compCnt / frameSum) * 100),
      softwareTool: Math.round((softCnt / frameSum) * 100)
    };
    let dominantFraming = "Balanced Materials Mechanism";
    if (softCnt >= 2 && framingVector.softwareTool >= 25) dominantFraming = "Scientific Software / Algorithm Tool";
    else if (framingVector.physicsDiscovery >= 42 && physCnt >= 3) dominantFraming = "Fundamental Physical Mechanism";
    else if (framingVector.materialApplication >= 42 && appCnt >= 3) dominantFraming = "Material Performance & Device Application";
    else if (framingVector.computationalProtocol >= 45 && compCnt >= 3) dominantFraming = "Computational / DFT Protocol";
    const framingClarityScore = Math.min(96, Math.max(45, 55 + Math.min(40, (physCnt + appCnt + compCnt) * 4)));

    // --- Dimension 5: Readability, Syntax & Acronym Load ---
    const avgSentLen = sentences.length ? Number((wordCount / sentences.length).toFixed(1)) : 0;
    const voiceTotal = activeHits + passiveHits;
    const activeRatioPct = voiceTotal > 0 ? Math.round((activeHits / voiceTotal) * 100) : (passiveHits === 0 ? 75 : 30);
    const acronyms = detectAcronyms(cleanAbs);
    const firstWords = sentences.map(s => (s.text.split(/\s+/)[0] || "").toLowerCase().replace(/[^a-z]/g, "")).filter(Boolean);
    const uniqueOpeners = new Set(firstWords).size;
    const openerVarietyPct = firstWords.length ? Math.round((uniqueOpeners / firstWords.length) * 100) : 100;

    let syntaxScore = 86;
    if (avgSentLen > 32) syntaxScore -= Math.min(22, Math.round((avgSentLen - 30) * 1.6));
    if (avgSentLen < 12 && wordCount > 20) syntaxScore -= 10;
    if (acronyms.undefinedAcronyms.length > 0) syntaxScore -= Math.min(18, acronyms.undefinedAcronyms.length * 6);
    if (openerVarietyPct < 70) syntaxScore -= 8;
    if (wordCount > 280) syntaxScore -= 10;
    if (wordCount < 70) syntaxScore -= 18;
    syntaxScore = Math.max(25, Math.min(98, syntaxScore));

    // --- Dimension 6: Theory-Only / Experimental-Validation Risk Check ---
    const expSignals = _extractUniqueMatches(EXPERIMENTAL_SIGNALS_RE, combined);
    const compSignals = _extractUniqueMatches(COMP_PROTOCOL_RE, combined);
    const hasExpPrediction = EXP_PREDICTION_RE.test(combined);
    const isPureTheory = compSignals.length >= 1 && expSignals.length === 0;
    const isHybridExpTheory = compSignals.length >= 1 && expSignals.length >= 1;
    const expReadinessScore = isHybridExpTheory
      ? 96
      : (expSignals.length >= 2 ? 92 : (isPureTheory ? (hasExpPrediction ? 64 : 42) : 74));

    const dimensions = [
      {
        key: "breadth",
        label: "Conceptual Breadth vs. Granularity",
        score: breadthScore,
        summary: broadHits.length >= 3 && jargonHits.length <= 1
          ? "Broad disciplinary framing with clean high-level accessibility."
          : (jargonHits.length >= 2
              ? `Heavy specialist/DFT jargon (${jargonHits.slice(0, 3).join(", ")}) — ideal for computational journals, risky for flagships.`
              : "Moderately specialized framing suitable for disciplinary Q1 journals."),
        signals: { broadCount: broadHits.length, jargonCount: jargonHits.length, jargonTerms: jargonHits.slice(0, 6) }
      },
      {
        key: "calibration",
        label: "Claim Calibration & Voice",
        score: calibrationScore,
        summary: `${activeHits} active discovery opener(s), ${passiveHits} passive verb(s), ${redFlagCount} phrasing flag(s).`,
        signals: { activeHits, passiveHits, redFlagCount, unquantifiedSuperlatives }
      },
      {
        key: "quant",
        label: "Quantitative Evidence Density",
        score: quantScore,
        summary: quantTokens.length >= 3
          ? `Strong numerical grounding (${quantTokens.slice(0, 4).join(", ")}).`
          : (quantTokens.length > 0
              ? `Moderate numerical backing (${quantTokens.join(", ")}); add comparative benchmarks where possible.`
              : "Purely qualitative abstract — add concrete physical numbers, energies, or percentage gains."),
        signals: { count: quantTokens.length, tokens: quantTokens.slice(0, 8) }
      },
      {
        key: "framing",
        label: "Methodology vs. Phenomenon Framing",
        score: framingClarityScore,
        summary: `Primary rhetorical identity: ${dominantFraming}.`,
        signals: framingVector
      },
      {
        key: "syntax",
        label: "Readability, Syntax & Acronym Load",
        score: syntaxScore,
        summary: `${wordCount} words · ${avgSentLen} words/sentence · ${activeRatioPct}% active voice · ${acronyms.undefinedAcronyms.length} undefined acronym(s).`,
        signals: { wordCount, avgSentLen, activeRatioPct, openerVarietyPct, undefinedAcronyms: acronyms.undefinedAcronyms }
      },
      {
        key: "theoryRisk",
        label: "Experimental Verification Readiness",
        score: expReadinessScore,
        summary: isHybridExpTheory
          ? `Integrated Theory + Experiment (${expSignals.slice(0, 3).join(", ")}) — passes verification bar across top flagships.`
          : (isPureTheory
              ? (hasExpPrediction
                  ? "Purely theoretical/DFT with testable experimental predictions framed — strong fit for PRL/PRB/npj Comput. Mater."
                  : "Purely theoretical/DFT study without experimental data — high desk-rejection risk at experiment-first flagships (Nature Energy, Joule, Adv. Mater.).")
              : (expSignals.length > 0
                  ? `Experimental evidence detected (${expSignals.slice(0, 3).join(", ")}).`
                  : "Methodology modality not strongly specified.")),
        signals: { isPureTheory, isHybridExpTheory, hasExpPrediction, expSignals: expSignals.slice(0, 5), compSignals: compSignals.slice(0, 5) }
      }
    ];

    // --- 2.3 Style-to-Journal Family Fit Scores ---
    const familyFits = {};
    const lowJargonScore = Math.max(15, 100 - jargonHits.length * 18);

    // Nature / Science
    let nsFit = 0.30 * breadthScore + 0.22 * calibrationScore + 0.18 * quantScore + 0.15 * lowJargonScore + 0.15 * expReadinessScore;
    if (moveCounts.gap === 0) nsFit -= 8;
    if (moveCounts.impact === 0) nsFit -= 7;
    if (wordCount > 210) nsFit -= 10;
    if (isPureTheory && !hasExpPrediction) nsFit -= 14;
    familyFits.nature_science = Math.max(18, Math.min(96, Math.round(nsFit)));

    // Wiley Advanced
    let waFit = 0.22 * breadthScore + 0.25 * quantScore + 0.18 * calibrationScore + 0.20 * expReadinessScore + 0.15 * Math.min(100, 45 + framingVector.materialApplication);
    if (moveCounts.gap === 0) waFit -= 6;
    if (isPureTheory) waFit -= 12;
    familyFits.wiley_advanced = Math.max(22, Math.min(96, Math.round(waFit)));

    // APS Physical Review
    let apsFit = 0.26 * calibrationScore + 0.24 * quantScore + 0.22 * syntaxScore + 0.28 * Math.min(100, 48 + framingVector.physicsDiscovery * 0.9);
    if (isPureTheory) apsFit += 6; // APS warmly welcomes rigorous theory/DFT
    familyFits.aps_physics = Math.max(28, Math.min(97, Math.round(apsFit)));

    // ACS / RSC Materials
    let acsFit = 0.22 * breadthScore + 0.24 * quantScore + 0.22 * calibrationScore + 0.16 * syntaxScore + 0.16 * Math.min(100, 52 + (framingVector.materialApplication + framingVector.physicsDiscovery) * 0.55);
    familyFits.acs_rsc_materials = Math.max(30, Math.min(96, Math.round(acsFit)));

    // Computational / Methods / Software
    let compFit = 0.24 * quantScore + 0.22 * syntaxScore + 0.20 * calibrationScore + 0.34 * Math.min(100, 42 + (framingVector.computationalProtocol + framingVector.softwareTool) * 1.15);
    if (jargonHits.length >= 1) compFit += 5;
    familyFits.computational_methods = Math.max(24, Math.min(97, Math.round(compFit)));

    // Multidisciplinary OA
    let multiFit = 0.28 * syntaxScore + 0.26 * quantScore + 0.24 * calibrationScore + 0.22 * Math.max(60, breadthScore);
    familyFits.multidisciplinary_oa = Math.max(38, Math.min(95, Math.round(multiFit)));

    const rankedFamilies = Object.values(STYLE_FAMILIES)
      .map(f => ({ ...f, fitScore: familyFits[f.key] || 60 }))
      .sort((a, b) => b.fitScore - a.fitScore);

    const overallStyleScore = Math.round(
      dimensions.reduce((acc, d) => acc + d.score, 0) / dimensions.length
    );

    return {
      wordCount,
      sentenceCount: sentences.length,
      sentences,
      moveCounts,
      movePcts,
      moveAlerts,
      dimensions,
      inlineAnnotations,
      framingVector,
      dominantFraming,
      isPureTheory,
      isHybridExpTheory,
      hasExpPrediction,
      expSignals,
      compSignals,
      jargonHits,
      quantTokens,
      acronyms,
      familyFits,
      rankedFamilies,
      bestNaturalFamily: rankedFamilies[0],
      overallStyleScore
    };
  }

  function computeJournalStyleFit(rhetoric, journal) {
    if (!rhetoric || !journal) return 65;
    const fam = journal.styleFamily || "multidisciplinary_oa";
    let fit = rhetoric.familyFits?.[fam] ?? 68;

    // Word limit alignment bonus/penalty
    const limit = journal.abstractWordLimit || 250;
    if (rhetoric.wordCount > limit * 1.25) fit -= 10;
    else if (rhetoric.wordCount > limit * 1.05) fit -= 5;
    else if (rhetoric.wordCount >= 90 && rhetoric.wordCount <= limit) fit += 3;

    // Theory policy compatibility
    if (rhetoric.isPureTheory && journal.theoryPolicy === "Requires Experimental Validation") {
      fit -= 18;
    } else if (rhetoric.isPureTheory && journal.theoryPolicy === "Yes — Core") {
      fit += 4;
    }

    // Editorial emphasis alignment (physics vs application vs methodology)
    const emph = journal.editorialEmphasis || {};
    const fv = rhetoric.framingVector || {};
    if (emph.physics >= 85 && fv.physicsDiscovery >= 35) fit += 4;
    if (emph.application >= 85 && fv.materialApplication >= 35) fit += 4;
    if (emph.methodology >= 85 && (fv.computationalProtocol >= 35 || fv.softwareTool >= 20)) fit += 5;

    return Math.max(15, Math.min(98, Math.round(fit)));
  }

  function getTailoringGuide(rhetoric, familyKey = "nature_science") {
    const fam = STYLE_FAMILIES[familyKey] || STYLE_FAMILIES.nature_science;
    if (!rhetoric) return { family: fam, checklist: [], fitScore: 0 };

    const checklist = [];
    // 1. Word count check
    const wcOk = rhetoric.wordCount >= 100 && rhetoric.wordCount <= fam.maxWords;
    checklist.push({
      pass: wcOk,
      label: `Abstract word count (${rhetoric.wordCount} words vs. target ${fam.wordTarget})`,
      action: rhetoric.wordCount > fam.maxWords
        ? `Trim ~${rhetoric.wordCount - fam.maxWords} words by condensing routine setup details.`
        : (rhetoric.wordCount < 100 ? "Expand with quantitative findings and broader significance." : "Word budget fits house style cleanly.")
    });

    // 2. Knowledge gap check
    const gapOk = (rhetoric.moveCounts.gap || 0) >= 1;
    checklist.push({
      pass: gapOk,
      label: "Explicit scientific bottleneck / knowledge gap",
      action: gapOk
        ? "Clear tension/gap statement detected."
        : "Insert a 'However, ... remains an unresolved barrier' sentence right after your opening context."
    });

    // 3. Quantitative density check
    const quantOk = (rhetoric.quantTokens?.length || 0) >= 2;
    checklist.push({
      pass: quantOk,
      label: `Quantitative benchmarks & units (${rhetoric.quantTokens?.length || 0} detected)`,
      action: quantOk
        ? `Good numerical grounding (${rhetoric.quantTokens.slice(0, 3).join(", ")}).`
        : "Add at least 2–3 concrete numerical values with units (eV, meV, K, %, mS/cm, GPa) to anchor claims."
    });

    // 4. Jargon / granularity check tailored to family
    const needsLowJargon = familyKey === "nature_science" || familyKey === "wiley_advanced";
    const jargonOk = needsLowJargon ? (rhetoric.jargonHits?.length || 0) <= 1 : true;
    checklist.push({
      pass: jargonOk,
      label: needsLowJargon ? "Accessible framing (minimal DFT/software jargon in abstract)" : "Methodological rigor & protocol transparency",
      action: jargonOk
        ? (needsLowJargon ? "Clean conceptual vocabulary suitable for broad editors." : "Explicit DFT/computational detail aligns well with specialist reviewers.")
        : `Relocate granular terms (${rhetoric.jargonHits.slice(0, 3).join(", ")}) from the abstract to Methods.`
    });

    // 5. Theory-only risk check
    const expBarHigh = familyKey === "nature_science" || familyKey === "wiley_advanced";
    const expOk = !expBarHigh || !rhetoric.isPureTheory || rhetoric.hasExpPrediction;
    checklist.push({
      pass: expOk,
      label: expBarHigh ? "Experimental verification or testable prediction" : "Physical mechanism & stability validation",
      action: expOk
        ? (rhetoric.isHybridExpTheory ? "Strong theory + experiment synergy." : "Methodology aligns with target editorial scope.")
        : "Purely theoretical study: add concrete experimental observability (ARPES/STS/transport) or target APS/npj Comput. Mater. first."
    });

    // 6. Closing impact sentence
    const impOk = (rhetoric.moveCounts.impact || 0) >= 1;
    checklist.push({
      pass: impOk,
      label: "Closing broader impact / design-principle sentence",
      action: impOk
        ? "Closing significance statement present."
        : "Add a final sentence stating the general design rule or technological implication unlocked by your results."
    });

    return {
      family: fam,
      fitScore: rhetoric.familyFits?.[fam.key] ?? 65,
      checklist
    };
  }

  global.AbstractRhetoricAnalyzer = {
    MOVE_META,
    STYLE_FAMILIES,
    splitAbstractSentences,
    analyzeAbstractRhetoric,
    computeJournalStyleFit,
    getTailoringGuide
  };
})(window);
