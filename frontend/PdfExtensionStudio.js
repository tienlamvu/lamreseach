// ============================================================================
// PDF Reader & Converter Extension Studio — Unified UI Controller (v428)
// Complete Phase 1 + Phase 1.5 Pro UX + Phase 2:
//   - Studio Fullscreen Mode (Shift+F / button) synced with StudioFullscreen
//   - Cinema Slide Show Mode (F5 / 📽️ Slide Show) with Laser Pointer, Slide Pen,
//     Dark Slide Toggle, Slide Grid (G), Auto-Play & Native Fullscreen
//   - Rich Right-Click Context Menu on PDF pages, text selections & annotations
//   - Inline Comment/Note Popover (easy add/edit/color/delete without prompt())
//   - Hand Pan Tool + Spacebar-Hold Pan + Middle-Mouse Pan + Ctrl+Wheel/0/1/+/-
//   - Global Drag-and-Drop PDFs anywhere onto the Studio
//   - Tabs 1-4: Reader & Editor | Page Studio | File Converter | OCR & Assets
// ============================================================================

(function (global) {
  "use strict";

  let _initialized = false;
  let _keysBound = false;
  let _spaceHeld = false;
  let _sigTab = "draw";
  let _sigPadDirty = false;
  let _wmImageState = { bytes: null, isPng: true, name: "" };

  // Context Menu, Comment Popover & Slide Show Runtime State
  const _ctxState = { pageNum: 1, nx: 0.5, ny: 0.5, annot: null, selectedText: "" };
  const _commentState = { docId: null, pageNum: 1, annotId: null };
  const _ssState = {
    open: false,
    page: 1,
    dark: false,
    laser: false,
    pen: false,
    gridOpen: false,
    autoPlayTimer: null
  };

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
      _bindGlobalDropAndDismiss();
    }
    renderAll();
  }

  function _bindGlobalDropAndDismiss() {
    document.addEventListener("click", (ev) => {
      if (!ev.target.closest("#pdfx-ctx-menu")) closeContextMenu();
      if (!ev.target.closest(".pdfx-dd-wrap")) {
        document.querySelectorAll(".pdfx-dd-menu.open").forEach(m => m.classList.remove("open"));
      }
      if (!ev.target.closest("#pdfx-comment-pop") && !ev.target.closest(".pdfx-note-pin") && !ev.target.closest(".pdfx-annot-svg") && !ev.target.closest("#pdfx-ctx-menu")) {
        closeCommentPopover();
      }
      if (!ev.target.closest("#pdfx-text-fmt-bar") && !ev.target.closest(".pdfx-tedit-box") && !ev.target.closest(".pdfx-tedit-hit") && !ev.target.closest("#pdfx-ctx-menu")) {
        global.PdfTextEditor?.closeInlineEditor(true);
      }
    });
  }

  function _bindGlobalShortcuts() {
    if (_keysBound) return;
    _keysBound = true;

    document.addEventListener("keydown", (ev) => {
      // Slide Show navigation shortcuts take highest priority while open
      if (_ssState.open) {
        if (ev.key === "Escape") { ev.preventDefault(); closeSlideShow(); return; }
        if (ev.key === "ArrowRight" || ev.key === " " || ev.key === "PageDown") { ev.preventDefault(); slideShowStep(1); return; }
        if (ev.key === "ArrowLeft" || ev.key === "PageUp") { ev.preventDefault(); slideShowStep(-1); return; }
        if (ev.key === "Home") { ev.preventDefault(); slideShowGoTo(1); return; }
        if (ev.key === "End") { ev.preventDefault(); slideShowGoTo(_core().getActiveDoc()?.pageCount || 1); return; }
        if (ev.key === "g" || ev.key === "G") { ev.preventDefault(); toggleSlideShowGrid(); return; }
        if (ev.key === "l" || ev.key === "L") { ev.preventDefault(); toggleSlideShowLaser(); return; }
        return;
      }

      const pane = document.getElementById("tab-extension-pdf");
      if (!pane || !pane.classList.contains("active")) return;
      const tag = (ev.target?.tagName || "").toLowerCase();
      const inEdit = tag === "input" || tag === "textarea" || tag === "select" || Boolean(ev.target?.isContentEditable);
      const doc = _core().getActiveDoc();

      if (ev.code === "Space" && !inEdit && doc && _core().SESSION.activeSubTab === "reader") {
        if (!_spaceHeld) {
          _spaceHeld = true;
          document.getElementById("pdfx-primary-stage")?.classList.add("is-panning-ready");
        }
        ev.preventDefault();
        return;
      }

      if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "f") {
        if (!doc || _core().SESSION.activeSubTab !== "reader") return;
        ev.preventDefault(); toggleSearchBar(true); return;
      }
      if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "h") {
        if (!doc || _core().SESSION.activeSubTab !== "reader") return;
        ev.preventDefault(); toggleSearchBar(true);
        setTimeout(() => document.getElementById("pdfx-replace-in")?.focus(), 45);
        return;
      }
      if ((ev.ctrlKey || ev.metaKey) && ev.key === "0") {
        if (!doc) return;
        ev.preventDefault(); setZoomPreset("fit-width"); return;
      }
      if ((ev.ctrlKey || ev.metaKey) && ev.key === "1") {
        if (!doc) return;
        ev.preventDefault(); setZoomPreset("1.0"); return;
      }
      if ((ev.ctrlKey || ev.metaKey) && (ev.key === "=" || ev.key === "+")) {
        if (!doc) return;
        ev.preventDefault(); adjustZoom(0.15); return;
      }
      if ((ev.ctrlKey || ev.metaKey) && ev.key === "-") {
        if (!doc) return;
        ev.preventDefault(); adjustZoom(-0.15); return;
      }
      if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "z" && !inEdit) {
        if (!doc) return;
        ev.preventDefault();
        if (ev.shiftKey) _ann().redo(doc); else _ann().undo(doc);
        return;
      }
      if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "y" && !inEdit) {
        if (!doc) return;
        ev.preventDefault(); _ann().redo(doc); return;
      }
      if (ev.key === "F5" && doc && !inEdit) {
        ev.preventDefault(); openSlideShow(); return;
      }
      if (ev.key === "Escape") {
        closeContextMenu();
        if (document.getElementById("pdfx-comment-pop")?.classList.contains("open")) { closeCommentPopover(); return; }
        if (document.getElementById("pdfx-sig-modal")?.classList.contains("open")) { closeSignatureModal(); return; }
        if (_core().SESSION.searchBarOpen) { toggleSearchBar(false); return; }
      }
      if (inEdit || !doc || _core().SESSION.activeSubTab !== "reader") return;

      if (ev.key === "ArrowRight" || ev.key === "j" || ev.key === "J") { ev.preventDefault(); goToPage(doc.page + 1); }
      else if (ev.key === "ArrowLeft" || ev.key === "k" || ev.key === "K") { ev.preventDefault(); goToPage(doc.page - 1); }
      else if (ev.key === "+" || ev.key === "=") { ev.preventDefault(); adjustZoom(0.15); }
      else if (ev.key === "-") { ev.preventDefault(); adjustZoom(-0.15); }
      else if ((ev.key === "h" || ev.key === "H") && !ev.ctrlKey) { ev.preventDefault(); setTool(_ann().TOOL_STATE.tool === "hand" ? "select" : "hand"); }
      else if ((ev.key === "e" || ev.key === "E") && !ev.ctrlKey && !ev.metaKey) { ev.preventDefault(); setTool(_ann().TOOL_STATE.tool === "edit-text" ? "select" : "edit-text"); }
    });

    document.addEventListener("keyup", (ev) => {
      if (ev.code === "Space" && _spaceHeld) {
        _spaceHeld = false;
        if (_ann().TOOL_STATE.tool !== "hand") {
          document.getElementById("pdfx-primary-stage")?.classList.remove("is-panning-ready", "is-panning-active");
        }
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
    const isStudioFs = Boolean(global.StudioFullscreen && global.StudioFullscreen.isActive("extension-pdf"));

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
                Pro PDF reader, annotator, slide presenter, page studio, converter &amp; local OCR.
              </div>
            </div>
          </div>

          <div class="pdfx-session-actions">
            <button type="button" class="pdfx-tbtn is-primary" onclick="document.getElementById('pdfx-open-file-in').click()">📂 Open PDF(s)</button>
            <button type="button" class="pdfx-tbtn" onclick="PdfExtensionStudio.loadSamplePaper()" title="Generate a 4-page scientific PDF with figure, table, bookmarks & AcroForm">🧪 Sample Paper</button>
            ${doc && canBridge ? `
              <div class="pdfx-bridge-group">
                <span class="pdfx-bridge-lbl">Send to:</span>
                <button type="button" class="pdfx-tbtn" onclick="PdfExtensionStudio.bridgeToSuite('finder')" title="Send title & abstract to AI Journal Finder">🎯 Journal</button>
                <button type="button" class="pdfx-tbtn" onclick="PdfExtensionStudio.bridgeToSuite('plagiarism')" title="Send text to Duplicate / Plagiarism Check">🛡️ Plagiarism</button>
                <button type="button" class="pdfx-tbtn" onclick="PdfExtensionStudio.bridgeToSuite('diff')" title="Send text to Compare 2 Word / PDF Files">⚖️ Compare</button>
              </div>
            ` : ""}
            <span class="studio-fs-sep studio-fs-only" aria-hidden="true"></span>
            <button type="button" id="extension-pdf-fs-os-btn" class="pdfx-tbtn studio-fs-only studio-fs-chip"
              onclick="StudioFullscreen.toggleNativeFullscreen()" title="Expand to full monitor (F11)">🖥️</button>
            <button type="button" id="extension-pdf-studio-fs-btn" class="pdfx-tbtn studio-fs-btn${isStudioFs ? " is-active" : ""}"
              onclick="StudioFullscreen.toggle('extension-pdf')" title="Expand PDF Studio to Full Screen (Shift+F)">
              ${isStudioFs ? "⤡ Exit Fullscreen" : "⛶ Fullscreen"}
            </button>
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
              onclick="PdfExtensionStudio.switchSubTab('converter')">🔄 File Converter</button>
            <button type="button" class="pdfx-subtab-btn${S.activeSubTab === "ocr" ? " active" : ""}" data-pdfx-tab="ocr"
              onclick="PdfExtensionStudio.switchSubTab('ocr')">🔍 OCR &amp; Asset Extractor</button>
          </div>
          ${doc ? `<div id="pdfx-doc-meta-line" style="font-size:11.5px; color:var(--text-muted); font-weight:600;">
            <strong>${_esc(doc.name)}</strong> · ${doc.pageCount}p · ${_core().formatBytes(doc.size)} · ${_ann().listAllAnnotations(doc).length} comment(s)
          </div>` : ""}
        </div>
      </div>

      <!-- Active Workspace Stage -->
      <div id="pdfx-stage-mount"></div>

      <!-- Floating Right-Click Context Menu -->
      <div id="pdfx-ctx-menu" class="pdfx-ctx-menu" role="menu"></div>

      <!-- Inline Comment / Sticky Note Popover Card -->
      <div id="pdfx-comment-pop" class="pdfx-comment-pop" role="dialog" aria-label="Edit Comment"></div>

      <!-- Signature Studio Modal -->
      <div id="pdfx-sig-modal" class="pdfx-modal-ov" role="dialog" aria-modal="true" aria-label="Digital Signature Studio"
        onclick="if(event.target===this)PdfExtensionStudio.closeSignatureModal()">
        <div class="pdfx-modal-box" id="pdfx-sig-modal-box"></div>
      </div>

      <!-- Cinema Slide Show / Fullscreen Presentation Overlay (F5) -->
      <div id="pdfx-slideshow-overlay" class="pdfx-slideshow-ov" role="dialog" aria-modal="true" aria-label="PDF Slide Show Presentation"></div>
      <div id="pdfx-ss-laser-dot" class="pdfx-ss-laser-dot"></div>
    `;

    // Global drag-and-drop PDF anywhere onto #pdf-studio-root
    root.ondragover = (ev) => {
      if (ev.dataTransfer?.types?.includes("Files")) ev.preventDefault();
    };
    root.ondrop = async (ev) => {
      if (!ev.dataTransfer?.files?.length) return;
      const pdfs = Array.from(ev.dataTransfer.files).filter(f => /\.pdf$/i.test(f.name) || f.type === "application/pdf");
      if (pdfs.length && !ev.target.closest("#pdfx-tool-stage") && !ev.target.closest("#pdfx-conv-body")) {
        ev.preventDefault();
        await _openAndRefresh(pdfs);
      }
    };

    _renderActiveSubTab();
  }

  function _renderActiveSubTab() {
    const mount = document.getElementById("pdfx-stage-mount");
    if (!mount) return;
    const S = _core().SESSION;
    const doc = _core().getActiveDoc();

    if (S.activeSubTab === "converter" && global.PdfPhase2Ui) {
      global.PdfPhase2Ui.renderConverterTab(mount);
      return;
    }
    if (S.activeSubTab === "ocr" && global.PdfPhase2Ui) {
      global.PdfPhase2Ui.renderOcrTab(mount);
      return;
    }
    if (S.activeSubTab === "toolbox") {
      _renderToolboxStage(mount);
      return;
    }

    if (!doc) {
      mount.innerHTML = `
        <div id="pdfx-dropzone" class="pdfx-empty-hero" onclick="document.getElementById('pdfx-open-file-in').click()">
          <div class="pdfx-empty-ico">📑</div>
          <div class="pdfx-empty-title">Drop one or more PDF files here to read, annotate, present, or convert</div>
          <div class="pdfx-empty-desc">
            Supports right-click quick actions, Space/Hand pan &amp; Ctrl+Wheel zoom, inline comments, True Dark Mode (with original figure colors), Dual Split-Pane reading, Fullscreen Slide Show (F5), genuine pdf-lib Save, Visual Page Toolbox, 2-way Word/Excel/PPTX/Image conversions &amp; local Web Worker OCR.
          </div>
          <div class="pdfx-empty-btns" onclick="event.stopPropagation()">
            <button type="button" class="btn btn-primary" onclick="document.getElementById('pdfx-open-file-in').click()">📂 Browse PDF Files</button>
            <button type="button" class="btn btn-outline" onclick="PdfExtensionStudio.loadSamplePaper()">🧪 Open 4-Page Scientific Sample PDF</button>
          </div>
        </div>
      `;
      const dz = document.getElementById("pdfx-dropzone");
      if (dz) {
        dz.ondragover = (e) => { e.preventDefault(); dz.classList.add("is-dragover"); };
        dz.ondragleave = () => dz.classList.remove("is-dragover");
        dz.ondrop = async (e) => { e.preventDefault(); dz.classList.remove("is-dragover"); if (e.dataTransfer?.files?.length) await _openAndRefresh(e.dataTransfer.files); };
      }
      return;
    }

    _renderReaderShell(mount, doc);
  }

  // ---------- TAB 1: COMPACT PRO PDF READER & ANNOTATOR SHELL ----------
  function _renderReaderShell(mount, doc) {
    const S = _core().SESSION;
    const T = _ann().TOOL_STATE;
    const stamps = _ann().getAllStamps();
    const otherDocs = S.docs;
    const isShapeActive = ["rect", "ellipse", "line", "arrow", "callout"].includes(T.tool);
    const shapeIcons = { rect: "▭ Rect", ellipse: "◯ Ellipse", line: "╱ Line", arrow: "↗ Arrow", callout: "💬 Callout" };

    mount.innerHTML = `
      <div id="pdfx-reader-shell" class="pdfx-reader-shell pdfx-theme-${_esc(doc.theme)}">
        <!-- Row 1: Compact Reader Navigation, Layout, Zoom, Theme, Search & Slide Show -->
        <div class="pdfx-rbar">
          <div class="pdfx-rgroup">
            <button type="button" class="pdfx-tbtn${S.sidebarOpen ? " active" : ""}" onclick="PdfExtensionStudio.toggleSidebar()" title="Toggle Left Sidebar (Pages, Outline, Notes, Files)">◧ Sidebar</button>
            <span class="pdfx-rsep"></span>
            <button type="button" class="pdfx-tbtn" onclick="PdfExtensionStudio.goToPage(${doc.page - 1})" ${doc.page <= 1 ? "disabled" : ""} title="Previous page (← / K)">◀</button>
            <input type="number" id="pdfx-page-num-in" class="pdfx-num-in" min="1" max="${doc.pageCount}" value="${doc.page}"
              onchange="PdfExtensionStudio.goToPage(Number(this.value))" aria-label="Page number" />
            <span style="font-size:11.5px; font-weight:700; color:var(--text-muted);">/ ${doc.pageCount}</span>
            <button type="button" class="pdfx-tbtn" onclick="PdfExtensionStudio.goToPage(${doc.page + 1})" ${doc.page >= doc.pageCount ? "disabled" : ""} title="Next page (→ / J)">▶</button>
            <span class="pdfx-rsep"></span>
            <select class="pdfx-select" onchange="PdfExtensionStudio.setViewMode(this.value)" title="Page layout mode" aria-label="Layout mode">
              <option value="continuous"${doc.viewMode === "continuous" ? " selected" : ""}>📜 Continuous</option>
              <option value="single"${doc.viewMode === "single" ? " selected" : ""}>📄 Single</option>
              <option value="spread"${doc.viewMode === "spread" ? " selected" : ""}>📖 Spread</option>
            </select>
            ${doc.viewMode === "spread" ? `<button type="button" class="pdfx-tbtn${doc.coverOffset ? " active" : ""}" onclick="PdfExtensionStudio.toggleCoverOffset()" title="Keep Page 1 solo as Cover">Cover</button>` : ""}
            <button type="button" id="pdfx-split-btn" class="pdfx-tbtn${doc.splitMode ? " active" : ""}" onclick="PdfExtensionStudio.toggleSplitPane()" title="Dual Split-Pane Reader">⫿ Split</button>
          </div>

          <div class="pdfx-rgroup">
            <button type="button" class="pdfx-tbtn" onclick="PdfExtensionStudio.adjustZoom(-0.15)" title="Zoom out (Ctrl+-)">−</button>
            <select class="pdfx-select" onchange="PdfExtensionStudio.setZoomPreset(this.value)" title="Zoom level (Ctrl+Wheel, Ctrl+0 Fit, Ctrl+1 100%)" aria-label="Zoom level">
              <option value="fit-width"${doc.zoomMode === "fit-width" ? " selected" : ""}>Fit Width</option>
              <option value="fit-page"${doc.zoomMode === "fit-page" ? " selected" : ""}>Fit Page</option>
              <option value="1.0"${doc.zoomMode === "custom" && Math.abs(doc.zoom - 1.0) < 0.02 ? " selected" : ""}>100%</option>
              <option value="1.25"${doc.zoomMode === "custom" && Math.abs(doc.zoom - 1.25) < 0.02 ? " selected" : ""}>125%</option>
              <option value="1.5"${doc.zoomMode === "custom" && Math.abs(doc.zoom - 1.5) < 0.02 ? " selected" : ""}>150%</option>
              <option value="2.0"${doc.zoomMode === "custom" && Math.abs(doc.zoom - 2.0) < 0.02 ? " selected" : ""}>200%</option>
              <option value="3.0"${doc.zoomMode === "custom" && Math.abs(doc.zoom - 3.0) < 0.02 ? " selected" : ""}>300%</option>
              ${doc.zoomMode === "custom" && ![1, 1.25, 1.5, 2, 3].some(v => Math.abs(doc.zoom - v) < 0.02) ? `<option value="${doc.zoom}" selected>${Math.round(doc.zoom * 100)}%</option>` : ""}
            </select>
            <button type="button" class="pdfx-tbtn" onclick="PdfExtensionStudio.adjustZoom(0.15)" title="Zoom in (Ctrl++)">+</button>
            <button type="button" class="pdfx-tbtn" onclick="PdfExtensionStudio.rotateView(-90)" title="Rotate 90° CCW">↺</button>
            <button type="button" class="pdfx-tbtn" onclick="PdfExtensionStudio.rotateView(90)" title="Rotate 90° CW">↻</button>
            <span class="pdfx-rsep"></span>
            <select id="pdfx-theme-select" class="pdfx-select" onchange="PdfExtensionStudio.setTheme(this.value)" title="Reading theme" aria-label="Reading theme">
              <option value="light"${doc.theme === "light" ? " selected" : ""}>☀️ Light</option>
              <option value="sepia"${doc.theme === "sepia" ? " selected" : ""}>📜 Sepia</option>
              <option value="dark"${doc.theme === "dark" ? " selected" : ""}>🌙 Dark</option>
              <option value="midnight"${doc.theme === "midnight" ? " selected" : ""}>🌌 Midnight</option>
            </select>
            ${(doc.theme === "dark" || doc.theme === "midnight") ? `
              <button type="button" class="pdfx-tbtn${doc.preserveImages ? " active" : ""}" onclick="PdfExtensionStudio.togglePreserveImages()" title="Preserve original figure colors in Dark Mode">🖼️ True Figs</button>
            ` : ""}
            <button type="button" class="pdfx-tbtn${S.searchBarOpen ? " active" : ""}" onclick="PdfExtensionStudio.toggleSearchBar()" title="Find in PDF (Ctrl+F)">🔎 Find</button>
            <button type="button" id="pdfx-slideshow-btn" class="pdfx-tbtn is-primary" onclick="PdfExtensionStudio.openSlideShow()" title="Full-Screen Slide Show / Presentation Mode (F5)">📽️ Slide Show</button>
          </div>
        </div>

        <!-- Row 2: Compact Streamlined Annotation & Edit Toolbar -->
        <div class="pdfx-abar">
          <div class="pdfx-rgroup">
            <button type="button" class="pdfx-tbtn${T.tool === "select" ? " active" : ""}" data-pdfx-tool="select" onclick="PdfExtensionStudio.setTool('select')" title="Select text or move annotations">🖱️</button>
            <button type="button" class="pdfx-tbtn${T.tool === "hand" ? " active" : ""}" data-pdfx-tool="hand" onclick="PdfExtensionStudio.setTool('hand')" title="Hand Pan Tool — drag to scroll (or hold Space / Middle-click anywhere!)">✋</button>
            <button type="button" class="pdfx-tbtn${T.tool === "edit-text" ? " active" : ""}" data-pdfx-tool="edit-text" onclick="PdfExtensionStudio.setTool('edit-text')" title="Direct PDF Text Editor — click any existing text in PDF to edit font, size, color &amp; content (Shortcut: E)">✏️ Edit</button>
            <span class="pdfx-rsep"></span>
            <button type="button" class="pdfx-tbtn${T.tool === "highlight" ? " active" : ""}" data-pdfx-tool="highlight" onclick="PdfExtensionStudio.setTool('highlight')" title="Select text to highlight">🖍️ Highlight</button>
            <button type="button" class="pdfx-tbtn${T.tool === "underline" ? " active" : ""}" data-pdfx-tool="underline" onclick="PdfExtensionStudio.setTool('underline')" title="Underline text">U̲</button>
            <button type="button" class="pdfx-tbtn${T.tool === "strike" ? " active" : ""}" data-pdfx-tool="strike" onclick="PdfExtensionStudio.setTool('strike')" title="Strikethrough text">S̶</button>
            <button type="button" class="pdfx-tbtn${T.tool === "squiggly" ? " active" : ""}" data-pdfx-tool="squiggly" onclick="PdfExtensionStudio.setTool('squiggly')" title="Squiggly underline">〰️</button>
            <button type="button" class="pdfx-tbtn${T.tool === "note" ? " active" : ""}" data-pdfx-tool="note" onclick="PdfExtensionStudio.setTool('note')" title="Click anywhere on page to add an inline comment pin">📌 Note</button>
            <span class="pdfx-rsep"></span>
            <button type="button" class="pdfx-tbtn${T.tool === "ink" ? " active" : ""}" data-pdfx-tool="ink" onclick="PdfExtensionStudio.setTool('ink')" title="Freehand Stylus / Mouse Pen">✒️ Pen</button>
            <button type="button" class="pdfx-tbtn${T.tool === "ink-hl" ? " active" : ""}" data-pdfx-tool="ink-hl" onclick="PdfExtensionStudio.setTool('ink-hl')" title="Freehand Highlighter Ink">🖌️</button>
            <button type="button" class="pdfx-tbtn${T.tool === "eraser" ? " active" : ""}" data-pdfx-tool="eraser" onclick="PdfExtensionStudio.setTool('eraser')" title="Click any ink/annotation to erase">🧹</button>

            <div class="pdfx-dd-wrap">
              <button type="button" class="pdfx-tbtn${isShapeActive ? " active" : ""}" onclick="event.stopPropagation();document.getElementById('pdfx-shapes-dd').classList.toggle('open')" title="Vector Shapes & Callout">
                ${isShapeActive ? shapeIcons[T.tool] : "📐 Shapes"} ▾
              </button>
              <div id="pdfx-shapes-dd" class="pdfx-dd-menu">
                <button type="button" class="pdfx-dd-item${T.tool === "rect" ? " active" : ""}" onclick="PdfExtensionStudio.setTool('rect')">▭ Rectangle</button>
                <button type="button" class="pdfx-dd-item${T.tool === "ellipse" ? " active" : ""}" onclick="PdfExtensionStudio.setTool('ellipse')">◯ Ellipse</button>
                <button type="button" class="pdfx-dd-item${T.tool === "line" ? " active" : ""}" onclick="PdfExtensionStudio.setTool('line')">╱ Line</button>
                <button type="button" class="pdfx-dd-item${T.tool === "arrow" ? " active" : ""}" onclick="PdfExtensionStudio.setTool('arrow')">↗ Arrow</button>
                <button type="button" class="pdfx-dd-item${T.tool === "callout" ? " active" : ""}" onclick="PdfExtensionStudio.setTool('callout')">💬 Callout Box</button>
              </div>
            </div>

            <button type="button" class="pdfx-tbtn${T.tool === "textbox" ? " active" : ""}" data-pdfx-tool="textbox" onclick="PdfExtensionStudio.setTool('textbox')" title="Insert editable Text Box">T Text</button>
            <button type="button" class="pdfx-tbtn${T.tool === "signature" ? " active" : ""}" data-pdfx-tool="signature" onclick="PdfExtensionStudio.setTool('signature')" title="Place Digital Signature">✍️ Sign</button>
            <button type="button" class="pdfx-tbtn${T.tool === "stamp" ? " active" : ""}" data-pdfx-tool="stamp" onclick="PdfExtensionStudio.setTool('stamp')" title="Place Stamp">🏷️ Stamp</button>
            <button type="button" class="pdfx-tbtn is-danger${T.tool === "redact" ? " active" : ""}" data-pdfx-tool="redact" onclick="PdfExtensionStudio.setTool('redact')" title="True Blackout Redaction (permanently flattened on save)">⬛ Redact</button>
          </div>

          <div class="pdfx-rgroup">
            ${_ann().HIGHLIGHT_COLORS.map(c => `
              <button type="button" class="pdfx-color-swatch${T.color === c.hex ? " active" : ""}" style="background:${c.hex};"
                onclick="PdfExtensionStudio.setHighlightColor('${c.hex}')" title="${_esc(c.label)}"></button>
            `).join("")}
            <input type="color" value="${_esc(T.strokeColor)}" title="Ink / Shape / Text Color" style="width:20px;height:20px;border:none;background:none;cursor:pointer;"
              onchange="PdfExtensionStudio.setStrokeColor(this.value)" />
            <select class="pdfx-select" style="width:74px;height:27px;padding:0 4px 0 6px;" title="Stroke width" onchange="PdfExtensionStudio.setStrokeWidth(Number(this.value))">
              ${[1.5, 2.5, 4, 6, 8].map(w => `<option value="${w}"${T.strokeWidth === w ? " selected" : ""}>${w}px</option>`).join("")}
            </select>
            ${T.tool === "stamp" ? `
              <select class="pdfx-select" style="height:27px;" onchange="PdfExtensionStudio.setActiveStamp(this.value)">
                ${stamps.map(s => `<option value="${_esc(s.id)}"${T.activeStampId === s.id ? " selected" : ""}>${_esc(s.text)}</option>`).join("")}
              </select>
              <button type="button" class="pdfx-tbtn" onclick="PdfExtensionStudio.createCustomStampPrompt()">+ Stamp</button>
            ` : ""}
            ${T.tool === "signature" ? `<button type="button" class="pdfx-tbtn" onclick="PdfExtensionStudio.openSignatureModal()">⚙️ Signatures</button>` : ""}
            <span class="pdfx-rsep"></span>
            <button type="button" id="pdfx-undo-btn" class="pdfx-tbtn" onclick="PdfExtensionStudio.undo()" ${doc.undoStack.length ? "" : "disabled"} title="Undo (Ctrl+Z)">↶</button>
            <button type="button" id="pdfx-redo-btn" class="pdfx-tbtn" onclick="PdfExtensionStudio.redo()" ${doc.redoStack.length ? "" : "disabled"} title="Redo (Ctrl+Y)">↷</button>
            <button type="button" class="pdfx-tbtn is-teal" id="pdfx-save-edit-btn" onclick="PdfExtensionStudio.savePdf('editable')" title="Save genuine editable PDF via pdf-lib">💾 Save</button>
            <button type="button" class="pdfx-tbtn" id="pdfx-save-flat-btn" onclick="PdfExtensionStudio.savePdf('flattened')" title="Save flattened PDF with all edits burned in">🔒 Flat</button>
          </div>
        </div>

        <!-- Expandable Full-Text Search & Direct Find/Replace Bar -->
        <div id="pdfx-search-bar" class="pdfx-search-bar${S.searchBarOpen ? " open" : ""}">
          <input type="text" id="pdfx-search-in" class="pdfx-search-in" style="width:175px;min-width:120px;max-width:210px;flex:0 1 175px;" value="${_esc(doc.searchQuery)}"
            placeholder="Find in PDF..." onkeydown="if(event.key==='Enter'){event.preventDefault();PdfExtensionStudio.runSearch(event.shiftKey?-1:1);}" />
          <label style="font-size:11.3px;display:inline-flex;align-items:center;gap:3px;white-space:nowrap;"><input type="checkbox" id="pdfx-search-case" ${doc.searchOpts.matchCase ? "checked" : ""} onchange="PdfExtensionStudio.runSearch(0)"/> Case</label>
          <label style="font-size:11.3px;display:inline-flex;align-items:center;gap:3px;white-space:nowrap;"><input type="checkbox" id="pdfx-search-word" ${doc.searchOpts.wholeWord ? "checked" : ""} onchange="PdfExtensionStudio.runSearch(0)"/> Word</label>
          <button type="button" class="pdfx-tbtn" onclick="PdfExtensionStudio.runSearch(0)">Find</button>
          <span id="pdfx-search-count" class="pdfx-search-count">${doc.searchMatches.length ? `${doc.searchIdx + 1}/${doc.searchMatches.length}` : (doc.searchQuery ? "0" : "")}</span>
          <button type="button" class="pdfx-tbtn" onclick="PdfExtensionStudio.stepSearch(-1)" ${doc.searchMatches.length ? "" : "disabled"} title="Previous match">▲</button>
          <button type="button" class="pdfx-tbtn" onclick="PdfExtensionStudio.stepSearch(1)" ${doc.searchMatches.length ? "" : "disabled"} title="Next match">▼</button>
          <span class="pdfx-rsep"></span>
          <input type="text" id="pdfx-replace-in" class="pdfx-search-in" style="width:165px;min-width:120px;max-width:200px;flex:0 1 165px;" placeholder="Replace text in PDF..."
            onkeydown="if(event.key==='Enter'){event.preventDefault();PdfExtensionStudio.runReplaceInPdf('all');}" />
          <button type="button" class="pdfx-tbtn" onclick="PdfExtensionStudio.runReplaceInPdf('current')" title="Replace matches on current page">🔁 Page</button>
          <button type="button" class="pdfx-tbtn is-primary" onclick="PdfExtensionStudio.runReplaceInPdf('all')" title="Replace matching PDF text across all pages">🔁 Replace All</button>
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
              ${doc.splitMode ? `<div class="pdfx-pane-subbar"><span>Primary — ${_esc(doc.name)}</span><span>Page ${doc.page} / ${doc.pageCount}</span></div>` : ""}
              <div id="pdfx-primary-stage" class="pdfx-scroll-stage${doc.viewMode === "spread" ? " is-spread-mode" : ""}${T.tool === "hand" ? " is-panning-ready" : ""}"></div>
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

    _bindStageInteractions(document.getElementById("pdfx-primary-stage"), doc);
    _renderSidebarContent(doc);
    _renderViewportPages(doc);
  }

  // ---------- Stage Interactions: Ctrl+Wheel Zoom, Hand/Space/Middle-Drag Pan, Right-Click Context Menu ----------
  function _bindStageInteractions(stage, doc) {
    if (!stage || !doc) return;

    // 1) Ctrl/Cmd + Mouse Wheel smooth zoom
    stage.addEventListener("wheel", (ev) => {
      if (ev.ctrlKey || ev.metaKey) {
        ev.preventDefault();
        adjustZoom(ev.deltaY < 0 ? 0.14 : -0.14);
      }
    }, { passive: false });

    // 2) Hand Pan / Spacebar-Hold Pan / Middle-Mouse-Button Drag Pan
    stage.addEventListener("pointerdown", (ev) => {
      const isHand = _ann().TOOL_STATE.tool === "hand" || _spaceHeld || ev.button === 1;
      if (!isHand) return;
      ev.preventDefault();
      const startX = ev.clientX, startY = ev.clientY;
      const origL = stage.scrollLeft, origT = stage.scrollTop;
      stage.classList.add("is-panning-active");
      const onMv = (m) => {
        stage.scrollLeft = origL - (m.clientX - startX);
        stage.scrollTop = origT - (m.clientY - startY);
      };
      const onUp = () => {
        stage.classList.remove("is-panning-active");
        window.removeEventListener("pointermove", onMv);
        window.removeEventListener("pointerup", onUp);
      };
      window.addEventListener("pointermove", onMv);
      window.addEventListener("pointerup", onUp);
    });

    // 3) Double-click in Hand mode toggles smart zoom (100% ↔ 165%)
    stage.addEventListener("dblclick", (ev) => {
      if (_ann().TOOL_STATE.tool !== "hand") return;
      const curDoc = _core().getActiveDoc();
      if (!curDoc) return;
      if (curDoc.zoomMode === "custom" && curDoc.zoom > 1.4) setZoomPreset("fit-width");
      else setZoomPreset("1.5");
    });

    // 4) Rich Right-Click Context Menu anywhere on a PDF page
    stage.addEventListener("contextmenu", (ev) => {
      const frame = ev.target.closest(".pdfx-page-wrap");
      if (!frame) return;
      ev.preventDefault();
      const pageNum = Number(frame.dataset.page) || doc.page;
      const r = frame.getBoundingClientRect();
      const nx = Math.max(0.02, Math.min(0.96, (ev.clientX - r.left) / r.width));
      const ny = Math.max(0.02, Math.min(0.96, (ev.clientY - r.top) / r.height));
      openContextMenu(ev, pageNum, { nx, ny });
    });
  }

  // ---------- Rich Right-Click Context Menu ----------
  function openContextMenu(ev, pageNum, opts = {}) {
    const menu = document.getElementById("pdfx-ctx-menu");
    const doc = _core().getActiveDoc();
    if (!menu || !doc) return;

    const sel = window.getSelection();
    const selText = sel && !sel.isCollapsed ? sel.toString().replace(/\s+/g, " ").trim() : "";
    _ctxState.pageNum = pageNum;
    _ctxState.nx = opts.nx ?? 0.5;
    _ctxState.ny = opts.ny ?? 0.5;
    _ctxState.annot = opts.annot || null;
    _ctxState.selectedText = selText;

    const items = [];
    if (selText) {
      items.push(`<div class="pdfx-ctx-sec">Selected Text</div>`);
      items.push(`<button type="button" class="pdfx-ctx-item" onclick="PdfExtensionStudio.ctxAction('copy-sel')"><span>📋 Copy Selected Text</span><span class="pdfx-ctx-kbd">Ctrl+C</span></button>`);
      items.push(`<button type="button" class="pdfx-ctx-item" onclick="PdfExtensionStudio.ctxAction('hl-sel')"><span>🖍️ Highlight Selection</span></button>`);
      items.push(`<button type="button" class="pdfx-ctx-item" onclick="PdfExtensionStudio.ctxAction('hl-comment-sel')"><span>📌 Highlight + Add Comment…</span></button>`);
      items.push(`<button type="button" class="pdfx-ctx-item" onclick="PdfExtensionStudio.ctxAction('ul-sel')"><span>U̲ Underline Selection</span></button>`);
      items.push(`<button type="button" class="pdfx-ctx-item" onclick="PdfExtensionStudio.ctxAction('st-sel')"><span>S̶ Strikethrough Selection</span></button>`);
      items.push(`<button type="button" class="pdfx-ctx-item" onclick="PdfExtensionStudio.ctxAction('search-sel')"><span>🔎 Search Selection in PDF</span></button>`);
      items.push(`<div class="pdfx-ctx-sep"></div>`);
    }
    if (_ctxState.annot) {
      const isTe = _ctxState.annot.type === "textedit";
      items.push(`<div class="pdfx-ctx-sec">${isTe ? "Edited PDF Text" : "Annotation"} (Page ${pageNum})</div>`);
      items.push(`<button type="button" class="pdfx-ctx-item" onclick="PdfExtensionStudio.ctxAction('edit-annot')"><span>${isTe ? "✏️ Edit Text & Format…" : "✏️ Edit Comment / Note…"}</span></button>`);
      items.push(`<button type="button" class="pdfx-ctx-item is-danger" onclick="PdfExtensionStudio.ctxAction('del-annot')"><span>${isTe ? "↺ Restore Original PDF Text" : "🗑️ Delete Annotation"}</span></button>`);
      items.push(`<div class="pdfx-ctx-sep"></div>`);
    }

    items.push(`<div class="pdfx-ctx-sec">Page ${pageNum} Quick Actions</div>`);
    items.push(`<button type="button" class="pdfx-ctx-item" onclick="PdfExtensionStudio.ctxAction('edit-pdf-text')"><span>✏️ Edit Existing PDF Text Here</span><span class="pdfx-ctx-kbd">E</span></button>`);
    items.push(`<button type="button" class="pdfx-ctx-item" onclick="PdfExtensionStudio.ctxAction('add-note')"><span>📌 Add Comment Here</span></button>`);
    items.push(`<button type="button" class="pdfx-ctx-item" onclick="PdfExtensionStudio.ctxAction('add-text')"><span>T Insert Text Box Here</span></button>`);
    items.push(`<button type="button" class="pdfx-ctx-item" onclick="PdfExtensionStudio.ctxAction('add-stamp')"><span>🏷️ Place Stamp Here</span></button>`);
    items.push(`<button type="button" class="pdfx-ctx-item" onclick="PdfExtensionStudio.ctxAction('toggle-hand')"><span>✋ ${_ann().TOOL_STATE.tool === "hand" ? "Switch to Select" : "Hand Pan Tool"}</span><span class="pdfx-ctx-kbd">H / Space</span></button>`);
    items.push(`<div class="pdfx-ctx-sep"></div>`);
    items.push(`<button type="button" class="pdfx-ctx-item" onclick="PdfExtensionStudio.ctxAction('zoom-in')"><span>🔍 Zoom In</span><span class="pdfx-ctx-kbd">Ctrl++</span></button>`);
    items.push(`<button type="button" class="pdfx-ctx-item" onclick="PdfExtensionStudio.ctxAction('zoom-out')"><span>🔍 Zoom Out</span><span class="pdfx-ctx-kbd">Ctrl+-</span></button>`);
    items.push(`<button type="button" class="pdfx-ctx-item" onclick="PdfExtensionStudio.ctxAction('fit-width')"><span>↔️ Fit Width</span><span class="pdfx-ctx-kbd">Ctrl+0</span></button>`);
    items.push(`<button type="button" class="pdfx-ctx-item" onclick="PdfExtensionStudio.ctxAction('rot-cw')"><span>↻ Rotate 90° CW</span></button>`);
    items.push(`<div class="pdfx-ctx-sep"></div>`);
    items.push(`<button type="button" class="pdfx-ctx-item" onclick="PdfExtensionStudio.ctxAction('slideshow')"><span>📽️ Slide Show from Page ${pageNum}</span><span class="pdfx-ctx-kbd">F5</span></button>`);
    items.push(`<button type="button" class="pdfx-ctx-item" onclick="PdfExtensionStudio.ctxAction('studio-fs')"><span>⛶ Toggle Studio Fullscreen</span><span class="pdfx-ctx-kbd">Shift+F</span></button>`);
    items.push(`<button type="button" class="pdfx-ctx-item" onclick="PdfExtensionStudio.ctxAction('copy-page-hd')"><span>🖼️ Copy Page Image (HD)</span></button>`);
    items.push(`<button type="button" class="pdfx-ctx-item" onclick="PdfExtensionStudio.ctxAction('save-page-png')"><span>💾 Save Page ${pageNum} as PNG</span></button>`);

    menu.innerHTML = items.join("");
    menu.classList.add("open");
    const mw = menu.offsetWidth || 240;
    const mh = menu.offsetHeight || 340;
    const left = Math.max(8, Math.min(window.innerWidth - mw - 10, ev.clientX));
    const top = Math.max(8, Math.min(window.innerHeight - mh - 10, ev.clientY));
    menu.style.left = `${left}px`;
    menu.style.top = `${top}px`;
  }

  function closeContextMenu() {
    document.getElementById("pdfx-ctx-menu")?.classList.remove("open");
  }

  async function ctxAction(act) {
    const doc = _core().getActiveDoc();
    const { pageNum, nx, ny, annot, selectedText } = _ctxState;
    const menuRect = document.getElementById("pdfx-ctx-menu")?.getBoundingClientRect() || { left: 260, top: 220 };
    closeContextMenu();
    if (!doc) return;

    if (act === "copy-sel") {
      navigator.clipboard?.writeText(selectedText); _toast("📋 Copied selected text!", "success");
    } else if (act === "hl-sel") {
      _ann().applyMarkupToSelection(doc, "highlight");
    } else if (act === "hl-comment-sel") {
      const created = _ann().applyMarkupToSelection(doc, "highlight");
      if (created) openCommentPopover(doc, created.page, created, menuRect.left, menuRect.top);
    } else if (act === "ul-sel") {
      _ann().applyMarkupToSelection(doc, "underline");
    } else if (act === "st-sel") {
      _ann().applyMarkupToSelection(doc, "strike");
    } else if (act === "search-sel") {
      toggleSearchBar(true);
      const inp = document.getElementById("pdfx-search-in");
      if (inp) { inp.value = selectedText.slice(0, 80); runSearch(0); }
    } else if (act === "edit-annot" && annot) {
      if (annot.type === "textedit" && global.PdfTextEditor) global.PdfTextEditor.openInlineEditor(doc, pageNum, annot);
      else openCommentPopover(doc, pageNum, annot, menuRect.left, menuRect.top);
    } else if (act === "del-annot" && annot) {
      _ann().deleteAnnotation(doc, pageNum, annot.id);
    } else if (act === "edit-pdf-text") {
      if (global.PdfTextEditor) await global.PdfTextEditor.editNearestTextAt(doc, pageNum, nx, ny);
    } else if (act === "add-note") {
      const created = _ann().addAnnotation(doc, pageNum, { type: "note", x: nx, y: ny, color: "#f59e0b", comment: "" });
      if (created) openCommentPopover(doc, pageNum, created, menuRect.left, menuRect.top);
    } else if (act === "add-text") {
      const created = _ann().addAnnotation(doc, pageNum, { type: "textbox", x: nx, y: ny, w: 0.25, h: 0.055, text: "New Note", color: _ann().TOOL_STATE.strokeColor, fontSize: 13 });
      if (created) openCommentPopover(doc, pageNum, created, menuRect.left, menuRect.top);
    } else if (act === "add-stamp") {
      const st = _ann().getAllStamps()[0];
      _ann().addAnnotation(doc, pageNum, { type: "stamp", x: Math.max(0, nx - 0.08), y: Math.max(0, ny - 0.02), text: st.text, color: st.color, fontSize: 14 });
    } else if (act === "toggle-hand") {
      setTool(_ann().TOOL_STATE.tool === "hand" ? "select" : "hand");
    } else if (act === "zoom-in") { adjustZoom(0.18); }
    else if (act === "zoom-out") { adjustZoom(-0.18); }
    else if (act === "fit-width") { setZoomPreset("fit-width"); }
    else if (act === "rot-cw") { rotateView(90); }
    else if (act === "slideshow") { openSlideShow(pageNum); }
    else if (act === "studio-fs") { global.StudioFullscreen?.toggle("extension-pdf"); }
    else if (act === "copy-page-hd") {
      const cv = document.querySelector(`#pdfx-primary-stage .pdfx-page-wrap[data-page="${pageNum}"] .pdfx-page-canvas`);
      if (cv && navigator.clipboard && global.ClipboardItem) {
        cv.toBlob(async (b) => {
          try { await navigator.clipboard.write([new ClipboardItem({ "image/png": b })]); _toast(`🖼️ Copied Page ${pageNum} image to clipboard!`, "success"); }
          catch (_) { _toast("Clipboard image copy blocked by browser permissions.", "warn"); }
        });
      }
    } else if (act === "save-page-png") {
      const cv = document.querySelector(`#pdfx-primary-stage .pdfx-page-wrap[data-page="${pageNum}"] .pdfx-page-canvas`);
      if (cv) cv.toBlob(b => _core().downloadBlob(b, `${doc.name.replace(/\.pdf$/i, "")}_page_${pageNum}.png`));
    }
  }

  // ---------- Sleek Inline Comment / Sticky Note Popover Card ----------
  function openCommentPopover(doc, pageNum, annot, clientX = 320, clientY = 240) {
    const pop = document.getElementById("pdfx-comment-pop");
    if (!pop || !doc || !annot) return;
    _commentState.docId = doc.id;
    _commentState.pageNum = pageNum;
    _commentState.annotId = annot.id;

    const isTextBox = annot.type === "textbox" || annot.type === "callout";
    const curVal = isTextBox ? (annot.text || "") : (annot.comment || "");
    pop.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;">
        <strong style="font-size:12.4px;">${isTextBox ? "✏️ Edit Text Box" : `📌 Comment · Page ${pageNum}`}</strong>
        <button type="button" class="pdfx-org-mini" onclick="PdfExtensionStudio.closeCommentPopover()">✕</button>
      </div>
      ${annot.quote ? `<div class="pdfx-note-quote">“${_esc(annot.quote.slice(0, 150))}”</div>` : ""}
      <textarea id="pdfx-comment-ta" placeholder="Write your reading note or comment (Ctrl+Enter to save)..."
        onkeydown="if((event.ctrlKey||event.metaKey)&&event.key==='Enter'){event.preventDefault();PdfExtensionStudio.saveCommentPopover();}">${_esc(curVal)}</textarea>
      <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
        <div style="display:inline-flex;gap:5px;align-items:center;">
          ${_ann().HIGHLIGHT_COLORS.map(c => `
            <button type="button" class="pdfx-color-swatch${(annot.color || "#f59e0b") === c.hex ? " active" : ""}" style="background:${c.hex};width:16px;height:16px;"
              onclick="PdfExtensionStudio.setCommentColor('${c.hex}')"></button>
          `).join("")}
        </div>
        <div style="display:inline-flex;gap:5px;">
          <button type="button" class="pdfx-tbtn is-danger" style="height:26px;" onclick="PdfExtensionStudio.deleteFromCommentPopover()">🗑️ Delete</button>
          <button type="button" class="pdfx-tbtn is-primary" style="height:26px;" onclick="PdfExtensionStudio.saveCommentPopover()">✓ Save</button>
        </div>
      </div>
    `;
    pop.classList.add("open");
    const pw = pop.offsetWidth || 300, ph = pop.offsetHeight || 200;
    pop.style.left = `${Math.max(12, Math.min(window.innerWidth - pw - 12, clientX + 10))}px`;
    pop.style.top = `${Math.max(12, Math.min(window.innerHeight - ph - 12, clientY + 10))}px`;
    setTimeout(() => document.getElementById("pdfx-comment-ta")?.focus(), 20);
  }

  function closeCommentPopover() {
    document.getElementById("pdfx-comment-pop")?.classList.remove("open");
  }

  function _findCommentTarget() {
    const doc = _core().getDocById(_commentState.docId) || _core().getActiveDoc();
    if (!doc) return {};
    const an = (doc.annotations[_commentState.pageNum] || []).find(a => a.id === _commentState.annotId);
    return { doc, an };
  }

  function saveCommentPopover() {
    const { doc, an } = _findCommentTarget();
    const ta = document.getElementById("pdfx-comment-ta");
    if (doc && an && ta) {
      _ann().pushUndoSnapshot(doc);
      if (an.type === "textbox" || an.type === "callout") an.text = ta.value.trim() || "Note";
      else an.comment = ta.value.trim();
      closeCommentPopover();
      onAnnotationsUpdated(_commentState.pageNum);
      _toast("✓ Comment saved", "success");
    } else {
      closeCommentPopover();
    }
  }

  function setCommentColor(hex) {
    const { doc, an } = _findCommentTarget();
    if (doc && an) {
      _ann().pushUndoSnapshot(doc);
      an.color = hex;
      document.querySelectorAll("#pdfx-comment-pop .pdfx-color-swatch").forEach(b => {
        b.classList.toggle("active", b.getAttribute("onclick")?.includes(`'${hex}'`));
      });
      onAnnotationsUpdated(_commentState.pageNum);
    }
  }

  function deleteFromCommentPopover() {
    const { doc, an } = _findCommentTarget();
    closeCommentPopover();
    if (doc && an) {
      _ann().deleteAnnotation(doc, _commentState.pageNum, an.id);
      _toast("🗑️ Comment deleted", "info");
    }
  }

  // ---------- Cinema Slide Show / Fullscreen Presentation Mode (F5) ----------
  function openSlideShow(startPage = null) {
    const doc = _core().getActiveDoc();
    if (!doc) { _toast("Open a PDF first to start Slide Show.", "warn"); return; }
    _ssState.open = true;
    _ssState.page = Math.max(1, Math.min(doc.pageCount, startPage || doc.page || 1));
    _ssState.dark = doc.theme === "dark" || doc.theme === "midnight";
    _ssState.gridOpen = false;
    _stopSlideShowAutoPlay();
    return _renderSlideShowOverlay();
  }

  function closeSlideShow() {
    _ssState.open = false;
    _ssState.laser = false;
    _ssState.pen = false;
    _stopSlideShowAutoPlay();
    document.getElementById("pdfx-slideshow-overlay")?.classList.remove("open");
    const dot = document.getElementById("pdfx-ss-laser-dot");
    if (dot) dot.style.display = "none";
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  }

  function _stopSlideShowAutoPlay() {
    if (_ssState.autoPlayTimer) { clearInterval(_ssState.autoPlayTimer); _ssState.autoPlayTimer = null; }
  }

  function slideShowStep(delta) {
    const doc = _core().getActiveDoc();
    if (!doc) return;
    return slideShowGoTo(_ssState.page + delta);
  }

  function slideShowGoTo(p) {
    const doc = _core().getActiveDoc();
    if (!doc) return;
    const next = Math.max(1, Math.min(doc.pageCount, Number(p) || 1));
    _ssState.page = next;
    _ssState.gridOpen = false;
    doc.page = next;
    return _renderSlideShowOverlay();
  }

  function toggleSlideShowLaser() {
    _ssState.laser = !_ssState.laser;
    if (_ssState.laser) _ssState.pen = false;
    const dot = document.getElementById("pdfx-ss-laser-dot");
    if (dot && !_ssState.laser) dot.style.display = "none";
    document.getElementById("pdfx-ss-stage")?.classList.toggle("is-laser", _ssState.laser);
    document.getElementById("pdfx-ss-draw")?.classList.toggle("is-active", _ssState.pen);
    document.getElementById("pdfx-ss-laser-btn")?.classList.toggle("active", _ssState.laser);
    document.getElementById("pdfx-ss-pen-btn")?.classList.toggle("active", _ssState.pen);
    const clr = document.getElementById("pdfx-ss-pen-clr");
    if (clr) clr.style.display = _ssState.pen ? "" : "none";
  }

  function toggleSlideShowPen() {
    _ssState.pen = !_ssState.pen;
    if (_ssState.pen) _ssState.laser = false;
    const dot = document.getElementById("pdfx-ss-laser-dot");
    if (dot) dot.style.display = "none";
    document.getElementById("pdfx-ss-stage")?.classList.toggle("is-laser", _ssState.laser);
    document.getElementById("pdfx-ss-draw")?.classList.toggle("is-active", _ssState.pen);
    document.getElementById("pdfx-ss-laser-btn")?.classList.toggle("active", _ssState.laser);
    document.getElementById("pdfx-ss-pen-btn")?.classList.toggle("active", _ssState.pen);
    const clr = document.getElementById("pdfx-ss-pen-clr");
    if (clr) clr.style.display = _ssState.pen ? "" : "none";
  }

  function toggleSlideShowGrid() {
    _ssState.gridOpen = !_ssState.gridOpen;
    return _renderSlideShowOverlay();
  }

  function toggleSlideShowAutoPlay() {
    if (_ssState.autoPlayTimer) {
      _stopSlideShowAutoPlay();
    } else {
      _ssState.autoPlayTimer = setInterval(() => {
        const doc = _core().getActiveDoc();
        if (!doc || !_ssState.open) { _stopSlideShowAutoPlay(); return; }
        slideShowGoTo(_ssState.page >= doc.pageCount ? 1 : _ssState.page + 1);
      }, 5000);
    }
    const btn = document.getElementById("pdfx-ss-auto-btn");
    if (btn) {
      btn.classList.toggle("active", Boolean(_ssState.autoPlayTimer));
      btn.textContent = _ssState.autoPlayTimer ? "⏸ Stop 5s" : "⏱️ Auto 5s";
    }
  }

  async function _renderSlideShowOverlay() {
    const ov = document.getElementById("pdfx-slideshow-overlay");
    const doc = _core().getActiveDoc();
    if (!ov || !doc || !_ssState.open) return;

    ov.classList.add("open");
    ov.innerHTML = `
      <div class="pdfx-slideshow-stage${_ssState.laser ? " is-laser" : ""}" id="pdfx-ss-stage">
        <div class="pdfx-ss-nav-zone left" onclick="PdfExtensionStudio.slideShowStep(-1)" title="Previous Slide (←)">‹</div>
        <div id="pdfx-ss-frame" class="pdfx-slideshow-frame${_ssState.dark ? " is-dark" : ""}">
          <canvas id="pdfx-ss-canvas" class="pdfx-ss-canvas"></canvas>
          <canvas id="pdfx-ss-draw" class="pdfx-ss-draw-canvas${_ssState.pen ? " is-active" : ""}"></canvas>
        </div>
        <div class="pdfx-ss-nav-zone right" onclick="PdfExtensionStudio.slideShowStep(1)" title="Next Slide (→ / Space)">›</div>
      </div>

      <div id="pdfx-ss-grid-ov" class="pdfx-ss-grid-ov${_ssState.gridOpen ? " open" : ""}">
        <div style="text-align:center;color:#f8fafc;font-weight:800;font-size:15px;margin-bottom:14px;">All Slides — Click any page to jump (Press G to close)</div>
        <div id="pdfx-ss-grid" class="pdfx-ss-grid"></div>
      </div>

      <div class="pdfx-ss-hud">
        <button type="button" class="pdfx-ss-btn" onclick="PdfExtensionStudio.slideShowStep(-1)" ${_ssState.page <= 1 ? "disabled" : ""}>◀</button>
        <span style="font-size:12.4px;font-weight:800;padding:0 6px;font-family:var(--font-mono,Consolas,monospace);">Slide ${_ssState.page} / ${doc.pageCount}</span>
        <button type="button" class="pdfx-ss-btn" onclick="PdfExtensionStudio.slideShowStep(1)" ${_ssState.page >= doc.pageCount ? "disabled" : ""}>▶</button>
        <button type="button" id="pdfx-ss-laser-btn" class="pdfx-ss-btn${_ssState.laser ? " active" : ""}" onclick="PdfExtensionStudio.toggleSlideShowLaser()" title="Laser Pointer (L)">🔴 Laser</button>
        <button type="button" id="pdfx-ss-pen-btn" class="pdfx-ss-btn${_ssState.pen ? " active" : ""}" onclick="PdfExtensionStudio.toggleSlideShowPen()" title="Draw live on slide">✏️ Pen</button>
        <button type="button" id="pdfx-ss-pen-clr" class="pdfx-ss-btn" style="${_ssState.pen ? "" : "display:none;"}" onclick="const c=document.getElementById('pdfx-ss-draw');if(c)c.getContext('2d').clearRect(0,0,c.width,c.height)">🧹</button>
        <button type="button" id="pdfx-ss-dark-btn" class="pdfx-ss-btn${_ssState.dark ? " active" : ""}" onclick="PdfExtensionStudio.toggleSlideShowDark()">${_ssState.dark ? "☀️ Light" : "🌙 Dark"}</button>
        <button type="button" class="pdfx-ss-btn${_ssState.gridOpen ? " active" : ""}" onclick="PdfExtensionStudio.toggleSlideShowGrid()" title="Overview Grid (G)">⊞ Grid</button>
        <button type="button" id="pdfx-ss-auto-btn" class="pdfx-ss-btn${_ssState.autoPlayTimer ? " active" : ""}" onclick="PdfExtensionStudio.toggleSlideShowAutoPlay()">${_ssState.autoPlayTimer ? "⏸ Stop 5s" : "⏱️ Auto 5s"}</button>
        <button type="button" class="pdfx-ss-btn" onclick="const el=document.getElementById('pdfx-slideshow-overlay'); if(!document.fullscreenElement)el?.requestFullscreen?.().catch(()=>{}); else document.exitFullscreen?.().catch(()=>{});" title="True Monitor Fullscreen">🖥️</button>
        <button type="button" class="pdfx-ss-btn" style="background:#991b1b;border-color:#dc2626;" onclick="PdfExtensionStudio.closeSlideShow()">✕ Exit (Esc)</button>
      </div>
    `;

    // Mouse wheel & Laser Pointer tracking
    const stage = document.getElementById("pdfx-ss-stage");
    const laserDot = document.getElementById("pdfx-ss-laser-dot");
    let wheelCool = 0;
    if (stage) {
      stage.onwheel = (ev) => {
        ev.preventDefault();
        const now = Date.now();
        if (now - wheelCool < 260) return;
        wheelCool = now;
        slideShowStep(ev.deltaY > 0 ? 1 : -1);
      };
      stage.onpointermove = (ev) => {
        if (_ssState.laser && laserDot) {
          laserDot.style.display = "block";
          laserDot.style.left = `${ev.clientX}px`;
          laserDot.style.top = `${ev.clientY}px`;
        }
      };
      stage.onpointerleave = () => { if (laserDot) laserDot.style.display = "none"; };
    }

    // Render crisp HiDPI active slide filling screen height/width
    const cv = document.getElementById("pdfx-ss-canvas");
    const drawCv = document.getElementById("pdfx-ss-draw");
    if (cv) {
      const pdfPage = await doc.pdfDoc.getPage(_ssState.page);
      const vp1 = pdfPage.getViewport({ scale: 1, rotation: ((pdfPage.rotate || 0) + (doc.rotation || 0)) % 360 });
      const availW = Math.max(320, window.innerWidth - 64);
      const availH = Math.max(260, window.innerHeight - 96);
      const fitScale = Math.min(availW / vp1.width, availH / vp1.height);
      const dpr = Math.min(2.5, window.devicePixelRatio || 1.5);
      const vp = pdfPage.getViewport({ scale: fitScale, rotation: ((pdfPage.rotate || 0) + (doc.rotation || 0)) % 360 });
      const cssW = Math.round(vp.width), cssH = Math.round(vp.height);
      cv.style.width = `${cssW}px`; cv.style.height = `${cssH}px`;
      cv.width = Math.round(cssW * dpr); cv.height = Math.round(cssH * dpr);
      const ctx = cv.getContext("2d", { alpha: false });
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, cssW, cssH);
      await pdfPage.render({ canvasContext: ctx, viewport: vp }).promise;

      if (drawCv) {
        drawCv.width = cssW; drawCv.height = cssH;
        const dctx = drawCv.getContext("2d");
        dctx.strokeStyle = "#ef4444"; dctx.lineWidth = 3; dctx.lineCap = "round"; dctx.lineJoin = "round";
        let drawing = false;
        drawCv.onpointerdown = (e) => { if (!_ssState.pen) return; drawing = true; const r = drawCv.getBoundingClientRect(); dctx.beginPath(); dctx.moveTo(e.clientX - r.left, e.clientY - r.top); };
        drawCv.onpointermove = (e) => { if (!drawing) return; const r = drawCv.getBoundingClientRect(); dctx.lineTo(e.clientX - r.left, e.clientY - r.top); dctx.stroke(); };
        drawCv.onpointerup = () => { drawing = false; };
      }
    }

    // Populate Slide Grid thumbnails if open
    if (_ssState.gridOpen) {
      const grid = document.getElementById("pdfx-ss-grid");
      if (grid) {
        grid.innerHTML = "";
        for (let p = 1; p <= doc.pageCount; p++) {
          const item = document.createElement("div");
          item.className = `pdfx-ss-thumb${p === _ssState.page ? " active" : ""}`;
          item.onclick = () => slideShowGoTo(p);
          const lbl = document.createElement("div");
          lbl.style.fontSize = "12px"; lbl.style.fontWeight = "700";
          lbl.textContent = `Slide ${p}`;
          item.appendChild(lbl);
          grid.appendChild(item);
          _core().renderThumbnailCanvas(doc.pdfDoc, p, 165).then(tcv => item.insertBefore(tcv, lbl)).catch(() => {});
        }
      }
    }
  }

  // ---------- Sidebar, Viewport & Toolbox Renderers ----------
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
        _core().renderThumbnailCanvas(doc.pdfDoc, p, 160).then(cv => item.insertBefore(cv, lbl)).catch(() => {});
      }
    } else if (tab === "outline") {
      if (!doc.outline || !doc.outline.length) {
        el.innerHTML = `<div style="font-size:12px;color:var(--text-muted);padding:10px;text-align:center;">No embedded outline in this PDF.</div>`;
        return;
      }
      el.innerHTML = doc.outline.map(o => `
        <button type="button" class="pdfx-outline-btn" style="padding-left:${8 + Math.min(4, o.depth) * 14}px;" onclick="PdfExtensionStudio.goToPage(${o.page})">
          <span style="font-weight:${o.depth === 0 ? "700" : "500"};">${_esc(o.title)}</span>
          <span style="float:right;font-size:10.5px;color:var(--text-muted);">p.${o.page}</span>
        </button>
      `).join("");
    } else if (tab === "notes") {
      el.innerHTML = `
        <div style="display:flex;gap:4px;margin-bottom:6px;flex-wrap:wrap;">
          <button type="button" class="pdfx-tbtn is-primary" style="flex:1 1 100%;font-size:11.2px;" onclick="PdfExtensionStudio.quickAddPageComment()">+ Add Comment on Page ${doc.page}</button>
          <button type="button" class="pdfx-tbtn" style="flex:1;font-size:10.6px;" onclick="PdfAnnotator.exportReadingNotes(PdfReaderCore.getActiveDoc(),'md')">📝 .md</button>
          <button type="button" class="pdfx-tbtn" style="flex:1;font-size:10.6px;" onclick="PdfAnnotator.exportReadingNotes(PdfReaderCore.getActiveDoc(),'csv')">📊 .csv</button>
          <button type="button" class="pdfx-tbtn" style="flex:1;font-size:10.6px;" onclick="PdfAnnotator.exportReadingNotes(PdfReaderCore.getActiveDoc(),'json')">{} .json</button>
        </div>
        <input type="text" id="pdfx-notes-filter" placeholder="Filter highlights & comments..." style="width:100%;box-sizing:border-box;padding:5px 8px;border:1px solid var(--border-color);border-radius:7px;font-size:11.5px;margin-bottom:8px;"
          oninput="PdfExtensionStudio.filterNotesList(this.value)" />
        <div id="pdfx-notes-items"></div>
      `;
      filterNotesList("");
    } else if (tab === "attachments") {
      if (!doc.attachments || !doc.attachments.length) {
        el.innerHTML = `<div style="font-size:12px;color:var(--text-muted);padding:10px;text-align:center;">No embedded file attachments.</div>`;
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
    const all = _ann().listAllAnnotations(doc).filter(a => !ql || `${a.type} ${a.quote || ""} ${a.comment || ""} ${a.text || ""} page ${a.page}`.toLowerCase().includes(ql));
    if (!all.length) {
      box.innerHTML = `<div style="font-size:11.6px;color:var(--text-muted);text-align:center;padding:12px;">No comments yet.<br/>Right-click any page or click <strong>+ Add Comment</strong> above.</div>`;
      return;
    }
    box.innerHTML = all.map(a => `
      <div class="pdfx-note-card" style="border-left-color:${_esc(a.color || "#b45309")};" onclick="PdfExtensionStudio.goToPage(${a.page})">
        <div class="pdfx-note-hd">
          <span>Page ${a.page} · ${_esc(a.type)}</span>
          <span style="display:inline-flex;gap:3px;">
            <button type="button" class="pdfx-org-mini" onclick="event.stopPropagation(); PdfExtensionStudio.editAnnotFromSidebar(${a.page}, '${a.id}', event)" title="Edit comment">✏️</button>
            <button type="button" class="pdfx-org-mini" onclick="event.stopPropagation(); PdfAnnotator.deleteAnnotation(PdfReaderCore.getActiveDoc(), ${a.page}, '${a.id}')" title="Delete">🗑️</button>
          </span>
        </div>
        ${a.quote ? `<div class="pdfx-note-quote">“${_esc(a.quote.slice(0, 140))}${a.quote.length > 140 ? "…" : ""}”</div>` : ""}
        ${(a.comment || a.text) ? `<div>${_esc(a.comment || a.text)}</div>` : ""}
      </div>
    `).join("");
  }

  async function _renderViewportPages(doc) {
    const primary = document.getElementById("pdfx-primary-stage");
    if (!primary || !doc) return;
    const cw = primary.clientWidth || 860, ch = primary.clientHeight || 700;
    primary.innerHTML = "";

    if (doc.viewMode === "single") {
      const frame = document.createElement("div"); frame.className = "pdfx-page-wrap";
      primary.appendChild(frame);
      await _core().renderPageIntoFrame(doc, doc.page, frame, { containerWidth: cw, containerHeight: ch });
    } else if (doc.viewMode === "spread") {
      const pairs = []; let p = 1;
      if (doc.coverOffset) { pairs.push([1]); p = 2; }
      while (p <= doc.pageCount) { if (p + 1 <= doc.pageCount) { pairs.push([p, p + 1]); p += 2; } else { pairs.push([p]); p += 1; } }
      for (const grp of pairs) {
        const row = document.createElement("div"); row.className = "pdfx-spread-row";
        primary.appendChild(row);
        for (const pn of grp) {
          const frame = document.createElement("div"); frame.className = "pdfx-page-wrap";
          row.appendChild(frame);
          await _core().renderPageIntoFrame(doc, pn, frame, { containerWidth: cw, containerHeight: ch });
        }
      }
    } else {
      for (let pn = 1; pn <= doc.pageCount; pn++) {
        const frame = document.createElement("div"); frame.className = "pdfx-page-wrap";
        primary.appendChild(frame);
        await _core().renderPageIntoFrame(doc, pn, frame, { containerWidth: cw, containerHeight: ch });
      }
    }

    if (doc.splitMode) {
      const sec = document.getElementById("pdfx-secondary-stage");
      if (sec) {
        sec.innerHTML = "";
        const targetDoc = _core().getDocById(doc.splitDocId) || doc;
        const sp = Math.max(1, Math.min(targetDoc.pageCount, doc.splitPage || 1));
        const frame = document.createElement("div"); frame.className = "pdfx-page-wrap";
        sec.appendChild(frame);
        await _core().renderPageIntoFrame(targetDoc, sp, frame, { containerWidth: sec.clientWidth || 440, containerHeight: sec.clientHeight || 680, readOnlyPane: true });
      }
    }
  }

  // ---------- TAB 2: VISUAL PAGE STUDIO & TOOLBOX ----------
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
      st.innerHTML = `<div class="pdfx-empty-hero" onclick="document.getElementById('pdfx-open-file-in').click()"><div class="pdfx-empty-ico">🧩</div><div class="pdfx-empty-title">Open a PDF to use Page Studio &amp; Toolbox</div><div class="pdfx-empty-btns" onclick="event.stopPropagation()"><button type="button" class="btn btn-primary" onclick="document.getElementById('pdfx-open-file-in').click()">📂 Open PDF</button><button type="button" class="btn btn-outline" onclick="PdfExtensionStudio.loadSamplePaper()">🧪 Sample Paper</button></div></div>`;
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
      <input type="file" id="pdfx-insert-pdf-in" accept=".pdf,application/pdf" style="display:none;" onchange="PdfExtensionStudio.handleInsertPdf(event)" />
      <div class="pdfx-tool-hd">
        <div><div class="pdfx-tool-title">🧩 Visual Drag-and-Drop Page Organizer</div><div class="pdfx-tool-sub">Drag thumbnails to reorder, Shift+Click multi-select, rotate, duplicate, delete, or insert pages.</div></div>
        <div class="pdfx-rgroup">
          <button type="button" class="pdfx-tbtn is-teal" onclick="PdfExtensionStudio.applyOrganizer(true)">✓ Apply to Open PDF</button>
          <button type="button" class="pdfx-tbtn is-primary" onclick="PdfExtensionStudio.applyOrganizer(false)">⬇️ Download PDF</button>
        </div>
      </div>
      <div class="pdfx-org-bar">
        <div class="pdfx-rgroup">
          <span style="font-size:11.5px;font-weight:700;color:var(--text-muted);">${T.orgSelected.size}/${T.orgItems.length} selected:</span>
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
      card.onclick = (ev) => { if (ev.target.closest("button")) return; _tb().toggleCardSelect(idx, ev.shiftKey); _renderToolboxStage(document.getElementById("pdfx-stage-mount")); };
      card.ondragstart = () => { dragIdx = idx; };
      card.ondragover = (ev) => { ev.preventDefault(); card.classList.add("drag-over"); };
      card.ondragleave = () => card.classList.remove("drag-over");
      card.ondrop = (ev) => { ev.preventDefault(); card.classList.remove("drag-over"); if (dragIdx >= 0 && dragIdx !== idx) { _tb().reorderOrganizerItem(dragIdx, idx); _renderToolboxStage(document.getElementById("pdfx-stage-mount")); } };
      const thumbBox = document.createElement("div"); thumbBox.className = "pdfx-org-thumb-box";
      if (item.sourceKind === "main" && doc.pdfDoc) _core().renderThumbnailCanvas(doc.pdfDoc, item.pageIdx + 1, 136).then(cv => { if (item.rotDelta) cv.style.transform = `rotate(${item.rotDelta}deg)`; thumbBox.appendChild(cv); }).catch(() => {});
      else if (item.sourceKind === "extra" && item.extraPdfJs) _core().renderThumbnailCanvas(item.extraPdfJs, item.pageIdx + 1, 136).then(cv => { if (item.rotDelta) cv.style.transform = `rotate(${item.rotDelta}deg)`; thumbBox.appendChild(cv); }).catch(() => {});
      else thumbBox.innerHTML = `<div style="font-size:12px;font-weight:700;color:#78716c;text-align:center;">📄<br/>${_esc(item.label)}</div>`;
      const meta = document.createElement("div"); meta.className = "pdfx-org-meta";
      meta.innerHTML = `<span>#${idx + 1} · ${_esc(item.label)}${item.rotDelta ? ` (${item.rotDelta}°)` : ""}</span><span class="pdfx-org-quick"><button type="button" class="pdfx-org-mini" onclick="PdfExtensionStudio.orgSingleRotate(${idx})">↻</button><button type="button" class="pdfx-org-mini" onclick="PdfExtensionStudio.orgSingleDelete(${idx})">×</button></span>`;
      card.appendChild(thumbBox); card.appendChild(meta); grid.appendChild(card);
    });
  }

  function _renderToolMerge(st) {
    const T = _tb().STATE;
    const totalSel = T.mergeFiles.reduce((acc, f) => acc + f.selectedPages.size, 0);
    st.innerHTML = `
      <input type="file" id="pdfx-merge-file-in" accept=".pdf,application/pdf" multiple style="display:none;" onchange="PdfExtensionStudio.handleMergeAddFiles(event)" />
      <div class="pdfx-tool-hd">
        <div><div class="pdfx-tool-title">🔗 Merge PDFs &amp; Cherry-Pick Pages</div><div class="pdfx-tool-sub">Drop multiple PDFs, drag to reorder, or expand to select individual pages.</div></div>
        <div class="pdfx-rgroup">
          <button type="button" class="pdfx-tbtn" onclick="document.getElementById('pdfx-merge-file-in').click()">+ Add PDFs</button>
          <button type="button" class="pdfx-tbtn" onclick="PdfExtensionStudio.mergeAddOpenDocs()">+ Add Open Tabs</button>
          <button type="button" class="pdfx-tbtn is-teal" onclick="PdfExtensionStudio.runMerge(true)" ${totalSel ? "" : "disabled"}>📖 Merge &amp; Open (${totalSel}p)</button>
          <button type="button" class="pdfx-tbtn is-primary" onclick="PdfExtensionStudio.runMerge(false)" ${totalSel ? "" : "disabled"}>⬇️ Download</button>
        </div>
      </div>
      <div>${!T.mergeFiles.length ? `<div class="pdfx-empty-hero" style="padding:24px;" onclick="document.getElementById('pdfx-merge-file-in').click()"><div style="font-size:28px;">🔗</div><div style="font-weight:700;margin:6px 0;">Drop 2+ PDF files or click "+ Add Open Tabs"</div></div>` : T.mergeFiles.map((f, idx) => `
        <div class="pdfx-merge-item" draggable="true" ondragstart="window._pdfxMergeDrag=${idx}" ondragover="event.preventDefault();this.classList.add('drag-over')" ondragleave="this.classList.remove('drag-over')" ondrop="event.preventDefault();this.classList.remove('drag-over');PdfExtensionStudio.mergeReorder(window._pdfxMergeDrag,${idx})">
          <div style="flex:1;min-width:0;">
            <div style="font-weight:700;font-size:13px;">☰ ${idx + 1}. ${_esc(f.name)} <span style="color:var(--text-muted);font-weight:600;">(${f.selectedPages.size}/${f.pageCount}p)</span></div>
            ${f.expanded ? `<div style="display:flex;flex-wrap:wrap;gap:5px;margin-top:8px;">${Array.from({ length: f.pageCount }, (_, i) => i + 1).map(p => `<label style="display:inline-flex;align-items:center;gap:3px;padding:2px 7px;border-radius:6px;border:1px solid var(--border-color);background:${f.selectedPages.has(p) ? "#fff7ed" : "#f8fafc"};font-size:11.2px;cursor:pointer;"><input type="checkbox" ${f.selectedPages.has(p) ? "checked" : ""} onchange="PdfExtensionStudio.mergeTogglePage(${idx},${p},this.checked)" /> p.${p}</label>`).join("")}</div>` : ""}
          </div>
          <div class="pdfx-rgroup">
            <button type="button" class="pdfx-tbtn" onclick="PdfExtensionStudio.mergeToggleExpand(${idx})">${f.expanded ? "▴ Collapse" : "▾ Expand Pages"}</button>
            <button type="button" class="pdfx-tbtn is-danger" onclick="PdfExtensionStudio.mergeRemove(${idx})">✕</button>
          </div>
        </div>`).join("")}</div>
    `;
  }

  function _renderToolSplit(st, doc) {
    st.innerHTML = `
      <div class="pdfx-tool-hd"><div><div class="pdfx-tool-title">✂️ Split &amp; Extract Pages</div><div class="pdfx-tool-sub">Active PDF: <strong>${_esc(doc.name)}</strong> (${doc.pageCount} pages).</div></div></div>
      <div class="pdfx-form-grid">
        <div class="pdfx-phase2-tile"><h4>1. Extract Custom Range (.pdf)</h4><p style="margin-bottom:8px;">Example: <code>1-3, 5, 8-12</code></p><div style="display:flex;gap:6px;"><input type="text" id="pdfx-split-range-in" value="1-${Math.min(2, doc.pageCount)}" style="flex:1;padding:6px 9px;border:1px solid var(--border-color);border-radius:7px;" /><button type="button" class="pdfx-tbtn is-primary" onclick="PdfPageToolbox.executeSplit('range',document.getElementById('pdfx-split-range-in').value)">✂️ Extract</button></div></div>
        <div class="pdfx-phase2-tile"><h4>2. Split Every N Pages (.zip)</h4><p style="margin-bottom:8px;">Equal chunks packaged into a .zip.</p><div style="display:flex;gap:6px;"><input type="number" id="pdfx-split-n-in" min="1" max="${doc.pageCount}" value="2" style="width:90px;padding:6px 9px;border:1px solid var(--border-color);border-radius:7px;" /><button type="button" class="pdfx-tbtn is-primary" onclick="PdfPageToolbox.executeSplit('every-n',document.getElementById('pdfx-split-n-in').value)">📦 Split ZIP</button></div></div>
        <div class="pdfx-phase2-tile"><h4>3. Split by Top-Level Bookmarks (.zip)</h4><p style="margin-bottom:8px;">Detected ${(doc.outline || []).filter(o => o.depth === 0).length} bookmark section(s).</p><button type="button" class="pdfx-tbtn is-teal" onclick="PdfPageToolbox.executeSplit('bookmarks')">🔖 Split by Outline</button></div>
        <div class="pdfx-phase2-tile"><h4>4. Burst Every Page (.zip)</h4><p style="margin-bottom:8px;">${doc.pageCount} standalone 1-page PDFs.</p><button type="button" class="pdfx-tbtn is-primary" onclick="PdfPageToolbox.executeSplit('every-page')">📦 Burst All ${doc.pageCount} Pages</button></div>
      </div>
    `;
  }

  async function _renderToolCrop(st, doc) {
    const T = _tb().STATE, m = T.cropMargins;
    st.innerHTML = `
      <div class="pdfx-tool-hd">
        <div><div class="pdfx-tool-title">🖼️ Interactive Margin Cropper</div><div class="pdfx-tool-sub">Drag the amber handles on the preview page to trim wide margins.</div></div>
        <div class="pdfx-rgroup">
          <button type="button" class="pdfx-tbtn is-teal" id="pdfx-crop-apply-btn" onclick="PdfExtensionStudio.runCrop(true)">✓ Apply Crop</button>
          <button type="button" class="pdfx-tbtn is-primary" onclick="PdfExtensionStudio.runCrop(false)">⬇️ Download</button>
        </div>
      </div>
      <div class="pdfx-crop-layout">
        <div class="pdfx-crop-stage">
          <div id="pdfx-crop-frame" class="pdfx-crop-frame">
            <canvas id="pdfx-crop-canvas"></canvas>
            <div id="pdfx-crop-box" class="pdfx-crop-box" style="top:${(m.top * 100).toFixed(2)}%;left:${(m.left * 100).toFixed(2)}%;right:${(m.right * 100).toFixed(2)}%;bottom:${(m.bottom * 100).toFixed(2)}%;">
              <div class="pdfx-crop-handle nw" data-h="nw"></div><div class="pdfx-crop-handle ne" data-h="ne"></div>
              <div class="pdfx-crop-handle sw" data-h="sw"></div><div class="pdfx-crop-handle se" data-h="se"></div>
            </div>
          </div>
        </div>
        <div style="display:flex;flex-direction:column;gap:10px;">
          <label class="pdfx-field"><span>Preview Page (1–${doc.pageCount})</span><input type="number" min="1" max="${doc.pageCount}" value="${T.cropPage}" onchange="PdfExtensionStudio.setCropPage(Number(this.value))" /></label>
          <label class="pdfx-field"><span>Apply Scope</span><select onchange="PdfPageToolbox.STATE.cropScope=this.value"><option value="all"${T.cropScope === "all" ? " selected" : ""}>All Pages</option><option value="current"${T.cropScope === "current" ? " selected" : ""}>Current Page</option><option value="odd"${T.cropScope === "odd" ? " selected" : ""}>Odd Pages</option><option value="even"${T.cropScope === "even" ? " selected" : ""}>Even Pages</option></select></label>
          ${["top", "bottom", "left", "right"].map(side => `<label class="pdfx-field"><span>${side.charAt(0).toUpperCase() + side.slice(1)}: <strong id="pdfx-cm-${side}">${Math.round(m[side] * 100)}%</strong></span><input type="range" min="0" max="40" step="1" value="${Math.round(m[side] * 100)}" oninput="PdfExtensionStudio.setCropMargin('${side}',Number(this.value)/100)" /></label>`).join("")}
          <button type="button" class="pdfx-tbtn" onclick="PdfExtensionStudio.resetCropMargins()">↺ Reset Margins</button>
        </div>
      </div>
    `;
    const cv = document.getElementById("pdfx-crop-canvas");
    if (cv && doc.pdfDoc) {
      const page = await doc.pdfDoc.getPage(T.cropPage);
      const vp1 = page.getViewport({ scale: 1 });
      const vp = page.getViewport({ scale: Math.min(1.1, 440 / vp1.width) });
      cv.width = Math.round(vp.width); cv.height = Math.round(vp.height);
      const ctx = cv.getContext("2d", { alpha: false }); ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, cv.width, cv.height);
      await page.render({ canvasContext: ctx, viewport: vp }).promise;
    }
    const box = document.getElementById("pdfx-crop-box"), frame = document.getElementById("pdfx-crop-frame");
    if (box && frame) {
      box.onpointerdown = (ev) => {
        const h = ev.target.dataset.h || "move"; ev.preventDefault();
        const fr = frame.getBoundingClientRect(), sx = ev.clientX, sy = ev.clientY, orig = { ...T.cropMargins };
        const onMv = (e) => {
          const dx = (e.clientX - sx) / fr.width, dy = (e.clientY - sy) / fr.height;
          if (h === "move") { const w = 1 - orig.left - orig.right, ht = 1 - orig.top - orig.bottom; T.cropMargins.left = Math.max(0, Math.min(1 - w, orig.left + dx)); T.cropMargins.right = Math.max(0, 1 - w - T.cropMargins.left); T.cropMargins.top = Math.max(0, Math.min(1 - ht, orig.top + dy)); T.cropMargins.bottom = Math.max(0, 1 - ht - T.cropMargins.top); }
          else { if (h.includes("w")) T.cropMargins.left = Math.max(0, Math.min(0.45, orig.left + dx)); if (h.includes("e")) T.cropMargins.right = Math.max(0, Math.min(0.45, orig.right - dx)); if (h.includes("n")) T.cropMargins.top = Math.max(0, Math.min(0.45, orig.top + dy)); if (h.includes("s")) T.cropMargins.bottom = Math.max(0, Math.min(0.45, orig.bottom - dy)); }
          _syncCropBoxDom();
        };
        const onUp = () => { window.removeEventListener("pointermove", onMv); window.removeEventListener("pointerup", onUp); };
        window.addEventListener("pointermove", onMv); window.addEventListener("pointerup", onUp);
      };
    }
  }

  function _syncCropBoxDom() {
    const m = _tb().STATE.cropMargins, box = document.getElementById("pdfx-crop-box");
    if (box) { box.style.top = `${(m.top * 100).toFixed(2)}%`; box.style.left = `${(m.left * 100).toFixed(2)}%`; box.style.right = `${(m.right * 100).toFixed(2)}%`; box.style.bottom = `${(m.bottom * 100).toFixed(2)}%`; }
    ["top", "bottom", "left", "right"].forEach(s => { const l = document.getElementById(`pdfx-cm-${s}`); if (l) l.textContent = `${Math.round(m[s] * 100)}%`; });
  }

  function _renderToolWatermark(st, doc) {
    st.innerHTML = `
      <div class="pdfx-tool-hd"><div><div class="pdfx-tool-title">💧 Watermark Studio</div><div class="pdfx-tool-sub">Diagonal, centered, tiled text or logo image watermark.</div></div><div class="pdfx-rgroup"><button type="button" class="pdfx-tbtn is-teal" onclick="PdfExtensionStudio.runWatermark(true)">✓ Apply</button><button type="button" class="pdfx-tbtn is-primary" onclick="PdfExtensionStudio.runWatermark(false)">⬇️ Download</button></div></div>
      <div class="pdfx-form-grid">
        <label class="pdfx-field"><span>Type</span><select id="pdfx-wm-kind" onchange="document.getElementById('pdfx-wm-img-row').style.display=this.value==='image'?'flex':'none'"><option value="text">Text</option><option value="image">Image Logo</option></select></label>
        <label class="pdfx-field"><span>Layout</span><select id="pdfx-wm-layout"><option value="diagonal">Diagonal</option><option value="center">Centered</option><option value="tiled">Tiled 3×3</option></select></label>
        <label class="pdfx-field"><span>Text</span><input type="text" id="pdfx-wm-text" value="CONFIDENTIAL — REVIEW COPY" /></label>
        <label class="pdfx-field"><span>Page Range (blank = all 1-${doc.pageCount})</span><input type="text" id="pdfx-wm-range" /></label>
        <label class="pdfx-field"><span>Font Size (pt)</span><input type="number" id="pdfx-wm-size" min="12" max="110" value="44" /></label>
        <label class="pdfx-field"><span>Opacity (0.05–1)</span><input type="number" id="pdfx-wm-op" min="0.05" max="1" step="0.05" value="0.20" /></label>
        <label class="pdfx-field"><span>Angle (°)</span><input type="number" id="pdfx-wm-angle" min="-90" max="90" value="38" /></label>
        <label class="pdfx-field"><span>Color</span><input type="color" id="pdfx-wm-color" value="#9a3412" style="height:34px;width:72px;" /></label>
        <label id="pdfx-wm-img-row" class="pdfx-field" style="display:none;grid-column:1/-1;"><span>Upload PNG/JPG Logo</span><input type="file" accept="image/png,image/jpeg" onchange="PdfExtensionStudio.handleWmImageUpload(event)" /></label>
      </div>
    `;
  }

  function _renderToolHeaders(st) {
    st.innerHTML = `
      <div class="pdfx-tool-hd"><div><div class="pdfx-tool-title">🔢 Headers, Footers &amp; Page Numbers</div><div class="pdfx-tool-sub">Use <code>{n}</code> and <code>{total}</code> tokens.</div></div><div class="pdfx-rgroup"><button type="button" class="pdfx-tbtn is-teal" onclick="PdfExtensionStudio.runHeaders(true)">✓ Apply</button><button type="button" class="pdfx-tbtn is-primary" onclick="PdfExtensionStudio.runHeaders(false)">⬇️ Download</button></div></div>
      <div class="pdfx-form-grid">
        <label class="pdfx-field"><span>Header Left</span><input type="text" id="pdfx-hf-hl" /></label>
        <label class="pdfx-field"><span>Header Center</span><input type="text" id="pdfx-hf-hc" /></label>
        <label class="pdfx-field"><span>Header Right</span><input type="text" id="pdfx-hf-hr" /></label>
        <label class="pdfx-field"><span>Footer Left</span><input type="text" id="pdfx-hf-fl" /></label>
        <label class="pdfx-field"><span>Footer Center</span><input type="text" id="pdfx-hf-fc" value="Page {n} of {total}" /></label>
        <label class="pdfx-field"><span>Footer Right</span><input type="text" id="pdfx-hf-fr" /></label>
        <label class="pdfx-field"><span>Start Number</span><input type="number" id="pdfx-hf-start" min="1" value="1" /></label>
        <label class="pdfx-field"><span>Font Size &amp; Margin (pt)</span><div style="display:flex;gap:6px;"><input type="number" id="pdfx-hf-size" value="9.5" step="0.5" /><input type="number" id="pdfx-hf-margin" value="24" /></div></label>
        <label style="display:flex;align-items:center;gap:6px;font-size:12.4px;font-weight:600;grid-column:1/-1;"><input type="checkbox" id="pdfx-hf-skipcover" /> Exclude Page 1 (Cover Page)</label>
      </div>
    `;
  }

  function _renderToolCompress(st, doc) {
    const stats = _tb().STATE.lastCompressStats;
    st.innerHTML = `
      <div class="pdfx-tool-hd"><div><div class="pdfx-tool-title">🗜️ PDF Compressor &amp; Optimizer</div><div class="pdfx-tool-sub">Smart optimizer picks the smallest valid output automatically.</div></div></div>
      <div class="pdfx-form-grid">
        <label class="pdfx-field"><span>Preset</span><select id="pdfx-comp-preset" onchange="const q={print:88,balanced:72,max:52}[this.value]||72;document.getElementById('pdfx-comp-q').value=q;document.getElementById('pdfx-comp-q-lbl').textContent=q+'%';"><option value="print">High Quality (Print, 210 DPI)</option><option value="balanced" selected>Balanced (Screen, 144 DPI)</option><option value="max">Maximum Compression (Web, 98 DPI)</option></select></label>
        <label class="pdfx-field"><span>JPEG Quality: <strong id="pdfx-comp-q-lbl">72%</strong></span><input type="range" id="pdfx-comp-q" min="30" max="95" value="72" oninput="document.getElementById('pdfx-comp-q-lbl').textContent=this.value+'%'" /></label>
      </div>
      <div style="margin-top:12px;display:flex;gap:8px;flex-wrap:wrap;">
        <button type="button" class="pdfx-tbtn is-primary" onclick="PdfExtensionStudio.runCompress()">🗜️ Run Compression</button>
        ${stats ? `<button type="button" class="pdfx-tbtn is-teal" onclick="PdfReaderCore.downloadBlob(new Blob([PdfPageToolbox.STATE.lastCompressStats.bytes],{type:'application/pdf'}),PdfPageToolbox.STATE.lastCompressStats.filename)">⬇️ Download (${_core().formatBytes(stats.newSz)})</button>` : ""}
      </div>
      <div class="pdfx-kpi-strip">
        <div class="pdfx-kpi-box"><span>Original Size</span><strong>${_core().formatBytes(doc.size)}</strong></div>
        <div class="pdfx-kpi-box"><span>Compressed Size</span><strong>${stats ? _core().formatBytes(stats.newSz) : "—"}</strong></div>
        <div class="pdfx-kpi-box"><span>Saved</span><strong style="color:#0f766e;">${stats ? `${stats.savedPct}%` : "—"}</strong></div>
      </div>
    `;
  }

  async function _renderToolMetadata(st, doc) {
    const md = await _tb().readMetadata(doc);
    st.innerHTML = `
      <div class="pdfx-tool-hd">
        <div><div class="pdfx-tool-title">🛡️ Metadata Editor &amp; Double-Blind Anonymizer</div><div class="pdfx-tool-sub">Edit properties or strip identifying author metadata in one click.</div></div>
        <div class="pdfx-rgroup">
          <button type="button" class="pdfx-tbtn is-danger" onclick="PdfExtensionStudio.runAnonymize(true)">🛡️ Anonymize for Blind Review</button>
          <button type="button" class="pdfx-tbtn is-teal" onclick="PdfExtensionStudio.runSaveMeta(true)">✓ Save Metadata</button>
          <button type="button" class="pdfx-tbtn is-primary" onclick="PdfExtensionStudio.runSaveMeta(false)">⬇️ Download</button>
        </div>
      </div>
      <div class="pdfx-form-grid">
        <label class="pdfx-field"><span>Title</span><input type="text" id="pdfx-md-title" value="${_esc(md.title)}" /></label>
        <label class="pdfx-field"><span>Author(s)</span><input type="text" id="pdfx-md-author" value="${_esc(md.author)}" /></label>
        <label class="pdfx-field"><span>Subject</span><input type="text" id="pdfx-md-subject" value="${_esc(md.subject)}" /></label>
        <label class="pdfx-field"><span>Keywords</span><input type="text" id="pdfx-md-keywords" value="${_esc(md.keywords)}" /></label>
        <label class="pdfx-field"><span>Creator</span><input type="text" id="pdfx-md-creator" value="${_esc(md.creator)}" /></label>
        <label class="pdfx-field"><span>Producer</span><input type="text" id="pdfx-md-producer" value="${_esc(md.producer)}" /></label>
      </div>
    `;
  }

  // ---------- Digital Signature Studio Modal ----------
  function openSignatureModal() {
    const ov = document.getElementById("pdfx-sig-modal"), box = document.getElementById("pdfx-sig-modal-box");
    if (!ov || !box) return;
    ov.classList.add("open");
    const saved = _ann().loadSignatures();
    box.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;"><h3 style="margin:0;font-family:var(--font-serif,Georgia,serif);font-size:16.5px;">✍️ Digital Signature Studio</h3><button type="button" class="pdfx-tbtn" onclick="PdfExtensionStudio.closeSignatureModal()">✕ Close</button></div>
      <div style="display:flex;gap:6px;margin-bottom:10px;">
        <button type="button" class="pdfx-tbtn${_sigTab === "draw" ? " active" : ""}" onclick="PdfExtensionStudio.setSigTab('draw')">✒️ Draw</button>
        <button type="button" class="pdfx-tbtn${_sigTab === "type" ? " active" : ""}" onclick="PdfExtensionStudio.setSigTab('type')">🔤 Type Script</button>
        <button type="button" class="pdfx-tbtn${_sigTab === "upload" ? " active" : ""}" onclick="PdfExtensionStudio.setSigTab('upload')">🖼️ Upload PNG</button>
      </div>
      ${_sigTab === "draw" ? `<canvas id="pdfx-sig-pad" class="pdfx-sig-canvas" width="500" height="170"></canvas><div style="display:flex;justify-content:space-between;margin-top:8px;"><button type="button" class="pdfx-tbtn" onclick="PdfExtensionStudio.clearSigPad()">🧹 Clear</button><button type="button" class="pdfx-tbtn is-primary" onclick="PdfExtensionStudio.saveDrawnSignature()">💾 Save &amp; Use</button></div>`
      : _sigTab === "type" ? `<div style="display:flex;flex-direction:column;gap:8px;"><input type="text" id="pdfx-sig-type-in" value="Vu Tien Lam" style="padding:8px 10px;border:1px solid var(--border-color);border-radius:8px;font-size:14px;" oninput="PdfExtensionStudio.renderTypedSigPreview()" /><select id="pdfx-sig-font-sel" class="pdfx-select" onchange="PdfExtensionStudio.renderTypedSigPreview()"><option value="'Brush Script MT','Segoe Script',cursive">Brush Script</option><option value="'Georgia',serif">Editorial Italic</option><option value="'Segoe Print',cursive">Handwritten</option></select><canvas id="pdfx-sig-type-cv" class="pdfx-sig-canvas" width="500" height="140"></canvas><button type="button" class="pdfx-tbtn is-primary" onclick="PdfExtensionStudio.saveTypedSignature()">💾 Save &amp; Use</button></div>`
      : `<div style="padding:14px;border:1.5px dashed #cbd5e1;border-radius:9px;text-align:center;"><input type="file" accept="image/png,image/webp" onchange="PdfExtensionStudio.handleSigUpload(event)" /></div>`}
      ${saved.length ? `<div style="margin-top:14px;padding-top:10px;border-top:1px solid #efe6d9;"><div style="font-size:12px;font-weight:700;margin-bottom:6px;">Saved Signatures:</div><div style="display:grid;grid-template-columns:repeat(2,1fr);gap:8px;">${saved.map(s => `<div style="border:1.5px solid ${_ann().TOOL_STATE.activeSignatureId === s.id ? "var(--primary)" : "var(--border-color)"};border-radius:8px;padding:6px;background:#fff;display:flex;align-items:center;justify-content:space-between;cursor:pointer;" onclick="PdfExtensionStudio.selectSavedSignature('${s.id}')"><img src="${s.dataUrl}" alt="${_esc(s.label)}" style="height:36px;max-width:160px;object-fit:contain;" /><button type="button" class="pdfx-org-mini" onclick="event.stopPropagation();PdfAnnotator.deleteSignature('${s.id}');PdfExtensionStudio.openSignatureModal()">🗑️</button></div>`).join("")}</div></div>` : ""}
    `;
    if (_sigTab === "draw") {
      const cv = document.getElementById("pdfx-sig-pad");
      if (cv) {
        const ctx = cv.getContext("2d"); ctx.strokeStyle = "#1e293b"; ctx.lineWidth = 2.6; ctx.lineCap = "round"; _sigPadDirty = false; let dr = false;
        const pt = (e) => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * (cv.width / r.width), (e.clientY - r.top) * (cv.height / r.height)]; };
        cv.onpointerdown = (e) => { dr = true; _sigPadDirty = true; const [x, y] = pt(e); ctx.beginPath(); ctx.moveTo(x, y); };
        cv.onpointermove = (e) => { if (!dr) return; const [x, y] = pt(e); ctx.lineTo(x, y); ctx.stroke(); };
        cv.onpointerup = () => { dr = false; };
      }
    }
    if (_sigTab === "type") renderTypedSigPreview();
  }
  function renderTypedSigPreview() {
    const cv = document.getElementById("pdfx-sig-type-cv"), inp = document.getElementById("pdfx-sig-type-in"), fs = document.getElementById("pdfx-sig-font-sel");
    if (!cv || !inp) return;
    const ctx = cv.getContext("2d"); ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.fillStyle = "#1e293b"; ctx.font = `italic 52px ${fs ? fs.value : "cursive"}`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(inp.value || "Signature", cv.width / 2, cv.height / 2);
  }
  function closeSignatureModal() { document.getElementById("pdfx-sig-modal")?.classList.remove("open"); }

  // ---------- Cross-Tool Suite Bridges ----------
  async function bridgeToSuite(target) {
    const doc = _core().getActiveDoc();
    if (!doc) return;
    const fullText = await _core().extractFullDocumentText(doc);
    if (!fullText.trim()) { _toast("No selectable text — run OCR first in Tab 4!", "warn"); return; }
    if (typeof global.switchTab === "function") global.switchTab("manuscript");
    if (typeof global.switchManuscriptSubTab === "function") global.switchManuscriptSubTab(target);
    setTimeout(() => {
      if (target === "finder") {
        const tEl = document.getElementById("finder-title-input"), aEl = document.getElementById("finder-abstract-input");
        const absM = fullText.match(/Abstract\s*[:\n]+([\s\S]{80,1800}?)(?:\n\s*(?:1\.|Introduction|Keywords))/i);
        if (tEl) tEl.value = ((doc.metadata && doc.metadata.Title) || doc.name.replace(/\.pdf$/i, "")).trim().slice(0, 220);
        if (aEl) aEl.value = (absM ? absM[1] : fullText.slice(0, 1600)).replace(/\s+/g, " ").trim();
        if (typeof global.updateAbstractWordCount === "function") global.updateAbstractWordCount();
      } else if (target === "plagiarism") {
        const pEl = document.getElementById("plag-text-input");
        if (pEl) { pEl.value = fullText; pEl.dispatchEvent(new Event("input", { bubbles: true })); }
      } else if (target === "diff") {
        const taA = document.getElementById("diff-text-a"), taB = document.getElementById("diff-text-b");
        const slot = (taA && !taA.value.trim()) ? "A" : "B";
        const tgt = slot === "A" ? taA : taB;
        if (tgt) { tgt.value = fullText; global.DiffStudio?.onTextareaInput?.(slot); }
      }
      _toast(`✓ Sent "${doc.name}" to ${target}!`, "success");
    }, 120);
  }

  // ---------- Core Navigation & State Mutators ----------
  async function _openAndRefresh(files) {
    try {
      const opened = await _core().openFiles(files);
      if (opened.length) { _tb().syncOrganizerFromActiveDoc(true); _toast(`✓ Opened ${opened.length} PDF(s)`, "success"); renderAll(); }
    } catch (e) { _toast(`Could not open PDF: ${e.message}`, "error"); }
  }

  async function goToPage(n) {
    const doc = _core().getActiveDoc();
    if (!doc) return;
    const target = Math.max(1, Math.min(doc.pageCount, Number(n) || 1));
    doc.page = target;
    const numIn = document.getElementById("pdfx-page-num-in"); if (numIn) numIn.value = String(target);
    document.querySelectorAll("#pdfx-sb-content .pdfx-thumb-item").forEach(el => el.classList.toggle("active", Number(el.dataset.page) === target));
    if (doc.viewMode === "single") await _renderViewportPages(doc);
    else document.querySelector(`#pdfx-primary-stage .pdfx-page-wrap[data-page="${target}"]`)?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function adjustZoom(delta) {
    const doc = _core().getActiveDoc();
    if (!doc) return;
    const cf = document.querySelector("#pdfx-primary-stage .pdfx-page-wrap");
    const cur = cf ? Number(cf.dataset.scale) || doc.zoom : doc.zoom;
    doc.zoomMode = "custom"; doc.zoom = Math.max(0.5, Math.min(4.0, Number((cur + delta).toFixed(2))));
    renderAll();
  }

  function setZoomPreset(v) {
    const d = _core().getActiveDoc();
    if (!d) return;
    if (v === "fit-width" || v === "fit-page") d.zoomMode = v;
    else { d.zoomMode = "custom"; d.zoom = Number(v) || 1.0; }
    renderAll();
  }

  function rotateView(deg) {
    const d = _core().getActiveDoc();
    if (d) { d.rotation = ((d.rotation || 0) + deg + 360) % 360; renderAll(); }
  }

  function toggleSearchBar(forceOpen = null) {
    const S = _core().SESSION;
    S.searchBarOpen = forceOpen === null ? !S.searchBarOpen : Boolean(forceOpen);
    document.getElementById("pdfx-search-bar")?.classList.toggle("open", S.searchBarOpen);
    if (S.searchBarOpen) setTimeout(() => document.getElementById("pdfx-search-in")?.focus(), 40);
  }

  async function runSearch(stepDir = 0) {
    const doc = _core().getActiveDoc();
    if (!doc) return;
    const q = document.getElementById("pdfx-search-in")?.value || "";
    const mc = Boolean(document.getElementById("pdfx-search-case")?.checked);
    const ww = Boolean(document.getElementById("pdfx-search-word")?.checked);
    if (stepDir !== 0 && q === doc.searchQuery && doc.searchMatches.length) { stepSearch(stepDir); return; }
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
    document.querySelectorAll("#pdfx-primary-stage .pdfx-page-wrap").forEach(f => _core().renderSearchHighlightsOnFrame(doc, Number(f.dataset.page), f));
  }

  function setTool(t) {
    const prev = _ann().TOOL_STATE.tool;
    if (prev === "edit-text" && t !== "edit-text") global.PdfTextEditor?.closeInlineEditor(true);
    _ann().TOOL_STATE.tool = t;
    document.querySelectorAll(".pdfx-dd-menu.open").forEach(m => m.classList.remove("open"));
    if (t === "signature" && !_ann().loadSignatures().length) openSignatureModal();
    const needsBarRebuild = ["stamp", "signature", "rect", "ellipse", "line", "arrow", "callout"].includes(t)
      || ["stamp", "signature", "rect", "ellipse", "line", "arrow", "callout"].includes(prev);
    if (needsBarRebuild) {
      renderAll();
      return;
    }
    // Instant zero-flash in-place tool switch!
    document.querySelectorAll(".pdfx-abar [data-pdfx-tool]").forEach(b => b.classList.toggle("active", b.dataset.pdfxTool === t));
    const st = document.getElementById("pdfx-primary-stage");
    if (st) {
      st.classList.toggle("is-panning-ready", t === "hand");
      st.classList.toggle("is-edit-text-mode", t === "edit-text");
    }
    const doc = _core().getActiveDoc();
    if (doc) {
      document.querySelectorAll("#pdfx-primary-stage .pdfx-page-wrap").forEach(f => {
        const p = Number(f.dataset.page);
        if (Number.isInteger(p) && p >= 1 && p <= doc.pageCount) _ann().renderPageOverlay(doc, p, f);
      });
    }
    if (t === "edit-text") _toast("✏️ Direct Text Editor active — click any text line in the PDF to edit font, size, color & content", "info");
  }

  async function runReplaceInPdf(scope = "all") {
    const doc = _core().getActiveDoc();
    if (!doc || !global.PdfTextEditor) return;
    const findVal = document.getElementById("pdfx-search-in")?.value || "";
    const repVal = document.getElementById("pdfx-replace-in")?.value ?? "";
    const matchCase = Boolean(document.getElementById("pdfx-search-case")?.checked);
    return global.PdfTextEditor.runFindAndReplace(doc, findVal, repVal, { matchCase, scope });
  }

  function onAnnotationsUpdated(pageNum = null) {
    const doc = _core().getActiveDoc();
    if (!doc) return;
    document.querySelectorAll("#pdfx-primary-stage .pdfx-page-wrap").forEach(f => {
      const p = Number(f.dataset.page);
      if (Number.isInteger(p) && p >= 1 && p <= doc.pageCount && (pageNum === null || p === pageNum)) _ann().renderPageOverlay(doc, p, f);
    });
    if (_core().SESSION.sidebarTab === "notes") {
      if (document.getElementById("pdfx-notes-list")) filterNotesList(document.getElementById("pdfx-notes-filter")?.value || "");
      else _renderSidebarContent(doc);
    }
    const metaEl = document.getElementById("pdfx-doc-meta-line");
    if (metaEl) {
      metaEl.innerHTML = `<strong>${_esc(doc.name)}</strong> · ${doc.pageCount}p · ${_core().formatBytes(doc.size)} · ${_ann().listAllAnnotations(doc).length} comment(s)`;
    }
    const uBtn = document.getElementById("pdfx-undo-btn");
    const rBtn = document.getElementById("pdfx-redo-btn");
    if (uBtn) uBtn.disabled = !doc.undoStack.length;
    if (rBtn) rBtn.disabled = !doc.redoStack.length;
  }

  function onStudioFullscreenChanged() {
    const doc = _core().getActiveDoc();
    if (doc && _core().SESSION.activeSubTab === "reader") {
      _renderViewportPages(doc);
    }
  }

  global.PdfExtensionStudio = {
    init,
    renderAll,
    onAnnotationsUpdated,
    onStudioFullscreenChanged,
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
      try { const u = new URL(window.location.href); u.searchParams.set("mode", tab); window.history.replaceState({}, "", `${u.pathname}?${u.searchParams.toString().replace(/%2F/gi, "/")}`); } catch (_) {}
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
    setZoomPreset,
    rotateView,
    setTheme: (th) => { const d = _core().getActiveDoc(); if (d) { d.theme = th; renderAll(); } },
    togglePreserveImages: () => { const d = _core().getActiveDoc(); if (d) { d.preserveImages = !d.preserveImages; renderAll(); } },
    toggleSearchBar,
    runSearch,
    stepSearch,
    runReplaceInPdf,
    setTool,
    setHighlightColor: (hex) => { _ann().TOOL_STATE.color = hex; renderAll(); },
    setStrokeColor: (hex) => { _ann().TOOL_STATE.strokeColor = hex; },
    setStrokeWidth: (w) => { _ann().TOOL_STATE.strokeWidth = w; },
    setActiveStamp: (id) => { _ann().TOOL_STATE.activeStampId = id; },
    createCustomStampPrompt: () => { const txt = prompt("Enter custom stamp text:", ""); if (txt && txt.trim()) { _ann().addCustomStamp(txt.trim(), _ann().TOOL_STATE.strokeColor); renderAll(); } },
    undo: () => { _ann().undo(_core().getActiveDoc()); },
    redo: () => { _ann().redo(_core().getActiveDoc()); },
    savePdf: (mode) => _ann().saveEditedPdf(_core().getActiveDoc(), mode),
    filterNotesList,
    quickAddPageComment: () => {
      const doc = _core().getActiveDoc();
      if (!doc) return;
      const created = _ann().addAnnotation(doc, doc.page, { type: "note", x: 0.85, y: 0.18, color: "#f59e0b", comment: "" });
      if (created) openCommentPopover(doc, doc.page, created, Math.min(window.innerWidth - 340, 340), 220);
    },
    editAnnotFromSidebar: (page, id, ev) => {
      const doc = _core().getActiveDoc();
      const an = (doc?.annotations?.[page] || []).find(a => a.id === id);
      if (doc && an) openCommentPopover(doc, page, an, ev?.clientX || 320, ev?.clientY || 220);
    },
    openContextMenu,
    closeContextMenu,
    ctxAction,
    openCommentPopover,
    closeCommentPopover,
    saveCommentPopover,
    setCommentColor,
    deleteFromCommentPopover,
    openSlideShow,
    closeSlideShow,
    slideShowStep,
    slideShowGoTo,
    toggleSlideShowLaser,
    toggleSlideShowPen,
    toggleSlideShowDark: () => { _ssState.dark = !_ssState.dark; _renderSlideShowOverlay(); },
    toggleSlideShowGrid,
    toggleSlideShowAutoPlay,
    downloadAttachment: (idx) => { const d = _core().getActiveDoc(); const at = d?.attachments?.[idx]; if (at?.content) _core().downloadBlob(new Blob([at.content]), at.filename); },
    openSignatureModal,
    closeSignatureModal,
    setSigTab: (t) => { _sigTab = t; openSignatureModal(); },
    clearSigPad: () => { const cv = document.getElementById("pdfx-sig-pad"); if (cv) cv.getContext("2d").clearRect(0, 0, cv.width, cv.height); _sigPadDirty = false; },
    saveDrawnSignature: () => { const cv = document.getElementById("pdfx-sig-pad"); if (!cv || !_sigPadDirty) { _toast("Draw your signature first.", "warn"); return; } _ann().addSignature(cv.toDataURL("image/png"), "Drawn Signature"); _ann().TOOL_STATE.tool = "signature"; closeSignatureModal(); renderAll(); },
    renderTypedSigPreview,
    saveTypedSignature: () => { const cv = document.getElementById("pdfx-sig-type-cv"); if (!cv) return; _ann().addSignature(cv.toDataURL("image/png"), document.getElementById("pdfx-sig-type-in")?.value || "Typed"); _ann().TOOL_STATE.tool = "signature"; closeSignatureModal(); renderAll(); },
    handleSigUpload: (ev) => { const f = ev.target.files?.[0]; if (!f) return; const r = new FileReader(); r.onload = () => { _ann().addSignature(r.result, f.name); _ann().TOOL_STATE.tool = "signature"; closeSignatureModal(); renderAll(); }; r.readAsDataURL(f); },
    selectSavedSignature: (id) => { _ann().TOOL_STATE.activeSignatureId = id; _ann().TOOL_STATE.tool = "signature"; closeSignatureModal(); renderAll(); },
    bridgeToSuite,
    // Toolbox handlers
    setToolboxTool: (t) => { _tb().STATE.activeTool = t; _renderToolboxStage(document.getElementById("pdfx-stage-mount")); },
    orgSelect: (p) => { _tb().selectPagesPreset(p); _renderToolboxStage(document.getElementById("pdfx-stage-mount")); },
    orgRotate: (d) => { _tb().rotateSelected(d); _renderToolboxStage(document.getElementById("pdfx-stage-mount")); },
    orgSingleRotate: (i) => { const it = _tb().STATE.orgItems[i]; if (it) it.rotDelta = (it.rotDelta + 90) % 360; _renderToolboxStage(document.getElementById("pdfx-stage-mount")); },
    orgSingleDelete: (i) => { if (_tb().STATE.orgItems.length <= 1) return; _tb().STATE.orgItems.splice(i, 1); _renderToolboxStage(document.getElementById("pdfx-stage-mount")); },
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
    mergeReorder: (f, t) => { const a = _tb().STATE.mergeFiles; if (f >= 0 && f !== t) { const [m] = a.splice(f, 1); a.splice(t, 0, m); _renderToolboxStage(document.getElementById("pdfx-stage-mount")); } },
    runMerge: async (open) => { const r = await _tb().executeMerge(open); if (r && open) { _core().SESSION.activeSubTab = "reader"; renderAll(); } },
    setCropPage: (p) => { const d = _core().getActiveDoc(); if (d) { _tb().STATE.cropPage = Math.max(1, Math.min(d.pageCount, p)); _renderToolboxStage(document.getElementById("pdfx-stage-mount")); } },
    setCropMargin: (s, v) => { _tb().STATE.cropMargins[s] = Math.max(0, Math.min(0.45, v)); _syncCropBoxDom(); },
    resetCropMargins: () => { _tb().STATE.cropMargins = { top: 0.06, right: 0.06, bottom: 0.06, left: 0.06 }; _renderToolboxStage(document.getElementById("pdfx-stage-mount")); },
    runCrop: async (apply) => { await _tb().applyCrop(apply); renderAll(); },
    handleWmImageUpload: async (ev) => { const f = ev.target.files?.[0]; if (!f) return; _wmImageState = { bytes: new Uint8Array(await f.arrayBuffer()), isPng: /png/i.test(f.type || f.name), name: f.name }; _toast(`✓ Loaded logo: ${f.name}`, "success"); },
    runWatermark: async (apply) => { await _tb().applyWatermark({ kind: document.getElementById("pdfx-wm-kind")?.value || "text", layout: document.getElementById("pdfx-wm-layout")?.value || "diagonal", text: document.getElementById("pdfx-wm-text")?.value || "CONFIDENTIAL", range: document.getElementById("pdfx-wm-range")?.value || "", fontSize: Number(document.getElementById("pdfx-wm-size")?.value) || 44, opacity: Number(document.getElementById("pdfx-wm-op")?.value) || 0.2, angle: Number(document.getElementById("pdfx-wm-angle")?.value) || 38, color: document.getElementById("pdfx-wm-color")?.value || "#9a3412", imageBytes: _wmImageState.bytes, isPng: _wmImageState.isPng }, apply); renderAll(); },
    runHeaders: async (apply) => { await _tb().applyHeadersFooters({ headerLeft: document.getElementById("pdfx-hf-hl")?.value || "", headerCenter: document.getElementById("pdfx-hf-hc")?.value || "", headerRight: document.getElementById("pdfx-hf-hr")?.value || "", footerLeft: document.getElementById("pdfx-hf-fl")?.value || "", footerCenter: document.getElementById("pdfx-hf-fc")?.value || "", footerRight: document.getElementById("pdfx-hf-fr")?.value || "", startNum: Number(document.getElementById("pdfx-hf-start")?.value) || 1, fontSize: Number(document.getElementById("pdfx-hf-size")?.value) || 9.5, margin: Number(document.getElementById("pdfx-hf-margin")?.value) || 24, excludeCover: Boolean(document.getElementById("pdfx-hf-skipcover")?.checked) }, apply); renderAll(); },
    runCompress: async () => { const p = document.getElementById("pdfx-comp-preset")?.value || "balanced"; const q = (Number(document.getElementById("pdfx-comp-q")?.value) || 72) / 100; await _tb().compressPdf(p, q); _renderToolboxStage(document.getElementById("pdfx-stage-mount")); },
    runSaveMeta: async (apply) => { await _tb().saveMetadata({ title: document.getElementById("pdfx-md-title")?.value || "", author: document.getElementById("pdfx-md-author")?.value || "", subject: document.getElementById("pdfx-md-subject")?.value || "", keywords: document.getElementById("pdfx-md-keywords")?.value || "", creator: document.getElementById("pdfx-md-creator")?.value || "", producer: document.getElementById("pdfx-md-producer")?.value || "" }, false, apply); renderAll(); },
    runAnonymize: async (apply) => { await _tb().saveMetadata({ keepTitle: true }, true, apply); renderAll(); }
  };
})(typeof window !== "undefined" ? window : globalThis);
