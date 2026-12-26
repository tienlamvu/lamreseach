// ============================================================================
// Plagiarism Engine — Multi-Format Scientific Document Parser & Sectionizer (v369)
// Supports: .docx (mammoth.js), .pdf (pdf.js with 2-column reading-order + header/footer strip),
//           .tex (LaTeX-aware), .md, .txt, and pasted rich text.
// Features: Scientific-abbreviation-aware sentence splitter, automatic manuscript
//           section classification, and smart academic exclusion token tagging.
// ============================================================================

(function (global) {
  "use strict";

  const PDFJS_WORKER_URL = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";

  function _ensurePdfWorker() {
    if (global.pdfjsLib && global.pdfjsLib.GlobalWorkerOptions && !global.pdfjsLib.GlobalWorkerOptions.workerSrc) {
      global.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER_URL;
    }
  }

  // ---------- 1. Multi-Column PDF Text Extractor with Header/Footer Stripping ----------

  async function _extractPdfStructuredText(arrayBuffer) {
    _ensurePdfWorker();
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
          const tr = it.transform || [1, 0, 0, 1, 0, 0];
          const x = tr[4] || 0;
          const y = tr[5] || 0;
          const h = Math.abs(tr[3] || it.height || 10);
          const w = it.width || (str.length * h * 0.45);
          return { str, x, y, w, h, hasEOL: Boolean(it.hasEOL) };
        })
        .filter(Boolean);

      if (!items.length) {
        rawPages.push({ pageNum: p, lines: [], header: "", footer: "" });
        continue;
      }

      // Detect top/bottom margin lines (running headers, footers, page numbers)
      const bodyItems = [];
      let headerCand = "";
      let footerCand = "";
      for (const it of items) {
        const yFrac = it.y / pageH;
        if (yFrac > 0.935) {
          headerCand += (headerCand ? " " : "") + it.str.trim();
          continue;
        }
        if (yFrac < 0.065) {
          footerCand += (footerCand ? " " : "") + it.str.trim();
          continue;
        }
        bodyItems.push(it);
      }

      // Detect true 2-column layout by checking horizontal center gutter emptiness
      const midX = pageW * 0.5;
      const gutterMin = pageW * 0.455;
      const gutterMax = pageW * 0.545;
      let leftOnly = 0, rightOnly = 0, crossing = 0;
      for (const it of bodyItems) {
        if (it.x + it.w < gutterMin) leftOnly++;
        else if (it.x > gutterMax) rightOnly++;
        else if (it.x < gutterMin && it.x + it.w > gutterMax) crossing++;
      }
      const isTwoCol = leftOnly >= 12 && rightOnly >= 12 && crossing < Math.min(leftOnly, rightOnly) * 0.28;

      const buildLines = (subset) => {
        if (!subset.length) return [];
        subset.sort((a, b) => {
          const dy = b.y - a.y;
          if (Math.abs(dy) > Math.max(3.5, Math.min(a.h, b.h) * 0.45)) return dy;
          return a.x - b.x;
        });
        const lines = [];
        let cur = null;
        for (const it of subset) {
          if (!cur || Math.abs(cur.y - it.y) > Math.max(4.0, Math.min(cur.h, it.h) * 0.5)) {
            if (cur) lines.push(cur);
            cur = { y: it.y, h: it.h, xMin: it.x, text: it.str.trim() };
          } else {
            cur.text += (cur.text.endsWith("-") ? "" : " ") + it.str.trim();
          }
        }
        if (cur) lines.push(cur);
        return lines;
      };

      let orderedLines = [];
      if (isTwoCol) {
        // Split top spanning title/abstract block (above first column split) from 2-column body
        const fullWidthItems = bodyItems.filter(it => it.x < gutterMin && it.x + it.w > gutterMax);
        const topCutY = fullWidthItems.length
          ? Math.min(...fullWidthItems.filter(it => it.y > pageH * 0.55).map(it => it.y), pageH)
          : pageH + 1;
        const topBlock = bodyItems.filter(it => it.y >= topCutY - 2);
        const colLeft = bodyItems.filter(it => it.y < topCutY - 2 && (it.x + it.w * 0.5) < midX);
        const colRight = bodyItems.filter(it => it.y < topCutY - 2 && (it.x + it.w * 0.5) >= midX);
        orderedLines = [...buildLines(topBlock), ...buildLines(colLeft), ...buildLines(colRight)];
      } else {
        orderedLines = buildLines(bodyItems);
      }

      // Join lines into paragraphs using vertical gap detection & hyphen repair
      const paras = [];
      let curPara = "";
      let prevY = null;
      let prevH = 10;
      for (const ln of orderedLines) {
        const txt = ln.text.replace(/\s+/g, " ").trim();
        if (!txt) continue;
        // Drop standalone page numbers
        if (/^(?:page\s*)?\d{1,4}(?:\s*(?:of|\/)\s*\d{1,4})?$/i.test(txt)) continue;
        const gap = prevY !== null ? (prevY - ln.y) : 0;
        const isHeading = _detectSectionHeading(txt) !== null;
        if (curPara && (gap > prevH * 1.65 || gap < -prevH * 3 || isHeading)) {
          paras.push(curPara.trim());
          curPara = txt;
        } else if (!curPara) {
          curPara = txt;
        } else if (curPara.endsWith("-") && /^[a-z]/.test(txt)) {
          curPara = curPara.slice(0, -1) + txt;
        } else {
          curPara += " " + txt;
        }
        prevY = ln.y;
        prevH = ln.h || 10;
      }
      if (curPara.trim()) paras.push(curPara.trim());
      rawPages.push({ pageNum: p, paras, header: headerCand, footer: footerCand });
    }

    // Strip repeating headers/footers that appeared on >= 40% of pages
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
    return allParas.join("\n\n");
  }

  // ---------- 2. LaTeX (.tex) Scientific Extractor ----------

  function _extractLatexText(rawTex) {
    let s = String(rawTex || "");
    // Extract title/abstract before stripping preamble
    const titleM = s.match(/\\title(?:\[[^\]]*\])?\{([\s\S]*?)\}/);
    const titleStr = titleM ? titleM[1].replace(/\\[a-zA-Z]+\*?(?:\[[^\]]*\])?/g, " ").replace(/[{}]/g, "").replace(/\s+/g, " ").trim() : "";

    const beginDoc = s.indexOf("\\begin{document}");
    if (beginDoc >= 0) s = s.slice(beginDoc + 16);
    const endDoc = s.indexOf("\\end{document}");
    if (endDoc >= 0) s = s.slice(0, endDoc);

    // Strip LaTeX comments (unescaped %)
    s = s.replace(/(^|[^\\])%[^\r\n]*/g, "$1");

    // Convert section headers to clean heading lines
    s = s.replace(/\\(?:section|subsection|subsubsection)\*?\{([^}]*)\}/g, "\n\n$1\n\n");
    s = s.replace(/\\begin\{abstract\}/g, "\n\nAbstract\n\n");
    s = s.replace(/\\end\{abstract\}/g, "\n\n");
    s = s.replace(/\\begin\{thebibliography\}[\s\S]*?\\end\{thebibliography\}/g, (m) => "\n\nReferences\n\n" + m.replace(/\\bibitem(?:\[[^\]]*\])?\{[^}]*\}/g, "\n"));

    // Preserve display math & inline math as recognizable $...$ markers so exclusion toggle works cleanly!
    s = s.replace(/\\begin\{(?:equation|align|eqnarray|gather)\*?\}[\s\S]*?\\end\{(?:equation|align|eqnarray|gather)\*?\}/g, (m) => {
      const inner = m.replace(/\\(?:begin|end)\{[^}]*\}/g, "").replace(/\s+/g, " ").trim();
      return ` $$${inner}$$ `;
    });
    s = s.replace(/\\\[([\s\S]*?)\\\]/g, (_, inner) => ` $$${inner.replace(/\s+/g, " ").trim()}$$ `);

    // Replace citations with standard bracketed placeholder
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

  // ---------- 3. Markdown (.md) Extractor ----------

  function _extractMarkdownText(rawMd) {
    let s = String(rawMd || "");
    s = s.replace(/^---[\s\S]*?---\s*/m, ""); // Strip YAML frontmatter
    s = s.replace(/```[\s\S]*?```/g, "\n");
    s = s.replace(/!\[[^\]]*\]\([^)]*\)/g, "");
    s = s.replace(/\[([^\]]+)\]\([^)]*\)/g, "$1");
    s = s.replace(/^#{1,6}\s+(.+)$/gm, "\n\n$1\n\n");
    s = s.replace(/[*_]{1,3}([^*_]+)[*_]{1,3}/g, "$1");
    return s.replace(/\n{3,}/g, "\n\n").trim();
  }

  // ---------- 4. Unified File Ingestion ----------

  async function extractDocumentFromFile(file) {
    if (!file) return { name: "Manuscript", text: "", format: "txt", sizeBytes: 0 };
    const name = file.name || "Untitled";
    const lower = name.toLowerCase();
    let raw = "";
    let format = "txt";

    if (lower.endsWith(".docx") && global.mammoth) {
      format = "docx";
      const ab = await file.arrayBuffer();
      const res = await global.mammoth.extractRawText({ arrayBuffer: ab });
      raw = res.value || "";
    } else if (lower.endsWith(".pdf") && global.pdfjsLib) {
      format = "pdf";
      const ab = await file.arrayBuffer();
      raw = await _extractPdfStructuredText(ab);
    } else if (lower.endsWith(".tex") || lower.endsWith(".latex")) {
      format = "tex";
      raw = _extractLatexText(await file.text());
    } else if (lower.endsWith(".md") || lower.endsWith(".markdown")) {
      format = "md";
      raw = _extractMarkdownText(await file.text());
    } else {
      format = "txt";
      raw = await file.text();
    }

    return {
      name,
      format,
      sizeBytes: file.size || raw.length,
      text: normalizeRawManuscriptText(raw)
    };
  }

  function normalizeRawManuscriptText(raw) {
    let s = String(raw || "").replace(/\r\n?/g, "\n");
    // Repair soft-hyphen line breaks
    s = s.replace(/([a-z])-\n([a-z])/g, "$1$2");
    // Preserve paragraph breaks while collapsing stray single newlines inside long prose
    const blocks = s.split(/\n\s*\n+/).map(b => b.trim()).filter(Boolean);
    const out = [];
    for (const blk of blocks) {
      const lines = blk.split("\n").map(l => l.trim()).filter(Boolean);
      if (lines.length === 1) {
        out.push(lines[0]);
      } else {
        // Check if block has heading lines followed by body text
        let acc = "";
        for (const ln of lines) {
          if (_detectSectionHeading(ln) !== null && ln.length < 90) {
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

  // ---------- 5. Structural Section Classifier ----------

  const SECTION_DEFS = [
    { key: "abstract", label: "Abstract", re: /^(?:[0-9IVX.]+\s*)?(?:abstract|summary|graphical\s+abstract)\b/i },
    { key: "introduction", label: "Introduction", re: /^(?:[0-9IVX.]+\s*)?(?:introduction|background|overview)\b/i },
    { key: "methods", label: "Methods & Computational Details", re: /^(?:[0-9IVX.]+\s*)?(?:methods?|methodology|computational\s+(?:details?|methods?|methodology|models?|setup|approach)|experimental(?:\s+(?:section|details?|methods?|procedures?))?|materials?\s+and\s+methods?|theoretical\s+(?:methods?|framework|details?)|simulation\s+details?)\b/i },
    { key: "results", label: "Results & Discussion", re: /^(?:[0-9IVX.]+\s*)?(?:results?(?:\s+and\s+discussion)?|discussion|findings|analysis(?:\s+and\s+discussion)?)\b/i },
    { key: "conclusion", label: "Conclusion", re: /^(?:[0-9IVX.]+\s*)?(?:conclusions?|concluding\s+remarks?|summary\s+and\s+(?:outlook|conclusions?))\b/i },
    { key: "acknowledgements", label: "Acknowledgements", re: /^(?:[0-9IVX.]+\s*)?(?:acknowledg(?:e)?ments?|funding|author\s+contributions?|competing\s+interests?|data\s+availability|conflict\s+of\s+interest)\b/i },
    { key: "references", label: "References", re: /^(?:[0-9IVX.]+\s*)?(?:references|bibliography|works\s+cited|literature\s+cited)\b/i }
  ];

  function _detectSectionHeading(line) {
    const t = String(line || "").trim().replace(/^#+\s*/, "").replace(/[:.\s]+$/, "");
    if (!t || t.length > 85) return null;
    for (const def of SECTION_DEFS) {
      if (def.re.test(t) && t.split(/\s+/).length <= 8) return def;
    }
    return null;
  }

  function _looksLikeReferenceEntry(text) {
    const t = String(text || "").trim();
    if (/^\[\d{1,3}\]\s+/.test(t) || /^\d{1,3}\.\s+[A-Z][a-z]+,?\s+[A-Z]\./.test(t)) return true;
    if (/\b(?:doi:|https?:\/\/doi\.org\/10\.|arXiv:\d{4}\.)/i.test(t) && t.length < 480) return true;
    if (/\(\d{4}\)\.?\s+/.test(t) && /\b(?:Phys\.|Rev\.|Lett\.|Nat\.|Commun\.|Appl\.|Chem\.|Mater\.|ACS|IEEE|Sci\.|J\.)\b/.test(t) && t.length < 420) return true;
    return false;
  }

  // ---------- 6. Scientific-Abbreviation-Aware Sentence Boundary Detector ----------

  const SCI_ABBR_RE = /\b(Fig|Figs|Eq|Eqs|Ref|Refs|Tab|Sec|Ch|Vol|No|pp|al|et\s+al|e\.g|i\.e|vs|cf|ca|approx|Dr|Prof|Mr|Mrs|Ms|St|Jr|Sr|Inc|Ltd|Corp|Dept|Univ|Inst|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec|Phys|Rev|Lett|Chem|Mater|Appl|Sci|Nat|Commun|Comput|Struct|Surf|Solid|State|J)\./gi;

  function splitScientificSentences(text) {
    const raw = String(text || "").trim();
    if (!raw) return [];

    // Protect abbreviations, initials (A. B.), decimals (0.5), URLs/DOIs (10.1038/...)
    const DOT_PLACEHOLDER = "\uE005";
    let masked = raw
      .replace(/(https?:\/\/\S+|10\.\d{4,9}\/\S+)/gi, m => m.replace(/\./g, DOT_PLACEHOLDER))
      .replace(/(\d)\.(\d)/g, `$1${DOT_PLACEHOLDER}$2`)
      .replace(/\b([A-Z])\.(?=\s*[A-Z]\.|\s+[A-Z][a-z])/g, `$1${DOT_PLACEHOLDER}`)
      .replace(SCI_ABBR_RE, m => m.replace(/\./g, DOT_PLACEHOLDER))
      .replace(/\b([a-z])\.([a-z])\./gi, `$1${DOT_PLACEHOLDER}$2${DOT_PLACEHOLDER}`);

    // Split on sentence-ending punctuation followed by whitespace + capital / quote / number / Greek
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

  // ---------- 7. Academic Smart Exclusion Detectors (Quotes, Math/Formulas, Methods Boilerplate) ----------

  const FORMULA_RE = /(?:\$\$[\s\S]*?\$\$|\$[^$]{1,120}\$|\b(?:[A-Z][a-z]?(?:\d+(?:\.\d+)?|[xyδ])?){2,}\b(?=\s|$|[,.;:)\]])|\b(?:P[1-6][a-z0-9-]*|R3m|Fm-3m|Pm-3m|I4\/mmm|Pnma|C2\/m|P6_3\/mmc)\b|\b\d+(?:\.\d+)?\s*(?:eV|meV|Å|nm|µm|GPa|MPa|K|THz|cm-1|cm\^-1|pC\/m|µC\/cm2|V\/Å|MV\/cm|µB|Ry|Ha)\b)/g;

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

  function tokenizeWithMetadata(text, { isReference = false, isMethodsBoilerplate = false } = {}) {
    const quoteRanges = _findRanges(text, /"[^"]{4,600}"|“[^”]{4,600}”/g);
    const formulaRanges = _findRanges(text, FORMULA_RE);
    const inAny = (idx, ranges) => ranges.some(([a, b]) => idx >= a && idx < b);

    const tokens = [];
    const wordRe = /[A-Za-z0-9\u00C0-\u024F\u0370-\u03FF]+(?:['’-][A-Za-z0-9\u00C0-\u024F]+)*/g;
    let m;
    while ((m = wordRe.exec(text)) !== null) {
      const raw = m[0];
      const norm = raw
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/[^a-z0-9]/g, "");
      if (!norm) continue;
      const start = m.index;
      const end = start + raw.length;
      const isQuoted = inAny(start, quoteRanges);
      const isFormula = inAny(start, formulaRanges) || (/^[A-Z][a-z]?\d+(?:\.\d+)?$/.test(raw));
      tokens.push({
        raw,
        norm,
        start,
        end,
        isReference: Boolean(isReference),
        isQuoted,
        isFormula,
        isMethodsBoilerplate: Boolean(isMethodsBoilerplate)
      });
    }
    return tokens;
  }

  // ---------- 8. Full Structured Manuscript Segmentation ----------

  function parseManuscriptStructure(rawText, docName = "Manuscript") {
    const cleanText = normalizeRawManuscriptText(rawText);
    const rawParas = cleanText.split(/\n\s*\n+/).map(p => p.trim()).filter(Boolean);

    let currentSec = { key: "body", label: "Main Text" };
    const paragraphs = [];
    const sentences = [];
    let globalWordIdx = 0;

    rawParas.forEach((pText, pIdx) => {
      // Check if first short block is the Title
      const heading = _detectSectionHeading(pText);
      if (heading) {
        currentSec = heading;
        // Handle inline "Abstract: The discovery..." where heading + prose share one paragraph
        const stripped = pText.replace(heading.re, "").replace(/^[:.\-–—\s]+/, "").trim();
        if (stripped.length < 25) {
          paragraphs.push({
            index: pIdx,
            text: pText,
            sectionKey: currentSec.key,
            sectionLabel: currentSec.label,
            isHeading: true,
            isReference: currentSec.key === "references",
            sentenceIndices: []
          });
          return;
        }
        pText = stripped;
      } else if (pIdx === 0 && pText.length < 240 && !/[.!?]\s+[A-Z]/.test(pText)) {
        paragraphs.push({
          index: pIdx,
          text: pText,
          sectionKey: "title",
          sectionLabel: "Title",
          isHeading: true,
          isReference: false,
          sentenceIndices: []
        });
        return;
      }

      // Auto-detect references tail even without explicit "References" heading
      const looksRef = currentSec.key === "references" || (pIdx > rawParas.length * 0.55 && _looksLikeReferenceEntry(pText));
      const secKey = looksRef ? "references" : (currentSec.key === "body" && pIdx <= 2 ? "abstract" : currentSec.key);
      const secLabel = looksRef ? "References" : (secKey === "abstract" ? "Abstract" : currentSec.label);

      const sentChunks = splitScientificSentences(pText);
      const sentIdxs = [];
      for (const sc of sentChunks) {
        const isBoiler = isMethodsBoilerplateSentence(sc.text, secKey);
        const tokens = tokenizeWithMetadata(sc.text, { isReference: looksRef, isMethodsBoilerplate: isBoiler });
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
        isReference: looksRef,
        sentenceIndices: sentIdxs
      });
    });

    // Collect ordered unique sections for reporting
    const secOrder = [];
    const seenSec = new Set();
    for (const s of sentences) {
      if (!seenSec.has(s.sectionKey)) {
        seenSec.add(s.sectionKey);
        secOrder.push({ key: s.sectionKey, label: s.sectionLabel });
      }
    }

    return {
      docName,
      fullText: cleanText,
      paragraphs,
      sentences,
      sections: secOrder,
      totalWords: globalWordIdx
    };
  }

  global.PlagiarismDocParser = {
    extractDocumentFromFile,
    normalizeRawManuscriptText,
    splitScientificSentences,
    tokenizeWithMetadata,
    parseManuscriptStructure,
    isMethodsBoilerplateSentence
  };
})(typeof window !== "undefined" ? window : globalThis);
