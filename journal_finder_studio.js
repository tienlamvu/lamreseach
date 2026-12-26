// ============================================================================
// Pro AI Journal Finder Studio — Interactive Orchestrator, Rhetoric Audit,
// Live Evidence Cards, Comparison Matrix, SVG Radar & Decision Scatter (v370)
// 100% Built-In On-Site Browser AI (ONNX Web Worker) + OpenAlex/Crossref Evidence
// Preserves Warm Editorial Academic Amber Theme & Zero-Backdrop-Close Modals
// ============================================================================

(function (global) {
  "use strict";

  const FINDER_STATE = {
    worker: null,
    aiStatus: {
      status: "idle", // "idle" | "loading" | "ready" | "fallback"
      modelId: "Xenova/all-MiniLM-L6-v2",
      backend: "not_loaded",
      progress: 0,
      message: "Built-In Neural AI: Ready (On-Device WebGPU / WASM)"
    },
    runSeq: 0,
    abortCtrl: null,
    analyzing: false,
    title: "",
    abstract: "",
    keywords: "",
    referencesText: "",
    uploadedFileName: "",
    citedDistribution: null,
    rhetoric: null,
    liveEvidence: null,
    neuralScoresById: {},
    detectedConcepts: [],
    allScoredJournals: [],
    filteredJournals: [],
    activeTierTab: "all", // "all" | "flagship" | "sweetspot" | "fast" | "specialist"
    activeTailorFamily: "nature_science",
    selectedAnnotationId: null,
    expandedEvidenceIds: new Set(),
    pinnedJournalIds: [], // 2–6 journals pinned for comparison
    compareSortCol: "match",
    compareSortDir: "desc",
    scatterXAxis: "firstDecisionDays", // "firstDecisionDays" | "acceptanceRate"
    initialized: false
  };
  global.FINDER_STATE = FINDER_STATE;

  function _esc(s) {
    if (typeof escapeHtml === "function") return escapeHtml(s ?? "");
    return String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function _toast(msg, kind = "info") {
    if (typeof showToast === "function") showToast(msg, kind);
  }

  function _getCatalog() {
    return global.JOURNALS_CATALOG || global.JOURNAL_DATABASE || [];
  }

  // ---------- 1. Built-In Browser ONNX Web Worker ----------

  function _ensureWorker() {
    if (FINDER_STATE.worker) return FINDER_STATE.worker;
    const w = new Worker("journal_semantic_worker.js?v=370", { type: "module" });
    w.onmessage = (ev) => {
      const msg = ev.data || {};
      if (msg.type === "AI_STATUS") {
        _updateAiPill(msg);
        return;
      }
      if (msg.type === "PROGRESS") {
        if (msg.runId !== FINDER_STATE.runSeq) return;
        _setStatusStrip(msg.label || "Running Built-In Neural AI…", "loading");
        return;
      }
      if (msg.type === "SCORE_RESULT") {
        if (msg.runId !== FINDER_STATE.runSeq) return;
        FINDER_STATE.neuralScoresById = msg.scoresById || {};
        FINDER_STATE.aiStatus.backend = msg.backend || FINDER_STATE.aiStatus.backend;
        _recomputeAllJournalScores();
        renderJournalFinderOutputs();
        _updateDoneStatusStrip();
        return;
      }
      if (msg.type === "ERROR") {
        console.warn("[JournalSemanticWorker]", msg.error);
      }
    };
    w.onerror = (err) => {
      console.error("[JournalSemanticWorker]", err);
      _updateAiPill({ status: "fallback", backend: "vector_fallback", message: "Built-In AI: Local Vector Mode" });
    };
    FINDER_STATE.worker = w;
    return w;
  }

  function _updateAiPill(patch) {
    Object.assign(FINDER_STATE.aiStatus, patch);
    const pill = document.getElementById("jf-ai-status-pill");
    const st = FINDER_STATE.aiStatus;
    if (!pill) return;
    let cls = "is-idle";
    if (st.status === "ready") cls = "is-ready";
    else if (st.status === "loading") cls = "is-loading";
    else if (st.status === "fallback") cls = "is-warn";
    pill.className = `plag-ai-pill ${cls}`;
    pill.innerHTML = `<span class="plag-ai-dot"></span><span>${_esc(st.message)}</span>`;
  }

  function preloadJournalFinderAI() {
    const w = _ensureWorker();
    w.postMessage({ type: "PRELOAD_AI", modelId: FINDER_STATE.aiStatus.modelId });
  }

  function setJournalFinderModel(modelId) {
    FINDER_STATE.aiStatus.modelId = modelId || "Xenova/all-MiniLM-L6-v2";
    _updateAiPill({
      status: "idle",
      message: `Built-In Neural AI: ${FINDER_STATE.aiStatus.modelId.split("/").pop()} selected`
    });
  }

  function _setStatusStrip(text, state = "ready") {
    const el = document.getElementById("jf-live-status-strip");
    if (!el) return;
    el.style.display = "flex";
    el.className = `jf-status-strip is-${state}`;
    el.innerHTML = `<span>${_esc(text)}</span>`;
  }

  function _updateDoneStatusStrip() {
    const ev = FINDER_STATE.liveEvidence;
    const ai = FINDER_STATE.aiStatus;
    const nNeural = Object.keys(FINDER_STATE.neuralScoresById || {}).length;
    const parts = [
      `Catalog: ${_getCatalog().length} verified journals`,
      `Built-In AI: ${(ai.backend || "ready").toUpperCase()}${nNeural ? ` (${nNeural} profiles scored)` : ""}`
    ];
    if (ev) {
      parts.push(`Live OpenAlex/Crossref: ${ev.totalWorksFetched} recent papers (${ev.matchedCatalogJournals} matched journals)`);
    }
    if (FINDER_STATE.citedDistribution?.totalMatchedCitations) {
      parts.push(`Cited refs matched: ${FINDER_STATE.citedDistribution.totalMatchedCitations}`);
    }
    _setStatusStrip(parts.join(" · "), "ready");
  }

  // ---------- 2. Dynamic Publisher Dropdown & Init ----------

  function initJournalFinderStudio() {
    if (FINDER_STATE.initialized) return;
    FINDER_STATE.initialized = true;

    const cat = _getCatalog();
    const pubSel = document.getElementById("finder-filter-publisher");
    if (pubSel && cat.length) {
      const counts = {};
      cat.forEach(j => { counts[j.publisher] = (counts[j.publisher] || 0) + 1; });
      const sortedPubs = Object.entries(counts).sort((a, b) => b[1] - a[1]);
      pubSel.innerHTML = `<option value="ALL">All Publishers (${cat.length} Verified Journals)</option>` +
        sortedPubs.map(([p, c]) => `<option value="${_esc(p)}">${_esc(p)} (${c})</option>`).join("");
    }

    const subtitleEl = document.getElementById("jf-catalog-count-label");
    if (subtitleEl) {
      subtitleEl.textContent = `${cat.length} verified STEM journals across Nature Portfolio, AAAS, Cell Press, Wiley, ACS, RSC, APS, Elsevier, AIP, IOP, IEEE & Diamond OA`;
    }
    updateAbstractWordCountPro();
  }

  function updateAbstractWordCountPro() {
    const absEl = document.getElementById("finder-abstract-input");
    const badge = document.getElementById("finder-word-count-badge");
    if (!absEl || !badge) return;
    const words = absEl.value.trim().split(/\s+/).filter(Boolean).length;
    if (words === 0) {
      badge.innerHTML = `<span style="color:var(--text-muted);">0 words (120–250 words recommended)</span>`;
    } else if (words < 70) {
      badge.innerHTML = `<span style="color:#b45309; font-weight:700;">${words} words · Brief (expand for accurate flagship scoring)</span>`;
    } else if (words <= 260) {
      badge.innerHTML = `<span style="color:#15803d; font-weight:700;">${words} words · Optimal abstract length</span>`;
    } else {
      badge.innerHTML = `<span style="color:#c2410c; font-weight:700;">${words} words · Above Nature/Science 150-word limit</span>`;
    }
  }

  // ---------- 3. Manuscript File Upload & Reference List Extraction ----------

  async function handleJournalFinderFileUpload(e) {
    const file = e?.target?.files?.[0];
    if (!file) return;
    try {
      _toast(`Extracting Title, Abstract & References from ${file.name}…`, "info");
      const parsed = await JournalLiveEvidenceService.extractManuscriptForJournalFinder(file);
      const tEl = document.getElementById("finder-title-input");
      const aEl = document.getElementById("finder-abstract-input");
      const kEl = document.getElementById("finder-keywords-input");
      const rEl = document.getElementById("finder-refs-input");
      if (tEl && parsed.title) tEl.value = parsed.title;
      if (aEl && parsed.abstract) aEl.value = parsed.abstract;
      if (kEl && parsed.keywords) kEl.value = parsed.keywords;
      if (rEl && parsed.referencesText) {
        rEl.value = parsed.referencesText;
        const det = document.getElementById("jf-refs-details");
        if (det) det.open = true;
      }
      FINDER_STATE.uploadedFileName = parsed.fileName;
      updateAbstractWordCountPro();
      _toast(`✅ Extracted ${parsed.fileName} (${parsed.totalWords.toLocaleString()} words). Running full analysis…`, "success");
      runJournalFinderAnalysisPro();
    } catch (err) {
      _toast(`Could not parse ${file.name}: ${err.message}`, "error");
    } finally {
      if (e?.target) e.target.value = "";
    }
  }

  // ---------- 4. Sample Loaders & Plagiarism Import ----------

  function loadSampleJournalAbstractPro(sampleId) {
    const tEl = document.getElementById("finder-title-input");
    const aEl = document.getElementById("finder-abstract-input");
    const kEl = document.getElementById("finder-keywords-input");
    const rEl = document.getElementById("finder-refs-input");
    if (!tEl || !aEl) return;

    if (sampleId === 1) {
      tEl.value = "First-principles study of 2D MoS2/WS2 van der Waals heterostructures for high-efficiency hydrogen evolution reaction";
      aEl.value = "Two-dimensional transition metal dichalcogenides (TMDs) have attracted extensive attention for clean energy generation and electrocatalytic water splitting. In this work, density functional theory (DFT) calculations within the generalized gradient approximation (GGA-PBE) implemented in VASP were conducted to investigate the electronic, optical, and electrocatalytic properties of vertically stacked MoS2/WS2 van der Waals heterostructures. Interfacial charge transfer and built-in electric fields effectively reduce the Gibbs free energy of hydrogen adsorption (ΔGH*) at the active edge and basal vacancy sites to -0.06 eV. Band structure calculations reveal a direct-to-indirect bandgap transition with type-II band alignment, facilitating rapid electron-hole separation. Furthermore, spin-orbit coupling and biaxial strain engineering modulate the catalytic activity, demonstrating superior HER performance compared to individual monolayers.";
      if (kEl) kEl.value = "2D heterostructure, MoS2/WS2, DFT, hydrogen evolution reaction, strain engineering";
      if (rEl) rEl.value = "[1] Nature Materials 16, 45 (2017).\n[2] ACS Nano 15, 1120 (2021).\n[3] Phys. Rev. B 104, 125410 (2021).\n[4] J. Mater. Chem. A 10, 4420 (2022).\n[5] Comput. Mater. Sci. 210, 111450 (2022).";
    } else if (sampleId === 2) {
      tEl.value = "Defect engineering and ferroelectric domain polarization in lead-free bismuth sodium titanate (Bi0.5Na0.5TiO3) perovskite thin films";
      aEl.value = "Lead-free piezoelectric and ferroelectric perovskite oxides have emerged as environmentally friendly alternatives for modern transducer and memory technologies. However, how intrinsic oxygen vacancies and cation interstitials pin ferroelectric domains under electrical cycling remains poorly understood. Here, we systematically investigate the thermodynamic stability and electronic behavior of oxygen vacancies, bismuth interstitials, and titanium antisite defects in epitaxial Bi0.5Na0.5TiO3 (BNT) thin films using first-principles calculations and aberration-corrected scanning transmission electron microscopy. Defect formation energies reveal that oxygen vacancies preferentially cluster along {100} domain walls, reducing the switching barrier by 34% and tuning dielectric permittivity. In situ piezoresponse force microscopy demonstrates reversible 180° polarization switching with coercive fields reduced to 42 kV/cm over 10^5 cycles. Our findings elucidate the microscopic mechanisms of defect-domain interactions and establish rational design strategies for high-performance lead-free dielectric and piezoelectric applications.";
      if (kEl) kEl.value = "Bi0.5Na0.5TiO3, ferroelectric, oxygen vacancy, perovskite thin film, DFT, STEM";
      if (rEl) rEl.value = "[1] Acta Materialia 224, 117512 (2022).\n[2] J. Eur. Ceram. Soc. 43, 2104 (2023).\n[3] J. Materiomics 9, 445 (2023).\n[4] Phys. Rev. Mater. 6, 084402 (2022).\n[5] Adv. Funct. Mater. 33, 2211042 (2023).";
    } else if (sampleId === 3) {
      tEl.value = "Grain boundary impedance suppression and dendritic lithium propagation mitigation in Ta-doped garnet solid-state electrolytes (Li6.4La3Zr1.4Ta0.6O12)";
      aEl.value = "All-solid-state lithium metal batteries promise superior energy density and intrinsic safety compared to conventional liquid-electrolyte systems. However, rapid dendritic lithium propagation along ceramic grain boundaries remains a catastrophic failure bottleneck. Here, we engineer dense, sub-micron grained Li6.4La3Zr1.4Ta0.6O12 (LLZTO) garnet solid electrolytes via rapid induction spark plasma sintering. In-situ synchrotron X-ray diffraction, electrochemical impedance spectroscopy (EIS), and high-resolution aberration-corrected HAADF-STEM uncover the atomic structure and lithium-ion transport kinetics across grain boundaries. Tantalum substitution lowers the grain-boundary activation energy to 0.28 eV, delivering a room-temperature ionic conductivity of 1.34 mS/cm. Symmetrical Li|LLZTO|Li cells achieve a critical current density (CCD) exceeding 2.4 mA/cm² and stable stripping/plating over 1,200 hours without short-circuiting. In-situ XPS depth profiling reveals an ultra-thin, dynamically self-healing Li-Al alloy interfacial interlayer that suppresses interphase degradation. This work establishes a robust structural paradigm for dendrite-free solid-state battery commercialization.";
      if (kEl) kEl.value = "LLZTO, garnet solid electrolyte, lithium dendrite, solid-state battery, HAADF-STEM";
      if (rEl) rEl.value = "[1] Nature Energy 7, 321 (2022).\n[2] Joule 6, 1520 (2022).\n[3] Energy Environ. Sci. 15, 2410 (2022).\n[4] Energy Storage Mater. 54, 120 (2023).\n[5] Adv. Energy Mater. 13, 2204012 (2023).";
    } else {
      tEl.value = "Room-temperature switchable topological ferromagnetism and quantum anomalous Hall state in 2D Janus van der Waals heterobilayers";
      aEl.value = "Realizing dissipationless quantum transport at room temperature in two-dimensional magnetic semiconductors remains a central grand challenge for fault-tolerant spintronic memory and topological electronics. However, weak exchange coupling and tiny spin-orbit gaps have restricted existing quantum anomalous Hall insulators to cryogenic temperatures below 30 K. Here, we discover robust room-temperature intrinsic ferromagnetism (Curie temperature Tc = 385 K) coupled with a nontrivial topological Chern insulator state (C = 1) in vertically stacked Janus 2D heterobilayers. First-principles relativistic calculations and multiscale Monte Carlo spin simulations demonstrate that broken inversion symmetry and strong spin-orbit coupling yield a massive topological bandgap of 92 meV. Under a perpendicular electric field of 0.35 V/nm, reversible switching between quantum anomalous Hall and normal insulating phases is achieved without altering stoichiometry. Atomic-resolution scanning tunneling spectroscopy (STS) and transport measurements directly observe quantized chiral edge conduction at 300 K, establishing a general platform for room-temperature topological electronics.";
      if (kEl) kEl.value = "quantum anomalous Hall, 2D ferromagnetism, Janus heterobilayer, Berry curvature, Chern insulator";
      if (rEl) rEl.value = "[1] Nature 608, 48 (2022).\n[2] Nature Physics 19, 312 (2023).\n[3] Nature Materials 22, 188 (2023).\n[4] Phys. Rev. Lett. 130, 146401 (2023).\n[5] Nature Communications 14, 5120 (2023).";
    }

    updateAbstractWordCountPro();
    runJournalFinderAnalysisPro();
  }

  function importFromPlagiarismTabPro() {
    const tEl = document.getElementById("finder-title-input");
    const aEl = document.getElementById("finder-abstract-input");
    const rEl = document.getElementById("finder-refs-input");
    if (!tEl || !aEl) return;

    const ms = global.PLAG_STATE?.manuscript;
    let textSource = ms?.fullText || global.currentPlagResults?.fullText || global.currentPlagFile?.text || "";
    if (!textSource || textSource.trim().length < 40) {
      _toast("No manuscript loaded in Plagiarism Check yet. Upload a manuscript there or try a Sample (2D/DFT, Perovskite, LLZO, Flagship).", "warn");
      return;
    }

    if (ms && ms.paragraphs?.length) {
      const titleP = ms.paragraphs.find(p => p.sectionKey === "title") || ms.paragraphs[0];
      const absPs = ms.paragraphs.filter(p => p.sectionKey === "abstract" && !p.isHeading);
      const refPs = ms.paragraphs.filter(p => p.isReference && !p.isHeading);
      tEl.value = (titleP?.text || "").replace(/^#+\s*/, "").slice(0, 200);
      aEl.value = (absPs.length ? absPs.map(p => p.text).join(" ") : ms.paragraphs.slice(1, 5).map(p => p.text).join(" ")).slice(0, 2000);
      if (rEl && refPs.length) rEl.value = refPs.map(p => p.text).join("\n");
    } else {
      const lines = textSource.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
      tEl.value = (lines[0] || "").replace(/^#+\s*/, "").slice(0, 180);
      aEl.value = lines.slice(1, 10).join(" ").slice(0, 1600);
    }

    updateAbstractWordCountPro();
    runJournalFinderAnalysisPro();
  }

  function clearJournalFinderInputsPro() {
    ["finder-title-input", "finder-abstract-input", "finder-keywords-input", "finder-refs-input"].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.value = "";
    });
    FINDER_STATE.title = "";
    FINDER_STATE.abstract = "";
    FINDER_STATE.rhetoric = null;
    FINDER_STATE.liveEvidence = null;
    FINDER_STATE.neuralScoresById = {};
    FINDER_STATE.allScoredJournals = [];
    FINDER_STATE.filteredJournals = [];
    FINDER_STATE.citedDistribution = null;
    FINDER_STATE.selectedAnnotationId = null;

    const initEl = document.getElementById("finder-status-initial");
    const resEl = document.getElementById("finder-analysis-result");
    const listWrap = document.getElementById("finder-results-container");
    const rhetWrap = document.getElementById("jf-rhetoric-panel");
    const statusEl = document.getElementById("jf-live-status-strip");
    if (initEl) initEl.style.display = "block";
    if (resEl) resEl.style.display = "none";
    if (listWrap) listWrap.style.display = "none";
    if (rhetWrap) rhetWrap.style.display = "none";
    if (statusEl) statusEl.style.display = "none";
    updateAbstractWordCountPro();
  }

  // ---------- 5. Multi-Factor Scoring Engine (Built-In AI + OpenAlex + Rhetoric + Scope) ----------

  const CONCEPT_DEFS = [
    { id: "2d-nano", name: "2D Materials & Nanotech", icon: "🔬", re: /\b(2d|two-dimensional|tmd|tmds|mos2|ws2|wse2|mose2|monolayer|bilayer|heterostructure|heterobilayer|janus|mosse|mxene|graphene|van der waals|cvd|nanosheet)\b/i },
    { id: "energy-storage", name: "Solid Electrolytes & Batteries", icon: "🔋", re: /\b(solid electrolyte|battery|batteries|garnet|llzo|llzto|lithium metal|dendrite|all-solid-state|anode|cathode|ionic conductivity|supercapacitor|critical current density)\b/i },
    { id: "physics-condmat", name: "Condensed Matter Physics & DFT", icon: "💻", re: /\b(dft|density functional theory|first-principles|vasp|castep|band structure|topological|ferromagnet|curie|quantum anomalous hall|chern|spin-orbit|rashba|berry curvature|valley|spintronics|superconduct)\b/i },
    { id: "catalysis-chem", name: "Electrocatalysis & Chemistry", icon: "⚡", re: /\b(electrocataly|photocataly|her|oer|water splitting|hydrogen evolution|overpotential|co2rr|tafel|active site|catalysis|gibbs free energy|adsorption)\b/i },
    { id: "perovskite-oxides", name: "Perovskites & Ferroelectrics", icon: "💎", re: /\b(perovskite|ferroelectric|piezoelectric|dielectric|titanate|bnt|bi0\.5na0\.5tio3|domain wall|polarization switching|coercive field|ceramic|oxide)\b/i },
    { id: "software-ai", name: "Scientific Software & Materials AI", icon: "🤖", re: /\b(open-source|software|workflow|high-throughput|machine learning|interatomic potential|graph neural network|materials informatics|algorithm|database)\b/i }
  ];

  function _escRe(s) {
    return String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  function _matchKw(kw, text) {
    if (!kw) return false;
    const k = kw.trim().toLowerCase();
    if (k.length <= 4) return new RegExp("\\b" + _escRe(k) + "\\b", "i").test(text);
    let pat = _escRe(k);
    if (k.endsWith("s")) pat = _escRe(k.slice(0, -1)) + "s?";
    return new RegExp("\\b" + pat, "i").test(text);
  }

  function _recomputeAllJournalScores() {
    const catalog = _getCatalog();
    const title = FINDER_STATE.title;
    const abstract = FINDER_STATE.abstract;
    const keywords = FINDER_STATE.keywords;
    const rhetoric = FINDER_STATE.rhetoric;
    const liveEv = FINDER_STATE.liveEvidence;
    const citedDist = FINDER_STATE.citedDistribution;
    const neuralMap = FINDER_STATE.neuralScoresById || {};

    const combined = `${title} ${keywords} ${abstract}`.toLowerCase();
    const titleLower = title.toLowerCase();
    const wordCount = rhetoric?.wordCount || abstract.split(/\s+/).filter(Boolean).length;
    const isTooShort = wordCount < 35;
    const isBrief = wordCount < 70;

    // Detected disciplines
    const activeDiscs = new Set();
    const concepts = [];
    for (const c of CONCEPT_DEFS) {
      if (c.re.test(combined)) {
        concepts.push(c);
        activeDiscs.add(c.id === "software-ai" ? "physics-condmat" : c.id);
      }
    }
    FINDER_STATE.detectedConcepts = concepts;

    const isPureTheory = Boolean(rhetoric?.isPureTheory);
    const hasExp = Boolean(rhetoric?.expSignals?.length >= 1);
    const hasBreakthrough = /\b(room-temperature|quantum anomalous hall|chern insulator|dissipationless|paradigm|transformative|record|commercialization|grand challenge|self-healing)\b/i.test(combined);
    const qualifiesUltra = !isTooShort && wordCount >= 80 && hasBreakthrough && hasExp && (rhetoric?.quantTokens?.length >= 2);

    const maxLiveCount = liveEv
      ? Math.max(1, ...Object.values(liveEv.byJournalId || {}).map(v => v.count || 0))
      : 1;

    const scored = catalog.map(j => {
      const matchedKeywords = [];
      const titleKeywords = [];
      for (const kw of (j.keywords || [])) {
        if (_matchKw(kw, combined)) {
          matchedKeywords.push(kw);
          if (_matchKw(kw, titleLower)) titleKeywords.push(kw);
        }
      }

      // 1) Lexical + Discipline Scope Score (0–100)
      const jDisc = j.discipline || "multidisciplinary";
      const jSec = j.secondaryDisciplines || [];
      let discAlign = 0;
      if (activeDiscs.has(jDisc)) discAlign = 44;
      else if (jSec.some(d => activeDiscs.has(d))) discAlign = 32;
      else if (jDisc === "multidisciplinary") discAlign = 24;
      else discAlign = 8;

      const kwAlign = Math.min(44, matchedKeywords.length * 6.5 + titleKeywords.length * 4.5);
      const citedCnt = citedDist?.countsByJournalId?.[j.id] || 0;
      const citeBonus = Math.min(14, citedCnt * 5);

      let scopeFit = Math.min(98, Math.round(discAlign + kwAlign + citeBonus));
      if (isTooShort) scopeFit = Math.round(scopeFit * 0.4);
      else if (isBrief) scopeFit = Math.round(scopeFit * 0.72);

      // Review-only journal guard for original research manuscripts
      const isReviewJournal = /\b(reviews?|accounts of|progress in|current opinion)\b/i.test(j.name) && !/\b(physical review|national science review|nanotechnology reviews)\b/i.test(j.name);
      const isReviewMs = /\b(review|comprehensive review|perspective|roadmap|survey of recent|overview of recent)\b/i.test(`${title} ${abstract.slice(0, 260)}`);
      let reviewOnlyMismatch = false;
      if (isReviewJournal && !isReviewMs) {
        scopeFit = Math.max(12, scopeFit - 32);
        reviewOnlyMismatch = true;
      }

      // Theory-only compatibility penalty on scopeFit
      let theoryWarning = "";
      if (reviewOnlyMismatch) {
        theoryWarning = "Review-only journal — original research articles are desk-rejected unless submitted as a comprehensive review.";
      } else if (isPureTheory && j.theoryPolicy === "Requires Experimental Validation") {
        scopeFit = Math.max(14, scopeFit - 28);
        theoryWarning = "Editorial scope strictly expects experimental validation; pure DFT/theory faces high desk rejection.";
      } else if (isPureTheory && j.theoryPolicy === "Yes — High Bar" && !rhetoric?.hasExpPrediction) {
        scopeFit = Math.max(20, scopeFit - 12);
        theoryWarning = "Accepts theory only with exceptional novelty & explicit experimental testability.";
      } else if (isPureTheory && j.theoryPolicy === "Yes — Core") {
        scopeFit = Math.min(98, scopeFit + 5);
      }

      // 2) Built-In Neural AI Semantic Topic Score (0–100)
      const neuralHit = neuralMap[j.id];
      const semanticTopic = neuralHit ? neuralHit.semanticPct : Math.min(94, Math.max(18, Math.round(scopeFit * 0.88 + 6)));

      // 3) Live OpenAlex / Crossref Empirical Overlap Score (0–100)
      const liveBucket = liveEv?.byJournalId?.[j.id] || null;
      const liveMatchCount = liveBucket ? liveBucket.count : 0;
      let liveLitScore = 0;
      if (liveMatchCount > 0) {
        liveLitScore = Math.min(99, Math.round(52 + (liveMatchCount / maxLiveCount) * 44));
      } else if (citedCnt > 0) {
        liveLitScore = Math.min(82, 42 + citedCnt * 12);
      } else {
        // Neutral baseline derived from discipline fit so unscanned/niche journals aren't crushed when API returns 50 works
        liveLitScore = Math.min(58, Math.round(scopeFit * 0.55));
      }

      // 4) Abstract Style & Phrasing Fit (0–100)
      const styleFit = global.AbstractRhetoricAnalyzer
        ? AbstractRhetoricAnalyzer.computeJournalStyleFit(rhetoric, j)
        : 70;

      // Composite Weighted Match Score (Transparent 4-factor fusion!)
      const hasLiveSignal = liveMatchCount > 0 || citedCnt > 0;
      let rawMatch = hasLiveSignal
        ? (0.36 * semanticTopic + 0.24 * liveLitScore + 0.18 * styleFit + 0.22 * scopeFit)
        : (0.44 * semanticTopic + 0.10 * liveLitScore + 0.20 * styleFit + 0.26 * scopeFit);

      // Editorial Tier Gatekeepers & Desk-Rejection Risk Calibration
      const tier = j.editorialTier || "COMMUNITY_CORE";
      let deskRejectRisk = "MODERATE";
      let deskRejectPercent = j.deskRejectBase || 40;
      let rationale = "";

      if (reviewOnlyMismatch) {
        rawMatch = Math.min(42, rawMatch * 0.56);
        deskRejectRisk = "HIGH";
        deskRejectPercent = 92;
        rationale = theoryWarning;
      } else if (tier === "FLAGSHIP_ULTRA") {
        if (!qualifiesUltra) {
          rawMatch = Math.min(34, rawMatch * 0.42);
          deskRejectRisk = "EXTREME";
          deskRejectPercent = 96;
          rationale = isPureTheory
            ? `Extreme Desk-Rejection Risk (96%): ${j.name} demands cross-disciplinary paradigm shifts backed by definitive experimental proof.`
            : `Extreme Desk-Rejection Risk (96%): ${j.name} screens out >90% of submissions lacking transformative cross-disciplinary breakthroughs.`;
        } else {
          rawMatch = Math.min(92, rawMatch * 1.06);
          deskRejectRisk = "HIGH";
          deskRejectPercent = 82;
          rationale = `Strong Conceptual Breakthrough Signal: Broad significance, quantitative milestones, and theory-experiment synergy align with ${j.name}'s editorial bar.`;
        }
      } else if (tier === "PREMIER_DISCIPLINE") {
        if (isTooShort || (isPureTheory && j.theoryPolicy === "Requires Experimental Validation")) {
          rawMatch = Math.min(44, rawMatch * 0.62);
          deskRejectRisk = "HIGH";
          deskRejectPercent = 84;
          rationale = theoryWarning || `High Desk-Reject Risk: ${j.name} requires comprehensive experimental depth and quantitative benchmarking.`;
        } else if (scopeFit >= 56 && semanticTopic >= 55) {
          rawMatch = Math.min(95, rawMatch * 1.04);
          deskRejectRisk = isPureTheory ? "MODERATE" : "LOW";
          deskRejectPercent = isPureTheory ? 48 : 26;
          rationale = `Elite Discipline Match: High alignment across ${matchedKeywords.slice(0, 3).join(", ") || j.discipline}${liveMatchCount ? ` (${liveMatchCount} similar recent papers published here)` : ""}.`;
        } else {
          rawMatch *= 0.78;
          deskRejectRisk = "MODERATE";
          deskRejectPercent = 62;
          rationale = `Premier journal; topical focus partially overlaps ${j.name}'s core aims.`;
        }
      } else if (tier === "SPECIALIZED_HIGH") {
        if (scopeFit >= 52) {
          rawMatch = Math.min(96, rawMatch * 1.05);
          deskRejectRisk = (isPureTheory && j.theoryPolicy === "Requires Experimental Validation") ? "HIGH" : "LOW";
          deskRejectPercent = deskRejectRisk === "HIGH" ? 72 : 18;
          rationale = theoryWarning || `Optimal Sweet-Spot Fit: Strong topical and rhetorical fit for ${j.name}${liveMatchCount ? ` — confirmed by ${liveMatchCount} recent matching papers` : ""}${citedCnt ? ` & ${citedCnt} citation(s) in your references` : ""}.`;
        } else {
          rawMatch *= 0.80;
          deskRejectRisk = "MODERATE";
          deskRejectPercent = 48;
          rationale = `Secondary thematic relevance within ${j.publisher}'s portfolio.`;
        }
      } else {
        if (scopeFit >= 48) {
          deskRejectRisk = "LOW";
          deskRejectPercent = 16;
          rationale = `Reliable Methodological Home: ${j.name} welcomes rigorous ${isPureTheory ? "first-principles / computational" : "experimental & analytical"} studies with low desk-rejection risk.`;
        } else {
          rawMatch *= 0.80;
          deskRejectRisk = "MODERATE";
          deskRejectPercent = 42;
          rationale = `Standard disciplinary coverage in ${j.publisher}.`;
        }
      }

      const matchPct = Math.min(97, Math.max(8, Math.round(rawMatch)));

      // Strategic Tier classification for tabs
      const isFlagship = tier === "FLAGSHIP_ULTRA" || tier === "PREMIER_DISCIPLINE" || j.impactFactor >= 14;
      const isFast = j.firstDecisionDays <= 22;
      const isSpecialist = j.styleFamily === "computational_methods" || j.styleFamily === "aps_physics" || j.theoryPolicy === "Yes — Core" && j.discipline !== "multidisciplinary";
      const isSweetSpot = matchPct >= 58 && deskRejectRisk !== "EXTREME" && deskRejectRisk !== "HIGH" && j.quartile === "Q1";

      return {
        ...j,
        match: matchPct,
        subScores: {
          semantic: semanticTopic,
          liveLit: liveLitScore,
          styleFit,
          scopeFit
        },
        neuralCosine: neuralHit ? neuralHit.rawCosine : null,
        matchedKeywords,
        titleKeywords,
        citedInRefsCount: citedCnt,
        liveMatchCount,
        liveEvidencePapers: liveBucket ? liveBucket.papers : [],
        deskRejectRisk,
        deskRejectPercent,
        theoryWarning,
        rationale,
        tierFlags: { flagship: isFlagship, sweetspot: isSweetSpot, fast: isFast, specialist: isSpecialist }
      };
    });

    FINDER_STATE.allScoredJournals = scored;
    global.currentJournalResults = scored;
  }

  async function runJournalFinderAnalysisPro() {
    initJournalFinderStudio();
    const title = (document.getElementById("finder-title-input")?.value || "").trim();
    const abstract = (document.getElementById("finder-abstract-input")?.value || "").trim();
    const keywords = (document.getElementById("finder-keywords-input")?.value || "").trim();
    const refs = (document.getElementById("finder-refs-input")?.value || "").trim();

    if (!title || !abstract) {
      _toast("Please enter both Manuscript Title and Abstract (or upload a .docx/.pdf/.tex file or pick a sample).", "warn");
      return;
    }

    if (FINDER_STATE.abortCtrl) {
      try { FINDER_STATE.abortCtrl.abort(); } catch (_) {}
    }
    const runId = ++FINDER_STATE.runSeq;
    FINDER_STATE.abortCtrl = typeof AbortController !== "undefined" ? new AbortController() : null;
    FINDER_STATE.analyzing = true;
    FINDER_STATE.title = title;
    FINDER_STATE.abstract = abstract;
    FINDER_STATE.keywords = keywords;
    FINDER_STATE.referencesText = refs;
    FINDER_STATE.liveEvidence = null;
    FINDER_STATE.neuralScoresById = {};
    FINDER_STATE.selectedAnnotationId = null;

    // 1) Instant Deep Abstract Rhetoric & Style Audit (0ms deterministic)
    FINDER_STATE.rhetoric = AbstractRhetoricAnalyzer.analyzeAbstractRhetoric(title, abstract);
    if (FINDER_STATE.rhetoric?.bestNaturalFamily?.key) {
      FINDER_STATE.activeTailorFamily = FINDER_STATE.rhetoric.bestNaturalFamily.key;
    }

    // 2) Cited Journal Distribution from Reference List (if provided)
    FINDER_STATE.citedDistribution = JournalLiveEvidenceService.analyzeCitedJournals(refs, _getCatalog());

    // 3) Instant Baseline Score & Render so the UI responds immediately!
    _recomputeAllJournalScores();
    renderJournalFinderOutputs();
    _setStatusStrip("Running Built-In Neural AI semantic matching & querying live OpenAlex / Crossref evidence…", "loading");

    // 4) Select top 135 candidate journals for fast Built-In ONNX Neural Semantic scoring (~3s WASM, <0.8s WebGPU)
    const preRanked = [...FINDER_STATE.allScoredJournals]
      .sort((a, b) => b.subScores.scopeFit - a.subScores.scopeFit || b.impactFactor - a.impactFactor)
      .slice(0, 135)
      .map(j => ({
        id: j.id,
        profileText: `${j.name} (${j.publisher}, ${j.discipline}). ${j.scope} Keywords: ${(j.keywords || []).join(", ")}.`
      }));

    // Launch Built-In ONNX Neural Worker AND Live OpenAlex/Crossref Evidence IN PARALLEL!
    const worker = _ensureWorker();
    worker.postMessage({
      type: "SCORE_JOURNALS",
      runId,
      modelId: FINDER_STATE.aiStatus.modelId,
      manuscriptText: `${title}. ${keywords ? keywords + ". " : ""}${abstract}`,
      candidates: preRanked
    });

    try {
      const ev = await JournalLiveEvidenceService.fetchLiveJournalEvidence(title, abstract, {
        keywords,
        signal: FINDER_STATE.abortCtrl ? FINDER_STATE.abortCtrl.signal : null,
        catalog: _getCatalog()
      });
      if (runId !== FINDER_STATE.runSeq) return;
      FINDER_STATE.liveEvidence = ev;
      _recomputeAllJournalScores();
      renderJournalFinderOutputs();
      _updateDoneStatusStrip();
    } catch (err) {
      if (err && err.name === "AbortError") return;
      console.warn("[JournalLiveEvidence]", err);
      _updateDoneStatusStrip();
    } finally {
      if (runId === FINDER_STATE.runSeq) FINDER_STATE.analyzing = false;
    }
  }

  // ---------- 6. Render Complete Pro Analysis Workspace ----------

  function renderJournalFinderOutputs() {
    const initEl = document.getElementById("finder-status-initial");
    const resEl = document.getElementById("finder-analysis-result");
    const listWrap = document.getElementById("finder-results-container");
    const rhetWrap = document.getElementById("jf-rhetoric-panel");
    if (initEl) initEl.style.display = "none";
    if (resEl) resEl.style.display = "block";
    if (listWrap) listWrap.style.display = "block";
    if (rhetWrap) rhetWrap.style.display = "block";

    _renderSummaryCard();
    renderAbstractRhetoricPanel();
    applyJournalFiltersPro();
    _renderCompareTray();
  }

  function _renderSummaryCard() {
    const tagsEl = document.getElementById("finder-extracted-tags");
    if (tagsEl) {
      const concepts = FINDER_STATE.detectedConcepts || [];
      const cited = FINDER_STATE.citedDistribution?.topCited || [];
      let html = concepts.length
        ? concepts.map(c => `<span class="journal-tag-chip matched">${c.icon} ${_esc(c.name)}</span>`).join("")
        : `<span class="journal-tag-chip">General Materials Science &amp; Physics</span>`;
      if (FINDER_STATE.rhetoric?.isPureTheory) {
        html += `<span class="jf-mode-pill is-theory">💻 Pure Theory / DFT</span>`;
      } else if (FINDER_STATE.rhetoric?.isHybridExpTheory) {
        html += `<span class="jf-mode-pill is-hybrid">🔬 Theory + Experiment</span>`;
      }
      if (cited.length) {
        html += `<span class="jf-mode-pill is-cited">📚 Refs cite: ${_esc(cited.slice(0, 3).map(c => c.name).join(", "))}</span>`;
      }
      tagsEl.innerHTML = html;
    }

    const scored = FINDER_STATE.allScoredJournals || [];
    const sorted = [...scored].sort((a, b) => b.match - a.match || b.impactFactor - a.impactFactor);
    const valid = sorted.filter(j => j.match >= 45);
    const topMatch = sorted[0]?.match || 0;
    const maxIf = valid.length ? Math.max(...valid.map(j => j.impactFactor)) : 0;
    const minDays = valid.length ? Math.min(...valid.map(j => j.firstDecisionDays)) : 0;

    const setT = (id, v) => { const e = document.getElementById(id); if (e) e.textContent = v; };
    setT("finder-kpi-top-match", `${topMatch}%`);
    setT("finder-kpi-max-if", maxIf > 0 ? maxIf.toFixed(1) : "--");
    setT("finder-kpi-fast-speed", minDays > 0 ? `${minDays}d` : "--");
    setT("finder-kpi-count", `${valid.length}`);

    const noteEl = document.getElementById("finder-ai-editorial-note");
    if (noteEl && sorted.length >= 2) {
      const top1 = sorted[0];
      const top2 = sorted[1];
      const r = FINDER_STATE.rhetoric;
      const ev = FINDER_STATE.liveEvidence;
      const liveTop = ev?.topLiveVenues?.slice(0, 3).map(v => `<em>${_esc(v.venue)}</em> (${v.count})`).join(", ");
      noteEl.innerHTML = `
        <div style="margin-bottom:4px;"><strong>Editorial Strategy Summary:</strong> Top semantic + scope match is <strong>${_esc(top1.name)}</strong> (${_esc(top1.publisher)}, IF ${top1.impactFactor}, <strong>${top1.match}%</strong>, Desk Risk: ${top1.deskRejectRisk}), followed by <strong>${_esc(top2.name)}</strong> (${top2.match}%).</div>
        <div style="font-size:11.8px; color:var(--text-secondary);">
          <strong>Current Abstract Style Fit:</strong> Best naturally aligned with <strong>${_esc(r?.bestNaturalFamily?.name || "")}</strong> (${r?.bestNaturalFamily?.fitScore || 0}%) · ${r?.isPureTheory ? "Pure-theory manuscript detected — experiment-only flagships are automatically flagged." : "Includes experimental validation signals."}
          ${liveTop ? `<br/><strong>Live OpenAlex Venues Publishing Similar Recent Papers:</strong> ${liveTop}.` : ""}
        </div>
      `;
    }
  }

  // ---------- 7. Render Deep Abstract Rhetoric & Style Audit Panel ----------

  function renderAbstractRhetoricPanel() {
    const host = document.getElementById("jf-rhetoric-body");
    const r = FINDER_STATE.rhetoric;
    if (!host || !r) return;

    const MOVE_META = AbstractRhetoricAnalyzer.MOVE_META;
    const guide = AbstractRhetoricAnalyzer.getTailoringGuide(r, FINDER_STATE.activeTailorFamily);

    // Build interactive annotated abstract with move tags & clickable phrasing highlights
    const anns = r.inlineAnnotations || [];
    const annotatedAbstractHtml = r.sentences.map(s => {
      const mm = s.moveMeta;
      // Highlight any inline annotations inside this sentence
      const sAnns = anns.filter(a => a.sentenceIdx === s.index);
      let innerHtml = _esc(s.text);
      if (sAnns.length) {
        let cursor = 0;
        let built = "";
        for (const a of sAnns) {
          const relStart = Math.max(0, a.start - s.start);
          const relEnd = Math.min(s.text.length, a.end - s.start);
          if (relStart < cursor || relEnd <= relStart) continue;
          built += _esc(s.text.slice(cursor, relStart));
          const isSel = FINDER_STATE.selectedAnnotationId === a.id ? "is-selected" : "";
          built += `<mark class="jf-phrase-mark is-${a.severity} ${isSel}" onclick="selectJournalPhraseAnnotation('${a.id}')" title="${_esc(a.label)} — click for rewrite advice">${_esc(s.text.slice(relStart, relEnd))}</mark>`;
          cursor = relEnd;
        }
        built += _esc(s.text.slice(cursor));
        innerHtml = built;
      }
      return `
        <span class="jf-move-sent" style="background:${mm.bg}; border-bottom:2px solid ${mm.border};">
          <span class="jf-move-tag" style="background:${mm.color};">${_esc(mm.short)}</span>${innerHtml}
        </span>
      `;
    }).join(" ");

    // Selected inline annotation popover
    const activeAnn = anns.find(a => a.id === FINDER_STATE.selectedAnnotationId) || anns[0] || null;
    const annPopoverHtml = activeAnn ? `
      <div class="jf-ann-popover">
        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:5px;">
          <strong style="font-size:12.5px; color:#9a3412;">🔍 ${_esc(activeAnn.label)} — <span style="background:#fef3c7; padding:1px 6px; border-radius:4px;">"${_esc(activeAnn.phrase)}"</span></strong>
          <span style="font-size:11px; color:var(--text-muted);">${anns.length} phrase signal${anns.length === 1 ? "" : "s"} detected</span>
        </div>
        <div style="font-size:12px; color:var(--text-main); margin-bottom:4px;"><strong>Editorial impact by tier:</strong> ${_esc(activeAnn.tierImpact)}</div>
        <div style="font-size:12px; color:#15803d;"><strong>Recommended edit:</strong> ${_esc(activeAnn.suggestion)}</div>
      </div>
    ` : `
      <div class="jf-ann-popover is-clean">
        ✅ <strong>Clean Academic Phrasing:</strong> No red-flag clichés, overclaiming buzzwords, or routine weak openers detected in your abstract.
      </div>
    `;

    // Move Balance Bar
    const moveKeys = ["context", "gap", "approach", "results", "impact"];
    const balanceSegs = moveKeys.map(k => {
      const pct = r.movePcts[k] || 0;
      const mm = MOVE_META[k];
      return pct > 0 ? `<div style="width:${pct}%; background:${mm.color}; height:100%;" title="${mm.label}: ${r.moveCounts[k]} sentence(s) (${pct}%)"></div>` : "";
    }).join("");

    const legendItems = moveKeys.map(k => {
      const mm = MOVE_META[k];
      return `<span class="jf-move-lg"><i style="background:${mm.color};"></i>${_esc(mm.short)} (${r.moveCounts[k] || 0})</span>`;
    }).join("");

    const alertsHtml = (r.moveAlerts || []).map(al => `
      <div class="jf-move-alert is-${al.severity}">
        <strong>${al.severity === "high" ? "🚨" : (al.severity === "warn" ? "⚠️" : "💡")} ${_esc(al.title)}:</strong> ${_esc(al.detail)}
      </div>
    `).join("");

    // 6-Dimension Diagnostics
    const dimsHtml = (r.dimensions || []).map(d => {
      const col = d.score >= 78 ? "#15803d" : (d.score >= 58 ? "#d97706" : "#dc2626");
      return `
        <div class="jf-dim-card">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:4px;">
            <span style="font-size:12px; font-weight:700; color:var(--text-main);">${_esc(d.label)}</span>
            <strong style="font-size:12.5px; color:${col};">${d.score}/100</strong>
          </div>
          <div style="height:6px; background:#f1ebe0; border-radius:999px; overflow:hidden; margin-bottom:5px;">
            <div style="height:100%; width:${d.score}%; background:${col}; border-radius:999px;"></div>
          </div>
          <div style="font-size:11.4px; color:var(--text-secondary); line-height:1.4;">${_esc(d.summary)}</div>
        </div>
      `;
    }).join("");

    // Writing Style Fit across all 6 journal families
    const familyFitBarsHtml = (r.rankedFamilies || []).map(f => {
      const col = f.fitScore >= 80 ? "#15803d" : (f.fitScore >= 65 ? "#b45309" : "#94a3b8");
      const active = FINDER_STATE.activeTailorFamily === f.key ? "is-active" : "";
      return `
        <button type="button" class="jf-fam-fit-chip ${active}" onclick="setJournalTailorFamily('${f.key}')" title="Click to view structural rewrite guide for ${_esc(f.name)}">
          <span>${_esc(f.short)}</span>
          <strong style="color:${col};">${f.fitScore}%</strong>
        </button>
      `;
    }).join("");

    // Interactive House-Style Tailoring Blueprint
    const familyOpts = Object.values(AbstractRhetoricAnalyzer.STYLE_FAMILIES).map(f =>
      `<option value="${f.key}" ${FINDER_STATE.activeTailorFamily === f.key ? "selected" : ""}>${_esc(f.name)} (Current Fit: ${r.familyFits[f.key]}%)</option>`
    ).join("");

    const blueprintHtml = `
      <div class="jf-tailor-box">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; margin-bottom:10px;">
          <div>
            <div style="font-size:13.5px; font-weight:800; color:var(--primary-deep);">✍️ Interactive House-Style Tailoring Blueprint</div>
            <div style="font-size:11.6px; color:var(--text-secondary);">${_esc(guide.family.examples)} · Target length: <strong>${_esc(guide.family.wordTarget)}</strong></div>
          </div>
          <div style="display:flex; align-items:center; gap:7px;">
            <label for="jf-tailor-select" style="font-size:12px; font-weight:700; color:var(--text-secondary);">Tailor advice for:</label>
            <select id="jf-tailor-select" class="form-input" style="font-size:12px; padding:5px 10px; width:auto;" onchange="setJournalTailorFamily(this.value)">
              ${familyOpts}
            </select>
          </div>
        </div>

        <div class="jf-tailor-grid">
          <div>
            <div style="font-size:12px; font-weight:800; color:var(--text-main); margin-bottom:6px;">Structural Rewrite Template (${_esc(guide.family.short)})</div>
            <div style="display:flex; flex-direction:column; gap:6px;">
              ${guide.family.template.map(t => {
                const mm = MOVE_META[t.move] || MOVE_META.results;
                return `
                  <div class="jf-tpl-step" style="border-left:3px solid ${mm.color};">
                    <div style="font-size:11.5px; font-weight:700; color:${mm.color};">${_esc(t.title)}</div>
                    <div style="font-size:11.6px; color:var(--text-secondary); margin-top:2px;">${_esc(t.sample)}</div>
                  </div>
                `;
              }).join("")}
            </div>
            <div style="margin-top:8px; font-size:11.5px; color:var(--text-secondary);">
              <strong>Recommended transitions:</strong> ${guide.family.transitions.map(tr => `<span class="jf-trans-chip">"${_esc(tr)}"</span>`).join(" ")}
            </div>
          </div>

          <div>
            <div style="font-size:12px; font-weight:800; color:var(--text-main); margin-bottom:6px;">Live Adaptation Checklist for Your Abstract</div>
            <div style="display:flex; flex-direction:column; gap:6px;">
              ${guide.checklist.map(c => `
                <div class="jf-chk-row ${c.pass ? "is-pass" : "is-fix"}">
                  <span>${c.pass ? "✅" : "⚠️"}</span>
                  <div>
                    <div style="font-size:11.8px; font-weight:700; color:var(--text-main);">${_esc(c.label)}</div>
                    <div style="font-size:11.3px; color:var(--text-secondary);">${_esc(c.action)}</div>
                  </div>
                </div>
              `).join("")}
            </div>
            <div style="margin-top:8px; padding:8px 10px; background:#fffbeb; border:1px solid #fcd34d; border-radius:7px; font-size:11.5px; color:#78350f;">
              <strong>House-Style Rule:</strong> ${_esc(guide.family.editorialRule)}
            </div>
          </div>
        </div>
      </div>
    `;

    host.innerHTML = `
      <div class="jf-rhet-top-grid">
        <div class="jf-rhet-anatomy-card">
          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px; margin-bottom:8px;">
            <strong style="font-size:13px; color:var(--text-main);">Sentence-by-Sentence Rhetorical Move Anatomy</strong>
            <div style="display:flex; gap:8px; flex-wrap:wrap;">${legendItems}</div>
          </div>
          <div class="jf-move-balance-track">${balanceSegs}</div>
          <div class="jf-annotated-abstract">${annotatedAbstractHtml}</div>
          ${annPopoverHtml}
          ${alertsHtml ? `<div style="display:flex; flex-direction:column; gap:6px; margin-top:8px;">${alertsHtml}</div>` : ""}
        </div>

        <div class="jf-rhet-dims-card">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
            <strong style="font-size:13px; color:var(--text-main);">6-Dimension Editorial Phrasing Audit</strong>
            <span class="jf-overall-style-pill">Style Score: ${r.overallStyleScore}/100</span>
          </div>
          <div class="jf-dims-grid">${dimsHtml}</div>
          <div style="margin-top:10px; padding-top:9px; border-top:1px dashed var(--border-color);">
            <div style="font-size:11.6px; font-weight:700; color:var(--text-secondary); margin-bottom:6px;">
              Natural Writing-Style Alignment by Journal Family <span style="font-weight:500;">(click any family to tailor below)</span>:
            </div>
            <div class="jf-fam-fit-row">${familyFitBarsHtml}</div>
          </div>
        </div>
      </div>
      ${blueprintHtml}
    `;
  }

  function selectJournalPhraseAnnotation(annId) {
    FINDER_STATE.selectedAnnotationId = annId;
    renderAbstractRhetoricPanel();
  }

  function setJournalTailorFamily(familyKey) {
    FINDER_STATE.activeTailorFamily = familyKey || "nature_science";
    renderAbstractRhetoricPanel();
  }

  // ---------- 8. Strategic Tier Tabs, Multi-Filters & Journal Cards ----------

  function setJournalTierTab(tabKey) {
    FINDER_STATE.activeTierTab = tabKey || "all";
    document.querySelectorAll(".jf-tier-tab").forEach(b => {
      b.classList.toggle("active", b.dataset.jtier === FINDER_STATE.activeTierTab);
    });
    applyJournalFiltersPro();
  }

  function applyJournalFiltersPro() {
    const val = (id, def = "ALL") => document.getElementById(id)?.value ?? def;
    const chk = (id, def = false) => document.getElementById(id)?.checked ?? def;

    const disc = val("finder-filter-discipline", "ALL");
    const pub = val("finder-filter-publisher", "ALL");
    const quartile = val("finder-filter-quartile", "ALL");
    const casTier = val("finder-filter-cas", "ALL");
    const oa = val("finder-filter-oa", "ALL");
    const minIf = parseFloat(val("finder-filter-min-if", "0")) || 0;
    const maxIf = parseFloat(val("finder-filter-max-if", "0")) || 0;
    const minCs = parseFloat(val("finder-filter-min-cs", "0")) || 0;
    const maxDays = parseFloat(val("finder-filter-speed", "0")) || 0;
    const theoryOnly = chk("finder-filter-theory-friendly", false);
    const hideLow = chk("finder-hide-low-matches", true);

    let list = [...(FINDER_STATE.allScoredJournals || [])];

    // Strategic Tier Tab
    const tierTab = FINDER_STATE.activeTierTab;
    if (tierTab === "flagship") list = list.filter(j => j.tierFlags.flagship);
    else if (tierTab === "sweetspot") list = list.filter(j => j.tierFlags.sweetspot);
    else if (tierTab === "fast") list = list.filter(j => j.tierFlags.fast);
    else if (tierTab === "specialist") list = list.filter(j => j.tierFlags.specialist);

    if (hideLow) {
      const top = list.length ? Math.max(...list.map(j => j.match)) : 0;
      const thr = top >= 55 ? 42 : Math.max(20, top - 16);
      list = list.filter(j => j.match >= thr && j.deskRejectRisk !== "EXTREME");
    }
    if (disc !== "ALL") {
      list = list.filter(j => j.discipline === disc || (j.secondaryDisciplines || []).includes(disc));
    }
    if (pub !== "ALL") {
      list = list.filter(j => j.publisher === pub);
    }
    if (quartile !== "ALL") {
      list = list.filter(j => j.quartile === quartile);
    }
    if (casTier !== "ALL") {
      if (casTier === "TOP") list = list.filter(j => j.casTop);
      else list = list.filter(j => String(j.casTier) === casTier);
    }
    if (oa !== "ALL") {
      if (oa === "NO_APC") list = list.filter(j => (j.apcUsd || 0) === 0);
      else list = list.filter(j => (j.oaType || "").toLowerCase() === oa.toLowerCase());
    }
    if (minIf > 0) list = list.filter(j => j.impactFactor >= minIf);
    if (maxIf > 0) list = list.filter(j => j.impactFactor <= maxIf);
    if (minCs > 0) list = list.filter(j => j.citeScore >= minCs);
    if (maxDays > 0) list = list.filter(j => j.firstDecisionDays <= maxDays);
    if (theoryOnly) list = list.filter(j => j.theoryPolicy === "Yes — Core" || j.theoryPolicy === "Yes — High Bar");

    // Update active filter badges
    const bar = document.getElementById("finder-active-filters-bar");
    if (bar) {
      const chips = [];
      if (tierTab !== "all") chips.push(`Tier: ${tierTab}`);
      if (disc !== "ALL") chips.push(`Field: ${disc}`);
      if (pub !== "ALL") chips.push(pub);
      if (quartile !== "ALL") chips.push(quartile);
      if (casTier !== "ALL") chips.push(casTier === "TOP" ? "CAS Top" : `CAS Tier ${casTier}`);
      if (oa !== "ALL") chips.push(oa === "NO_APC" ? "No Mandatory APC" : oa);
      if (minIf > 0) chips.push(`IF ≥ ${minIf}`);
      if (maxIf > 0) chips.push(`IF ≤ ${maxIf}`);
      if (minCs > 0) chips.push(`CiteScore ≥ ${minCs}`);
      if (maxDays > 0) chips.push(`Decision ≤ ${maxDays}d`);
      if (theoryOnly) chips.push("Pure-Theory Friendly");
      bar.innerHTML = `<span style="font-weight:700; color:var(--text-secondary);">Active filters:</span> ` +
        (chips.length ? chips.map(c => `<span class="badge" style="background:#fdf4e3; color:var(--primary-deep); border:1px solid var(--primary-border);">${_esc(c)}</span>`).join("") : `<span class="badge" style="background:#f1f5f9; color:#475569;">All ${_getCatalog().length} Verified Journals</span>`);
    }

    FINDER_STATE.filteredJournals = list;
    global.currentJournalFiltered = list;
    sortAndRenderJournalResultsPro();
  }

  function sortAndRenderJournalResultsPro() {
    const sortBy = document.getElementById("finder-sort-by")?.value || "RELEVANCE";
    const list = [...(FINDER_STATE.filteredJournals || [])];

    if (sortBy === "RELEVANCE") list.sort((a, b) => b.match - a.match || b.impactFactor - a.impactFactor);
    else if (sortBy === "IF_DESC") list.sort((a, b) => b.impactFactor - a.impactFactor || b.match - a.match);
    else if (sortBy === "SPEED") list.sort((a, b) => a.firstDecisionDays - b.firstDecisionDays || b.match - a.match);
    else if (sortBy === "ACCEPTANCE") list.sort((a, b) => b.acceptanceRate - a.acceptanceRate || b.match - a.match);
    else if (sortBy === "STYLE_FIT") list.sort((a, b) => b.subScores.styleFit - a.subScores.styleFit || b.match - a.match);
    else if (sortBy === "LIVE_EVIDENCE") list.sort((a, b) => (b.liveMatchCount || 0) - (a.liveMatchCount || 0) || b.match - a.match);

    FINDER_STATE.filteredJournals = list;
    global.currentJournalFiltered = list;

    const cntEl = document.getElementById("finder-results-count");
    if (cntEl) cntEl.textContent = `Showing ${list.length} of ${FINDER_STATE.allScoredJournals.length} verified journals`;

    const host = document.getElementById("finder-journal-cards-list");
    if (!host) return;

    if (!list.length) {
      host.innerHTML = `
        <div style="text-align:center; padding:34px 16px; background:#fffdf9; border:1px solid var(--border-color); border-radius:10px; color:var(--text-secondary);">
          <div style="font-size:32px; margin-bottom:8px;">🔍</div>
          <div style="font-weight:700; font-size:14.5px; color:var(--text-main);">No journals match the active filter combination</div>
          <div style="font-size:12.3px; margin:5px auto 12px; max-width:440px;">Try switching the tier tab back to <strong>All Matches</strong> or resetting one of the metric filters.</div>
          <button type="button" class="btn btn-outline btn-sm" onclick="resetJournalFilters()">Reset All Filters</button>
        </div>
      `;
      return;
    }

    // Render top 45 cleanly for instant responsiveness (with "Show all" if > 45)
    const displayList = list.slice(0, 45);
    host.innerHTML = displayList.map((j, idx) => _renderJournalCard(j, idx)).join("") +
      (list.length > 45 ? `<div style="text-align:center; font-size:12px; color:var(--text-muted); padding:6px;">Showing top 45 ranked journals (${list.length} total match filters · export CSV for the complete table).</div>` : "");
  }

  function _renderJournalCard(j, idx) {
    const scoreColor = j.match >= 80 ? "#15803d" : (j.match >= 62 ? "#2563eb" : (j.match >= 45 ? "#d97706" : "#dc2626"));
    const scoreCls = j.match >= 80 ? "score-high" : (j.match >= 62 ? "score-medium" : (j.match >= 45 ? "score-fair" : "score-poor"));
    const riskCls = j.deskRejectRisk === "LOW" ? "is-low" : (j.deskRejectRisk === "MODERATE" ? "is-mod" : "is-high");
    const isPinned = FINDER_STATE.pinnedJournalIds.includes(j.id);
    const evOpen = FINDER_STATE.expandedEvidenceIds.has(j.id);
    const sub = j.subScores || {};

    const subBar = (lbl, pct, col) => `
      <div class="jf-sub-bar">
        <div style="display:flex; justify-content:space-between; font-size:10.5px; color:var(--text-secondary);">
          <span>${lbl}</span><strong style="color:${col};">${pct}%</strong>
        </div>
        <div style="height:4px; background:#efe8dc; border-radius:999px; overflow:hidden; margin-top:2px;">
          <div style="height:100%; width:${Math.min(100, pct)}%; background:${col};"></div>
        </div>
      </div>
    `;

    const cascadeHtml = (j.transferCascade || []).length
      ? `<div class="jf-cascade-line"><strong>Transfer cascade:</strong> ${j.transferCascade.map(c => `<span>${_esc(c)}</span>`).join(" → ")}</div>`
      : "";

    const evPapersHtml = (j.liveEvidencePapers || []).length
      ? j.liveEvidencePapers.map(p => `
          <div class="jf-ev-paper">
            <div>
              <a href="${_esc(p.url)}" target="_blank" rel="noopener noreferrer" style="font-weight:700; color:var(--primary-deep); text-decoration:none;">${_esc(p.title)} ↗</a>
              <div style="font-size:11px; color:var(--text-muted); margin-top:2px;">
                ${_esc(p.authors)} · <strong>${_esc(p.year)}</strong> · ${p.citations} citations${p.doi ? ` · DOI: ${_esc(p.doi)}` : ""}
              </div>
            </div>
            <span class="jf-ev-prov">${_esc(p.provider)}</span>
          </div>
        `).join("")
      : `<div style="font-size:12px; color:var(--text-muted); padding:6px 2px;">No direct papers from this journal appeared in the top 50 OpenAlex/Crossref sweep window for your query — verify via <a href="https://openalex.org/works?search=${encodeURIComponent(FINDER_STATE.title.slice(0, 80))}" target="_blank" rel="noopener noreferrer">OpenAlex ↗</a>.</div>`;

    return `
      <div class="journal-card jf-pro-card">
        <div style="display:flex; justify-content:space-between; align-items:flex-start; flex-wrap:wrap; gap:12px; margin-bottom:10px;">
          <div style="flex:1; min-width:290px;">
            <div style="display:flex; align-items:center; gap:7px; flex-wrap:wrap;">
              <span style="font-size:12.5px; font-weight:800; color:var(--text-muted);">#${idx + 1}</span>
              <a href="${_esc(j.url)}" target="_blank" rel="noopener noreferrer" style="font-size:16px; font-weight:800; color:var(--text-main); text-decoration:none;">${_esc(j.name)} ↗</a>
              <span class="${_esc(j.publisherClass || "pub-badge-springer")}">${_esc(j.publisher)}</span>
              <span class="jf-meta-pill is-q">${_esc(j.quartile)} · CAS Tier ${j.casTier}${j.casTop ? " ★ Top" : ""}</span>
              <span class="jf-meta-pill ${j.oaType === "Diamond OA" ? "is-diamond" : ""}">${_esc(j.oaType)}${j.apcUsd ? ` · $${j.apcUsd.toLocaleString()}` : " · $0 mandatory"}</span>
              <span class="jf-risk-pill ${riskCls}">Desk Risk: ${j.deskRejectRisk} (${j.deskRejectPercent}%)</span>
              ${j.liveMatchCount > 0 ? `<span class="jf-meta-pill is-live">⚡ ${j.liveMatchCount} Live Paper${j.liveMatchCount === 1 ? "" : "s"}</span>` : ""}
              ${j.citedInRefsCount > 0 ? `<span class="jf-meta-pill is-ref">📚 Cited ${j.citedInRefsCount}× in Refs</span>` : ""}
            </div>
            <div style="font-size:12.4px; color:var(--text-secondary); margin-top:5px; line-height:1.45;">${_esc(j.scope)}</div>
          </div>

          <div style="display:flex; align-items:flex-start; gap:10px;">
            <div style="text-align:right; min-width:112px;">
              <div class="journal-match-score ${scoreCls}">${j.match}% Match</div>
              <div style="width:100%; height:5px; background:#efe8dc; border-radius:999px; overflow:hidden; margin-top:5px;">
                <div style="width:${j.match}%; height:100%; background:${scoreColor};"></div>
              </div>
              <div style="font-size:10.5px; font-weight:700; color:${scoreColor}; margin-top:3px;">${j.neuralCosine ? `AI Cosine ${j.neuralCosine.toFixed(2)}` : "4-Factor Score"}</div>
            </div>
            <button type="button" class="btn btn-sm ${isPinned ? "btn-primary" : "btn-outline"}" onclick="togglePinJournalCompare('${_esc(j.id)}')" title="Pin 2–6 journals for side-by-side comparison & charts">
              ${isPinned ? "✓ Pinned" : "+ Compare"}
            </button>
          </div>
        </div>

        <!-- 4 Visible Explainable Sub-Scores -->
        <div class="jf-subscores-grid">
          ${subBar("Semantic Topic (Built-In AI)", sub.semantic || 0, "#7c3aed")}
          ${subBar("Live Literature Overlap", sub.liveLit || 0, "#0284c7")}
          ${subBar("Abstract Style & Phrasing Fit", sub.styleFit || 0, "#b45309")}
          ${subBar("Scope & Methodology Fit", sub.scopeFit || 0, "#15803d")}
        </div>

        <!-- Complete Verified Metrics Grid -->
        <div class="jf-metrics-pro-grid">
          <div><span>Clarivate IF (${_esc(j.jifYear || "JCR 2024")})</span><strong style="color:var(--primary-deep);">${j.impactFactor}</strong><small>5-Yr IF: ${j.fiveYearIF}</small></div>
          <div><span>CiteScore / SJR</span><strong>${j.citeScore}</strong><small>SJR ${j.sjr} · h5: ${j.h5Index}</small></div>
          <div><span>Review Timeline</span><strong style="color:#1d4ed8;">${j.firstDecisionDays}d</strong><small>Accept ~${j.acceptanceDays}d</small></div>
          <div><span>Acceptance Rate</span><strong style="color:#15803d;">${j.acceptanceRate}%</strong><small>${_esc(j.oaType)}</small></div>
          <div><span>Pure Theory / DFT</span><strong style="font-size:12px; color:${j.theoryPolicy === "Requires Experimental Validation" ? "#b91c1c" : "#0f766e"};">${_esc(j.theoryPolicy)}</strong><small>Limit: ${j.abstractWordLimit}w</small></div>
          <div><span>Abstract Format</span><strong style="font-size:12px;">${_esc(j.abstractFormat)}</strong><small>${_esc((j.discipline || "").replace("-", " "))}</small></div>
        </div>

        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:7px;">
          <div style="display:flex; align-items:center; gap:5px; flex-wrap:wrap;">
            <span style="font-size:11.5px; font-weight:700; color:var(--text-secondary);">Matched keywords:</span>
            ${(j.matchedKeywords || []).slice(0, 7).map(k => `<span class="journal-tag-chip matched">✓ ${_esc(k)}</span>`).join("") || `<span style="font-size:11.5px; color:var(--text-muted);">Semantic / disciplinary alignment</span>`}
          </div>
          <button type="button" class="btn btn-outline btn-sm" onclick="toggleJournalLiveEvidence('${_esc(j.id)}')">
            ${evOpen ? "▾ Hide Live Publication Evidence" : `▸ Live Publication Evidence (${j.liveMatchCount || 0})`}
          </button>
        </div>

        ${cascadeHtml}

        <div class="jf-rationale-box" style="border-left-color:${scoreColor};">
          <strong>Editorial fit rationale:</strong> ${_esc(j.rationale)}
        </div>

        ${evOpen ? `<div class="jf-ev-drawer">${evPapersHtml}</div>` : ""}
      </div>
    `;
  }

  function toggleJournalLiveEvidence(journalId) {
    if (FINDER_STATE.expandedEvidenceIds.has(journalId)) FINDER_STATE.expandedEvidenceIds.delete(journalId);
    else FINDER_STATE.expandedEvidenceIds.add(journalId);
    sortAndRenderJournalResultsPro();
  }

  function resetJournalFiltersPro() {
    FINDER_STATE.activeTierTab = "all";
    document.querySelectorAll(".jf-tier-tab").forEach(b => b.classList.toggle("active", b.dataset.jtier === "all"));
    const defaults = {
      "finder-filter-discipline": "ALL",
      "finder-filter-publisher": "ALL",
      "finder-filter-quartile": "ALL",
      "finder-filter-cas": "ALL",
      "finder-filter-oa": "ALL",
      "finder-filter-min-if": "0",
      "finder-filter-max-if": "0",
      "finder-filter-min-cs": "0",
      "finder-filter-speed": "0",
      "finder-sort-by": "RELEVANCE"
    };
    for (const [id, v] of Object.entries(defaults)) {
      const el = document.getElementById(id);
      if (el) el.value = v;
    }
    const tf = document.getElementById("finder-filter-theory-friendly");
    if (tf) tf.checked = false;
    const hl = document.getElementById("finder-hide-low-matches");
    if (hl) hl.checked = true;
    applyJournalFiltersPro();
  }

  // ---------- 9. Side-by-Side Comparison Tray + Modal (Sortable Table + SVG Radar + Scatter Plot) ----------

  function togglePinJournalCompare(journalId) {
    const arr = FINDER_STATE.pinnedJournalIds;
    const idx = arr.indexOf(journalId);
    if (idx >= 0) {
      arr.splice(idx, 1);
    } else {
      if (arr.length >= 6) {
        _toast("You can compare up to 6 journals side-by-side. Unpin one first.", "warn");
        return;
      }
      arr.push(journalId);
    }
    sortAndRenderJournalResultsPro();
    _renderCompareTray();
  }

  function clearPinnedJournals() {
    FINDER_STATE.pinnedJournalIds = [];
    sortAndRenderJournalResultsPro();
    _renderCompareTray();
  }

  function _getPinnedJournalObjects() {
    const byId = new Map((FINDER_STATE.allScoredJournals || []).map(j => [j.id, j]));
    return FINDER_STATE.pinnedJournalIds.map(id => byId.get(id)).filter(Boolean);
  }

  function _renderCompareTray() {
    const tray = document.getElementById("jf-compare-tray");
    if (!tray) return;
    const pinned = _getPinnedJournalObjects();
    if (!pinned.length) {
      tray.style.display = "none";
      return;
    }
    tray.style.display = "flex";
    tray.innerHTML = `
      <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap; flex:1;">
        <strong style="font-size:12.5px; color:var(--primary-deep);">📊 Compare Tray (${pinned.length}/6):</strong>
        ${pinned.map(j => `
          <span class="jf-pin-chip">
            ${_esc(j.name)} <small>(${j.match}%)</small>
            <button type="button" onclick="togglePinJournalCompare('${_esc(j.id)}')">✕</button>
          </span>
        `).join("")}
      </div>
      <div style="display:flex; gap:7px; flex-shrink:0;">
        <button type="button" class="btn btn-outline btn-sm" onclick="clearPinnedJournals()">Clear</button>
        <button type="button" class="btn btn-primary btn-sm" ${pinned.length < 2 ? "disabled" : ""} onclick="openJournalCompareModal()">
          ⚖️ Compare ${pinned.length} Journals &amp; Charts
        </button>
      </div>
    `;
  }

  function openJournalCompareModal() {
    const pinned = _getPinnedJournalObjects();
    if (pinned.length < 2) {
      _toast("Pin at least 2 journals (+ Compare) to open the side-by-side comparison matrix.", "warn");
      return;
    }
    const modal = document.getElementById("jf-compare-modal");
    if (!modal) return;
    renderJournalCompareModalBody();
    modal.classList.add("open");
  }

  function closeJournalCompareModal() {
    document.getElementById("jf-compare-modal")?.classList.remove("open");
  }

  function sortJournalCompareTable(col) {
    if (FINDER_STATE.compareSortCol === col) {
      FINDER_STATE.compareSortDir = FINDER_STATE.compareSortDir === "desc" ? "asc" : "desc";
    } else {
      FINDER_STATE.compareSortCol = col;
      FINDER_STATE.compareSortDir = (col === "firstDecisionDays" || col === "apcUsd") ? "asc" : "desc";
    }
    renderJournalCompareModalBody();
  }

  function setJournalScatterXAxis(axis) {
    FINDER_STATE.scatterXAxis = axis;
    renderJournalCompareModalBody();
  }

  function renderJournalCompareModalBody() {
    const body = document.getElementById("jf-compare-modal-body");
    if (!body) return;
    const pinned = _getPinnedJournalObjects();
    if (!pinned.length) return;

    const col = FINDER_STATE.compareSortCol;
    const dir = FINDER_STATE.compareSortDir === "asc" ? 1 : -1;
    const getVal = (j, c) => {
      if (c === "styleFit") return j.subScores?.styleFit || 0;
      if (c === "liveMatchCount") return j.liveMatchCount || 0;
      return Number(j[c] ?? 0);
    };
    const sorted = [...pinned].sort((a, b) => (getVal(a, col) - getVal(b, col)) * dir);

    // Best-in-row highlights
    const maxMatch = Math.max(...sorted.map(j => j.match));
    const maxIf = Math.max(...sorted.map(j => j.impactFactor));
    const maxCs = Math.max(...sorted.map(j => j.citeScore));
    const minDays = Math.min(...sorted.map(j => j.firstDecisionDays));
    const maxAcc = Math.max(...sorted.map(j => j.acceptanceRate));
    const maxStyle = Math.max(...sorted.map(j => j.subScores?.styleFit || 0));

    const th = (key, label) => `<th style="cursor:pointer;" onclick="sortJournalCompareTable('${key}')">${_esc(label)} ${col === key ? (dir > 0 ? "▲" : "▼") : ""}</th>`;

    const tableHtml = `
      <div style="overflow-x:auto; margin-bottom:16px;">
        <table class="jf-comp-table">
          <thead>
            <tr>
              <th>Journal</th>
              ${th("match", "Match %")}
              ${th("impactFactor", "IF (5Y)")}
              ${th("citeScore", "CiteScore / SJR")}
              <th>JCR / CAS</th>
              ${th("firstDecisionDays", "1st Decision")}
              ${th("acceptanceRate", "Accept %")}
              ${th("apcUsd", "OA / APC")}
              <th>Pure Theory</th>
              <th>Abstract Limit</th>
              ${th("styleFit", "Style Fit")}
              ${th("liveMatchCount", "Live Papers")}
              <th>Desk Risk</th>
            </tr>
          </thead>
          <tbody>
            ${sorted.map(j => `
              <tr>
                <td style="text-align:left; font-weight:700;">
                  <a href="${_esc(j.url)}" target="_blank" rel="noopener noreferrer" style="color:var(--text-main); text-decoration:none;">${_esc(j.name)} ↗</a>
                  <div style="font-size:10.8px; color:var(--text-muted); font-weight:500;">${_esc(j.publisher)}</div>
                </td>
                <td class="${j.match === maxMatch ? "jf-best-cell" : ""}"><strong>${j.match}%</strong></td>
                <td class="${j.impactFactor === maxIf ? "jf-best-cell" : ""}"><strong>${j.impactFactor}</strong><div style="font-size:10.5px; color:var(--text-muted);">5Y: ${j.fiveYearIF}</div></td>
                <td class="${j.citeScore === maxCs ? "jf-best-cell" : ""}">${j.citeScore} / ${j.sjr}</td>
                <td>${_esc(j.quartile)} · T${j.casTier}${j.casTop ? "★" : ""}</td>
                <td class="${j.firstDecisionDays === minDays ? "jf-best-cell" : ""}">${j.firstDecisionDays}d</td>
                <td class="${j.acceptanceRate === maxAcc ? "jf-best-cell" : ""}">${j.acceptanceRate}%</td>
                <td>${_esc(j.oaType)}<div style="font-size:10.5px; color:var(--text-muted);">${j.apcUsd ? `$${j.apcUsd.toLocaleString()}` : "$0 req."}</div></td>
                <td style="font-size:11px;">${_esc(j.theoryPolicy)}</td>
                <td>${j.abstractWordLimit}w</td>
                <td class="${(j.subScores?.styleFit || 0) === maxStyle ? "jf-best-cell" : ""}">${j.subScores?.styleFit || 0}%</td>
                <td>${j.liveMatchCount || 0}</td>
                <td><span class="jf-risk-pill ${j.deskRejectRisk === "LOW" ? "is-low" : (j.deskRejectRisk === "MODERATE" ? "is-mod" : "is-high")}">${j.deskRejectRisk}</span></td>
              </tr>
            `).join("")}
          </tbody>
        </table>
      </div>
    `;

    // Pure SVG Multi-Metric Radar Chart
    const radarSvg = _buildRadarChartSvg(sorted);
    // Pure SVG Strategic Decision Scatter Plot
    const scatterSvg = _buildDecisionScatterSvg(sorted, FINDER_STATE.scatterXAxis);

    body.innerHTML = `
      ${tableHtml}
      <div class="jf-charts-grid">
        <div class="jf-chart-card">
          <div style="font-size:13px; font-weight:800; color:var(--primary-deep); margin-bottom:6px;">🕸️ Multi-Metric Editorial Radar Comparison</div>
          <div style="font-size:11.3px; color:var(--text-muted); margin-bottom:8px;">Normalized 0–100 scale across Impact, Overall Match, Style Fit, Review Speed, and Acceptance Odds.</div>
          ${radarSvg}
        </div>
        <div class="jf-chart-card">
          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px; margin-bottom:6px;">
            <div style="font-size:13px; font-weight:800; color:var(--primary-deep);">🎯 Strategic Decision Scatter Plot</div>
            <div style="display:flex; gap:5px;">
              <button type="button" class="btn btn-sm ${FINDER_STATE.scatterXAxis === "firstDecisionDays" ? "btn-primary" : "btn-outline"}" style="font-size:11px; padding:2px 8px;" onclick="setJournalScatterXAxis('firstDecisionDays')">X: Speed (Days)</button>
              <button type="button" class="btn btn-sm ${FINDER_STATE.scatterXAxis === "acceptanceRate" ? "btn-primary" : "btn-outline"}" style="font-size:11px; padding:2px 8px;" onclick="setJournalScatterXAxis('acceptanceRate')">X: Accept Rate (%)</button>
            </div>
          </div>
          <div style="font-size:11.3px; color:var(--text-muted); margin-bottom:8px;">Y-axis: Clarivate IF · Bubble size &amp; label: Overall Match % (top-left = fast &amp; high-IF; top-right = accessible &amp; high-IF).</div>
          ${scatterSvg}
        </div>
      </div>
    `;
  }

  const CHART_PALETTE = ["#9a4412", "#2563eb", "#0f766e", "#7c3aed", "#dc2626", "#ca8a04"];

  function _buildRadarChartSvg(journals) {
    const W = 400, H = 290, cx = 195, cy = 142, R = 95;
    const axes = ["Impact", "Match %", "Style Fit", "Review Speed", "Accept Odds"];
    const n = axes.length;
    const maxIf = Math.max(15, ...journals.map(j => j.impactFactor));

    const pt = (axisIdx, frac) => {
      const ang = -Math.PI / 2 + (axisIdx * 2 * Math.PI) / n;
      return [cx + R * frac * Math.cos(ang), cy + R * frac * Math.sin(ang)];
    };

    let grid = "";
    for (const ring of [0.25, 0.5, 0.75, 1.0]) {
      const poly = axes.map((_, i) => pt(i, ring).map(v => v.toFixed(1)).join(",")).join(" ");
      grid += `<polygon points="${poly}" fill="none" stroke="#e2d9cb" stroke-width="1"/>`;
    }
    axes.forEach((lbl, i) => {
      const [x2, y2] = pt(i, 1.0);
      const [lx, ly] = pt(i, 1.21);
      grid += `<line x1="${cx}" y1="${cy}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="#e2d9cb" stroke-width="1"/>`;
      grid += `<text x="${lx.toFixed(1)}" y="${(ly + 4).toFixed(1)}" text-anchor="middle" font-size="11" font-weight="700" fill="#475569">${lbl}</text>`;
    });

    const shapes = journals.map((j, idx) => {
      const col = CHART_PALETTE[idx % CHART_PALETTE.length];
      const vals = [
        Math.min(1, Math.log1p(j.impactFactor) / Math.log1p(maxIf)),
        j.match / 100,
        (j.subScores?.styleFit || 60) / 100,
        Math.max(0.15, Math.min(1, (50 - j.firstDecisionDays) / 40)),
        Math.min(1, j.acceptanceRate / 55)
      ];
      const poly = vals.map((v, i) => pt(i, v).map(c => c.toFixed(1)).join(",")).join(" ");
      return `<polygon points="${poly}" fill="${col}" fill-opacity="0.14" stroke="${col}" stroke-width="2.2"/>`;
    }).join("");

    const legend = journals.map((j, idx) => {
      const col = CHART_PALETTE[idx % CHART_PALETTE.length];
      return `<span style="display:inline-flex; align-items:center; gap:5px; font-size:11px; font-weight:700; color:#334155;"><i style="width:10px; height:10px; border-radius:2px; background:${col}; display:inline-block;"></i>${_esc(j.name.length > 22 ? j.name.slice(0, 20) + "…" : j.name)}</span>`;
    }).join("");

    return `
      <svg viewBox="0 0 ${W} ${H}" style="width:100%; max-height:275px; display:block;">
        ${grid}${shapes}
      </svg>
      <div style="display:flex; flex-wrap:wrap; gap:8px; justify-content:center; margin-top:4px;">${legend}</div>
    `;
  }

  function _buildDecisionScatterSvg(journals, xAxisKey) {
    const W = 420, H = 290, padL = 48, padR = 24, padT = 18, padB = 42;
    const pw = W - padL - padR, ph = H - padT - padB;
    const isSpeed = xAxisKey === "firstDecisionDays";

    const xVals = journals.map(j => Number(j[xAxisKey] || 20));
    const yVals = journals.map(j => Number(j.impactFactor || 1));
    const xMin = Math.max(0, Math.floor(Math.min(...xVals) * 0.8));
    const xMax = Math.max(xMin + 10, Math.ceil(Math.max(...xVals) * 1.15));
    const yMin = 0;
    const yMax = Math.max(5, Math.ceil(Math.max(...yVals) * 1.18));

    const sx = (v) => padL + ((v - xMin) / Math.max(1, xMax - xMin)) * pw;
    const sy = (v) => padT + ph - ((v - yMin) / Math.max(1, yMax - yMin)) * ph;

    let grid = "";
    for (let k = 0; k <= 4; k++) {
      const yv = yMin + (k * (yMax - yMin)) / 4;
      const yy = sy(yv);
      grid += `<line x1="${padL}" y1="${yy.toFixed(1)}" x2="${W - padR}" y2="${yy.toFixed(1)}" stroke="#efe8dc" stroke-dasharray="3 3"/>`;
      grid += `<text x="${padL - 7}" y="${(yy + 4).toFixed(1)}" text-anchor="end" font-size="10.5" fill="#64748b">${yv.toFixed(1)}</text>`;
      const xv = xMin + (k * (xMax - xMin)) / 4;
      const xx = sx(xv);
      grid += `<line x1="${xx.toFixed(1)}" y1="${padT}" x2="${xx.toFixed(1)}" y2="${padT + ph}" stroke="#efe8dc" stroke-dasharray="3 3"/>`;
      grid += `<text x="${xx.toFixed(1)}" y="${H - 22}" text-anchor="middle" font-size="10.5" fill="#64748b">${Math.round(xv)}${isSpeed ? "d" : "%"}</text>`;
    }

    const axesLines = `
      <line x1="${padL}" y1="${padT}" x2="${padL}" y2="${padT + ph}" stroke="#94a3b8" stroke-width="1.3"/>
      <line x1="${padL}" y1="${padT + ph}" x2="${W - padR}" y2="${padT + ph}" stroke="#94a3b8" stroke-width="1.3"/>
      <text x="${padL + pw / 2}" y="${H - 5}" text-anchor="middle" font-size="11" font-weight="700" fill="#475569">${isSpeed ? "Median Days to First Decision (Lower = Faster)" : "Acceptance Rate (%) (Higher = Easier)"}</text>
      <text x="14" y="${padT + ph / 2}" text-anchor="middle" font-size="11" font-weight="700" fill="#475569" transform="rotate(-90 14 ${padT + ph / 2})">Clarivate IF</text>
    `;

    const bubbles = journals.map((j, idx) => {
      const col = CHART_PALETTE[idx % CHART_PALETTE.length];
      const cx = sx(j[xAxisKey]);
      const cy = sy(j.impactFactor);
      const r = 8 + Math.max(0, (j.match - 40) / 60) * 10;
      const shortName = j.name.length > 16 ? j.name.slice(0, 14) + "…" : j.name;
      return `
        <g>
          <circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${r.toFixed(1)}" fill="${col}" fill-opacity="0.78" stroke="#fff" stroke-width="1.8">
            <title>${_esc(j.name)} | IF: ${j.impactFactor} | Match: ${j.match}% | 1st Decision: ${j.firstDecisionDays}d | Accept: ${j.acceptanceRate}%</title>
          </circle>
          <text x="${cx.toFixed(1)}" y="${(cy + 3.5).toFixed(1)}" text-anchor="middle" font-size="9.5" font-weight="800" fill="#fff">${j.match}%</text>
          <text x="${cx.toFixed(1)}" y="${(cy - r - 4).toFixed(1)}" text-anchor="middle" font-size="10" font-weight="700" fill="#1e293b">${_esc(shortName)}</text>
        </g>
      `;
    }).join("");

    return `<svg viewBox="0 0 ${W} ${H}" style="width:100%; max-height:290px; display:block;">${grid}${axesLines}${bubbles}</svg>`;
  }

  // ---------- 10. Export Strategy Dossier & CSV Actions ----------

  function exportJournalStrategyDossier(mode = "print") {
    if (!FINDER_STATE.rhetoric || !FINDER_STATE.allScoredJournals.length) {
      _toast("Run a journal analysis first before exporting your strategy dossier.", "warn");
      return;
    }
    const pinned = _getPinnedJournalObjects();
    const targetList = pinned.length >= 2 ? pinned : FINDER_STATE.filteredJournals.slice(0, 12);
    const guide = AbstractRhetoricAnalyzer.getTailoringGuide(FINDER_STATE.rhetoric, FINDER_STATE.activeTailorFamily);

    if (mode === "csv") {
      JournalFinderExporter.exportEnrichedCsv(FINDER_STATE.filteredJournals);
      _toast("📊 Exported enriched Pro Journal Recommendations CSV!", "success");
      return;
    }

    JournalFinderExporter.exportDossierHtml({
      title: FINDER_STATE.title,
      abstract: FINDER_STATE.abstract,
      rhetoric: FINDER_STATE.rhetoric,
      tailorGuide: guide,
      journals: targetList,
      liveEvidence: FINDER_STATE.liveEvidence,
      aiMeta: FINDER_STATE.aiStatus
    }, { openPrint: mode === "print" });

    if (mode === "html") _toast("📄 Downloaded Submission Strategy Dossier (.html)!", "success");
  }

  // ---------- Global Window Bindings (Overrides Legacy app.js Hooks Cleanly) ----------
  global.initJournalFinderStudio = initJournalFinderStudio;
  global.preloadJournalFinderAI = preloadJournalFinderAI;
  global.setJournalFinderModel = setJournalFinderModel;
  global.handleJournalFinderFileUpload = handleJournalFinderFileUpload;
  global.updateAbstractWordCount = updateAbstractWordCountPro;
  global.loadSampleJournalAbstract = loadSampleJournalAbstractPro;
  global.importFromPlagiarismTab = importFromPlagiarismTabPro;
  global.clearJournalFinderInputs = clearJournalFinderInputsPro;
  global.runJournalFinderAnalysis = runJournalFinderAnalysisPro;
  global.applyJournalFilters = applyJournalFiltersPro;
  global.sortAndRenderJournalResults = sortAndRenderJournalResultsPro;
  global.resetJournalFilters = resetJournalFiltersPro;
  global.exportJournalRecommendationsCSV = () => exportJournalStrategyDossier("csv");
  global.exportJournalFinderList = () => exportJournalStrategyDossier("csv");
  global.exportJournalStrategyDossier = exportJournalStrategyDossier;
  global.selectJournalPhraseAnnotation = selectJournalPhraseAnnotation;
  global.setJournalTailorFamily = setJournalTailorFamily;
  global.setJournalTierTab = setJournalTierTab;
  global.toggleJournalLiveEvidence = toggleJournalLiveEvidence;
  global.togglePinJournalCompare = togglePinJournalCompare;
  global.clearPinnedJournals = clearPinnedJournals;
  global.openJournalCompareModal = openJournalCompareModal;
  global.closeJournalCompareModal = closeJournalCompareModal;
  global.sortJournalCompareTable = sortJournalCompareTable;
  global.setJournalScatterXAxis = setJournalScatterXAxis;

  document.addEventListener("DOMContentLoaded", () => {
    setTimeout(initJournalFinderStudio, 100);
  });
})(window);
