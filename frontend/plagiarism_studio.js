// ============================================================================
// Plagiarism Studio — Turnitin-Grade Interactive Audit Workspace UI (v369)
// 100% Built-In On-Site Browser AI (Transformers.js v3 Web Worker — WebGPU/WASM)
// Zero External LLM / Gemini Keys — Preserves Warm Editorial Academic Amber Theme
// ============================================================================

(function (global) {
  "use strict";

  const PLAG_STATE = {
    worker: null,
    workerReady: false,
    aiStatus: {
      status: "idle", // "idle" | "loading" | "ready" | "fallback"
      modelId: "Xenova/all-MiniLM-L6-v2",
      backend: "not_loaded",
      progress: 0,
      message: "Built-In Neural AI: Ready to initialize (On-Device WebGPU / WASM)"
    },
    targetDoc: null,        // { name, format, sizeBytes, text }
    manuscript: null,       // Parsed structured manuscript
    localCorpus: [],        // Array<{ id, name, format, sizeBytes, text }>
    scanDepth: "standard",  // "standard" | "deep" | "ultradeep"
    channels: {
      scholarly: true,
      localCorpus: true,
      personalLibrary: true,
      selfAudit: true,
      neuralAI: true
    },
    exclusions: {
      excludeReferences: true,
      excludeQuotes: true,
      excludeFormulas: true,
      excludeMethodsBoilerplate: false,
      minMatchWords: 7,
      minSourcePct: 0,
      semanticThreshold: 0.76,
      excludedSourceIds: []
    },
    running: false,
    runSeq: 0,
    abortCtrl: null,
    activeInspectorTab: "sources", // "sources" | "sections" | "matrix" | "settings"
    activeMatchFilter: "all",      // "all" | "verbatim" | "mosaic" | "semantic" | "self"
    report: null,
    matrix: null,
    selectedSentenceIdx: null,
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

  // ---------- 1. Dedicated ES Module Web Worker Management ----------

  function _ensureWorker() {
    if (PLAG_STATE.worker) return PLAG_STATE.worker;
    const w = new Worker("plagiarism_worker.js?v=369", { type: "module" });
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
      // Keep backward compatibility with "📋 From Plag" in AI Journal Finder!
      global.currentPlagResults = {
        fullText: PLAG_STATE.manuscript?.fullText || "",
        overall_similarity: msg.report.overallSimilarityPct,
        docName: PLAG_STATE.manuscript?.docName || "Manuscript"
      };
      _setProgressUI(false);
      renderPlagAuditWorkspace();
      _toast(`✅ Audit complete: ${msg.report.overallSimilarityPct.toFixed(1)}% overall similarity (${msg.report.uniqueSourcesCount} unique source${msg.report.uniqueSourcesCount === 1 ? "" : "s"}).`, "success");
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
    const s1 = document.getElementById("plag-model-select-top");
    const s2 = document.getElementById("plag-model-select-tab");
    if (s1) s1.value = PLAG_STATE.aiStatus.modelId;
    if (s2) s2.value = PLAG_STATE.aiStatus.modelId;
    _updateAiPill({
      status: "idle",
      message: `Built-In Neural AI: ${PLAG_STATE.aiStatus.modelId.split("/").pop()} selected (click Preload or Run Audit)`
    });
  }

  // ---------- 2. Multi-Stage Live Progress Bar & Abort ----------

  const STAGE_NAMES = [
    "1. Parsing",
    "2. Built-In AI",
    "3. Fingerprints",
    "4. Literature APIs",
    "5. Neural Embeddings",
    "6. Alignment & Index"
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
    if (PLAG_STATE.worker) {
      PLAG_STATE.worker.postMessage({ type: "ABORT", runId: PLAG_STATE.runSeq });
    }
    PLAG_STATE.running = false;
    _setProgressUI(false);
    _toast("Cancelled active plagiarism scan.", "info");
  }

  // ---------- 3. Target Manuscript & Multi-File Local Corpus Ingestion ----------

  async function handlePlagTargetFileUpload(e) {
    const file = e?.target?.files?.[0];
    if (!file) return;
    try {
      _toast(`Parsing ${file.name}…`, "info");
      const doc = await PlagiarismDocParser.extractDocumentFromFile(file);
      PLAG_STATE.targetDoc = doc;
      global.currentPlagFile = { name: doc.name, text: doc.text };
      const ta = document.getElementById("plag-text-input");
      if (ta) ta.value = doc.text;
      _updateTargetFileBadge();
      _toast(`✅ Extracted ${doc.text.split(/\s+/).filter(Boolean).length.toLocaleString()} words from ${doc.name} (${doc.format.toUpperCase()}).`, "success");
    } catch (err) {
      _toast(`Failed to parse ${file.name}: ${err.message}`, "error");
    } finally {
      if (e?.target) e.target.value = "";
    }
  }

  async function handlePlagLocalCorpusUpload(e) {
    const files = Array.from(e?.target?.files || []);
    if (!files.length) return;
    let added = 0;
    for (const file of files) {
      try {
        const doc = await PlagiarismDocParser.extractDocumentFromFile(file);
        if (!doc.text || doc.text.length < 20) continue;
        const id = `LOC_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        PLAG_STATE.localCorpus.push({ id, ...doc });
        added++;
      } catch (err) {
        console.warn("Skipped corpus file:", file.name, err);
      }
    }
    if (e?.target) e.target.value = "";
    renderLocalCorpusChips();
    _toast(`📂 Added ${added} reference file(s) to Local Corpus (${PLAG_STATE.localCorpus.length} total).`, "success");
  }

  function removeLocalCorpusDoc(docId) {
    PLAG_STATE.localCorpus = PLAG_STATE.localCorpus.filter(d => d.id !== docId);
    renderLocalCorpusChips();
  }

  function clearLocalCorpusDocs() {
    PLAG_STATE.localCorpus = [];
    PLAG_STATE.matrix = null;
    renderLocalCorpusChips();
  }

  function renderLocalCorpusChips() {
    const host = document.getElementById("plag-local-corpus-list");
    const cntEl = document.getElementById("plag-local-corpus-count");
    const matBtn = document.getElementById("btn-run-plag-matrix");
    if (cntEl) cntEl.textContent = String(PLAG_STATE.localCorpus.length);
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
      if (subEl) subEl.textContent = `${PLAG_STATE.targetDoc.format.toUpperCase()} · ${(PLAG_STATE.targetDoc.sizeBytes / 1024).toFixed(1)} KB · ${words.toLocaleString()} words ready for audit`;
    } else if (words > 0) {
      if (titleEl) titleEl.textContent = "Custom Pasted Manuscript Draft";
      if (subEl) subEl.textContent = `${words.toLocaleString()} words ready for audit`;
    } else {
      if (titleEl) titleEl.textContent = "Drop target manuscript (.docx, .pdf, .tex, .md, .txt)";
      if (subEl) subEl.textContent = "Multi-column PDF reading order · LaTeX equation preservation · Auto sectioning";
    }
    renderLocalCorpusChips();
  }

  function loadScientificPlagDemo() {
    // Rich realistic multi-section scientific manuscript + 3 local reference docs demonstrating:
    //  1) Verbatim overlap, 2) Mosaic patchwriting, 3) Heavily reworded Semantic Paraphrase (caught by Built-In Neural AI!),
    //  4) Chemical formulas (Bi0.5Na0.5TiO3, MoSSe), 5) Quoted text, 6) Internal self-repeat, 7) References section!
    const sampleManuscript = `First-Principles Investigation of Interstitial Point Defects and Valley Polarization in Bi0.5Na0.5TiO3 and Janus MoSSe

Abstract
Lead-free piezoelectric oxides and two-dimensional Janus transition metal dichalcogenides have attracted intense interest for next-generation nonvolatile memory and valleytronic devices. This study explores how intrinsic interstitial defects can be used to modulate the electronic and optical properties of the Bi0.5Na0.5TiO3 (110) surface, a promising lead-free piezoelectric material. Furthermore, breaking out-of-plane mirror symmetry in Janus MoSSe monolayers induces an intrinsic perpendicular dipole that couples strongly with relativistic spin-orbit interactions at the K and K' valleys.

1. Introduction
Two-dimensional semiconductors lacking spatial inversion symmetry exhibit contrasting Berry curvature peaks at inequivalent Brillouin zone corners, enabling optical valley control. Recent theoretical work has established that introducing light-element interstitial atoms into perovskite surfaces narrows the optical band gap and creates localized mid-gap defect states. As previously noted in the literature, "the interplay between structural asymmetry and spin-orbit coupling unlocks robust valley-contrasting transport phenomena in atomically thin crystals."

2. Computational Details
First-principles calculations were performed within density functional theory using the generalized gradient approximation with the Perdew-Burke-Ernzerhof (GGA-PBE) functional implemented in CASTEP and VASP. A plane-wave kinetic energy cutoff was set to 550 eV and Brillouin zone sampling used a 12x12x1 Monkhorst-Pack k-point grid with a vacuum layer of 20 Å along the z-axis.

3. Results and Discussion
Our calculations demonstrate that introducing oxygen and titanium interstitial point defects near the Bi0.5Na0.5TiO3 (110) termination shifts the Fermi level and induces spin-polarized impurity levels inside the band gap. For Janus MoSSe, an applied out-of-plane electric field linearly tunes the Rashba spin splitting parameter while preserving valley stability.

4. Conclusion
In summary, intrinsic interstitial defects modulate the electronic and optical properties of the Bi0.5Na0.5TiO3 (110) surface effectively. Our calculations demonstrate that introducing oxygen and titanium interstitial point defects near the Bi0.5Na0.5TiO3 (110) termination shifts the Fermi level and induces spin-polarized impurity levels inside the band gap.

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
      name: "Chen_2025_Janus_MoSSe_Valley.docx",
      format: "docx",
      sizeBytes: 14200,
      text: "Valleytronics and Rashba physics in asymmetric two-dimensional chalcogenide sheets. Removing vertical mirror symmetry within single-layer Janus MoSSe generates a built-in normal electric dipole coupled directly to spin-orbit effects around the K and K' valley points. Applying a vertical external electrostatic bias modulates the Rashba splitting strength in monolayer MoSSe in a linear manner without destabilizing its valleys."
    };
    const ref3 = {
      id: "DEMO_REF_3",
      name: "Kim_2024_Perovskite_Defect_Review.pdf",
      format: "pdf",
      sizeBytes: 11800,
      text: "Review of point defects in lead-free perovskite oxide surfaces. Recent theoretical studies have demonstrated that incorporating interstitial atoms into perovskite oxide surfaces reduces the fundamental optical band gap and generates localized mid-gap electronic defect states. First-principles calculations were performed within density functional theory using the generalized gradient approximation with the Perdew-Burke-Ernzerhof (GGA-PBE) functional."
    };

    const ta = document.getElementById("plag-text-input");
    if (ta) ta.value = sampleManuscript;
    PLAG_STATE.targetDoc = { name: "Demo_BNT_MoSSe_Manuscript.tex", format: "tex", sizeBytes: sampleManuscript.length, text: sampleManuscript };
    global.currentPlagFile = { name: PLAG_STATE.targetDoc.name, text: sampleManuscript };
    PLAG_STATE.localCorpus = [ref1, ref2, ref3];
    _updateTargetFileBadge();
    _toast("📑 Loaded Demo Manuscript + 3 Local Reference Docs (Verbatim + Mosaic + Neural Paraphrase + Formulas + References). Click Run Comprehensive Audit!", "success");
  }

  // ---------- 4. Execute Full Multi-Channel Built-In AI Plagiarism Audit ----------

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
    PLAG_STATE.exclusions.excludedSourceIds = []; // Fresh audit resets per-source exclusions

    // Read channel & depth settings from UI
    PLAG_STATE.scanDepth = document.getElementById("plag-scan-depth")?.value || "standard";
    PLAG_STATE.channels.scholarly = document.getElementById("plag-chk-scholarly")?.checked !== false;
    PLAG_STATE.channels.localCorpus = document.getElementById("plag-chk-local")?.checked !== false;
    PLAG_STATE.channels.personalLibrary = document.getElementById("plag-chk-library")?.checked !== false;
    PLAG_STATE.channels.selfAudit = document.getElementById("plag-chk-self")?.checked !== false;
    PLAG_STATE.channels.neuralAI = document.getElementById("plag-chk-neural")?.checked !== false;

    try {
      // Stage 1: Parse document & structural sections
      _setProgressUI(true, 1, 10, "Parsing manuscript structure, sections, sentences & chemical formulas…");
      const docName = PLAG_STATE.targetDoc?.name || "Pasted Manuscript";
      const manuscript = PlagiarismDocParser.parseManuscriptStructure(rawText, docName);
      PLAG_STATE.manuscript = manuscript;
      global.currentPlagFile = { name: docName, text: manuscript.fullText };

      if (manuscript.totalWords < 10) {
        throw new Error("Could not extract enough auditable words from the manuscript.");
      }

      // Assemble multi-channel candidate corpus
      const corpusDocs = [];
      let sweepMeta = { depth: PLAG_STATE.scanDepth, queriesRun: 0, totalQueries: 0, candidatesFound: 0, fullTextFetched: 0, providerStats: {} };

      // Channel B: Local Uploaded Reference Corpus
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

      // Channel B2: Personal Saved Library ("My Library" / App DB)
      if (PLAG_STATE.channels.personalLibrary && global.PlagiarismCorpusScanner) {
        const libDocs = PlagiarismCorpusScanner.loadPersonalLibraryCorpus();
        libDocs.forEach(d => corpusDocs.push(d));
      }

      // Kick off Built-In ONNX Neural AI warm-up in parallel while Scholarly APIs sweep!
      if (PLAG_STATE.channels.neuralAI && PLAG_STATE.aiStatus.status !== "ready") {
        _ensureWorker().postMessage({ type: "PRELOAD_AI", modelId: PLAG_STATE.aiStatus.modelId });
      }

      // Stage 4: Live Multi-API Scholarly Literature Sweep
      if (PLAG_STATE.channels.scholarly && global.PlagiarismCorpusScanner) {
        _setProgressUI(true, 4, 28, `Sweeping OpenAlex, Crossref & Europe PMC (${PLAG_STATE.scanDepth} mode)…`);
        const sweepRes = await PlagiarismCorpusScanner.sweepScholarlyLiterature(manuscript, {
          depth: PLAG_STATE.scanDepth,
          signal: PLAG_STATE.abortCtrl ? PLAG_STATE.abortCtrl.signal : null,
          onProgress: (p) => {
            const pct = 28 + Math.round((p.completed / Math.max(1, p.total)) * 26);
            _setProgressUI(true, 4, pct, `Sweeping Scholarly APIs (${p.completed}/${p.total} chunks · ${p.candidatesFound} candidates · ${p.sectionLabel})`);
          }
        });
        sweepRes.docs.forEach(d => corpusDocs.push(d));
        sweepMeta = sweepRes.meta;
      }

      // Dispatch off-main-thread 3-Layer Hybrid Pipeline to Web Worker!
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
      _toast("Upload at least 2 documents in Local Reference Corpus (or 1 target + 2 local files) to generate an N×N matrix.", "warn");
      return;
    }
    const runId = ++PLAG_STATE.runSeq;
    PLAG_STATE.running = true;
    PLAG_STATE.selectedMatrixPair = null;
    _setProgressUI(true, 5, 45, `Computing ${docs.length}×${docs.length} All-vs-All Cross-Plagiarism Matrix with Built-In AI…`);
    const worker = _ensureWorker();
    worker.postMessage({
      type: "RUN_MATRIX",
      runId,
      docs,
      modelId: PLAG_STATE.aiStatus.modelId,
      enableNeuralAI: document.getElementById("plag-chk-neural")?.checked !== false
    });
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
    PLAG_STATE.activeInspectorTab = tabKey || "sources";
    document.querySelectorAll(".plag-insp-tab").forEach(b => {
      b.classList.toggle("active", b.dataset.ptab === PLAG_STATE.activeInspectorTab);
    });
    renderPlagInspectorPanel();
  }

  function setPlagMatchFilter(cls) {
    PLAG_STATE.activeMatchFilter = cls || "all";
    renderPlagExecutiveSummary();
    renderPlagManuscriptViewer();
  }

  // ---------- 7. Render Executive Summary + Split-Pane Audit Workspace ----------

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
      host.innerHTML = `<div style="font-size:13px; color:var(--text-secondary);">Batch Matrix mode active (${PLAG_STATE.matrix?.docNames?.length || 0} documents compared). Run a full manuscript audit to populate the Turnitin similarity gauge.</div>`;
      return;
    }

    const sim = Number(r.overallSimilarityPct || 0);
    const gaugeColor = sim < 15 ? "#15803d" : (sim <= 25 ? "#d97706" : "#dc2626");
    const riskLabel = sim < 15 ? "Low Risk · Publication-Safe" : (sim <= 25 ? "Moderate Overlap · Review Flagged Passages" : "High Overlap · Revision Required");
    const circ = 2 * Math.PI * 34;
    const dashOffset = circ * (1 - Math.min(100, sim) / 100);
    const bd = r.breakdown || {};
    const meta = r.scanMeta || {};

    const provBadges = Object.entries(meta.providerStats || {}).map(([k, st]) => {
      const label = k === "openalex" ? "OpenAlex" : (k === "crossref" ? "Crossref" : "Europe PMC");
      const cls = st.ok > 0 ? "is-ok" : (st.throttled ? "is-warn" : "is-muted");
      return `<span class="plag-prov-mini ${cls}">${label}: ${st.ok > 0 ? `${st.ok} ok` : (st.throttled ? "429 fallback" : "0")}</span>`;
    }).join("");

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
            <div style="font-size:11.5px; font-weight:700; color:var(--text-muted);">Overall Similarity Index</div>
            <div style="font-size:13.5px; font-weight:800; color:${gaugeColor}; margin-top:2px;">${riskLabel}</div>
            <div style="font-size:11px; color:var(--text-muted); margin-top:2px;">Non-overlapping unique matched words</div>
          </div>
        </div>

        <div class="plag-exec-kpis">
          <div class="plag-kpi-tile">
            <span>Words Audited</span>
            <strong>${r.auditableWords.toLocaleString()}</strong>
            <small>${r.excludedWords.toLocaleString()} excluded by rules</small>
          </div>
          <div class="plag-kpi-tile">
            <span>Unique Sources</span>
            <strong>${r.uniqueSourcesCount}</strong>
            <small>${meta.totalCandidatesScanned || 0} candidates scanned</small>
          </div>
          <div class="plag-kpi-tile">
            <span>Highest Source</span>
            <strong style="color:${r.highestSingleSourcePct > 8 ? "#b91c1c" : "var(--text-main)"};">${r.highestSingleSourcePct.toFixed(1)}%</strong>
            <small>Single primary paper/file</small>
          </div>
          <div class="plag-kpi-tile">
            <span>Built-In AI Engine</span>
            <strong style="font-size:14px; color:#6d28d9;">${(meta.aiBackend || "WASM").toUpperCase()}</strong>
            <small>${_esc((meta.aiModelId || "all-MiniLM-L6-v2").split("/").pop())}</small>
          </div>
        </div>
      </div>

      <div class="plag-dist-bar-wrap">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:6px;">
          <div class="plag-dist-legend">
            <button type="button" class="plag-lg-btn ${PLAG_STATE.activeMatchFilter === "all" ? "active" : ""}" onclick="setPlagMatchFilter('all')">All (${sim.toFixed(1)}%)</button>
            <button type="button" class="plag-lg-btn is-verb ${PLAG_STATE.activeMatchFilter === "verbatim" ? "active" : ""}" onclick="setPlagMatchFilter('verbatim')"><i></i> Verbatim ${bd.verbatimPct || 0}%</button>
            <button type="button" class="plag-lg-btn is-mos ${PLAG_STATE.activeMatchFilter === "mosaic" ? "active" : ""}" onclick="setPlagMatchFilter('mosaic')"><i></i> Mosaic ${bd.mosaicPct || 0}%</button>
            <button type="button" class="plag-lg-btn is-sem ${PLAG_STATE.activeMatchFilter === "semantic" ? "active" : ""}" onclick="setPlagMatchFilter('semantic')"><i></i> AI Semantic ${bd.semanticPct || 0}%</button>
            <button type="button" class="plag-lg-btn is-self ${PLAG_STATE.activeMatchFilter === "self" ? "active" : ""}" onclick="setPlagMatchFilter('self')"><i></i> Self-Overlap ${bd.selfPct || 0}%</button>
          </div>
          <div style="display:flex; gap:5px; align-items:center; flex-wrap:wrap;">
            ${provBadges}
            ${meta.fullTextFetched ? `<span class="plag-prov-mini is-ok">OA Full-Text: ${meta.fullTextFetched}</span>` : ""}
          </div>
        </div>
        <div class="plag-dist-track">
          <div class="plag-dist-seg is-verb" style="width:${Math.min(100, bd.verbatimPct || 0)}%;" title="Verbatim Copy: ${bd.verbatimPct || 0}%"></div>
          <div class="plag-dist-seg is-mos" style="width:${Math.min(100, bd.mosaicPct || 0)}%;" title="Mosaic / Patchwriting: ${bd.mosaicPct || 0}%"></div>
          <div class="plag-dist-seg is-sem" style="width:${Math.min(100, bd.semanticPct || 0)}%;" title="AI Semantic Paraphrase: ${bd.semanticPct || 0}%"></div>
          <div class="plag-dist-seg is-self" style="width:${Math.min(100, bd.selfPct || 0)}%;" title="Internal Self-Overlap: ${bd.selfPct || 0}%"></div>
        </div>
      </div>
    `;
  }

  function renderPlagManuscriptViewer() {
    const host = document.getElementById("plag-manuscript-viewer");
    if (!host) return;
    const ms = PLAG_STATE.manuscript;
    const r = PLAG_STATE.report;
    if (!ms || !r) {
      host.innerHTML = `<div style="padding:20px; text-align:center; color:var(--text-muted); font-size:13px;">Run a manuscript audit to inspect color-coded inline source attributions.</div>`;
      return;
    }

    const filterCls = PLAG_STATE.activeMatchFilter;
    const ex = r.exclusions || {};

    host.innerHTML = ms.paragraphs.map(p => {
      if (p.isHeading) {
        return `<div class="plag-ms-heading"><span class="plag-sec-tag">${_esc(p.sectionLabel)}</span> ${_esc(p.text)}</div>`;
      }
      const isExcludedRefBlock = ex.excludeReferences && p.isReference;
      const sentsHtml = (p.sentenceIndices || []).map(si => {
        const s = ms.sentences[si];
        if (!s) return "";
        const m = r.sentenceMatches?.[si];
        const showHit = m && (filterCls === "all" || m.matchClass === filterCls);
        if (!showHit) {
          return `<span class="plag-sent-plain ${isExcludedRefBlock ? "is-excluded" : ""}" id="plag-sent-${si}">${_esc(s.text)}</span> `;
        }
        const cls = `is-${m.matchClass}`;
        const activeCls = PLAG_STATE.selectedSentenceIdx === si ? "is-selected" : "";
        return `<mark class="plag-hl ${cls} ${activeCls}" id="plag-sent-${si}" onclick="openPlagPassageDiff(${si})" title="Click to inspect side-by-side diff (${_esc(m.matchClass)} · ${_esc(m.sourceTitle)})"><sup class="plag-hl-num">[${m.sourceRank}]</sup>${_esc(s.text)}</mark> `;
      }).join("");
      return `<p class="plag-ms-para ${isExcludedRefBlock ? "is-ref-muted" : ""}">${sentsHtml || _esc(p.text)}</p>`;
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
      const sources = PLAG_STATE.report?.rankedSources || [];
      if (!sources.length) {
        body.innerHTML = `<div class="plag-insp-empty">No overlapping sources detected above current thresholds. Try relaxing exclusions or running a Deep Sweep.</div>`;
        return;
      }
      body.innerHTML = sources.map(src => {
        const firstSent = src.sentenceIndices?.[0];
        return `
          <div class="plag-src-item ${src.excluded ? "is-excluded" : ""}">
            <div class="plag-src-top">
              <div style="display:flex; align-items:flex-start; gap:8px; min-width:0; flex:1; cursor:pointer;" onclick="${firstSent !== undefined ? `jumpToPlagSentence(${firstSent})` : ""}">
                <span class="plag-src-rank is-${_esc(src.topClass)}">${src.excluded ? "—" : `[${src.rank}]`}</span>
                <div style="min-width:0; flex:1;">
                  <div class="plag-src-title">${_esc(src.title)}</div>
                  <div class="plag-src-meta">
                    <span class="plag-chan-badge">${_esc(src.channel)}</span>
                    ${src.year ? `<span>${_esc(src.year)}</span>` : ""}
                    <span>${src.matchCount} passage${src.matchCount === 1 ? "" : "s"}</span>
                  </div>
                </div>
              </div>
              <div style="text-align:right; flex-shrink:0;">
                <div class="plag-src-pct">${src.excluded ? "Excl." : `${src.similarityPct.toFixed(1)}%`}</div>
                <button type="button" class="plag-excl-btn" onclick="togglePlagExcludeSource('${_esc(src.sourceId)}')"
                  title="${src.excluded ? "Re-include this source in similarity calculation" : "Exclude this source (e.g. own preprint) and recalculate live"}">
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
      return;
    }

    if (tab === "sections") {
      const secs = PLAG_STATE.report?.sectionBreakdown || [];
      if (!secs.length) {
        body.innerHTML = `<div class="plag-insp-empty">Run a manuscript audit to see per-section similarity distribution.</div>`;
        return;
      }
      body.innerHTML = `
        <div style="font-size:12px; color:var(--text-muted); margin-bottom:10px;">Shows concentration of non-overlapping matched words in each detected manuscript section.</div>
        <div style="display:flex; flex-direction:column; gap:10px;">
          ${secs.map(s => {
            const col = s.similarityPct < 15 ? "#16a34a" : (s.similarityPct <= 25 ? "#d97706" : "#dc2626");
            return `
              <div class="plag-sec-bar-item">
                <div style="display:flex; justify-content:space-between; font-size:12.5px; margin-bottom:4px;">
                  <strong style="color:var(--text-main);">${_esc(s.label)}</strong>
                  <span style="font-weight:800; color:${col};">${s.similarityPct.toFixed(1)}% <small style="font-weight:500; color:var(--text-muted);">(${s.matchedWords}/${s.auditableWords}w · ${s.flaggedSentences} hits)</small></span>
                </div>
                <div style="height:9px; background:#f1ebe0; border-radius:999px; overflow:hidden;">
                  <div style="height:100%; width:${Math.min(100, s.similarityPct)}%; background:${col}; border-radius:999px; transition:width 0.25s ease;"></div>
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
            <p style="font-size:12px; color:var(--text-secondary); margin:6px 0 10px;">Upload 2 or more files in the Local Reference Corpus section above, then click <strong>📊 Run N×N Batch Matrix</strong> to visualize pairwise overlap across all documents.</p>
            <button type="button" class="btn btn-primary btn-sm" onclick="runPlagiarismBatchMatrix()">📊 Compute N×N Matrix Now</button>
          </div>
        `;
        return;
      }

      const N = mat.docNames.length;
      const short = (n, i) => `D${i + 1}: ${n.length > 14 ? n.slice(0, 12) + "…" : n}`;
      const cellBg = (pct, diag) => {
        if (diag) return "#f1ebe0";
        if (pct >= 45) return "#fecaca";
        if (pct >= 20) return "#fed7aa";
        if (pct >= 8) return "#fef3c7";
        return "#ecfdf5";
      };

      const hdr = `<tr><th style="min-width:90px;">Doc A \\ Doc B</th>${mat.docNames.map((n, i) => `<th title="${_esc(n)}">D${i + 1}</th>`).join("")}</tr>`;
      const rows = mat.docNames.map((nA, i) => `
        <tr>
          <td title="${_esc(nA)}" style="font-weight:700; font-size:11px; white-space:nowrap;">${_esc(short(nA, i))}</td>
          ${mat.docNames.map((_, j) => {
            const c = mat.cells[i][j] || { similarityPct: 0 };
            const diag = i === j;
            const sel = PLAG_STATE.selectedMatrixPair && PLAG_STATE.selectedMatrixPair.a === i && PLAG_STATE.selectedMatrixPair.b === j;
            return `<td class="plag-mat-cell ${diag ? "is-diag" : ""} ${sel ? "is-selected" : ""}" style="background:${cellBg(c.similarityPct, diag)};" ${diag ? "" : `onclick="selectPlagMatrixCell(${i}, ${j})"`} title="${_esc(nA)} vs ${_esc(mat.docNames[j])}: ${c.similarityPct}%">${diag ? "—" : `${c.similarityPct}%`}</td>`;
          }).join("")}
        </tr>
      `).join("");

      let pairHtml = `<div style="font-size:12px; color:var(--text-muted); margin-top:10px;">Click any off-diagonal heatmap cell to inspect shared passages &amp; open the pair in Compare 2 Files.</div>`;
      if (PLAG_STATE.selectedMatrixPair) {
        const { a, b } = PLAG_STATE.selectedMatrixPair;
        const cell = mat.cells[a]?.[b];
        if (cell) {
          pairHtml = `
            <div class="plag-mat-detail">
              <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:8px;">
                <div>
                  <strong style="font-size:12.5px; color:var(--primary-deep);">D${a + 1} (${_esc(mat.docNames[a])}) ↔ D${b + 1} (${_esc(mat.docNames[b])})</strong>
                  <div style="font-size:11.5px; color:var(--text-secondary);">Pairwise Similarity: <strong>${cell.similarityPct}%</strong> · Verbatim: ${cell.verbatimPct}% · AI Semantic Hits: ${cell.semanticCount}</div>
                </div>
                <button type="button" class="btn btn-outline btn-sm" onclick="openMatrixPairInCompareTab(${a}, ${b})">↔️ Open in Compare 2 Files</button>
              </div>
              <div style="display:flex; flex-direction:column; gap:8px; max-height:260px; overflow-y:auto;">
                ${cell.sharedPassages.length ? cell.sharedPassages.map(sp => `
                  <div style="background:#fff; border:1px solid var(--border-color); border-radius:8px; padding:8px 10px; font-size:12px;">
                    <div style="display:flex; gap:6px; align-items:center; margin-bottom:4px;">
                      <span class="plag-cls-pill is-${_esc(sp.matchClass)}">${_esc(sp.matchClass)}</span>
                      <span>Lexical ${sp.lexicalPct}%</span>
                      ${sp.semanticScore ? `<span>AI Cosine ${sp.semanticScore.toFixed(2)}</span>` : ""}
                    </div>
                    <div><strong>D${a + 1}:</strong> ${_esc(sp.textA)}</div>
                    <div style="margin-top:3px; color:#475569;"><strong>D${b + 1}:</strong> ${_esc(sp.textB)}</div>
                  </div>
                `).join("") : `<div style="font-size:12px; color:var(--text-muted);">No high-overlap sentences shared between this pair.</div>`}
              </div>
            </div>
          `;
        }
      }

      body.innerHTML = `
        <div style="overflow-x:auto;">
          <table class="plag-mat-table"><thead>${hdr}</thead><tbody>${rows}</tbody></table>
        </div>
        ${pairHtml}
      `;
      return;
    }

    // Tab 4: Live Exclusions & Built-In AI Settings
    const ex = PLAG_STATE.exclusions;
    body.innerHTML = `
      <div class="plag-excl-panel">
        <div style="font-size:12px; color:var(--text-muted); margin-bottom:10px;">All exclusion switches recalculate your Turnitin similarity index <strong>instantaneously without re-scanning</strong>.</div>
        <label class="plag-excl-chk"><input type="checkbox" ${ex.excludeReferences ? "checked" : ""} onchange="updatePlagExclusion('excludeReferences', this.checked)" /> Exclude Bibliography / References section</label>
        <label class="plag-excl-chk"><input type="checkbox" ${ex.excludeQuotes ? "checked" : ""} onchange="updatePlagExclusion('excludeQuotes', this.checked)" /> Exclude Direct Quoted Material ("..." / “...”)</label>
        <label class="plag-excl-chk"><input type="checkbox" ${ex.excludeFormulas ? "checked" : ""} onchange="updatePlagExclusion('excludeFormulas', this.checked)" /> Exclude Equations, LaTeX Math &amp; Chemical Formulas</label>
        <label class="plag-excl-chk"><input type="checkbox" ${ex.excludeMethodsBoilerplate ? "checked" : ""} onchange="updatePlagExclusion('excludeMethodsBoilerplate', this.checked)" /> Exclude Standard DFT / Methods Boilerplate Phrases</label>

        <div class="plag-excl-row">
          <label>Exclude small matches fewer than:</label>
          <select class="form-input" style="width:110px; font-size:12px; padding:4px 6px;" onchange="updatePlagExclusion('minMatchWords', Number(this.value))">
            ${[5, 7, 10, 14].map(n => `<option value="${n}" ${ex.minMatchWords === n ? "selected" : ""}>${n} words</option>`).join("")}
          </select>
        </div>

        <div class="plag-excl-row">
          <label>Exclude trivial sources below:</label>
          <select class="form-input" style="width:110px; font-size:12px; padding:4px 6px;" onchange="updatePlagExclusion('minSourcePct', Number(this.value))">
            <option value="0" ${ex.minSourcePct === 0 ? "selected" : ""}>0% (Show all)</option>
            <option value="1" ${ex.minSourcePct === 1 ? "selected" : ""}>&lt; 1%</option>
            <option value="2" ${ex.minSourcePct === 2 ? "selected" : ""}>&lt; 2%</option>
          </select>
        </div>

        <div class="plag-excl-slider-box">
          <div style="display:flex; justify-content:space-between; font-size:12px; font-weight:700;">
            <span>Built-In AI Semantic Sensitivity</span>
            <span id="plag-sem-thr-val" style="color:#6d28d9;">${Number(ex.semanticThreshold).toFixed(2)}</span>
          </div>
          <input type="range" min="0.70" max="0.90" step="0.01" value="${ex.semanticThreshold}" style="width:100%; accent-color:#7c3aed;"
            oninput="updatePlagExclusion('semanticThreshold', Number(this.value))" />
          <div style="display:flex; justify-content:space-between; font-size:10.5px; color:var(--text-muted);">
            <span>Strict (0.72)</span><span>Balanced (0.76)</span><span>Conservative (0.86)</span>
          </div>
        </div>

        <div style="margin-top:12px; padding-top:10px; border-top:1px solid var(--border-color);">
          <label style="display:block; font-size:12px; font-weight:700; margin-bottom:5px;">Built-In Browser Neural Model (ONNX / Cached)</label>
          <select id="plag-model-select-tab" class="form-input" style="width:100%; font-size:12px;" onchange="setPlagNeuralModel(this.value)">
            <option value="Xenova/all-MiniLM-L6-v2" ${PLAG_STATE.aiStatus.modelId === "Xenova/all-MiniLM-L6-v2" ? "selected" : ""}>Xenova/all-MiniLM-L6-v2 (~23 MB · Fast Default)</option>
            <option value="Xenova/bge-small-en-v1.5" ${PLAG_STATE.aiStatus.modelId === "Xenova/bge-small-en-v1.5" ? "selected" : ""}>Xenova/bge-small-en-v1.5 (~33 MB · High-Precision Academic)</option>
          </select>
        </div>
      </div>
    `;
  }

  // ---------- 8. Side-by-Side Alignment Diff Drawer & Suite Cross-Links ----------

  function jumpToPlagSentence(sentIdx) {
    const el = document.getElementById(`plag-sent-${sentIdx}`);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      openPlagPassageDiff(sentIdx);
    }
  }

  function openPlagPassageDiff(sentIdx) {
    const ms = PLAG_STATE.manuscript;
    const m = PLAG_STATE.report?.sentenceMatches?.[sentIdx];
    const sent = ms?.sentences?.[sentIdx];
    const drawer = document.getElementById("plag-diff-drawer");
    const body = document.getElementById("plag-diff-drawer-body");
    if (!m || !sent || !drawer || !body) return;

    PLAG_STATE.selectedSentenceIdx = sentIdx;
    renderPlagManuscriptViewer();

    // Build word-level highlighted HTML for Manuscript side & Source side from LCS diffOps
    const ops = m.diffOps || [];
    const msDiffHtml = ops.length
      ? ops.filter(o => o.op !== "del").map(o => o.op === "eq" ? `<span class="plag-w-eq">${_esc(o.word)}</span>` : `<span class="plag-w-ins">${_esc(o.word)}</span>`).join(" ")
      : _esc(sent.text);
    const srcDiffHtml = ops.length
      ? ops.filter(o => o.op !== "ins").map(o => o.op === "eq" ? `<span class="plag-w-eq">${_esc(o.word)}</span>` : `<span class="plag-w-del">${_esc(o.word)}</span>`).join(" ")
      : _esc(m.sourcePassage);

    body.innerHTML = `
      <div class="plag-diff-meta-card">
        <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:10px; flex-wrap:wrap;">
          <div>
            <span class="plag-cls-pill is-${_esc(m.matchClass)}">[${m.sourceRank}] ${_esc(m.matchClass.toUpperCase())}</span>
            <span class="plag-chan-badge" style="margin-left:5px;">${_esc(m.sourceChannel)}</span>
            <h4 style="margin:6px 0 3px; font-size:15px; color:var(--text-main);">${_esc(m.sourceTitle)}</h4>
            <div style="font-size:12px; color:var(--text-secondary);">
              ${_esc(m.sourceAuthors || "")}${m.sourceVenue ? ` · <em>${_esc(m.sourceVenue)}</em>` : ""}${m.sourceYear ? ` (${_esc(m.sourceYear)})` : ""}
            </div>
          </div>
          <div style="display:flex; gap:6px; flex-wrap:wrap;">
            ${m.sourceDoi ? `<a class="btn btn-outline btn-sm" href="https://doi.org/${_esc(m.sourceDoi)}" target="_blank" rel="noopener noreferrer">DOI ↗</a>` : (m.sourceUrl ? `<a class="btn btn-outline btn-sm" href="${_esc(m.sourceUrl)}" target="_blank" rel="noopener noreferrer">Open Source ↗</a>` : "")}
            <button type="button" class="btn btn-outline btn-sm" onclick="togglePlagExcludeSource('${_esc(m.sourceId)}'); closePlagDiffDrawer();">🚫 Exclude Source</button>
          </div>
        </div>

        <div class="plag-diff-metrics">
          <div><span>Lexical Overlap</span><strong>${m.lexicalPct}%</strong></div>
          <div><span>Verbatim Chain</span><strong>${m.longestRun} words</strong></div>
          <div><span>Built-In AI Cosine</span><strong style="color:#6d28d9;">${m.semanticScore ? m.semanticScore.toFixed(3) : "—"}</strong></div>
          <div><span>Section</span><strong>${_esc(sent.sectionLabel)}</strong></div>
        </div>
      </div>

      <div class="plag-diff-cols">
        <div class="plag-diff-box">
          <div class="plag-diff-box-hd">📝 Your Manuscript Passage</div>
          <div class="plag-diff-prose">${msDiffHtml}</div>
        </div>
        <div class="plag-diff-box">
          <div class="plag-diff-box-hd">📚 Matched Source Passage</div>
          <div class="plag-diff-prose">${srcDiffHtml}</div>
        </div>
      </div>

      <div class="plag-guidance-box">
        <div style="font-weight:800; font-size:12.8px; color:var(--primary-deep); margin-bottom:4px;">💡 Explainable Originality Guidance</div>
        <div style="font-size:12.5px; color:var(--text-main); margin-bottom:5px;"><strong>Why flagged:</strong> ${_esc(m.guidance?.reason || "")}</div>
        <div style="font-size:12.5px; color:var(--text-secondary);"><strong>Suggested action:</strong> ${_esc(m.guidance?.tip || "")}</div>
      </div>

      ${m.localDocIndex !== null ? `
        <div style="display:flex; justify-content:flex-end;">
          <button type="button" class="btn btn-primary btn-sm" onclick="closePlagDiffDrawer(); openLocalMatchInCompareTab(${m.localDocIndex});">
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
    if (typeof runDocumentComparison === "function") {
      setTimeout(() => runDocumentComparison(), 150);
    }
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
    if (fmt === "print") {
      PlagiarismReportExporter.exportHtmlReport(PLAG_STATE.manuscript, PLAG_STATE.report, { openPrint: true });
    } else if (fmt === "html") {
      PlagiarismReportExporter.exportHtmlReport(PLAG_STATE.manuscript, PLAG_STATE.report, { openPrint: false });
      _toast("📄 Downloaded standalone HTML Originality Report!", "success");
    } else if (fmt === "json") {
      PlagiarismReportExporter.exportJsonSnapshot(PLAG_STATE.manuscript, PLAG_STATE.report, PLAG_STATE.matrix);
      _toast("💾 Saved reloadable JSON audit snapshot!", "success");
    } else if (fmt === "csv") {
      PlagiarismReportExporter.exportCsvReport(PLAG_STATE.manuscript, PLAG_STATE.report);
      _toast("📊 Exported matched passages & sources CSV!", "success");
    }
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
      PLAG_STATE.targetDoc = { name: parsed.manuscript.docName, format: "json", sizeBytes: file.size, text: parsed.manuscript.fullText };
      const ta = document.getElementById("plag-text-input");
      if (ta) ta.value = parsed.manuscript.fullText || "";
      _updateTargetFileBadge();
      renderPlagAuditWorkspace();
      _toast(`📂 Reloaded audit snapshot: ${parsed.manuscript.docName} (${parsed.report.overallSimilarityPct}% similarity).`, "success");
    } catch (err) {
      _toast(`Invalid snapshot JSON: ${err.message}`, "error");
    } finally {
      if (e?.target) e.target.value = "";
    }
  }

  function initPlagiarismStudioV2() {
    if (PLAG_STATE.initialized) return;
    PLAG_STATE.initialized = true;
    const zone = document.getElementById("plag-drop-zone");
    if (zone) {
      zone.addEventListener("dragover", e => { e.preventDefault(); zone.classList.add("drag-over"); });
      zone.addEventListener("dragleave", () => zone.classList.remove("drag-over"));
      zone.addEventListener("drop", e => {
        e.preventDefault();
        zone.classList.remove("drag-over");
        if (e.dataTransfer?.files?.length) handlePlagTargetFileUpload({ target: { files: e.dataTransfer.files } });
      });
    }
    const locZone = document.getElementById("plag-local-drop-zone");
    if (locZone) {
      locZone.addEventListener("dragover", e => { e.preventDefault(); locZone.classList.add("drag-over"); });
      locZone.addEventListener("dragleave", () => locZone.classList.remove("drag-over"));
      locZone.addEventListener("drop", e => {
        e.preventDefault();
        locZone.classList.remove("drag-over");
        if (e.dataTransfer?.files?.length) handlePlagLocalCorpusUpload({ target: { files: e.dataTransfer.files } });
      });
    }
    renderLocalCorpusChips();
    _updateAiPill({});
  }

  // Expose globals
  global.preloadBuiltInPlagAI = preloadBuiltInPlagAI;
  global.setPlagNeuralModel = setPlagNeuralModel;
  global.cancelPlagiarismAudit = cancelPlagiarismAudit;
  global.handlePlagTargetFileUpload = handlePlagTargetFileUpload;
  global.handlePlagLocalCorpusUpload = handlePlagLocalCorpusUpload;
  global.removeLocalCorpusDoc = removeLocalCorpusDoc;
  global.clearLocalCorpusDocs = clearLocalCorpusDocs;
  global.loadScientificPlagDemo = loadScientificPlagDemo;
  global.runPlagiarismAuditV2 = runPlagiarismAuditV2;
  global.runPlagiarismBatchMatrix = runPlagiarismBatchMatrix;
  global.updatePlagExclusion = updatePlagExclusion;
  global.togglePlagExcludeSource = togglePlagExcludeSource;
  global.switchPlagInspectorTab = switchPlagInspectorTab;
  global.setPlagMatchFilter = setPlagMatchFilter;
  global.jumpToPlagSentence = jumpToPlagSentence;
  global.openPlagPassageDiff = openPlagPassageDiff;
  global.closePlagDiffDrawer = closePlagDiffDrawer;
  global.selectPlagMatrixCell = selectPlagMatrixCell;
  global.sendManuscriptToJournalFinder = sendManuscriptToJournalFinder;
  global.openLocalMatchInCompareTab = openLocalMatchInCompareTab;
  global.openMatrixPairInCompareTab = openMatrixPairInCompareTab;
  global.exportPlagReportAction = exportPlagReportAction;
  global.importPlagJsonSnapshot = importPlagJsonSnapshot;
  global.initPlagiarismStudioV2 = initPlagiarismStudioV2;

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initPlagiarismStudioV2, { once: true });
  } else {
    setTimeout(initPlagiarismStudioV2, 60);
  }
})(typeof window !== "undefined" ? window : globalThis);
