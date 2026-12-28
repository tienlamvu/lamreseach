// ============================================================================
// Pro Compare 2 Files Studio — Dual-Mode Track Changes & Rebuttal UI (v377)
// Phase 1: Mode A Manuscript Track Changes (Multi-Format Extraction +
//   Non-Blocking Web Worker Structural Alignment + Moved-Block Detection +
//   Numerical/Citation/Table Audit + Side-by-Side / Inline / Simple Markup Views +
//   Keyboard Change Navigation + Right-Hand Inspector & Changelog Generator)
// Phase 2 Ready: Mode B Peer-Review Rebuttal Audit + Merge + .docx/.html Exports
// ============================================================================

(function (global) {
  "use strict";

  const DIFF_STATE = {
    activeMode: "modeA",          // "modeA" (Track Changes) | "modeB" (Phase 2 Rebuttal Audit)
    worker: null,
    runSeq: 0,
    running: false,
    docA: null,
    docB: null,
    rawTextA: "",
    rawTextB: "",
    resultA: null,
    viewMode: "split",            // "split" | "inline" | "simple"
    inspectorTab: "changes",      // "changes" | "numbers" | "summary"
    collapseUnchanged: false,
    syncScroll: true,
    activeChangeIdx: -1,          // 0-based index into resultA.changesIndex
    expandedSimpleRowIds: new Set(),
    cleanViewRowIds: new Set(),   // Per-row toggle: clean uninterrupted Original/Revised vs Inline Word Diff
    options: {
      granularity: "word",        // "word" | "sentence" | "char"
      pairingMode: "balanced",    // "strict" | "balanced" | "deep"
      manualPairs: [],            // Array<{ idA, idB }> user-forced "Compare as Same Paragraph" overrides
      ignoreWhitespace: true,
      ignorePdfHeaders: true,
      ignoreCase: false,
      ignorePunctuation: false,
      ignoreReferences: false,
      ignoreLatexComments: true,
      detectMoves: true
    },
    initialized: false
  };
  global.DIFF_STUDIO_STATE = DIFF_STATE;

  function _esc(s) {
    if (typeof escapeHtml === "function") return escapeHtml(s ?? "");
    return String(s ?? "")
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  function _toast(msg, kind = "info") {
    if (typeof showToast === "function") showToast(msg, kind);
  }

  // ---------- 1. Non-Blocking Web Worker Management ----------

  function _ensureWorker() {
    if (DIFF_STATE.worker) return DIFF_STATE.worker;
    const w = new Worker("diff_engine_worker.js?v=379");
    w.onmessage = (ev) => {
      const msg = ev.data || {};
      if (msg.type === "DIFF_MODE_A_RESULT") {
        if (msg.runId !== DIFF_STATE.runSeq) return;
        DIFF_STATE.running = false;
        DIFF_STATE.resultA = msg.result;
        DIFF_STATE.activeChangeIdx = msg.result?.changesIndex?.length ? 0 : -1;
        DIFF_STATE.expandedSimpleRowIds.clear();
        DIFF_STATE.cleanViewRowIds.clear();
        _setRunningUI(false);
        renderModeAResults();
        return;
      }
      if (msg.type === "ERROR") {
        if (msg.runId !== DIFF_STATE.runSeq) return;
        DIFF_STATE.running = false;
        _setRunningUI(false);
        _toast(`Comparison error: ${msg.error}`, "error");
      }
    };
    w.onerror = (err) => {
      DIFF_STATE.running = false;
      _setRunningUI(false);
      console.error("[DiffEngineWorker]", err);
      _toast("Web Worker encountered an error during comparison.", "error");
    };
    DIFF_STATE.worker = w;
    return w;
  }

  function _setRunningUI(isRunning) {
    const btn = document.getElementById("btn-run-diff");
    const pill = document.getElementById("diff-worker-status-pill");
    if (btn) {
      btn.disabled = isRunning;
      btn.innerHTML = isRunning
        ? "⏳ Comparing in Web Worker…"
        : "⚡ Compare Documents &amp; Track Changes";
    }
    if (pill) {
      pill.className = `plag-ai-pill ${isRunning ? "is-loading" : "is-ready"}`;
      pill.innerHTML = `<span class="plag-ai-dot"></span><span>${isRunning ? "Diff Engine Worker: Computing…" : (DIFF_STATE.resultA ? `Diff Engine Worker: Ready (${DIFF_STATE.resultA.elapsedMs} ms)` : "Diff Engine Worker: Ready (100% Client-Side)")}</span>`;
    }
  }

  // ---------- 2. Initialization, Drag-and-Drop & Keyboard Shortcuts ----------

  function initDiffStudio() {
    if (DIFF_STATE.initialized) return;
    DIFF_STATE.initialized = true;

    ["A", "B"].forEach(side => {
      const zone = document.getElementById(`diff-drop-${side.toLowerCase()}`);
      if (!zone) return;
      ["dragenter", "dragover"].forEach(ev => {
        zone.addEventListener(ev, (e) => { e.preventDefault(); e.stopPropagation(); zone.classList.add("drag-over"); });
      });
      ["dragleave", "drop"].forEach(ev => {
        zone.addEventListener(ev, (e) => { e.preventDefault(); e.stopPropagation(); zone.classList.remove("drag-over"); });
      });
      zone.addEventListener("drop", (e) => {
        const f = e.dataTransfer?.files?.[0];
        if (f) handleDiffFileUpload(side, { target: { files: [f] } });
      });
    });

    // Keyboard navigation (J / K or ArrowDown / ArrowUp) when Compare 2 Files panel is visible
    document.addEventListener("keydown", (e) => {
      const panel = document.getElementById("manuscript-diff-panel");
      if (!panel || panel.style.display === "none") return;
      if (DIFF_STATE.activeMode !== "modeA" || !DIFF_STATE.resultA?.changesIndex?.length) return;
      const tag = (document.activeElement?.tagName || "").toUpperCase();
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || document.activeElement?.isContentEditable) return;
      if (e.key === "j" || e.key === "J" || (e.key === "ArrowDown" && e.altKey)) {
        e.preventDefault();
        navigateChange(1);
      } else if (e.key === "k" || e.key === "K" || (e.key === "ArrowUp" && e.altKey)) {
        e.preventDefault();
        navigateChange(-1);
      }
    });

    _renderFileMetaBadges("A");
    _renderFileMetaBadges("B");
  }

  function switchCompareWorkspaceMode(mode) {
    initDiffStudio();
    DIFF_STATE.activeMode = mode === "modeB" ? "modeB" : "modeA";
    document.querySelectorAll(".cmp-mode-btn").forEach(b => {
      b.classList.toggle("active", b.dataset.cmpmode === DIFF_STATE.activeMode);
    });
    const mA = document.getElementById("cmp-mode-a-workspace");
    const mB = document.getElementById("cmp-mode-b-workspace");
    if (mA) mA.style.display = DIFF_STATE.activeMode === "modeA" ? "block" : "none";
    if (mB) mB.style.display = DIFF_STATE.activeMode === "modeB" ? "block" : "none";
  }

  // ---------- 3. Multi-Format File Ingestion, Paste Sync, Swap & Samples ----------

  async function handleDiffFileUpload(side, e) {
    initDiffStudio();
    const file = e?.target?.files?.[0];
    if (!file) return;
    const s = side.toUpperCase();
    try {
      _toast(`Extracting structured sections, math & tables from ${file.name}…`, "info");
      const structured = await DiffDocExtractor.extractFileStructured(file);
      DIFF_STATE.options.manualPairs = [];
      if (s === "A") {
        DIFF_STATE.docA = structured;
        DIFF_STATE.rawTextA = structured.plainText;
        const ta = document.getElementById("diff-text-a");
        if (ta) ta.value = structured.plainText;
      } else {
        DIFF_STATE.docB = structured;
        DIFF_STATE.rawTextB = structured.plainText;
        const ta = document.getElementById("diff-text-b");
        if (ta) ta.value = structured.plainText;
      }
      _renderFileMetaBadges(s);
      _toast(`✅ Loaded ${structured.fileName} (${structured.format.toUpperCase()} · ${structured.wordCount.toLocaleString()} words, ${structured.tableCount} tables)`, "success");
      if (DIFF_STATE.docA && DIFF_STATE.docB) {
        runModeAComparison();
      }
    } catch (err) {
      _toast(`Could not extract ${file.name}: ${err.message}`, "error");
    } finally {
      if (e?.target) e.target.value = "";
    }
  }

  function onDiffTextareaInput(side) {
    const s = side.toUpperCase();
    const ta = document.getElementById(`diff-text-${s.toLowerCase()}`);
    const val = ta ? ta.value : "";
    const detectFmt = /\\begin\{document\}|\\section\*?\{/.test(val) ? "tex" : "txt";
    const doc = val.trim()
      ? DiffDocExtractor.buildStructuredDocumentFromText(val, {
          fileName: s === "A" ? "Original Draft (Pasted)" : "Revised Draft (Pasted)",
          format: detectFmt
        })
      : null;
    if (s === "A") { DIFF_STATE.docA = doc; DIFF_STATE.rawTextA = val; }
    else { DIFF_STATE.docB = doc; DIFF_STATE.rawTextB = val; }
    _renderFileMetaBadges(s);
  }

  function _renderFileMetaBadges(side) {
    const s = side.toUpperCase();
    const doc = s === "A" ? DIFF_STATE.docA : DIFF_STATE.docB;
    const titleEl = document.getElementById(`diff-title-${s.toLowerCase()}`);
    const subEl = document.getElementById(`diff-sub-${s.toLowerCase()}`);
    const metaEl = document.getElementById(`diff-meta-${s.toLowerCase()}`);

    if (!doc) {
      if (titleEl) titleEl.textContent = s === "A" ? "Document A: Original Draft" : "Document B: Revised Draft";
      if (subEl) subEl.textContent = "Drop .docx, .pdf, .tex, .md, .txt, .html, .csv/.tsv — or click to browse";
      if (metaEl) metaEl.innerHTML = "";
      return;
    }

    if (titleEl) titleEl.textContent = `${s === "A" ? "📄" : "📝"} ${doc.fileName}`;
    if (subEl) subEl.textContent = "Loaded & structurally parsed — drop another file to replace";
    if (metaEl) {
      metaEl.innerHTML = `
        <span class="cmp-meta-chip is-fmt">${_esc(doc.format.toUpperCase())}</span>
        <span class="cmp-meta-chip">${doc.wordCount.toLocaleString()} words</span>
        <span class="cmp-meta-chip">${doc.sectionCount} section${doc.sectionCount === 1 ? "" : "s"}</span>
        <span class="cmp-meta-chip">${doc.paragraphCount} paragraphs</span>
        <span class="cmp-meta-chip">${doc.tableCount} table${doc.tableCount === 1 ? "" : "s"}</span>
        ${doc.pageCount ? `<span class="cmp-meta-chip">${doc.pageCount} pages</span>` : ""}
        ${doc.mathRunsRecovered > 0 ? `<span class="cmp-meta-chip is-math">∑ ${doc.mathRunsRecovered} math expr</span>` : ""}
      `;
    }
  }

  function swapDocumentsAB() {
    DIFF_STATE.options.manualPairs = [];
    const tmpDoc = DIFF_STATE.docA;
    const tmpRaw = DIFF_STATE.rawTextA;
    DIFF_STATE.docA = DIFF_STATE.docB;
    DIFF_STATE.rawTextA = DIFF_STATE.rawTextB;
    DIFF_STATE.docB = tmpDoc;
    DIFF_STATE.rawTextB = tmpRaw;

    const taA = document.getElementById("diff-text-a");
    const taB = document.getElementById("diff-text-b");
    if (taA) taA.value = DIFF_STATE.rawTextA;
    if (taB) taB.value = DIFF_STATE.rawTextB;
    _renderFileMetaBadges("A");
    _renderFileMetaBadges("B");
    _toast("⇄ Swapped Document A and Document B.", "info");
    if (DIFF_STATE.docA && DIFF_STATE.docB) runModeAComparison();
  }

  function clearDiffDocuments() {
    DIFF_STATE.options.manualPairs = [];
    DIFF_STATE.docA = null;
    DIFF_STATE.docB = null;
    DIFF_STATE.rawTextA = "";
    DIFF_STATE.rawTextB = "";
    DIFF_STATE.resultA = null;
    DIFF_STATE.activeChangeIdx = -1;
    const taA = document.getElementById("diff-text-a");
    const taB = document.getElementById("diff-text-b");
    if (taA) taA.value = "";
    if (taB) taB.value = "";
    _renderFileMetaBadges("A");
    _renderFileMetaBadges("B");
    const resCard = document.getElementById("diff-results-card");
    if (resCard) resCard.style.display = "none";
    _setRunningUI(false);
  }

  function loadSampleDiffPreset(presetId = 1) {
    initDiffStudio();
    switchCompareWorkspaceMode("modeA");
    DIFF_STATE.options.manualPairs = [];
    let rawA = "", rawB = "", nameA = "", nameB = "", fmtA = "md", fmtB = "md";

    if (presetId === 2) {
      // Cross-format sample: LaTeX (.tex) Original vs Revised Plain/Markdown
      nameA = "BNT_Perovskite_Original.tex";
      nameB = "BNT_Perovskite_Revised.md";
      fmtA = "tex";
      fmtB = "md";
      rawA = `\\documentclass{article}
\\title{Oxygen Vacancy Migration and Ferroelectric Switching in Bi0.5Na0.5TiO3 Thin Films}
\\begin{document}
% Internal author note: check k-mesh convergence before final submission
\\begin{abstract}
Lead-free Bi0.5Na0.5TiO3 (BNT) perovskite films exhibit strong polarization switching, but oxygen vacancies pin domain walls. Using DFT calculations with a 480 eV cutoff, we compute an activation barrier of 160 meV and a coercive field of 54 kV/cm \\cite{smith2021}.
\\end{abstract}
\\section{Computational Methods}
Plane-wave DFT calculations were performed in VASP using GGA-PBE and a 4x4x4 Monkhorst-Pack grid \\cite{kresse1996}.
\\section{Results and Discussion}
Oxygen vacancies segregate at 180-degree domain walls, lowering the switching barrier to 160 meV.
\\begin{tabular}{lcc}
Configuration & Barrier (meV) & Coercive Field (kV/cm) \\\\
\\hline
Pristine BNT & 245 & 68 \\\\
V_O at Domain Wall & 160 & 54 \\\\
\\end{tabular}
\\end{document}`;
      rawB = `# Oxygen Vacancy Migration and Reversible Ferroelectric Switching in Bi0.5Na0.5TiO3 Thin Films

## Abstract
Lead-free Bi0.5Na0.5TiO3 (BNT) epitaxial perovskite films exhibit reversible polarization switching, yet intrinsic oxygen vacancies pin domain walls during cycling. Using first-principles DFT and CI-NEB calculations with a 520 eV cutoff, we compute a migration activation barrier of 185 meV and a reduced coercive field of 42 kV/cm \\cite{smith2021,lee2024}.

## Computational Methods
Plane-wave DFT calculations were performed in VASP using GGA-PBEsol and a denser 6x6x6 Monkhorst-Pack k-point grid \\cite{kresse1996,perdew2008}.

## Results and Discussion
Oxygen vacancies preferentially segregate at 180-degree domain walls, lowering the polarization switching barrier to 185 meV while maintaining structural stability across 10^5 switching cycles.

| Configuration | Barrier (meV) | Coercive Field (kV/cm) |
| --- | --- | --- |
| Pristine BNT | 245 | 68 |
| V_O at Domain Wall | 185 | 42 |
| Ta-doped BNT | 142 | 35 |`;
    } else {
      // Rich Scientific Revision Sample testing EVERY Mode A edge case:
      // 1) Moved paragraph across sections (Intro -> Results & Discussion)
      // 2) Numerical/unit changes (160 meV -> 185 meV, 480 eV -> 520 eV, ±0.85 V/Å -> ±1.0 V/Å, 0.38 µB -> 0.42 µB)
      // 3) Citation additions/removals ([11] removed, [14], [15] added)
      // 4) Structured Table cell-by-cell edits & new row
      nameA = "Janus_MoSSe_Original_v1.docx";
      nameB = "Janus_MoSSe_Revised_v2.docx";
      fmtA = "md";
      fmtB = "md";
      rawA = `# Electrically Tunable Stoner Magnetism and Valley Hall Transport in Monolayer Janus MoSSe

## Abstract
Electrical control of magnetism and valley polarization in two-dimensional non-magnetic semiconductors is highly desirable for low-power spintronics. Using first-principles density functional theory (DFT) calculations with spin-orbit coupling (SOC), we show that a perpendicular electric field of ±0.85 V/Å induces a Stark shift that closes the bandgap in monolayer Janus MoSSe. At the insulator-to-metal threshold, a van Hove singularity triggers itinerant ferromagnetism with a magnetic moment of 0.38 µB per formula unit and a valley splitting of 160 meV at the K/K' points [1,2].

## 1. Introduction
Two-dimensional transition metal dichalcogenides (TMDs) such as MoS2 and WS2 exhibit coupled spin-valley locking due to broken inversion symmetry and strong spin-orbit coupling [1]. However, inducing switchable ferromagnetism in pristine non-magnetic monolayers without magnetic doping remains an open challenge [3].

Importantly, the broken out-of-plane mirror symmetry of Janus MoSSe creates an intrinsic vertical dipole moment of 0.74 eV that couples linearly to external gate electric fields, enabling reversible electrostatic modulation of both Rashba splitting and Berry curvature across the hexagonal Brillouin zone [4,5].

## 2. Computational Methods
All first-principles calculations were carried out in CASTEP using norm-conserving pseudopotentials with the GGA-PBE functional, a plane-wave kinetic energy cutoff of 480 eV, and a 12x12x1 Monkhorst-Pack k-point grid [11]. A 20 Å vacuum slab was applied along the c-axis to prevent periodic image interactions.

## 3. Results and Discussion
Fig. 1 shows the relaxed monolayer geometry and electrostatic potential step of Janus MoSSe. Applying a vertical electric field of ±0.85 V/Å pulls the nearly free-electron (NFE) conduction state across the Fermi level, triggering Stoner ferromagnetism with an exchange energy gain of 11.4 meV/f.u. and a magnetic moment of 0.38 µB.

At the K and K' valleys, broken time-reversal symmetry lifts the valley degeneracy by 160 meV and yields contrasting Berry curvature peaks of +41.2 Å² and -38.6 Å² (Table 1).

| Field Ez (V/Å) | Bandgap (eV) | Magnetic Moment (µB) | Valley Splitting (meV) | Berry Curvature Ωz (Å²) |
| --- | --- | --- | --- | --- |
| 0.00 | 1.54 | 0.00 | 0 | +28.4 |
| 0.50 | 0.72 | 0.00 | 0 | +34.1 |
| 0.85 | 0.00 | 0.38 | 160 | +41.2 |

## 4. Conclusions
Our calculations demonstrate all-electrical Stoner ferromagnetism and tunable valley Hall transport in pristine Janus MoSSe monolayers, opening pathways toward voltage-controlled spintronic memory.

## References
[1] A.-Y. Lu et al., Nature Nanotechnology 12, 744 (2017).
[2] J. Zhang et al., ACS Nano 11, 8192 (2017).
[11] M. D. Segall et al., J. Phys.: Condens. Matter 14, 2717 (2002).`;

      rawB = `# Electrically Tunable Stoner Magnetism and Anomalous Valley Hall Transport in Monolayer Janus MoSSe

## Abstract
Electrical control of magnetism and valley polarization in two-dimensional non-magnetic semiconductors is highly desirable for ultra-low-power spintronic and valleytronic logic devices. Using first-principles density functional theory (DFT) calculations with relativistic spin-orbit coupling (SOC) and Wannier90 interpolation, we show that a perpendicular electric field of ±1.0 V/Å induces a giant Stark shift that drives a nearly free-electron (NFE) band across the Fermi level in monolayer Janus MoSSe. At the insulator-to-metal threshold, a sharp van Hove singularity satisfies the Stoner criterion, stabilizing itinerant ferromagnetism with a magnetic moment of 0.42 µB per formula unit and a giant valley splitting of 185 meV at the K/K' points [1,2,14].

## 1. Introduction
Two-dimensional transition metal dichalcogenides (TMDs) such as MoS2, WS2, and WSe2 exhibit coupled spin-valley locking due to broken spatial inversion symmetry and strong spin-orbit coupling [1]. However, inducing nonvolatile, gate-switchable ferromagnetism in pristine non-magnetic monolayers without magnetic doping or substrate proximity remains a central challenge [3,14].

## 2. Computational Methods
All first-principles calculations were carried out in CASTEP and cross-validated in VASP using relativistic norm-conserving pseudopotentials with the GGA-PBE functional plus Grimme DFT-D3 dispersion corrections, a plane-wave kinetic energy cutoff of 520 eV, and a dense 18x18x1 Monkhorst-Pack k-point grid [14,15]. A 25 Å vacuum slab with explicit dipole correction was applied along the c-axis to eliminate spurious periodic image interactions. Thermal stability at 300 K was confirmed via 10 ps ab-initio molecular dynamics (AIMD) trajectories.

## 3. Results and Discussion
Importantly, the broken out-of-plane mirror symmetry of Janus MoSSe creates an intrinsic vertical dipole moment of 0.74 eV that couples linearly to external gate electric fields, enabling reversible electrostatic modulation of both Rashba splitting and Berry curvature across the hexagonal Brillouin zone [4,5].

Fig. 1 shows the relaxed monolayer geometry and electrostatic potential step of Janus MoSSe. Applying a vertical electric field of ±1.0 V/Å pulls the nearly free-electron (NFE) conduction state across the Fermi level, triggering Stoner ferromagnetism with an exchange energy gain of 14.2 meV/f.u. and a magnetic moment of 0.42 µB.

At the K and K' valleys, broken time-reversal symmetry lifts the valley degeneracy by 185 meV and yields contrasting Berry curvature peaks of +46.4 Å² and -41.8 Å² (Table 1), driving a measurable anomalous valley Hall conductivity.

| Field Ez (V/Å) | Bandgap (eV) | Magnetic Moment (µB) | Valley Splitting (meV) | Berry Curvature Ωz (Å²) |
| --- | --- | --- | --- | --- |
| 0.00 | 1.54 | 0.00 | 0 | +28.4 |
| 0.50 | 0.72 | 0.00 | 0 | +34.1 |
| 0.85 | 0.14 | 0.00 | 0 | +37.8 |
| 1.00 | 0.00 | 0.42 | 185 | +46.4 |

## 4. Conclusions
Our relativistic first-principles and AIMD calculations establish an all-electrical pathway to Stoner ferromagnetism and tunable anomalous valley Hall transport in pristine Janus MoSSe monolayers, opening realistic routes toward voltage-controlled spintronic memory.

## References
[1] A.-Y. Lu et al., Nature Nanotechnology 12, 744 (2017).
[2] J. Zhang et al., ACS Nano 11, 8192 (2017).
[14] W. Zhou et al., Phys. Rev. B 104, 125410 (2021).
[15] Y. Kim et al., ACS Nano 18, 5210 (2024).`;
    }

    DIFF_STATE.rawTextA = rawA;
    DIFF_STATE.rawTextB = rawB;
    DIFF_STATE.docA = DiffDocExtractor.buildStructuredDocumentFromText(rawA, { fileName: nameA, format: fmtA });
    DIFF_STATE.docB = DiffDocExtractor.buildStructuredDocumentFromText(rawB, { fileName: nameB, format: fmtB });

    const taA = document.getElementById("diff-text-a");
    const taB = document.getElementById("diff-text-b");
    if (taA) taA.value = rawA;
    if (taB) taB.value = rawB;

    _renderFileMetaBadges("A");
    _renderFileMetaBadges("B");
    _toast(`Loaded sample: ${nameA} vs ${nameB}. Running structural Track Changes…`, "success");
    runModeAComparison();
  }

  // ---------- 4. Live Ignore Controls, Granularity & Worker Dispatch ----------

  function setDiffGranularity(gran) {
    DIFF_STATE.options.granularity = gran || "word";
    document.querySelectorAll("[data-diffgran]").forEach(b => {
      b.classList.toggle("active", b.dataset.diffgran === DIFF_STATE.options.granularity);
    });
    if (DIFF_STATE.docA && DIFF_STATE.docB) runModeAComparison();
  }

  function setPairingMode(mode) {
    DIFF_STATE.options.pairingMode = mode || "balanced";
    document.querySelectorAll("[data-cmppair]").forEach(b => {
      b.classList.toggle("active", b.dataset.cmppair === DIFF_STATE.options.pairingMode);
    });
    if (DIFF_STATE.docA && DIFF_STATE.docB) runModeAComparison();
  }

  function manualPairBlocks(idA, idB) {
    if (!idA || !idB) return;
    DIFF_STATE.options.manualPairs = (DIFF_STATE.options.manualPairs || []).filter(p => p.idA !== idA && p.idB !== idB);
    DIFF_STATE.options.manualPairs.push({ idA, idB });
    _toast("⇄ Paired paragraphs — computing intra-paragraph Track Changes…", "info");
    runModeAComparison();
  }

  function removeManualPair(idA, idB) {
    DIFF_STATE.options.manualPairs = (DIFF_STATE.options.manualPairs || []).filter(p => !(p.idA === idA && p.idB === idB));
    runModeAComparison();
  }

  function toggleRowCleanView(rowId) {
    if (DIFF_STATE.cleanViewRowIds.has(rowId)) DIFF_STATE.cleanViewRowIds.delete(rowId);
    else DIFF_STATE.cleanViewRowIds.add(rowId);
    renderModeAViewBody();
  }

  function toggleDiffOption(optKey, checked) {
    DIFF_STATE.options[optKey] = Boolean(checked);
    if (DIFF_STATE.docA && DIFF_STATE.docB) runModeAComparison();
  }

  function runModeAComparison() {
    initDiffStudio();
    // Ensure pasted text is parsed if user typed without file upload
    if (!DIFF_STATE.docA) {
      const taA = document.getElementById("diff-text-a");
      if (taA && taA.value.trim()) onDiffTextareaInput("A");
    }
    if (!DIFF_STATE.docB) {
      const taB = document.getElementById("diff-text-b");
      if (taB && taB.value.trim()) onDiffTextareaInput("B");
    }
    if (!DIFF_STATE.docA || !DIFF_STATE.docB) {
      _toast("Upload or paste both Document A (Original) and Document B (Revised) — or load a Sample Revision.", "warn");
      return;
    }

    const runId = ++DIFF_STATE.runSeq;
    DIFF_STATE.running = true;
    _setRunningUI(true);

    const w = _ensureWorker();
    w.postMessage({
      type: "DIFF_MODE_A",
      runId,
      docA: DIFF_STATE.docA,
      docB: DIFF_STATE.docB,
      options: { ...DIFF_STATE.options }
    });
  }

  // ---------- 5. Render Executive Scorecard, Views & Right-Hand Inspector ----------

  function setModeAView(mode) {
    DIFF_STATE.viewMode = mode || "split";
    document.querySelectorAll("[data-cmpview]").forEach(b => {
      b.classList.toggle("active", b.dataset.cmpview === DIFF_STATE.viewMode);
    });
    renderModeAViewBody();
  }

  function toggleCollapseUnchanged(checked) {
    DIFF_STATE.collapseUnchanged = Boolean(checked);
    renderModeAViewBody();
  }

  function toggleSyncScroll(checked) {
    DIFF_STATE.syncScroll = Boolean(checked);
  }

  function setInspectorTab(tab) {
    DIFF_STATE.inspectorTab = tab || "changes";
    document.querySelectorAll("[data-insptab]").forEach(b => {
      b.classList.toggle("active", b.dataset.insptab === DIFF_STATE.inspectorTab);
    });
    renderModeAInspector();
  }

  function renderModeAResults() {
    const res = DIFF_STATE.resultA;
    const card = document.getElementById("diff-results-card");
    if (!res || !card) return;
    card.style.display = "block";

    const st = res.stats;
    const subEl = document.getElementById("diff-heading-sub");
    if (subEl) {
      subEl.textContent = `${DIFF_STATE.docA?.fileName || "Document A"} (${st.wordsA.toLocaleString()}w)  →  ${DIFF_STATE.docB?.fileName || "Document B"} (${st.wordsB.toLocaleString()}w) · Computed in ${res.elapsedMs} ms`;
    }

    const setT = (id, v) => { const e = document.getElementById(id); if (e) e.textContent = v; };
    setT("diff-kpi-sim", `${st.similarityPct}%`);
    const deltaSign = st.netWordDelta > 0 ? "+" : "";
    setT("diff-kpi-net", `${deltaSign}${st.netWordDelta}`);
    setT("diff-kpi-added", `+${st.wordsAdded}`);
    setT("diff-kpi-deleted", `−${st.wordsDeleted}`);
    setT("diff-kpi-modified", `${st.replaceCount}`);
    setT("diff-kpi-moved", `${st.movedCount}`);
    setT("diff-kpi-num-tbl", `${st.numericalEditsCount + st.tableEditsCount}`);

    _updateNavCounter();
    renderModeAViewBody();
    renderModeAInspector();
  }

  function _updateNavCounter() {
    const el = document.getElementById("cmp-nav-counter");
    const total = DIFF_STATE.resultA?.changesIndex?.length || 0;
    if (!el) return;
    el.textContent = total ? `${DIFF_STATE.activeChangeIdx + 1} / ${total}` : "0 / 0";
  }

  function navigateChange(delta) {
    const idxList = DIFF_STATE.resultA?.changesIndex || [];
    if (!idxList.length) return;
    DIFF_STATE.activeChangeIdx = (DIFF_STATE.activeChangeIdx + delta + idxList.length) % idxList.length;
    _updateNavCounter();
    const target = idxList[DIFF_STATE.activeChangeIdx];
    if (target) jumpToDiffRow(target.rowId);
  }

  function jumpToDiffRow(rowId) {
    const idxList = DIFF_STATE.resultA?.changesIndex || [];
    const foundIdx = idxList.findIndex(c => c.rowId === rowId);
    if (foundIdx >= 0) {
      DIFF_STATE.activeChangeIdx = foundIdx;
      _updateNavCounter();
    }
    // Highlight inspector item
    document.querySelectorAll(".cmp-chg-item.is-active").forEach(el => el.classList.remove("is-active"));
    const inspItem = document.querySelector(`.cmp-chg-item[data-rowid="${rowId}"]`);
    if (inspItem) inspItem.classList.add("is-active");

    // Scroll target row in active view into center and flash highlight
    const targetEl = document.querySelector(`#cmp-main-diff-viewport [data-rowid="${rowId}"]`);
    if (targetEl) {
      targetEl.scrollIntoView({ behavior: "smooth", block: "center" });
      targetEl.classList.remove("cmp-flash-pulse");
      void targetEl.offsetWidth;
      targetEl.classList.add("cmp-flash-pulse");
    }
  }

  function toggleSimpleRowDetails(rowId) {
    if (DIFF_STATE.expandedSimpleRowIds.has(rowId)) DIFF_STATE.expandedSimpleRowIds.delete(rowId);
    else DIFF_STATE.expandedSimpleRowIds.add(rowId);
    renderModeAViewBody();
  }

  function _renderOpsHtml(ops, mode = "inline") {
    return (ops || []).map(o => {
      if (o.op === "equal") return _esc(o.text);
      if (o.op === "delete") {
        if (mode === "rightOnly") return "";
        return `<del class="cmp-del">${_esc(o.text)}</del>`;
      }
      if (o.op === "insert") {
        if (mode === "leftOnly") return "";
        return `<ins class="cmp-ins">${_esc(o.text)}</ins>`;
      }
      if (o.op === "moved_from") return `<span class="cmp-moved-del">${_esc(o.text)}</span>`;
      return _esc(o.text);
    }).join("");
  }

  function _renderTableDiffHtml(tableDiff, tableIndex, side = "inline") {
    if (!tableDiff || !tableDiff.rows?.length) return "";
    const rowsHtml = tableDiff.rows.map((r, rIdx) => {
      const tag = rIdx === 0 ? "th" : "td";
      const cells = r.map(cell => {
        if (cell.status === "equal") return `<${tag}>${_esc(cell.b)}</${tag}>`;
        if (cell.status === "insert") {
          if (side === "left") return `<${tag} class="cmp-cell-empty">—</${tag}>`;
          return `<${tag} class="cmp-cell-ins"><ins class="cmp-ins">${_esc(cell.b)}</ins></${tag}>`;
        }
        if (cell.status === "delete") {
          if (side === "right") return `<${tag} class="cmp-cell-empty">—</${tag}>`;
          return `<${tag} class="cmp-cell-del"><del class="cmp-del">${_esc(cell.a)}</del></${tag}>`;
        }
        // replace
        if (side === "left") return `<${tag} class="cmp-cell-del"><del class="cmp-del">${_esc(cell.a)}</del></${tag}>`;
        if (side === "right") return `<${tag} class="cmp-cell-ins"><ins class="cmp-ins">${_esc(cell.b)}</ins></${tag}>`;
        return `<${tag} class="cmp-cell-mod"><del class="cmp-del">${_esc(cell.a)}</del> → <ins class="cmp-ins">${_esc(cell.b)}</ins></${tag}>`;
      }).join("");
      return `<tr>${cells}</tr>`;
    }).join("");

    return `
      <div class="cmp-tbl-wrap">
        <div class="cmp-tbl-cap">Table ${tableIndex || 1}${tableDiff.hasChanges ? ` · ${tableDiff.modifiedCells} edited, ${tableDiff.addedCells} added, ${tableDiff.deletedCells} deleted cell(s)` : " · Unchanged"}</div>
        <table class="cmp-diff-table"><tbody>${rowsHtml}</tbody></table>
      </div>
    `;
  }

  function renderModeAViewBody() {
    const host = document.getElementById("cmp-main-diff-viewport");
    const res = DIFF_STATE.resultA;
    if (!host || !res) return;

    let visibleRows = res.rows;
    let collapsedCount = 0;
    if (DIFF_STATE.collapseUnchanged) {
      visibleRows = res.rows.filter(r => r.status !== "equal" || r.blockType === "heading");
      collapsedCount = res.rows.length - visibleRows.length;
    }

    if (!visibleRows.length) {
      host.innerHTML = `<div style="text-align:center; padding:34px; color:#15803d; font-weight:700;">✅ Documents are identical under your active comparison settings!</div>`;
      return;
    }

    const collapseBanner = collapsedCount > 0
      ? `<div class="cmp-collapsed-bar">🙈 Hiding <strong>${collapsedCount}</strong> unchanged paragraph(s) · <button type="button" class="castep-link-btn" onclick="document.getElementById('cmp-chk-collapse').checked=false; DiffStudio.toggleCollapseUnchanged(false)">Show all paragraphs</button></div>`
      : "";

    if (DIFF_STATE.viewMode === "split") {
      const rowsHtml = visibleRows.map((r, vIdx) => {
        const isHead = r.blockType === "heading";
        const rowCls = `cmp-split-row is-${r.status} ${isHead ? "is-heading" : ""}`;
        const isClean = DIFF_STATE.cleanViewRowIds.has(r.rowId);
        let leftInner = "", rightInner = "";

        // Detect adjacent unmatched delete <-> insert pair to offer "⇄ Compare as Same Paragraph"
        const nextRow = visibleRows[vIdx + 1];
        const prevRow = visibleRows[vIdx - 1];
        let manualPairBtn = "";
        if (r.status === "delete" && r.blockIdA && !r.isTable && nextRow && nextRow.status === "insert" && nextRow.blockIdB && !nextRow.isTable) {
          manualPairBtn = `<button type="button" class="cmp-pair-btn" onclick="DiffStudio.manualPairBlocks('${_esc(r.blockIdA)}','${_esc(nextRow.blockIdB)}')" title="Pair this deleted paragraph with the adjacent inserted paragraph for word-level Track Changes">⇄ Compare as Same Paragraph</button>`;
        } else if (r.status === "insert" && r.blockIdB && !r.isTable && nextRow && nextRow.status === "delete" && nextRow.blockIdA && !nextRow.isTable && !(prevRow && prevRow.status === "delete")) {
          manualPairBtn = `<button type="button" class="cmp-pair-btn" onclick="DiffStudio.manualPairBlocks('${_esc(nextRow.blockIdA)}','${_esc(r.blockIdB)}')" title="Pair this inserted paragraph with the adjacent deleted paragraph for word-level Track Changes">⇄ Compare as Same Paragraph</button>`;
        }

        let rowBadgeHtml = "";
        if (r.status === "replace" && !r.isTable) {
          const retLbl = r.rowKind === "split"
            ? `Split 1→2 · ${r.retentionPct}% retained`
            : (r.rowKind === "merge"
              ? `Merged 2→1 · ${r.retentionPct}% retained`
              : (r.isHeavilyRevised ? `Heavily revised · ${r.retentionPct}% retained` : `Modified · ${r.retentionPct}% retained`));
          rowBadgeHtml = `
            <span class="cmp-ret-badge ${r.isHeavilyRevised ? "is-heavy" : ""}">${_esc(retLbl)}</span>
            <button type="button" class="cmp-row-toggle-btn" onclick="DiffStudio.toggleRowCleanView('${r.rowId}')">${isClean ? "📝 Word Diff" : "👁️ Clean View"}</button>
            ${r.manualPaired ? `<button type="button" class="cmp-row-toggle-btn" onclick="DiffStudio.removeManualPair('${_esc(r.blockIdA)}','${_esc(r.blockIdB)}')">✕ Unpair</button>` : ""}
          `;
        }

        if (r.isTable) {
          leftInner = r.textA ? _renderTableDiffHtml(r.tableDiff, r.tableIndex, "left") : `<div class="cmp-placeholder">Table added in Revised Draft</div>`;
          rightInner = r.textB ? _renderTableDiffHtml(r.tableDiff, r.tableIndex, "right") : `<div class="cmp-placeholder">Table deleted from Original Draft</div>`;
        } else if (r.status === "moved_from") {
          leftInner = `
            <div class="cmp-move-banner is-from">
              <span>🟣 Moved out (${r.moveSimilarity}% match)</span>
              <button type="button" class="cmp-jump-btn" onclick="DiffStudio.jumpToDiffRow('${r.movePartnerRowId}')">
                Moved to ${_esc(r.moveTargetSection)} ${r.moveDirection === "down" ? "↓" : "↑"}
              </button>
            </div>
            <div class="cmp-moved-del">${_esc(r.textA)}</div>
          `;
          rightInner = `<div class="cmp-placeholder is-move">Relocated to ${_esc(r.moveTargetSection)}</div>`;
        } else if (r.status === "moved_to") {
          leftInner = `<div class="cmp-placeholder is-move">Relocated from ${_esc(r.moveSourceSection)}</div>`;
          rightInner = `
            <div class="cmp-move-banner is-to">
              <span>🟣 Moved in (${r.moveSimilarity}% match)</span>
              <button type="button" class="cmp-jump-btn" onclick="DiffStudio.jumpToDiffRow('${r.movePartnerRowId}')">
                Moved from ${_esc(r.moveSourceSection)} ${r.moveDirection === "up" ? "↑" : "↓"}
              </button>
            </div>
            <div class="cmp-moved-ins">${_renderOpsHtml(r.ops, "inline")}</div>
          `;
        } else if (r.status === "delete") {
          leftInner = `<del class="cmp-del">${_esc(r.textA)}</del>`;
          rightInner = `<div class="cmp-placeholder"><span>Deleted paragraph</span>${manualPairBtn}</div>`;
        } else if (r.status === "insert") {
          leftInner = `<div class="cmp-placeholder"><span>Inserted paragraph</span>${manualPairBtn}</div>`;
          rightInner = `<ins class="cmp-ins">${_esc(r.textB)}</ins>`;
        } else if (r.status === "replace") {
          leftInner = isClean ? _esc(r.textA) : _renderOpsHtml(r.ops, "leftOnly");
          rightInner = isClean ? _esc(r.textB) : _renderOpsHtml(r.ops, "rightOnly");
        } else {
          leftInner = _esc(r.textA);
          rightInner = _esc(r.textB);
        }

        return `
          <div class="${rowCls}" data-rowid="${r.rowId}">
            <div class="cmp-split-col is-left">
              <div class="cmp-row-tag-bar">
                <span class="cmp-row-tag">${_esc(r.sectionLabel)}</span>
                ${rowBadgeHtml}
              </div>
              <div class="cmp-row-text">${leftInner}</div>
            </div>
            <div class="cmp-split-col is-right">
              <div class="cmp-row-tag-bar">
                <span class="cmp-row-tag">${_esc(r.sectionLabel)}</span>
                ${r.status === "replace" && !r.isTable ? `<span style="font-size:10.3px; color:var(--text-muted);">${isClean ? "Clean revised text" : `+${r.wordsAdded}/−${r.wordsDeleted}w`}</span>` : ""}
              </div>
              <div class="cmp-row-text">${rightInner}</div>
            </div>
          </div>
        `;
      }).join("");

      host.innerHTML = `
        ${collapseBanner}
        <div class="cmp-split-header">
          <div>📄 Original Draft — <strong>${_esc(DIFF_STATE.docA?.fileName || "Document A")}</strong></div>
          <div>📝 Revised Draft — <strong>${_esc(DIFF_STATE.docB?.fileName || "Document B")}</strong></div>
        </div>
        <div class="cmp-split-list">${rowsHtml}</div>
      `;
      return;
    }

    if (DIFF_STATE.viewMode === "inline") {
      const blocksHtml = visibleRows.map((r, vIdx) => {
        const isHead = r.blockType === "heading";
        const barCls = r.status === "equal" ? "bar-none" : (r.status.startsWith("moved") ? "bar-move" : (r.status === "delete" ? "bar-del" : (r.status === "insert" ? "bar-ins" : "bar-mod")));
        const nextRow = visibleRows[vIdx + 1];
        let body = "";
        if (r.isTable) {
          body = _renderTableDiffHtml(r.tableDiff, r.tableIndex, "inline");
        } else if (r.status === "moved_from") {
          body = `
            <div class="cmp-move-banner is-from">
              <span>🟣 Relocated paragraph (${r.moveSimilarity}% match)</span>
              <button type="button" class="cmp-jump-btn" onclick="DiffStudio.jumpToDiffRow('${r.movePartnerRowId}')">
                Moved to ${_esc(r.moveTargetSection)} ${r.moveDirection === "down" ? "↓" : "↑"}
              </button>
            </div>
            <div class="cmp-moved-del">${_esc(r.textA)}</div>
          `;
        } else if (r.status === "moved_to") {
          body = `
            <div class="cmp-move-banner is-to">
              <span>🟣 Relocated paragraph (${r.moveSimilarity}% match)</span>
              <button type="button" class="cmp-jump-btn" onclick="DiffStudio.jumpToDiffRow('${r.movePartnerRowId}')">
                Moved from ${_esc(r.moveSourceSection)} ${r.moveDirection === "up" ? "↑" : "↓"}
              </button>
            </div>
            <div class="cmp-moved-ins">${_renderOpsHtml(r.ops, "inline")}</div>
          `;
        } else {
          const pairInlineBtn = (r.status === "delete" && r.blockIdA && nextRow && nextRow.status === "insert" && nextRow.blockIdB && !nextRow.isTable)
            ? `<div style="margin-bottom:4px;"><button type="button" class="cmp-pair-btn" onclick="DiffStudio.manualPairBlocks('${_esc(r.blockIdA)}','${_esc(nextRow.blockIdB)}')">⇄ Compare with Next Paragraph</button></div>`
            : "";
          body = pairInlineBtn + _renderOpsHtml(r.ops, "inline");
        }

        return `
          <div class="cmp-inline-block ${barCls} ${isHead ? "is-heading" : ""}" data-rowid="${r.rowId}">
            ${body}
          </div>
        `;
      }).join("");

      host.innerHTML = `${collapseBanner}<div class="cmp-inline-doc">${blocksHtml}</div>`;
      return;
    }

    // View 3: Simple Markup (Clean Revised Draft with clickable left-margin change bars!)
    const simpleHtml = visibleRows.filter(r => r.status !== "moved_from").map(r => {
      const isHead = r.blockType === "heading";
      const changed = r.status !== "equal";
      const barCls = !changed ? "bar-none" : (r.status === "moved_to" ? "bar-move" : (r.status === "delete" ? "bar-del" : "bar-mod"));
      const isOpen = DIFF_STATE.expandedSimpleRowIds.has(r.rowId);

      let mainContent = "";
      if (r.status === "delete") {
        mainContent = `<span style="font-size:11.6px; color:#b91c1c; font-style:italic;">[Deleted paragraph from Original Draft — click margin bar to inspect]</span>`;
      } else if (r.isTable) {
        mainContent = _renderTableDiffHtml(r.tableDiff, r.tableIndex, "right");
      } else {
        mainContent = _esc(r.textB);
      }

      const revealBox = (changed && isOpen) ? `
        <div class="cmp-simple-reveal">
          <div style="font-size:11px; font-weight:700; color:var(--primary-deep); margin-bottom:4px;">
            ${r.status === "moved_to" ? `🟣 Moved from ${_esc(r.moveSourceSection)} (${r.moveSimilarity}% match)` : "🔍 Detailed Track Changes for this block:"}
          </div>
          <div>${r.isTable ? _renderTableDiffHtml(r.tableDiff, r.tableIndex, "inline") : _renderOpsHtml(r.ops, "inline")}</div>
        </div>
      ` : "";

      return `
        <div class="cmp-inline-block cmp-simple-block ${barCls} ${isHead ? "is-heading" : ""}" data-rowid="${r.rowId}" ${changed ? `onclick="DiffStudio.toggleSimpleRowDetails('${r.rowId}')" title="Click to toggle detailed redline markup"` : ""}>
          <div>${mainContent}</div>
          ${revealBox}
        </div>
      `;
    }).join("");

    host.innerHTML = `
      ${collapseBanner}
      <div class="cmp-simple-hint">✨ <strong>Simple Markup View:</strong> Shows your clean revised manuscript. Click any colored left-margin bar to reveal the inline Track Changes for that paragraph.</div>
      <div class="cmp-inline-doc">${simpleHtml}</div>
    `;
  }

  // ---------- 6. Right-Hand Inspector Tabs (Changes List / Data & Numbers Audit / Section Summary) ----------

  function renderModeAInspector() {
    const host = document.getElementById("cmp-inspector-body");
    const res = DIFF_STATE.resultA;
    if (!host || !res) return;

    const cBadge = document.getElementById("cmp-insp-cnt-changes");
    const nBadge = document.getElementById("cmp-insp-cnt-numbers");
    if (cBadge) cBadge.textContent = String(res.changesIndex.length);
    if (nBadge) nBadge.textContent = String(res.audit.numericalEdits.length + res.audit.citationEdits.length + res.audit.tableEdits.length);

    if (DIFF_STATE.inspectorTab === "changes") {
      if (!res.changesIndex.length) {
        host.innerHTML = `<div style="padding:18px; text-align:center; color:#15803d; font-size:12.4px;">✅ No differences found.</div>`;
        return;
      }
      // Group changes cleanly by section
      const bySec = new Map();
      res.changesIndex.forEach(c => {
        if (!bySec.has(c.section)) bySec.set(c.section, []);
        bySec.get(c.section).push(c);
      });
      let html = "";
      for (const [sec, items] of bySec.entries()) {
        html += `<div class="cmp-insp-sec-hdr">${_esc(sec)} <span>(${items.length})</span></div>`;
        html += items.map(c => {
          const kindCls = c.kind.includes("Moved") ? "is-move" : (c.kind.includes("Deleted") ? "is-del" : (c.kind.includes("Added") ? "is-ins" : "is-mod"));
          const isAct = DIFF_STATE.resultA.changesIndex[DIFF_STATE.activeChangeIdx]?.rowId === c.rowId ? "is-active" : "";
          return `
            <button type="button" class="cmp-chg-item ${isAct}" data-rowid="${c.rowId}" onclick="DiffStudio.jumpToDiffRow('${c.rowId}')">
              <span class="cmp-chg-badge ${kindCls}">${_esc(c.kind)}</span>
              <span class="cmp-chg-txt">${_esc(c.summary)}</span>
            </button>
          `;
        }).join("");
      }
      host.innerHTML = html;
      return;
    }

    if (DIFF_STATE.inspectorTab === "numbers") {
      const { numericalEdits, citationEdits, tableEdits } = res.audit;
      let html = "";

      html += `<div class="cmp-insp-sec-hdr">🔢 Numerical &amp; Physical Unit Edits <span>(${numericalEdits.length})</span></div>`;
      if (numericalEdits.length) {
        html += `<div class="cmp-audit-list">` + numericalEdits.map(n => `
          <div class="cmp-audit-row" onclick="DiffStudio.jumpToDiffRow('${n.rowId}')">
            <div style="display:flex; justify-content:space-between; align-items:center; gap:6px;">
              <div><del class="cmp-del">${_esc(n.before)}</del> → <ins class="cmp-ins">${_esc(n.after)}</ins></div>
              <span class="cmp-audit-sec">${_esc(n.section)}</span>
            </div>
            <div class="cmp-audit-ctx">${_esc(n.context)}</div>
          </div>
        `).join("") + `</div>`;
      } else {
        html += `<div class="cmp-insp-empty">No numerical or physical-unit changes detected in prose.</div>`;
      }

      html += `<div class="cmp-insp-sec-hdr" style="margin-top:10px;">📊 Table Cell-by-Cell Edits <span>(${tableEdits.length})</span></div>`;
      if (tableEdits.length) {
        html += `<div class="cmp-audit-list">` + tableEdits.map(t => `
          <div class="cmp-audit-row" onclick="DiffStudio.jumpToDiffRow('${t.rowId}')">
            <div style="display:flex; justify-content:space-between; gap:6px; font-size:11.2px; font-weight:700; color:var(--primary-deep);">
              <span>Table ${t.tableIndex} · ${_esc(t.rowLabel)} / ${_esc(t.colHeader)}</span>
              <span class="cmp-chg-badge ${t.status === "added" ? "is-ins" : (t.status === "deleted" ? "is-del" : "is-mod")}">${_esc(t.status)}</span>
            </div>
            <div style="font-size:11.6px; margin-top:3px;">
              ${t.before ? `<del class="cmp-del">${_esc(t.before)}</del>` : "∅"} → ${t.after ? `<ins class="cmp-ins">${_esc(t.after)}</ins>` : "∅"}
            </div>
          </div>
        `).join("") + `</div>`;
      } else {
        html += `<div class="cmp-insp-empty">No structured table cell differences detected.</div>`;
      }

      html += `<div class="cmp-insp-sec-hdr" style="margin-top:10px;">📚 Citation Delta <span>(${citationEdits.length})</span></div>`;
      if (citationEdits.length) {
        html += `<div style="display:flex; flex-wrap:wrap; gap:5px; padding:4px 0;">` + citationEdits.map(c => `
          <button type="button" class="cmp-cit-pill ${c.action === "Added" ? "is-ins" : "is-del"}" onclick="DiffStudio.jumpToDiffRow('${c.rowId}')">
            ${c.action === "Added" ? "+" : "−"} ${_esc(c.citation)} <small>(${_esc(c.section)})</small>
          </button>
        `).join("") + `</div>`;
      } else {
        html += `<div class="cmp-insp-empty">No citation keys added or removed.</div>`;
      }

      host.innerHTML = html;
      return;
    }

    // Tab 3: Section Intensity & Revision Changelog Draft
    const secStats = res.sectionStats || [];
    const maxChurn = Math.max(1, ...secStats.map(s => s.wordsAdded + s.wordsDeleted + s.movedBlocks * 10));

    const barsHtml = secStats.map(s => {
      const churn = s.wordsAdded + s.wordsDeleted;
      const pct = Math.min(100, Math.round(((churn + s.movedBlocks * 10) / maxChurn) * 100));
      return `
        <div class="cmp-sec-bar-row">
          <div style="display:flex; justify-content:space-between; font-size:11.4px; margin-bottom:2px;">
            <strong style="color:var(--text-main);">${_esc(s.section)}</strong>
            <span style="color:var(--text-secondary);">+${s.wordsAdded} / −${s.wordsDeleted}w${s.movedBlocks ? ` · 🟣${s.movedBlocks} moved` : ""}</span>
          </div>
          <div style="height:6px; background:#efe8dc; border-radius:999px; overflow:hidden;">
            <div style="height:100%; width:${pct}%; background:${churn > 0 ? "var(--primary)" : "#cbd5e1"}; border-radius:999px;"></div>
          </div>
        </div>
      `;
    }).join("");

    host.innerHTML = `
      <div class="cmp-insp-sec-hdr">📈 Section Revision Intensity</div>
      <div style="display:flex; flex-direction:column; gap:8px; margin-bottom:12px;">${barsHtml}</div>
      <div style="padding:10px 11px; background:#fbf8f3; border:1px solid var(--border-color); border-radius:8px;">
        <div style="font-size:12px; font-weight:800; color:var(--primary-deep); margin-bottom:5px;">📝 Response-to-Reviewers Changelog Draft</div>
        <div style="font-size:11.4px; color:var(--text-secondary); margin-bottom:8px; line-height:1.45;">
          Generates a clean Markdown summary grouped by section, including numerical updates, table edits, moved paragraphs, and added/removed citations.
        </div>
        <button type="button" class="btn btn-primary btn-sm" style="width:100%;" onclick="DiffStudio.copyReviewerChangelog()">
          📋 Copy Response-to-Reviewers Changelog
        </button>
      </div>
    `;
  }

  function buildReviewerChangelogMarkdown() {
    const res = DIFF_STATE.resultA;
    if (!res) return "";
    const st = res.stats;
    const lines = [];
    lines.push(`# Summary of Manuscript Revisions`);
    lines.push(`- **Original:** ${DIFF_STATE.docA?.fileName || "Document A"} (${st.wordsA.toLocaleString()} words)`);
    lines.push(`- **Revised:** ${DIFF_STATE.docB?.fileName || "Document B"} (${st.wordsB.toLocaleString()} words)`);
    lines.push(`- **Overview:** Similarity ${st.similarityPct}% | Net Delta ${st.netWordDelta >= 0 ? "+" : ""}${st.netWordDelta} words (+${st.wordsAdded} added, −${st.wordsDeleted} deleted) | ${st.replaceCount} modified blocks, ${st.movedCount} moved block(s), ${st.numericalEditsCount} numerical edit(s), ${st.tableEditsCount} table cell edit(s).`);
    lines.push("");

    const bySec = new Map();
    res.changesIndex.forEach(c => {
      if (!bySec.has(c.section)) bySec.set(c.section, []);
      bySec.get(c.section).push(c);
    });
    lines.push(`## Section-by-Section Changes`);
    for (const [sec, items] of bySec.entries()) {
      lines.push(`### ${sec}`);
      items.forEach(it => lines.push(`- **[${it.kind}]** ${it.summary}`));
      lines.push("");
    }

    if (res.audit.numericalEdits.length) {
      lines.push(`## Quantitative & Numerical Updates`);
      res.audit.numericalEdits.forEach(n => lines.push(`- **${n.section}:** \`${n.before}\` → \`${n.after}\` (${n.context})`));
      lines.push("");
    }
    if (res.audit.tableEdits.length) {
      lines.push(`## Table Updates`);
      res.audit.tableEdits.forEach(t => lines.push(`- **Table ${t.tableIndex} (${t.rowLabel} / ${t.colHeader}):** \`${t.before || "∅"}\` → \`${t.after || "∅"}\``));
      lines.push("");
    }
    if (res.audit.citationEdits.length) {
      lines.push(`## Citation Updates`);
      res.audit.citationEdits.forEach(c => lines.push(`- ${c.action} ${c.citation} in ${c.section}`));
    }
    return lines.join("\n");
  }

  function copyReviewerChangelog() {
    const md = buildReviewerChangelogMarkdown();
    if (!md) { _toast("Run a comparison first.", "warn"); return; }
    navigator.clipboard?.writeText(md).then(() => {
      _toast("📋 Copied Response-to-Reviewers Changelog to clipboard!", "success");
    }).catch(() => {
      const ta = document.createElement("textarea");
      ta.value = md; document.body.appendChild(ta); ta.select(); document.execCommand("copy"); document.body.removeChild(ta);
      _toast("📋 Copied Changelog!", "success");
    });
  }

  // Public API & Backward-Compatible Global Hooks
  global.DiffStudio = {
    init: initDiffStudio,
    switchMode: switchCompareWorkspaceMode,
    handleFileUpload: handleDiffFileUpload,
    onTextareaInput: onDiffTextareaInput,
    swapDocuments: swapDocumentsAB,
    clearDocuments: clearDiffDocuments,
    loadSample: loadSampleDiffPreset,
    setGranularity: setDiffGranularity,
    setPairingMode,
    manualPairBlocks,
    removeManualPair,
    toggleRowCleanView,
    toggleOption: toggleDiffOption,
    runComparison: runModeAComparison,
    setViewMode: setModeAView,
    toggleCollapseUnchanged,
    toggleSyncScroll,
    setInspectorTab,
    navigateChange,
    jumpToDiffRow,
    toggleSimpleRowDetails,
    buildReviewerChangelogMarkdown,
    copyReviewerChangelog
  };

  // Override legacy app.js diff bindings cleanly
  global.handleDiffFileInput = handleDiffFileUpload;
  global.loadSampleDiffFiles = () => loadSampleDiffPreset(1);
  global.runDocumentComparison = runModeAComparison;
  global.setDiffViewMode = (m) => setModeAView(m === "side" ? "split" : m);
  global.copyDiffSummary = copyReviewerChangelog;

  document.addEventListener("DOMContentLoaded", () => {
    setTimeout(initDiffStudio, 120);
  });
})(window);
