// ============================================================================
// Plagiarism Studio — Turnitin / iThenticate-Standard Audit Workspace UI (v371)
//   - Primary Similarity % = STRICT contiguous lexical overlaps ONLY (Verbatim + Strict Mosaic)
//   - Exact Span-Level Highlighting (NEVER highlights unmatched words in a sentence!)
//   - Auto-Excludes Academic Front-Matter (Authors, Affiliations, Emails) & Back-Matter
//   - Separate Opt-In Calibrated AI Paraphrase Advisory (BGE >= 0.90 / MiniLM >= 0.86 + z-score)
//   - Zero External LLM / Gemini Keys — 100% Built-In On-Site Browser AI
// ============================================================================

(function (global) {
  "use strict";

  const PLAG_STATE = {
    worker: null,
    workerReady: false,
    aiStatus: {
      status: "idle",
      modelId: "Xenova/all-MiniLM-L6-v2",
      backend: "not_loaded",
      progress: 0,
      message: "Built-In Neural AI: Ready (Optional Paraphrase Advisory)"
    },
    targetDoc: null,
    manuscript: null,
    localCorpus: [],
    scanDepth: "standard",
    channels: {
      scholarly: true,
      localCorpus: true,
      personalLibrary: true,
      selfAudit: true,
      neuralAI: true
    },
    exclusions: {
      excludeFrontMatter: true,
      excludeBackMatter: true,
      excludeReferences: true,
      excludeQuotes: true,
      excludeFormulas: true,
      excludeMethodsBoilerplate: false,
      minMatchWords: 7,
      smallSourceMode: "none",     // Default OFF (Turnitin standard: show all verified matches >= N words); optional "turnitin" | "1pct" | "2pct"
      showSemanticAdvisory: false, // Decoupled from Turnitin Overall Similarity %!
      semanticThreshold: 0.86,     // Auto-calibrates to 0.90 for bge-small-en-v1.5!
      excludedSourceIds: []
    },
    running: false,
    runSeq: 0,
    abortCtrl: null,
    activeInspectorTab: "sources", // "sources" | "sections" | "matrix" | "settings"
    activeMatchFilter: "all",      // "all" | "verbatim" | "mosaic" | "self" | "advisory"
    report: null,
    matrix: null,
    selectedSpanId: null,
    selectedMatrixPair: null,
    initialized: false
  };
  global.PLAG_STATE = PLAG_STATE;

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

  function _defaultThresholdForModel(modelId) {
    return String(modelId || "").toLowerCase().includes("bge") ? 0.90 : 0.86;
  }

  // ---------- 1. Dedicated ES Module Web Worker Management ----------

  function _ensureWorker() {
    if (PLAG_STATE.worker) return PLAG_STATE.worker;
    const w = new Worker("plagiarism_worker.js?v=382", { type: "module" });
    w.onmessage = _handleWorkerMessage;
    w.onerror = (err) => {
      console.error("[PlagiarismWorker]", err);
      PLAG_STATE.running = false;
      _setProgressUI(false);
      _updateAiPill({ status: "fallback", message: "Worker error — click Preload AI or Retry" });
      _toast(`Plagiarism worker error: ${err.message || "See console"}`, "error");
    };
    PLAG_STATE.worker = w;
    return w;
  }

  function _handleWorkerMessage(ev) {
    const msg = ev.data || {};
    if (msg.type === "AI_STATUS") {
      _updateAiPill(msg);
      return;
    }
    if (msg.type === "PROGRESS") {
      if (msg.runId && msg.runId !== PLAG_STATE.runSeq) return;
      _setProgressUI(true, msg.stage, msg.pct, msg.label);
      return;
    }
    if (msg.type === "AUDIT_RESULT") {
      if (msg.runId !== PLAG_STATE.runSeq) return;
      PLAG_STATE.running = false;
      PLAG_STATE.report = msg.report;
      global.currentPlagResults = {
        fullText: PLAG_STATE.manuscript?.fullText || "",
        overall_similarity: msg.report.overallSimilarityPct,
        docName: PLAG_STATE.manuscript?.docName || "Manuscript"
      };
      _setProgressUI(false);
      renderPlagAuditWorkspace();
      const advN = (msg.report.semanticAdvisories || []).length;
      _toast(`✅ Turnitin Audit Complete: ${msg.report.overallSimilarityPct.toFixed(1)}% Similarity Index (${msg.report.uniqueSourcesCount} source${msg.report.uniqueSourcesCount === 1 ? "" : "s"}${advN ? ` · ${advN} AI advisory` : ""}).`, "success");
      return;
    }
    if (msg.type === "RECOMPUTE_RESULT") {
      PLAG_STATE.report = msg.report;
      if (global.currentPlagResults) global.currentPlagResults.overall_similarity = msg.report.overallSimilarityPct;
      renderPlagAuditWorkspace();
      return;
    }
    if (msg.type === "MATRIX_RESULT") {
      if (msg.runId !== PLAG_STATE.runSeq) return;
      PLAG_STATE.running = false;
      PLAG_STATE.matrix = msg.matrix;
      PLAG_STATE.activeInspectorTab = "matrix";
      _setProgressUI(false);
      renderPlagAuditWorkspace();
      _toast(`📊 Generated ${msg.matrix?.docNames?.length || 0}×${msg.matrix?.docNames?.length || 0} Cross-Document Similarity Matrix!`, "success");
      return;
    }
    if (msg.type === "ABORTED") {
      PLAG_STATE.running = false;
      _setProgressUI(false);
      _toast("Audit cancelled.", "info");
      return;
    }
    if (msg.type === "ERROR") {
      PLAG_STATE.running = false;
      _setProgressUI(false);
      _toast(`Audit error: ${msg.error || "Unknown error"}`, "error");
    }
  }

  function _updateAiPill(patch) {
    Object.assign(PLAG_STATE.aiStatus, patch);
    const pill = document.getElementById("plag-ai-status-pill");
    const progBar = document.getElementById("plag-ai-dl-bar");
    const st = PLAG_STATE.aiStatus;
    if (pill) {
      let cls = "is-idle";
      if (st.status === "ready") cls = "is-ready";
      else if (st.status === "loading") cls = "is-loading";
      else if (st.status === "fallback") cls = "is-warn";
      pill.className = `plag-ai-pill ${cls}`;
      pill.innerHTML = `<span class="plag-ai-dot"></span><span>${_esc(st.message)}</span>`;
    }
    if (progBar) {
      if (st.status === "loading" && st.progress > 0 && st.progress < 100) {
        progBar.style.display = "block";
        const fill = progBar.querySelector(".plag-ai-dl-fill");
        if (fill) fill.style.width = `${st.progress}%`;
      } else {
        progBar.style.display = "none";
      }
    }
  }

  function preloadBuiltInPlagAI() {
    const w = _ensureWorker();
    w.postMessage({ type: "PRELOAD_AI", modelId: PLAG_STATE.aiStatus.modelId });
  }

  function setPlagNeuralModel(modelId) {
    PLAG_STATE.aiStatus.modelId = modelId || "Xenova/all-MiniLM-L6-v2";
    // Auto-calibrate AI advisory floor to match model embedding geometry (0.90 for BGE, 0.86 for MiniLM!)
    PLAG_STATE.exclusions.semanticThreshold = _defaultThresholdForModel(PLAG_STATE.aiStatus.modelId);
    const s1 = document.getElementById("plag-model-select-top");
    const s2 = document.getElementById("plag-model-select-tab");
    if (s1) s1.value = PLAG_STATE.aiStatus.modelId;
    if (s2) s2.value = PLAG_STATE.aiStatus.modelId;
    _updateAiPill({
      status: "idle",
      message: `Built-In Neural AI: ${PLAG_STATE.aiStatus.modelId.split("/").pop()} (calibrated ≥ ${PLAG_STATE.exclusions.semanticThreshold.toFixed(2)})`
    });
    if (PLAG_STATE.activeInspectorTab === "settings") renderPlagInspectorPanel();
  }

  // ---------- 2. Multi-Stage Live Progress Bar & Abort ----------

  const STAGE_NAMES = [
    "1. Front/Back-Matter Parse",
    "2. Built-In AI",
    "3. Phrase Index",
    "4. Domain-Filtered APIs",
    "5. Contiguous Alignment",
    "6. Turnitin Index"
  ];

  function _setProgressUI(visible, activeStage = 1, pct = 0, label = "") {
    const bar = document.getElementById("plag-progress-card");
    const runBtn = document.getElementById("btn-run-plag-v2");
    const matBtn = document.getElementById("btn-run-plag-matrix");
    if (runBtn) runBtn.disabled = visible;
    if (matBtn) matBtn.disabled = visible;
    if (!bar) return;
    if (!visible) {
      bar.style.display = "none";
      return;
    }
    bar.style.display = "block";
    const fill = document.getElementById("plag-progress-fill");
    const lbl = document.getElementById("plag-progress-label");
    const pctEl = document.getElementById("plag-progress-pct");
    const stepsEl = document.getElementById("plag-progress-stages");
    if (fill) fill.style.width = `${Math.max(4, Math.min(100, pct))}%`;
    if (lbl) lbl.textContent = label || "Processing…";
    if (pctEl) pctEl.textContent = `${Math.round(pct)}%`;
    if (stepsEl) {
      stepsEl.innerHTML = STAGE_NAMES.map((name, idx) => {
        const sn = idx + 1;
        const cls = sn < activeStage ? "is-done" : (sn === activeStage ? "is-active" : "");
        return `<span class="plag-stage-chip ${cls}">${_esc(name)}</span>`;
      }).join("");
    }
  }

  function cancelPlagiarismAudit() {
    if (PLAG_STATE.abortCtrl) {
      try { PLAG_STATE.abortCtrl.abort(); } catch (_) {}
      PLAG_STATE.abortCtrl = null;
    }
    if (PLAG_STATE.worker) PLAG_STATE.worker.postMessage({ type: "ABORT", runId: PLAG_STATE.runSeq });
    PLAG_STATE.running = false;
    _setProgressUI(false);
    _toast("Cancelled active plagiarism scan.", "info");
  }

  // ---------- 3. Target Manuscript & Local Reference Corpus Ingestion ----------

  async function handlePlagTargetFileUpload(e) {
    const file = e?.target?.files?.[0];
    if (!file) return;
    try {
      _toast(`Parsing ${file.name}…`, "info");
      const doc = await PlagiarismDocParser.extractDocumentFromFile(file);
      PLAG_STATE.targetDoc = doc;
      const ta = document.getElementById("plag-text-input");
      if (ta) ta.value = doc.text;
      global.currentPlagFile = { name: doc.name, text: doc.text };
      _updateTargetFileBadge();
      _toast(`✅ Loaded ${doc.name} (${doc.text.split(/\s+/).filter(Boolean).length.toLocaleString()} words).`, "success");
    } catch (err) {
      _toast(`Could not parse ${file.name}: ${err.message}`, "error");
    } finally {
      if (e?.target) e.target.value = "";
    }
  }

  async function handlePlagCorpusFilesUpload(e) {
    const files = Array.from(e?.target?.files || []);
    if (!files.length) return;
    let added = 0;
    for (const f of files) {
      try {
        const doc = await PlagiarismDocParser.extractDocumentFromFile(f);
        if (!doc.text || doc.text.length < 30) continue;
        PLAG_STATE.localCorpus.push({
          id: `LOC_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          name: doc.name,
          format: doc.format,
          sizeBytes: doc.sizeBytes,
          text: doc.text
        });
        added++;
      } catch (err) {
        console.warn("Skipped corpus file:", f.name, err);
      }
    }
    renderLocalCorpusChips();
    _toast(`📚 Added ${added} reference file${added === 1 ? "" : "s"} to Local Corpus (${PLAG_STATE.localCorpus.length} total).`, "success");
    if (e?.target) e.target.value = "";
  }

  function removeLocalCorpusDoc(docId) {
    PLAG_STATE.localCorpus = PLAG_STATE.localCorpus.filter(d => d.id !== docId);
    renderLocalCorpusChips();
  }

  function clearLocalCorpusDocs() {
    PLAG_STATE.localCorpus = [];
    PLAG_STATE.matrix = null;
    renderLocalCorpusChips();
    if (PLAG_STATE.activeInspectorTab === "matrix") renderPlagInspectorPanel();
  }

  function renderLocalCorpusChips() {
    const host = document.getElementById("plag-local-corpus-list") || document.getElementById("plag-local-corpus-chips");
    const cnt = document.getElementById("plag-local-corpus-count") || document.getElementById("plag-local-count");
    const matBtn = document.getElementById("btn-run-plag-matrix");
    if (cnt) cnt.textContent = String(PLAG_STATE.localCorpus.length);
    const totalBatchDocs = PLAG_STATE.localCorpus.length + ((document.getElementById("plag-text-input")?.value || "").trim().length > 40 ? 1 : 0);
    if (matBtn) matBtn.style.display = (PLAG_STATE.localCorpus.length >= 2 || totalBatchDocs >= 3) ? "inline-flex" : "none";
    if (!host) return;
    if (!PLAG_STATE.localCorpus.length) {
      host.innerHTML = `<div style="font-size:11.8px; color:var(--text-muted);">Upload 1–50+ reference files (.pdf, .docx, .tex, .md, .txt) to cross-check drafts or build an N×N Cross-Plagiarism Matrix.</div>`;
      return;
    }
    host.innerHTML = PLAG_STATE.localCorpus.map(d => {
      const wc = d.text.split(/\s+/).filter(Boolean).length;
      return `
        <span class="plag-corpus-chip" title="${_esc(d.name)} (${wc} words)">
          <span>📄 ${_esc(d.name.length > 26 ? d.name.slice(0, 24) + "…" : d.name)}</span>
          <small>${wc}w</small>
          <button type="button" onclick="removeLocalCorpusDoc('${_esc(d.id)}')" title="Remove">✕</button>
        </span>
      `;
    }).join("");
  }

  function _updateTargetFileBadge() {
    const titleEl = document.getElementById("plag-drop-title");
    const subEl = document.getElementById("plag-drop-sub");
    const ta = document.getElementById("plag-text-input");
    const words = (ta?.value || "").trim().split(/\s+/).filter(Boolean).length;
    if (PLAG_STATE.targetDoc) {
      if (titleEl) titleEl.textContent = `Loaded: ${PLAG_STATE.targetDoc.name}`;
      if (subEl) subEl.textContent = `${PLAG_STATE.targetDoc.format.toUpperCase()} · ${(PLAG_STATE.targetDoc.sizeBytes / 1024).toFixed(1)} KB · ${words.toLocaleString()} total words`;
    } else if (words > 0) {
      if (titleEl) titleEl.textContent = "Custom Pasted Manuscript Draft";
      if (subEl) subEl.textContent = `${words.toLocaleString()} words ready for audit`;
    } else {
      if (titleEl) titleEl.textContent = "Drop target manuscript (.docx, .pdf, .tex, .md, .txt)";
      if (subEl) subEl.textContent = "Auto-excludes authors, affiliations, emails, back-matter & references";
    }
    renderLocalCorpusChips();
  }

  function loadScientificPlagDemo() {
    const sampleManuscript = `Electrically tunable Stoner magnetism and valley Hall transport in Janus MoSSe

Vu Tien Lam1, Seong Chu Lim1,3,4*
1Department of Energy Science, Sungkyunkwan University, Suwon 16419, Republic of Korea
3Department of Smart Fabrication Technology, Sungkyunkwan University, Suwon 16419, Republic of Korea
4Post-Silicon Core Facility Center, Sungkyunkwan University, Suwon 16419, Republic of Korea
* Correspondence should be mailed to seonglim@skku.edu

Abstract
Electrical control of magnetism and valley states in two-dimensional semiconductors has been sought for low-power spintronic and valleytronic devices. Because a non-magnetic Janus MoSSe monolayer possesses an inherent out-of-plane electric dipole, applying a vertical electric field modulates its spin-orbit splitting and electronic dispersion. This study explores how intrinsic interstitial defects can be used to modulate the electronic and optical properties of the Bi0.5Na0.5TiO3 (110) surface, a promising lead-free piezoelectric material. Here, using first-principles calculations, we show that a vertically applied electric field of Ez ≈ ±1.0 V/Å triggers a giant Stark shift that pulls a nearly free-electron (NFE) state below the Fermi level, inducing an insulator-to-metal transition and itinerant Stoner ferromagnetism.

1. Introduction
Two-dimensional transition metal dichalcogenides lacking spatial inversion symmetry exhibit contrasting Berry curvature peaks at inequivalent Brillouin zone corners, enabling optical and electrical valley control. Recent theoretical work has established that inserting light-element interstitial atoms into perovskite oxide surfaces strongly narrows the optical band gap while generating localized mid-gap electronic defect states. As previously noted in the literature, "the interplay between structural asymmetry and spin-orbit coupling unlocks robust valley-contrasting transport phenomena in atomically thin crystals."

2. Computational Details
First-principles calculations were performed within density functional theory using the generalized gradient approximation with the Perdew-Burke-Ernzerhof (GGA-PBE) functional implemented in CASTEP and VASP. A plane-wave kinetic energy cutoff was set to 550 eV and Brillouin zone sampling used a 12x12x1 Monkhorst-Pack k-point grid with a vacuum layer of 20 Å along the z-axis.

3. Results and Discussion
Our calculations reveal that under an out-of-plane electric field exceeding 0.92 V/Å, the elevated density of states at the Fermi level satisfies the Stoner criterion and spontaneously polarizes the conduction electrons in monolayer Janus MoSSe. Simultaneously, the broken horizontal mirror symmetry couples the perpendicular dipole to relativistic spin-orbit interactions near the K and K' valleys, yielding a gate-switchable anomalous valley Hall conductivity.

4. Conclusion
In summary, applying a perpendicular electric field drives a clean transition from a non-magnetic semiconductor into a spin-polarized valley-Hall metal in Janus MoSSe. Under an out-of-plane electric field exceeding 0.92 V/Å, the elevated density of states at the Fermi level satisfies the Stoner criterion and spontaneously polarizes the conduction electrons in monolayer Janus MoSSe.

Acknowledgements
This work was supported by the National Research Foundation of Korea (NRF) grant funded by the Korea government (MSIT).

References
[1] T. L. Vu et al., Dalat University Journal of Science 16, 1620 (2026). doi:10.37569/DalatUniversity.16.4S.1620(2026)
[2] A. Y. Lu et al., Janus monolayers of transition metal dichalcogenides, Nature Nanotechnology 12, 744–749 (2017).`;

    const ref1 = {
      id: "DEMO_REF_1",
      name: "Vu_2026_BNT110_Interstitials.pdf",
      format: "pdf",
      sizeBytes: 18400,
      text: "First-principles calculation of the impact of interstitial point defects on the Bi0.5Na0.5TiO3 (110) surface. This study explores how intrinsic interstitial defects can be used to modulate the electronic and optical properties of the Bi0.5Na0.5TiO3 (110) surface, a promising lead-free piezoelectric material. Our DFT+U results show that interstitial impurities alter the surface work function and create localized defect bands."
    };
    const ref2 = {
      id: "DEMO_REF_2",
      name: "Kim_2024_Perovskite_Defect_Review.pdf",
      format: "pdf",
      sizeBytes: 12100,
      text: "Review of point defects in lead-free perovskite oxide surfaces. Recent theoretical studies have demonstrated that introducing interstitial atoms into perovskite oxide surfaces narrows the optical band gap and creates localized mid-gap electronic defect states. First-principles calculations were performed within density functional theory using the generalized gradient approximation with the Perdew-Burke-Ernzerhof (GGA-PBE) functional."
    };

    const ta = document.getElementById("plag-text-input");
    if (ta) ta.value = sampleManuscript;
    PLAG_STATE.targetDoc = { name: "Demo_Janus_MoSSe_Manuscript.docx", format: "docx", sizeBytes: sampleManuscript.length, text: sampleManuscript };
    global.currentPlagFile = { name: PLAG_STATE.targetDoc.name, text: sampleManuscript };
    PLAG_STATE.localCorpus = [ref1, ref2];
    _updateTargetFileBadge();
    _toast("📑 Loaded Janus MoSSe Demo Manuscript (with SKKU front-matter, Acknowledgements, References + Verbatim & Strict Mosaic samples).", "success");
  }

  // ---------- 4. Execute Turnitin-Standard Audit Pipeline ----------

  async function runPlagiarismAuditV2() {
    if (PLAG_STATE.running) return;
    const rawText = (document.getElementById("plag-text-input")?.value || "").trim();
    if (!rawText || rawText.length < 40) {
      _toast("Please upload a manuscript (.docx, .pdf, .tex, .md, .txt) or paste at least 1 paragraph first.", "warn");
      return;
    }

    const runId = ++PLAG_STATE.runSeq;
    PLAG_STATE.running = true;
    PLAG_STATE.abortCtrl = typeof AbortController !== "undefined" ? new AbortController() : null;
    PLAG_STATE.exclusions.excludedSourceIds = [];
    PLAG_STATE.activeMatchFilter = "all";

    PLAG_STATE.scanDepth = document.getElementById("plag-scan-depth")?.value || "standard";
    PLAG_STATE.channels.scholarly = document.getElementById("plag-chk-scholarly")?.checked !== false;
    PLAG_STATE.channels.localCorpus = document.getElementById("plag-chk-local")?.checked !== false;
    PLAG_STATE.channels.personalLibrary = document.getElementById("plag-chk-library")?.checked !== false;
    PLAG_STATE.channels.selfAudit = document.getElementById("plag-chk-self")?.checked !== false;
    PLAG_STATE.channels.neuralAI = document.getElementById("plag-chk-neural")?.checked !== false;

    try {
      // Stage 1: Parse manuscript with iThenticate Front-Matter & Back-Matter Auto-Exclusion
      _setProgressUI(true, 1, 10, "Parsing body sections and auto-excluding front-matter (authors, affiliations, emails) & back-matter…");
      const docName = PLAG_STATE.targetDoc?.name || "Pasted Manuscript";
      const manuscript = PlagiarismDocParser.parseManuscriptStructure(rawText, docName);
      if (!manuscript.embeddedDoi && PLAG_STATE.targetDoc?.embeddedDoi) {
        manuscript.embeddedDoi = PLAG_STATE.targetDoc.embeddedDoi;
      }
      if (!manuscript.embeddedArxivId && PLAG_STATE.targetDoc?.embeddedArxivId) {
        manuscript.embeddedArxivId = PLAG_STATE.targetDoc.embeddedArxivId;
      }
      PLAG_STATE.manuscript = manuscript;
      global.currentPlagFile = { name: docName, text: manuscript.fullText };

      if (manuscript.totalWords < 10) {
        throw new Error("Could not extract enough auditable words from the manuscript.");
      }

      const corpusDocs = [];
      let sweepMeta = { depth: PLAG_STATE.scanDepth, queriesRun: 0, totalQueries: 0, candidatesFound: 0, discardedOffDomain: 0, fullTextFetched: 0, providerStats: {} };

      if (PLAG_STATE.channels.localCorpus && PLAG_STATE.localCorpus.length) {
        PLAG_STATE.localCorpus.forEach((doc, idx) => {
          corpusDocs.push({
            id: doc.id,
            title: doc.name,
            authors: `Local File (${doc.format.toUpperCase()})`,
            year: "",
            venue: "Uploaded Reference Corpus",
            doi: "",
            url: "",
            channel: "Local Corpus",
            localDocIndex: idx,
            text: doc.text
          });
        });
      }

      if (PLAG_STATE.channels.personalLibrary && global.PlagiarismCorpusScanner) {
        const libDocs = PlagiarismCorpusScanner.loadPersonalLibraryCorpus(manuscript);
        libDocs.forEach(d => corpusDocs.push(d));
      }

      // Warm up Built-In ONNX AI in parallel ONLY if AI Paraphrase Advisory channel is enabled
      if (PLAG_STATE.channels.neuralAI && PLAG_STATE.aiStatus.status !== "ready") {
        _ensureWorker().postMessage({ type: "PRELOAD_AI", modelId: PLAG_STATE.aiStatus.modelId });
      }

      if (PLAG_STATE.channels.scholarly && global.PlagiarismCorpusScanner) {
        _setProgressUI(true, 4, 28, `Sweeping domain-routed scholarly APIs (${PLAG_STATE.scanDepth} mode)…`);
        const sweepRes = await PlagiarismCorpusScanner.sweepScholarlyLiterature(manuscript, {
          depth: PLAG_STATE.scanDepth,
          signal: PLAG_STATE.abortCtrl ? PLAG_STATE.abortCtrl.signal : null,
          onProgress: (p) => {
            const pct = 28 + Math.round((p.completed / Math.max(1, p.total)) * 24);
            _setProgressUI(true, 4, pct, `Sweeping APIs (${p.completed}/${p.total} chunks · ${p.candidatesFound} domain-relevant · ${p.discardedOffDomain || 0} off-topic rejected)`);
          }
        });
        sweepRes.docs.forEach(d => corpusDocs.push(d));
        sweepMeta = sweepRes.meta;
      }

      const worker = _ensureWorker();
      worker.postMessage({
        type: "RUN_AUDIT",
        runId,
        manuscript,
        corpusDocs,
        exclusions: { ...PLAG_STATE.exclusions },
        modelId: PLAG_STATE.aiStatus.modelId,
        enableNeuralAI: PLAG_STATE.channels.neuralAI,
        enableSelfAudit: PLAG_STATE.channels.selfAudit,
        scanMeta: {
          ...sweepMeta,
          localDocsScanned: PLAG_STATE.channels.localCorpus ? PLAG_STATE.localCorpus.length : 0,
          totalCandidatesScanned: corpusDocs.length,
          aiModelId: PLAG_STATE.aiStatus.modelId,
          auditedAt: new Date().toISOString()
        }
      });
    } catch (err) {
      PLAG_STATE.running = false;
      _setProgressUI(false);
      if (err && err.name === "AbortError") return;
      console.error("[PlagiarismAuditV2]", err);
      _toast(`Audit failed: ${err.message}`, "error");
    }
  }

  // ---------- 5. All-vs-All (N x N) Batch Cross-Plagiarism Matrix ----------

  function runPlagiarismBatchMatrix() {
    if (PLAG_STATE.running) return;
    const docs = [];
    const targetTxt = (document.getElementById("plag-text-input")?.value || "").trim();
    if (targetTxt.length >= 40) {
      docs.push({ name: PLAG_STATE.targetDoc?.name || "Target Manuscript", text: targetTxt });
    }
    PLAG_STATE.localCorpus.forEach(d => docs.push({ name: d.name, text: d.text }));
    if (docs.length < 2) {
      _toast("Upload at least 2 documents in Local Reference Corpus to generate an N×N matrix.", "warn");
      return;
    }
    const runId = ++PLAG_STATE.runSeq;
    PLAG_STATE.running = true;
    PLAG_STATE.selectedMatrixPair = null;
    _setProgressUI(true, 5, 45, `Computing ${docs.length}×${docs.length} Turnitin Contiguous-Phrase Matrix…`);
    _ensureWorker().postMessage({ type: "RUN_MATRIX", runId, docs });
  }

  // ---------- 6. Instant Live Exclusion Recalculation (< 15ms, Zero Re-Scan!) ----------

  function updatePlagExclusion(key, val) {
    PLAG_STATE.exclusions[key] = val;
    if (key === "semanticThreshold") {
      const lbl = document.getElementById("plag-sem-thr-val");
      if (lbl) lbl.textContent = Number(val).toFixed(2);
    }
    if (PLAG_STATE.worker && PLAG_STATE.report) {
      PLAG_STATE.worker.postMessage({ type: "RECOMPUTE", exclusions: { ...PLAG_STATE.exclusions } });
    }
  }

  function togglePlagSemanticAdvisoryOverlay() {
    updatePlagExclusion("showSemanticAdvisory", !PLAG_STATE.exclusions.showSemanticAdvisory);
  }

  function togglePlagExcludeSource(sourceId) {
    const arr = PLAG_STATE.exclusions.excludedSourceIds || [];
    const idx = arr.indexOf(sourceId);
    if (idx >= 0) arr.splice(idx, 1);
    else arr.push(sourceId);
    PLAG_STATE.exclusions.excludedSourceIds = arr;
    if (PLAG_STATE.worker && PLAG_STATE.report) {
      PLAG_STATE.worker.postMessage({ type: "RECOMPUTE", exclusions: { ...PLAG_STATE.exclusions } });
    }
  }

  function switchPlagInspectorTab(tabKey) {
    PLAG_STATE.activeInspectorTab = (tabKey === "exclusions" ? "settings" : tabKey) || "sources";
    renderPlagInspectorPanel();
  }

  function setPlagMatchFilter(cls) {
    PLAG_STATE.activeMatchFilter = cls || "all";
    renderPlagExecutiveSummary();
    renderPlagManuscriptViewer();
  }

  // ---------- 7. Render Executive Scorecard, Span-Level Viewer & 4-Tab Inspector ----------

  function renderPlagAuditWorkspace() {
    const emptyEl = document.getElementById("plag-results-empty");
    const wsEl = document.getElementById("plag-audit-workspace");
    if (!PLAG_STATE.report && !PLAG_STATE.matrix) {
      if (emptyEl) emptyEl.style.display = "block";
      if (wsEl) wsEl.style.display = "none";
      return;
    }
    if (emptyEl) emptyEl.style.display = "none";
    if (wsEl) wsEl.style.display = "block";

    renderPlagExecutiveSummary();
    renderPlagManuscriptViewer();
    renderPlagInspectorPanel();
  }

  function renderPlagExecutiveSummary() {
    const host = document.getElementById("plag-exec-summary");
    if (!host) return;
    const r = PLAG_STATE.report;
    if (!r) {
      host.innerHTML = `<div style="font-size:13px; color:var(--text-secondary);">Batch Matrix mode active (${PLAG_STATE.matrix?.docNames?.length || 0} documents compared).</div>`;
      return;
    }

    const sim = Number(r.overallSimilarityPct || 0);
    const gaugeColor = sim < 15 ? "#15803d" : (sim <= 25 ? "#d97706" : "#dc2626");
    const riskLabel = sim < 15 ? "Low Overlap · Turnitin-Safe" : (sim <= 25 ? "Moderate Overlap · Review Flagged Phrases" : "High Overlap · Revision Required");
    const circ = 2 * Math.PI * 34;
    const dashOffset = circ * (1 - Math.min(100, sim) / 100);
    const bd = r.breakdown || {};
    const meta = r.scanMeta || {};
    const advList = r.semanticAdvisories || [];
    const showAdv = Boolean(r.exclusions?.showSemanticAdvisory);

    const provBadges = Object.entries(meta.providerStats || {}).map(([k, st]) => {
      if (k === "unpaywall") return "";
      if (st.skipped) return `<span class="plag-prov-mini is-muted" title="Skipped automatically for non-biomedical manuscript">Europe PMC: skipped</span>`;
      const label = k === "openalex" ? "OpenAlex" : (k === "crossref" ? "Crossref" : (k === "arxiv" ? "arXiv" : (st.mode === "targeted_oa" ? "Europe PMC (OA)" : "Europe PMC")));
      const cls = st.ok > 0 ? "is-ok" : (st.throttled ? "is-warn" : "is-muted");
      return `<span class="plag-prov-mini ${cls}">${label}: ${st.ok > 0 ? `${st.ok} ok` : (st.throttled ? "429" : "0")}</span>`;
    }).join("");

    const fullTextBadge = meta.fullTextFetched
      ? `<span class="plag-prov-mini is-ok" title="Full-body XML / HTML / PDF fetched via Open-Access repositories">Full-Text OA: ${meta.fullTextFetched}</span>`
      : "";

    const exactMatches = meta.exactPublishedMatches || [];
    const paywallMatch = exactMatches.find(m => m.paywallAbstractOnly);
    const fullTextExactMatch = exactMatches.find(m => m.fullTextFetched);
    let publishedBannerHtml = "";
    if (paywallMatch) {
      const doiLink = paywallMatch.doi ? ` (<a href="https://doi.org/${_esc(paywallMatch.doi)}" target="_blank" rel="noopener noreferrer" style="color:#92400e; text-decoration:underline;">DOI: ${_esc(paywallMatch.doi)} ↗</a>)` : "";
      publishedBannerHtml = `
        <div style="margin-top:10px; padding:10px 12px; border-radius:9px; background:#fffbeb; border:1px solid #fcd34d; font-size:12.2px; color:#78350f; line-height:1.45;">
          <strong>🔒 Exact Published Paper Detected (Paywalled — Abstract-Only Public Coverage):</strong>
          "<em>${_esc(paywallMatch.title)}</em>"${doiLink} was matched in scholarly registries, but its full body text is behind a publisher paywall (no public PMC XML or arXiv OA full-text copy exists). Only its public abstract (~150–250 words) can be audited on the open web, which yields a smaller % on a multi-thousand-word manuscript. For 100% full-body verification against a paywalled paper, upload the published PDF into <strong>Local Reference Corpus</strong> above.
        </div>
      `;
    } else if (fullTextExactMatch) {
      publishedBannerHtml = `
        <div style="margin-top:10px; padding:8px 12px; border-radius:9px; background:#f0fdf4; border:1px solid #86efac; font-size:12px; color:#166534; line-height:1.4;">
          <strong>📄 Exact Published Full-Text Audited (${_esc(fullTextExactMatch.fullTextSource)}):</strong>
          Full body text of "<em>${_esc(fullTextExactMatch.title)}</em>" was retrieved and compared across all sections.
        </div>
      `;
    }

    host.innerHTML = `
      <div class="plag-exec-grid">
        <div class="plag-gauge-box">
          <svg width="84" height="84" viewBox="0 0 84 84">
            <circle cx="42" cy="42" r="34" fill="none" stroke="#ede5d8" stroke-width="8"/>
            <circle cx="42" cy="42" r="34" fill="none" stroke="${gaugeColor}" stroke-width="8" stroke-linecap="round"
              stroke-dasharray="${circ.toFixed(1)}" stroke-dashoffset="${dashOffset.toFixed(1)}" transform="rotate(-90 42 42)"/>
            <text x="42" y="46" text-anchor="middle" font-size="16" font-weight="900" fill="${gaugeColor}">${sim.toFixed(1)}%</text>
          </svg>
          <div>
            <div style="font-size:11.5px; font-weight:700; color:var(--text-muted);">Turnitin Similarity Index</div>
            <div style="font-size:13.5px; font-weight:800; color:${gaugeColor}; margin-top:2px;">${riskLabel}</div>
            <div style="font-size:11px; color:var(--text-muted); margin-top:2px;">Verified contiguous lexical spans only</div>
          </div>
        </div>

        <div class="plag-exec-kpis">
          <div class="plag-kpi-tile">
            <span>Body Words Audited</span>
            <strong>${r.auditableWords.toLocaleString()}</strong>
            <small>${r.excludedWords.toLocaleString()} metadata/excl. words</small>
          </div>
          <div class="plag-kpi-tile">
            <span>Matched Sources</span>
            <strong>${r.uniqueSourcesCount}</strong>
            <small>${meta.totalCandidatesScanned || 0} domain-verified docs${meta.discardedOffDomain ? ` (${meta.discardedOffDomain} off-topic filtered)` : ""}</small>
          </div>
          <div class="plag-kpi-tile">
            <span>Highest Source</span>
            <strong style="color:${r.highestSingleSourcePct > 8 ? "#b91c1c" : "var(--text-main)"};">${r.highestSingleSourcePct.toFixed(1)}%</strong>
            <small>Single primary paper/file</small>
          </div>
          <div class="plag-kpi-tile">
            <span>AI Paraphrase Advisory</span>
            <strong style="font-size:15px; color:#6d28d9;">${advList.length} ${advList.length === 1 ? "passage" : "passages"}</strong>
            <small>Separate from % · ${_esc((meta.aiBackend || "WASM").toUpperCase())}</small>
          </div>
        </div>
      </div>

      <div class="plag-dist-bar-wrap">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:6px;">
          <div class="plag-dist-legend">
            <button type="button" class="plag-lg-btn ${PLAG_STATE.activeMatchFilter === "all" ? "active" : ""}" onclick="setPlagMatchFilter('all')">All Lexical (${sim.toFixed(1)}%)</button>
            <button type="button" class="plag-lg-btn is-verb ${PLAG_STATE.activeMatchFilter === "verbatim" ? "active" : ""}" onclick="setPlagMatchFilter('verbatim')"><i></i> Verbatim ${bd.verbatimPct || 0}%</button>
            <button type="button" class="plag-lg-btn is-mos ${PLAG_STATE.activeMatchFilter === "mosaic" ? "active" : ""}" onclick="setPlagMatchFilter('mosaic')"><i></i> Strict Mosaic ${bd.mosaicPct || 0}%</button>
            <button type="button" class="plag-lg-btn is-self ${PLAG_STATE.activeMatchFilter === "self" ? "active" : ""}" onclick="setPlagMatchFilter('self')"><i></i> Self-Overlap ${bd.selfPct || 0}%</button>
            <button type="button" class="plag-lg-btn is-sem ${showAdv ? "active" : ""}" onclick="togglePlagSemanticAdvisoryOverlay()"
              title="Opt-in secondary AI Paraphrase Advisory (calibrated ≥ ${Number(r.exclusions?.semanticThreshold || 0.86).toFixed(2)} + z-score; NEVER inflates Turnitin %)">
              <i></i> AI Advisory (${advList.length}): ${showAdv ? "ON" : "OFF"}
            </button>
          </div>
          <div style="display:flex; gap:5px; align-items:center; flex-wrap:wrap;">
            ${provBadges}
            ${fullTextBadge}
            ${meta.discardedOffDomain ? `<span class="plag-prov-mini is-ok">Off-domain filtered: ${meta.discardedOffDomain}</span>` : ""}
          </div>
        </div>
        <div class="plag-dist-track">
          <div class="plag-dist-seg is-verb" style="width:${Math.min(100, bd.verbatimPct || 0)}%;" title="Verbatim Contiguous Phrases: ${bd.verbatimPct || 0}%"></div>
          <div class="plag-dist-seg is-mos" style="width:${Math.min(100, bd.mosaicPct || 0)}%;" title="Strict Local Mosaic: ${bd.mosaicPct || 0}%"></div>
          <div class="plag-dist-seg is-self" style="width:${Math.min(100, bd.selfPct || 0)}%;" title="Internal Self-Overlap: ${bd.selfPct || 0}%"></div>
        </div>
        ${_renderPlagHiddenMatchesHint(r)}
        ${_renderPlagTelemetryFunnel(r, sim === 0)}
        ${publishedBannerHtml}
      </div>
    `;
  }

  function _renderPlagHiddenMatchesHint(r) {
    const tf = r?.telemetryFunnel || {};
    const hiddenTotal = (tf.filteredByExclusions || 0) + (tf.filteredBySmallSource || 0);
    if (!((tf.rawLexicalHits || 0) > 0 && (tf.finalReportedSpans || 0) === 0)) return "";
    const reasons = [];
    if (tf.filteredBySmallSource > 0) reasons.push(`${tf.filteredBySmallSource} hidden by small-source rule (${tf.droppedSmallSourcesCount || 0} sources)`);
    if (tf.filteredByExclusions > 0) reasons.push(`${tf.filteredByExclusions} filtered by quote/formula/metadata exclusions`);
    if (tf.filteredByMinWords > 0) reasons.push(`${tf.filteredByMinWords} shorter than ${r.exclusions?.minMatchWords || 7} words`);
    const pctTxt = tf.hiddenPotentialPct > 0 ? ` (~${tf.hiddenPotentialPct.toFixed(1)}%)` : "";
    return `
      <div class="plag-hidden-hint-banner" id="plag-hidden-hint-banner">
        <div class="plag-hidden-hint-text">
          <strong>⚠️ ${tf.rawLexicalHits} raw lexical hit${tf.rawLexicalHits === 1 ? "" : "s"}${pctTxt} filtered out by active rules</strong>
          <span>${reasons.join(" · ") || "Check exclusion rules or reduce minimum phrase length."}</span>
        </div>
        <div class="plag-hidden-hint-actions">
          ${hiddenTotal > 0 ? `<button type="button" class="btn btn-primary btn-sm" onclick="revealHiddenPlagMatches()">Show Hidden Matches</button>` : ""}
          <button type="button" class="btn btn-outline btn-sm" onclick="switchPlagInspectorTab('settings')">Inspect Exclusions</button>
        </div>
      </div>
    `;
  }

  function _renderPlagTelemetryFunnel(r, defaultOpen = false) {
    const tf = r?.telemetryFunnel || {};
    const eb = r?.exclusionBreakdown || {};
    const minW = r?.exclusions?.minMatchWords || 7;
    const totalFiltered = (tf.filteredByMinWords || 0) + (tf.filteredByExclusions || 0) + (tf.filteredBySmallSource || 0);
    return `
      <details class="plag-funnel-details" id="plag-telemetry-funnel" ${defaultOpen ? "open" : ""}>
        <summary class="plag-funnel-summary">
          <span class="plag-funnel-title">📊 Scan Telemetry &amp; Match Funnel</span>
          <span class="plag-funnel-pills">
            <span>Docs: <strong>${tf.candidatesFetched || 0}</strong> (${tf.candidatesWithSubstantiveText || 0} substantive · avg ${tf.avgWordsPerDoc || 0}w${tf.medianWordsPerDoc ? ` / med ${tf.medianWordsPerDoc}w` : ""})</span>
            <span>Full-Text OA: <strong>${tf.fullTextOaCount || 0}</strong></span>
            <span>Lexical Hits: <strong>${tf.rawLexicalHits || 0}</strong> → Reported: <strong>${tf.finalReportedSpans || 0}</strong></span>
          </span>
        </summary>
        <div class="plag-funnel-body">
          <div class="plag-funnel-grid">
            <div class="plag-funnel-step">
              <span>Candidates Fetched</span>
              <strong>${tf.candidatesFetched || 0}</strong>
              <small>${tf.candidatesWithSubstantiveText || 0} with ≥40w text</small>
            </div>
            <div class="plag-funnel-step">
              <span>Avg / Median Text</span>
              <strong>${tf.avgWordsPerDoc || 0}w / ${tf.medianWordsPerDoc || 0}w</strong>
              <small>Full-Text OA: ${tf.fullTextOaCount || 0}</small>
            </div>
            <div class="plag-funnel-step">
              <span>Raw Lexical Hits</span>
              <strong>${tf.rawLexicalHits || 0}</strong>
              <small>3-gram &amp; Mosaic anchors</small>
            </div>
            <div class="plag-funnel-step">
              <span>Filtered Out</span>
              <strong>${totalFiltered}</strong>
              <small>&lt;${minW}w: ${tf.filteredByMinWords || 0} · Excl: ${tf.filteredByExclusions || 0} · Small: ${tf.filteredBySmallSource || 0}</small>
            </div>
            <div class="plag-funnel-step is-final">
              <span>Final Reported</span>
              <strong>${tf.finalReportedSpans || 0}</strong>
              <small>${r.uniqueSourcesCount || 0} source${r.uniqueSourcesCount === 1 ? "" : "s"} · ${Number(r.overallSimilarityPct || 0).toFixed(1)}%</small>
            </div>
          </div>
          <div class="plag-funnel-excl-strip">
            <strong>Excluded Words Breakdown (${(r.excludedWords || 0).toLocaleString()}w):</strong>
            <span>Front-Matter: ${(eb.frontMatter || 0).toLocaleString()}w</span>
            <span>Back-Matter: ${(eb.backMatter || 0).toLocaleString()}w</span>
            <span>References: ${(eb.references || 0).toLocaleString()}w</span>
            <span>Quotes: ${(eb.quotes || 0).toLocaleString()}w</span>
            <span>Equations: ${(eb.formulas || 0).toLocaleString()}w</span>
            <span>Methods: ${(eb.boilerplate || 0).toLocaleString()}w</span>
          </div>
        </div>
      </details>
    `;
  }

  function revealHiddenPlagMatches() {
    if (PLAG_STATE.exclusions.smallSourceMode !== "none") {
      PLAG_STATE.exclusions.smallSourceMode = "none";
    } else if (PLAG_STATE.exclusions.excludeQuotes) {
      PLAG_STATE.exclusions.excludeQuotes = false;
    } else if (PLAG_STATE.exclusions.excludeMethodsBoilerplate) {
      PLAG_STATE.exclusions.excludeMethodsBoilerplate = false;
    }
    PLAG_STATE.activeInspectorTab = "settings";
    if (PLAG_STATE.worker && PLAG_STATE.report) {
      PLAG_STATE.worker.postMessage({ type: "RECOMPUTE", exclusions: { ...PLAG_STATE.exclusions } });
    }
  }

  function _renderSentenceWithSpans(sent, spans, advisory, filterCls, showAdvisory) {
    const txt = sent.text;
    const filteredSpans = (spans || []).filter(sp => filterCls === "all" || sp.matchClass === filterCls);

    if (filteredSpans.length > 0) {
      let html = "";
      let cursor = 0;
      for (const sp of filteredSpans) {
        const a = Math.max(cursor, sp.charStart || 0);
        const b = Math.min(txt.length, sp.charEnd || txt.length);
        if (a > cursor) html += `<span class="plag-sent-plain">${_esc(txt.slice(cursor, a))}</span>`;
        if (b > a) {
          const selCls = PLAG_STATE.selectedSpanId === sp.spanId ? "is-selected" : "";
          html += `<mark class="plag-hl is-${_esc(sp.matchClass)} ${selCls}" id="plag-span-${sp.spanId}" onclick="openPlagSpanDiff('${sp.spanId}')" title="Click for side-by-side phrase diff ([${sp.sourceRank}] ${_esc(sp.matchClass)} · ${sp.audMatchedCount}w · ${_esc(sp.sourceTitle)})"><sup class="plag-hl-num">[${sp.sourceRank}]</sup>${_esc(txt.slice(a, b))}</mark>`;
          cursor = b;
        }
      }
      if (cursor < txt.length) html += `<span class="plag-sent-plain">${_esc(txt.slice(cursor))}</span>`;
      return `<span id="plag-sent-${sent.id}">${html}</span>`;
    }

    if (showAdvisory && advisory && (filterCls === "all" || filterCls === "advisory")) {
      const selCls = PLAG_STATE.selectedSpanId === advisory.spanId ? "is-selected" : "";
      return `<span id="plag-sent-${sent.id}"><mark class="plag-hl is-semantic ${selCls}" id="plag-span-${advisory.spanId}" onclick="openPlagSpanDiff('${advisory.spanId}')" title="AI Paraphrase Advisory (not counted in Turnitin % · cosine ${advisory.semanticScore} · z=+${advisory.zScore}σ)"><sup class="plag-hl-num">[AI]</sup>${_esc(txt)}</mark></span>`;
    }

    return `<span class="plag-sent-plain" id="plag-sent-${sent.id}">${_esc(txt)}</span>`;
  }

  function renderPlagManuscriptViewer() {
    const host = document.getElementById("plag-manuscript-viewer");
    if (!host) return;
    const ms = PLAG_STATE.manuscript;
    const r = PLAG_STATE.report;
    if (!ms || !r) {
      host.innerHTML = `<div style="padding:20px; text-align:center; color:var(--text-muted); font-size:13px;">Run a manuscript audit to inspect span-highlighted source attributions.</div>`;
      return;
    }

    const filterCls = PLAG_STATE.activeMatchFilter;
    const ex = r.exclusions || {};
    const showAdv = Boolean(ex.showSemanticAdvisory);

    host.innerHTML = ms.paragraphs.map(p => {
      if (p.isHeading) {
        return `<div class="plag-ms-heading"><span class="plag-sec-tag">${_esc(p.sectionLabel)}</span> ${_esc(p.text)}</div>`;
      }
      const isExcludedFront = ex.excludeFrontMatter && p.isFrontMatter;
      const isExcludedBack = ex.excludeBackMatter && p.isBackMatter;
      const isExcludedRef = ex.excludeReferences && p.isReference;
      const isExcludedMeta = isExcludedFront || isExcludedBack || isExcludedRef;

      const sentsHtml = (p.sentenceIndices || []).map(si => {
        const s = ms.sentences[si];
        if (!s) return "";
        if (isExcludedMeta) {
          return `<span class="plag-sent-plain" id="plag-sent-${si}">${_esc(s.text)}</span>`;
        }
        return _renderSentenceWithSpans(s, r.spansBySentence?.[si], r.advisoryBySentence?.[si], filterCls, showAdv);
      }).join(" ");

      const metaTag = isExcludedFront
        ? `<span class="plag-auto-excl-tag">Auto-excluded · Front-Matter</span> `
        : (isExcludedBack ? `<span class="plag-auto-excl-tag">Auto-excluded · Back-Matter</span> ` : "");

      return `<p class="plag-ms-para ${isExcludedMeta ? "is-ref-muted" : ""}">${metaTag}${sentsHtml || _esc(p.text)}</p>`;
    }).join("");
  }

  function renderPlagInspectorPanel() {
    const body = document.getElementById("plag-inspector-body");
    if (!body) return;
    const tab = PLAG_STATE.activeInspectorTab;
    document.querySelectorAll(".plag-insp-tab").forEach(b => {
      b.classList.toggle("active", b.dataset.ptab === tab);
    });

    if (tab === "sources") {
      const r = PLAG_STATE.report;
      const sources = r?.rankedSources || [];
      const advList = r?.semanticAdvisories || [];
      const droppedSmall = r?.droppedSmallSourcesCount || 0;

      let html = "";
      if (!sources.length) {
        const tf = r?.telemetryFunnel || {};
        html += `<div class="plag-insp-empty">✅ <strong>Zero verified lexical matches</strong> above the active Turnitin threshold (${r?.exclusions?.minMatchWords || 7}-word contiguous chains).${droppedSmall ? `<div style="font-size:11.5px; margin-top:6px;">(${droppedSmall} source${droppedSmall === 1 ? "" : "s"} hidden by small-source rule — <button type="button" class="castep-link-btn" onclick="revealHiddenPlagMatches()">Show all sources</button>)</div>` : ((tf.rawLexicalHits || 0) > 0 ? `<div style="font-size:11.5px; margin-top:6px;">(${tf.rawLexicalHits} raw lexical hit${tf.rawLexicalHits === 1 ? "" : "s"} filtered — <button type="button" class="castep-link-btn" onclick="switchPlagInspectorTab('settings')">Inspect Exclusions</button>)</div>` : "")}</div>`;
      } else {
        html += sources.map(src => {
          const firstSent = src.sentenceIndices?.[0];
          const firstSpan = firstSent !== undefined ? r.spansBySentence?.[firstSent]?.find(sp => sp.sourceId === src.sourceId) : null;
          return `
            <div class="plag-src-item ${src.excluded ? "is-excluded" : ""}">
              <div class="plag-src-top">
                <div style="display:flex; align-items:flex-start; gap:8px; min-width:0; flex:1; cursor:pointer;" onclick="${firstSpan ? `jumpToPlagSpan('${firstSpan.spanId}')` : ""}">
                  <span class="plag-src-rank is-${_esc(src.topClass)}">${src.excluded ? "—" : `[${src.rank}]`}</span>
                  <div style="min-width:0; flex:1;">
                    <div class="plag-src-title">${_esc(src.title)}</div>
                    <div class="plag-src-meta">
                      <span class="plag-chan-badge">${_esc(src.channel)}</span>
                      ${src.fullTextFetched ? `<span class="plag-prov-mini is-ok" style="padding:1px 6px; font-size:10px;">📄 ${_esc(src.fullTextSource || "Full-Text")}</span>` : (src.paywallAbstractOnly ? `<span class="plag-prov-mini is-warn" style="padding:1px 6px; font-size:10px;">🔒 Abstract-Only</span>` : "")}
                      ${src.year ? `<span>${_esc(src.year)}</span>` : ""}
                      <span>${src.matchCount} phrase${src.matchCount === 1 ? "" : "s"} · ${src.matchedWords}w</span>
                    </div>
                  </div>
                </div>
                <div style="text-align:right; flex-shrink:0;">
                  <div class="plag-src-pct">${src.excluded ? "Excl." : `${src.similarityPct.toFixed(1)}%`}</div>
                  <button type="button" class="plag-excl-btn" onclick="togglePlagExcludeSource('${_esc(src.sourceId)}')">
                    ${src.excluded ? "👁 Include" : "🚫 Exclude"}
                  </button>
                </div>
              </div>
              <div class="plag-src-links">
                ${src.doi ? `<a href="https://doi.org/${_esc(src.doi)}" target="_blank" rel="noopener noreferrer">DOI ↗</a>` : (src.url ? `<a href="${_esc(src.url)}" target="_blank" rel="noopener noreferrer">Source ↗</a>` : "")}
                ${src.localDocIndex !== null ? `<button type="button" class="castep-link-btn" style="font-size:11px;" onclick="openLocalMatchInCompareTab(${src.localDocIndex})">↔️ Open in Compare 2 Files</button>` : ""}
              </div>
            </div>
          `;
        }).join("");
      }

      if (advList.length > 0) {
        html += `
          <div style="margin-top:8px; padding-top:10px; border-top:1px dashed var(--border-color);">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
              <strong style="font-size:12px; color:#6d28d9;">🧠 AI Paraphrase Advisory (${advList.length} · Excluded from %)</strong>
              <button type="button" class="plag-excl-btn" onclick="togglePlagSemanticAdvisoryOverlay()">${r.exclusions?.showSemanticAdvisory ? "Hide Overlay" : "Show Overlay"}</button>
            </div>
            ${advList.slice(0, 6).map(a => `
              <div class="plag-src-item" style="border-color:#ddd6fe; background:#faf5ff; cursor:pointer; margin-bottom:6px;" onclick="openPlagSpanDiff('${a.spanId}')">
                <div style="display:flex; justify-content:space-between; gap:6px;">
                  <strong style="font-size:12px; color:#581c87;">${_esc(a.sourceTitle)}</strong>
                  <span style="font-size:11px; font-weight:800; color:#6d28d9; flex-shrink:0;">cos ${a.semanticScore.toFixed(2)} (+${a.zScore}σ)</span>
                </div>
                <div style="font-size:11px; color:#64748b; margin-top:2px;">${a.sharedRareCount} shared rare domain terms · click to inspect</div>
              </div>
            `).join("")}
          </div>
        `;
      }

      body.innerHTML = html;
      return;
    }

    if (tab === "sections") {
      const secs = PLAG_STATE.report?.sectionBreakdown || [];
      if (!secs.length) {
        body.innerHTML = `<div class="plag-insp-empty">Run a manuscript audit to see per-section similarity distribution.</div>`;
        return;
      }
      body.innerHTML = `
        <div style="font-size:12px; color:var(--text-muted); margin-bottom:10px;">Shows concentration of verified lexical matched words across audited body sections.</div>
        <div style="display:flex; flex-direction:column; gap:10px;">
          ${secs.map(s => {
            const col = s.similarityPct < 15 ? "#16a34a" : (s.similarityPct <= 25 ? "#d97706" : "#dc2626");
            return `
              <div class="plag-sec-bar-item">
                <div style="display:flex; justify-content:space-between; font-size:12.5px; margin-bottom:4px;">
                  <strong style="color:var(--text-main);">${_esc(s.label)}</strong>
                  <span style="font-weight:800; color:${col};">${s.similarityPct.toFixed(1)}% <small style="font-weight:500; color:var(--text-muted);">(${s.matchedWords}/${s.auditableWords}w · ${s.flaggedSpans ?? 0} spans)</small></span>
                </div>
                <div style="height:9px; background:#f1ebe0; border-radius:999px; overflow:hidden;">
                  <div style="height:100%; width:${Math.min(100, s.similarityPct)}%; background:${col}; border-radius:999px;"></div>
                </div>
              </div>
            `;
          }).join("")}
        </div>
      `;
      return;
    }

    if (tab === "matrix") {
      const mat = PLAG_STATE.matrix;
      if (!mat || !mat.docNames || mat.docNames.length < 2) {
        body.innerHTML = `
          <div class="plag-insp-empty">
            <div style="font-size:24px; margin-bottom:6px;">🧮</div>
            <strong>All-vs-All (N×N) Cross-Plagiarism Matrix</strong>
            <p style="font-size:12px; color:var(--text-secondary); margin:6px 0 10px;">Upload 2 or more files in Local Reference Corpus, then click <strong>📊 Run N×N Batch Matrix</strong>.</p>
            <button type="button" class="btn btn-primary btn-sm" onclick="runPlagiarismBatchMatrix()">📊 Compute N×N Matrix Now</button>
          </div>
        `;
        return;
      }

      const short = (n, i) => `D${i + 1}: ${n.length > 14 ? n.slice(0, 12) + "…" : n}`;
      const cellBg = (pct, diag) => diag ? "#f1ebe0" : (pct >= 45 ? "#fecaca" : (pct >= 20 ? "#fed7aa" : (pct >= 8 ? "#fef3c7" : "#ecfdf5")));
      const hdr = `<tr><th style="min-width:90px;">Doc A \\ Doc B</th>${mat.docNames.map((n, i) => `<th title="${_esc(n)}">D${i + 1}</th>`).join("")}</tr>`;
      const rows = mat.docNames.map((nA, i) => `
        <tr>
          <td title="${_esc(nA)}" style="font-weight:700; font-size:11px; white-space:nowrap;">${_esc(short(nA, i))}</td>
          ${mat.docNames.map((_, j) => {
            const c = mat.cells[i][j] || { similarityPct: 0 };
            const diag = i === j;
            const sel = PLAG_STATE.selectedMatrixPair && PLAG_STATE.selectedMatrixPair.a === i && PLAG_STATE.selectedMatrixPair.b === j;
            return `<td class="plag-mat-cell ${diag ? "is-diag" : ""} ${sel ? "is-selected" : ""}" style="background:${cellBg(c.similarityPct, diag)};" ${diag ? "" : `onclick="selectPlagMatrixCell(${i}, ${j})"`}>${diag ? "—" : `${c.similarityPct}%`}</td>`;
          }).join("")}
        </tr>
      `).join("");

      let pairHtml = `<div style="font-size:12px; color:var(--text-muted); margin-top:10px;">Click any off-diagonal cell to inspect shared contiguous phrases.</div>`;
      if (PLAG_STATE.selectedMatrixPair) {
        const { a, b } = PLAG_STATE.selectedMatrixPair;
        const cell = mat.cells[a]?.[b];
        if (cell) {
          pairHtml = `
            <div class="plag-mat-detail">
              <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:8px;">
                <div>
                  <strong style="font-size:12.5px; color:var(--primary-deep);">D${a + 1} (${_esc(mat.docNames[a])}) ↔ D${b + 1} (${_esc(mat.docNames[b])})</strong>
                  <div style="font-size:11.5px; color:var(--text-secondary);">Pairwise Phrase Overlap: <strong>${cell.similarityPct}%</strong> · Verbatim: ${cell.verbatimPct}%</div>
                </div>
                <button type="button" class="btn btn-outline btn-sm" onclick="openMatrixPairInCompareTab(${a}, ${b})">↔️ Open in Compare 2 Files</button>
              </div>
              <div style="display:flex; flex-direction:column; gap:8px; max-height:260px; overflow-y:auto;">
                ${cell.sharedPassages.length ? cell.sharedPassages.map(sp => `
                  <div style="background:#fff; border:1px solid var(--border-color); border-radius:8px; padding:8px 10px; font-size:12px;">
                    <div style="display:flex; gap:6px; align-items:center; margin-bottom:4px;">
                      <span class="plag-cls-pill is-${_esc(sp.matchClass)}">${_esc(sp.matchClass)}</span>
                      <span>${sp.longestRun || 0}-word chain · ${sp.lexicalPct}% local align</span>
                    </div>
                    <div><strong>D${a + 1}:</strong> ${_esc(sp.textA)}</div>
                    <div style="margin-top:3px; color:#475569;"><strong>D${b + 1}:</strong> ${_esc(sp.textB)}</div>
                  </div>
                `).join("") : `<div style="font-size:12px; color:var(--text-muted);">No contiguous phrase chains (&ge; 7 words) shared between this pair.</div>`}
              </div>
            </div>
          `;
        }
      }

      body.innerHTML = `<div style="overflow-x:auto;"><table class="plag-mat-table"><thead>${hdr}</thead><tbody>${rows}</tbody></table></div>${pairHtml}`;
      return;
    }

    // Tab 4: iThenticate / Turnitin Live Exclusions & Calibrated AI Advisory Settings
    const ex = PLAG_STATE.exclusions;
    const minSem = _defaultThresholdForModel(PLAG_STATE.aiStatus.modelId) - 0.04;
    body.innerHTML = `
      <div class="plag-excl-panel">
        <div style="font-size:12px; color:var(--text-muted); margin-bottom:8px;">All Turnitin/iThenticate exclusion rules recalculate <strong>instantaneously without re-scanning</strong>.</div>
        <label class="plag-excl-chk"><input type="checkbox" ${ex.excludeFrontMatter ? "checked" : ""} onchange="updatePlagExclusion('excludeFrontMatter', this.checked)" /> Exclude Front-Matter (Authors, Affiliations, Emails, Title, Keywords)</label>
        <label class="plag-excl-chk"><input type="checkbox" ${ex.excludeBackMatter ? "checked" : ""} onchange="updatePlagExclusion('excludeBackMatter', this.checked)" /> Exclude Back-Matter (Acknowledgements, Funding, Contributions, Competing Interests)</label>
        <label class="plag-excl-chk"><input type="checkbox" ${ex.excludeReferences ? "checked" : ""} onchange="updatePlagExclusion('excludeReferences', this.checked)" /> Exclude Bibliography / References section</label>
        <label class="plag-excl-chk"><input type="checkbox" ${ex.excludeQuotes ? "checked" : ""} onchange="updatePlagExclusion('excludeQuotes', this.checked)" /> Exclude Direct Quoted Material ("..." / “...”)</label>
        <label class="plag-excl-chk"><input type="checkbox" ${ex.excludeFormulas ? "checked" : ""} onchange="updatePlagExclusion('excludeFormulas', this.checked)" /> Exclude Display Equations &amp; Math Expressions (keeps prose &amp; chemical names auditable)</label>
        <label class="plag-excl-chk"><input type="checkbox" ${ex.excludeMethodsBoilerplate ? "checked" : ""} onchange="updatePlagExclusion('excludeMethodsBoilerplate', this.checked)" /> Exclude Standard DFT / Methods Boilerplate Phrases</label>

        <div class="plag-excl-row">
          <label>Exclude contiguous phrase chains &lt;:</label>
          <select class="form-input" style="width:190px; font-size:12px; padding:4px 6px;" onchange="updatePlagExclusion('minMatchWords', Number(this.value))">
            ${[5, 7, 9, 11, 13, 15].map(n => `<option value="${n}" ${ex.minMatchWords === n ? "selected" : ""}>${n} words${n === 7 ? " (Default)" : ""}</option>`).join("")}
          </select>
        </div>

        <div class="plag-excl-row">
          <label>Exclude small sources:</label>
          <select class="form-input" style="width:190px; font-size:12px; padding:4px 6px;" onchange="updatePlagExclusion('smallSourceMode', this.value)">
            <option value="none" ${ex.smallSourceMode === "none" ? "selected" : ""}>Off (Show all ≥ ${ex.minMatchWords}w)</option>
            <option value="turnitin" ${ex.smallSourceMode === "turnitin" ? "selected" : ""}>&lt; 1% &amp; &lt; 15w (Strict)</option>
            <option value="1pct" ${ex.smallSourceMode === "1pct" ? "selected" : ""}>&lt; 1% of body words</option>
            <option value="2pct" ${ex.smallSourceMode === "2pct" ? "selected" : ""}>&lt; 2% of body words</option>
          </select>
        </div>

        ${PLAG_STATE.report?.telemetryFunnel ? (() => {
          const tf = PLAG_STATE.report.telemetryFunnel;
          const eb = PLAG_STATE.report.exclusionBreakdown || {};
          return `
            <div class="plag-insp-funnel-card">
              <div style="font-size:11.8px; font-weight:800; color:var(--primary-hover); margin-bottom:5px;">📊 Live Match Funnel &amp; Word Audit</div>
              <div style="font-size:11.4px; color:var(--text-secondary); line-height:1.5;">
                <div><strong>Corpus:</strong> ${tf.candidatesFetched || 0} fetched · <strong>${tf.candidatesWithSubstantiveText || 0}</strong> substantive (avg ${tf.avgWordsPerDoc || 0}w · med ${tf.medianWordsPerDoc || 0}w) · Full-Text OA: <strong>${tf.fullTextOaCount || 0}</strong></div>
                <div><strong>Lexical Funnel:</strong> ${tf.rawLexicalHits || 0} raw hits → −${tf.filteredByMinWords || 0} (&lt;${ex.minMatchWords}w) · −${tf.filteredByExclusions || 0} (excl.) · −${tf.filteredBySmallSource || 0} (small src) → <strong>${tf.finalReportedSpans || 0} reported</strong></div>
                <div><strong>Excluded Words:</strong> Front ${eb.frontMatter || 0}w · Back ${eb.backMatter || 0}w · Refs ${eb.references || 0}w · Quotes ${eb.quotes || 0}w · Eq ${eb.formulas || 0}w · Methods ${eb.boilerplate || 0}w</div>
              </div>
            </div>
          `;
        })() : ""}

        <div class="plag-excl-slider-box">
          <label class="plag-excl-chk" style="margin-bottom:7px; color:#581c87;">
            <input type="checkbox" ${ex.showSemanticAdvisory ? "checked" : ""} onchange="updatePlagExclusion('showSemanticAdvisory', this.checked)" />
            Show Optional AI Paraphrase Advisory Overlay (never added to Turnitin %)
          </label>
          <div style="display:flex; justify-content:space-between; font-size:11.8px; font-weight:700;">
            <span>AI Advisory Calibrated Floor (${_esc(PLAG_STATE.aiStatus.modelId.split("/").pop())})</span>
            <span id="plag-sem-thr-val" style="color:#6d28d9;">${Number(ex.semanticThreshold).toFixed(2)}</span>
          </div>
          <input type="range" min="${minSem.toFixed(2)}" max="0.96" step="0.01" value="${Math.max(minSem, ex.semanticThreshold)}" style="width:100%; accent-color:#7c3aed;"
            oninput="updatePlagExclusion('semanticThreshold', Number(this.value))" />
          <div style="display:flex; justify-content:space-between; font-size:10.5px; color:var(--text-muted);">
            <span>Strict (${minSem.toFixed(2)})</span><span>Default (${_defaultThresholdForModel(PLAG_STATE.aiStatus.modelId).toFixed(2)})</span><span>Ultra-Strict (0.95)</span>
          </div>
        </div>

        <div style="margin-top:10px; padding-top:8px; border-top:1px solid var(--border-color);">
          <label style="display:block; font-size:12px; font-weight:700; margin-bottom:5px;">Built-In Browser Neural Model (ONNX / Cached)</label>
          <select id="plag-model-select-tab" class="form-input" style="width:100%; font-size:12px;" onchange="setPlagNeuralModel(this.value)">
            <option value="Xenova/all-MiniLM-L6-v2" ${PLAG_STATE.aiStatus.modelId === "Xenova/all-MiniLM-L6-v2" ? "selected" : ""}>Xenova/all-MiniLM-L6-v2 (~23 MB · Calibrated ≥ 0.86)</option>
            <option value="Xenova/bge-small-en-v1.5" ${PLAG_STATE.aiStatus.modelId === "Xenova/bge-small-en-v1.5" ? "selected" : ""}>Xenova/bge-small-en-v1.5 (~33 MB · Calibrated ≥ 0.90 + z-score)</option>
          </select>
        </div>
      </div>
    `;
  }

  // ---------- 8. Span-Level Side-by-Side Alignment Diff Drawer ----------

  function jumpToPlagSpan(spanId) {
    const el = document.getElementById(`plag-span-${spanId}`);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
    openPlagSpanDiff(spanId);
  }

  function jumpToPlagSentence(sentIdx) {
    closePlagDiffDrawer();
    const el = document.getElementById(`plag-sent-${sentIdx}`);
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    el.classList.add("plag-origin-pulse");
    setTimeout(() => el.classList.remove("plag-origin-pulse"), 2400);
  }

  function openPlagSpanDiff(spanId) {
    const ms = PLAG_STATE.manuscript;
    const sp = PLAG_STATE.report?.spansById?.[spanId];
    const sent = sp ? ms?.sentences?.[sp.sentenceIdx] : null;
    const drawer = document.getElementById("plag-diff-drawer");
    const body = document.getElementById("plag-diff-drawer-body");
    if (!sp || !sent || !drawer || !body) return;

    PLAG_STATE.selectedSpanId = spanId;
    renderPlagManuscriptViewer();

    const ops = sp.diffOps || [];
    const msDiffHtml = ops.length
      ? ops.filter(o => o.op !== "del").map(o => o.op === "eq" ? `<span class="plag-w-eq">${_esc(o.word)}</span>` : `<span class="plag-w-ins">${_esc(o.word)}</span>`).join(" ")
      : _esc(sp.matchedPhraseText || sent.text);
    const srcDiffHtml = ops.length
      ? ops.filter(o => o.op !== "ins").map(o => o.op === "eq" ? `<span class="plag-w-eq">${_esc(o.word)}</span>` : `<span class="plag-w-del">${_esc(o.word)}</span>`).join(" ")
      : _esc(sp.sourcePassage);

    const secSources = (sp.secondarySources || []).length ? `
      <div style="background:#f8fafc; border:1px solid var(--border-color); border-radius:8px; padding:9px 12px; font-size:12px;">
        <strong>Secondary Overlapping Sources (${sp.secondarySources.length} — not double-counted in %):</strong>
        <ul style="margin:5px 0 0 18px; padding:0; color:var(--text-secondary);">
          ${sp.secondarySources.map(s => `<li>${_esc(s.title)} (${_esc(s.channel)} · ${s.matchedWords}w)${s.doi ? ` · <a href="https://doi.org/${_esc(s.doi)}" target="_blank" rel="noopener noreferrer">DOI ↗</a>` : ""}</li>`).join("")}
        </ul>
      </div>
    ` : "";

    body.innerHTML = `
      <div class="plag-diff-meta-card">
        <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:10px; flex-wrap:wrap;">
          <div>
            <span class="plag-cls-pill is-${_esc(sp.matchClass)}">[${sp.sourceRank}] ${_esc(sp.isAdvisory ? "AI PARAPHRASE ADVISORY (EXCLUDED FROM %)" : sp.matchClass.toUpperCase())}</span>
            <span class="plag-chan-badge" style="margin-left:5px;">${_esc(sp.sourceChannel)}</span>
            <h4 style="margin:6px 0 3px; font-size:15px; color:var(--text-main);">${_esc(sp.sourceTitle)}</h4>
            <div style="font-size:12px; color:var(--text-secondary);">
              ${_esc(sp.sourceAuthors || "")}${sp.sourceVenue ? ` · <em>${_esc(sp.sourceVenue)}</em>` : ""}${sp.sourceYear ? ` (${_esc(sp.sourceYear)})` : ""}
            </div>
          </div>
          <div style="display:flex; gap:6px; flex-wrap:wrap;">
            ${sp.matchClass === "self" && Number.isInteger(sp.selfOriginSentIdx) ? `<button type="button" class="btn btn-primary btn-sm" onclick="jumpToPlagSentence(${sp.selfOriginSentIdx})">↗ Jump to Origin (${_esc(sp.selfOriginSection || "Earlier Section")})</button>` : ""}
            ${sp.sourceDoi ? `<a class="btn btn-outline btn-sm" href="https://doi.org/${_esc(sp.sourceDoi)}" target="_blank" rel="noopener noreferrer">DOI ↗</a>` : (sp.sourceUrl ? `<a class="btn btn-outline btn-sm" href="${_esc(sp.sourceUrl)}" target="_blank" rel="noopener noreferrer">Open Source ↗</a>` : "")}
            <button type="button" class="btn btn-outline btn-sm" onclick="togglePlagExcludeSource('${_esc(sp.sourceId)}'); closePlagDiffDrawer();">🚫 Exclude Source</button>
          </div>
        </div>

        <div class="plag-diff-metrics">
          ${sp.isAdvisory ? `
            <div><span>Calibrated AI Cosine</span><strong style="color:#6d28d9;">${sp.semanticScore.toFixed(3)}</strong></div>
            <div><span>Z-Score vs Baseline</span><strong style="color:#6d28d9;">+${sp.zScore}σ</strong></div>
            <div><span>Rare Terms Shared</span><strong>${sp.sharedRareCount} terms</strong></div>
            <div><span>Section</span><strong>${_esc(sent.sectionLabel)}</strong></div>
          ` : `
            <div><span>Matched Phrase Words</span><strong>${sp.audMatchedCount} words</strong></div>
            <div><span>Contiguous Chain</span><strong>${sp.longestRun} words</strong></div>
            <div><span>Local Alignment</span><strong>${sp.localAlignmentPct}%</strong></div>
            <div><span>Section</span><strong>${_esc(sent.sectionLabel)}</strong></div>
          `}
        </div>
      </div>

      <div class="plag-diff-cols">
        <div class="plag-diff-box">
          <div class="plag-diff-box-hd">📝 Exact Matched Phrase in Manuscript</div>
          <div class="plag-diff-prose">${msDiffHtml}</div>
        </div>
        <div class="plag-diff-box">
          <div class="plag-diff-box-hd">📚 Matched Source Passage</div>
          <div class="plag-diff-prose">${srcDiffHtml}</div>
        </div>
      </div>

      ${secSources}

      <div class="plag-guidance-box">
        <div style="font-weight:800; font-size:12.8px; color:var(--primary-deep); margin-bottom:4px;">💡 Explainable Originality Guidance</div>
        <div style="font-size:12.5px; color:var(--text-main); margin-bottom:5px;"><strong>Why flagged:</strong> ${_esc(sp.guidance?.reason || "")}</div>
        <div style="font-size:12.5px; color:var(--text-secondary);"><strong>Suggested action:</strong> ${_esc(sp.guidance?.tip || "")}</div>
      </div>

      ${sp.localDocIndex !== null ? `
        <div style="display:flex; justify-content:flex-end;">
          <button type="button" class="btn btn-primary btn-sm" onclick="closePlagDiffDrawer(); openLocalMatchInCompareTab(${sp.localDocIndex});">
            ↔️ Open Full Pair in Compare 2 Word / PDF Files
          </button>
        </div>
      ` : ""}
    `;
    drawer.classList.add("open");
  }

  function closePlagDiffDrawer() {
    document.getElementById("plag-diff-drawer")?.classList.remove("open");
  }

  function selectPlagMatrixCell(a, b) {
    PLAG_STATE.selectedMatrixPair = { a, b };
    renderPlagInspectorPanel();
  }

  function sendManuscriptToJournalFinder() {
    const txt = PLAG_STATE.manuscript?.fullText || (document.getElementById("plag-text-input")?.value || "").trim();
    if (!txt || txt.length < 40) {
      _toast("Upload or paste a manuscript first.", "warn");
      return;
    }
    global.currentPlagResults = { fullText: txt };
    if (typeof switchManuscriptSubTab === "function") switchManuscriptSubTab("finder");
    if (typeof importFromPlagiarismTab === "function") importFromPlagiarismTab();
  }

  function _openPairInCompare2Files(nameA, textA, nameB, textB) {
    if (typeof switchManuscriptSubTab === "function") switchManuscriptSubTab("diff");
    const taA = document.getElementById("diff-text-a");
    const taB = document.getElementById("diff-text-b");
    const tA = document.getElementById("diff-title-a");
    const tB = document.getElementById("diff-title-b");
    if (taA) taA.value = textA || "";
    if (taB) taB.value = textB || "";
    if (tA) tA.textContent = `Document A: ${nameA}`;
    if (tB) tB.textContent = `Document B: ${nameB}`;
    if (typeof runDocumentComparison === "function") setTimeout(() => runDocumentComparison(), 150);
  }

  function openLocalMatchInCompareTab(localIdx) {
    const loc = PLAG_STATE.localCorpus[localIdx];
    const targetTxt = PLAG_STATE.manuscript?.fullText || (document.getElementById("plag-text-input")?.value || "");
    if (!loc) return;
    _openPairInCompare2Files(PLAG_STATE.targetDoc?.name || "Target Manuscript", targetTxt, loc.name, loc.text);
  }

  function openMatrixPairInCompareTab(idxA, idxB) {
    const docs = [];
    const targetTxt = (document.getElementById("plag-text-input")?.value || "").trim();
    if (targetTxt.length >= 40) docs.push({ name: PLAG_STATE.targetDoc?.name || "Target Manuscript", text: targetTxt });
    PLAG_STATE.localCorpus.forEach(d => docs.push({ name: d.name, text: d.text }));
    const dA = docs[idxA], dB = docs[idxB];
    if (!dA || !dB) return;
    _openPairInCompare2Files(dA.name, dA.text, dB.name, dB.text);
  }

  // ---------- 9. Report Exports & Reloadable JSON Snapshot ----------

  function exportPlagReportAction(fmt) {
    if (!PLAG_STATE.manuscript || !PLAG_STATE.report) {
      _toast("Run a plagiarism audit first before exporting.", "warn");
      return;
    }
    if (fmt === "print") PlagiarismReportExporter.exportHtmlReport(PLAG_STATE.manuscript, PLAG_STATE.report, { openPrint: true });
    else if (fmt === "html") { PlagiarismReportExporter.exportHtmlReport(PLAG_STATE.manuscript, PLAG_STATE.report, { openPrint: false }); _toast("📄 Downloaded standalone HTML Originality Report!", "success"); }
    else if (fmt === "json") { PlagiarismReportExporter.exportJsonSnapshot(PLAG_STATE.manuscript, PLAG_STATE.report, PLAG_STATE.matrix); _toast("💾 Saved reloadable JSON audit snapshot!", "success"); }
    else if (fmt === "csv") { PlagiarismReportExporter.exportCsvReport(PLAG_STATE.manuscript, PLAG_STATE.report); _toast("📊 Exported matched phrase spans CSV!", "success"); }
  }

  async function importPlagJsonSnapshot(e) {
    const file = e?.target?.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      if (!parsed.manuscript || !parsed.report) throw new Error("Not a valid plagiarism audit snapshot.");
      PLAG_STATE.manuscript = parsed.manuscript;
      PLAG_STATE.report = parsed.report;
      PLAG_STATE.matrix = parsed.matrix || null;
      const ta = document.getElementById("plag-text-input");
      if (ta) ta.value = parsed.manuscript.fullText || "";
      renderPlagAuditWorkspace();
      _toast(`📂 Restored audit snapshot (${parsed.manuscript.docName}).`, "success");
    } catch (err) {
      _toast(`Failed to import snapshot: ${err.message}`, "error");
    } finally {
      if (e?.target) e.target.value = "";
    }
  }

  function clearPlagiarismWorkspaceV2() {
    const ta = document.getElementById("plag-text-input");
    if (ta) ta.value = "";
    PLAG_STATE.targetDoc = null;
    PLAG_STATE.manuscript = null;
    PLAG_STATE.report = null;
    PLAG_STATE.matrix = null;
    PLAG_STATE.selectedSpanId = null;
    PLAG_STATE.selectedMatrixPair = null;
    _updateTargetFileBadge();
    renderPlagAuditWorkspace();
  }

  // ---------- 10. Drag-and-Drop Wiring & Init ----------

  function initPlagiarismStudioV2() {
    if (PLAG_STATE.initialized) return;
    PLAG_STATE.initialized = true;

    const dropTarget = document.getElementById("plag-drop-zone");
    if (dropTarget) {
      dropTarget.addEventListener("dragover", (e) => { e.preventDefault(); dropTarget.classList.add("drag-over"); });
      dropTarget.addEventListener("dragleave", () => dropTarget.classList.remove("drag-over"));
      dropTarget.addEventListener("drop", (e) => {
        e.preventDefault();
        dropTarget.classList.remove("drag-over");
        const f = e.dataTransfer?.files?.[0];
        if (f) handlePlagTargetFileUpload({ target: { files: [f] } });
      });
    }

    const dropCorpus = document.getElementById("plag-local-drop-zone") || document.getElementById("plag-corpus-drop-zone");
    if (dropCorpus) {
      dropCorpus.addEventListener("dragover", (e) => { e.preventDefault(); dropCorpus.classList.add("drag-over"); });
      dropCorpus.addEventListener("dragleave", () => dropCorpus.classList.remove("drag-over"));
      dropCorpus.addEventListener("drop", (e) => {
        e.preventDefault();
        dropCorpus.classList.remove("drag-over");
        const files = e.dataTransfer?.files;
        if (files && files.length) handlePlagCorpusFilesUpload({ target: { files } });
      });
    }

    const ta = document.getElementById("plag-text-input");
    if (ta) ta.addEventListener("input", _updateTargetFileBadge);

    renderLocalCorpusChips();
    _updateTargetFileBadge();
  }

  // Global window bindings
  global.initPlagiarismStudioV2 = initPlagiarismStudioV2;
  global.preloadBuiltInPlagAI = preloadBuiltInPlagAI;
  global.setPlagNeuralModel = setPlagNeuralModel;
  global.handlePlagTargetFileUpload = handlePlagTargetFileUpload;
  global.handlePlagCorpusFilesUpload = handlePlagCorpusFilesUpload;
  global.handlePlagLocalCorpusUpload = handlePlagCorpusFilesUpload;
  global.removeLocalCorpusDoc = removeLocalCorpusDoc;
  global.clearLocalCorpusDocs = clearLocalCorpusDocs;
  global.loadScientificPlagDemo = loadScientificPlagDemo;
  global.runPlagiarismAuditV2 = runPlagiarismAuditV2;
  global.cancelPlagiarismAudit = cancelPlagiarismAudit;
  global.runPlagiarismBatchMatrix = runPlagiarismBatchMatrix;
  global.updatePlagExclusion = updatePlagExclusion;
  global.togglePlagSemanticAdvisoryOverlay = togglePlagSemanticAdvisoryOverlay;
  global.togglePlagExcludeSource = togglePlagExcludeSource;
  global.switchPlagInspectorTab = switchPlagInspectorTab;
  global.setPlagMatchFilter = setPlagMatchFilter;
  global.jumpToPlagSpan = jumpToPlagSpan;
  global.jumpToPlagSentence = jumpToPlagSentence;
  global.revealHiddenPlagMatches = revealHiddenPlagMatches;
  global.openPlagSpanDiff = openPlagSpanDiff;
  global.openPlagPassageDiff = openPlagSpanDiff; // Backward-compat alias
  global.closePlagDiffDrawer = closePlagDiffDrawer;
  global.selectPlagMatrixCell = selectPlagMatrixCell;
  global.sendManuscriptToJournalFinder = sendManuscriptToJournalFinder;
  global.openLocalMatchInCompareTab = openLocalMatchInCompareTab;
  global.openMatrixPairInCompareTab = openMatrixPairInCompareTab;
  global.exportPlagReportAction = exportPlagReportAction;
  global.importPlagJsonSnapshot = importPlagJsonSnapshot;
  global.clearPlagiarismWorkspaceV2 = clearPlagiarismWorkspaceV2;
  global.loadSampleManuscriptText = loadScientificPlagDemo;
  global.runPlagiarismCheck = runPlagiarismAuditV2;
  global.clearPlagiarismInputs = clearPlagiarismWorkspaceV2;

  document.addEventListener("DOMContentLoaded", () => {
    setTimeout(initPlagiarismStudioV2, 120);
  });
})(window);
