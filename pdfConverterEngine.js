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
        figs.push({ width: sub.width, height: sub.height, ptW: r.w, ptH: r.h, dataUrl, bytes });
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

  // ============================================================================
  // 4.1 PDF -> OTHER FORMATS
  // ============================================================================

  // 1) PDF -> Genuine Word (.docx via docx@8.5.0) — Mode A (Editable Flow), Mode B (Visual Layout), Mode C (Auto-OCR)
  async function convertPdfToDocx(pdfDoc, baseName, opts = {}) {
    const D = await ensureDocxLib();
    const mode = opts.mode || "flow"; // flow | visual | ocr
    const pageNums = opts.pages || Array.from({ length: pdfDoc.numPages }, (_, i) => i + 1);
    const children = [];

    if (mode === "visual") {
      const dpi = Number(opts.dpi) || 200;
      for (let i = 0; i < pageNums.length; i++) {
        const pNum = pageNums[i];
        const img = await _renderPageToBlobAndBytes(pdfDoc, pNum, { dpi, format: "png" });
        const maxW = 580;
        const ratio = Math.min(maxW / img.ptW, 760 / img.ptH);
        children.push(new D.Paragraph({
          alignment: D.AlignmentType.CENTER,
          pageBreakBefore: i > 0,
          children: [new D.ImageRun({ data: img.bytes, transformation: { width: Math.round(img.ptW * ratio), height: Math.round(img.ptH * ratio) } })]
        }));
      }
    } else if (mode === "ocr" && global.PdfOcrEngine) {
      const ocrRes = await global.PdfOcrEngine.runOcrOnPdf(pdfDoc, { pages: pageNums, lang: opts.ocrLang || "eng", onProgress: opts.onProgress });
      ocrRes.pages.forEach((pg, idx) => {
        children.push(new D.Paragraph({ heading: D.HeadingLevel.HEADING_2, pageBreakBefore: idx > 0, children: [new D.TextRun({ text: `Page ${pg.pageNum}`, bold: true })] }));
        pg.text.split(/\n{2,}/).forEach(para => {
          const clean = para.replace(/\s+/g, " ").trim();
          if (clean) children.push(new D.Paragraph({ spacing: { after: 140 }, children: [new D.TextRun({ text: clean, size: 22 })] }));
        });
      });
    } else {
      // Mode A: Editable Multi-Column Flow Reconstruction (headings, paragraphs, tables, figures)
      const parsed = await extractStructuredPdfBlocks(pdfDoc, pageNums);
      if (parsed.isLikelyScanned && opts.autoOcrIfScanned && global.PdfOcrEngine) {
        return convertPdfToDocx(pdfDoc, baseName, { ...opts, mode: "ocr" });
      }
      parsed.pages.forEach((pg, pIdx) => {
        if (pIdx > 0) {
          children.push(new D.Paragraph({ pageBreakBefore: true, children: [new D.TextRun({ text: `— Page ${pg.pageNum} —`, color: "888888", size: 18, italics: true })] }));
        }
        for (const blk of pg.blocks) {
          if (blk.type === "h1") {
            children.push(new D.Paragraph({ heading: D.HeadingLevel.HEADING_1, spacing: { before: 160, after: 120 }, children: [new D.TextRun({ text: blk.text, bold: true, size: 30, font: "Georgia" })] }));
          } else if (blk.type === "h2") {
            children.push(new D.Paragraph({ heading: D.HeadingLevel.HEADING_2, spacing: { before: 140, after: 80 }, children: [new D.TextRun({ text: blk.text, bold: true, size: 24, font: "Calibri" })] }));
          } else if (blk.type === "list") {
            children.push(new D.Paragraph({ spacing: { after: 80 }, indent: { left: 360 }, children: [new D.TextRun({ text: blk.text, size: 21, font: "Times New Roman" })] }));
          } else if (blk.type === "table" && blk.rows.length) {
            const maxCols = Math.max(...blk.rows.map(r => r.length));
            const tableRows = blk.rows.map((r, ri) => new D.TableRow({
              children: Array.from({ length: maxCols }, (_, ci) => new D.TableCell({
                shading: ri === 0 ? { fill: "F5EFE6" } : undefined,
                children: [new D.Paragraph({ children: [new D.TextRun({ text: r[ci] || "", bold: ri === 0, size: 19 })] })]
              }))
            }));
            children.push(new D.Table({ width: { size: 100, type: D.WidthType.PERCENTAGE }, rows: tableRows }));
            children.push(new D.Paragraph({ spacing: { after: 120 }, children: [] }));
          } else {
            children.push(new D.Paragraph({ spacing: { after: 130, line: 276 }, children: [new D.TextRun({ text: blk.text, size: 21, font: "Times New Roman" })] }));
          }
        }
        // Embed detected figures cleanly
        for (const fig of (pg.figures || [])) {
          const maxW = 480;
          const sc = Math.min(1, maxW / fig.ptW);
          children.push(new D.Paragraph({
            alignment: D.AlignmentType.CENTER,
            spacing: { before: 120, after: 140 },
            children: [new D.ImageRun({ data: fig.bytes, transformation: { width: Math.round(fig.ptW * sc), height: Math.round(fig.ptH * sc) } })]
          }));
        }
      });
    }

    if (!children.length) children.push(new D.Paragraph({ children: [new D.TextRun("No extractable content found.")] }));
    const wordDoc = new D.Document({
      creator: "Computational Database — PDF Studio",
      title: baseName,
      sections: [{ properties: { page: { margin: { top: 720, right: 720, bottom: 720, left: 720 } } }, children }]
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
