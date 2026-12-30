// ============================================================================
// PDF Visual Page Studio & Multi-Purpose Toolbox (v427 — Phase 1)
// Powered 100% client-side by pdf-lib + pdf.js + JSZip:
//   1. Visual Drag-and-Drop Page Organizer (Reorder, Rotate, Delete, Duplicate,
//      Insert Blank/Lined/Grid, Insert Pages from Another PDF, Multi-Select)
//   2. Merge Studio (Reorder Files OR Expand & Cherry-Pick Individual Pages)
//   3. Split & Extract (Custom Ranges, Every N Pages, By Bookmarks, Every Page .zip)
//   4. Interactive Margin Cropper (Live Preview + Drag Box, Current/Odd/Even/All)
//   5. Watermarks (Text Diagonal/Centered/Tiled OR Image Upload)
//   6. Headers, Footers & Page Numbers ({n}, {total}, Exclude Cover)
//   7. PDF Compressor & Optimizer (Print / Balanced / Max Web + Live Size Saved)
//   8. Metadata Editor & One-Click Double-Blind Peer-Review Anonymizer
// ============================================================================

(function (global) {
  "use strict";

  const TOOLBOX_STATE = {
    activeTool: "organizer", // organizer | merge | split | crop | watermark | headers | compress | metadata
    // Page Organizer working model (synced from active doc)
    orgDocId: null,
    orgItems: [],     // [{ uid, sourceKind:'main'|'extra'|'blank'|'lined'|'grid', sourceBytes, pageIdx, rotDelta, label }]
    orgSelected: new Set(),
    orgLastClick: -1,
    // Merge Queue
    mergeFiles: [],   // [{ id, name, bytes, pageCount, expanded, selectedPages: Set }]
    // Cropper state (normalized margins 0..0.45)
    cropPage: 1,
    cropMargins: { top: 0.06, right: 0.06, bottom: 0.06, left: 0.06 },
    cropScope: "all", // current | all | odd | even
    // Compressor last result
    lastCompressStats: null
  };

  let _uidSeq = 1;
  function _esc(s) {
    return String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  function _toast(msg, type = "info") {
    if (typeof global.showToast === "function") global.showToast(msg, type);
  }
  function _hexToRgbNorm(hex) {
    const clean = String(hex || "#6b5a4d").replace("#", "").padEnd(6, "0");
    const n = parseInt(clean.slice(0, 6), 16) || 0;
    return { r: ((n >> 16) & 255) / 255, g: ((n >> 8) & 255) / 255, b: (n & 255) / 255 };
  }

  function syncOrganizerFromActiveDoc(force = false) {
    const doc = global.PdfReaderCore?.getActiveDoc();
    if (!doc) {
      TOOLBOX_STATE.orgDocId = null;
      TOOLBOX_STATE.orgItems = [];
      TOOLBOX_STATE.orgSelected.clear();
      return;
    }
    if (!force && TOOLBOX_STATE.orgDocId === doc.id && TOOLBOX_STATE.orgItems.length) return;
    TOOLBOX_STATE.orgDocId = doc.id;
    TOOLBOX_STATE.orgSelected.clear();
    TOOLBOX_STATE.orgLastClick = -1;
    TOOLBOX_STATE.orgItems = [];
    for (let i = 0; i < doc.pageCount; i++) {
      TOOLBOX_STATE.orgItems.push({
        uid: `pg_${_uidSeq++}`,
        sourceKind: "main",
        pageIdx: i,
        rotDelta: 0,
        label: `Page ${i + 1}`
      });
    }
    TOOLBOX_STATE.cropPage = Math.min(TOOLBOX_STATE.cropPage || 1, doc.pageCount);
  }

  // ---------- 1. Page Organizer Operations ----------
  function selectPagesPreset(preset) {
    const items = TOOLBOX_STATE.orgItems;
    if (preset === "all") items.forEach(it => TOOLBOX_STATE.orgSelected.add(it.uid));
    else if (preset === "none") TOOLBOX_STATE.orgSelected.clear();
    else if (preset === "odd") { TOOLBOX_STATE.orgSelected.clear(); items.forEach((it, idx) => { if (idx % 2 === 0) TOOLBOX_STATE.orgSelected.add(it.uid); }); }
    else if (preset === "even") { TOOLBOX_STATE.orgSelected.clear(); items.forEach((it, idx) => { if (idx % 2 === 1) TOOLBOX_STATE.orgSelected.add(it.uid); }); }
    else if (preset === "invert") {
      items.forEach(it => {
        if (TOOLBOX_STATE.orgSelected.has(it.uid)) TOOLBOX_STATE.orgSelected.delete(it.uid);
        else TOOLBOX_STATE.orgSelected.add(it.uid);
      });
    }
  }

  function toggleCardSelect(idx, shiftKey = false) {
    const items = TOOLBOX_STATE.orgItems;
    if (idx < 0 || idx >= items.length) return;
    if (shiftKey && TOOLBOX_STATE.orgLastClick >= 0) {
      const lo = Math.min(TOOLBOX_STATE.orgLastClick, idx);
      const hi = Math.max(TOOLBOX_STATE.orgLastClick, idx);
      for (let i = lo; i <= hi; i++) TOOLBOX_STATE.orgSelected.add(items[i].uid);
    } else {
      const uid = items[idx].uid;
      if (TOOLBOX_STATE.orgSelected.has(uid)) TOOLBOX_STATE.orgSelected.delete(uid);
      else TOOLBOX_STATE.orgSelected.add(uid);
    }
    TOOLBOX_STATE.orgLastClick = idx;
  }

  function rotateSelected(deg = 90) {
    const targets = TOOLBOX_STATE.orgSelected.size
      ? TOOLBOX_STATE.orgItems.filter(it => TOOLBOX_STATE.orgSelected.has(it.uid))
      : TOOLBOX_STATE.orgItems;
    targets.forEach(it => { it.rotDelta = (it.rotDelta + deg + 360) % 360; });
  }

  function deleteSelected() {
    if (!TOOLBOX_STATE.orgSelected.size) { _toast("Select one or more pages first.", "warn"); return; }
    if (TOOLBOX_STATE.orgSelected.size >= TOOLBOX_STATE.orgItems.length) { _toast("Cannot delete all pages of a PDF.", "warn"); return; }
    TOOLBOX_STATE.orgItems = TOOLBOX_STATE.orgItems.filter(it => !TOOLBOX_STATE.orgSelected.has(it.uid));
    TOOLBOX_STATE.orgSelected.clear();
  }

  function duplicateSelected() {
    const sel = TOOLBOX_STATE.orgSelected;
    if (!sel.size) { _toast("Select one or more pages to duplicate.", "warn"); return; }
    const next = [];
    for (const it of TOOLBOX_STATE.orgItems) {
      next.push(it);
      if (sel.has(it.uid)) {
        next.push({ ...it, uid: `pg_${_uidSeq++}`, label: `${it.label} (Copy)` });
      }
    }
    TOOLBOX_STATE.orgItems = next;
  }

  function insertSpecialPage(kind = "blank") {
    const labelMap = { blank: "Blank Page", lined: "Lined Page", grid: "Grid Page" };
    const newItem = { uid: `pg_${_uidSeq++}`, sourceKind: kind, pageIdx: 0, rotDelta: 0, label: labelMap[kind] || "Blank Page" };
    // Insert right after last selected item, or at end
    let insertAt = TOOLBOX_STATE.orgItems.length;
    if (TOOLBOX_STATE.orgSelected.size) {
      TOOLBOX_STATE.orgItems.forEach((it, idx) => { if (TOOLBOX_STATE.orgSelected.has(it.uid)) insertAt = idx + 1; });
    }
    TOOLBOX_STATE.orgItems.splice(insertAt, 0, newItem);
  }

  async function insertPagesFromPdfFile(file) {
    if (!file) return;
    const bytes = new Uint8Array(await file.arrayBuffer());
    const { PDFDocument } = await global.PdfReaderCore.ensurePdfLib();
    const extraDoc = await PDFDocument.load(bytes.slice(), { ignoreEncryption: true });
    const count = extraDoc.getPageCount();
    const pdfjs = global.PdfReaderCore.ensurePdfJsWorker();
    const extraPdfJs = await pdfjs.getDocument({ data: bytes.slice() }).promise;
    for (let i = 0; i < count; i++) {
      TOOLBOX_STATE.orgItems.push({
        uid: `pg_${_uidSeq++}`,
        sourceKind: "extra",
        sourceBytes: bytes,
        extraPdfJs,
        pageIdx: i,
        rotDelta: 0,
        label: `${file.name.slice(0, 14)} p.${i + 1}`
      });
    }
    _toast(`✓ Inserted ${count} page(s) from ${file.name}`, "success");
  }

  function reorderOrganizerItem(fromIdx, toIdx) {
    if (fromIdx === toIdx || fromIdx < 0 || toIdx < 0) return;
    const arr = TOOLBOX_STATE.orgItems;
    const [moved] = arr.splice(fromIdx, 1);
    arr.splice(toIdx, 0, moved);
  }

  async function compileOrganizerPdf(applyToActive = false) {
    const doc = global.PdfReaderCore.getActiveDoc();
    if (!doc || !TOOLBOX_STATE.orgItems.length) return null;
    const { PDFDocument, rgb, degrees } = await global.PdfReaderCore.ensurePdfLib();
    const mainSrc = await PDFDocument.load(doc.bytes.slice(), { ignoreEncryption: true });
    const outDoc = await PDFDocument.create();
    const extraCache = new Map();

    const refSize = mainSrc.getPageCount() ? mainSrc.getPage(0).getSize() : { width: 595.28, height: 841.89 };

    for (const item of TOOLBOX_STATE.orgItems) {
      let page = null;
      if (item.sourceKind === "main") {
        [page] = await outDoc.copyPages(mainSrc, [item.pageIdx]);
        outDoc.addPage(page);
      } else if (item.sourceKind === "extra" && item.sourceBytes) {
        let src = extraCache.get(item.sourceBytes);
        if (!src) {
          src = await PDFDocument.load(item.sourceBytes.slice(), { ignoreEncryption: true });
          extraCache.set(item.sourceBytes, src);
        }
        [page] = await outDoc.copyPages(src, [item.pageIdx]);
        outDoc.addPage(page);
      } else {
        page = outDoc.addPage([refSize.width, refSize.height]);
        const { width: W, height: H } = page.getSize();
        if (item.sourceKind === "lined") {
          for (let y = H - 64; y >= 50; y -= 24) {
            page.drawLine({ start: { x: 48, y }, end: { x: W - 48, y }, thickness: 0.5, color: rgb(0.78, 0.82, 0.88) });
          }
        } else if (item.sourceKind === "grid") {
          for (let y = 40; y <= H - 40; y += 20) {
            page.drawLine({ start: { x: 40, y }, end: { x: W - 40, y }, thickness: 0.4, color: rgb(0.84, 0.86, 0.9) });
          }
          for (let x = 40; x <= W - 40; x += 20) {
            page.drawLine({ start: { x, y: 40 }, end: { x, y: H - 40 }, thickness: 0.4, color: rgb(0.84, 0.86, 0.9) });
          }
        }
      }
      if (page && item.rotDelta) {
        const curRot = page.getRotation().angle || 0;
        page.setRotation(degrees((curRot + item.rotDelta) % 360));
      }
    }

    const bytes = await outDoc.save();
    if (applyToActive) {
      await global.PdfReaderCore.openFromBytes(bytes, doc.name, { replaceDocId: doc.id });
      syncOrganizerFromActiveDoc(true);
      _toast(`✓ Applied page changes to ${doc.name} (${TOOLBOX_STATE.orgItems.length} pages)`, "success");
    } else {
      const outName = doc.name.replace(/\.pdf$/i, "") + "_organized.pdf";
      global.PdfReaderCore.downloadBlob(new Blob([bytes], { type: "application/pdf" }), outName);
      _toast(`✓ Downloaded ${outName}`, "success");
    }
    return bytes;
  }

  // ---------- 2. Merge Studio ----------
  async function addMergeFiles(fileList) {
    const { PDFDocument } = await global.PdfReaderCore.ensurePdfLib();
    const files = Array.from(fileList || []).filter(f => /\.pdf$/i.test(f.name) || f.type === "application/pdf");
    for (const f of files) {
      const bytes = new Uint8Array(await f.arrayBuffer());
      const src = await PDFDocument.load(bytes.slice(), { ignoreEncryption: true });
      const pc = src.getPageCount();
      const sel = new Set();
      for (let i = 1; i <= pc; i++) sel.add(i);
      TOOLBOX_STATE.mergeFiles.push({ id: `m_${_uidSeq++}`, name: f.name, bytes, pageCount: pc, expanded: false, selectedPages: sel });
    }
  }

  function addOpenDocsToMerge() {
    const docs = global.PdfReaderCore.SESSION.docs || [];
    for (const d of docs) {
      if (TOOLBOX_STATE.mergeFiles.some(m => m.name === d.name && m.pageCount === d.pageCount)) continue;
      const sel = new Set();
      for (let i = 1; i <= d.pageCount; i++) sel.add(i);
      TOOLBOX_STATE.mergeFiles.push({ id: `m_${_uidSeq++}`, name: d.name, bytes: d.bytes.slice(), pageCount: d.pageCount, expanded: false, selectedPages: sel });
    }
  }

  async function executeMerge(openInReader = false) {
    if (TOOLBOX_STATE.mergeFiles.length < 1) { _toast("Add at least 1 PDF to merge.", "warn"); return null; }
    const { PDFDocument } = await global.PdfReaderCore.ensurePdfLib();
    const out = await PDFDocument.create();
    let total = 0;
    for (const item of TOOLBOX_STATE.mergeFiles) {
      const src = await PDFDocument.load(item.bytes.slice(), { ignoreEncryption: true });
      const idxs = Array.from(item.selectedPages).map(p => p - 1).filter(i => i >= 0 && i < src.getPageCount()).sort((a, b) => a - b);
      if (!idxs.length) continue;
      const copied = await out.copyPages(src, idxs);
      copied.forEach(p => { out.addPage(p); total++; });
    }
    if (!total) { _toast("No pages selected to merge.", "warn"); return null; }
    const bytes = await out.save();
    const outName = `Merged_${TOOLBOX_STATE.mergeFiles.length}_PDFs_${total}p.pdf`;
    if (openInReader) {
      await global.PdfReaderCore.openFromBytes(bytes, outName);
      _toast(`✓ Merged ${total} pages into ${outName} and opened in Reader!`, "success");
    } else {
      global.PdfReaderCore.downloadBlob(new Blob([bytes], { type: "application/pdf" }), outName);
      _toast(`✓ Downloaded ${outName} (${global.PdfReaderCore.formatBytes(bytes.byteLength)})`, "success");
    }
    return { bytes, filename: outName, pageCount: total };
  }

  // ---------- 3. Split & Extract Studio ----------
  function parsePageRanges(rangeStr, maxPage) {
    const out = [];
    const seen = new Set();
    const parts = String(rangeStr || "").split(/[,;\s]+/).filter(Boolean);
    for (const part of parts) {
      const m = part.match(/^(\d+)-(\d+)$/);
      if (m) {
        const a = Math.max(1, Math.min(maxPage, Number(m[1])));
        const b = Math.max(1, Math.min(maxPage, Number(m[2])));
        const step = a <= b ? 1 : -1;
        for (let p = a; step > 0 ? p <= b : p >= b; p += step) {
          if (!seen.has(p)) { seen.add(p); out.push(p); }
        }
      } else if (/^\d+$/.test(part)) {
        const p = Math.max(1, Math.min(maxPage, Number(part)));
        if (!seen.has(p)) { seen.add(p); out.push(p); }
      }
    }
    return out;
  }

  async function executeSplit(mode, paramVal = "") {
    const doc = global.PdfReaderCore.getActiveDoc();
    if (!doc) { _toast("Open a PDF first.", "warn"); return null; }
    const { PDFDocument } = await global.PdfReaderCore.ensurePdfLib();
    const src = await PDFDocument.load(doc.bytes.slice(), { ignoreEncryption: true });
    const base = doc.name.replace(/\.pdf$/i, "");

    if (mode === "range") {
      const pages = parsePageRanges(paramVal, doc.pageCount);
      if (!pages.length) { _toast("Enter valid page numbers/ranges (e.g. 1-3, 5).", "warn"); return null; }
      const out = await PDFDocument.create();
      const copied = await out.copyPages(src, pages.map(p => p - 1));
      copied.forEach(pg => out.addPage(pg));
      const bytes = await out.save();
      const fname = `${base}_pages_${pages[0]}-${pages[pages.length - 1]}.pdf`;
      global.PdfReaderCore.downloadBlob(new Blob([bytes], { type: "application/pdf" }), fname);
      _toast(`✓ Extracted ${pages.length} page(s) → ${fname}`, "success");
      return bytes;
    }

    // Multi-file split modes -> package cleanly into a .zip via JSZip
    let groups = [];
    if (mode === "every-n") {
      const n = Math.max(1, parseInt(paramVal, 10) || 1);
      for (let i = 1; i <= doc.pageCount; i += n) {
        const g = [];
        for (let k = i; k < i + n && k <= doc.pageCount; k++) g.push(k);
        groups.push({ name: `${base}_part_${groups.length + 1}_p${g[0]}-${g[g.length - 1]}.pdf`, pages: g });
      }
    } else if (mode === "bookmarks") {
      const topMarks = (doc.outline || []).filter(o => o.depth === 0).sort((a, b) => a.page - b.page);
      if (!topMarks.length) { _toast("This PDF has no top-level Bookmarks/Outline. Try Split by Range or Every N Pages.", "warn"); return null; }
      for (let i = 0; i < topMarks.length; i++) {
        const start = topMarks[i].page;
        const end = i + 1 < topMarks.length ? Math.max(start, topMarks[i + 1].page - 1) : doc.pageCount;
        const g = [];
        for (let p = start; p <= end; p++) g.push(p);
        const slug = topMarks[i].title.replace(/[^a-z0-9]+/gi, "_").slice(0, 28) || `section_${i + 1}`;
        groups.push({ name: `${String(i + 1).padStart(2, "0")}_${slug}.pdf`, pages: g });
      }
    } else {
      // Every single page
      for (let p = 1; p <= doc.pageCount; p++) {
        groups.push({ name: `${base}_page_${String(p).padStart(3, "0")}.pdf`, pages: [p] });
      }
    }

    if (!global.JSZip) { _toast("JSZip library unavailable.", "error"); return null; }
    const zip = new global.JSZip();
    for (const grp of groups) {
      const partDoc = await PDFDocument.create();
      const copied = await partDoc.copyPages(src, grp.pages.map(p => p - 1));
      copied.forEach(pg => partDoc.addPage(pg));
      zip.file(grp.name, await partDoc.save());
    }
    const zipBlob = await zip.generateAsync({ type: "blob" });
    global.PdfReaderCore.downloadBlob(zipBlob, `${base}_split_${groups.length}_files.zip`);
    _toast(`✓ Split into ${groups.length} PDFs packaged in .zip`, "success");
    return groups.length;
  }

  // ---------- 4. Interactive Margin Cropper ----------
  async function applyCrop(applyToActive = true) {
    const doc = global.PdfReaderCore.getActiveDoc();
    if (!doc) return null;
    const { PDFDocument } = await global.PdfReaderCore.ensurePdfLib();
    const libDoc = await PDFDocument.load(doc.bytes.slice(), { ignoreEncryption: true });
    const m = TOOLBOX_STATE.cropMargins;
    const scope = TOOLBOX_STATE.cropScope;
    const pages = libDoc.getPages();
    let count = 0;

    pages.forEach((pg, idx) => {
      const pNum = idx + 1;
      const match = scope === "all" || (scope === "current" && pNum === TOOLBOX_STATE.cropPage) || (scope === "odd" && pNum % 2 === 1) || (scope === "even" && pNum % 2 === 0);
      if (!match) return;
      const { width: W, height: H } = pg.getSize();
      const nx = Math.max(0, m.left * W);
      const ny = Math.max(0, m.bottom * H);
      const nw = Math.max(60, W * (1 - m.left - m.right));
      const nh = Math.max(60, H * (1 - m.top - m.bottom));
      pg.setCropBox(nx, ny, nw, nh);
      pg.setMediaBox(nx, ny, nw, nh);
      count++;
    });

    const bytes = await libDoc.save();
    if (applyToActive) {
      await global.PdfReaderCore.openFromBytes(bytes, doc.name, { replaceDocId: doc.id });
      _toast(`✓ Cropped ${count} page(s) and updated active PDF`, "success");
    } else {
      const outName = doc.name.replace(/\.pdf$/i, "") + "_cropped.pdf";
      global.PdfReaderCore.downloadBlob(new Blob([bytes], { type: "application/pdf" }), outName);
      _toast(`✓ Downloaded ${outName}`, "success");
    }
    return bytes;
  }

  // ---------- 5. Watermark Tool (Text Diagonal/Centered/Tiled OR Image) ----------
  async function applyWatermark(cfg = {}, applyToActive = true) {
    const doc = global.PdfReaderCore.getActiveDoc();
    if (!doc) return null;
    const { PDFDocument, StandardFonts, rgb, degrees } = await global.PdfReaderCore.ensurePdfLib();
    const libDoc = await PDFDocument.load(doc.bytes.slice(), { ignoreEncryption: true });
    const font = await libDoc.embedFont(StandardFonts.HelveticaBold);
    const pages = libDoc.getPages();
    const targetPages = cfg.range ? new Set(parsePageRanges(cfg.range, pages.length)) : null;

    let wmImg = null;
    if (cfg.kind === "image" && cfg.imageBytes) {
      wmImg = cfg.isPng ? await libDoc.embedPng(cfg.imageBytes) : await libDoc.embedJpg(cfg.imageBytes);
    }

    const col = _hexToRgbNorm(cfg.color || "#9a3412");
    const op = Math.max(0.05, Math.min(1, Number(cfg.opacity) || 0.22));
    const size = Math.max(10, Math.min(120, Number(cfg.fontSize) || 44));
    const angle = Number(cfg.angle ?? 38);
    const layout = cfg.layout || "diagonal"; // diagonal | center | tiled

    pages.forEach((pg, idx) => {
      if (targetPages && !targetPages.has(idx + 1)) return;
      const { width: W, height: H } = pg.getSize();
      if (wmImg) {
        const scale = Math.min((W * 0.45) / wmImg.width, (H * 0.35) / wmImg.height);
        const iw = wmImg.width * scale, ih = wmImg.height * scale;
        pg.drawImage(wmImg, { x: (W - iw) / 2, y: (H - ih) / 2, width: iw, height: ih, opacity: op });
      } else {
        const txt = String(cfg.text || "CONFIDENTIAL").trim() || "DRAFT";
        const tw = font.widthOfTextAtSize(txt, size);
        if (layout === "tiled") {
          const tSize = Math.max(14, size * 0.55);
          for (let rx = 0.14; rx <= 0.88; rx += 0.34) {
            for (let ry = 0.16; ry <= 0.88; ry += 0.28) {
              pg.drawText(txt, { x: W * rx - 40, y: H * ry, size: tSize, font, color: rgb(col.r, col.g, col.b), opacity: op, rotate: degrees(angle) });
            }
          }
        } else {
          const rot = layout === "center" ? 0 : angle;
          pg.drawText(txt, { x: Math.max(24, (W - tw * Math.cos((rot * Math.PI) / 180)) / 2), y: H / 2 - size * 0.3, size, font, color: rgb(col.r, col.g, col.b), opacity: op, rotate: degrees(rot) });
        }
      }
    });

    const bytes = await libDoc.save();
    if (applyToActive) {
      await global.PdfReaderCore.openFromBytes(bytes, doc.name, { replaceDocId: doc.id });
      _toast("✓ Watermark applied to active PDF", "success");
    } else {
      global.PdfReaderCore.downloadBlob(new Blob([bytes], { type: "application/pdf" }), doc.name.replace(/\.pdf$/i, "") + "_watermarked.pdf");
      _toast("✓ Downloaded watermarked PDF", "success");
    }
    return bytes;
  }

  // ---------- 6. Headers, Footers & Page Numbers ----------
  async function applyHeadersFooters(cfg = {}, applyToActive = true) {
    const doc = global.PdfReaderCore.getActiveDoc();
    if (!doc) return null;
    const { PDFDocument, StandardFonts, rgb } = await global.PdfReaderCore.ensurePdfLib();
    const libDoc = await PDFDocument.load(doc.bytes.slice(), { ignoreEncryption: true });
    const font = await libDoc.embedFont(StandardFonts.Helvetica);
    const pages = libDoc.getPages();
    const total = pages.length;
    const startNum = Math.max(1, parseInt(cfg.startNum, 10) || 1);
    const size = Math.max(7, Math.min(20, Number(cfg.fontSize) || 9.5));
    const margin = Math.max(12, Math.min(72, Number(cfg.margin) || 26));
    const skipCover = Boolean(cfg.excludeCover);

    const fmt = (tpl, n) => String(tpl || "").replace(/\{n\}/g, String(n)).replace(/\{total\}/g, String(total + startNum - 1));

    pages.forEach((pg, idx) => {
      if (skipCover && idx === 0) return;
      const n = startNum + idx;
      const { width: W, height: H } = pg.getSize();
      const col = rgb(0.28, 0.24, 0.2);

      const drawSlot = (text, y, align) => {
        if (!text) return;
        const tw = font.widthOfTextAtSize(text, size);
        let x = 42;
        if (align === "center") x = (W - tw) / 2;
        else if (align === "right") x = W - tw - 42;
        pg.drawText(text, { x: Math.max(18, x), y, size, font, color: col });
      };

      drawSlot(fmt(cfg.headerLeft, n), H - margin, "left");
      drawSlot(fmt(cfg.headerCenter, n), H - margin, "center");
      drawSlot(fmt(cfg.headerRight, n), H - margin, "right");
      drawSlot(fmt(cfg.footerLeft, n), margin - 4, "left");
      drawSlot(fmt(cfg.footerCenter, n), margin - 4, "center");
      drawSlot(fmt(cfg.footerRight, n), margin - 4, "right");
    });

    const bytes = await libDoc.save();
    if (applyToActive) {
      await global.PdfReaderCore.openFromBytes(bytes, doc.name, { replaceDocId: doc.id });
      _toast("✓ Headers, footers & page numbers applied!", "success");
    } else {
      global.PdfReaderCore.downloadBlob(new Blob([bytes], { type: "application/pdf" }), doc.name.replace(/\.pdf$/i, "") + "_numbered.pdf");
      _toast("✓ Downloaded numbered PDF", "success");
    }
    return bytes;
  }

  // ---------- 7. PDF Compressor & Optimizer ----------
  async function compressPdf(preset = "balanced", customQuality = 0.72) {
    const doc = global.PdfReaderCore.getActiveDoc();
    if (!doc) return null;
    const { PDFDocument } = await global.PdfReaderCore.ensurePdfLib();
    const dpiMap = { print: 210, balanced: 144, max: 98 };
    const qMap = { print: 0.88, balanced: 0.72, max: 0.52 };
    const dpi = dpiMap[preset] || 144;
    const quality = Number.isFinite(customQuality) ? Math.max(0.25, Math.min(0.95, customQuality)) : (qMap[preset] || 0.72);
    const scale = dpi / 72;

    const outDoc = await PDFDocument.create();
    for (let p = 1; p <= doc.pageCount; p++) {
      const pdfPage = await doc.pdfDoc.getPage(p);
      const vp1 = pdfPage.getViewport({ scale: 1 });
      const vp = pdfPage.getViewport({ scale });
      const cv = document.createElement("canvas");
      cv.width = Math.round(vp.width);
      cv.height = Math.round(vp.height);
      const ctx = cv.getContext("2d", { alpha: false });
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, cv.width, cv.height);
      await pdfPage.render({ canvasContext: ctx, viewport: vp }).promise;
      const jpgUrl = cv.toDataURL("image/jpeg", quality);
      const jpgBytes = Uint8Array.from(atob(jpgUrl.split(",")[1]), c => c.charCodeAt(0));
      const jpg = await outDoc.embedJpg(jpgBytes);
      const pg = outDoc.addPage([vp1.width, vp1.height]);
      pg.drawImage(jpg, { x: 0, y: 0, width: vp1.width, height: vp1.height });
    }

    const rasterBytes = await outDoc.save({ useObjectStreams: true });
    // Smart guard: for already-compact vector PDFs, compare lossless object-stream optimization vs JPEG rasterization and pick the smallest!
    let losslessBytes = null;
    try {
      const vecDoc = await PDFDocument.load(doc.bytes.slice(), { ignoreEncryption: true });
      losslessBytes = await vecDoc.save({ useObjectStreams: true });
    } catch (_) {}
    let bestBytes = rasterBytes;
    let note = "";
    if (losslessBytes && losslessBytes.byteLength < rasterBytes.byteLength) {
      bestBytes = losslessBytes.byteLength <= doc.size ? losslessBytes : doc.bytes.slice();
      note = " (lossless vector optimum)";
    }
    const origSz = doc.size;
    const newSz = bestBytes.byteLength;
    const savedPct = origSz > 0 ? Math.max(0, ((origSz - newSz) / origSz) * 100).toFixed(1) : "0.0";
    TOOLBOX_STATE.lastCompressStats = { origSz, newSz, savedPct, bytes: bestBytes, filename: doc.name.replace(/\.pdf$/i, "") + `_compressed_${preset}.pdf` };
    _toast(`✓ Compressed${note}: ${global.PdfReaderCore.formatBytes(origSz)} → ${global.PdfReaderCore.formatBytes(newSz)} (${savedPct}% saved)`, "success");
    return TOOLBOX_STATE.lastCompressStats;
  }

  // ---------- 8. Metadata Editor & Double-Blind Anonymizer ----------
  async function readMetadata(doc) {
    if (!doc) return {};
    try {
      const { PDFDocument } = await global.PdfReaderCore.ensurePdfLib();
      const libDoc = await PDFDocument.load(doc.bytes.slice(), { ignoreEncryption: true });
      return {
        title: libDoc.getTitle() || "",
        author: libDoc.getAuthor() || "",
        subject: libDoc.getSubject() || "",
        keywords: libDoc.getKeywords() || "",
        creator: libDoc.getCreator() || "",
        producer: libDoc.getProducer() || ""
      };
    } catch (_) {
      return { title: "", author: "", subject: "", keywords: "", creator: "", producer: "" };
    }
  }

  async function saveMetadata(meta = {}, anonymize = false, applyToActive = true) {
    const doc = global.PdfReaderCore.getActiveDoc();
    if (!doc) return null;
    const { PDFDocument } = await global.PdfReaderCore.ensurePdfLib();
    const libDoc = await PDFDocument.load(doc.bytes.slice(), { ignoreEncryption: true });
    if (anonymize) {
      libDoc.setTitle(meta.keepTitle ? (libDoc.getTitle() || "") : "");
      libDoc.setAuthor("");
      libDoc.setSubject("");
      libDoc.setKeywords([]);
      libDoc.setCreator("");
      libDoc.setProducer("");
      try {
        libDoc.setCreationDate(new Date(0));
        libDoc.setModificationDate(new Date(0));
      } catch (_) {}
    } else {
      libDoc.setTitle(String(meta.title || ""));
      libDoc.setAuthor(String(meta.author || ""));
      libDoc.setSubject(String(meta.subject || ""));
      libDoc.setKeywords(String(meta.keywords || "").split(/[,;]+/).map(s => s.trim()).filter(Boolean));
      libDoc.setCreator(String(meta.creator || ""));
      libDoc.setProducer(String(meta.producer || ""));
    }
    const bytes = await libDoc.save();
    if (applyToActive) {
      await global.PdfReaderCore.openFromBytes(bytes, doc.name, { replaceDocId: doc.id });
      _toast(anonymize ? "🛡️ Stripped all author & identifying metadata for double-blind review!" : "✓ Updated PDF metadata properties", "success");
    } else {
      const outName = doc.name.replace(/\.pdf$/i, "") + (anonymize ? "_anonymized.pdf" : "_metadata.pdf");
      global.PdfReaderCore.downloadBlob(new Blob([bytes], { type: "application/pdf" }), outName);
      _toast(`✓ Downloaded ${outName}`, "success");
    }
    return bytes;
  }

  global.PdfPageToolbox = {
    STATE: TOOLBOX_STATE,
    syncOrganizerFromActiveDoc,
    selectPagesPreset,
    toggleCardSelect,
    rotateSelected,
    deleteSelected,
    duplicateSelected,
    insertSpecialPage,
    insertPagesFromPdfFile,
    reorderOrganizerItem,
    compileOrganizerPdf,
    addMergeFiles,
    addOpenDocsToMerge,
    executeMerge,
    parsePageRanges,
    executeSplit,
    applyCrop,
    applyWatermark,
    applyHeadersFooters,
    compressPdf,
    readMetadata,
    saveMetadata
  };
})(typeof window !== "undefined" ? window : globalThis);
