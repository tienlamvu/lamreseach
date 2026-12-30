// ============================================================================
// Phase 2 UI Module: Universal Multi-Format File Converter & OCR/Asset Studio
// Module: pdfPhase2Ui.js (v428 — Phase 2)
// Renders Tabs 3 & 4 cleanly inside #pdfx-stage-mount using PdfConverterEngine
// and PdfOcrEngine.
// ============================================================================

(function (global) {
  "use strict";

  function _esc(s) {
    return String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  function _toast(msg, type = "info") {
    if (typeof global.showToast === "function") global.showToast(msg, type);
  }
  function _core() { return global.PdfReaderCore; }
  function _conv() { return global.PdfConverterEngine; }
  function _ocr() { return global.PdfOcrEngine; }
  function _tb() { return global.PdfPageToolbox; }

  const SAMPLE_MD_KATEX = `# Janus MoSSe Monolayer: Strain-Tuned Electronic Properties

## 1. Governing Rashba Hamiltonian

Near the $\\Gamma$ point, broken vertical mirror symmetry induces a linear-in-$k$ Rashba spin-orbit Hamiltonian:

$$H_R(\\mathbf{k}) = \\alpha_R (\\boldsymbol{\\sigma} \\times \\mathbf{k}) \\cdot \\hat{\\mathbf{z}}, \\qquad E_\\pm(k) = \\frac{\\hbar^2 k^2}{2 m^*} \\pm \\alpha_R k$$

## 2. Quantitative Summary Table

| Biaxial Strain | Band Gap $E_g$ (eV) | Gap Type | $\\alpha_R$ (eV·Å) |
| --- | --- | --- | --- |
| -2.0% | 1.88 | Direct (K) | 0.53 |
| 0.0% | 1.56 | Direct (K) | 0.72 |
| +2.0% | 1.24 | Direct (K) | 0.91 |

- **Key Result:** Tensile strain decreases $E_g$ at $-145\\,\\text{meV}/\\%$ while enhancing $\\alpha_R$.
`;

  let _mdDraftText = SAMPLE_MD_KATEX;
  let _otherDocxFile = null;
  let _otherSheetFile = null;
  let _crossDocFile = null;
  let _ocrUploadFile = null;

  // ============================================================================
  // TAB 3: UNIVERSAL MULTI-FORMAT FILE CONVERTER HUB
  // ============================================================================
  function renderConverterTab(mount) {
    const C = _conv().STATE;
    const doc = _core().getActiveDoc();

    mount.innerHTML = `
      <div class="pdfx-conv-shell">
        <div class="pdfx-conv-mode-bar">
          <div class="pdfx-rgroup">
            <button type="button" class="pdfx-tbtn${C.direction === "pdf-to-other" ? " active" : ""}" onclick="PdfPhase2Ui.setDirection('pdf-to-other')">📤 PDF → Other Formats</button>
            <button type="button" class="pdfx-tbtn${C.direction === "other-to-pdf" ? " active" : ""}" onclick="PdfPhase2Ui.setDirection('other-to-pdf')">📥 Other Formats → PDF</button>
            <button type="button" class="pdfx-tbtn${C.direction === "cross-utils" ? " active" : ""}" onclick="PdfPhase2Ui.setDirection('cross-utils')">🔀 Cross-Format &amp; Image Resize</button>
          </div>
          <span style="font-size:11.6px;color:var(--text-muted);font-weight:600;">🔒 100% genuine client-side formats — zero server uploads</span>
        </div>

        <div id="pdfx-conv-body"></div>
      </div>
    `;

    const body = document.getElementById("pdfx-conv-body");
    if (!body) return;
    if (C.direction === "pdf-to-other") _renderPdfToOther(body, doc);
    else if (C.direction === "other-to-pdf") _renderOtherToPdf(body);
    else _renderCrossUtils(body);
  }

  function _renderPdfToOther(body, doc) {
    const C = _conv().STATE;
    const targets = [
      ["docx",   "📘", "Word (.docx)"],
      ["xlsx",   "📊", "Excel (.xlsx) & CSV"],
      ["pptx",   "📽️", "PowerPoint (.pptx)"],
      ["images", "🖼️", "Images (PNG/JPG/WebP)"],
      ["md",     "📝", "Markdown / HTML / TXT / JSON"]
    ];

    body.innerHTML = `
      <div class="pdfx-conv-grid">
        <nav class="pdfx-tool-nav">
          ${targets.map(([id, ico, lbl]) => `
            <button type="button" class="pdfx-tool-nav-btn${C.pdfTarget === id ? " active" : ""}" onclick="PdfPhase2Ui.setPdfTarget('${id}')"><span>${ico}</span><span>${lbl}</span></button>
          `).join("")}
        </nav>

        <div style="display:flex;flex-direction:column;gap:12px;min-width:0;">
          <div id="pdfx-conv-target-stage" class="pdfx-tool-stage"></div>

          <!-- Universal Batch Drop Queue -->
          <div class="pdfx-tool-stage">
            <input type="file" id="pdfx-batch-pdf-in" accept=".pdf,application/pdf" multiple style="display:none;" onchange="PdfPhase2Ui.handleBatchAdd(event)" />
            <div class="pdfx-tool-hd" style="margin-bottom:10px;padding-bottom:8px;">
              <div>
                <div class="pdfx-tool-title" style="font-size:15px;">📦 Batch PDF Conversion Queue</div>
                <div class="pdfx-tool-sub">Drop multiple PDFs to convert all of them to the selected format and download in one .zip archive.</div>
              </div>
              <div class="pdfx-rgroup">
                <button type="button" class="pdfx-tbtn" onclick="document.getElementById('pdfx-batch-pdf-in').click()">+ Add PDFs</button>
                <button type="button" class="pdfx-tbtn is-primary" onclick="PdfPhase2Ui.runBatchQueue()" ${C.queue.length ? "" : "disabled"}>▶ Convert Queue (${C.queue.length})</button>
                <button type="button" class="pdfx-tbtn is-teal" onclick="PdfConverterEngine.downloadBatchQueueZip()" ${C.queue.some(q => q.status === "done") ? "" : "disabled"}>📦 Download All (.zip)</button>
                ${C.queue.length ? `<button type="button" class="pdfx-tbtn is-danger" onclick="PdfPhase2Ui.clearBatchQueue()">Clear</button>` : ""}
              </div>
            </div>
            <div id="pdfx-batch-queue-list">
              ${!C.queue.length ? `<div style="font-size:12px;color:var(--text-muted);text-align:center;padding:10px;">Queue empty. Click <strong>+ Add PDFs</strong> to batch-convert multiple PDFs at once.</div>` : C.queue.map((q, i) => `
                <div class="pdfx-queue-row">
                  <div style="flex:1;min-width:0;">
                    <div style="font-weight:700;font-size:12.4px;">📄 ${_esc(q.name)} <span style="font-weight:500;color:var(--text-muted);">(${_core().formatBytes(q.size)})</span></div>
                    <div class="pdfx-progress-track"><div class="pdfx-progress-fill" style="width:${q.progress}%;"></div></div>
                    ${q.error ? `<div style="font-size:11px;color:#b91c1c;margin-top:3px;">${_esc(q.error)}</div>` : ""}
                  </div>
                  <div class="pdfx-rgroup">
                    <span style="font-size:11px;font-weight:700;color:${q.status === "done" ? "#0f766e" : q.status === "error" ? "#b91c1c" : "#6b5a4d"};">${_esc(q.status)}</span>
                    ${q.resultBlob ? `<button type="button" class="pdfx-tbtn" onclick="PdfPhase2Ui.downloadQueueItem(${i})">⬇️</button>` : ""}
                  </div>
                </div>
              `).join("")}
            </div>
          </div>
        </div>
      </div>
    `;

    const st = document.getElementById("pdfx-conv-target-stage");
    if (!st) return;

    if (!doc) {
      st.innerHTML = `
        <div class="pdfx-empty-hero" style="padding:24px;" onclick="document.getElementById('pdfx-open-file-in').click()">
          <div style="font-size:32px;">📄</div>
          <div style="font-weight:800;font-size:15.5px;margin:6px 0;">Open a PDF (or Load Sample Paper) to convert it in 1 click</div>
          <div class="pdfx-empty-btns" style="margin-top:10px;" onclick="event.stopPropagation()">
            <button type="button" class="btn btn-primary btn-sm" onclick="document.getElementById('pdfx-open-file-in').click()">📂 Open PDF</button>
            <button type="button" class="btn btn-outline btn-sm" onclick="PdfExtensionStudio.loadSamplePaper()">🧪 Load 4-Page Sample Paper</button>
          </div>
        </div>
      `;
      return;
    }

    if (C.pdfTarget === "docx") {
      st.innerHTML = `
        <div class="pdfx-tool-hd">
          <div>
            <div class="pdfx-tool-title">📘 PDF → Microsoft Word (.docx — High-Fidelity Template &amp; Format)</div>
            <div class="pdfx-tool-sub">Active PDF: <strong>${_esc(doc.name)}</strong> (${doc.pageCount} pages). Preserves real page dimensions, margins, fonts, inline bold/italic/super/sub &amp; colors, alignment, shaded boxes, headers/footers, native Word 2-column sections, proportional tables &amp; exact-position figures.</div>
          </div>
          <button type="button" id="pdfx-run-docx-btn" class="pdfx-tbtn is-primary" onclick="PdfPhase2Ui.runActivePdfToDocx()">📘 Convert &amp; Download .docx</button>
        </div>
        <div class="pdfx-form-grid">
          <label class="pdfx-field"><span>Conversion Mode</span>
            <select id="pdfx-docx-mode">
              <option value="flow" selected>Mode A — Exact Template &amp; Format Fidelity (Editable · Recommended)</option>
              <option value="visual">Mode B — 100% Pixel-Identical Page Frames (Exact Visual Lock)</option>
              <option value="ocr">Mode C — Scanned PDF Auto-OCR → Editable .docx</option>
            </select>
          </label>
          <label class="pdfx-field"><span>Visual Mode DPI / Page Range</span>
            <div style="display:flex;gap:6px;">
              <select id="pdfx-docx-dpi" style="width:110px;"><option value="150">150 DPI</option><option value="250" selected>250 DPI</option><option value="300">300 DPI</option></select>
              <input type="text" id="pdfx-docx-range" placeholder="All pages (1-${doc.pageCount})" />
            </div>
          </label>
        </div>
        <div class="pdfx-check-grid">
          <label class="pdfx-check-pill"><input type="checkbox" id="pdfx-docx-cols" checked /> Preserve Multi-Column Sections (Word 2-Col)</label>
          <label class="pdfx-check-pill"><input type="checkbox" id="pdfx-docx-boxes" checked /> Preserve Colors, Shaded Boxes &amp; Divider Rules</label>
          <label class="pdfx-check-pill"><input type="checkbox" id="pdfx-docx-hf" checked /> Preserve Running Headers &amp; Footers</label>
          <label class="pdfx-check-pill"><input type="checkbox" id="pdfx-docx-figs" checked /> Embed Figures at Exact Positions</label>
          <label class="pdfx-check-pill"><input type="checkbox" id="pdfx-docx-margins" checked /> Exact PDF Page Size &amp; Margins</label>
        </div>
      `;
    } else if (C.pdfTarget === "xlsx") {
      const tp = C.tablePreview;
      const activeTbl = tp.pages[tp.selectedTableIdx] || null;
      st.innerHTML = `
        <div class="pdfx-tool-hd">
          <div>
            <div class="pdfx-tool-title">📊 PDF → Excel (.xlsx) &amp; CSV with Interactive Table Tweaker</div>
            <div class="pdfx-tool-sub">Spatial Y-row &amp; X-column table detector. Scan &amp; tweak column gap sensitivity or edit cells directly before exporting.</div>
          </div>
          <div class="pdfx-rgroup">
            <button type="button" class="pdfx-tbtn" onclick="PdfPhase2Ui.scanTablesPreview()">🔍 Scan Tables</button>
            <button type="button" class="pdfx-tbtn is-teal" onclick="PdfPhase2Ui.runActivePdfToExcel('xlsx')">📊 Export .xlsx</button>
            <button type="button" class="pdfx-tbtn is-primary" onclick="PdfPhase2Ui.runActivePdfToExcel('csv')">📄 Export .csv</button>
          </div>
        </div>
        <div class="pdfx-form-grid">
          <label class="pdfx-field"><span>Row Y-Tolerance: <strong>${tp.yTol} pt</strong></span>
            <input type="range" min="2" max="12" step="0.5" value="${tp.yTol}" onchange="PdfConverterEngine.STATE.tablePreview.yTol=Number(this.value);PdfPhase2Ui.scanTablesPreview()" />
          </label>
          <label class="pdfx-field"><span>Column X-Gap Threshold: <strong>${tp.colGapMin} pt</strong></span>
            <input type="range" min="6" max="40" step="1" value="${tp.colGapMin}" onchange="PdfConverterEngine.STATE.tablePreview.colGapMin=Number(this.value);PdfPhase2Ui.scanTablesPreview()" />
          </label>
        </div>
        ${tp.pages.length ? `
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-top:10px;">
            <div class="pdfx-rgroup">
              ${tp.pages.map((t, i) => `<button type="button" class="pdfx-tbtn${i === tp.selectedTableIdx ? " active" : ""}" onclick="PdfConverterEngine.STATE.tablePreview.selectedTableIdx=${i};PdfExtensionStudio.renderAll()">Table ${i + 1} (p.${t.pageNum} · ${t.rows.length}×${(t.rows[0] || []).length})</button>`).join("")}
            </div>
            ${activeTbl && (activeTbl.rows[0] || []).length > 2 ? `<button type="button" class="pdfx-tbtn" onclick="PdfPhase2Ui.mergeLastTwoTableCols()">⇄ Merge Last 2 Cols</button>` : ""}
          </div>
          ${activeTbl ? `
            <div class="pdfx-table-preview-wrap">
              <table class="pdfx-preview-table">
                <thead><tr>${(activeTbl.rows[0] || []).map((c, ci) => `<th contenteditable="true" onblur="PdfPhase2Ui.updateTableCell(0,${ci},this.textContent)">${_esc(c)}</th>`).join("")}</tr></thead>
                <tbody>${activeTbl.rows.slice(1, 35).map((r, ri) => `<tr>${r.map((c, ci) => `<td contenteditable="true" onblur="PdfPhase2Ui.updateTableCell(${ri + 1},${ci},this.textContent)">${_esc(c)}</td>`).join("")}</tr>`).join("")}</tbody>
              </table>
            </div>
          ` : ""}
        ` : `<div style="font-size:12px;color:var(--text-muted);margin-top:10px;">Click <strong>🔍 Scan Tables</strong> to preview detected tables &amp; tune column boundaries, or click Export directly.</div>`}
      `;
    } else if (C.pdfTarget === "pptx") {
      st.innerHTML = `
        <div class="pdfx-tool-hd">
          <div>
            <div class="pdfx-tool-title">📽️ PDF → PowerPoint (.pptx via PptxGenJS)</div>
            <div class="pdfx-tool-sub">Convert PDF pages into a clean presentation deck in 16:9 widescreen or 4:3 standard format.</div>
          </div>
          <button type="button" class="pdfx-tbtn is-primary" onclick="PdfPhase2Ui.runActivePdfToPptx()">📽️ Convert &amp; Download .pptx</button>
        </div>
        <div class="pdfx-form-grid">
          <label class="pdfx-field"><span>Slide Generation Mode</span>
            <select id="pdfx-pptx-mode">
              <option value="image" selected>High-Res Slide Image per Page (Exact Visual Fidelity)</option>
              <option value="editable">Editable Text &amp; Figures Extraction</option>
            </select>
          </label>
          <label class="pdfx-field"><span>Aspect Ratio &amp; Page Range</span>
            <div style="display:flex;gap:6px;">
              <select id="pdfx-pptx-ratio" style="width:110px;"><option value="16:9" selected>16:9 Wide</option><option value="4:3">4:3 Std</option></select>
              <input type="text" id="pdfx-pptx-range" placeholder="All pages (1-${doc.pageCount})" />
            </div>
          </label>
        </div>
      `;
    } else if (C.pdfTarget === "images") {
      st.innerHTML = `
        <div class="pdfx-tool-hd">
          <div>
            <div class="pdfx-tool-title">🖼️ PDF → High-Resolution Images (.png / .jpg / .webp)</div>
            <div class="pdfx-tool-sub">Export single page directly or multiple pages packaged into a crisp .zip archive.</div>
          </div>
          <button type="button" class="pdfx-tbtn is-primary" onclick="PdfPhase2Ui.runActivePdfToImages()">🖼️ Export Images</button>
        </div>
        <div class="pdfx-form-grid">
          <label class="pdfx-field"><span>Image Format</span>
            <select id="pdfx-img-fmt"><option value="png" selected>PNG (Lossless)</option><option value="jpg">JPG (Compact)</option><option value="webp">WebP (Modern)</option></select>
          </label>
          <label class="pdfx-field"><span>Resolution (DPI)</span>
            <select id="pdfx-img-dpi"><option value="150">150 DPI (Screen)</option><option value="300" selected>300 DPI (Publication)</option><option value="600">600 DPI (Ultra Print)</option></select>
          </label>
          <label class="pdfx-field"><span>JPEG / WebP Quality (%)</span>
            <input type="number" id="pdfx-img-qual" min="30" max="100" value="92" />
          </label>
          <label class="pdfx-field"><span>Page Range (blank = all 1-${doc.pageCount})</span>
            <input type="text" id="pdfx-img-range" placeholder="e.g. 1-2 or leave blank for all" />
          </label>
          <label style="display:flex;align-items:center;gap:6px;font-size:12px;font-weight:600;grid-column:1/-1;">
            <input type="checkbox" id="pdfx-img-trans" /> Transparent background (PNG only)
          </label>
        </div>
      `;
    } else {
      st.innerHTML = `
        <div class="pdfx-tool-hd">
          <div>
            <div class="pdfx-tool-title">📝 PDF → Markdown, HTML, Plain Text &amp; Structured JSON</div>
            <div class="pdfx-tool-sub">Reconstructs multi-column reading order, headings, bullet lists, tables, and page breaks cleanly.</div>
          </div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button type="button" class="pdfx-tbtn is-primary" onclick="PdfPhase2Ui.runActivePdfToMarkup('md')">📝 Export Markdown (.md)</button>
          <button type="button" class="pdfx-tbtn is-teal" onclick="PdfPhase2Ui.runActivePdfToMarkup('html')">🌐 Export Styled HTML (.html)</button>
          <button type="button" class="pdfx-tbtn" onclick="PdfPhase2Ui.runActivePdfToMarkup('txt')">📄 Export Plain Text (.txt)</button>
          <button type="button" class="pdfx-tbtn" onclick="PdfPhase2Ui.runActivePdfToMarkup('json')">{} Export Structured JSON (.json)</button>
        </div>
      `;
    }
  }

  function _renderOtherToPdf(body) {
    const C = _conv().STATE;
    const sources = [
      ["docx",     "📘", "Word (.docx) → PDF"],
      ["images",   "🖼️", "Batch Images → PDF"],
      ["markdown", "📐", "Markdown / HTML / TXT → PDF"],
      ["excel",    "📊", "Excel (.xlsx) / CSV → PDF"]
    ];

    body.innerHTML = `
      <div class="pdfx-conv-grid">
        <nav class="pdfx-tool-nav">
          ${sources.map(([id, ico, lbl]) => `
            <button type="button" class="pdfx-tool-nav-btn${C.otherSource === id ? " active" : ""}" onclick="PdfPhase2Ui.setOtherSource('${id}')"><span>${ico}</span><span>${lbl}</span></button>
          `).join("")}
        </nav>
        <div id="pdfx-other-stage" class="pdfx-tool-stage"></div>
      </div>
    `;

    const st = document.getElementById("pdfx-other-stage");
    if (!st) return;

    if (C.otherSource === "docx") {
      st.innerHTML = `
        <div class="pdfx-tool-hd">
          <div>
            <div class="pdfx-tool-title">📘 Word (.docx) → Paginated PDF</div>
            <div class="pdfx-tool-sub">Parses .docx via Mammoth.js preserving headings, bold/italic, lists, tables &amp; embedded images.</div>
          </div>
          <div class="pdfx-rgroup">
            <button type="button" class="pdfx-tbtn is-teal" onclick="PdfPhase2Ui.runDocxToPdf(true)" ${_otherDocxFile ? "" : "disabled"}>📖 Convert &amp; Open in Reader</button>
            <button type="button" class="pdfx-tbtn is-primary" onclick="PdfPhase2Ui.runDocxToPdf(false)" ${_otherDocxFile ? "" : "disabled"}>⬇️ Convert &amp; Download PDF</button>
          </div>
        </div>
        <div class="pdfx-form-grid">
          <label class="pdfx-field"><span>Select Microsoft Word File (.docx)</span>
            <input type="file" accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document" onchange="PdfPhase2Ui.setOtherDocxFile(event)" />
          </label>
          <label class="pdfx-field"><span>Page Size &amp; Margins</span>
            <div style="display:flex;gap:6px;">
              <select id="pdfx-d2p-size"><option value="a4" selected>A4</option><option value="letter">US Letter</option></select>
              <input type="number" id="pdfx-d2p-margin" min="18" max="72" value="40" title="Margin in pt" />
            </div>
          </label>
        </div>
        ${_otherDocxFile ? `<div style="margin-top:10px;font-size:12.4px;color:#0f766e;font-weight:700;">✓ Ready: ${_esc(_otherDocxFile.name)} (${_core().formatBytes(_otherDocxFile.size)})</div>` : ""}
      `;
    } else if (C.otherSource === "images") {
      st.innerHTML = `
        <input type="file" id="pdfx-i2p-in" accept="image/*" multiple style="display:none;" onchange="PdfPhase2Ui.handleImgToPdfAdd(event)" />
        <div class="pdfx-tool-hd">
          <div>
            <div class="pdfx-tool-title">🖼️ Batch Images (.png, .jpg, .webp, .bmp, .svg) → Single PDF</div>
            <div class="pdfx-tool-sub">Drop multiple images, drag thumbnails to reorder, choose page size, orientation &amp; margin padding.</div>
          </div>
          <div class="pdfx-rgroup">
            <button type="button" class="pdfx-tbtn" onclick="document.getElementById('pdfx-i2p-in').click()">+ Add Images</button>
            <button type="button" class="pdfx-tbtn is-teal" onclick="PdfPhase2Ui.runImagesToPdf(true)" ${C.imgToPdfList.length ? "" : "disabled"}>📖 Merge &amp; Open</button>
            <button type="button" class="pdfx-tbtn is-primary" onclick="PdfPhase2Ui.runImagesToPdf(false)" ${C.imgToPdfList.length ? "" : "disabled"}>⬇️ Download PDF</button>
          </div>
        </div>
        <div class="pdfx-form-grid" style="margin-bottom:10px;">
          <label class="pdfx-field"><span>Page Size</span>
            <select id="pdfx-i2p-size"><option value="a4" selected>A4</option><option value="letter">US Letter</option><option value="fit">Fit Exact Image Size</option></select>
          </label>
          <label class="pdfx-field"><span>Orientation &amp; Margin (pt)</span>
            <div style="display:flex;gap:6px;">
              <select id="pdfx-i2p-orient"><option value="auto" selected>Auto</option><option value="portrait">Portrait</option><option value="landscape">Landscape</option></select>
              <input type="number" id="pdfx-i2p-margin" min="0" max="72" value="24" />
            </div>
          </label>
        </div>
        <div class="pdfx-asset-gallery">
          ${!C.imgToPdfList.length ? `<div style="grid-column:1/-1;text-align:center;padding:18px;font-size:12.4px;color:var(--text-muted);border:1.5px dashed #d6c5b0;border-radius:10px;cursor:pointer;" onclick="document.getElementById('pdfx-i2p-in').click()">Click to select PNG / JPG / WebP / SVG images to combine into a PDF</div>` : C.imgToPdfList.map((im, i) => `
            <div class="pdfx-asset-card" draggable="true"
              ondragstart="window._pdfxImgDrag=${i}"
              ondragover="event.preventDefault()"
              ondrop="event.preventDefault();PdfPhase2Ui.reorderImgToPdf(window._pdfxImgDrag,${i})">
              <img src="${im.dataUrl}" alt="${_esc(im.name)}" />
              <div style="display:flex;justify-content:space-between;align-items:center;font-size:11px;font-weight:700;">
                <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${i + 1}. ${_esc(im.name)}</span>
                <button type="button" class="pdfx-org-mini" onclick="PdfPhase2Ui.removeImgToPdf(${i})">×</button>
              </div>
            </div>
          `).join("")}
        </div>
      `;
    } else if (C.otherSource === "markdown") {
      st.innerHTML = `
        <div class="pdfx-tool-hd">
          <div>
            <div class="pdfx-tool-title">📐 Markdown (+ KaTeX Math), HTML &amp; Plain Text → PDF</div>
            <div class="pdfx-tool-sub">Renders academic typography, tables, code blocks, and live <code>$...$</code> / <code>$$...$$</code> equations cleanly into a PDF.</div>
          </div>
          <div class="pdfx-rgroup">
            <select id="pdfx-m2p-kind" class="pdfx-select"><option value="md" selected>Markdown + KaTeX</option><option value="html">Raw HTML</option><option value="txt">Plain Text</option></select>
            <button type="button" class="pdfx-tbtn is-teal" onclick="PdfPhase2Ui.runMarkupToPdf(true)">📖 Convert &amp; Open</button>
            <button type="button" class="pdfx-tbtn is-primary" onclick="PdfPhase2Ui.runMarkupToPdf(false)">⬇️ Download PDF</button>
          </div>
        </div>
        <div style="margin-bottom:8px;display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
          <input type="file" accept=".md,.markdown,.html,.htm,.txt" onchange="PdfPhase2Ui.loadMarkupFile(event)" />
          <button type="button" class="pdfx-tbtn" onclick="PdfPhase2Ui.resetSampleMd()">🧪 Load Physics KaTeX Sample</button>
        </div>
        <textarea id="pdfx-m2p-ta" rows="11" style="width:100%;box-sizing:border-box;padding:10px;border-radius:8px;border:1px solid var(--border-color);font-family:var(--font-mono,Consolas,monospace);font-size:12px;" oninput="PdfPhase2Ui.setMdDraft(this.value)">${_esc(_mdDraftText)}</textarea>
      `;
    } else {
      st.innerHTML = `
        <div class="pdfx-tool-hd">
          <div>
            <div class="pdfx-tool-title">📊 Excel (.xlsx) &amp; CSV → Paginated Tabular PDF</div>
            <div class="pdfx-tool-sub">Automatically repeats table headers on every page with balanced column widths.</div>
          </div>
          <div class="pdfx-rgroup">
            <button type="button" class="pdfx-tbtn is-teal" onclick="PdfPhase2Ui.runSheetToPdf(true)" ${_otherSheetFile ? "" : "disabled"}>📖 Convert &amp; Open</button>
            <button type="button" class="pdfx-tbtn is-primary" onclick="PdfPhase2Ui.runSheetToPdf(false)" ${_otherSheetFile ? "" : "disabled"}>⬇️ Download PDF</button>
          </div>
        </div>
        <div class="pdfx-form-grid">
          <label class="pdfx-field"><span>Upload Excel (.xlsx / .xls) or CSV (.csv)</span>
            <input type="file" accept=".xlsx,.xls,.csv" onchange="PdfPhase2Ui.setOtherSheetFile(event)" />
          </label>
          <label class="pdfx-field"><span>Page Orientation</span>
            <select id="pdfx-s2p-orient"><option value="landscape" selected>Landscape (Best for Wide Tables)</option><option value="portrait">Portrait</option></select>
          </label>
        </div>
        ${_otherSheetFile ? `<div style="margin-top:10px;font-size:12.4px;color:#0f766e;font-weight:700;">✓ Ready: ${_esc(_otherSheetFile.name)} (${_core().formatBytes(_otherSheetFile.size)})</div>` : ""}
      `;
    }
  }

  function _renderCrossUtils(body) {
    const C = _conv().STATE;
    body.innerHTML = `
      <div class="pdfx-form-grid">
        <div class="pdfx-tool-stage">
          <div class="pdfx-tool-hd">
            <div>
              <div class="pdfx-tool-title" style="font-size:15.5px;">🔀 Document Cross-Converter</div>
              <div class="pdfx-tool-sub">.docx → .md / .html / .txt &nbsp;|&nbsp; .md → .docx / .html &nbsp;|&nbsp; .xlsx ↔ .csv / .json</div>
            </div>
          </div>
          <div style="display:flex;flex-direction:column;gap:9px;">
            <label class="pdfx-field"><span>Source File (.docx, .md, .xlsx, .csv, .json)</span>
              <input type="file" accept=".docx,.md,.markdown,.txt,.xlsx,.xls,.csv,.json" onchange="PdfPhase2Ui.setCrossDocFile(event)" />
            </label>
            <label class="pdfx-field"><span>Target Output Format</span>
              <select id="pdfx-cross-tgt">
                <option value="md">Markdown (.md)</option>
                <option value="html">Styled HTML (.html)</option>
                <option value="txt">Plain Text (.txt)</option>
                <option value="docx">Microsoft Word (.docx)</option>
                <option value="xlsx">Excel (.xlsx)</option>
                <option value="csv">CSV (.csv)</option>
                <option value="json">JSON (.json)</option>
              </select>
            </label>
            <button type="button" class="pdfx-tbtn is-primary" onclick="PdfPhase2Ui.runCrossConvert()" ${_crossDocFile ? "" : "disabled"}>🔀 Convert &amp; Download</button>
          </div>
        </div>

        <div class="pdfx-tool-stage">
          <input type="file" id="pdfx-ir-in" accept="image/*" multiple style="display:none;" onchange="PdfPhase2Ui.handleImgResizeAdd(event)" />
          <div class="pdfx-tool-hd">
            <div>
              <div class="pdfx-tool-title" style="font-size:15.5px;">🖼️ Batch Image Format &amp; Resize Converter</div>
              <div class="pdfx-tool-sub">Convert .png / .jpg / .webp with target resolution, aspect lock &amp; compression.</div>
            </div>
            <button type="button" class="pdfx-tbtn" onclick="document.getElementById('pdfx-ir-in').click()">+ Add Images (${C.imgResizeList.length})</button>
          </div>
          <div class="pdfx-form-grid">
            <label class="pdfx-field"><span>Target Format</span>
              <select id="pdfx-ir-fmt"><option value="webp" selected>WebP</option><option value="png">PNG</option><option value="jpg">JPG</option></select>
            </label>
            <label class="pdfx-field"><span>Quality (%)</span><input type="number" id="pdfx-ir-qual" min="20" max="100" value="88" /></label>
            <label class="pdfx-field"><span>Target Width px (0 = keep)</span><input type="number" id="pdfx-ir-w" min="0" max="8000" value="0" /></label>
            <label class="pdfx-field"><span>Target Height px (0 = auto)</span><input type="number" id="pdfx-ir-h" min="0" max="8000" value="0" /></label>
          </div>
          <div style="margin-top:10px;display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
            <label style="font-size:12px;font-weight:600;display:inline-flex;align-items:center;gap:5px;"><input type="checkbox" id="pdfx-ir-lock" checked /> Lock Aspect Ratio</label>
            <button type="button" class="pdfx-tbtn is-primary" onclick="PdfPhase2Ui.runBatchImgResize()" ${C.imgResizeList.length ? "" : "disabled"}>⬇️ Convert ${C.imgResizeList.length} Image(s)</button>
          </div>
        </div>
      </div>
    `;
  }

  // ============================================================================
  // TAB 4: CLIENT-SIDE WEB WORKER OCR & ASSET EXTRACTOR
  // ============================================================================
  function renderOcrTab(mount) {
    const O = _ocr().STATE;
    const doc = _core().getActiveDoc();
    const res = O.lastResult;

    mount.innerHTML = `
      <div class="pdfx-conv-shell">
        <!-- Section 1: Tesseract.js Local Web Worker OCR -->
        <div class="pdfx-tool-stage">
          <div class="pdfx-tool-hd">
            <div>
              <div class="pdfx-tool-title">🧠 Client-Side Multi-Language OCR (Tesseract.js Web Worker)</div>
              <div class="pdfx-tool-sub">Runs non-blocking in a local Web Worker — extract text from scanned PDFs or images and export to TXT, MD, editable Word (.docx), or Searchable PDF.</div>
            </div>
            <button type="button" id="pdfx-run-ocr-btn" class="pdfx-tbtn is-primary" onclick="PdfPhase2Ui.runLocalOcr()" ${O.running ? "disabled" : ""}>
              ${O.running ? "⏳ Running OCR..." : "🧠 Run Local OCR"}
            </button>
          </div>

          <div class="pdfx-form-grid">
            <label class="pdfx-field"><span>OCR Source</span>
              <select id="pdfx-ocr-src" onchange="PdfOcrEngine.STATE.sourceKind=this.value;PdfExtensionStudio.renderAll()">
                <option value="active-pdf"${O.sourceKind === "active-pdf" ? " selected" : ""}>Active Open PDF${doc ? ` (${doc.name})` : " (None open)"}</option>
                <option value="uploaded-file"${O.sourceKind === "uploaded-file" ? " selected" : ""}>Upload Scanned Image / PDF (.png, .jpg, .webp, .pdf)</option>
              </select>
            </label>
            <label class="pdfx-field"><span>OCR Language(s)</span>
              <select id="pdfx-ocr-lang" onchange="PdfOcrEngine.STATE.lang=this.value">
                ${_ocr().LANGUAGES.map(l => `<option value="${l.code}"${O.lang === l.code ? " selected" : ""}>${_esc(l.label)}</option>`).join("")}
              </select>
            </label>
            ${O.sourceKind === "active-pdf" ? `
              <label class="pdfx-field"><span>Page Range (blank = Page 1 only for quick preview, or e.g. 1-4)</span>
                <input type="text" id="pdfx-ocr-range" value="${_esc(O.pageRange || "1")}" placeholder="e.g. 1 or 1-3" oninput="PdfOcrEngine.STATE.pageRange=this.value" />
              </label>
            ` : `
              <label class="pdfx-field"><span>Upload Scanned Image or PDF</span>
                <input type="file" accept="image/*,.pdf,application/pdf" onchange="PdfPhase2Ui.setOcrUpload(event)" />
              </label>
            `}
          </div>

          <div id="pdfx-ocr-progress-box" style="margin-top:10px;display:${O.running || O.statusMsg ? "block" : "none"};">
            <div style="display:flex;justify-content:space-between;font-size:11.6px;font-weight:700;color:var(--text-secondary);">
              <span id="pdfx-ocr-status">${_esc(O.statusMsg)}</span>
              <span id="pdfx-ocr-pct">${O.progressPct}%</span>
            </div>
            <div class="pdfx-progress-track"><div id="pdfx-ocr-fill" class="pdfx-progress-fill" style="width:${O.progressPct}%;"></div></div>
          </div>

          ${res ? `
            <div style="margin-top:12px;">
              <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:6px;margin-bottom:6px;">
                <strong style="font-size:12.4px;">Extracted OCR Text (${res.pages.length} page(s) · avg confidence ${Math.round(res.pages.reduce((a, p) => a + p.confidence, 0) / res.pages.length)}%)</strong>
                <div class="pdfx-rgroup">
                  <button type="button" class="pdfx-tbtn" onclick="PdfPhase2Ui.copyOcrText()">📋 Copy</button>
                  <button type="button" class="pdfx-tbtn" onclick="PdfOcrEngine.exportOcrText('txt')">📝 .txt</button>
                  <button type="button" class="pdfx-tbtn" onclick="PdfOcrEngine.exportOcrText('md')">📄 .md</button>
                  <button type="button" class="pdfx-tbtn is-teal" onclick="PdfOcrEngine.exportOcrToDocx()">📘 Editable .docx</button>
                  <button type="button" class="pdfx-tbtn is-primary" onclick="PdfPhase2Ui.exportSearchablePdf()">🔍 Searchable PDF</button>
                </div>
              </div>
              <textarea id="pdfx-ocr-output-ta" rows="7" style="width:100%;box-sizing:border-box;padding:9px;border-radius:8px;border:1px solid var(--border-color);font-family:var(--font-mono,Consolas,monospace);font-size:12px;">${_esc(res.pages.map(p => `--- Page ${p.pageNum} ---\n${p.text}`).join("\n\n"))}</textarea>
            </div>
          ` : ""}
        </div>

        <!-- Section 2: One-Click PDF Asset Extraction (Embedded Images + Links & DOIs) -->
        <div class="pdfx-form-grid">
          <div class="pdfx-tool-stage">
            <div class="pdfx-tool-hd">
              <div>
                <div class="pdfx-tool-title" style="font-size:15.5px;">🖼️ Embedded Image Extractor</div>
                <div class="pdfx-tool-sub">Extract figures &amp; diagrams from the active PDF with resolution badges.</div>
              </div>
              <div class="pdfx-rgroup">
                <button type="button" class="pdfx-tbtn is-primary" onclick="PdfPhase2Ui.runExtractImages()" ${doc ? "" : "disabled"}>🔍 Scan Images</button>
                ${O.extractedImages.length ? `<button type="button" class="pdfx-tbtn is-teal" onclick="PdfOcrEngine.downloadExtractedImagesZip(true)">📦 Download Selected (.zip)</button>` : ""}
              </div>
            </div>
            ${O.extractedImages.length ? `
              <div class="pdfx-asset-gallery">
                ${O.extractedImages.map((im, idx) => `
                  <div class="pdfx-asset-card">
                    <img src="${im.dataUrl}" alt="${_esc(im.filename)}" />
                    <div style="display:flex;justify-content:space-between;align-items:center;">
                      <label style="font-size:11px;font-weight:700;display:inline-flex;align-items:center;gap:4px;">
                        <input type="checkbox" ${im.selected ? "checked" : ""} onchange="PdfOcrEngine.STATE.extractedImages[${idx}].selected=this.checked" /> p.${im.pageNum}
                      </label>
                      <span class="pdfx-res-badge">${im.width}×${im.height}</span>
                    </div>
                    <button type="button" class="pdfx-tbtn" style="height:24px;font-size:11px;" onclick="PdfPhase2Ui.downloadSingleAssetImg(${idx})">⬇️ Save PNG</button>
                  </div>
                `).join("")}
              </div>
            ` : `<div style="font-size:12px;color:var(--text-muted);text-align:center;padding:14px;">${doc ? "Click <strong>🔍 Scan Images</strong> to extract all figures from " + _esc(doc.name) : "Open a PDF first to extract embedded images."}</div>`}
          </div>

          <div class="pdfx-tool-stage">
            <div class="pdfx-tool-hd">
              <div>
                <div class="pdfx-tool-title" style="font-size:15.5px;">🔗 Links, DOIs &amp; arXiv Extractor</div>
                <div class="pdfx-tool-sub">Harvest all clickable URLs, DOIs, and arXiv IDs found in the PDF.</div>
              </div>
              <div class="pdfx-rgroup">
                <button type="button" class="pdfx-tbtn is-primary" onclick="PdfPhase2Ui.runExtractLinks()" ${doc ? "" : "disabled"}>🔍 Scan Links &amp; DOIs</button>
                ${O.extractedLinks.length ? `<button type="button" class="pdfx-tbtn" onclick="PdfPhase2Ui.copyAllLinks()">📋 Copy All</button>` : ""}
              </div>
            </div>
            ${O.extractedLinks.length ? `
              <div class="pdfx-table-preview-wrap">
                <table class="pdfx-preview-table">
                  <thead><tr><th>Type</th><th>Page</th><th>Link / Identifier</th><th>Copy</th></tr></thead>
                  <tbody>
                    ${O.extractedLinks.map((lk, i) => `
                      <tr>
                        <td><span class="pdfx-res-badge">${_esc(lk.kind)}</span></td>
                        <td>p.${lk.pageNum}</td>
                        <td style="word-break:break-all;"><a href="${_esc(lk.href)}" target="_blank" rel="noopener noreferrer">${_esc(lk.value)}</a></td>
                        <td><button type="button" class="pdfx-org-mini" onclick="navigator.clipboard?.writeText('${_esc(lk.value)}');showToast('Copied!','success')">📋</button></td>
                      </tr>
                    `).join("")}
                  </tbody>
                </table>
              </div>
            ` : `<div style="font-size:12px;color:var(--text-muted);text-align:center;padding:14px;">${doc ? "Click <strong>🔍 Scan Links &amp; DOIs</strong> to harvest references &amp; URLs." : "Open a PDF first to extract links and DOIs."}</div>`}
          </div>
        </div>
      </div>
    `;
  }

  // ---------- Action Handlers ----------
  function _getPagesFromRange(inputId, doc) {
    const raw = document.getElementById(inputId)?.value?.trim();
    if (!raw) return Array.from({ length: doc.pageCount }, (_, i) => i + 1);
    const parsed = _tb().parsePageRanges(raw, doc.pageCount);
    return parsed.length ? parsed : Array.from({ length: doc.pageCount }, (_, i) => i + 1);
  }

  global.PdfPhase2Ui = {
    renderConverterTab,
    renderOcrTab,
    setDirection: (d) => { _conv().STATE.direction = d; global.PdfExtensionStudio.renderAll(); },
    setPdfTarget: (t) => { _conv().STATE.pdfTarget = t; global.PdfExtensionStudio.renderAll(); },
    setOtherSource: (s) => { _conv().STATE.otherSource = s; global.PdfExtensionStudio.renderAll(); },
    handleBatchAdd: (ev) => { _conv().addToBatchQueue(ev.target.files); ev.target.value = ""; global.PdfExtensionStudio.renderAll(); },
    clearBatchQueue: () => { _conv().STATE.queue = []; global.PdfExtensionStudio.renderAll(); },
    downloadQueueItem: (i) => { const q = _conv().STATE.queue[i]; if (q?.resultBlob) _core().downloadBlob(q.resultBlob, q.resultName); },
    runBatchQueue: async () => {
      const C = _conv().STATE;
      await _conv().runBatchPdfQueue(C.pdfTarget, { mode: "flow", dpi: 200, format: "png" }, () => global.PdfExtensionStudio.renderAll());
      _toast("✓ Batch conversion queue finished!", "success");
    },
    runActivePdfToDocx: async () => {
      const doc = _core().getActiveDoc();
      if (!doc) return;
      const mode = document.getElementById("pdfx-docx-mode")?.value || "flow";
      const dpi = Number(document.getElementById("pdfx-docx-dpi")?.value) || 250;
      const pages = _getPagesFromRange("pdfx-docx-range", doc);
      const opts = {
        mode,
        dpi,
        pages,
        preserveColumns: document.getElementById("pdfx-docx-cols")?.checked !== false,
        preserveBoxes: document.getElementById("pdfx-docx-boxes")?.checked !== false,
        preserveHeadersFooters: document.getElementById("pdfx-docx-hf")?.checked !== false,
        includeFigures: document.getElementById("pdfx-docx-figs")?.checked !== false,
        preserveMargins: document.getElementById("pdfx-docx-margins")?.checked !== false
      };
      _toast("⏳ Generating high-fidelity Word (.docx) document...", "info");
      const res = await _conv().convertPdfToDocx(doc.pdfDoc, doc.name, opts);
      _core().downloadBlob(res.blob, res.filename);
      _toast(`✓ Downloaded ${res.filename} (${_core().formatBytes(res.blob.size)})`, "success");
    },
    scanTablesPreview: async () => {
      const doc = _core().getActiveDoc();
      if (!doc) return;
      const tbls = await _conv().detectPdfTables(doc.pdfDoc);
      _toast(`✓ Detected ${tbls.length} table(s) across ${doc.pageCount} page(s)`, "success");
      global.PdfExtensionStudio.renderAll();
    },
    updateTableCell: (r, c, val) => {
      const tp = _conv().STATE.tablePreview;
      const t = tp.pages[tp.selectedTableIdx];
      if (t && t.rows[r]) t.rows[r][c] = String(val || "").trim();
    },
    mergeLastTwoTableCols: () => {
      const tp = _conv().STATE.tablePreview;
      const t = tp.pages[tp.selectedTableIdx];
      if (!t || !t.rows.length || t.rows[0].length < 3) return;
      t.rows.forEach(r => {
        const last = r.pop();
        r[r.length - 1] = [r[r.length - 1], last].filter(Boolean).join(" ");
      });
      global.PdfExtensionStudio.renderAll();
    },
    runActivePdfToExcel: async (fmt) => {
      const doc = _core().getActiveDoc();
      if (!doc) return;
      _toast(`⏳ Building genuine .${fmt} spreadsheet...`, "info");
      const res = await _conv().convertPdfToExcelOrCsv(doc.pdfDoc, doc.name, fmt, { useExistingPreview: true });
      _core().downloadBlob(res.blob, res.filename);
      _toast(`✓ Exported ${res.tableCount} table(s) → ${res.filename}`, "success");
    },
    runActivePdfToPptx: async () => {
      const doc = _core().getActiveDoc();
      if (!doc) return;
      const mode = document.getElementById("pdfx-pptx-mode")?.value || "image";
      const aspect = document.getElementById("pdfx-pptx-ratio")?.value || "16:9";
      const pages = _getPagesFromRange("pdfx-pptx-range", doc);
      _toast("⏳ Generating PowerPoint (.pptx) deck...", "info");
      const res = await _conv().convertPdfToPptx(doc.pdfDoc, doc.name, { mode, aspect, pages });
      _core().downloadBlob(res.blob, res.filename);
      _toast(`✓ Downloaded ${res.filename}`, "success");
    },
    runActivePdfToImages: async () => {
      const doc = _core().getActiveDoc();
      if (!doc) return;
      const format = document.getElementById("pdfx-img-fmt")?.value || "png";
      const dpi = Number(document.getElementById("pdfx-img-dpi")?.value) || 300;
      const quality = (Number(document.getElementById("pdfx-img-qual")?.value) || 92) / 100;
      const transparent = Boolean(document.getElementById("pdfx-img-trans")?.checked);
      const pages = _getPagesFromRange("pdfx-img-range", doc);
      _toast(`⏳ Rendering ${pages.length} page(s) at ${dpi} DPI...`, "info");
      const res = await _conv().convertPdfToImages(doc.pdfDoc, doc.name, { format, dpi, quality, transparent, pages });
      _core().downloadBlob(res.blob, res.filename);
      _toast(`✓ Downloaded ${res.filename}`, "success");
    },
    runActivePdfToMarkup: async (fmt) => {
      const doc = _core().getActiveDoc();
      if (!doc) return;
      const res = await _conv().convertPdfToMarkup(doc.pdfDoc, doc.name, fmt);
      _core().downloadBlob(res.blob, res.filename);
      _toast(`✓ Exported ${res.filename}`, "success");
    },
    setOtherDocxFile: (ev) => { _otherDocxFile = ev.target.files?.[0] || null; global.PdfExtensionStudio.renderAll(); },
    runDocxToPdf: async (openInReader) => {
      if (!_otherDocxFile) return;
      const pageSize = document.getElementById("pdfx-d2p-size")?.value || "a4";
      const marginPt = Number(document.getElementById("pdfx-d2p-margin")?.value) || 40;
      _toast("⏳ Converting Word (.docx) to PDF...", "info");
      const res = await _conv().convertDocxToPdf(_otherDocxFile, _otherDocxFile.name, { pageSize, marginPt });
      if (openInReader) {
        await _core().openFromBytes(res.bytes, res.filename);
        global.PdfExtensionStudio.switchSubTab("reader");
      } else {
        _core().downloadBlob(res.blob, res.filename);
      }
      _toast(`✓ Created ${res.filename}`, "success");
    },
    handleImgToPdfAdd: async (ev) => { await _conv().addImagesToList(ev.target.files, "imgToPdfList"); ev.target.value = ""; global.PdfExtensionStudio.renderAll(); },
    reorderImgToPdf: (f, t) => { const a = _conv().STATE.imgToPdfList; if (f >= 0 && f !== t) { const [m] = a.splice(f, 1); a.splice(t, 0, m); global.PdfExtensionStudio.renderAll(); } },
    removeImgToPdf: (i) => { _conv().STATE.imgToPdfList.splice(i, 1); global.PdfExtensionStudio.renderAll(); },
    runImagesToPdf: async (openInReader) => {
      const pageSize = document.getElementById("pdfx-i2p-size")?.value || "a4";
      const orientation = document.getElementById("pdfx-i2p-orient")?.value || "auto";
      const margin = Number(document.getElementById("pdfx-i2p-margin")?.value) || 24;
      const res = await _conv().convertImagesToPdf(_conv().STATE.imgToPdfList, { pageSize, orientation, margin });
      if (openInReader) {
        await _core().openFromBytes(res.bytes, res.filename);
        global.PdfExtensionStudio.switchSubTab("reader");
      } else {
        _core().downloadBlob(res.blob, res.filename);
      }
      _toast(`✓ Combined images into ${res.filename}`, "success");
    },
    setMdDraft: (v) => { _mdDraftText = v; },
    resetSampleMd: () => { _mdDraftText = SAMPLE_MD_KATEX; global.PdfExtensionStudio.renderAll(); },
    loadMarkupFile: async (ev) => { const f = ev.target.files?.[0]; if (f) { _mdDraftText = await f.text(); global.PdfExtensionStudio.renderAll(); } },
    runMarkupToPdf: async (openInReader) => {
      const kind = document.getElementById("pdfx-m2p-kind")?.value || "md";
      const txt = document.getElementById("pdfx-m2p-ta")?.value || _mdDraftText;
      _toast("⏳ Rendering document with KaTeX math to PDF...", "info");
      const res = await _conv().convertMarkupToPdf(txt, kind, "Document");
      if (openInReader) {
        await _core().openFromBytes(res.bytes, res.filename);
        global.PdfExtensionStudio.switchSubTab("reader");
      } else {
        _core().downloadBlob(res.blob, res.filename);
      }
      _toast(`✓ Created ${res.filename}`, "success");
    },
    setOtherSheetFile: (ev) => { _otherSheetFile = ev.target.files?.[0] || null; global.PdfExtensionStudio.renderAll(); },
    runSheetToPdf: async (openInReader) => {
      if (!_otherSheetFile) return;
      const orientation = document.getElementById("pdfx-s2p-orient")?.value || "landscape";
      const res = await _conv().convertSpreadsheetToPdf(_otherSheetFile, _otherSheetFile.name, { orientation });
      if (openInReader) {
        await _core().openFromBytes(res.bytes, res.filename);
        global.PdfExtensionStudio.switchSubTab("reader");
      } else {
        _core().downloadBlob(res.blob, res.filename);
      }
      _toast(`✓ Created ${res.filename}`, "success");
    },
    setCrossDocFile: (ev) => { _crossDocFile = ev.target.files?.[0] || null; global.PdfExtensionStudio.renderAll(); },
    runCrossConvert: async () => {
      if (!_crossDocFile) return;
      const tgt = document.getElementById("pdfx-cross-tgt")?.value || "md";
      try {
        const res = await _conv().crossConvertDocument(_crossDocFile, tgt);
        _core().downloadBlob(res.blob, res.filename);
        _toast(`✓ Converted → ${res.filename}`, "success");
      } catch (e) { _toast(e.message, "error"); }
    },
    handleImgResizeAdd: async (ev) => { await _conv().addImagesToList(ev.target.files, "imgResizeList"); ev.target.value = ""; global.PdfExtensionStudio.renderAll(); },
    runBatchImgResize: async () => {
      const res = await _conv().batchConvertImages(_conv().STATE.imgResizeList, {
        format: document.getElementById("pdfx-ir-fmt")?.value || "webp",
        quality: (Number(document.getElementById("pdfx-ir-qual")?.value) || 88) / 100,
        width: Number(document.getElementById("pdfx-ir-w")?.value) || 0,
        height: Number(document.getElementById("pdfx-ir-h")?.value) || 0,
        lockAspect: Boolean(document.getElementById("pdfx-ir-lock")?.checked)
      });
      _core().downloadBlob(res.blob, res.filename);
      _toast(`✓ Exported ${res.filename}`, "success");
    },
    // OCR & Asset Extractor Handlers
    setOcrUpload: (ev) => { _ocrUploadFile = ev.target.files?.[0] || null; _ocr().STATE.uploadedFile = _ocrUploadFile; },
    runLocalOcr: async () => {
      const O = _ocr().STATE;
      const onProgress = (pct, msg) => {
        const box = document.getElementById("pdfx-ocr-progress-box");
        const st = document.getElementById("pdfx-ocr-status");
        const pc = document.getElementById("pdfx-ocr-pct");
        const fl = document.getElementById("pdfx-ocr-fill");
        if (box) box.style.display = "block";
        if (st) st.textContent = msg;
        if (pc) pc.textContent = `${pct}%`;
        if (fl) fl.style.width = `${pct}%`;
      };
      try {
        if (O.sourceKind === "uploaded-file") {
          if (!_ocrUploadFile) { _toast("Upload a scanned image or PDF first.", "warn"); return; }
          if (/\.pdf$/i.test(_ocrUploadFile.name)) {
            const pdfjs = _core().ensurePdfJsWorker();
            const pdfDoc = await pdfjs.getDocument({ data: new Uint8Array(await _ocrUploadFile.arrayBuffer()) }).promise;
            await _ocr().runOcrOnPdf(pdfDoc, { lang: O.lang, sourceName: _ocrUploadFile.name, onProgress });
            try { pdfDoc.destroy(); } catch (_) {}
          } else {
            await _ocr().runOcrOnImageFile(_ocrUploadFile, { lang: O.lang, onProgress });
          }
        } else {
          const doc = _core().getActiveDoc();
          if (!doc) { _toast("Open a PDF first (or switch OCR Source to Upload).", "warn"); return; }
          const pages = _tb().parsePageRanges(O.pageRange || "1", doc.pageCount);
          await _ocr().runOcrOnPdf(doc.pdfDoc, { lang: O.lang, pages: pages.length ? pages : [1], sourceName: doc.name, onProgress });
        }
        global.PdfExtensionStudio.renderAll();
      } catch (e) {
        _toast(`OCR Error: ${e.message}`, "error");
      }
    },
    copyOcrText: () => {
      const ta = document.getElementById("pdfx-ocr-output-ta");
      if (ta) { navigator.clipboard?.writeText(ta.value); _toast("📋 Copied OCR text to clipboard!", "success"); }
    },
    exportSearchablePdf: async () => {
      const res = await _ocr().buildSearchablePdfFromOcr(true);
      if (res && res.bytes) {
        await _core().openFromBytes(res.bytes, res.filename);
      }
    },
    runExtractImages: async () => {
      const doc = _core().getActiveDoc();
      if (!doc) return;
      const imgs = await _ocr().extractEmbeddedImages(doc.pdfDoc);
      _toast(imgs.length ? `✓ Extracted ${imgs.length} embedded image(s)` : "No raster images detected in this PDF.", imgs.length ? "success" : "info");
      global.PdfExtensionStudio.renderAll();
    },
    downloadSingleAssetImg: (idx) => {
      const im = _ocr().STATE.extractedImages[idx];
      if (im) _core().downloadBlob(new Blob([im.bytes], { type: "image/png" }), im.filename);
    },
    runExtractLinks: async () => {
      const doc = _core().getActiveDoc();
      if (!doc) return;
      const lks = await _ocr().extractLinksAndDois(doc.pdfDoc);
      _toast(lks.length ? `✓ Harvested ${lks.length} link(s) & DOI(s)` : "No links or DOIs found.", lks.length ? "success" : "info");
      global.PdfExtensionStudio.renderAll();
    },
    copyAllLinks: () => {
      const txt = _ocr().STATE.extractedLinks.map(l => `[${l.kind} · p.${l.pageNum}] ${l.value}`).join("\n");
      navigator.clipboard?.writeText(txt);
      _toast("📋 Copied all links & DOIs!", "success");
    }
  };
})(typeof window !== "undefined" ? window : globalThis);
