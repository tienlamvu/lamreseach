// ============================================================================
// Pro Compare 2 Files Studio — Multi-Format Scientific Document Extractor (v379)
// Supports:
//   - .docx: Direct OOXML (word/document.xml via JSZip) preserving headings,
//            paragraphs, lists, styling cues, structured <w:tbl> tables,
//            Word Equations (<m:oMath> / <m:oMathPara>) & <w:sym> / Symbol-font
//            Greek/math glyphs (Γ, K, −K, E_z, Ω_z, α, β, ±, ≈, Å²) in exact position!
//            (Falls back seamlessly to Mammoth HTML if JSZip unavailable)
//   - .pdf:  pdf.js multi-column reading order, hyphenation repair, running
//            header/footer/page-number tagging & page/line metadata
//   - .tex:  LaTeX preserving $...$ math, \cite, \ref, \begin{tabular}, comments
//   - .md / .html / .csv / .tsv / .txt & pasted text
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

  // Legacy Word "Symbol" font / <w:sym w:font="Symbol"> glyph mapping (supports both 0x00..0xFF and Word PUA 0xF000..0xF0FF)
  const SYMBOL_FONT_MAP = {
    0x41: "Α", 0x42: "Β", 0x43: "Χ", 0x44: "Δ", 0x45: "Ε", 0x46: "Φ", 0x47: "Γ",
    0x48: "Η", 0x49: "Ι", 0x4A: "ϑ", 0x4B: "Κ", 0x4C: "Λ", 0x4D: "Μ", 0x4E: "Ν",
    0x4F: "Ο", 0x50: "Π", 0x51: "Θ", 0x52: "Ρ", 0x53: "Σ", 0x54: "Τ", 0x55: "Υ",
    0x56: "ς", 0x57: "Ω", 0x58: "Ξ", 0x59: "Ψ", 0x5A: "Ζ",
    0x61: "α", 0x62: "β", 0x63: "χ", 0x64: "δ", 0x65: "ε", 0x66: "φ", 0x67: "γ",
    0x68: "η", 0x69: "ι", 0x6A: "ϕ", 0x6B: "κ", 0x6C: "λ", 0x6D: "μ", 0x6E: "ν",
    0x6F: "ο", 0x70: "π", 0x71: "θ", 0x72: "ρ", 0x73: "σ", 0x74: "τ", 0x75: "υ",
    0x76: "ϖ", 0x77: "ω", 0x78: "ξ", 0x79: "ψ", 0x7A: "ζ",
    0x2D: "−", 0x7E: "~", 0xA2: "′", 0xA3: "≤", 0xA5: "∞", 0xAB: "↔", 0xAC: "←",
    0xAD: "↑", 0xAE: "→", 0xAF: "↓", 0xB0: "°", 0xB1: "±", 0xB2: "″", 0xB3: "≥",
    0xB4: "×", 0xB5: "∝", 0xB6: "∂", 0xB7: "•", 0xB8: "÷", 0xB9: "≠", 0xBA: "≡",
    0xBB: "≈", 0xBC: "…", 0xC5: "⊗", 0xC6: "⊕", 0xD1: "∇", 0xD6: "√", 0xD7: "⋅",
    0xE1: "⟨", 0xF1: "⟩"
  };

  const SUPER_DIGITS = { "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹", "+": "⁺", "-": "⁻", "−": "⁻" };

  // Normalize Mathematical Alphanumeric Unicode (U+1D400-U+1D7FF: e.g. 𝐾 -> K, 𝐸 -> E, 𝑧 -> z, 𝛤 -> Γ, 𝛺 -> Ω) to crisp standard Unicode
  function _normalizeMathUnicode(str) {
    let out = "";
    for (const ch of String(str || "")) {
      const cp = ch.codePointAt(0);
      if (cp === 0x210E) { out += "h"; continue; } // Planck constant italic h
      if (cp === 0x210F) { out += "ℏ"; continue; }
      if (cp === 0x212B) { out += "Å"; continue; } // Angstrom sign -> standard Å
      if (cp === 0x2212) { out += "−"; continue; } // Standard Unicode minus
      // Latin Math Bold / Italic / Bold-Italic / Sans / Monospace ranges
      if (cp >= 0x1D400 && cp <= 0x1D6A3) {
        const offset = (cp - 0x1D400) % 52;
        if (offset < 26) { out += String.fromCharCode(0x41 + offset); continue; }
        out += String.fromCharCode(0x61 + (offset - 26));
        continue;
      }
      // Greek Math Bold (1D6A8..1D6E1), Italic (1D6E2..1D71B), Bold-Italic (1D71C..1D755), Sans-Bold (1D756..1D78F)
      if (cp >= 0x1D6A8 && cp <= 0x1D7C9) {
        const block = (cp - 0x1D6A8) % 58;
        if (block < 25) {
          // Α..Ω (skipping reserved 0x03A2)
          const gcp = 0x0391 + (block >= 17 ? block + 1 : block);
          out += String.fromCharCode(gcp);
          continue;
        }
        if (block === 25) { out += "∇"; continue; }
        if (block >= 26 && block <= 50) {
          out += String.fromCharCode(0x03B1 + (block - 26));
          continue;
        }
        const extras = { 51: "∂", 52: "ε", 53: "ϑ", 54: "ϰ", 55: "ϕ", 56: "ϱ", 57: "ϖ" };
        if (extras[block]) { out += extras[block]; continue; }
      }
      // Math Bold / Double-Struck / Sans / Mono digits (1D7CE..1D7FF)
      if (cp >= 0x1D7CE && cp <= 0x1D7FF) {
        out += String((cp - 0x1D7CE) % 10);
        continue;
      }
      out += ch;
    }
    return out;
  }

  function _cleanLigatures(s) {
    return _normalizeMathUnicode(String(s || ""))
      .replace(/\uFB00/g, "ff")
      .replace(/\uFB01/g, "fi")
      .replace(/\uFB02/g, "fl")
      .replace(/\uFB03/g, "ffi")
      .replace(/\uFB04/g, "ffl")
      .replace(/\uFB05|\uFB06/g, "st")
      .replace(/[\u00AD\u200B-\u200D\uFEFF]/g, "");
  }

  function _decodeSymbolFontChar(hexOrChar, fontName) {
    const lowFont = String(fontName || "").toLowerCase();
    let code = typeof hexOrChar === "number" ? hexOrChar : parseInt(String(hexOrChar || ""), 16);
    if (!Number.isFinite(code)) return "";
    if (code >= 0xF000 && code <= 0xF0FF) code -= 0xF000;
    if (lowFont.includes("symbol") || !lowFont) {
      if (SYMBOL_FONT_MAP[code]) return SYMBOL_FONT_MAP[code];
    }
    if (code >= 0x20 && code <= 0xFFFF) return String.fromCharCode(code);
    return "";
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
    if (/^(?:\d+(?:\.\d+)*|[IVX]+)\.\s+[A-Z][A-Za-z0-9\s,&–\-()/:]{2,75}$/.test(cleaned) && !/[.!?]$/.test(raw)) {
      return { key: null, label: cleaned, headingText: cleaned, isSubheading: true };
    }
    return null;
  }

  function _countWords(text) {
    const t = String(text || "").trim();
    return t ? t.split(/\s+/).length : 0;
  }

  // ---------- 1. Direct OOXML (.docx) Extractor with Full <m:oMath> & <w:sym> Recovery ----------

  function _localName(node) {
    return node ? (node.localName || (node.nodeName || "").split(":").pop()) : "";
  }

  function _childByLocal(parent, name) {
    if (!parent || !parent.childNodes) return null;
    for (const ch of parent.childNodes) {
      if (ch.nodeType === 1 && _localName(ch) === name) return ch;
    }
    return null;
  }

  function _childrenByLocal(parent, name) {
    const out = [];
    if (!parent || !parent.childNodes) return out;
    for (const ch of parent.childNodes) {
      if (ch.nodeType === 1 && _localName(ch) === name) out.push(ch);
    }
    return out;
  }

  function _attrVal(el, attrName) {
    if (!el || !el.attributes) return "";
    for (const a of el.attributes) {
      if (a.localName === attrName || a.name === attrName || a.name.endsWith(":" + attrName)) {
        return a.value || "";
      }
    }
    return "";
  }

  function _formatSuperscript(base, sup) {
    const s = sup.trim();
    if (!s) return base;
    if (/^[+-−]?\d+$/.test(s) && s.length <= 2) {
      const mapped = Array.from(s).map(c => SUPER_DIGITS[c] || c).join("");
      return `${base}${mapped}`;
    }
    if (s === "'" || s === "′" || s === "*") return `${base}${s}`;
    return `${base}^${s.length > 1 ? "(" + s + ")" : s}`;
  }

  function _formatSubscript(base, sub) {
    const s = sub.trim();
    if (!s) return base;
    // Keep clean scientific notation: E_z, Ω_z, k_B, E_F, ΔG_H
    return `${base}_${s}`;
  }

  function _extractOmmlNode(node) {
    if (!node) return "";
    if (node.nodeType === 3) return "";
    if (node.nodeType !== 1) return "";
    const ln = _localName(node);

    // Skip formatting properties blocks
    if (ln.endsWith("Pr")) return "";

    if (ln === "t") {
      return _cleanLigatures(node.textContent || "");
    }
    if (ln === "r") {
      let s = "";
      for (const ch of node.childNodes) {
        if (ch.nodeType === 1) {
          const cln = _localName(ch);
          if (cln === "t") s += _cleanLigatures(ch.textContent || "");
          else if (cln === "sym") s += _decodeSymbolFontChar(_attrVal(ch, "char"), _attrVal(ch, "font"));
        }
      }
      return s;
    }
    if (ln === "sSub") {
      const base = _extractOmmlNode(_childByLocal(node, "e")).trim();
      const sub = _extractOmmlNode(_childByLocal(node, "sub")).trim();
      return _formatSubscript(base, sub);
    }
    if (ln === "sSup") {
      const base = _extractOmmlNode(_childByLocal(node, "e")).trim();
      const sup = _extractOmmlNode(_childByLocal(node, "sup")).trim();
      return _formatSuperscript(base, sup);
    }
    if (ln === "sSubSup") {
      const base = _extractOmmlNode(_childByLocal(node, "e")).trim();
      const sub = _extractOmmlNode(_childByLocal(node, "sub")).trim();
      const sup = _extractOmmlNode(_childByLocal(node, "sup")).trim();
      return _formatSuperscript(_formatSubscript(base, sub), sup);
    }
    if (ln === "f") {
      const num = _extractOmmlNode(_childByLocal(node, "num")).trim();
      const den = _extractOmmlNode(_childByLocal(node, "den")).trim();
      return `${num}/${den}`;
    }
    if (ln === "rad") {
      const deg = _extractOmmlNode(_childByLocal(node, "deg")).trim();
      const e = _extractOmmlNode(_childByLocal(node, "e")).trim();
      return deg ? `${deg}√(${e})` : `√(${e})`;
    }
    if (ln === "d") {
      const dPr = _childByLocal(node, "dPr");
      const begChr = _attrVal(_childByLocal(dPr, "begChr"), "val") || "(";
      const endChr = _attrVal(_childByLocal(dPr, "endChr"), "val") || ")";
      const sepChr = _attrVal(_childByLocal(dPr, "sepChr"), "val") || ",";
      const parts = _childrenByLocal(node, "e").map(e => _extractOmmlNode(e).trim());
      return `${begChr}${parts.join(sepChr + " ")}${endChr}`;
    }
    if (ln === "nary") {
      const nPr = _childByLocal(node, "naryPr");
      const chr = _attrVal(_childByLocal(nPr, "chr"), "val") || "∫";
      const sub = _extractOmmlNode(_childByLocal(node, "sub")).trim();
      const sup = _extractOmmlNode(_childByLocal(node, "sup")).trim();
      const e = _extractOmmlNode(_childByLocal(node, "e")).trim();
      return `${chr}${sub ? "_" + sub : ""}${sup ? "^" + sup : ""} ${e}`.trim();
    }
    if (ln === "acc") {
      const aPr = _childByLocal(node, "accPr");
      const chr = _attrVal(_childByLocal(aPr, "chr"), "val");
      const e = _extractOmmlNode(_childByLocal(node, "e")).trim();
      if (chr === "\u0304" || chr === "\u00AF" || chr === "¯") return `${e}\u0304`;
      if (chr === "\u0302" || chr === "^") return `${e}\u0302`;
      if (chr === "\u20D7" || chr === "→") return `${e}\u20D7`;
      return e;
    }
    if (ln === "bar") {
      const e = _extractOmmlNode(_childByLocal(node, "e")).trim();
      return `${e}\u0304`;
    }
    if (ln === "func") {
      const fn = _extractOmmlNode(_childByLocal(node, "fName")).trim();
      const e = _extractOmmlNode(_childByLocal(node, "e")).trim();
      return `${fn}(${e})`;
    }
    if (ln === "m") {
      const rows = _childrenByLocal(node, "mr").map(mr =>
        _childrenByLocal(mr, "e").map(c => _extractOmmlNode(c).trim()).join(", ")
      );
      return `[${rows.join("; ")}]`;
    }

    // Default container recursion (oMath, oMathPara, e, box, groupChr, etc.)
    let acc = "";
    for (const ch of node.childNodes) {
      if (ch.nodeType === 1) acc += _extractOmmlNode(ch);
    }
    return acc;
  }

  function _appendWithSmartSpace(buf, chunk, isMath) {
    if (!chunk) return buf;
    if (!buf) return chunk;
    if (isMath) {
      const prevCh = buf[buf.length - 1];
      const nextCh = chunk[0];
      const needSpace = /[A-Za-z0-9\u0370-\u03FF)\]]/.test(prevCh) && /[A-Za-z0-9\u0370-\u03FF(±≈−+]/.test(nextCh);
      return buf + (needSpace ? " " : "") + chunk;
    }
    return buf + chunk;
  }

  function _extractWordParagraph(pEl) {
    const pPr = _childByLocal(pEl, "pPr");
    const pStyle = _attrVal(_childByLocal(pPr, "pStyle"), "val");
    const isList = Boolean(_childByLocal(pPr, "numPr"));
    const outlineLvl = _childByLocal(pPr, "outlineLvl");
    const isHeadingStyle = /^(?:Heading|Title|Subtitle|Section)/i.test(pStyle) || Boolean(outlineLvl);
    const indEl = _childByLocal(pPr, "ind");
    const leftInd = parseInt(_attrVal(indEl, "left") || "0", 10);
    const isBlockquote = /quote/i.test(pStyle) || leftInd >= 560;

    let text = "";
    let prevWasMath = false;
    const styledSpans = [];
    let mathCount = 0;

    const walkRunContainer = (container) => {
      for (const ch of container.childNodes) {
        if (ch.nodeType !== 1) continue;
        const ln = _localName(ch);
        // Skip deleted Word revisions so we extract the document's clean current state
        if (ln === "pPr" || ln === "del" || ln === "moveFrom" || ln === "proofErr" || ln === "bookmarkStart" || ln === "bookmarkEnd" || ln === "commentRangeStart" || ln === "commentRangeEnd") {
          continue;
        }
        if (ln === "oMath" || ln === "oMathPara") {
          const mathTxt = _extractOmmlNode(ch).replace(/\s+/g, " ").trim();
          if (mathTxt) {
            mathCount++;
            text = _appendWithSmartSpace(text, mathTxt, true);
            prevWasMath = true;
          }
          continue;
        }
        if (ln === "r") {
          const rPr = _childByLocal(ch, "rPr");
          const rFonts = _childByLocal(rPr, "rFonts");
          const asciiFont = (_attrVal(rFonts, "ascii") || _attrVal(rFonts, "hAnsi") || "").toLowerCase();
          const isSymbolFont = asciiFont === "symbol";
          const vertAlign = _attrVal(_childByLocal(rPr, "vertAlign"), "val");
          const isItalic = Boolean(_childByLocal(rPr, "i"));
          const isBold = Boolean(_childByLocal(rPr, "b"));
          const colorVal = _attrVal(_childByLocal(rPr, "color"), "val");

          let runTxt = "";
          for (const rc of ch.childNodes) {
            if (rc.nodeType !== 1) continue;
            const rln = _localName(rc);
            if (rln === "t") {
              const rawT = rc.textContent || "";
              if (isSymbolFont) {
                for (const sc of rawT) runTxt += _decodeSymbolFontChar(sc.charCodeAt(0), "Symbol") || sc;
              } else {
                runTxt += _cleanLigatures(rawT);
              }
            } else if (rln === "sym") {
              runTxt += _decodeSymbolFontChar(_attrVal(rc, "char"), _attrVal(rc, "font"));
            } else if (rln === "tab" || rln === "br" || rln === "cr") {
              runTxt += " ";
            } else if (rln === "noBreakHyphen") {
              runTxt += "-";
            }
          }

          if (runTxt) {
            if (vertAlign === "superscript" && /^[+-−]?\d+$/.test(runTxt.trim()) && runTxt.trim().length <= 2) {
              runTxt = Array.from(runTxt.trim()).map(c => SUPER_DIGITS[c] || c).join("");
            }
            if (prevWasMath && /^[A-Za-z0-9\u0370-\u03FF]/.test(runTxt) && text && !/\s$/.test(text)) {
              text += " ";
            }
            text += runTxt;
            prevWasMath = false;

            const trimmedR = runTxt.trim();
            if (trimmedR.length >= 16 && (isItalic || (colorVal && colorVal !== "auto" && colorVal !== "000000"))) {
              styledSpans.push({ tag: isItalic ? "em" : "color", color: colorVal || "", text: trimmedR });
            } else if (trimmedR.length >= 24 && isBold) {
              styledSpans.push({ tag: "strong", text: trimmedR });
            }
          }
          continue;
        }
        // Recurse into <w:hyperlink>, <w:ins>, <w:smartTag>, <w:sdt>, <w:sdtContent>, <w:moveTo>
        if (ln === "hyperlink" || ln === "ins" || ln === "smartTag" || ln === "sdt" || ln === "sdtContent" || ln === "moveTo") {
          walkRunContainer(ch);
        }
      }
    };

    walkRunContainer(pEl);
    text = text.replace(/\s+/g, " ").trim();
    return { text, isHeadingStyle, isList, isBlockquote, styledSpans: styledSpans.slice(0, 12), mathCount };
  }

  async function _extractDocxDirectOoxml(arrayBuffer, fileName) {
    const zip = await global.JSZip.loadAsync(arrayBuffer);
    const docFile = zip.file("word/document.xml");
    if (!docFile) throw new Error("word/document.xml not found inside .docx archive.");
    const xmlStr = await docFile.async("string");
    const xmlDoc = new DOMParser().parseFromString(xmlStr, "application/xml");
    const body = xmlDoc.getElementsByTagNameNS("*", "body")[0] || xmlDoc.getElementsByTagName("w:body")[0];
    if (!body) throw new Error("No <w:body> found in word/document.xml.");

    const rawBlocks = [];
    let totalMathRuns = 0;

    const walkBody = (container) => {
      for (const el of container.childNodes) {
        if (el.nodeType !== 1) continue;
        const ln = _localName(el);
        if (ln === "p") {
          const p = _extractWordParagraph(el);
          totalMathRuns += p.mathCount;
          if (!p.text) continue;
          rawBlocks.push({
            type: p.isHeadingStyle ? "heading" : (p.isList ? "list" : "paragraph"),
            text: p.text,
            isBlockquote: p.isBlockquote,
            styledSpans: p.styledSpans
          });
        } else if (ln === "tbl") {
          const rows = [];
          for (const tr of _childrenByLocal(el, "tr")) {
            const cells = [];
            for (const tc of _childrenByLocal(tr, "tc")) {
              const pParts = [];
              for (const tp of _childrenByLocal(tc, "p")) {
                const pr = _extractWordParagraph(tp);
                totalMathRuns += pr.mathCount;
                if (pr.text) pParts.push(pr.text);
              }
              cells.push(pParts.join(" ").trim());
            }
            if (cells.some(c => c.length > 0)) rows.push(cells);
          }
          if (rows.length) {
            rawBlocks.push({ type: "table", text: rows.map(r => r.join(" | ")).join("\n"), tableRows: rows });
          }
        } else if (ln === "sdt") {
          const content = _childByLocal(el, "sdtContent");
          if (content) walkBody(content);
        }
      }
    };

    walkBody(body);
    return _finalizeStructuredBlocks(rawBlocks, { fileName, format: "docx", mathRunsRecovered: totalMathRuns });
  }

  async function _extractDocxStructured(arrayBuffer, fileName) {
    // Primary: Direct OOXML parser via JSZip (preserves <m:oMath> equations, <w:sym>, Symbol font, tables & quotes!)
    if (global.JSZip) {
      try {
        const directDoc = await _extractDocxDirectOoxml(arrayBuffer, fileName);
        if (directDoc && directDoc.blocks && directDoc.blocks.length > 0) {
          return directDoc;
        }
      } catch (err) {
        console.warn("[DiffDocExtractor] Direct OOXML parser failed, falling back to Mammoth:", err);
      }
    }

    if (!global.mammoth) {
      throw new Error("Neither JSZip nor Mammoth.js (.docx) parser is available.");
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
            rawBlocks.push({ type: "table", text: rows.map(r => r.join(" | ")).join("\n"), tableRows: rows });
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
      if (t.length >= 16) spans.push({ tag: child.tagName.toLowerCase(), text: t });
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
        const startsNew = prevY === null || yGap < -30 || yGap > Math.max(15, prevH * 1.72) || isSecHead;

        if (startsNew && curPara.trim()) {
          entries.push({ text: curPara.trim(), pageNum: p, lineStart: paraStartLine, lineEnd: lineCounter - 1, isHeaderFooter: false });
          curPara = "";
        }
        if (!curPara) paraStartLine = lineCounter;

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

  // ---------- 3. LaTeX (.tex) Extractor ----------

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
      const cleaned = t.replace(/__LATEX_COMMENT__[^\n]*/g, "").replace(/\s+/g, " ").trim();
      if (cleaned) rawBlocks.push({ type: "paragraph", text: cleaned });
    }

    return _finalizeStructuredBlocks(rawBlocks, { fileName, format: "tex" });
  }

  // ---------- 4. CSV / TSV / HTML / Markdown / Plain Text ----------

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

  function _extractHtmlStructured(rawHtml, fileName) {
    const doc = new DOMParser().parseFromString(rawHtml, "text/html");
    doc.querySelectorAll("script, style, noscript").forEach(n => n.remove());
    const rawBlocks = [];
    const walk = (node) => {
      for (const el of Array.from(node.children || [])) {
        const tag = el.tagName.toUpperCase();
        if (tag === "TABLE") {
          const rows = Array.from(el.querySelectorAll("tr")).map(tr =>
            Array.from(tr.querySelectorAll("th,td")).map(c => _cleanLigatures(c.textContent || "").replace(/\s+/g, " ").trim())
          ).filter(r => r.some(Boolean));
          if (rows.length) rawBlocks.push({ type: "table", text: rows.map(r => r.join(" | ")).join("\n"), tableRows: rows });
        } else if (/^H[1-6]$/.test(tag)) {
          const t = _cleanLigatures(el.textContent || "").replace(/\s+/g, " ").trim();
          if (t) rawBlocks.push({ type: "heading", level: parseInt(tag[1], 10), text: t });
        } else if (tag === "P" || tag === "LI" || tag === "BLOCKQUOTE") {
          const t = _cleanLigatures(el.textContent || "").replace(/\s+/g, " ").trim();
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

    const lines = cleaned.split("\n");
    const rawBlocks = [];
    let i = 0;

    while (i < lines.length) {
      const line = lines[i];
      const trimmed = line.trim();
      if (!trimmed) { i++; continue; }

      if (trimmed.includes("|") && (trimmed.startsWith("|") || trimmed.split("|").length >= 3)) {
        const tblLines = [];
        while (i < lines.length && lines[i].trim().includes("|")) {
          tblLines.push(lines[i].trim());
          i++;
        }
        const rows = [];
        for (const tl of tblLines) {
          if (/^\|?[\s:-]+(?:\|[\s:-]+)+\|?$/.test(tl)) continue;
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

      const mdH = trimmed.match(/^(#{1,6})\s+(.+)$/);
      if (mdH) {
        rawBlocks.push({ type: "heading", level: mdH[1].length, text: mdH[2].trim() });
        i++;
        continue;
      }

      if (_detectSectionHeading(trimmed)) {
        rawBlocks.push({ type: "heading", level: 2, text: trimmed });
        i++;
        continue;
      }

      if (/^(?:[-*•]\s+|\[\d{1,3}\]\s+|\d{1,3}\.\s+)/.test(trimmed)) {
        rawBlocks.push({ type: "list", text: trimmed });
        i++;
        continue;
      }

      const pLines = [trimmed];
      i++;
      while (i < lines.length) {
        const nxt = lines[i].trim();
        if (!nxt) { i++; break; }
        if (/^#{1,6}\s+/.test(nxt) || _detectSectionHeading(nxt) || (nxt.includes("|") && nxt.startsWith("|"))) break;
        if (/^(?:[-*•]\s+|\[\d{1,3}\]\s+)/.test(nxt)) break;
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

  // ---------- 5. Finalize Section Assignment & Metadata ----------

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
      mathRunsRecovered: meta.mathRunsRecovered || 0,
      wordCount: totalWords,
      blockCount: blocks.length,
      paragraphCount,
      sectionCount: sectionsSeen.size,
      tableCount: tableIdx,
      blocks,
      plainText
    };
  }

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
    detectSectionHeading: _detectSectionHeading,
    normalizeMathUnicode: _normalizeMathUnicode
  };
})(typeof window !== "undefined" ? window : globalThis);
