// ============================================================================
// English Writing Studio — Lossless Microsoft Word (.docx) Round-Trip Engine
//
// Core Capabilities:
//   1. XML-Preserving .docx Loader (via JSZip):
//      - Keeps pristine original .docx archive & word/document.xml in memory.
//      - Parses paragraphs, headings, bold/italic/underline/strike,
//        subscripts & superscripts (<w:vertAlign>), lists, tables, and
//        embedded figures (word/media/*).
//      - Protects & renders native Word OMML equations (<m:oMath>, <m:oMathPara>)
//        via OMML-to-LaTeX + KaTeX without EVER mutating original XML nodes.
//      - Protects Citation / Cross-Reference Fields (<w:fldChar>, <w:instrText>,
//        <w:fldSimple>) and Drawings (<w:drawing>) as non-destructive locked tokens.
//   2. Surgical In-Place <w:t> XML Patching:
//      - Clean Revised .docx: patches only affected <w:t> runs while keeping all
//        <w:rPr>, <w:pPr>, <w:tbl>, <w:drawing>, <w:fldChar>, and <m:oMath> intact.
//      - Word Track Changes .docx: emits genuine ECMA-376 <w:del>/<w:delText>
//        and <w:ins>/<w:t> revision tags with author & ISO timestamp +
//        <w:trackRevisions/> in word/settings.xml.
//   3. Direct-Authored Exports (.docx with native <m:oMath>, .md, .html, .txt,
//      Print-PDF) and Multi-Format Import (.docx, .pdf, .md, .tex, .txt).
// ============================================================================

(function (global) {
  "use strict";

  const W_NS = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
  const M_NS = "http://schemas.openxmlformats.org/officeDocument/2006/math";
  const R_NS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
  const A_NS = "http://schemas.openxmlformats.org/drawingml/2006/main";
  const XML_NS = "http://www.w3.org/XML/1998/namespace";

  // --------------------------------------------------------------------------
  // 1. XML & HTML Escaping Utilities
  // --------------------------------------------------------------------------
  function escapeXml(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&apos;");
  }

  function escapeHtml(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function localNameOf(node) {
    if (!node || node.nodeType !== 1) return "";
    return node.localName || (node.nodeName ? node.nodeName.replace(/^[^:]+:/, "") : "");
  }

  function isW(node, name) {
    return node && node.nodeType === 1 && localNameOf(node) === name &&
      (node.namespaceURI === W_NS || (node.nodeName && node.nodeName.startsWith("w:")));
  }

  function isM(node, name) {
    return node && node.nodeType === 1 && localNameOf(node) === name &&
      (node.namespaceURI === M_NS || (node.nodeName && node.nodeName.startsWith("m:")));
  }

  function getWAttr(el, attrName) {
    if (!el || !el.getAttribute) return null;
    return el.getAttributeNS(W_NS, attrName) ?? el.getAttribute(`w:${attrName}`) ?? el.getAttribute(attrName);
  }

  function getMAttr(el, attrName) {
    if (!el || !el.getAttribute) return null;
    return el.getAttributeNS(M_NS, attrName) ?? el.getAttribute(`m:${attrName}`) ?? el.getAttribute(attrName);
  }

  function directChild(el, checker) {
    if (!el) return null;
    for (let c = el.firstChild; c; c = c.nextSibling) {
      if (c.nodeType === 1 && checker(c)) return c;
    }
    return null;
  }

  function directChildren(el, checker) {
    const out = [];
    if (!el) return out;
    for (let c = el.firstChild; c; c = c.nextSibling) {
      if (c.nodeType === 1 && checker(c)) out.push(c);
    }
    return out;
  }

  function setPreserveSpace(node) {
    try {
      node.setAttributeNS(XML_NS, "xml:space", "preserve");
    } catch (_) {
      node.setAttribute("xml:space", "preserve");
    }
  }

  // --------------------------------------------------------------------------
  // 2. OMML (<m:oMath>) -> LaTeX Converter (Read-Only, Non-Destructive)
  // --------------------------------------------------------------------------
  const UNICODE_TO_LATEX = {
    "α": "\\alpha ", "β": "\\beta ", "γ": "\\gamma ", "δ": "\\delta ", "ε": "\\varepsilon ",
    "ϵ": "\\epsilon ", "ζ": "\\zeta ", "η": "\\eta ", "θ": "\\theta ", "ι": "\\iota ",
    "κ": "\\kappa ", "λ": "\\lambda ", "μ": "\\mu ", "ν": "\\nu ", "ξ": "\\xi ",
    "π": "\\pi ", "ρ": "\\rho ", "σ": "\\sigma ", "τ": "\\tau ", "υ": "\\upsilon ",
    "φ": "\\phi ", "ϕ": "\\varphi ", "χ": "\\chi ", "ψ": "\\psi ", "ω": "\\omega ",
    "Γ": "\\Gamma ", "Δ": "\\Delta ", "Θ": "\\Theta ", "Λ": "\\Lambda ", "Ξ": "\\Xi ",
    "Π": "\\Pi ", "Σ": "\\Sigma ", "Φ": "\\Phi ", "Ψ": "\\Psi ", "Ω": "\\Omega ",
    "±": "\\pm ", "∓": "\\mp ", "×": "\\times ", "·": "\\cdot ", "÷": "\\div ",
    "≈": "\\approx ", "≠": "\\neq ", "≤": "\\le ", "≥": "\\ge ", "≪": "\\ll ", "≫": "\\gg ",
    "∞": "\\infty ", "∂": "\\partial ", "∇": "\\nabla ", "∫": "\\int ", "∑": "\\sum ",
    "∏": "\\prod ", "→": "\\to ", "←": "\\leftarrow ", "↔": "\\leftrightarrow ",
    "⇒": "\\Rightarrow ", "⇔": "\\Leftrightarrow ", "∈": "\\in ", "∉": "\\notin ",
    "⊂": "\\subset ", "⊆": "\\subseteq ", "∪": "\\cup ", "∩": "\\cap ", "∀": "\\forall ",
    "∃": "\\exists ", "ℏ": "\\hbar ", "Å": "\\text{\\AA}", "°": "^{\\circ}", "⊥": "\\perp ",
    "∥": "\\parallel ", "†": "\\dagger ", "′": "'"
  };

  function textToLatex(txt) {
    let out = "";
    for (const ch of String(txt || "")) {
      if (UNICODE_TO_LATEX[ch]) out += UNICODE_TO_LATEX[ch];
      else if (ch === "%" || ch === "#" || ch === "&") out += "\\" + ch;
      else out += ch;
    }
    return out;
  }

  function ommlToLatex(node) {
    if (!node) return "";
    if (node.nodeType === 3) return textToLatex(node.nodeValue || "");
    if (node.nodeType !== 1) return "";

    const tag = localNameOf(node);
    const childrenLatex = (parent) => {
      let s = "";
      for (let c = parent.firstChild; c; c = c.nextSibling) {
        if (c.nodeType === 1) s += ommlToLatex(c);
      }
      return s;
    };

    switch (tag) {
      case "oMathPara":
      case "oMath":
      case "e":
      case "num":
      case "den":
      case "sup":
      case "sub":
      case "deg":
      case "fName":
      case "lim":
        return childrenLatex(node);

      case "r": {
        const tNodes = directChildren(node, c => localNameOf(c) === "t");
        const raw = tNodes.map(t => t.textContent || "").join("");
        const rPr = directChild(node, c => localNameOf(c) === "rPr");
        const nor = rPr && directChild(rPr, c => localNameOf(c) === "nor");
        if (nor && raw.trim()) return `\\text{${raw.replace(/([{}%#&_])/g, "\\$1")}}`;
        return textToLatex(raw);
      }

      case "t":
        return textToLatex(node.textContent || "");

      case "f": {
        const num = directChild(node, c => localNameOf(c) === "num");
        const den = directChild(node, c => localNameOf(c) === "den");
        return `\\frac{${ommlToLatex(num)}}{${ommlToLatex(den)}}`;
      }

      case "sSup": {
        const e = directChild(node, c => localNameOf(c) === "e");
        const sup = directChild(node, c => localNameOf(c) === "sup");
        return `{${ommlToLatex(e)}}^{${ommlToLatex(sup)}}`;
      }

      case "sSub": {
        const e = directChild(node, c => localNameOf(c) === "e");
        const sub = directChild(node, c => localNameOf(c) === "sub");
        return `{${ommlToLatex(e)}}_{${ommlToLatex(sub)}}`;
      }

      case "sSubSup": {
        const e = directChild(node, c => localNameOf(c) === "e");
        const sub = directChild(node, c => localNameOf(c) === "sub");
        const sup = directChild(node, c => localNameOf(c) === "sup");
        return `{${ommlToLatex(e)}}_{${ommlToLatex(sub)}}^{${ommlToLatex(sup)}}`;
      }

      case "sPre": {
        const e = directChild(node, c => localNameOf(c) === "e");
        const sub = directChild(node, c => localNameOf(c) === "sub");
        const sup = directChild(node, c => localNameOf(c) === "sup");
        return `{}_{${ommlToLatex(sub)}}^{${ommlToLatex(sup)}}{${ommlToLatex(e)}}`;
      }

      case "rad": {
        const deg = directChild(node, c => localNameOf(c) === "deg");
        const e = directChild(node, c => localNameOf(c) === "e");
        const degTxt = ommlToLatex(deg).trim();
        return degTxt ? `\\sqrt[${degTxt}]{${ommlToLatex(e)}}` : `\\sqrt{${ommlToLatex(e)}}`;
      }

      case "nary": {
        const pr = directChild(node, c => localNameOf(c) === "naryPr");
        const chrEl = pr && directChild(pr, c => localNameOf(c) === "chr");
        const chr = (chrEl && getMAttr(chrEl, "val")) || "∫";
        const opMap = { "∑": "\\sum", "∏": "\\prod", "∫": "\\int", "∬": "\\iint", "∮": "\\oint", "⋃": "\\bigcup", "⋂": "\\bigcap" };
        const op = opMap[chr] || textToLatex(chr) || "\\int";
        const sub = directChild(node, c => localNameOf(c) === "sub");
        const sup = directChild(node, c => localNameOf(c) === "sup");
        const e = directChild(node, c => localNameOf(c) === "e");
        const subL = ommlToLatex(sub).trim();
        const supL = ommlToLatex(sup).trim();
        return `${op}${subL ? `_{${subL}}` : ""}${supL ? `^{${supL}}` : ""} ${ommlToLatex(e)}`;
      }

      case "d": {
        const pr = directChild(node, c => localNameOf(c) === "dPr");
        const begEl = pr && directChild(pr, c => localNameOf(c) === "begChr");
        const endEl = pr && directChild(pr, c => localNameOf(c) === "endChr");
        const beg = (begEl && getMAttr(begEl, "val")) ?? "(";
        const end = (endEl && getMAttr(endEl, "val")) ?? ")";
        const escDelim = (d) => (!d ? "." : (d === "{" || d === "}" ? "\\" + d : d));
        const parts = directChildren(node, c => localNameOf(c) === "e").map(ommlToLatex);
        return `\\left${escDelim(beg)}${parts.join(", ")}\\right${escDelim(end)}`;
      }

      case "acc": {
        const pr = directChild(node, c => localNameOf(c) === "accPr");
        const chrEl = pr && directChild(pr, c => localNameOf(c) === "chr");
        const chr = (chrEl && getMAttr(chrEl, "val")) || "\u0302";
        const e = directChild(node, c => localNameOf(c) === "e");
        const inner = ommlToLatex(e);
        if (chr === "\u20D7" || chr === "→") return `\\vec{${inner}}`;
        if (chr === "\u0304" || chr === "¯") return `\\bar{${inner}}`;
        if (chr === "\u0303" || chr === "~") return `\\tilde{${inner}}`;
        if (chr === "\u0307") return `\\dot{${inner}}`;
        if (chr === "\u0308") return `\\ddot{${inner}}`;
        return `\\hat{${inner}}`;
      }

      case "bar": {
        const e = directChild(node, c => localNameOf(c) === "e");
        return `\\overline{${ommlToLatex(e)}}`;
      }

      case "func": {
        const fn = directChild(node, c => localNameOf(c) === "fName");
        const e = directChild(node, c => localNameOf(c) === "e");
        const fnName = ommlToLatex(fn).trim();
        return `\\operatorname{${fnName.replace(/^\\/, "")}}{${ommlToLatex(e)}}`;
      }

      case "limLow": {
        const e = directChild(node, c => localNameOf(c) === "e");
        const lim = directChild(node, c => localNameOf(c) === "lim");
        return `\\underset{${ommlToLatex(lim)}}{${ommlToLatex(e)}}`;
      }

      case "limUpp": {
        const e = directChild(node, c => localNameOf(c) === "e");
        const lim = directChild(node, c => localNameOf(c) === "lim");
        return `\\overset{${ommlToLatex(lim)}}{${ommlToLatex(e)}}`;
      }

      case "m": {
        const rows = directChildren(node, c => localNameOf(c) === "mr").map(mr =>
          directChildren(mr, c => localNameOf(c) === "e").map(ommlToLatex).join(" & ")
        );
        return `\\begin{matrix}${rows.join(" \\\\ ")}\\end{matrix}`;
      }

      case "eqArr": {
        const rows = directChildren(node, c => localNameOf(c) === "e").map(ommlToLatex);
        return `\\begin{aligned}${rows.join(" \\\\ ")}\\end{aligned}`;
      }

      case "box":
      case "groupChr":
      case "borderBox":
      case "phant":
        return childrenLatex(node);

      default:
        // Ignore property tags (*Pr)
        if (tag.endsWith("Pr")) return "";
        return childrenLatex(node);
    }
  }

  function renderLatexToHtml(latex, displayMode) {
    const clean = String(latex || "").trim();
    if (!clean) return `<span class="ews-math-fallback">Equation</span>`;
    if (global.katex && typeof global.katex.renderToString === "function") {
      try {
        return global.katex.renderToString(clean, {
          displayMode: !!displayMode,
          throwOnError: false,
          strict: false
        });
      } catch (_) {}
    }
    return `<code class="ews-math-fallback">${escapeHtml(clean)}</code>`;
  }

  // --------------------------------------------------------------------------
  // 3. LaTeX -> Native Word OMML (<m:oMath>) Converter (for Direct .docx Export)
  // --------------------------------------------------------------------------
  const LATEX_SYMBOLS = {
    alpha: "α", beta: "β", gamma: "γ", delta: "δ", epsilon: "ϵ", varepsilon: "ε",
    zeta: "ζ", eta: "η", theta: "θ", vartheta: "ϑ", iota: "ι", kappa: "κ",
    lambda: "λ", mu: "μ", nu: "ν", xi: "ξ", pi: "π", rho: "ρ", sigma: "σ",
    tau: "τ", upsilon: "υ", phi: "ϕ", varphi: "φ", chi: "χ", psi: "ψ", omega: "ω",
    Gamma: "Γ", Delta: "Δ", Theta: "Θ", Lambda: "Λ", Xi: "Ξ", Pi: "Π",
    Sigma: "Σ", Phi: "Φ", Psi: "Ψ", Omega: "Ω",
    pm: "±", mp: "∓", times: "×", cdot: "·", div: "÷", approx: "≈", neq: "≠", ne: "≠",
    le: "≤", leq: "≤", ge: "≥", geq: "≥", ll: "≪", gg: "≫", infty: "∞",
    partial: "∂", nabla: "∇", int: "∫", sum: "∑", prod: "∏", to: "→",
    rightarrow: "→", leftarrow: "←", leftrightarrow: "↔", Rightarrow: "⇒",
    Leftrightarrow: "⇔", in: "∈", notin: "∉", subset: "⊂", subseteq: "⊆",
    forall: "∀", exists: "∃", hbar: "ℏ", perp: "⊥", parallel: "∥",
    dagger: "†", circ: "°", AA: "Å", quad: " ", qquad: "  ", ",": " ", ";": " ", " ": " "
  };

  function mRunXml(text, normalText) {
    const t = String(text || "");
    if (!t) return "";
    const rPr = normalText ? `<m:rPr><m:nor/></m:rPr>` : "";
    return `<m:r>${rPr}<m:t xml:space="preserve">${escapeXml(t)}</m:t></m:r>`;
  }

  function readLatexGroup(src, idx) {
    while (idx < src.length && src[idx] === " ") idx++;
    if (idx >= src.length) return { content: "", next: idx };
    if (src[idx] === "{") {
      let depth = 0, i = idx;
      for (; i < src.length; i++) {
        if (src[i] === "\\") { i++; continue; }
        if (src[i] === "{") depth++;
        else if (src[i] === "}") {
          depth--;
          if (depth === 0) return { content: src.slice(idx + 1, i), next: i + 1 };
        }
      }
      return { content: src.slice(idx + 1), next: src.length };
    }
    if (src[idx] === "\\") {
      const m = src.slice(idx).match(/^\\(?:[A-Za-z]+|.)/);
      const tok = m ? m[0] : src[idx];
      return { content: tok, next: idx + tok.length };
    }
    return { content: src[idx], next: idx + 1 };
  }

  function latexBodyToOmml(latex) {
    const src = String(latex || "").trim();
    const tokens = [];
    let i = 0;

    while (i < src.length) {
      const ch = src[i];
      if (ch === "{") {
        const g = readLatexGroup(src, i);
        tokens.push({ xml: latexBodyToOmml(g.content) });
        i = g.next;
        continue;
      }
      if (ch === "^" || ch === "_") {
        const base = tokens.length ? tokens.pop().xml : mRunXml("");
        let subXml = null, supXml = null;
        while (i < src.length && (src[i] === "^" || src[i] === "_")) {
          const kind = src[i];
          const g = readLatexGroup(src, i + 1);
          const inner = latexBodyToOmml(g.content);
          if (kind === "_") subXml = inner;
          else supXml = inner;
          i = g.next;
        }
        if (subXml !== null && supXml !== null) {
          tokens.push({ xml: `<m:sSubSup><m:e>${base}</m:e><m:sub>${subXml}</m:sub><m:sup>${supXml}</m:sup></m:sSubSup>` });
        } else if (subXml !== null) {
          tokens.push({ xml: `<m:sSub><m:e>${base}</m:e><m:sub>${subXml}</m:sub></m:sSub>` });
        } else {
          tokens.push({ xml: `<m:sSup><m:e>${base}</m:e><m:sup>${supXml}</m:sup></m:sSup>` });
        }
        continue;
      }
      if (ch === "\\") {
        const m = src.slice(i).match(/^\\([A-Za-z]+|[^A-Za-z])/);
        const cmd = m ? m[1] : "";
        i += m ? m[0].length : 1;
        if (cmd === "frac" || cmd === "dfrac" || cmd === "tfrac") {
          const g1 = readLatexGroup(src, i);
          const g2 = readLatexGroup(src, g1.next);
          i = g2.next;
          tokens.push({ xml: `<m:f><m:num>${latexBodyToOmml(g1.content)}</m:num><m:den>${latexBodyToOmml(g2.content)}</m:den></m:f>` });
        } else if (cmd === "sqrt") {
          let degXml = "";
          if (src[i] === "[") {
            const close = src.indexOf("]", i);
            if (close > i) {
              degXml = `<m:deg>${latexBodyToOmml(src.slice(i + 1, close))}</m:deg>`;
              i = close + 1;
            }
          }
          const g = readLatexGroup(src, i);
          i = g.next;
          tokens.push({ xml: `<m:rad>${degXml}<m:e>${latexBodyToOmml(g.content)}</m:e></m:rad>` });
        } else if (cmd === "text" || cmd === "mathrm" || cmd === "textrm" || cmd === "mathbf") {
          const g = readLatexGroup(src, i);
          i = g.next;
          const cleanTxt = g.content.replace(/\\AA\b/g, "Å").replace(/\\ /g, " ");
          tokens.push({ xml: mRunXml(cleanTxt, true) });
        } else if (cmd === "vec" || cmd === "hat" || cmd === "bar" || cmd === "tilde" || cmd === "dot") {
          const g = readLatexGroup(src, i);
          i = g.next;
          const accChr = cmd === "vec" ? "\u20D7" : (cmd === "bar" ? "\u0304" : (cmd === "tilde" ? "\u0303" : (cmd === "dot" ? "\u0307" : "\u0302")));
          tokens.push({ xml: `<m:acc><m:accPr><m:chr m:val="${accChr}"/></m:accPr><m:e>${latexBodyToOmml(g.content)}</m:e></m:acc>` });
        } else if (cmd === "left" || cmd === "right") {
          // Consume delimiter character cleanly
          if (i < src.length) {
            const dch = src[i] === "\\" ? (src.slice(i, i + 2)) : src[i];
            i += dch.length;
            if (dch !== ".") tokens.push({ xml: mRunXml(dch.replace(/^\\/, "")) });
          }
        } else if (LATEX_SYMBOLS[cmd] !== undefined) {
          tokens.push({ xml: mRunXml(LATEX_SYMBOLS[cmd]) });
        } else {
          tokens.push({ xml: mRunXml(cmd, true) });
        }
        continue;
      }
      // Plain run character(s) — keep single char so immediate ^/_ attaches cleanly!
      tokens.push({ xml: mRunXml(ch) });
      i++;
    }
    return tokens.map(t => t.xml).join("");
  }

  function latexToOmmlXml(latex, isDisplay) {
    const body = latexBodyToOmml(latex);
    const oMath = `<m:oMath>${body}</m:oMath>`;
    return isDisplay ? `<m:oMathPara>${oMath}</m:oMathPara>` : oMath;
  }

  // --------------------------------------------------------------------------
  // 4. Lossless .docx Parser (Keeps Original Archive & XML 100% Intact)
  // --------------------------------------------------------------------------
  function parseRunStyle(rNode) {
    const rPr = directChild(rNode, c => isW(c, "rPr"));
    if (!rPr) return {};
    const style = {};
    const bEl = directChild(rPr, c => isW(c, "b"));
    if (bEl && getWAttr(bEl, "val") !== "0" && getWAttr(bEl, "val") !== "false") style.bold = true;
    const iEl = directChild(rPr, c => isW(c, "i"));
    if (iEl && getWAttr(iEl, "val") !== "0" && getWAttr(iEl, "val") !== "false") style.italic = true;
    const uEl = directChild(rPr, c => isW(c, "u"));
    if (uEl && getWAttr(uEl, "val") !== "none") style.underline = true;
    const sEl = directChild(rPr, c => isW(c, "strike"));
    if (sEl && getWAttr(sEl, "val") !== "0" && getWAttr(sEl, "val") !== "false") style.strike = true;
    const vaEl = directChild(rPr, c => isW(c, "vertAlign"));
    if (vaEl) {
      const v = getWAttr(vaEl, "val");
      if (v === "subscript" || v === "superscript") style.vertAlign = v;
    }
    const colorEl = directChild(rPr, c => isW(c, "color"));
    if (colorEl) {
      const cv = getWAttr(colorEl, "val");
      if (cv && cv !== "auto" && /^[0-9A-Fa-f]{6}$/.test(cv)) style.color = `#${cv}`;
    }
    const hlEl = directChild(rPr, c => isW(c, "highlight"));
    if (hlEl) {
      const hv = getWAttr(hlEl, "val");
      if (hv && hv !== "none") style.highlight = hv;
    }
    const szEl = directChild(rPr, c => isW(c, "sz"));
    if (szEl) {
      const halfPt = parseInt(getWAttr(szEl, "val"), 10);
      if (!isNaN(halfPt) && halfPt > 0) style.fontSizePt = halfPt / 2;
    }
    return style;
  }

  function detectHeadingLevel(pNode) {
    const pPr = directChild(pNode, c => isW(c, "pPr"));
    if (!pPr) return { headingLevel: 0, isList: false, align: "" };
    const pStyle = directChild(pPr, c => isW(c, "pStyle"));
    const styleVal = (pStyle && getWAttr(pStyle, "val")) || "";
    let headingLevel = 0;
    if (/^Title$/i.test(styleVal)) headingLevel = 1;
    else {
      const hm = styleVal.match(/^(?:Heading|TOC|Header)\s*([1-4])$/i) || styleVal.match(/^Heading([1-4])$/i);
      if (hm) headingLevel = parseInt(hm[1], 10);
    }
    const isList = !!directChild(pPr, c => isW(c, "numPr"));
    const jc = directChild(pPr, c => isW(c, "jc"));
    const align = (jc && getWAttr(jc, "val")) || "";
    return { headingLevel, isList, align, styleName: styleVal };
  }

  /**
   * Walks a <w:p> deterministically so BOTH the reader (loadDocxArchive)
   * AND the XML patcher (Clean / Track Changes) visit the exact same runs
   * at the exact same character offsets!
   */
  function indexParagraphElements(pNode, mediaMap) {
    const segments = [];       // visual & editable segments in order
    const editableRuns = [];   // exact { start, end, tNode, rNode, parentNode, text }
    const protectedTokens = {}; // tokenStr -> { kind, token, display, latex, isDisplay, imgSrc }
    let text = "";
    let eqIdx = 0, fldIdx = 0, figIdx = 0;

    // Field code state machine for <w:fldChar begin | separate | end>
    let fldDepth = 0;
    let fldPhase = ""; // "instr" | "result"
    let fldInstrBuf = "";
    let fldResultBuf = "";

    function flushFieldToken() {
      const token = `⟪FLD:${fldIdx++}⟫`;
      const disp = fldResultBuf.trim() || "[Field]";
      protectedTokens[token] = {
        kind: "field",
        token,
        display: disp,
        instr: fldInstrBuf.trim()
      };
      const start = text.length;
      text += token;
      segments.push({ type: "field", token, start, end: text.length, display: disp, instr: fldInstrBuf.trim() });
      fldInstrBuf = "";
      fldResultBuf = "";
      fldPhase = "";
    }

    function walkContainer(container) {
      for (let node = container.firstChild; node; node = node.nextSibling) {
        if (node.nodeType !== 1) continue;
        const ln = localNameOf(node);

        // Skip deleted revisions if source docx already had Track Changes
        if (isW(node, "del") || isW(node, "pPr") || isW(node, "bookmarkStart") || isW(node, "bookmarkEnd") || isW(node, "proofErr")) {
          continue;
        }

        // Recurse into hyperlinks, inserted revisions, smart tags, or inline SDT content
        if (isW(node, "hyperlink") || isW(node, "ins") || isW(node, "smartTag")) {
          walkContainer(node);
          continue;
        }
        if (isW(node, "sdt")) {
          const sdtContent = directChild(node, c => isW(c, "sdtContent"));
          if (sdtContent) walkContainer(sdtContent);
          continue;
        }

        // Native Word OMML Equation (<m:oMath> or <m:oMathPara>) — LOCKED UNTOUCHED
        if (isM(node, "oMath") || isM(node, "oMathPara")) {
          const isDisplay = isM(node, "oMathPara");
          const latex = ommlToLatex(node).trim();
          const rawText = (node.textContent || "").trim();
          const token = `⟪EQ:${eqIdx++}⟫`;
          protectedTokens[token] = { kind: "omml", token, latex, isDisplay, rawText };
          const start = text.length;
          text += token;
          segments.push({ type: "omml", token, start, end: text.length, latex, isDisplay, rawText });
          continue;
        }

        // Simple Citation / Cross-Ref Field (<w:fldSimple>) — LOCKED UNTOUCHED
        if (isW(node, "fldSimple")) {
          const disp = (node.textContent || "").trim() || "[Ref]";
          const instr = getWAttr(node, "instr") || "";
          const token = `⟪FLD:${fldIdx++}⟫`;
          protectedTokens[token] = { kind: "field", token, display: disp, instr };
          const start = text.length;
          text += token;
          segments.push({ type: "field", token, start, end: text.length, display: disp, instr });
          continue;
        }

        // Run (<w:r>)
        if (isW(node, "r")) {
          // Check for complex field boundaries (<w:fldChar>)
          const fldChar = directChild(node, c => isW(c, "fldChar"));
          if (fldChar) {
            const fType = getWAttr(fldChar, "fldCharType");
            if (fType === "begin") {
              if (fldDepth === 0) { fldPhase = "instr"; fldInstrBuf = ""; fldResultBuf = ""; }
              fldDepth++;
            } else if (fType === "separate") {
              if (fldDepth === 1) fldPhase = "result";
            } else if (fType === "end") {
              fldDepth = Math.max(0, fldDepth - 1);
              if (fldDepth === 0) flushFieldToken();
            }
            continue;
          }

          // Inside a complex field? Capture cleanly without marking editable!
          if (fldDepth > 0) {
            const instrEl = directChild(node, c => isW(c, "instrText"));
            if (instrEl) fldInstrBuf += instrEl.textContent || "";
            if (fldPhase === "result") {
              directChildren(node, c => isW(c, "t")).forEach(t => { fldResultBuf += t.textContent || ""; });
            }
            continue;
          }

          const runStyle = parseRunStyle(node);

          // Check for Drawings / Images / Objects (<w:drawing>, <w:pict>, <w:object>) — LOCKED UNTOUCHED
          const hasDrawing = directChild(node, c => isW(c, "drawing") || isW(c, "pict") || isW(c, "object"));
          if (hasDrawing) {
            let imgSrc = null;
            try {
              const blips = node.getElementsByTagNameNS(A_NS, "blip");
              if (blips && blips.length) {
                const rid = blips[0].getAttributeNS(R_NS, "embed") || blips[0].getAttribute("r:embed");
                if (rid && mediaMap && mediaMap[rid]) imgSrc = mediaMap[rid];
              }
            } catch (_) {}
            const token = `⟪FIG:${figIdx++}⟫`;
            protectedTokens[token] = { kind: "figure", token, imgSrc, display: imgSrc ? "Embedded Figure" : "Word Drawing" };
            const start = text.length;
            text += token;
            segments.push({ type: "figure", token, start, end: text.length, imgSrc });
          }

          // Editable text nodes (<w:t>) inside this run
          for (let rc = node.firstChild; rc; rc = rc.nextSibling) {
            if (rc.nodeType !== 1) continue;
            if (isW(rc, "t")) {
              const tVal = rc.textContent || "";
              if (!tVal.length) continue;
              const start = text.length;
              text += tVal;
              const end = text.length;
              editableRuns.push({ start, end, tNode: rc, rNode: node, parentNode: node.parentNode, text: tVal });
              segments.push({ type: "text", start, end, text: tVal, style: runStyle });
            } else if (isW(rc, "tab")) {
              const start = text.length;
              text += "\t";
              segments.push({ type: "tab", start, end: text.length, text: "\t", style: runStyle });
            } else if (isW(rc, "br") || isW(rc, "cr")) {
              const start = text.length;
              text += "\n";
              segments.push({ type: "br", start, end: text.length, text: "\n", style: runStyle });
            }
          }
          continue;
        }

        // Ignore footnotes/comment markers gracefully
        if (ln === "commentRangeStart" || ln === "commentRangeEnd") continue;
      }
    }

    walkContainer(pNode);
    if (fldDepth > 0) flushFieldToken();

    return { text, segments, editableRuns, protectedTokens };
  }

  async function loadDocxArchive(arrayBuffer, filename) {
    if (!global.JSZip) throw new Error("JSZip library is not loaded.");
    const zip = await global.JSZip.loadAsync(arrayBuffer);
    const docEntry = zip.file("word/document.xml");
    if (!docEntry) throw new Error("Invalid .docx file: missing word/document.xml.");

    const originalDocumentXml = await docEntry.async("string");
    const parser = new DOMParser();
    const xmlDoc = parser.parseFromString(originalDocumentXml, "application/xml");
    const parseErr = xmlDoc.getElementsByTagName("parsererror");
    if (parseErr && parseErr.length) {
      throw new Error("Could not parse word/document.xml: malformed XML.");
    }

    // Build mediaMap from word/_rels/document.xml.rels
    const mediaMap = {};
    const relsEntry = zip.file("word/_rels/document.xml.rels");
    if (relsEntry) {
      try {
        const relsXml = await relsEntry.async("string");
        const relsDoc = parser.parseFromString(relsXml, "application/xml");
        const rels = relsDoc.getElementsByTagName("Relationship");
        for (let i = 0; i < rels.length; i++) {
          const rId = rels[i].getAttribute("Id");
          const target = rels[i].getAttribute("Target") || "";
          const normPath = target.startsWith("/") ? target.slice(1) : `word/${target.replace(/^\.\//, "")}`;
          if (/\.(png|jpe?g|gif|webp|svg|bmp)$/i.test(normPath)) {
            const mediaFile = zip.file(normPath);
            if (mediaFile) {
              const ext = normPath.split(".").pop().toLowerCase();
              const mime = ext === "png" ? "image/png" : (ext === "svg" ? "image/svg+xml" : (ext === "gif" ? "image/gif" : "image/jpeg"));
              const b64 = await mediaFile.async("base64");
              mediaMap[rId] = `data:${mime};base64,${b64}`;
            }
          }
        }
      } catch (_) {}
    }

    // Map every <w:p> in document order to a stable pIndex (used for exact surgical XML patching!)
    const allP = Array.from(xmlDoc.getElementsByTagNameNS(W_NS, "p"));
    const pToIndex = new Map(allP.map((el, i) => [el, i]));

    const blocks = [];
    const structure = [];
    let tableCount = 0, eqCount = 0, figCount = 0, citeCount = 0;
    let currentSection = "";

    function registerParagraph(pNode, meta) {
      const pIndex = pToIndex.get(pNode);
      if (pIndex === undefined) return null;
      const pInfo = detectHeadingLevel(pNode);
      const indexed = indexParagraphElements(pNode, mediaMap);
      if (pInfo.headingLevel > 0 && indexed.text.trim()) {
        currentSection = indexed.text.trim();
      }
      const blockId = `docx_p_${pIndex}`;
      Object.values(indexed.protectedTokens).forEach(tok => {
        if (tok.kind === "omml") eqCount++;
        else if (tok.kind === "figure") figCount++;
        else if (tok.kind === "field") citeCount++;
      });

      const block = {
        id: blockId,
        pIndex,
        text: indexed.text,
        originalText: indexed.text,
        segments: indexed.segments,
        protectedTokens: indexed.protectedTokens,
        headingLevel: pInfo.headingLevel,
        isHeading: pInfo.headingLevel > 0,
        isList: pInfo.isList,
        align: pInfo.align,
        styleName: pInfo.styleName || "",
        sectionHeading: currentSection,
        inTable: !!(meta && meta.inTable),
        tableId: (meta && meta.tableId) || null,
        dirty: false
      };
      blocks.push(block);
      return blockId;
    }

    const body = xmlDoc.getElementsByTagNameNS(W_NS, "body")[0];
    if (body) {
      for (let child = body.firstChild; child; child = child.nextSibling) {
        if (child.nodeType !== 1) continue;
        if (isW(child, "p")) {
          const bid = registerParagraph(child, { inTable: false });
          if (bid) structure.push({ kind: "paragraph", blockId: bid });
        } else if (isW(child, "tbl")) {
          const tableId = `tbl_${tableCount++}`;
          const rows = [];
          const trList = directChildren(child, c => isW(c, "tr"));
          for (const tr of trList) {
            const rowCells = [];
            const tcList = directChildren(tr, c => isW(c, "tc"));
            for (const tc of tcList) {
              const cellBlockIds = [];
              const cellPs = directChildren(tc, c => isW(c, "p"));
              for (const cp of cellPs) {
                const bid = registerParagraph(cp, { inTable: true, tableId });
                if (bid) cellBlockIds.push(bid);
              }
              rowCells.push(cellBlockIds);
            }
            rows.push(rowCells);
          }
          structure.push({ kind: "table", tableId, rows });
        } else if (isW(child, "sdt")) {
          const sdtContent = directChild(child, c => isW(c, "sdtContent"));
          if (sdtContent) {
            directChildren(sdtContent, c => isW(c, "p")).forEach(sp => {
              const bid = registerParagraph(sp, { inTable: false });
              if (bid) structure.push({ kind: "paragraph", blockId: bid });
            });
          }
        }
      }
    }

    return {
      mode: "docx",
      filename: filename || "document.docx",
      zip,
      originalDocumentXml,
      mediaMap,
      blocks,
      structure,
      stats: {
        paragraphs: blocks.length,
        tables: tableCount,
        equations: eqCount,
        figures: figCount,
        citations: citeCount
      }
    };
  }

  // --------------------------------------------------------------------------
  // 5. Minimal Token-Safe Diff Engine (for Surgical XML Patching)
  // --------------------------------------------------------------------------
  /**
   * Computes non-overlapping edit ops [{ start, end, deleted, inserted }]
   * between originalText and revisedText while strictly anchoring every
   * protected sentinel (⟪EQ:n⟫, ⟪FLD:n⟫, ⟪FIG:n⟫) so locked XML nodes are
   * NEVER deleted, moved, or corrupted.
   */
  function tokenizeForDiff(str) {
    // Splits into atomic tokens: locked sentinels, words, whitespace, or single punctuation
    const re = /⟪(?:EQ|FLD|FIG|MATH):\d+⟫|[A-Za-z0-9'’\-]+|\s+|[^\sA-Za-z0-9]/g;
    const out = [];
    let m;
    while ((m = re.exec(str)) !== null) {
      out.push({ text: m[0], start: m.index, end: m.index + m[0].length, locked: m[0].startsWith("⟪") });
    }
    return out;
  }

  function computeMinimalDiffOps(origStr, newStr) {
    if (origStr === newStr) return [];
    const A = tokenizeForDiff(origStr);
    const B = tokenizeForDiff(newStr);

    // Strip common prefix & suffix tokens first for O(1) fast path on typical edits
    let p = 0;
    while (p < A.length && p < B.length && A[p].text === B[p].text) p++;
    let s = 0;
    while (s < (A.length - p) && s < (B.length - p) && A[A.length - 1 - s].text === B[B.length - 1 - s].text) s++;

    const midA = A.slice(p, A.length - s);
    const midB = B.slice(p, B.length - s);

    // LCS over middle window (bounded to keep O(n*m) instant)
    const m = midA.length, n = midB.length;
    const rawOps = [];
    if (m * n <= 160000) {
      const dp = Array.from({ length: m + 1 }, () => new Uint16Array(n + 1));
      for (let i = m - 1; i >= 0; i--) {
        for (let j = n - 1; j >= 0; j--) {
          if (midA[i].text === midB[j].text) dp[i][j] = dp[i + 1][j + 1] + 1;
          else dp[i][j] = dp[i + 1][j] >= dp[i][j + 1] ? dp[i + 1][j] : dp[i][j + 1];
        }
      }
      let i = 0, j = 0;
      while (i < m || j < n) {
        if (i < m && j < n && midA[i].text === midB[j].text) {
          i++; j++;
        } else {
          // Collect contiguous changed block up to next LCS anchor
          const aStartIdx = i, bStartIdx = j;
          while ((i < m || j < n) && !(i < m && j < n && midA[i].text === midB[j].text)) {
            if (i < m && (j >= n || dp[i + 1][j] >= dp[i][j + 1])) i++;
            else j++;
          }
          const delTokens = midA.slice(aStartIdx, i);
          const insTokens = midB.slice(bStartIdx, j);
          // Safety guardrail: NEVER allow a diff op to touch a locked token!
          if (delTokens.some(t => t.locked)) continue;
          const charStart = delTokens.length
            ? delTokens[0].start
            : (aStartIdx > 0 ? midA[aStartIdx - 1].end : (p > 0 ? A[p - 1].end : 0));
          const charEnd = delTokens.length
            ? delTokens[delTokens.length - 1].end
            : charStart;
          const deleted = delTokens.map(t => t.text).join("");
          const inserted = insTokens.filter(t => !t.locked).map(t => t.text).join("");
          if (deleted !== inserted) {
            rawOps.push({ start: charStart, end: charEnd, deleted, inserted });
          }
        }
      }
    } else if (!midA.some(t => t.locked)) {
      const charStart = midA.length ? midA[0].start : (p > 0 ? A[p - 1].end : 0);
      const charEnd = midA.length ? midA[midA.length - 1].end : charStart;
      rawOps.push({
        start: charStart,
        end: charEnd,
        deleted: midA.map(t => t.text).join(""),
        inserted: midB.filter(t => !t.locked).map(t => t.text).join("")
      });
    }

    // Trim ONLY identical leading/trailing whitespace so Track Changes shows
    // clean whole-word <w:del>an</w:del><w:ins>a</w:ins> rather than mid-word fragments
    return rawOps.map(op => {
      let d = op.deleted, ins = op.inserted, st = op.start, en = op.end;
      while (d.length && ins.length && d[0] === ins[0] && /\s/.test(d[0])) {
        d = d.slice(1); ins = ins.slice(1); st++;
      }
      while (d.length && ins.length && d[d.length - 1] === ins[ins.length - 1] && /\s/.test(d[d.length - 1])) {
        d = d.slice(0, -1); ins = ins.slice(0, -1); en--;
      }
      return { start: st, end: en, deleted: d, inserted: ins };
    }).filter(op => op.deleted.length > 0 || op.inserted.length > 0);
  }

  // --------------------------------------------------------------------------
  // 6. Surgical XML Patchers (Clean Revised .docx + Native Track Changes .docx)
  // --------------------------------------------------------------------------
  function cloneRunWithText(xmlDoc, templateRun, textContent, isDelText) {
    const newR = xmlDoc.createElementNS(W_NS, "w:r");
    if (templateRun) {
      const origRPr = directChild(templateRun, c => isW(c, "rPr"));
      if (origRPr) newR.appendChild(origRPr.cloneNode(true));
    }
    const tEl = xmlDoc.createElementNS(W_NS, isDelText ? "w:delText" : "w:t");
    setPreserveSpace(tEl);
    tEl.textContent = textContent;
    newR.appendChild(tEl);
    return newR;
  }

  function applyCleanOpsToParagraph(xmlDoc, pNode, ops, mediaMap) {
    if (!ops || !ops.length) return;
    // Apply from right to left so character offsets never invalidate earlier ops!
    const sorted = [...ops].sort((a, b) => b.start - a.start);
    for (const op of sorted) {
      const { editableRuns } = indexParagraphElements(pNode, mediaMap);
      if (!editableRuns.length) {
        if (op.inserted) {
          const r = cloneRunWithText(xmlDoc, null, op.inserted, false);
          pNode.appendChild(r);
        }
        continue;
      }

      if (op.start === op.end) {
        // Pure insertion: find run containing or immediately preceding op.start
        let target = editableRuns.find(r => op.start >= r.start && op.start <= r.end);
        if (!target) {
          target = [...editableRuns].reverse().find(r => r.end <= op.start) || editableRuns[0];
        }
        const rel = Math.max(0, Math.min(target.text.length, op.start - target.start));
        target.tNode.textContent = target.text.slice(0, rel) + op.inserted + target.text.slice(rel);
        setPreserveSpace(target.tNode);
        continue;
      }

      // Replacement or deletion spanning [op.start, op.end)
      const overlapping = editableRuns.filter(r => r.end > op.start && r.start < op.end);
      if (!overlapping.length) continue;

      if (overlapping.length === 1) {
        const r = overlapping[0];
        const sRel = Math.max(0, op.start - r.start);
        const eRel = Math.min(r.text.length, op.end - r.start);
        r.tNode.textContent = r.text.slice(0, sRel) + op.inserted + r.text.slice(eRel);
        setPreserveSpace(r.tNode);
      } else {
        const first = overlapping[0];
        const last = overlapping[overlapping.length - 1];
        const prefix = first.text.slice(0, Math.max(0, op.start - first.start));
        const suffix = last.text.slice(Math.min(last.text.length, op.end - last.start));
        first.tNode.textContent = prefix + op.inserted;
        setPreserveSpace(first.tNode);
        for (let k = 1; k < overlapping.length - 1; k++) {
          overlapping[k].tNode.textContent = "";
        }
        last.tNode.textContent = suffix;
        setPreserveSpace(last.tNode);
      }
    }
  }

  function applyTrackChangesOpsToParagraph(xmlDoc, pNode, ops, mediaMap, revState) {
    if (!ops || !ops.length) return;
    const sorted = [...ops].sort((a, b) => b.start - a.start);
    const author = revState.author || "English Writing Studio";
    const isoDate = revState.date || new Date().toISOString().replace(/\.\d{3}Z$/, "Z");

    for (const op of sorted) {
      const { editableRuns } = indexParagraphElements(pNode, mediaMap);
      if (!editableRuns.length) {
        if (op.inserted) {
          const insEl = xmlDoc.createElementNS(W_NS, "w:ins");
          insEl.setAttributeNS(W_NS, "w:id", String(revState.nextId++));
          insEl.setAttributeNS(W_NS, "w:author", author);
          insEl.setAttributeNS(W_NS, "w:date", isoDate);
          insEl.appendChild(cloneRunWithText(xmlDoc, null, op.inserted, false));
          pNode.appendChild(insEl);
        }
        continue;
      }

      // Pure insertion (<w:ins> only)
      if (op.start === op.end) {
        let target = editableRuns.find(r => op.start >= r.start && op.start <= r.end);
        if (!target) target = [...editableRuns].reverse().find(r => r.end <= op.start) || editableRuns[0];
        const rel = Math.max(0, Math.min(target.text.length, op.start - target.start));
        const beforeTxt = target.text.slice(0, rel);
        const afterTxt = target.text.slice(rel);
        const parent = target.rNode.parentNode;

        const insEl = xmlDoc.createElementNS(W_NS, "w:ins");
        insEl.setAttributeNS(W_NS, "w:id", String(revState.nextId++));
        insEl.setAttributeNS(W_NS, "w:author", author);
        insEl.setAttributeNS(W_NS, "w:date", isoDate);
        insEl.appendChild(cloneRunWithText(xmlDoc, target.rNode, op.inserted, false));

        if (beforeTxt && afterTxt) {
          target.tNode.textContent = beforeTxt;
          setPreserveSpace(target.tNode);
          const afterRun = cloneRunWithText(xmlDoc, target.rNode, afterTxt, false);
          parent.insertBefore(insEl, target.rNode.nextSibling);
          parent.insertBefore(afterRun, insEl.nextSibling);
        } else if (!beforeTxt) {
          parent.insertBefore(insEl, target.rNode);
        } else {
          parent.insertBefore(insEl, target.rNode.nextSibling);
        }
        continue;
      }

      // Replacement or Deletion (<w:del> + optional <w:ins>)
      const overlapping = editableRuns.filter(r => r.end > op.start && r.start < op.end);
      if (!overlapping.length) continue;

      const first = overlapping[0];
      const last = overlapping[overlapping.length - 1];
      const parent = first.rNode.parentNode;

      const prefixTxt = first.text.slice(0, Math.max(0, op.start - first.start));
      const suffixTxt = last.text.slice(Math.min(last.text.length, op.end - last.start));

      // Build <w:del> preserving per-run <w:rPr> for every deleted run fragment!
      const delEl = xmlDoc.createElementNS(W_NS, "w:del");
      delEl.setAttributeNS(W_NS, "w:id", String(revState.nextId++));
      delEl.setAttributeNS(W_NS, "w:author", author);
      delEl.setAttributeNS(W_NS, "w:date", isoDate);

      overlapping.forEach(r => {
        const sRel = Math.max(0, op.start - r.start);
        const eRel = Math.min(r.text.length, op.end - r.start);
        const delSlice = r.text.slice(sRel, eRel);
        if (delSlice) {
          delEl.appendChild(cloneRunWithText(xmlDoc, r.rNode, delSlice, true));
        }
      });

      // Build optional <w:ins> inheriting <w:rPr> from first affected run
      let insEl = null;
      if (op.inserted) {
        insEl = xmlDoc.createElementNS(W_NS, "w:ins");
        insEl.setAttributeNS(W_NS, "w:id", String(revState.nextId++));
        insEl.setAttributeNS(W_NS, "w:author", author);
        insEl.setAttributeNS(W_NS, "w:date", isoDate);
        insEl.appendChild(cloneRunWithText(xmlDoc, first.rNode, op.inserted, false));
      }

      // Anchor point right after `first.rNode` (or replacing `first.rNode` if no prefix)
      let insertRef = first.rNode.nextSibling;

      if (overlapping.length === 1) {
        if (prefixTxt) {
          first.tNode.textContent = prefixTxt;
          setPreserveSpace(first.tNode);
          parent.insertBefore(delEl, insertRef);
          if (insEl) parent.insertBefore(insEl, insertRef);
          if (suffixTxt) {
            const sufRun = cloneRunWithText(xmlDoc, first.rNode, suffixTxt, false);
            parent.insertBefore(sufRun, insertRef);
          }
        } else {
          parent.insertBefore(delEl, first.rNode);
          if (insEl) parent.insertBefore(insEl, first.rNode);
          if (suffixTxt) {
            first.tNode.textContent = suffixTxt;
            setPreserveSpace(first.tNode);
          } else {
            // Only remove the original run if it contains no drawing/protected child
            const hasSpecial = directChild(first.rNode, c => isW(c, "drawing") || isW(c, "pict") || isW(c, "object"));
            if (!hasSpecial) parent.removeChild(first.rNode);
            else first.tNode.textContent = "";
          }
        }
      } else {
        // Multi-run span
        if (prefixTxt) {
          first.tNode.textContent = prefixTxt;
          setPreserveSpace(first.tNode);
          parent.insertBefore(delEl, insertRef);
          if (insEl) parent.insertBefore(insEl, insertRef);
        } else {
          parent.insertBefore(delEl, first.rNode);
          if (insEl) parent.insertBefore(insEl, first.rNode);
          first.tNode.textContent = "";
        }
        for (let k = 1; k < overlapping.length - 1; k++) {
          overlapping[k].tNode.textContent = "";
        }
        if (suffixTxt) {
          last.tNode.textContent = suffixTxt;
          setPreserveSpace(last.tNode);
        } else {
          last.tNode.textContent = "";
        }
      }
    }
  }

  function ensureTrackRevisionsSettingsXml(existingXml) {
    if (existingXml && /<w:trackRevisions\b/i.test(existingXml)) return existingXml;
    if (existingXml && /<\/w:settings>/i.test(existingXml)) {
      return existingXml.replace(/<\/w:settings>/i, "<w:trackRevisions/></w:settings>");
    }
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n` +
      `<w:settings xmlns:w="${W_NS}"><w:trackRevisions/></w:settings>`;
  }

  async function buildPatchedDocxBlob(session, mode, opts) {
    if (!session || !session.zip || !session.originalDocumentXml) {
      throw new Error("No active .docx archive session.");
    }
    const parser = new DOMParser();
    const xmlDoc = parser.parseFromString(session.originalDocumentXml, "application/xml");
    const allP = Array.from(xmlDoc.getElementsByTagNameNS(W_NS, "p"));
    const revState = {
      nextId: 100,
      author: (opts && opts.author) || "English Writing Studio",
      date: new Date().toISOString().replace(/\.\d{3}Z$/, "Z")
    };

    let patchedParagraphCount = 0;
    let totalOpCount = 0;

    for (const block of session.blocks) {
      if (block.text === block.originalText) continue;
      const pNode = allP[block.pIndex];
      if (!pNode) continue;
      const ops = computeMinimalDiffOps(block.originalText, block.text);
      if (!ops.length) continue;
      patchedParagraphCount++;
      totalOpCount += ops.length;
      if (mode === "track-changes") {
        applyTrackChangesOpsToParagraph(xmlDoc, pNode, ops, session.mediaMap, revState);
      } else {
        applyCleanOpsToParagraph(xmlDoc, pNode, ops, session.mediaMap);
      }
    }

    let serializedXml = new XMLSerializer().serializeToString(xmlDoc);
    if (!serializedXml.startsWith("<?xml")) {
      serializedXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n` + serializedXml;
    }

    // Clone pristine zip archive without ever mutating session.zip!
    const outZip = new global.JSZip();
    const entries = [];
    session.zip.forEach((relPath, fileObj) => entries.push({ relPath, fileObj }));
    for (const { relPath, fileObj } of entries) {
      if (fileObj.dir) {
        outZip.folder(relPath);
      } else if (relPath === "word/document.xml") {
        outZip.file("word/document.xml", serializedXml);
      } else if (mode === "track-changes" && relPath === "word/settings.xml") {
        const oldSettings = await fileObj.async("string");
        outZip.file("word/settings.xml", ensureTrackRevisionsSettingsXml(oldSettings));
      } else {
        const bytes = await fileObj.async("uint8array");
        outZip.file(relPath, bytes);
      }
    }
    if (mode === "track-changes" && !session.zip.file("word/settings.xml")) {
      outZip.file("word/settings.xml", ensureTrackRevisionsSettingsXml(""));
    }

    const blob = await outZip.generateAsync({
      type: "blob",
      mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      compression: "DEFLATE"
    });
    return { blob, patchedParagraphCount, totalOpCount, documentXml: serializedXml };
  }

  async function exportCleanDocx(session, opts) {
    return buildPatchedDocxBlob(session, "clean", opts);
  }

  async function exportTrackChangesDocx(session, opts) {
    return buildPatchedDocxBlob(session, "track-changes", opts);
  }

  // --------------------------------------------------------------------------
  // 7. Direct-Authored Rich Editor -> Genuine .docx (with Native Word OMML!)
  // --------------------------------------------------------------------------
  function inlineNodesToOoxml(parentNode, inherited) {
    let xml = "";
    const cur = inherited || {};
    for (let c = parentNode.firstChild; c; c = c.nextSibling) {
      if (c.nodeType === 3) {
        const txt = c.nodeValue || "";
        if (!txt) continue;
        // Also auto-convert inline $...$ LaTeX if typed raw
        const mathParts = txt.split(/(\$[^$\n]+?\$)/g);
        for (const part of mathParts) {
          if (!part) continue;
          if (part.startsWith("$") && part.endsWith("$") && part.length > 2) {
            xml += latexToOmmlXml(part.slice(1, -1), false);
          } else {
            const rPrParts = [];
            if (cur.bold) rPrParts.push("<w:b/>");
            if (cur.italic) rPrParts.push("<w:i/>");
            if (cur.underline) rPrParts.push('<w:u w:val="single"/>');
            if (cur.strike) rPrParts.push("<w:strike/>");
            if (cur.vertAlign) rPrParts.push(`<w:vertAlign w:val="${cur.vertAlign}"/>`);
            if (cur.color) rPrParts.push(`<w:color w:val="${cur.color}"/>`);
            const rPr = rPrParts.length ? `<w:rPr>${rPrParts.join("")}</w:rPr>` : "";
            xml += `<w:r>${rPr}<w:t xml:space="preserve">${escapeXml(part)}</w:t></w:r>`;
          }
        }
      } else if (c.nodeType === 1) {
        const tag = c.tagName.toLowerCase();
        if (c.classList && c.classList.contains("ews-math-node")) {
          const latex = c.getAttribute("data-latex") || c.textContent || "";
          const isDisplay = c.getAttribute("data-display") === "true";
          xml += latexToOmmlXml(latex, isDisplay);
          continue;
        }
        if (tag === "br") {
          xml += "<w:r><w:br/></w:r>";
          continue;
        }
        const nextStyle = { ...cur };
        if (tag === "b" || tag === "strong") nextStyle.bold = true;
        if (tag === "i" || tag === "em") nextStyle.italic = true;
        if (tag === "u") nextStyle.underline = true;
        if (tag === "s" || tag === "strike" || tag === "del") nextStyle.strike = true;
        if (tag === "sub") nextStyle.vertAlign = "subscript";
        if (tag === "sup") nextStyle.vertAlign = "superscript";
        xml += inlineNodesToOoxml(c, nextStyle);
      }
    }
    return xml;
  }

  function blockElementToOoxml(el) {
    const tag = el.tagName ? el.tagName.toLowerCase() : "p";
    if (tag === "table") {
      const rows = Array.from(el.querySelectorAll("tr"));
      let tblXml = `<w:tbl><w:tblPr><w:tblW w:w="9000" w:type="dxa"/><w:tblBorders>` +
        `<w:top w:val="single" w:sz="4" w:space="0" w:color="C8B8A2"/>` +
        `<w:bottom w:val="single" w:sz="4" w:space="0" w:color="C8B8A2"/>` +
        `<w:left w:val="single" w:sz="4" w:space="0" w:color="C8B8A2"/>` +
        `<w:right w:val="single" w:sz="4" w:space="0" w:color="C8B8A2"/>` +
        `<w:insideH w:val="single" w:sz="4" w:space="0" w:color="E4D8C8"/>` +
        `<w:insideV w:val="single" w:sz="4" w:space="0" w:color="E4D8C8"/>` +
        `</w:tblBorders></w:tblPr>`;
      for (const tr of rows) {
        tblXml += "<w:tr>";
        for (const cell of Array.from(tr.children)) {
          const isTh = cell.tagName.toLowerCase() === "th";
          const shading = isTh ? `<w:tcPr><w:shd w:val="clear" w:fill="F6EFE5"/></w:tcPr>` : "";
          tblXml += `<w:tc>${shading}<w:p>${inlineNodesToOoxml(cell, { bold: isTh })}</w:p></w:tc>`;
        }
        tblXml += "</w:tr>";
      }
      tblXml += "</w:tbl>";
      return tblXml;
    }

    if (tag === "ul" || tag === "ol") {
      return Array.from(el.children)
        .filter(li => li.tagName && li.tagName.toLowerCase() === "li")
        .map((li, idx) => {
          const prefix = tag === "ol" ? `${idx + 1}. ` : "• ";
          return `<w:p><w:pPr><w:ind w:left="540" w:hanging="260"/></w:pPr>` +
            `<w:r><w:t xml:space="preserve">${escapeXml(prefix)}</w:t></w:r>${inlineNodesToOoxml(li, {})}</w:p>`;
        }).join("");
    }

    const pPrParts = [];
    if (/^h[1-4]$/.test(tag)) {
      pPrParts.push(`<w:pStyle w:val="Heading${tag[1]}"/>`);
    } else if (tag === "blockquote") {
      pPrParts.push(`<w:ind w:left="720"/><w:pBdr><w:left w:val="single" w:sz="12" w:space="8" w:color="B45309"/></w:pBdr>`);
    }
    const ta = el.style && el.style.textAlign;
    if (ta === "center" || ta === "right") pPrParts.push(`<w:jc w:val="${ta}"/>`);
    else if (ta === "justify") pPrParts.push(`<w:jc w:val="both"/>`);

    const pPr = pPrParts.length ? `<w:pPr>${pPrParts.join("")}</w:pPr>` : "";
    return `<w:p>${pPr}${inlineNodesToOoxml(el, {})}</w:p>`;
  }

  async function exportDirectDocx(editorEl, title) {
    if (!global.JSZip) throw new Error("JSZip library is not loaded.");
    let bodyXml = "";
    const children = Array.from(editorEl.childNodes);
    for (const c of children) {
      if (c.nodeType === 3) {
        const t = (c.nodeValue || "").trim();
        if (t) bodyXml += `<w:p><w:r><w:t xml:space="preserve">${escapeXml(t)}</w:t></w:r></w:p>`;
      } else if (c.nodeType === 1) {
        bodyXml += blockElementToOoxml(c);
      }
    }
    if (!bodyXml) bodyXml = "<w:p/>";

    const documentXml =
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n` +
      `<w:document xmlns:w="${W_NS}" xmlns:m="${M_NS}" xmlns:r="${R_NS}">` +
      `<w:body>${bodyXml}<w:sectPr><w:pgSz w:w="12240" w:h="15840"/>` +
      `<w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/></w:sectPr></w:body></w:document>`;

    const stylesXml =
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n` +
      `<w:styles xmlns:w="${W_NS}">` +
      `<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/><w:sz w:val="24"/></w:rPr></w:rPrDefault></w:docDefaults>` +
      `<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:pPr><w:spacing w:before="240" w:after="120"/></w:pPr><w:rPr><w:b/><w:sz w:val="34"/></w:rPr></w:style>` +
      `<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:pPr><w:spacing w:before="200" w:after="100"/></w:pPr><w:rPr><w:b/><w:sz w:val="28"/></w:rPr></w:style>` +
      `<w:style w:type="paragraph" w:styleId="Heading3"><w:name w:val="heading 3"/><w:pPr><w:spacing w:before="160" w:after="80"/></w:pPr><w:rPr><w:b/><w:sz w:val="25"/></w:rPr></w:style>` +
      `<w:style w:type="paragraph" w:styleId="Heading4"><w:name w:val="heading 4"/><w:pPr><w:spacing w:before="120" w:after="60"/></w:pPr><w:rPr><w:b/><w:i/><w:sz w:val="24"/></w:rPr></w:style>` +
      `</w:styles>`;

    const contentTypesXml =
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n` +
      `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
      `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
      `<Default Extension="xml" ContentType="application/xml"/>` +
      `<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>` +
      `<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>` +
      `</Types>`;

    const rootRelsXml =
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n` +
      `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
      `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>` +
      `</Relationships>`;

    const docRelsXml =
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n` +
      `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
      `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>` +
      `</Relationships>`;

    const zip = new global.JSZip();
    zip.file("[Content_Types].xml", contentTypesXml);
    zip.file("_rels/.rels", rootRelsXml);
    zip.file("word/_rels/document.xml.rels", docRelsXml);
    zip.file("word/document.xml", documentXml);
    zip.file("word/styles.xml", stylesXml);

    const blob = await zip.generateAsync({
      type: "blob",
      mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      compression: "DEFLATE"
    });
    return { blob, filename: `${(title || "document").replace(/[^\w\- ]+/g, "").trim() || "document"}.docx`, documentXml };
  }

  // --------------------------------------------------------------------------
  // 8. Secondary Formats: Markdown, HTML, Plain Text, Print-PDF & File Import
  // --------------------------------------------------------------------------
  function htmlToMarkdown(rootEl) {
    const lines = [];
    Array.from(rootEl.childNodes).forEach(node => {
      if (node.nodeType === 3) {
        const t = (node.nodeValue || "").trim();
        if (t) lines.push(t);
        return;
      }
      if (node.nodeType !== 1) return;
      const tag = node.tagName.toLowerCase();
      const inlineMd = (el) => {
        let s = "";
        for (const ch of Array.from(el.childNodes)) {
          if (ch.nodeType === 3) s += ch.nodeValue || "";
          else if (ch.nodeType === 1) {
            const ct = ch.tagName.toLowerCase();
            if (ch.classList && ch.classList.contains("ews-math-node")) {
              const l = ch.getAttribute("data-latex") || "";
              s += ch.getAttribute("data-display") === "true" ? `$$${l}$$` : `$${l}$`;
            } else if (ct === "b" || ct === "strong") s += `**${inlineMd(ch)}**`;
            else if (ct === "i" || ct === "em") s += `*${inlineMd(ch)}*`;
            else if (ct === "sub") s += `<sub>${inlineMd(ch)}</sub>`;
            else if (ct === "sup") s += `<sup>${inlineMd(ch)}</sup>`;
            else if (ct === "br") s += "\n";
            else s += inlineMd(ch);
          }
        }
        return s;
      };
      if (/^h[1-4]$/.test(tag)) lines.push(`${"#".repeat(parseInt(tag[1], 10))} ${inlineMd(node)}`);
      else if (tag === "blockquote") lines.push(`> ${inlineMd(node)}`);
      else if (tag === "ul") Array.from(node.children).forEach(li => lines.push(`- ${inlineMd(li)}`));
      else if (tag === "ol") Array.from(node.children).forEach((li, i) => lines.push(`${i + 1}. ${inlineMd(li)}`));
      else if (tag === "table") {
        const rows = Array.from(node.querySelectorAll("tr"));
        rows.forEach((tr, ri) => {
          const cells = Array.from(tr.children).map(td => inlineMd(td).replace(/\|/g, "\\|").trim());
          lines.push(`| ${cells.join(" | ")} |`);
          if (ri === 0) lines.push(`| ${cells.map(() => "---").join(" | ")} |`);
        });
      } else {
        const t = inlineMd(node).trim();
        if (t) lines.push(t);
      }
    });
    return lines.join("\n\n");
  }

  function triggerBlobDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 1000);
  }

  function printDocumentToPdf(title, bodyHtml) {
    const win = window.open("", "_blank", "width=900,height=720");
    if (!win) {
      alert("Pop-up blocked — please allow pop-ups to print or save as PDF.");
      return;
    }
    win.document.write(`<!DOCTYPE html><html><head><meta charset="UTF-8"><title>${escapeHtml(title || "Document")}</title>
      <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.css">
      <style>
        @page { margin: 2.2cm; }
        body { font-family: "Times New Roman", Georgia, serif; font-size: 12pt; line-height: 1.6; color: #1c1917; max-width: 720px; margin: 0 auto; padding: 24px; }
        h1, h2, h3, h4 { font-family: Georgia, serif; color: #1c1917; margin-top: 1.2em; }
        table { border-collapse: collapse; width: 100%; margin: 14px 0; }
        th, td { border: 1px solid #cbd5e1; padding: 6px 10px; text-align: left; }
        th { background: #f8fafc; font-weight: 600; }
        blockquote { border-left: 3px solid #b45309; padding-left: 12px; color: #44403c; margin: 10px 0; }
        .ews-ul-mark { background: none !important; border-bottom: none !important; }
      </style></head><body>${bodyHtml}</body></html>`);
    win.document.close();
    setTimeout(() => { win.focus(); win.print(); }, 450);
  }

  async function extractPdfText(arrayBuffer) {
    if (!global.pdfjsLib) throw new Error("PDF.js library is not loaded.");
    const pdf = await global.pdfjsLib.getDocument({ data: arrayBuffer }).promise;
    const pages = [];
    for (let p = 1; p <= pdf.numPages; p++) {
      const page = await pdf.getPage(p);
      const tc = await page.getTextContent();
      const pageText = tc.items.map(it => it.str + (it.hasEOL ? "\n" : " ")).join("").replace(/[ \t]+/g, " ").trim();
      if (pageText) pages.push(pageText);
    }
    return pages.join("\n\n");
  }

  function plainTextToRichHtml(rawText, ext) {
    const text = String(rawText || "").replace(/\r\n/g, "\n");
    const paras = text.split(/\n{2,}/).map(p => p.trim()).filter(Boolean);
    if (!paras.length) return "<p></p>";
    return paras.map(p => {
      if (ext === "md") {
        const hm = p.match(/^(#{1,4})\s+(.+)$/);
        if (hm) return `<h${hm[1].length}>${escapeHtml(hm[2])}</h${hm[1].length}>`;
        if (p.startsWith("> ")) return `<blockquote>${escapeHtml(p.slice(2))}</blockquote>`;
      }
      if (ext === "tex") {
        const sm = p.match(/^\\(?:section|subsection|subsubsection)\*?\{(.+?)\}/);
        if (sm) return `<h2>${escapeHtml(sm[1])}</h2>`;
      }
      return `<p>${escapeHtml(p).replace(/\n/g, "<br>")}</p>`;
    }).join("");
  }

  global.DOCX_ROUNDTRIP_ENGINE = {
    W_NS,
    M_NS,
    ommlToLatex,
    latexToOmmlXml,
    renderLatexToHtml,
    loadDocxArchive,
    computeMinimalDiffOps,
    exportCleanDocx,
    exportTrackChangesDocx,
    exportDirectDocx,
    htmlToMarkdown,
    triggerBlobDownload,
    printDocumentToPdf,
    extractPdfText,
    plainTextToRichHtml
  };
})(typeof window !== "undefined" ? window : self);
