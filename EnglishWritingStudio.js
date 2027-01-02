// ============================================================================
// English Writing Studio — Grammarly-Grade Proofreader, Rich Editor &
// Lossless Word (.docx) Round-Trip Workbench (Phase 1 — v448)
//
// Dependencies (loaded in index.html):
//   - englishTokenShield.js       (window.ENGLISH_TOKEN_SHIELD)
//   - englishProofreadWorker.js   (Dedicated Worker + window.ENGLISH_PROOFREAD_ENGINE)
//   - docxRoundTripEngine.js      (window.DOCX_ROUNDTRIP_ENGINE)
//   - JSZip, KaTeX, pdfjsLib
// ============================================================================

(function (global) {
  "use strict";

  const STORAGE_DRAFT_KEY = "ews_autosave_draft_v1";
  const STORAGE_GOALS_KEY = "ews_writing_goals_v1";
  const STORAGE_SNAPSHOTS_KEY = "ews_version_snapshots_v1";

  const CATEGORY_META = {
    correctness: { label: "Correctness", color: "#dc2626" },
    clarity:     { label: "Clarity",     color: "#2563eb" },
    engagement:  { label: "Engagement",  color: "#15803d" },
    delivery:    { label: "Delivery",    color: "#7e22ce" },
    consistency: { label: "Consistency", color: "#d97706" }
  };

  const DOMAIN_OPTIONS = [
    { id: "academic",  name: "Academic & Scientific", desc: "Formal register, shields equations/formulas/citations, relaxes Methods passive voice." },
    { id: "general",   name: "General / Everyday",    desc: "Natural flow, clear prose, balanced tone for articles, notes, and drafts." },
    { id: "business",  name: "Business & Email",      desc: "Crisp, direct, polite, action-oriented; flags hedging and filler." },
    { id: "technical", name: "Technical & Engineering", desc: "Clear instructions, consistent terminology, unambiguous phrasing." },
    { id: "creative",  name: "Creative & Storytelling", desc: "Relaxed rules; preserves contractions, fragments, and expressive rhythm." },
    { id: "cv",        name: "CV, Resume & Cover Letter", desc: "Strong action verbs, zero passive fluff, concise impact statements." }
  ];

  const SYMBOL_TABS = [
    {
      id: "greek", label: "Greek",
      items: ["α","β","γ","δ","ε","ζ","η","θ","κ","λ","μ","ν","ξ","π","ρ","σ","τ","φ","χ","ψ","ω","Γ","Δ","Θ","Λ","Π","Σ","Φ","Ψ","Ω"]
    },
    {
      id: "math", label: "Math & Ops",
      items: ["±","∓","≈","≠","≤","≥","≪","≫","×","·","÷","∞","∂","∇","∫","∑","∏","√","→","←","↔","⇒","⇔","∈","∉","⊂","⊥","∥","ℏ","†"]
    },
    {
      id: "units", label: "Units & Chem",
      items: ["Å","°","°C","°F","μm","nm","eV","meV","μB","⁻¹","⁻²","⁻³","²","³","⁺","⁻","₀","₁","₂","₃","₄","₅","₆","₇","₈","₉","Ω","‰","µ","℃"]
    },
    {
      id: "typo", label: "Typography",
      items: ["–","—","“","”","‘","’","…","•","·","§","¶","©","®","™","†","‡","′","″","«","»","‹","›","✓","✗","★"]
    }
  ];

  const MATH_TEMPLATES = [
    { label: "Electric field", latex: "E_z = 0.5\\ \\text{V/Å}" },
    { label: "MAE definition", latex: "\\Delta E_{\\text{MAE}} = E_{\\parallel} - E_{\\perp}" },
    { label: "Derivative",     latex: "\\frac{\\partial E}{\\partial k_x}" },
    { label: "Tight-binding",  latex: "H = \\sum_{i,j} t_{ij}\\, c_i^\\dagger c_j + \\text{H.c.}" },
    { label: "Integral",       latex: "\\int_{-\\infty}^{\\infty} g(E)\\, f(E)\\, dE" }
  ];

  // --------------------------------------------------------------------------
  // 3 Built-In Interactive Sample Demos (Phase 1 Spec Part 4.3)
  // --------------------------------------------------------------------------
  const BUILTIN_DEMOS = {
    academic: {
      title: "Janus MoSSe & Perovskite Abstract (Academic Demo)",
      goals: { domain: "academic", audience: "expert", formality: "formal", variant: "us", intent: "inform", stemPack: true },
      html: `<h2>Abstract</h2>
<p>In this work, we investigate the electronic and magnetic anisotropy of two dimensional Janus MoSSe and Bi0.5Na0.5TiO3 heterostructures under an uniform out-of-plane electric field <span class="ews-math-node" contenteditable="false" data-latex="E_z = 0.5\\ \\text{V/Å}" data-display="false"></span> using first principles density functional theory calcuations [12–15]. In order to clarify the interfacial orbital hybridization, we evaluate the magnetic anisotropy energy in meV/f.u. across strained lattices. The the results shows a very unique modulation of spin-orbit coupling, and Fig. 1 summarizes the band color evolution while Figure 2 compares the spin colour map. However, these effects don't vanish at room temperature and provide a lot of opportunities for spintronic memory devices.</p>
<h2>Methods</h2>
<p>All first-principles calculations were performed using plane-wave pseudopotentials with a cutoff energy of 600 eV. The atomic structures were relaxed until residual forces were converged below 0.01 eV/Å, and dipole corrections were applied along the z-axis.</p>`
    },
    business: {
      title: "Q3 Research Milestone Update (Business Email Demo)",
      goals: { domain: "business", audience: "knowledgeable", formality: "neutral", variant: "us", intent: "convince", stemPack: true },
      html: `<p>Dear Dr. Kim,</p>
<p>I just wanted to send a urgent update regarding our upcoming Q3 deliverable. At this point in time, our team has completed the the initial benchmarking phase in order to verify throughput stability across seperate compute nodes. I think maybe we can recieve the final validation log by Thursday afternoon.</p>
<p>Due to the fact that the hardware cluster is scheduled for maintenance, we kindly ask if you could review the attached summary and confirm whether the proposed timeline works for the steering commitee. Please let me know if you need any additional details.</p>
<p>Best regards,<br>Project Lead</p>`
    },
    general: {
      title: "Why Slow Reading Still Matters (General Essay Demo)",
      goals: { domain: "general", audience: "general", formality: "informal", variant: "auto", intent: "tell", stemPack: false },
      html: `<h2>Why Slow Reading Still Matters</h2>
<p>Modern screens train us to skim headlines rather than sink into a book, and we don't always notice how quickly our attention fragments. When people rush through an uniform stream of alerts, their focus suffers and there comprehension drops faster then they expect.</p>
<p>Reading slowly isn't just nostalgic; it gives ideas room to breathe. Reading slowly lets you weigh an argument, question its evidence, and notice the subtle rhythm of a well-crafted paragraph. Reading slowly also creates a very good habit of reflection that can positively effect how clearly we write and speak every day.</p>`
    }
  };

  // --------------------------------------------------------------------------
  // Helpers
  // --------------------------------------------------------------------------
  function escHtml(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function formatDuration(sec) {
    if (!sec || sec < 60) return `${Math.max(1, Math.round(sec || 0))}s`;
    const m = Math.floor(sec / 60);
    const s = Math.round(sec % 60);
    return s > 0 ? `${m}m ${s}s` : `${m} min`;
  }

  function renderMathChipsInContainer(container) {
    if (!container) return;
    const engine = global.DOCX_ROUNDTRIP_ENGINE;
    container.querySelectorAll(".ews-math-node").forEach(node => {
      const latex = node.getAttribute("data-latex") || "";
      const isDisplay = node.getAttribute("data-display") === "true";
      node.setAttribute("contenteditable", "false");
      node.innerHTML = engine ? engine.renderLatexToHtml(latex, isDisplay) : escHtml(latex);
      node.title = `Equation: ${latex} (click to edit)`;
    });
  }

  // --------------------------------------------------------------------------
  // Studio Controller Singleton
  // --------------------------------------------------------------------------
  const Studio = {
    initialized: false,
    root: null,
    mode: "direct",            // "direct" | "docx"
    viewMode: "page",          // "page" | "focus"
    mobilePane: "editor",      // "editor" | "assistant"
    docTitle: "Untitled Document",
    originalPlainText: "",     // snapshot for "Compare 2 Files" bridge
    docxSession: null,         // active DocxSession in Mode B
    editingDocxBlockId: null,  // currently open inline paragraph editor in Mode B

    goals: {
      domain: "academic",
      audience: "expert",
      formality: "formal",
      variant: "us",
      intent: "inform",
      stemPack: true
    },

    activeCategory: "all",
    activeIssueId: null,
    dismissedKeys: new Set(),
    analysis: {
      score: 100,
      issues: [],
      counts: { total: 0, correctness: 0, clarity: 0, engagement: 0, delivery: 0, consistency: 0 },
      effectiveVariant: "us",
      tones: ["Formal"],
      metrics: { words: 0, chars: 0, sentences: 0, paragraphs: 0, readingTimeSec: 0, speakingTimeSec: 0, avgSentLen: 0, fleschEase: 70, fkGrade: 8, passivePct: 0, topWords: [] },
      shieldedSpanCount: 0
    },
    lastEngineLabel: "Offline Web Worker",
    lastElapsedMs: 0,

    // Undo / Redo stacks (stores HTML for Mode A, or cloned block text arrays for Mode B)
    undoStack: [],
    redoStack: [],

    // Mode A block-to-DOM mapping (refreshed on each check)
    directBlockMap: new Map(),

    // Web Worker handle
    worker: null,
    workerReqId: 0,
    pendingTimers: { analyze: null, overlay: null, autosave: null },
    savedRange: null,
    editingMathNode: null,
    activeSymbolTab: "greek",
    lastSavedAt: "",

    // ------------------------------------------------------------------------
    // Initialization
    // ------------------------------------------------------------------------
    init() {
      const mount = document.getElementById("english-studio-root");
      if (!mount) return;
      if (this.initialized && this.root === mount) {
        this.scheduleOverlayRender();
        return;
      }
      this.root = mount;
      this.initialized = true;
      this.loadSavedGoals();
      this.initWorker();
      this.renderShell();
      this.bindGlobalEvents();

      // Restore autosave OR load Academic Demo on first visit for instant delight
      const restored = this.restoreAutosave();
      if (!restored) {
        this.loadDemo("academic", { silent: true });
      } else {
        this.runAnalysisNow();
      }
    },

    initWorker() {
      if (this.worker) return;
      if (typeof Worker !== "function") return;
      try {
        const w = new Worker("englishProofreadWorker.js?v=448");
        w.onmessage = (ev) => {
          const msg = ev.data || {};
          if (msg.id !== this.workerReqId) return; // drop stale response
          if (msg.ok && msg.result) {
            this.lastEngineLabel = "Offline Web Worker";
            this.lastElapsedMs = msg.elapsedMs || 0;
            this.onAnalysisComplete(msg.result);
          } else {
            this.runMainThreadFallback();
          }
        };
        w.onerror = () => {
          try { w.terminate(); } catch (_) {}
          this.worker = null;
          this.runMainThreadFallback();
        };
        this.worker = w;
      } catch (_) {
        this.worker = null;
      }
    },

    loadSavedGoals() {
      try {
        const raw = localStorage.getItem(STORAGE_GOALS_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && typeof parsed === "object") {
            this.goals = { ...this.goals, ...parsed };
          }
        }
      } catch (_) {}
    },

    saveGoals() {
      try { localStorage.setItem(STORAGE_GOALS_KEY, JSON.stringify(this.goals)); } catch (_) {}
    },

    // ------------------------------------------------------------------------
    // Shell HTML Rendering
    // ------------------------------------------------------------------------
    renderShell() {
      const canEditorial = typeof global.userCan === "function"
        ? (global.userCan("editorial_desk") || global.STATE?.auth?.isAdmin)
        : false;

      this.root.setAttribute("data-mobile-pane", this.mobilePane);
      this.root.innerHTML = `
        <!-- Top Header Bar -->
        <div class="ews-header">
          <div class="ews-header-left">
            <div class="ews-brand-badge" aria-hidden="true">✍️</div>
            <div class="ews-title-group">
              <div class="ews-title-row">
                <h2 class="ews-title">English Writing Studio</h2>
                <span id="ews-mode-pill" class="ews-mode-pill">Direct Rich Editor</span>
              </div>
              <input id="ews-doc-title" class="ews-doc-title-input" type="text" value="${escHtml(this.docTitle)}" aria-label="Document title" placeholder="Document title..." />
            </div>
          </div>

          <div class="ews-header-actions">
            <input id="ews-file-input" type="file" accept=".docx,.pdf,.md,.tex,.txt" style="display:none" />
            <button type="button" class="ews-btn" id="ews-btn-open" title="Open .docx (lossless round-trip), .pdf, .md, .tex, or .txt">📂 Open File</button>

            <div class="ews-menu-wrap">
              <button type="button" class="ews-btn" id="ews-btn-demo" aria-haspopup="true">✨ Load Demo ▾</button>
              <div class="ews-dropdown" id="ews-menu-demo">
                <button type="button" class="ews-drop-item" data-demo="academic">
                  <span>🔬 Academic Physics / Materials Abstract</span>
                  <small>Includes MoSSe, Bi0.5Na0.5TiO3, LaTeX math, units, citations & realistic issues</small>
                </button>
                <button type="button" class="ews-drop-item" data-demo="business">
                  <span>💼 Professional Business Email</span>
                  <small>Hedging, wordiness, typos, and directness tuning</small>
                </button>
                <button type="button" class="ews-drop-item" data-demo="general">
                  <span>📝 General Essay / Blog Draft</span>
                  <small>Natural style, confusables, contractions, and repetitive openings</small>
                </button>
              </div>
            </div>

            <button type="button" class="ews-btn ews-btn-soft" id="ews-btn-goals" title="Configure audience, domain, formality & English dialect">
              🎯 Goals: <span id="ews-goals-summary">Academic · US</span>
            </button>

            <div class="ews-menu-wrap">
              <button type="button" class="ews-btn ews-btn-primary" id="ews-btn-export" aria-haspopup="true">💾 Export ▾</button>
              <div class="ews-dropdown" id="ews-menu-export"></div>
            </div>

            <button type="button" class="ews-btn" id="ews-btn-snapshots" title="View & restore local version snapshots">🕒 Snapshots</button>

            <div class="ews-menu-wrap">
              <button type="button" class="ews-btn" id="ews-btn-bridge" aria-haspopup="true">🚀 Send to ▾</button>
              <div class="ews-dropdown" id="ews-menu-bridge">
                <button type="button" class="ews-drop-item" data-bridge="plagiarism">
                  <span>🔍 Duplicate / Plagiarism Check</span>
                  <small>Send revised text to Similarity & Self-Plagiarism Scanner</small>
                </button>
                <button type="button" class="ews-drop-item" data-bridge="finder">
                  <span>🎯 AI Journal Finder</span>
                  <small>Match abstract & manuscript against target journals</small>
                </button>
                <button type="button" class="ews-drop-item" data-bridge="diff">
                  <span>⚖️ Compare 2 Files</span>
                  <small>Side-by-side diff of original vs. revised manuscript</small>
                </button>
                ${canEditorial ? `<div class="ews-drop-sep"></div>
                <button type="button" class="ews-drop-item" data-bridge="editorial">
                  <span>📰 Editorial Desk</span>
                  <small>Open revised draft inside the News & Editorial Composer</small>
                </button>` : ""}
              </div>
            </div>

            <button type="button" class="ews-btn" id="ews-btn-fullscreen" title="Toggle Fullscreen Workspace">⛶ Fullscreen</button>
          </div>
        </div>

        <!-- Mobile Editor / Assistant Switcher -->
        <div class="ews-mobile-tabs" role="tablist">
          <button type="button" class="ews-mobile-tab active" data-mob-tab="editor">✍️ Editor</button>
          <button type="button" class="ews-mobile-tab" data-mob-tab="assistant">📋 Assistant (<span id="ews-mob-count">0</span>)</button>
        </div>

        <!-- Main 2-Pane Split Workbench -->
        <div class="ews-workspace">
          <!-- Left Editor Pane -->
          <div class="ews-editor-pane">
            <!-- Mode A: Word-Style Formatting Toolbar -->
            <div class="ews-toolbar" id="ews-toolbar">
              <div class="ews-tb-group">
                <select id="ews-tb-block" class="ews-tb-select" title="Paragraph style">
                  <option value="P">Normal</option>
                  <option value="H1">Heading 1</option>
                  <option value="H2">Heading 2</option>
                  <option value="H3">Heading 3</option>
                  <option value="H4">Heading 4</option>
                  <option value="BLOCKQUOTE">Blockquote</option>
                </select>
                <select id="ews-tb-font" class="ews-tb-select" title="Font family">
                  <option value='"Times New Roman", Georgia, serif'>Times New Roman</option>
                  <option value="Georgia, serif">Georgia</option>
                  <option value="Calibri, Arial, sans-serif">Calibri</option>
                  <option value="Arial, Helvetica, sans-serif">Arial</option>
                  <option value='"Inter", sans-serif'>Inter</option>
                </select>
                <select id="ews-tb-size" class="ews-tb-select" title="Font size">
                  <option value="13.5px">10 pt</option>
                  <option value="14.5px">11 pt</option>
                  <option value="15.5px" selected>12 pt</option>
                  <option value="17.5px">14 pt</option>
                  <option value="20px">16 pt</option>
                  <option value="23px">18 pt</option>
                </select>
              </div>

              <div class="ews-tb-group">
                <button type="button" class="ews-tb-btn" data-cmd="bold" title="Bold (Ctrl+B)"><b>B</b></button>
                <button type="button" class="ews-tb-btn" data-cmd="italic" title="Italic (Ctrl+I)"><i>I</i></button>
                <button type="button" class="ews-tb-btn" data-cmd="underline" title="Underline (Ctrl+U)"><u>U</u></button>
                <button type="button" class="ews-tb-btn" data-cmd="strikeThrough" title="Strikethrough"><s>S</s></button>
                <button type="button" class="ews-tb-btn" data-cmd="subscript" title="Subscript">x<sub>2</sub></button>
                <button type="button" class="ews-tb-btn" data-cmd="superscript" title="Superscript">x<sup>2</sup></button>
              </div>

              <div class="ews-tb-group">
                <label class="ews-tb-color" title="Text color">A<input type="color" id="ews-tb-fg" value="#1f1b16" /></label>
                <label class="ews-tb-color" title="Highlight color">🖍<input type="color" id="ews-tb-bg" value="#fef08a" /></label>
              </div>

              <div class="ews-tb-group">
                <button type="button" class="ews-tb-btn" data-cmd="justifyLeft" title="Align Left">⯇</button>
                <button type="button" class="ews-tb-btn" data-cmd="justifyCenter" title="Center">≡</button>
                <button type="button" class="ews-tb-btn" data-cmd="justifyRight" title="Align Right">⯈</button>
                <button type="button" class="ews-tb-btn" data-cmd="justifyFull" title="Justify">≣</button>
                <select id="ews-tb-spacing" class="ews-tb-select" title="Line spacing">
                  <option value="1.15">1.15×</option>
                  <option value="1.4">1.4×</option>
                  <option value="1.65" selected>1.65×</option>
                  <option value="2.0">2.0×</option>
                </select>
              </div>

              <div class="ews-tb-group">
                <button type="button" class="ews-tb-btn" data-cmd="insertUnorderedList" title="Bullet list">• List</button>
                <button type="button" class="ews-tb-btn" data-cmd="insertOrderedList" title="Numbered list">1. List</button>
                <button type="button" class="ews-tb-btn" id="ews-tb-table" title="Insert or edit table">⊞ Table</button>
                <button type="button" class="ews-tb-btn" id="ews-tb-math" title="Insert inline or display LaTeX equation">∑ Math</button>
                <button type="button" class="ews-tb-btn" id="ews-tb-symbols" title="Scientific & special symbol palette">Ω Symbols</button>
              </div>

              <div class="ews-tb-group">
                <button type="button" class="ews-tb-btn" id="ews-tb-undo" title="Undo (Ctrl+Z)">↶</button>
                <button type="button" class="ews-tb-btn" id="ews-tb-redo" title="Redo (Ctrl+Y)">↷</button>
                <button type="button" class="ews-tb-btn active" id="ews-tb-view" title="Toggle Page Layout vs. Focus View">📄 Page</button>
              </div>
            </div>

            <!-- Mode B: Lossless .docx Protection Ribbon (shown only in docx mode) -->
            <div class="ews-docx-banner" id="ews-docx-banner" style="display:none">
              <div class="ews-docx-banner-info" id="ews-docx-banner-info"></div>
              <div class="ews-docx-banner-actions">
                <button type="button" class="ews-btn ews-btn-sm ews-btn-teal" id="ews-docx-dl-clean">⬇ Clean .docx</button>
                <button type="button" class="ews-btn ews-btn-sm ews-btn-primary" id="ews-docx-dl-track">📝 Track Changes .docx</button>
                <button type="button" class="ews-btn ews-btn-sm" id="ews-docx-exit">Back to Direct Editor</button>
              </div>
            </div>

            <!-- Scrollable Document Canvas -->
            <div class="ews-canvas-scroll" id="ews-canvas-scroll">
              <div class="ews-sheet-frame" id="ews-sheet-frame">
                <!-- Mode A: Rich Contenteditable Surface + Non-Destructive Underline Overlay -->
                <div id="ews-underline-overlay" class="ews-underline-overlay" aria-hidden="true"></div>
                <div id="ews-rich-editor" class="ews-rich-editor" contenteditable="true" spellcheck="false"
                  data-placeholder="Start writing, paste your manuscript, open a Microsoft Word (.docx) file for lossless editing, or choose a sample from Load Demo..."></div>

                <!-- Mode B: Lossless .docx Interactive Canvas -->
                <div id="ews-docx-canvas" class="ews-docx-canvas" style="display:none"></div>
              </div>
            </div>

            <!-- Bottom Status Bar -->
            <div class="ews-statusbar">
              <div class="ews-status-group">
                <span id="ews-stat-words">0 words</span>
                <span>·</span>
                <span id="ews-stat-chars">0 chars</span>
                <span>·</span>
                <span id="ews-stat-read">0s read</span>
                <span>·</span>
                <span id="ews-stat-shield" class="ews-shield-badge">🛡️ 0 scientific tokens shielded</span>
              </div>
              <div class="ews-status-group">
                <span id="ews-stat-saved">Autosave ready</span>
                <span>·</span>
                <span id="ews-stat-engine">⚡ Offline Web Worker</span>
              </div>
            </div>
          </div>

          <!-- Right Grammarly Review Assistant Panel -->
          <aside class="ews-assistant-pane" aria-label="Writing Review Assistant">
            <div class="ews-score-header">
              <div class="ews-score-top">
                <div class="ews-score-ring-wrap">
                  <svg viewBox="0 0 64 64">
                    <circle cx="32" cy="32" r="26" fill="none" stroke="#ece2d4" stroke-width="6"></circle>
                    <circle id="ews-score-arc" cx="32" cy="32" r="26" fill="none" stroke="#0f766e" stroke-width="6"
                      stroke-linecap="round" stroke-dasharray="163.36" stroke-dashoffset="0"></circle>
                  </svg>
                  <div class="ews-score-val"><span id="ews-score-num" style="font-size:1.08rem;color:inherit;margin:0">100</span><span>Score</span></div>
                </div>
                <div class="ews-score-meta">
                  <div class="ews-score-title">Overall Writing Quality</div>
                  <div class="ews-goals-chip-row" id="ews-assistant-goals-line">Academic · Formal · US English</div>
                  <div class="ews-tone-row" id="ews-tone-row"></div>
                </div>
              </div>
              <div class="ews-mini-metrics">
                <div class="ews-mini-metric"><strong id="ews-m-flesch">—</strong><span>Flesch Ease</span></div>
                <div class="ews-mini-metric"><strong id="ews-m-grade">—</strong><span>Grade Level</span></div>
                <div class="ews-mini-metric"><strong id="ews-m-passive">—</strong><span>Passive Voice</span></div>
              </div>
            </div>

            <!-- Category Filter Pills -->
            <div class="ews-cat-filters" id="ews-cat-filters"></div>

            <!-- Batch Action Strip -->
            <div class="ews-feed-actions">
              <button type="button" class="ews-btn ews-btn-sm ews-btn-teal" id="ews-btn-accept-safe">✓ Accept All Safe (0)</button>
              <button type="button" class="ews-btn ews-btn-sm" id="ews-btn-dict" title="Manage Personal & STEM Terminology Dictionary">📖 Dictionary</button>
            </div>

            <!-- Scroll-Synced Suggestion Cards -->
            <div class="ews-feed" id="ews-feed"></div>
          </aside>
        </div>

        <!-- Floating Inline Suggestion Popover -->
        <div class="ews-popover" id="ews-popover" role="dialog" aria-label="Suggestion details"></div>

        <!-- Floating Symbol Palette Popover -->
        <div class="ews-symbol-popover" id="ews-symbol-popover" role="dialog" aria-label="Scientific & special symbols"></div>

        <!-- Shared Modal Backdrop (Goals / Math / Table / Dictionary / Snapshots) -->
        <div class="ews-modal-backdrop" id="ews-modal-backdrop" role="dialog" aria-modal="true">
          <div class="ews-modal" id="ews-modal"></div>
        </div>

        <!-- Toast -->
        <div class="ews-toast" id="ews-toast"></div>
      `;

      this.refreshExportMenu();
      this.refreshGoalsLabels();
      this.bindUiEvents();
    },

    // ------------------------------------------------------------------------
    // Event Binding
    // ------------------------------------------------------------------------
    bindGlobalEvents() {
      if (this._globalBound) return;
      this._globalBound = true;

      document.addEventListener("click", (e) => {
        if (!this.root) return;
        // Close dropdown menus when clicking outside
        if (!e.target.closest(".ews-menu-wrap")) {
          this.root.querySelectorAll(".ews-dropdown.open").forEach(d => d.classList.remove("open"));
        }
        // Close floating suggestion popover if clicking outside it and outside underlines
        const pop = document.getElementById("ews-popover");
        if (pop && pop.classList.contains("open") && !e.target.closest("#ews-popover") && !e.target.closest(".ews-ov-box") && !e.target.closest(".ews-ul-mark")) {
          this.closePopover();
        }
        // Close symbol popover
        const sym = document.getElementById("ews-symbol-popover");
        if (sym && sym.classList.contains("open") && !e.target.closest("#ews-symbol-popover") && !e.target.closest("#ews-tb-symbols")) {
          sym.classList.remove("open");
        }
      });

      window.addEventListener("resize", () => {
        if (this.mode === "direct") this.scheduleOverlayRender();
        this.closePopover();
      });

      document.addEventListener("keydown", (e) => {
        if (!this.root || !this.root.offsetParent) return;
        if (e.key === "Escape") {
          this.closePopover();
          this.closeModal();
          const sym = document.getElementById("ews-symbol-popover");
          if (sym) sym.classList.remove("open");
        }
      });
    },

    bindUiEvents() {
      const $ = (id) => document.getElementById(id);
      const editor = $("ews-rich-editor");
      const scrollBox = $("ews-canvas-scroll");

      // Document title
      $("ews-doc-title").addEventListener("input", (e) => {
        this.docTitle = e.target.value || "Untitled Document";
        this.scheduleAutosave();
      });

      // File open (.docx / .pdf / .md / .tex / .txt)
      $("ews-btn-open").addEventListener("click", () => $("ews-file-input").click());
      $("ews-file-input").addEventListener("change", async (e) => {
        const f = e.target.files && e.target.files[0];
        e.target.value = "";
        if (f) await this.handleFileUpload(f);
      });

      // Dropdown toggles
      const bindMenu = (btnId, menuId) => {
        $(btnId).addEventListener("click", (ev) => {
          ev.stopPropagation();
          const m = $(menuId);
          const wasOpen = m.classList.contains("open");
          this.root.querySelectorAll(".ews-dropdown.open").forEach(d => d.classList.remove("open"));
          if (!wasOpen) m.classList.add("open");
        });
      };
      bindMenu("ews-btn-demo", "ews-menu-demo");
      bindMenu("ews-btn-export", "ews-menu-export");
      bindMenu("ews-btn-bridge", "ews-menu-bridge");

      // Load Demo items
      $("ews-menu-demo").querySelectorAll("[data-demo]").forEach(btn => {
        btn.addEventListener("click", () => {
          $("ews-menu-demo").classList.remove("open");
          this.loadDemo(btn.getAttribute("data-demo"));
        });
      });

      // Cross-Tool Bridges
      $("ews-menu-bridge").querySelectorAll("[data-bridge]").forEach(btn => {
        btn.addEventListener("click", () => {
          $("ews-menu-bridge").classList.remove("open");
          this.sendToSuiteTool(btn.getAttribute("data-bridge"));
        });
      });

      // Goals, Snapshots, Dictionary, Fullscreen
      $("ews-btn-goals").addEventListener("click", () => this.openGoalsModal());
      $("ews-btn-snapshots").addEventListener("click", () => this.openSnapshotsModal());
      $("ews-btn-dict").addEventListener("click", () => this.openDictionaryModal());
      $("ews-btn-accept-safe").addEventListener("click", () => this.acceptAllSafe());
      $("ews-btn-fullscreen").addEventListener("click", () => {
        if (global.StudioFullscreen && typeof global.StudioFullscreen.toggle === "function") {
          global.StudioFullscreen.toggle("extension-english-studio");
        }
      });

      // Mode B quick banner buttons
      $("ews-docx-dl-clean").addEventListener("click", () => this.downloadDocxClean());
      $("ews-docx-dl-track").addEventListener("click", () => this.downloadDocxTrackChanges());
      $("ews-docx-exit").addEventListener("click", () => this.exitDocxMode());

      // Mobile pane switcher
      this.root.querySelectorAll("[data-mob-tab]").forEach(btn => {
        btn.addEventListener("click", () => {
          this.mobilePane = btn.getAttribute("data-mob-tab");
          this.root.setAttribute("data-mobile-pane", this.mobilePane);
          this.root.querySelectorAll("[data-mob-tab]").forEach(b => b.classList.toggle("active", b === btn));
          if (this.mobilePane === "editor") this.scheduleOverlayRender();
        });
      });

      // Mode A Formatting Toolbar
      $("ews-toolbar").querySelectorAll("[data-cmd]").forEach(btn => {
        btn.addEventListener("mousedown", (e) => e.preventDefault());
        btn.addEventListener("click", () => {
          const cmd = btn.getAttribute("data-cmd");
          this.pushUndoState();
          editor.focus();
          try { document.execCommand(cmd, false, null); } catch (_) {}
          this.scheduleOverlayRender();
          this.scheduleAutosave();
        });
      });

      $("ews-tb-block").addEventListener("change", (e) => {
        this.pushUndoState();
        editor.focus();
        try { document.execCommand("formatBlock", false, `<${e.target.value}>`); } catch (_) {}
        this.scheduleAnalysis();
      });

      $("ews-tb-font").addEventListener("change", (e) => {
        editor.style.fontFamily = e.target.value;
        this.scheduleOverlayRender();
      });

      $("ews-tb-size").addEventListener("change", (e) => {
        editor.style.fontSize = e.target.value;
        this.scheduleOverlayRender();
      });

      $("ews-tb-spacing").addEventListener("change", (e) => {
        editor.style.lineHeight = e.target.value;
        this.scheduleOverlayRender();
      });

      $("ews-tb-fg").addEventListener("input", (e) => {
        editor.focus();
        try { document.execCommand("foreColor", false, e.target.value); } catch (_) {}
      });

      $("ews-tb-bg").addEventListener("input", (e) => {
        editor.focus();
        try { document.execCommand("hiliteColor", false, e.target.value); } catch (_) {}
      });

      $("ews-tb-table").addEventListener("click", () => {
        this.saveCurrentSelection();
        this.openTableModal();
      });

      $("ews-tb-math").addEventListener("click", () => {
        this.saveCurrentSelection();
        this.editingMathNode = null;
        this.openMathModal("", false);
      });

      $("ews-tb-symbols").addEventListener("click", (e) => {
        e.stopPropagation();
        this.saveCurrentSelection();
        this.toggleSymbolPalette(e.currentTarget);
      });

      $("ews-tb-undo").addEventListener("click", () => this.undo());
      $("ews-tb-redo").addEventListener("click", () => this.redo());
      $("ews-tb-view").addEventListener("click", () => {
        this.viewMode = this.viewMode === "page" ? "focus" : "page";
        scrollBox.classList.toggle("is-focus-view", this.viewMode === "focus");
        const vb = $("ews-tb-view");
        vb.textContent = this.viewMode === "page" ? "📄 Page" : "🧘 Focus";
        vb.classList.toggle("active", this.viewMode === "page");
        this.scheduleOverlayRender();
      });

      // Editor Input, Keybindings & Math Click-to-Edit
      editor.addEventListener("input", () => {
        this.closePopover();
        this.scheduleAnalysis();
        this.scheduleAutosave();
      });

      editor.addEventListener("keydown", (e) => {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z" && !e.shiftKey) {
          if (this.undoStack.length) { e.preventDefault(); this.undo(); }
        } else if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === "y" || (e.shiftKey && e.key.toLowerCase() === "z"))) {
          if (this.redoStack.length) { e.preventDefault(); this.redo(); }
        }
      });

      editor.addEventListener("click", (e) => {
        const mathChip = e.target.closest(".ews-math-node");
        if (mathChip) {
          e.preventDefault();
          this.editingMathNode = mathChip;
          this.openMathModal(mathChip.getAttribute("data-latex") || "", mathChip.getAttribute("data-display") === "true");
        }
      });

      // Sync Mode A underline overlay on scroll / layout resize
      scrollBox.addEventListener("scroll", () => {
        this.closePopover();
      });

      if (typeof ResizeObserver === "function") {
        const ro = new ResizeObserver(() => {
          if (this.mode === "direct") this.scheduleOverlayRender();
        });
        ro.observe($("ews-sheet-frame"));
      }

      // Close modal on backdrop click
      $("ews-modal-backdrop").addEventListener("click", (e) => {
        if (e.target === $("ews-modal-backdrop")) this.closeModal();
      });
    },

    // ------------------------------------------------------------------------
    // Selection Save/Restore (for Symbols, Math & Tables in Mode A)
    // ------------------------------------------------------------------------
    saveCurrentSelection() {
      const sel = window.getSelection();
      const editor = document.getElementById("ews-rich-editor");
      if (sel && sel.rangeCount > 0 && editor && editor.contains(sel.anchorNode)) {
        this.savedRange = sel.getRangeAt(0).cloneRange();
      }
    },

    restoreSelection() {
      const editor = document.getElementById("ews-rich-editor");
      if (!editor) return;
      editor.focus();
      if (this.savedRange) {
        try {
          const sel = window.getSelection();
          sel.removeAllRanges();
          sel.addRange(this.savedRange);
        } catch (_) {}
      }
    },

    // ------------------------------------------------------------------------
    // Mode Switching & File Handling (.docx Lossless vs Direct Rich Editor)
    // ------------------------------------------------------------------------
    setMode(newMode) {
      this.mode = newMode;
      const isDocx = newMode === "docx";
      const pill = document.getElementById("ews-mode-pill");
      const toolbar = document.getElementById("ews-toolbar");
      const banner = document.getElementById("ews-docx-banner");
      const richEd = document.getElementById("ews-rich-editor");
      const overlay = document.getElementById("ews-underline-overlay");
      const docxCanvas = document.getElementById("ews-docx-canvas");

      if (pill) {
        pill.classList.toggle("is-docx", isDocx);
        pill.textContent = isDocx && this.docxSession
          ? `Lossless .docx: ${this.docxSession.filename}`
          : "Direct Rich Editor";
      }
      if (toolbar) toolbar.style.display = isDocx ? "none" : "flex";
      if (banner) banner.style.display = isDocx ? "flex" : "none";
      if (richEd) richEd.style.display = isDocx ? "none" : "block";
      if (overlay) overlay.style.display = isDocx ? "none" : "block";
      if (docxCanvas) docxCanvas.style.display = isDocx ? "flex" : "none";

      this.refreshExportMenu();
    },

    refreshExportMenu() {
      const menu = document.getElementById("ews-menu-export");
      if (!menu) return;
      if (this.mode === "docx" && this.docxSession) {
        menu.innerHTML = `
          <button type="button" class="ews-drop-item is-highlight" data-exp="docx-clean">
            <span>✅ Download Clean Revised .docx</span>
            <small>Surgically patches &lt;w:t&gt; runs — equations, tables & styles 100% intact</small>
          </button>
          <button type="button" class="ews-drop-item is-highlight" data-exp="docx-track">
            <span>📝 Download with Word Track Changes (.docx)</span>
            <small>Native OOXML &lt;w:del&gt;/&lt;w:ins&gt; revisions for co-author review in Word</small>
          </button>
          <div class="ews-drop-sep"></div>
          <button type="button" class="ews-drop-item" data-exp="pdf"><span>🖨️ Print / Save as PDF</span><small>Print-styled document output</small></button>
          <button type="button" class="ews-drop-item" data-exp="txt"><span>📄 Export Plain Text (.txt)</span><small>Clean Unicode text</small></button>
        `;
      } else {
        menu.innerHTML = `
          <button type="button" class="ews-drop-item is-highlight" data-exp="direct-docx">
            <span>📘 Download Word (.docx)</span>
            <small>Genuine OOXML document with native Word OMML equations</small>
          </button>
          <button type="button" class="ews-drop-item" data-exp="pdf"><span>🖨️ Print / Save as PDF</span><small>Clean print-ready sheet with rendered KaTeX math</small></button>
          <div class="ews-drop-sep"></div>
          <button type="button" class="ews-drop-item" data-exp="md"><span>📑 Export Markdown (.md)</span><small>Preserves headings, bold/italic, tables & LaTeX $...$</small></button>
          <button type="button" class="ews-drop-item" data-exp="html"><span>🌐 Export HTML (.html)</span><small>Standalone styled HTML document</small></button>
          <button type="button" class="ews-drop-item" data-exp="txt"><span>📄 Export Plain Text (.txt)</span><small>Plain UTF-8 text</small></button>
        `;
      }
      menu.querySelectorAll("[data-exp]").forEach(btn => {
        btn.addEventListener("click", () => {
          menu.classList.remove("open");
          this.handleExportAction(btn.getAttribute("data-exp"));
        });
      });
    },

    async handleFileUpload(file) {
      const name = file.name || "document";
      const ext = name.split(".").pop().toLowerCase();
      try {
        if (ext === "docx") {
          const buf = await file.arrayBuffer();
          await this.loadDocxArrayBuffer(buf, name);
        } else if (ext === "pdf") {
          const buf = await file.arrayBuffer();
          const txt = await global.DOCX_ROUNDTRIP_ENGINE.extractPdfText(buf);
          this.loadDirectHtml(global.DOCX_ROUNDTRIP_ENGINE.plainTextToRichHtml(txt, "txt"), name.replace(/\.pdf$/i, ""));
          this.showToast(`Imported PDF text from ${name}`);
        } else {
          const txt = await file.text();
          this.loadDirectHtml(global.DOCX_ROUNDTRIP_ENGINE.plainTextToRichHtml(txt, ext), name.replace(/\.[^.]+$/, ""));
          this.showToast(`Imported ${name}`);
        }
      } catch (err) {
        this.showToast(`Could not open ${name}: ${err.message || err}`);
      }
    },

    async loadDocxArrayBuffer(arrayBuffer, filename) {
      if (!global.DOCX_ROUNDTRIP_ENGINE) throw new Error("DOCX round-trip engine unavailable.");
      const session = await global.DOCX_ROUNDTRIP_ENGINE.loadDocxArchive(arrayBuffer, filename);
      this.docxSession = session;
      this.editingDocxBlockId = null;
      this.dismissedKeys.clear();
      this.undoStack = [];
      this.redoStack = [];
      this.docTitle = filename.replace(/\.docx$/i, "");
      const titleInput = document.getElementById("ews-doc-title");
      if (titleInput) titleInput.value = this.docTitle;
      this.originalPlainText = this.getPlainText();
      this.setMode("docx");
      this.updateDocxBanner();
      this.renderDocxCanvas();
      await this.runAnalysisSyncOrWorker();
      this.showToast(`Loaded ${filename} in Lossless XML Mode (${session.stats.equations} eq, ${session.stats.tables} tables locked)`);
      return session;
    },

    exitDocxMode() {
      this.docxSession = null;
      this.editingDocxBlockId = null;
      this.setMode("direct");
      this.runAnalysisNow();
      this.showToast("Switched back to Direct Rich Editor");
    },

    updateDocxBanner() {
      const info = document.getElementById("ews-docx-banner-info");
      if (!info || !this.docxSession) return;
      const st = this.docxSession.stats;
      const modCount = this.docxSession.blocks.filter(b => b.text !== b.originalText).length;
      info.innerHTML = `
        <span>🔒 Lossless Word Archive Active</span>
        <span class="ews-docx-stat-chip">∑ ${st.equations} OMML Eq locked</span>
        <span class="ews-docx-stat-chip">⊞ ${st.tables} Table${st.tables === 1 ? "" : "s"}</span>
        <span class="ews-docx-stat-chip">🖼️ ${st.figures} Fig</span>
        <span class="ews-docx-stat-chip">📎 ${st.citations} Field${st.citations === 1 ? "" : "s"}</span>
        <span class="ews-docx-stat-chip" style="${modCount ? "background:#fef3c7;color:#92400e;border-color:#f59e0b" : ""}">✏️ ${modCount} paragraph${modCount === 1 ? "" : "s"} revised</span>
      `;
    },

    loadDirectHtml(html, title) {
      this.docxSession = null;
      this.setMode("direct");
      this.dismissedKeys.clear();
      this.undoStack = [];
      this.redoStack = [];
      const editor = document.getElementById("ews-rich-editor");
      if (editor) {
        editor.innerHTML = html || "<p></p>";
        renderMathChipsInContainer(editor);
      }
      if (title) {
        this.docTitle = title;
        const ti = document.getElementById("ews-doc-title");
        if (ti) ti.value = title;
      }
      this.originalPlainText = this.getPlainText();
      this.runAnalysisNow();
      this.scheduleAutosave();
    },

    loadDemo(key, opts) {
      const demo = BUILTIN_DEMOS[key] || BUILTIN_DEMOS.academic;
      this.goals = { ...this.goals, ...demo.goals };
      this.saveGoals();
      this.refreshGoalsLabels();
      this.loadDirectHtml(demo.html, demo.title);
      if (!opts || !opts.silent) {
        this.showToast(`Loaded demo: ${demo.title}`);
      }
    },

    // ------------------------------------------------------------------------
    // Block Extraction (Mode A Direct DOM & Mode B .docx)
    // ------------------------------------------------------------------------
    extractDirectBlocks() {
      const editor = document.getElementById("ews-rich-editor");
      this.directBlockMap.clear();
      if (!editor) return [];

      // Collect block-level leaf containers (p, h1-h4, blockquote, li, td, th, or direct text wrapper)
      const blockEls = [];
      const walkBlocks = (parent) => {
        for (const child of Array.from(parent.childNodes)) {
          if (child.nodeType === 3) {
            if ((child.nodeValue || "").trim()) {
              // Wrap orphan root text cleanly inside <p> only if directly inside root
              blockEls.push(parent);
              return;
            }
          } else if (child.nodeType === 1) {
            const tag = child.tagName.toLowerCase();
            if (["ul", "ol", "table", "thead", "tbody", "tfoot", "tr"].includes(tag)) {
              walkBlocks(child);
            } else if (["p", "h1", "h2", "h3", "h4", "blockquote", "li", "td", "th", "div"].includes(tag)) {
              // If a div contains block children, recurse; otherwise treat as leaf block
              const hasInnerBlock = Array.from(child.children).some(c =>
                ["p", "h1", "h2", "h3", "h4", "div", "ul", "ol", "table", "blockquote"].includes(c.tagName.toLowerCase())
              );
              if (tag === "div" && hasInnerBlock) walkBlocks(child);
              else blockEls.push(child);
            }
          }
        }
      };
      walkBlocks(editor);
      if (!blockEls.length) blockEls.push(editor);

      const blocks = [];
      let currentHeading = "";
      let mathIdx = 0;

      blockEls.forEach((el, idx) => {
        const blockId = `direct_b_${idx}`;
        const tag = el.tagName ? el.tagName.toLowerCase() : "p";
        const isHeading = /^h[1-4]$/.test(tag);
        let text = "";
        const textNodes = [];

        const walkInline = (node) => {
          for (const c of Array.from(node.childNodes)) {
            if (c.nodeType === 3) {
              const v = c.nodeValue || "";
              if (!v.length) continue;
              const start = text.length;
              text += v;
              textNodes.push({ node: c, start, end: text.length });
            } else if (c.nodeType === 1) {
              if (c.classList && c.classList.contains("ews-math-node")) {
                text += `⟪MATH:${mathIdx++}⟫`;
                continue;
              }
              if (c.tagName.toLowerCase() === "br") {
                text += "\n";
                continue;
              }
              walkInline(c);
            }
          }
        };
        walkInline(el);
        if (isHeading && text.trim()) currentHeading = text.trim();

        this.directBlockMap.set(blockId, { el, textNodes, text });
        blocks.push({
          id: blockId,
          text,
          isHeading,
          sectionHeading: currentHeading
        });
      });

      return blocks;
    },

    getAnalysisBlocks() {
      if (this.mode === "docx" && this.docxSession) {
        return this.docxSession.blocks.map(b => ({
          id: b.id,
          text: b.text,
          isHeading: b.isHeading,
          sectionHeading: b.sectionHeading
        }));
      }
      return this.extractDirectBlocks();
    },

    getPlainText() {
      if (this.mode === "docx" && this.docxSession) {
        return this.docxSession.blocks.map(b => {
          let t = b.text;
          Object.entries(b.protectedTokens || {}).forEach(([tok, meta]) => {
            const rep = meta.kind === "omml" ? `$${meta.latex || meta.rawText}$` : (meta.display || "");
            t = t.split(tok).join(rep);
          });
          return t;
        }).filter(s => s.trim()).join("\n\n");
      }
      const editor = document.getElementById("ews-rich-editor");
      if (!editor) return "";
      const blocks = this.extractDirectBlocks();
      return blocks.map(b => b.text.replace(/⟪MATH:\d+⟫/g, "[Equation]")).filter(s => s.trim()).join("\n\n");
    },

    // ------------------------------------------------------------------------
    // Analysis Dispatch (Web Worker + Instant Main-Thread Fallback)
    // ------------------------------------------------------------------------
    scheduleAnalysis() {
      clearTimeout(this.pendingTimers.analyze);
      this.pendingTimers.analyze = setTimeout(() => this.runAnalysisNow(), 180);
    },

    runAnalysisNow() {
      const blocks = this.getAnalysisBlocks();
      const personalDict = global.ENGLISH_TOKEN_SHIELD
        ? global.ENGLISH_TOKEN_SHIELD.loadPersonalDictionary()
        : [];
      const opts = { personalDict };

      if (this.worker) {
        const reqId = ++this.workerReqId;
        try {
          this.worker.postMessage({ id: reqId, type: "analyze", blocks, goals: this.goals, opts });
          return;
        } catch (_) {
          this.worker = null;
        }
      }
      this.runMainThreadFallback(blocks, opts);
    },

    async runAnalysisSyncOrWorker() {
      const blocks = this.getAnalysisBlocks();
      const personalDict = global.ENGLISH_TOKEN_SHIELD
        ? global.ENGLISH_TOKEN_SHIELD.loadPersonalDictionary()
        : [];
      this.runMainThreadFallback(blocks, { personalDict });
      return this.analysis;
    },

    runMainThreadFallback(preBlocks, preOpts) {
      if (!global.ENGLISH_PROOFREAD_ENGINE) return;
      const t0 = performance.now();
      const blocks = preBlocks || this.getAnalysisBlocks();
      const opts = preOpts || {
        personalDict: global.ENGLISH_TOKEN_SHIELD ? global.ENGLISH_TOKEN_SHIELD.loadPersonalDictionary() : []
      };
      const result = global.ENGLISH_PROOFREAD_ENGINE.analyzeDocument(blocks, this.goals, opts);
      this.lastEngineLabel = this.worker ? "Offline Web Worker" : "Local Engine";
      this.lastElapsedMs = Number((performance.now() - t0).toFixed(1));
      this.onAnalysisComplete(result);
    },

    issueDismissKey(issue) {
      return `${issue.blockId}|${issue.ruleId}|${issue.original ?? issue.orig ?? ""}`;
    },

    onAnalysisComplete(result) {
      // Filter user-dismissed issues cleanly
      const filtered = (result.issues || []).filter(it => !this.dismissedKeys.has(this.issueDismissKey(it)));
      const counts = { total: filtered.length, correctness: 0, clarity: 0, engagement: 0, delivery: 0, consistency: 0 };
      filtered.forEach(it => { if (counts[it.category] != null) counts[it.category]++; });

      this.analysis = { ...result, issues: filtered, counts };
      this.renderAssistantPanel();
      this.renderStatusBar();

      if (this.mode === "docx") {
        this.updateDocxBanner();
        this.renderDocxCanvas();
      } else {
        this.scheduleOverlayRender();
      }
    },

    // ------------------------------------------------------------------------
    // Mode A Non-Destructive Underline Overlay Rendering
    // ------------------------------------------------------------------------
    scheduleOverlayRender() {
      cancelAnimationFrame(this.pendingTimers.overlay);
      this.pendingTimers.overlay = requestAnimationFrame(() => this.renderDirectOverlay());
    },

    renderDirectOverlay() {
      const overlay = document.getElementById("ews-underline-overlay");
      const frame = document.getElementById("ews-sheet-frame");
      if (!overlay || !frame || this.mode !== "direct") return;
      overlay.innerHTML = "";

      const frameRect = frame.getBoundingClientRect();
      if (!frameRect.width) return;

      const visibleIssues = this.getFilteredIssues();
      const frag = document.createDocumentFragment();

      for (const issue of visibleIssues) {
        const bInfo = this.directBlockMap.get(issue.blockId);
        if (!bInfo || !bInfo.textNodes.length) continue;

        // Locate start & end DOM text nodes
        let startNode = null, startOff = 0, endNode = null, endOff = 0;
        for (const tn of bInfo.textNodes) {
          if (!startNode && issue.start >= tn.start && issue.start <= tn.end) {
            startNode = tn.node;
            startOff = Math.min(tn.node.nodeValue.length, issue.start - tn.start);
          }
          if (issue.end >= tn.start && issue.end <= tn.end) {
            endNode = tn.node;
            endOff = Math.min(tn.node.nodeValue.length, issue.end - tn.start);
            break;
          }
        }
        if (!startNode || !endNode) continue;

        try {
          const range = document.createRange();
          range.setStart(startNode, startOff);
          range.setEnd(endNode, endOff);
          const rects = range.getClientRects();
          for (const r of Array.from(rects)) {
            if (r.width < 1 || r.height < 1) continue;
            const box = document.createElement("div");
            box.className = `ews-ov-box cat-${issue.category}${this.activeIssueId === issue.id ? " is-active" : ""}`;
            box.setAttribute("data-issue-id", issue.id);
            box.style.left = `${(r.left - frameRect.left).toFixed(1)}px`;
            box.style.top = `${(r.top - frameRect.top).toFixed(1)}px`;
            box.style.width = `${r.width.toFixed(1)}px`;
            box.style.height = `${(r.height + 1).toFixed(1)}px`;
            box.title = `${CATEGORY_META[issue.category]?.label || "Issue"}: ${issue.title}`;
            box.addEventListener("click", (ev) => {
              ev.stopPropagation();
              this.selectIssue(issue.id, box.getBoundingClientRect());
            });
            frag.appendChild(box);
          }
        } catch (_) {}
      }

      overlay.appendChild(frag);
    },

    // ------------------------------------------------------------------------
    // Mode B: Lossless .docx Visual Canvas (with Styled Runs, KaTeX OMML,
    // Tables, Figures, Citations, Inline Marks & Direct Paragraph Editing)
    // ------------------------------------------------------------------------
    renderStyledTextSlice(txt, style) {
      let html = escHtml(txt);
      if (!style) return html;
      if (style.vertAlign === "subscript") html = `<sub>${html}</sub>`;
      else if (style.vertAlign === "superscript") html = `<sup>${html}</sup>`;
      if (style.bold) html = `<strong>${html}</strong>`;
      if (style.italic) html = `<em>${html}</em>`;
      if (style.underline) html = `<u>${html}</u>`;
      if (style.strike) html = `<s>${html}</s>`;
      const css = [];
      if (style.color) css.push(`color:${style.color}`);
      if (style.highlight && style.highlight !== "none") css.push(`background:${style.highlight}`);
      if (css.length) html = `<span style="${css.join(";")}">${html}</span>`;
      return html;
    },

    renderDocxParagraphHtml(block, blockIssues) {
      const engine = global.DOCX_ROUNDTRIP_ENGINE;
      const text = block.text;
      if (!text) return `<span style="color:#b8aa99">&nbsp;</span>`;

      // Build boundary split points from BOTH segments and active issues
      const cuts = new Set([0, text.length]);
      (block.segments || []).forEach(seg => {
        if (seg.start >= 0 && seg.start <= text.length) cuts.add(seg.start);
        if (seg.end >= 0 && seg.end <= text.length) cuts.add(seg.end);
      });
      blockIssues.forEach(iss => {
        if (iss.start >= 0 && iss.start <= text.length) cuts.add(iss.start);
        if (iss.end >= 0 && iss.end <= text.length) cuts.add(iss.end);
      });

      const pts = [...cuts].sort((a, b) => a - b);
      let html = "";

      for (let i = 0; i < pts.length - 1; i++) {
        const s = pts[i], e = pts[i + 1];
        if (e <= s) continue;
        const slice = text.slice(s, e);

        // Check if this span is a protected token
        const tokMeta = block.protectedTokens && block.protectedTokens[slice];
        if (tokMeta) {
          if (tokMeta.kind === "omml") {
            const mathHtml = engine ? engine.renderLatexToHtml(tokMeta.latex || tokMeta.rawText, tokMeta.isDisplay) : escHtml(tokMeta.rawText);
            html += `<span class="ews-omml-pill${tokMeta.isDisplay ? " is-display" : ""}" title="Protected Word OMML Equation (original XML locked untouched)">${mathHtml}<span class="ews-lock-tag">OMML 🔒</span></span>`;
          } else if (tokMeta.kind === "field") {
            html += `<span class="ews-field-pill" title="Protected Word Field / Citation: ${escHtml(tokMeta.instr || "")}">📎 ${escHtml(tokMeta.display)}</span>`;
          } else if (tokMeta.kind === "figure") {
            html += tokMeta.imgSrc
              ? `<span class="ews-fig-box"><img src="${tokMeta.imgSrc}" alt="Embedded Word figure" /><span class="ews-lock-tag">Figure XML 🔒</span></span>`
              : `<span class="ews-field-pill">🖼️ [Protected Word Drawing]</span>`;
          }
          continue;
        }

        // Find matching run style & issue covering [s, e)
        const seg = (block.segments || []).find(sg => sg.type === "text" && s >= sg.start && e <= sg.end);
        const iss = blockIssues.find(it => s >= it.start && e <= it.end);
        let chunkHtml = slice === "\n" ? "<br>" : this.renderStyledTextSlice(slice, seg ? seg.style : null);

        if (iss) {
          const activeCls = this.activeIssueId === iss.id ? " is-active" : "";
          chunkHtml = `<mark class="ews-ul-mark cat-${iss.category}${activeCls}" data-issue-id="${iss.id}" title="${escHtml(iss.title)}">${chunkHtml}</mark>`;
        }
        html += chunkHtml;
      }

      return html;
    },

    renderDocxCanvas() {
      const canvas = document.getElementById("ews-docx-canvas");
      if (!canvas || !this.docxSession) return;

      const blockById = new Map(this.docxSession.blocks.map(b => [b.id, b]));
      const visibleIssues = this.getFilteredIssues();
      const issuesByBlock = new Map();
      visibleIssues.forEach(it => {
        if (!issuesByBlock.has(it.blockId)) issuesByBlock.set(it.blockId, []);
        issuesByBlock.get(it.blockId).push(it);
      });

      const renderBlockEl = (blockId) => {
        const blk = blockById.get(blockId);
        if (!blk) return "";
        const isEditing = this.editingDocxBlockId === blk.id;
        const isMod = blk.text !== blk.originalText;
        const cls = [
          "ews-docx-para",
          blk.headingLevel ? `h${blk.headingLevel}` : "",
          blk.isList ? "is-list" : "",
          isMod ? "is-modified" : "",
          isEditing ? "is-editing" : ""
        ].filter(Boolean).join(" ");
        const alignStyle = blk.align === "center" ? "text-align:center;" : (blk.align === "right" ? "text-align:right;" : (blk.align === "both" ? "text-align:justify;" : ""));

        if (isEditing) {
          const lockedTokens = Object.keys(blk.protectedTokens || {});
          return `<div class="${cls}" data-block-id="${blk.id}" style="${alignStyle}">
            <textarea class="ews-docx-edit-box" id="ews-docx-inline-ta">${escHtml(blk.text)}</textarea>
            <div class="ews-docx-edit-note">
              <span>${lockedTokens.length ? `🔒 Keep locked tokens untouched: ${lockedTokens.join(", ")}` : "Surgical <w:t> patching preserves bold, italic, sub/sup & styles."}</span>
              <span style="display:inline-flex;gap:5px">
                <button type="button" class="ews-btn ews-btn-sm ews-btn-teal" data-docx-save="${blk.id}">✓ Apply Edit</button>
                <button type="button" class="ews-btn ews-btn-sm" data-docx-cancel="${blk.id}">Cancel</button>
              </span>
            </div>
          </div>`;
        }

        const inner = this.renderDocxParagraphHtml(blk, issuesByBlock.get(blk.id) || []);
        return `<div class="${cls}" data-block-id="${blk.id}" style="${alignStyle}">
          <div class="ews-docx-para-tools">
            ${isMod ? `<button type="button" class="ews-btn ews-btn-sm" data-docx-revert="${blk.id}" title="Revert paragraph to original Word XML">↺ Revert</button>` : ""}
            <button type="button" class="ews-btn ews-btn-sm" data-docx-edit="${blk.id}" title="Edit paragraph text in place">✏️ Edit</button>
          </div>
          <div class="ews-docx-para-body">${inner}</div>
        </div>`;
      };

      let outHtml = "";
      for (const item of this.docxSession.structure) {
        if (item.kind === "paragraph") {
          outHtml += renderBlockEl(item.blockId);
        } else if (item.kind === "table") {
          outHtml += `<table class="ews-docx-table"><tbody>`;
          item.rows.forEach((rowCells, rIdx) => {
            outHtml += "<tr>";
            const cellTag = rIdx === 0 ? "th" : "td";
            rowCells.forEach(cellBlockIds => {
              outHtml += `<${cellTag}>${cellBlockIds.map(renderBlockEl).join("")}</${cellTag}>`;
            });
            outHtml += "</tr>";
          });
          outHtml += `</tbody></table>`;
        }
      }

      canvas.innerHTML = outHtml || `<div class="ews-empty-feed">Empty Word document.</div>`;

      // Bind inline underline marks
      canvas.querySelectorAll(".ews-ul-mark").forEach(mark => {
        mark.addEventListener("click", (ev) => {
          ev.stopPropagation();
          this.selectIssue(mark.getAttribute("data-issue-id"), mark.getBoundingClientRect());
        });
      });

      // Bind Edit / Save / Cancel / Revert controls
      canvas.querySelectorAll("[data-docx-edit]").forEach(btn => {
        btn.addEventListener("click", (ev) => {
          ev.stopPropagation();
          this.editingDocxBlockId = btn.getAttribute("data-docx-edit");
          this.renderDocxCanvas();
          const ta = document.getElementById("ews-docx-inline-ta");
          if (ta) ta.focus();
        });
      });
      canvas.querySelectorAll("[data-docx-cancel]").forEach(btn => {
        btn.addEventListener("click", () => {
          this.editingDocxBlockId = null;
          this.renderDocxCanvas();
        });
      });
      canvas.querySelectorAll("[data-docx-save]").forEach(btn => {
        btn.addEventListener("click", () => {
          const bid = btn.getAttribute("data-docx-save");
          const ta = document.getElementById("ews-docx-inline-ta");
          if (!ta) return;
          const blk = blockById.get(bid);
          if (!blk) return;
          const nextTxt = ta.value;
          // Guardrail: verify no locked OMML / Field / Figure token was accidentally erased
          const missing = Object.keys(blk.protectedTokens || {}).filter(tok => !nextTxt.includes(tok));
          if (missing.length) {
            this.showToast(`Protected token(s) ${missing.join(", ")} must remain intact to keep Word XML lossless.`);
            return;
          }
          this.pushUndoState();
          this.updateDocxBlockText(blk, nextTxt);
          this.editingDocxBlockId = null;
          this.runAnalysisNow();
        });
      });
      canvas.querySelectorAll("[data-docx-revert]").forEach(btn => {
        btn.addEventListener("click", () => {
          const blk = blockById.get(btn.getAttribute("data-docx-revert"));
          if (!blk) return;
          this.pushUndoState();
          blk.text = blk.originalText;
          blk.dirty = false;
          this.rebuildDocxSegmentsAfterEdit(blk);
          this.runAnalysisNow();
          this.showToast("Paragraph reverted to original Word text");
        });
      });
    },

    updateDocxBlockText(block, newText) {
      block.text = newText;
      block.dirty = block.text !== block.originalText;
      this.rebuildDocxSegmentsAfterEdit(block);
    },

    /**
     * Re-aligns display segment offsets when a Mode B paragraph is edited so
     * protected OMML/Field/Figure tokens always stay pinned at their exact
     * indices in `block.text` and visual styling stays accurate.
     */
    rebuildDocxSegmentsAfterEdit(block) {
      const txt = block.text;
      if (txt === block.originalText && block._origSegments) {
        block.segments = block._origSegments.map(s => ({ ...s }));
        return;
      }
      if (!block._origSegments) {
        block._origSegments = (block.segments || []).map(s => ({ ...s }));
      }
      // Rebuild segments keeping protected tokens & inheriting style from matching original text
      const re = /⟪(?:EQ|FLD|FIG):\d+⟫/g;
      const segs = [];
      let cursor = 0, m;
      const pushStyledPlain = (chunk, baseOffset) => {
        if (!chunk.length) return;
        // Try to match original styled sub-segments when intact
        let pos = 0;
        for (const os of block._origSegments) {
          if (os.type !== "text" || !os.text) continue;
          const found = chunk.indexOf(os.text, pos);
          if (found === pos) {
            segs.push({ type: "text", start: baseOffset + found, end: baseOffset + found + os.text.length, text: os.text, style: os.style });
            pos += os.text.length;
          }
        }
        if (pos < chunk.length) {
          segs.push({ type: "text", start: baseOffset + pos, end: baseOffset + chunk.length, text: chunk.slice(pos), style: {} });
        }
      };

      while ((m = re.exec(txt)) !== null) {
        if (m.index > cursor) pushStyledPlain(txt.slice(cursor, m.index), cursor);
        const tok = m[0];
        const meta = (block.protectedTokens || {})[tok] || { kind: "field", token: tok };
        segs.push({ type: meta.kind, token: tok, start: m.index, end: m.index + tok.length, ...meta });
        cursor = m.index + tok.length;
      }
      if (cursor < txt.length) pushStyledPlain(txt.slice(cursor), cursor);
      block.segments = segs;
    },

    // ------------------------------------------------------------------------
    // Accepting, Dismissing & Batch Applying Suggestions
    // ------------------------------------------------------------------------
    patchDirectRange(blockId, start, end, replacement) {
      const bInfo = this.directBlockMap.get(blockId);
      if (!bInfo) return false;
      const affected = bInfo.textNodes.filter(tn => tn.end > start && tn.start < end);
      if (!affected.length) return false;

      if (affected.length === 1) {
        const tn = affected[0];
        const sRel = Math.max(0, start - tn.start);
        const eRel = Math.min(tn.node.nodeValue.length, end - tn.start);
        tn.node.nodeValue = tn.node.nodeValue.slice(0, sRel) + replacement + tn.node.nodeValue.slice(eRel);
      } else {
        const first = affected[0];
        const last = affected[affected.length - 1];
        const prefix = first.node.nodeValue.slice(0, Math.max(0, start - first.start));
        const suffix = last.node.nodeValue.slice(Math.min(last.node.nodeValue.length, end - last.start));
        first.node.nodeValue = prefix + replacement;
        for (let k = 1; k < affected.length - 1; k++) affected[k].node.nodeValue = "";
        last.node.nodeValue = suffix;
      }
      return true;
    },

    patchDocxBlockRange(blockId, start, end, replacement) {
      if (!this.docxSession) return false;
      const blk = this.docxSession.blocks.find(b => b.id === blockId);
      if (!blk) return false;
      const nextTxt = blk.text.slice(0, start) + replacement + blk.text.slice(end);
      // Verify no protected token was damaged
      const missing = Object.keys(blk.protectedTokens || {}).filter(tok => !nextTxt.includes(tok));
      if (missing.length) return false;

      // Update segment offsets cleanly in-place so bold/italic/sub/sup remain styled visually!
      const delta = replacement.length - (end - start);
      if (!blk._origSegments) blk._origSegments = (blk.segments || []).map(s => ({ ...s }));
      let adjusted = false;
      for (const seg of blk.segments) {
        if (seg.type === "text" && start >= seg.start && end <= seg.end) {
          const sRel = start - seg.start;
          const eRel = end - seg.start;
          seg.text = seg.text.slice(0, sRel) + replacement + seg.text.slice(eRel);
          seg.end += delta;
          adjusted = true;
        } else if (seg.start >= end) {
          seg.start += delta;
          seg.end += delta;
        }
      }
      blk.text = nextTxt;
      blk.dirty = blk.text !== blk.originalText;
      if (!adjusted) this.rebuildDocxSegmentsAfterEdit(blk);
      return true;
    },

    acceptIssue(issueId) {
      const issue = (this.analysis.issues || []).find(it => it.id === issueId);
      if (!issue || issue.replacement == null) return false;

      this.pushUndoState();
      this.closePopover();

      const ok = this.mode === "docx"
        ? this.patchDocxBlockRange(issue.blockId, issue.start, issue.end, issue.replacement)
        : this.patchDirectRange(issue.blockId, issue.start, issue.end, issue.replacement);

      if (ok) {
        this.activeIssueId = null;
        this.runAnalysisSyncOrWorker();
        this.scheduleAutosave();
      }
      return ok;
    },

    acceptAllSafe() {
      const visible = this.getFilteredIssues();
      const safe = visible.filter(it => it.safeAutoFix && it.replacement != null);
      if (!safe.length) {
        this.showToast("No safe one-click fixes in the current filter.");
        return 0;
      }

      this.pushUndoState();
      this.closePopover();

      // Group by blockId and sort right-to-left so character offsets never shift!
      const byBlock = new Map();
      safe.forEach(it => {
        if (!byBlock.has(it.blockId)) byBlock.set(it.blockId, []);
        byBlock.get(it.blockId).push(it);
      });

      let applied = 0;
      for (const [blockId, list] of byBlock.entries()) {
        list.sort((a, b) => b.start - a.start);
        let minUsedStart = Infinity;
        for (const it of list) {
          if (it.end > minUsedStart) continue; // skip overlapping edits
          const ok = this.mode === "docx"
            ? this.patchDocxBlockRange(blockId, it.start, it.end, it.replacement)
            : this.patchDirectRange(blockId, it.start, it.end, it.replacement);
          if (ok) {
            minUsedStart = it.start;
            applied++;
          }
        }
      }

      this.activeIssueId = null;
      this.runAnalysisSyncOrWorker();
      this.scheduleAutosave();
      this.showToast(`Applied ${applied} safe fix${applied === 1 ? "" : "es"} (Undo available)`);
      return applied;
    },

    dismissIssue(issueId) {
      const issue = (this.analysis.issues || []).find(it => it.id === issueId);
      if (!issue) return;
      this.dismissedKeys.add(this.issueDismissKey(issue));
      this.closePopover();
      this.activeIssueId = null;
      this.onAnalysisComplete(this.analysis);
    },

    addWordToDictionary(word) {
      if (!word || !global.ENGLISH_TOKEN_SHIELD) return;
      global.ENGLISH_TOKEN_SHIELD.addWordToPersonalDictionary(word);
      this.closePopover();
      this.runAnalysisNow();
      this.showToast(`Added "${word}" to Personal Dictionary`);
    },

    // ------------------------------------------------------------------------
    // Undo / Redo
    // ------------------------------------------------------------------------
    captureStateSnapshot() {
      if (this.mode === "docx" && this.docxSession) {
        return {
          mode: "docx",
          texts: this.docxSession.blocks.map(b => ({ id: b.id, text: b.text }))
        };
      }
      const ed = document.getElementById("ews-rich-editor");
      return { mode: "direct", html: ed ? ed.innerHTML : "" };
    },

    restoreStateSnapshot(snap) {
      if (!snap) return;
      if (snap.mode === "docx" && this.docxSession) {
        const map = new Map(snap.texts.map(x => [x.id, x.text]));
        this.docxSession.blocks.forEach(b => {
          if (map.has(b.id)) this.updateDocxBlockText(b, map.get(b.id));
        });
        this.runAnalysisNow();
      } else if (snap.mode === "direct") {
        const ed = document.getElementById("ews-rich-editor");
        if (ed) {
          ed.innerHTML = snap.html;
          renderMathChipsInContainer(ed);
        }
        this.runAnalysisNow();
      }
    },

    pushUndoState() {
      this.undoStack.push(this.captureStateSnapshot());
      if (this.undoStack.length > 40) this.undoStack.shift();
      this.redoStack = [];
    },

    undo() {
      if (!this.undoStack.length) return;
      this.redoStack.push(this.captureStateSnapshot());
      this.restoreStateSnapshot(this.undoStack.pop());
      this.showToast("Undid last change");
    },

    redo() {
      if (!this.redoStack.length) return;
      this.undoStack.push(this.captureStateSnapshot());
      this.restoreStateSnapshot(this.redoStack.pop());
      this.showToast("Redid change");
    },

    // ------------------------------------------------------------------------
    // Right Assistant Panel & Popover Rendering
    // ------------------------------------------------------------------------
    getFilteredIssues() {
      const all = this.analysis.issues || [];
      if (this.activeCategory === "all") return all;
      return all.filter(it => it.category === this.activeCategory);
    },

    renderAssistantPanel() {
      const { score, counts, tones, metrics, effectiveVariant } = this.analysis;

      // Score SVG Gauge
      const numEl = document.getElementById("ews-score-num");
      const arcEl = document.getElementById("ews-score-arc");
      if (numEl) numEl.textContent = String(score);
      if (arcEl) {
        const circ = 2 * Math.PI * 26; // ~163.36
        const offset = circ * (1 - Math.max(0, Math.min(100, score)) / 100);
        arcEl.setAttribute("stroke-dashoffset", offset.toFixed(1));
        arcEl.setAttribute("stroke", score >= 85 ? "#0f766e" : (score >= 65 ? "#d97706" : "#dc2626"));
      }

      // Mobile badge
      const mobCount = document.getElementById("ews-mob-count");
      if (mobCount) mobCount.textContent = String(counts.total);

      // Tone pills
      const toneRow = document.getElementById("ews-tone-row");
      if (toneRow) {
        toneRow.innerHTML = (tones || []).map(t => `<span class="ews-tone-pill">🎭 ${escHtml(t)}</span>`).join("") +
          `<span class="ews-tone-pill">🌐 ${effectiveVariant === "uk" ? "UK English" : "US English"}</span>`;
      }

      // Mini readability metrics
      const fEl = document.getElementById("ews-m-flesch");
      const gEl = document.getElementById("ews-m-grade");
      const pEl = document.getElementById("ews-m-passive");
      if (fEl) fEl.textContent = metrics.words ? String(metrics.fleschEase) : "—";
      if (gEl) gEl.textContent = metrics.words ? `Gr. ${metrics.fkGrade}` : "—";
      if (pEl) pEl.textContent = metrics.words ? `${metrics.passivePct}%` : "—";

      // Category Filter Pills
      const filterRow = document.getElementById("ews-cat-filters");
      if (filterRow) {
        const cats = [
          { id: "all", label: "All", count: counts.total },
          { id: "correctness", label: "Correctness", count: counts.correctness },
          { id: "clarity", label: "Clarity", count: counts.clarity },
          { id: "engagement", label: "Engagement", count: counts.engagement },
          { id: "delivery", label: "Delivery", count: counts.delivery },
          { id: "consistency", label: "Consistency", count: counts.consistency }
        ];
        filterRow.innerHTML = cats.map(c => `
          <button type="button" class="ews-cat-pill${this.activeCategory === c.id ? " active" : ""}" data-cat="${c.id}">
            ${c.id !== "all" ? `<span class="ews-cat-dot ${c.id}"></span>` : ""}
            <span>${c.label}</span>
            <span>(${c.count})</span>
          </button>
        `).join("");
        filterRow.querySelectorAll("[data-cat]").forEach(btn => {
          btn.addEventListener("click", () => {
            this.activeCategory = btn.getAttribute("data-cat");
            this.renderAssistantPanel();
            if (this.mode === "docx") this.renderDocxCanvas();
            else this.scheduleOverlayRender();
          });
        });
      }

      // Accept All Safe count
      const visible = this.getFilteredIssues();
      const safeCount = visible.filter(it => it.safeAutoFix && it.replacement != null).length;
      const safeBtn = document.getElementById("ews-btn-accept-safe");
      if (safeBtn) {
        safeBtn.textContent = `✓ Accept All Safe (${safeCount})`;
        safeBtn.disabled = safeCount === 0;
      }

      // Suggestion Feed
      const feed = document.getElementById("ews-feed");
      if (!feed) return;
      if (!visible.length) {
        feed.innerHTML = `<div class="ews-empty-feed">
          <strong>✨ Looking sharp!</strong>
          ${counts.total === 0
            ? "No issues detected for your current writing goals and shielded scientific terms."
            : "No issues in this category. Select \"All\" to inspect other suggestions."}
        </div>`;
        return;
      }

      feed.innerHTML = visible.map(it => {
        const meta = CATEGORY_META[it.category] || { label: it.category };
        const origTxt = it.original ?? it.orig ?? "";
        const whyTxt = it.explanation ?? it.message ?? "";
        const diffHtml = it.replacement != null
          ? `<div class="ews-diff-box"><span class="ews-diff-old">${escHtml(origTxt)}</span><span>→</span><span class="ews-diff-new">${escHtml(it.replacement)}</span></div>`
          : `<div class="ews-diff-box"><span class="ews-diff-old" style="text-decoration:none;color:#5e5449;background:transparent">“${escHtml(origTxt.slice(0, 68))}${origTxt.length > 68 ? "…" : ""}”</span></div>`;
        return `<article class="ews-card cat-${it.category}${this.activeIssueId === it.id ? " is-active" : ""}" data-card-id="${it.id}">
          <div class="ews-card-head">
            <span class="ews-card-cat ${it.category}"><span class="ews-cat-dot ${it.category}"></span>${meta.label}</span>
            ${it.safeAutoFix ? `<span style="font-size:0.69rem;color:#0f766e;font-weight:600">Safe fix</span>` : ""}
          </div>
          <div class="ews-card-title">${escHtml(it.title)}</div>
          ${diffHtml}
          <p class="ews-card-why">${escHtml(whyTxt)}</p>
          <div class="ews-card-btns">
            ${it.replacement != null ? `<button type="button" class="ews-btn ews-btn-sm ews-btn-teal" data-act-accept="${it.id}">✓ Accept</button>` : ""}
            <button type="button" class="ews-btn ews-btn-sm" data-act-dismiss="${it.id}">Dismiss</button>
            ${it.wordForDict ? `<button type="button" class="ews-btn ews-btn-sm" data-act-dict="${escHtml(it.wordForDict)}">+ Dictionary</button>` : ""}
          </div>
        </article>`;
      }).join("");

      feed.querySelectorAll("[data-card-id]").forEach(card => {
        card.addEventListener("click", (e) => {
          if (e.target.closest("button")) return;
          this.scrollToIssue(card.getAttribute("data-card-id"));
        });
      });
      feed.querySelectorAll("[data-act-accept]").forEach(btn => {
        btn.addEventListener("click", (e) => { e.stopPropagation(); this.acceptIssue(btn.getAttribute("data-act-accept")); });
      });
      feed.querySelectorAll("[data-act-dismiss]").forEach(btn => {
        btn.addEventListener("click", (e) => { e.stopPropagation(); this.dismissIssue(btn.getAttribute("data-act-dismiss")); });
      });
      feed.querySelectorAll("[data-act-dict]").forEach(btn => {
        btn.addEventListener("click", (e) => { e.stopPropagation(); this.addWordToDictionary(btn.getAttribute("data-act-dict")); });
      });
    },

    renderStatusBar() {
      const m = this.analysis.metrics || {};
      const sw = document.getElementById("ews-stat-words");
      const sc = document.getElementById("ews-stat-chars");
      const sr = document.getElementById("ews-stat-read");
      const sh = document.getElementById("ews-stat-shield");
      const se = document.getElementById("ews-stat-engine");
      if (sw) sw.textContent = `${m.words || 0} word${m.words === 1 ? "" : "s"}`;
      if (sc) sc.textContent = `${m.chars || 0} chars`;
      if (sr) sr.textContent = `${formatDuration(m.readingTimeSec || 0)} read`;
      if (sh) sh.textContent = `🛡️ ${this.analysis.shieldedSpanCount || 0} scientific tokens shielded`;
      if (se) se.textContent = `⚡ ${this.lastEngineLabel} · ${this.lastElapsedMs} ms`;
    },

    selectIssue(issueId, anchorRect) {
      const issue = (this.analysis.issues || []).find(it => it.id === issueId);
      if (!issue) return;
      this.activeIssueId = issueId;

      // Highlight matching card in feed
      const feed = document.getElementById("ews-feed");
      if (feed) {
        feed.querySelectorAll(".ews-card").forEach(c => {
          const active = c.getAttribute("data-card-id") === issueId;
          c.classList.toggle("is-active", active);
          if (active) c.scrollIntoView({ behavior: "smooth", block: "nearest" });
        });
      }

      this.openPopoverForIssue(issue, anchorRect);
    },

    scrollToIssue(issueId) {
      this.activeIssueId = issueId;
      if (window.innerWidth <= 1020 && this.mobilePane === "assistant") {
        this.mobilePane = "editor";
        this.root.setAttribute("data-mobile-pane", "editor");
        this.root.querySelectorAll("[data-mob-tab]").forEach(b => b.classList.toggle("active", b.getAttribute("data-mob-tab") === "editor"));
      }
      if (this.mode === "docx") {
        this.renderDocxCanvas();
        const mark = document.querySelector(`#ews-docx-canvas [data-issue-id="${issueId}"]`);
        if (mark) {
          mark.scrollIntoView({ behavior: "smooth", block: "center" });
          setTimeout(() => this.openPopoverForIssue((this.analysis.issues || []).find(x => x.id === issueId), mark.getBoundingClientRect()), 220);
        }
      } else {
        this.renderDirectOverlay();
        const box = document.querySelector(`#ews-underline-overlay [data-issue-id="${issueId}"]`);
        if (box) {
          box.scrollIntoView({ behavior: "smooth", block: "center" });
          setTimeout(() => this.openPopoverForIssue((this.analysis.issues || []).find(x => x.id === issueId), box.getBoundingClientRect()), 220);
        }
      }
      this.renderAssistantPanel();
    },

    openPopoverForIssue(issue, anchorRect) {
      const pop = document.getElementById("ews-popover");
      if (!pop || !issue) return;
      const meta = CATEGORY_META[issue.category] || { label: issue.category };
      const origTxt = issue.original ?? issue.orig ?? "";
      const whyTxt = issue.explanation ?? issue.message ?? "";
      pop.innerHTML = `
        <div class="ews-card-head">
          <span class="ews-card-cat ${issue.category}"><span class="ews-cat-dot ${issue.category}"></span>${meta.label}</span>
          <button type="button" class="ews-btn ews-btn-sm" id="ews-pop-close" style="padding:2px 7px">✕</button>
        </div>
        <div class="ews-card-title">${escHtml(issue.title)}</div>
        ${issue.replacement != null
          ? `<div class="ews-diff-box"><span class="ews-diff-old">${escHtml(origTxt)}</span><span>→</span><span class="ews-diff-new">${escHtml(issue.replacement)}</span></div>`
          : ""}
        <p class="ews-card-why"><strong>Why?</strong> ${escHtml(whyTxt)}</p>
        <div class="ews-card-btns">
          ${issue.replacement != null ? `<button type="button" class="ews-btn ews-btn-sm ews-btn-teal" id="ews-pop-accept">✓ Accept</button>` : ""}
          <button type="button" class="ews-btn ews-btn-sm" id="ews-pop-dismiss">Dismiss</button>
          ${issue.wordForDict ? `<button type="button" class="ews-btn ews-btn-sm" id="ews-pop-dict">+ Add to Dictionary</button>` : ""}
        </div>
      `;

      pop.classList.add("open");
      const pw = pop.offsetWidth || 320;
      const ph = pop.offsetHeight || 170;
      const left = Math.max(12, Math.min(window.innerWidth - pw - 12, (anchorRect ? anchorRect.left : 80)));
      const belowTop = (anchorRect ? anchorRect.bottom + 8 : 120);
      const top = (belowTop + ph > window.innerHeight - 12 && anchorRect)
        ? Math.max(12, anchorRect.top - ph - 8)
        : belowTop;
      pop.style.left = `${left}px`;
      pop.style.top = `${top}px`;

      document.getElementById("ews-pop-close").addEventListener("click", () => this.closePopover());
      const acc = document.getElementById("ews-pop-accept");
      if (acc) acc.addEventListener("click", () => this.acceptIssue(issue.id));
      document.getElementById("ews-pop-dismiss").addEventListener("click", () => this.dismissIssue(issue.id));
      const dBtn = document.getElementById("ews-pop-dict");
      if (dBtn) dBtn.addEventListener("click", () => this.addWordToDictionary(issue.wordForDict));
    },

    closePopover() {
      const pop = document.getElementById("ews-popover");
      if (pop) pop.classList.remove("open");
    },

    // ------------------------------------------------------------------------
    // Adaptive Writing Goals Modal (Part 3)
    // ------------------------------------------------------------------------
    refreshGoalsLabels() {
      const domLabel = (DOMAIN_OPTIONS.find(d => d.id === this.goals.domain) || DOMAIN_OPTIONS[0]).name.split(" ")[0];
      const varLabel = this.goals.variant === "uk" ? "UK" : (this.goals.variant === "us" ? "US" : "Auto");
      const formLabel = this.goals.formality.charAt(0).toUpperCase() + this.goals.formality.slice(1);
      const sum = document.getElementById("ews-goals-summary");
      const line = document.getElementById("ews-assistant-goals-line");
      if (sum) sum.textContent = `${domLabel} · ${varLabel}`;
      if (line) line.textContent = `${domLabel} · ${formLabel} · ${varLabel} English${this.goals.stemPack ? " · STEM Shield" : ""}`;
    },

    setGoals(partial) {
      this.goals = { ...this.goals, ...partial };
      this.saveGoals();
      this.refreshGoalsLabels();
      this.runAnalysisSyncOrWorker();
    },

    openGoalsModal() {
      const draft = { ...this.goals };
      const renderModal = () => {
        const modal = document.getElementById("ews-modal");
        modal.innerHTML = `
          <div class="ews-modal-head">
            <h3>🎯 Set Writing Goals</h3>
            <button type="button" class="ews-btn ews-btn-sm" id="ews-m-close">✕</button>
          </div>
          <div class="ews-modal-body">
            <div>
              <span class="ews-field-label">Domain & Writing Type</span>
              <div class="ews-domain-grid">
                ${DOMAIN_OPTIONS.map(d => `
                  <button type="button" class="ews-domain-card${draft.domain === d.id ? " active" : ""}" data-g-domain="${d.id}">
                    <strong>${escHtml(d.name)}</strong>
                    <span>${escHtml(d.desc)}</span>
                  </button>
                `).join("")}
              </div>
            </div>

            <div>
              <span class="ews-field-label">Audience Level</span>
              <div class="ews-pill-group">
                ${[["general","General"],["knowledgeable","Knowledgeable"],["expert","Expert"]].map(([v,l]) =>
                  `<button type="button" class="ews-choice-pill${draft.audience === v ? " active" : ""}" data-g-aud="${v}">${l}</button>`
                ).join("")}
              </div>
            </div>

            <div>
              <span class="ews-field-label">Formality</span>
              <div class="ews-pill-group">
                ${[["informal","Informal"],["neutral","Neutral"],["formal","Formal"]].map(([v,l]) =>
                  `<button type="button" class="ews-choice-pill${draft.formality === v ? " active" : ""}" data-g-form="${v}">${l}</button>`
                ).join("")}
              </div>
            </div>

            <div>
              <span class="ews-field-label">English Dialect Variant</span>
              <div class="ews-pill-group">
                ${[["us","American English (US)"],["uk","British English (UK)"],["auto","Auto-Detect & Enforce Consistency"]].map(([v,l]) =>
                  `<button type="button" class="ews-choice-pill${draft.variant === v ? " active" : ""}" data-g-var="${v}">${l}</button>`
                ).join("")}
              </div>
            </div>

            <div>
              <span class="ews-field-label">Intent</span>
              <div class="ews-pill-group">
                ${[["inform","Inform"],["describe","Describe"],["convince","Convince"],["tell","Tell a Story"]].map(([v,l]) =>
                  `<button type="button" class="ews-choice-pill${draft.intent === v ? " active" : ""}" data-g-intent="${v}">${l}</button>`
                ).join("")}
              </div>
            </div>

            <label style="display:flex;align-items:center;gap:9px;font-size:0.84rem;font-weight:600;cursor:pointer;padding:8px 10px;border-radius:9px;background:#e6f4f1;color:#115e59">
              <input type="checkbox" id="ews-g-stem" ${draft.stemPack ? "checked" : ""} />
              <span>🛡️ Scientific & Technical Token Shielding (equations, chemical formulas, units, citations, DFT tags)</span>
            </label>
          </div>
          <div class="ews-modal-foot">
            <button type="button" class="ews-btn" id="ews-m-cancel">Cancel</button>
            <button type="button" class="ews-btn ews-btn-primary" id="ews-m-apply">✓ Apply Goals & Re-Check</button>
          </div>
        `;

        modal.querySelectorAll("[data-g-domain]").forEach(b => b.addEventListener("click", () => {
          draft.domain = b.getAttribute("data-g-domain");
          // Sensible automatic formality preset per domain (still freely overridable)
          if (draft.domain === "academic" || draft.domain === "cv") draft.formality = "formal";
          else if (draft.domain === "creative") draft.formality = "informal";
          else draft.formality = "neutral";
          renderModal();
        }));
        modal.querySelectorAll("[data-g-aud]").forEach(b => b.addEventListener("click", () => { draft.audience = b.getAttribute("data-g-aud"); renderModal(); }));
        modal.querySelectorAll("[data-g-form]").forEach(b => b.addEventListener("click", () => { draft.formality = b.getAttribute("data-g-form"); renderModal(); }));
        modal.querySelectorAll("[data-g-var]").forEach(b => b.addEventListener("click", () => { draft.variant = b.getAttribute("data-g-var"); renderModal(); }));
        modal.querySelectorAll("[data-g-intent]").forEach(b => b.addEventListener("click", () => { draft.intent = b.getAttribute("data-g-intent"); renderModal(); }));
        document.getElementById("ews-g-stem").addEventListener("change", (e) => { draft.stemPack = e.target.checked; });
        document.getElementById("ews-m-close").addEventListener("click", () => this.closeModal());
        document.getElementById("ews-m-cancel").addEventListener("click", () => this.closeModal());
        document.getElementById("ews-m-apply").addEventListener("click", () => {
          this.setGoals(draft);
          this.closeModal();
          this.showToast("Writing goals updated — document re-analyzed");
        });
      };

      renderModal();
      this.openModal();
    },

    // ------------------------------------------------------------------------
    // Equations (LaTeX + Live KaTeX Preview), Symbol Palette & Tables
    // ------------------------------------------------------------------------
    openMathModal(initialLatex, initialDisplay) {
      const modal = document.getElementById("ews-modal");
      modal.innerHTML = `
        <div class="ews-modal-head">
          <h3>∑ ${this.editingMathNode ? "Edit Equation" : "Insert LaTeX Equation"}</h3>
          <button type="button" class="ews-btn ews-btn-sm" id="ews-m-close">✕</button>
        </div>
        <div class="ews-modal-body">
          <div>
            <span class="ews-field-label">Quick Scientific Templates</span>
            <div class="ews-pill-group">
              ${MATH_TEMPLATES.map((t, i) => `<button type="button" class="ews-choice-pill" data-mt="${i}">${escHtml(t.label)}</button>`).join("")}
            </div>
          </div>
          <div>
            <label class="ews-field-label" for="ews-math-input">LaTeX Expression</label>
            <input id="ews-math-input" class="ews-input" type="text" value="${escHtml(initialLatex || "E_z = 0.5\\ \\text{V/Å}")}" placeholder="e.g. \\Delta E = E_{\\perp} - E_{\\parallel}" />
          </div>
          <div class="ews-pill-group">
            <button type="button" class="ews-choice-pill${!initialDisplay ? " active" : ""}" id="ews-math-inline">Inline ($...$)</button>
            <button type="button" class="ews-choice-pill${initialDisplay ? " active" : ""}" id="ews-math-display">Display Block ($$...$$)</button>
          </div>
          <div>
            <span class="ews-field-label">Live KaTeX Preview</span>
            <div class="ews-math-preview-box" id="ews-math-preview"></div>
          </div>
        </div>
        <div class="ews-modal-foot">
          ${this.editingMathNode ? `<button type="button" class="ews-btn" id="ews-math-delete" style="margin-right:auto;color:#dc2626">Delete Equation</button>` : ""}
          <button type="button" class="ews-btn" id="ews-m-cancel">Cancel</button>
          <button type="button" class="ews-btn ews-btn-primary" id="ews-math-save">✓ ${this.editingMathNode ? "Update" : "Insert"} Equation</button>
        </div>
      `;

      let isDisplay = !!initialDisplay;
      const input = document.getElementById("ews-math-input");
      const preview = document.getElementById("ews-math-preview");
      const updatePreview = () => {
        const eng = global.DOCX_ROUNDTRIP_ENGINE;
        preview.innerHTML = eng ? eng.renderLatexToHtml(input.value, isDisplay) : escHtml(input.value);
      };
      updatePreview();

      input.addEventListener("input", updatePreview);
      modal.querySelectorAll("[data-mt]").forEach(btn => {
        btn.addEventListener("click", () => {
          input.value = MATH_TEMPLATES[parseInt(btn.getAttribute("data-mt"), 10)].latex;
          updatePreview();
        });
      });
      document.getElementById("ews-math-inline").addEventListener("click", () => {
        isDisplay = false;
        document.getElementById("ews-math-inline").classList.add("active");
        document.getElementById("ews-math-display").classList.remove("active");
        updatePreview();
      });
      document.getElementById("ews-math-display").addEventListener("click", () => {
        isDisplay = true;
        document.getElementById("ews-math-display").classList.add("active");
        document.getElementById("ews-math-inline").classList.remove("active");
        updatePreview();
      });

      document.getElementById("ews-m-close").addEventListener("click", () => this.closeModal());
      document.getElementById("ews-m-cancel").addEventListener("click", () => this.closeModal());
      const delBtn = document.getElementById("ews-math-delete");
      if (delBtn) {
        delBtn.addEventListener("click", () => {
          this.pushUndoState();
          this.editingMathNode.remove();
          this.editingMathNode = null;
          this.closeModal();
          this.runAnalysisNow();
        });
      }
      document.getElementById("ews-math-save").addEventListener("click", () => {
        const latex = input.value.trim();
        if (!latex) return;
        this.pushUndoState();
        if (this.editingMathNode) {
          this.editingMathNode.setAttribute("data-latex", latex);
          this.editingMathNode.setAttribute("data-display", isDisplay ? "true" : "false");
          renderMathChipsInContainer(document.getElementById("ews-rich-editor"));
          this.editingMathNode = null;
        } else {
          this.restoreSelection();
          const span = document.createElement("span");
          span.className = "ews-math-node";
          span.setAttribute("contenteditable", "false");
          span.setAttribute("data-latex", latex);
          span.setAttribute("data-display", isDisplay ? "true" : "false");
          const sel = window.getSelection();
          if (sel && sel.rangeCount > 0) {
            const range = sel.getRangeAt(0);
            range.deleteContents();
            range.insertNode(span);
            const space = document.createTextNode("\u00A0");
            span.after(space);
            range.setStartAfter(space);
            range.collapse(true);
            sel.removeAllRanges();
            sel.addRange(range);
          } else {
            document.getElementById("ews-rich-editor").appendChild(span);
          }
          renderMathChipsInContainer(document.getElementById("ews-rich-editor"));
        }
        this.closeModal();
        this.runAnalysisNow();
        this.scheduleAutosave();
      });

      this.openModal();
      setTimeout(() => input.focus(), 50);
    },

    toggleSymbolPalette(anchorEl) {
      const pop = document.getElementById("ews-symbol-popover");
      if (!pop) return;
      if (pop.classList.contains("open")) {
        pop.classList.remove("open");
        return;
      }

      const renderPalette = () => {
        const activeTabObj = SYMBOL_TABS.find(t => t.id === this.activeSymbolTab) || SYMBOL_TABS[0];
        pop.innerHTML = `
          <div class="ews-card-head">
            <strong style="font-size:0.84rem">Ω Scientific & Special Symbols</strong>
            <button type="button" class="ews-btn ews-btn-sm" id="ews-sym-close" style="padding:2px 7px">✕</button>
          </div>
          <div class="ews-sym-tabs">
            ${SYMBOL_TABS.map(t => `<button type="button" class="ews-sym-tab${t.id === this.activeSymbolTab ? " active" : ""}" data-sym-tab="${t.id}">${t.label}</button>`).join("")}
          </div>
          <div class="ews-sym-grid">
            ${activeTabObj.items.map(ch => `<button type="button" class="ews-sym-btn" data-sym="${escHtml(ch)}">${escHtml(ch)}</button>`).join("")}
          </div>
        `;
        pop.querySelector("#ews-sym-close").addEventListener("click", () => pop.classList.remove("open"));
        pop.querySelectorAll("[data-sym-tab]").forEach(btn => {
          btn.addEventListener("click", () => {
            this.activeSymbolTab = btn.getAttribute("data-sym-tab");
            renderPalette();
          });
        });
        pop.querySelectorAll("[data-sym]").forEach(btn => {
          btn.addEventListener("click", () => {
            const sym = btn.getAttribute("data-sym");
            this.pushUndoState();
            this.restoreSelection();
            try { document.execCommand("insertText", false, sym); } catch (_) {}
            this.saveCurrentSelection();
            this.scheduleAnalysis();
          });
        });
      };

      renderPalette();
      pop.classList.add("open");
      const rect = anchorEl.getBoundingClientRect();
      const left = Math.max(12, Math.min(window.innerWidth - 372, rect.left));
      pop.style.left = `${left}px`;
      pop.style.top = `${rect.bottom + 6}px`;
    },

    openTableModal() {
      const modal = document.getElementById("ews-modal");
      modal.innerHTML = `
        <div class="ews-modal-head">
          <h3>⊞ Insert Scientific Table</h3>
          <button type="button" class="ews-btn ews-btn-sm" id="ews-m-close">✕</button>
        </div>
        <div class="ews-modal-body">
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
            <div>
              <label class="ews-field-label" for="ews-tbl-rows">Rows (including header)</label>
              <input id="ews-tbl-rows" class="ews-input" type="number" min="2" max="20" value="3" />
            </div>
            <div>
              <label class="ews-field-label" for="ews-tbl-cols">Columns</label>
              <input id="ews-tbl-cols" class="ews-input" type="number" min="2" max="10" value="3" />
            </div>
          </div>
          <p class="ews-card-why">Tables export natively as Word &lt;w:tbl&gt; tables and Markdown pipes.</p>
        </div>
        <div class="ews-modal-foot">
          <button type="button" class="ews-btn" id="ews-m-cancel">Cancel</button>
          <button type="button" class="ews-btn ews-btn-primary" id="ews-tbl-insert">✓ Insert Table</button>
        </div>
      `;
      document.getElementById("ews-m-close").addEventListener("click", () => this.closeModal());
      document.getElementById("ews-m-cancel").addEventListener("click", () => this.closeModal());
      document.getElementById("ews-tbl-insert").addEventListener("click", () => {
        const rows = Math.max(2, Math.min(20, parseInt(document.getElementById("ews-tbl-rows").value, 10) || 3));
        const cols = Math.max(2, Math.min(10, parseInt(document.getElementById("ews-tbl-cols").value, 10) || 3));
        let html = `<table><thead><tr>${Array.from({ length: cols }, (_, c) => `<th>Header ${c + 1}</th>`).join("")}</tr></thead><tbody>`;
        for (let r = 1; r < rows; r++) {
          html += `<tr>${Array.from({ length: cols }, () => `<td>Value</td>`).join("")}</tr>`;
        }
        html += `</tbody></table><p><br></p>`;
        this.pushUndoState();
        this.restoreSelection();
        try { document.execCommand("insertHTML", false, html); } catch (_) {}
        this.closeModal();
        this.runAnalysisNow();
      });
      this.openModal();
    },

    // ------------------------------------------------------------------------
    // Personal & STEM Dictionary Manager
    // ------------------------------------------------------------------------
    openDictionaryModal() {
      const shield = global.ENGLISH_TOKEN_SHIELD;
      const renderDict = () => {
        const words = shield ? shield.loadPersonalDictionary() : [];
        const modal = document.getElementById("ews-modal");
        modal.innerHTML = `
          <div class="ews-modal-head">
            <h3>📖 Personal & STEM Terminology Dictionary</h3>
            <button type="button" class="ews-btn ews-btn-sm" id="ews-m-close">✕</button>
          </div>
          <div class="ews-modal-body">
            <label style="display:flex;align-items:center;gap:9px;font-size:0.84rem;font-weight:600;cursor:pointer;padding:9px 11px;border-radius:9px;background:#e6f4f1;color:#115e59">
              <input type="checkbox" id="ews-dict-stem" ${this.goals.stemPack ? "checked" : ""} />
              <span>Enable Built-In STEM / Physics / Materials / Medical Pack (${shield ? shield.STEM_TERMS.size : 0} terms + chemical formulas)</span>
            </label>
            <div style="display:flex;gap:8px">
              <input id="ews-dict-new" class="ews-input" type="text" placeholder="Add custom word, acronym, or author surname..." />
              <button type="button" class="ews-btn ews-btn-teal" id="ews-dict-add">+ Add</button>
            </div>
            <div>
              <span class="ews-field-label">Your Saved Personal Words (${words.length})</span>
              <div class="ews-list-box">
                ${words.length
                  ? words.map(w => `<div class="ews-list-row"><strong>${escHtml(w)}</strong><button type="button" class="ews-btn ews-btn-sm" data-dict-rm="${escHtml(w)}">Remove</button></div>`).join("")
                  : `<div class="ews-card-why" style="padding:8px">No custom words added yet. Click "+ Dictionary" on any spelling card or add one above.</div>`}
              </div>
            </div>
          </div>
          <div class="ews-modal-foot">
            <button type="button" class="ews-btn ews-btn-primary" id="ews-m-done">Done</button>
          </div>
        `;
        document.getElementById("ews-dict-stem").addEventListener("change", (e) => {
          this.setGoals({ stemPack: e.target.checked });
        });
        document.getElementById("ews-dict-add").addEventListener("click", () => {
          const v = document.getElementById("ews-dict-new").value.trim();
          if (v && shield) {
            shield.addWordToPersonalDictionary(v);
            this.runAnalysisNow();
            renderDict();
          }
        });
        modal.querySelectorAll("[data-dict-rm]").forEach(btn => {
          btn.addEventListener("click", () => {
            if (shield) shield.removeWordFromPersonalDictionary(btn.getAttribute("data-dict-rm"));
            this.runAnalysisNow();
            renderDict();
          });
        });
        document.getElementById("ews-m-close").addEventListener("click", () => this.closeModal());
        document.getElementById("ews-m-done").addEventListener("click", () => this.closeModal());
      };
      renderDict();
      this.openModal();
    },

    // ------------------------------------------------------------------------
    // Autosave & Local Version Snapshots
    // ------------------------------------------------------------------------
    scheduleAutosave() {
      clearTimeout(this.pendingTimers.autosave);
      this.pendingTimers.autosave = setTimeout(() => this.performAutosave(), 900);
    },

    performAutosave() {
      if (this.mode !== "direct") return;
      const ed = document.getElementById("ews-rich-editor");
      if (!ed) return;
      try {
        const now = new Date();
        const ts = now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
        localStorage.setItem(STORAGE_DRAFT_KEY, JSON.stringify({
          title: this.docTitle,
          html: ed.innerHTML,
          savedAt: now.toISOString()
        }));
        this.lastSavedAt = ts;
        const el = document.getElementById("ews-stat-saved");
        if (el) el.textContent = `Autosaved ${ts}`;
      } catch (_) {}
    },

    restoreAutosave() {
      try {
        const raw = localStorage.getItem(STORAGE_DRAFT_KEY);
        if (!raw) return false;
        const d = JSON.parse(raw);
        if (!d || !d.html || !d.html.replace(/<[^>]+>/g, "").trim()) return false;
        this.docTitle = d.title || "Untitled Document";
        const ti = document.getElementById("ews-doc-title");
        if (ti) ti.value = this.docTitle;
        const ed = document.getElementById("ews-rich-editor");
        if (ed) {
          ed.innerHTML = d.html;
          renderMathChipsInContainer(ed);
        }
        this.originalPlainText = this.getPlainText();
        return true;
      } catch (_) {
        return false;
      }
    },

    loadSnapshots() {
      try { return JSON.parse(localStorage.getItem(STORAGE_SNAPSHOTS_KEY) || "[]"); } catch (_) { return []; }
    },

    saveSnapshotNow() {
      const snaps = this.loadSnapshots();
      const ed = document.getElementById("ews-rich-editor");
      const snap = {
        id: "snap_" + Date.now(),
        title: this.docTitle,
        words: this.analysis.metrics?.words || 0,
        score: this.analysis.score || 100,
        createdAt: new Date().toLocaleString(),
        html: this.mode === "direct" && ed ? ed.innerHTML : `<p>${escHtml(this.getPlainText()).replace(/\n\n/g, "</p><p>")}</p>`
      };
      snaps.unshift(snap);
      try { localStorage.setItem(STORAGE_SNAPSHOTS_KEY, JSON.stringify(snaps.slice(0, 15))); } catch (_) {}
      this.showToast("Saved local version snapshot");
      return snaps;
    },

    openSnapshotsModal() {
      const renderSnaps = () => {
        const snaps = this.loadSnapshots();
        const modal = document.getElementById("ews-modal");
        modal.innerHTML = `
          <div class="ews-modal-head">
            <h3>🕒 Local Version Snapshots</h3>
            <button type="button" class="ews-btn ews-btn-sm" id="ews-m-close">✕</button>
          </div>
          <div class="ews-modal-body">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
              <span class="ews-card-why">Snapshots are stored privately in your browser (localStorage).</span>
              <button type="button" class="ews-btn ews-btn-sm ews-btn-teal" id="ews-snap-save">+ Save Snapshot Now</button>
            </div>
            <div class="ews-list-box">
              ${snaps.length
                ? snaps.map(s => `<div class="ews-list-row">
                    <div><strong>${escHtml(s.title)}</strong><div style="font-size:0.74rem;color:#5e5449">${escHtml(s.createdAt)} · ${s.words} words · Score ${s.score}</div></div>
                    <div style="display:flex;gap:5px">
                      <button type="button" class="ews-btn ews-btn-sm ews-btn-primary" data-snap-restore="${s.id}">Restore</button>
                      <button type="button" class="ews-btn ews-btn-sm" data-snap-del="${s.id}">✕</button>
                    </div>
                  </div>`).join("")
                : `<div class="ews-card-why" style="padding:10px">No snapshots saved yet. Click "Save Snapshot Now" to bookmark your current draft.</div>`}
            </div>
          </div>
          <div class="ews-modal-foot">
            <button type="button" class="ews-btn" id="ews-m-done">Close</button>
          </div>
        `;
        document.getElementById("ews-snap-save").addEventListener("click", () => { this.saveSnapshotNow(); renderSnaps(); });
        modal.querySelectorAll("[data-snap-restore]").forEach(b => {
          b.addEventListener("click", () => {
            const target = snaps.find(s => s.id === b.getAttribute("data-snap-restore"));
            if (target) {
              this.loadDirectHtml(target.html, target.title);
              this.closeModal();
              this.showToast(`Restored snapshot: ${target.title}`);
            }
          });
        });
        modal.querySelectorAll("[data-snap-del]").forEach(b => {
          b.addEventListener("click", () => {
            const id = b.getAttribute("data-snap-del");
            const next = snaps.filter(s => s.id !== id);
            try { localStorage.setItem(STORAGE_SNAPSHOTS_KEY, JSON.stringify(next)); } catch (_) {}
            renderSnaps();
          });
        });
        document.getElementById("ews-m-close").addEventListener("click", () => this.closeModal());
        document.getElementById("ews-m-done").addEventListener("click", () => this.closeModal());
      };
      renderSnaps();
      this.openModal();
    },

    openModal() {
      const bd = document.getElementById("ews-modal-backdrop");
      if (bd) bd.classList.add("open");
    },

    closeModal() {
      const bd = document.getElementById("ews-modal-backdrop");
      if (bd) bd.classList.remove("open");
    },

    // ------------------------------------------------------------------------
    // Exports (Clean .docx, Track Changes .docx, Direct .docx, PDF, MD, HTML, TXT)
    // ------------------------------------------------------------------------
    async exportCleanDocx() {
      if (!this.docxSession) throw new Error("No active .docx archive.");
      return global.DOCX_ROUNDTRIP_ENGINE.exportCleanDocx(this.docxSession);
    },

    async exportTrackChangesDocx() {
      if (!this.docxSession) throw new Error("No active .docx archive.");
      const auth = global.STATE && global.STATE.auth;
      const author = (auth && (auth.name || (auth.user && auth.user.name))) || "English Writing Studio";
      return global.DOCX_ROUNDTRIP_ENGINE.exportTrackChangesDocx(this.docxSession, { author });
    },

    async downloadDocxClean() {
      try {
        const res = await this.exportCleanDocx();
        const base = (this.docxSession.filename || "document.docx").replace(/\.docx$/i, "");
        global.DOCX_ROUNDTRIP_ENGINE.triggerBlobDownload(res.blob, `${base}_clean_revised.docx`);
        this.showToast(`Downloaded Clean Revised .docx (${res.patchedParagraphCount} paragraphs patched losslessly)`);
      } catch (err) {
        this.showToast(`Export error: ${err.message || err}`);
      }
    },

    async downloadDocxTrackChanges() {
      try {
        const res = await this.exportTrackChangesDocx();
        const base = (this.docxSession.filename || "document.docx").replace(/\.docx$/i, "");
        global.DOCX_ROUNDTRIP_ENGINE.triggerBlobDownload(res.blob, `${base}_track_changes.docx`);
        this.showToast(`Downloaded Word Track Changes .docx (${res.totalOpCount} native <w:del>/<w:ins> revisions)`);
      } catch (err) {
        this.showToast(`Export error: ${err.message || err}`);
      }
    },

    async handleExportAction(type) {
      const eng = global.DOCX_ROUNDTRIP_ENGINE;
      const safeName = (this.docTitle || "document").replace(/[^\w\- ]+/g, "").trim() || "document";
      const editor = document.getElementById("ews-rich-editor");

      if (type === "docx-clean") return this.downloadDocxClean();
      if (type === "docx-track") return this.downloadDocxTrackChanges();

      if (type === "direct-docx" && editor) {
        const res = await eng.exportDirectDocx(editor, safeName);
        eng.triggerBlobDownload(res.blob, res.filename);
        this.showToast(`Downloaded ${res.filename} (with native Word OMML math)`);
      } else if (type === "pdf") {
        const bodyHtml = this.mode === "docx"
          ? document.getElementById("ews-docx-canvas").innerHTML
          : (editor ? editor.innerHTML : "");
        eng.printDocumentToPdf(this.docTitle, bodyHtml);
      } else if (type === "md" && editor) {
        const md = eng.htmlToMarkdown(editor);
        eng.triggerBlobDownload(new Blob([md], { type: "text/markdown;charset=utf-8" }), `${safeName}.md`);
        this.showToast(`Exported ${safeName}.md`);
      } else if (type === "html" && editor) {
        const html = `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><title>${escHtml(this.docTitle)}</title></head><body>${editor.innerHTML}</body></html>`;
        eng.triggerBlobDownload(new Blob([html], { type: "text/html;charset=utf-8" }), `${safeName}.html`);
        this.showToast(`Exported ${safeName}.html`);
      } else if (type === "txt") {
        const txt = this.getPlainText();
        eng.triggerBlobDownload(new Blob([txt], { type: "text/plain;charset=utf-8" }), `${safeName}.txt`);
        this.showToast(`Exported ${safeName}.txt`);
      }
    },

    // ------------------------------------------------------------------------
    // Cross-Tool Suite Bridges (Part 0)
    // ------------------------------------------------------------------------
    sendToSuiteTool(target) {
      const revised = this.getPlainText();
      if (!revised.trim()) {
        this.showToast("Document is empty — write or open a file first.");
        return;
      }

      if (target === "plagiarism") {
        if (typeof global.switchTab === "function") global.switchTab("manuscript");
        setTimeout(() => {
          if (typeof global.switchManuscriptSubTab === "function") global.switchManuscriptSubTab("plagiarism");
          const ta = document.getElementById("plag-text-input");
          if (ta) {
            ta.value = revised;
            ta.dispatchEvent(new Event("input", { bubbles: true }));
          }
        }, 120);
        this.showToast("Sent revised text to Duplicate / Plagiarism Check");
      } else if (target === "finder") {
        if (typeof global.switchTab === "function") global.switchTab("manuscript");
        setTimeout(() => {
          if (typeof global.switchManuscriptSubTab === "function") global.switchManuscriptSubTab("finder");
          global.currentPlagResults = { fullText: revised, title: this.docTitle };
          const absEl = document.getElementById("jf-abstract-input") || document.getElementById("jf-title-input");
          if (typeof global.importFromPlagiarismTab === "function") {
            try { global.importFromPlagiarismTab(); } catch (_) {}
          }
          if (absEl && !absEl.value.trim()) {
            absEl.value = revised;
            absEl.dispatchEvent(new Event("input", { bubbles: true }));
          }
        }, 120);
        this.showToast("Sent manuscript text to AI Journal Finder");
      } else if (target === "diff") {
        const orig = this.originalPlainText || revised;
        if (typeof global.switchTab === "function") global.switchTab("manuscript");
        setTimeout(() => {
          if (typeof global.switchManuscriptSubTab === "function") global.switchManuscriptSubTab("diff");
          const taA = document.getElementById("diff-text-a");
          const taB = document.getElementById("diff-text-b");
          if (taA) { taA.value = orig; taA.dispatchEvent(new Event("input", { bubbles: true })); }
          if (taB) { taB.value = revised; taB.dispatchEvent(new Event("input", { bubbles: true })); }
          if (typeof global.runDocumentComparison === "function") {
            try { global.runDocumentComparison(); } catch (_) {}
          }
        }, 120);
        this.showToast("Loaded Original vs. Revised text into Compare 2 Files");
      } else if (target === "editorial") {
        if (typeof global.switchTab === "function") global.switchTab("news");
        setTimeout(() => {
          if (typeof global.openNewsEditorModal === "function") {
            try { global.openNewsEditorModal(); } catch (_) {}
            const bodyEl = document.getElementById("news-ed-content") || document.getElementById("news-editor-content");
            if (bodyEl) bodyEl.value = revised;
          }
        }, 160);
        this.showToast("Opened revised draft in Editorial Desk");
      }
    },

    // ------------------------------------------------------------------------
    // Toast & Public Diagnostic Snapshot
    // ------------------------------------------------------------------------
    showToast(msg) {
      const t = document.getElementById("ews-toast");
      if (!t) return;
      t.textContent = msg;
      t.classList.add("show");
      clearTimeout(this._toastTimer);
      this._toastTimer = setTimeout(() => t.classList.remove("show"), 3200);
    },

    onStudioFullscreenChanged() {
      const isFs = document.body.classList.contains("studio-fs-extension-english-studio");
      const btn = document.getElementById("ews-btn-fullscreen");
      if (btn) btn.textContent = isFs ? "✕ Exit Fullscreen" : "⛶ Fullscreen";
      this.scheduleOverlayRender();
    },

    getState() {
      return {
        mode: this.mode,
        viewMode: this.viewMode,
        docTitle: this.docTitle,
        goals: { ...this.goals },
        analysis: this.analysis,
        docxStats: this.docxSession ? this.docxSession.stats : null
      };
    }
  };

  global.EnglishWritingStudio = Studio;
})(typeof window !== "undefined" ? window : self);
