// ============================================================================
// Pro In-Place PDF Text Editor & Find-and-Replace Engine (v429)
// Module: pdfTextEditor.js
// Capabilities:
//   - Extracts logical editable text lines per page (2-column & table aware)
//   - Auto-detects exact font family, pt size, bold/italic, alignment,
//     AND samples exact foreground text color + background mask color from canvas
//   - Adobe Acrobat-style direct click-to-edit inline overlay + floating format bar
//   - Supports WinAnsi native vector pdf-lib save AND 4x HiDPI Unicode rendering
//     (Vietnamese, Korean, CJK, Greek/Math symbols) with zero encoding crashes
//   - Batch Find & Replace text across current page or full PDF
// ============================================================================

(function (global) {
  "use strict";

  const _lineCache = new Map(); // `${doc.id}:${pageNum}` -> Line[]
  const _activeEdit = {
    docId: null,
    pageNum: null,
    annotId: null,
    frameEl: null
  };

  function _core() { return global.PdfReaderCore; }
  function _ann() { return global.PdfAnnotator; }
  function _esc(s) {
    return String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  function _toast(msg, type = "info") {
    if (typeof global.showToast === "function") global.showToast(msg, type);
  }

  function _cleanLigatures(s) {
    return String(s || "")
      .replace(/\uFB00/g, "ff").replace(/\uFB01/g, "fi").replace(/\uFB02/g, "fl")
      .replace(/\uFB03/g, "ffi").replace(/\uFB04/g, "ffl").replace(/[\u00AD\u200B-\u200D\uFEFF]/g, "");
  }

  function _rgbToHex(r, g, b) {
    const h = (n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, "0");
    return `#${h(r)}${h(g)}${h(b)}`;
  }

  // ---------- Map PDF font identifiers & style hints to clean editable families ----------
  function classifyFont(fontName, styleObj, commonFontName = "") {
    const raw = `${fontName || ""} ${styleObj?.fontFamily || ""} ${commonFontName || ""}`;
    const bold = /(bold|black|heavy|demi|semi|medium|cmbx|b\d{1,2}\b)/i.test(raw);
    const italic = /(italic|oblique|slant|cmti|cmmi)/i.test(raw);
    let family = "Helvetica";
    if (/(courier|consolas|mono|menlo|dejavusansmono|cmtt|inconsolata)/i.test(raw)) {
      family = "Courier New";
    } else if (/(times|georgia|cambria|garamond|palatino|serif|nimbusrom|cmr|computer\s*modern|minion|book|batang)/i.test(raw) && !/sans/i.test(raw)) {
      family = /georgia/i.test(raw) ? "Georgia" : "Times New Roman";
    } else if (/calibri/i.test(raw)) {
      family = "Calibri";
    } else if (/arial/i.test(raw)) {
      family = "Arial";
    } else {
      family = "Helvetica";
    }
    return { family, bold, italic };
  }

  function cssFontStack(family) {
    if (family === "Times New Roman") return '"Times New Roman", Times, Georgia, serif';
    if (family === "Georgia") return 'Georgia, "Times New Roman", serif';
    if (family === "Courier New") return '"Courier New", Consolas, monospace';
    if (family === "Calibri") return 'Calibri, "Segoe UI", Arial, sans-serif';
    if (family === "Arial") return 'Arial, Helvetica, sans-serif';
    return 'Helvetica, Arial, "Segoe UI", sans-serif';
  }

  // ---------- Sample Exact Background & Foreground Ink Colors from Rendered Canvas ----------
  function sampleColorsFromCanvas(frameEl, normRect) {
    const fallback = { color: "#111827", bgColor: "#ffffff" };
    if (!frameEl || !normRect) return fallback;
    const canvas = frameEl.querySelector(".pdfx-page-canvas");
    if (!canvas || !canvas.width || !canvas.height) return fallback;
    try {
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      const W = canvas.width, H = canvas.height;
      const x0 = Math.max(0, Math.floor(normRect.x * W));
      const y0 = Math.max(0, Math.floor(normRect.y * H));
      const bw = Math.max(4, Math.min(W - x0, Math.ceil(normRect.w * W)));
      const bh = Math.max(4, Math.min(H - y0, Math.ceil(normRect.h * H)));

      // 1) Sample 2px outer perimeter for background fill color
      const pad = Math.max(2, Math.round(W * 0.003));
      const sx = Math.max(0, x0 - pad);
      const sy = Math.max(0, y0 - pad);
      const sw = Math.min(W - sx, bw + pad * 2);
      const sh = Math.min(H - sy, bh + pad * 2);
      const data = ctx.getImageData(sx, sy, sw, sh).data;

      const bgBuckets = new Map();
      const addBg = (px, py) => {
        if (px < 0 || py < 0 || px >= sw || py >= sh) return;
        const idx = (py * sw + px) * 4;
        const r = data[idx], g = data[idx + 1], b = data[idx + 2];
        const k = `${(r >> 3) << 3},${(g >> 3) << 3},${(b >> 3) << 3}`;
        const prev = bgBuckets.get(k) || { c: 0, r: 0, g: 0, b: 0 };
        prev.c++; prev.r += r; prev.g += g; prev.b += b;
        bgBuckets.set(k, prev);
      };
      const stepX = Math.max(1, Math.floor(sw / 36));
      for (let x = 0; x < sw; x += stepX) { addBg(x, 0); addBg(x, Math.min(sh - 1, 1)); addBg(x, sh - 1); }
      const stepY = Math.max(1, Math.floor(sh / 12));
      for (let y = 0; y < sh; y += stepY) { addBg(0, y); addBg(sw - 1, y); }

      let bestBg = { c: 0, r: 255, g: 255, b: 255 };
      for (const v of bgBuckets.values()) {
        if (v.c > bestBg.c) bestBg = v;
      }
      const bgR = bestBg.c ? bestBg.r / bestBg.c : 255;
      const bgG = bestBg.c ? bestBg.g / bestBg.c : 255;
      const bgB = bestBg.c ? bestBg.b / bestBg.c : 255;
      const bgColor = _rgbToHex(bgR, bgG, bgB);

      // 2) Sample interior pixels farthest in color distance from bgColor -> crisp glyph ink color!
      const candidates = [];
      const inStepX = Math.max(1, Math.floor(bw / 64));
      const inStepY = Math.max(1, Math.floor(bh / 18));
      for (let yy = pad; yy < sh - pad; yy += inStepY) {
        for (let xx = pad; xx < sw - pad; xx += inStepX) {
          const idx = (yy * sw + xx) * 4;
          const r = data[idx], g = data[idx + 1], b = data[idx + 2];
          const dist = Math.hypot(r - bgR, g - bgG, b - bgB);
          if (dist > 40) candidates.push({ r, g, b, dist });
        }
      }
      let color = "#111827";
      if (candidates.length >= 3) {
        candidates.sort((a, b) => b.dist - a.dist);
        const top = candidates.slice(0, Math.max(3, Math.floor(candidates.length * 0.28)));
        let sr = 0, sg = 0, sb = 0;
        top.forEach(p => { sr += p.r; sg += p.g; sb += p.b; });
        color = _rgbToHex(sr / top.length, sg / top.length, sb / top.length);
      }
      return { color, bgColor };
    } catch (_) {
      return fallback;
    }
  }

  // ---------- Extract Logical Editable Text Lines per Page ----------
  async function extractEditableLines(doc, pageNum) {
    if (!doc || !doc.pdfDoc || !Number.isInteger(pageNum) || pageNum < 1 || pageNum > doc.pageCount) return [];
    const cacheKey = `${doc.id}:${pageNum}`;
    if (_lineCache.has(cacheKey)) return _lineCache.get(cacheKey);

    const pdfPage = await doc.pdfDoc.getPage(pageNum);
    const totalRot = ((pdfPage.rotate || 0) + (doc.rotation || 0)) % 360;
    const vp1 = pdfPage.getViewport({ scale: 1, rotation: totalRot });
    const W = vp1.width, H = vp1.height;
    const tc = await pdfPage.getTextContent();
    const styles = tc.styles || {};
    const pdfjs = _core().ensurePdfJsWorker();

    const spans = [];
    for (const it of tc.items) {
      const str = _cleanLigatures(it.str || "");
      if (!str.trim()) continue;
      const tx = pdfjs.Util.transform(vp1.transform, it.transform);
      const fh = Math.max(5.5, Math.hypot(tx[2], tx[3]) || Math.abs(tx[0]) || 10);
      const x = tx[4];
      const baselineY = tx[5];
      const yTop = baselineY - fh * 0.86;
      const w = Math.max(2, (it.width || str.length * fh * 0.48));
      let commonName = "";
      try {
        if (it.fontName && pdfPage.commonObjs?.has?.(it.fontName)) {
          commonName = pdfPage.commonObjs.get(it.fontName)?.name || "";
        }
      } catch (_) {}
      const fMeta = classifyFont(it.fontName, styles[it.fontName], commonName);
      spans.push({
        str, x, yTop, baselineY, w, h: fh * 1.18, fh, xEnd: x + w,
        family: fMeta.family, bold: fMeta.bold, italic: fMeta.italic
      });
    }

    // Sort top-to-bottom, left-to-right, and cluster into same-baseline lines
    spans.sort((a, b) => (Math.abs(a.baselineY - b.baselineY) > 3.5 ? a.baselineY - b.baselineY : a.x - b.x));
    const rawLines = [];
    for (const sp of spans) {
      let row = rawLines.length ? rawLines[rawLines.length - 1] : null;
      if (!row || Math.abs(sp.baselineY - row.baselineY) > Math.max(3.8, sp.fh * 0.46)) {
        rawLines.push({ baselineY: sp.baselineY, items: [sp] });
      } else {
        row.items.push(sp);
      }
    }

    // Split each baseline row on wide column/table gaps so 2-column papers & tables stay independently editable!
    const lines = [];
    let seq = 1;
    for (const row of rawLines) {
      row.items.sort((a, b) => a.x - b.x);
      const segs = [];
      let cur = [row.items[0]];
      for (let i = 1; i < row.items.length; i++) {
        const prev = cur[cur.length - 1];
        const it = row.items[i];
        const gap = it.x - prev.xEnd;
        const colSplitThreshold = Math.max(18, Math.max(prev.fh, it.fh) * 1.85);
        if (gap > colSplitThreshold) {
          segs.push(cur);
          cur = [it];
        } else {
          cur.push(it);
        }
      }
      segs.push(cur);

      for (const seg of segs) {
        let text = "";
        let prevEnd = null;
        let xMin = Infinity, yMin = Infinity, xMax = -Infinity, yMax = -Infinity;
        let weightedFh = 0, totalLen = 0, boldLen = 0, italicLen = 0;
        const famVotes = {};

        for (const it of seg) {
          if (prevEnd !== null) {
            const g = it.x - prevEnd;
            if (g > Math.max(1.5, it.fh * 0.14) && !text.endsWith(" ") && !it.str.startsWith(" ")) text += " ";
          }
          text += it.str;
          prevEnd = Math.max(prevEnd ?? 0, it.xEnd);
          xMin = Math.min(xMin, it.x);
          yMin = Math.min(yMin, it.yTop);
          xMax = Math.max(xMax, it.xEnd);
          yMax = Math.max(yMax, it.yTop + it.h);
          const len = Math.max(1, it.str.trim().length);
          weightedFh += it.fh * len;
          totalLen += len;
          if (it.bold) boldLen += len;
          if (it.italic) italicLen += len;
          famVotes[it.family] = (famVotes[it.family] || 0) + len;
        }
        const cleanText = text.replace(/\s+/g, " ").trim();
        if (!cleanText) continue;

        const family = Object.entries(famVotes).sort((a, b) => b[1] - a[1])[0]?.[0] || "Helvetica";
        const fontSizePt = Math.round((weightedFh / Math.max(1, totalLen)) * 10) / 10;
        const padX = 2.0, padY = 1.6;
        const rx = Math.max(0, (xMin - padX) / W);
        const ry = Math.max(0, (yMin - padY) / H);
        const rw = Math.min(1 - rx, (xMax - xMin + padX * 2) / W);
        const rh = Math.min(1 - ry, (yMax - yMin + padY * 2) / H);

        // Estimate alignment relative to page center
        const cx = (xMin + xMax) * 0.5;
        let align = "left";
        if (Math.abs(cx - W * 0.5) < 10 && (xMax - xMin) < W * 0.72 && xMin > W * 0.14) align = "center";
        else if (W - xMax < 65 && xMin > W * 0.55) align = "right";

        lines.push({
          lineId: `p${pageNum}_l${seq++}`,
          pageNum,
          text: cleanText,
          rect: { x: rx, y: ry, w: rw, h: rh },
          fontSizePt,
          family,
          bold: boldLen > totalLen * 0.5,
          italic: italicLen > totalLen * 0.5,
          align
        });
      }
    }

    _lineCache.set(cacheKey, lines);
    return lines;
  }

  function clearCache(docId = null) {
    if (!docId) { _lineCache.clear(); return; }
    for (const k of Array.from(_lineCache.keys())) {
      if (k.startsWith(`${docId}:`)) _lineCache.delete(k);
    }
  }

  // ---------- Render Interactive Click-to-Edit Hitboxes when Tool === 'edit-text' ----------
  async function renderEditTargetsOnFrame(doc, pageNum, frameEl) {
    if (!doc || !frameEl) return;
    const overlay = frameEl.querySelector(".pdfx-annot-overlay");
    if (!overlay) return;
    overlay.querySelector(".pdfx-tedit-targets")?.remove();
    if (_ann().TOOL_STATE.tool !== "edit-text") return;

    const lines = await extractEditableLines(doc, pageNum);
    if (!lines.length || _ann().TOOL_STATE.tool !== "edit-text") return;

    const existing = ((doc.annotations && doc.annotations[pageNum]) || []).filter(a => a.type === "textedit");
    const editedIds = new Set(existing.map(a => a.sourceLineId).filter(Boolean));

    const layer = document.createElement("div");
    layer.className = "pdfx-tedit-targets";
    for (const ln of lines) {
      if (editedIds.has(ln.lineId)) continue; // already replaced by an active textedit overlay
      const btn = document.createElement("div");
      btn.className = "pdfx-tedit-hit";
      btn.dataset.lineId = ln.lineId;
      btn.style.left = `${(ln.rect.x * 100).toFixed(3)}%`;
      btn.style.top = `${(ln.rect.y * 100).toFixed(3)}%`;
      btn.style.width = `${(ln.rect.w * 100).toFixed(3)}%`;
      btn.style.height = `${(ln.rect.h * 100).toFixed(3)}%`;
      btn.title = `Click to edit PDF text (${ln.family}, ${ln.fontSizePt} pt): "${ln.text.slice(0, 60)}"`;
      btn.onclick = (ev) => {
        ev.stopPropagation();
        startEditingLine(doc, pageNum, ln, frameEl);
      };
      layer.appendChild(btn);
    }
    overlay.prepend(layer);
  }

  // ---------- Start Editing an Existing PDF Text Line In-Place ----------
  function startEditingLine(doc, pageNum, ln, frameEl) {
    if (!doc || !ln) return;
    const sampled = sampleColorsFromCanvas(frameEl, ln.rect);
    const created = _ann().addAnnotation(doc, pageNum, {
      type: "textedit",
      sourceLineId: ln.lineId,
      origText: ln.text,
      origRect: { ...ln.rect },
      x: ln.rect.x,
      y: ln.rect.y,
      w: Math.max(ln.rect.w, 0.08),
      h: ln.rect.h,
      text: ln.text,
      fontFamily: ln.family,
      fontSizePt: ln.fontSizePt,
      bold: ln.bold,
      italic: ln.italic,
      underline: false,
      align: ln.align || "left",
      color: sampled.color,
      bgColor: sampled.bgColor,
      transparentBg: false,
      lineHeight: 1.2,
      erased: false
    });
    if (created) openInlineEditor(doc, pageNum, created, frameEl);
    return created;
  }

  // ---------- Right-Click Quick Action: Edit Nearest PDF Text Line at (nx, ny) ----------
  async function editNearestTextAt(doc, pageNum, nx, ny) {
    const frameEl = document.querySelector(`#pdfx-primary-stage .pdfx-page-wrap[data-page="${pageNum}"]`);
    if (!doc || !frameEl) return null;
    // Check if clicking an existing textedit annotation first
    const existing = ((doc.annotations && doc.annotations[pageNum]) || []).find(a =>
      a.type === "textedit" && nx >= a.x - 0.01 && nx <= a.x + a.w + 0.01 && ny >= a.y - 0.01 && ny <= a.y + Math.max(a.h, 0.025) + 0.01
    );
    if (existing) {
      openInlineEditor(doc, pageNum, existing, frameEl);
      return existing;
    }

    const lines = await extractEditableLines(doc, pageNum);
    if (!lines.length) {
      _toast("No selectable text detected on this page (try OCR first if scanned).", "warn");
      return null;
    }
    let best = null, bestD = Infinity;
    for (const ln of lines) {
      const inside = nx >= ln.rect.x - 0.015 && nx <= ln.rect.x + ln.rect.w + 0.015
        && ny >= ln.rect.y - 0.012 && ny <= ln.rect.y + ln.rect.h + 0.012;
      const dx = Math.max(0, ln.rect.x - nx, nx - (ln.rect.x + ln.rect.w));
      const dy = Math.max(0, ln.rect.y - ny, ny - (ln.rect.y + ln.rect.h));
      const d = inside ? 0 : Math.hypot(dx, dy);
      if (d < bestD) { bestD = d; best = ln; }
    }
    if (best && bestD < 0.08) {
      return startEditingLine(doc, pageNum, best, frameEl);
    }
    _toast("Click closer to a line of PDF text to edit it, or use Edit Text mode (E).", "info");
    return null;
  }

  // ---------- Open Active Inline Editor + Floating Format Bar ----------
  function openInlineEditor(doc, pageNum, annot, frameEl = null) {
    if (!doc || !annot) return;
    closeInlineEditor(false);
    const fr = frameEl || document.querySelector(`#pdfx-primary-stage .pdfx-page-wrap[data-page="${pageNum}"]`);
    if (!fr) return;

    _activeEdit.docId = doc.id;
    _activeEdit.pageNum = pageNum;
    _activeEdit.annotId = annot.id;
    _activeEdit.frameEl = fr;
    _ann().TOOL_STATE.selectedAnnotId = annot.id;
    _ann().TOOL_STATE.selectedPage = pageNum;

    // Re-render page overlay so the active textedit renders as live editable <textarea>
    _ann().renderPageOverlay(doc, pageNum, fr);
    _renderFormatBar(doc, pageNum, annot, fr);

    setTimeout(() => {
      const ta = fr.querySelector(`.pdfx-tedit-live-ta[data-annot-id="${annot.id}"]`);
      if (ta) {
        ta.focus();
        ta.setSelectionRange(ta.value.length, ta.value.length);
      }
    }, 20);
  }

  function autoFitLiveBox(an, fr, textVal, boxEl) {
    if (!an || !fr) return;
    const pageScale = Number(fr.dataset.scale) || 1;
    const cssW = Number(fr.dataset.cssW) || fr.clientWidth || 600;
    const mCv = document.createElement("canvas");
    const mCtx = mCv.getContext("2d");
    mCtx.font = `${an.italic ? "italic " : ""}${an.bold ? "700 " : "400 "}${(Number(an.fontSizePt) || 11) * pageScale}px ${cssFontStack(an.fontFamily)}`;
    const maxLinePx = Math.max(40, ...String(textVal || "").split(/\r?\n/).map(s => mCtx.measureText(s).width));
    const neededW = (maxLinePx + 18) / cssW;
    const inLeftCol = an.origRect && (an.origRect.x + an.origRect.w) < 0.49 && an.origRect.w > 0.22;
    const maxRight = inLeftCol ? 0.485 : 0.94;
    const maxAllowedW = Math.max(an.w || 0.1, maxRight - an.x);
    if (neededW > an.w) {
      an.w = Math.min(maxAllowedW, neededW);
      if (boxEl) boxEl.style.width = `${(an.w * 100).toFixed(3)}%`;
    }
  }

  function closeInlineEditor(commit = true) {
    if (!_activeEdit.annotId) {
      document.getElementById("pdfx-text-fmt-bar")?.classList.remove("open");
      return;
    }
    const doc = _core().getDocById(_activeEdit.docId) || _core().getActiveDoc();
    const pageNum = _activeEdit.pageNum;
    const annotId = _activeEdit.annotId;
    const fr = _activeEdit.frameEl;

    if (commit && doc && fr) {
      const ta = fr.querySelector(`.pdfx-tedit-live-ta[data-annot-id="${annotId}"]`);
      const an = (doc.annotations[pageNum] || []).find(a => a.id === annotId);
      if (ta && an) {
        const nextVal = ta.value;
        if (nextVal !== an.text) {
          _ann().pushUndoSnapshot(doc);
          an.text = nextVal;
          an.erased = nextVal.trim() === "";
          if (!an.erased) autoFitLiveBox(an, fr, nextVal, null);
        }
      }
    }

    _activeEdit.docId = null;
    _activeEdit.pageNum = null;
    _activeEdit.annotId = null;
    _activeEdit.frameEl = null;
    document.getElementById("pdfx-text-fmt-bar")?.classList.remove("open");

    if (doc && pageNum && global.PdfExtensionStudio) {
      global.PdfExtensionStudio.onAnnotationsUpdated(pageNum);
    }
  }

  function getActiveEditAnnot() {
    if (!_activeEdit.annotId) return {};
    const doc = _core().getDocById(_activeEdit.docId) || _core().getActiveDoc();
    if (!doc) return {};
    const an = (doc.annotations[_activeEdit.pageNum] || []).find(a => a.id === _activeEdit.annotId);
    return { doc, an, pageNum: _activeEdit.pageNum, frameEl: _activeEdit.frameEl };
  }

  function isEditingAnnot(annotId) {
    return Boolean(_activeEdit.annotId && _activeEdit.annotId === annotId);
  }

  function updateActiveStyle(patch = {}) {
    const { doc, an, pageNum, frameEl } = getActiveEditAnnot();
    if (!doc || !an) return;
    // Sync textarea content before re-rendering
    const ta = frameEl?.querySelector(`.pdfx-tedit-live-ta[data-annot-id="${an.id}"]`);
    if (ta) an.text = ta.value;
    _ann().pushUndoSnapshot(doc);
    Object.assign(an, patch);
    if (patch.fontSizePt !== undefined) {
      an.fontSizePt = Math.max(5, Math.min(96, Number(patch.fontSizePt) || 11));
    }
    if (frameEl) {
      _ann().renderPageOverlay(doc, pageNum, frameEl);
      _renderFormatBar(doc, pageNum, an, frameEl);
      const ta2 = frameEl.querySelector(`.pdfx-tedit-live-ta[data-annot-id="${an.id}"]`);
      if (ta2) ta2.focus();
    }
  }

  function eraseActiveOriginalText() {
    const { doc, an, pageNum } = getActiveEditAnnot();
    if (!doc || !an) return;
    _ann().pushUndoSnapshot(doc);
    an.text = "";
    an.erased = true;
    an.transparentBg = false;
    closeInlineEditor(false);
    _toast("✓ Original PDF text masked/erased cleanly", "success");
    if (global.PdfExtensionStudio) global.PdfExtensionStudio.onAnnotationsUpdated(pageNum);
  }

  function resetActiveToOriginal() {
    const { doc, an, pageNum } = getActiveEditAnnot();
    if (!doc || !an) return;
    closeInlineEditor(false);
    _ann().deleteAnnotation(doc, pageNum, an.id);
    _toast("↺ Restored original PDF text", "info");
  }

  function _renderFormatBar(doc, pageNum, an, frameEl) {
    let bar = document.getElementById("pdfx-text-fmt-bar");
    if (!bar) {
      bar = document.createElement("div");
      bar.id = "pdfx-text-fmt-bar";
      bar.className = "pdfx-text-fmt-bar";
      document.body.appendChild(bar);
    }
    bar.innerHTML = `
      <select class="pdfx-select" style="height:26px;max-width:132px;" title="Font Family"
        onchange="PdfTextEditor.updateActiveStyle({fontFamily:this.value})">
        ${["Times New Roman", "Helvetica", "Arial", "Georgia", "Calibri", "Courier New"].map(f =>
          `<option value="${f}"${an.fontFamily === f ? " selected" : ""}>${f}</option>`
        ).join("")}
      </select>
      <div class="pdfx-fmt-grp">
        <button type="button" class="pdfx-tbtn" style="height:26px;padding:0 6px;" title="Decrease font size"
          onclick="PdfTextEditor.updateActiveStyle({fontSizePt:+(Number(${an.fontSizePt})-0.5).toFixed(1)})">−</button>
        <input type="number" class="pdfx-num-in" style="width:48px;height:26px;" step="0.5" min="5" max="96" value="${an.fontSizePt}"
          title="Font size (pt)" onchange="PdfTextEditor.updateActiveStyle({fontSizePt:Number(this.value)})" />
        <button type="button" class="pdfx-tbtn" style="height:26px;padding:0 6px;" title="Increase font size"
          onclick="PdfTextEditor.updateActiveStyle({fontSizePt:+(Number(${an.fontSizePt})+0.5).toFixed(1)})">+</button>
      </div>
      <div class="pdfx-fmt-grp">
        <button type="button" class="pdfx-tbtn${an.bold ? " active" : ""}" style="height:26px;font-weight:900;" title="Bold"
          onclick="PdfTextEditor.updateActiveStyle({bold:${!an.bold}})">B</button>
        <button type="button" class="pdfx-tbtn${an.italic ? " active" : ""}" style="height:26px;font-style:italic;" title="Italic"
          onclick="PdfTextEditor.updateActiveStyle({italic:${!an.italic}})">I</button>
        <button type="button" class="pdfx-tbtn${an.underline ? " active" : ""}" style="height:26px;text-decoration:underline;" title="Underline"
          onclick="PdfTextEditor.updateActiveStyle({underline:${!an.underline}})">U</button>
      </div>
      <div class="pdfx-fmt-grp">
        <button type="button" class="pdfx-tbtn${an.align === "left" ? " active" : ""}" style="height:26px;" title="Align Left"
          onclick="PdfTextEditor.updateActiveStyle({align:'left'})">⬅</button>
        <button type="button" class="pdfx-tbtn${an.align === "center" ? " active" : ""}" style="height:26px;" title="Align Center"
          onclick="PdfTextEditor.updateActiveStyle({align:'center'})">⬌</button>
        <button type="button" class="pdfx-tbtn${an.align === "right" ? " active" : ""}" style="height:26px;" title="Align Right"
          onclick="PdfTextEditor.updateActiveStyle({align:'right'})">➡</button>
      </div>
      <label class="pdfx-fmt-color" title="Text Color">
        <span>A</span>
        <input type="color" value="${_esc(an.color || "#111827")}" onchange="PdfTextEditor.updateActiveStyle({color:this.value})" />
      </label>
      <label class="pdfx-fmt-color" title="Background Mask Color (auto-matched to PDF page)">
        <span>BG</span>
        <input type="color" value="${_esc(an.bgColor || "#ffffff")}" onchange="PdfTextEditor.updateActiveStyle({bgColor:this.value,transparentBg:false})" />
      </label>
      <select class="pdfx-select" style="height:26px;width:58px;" title="Line height"
        onchange="PdfTextEditor.updateActiveStyle({lineHeight:Number(this.value)})">
        ${[1.0, 1.15, 1.2, 1.35, 1.5].map(lh => `<option value="${lh}"${Math.abs((an.lineHeight || 1.2) - lh) < 0.03 ? " selected" : ""}>${lh}×</option>`).join("")}
      </select>
      <button type="button" class="pdfx-tbtn is-danger" style="height:26px;" title="Erase original text (cover with background)"
        onclick="PdfTextEditor.eraseActiveOriginalText()">🧹 Erase</button>
      <button type="button" class="pdfx-tbtn" style="height:26px;" title="Discard edit & restore original PDF text"
        onclick="PdfTextEditor.resetActiveToOriginal()">↺ Reset</button>
      <button type="button" class="pdfx-tbtn is-primary" style="height:26px;" title="Apply edit (Ctrl+Enter)"
        onclick="PdfTextEditor.closeInlineEditor(true)">✓ Done</button>
    `;
    bar.classList.add("open");

    // Position cleanly above the edited text box (or below if near top of viewport)
    const fr = frameEl.getBoundingClientRect();
    const boxLeft = fr.left + an.x * fr.width;
    const boxTop = fr.top + an.y * fr.height;
    const boxBot = boxTop + Math.max(24, an.h * fr.height);
    const bw = bar.offsetWidth || 680;
    const bh = bar.offsetHeight || 42;
    const left = Math.max(10, Math.min(window.innerWidth - bw - 10, boxLeft));
    const top = (boxTop - bh - 10 >= 8) ? (boxTop - bh - 10) : Math.min(window.innerHeight - bh - 10, boxBot + 10);
    bar.style.left = `${Math.round(left)}px`;
    bar.style.top = `${Math.round(top)}px`;
  }

  // ---------- Batch Find & Replace Text Across Entire PDF ----------
  async function runFindAndReplace(doc, findText, replaceText, opts = {}) {
    if (!doc || !doc.pdfDoc) return { replacedLines: 0, totalOccurrences: 0 };
    const needle = String(findText || "");
    if (!needle) { _toast("Enter text to find.", "warn"); return { replacedLines: 0, totalOccurrences: 0 }; }
    const rep = String(replaceText ?? "");
    const matchCase = Boolean(opts.matchCase);
    const scope = opts.scope || "all"; // "all" | "current"
    const pages = scope === "current" ? [doc.page] : Array.from({ length: doc.pageCount }, (_, i) => i + 1);

    const flags = matchCase ? "g" : "gi";
    const escRe = needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const re = new RegExp(escRe, flags);

    _ann().pushUndoSnapshot(doc);
    let replacedLines = 0;
    let totalOccurrences = 0;

    for (const p of pages) {
      const frameEl = document.querySelector(`#pdfx-primary-stage .pdfx-page-wrap[data-page="${p}"]`);
      const existingList = (doc.annotations && doc.annotations[p]) || [];
      const editedByLineId = new Map(existingList.filter(a => a.type === "textedit" && a.sourceLineId).map(a => [a.sourceLineId, a]));

      // 1) Update already-edited textedit blocks that match
      for (const an of existingList) {
        if (an.type !== "textedit" || an.erased) continue;
        const hits = (an.text || "").match(re);
        if (hits && hits.length) {
          an.text = an.text.replace(re, rep);
          totalOccurrences += hits.length;
          replacedLines++;
        }
      }

      // 2) Patch untouched original PDF text lines that match
      const lines = await extractEditableLines(doc, p);
      for (const ln of lines) {
        if (editedByLineId.has(ln.lineId)) continue;
        const hits = ln.text.match(re);
        if (!hits || !hits.length) continue;
        const newText = ln.text.replace(re, rep);
        const sampled = frameEl ? sampleColorsFromCanvas(frameEl, ln.rect) : { color: "#111827", bgColor: "#ffffff" };
        if (!doc.annotations[p]) doc.annotations[p] = [];
        doc.annotations[p].push({
          id: `an_rep_${Date.now().toString(36)}_${replacedLines}`,
          page: p,
          createdAt: new Date().toISOString(),
          type: "textedit",
          sourceLineId: ln.lineId,
          origText: ln.text,
          origRect: { ...ln.rect },
          x: ln.rect.x,
          y: ln.rect.y,
          w: Math.max(ln.rect.w, ln.rect.w * Math.max(1, newText.length / Math.max(1, ln.text.length))),
          h: ln.rect.h,
          text: newText,
          fontFamily: ln.family,
          fontSizePt: ln.fontSizePt,
          bold: ln.bold,
          italic: ln.italic,
          underline: false,
          align: ln.align || "left",
          color: sampled.color,
          bgColor: sampled.bgColor,
          transparentBg: false,
          lineHeight: 1.2,
          erased: newText.trim() === ""
        });
        totalOccurrences += hits.length;
        replacedLines++;
      }
    }

    if (global.PdfExtensionStudio) global.PdfExtensionStudio.onAnnotationsUpdated(null);
    if (replacedLines) {
      _toast(`✓ Replaced ${totalOccurrences} occurrence(s) across ${replacedLines} line(s) — click 💾 Save to bake into PDF`, "success");
    } else {
      _toast(`No matches found for "${needle}".`, "warn");
    }
    return { replacedLines, totalOccurrences };
  }

  // ---------- Helper: Check if String Is Safely WinAnsi Encodable for pdf-lib StandardFonts ----------
  function isWinAnsiSafe(str) {
    // Pure printable ASCII + common Latin-1 punctuation supported cleanly by Helvetica/Times/Courier
    for (let i = 0; i < str.length; i++) {
      const code = str.charCodeAt(i);
      if (code === 10 || code === 13 || code === 9) continue;
      if (code >= 32 && code <= 126) continue;
      if (code >= 160 && code <= 255) continue;
      return false;
    }
    return true;
  }

  // ---------- Render Unicode Text Block to Ultra-Crisp 4x HiDPI Transparent PNG for pdf-lib ----------
  function renderUnicodeTextBlockPng(annot, pagePtW, pagePtH) {
    const scale = 4.0; // ~288 DPI razor-sharp text
    const boxPtW = Math.max(24, (annot.w || 0.25) * pagePtW);
    const fontPt = Number(annot.fontSizePt) || 11;
    const lhPt = fontPt * (Number(annot.lineHeight) || 1.2);
    const stack = cssFontStack(annot.fontFamily);
    const fontSpec = `${annot.italic ? "italic " : ""}${annot.bold ? "700 " : "400 "}${fontPt * scale}px ${stack}`;

    const tmp = document.createElement("canvas");
    const tctx = tmp.getContext("2d");
    tctx.font = fontSpec;

    const maxPxW = boxPtW * scale - 4;
    const paragraphs = String(annot.text || "").split(/\r?\n/);
    const wrapped = [];
    for (const para of paragraphs) {
      if (!para.trim()) { wrapped.push(""); continue; }
      const words = para.split(" ");
      let cur = "";
      for (const w of words) {
        const test = cur ? `${cur} ${w}` : w;
        if (cur && tctx.measureText(test).width > maxPxW) {
          wrapped.push(cur);
          cur = w;
        } else {
          cur = test;
        }
      }
      if (cur) wrapped.push(cur);
    }

    const totalPtH = Math.max((annot.h || 0.025) * pagePtH, wrapped.length * lhPt + fontPt * 0.45);
    const cv = document.createElement("canvas");
    cv.width = Math.max(8, Math.ceil(boxPtW * scale));
    cv.height = Math.max(8, Math.ceil(totalPtH * scale));
    const ctx = cv.getContext("2d");
    ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.font = fontSpec;
    ctx.fillStyle = annot.color || "#111827";
    ctx.textBaseline = "alphabetic";

    const align = annot.align || "left";
    let y = fontPt * 0.92 * scale;
    for (const line of wrapped) {
      const tw = ctx.measureText(line).width;
      let x = 2;
      if (align === "center") x = Math.max(2, (cv.width - tw) / 2);
      else if (align === "right") x = Math.max(2, cv.width - tw - 2);
      ctx.fillText(line, x, y);
      if (annot.underline && line.trim()) {
        ctx.strokeStyle = annot.color || "#111827";
        ctx.lineWidth = Math.max(1.5, fontPt * 0.07 * scale);
        ctx.beginPath();
        ctx.moveTo(x, y + fontPt * 0.14 * scale);
        ctx.lineTo(x + tw, y + fontPt * 0.14 * scale);
        ctx.stroke();
      }
      y += lhPt * scale;
    }

    const url = cv.toDataURL("image/png");
    const pngBytes = Uint8Array.from(atob(url.split(",")[1]), c => c.charCodeAt(0));
    return { pngBytes, ptW: boxPtW, ptH: totalPtH };
  }

  global.PdfTextEditor = {
    classifyFont,
    cssFontStack,
    sampleColorsFromCanvas,
    extractEditableLines,
    clearCache,
    renderEditTargetsOnFrame,
    startEditingLine,
    editNearestTextAt,
    openInlineEditor,
    closeInlineEditor,
    autoFitLiveBox,
    isEditingAnnot,
    updateActiveStyle,
    eraseActiveOriginalText,
    resetActiveToOriginal,
    runFindAndReplace,
    isWinAnsiSafe,
    renderUnicodeTextBlockPng
  };
})(typeof window !== "undefined" ? window : globalThis);
