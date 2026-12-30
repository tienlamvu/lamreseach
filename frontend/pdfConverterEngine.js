// ============================================================================
// Universal Multi-Format Client-Side File Converter Engine (v428 — Phase 2)
// 100% Browser-Local Privacy-First Conversions:
//   4.1 PDF -> Word (.docx Editable Flow / Visual Layout / Auto-OCR),
//       Excel (.xlsx with Interactive Table Boundary Tweaker) & CSV,
//       PowerPoint (.pptx 16:9 / 4:3 Image or Editable),
//       Images (.png/.jpg/.webp at 150/300/600 DPI + ZIP),
//       Markdown (.md), HTML (.html), Plain Text (.txt), Structured JSON (.json)
//   4.2 Other Formats -> PDF:
//       Word (.docx via Mammoth), Batch Images (.png/.jpg/.webp/.bmp/.svg),
//       Markdown/HTML/TXT (with live KaTeX math & tables), Excel (.xlsx)/CSV
//   4.3 Cross-Format Utilities:
//       .docx -> .md/.html/.txt | .md -> .docx/.html | .xlsx <-> .csv/.json
//       Batch Image Format & Resize Converter (.png/.jpg/.webp + .zip)
// ============================================================================

(function (global) {
  "use strict";

  const CONV_STATE = {
    direction: "pdf-to-other", // "pdf-to-other" | "other-to-pdf" | "cross-utils"
    pdfTarget: "docx",         // docx | xlsx | csv | pptx | images | md | html | txt | json
    otherSource: "docx",       // docx | images | markdown | excel
    crossMode: "doc-cross",    // doc-cross | img-resize
    // Batch Queue
    queue: [],                 // [{ id, file, name, size, ext, status, progress, resultBlob, resultName, error }]
    // Interactive Excel Table Preview State
    tablePreview: {
      pages: [],               // [{ pageNum, rows: [[cell,...]], colBounds: [x1, x2, ...] }]
      selectedTableIdx: 0,
      yTol: 4.5,
      colGapMin: 14
    },
    // Batch Images -> PDF queue
    imgToPdfList: [],          // [{ id, file, name, dataUrl, width, height }]
    // Batch Image Resize queue
    imgResizeList: []          // [{ id, file, name, dataUrl, width, height }]
  };

  let _seq = 1;

  function _core() { return global.PdfReaderCore; }
  function _toast(msg, type = "info") {
    if (typeof global.showToast === "function") global.showToast(msg, type);
  }
  function _esc(s) {
    return String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  // ---------- Lazy On-Demand Library Loaders ----------
  function _loadScriptOnce(urls, testFn, label) {
    if (testFn()) return Promise.resolve();
    return new Promise((resolve, reject) => {
      let idx = 0;
      const tryNext = () => {
        if (testFn()) { resolve(); return; }
        if (idx >= urls.length) { reject(new Error(`Failed to load ${label} library.`)); return; }
        const s = document.createElement("script");
        s.src = urls[idx++];
        s.async = true;
        s.onload = () => testFn() ? resolve() : tryNext();
        s.onerror = () => tryNext();
        document.head.appendChild(s);
      };
      tryNext();
    });
  }

  async function ensureXlsx() {
    await _loadScriptOnce([
      "https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js",
      "https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js",
      "https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js"
    ], () => Boolean(global.XLSX), "SheetJS (XLSX)");
    return global.XLSX;
  }

  async function ensureDocxLib() {
    await _loadScriptOnce([
      "https://cdn.jsdelivr.net/npm/docx@8.5.0/build/index.umd.js",
      "https://unpkg.com/docx@8.5.0/build/index.umd.js"
    ], () => Boolean(global.docx), "docx (OOXML)");
    return global.docx;
  }

  async function ensurePptxLib() {
    await _loadScriptOnce([
      "https://cdn.jsdelivr.net/gh/gitbrent/pptxgenjs@3.12.0/dist/pptxgen.bundle.js",
      "https://cdn.jsdelivr.net/npm/pptxgenjs@3.12.0/dist/pptxgen.bundle.js"
    ], () => Boolean(global.PptxGenJS), "PptxGenJS");
    return global.PptxGenJS;
  }

  async function ensureMammoth() {
    await _loadScriptOnce([
      "https://cdnjs.cloudflare.com/ajax/libs/mammoth/1.6.0/mammoth.browser.min.js",
      "https://cdn.jsdelivr.net/npm/mammoth@1.6.0/mammoth.browser.min.js"
    ], () => Boolean(global.mammoth), "Mammoth.js");
    return global.mammoth;
  }

  async function ensureJSZip() {
    await _loadScriptOnce([
      "https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js",
      "https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js"
    ], () => Boolean(global.JSZip), "JSZip");
    return global.JSZip;
  }

  function _cleanLigatures(s) {
    return String(s || "")
      .replace(/\uFB00/g, "ff").replace(/\uFB01/g, "fi").replace(/\uFB02/g, "fl")
      .replace(/\uFB03/g, "ffi").replace(/\uFB04/g, "ffl").replace(/[\u00AD\u200B-\u200D\uFEFF]/g, "");
  }

  // ---------- Multi-Column Academic Reading-Order & Block Extractor ----------
  async function extractStructuredPdfBlocks(pdfDoc, pageNums = null) {
    const pages = pageNums && pageNums.length ? pageNums : Array.from({ length: pdfDoc.numPages }, (_, i) => i + 1);
    const outPages = [];
    let totalChars = 0;

    for (const pNum of pages) {
      const page = await pdfDoc.getPage(pNum);
      const vp = page.getViewport({ scale: 1 });
      const W = vp.width, H = vp.height;
      const tc = await page.getTextContent();

      const items = [];
      for (const it of tc.items) {
        const str = _cleanLigatures(it.str || "");
        if (!str.trim()) continue;
        const x = it.transform[4];
        const yTop = H - it.transform[5]; // top-down Y
        const fh = Math.max(6, Math.hypot(it.transform[2], it.transform[3]) || Math.abs(it.transform[0]) || 10);
        const w = Math.max(2, it.width || str.length * fh * 0.48);
        const fontName = String(it.fontName || "");
        const bold = /bold|black|heavy|demi/i.test(fontName);
        const italic = /italic|oblique/i.test(fontName);
        items.push({ str, x, yTop, w, fh, bold, italic, xEnd: x + w });
        totalChars += str.length;
      }

      // Compute median body font size on this page
      const sizes = items.map(i => i.fh).sort((a, b) => a - b);
      const bodySize = sizes.length ? sizes[Math.floor(sizes.length * 0.5)] : 10;

      // Detect 2-column layout: check if many items live strictly left of center (xEnd < 0.49*W) and strictly right (x > 0.51*W)
      const midX = W * 0.5;
      const leftOnly = items.filter(i => i.xEnd < midX - 6 && i.yTop > H * 0.08 && i.yTop < H * 0.93);
      const rightOnly = items.filter(i => i.x > midX + 6 && i.yTop > H * 0.08 && i.yTop < H * 0.93);
      const isTwoCol = leftOnly.length >= 10 && rightOnly.length >= 10;

      // Partition items into top-span, left-column, right-column, bottom-span
      const groupLines = (arr) => {
        const sorted = [...arr].sort((a, b) => (Math.abs(a.yTop - b.yTop) > 3.5 ? a.yTop - b.yTop : a.x - b.x));
        const lines = [];
        for (const it of sorted) {
          let ln = lines.length ? lines[lines.length - 1] : null;
          if (!ln || Math.abs(it.yTop - ln.yTop) > Math.max(4, it.fh * 0.48)) {
            ln = { yTop: it.yTop, fh: it.fh, bold: it.bold, items: [it] };
            lines.push(ln);
          } else {
            ln.items.push(it);
            ln.fh = Math.max(ln.fh, it.fh);
            ln.bold = ln.bold || it.bold;
          }
        }
        lines.forEach(ln => {
          ln.items.sort((a, b) => a.x - b.x);
          let text = "";
          let prevEnd = null;
          let gaps = 0;
          for (const it of ln.items) {
            if (prevEnd !== null) {
              const gap = it.x - prevEnd;
              if (gap > 16) gaps++;
              if (gap > 1.8 && !text.endsWith(" ") && !it.str.startsWith(" ")) text += " ";
            }
            text += it.str;
            prevEnd = it.xEnd;
          }
          ln.text = text.replace(/\s+/g, " ").trim();
          ln.xMin = ln.items[0].x;
          ln.xMax = ln.items[ln.items.length - 1].xEnd;
          ln.multiGapCount = gaps;
        });
        return lines;
      };

      let orderedLines = [];
      if (isTwoCol) {
        // Items spanning across center line go into full-width bands sorted by Y
        const spans = items.filter(i => i.x < midX - 8 && i.xEnd > midX + 8);
        const minColY = Math.min(
          leftOnly.reduce((m, i) => Math.min(m, i.yTop), H),
          rightOnly.reduce((m, i) => Math.min(m, i.yTop), H)
        );
        const maxColY = Math.max(
          leftOnly.reduce((m, i) => Math.max(m, i.yTop), 0),
          rightOnly.reduce((m, i) => Math.max(m, i.yTop), 0)
        );
        const topBand = items.filter(i => i.yTop < minColY - 4 || (spans.includes(i) && i.yTop < (minColY + maxColY) * 0.5));
        const topSet = new Set(topBand);
        const botBand = items.filter(i => !topSet.has(i) && (i.yTop > maxColY + 4 || spans.includes(i)));
        const botSet = new Set(botBand);
        const colL = items.filter(i => !topSet.has(i) && !botSet.has(i) && (i.x + i.xEnd) * 0.5 < midX);
        const colR = items.filter(i => !topSet.has(i) && !botSet.has(i) && (i.x + i.xEnd) * 0.5 >= midX);
        orderedLines = [...groupLines(topBand), ...groupLines(colL), ...groupLines(colR), ...groupLines(botBand)];
      } else {
        orderedLines = groupLines(items);
      }

      // Stitch lines into semantic blocks: heading | table | list | paragraph
      const blocks = [];
      let curPara = null;
      let curTable = null;

      const flushPara = () => {
        if (curPara && curPara.text.trim()) blocks.push(curPara);
        curPara = null;
      };
      const flushTable = () => {
        if (curTable && curTable.rows.length >= 2) {
          blocks.push(curTable);
        } else if (curTable && curTable.rows.length === 1) {
          blocks.push({ type: "paragraph", text: curTable.rows[0].join("   "), bold: false });
        }
        curTable = null;
      };

      for (let i = 0; i < orderedLines.length; i++) {
        const ln = orderedLines[i];
        if (!ln.text) continue;
        // Skip tiny running header/footer page numbers when reconstructing prose
        if (ln.yTop < H * 0.045 || ln.yTop > H * 0.955) continue;

        // Detect tabular line (3+ well-separated horizontal cells)
        const cells = _splitLineIntoCells(ln.items, 14);
        if (cells.length >= 3) {
          flushPara();
          if (!curTable) curTable = { type: "table", rows: [] };
          curTable.rows.push(cells);
          continue;
        } else {
          flushTable();
        }

        // Heading detection: noticeably larger font OR bold short section header
        const isH1 = ln.fh >= bodySize * 1.42 && ln.text.length < 180;
        const isH2 = !isH1 && ((ln.fh >= bodySize * 1.16) || (ln.bold && ln.text.length < 95 && /^(\d+\.?|[A-Z][a-z]+|Abstract|Introduction|Conclusion|References|Methods|Results)/i.test(ln.text)));
        const isList = /^([•●▪◦\-*–]|\[\d+\]|\d+[\.\)])\s+/.test(ln.text);

        if (isH1 || isH2) {
          flushPara();
          blocks.push({ type: isH1 ? "h1" : "h2", text: ln.text, fh: ln.fh });
          continue;
        }
        if (isList) {
          flushPara();
          blocks.push({ type: "list", text: ln.text });
          continue;
        }

        // Stitch wrapped paragraph lines + repair line-break hyphens ("elec-" + "tronic" -> "electronic")
        const prevLn = i > 0 ? orderedLines[i - 1] : null;
        const yGap = prevLn ? (ln.yTop - prevLn.yTop) : 0;
        const startsNewPara = !curPara || yGap < -20 || yGap > ln.fh * 1.85;
        if (startsNewPara) {
          flushPara();
          curPara = { type: "paragraph", text: ln.text, bold: false };
        } else {
          if (/[a-zA-Z]-$/.test(curPara.text) && /^[a-z]/.test(ln.text)) {
            curPara.text = curPara.text.slice(0, -1) + ln.text;
          } else {
            curPara.text += " " + ln.text;
          }
        }
      }
      flushTable();
      flushPara();

      // Detect embedded figure regions on this page (for optional DOCX/PPTX embedding)
      const figures = await _extractPageFigureSnapshots(page, vp);
      outPages.push({ pageNum: pNum, width: W, height: H, isTwoCol, blocks, figures });
    }

    return { pages: outPages, totalChars, isLikelyScanned: totalChars < pages.length * 25 };
  }

  function _splitLineIntoCells(lineItems, minGap = 14) {
    if (!lineItems || !lineItems.length) return [];
    const cells = [];
    let cur = lineItems[0].str;
    let prevEnd = lineItems[0].xEnd;
    for (let i = 1; i < lineItems.length; i++) {
      const it = lineItems[i];
      if (it.x - prevEnd >= minGap) {
        cells.push(cur.replace(/\s+/g, " ").trim());
        cur = it.str;
      } else {
        cur += (it.x - prevEnd > 1.8 && !cur.endsWith(" ") && !it.str.startsWith(" ") ? " " : "") + it.str;
      }
      prevEnd = Math.max(prevEnd, it.xEnd);
    }
    cells.push(cur.replace(/\s+/g, " ").trim());
    return cells.filter(Boolean);
  }

  async function _extractPageFigureSnapshots(pdfPage, vp1) {
    try {
      const pdfjs = _core().ensurePdfJsWorker();
      const opList = await pdfPage.getOperatorList();
      const OPS = pdfjs.OPS;
      const mul = (a, b) => [
        a[0]*b[0]+a[2]*b[1], a[1]*b[0]+a[3]*b[1],
        a[0]*b[2]+a[2]*b[3], a[1]*b[2]+a[3]*b[3],
        a[0]*b[4]+a[2]*b[5]+a[4], a[1]*b[4]+a[3]*b[5]+a[5]
      ];
      const app = (m, x, y) => [m[0]*x+m[2]*y+m[4], m[1]*x+m[3]*y+m[5]];
      let ctm = [...vp1.transform];
      const stack = [];
      const rects = [];
      for (let i = 0; i < opList.fnArray.length; i++) {
        const fn = opList.fnArray[i], args = opList.argsArray[i];
        if (fn === OPS.save) stack.push([...ctm]);
        else if (fn === OPS.restore && stack.length) ctm = stack.pop();
        else if (fn === OPS.transform && args?.length === 6) ctm = mul(ctm, args);
        else if (fn === OPS.paintImageXObject || fn === OPS.paintInlineImageXObject || fn === OPS.paintJpegXObject) {
          const pts = [app(ctm, 0, 0), app(ctm, 1, 0), app(ctm, 0, 1), app(ctm, 1, 1)];
          const x = Math.max(0, Math.min(...pts.map(p => p[0])));
          const y = Math.max(0, Math.min(...pts.map(p => p[1])));
          const w = Math.min(vp1.width, Math.max(...pts.map(p => p[0]))) - x;
          const h = Math.min(vp1.height, Math.max(...pts.map(p => p[1]))) - y;
          if (w > 48 && h > 48) rects.push({ x, y, w, h });
        }
      }
      if (!rects.length) return [];

      // Render page once at 2x and crop figure regions cleanly
      const scale = 2.0;
      const vp2 = pdfPage.getViewport({ scale });
      const cv = document.createElement("canvas");
      cv.width = Math.round(vp2.width); cv.height = Math.round(vp2.height);
      const ctx = cv.getContext("2d", { alpha: false });
      ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, cv.width, cv.height);
      await pdfPage.render({ canvasContext: ctx, viewport: vp2 }).promise;

      const figs = [];
      for (const r of rects.slice(0, 6)) {
        const sub = document.createElement("canvas");
        sub.width = Math.max(20, Math.round(r.w * scale));
        sub.height = Math.max(20, Math.round(r.h * scale));
        sub.getContext("2d").drawImage(cv, Math.round(r.x * scale), Math.round(r.y * scale), sub.width, sub.height, 0, 0, sub.width, sub.height);
        const dataUrl = sub.toDataURL("image/png");
        const bytes = Uint8Array.from(atob(dataUrl.split(",")[1]), c => c.charCodeAt(0));
        figs.push({ x: r.x, yTop: r.y, width: sub.width, height: sub.height, ptW: r.w, ptH: r.h, dataUrl, bytes });
      }
      return figs;
    } catch (_) {
      return [];
    }
  }

  async function _renderPageToBlobAndBytes(pdfDoc, pageNum, opts = {}) {
    const dpi = Number(opts.dpi) || 150;
    const scale = dpi / 72;
    const format = opts.format || "png"; // png | jpg | webp
    const quality = Number(opts.quality) || 0.9;
    const transparent = Boolean(opts.transparent && format === "png");
    const page = await pdfDoc.getPage(pageNum);
    const vp = page.getViewport({ scale });
    const cv = document.createElement("canvas");
    cv.width = Math.round(vp.width);
    cv.height = Math.round(vp.height);
    const ctx = cv.getContext("2d", { alpha: transparent });
    if (!transparent) {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, cv.width, cv.height);
    }
    await page.render({ canvasContext: ctx, viewport: vp, background: transparent ? "rgba(0,0,0,0)" : "#ffffff" }).promise;
    const mime = format === "jpg" ? "image/jpeg" : format === "webp" ? "image/webp" : "image/png";
    const dataUrl = cv.toDataURL(mime, quality);
    const bytes = Uint8Array.from(atob(dataUrl.split(",")[1]), c => c.charCodeAt(0));
    return { bytes, blob: new Blob([bytes], { type: mime }), dataUrl, width: cv.width, height: cv.height, ptW: vp.width / scale, ptH: vp.height / scale };
  }

  // ---------- Deep High-Fidelity PDF Layout, Style, Color, Box, Rule & Multi-Column Extractor (v429) ----------
  function _normHex6(hex, fallback = "111827") {
    const c = String(hex || "").replace(/[^0-9a-fA-F]/g, "").toUpperCase();
    if (c.length === 6) return c;
    if (c.length === 3) return c.split("").map(ch => ch + ch).join("");
    return fallback;
  }

  function _mapPdfFontToWord(fontName, styleObj, commonFontName = "") {
    const raw = `${fontName || ""} ${styleObj?.fontFamily || ""} ${commonFontName || ""}`;
    const bold = /(bold|black|heavy|demi|semi|cmbx|\bb\d{1,2}\b)/i.test(raw);
    const italic = /(italic|oblique|slant|cmti|cmmi)/i.test(raw);
    let font = "Calibri";
    if (/(courier|consolas|mono|menlo|cmtt|inconsolata)/i.test(raw)) font = "Courier New";
    else if (/georgia/i.test(raw)) font = "Georgia";
    else if (/cambria/i.test(raw)) font = "Cambria";
    else if (/garamond/i.test(raw)) font = "Garamond";
    else if (/palatino/i.test(raw)) font = "Palatino Linotype";
    else if (/(times|serif|nimbusrom|cmr|computer\s*modern|minion|batang)/i.test(raw) && !/sans/i.test(raw)) font = "Times New Roman";
    else if (/arial/i.test(raw)) font = "Arial";
    else if (/calibri/i.test(raw)) font = "Calibri";
    else if (/(helvetica|sans|inter|roboto|segoe|noto)/i.test(raw)) font = "Arial";
    else font = "Times New Roman";
    return { font, bold, italic };
  }

  function _opColorToHex6(fn, args, OPS) {
    const to2 = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0").toUpperCase();
    if (!args || !args.length) return null;
    if (typeof args[0] === "string" && args[0].startsWith("#")) return _normHex6(args[0]);
    if (fn === OPS.setFillRGBColor || fn === OPS.setStrokeRGBColor) {
      let [r, g, b] = args;
      if (r <= 1 && g <= 1 && b <= 1 && (r !== 0 || g !== 0 || b !== 0)) { r *= 255; g *= 255; b *= 255; }
      return `${to2(r)}${to2(g)}${to2(b)}`;
    }
    if (fn === OPS.setFillGray || fn === OPS.setStrokeGray) {
      const v = args[0] <= 1 ? args[0] * 255 : args[0];
      const h = to2(v);
      return `${h}${h}${h}`;
    }
    if (fn === OPS.setFillCMYKColor || fn === OPS.setStrokeCMYKColor) {
      const [c, m, y, k] = args;
      return `${to2(255 * (1 - c) * (1 - k))}${to2(255 * (1 - m) * (1 - k))}${to2(255 * (1 - y) * (1 - k))}`;
    }
    return null;
  }

  async function _extractVectorBoxesAndRules(pdfPage, vp1) {
    const boxes = [];
    const rules = [];
    try {
      const pdfjs = _core().ensurePdfJsWorker();
      const OPS = pdfjs.OPS;
      const opList = await pdfPage.getOperatorList();
      const mul = (a, b) => [
        a[0]*b[0]+a[2]*b[1], a[1]*b[0]+a[3]*b[1],
        a[0]*b[2]+a[2]*b[3], a[1]*b[2]+a[3]*b[3],
        a[0]*b[4]+a[2]*b[5]+a[4], a[1]*b[4]+a[3]*b[5]+a[5]
      ];
      const app = (m, x, y) => [m[0]*x+m[2]*y+m[4], m[1]*x+m[3]*y+m[5]];
      let state = { ctm: [...vp1.transform], fill: "000000", stroke: "000000" };
      const stack = [];
      let pendingPath = null;

      const recordRect = (x0, y0, rw, rh, doFill, doStroke) => {
        const pts = [app(state.ctm, x0, y0), app(state.ctm, x0 + rw, y0), app(state.ctm, x0, y0 + rh), app(state.ctm, x0 + rw, y0 + rh)];
        const x = Math.max(0, Math.min(...pts.map(p => p[0])));
        const y = Math.max(0, Math.min(...pts.map(p => p[1])));
        const w = Math.min(vp1.width, Math.max(...pts.map(p => p[0]))) - x;
        const h = Math.min(vp1.height, Math.max(...pts.map(p => p[1]))) - y;
        if (w > 60 && h <= 3.5) {
          rules.push({ x, y, w, h, color: doStroke ? state.stroke : state.fill });
        } else if (w > 85 && h > 14 && h < vp1.height * 0.72) {
          const isTinted = doFill && state.fill !== "FFFFFF" && state.fill !== "000000";
          if (isTinted || doStroke) {
            boxes.push({
              x, y, w, h,
              fillHex: isTinted ? state.fill : null,
              borderHex: doStroke ? state.stroke : null
            });
          }
        }
      };

      for (let i = 0; i < opList.fnArray.length; i++) {
        const fn = opList.fnArray[i], args = opList.argsArray[i];
        if (fn === OPS.save) stack.push({ ctm: [...state.ctm], fill: state.fill, stroke: state.stroke });
        else if (fn === OPS.restore && stack.length) state = stack.pop();
        else if (fn === OPS.transform && args?.length === 6) state.ctm = mul(state.ctm, args);
        else if (fn === OPS.setFillRGBColor || fn === OPS.setFillGray || fn === OPS.setFillCMYKColor) {
          const hx = _opColorToHex6(fn, args, OPS); if (hx) state.fill = hx;
        } else if (fn === OPS.setStrokeRGBColor || fn === OPS.setStrokeGray || fn === OPS.setStrokeCMYKColor) {
          const hx = _opColorToHex6(fn, args, OPS); if (hx) state.stroke = hx;
        } else if (fn === OPS.constructPath && Array.isArray(args?.[0]) && Array.isArray(args?.[1])) {
          const subOps = args[0], coords = args[1];
          if (subOps.length === 1 && subOps[0] === OPS.rectangle && coords.length >= 4) {
            pendingPath = { kind: "rect", x: coords[0], y: coords[1], w: coords[2], h: coords[3] };
          } else if (subOps.length === 2 && subOps[0] === OPS.moveTo && subOps[1] === OPS.lineTo && coords.length >= 4) {
            const p1 = app(state.ctm, coords[0], coords[1]);
            const p2 = app(state.ctm, coords[2], coords[3]);
            if (Math.abs(p1[1] - p2[1]) < 2.5 && Math.abs(p2[0] - p1[0]) > 60) {
              pendingPath = { kind: "hline", x: Math.min(p1[0], p2[0]), y: p1[1], w: Math.abs(p2[0] - p1[0]) };
            } else {
              pendingPath = null;
            }
          } else if (subOps.length >= 4 && subOps.length <= 6 && subOps.every(o => o === OPS.moveTo || o === OPS.lineTo || o === OPS.closePath) && coords.length >= 6) {
            // pdf-lib & LaTeX often draw rectangles as moveTo + 3x lineTo (+ closePath)!
            const xs = [], ys = [];
            for (let ci = 0; ci + 1 < coords.length; ci += 2) { xs.push(coords[ci]); ys.push(coords[ci + 1]); }
            const rx0 = Math.min(...xs), rx1 = Math.max(...xs), ry0 = Math.min(...ys), ry1 = Math.max(...ys);
            if (rx1 - rx0 > 60 && ry1 - ry0 >= 0) {
              pendingPath = { kind: "rect", x: rx0, y: ry0, w: rx1 - rx0, h: ry1 - ry0 };
            } else {
              pendingPath = null;
            }
          } else {
            pendingPath = null;
          }
        } else if (fn === OPS.rectangle && args?.length >= 4) {
          pendingPath = { kind: "rect", x: args[0], y: args[1], w: args[2], h: args[3] };
        } else if (pendingPath && (fn === OPS.fill || fn === OPS.eoFill || fn === OPS.stroke || fn === OPS.fillStroke || fn === OPS.eoFillStroke || fn === OPS.closeStroke || fn === OPS.closeFillStroke)) {
          const doFill = fn === OPS.fill || fn === OPS.eoFill || fn === OPS.fillStroke || fn === OPS.eoFillStroke || fn === OPS.closeFillStroke;
          const doStroke = fn === OPS.stroke || fn === OPS.closeStroke || fn === OPS.fillStroke || fn === OPS.eoFillStroke || fn === OPS.closeFillStroke;
          if (pendingPath.kind === "rect") recordRect(pendingPath.x, pendingPath.y, pendingPath.w, pendingPath.h, doFill, doStroke);
          else if (pendingPath.kind === "hline" && doStroke) rules.push({ x: pendingPath.x, y: pendingPath.y, w: pendingPath.w, h: 1, color: state.stroke });
          pendingPath = null;
        } else if (fn === OPS.endPath) {
          pendingPath = null;
        }
      }
    } catch (_) {}
    return { boxes, rules };
  }

  function _sampleInkColorFromCanvas(ctx, scale, W, H, x, yTop, w, h) {
    try {
      const px = Math.max(0, Math.floor(x * scale));
      const py = Math.max(0, Math.floor(yTop * scale));
      const pw = Math.max(4, Math.min(Math.round(W * scale) - px, Math.ceil(w * scale)));
      const ph = Math.max(4, Math.min(Math.round(H * scale) - py, Math.ceil(h * scale)));
      const data = ctx.getImageData(px, py, pw, ph).data;
      // Estimate local background from corners
      const cornerIdx = [0, (pw - 1) * 4, ((ph - 1) * pw) * 4, ((ph - 1) * pw + pw - 1) * 4];
      let bgR = 255, bgG = 255, bgB = 255, bc = 0;
      let sr = 0, sg = 0, sb = 0;
      cornerIdx.forEach(i => { if (i >= 0 && i + 2 < data.length) { sr += data[i]; sg += data[i + 1]; sb += data[i + 2]; bc++; } });
      if (bc) { bgR = sr / bc; bgG = sg / bc; bgB = sb / bc; }

      const cands = [];
      const sx = Math.max(1, Math.floor(pw / 40));
      const sy = Math.max(1, Math.floor(ph / 12));
      for (let yy = 0; yy < ph; yy += sy) {
        for (let xx = 0; xx < pw; xx += sx) {
          const i = (yy * pw + xx) * 4;
          const r = data[i], g = data[i + 1], b = data[i + 2];
          const d = Math.hypot(r - bgR, g - bgG, b - bgB);
          if (d > 42) cands.push({ r, g, b, d });
        }
      }
      if (cands.length < 3) return "111827";
      cands.sort((a, b) => b.d - a.d);
      const top = cands.slice(0, Math.max(3, Math.floor(cands.length * 0.25)));
      let tr = 0, tg = 0, tb = 0;
      top.forEach(p => { tr += p.r; tg += p.g; tb += p.b; });
      const r = tr / top.length, g = tg / top.length, b = tb / top.length;
      const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
      // Snap subpixel-antialiased near-black body text cleanly to crisp uniform ink!
      if (mx < 82 && (mx - mn) < 34) return "111827";
      // Quantize subtle mid-gray/brown-gray cleanly to avoid 30 noisy micro-variants
      const qr = Math.round(r / 8) * 8, qg = Math.round(g / 8) * 8, qb = Math.round(b / 8) * 8;
      const to2 = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0").toUpperCase();
      return `${to2(qr)}${to2(qg)}${to2(qb)}`;
    } catch (_) {
      return "111827";
    }
  }

  async function extractRichPdfLayout(pdfDoc, pageNums = null, opts = {}) {
    const pages = pageNums && pageNums.length ? pageNums : Array.from({ length: pdfDoc.numPages }, (_, i) => i + 1);
    const pdfjs = _core().ensurePdfJsWorker();
    const outPages = [];
    let totalChars = 0;
    const marginSamples = { left: [], right: [], top: [], bottom: [] };

    for (const pNum of pages) {
      const page = await pdfDoc.getPage(pNum);
      const vp1 = page.getViewport({ scale: 1 });
      const W = vp1.width, H = vp1.height;
      const tc = await page.getTextContent();
      const styles = tc.styles || {};

      // Render lightweight 1.5x canvas for ground-truth ink color sampling
      const sampleScale = 1.5;
      const vpS = page.getViewport({ scale: sampleScale });
      const cv = document.createElement("canvas");
      cv.width = Math.round(vpS.width); cv.height = Math.round(vpS.height);
      const ctx = cv.getContext("2d", { alpha: false, willReadFrequently: true });
      ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, cv.width, cv.height);
      await page.render({ canvasContext: ctx, viewport: vpS }).promise;

      const { boxes, rules } = opts.preserveBoxes !== false
        ? await _extractVectorBoxesAndRules(page, vp1)
        : { boxes: [], rules: [] };
      const figures = opts.includeFigures !== false
        ? await _extractPageFigureSnapshots(page, vp1)
        : [];

      const spans = [];
      for (const it of tc.items) {
        const str = _cleanLigatures(it.str || "");
        if (!str.trim()) continue;
        const tx = pdfjs.Util.transform(vp1.transform, it.transform);
        const fh = Math.max(5.5, Math.hypot(tx[2], tx[3]) || Math.abs(tx[0]) || 10);
        const x = tx[4];
        const baselineY = tx[5];
        const yTop = baselineY - fh * 0.86;
        const w = Math.max(2, it.width || str.length * fh * 0.48);
        let commonName = "";
        try {
          if (it.fontName && page.commonObjs?.has?.(it.fontName)) {
            commonName = page.commonObjs.get(it.fontName)?.name || "";
          }
        } catch (_) {}
        const fMeta = _mapPdfFontToWord(it.fontName, styles[it.fontName], commonName);
        spans.push({
          str, x, yTop, baselineY, w, h: fh * 1.15, fh, xEnd: x + w,
          font: fMeta.font, bold: fMeta.bold, italic: fMeta.italic
        });
        totalChars += str.length;
      }

      const sizes = spans.map(s => s.fh).sort((a, b) => a - b);
      const bodySize = sizes.length ? sizes[Math.floor(sizes.length * 0.5)] : 10;

      // Group raw spans into same-baseline lines (preserving inline style runs & super/subscript)
      const buildLines = (spanList) => {
        const sorted = [...spanList].sort((a, b) => (Math.abs(a.baselineY - b.baselineY) > 4.0 ? a.baselineY - b.baselineY : a.x - b.x));
        const lines = [];
        for (const sp of sorted) {
          let ln = lines.length ? lines[lines.length - 1] : null;
          if (!ln || Math.abs(sp.baselineY - ln.baselineY) > Math.max(4.2, Math.max(sp.fh, ln.fh) * 0.48)) {
            lines.push({ baselineY: sp.baselineY, yTop: sp.yTop, yBot: sp.yTop + sp.h, fh: sp.fh, items: [sp] });
          } else {
            ln.items.push(sp);
            ln.yTop = Math.min(ln.yTop, sp.yTop);
            ln.yBot = Math.max(ln.yBot, sp.yTop + sp.h);
            ln.fh = Math.max(ln.fh, sp.fh);
          }
        }
        return lines.map(ln => {
          ln.items.sort((a, b) => a.x - b.x);
          const xMin = ln.items[0].x;
          const xMax = Math.max(...ln.items.map(i => i.xEnd));
          // Dominant baseline/font height for super/subscript detection
          const domItem = [...ln.items].sort((a, b) => b.str.length - a.str.length)[0];
          const domBase = domItem.baselineY;
          const domFh = domItem.fh;
          const lineColor = opts.preserveBoxes !== false
            ? _sampleInkColorFromCanvas(ctx, sampleScale, W, H, xMin, ln.yTop, xMax - xMin, ln.yBot - ln.yTop)
            : "111827";

          const runs = [];
          let fullText = "";
          let prevEnd = null;
          for (const it of ln.items) {
            const needSpace = prevEnd !== null && (it.x - prevEnd) > Math.max(1.5, it.fh * 0.14) && !fullText.endsWith(" ") && !it.str.startsWith(" ");
            const txt = (needSpace ? " " : "") + it.str;
            fullText += txt;
            prevEnd = Math.max(prevEnd ?? 0, it.xEnd);
            const isSmall = it.fh < domFh * 0.80;
            const superScript = isSmall && (it.baselineY < domBase - 1.5);
            const subScript = isSmall && (it.baselineY > domBase + 1.2);
            const runColor = (ln.items.length > 1 && it.bold !== domItem.bold && opts.preserveBoxes !== false)
              ? _sampleInkColorFromCanvas(ctx, sampleScale, W, H, it.x, it.yTop, it.w, it.h)
              : lineColor;
            const prevRun = runs.length ? runs[runs.length - 1] : null;
            if (prevRun && prevRun.font === it.font && Math.abs(prevRun.fh - it.fh) < 0.4 && prevRun.bold === it.bold && prevRun.italic === it.italic && prevRun.color === runColor && prevRun.superScript === superScript && prevRun.subScript === subScript) {
              prevRun.text += txt;
            } else {
              runs.push({ text: txt, font: it.font, fh: it.fh, bold: it.bold, italic: it.italic, color: runColor, superScript, subScript });
            }
          }

          const boldChars = ln.items.filter(i => i.bold).reduce((s, i) => s + i.str.length, 0);
          const allChars = Math.max(1, ln.items.reduce((s, i) => s + i.str.length, 0));
          return {
            yTop: ln.yTop,
            yBot: ln.yBot,
            baselineY: domBase,
            xMin,
            xMax,
            fh: domFh,
            bold: boldChars > allChars * 0.55,
            color: lineColor,
            text: fullText.replace(/\s+/g, " ").trim(),
            runs,
            items: ln.items
          };
        }).filter(ln => ln.text);
      };

      const allLines = buildLines(spans);
      const headerLines = opts.preserveHeadersFooters !== false ? allLines.filter(l => l.yTop < Math.min(50, H * 0.068)) : [];
      const footerLines = opts.preserveHeadersFooters !== false ? allLines.filter(l => l.yBot > Math.max(H - 48, H * 0.932)) : [];
      const hdrSet = new Set(headerLines), ftrSet = new Set(footerLines);
      const bodyLines = allLines.filter(l => !hdrSet.has(l) && !ftrSet.has(l));

      if (bodyLines.length) {
        const minL = Math.min(...bodyLines.map(l => l.xMin));
        const maxR = Math.max(...bodyLines.map(l => l.xMax));
        const minT = Math.min(...bodyLines.map(l => l.yTop));
        const maxB = Math.max(...bodyLines.map(l => l.yBot));
        if (minL > 12 && minL < W * 0.25) marginSamples.left.push(minL);
        if (W - maxR > 12 && W - maxR < W * 0.25) marginSamples.right.push(W - maxR);
        if (minT > 16 && minT < H * 0.22) marginSamples.top.push(minT);
        if (H - maxB > 16 && H - maxB < H * 0.22) marginSamples.bottom.push(H - maxB);
      }

      // Check header/footer horizontal rules
      const headerRule = rules.find(r => r.y >= 16 && r.y <= Math.min(62, H * 0.085) && r.w > W * 0.5);
      const footerRule = rules.find(r => r.y >= Math.max(H - 58, H * 0.915) && r.y <= H - 14 && r.w > W * 0.5);

      // Helper: convert a list of lines (+ optional figures) inside a column range [colL, colR] into rich blocks
      const stitchColumnBlocks = (colSpansOrLines, colL, colR, colFigs = [], isAlreadyLines = true) => {
        const colLines = isAlreadyLines ? colSpansOrLines : buildLines(colSpansOrLines);
        const colW = Math.max(120, colR - colL);
        const blocks = [];
        let curPara = null;
        let curTable = null;

        const findContainingBox = (ln) => {
          const cx = (ln.xMin + ln.xMax) * 0.5, cy = (ln.yTop + ln.yBot) * 0.5;
          return boxes.find(b => cx >= b.x - 2 && cx <= b.x + b.w + 2 && cy >= b.y - 2 && cy <= b.y + b.h + 2 && b.h > 26 && b.w > colW * 0.65) || null;
        };
        const findBottomRule = (ln) => rules.find(r => r.y >= ln.yBot - 2 && r.y <= ln.yBot + 10 && r.x <= ln.xMin + 24 && (r.x + r.w) >= ln.xMax - 24 && r.w > colW * 0.45) || null;

        const inferAlign = (paraLines, boxObj) => {
          const bL = boxObj ? boxObj.x + 8 : colL;
          const bR = boxObj ? boxObj.x + boxObj.w - 8 : colR;
          const bW = Math.max(80, bR - bL);
          const first = paraLines[0];
          const midLine = (first.xMin + first.xMax) * 0.5;
          const midCol = (bL + bR) * 0.5;
          if (paraLines.length === 1) {
            if (Math.abs(midLine - midCol) < 12 && (first.xMax - first.xMin) < bW * 0.82 && first.xMin > bL + 16) return "CENTER";
            if (Math.abs(bR - first.xMax) < 10 && first.xMin > bL + bW * 0.35) return "RIGHT";
            return "LEFT";
          }
          // Multi-line: check if non-last lines touch both left & right edges -> JUSTIFIED!
          const nonLast = paraLines.slice(0, -1);
          const fullRightCount = nonLast.filter(l => (bR - l.xMax) <= 14).length;
          if (nonLast.length >= 2 && fullRightCount >= Math.ceil(nonLast.length * 0.65)) return "JUSTIFIED";
          const allCentered = paraLines.every(l => Math.abs(((l.xMin + l.xMax) * 0.5) - midCol) < 12 && (l.xMax - l.xMin) < bW * 0.86);
          if (allCentered) return "CENTER";
          return "LEFT";
        };

        const flushPara = () => {
          if (!curPara || !curPara.lines.length) { curPara = null; return; }
          const ls = curPara.lines;
          const boxObj = curPara.box;
          const align = inferAlign(ls, boxObj);
          const bL = boxObj ? boxObj.x + 8 : colL;

          // Measure line spacing from consecutive baselines
          let lineSpacing240 = 268; // ~1.12x default
          if (ls.length >= 2) {
            const gaps = [];
            for (let k = 1; k < ls.length; k++) {
              const dy = ls[k].baselineY - ls[k - 1].baselineY;
              if (dy > ls[k].fh * 0.9 && dy < ls[k].fh * 2.1) gaps.push(dy / Math.max(6, ls[k].fh));
            }
            if (gaps.length) {
              const med = gaps.sort((a, b) => a - b)[Math.floor(gaps.length / 2)];
              lineSpacing240 = Math.max(220, Math.min(420, Math.round(med * 235)));
            }
          }

          // Merge inline runs across wrapped lines + smart de-hyphenation
          const mergedRuns = [];
          ls.forEach((ln, li) => {
            ln.runs.forEach((r, ri) => {
              let txt = r.text;
              if (li > 0 && ri === 0 && mergedRuns.length) {
                const prev = mergedRuns[mergedRuns.length - 1];
                if (/[a-zA-Z]-$/.test(prev.text) && /^[a-z]/.test(txt.trimStart())) {
                  prev.text = prev.text.slice(0, -1);
                  txt = txt.trimStart();
                } else if (!prev.text.endsWith(" ") && !txt.startsWith(" ")) {
                  txt = " " + txt;
                }
              }
              const prev = mergedRuns.length ? mergedRuns[mergedRuns.length - 1] : null;
              if (prev && prev.font === r.font && Math.abs(prev.fh - r.fh) < 0.4 && prev.bold === r.bold && prev.italic === r.italic && prev.color === r.color && prev.superScript === r.superScript && prev.subScript === r.subScript) {
                prev.text += txt;
              } else {
                mergedRuns.push({ ...r, text: txt });
              }
            });
          });

          const firstIndentPt = Math.max(0, ls[0].xMin - bL);
          const restIndentPt = ls.length > 1 ? Math.max(0, Math.min(...ls.slice(1).map(l => l.xMin)) - bL) : firstIndentPt;
          const leftIndentPt = ls.length > 1 ? Math.min(firstIndentPt, restIndentPt) : (align === "LEFT" ? firstIndentPt : 0);
          const firstLineDeltaPt = ls.length > 1 && firstIndentPt - restIndentPt > 7 ? (firstIndentPt - restIndentPt) : 0;

          blocks.push({
            type: curPara.kind,
            yTop: ls[0].yTop,
            yBot: ls[ls.length - 1].yBot,
            align,
            lineSpacing240,
            leftIndentPt: leftIndentPt > 4 && leftIndentPt < colW * 0.4 ? leftIndentPt : 0,
            firstLineIndentPt: firstLineDeltaPt > 6 && firstLineDeltaPt < 48 ? firstLineDeltaPt : 0,
            spaceBeforePt: curPara.spaceBeforePt || 0,
            box: boxObj,
            bottomRule: findBottomRule(ls[ls.length - 1]),
            runs: mergedRuns,
            text: mergedRuns.map(r => r.text).join("").trim()
          });
          curPara = null;
        };

        const flushTable = () => {
          if (curTable && curTable.rawRows.length >= 2) {
            // Cluster X positions across all cells to build exact proportional columns
            const xs = [];
            curTable.rawRows.forEach(rr => rr.cells.forEach(c => xs.push(c.x)));
            xs.sort((a, b) => a - b);
            const colBounds = [];
            for (const x of xs) {
              if (!colBounds.length || x - colBounds[colBounds.length - 1] > 18) colBounds.push(x);
            }
            const nCols = Math.max(2, colBounds.length);
            const tRight = Math.max(colR, ...curTable.rawRows.map(rr => rr.xMax));
            const colWidthPts = colBounds.map((bx, idx) => Math.max(36, (idx < nCols - 1 ? colBounds[idx + 1] : tRight) - bx));
            const rows = curTable.rawRows.map((rr, ri) => {
              const out = Array.from({ length: nCols }, () => ({ text: "", runs: [], align: "LEFT" }));
              rr.cells.forEach(c => {
                let best = 0, bestD = Infinity;
                colBounds.forEach((bx, bi) => { const d = Math.abs(c.x - bx); if (d < bestD) { bestD = d; best = bi; } });
                out[best].text = out[best].text ? `${out[best].text} ${c.text}` : c.text;
                out[best].runs.push(...c.runs);
              });
              // Detect row shading from boxes
              const rowBox = boxes.find(b => rr.yTop >= b.y - 3 && rr.yBot <= b.y + b.h + 3 && b.fillHex);
              return { cells: out, isHeader: ri === 0 && (rr.bold || Boolean(rowBox)), fillHex: rowBox?.fillHex || (ri === 0 ? "F5EFE6" : (ri % 2 === 1 ? "FAF7F2" : null)) };
            });
            blocks.push({
              type: "table",
              yTop: curTable.rawRows[0].yTop,
              yBot: curTable.rawRows[curTable.rawRows.length - 1].yBot,
              colWidthPts,
              rows
            });
          } else if (curTable && curTable.rawRows.length === 1) {
            const rr = curTable.rawRows[0];
            blocks.push({ type: "paragraph", yTop: rr.yTop, yBot: rr.yBot, align: "LEFT", lineSpacing240: 268, leftIndentPt: 0, firstLineIndentPt: 0, spaceBeforePt: 4, box: null, bottomRule: null, runs: rr.line.runs, text: rr.line.text });
          }
          curTable = null;
        };

        for (let i = 0; i < colLines.length; i++) {
          const ln = colLines[i];
          const prevLn = i > 0 ? colLines[i - 1] : null;
          const yGap = prevLn ? (ln.yTop - prevLn.yBot) : 0;

          // Detect tabular row (>= 3 horizontally separated cells)
          const rowCells = [];
          let curC = { x: ln.items[0].x, xEnd: ln.items[0].xEnd, text: ln.items[0].str, runs: [{ text: ln.items[0].str, font: ln.items[0].font, fh: ln.items[0].fh, bold: ln.items[0].bold, italic: ln.items[0].italic, color: ln.color }] };
          for (let j = 1; j < ln.items.length; j++) {
            const it = ln.items[j];
            if (it.x - curC.xEnd >= 14) {
              rowCells.push(curC);
              curC = { x: it.x, xEnd: it.xEnd, text: it.str, runs: [{ text: it.str, font: it.font, fh: it.fh, bold: it.bold, italic: it.italic, color: ln.color }] };
            } else {
              const sep = (it.x - curC.xEnd > 1.5 && !curC.text.endsWith(" ") && !it.str.startsWith(" ")) ? " " : "";
              curC.text += sep + it.str;
              curC.runs.push({ text: sep + it.str, font: it.font, fh: it.fh, bold: it.bold, italic: it.italic, color: ln.color });
              curC.xEnd = Math.max(curC.xEnd, it.xEnd);
            }
          }
          rowCells.push(curC);

          if (rowCells.length >= 3) {
            flushPara();
            if (!curTable) curTable = { rawRows: [] };
            curTable.rawRows.push({ yTop: ln.yTop, yBot: ln.yBot, xMax: ln.xMax, bold: ln.bold, cells: rowCells, line: ln });
            continue;
          } else {
            flushTable();
          }

          const boxObj = findContainingBox(ln);
          const isH1 = ln.fh >= bodySize * 1.42 && ln.text.length < 180;
          const isH2 = !isH1 && ((ln.fh >= bodySize * 1.15) || (ln.bold && ln.text.length < 95 && yGap > 4));
          const isList = /^([•●▪◦\-*–]|\[\d+\]|\d+[\.\)])\s+/.test(ln.text);
          const isCaption = /^(Fig\.|Figure|Table|Scheme)\s*\d+/i.test(ln.text);

          if (isH1) {
            const sameH1 = curPara && curPara.kind === "h1" && Math.abs(ln.fh - curPara.lines[0].fh) < 1.2 && yGap < ln.fh * 0.9 && curPara.box === boxObj;
            if (sameH1) { curPara.lines.push(ln); continue; }
            flushPara();
            curPara = { kind: "h1", lines: [ln], box: boxObj, spaceBeforePt: Math.max(0, Math.min(20, yGap)) };
            continue;
          }
          if (isH2 && !isCaption) {
            flushPara();
            curPara = { kind: "h2", lines: [ln], box: boxObj, spaceBeforePt: Math.max(6, Math.min(18, yGap)) };
            flushPara();
            continue;
          }
          if (isList || isCaption) {
            flushPara();
            curPara = { kind: isCaption ? "caption" : "list", lines: [ln], box: boxObj, spaceBeforePt: Math.max(2, Math.min(12, yGap)) };
            continue;
          }

          const sameBox = curPara && curPara.box === boxObj;
          const sameSize = curPara && Math.abs(curPara.lines[0].fh - ln.fh) < 1.2;
          const startsNew = !curPara || curPara.kind === "h1" || !sameBox || !sameSize
            || yGap < -10 || yGap > ln.fh * 0.82
            || (curPara.lines.length >= 1 && (ln.xMin - curPara.lines[0].xMin) > 10 && prevLn && (colR - prevLn.xMax) > 30);

          if (startsNew) {
            flushPara();
            curPara = { kind: "paragraph", lines: [ln], box: boxObj, spaceBeforePt: Math.max(0, Math.min(16, yGap)) };
          } else {
            curPara.lines.push(ln);
          }
        }
        flushTable();
        flushPara();

        // Interleave figures at their EXACT vertical Y position!
        const allItems = [
          ...blocks,
          ...colFigs.map(f => ({ type: "figure", yTop: f.yTop, yBot: f.yTop + f.ptH, fig: f }))
        ].sort((a, b) => a.yTop - b.yTop);

        return allItems;
      };

      // Detect true 2-column vertical band vs full-width 1-column bands on this page!
      const midX = W * 0.5;
      const bodySpans = spans.filter(s => s.yTop >= Math.min(50, H * 0.068) && (s.yTop + s.h) <= Math.max(H - 48, H * 0.932));
      const leftSpans = bodySpans.filter(s => s.xEnd < midX - 5);
      const rightSpans = bodySpans.filter(s => s.x > midX + 5);
      // Exclude tabular rows (>=3 separated columns) from triggering 2-col prose mode
      const tableYSet = new Set();
      bodyLines.forEach(ln => {
        if (_splitLineIntoCells(ln.items, 14).length >= 3) {
          for (let y = Math.floor(ln.yTop) - 4; y <= Math.ceil(ln.yBot) + 4; y++) tableYSet.add(y);
        }
      });
      const proseLeft = leftSpans.filter(s => !tableYSet.has(Math.round(s.yTop)));
      const proseRight = rightSpans.filter(s => !tableYSet.has(Math.round(s.yTop)));

      const lLinesTest = buildLines(proseLeft);
      const rLinesTest = buildLines(proseRight);
      const overlapMinY = Math.max(
        lLinesTest.reduce((m, l) => Math.min(m, l.yTop), H),
        rLinesTest.reduce((m, l) => Math.min(m, l.yTop), H)
      );
      const overlapMaxY = Math.min(
        lLinesTest.reduce((m, l) => Math.max(m, l.yBot), 0),
        rLinesTest.reduce((m, l) => Math.max(m, l.yBot), 0)
      );
      const hasTwoCol = opts.preserveColumns !== false
        && lLinesTest.filter(l => l.yTop >= overlapMinY - 12 && l.yBot <= overlapMaxY + 12).length >= 4
        && rLinesTest.filter(l => l.yTop >= overlapMinY - 12 && l.yBot <= overlapMaxY + 12).length >= 4;

      const bands = [];
      const pageLeft = bodyLines.length ? Math.min(...bodyLines.map(l => l.xMin)) : 52;
      const pageRight = bodyLines.length ? Math.max(...bodyLines.map(l => l.xMax)) : W - 52;

      if (hasTwoCol) {
        const twoColStartY = Math.min(
          lLinesTest.find(l => l.yTop >= overlapMinY - 28)?.yTop ?? overlapMinY,
          rLinesTest.find(l => l.yTop >= overlapMinY - 28)?.yTop ?? overlapMinY
        ) - 4;
        const twoColEndY = Math.max(
          lLinesTest.reduce((m, l) => (l.yBot <= overlapMaxY + 48 ? Math.max(m, l.yBot) : m), overlapMaxY),
          rLinesTest.reduce((m, l) => (l.yBot <= overlapMaxY + 48 ? Math.max(m, l.yBot) : m), overlapMaxY)
        ) + 4;

        const topSpans = bodySpans.filter(s => s.yTop < twoColStartY);
        const midSpans = bodySpans.filter(s => s.yTop >= twoColStartY && s.yTop <= twoColEndY);
        const botSpans = bodySpans.filter(s => s.yTop > twoColEndY);
        const topFigs = figures.filter(f => f.yTop < twoColStartY);
        const midFigs = figures.filter(f => f.yTop >= twoColStartY && f.yTop <= twoColEndY);
        const botFigs = figures.filter(f => f.yTop > twoColEndY);

        if (topSpans.length || topFigs.length) {
          bands.push({ kind: "single", blocks: stitchColumnBlocks(topSpans, pageLeft, pageRight, topFigs, false) });
        }

        const colLSpans = midSpans.filter(s => (s.x + s.xEnd) * 0.5 < midX);
        const colRSpans = midSpans.filter(s => (s.x + s.xEnd) * 0.5 >= midX);
        const colLMax = colLSpans.length ? Math.max(...colLSpans.map(s => s.xEnd)) : midX - 10;
        const colRMin = colRSpans.length ? Math.min(...colRSpans.map(s => s.x)) : midX + 10;
        const gutterPt = Math.max(12, Math.min(48, colRMin - colLMax));
        const colLFigs = midFigs.filter(f => f.x + f.ptW * 0.5 < midX);
        const colRFigs = midFigs.filter(f => f.x + f.ptW * 0.5 >= midX);

        bands.push({
          kind: "two-col",
          gutterPt,
          leftBlocks: stitchColumnBlocks(colLSpans, pageLeft, colLMax, colLFigs, false),
          rightBlocks: stitchColumnBlocks(colRSpans, colRMin, pageRight, colRFigs, false)
        });

        if (botSpans.length || botFigs.length) {
          bands.push({ kind: "single", blocks: stitchColumnBlocks(botSpans, pageLeft, pageRight, botFigs, false) });
        }
      } else {
        bands.push({ kind: "single", blocks: stitchColumnBlocks(bodyLines, pageLeft, pageRight, figures, true) });
      }

      outPages.push({ pageNum: pNum, width: W, height: H, isTwoCol: hasTwoCol, headerLines, footerLines, headerRule, footerRule, bands });
    }

    const median = (arr, def) => {
      if (!arr.length) return def;
      const s = [...arr].sort((a, b) => a - b);
      return s[Math.floor(s.length / 2)];
    };
    const marginsPt = {
      left: Math.max(28, Math.min(96, Math.round(median(marginSamples.left, 50)))),
      right: Math.max(28, Math.min(96, Math.round(median(marginSamples.right, 50)))),
      top: Math.max(36, Math.min(96, Math.round(median(marginSamples.top, 54)))),
      bottom: Math.max(36, Math.min(96, Math.round(median(marginSamples.bottom, 52))))
    };

    return { pages: outPages, totalChars, marginsPt, isLikelyScanned: totalChars < pages.length * 25 };
  }

  // ============================================================================
  // 4.1 PDF -> OTHER FORMATS
  // ============================================================================

  // 1) PDF -> Genuine Word (.docx via docx@8.5.0) — High-Fidelity Template/Format Reconstruction
  async function convertPdfToDocx(pdfDoc, baseName, opts = {}) {
    const D = await ensureDocxLib();
    const mode = opts.mode || "flow"; // flow | visual | ocr
    const pageNums = opts.pages || Array.from({ length: pdfDoc.numPages }, (_, i) => i + 1);
    const sections = [];

    const makePageProps = (W, H, mPt, extra = {}) => ({
      page: {
        size: {
          width: Math.round(W * 20),
          height: Math.round(H * 20),
          orientation: W > H ? D.PageOrientation.LANDSCAPE : D.PageOrientation.PORTRAIT
        },
        margin: {
          top: Math.round(mPt.top * 20),
          right: Math.round(mPt.right * 20),
          bottom: Math.round(mPt.bottom * 20),
          left: Math.round(mPt.left * 20),
          header: 360,
          footer: 360
        }
      },
      ...extra
    });

    if (mode === "visual") {
      const dpi = Number(opts.dpi) || 250;
      const children = [];
      let firstW = 595.28, firstH = 841.89;
      for (let i = 0; i < pageNums.length; i++) {
        const pNum = pageNums[i];
        const img = await _renderPageToBlobAndBytes(pdfDoc, pNum, { dpi, format: "png" });
        if (i === 0) { firstW = img.ptW; firstH = img.ptH; }
        // Exact 1:1 full-page frame matching PDF dimensions (1 pt = 4/3 px in docx transformation!)
        const pxW = Math.round(img.ptW * (96 / 72));
        const pxH = Math.round(img.ptH * (96 / 72));
        children.push(new D.Paragraph({
          alignment: D.AlignmentType.CENTER,
          spacing: { before: 0, after: 0 },
          pageBreakBefore: i > 0,
          children: [new D.ImageRun({ data: img.bytes, transformation: { width: pxW, height: pxH } })]
        }));
      }
      sections.push({ properties: makePageProps(firstW, firstH, { top: 0, right: 0, bottom: 0, left: 0 }), children });
    } else if (mode === "ocr" && global.PdfOcrEngine) {
      const ocrRes = await global.PdfOcrEngine.runOcrOnPdf(pdfDoc, { pages: pageNums, lang: opts.ocrLang || "eng", onProgress: opts.onProgress });
      const children = [];
      ocrRes.pages.forEach((pg, idx) => {
        children.push(new D.Paragraph({ heading: D.HeadingLevel.HEADING_2, pageBreakBefore: idx > 0, children: [new D.TextRun({ text: `Page ${pg.pageNum}`, bold: true, font: "Calibri", size: 24 })] }));
        pg.text.split(/\n{2,}/).forEach(para => {
          const clean = para.replace(/\s+/g, " ").trim();
          if (clean) children.push(new D.Paragraph({ spacing: { after: 140, line: 276 }, children: [new D.TextRun({ text: clean, size: 22, font: "Times New Roman" })] }));
        });
      });
      sections.push({ properties: makePageProps(595.28, 841.89, { top: 54, right: 54, bottom: 54, left: 54 }), children });
    } else {
      // Mode A: High-Fidelity Exact Template, Font, Color, Alignment, Multi-Column, Table & Figure Reconstruction!
      const parsed = await extractRichPdfLayout(pdfDoc, pageNums, opts);
      if (parsed.isLikelyScanned && opts.autoOcrIfScanned && global.PdfOcrEngine) {
        return convertPdfToDocx(pdfDoc, baseName, { ...opts, mode: "ocr" });
      }

      const alignMap = {
        LEFT: D.AlignmentType.LEFT,
        CENTER: D.AlignmentType.CENTER,
        RIGHT: D.AlignmentType.RIGHT,
        JUSTIFIED: D.AlignmentType.JUSTIFIED
      };

      const buildTextRuns = (runs) => (runs || []).map(r => new D.TextRun({
        text: r.text,
        font: r.font || "Times New Roman",
        size: Math.max(12, Math.round((Number(r.fh) || 10) * 2)),
        bold: Boolean(r.bold),
        italics: Boolean(r.italic),
        color: _normHex6(r.color, "111827"),
        superScript: Boolean(r.superScript),
        subScript: Boolean(r.subScript)
      }));

      const buildBlocksToNodes = (blocks, maxContentPtW) => {
        const nodes = [];
        for (let bi = 0; bi < blocks.length; bi++) {
          const blk = blocks[bi];
          const prevBlk = bi > 0 ? blocks[bi - 1] : null;
          const nextBlk = bi + 1 < blocks.length ? blocks[bi + 1] : null;

          if (blk.type === "figure" && blk.fig) {
            const targetPtW = Math.min(maxContentPtW, blk.fig.ptW);
            const sc = targetPtW / Math.max(1, blk.fig.ptW);
            const pxW = Math.round(blk.fig.ptW * sc * (96 / 72));
            const pxH = Math.round(blk.fig.ptH * sc * (96 / 72));
            nodes.push(new D.Paragraph({
              alignment: D.AlignmentType.CENTER,
              spacing: { before: 100, after: 100 },
              children: [new D.ImageRun({ data: blk.fig.bytes, transformation: { width: pxW, height: pxH } })]
            }));
            continue;
          }

          if (blk.type === "table" && blk.rows?.length) {
            const sumPt = blk.colWidthPts.reduce((s, v) => s + v, 0) || maxContentPtW;
            const scaleToPage = Math.min(1, maxContentPtW / sumPt);
            const colTwips = blk.colWidthPts.map(w => Math.max(600, Math.round(w * scaleToPage * 20)));
            const totalTwips = colTwips.reduce((s, v) => s + v, 0);

            const tblRows = blk.rows.map((rObj, ri) => new D.TableRow({
              tableHeader: ri === 0,
              cantSplit: true,
              children: rObj.cells.map((cell, ci) => {
                const isNum = /^[\s+\-±−]?\d+([.,]\d+)?(%|eV|meV|A|Å)?$/i.test(cell.text.trim());
                const cellRuns = cell.runs.length
                  ? buildTextRuns(cell.runs)
                  : [new D.TextRun({ text: cell.text || "", bold: ri === 0, size: 18, font: "Arial" })];
                return new D.TableCell({
                  width: { size: colTwips[ci] || 1400, type: D.WidthType.DXA },
                  shading: rObj.fillHex ? { type: D.ShadingType.CLEAR, fill: _normHex6(rObj.fillHex, "F5EFE6"), color: "auto" } : undefined,
                  margins: { top: 65, bottom: 65, left: 95, right: 95 },
                  verticalAlign: D.VerticalAlign.CENTER,
                  children: [new D.Paragraph({
                    alignment: isNum && ri > 0 ? D.AlignmentType.RIGHT : D.AlignmentType.LEFT,
                    spacing: { before: 0, after: 0 },
                    children: cellRuns
                  })]
                });
              })
            }));

            nodes.push(new D.Table({
              width: { size: totalTwips, type: D.WidthType.DXA },
              columnWidths: colTwips,
              layout: D.TableLayoutType.FIXED,
              borders: {
                top: { style: D.BorderStyle.SINGLE, size: 10, color: "6B5A4D" },
                bottom: { style: D.BorderStyle.SINGLE, size: 10, color: "6B5A4D" },
                insideHorizontal: { style: D.BorderStyle.SINGLE, size: 4, color: "E5DDD2" },
                left: { style: D.BorderStyle.NONE, size: 0, color: "FFFFFF" },
                right: { style: D.BorderStyle.NONE, size: 0, color: "FFFFFF" },
                insideVertical: { style: D.BorderStyle.NONE, size: 0, color: "FFFFFF" }
              },
              rows: tblRows
            }));
            nodes.push(new D.Paragraph({ spacing: { before: 0, after: 100 }, children: [] }));
            continue;
          }

          // Paragraph / Heading / List / Caption with exact alignment, indent, spacing, box shading & rules!
          const inSamePrevBox = Boolean(blk.box && prevBlk && prevBlk.box === blk.box);
          const inSameNextBox = Boolean(blk.box && nextBlk && nextBlk.box === blk.box);
          const pOpts = {
            alignment: alignMap[blk.align] || D.AlignmentType.LEFT,
            spacing: {
              before: Math.round((blk.spaceBeforePt || (blk.type === "h1" ? 8 : blk.type === "h2" ? 7 : 2)) * 20),
              after: inSameNextBox ? 60 : Math.round((blk.type === "h1" ? 7 : blk.type === "h2" ? 4 : 5) * 20),
              line: blk.lineSpacing240 || 268
            },
            children: buildTextRuns(blk.runs)
          };

          if (blk.type === "h1") pOpts.heading = D.HeadingLevel.HEADING_1;
          else if (blk.type === "h2") pOpts.heading = D.HeadingLevel.HEADING_2;

          if (blk.leftIndentPt > 0 || blk.firstLineIndentPt > 0 || blk.type === "list") {
            pOpts.indent = {};
            const leftPt = blk.type === "list" ? Math.max(14, blk.leftIndentPt) : blk.leftIndentPt;
            if (leftPt > 0) pOpts.indent.left = Math.round(leftPt * 20);
            if (blk.firstLineIndentPt > 0) pOpts.indent.firstLine = Math.round(blk.firstLineIndentPt * 20);
          }

          if (blk.box && opts.preserveBoxes !== false) {
            if (blk.box.fillHex) {
              pOpts.shading = { type: D.ShadingType.CLEAR, fill: _normHex6(blk.box.fillHex, "FBF6EE"), color: "auto" };
            }
            const bCol = _normHex6(blk.box.borderHex || "D9C5AD", "D9C5AD");
            const bDef = { style: D.BorderStyle.SINGLE, size: 6, color: bCol, space: 6 };
            pOpts.border = {
              left: bDef,
              right: bDef,
              ...(inSamePrevBox ? {} : { top: bDef }),
              ...(inSameNextBox ? {} : { bottom: bDef })
            };
          } else if (blk.bottomRule && opts.preserveBoxes !== false) {
            pOpts.border = {
              bottom: { style: D.BorderStyle.SINGLE, size: 6, color: _normHex6(blk.bottomRule.color, "D9C5AD"), space: 4 }
            };
          }

          nodes.push(new D.Paragraph(pOpts));
        }
        return nodes;
      };

      const mPt = opts.preserveMargins !== false ? parsed.marginsPt : { top: 54, right: 54, bottom: 54, left: 54 };

      parsed.pages.forEach((pg, pIdx) => {
        const contentW = Math.max(240, pg.width - mPt.left - mPt.right);
        const headers = pg.headerLines.length ? {
          default: new D.Header({
            children: pg.headerLines.map((hl, hi) => new D.Paragraph({
              alignment: Math.abs(((hl.xMin + hl.xMax) * 0.5) - pg.width * 0.5) < 16 ? D.AlignmentType.CENTER : (pg.width - hl.xMax < 80 && hl.xMin > pg.width * 0.5 ? D.AlignmentType.RIGHT : D.AlignmentType.LEFT),
              border: (hi === pg.headerLines.length - 1 && pg.headerRule)
                ? { bottom: { style: D.BorderStyle.SINGLE, size: 4, color: _normHex6(pg.headerRule.color, "CBB8A1"), space: 3 } }
                : undefined,
              children: buildTextRuns(hl.runs)
            }))
          })
        } : undefined;

        const footers = pg.footerLines.length ? {
          default: new D.Footer({
            children: pg.footerLines.map((fl, fi) => new D.Paragraph({
              alignment: Math.abs(((fl.xMin + fl.xMax) * 0.5) - pg.width * 0.5) < 16 ? D.AlignmentType.CENTER : (pg.width - fl.xMax < 80 && fl.xMin > pg.width * 0.5 ? D.AlignmentType.RIGHT : D.AlignmentType.LEFT),
              border: (fi === 0 && pg.footerRule)
                ? { top: { style: D.BorderStyle.SINGLE, size: 4, color: _normHex6(pg.footerRule.color, "CBB8A1"), space: 3 } }
                : undefined,
              children: buildTextRuns(fl.runs)
            }))
          })
        } : undefined;

        pg.bands.forEach((band, bIdx) => {
          const isFirstBandOfPage = bIdx === 0;
          const secType = (pIdx === 0 && isFirstBandOfPage)
            ? undefined
            : (isFirstBandOfPage ? D.SectionType.NEXT_PAGE : D.SectionType.CONTINUOUS);

          if (band.kind === "two-col") {
            const colW = Math.max(120, (contentW - (band.gutterPt || 18)) / 2);
            const leftNodes = buildBlocksToNodes(band.leftBlocks, colW);
            const rightNodes = buildBlocksToNodes(band.rightBlocks, colW);
            // Insert explicit column break between left and right columns so Word mirrors exact PDF column split!
            const children = [
              ...leftNodes,
              ...(rightNodes.length ? [new D.Paragraph({ children: [new D.ColumnBreak()] })] : []),
              ...rightNodes
            ];
            if (!children.length) children.push(new D.Paragraph({ children: [] }));
            sections.push({
              properties: makePageProps(pg.width, pg.height, mPt, {
                ...(secType ? { type: secType } : {}),
                column: { count: 2, space: Math.round((band.gutterPt || 18) * 20), equalWidth: true }
              }),
              ...(headers ? { headers } : {}),
              ...(footers ? { footers } : {}),
              children
            });
          } else {
            const children = buildBlocksToNodes(band.blocks, contentW);
            if (!children.length) children.push(new D.Paragraph({ children: [] }));
            sections.push({
              properties: makePageProps(pg.width, pg.height, mPt, {
                ...(secType ? { type: secType } : {}),
                column: { count: 1 }
              }),
              ...(headers ? { headers } : {}),
              ...(footers ? { footers } : {}),
              children
            });
          }
        });
      });
    }

    if (!sections.length) {
      sections.push({ properties: makePageProps(595.28, 841.89, { top: 54, right: 54, bottom: 54, left: 54 }), children: [new D.Paragraph({ children: [new D.TextRun("No extractable content found.")] })] });
    }
    const wordDoc = new D.Document({
      creator: "Computational Database — PDF Studio Pro",
      title: baseName,
      sections
    });
    const blob = await D.Packer.toBlob(wordDoc);
    const outName = `${baseName.replace(/\.pdf$/i, "")}_${mode}.docx`;
    return { blob, filename: outName };
  }

  // 2) PDF -> Spatial Table Detector + Excel (.xlsx) & CSV (.csv)
  async function detectPdfTables(pdfDoc, opts = {}) {
    const yTol = Number(opts.yTol) || CONV_STATE.tablePreview.yTol || 4.5;
    const colGapMin = Number(opts.colGapMin) || CONV_STATE.tablePreview.colGapMin || 14;
    const tables = [];

    for (let p = 1; p <= pdfDoc.numPages; p++) {
      const page = await pdfDoc.getPage(p);
      const vp = page.getViewport({ scale: 1 });
      const tc = await page.getTextContent();
      const items = tc.items
        .filter(it => _cleanLigatures(it.str || "").trim())
        .map(it => ({
          str: _cleanLigatures(it.str).trim(),
          x: it.transform[4],
          y: vp.height - it.transform[5],
          xEnd: it.transform[4] + Math.max(4, it.width || it.str.length * 5)
        }))
        .sort((a, b) => (Math.abs(a.y - b.y) > yTol ? a.y - b.y : a.x - b.x));

      const rows = [];
      for (const it of items) {
        let row = rows.length ? rows[rows.length - 1] : null;
        if (!row || Math.abs(it.y - row.y) > yTol) {
          rows.push({ y: it.y, items: [it] });
        } else {
          row.items.push(it);
        }
      }

      // Extract contiguous multi-column blocks (2+ rows with >= 3 separated columns)
      let block = [];
      const flush = () => {
        if (block.length >= 2) {
          // Cluster X starts across all cells in this block to align columns consistently!
          const xs = [];
          block.forEach(r => r.cells.forEach(c => xs.push(c.x)));
          xs.sort((a, b) => a - b);
          const colBounds = [];
          for (const x of xs) {
            if (!colBounds.length || x - colBounds[colBounds.length - 1] > colGapMin * 1.4) {
              colBounds.push(x);
            }
          }
          const grid = block.map(r => {
            const outRow = new Array(colBounds.length).fill("");
            r.cells.forEach(c => {
              let best = 0, bestD = Infinity;
              colBounds.forEach((bx, bi) => { const d = Math.abs(c.x - bx); if (d < bestD) { bestD = d; best = bi; } });
              outRow[best] = outRow[best] ? `${outRow[best]} ${c.text}` : c.text;
            });
            return outRow;
          });
          tables.push({ pageNum: p, colBounds: colBounds.map(v => Math.round(v)), rows: grid });
        }
        block = [];
      };

      for (const r of rows) {
        r.items.sort((a, b) => a.x - b.x);
        const cells = [];
        let cur = { x: r.items[0].x, text: r.items[0].str, xEnd: r.items[0].xEnd };
        for (let i = 1; i < r.items.length; i++) {
          const it = r.items[i];
          if (it.x - cur.xEnd >= colGapMin) {
            cells.push(cur);
            cur = { x: it.x, text: it.str, xEnd: it.xEnd };
          } else {
            cur.text += " " + it.str;
            cur.xEnd = Math.max(cur.xEnd, it.xEnd);
          }
        }
        cells.push(cur);
        if (cells.length >= 3) block.push({ y: r.y, cells });
        else flush();
      }
      flush();
    }

    // Fallback: if no strict 3-col table found, build a 1-table-per-page line summary so export always succeeds
    if (!tables.length) {
      const parsed = await extractStructuredPdfBlocks(pdfDoc);
      parsed.pages.forEach(pg => {
        const rows = [["Page", "Block Type", "Content"]];
        pg.blocks.forEach(b => rows.push([String(pg.pageNum), b.type, b.text || (b.rows ? b.rows.map(r => r.join(" | ")).join("; ") : "")]));
        tables.push({ pageNum: pg.pageNum, colBounds: [48, 120, 220], rows });
      });
    }

    CONV_STATE.tablePreview.pages = tables;
    CONV_STATE.tablePreview.selectedTableIdx = 0;
    return tables;
  }

  async function convertPdfToExcelOrCsv(pdfDoc, baseName, format = "xlsx", opts = {}) {
    const tables = (opts.useExistingPreview && CONV_STATE.tablePreview.pages.length)
      ? CONV_STATE.tablePreview.pages
      : await detectPdfTables(pdfDoc, opts);
    const cleanBase = baseName.replace(/\.pdf$/i, "");

    if (format === "csv") {
      const escCsv = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
      const lines = [];
      tables.forEach((t, ti) => {
        if (tables.length > 1) lines.push(`"--- Table ${ti + 1} (Page ${t.pageNum}) ---"`);
        t.rows.forEach(r => lines.push(r.map(escCsv).join(",")));
        lines.push("");
      });
      return { blob: new Blob(["\uFEFF" + lines.join("\n")], { type: "text/csv;charset=utf-8" }), filename: `${cleanBase}_tables.csv`, tableCount: tables.length };
    }

    const XLSX = await ensureXlsx();
    const wb = XLSX.utils.book_new();
    tables.forEach((t, ti) => {
      const ws = XLSX.utils.aoa_to_sheet(t.rows);
      ws["!cols"] = (t.rows[0] || []).map((_, ci) => ({
        wch: Math.min(48, Math.max(10, ...t.rows.map(r => String(r[ci] || "").length + 2)))
      }));
      XLSX.utils.book_append_sheet(wb, ws, `Table_${ti + 1}_P${t.pageNum}`.slice(0, 31));
    });
    const outArr = XLSX.write(wb, { bookType: "xlsx", type: "array" });
    return {
      blob: new Blob([outArr], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }),
      filename: `${cleanBase}_tables.xlsx`,
      tableCount: tables.length
    };
  }

  // 3) PDF -> PowerPoint (.pptx via PptxGenJS)
  async function convertPdfToPptx(pdfDoc, baseName, opts = {}) {
    const PptxGenJS = await ensurePptxLib();
    const pptx = new PptxGenJS();
    const ratio = opts.aspect || "16:9";
    pptx.layout = ratio === "4:3" ? "LAYOUT_4x3" : "LAYOUT_16x9";
    const slideW = ratio === "4:3" ? 10 : 13.333;
    const slideH = ratio === "4:3" ? 7.5 : 7.5;
    const pageNums = opts.pages || Array.from({ length: pdfDoc.numPages }, (_, i) => i + 1);
    const mode = opts.mode || "image"; // image | editable

    if (mode === "editable") {
      const parsed = await extractStructuredPdfBlocks(pdfDoc, pageNums);
      for (const pg of parsed.pages) {
        const slide = pptx.addSlide();
        slide.background = { color: "FFFDF9" };
        const heading = pg.blocks.find(b => b.type === "h1" || b.type === "h2");
        slide.addText(heading ? heading.text : `${baseName} — Page ${pg.pageNum}`, {
          x: 0.5, y: 0.35, w: slideW - 1.0, h: 0.65,
          fontSize: 20, bold: true, color: "9A3412", fontFace: "Georgia"
        });
        const bodyLines = pg.blocks
          .filter(b => b !== heading)
          .map(b => b.text || (b.rows ? b.rows.map(r => r.join(" | ")).join("\n") : ""))
          .filter(Boolean)
          .slice(0, 10);
        const hasFig = pg.figures && pg.figures.length > 0;
        if (bodyLines.length) {
          slide.addText(bodyLines.join("\n\n").slice(0, 1600), {
            x: 0.5, y: 1.15, w: hasFig ? (slideW * 0.52) : (slideW - 1.0), h: slideH - 1.6,
            fontSize: 12.5, color: "2A1F18", valign: "top", fontFace: "Calibri"
          });
        }
        if (hasFig) {
          const fig = pg.figures[0];
          slide.addImage({ data: fig.dataUrl, x: slideW * 0.56, y: 1.2, w: slideW * 0.4, h: Math.min(5.4, (slideW * 0.4) * (fig.height / fig.width)) });
        }
      }
    } else {
      for (const pNum of pageNums) {
        const img = await _renderPageToBlobAndBytes(pdfDoc, pNum, { dpi: Number(opts.dpi) || 180, format: "png" });
        const slide = pptx.addSlide();
        slide.background = { color: "FFFFFF" };
        const sc = Math.min((slideW - 0.4) / img.ptW, (slideH - 0.4) / img.ptH);
        const w = img.ptW * sc, h = img.ptH * sc;
        slide.addImage({ data: img.dataUrl, x: (slideW - w) / 2, y: (slideH - h) / 2, w, h });
      }
    }

    const blob = await pptx.write({ outputType: "blob" });
    return { blob, filename: `${baseName.replace(/\.pdf$/i, "")}_${mode}.pptx` };
  }

  // 4) PDF -> Images (.png / .jpg / .webp at 150/300/600 DPI -> single image or .zip)
  async function convertPdfToImages(pdfDoc, baseName, opts = {}) {
    const format = opts.format || "png";
    const dpi = Number(opts.dpi) || 300;
    const quality = Number(opts.quality) || 0.92;
    const transparent = Boolean(opts.transparent && format === "png");
    const pageNums = opts.pages || Array.from({ length: pdfDoc.numPages }, (_, i) => i + 1);
    const cleanBase = baseName.replace(/\.pdf$/i, "");

    if (pageNums.length === 1) {
      const r = await _renderPageToBlobAndBytes(pdfDoc, pageNums[0], { dpi, format, quality, transparent });
      return { blob: r.blob, filename: `${cleanBase}_p${pageNums[0]}_${dpi}dpi.${format}`, count: 1 };
    }

    const JSZip = await ensureJSZip();
    const zip = new JSZip();
    for (const pNum of pageNums) {
      const r = await _renderPageToBlobAndBytes(pdfDoc, pNum, { dpi, format, quality, transparent });
      zip.file(`${cleanBase}_page_${String(pNum).padStart(3, "0")}.${format}`, r.bytes);
    }
    const zipBlob = await zip.generateAsync({ type: "blob" });
    return { blob: zipBlob, filename: `${cleanBase}_${dpi}dpi_${format}_${pageNums.length}p.zip`, count: pageNums.length };
  }

  // 5) PDF -> Markdown / HTML / TXT / JSON
  async function convertPdfToMarkup(pdfDoc, baseName, format = "md") {
    const parsed = await extractStructuredPdfBlocks(pdfDoc);
    const cleanBase = baseName.replace(/\.pdf$/i, "");

    if (format === "json") {
      const payload = {
        document: baseName,
        pageCount: pdfDoc.numPages,
        extractedAt: new Date().toISOString(),
        pages: parsed.pages.map(pg => ({
          page: pg.pageNum, twoColumnDetected: pg.isTwoCol,
          blocks: pg.blocks, figureCount: pg.figures.length
        }))
      };
      return { blob: new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" }), filename: `${cleanBase}.json` };
    }

    if (format === "txt") {
      const txt = parsed.pages.map(pg =>
        `=== Page ${pg.pageNum} ===\n\n` + pg.blocks.map(b => b.type === "table" ? b.rows.map(r => r.join("\t")).join("\n") : b.text).join("\n\n")
      ).join("\n\n");
      return { blob: new Blob([txt], { type: "text/plain;charset=utf-8" }), filename: `${cleanBase}.txt` };
    }

    if (format === "html") {
      const body = parsed.pages.map(pg => {
        const inner = pg.blocks.map(b => {
          if (b.type === "h1") return `<h1>${_esc(b.text)}</h1>`;
          if (b.type === "h2") return `<h2>${_esc(b.text)}</h2>`;
          if (b.type === "list") return `<li>${_esc(b.text)}</li>`;
          if (b.type === "table") {
            return `<table>${b.rows.map((r, ri) => `<tr>${r.map(c => ri === 0 ? `<th>${_esc(c)}</th>` : `<td>${_esc(c)}</td>`).join("")}</tr>`).join("")}</table>`;
          }
          return `<p>${_esc(b.text)}</p>`;
        }).join("\n");
        const imgs = (pg.figures || []).map(f => `<figure><img src="${f.dataUrl}" style="max-width:100%;height:auto;"/></figure>`).join("\n");
        return `<section class="pdf-page"><h3>Page ${pg.pageNum}</h3>\n${inner}\n${imgs}</section>`;
      }).join("\n<hr/>\n");
      const html = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"/><title>${_esc(cleanBase)}</title><style>body{font-family:Georgia,serif;max-width:860px;margin:28px auto;line-height:1.65;color:#1e293b;padding:0 18px;}h1,h2{color:#9a3412;}table{border-collapse:collapse;width:100%;margin:14px 0;}th,td{border:1px solid #cbd5e1;padding:6px 9px;text-align:left;}th{background:#faf5ee;}</style></head><body>${body}</body></html>`;
      return { blob: new Blob([html], { type: "text/html;charset=utf-8" }), filename: `${cleanBase}.html` };
    }

    // Markdown (.md)
    const md = parsed.pages.map(pg => {
      const parts = pg.blocks.map(b => {
        if (b.type === "h1") return `# ${b.text}`;
        if (b.type === "h2") return `## ${b.text}`;
        if (b.type === "list") return `- ${b.text.replace(/^([•●▪◦\-*–])\s*/, "")}`;
        if (b.type === "table" && b.rows.length) {
          const cols = Math.max(...b.rows.map(r => r.length));
          const hdr = "| " + Array.from({ length: cols }, (_, i) => b.rows[0][i] || "").join(" | ") + " |";
          const sep = "| " + Array.from({ length: cols }, () => "---").join(" | ") + " |";
          const rest = b.rows.slice(1).map(r => "| " + Array.from({ length: cols }, (_, i) => r[i] || "").join(" | ") + " |").join("\n");
          return `${hdr}\n${sep}\n${rest}`;
        }
        return b.text;
      });
      return `<!-- Page ${pg.pageNum} -->\n\n` + parts.join("\n\n");
    }).join("\n\n---\n\n");
    return { blob: new Blob([md], { type: "text/markdown;charset=utf-8" }), filename: `${cleanBase}.md` };
  }

  // ============================================================================
  // 4.2 OTHER FORMATS -> GENUINE PAGINATED PDF
  // ============================================================================

  // Helper: Render rich styled HTML (from Mammoth .docx OR Markdown+KaTeX) cleanly into paginated PDF via pdf-lib!
  async function _renderHtmlElementToPaginatedPdf(htmlContent, opts = {}) {
    const { PDFDocument } = await _core().ensurePdfLib();
    const pageSize = opts.pageSize === "letter" ? { w: 612, h: 792 } : { w: 595.28, h: 841.89 };
    const marginPt = Number(opts.marginPt) || 44;

    // Try html2pdf/html2canvas if loaded for full CSS/KaTeX/table/image visual fidelity!
    if (global.html2pdf && typeof global.html2pdf === "function") {
      const host = document.createElement("div");
      host.style.cssText = "position:fixed;left:-99999px;top:0;width:740px;background:#ffffff;color:#1e293b;padding:24px 32px;font-family:Georgia,'Times New Roman',serif;font-size:13.5px;line-height:1.62;box-sizing:border-box;";
      host.innerHTML = `<style>h1,h2,h3{color:#9a3412;margin:14px 0 8px;line-height:1.28;}h1{font-size:21px;border-bottom:1.5px solid #e4d8c8;padding-bottom:6px;}h2{font-size:16.5px;}table{border-collapse:collapse;width:100%;margin:10px 0;font-size:12px;}th,td{border:1px solid #cbd5e1;padding:5px 8px;text-align:left;}th{background:#faf5ee;font-weight:700;}pre,code{font-family:Consolas,monospace;background:#f8fafc;border-radius:4px;}pre{padding:9px 12px;border:1px solid #e2e8f0;white-space:pre-wrap;font-size:11.5px;}img{max-width:100%;height:auto;}</style>${htmlContent}`;
      document.body.appendChild(host);
      try {
        const ab = await global.html2pdf().set({
          margin: [marginPt * 0.3527, marginPt * 0.3527, marginPt * 0.3527, marginPt * 0.3527],
          image: { type: "jpeg", quality: 0.94 },
          html2canvas: { scale: 2, useCORS: true, logging: false },
          jsPDF: { unit: "mm", format: opts.pageSize === "letter" ? "letter" : "a4", orientation: "portrait" }
        }).from(host).outputPdf("arraybuffer");
        host.remove();
        const bytes = new Uint8Array(ab);
        if (bytes.byteLength > 500) return bytes;
      } catch (_) {
        host.remove();
      }
    }

    // Pure pdf-lib crisp vector fallback (always succeeds even offline/without html2canvas!)
    const pdfDoc = await PDFDocument.create();
    const { StandardFonts, rgb } = await _core().ensurePdfLib();
    const font = await pdfDoc.embedFont(StandardFonts.TimesRoman);
    const fontB = await pdfDoc.embedFont(StandardFonts.TimesRomanBold);
    const tmp = document.createElement("div");
    tmp.innerHTML = htmlContent;
    const textBlocks = (tmp.innerText || tmp.textContent || "").split(/\n+/);

    let page = pdfDoc.addPage([pageSize.w, pageSize.h]);
    let y = pageSize.h - marginPt;
    const maxW = pageSize.w - marginPt * 2;
    const safeAscii = (t) => String(t || "").replace(/[^\x20-\x7E]/g, " ");

    for (const raw of textBlocks) {
      const lineTxt = safeAscii(raw).trim();
      if (!lineTxt) { y -= 8; continue; }
      const words = lineTxt.split(/\s+/);
      let line = "";
      for (const w of words) {
        const test = line ? `${line} ${w}` : w;
        if (font.widthOfTextAtSize(test, 11) > maxW && line) {
          if (y < marginPt + 16) { page = pdfDoc.addPage([pageSize.w, pageSize.h]); y = pageSize.h - marginPt; }
          page.drawText(line, { x: marginPt, y, size: 11, font, color: rgb(0.12, 0.1, 0.08) });
          y -= 16;
          line = w;
        } else {
          line = test;
        }
      }
      if (line) {
        if (y < marginPt + 16) { page = pdfDoc.addPage([pageSize.w, pageSize.h]); y = pageSize.h - marginPt; }
        page.drawText(line, { x: marginPt, y, size: 11, font: line.length < 70 ? fontB : font, color: rgb(0.12, 0.1, 0.08) });
        y -= 18;
      }
    }
    return pdfDoc.save();
  }

  // 1) Word (.docx) -> PDF (via Mammoth.js)
  async function convertDocxToPdf(fileOrArrayBuffer, baseName = "Document", opts = {}) {
    const mammoth = await ensureMammoth();
    const ab = fileOrArrayBuffer instanceof ArrayBuffer ? fileOrArrayBuffer : await fileOrArrayBuffer.arrayBuffer();
    const res = await mammoth.convertToHtml({ arrayBuffer: ab });
    const bytes = await _renderHtmlElementToPaginatedPdf(res.value || "<p>(Empty document)</p>", opts);
    return { blob: new Blob([bytes], { type: "application/pdf" }), bytes, filename: `${baseName.replace(/\.docx$/i, "")}.pdf` };
  }

  // 2) Batch Images -> PDF (via pdf-lib, supports PNG/JPG/WebP/BMP/SVG!)
  async function convertImagesToPdf(imgItems, opts = {}) {
    if (!imgItems || !imgItems.length) throw new Error("Add at least one image.");
    const { PDFDocument } = await _core().ensurePdfLib();
    const pdfDoc = await PDFDocument.create();
    const pageSizeMode = opts.pageSize || "a4"; // fit | a4 | letter
    const orient = opts.orientation || "auto";  // auto | portrait | landscape
    const rawM = opts.margin ?? opts.marginPt;
    const margin = Number.isFinite(Number(rawM)) ? Number(rawM) : 24;

    for (const item of imgItems) {
      // Normalize any image (PNG, JPG, WebP, BMP, SVG) through an offscreen canvas -> crisp PNG/JPEG bytes
      const loaded = await new Promise((resolve, reject) => {
        const im = new Image();
        im.onload = () => resolve(im);
        im.onerror = () => reject(new Error(`Cannot decode image ${item.name}`));
        im.src = item.dataUrl;
      });
      const cv = document.createElement("canvas");
      cv.width = loaded.naturalWidth || loaded.width || 800;
      cv.height = loaded.naturalHeight || loaded.height || 600;
      const ctx = cv.getContext("2d");
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, cv.width, cv.height);
      ctx.drawImage(loaded, 0, 0);
      const isJpg = /\.jpe?g$/i.test(item.name || "");
      const url = cv.toDataURL(isJpg ? "image/jpeg" : "image/png", 0.94);
      const rawBytes = Uint8Array.from(atob(url.split(",")[1]), c => c.charCodeAt(0));
      const embedded = isJpg ? await pdfDoc.embedJpg(rawBytes) : await pdfDoc.embedPng(rawBytes);

      let pw, ph;
      if (pageSizeMode === "fit") {
        pw = embedded.width * 0.75;
        ph = embedded.height * 0.75;
        const page = pdfDoc.addPage([pw, ph]);
        page.drawImage(embedded, { x: 0, y: 0, width: pw, height: ph });
      } else {
        const base = pageSizeMode === "letter" ? { w: 612, h: 792 } : { w: 595.28, h: 841.89 };
        const isLand = orient === "landscape" || (orient === "auto" && embedded.width > embedded.height);
        pw = isLand ? base.h : base.w;
        ph = isLand ? base.w : base.h;
        const page = pdfDoc.addPage([pw, ph]);
        const availW = pw - margin * 2, availH = ph - margin * 2;
        const sc = Math.min(availW / embedded.width, availH / embedded.height);
        const dw = embedded.width * sc, dh = embedded.height * sc;
        page.drawImage(embedded, { x: (pw - dw) / 2, y: (ph - dh) / 2, width: dw, height: dh });
      }
    }

    const bytes = await pdfDoc.save();
    return { blob: new Blob([bytes], { type: "application/pdf" }), bytes, filename: `Images_Combined_${imgItems.length}p.pdf` };
  }

  // 3) Markdown / HTML / Plain Text -> PDF (with KaTeX math, tables & code blocks!)
  function renderMarkdownToHtmlWithKatex(mdText) {
    let text = String(mdText || "");
    const mathSlots = [];
    // Protect display math $$...$$ and inline math $...$
    if (global.katex) {
      text = text.replace(/\$\$([\s\S]+?)\$\$/g, (_, eq) => {
        const idx = mathSlots.length;
        try { mathSlots.push(`<div style="text-align:center;margin:10px 0;">${global.katex.renderToString(eq.trim(), { displayMode: true, throwOnError: false })}</div>`); }
        catch (_) { mathSlots.push(`<code>${_esc(eq)}</code>`); }
        return `@@MATH_${idx}@@`;
      });
      text = text.replace(/\$([^\$\n]+?)\$/g, (_, eq) => {
        const idx = mathSlots.length;
        try { mathSlots.push(global.katex.renderToString(eq.trim(), { displayMode: false, throwOnError: false })); }
        catch (_) { mathSlots.push(`<code>${_esc(eq)}</code>`); }
        return `@@MATH_${idx}@@`;
      });
    }

    // Fenced code blocks
    const codeSlots = [];
    text = text.replace(/```(\w*)\n([\s\S]*?)```/g, (_, lang, code) => {
      const idx = codeSlots.length;
      codeSlots.push(`<pre><code>${_esc(code)}</code></pre>`);
      return `@@CODE_${idx}@@`;
    });

    // Basic Markdown lines -> HTML (headings, tables, lists, bold/italic, inline code)
    const lines = text.split(/\r?\n/);
    const out = [];
    let inTable = false, tableRows = [];
    const flushTable = () => {
      if (!inTable) return;
      const htmlRows = tableRows.filter(r => !/^\|?\s*[-:]+\s*\|/.test(r)).map((r, ri) => {
        const cells = r.replace(/^\||\|$/g, "").split("|").map(c => c.trim());
        return `<tr>${cells.map(c => ri === 0 ? `<th>${_inlineMd(c)}</th>` : `<td>${_inlineMd(c)}</td>`).join("")}</tr>`;
      }).join("");
      out.push(`<table>${htmlRows}</table>`);
      inTable = false; tableRows = [];
    };
    const _inlineMd = (s) => _esc(s)
      .replace(/`([^`]+)`/g, "<code>$1</code>")
      .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
      .replace(/\*([^*]+)\*/g, "<em>$1</em>");

    for (const ln of lines) {
      if (/^\|.*\|/.test(ln.trim())) { inTable = true; tableRows.push(ln.trim()); continue; }
      flushTable();
      if (/^###\s+/.test(ln)) out.push(`<h3>${_inlineMd(ln.replace(/^###\s+/, ""))}</h3>`);
      else if (/^##\s+/.test(ln)) out.push(`<h2>${_inlineMd(ln.replace(/^##\s+/, ""))}</h2>`);
      else if (/^#\s+/.test(ln)) out.push(`<h1>${_inlineMd(ln.replace(/^#\s+/, ""))}</h1>`);
      else if (/^\s*[-*]\s+/.test(ln)) out.push(`<li>${_inlineMd(ln.replace(/^\s*[-*]\s+/, ""))}</li>`);
      else if (ln.trim()) out.push(`<p>${_inlineMd(ln)}</p>`);
    }
    flushTable();

    let html = out.join("\n");
    codeSlots.forEach((c, i) => { html = html.replace(`@@CODE_${i}@@`, c); });
    mathSlots.forEach((m, i) => { html = html.replace(`@@MATH_${i}@@`, m); });
    return html;
  }

  async function convertMarkupToPdf(textContent, kind = "md", baseName = "Document", opts = {}) {
    const html = kind === "html"
      ? String(textContent || "")
      : kind === "txt"
        ? `<pre style="white-space:pre-wrap;font-family:Consolas,monospace;font-size:11.5px;">${_esc(textContent)}</pre>`
        : renderMarkdownToHtmlWithKatex(textContent);
    const bytes = await _renderHtmlElementToPaginatedPdf(html, opts);
    return { blob: new Blob([bytes], { type: "application/pdf" }), bytes, filename: `${baseName.replace(/\.(md|html?|txt)$/i, "")}.pdf` };
  }

  // 4) Excel (.xlsx) & CSV -> Paginated Tabular PDF (with repeating header rows!)
  async function convertSpreadsheetToPdf(fileOrText, fileName = "Sheet.xlsx", opts = {}) {
    let sheets = [];
    if (/\.csv$/i.test(fileName) || typeof fileOrText === "string") {
      const text = typeof fileOrText === "string" ? fileOrText : await fileOrText.text();
      const rows = _parseCsvRows(text);
      sheets.push({ name: fileName.replace(/\.csv$/i, ""), rows });
    } else {
      const XLSX = await ensureXlsx();
      const wb = XLSX.read(await fileOrText.arrayBuffer(), { type: "array" });
      const targetNames = opts.sheetName && wb.SheetNames.includes(opts.sheetName) ? [opts.sheetName] : wb.SheetNames;
      targetNames.forEach(sn => {
        const aoa = XLSX.utils.sheet_to_json(wb.Sheets[sn], { header: 1, defval: "" });
        if (aoa.length) sheets.push({ name: sn, rows: aoa });
      });
    }

    const { PDFDocument, StandardFonts, rgb } = await _core().ensurePdfLib();
    const pdfDoc = await PDFDocument.create();
    const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
    const fontB = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
    const isLand = opts.orientation !== "portrait";
    const W = isLand ? 841.89 : 595.28, H = isLand ? 595.28 : 841.89;
    const margin = 36, rowH = 18;
    const safeAscii = (s) => String(s ?? "").replace(/[^\x20-\x7E]/g, " ");

    for (const sh of sheets) {
      const rows = sh.rows.filter(r => r.some(c => String(c ?? "").trim() !== ""));
      if (!rows.length) continue;
      const nCols = Math.max(1, ...rows.map(r => r.length));
      const colW = (W - margin * 2) / nCols;
      const headerRow = rows[0];

      const startPage = (pgTitle) => {
        const pg = pdfDoc.addPage([W, H]);
        pg.drawText(safeAscii(pgTitle), { x: margin, y: H - margin + 6, size: 12, font: fontB, color: rgb(0.6, 0.25, 0.05) });
        // Draw repeating header bar
        const hy = H - margin - 18;
        pg.drawRectangle({ x: margin, y: hy - 4, width: W - margin * 2, height: rowH, color: rgb(0.95, 0.91, 0.85) });
        for (let c = 0; c < nCols; c++) {
          const txt = safeAscii(headerRow[c]).slice(0, Math.max(4, Math.floor(colW / 5.4)));
          pg.drawText(txt, { x: margin + c * colW + 4, y: hy, size: 8.8, font: fontB, color: rgb(0.14, 0.1, 0.08) });
        }
        return { pg, y: hy - rowH };
      };

      let cur = startPage(`Sheet: ${sh.name}`);
      for (let ri = 1; ri < rows.length; ri++) {
        if (cur.y < margin + 12) cur = startPage(`Sheet: ${sh.name} (cont.)`);
        if (ri % 2 === 0) {
          cur.pg.drawRectangle({ x: margin, y: cur.y - 4, width: W - margin * 2, height: rowH, color: rgb(0.985, 0.975, 0.96) });
        }
        const r = rows[ri];
        for (let c = 0; c < nCols; c++) {
          const txt = safeAscii(r[c]).slice(0, Math.max(4, Math.floor(colW / 5.2)));
          cur.pg.drawText(txt, { x: margin + c * colW + 4, y: cur.y, size: 8.5, font, color: rgb(0.18, 0.15, 0.12) });
        }
        cur.y -= rowH;
      }
    }

    const bytes = await pdfDoc.save();
    return { blob: new Blob([bytes], { type: "application/pdf" }), bytes, filename: `${fileName.replace(/\.(xlsx?|csv)$/i, "")}.pdf` };
  }

  function _parseCsvRows(text) {
    const rows = [];
    let row = [], cell = "", inQ = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (inQ) {
        if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
        else if (ch === '"') inQ = false;
        else cell += ch;
      } else if (ch === '"') {
        inQ = true;
      } else if (ch === ",") {
        row.push(cell.trim()); cell = "";
      } else if (ch === "\n") {
        row.push(cell.trim()); rows.push(row); row = []; cell = "";
      } else if (ch !== "\r") {
        cell += ch;
      }
    }
    if (cell.length || row.length) { row.push(cell.trim()); rows.push(row); }
    return rows;
  }

  // ============================================================================
  // 4.3 CROSS-FORMAT DOCUMENT & IMAGE UTILITIES
  // ============================================================================
  async function crossConvertDocument(file, targetFmt) {
    const ext = (file.name.split(".").pop() || "").toLowerCase();
    const base = file.name.replace(/\.[^.]+$/, "");

    if (ext === "docx") {
      const mammoth = await ensureMammoth();
      const ab = await file.arrayBuffer();
      if (targetFmt === "txt") {
        const r = await mammoth.extractRawText({ arrayBuffer: ab });
        return { blob: new Blob([r.value], { type: "text/plain;charset=utf-8" }), filename: `${base}.txt` };
      }
      const r = await mammoth.convertToHtml({ arrayBuffer: ab });
      if (targetFmt === "html") {
        const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${_esc(base)}</title></head><body>${r.value}</body></html>`;
        return { blob: new Blob([html], { type: "text/html;charset=utf-8" }), filename: `${base}.html` };
      }
      // HTML -> clean Markdown
      const md = r.value
        .replace(/<h1[^>]*>(.*?)<\/h1>/gi, "# $1\n\n")
        .replace(/<h2[^>]*>(.*?)<\/h2>/gi, "## $1\n\n")
        .replace(/<h3[^>]*>(.*?)<\/h3>/gi, "### $1\n\n")
        .replace(/<strong[^>]*>(.*?)<\/strong>/gi, "**$1**")
        .replace(/<em[^>]*>(.*?)<\/em>/gi, "*$1*")
        .replace(/<li[^>]*>(.*?)<\/li>/gi, "- $1\n")
        .replace(/<p[^>]*>(.*?)<\/p>/gi, "$1\n\n")
        .replace(/<[^>]+>/g, "")
        .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
      return { blob: new Blob([md.trim()], { type: "text/markdown;charset=utf-8" }), filename: `${base}.md` };
    }

    if (ext === "md" || ext === "markdown" || ext === "txt") {
      const text = await file.text();
      if (targetFmt === "html") {
        const body = renderMarkdownToHtmlWithKatex(text);
        const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${_esc(base)}</title></head><body style="max-width:840px;margin:24px auto;font-family:Georgia,serif;line-height:1.6;">${body}</body></html>`;
        return { blob: new Blob([html], { type: "text/html;charset=utf-8" }), filename: `${base}.html` };
      }
      if (targetFmt === "docx") {
        const D = await ensureDocxLib();
        const children = text.split(/\r?\n/).map(ln => {
          if (/^#\s+/.test(ln)) return new D.Paragraph({ heading: D.HeadingLevel.HEADING_1, children: [new D.TextRun({ text: ln.replace(/^#\s+/, ""), bold: true, size: 30 })] });
          if (/^##\s+/.test(ln)) return new D.Paragraph({ heading: D.HeadingLevel.HEADING_2, children: [new D.TextRun({ text: ln.replace(/^##\s+/, ""), bold: true, size: 24 })] });
          return new D.Paragraph({ spacing: { after: 100 }, children: [new D.TextRun({ text: ln, size: 22 })] });
        });
        const doc = new D.Document({ sections: [{ children }] });
        return { blob: await D.Packer.toBlob(doc), filename: `${base}.docx` };
      }
    }

    if (ext === "xlsx" || ext === "xls" || ext === "csv" || ext === "json") {
      const XLSX = await ensureXlsx();
      let wb;
      if (ext === "json") {
        const data = JSON.parse(await file.text());
        const arr = Array.isArray(data) ? data : [data];
        wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(arr), "Data");
      } else if (ext === "csv") {
        wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(_parseCsvRows(await file.text())), "Sheet1");
      } else {
        wb = XLSX.read(await file.arrayBuffer(), { type: "array" });
      }
      const firstWs = wb.Sheets[wb.SheetNames[0]];
      if (targetFmt === "csv") {
        return { blob: new Blob(["\uFEFF" + XLSX.utils.sheet_to_csv(firstWs)], { type: "text/csv;charset=utf-8" }), filename: `${base}.csv` };
      }
      if (targetFmt === "json") {
        return { blob: new Blob([JSON.stringify(XLSX.utils.sheet_to_json(firstWs), null, 2)], { type: "application/json" }), filename: `${base}.json` };
      }
      if (targetFmt === "xlsx") {
        const ab = XLSX.write(wb, { bookType: "xlsx", type: "array" });
        return { blob: new Blob([ab], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), filename: `${base}.xlsx` };
      }
    }

    throw new Error(`Unsupported cross-conversion: .${ext} → .${targetFmt}`);
  }

  async function batchConvertImages(imgItems, opts = {}) {
    if (!imgItems || !imgItems.length) throw new Error("Add at least one image.");
    const fmt = opts.format || "webp"; // png | jpg | webp
    const mime = fmt === "jpg" ? "image/jpeg" : fmt === "webp" ? "image/webp" : "image/png";
    const quality = Math.max(0.1, Math.min(1, Number(opts.quality) || 0.88));
    const targetW = parseInt(opts.width, 10) || 0;
    const targetH = parseInt(opts.height, 10) || 0;
    const lockAspect = opts.lockAspect !== false;

    const results = [];
    for (const it of imgItems) {
      const im = await new Promise((res, rej) => { const x = new Image(); x.onload = () => res(x); x.onerror = rej; x.src = it.dataUrl; });
      const nw = im.naturalWidth || im.width, nh = im.naturalHeight || im.height;
      let w = nw, h = nh;
      if (targetW > 0 && targetH > 0 && !lockAspect) { w = targetW; h = targetH; }
      else if (targetW > 0) { w = targetW; h = Math.round(nh * (targetW / nw)); }
      else if (targetH > 0) { h = targetH; w = Math.round(nw * (targetH / nh)); }

      const cv = document.createElement("canvas");
      cv.width = Math.max(1, w); cv.height = Math.max(1, h);
      const ctx = cv.getContext("2d", { alpha: fmt !== "jpg" });
      if (fmt === "jpg") { ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, cv.width, cv.height); }
      ctx.drawImage(im, 0, 0, cv.width, cv.height);
      const dataUrl = cv.toDataURL(mime, quality);
      const bytes = Uint8Array.from(atob(dataUrl.split(",")[1]), c => c.charCodeAt(0));
      results.push({ filename: `${it.name.replace(/\.[^.]+$/, "")}_${w}x${h}.${fmt}`, bytes, blob: new Blob([bytes], { type: mime }), size: bytes.byteLength });
    }

    if (results.length === 1) return results[0];
    const JSZip = await ensureJSZip();
    const zip = new JSZip();
    results.forEach(r => zip.file(r.filename, r.bytes));
    return { blob: await zip.generateAsync({ type: "blob" }), filename: `Converted_Images_${results.length}.${fmt}.zip`, count: results.length };
  }

  // ---------- Batch Queue Processor (Multiple PDFs -> Selected Target -> Download All .zip) ----------
  async function runBatchPdfQueue(targetFmt, opts = {}, onUpdate = null) {
    const pdfjs = _core().ensurePdfJsWorker();
    for (const item of CONV_STATE.queue) {
      item.status = "running"; item.progress = 20; item.error = "";
      if (onUpdate) onUpdate();
      try {
        const ab = await item.file.arrayBuffer();
        const pdfDoc = await pdfjs.getDocument({ data: new Uint8Array(ab) }).promise;
        item.progress = 55;
        if (onUpdate) onUpdate();
        let res;
        if (targetFmt === "docx") res = await convertPdfToDocx(pdfDoc, item.name, opts);
        else if (targetFmt === "xlsx" || targetFmt === "csv") res = await convertPdfToExcelOrCsv(pdfDoc, item.name, targetFmt, opts);
        else if (targetFmt === "pptx") res = await convertPdfToPptx(pdfDoc, item.name, opts);
        else if (targetFmt === "images") res = await convertPdfToImages(pdfDoc, item.name, opts);
        else res = await convertPdfToMarkup(pdfDoc, item.name, targetFmt);
        item.resultBlob = res.blob;
        item.resultName = res.filename;
        item.status = "done"; item.progress = 100;
        try { pdfDoc.destroy(); } catch (_) {}
      } catch (e) {
        item.status = "error"; item.error = e.message || String(e);
      }
      if (onUpdate) onUpdate();
    }
  }

  async function downloadBatchQueueZip() {
    const done = CONV_STATE.queue.filter(q => q.status === "done" && q.resultBlob);
    if (!done.length) { _toast("No completed files in queue yet.", "warn"); return; }
    if (done.length === 1) { _core().downloadBlob(done[0].resultBlob, done[0].resultName); return; }
    const JSZip = await ensureJSZip();
    const zip = new JSZip();
    for (const d of done) zip.file(d.resultName, await d.resultBlob.arrayBuffer());
    const blob = await zip.generateAsync({ type: "blob" });
    _core().downloadBlob(blob, `Batch_Converted_${done.length}_Files.zip`);
    _toast(`✓ Downloaded ${done.length} converted files as .zip`, "success");
  }

  global.PdfConverterEngine = {
    STATE: CONV_STATE,
    ensureXlsx,
    ensureDocxLib,
    ensurePptxLib,
    ensureMammoth,
    ensureJSZip,
    extractStructuredPdfBlocks,
    extractRichPdfLayout,
    detectPdfTables,
    convertPdfToDocx,
    convertPdfToExcelOrCsv,
    convertPdfToPptx,
    convertPdfToImages,
    convertPdfToMarkup,
    convertDocxToPdf,
    convertImagesToPdf,
    renderMarkdownToHtmlWithKatex,
    convertMarkupToPdf,
    convertSpreadsheetToPdf,
    crossConvertDocument,
    batchConvertImages,
    runBatchPdfQueue,
    downloadBatchQueueZip,
    addToBatchQueue: (files) => {
      Array.from(files || []).forEach(f => {
        if (/\.pdf$/i.test(f.name) || f.type === "application/pdf") {
          CONV_STATE.queue.push({ id: `q_${_seq++}`, file: f, name: f.name, size: f.size, status: "queued", progress: 0, resultBlob: null, resultName: "", error: "" });
        }
      });
    },
    addImagesToList: async (files, listKey = "imgToPdfList") => {
      const target = CONV_STATE[listKey];
      for (const f of Array.from(files || [])) {
        if (!/^image\//i.test(f.type) && !/\.(png|jpe?g|webp|bmp|svg)$/i.test(f.name)) continue;
        const dataUrl = await new Promise((res) => { const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(f); });
        target.push({ id: `im_${_seq++}`, file: f, name: f.name, dataUrl });
      }
    }
  };
})(typeof window !== "undefined" ? window : globalThis);
