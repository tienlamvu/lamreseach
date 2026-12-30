// ============================================================================
// PDF Reader & Converter Extension Studio — Unified UI Controller (v427)
// Wires:
//   - Shared Document Session Bar (Multi-PDF Tabs + Cross-Tool Suite Bridges)
//   - Tab 1: Pro PDF Reader & Full Annotator/Editor (Part 1 & Part 2)
//   - Tab 2: Visual Page Studio & Multi-Purpose Toolbox (Part 3)
//   - Tab 3 & Tab 4: File Converter & OCR/Asset Extractor (Phase 2 Gate)
// ============================================================================

(function (global) {
  "use strict";

  let _initialized = false;
  let _keysBound = false;
  let _sigTab = "draw"; // draw | type | upload
  let _sigPadDirty = false;
  let _wmImageState = { bytes: null, isPng: true, name: "" };

  function _esc(s) {
    return String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  function _toast(msg, type = "info") {
    if (typeof global.showToast === "function") global.showToast(msg, type);
  }
  function _core() { return global.PdfReaderCore; }
  function _ann() { return global.PdfAnnotator; }
  function _tb() { return global.PdfPageToolbox; }

  function init(modeParam) {
    const root = document.getElementById("pdf-studio-root");
    if (!root) return;
    const validModes = ["reader", "toolbox", "converter", "ocr"];
    if (modeParam && validModes.includes(String(modeParam).toLowerCase())) {
      _core().SESSION.activeSubTab = String(modeParam).toLowerCase();
    }
    if (!_initialized) {
      _initialized = true;
      _bindGlobalShortcuts();
    }
    renderAll();
  }

  function _bindGlobalShortcuts() {
    if (_keysBound) return;
    _keysBound = true;
    document.addEventListener("keydown", (ev) => {
      const pane = document.getElementById("tab-extension-pdf");
      if (!pane || !pane.classList.contains("active")) return;
      const tag = (ev.target?.tagName || "").toLowerCase();
      const inEdit = tag === "input" || tag === "textarea" || tag === "select" || Boolean(ev.target?.isContentEditable);
      const doc = _core().getActiveDoc();

      if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "f") {
        if (!doc || _core().SESSION.activeSubTab !== "reader") return;
        ev.preventDefault();
        toggleSearchBar(true);
        return;
      }
      if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "z" && !inEdit) {
        if (!doc) return;
        ev.preventDefault();
        if (ev.shiftKey) _ann().redo(doc);
        else _ann().undo(doc);
        return;
      }
      if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "y" && !inEdit) {
        if (!doc) return;
        ev.preventDefault();
        _ann().redo(doc);
        return;
      }
      if (ev.key === "Escape") {
        const sigModal = document.getElementById("pdfx-sig-modal");
        if (sigModal && sigModal.classList.contains("open")) { closeSignatureModal(); return; }
        if (_core().SESSION.searchBarOpen) { toggleSearchBar(false); return; }
        if (_core().SESSION.fullscreen) { toggleFullscreen(false); return; }
      }
      if (inEdit || !doc || _core().SESSION.activeSubTab !== "reader") return;

      if (ev.key === "ArrowRight" || ev.key === "j" || ev.key === "J") {
        ev.preventDefault(); goToPage(doc.page + 1);
      } else if (ev.key === "ArrowLeft" || ev.key === "k" || ev.key === "K") {
        ev.preventDefault(); goToPage(doc.page - 1);
      } else if (ev.key === "+" || ev.key === "=") {
        ev.preventDefault(); adjustZoom(0.15);
      } else if (ev.key === "-") {
        ev.preventDefault(); adjustZoom(-0.15);
      } else if ((ev.key === "f" || ev.key === "F") && !ev.ctrlKey && !ev.metaKey && !ev.altKey) {
        ev.preventDefault(); toggleFullscreen();
      }
    });
  }

  // ---------- Master Shell Render ----------
  function renderAll() {
    const root = document.getElementById("pdf-studio-root");
    if (!root) return;
    const S = _core().SESSION;
    const doc = _core().getActiveDoc();
    const canBridge = !global.AccessControl || global.AccessControl.canAccessModule("manuscript");

    const docTabsHtml = S.docs.length
      ? `<div class="pdfx-doctabs-strip" role="tablist" aria-label="Open PDF Documents">
          ${S.docs.map(d => `
            <div class="pdfx-doctab${d.id === doc?.id ? " active" : ""}" role="tab" tabindex="0"
              onclick="PdfExtensionStudio.selectDoc('${d.id}')" title="${_esc(d.name)} (${d.pageCount} pages, ${_core().formatBytes(d.size)})">
              <span>📄</span>
              <span class="pdfx-doctab-name">${_esc(d.name)}</span>
              <span class="pdfx-doctab-meta">${d.pageCount}p</span>
              <button type="button" class="pdfx-doctab-close" aria-label="Close document"
                onclick="event.stopPropagation(); PdfExtensionStudio.closeDoc('${d.id}')">×</button>
            </div>
          `).join("")}
        </div>`
      : "";

    root.innerHTML = `
      <input type="file" id="pdfx-open-file-in" accept=".pdf,application/pdf" multiple style="display:none;"
        onchange="PdfExtensionStudio.handleFileInput(event)" />

      <!-- Shared Document Session Bar & 4-Tab Header -->
      <div class="pdfx-topbar-card">
        <div class="pdfx-session-row">
          <div class="pdfx-brand-block">
            <div class="pdfx-brand-ico">📑</div>
            <div>
              <div class="pdfx-brand-title">
                PDF Reader &amp; Converter Studio
                <span class="pdfx-privacy-pill">🔒 100% Local &amp; Private</span>
              </div>
              <div class="pdfx-brand-sub">
                Pro academic PDF viewer, annotator, form filler, page organizer &amp; multi-format file converter — runs directly in your browser.
              </div>
            </div>
          </div>

          <div class="pdfx-session-actions">
            <button type="button" class="pdfx-tbtn is-primary" onclick="document.getElementById('pdfx-open-file-in').click()">
              📂 Open PDF(s)
            </button>
            <button type="button" class="pdfx-tbtn" onclick="PdfExtensionStudio.loadSamplePaper()" title="Generate a 4-page scientific PDF with figure, table, bookmarks & AcroForm">
              🧪 Load Sample Paper
            </button>
            ${doc && canBridge ? `
              <div class="pdfx-bridge-group">
                <span class="pdfx-bridge-lbl">Send to:</span>
                <button type="button" class="pdfx-tbtn" onclick="PdfExtensionStudio.bridgeToSuite('finder')" title="Send extracted title & abstract to AI Journal Finder">🎯 Journal Finder</button>
                <button type="button" class="pdfx-tbtn" onclick="PdfExtensionStudio.bridgeToSuite('plagiarism')" title="Send extracted manuscript text to Duplicate / Plagiarism Check">🛡️ Plagiarism</button>
                <button type="button" class="pdfx-tbtn" onclick="PdfExtensionStudio.bridgeToSuite('diff')" title="Send document text to Compare 2 Word / PDF Files">⚖️ Compare Files</button>
              </div>
            ` : ""}
          </div>
        </div>

        ${docTabsHtml}

        <div class="pdfx-subtabs-row">
          <div class="pdfx-subtabs-bar" role="tablist" aria-label="PDF Studio Modes">
            <button type="button" class="pdfx-subtab-btn${S.activeSubTab === "reader" ? " active" : ""}" data-pdfx-tab="reader"
              onclick="PdfExtensionStudio.switchSubTab('reader')">📖 Reader &amp; Editor</button>
            <button type="button" class="pdfx-subtab-btn${S.activeSubTab === "toolbox" ? " active" : ""}" data-pdfx-tab="toolbox"
              onclick="PdfExtensionStudio.switchSubTab('toolbox')">🧩 Page Studio &amp; Toolbox</button>
            <button type="button" class="pdfx-subtab-btn${S.activeSubTab === "converter" ? " active" : ""}" data-pdfx-tab="converter"
              onclick="PdfExtensionStudio.switchSubTab('converter')">🔄 File Converter <span class="pdfx-phase-badge">Phase 2</span></button>
            <button type="button" class="pdfx-subtab-btn${S.activeSubTab === "ocr" ? " active" : ""}" data-pdfx-tab="ocr"
              onclick="PdfExtensionStudio.switchSubTab('ocr')">🔍 OCR &amp; Asset Extractor <span class="pdfx-phase-badge">Phase 2</span></button>
          </div>
          ${doc ? `<div style="font-size:11.6px; color:var(--text-muted); font-weight:600;">
            Active: <strong>${_esc(doc.name)}</strong> · ${doc.pageCount} page${doc.pageCount === 1 ? "" : "s"} · ${_core().formatBytes(doc.size)} · ${_ann().listAllAnnotations(doc).length} annotation(s)
          </div>` : ""}
        </div>
      </div>

      <!-- Active Workspace Stage -->
      <div id="pdfx-stage-mount"></div>

      <!-- Signature Studio Modal -->
      <div id="pdfx-sig-modal" class="pdfx-modal-ov" role="dialog" aria-modal="true" aria-label="Digital Signature Studio"
        onclick="if(event.target===this)PdfExtensionStudio.closeSignatureModal()">
        <div class="pdfx-modal-box" id="pdfx-sig-modal-box"></div>
      </div>
    `;

    _renderActiveSubTab();
  }

  function _renderActiveSubTab() {
    const mount = document.getElementById("pdfx-stage-mount");
    if (!mount) return;
    const S = _core().SESSION;
    const doc = _core().getActiveDoc();

    if (S.activeSubTab === "converter") {
      mount.innerHTML = `
        <div class="pdfx-phase2-card">
          <div style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:8px;">
            <div>
              <h3 style="margin:0; font-family:var(--font-serif,Georgia,serif); font-size:18px;">🔄 Universal Multi-Format File Converter Hub (Phase 2)</h3>
              <p style="margin:4px 0 0; font-size:12.8px; color:var(--text-muted);">Scheduled immediately for Phase 2 upon your confirmation of Phase 1 (Reader, Annotator &amp; Page Studio).</p>
            </div>
            <span class="pdfx-phase-badge" style="font-size:11.5px; padding:4px 10px;">Ready for Phase 2 Activation</span>
          </div>
          <div class="pdfx-phase2-grid">
            <div class="pdfx-phase2-tile"><h4>📄 PDF → Word (.docx)</h4><p>Genuine OOXML via <code>docx</code>: Mode A Multi-Column Editable Flow (de-hyphenation, tables, figures), Mode B Exact Visual Layout, and Mode C Auto-OCR.</p></div>
            <div class="pdfx-phase2-tile"><h4>📊 PDF → Excel (.xlsx) &amp; CSV</h4><p>Spatial X/Y table detector with interactive column-boundary preview and genuine multi-sheet SheetJS export.</p></div>
            <div class="pdfx-phase2-tile"><h4>📽️ PDF → PowerPoint (.pptx) &amp; Images</h4><p>16:9 / 4:3 slides via PptxGenJS plus 150/300/600 DPI PNG, JPG, WebP batch ZIP export.</p></div>
            <div class="pdfx-phase2-tile"><h4>📥 Word / Images / MD / Excel → PDF</h4><p>Convert .docx (Mammoth), batch images, Markdown+KaTeX, HTML, and .xlsx/.csv cleanly into paginated PDFs.</p></div>
          </div>
        </div>
      `;
      return;
    }

    if (S.activeSubTab === "ocr") {
      mount.innerHTML = `
        <div class="pdfx-phase2-card">
          <div style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:8px;">
            <div>
              <h3 style="margin:0; font-family:var(--font-serif,Georgia,serif); font-size:18px;">🔍 Client-Side OCR &amp; Asset Extractor (Phase 2)</h3>
              <p style="margin:4px 0 0; font-size:12.8px; color:var(--text-muted);">Scheduled immediately for Phase 2 upon your confirmation of Phase 1.</p>
            </div>
            <span class="pdfx-phase-badge" style="font-size:11.5px; padding:4px 10px;">Ready for Phase 2 Activation</span>
          </div>
          <div class="pdfx-phase2-grid">
            <div class="pdfx-phase2-tile"><h4>🧠 Web Worker Tesseract.js OCR</h4><p>Multi-language local OCR (English, Vietnamese, Korean, Chinese, Japanese) exporting to Text, editable .docx, or Searchable PDF.</p></div>
            <div class="pdfx-phase2-tile"><h4>🖼️ Embedded Image Extractor</h4><p>Scan and extract all embedded figures/images from any PDF with resolution badges and batch .zip download.</p></div>
            <div class="pdfx-phase2-tile"><h4>🔗 Links &amp; DOI Harvester</h4><p>Automatically harvest all clickable URLs, arXiv IDs, and DOIs with one-click copy.</p></div>
          </div>
        </div>
      `;
      return;
    }

    if (S.activeSubTab === "toolbox") {
      _renderToolboxStage(mount);
      return;
    }

    // Default: Reader & Editor
    if (!doc) {
      mount.innerHTML = `
        <div id="pdfx-dropzone" class="pdfx-empty-hero" onclick="document.getElementById('pdfx-open-file-in').click()">
          <div class="pdfx-empty-ico">📑</div>
          <div class="pdfx-empty-title">Drop one or more PDF files here to start reading &amp; editing</div>
          <div class="pdfx-empty-desc">
            Open multiple research papers simultaneously, read in True Dark Mode (with original figure colors preserved), split side-by-side to keep figures/references visible, highlight &amp; export reading notes, draw with stylus ink, sign, redact permanently, fill forms, and reorganize pages — 100% locally in your browser.
          </div>
          <div class="pdfx-empty-btns" onclick="event.stopPropagation()">
            <button type="button" class="btn btn-primary" onclick="document.getElementById('pdfx-open-file-in').click()">📂 Browse PDF Files</button>
            <button type="button" class="btn btn-outline" onclick="PdfExtensionStudio.loadSamplePaper()">🧪 Open 4-Page Scientific Sample PDF</button>
          </div>
        </div>
      `;
      _bindDropZone(document.getElementById("pdfx-dropzone"));
      return;
    }

    _renderReaderShell(mount, doc);
  }

  function _bindDropZone(el) {
    if (!el) return;
    el.ondragover = (ev) => { ev.preventDefault(); el.classList.add("is-dragover"); };
    el.ondragleave = () => el.classList.remove("is-dragover");
    el.ondrop = async (ev) => {
      ev.preventDefault();
      el.classList.remove("is-dragover");
      if (ev.dataTransfer?.files?.length) {
        await _openAndRefresh(ev.dataTransfer.files);
      }
    };
  }

  // ---------- TAB 1: PRO PDF READER & FULL ANNOTATOR SHELL ----------
  function _renderReaderShell(mount, doc) {
    const S = _core().SESSION;
    const T = _ann().TOOL_STATE;
    const stamps = _ann().getAllStamps();
    const otherDocs = S.docs;

    mount.innerHTML = `
      <div id="pdfx-reader-shell" class="pdfx-reader-shell pdfx-theme-${_esc(doc.theme)}${S.fullscreen ? " is-fullscreen" : ""}">
        <!-- Row 1: Reader Navigation, Layout, Zoom, Theme & Search Toolbar -->
        <div class="pdfx-rbar">
          <div class="pdfx-rgroup">
            <button type="button" class="pdfx-tbtn${S.sidebarOpen ? " active" : ""}" onclick="PdfExtensionStudio.toggleSidebar()" title="Toggle Left Sidebar (Thumbnails, Outline, Notes, Attachments)">◧ Sidebar</button>
            <span class="pdfx-rsep"></span>
            <button type="button" class="pdfx-tbtn" onclick="PdfExtensionStudio.goToPage(${doc.page - 1})" ${doc.page <= 1 ? "disabled" : ""} title="Previous page (← / K)">◀</button>
            <input type="number" id="pdfx-page-num-in" class="pdfx-num-in" min="1" max="${doc.pageCount}" value="${doc.page}"
              onchange="PdfExtensionStudio.goToPage(Number(this.value))" aria-label="Page number" />
            <span style="font-size:11.6px; font-weight:700; color:var(--text-muted);">/ ${doc.pageCount}</span>
            <button type="button" class="pdfx-tbtn" onclick="PdfExtensionStudio.goToPage(${doc.page + 1})" ${doc.page >= doc.pageCount ? "disabled" : ""} title="Next page (→ / J)">▶</button>
            <span class="pdfx-rsep"></span>
            <select class="pdfx-select" onchange="PdfExtensionStudio.setViewMode(this.value)" title="Page layout mode" aria-label="Layout mode">
              <option value="continuous"${doc.viewMode === "continuous" ? " selected" : ""}>📜 Continuous</option>
              <option value="single"${doc.viewMode === "single" ? " selected" : ""}>📄 Single Page</option>
              <option value="spread"${doc.viewMode === "spread" ? " selected" : ""}>📖 Two-Page Spread</option>
            </select>
            ${doc.viewMode === "spread" ? `
              <button type="button" class="pdfx-tbtn${doc.coverOffset ? " active" : ""}" onclick="PdfExtensionStudio.toggleCoverOffset()" title="Keep Page 1 solo as a Cover Page in Book Spread">Cover</button>
            ` : ""}
            <button type="button" id="pdfx-split-btn" class="pdfx-tbtn${doc.splitMode ? " active" : ""}" onclick="PdfExtensionStudio.toggleSplitPane()" title="Dual Split-Pane Reader: compare two pages of the same PDF or two different PDFs side-by-side">⫿ Split View</button>
          </div>

          <div class="pdfx-rgroup">
            <button type="button" class="pdfx-tbtn" onclick="PdfExtensionStudio.adjustZoom(-0.15)" title="Zoom out (-)">−</button>
            <select class="pdfx-select" onchange="PdfExtensionStudio.setZoomPreset(this.value)" title="Zoom preset" aria-label="Zoom level">
              <option value="fit-width"${doc.zoomMode === "fit-width" ? " selected" : ""}>Fit Width</option>
              <option value="fit-page"${doc.zoomMode === "fit-page" ? " selected" : ""}>Fit Page</option>
              <option value="1.0"${doc.zoomMode === "custom" && Math.abs(doc.zoom - 1.0) < 0.02 ? " selected" : ""}>100%</option>
              <option value="1.25"${doc.zoomMode === "custom" && Math.abs(doc.zoom - 1.25) < 0.02 ? " selected" : ""}>125%</option>
              <option value="1.5"${doc.zoomMode === "custom" && Math.abs(doc.zoom - 1.5) < 0.02 ? " selected" : ""}>150%</option>
              <option value="2.0"${doc.zoomMode === "custom" && Math.abs(doc.zoom - 2.0) < 0.02 ? " selected" : ""}>200%</option>
              <option value="3.0"${doc.zoomMode === "custom" && Math.abs(doc.zoom - 3.0) < 0.02 ? " selected" : ""}>300%</option>
              ${doc.zoomMode === "custom" && ![1, 1.25, 1.5, 2, 3].some(v => Math.abs(doc.zoom - v) < 0.02) ? `<option value="${doc.zoom}" selected>${Math.round(doc.zoom * 100)}%</option>` : ""}
            </select>
            <button type="button" class="pdfx-tbtn" onclick="PdfExtensionStudio.adjustZoom(0.15)" title="Zoom in (+)">+</button>
            <button type="button" class="pdfx-tbtn" onclick="PdfExtensionStudio.rotateView(-90)" title="Rotate view 90° CCW">↺</button>
            <button type="button" class="pdfx-tbtn" onclick="PdfExtensionStudio.rotateView(90)" title="Rotate view 90° CW">↻</button>
            <span class="pdfx-rsep"></span>
            <select id="pdfx-theme-select" class="pdfx-select" onchange="PdfExtensionStudio.setTheme(this.value)" title="Eye-comfort reading theme" aria-label="Reading theme">
              <option value="light"${doc.theme === "light" ? " selected" : ""}>☀️ Original Light</option>
              <option value="sepia"${doc.theme === "sepia" ? " selected" : ""}>📜 Warm Sepia</option>
              <option value="dark"${doc.theme === "dark" ? " selected" : ""}>🌙 True Dark</option>
              <option value="midnight"${doc.theme === "midnight" ? " selected" : ""}>🌌 Midnight Contrast</option>
            </select>
            ${(doc.theme === "dark" || doc.theme === "midnight") ? `
              <button type="button" class="pdfx-tbtn${doc.preserveImages ? " active" : ""}" onclick="PdfExtensionStudio.togglePreserveImages()" title="Preserve original figure/image colors in Dark Mode">🖼️ True Fig Colors</button>
            ` : ""}
            <button type="button" class="pdfx-tbtn${S.searchBarOpen ? " active" : ""}" onclick="PdfExtensionStudio.toggleSearchBar()" title="Find in PDF (Ctrl+F)">🔎 Find</button>
            <button type="button" class="pdfx-tbtn${S.fullscreen ? " active" : ""}" onclick="PdfExtensionStudio.toggleFullscreen()" title="Presentation / Fullscreen Mode (F / Esc)">${S.fullscreen ? "⤡ Exit" : "⛶ Fullscreen"}</button>
          </div>
        </div>

        <!-- Row 2: Annotation, Stylus/Ink, Shapes, Signature, Redaction & Save Toolbar -->
        <div class="pdfx-abar">
          <div class="pdfx-rgroup">
            ${[
              ["select", "🖱️ Select", "Select text or move annotations"],
              ["highlight", "🖍️ Highlight", "Select text to highlight"],
              ["underline", "U̲ Underline", "Select text to underline"],
              ["strike", "S̶ Strike", "Select text to strikethrough"],
              ["squiggly", "〰️ Squiggly", "Select text for squiggly underline"],
              ["note", "📌 Note", "Click page to pin numbered sticky note"],
              ["ink", "✒️ Pen", "Freehand stylus/mouse ink"],
              ["ink-hl", "🖌️ Ink HL", "Freehand translucent highlighter"],
              ["eraser", "🧹 Eraser", "Click any ink stroke or annotation to erase"],
              ["rect", "▭ Rect", "Draw vector rectangle"],
              ["ellipse", "◯ Ellipse", "Draw vector ellipse"],
              ["line", "╱ Line", "Draw vector line"],
              ["arrow", "↗ Arrow", "Draw vector arrow"],
              ["callout", "💬 Callout", "Draw callout box with text"],
              ["textbox", "T Text", "Insert editable text box"],
              ["signature", "✍️ Sign", "Place reusable signature"],
              ["stamp", "🏷️ Stamp", "Place academic/office stamp"],
              ["redact", "⬛ Redact", "True blackout redaction (permanently flattened on save)"]
            ].map(([id, lbl, tip]) => `
              <button type="button" class="pdfx-tbtn${T.tool === id ? " active" : ""}${id === "redact" ? " is-danger" : ""}"
                data-pdfx-tool="${id}" onclick="PdfExtensionStudio.setTool('${id}')" title="${_esc(tip)}">${lbl}</button>
            `).join("")}
          </div>

          <div class="pdfx-rgroup">
            ${_ann().HIGHLIGHT_COLORS.map(c => `
              <button type="button" class="pdfx-color-swatch${T.color === c.hex ? " active" : ""}" style="background:${c.hex};"
                onclick="PdfExtensionStudio.setHighlightColor('${c.hex}')" title="${_esc(c.label)}"></button>
            `).join("")}
            <input type="color" value="${_esc(T.strokeColor)}" title="Ink / Shape / Text Color" style="width:24px;height:24px;border:none;background:none;cursor:pointer;"
              onchange="PdfExtensionStudio.setStrokeColor(this.value)" />
            <select class="pdfx-select" style="width:74px;" title="Stroke width" onchange="PdfExtensionStudio.setStrokeWidth(Number(this.value))">
              ${[1.5, 2.5, 4, 6, 8].map(w => `<option value="${w}"${T.strokeWidth === w ? " selected" : ""}>${w}px</option>`).join("")}
            </select>
            ${T.tool === "stamp" ? `
              <select class="pdfx-select" title="Select stamp" onchange="PdfExtensionStudio.setActiveStamp(this.value)">
                ${stamps.map(s => `<option value="${_esc(s.id)}"${T.activeStampId === s.id ? " selected" : ""}>${_esc(s.text)}</option>`).join("")}
              </select>
              <button type="button" class="pdfx-tbtn" onclick="PdfExtensionStudio.createCustomStampPrompt()" title="Create custom stamp">+ Stamp</button>
            ` : ""}
            ${T.tool === "signature" ? `
              <button type="button" class="pdfx-tbtn" onclick="PdfExtensionStudio.openSignatureModal()" title="Manage / Draw / Type / Upload Signatures">⚙️ Signatures</button>
            ` : ""}
            <span class="pdfx-rsep"></span>
            <button type="button" class="pdfx-tbtn" onclick="PdfExtensionStudio.undo()" ${doc.undoStack.length ? "" : "disabled"} title="Undo (Ctrl+Z)">↶</button>
            <button type="button" class="pdfx-tbtn" onclick="PdfExtensionStudio.redo()" ${doc.redoStack.length ? "" : "disabled"} title="Redo (Ctrl+Y)">↷</button>
            <button type="button" class="pdfx-tbtn is-teal" id="pdfx-save-edit-btn" onclick="PdfExtensionStudio.savePdf('editable')" title="Save genuine editable PDF with annotations, signatures & filled forms via pdf-lib">💾 Save PDF</button>
            <button type="button" class="pdfx-tbtn" id="pdfx-save-flat-btn" onclick="PdfExtensionStudio.savePdf('flattened')" title="Save flattened PDF with all annotations & forms permanently burned in">🔒 Flatten PDF</button>
          </div>
        </div>

        <!-- Expandable Full-Text Search Bar -->
        <div id="pdfx-search-bar" class="pdfx-search-bar${S.searchBarOpen ? " open" : ""}">
          <input type="text" id="pdfx-search-in" class="pdfx-search-in" value="${_esc(doc.searchQuery)}"
            placeholder="Search full PDF text..." onkeydown="if(event.key==='Enter'){event.preventDefault();PdfExtensionStudio.runSearch(event.shiftKey?-1:1);}" />
          <label style="font-size:11.6px;display:inline-flex;align-items:center;gap:4px;"><input type="checkbox" id="pdfx-search-case" ${doc.searchOpts.matchCase ? "checked" : ""} onchange="PdfExtensionStudio.runSearch(0)"/> Match case</label>
          <label style="font-size:11.6px;display:inline-flex;align-items:center;gap:4px;"><input type="checkbox" id="pdfx-search-word" ${doc.searchOpts.wholeWord ? "checked" : ""} onchange="PdfExtensionStudio.runSearch(0)"/> Whole word</label>
          <button type="button" class="pdfx-tbtn" onclick="PdfExtensionStudio.runSearch(0)">Search</button>
          <span id="pdfx-search-count" class="pdfx-search-count">${doc.searchMatches.length ? `${doc.searchIdx + 1} of ${doc.searchMatches.length}` : (doc.searchQuery ? "0 matches" : "")}</span>
          <button type="button" class="pdfx-tbtn" onclick="PdfExtensionStudio.stepSearch(-1)" ${doc.searchMatches.length ? "" : "disabled"}>▲ Prev</button>
          <button type="button" class="pdfx-tbtn" onclick="PdfExtensionStudio.stepSearch(1)" ${doc.searchMatches.length ? "" : "disabled"}>▼ Next</button>
          <button type="button" class="pdfx-tbtn" onclick="PdfExtensionStudio.toggleSearchBar(false)" style="margin-left:auto;">✕</button>
        </div>

        <!-- Reader Body: Left Sidebar + Viewport(s) -->
        <div id="pdfx-reader-body" class="pdfx-reader-body${S.sidebarOpen ? "" : " sb-collapsed"}">
          <aside class="pdfx-sidebar">
            <div class="pdfx-sb-tabs">
              <button type="button" class="pdfx-sb-tab${S.sidebarTab === "thumbs" ? " active" : ""}" onclick="PdfExtensionStudio.setSidebarTab('thumbs')">Pages</button>
              <button type="button" class="pdfx-sb-tab${S.sidebarTab === "outline" ? " active" : ""}" onclick="PdfExtensionStudio.setSidebarTab('outline')">Outline</button>
              <button type="button" class="pdfx-sb-tab${S.sidebarTab === "notes" ? " active" : ""}" onclick="PdfExtensionStudio.setSidebarTab('notes')">Notes</button>
              <button type="button" class="pdfx-sb-tab${S.sidebarTab === "attachments" ? " active" : ""}" onclick="PdfExtensionStudio.setSidebarTab('attachments')">Files</button>
            </div>
            <div id="pdfx-sb-content" class="pdfx-sb-content"></div>
          </aside>

          <div id="pdfx-viewports-wrap" class="pdfx-viewports-wrap${doc.splitMode ? " is-split" : ""}">
            <div class="pdfx-pane">
              ${doc.splitMode ? `<div class="pdfx-pane-subbar"><span>Primary Pane — ${_esc(doc.name)}</span><span>Page ${doc.page} / ${doc.pageCount}</span></div>` : ""}
              <div id="pdfx-primary-stage" class="pdfx-scroll-stage${doc.viewMode === "spread" ? " is-spread-mode" : ""}"></div>
            </div>

            ${doc.splitMode ? `
              <div class="pdfx-pane">
                <div class="pdfx-pane-subbar">
                  <select class="pdfx-select" style="height:24px;font-size:11px;max-width:210px;" onchange="PdfExtensionStudio.setSplitDoc(this.value)">
                    ${otherDocs.map(d => `<option value="${d.id}"${(doc.splitDocId || doc.id) === d.id ? " selected" : ""}>${d.id === doc.id ? "Same PDF (Independent Scroll)" : _esc(d.name)}</option>`).join("")}
                  </select>
                  <div style="display:inline-flex;align-items:center;gap:4px;">
                    <button type="button" class="pdfx-tbtn" style="height:23px;padding:0 6px;" onclick="PdfExtensionStudio.goToSplitPage(${(doc.splitPage || 1) - 1})">◀</button>
                    <span>p.${doc.splitPage || 1}</span>
                    <button type="button" class="pdfx-tbtn" style="height:23px;padding:0 6px;" onclick="PdfExtensionStudio.goToSplitPage(${(doc.splitPage || 1) + 1})">▶</button>
                  </div>
                </div>
                <div id="pdfx-secondary-stage" class="pdfx-scroll-stage"></div>
              </div>
            ` : ""}
          </div>
        </div>
      </div>
    `;

    // Bind Ctrl + Mouse Wheel smooth zoom on primary viewport
    const stage = document.getElementById("pdfx-primary-stage");
    if (stage) {
      stage.addEventListener("wheel", (ev) => {
        if (ev.ctrlKey || ev.metaKey) {
          ev.preventDefault();
          adjustZoom(ev.deltaY < 0 ? 0.12 : -0.12);
        }
      }, { passive: false });
    }

    _renderSidebarContent(doc);
    _renderViewportPages(doc);
  }

  async function _renderSidebarContent(doc) {
    const el = document.getElementById("pdfx-sb-content");
    if (!el || !doc) return;
    const tab = _core().SESSION.sidebarTab;

    if (tab === "thumbs") {
      el.innerHTML = "";
      for (let p = 1; p <= doc.pageCount; p++) {
        const item = document.createElement("div");
        item.className = `pdfx-thumb-item${p === doc.page ? " active" : ""}`;
        item.dataset.page = String(p);
        item.onclick = () => goToPage(p);
        const lbl = document.createElement("div");
        lbl.className = "pdfx-thumb-lbl";
        lbl.textContent = `Page ${p}`;
        item.appendChild(lbl);
        el.appendChild(item);
        _core().renderThumbnailCanvas(doc.pdfDoc, p, 160).then(cv => {
          item.insertBefore(cv, lbl);
        }).catch(() => {});
      }
    } else if (tab === "outline") {
      if (!doc.outline || !doc.outline.length) {
        el.innerHTML = `<div style="font-size:12px;color:var(--text-muted);padding:10px;text-align:center;">No embedded outline / bookmarks in this PDF.<br/>Use the <strong>Pages</strong> tab or <strong>Find</strong> to jump anywhere.</div>`;
        return;
      }
      el.innerHTML = doc.outline.map(o => `
        <button type="button" class="pdfx-outline-btn" style="padding-left:${8 + Math.min(4, o.depth) * 14}px;"
          onclick="PdfExtensionStudio.goToPage(${o.page})">
          <span style="font-weight:${o.depth === 0 ? "700" : "500"};">${_esc(o.title)}</span>
          <span style="float:right;font-size:10.5px;color:var(--text-muted);">p.${o.page}</span>
        </button>
      `).join("");
    } else if (tab === "notes") {
      const all = _ann().listAllAnnotations(doc);
      el.innerHTML = `
        <div style="display:flex;gap:4px;margin-bottom:8px;flex-wrap:wrap;">
          <button type="button" class="pdfx-tbtn" style="flex:1;font-size:10.8px;" onclick="PdfAnnotator.exportReadingNotes(PdfReaderCore.getActiveDoc(),'md')">📝 .md</button>
          <button type="button" class="pdfx-tbtn" style="flex:1;font-size:10.8px;" onclick="PdfAnnotator.exportReadingNotes(PdfReaderCore.getActiveDoc(),'csv')">📊 .csv</button>
          <button type="button" class="pdfx-tbtn" style="flex:1;font-size:10.8px;" onclick="PdfAnnotator.exportReadingNotes(PdfReaderCore.getActiveDoc(),'json')">{} .json</button>
        </div>
        <input type="text" id="pdfx-notes-filter" placeholder="Filter highlights & notes..." style="width:100%;box-sizing:border-box;padding:5px 8px;border:1px solid var(--border-color);border-radius:7px;font-size:11.6px;margin-bottom:8px;"
          oninput="PdfExtensionStudio.filterNotesList(this.value)" />
        <div id="pdfx-notes-items"></div>
      `;
      filterNotesList("");
    } else if (tab === "attachments") {
      if (!doc.attachments || !doc.attachments.length) {
        el.innerHTML = `<div style="font-size:12px;color:var(--text-muted);padding:10px;text-align:center;">No embedded file attachments in this PDF.</div>`;
        return;
      }
      el.innerHTML = doc.attachments.map((at, idx) => `
        <div class="pdfx-note-card" style="border-left-color:#0f766e;" onclick="PdfExtensionStudio.downloadAttachment(${idx})">
          <div class="pdfx-note-hd"><span>📎 ${_esc(at.filename)}</span><span>${_core().formatBytes(at.size)}</span></div>
          <div style="font-size:11px;color:#0f766e;">Click to save locally</div>
        </div>
      `).join("");
    }
  }

  function filterNotesList(q = "") {
    const box = document.getElementById("pdfx-notes-items");
    const doc = _core().getActiveDoc();
    if (!box || !doc) return;
    const ql = String(q || "").trim().toLowerCase();
    const all = _ann().listAllAnnotations(doc).filter(a => {
      if (!ql) return true;
      return `${a.type} ${a.quote || ""} ${a.comment || ""} ${a.text || ""} page ${a.page}`.toLowerCase().includes(ql);
    });
    if (!all.length) {
      box.innerHTML = `<div style="font-size:11.8px;color:var(--text-muted);text-align:center;padding:12px;">No annotations yet.<br/>Pick <strong>Highlight</strong>, <strong>Note</strong>, <strong>Pen</strong>, or <strong>Sign</strong> above to annotate.</div>`;
      return;
    }
    box.innerHTML = all.map(a => `
      <div class="pdfx-note-card" style="border-left-color:${_esc(a.color || "#b45309")};" onclick="PdfExtensionStudio.goToPage(${a.page})">
        <div class="pdfx-note-hd">
          <span>Page ${a.page} · ${_esc(a.type)}</span>
          <button type="button" class="pdfx-org-mini" onclick="event.stopPropagation(); PdfAnnotator.deleteAnnotation(PdfReaderCore.getActiveDoc(), ${a.page}, '${a.id}')" title="Delete">🗑️</button>
        </div>
        ${a.quote ? `<div class="pdfx-note-quote">“${_esc(a.quote.slice(0, 140))}${a.quote.length > 140 ? "…" : ""}”</div>` : ""}
        ${(a.comment || a.text) ? `<div>${_esc(a.comment || a.text)}</div>` : ""}
        ${a.type === "highlight" ? `<button type="button" class="pdfx-org-mini" style="margin-top:4px;" onclick="event.stopPropagation(); PdfExtensionStudio.editHighlightComment(${a.page}, '${a.id}')">✏️ ${a.comment ? "Edit note" : "Add comment"}</button>` : ""}
      </div>
    `).join("");
  }

  async function _renderViewportPages(doc) {
    const primary = document.getElementById("pdfx-primary-stage");
    if (!primary || !doc) return;
    const cw = primary.clientWidth || 860;
    const ch = primary.clientHeight || 700;
    primary.innerHTML = "";

    if (doc.viewMode === "single") {
      const frame = document.createElement("div");
      frame.className = "pdfx-page-wrap";
      primary.appendChild(frame);
      await _core().renderPageIntoFrame(doc, doc.page, frame, { containerWidth: cw, containerHeight: ch });
    } else if (doc.viewMode === "spread") {
      const pairs = [];
      let p = 1;
      if (doc.coverOffset) { pairs.push([1]); p = 2; }
      while (p <= doc.pageCount) {
        if (p + 1 <= doc.pageCount) { pairs.push([p, p + 1]); p += 2; }
        else { pairs.push([p]); p += 1; }
      }
      for (const grp of pairs) {
        const row = document.createElement("div");
        row.className = "pdfx-spread-row";
        primary.appendChild(row);
        for (const pn of grp) {
          const frame = document.createElement("div");
          frame.className = "pdfx-page-wrap";
          row.appendChild(frame);
          await _core().renderPageIntoFrame(doc, pn, frame, { containerWidth: cw, containerHeight: ch });
        }
      }
    } else {
      // Continuous vertical scroll
      for (let pn = 1; pn <= doc.pageCount; pn++) {
        const frame = document.createElement("div");
        frame.className = "pdfx-page-wrap";
        primary.appendChild(frame);
        await _core().renderPageIntoFrame(doc, pn, frame, { containerWidth: cw, containerHeight: ch });
      }
    }

    // Secondary Split-Pane Viewport (Independent Scroll / Second Document!)
    if (doc.splitMode) {
      const sec = document.getElementById("pdfx-secondary-stage");
      if (sec) {
        sec.innerHTML = "";
        const targetDoc = _core().getDocById(doc.splitDocId) || doc;
        const sw = sec.clientWidth || 440;
        const sh = sec.clientHeight || 680;
        const sp = Math.max(1, Math.min(targetDoc.pageCount, doc.splitPage || 1));
        const frame = document.createElement("div");
        frame.className = "pdfx-page-wrap";
        sec.appendChild(frame);
        await _core().renderPageIntoFrame(targetDoc, sp, frame, { containerWidth: sw, containerHeight: sh, readOnlyPane: true });
      }
    }
  }

  // ---------- TAB 2: VISUAL PAGE STUDIO & MULTI-PURPOSE TOOLBOX ----------
  async function _renderToolboxStage(mount) {
    const T = _tb().STATE;
    const doc = _core().getActiveDoc();
    _tb().syncOrganizerFromActiveDoc(false);

    const tools = [
      ["organizer", "🧩", "Page Organizer"],
      ["merge",     "🔗", "Merge PDFs"],
      ["split",     "✂️", "Split & Extract"],
      ["crop",      "🖼️", "Margin Cropper"],
      ["watermark", "💧", "Watermark"],
      ["headers",   "🔢", "Headers & Page #"],
      ["compress",  "🗜️", "Compress PDF"],
      ["metadata",  "🛡️", "Metadata & Blind Review"]
    ];

    mount.innerHTML = `
      <div class="pdfx-toolbox-shell">
        <nav class="pdfx-tool-nav" aria-label="PDF Toolbox Utilities">
          ${tools.map(([id, ico, lbl]) => `
            <button type="button" class="pdfx-tool-nav-btn${T.activeTool === id ? " active" : ""}" data-pdfx-toolnav="${id}"
              onclick="PdfExtensionStudio.setToolboxTool('${id}')"><span>${ico}</span><span>${lbl}</span></button>
          `).join("")}
        </nav>
        <div id="pdfx-tool-stage" class="pdfx-tool-stage"></div>
      </div>
    `;

    const st = document.getElementById("pdfx-tool-stage");
    if (!st) return;

    if (!doc && T.activeTool !== "merge") {
      st.innerHTML = `
        <div class="pdfx-empty-hero" onclick="document.getElementById('pdfx-open-file-in').click()">
          <div class="pdfx-empty-ico">🧩</div>
          <div class="pdfx-empty-title">Open a PDF to use Page Studio &amp; Toolbox</div>
          <div class="pdfx-empty-desc">Load any PDF or click "Load Sample Paper" above to reorganize, crop, watermark, number, compress, or anonymize pages locally.</div>
          <div class="pdfx-empty-btns" onclick="event.stopPropagation()">
            <button type="button" class="btn btn-primary" onclick="document.getElementById('pdfx-open-file-in').click()">📂 Open PDF</button>
            <button type="button" class="btn btn-outline" onclick="PdfExtensionStudio.loadSamplePaper()">🧪 Load Sample Paper</button>
          </div>
        </div>
      `;
      return;
    }

    if (T.activeTool === "organizer") await _renderToolOrganizer(st, doc);
    else if (T.activeTool === "merge") _renderToolMerge(st);
    else if (T.activeTool === "split") _renderToolSplit(st, doc);
    else if (T.activeTool === "crop") await _renderToolCrop(st, doc);
    else if (T.activeTool === "watermark") _renderToolWatermark(st, doc);
    else if (T.activeTool === "headers") _renderToolHeaders(st, doc);
    else if (T.activeTool === "compress") _renderToolCompress(st, doc);
    else if (T.activeTool === "metadata") await _renderToolMetadata(st, doc);
  }

  async function _renderToolOrganizer(st, doc) {
    const T = _tb().STATE;
    st.innerHTML = `
      <input type="file" id="pdfx-insert-pdf-in" accept=".pdf,application/pdf" style="display:none;"
        onchange="PdfExtensionStudio.handleInsertPdf(event)" />
      <div class="pdfx-tool-hd">
        <div>
          <div class="pdfx-tool-title">🧩 Visual Drag-and-Drop Page Organizer</div>
          <div class="pdfx-tool-sub">Drag thumbnails to reorder, Shift+Click to multi-select, rotate, duplicate, delete, or insert blank/lined/grid/external pages.</div>
        </div>
        <div class="pdfx-rgroup">
          <button type="button" class="pdfx-tbtn is-teal" onclick="PdfExtensionStudio.applyOrganizer(true)">✓ Apply to Open PDF</button>
          <button type="button" class="pdfx-tbtn is-primary" onclick="PdfExtensionStudio.applyOrganizer(false)">⬇️ Download PDF</button>
        </div>
      </div>

      <div class="pdfx-org-bar">
        <div class="pdfx-rgroup">
          <span style="font-size:11.5px;font-weight:700;color:var(--text-muted);">${T.orgSelected.size} / ${T.orgItems.length} selected:</span>
          <button type="button" class="pdfx-tbtn" onclick="PdfExtensionStudio.orgSelect('all')">All</button>
          <button type="button" class="pdfx-tbtn" onclick="PdfExtensionStudio.orgSelect('odd')">Odd</button>
          <button type="button" class="pdfx-tbtn" onclick="PdfExtensionStudio.orgSelect('even')">Even</button>
          <button type="button" class="pdfx-tbtn" onclick="PdfExtensionStudio.orgSelect('invert')">Invert</button>
          <button type="button" class="pdfx-tbtn" onclick="PdfExtensionStudio.orgSelect('none')">Clear</button>
        </div>
        <div class="pdfx-rgroup">
          <button type="button" class="pdfx-tbtn" onclick="PdfExtensionStudio.orgRotate(-90)">↺ 90°</button>
          <button type="button" class="pdfx-tbtn" onclick="PdfExtensionStudio.orgRotate(90)">↻ 90°</button>
          <button type="button" class="pdfx-tbtn" onclick="PdfExtensionStudio.orgRotate(180)">⟲ 180°</button>
          <button type="button" class="pdfx-tbtn" onclick="PdfExtensionStudio.orgDuplicate()">📑 Duplicate</button>
          <button type="button" class="pdfx-tbtn is-danger" onclick="PdfExtensionStudio.orgDelete()">🗑️ Delete</button>
          <span class="pdfx-rsep"></span>
          <button type="button" class="pdfx-tbtn" onclick="PdfExtensionStudio.orgInsert('blank')">+ Blank</button>
          <button type="button" class="pdfx-tbtn" onclick="PdfExtensionStudio.orgInsert('lined')">+ Lined</button>
          <button type="button" class="pdfx-tbtn" onclick="PdfExtensionStudio.orgInsert('grid')">+ Grid</button>
          <button type="button" class="pdfx-tbtn" onclick="document.getElementById('pdfx-insert-pdf-in').click()">+ From PDF</button>
        </div>
      </div>

      <div id="pdfx-org-grid" class="pdfx-org-grid"></div>
    `;

    const grid = document.getElementById("pdfx-org-grid");
    let dragIdx = -1;
    T.orgItems.forEach((item, idx) => {
      const card = document.createElement("div");
      card.className = `pdfx-org-card${T.orgSelected.has(item.uid) ? " selected" : ""}`;
      card.draggable = true;
      card.dataset.idx = String(idx);
      card.onclick = (ev) => {
        if (ev.target.closest("button")) return;
        _tb().toggleCardSelect(idx, ev.shiftKey);
        _renderToolboxStage(document.getElementById("pdfx-stage-mount"));
      };
      card.ondragstart = () => { dragIdx = idx; };
      card.ondragover = (ev) => { ev.preventDefault(); card.classList.add("drag-over"); };
      card.ondragleave = () => card.classList.remove("drag-over");
      card.ondrop = (ev) => {
        ev.preventDefault(); card.classList.remove("drag-over");
        if (dragIdx >= 0 && dragIdx !== idx) {
          _tb().reorderOrganizerItem(dragIdx, idx);
          _renderToolboxStage(document.getElementById("pdfx-stage-mount"));
        }
      };

      const thumbBox = document.createElement("div");
      thumbBox.className = "pdfx-org-thumb-box";
      if (item.sourceKind === "main" && doc.pdfDoc) {
        _core().renderThumbnailCanvas(doc.pdfDoc, item.pageIdx + 1, 136).then(cv => {
          if (item.rotDelta) cv.style.transform = `rotate(${item.rotDelta}deg)`;
          thumbBox.appendChild(cv);
        }).catch(() => {});
      } else if (item.sourceKind === "extra" && item.extraPdfJs) {
        _core().renderThumbnailCanvas(item.extraPdfJs, item.pageIdx + 1, 136).then(cv => {
          if (item.rotDelta) cv.style.transform = `rotate(${item.rotDelta}deg)`;
          thumbBox.appendChild(cv);
        }).catch(() => {});
      } else {
        thumbBox.innerHTML = `<div style="font-size:12px;font-weight:700;color:#78716c;text-align:center;">📄<br/>${_esc(item.label)}</div>`;
      }

      const meta = document.createElement("div");
      meta.className = "pdfx-org-meta";
      meta.innerHTML = `
        <span>#${idx + 1} · ${_esc(item.label)}${item.rotDelta ? ` (${item.rotDelta}°)` : ""}</span>
        <span class="pdfx-org-quick">
          <button type="button" class="pdfx-org-mini" title="Rotate 90° CW" onclick="PdfExtensionStudio.orgSingleRotate(${idx})">↻</button>
          <button type="button" class="pdfx-org-mini" title="Delete page" onclick="PdfExtensionStudio.orgSingleDelete(${idx})">×</button>
        </span>
      `;
      card.appendChild(thumbBox);
      card.appendChild(meta);
      grid.appendChild(card);
    });
  }

  function _renderToolMerge(st) {
    const T = _tb().STATE;
    const totalSel = T.mergeFiles.reduce((acc, f) => acc + f.selectedPages.size, 0);
    st.innerHTML = `
      <input type="file" id="pdfx-merge-file-in" accept=".pdf,application/pdf" multiple style="display:none;"
        onchange="PdfExtensionStudio.handleMergeAddFiles(event)" />
      <div class="pdfx-tool-hd">
        <div>
          <div class="pdfx-tool-title">🔗 Merge PDFs &amp; Cherry-Pick Pages</div>
          <div class="pdfx-tool-sub">Drop multiple PDFs, drag files to reorder, or expand any file to select individual pages before combining.</div>
        </div>
        <div class="pdfx-rgroup">
          <button type="button" class="pdfx-tbtn" onclick="document.getElementById('pdfx-merge-file-in').click()">+ Add PDF Files</button>
          <button type="button" class="pdfx-tbtn" onclick="PdfExtensionStudio.mergeAddOpenDocs()">+ Add Open Tabs</button>
          <button type="button" class="pdfx-tbtn is-teal" onclick="PdfExtensionStudio.runMerge(true)" ${totalSel ? "" : "disabled"}>📖 Merge &amp; Open (${totalSel}p)</button>
          <button type="button" class="pdfx-tbtn is-primary" onclick="PdfExtensionStudio.runMerge(false)" ${totalSel ? "" : "disabled"}>⬇️ Download Merged</button>
        </div>
      </div>

      <div id="pdfx-merge-list">
        ${!T.mergeFiles.length ? `
          <div class="pdfx-empty-hero" style="padding:24px;" onclick="document.getElementById('pdfx-merge-file-in').click()">
            <div style="font-size:28px;">🔗</div>
            <div style="font-weight:700;margin:6px 0;">Drop 2+ PDF files here or click "+ Add Open Tabs"</div>
            <div style="font-size:12px;color:var(--text-muted);">Files merge strictly on your device using pdf-lib.</div>
          </div>
        ` : T.mergeFiles.map((f, idx) => `
          <div class="pdfx-merge-item" draggable="true" data-midx="${idx}"
            ondragstart="window._pdfxMergeDrag=${idx}"
            ondragover="event.preventDefault();this.classList.add('drag-over')"
            ondragleave="this.classList.remove('drag-over')"
            ondrop="event.preventDefault();this.classList.remove('drag-over');PdfExtensionStudio.mergeReorder(window._pdfxMergeDrag,${idx})">
            <div style="flex:1;min-width:0;">
              <div style="font-weight:700;font-size:13px;">☰ ${idx + 1}. ${_esc(f.name)} <span style="color:var(--text-muted);font-weight:600;">(${f.selectedPages.size}/${f.pageCount} pages)</span></div>
              ${f.expanded ? `
                <div style="display:flex;flex-wrap:wrap;gap:5px;margin-top:8px;">
                  ${Array.from({ length: f.pageCount }, (_, i) => i + 1).map(p => `
                    <label style="display:inline-flex;align-items:center;gap:3px;padding:2px 7px;border-radius:6px;border:1px solid var(--border-color);background:${f.selectedPages.has(p) ? "#fff7ed" : "#f8fafc"};font-size:11.2px;cursor:pointer;">
                      <input type="checkbox" ${f.selectedPages.has(p) ? "checked" : ""} onchange="PdfExtensionStudio.mergeTogglePage(${idx}, ${p}, this.checked)" /> p.${p}
                    </label>
                  `).join("")}
                </div>
              ` : ""}
            </div>
            <div class="pdfx-rgroup">
              <button type="button" class="pdfx-tbtn" onclick="PdfExtensionStudio.mergeToggleExpand(${idx})">${f.expanded ? "▴ Collapse" : "▾ Expand Pages"}</button>
              <button type="button" class="pdfx-tbtn is-danger" onclick="PdfExtensionStudio.mergeRemove(${idx})">✕</button>
            </div>
          </div>
        `).join("")}
      </div>
    `;
  }

  function _renderToolSplit(st, doc) {
    st.innerHTML = `
      <div class="pdfx-tool-hd">
        <div>
          <div class="pdfx-tool-title">✂️ Split &amp; Extract Pages</div>
          <div class="pdfx-tool-sub">Active PDF: <strong>${_esc(doc.name)}</strong> (${doc.pageCount} pages). Extract ranges or batch-split into a .zip package.</div>
        </div>
      </div>

      <div class="pdfx-form-grid">
        <div class="pdfx-phase2-tile">
          <h4>1. Extract Custom Page Range (.pdf)</h4>
          <p style="margin-bottom:8px;">Example: <code>1-2, 4</code> or <code>1-3, 5, 8-12</code></p>
          <div style="display:flex;gap:6px;">
            <input type="text" id="pdfx-split-range-in" value="1-${Math.min(2, doc.pageCount)}" style="flex:1;padding:6px 9px;border:1px solid var(--border-color);border-radius:7px;" />
            <button type="button" class="pdfx-tbtn is-primary" onclick="PdfPageToolbox.executeSplit('range', document.getElementById('pdfx-split-range-in').value)">✂️ Extract</button>
          </div>
        </div>

        <div class="pdfx-phase2-tile">
          <h4>2. Split Every N Pages (.zip)</h4>
          <p style="margin-bottom:8px;">Divide document into equal chunks of N pages each.</p>
          <div style="display:flex;gap:6px;">
            <input type="number" id="pdfx-split-n-in" min="1" max="${doc.pageCount}" value="2" style="width:90px;padding:6px 9px;border:1px solid var(--border-color);border-radius:7px;" />
            <button type="button" class="pdfx-tbtn is-primary" onclick="PdfPageToolbox.executeSplit('every-n', document.getElementById('pdfx-split-n-in').value)">📦 Split ZIP</button>
          </div>
        </div>

        <div class="pdfx-phase2-tile">
          <h4>3. Split by Top-Level Bookmarks (.zip)</h4>
          <p style="margin-bottom:8px;">Detected ${(doc.outline || []).filter(o => o.depth === 0).length} top-level outline section(s).</p>
          <button type="button" class="pdfx-tbtn is-teal" onclick="PdfPageToolbox.executeSplit('bookmarks')">🔖 Split by Outline</button>
        </div>

        <div class="pdfx-phase2-tile">
          <h4>4. Burst Every Page into Individual PDFs (.zip)</h4>
          <p style="margin-bottom:8px;">Creates ${doc.pageCount} standalone 1-page PDFs inside one archive.</p>
          <button type="button" class="pdfx-tbtn is-primary" onclick="PdfPageToolbox.executeSplit('every-page')">📦 Burst All ${doc.pageCount} Pages</button>
        </div>
      </div>
    `;
  }

  async function _renderToolCrop(st, doc) {
    const T = _tb().STATE;
    const m = T.cropMargins;
    st.innerHTML = `
      <div class="pdfx-tool-hd">
        <div>
          <div class="pdfx-tool-title">🖼️ Interactive Margin Cropper</div>
          <div class="pdfx-tool-sub">Drag the amber handles on the preview page or fine-tune percentages to trim wide journal margins cleanly.</div>
        </div>
        <div class="pdfx-rgroup">
          <button type="button" class="pdfx-tbtn is-teal" id="pdfx-crop-apply-btn" onclick="PdfExtensionStudio.runCrop(true)">✓ Apply Crop to PDF</button>
          <button type="button" class="pdfx-tbtn is-primary" onclick="PdfExtensionStudio.runCrop(false)">⬇️ Download Cropped</button>
        </div>
      </div>

      <div class="pdfx-crop-layout">
        <div class="pdfx-crop-stage">
          <div id="pdfx-crop-frame" class="pdfx-crop-frame">
            <canvas id="pdfx-crop-canvas"></canvas>
            <div id="pdfx-crop-box" class="pdfx-crop-box" style="top:${(m.top * 100).toFixed(2)}%;left:${(m.left * 100).toFixed(2)}%;right:${(m.right * 100).toFixed(2)}%;bottom:${(m.bottom * 100).toFixed(2)}%;">
              <div class="pdfx-crop-handle nw" data-h="nw"></div>
              <div class="pdfx-crop-handle ne" data-h="ne"></div>
              <div class="pdfx-crop-handle sw" data-h="sw"></div>
              <div class="pdfx-crop-handle se" data-h="se"></div>
            </div>
          </div>
        </div>

        <div style="display:flex;flex-direction:column;gap:10px;">
          <label class="pdfx-field"><span>Preview Page (1–${doc.pageCount})</span>
            <input type="number" min="1" max="${doc.pageCount}" value="${T.cropPage}" onchange="PdfExtensionStudio.setCropPage(Number(this.value))" />
          </label>
          <label class="pdfx-field"><span>Apply Scope</span>
            <select onchange="PdfPageToolbox.STATE.cropScope=this.value">
              <option value="all"${T.cropScope === "all" ? " selected" : ""}>All Pages (${doc.pageCount})</option>
              <option value="current"${T.cropScope === "current" ? " selected" : ""}>Current Preview Page Only</option>
              <option value="odd"${T.cropScope === "odd" ? " selected" : ""}>Odd Pages (1, 3, 5…)</option>
              <option value="even"${T.cropScope === "even" ? " selected" : ""}>Even Pages (2, 4, 6…)</option>
            </select>
          </label>
          ${["top", "bottom", "left", "right"].map(side => `
            <label class="pdfx-field">
              <span>${side.charAt(0).toUpperCase() + side.slice(1)} Margin: <strong id="pdfx-cm-${side}">${Math.round(m[side] * 100)}%</strong></span>
              <input type="range" min="0" max="40" step="1" value="${Math.round(m[side] * 100)}"
                oninput="PdfExtensionStudio.setCropMargin('${side}', Number(this.value)/100)" />
            </label>
          `).join("")}
          <button type="button" class="pdfx-tbtn" onclick="PdfExtensionStudio.resetCropMargins()">↺ Reset Margins</button>
        </div>
      </div>
    `;

    // Render live page preview canvas & bind visual corner dragging
    const cv = document.getElementById("pdfx-crop-canvas");
    if (cv && doc.pdfDoc) {
      const page = await doc.pdfDoc.getPage(T.cropPage);
      const vp1 = page.getViewport({ scale: 1 });
      const scale = Math.min(1.1, 440 / vp1.width);
      const vp = page.getViewport({ scale });
      cv.width = Math.round(vp.width); cv.height = Math.round(vp.height);
      const ctx = cv.getContext("2d", { alpha: false });
      ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, cv.width, cv.height);
      await page.render({ canvasContext: ctx, viewport: vp }).promise;
    }

    const box = document.getElementById("pdfx-crop-box");
    const frame = document.getElementById("pdfx-crop-frame");
    if (box && frame) {
      box.onpointerdown = (ev) => {
        const handle = ev.target.dataset.h || "move";
        ev.preventDefault();
        const fr = frame.getBoundingClientRect();
        const sx = ev.clientX, sy = ev.clientY;
        const orig = { ...T.cropMargins };
        const onMv = (e) => {
          const dx = (e.clientX - sx) / fr.width;
          const dy = (e.clientY - sy) / fr.height;
          if (handle === "move") {
            const w = 1 - orig.left - orig.right, h = 1 - orig.top - orig.bottom;
            T.cropMargins.left = Math.max(0, Math.min(1 - w, orig.left + dx));
            T.cropMargins.right = Math.max(0, 1 - w - T.cropMargins.left);
            T.cropMargins.top = Math.max(0, Math.min(1 - h, orig.top + dy));
            T.cropMargins.bottom = Math.max(0, 1 - h - T.cropMargins.top);
          } else {
            if (handle.includes("w")) T.cropMargins.left = Math.max(0, Math.min(0.45, orig.left + dx));
            if (handle.includes("e")) T.cropMargins.right = Math.max(0, Math.min(0.45, orig.right - dx));
            if (handle.includes("n")) T.cropMargins.top = Math.max(0, Math.min(0.45, orig.top + dy));
            if (handle.includes("s")) T.cropMargins.bottom = Math.max(0, Math.min(0.45, orig.bottom - dy));
          }
          _syncCropBoxDom();
        };
        const onUp = () => { window.removeEventListener("pointermove", onMv); window.removeEventListener("pointerup", onUp); };
        window.addEventListener("pointermove", onMv);
        window.addEventListener("pointerup", onUp);
      };
    }
  }

  function _syncCropBoxDom() {
    const m = _tb().STATE.cropMargins;
    const box = document.getElementById("pdfx-crop-box");
    if (box) {
      box.style.top = `${(m.top * 100).toFixed(2)}%`;
      box.style.left = `${(m.left * 100).toFixed(2)}%`;
      box.style.right = `${(m.right * 100).toFixed(2)}%`;
      box.style.bottom = `${(m.bottom * 100).toFixed(2)}%`;
    }
    ["top", "bottom", "left", "right"].forEach(s => {
      const lbl = document.getElementById(`pdfx-cm-${s}`);
      if (lbl) lbl.textContent = `${Math.round(m[s] * 100)}%`;
    });
  }

  function _renderToolWatermark(st, doc) {
    st.innerHTML = `
      <div class="pdfx-tool-hd">
        <div>
          <div class="pdfx-tool-title">💧 Watermark Studio (Text or Image Logo)</div>
          <div class="pdfx-tool-sub">Stamp diagonal, centered, or tiled text/logo watermarks across selected pages via pdf-lib.</div>
        </div>
        <div class="pdfx-rgroup">
          <button type="button" class="pdfx-tbtn is-teal" onclick="PdfExtensionStudio.runWatermark(true)">✓ Apply to Active PDF</button>
          <button type="button" class="pdfx-tbtn is-primary" onclick="PdfExtensionStudio.runWatermark(false)">⬇️ Download Watermarked</button>
        </div>
      </div>

      <div class="pdfx-form-grid">
        <label class="pdfx-field"><span>Watermark Type</span>
          <select id="pdfx-wm-kind" onchange="document.getElementById('pdfx-wm-img-row').style.display=this.value==='image'?'flex':'none'">
            <option value="text">Text Watermark</option>
            <option value="image">Image / Logo Watermark (PNG/JPG)</option>
          </select>
        </label>
        <label class="pdfx-field"><span>Layout Style</span>
          <select id="pdfx-wm-layout">
            <option value="diagonal">Diagonal Centered</option>
            <option value="center">Horizontal Centered</option>
            <option value="tiled">Tiled 3×3 Grid</option>
          </select>
        </label>
        <label class="pdfx-field"><span>Watermark Text</span>
          <input type="text" id="pdfx-wm-text" value="CONFIDENTIAL — REVIEW COPY" />
        </label>
        <label class="pdfx-field"><span>Page Range (blank = all 1–${doc.pageCount})</span>
          <input type="text" id="pdfx-wm-range" placeholder="e.g. 1-3, 4" />
        </label>
        <label class="pdfx-field"><span>Font Size (pt)</span>
          <input type="number" id="pdfx-wm-size" min="12" max="110" value="44" />
        </label>
        <label class="pdfx-field"><span>Opacity (0.05 – 1.0)</span>
          <input type="number" id="pdfx-wm-op" min="0.05" max="1" step="0.05" value="0.20" />
        </label>
        <label class="pdfx-field"><span>Rotation Angle (°)</span>
          <input type="number" id="pdfx-wm-angle" min="-90" max="90" value="38" />
        </label>
        <label class="pdfx-field"><span>Text Color</span>
          <input type="color" id="pdfx-wm-color" value="#9a3412" style="height:34px;width:72px;" />
        </label>
        <label id="pdfx-wm-img-row" class="pdfx-field" style="display:none; grid-column:1/-1;">
          <span>Upload Watermark Image (.png / .jpg)</span>
          <input type="file" accept="image/png,image/jpeg" onchange="PdfExtensionStudio.handleWmImageUpload(event)" />
        </label>
      </div>
    `;
  }

  function _renderToolHeaders(st, doc) {
    st.innerHTML = `
      <div class="pdfx-tool-hd">
        <div>
          <div class="pdfx-tool-title">🔢 Headers, Footers &amp; Page Numbers</div>
          <div class="pdfx-tool-sub">Use tokens <code>{n}</code> for page number and <code>{total}</code> for total pages.</div>
        </div>
        <div class="pdfx-rgroup">
          <button type="button" class="pdfx-tbtn is-teal" onclick="PdfExtensionStudio.runHeaders(true)">✓ Apply to Active PDF</button>
          <button type="button" class="pdfx-tbtn is-primary" onclick="PdfExtensionStudio.runHeaders(false)">⬇️ Download Numbered</button>
        </div>
      </div>

      <div class="pdfx-form-grid">
        <label class="pdfx-field"><span>Header Left</span><input type="text" id="pdfx-hf-hl" placeholder="e.g. Manuscript Preprint" /></label>
        <label class="pdfx-field"><span>Header Center</span><input type="text" id="pdfx-hf-hc" placeholder="" /></label>
        <label class="pdfx-field"><span>Header Right</span><input type="text" id="pdfx-hf-hr" placeholder="e.g. SKKU Research Lab" /></label>
        <label class="pdfx-field"><span>Footer Left</span><input type="text" id="pdfx-hf-fl" placeholder="" /></label>
        <label class="pdfx-field"><span>Footer Center</span><input type="text" id="pdfx-hf-fc" value="Page {n} of {total}" /></label>
        <label class="pdfx-field"><span>Footer Right</span><input type="text" id="pdfx-hf-fr" placeholder="" /></label>
        <label class="pdfx-field"><span>Start Page Number</span><input type="number" id="pdfx-hf-start" min="1" value="1" /></label>
        <label class="pdfx-field"><span>Font Size (pt) &amp; Margin (pt)</span>
          <div style="display:flex;gap:6px;">
            <input type="number" id="pdfx-hf-size" min="7" max="18" value="9.5" step="0.5" />
            <input type="number" id="pdfx-hf-margin" min="14" max="60" value="24" />
          </div>
        </label>
        <label style="display:flex;align-items:center;gap:6px;font-size:12.4px;font-weight:600;grid-column:1/-1;">
          <input type="checkbox" id="pdfx-hf-skipcover" /> Exclude Page 1 (Cover Page) from headers, footers &amp; page numbers
        </label>
      </div>
    `;
  }

  function _renderToolCompress(st, doc) {
    const stats = _tb().STATE.lastCompressStats;
    st.innerHTML = `
      <div class="pdfx-tool-hd">
        <div>
          <div class="pdfx-tool-title">🗜️ PDF Compressor &amp; Optimizer</div>
          <div class="pdfx-tool-sub">Optimize heavy figure-rich manuscripts for email or journal submission portals with live size savings.</div>
        </div>
      </div>

      <div class="pdfx-form-grid">
        <label class="pdfx-field"><span>Compression Preset</span>
          <select id="pdfx-comp-preset" onchange="const q={print:88,balanced:72,max:52}[this.value]||72; document.getElementById('pdfx-comp-q').value=q; document.getElementById('pdfx-comp-q-lbl').textContent=q+'%';">
            <option value="print">High Quality (Print, ~210 DPI)</option>
            <option value="balanced" selected>Balanced (Screen &amp; Review, ~144 DPI)</option>
            <option value="max">Maximum Compression (Email / Web, ~98 DPI)</option>
          </select>
        </label>
        <label class="pdfx-field"><span>JPEG Quality: <strong id="pdfx-comp-q-lbl">72%</strong></span>
          <input type="range" id="pdfx-comp-q" min="30" max="95" value="72" oninput="document.getElementById('pdfx-comp-q-lbl').textContent=this.value+'%'" />
        </label>
      </div>

      <div style="margin-top:12px;display:flex;gap:8px;flex-wrap:wrap;">
        <button type="button" class="pdfx-tbtn is-primary" onclick="PdfExtensionStudio.runCompress()">🗜️ Run Compression Preview</button>
        ${stats ? `<button type="button" class="pdfx-tbtn is-teal" onclick="PdfReaderCore.downloadBlob(new Blob([PdfPageToolbox.STATE.lastCompressStats.bytes],{type:'application/pdf'}), PdfPageToolbox.STATE.lastCompressStats.filename)">⬇️ Download Compressed (${_core().formatBytes(stats.newSz)})</button>` : ""}
      </div>

      <div class="pdfx-kpi-strip">
        <div class="pdfx-kpi-box"><span>Original File Size</span><strong>${_core().formatBytes(doc.size)}</strong></div>
        <div class="pdfx-kpi-box"><span>Compressed Size</span><strong>${stats ? _core().formatBytes(stats.newSz) : "—"}</strong></div>
        <div class="pdfx-kpi-box"><span>Space Saved</span><strong style="color:#0f766e;">${stats ? `${stats.savedPct}%` : "—"}</strong></div>
      </div>
    `;
  }

  async function _renderToolMetadata(st, doc) {
    const md = await _tb().readMetadata(doc);
    st.innerHTML = `
      <div class="pdfx-tool-hd">
        <div>
          <div class="pdfx-tool-title">🛡️ Metadata Editor &amp; Double-Blind Review Anonymizer</div>
          <div class="pdfx-tool-sub">Inspect and edit document properties or strip identifying author/institution fields in one click before blind submission.</div>
        </div>
        <div class="pdfx-rgroup">
          <button type="button" class="pdfx-tbtn is-danger" onclick="PdfExtensionStudio.runAnonymize(true)">🛡️ Anonymize for Blind Review</button>
          <button type="button" class="pdfx-tbtn is-teal" onclick="PdfExtensionStudio.runSaveMeta(true)">✓ Save Metadata</button>
          <button type="button" class="pdfx-tbtn is-primary" onclick="PdfExtensionStudio.runSaveMeta(false)">⬇️ Download PDF</button>
        </div>
      </div>

      <div class="pdfx-form-grid">
        <label class="pdfx-field"><span>Document Title</span><input type="text" id="pdfx-md-title" value="${_esc(md.title)}" /></label>
        <label class="pdfx-field"><span>Author(s)</span><input type="text" id="pdfx-md-author" value="${_esc(md.author)}" /></label>
        <label class="pdfx-field"><span>Subject</span><input type="text" id="pdfx-md-subject" value="${_esc(md.subject)}" /></label>
        <label class="pdfx-field"><span>Keywords (comma-separated)</span><input type="text" id="pdfx-md-keywords" value="${_esc(md.keywords)}" /></label>
        <label class="pdfx-field"><span>Creator Application</span><input type="text" id="pdfx-md-creator" value="${_esc(md.creator)}" /></label>
        <label class="pdfx-field"><span>PDF Producer</span><input type="text" id="pdfx-md-producer" value="${_esc(md.producer)}" /></label>
      </div>
    `;
  }

  // ---------- Digital Signature Studio Modal (Draw / Type / Upload PNG) ----------
  function openSignatureModal() {
    const ov = document.getElementById("pdfx-sig-modal");
    const box = document.getElementById("pdfx-sig-modal-box");
    if (!ov || !box) return;
    ov.classList.add("open");
    const saved = _ann().loadSignatures();

    box.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
        <h3 style="margin:0;font-family:var(--font-serif,Georgia,serif);font-size:16.5px;">✍️ Digital Signature Studio</h3>
        <button type="button" class="pdfx-tbtn" onclick="PdfExtensionStudio.closeSignatureModal()">✕ Close</button>
      </div>
      <div style="display:flex;gap:6px;margin-bottom:10px;">
        <button type="button" class="pdfx-tbtn${_sigTab === "draw" ? " active" : ""}" onclick="PdfExtensionStudio.setSigTab('draw')">✒️ Draw</button>
        <button type="button" class="pdfx-tbtn${_sigTab === "type" ? " active" : ""}" onclick="PdfExtensionStudio.setSigTab('type')">🔤 Type Script</button>
        <button type="button" class="pdfx-tbtn${_sigTab === "upload" ? " active" : ""}" onclick="PdfExtensionStudio.setSigTab('upload')">🖼️ Upload PNG</button>
      </div>

      ${_sigTab === "draw" ? `
        <canvas id="pdfx-sig-pad" class="pdfx-sig-canvas" width="500" height="170"></canvas>
        <div style="display:flex;justify-content:space-between;margin-top:8px;">
          <button type="button" class="pdfx-tbtn" onclick="PdfExtensionStudio.clearSigPad()">🧹 Clear Pad</button>
          <button type="button" class="pdfx-tbtn is-primary" onclick="PdfExtensionStudio.saveDrawnSignature()">💾 Save &amp; Use Signature</button>
        </div>
      ` : _sigTab === "type" ? `
        <div style="display:flex;flex-direction:column;gap:8px;">
          <input type="text" id="pdfx-sig-type-in" value="Vu Tien Lam" placeholder="Type your signature..." style="padding:8px 10px;border:1px solid var(--border-color);border-radius:8px;font-size:14px;" oninput="PdfExtensionStudio.renderTypedSigPreview()" />
          <select id="pdfx-sig-font-sel" class="pdfx-select" onchange="PdfExtensionStudio.renderTypedSigPreview()">
            <option value="'Brush Script MT', 'Segoe Script', cursive">Brush Script</option>
            <option value="'Georgia', serif">Editorial Italic Serif</option>
            <option value="'Segoe Print', 'Comic Sans MS', cursive">Handwritten Print</option>
            <option value="'Times New Roman', serif">Classic Academic</option>
          </select>
          <canvas id="pdfx-sig-type-cv" class="pdfx-sig-canvas" width="500" height="140"></canvas>
          <button type="button" class="pdfx-tbtn is-primary" onclick="PdfExtensionStudio.saveTypedSignature()">💾 Save &amp; Use Signature</button>
        </div>
      ` : `
        <div style="padding:14px;border:1.5px dashed #cbd5e1;border-radius:9px;text-align:center;">
          <input type="file" accept="image/png,image/webp" onchange="PdfExtensionStudio.handleSigUpload(event)" />
          <div style="font-size:11.8px;color:var(--text-muted);margin-top:6px;">Upload a transparent PNG signature — stored locally in your browser only.</div>
        </div>
      `}

      ${saved.length ? `
        <div style="margin-top:14px;padding-top:10px;border-top:1px solid #efe6d9;">
          <div style="font-size:12px;font-weight:700;margin-bottom:6px;">Saved Signatures (Click to place on PDF):</div>
          <div style="display:grid;grid-template-columns:repeat(2,1fr);gap:8px;">
            ${saved.map(s => `
              <div style="border:1.5px solid ${_ann().TOOL_STATE.activeSignatureId === s.id ? "var(--primary)" : "var(--border-color)"};border-radius:8px;padding:6px;background:#fff;display:flex;align-items:center;justify-content:space-between;cursor:pointer;"
                onclick="PdfExtensionStudio.selectSavedSignature('${s.id}')">
                <img src="${s.dataUrl}" alt="${_esc(s.label)}" style="height:36px;max-width:160px;object-fit:contain;" />
                <button type="button" class="pdfx-org-mini" onclick="event.stopPropagation();PdfAnnotator.deleteSignature('${s.id}');PdfExtensionStudio.openSignatureModal()">🗑️</button>
              </div>
            `).join("")}
          </div>
        </div>
      ` : ""}
    `;

    if (_sigTab === "draw") _bindSigPad();
    if (_sigTab === "type") renderTypedSigPreview();
  }

  function _bindSigPad() {
    const cv = document.getElementById("pdfx-sig-pad");
    if (!cv) return;
    const ctx = cv.getContext("2d");
    ctx.strokeStyle = "#1e293b"; ctx.lineWidth = 2.6; ctx.lineCap = "round"; ctx.lineJoin = "round";
    _sigPadDirty = false;
    let drawing = false;
    const pt = (e) => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * (cv.width / r.width), (e.clientY - r.top) * (cv.height / r.height)]; };
    cv.onpointerdown = (e) => { drawing = true; _sigPadDirty = true; const [x, y] = pt(e); ctx.beginPath(); ctx.moveTo(x, y); };
    cv.onpointermove = (e) => { if (!drawing) return; const [x, y] = pt(e); ctx.lineTo(x, y); ctx.stroke(); };
    cv.onpointerup = () => { drawing = false; };
  }

  function renderTypedSigPreview() {
    const cv = document.getElementById("pdfx-sig-type-cv");
    const inp = document.getElementById("pdfx-sig-type-in");
    const fSel = document.getElementById("pdfx-sig-font-sel");
    if (!cv || !inp) return;
    const ctx = cv.getContext("2d");
    ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.fillStyle = "#1e293b";
    ctx.font = `italic 52px ${fSel ? fSel.value : "cursive"}`;
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(inp.value || "Signature", cv.width / 2, cv.height / 2);
  }

  function closeSignatureModal() {
    document.getElementById("pdfx-sig-modal")?.classList.remove("open");
  }

  // ---------- Cross-Tool Suite Bridges ----------
  async function bridgeToSuite(target) {
    const doc = _core().getActiveDoc();
    if (!doc) { _toast("Open a PDF first.", "warn"); return; }
    _toast("⏳ Extracting PDF text for suite handoff...", "info");
    const fullText = await _core().extractFullDocumentText(doc);
    if (!fullText.trim()) { _toast("No selectable text found in this PDF (try OCR in Phase 2).", "warn"); return; }

    if (typeof global.switchTab === "function") global.switchTab("manuscript");
    if (typeof global.switchManuscriptSubTab === "function") global.switchManuscriptSubTab(target);

    setTimeout(() => {
      if (target === "finder") {
        const titleEl = document.getElementById("finder-title-input");
        const absEl = document.getElementById("finder-abstract-input");
        const absMatch = fullText.match(/Abstract\s*[:\n]+([\s\S]{80,1800}?)(?:\n\s*(?:1\.|Introduction|Keywords))/i);
        const titleGuess = (doc.metadata && doc.metadata.Title) || fullText.split("\n").find(l => l.trim().length > 18) || doc.name.replace(/\.pdf$/i, "");
        if (titleEl) titleEl.value = titleGuess.trim().slice(0, 220);
        if (absEl) absEl.value = (absMatch ? absMatch[1] : fullText.slice(0, 1600)).replace(/\s+/g, " ").trim();
        if (typeof global.updateAbstractWordCount === "function") global.updateAbstractWordCount();
        _toast(`🎯 Sent "${doc.name}" to AI Journal Finder!`, "success");
      } else if (target === "plagiarism") {
        const plagEl = document.getElementById("plag-text-input");
        if (plagEl) {
          plagEl.value = fullText;
          plagEl.dispatchEvent(new Event("input", { bubbles: true }));
        }
        _toast(`🛡️ Sent ${fullText.split(/\s+/).length} words from "${doc.name}" to Plagiarism Check!`, "success");
      } else if (target === "diff") {
        const taA = document.getElementById("diff-text-a");
        const taB = document.getElementById("diff-text-b");
        const slot = (taA && !taA.value.trim()) ? "A" : "B";
        const targetEl = slot === "A" ? taA : taB;
        if (targetEl) {
          targetEl.value = fullText;
          if (global.DiffStudio && typeof global.DiffStudio.onTextareaInput === "function") {
            global.DiffStudio.onTextareaInput(slot);
          }
        }
        _toast(`⚖️ Loaded "${doc.name}" into Compare 2 Files (Draft ${slot})!`, "success");
      }
    }, 120);
  }

  // ---------- Action Handlers ----------
  async function _openAndRefresh(files) {
    try {
      const opened = await _core().openFiles(files);
      if (opened.length) {
        _tb().syncOrganizerFromActiveDoc(true);
        _toast(`✓ Opened ${opened.length} PDF file(s)`, "success");
        renderAll();
      }
    } catch (e) {
      _toast(`Could not open PDF: ${e.message}`, "error");
    }
  }

  async function goToPage(n) {
    const doc = _core().getActiveDoc();
    if (!doc) return;
    const target = Math.max(1, Math.min(doc.pageCount, Number(n) || 1));
    doc.page = target;
    const numIn = document.getElementById("pdfx-page-num-in");
    if (numIn) numIn.value = String(target);
    document.querySelectorAll("#pdfx-sb-content .pdfx-thumb-item").forEach(el => {
      el.classList.toggle("active", Number(el.dataset.page) === target);
    });
    if (doc.viewMode === "single") {
      await _renderViewportPages(doc);
    } else {
      const frame = document.querySelector(`#pdfx-primary-stage .pdfx-page-wrap[data-page="${target}"]`);
      if (frame) frame.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  function adjustZoom(delta) {
    const doc = _core().getActiveDoc();
    if (!doc) return;
    const curFrame = document.querySelector("#pdfx-primary-stage .pdfx-page-wrap");
    const curScale = curFrame ? Number(curFrame.dataset.scale) || doc.zoom : doc.zoom;
    doc.zoomMode = "custom";
    doc.zoom = Math.max(0.5, Math.min(4.0, Number((curScale + delta).toFixed(2))));
    renderAll();
  }

  function toggleSearchBar(forceOpen = null) {
    const S = _core().SESSION;
    S.searchBarOpen = forceOpen === null ? !S.searchBarOpen : Boolean(forceOpen);
    const bar = document.getElementById("pdfx-search-bar");
    if (bar) bar.classList.toggle("open", S.searchBarOpen);
    if (S.searchBarOpen) setTimeout(() => document.getElementById("pdfx-search-in")?.focus(), 40);
  }

  async function runSearch(stepDir = 0) {
    const doc = _core().getActiveDoc();
    if (!doc) return;
    const q = document.getElementById("pdfx-search-in")?.value || "";
    const mc = Boolean(document.getElementById("pdfx-search-case")?.checked);
    const ww = Boolean(document.getElementById("pdfx-search-word")?.checked);
    if (stepDir !== 0 && q === doc.searchQuery && doc.searchMatches.length) {
      stepSearch(stepDir);
      return;
    }
    await _core().searchDocument(doc, q, { matchCase: mc, wholeWord: ww });
    _refreshSearchUi(doc);
    if (doc.searchMatches.length) goToPage(doc.searchMatches[doc.searchIdx].page);
  }

  function stepSearch(delta) {
    const doc = _core().getActiveDoc();
    if (!doc || !doc.searchMatches.length) return;
    doc.searchIdx = (doc.searchIdx + delta + doc.searchMatches.length) % doc.searchMatches.length;
    _refreshSearchUi(doc);
    goToPage(doc.searchMatches[doc.searchIdx].page);
  }

  function _refreshSearchUi(doc) {
    const cnt = document.getElementById("pdfx-search-count");
    if (cnt) cnt.textContent = doc.searchMatches.length ? `${doc.searchIdx + 1} of ${doc.searchMatches.length}` : (doc.searchQuery ? "0 matches" : "");
    document.querySelectorAll("#pdfx-primary-stage .pdfx-page-wrap").forEach(f => {
      _core().renderSearchHighlightsOnFrame(doc, Number(f.dataset.page), f);
    });
  }

  function toggleFullscreen(force = null) {
    const S = _core().SESSION;
    S.fullscreen = force === null ? !S.fullscreen : Boolean(force);
    renderAll();
  }

  function onAnnotationsUpdated(pageNum = null) {
    const doc = _core().getActiveDoc();
    if (!doc) return;
    document.querySelectorAll("#pdfx-primary-stage .pdfx-page-wrap").forEach(f => {
      const p = Number(f.dataset.page);
      if (pageNum === null || p === pageNum) _ann().renderPageOverlay(doc, p, f);
    });
    if (_core().SESSION.sidebarTab === "notes") filterNotesList(document.getElementById("pdfx-notes-filter")?.value || "");
    // Refresh Undo/Redo disabled state
    renderAll();
  }

  global.PdfExtensionStudio = {
    init,
    renderAll,
    onAnnotationsUpdated,
    handleFileInput: (ev) => { if (ev.target.files?.length) _openAndRefresh(ev.target.files); ev.target.value = ""; },
    loadSamplePaper: async () => {
      const doc = await _core().createSampleScientificPdf();
      _tb().syncOrganizerFromActiveDoc(true);
      _toast(`🧪 Loaded sample 4-page scientific PDF (${doc.name})`, "success");
      renderAll();
    },
    selectDoc: (id) => { _core().switchDoc(id); _tb().syncOrganizerFromActiveDoc(true); renderAll(); },
    closeDoc: (id) => { _core().closeDoc(id); _tb().syncOrganizerFromActiveDoc(true); renderAll(); },
    switchSubTab: (tab) => {
      _core().SESSION.activeSubTab = tab;
      try {
        const u = new URL(window.location.href);
        u.searchParams.set("mode", tab);
        window.history.replaceState({}, "", `${u.pathname}?${u.searchParams.toString().replace(/%2F/gi, "/")}`);
      } catch (_) {}
      renderAll();
    },
    toggleSidebar: () => { _core().SESSION.sidebarOpen = !_core().SESSION.sidebarOpen; renderAll(); },
    setSidebarTab: (t) => { _core().SESSION.sidebarTab = t; _renderSidebarContent(_core().getActiveDoc()); document.querySelectorAll(".pdfx-sb-tab").forEach((b, i) => b.classList.toggle("active", ["thumbs","outline","notes","attachments"][i] === t)); },
    goToPage,
    setViewMode: (m) => { const d = _core().getActiveDoc(); if (d) { d.viewMode = m; renderAll(); } },
    toggleCoverOffset: () => { const d = _core().getActiveDoc(); if (d) { d.coverOffset = !d.coverOffset; renderAll(); } },
    toggleSplitPane: () => { const d = _core().getActiveDoc(); if (d) { d.splitMode = !d.splitMode; renderAll(); } },
    setSplitDoc: (id) => { const d = _core().getActiveDoc(); if (d) { d.splitDocId = id; d.splitPage = 1; renderAll(); } },
    goToSplitPage: (p) => { const d = _core().getActiveDoc(); if (!d) return; const td = _core().getDocById(d.splitDocId) || d; d.splitPage = Math.max(1, Math.min(td.pageCount, p)); renderAll(); },
    adjustZoom,
    setZoomPreset: (v) => { const d = _core().getActiveDoc(); if (!d) return; if (v === "fit-width" || v === "fit-page") d.zoomMode = v; else { d.zoomMode = "custom"; d.zoom = Number(v) || 1.0; } renderAll(); },
    rotateView: (deg) => { const d = _core().getActiveDoc(); if (d) { d.rotation = ((d.rotation || 0) + deg + 360) % 360; renderAll(); } },
    setTheme: (th) => { const d = _core().getActiveDoc(); if (d) { d.theme = th; renderAll(); } },
    togglePreserveImages: () => { const d = _core().getActiveDoc(); if (d) { d.preserveImages = !d.preserveImages; renderAll(); } },
    toggleSearchBar,
    runSearch,
    stepSearch,
    toggleFullscreen,
    setTool: (t) => {
      _ann().TOOL_STATE.tool = t;
      if (t === "signature" && !_ann().loadSignatures().length) openSignatureModal();
      renderAll();
    },
    setHighlightColor: (hex) => { _ann().TOOL_STATE.color = hex; renderAll(); },
    setStrokeColor: (hex) => { _ann().TOOL_STATE.strokeColor = hex; },
    setStrokeWidth: (w) => { _ann().TOOL_STATE.strokeWidth = w; },
    setActiveStamp: (id) => { _ann().TOOL_STATE.activeStampId = id; },
    createCustomStampPrompt: () => {
      const txt = prompt("Enter custom stamp text (e.g. SKKU LAB APPROVED):", "");
      if (txt && txt.trim()) { _ann().addCustomStamp(txt.trim(), _ann().TOOL_STATE.strokeColor); renderAll(); }
    },
    undo: () => { _ann().undo(_core().getActiveDoc()); },
    redo: () => { _ann().redo(_core().getActiveDoc()); },
    savePdf: (mode) => _ann().saveEditedPdf(_core().getActiveDoc(), mode),
    filterNotesList,
    editHighlightComment: (page, id) => {
      const doc = _core().getActiveDoc();
      const an = (doc?.annotations?.[page] || []).find(a => a.id === id);
      if (an) {
        const next = prompt("Add or edit note for this highlight:", an.comment || "");
        if (next !== null) { _ann().pushUndoSnapshot(doc); an.comment = next.trim(); onAnnotationsUpdated(page); }
      }
    },
    downloadAttachment: (idx) => {
      const doc = _core().getActiveDoc();
      const at = doc?.attachments?.[idx];
      if (at && at.content) _core().downloadBlob(new Blob([at.content]), at.filename);
    },
    openSignatureModal,
    closeSignatureModal,
    setSigTab: (t) => { _sigTab = t; openSignatureModal(); },
    clearSigPad: () => { const cv = document.getElementById("pdfx-sig-pad"); if (cv) cv.getContext("2d").clearRect(0, 0, cv.width, cv.height); _sigPadDirty = false; },
    saveDrawnSignature: () => {
      const cv = document.getElementById("pdfx-sig-pad");
      if (!cv || !_sigPadDirty) { _toast("Draw your signature on the pad first.", "warn"); return; }
      _ann().addSignature(cv.toDataURL("image/png"), "Drawn Signature");
      _ann().TOOL_STATE.tool = "signature";
      closeSignatureModal();
      _toast("✓ Signature saved! Click anywhere on the PDF page to place it.", "success");
      renderAll();
    },
    renderTypedSigPreview,
    saveTypedSignature: () => {
      const cv = document.getElementById("pdfx-sig-type-cv");
      const lbl = document.getElementById("pdfx-sig-type-in")?.value || "Typed Signature";
      if (!cv) return;
      _ann().addSignature(cv.toDataURL("image/png"), lbl);
      _ann().TOOL_STATE.tool = "signature";
      closeSignatureModal();
      _toast("✓ Signature saved! Click anywhere on the PDF page to place it.", "success");
      renderAll();
    },
    handleSigUpload: (ev) => {
      const f = ev.target.files?.[0];
      if (!f) return;
      const r = new FileReader();
      r.onload = () => {
        _ann().addSignature(r.result, f.name);
        _ann().TOOL_STATE.tool = "signature";
        closeSignatureModal();
        _toast("✓ Signature uploaded! Click anywhere on the PDF page to place it.", "success");
        renderAll();
      };
      r.readAsDataURL(f);
    },
    selectSavedSignature: (id) => {
      _ann().TOOL_STATE.activeSignatureId = id;
      _ann().TOOL_STATE.tool = "signature";
      closeSignatureModal();
      _toast("✓ Selected signature — click on any PDF page to place it.", "info");
      renderAll();
    },
    bridgeToSuite,
    // Toolbox handlers
    setToolboxTool: (t) => { _tb().STATE.activeTool = t; _renderToolboxStage(document.getElementById("pdfx-stage-mount")); },
    orgSelect: (p) => { _tb().selectPagesPreset(p); _renderToolboxStage(document.getElementById("pdfx-stage-mount")); },
    orgRotate: (d) => { _tb().rotateSelected(d); _renderToolboxStage(document.getElementById("pdfx-stage-mount")); },
    orgSingleRotate: (idx) => { const it = _tb().STATE.orgItems[idx]; if (it) it.rotDelta = (it.rotDelta + 90) % 360; _renderToolboxStage(document.getElementById("pdfx-stage-mount")); },
    orgSingleDelete: (idx) => { if (_tb().STATE.orgItems.length <= 1) { _toast("Cannot delete last page.", "warn"); return; } _tb().STATE.orgItems.splice(idx, 1); _renderToolboxStage(document.getElementById("pdfx-stage-mount")); },
    orgDelete: () => { _tb().deleteSelected(); _renderToolboxStage(document.getElementById("pdfx-stage-mount")); },
    orgDuplicate: () => { _tb().duplicateSelected(); _renderToolboxStage(document.getElementById("pdfx-stage-mount")); },
    orgInsert: (k) => { _tb().insertSpecialPage(k); _renderToolboxStage(document.getElementById("pdfx-stage-mount")); },
    handleInsertPdf: async (ev) => { const f = ev.target.files?.[0]; if (f) { await _tb().insertPagesFromPdfFile(f); _renderToolboxStage(document.getElementById("pdfx-stage-mount")); } ev.target.value = ""; },
    applyOrganizer: async (apply) => { await _tb().compileOrganizerPdf(apply); renderAll(); },
    handleMergeAddFiles: async (ev) => { if (ev.target.files?.length) { await _tb().addMergeFiles(ev.target.files); _renderToolboxStage(document.getElementById("pdfx-stage-mount")); } ev.target.value = ""; },
    mergeAddOpenDocs: () => { _tb().addOpenDocsToMerge(); _renderToolboxStage(document.getElementById("pdfx-stage-mount")); },
    mergeToggleExpand: (i) => { _tb().STATE.mergeFiles[i].expanded = !_tb().STATE.mergeFiles[i].expanded; _renderToolboxStage(document.getElementById("pdfx-stage-mount")); },
    mergeTogglePage: (i, p, chk) => { const s = _tb().STATE.mergeFiles[i].selectedPages; if (chk) s.add(p); else s.delete(p); _renderToolboxStage(document.getElementById("pdfx-stage-mount")); },
    mergeRemove: (i) => { _tb().STATE.mergeFiles.splice(i, 1); _renderToolboxStage(document.getElementById("pdfx-stage-mount")); },
    mergeReorder: (from, to) => { const a = _tb().STATE.mergeFiles; if (from >= 0 && from !== to) { const [m] = a.splice(from, 1); a.splice(to, 0, m); _renderToolboxStage(document.getElementById("pdfx-stage-mount")); } },
    runMerge: async (openInReader) => { const res = await _tb().executeMerge(openInReader); if (res && openInReader) { _core().SESSION.activeSubTab = "reader"; renderAll(); } },
    setCropPage: (p) => { const d = _core().getActiveDoc(); if (!d) return; _tb().STATE.cropPage = Math.max(1, Math.min(d.pageCount, p)); _renderToolboxStage(document.getElementById("pdfx-stage-mount")); },
    setCropMargin: (s, v) => { _tb().STATE.cropMargins[s] = Math.max(0, Math.min(0.45, v)); _syncCropBoxDom(); },
    resetCropMargins: () => { _tb().STATE.cropMargins = { top: 0.06, right: 0.06, bottom: 0.06, left: 0.06 }; _renderToolboxStage(document.getElementById("pdfx-stage-mount")); },
    runCrop: async (apply) => { await _tb().applyCrop(apply); renderAll(); },
    handleWmImageUpload: async (ev) => { const f = ev.target.files?.[0]; if (!f) return; _wmImageState = { bytes: new Uint8Array(await f.arrayBuffer()), isPng: /png/i.test(f.type || f.name), name: f.name }; _toast(`✓ Loaded watermark image: ${f.name}`, "success"); },
    runWatermark: async (apply) => {
      await _tb().applyWatermark({
        kind: document.getElementById("pdfx-wm-kind")?.value || "text",
        layout: document.getElementById("pdfx-wm-layout")?.value || "diagonal",
        text: document.getElementById("pdfx-wm-text")?.value || "CONFIDENTIAL",
        range: document.getElementById("pdfx-wm-range")?.value || "",
        fontSize: Number(document.getElementById("pdfx-wm-size")?.value) || 44,
        opacity: Number(document.getElementById("pdfx-wm-op")?.value) || 0.2,
        angle: Number(document.getElementById("pdfx-wm-angle")?.value) || 38,
        color: document.getElementById("pdfx-wm-color")?.value || "#9a3412",
        imageBytes: _wmImageState.bytes, isPng: _wmImageState.isPng
      }, apply);
      renderAll();
    },
    runHeaders: async (apply) => {
      await _tb().applyHeadersFooters({
        headerLeft: document.getElementById("pdfx-hf-hl")?.value || "",
        headerCenter: document.getElementById("pdfx-hf-hc")?.value || "",
        headerRight: document.getElementById("pdfx-hf-hr")?.value || "",
        footerLeft: document.getElementById("pdfx-hf-fl")?.value || "",
        footerCenter: document.getElementById("pdfx-hf-fc")?.value || "",
        footerRight: document.getElementById("pdfx-hf-fr")?.value || "",
        startNum: Number(document.getElementById("pdfx-hf-start")?.value) || 1,
        fontSize: Number(document.getElementById("pdfx-hf-size")?.value) || 9.5,
        margin: Number(document.getElementById("pdfx-hf-margin")?.value) || 24,
        excludeCover: Boolean(document.getElementById("pdfx-hf-skipcover")?.checked)
      }, apply);
      renderAll();
    },
    runCompress: async () => {
      const preset = document.getElementById("pdfx-comp-preset")?.value || "balanced";
      const q = (Number(document.getElementById("pdfx-comp-q")?.value) || 72) / 100;
      await _tb().compressPdf(preset, q);
      _renderToolboxStage(document.getElementById("pdfx-stage-mount"));
    },
    runSaveMeta: async (apply) => {
      await _tb().saveMetadata({
        title: document.getElementById("pdfx-md-title")?.value || "",
        author: document.getElementById("pdfx-md-author")?.value || "",
        subject: document.getElementById("pdfx-md-subject")?.value || "",
        keywords: document.getElementById("pdfx-md-keywords")?.value || "",
        creator: document.getElementById("pdfx-md-creator")?.value || "",
        producer: document.getElementById("pdfx-md-producer")?.value || ""
      }, false, apply);
      renderAll();
    },
    runAnonymize: async (apply) => {
      await _tb().saveMetadata({ keepTitle: true }, true, apply);
      renderAll();
    }
  };
})(typeof window !== "undefined" ? window : globalThis);
