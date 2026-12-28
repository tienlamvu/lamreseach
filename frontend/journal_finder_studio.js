// ============================================================================
// Pro AI Journal Finder Studio — Dual-Mode Publishing Workbench (v375)
//   Mode 1: Quick Match (Title & Abstract + Contrastive Built-In AI + Rhetoric)
//   Mode 2: Full-Manuscript Audit & AI Predictive Match (4-Section Embeddings +
//           Full Bibliography Coupling & Recency + Hard Word/Figure Compliance)
//   Explorer: 553-Journal Verified Directory (Official Submission Guidelines)
//   Roadmap: Persistent Plan A/B/C Submission Pipeline
//   Cover Letter Studio: Delegated to JournalCoverLetterStudio (Genuine .docx)
// 100% Built-In On-Device Browser AI (ONNX Web Worker) · Zero External LLM Keys
// ============================================================================

(function (global) {
  "use strict";

  const SHORTLIST_STORAGE_KEY = "jf_shortlist_roadmap_v373";

  const GOAL_PRESETS = {
    balanced: { label: "Balanced", weights: { topic: 65, impact: 15, speed: 10, accept: 10, apc: 0 } },
    impact:   { label: "Max Impact / CAS Top", weights: { topic: 45, impact: 45, speed: 5, accept: 5, apc: 0 } },
    fast:     { label: "Fast Decision", weights: { topic: 45, impact: 10, speed: 35, accept: 10, apc: 0 } },
    zero_apc: { label: "$0 Mandatory APC", weights: { topic: 50, impact: 15, speed: 10, accept: 5, apc: 20 } },
    theory:   { label: "Pure Theory / DFT", weights: { topic: 60, impact: 15, speed: 10, accept: 15, apc: 0 } }
  };

  const ROADMAP_STATUSES = [
    "Shortlisted",
    "Formatting Manuscript",
    "Drafting Cover Letter",
    "Submitted",
    "Under Review",
    "Revision",
    "Accepted"
  ];

  function _loadShortlist() {
    try {
      const raw = localStorage.getItem(SHORTLIST_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (_) {
      return [];
    }
  }

  function _saveShortlist(list) {
    try {
      localStorage.setItem(SHORTLIST_STORAGE_KEY, JSON.stringify(list || []));
    } catch (_) {}
  }

  const FINDER_STATE = {
    worker: null,
    aiStatus: {
      status: "idle",
      modelId: "Xenova/all-MiniLM-L6-v2",
      backend: "not_loaded",
      progress: 0,
      message: "Built-In Neural AI: Ready (WebGPU / WASM)"
    },
    activeWorkspaceMode: "matcher", // "matcher" | "explorer" | "shortlist"
    analysisTier: "quick",          // "quick" (Mode 1) | "full" (Mode 2 Full-Manuscript Audit)
    fullManuscriptAudit: null,      // Full parsed structural + modality + bibliography audit (Mode 2)
    articleType: "research",        // "research" | "letter" | "review" | "methods"
    goalPreset: "balanced",         // "balanced" | "impact" | "fast" | "zero_apc" | "theory" | "custom"
    weights: { topic: 65, impact: 15, speed: 10, accept: 10, apc: 0 },
    resultsViewMode: "cards",       // "cards" | "table"
    rhetoricCollapsed: false,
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
    activeTierTab: "all", // "all" | "flagship" | "sweetspot" | "fast" | "specialist" | "zero_apc"
    activeTailorFamily: "nature_science",
    selectedAnnotationId: null,
    expandedEvidenceIds: new Set(),
    pinnedJournalIds: [], // 2–6 journals pinned for comparison
    compareSortCol: "match",
    compareSortDir: "desc",
    scatterXAxis: "firstDecisionDays",
    // Mode 2: Explorer state
    explorerViewMode: "table", // "table" | "cards"
    explorerFacets: new Set(),
    explorerLimit: 50,
    explorerFiltered: [],
    // Mode 3: Persistent Shortlist & Roadmap
    shortlist: _loadShortlist(),
    // Detail Drawer + On-Demand Live Papers
    detailJournalId: null,
    detailPapersCache: {},
    // Cover Letter Studio
    coverJournalId: null,
    coverTone: "flagship",
    coverAuthor: "Vu Tien Lam",
    coverAffil: "Department of Energy Science, Sungkyunkwan University, Suwon 16419, Republic of Korea",
    coverEmail: "lamvt.skku@gmail.com",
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

  function _findJournalById(id) {
    const scored = FINDER_STATE.allScoredJournals.find(j => j.id === id);
    if (scored) return scored;
    return _getCatalog().find(j => j.id === id) || null;
  }

  function _findJournalByName(name) {
    const n = String(name || "").trim().toLowerCase();
    if (!n) return null;
    const pool = FINDER_STATE.allScoredJournals.length ? FINDER_STATE.allScoredJournals : _getCatalog();
    return pool.find(j => j.name.toLowerCase() === n) ||
      pool.find(j => j.name.toLowerCase().includes(n) || n.includes(j.name.toLowerCase())) ||
      null;
  }

  function _guidelineUrl(j) {
    return (j && (j.submissionGuidelinesUrl || j.homepageUrl || j.url)) || "https://scholar.google.com/";
  }

  function _isReviewJournal(j) {
    return /\b(reviews?|accounts of|progress in|current opinion|annual review)\b/i.test(j.name) &&
      !/\b(physical review|national science review|nanotechnology reviews)\b/i.test(j.name);
  }

  function _isLetterJournal(j) {
    return /\b(letters?|communications?|express|rapid|horizons)\b/i.test(j.name) || j.firstDecisionDays <= 19;
  }

  function _isMethodsJournal(j) {
    return j.styleFamily === "computational_methods" ||
      /\b(computational|software|methods|informatics|machine learning|theory|simulation|modelling|modeling)\b/i.test(`${j.name} ${j.scope}`);
  }

  // ---------- 1. Built-In Browser ONNX Web Worker ----------

  function _ensureWorker() {
    if (FINDER_STATE.worker) return FINDER_STATE.worker;
    const w = new Worker("journal_semantic_worker.js?v=375", { type: "module" });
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
        FINDER_STATE.aiCalibration = msg.calibration || null;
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
    const presetLbl = GOAL_PRESETS[FINDER_STATE.goalPreset]?.label || "Custom Weights";
    const modeLbl = FINDER_STATE.analysisTier === "full" && FINDER_STATE.fullManuscriptAudit
      ? `Mode 2: Full-Manuscript Audit (${(FINDER_STATE.fullManuscriptAudit.bodyWords || 0).toLocaleString()}w · 4-Section AI)`
      : "Mode 1: Quick Match (Title & Abstract)";
    const parts = [
      modeLbl,
      `Goal: ${presetLbl}`,
      `Built-In AI: ${(ai.backend || "ready").toUpperCase()}${nNeural ? ` (${nNeural} scored)` : ""}`
    ];
    if (ev) {
      parts.push(`Live Literature: ${ev.totalWorksFetched} papers (${ev.matchedCatalogJournals} matched journals)`);
    }
    if (FINDER_STATE.citedDistribution?.totalMatchedCitations) {
      parts.push(`Cited refs matched: ${FINDER_STATE.citedDistribution.totalMatchedCitations} (${FINDER_STATE.citedDistribution.referenceRecencyPct || 0}% recent 5y)`);
    }
    _setStatusStrip(parts.join(" · "), "ready");
  }

  // ---------- 2. Initialization, Workspace Mode Switcher & Initial Dashboard ----------

  function initJournalFinderStudio() {
    if (FINDER_STATE.initialized) return;
    FINDER_STATE.initialized = true;

    const cat = _getCatalog();
    const counts = {};
    cat.forEach(j => { counts[j.publisher] = (counts[j.publisher] || 0) + 1; });
    const sortedPubs = Object.entries(counts).sort((a, b) => b[1] - a[1]);
    const pubOpts = `<option value="ALL">All Publishers (${cat.length} Verified Journals)</option>` +
      sortedPubs.map(([p, c]) => `<option value="${_esc(p)}">${_esc(p)} (${c})</option>`).join("");

    const pubSel = document.getElementById("finder-filter-publisher");
    if (pubSel && cat.length) pubSel.innerHTML = pubOpts;
    const expPubSel = document.getElementById("jf-exp-pub");
    if (expPubSel && cat.length) {
      expPubSel.innerHTML = `<option value="ALL">All Publishers (${sortedPubs.length})</option>` +
        sortedPubs.map(([p, c]) => `<option value="${_esc(p)}">${_esc(p)} (${c})</option>`).join("");
    }

    const subtitleEl = document.getElementById("jf-catalog-count-label");
    if (subtitleEl) {
      subtitleEl.textContent = `${cat.length} verified STEM journals · 100% on-device AI + live OpenAlex & Crossref evidence`;
    }

    // Drag & Drop support on both Mode 1 drop strip and Mode 2 Full-Manuscript Hero dropzone
    const dz = document.getElementById("jf-drop-zone");
    if (dz) {
      dz.addEventListener("dragover", (e) => { e.preventDefault(); dz.classList.add("drag-over"); });
      dz.addEventListener("dragleave", () => dz.classList.remove("drag-over"));
      dz.addEventListener("drop", (e) => {
        e.preventDefault();
        dz.classList.remove("drag-over");
        const f = e.dataTransfer?.files?.[0];
        if (f) handleJournalFinderFileUpload({ target: { files: [f] } });
      });
    }
    const fdz = document.getElementById("jf-full-dropzone");
    if (fdz) {
      fdz.addEventListener("dragover", (e) => { e.preventDefault(); fdz.classList.add("drag-over"); });
      fdz.addEventListener("dragleave", () => fdz.classList.remove("drag-over"));
      fdz.addEventListener("drop", (e) => {
        e.preventDefault();
        fdz.classList.remove("drag-over");
        const f = e.dataTransfer?.files?.[0];
        if (f) handleFullManuscriptAuditUpload({ target: { files: [f] } });
      });
    }

    _updateShortlistBadge();
    _renderInitialPortfolioDashboard();
    updateAbstractWordCountPro();
    _renderCompareTray();
  }

  function switchJournalAnalysisTier(tier) {
    initJournalFinderStudio();
    FINDER_STATE.analysisTier = tier === "full" ? "full" : "quick";
    document.querySelectorAll(".jf-dual-tier-btn").forEach(b => {
      b.classList.toggle("active", b.dataset.jftier === FINDER_STATE.analysisTier);
    });
    const heroWrap = document.getElementById("jf-mode2-hero-wrap");
    const dropStrip = document.getElementById("jf-drop-zone");
    const titleEl = document.getElementById("jf-input-card-title");
    const btnRun = document.getElementById("btn-run-finder");
    if (heroWrap) heroWrap.style.display = FINDER_STATE.analysisTier === "full" ? "block" : "none";
    if (dropStrip) dropStrip.style.display = FINDER_STATE.analysisTier === "full" ? "none" : "flex";
    if (titleEl) {
      titleEl.textContent = FINDER_STATE.analysisTier === "full"
        ? "📝 Extracted Manuscript Metadata & Strategy Goal"
        : "📝 Mode 1: Title, Abstract & Strategy Goal";
    }
    if (btnRun) {
      btnRun.innerHTML = FINDER_STATE.analysisTier === "full"
        ? "<span>📑 Run Full-Manuscript Predictive Match</span>"
        : "<span>⚡ Analyze &amp; Match 553 Journals</span>";
    }
    if (FINDER_STATE.analysisTier === "full" && FINDER_STATE.fullManuscriptAudit) {
      renderFullManuscriptAuditCard();
    }
  }

  function switchJournalFinderMode(mode) {
    initJournalFinderStudio();
    FINDER_STATE.activeWorkspaceMode = mode || "matcher";
    document.querySelectorAll(".jf-ws-tab").forEach(b => {
      b.classList.toggle("active", b.dataset.jfmode === FINDER_STATE.activeWorkspaceMode);
    });
    const mEl = document.getElementById("jf-mode-matcher");
    const eEl = document.getElementById("jf-mode-explorer");
    const sEl = document.getElementById("jf-mode-shortlist");
    if (mEl) mEl.style.display = mode === "matcher" ? "block" : "none";
    if (eEl) eEl.style.display = mode === "explorer" ? "block" : "none";
    if (sEl) sEl.style.display = mode === "shortlist" ? "block" : "none";

    if (mode === "explorer") renderJournalExplorer();
    else if (mode === "shortlist") renderShortlistWorkspace();
  }

  function jumpToExplorerWithFacet(facetKey) {
    FINDER_STATE.explorerFacets.clear();
    if (facetKey) FINDER_STATE.explorerFacets.add(facetKey);
    FINDER_STATE.explorerLimit = 50;
    const sEl = document.getElementById("jf-exp-search");
    if (sEl) sEl.value = "";
    const dEl = document.getElementById("jf-exp-disc");
    if (dEl) dEl.value = "ALL";
    const pEl = document.getElementById("jf-exp-pub");
    if (pEl) pEl.value = "ALL";
    switchJournalFinderMode("explorer");
  }

  function _renderInitialPortfolioDashboard() {
    const grid = document.getElementById("jf-portfolio-quick-grid");
    const cat = _getCatalog();
    if (grid && cat.length) {
      const q1Cnt = cat.filter(j => j.quartile === "Q1").length;
      const casTopCnt = cat.filter(j => j.casTop).length;
      const zeroApcCnt = cat.filter(j => (j.apcUsd || 0) === 0).length;
      const fastCnt = cat.filter(j => j.firstDecisionDays <= 21).length;
      const theoryCnt = cat.filter(j => j.theoryPolicy === "Yes — Core").length;
      const diamCnt = cat.filter(j => j.oaType === "Diamond OA").length;
      const tiles = [
        { facet: "q1", count: q1Cnt, title: "Q1 Verified", sub: "Clarivate JCR 2024" },
        { facet: "casTop", count: casTopCnt, title: "★ CAS Top", sub: "Tier 1 Elite Venues" },
        { facet: "zeroApc", count: zeroApcCnt, title: "$0 Mandatory APC", sub: "Hybrid & Diamond OA" },
        { facet: "fast", count: fastCnt, title: "Fast (≤ 21 days)", sub: "Rapid 1st decision" },
        { facet: "theoryCore", count: theoryCnt, title: "Pure-Theory Core", sub: "DFT / Simulation home" },
        { facet: "diamond", count: diamCnt, title: "Diamond OA", sub: "100% Free to publish" }
      ];
      grid.innerHTML = tiles.map(t => `
        <button type="button" class="jf-quick-cat-btn" onclick="jumpToExplorerWithFacet('${t.facet}')" title="Open 553-Journal Explorer filtered to ${t.title}">
          <strong>${t.count}</strong>
          <span>${t.title}</span>
          <small>${t.sub}</small>
        </button>
      `).join("");
    }

    const slPrev = document.getElementById("jf-initial-shortlist-preview");
    if (slPrev) {
      const sl = FINDER_STATE.shortlist || [];
      if (!sl.length) {
        slPrev.innerHTML = "";
      } else {
        const names = sl.slice(0, 4).map(it => {
          const j = _findJournalById(it.id);
          return j ? `<button type="button" class="jf-cascade-btn" onclick="openJournalDetailModal('${_esc(j.id)}')">Plan ${_esc(it.tier)}: ${_esc(j.name)}</button>` : "";
        }).filter(Boolean).join(" ");
        slPrev.innerHTML = `
          <div style="padding:9px 11px; background:#fffbeb; border:1px solid #fcd34d; border-radius:8px; font-size:11.8px;">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
              <strong style="color:#92400e;">⭐ Your Saved Shortlist (${sl.length})</strong>
              <button type="button" class="castep-link-btn" style="font-size:11.2px;" onclick="switchJournalFinderMode('shortlist')">Open Roadmap →</button>
            </div>
            <div style="display:flex; flex-wrap:wrap; gap:5px;">${names}</div>
          </div>
        `;
      }
    }
  }

  function updateAbstractWordCountPro() {
    const absEl = document.getElementById("finder-abstract-input");
    const badge = document.getElementById("finder-word-count-badge");
    if (!absEl || !badge) return;
    const words = absEl.value.trim().split(/\s+/).filter(Boolean).length;
    if (words === 0) {
      badge.innerHTML = `<span style="color:var(--text-muted);">0 words (or match by Title + Keywords)</span>`;
    } else if (words < 70) {
      badge.innerHTML = `<span style="color:#b45309; font-weight:700;">${words} words · Brief (expand for full rhetoric audit)</span>`;
    } else if (words <= 260) {
      badge.innerHTML = `<span style="color:#15803d; font-weight:700;">${words} words · Optimal abstract length</span>`;
    } else {
      badge.innerHTML = `<span style="color:#c2410c; font-weight:700;">${words} words · Above Nature/Science 150w limit</span>`;
    }
  }

  // ---------- 3. Article Type, Goal Presets & Live Weight Sliders ----------

  function setJournalArticleType(atype) {
    FINDER_STATE.articleType = atype || "research";
    document.querySelectorAll("#jf-article-type-group .jf-pill-opt").forEach(b => {
      b.classList.toggle("active", b.dataset.atype === FINDER_STATE.articleType);
    });
    if (FINDER_STATE.allScoredJournals.length) {
      _recomputeAllJournalScores();
      renderJournalFinderOutputs();
    }
  }

  function setJournalGoalPreset(presetKey) {
    const p = GOAL_PRESETS[presetKey] || GOAL_PRESETS.balanced;
    FINDER_STATE.goalPreset = presetKey;
    FINDER_STATE.weights = { ...p.weights };
    document.querySelectorAll("#jf-goal-preset-group .jf-pill-opt").forEach(b => {
      b.classList.toggle("active", b.dataset.jgoal === presetKey);
    });
    _syncWeightSlidersDOM();

    // Smart filter synergy for zero_apc & theory presets without locking the user in
    const tf = document.getElementById("finder-filter-theory-friendly");
    if (tf && presetKey === "theory") tf.checked = true;
    else if (tf && presetKey !== "theory" && presetKey !== "custom") tf.checked = false;

    if (FINDER_STATE.allScoredJournals.length) {
      _recomputeAllJournalScores();
      renderJournalFinderOutputs();
      _updateDoneStatusStrip();
    }
  }

  function toggleJournalWeightSliders() {
    const box = document.getElementById("jf-weights-drawer");
    if (!box) return;
    box.style.display = box.style.display === "none" ? "grid" : "none";
  }

  function _syncWeightSlidersDOM() {
    const w = FINDER_STATE.weights;
    const set = (k, v) => {
      const inp = document.getElementById(`jf-w-${k}`);
      const lbl = document.getElementById(`jf-w-${k}-val`);
      if (inp) inp.value = String(v);
      if (lbl) lbl.textContent = String(v);
    };
    set("topic", w.topic); set("impact", w.impact); set("speed", w.speed); set("accept", w.accept); set("apc", w.apc);
  }

  function updateJournalCustomWeights() {
    const g = (k) => Number(document.getElementById(`jf-w-${k}`)?.value || 0);
    FINDER_STATE.goalPreset = "custom";
    FINDER_STATE.weights = { topic: g("topic"), impact: g("impact"), speed: g("speed"), accept: g("accept"), apc: g("apc") };
    _syncWeightSlidersDOM();
    document.querySelectorAll("#jf-goal-preset-group .jf-pill-opt").forEach(b => b.classList.remove("active"));
    if (FINDER_STATE.allScoredJournals.length) {
      _recomputeAllJournalScores();
      renderJournalFinderOutputs();
      _updateDoneStatusStrip();
    }
  }

  function toggleJournalRhetoricCollapse() {
    FINDER_STATE.rhetoricCollapsed = !FINDER_STATE.rhetoricCollapsed;
    const body = document.getElementById("jf-rhetoric-body");
    const btn = document.getElementById("jf-toggle-rhet-btn");
    if (body) body.style.display = FINDER_STATE.rhetoricCollapsed ? "none" : "block";
    if (btn) btn.textContent = FINDER_STATE.rhetoricCollapsed ? "▸ Expand Audit" : "▾ Collapse";
  }

  function setJournalResultsView(viewMode) {
    FINDER_STATE.resultsViewMode = viewMode === "table" ? "table" : "cards";
    document.querySelectorAll("[data-jfview]").forEach(b => {
      b.classList.toggle("active", b.dataset.jfview === FINDER_STATE.resultsViewMode);
    });
    sortAndRenderJournalResultsPro();
  }

  // ---------- 4. Manuscript File Upload (Mode 1 & Mode 2 Full Audit), Samples & Plagiarism Import ----------

  function _applyParsedFullAudit(audit, autoSwitchFull = true) {
    FINDER_STATE.fullManuscriptAudit = audit;
    FINDER_STATE.uploadedFileName = audit.fileName;
    if (autoSwitchFull) switchJournalAnalysisTier("full");

    const tEl = document.getElementById("finder-title-input");
    const aEl = document.getElementById("finder-abstract-input");
    const kEl = document.getElementById("finder-keywords-input");
    const rEl = document.getElementById("finder-refs-input");
    const dLbl = document.getElementById("jf-drop-label");
    const fdLbl = document.getElementById("jf-full-drop-label");

    if (tEl && audit.title) tEl.value = audit.title;
    if (aEl && audit.abstract) aEl.value = audit.abstract;
    if (kEl && audit.keywords) kEl.value = audit.keywords;
    if (rEl && audit.referencesText) {
      rEl.value = audit.referencesText;
      const det = document.getElementById("jf-refs-details");
      if (det) det.open = true;
    }
    const summaryStr = `Loaded: ${audit.fileName} · ${(audit.bodyWords || audit.totalWords).toLocaleString()} body words · ${audit.figureCount} fig · ${audit.citedDistribution?.referenceCount || 0} refs`;
    if (dLbl) dLbl.textContent = summaryStr;
    if (fdLbl) fdLbl.textContent = `✅ ${summaryStr}`;

    renderFullManuscriptAuditCard();
    updateAbstractWordCountPro();
  }

  async function handleFullManuscriptAuditUpload(e) {
    const file = e?.target?.files?.[0];
    if (!file) return;
    try {
      switchJournalFinderMode("matcher");
      switchJournalAnalysisTier("full");
      _toast(`Deep-parsing full manuscript structure & bibliography from ${file.name}…`, "info");
      const audit = await JournalLiveEvidenceService.parseFullManuscriptDeep(file, _getCatalog());
      _applyParsedFullAudit(audit, true);
      _toast(`✅ Parsed ${file.name} (${audit.bodyWords.toLocaleString()} body words, ${audit.citedDistribution?.referenceCount || 0} refs). Running 4-Section AI Predictive Match…`, "success");
      runJournalFinderAnalysisPro({ preserveFullAudit: true });
    } catch (err) {
      _toast(`Could not parse ${file.name}: ${err.message}`, "error");
    } finally {
      if (e?.target) e.target.value = "";
    }
  }

  async function handleJournalFinderFileUpload(e) {
    const file = e?.target?.files?.[0];
    if (!file) return;
    try {
      _toast(`Extracting Title, Abstract, Sections & References from ${file.name}…`, "info");
      const audit = await JournalLiveEvidenceService.parseFullManuscriptDeep(file, _getCatalog());
      const isSubstantialDoc = (audit.bodyWords || 0) >= 450 || (audit.citedDistribution?.referenceCount || 0) >= 5;
      _applyParsedFullAudit(audit, isSubstantialDoc);
      if (isSubstantialDoc) {
        _toast(`✅ Full manuscript detected (${audit.bodyWords.toLocaleString()} body words). Switched to Mode 2 Deep Audit!`, "success");
        runJournalFinderAnalysisPro({ preserveFullAudit: true });
      } else {
        _toast(`✅ Extracted ${audit.fileName} (${audit.totalWords.toLocaleString()} words). Running analysis…`, "success");
        runJournalFinderAnalysisPro({ preserveFullAudit: false });
      }
    } catch (err) {
      _toast(`Could not parse ${file.name}: ${err.message}`, "error");
    } finally {
      if (e?.target) e.target.value = "";
    }
  }

  function renderFullManuscriptAuditCard() {
    const host = document.getElementById("jf-full-audit-card");
    const a = FINDER_STATE.fullManuscriptAudit;
    if (!host) return;
    if (!a) {
      host.style.display = "none";
      host.innerHTML = "";
      return;
    }
    host.style.display = "block";
    const sw = a.sectionWordCounts || {};
    const maxSecW = Math.max(100, sw.abstract || 0, sw.introduction || 0, sw.methods || 0, sw.results || 0, sw.conclusion || 0, sw.other || 0);
    const secRows = [
      { label: "Abstract", w: sw.abstract || 0 },
      { label: "Introduction", w: sw.introduction || 0 },
      { label: "Methods", w: sw.methods || 0 },
      { label: "Results & Disc.", w: (sw.results || 0) + (sw.other || 0) },
      { label: "Conclusions", w: sw.conclusion || 0 }
    ];
    const cited = a.citedDistribution || {};
    const topCited = cited.topCited || [];
    const recencyCol = (cited.referenceRecencyPct || 0) >= 50 ? "#15803d" : ((cited.referenceRecencyPct || 0) >= 35 ? "#b45309" : "#b91c1c");

    host.innerHTML = `
      <div class="jf-full-audit-card">
        <div style="display:flex; justify-content:space-between; align-items:flex-start; flex-wrap:wrap; gap:8px;">
          <div>
            <div style="font-size:13.2px; font-weight:800; color:var(--primary-deep);">
              📊 Full-Manuscript Structural &amp; Bibliographic Audit — <span style="color:var(--text-main);">${_esc(a.fileName)}</span>
            </div>
            <div style="font-size:11.4px; color:var(--text-secondary); margin-top:2px;">
              ${a.authorsText ? `<strong>Authors:</strong> ${_esc(a.authorsText.slice(0, 120))} · ` : ""}
              ${a.primaryAffiliation ? `<strong>Affiliation:</strong> ${_esc(a.primaryAffiliation.slice(0, 95))}` : ""}
              ${a.correspondingEmail ? ` · <strong>Email:</strong> ${_esc(a.correspondingEmail)}` : ""}
            </div>
          </div>
          <span class="jf-meta-pill ${a.isPureTheory ? "is-ref" : "is-diamond"}">${_esc(a.modality)}</span>
        </div>

        <div class="jf-audit-kpi-row">
          <div class="jf-audit-kpi">
            <span>Body / Total Words</span>
            <strong>${(a.bodyWords || 0).toLocaleString()}w</strong>
            <small>Total incl. refs: ${(a.totalWords || 0).toLocaleString()}w</small>
          </div>
          <div class="jf-audit-kpi">
            <span>Abstract Length</span>
            <strong style="color:${(a.abstractWords || 0) > 250 ? "#b91c1c" : "#15803d"};">${a.abstractWords || 0}w</strong>
            <small>${(a.abstractWords || 0) <= 150 ? "Fits Nature / Science" : ((a.abstractWords || 0) <= 250 ? "Fits Q1 / ACS / APS" : "Trim for strict limits")}</small>
          </div>
          <div class="jf-audit-kpi">
            <span>Visual &amp; Math Assets</span>
            <strong>${a.figureCount} Fig · ${a.tableCount} Tab</strong>
            <small>${a.equationCount} eqs · ${a.hasSupplementary ? "✓ SI detected" : "No SI mentioned"}</small>
          </div>
          <div class="jf-audit-kpi">
            <span>References &amp; 5-Yr Recency</span>
            <strong style="color:${recencyCol};">${cited.referenceCount || 0} refs · ${cited.referenceRecencyPct || 0}%</strong>
            <small>${cited.totalMatchedCitations || 0} mapped to catalog</small>
          </div>
          <div class="jf-audit-kpi">
            <span>Evidence Strength</span>
            <strong style="color:var(--primary-deep);">${a.evidenceStrengthScore || 0}/100</strong>
            <small>${a.expEvidenceCount || 0} exp · ${a.theoryEvidenceCount || 0} theory signals</small>
          </div>
        </div>

        <div class="jf-audit-grid-2">
          <div class="jf-audit-box">
            <div class="jf-audit-box-title">Section Length Anatomy &amp; Cited-Journal Coupling</div>
            ${secRows.map(s => `
              <div class="jf-audit-sec-row">
                <span>${_esc(s.label)}</span>
                <div class="jf-audit-sec-track"><div class="jf-audit-sec-fill" style="width:${Math.min(100, Math.round((s.w / maxSecW) * 100))}%;"></div></div>
                <strong>${s.w.toLocaleString()}w</strong>
              </div>
            `).join("")}
            <div style="margin-top:8px; padding-top:7px; border-top:1px dashed var(--border-color); font-size:11.3px;">
              <strong style="color:var(--text-secondary);">Top Cited Journals in Your References:</strong>
              <div style="display:flex; flex-wrap:wrap; gap:5px; margin-top:5px;">
                ${topCited.length
                  ? topCited.slice(0, 7).map(c => `<span class="jf-meta-pill is-ref">${_esc(c.name)} (${c.count}×)</span>`).join("")
                  : `<span style="color:var(--text-muted);">No standard journal citations parsed from bibliography.</span>`}
              </div>
            </div>
          </div>

          <div class="jf-audit-box">
            <div class="jf-audit-box-title">Pre-Submission Formatting &amp; Editorial Bottlenecks</div>
            <ul style="margin:0 0 0 16px; padding:0; font-size:11.6px; color:var(--text-main); line-height:1.5;">
              ${(a.bottlenecks || []).map(b => `<li style="margin-bottom:4px;">${_esc(b)}</li>`).join("")}
            </ul>
            ${(a.expEvidenceTerms?.length || a.theoryEvidenceTerms?.length) ? `
              <div style="margin-top:7px; padding-top:6px; border-top:1px dashed var(--border-color); font-size:11px; color:var(--text-secondary);">
                ${a.theoryEvidenceTerms?.length ? `<div><strong>Computational signals:</strong> ${_esc(a.theoryEvidenceTerms.slice(0, 6).join(", "))}</div>` : ""}
                ${a.expEvidenceTerms?.length ? `<div><strong>Experimental signals:</strong> ${_esc(a.expEvidenceTerms.slice(0, 6).join(", "))}</div>` : ""}
              </div>
            ` : ""}
          </div>
        </div>
      </div>
    `;
  }

  function loadSampleFullManuscriptPro(sampleId = 1) {
    switchJournalFinderMode("matcher");
    switchJournalAnalysisTier("full");
    let fullText = "";
    let fileName = "";
    if (sampleId === 2) {
      fileName = "LLZTO_Garnet_Solid_Electrolyte_Full_Manuscript.docx";
      fullText = `Grain boundary impedance suppression and dendritic lithium propagation mitigation in Ta-doped garnet solid-state electrolytes (Li6.4La3Zr1.4Ta0.6O12)
Vu Tien Lam1, Minjae Park1, Seong Chu Lim1,2*
1Department of Energy Science, Sungkyunkwan University, Suwon 16419, Republic of Korea
2Department of Smart Fabrication Technology, Sungkyunkwan University, Suwon 16419, Republic of Korea
*Correspondence: seonglim@skku.edu

Abstract
All-solid-state lithium metal batteries promise superior energy density and intrinsic safety compared to conventional liquid-electrolyte systems. However, rapid dendritic lithium propagation along ceramic grain boundaries remains a catastrophic failure bottleneck. Here, we engineer dense, sub-micron grained Li6.4La3Zr1.4Ta0.6O12 (LLZTO) garnet solid electrolytes via rapid induction spark plasma sintering and interface engineering. In-situ synchrotron X-ray diffraction, electrochemical impedance spectroscopy (EIS), and aberration-corrected HAADF-STEM combined with density functional theory (DFT) nudged elastic band calculations uncover the atomic structure and lithium-ion transport kinetics across grain boundaries. Tantalum substitution lowers the grain-boundary activation energy to 0.28 eV, delivering a room-temperature ionic conductivity of 1.34 mS/cm. Symmetrical Li|LLZTO|Li cells achieve a critical current density exceeding 2.4 mA/cm² and stable cycling over 1,200 hours without short-circuiting. In-situ XPS depth profiling reveals a dynamically self-healing Li-Al alloy interfacial interlayer that suppresses interphase degradation.

Keywords: LLZTO, garnet solid electrolyte, lithium dendrite, solid-state battery, HAADF-STEM, DFT, EIS

1. Introduction
Solid-state lithium metal batteries represent a transformative pathway toward high-energy-density electric vehicle storage. Among inorganic solid electrolytes, cubic garnet Li7La3Zr2O12 (LLZO) exhibits high bulk ionic conductivity and chemical stability against metallic lithium. Nevertheless, polycrystalline LLZO ceramics suffer from electronic leakage and mechanical failure at grain boundaries during high-rate stripping and plating, leading to rapid lithium filament propagation. Previous investigations have examined wet-chemical surface cleaning and atomic layer deposition interlayers, yet atomic-scale correlations between local tantalum segregation, grain-boundary space-charge layers, and critical current density remain incomplete.

2. Experimental and Computational Methods
Dense Ta-doped Li6.4La3Zr1.4Ta0.6O12 pellets (relative density 98.7%) were synthesized via rapid induction spark plasma sintering at 1050 °C for 8 minutes under 50 MPa uniaxial pressure. Structural characterization was performed using synchrotron X-ray diffraction (XRD), Raman spectroscopy, and aberration-corrected HAADF-STEM equipped with EELS. Electrochemical impedance spectroscopy (EIS) measurements were conducted from 1 MHz to 0.1 Hz across 25–100 °C. Symmetrical Li|LLZTO|Li coin cells and full Li|LLZTO|NCM811 cells were tested using galvanostatic cycling with error bars evaluated across 5 replicate cells. First-principles DFT calculations within VASP (GGA-PBE, 520 eV plane-wave cutoff, 4x4x4 Monkhorst-Pack k-mesh) and climbing-image nudged elastic band (CI-NEB) simulations were carried out to determine Li-ion migration barriers across Sigma-5 grain boundaries. Additional micrographs and convergence tests are provided in Supplementary Information (Fig. S1–S6).

3. Results and Discussion
Fig. 1 presents the synchrotron XRD refinement confirming pure cubic Ia-3d garnet symmetry with zero pyrochlore impurity phases. Fig. 2 shows aberration-corrected HAADF-STEM micrographs across high-angle grain boundaries, revealing coherent lattice matching and suppressed lithium carbonate segregation. As quantified in Table 1 and Fig. 3, EIS Nyquist plots demonstrate a grain-boundary resistance reduction of 72%, yielding a total room-temperature ionic conductivity of 1.34 mS/cm and an activation energy of 0.28 eV (Eq. (1)). First-principles CI-NEB barrier profiles (Fig. 4) corroborate that Ta5+ substitution flattens the local electrostatic potential landscape along the 24d–96h–24d migration pathway. Furthermore, symmetrical Li|LLZTO|Li cells (Fig. 5 and Table 2) exhibit a critical current density of 2.45 mA/cm² and maintain a low polarization overpotential of 24 mV over 1,200 hours at 0.5 mA/cm². In-situ XPS depth profiling (Fig. 6) confirms formation of a self-healing Li-Al alloy interlayer that eliminates interfacial voids during cycling.

4. Conclusions
By combining rapid spark plasma sintering, atomic-resolution HAADF-STEM, operando EIS, and DFT CI-NEB modeling, we establish a scalable microstructural design strategy that suppresses grain-boundary dendrite penetration in garnet solid-state electrolytes and enables durable high-rate lithium metal batteries.

References
[1] J. Janek and W. G. Zeier, Nature Energy 8, 230 (2023).
[2] K. B. Hatzell et al., ACS Energy Lett. 5, 922 (2020).
[3] F. Han et al., Nature Energy 4, 187 (2019).
[4] C. Wang et al., Energy Environ. Sci. 14, 2577 (2021).
[5] Y. Ren et al., Joule 6, 1520 (2022).
[6] T. Krauskopf et al., Chem. Rev. 120, 7745 (2020).
[7] Z. Ning et al., Nature Materials 20, 1121 (2021).
[8] X. Han et al., Adv. Mater. 33, 2100456 (2021).
[9] H. Huo et al., Energy Storage Mater. 54, 120 (2023).
[10] S. Lou et al., Adv. Energy Mater. 13, 2204012 (2023).
[11] M. Balaish et al., Nature Energy 6, 227 (2021).
[12] A. Banerjee et al., Chem. Rev. 120, 6878 (2020).
[13] L. Xu et al., Joule 5, 1140 (2021).
[14] J. Kasemchainan et al., Nature Materials 18, 1105 (2019).
[15] Y. Zhu et al., Energy Environ. Sci. 15, 2410 (2022).
[16] P. Albertus et al., ACS Energy Lett. 6, 1399 (2021).
[17] R. Hongahally Basappa et al., J. Power Sources 521, 230921 (2022).
[18] D. Rettenwander et al., Chem. Mater. 33, 4120 (2021).
[19] W. Ping et al., Nature Energy 8, 512 (2023).
[20] K. Lee et al., Adv. Funct. Mater. 34, 2311042 (2024).
[21] S. Kim et al., Energy Storage Mater. 65, 103112 (2024).
[22] J. Park et al., Adv. Energy Mater. 14, 2401120 (2024).`;
    } else {
      fileName = "Janus_MoSSe_Stoner_Valley_Hall_Full_Manuscript.docx";
      fullText = `Electrically tunable Stoner magnetism and valley Hall transport in monolayer Janus MoSSe
Vu Tien Lam1, Seong Chu Lim1,2*
1Department of Energy Science, Sungkyunkwan University, Suwon 16419, Republic of Korea
2Department of Smart Fabrication Technology, Sungkyunkwan University, Suwon 16419, Republic of Korea
*Correspondence: lamvt.skku@gmail.com

Abstract
Electrical control of magnetism and valley degrees of freedom in two-dimensional non-magnetic semiconductors is highly desirable for ultra-low-power spintronic and valleytronic logic devices. Because Janus transition metal dichalcogenide monolayers possess an intrinsic out-of-plane electric dipole moment due to broken mirror symmetry, perpendicular electric fields offer a direct handle on their electronic structure. Here, using first-principles density functional theory (DFT) calculations with spin-orbit coupling (SOC) and Wannier-interpolated Berry curvature analysis, we demonstrate that a vertical electric field of Ez = 0.85 V/Å induces a giant Stark shift that drives a nearly free-electron (NFE) conduction band across the Fermi level in pristine Janus MoSSe. The resulting sharp van Hove singularity in the density of states triggers an insulator-to-metal transition and satisfies the Stoner criterion, stabilizing itinerant ferromagnetism with a magnetic moment of 0.42 µB per formula unit. Concurrently, broken time-reversal and inversion symmetries lift the K/K' valley degeneracy by 68 meV and produce a giant opposing Berry curvature (±46 Å²) enabling electrically switchable anomalous valley Hall transport.

Keywords: Janus MoSSe, Stoner ferromagnetism, valley Hall effect, Berry curvature, Rashba spin-orbit coupling, DFT, CASTEP, spintronics

1. Introduction
Two-dimensional (2D) transition metal dichalcogenides (TMDs) such as MoS2 and WSe2 host coupled spin-valley physics governed by broken spatial inversion symmetry and strong spin-orbit coupling. However, realizing nonvolatile magnetic ordering and valley polarization in pristine non-magnetic TMDs typically requires external magnetic fields, magnetic doping, or proximity coupling to ferromagnetic substrates, which introduce interfacial disorder and limit device scalability. Recently synthesized Janus MoSSe monolayers break out-of-plane mirror symmetry, generating an intrinsic built-in vertical electric field and pronounced Rashba spin splitting at the Gamma point. Exploiting external vertical electric fields to modulate both the intrinsic dipole and high-lying nearly free-electron states provides an all-electrical route toward switchable 2D ferromagnetism without chemical substitution.

2. Computational Methods
All first-principles calculations were performed using plane-wave density functional theory implemented in CASTEP and cross-validated in VASP with the Perdew-Burke-Ernzerhof (GGA-PBE) exchange-correlation functional and Grimme DFT-D3 van der Waals corrections. Norm-conserving relativistic pseudopotentials with explicit spin-orbit coupling (SOC) were employed using a plane-wave kinetic energy cutoff of 700 eV and a dense 18x18x1 Monkhorst-Pack k-point grid. A vacuum slab exceeding 25 Å along the z-direction with dipole correction prevented spurious periodic interactions. Structural relaxation converged forces below 0.005 eV/Å and total energy tolerance to 1e-7 eV/atom. Phonon dispersion spectra and 10 ps ab-initio molecular dynamics (AIMD) simulations at 300 K confirmed dynamical and thermal stability under high electric fields. Berry curvature and anomalous Hall conductivity were evaluated via Wannier90 maximally localized Wannier functions on a 300x300 k-mesh (Eq. (1)–(3)). Convergence benchmarks for cutoff energy, k-mesh, and HSE06 hybrid functional validation are documented in Supplementary Information.

3. Results and Discussion
Fig. 1 illustrates the crystal structure, electrostatic potential profile, and intrinsic dipole difference (ΔΦ = 0.74 eV) of monolayer Janus MoSSe. Under an applied perpendicular electric field Ez ranging from -1.0 to +1.0 V/Å, the band gap narrows linearly due to the giant Stark effect (Fig. 2). At the critical threshold Ez = 0.85 V/Å, the interlayer nearly free-electron (NFE) state shifts below the Fermi energy, creating an abrupt peak in the electronic density of states N(EF) = 4.6 states/eV (Table 1). According to the Stoner criterion I·N(EF) > 1 (Eq. (2)), spontaneous spin splitting emerges, yielding an itinerant ferromagnetic ground state lower in energy by 14.2 meV/f.u. relative to the non-magnetic state (Fig. 3). Relativistic SOC band structures in Fig. 4 reveal pronounced valley splitting of 68 meV between the K and K' valleys alongside a tunable Rashba parameter αR = 0.92 eV·Å around the Gamma valley. Integrating the Wannier Berry curvature Ωz(k) across the hexagonal Brillouin zone (Fig. 5 and Table 2) yields contrasting peaks of +46.4 Å² at K and -41.8 Å² at K', producing a finite anomalous valley Hall conductivity measurable via nonlocal Hall bar geometry.

4. Conclusions
Our first-principles investigation establishes an all-electrical mechanism to induce Stoner ferromagnetism and tunable valley Hall transport in pristine Janus MoSSe monolayers via giant Stark shifting of nearly free-electron states. These quantitative predictions provide experimentally accessible signatures for gate-controlled 2D spintronic and valleytronic memories.

References
[1] A.-Y. Lu et al., Nature Nanotechnology 12, 744 (2017).
[2] J. Zhang et al., ACS Nano 11, 8192 (2017).
[3] T. Hu et al., Phys. Rev. B 97, 235404 (2018).
[4] Q.-F. Yao et al., Phys. Rev. B 95, 165401 (2017).
[5] Y. C. Cheng et al., Europhys. Lett. 102, 57001 (2013).
[6] L. Dong et al., ACS Nano 11, 8242 (2017).
[7] M. Yagmurcukardes et al., Appl. Phys. Rev. 7, 011311 (2020).
[8] K. F. Mak et al., Nature Physics 10, 344 (2014).
[9] D. Xiao et al., Phys. Rev. Lett. 108, 196802 (2012).
[10] C. Gong et al., Nature 546, 265 (2017).
[11] B. Huang et al., Nature 546, 270 (2017).
[12] S. Jiang et al., Nature Materials 17, 406 (2018).
[13] T. Cao et al., Phys. Rev. Lett. 114, 236602 (2015).
[14] Y. Guo et al., npj Comput. Mater. 7, 180 (2021).
[15] W. Zhou et al., Phys. Rev. B 104, 125410 (2021).
[16] H. Chen et al., Phys. Rev. B 106, 085412 (2022).
[17] L. Zhang et al., Nano Lett. 22, 4120 (2022).
[18] J. Wang et al., Phys. Rev. Mater. 7, 044002 (2023).
[19] X. Liu et al., npj Comput. Mater. 9, 88 (2023).
[20] M. Li et al., Phys. Rev. B 108, 195418 (2023).
[21] Y. Kim et al., ACS Nano 18, 5210 (2024).
[22] S. Park et al., Comput. Mater. Sci. 235, 112810 (2024).
[23] R. Zhao et al., Phys. Rev. B 110, 064415 (2024).
[24] K. Wu et al., J. Mater. Chem. C 12, 9120 (2024).`;
    }
    const audit = JournalLiveEvidenceService.parseFullTextAuditFromString(fullText, fileName, "docx", _getCatalog());
    _applyParsedFullAudit(audit, true);
    _toast(`📑 Loaded Mode 2 full sample (${audit.bodyWords.toLocaleString()} body words, ${audit.figureCount} figs, ${audit.citedDistribution?.referenceCount || 0} refs). Running 4-Section AI Predictive Match…`, "success");
    runJournalFinderAnalysisPro({ preserveFullAudit: true });
  }

  function importFullFromPlagiarismTabPro() {
    switchJournalFinderMode("matcher");
    switchJournalAnalysisTier("full");
    const ms = global.PLAG_STATE?.manuscript;
    const textSource = ms?.fullText || global.currentPlagResults?.fullText || global.currentPlagFile?.text || "";
    if (!textSource || textSource.trim().length < 150) {
      _toast("No full manuscript loaded in Plagiarism Check yet. Upload a .docx/.pdf here or load a built-in full sample.", "warn");
      return;
    }
    const audit = JournalLiveEvidenceService.parseFullTextAuditFromString(textSource, ms?.fileName || "Plagiarism_Imported.docx", "docx", _getCatalog());
    _applyParsedFullAudit(audit, true);
    _toast(`✅ Imported full manuscript (${audit.bodyWords.toLocaleString()} body words) for Mode 2 Deep Audit!`, "success");
    runJournalFinderAnalysisPro({ preserveFullAudit: true });
  }

  function loadSampleJournalAbstractPro(sampleId) {
    switchJournalFinderMode("matcher");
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
    switchJournalAnalysisTier("quick");
    FINDER_STATE.fullManuscriptAudit = null;
    renderFullManuscriptAuditCard();
    runJournalFinderAnalysisPro({ preserveFullAudit: false });
  }

  function importFromPlagiarismTabPro() {
    switchJournalFinderMode("matcher");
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
    switchJournalAnalysisTier("quick");
    FINDER_STATE.fullManuscriptAudit = null;
    renderFullManuscriptAuditCard();
    runJournalFinderAnalysisPro({ preserveFullAudit: false });
  }

  function clearJournalFinderInputsPro() {
    ["finder-title-input", "finder-abstract-input", "finder-keywords-input", "finder-refs-input", "jf-results-quick-search"].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.value = "";
    });
    const dLbl = document.getElementById("jf-drop-label");
    if (dLbl) dLbl.textContent = "Drop manuscript (.docx, .pdf, .tex, .md) or click to auto-extract Title, Abstract & Refs";
    const fdLbl = document.getElementById("jf-full-drop-label");
    if (fdLbl) fdLbl.textContent = "Drop your complete manuscript (.docx, .pdf, .tex, .md) here — or click to browse";
    FINDER_STATE.title = "";
    FINDER_STATE.abstract = "";
    FINDER_STATE.keywords = "";
    FINDER_STATE.fullManuscriptAudit = null;
    FINDER_STATE.rhetoric = null;
    FINDER_STATE.liveEvidence = null;
    FINDER_STATE.neuralScoresById = {};
    FINDER_STATE.allScoredJournals = [];
    FINDER_STATE.filteredJournals = [];
    FINDER_STATE.citedDistribution = null;
    FINDER_STATE.selectedAnnotationId = null;
    renderFullManuscriptAuditCard();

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
    _renderInitialPortfolioDashboard();
    updateAbstractWordCountPro();
  }

  // ---------- 5. Multi-Factor Scoring Engine (AI + OpenAlex + Rhetoric + Goal Weights + Article Type) ----------

  const CONCEPT_DEFS = [
    { id: "2d-nano", name: "2D Materials & Nanotech", icon: "🔬", re: /\b(2d|two-dimensional|tmd|tmds|mos2|ws2|wse2|mose2|monolayer|bilayer|heterostructure|heterobilayer|janus|mosse|mxene|graphene|van der waals|cvd|nanosheet)\b/i },
    { id: "energy-storage", name: "Solid Electrolytes & Batteries", icon: "🔋", re: /\b(solid electrolyte|battery|batteries|garnet|llzo|llzto|lithium metal|dendrite|all-solid-state|anode|cathode|ionic conductivity|supercapacitor|critical current density)\b/i },
    { id: "physics-condmat", name: "Condensed Matter Physics & DFT", icon: "💻", re: /\b(dft|density functional theory|first-principles|vasp|castep|band structure|topological|ferromagnet|curie|quantum anomalous hall|chern|spin-orbit|rashba|berry curvature|valley|spintronics|superconduct|stoner)\b/i },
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
    const fullAudit = (FINDER_STATE.analysisTier === "full" && FINDER_STATE.fullManuscriptAudit) ? FINDER_STATE.fullManuscriptAudit : null;
    const isFullMode = Boolean(fullAudit);
    const citedDist = FINDER_STATE.citedDistribution || fullAudit?.citedDistribution || null;
    const neuralMap = FINDER_STATE.neuralScoresById || {};
    const atype = FINDER_STATE.articleType || "research";
    const wCfg = FINDER_STATE.weights || GOAL_PRESETS.balanced.weights;
    const wSum = Math.max(1, wCfg.topic + wCfg.impact + wCfg.speed + wCfg.accept + wCfg.apc);

    const extraBodySnippet = fullAudit
      ? `${fullAudit.embeddingSections?.methods || ""} ${fullAudit.embeddingSections?.resultsConclusions || ""}`
      : "";
    const combined = `${title} ${keywords} ${abstract} ${extraBodySnippet}`.toLowerCase();
    const titleLower = `${title} ${keywords}`.toLowerCase();
    const absWords = abstract.trim().split(/\s+/).filter(Boolean).length;
    const hasAbstract = absWords >= 20;
    const wordCount = rhetoric?.wordCount || absWords;
    const isTooShort = hasAbstract && wordCount < 35;
    const isBrief = hasAbstract && wordCount < 70;

    const activeDiscs = new Set();
    const concepts = [];
    for (const c of CONCEPT_DEFS) {
      if (c.re.test(combined)) {
        concepts.push(c);
        activeDiscs.add(c.id === "software-ai" ? "physics-condmat" : c.id);
      }
    }
    FINDER_STATE.detectedConcepts = concepts;

    const isPureTheory = fullAudit
      ? Boolean(fullAudit.isPureTheory)
      : (Boolean(rhetoric?.isPureTheory) || (FINDER_STATE.goalPreset === "theory"));
    const hasExp = fullAudit
      ? Boolean(fullAudit.expEvidenceCount >= 2)
      : Boolean(rhetoric?.expSignals?.length >= 1);
    const hasBreakthrough = /\b(room-temperature|quantum anomalous hall|chern insulator|dissipationless|paradigm|transformative|record|commercialization|grand challenge|self-healing)\b/i.test(combined);
    const qualifiesUltra = hasAbstract && !isTooShort && wordCount >= 80 && hasBreakthrough && hasExp && ((rhetoric?.quantTokens?.length || 0) >= 2 || (fullAudit?.quantNumbers || 0) >= 4);

    const maxLiveCount = liveEv
      ? Math.max(1, ...Object.values(liveEv.byJournalId || {}).map(v => v.count || 0))
      : 1;
    const maxCitedCount = citedDist && citedDist.countsByJournalId
      ? Math.max(1, ...Object.values(citedDist.countsByJournalId).map(v => Number(v) || 0))
      : 1;
    const hasAnyCitations = Boolean(citedDist && citedDist.totalMatchedCitations > 0);
    const citedPublishers = new Set((citedDist?.topCited || []).map(c => c.publisher).filter(Boolean));

    const scored = catalog.map(j => {
      const matchedKeywords = [];
      const titleKeywords = [];
      for (const kw of (j.keywords || [])) {
        if (_matchKw(kw, combined)) {
          matchedKeywords.push(kw);
          if (_matchKw(kw, titleLower)) titleKeywords.push(kw);
        }
      }

      // 1) Calibrated Lexical + Discipline Scope Score (0–100) — strict separation prevents inflation!
      const jDisc = j.discipline || "multidisciplinary";
      const jSec = j.secondaryDisciplines || [];
      const primaryDiscHit = activeDiscs.has(jDisc);
      const secDiscHit = jSec.some(d => activeDiscs.has(d));
      let discAlign = 4;
      if (primaryDiscHit) discAlign = 34;
      else if (secDiscHit) discAlign = 24;
      else if (jDisc === "multidisciplinary") discAlign = matchedKeywords.length >= 2 ? 16 : 8;

      const kwAlign = Math.min(54, matchedKeywords.length * 8.5 + titleKeywords.length * 6.5);
      const citedCnt = citedDist?.countsByJournalId?.[j.id] || 0;
      const citeBonus = Math.min(18, citedCnt * 6);

      let scopeFit = Math.min(98, Math.round(discAlign + kwAlign + citeBonus));
      if (isTooShort) scopeFit = Math.round(scopeFit * 0.55);
      else if (isBrief) scopeFit = Math.round(scopeFit * 0.80);

      // Article-Type Steering (Research / Review / Rapid Letter / Methods)
      const isRevJ = _isReviewJournal(j);
      const isLetJ = _isLetterJournal(j);
      const isMethJ = _isMethodsJournal(j);
      const isReviewMs = atype === "review" || /\b(review|comprehensive review|perspective|roadmap|survey of recent|overview of recent)\b/i.test(`${title} ${abstract.slice(0, 260)}`);
      let reviewOnlyMismatch = false;

      if (atype === "review") {
        if (isRevJ) scopeFit = Math.min(98, scopeFit + 18);
        else scopeFit = Math.max(15, scopeFit - 12);
      } else if (isRevJ && !isReviewMs) {
        scopeFit = Math.max(10, scopeFit - 36);
        reviewOnlyMismatch = true;
      } else if (atype === "letter" && isLetJ) {
        scopeFit = Math.min(98, scopeFit + 10);
      } else if (atype === "methods" && isMethJ) {
        scopeFit = Math.min(98, scopeFit + 14);
      }

      // Theory-only compatibility (Mode 2 verifies full Methods + Results sections!)
      let theoryWarning = "";
      if (reviewOnlyMismatch) {
        theoryWarning = "Review-only journal — original research articles are desk-rejected unless submitted as a comprehensive review.";
      } else if (isPureTheory && j.theoryPolicy === "Requires Experimental Validation") {
        scopeFit = Math.max(12, scopeFit - 30);
        theoryWarning = isFullMode
          ? "Full-manuscript Methods & Results are purely computational — this journal strictly requires experimental validation."
          : "Editorial scope strictly expects experimental validation; pure DFT/theory faces high desk rejection.";
      } else if (isPureTheory && j.theoryPolicy === "Yes — High Bar" && !rhetoric?.hasExpPrediction) {
        scopeFit = Math.max(18, scopeFit - 12);
        theoryWarning = "Accepts theory only with exceptional novelty & explicit experimental testability.";
      } else if (isPureTheory && j.theoryPolicy === "Yes — Core") {
        scopeFit = Math.min(98, scopeFit + 6);
      }

      // 2) Built-In Contrastive Neural AI Semantic Topic Score (0–100)
      // Un-embedded long-tail journals are capped <= 52% (Out of Scope) so they never falsely enter Strong Matches (>=75%)
      const neuralHit = neuralMap[j.id];
      const semanticTopic = neuralHit
        ? neuralHit.semanticPct
        : Math.min(52, Math.max(12, Math.round(scopeFit * 0.65 + 4)));

      // 3) Live OpenAlex / Crossref Empirical Overlap Score (0–100)
      const liveBucket = liveEv?.byJournalId?.[j.id] || null;
      const liveMatchCount = liveBucket ? liveBucket.count : 0;
      let liveLitScore = 0;
      if (liveMatchCount > 0) {
        liveLitScore = Math.min(99, Math.round(58 + (liveMatchCount / maxLiveCount) * 39));
      } else if (citedCnt > 0) {
        liveLitScore = Math.min(86, 48 + citedCnt * 12);
      } else {
        liveLitScore = Math.min(55, Math.round(scopeFit * 0.55));
      }

      // 4) Mode 2 Bibliographic Alignment Score (0–100)
      let biblioScore = 0;
      if (citedCnt > 0) {
        biblioScore = Math.min(98, Math.round(62 + (citedCnt / maxCitedCount) * 35));
      } else if (hasAnyCitations && citedPublishers.has(j.publisher) && (primaryDiscHit || secDiscHit)) {
        biblioScore = 48;
      } else if (primaryDiscHit) {
        biblioScore = 38;
      } else {
        biblioScore = 16;
      }

      // 5) Abstract Style & Phrasing Fit (0–100)
      const styleFit = (hasAbstract && global.AbstractRhetoricAnalyzer && rhetoric)
        ? AbstractRhetoricAnalyzer.computeJournalStyleFit(rhetoric, j)
        : Math.min(84, Math.max(40, Math.round(scopeFit * 0.85)));

      // Multi-Factor Predictive Base Score (never penalizes a strong journal just for being outside a 30-paper live sample!)
      const hasLiveSignal = liveMatchCount > 0 || citedCnt > 0;
      let baseTopicMatch = 0;
      if (isFullMode && hasAnyCitations) {
        baseTopicMatch = 0.42 * semanticTopic + 0.18 * biblioScore + 0.14 * styleFit + 0.26 * scopeFit + (liveMatchCount > 0 ? Math.min(7, liveMatchCount * 2.5) : 0);
      } else if (isFullMode) {
        baseTopicMatch = 0.48 * semanticTopic + 0.16 * styleFit + 0.36 * scopeFit + (liveMatchCount > 0 ? Math.min(7, liveMatchCount * 2.5) : 0);
      } else if (hasLiveSignal) {
        baseTopicMatch = 0.42 * semanticTopic + 0.18 * liveLitScore + 0.14 * styleFit + 0.26 * scopeFit;
      } else {
        baseTopicMatch = 0.50 * semanticTopic + 0.16 * styleFit + 0.34 * scopeFit;
      }

      // Strict Domain-Gated Ceiling: guarantees clean separation between Top Tier (>=75%), Moderate (55-74%), and Out of Scope (<55%)
      if (matchedKeywords.length === 0 && !primaryDiscHit && !secDiscHit && liveMatchCount === 0 && citedCnt === 0) {
        baseTopicMatch = Math.min(46, baseTopicMatch);
      } else if (matchedKeywords.length === 0 && liveMatchCount === 0 && citedCnt === 0) {
        baseTopicMatch = Math.min(58, baseTopicMatch);
      }

      // Mode 2 Hidden Framing vs. Methods Mismatch Detection
      const framingMismatch = Boolean(isFullMode && neuralHit?.framingMismatch);
      if (framingMismatch) {
        baseTopicMatch = Math.max(24, baseTopicMatch - 6);
      }

      // Hard Per-Journal Length & Formatting Compliance Audit
      const msLimit = j.manuscriptWordLimit || 12000;
      const figLimit = j.maxFigures || 12;
      const refLimit = j.maxRefs || 120;
      const absLimit = j.abstractWordLimit || 250;
      const complianceIssues = [];
      let complianceStatus = "pass"; // "pass" | "warn" | "fail"

      if (isFullMode && fullAudit.bodyWords > 0) {
        if (fullAudit.bodyWords > msLimit * 1.15) {
          complianceStatus = "fail";
          complianceIssues.push(`Trim ~${(fullAudit.bodyWords - msLimit).toLocaleString()}w (Limit ${msLimit.toLocaleString()}w)`);
          baseTopicMatch = Math.max(20, baseTopicMatch - (fullAudit.bodyWords > msLimit * 1.5 ? 7 : 4));
        } else if (fullAudit.bodyWords > msLimit) {
          complianceStatus = "warn";
          complianceIssues.push(`Trim ~${(fullAudit.bodyWords - msLimit).toLocaleString()}w`);
        }
        if (fullAudit.figureCount > figLimit) {
          if (complianceStatus === "pass") complianceStatus = "warn";
          complianceIssues.push(`Figs ${fullAudit.figureCount}/${figLimit} (move ${fullAudit.figureCount - figLimit} to SI)`);
        }
        if ((citedDist?.referenceCount || 0) > refLimit) {
          if (complianceStatus === "pass") complianceStatus = "warn";
          complianceIssues.push(`Refs ${citedDist.referenceCount}/${refLimit}`);
        }
      }
      if (absWords > absLimit) {
        if (complianceStatus === "pass") complianceStatus = "warn";
        complianceIssues.push(`Abstract ${absWords}/${absLimit}w`);
      }

      const compliance = {
        status: complianceStatus,
        badge: complianceIssues.length ? `⚠️ ${complianceIssues[0]}` : "✅ Format & Length Pass",
        details: complianceIssues
      };

      // Editorial Tier Gatekeepers & Desk-Rejection Calibration
      const tier = j.editorialTier || "COMMUNITY_CORE";
      let deskRejectRisk = "MODERATE";
      let deskRejectPercent = j.deskRejectBase || 40;
      let rationale = "";

      if (reviewOnlyMismatch) {
        baseTopicMatch = Math.min(38, baseTopicMatch * 0.54);
        deskRejectRisk = "HIGH";
        deskRejectPercent = 92;
        rationale = theoryWarning;
      } else if (atype === "review" && isRevJ) {
        baseTopicMatch = Math.min(95, baseTopicMatch * 1.07);
        deskRejectRisk = "MODERATE";
        deskRejectPercent = 52;
        rationale = `Premier Review Venue: Strong topical alignment for a comprehensive review/perspective in ${j.name}.`;
      } else if (tier === "FLAGSHIP_ULTRA") {
        if (!qualifiesUltra) {
          baseTopicMatch = Math.min(34, baseTopicMatch * 0.44);
          deskRejectRisk = "EXTREME";
          deskRejectPercent = 96;
          rationale = isPureTheory
            ? `Extreme Desk-Rejection Risk (96%): ${j.name} demands cross-disciplinary paradigm shifts backed by definitive experimental proof.`
            : `Extreme Desk-Rejection Risk (96%): ${j.name} screens out >90% of submissions lacking transformative cross-disciplinary breakthroughs.`;
        } else {
          baseTopicMatch = Math.min(93, baseTopicMatch * 1.04);
          deskRejectRisk = "HIGH";
          deskRejectPercent = 82;
          rationale = `Strong Conceptual Breakthrough Signal: Broad significance, quantitative milestones, and theory-experiment synergy align with ${j.name}'s editorial bar.`;
        }
      } else if (tier === "PREMIER_DISCIPLINE") {
        if (isTooShort || (isPureTheory && j.theoryPolicy === "Requires Experimental Validation")) {
          baseTopicMatch = Math.min(44, baseTopicMatch * 0.60);
          deskRejectRisk = "HIGH";
          deskRejectPercent = 84;
          rationale = theoryWarning || `High Desk-Reject Risk: ${j.name} requires comprehensive experimental depth and quantitative benchmarking.`;
        } else if (scopeFit >= 56 && semanticTopic >= 60) {
          baseTopicMatch = Math.min(95, baseTopicMatch * 1.03);
          deskRejectRisk = isPureTheory ? "MODERATE" : "LOW";
          deskRejectPercent = isPureTheory ? 48 : 26;
          rationale = `Elite Discipline Match: High alignment across ${matchedKeywords.slice(0, 3).join(", ") || j.discipline}${liveMatchCount ? ` (${liveMatchCount} similar recent papers published here)` : ""}${citedCnt ? ` · cited ${citedCnt}× in your refs` : ""}.`;
        } else {
          baseTopicMatch *= 0.82;
          deskRejectRisk = "MODERATE";
          deskRejectPercent = 62;
          rationale = `Premier journal; topical focus partially overlaps ${j.name}'s core aims.`;
        }
      } else if (tier === "SPECIALIZED_HIGH") {
        if (scopeFit >= 52 && semanticTopic >= 54) {
          baseTopicMatch = Math.min(96, baseTopicMatch * 1.03);
          deskRejectRisk = (isPureTheory && j.theoryPolicy === "Requires Experimental Validation") ? "HIGH" : "LOW";
          deskRejectPercent = deskRejectRisk === "HIGH" ? 72 : 18;
          rationale = theoryWarning || `Optimal Sweet-Spot Fit: Strong topical and rhetorical fit for ${j.name}${liveMatchCount ? ` — confirmed by ${liveMatchCount} recent matching papers` : ""}${citedCnt ? ` & ${citedCnt} citation(s) in your references` : ""}.`;
        } else {
          baseTopicMatch *= 0.84;
          deskRejectRisk = "MODERATE";
          deskRejectPercent = 48;
          rationale = `Secondary thematic relevance within ${j.publisher}'s portfolio.`;
        }
      } else {
        if (scopeFit >= 48 && semanticTopic >= 52) {
          deskRejectRisk = "LOW";
          deskRejectPercent = 16;
          rationale = `Reliable Methodological Home: ${j.name} welcomes rigorous ${isPureTheory ? "first-principles / computational" : "experimental & analytical"} studies with low desk-rejection risk.`;
        } else {
          baseTopicMatch *= 0.82;
          deskRejectRisk = "MODERATE";
          deskRejectPercent = 42;
          rationale = `Standard disciplinary coverage in ${j.publisher}.`;
        }
      }

      if (framingMismatch && !theoryWarning) {
        rationale = `Framing vs. Methods Gap (${neuralHit.framingGap} pts): Abstract reads broader than Methods/Results — tighten claims for ${j.name}. ${rationale}`;
      }

      // User-Tunable Goal Priority Steering (centered delta so selective Q1 journals aren't artificially penalized under Balanced!)
      const impactScore = Math.min(100, Math.round((Math.log1p(j.impactFactor) / Math.log1p(40)) * 88 + (j.casTop ? 12 : 0)));
      const speedScore = Math.max(10, Math.min(100, Math.round(((48 - j.firstDecisionDays) / 36) * 100)));
      const acceptScore = Math.max(12, Math.min(100, Math.round((j.acceptanceRate / 48) * 100)));
      const apcScore = (j.apcUsd || 0) === 0 ? 100 : (j.apcUsd <= 2500 ? 60 : (j.apcUsd <= 4000 ? 35 : 10));

      const nonTopicSum = Math.max(1, wCfg.impact + wCfg.speed + wCfg.accept + wCfg.apc);
      const goalDelta = (
        wCfg.impact * (impactScore - 55) +
        wCfg.speed * (speedScore - 55) +
        wCfg.accept * (acceptScore - 50) +
        wCfg.apc * (apcScore - 50)
      ) / Math.max(wSum, nonTopicSum) * 0.34;
      const gatedDelta = goalDelta * Math.min(1, Math.max(0.2, (baseTopicMatch - 30) / 55));

      const matchPct = Math.min(97, Math.max(8, Math.round(baseTopicMatch + gatedDelta)));
      const fitTier = matchPct >= 75 ? "Top Tier Fit" : (matchPct >= 55 ? "Moderate Fit" : "Out of Scope");

      let acceptanceOddsTier = "Moderate";
      if (deskRejectRisk === "EXTREME" || j.acceptanceRate <= 10) acceptanceOddsTier = "Ultra-Selective";
      else if (deskRejectRisk === "HIGH" || j.acceptanceRate <= 22) acceptanceOddsTier = "Competitive";
      else if (matchPct >= 66 && deskRejectRisk === "LOW" && j.acceptanceRate >= 32) acceptanceOddsTier = "High";

      const isFlagship = tier === "FLAGSHIP_ULTRA" || tier === "PREMIER_DISCIPLINE" || j.impactFactor >= 14;
      const isFast = j.firstDecisionDays <= 22;
      const isSpecialist = j.styleFamily === "computational_methods" || j.styleFamily === "aps_physics" || (j.theoryPolicy === "Yes — Core" && j.discipline !== "multidisciplinary");
      const isSweetSpot = matchPct >= 65 && deskRejectRisk !== "EXTREME" && deskRejectRisk !== "HIGH" && j.quartile === "Q1";
      const isZeroApc = (j.apcUsd || 0) === 0;

      return {
        ...j,
        match: matchPct,
        fitTier,
        baseTopicMatch: Math.round(baseTopicMatch),
        subScores: {
          semantic: semanticTopic,
          liveLit: liveLitScore,
          biblio: biblioScore,
          styleFit,
          scopeFit
        },
        sectionScores: neuralHit?.sectionScores || null,
        framingGap: neuralHit?.framingGap || 0,
        framingMismatch,
        compliance,
        acceptanceOddsTier,
        reviewOnlyMismatch,
        neuralCosine: neuralHit ? neuralHit.rawCosine : null,
        neuralZScore: neuralHit ? neuralHit.zScore : null,
        matchedKeywords,
        titleKeywords,
        citedInRefsCount: citedCnt,
        liveMatchCount,
        liveEvidencePapers: liveBucket ? liveBucket.papers : [],
        deskRejectRisk,
        deskRejectPercent,
        theoryWarning,
        rationale,
        tierFlags: { flagship: isFlagship, sweetspot: isSweetSpot, fast: isFast, specialist: isSpecialist, zero_apc: isZeroApc }
      };
    });

    FINDER_STATE.allScoredJournals = scored;
    global.currentJournalResults = scored;
  }

  async function runJournalFinderAnalysisPro(opts = {}) {
    initJournalFinderStudio();
    switchJournalFinderMode("matcher");
    const title = (document.getElementById("finder-title-input")?.value || "").trim();
    const abstract = (document.getElementById("finder-abstract-input")?.value || "").trim();
    const keywords = (document.getElementById("finder-keywords-input")?.value || "").trim();
    const refs = (document.getElementById("finder-refs-input")?.value || "").trim();

    if (!title && !abstract && !keywords) {
      _toast("Enter a Title, Abstract, or Keywords — or switch to Mode 2 to upload a full .docx/.pdf/.tex manuscript.", "warn");
      return;
    }

    if (FINDER_STATE.analysisTier !== "full" && !opts.preserveFullAudit) {
      FINDER_STATE.fullManuscriptAudit = null;
      renderFullManuscriptAuditCard();
    }

    if (FINDER_STATE.abortCtrl) {
      try { FINDER_STATE.abortCtrl.abort(); } catch (_) {}
    }
    const runId = ++FINDER_STATE.runSeq;
    FINDER_STATE.abortCtrl = typeof AbortController !== "undefined" ? new AbortController() : null;
    FINDER_STATE.analyzing = true;
    FINDER_STATE.title = title || keywords;
    FINDER_STATE.abstract = abstract;
    FINDER_STATE.keywords = keywords;
    FINDER_STATE.referencesText = refs;
    FINDER_STATE.liveEvidence = null;
    FINDER_STATE.neuralScoresById = {};
    FINDER_STATE.selectedAnnotationId = null;

    const hasAbs = abstract.split(/\s+/).filter(Boolean).length >= 20;
    FINDER_STATE.rhetoric = hasAbs
      ? AbstractRhetoricAnalyzer.analyzeAbstractRhetoric(FINDER_STATE.title, abstract)
      : null;
    if (FINDER_STATE.rhetoric?.bestNaturalFamily?.key) {
      FINDER_STATE.activeTailorFamily = FINDER_STATE.rhetoric.bestNaturalFamily.key;
    }

    FINDER_STATE.citedDistribution = JournalLiveEvidenceService.analyzeCitedJournals(refs, _getCatalog());
    if (FINDER_STATE.fullManuscriptAudit && refs) {
      FINDER_STATE.fullManuscriptAudit.citedDistribution = FINDER_STATE.citedDistribution;
      renderFullManuscriptAuditCard();
    }

    _recomputeAllJournalScores();
    renderJournalFinderOutputs();

    const isFull = FINDER_STATE.analysisTier === "full" && FINDER_STATE.fullManuscriptAudit;
    _setStatusStrip(
      isFull
        ? "Running Mode 2: 4-Section Built-In Neural AI embeddings, bibliographic coupling & live OpenAlex / Crossref evidence…"
        : "Running Mode 1: Built-In Neural AI contrastive semantic matching & querying live OpenAlex / Crossref evidence…",
      "loading"
    );

    const preRanked = [...FINDER_STATE.allScoredJournals]
      .sort((a, b) => (b.subScores.scopeFit + (b.citedInRefsCount || 0) * 12) - (a.subScores.scopeFit + (a.citedInRefsCount || 0) * 12) || b.impactFactor - a.impactFactor)
      .slice(0, 140)
      .map(j => ({
        id: j.id,
        profileText: `${j.name} (${j.publisher}, ${j.discipline}). ${j.scope} Keywords: ${(j.keywords || []).join(", ")}.`
      }));

    const worker = _ensureWorker();
    if (isFull) {
      const embSec = FINDER_STATE.fullManuscriptAudit.embeddingSections || {};
      worker.postMessage({
        type: "SCORE_FULL_MANUSCRIPT",
        runId,
        modelId: FINDER_STATE.aiStatus.modelId,
        sections: {
          titleAbstract: `${FINDER_STATE.title}. ${keywords ? keywords + ". " : ""}${abstract}`,
          introduction: embSec.introduction || "",
          methods: embSec.methods || "",
          resultsConclusions: embSec.resultsConclusions || "",
          fallback: `${FINDER_STATE.title}. ${abstract}`
        },
        candidates: preRanked
      });
    } else {
      worker.postMessage({
        type: "SCORE_JOURNALS",
        runId,
        modelId: FINDER_STATE.aiStatus.modelId,
        manuscriptText: `${FINDER_STATE.title}. ${keywords ? keywords + ". " : ""}${abstract}`,
        candidates: preRanked
      });
    }

    try {
      const ev = await JournalLiveEvidenceService.fetchLiveJournalEvidence(FINDER_STATE.title, abstract || keywords, {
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
    const fullAudit = (FINDER_STATE.analysisTier === "full" && FINDER_STATE.fullManuscriptAudit) ? FINDER_STATE.fullManuscriptAudit : null;
    if (tagsEl) {
      const concepts = FINDER_STATE.detectedConcepts || [];
      const cited = FINDER_STATE.citedDistribution?.topCited || [];
      const typeNames = { research: "🔬 Research Article", letter: "⚡ Rapid Letter", review: "📚 Review / Perspective", methods: "💻 Methods / Software" };
      let html = `<span class="jf-mode-pill" style="background:${fullAudit ? "#fef3c7" : "#fdf4e3"}; color:var(--primary-deep); border:1px solid var(--primary-border);">${fullAudit ? "📑 Mode 2: Full-Manuscript Audit" : "⚡ Mode 1: Quick Match"}</span>`;
      html += `<span class="jf-mode-pill" style="background:#fdf4e3; color:var(--primary-deep); border:1px solid var(--primary-border);">${typeNames[FINDER_STATE.articleType] || "🔬 Research"}</span>`;
      html += concepts.length
        ? concepts.map(c => `<span class="journal-tag-chip matched">${c.icon} ${_esc(c.name)}</span>`).join("")
        : `<span class="journal-tag-chip">General Materials Science &amp; Physics</span>`;
      const isPure = fullAudit ? fullAudit.isPureTheory : FINDER_STATE.rhetoric?.isPureTheory;
      const isHyb = fullAudit ? fullAudit.isHybridExpTheory : FINDER_STATE.rhetoric?.isHybridExpTheory;
      if (isPure) {
        html += `<span class="jf-mode-pill is-theory">💻 Pure Theory / DFT</span>`;
      } else if (isHyb) {
        html += `<span class="jf-mode-pill is-hybrid">🔬 Theory + Experiment</span>`;
      }
      if (cited.length) {
        html += `<span class="jf-mode-pill is-cited">📚 Refs cite: ${_esc(cited.slice(0, 3).map(c => `${c.name} (${c.count}×)`).join(", "))}</span>`;
      }
      tagsEl.innerHTML = html;
    }

    const scored = FINDER_STATE.allScoredJournals || [];
    const sorted = [...scored].sort((a, b) => b.match - a.match || b.impactFactor - a.impactFactor);
    // Strict calibrated Strong Matches (>=75% Top Tier Fit, excluding EXTREME desk-reject & review-only mismatches)
    const strongMatches = sorted.filter(j => j.match >= 75 && j.deskRejectRisk !== "EXTREME" && !j.reviewOnlyMismatch);
    const moderateOrStrong = sorted.filter(j => j.match >= 55 && j.deskRejectRisk !== "EXTREME" && !j.reviewOnlyMismatch);
    const kpiPool = strongMatches.length ? strongMatches : moderateOrStrong;
    const topMatch = sorted[0]?.match || 0;
    const maxIf = kpiPool.length ? Math.max(...kpiPool.map(j => j.impactFactor)) : 0;
    const minDays = kpiPool.length ? Math.min(...kpiPool.map(j => j.firstDecisionDays)) : 0;

    const setT = (id, v) => { const e = document.getElementById(id); if (e) e.textContent = v; };
    setT("finder-kpi-top-match", `${topMatch}%`);
    setT("finder-kpi-max-if", maxIf > 0 ? maxIf.toFixed(1) : "--");
    setT("finder-kpi-fast-speed", minDays > 0 ? `${minDays}d` : "--");
    setT("finder-kpi-count", `${strongMatches.length}`);

    const noteEl = document.getElementById("finder-ai-editorial-note");
    if (noteEl && sorted.length >= 2) {
      const top1 = sorted[0];
      const top2 = sorted[1];
      const r = FINDER_STATE.rhetoric;
      const ev = FINDER_STATE.liveEvidence;
      const liveTop = ev?.topLiveVenues?.slice(0, 3).map(v => `<em>${_esc(v.venue)}</em> (${v.count})`).join(", ");
      const tierBreakdown = `Calibration: <strong>${strongMatches.length}</strong> Top-Tier Fit (≥75%) · <strong>${Math.max(0, moderateOrStrong.length - strongMatches.length)}</strong> Moderate Fit (55–74%)`;
      noteEl.innerHTML = `
        <div style="margin-bottom:4px;"><strong>Editorial Strategy Summary:</strong> Top match under <strong>${_esc(GOAL_PRESETS[FINDER_STATE.goalPreset]?.label || "Custom")}</strong> goal is <strong>${_esc(top1.name)}</strong> (${_esc(top1.publisher)}, IF ${top1.impactFactor}, <strong>${top1.match}%</strong>, Odds: ${top1.acceptanceOddsTier}, Desk Risk: ${top1.deskRejectRisk}), followed by <strong>${_esc(top2.name)}</strong> (${top2.match}%).</div>
        <div style="font-size:11.7px; color:var(--text-secondary);">
          ${tierBreakdown}${fullAudit ? ` · Full Manuscript: <strong>${fullAudit.bodyWords.toLocaleString()}w</strong>, ${fullAudit.figureCount} figs, ${fullAudit.citedDistribution?.referenceCount || 0} refs (${fullAudit.citedDistribution?.referenceRecencyPct || 0}% recent)` : ""}
          ${r ? `<br/><strong>Abstract Style Fit:</strong> Best naturally aligned with <strong>${_esc(r.bestNaturalFamily?.name || "")}</strong> (${r.bestNaturalFamily?.fitScore || 0}%) · ${(fullAudit ? fullAudit.isPureTheory : r.isPureTheory) ? "Pure-theory study detected — experiment-only flagships are automatically flagged." : "Includes experimental validation signals."}` : ""}
          ${liveTop ? `<br/><strong>Live Venues Publishing Similar Recent Papers:</strong> ${liveTop}.` : ""}
        </div>
      `;
    }
  }

  // ---------- 7. Render Deep Abstract Rhetoric & Style Audit Panel ----------

  function renderAbstractRhetoricPanel() {
    const host = document.getElementById("jf-rhetoric-body");
    const r = FINDER_STATE.rhetoric;
    if (!host) return;
    if (!r) {
      host.innerHTML = `
        <div style="padding:14px; background:#fbf8f3; border:1px dashed var(--border-color); border-radius:9px; font-size:12.4px; color:var(--text-secondary);">
          💡 <strong>Quick Topic Mode Active:</strong> You matched using Title / Keywords alone. Paste your draft abstract (at least 20 words) and click <strong>Analyze</strong> to unlock sentence-by-sentence Rhetorical Move Anatomy, 6-Dimension Editorial Phrasing Audit, and House-Style Tailoring Blueprints.
        </div>
      `;
      return;
    }

    const MOVE_META = AbstractRhetoricAnalyzer.MOVE_META;
    const guide = AbstractRhetoricAnalyzer.getTailoringGuide(r, FINDER_STATE.activeTailorFamily);

    const anns = r.inlineAnnotations || [];
    const annotatedAbstractHtml = r.sentences.map(s => {
      const mm = s.moveMeta;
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
    host.style.display = FINDER_STATE.rhetoricCollapsed ? "none" : "block";
  }

  function selectJournalPhraseAnnotation(annId) {
    FINDER_STATE.selectedAnnotationId = annId;
    renderAbstractRhetoricPanel();
  }

  function setJournalTailorFamily(familyKey) {
    FINDER_STATE.activeTailorFamily = familyKey || "nature_science";
    renderAbstractRhetoricPanel();
  }

  // ---------- 8. Strategic Tier Tabs, Multi-Filters, Detailed Cards & Compact Table ----------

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
    const maxApcRaw = val("finder-filter-max-apc", "ALL");
    const minIf = parseFloat(val("finder-filter-min-if", "0")) || 0;
    const maxIf = parseFloat(val("finder-filter-max-if", "0")) || 0;
    const minCs = parseFloat(val("finder-filter-min-cs", "0")) || 0;
    const maxDays = parseFloat(val("finder-filter-speed", "0")) || 0;
    const theoryOnly = chk("finder-filter-theory-friendly", false);
    const hideLow = chk("finder-hide-low-matches", true);
    const quickQ = (document.getElementById("jf-results-quick-search")?.value || "").trim().toLowerCase();

    // Update active advanced filter count pill on collapsible summary
    let advCount = 0;
    if (disc !== "ALL") advCount++;
    if (pub !== "ALL") advCount++;
    if (quartile !== "ALL") advCount++;
    if (casTier !== "ALL") advCount++;
    if (oa !== "ALL") advCount++;
    if (maxApcRaw !== "ALL") advCount++;
    if (minIf > 0) advCount++;
    if (maxIf > 0) advCount++;
    if (minCs > 0) advCount++;
    if (maxDays > 0) advCount++;
    if (theoryOnly) advCount++;
    const advBadge = document.getElementById("jf-adv-filter-count");
    if (advBadge) advBadge.textContent = `${advCount} active`;

    let list = [...(FINDER_STATE.allScoredJournals || [])];

    const tierTab = FINDER_STATE.activeTierTab;
    if (tierTab === "flagship") list = list.filter(j => j.tierFlags.flagship);
    else if (tierTab === "sweetspot") list = list.filter(j => j.tierFlags.sweetspot);
    else if (tierTab === "fast") list = list.filter(j => j.tierFlags.fast);
    else if (tierTab === "specialist") list = list.filter(j => j.tierFlags.specialist);
    else if (tierTab === "zero_apc") list = list.filter(j => j.tierFlags.zero_apc);

    if (hideLow) {
      const strongOrMod = list.filter(j => j.match >= 55 && j.deskRejectRisk !== "EXTREME" && !j.reviewOnlyMismatch);
      if (strongOrMod.length >= 6) {
        list = strongOrMod;
      } else {
        const top = list.length ? Math.max(...list.map(j => j.match)) : 0;
        const thr = Math.max(24, top - 20);
        list = list.filter(j => j.match >= thr && j.deskRejectRisk !== "EXTREME");
      }
    }
    if (disc !== "ALL") list = list.filter(j => j.discipline === disc || (j.secondaryDisciplines || []).includes(disc));
    if (pub !== "ALL") list = list.filter(j => j.publisher === pub);
    if (quartile !== "ALL") list = list.filter(j => j.quartile === quartile);
    if (casTier !== "ALL") {
      if (casTier === "TOP") list = list.filter(j => j.casTop);
      else list = list.filter(j => String(j.casTier) === casTier);
    }
    if (oa !== "ALL") {
      if (oa === "NO_APC") list = list.filter(j => (j.apcUsd || 0) === 0);
      else list = list.filter(j => (j.oaType || "").toLowerCase() === oa.toLowerCase());
    }
    if (maxApcRaw !== "ALL") {
      const cap = Number(maxApcRaw);
      list = list.filter(j => (j.apcUsd || 0) <= cap);
    }
    if (minIf > 0) list = list.filter(j => j.impactFactor >= minIf);
    if (maxIf > 0) list = list.filter(j => j.impactFactor <= maxIf);
    if (minCs > 0) list = list.filter(j => j.citeScore >= minCs);
    if (maxDays > 0) list = list.filter(j => j.firstDecisionDays <= maxDays);
    if (theoryOnly) list = list.filter(j => j.theoryPolicy === "Yes — Core" || j.theoryPolicy === "Yes — High Bar");
    if (quickQ) {
      list = list.filter(j => `${j.name} ${j.publisher} ${j.scope} ${(j.keywords || []).join(" ")}`.toLowerCase().includes(quickQ));
    }

    const bar = document.getElementById("finder-active-filters-bar");
    if (bar) {
      const chips = [];
      if (FINDER_STATE.goalPreset !== "balanced") chips.push(`Goal: ${GOAL_PRESETS[FINDER_STATE.goalPreset]?.label || "Custom"}`);
      if (FINDER_STATE.articleType !== "research") chips.push(`Type: ${FINDER_STATE.articleType}`);
      if (tierTab !== "all") chips.push(`Tier: ${tierTab}`);
      if (disc !== "ALL") chips.push(`Field: ${disc}`);
      if (pub !== "ALL") chips.push(pub);
      if (quartile !== "ALL") chips.push(quartile);
      if (casTier !== "ALL") chips.push(casTier === "TOP" ? "CAS Top" : `CAS Tier ${casTier}`);
      if (oa !== "ALL") chips.push(oa === "NO_APC" ? "No Mandatory APC" : oa);
      if (maxApcRaw !== "ALL") chips.push(maxApcRaw === "0" ? "$0 APC" : `APC ≤ $${Number(maxApcRaw).toLocaleString()}`);
      if (minIf > 0) chips.push(`IF ≥ ${minIf}`);
      if (maxIf > 0) chips.push(`IF ≤ ${maxIf}`);
      if (minCs > 0) chips.push(`CiteScore ≥ ${minCs}`);
      if (maxDays > 0) chips.push(`Decision ≤ ${maxDays}d`);
      if (theoryOnly) chips.push("Pure-Theory Friendly");
      if (quickQ) chips.push(`Search: "${quickQ}"`);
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
    else if (sortBy === "APC_ASC") list.sort((a, b) => (a.apcUsd || 0) - (b.apcUsd || 0) || b.match - a.match);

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
          <div style="font-size:12.3px; margin:5px auto 12px; max-width:440px;">Try switching the tier tab back to <strong>All Matches</strong> or resetting one of the filters.</div>
          <button type="button" class="btn btn-outline btn-sm" onclick="resetJournalFilters()">Reset All Filters</button>
        </div>
      `;
      return;
    }

    const displayList = list.slice(0, 50);
    if (FINDER_STATE.resultsViewMode === "table") {
      host.innerHTML = _renderMatcherCompactTable(displayList) +
        (list.length > 50 ? `<div style="text-align:center; font-size:12px; color:var(--text-muted); padding:6px;">Showing top 50 ranked journals (${list.length} total match filters · export CSV for the full table).</div>` : "");
    } else {
      host.innerHTML = displayList.map((j, idx) => _renderJournalCard(j, idx)).join("") +
        (list.length > 50 ? `<div style="text-align:center; font-size:12px; color:var(--text-muted); padding:6px;">Showing top 50 ranked journals (${list.length} total match filters · export CSV for the complete table).</div>` : "");
    }
  }

  function _isShortlisted(journalId) {
    return (FINDER_STATE.shortlist || []).some(it => it.id === journalId);
  }

  function _renderMatcherCompactTable(journals) {
    const isFull = FINDER_STATE.analysisTier === "full" && Boolean(FINDER_STATE.fullManuscriptAudit);
    return `
      <div style="overflow-x:auto;">
        <table class="jf-data-table">
          <thead>
            <tr>
              <th>#</th>
              <th>Journal &amp; Publisher</th>
              <th>Match</th>
              <th>IF (5Y)</th>
              <th>JCR / CAS</th>
              <th>1st Dec.</th>
              <th>Accept</th>
              <th>OA / APC</th>
              <th>${isFull ? "Compliance" : "Pure Theory"}</th>
              <th>Desk Risk</th>
              <th style="text-align:right;">Guidelines &amp; Actions</th>
            </tr>
          </thead>
          <tbody>
            ${journals.map((j, idx) => {
              const isPinned = FINDER_STATE.pinnedJournalIds.includes(j.id);
              const isSaved = _isShortlisted(j.id);
              const riskCls = j.deskRejectRisk === "LOW" ? "is-low" : (j.deskRejectRisk === "MODERATE" ? "is-mod" : "is-high");
              const comp = j.compliance || { status: "pass", badge: "✅ Pass" };
              return `
                <tr>
                  <td style="font-weight:700; color:var(--text-muted);">${idx + 1}</td>
                  <td>
                    <button type="button" class="castep-link-btn" style="font-weight:800; font-size:12.6px; text-align:left; color:var(--text-main);" onclick="openJournalDetailModal('${_esc(j.id)}')">${_esc(j.name)}</button>
                    <div style="font-size:11px; color:var(--text-muted);">${_esc(j.publisher)} ${j.liveMatchCount ? `· ⚡ ${j.liveMatchCount} live` : ""} ${j.citedInRefsCount ? `· 📚 ${j.citedInRefsCount}× cited` : ""}</div>
                  </td>
                  <td><strong style="color:${j.match >= 75 ? "#15803d" : (j.match >= 55 ? "#2563eb" : "#b45309")};">${j.match}%</strong><div style="font-size:10px; color:var(--text-muted);">${_esc(j.acceptanceOddsTier || "")}</div></td>
                  <td><strong>${j.impactFactor}</strong> <span style="font-size:10.5px; color:var(--text-muted);">(${j.fiveYearIF})</span></td>
                  <td>${_esc(j.quartile)} · T${j.casTier}${j.casTop ? "★" : ""}</td>
                  <td>${j.firstDecisionDays}d</td>
                  <td>${j.acceptanceRate}%</td>
                  <td>${_esc(j.oaType)}<div style="font-size:10.5px; color:var(--text-muted);">${j.apcUsd ? `$${j.apcUsd.toLocaleString()}` : "$0 req."}</div></td>
                  <td style="font-size:11px;">${isFull ? `<span class="jf-compliance-pill is-${comp.status}">${_esc(comp.badge)}</span>` : _esc(j.theoryPolicy)}</td>
                  <td><span class="jf-risk-pill ${riskCls}">${j.deskRejectRisk}</span></td>
                  <td style="text-align:right; white-space:nowrap;">
                    <a href="${_esc(_guidelineUrl(j))}" target="_blank" rel="noopener noreferrer" class="jf-guidelines-link" style="padding:2px 7px; font-size:11px; margin-right:3px;" title="Official Author Submission Guidelines">📋 Guidelines ↗</a>
                    <button type="button" class="btn btn-sm ${isSaved ? "btn-primary" : "btn-outline"}" style="padding:2px 7px; font-size:11px;" onclick="toggleShortlistJournal('${_esc(j.id)}')" title="Save to My Shortlist & Roadmap">${isSaved ? "★" : "☆"}</button>
                    <button type="button" class="btn btn-sm ${isPinned ? "btn-primary" : "btn-outline"}" style="padding:2px 7px; font-size:11px;" onclick="togglePinJournalCompare('${_esc(j.id)}')" title="Pin to Compare">${isPinned ? "✓" : "⚖️"}</button>
                    <button type="button" class="btn btn-outline btn-sm" style="padding:2px 7px; font-size:11px;" onclick="openJournalCoverLetterModal('${_esc(j.id)}')" title="Draft Cover Letter (.docx)">✉️</button>
                  </td>
                </tr>
              `;
            }).join("")}
          </tbody>
        </table>
      </div>
    `;
  }

  function _renderJournalCard(j, idx) {
    const scoreColor = j.match >= 75 ? "#15803d" : (j.match >= 55 ? "#2563eb" : (j.match >= 45 ? "#d97706" : "#dc2626"));
    const scoreCls = j.match >= 75 ? "score-high" : (j.match >= 55 ? "score-medium" : (j.match >= 45 ? "score-fair" : "score-poor"));
    const riskCls = j.deskRejectRisk === "LOW" ? "is-low" : (j.deskRejectRisk === "MODERATE" ? "is-mod" : "is-high");
    const isPinned = FINDER_STATE.pinnedJournalIds.includes(j.id);
    const isSaved = _isShortlisted(j.id);
    const evOpen = FINDER_STATE.expandedEvidenceIds.has(j.id);
    const sub = j.subScores || {};
    const isFull = FINDER_STATE.analysisTier === "full" && Boolean(FINDER_STATE.fullManuscriptAudit);
    const comp = j.compliance || { status: "pass", badge: "✅ Format & Length Pass", details: [] };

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

    const secScores = j.sectionScores;
    const secFitHtml = (isFull && secScores) ? `
      <div class="jf-sec-fit-strip">
        <strong style="color:var(--primary-deep);">📑 4-Section Built-In AI Fit:</strong>
        ${typeof secScores.titleAbstract === "number" ? `<span class="jf-meta-pill">Title/Abs: <strong>${secScores.titleAbstract}%</strong></span>` : ""}
        ${typeof secScores.introduction === "number" ? `<span class="jf-meta-pill">Intro: <strong>${secScores.introduction}%</strong></span>` : ""}
        ${typeof secScores.methods === "number" ? `<span class="jf-meta-pill">Methods: <strong>${secScores.methods}%</strong></span>` : ""}
        ${typeof secScores.resultsConclusions === "number" ? `<span class="jf-meta-pill">Results/Conc: <strong>${secScores.resultsConclusions}%</strong></span>` : ""}
        ${j.framingMismatch ? `<span class="jf-compliance-pill is-warn">⚠️ Framing Gap (${j.framingGap} pts): Abstract broader than Methods</span>` : ""}
      </div>
    ` : "";

    const cascadeHtml = (j.transferCascade || []).length
      ? `<div class="jf-cascade-line"><strong>Transfer cascade:</strong> ${j.transferCascade.map(c => `<button type="button" class="jf-cascade-btn" onclick="openJournalDetailByName('${_esc(c).replace(/'/g, "\\'")}')">${_esc(c)}</button>`).join(" → ")}</div>`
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
      : `<div style="font-size:12px; color:var(--text-muted); padding:6px 2px;">No direct papers from this journal appeared in the top 50 OpenAlex/Crossref sweep window — click <strong>🔍 Details</strong> to query live recent papers directly for ${_esc(j.name)}.</div>`;

    return `
      <div class="journal-card jf-pro-card">
        <div style="display:flex; justify-content:space-between; align-items:flex-start; flex-wrap:wrap; gap:12px; margin-bottom:10px;">
          <div style="flex:1; min-width:290px;">
            <div style="display:flex; align-items:center; gap:7px; flex-wrap:wrap;">
              <span style="font-size:12.5px; font-weight:800; color:var(--text-muted);">#${idx + 1}</span>
              <button type="button" class="castep-link-btn" style="font-size:16px; font-weight:800; color:var(--text-main); text-align:left;" onclick="openJournalDetailModal('${_esc(j.id)}')" title="Open full editorial dossier">${_esc(j.name)}</button>
              <a href="${_esc(j.homepageUrl || j.url)}" target="_blank" rel="noopener noreferrer" style="font-size:12px; color:var(--primary); text-decoration:none;" title="Open official journal homepage">↗</a>
              <span class="${_esc(j.publisherClass || "pub-badge-springer")}">${_esc(j.publisher)}</span>
              <span class="jf-meta-pill is-q">${_esc(j.quartile)} · CAS Tier ${j.casTier}${j.casTop ? " ★ Top" : ""}</span>
              <span class="jf-meta-pill ${j.oaType === "Diamond OA" ? "is-diamond" : ""}">${_esc(j.oaType)}${j.apcUsd ? ` · $${j.apcUsd.toLocaleString()}` : " · $0 mandatory"}</span>
              <span class="jf-risk-pill ${riskCls}">Desk Risk: ${j.deskRejectRisk} (${j.deskRejectPercent}%)</span>
              <span class="jf-odds-pill">Odds: ${_esc(j.acceptanceOddsTier || "Moderate")}</span>
              <span class="jf-compliance-pill is-${comp.status}" title="${_esc((comp.details || []).join(" · ") || "Fits journal word, abstract & figure guidelines")}">${_esc(comp.badge)}</span>
              ${j.liveMatchCount > 0 ? `<span class="jf-meta-pill is-live">⚡ ${j.liveMatchCount} Live Paper${j.liveMatchCount === 1 ? "" : "s"}</span>` : ""}
              ${j.citedInRefsCount > 0 ? `<span class="jf-meta-pill is-ref">📚 Cited ${j.citedInRefsCount}× in Refs</span>` : ""}
            </div>
            <div style="font-size:12.4px; color:var(--text-secondary); margin-top:5px; line-height:1.45;">${_esc(j.scope)}</div>
          </div>

          <div style="display:flex; align-items:flex-start; gap:8px; flex-wrap:wrap;">
            <div style="text-align:right; min-width:116px;">
              <div class="journal-match-score ${scoreCls}">${j.match}% ${isFull ? "Fit" : "Match"}</div>
              <div style="width:100%; height:5px; background:#efe8dc; border-radius:999px; overflow:hidden; margin-top:5px;">
                <div style="width:${j.match}%; height:100%; background:${scoreColor};"></div>
              </div>
              <div style="font-size:10.5px; font-weight:700; color:${scoreColor}; margin-top:3px;">${_esc(j.fitTier || "Moderate Fit")}${j.neuralZScore !== null && j.neuralZScore !== undefined ? ` · z=${j.neuralZScore >= 0 ? "+" : ""}${j.neuralZScore.toFixed(1)}` : ""}</div>
            </div>
            <div style="display:flex; flex-direction:column; gap:5px;">
              <div style="display:flex; gap:5px; flex-wrap:wrap;">
                <a href="${_esc(_guidelineUrl(j))}" target="_blank" rel="noopener noreferrer" class="jf-guidelines-link" title="Open Official Author Submission Guidelines">📋 Submission Guidelines ↗</a>
                <button type="button" class="btn btn-primary btn-sm" style="padding:3px 9px; font-size:11.4px;" onclick="openJournalCoverLetterModal('${_esc(j.id)}')">✉️ Draft Cover Letter</button>
              </div>
              <div style="display:flex; gap:5px;">
                <button type="button" class="btn btn-sm ${isSaved ? "btn-primary" : "btn-outline"}" style="flex:1;" onclick="toggleShortlistJournal('${_esc(j.id)}')" title="Save to persistent Plan A/B/C Shortlist">
                  ${isSaved ? "★ Saved" : "☆ Save"}
                </button>
                <button type="button" class="btn btn-sm ${isPinned ? "btn-primary" : "btn-outline"}" style="flex:1;" onclick="togglePinJournalCompare('${_esc(j.id)}')" title="Pin 2–6 journals for side-by-side comparison & charts">
                  ${isPinned ? "✓ Pinned" : "+ Compare"}
                </button>
                <button type="button" class="btn btn-outline btn-sm" style="flex:1;" onclick="openJournalDetailModal('${_esc(j.id)}')">🔍 Details</button>
              </div>
            </div>
          </div>
        </div>

        <div class="jf-subscores-grid" style="${isFull ? "grid-template-columns:repeat(5, 1fr);" : ""}">
          ${subBar(isFull ? "Multi-Section AI Fit" : "Semantic Topic (AI)", sub.semantic || 0, "#7c3aed")}
          ${isFull ? subBar("Bibliographic Alignment", sub.biblio || 0, "#b45309") : ""}
          ${subBar("Live Literature Overlap", sub.liveLit || 0, "#0284c7")}
          ${subBar("Abstract Style & Phrasing", sub.styleFit || 0, "#d97706")}
          ${subBar("Scope & Methodology", sub.scopeFit || 0, "#15803d")}
        </div>

        ${secFitHtml}

        <div class="jf-metrics-pro-grid">
          <div><span>Clarivate IF (${_esc(j.jifYear || "JCR 2024")})</span><strong style="color:var(--primary-deep);">${j.impactFactor}</strong><small>5-Yr IF: ${j.fiveYearIF}</small></div>
          <div><span>CiteScore / SJR</span><strong>${j.citeScore}</strong><small>SJR ${j.sjr} · h5: ${j.h5Index}</small></div>
          <div><span>Review Timeline</span><strong style="color:#1d4ed8;">${j.firstDecisionDays}d</strong><small>Accept ~${j.acceptanceDays}d</small></div>
          <div><span>Acceptance Rate</span><strong style="color:#15803d;">${j.acceptanceRate}%</strong><small>${_esc(j.oaType)}</small></div>
          <div><span>Pure Theory / DFT</span><strong style="font-size:12px; color:${j.theoryPolicy === "Requires Experimental Validation" ? "#b91c1c" : "#0f766e"};">${_esc(j.theoryPolicy)}</strong><small>Abstract: ≤${j.abstractWordLimit}w</small></div>
          <div><span>Manuscript Limits</span><strong style="font-size:12px;">≤${(j.manuscriptWordLimit || 12000).toLocaleString()}w</strong><small>≤${j.maxFigures || 12} figs · ≤${j.maxRefs || 120} refs</small></div>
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
      "finder-filter-max-apc": "ALL",
      "finder-filter-min-if": "0",
      "finder-filter-max-if": "0",
      "finder-filter-min-cs": "0",
      "finder-filter-speed": "0",
      "finder-sort-by": "RELEVANCE",
      "jf-results-quick-search": ""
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

  // ---------- 9. MODE 2: 553-Journal Directory & Instant Filter Explorer ----------

  function setJournalExplorerView(mode) {
    FINDER_STATE.explorerViewMode = mode === "cards" ? "cards" : "table";
    document.querySelectorAll("[data-expview]").forEach(b => {
      b.classList.toggle("active", b.dataset.expview === FINDER_STATE.explorerViewMode);
    });
    renderJournalExplorer();
  }

  function toggleJournalExplorerFacet(facetKey) {
    if (FINDER_STATE.explorerFacets.has(facetKey)) FINDER_STATE.explorerFacets.delete(facetKey);
    else FINDER_STATE.explorerFacets.add(facetKey);
    FINDER_STATE.explorerLimit = 50;
    renderJournalExplorer();
  }

  function resetJournalExplorerFilters() {
    FINDER_STATE.explorerFacets.clear();
    FINDER_STATE.explorerLimit = 50;
    ["jf-exp-search"].forEach(id => { const e = document.getElementById(id); if (e) e.value = ""; });
    ["jf-exp-disc", "jf-exp-pub"].forEach(id => { const e = document.getElementById(id); if (e) e.value = "ALL"; });
    const s = document.getElementById("jf-exp-sort");
    if (s) s.value = "IF_DESC";
    renderJournalExplorer();
  }

  function loadMoreExplorerJournals() {
    FINDER_STATE.explorerLimit += 60;
    renderJournalExplorer();
  }

  function renderJournalExplorer() {
    initJournalFinderStudio();
    document.querySelectorAll("#jf-exp-facets .jf-facet-chip").forEach(b => {
      b.classList.toggle("active", FINDER_STATE.explorerFacets.has(b.dataset.facet));
    });

    const q = (document.getElementById("jf-exp-search")?.value || "").trim().toLowerCase();
    const disc = document.getElementById("jf-exp-disc")?.value || "ALL";
    const pub = document.getElementById("jf-exp-pub")?.value || "ALL";
    const sortBy = document.getElementById("jf-exp-sort")?.value || "IF_DESC";
    const f = FINDER_STATE.explorerFacets;

    const scoredById = new Map((FINDER_STATE.allScoredJournals || []).map(j => [j.id, j]));
    let list = _getCatalog().map(j => scoredById.get(j.id) || j);

    if (q) {
      const terms = q.split(/\s+/).filter(Boolean);
      list = list.filter(j => {
        const hay = `${j.name} ${j.publisher} ${j.discipline} ${j.scope} ${(j.keywords || []).join(" ")} ${j.oaType} ${j.quartile}`.toLowerCase();
        return terms.every(t => hay.includes(t));
      });
    }
    if (disc !== "ALL") list = list.filter(j => j.discipline === disc || (j.secondaryDisciplines || []).includes(disc));
    if (pub !== "ALL") list = list.filter(j => j.publisher === pub);
    if (f.has("q1")) list = list.filter(j => j.quartile === "Q1");
    if (f.has("casTop")) list = list.filter(j => j.casTop);
    if (f.has("diamond")) list = list.filter(j => j.oaType === "Diamond OA");
    if (f.has("zeroApc")) list = list.filter(j => (j.apcUsd || 0) === 0);
    if (f.has("fast")) list = list.filter(j => j.firstDecisionDays <= 21);
    if (f.has("theoryCore")) list = list.filter(j => j.theoryPolicy === "Yes — Core");
    if (f.has("reviews")) list = list.filter(j => _isReviewJournal(j));
    if (f.has("letters")) list = list.filter(j => _isLetterJournal(j));
    if (f.has("hasCascade")) list = list.filter(j => (j.transferCascade || []).length > 0);

    if (sortBy === "IF_DESC") list.sort((a, b) => b.impactFactor - a.impactFactor);
    else if (sortBy === "CS_DESC") list.sort((a, b) => b.citeScore - a.citeScore);
    else if (sortBy === "SPEED_ASC") list.sort((a, b) => a.firstDecisionDays - b.firstDecisionDays || b.impactFactor - a.impactFactor);
    else if (sortBy === "ACC_DESC") list.sort((a, b) => b.acceptanceRate - a.acceptanceRate || b.impactFactor - a.impactFactor);
    else if (sortBy === "APC_ASC") list.sort((a, b) => (a.apcUsd || 0) - (b.apcUsd || 0) || b.impactFactor - a.impactFactor);
    else if (sortBy === "NAME_ASC") list.sort((a, b) => a.name.localeCompare(b.name));

    FINDER_STATE.explorerFiltered = list;

    const sumEl = document.getElementById("jf-exp-summary");
    if (sumEl) {
      sumEl.innerHTML = `
        <span>Showing <strong>${Math.min(list.length, FINDER_STATE.explorerLimit)}</strong> of <strong>${list.length}</strong> matching journals (Catalog: ${_getCatalog().length} verified)</span>
        <span style="font-size:11.4px; color:var(--text-muted);">Click any journal title for its full Editorial Dossier, Emphasis Profile &amp; On-Demand Recent Papers</span>
      `;
    }

    const host = document.getElementById("jf-exp-results");
    if (!host) return;
    if (!list.length) {
      host.innerHTML = `<div style="text-align:center; padding:32px; color:var(--text-secondary);">No journals match your Explorer query. <button type="button" class="btn btn-outline btn-sm" onclick="resetJournalExplorerFilters()">Reset Explorer</button></div>`;
      return;
    }

    const slice = list.slice(0, FINDER_STATE.explorerLimit);
    let bodyHtml = "";
    if (FINDER_STATE.explorerViewMode === "table") {
      bodyHtml = `
        <div style="overflow-x:auto;">
          <table class="jf-data-table">
            <thead>
              <tr>
                <th>Journal &amp; Scope</th>
                <th>Publisher</th>
                <th>IF (5Y)</th>
                <th>CiteScore</th>
                <th>JCR / CAS</th>
                <th>1st Dec.</th>
                <th>Accept</th>
                <th>OA / APC</th>
                <th>Pure Theory</th>
                <th style="text-align:right;">Actions</th>
              </tr>
            </thead>
            <tbody>
              ${slice.map(j => {
                const isPinned = FINDER_STATE.pinnedJournalIds.includes(j.id);
                const isSaved = _isShortlisted(j.id);
                return `
                  <tr>
                    <td style="width:270px; max-width:270px;">
                      <button type="button" class="castep-link-btn" style="font-weight:800; font-size:12.4px; color:var(--text-main); text-align:left;" onclick="openJournalDetailModal('${_esc(j.id)}')">${_esc(j.name)}</button>
                      ${j.match ? `<span class="badge" style="margin-left:5px; background:#ecfdf5; color:#047857; font-size:10px;">${j.match}%</span>` : ""}
                      <div style="max-width:255px; font-size:11px; color:var(--text-muted); white-space:nowrap; overflow:hidden; text-overflow:ellipsis;" title="${_esc(j.scope)}">${_esc(j.scope)}</div>
                    </td>
                    <td><span class="${_esc(j.publisherClass || "pub-badge-springer")}">${_esc(j.publisher)}</span></td>
                    <td><strong style="color:var(--primary-deep);">${j.impactFactor}</strong><div style="font-size:10.3px; color:var(--text-muted);">5Y: ${j.fiveYearIF}</div></td>
                    <td>${j.citeScore}<div style="font-size:10.3px; color:var(--text-muted);">SJR ${j.sjr}</div></td>
                    <td>${_esc(j.quartile)} · T${j.casTier}${j.casTop ? "★" : ""}</td>
                    <td><strong style="color:#1d4ed8;">${j.firstDecisionDays}d</strong></td>
                    <td><strong style="color:#15803d;">${j.acceptanceRate}%</strong></td>
                    <td>${_esc(j.oaType)}<div style="font-size:10.3px; color:var(--text-muted);">${j.apcUsd ? `$${j.apcUsd.toLocaleString()}` : "$0 req."}</div></td>
                    <td style="font-size:11px;">${_esc(j.theoryPolicy)}</td>
                    <td style="text-align:right; white-space:nowrap;">
                      <a href="${_esc(_guidelineUrl(j))}" target="_blank" rel="noopener noreferrer" class="jf-guidelines-link" style="padding:2px 7px; font-size:11px; margin-right:3px;" title="Official Author Submission Guidelines">📋 Guidelines ↗</a>
                      <button type="button" class="btn btn-sm ${isSaved ? "btn-primary" : "btn-outline"}" style="padding:2px 7px; font-size:11px;" onclick="toggleShortlistJournal('${_esc(j.id)}')" title="Save to Roadmap">${isSaved ? "★" : "☆"}</button>
                      <button type="button" class="btn btn-sm ${isPinned ? "btn-primary" : "btn-outline"}" style="padding:2px 7px; font-size:11px;" onclick="togglePinJournalCompare('${_esc(j.id)}')" title="Compare">${isPinned ? "✓" : "⚖️"}</button>
                      <button type="button" class="btn btn-outline btn-sm" style="padding:2px 7px; font-size:11px;" onclick="openJournalCoverLetterModal('${_esc(j.id)}')" title="Draft Cover Letter (.docx)">✉️</button>
                    </td>
                  </tr>
                `;
              }).join("")}
            </tbody>
          </table>
        </div>
      `;
    } else {
      bodyHtml = `
        <div style="display:grid; grid-template-columns:repeat(auto-fill, minmax(360px, 1fr)); gap:11px;">
          ${slice.map(j => {
            const isPinned = FINDER_STATE.pinnedJournalIds.includes(j.id);
            const isSaved = _isShortlisted(j.id);
            return `
              <div class="jf-pro-card" style="display:flex; flex-direction:column; gap:8px;">
                <div style="display:flex; justify-content:space-between; gap:8px; align-items:flex-start;">
                  <div>
                    <button type="button" class="castep-link-btn" style="font-size:14.5px; font-weight:800; color:var(--text-main); text-align:left;" onclick="openJournalDetailModal('${_esc(j.id)}')">${_esc(j.name)}</button>
                    <div style="display:flex; gap:5px; flex-wrap:wrap; margin-top:4px;">
                      <span class="${_esc(j.publisherClass || "pub-badge-springer")}">${_esc(j.publisher)}</span>
                      <span class="jf-meta-pill is-q">${_esc(j.quartile)} · CAS T${j.casTier}${j.casTop ? "★" : ""}</span>
                      <span class="jf-meta-pill">${_esc(j.oaType)}${j.apcUsd ? ` · $${j.apcUsd.toLocaleString()}` : " · $0"}</span>
                    </div>
                  </div>
                  <div style="text-align:right; flex-shrink:0;">
                    <div style="font-size:16px; font-weight:900; color:var(--primary-deep);">IF ${j.impactFactor}</div>
                    <div style="font-size:10.5px; color:var(--text-muted);">${j.firstDecisionDays}d · ${j.acceptanceRate}% acc</div>
                  </div>
                </div>
                <div style="font-size:12px; color:var(--text-secondary); line-height:1.45;">${_esc(j.scope)}</div>
                <div style="display:flex; gap:6px; justify-content:space-between; align-items:center; flex-wrap:wrap; margin-top:auto; padding-top:6px; border-top:1px dashed var(--border-color);">
                  <a href="${_esc(_guidelineUrl(j))}" target="_blank" rel="noopener noreferrer" class="jf-guidelines-link" style="padding:2px 7px; font-size:11px;">📋 Guidelines ↗</a>
                  <div style="display:flex; gap:5px;">
                    <button type="button" class="btn btn-sm ${isSaved ? "btn-primary" : "btn-outline"}" onclick="toggleShortlistJournal('${_esc(j.id)}')">${isSaved ? "★ Saved" : "☆ Save"}</button>
                    <button type="button" class="btn btn-sm ${isPinned ? "btn-primary" : "btn-outline"}" onclick="togglePinJournalCompare('${_esc(j.id)}')">${isPinned ? "✓" : "+ Compare"}</button>
                    <button type="button" class="btn btn-outline btn-sm" onclick="openJournalCoverLetterModal('${_esc(j.id)}')" title="Draft Cover Letter (.docx)">✉️</button>
                    <button type="button" class="btn btn-outline btn-sm" onclick="openJournalDetailModal('${_esc(j.id)}')" title="Editorial Dossier">🔍</button>
                  </div>
                </div>
              </div>
            `;
          }).join("")}
        </div>
      `;
    }

    const moreHtml = list.length > FINDER_STATE.explorerLimit
      ? `<div style="text-align:center; margin-top:12px;"><button type="button" class="btn btn-outline btn-sm" onclick="loadMoreExplorerJournals()">Load More (${list.length - FINDER_STATE.explorerLimit} remaining)</button></div>`
      : "";
    host.innerHTML = bodyHtml + moreHtml;
  }

  function exportJournalExplorerCsv() {
    const list = FINDER_STATE.explorerFiltered.length ? FINDER_STATE.explorerFiltered : _getCatalog();
    JournalFinderExporter.exportEnrichedCsv(list);
    _toast(`📊 Exported ${list.length} Explorer journals to CSV!`, "success");
  }

  // ---------- 10. MODE 3: Persistent Shortlist & Plan A/B/C Submission Roadmap ----------

  function _updateShortlistBadge() {
    const badge = document.getElementById("jf-shortlist-tab-badge");
    if (badge) badge.textContent = String((FINDER_STATE.shortlist || []).length);
  }

  function toggleShortlistJournal(journalId, preferredTier = null) {
    const idx = FINDER_STATE.shortlist.findIndex(it => it.id === journalId);
    const j = _findJournalById(journalId);
    if (!j) return;
    if (idx >= 0) {
      FINDER_STATE.shortlist.splice(idx, 1);
      _toast(`Removed ${j.name} from Shortlist.`, "info");
    } else {
      const autoTier = preferredTier || (j.impactFactor >= 14 || j.editorialTier === "FLAGSHIP_ULTRA" ? "A" : (j.firstDecisionDays <= 21 || j.acceptanceRate >= 32 ? "C" : "B"));
      FINDER_STATE.shortlist.push({
        id: j.id,
        tier: autoTier,
        status: "Shortlisted",
        note: "",
        addedAt: new Date().toISOString()
      });
      _toast(`⭐ Saved ${j.name} to Plan ${autoTier} Roadmap!`, "success");
    }
    _saveShortlist(FINDER_STATE.shortlist);
    _updateShortlistBadge();
    _renderInitialPortfolioDashboard();
    if (FINDER_STATE.activeWorkspaceMode === "shortlist") renderShortlistWorkspace();
    else if (FINDER_STATE.activeWorkspaceMode === "explorer") renderJournalExplorer();
    else if (FINDER_STATE.filteredJournals.length) sortAndRenderJournalResultsPro();
  }

  function updateShortlistItem(journalId, field, value) {
    const item = FINDER_STATE.shortlist.find(it => it.id === journalId);
    if (!item) return;
    item[field] = value;
    _saveShortlist(FINDER_STATE.shortlist);
    if (field === "tier") renderShortlistWorkspace();
  }

  function clearJournalShortlist() {
    if (!FINDER_STATE.shortlist.length) return;
    FINDER_STATE.shortlist = [];
    _saveShortlist([]);
    _updateShortlistBadge();
    _renderInitialPortfolioDashboard();
    renderShortlistWorkspace();
    _toast("Cleared Shortlist & Roadmap.", "info");
  }

  function autoPopulateRoadmapFromMatches() {
    const list = FINDER_STATE.filteredJournals.length ? FINDER_STATE.filteredJournals : FINDER_STATE.allScoredJournals;
    if (!list.length) {
      _toast("Run an analysis first to auto-build a Plan A → B → C Roadmap.", "warn");
      return;
    }
    const sorted = [...list].sort((a, b) => b.match - a.match || b.impactFactor - a.impactFactor);
    const planA = sorted.find(j => j.tierFlags?.flagship && j.deskRejectRisk !== "EXTREME") || sorted[0];
    const planB = sorted.find(j => j.id !== planA?.id && j.tierFlags?.sweetspot) || sorted[1];
    const planC = sorted.find(j => j.id !== planA?.id && j.id !== planB?.id && (j.firstDecisionDays <= 22 || j.acceptanceRate >= 28)) || sorted[2];

    const addIfMissing = (j, tier) => {
      if (!j) return;
      const ex = FINDER_STATE.shortlist.find(it => it.id === j.id);
      if (ex) ex.tier = tier;
      else FINDER_STATE.shortlist.push({ id: j.id, tier, status: "Shortlisted", note: `Auto-selected (${j.match}% match)`, addedAt: new Date().toISOString() });
    };
    addIfMissing(planA, "A");
    addIfMissing(planB, "B");
    addIfMissing(planC, "C");
    _saveShortlist(FINDER_STATE.shortlist);
    _updateShortlistBadge();
    switchJournalFinderMode("shortlist");
    _toast("🗺️ Built Plan A → B → C Submission Roadmap from your top AI matches!", "success");
  }

  function compareShortlistedJournals() {
    const ids = FINDER_STATE.shortlist.slice(0, 6).map(it => it.id);
    if (ids.length < 2) {
      _toast("Save at least 2 journals in your Shortlist to compare them side-by-side.", "warn");
      return;
    }
    FINDER_STATE.pinnedJournalIds = ids;
    _renderCompareTray();
    openJournalCompareModal();
  }

  function exportShortlistCsv() {
    const objs = FINDER_STATE.shortlist.map(it => _findJournalById(it.id)).filter(Boolean);
    if (!objs.length) {
      _toast("Your shortlist is empty.", "warn");
      return;
    }
    JournalFinderExporter.exportEnrichedCsv(objs);
    _toast(`📥 Exported ${objs.length} shortlisted journals to CSV!`, "success");
  }

  function renderShortlistWorkspace() {
    const host = document.getElementById("jf-shortlist-body");
    if (!host) return;
    const sl = FINDER_STATE.shortlist || [];
    if (!sl.length) {
      host.innerHTML = `
        <div style="text-align:center; padding:42px 20px; color:var(--text-secondary);">
          <div style="font-size:38px; margin-bottom:10px;">🗺️</div>
          <div style="font-weight:800; font-size:15px; color:var(--text-main); margin-bottom:6px;">Your Submission Roadmap Is Empty</div>
          <div style="font-size:12.5px; max-width:460px; margin:0 auto 14px; line-height:1.55;">
            Save target journals from <strong>🎯 AI Manuscript Matcher</strong> or <strong>🗂️ 553-Journal Explorer</strong> using the <strong>☆ Save</strong> button to build a persistent <strong>Plan A → Plan B → Plan C</strong> submission pipeline.
          </div>
          <div style="display:flex; gap:8px; justify-content:center; flex-wrap:wrap;">
            <button type="button" class="btn btn-primary btn-sm" onclick="switchJournalFinderMode('matcher')">🎯 Go to AI Matcher</button>
            <button type="button" class="btn btn-outline btn-sm" onclick="switchJournalFinderMode('explorer')">🗂️ Browse 553 Journals</button>
          </div>
        </div>
      `;
      return;
    }

    const hydrated = sl.map(it => ({ item: it, j: _findJournalById(it.id) })).filter(x => x.j);
    const avgDays = Math.round(hydrated.reduce((s, x) => s + x.j.firstDecisionDays, 0) / Math.max(1, hydrated.length));
    const maxIf = Math.max(...hydrated.map(x => x.j.impactFactor));
    const zeroApcCnt = hydrated.filter(x => (x.j.apcUsd || 0) === 0).length;

    const kpiStrip = `
      <div class="jf-kpi-strip" style="display:grid; grid-template-columns:repeat(auto-fit, minmax(150px, 1fr)); gap:9px; margin-top:8px;">
        <div class="kpi-card" style="padding:9px 12px;"><div class="kpi-label">Shortlisted Venues</div><div class="kpi-value" style="font-size:19px;">${hydrated.length}</div></div>
        <div class="kpi-card" style="padding:9px 12px;"><div class="kpi-label">Peak Target IF</div><div class="kpi-value" style="font-size:19px; color:var(--primary-deep);">${maxIf.toFixed(1)}</div></div>
        <div class="kpi-card" style="padding:9px 12px;"><div class="kpi-label">Avg 1st Decision</div><div class="kpi-value" style="font-size:19px; color:#1d4ed8;">${avgDays}d</div></div>
        <div class="kpi-card" style="padding:9px 12px;"><div class="kpi-label">$0 Mandatory APC</div><div class="kpi-value" style="font-size:19px; color:#15803d;">${zeroApcCnt}/${hydrated.length}</div></div>
      </div>
    `;

    const colDefs = [
      { key: "A", title: "🌟 Plan A · Flagship / First Choice", color: "#9a4412" },
      { key: "B", title: "🎯 Plan B · Optimal Sweet Spot", color: "#1d4ed8" },
      { key: "C", title: "⚡ Plan C · Fast / Safe Backup", color: "#15803d" }
    ];

    const colsHtml = colDefs.map(col => {
      const items = hydrated.filter(x => (x.item.tier || "B") === col.key);
      return `
        <div class="jf-roadmap-col">
          <div class="jf-roadmap-col-hd" style="color:${col.color}; border-bottom-color:${col.color}40;">
            <span>${col.title}</span>
            <span class="jf-tab-count">${items.length}</span>
          </div>
          ${items.length ? items.map(({ item, j }) => `
            <div class="jf-roadmap-item">
              <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:6px;">
                <div>
                  <button type="button" class="castep-link-btn" style="font-weight:800; font-size:13.2px; color:var(--text-main); text-align:left;" onclick="openJournalDetailModal('${_esc(j.id)}')">${_esc(j.name)}</button>
                  <div style="font-size:11px; color:var(--text-muted);">${_esc(j.publisher)} · IF <strong>${j.impactFactor}</strong> · ${j.firstDecisionDays}d · ${j.apcUsd ? `$${j.apcUsd.toLocaleString()}` : "$0 req."}</div>
                </div>
                <button type="button" class="plag-excl-btn" style="font-size:10.5px; padding:2px 6px;" onclick="toggleShortlistJournal('${_esc(j.id)}')" title="Remove">✕</button>
              </div>
              <div style="display:flex; gap:6px; flex-wrap:wrap;">
                <select class="jf-field-input" style="font-size:11.4px; padding:4px 7px; width:auto;" onchange="updateShortlistItem('${_esc(j.id)}', 'tier', this.value)">
                  <option value="A" ${item.tier === "A" ? "selected" : ""}>Plan A</option>
                  <option value="B" ${item.tier === "B" ? "selected" : ""}>Plan B</option>
                  <option value="C" ${item.tier === "C" ? "selected" : ""}>Plan C</option>
                </select>
                <select class="jf-field-input" style="font-size:11.4px; padding:4px 7px; flex:1;" onchange="updateShortlistItem('${_esc(j.id)}', 'status', this.value)">
                  ${ROADMAP_STATUSES.map(st => `<option value="${st}" ${item.status === st ? "selected" : ""}>${st}</option>`).join("")}
                </select>
              </div>
              <input type="text" class="jf-field-input" value="${_esc(item.note || "")}" placeholder="Notes (e.g. target editor, deadline, word limit…)"
                style="font-size:11.5px; padding:5px 8px;" onchange="updateShortlistItem('${_esc(j.id)}', 'note', this.value)" />
              ${(j.transferCascade || []).length ? `<div style="font-size:10.8px; color:var(--text-secondary);">🔀 Cascade: ${j.transferCascade.slice(0, 3).map(c => `<button type="button" class="castep-link-btn" style="font-size:10.8px;" onclick="openJournalDetailByName('${_esc(c).replace(/'/g, "\\'")}')">${_esc(c)}</button>`).join(" → ")}</div>` : ""}
              <div style="display:flex; gap:5px; flex-wrap:wrap; padding-top:4px; border-top:1px dashed var(--border-color);">
                <a href="${_esc(_guidelineUrl(j))}" target="_blank" rel="noopener noreferrer" class="jf-guidelines-link" style="flex:1; justify-content:center; font-size:11px; padding:3px 6px;">📋 Guidelines ↗</a>
                <button type="button" class="btn btn-outline btn-sm" style="flex:1; font-size:11px; padding:3px 6px;" onclick="openJournalCoverLetterModal('${_esc(j.id)}')">✉️ Cover Letter</button>
                <button type="button" class="btn btn-outline btn-sm" style="flex:1; font-size:11px; padding:3px 6px;" onclick="openJournalDetailModal('${_esc(j.id)}')">🔍 Dossier</button>
              </div>
            </div>
          `).join("") : `<div style="font-size:11.8px; color:var(--text-muted); padding:14px 6px; text-align:center;">No journals assigned to Plan ${col.key} yet.</div>`}
        </div>
      `;
    }).join("");

    host.innerHTML = `${kpiStrip}<div class="jf-roadmap-cols">${colsHtml}</div>`;
  }

  // ---------- 11. Full Journal Dossier Detail Drawer (with On-Demand Live OpenAlex Papers) ----------

  function openJournalDetailByName(name) {
    const j = _findJournalByName(name);
    if (!j) {
      _toast(`"${name}" is not in the curated 553-journal catalog.`, "info");
      return;
    }
    openJournalDetailModal(j.id);
  }

  function openJournalDetailModal(journalId) {
    const j = _findJournalById(journalId);
    if (!j) return;
    FINDER_STATE.detailJournalId = j.id;
    const modal = document.getElementById("jf-detail-modal");
    const titleEl = document.getElementById("jf-detail-modal-title");
    if (titleEl) titleEl.textContent = `🔍 ${j.name} — Editorial Dossier`;
    _renderJournalDetailBody(j);
    modal?.classList.add("open");
  }

  function closeJournalDetailModal() {
    document.getElementById("jf-detail-modal")?.classList.remove("open");
  }

  function _renderJournalDetailBody(j) {
    const body = document.getElementById("jf-detail-modal-body");
    if (!body) return;
    const isSaved = _isShortlisted(j.id);
    const isPinned = FINDER_STATE.pinnedJournalIds.includes(j.id);
    const curAbsWords = (document.getElementById("finder-abstract-input")?.value || "").trim().split(/\s+/).filter(Boolean).length;
    const limitW = j.abstractWordLimit || 250;
    const withinLimit = curAbsWords === 0 || curAbsWords <= limitW;
    const emp = j.editorialEmphasis || { novelty: 70, physics: 70, application: 70, methodology: 70 };
    const cachedPapers = FINDER_STATE.detailPapersCache[j.id] || j.liveEvidencePapers || null;

    const empBar = (label, val, col) => `
      <div class="jf-emphasis-bar">
        <div style="display:flex; justify-content:space-between; font-size:11.6px; margin-bottom:4px;">
          <span style="font-weight:700; color:var(--text-main);">${label}</span>
          <strong style="color:${col};">${val}/100</strong>
        </div>
        <div style="height:6px; background:#efe8dc; border-radius:999px; overflow:hidden;">
          <div style="height:100%; width:${val}%; background:${col}; border-radius:999px;"></div>
        </div>
      </div>
    `;

    const cascadeBlock = (j.transferCascade || []).length
      ? `
        <div style="margin-bottom:14px;">
          <div style="font-size:12.5px; font-weight:800; color:var(--primary-deep); margin-bottom:6px;">🔀 Publisher Manuscript Transfer Cascade</div>
          <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap; padding:10px 12px; background:#fbf8f3; border:1px solid var(--border-color); border-radius:8px;">
            <span style="font-weight:800; color:var(--text-main); font-size:12px;">${_esc(j.name)}</span>
            ${j.transferCascade.map(c => `→ <button type="button" class="jf-cascade-btn" onclick="openJournalDetailByName('${_esc(c).replace(/'/g, "\\'")}')">${_esc(c)}</button>`).join(" ")}
          </div>
        </div>
      ` : "";

    let papersHtml = "";
    if (Array.isArray(cachedPapers) && cachedPapers.length) {
      papersHtml = cachedPapers.map(p => `
        <div class="jf-ev-paper">
          <div>
            <a href="${_esc(p.url)}" target="_blank" rel="noopener noreferrer" style="font-weight:700; color:var(--primary-deep); text-decoration:none;">${_esc(p.title)} ↗</a>
            <div style="font-size:11px; color:var(--text-muted); margin-top:2px;">${_esc(p.authors)} · <strong>${_esc(p.year)}</strong> · ${p.citations || 0} citations${p.doi ? ` · DOI: ${_esc(p.doi)}` : ""}</div>
          </div>
          <span class="jf-ev-prov">${_esc(p.provider || "Crossref/OA")}</span>
        </div>
      `).join("");
    } else if (cachedPapers && cachedPapers.loading) {
      papersHtml = `<div style="font-size:12px; color:#5b21b6; padding:10px;">⏳ Querying live recent papers published in ${_esc(j.name)}…</div>`;
    } else {
      papersHtml = `<div style="font-size:12px; color:var(--text-muted); padding:6px 0;">Click <strong>⚡ Fetch Live Recent Papers</strong> to inspect recently published articles in <strong>${_esc(j.name)}</strong>${FINDER_STATE.title ? " related to your manuscript topic" : ""}.</div>`;
    }

    body.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:flex-start; flex-wrap:wrap; gap:10px; margin-bottom:12px;">
        <div>
          <div style="display:flex; align-items:center; gap:7px; flex-wrap:wrap; margin-bottom:5px;">
            <span class="${_esc(j.publisherClass || "pub-badge-springer")}">${_esc(j.publisher)}</span>
            <span class="jf-meta-pill is-q">${_esc(j.quartile)} · CAS Tier ${j.casTier}${j.casTop ? " ★ Top" : ""}</span>
            <span class="jf-meta-pill ${j.oaType === "Diamond OA" ? "is-diamond" : ""}">${_esc(j.oaType)} · ${j.apcUsd ? `$${j.apcUsd.toLocaleString()} APC` : "$0 Mandatory APC"}</span>
            ${j.match ? `<span class="badge" style="background:#ecfdf5; color:#047857; font-weight:800;">${j.match}% Match</span>` : ""}
          </div>
          <div style="font-size:13px; color:var(--text-secondary); line-height:1.5;">${_esc(j.scope)}</div>
        </div>
        <div style="display:flex; gap:6px; flex-wrap:wrap;">
          <a href="${_esc(_guidelineUrl(j))}" target="_blank" rel="noopener noreferrer" class="jf-guidelines-link">📋 Submission Guidelines ↗</a>
          <button type="button" class="btn btn-primary btn-sm" onclick="closeJournalDetailModal(); openJournalCoverLetterModal('${_esc(j.id)}')">✉️ Draft Cover Letter (.docx)</button>
          <button type="button" class="btn btn-sm ${isSaved ? "btn-primary" : "btn-outline"}" onclick="toggleShortlistJournal('${_esc(j.id)}'); _refreshDetailIfOpen('${_esc(j.id)}')">${isSaved ? "★ In Shortlist" : "☆ Save to Roadmap"}</button>
          <button type="button" class="btn btn-sm ${isPinned ? "btn-primary" : "btn-outline"}" onclick="togglePinJournalCompare('${_esc(j.id)}'); _refreshDetailIfOpen('${_esc(j.id)}')">${isPinned ? "✓ Pinned" : "+ Compare"}</button>
          <a href="${_esc(j.homepageUrl || j.url)}" target="_blank" rel="noopener noreferrer" class="btn btn-outline btn-sm">🌐 Homepage ↗</a>
        </div>
      </div>

      <div class="jf-metrics-pro-grid" style="margin-bottom:14px;">
        <div><span>Clarivate IF (${_esc(j.jifYear || "JCR 2024")})</span><strong style="color:var(--primary-deep);">${j.impactFactor}</strong><small>5-Year IF: ${j.fiveYearIF}</small></div>
        <div><span>CiteScore / SJR</span><strong>${j.citeScore}</strong><small>SJR ${j.sjr} · h5-index: ${j.h5Index}</small></div>
        <div><span>1st Decision / Accept</span><strong style="color:#1d4ed8;">${j.firstDecisionDays}d</strong><small>Total Accept ~${j.acceptanceDays}d</small></div>
        <div><span>Acceptance Rate</span><strong style="color:#15803d;">${j.acceptanceRate}%</strong><small>Base Desk Risk: ${j.deskRejectBase || 40}%</small></div>
        <div><span>Pure Theory / DFT Policy</span><strong style="font-size:12px;">${_esc(j.theoryPolicy)}</strong><small>Format: ${_esc(j.abstractFormat)}</small></div>
        <div><span>Manuscript &amp; Abstract Limits</span><strong style="color:${withinLimit ? "#15803d" : "#c2410c"};">≤${(j.manuscriptWordLimit || 12000).toLocaleString()}w · Abs ${limitW}w</strong><small>≤${j.maxFigures || 12} figs · ≤${j.maxRefs || 120} refs ${curAbsWords > 0 ? (withinLimit ? `· ✓ Abs ${curAbsWords}w` : `· ⚠ Trim Abs ${curAbsWords - limitW}w`) : ""}</small></div>
      </div>

      <div style="margin-bottom:14px;">
        <div style="font-size:12.5px; font-weight:800; color:var(--primary-deep); margin-bottom:7px;">🧭 Editorial Emphasis Profile</div>
        <div class="jf-emphasis-grid">
          ${empBar("Conceptual Novelty", emp.novelty, "#9a4412")}
          ${empBar("Fundamental Physics / Mechanism", emp.physics, "#2563eb")}
          ${empBar("Technological Application", emp.application, "#15803d")}
          ${empBar("Methodology & Rigor", emp.methodology, "#7c3aed")}
        </div>
      </div>

      ${cascadeBlock}

      <div style="margin-bottom:14px;">
        <div style="font-size:12.5px; font-weight:800; color:var(--primary-deep); margin-bottom:6px;">🏷️ Indexed Scope Keywords</div>
        <div style="display:flex; flex-wrap:wrap; gap:5px;">
          ${(j.keywords || []).map(k => `<span class="journal-tag-chip">${_esc(k)}</span>`).join("")}
        </div>
      </div>

      <div style="padding:11px 13px; background:#fbf8f3; border:1px solid var(--border-color); border-radius:9px;">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:8px;">
          <strong style="font-size:12.5px; color:var(--primary-deep);">⚡ Live Recent Papers in ${_esc(j.name)}</strong>
          <button type="button" class="btn btn-outline btn-sm" onclick="fetchOnDemandJournalPapers('${_esc(j.id)}')">⚡ Fetch Live Recent Papers</button>
        </div>
        <div style="display:flex; flex-direction:column; gap:7px;">${papersHtml}</div>
      </div>
    `;
  }

  function _refreshDetailIfOpen(journalId) {
    const modal = document.getElementById("jf-detail-modal");
    if (modal?.classList.contains("open") && FINDER_STATE.detailJournalId === journalId) {
      const j = _findJournalById(journalId);
      if (j) _renderJournalDetailBody(j);
    }
  }

  async function fetchOnDemandJournalPapers(journalId) {
    const j = _findJournalById(journalId);
    if (!j) return;
    FINDER_STATE.detailPapersCache[journalId] = { loading: true };
    _renderJournalDetailBody(j);
    try {
      const topicQ = (FINDER_STATE.title || FINDER_STATE.keywords || "").replace(/[^\w\s-]/g, " ").trim().split(/\s+/).slice(0, 6).join(" ");
      const crParams = new URLSearchParams({
        "query.container-title": j.name,
        rows: "6",
        sort: "published",
        order: "desc",
        mailto: "lamvt.skku@gmail.com"
      });
      if (topicQ) crParams.set("query.bibliographic", topicQ);
      const resp = await fetch(`https://api.crossref.org/works?${crParams.toString()}`);
      const data = await resp.json();
      const items = (data?.message?.items || []).map(it => ({
        title: (it.title || ["Untitled"])[0],
        authors: (it.author || []).slice(0, 3).map(a => [a.given, a.family].filter(Boolean).join(" ")).filter(Boolean).join(", ") || "Authors",
        year: String(it.issued?.["date-parts"]?.[0]?.[0] || ""),
        citations: it["is-referenced-by-count"] || 0,
        doi: it.DOI || "",
        url: it.DOI ? `https://doi.org/${it.DOI}` : (it.URL || j.url),
        provider: "Crossref Live"
      }));
      FINDER_STATE.detailPapersCache[journalId] = items;
    } catch (err) {
      FINDER_STATE.detailPapersCache[journalId] = [];
      _toast(`Could not load live papers: ${err.message}`, "warn");
    }
    _renderJournalDetailBody(j);
  }

  // ---------- 12. Pro Cover Letter Studio (Delegated to JournalCoverLetterStudio — Genuine .docx Export) ----------

  function openJournalCoverLetterModal(journalId = null) {
    if (global.JournalCoverLetterStudio && typeof global.JournalCoverLetterStudio.open === "function") {
      global.JournalCoverLetterStudio.open(journalId);
      return;
    }
    _toast("Cover Letter Studio module is loading — please retry in a moment.", "warn");
  }

  function closeJournalCoverLetterModal() {
    if (global.JournalCoverLetterStudio && typeof global.JournalCoverLetterStudio.close === "function") {
      global.JournalCoverLetterStudio.close();
      return;
    }
    document.getElementById("jf-cover-modal")?.classList.remove("open");
  }

  // ---------- 13. Side-by-Side Comparison Tray + Modal (Sortable Table + SVG Radar + Scatter Plot) ----------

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
    if (FINDER_STATE.activeWorkspaceMode === "explorer") renderJournalExplorer();
    else if (FINDER_STATE.filteredJournals.length) sortAndRenderJournalResultsPro();
    _renderCompareTray();
  }

  function clearPinnedJournals() {
    FINDER_STATE.pinnedJournalIds = [];
    if (FINDER_STATE.activeWorkspaceMode === "explorer") renderJournalExplorer();
    else if (FINDER_STATE.filteredJournals.length) sortAndRenderJournalResultsPro();
    _renderCompareTray();
  }

  function _getPinnedJournalObjects() {
    return FINDER_STATE.pinnedJournalIds.map(id => {
      const j = _findJournalById(id);
      if (!j) return null;
      return {
        ...j,
        match: j.match ?? 70,
        subScores: j.subScores || { styleFit: 70 },
        deskRejectRisk: j.deskRejectRisk || (j.deskRejectBase >= 65 ? "HIGH" : (j.deskRejectBase >= 40 ? "MODERATE" : "LOW"))
      };
    }).filter(Boolean);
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
            ${_esc(j.name)} <small>(IF ${j.impactFactor})</small>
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
              <th>Word / Abs Limit</th>
              ${th("styleFit", "Style Fit")}
              ${th("liveMatchCount", "Live Papers")}
              <th>Desk Risk</th>
            </tr>
          </thead>
          <tbody>
            ${sorted.map(j => `
              <tr>
                <td style="text-align:left; font-weight:700;">
                  <a href="${_esc(j.homepageUrl || j.url)}" target="_blank" rel="noopener noreferrer" style="color:var(--text-main); text-decoration:none;">${_esc(j.name)} ↗</a>
                  <div style="font-size:10.8px; color:var(--text-muted); font-weight:500;">${_esc(j.publisher)} · <a href="${_esc(_guidelineUrl(j))}" target="_blank" rel="noopener noreferrer" style="color:var(--primary-deep); font-weight:700;">Guidelines ↗</a></div>
                </td>
                <td class="${j.match === maxMatch ? "jf-best-cell" : ""}"><strong>${j.match}%</strong></td>
                <td class="${j.impactFactor === maxIf ? "jf-best-cell" : ""}"><strong>${j.impactFactor}</strong><div style="font-size:10.5px; color:var(--text-muted);">5Y: ${j.fiveYearIF}</div></td>
                <td class="${j.citeScore === maxCs ? "jf-best-cell" : ""}">${j.citeScore} / ${j.sjr}</td>
                <td>${_esc(j.quartile)} · T${j.casTier}${j.casTop ? "★" : ""}</td>
                <td class="${j.firstDecisionDays === minDays ? "jf-best-cell" : ""}">${j.firstDecisionDays}d</td>
                <td class="${j.acceptanceRate === maxAcc ? "jf-best-cell" : ""}">${j.acceptanceRate}%</td>
                <td>${_esc(j.oaType)}<div style="font-size:10.5px; color:var(--text-muted);">${j.apcUsd ? `$${j.apcUsd.toLocaleString()}` : "$0 req."}</div></td>
                <td style="font-size:11px;">${_esc(j.theoryPolicy)}</td>
                <td>≤${(j.manuscriptWordLimit || 12000).toLocaleString()}w<div style="font-size:10.3px; color:var(--text-muted);">Abs ${j.abstractWordLimit}w · ${j.maxFigures || 12} figs</div></td>
                <td class="${(j.subScores?.styleFit || 0) === maxStyle ? "jf-best-cell" : ""}">${j.subScores?.styleFit || 0}%</td>
                <td>${j.liveMatchCount || 0}</td>
                <td><span class="jf-risk-pill ${j.deskRejectRisk === "LOW" ? "is-low" : (j.deskRejectRisk === "MODERATE" ? "is-mod" : "is-high")}">${j.deskRejectRisk}</span></td>
              </tr>
            `).join("")}
          </tbody>
        </table>
      </div>
    `;

    const radarSvg = _buildRadarChartSvg(sorted);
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

  // ---------- 14. Export Strategy Dossier & CSV Actions ----------

  function exportJournalStrategyDossier(mode = "print") {
    if (!FINDER_STATE.allScoredJournals.length) {
      _toast("Run a journal analysis first before exporting your strategy dossier.", "warn");
      return;
    }
    const pinned = _getPinnedJournalObjects();
    const targetList = pinned.length >= 2 ? pinned : FINDER_STATE.filteredJournals.slice(0, 12);
    const guide = FINDER_STATE.rhetoric
      ? AbstractRhetoricAnalyzer.getTailoringGuide(FINDER_STATE.rhetoric, FINDER_STATE.activeTailorFamily)
      : null;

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

  // ---------- Global Window Bindings ----------
  global.initJournalFinderStudio = initJournalFinderStudio;
  global.switchJournalFinderMode = switchJournalFinderMode;
  global.switchJournalAnalysisTier = switchJournalAnalysisTier;
  global.jumpToExplorerWithFacet = jumpToExplorerWithFacet;
  global.preloadJournalFinderAI = preloadJournalFinderAI;
  global.setJournalFinderModel = setJournalFinderModel;
  global.setJournalArticleType = setJournalArticleType;
  global.setJournalGoalPreset = setJournalGoalPreset;
  global.toggleJournalWeightSliders = toggleJournalWeightSliders;
  global.updateJournalCustomWeights = updateJournalCustomWeights;
  global.toggleJournalRhetoricCollapse = toggleJournalRhetoricCollapse;
  global.setJournalResultsView = setJournalResultsView;
  global.handleJournalFinderFileUpload = handleJournalFinderFileUpload;
  global.handleFullManuscriptAuditUpload = handleFullManuscriptAuditUpload;
  global.loadSampleFullManuscriptPro = loadSampleFullManuscriptPro;
  global.importFullFromPlagiarismTabPro = importFullFromPlagiarismTabPro;
  global.renderFullManuscriptAuditCard = renderFullManuscriptAuditCard;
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
  // Explorer bindings
  global.renderJournalExplorer = renderJournalExplorer;
  global.setJournalExplorerView = setJournalExplorerView;
  global.toggleJournalExplorerFacet = toggleJournalExplorerFacet;
  global.resetJournalExplorerFilters = resetJournalExplorerFilters;
  global.loadMoreExplorerJournals = loadMoreExplorerJournals;
  global.exportJournalExplorerCsv = exportJournalExplorerCsv;
  // Shortlist & Roadmap bindings
  global.toggleShortlistJournal = toggleShortlistJournal;
  global.updateShortlistItem = updateShortlistItem;
  global.clearJournalShortlist = clearJournalShortlist;
  global.autoPopulateRoadmapFromMatches = autoPopulateRoadmapFromMatches;
  global.compareShortlistedJournals = compareShortlistedJournals;
  global.exportShortlistCsv = exportShortlistCsv;
  global.renderShortlistWorkspace = renderShortlistWorkspace;
  // Detail Dossier & Cover Letter Studio bindings
  global.openJournalDetailModal = openJournalDetailModal;
  global.openJournalDetailByName = openJournalDetailByName;
  global.closeJournalDetailModal = closeJournalDetailModal;
  global._refreshDetailIfOpen = _refreshDetailIfOpen;
  global.fetchOnDemandJournalPapers = fetchOnDemandJournalPapers;
  global.openJournalCoverLetterModal = openJournalCoverLetterModal;
  global.closeJournalCoverLetterModal = closeJournalCoverLetterModal;

  document.addEventListener("DOMContentLoaded", () => {
    setTimeout(initJournalFinderStudio, 100);
  });
})(window);
