// ============================================================================
// Pro Compare 2 Files Studio — Multi-Format Scientific Document Extractor (v377)
// Supports: .docx (Mammoth HTML + tables + styling), .pdf (pdf.js multi-column,
//   hyphenation repair, running header/footer tagging, page numbers),
//   .tex (LaTeX preserving math, \cite, \ref, tabular tables, optional comments),
//   .md (headings, pipe tables, lists), .html, .csv/.tsv (tables), .txt & paste
// 100% Client-Side · Feeds both Mode A (Track Changes) & Mode B (Rebuttal Audit)
// ============================================================================

(function (global) {
  "use strict";

  const SECTION_DEFS = [
    { key: "title", label: "Title & Front Matter", re: /^(?:title|front\s*matter)$/i },
    { key: "abstract", label: "Abstract", re: /^(?:[0-9IVX.]+\s*)?(?:abstract|summary|graphical\s+abstract)\b/i },
    { key: "introduction", label: "Introduction", re: /^(?:[0-9IVX.]+\s*)?(?:introduction|background|overview)\b/i },
    { key: "methods", label: "Methods", re: /^(?:[0-9IVX.]+\s*)?(?:methods?|methodology|computational\s+(?:details?|methods?|methodology|models?|setup|approach)|experimental(?:\s+(?:section|details?|methods?|procedures?))?|materials?\s+and\s+methods?|theoretical\s+(?:methods?|framework|details?)|simulation\s+details?)\b/i },
    { key: "results", label: "Results & Discussion", re: /^(?:[0-9IVX.]+\s*)?(?:results?(?:\s+and\s+discussion)?|discussion|findings|analysis(?:\s+and\s+discussion)?)\b/i },
    { key: "conclusions", label: "Conclusions", re: /^(?:[0-9IVX.]+\s*)?(?:conclusions?|concluding\s+remarks?|summary\s+and\s+(?:outlook|conclusions?))\b/i },
    { key: "acknowledgements", label: "Acknowledgements", re: /^(?:[0-9IVX.]+\s*)?(?:acknowledg(?:e)?ments?|funding|financial\s+support|author\s+contributions?|competing\s+interests?|data\s+availability|supporting\s+information|supplementary\s+(?:information|materials?))\b/i },
    { key: "references", label: "References", re: /^(?:[0-9IVX.]+\s*)?(?:references|bibliography|works\s+cited|literature\s+cited)\b/i }
  ];

  function _cleanLigatures(s) {
    return String(s || "")
      .replace(/\uFB00/g, "ff")
      .replace(/\uFB01/g, "fi")
      .replace(/\uFB02/g, "fl")
      .replace(/\uFB03/g, "ffi")
      .replace(/\uFB04/g, "ffl")
      .replace(/\uFB05|\uFB06/g, "st")
      .replace(/[\u00AD\u200B-\u200D\uFEFF]/g, "");
  }

  function _detectSectionHeading(line) {
    const raw = String(line || "").trim();
    if (!raw || raw.length > 105) return null;
    const cleaned = raw.replace(/^#+\s*/, "").replace(/[:.\s]+$/, "").trim();
    const wc = cleaned.split(/\s+/).filter(Boolean).length;
    if (wc === 0 || wc > 12) return null;
    for (const def of SECTION_DEFS) {
      if (def.key === "title") continue;
      if (def.re.test(cleaned)) {
        return { key: def.key, label: def.label, headingText: cleaned };
      }
    }
    // Numbered scientific subsection e.g. "3.2 Valley Hall Transport" or "2.1 Computational Setup"
    if (/^(?:\d+(?:\.\d+)*|[IVX]+)\.\s+[A-Z][A-Za-z0-9\s,&–\-()/:]{2,75}$/.test(cleaned) && !/[.!?]$/.test(raw)) {
      return { key: null, label: cleaned, headingText: cleaned, isSubheading: true };
    }
    return null;
  }

  function _countWords(text) {
    const t = String(text || "").trim();
    return t ? t.split(/\s+/).length : 0;
  }

  // ---------- 1. DOCX Extractor (Mammoth HTML preserving headings, tables & styling cues) ----------

  async function _extractDocxStructured(arrayBuffer, fileName) {
    if (!global.mammoth) {
      throw new Error("Mammoth.js (.docx) parser is not loaded.");
    }
    let html = "";
    try {
      const res = await global.mammoth.convertToHtml({ arrayBuffer });
      html = res.value || "";
    } catch (_) {
      const raw = await global.mammoth.extractRawText({ arrayBuffer });
      return buildStructuredDocumentFromText(raw.value || "", { fileName, format: "docx" });
    }

    const doc = new DOMParser().parseFromString(`<div>${html}</div>`, "text/html");
    const root = doc.body.firstElementChild;
    const rawBlocks = [];

    const walk = (node) => {
      if (!node) return;
      for (const el of Array.from(node.children || [])) {
        const tag = el.tagName.toUpperCase();
        if (tag === "TABLE") {
          const rows = Array.from(el.querySelectorAll("tr")).map(tr =>
            Array.from(tr.querySelectorAll("th, td")).map(td => _cleanLigatures(td.textContent || "").replace(/\s+/g, " ").trim())
          ).filter(r => r.some(c => c.length > 0));
          if (rows.length) {
            const flatText = rows.map(r => r.join(" | ")).join("\n");
            rawBlocks.push({ type: "table", text: flatText, tableRows: rows });
          }
        } else if (/^H[1-6]$/.test(tag)) {
          const txt = _cleanLigatures(el.textContent || "").replace(/\s+/g, " ").trim();
          if (txt) rawBlocks.push({ type: "heading", level: parseInt(tag[1], 10), text: txt });
        } else if (tag === "UL" || tag === "OL") {
          Array.from(el.children).forEach((li, idx) => {
            const txt = _cleanLigatures(li.textContent || "").replace(/\s+/g, " ").trim();
            if (txt) {
              rawBlocks.push({
                type: "list",
                text: tag === "OL" ? `${idx + 1}. ${txt}` : `• ${txt}`,
                styledSpans: _extractStyledSpans(li)
              });
            }
          });
        } else if (tag === "P" || tag === "BLOCKQUOTE") {
          const txt = _cleanLigatures(el.textContent || "").replace(/\s+/g, " ").trim();
          if (txt) {
            rawBlocks.push({
              type: "paragraph",
              text: txt,
              isBlockquote: tag === "BLOCKQUOTE",
              styledSpans: _extractStyledSpans(el)
            });
          }
        } else if (el.children && el.children.length > 0) {
          walk(el);
        } else {
          const txt = _cleanLigatures(el.textContent || "").replace(/\s+/g, " ").trim();
          if (txt) rawBlocks.push({ type: "paragraph", text: txt });
        }
      }
    };
    walk(root);

    if (!rawBlocks.length) {
      const raw = await global.mammoth.extractRawText({ arrayBuffer });
      return buildStructuredDocumentFromText(raw.value || "", { fileName, format: "docx" });
    }
    return _finalizeStructuredBlocks(rawBlocks, { fileName, format: "docx" });
  }

  function _extractStyledSpans(el) {
    const spans = [];
    if (!el || !el.querySelectorAll) return spans;
    el.querySelectorAll("em, i, strong, b, u, blockquote").forEach(child => {
      const t = (child.textContent || "").replace(/\s+/g, " ").trim();
      if (t.length >= 16) {
        spans.push({ tag: child.tagName.toLowerCase(), text: t });
      }
    });
    return spans.slice(0, 12);
  }

  // ---------- 2. PDF Extractor (Multi-Column + Hyphenation Repair + Header/Footer Tagging) ----------

  async function _extractPdfStructured(arrayBuffer, fileName) {
    if (!global.pdfjsLib) {
      throw new Error("PDF.js library is not loaded.");
    }
    if (global.pdfjsLib.GlobalWorkerOptions && !global.pdfjsLib.GlobalWorkerOptions.workerSrc) {
      global.pdfjsLib.GlobalWorkerOptions.workerSrc =
        "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
    }
    const pdf = await global.pdfjsLib.getDocument({ data: arrayBuffer }).promise;
    const rawPages = [];

    for (let p = 1; p <= pdf.numPages; p++) {
      const page = await pdf.getPage(p);
      const vp = page.getViewport({ scale: 1.0 });
      const pageW = vp.width || 612;
      const pageH = vp.height || 792;
      const tc = await page.getTextContent();
      const items = (tc.items || [])
        .map(it => {
          const str = String(it.str || "");
          if (!str.trim()) return null;
          const x = it.transform ? it.transform[4] : 0;
          const y = it.transform ? it.transform[5] : 0;
          const w = it.width || (str.length * 4.5);
          const h = Math.abs(it.transform ? it.transform[3] : (it.height || 10)) || 10;
          return { str, x, y, w, h, xEnd: x + w };
        })
        .filter(Boolean);

      if (!items.length) {
        rawPages.push({ pageNum: p, entries: [] });
        continue;
      }

      const midX = pageW * 0.5;
      const leftOnly = items.filter(it => it.xEnd < midX + 8);
      const rightOnly = items.filter(it => it.x > midX - 8);
      const spanning = items.filter(it => it.x < midX - 18 && it.xEnd > midX + 18);
      const isTwoColumn =
        leftOnly.length >= 12 &&
        rightOnly.length >= 12 &&
        spanning.length < Math.min(leftOnly.length, rightOnly.length) * 0.45;

      const buildLines = (subset) => {
        if (!subset.length) return [];
        const sorted = [...subset].sort((a, b) => (b.y - a.y) || (a.x - b.x));
        const lines = [];
        for (const it of sorted) {
          let ln = lines.find(l => Math.abs(l.y - it.y) <= Math.max(3.5, Math.min(it.h, l.h) * 0.55));
          if (!ln) {
            ln = { y: it.y, h: it.h, items: [it] };
            lines.push(ln);
          } else {
            ln.items.push(it);
          }
        }
        lines.sort((a, b) => b.y - a.y);
        return lines.map(ln => {
          ln.items.sort((a, b) => a.x - b.x);
          let text = "";
          let prevEnd = null;
          for (const it of ln.items) {
            if (prevEnd !== null && it.x - prevEnd > 1.8 && !text.endsWith(" ")) text += " ";
            text += it.str;
            prevEnd = it.xEnd;
          }
          const nearEdge = ln.y > pageH * 0.925 || ln.y < pageH * 0.068;
          return { y: ln.y, h: ln.h, nearEdge, text: _cleanLigatures(text.replace(/\s+/g, " ").trim()) };
        }).filter(l => l.text.length > 0);
      };

      let orderedLines = [];
      if (isTwoColumn) {
        const topY = pageH * 0.72;
        const topSpan = items.filter(it => it.y >= topY && it.x < midX - 10 && it.xEnd > midX + 10);
        const topSpanMinY = topSpan.length ? Math.min(...topSpan.map(it => it.y)) - 4 : pageH + 10;
        const headerBand = items.filter(it => it.y >= topSpanMinY);
        const bodyItems = items.filter(it => it.y < topSpanMinY);
        const leftBody = bodyItems.filter(it => (it.x + it.xEnd) * 0.5 < midX);
        const rightBody = bodyItems.filter(it => (it.x + it.xEnd) * 0.5 >= midX);
        orderedLines = [...buildLines(headerBand), ...buildLines(leftBody), ...buildLines(rightBody)];
      } else {
        orderedLines = buildLines(items);
      }

      const entries = [];
      let curPara = "";
      let prevY = null;
      let prevH = 10;
      let lineCounter = 0;
      let paraStartLine = 1;

      for (const ln of orderedLines) {
        lineCounter++;
        const isPageNumOnly = ln.nearEdge && /^\s*(?:page\s*)?\d{1,4}(?:\s*(?:of|\/)\s*\d{1,4})?\s*$/i.test(ln.text);
        const isEdgeBanner = ln.nearEdge && ln.text.length < 95 && /preprint|manuscript|submitted|journal|doi:|copyright|©|page \d+/i.test(ln.text);

        if (isPageNumOnly || isEdgeBanner) {
          if (curPara.trim()) {
            entries.push({ text: curPara.trim(), pageNum: p, lineStart: paraStartLine, lineEnd: lineCounter - 1, isHeaderFooter: false });
            curPara = "";
          }
          entries.push({ text: ln.text, pageNum: p, lineStart: lineCounter, lineEnd: lineCounter, isHeaderFooter: true });
          prevY = null;
          continue;
        }

        const yGap = prevY !== null ? (prevY - ln.y) : 0;
        const isSecHead = _detectSectionHeading(ln.text) !== null;
        const startsNew =
          prevY === null ||
          yGap < -30 ||
          yGap > Math.max(15, prevH * 1.72) ||
          isSecHead;

        if (startsNew && curPara.trim()) {
          entries.push({ text: curPara.trim(), pageNum: p, lineStart: paraStartLine, lineEnd: lineCounter - 1, isHeaderFooter: false });
          curPara = "";
        }
        if (!curPara) paraStartLine = lineCounter;

        // Repair line-wrap hyphenation: "elec-\ntronic" -> "electronic"
        if (curPara.endsWith("-") && /^[a-z]/.test(ln.text)) {
          curPara = curPara.slice(0, -1) + ln.text;
        } else {
          curPara += (curPara ? " " : "") + ln.text;
        }

        if (isSecHead) {
          entries.push({ text: curPara.trim(), pageNum: p, lineStart: paraStartLine, lineEnd: lineCounter, isHeaderFooter: false, forceHeading: true });
          curPara = "";
          prevY = null;
        } else {
          prevY = ln.y;
          prevH = ln.h || 10;
        }
      }
      if (curPara.trim()) {
        entries.push({ text: curPara.trim(), pageNum: p, lineStart: paraStartLine, lineEnd: lineCounter, isHeaderFooter: false });
      }
      rawPages.push({ pageNum: p, entries });
    }

    // Tag repeating running headers/footers across pages (so Live Ignore toggle can hide/show them!)
    const freq = new Map();
    for (const pg of rawPages) {
      for (const e of pg.entries) {
        if (!e.isHeaderFooter && e.text.length < 110 && !_detectSectionHeading(e.text)) {
          const k = e.text.replace(/\d+/g, "#").toLowerCase().trim();
          freq.set(k, (freq.get(k) || 0) + 1);
        }
      }
    }
    const minRep = Math.max(2, Math.ceil(rawPages.length * 0.45));
    const rawBlocks = [];
    for (const pg of rawPages) {
      for (const e of pg.entries) {
        const k = e.text.replace(/\d+/g, "#").toLowerCase().trim();
        const isRepHeader = !e.isHeaderFooter && e.text.length < 110 && (freq.get(k) || 0) >= minRep && !_detectSectionHeading(e.text);
        rawBlocks.push({
          type: e.forceHeading ? "heading" : "paragraph",
          text: e.text,
          pageNum: e.pageNum,
          lineStart: e.lineStart,
          lineEnd: e.lineEnd,
          isHeaderFooter: Boolean(e.isHeaderFooter || isRepHeader)
        });
      }
    }

    return _finalizeStructuredBlocks(rawBlocks, { fileName, format: "pdf", pageCount: pdf.numPages });
  }

  // ---------- 3. LaTeX (.tex) Extractor (Preserves $...$ math, \cite, \ref, tables & optional comments) ----------

  function _parseLatexTabular(tabularInner) {
    const cleaned = tabularInner
      .replace(/\\(?:hline|toprule|midrule|bottomrule|cline\{[^}]*\})/g, "")
      .replace(/\\(?:textbf|textit|emph|mathrm|mathbf|text)\{([^}]*)\}/g, "$1");
    const rawRows = cleaned.split(/\\\\/).map(r => r.trim()).filter(Boolean);
    const rows = [];
    for (const r of rawRows) {
      if (!r.includes("&")) continue;
      const cells = r.split("&").map(c => c.replace(/[{}]/g, "").replace(/\s+/g, " ").trim());
      if (cells.some(Boolean)) rows.push(cells);
    }
    return rows;
  }

  function _extractLatexStructured(rawTex, fileName) {
    let s = String(rawTex || "");
    const titleM = s.match(/\\title(?:\[[^\]]*\])?\{([\s\S]*?)\}/);
    const titleStr = titleM ? titleM[1].replace(/\\[a-zA-Z]+\*?(?:\[[^\]]*\])?/g, " ").replace(/[{}]/g, "").replace(/\s+/g, " ").trim() : "";

    const beginDoc = s.indexOf("\\begin{document}");
    if (beginDoc >= 0) s = s.slice(beginDoc + 16);
    const endDoc = s.indexOf("\\end{document}");
    if (endDoc >= 0) s = s.slice(0, endDoc);

    // Extract tabular tables into placeholders before normalizing prose
    const tables = [];
    s = s.replace(/\\begin\{tabular\*?\}(?:\{[^}]*\})*([\s\S]*?)\\end\{tabular\*?\}/g, (_, inner) => {
      const rows = _parseLatexTabular(inner);
      if (rows.length >= 2) {
        const idx = tables.length;
        tables.push(rows);
        return `\n\n__LATEX_TABLE_${idx}__\n\n`;
      }
      return "\n";
    });

    // Preserve comment lines with a special marker so the "Ignore LaTeX Comments" toggle can include/strip them!
    s = s.replace(/(^|\r?\n)([ \t]*%[^\r\n]*)/g, "$1\n__LATEX_COMMENT__$2\n");
    s = s.replace(/([^\\\n])%[^\r\n]*/g, "$1");

    s = s.replace(/\\(?:section|subsection|subsubsection)\*?\{([^}]*)\}/g, "\n\n__LATEX_HEADING__$1\n\n");
    s = s.replace(/\\begin\{abstract\}/g, "\n\n__LATEX_HEADING__Abstract\n\n");
    s = s.replace(/\\end\{abstract\}/g, "\n\n");
    s = s.replace(/\\begin\{thebibliography\}[\s\S]*?\\end\{thebibliography\}/g, (m) =>
      "\n\n__LATEX_HEADING__References\n\n" + m.replace(/\\bibitem(?:\[[^\]]*\])?\{([^}]*)\}/g, "\n[$1] ")
    );
    s = s.replace(/\\begin\{(?:equation|align|eqnarray|gather)\*?\}[\s\S]*?\\end\{(?:equation|align|eqnarray|gather)\*?\}/g, (m) => {
      const inner = m.replace(/\\(?:begin|end)\{[^}]*\}/g, "").replace(/\\label\{[^}]*\}/g, "").replace(/\s+/g, " ").trim();
      return ` $${inner}$$ `;
    });
    s = s.replace(/\\\[([\s\S]*?)\\\]/g, (_, inner) => ` $${inner.replace(/\s+/g, " ").trim()}$ `);
    s = s.replace(/\\cite[a-z]*\*?(?:\[[^\]]*\])*\{([^}]*)\}/g, " \\cite{$1}");
    s = s.replace(/\\(?:ref|eqref|autoref)\{([^}]*)\}/g, " ($1)");
    s = s.replace(/\\(?:textbf|textit|emph|textrm|text|mathrm|mathbf|underline)\{([^}]*)\}/g, "$1");
    s = s.replace(/\\caption\{([^}]*)\}/g, "\n\nCaption: $1\n\n");
    s = s.replace(/\\(?:begin|end)\{(?:figure|table|itemize|enumerate|center|minipage)\*?\}[^\n]*/g, "\n");
    s = s.replace(/\\includegraphics(?:\[[^\]]*\])?\{[^}]*\}/g, "");
    s = s.replace(/\\label\{[^}]*\}/g, "");
    s = s.replace(/\\item\b/g, "\n• ");
    // Strip remaining formatting macros while preserving \cite{...} and math $...$
    s = s.replace(/\\(?!cite\{)[a-zA-Z]+\*?(?:\[[^\]]*\])?/g, " ");
    s = s.replace(/~/g, " ");

    const rawBlocks = [];
    if (titleStr) rawBlocks.push({ type: "heading", level: 1, text: titleStr });

    for (const chunk of s.split(/\n{2,}/)) {
      const t = chunk.trim();
      if (!t) continue;
      const tblM = t.match(/^__LATEX_TABLE_(\d+)__$/);
      if (tblM) {
        const rows = tables[parseInt(tblM[1], 10)] || [];
        rawBlocks.push({ type: "table", text: rows.map(r => r.join(" | ")).join("\n"), tableRows: rows });
        continue;
      }
      if (t.startsWith("__LATEX_HEADING__")) {
        rawBlocks.push({ type: "heading", level: 2, text: t.replace(/^__LATEX_HEADING__/, "").replace(/[{}]/g, "").trim() });
        continue;
      }
      if (t.startsWith("__LATEX_COMMENT__")) {
        rawBlocks.push({ type: "paragraph", text: t.replace(/^__LATEX_COMMENT__/, "").trim(), isLatexComment: true });
        continue;
      }
      // Split inline comments out cleanly if present
      const cleaned = t.replace(/__LATEX_COMMENT__[^\n]*/g, "").replace(/\s+/g, " ").trim();
      if (cleaned) rawBlocks.push({ type: "paragraph", text: cleaned });
    }

    return _finalizeStructuredBlocks(rawBlocks, { fileName, format: "tex" });
  }

  // ---------- 4. CSV / TSV Table Extractor ----------

  function _parseDelimited(rawText, delim) {
    const rows = [];
    const lines = String(rawText || "").split(/\r?\n/).filter(l => l.trim().length > 0);
    for (const line of lines) {
      const cells = [];
      let cur = "";
      let inQuotes = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') {
          if (inQuotes && line[i + 1] === '"') { cur += '"'; i++; }
          else inQuotes = !inQuotes;
        } else if (ch === delim && !inQuotes) {
          cells.push(cur.trim());
          cur = "";
        } else {
          cur += ch;
        }
      }
      cells.push(cur.trim());
      rows.push(cells);
    }
    return rows;
  }

  // ---------- 5. Markdown / Plain-Text / HTML Structured Builder ----------

  function _extractHtmlStructured(rawHtml, fileName) {
    const doc = new DOMParser().parseFromString(rawHtml, "text/html");
    doc.querySelectorAll("script, style, noscript").forEach(n => n.remove());
    const rawBlocks = [];
    const walk = (node) => {
      for (const el of Array.from(node.children || [])) {
        const tag = el.tagName.toUpperCase();
        if (tag === "TABLE") {
          const rows = Array.from(el.querySelectorAll("tr")).map(tr =>
            Array.from(tr.querySelectorAll("th,td")).map(c => (c.textContent || "").replace(/\s+/g, " ").trim())
          ).filter(r => r.some(Boolean));
          if (rows.length) rawBlocks.push({ type: "table", text: rows.map(r => r.join(" | ")).join("\n"), tableRows: rows });
        } else if (/^H[1-6]$/.test(tag)) {
          const t = (el.textContent || "").replace(/\s+/g, " ").trim();
          if (t) rawBlocks.push({ type: "heading", level: parseInt(tag[1], 10), text: t });
        } else if (tag === "P" || tag === "LI" || tag === "BLOCKQUOTE") {
          const t = (el.textContent || "").replace(/\s+/g, " ").trim();
          if (t) rawBlocks.push({ type: tag === "LI" ? "list" : "paragraph", text: t, isBlockquote: tag === "BLOCKQUOTE", styledSpans: _extractStyledSpans(el) });
        } else if (el.children && el.children.length) {
          walk(el);
        }
      }
    };
    walk(doc.body);
    return _finalizeStructuredBlocks(rawBlocks, { fileName, format: "html" });
  }

  function buildStructuredDocumentFromText(rawText, opts = {}) {
    const fileName = opts.fileName || "Pasted Text";
    const format = opts.format || "txt";
    const cleaned = _cleanLigatures(String(rawText || "")).replace(/\r\n/g, "\n").replace(/\r/g, "\n");
    if (!cleaned.trim()) {
      return _finalizeStructuredBlocks([], { fileName, format });
    }

    if (format === "tex") return _extractLatexStructured(cleaned, fileName);
    if (format === "html") return _extractHtmlStructured(cleaned, fileName);
    if (format === "csv" || format === "tsv") {
      const rows = _parseDelimited(cleaned, format === "tsv" ? "\t" : ",");
      const blocks = rows.length ? [{ type: "table", text: rows.map(r => r.join(" | ")).join("\n"), tableRows: rows }] : [];
      return _finalizeStructuredBlocks(blocks, { fileName, format });
    }

    // Parse Markdown / plain-text including pipe tables (| Col A | Col B |) and headings
    const lines = cleaned.split("\n");
    const rawBlocks = [];
    let i = 0;

    while (i < lines.length) {
      const line = lines[i];
      const trimmed = line.trim();
      if (!trimmed) { i++; continue; }

      // Markdown / ASCII pipe table detection
      if (trimmed.includes("|") && (trimmed.startsWith("|") || trimmed.split("|").length >= 3)) {
        const tblLines = [];
        while (i < lines.length && lines[i].trim().includes("|")) {
          tblLines.push(lines[i].trim());
          i++;
        }
        const rows = [];
        for (const tl of tblLines) {
          if (/^\|?[\s:-]+(?:\|[\s:-]+)+\|?$/.test(tl)) continue; // separator row |---|---|
          const cells = tl.replace(/^\|/, "").replace(/\|$/, "").split("|").map(c => c.trim());
          if (cells.some(Boolean)) rows.push(cells);
        }
        if (rows.length >= 2) {
          rawBlocks.push({ type: "table", text: rows.map(r => r.join(" | ")).join("\n"), tableRows: rows });
          continue;
        } else {
          tblLines.forEach(tl => rawBlocks.push({ type: "paragraph", text: tl }));
          continue;
        }
      }

      // Markdown # heading
      const mdH = trimmed.match(/^(#{1,6})\s+(.+)$/);
      if (mdH) {
        rawBlocks.push({ type: "heading", level: mdH[1].length, text: mdH[2].trim() });
        i++;
        continue;
      }

      // Explicit single-line scientific section heading
      if (_detectSectionHeading(trimmed)) {
        rawBlocks.push({ type: "heading", level: 2, text: trimmed });
        i++;
        continue;
      }

      // List item
      if (/^(?:[-*•]\s+|\[\d{1,3}\]\s+|\d{1,3}\.\s+)/.test(trimmed)) {
        rawBlocks.push({ type: "list", text: trimmed });
        i++;
        continue;
      }

      // Paragraph accumulation until blank line, heading, or table
      const pLines = [trimmed];
      i++;
      while (i < lines.length) {
        const nxt = lines[i].trim();
        if (!nxt) { i++; break; }
        if (/^#{1,6}\s+/.test(nxt) || _detectSectionHeading(nxt) || (nxt.includes("|") && nxt.startsWith("|"))) break;
        if (/^(?:[-*•]\s+|\[\d{1,3}\]\s+)/.test(nxt)) break;
        // Repair line-wrap hyphenation
        const prev = pLines[pLines.length - 1];
        if (prev.endsWith("-") && /^[a-z]/.test(nxt)) {
          pLines[pLines.length - 1] = prev.slice(0, -1) + nxt;
        } else {
          pLines.push(nxt);
        }
        i++;
      }
      const paraText = pLines.join(" ").replace(/\s+/g, " ").trim();
      if (paraText) rawBlocks.push({ type: "paragraph", text: paraText });
    }

    return _finalizeStructuredBlocks(rawBlocks, { fileName, format });
  }

  // ---------- 6. Finalize Section Assignment & Metadata ----------

  function _finalizeStructuredBlocks(rawBlocks, meta = {}) {
    let curSecKey = "front";
    let curSecLabel = "Front Matter / Opening";
    let seenBodySection = false;
    const sectionsSeen = new Set();
    let tableIdx = 0;
    let totalWords = 0;
    let paragraphCount = 0;

    const blocks = rawBlocks.map((b, idx) => {
      const headingHit = _detectSectionHeading(b.text);
      let isHeading = b.type === "heading";

      if (headingHit) {
        isHeading = true;
        if (headingHit.key) {
          curSecKey = headingHit.key;
          curSecLabel = headingHit.label;
          seenBodySection = true;
        } else if (headingHit.isSubheading) {
          curSecLabel = headingHit.label;
          if (!seenBodySection) curSecKey = "body";
        }
      } else if (isHeading && idx === 0) {
        curSecKey = "title";
        curSecLabel = "Title & Front Matter";
      } else if (!seenBodySection && idx === 0 && b.type === "paragraph" && _countWords(b.text) <= 28 && !/[.!?]$/.test(b.text)) {
        isHeading = true;
        curSecKey = "title";
        curSecLabel = "Title & Front Matter";
      }

      sectionsSeen.add(curSecLabel);
      const isTable = b.type === "table";
      if (isTable) tableIdx++;
      else if (!isHeading && !b.isHeaderFooter) paragraphCount++;

      const wc = isTable
        ? (b.tableRows || []).reduce((s, r) => s + r.reduce((rs, c) => rs + _countWords(c), 0), 0)
        : _countWords(b.text);
      if (!b.isHeaderFooter && !b.isLatexComment) totalWords += wc;

      return {
        id: `blk_${idx}`,
        index: idx,
        type: isTable ? "table" : (isHeading ? "heading" : (b.type === "list" ? "list" : "paragraph")),
        tableIndex: isTable ? tableIdx : null,
        sectionKey: curSecKey,
        sectionLabel: curSecLabel,
        text: b.text || "",
        tableRows: b.tableRows || null,
        wordCount: wc,
        pageNum: b.pageNum || null,
        lineStart: b.lineStart || null,
        lineEnd: b.lineEnd || null,
        isHeaderFooter: Boolean(b.isHeaderFooter),
        isLatexComment: Boolean(b.isLatexComment),
        isReference: curSecKey === "references" && !isHeading,
        isBlockquote: Boolean(b.isBlockquote),
        styledSpans: b.styledSpans || []
      };
    });

    const plainText = blocks
      .filter(b => !b.isHeaderFooter)
      .map(b => b.text)
      .join("\n\n");

    return {
      fileName: meta.fileName || "Document",
      format: meta.format || "txt",
      sizeBytes: meta.sizeBytes || plainText.length,
      pageCount: meta.pageCount || null,
      wordCount: totalWords,
      blockCount: blocks.length,
      paragraphCount,
      sectionCount: sectionsSeen.size,
      tableCount: tableIdx,
      blocks,
      plainText
    };
  }

  // ---------- 7. Public File Ingestion Entry Point ----------

  async function extractFileStructured(file) {
    if (!file) throw new Error("No file selected.");
    const fileName = file.name || "Untitled";
    const lower = fileName.toLowerCase();

    let doc;
    if (lower.endsWith(".docx")) {
      const ab = await file.arrayBuffer();
      doc = await _extractDocxStructured(ab, fileName);
    } else if (lower.endsWith(".pdf")) {
      const ab = await file.arrayBuffer();
      doc = await _extractPdfStructured(ab, fileName);
    } else if (lower.endsWith(".tex") || lower.endsWith(".latex")) {
      doc = _extractLatexStructured(await file.text(), fileName);
    } else if (lower.endsWith(".html") || lower.endsWith(".htm")) {
      doc = _extractHtmlStructured(await file.text(), fileName);
    } else if (lower.endsWith(".csv")) {
      doc = buildStructuredDocumentFromText(await file.text(), { fileName, format: "csv" });
    } else if (lower.endsWith(".tsv")) {
      doc = buildStructuredDocumentFromText(await file.text(), { fileName, format: "tsv" });
    } else if (lower.endsWith(".md") || lower.endsWith(".markdown")) {
      doc = buildStructuredDocumentFromText(await file.text(), { fileName, format: "md" });
    } else {
      doc = buildStructuredDocumentFromText(await file.text(), { fileName, format: "txt" });
    }

    doc.sizeBytes = file.size || doc.sizeBytes;
    return doc;
  }

  global.DiffDocExtractor = {
    extractFileStructured,
    buildStructuredDocumentFromText,
    detectSectionHeading: _detectSectionHeading
  };
})(typeof window !== "undefined" ? window : globalThis);
