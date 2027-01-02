// ============================================================================
// English Writing Studio — Offline Grammarly-Grade Proofreading Engine & Worker
// Runs inside a Dedicated Web Worker AND can also execute directly on the main
// thread as `window.ENGLISH_PROOFREAD_ENGINE` (zero-latency fallback).
//
// Categories:
//   - correctness (Red)    : spelling, typos, a/an, agreement, confusables, mechanics
//   - clarity     (Blue)   : wordiness, redundancy, long run-on sentences, passive
//   - engagement  (Green)  : weak intensifiers, filler, repetitive starts, CV verbs
//   - delivery    (Purple) : formality/contractions, colloquialisms, hedging (Goals-aware)
//   - consistency (Amber)  : US/UK spelling drift, hyphenation drift, Fig./Figure drift
// ============================================================================

(function (global) {
  "use strict";

  // Load Token Shield when executing inside a Web Worker context
  if (typeof global.ENGLISH_TOKEN_SHIELD === "undefined" && typeof importScripts === "function") {
    try { importScripts("englishTokenShield.js?v=449"); } catch (_) {}
  }

  // --------------------------------------------------------------------------
  // 1. Curated High-Precision Misspelling & Typo Map (instant 100% precision)
  // --------------------------------------------------------------------------
  const COMMON_TYPOS = {
    teh: "the", hte: "the", adn: "and", nad: "and", taht: "that", waht: "what",
    wiht: "with", wtih: "with", fomr: "from", formm: "from", thier: "their",
    recieve: "receive", recieved: "received", recieveing: "receiving",
    acheive: "achieve", acheived: "achieved", beleive: "believe", beleived: "believed",
    seperate: "separate", seperated: "separated", seperately: "separately",
    occured: "occurred", occuring: "occurring", occurence: "occurrence", occurences: "occurrences",
    definately: "definitely", definetly: "definitely", independant: "independent",
    existance: "existence", consistant: "consistent", persistant: "persistent",
    calender: "calendar", accomodate: "accommodate", embarass: "embarrass",
    enviroment: "environment", enviromental: "environmental", goverment: "government",
    managment: "management", developement: "development", measurment: "measurement",
    measurments: "measurements", expeirment: "experiment", experimetal: "experimental",
    expirement: "experiment", calcuation: "calculation", calcuations: "calculations",
    caluclation: "calculation", calcualtion: "calculation", structre: "structure",
    structrue: "structure", structrual: "structural", propertie: "property",
    propeties: "properties", materail: "material", materails: "materials",
    matieral: "material", eletronic: "electronic", electornic: "electronic",
    magetic: "magnetic", magentic: "magnetic", anisotopy: "anisotropy",
    symetry: "symmetry", symetric: "symmetric", asymetric: "asymmetric",
    temperture: "temperature", temprature: "temperature", paramter: "parameter",
    paramters: "parameters", paramater: "parameter", coeficient: "coefficient",
    coeffcient: "coefficient", dependance: "dependence", performace: "performance",
    performane: "performance", significiant: "significant", signficant: "significant",
    signficantly: "significantly", signifcantly: "significantly", resutls: "results",
    reuslts: "results", reslut: "result", anlaysis: "analysis", anaylsis: "analysis",
    analisys: "analysis", comparision: "comparison", comaprison: "comparison",
    conculsion: "conclusion", conlcusion: "conclusion", disscusion: "discussion",
    discusion: "discussion", introdcution: "introduction", introudction: "introduction",
    absract: "abstract", abstarct: "abstract", summery: "summary", refernce: "reference",
    refrence: "reference", refernces: "references", simualtion: "simulation",
    simulaton: "simulation", optmization: "optimization", optimizaton: "optimization",
    convergance: "convergence", covergence: "convergence", interacion: "interaction",
    interation: "interaction", mechansim: "mechanism", mechnism: "mechanism",
    phenomenom: "phenomenon", phenomema: "phenomena", frequecy: "frequency",
    frecuency: "frequency", efficency: "efficiency", effiency: "efficiency",
    stablity: "stability", stabillity: "stability", conductivty: "conductivity",
    conductiviy: "conductivity", polarizaton: "polarization", magnetizaton: "magnetization",
    energys: "energies", differnt: "different", diffrent: "different",
    importnat: "important", impotant: "important", neccessary: "necessary",
    necesary: "necessary", sucessful: "successful", succesful: "successful",
    sucessfully: "successfully", untill: "until", wich: "which", whcih: "which",
    becuase: "because", beacuse: "because", becouse: "because", throug: "through",
    trhough: "through", althought: "although", howver: "however", howeve: "however",
    therefor: "therefore", thereforw: "therefore", furhtermore: "furthermore",
    futhermore: "furthermore", morever: "moreover", additonally: "additionally",
    additonal: "additional", specifc: "specific", specificaly: "specifically",
    approxiamtely: "approximately", approximatly: "approximately", respectivly: "respectively",
    respecively: "respectively", observd: "observed", obseved: "observed",
    demonstate: "demonstrate", demonstated: "demonstrated", demonstares: "demonstrates",
    invesigate: "investigate", invesigated: "investigated", investiagte: "investigate",
    revelas: "reveals", revleas: "reveals", confirmd: "confirmed", comfirmed: "confirmed",
    enhaced: "enhanced", enahnced: "enhanced", decresed: "decreased", incresed: "increased",
    maintian: "maintain", maintianed: "maintained", acheiving: "achieving",
    recomended: "recommended", reccomended: "recommended", writting: "writing",
    grammer: "grammar", speling: "spelling", docuemnt: "document", documnet: "document",
    knowlege: "knowledge", knowldge: "knowledge", langauge: "language",
    arguement: "argument", judgement: "judgment", truely: "truly",
    wierd: "weird", foriegn: "foreign", peice: "piece", freind: "friend",
    buisness: "business", bussiness: "business", adress: "address",
    commitee: "committee", collegue: "colleague", collegues: "colleagues",
    profesional: "professional", oportunity: "opportunity", opprotunity: "opportunity",
    responsiblity: "responsibility", imediately: "immediately", immediatly: "immediately",
    appreciateed: "appreciated", thankyou: "thank you", alot: "a lot",
    irregardless: "regardless", atleast: "at least", infact: "in fact",
    infront: "in front", aswell: "as well", eventhough: "even though"
  };

  // US <-> UK spelling pairs [us, uk]
  const US_UK_PAIRS = [
    ["color", "colour"], ["colors", "colours"], ["colored", "coloured"], ["coloring", "colouring"],
    ["behavior", "behaviour"], ["behaviors", "behaviours"], ["behavioral", "behavioural"],
    ["favor", "favour"], ["favorable", "favourable"], ["favorite", "favourite"],
    ["neighbor", "neighbour"], ["neighbors", "neighbours"], ["neighboring", "neighbouring"],
    ["vapor", "vapour"], ["labor", "labour"], ["honor", "honour"], ["vigor", "vigour"],
    ["center", "centre"], ["centers", "centres"], ["centered", "centred"], ["centering", "centring"],
    ["meter", "metre"], ["meters", "metres"], ["nanometer", "nanometre"], ["micrometer", "micrometre"],
    ["fiber", "fibre"], ["fibers", "fibres"], ["caliber", "calibre"],
    ["analyze", "analyse"], ["analyzes", "analyses"], ["analyzed", "analysed"], ["analyzing", "analysing"],
    ["optimize", "optimise"], ["optimizes", "optimises"], ["optimized", "optimised"], ["optimizing", "optimising"],
    ["optimization", "optimisation"], ["characterize", "characterise"], ["characterized", "characterised"],
    ["characterization", "characterisation"], ["polarize", "polarise"], ["polarized", "polarised"],
    ["polarization", "polarisation"], ["magnetize", "magnetise"], ["magnetized", "magnetised"],
    ["magnetization", "magnetisation"], ["minimize", "minimise"], ["minimized", "minimised"],
    ["minimization", "minimisation"], ["maximize", "maximise"], ["maximized", "maximised"],
    ["summarize", "summarise"], ["summarized", "summarised"], ["synthesize", "synthesise"],
    ["synthesized", "synthesised"], ["utilize", "utilise"], ["utilized", "utilised"],
    ["realize", "realise"], ["realized", "realised"], ["localize", "localise"], ["localized", "localised"],
    ["localization", "localisation"], ["hybridize", "hybridise"], ["hybridization", "hybridisation"],
    ["stabilize", "stabilise"], ["stabilized", "stabilised"], ["organize", "organise"], ["organized", "organised"],
    ["modeling", "modelling"], ["modeled", "modelled"], ["labeling", "labelling"], ["labeled", "labelled"],
    ["traveling", "travelling"], ["canceled", "cancelled"], ["counseling", "counselling"],
    ["defense", "defence"], ["offense", "offence"], ["license", "licence"],
    ["aluminum", "aluminium"], ["gray", "grey"], ["sulfur", "sulphur"], ["sulfide", "sulphide"],
    ["catalog", "catalogue"], ["analog", "analogue"], ["dialog", "dialogue"],
    ["fulfill", "fulfil"], ["enrollment", "enrolment"], ["program", "programme"],
    ["artifact", "artefact"], ["aging", "ageing"], ["acknowledgment", "acknowledgement"],
    ["judgment", "judgement"], ["quantization", "quantisation"], ["quantized", "quantised"]
  ];

  const US_TO_UK = new Map();
  const UK_TO_US = new Map();
  US_UK_PAIRS.forEach(([us, uk]) => { US_TO_UK.set(us, uk); UK_TO_US.set(uk, us); });

  // Phonetic a/an rules
  const AN_EXCEPTIONS_CONSONANT_SOUND = /^(?:uni(?:form|t|ts|versal|verse|versity|que|on|fy|lateral|axial|directional|molecular|cellular|modal|valent)|use(?:d|ful|less|r|rs)?|usag|usal|usual|utensil|utilit|eu(?:rope|ro|ler|tectic|phoria)|one(?:-|$)|once|ubiq|ukulele|uranium|urea|urolog)/i;
  const A_EXCEPTIONS_VOWEL_SOUND = /^(?:hour|hours|hourly|honest|honestly|honesty|honor|honors|honorable|honour|honourable|heir|heirs|heiress|herb(?:al)?$)/i;
  const ACRONYM_VOWEL_SOUND_LETTERS = new Set(["A", "E", "F", "H", "I", "L", "M", "N", "O", "R", "S", "X"]);

  // Contraction expansion map (Delivery / Academic formality)
  const CONTRACTIONS = {
    "don't": "do not", "doesn't": "does not", "didn't": "did not",
    "isn't": "is not", "aren't": "are not", "wasn't": "was not", "weren't": "were not",
    "haven't": "have not", "hasn't": "has not", "hadn't": "had not",
    "won't": "will not", "wouldn't": "would not", "can't": "cannot", "cannot've": "cannot have",
    "couldn't": "could not", "shouldn't": "should not", "mightn't": "might not", "mustn't": "must not",
    "it's": "it is", "that's": "that is", "there's": "there is", "here's": "here is",
    "what's": "what is", "who's": "who is", "let's": "let us",
    "we're": "we are", "they're": "they are", "you're": "you are",
    "we've": "we have", "they've": "they have", "i've": "I have", "you've": "you have",
    "we'll": "we will", "they'll": "they will", "i'll": "I will", "you'll": "you will",
    "we'd": "we would", "they'd": "they would", "i'm": "I am"
  };

  // Wordy & Redundant Clarity Phrases (Blue)
  const CLARITY_RULES = [
    { re: /\bin order to\b/gi, rep: "to", msg: "Wordy infinitive phrase. Simplify 'in order to' to 'to' for crisper flow." },
    { re: /\bdue to the fact that\b/gi, rep: "because", msg: "Wordy causal clause. Replace with 'because'." },
    { re: /\bowing to the fact that\b/gi, rep: "because", msg: "Wordy causal clause. Replace with 'because'." },
    { re: /\bin spite of the fact that\b/gi, rep: "although", msg: "Wordy concessive phrase. Replace with 'although'." },
    { re: /\bdespite the fact that\b/gi, rep: "although", msg: "Wordy concessive phrase. Replace with 'although'." },
    { re: /\ba large number of\b/gi, rep: "numerous", msg: "Wordy quantifier. Use 'many' or 'numerous'." },
    { re: /\ba great deal of\b/gi, rep: "substantial", msg: "Wordy quantifier. Replace with 'substantial' or 'much'." },
    { re: /\bat this point in time\b/gi, rep: "currently", msg: "Wordy time expression. Replace with 'currently' or 'now'." },
    { re: /\bat the present time\b/gi, rep: "currently", msg: "Wordy time expression. Replace with 'currently'." },
    { re: /\bfor the purpose of\b/gi, rep: "for", msg: "Wordy preposition. Simplify to 'for' or 'to'." },
    { re: /\bin the event that\b/gi, rep: "if", msg: "Wordy conditional. Replace with 'if'." },
    { re: /\bit is worth noting that\b/gi, rep: "notably,", msg: "Filler introductory clause. Tighten to 'notably,' or state the finding directly." },
    { re: /\bit should be noted that\b/gi, rep: "notably,", msg: "Filler introductory clause. Tighten to 'notably,' or state directly." },
    { re: /\bin the present study,\s*we\b/gi, rep: "here, we", msg: "Concise academic phrasing: replace 'in the present study, we' with 'here, we'." },
    { re: /\bwith regard to\b/gi, rep: "regarding", msg: "Wordy preposition. Simplify to 'regarding'." },
    { re: /\bwith respect to\b/gi, rep: "regarding", msg: "Consider tightening 'with respect to' to 'regarding' or 'for'." },
    { re: /\bprior to\b/gi, rep: "before", msg: "Simpler phrasing: use 'before' instead of 'prior to'." },
    { re: /\bsubsequent to\b/gi, rep: "after", msg: "Simpler phrasing: use 'after' instead of 'subsequent to'." },
    { re: /\bhas the ability to\b/gi, rep: "can", msg: "Wordy modal phrase. Replace with 'can'." },
    { re: /\bis able to\b/gi, rep: "can", msg: "Wordy modal phrase. Replace with 'can'." },
    { re: /\bare able to\b/gi, rep: "can", msg: "Wordy modal phrase. Replace with 'can'." },
    { re: /\bmake a decision\b/gi, rep: "decide", msg: "Nominalization. Use the direct verb 'decide'." },
    { re: /\bconduct an investigation of\b/gi, rep: "investigate", msg: "Nominalization. Use the direct verb 'investigate'." },
    { re: /\bperform a calculation of\b/gi, rep: "calculate", msg: "Nominalization. Use the direct verb 'calculate'." },
    { re: /\btake into consideration\b/gi, rep: "consider", msg: "Nominalization. Use the direct verb 'consider'." },
    { re: /\bplay an important role in\b/gi, rep: "strongly influence", msg: "Cliché academic phrase. Consider a stronger, more specific verb." },
    // Redundancies
    { re: /\bvery unique\b/gi, rep: "unique", msg: "Redundant modifier: 'unique' is already absolute." },
    { re: /\bcompletely eliminate\b/gi, rep: "eliminate", msg: "Redundant adverb: 'eliminate' already means completely remove." },
    { re: /\bpast history\b/gi, rep: "history", msg: "Redundant phrase: history is already in the past." },
    { re: /\bend result\b/gi, rep: "result", msg: "Redundant phrase: simplify to 'result' or 'outcome'." },
    { re: /\bbasic fundamentals\b/gi, rep: "fundamentals", msg: "Redundant phrase: simplify to 'fundamentals'." },
    { re: /\bfuture plans\b/gi, rep: "plans", msg: "Redundant phrase: plans are inherently for the future." },
    { re: /\bclose proximity\b/gi, rep: "proximity", msg: "Redundant phrase: simplify to 'proximity' or 'near'." },
    { re: /\bexact same\b/gi, rep: "identical", msg: "Redundant informal phrasing: use 'same' or 'identical'." },
    { re: /\bfinal outcome\b/gi, rep: "outcome", msg: "Redundant phrase: simplify to 'outcome'." },
    { re: /\bbrief summary\b/gi, rep: "summary", msg: "Redundant phrase: simplify to 'summary'." },
    { re: /\bcompletely full\b/gi, rep: "full", msg: "Redundant modifier: simplify to 'full'." }
  ];

  // Compound modifier hyphenation before nouns (Correctness / Mechanics)
  const COMPOUND_MODIFIER_RULES = [
    { re: /\bfirst principles (?=(?:calculation|calculations|study|studies|method|methods|approach|dft|simulation|simulations|investigation|modeling|modelling|framework|theory)\b)/gi, rep: "first-principles ", msg: "Hyphenate compound modifier 'first-principles' when modifying a noun." },
    { re: /\btwo dimensional (?=(?:material|materials|crystal|crystals|monolayer|sheet|lattice|system|systems|ferromagnet|semiconductor|limit|model)\b)/gi, rep: "two-dimensional ", msg: "Hyphenate compound modifier 'two-dimensional' before a noun." },
    { re: /\bthree dimensional (?=(?:material|materials|crystal|crystals|bulk|lattice|system|systems|structure|model|surface)\b)/gi, rep: "three-dimensional ", msg: "Hyphenate compound modifier 'three-dimensional' before a noun." },
    { re: /\broom temperature (?=(?:ferromagnetism|ferromagnet|magnetism|stability|operation|application|applications|behavior|behaviour|device|devices|spintronics)\b)/gi, rep: "room-temperature ", msg: "Hyphenate compound modifier 'room-temperature' before a noun." },
    { re: /\bstate of the art (?=(?:method|methods|approach|model|models|performance|device|devices|accuracy|technique|techniques|tool|tools)\b)/gi, rep: "state-of-the-art ", msg: "Hyphenate compound modifier 'state-of-the-art' before a noun." },
    { re: /\bhigh throughput (?=(?:screening|calculation|calculations|workflow|discovery|framework|design)\b)/gi, rep: "high-throughput ", msg: "Hyphenate compound modifier 'high-throughput' before a noun." },
    { re: /\blarge scale (?=(?:simulation|simulations|calculation|calculations|deployment|study|production|application|applications)\b)/gi, rep: "large-scale ", msg: "Hyphenate compound modifier 'large-scale' before a noun." },
    { re: /\bwell known (?=(?:phenomenon|effect|method|model|property|material|approach|fact|result|technique)\b)/gi, rep: "well-known ", msg: "Hyphenate 'well-known' when placed directly before a noun." },
    { re: /\breal time (?=(?:monitoring|analysis|processing|feedback|preview|simulation|tracking|sync|update)\b)/gi, rep: "real-time ", msg: "Hyphenate compound modifier 'real-time' before a noun." }
  ];

  // Engagement weak intensifiers & filler words (Green)
  const ENGAGEMENT_RULES = [
    { re: /\bvery important\b/gi, rep: "crucial", msg: "Replace weak intensifier 'very important' with a stronger word like 'crucial' or 'essential'." },
    { re: /\bvery big\b/gi, rep: "substantial", msg: "Replace 'very big' with a more precise adjective like 'substantial' or 'pronounced'." },
    { re: /\bvery small\b/gi, rep: "minimal", msg: "Replace 'very small' with 'minimal', 'negligible', or 'minute'." },
    { re: /\bvery good\b/gi, rep: "excellent", msg: "Replace 'very good' with 'excellent', 'strong', or 'superior'." },
    { re: /\bvery bad\b/gi, rep: "poor", msg: "Replace 'very bad' with 'poor', 'severe', or 'inadequate'." },
    { re: /\bvery fast\b/gi, rep: "rapid", msg: "Replace 'very fast' with 'rapid' or 'swift'." },
    { re: /\bvery high\b/gi, rep: "pronounced", msg: "Consider replacing 'very high' with 'elevated', 'pronounced', or a quantitative value." },
    { re: /\bvery low\b/gi, rep: "minimal", msg: "Consider replacing 'very low' with 'minimal' or 'negligible'." },
    { re: /\bvery strong\b/gi, rep: "robust", msg: "Consider replacing 'very strong' with 'robust' or 'pronounced'." },
    { re: /\bvery interesting\b/gi, rep: "compelling", msg: "Consider replacing 'very interesting' with 'compelling' or 'notable'." }
  ];

  // Academic / Formal colloquialism rules (Delivery, Purple)
  const ACADEMIC_DELIVERY_RULES = [
    { re: /\ba lot of\b/gi, rep: "numerous", msg: "Informal quantifier in formal/academic prose. Use 'numerous', 'many', or 'substantial'." },
    { re: /\blots of\b/gi, rep: "many", msg: "Informal quantifier. Replace with 'many' or 'numerous'." },
    { re: /\bkind of\b/gi, rep: "somewhat", msg: "Informal hedging phrase. Use 'somewhat' or 'partially' in formal prose." },
    { re: /\bsort of\b/gi, rep: "somewhat", msg: "Informal hedging phrase. Use 'somewhat' or 'moderately'." },
    { re: /\bpretty much\b/gi, rep: "largely", msg: "Colloquial phrasing. Replace with 'largely' or 'essentially'." },
    { re: /\bget better\b/gi, rep: "improve", msg: "Informal verb phrase. Replace with 'improve'." },
    { re: /\bgot better\b/gi, rep: "improved", msg: "Informal verb phrase. Replace with 'improved'." },
    { re: /\bcheck out\b/gi, rep: "examine", msg: "Colloquial phrasal verb. Replace with 'examine' or 'inspect'." },
    { re: /\bfind out\b/gi, rep: "determine", msg: "Consider a more formal academic verb: 'determine' or 'identify'." },
    { re: /\bcome up with\b/gi, rep: "propose", msg: "Colloquial phrasal verb. Replace with 'propose' or 'develop'." },
    { re: /\bfigure out\b/gi, rep: "determine", msg: "Colloquial phrasal verb. Replace with 'determine' or 'elucidate'." },
    { re: /\bpoint out\b/gi, rep: "demonstrate", msg: "Consider replacing 'point out' with 'indicate' or 'demonstrate'." },
    { re: /\bstuff\b/gi, rep: "components", msg: "Vague colloquial noun. Specify the exact subject (e.g., 'components', 'elements', 'factors')." },
    { re: /\bhuge\b/gi, rep: "substantial", msg: "Informal adjective for formal writing. Use 'substantial', 'pronounced', or 'large'." }
  ];

  // Business / CV hedging & weak verb rules (Delivery / Engagement)
  const BUSINESS_HEDGING_RULES = [
    { re: /\bjust wanted to\b/gi, rep: "wanted to", msg: "Filler hedging ('just') weakens direct business communication." },
    { re: /\bsorry to bother you\b/gi, rep: "thank you for your time", msg: "Avoid over-apologetic openings in professional emails; frame positively." },
    { re: /\bI think maybe\b/gi, rep: "I recommend", msg: "Double hedging undermines confidence. State your recommendation clearly." },
    { re: /\bhope this email finds you well\b/gi, rep: "I hope your week is going well", msg: "Overused email cliché; consider a fresher or more direct opening." }
  ];

  const CV_ACTION_RULES = [
    { re: /\bhelped (?=(?:to |build|develop|design|create|manage|lead|improve|implement)\b)/gi, rep: "collaborated to ", msg: "Use a stronger CV action verb (e.g., 'spearheaded', 'engineered', 'accelerated')." },
    { re: /\bworked on\b/gi, rep: "developed", msg: "Replace passive CV phrase 'worked on' with a high-impact verb like 'developed', 'engineered', or 'led'." },
    { re: /\bresponsible for\b/gi, rep: "directed", msg: "Replace 'responsible for' with an active ownership verb like 'led', 'managed', or 'directed'." }
  ];

  // Grammar & Confusables (Correctness, Red)
  const GRAMMAR_RULES = [
    // Subject-verb agreement (high-precision patterns)
    { re: /\b(results|findings|calculations|measurements|experiments|observations|simulations|authors|studies|data|values|curves|spectra|bands)\s+(shows|demonstrates|indicates|reveals|confirms|suggests|proves|exhibits|displays|is|was|has)\b/gi,
      fixFn: (m) => {
        const sub = m[1], verb = m[2], lowV = verb.toLowerCase();
        const map = { is: "are", was: "were", has: "have", shows: "show", demonstrates: "demonstrate", indicates: "indicate", reveals: "reveal", confirms: "confirm", suggests: "suggest", proves: "prove", exhibits: "exhibit", displays: "display" };
        const fixed = matchCase(verb, map[lowV] || verb.replace(/s$/i, ""));
        return `${sub} ${fixed}`;
      },
      msg: "Subject–verb agreement: plural subject requires a plural verb."
    },
    { re: /\b(this study|the study|this work|this paper|the model|the method|the calculation|the simulation|the figure|the table|our analysis|the algorithm)\s+(show|demonstrate|indicate|reveal|confirm|suggest|prove|exhibit|display|are|were|have)\b/gi,
      fixFn: (m) => {
        const sub = m[1], verb = m[2], lowV = verb.toLowerCase();
        const map = { are: "is", were: "was", have: "has", show: "shows", demonstrate: "demonstrates", indicate: "indicates", reveal: "reveals", confirm: "confirms", suggest: "suggests", prove: "proves", exhibit: "exhibits", display: "displays" };
        return `${sub} ${matchCase(verb, map[lowV] || `${verb}s`)}`;
      },
      msg: "Subject–verb agreement: singular subject requires a singular verb."
    },
    { re: /\b(they|we|these|those)\s+(is|was|has|does)\b/gi,
      fixFn: (m) => {
        const map = { is: "are", was: "were", has: "have", does: "do" };
        return `${m[1]} ${matchCase(m[2], map[m[2].toLowerCase()])}`;
      },
      msg: "Subject–verb agreement: use the plural verb form with plural pronoun/determiner."
    },
    { re: /\b(he|she|it)\s+(are|were|have|do)\b(?!\s+(?:not\b|you\b))/gi,
      fixFn: (m) => {
        const map = { are: "is", were: "was", have: "has", do: "does" };
        return `${m[1]} ${matchCase(m[2], map[m[2].toLowerCase()])}`;
      },
      msg: "Subject–verb agreement: third-person singular subject requires a singular verb."
    },
    { re: /\bthere\s+is\s+(?:many|several|numerous|multiple|few|various)\b/gi,
      fixFn: (m) => m[0].replace(/\bis\b/i, (v) => matchCase(v, "are")),
      msg: "Subject–verb agreement: use 'there are' before a plural quantifier."
    },
    // Confusables
    { re: /\b(could|should|would|might|must)\s+of\b/gi,
      fixFn: (m) => `${m[1]} have`,
      msg: "Grammatical error: write 'have' instead of 'of' after modal verbs."
    },
    { re: /\b(more|less|better|worse|higher|lower|greater|smaller|larger|faster|slower|stronger|weaker|older|younger|earlier|later|rather|other)\s+then\b/gi,
      fixFn: (m) => `${m[1]} than`,
      msg: "Confusable word: use 'than' for comparisons, not 'then'."
    },
    { re: /\b(the|a|an|this|that|its|their|our|strong|significant|pronounced|direct|indirect|net|overall|quantum|Hall|Rashba|Zeeman|Stark)\s+affect\b(?=\s+(?:of|on|in|is|was|can|may|from|under|at)\b)/gi,
      fixFn: (m) => `${m[1]} effect`,
      msg: "Confusable word: use the noun 'effect' (outcome/phenomenon) rather than the verb 'affect'."
    },
    { re: /\b(can|will|may|might|could|would|strongly|significantly|directly|adversely|positively|negatively|to)\s+effect\b(?=\s+(?:the|a|an|our|its|their|this|these|performance|stability|anisotropy|magnetism|properties|results|behavior|behaviour)\b)/gi,
      fixFn: (m) => `${m[1]} affect`,
      msg: "Confusable word: use the verb 'affect' (to influence) rather than 'effect'."
    },
    { re: /\bits\s+(?:a|an|the|not|very|clear|important|worth|essential|possible|necessary|well)\b/gi,
      fixFn: (m) => m[0].replace(/^its\b/i, (v) => matchCase(v, "it is")),
      msg: "Missing apostrophe/verb: 'its' is possessive; use 'it is' (or 'it's') here."
    },
    { re: /\btheir\s+(?:is|are|was|were)\b/gi,
      fixFn: (m) => m[0].replace(/^their\b/i, (v) => matchCase(v, "there")),
      msg: "Confusable word: use 'there' before 'is/are/was/were', not possessive 'their'."
    },
    { re: /\bless\s+(?:atoms|electrons|states|bands|points|samples|studies|papers|errors|issues|parameters|layers|iterations|cycles|steps|cases|files|words|sentences)\b/gi,
      fixFn: (m) => m[0].replace(/^less\b/i, (v) => matchCase(v, "fewer")),
      msg: "Countable plural noun: use 'fewer' instead of 'less'."
    },
    { re: /\bfirst-principal\b|\bfirst principal\b/gi,
      rep: "first-principles",
      msg: "Confusable word: scientific calculations are 'first-principles' (fundamental laws), not 'principal'."
    },
    { re: /\b(does|did|do|can|could|will|would|may|might|should|must|to)\s+loose\b/gi,
      fixFn: (m) => `${m[1]} lose`,
      msg: "Confusable word: use the verb 'lose' (misplace/forfeit) rather than the adjective 'loose'."
    },
    { re: /\bwas\s+lead\s+by\b|\bwere\s+lead\s+by\b|\bhas\s+lead\s+to\b|\bhave\s+lead\s+to\b/gi,
      fixFn: (m) => m[0].replace(/\blead\b/i, "led"),
      msg: "Past participle of 'lead' is 'led'."
    },
    { re: /\b(insure)\s+that\b/gi,
      fixFn: (m) => `${matchCase(m[1], "ensure")} that`,
      msg: "Use 'ensure' (make certain) rather than 'insure' (financial insurance)."
    }
  ];

  // Document-wide hyphenation / terminology consistency pairs [canonicalA, variantB, label]
  const CONSISTENCY_PAIRS = [
    { a: /\bfirst-principles\b/gi, b: /\bfirst principles\b/gi, aForm: "first-principles", bForm: "first principles", label: "hyphenation ('first-principles' vs 'first principles')" },
    { a: /\b2D\b/g, b: /\b2-D\b/g, aForm: "2D", bForm: "2-D", label: "dimension notation ('2D' vs '2-D')" },
    { a: /\b3D\b/g, b: /\b3-D\b/g, aForm: "3D", bForm: "3-D", label: "dimension notation ('3D' vs '3-D')" },
    { a: /\bemail\b/gi, b: /\be-mail\b/gi, aForm: "email", bForm: "e-mail", label: "spelling ('email' vs 'e-mail')" },
    { a: /\bband gap\b/gi, b: /\bbandgap\b/gi, aForm: "band gap", bForm: "bandgap", label: "spacing ('band gap' vs 'bandgap')" },
    { a: /\bspin-orbit\b/gi, b: /\bspin orbit\b/gi, aForm: "spin-orbit", bForm: "spin orbit", label: "hyphenation ('spin-orbit' vs 'spin orbit')" },
    { a: /\bnon-collinear\b/gi, b: /\bnoncollinear\b/gi, aForm: "non-collinear", bForm: "noncollinear", label: "hyphenation ('non-collinear' vs 'noncollinear')" },
    { a: /\bon-site\b/gi, b: /\bonsite\b/gi, aForm: "on-site", bForm: "onsite", label: "hyphenation ('on-site' vs 'onsite')" },
    { a: /\bFig\.\s+\d+/g, b: /\bFigure\s+\d+/g, aForm: "Fig.", bForm: "Figure", label: "figure citation style ('Fig.' vs 'Figure')", prefixOnly: true },
    { a: /\bEq\.\s*\(?\d+\)?/g, b: /\bEquation\s*\(?\d+\)?/g, aForm: "Eq.", bForm: "Equation", label: "equation citation style ('Eq.' vs 'Equation')", prefixOnly: true }
  ];

  // Helper: preserve capitalization pattern of original match
  function matchCase(orig, replacement) {
    if (!orig || !replacement) return replacement;
    if (orig === orig.toUpperCase() && orig !== orig.toLowerCase()) return replacement.toUpperCase();
    if (orig[0] === orig[0].toUpperCase() && orig[0] !== orig[0].toLowerCase()) {
      return replacement[0].toUpperCase() + replacement.slice(1);
    }
    return replacement;
  }

  function countSyllables(word) {
    const w = String(word || "").toLowerCase().replace(/[^a-z]/g, "");
    if (!w) return 0;
    if (w.length <= 3) return 1;
    const cleaned = w.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, "").replace(/^y/, "");
    const m = cleaned.match(/[aeiouy]{1,2}/g);
    return Math.max(1, m ? m.length : 1);
  }

  // Detect whether paragraph sits inside a Methods/Computational section (for Academic passive-voice relaxation)
  function isMethodsContext(text, prevHeading = "") {
    const h = String(prevHeading || "").toLowerCase();
    if (/\b(method|methods|methodology|computational|experimental|materials and methods|simulation details|procedure)\b/.test(h)) return true;
    const t = String(text || "").slice(0, 180).toLowerCase();
    if (/^(?:all |the )?(?:first-principles|dft|castep|vasp|computational|experimental|samples|crystals|calculations)\b/.test(t) && /\b(?:were performed|were carried out|were calculated|were synthesized|were measured|were relaxed)\b/.test(t)) {
      return true;
    }
    return false;
  }

  // --------------------------------------------------------------------------
  // 2. Main Proofreading Function (Paragraph-Aware & Global Consistency)
  // --------------------------------------------------------------------------
  function analyzeDocument(blocksOrText, goals = {}, opts = {}) {
    const shieldMod = global.ENGLISH_TOKEN_SHIELD;
    const domain = goals.domain || "academic";          // general | academic | business | technical | creative | cv
    const audience = goals.audience || "knowledgeable"; // general | knowledgeable | expert
    const formality = goals.formality || (domain === "academic" || domain === "cv" ? "formal" : domain === "creative" ? "informal" : "neutral");
    const variant = goals.variant || "auto";            // us | uk | auto
    const stemPack = goals.stemPack !== false;
    const personalDictArr = Array.isArray(opts.personalDict) ? opts.personalDict : [];
    const personalSet = new Set(personalDictArr.map(w => String(w).toLowerCase()));
    const dismissedSet = new Set(Array.isArray(opts.dismissedKeys) ? opts.dismissedKeys : []);

    // Normalize input to array of { id, text, heading }
    const blocks = Array.isArray(blocksOrText)
      ? blocksOrText.map((b, i) => ({
          id: b.id || `p_${i}`,
          text: String(b.text || ""),
          isHeading: Boolean(b.isHeading),
          sectionHeading: String(b.sectionHeading || "")
        }))
      : String(blocksOrText || "").split(/\r?\n\r?\n+/).map((t, i) => ({
          id: `p_${i}`,
          text: t,
          isHeading: false,
          sectionHeading: ""
        }));

    const issues = [];
    let issueSeq = 1;

    // Pass 0: Shield every block and gather global dialect + consistency statistics
    const shieldedBlocks = blocks.map(b => ({
      ...b,
      shield: shieldMod ? shieldMod.shieldText(b.text, { shieldChemistry: stemPack }) : {
        original: b.text, maskedSameLen: b.text, spans: [], isOffsetShielded: () => false
      }
    }));
    const shieldByBlock = new Map(shieldedBlocks.map(sb => [sb.id, sb.shield]));

    const addIssue = (blkId, start, end, origText, replacement, category, ruleId, title, explanation, extra = {}) => {
      if (start < 0 || end <= start) return;
      // Hard zero-false-positive invariant: NEVER emit an issue overlapping any shielded token!
      const blkShield = shieldByBlock.get(blkId);
      if (blkShield && !extra.allowShieldedTail && blkShield.isOffsetShielded(start, end)) return;
      const dKey = `${blkId}|${ruleId}|${origText}|${start}`;
      if (dismissedSet.has(dKey)) return;
      // Avoid duplicate overlapping issue on exact same span & category
      if (issues.some(it => it.blockId === blkId && it.start < end && it.end > start && (it.category === category || it.ruleId === ruleId))) {
        return;
      }
      issues.push({
        id: `iss_${issueSeq++}`,
        dismissKey: dKey,
        blockId: blkId,
        start,
        end,
        original: origText,
        orig: origText,
        replacement: replacement != null ? String(replacement) : null,
        category,   // correctness | clarity | engagement | delivery | consistency
        ruleId,
        title,
        explanation,
        message: explanation,
        safeAutoFix: Boolean(extra.safeAutoFix),
        wordForDict: extra.wordForDict || null,
        consistencyKey: extra.consistencyKey || null
      });
    };

    // Track US vs UK word counts across whole document
    let usCount = 0, ukCount = 0;
    const usHits = [], ukHits = [];
    const wordRe = /\b[A-Za-z]+(?:['’][A-Za-z]+)?\b/g;

    for (const sb of shieldedBlocks) {
      const mText = sb.shield.maskedSameLen;
      wordRe.lastIndex = 0;
      let m;
      while ((m = wordRe.exec(mText)) !== null) {
        const w = m[0], low = w.toLowerCase();
        if (US_TO_UK.has(low)) { usCount++; usHits.push({ blockId: sb.id, start: m.index, end: m.index + w.length, orig: w, target: matchCase(w, US_TO_UK.get(low)) }); }
        else if (UK_TO_US.has(low)) { ukCount++; ukHits.push({ blockId: sb.id, start: m.index, end: m.index + w.length, orig: w, target: matchCase(w, UK_TO_US.get(low)) }); }
      }
    }

    const effectiveVariant = variant === "us" ? "us" : (variant === "uk" ? "uk" : (usCount >= ukCount ? "us" : "uk"));

    const consistencyGroups = [];

    // Emit dialect consistency issues
    if (variant === "us" || (variant === "auto" && usCount > 0 && ukCount > 0 && effectiveVariant === "us")) {
      const beforeLen = issues.length;
      ukHits.forEach(h => {
        addIssue(h.blockId, h.start, h.end, h.orig, h.target, "consistency", "dialect_us_uk",
          "British vs. American English",
          variant === "us"
            ? `Target dialect is American English (US): replace '${h.orig}' with '${h.target}'.`
            : `Document uses American English (${usCount} US vs. ${ukCount} UK terms). Unify '${h.orig}' → '${h.target}'.`,
          { safeAutoFix: true, consistencyKey: "dialect" }
        );
      });
      if (issues.length > beforeLen) {
        consistencyGroups.push({
          key: "dialect",
          label: "US vs. UK English",
          majorityForm: "US English",
          minorityForm: "UK English",
          majorityCount: usCount,
          minorityCount: issues.length - beforeLen,
          canUnifyAll: true
        });
      }
    } else if (variant === "uk" || (variant === "auto" && usCount > 0 && ukCount > 0 && effectiveVariant === "uk")) {
      const beforeLen = issues.length;
      usHits.forEach(h => {
        addIssue(h.blockId, h.start, h.end, h.orig, h.target, "consistency", "dialect_us_uk",
          "American vs. British English",
          variant === "uk"
            ? `Target dialect is British English (UK): replace '${h.orig}' with '${h.target}'.`
            : `Document uses British English (${ukCount} UK vs. ${usCount} US terms). Unify '${h.orig}' → '${h.target}'.`,
          { safeAutoFix: true, consistencyKey: "dialect" }
        );
      });
      if (issues.length > beforeLen) {
        consistencyGroups.push({
          key: "dialect",
          label: "UK vs. US English",
          majorityForm: "UK English",
          minorityForm: "US English",
          majorityCount: ukCount,
          minorityCount: issues.length - beforeLen,
          canUnifyAll: true
        });
      }
    }

    // Document-wide consistency pairs (hyphenation, Fig./Figure, 2D/2-D, etc.)
    for (const cp of CONSISTENCY_PAIRS) {
      const hitsA = [], hitsB = [];
      for (const sb of shieldedBlocks) {
        const txt = sb.shield.maskedSameLen;
        cp.a.lastIndex = 0;
        let m;
        while ((m = cp.a.exec(txt)) !== null) hitsA.push({ blockId: sb.id, start: m.index, end: m.index + m[0].length, orig: m[0] });
        cp.b.lastIndex = 0;
        while ((m = cp.b.exec(txt)) !== null) hitsB.push({ blockId: sb.id, start: m.index, end: m.index + m[0].length, orig: m[0] });
      }
      if (hitsA.length > 0 && hitsB.length > 0) {
        const keepA = hitsA.length >= hitsB.length;
        const minority = keepA ? hitsB : hitsA;
        const majorityForm = keepA ? cp.aForm : cp.bForm;
        const minForm = keepA ? cp.bForm : cp.aForm;
        const beforeLen = issues.length;
        minority.forEach(h => {
          const rep = cp.prefixOnly
            ? h.orig.replace(new RegExp(`^${minForm.replace(".", "\\.")}`, "i"), majorityForm)
            : matchCase(h.orig, majorityForm);
          addIssue(h.blockId, h.start, h.end, h.orig, rep, "consistency", `consist_${cp.aForm}`,
            `Inconsistent ${cp.label}`,
            `Your document uses '${majorityForm}' (${keepA ? hitsA.length : hitsB.length}×) and '${minForm}' (${minority.length}×). Unify to '${majorityForm}'.`,
            { safeAutoFix: true, consistencyKey: cp.aForm }
          );
        });
        if (issues.length > beforeLen) {
          consistencyGroups.push({
            key: cp.aForm,
            label: cp.label,
            majorityForm,
            minorityForm: minForm,
            majorityCount: keepA ? hitsA.length : hitsB.length,
            minorityCount: issues.length - beforeLen,
            canUnifyAll: true
          });
        }
      }
    }

    // Serial (Oxford) comma consistency across document: "A, B, and C" vs "A, B and C"
    const oxfordWith = [], oxfordWithout = [];
    const oxWithRe = /\b([A-Za-z][A-Za-z\-]{1,18}),\s+([A-Za-z][A-Za-z\-]{1,18}),\s+(and|or)\s+([A-Za-z][A-Za-z\-]{1,18})\b/g;
    const oxNoRe = /\b([A-Za-z][A-Za-z\-]{1,18}),\s+([A-Za-z][A-Za-z\-]{1,18})\s+(and|or)\s+([A-Za-z][A-Za-z\-]{1,18})\b/g;
    for (const sb of shieldedBlocks) {
      const txt = sb.shield.maskedSameLen;
      let m;
      oxWithRe.lastIndex = 0;
      while ((m = oxWithRe.exec(txt)) !== null) {
        oxfordWith.push({ blockId: sb.id, start: m.index, end: m.index + m[0].length, orig: m[0], alt: `${m[1]}, ${m[2]} ${m[3]} ${m[4]}` });
      }
      oxNoRe.lastIndex = 0;
      while ((m = oxNoRe.exec(txt)) !== null) {
        oxfordWithout.push({ blockId: sb.id, start: m.index, end: m.index + m[0].length, orig: m[0], alt: `${m[1]}, ${m[2]}, ${m[3]} ${m[4]}` });
      }
    }
    if (oxfordWith.length > 0 && oxfordWithout.length > 0) {
      const preferOxford = oxfordWith.length >= oxfordWithout.length;
      const minList = preferOxford ? oxfordWithout : oxfordWith;
      const beforeLen = issues.length;
      minList.forEach(h => {
        addIssue(h.blockId, h.start, h.end, h.orig, h.alt, "consistency", "oxford_comma",
          "Serial (Oxford) comma inconsistency",
          preferOxford
            ? `Your document predominantly uses the Oxford comma (${oxfordWith.length}× vs ${oxfordWithout.length}×). Add the serial comma for consistency.`
            : `Your document omits the Oxford comma (${oxfordWithout.length}× vs ${oxfordWith.length}×). Remove this serial comma for consistency.`,
          { safeAutoFix: true, consistencyKey: "oxford_comma" }
        );
      });
      if (issues.length > beforeLen) {
        consistencyGroups.push({
          key: "oxford_comma",
          label: "Serial (Oxford) comma",
          majorityForm: preferOxford ? "Oxford comma (A, B, and C)" : "No Oxford comma (A, B and C)",
          minorityForm: preferOxford ? "No Oxford comma" : "Oxford comma",
          majorityCount: preferOxford ? oxfordWith.length : oxfordWithout.length,
          minorityCount: issues.length - beforeLen,
          canUnifyAll: true
        });
      }
    }

    // Undefined Acronym Auditor (Academic & Technical writing — flags acronyms used before definition)
    if (domain === "academic" || domain === "technical") {
      const COMMON_KNOWN_ACRONYMS = new Set([
        "US","UK","EU","UN","ID","OK","AI","IT","TV","AM","PM","PHD","DNA","RNA","ATP","URL","URI","DOI","PDF",
        "HTML","CSS","JSON","XML","CSV","API","CPU","GPU","RAM","SSD","USB","CEO","CTO","MIT","NASA","IEEE",
        "SKKU","VASP","CASTEP","QE","SI","IR","UV","AC","DC","RF","LED","OLED","CMOS","LCD","RGB","NMR","MRI",
        "CT","PET","II","III","IV","VI","VII","VIII","IX","XI","XII","FIG","EQ","REF","NO","VS","ET","AL"
      ]);
      const definedAcronyms = new Set();
      const firstSeenAcronyms = new Map();
      const acrRe = /\b([A-Z]{2,6})\b/g;
      for (const sb of shieldedBlocks) {
        if (sb.isHeading) continue;
        const origTxt = sb.text;
        // Detect parenthetical definitions like "density functional theory (DFT)"
        const defRe = /\(([A-Z]{2,6})\)/g;
        let dm;
        while ((dm = defRe.exec(origTxt)) !== null) {
          definedAcronyms.add(dm[1]);
        }
        acrRe.lastIndex = 0;
        let am;
        while ((am = acrRe.exec(origTxt)) !== null) {
          const acr = am[1];
          if (COMMON_KNOWN_ACRONYMS.has(acr) || definedAcronyms.has(acr)) continue;
          if (sb.shield.isOffsetShielded(am.index, am.index + acr.length)) continue;
          if (shieldMod && shieldMod.isChemicalFormula && shieldMod.isChemicalFormula(acr)) continue;
          if (!firstSeenAcronyms.has(acr)) {
            firstSeenAcronyms.set(acr, { blockId: sb.id, start: am.index, end: am.index + acr.length, orig: acr, count: 1 });
          } else {
            firstSeenAcronyms.get(acr).count++;
          }
        }
      }
      for (const [acr, info] of firstSeenAcronyms.entries()) {
        if (!definedAcronyms.has(acr)) {
          addIssue(info.blockId, info.start, info.end, acr, null, "consistency", "undefined_acronym",
            `Undefined acronym '${acr}'`,
            `The acronym '${acr}' is used without an earlier definition (e.g., "Full Term (${acr})"). Define it at first mention for clarity.`,
            { safeAutoFix: false, consistencyKey: "acronyms" }
          );
        }
      }
    }

    // Track document metrics & tone cues
    let totalWords = 0, totalChars = 0, totalSentences = 0, totalSyllables = 0, passiveCount = 0;
    const sentLengths = [];
    const toneScores = { Analytical: 0, Formal: 0, Confident: 0, Direct: 0, Cautious: 0, Friendly: 0 };
    const contentWordFreq = new Map();
    const STOP_WORDS = new Set(["the","and","for","that","this","with","from","are","was","were","have","has","had","not","but","its","our","their","these","those","which","also","can","may","into","over","such","more","than","been","will","would","could","should","between","using","used","about","after","before","under","where","when","while","both","each","other","some","only","very","most","well","here","there","then","they","them","your","you","all","any","one","two","three","however","therefore","although","because","within","across","through","during","without"]);

    let currentSection = "";

    // Pass 1: Per-Block Deep Proofreading
    for (const sb of shieldedBlocks) {
      if (sb.isHeading) currentSection = sb.text;
      const effSection = sb.sectionHeading || currentSection;
      const orig = sb.text;
      const masked = sb.shield.maskedSameLen;
      totalChars += orig.length;
      if (!orig.trim()) continue;

      const inMethods = domain === "academic" && isMethodsContext(orig, effSection);

      // 1A. Spelling / Curated Typos (Correctness, Red)
      wordRe.lastIndex = 0;
      let wm;
      while ((wm = wordRe.exec(masked)) !== null) {
        const w = wm[0], low = w.toLowerCase();
        totalWords++;
        totalSyllables += countSyllables(w);
        if (low.length >= 4 && !STOP_WORDS.has(low)) {
          contentWordFreq.set(low, (contentWordFreq.get(low) || 0) + 1);
        }

        // Skip shielded/personal/STEM words
        if (shieldMod && shieldMod.isStemOrPersonalWord(w, { stemPack, shieldChemistry: stemPack, personalDict: personalSet })) {
          continue;
        }
        if (COMMON_TYPOS[low]) {
          const rep = matchCase(w, COMMON_TYPOS[low]);
          addIssue(sb.id, wm.index, wm.index + w.length, w, rep, "correctness", "spelling_typo",
            "Possible spelling mistake",
            `'${w}' appears to be misspelled. Did you mean '${rep}'?`,
            { safeAutoFix: true, wordForDict: w }
          );
        }
      }

      // 1B. Doubled words ("the the", "is is", etc.)
      const dupRe = /\b([A-Za-z]{2,})\s+\1\b/gi;
      let dm;
      while ((dm = dupRe.exec(masked)) !== null) {
        const lowW = dm[1].toLowerCase();
        if (lowW === "had" || lowW === "that") continue;
        addIssue(sb.id, dm.index, dm.index + dm[0].length, dm[0], dm[1], "correctness", "doubled_word",
          "Repeated word",
          `The word '${dm[1]}' is repeated consecutively. Remove the duplicate.`,
          { safeAutoFix: true }
        );
      }

      // 1C. Phonetic "a" vs "an" (works across shielded acronyms like "an XRD", "a DFT" by peeking at orig!)
      const artRe = /\b(a|an)\s+([A-Za-z][A-Za-z0-9\-]*)\b/gi;
      let am;
      while ((am = artRe.exec(orig)) !== null) {
        if (sb.shield.isOffsetShielded(am.index, am.index + am[1].length)) continue;
        const art = am[1], artLow = art.toLowerCase();
        const nextW = am[2];
        // Skip single-letter variables like "a z-axis" or "a k-point"
        if (nextW.length === 1 && !/^[AEIOU]$/i.test(nextW)) continue;
        let wantsAn = false;
        // All-caps acronyms (2-6 letters): check phonetic letter sound (XRD -> "ex-ar-dee" -> an, DFT -> "dee-ef-tee" -> a)
        if (/^[A-Z]{2,6}s?$/.test(nextW) && !/^(?:NASA|LASER|RADAR|SCUBA|ASCII|VASP|CASTEP|WANNIER|BAND|DOS|PDOS|SPIN|SLAB|BULK|CELL|ATOM|DATA)$/.test(nextW)) {
          wantsAn = ACRONYM_VOWEL_SOUND_LETTERS.has(nextW[0]);
        } else if (A_EXCEPTIONS_VOWEL_SOUND.test(nextW)) {
          wantsAn = true;
        } else if (AN_EXCEPTIONS_CONSONANT_SOUND.test(nextW)) {
          wantsAn = false;
        } else {
          wantsAn = /^[aeiou]/i.test(nextW);
        }
        if (wantsAn && artLow === "a") {
          const rep = `${matchCase(art, "an")} ${nextW}`;
          addIssue(sb.id, am.index, am.index + am[0].length, am[0], rep, "correctness", "article_a_an",
            "Use 'an' before a vowel sound",
            `'${nextW}' begins with a vowel sound; use 'an' instead of 'a'.`,
            { safeAutoFix: true, allowShieldedTail: true }
          );
        } else if (!wantsAn && artLow === "an") {
          const rep = `${matchCase(art, "a")} ${nextW}`;
          addIssue(sb.id, am.index, am.index + am[0].length, am[0], rep, "correctness", "article_a_an",
            "Use 'a' before a consonant sound",
            `'${nextW}' begins with a consonant sound (like /y/ or /w/); use 'a' instead of 'an'.`,
            { safeAutoFix: true, allowShieldedTail: true }
          );
        }
      }

      // 1D. Core Grammar & Confusables (Correctness, Red)
      for (const r of GRAMMAR_RULES) {
        r.re.lastIndex = 0;
        let gm;
        while ((gm = r.re.exec(masked)) !== null) {
          const rep = r.fixFn ? r.fixFn(gm) : matchCase(gm[0], r.rep);
          if (rep === gm[0]) continue;
          addIssue(sb.id, gm.index, gm.index + gm[0].length, gm[0], rep, "correctness", "grammar_rule",
            "Grammar & usage", r.msg, { safeAutoFix: true }
          );
        }
      }

      // 1E. Compound Modifier Hyphenation (Correctness, Red)
      for (const r of COMPOUND_MODIFIER_RULES) {
        r.re.lastIndex = 0;
        let hm;
        while ((hm = r.re.exec(masked)) !== null) {
          const rep = matchCase(hm[0], r.rep);
          addIssue(sb.id, hm.index, hm.index + hm[0].length, hm[0], rep, "correctness", "compound_hyphen",
            "Compound modifier hyphenation", r.msg, { safeAutoFix: true }
          );
        }
      }

      // 1F. Punctuation & Spacing Mechanics (Correctness, Red — run directly on orig!)
      const spaceBeforePunct = / +([,.;:!?])/g;
      let pm;
      while ((pm = spaceBeforePunct.exec(orig)) !== null) {
        if (sb.shield.isOffsetShielded(pm.index, pm.index + pm[0].length)) continue;
        // Ignore space right after a sentence/equation token if followed by punctuation only when genuine space exists
        addIssue(sb.id, pm.index, pm.index + pm[0].length, pm[0], pm[1], "correctness", "punct_space",
          "Extra space before punctuation",
          `Remove the space before '${pm[1]}'.`,
          { safeAutoFix: true }
        );
      }

      const dblSpaceRe = /(?<=\S)  +(?=\S)/g;
      while ((pm = dblSpaceRe.exec(orig)) !== null) {
        if (sb.shield.isOffsetShielded(pm.index, pm.index + pm[0].length)) continue;
        addIssue(sb.id, pm.index, pm.index + pm[0].length, pm[0], " ", "correctness", "double_space",
          "Multiple consecutive spaces",
          "Replace multiple spaces with a single space.",
          { safeAutoFix: true }
        );
      }

      // 1G. Clarity & Conciseness (Blue)
      if (domain !== "creative") {
        for (const r of CLARITY_RULES) {
          r.re.lastIndex = 0;
          let cm;
          while ((cm = r.re.exec(masked)) !== null) {
            const rep = matchCase(cm[0], r.rep);
            addIssue(sb.id, cm.index, cm.index + cm[0].length, cm[0], rep, "clarity", "clarity_concise",
              "Wordy or redundant phrasing", r.msg, { safeAutoFix: false }
            );
          }
        }
      }

      // 1H. Engagement (Green)
      for (const r of ENGAGEMENT_RULES) {
        r.re.lastIndex = 0;
        let em;
        while ((em = r.re.exec(masked)) !== null) {
          const rep = matchCase(em[0], r.rep);
          addIssue(sb.id, em.index, em.index + em[0].length, em[0], rep, "engagement", "engagement_wordchoice",
            "Stronger vocabulary", r.msg, { safeAutoFix: false }
          );
        }
      }
      if (domain === "cv") {
        for (const r of CV_ACTION_RULES) {
          r.re.lastIndex = 0;
          let cm;
          while ((cm = r.re.exec(masked)) !== null) {
            addIssue(sb.id, cm.index, cm.index + cm[0].length, cm[0], matchCase(cm[0], r.rep), "engagement", "cv_action_verb",
              "Stronger CV action verb", r.msg, { safeAutoFix: false }
            );
          }
        }
      }

      // 1I. Delivery & Formality (Purple — strictly Goals-driven!)
      const enforceFormal = formality === "formal" || domain === "academic" || domain === "cv";
      if (enforceFormal && domain !== "creative") {
        // Flag contractions (e.g., don't -> do not, isn't -> is not)
        const contRe = /\b([A-Za-z]+['’](?:t|s|re|ve|ll|d|m))\b/gi;
        let fm;
        while ((fm = contRe.exec(masked)) !== null) {
          const key = fm[1].toLowerCase().replace("’", "'");
          if (CONTRACTIONS[key]) {
            const rep = matchCase(fm[1], CONTRACTIONS[key]);
            addIssue(sb.id, fm.index, fm.index + fm[0].length, fm[0], rep, "delivery", "formal_contraction",
              "Avoid contraction in formal writing",
              `In ${domain === "academic" ? "Academic & Scientific" : "formal"} writing, expand '${fm[0]}' to '${rep}'.`,
              { safeAutoFix: true }
            );
          }
        }
        // Flag informal colloquialisms
        for (const r of ACADEMIC_DELIVERY_RULES) {
          r.re.lastIndex = 0;
          let dm2;
          while ((dm2 = r.re.exec(masked)) !== null) {
            addIssue(sb.id, dm2.index, dm2.index + dm2[0].length, dm2[0], matchCase(dm2[0], r.rep), "delivery", "formal_colloquial",
              "Informal phrasing", r.msg, { safeAutoFix: false }
            );
          }
        }
      }
      if (domain === "business" || domain === "cv") {
        for (const r of BUSINESS_HEDGING_RULES) {
          r.re.lastIndex = 0;
          let bm;
          while ((bm = r.re.exec(masked)) !== null) {
            addIssue(sb.id, bm.index, bm.index + bm[0].length, bm[0], matchCase(bm[0], r.rep), "delivery", "business_hedging",
              "Directness & confidence", r.msg, { safeAutoFix: false }
            );
          }
        }
      }

      // 1J. Sentence-level analysis: Run-on length, Passive voice (Goals-aware), Repetitive starters, Tone
      const sentRe = /[^.!?\n]+(?:[.!?]+|$)/g;
      let sm;
      const prevStarters = [];
      const maxLen = audience === "expert" ? 44 : (audience === "general" ? 32 : 38);
      while ((sm = sentRe.exec(orig)) !== null) {
        const sTxt = sm[0].trim();
        if (!sTxt || sTxt.length < 4) continue;
        const sWords = (sTxt.match(/\b[A-Za-z0-9\-]+\b/g) || []);
        const wLen = sWords.length;
        if (wLen < 2) continue;
        totalSentences++;
        sentLengths.push(wLen);

        // Long sentence clarity flag
        if (!sb.isHeading && domain !== "creative" && wLen > maxLen) {
          const leadSpan = Math.min(sTxt.length, 48);
          const sStart = sm.index + sm[0].indexOf(sTxt);
          addIssue(sb.id, sStart, sStart + leadSpan, sTxt.slice(0, leadSpan), null, "clarity", "long_sentence",
            `Long sentence (${wLen} words)`,
            `This sentence is ${wLen} words long (recommended ≤ ${maxLen} words for ${audience} readers). Consider splitting it into two clearer sentences.`
          );
        }

        // Passive voice detection
        const passRe = /\b(is|are|was|were|be|been|being)\s+([a-z]+(?:ed|en|shown|found|made|done|given|taken|built|written|known|seen))\b/gi;
        const pMatch = passRe.exec(sTxt);
        if (pMatch) {
          passiveCount++;
          // Relax in Methods section for Academic & Creative domains; flag in CV/Business or non-Methods when active preferred
          const shouldFlagPassive = !inMethods && domain !== "creative" && (domain === "cv" || domain === "business" || (domain === "academic" && /\b(?:it was found|it is shown|is observed by us|were investigated by us)\b/i.test(sTxt)));
          if (shouldFlagPassive) {
            const absStart = sm.index + sm[0].indexOf(sTxt) + pMatch.index;
            addIssue(sb.id, absStart, absStart + pMatch[0].length, pMatch[0], null, "clarity", "passive_voice",
              "Passive voice",
              domain === "academic"
                ? "Consider active voice in Abstract/Results (e.g., 'We observe...' or 'Our calculations reveal...') for stronger impact."
                : "Passive construction weakens directness. Consider rewriting with an active subject."
            );
          }
        }

        // Repetitive sentence starters (3 in a row)
        const firstW = (sWords[0] || "").toLowerCase();
        prevStarters.push(firstW);
        if (prevStarters.length >= 3 && firstW.length >= 2) {
          const n = prevStarters.length;
          if (prevStarters[n - 1] === prevStarters[n - 2] && prevStarters[n - 2] === prevStarters[n - 3]) {
            const sStart = sm.index + sm[0].indexOf(sTxt);
            addIssue(sb.id, sStart, sStart + sWords[0].length, sWords[0], null, "engagement", "repetitive_start",
              "Repetitive sentence opening",
              `Three consecutive sentences start with '${sWords[0]}'. Vary sentence openings to improve rhythm.`
            );
          }
        }

        // Tone signals
        if (/\b(?:demonstrate|reveal|indicate|confirm|investigate|calculate|analyze|analyse|therefore|consequently|furthermore|respectively|significantly)\b/i.test(sTxt)) toneScores.Analytical += 2;
        if (/\b(?:however|moreover|notwithstanding|herein|whereas|thus|hence|consequently|methodology|evaluation)\b/i.test(sTxt)) toneScores.Formal += 2;
        if (/\b(?:clearly|confirm|robust|achieve|deliver|spearhead|exceed|proven|decisive|superior|significantly)\b/i.test(sTxt)) toneScores.Confident += 2;
        if (/\b(?:please|thank|glad|happy|welcome|appreciate|great|wonderful|exciting|hope)\b/i.test(sTxt)) toneScores.Friendly += 2;
        if (/\b(?:may|might|could|suggest|appear|seem|possibly|likely|potentially|tentatively)\b/i.test(sTxt)) toneScores.Cautious += 1.5;
        if (wLen <= 18 && !pMatch) toneScores.Direct += 1.2;
      }
    }

    // Sort issues by block order then character start
    const blkOrder = new Map(blocks.map((b, i) => [b.id, i]));
    issues.sort((a, b) => (blkOrder.get(a.blockId) - blkOrder.get(b.blockId)) || (a.start - b.start));

    // Readability metrics (Flesch Reading Ease & Flesch-Kincaid Grade)
    const safeWords = Math.max(1, totalWords);
    const safeSents = Math.max(1, totalSentences);
    const avgSentLen = totalWords / safeSents;
    const avgSylPerWord = totalSyllables / safeWords;
    const fleschEase = totalWords >= 8
      ? Math.max(0, Math.min(100, 206.835 - 1.015 * avgSentLen - 84.6 * avgSylPerWord))
      : 70;
    const fkGrade = totalWords >= 8
      ? Math.max(1, Math.min(20, 0.39 * avgSentLen + 11.8 * avgSylPerWord - 15.59))
      : 8;
    const passivePct = totalSentences > 0 ? (passiveCount / totalSentences) * 100 : 0;

    // Overall Writing Score (0–100) weighted by severity per 100 words
    const catCounts = { correctness: 0, clarity: 0, engagement: 0, delivery: 0, consistency: 0 };
    issues.forEach(it => { if (catCounts[it.category] != null) catCounts[it.category]++; });
    const normFactor = Math.max(1, totalWords / 100);
    const penalty = (
      catCounts.correctness * 5.2 +
      catCounts.clarity * 2.6 +
      catCounts.delivery * 2.4 +
      catCounts.consistency * 2.8 +
      catCounts.engagement * 1.8
    ) / Math.pow(normFactor, 0.72);
    const score = totalWords === 0 ? 100 : Math.max(18, Math.min(100, Math.round(100 - penalty)));

    // Top 3 detected tones
    const tones = Object.entries(toneScores)
      .filter(([, v]) => v > 0.5)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([k]) => k);
    if (!tones.length && totalWords > 0) tones.push(formality === "formal" ? "Formal" : "Neutral");

    const topWords = [...contentWordFreq.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([word, count]) => ({ word, count }));

    return {
      score,
      issues,
      counts: { total: issues.length, ...catCounts },
      consistencyGroups,
      effectiveVariant,
      tones,
      metrics: {
        words: totalWords,
        chars: totalChars,
        sentences: totalSentences,
        paragraphs: blocks.filter(b => b.text.trim().length > 0).length,
        readingTimeSec: Math.round((totalWords / 225) * 60),
        speakingTimeSec: Math.round((totalWords / 135) * 60),
        avgSentLen: Number(avgSentLen.toFixed(1)),
        fleschEase: Number(fleschEase.toFixed(1)),
        fkGrade: Number(fkGrade.toFixed(1)),
        passivePct: Number(passivePct.toFixed(1)),
        sentLengths,
        topWords
      },
      shieldedSpanCount: shieldedBlocks.reduce((acc, b) => acc + b.shield.spans.length, 0)
    };
  }

  global.ENGLISH_PROOFREAD_ENGINE = {
    analyzeDocument,
    COMMON_TYPOS,
    US_UK_PAIRS
  };

  // Dedicated Web Worker Message Listener
  if (typeof self !== "undefined" && typeof window === "undefined") {
    self.onmessage = function (ev) {
      const msg = ev.data || {};
      const { id, type, blocks, goals, opts } = msg;
      const t0 = (typeof performance !== "undefined" && performance.now) ? performance.now() : Date.now();
      try {
        if (type === "analyze") {
          const result = analyzeDocument(blocks, goals || {}, opts || {});
          const dt = ((typeof performance !== "undefined" && performance.now) ? performance.now() : Date.now()) - t0;
          self.postMessage({ id, ok: true, type, result, elapsedMs: Number(dt.toFixed(2)) });
        } else {
          throw new Error(`Unknown English proofread worker job: ${type}`);
        }
      } catch (err) {
        self.postMessage({ id, ok: false, type, error: err?.message || String(err) });
      }
    };
  }
})(typeof self !== "undefined" ? self : window);
