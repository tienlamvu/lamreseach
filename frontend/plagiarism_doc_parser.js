// ============================================================================
// Plagiarism Engine — Multi-Format Scientific Document Parser (v371)
// iThenticate / Turnitin-Standard Front-Matter & Back-Matter Auto-Exclusion
//
// Supports: .docx (Mammoth), .pdf (pdf.js multi-column), .tex, .md, .txt, pasted text
// Auto-tags every paragraph & token with:
//   isFrontMatter (Title, Authors, Affiliations, Departments, Universities, Emails, Keywords)
//   isBackMatter  (Acknowledgements, Funding, Author Contributions, Competing Interests, Data Avail.)
//   isReference   (Bibliography / References section & citation entries)
//   isQuoted, isFormula, isMethodsBoilerplate, isCaptionLabel
// ============================================================================

(function (global) {
  "use strict";

  function _cleanPdfLigatures(s) {
    return String(s || "")
      .replace(/\uFB00/g, "ff")
      .replace(/\uFB01/g, "fi")
      .replace(/\uFB02/g, "fl")
      .replace(/\uFB03/g, "ffi")
      .replace(/\uFB04/g, "ffl")
      .replace(/\uFB05|\uFB06/g, "st")
      .replace(/[\u00AD\u200B-\u200D\uFEFF]/g, "");
  }

  function extractEmbeddedIdentifiers(text) {
    // Only scan front-matter / first ~2,400 chars (never References at the end!)
    const head = _cleanPdfLigatures(String(text || "")).slice(0, 2400);
    let doi = "";
    let arxivId = "";
    const doiM = head.match(/\b(?:doi\s*[:\s]*|https?:\/\/(?:dx\.)?doi\.org\/)?(10\.\d{4,9}\/[^\s"'<>\]\),;]+)/i);
    if (doiM && doiM[1]) {
      doi = doiM[1].replace(/[.,;:\]\)]+$/, "").trim();
    }
    const arxM = head.match(/\barXiv\s*:\s*(\d{4}\.\d{4,5}(?:v\d+)?|[a-z-]+(?:\.[A-Z]{2})?\/\d{7}(?:v\d+)?)/i);
    if (arxM && arxM[1]) {
      arxivId = arxM[1].replace(/v\d+$/i, "").trim();
    }
    return { doi, arxivId };
  }

  // ---------- 1. PDF Multi-Column Reading-Order Extractor ----------

  async function _extractPdfStructuredText(arrayBuffer, opts = {}) {
    if (!global.pdfjsLib) {
      throw new Error("PDF.js library not loaded.");
    }
    if (global.pdfjsLib.GlobalWorkerOptions && !global.pdfjsLib.GlobalWorkerOptions.workerSrc) {
      global.pdfjsLib.GlobalWorkerOptions.workerSrc =
        "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
    }
    const pdf = await global.pdfjsLib.getDocument({ data: arrayBuffer }).promise;
    const maxPages = opts.maxPages ? Math.min(pdf.numPages, opts.maxPages) : pdf.numPages;
    const rawPages = [];
    let page1RawHeader = "";

    for (let p = 1; p <= maxPages; p++) {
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
        rawPages.push({ pageNum: p, paras: [] });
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
          return { y: ln.y, h: ln.h, text: text.replace(/\s+/g, " ").trim() };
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

      if (p === 1) {
        page1RawHeader = orderedLines.slice(0, 12).map(l => l.text).join(" ") + " " + orderedLines.slice(-6).map(l => l.text).join(" ");
      }

      const filtered = orderedLines.filter((ln, idx) => {
        const nearEdge = ln.y > pageH * 0.93 || ln.y < pageH * 0.065;
        if (nearEdge && /^\s*(?:page\s*)?\d{1,4}(?:\s*(?:of|\/)\s*\d{1,4})?\s*$/i.test(ln.text)) return false;
        if (idx === 0 && nearEdge && ln.text.length < 95 && /preprint|manuscript|submitted|journal|doi:|copyright|©/i.test(ln.text)) return false;
        return true;
      });

      const paras = [];
      let curPara = "";
      let prevY = null;
      let prevH = 10;
      for (const ln of filtered) {
        const yGap = prevY !== null ? (prevY - ln.y) : 0;
        const startsNew =
          prevY === null ||
          yGap < -30 ||
          yGap > Math.max(15, prevH * 1.72) ||
          _detectSectionHeading(ln.text) !== null ||
          _looksLikeFrontMatterLine(ln.text);
        if (startsNew && curPara.trim()) {
          paras.push(curPara.trim());
          curPara = "";
        }
        if (curPara.endsWith("-") && /^[a-z]/.test(ln.text)) {
          curPara = curPara.slice(0, -1) + ln.text;
        } else {
          curPara += (curPara ? " " : "") + ln.text;
        }
        prevY = ln.y;
        prevH = ln.h || 10;
      }
      if (curPara.trim()) paras.push(curPara.trim());
      rawPages.push({ pageNum: p, paras });
    }

    const lineFreq = new Map();
    for (const pg of rawPages) {
      for (const pr of (pg.paras || [])) {
        if (pr.length < 110) {
          const k = pr.replace(/\d+/g, "#").toLowerCase().trim();
          lineFreq.set(k, (lineFreq.get(k) || 0) + 1);
        }
      }
    }
    const minRep = Math.max(2, Math.ceil(rawPages.length * 0.45));
    const allParas = [];
    for (const pg of rawPages) {
      for (const pr of (pg.paras || [])) {
        const k = pr.replace(/\d+/g, "#").toLowerCase().trim();
        if (pr.length < 110 && (lineFreq.get(k) || 0) >= minRep && _detectSectionHeading(pr) === null) continue;
        allParas.push(pr);
      }
    }
    const fullText = _cleanPdfLigatures(allParas.join("\n\n"));
    if (opts.returnMeta) {
      return { text: fullText, identifiers: extractEmbeddedIdentifiers(page1RawHeader + "\n" + fullText.slice(0, 1800)) };
    }
    return fullText;
  }

  async function extractPdfTextFromArrayBuffer(arrayBuffer, maxPages = 35) {
    return await _extractPdfStructuredText(arrayBuffer, { maxPages });
  }

  // ---------- 2. LaTeX (.tex) & Markdown (.md) Extractors ----------

  function _extractLatexText(rawTex) {
    let s = String(rawTex || "");
    const titleM = s.match(/\\title(?:\[[^\]]*\])?\{([\s\S]*?)\}/);
    const titleStr = titleM ? titleM[1].replace(/\\[a-zA-Z]+\*?(?:\[[^\]]*\])?/g, " ").replace(/[{}]/g, "").replace(/\s+/g, " ").trim() : "";

    const beginDoc = s.indexOf("\\begin{document}");
    if (beginDoc >= 0) s = s.slice(beginDoc + 16);
    const endDoc = s.indexOf("\\end{document}");
    if (endDoc >= 0) s = s.slice(0, endDoc);

    s = s.replace(/(^|[^\\])%[^\r\n]*/g, "$1");
    s = s.replace(/\\(?:section|subsection|subsubsection)\*?\{([^}]*)\}/g, "\n\n$1\n\n");
    s = s.replace(/\\begin\{abstract\}/g, "\n\nAbstract\n\n");
    s = s.replace(/\\end\{abstract\}/g, "\n\n");
    s = s.replace(/\\begin\{thebibliography\}[\s\S]*?\\end\{thebibliography\}/g, (m) => "\n\nReferences\n\n" + m.replace(/\\bibitem(?:\[[^\]]*\])?\{[^}]*\}/g, "\n"));
    s = s.replace(/\\begin\{(?:equation|align|eqnarray|gather)\*?\}[\s\S]*?\\end\{(?:equation|align|eqnarray|gather)\*?\}/g, (m) => {
      const inner = m.replace(/\\(?:begin|end)\{[^}]*\}/g, "").replace(/\s+/g, " ").trim();
      return ` $$${inner}$$ `;
    });
    s = s.replace(/\\\[([\s\S]*?)\\\]/g, (_, inner) => ` $$${inner.replace(/\s+/g, " ").trim()}$$ `);
    s = s.replace(/\\cite[a-z]*\*?(?:\[[^\]]*\])*\{([^}]*)\}/g, " [$1]");
    s = s.replace(/\\(?:ref|eqref|autoref)\{([^}]*)\}/g, " ($1)");
    s = s.replace(/\\label\{[^}]*\}/g, "");
    s = s.replace(/\\(?:textbf|textit|emph|textrm|text|mathrm|mathbf|underline)\{([^}]*)\}/g, "$1");
    s = s.replace(/\\(?:begin|end)\{(?:figure|table|tabular|itemize|enumerate|center|minipage)\*?\}[^\n]*/g, "\n");
    s = s.replace(/\\includegraphics(?:\[[^\]]*\])?\{[^}]*\}/g, "");
    s = s.replace(/\\caption\{([^}]*)\}/g, "\n$1\n");
    s = s.replace(/\\item\b/g, "\n• ");
    s = s.replace(/\\[a-zA-Z]+\*?(?:\[[^\]]*\])?/g, " ");
    s = s.replace(/[{}]/g, "");
    s = s.replace(/~/g, " ");

    if (titleStr) s = `${titleStr}\n\n${s}`;
    return s.replace(/\n{3,}/g, "\n\n").trim();
  }

  function _extractMarkdownText(rawMd) {
    let s = String(rawMd || "");
    s = s.replace(/^---[\s\S]*?---\s*/m, "");
    s = s.replace(/```[\s\S]*?```/g, "\n");
    s = s.replace(/!\[[^\]]*\]\([^)]*\)/g, "");
    s = s.replace(/\[([^\]]+)\]\([^)]*\)/g, "$1");
    s = s.replace(/^#{1,6}\s+(.+)$/gm, "\n\n$1\n\n");
    s = s.replace(/[*_]{1,3}([^*_]+)[*_]{1,3}/g, "$1");
    return s.replace(/\n{3,}/g, "\n\n").trim();
  }

  async function extractDocumentFromFile(file) {
    if (!file) return { name: "Manuscript", text: "", format: "txt", sizeBytes: 0 };
    const name = file.name || "Untitled";
    const lower = name.toLowerCase();
    let raw = "";
    let format = "txt";

    let embeddedIds = { doi: "", arxivId: "" };

    if (lower.endsWith(".docx") && global.mammoth) {
      format = "docx";
      const ab = await file.arrayBuffer();
      const res = await global.mammoth.extractRawText({ arrayBuffer: ab });
      raw = res.value || "";
      embeddedIds = extractEmbeddedIdentifiers(raw);
    } else if (lower.endsWith(".pdf") && global.pdfjsLib) {
      format = "pdf";
      const ab = await file.arrayBuffer();
      const pdfRes = await _extractPdfStructuredText(ab, { returnMeta: true });
      raw = pdfRes.text || "";
      embeddedIds = pdfRes.identifiers || { doi: "", arxivId: "" };
    } else if (lower.endsWith(".tex") || lower.endsWith(".latex")) {
      format = "tex";
      raw = _extractLatexText(await file.text());
      embeddedIds = extractEmbeddedIdentifiers(raw);
    } else if (lower.endsWith(".md") || lower.endsWith(".markdown")) {
      format = "md";
      raw = _extractMarkdownText(await file.text());
      embeddedIds = extractEmbeddedIdentifiers(raw);
    } else {
      format = "txt";
      raw = await file.text();
      embeddedIds = extractEmbeddedIdentifiers(raw);
    }

    return {
      name,
      format,
      sizeBytes: file.size || raw.length,
      embeddedDoi: embeddedIds.doi || "",
      embeddedArxivId: embeddedIds.arxivId || "",
      text: normalizeRawManuscriptText(raw)
    };
  }

  // ---------- 3. iThenticate Front-Matter & Back-Matter Detectors ----------

  const SECTION_DEFS = [
    { key: "abstract", label: "Abstract", re: /^(?:[0-9IVX.]+\s*)?(?:abstract|summary|graphical\s+abstract)\b/i },
    { key: "introduction", label: "Introduction", re: /^(?:[0-9IVX.]+\s*)?(?:introduction|background|overview)\b/i },
    { key: "methods", label: "Methods & Computational Details", re: /^(?:[0-9IVX.]+\s*)?(?:methods?|methodology|computational\s+(?:details?|methods?|methodology|models?|setup|approach)|experimental(?:\s+(?:section|details?|methods?|procedures?))?|materials?\s+and\s+methods?|theoretical\s+(?:methods?|framework|details?)|simulation\s+details?)\b/i },
    { key: "results", label: "Results & Discussion", re: /^(?:[0-9IVX.]+\s*)?(?:results?(?:\s+and\s+discussion)?|discussion|findings|analysis(?:\s+and\s+discussion)?)\b/i },
    { key: "conclusion", label: "Conclusion", re: /^(?:[0-9IVX.]+\s*)?(?:conclusions?|concluding\s+remarks?|summary\s+and\s+(?:outlook|conclusions?))\b/i },
    { key: "backmatter", label: "Acknowledgements & Back-Matter", re: /^(?:[0-9IVX.]+\s*)?(?:acknowledg(?:e)?ments?|funding|financial\s+support|author\s+contributions?|credit\s+authorship|competing\s+interests?|declaration\s+of\s+competing\s+interest|conflicts?\s+of\s+interest|data\s+availability|code\s+availability|supporting\s+information|supplementary\s+(?:information|materials?)|ethics\s+statement|notes)\b/i },
    { key: "references", label: "References", re: /^(?:[0-9IVX.]+\s*)?(?:references|bibliography|works\s+cited|literature\s+cited)\b/i }
  ];

  function _detectSectionHeading(line) {
    const t = String(line || "").trim().replace(/^#+\s*/, "").replace(/[:.\s]+$/, "");
    if (!t || t.length > 90) return null;
    for (const def of SECTION_DEFS) {
      if (def.re.test(t) && t.split(/\s+/).length <= 9) return def;
    }
    return null;
  }

  const EMAIL_RE = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/;
  const AFFIL_INST_RE = /\b(?:Department\s+of|School\s+of|College\s+of|Faculty\s+of|Institute\s+of|Center\s+for|Centre\s+for|Facility\s+Center|Laboratory\s+of|Key\s+Laboratory|National\s+Laboratory|Division\s+of|Academy\s+of|University|Universit[éä]|Polytechnic|Research\s+Center|Research\s+Institute|Tech(?:nology)?\s+Institute|KAIST|SKKU|MIT|CNRS|ETH\s+Zurich)\b/i;
  const COUNTRY_CITY_RE = /\b(?:Republic\s+of\s+Korea|South\s+Korea|Korea|United\s+States|USA|U\.S\.A\.|United\s+Kingdom|UK|China|P\.?\s*R\.?\s*China|Japan|Germany|France|Switzerland|Singapore|Australia|Canada|India|Italy|Spain|Netherlands|Sweden|Taiwan|Vietnam|Suwon|Seoul|Beijing|Shanghai|Tokyo|Cambridge|Stanford|Berkeley|Boston|London|Zurich)\b/i;
  const CORRESPONDENCE_RE = /^(?:[*†‡§#]\s*)?(?:correspond(?:ence|ing\s+author)|e-?mail|contact|present\s+address|current\s+address|orcid)\b/i;
  const KEYWORDS_LINE_RE = /^(?:key\s*words?|index\s+terms?|highlights?|running\s+title|short\s+title|pacs|subject\s+areas?)\s*[:—-]/i;
  const AUTHOR_SUPERSCRIPT_RE = /(?:[A-Z][a-z]+(?:\s+[A-Z]\.?)?\s+[A-Z][a-z]+(?:[-'][A-Z][a-z]+)?)\s*(?:\d+(?:[,;\s]*\d+)*[*†‡§]?|[*†‡§])/;
  const CAPTION_LABEL_RE = /^(?:Fig(?:ure)?\.?|Table|Scheme|Chart|Supplementary\s+(?:Fig(?:ure)?|Table))\s*[S]?\d+[a-z]?(?:\s*[:.\-–—]|$)/i;

  function _looksLikeAffiliationOrEmail(line) {
    const t = String(line || "").trim();
    if (!t || t.length > 360) return false;
    if (EMAIL_RE.test(t) && t.length < 220) return true;
    if (CORRESPONDENCE_RE.test(t)) return true;
    if (KEYWORDS_LINE_RE.test(t)) return true;
    // Affiliations like "1Department of Energy Science, Sungkyunkwan University, Suwon 16419, Republic of Korea"
    const hasInst = AFFIL_INST_RE.test(t);
    const hasGeo = COUNTRY_CITY_RE.test(t) || /\b\d{5}(?:-\d{4})?\b/.test(t);
    if (hasInst && (hasGeo || /^\s*[\d*†‡a-f]\s*[A-Z]/.test(t) || t.length < 180)) return true;
    return false;
  }

  function _looksLikeAuthorList(line, seenBodySection) {
    if (seenBodySection) return false;
    const t = String(line || "").trim();
    if (!t || t.length > 260) return false;
    if (/[.!?]\s+[A-Z][a-z]{3,}/.test(t)) return false; // Prose sentence
    // Authors with superscript digits / asterisks like "Vu Tien Lam1, Seong Chu Lim1,3,4*"
    if (AUTHOR_SUPERSCRIPT_RE.test(t) && !/\b(?:is|are|was|were|have|has|show|demonstrate|reveal|study|propose)\b/i.test(t)) {
      return true;
    }
    // Plain comma-separated short name list before Abstract (e.g., "Vu Tien Lam, Seong Chu Lim")
    if (!/[.!?]$/.test(t) && /,/.test(t) && t.split(/\s+/).length <= 24) {
      const parts = t.split(/,|and\b/i).map(x => x.trim()).filter(Boolean);
      if (parts.length >= 2 && parts.every(p => /^[A-Z][A-Za-z.\-'\s\d*†‡§]{1,38}$/.test(p) && p.split(/\s+/).length <= 5)) {
        return true;
      }
    }
    return false;
  }

  function _looksLikeFrontMatterLine(line) {
    return _looksLikeAffiliationOrEmail(line) || _looksLikeAuthorList(line, false);
  }

  function _looksLikeReferenceEntry(text) {
    const t = String(text || "").trim();
    if (/^\[\d{1,3}\]\s+/.test(t) || /^\d{1,3}\.\s+[A-Z][a-z]+,?\s+[A-Z]\./.test(t)) return true;
    if (/\b(?:doi:|https?:\/\/doi\.org\/10\.|arXiv:\d{4}\.)/i.test(t) && t.length < 480) return true;
    if (/\(\d{4}\)\.?\s+/.test(t) && /\b(?:Phys\.|Rev\.|Lett\.|Nat\.|Commun\.|Appl\.|Chem\.|Mater\.|ACS|IEEE|Sci\.|J\.)\b/.test(t) && t.length < 420) return true;
    return false;
  }

  function normalizeRawManuscriptText(raw) {
    let s = _cleanPdfLigatures(String(raw || "")).replace(/\r\n?/g, "\n");
    s = s.replace(/([a-z])-\s*\n\s*([a-z])/g, "$1$2");
    const blocks = s.split(/\n\s*\n+/).map(b => b.trim()).filter(Boolean);
    const out = [];
    for (const blk of blocks) {
      const lines = blk.split("\n").map(l => l.trim()).filter(Boolean);
      if (lines.length === 1) {
        out.push(lines[0]);
      } else {
        let acc = "";
        for (const ln of lines) {
          const isStandalone =
            (_detectSectionHeading(ln) !== null && ln.length < 95) ||
            _looksLikeFrontMatterLine(ln) ||
            (CAPTION_LABEL_RE.test(ln) && ln.length < 70);
          if (isStandalone) {
            if (acc) { out.push(acc.trim()); acc = ""; }
            out.push(ln);
          } else {
            acc += (acc ? " " : "") + ln;
          }
        }
        if (acc.trim()) out.push(acc.trim());
      }
    }
    return out.join("\n\n");
  }

  // ---------- 4. Scientific-Abbreviation-Aware Sentence Splitter ----------

  const SCI_ABBR_RE = /\b(Fig|Figs|Eq|Eqs|Ref|Refs|Tab|Sec|Ch|Vol|No|pp|al|et\s+al|e\.g|i\.e|vs|cf|ca|approx|Dr|Prof|Mr|Mrs|Ms|St|Jr|Sr|Inc|Ltd|Corp|Dept|Univ|Inst|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec|Phys|Rev|Lett|Chem|Mater|Appl|Sci|Nat|Commun|Comput|Struct|Surf|Solid|State|J)\./gi;

  function splitScientificSentences(text) {
    const raw = String(text || "").trim();
    if (!raw) return [];

    const DOT_PLACEHOLDER = "\uE005";
    let masked = raw
      .replace(/(https?:\/\/\S+|10\.\d{4,9}\/\S+|\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b)/gi, m => m.replace(/\./g, DOT_PLACEHOLDER))
      .replace(/(\d)\.(\d)/g, `$1${DOT_PLACEHOLDER}$2`)
      .replace(/\b([A-Z])\.(?=\s*[A-Z]\.|\s+[A-Z][a-z])/g, `$1${DOT_PLACEHOLDER}`)
      .replace(SCI_ABBR_RE, m => m.replace(/\./g, DOT_PLACEHOLDER))
      .replace(/\b([a-z])\.([a-z])\./gi, `$1${DOT_PLACEHOLDER}$2${DOT_PLACEHOLDER}`);

    const parts = [];
    let start = 0;
    const endRe = /([.!?]+)(?=\s+(?:["'“‘(\[]?[A-Z0-9\u0370-\u03FF])|\s*$)/g;
    let m;
    while ((m = endRe.exec(masked)) !== null) {
      const endIdx = m.index + m[1].length;
      const chunk = masked.slice(start, endIdx).replace(new RegExp(DOT_PLACEHOLDER, "g"), ".").trim();
      if (chunk) parts.push({ text: chunk, startOffset: start, endOffset: endIdx });
      start = endIdx;
      while (start < masked.length && /\s/.test(masked[start])) start++;
    }
    if (start < masked.length) {
      const tail = masked.slice(start).replace(new RegExp(DOT_PLACEHOLDER, "g"), ".").trim();
      if (tail) parts.push({ text: tail, startOffset: start, endOffset: masked.length });
    }
    return parts.length ? parts : [{ text: raw, startOffset: 0, endOffset: raw.length }];
  }

  // ---------- 5. Academic Smart Exclusion Detectors (v382 Surgical Scope) ----------
  // Only masks true standalone display equations ($$...$$) or explicit inline LaTeX math ($...$);
  // NEVER deletes regular body prose, chemical material names (MoSSe), units (1.0 V/A), or
  // physics acronyms (DFT, SOC, VBM, CBM, NFE, TMD) so Turnitin recall stays intact!
  const FORMULA_RE = /(?:\$\$[\s\S]*?\$\$|\$[^$\n]{1,140}\$)/g;

  // Inline numeric/author-year citation markers skipped during token-stream matching
  // so a citation like "[15]" or "[12–14]" mid-sentence NEVER breaks a contiguous 7-word chain!
  const INLINE_CITATION_RE = /(?:\[\s*\d+(?:\s*[-–—,;\s]\s*\d+)*\s*\]|\(\s*(?:Refs?\.?\s*)?\d+(?:\s*[-–—,;\s]\s*\d+)*\s*\)|\[\s*[A-Z][A-Za-z-]+(?:\s+et\s+al\.?)?,?\s*\d{4}[a-z]?(?:\s*;\s*[A-Z][A-Za-z-]+(?:\s+et\s+al\.?)?,?\s*\d{4}[a-z]?)*\s*\])/g;

  const GREEK_ASCII_MAP = {
    "α": "alpha", "β": "beta", "γ": "gamma", "δ": "delta", "ε": "epsilon", "ζ": "zeta",
    "η": "eta", "θ": "theta", "κ": "kappa", "λ": "lambda", "μ": "mu", "ν": "nu",
    "ξ": "xi", "π": "pi", "ρ": "rho", "σ": "sigma", "τ": "tau", "φ": "phi",
    "χ": "chi", "ψ": "psi", "ω": "omega", "Γ": "gamma", "Δ": "delta", "Θ": "theta",
    "Λ": "lambda", "Ξ": "xi", "Π": "pi", "Σ": "sigma", "Φ": "phi", "Ψ": "psi", "Ω": "omega"
  };

  function _normalizeScientificWord(raw) {
    let s = String(raw || "").normalize("NFKC");
    s = s.replace(/[α-ωΑ-Ω]/g, ch => GREEK_ASCII_MAP[ch] || ch);
    return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
  }

  function _isStandaloneDisplayEquationLine(text) {
    const t = String(text || "").trim();
    if (!t) return false;
    if (/^\$\$[\s\S]*\$\$$/.test(t)) return true;
    // Pure equation line: contains math operator (=, ≈, ∑, ∫, ∂, ±) and fewer than 4 normal alphabetic prose words
    if (/[=≈∑∫∂∇≤≥]/.test(t)) {
      const proseWords = (t.match(/\b[A-Za-z]{3,}\b/g) || []).filter(w => !/^(?:sin|cos|tan|exp|log|max|min|lim|mod|det|Tr|Re|Im|eV|meV|GPa|THz)$/i.test(w));
      if (proseWords.length < 4 && t.length < 180) return true;
    }
    return false;
  }

  const METHODS_BOILERPLATE_PATTERNS = [
    /\b(?:first-principles|ab\s+initio)\s+calculations?\s+(?:were|are)\s+(?:performed|carried\s+out|conducted)\s+(?:within|using|based\s+on)\s+(?:the\s+)?density\s+functional\s+theory\b/i,
    /\b(?:generalized\s+gradient\s+approximation|GGA)\s+(?:with|in|of)\s+(?:the\s+)?(?:Perdew[-–]Burke[-–]Ernzerhof|PBE)\b/i,
    /\b(?:projector\s+augmented[- ]wave|PAW|ultrasoft\s+pseudopotentials?|norm-conserving\s+pseudopotentials?)\b/i,
    /\b(?:Vienna\s+Ab\s+Initio\s+Simulation\s+Package|VASP|CASTEP|Quantum\s+ESPRESSO|Materials\s+Studio)\b/i,
    /\bMonkhorst[-–]Pack\s+k-?(?:point|mesh)\s+(?:grid|sampling|mesh)\b/i,
    /\b(?:plane-?wave\s+(?:kinetic\s+)?energy\s+cutoff|cutoff\s+energy)\s+(?:was|is)\s+set\s+to\b/i,
    /\b(?:vacuum\s+(?:layer|space|region|slab)\s+(?:of|thickness\s+of|larger\s+than)\s+(?:at\s+least\s+)?\d+|periodic\s+boundary\s+conditions?)\b/i,
    /\b(?:energy\s+and\s+force\s+convergence\s+(?:criteria|thresholds?)|Hellmann[-–]Feynman\s+forces?)\b/i,
    /\b(?:DFT-D[23]|Grimme|Tkatchenko[-–]Scheffler|van\s+der\s+Waals\s+correction)\b/i
  ];

  function isMethodsBoilerplateSentence(sentenceText, sectionKey) {
    const t = String(sentenceText || "");
    let hits = 0;
    for (const re of METHODS_BOILERPLATE_PATTERNS) {
      if (re.test(t)) hits++;
    }
    if (sectionKey === "methods" && hits >= 1) return true;
    return hits >= 2;
  }

  function _findRanges(text, regex) {
    const ranges = [];
    const re = new RegExp(regex.source, regex.flags.includes("g") ? regex.flags : regex.flags + "g");
    let m;
    while ((m = re.exec(text)) !== null) {
      if (m[0].length > 0) ranges.push([m.index, m.index + m[0].length]);
      if (m.index === re.lastIndex) re.lastIndex++;
    }
    return ranges;
  }

  function tokenizeWithMetadata(text, flags = {}) {
    const {
      isFrontMatter = false,
      isBackMatter = false,
      isReference = false,
      isMethodsBoilerplate = false
    } = flags;
    const isStandaloneEq = !isFrontMatter && !isBackMatter && !isReference && _isStandaloneDisplayEquationLine(text);
    const quoteRanges = _findRanges(text, /"[^"]{4,600}"|“[^”]{4,600}”/g);
    const formulaRanges = _findRanges(text, FORMULA_RE);
    const citationRanges = (!isReference && !isFrontMatter) ? _findRanges(text, INLINE_CITATION_RE) : [];
    const inAny = (idx, ranges) => ranges.some(([a, b]) => idx >= a && idx < b);

    const tokens = [];
    // Citation-blind & hyphen-normalized scientific tokenizer:
    // Splits hyphenated compounds ("two-dimensional" -> ["two", "dimensional"], "first-principles" -> ["first", "principles"])
    // while preserving exact original character offsets [start, end] for span-level highlighting!
    const wordRe = /[A-Za-z0-9\u00C0-\u024F\u0370-\u03FF]+(?:['’][A-Za-z0-9\u00C0-\u024F]+)*/g;
    let m;
    while ((m = wordRe.exec(text)) !== null) {
      const start = m.index;
      if (citationRanges.length && inAny(start, citationRanges)) continue; // Skip inline citation markers!
      const raw = m[0];
      const norm = _normalizeScientificWord(raw);
      if (!norm) continue;
      const end = start + raw.length;
      const isQuoted = inAny(start, quoteRanges);
      const isFormula = isStandaloneEq || inAny(start, formulaRanges);
      tokens.push({
        raw,
        norm,
        start,
        end,
        isFrontMatter: Boolean(isFrontMatter),
        isBackMatter: Boolean(isBackMatter),
        isReference: Boolean(isReference),
        isQuoted,
        isFormula,
        isMethodsBoilerplate: Boolean(isMethodsBoilerplate)
      });
    }
    return tokens;
  }

  // ---------- 6. Full Structured Manuscript Segmentation (iThenticate Standard) ----------

  function parseManuscriptStructure(rawText, docName = "Manuscript") {
    const cleanText = normalizeRawManuscriptText(rawText);
    const rawParas = cleanText.split(/\n\s*\n+/).map(p => p.trim()).filter(Boolean);

    let currentSec = { key: "frontmatter", label: "Front-Matter" };
    let seenBodySection = false;
    let titleText = "";
    const paragraphs = [];
    const sentences = [];
    let globalWordIdx = 0;

    rawParas.forEach((pText, pIdx) => {
      const heading = _detectSectionHeading(pText);
      if (heading) {
        currentSec = heading;
        if (heading.key !== "backmatter" && heading.key !== "references") seenBodySection = true;
        const stripped = pText.replace(heading.re, "").replace(/^[:.\-–—\s]+/, "").trim();
        if (stripped.length < 25) {
          paragraphs.push({
            index: pIdx,
            text: pText,
            sectionKey: currentSec.key,
            sectionLabel: currentSec.label,
            isHeading: true,
            isFrontMatter: false,
            isBackMatter: currentSec.key === "backmatter",
            isReference: currentSec.key === "references",
            sentenceIndices: []
          });
          return;
        }
        pText = stripped;
      } else if (pIdx === 0 && pText.length < 260 && !/[.!?]\s+[A-Z]/.test(pText)) {
        titleText = pText;
        paragraphs.push({
          index: pIdx,
          text: pText,
          sectionKey: "title",
          sectionLabel: "Title",
          isHeading: true,
          isFrontMatter: true,
          isBackMatter: false,
          isReference: false,
          sentenceIndices: []
        });
        return;
      }

      // Auto-detect iThenticate Front-Matter (authors, SKKU/university affiliations, correspondence emails, keywords)
      const isAffilOrEmail = _looksLikeAffiliationOrEmail(pText);
      const isAuthors = _looksLikeAuthorList(pText, seenBodySection);
      const isShortFigTableLabel = CAPTION_LABEL_RE.test(pText) && pText.split(/\s+/).length <= 12;
      const isFront = (!seenBodySection && pIdx <= 10 && (isAffilOrEmail || isAuthors || KEYWORDS_LINE_RE.test(pText))) ||
        isAffilOrEmail || isShortFigTableLabel;

      const looksRef = currentSec.key === "references" || (pIdx > rawParas.length * 0.55 && _looksLikeReferenceEntry(pText));
      const isInlineBack = !looksRef && /^(?:[0-9IVX.]+\s*)?(?:acknowledg(?:e)?ments?|funding|financial\s+support|author\s+contributions?|competing\s+interests?|declaration\s+of\s+competing\s+interest|conflicts?\s+of\s+interest|data\s+availability|code\s+availability)\b/i.test(pText);
      const isBack = !looksRef && (currentSec.key === "backmatter" || isInlineBack);

      let secKey = currentSec.key;
      let secLabel = currentSec.label;
      if (isFront && !looksRef && !isBack) {
        secKey = "frontmatter";
        secLabel = isAuthors ? "Authors" : (EMAIL_RE.test(pText) || CORRESPONDENCE_RE.test(pText) ? "Correspondence" : (KEYWORDS_LINE_RE.test(pText) ? "Keywords" : "Affiliation / Metadata"));
      } else if (looksRef) {
        secKey = "references";
        secLabel = "References";
      } else if (isBack) {
        secKey = "backmatter";
        secLabel = "Acknowledgements & Back-Matter";
      } else if (currentSec.key === "frontmatter") {
        // First genuine body prose paragraph without explicit heading -> transition to Main Text / Abstract
        seenBodySection = true;
        secKey = pIdx <= 6 ? "abstract" : "body";
        secLabel = secKey === "abstract" ? "Abstract" : "Main Text";
        currentSec = { key: "body", label: "Main Text" };
      }

      const sentChunks = splitScientificSentences(pText);
      const sentIdxs = [];
      for (const sc of sentChunks) {
        const isBoiler = !isFront && !isBack && !looksRef && isMethodsBoilerplateSentence(sc.text, secKey);
        const tokens = tokenizeWithMetadata(sc.text, {
          isFrontMatter: isFront,
          isBackMatter: isBack,
          isReference: looksRef,
          isMethodsBoilerplate: isBoiler
        });
        if (!tokens.length) continue;
        const wordStart = globalWordIdx;
        tokens.forEach((tk, ti) => { tk.globalIdx = globalWordIdx + ti; });
        globalWordIdx += tokens.length;

        const sIdx = sentences.length;
        sentences.push({
          id: sIdx,
          paraIdx: pIdx,
          sectionKey: secKey,
          sectionLabel: secLabel,
          text: sc.text,
          isFrontMatter: isFront,
          isBackMatter: isBack,
          isReference: looksRef,
          isMethodsBoilerplate: isBoiler,
          wordStart,
          wordEnd: globalWordIdx,
          wordCount: tokens.length,
          tokens
        });
        sentIdxs.push(sIdx);
      }

      paragraphs.push({
        index: pIdx,
        text: pText,
        sectionKey: secKey,
        sectionLabel: secLabel,
        isHeading: false,
        isFrontMatter: isFront,
        isBackMatter: isBack,
        isReference: looksRef,
        sentenceIndices: sentIdxs
      });
    });

    const secOrder = [];
    const seenSec = new Set();
    for (const s of sentences) {
      if (!seenSec.has(s.sectionKey)) {
        seenSec.add(s.sectionKey);
        secOrder.push({ key: s.sectionKey, label: s.sectionLabel });
      }
    }

    const embedded = extractEmbeddedIdentifiers(rawText);

    return {
      docName,
      title: titleText,
      embeddedDoi: embedded.doi || "",
      embeddedArxivId: embedded.arxivId || "",
      fullText: cleanText,
      paragraphs,
      sentences,
      sections: secOrder,
      totalWords: globalWordIdx
    };
  }

  global.PlagiarismDocParser = {
    extractDocumentFromFile,
    extractPdfTextFromArrayBuffer,
    extractEmbeddedIdentifiers,
    normalizeRawManuscriptText,
    splitScientificSentences,
    tokenizeWithMetadata,
    parseManuscriptStructure,
    isMethodsBoilerplateSentence
  };
})(typeof window !== "undefined" ? window : globalThis);
