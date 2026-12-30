// ============================================================================
// PDF Reader Core Engine & Multi-Document Session Manager (v427 — Phase 1)
// 100% Client-Side Privacy-First: pdf.js HiDPI rendering, selectable text layer,
// clickable links, Dark Mode image-color preservation, full-text search, TOC,
// attachments, multi-column text extraction, and built-in scientific sample PDF.
// ============================================================================

(function (global) {
  "use strict";

  const PDFJS_WORKER_CDN = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";

  function ensurePdfJsWorker() {
    if (!global.pdfjsLib) {
      throw new Error("PDF.js library is not loaded yet.");
    }
    if (global.pdfjsLib.GlobalWorkerOptions && !global.pdfjsLib.GlobalWorkerOptions.workerSrc) {
      global.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER_CDN;
    }
    return global.pdfjsLib;
  }

  async function ensurePdfLib() {
    if (global.PDFLib) return global.PDFLib;
    // Dynamic fallback loader if deferred script is still loading
    await new Promise((resolve, reject) => {
      let tries = 0;
      const iv = setInterval(() => {
        if (global.PDFLib) { clearInterval(iv); resolve(); }
        else if (++tries > 40) {
          clearInterval(iv);
          const s = document.createElement("script");
          s.src = "https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/dist/pdf-lib.min.js";
          s.onload = () => resolve();
          s.onerror = () => reject(new Error("Could not load pdf-lib library."));
          document.head.appendChild(s);
        }
      }, 100);
    });
    return global.PDFLib;
  }

  let _docSeq = 1;

  const SESSION = {
    docs: [],            // [{ id, name, bytes, size, pdfDoc, pageCount, page, zoom, zoomMode, rotation, viewMode, coverOffset, theme, preserveImages, splitMode, splitDocId, splitPage, outline, attachments, metadata, annotations, undoStack, redoStack, formValues, formMeta, searchQuery, searchOpts, searchMatches, searchIdx, pageTextCache }]
    activeDocId: null,
    activeSubTab: "reader", // "reader" | "toolbox" | "converter" | "ocr"
    sidebarOpen: true,
    sidebarTab: "thumbs",   // "thumbs" | "outline" | "notes" | "attachments"
    fullscreen: false,
    searchBarOpen: false
  };

  function getActiveDoc() {
    if (!SESSION.docs.length) return null;
    return SESSION.docs.find(d => d.id === SESSION.activeDocId) || SESSION.docs[0];
  }

  function getDocById(id) {
    return SESSION.docs.find(d => d.id === id) || null;
  }

  function formatBytes(b) {
    const n = Number(b) || 0;
    if (n < 1024) return `${n} B`;
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
    return `${(n / (1024 * 1024)).toFixed(2)} MB`;
  }

  async function _loadOutlineFlat(pdfDoc) {
    try {
      const outline = await pdfDoc.getOutline();
      if (!outline || !outline.length) return [];
      const flat = [];
      async function walk(items, depth) {
        for (const item of items) {
          let pageNum = 1;
          try {
            let dest = item.dest;
            if (typeof dest === "string") dest = await pdfDoc.getDestination(dest);
            if (Array.isArray(dest) && dest[0]) {
              const idx = await pdfDoc.getPageIndex(dest[0]);
              pageNum = idx + 1;
            }
          } catch (_) {}
          flat.push({ title: String(item.title || "Untitled"), page: pageNum, depth });
          if (item.items && item.items.length) await walk(item.items, depth + 1);
        }
      }
      await walk(outline, 0);
      return flat;
    } catch (_) {
      return [];
    }
  }

  async function _loadAttachmentsList(pdfDoc) {
    try {
      const att = await pdfDoc.getAttachments();
      if (!att) return [];
      return Object.entries(att).map(([key, val]) => ({
        key,
        filename: val.filename || key,
        content: val.content,
        size: val.content ? val.content.byteLength : 0
      }));
    } catch (_) {
      return [];
    }
  }

  async function openFromBytes(uint8Array, filename = "Document.pdf", opts = {}) {
    const pdfjs = ensurePdfJsWorker();
    const cleanBytes = uint8Array instanceof Uint8Array ? new Uint8Array(uint8Array) : new Uint8Array(uint8Array);
    // Pass a copy to pdf.js because its worker transfers/detaches the underlying ArrayBuffer!
    const loadingTask = pdfjs.getDocument({ data: cleanBytes.slice() });
    const pdfDoc = await loadingTask.promise;
    const outline = await _loadOutlineFlat(pdfDoc);
    const attachments = await _loadAttachmentsList(pdfDoc);
    let meta = {};
    try {
      const md = await pdfDoc.getMetadata();
      meta = (md && md.info) || {};
    } catch (_) {}

    const doc = {
      id: `pdf_${_docSeq++}_${Date.now().toString(36)}`,
      name: String(filename || "Document.pdf"),
      bytes: cleanBytes,
      size: cleanBytes.byteLength,
      pdfDoc,
      pageCount: pdfDoc.numPages,
      page: 1,
      zoom: 1.15,
      zoomMode: "fit-width", // "fit-width" | "fit-page" | "custom"
      rotation: 0,
      viewMode: "continuous", // "single" | "continuous" | "spread"
      coverOffset: true,
      theme: "light", // "light" | "sepia" | "dark" | "midnight"
      preserveImages: true,
      splitMode: false,
      splitDocId: null,
      splitPage: Math.min(2, pdfDoc.numPages),
      outline,
      attachments,
      metadata: meta,
      annotations: {},   // { [pageNum]: [annotObj, ...] }
      undoStack: [],
      redoStack: [],
      formValues: {},    // { [fieldName]: value }
      formMeta: null,
      searchQuery: "",
      searchOpts: { matchCase: false, wholeWord: false },
      searchMatches: [], // [{ page, idx, text, rects }]
      searchIdx: -1,
      pageTextCache: {}  // { [pageNum]: { str, items, viewport } }
    };

    // Detect AcroForm fields lazily via pdf-lib if available
    if (global.PDFLib) {
      try {
        const libDoc = await global.PDFLib.PDFDocument.load(cleanBytes.slice(), { ignoreEncryption: true });
        const form = libDoc.getForm();
        const fields = form.getFields();
        doc.formMeta = fields.map(f => {
          const name = f.getName();
          const ctor = f.constructor ? f.constructor.name : "";
          let kind = "text", value = "", options = [];
          try {
            if (/CheckBox/i.test(ctor)) { kind = "checkbox"; value = f.isChecked(); }
            else if (/Dropdown|OptionList/i.test(ctor)) { kind = "select"; options = f.getOptions(); value = (f.getSelected() || [])[0] || ""; }
            else if (/RadioGroup/i.test(ctor)) { kind = "radio"; options = f.getOptions(); value = f.getSelected() || ""; }
            else { kind = "text"; value = f.getText() || ""; }
          } catch (_) {}
          doc.formValues[name] = value;
          return { name, kind, options };
        });
      } catch (_) {
        doc.formMeta = [];
      }
    }

    if (opts.replaceDocId) {
      const idx = SESSION.docs.findIndex(d => d.id === opts.replaceDocId);
      if (idx >= 0) {
        const old = SESSION.docs[idx];
        doc.id = old.id;
        doc.theme = old.theme;
        doc.preserveImages = old.preserveImages;
        doc.viewMode = old.viewMode;
        doc.zoomMode = old.zoomMode;
        doc.zoom = old.zoom;
        doc.page = Math.min(old.page, doc.pageCount);
        doc.splitMode = old.splitMode;
        doc.splitDocId = old.splitDocId;
        doc.splitPage = Math.min(old.splitPage || 1, doc.pageCount);
        if (opts.preserveAnnotations) {
          doc.annotations = old.annotations;
        }
        try { old.pdfDoc.destroy(); } catch (_) {}
        SESSION.docs[idx] = doc;
        SESSION.activeDocId = doc.id;
        return doc;
      }
    }

    SESSION.docs.push(doc);
    SESSION.activeDocId = doc.id;
    return doc;
  }

  async function openFiles(fileList) {
    const arr = Array.from(fileList || []).filter(f => /\.pdf$/i.test(f.name) || f.type === "application/pdf");
    if (!arr.length) return [];
    const opened = [];
    for (const f of arr) {
      const buf = await f.arrayBuffer();
      const doc = await openFromBytes(new Uint8Array(buf), f.name);
      opened.push(doc);
    }
    return opened;
  }

  function switchDoc(docId) {
    const found = SESSION.docs.find(d => d.id === docId);
    if (found) SESSION.activeDocId = found.id;
    return found;
  }

  function closeDoc(docId) {
    const idx = SESSION.docs.findIndex(d => d.id === docId);
    if (idx < 0) return;
    const [removed] = SESSION.docs.splice(idx, 1);
    try { removed.pdfDoc.destroy(); } catch (_) {}
    if (SESSION.activeDocId === docId) {
      SESSION.activeDocId = SESSION.docs.length ? SESSION.docs[Math.max(0, idx - 1)].id : null;
    }
  }

  // ---------- Built-in Scientific Paper Sample PDF (100% Client-Side via pdf-lib) ----------
  async function createSampleScientificPdf() {
    const { PDFDocument, StandardFonts, rgb } = await ensurePdfLib();
    const pdfDoc = await PDFDocument.create();
    pdfDoc.setTitle("Electrically Tunable Spin-Valley Physics and Rashba Splitting in Janus MoSSe Monolayers");
    pdfDoc.setAuthor("Vu Tien Lam, Computational Materials Group (SKKU)");
    pdfDoc.setSubject("First-principles DFT, SOC, Spin-Valley Coupling & Strain Engineering");
    pdfDoc.setKeywords(["Janus MoSSe", "DFT", "Rashba", "Spin-Valley", "2D Materials", "CASTEP", "VASP"]);
    pdfDoc.setCreator("Computational Database — PDF Studio");
    pdfDoc.setProducer("pdf-lib Client-Side Engine");

    const fontSerif = await pdfDoc.embedFont(StandardFonts.TimesRoman);
    const fontSerifB = await pdfDoc.embedFont(StandardFonts.TimesRomanBold);
    const fontSerifI = await pdfDoc.embedFont(StandardFonts.TimesRomanItalic);
    const fontSans = await pdfDoc.embedFont(StandardFonts.Helvetica);
    const fontSansB = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

    const W = 595.28, H = 841.89; // A4

    // Helper: embed a colorful scientific chart PNG into page 2 so Dark Mode "Preserve Image Colors" is visually testable!
    const figCanvas = document.createElement("canvas");
    figCanvas.width = 640; figCanvas.height = 320;
    const fctx = figCanvas.getContext("2d");
    fctx.fillStyle = "#ffffff"; fctx.fillRect(0, 0, 640, 320);
    fctx.strokeStyle = "#cbd5e1"; fctx.lineWidth = 1;
    for (let x = 70; x <= 600; x += 66) { fctx.beginPath(); fctx.moveTo(x, 30); fctx.lineTo(x, 265); fctx.stroke(); }
    for (let y = 30; y <= 265; y += 47) { fctx.beginPath(); fctx.moveTo(70, y); fctx.lineTo(600, y); fctx.stroke(); }
    fctx.strokeStyle = "#1e293b"; fctx.lineWidth = 2; fctx.strokeRect(70, 30, 530, 235);
    // Curve 1 (Band Gap Eg vs Biaxial Strain)
    fctx.strokeStyle = "#dc2626"; fctx.lineWidth = 3.2; fctx.beginPath();
    for (let i = 0; i <= 100; i++) {
      const s = -4 + 8 * i / 100;
      const eg = 1.62 - 0.145 * s - 0.008 * s * s;
      const px = 70 + (i / 100) * 530;
      const py = 265 - ((eg - 0.6) / 1.8) * 235;
      if (i === 0) fctx.moveTo(px, py); else fctx.lineTo(px, py);
    }
    fctx.stroke();
    // Curve 2 (Rashba alpha_R)
    fctx.strokeStyle = "#0284c7"; fctx.lineWidth = 3.2; fctx.beginPath();
    for (let i = 0; i <= 100; i++) {
      const s = -4 + 8 * i / 100;
      const ar = 0.72 + 0.095 * s;
      const px = 70 + (i / 100) * 530;
      const py = 265 - ((ar - 0.2) / 1.2) * 235;
      if (i === 0) fctx.moveTo(px, py); else fctx.lineTo(px, py);
    }
    fctx.stroke();
    fctx.fillStyle = "#0f172a"; fctx.font = "bold 16px sans-serif";
    fctx.fillText("Fig. 1: Band Gap Eg (red) & Rashba alpha_R (blue) vs Biaxial Strain", 82, 22);
    fctx.font = "14px sans-serif";
    fctx.fillText("Biaxial Strain e_xx = e_yy (%):  -4%        -2%         0%        +2%        +4%", 95, 294);
    const figPngUrl = figCanvas.toDataURL("image/png");
    const figBytes = Uint8Array.from(atob(figPngUrl.split(",")[1]), c => c.charCodeAt(0));
    const figImg = await pdfDoc.embedPng(figBytes);

    const drawHeaderFooter = (page, num, total) => {
      page.drawText("Journal of Computational 2D Materials — Preprint Manuscript", { x: 48, y: H - 30, size: 8.5, font: fontSans, color: rgb(0.42, 0.36, 0.32) });
      page.drawLine({ start: { x: 48, y: H - 36 }, end: { x: W - 48, y: H - 36 }, thickness: 0.6, color: rgb(0.82, 0.75, 0.68) });
      page.drawText(`Page ${num} of ${total}  |  DOI: 10.1038/s41524-026-01942-x`, { x: 48, y: 26, size: 8.5, font: fontSans, color: rgb(0.42, 0.36, 0.32) });
    };

    const drawWrapped = (page, text, x, y, maxW, size, font, color = rgb(0.12, 0.1, 0.08), lineGap = 1.42) => {
      const words = text.split(/\s+/);
      let line = "", cy = y;
      for (const w of words) {
        const test = line ? `${line} ${w}` : w;
        if (font.widthOfTextAtSize(test, size) > maxW && line) {
          page.drawText(line, { x, y: cy, size, font, color });
          cy -= size * lineGap;
          line = w;
        } else {
          line = test;
        }
      }
      if (line) {
        page.drawText(line, { x, y: cy, size, font, color });
        cy -= size * lineGap;
      }
      return cy;
    };

    // Page 1: Title, Authors, Abstract, Two-Column Intro & Methods
    const p1 = pdfDoc.addPage([W, H]);
    drawHeaderFooter(p1, 1, 4);
    let y = H - 72;
    y = drawWrapped(p1, "Electrically Tunable Spin-Valley Coupling and Rashba Splitting in Janus MoSSe Monolayers", 48, y, W - 96, 17, fontSerifB, rgb(0.14, 0.09, 0.06), 1.28);
    y -= 4;
    p1.drawText("Vu Tien Lam*, Department of Energy Science, Sungkyunkwan University (SKKU), Suwon 16419, Republic of Korea", { x: 48, y, size: 9.5, font: fontSerifI, color: rgb(0.32, 0.26, 0.22) });
    y -= 20;
    p1.drawRectangle({ x: 48, y: y - 92, width: W - 96, height: 100, color: rgb(0.98, 0.96, 0.93), borderColor: rgb(0.84, 0.76, 0.67), borderWidth: 0.8 });
    p1.drawText("Abstract", { x: 58, y: y - 8, size: 11, font: fontSansB, color: rgb(0.68, 0.31, 0.05) });
    drawWrapped(p1, "Broken out-of-plane mirror symmetry in two-dimensional Janus transition-metal dichalcogenides (MoSSe, WSSe) induces an intrinsic vertical dipole field and sizeable Rashba spin-orbit coupling alongside valley-contrasting Zeeman splitting. Using first-principles density functional theory (VASP PAW-PBE and CASTEP norm-conserving pseudopotentials with spin-orbit coupling), we quantify the evolution of band gap Eg, valley splitting, and Rashba parameter alpha_R under biaxial strain (-4% to +4%) and vertical electric fields (-0.5 to +0.5 V/A).", 58, y - 24, W - 116, 9.6, fontSerif, rgb(0.15, 0.12, 0.1), 1.38);

    // Two-column body on Page 1
    const colW = (W - 96 - 18) / 2;
    const colL = 48, colR = 48 + colW + 18;
    let yL = y - 116, yR = yL;
    p1.drawText("1. Introduction", { x: colL, y: yL, size: 12, font: fontSansB, color: rgb(0.15, 0.1, 0.07) });
    yL -= 18;
    yL = drawWrapped(p1, "Two-dimensional (2D) Janus transition-metal dichalcogenides (TMDs) break vertical reflection symmetry by placing distinct chalcogen atoms (S and Se) on opposite faces of the Mo plane. This structural asymmetry produces an intrinsic electrostatic potential difference Delta Phi = 0.74 eV across the monolayer, activating linear-in-k Rashba spin splitting around the Gamma point while retaining strong valley-selective circular dichroism at the K and K' corners of the hexagonal Brillouin zone.", colL, yL, colW, 9.8, fontSerif);
    yL -= 8;
    yL = drawWrapped(p1, "Controlling the interplay between Zeeman-type spin-valley locking and Rashba spin textures via mechanical strain or perpendicular electric gating enables dissipationless spintronic transistors and non-volatile valleytronic memories at room temperature.", colL, yL, colW, 9.8, fontSerif);

    p1.drawText("2. Computational Methodology", { x: colR, y: yR, size: 12, font: fontSansB, color: rgb(0.15, 0.1, 0.07) });
    yR -= 18;
    yR = drawWrapped(p1, "All structural relaxations and electronic band calculations were performed using the Vienna Ab initio Simulation Package (VASP 6.4) with projector augmented-wave (PAW) potentials and the Perdew-Burke-Ernzerhof (PBE) exchange-correlation functional. A plane-wave kinetic energy cutoff of 520 eV and a 15x15x1 Gamma-centered Monkhorst-Pack k-mesh ensured total energy convergence better than 1e-6 eV.", colR, yR, colW, 9.8, fontSerif);
    yR -= 8;
    yR = drawWrapped(p1, "A vacuum spacing of 20 A along the c-axis with dipole corrections (IDIPOL = 3, LDIPOL = .TRUE.) eliminated spurious periodic image interactions. Non-collinear spin-orbit coupling (LSORBIT = .TRUE.) was included self-consistently for all band dispersion, Berry curvature, and optical absorption calculations.", colR, yR, colW, 9.8, fontSerif);

    // Page 2: Results, Embedded Color Figure & Quantitative Table
    const p2 = pdfDoc.addPage([W, H]);
    drawHeaderFooter(p2, 2, 4);
    let y2 = H - 64;
    p2.drawText("3. Results and Discussion: Strain-Tuned Electronic & Spin Properties", { x: 48, y: y2, size: 13, font: fontSansB, color: rgb(0.68, 0.31, 0.05) });
    y2 -= 18;
    y2 = drawWrapped(p2, "Under pristine equilibrium (a = 3.252 A), monolayer Janus MoSSe is a direct-gap semiconductor with Eg = 1.56 eV (PBE+SOC) at the K/K' valleys and valence-band spin splitting Delta_VBM = 169 meV. Tensile biaxial strain narrows the band gap monotonically at -145 meV/% while driving a direct-to-indirect transition beyond +2.4% strain as the Gamma-point valence band rises rapidly.", 48, y2, W - 96, 10.2, fontSerif);
    y2 -= 10;
    // Draw embedded colorful scientific figure
    const figDims = figImg.scale(0.76);
    p2.drawImage(figImg, { x: (W - figDims.width) / 2, y: y2 - figDims.height, width: figDims.width, height: figDims.height });
    y2 -= figDims.height + 24;

    p2.drawText("Table 1. Calculated lattice constant, band gap, valence SOC splitting, and Rashba alpha_R of Janus MoSSe.", { x: 48, y: y2, size: 9.8, font: fontSerifB });
    y2 -= 16;
    const rows = [
      ["Strain (%)", "Lattice a (A)", "Eg (eV)", "Gap Type", "Delta_VBM (meV)", "alpha_R (eV A)"],
      ["-4.0%", "3.122", "2.07", "Indirect", "152.4", "0.34"],
      ["-2.0%", "3.187", "1.88", "Direct (K)", "161.8", "0.53"],
      ["0.0%", "3.252", "1.56", "Direct (K)", "169.2", "0.72"],
      ["+2.0%", "3.317", "1.24", "Direct (K)", "174.5", "0.91"],
      ["+4.0%", "3.382", "0.92", "Indirect", "178.9", "1.10"]
    ];
    const colXs = [52, 132, 224, 294, 382, 478];
    rows.forEach((r, ri) => {
      if (ri === 0) {
        p2.drawRectangle({ x: 48, y: y2 - 5, width: W - 96, height: 18, color: rgb(0.95, 0.91, 0.85) });
      } else if (ri % 2 === 0) {
        p2.drawRectangle({ x: 48, y: y2 - 5, width: W - 96, height: 17, color: rgb(0.985, 0.975, 0.96) });
      }
      r.forEach((cell, ci) => {
        p2.drawText(cell, { x: colXs[ci], y: y2, size: 9.5, font: ri === 0 ? fontSansB : fontSans, color: rgb(0.14, 0.11, 0.09) });
      });
      y2 -= 18;
    });

    // Page 3: Conclusions & References (ideal for Split-Pane reading alongside Page 1/2!)
    const p3 = pdfDoc.addPage([W, H]);
    drawHeaderFooter(p3, 3, 4);
    let y3 = H - 64;
    p3.drawText("4. Conclusions", { x: 48, y: y3, size: 13, font: fontSansB, color: rgb(0.68, 0.31, 0.05) });
    y3 -= 18;
    y3 = drawWrapped(p3, "We demonstrated that biaxial strain and vertical electric fields serve as orthogonal tuning knobs in Janus MoSSe monolayers: strain governs the direct-to-indirect band gap crossover and carrier effective mass, whereas perpendicular electric gating linearly modulates the Rashba coefficient alpha_R by +/- 38% without degrading valley polarization.", 48, y3, W - 96, 10.2, fontSerif);
    y3 -= 16;
    p3.drawText("References", { x: 48, y: y3, size: 13, font: fontSansB, color: rgb(0.15, 0.1, 0.07) });
    y3 -= 18;
    const refs = [
      "[1] A.-Y. Lu et al., Janus monolayers of transition metal dichalcogenides, Nature Nanotechnology 12, 744 (2017). https://doi.org/10.1038/nnano.2017.100",
      "[2] J. Zhang et al., Janus monolayer transition-metal dichalcogenides, ACS Nano 11, 8192 (2017). https://doi.org/10.1021/acsnano.7b03186",
      "[3] Q.-F. Yao et al., Manipulation of the large Rashba spin splitting in polar two-dimensional transition-metal dichalcogenides, Phys. Rev. B 95, 165401 (2017).",
      "[4] D. Xiao et al., Coupled spin and valley physics in monolayers of MoS2 and other group-VI dichalcogenides, Phys. Rev. Lett. 108, 196802 (2012)."
    ];
    for (const rf of refs) {
      y3 = drawWrapped(p3, rf, 48, y3, W - 96, 9.6, fontSerif, rgb(0.2, 0.17, 0.14), 1.42) - 4;
    }

    // Page 4: Interactive Peer-Review Evaluation Form (tests genuine AcroForm filling + pdf-lib save!)
    const p4 = pdfDoc.addPage([W, H]);
    drawHeaderFooter(p4, 4, 4);
    let y4 = H - 64;
    p4.drawText("5. Interactive Peer-Review & Manuscript Sign-Off Form (AcroForm)", { x: 48, y: y4, size: 13, font: fontSansB, color: rgb(0.68, 0.31, 0.05) });
    y4 -= 16;
    p4.drawText("Fill out the live PDF form fields below, add highlights, signatures, or redactions, and save as an edited or flattened PDF.", { x: 48, y: y4, size: 9.5, font: fontSans, color: rgb(0.38, 0.33, 0.28) });
    y4 -= 32;

    const form = pdfDoc.getForm();
    p4.drawText("Reviewer Name:", { x: 48, y: y4 + 6, size: 10.5, font: fontSansB });
    const fName = form.createTextField("reviewer_name");
    fName.setText("");
    fName.addToPage(p4, { x: 165, y: y4 - 2, width: 340, height: 22 });
    y4 -= 36;

    p4.drawText("Institution / Email:", { x: 48, y: y4 + 6, size: 10.5, font: fontSansB });
    const fInst = form.createTextField("reviewer_affiliation");
    fInst.setText("");
    fInst.addToPage(p4, { x: 165, y: y4 - 2, width: 340, height: 22 });
    y4 -= 36;

    p4.drawText("Recommendation:", { x: 48, y: y4 + 6, size: 10.5, font: fontSansB });
    const fRec = form.createDropdown("recommendation");
    fRec.addOptions(["Accept as Submitted", "Minor Revision", "Major Revision", "Reject"]);
    fRec.select("Minor Revision");
    fRec.addToPage(p4, { x: 165, y: y4 - 2, width: 220, height: 22 });
    y4 -= 36;

    p4.drawText("Double-Blind Verified:", { x: 48, y: y4 + 4, size: 10.5, font: fontSansB });
    const fChk = form.createCheckBox("blind_review_verified");
    fChk.check();
    fChk.addToPage(p4, { x: 185, y: y4, width: 16, height: 16 });
    p4.drawText("Author metadata checked & ready for anonymous review", { x: 210, y: y4 + 4, size: 9.8, font: fontSans });
    y4 -= 42;

    p4.drawText("Confidential Note (Test True Redaction Here):", { x: 48, y: y4, size: 10.5, font: fontSansB, color: rgb(0.7, 0.12, 0.12) });
    y4 -= 16;
    p4.drawText("Internal Contact: lamvt.skku@gmail.com  |  Grant ID: NRF-2026-SKKU-90412", { x: 48, y: y4, size: 10, font: fontSans });

    const outBytes = await pdfDoc.save();
    return openFromBytes(outBytes, "Janus_MoSSe_Sample_Paper.pdf");
  }

  // ---------- Smart Image Bounding-Box Detector for Dark Mode "Preserve Original Image Colors" ----------
  async function _detectPageImageRects(pdfPage, viewport) {
    try {
      const pdfjs = ensurePdfJsWorker();
      const opList = await pdfPage.getOperatorList();
      const OPS = pdfjs.OPS;
      // Track 2D affine matrix stack [a, b, c, d, e, f]
      const mul = (m1, m2) => [
        m1[0] * m2[0] + m1[2] * m2[1],
        m1[1] * m2[0] + m1[3] * m2[1],
        m1[0] * m2[2] + m1[2] * m2[3],
        m1[1] * m2[2] + m1[3] * m2[3],
        m1[0] * m2[4] + m1[2] * m2[5] + m1[4],
        m1[1] * m2[4] + m1[3] * m2[5] + m1[5]
      ];
      const apply = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
      let ctm = [...viewport.transform];
      const stack = [];
      const rects = [];

      for (let i = 0; i < opList.fnArray.length; i++) {
        const fn = opList.fnArray[i];
        const args = opList.argsArray[i];
        if (fn === OPS.save) {
          stack.push([...ctm]);
        } else if (fn === OPS.restore) {
          if (stack.length) ctm = stack.pop();
        } else if (fn === OPS.transform && args && args.length === 6) {
          ctm = mul(ctm, args);
        } else if (
          fn === OPS.paintImageXObject ||
          fn === OPS.paintInlineImageXObject ||
          fn === OPS.paintJpegXObject
        ) {
          const pts = [apply(ctm, 0, 0), apply(ctm, 1, 0), apply(ctm, 0, 1), apply(ctm, 1, 1)];
          const xs = pts.map(p => p[0]);
          const ys = pts.map(p => p[1]);
          const x = Math.max(0, Math.min(...xs));
          const y = Math.max(0, Math.min(...ys));
          const w = Math.min(viewport.width, Math.max(...xs)) - x;
          const h = Math.min(viewport.height, Math.max(...ys)) - y;
          if (w > 24 && h > 24) rects.push({ x, y, w, h });
        }
      }
      return rects;
    } catch (_) {
      return [];
    }
  }

  // ---------- HiDPI Page Renderer (Canvas + Dark Image Restore + Text Layer + Link Layer + Search Hits) ----------
  async function renderPageIntoFrame(doc, pageNum, frameEl, opts = {}) {
    if (!doc || !doc.pdfDoc || !frameEl) return null;
    const pdfPage = await doc.pdfDoc.getPage(pageNum);
    const totalRot = ((pdfPage.rotate || 0) + (doc.rotation || 0)) % 360;
    const baseVp = pdfPage.getViewport({ scale: 1, rotation: totalRot });

    let scale = doc.zoom || 1.15;
    if (opts.scaleOverride) {
      scale = opts.scaleOverride;
    } else if (doc.zoomMode === "fit-width" && opts.containerWidth > 120) {
      const targetW = doc.viewMode === "spread"
        ? Math.max(260, (opts.containerWidth - 52) / 2)
        : Math.max(280, opts.containerWidth - 40);
      scale = Math.max(0.45, Math.min(3.0, targetW / baseVp.width));
    } else if (doc.zoomMode === "fit-page" && opts.containerWidth > 120 && opts.containerHeight > 180) {
      const targetW = doc.viewMode === "spread"
        ? Math.max(260, (opts.containerWidth - 52) / 2)
        : Math.max(280, opts.containerWidth - 40);
      const targetH = Math.max(280, opts.containerHeight - 40);
      scale = Math.max(0.4, Math.min(3.0, Math.min(targetW / baseVp.width, targetH / baseVp.height)));
    }

    const viewport = pdfPage.getViewport({ scale, rotation: totalRot });
    const cssW = Math.round(viewport.width);
    const cssH = Math.round(viewport.height);
    const dpr = Math.min(2.5, window.devicePixelRatio || 1.5);

    frameEl.style.width = `${cssW}px`;
    frameEl.style.height = `${cssH}px`;
    frameEl.dataset.page = String(pageNum);
    frameEl.dataset.scale = String(scale);
    frameEl.dataset.cssW = String(cssW);
    frameEl.dataset.cssH = String(cssH);

    // 1) Main HiDPI PDF Canvas
    let canvas = frameEl.querySelector(".pdfx-page-canvas");
    if (!canvas) {
      canvas = document.createElement("canvas");
      canvas.className = "pdfx-page-canvas";
      frameEl.appendChild(canvas);
    }
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    const ctx = canvas.getContext("2d", { alpha: false });
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, cssW, cssH);
    await pdfPage.render({ canvasContext: ctx, viewport }).promise;

    // 2) Smart Dark Mode Image-Color Preservation Canvas
    let imgRestore = frameEl.querySelector(".pdfx-img-restore-canvas");
    const needImgRestore = (doc.theme === "dark" || doc.theme === "midnight") && doc.preserveImages;
    if (needImgRestore) {
      const imgRects = await _detectPageImageRects(pdfPage, viewport);
      if (imgRects.length) {
        if (!imgRestore) {
          imgRestore = document.createElement("canvas");
          imgRestore.className = "pdfx-img-restore-canvas";
          frameEl.appendChild(imgRestore);
        }
        imgRestore.width = canvas.width;
        imgRestore.height = canvas.height;
        const rctx = imgRestore.getContext("2d");
        rctx.clearRect(0, 0, imgRestore.width, imgRestore.height);
        for (const r of imgRects) {
          const sx = Math.max(0, Math.floor(r.x * dpr));
          const sy = Math.max(0, Math.floor(r.y * dpr));
          const sw = Math.min(canvas.width - sx, Math.ceil(r.w * dpr));
          const sh = Math.min(canvas.height - sy, Math.ceil(r.h * dpr));
          if (sw > 4 && sh > 4) {
            rctx.drawImage(canvas, sx, sy, sw, sh, sx, sy, sw, sh);
          }
        }
      } else if (imgRestore) {
        imgRestore.remove();
      }
    } else if (imgRestore) {
      imgRestore.remove();
    }

    // 3) Selectable Text Layer
    let textLayer = frameEl.querySelector(".pdfx-text-layer");
    if (!textLayer) {
      textLayer = document.createElement("div");
      textLayer.className = "pdfx-text-layer";
      frameEl.appendChild(textLayer);
    }
    textLayer.innerHTML = "";
    const textContent = await pdfPage.getTextContent();
    const pdfjs = ensurePdfJsWorker();
    const frag = document.createDocumentFragment();
    for (const item of textContent.items) {
      if (!item.str) continue;
      const tx = pdfjs.Util.transform(viewport.transform, item.transform);
      const fontH = Math.hypot(tx[2], tx[3]) || Math.abs(tx[0]) || 10;
      const angle = Math.atan2(tx[1], tx[0]);
      const sp = document.createElement("span");
      sp.textContent = item.str;
      sp.style.left = `${tx[4]}px`;
      sp.style.top = `${tx[5] - fontH * 0.88}px`;
      sp.style.fontSize = `${fontH}px`;
      sp.style.fontFamily = "sans-serif";
      if (item.width > 0) {
        const expectedW = item.width * scale;
        const estW = Math.max(1, item.str.length * fontH * 0.52);
        const sx = Math.max(0.5, Math.min(2.2, expectedW / estW));
        sp.style.transform = angle ? `rotate(${angle}rad) scaleX(${sx})` : `scaleX(${sx})`;
      } else if (angle) {
        sp.style.transform = `rotate(${angle}rad)`;
      }
      frag.appendChild(sp);
    }
    textLayer.appendChild(frag);

    // 4) Clickable Link Layer & AcroForm Widget Layer
    let linkLayer = frameEl.querySelector(".pdfx-link-layer");
    if (!linkLayer) {
      linkLayer = document.createElement("div");
      linkLayer.className = "pdfx-link-layer";
      frameEl.appendChild(linkLayer);
    }
    linkLayer.innerHTML = "";

    let formLayer = frameEl.querySelector(".pdfx-form-layer");
    if (!formLayer) {
      formLayer = document.createElement("div");
      formLayer.className = "pdfx-form-layer";
      frameEl.appendChild(formLayer);
    }
    formLayer.innerHTML = "";

    try {
      const pdfAnnots = await pdfPage.getAnnotations();
      for (const an of pdfAnnots) {
        if (!an.rect || an.rect.length < 4) continue;
        const vr = viewport.convertToViewportRectangle(an.rect);
        const left = Math.min(vr[0], vr[2]);
        const top = Math.min(vr[1], vr[3]);
        const width = Math.abs(vr[2] - vr[0]);
        const height = Math.abs(vr[3] - vr[1]);

        if (an.subtype === "Link") {
          const a = document.createElement("a");
          a.style.left = `${left}px`; a.style.top = `${top}px`;
          a.style.width = `${width}px`; a.style.height = `${height}px`;
          if (an.url) {
            a.href = an.url;
            a.target = "_blank";
            a.rel = "noopener noreferrer";
            a.title = an.url;
          } else if (an.dest) {
            a.href = "#";
            a.onclick = async (ev) => {
              ev.preventDefault();
              try {
                let d = an.dest;
                if (typeof d === "string") d = await doc.pdfDoc.getDestination(d);
                if (Array.isArray(d) && d[0]) {
                  const pIdx = await doc.pdfDoc.getPageIndex(d[0]);
                  if (global.PdfExtensionStudio) global.PdfExtensionStudio.goToPage(pIdx + 1);
                }
              } catch (_) {}
            };
          }
          linkLayer.appendChild(a);
        } else if (an.subtype === "Widget" && an.fieldName && !opts.readOnlyPane) {
          const fname = an.fieldName;
          const curVal = doc.formValues[fname] !== undefined ? doc.formValues[fname] : (an.fieldValue || "");
          let el = null;
          if (an.fieldType === "Btn" && an.checkBox) {
            el = document.createElement("input");
            el.type = "checkbox";
            el.checked = Boolean(curVal && curVal !== "Off");
            el.style.margin = "0";
            el.onchange = () => { doc.formValues[fname] = el.checked; };
          } else if (an.fieldType === "Ch" && Array.isArray(an.options) && an.options.length) {
            el = document.createElement("select");
            an.options.forEach(opt => {
              const o = document.createElement("option");
              o.value = opt.exportValue ?? opt.displayValue ?? String(opt);
              o.textContent = opt.displayValue ?? opt.exportValue ?? String(opt);
              if (o.value === String(curVal)) o.selected = true;
              el.appendChild(o);
            });
            el.onchange = () => { doc.formValues[fname] = el.value; };
          } else if (an.fieldType === "Tx") {
            el = an.multiLine ? document.createElement("textarea") : document.createElement("input");
            if (!an.multiLine) el.type = "text";
            el.value = String(curVal || "");
            el.oninput = () => { doc.formValues[fname] = el.value; };
          }
          if (el) {
            el.className = "pdfx-form-field";
            el.style.left = `${left}px`; el.style.top = `${top}px`;
            el.style.width = `${Math.max(16, width)}px`; el.style.height = `${Math.max(16, height)}px`;
            el.title = `Form field: ${fname}`;
            formLayer.appendChild(el);
          }
        }
      }
    } catch (_) {}

    // 5) Search Highlights Layer
    renderSearchHighlightsOnFrame(doc, pageNum, frameEl, viewport);

    // 6) Annotations Layer (if PdfAnnotator loaded & not readOnlyPane)
    if (global.PdfAnnotator && typeof global.PdfAnnotator.renderPageOverlay === "function") {
      global.PdfAnnotator.renderPageOverlay(doc, pageNum, frameEl, { readOnly: Boolean(opts.readOnlyPane) });
    }

    return { viewport, scale, cssW, cssH };
  }

  // ---------- Full-Text Search Across All Pages ----------
  async function _ensurePageTextCache(doc, pageNum) {
    if (doc.pageTextCache[pageNum]) return doc.pageTextCache[pageNum];
    const page = await doc.pdfDoc.getPage(pageNum);
    const vp1 = page.getViewport({ scale: 1, rotation: (page.rotate || 0) });
    const tc = await page.getTextContent();
    const pdfjs = ensurePdfJsWorker();
    const chunks = [];
    let cursor = 0;
    let fullStr = "";
    for (const item of tc.items) {
      if (!item.str) continue;
      const tx = pdfjs.Util.transform(vp1.transform, item.transform);
      const fh = Math.hypot(tx[2], tx[3]) || Math.abs(tx[0]) || 10;
      const x = tx[4];
      const y = tx[5] - fh * 0.88;
      const w = Math.max(4, item.width || item.str.length * fh * 0.52);
      chunks.push({
        start: cursor,
        end: cursor + item.str.length,
        str: item.str,
        nx: x / vp1.width,
        ny: y / vp1.height,
        nw: w / vp1.width,
        nh: (fh * 1.15) / vp1.height
      });
      fullStr += item.str + " ";
      cursor += item.str.length + 1;
    }
    doc.pageTextCache[pageNum] = { fullStr, chunks };
    return doc.pageTextCache[pageNum];
  }

  async function searchDocument(doc, query, opts = {}) {
    if (!doc) return [];
    const q = String(query || "").trim();
    doc.searchQuery = q;
    doc.searchOpts = { matchCase: Boolean(opts.matchCase), wholeWord: Boolean(opts.wholeWord) };
    doc.searchMatches = [];
    doc.searchIdx = -1;
    if (!q) return [];

    const escRe = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const pattern = doc.searchOpts.wholeWord ? `\\b${escRe}\\b` : escRe;
    const re = new RegExp(pattern, doc.searchOpts.matchCase ? "g" : "gi");

    for (let p = 1; p <= doc.pageCount; p++) {
      const cache = await _ensurePageTextCache(doc, p);
      let m;
      re.lastIndex = 0;
      while ((m = re.exec(cache.fullStr)) !== null) {
        const mStart = m.index;
        const mEnd = m.index + m[0].length;
        const rects = [];
        for (const c of cache.chunks) {
          if (c.end <= mStart) continue;
          if (c.start >= mEnd) break;
          const localS = Math.max(0, mStart - c.start);
          const localE = Math.min(c.str.length, mEnd - c.start);
          const ratioS = c.str.length ? localS / c.str.length : 0;
          const ratioW = c.str.length ? Math.max(0.08, (localE - localS) / c.str.length) : 1;
          rects.push({
            nx: c.nx + c.nw * ratioS,
            ny: c.ny,
            nw: c.nw * ratioW,
            nh: c.nh
          });
        }
        doc.searchMatches.push({ page: p, text: m[0], rects });
        if (doc.searchMatches.length >= 600) break;
      }
      if (doc.searchMatches.length >= 600) break;
    }
    if (doc.searchMatches.length) doc.searchIdx = 0;
    return doc.searchMatches;
  }

  function renderSearchHighlightsOnFrame(doc, pageNum, frameEl) {
    let layer = frameEl.querySelector(".pdfx-search-layer");
    if (!layer) {
      layer = document.createElement("div");
      layer.className = "pdfx-search-layer";
      frameEl.appendChild(layer);
    }
    layer.innerHTML = "";
    if (!doc || !doc.searchMatches || !doc.searchMatches.length) return;
    doc.searchMatches.forEach((m, idx) => {
      if (m.page !== pageNum) return;
      const isCur = idx === doc.searchIdx;
      for (const r of m.rects) {
        const d = document.createElement("div");
        d.className = `pdfx-search-hit${isCur ? " is-current" : ""}`;
        d.style.left = `${(r.nx * 100).toFixed(3)}%`;
        d.style.top = `${(r.ny * 100).toFixed(3)}%`;
        d.style.width = `${(r.nw * 100).toFixed(3)}%`;
        d.style.height = `${(r.nh * 100).toFixed(3)}%`;
        layer.appendChild(d);
      }
    });
  }

  // ---------- Thumbnail Renderer (Reusable for Sidebar & Page Organizer) ----------
  async function renderThumbnailCanvas(pdfDoc, pageNum, maxW = 140) {
    const page = await pdfDoc.getPage(pageNum);
    const vp1 = page.getViewport({ scale: 1 });
    const scale = Math.min(1.2, maxW / vp1.width);
    const vp = page.getViewport({ scale });
    const cv = document.createElement("canvas");
    cv.width = Math.round(vp.width);
    cv.height = Math.round(vp.height);
    const ctx = cv.getContext("2d", { alpha: false });
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, cv.width, cv.height);
    await page.render({ canvasContext: ctx, viewport: vp }).promise;
    return cv;
  }

  // ---------- Full Text Extraction (for Cross-Tool Suite Bridges) ----------
  async function extractFullDocumentText(doc) {
    if (!doc || !doc.pdfDoc) return "";
    const pages = [];
    for (let p = 1; p <= doc.pageCount; p++) {
      const page = await doc.pdfDoc.getPage(p);
      const tc = await page.getTextContent();
      const lines = [];
      let lastY = null, cur = "";
      for (const it of tc.items) {
        const y = it.transform ? Math.round(it.transform[5]) : null;
        if (lastY !== null && y !== null && Math.abs(y - lastY) > 4) {
          if (cur.trim()) lines.push(cur.trim());
          cur = it.str;
        } else {
          cur += (cur && !cur.endsWith(" ") && !it.str.startsWith(" ") ? " " : "") + it.str;
        }
        lastY = y;
      }
      if (cur.trim()) lines.push(cur.trim());
      pages.push(lines.join("\n"));
    }
    return pages.join("\n\n");
  }

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 1000);
  }

  global.PdfReaderCore = {
    SESSION,
    ensurePdfJsWorker,
    ensurePdfLib,
    getActiveDoc,
    getDocById,
    formatBytes,
    openFromBytes,
    openFiles,
    switchDoc,
    closeDoc,
    createSampleScientificPdf,
    renderPageIntoFrame,
    searchDocument,
    renderSearchHighlightsOnFrame,
    renderThumbnailCanvas,
    extractFullDocumentText,
    downloadBlob
  };
})(typeof window !== "undefined" ? window : globalThis);
