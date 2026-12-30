// ============================================================================
// Client-Side OCR (Tesseract.js Web Worker) & PDF Asset Extractor (v428 — Phase 2)
//   - Non-blocking multi-language local OCR (eng, vie, kor, chi_sim, jpn, combos)
//   - Exports: Copy/Download .txt / .md, Editable Word (.docx), & Searchable PDF
//     (invisible positioned word-level text layer burned over scanned PDF pages!)
//   - Embedded Image Extractor Gallery with Resolution Badges & Batch .zip
//   - Links, DOIs & arXiv ID Harvester with One-Click Copy & CSV Export
// ============================================================================

(function (global) {
  "use strict";

  const OCR_LANGUAGES = [
    { code: "eng",         label: "English (eng)" },
    { code: "vie",         label: "Vietnamese (vie)" },
    { code: "kor",         label: "Korean (kor)" },
    { code: "chi_sim",     label: "Chinese Simplified (chi_sim)" },
    { code: "jpn",         label: "Japanese (jpn)" },
    { code: "eng+vie",     label: "English + Vietnamese" },
    { code: "eng+kor",     label: "English + Korean" },
    { code: "eng+chi_sim", label: "English + Chinese" }
  ];

  const OCR_STATE = {
    lang: "eng",
    running: false,
    progressPct: 0,
    statusMsg: "",
    sourceKind: "active-pdf", // "active-pdf" | "uploaded-file"
    uploadedFile: null,
    pageRange: "",
    lastResult: null,         // { sourceName, lang, pages: [{ pageNum, text, words, width, height, imgBytes, isPng, confidence }] }
    // Asset Extractor
    extractedImages: [],      // [{ id, pageNum, width, height, dataUrl, bytes, selected, filename }]
    extractedLinks: []        // [{ kind: 'DOI'|'arXiv'|'URL', value, href, pageNum }]
  };

  function _core() { return global.PdfReaderCore; }
  function _conv() { return global.PdfConverterEngine; }
  function _toast(msg, type = "info") {
    if (typeof global.showToast === "function") global.showToast(msg, type);
  }

  async function ensureTesseract() {
    if (global.Tesseract) return global.Tesseract;
    const urls = [
      "https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js",
      "https://unpkg.com/tesseract.js@5/dist/tesseract.min.js"
    ];
    await new Promise((resolve, reject) => {
      let i = 0;
      const next = () => {
        if (global.Tesseract) { resolve(); return; }
        if (i >= urls.length) { reject(new Error("Could not load Tesseract.js OCR engine.")); return; }
        const s = document.createElement("script");
        s.src = urls[i++];
        s.async = true;
        s.onload = () => global.Tesseract ? resolve() : next();
        s.onerror = () => next();
        document.head.appendChild(s);
      };
      next();
    });
    return global.Tesseract;
  }

  // ---------- 1. Non-Blocking Web Worker OCR on PDF or Uploaded Image ----------
  async function runOcrOnPdf(pdfDoc, opts = {}) {
    const Tesseract = await ensureTesseract();
    const lang = opts.lang || OCR_STATE.lang || "eng";
    const pages = opts.pages && opts.pages.length
      ? opts.pages
      : Array.from({ length: pdfDoc.numPages }, (_, i) => i + 1);

    OCR_STATE.running = true;
    OCR_STATE.progressPct = 5;
    OCR_STATE.statusMsg = `Initializing ${lang} OCR Web Worker...`;
    if (opts.onProgress) opts.onProgress(OCR_STATE.progressPct, OCR_STATE.statusMsg);

    let worker = null;
    const results = [];
    try {
      worker = await Tesseract.createWorker(lang, 1, {
        logger: (m) => {
          if (m && m.status) {
            OCR_STATE.statusMsg = `${m.status}${m.progress ? ` (${Math.round(m.progress * 100)}%)` : ""}`;
            if (opts.onProgress) opts.onProgress(OCR_STATE.progressPct, OCR_STATE.statusMsg);
          }
        }
      });

      for (let i = 0; i < pages.length; i++) {
        const pNum = pages[i];
        OCR_STATE.statusMsg = `Rendering & recognizing Page ${pNum} (${i + 1}/${pages.length})...`;
        OCR_STATE.progressPct = Math.round(10 + (i / pages.length) * 85);
        if (opts.onProgress) opts.onProgress(OCR_STATE.progressPct, OCR_STATE.statusMsg);

        const pdfPage = await pdfDoc.getPage(pNum);
        const vp = pdfPage.getViewport({ scale: 2.0 });
        const cv = document.createElement("canvas");
        cv.width = Math.round(vp.width);
        cv.height = Math.round(vp.height);
        const ctx = cv.getContext("2d", { alpha: false });
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, cv.width, cv.height);
        await pdfPage.render({ canvasContext: ctx, viewport: vp }).promise;

        const dataUrl = cv.toDataURL("image/png");
        const imgBytes = Uint8Array.from(atob(dataUrl.split(",")[1]), c => c.charCodeAt(0));
        const { data } = await worker.recognize(cv);

        results.push({
          pageNum: pNum,
          text: String(data.text || "").trim(),
          confidence: Math.round(Number(data.confidence) || 0),
          words: (data.words || []).map(w => ({
            text: w.text,
            bbox: w.bbox // { x0, y0, x1, y1 } in canvas pixel coordinates
          })),
          width: cv.width,
          height: cv.height,
          ptW: vp.width / 2.0,
          ptH: vp.height / 2.0,
          imgBytes,
          isPng: true
        });
      }

      OCR_STATE.progressPct = 100;
      OCR_STATE.statusMsg = `✓ OCR complete across ${results.length} page(s)`;
      OCR_STATE.lastResult = { sourceName: opts.sourceName || "Scanned_Document.pdf", lang, pages: results };
      if (opts.onProgress) opts.onProgress(100, OCR_STATE.statusMsg);
      return OCR_STATE.lastResult;
    } finally {
      OCR_STATE.running = false;
      if (worker) { try { await worker.terminate(); } catch (_) {} }
    }
  }

  async function runOcrOnImageFile(fileOrDataUrl, opts = {}) {
    const Tesseract = await ensureTesseract();
    const lang = opts.lang || OCR_STATE.lang || "eng";
    OCR_STATE.running = true;
    OCR_STATE.progressPct = 8;
    OCR_STATE.statusMsg = `Initializing ${lang} OCR Web Worker...`;
    if (opts.onProgress) opts.onProgress(OCR_STATE.progressPct, OCR_STATE.statusMsg);

    const dataUrl = typeof fileOrDataUrl === "string"
      ? fileOrDataUrl
      : await new Promise((res) => { const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(fileOrDataUrl); });
    const name = typeof fileOrDataUrl === "string" ? (opts.sourceName || "Scanned_Image.png") : fileOrDataUrl.name;

    const im = await new Promise((res, rej) => { const x = new Image(); x.onload = () => res(x); x.onerror = rej; x.src = dataUrl; });
    const cv = document.createElement("canvas");
    cv.width = im.naturalWidth || im.width;
    cv.height = im.naturalHeight || im.height;
    const ctx = cv.getContext("2d");
    ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.drawImage(im, 0, 0);
    const pngUrl = cv.toDataURL("image/png");
    const imgBytes = Uint8Array.from(atob(pngUrl.split(",")[1]), c => c.charCodeAt(0));

    let worker = null;
    try {
      worker = await Tesseract.createWorker(lang, 1, {
        logger: (m) => {
          if (m && m.status) {
            OCR_STATE.progressPct = Math.max(15, Math.min(95, Math.round((m.progress || 0.2) * 90)));
            OCR_STATE.statusMsg = `${m.status}${m.progress ? ` (${Math.round(m.progress * 100)}%)` : ""}`;
            if (opts.onProgress) opts.onProgress(OCR_STATE.progressPct, OCR_STATE.statusMsg);
          }
        }
      });
      const { data } = await worker.recognize(cv);
      OCR_STATE.progressPct = 100;
      OCR_STATE.statusMsg = `✓ Image OCR complete (confidence ${Math.round(data.confidence || 0)}%)`;
      OCR_STATE.lastResult = {
        sourceName: name,
        lang,
        pages: [{
          pageNum: 1,
          text: String(data.text || "").trim(),
          confidence: Math.round(Number(data.confidence) || 0),
          words: (data.words || []).map(w => ({ text: w.text, bbox: w.bbox })),
          width: cv.width,
          height: cv.height,
          ptW: cv.width * 0.75,
          ptH: cv.height * 0.75,
          imgBytes,
          isPng: true
        }]
      };
      if (opts.onProgress) opts.onProgress(100, OCR_STATE.statusMsg);
      return OCR_STATE.lastResult;
    } finally {
      OCR_STATE.running = false;
      if (worker) { try { await worker.terminate(); } catch (_) {} }
    }
  }

  // ---------- 2. Export OCR Results (TXT / MD / Editable DOCX / Searchable PDF) ----------
  function exportOcrText(format = "txt") {
    const r = OCR_STATE.lastResult;
    if (!r || !r.pages.length) { _toast("Run OCR first to generate text.", "warn"); return null; }
    const base = r.sourceName.replace(/\.[^.]+$/, "");
    const content = format === "md"
      ? r.pages.map(p => `## Page ${p.pageNum} (OCR ${p.confidence}%)\n\n${p.text}`).join("\n\n---\n\n")
      : r.pages.map(p => `=== Page ${p.pageNum} ===\n${p.text}`).join("\n\n");
    const blob = new Blob([content], { type: format === "md" ? "text/markdown;charset=utf-8" : "text/plain;charset=utf-8" });
    const filename = `${base}_ocr.${format}`;
    _core().downloadBlob(blob, filename);
    _toast(`✓ Exported ${filename}`, "success");
    return { blob, filename };
  }

  async function exportOcrToDocx() {
    const r = OCR_STATE.lastResult;
    if (!r || !r.pages.length) { _toast("Run OCR first.", "warn"); return null; }
    const D = await _conv().ensureDocxLib();
    const children = [];
    r.pages.forEach((p, idx) => {
      children.push(new D.Paragraph({ heading: D.HeadingLevel.HEADING_2, pageBreakBefore: idx > 0, children: [new D.TextRun({ text: `Page ${p.pageNum} (OCR · ${r.lang})`, bold: true })] }));
      p.text.split(/\n{2,}/).forEach(para => {
        const clean = para.replace(/\s+/g, " ").trim();
        if (clean) children.push(new D.Paragraph({ spacing: { after: 120 }, children: [new D.TextRun({ text: clean, size: 22 })] }));
      });
    });
    const doc = new D.Document({ sections: [{ children }] });
    const blob = await D.Packer.toBlob(doc);
    const filename = `${r.sourceName.replace(/\.[^.]+$/, "")}_ocr.docx`;
    _core().downloadBlob(blob, filename);
    _toast(`✓ Exported editable Word file: ${filename}`, "success");
    return { blob, filename };
  }

  async function buildSearchablePdfFromOcr(download = true) {
    const r = OCR_STATE.lastResult;
    if (!r || !r.pages.length) { _toast("Run OCR first.", "warn"); return null; }
    const { PDFDocument, StandardFonts, rgb } = await _core().ensurePdfLib();
    const pdfDoc = await PDFDocument.create();
    const font = await pdfDoc.embedFont(StandardFonts.Helvetica);

    for (const pg of r.pages) {
      const page = pdfDoc.addPage([pg.ptW, pg.ptH]);
      const img = await pdfDoc.embedPng(pg.imgBytes);
      page.drawImage(img, { x: 0, y: 0, width: pg.ptW, height: pg.ptH });

      // Overlay invisible (opacity: 0) selectable OCR text aligned word-by-word!
      const sx = pg.ptW / pg.width;
      const sy = pg.ptH / pg.height;
      for (const w of (pg.words || [])) {
        const ascii = String(w.text || "").replace(/[^\x20-\x7E]/g, "").trim();
        if (!ascii || !w.bbox) continue;
        const x = w.bbox.x0 * sx;
        const h = Math.max(6, (w.bbox.y1 - w.bbox.y0) * sy);
        const y = Math.max(2, pg.ptH - w.bbox.y1 * sy);
        page.drawText(ascii, { x, y, size: Math.min(36, h * 0.92), font, color: rgb(0, 0, 0), opacity: 0.001 });
      }
    }

    const bytes = await pdfDoc.save();
    const blob = new Blob([bytes], { type: "application/pdf" });
    const filename = `${r.sourceName.replace(/\.[^.]+$/, "")}_searchable.pdf`;
    if (download) {
      _core().downloadBlob(blob, filename);
      _toast(`✓ Built Searchable PDF: ${filename}`, "success");
    }
    return { bytes, blob, filename };
  }

  // ---------- 3. Embedded Image Extractor ----------
  async function extractEmbeddedImages(pdfDoc) {
    if (!pdfDoc) return [];
    const pdfjs = _core().ensurePdfJsWorker();
    const OPS = pdfjs.OPS;
    const found = [];
    let seq = 1;

    for (let p = 1; p <= pdfDoc.numPages; p++) {
      const page = await pdfDoc.getPage(p);
      const vp1 = page.getViewport({ scale: 1 });
      const opList = await page.getOperatorList();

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
          const x = Math.max(0, Math.min(...pts.map(pt => pt[0])));
          const y = Math.max(0, Math.min(...pts.map(pt => pt[1])));
          const w = Math.min(vp1.width, Math.max(...pts.map(pt => pt[0]))) - x;
          const h = Math.min(vp1.height, Math.max(...pts.map(pt => pt[1]))) - y;
          if (w > 32 && h > 32) rects.push({ x, y, w, h });
        }
      }
      if (!rects.length) continue;

      // Render page at crisp 3x (~216 DPI) and slice each detected embedded figure cleanly
      const scale = 3.0;
      const vp3 = page.getViewport({ scale });
      const cv = document.createElement("canvas");
      cv.width = Math.round(vp3.width); cv.height = Math.round(vp3.height);
      const ctx = cv.getContext("2d", { alpha: false });
      ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, cv.width, cv.height);
      await page.render({ canvasContext: ctx, viewport: vp3 }).promise;

      for (const r of rects) {
        const sub = document.createElement("canvas");
        sub.width = Math.max(24, Math.round(r.w * scale));
        sub.height = Math.max(24, Math.round(r.h * scale));
        sub.getContext("2d").drawImage(cv, Math.round(r.x * scale), Math.round(r.y * scale), sub.width, sub.height, 0, 0, sub.width, sub.height);
        const dataUrl = sub.toDataURL("image/png");
        const bytes = Uint8Array.from(atob(dataUrl.split(",")[1]), c => c.charCodeAt(0));
        found.push({
          id: `ext_img_${seq}`,
          pageNum: p,
          width: sub.width,
          height: sub.height,
          dataUrl,
          bytes,
          selected: true,
          filename: `page${p}_figure_${seq++}_${sub.width}x${sub.height}.png`
        });
      }
    }

    OCR_STATE.extractedImages = found;
    return found;
  }

  async function downloadExtractedImagesZip(onlySelected = false) {
    const imgs = onlySelected ? OCR_STATE.extractedImages.filter(i => i.selected) : OCR_STATE.extractedImages;
    if (!imgs.length) { _toast("No images selected to download.", "warn"); return; }
    if (imgs.length === 1) {
      _core().downloadBlob(new Blob([imgs[0].bytes], { type: "image/png" }), imgs[0].filename);
      return;
    }
    const JSZip = await _conv().ensureJSZip();
    const zip = new JSZip();
    imgs.forEach(im => zip.file(im.filename, im.bytes));
    const blob = await zip.generateAsync({ type: "blob" });
    _core().downloadBlob(blob, `Extracted_PDF_Images_${imgs.length}.zip`);
    _toast(`✓ Downloaded ${imgs.length} extracted image(s) as .zip`, "success");
  }

  // ---------- 4. Links, DOIs & arXiv ID Harvester ----------
  async function extractLinksAndDois(pdfDoc) {
    if (!pdfDoc) return [];
    const items = [];
    const seen = new Set();
    const add = (kind, value, href, pageNum) => {
      const k = `${kind}:${value.toLowerCase()}`;
      if (seen.has(k)) return;
      seen.add(k);
      items.push({ kind, value, href, pageNum });
    };

    for (let p = 1; p <= pdfDoc.numPages; p++) {
      const page = await pdfDoc.getPage(p);
      try {
        const annots = await page.getAnnotations();
        for (const a of annots) {
          if (a.subtype === "Link" && a.url) {
            const dm = a.url.match(/(10\.\d{4,9}\/[^\s"'<>\]\),;]+)/i);
            if (dm) add("DOI", dm[1].replace(/[.,;:\]\)]+$/, ""), a.url, p);
            else add("URL", a.url, a.url, p);
          }
        }
      } catch (_) {}

      const tc = await page.getTextContent();
      const txt = tc.items.map(i => i.str || "").join(" ");
      let m;
      const doiRe = /\b(10\.\d{4,9}\/[-._;()/:A-Za-z0-9]+)/g;
      while ((m = doiRe.exec(txt)) !== null) {
        const clean = m[1].replace(/[.,;:\]\)]+$/, "");
        add("DOI", clean, `https://doi.org/${clean}`, p);
      }
      const arxRe = /\barXiv\s*:\s*(\d{4}\.\d{4,5}(?:v\d+)?)/gi;
      while ((m = arxRe.exec(txt)) !== null) {
        add("arXiv", `arXiv:${m[1]}`, `https://arxiv.org/abs/${m[1]}`, p);
      }
      const urlRe = /\b(https?:\/\/[^\s"'<>\]\),;]+)/gi;
      while ((m = urlRe.exec(txt)) !== null) {
        const clean = m[1].replace(/[.,;:\]\)]+$/, "");
        if (!/doi\.org\/10\./i.test(clean)) add("URL", clean, clean, p);
      }
    }

    OCR_STATE.extractedLinks = items;
    return items;
  }

  global.PdfOcrEngine = {
    LANGUAGES: OCR_LANGUAGES,
    STATE: OCR_STATE,
    ensureTesseract,
    runOcrOnPdf,
    runOcrOnImageFile,
    exportOcrText,
    exportOcrToDocx,
    buildSearchablePdfFromOcr,
    extractEmbeddedImages,
    downloadExtractedImagesZip,
    extractLinksAndDois
  };
})(typeof window !== "undefined" ? window : globalThis);
