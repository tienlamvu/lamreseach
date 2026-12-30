// ============================================================================
// PDF Annotator, Stylus/Ink, Signature Studio, Redaction & Real pdf-lib Saver
// Module: pdfAnnotator.js (v427 — Phase 1)
// All coordinates stored normalized [0..1] relative to rendered page dimensions
// so annotations stay 100% crisp at any zoom level and map cleanly to PDF pts.
// ============================================================================

(function (global) {
  "use strict";

  const SIG_LS_KEY = "pdf_studio_signatures_v1";
  const CUSTOM_STAMPS_LS_KEY = "pdf_studio_custom_stamps_v1";

  const HIGHLIGHT_COLORS = [
    { id: "yellow", hex: "#fde047", label: "Amber Yellow" },
    { id: "green",  hex: "#86efac", label: "Mint Green" },
    { id: "sky",    hex: "#7dd3fc", label: "Sky Blue" },
    { id: "pink",   hex: "#f9a8d4", label: "Rose Pink" },
    { id: "orange", hex: "#fdba74", label: "Terracotta" },
    { id: "violet", hex: "#d8b4fe", label: "Lavender" }
  ];

  const BUILTIN_STAMPS = [
    { id: "reviewed",     text: "REVIEWED",       color: "#0f766e" },
    { id: "approved",     text: "APPROVED",       color: "#15803d" },
    { id: "draft",        text: "DRAFT",          color: "#b45309" },
    { id: "confidential", text: "CONFIDENTIAL",   color: "#b91c1c" },
    { id: "revision",     text: "NEEDS REVISION", color: "#c2410c" },
    { id: "date",         text: "DATE",           color: "#1d4ed8", dynamicDate: true }
  ];

  const TOOL_STATE = {
    tool: "select", // select | highlight | underline | strike | squiggly | note | ink | ink-hl | eraser | rect | ellipse | line | arrow | callout | textbox | signature | stamp | redact
    color: "#fde047",
    strokeColor: "#b45309",
    fillOpacity: 0.14,
    strokeWidth: 2.5,
    inkOpacity: 0.95,
    fontSize: 13,
    fontFamily: "Helvetica",
    fontBold: false,
    fontItalic: false,
    activeStampId: "reviewed",
    activeSignatureId: null,
    selectedAnnotId: null,
    selectedPage: null
  };

  let _annotSeq = 1;

  function _hexToRgbNorm(hex) {
    const clean = String(hex || "#000000").replace("#", "");
    const full = clean.length === 3 ? clean.split("").map(c => c + c).join("") : clean.padEnd(6, "0");
    const n = parseInt(full.slice(0, 6), 16) || 0;
    return {
      r: ((n >> 16) & 255) / 255,
      g: ((n >> 8) & 255) / 255,
      b: (n & 255) / 255
    };
  }

  function _esc(s) {
    return String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  function _toast(msg, type = "info") {
    if (typeof global.showToast === "function") global.showToast(msg, type);
  }

  // ---------- Saved Signatures & Custom Stamps (localStorage) ----------
  function loadSignatures() {
    try {
      const arr = JSON.parse(localStorage.getItem(SIG_LS_KEY) || "[]");
      return Array.isArray(arr) ? arr : [];
    } catch (_) { return []; }
  }

  function saveSignatures(list) {
    try { localStorage.setItem(SIG_LS_KEY, JSON.stringify((list || []).slice(0, 12))); } catch (_) {}
  }

  function addSignature(dataUrl, label = "Signature") {
    const list = loadSignatures();
    const item = { id: `sig_${Date.now().toString(36)}`, label, dataUrl, createdAt: new Date().toISOString() };
    list.unshift(item);
    saveSignatures(list);
    TOOL_STATE.activeSignatureId = item.id;
    return item;
  }

  function deleteSignature(sigId) {
    const list = loadSignatures().filter(s => s.id !== sigId);
    saveSignatures(list);
    if (TOOL_STATE.activeSignatureId === sigId) TOOL_STATE.activeSignatureId = list[0]?.id || null;
  }

  function loadCustomStamps() {
    try {
      const arr = JSON.parse(localStorage.getItem(CUSTOM_STAMPS_LS_KEY) || "[]");
      return Array.isArray(arr) ? arr : [];
    } catch (_) { return []; }
  }

  function addCustomStamp(text, color = "#b45309") {
    const list = loadCustomStamps();
    const st = { id: `cst_${Date.now().toString(36)}`, text: String(text || "STAMP").trim().slice(0, 36), color };
    list.unshift(st);
    try { localStorage.setItem(CUSTOM_STAMPS_LS_KEY, JSON.stringify(list.slice(0, 12))); } catch (_) {}
    TOOL_STATE.activeStampId = st.id;
    return st;
  }

  function getAllStamps() {
    const today = new Date().toISOString().slice(0, 10);
    return [
      ...BUILTIN_STAMPS.map(s => s.dynamicDate ? { ...s, text: `REVIEWED · ${today}` } : s),
      ...loadCustomStamps()
    ];
  }

  // ---------- Undo / Redo Snapshot Stack ----------
  function pushUndoSnapshot(doc) {
    if (!doc) return;
    const snap = JSON.stringify(doc.annotations || {});
    doc.undoStack.push(snap);
    if (doc.undoStack.length > 45) doc.undoStack.shift();
    doc.redoStack = [];
  }

  function undo(doc) {
    if (!doc || !doc.undoStack.length) return false;
    doc.redoStack.push(JSON.stringify(doc.annotations || {}));
    doc.annotations = JSON.parse(doc.undoStack.pop());
    TOOL_STATE.selectedAnnotId = null;
    _notifyChanged();
    return true;
  }

  function redo(doc) {
    if (!doc || !doc.redoStack.length) return false;
    doc.undoStack.push(JSON.stringify(doc.annotations || {}));
    doc.annotations = JSON.parse(doc.redoStack.pop());
    TOOL_STATE.selectedAnnotId = null;
    _notifyChanged();
    return true;
  }

  function addAnnotation(doc, pageNum, annot) {
    if (!doc) return null;
    pushUndoSnapshot(doc);
    if (!doc.annotations[pageNum]) doc.annotations[pageNum] = [];
    const obj = {
      id: `an_${_annotSeq++}_${Date.now().toString(36)}`,
      page: pageNum,
      createdAt: new Date().toISOString(),
      ...annot
    };
    doc.annotations[pageNum].push(obj);
    _notifyChanged(pageNum);
    return obj;
  }

  function deleteAnnotation(doc, pageNum, annotId) {
    if (!doc || !doc.annotations[pageNum]) return false;
    const idx = doc.annotations[pageNum].findIndex(a => a.id === annotId);
    if (idx < 0) return false;
    pushUndoSnapshot(doc);
    doc.annotations[pageNum].splice(idx, 1);
    if (TOOL_STATE.selectedAnnotId === annotId) TOOL_STATE.selectedAnnotId = null;
    _notifyChanged(pageNum);
    return true;
  }

  function listAllAnnotations(doc) {
    if (!doc || !doc.annotations) return [];
    const out = [];
    Object.keys(doc.annotations)
      .map(Number)
      .sort((a, b) => a - b)
      .forEach(p => {
        (doc.annotations[p] || []).forEach(a => out.push({ ...a, page: p }));
      });
    return out;
  }

  function _notifyChanged(pageNum = null) {
    if (global.PdfExtensionStudio && typeof global.PdfExtensionStudio.onAnnotationsUpdated === "function") {
      global.PdfExtensionStudio.onAnnotationsUpdated(pageNum);
    }
  }

  // ---------- Text Selection Markup (Highlight / Underline / Strike / Squiggly) ----------
  function applyMarkupToSelection(doc, kind = "highlight") {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || !sel.rangeCount) return null;
    const range = sel.getRangeAt(0);
    const quote = sel.toString().replace(/\s+/g, " ").trim();
    if (!quote) return null;

    // Locate parent .pdfx-page-wrap
    let node = range.commonAncestorContainer;
    if (node.nodeType === 3) node = node.parentElement;
    const frameEl = node ? node.closest(".pdfx-page-wrap") : null;
    if (!frameEl) return null;

    const pageNum = Number(frameEl.dataset.page) || doc.page;
    const fRect = frameEl.getBoundingClientRect();
    if (!fRect.width || !fRect.height) return null;

    const rawRects = Array.from(range.getClientRects()).filter(r => r.width > 2 && r.height > 2);
    if (!rawRects.length) return null;

    const rects = rawRects.map(r => ({
      x: Math.max(0, (r.left - fRect.left) / fRect.width),
      y: Math.max(0, (r.top - fRect.top) / fRect.height),
      w: Math.min(1, r.width / fRect.width),
      h: Math.min(1, r.height / fRect.height)
    }));

    const color = kind === "highlight" ? TOOL_STATE.color : TOOL_STATE.strokeColor;
    const created = addAnnotation(doc, pageNum, {
      type: kind,
      color,
      quote,
      comment: "",
      rects
    });
    sel.removeAllRanges();
    _toast(`✓ Added ${kind} on page ${pageNum}`, "success");
    return created;
  }

  // ---------- Export Reading Notes (.md / .csv / .json) ----------
  function exportReadingNotes(doc, format = "md") {
    if (!doc) return;
    const all = listAllAnnotations(doc).filter(a =>
      ["highlight", "underline", "strike", "squiggly", "note", "textbox", "callout"].includes(a.type)
    );
    if (!all.length) {
      _toast("No highlights or notes to export yet. Highlight text or place sticky notes first.", "warn");
      return;
    }
    const baseName = doc.name.replace(/\.pdf$/i, "");
    if (format === "json") {
      const payload = {
        document: doc.name,
        exportedAt: new Date().toISOString(),
        totalItems: all.length,
        notes: all.map((a, i) => ({
          index: i + 1, page: a.page, type: a.type, color: a.color || "",
          quote: a.quote || "", comment: a.comment || a.text || "", createdAt: a.createdAt
        }))
      };
      global.PdfReaderCore.downloadBlob(new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" }), `${baseName}_reading_notes.json`);
    } else if (format === "csv") {
      const escCsv = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
      const lines = ["Index,Page,Type,Color,Quote,Comment,Timestamp"];
      all.forEach((a, i) => {
        lines.push([i + 1, a.page, a.type, a.color || "", a.quote || "", a.comment || a.text || "", a.createdAt || ""].map(escCsv).join(","));
      });
      global.PdfReaderCore.downloadBlob(new Blob(["\uFEFF" + lines.join("\n")], { type: "text/csv;charset=utf-8" }), `${baseName}_reading_notes.csv`);
    } else {
      const md = [
        `# Reading Notes — ${doc.name}`,
        `> Exported ${new Date().toLocaleString()} · ${all.length} annotations`,
        ""
      ];
      all.forEach((a, i) => {
        md.push(`## ${i + 1}. Page ${a.page} · ${a.type.charAt(0).toUpperCase() + a.type.slice(1)}`);
        if (a.quote) md.push(`> "${a.quote}"`);
        if (a.comment || a.text) md.push(`\n**Note:** ${a.comment || a.text}`);
        md.push("");
      });
      global.PdfReaderCore.downloadBlob(new Blob([md.join("\n")], { type: "text/markdown;charset=utf-8" }), `${baseName}_reading_notes.md`);
    }
    _toast(`✓ Exported ${all.length} reading note(s) as .${format}`, "success");
  }

  // ---------- Render SVG + Interactive Overlay Layer on Every Rendered Page ----------
  function renderPageOverlay(doc, pageNum, frameEl, opts = {}) {
    if (!doc || !frameEl) return;
    const cssW = Number(frameEl.dataset.cssW) || frameEl.clientWidth || 600;
    const cssH = Number(frameEl.dataset.cssH) || frameEl.clientHeight || 800;

    let svg = frameEl.querySelector(".pdfx-annot-svg");
    if (!svg) {
      svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.setAttribute("class", "pdfx-annot-svg");
      frameEl.appendChild(svg);
    }
    svg.setAttribute("viewBox", `0 0 ${cssW} ${cssH}`);
    svg.innerHTML = "";

    let overlay = frameEl.querySelector(".pdfx-annot-overlay");
    if (!overlay) {
      overlay = document.createElement("div");
      overlay.className = "pdfx-annot-overlay";
      frameEl.appendChild(overlay);
    }
    overlay.innerHTML = "";

    const isDrawTool = !opts.readOnly && ["ink", "ink-hl", "rect", "ellipse", "line", "arrow", "callout", "redact", "note", "textbox", "signature", "stamp"].includes(TOOL_STATE.tool);
    const isEraser = !opts.readOnly && TOOL_STATE.tool === "eraser";
    overlay.classList.toggle("is-drawing", isDrawTool);
    overlay.classList.toggle("is-eraser", isEraser);

    // Arrowhead marker defs
    const defs = document.createElementNS("http://www.w3.org/2000/svg", "defs");
    defs.innerHTML = `<marker id="pdfx-arrow-${pageNum}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M 0 1 L 10 5 L 0 9 z" fill="context-stroke"/></marker>`;
    svg.appendChild(defs);

    const list = (doc.annotations && doc.annotations[pageNum]) || [];
    let noteCounter = 0;

    for (const a of list) {
      if (a.type === "highlight" || a.type === "underline" || a.type === "strike" || a.type === "squiggly") {
        const g = document.createElementNS("http://www.w3.org/2000/svg", "g");
        g.setAttribute("data-annot-id", a.id);
        g.style.pointerEvents = "auto";
        g.style.cursor = "pointer";
        g.addEventListener("click", (ev) => {
          if (opts.readOnly) return;
          ev.stopPropagation();
          if (TOOL_STATE.tool === "eraser") { deleteAnnotation(doc, pageNum, a.id); return; }
          if (global.PdfExtensionStudio && typeof global.PdfExtensionStudio.openCommentPopover === "function") {
            global.PdfExtensionStudio.openCommentPopover(doc, pageNum, a, ev.clientX, ev.clientY);
          }
        });
        g.addEventListener("contextmenu", (ev) => {
          if (opts.readOnly) return;
          ev.preventDefault();
          ev.stopPropagation();
          if (global.PdfExtensionStudio && typeof global.PdfExtensionStudio.openContextMenu === "function") {
            global.PdfExtensionStudio.openContextMenu(ev, pageNum, { annot: a });
          }
        });
        for (const r of (a.rects || [])) {
          const rx = r.x * cssW, ry = r.y * cssH, rw = r.w * cssW, rh = r.h * cssH;
          if (a.type === "highlight") {
            const rect = document.createElementNS("http://www.w3.org/2000/svg", "rect");
            rect.setAttribute("x", rx); rect.setAttribute("y", ry);
            rect.setAttribute("width", rw); rect.setAttribute("height", rh);
            rect.setAttribute("fill", a.color || "#fde047");
            rect.setAttribute("fill-opacity", "0.42");
            rect.setAttribute("rx", "2");
            g.appendChild(rect);
          } else if (a.type === "underline") {
            const ln = document.createElementNS("http://www.w3.org/2000/svg", "line");
            ln.setAttribute("x1", rx); ln.setAttribute("y1", ry + rh);
            ln.setAttribute("x2", rx + rw); ln.setAttribute("y2", ry + rh);
            ln.setAttribute("stroke", a.color || "#b45309"); ln.setAttribute("stroke-width", "2");
            g.appendChild(ln);
          } else if (a.type === "strike") {
            const ln = document.createElementNS("http://www.w3.org/2000/svg", "line");
            ln.setAttribute("x1", rx); ln.setAttribute("y1", ry + rh * 0.52);
            ln.setAttribute("x2", rx + rw); ln.setAttribute("y2", ry + rh * 0.52);
            ln.setAttribute("stroke", a.color || "#dc2626"); ln.setAttribute("stroke-width", "2");
            g.appendChild(ln);
          } else if (a.type === "squiggly") {
            let d = `M ${rx} ${ry + rh}`;
            const step = 4;
            for (let x = rx; x < rx + rw; x += step) {
              d += ` Q ${x + step / 2} ${ry + rh + ((Math.round(x / step) % 2 === 0) ? -2.4 : 2.4)} ${Math.min(rx + rw, x + step)} ${ry + rh}`;
            }
            const p = document.createElementNS("http://www.w3.org/2000/svg", "path");
            p.setAttribute("d", d); p.setAttribute("fill", "none");
            p.setAttribute("stroke", a.color || "#dc2626"); p.setAttribute("stroke-width", "1.6");
            g.appendChild(p);
          }
        }
        svg.appendChild(g);
      } else if (a.type === "ink" || a.type === "ink-hl") {
        const pts = a.points || [];
        if (pts.length >= 2) {
          let d = `M ${(pts[0].x * cssW).toFixed(1)} ${(pts[0].y * cssH).toFixed(1)}`;
          for (let i = 1; i < pts.length; i++) {
            const mx = ((pts[i - 1].x + pts[i].x) * 0.5 * cssW).toFixed(1);
            const my = ((pts[i - 1].y + pts[i].y) * 0.5 * cssH).toFixed(1);
            d += ` Q ${(pts[i - 1].x * cssW).toFixed(1)} ${(pts[i - 1].y * cssH).toFixed(1)} ${mx} ${my}`;
          }
          const last = pts[pts.length - 1];
          d += ` L ${(last.x * cssW).toFixed(1)} ${(last.y * cssH).toFixed(1)}`;
          const p = document.createElementNS("http://www.w3.org/2000/svg", "path");
          p.setAttribute("d", d);
          p.setAttribute("fill", "none");
          p.setAttribute("stroke", a.color || "#b45309");
          p.setAttribute("stroke-width", String(a.strokeWidth || 2.5));
          p.setAttribute("stroke-linecap", "round");
          p.setAttribute("stroke-linejoin", "round");
          p.setAttribute("stroke-opacity", String(a.opacity ?? (a.type === "ink-hl" ? 0.38 : 0.95)));
          svg.appendChild(p);
        }
      } else if (a.type === "rect" || a.type === "callout") {
        const rect = document.createElementNS("http://www.w3.org/2000/svg", "rect");
        rect.setAttribute("x", a.x * cssW); rect.setAttribute("y", a.y * cssH);
        rect.setAttribute("width", Math.max(4, a.w * cssW)); rect.setAttribute("height", Math.max(4, a.h * cssH));
        rect.setAttribute("stroke", a.color || "#b45309");
        rect.setAttribute("stroke-width", String(a.strokeWidth || 2));
        rect.setAttribute("fill", a.type === "callout" ? "#fffbeb" : (a.color || "#b45309"));
        rect.setAttribute("fill-opacity", String(a.type === "callout" ? 0.92 : (a.fillOpacity ?? 0.12)));
        rect.setAttribute("rx", a.type === "callout" ? "6" : "2");
        svg.appendChild(rect);
        if (a.type === "callout" && a.text) {
          const fo = document.createElementNS("http://www.w3.org/2000/svg", "text");
          fo.setAttribute("x", a.x * cssW + 7); fo.setAttribute("y", a.y * cssH + 16);
          fo.setAttribute("font-size", "12"); fo.setAttribute("fill", "#2a1f18");
          fo.textContent = a.text;
          svg.appendChild(fo);
        }
      } else if (a.type === "ellipse") {
        const el = document.createElementNS("http://www.w3.org/2000/svg", "ellipse");
        el.setAttribute("cx", (a.x + a.w / 2) * cssW); el.setAttribute("cy", (a.y + a.h / 2) * cssH);
        el.setAttribute("rx", Math.max(2, (a.w / 2) * cssW)); el.setAttribute("ry", Math.max(2, (a.h / 2) * cssH));
        el.setAttribute("stroke", a.color || "#b45309"); el.setAttribute("stroke-width", String(a.strokeWidth || 2));
        el.setAttribute("fill", a.color || "#b45309"); el.setAttribute("fill-opacity", String(a.fillOpacity ?? 0.12));
        svg.appendChild(el);
      } else if (a.type === "line" || a.type === "arrow") {
        const ln = document.createElementNS("http://www.w3.org/2000/svg", "line");
        ln.setAttribute("x1", a.x1 * cssW); ln.setAttribute("y1", a.y1 * cssH);
        ln.setAttribute("x2", a.x2 * cssW); ln.setAttribute("y2", a.y2 * cssH);
        ln.setAttribute("stroke", a.color || "#b45309"); ln.setAttribute("stroke-width", String(a.strokeWidth || 2.2));
        ln.setAttribute("stroke-linecap", "round");
        if (a.type === "arrow") ln.setAttribute("marker-end", `url(#pdfx-arrow-${pageNum})`);
        svg.appendChild(ln);
      } else if (a.type === "redact") {
        const rect = document.createElementNS("http://www.w3.org/2000/svg", "rect");
        rect.setAttribute("x", a.x * cssW); rect.setAttribute("y", a.y * cssH);
        rect.setAttribute("width", Math.max(6, a.w * cssW)); rect.setAttribute("height", Math.max(6, a.h * cssH));
        rect.setAttribute("fill", "#000000");
        rect.setAttribute("stroke", "#ef4444");
        rect.setAttribute("stroke-width", "1.5");
        rect.setAttribute("stroke-dasharray", "4 2");
        svg.appendChild(rect);
      }

      // Interactive HTML items (Sticky Notes, Text Boxes, Stamps, Signatures, Deletable Redaction/Shape Hitboxes)
      if (!opts.readOnly) {
        const isSel = TOOL_STATE.selectedAnnotId === a.id;
        if (a.type === "note") {
          noteCounter++;
          const pin = document.createElement("button");
          pin.type = "button";
          pin.className = `pdfx-annot-item pdfx-note-pin${isSel ? " is-selected" : ""}`;
          pin.style.left = `${(a.x * 100).toFixed(2)}%`;
          pin.style.top = `${(a.y * 100).toFixed(2)}%`;
          pin.style.background = a.color || "#f59e0b";
          pin.textContent = String(noteCounter);
          pin.title = a.comment || "Click to edit sticky note";
          pin.onclick = (ev) => {
            ev.stopPropagation();
            if (TOOL_STATE.tool === "eraser") { deleteAnnotation(doc, pageNum, a.id); return; }
            if (global.PdfExtensionStudio && typeof global.PdfExtensionStudio.openCommentPopover === "function") {
              global.PdfExtensionStudio.openCommentPopover(doc, pageNum, a, ev.clientX, ev.clientY);
            } else {
              openNoteEditPrompt(doc, pageNum, a);
            }
          };
          pin.oncontextmenu = (ev) => {
            ev.preventDefault();
            ev.stopPropagation();
            if (global.PdfExtensionStudio && typeof global.PdfExtensionStudio.openContextMenu === "function") {
              global.PdfExtensionStudio.openContextMenu(ev, pageNum, { annot: a });
            }
          };
          overlay.appendChild(pin);
        } else if (a.type === "textedit") {
          const pageScale = Number(frameEl.dataset.scale) || doc.zoom || 1;
          const te = global.PdfTextEditor;
          if (a.origRect && !a.transparentBg) {
            const mask = document.createElement("div");
            mask.className = "pdfx-tedit-mask";
            mask.style.left = `${(a.origRect.x * 100).toFixed(3)}%`;
            mask.style.top = `${(a.origRect.y * 100).toFixed(3)}%`;
            mask.style.width = `${(a.origRect.w * 100).toFixed(3)}%`;
            mask.style.height = `${(a.origRect.h * 100).toFixed(3)}%`;
            mask.style.background = a.bgColor || "#ffffff";
            overlay.appendChild(mask);
          }

          const isEditing = te && te.isEditingAnnot(a.id);
          const box = document.createElement("div");
          box.className = `pdfx-annot-item pdfx-tedit-box${isSel ? " is-selected" : ""}${isEditing ? " is-editing" : ""}${a.erased ? " is-erased" : ""}`;
          box.dataset.annotId = a.id;
          box.style.left = `${(a.x * 100).toFixed(3)}%`;
          box.style.top = `${(a.y * 100).toFixed(3)}%`;
          box.style.width = `${(Math.max(a.w || 0.1, 0.04) * 100).toFixed(3)}%`;
          box.style.minHeight = `${(Math.max(a.h || 0.02, 0.016) * 100).toFixed(3)}%`;
          box.style.fontFamily = te ? te.cssFontStack(a.fontFamily) : "Helvetica, Arial, sans-serif";
          box.style.fontSize = `${((Number(a.fontSizePt) || 11) * pageScale).toFixed(2)}px`;
          box.style.fontWeight = a.bold ? "700" : "400";
          box.style.fontStyle = a.italic ? "italic" : "normal";
          box.style.textDecoration = a.underline ? "underline" : "none";
          box.style.textAlign = a.align || "left";
          box.style.lineHeight = String(a.lineHeight || 1.2);
          box.style.color = a.color || "#111827";
          box.style.background = a.transparentBg ? "transparent" : (a.bgColor || "#ffffff");

          if (isEditing) {
            const ta = document.createElement("textarea");
            ta.className = "pdfx-tedit-live-ta";
            ta.dataset.annotId = a.id;
            ta.value = a.text || "";
            ta.rows = Math.max(1, (a.text || "").split("\n").length);
            ta.style.fontFamily = "inherit";
            ta.style.fontSize = "inherit";
            ta.style.fontWeight = "inherit";
            ta.style.fontStyle = "inherit";
            ta.style.textDecoration = "inherit";
            ta.style.textAlign = "inherit";
            ta.style.lineHeight = "inherit";
            ta.style.color = "inherit";
            ta.onkeydown = (ev) => {
              if ((ev.ctrlKey || ev.metaKey) && ev.key === "Enter") {
                ev.preventDefault();
                te.closeInlineEditor(true);
              } else if (ev.key === "Escape") {
                ev.preventDefault();
                te.closeInlineEditor(true);
              }
            };
            ta.oninput = () => {
              if (te && te.autoFitLiveBox) te.autoFitLiveBox(a, frameEl, ta.value, box);
              ta.style.height = "auto";
              ta.style.height = `${ta.scrollHeight}px`;
            };
            box.appendChild(ta);
          } else {
            box.textContent = a.erased ? "" : (a.text || "");
            box.title = a.erased
              ? "Erased original text (double-click to edit or restore)"
              : "Edited PDF text — double-click to edit, drag to move";
            box.ondblclick = (ev) => {
              ev.stopPropagation();
              if (te) te.openInlineEditor(doc, pageNum, a, frameEl);
            };
            box.oncontextmenu = (ev) => {
              ev.preventDefault();
              ev.stopPropagation();
              if (global.PdfExtensionStudio?.openContextMenu) {
                global.PdfExtensionStudio.openContextMenu(ev, pageNum, { annot: a, nx: a.x, ny: a.y });
              }
            };
            box.onpointerdown = (ev) => {
              if (ev.target.classList.contains("pdfx-del-badge") || ev.target.classList.contains("pdfx-resize-handle")) return;
              ev.stopPropagation();
              if (TOOL_STATE.tool === "eraser") { deleteAnnotation(doc, pageNum, a.id); return; }
              if (TOOL_STATE.tool === "edit-text" && ev.detail === 1 && TOOL_STATE.selectedAnnotId === a.id) {
                if (te) te.openInlineEditor(doc, pageNum, a, frameEl);
                return;
              }
              TOOL_STATE.selectedAnnotId = a.id;
              TOOL_STATE.selectedPage = pageNum;
              const startX = ev.clientX, startY = ev.clientY;
              const origX = a.x, origY = a.y;
              let moved = false;
              const onMv = (m) => {
                const dx = (m.clientX - startX) / cssW;
                const dy = (m.clientY - startY) / cssH;
                if (Math.abs(dx) > 0.002 || Math.abs(dy) > 0.002) moved = true;
                a.x = Math.max(0, Math.min(0.95, origX + dx));
                a.y = Math.max(0, Math.min(0.96, origY + dy));
                box.style.left = `${(a.x * 100).toFixed(3)}%`;
                box.style.top = `${(a.y * 100).toFixed(3)}%`;
              };
              const onUp = () => {
                window.removeEventListener("pointermove", onMv);
                window.removeEventListener("pointerup", onUp);
                if (moved) _notifyChanged(pageNum);
                else renderPageOverlay(doc, pageNum, frameEl, opts);
              };
              window.addEventListener("pointermove", onMv);
              window.addEventListener("pointerup", onUp);
            };
            if (isSel) {
              const del = document.createElement("button");
              del.type = "button"; del.className = "pdfx-del-badge"; del.textContent = "×";
              del.title = "Restore original PDF text";
              del.onclick = (ev) => { ev.stopPropagation(); deleteAnnotation(doc, pageNum, a.id); };
              box.appendChild(del);

              const rh = document.createElement("div");
              rh.className = "pdfx-resize-handle";
              rh.title = "Drag to resize text box width";
              rh.onpointerdown = (ev) => {
                ev.stopPropagation();
                const sx = ev.clientX, sy = ev.clientY;
                const ow = a.w || 0.25, oh = a.h || 0.03;
                const onMv = (m) => {
                  a.w = Math.max(0.05, Math.min(0.95, ow + (m.clientX - sx) / cssW));
                  a.h = Math.max(0.015, Math.min(0.6, oh + (m.clientY - sy) / cssH));
                  box.style.width = `${(a.w * 100).toFixed(3)}%`;
                  box.style.minHeight = `${(a.h * 100).toFixed(3)}%`;
                };
                const onUp = () => {
                  window.removeEventListener("pointermove", onMv);
                  window.removeEventListener("pointerup", onUp);
                  _notifyChanged(pageNum);
                };
                window.addEventListener("pointermove", onMv);
                window.addEventListener("pointerup", onUp);
              };
              box.appendChild(rh);
            }
          }
          overlay.appendChild(box);
        } else if (a.type === "textbox" || a.type === "stamp" || a.type === "signature") {
          const box = document.createElement("div");
          box.className = `pdfx-annot-item ${a.type === "textbox" ? "pdfx-textbox-item" : a.type === "stamp" ? "pdfx-stamp-item" : "pdfx-sig-item"}${isSel ? " is-selected" : ""}`;
          box.style.left = `${(a.x * 100).toFixed(2)}%`;
          box.style.top = `${(a.y * 100).toFixed(2)}%`;
          if (a.w) box.style.width = `${(a.w * 100).toFixed(2)}%`;
          if (a.h) box.style.height = `${(a.h * 100).toFixed(2)}%`;

          if (a.type === "textbox") {
            box.style.fontSize = `${a.fontSize || 13}px`;
            box.style.color = a.color || "#111827";
            box.style.fontWeight = a.fontBold ? "700" : "400";
            box.style.fontStyle = a.fontItalic ? "italic" : "normal";
            box.style.background = a.bgColor || "rgba(255, 253, 249, 0.9)";
            box.style.border = "1px solid rgba(180, 83, 9, 0.35)";
            box.textContent = a.text || "Double-click to edit";
            box.ondblclick = (ev) => {
              ev.stopPropagation();
              const next = prompt("Edit text box content:", a.text || "");
              if (next !== null) { pushUndoSnapshot(doc); a.text = next; _notifyChanged(pageNum); }
            };
          } else if (a.type === "stamp") {
            box.style.color = a.color || "#0f766e";
            box.style.fontSize = `${a.fontSize || 14}px`;
            box.textContent = a.text || "REVIEWED";
          } else if (a.type === "signature") {
            const img = document.createElement("img");
            img.src = a.dataUrl;
            img.alt = a.label || "Signature";
            box.appendChild(img);
          }

          // Click select & pointer drag/resize
          box.onpointerdown = (ev) => {
            if (ev.target.classList.contains("pdfx-del-badge") || ev.target.classList.contains("pdfx-resize-handle")) return;
            ev.stopPropagation();
            if (TOOL_STATE.tool === "eraser") { deleteAnnotation(doc, pageNum, a.id); return; }
            TOOL_STATE.selectedAnnotId = a.id;
            TOOL_STATE.selectedPage = pageNum;
            const startX = ev.clientX, startY = ev.clientY;
            const origX = a.x, origY = a.y;
            let moved = false;
            const onMv = (m) => {
              const dx = (m.clientX - startX) / cssW;
              const dy = (m.clientY - startY) / cssH;
              if (Math.abs(dx) > 0.002 || Math.abs(dy) > 0.002) moved = true;
              a.x = Math.max(0, Math.min(0.95, origX + dx));
              a.y = Math.max(0, Math.min(0.95, origY + dy));
              box.style.left = `${(a.x * 100).toFixed(2)}%`;
              box.style.top = `${(a.y * 100).toFixed(2)}%`;
            };
            const onUp = () => {
              window.removeEventListener("pointermove", onMv);
              window.removeEventListener("pointerup", onUp);
              if (moved) _notifyChanged(pageNum);
              else renderPageOverlay(doc, pageNum, frameEl, opts);
            };
            window.addEventListener("pointermove", onMv);
            window.addEventListener("pointerup", onUp);
          };

          if (isSel) {
            const del = document.createElement("button");
            del.type = "button"; del.className = "pdfx-del-badge"; del.textContent = "×";
            del.title = "Delete annotation";
            del.onclick = (ev) => { ev.stopPropagation(); deleteAnnotation(doc, pageNum, a.id); };
            box.appendChild(del);

            if (a.type === "signature" || a.type === "textbox") {
              const rh = document.createElement("div");
              rh.className = "pdfx-resize-handle";
              rh.onpointerdown = (ev) => {
                ev.stopPropagation();
                const sx = ev.clientX, sy = ev.clientY;
                const ow = a.w || 0.22, oh = a.h || 0.08;
                const onMv = (m) => {
                  a.w = Math.max(0.05, Math.min(0.9, ow + (m.clientX - sx) / cssW));
                  a.h = Math.max(0.03, Math.min(0.5, oh + (m.clientY - sy) / cssH));
                  box.style.width = `${(a.w * 100).toFixed(2)}%`;
                  box.style.height = `${(a.h * 100).toFixed(2)}%`;
                };
                const onUp = () => {
                  window.removeEventListener("pointermove", onMv);
                  window.removeEventListener("pointerup", onUp);
                  _notifyChanged(pageNum);
                };
                window.addEventListener("pointermove", onMv);
                window.addEventListener("pointerup", onUp);
              };
              box.appendChild(rh);
            }
          }
          overlay.appendChild(box);
        }
      }
    }

    // Bind drawing / placing / erasing pointer events on overlay
    if (!opts.readOnly) {
      _bindOverlayPointerEvents(doc, pageNum, frameEl, overlay, svg, cssW, cssH);
      if (global.PdfTextEditor && typeof global.PdfTextEditor.renderEditTargetsOnFrame === "function") {
        global.PdfTextEditor.renderEditTargetsOnFrame(doc, pageNum, frameEl);
      }
    }
  }

  function _bindOverlayPointerEvents(doc, pageNum, frameEl, overlay, svg, cssW, cssH) {
    // Text markup auto-trigger on mouseup inside text layer
    const tl = frameEl.querySelector(".pdfx-text-layer");
    if (tl && !tl.dataset.markupBound) {
      tl.dataset.markupBound = "1";
      tl.addEventListener("mouseup", () => {
        if (["highlight", "underline", "strike", "squiggly"].includes(TOOL_STATE.tool)) {
          const curDoc = global.PdfReaderCore.getActiveDoc();
          if (curDoc) applyMarkupToSelection(curDoc, TOOL_STATE.tool);
        }
      });
    }

    overlay.onpointerdown = (ev) => {
      if (ev.target !== overlay) return;
      const tool = TOOL_STATE.tool;
      if (tool === "select") {
        if (TOOL_STATE.selectedAnnotId) {
          TOOL_STATE.selectedAnnotId = null;
          renderPageOverlay(doc, pageNum, frameEl);
        }
        return;
      }

      const rect = overlay.getBoundingClientRect();
      const nx = Math.max(0, Math.min(1, (ev.clientX - rect.left) / rect.width));
      const ny = Math.max(0, Math.min(1, (ev.clientY - rect.top) / rect.height));

      if (tool === "eraser") {
        _eraseNearPoint(doc, pageNum, nx, ny);
        return;
      }

      if (tool === "note") {
        const created = addAnnotation(doc, pageNum, { type: "note", x: nx, y: ny, color: "#f59e0b", comment: "" });
        if (created && global.PdfExtensionStudio && typeof global.PdfExtensionStudio.openCommentPopover === "function") {
          global.PdfExtensionStudio.openCommentPopover(doc, pageNum, created, ev.clientX, ev.clientY);
        }
        return;
      }

      if (tool === "textbox") {
        const txt = prompt("Enter text box content:", "Annotation text");
        if (txt !== null && txt.trim()) {
          addAnnotation(doc, pageNum, {
            type: "textbox", x: nx, y: ny, w: 0.26, h: 0.06,
            text: txt.trim(), color: TOOL_STATE.strokeColor,
            fontSize: TOOL_STATE.fontSize, fontBold: TOOL_STATE.fontBold, fontItalic: TOOL_STATE.fontItalic
          });
        }
        return;
      }

      if (tool === "stamp") {
        const st = getAllStamps().find(s => s.id === TOOL_STATE.activeStampId) || getAllStamps()[0];
        addAnnotation(doc, pageNum, { type: "stamp", x: Math.max(0, nx - 0.08), y: Math.max(0, ny - 0.02), text: st.text, color: st.color, fontSize: 14 });
        return;
      }

      if (tool === "signature") {
        const sigs = loadSignatures();
        const sig = sigs.find(s => s.id === TOOL_STATE.activeSignatureId) || sigs[0];
        if (!sig) {
          if (global.PdfExtensionStudio) global.PdfExtensionStudio.openSignatureModal();
          return;
        }
        addAnnotation(doc, pageNum, { type: "signature", x: Math.max(0, nx - 0.11), y: Math.max(0, ny - 0.04), w: 0.22, h: 0.08, dataUrl: sig.dataUrl, label: sig.label });
        return;
      }

      // Freehand Ink (Mouse / Touch / Pressure-Sensitive Stylus with Palm Rejection awareness)
      if (tool === "ink" || tool === "ink-hl") {
        ev.preventDefault();
        try { overlay.setPointerCapture(ev.pointerId); } catch (_) {}
        const pts = [{ x: nx, y: ny, p: ev.pressure || 0.5 }];
        const livePath = document.createElementNS("http://www.w3.org/2000/svg", "path");
        const isHl = tool === "ink-hl";
        livePath.setAttribute("fill", "none");
        livePath.setAttribute("stroke", isHl ? TOOL_STATE.color : TOOL_STATE.strokeColor);
        livePath.setAttribute("stroke-width", String(isHl ? Math.max(10, TOOL_STATE.strokeWidth * 4) : TOOL_STATE.strokeWidth));
        livePath.setAttribute("stroke-linecap", "round");
        livePath.setAttribute("stroke-linejoin", "round");
        livePath.setAttribute("stroke-opacity", String(isHl ? 0.38 : TOOL_STATE.inkOpacity));
        svg.appendChild(livePath);

        const onMv = (m) => {
          // Basic palm rejection: ignore broad low-precision touch while pen is active
          if (ev.pointerType === "pen" && m.pointerType !== "pen") return;
          const x = Math.max(0, Math.min(1, (m.clientX - rect.left) / rect.width));
          const y = Math.max(0, Math.min(1, (m.clientY - rect.top) / rect.height));
          pts.push({ x, y, p: m.pressure || 0.5 });
          let d = `M ${(pts[0].x * cssW).toFixed(1)} ${(pts[0].y * cssH).toFixed(1)}`;
          for (let i = 1; i < pts.length; i++) d += ` L ${(pts[i].x * cssW).toFixed(1)} ${(pts[i].y * cssH).toFixed(1)}`;
          livePath.setAttribute("d", d);
        };
        const onUp = () => {
          overlay.removeEventListener("pointermove", onMv);
          overlay.removeEventListener("pointerup", onUp);
          livePath.remove();
          if (pts.length >= 2) {
            addAnnotation(doc, pageNum, {
              type: tool,
              points: pts,
              color: isHl ? TOOL_STATE.color : TOOL_STATE.strokeColor,
              strokeWidth: isHl ? Math.max(10, TOOL_STATE.strokeWidth * 4) : TOOL_STATE.strokeWidth,
              opacity: isHl ? 0.38 : TOOL_STATE.inkOpacity
            });
          }
        };
        overlay.addEventListener("pointermove", onMv);
        overlay.addEventListener("pointerup", onUp);
        return;
      }

      // Vector Shapes & True Redaction Drag Box
      if (["rect", "ellipse", "line", "arrow", "callout", "redact"].includes(tool)) {
        ev.preventDefault();
        try { overlay.setPointerCapture(ev.pointerId); } catch (_) {}
        const x0 = nx, y0 = ny;
        let x1 = nx, y1 = ny;
        const preview = document.createElementNS("http://www.w3.org/2000/svg", (tool === "line" || tool === "arrow") ? "line" : tool === "ellipse" ? "ellipse" : "rect");
        preview.setAttribute("stroke", tool === "redact" ? "#ef4444" : TOOL_STATE.strokeColor);
        preview.setAttribute("stroke-width", "2");
        preview.setAttribute("fill", tool === "redact" ? "rgba(0,0,0,0.85)" : "rgba(180,83,9,0.12)");
        svg.appendChild(preview);

        const onMv = (m) => {
          x1 = Math.max(0, Math.min(1, (m.clientX - rect.left) / rect.width));
          y1 = Math.max(0, Math.min(1, (m.clientY - rect.top) / rect.height));
          if (tool === "line" || tool === "arrow") {
            preview.setAttribute("x1", x0 * cssW); preview.setAttribute("y1", y0 * cssH);
            preview.setAttribute("x2", x1 * cssW); preview.setAttribute("y2", y1 * cssH);
          } else if (tool === "ellipse") {
            preview.setAttribute("cx", ((x0 + x1) / 2) * cssW); preview.setAttribute("cy", ((y0 + y1) / 2) * cssH);
            preview.setAttribute("rx", Math.abs(x1 - x0) * cssW / 2); preview.setAttribute("ry", Math.abs(y1 - y0) * cssH / 2);
          } else {
            preview.setAttribute("x", Math.min(x0, x1) * cssW); preview.setAttribute("y", Math.min(y0, y1) * cssH);
            preview.setAttribute("width", Math.abs(x1 - x0) * cssW); preview.setAttribute("height", Math.abs(y1 - y0) * cssH);
          }
        };
        const onUp = () => {
          overlay.removeEventListener("pointermove", onMv);
          overlay.removeEventListener("pointerup", onUp);
          preview.remove();
          if (Math.hypot(x1 - x0, y1 - y0) < 0.012) return;
          if (tool === "line" || tool === "arrow") {
            addAnnotation(doc, pageNum, { type: tool, x1: x0, y1: y0, x2: x1, y2: y1, color: TOOL_STATE.strokeColor, strokeWidth: TOOL_STATE.strokeWidth });
          } else if (tool === "callout") {
            const cText = prompt("Enter callout box text:", "Key observation");
            addAnnotation(doc, pageNum, { type: "callout", x: Math.min(x0, x1), y: Math.min(y0, y1), w: Math.abs(x1 - x0), h: Math.abs(y1 - y0), color: TOOL_STATE.strokeColor, text: cText || "" });
          } else if (tool === "redact") {
            addAnnotation(doc, pageNum, { type: "redact", x: Math.min(x0, x1), y: Math.min(y0, y1), w: Math.abs(x1 - x0), h: Math.abs(y1 - y0) });
            _toast("⚠️ Redaction area marked — on Save, this page will be permanently rasterized so redacted text cannot be copied.", "warn");
          } else {
            addAnnotation(doc, pageNum, { type: tool, x: Math.min(x0, x1), y: Math.min(y0, y1), w: Math.abs(x1 - x0), h: Math.abs(y1 - y0), color: TOOL_STATE.strokeColor, strokeWidth: TOOL_STATE.strokeWidth, fillOpacity: TOOL_STATE.fillOpacity });
          }
        };
        overlay.addEventListener("pointermove", onMv);
        overlay.addEventListener("pointerup", onUp);
      }
    };
  }

  function _eraseNearPoint(doc, pageNum, nx, ny) {
    const list = (doc.annotations && doc.annotations[pageNum]) || [];
    for (let i = list.length - 1; i >= 0; i--) {
      const a = list[i];
      if ((a.type === "ink" || a.type === "ink-hl") && Array.isArray(a.points)) {
        if (a.points.some(p => Math.hypot(p.x - nx, p.y - ny) < 0.03)) {
          deleteAnnotation(doc, pageNum, a.id);
          return;
        }
      } else if (a.rects) {
        if (a.rects.some(r => nx >= r.x - 0.01 && nx <= r.x + r.w + 0.01 && ny >= r.y - 0.01 && ny <= r.y + r.h + 0.01)) {
          deleteAnnotation(doc, pageNum, a.id);
          return;
        }
      } else if (a.x !== undefined && a.y !== undefined) {
        const w = a.w || 0.04, h = a.h || 0.04;
        if (nx >= a.x - 0.02 && nx <= a.x + w + 0.02 && ny >= a.y - 0.02 && ny <= a.y + h + 0.02) {
          deleteAnnotation(doc, pageNum, a.id);
          return;
        }
      } else if (a.x1 !== undefined) {
        const mx = (a.x1 + a.x2) / 2, my = (a.y1 + a.y2) / 2;
        if (Math.hypot(mx - nx, my - ny) < 0.05) {
          deleteAnnotation(doc, pageNum, a.id);
          return;
        }
      }
    }
  }

  function openNoteEditPrompt(doc, pageNum, annot) {
    const next = prompt(`Edit Note (Page ${pageNum}) — leave empty to keep, or type DELETE to remove:`, annot.comment || "");
    if (next === null) return;
    if (next.trim().toUpperCase() === "DELETE") {
      deleteAnnotation(doc, pageNum, annot.id);
    } else {
      pushUndoSnapshot(doc);
      annot.comment = next.trim();
      _notifyChanged(pageNum);
    }
  }

  // ---------- Burned-in Canvas Renderer (for Flattened Export & True Secure Redaction) ----------
  async function _renderFlattenedPagePng(doc, pageNum, scale = 2.0) {
    const pdfPage = await doc.pdfDoc.getPage(pageNum);
    const vp = pdfPage.getViewport({ scale });
    const cv = document.createElement("canvas");
    cv.width = Math.round(vp.width);
    cv.height = Math.round(vp.height);
    const ctx = cv.getContext("2d", { alpha: false });
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, cv.width, cv.height);
    await pdfPage.render({ canvasContext: ctx, viewport: vp }).promise;

    const W = cv.width, H = cv.height;
    const list = (doc.annotations && doc.annotations[pageNum]) || [];
    for (const a of list) {
      ctx.save();
      if (a.type === "highlight" && a.rects) {
        ctx.fillStyle = a.color || "#fde047";
        ctx.globalAlpha = 0.42;
        a.rects.forEach(r => ctx.fillRect(r.x * W, r.y * H, r.w * W, r.h * H));
      } else if (a.type === "underline" && a.rects) {
        ctx.strokeStyle = a.color || "#b45309"; ctx.lineWidth = 2.5 * scale;
        a.rects.forEach(r => { ctx.beginPath(); ctx.moveTo(r.x * W, (r.y + r.h) * H); ctx.lineTo((r.x + r.w) * W, (r.y + r.h) * H); ctx.stroke(); });
      } else if (a.type === "strike" && a.rects) {
        ctx.strokeStyle = a.color || "#dc2626"; ctx.lineWidth = 2.2 * scale;
        a.rects.forEach(r => { ctx.beginPath(); ctx.moveTo(r.x * W, (r.y + r.h * 0.52) * H); ctx.lineTo((r.x + r.w) * W, (r.y + r.h * 0.52) * H); ctx.stroke(); });
      } else if (a.type === "squiggly" && a.rects) {
        ctx.strokeStyle = a.color || "#dc2626"; ctx.lineWidth = 1.8 * scale;
        a.rects.forEach(r => {
          ctx.beginPath();
          const x0 = r.x * W, y0 = (r.y + r.h) * H, x1 = (r.x + r.w) * W;
          ctx.moveTo(x0, y0);
          for (let x = x0; x < x1; x += 6) ctx.lineTo(x + 3, y0 + ((Math.round(x / 6) % 2 === 0) ? -3 : 3));
          ctx.stroke();
        });
      } else if ((a.type === "ink" || a.type === "ink-hl") && a.points?.length >= 2) {
        ctx.strokeStyle = a.color || "#b45309";
        ctx.globalAlpha = a.opacity ?? (a.type === "ink-hl" ? 0.38 : 0.95);
        ctx.lineWidth = (a.strokeWidth || 2.5) * scale;
        ctx.lineCap = "round"; ctx.lineJoin = "round";
        ctx.beginPath();
        ctx.moveTo(a.points[0].x * W, a.points[0].y * H);
        for (let i = 1; i < a.points.length; i++) ctx.lineTo(a.points[i].x * W, a.points[i].y * H);
        ctx.stroke();
      } else if (a.type === "rect" || a.type === "callout") {
        ctx.strokeStyle = a.color || "#b45309"; ctx.lineWidth = (a.strokeWidth || 2) * scale;
        ctx.fillStyle = a.type === "callout" ? "rgba(255,251,235,0.92)" : (a.color || "#b45309");
        ctx.globalAlpha = a.type === "callout" ? 0.94 : (a.fillOpacity ?? 0.14);
        ctx.fillRect(a.x * W, a.y * H, a.w * W, a.h * H);
        ctx.globalAlpha = 1;
        ctx.strokeRect(a.x * W, a.y * H, a.w * W, a.h * H);
        if (a.type === "callout" && a.text) {
          ctx.fillStyle = "#2a1f18"; ctx.font = `${12 * scale}px sans-serif`;
          ctx.fillText(a.text, a.x * W + 8 * scale, a.y * H + 18 * scale);
        }
      } else if (a.type === "ellipse") {
        ctx.strokeStyle = a.color || "#b45309"; ctx.lineWidth = (a.strokeWidth || 2) * scale;
        ctx.beginPath();
        ctx.ellipse((a.x + a.w / 2) * W, (a.y + a.h / 2) * H, (a.w / 2) * W, (a.h / 2) * H, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else if (a.type === "line" || a.type === "arrow") {
        ctx.strokeStyle = a.color || "#b45309"; ctx.lineWidth = (a.strokeWidth || 2.2) * scale;
        ctx.beginPath(); ctx.moveTo(a.x1 * W, a.y1 * H); ctx.lineTo(a.x2 * W, a.y2 * H); ctx.stroke();
        if (a.type === "arrow") {
          const ang = Math.atan2((a.y2 - a.y1) * H, (a.x2 - a.x1) * W);
          const hl = 10 * scale;
          ctx.fillStyle = a.color || "#b45309";
          ctx.beginPath();
          ctx.moveTo(a.x2 * W, a.y2 * H);
          ctx.lineTo(a.x2 * W - hl * Math.cos(ang - 0.4), a.y2 * H - hl * Math.sin(ang - 0.4));
          ctx.lineTo(a.x2 * W - hl * Math.cos(ang + 0.4), a.y2 * H - hl * Math.sin(ang + 0.4));
          ctx.closePath(); ctx.fill();
        }
      } else if (a.type === "textedit") {
        const te = global.PdfTextEditor;
        if (a.origRect && !a.transparentBg) {
          ctx.fillStyle = a.bgColor || "#ffffff";
          ctx.fillRect(a.origRect.x * W - 2, a.origRect.y * H - 2, a.origRect.w * W + 4, a.origRect.h * H + 4);
        }
        if (!a.erased && a.text) {
          if (!a.transparentBg) {
            ctx.fillStyle = a.bgColor || "#ffffff";
            ctx.fillRect(a.x * W - 1, a.y * H - 1, (a.w || 0.25) * W + 2, (a.h || 0.025) * H + 2);
          }
          const fontPx = (Number(a.fontSizePt) || 11) * scale;
          const lhPx = fontPx * (Number(a.lineHeight) || 1.2);
          const stack = te ? te.cssFontStack(a.fontFamily) : "Helvetica, Arial, sans-serif";
          ctx.font = `${a.italic ? "italic " : ""}${a.bold ? "700 " : "400 "}${fontPx}px ${stack}`;
          ctx.fillStyle = a.color || "#111827";
          ctx.textBaseline = "alphabetic";
          const maxW = Math.max(24, (a.w || 0.25) * W);
          const align = a.align || "left";
          let cy = a.y * H + fontPx * 0.92;
          for (const para of String(a.text).split(/\r?\n/)) {
            const words = para.split(" ");
            let line = "";
            const outLines = [];
            for (const w of words) {
              const test = line ? `${line} ${w}` : w;
              if (line && ctx.measureText(test).width > maxW) { outLines.push(line); line = w; }
              else line = test;
            }
            if (line) outLines.push(line);
            for (const ln of outLines) {
              const tw = ctx.measureText(ln).width;
              let cx = a.x * W;
              if (align === "center") cx = a.x * W + Math.max(0, (maxW - tw) / 2);
              else if (align === "right") cx = a.x * W + Math.max(0, maxW - tw);
              ctx.fillText(ln, cx, cy);
              if (a.underline && ln.trim()) {
                ctx.strokeStyle = a.color || "#111827";
                ctx.lineWidth = Math.max(1.2, fontPx * 0.07);
                ctx.beginPath(); ctx.moveTo(cx, cy + fontPx * 0.14); ctx.lineTo(cx + tw, cy + fontPx * 0.14); ctx.stroke();
              }
              cy += lhPx;
            }
          }
        }
      } else if (a.type === "textbox") {
        ctx.fillStyle = "rgba(255,253,249,0.92)";
        ctx.fillRect(a.x * W, a.y * H, (a.w || 0.25) * W, (a.h || 0.05) * H);
        ctx.fillStyle = a.color || "#111827";
        ctx.font = `${a.fontItalic ? "italic " : ""}${a.fontBold ? "bold " : ""}${(a.fontSize || 13) * scale}px sans-serif`;
        ctx.fillText(a.text || "", a.x * W + 6 * scale, a.y * H + (a.fontSize || 13) * scale * 1.2);
      } else if (a.type === "stamp") {
        ctx.translate(a.x * W + 45 * scale, a.y * H + 15 * scale);
        ctx.rotate(-0.14);
        ctx.strokeStyle = a.color || "#0f766e"; ctx.fillStyle = a.color || "#0f766e";
        ctx.lineWidth = 2.5 * scale;
        ctx.font = `900 ${(a.fontSize || 14) * scale}px sans-serif`;
        const tw = ctx.measureText(a.text || "REVIEWED").width;
        ctx.strokeRect(-8 * scale, -18 * scale, tw + 16 * scale, 26 * scale);
        ctx.fillText(a.text || "REVIEWED", 0, 0);
      } else if (a.type === "signature" && a.dataUrl) {
        await new Promise((res) => {
          const im = new Image();
          im.onload = () => { ctx.drawImage(im, a.x * W, a.y * H, (a.w || 0.22) * W, (a.h || 0.08) * H); res(); };
          im.onerror = () => res();
          im.src = a.dataUrl;
        });
      } else if (a.type === "note") {
        ctx.fillStyle = a.color || "#f59e0b";
        ctx.beginPath(); ctx.arc(a.x * W, a.y * H, 10 * scale, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#ffffff"; ctx.font = `bold ${10 * scale}px sans-serif`;
        ctx.fillText("N", a.x * W - 3.5 * scale, a.y * H + 3.5 * scale);
      } else if (a.type === "redact") {
        // 100% opaque permanent black box burned directly into page pixels!
        ctx.fillStyle = "#000000";
        ctx.fillRect(a.x * W, a.y * H, a.w * W, a.h * H);
      }
      ctx.restore();
    }

    const url = cv.toDataURL("image/png");
    return Uint8Array.from(atob(url.split(",")[1]), c => c.charCodeAt(0));
  }

  // ---------- Genuine pdf-lib Save (Editable OR Flattened, with Secure Redaction) ----------
  async function buildSavedPdfBytes(doc, mode = "editable") {
    const PDFLib = await global.PdfReaderCore.ensurePdfLib();
    const { PDFDocument, StandardFonts, rgb, degrees } = PDFLib;

    const allAnnots = listAllAnnotations(doc);
    const redactedPages = new Set(allAnnots.filter(a => a.type === "redact").map(a => a.page));

    if (mode === "flattened") {
      const outDoc = await PDFDocument.create();
      for (let p = 1; p <= doc.pageCount; p++) {
        const pdfPage = await doc.pdfDoc.getPage(p);
        const vp1 = pdfPage.getViewport({ scale: 1 });
        const pngBytes = await _renderFlattenedPagePng(doc, p, 2.0);
        const png = await outDoc.embedPng(pngBytes);
        const page = outDoc.addPage([vp1.width, vp1.height]);
        page.drawImage(png, { x: 0, y: 0, width: vp1.width, height: vp1.height });
      }
      return outDoc.save();
    }

    // Mode: Editable PDF (preserves vector text, bookmarks & AcroForms; permanently rasterizes any redacted pages!)
    const libDoc = await PDFDocument.load(doc.bytes.slice(), { ignoreEncryption: true });
    const fontReg = await libDoc.embedFont(StandardFonts.Helvetica);
    const fontBold = await libDoc.embedFont(StandardFonts.HelveticaBold);
    const stdFontCache = { Helvetica_0_0: fontReg, Helvetica_1_0: fontBold };
    const getStdFont = async (family, bold, italic) => {
      const famKey = /courier|mono/i.test(family || "") ? "Courier" : /times|georgia|cambria|serif/i.test(family || "") ? "Times" : "Helvetica";
      const k = `${famKey}_${bold ? 1 : 0}_${italic ? 1 : 0}`;
      if (stdFontCache[k]) return stdFontCache[k];
      const map = {
        Helvetica_0_0: StandardFonts.Helvetica,
        Helvetica_1_0: StandardFonts.HelveticaBold,
        Helvetica_0_1: StandardFonts.HelveticaOblique,
        Helvetica_1_1: StandardFonts.HelveticaBoldOblique,
        Times_0_0: StandardFonts.TimesRoman,
        Times_1_0: StandardFonts.TimesRomanBold,
        Times_0_1: StandardFonts.TimesRomanItalic,
        Times_1_1: StandardFonts.TimesRomanBoldItalic,
        Courier_0_0: StandardFonts.Courier,
        Courier_1_0: StandardFonts.CourierBold,
        Courier_0_1: StandardFonts.CourierOblique,
        Courier_1_1: StandardFonts.CourierBoldOblique
      };
      stdFontCache[k] = await libDoc.embedFont(map[k] || StandardFonts.Helvetica);
      return stdFontCache[k];
    };

    // 1) Sync live AcroForm field values back into pdf-lib form
    try {
      const form = libDoc.getForm();
      for (const [fname, val] of Object.entries(doc.formValues || {})) {
        try {
          const fld = form.getField(fname);
          const ctor = fld.constructor ? fld.constructor.name : "";
          if (/CheckBox/i.test(ctor)) { if (val) fld.check(); else fld.uncheck(); }
          else if (/Dropdown/i.test(ctor)) { if (val) fld.select(String(val)); }
          else if (/RadioGroup/i.test(ctor)) { if (val) fld.select(String(val)); }
          else if (typeof fld.setText === "function") { fld.setText(String(val ?? "")); }
        } catch (_) {}
      }
    } catch (_) {}

    const pages = libDoc.getPages();
    for (let p = 1; p <= pages.length; p++) {
      // If this page contains a true redaction box, replace it with a cleanly rasterized page so NO underlying text survives!
      if (redactedPages.has(p)) {
        const orig = pages[p - 1];
        const { width, height } = orig.getSize();
        const pngBytes = await _renderFlattenedPagePng(doc, p, 2.2);
        const png = await libDoc.embedPng(pngBytes);
        libDoc.removePage(p - 1);
        const newP = libDoc.insertPage(p - 1, [width, height]);
        newP.drawImage(png, { x: 0, y: 0, width, height });
        continue;
      }

      const page = pages[p - 1];
      const { width: W, height: H } = page.getSize();
      const list = (doc.annotations && doc.annotations[p]) || [];
      for (const a of list) {
        const c = _hexToRgbNorm(a.color || "#b45309");
        if (a.type === "highlight" && a.rects) {
          for (const r of a.rects) {
            page.drawRectangle({ x: r.x * W, y: H - (r.y + r.h) * H, width: r.w * W, height: r.h * H, color: rgb(c.r, c.g, c.b), opacity: 0.36 });
          }
        } else if (a.type === "underline" && a.rects) {
          for (const r of a.rects) {
            const y = H - (r.y + r.h) * H;
            page.drawLine({ start: { x: r.x * W, y }, end: { x: (r.x + r.w) * W, y }, thickness: 1.5, color: rgb(c.r, c.g, c.b) });
          }
        } else if ((a.type === "strike" || a.type === "squiggly") && a.rects) {
          for (const r of a.rects) {
            const y = a.type === "strike" ? H - (r.y + r.h * 0.52) * H : H - (r.y + r.h) * H;
            page.drawLine({ start: { x: r.x * W, y }, end: { x: (r.x + r.w) * W, y }, thickness: 1.5, color: rgb(c.r, c.g, c.b) });
          }
        } else if ((a.type === "ink" || a.type === "ink-hl") && a.points?.length >= 2) {
          const op = a.opacity ?? (a.type === "ink-hl" ? 0.36 : 0.95);
          const th = Math.max(1, (a.strokeWidth || 2.5) * 0.75);
          for (let i = 1; i < a.points.length; i++) {
            page.drawLine({
              start: { x: a.points[i - 1].x * W, y: H - a.points[i - 1].y * H },
              end: { x: a.points[i].x * W, y: H - a.points[i].y * H },
              thickness: th, color: rgb(c.r, c.g, c.b), opacity: op
            });
          }
        } else if (a.type === "rect" || a.type === "callout") {
          page.drawRectangle({
            x: a.x * W, y: H - (a.y + a.h) * H, width: a.w * W, height: a.h * H,
            borderColor: rgb(c.r, c.g, c.b), borderWidth: 1.6,
            color: a.type === "callout" ? rgb(1, 0.985, 0.92) : rgb(c.r, c.g, c.b),
            opacity: a.type === "callout" ? 0.92 : (a.fillOpacity ?? 0.12)
          });
          if (a.type === "callout" && a.text) {
            page.drawText(String(a.text), { x: a.x * W + 6, y: H - a.y * H - 15, size: 10.5, font: fontReg, color: rgb(0.15, 0.12, 0.1) });
          }
        } else if (a.type === "ellipse") {
          page.drawEllipse({
            x: (a.x + a.w / 2) * W, y: H - (a.y + a.h / 2) * H,
            xScale: (a.w / 2) * W, yScale: (a.h / 2) * H,
            borderColor: rgb(c.r, c.g, c.b), borderWidth: 1.6,
            color: rgb(c.r, c.g, c.b), opacity: a.fillOpacity ?? 0.12
          });
        } else if (a.type === "line" || a.type === "arrow") {
          page.drawLine({
            start: { x: a.x1 * W, y: H - a.y1 * H },
            end: { x: a.x2 * W, y: H - a.y2 * H },
            thickness: Math.max(1.2, (a.strokeWidth || 2) * 0.75),
            color: rgb(c.r, c.g, c.b)
          });
        } else if (a.type === "textedit") {
          const te = global.PdfTextEditor;
          const bg = _hexToRgbNorm(a.bgColor || "#ffffff");
          const pad = 1.6;
          if (a.origRect && !a.transparentBg) {
            page.drawRectangle({
              x: Math.max(0, a.origRect.x * W - pad),
              y: Math.max(0, H - (a.origRect.y + a.origRect.h) * H - pad),
              width: a.origRect.w * W + pad * 2,
              height: a.origRect.h * H + pad * 2,
              color: rgb(bg.r, bg.g, bg.b)
            });
          }
          if (!a.erased && a.text) {
            const boxW = Math.max(24, (a.w || 0.25) * W);
            const fontPt = Number(a.fontSizePt) || 11;
            const lhPt = fontPt * (Number(a.lineHeight) || 1.2);
            if (!a.transparentBg) {
              page.drawRectangle({
                x: Math.max(0, a.x * W - 1),
                y: Math.max(0, H - (a.y + (a.h || 0.025)) * H - 1),
                width: boxW + 2,
                height: Math.max(fontPt * 1.2, (a.h || 0.025) * H) + 2,
                color: rgb(bg.r, bg.g, bg.b)
              });
            }
            const winAnsiOk = !te || te.isWinAnsiSafe(a.text);
            if (winAnsiOk) {
              const fnt = await getStdFont(a.fontFamily, a.bold, a.italic);
              const align = a.align || "left";
              let curY = H - a.y * H - fontPt * 0.92;
              for (const para of String(a.text).split(/\r?\n/)) {
                const words = para.split(" ");
                let line = "";
                const outLines = [];
                for (const w of words) {
                  const test = line ? `${line} ${w}` : w;
                  if (line && fnt.widthOfTextAtSize(test, fontPt) > boxW) { outLines.push(line); line = w; }
                  else line = test;
                }
                if (line) outLines.push(line);
                for (const ln of outLines) {
                  const tw = fnt.widthOfTextAtSize(ln, fontPt);
                  let curX = a.x * W;
                  if (align === "center") curX = a.x * W + Math.max(0, (boxW - tw) / 2);
                  else if (align === "right") curX = a.x * W + Math.max(0, boxW - tw);
                  page.drawText(ln, { x: curX, y: curY, size: fontPt, font: fnt, color: rgb(c.r, c.g, c.b) });
                  if (a.underline && ln.trim()) {
                    page.drawLine({
                      start: { x: curX, y: curY - fontPt * 0.14 },
                      end: { x: curX + tw, y: curY - fontPt * 0.14 },
                      thickness: Math.max(0.6, fontPt * 0.06),
                      color: rgb(c.r, c.g, c.b)
                    });
                  }
                  curY -= lhPt;
                }
              }
            } else {
              const u = te.renderUnicodeTextBlockPng(a, W, H);
              const img = await libDoc.embedPng(u.pngBytes);
              page.drawImage(img, { x: a.x * W, y: H - a.y * H - u.ptH, width: u.ptW, height: u.ptH });
            }
          }
        } else if (a.type === "textbox") {
          page.drawText(String(a.text || ""), {
            x: a.x * W + 4, y: H - a.y * H - (a.fontSize || 12),
            size: (a.fontSize || 12) * 0.9,
            font: a.fontBold ? fontBold : fontReg,
            color: rgb(c.r, c.g, c.b)
          });
        } else if (a.type === "stamp") {
          const txt = String(a.text || "REVIEWED");
          const tw = fontBold.widthOfTextAtSize(txt, 13);
          page.drawRectangle({
            x: a.x * W, y: H - a.y * H - 22, width: tw + 16, height: 22,
            borderColor: rgb(c.r, c.g, c.b), borderWidth: 2, rotate: degrees(8), opacity: 0.15, color: rgb(1, 1, 1)
          });
          page.drawText(txt, { x: a.x * W + 8, y: H - a.y * H - 15, size: 13, font: fontBold, color: rgb(c.r, c.g, c.b), rotate: degrees(8) });
        } else if (a.type === "signature" && a.dataUrl && a.dataUrl.startsWith("data:image/png")) {
          try {
            const rawB = Uint8Array.from(atob(a.dataUrl.split(",")[1]), ch => ch.charCodeAt(0));
            const img = await libDoc.embedPng(rawB);
            page.drawImage(img, { x: a.x * W, y: H - (a.y + (a.h || 0.08)) * H, width: (a.w || 0.22) * W, height: (a.h || 0.08) * H });
          } catch (_) {}
        } else if (a.type === "note") {
          page.drawCircle({ x: a.x * W, y: H - a.y * H, size: 8, color: rgb(c.r, c.g, c.b) });
          if (a.comment) {
            page.drawText(`[Note: ${String(a.comment).slice(0, 80)}]`, { x: a.x * W + 11, y: H - a.y * H - 3, size: 8.5, font: fontReg, color: rgb(0.45, 0.28, 0.05) });
          }
        }
      }
    }

    return libDoc.save();
  }

  async function saveEditedPdf(doc, mode = "editable", opts = {}) {
    if (!doc) return null;
    const all = listAllAnnotations(doc);
    const hasRedactions = all.some(a => a.type === "redact");
    if (hasRedactions && !opts.skipConfirm) {
      const ok = confirm("True Visual Redaction Warning:\n\nPages with blackout redaction boxes will be permanently flattened/rasterized on export so redacted text cannot be selected or recovered underneath.\n\nProceed with saving?");
      if (!ok) return null;
    }
    const bytes = await buildSavedPdfBytes(doc, mode);
    const suffix = mode === "flattened" ? "_flattened.pdf" : "_edited.pdf";
    const outName = doc.name.replace(/\.pdf$/i, "") + suffix;
    if (!opts.noDownload) {
      global.PdfReaderCore.downloadBlob(new Blob([bytes], { type: "application/pdf" }), outName);
      _toast(`✓ Saved ${outName} (${global.PdfReaderCore.formatBytes(bytes.byteLength)})`, "success");
    }
    return { bytes, filename: outName };
  }

  global.PdfAnnotator = {
    HIGHLIGHT_COLORS,
    BUILTIN_STAMPS,
    TOOL_STATE,
    loadSignatures,
    addSignature,
    deleteSignature,
    loadCustomStamps,
    addCustomStamp,
    getAllStamps,
    pushUndoSnapshot,
    undo,
    redo,
    addAnnotation,
    deleteAnnotation,
    listAllAnnotations,
    applyMarkupToSelection,
    exportReadingNotes,
    renderPageOverlay,
    openNoteEditPrompt,
    buildSavedPdfBytes,
    saveEditedPdf
  };
})(typeof window !== "undefined" ? window : globalThis);
