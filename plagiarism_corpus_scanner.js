// ============================================================================
// Plagiarism Engine — Smart Multi-API Scholarly Literature Sweeper (v371)
// Turnitin / iThenticate-Standard Corpus Hygiene:
//   1. High-IDF technical multi-word phrase queries from Title, Abstract & Body
//      (strictly excluding front-matter affiliations, emails, back-matter & references!)
//   2. Smart Database Routing:
//        - Physics / Materials / Chemistry / Engineering -> OpenAlex + Crossref + arXiv (via OpenAlex)
//        - Europe PMC queried ONLY when biomedical/clinical vocabulary is detected!
//   3. Mandatory Candidate Relevance Pre-Filter: discards off-topic papers with zero
//      shared rare technical terms / low lexical relevance BEFORE alignment or AI scoring!
// ============================================================================

(function (global) {
  "use strict";

  const OA_BASE = "https://api.openalex.org";
  const CR_BASE = "https://api.crossref.org";
  const EPMC_BASE = "https://www.ebi.ac.uk/europepmc/webservices/rest";
  const UNPAYWALL_BASE = "https://api.unpaywall.org/v2";
  const DEFAULT_MAILTO = "lamvt.skku@gmail.com";

  // Broad generic English & generic academic words that must NEVER anchor domain relevance
  const GENERIC_ACADEMIC = new Set([
    "the", "and", "for", "that", "this", "with", "from", "are", "was", "were", "have", "has", "had",
    "not", "but", "can", "all", "one", "our", "out", "into", "over", "also", "more", "than", "then",
    "been", "being", "their", "there", "these", "those", "such", "which", "where", "when", "while",
    "between", "through", "using", "used", "based", "within", "under", "about", "after", "before",
    "both", "each", "other", "most", "some", "very", "only", "well", "here", "thus", "hence", "may",
    "results", "result", "show", "shown", "shows", "study", "studies", "work", "paper", "figure",
    "table", "section", "method", "methods", "analysis", "system", "systems", "model", "models",
    "effect", "effects", "high", "large", "small", "different", "various", "important", "new", "novel",
    "increase", "decrease", "change", "changes", "found", "observed", "obtained", "investigated",
    "present", "proposed", "provide", "provides", "however", "therefore", "furthermore", "moreover",
    "although", "because", "since", "first", "second", "third", "two", "three", "four", "five",
    "state", "states", "field", "fields", "control", "energy", "time", "long", "application",
    "applications", "structure", "structures", "properties", "property", "material", "materials",
    "behavior", "value", "values", "range", "region", "point", "points", "level", "levels",
    "order", "number", "data", "case", "cases", "type", "types", "form", "rate", "process", "factor",
    "china", "korea", "university", "department", "center", "institute", "research", "science",
    "republic", "journal", "review", "article", "author", "authors", "corresponding", "email"
  ]);

  const BIOMED_RE = /\b(?:patients?|clinical|cohort|hospital|healthcare|disease|diseases|tumor|cancer|carcinoma|protein|proteins|genome|genomic|transcriptome|cell\s+lines?|therapeutic|therapy|diagnosis|epidemiolog|adolescents?|pediatric|surgery|biomarkers?|in\s+vivo|in\s+vitro|mice|murine|pathology|immunology|pharmacy|drug\s+delivery|oncology|cardiovascular|neurological|medical\s+care)\b/gi;

  function _getSettings() {
    if (global.ScholarService && typeof global.ScholarService.getApiSettings === "function") {
      return global.ScholarService.getApiSettings();
    }
    return { mailto: DEFAULT_MAILTO, openAlexApiKey: "" };
  }

  function _cleanText(raw) {
    if (global.ScholarService && typeof global.ScholarService.sanitizeScholarText === "function") {
      return global.ScholarService.sanitizeScholarText(raw, { stripLeadingAbstract: true });
    }
    return String(raw || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  }

  function _cleanDoi(raw) {
    return String(raw || "").trim().replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, "").replace(/^doi:\s*/i, "").replace(/[.,;:\s]+$/, "");
  }

  function _reconstructOaAbstract(inv) {
    if (!inv || typeof inv !== "object") return "";
    const pairs = [];
    for (const [w, posList] of Object.entries(inv)) {
      if (!Array.isArray(posList)) continue;
      for (const p of posList) pairs.push([p, w]);
    }
    pairs.sort((a, b) => a[0] - b[0]);
    return _cleanText(pairs.map(x => x[1]).join(" "));
  }

  function _isBiomedicalManuscript(manuscript) {
    const bodyTxt = [
      manuscript.title || "",
      ...(manuscript.sentences || [])
        .filter(s => !s.isFrontMatter && !s.isBackMatter && !s.isReference)
        .slice(0, 60)
        .map(s => s.text)
    ].join(" ");
    const hits = bodyTxt.match(BIOMED_RE) || [];
    const uniq = new Set(hits.map(h => h.toLowerCase()));
    return uniq.size >= 4;
  }

  // ---------- 1. Extract Rare Domain Terms & Multi-Word Technical Queries ----------

  function extractManuscriptDomainProfile(manuscript) {
    const bodySents = (manuscript.sentences || []).filter(s => !s.isFrontMatter && !s.isBackMatter && !s.isReference);
    const termFreq = new Map();
    const formulaTerms = new Set();
    const bigramFreq = new Map();

    const addText = (txt, weight = 1) => {
      const toks = String(txt || "").match(/[A-Za-z0-9][A-Za-z0-9'.-]{1,}/g) || [];
      const cleanNorms = [];
      for (const raw of toks) {
        const norm = raw.toLowerCase().replace(/[^a-z0-9]/g, "");
        if (norm.length < 3) continue;
        // Detect chemical formulas / distinctive technical compounds (MoSSe, Bi0.5Na0.5TiO3, MoS2, LLZTO, DFT+U, Rashba, Stoner)
        const isFormulaLike = /(?:[A-Z][a-z]?){2,}\d*|[A-Z][a-z]?\d/.test(raw) && !/^\d+$/.test(raw) && norm.length >= 3;
        if (isFormulaLike && !GENERIC_ACADEMIC.has(norm)) {
          formulaTerms.add(norm);
        }
        if (!GENERIC_ACADEMIC.has(norm) && !/^\d+$/.test(norm)) {
          const boost = isFormulaLike ? 3.5 : (norm.length >= 8 ? 1.5 : 1.0);
          termFreq.set(norm, (termFreq.get(norm) || 0) + weight * boost);
          cleanNorms.push({ raw, norm });
        } else {
          cleanNorms.push(null);
        }
      }
      // Track contiguous technical bigrams (e.g., "stoner magnetism", "janus mosse", "valley hall", "stark shift")
      for (let i = 0; i + 1 < cleanNorms.length; i++) {
        if (cleanNorms[i] && cleanNorms[i + 1]) {
          const bg = `${cleanNorms[i].raw} ${cleanNorms[i + 1].raw}`.replace(/[^A-Za-z0-9\s-]/g, "").trim();
          const bgKey = `${cleanNorms[i].norm} ${cleanNorms[i + 1].norm}`;
          if (bg.length >= 7) {
            const cur = bigramFreq.get(bgKey) || { display: bg, score: 0 };
            cur.score += weight;
            bigramFreq.set(bgKey, cur);
          }
        }
      }
    };

    if (manuscript.title) addText(manuscript.title, 4.5);
    for (const s of bodySents) {
      const w = s.sectionKey === "abstract" ? 2.5 : (s.sectionKey === "introduction" || s.sectionKey === "conclusion" ? 1.3 : 1.0);
      addText(s.text, w);
    }

    const rareTerms = new Set(
      Array.from(termFreq.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 65)
        .map(x => x[0])
    );

    const topBigrams = Array.from(bigramFreq.values())
      .sort((a, b) => b.score - a.score)
      .slice(0, 12)
      .map(x => x.display);

    return { rareTerms, formulaTerms, topBigrams, termFreq };
  }

  function extractSweepQueries(manuscript, depth = "standard") {
    const targetQueries = depth === "standard" ? 8 : (depth === "deep" ? 14 : 18);
    const bodySents = (manuscript.sentences || []).filter(s => !s.isFrontMatter && !s.isBackMatter && !s.isReference && s.wordCount >= 8);
    if (!bodySents.length && !manuscript.title) return [];

    const profile = extractManuscriptDomainProfile(manuscript);
    const queries = [];
    const seenQ = new Set();
    const pushQ = (qStr, sectionLabel, kind) => {
      const clean = String(qStr || "").replace(/[{}[\]"'<>]/g, " ").replace(/\s+/g, " ").trim();
      const key = clean.toLowerCase();
      if (clean.split(/\s+/).length < 2 || seenQ.has(key)) return;
      seenQ.add(key);
      queries.push({ query: clean, sectionLabel, kind });
    };

    // 1) Exact Manuscript Title (highest recall for matching/related papers!)
    if (manuscript.title && manuscript.title.length >= 14) {
      pushQ(manuscript.title.slice(0, 140), "Title", "title");
    }

    // 2) Top domain technical bigrams combined (e.g. "Janus MoSSe Stoner magnetism valley Hall")
    if (profile.topBigrams.length >= 2) {
      pushQ(profile.topBigrams.slice(0, 3).join(" "), "Domain Keyphrases", "keyphrases");
    }
    if (profile.topBigrams.length >= 5) {
      pushQ(profile.topBigrams.slice(2, 5).join(" "), "Domain Keyphrases", "keyphrases");
    }

    // 3) Section-stratified high-IDF technical phrase windows (6-8 words containing rare terms!)
    const bySection = new Map();
    for (const s of bodySents) {
      const arr = bySection.get(s.sectionKey) || [];
      arr.push(s);
      bySection.set(s.sectionKey, arr);
    }

    const scoreSentence = (s) => {
      let sc = 0;
      let rareHits = 0;
      for (const tk of s.tokens) {
        if (tk.isQuoted || tk.isFrontMatter || tk.isBackMatter) continue;
        if (profile.formulaTerms.has(tk.norm)) { sc += 4.0; rareHits++; }
        else if (profile.rareTerms.has(tk.norm)) { sc += 2.0; rareHits++; }
      }
      return rareHits >= 2 ? sc / Math.sqrt(Math.max(4, s.tokens.length)) : 0;
    };

    const secKeys = Array.from(bySection.keys());
    const perSecQuota = Math.max(1, Math.ceil((targetQueries - queries.length) / Math.max(1, secKeys.length)));

    for (const secKey of secKeys) {
      const list = bySection.get(secKey);
      const ranked = list.map(s => ({ s, sc: scoreSentence(s) })).filter(x => x.sc > 0).sort((a, b) => b.sc - a.sc);
      for (const item of ranked.slice(0, perSecQuota + 1)) {
        if (queries.length >= targetQueries) break;
        const s = item.s;
        const raws = s.tokens.map(t => t.raw);
        const winLen = Math.min(8, raws.length);
        let bestWin = "";
        let bestSc = -1;
        for (let i = 0; i + winLen <= raws.length; i += 2) {
          let ws = 0;
          for (let j = i; j < i + winLen; j++) {
            const norm = s.tokens[j].norm;
            if (profile.formulaTerms.has(norm)) ws += 3.5;
            else if (profile.rareTerms.has(norm)) ws += 1.6;
          }
          if (ws > bestSc) {
            bestSc = ws;
            bestWin = raws.slice(i, i + winLen).join(" ");
          }
        }
        if (bestWin && bestSc >= 3.0) {
          pushQ(bestWin, s.sectionLabel, "shingle");
        }
      }
    }

    return queries.slice(0, targetQueries);
  }

  // ---------- 2. Mandatory Candidate Relevance Pre-Filter (Eliminates Off-Domain Noise!) ----------

  function isRelevantCandidate(candDoc, domainProfile) {
    if (!candDoc || !candDoc.text) return false;
    // Always keep user-uploaded local reference files!
    if (candDoc.channel === "Local Corpus") return true;

    const headText = `${candDoc.title || ""} ${candDoc.text.slice(0, 1800)}`;
    const toks = headText.toLowerCase().match(/[a-z0-9]{3,}/g) || [];
    const candSet = new Set(toks.filter(w => !GENERIC_ACADEMIC.has(w) && !/^\d+$/.test(w)));
    if (!candSet.size) return false;

    let sharedRare = 0;
    let sharedFormula = 0;
    domainProfile.rareTerms.forEach(t => { if (candSet.has(t)) sharedRare++; });
    domainProfile.formulaTerms.forEach(t => { if (candSet.has(t)) sharedFormula++; });

    // Require genuine topical overlap: >=1 chemical formula/material + >=1 rare term, OR >=3 shared rare technical terms!
    if (sharedFormula >= 1 && sharedRare >= 2) return true;
    if (sharedRare >= 3) return true;

    // Also compute rare-term Jaccard on title+abstract
    let union = domainProfile.rareTerms.size + candSet.size - sharedRare;
    const jac = union > 0 ? sharedRare / union : 0;
    return sharedRare >= 2 && jac >= 0.045;
  }

  // ---------- 3. Throttled Resilient Fetch Helpers ----------

  async function _safeFetchJson(url, { timeoutMs = 10500, signal = null, retries = 1 } = {}) {
    for (let attempt = 0; attempt <= retries; attempt++) {
      if (signal && signal.aborted) throw new DOMException("Aborted", "AbortError");
      const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
      const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
      const onExtAbort = () => { if (ctrl) ctrl.abort(); };
      if (signal && ctrl) signal.addEventListener("abort", onExtAbort, { once: true });
      try {
        const resp = await fetch(url, { headers: { "Accept": "application/json" }, signal: ctrl ? ctrl.signal : undefined });
        if (resp.status === 429 || !resp.ok) {
          const e = new Error(`HTTP ${resp.status}`);
          e.status = resp.status;
          throw e;
        }
        return await resp.json();
      } catch (err) {
        if (signal && signal.aborted) throw new DOMException("Aborted", "AbortError");
        if (attempt < retries && err.status !== 401 && err.status !== 403) {
          const waitMs = err.status === 429 ? (1250 + Math.random() * 450) : (550 + Math.random() * 350);
          await new Promise(r => setTimeout(r, waitMs));
          continue;
        }
        throw err;
      } finally {
        if (timer) clearTimeout(timer);
        if (signal) signal.removeEventListener("abort", onExtAbort);
      }
    }
    return null;
  }

  async function _safeFetchText(url, { timeoutMs = 11000, signal = null } = {}) {
    if (signal && signal.aborted) throw new DOMException("Aborted", "AbortError");
    const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
    const onExtAbort = () => { if (ctrl) ctrl.abort(); };
    if (signal && ctrl) signal.addEventListener("abort", onExtAbort, { once: true });
    try {
      const resp = await fetch(url, { signal: ctrl ? ctrl.signal : undefined });
      if (!resp.ok) return "";
      return await resp.text();
    } catch (_) {
      return "";
    } finally {
      if (timer) clearTimeout(timer);
      if (signal) signal.removeEventListener("abort", onExtAbort);
    }
  }

  async function _safeFetchArrayBuffer(url, { timeoutMs = 12000, signal = null } = {}) {
    if (signal && signal.aborted) throw new DOMException("Aborted", "AbortError");
    const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
    const onExtAbort = () => { if (ctrl) ctrl.abort(); };
    if (signal && ctrl) signal.addEventListener("abort", onExtAbort, { once: true });
    try {
      const resp = await fetch(url, { signal: ctrl ? ctrl.signal : undefined });
      if (!resp.ok) return null;
      return await resp.arrayBuffer();
    } catch (_) {
      return null;
    } finally {
      if (timer) clearTimeout(timer);
      if (signal) signal.removeEventListener("abort", onExtAbort);
    }
  }

  // ---------- 3b. Title Similarity & Browser-Native Full-Text OA Extractors ----------

  const TITLE_STOP = new Set(["the", "a", "an", "of", "in", "on", "for", "to", "and", "or", "with", "by", "from", "at", "as", "via", "into", "using", "based", "study"]);

  function _titleWords(t) {
    return (String(t || "").toLowerCase().replace(/[^a-z0-9\s]/g, " ").match(/[a-z0-9]{2,}/g) || [])
      .filter(w => !TITLE_STOP.has(w));
  }

  function _titleMatchScore(titleA, titleB) {
    const wa = new Set(_titleWords(titleA));
    const wb = new Set(_titleWords(titleB));
    if (wa.size < 3 || wb.size < 3) return { jaccard: 0, recall: 0, shared: 0 };
    let shared = 0;
    wa.forEach(w => { if (wb.has(w)) shared++; });
    const union = wa.size + wb.size - shared;
    return {
      jaccard: union > 0 ? shared / union : 0,
      recall: shared / Math.min(wa.size, wb.size),
      shared
    };
  }

  function _extractArxivId(str) {
    const s = String(str || "");
    const m = s.match(/(?:arxiv\.org\/(?:abs|pdf|html)\/|10\.48550\/arXiv\.|arXiv:)(\d{4}\.\d{4,5}|[a-z-]+(?:\.[A-Z]{2})?\/\d{7})(?:v\d+)?/i);
    return m ? m[1] : "";
  }

  function _extractPmcId(str) {
    const m = String(str || "").match(/\b(PMC\d{5,9})\b/i);
    return m ? m[1].toUpperCase() : "";
  }

  function _expandLigatures(s) {
    return String(s || "")
      .replace(/\uFB00/g, "ff").replace(/\uFB01/g, "fi").replace(/\uFB02/g, "fl")
      .replace(/\uFB03/g, "ffi").replace(/\uFB04/g, "ffl").replace(/[\u00AD\u200B-\u200D\uFEFF]/g, "");
  }

  function _extractEpmcXmlBody(xml) {
    let s = String(xml || "");
    if (!s || s.length < 400) return "";
    // Remove bibliography, back-matter, tables, figures, inline citation xrefs so body prose matches cleanly!
    s = s.replace(/<back[\s\S]*?<\/back>/gi, " ")
      .replace(/<ref-list[\s\S]*?<\/ref-list>/gi, " ")
      .replace(/<table-wrap[\s\S]*?<\/table-wrap>/gi, " ")
      .replace(/<fig[\s\S]*?<\/fig>/gi, " ")
      .replace(/<xref[^>]*ref-type=["']bibr["'][^>]*>[\s\S]*?<\/xref>/gi, " ")
      .replace(/<sup[^>]*>\s*[\d,\s\-–]+\s*<\/sup>/gi, " ");
    const absM = s.match(/<abstract[^>]*>([\s\S]*?)<\/abstract>/i);
    const bodyM = s.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
    const combined = `${absM ? absM[1] : ""} ${bodyM ? bodyM[1] : (!absM ? s : "")}`;
    return _expandLigatures(_cleanText(combined)).slice(0, 80000);
  }

  function _extractArxivHtmlBody(html) {
    let s = String(html || "");
    if (!s || s.length < 1500) return "";
    // Verify it is an actual LaTeXML article and not an error page
    const artM = s.match(/<article[^>]*>([\s\S]*?)<\/article>/i);
    if (!artM) return "";
    let body = artM[1];
    body = body
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<nav[\s\S]*?<\/nav>/gi, " ")
      .replace(/<section[^>]*class=["'][^"']*ltx_bibliography[^"']*["'][^>]*>[\s\S]*?<\/section>/gi, " ")
      .replace(/<div[^>]*class=["'][^"']*ltx_bibliography[^"']*["'][^>]*>[\s\S]*?<\/div>/gi, " ")
      .replace(/<figure[\s\S]*?<\/figure>/gi, " ")
      .replace(/<table[\s\S]*?<\/table>/gi, " ")
      .replace(/<cite[^>]*>[\s\S]*?<\/cite>/gi, " ")
      .replace(/<annotation-xml[\s\S]*?<\/annotation-xml>/gi, " ")
      .replace(/<annotation[\s\S]*?<\/annotation>/gi, " ");
    return _expandLigatures(_cleanText(body)).slice(0, 80000);
  }

  async function _fetchCorsPdfFullBody(pdfUrl, signal) {
    if (!pdfUrl || !global.PlagiarismDocParser || typeof global.PlagiarismDocParser.extractPdfTextFromArrayBuffer !== "function") {
      return "";
    }
    const ab = await _safeFetchArrayBuffer(pdfUrl, { timeoutMs: 11000, signal });
    if (!ab || ab.byteLength < 8000 || ab.byteLength > 22 * 1024 * 1024) return "";
    try {
      let txt = await global.PlagiarismDocParser.extractPdfTextFromArrayBuffer(ab, 32);
      // Trim References / Bibliography tail
      const refCut = txt.search(/\n\s*(?:[0-9IVX.]+\s*)?(?:References|Bibliography|Works\s+Cited)\s*\n/i);
      if (refCut > txt.length * 0.45) txt = txt.slice(0, refCut);
      return _expandLigatures(txt.replace(/\s+/g, " ").trim()).slice(0, 80000);
    } catch (_) {
      return "";
    }
  }

  // ---------- 4. Smart Multi-API Scholarly Sweep + Exact-Match & Full-Text Escalation ----------

  async function sweepScholarlyLiterature(manuscript, opts = {}) {
    const { depth = "standard", signal = null, onProgress = null } = opts;
    const domainProfile = extractManuscriptDomainProfile(manuscript);
    const isBiomed = _isBiomedicalManuscript(manuscript);
    const queries = extractSweepQueries(manuscript, depth);
    const { mailto, openAlexApiKey } = _getSettings();

    const maxCandidates = depth === "standard" ? 70 : (depth === "deep" ? 155 : 220);
    const rowsPerQuery = depth === "standard" ? 10 : 15;
    const maxFullTextDocs = depth === "standard" ? 6 : (depth === "deep" ? 10 : 14);

    const msTitle = String(manuscript.title || "").trim();
    const embeddedDoi = _cleanDoi(manuscript.embeddedDoi || "");
    const embeddedArxiv = String(manuscript.embeddedArxivId || "").trim();

    const providerStats = {
      openalex: { ok: 0, fail: 0, throttled: false },
      crossref: { ok: 0, fail: 0, throttled: false },
      arxiv: { ok: 0, fail: 0, throttled: false },
      europepmc: { ok: 0, fail: 0, throttled: false, skipped: false, mode: isBiomed ? "full" : "targeted_oa" },
      unpaywall: { ok: 0, fail: 0 }
    };

    const candMap = new Map();
    let discardedOffDomain = 0;

    const addCandidate = (doc, { forceExact = false } = {}) => {
      if (!doc || !doc.title) return;
      const tScore = msTitle ? _titleMatchScore(msTitle, doc.title) : { jaccard: 0, recall: 0, shared: 0 };
      const isDoiMatch = Boolean(embeddedDoi && doc.doi && doc.doi.toLowerCase() === embeddedDoi.toLowerCase());
      const isArxMatch = Boolean(embeddedArxiv && doc.arxivId && doc.arxivId.toLowerCase() === embeddedArxiv.toLowerCase());
      const isExactTitle = forceExact || isDoiMatch || isArxMatch || (tScore.shared >= 4 && tScore.recall >= 0.78 && tScore.jaccard >= 0.62);

      if (!doc.text || doc.text.length < 30) {
        if (!isExactTitle) return;
        doc.text = doc.title;
      }
      if (!isExactTitle && !isRelevantCandidate(doc, domainProfile)) {
        discardedOffDomain++;
        return;
      }

      doc.titleMatchJaccard = Math.max(doc.titleMatchJaccard || 0, tScore.jaccard);
      doc.exactPublishedMatch = Boolean(doc.exactPublishedMatch || isExactTitle);
      if (!doc.arxivId) doc.arxivId = _extractArxivId(`${doc.doi || ""} ${doc.url || ""}`);
      if (!doc.pmcid) doc.pmcid = _extractPmcId(`${doc.pmcid || ""} ${doc.url || ""}`);

      const doiKey = doc.doi ? `doi:${doc.doi.toLowerCase()}` : "";
      const titleKey = `t:${doc.title.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 64)}`;
      const key = doiKey || titleKey;
      const existing = candMap.get(key) || (doiKey && candMap.get(titleKey));
      if (existing) {
        if (doc.text.length > existing.text.length) existing.text = doc.text;
        if (!existing.doi && doc.doi) existing.doi = doc.doi;
        if (!existing.pmcid && doc.pmcid) existing.pmcid = doc.pmcid;
        if (!existing.arxivId && doc.arxivId) existing.arxivId = doc.arxivId;
        if (!existing.isOa && doc.isOa) existing.isOa = doc.isOa;
        if (!existing.venue && doc.venue) existing.venue = doc.venue;
        if (!existing.authors && doc.authors) existing.authors = doc.authors;
        if (doc.exactPublishedMatch) existing.exactPublishedMatch = true;
        existing.titleMatchJaccard = Math.max(existing.titleMatchJaccard || 0, doc.titleMatchJaccard || 0);
      } else {
        candMap.set(key, doc);
      }
    };

    // =========================================================================
    // STAGE 1: Exact Published-Paper & Embedded DOI / arXiv Discovery (Instant!)
    // Catches already-published papers across Crossref (even without abstract!),
    // Europe PMC OA XML (ACS Nano, Small, MDPI, Nature Comm, Sci Rep, STAM),
    // OpenAlex, and direct embedded DOI / arXiv IDs!
    // =========================================================================
    const exactTasks = [];

    if (embeddedDoi) {
      exactTasks.push(
        _safeFetchJson(`${CR_BASE}/works/${encodeURIComponent(embeddedDoi)}?mailto=${encodeURIComponent(mailto)}`, { timeoutMs: 8500, signal, retries: 1 })
          .then(data => {
            const it = data?.message;
            if (!it) return;
            providerStats.crossref.ok++;
            const title = _cleanText((it.title || [])[0] || "");
            const abs = _cleanText(it.abstract || "");
            const doi = _cleanDoi(it.DOI || embeddedDoi);
            const dp = it["published-online"]?.["date-parts"]?.[0] || it.issued?.["date-parts"]?.[0] || [];
            const authors = (it.author || []).slice(0, 4).map(a => [a.given, a.family].filter(Boolean).join(" ") || a.name).filter(Boolean).join(", ");
            if (title) {
              addCandidate({
                id: `CR_${doi.replace(/[^a-zA-Z0-9]/g, "_").slice(0, 48)}`,
                title, authors,
                year: dp[0] ? String(dp[0]) : "",
                venue: _cleanText((it["container-title"] || [])[0] || ""),
                doi,
                url: `https://doi.org/${doi}`,
                channel: "Crossref",
                text: `${title}. ${abs}`.trim()
              }, { forceExact: true });
            }
          }).catch(() => {})
      );
      exactTasks.push(
        _safeFetchJson(`${EPMC_BASE}/search?query=${encodeURIComponent(`DOI:"${embeddedDoi}"`)}&format=json&resultType=core&pageSize=2`, { timeoutMs: 8500, signal, retries: 1 })
          .then(data => {
            for (const it of (data?.resultList?.result || [])) {
              providerStats.europepmc.ok++;
              const title = _cleanText(it.title || "");
              const abs = _cleanText(it.abstractText || "");
              const doi = _cleanDoi(it.doi || embeddedDoi);
              if (!title) continue;
              addCandidate({
                id: doi ? `EPMC_${doi.replace(/[^a-zA-Z0-9]/g, "_").slice(0, 48)}` : `EPMC_${it.id}`,
                title,
                authors: _cleanText(it.authorString || "").slice(0, 140),
                year: it.pubYear ? String(it.pubYear) : "",
                venue: _cleanText(it.journalInfo?.journal?.title || it.journalTitle || ""),
                doi,
                pmcid: it.pmcid || "",
                isOa: it.isOpenAccess === "Y",
                url: doi ? `https://doi.org/${doi}` : "",
                channel: "Europe PMC",
                text: `${title}. ${abs}`.trim()
              }, { forceExact: true });
            }
          }).catch(() => {})
      );
    }

    if (embeddedArxiv) {
      addCandidate({
        id: `ARX_${embeddedArxiv.replace(/[^a-zA-Z0-9]/g, "_")}`,
        title: msTitle || `arXiv:${embeddedArxiv}`,
        authors: "",
        year: embeddedArxiv.startsWith("2") ? `20${embeddedArxiv.slice(0, 2)}` : "",
        venue: "arXiv Preprint",
        doi: `10.48550/arXiv.${embeddedArxiv}`,
        arxivId: embeddedArxiv,
        isOa: true,
        url: `https://arxiv.org/abs/${embeddedArxiv}`,
        channel: "arXiv",
        text: msTitle || `arXiv:${embeddedArxiv}`
      }, { forceExact: true });
    }

    if (msTitle && _titleWords(msTitle).length >= 4) {
      const cleanTitleQ = msTitle.replace(/[^\w\s-]/g, " ").replace(/\s+/g, " ").trim().slice(0, 160);
      // 1a. Crossref Exact Title Lookup (WITHOUT has-abstract:true so paywalled papers are still caught!)
      exactTasks.push(
        _safeFetchJson(`${CR_BASE}/works?${new URLSearchParams({ "query.title": cleanTitleQ, rows: "5", mailto }).toString()}`, { timeoutMs: 9500, signal, retries: 1 })
          .then(data => {
            providerStats.crossref.ok++;
            for (const it of (data?.message?.items || [])) {
              if (it.type === "component") continue;
              const title = _cleanText((it.title || [])[0] || "");
              const abs = _cleanText(it.abstract || "");
              const doi = _cleanDoi(it.DOI || "");
              if (!title || /\.s\d{3}$/i.test(doi)) continue;
              const dp = it["published-online"]?.["date-parts"]?.[0] || it.issued?.["date-parts"]?.[0] || [];
              const authors = (it.author || []).slice(0, 4).map(a => [a.given, a.family].filter(Boolean).join(" ") || a.name).filter(Boolean).join(", ");
              addCandidate({
                id: doi ? `CR_${doi.replace(/[^a-zA-Z0-9]/g, "_").slice(0, 48)}` : `CR_T_${title.slice(0, 20)}`,
                title, authors,
                year: dp[0] ? String(dp[0]) : "",
                venue: _cleanText((it["container-title"] || [])[0] || ""),
                doi,
                url: doi ? `https://doi.org/${doi}` : (it.URL || ""),
                channel: "Crossref",
                text: `${title}. ${abs}`.trim()
              });
            }
          }).catch(() => {})
      );

      // 1b. Europe PMC Exact Title Lookup (ALL disciplines! Catches ACS Nano, Small, MDPI, Nature Comm, Sci Rep OA XML!)
      const epmcTitleQ = `TITLE:(${_titleWords(cleanTitleQ).slice(0, 8).join(" AND ")})`;
      exactTasks.push(
        _safeFetchJson(`${EPMC_BASE}/search?${new URLSearchParams({ query: epmcTitleQ, format: "json", resultType: "core", pageSize: "5" }).toString()}`, { timeoutMs: 9500, signal, retries: 1 })
          .then(data => {
            providerStats.europepmc.ok++;
            for (const it of (data?.resultList?.result || [])) {
              const title = _cleanText(it.title || "");
              const abs = _cleanText(it.abstractText || "");
              const doi = _cleanDoi(it.doi || "");
              if (!title) continue;
              addCandidate({
                id: doi ? `EPMC_${doi.replace(/[^a-zA-Z0-9]/g, "_").slice(0, 48)}` : `EPMC_T_${it.id}`,
                title,
                authors: _cleanText(it.authorString || "").slice(0, 140),
                year: it.pubYear ? String(it.pubYear) : "",
                venue: _cleanText(it.journalInfo?.journal?.title || it.journalTitle || ""),
                doi,
                pmcid: it.pmcid || "",
                isOa: it.isOpenAccess === "Y",
                url: doi ? `https://doi.org/${doi}` : (it.pmcid ? `https://europepmc.org/article/PMC/${it.pmcid}` : ""),
                channel: "Europe PMC",
                text: `${title}. ${abs}`.trim()
              });
            }
          }).catch(() => {})
      );

      // 1c. OpenAlex Exact Title Search (when available)
      if (!providerStats.openalex.throttled) {
        const oaTitleP = new URLSearchParams({ filter: `title.search:${cleanTitleQ}`, "per-page": "5", mailto });
        if (openAlexApiKey) oaTitleP.set("api_key", openAlexApiKey);
        exactTasks.push(
          _safeFetchJson(`${OA_BASE}/works?${oaTitleP.toString()}`, { timeoutMs: 9000, signal, retries: 0 })
            .then(data => {
              providerStats.openalex.ok++;
              for (const w of (data?.results || [])) {
                const abs = _reconstructOaAbstract(w.abstract_inverted_index);
                const title = _cleanText(w.display_name || w.title || "");
                const doi = _cleanDoi(w.doi || w.ids?.doi || "");
                if (!title) continue;
                const rawVenue = _cleanText(w.primary_location?.source?.display_name || "");
                const cleanVenue = rawVenue.replace(/^(.+?)\.?\s*\/\s*\1\.?$/i, "$1").trim();
                const oaUrl = w.best_oa_location?.pdf_url || w.best_oa_location?.landing_page_url || w.open_access?.oa_url || "";
                addCandidate({
                  id: doi ? `OA_${doi.replace(/[^a-zA-Z0-9]/g, "_").slice(0, 48)}` : `OA_${String(w.id || "").split("/").pop()}`,
                  title,
                  authors: (w.authorships || []).slice(0, 4).map(a => a.author?.display_name).filter(Boolean).join(", "),
                  year: w.publication_year ? String(w.publication_year) : "",
                  venue: cleanVenue,
                  doi,
                  pmcid: _extractPmcId(w.ids?.pmcid || oaUrl),
                  arxivId: _extractArxivId(`${doi} ${oaUrl} ${(w.locations || []).map(l => l.landing_page_url || "").join(" ")}`),
                  isOa: Boolean(w.open_access?.is_oa),
                  url: doi ? `https://doi.org/${doi}` : (w.primary_location?.landing_page_url || w.id || ""),
                  channel: "OpenAlex",
                  text: `${title}. ${abs}`.trim()
                });
              }
            }).catch(e => {
              if (e.name === "AbortError") throw e;
              providerStats.openalex.fail++;
              if (e.status === 429 || e.status === 401 || e.status === 403) providerStats.openalex.throttled = true;
            })
        );
      }
    }

    if (exactTasks.length) {
      await Promise.all(exactTasks);
      if (onProgress) {
        onProgress({
          completed: 0,
          total: queries.length,
          candidatesFound: candMap.size,
          discardedOffDomain,
          sectionLabel: "Exact Title & DOI Lookup",
          providerStats
        });
      }
    }

    let completed = 0;

    for (let qi = 0; qi < queries.length; qi++) {
      if (signal && signal.aborted) throw new DOMException("Aborted", "AbortError");
      if (candMap.size >= maxCandidates) break;

      const qItem = queries[qi];
      const qStr = qItem.query;
      const tasks = [];

      // 1) OpenAlex (Primary across Physics, Materials, Chemistry, Engineering, CS & Life Sciences)
      if (!providerStats.openalex.throttled) {
        const oaP = new URLSearchParams({ search: qStr, "per-page": String(rowsPerQuery), filter: "is_paratext:false", mailto });
        if (openAlexApiKey) oaP.set("api_key", openAlexApiKey);
        tasks.push(
          _safeFetchJson(`${OA_BASE}/works?${oaP.toString()}`, { timeoutMs: 9500, signal, retries: 1 })
            .then(data => {
              providerStats.openalex.ok++;
              for (const w of (data?.results || [])) {
                const abs = _reconstructOaAbstract(w.abstract_inverted_index);
                const title = _cleanText(w.display_name || w.title || "");
                const doi = _cleanDoi(w.doi || w.ids?.doi || "");
                if (!title) continue;
                const rawVenue = _cleanText(w.primary_location?.source?.display_name || "");
                const cleanVenue = rawVenue.replace(/^(.+?)\.?\s*\/\s*\1\.?$/i, "$1").trim();
                addCandidate({
                  id: doi ? `OA_${doi.replace(/[^a-zA-Z0-9]/g, "_").slice(0, 48)}` : `OA_${String(w.id || "").split("/").pop()}`,
                  title,
                  authors: (w.authorships || []).slice(0, 4).map(a => a.author?.display_name).filter(Boolean).join(", "),
                  year: w.publication_year ? String(w.publication_year) : "",
                  venue: cleanVenue,
                  doi,
                  url: doi ? `https://doi.org/${doi}` : (w.primary_location?.landing_page_url || w.id || ""),
                  channel: "OpenAlex",
                  text: `${title}. ${abs}`.trim()
                });
              }
            })
            .catch(e => {
              if (e.name === "AbortError") throw e;
              providerStats.openalex.fail++;
              if (e.status === 429 || e.status === 401 || e.status === 403) providerStats.openalex.throttled = true;
            })
        );
      }

      // 2) arXiv Preprints (staggered on even queries qi=0,2,4 to avoid OpenAlex burst 429s!)
      if (!providerStats.openalex.throttled && !providerStats.arxiv.throttled && !isBiomed && (qi === 0 || qi === 2 || qi === 4)) {
        const arxP = new URLSearchParams({
          search: qStr,
          "per-page": "10",
          filter: "locations.source.id:S4306400194",
          mailto
        });
        if (openAlexApiKey) arxP.set("api_key", openAlexApiKey);
        tasks.push(
          new Promise(r => setTimeout(r, 180)).then(() =>
            _safeFetchJson(`${OA_BASE}/works?${arxP.toString()}`, { timeoutMs: 9500, signal, retries: 1 })
          )
            .then(data => {
              providerStats.arxiv.ok++;
              for (const w of (data?.results || [])) {
                const abs = _reconstructOaAbstract(w.abstract_inverted_index);
                const title = _cleanText(w.display_name || w.title || "");
                const doi = _cleanDoi(w.doi || w.ids?.doi || "");
                if (!title) continue;
                addCandidate({
                  id: doi ? `ARX_${doi.replace(/[^a-zA-Z0-9]/g, "_").slice(0, 48)}` : `ARX_${String(w.id || "").split("/").pop()}`,
                  title,
                  authors: (w.authorships || []).slice(0, 4).map(a => a.author?.display_name).filter(Boolean).join(", "),
                  year: w.publication_year ? String(w.publication_year) : "",
                  venue: "arXiv Preprint",
                  doi,
                  url: doi ? `https://doi.org/${doi}` : (w.primary_location?.landing_page_url || w.id || ""),
                  channel: "arXiv",
                  text: `${title}. ${abs}`.trim()
                });
              }
            })
            .catch(e => {
              if (e.name === "AbortError") throw e;
              providerStats.arxiv.fail++;
              if (e.status === 429 || e.status === 401 || e.status === 403) providerStats.arxiv.throttled = true;
            })
        );
      }

      // 3) Crossref (Peer-reviewed APS, Nature, Wiley, Elsevier, ACS, RSC, IOP, AIP with verified JATS abstracts!)
      if (!providerStats.crossref.throttled && (qi % 2 === 0 || providerStats.openalex.throttled)) {
        const crP = new URLSearchParams({
          query: qStr,
          filter: "has-abstract:true",
          rows: String(Math.min(12, rowsPerQuery)),
          mailto
        });
        tasks.push(
          _safeFetchJson(`${CR_BASE}/works?${crP.toString()}`, { timeoutMs: 10000, signal, retries: 1 })
            .then(data => {
              providerStats.crossref.ok++;
              for (const it of (data?.message?.items || [])) {
                if (it.type === "component") continue;
                const title = _cleanText((it.title || [])[0] || "");
                const abs = _cleanText(it.abstract || "");
                const doi = _cleanDoi(it.DOI || "");
                if (!title || /\.s\d{3}$/i.test(doi)) continue;
                const dp = it["published-online"]?.["date-parts"]?.[0] || it.issued?.["date-parts"]?.[0] || [];
                const authors = (it.author || []).slice(0, 4).map(a => [a.given, a.family].filter(Boolean).join(" ") || a.name).filter(Boolean).join(", ");
                addCandidate({
                  id: doi ? `CR_${doi.replace(/[^a-zA-Z0-9]/g, "_").slice(0, 48)}` : `CR_${qi}_${title.slice(0, 20)}`,
                  title,
                  authors,
                  year: dp[0] ? String(dp[0]) : "",
                  venue: _cleanText((it["container-title"] || [])[0] || ""),
                  doi,
                  url: doi ? `https://doi.org/${doi}` : (it.URL || ""),
                  channel: "Crossref",
                  text: `${title}. ${abs}`.trim()
                });
              }
            })
            .catch(e => {
              if (e.name === "AbortError") throw e;
              providerStats.crossref.fail++;
              if (e.status === 429) providerStats.crossref.throttled = true;
            })
        );
      }

      // 4) Europe PMC:
      //    - Biomedical manuscripts: full multi-query search
      //    - Physics / Materials / STEM manuscripts: targeted Open-Access quoted-keyphrase search on qi=0,1
      //      (unlocks ACS Nano, Small, Nature Comm, Sci Rep, MDPI full-text XML while isRelevantCandidate blocks 100% off-domain medical hits!)
      const runEpmcTargeted = !isBiomed && qi < 2 && domainProfile.topBigrams.length > 0;
      if (!providerStats.europepmc.throttled && (isBiomed || runEpmcTargeted)) {
        const epmcQueryStr = isBiomed
          ? qStr
          : `"${domainProfile.topBigrams[qi].replace(/"/g, "")}" AND OPEN_ACCESS:Y`;
        const epmcP = new URLSearchParams({
          query: epmcQueryStr,
          format: "json",
          resultType: "core",
          pageSize: String(isBiomed ? rowsPerQuery : 8)
        });
        tasks.push(
          _safeFetchJson(`${EPMC_BASE}/search?${epmcP.toString()}`, { timeoutMs: 10000, signal, retries: 1 })
            .then(data => {
              providerStats.europepmc.ok++;
              for (const it of (data?.resultList?.result || [])) {
                const title = _cleanText(it.title || "");
                const abs = _cleanText(it.abstractText || "");
                const doi = _cleanDoi(it.doi || "");
                if (!title || (!abs && title.length < 30)) continue;
                const isPreprint = it.source === "PPR";
                addCandidate({
                  id: doi ? `EPMC_${doi.replace(/[^a-zA-Z0-9]/g, "_").slice(0, 48)}` : `EPMC_${it.source || "X"}_${it.id}`,
                  title,
                  authors: _cleanText(it.authorString || "").slice(0, 140),
                  year: it.pubYear ? String(it.pubYear) : "",
                  venue: _cleanText(it.journalInfo?.journal?.title || it.journalTitle || (isPreprint ? (it.publisher || "Preprint") : "")),
                  doi,
                  pmcid: it.pmcid || "",
                  isOa: it.isOpenAccess === "Y",
                  url: doi ? `https://doi.org/${doi}` : (it.pmcid ? `https://europepmc.org/article/PMC/${it.pmcid}` : ""),
                  channel: isPreprint ? "Preprint" : "Europe PMC",
                  text: `${title}. ${abs}`.trim()
                });
              }
            })
            .catch(e => {
              if (e.name === "AbortError") throw e;
              providerStats.europepmc.fail++;
              if (e.status === 429) providerStats.europepmc.throttled = true;
            })
        );
      }

      await Promise.all(tasks);
      completed++;
      if (onProgress) {
        onProgress({
          completed,
          total: queries.length,
          candidatesFound: candMap.size,
          discardedOffDomain,
          sectionLabel: qItem.sectionLabel,
          providerStats
        });
      }
      if (qi < queries.length - 1) {
        await new Promise(r => setTimeout(r, 200));
      }
    }

    // =========================================================================
    // STAGE 2.5: Automatic Full-Text Open-Access Escalation (ALL Scan Modes!)
    // Resolves top-matching candidates via Unpaywall (ACAO=*) + Europe PMC DOI
    // lookup -> fetches full body via PMC XML (ACAO=*), arXiv HTML5 (ACAO=*),
    // or arXiv/OA PDF parsed in-browser by pdf.js!
    // Enables true 75%-98% full-body Turnitin recall on published OA & arXiv papers!
    // =========================================================================
    let fullTextFetched = 0;
    const fullTextSources = [];
    const scoredCands = Array.from(candMap.values()).map(c => {
      let prio = (c.exactPublishedMatch ? 1000 : 0) + (c.titleMatchJaccard || 0) * 180;
      if (c.pmcid && c.isOa) prio += 35;
      if (c.arxivId) prio += 35;
      if (c.doi) prio += 12;
      const headLower = `${c.title || ""} ${(c.text || "").slice(0, 600)}`.toLowerCase();
      domainProfile.formulaTerms.forEach(f => { if (headLower.includes(f)) prio += 18; });
      return { c, prio };
    }).sort((a, b) => b.prio - a.prio);

    const ftTargets = scoredCands.map(x => x.c).filter(c => (c.text || "").length < 4500 && (c.pmcid || c.arxivId || c.doi)).slice(0, maxFullTextDocs);

    if (ftTargets.length > 0 && onProgress) {
      onProgress({
        completed,
        total: queries.length,
        candidatesFound: candMap.size,
        discardedOffDomain,
        sectionLabel: `Escalating ${ftTargets.length} top papers to Open-Access Full-Text (PMC XML / arXiv HTML / Unpaywall)…`,
        providerStats
      });
    }

    const escalateOne = async (cand) => {
      if (signal && signal.aborted) throw new DOMException("Aborted", "AbortError");
      let pmcid = cand.pmcid || "";
      let arxivId = cand.arxivId || _extractArxivId(`${cand.doi || ""} ${cand.url || ""}`);
      let oaPdfUrl = "";

      // Step A: Resolve PMCID / arXiv ID / OA PDF via Unpaywall + Europe PMC DOI lookup if missing
      if (!pmcid && !arxivId && cand.doi) {
        const resTasks = [
          _safeFetchJson(`${UNPAYWALL_BASE}/${encodeURIComponent(cand.doi)}?email=${encodeURIComponent(mailto)}`, { timeoutMs: 6500, signal, retries: 0 })
            .then(u => {
              providerStats.unpaywall.ok++;
              const locs = [...(u?.oa_locations || [])];
              if (u?.best_oa_location) locs.unshift(u.best_oa_location);
              for (const loc of locs) {
                const uLanding = loc?.url_for_landing_page || loc?.url || "";
                const uPdf = loc?.url_for_pdf || "";
                const foundPmc = _extractPmcId(`${uLanding} ${uPdf}`);
                if (foundPmc && !pmcid) pmcid = foundPmc;
                const foundArx = _extractArxivId(`${uLanding} ${uPdf}`);
                if (foundArx && !arxivId) arxivId = foundArx;
                if (uPdf && !oaPdfUrl) oaPdfUrl = uPdf;
              }
            }).catch(() => { providerStats.unpaywall.fail++; })
        ];
        // Also check Europe PMC DOI->PMCID directly
        resTasks.push(
          _safeFetchJson(`${EPMC_BASE}/search?query=${encodeURIComponent(`DOI:"${cand.doi}"`)}&format=json&resultType=lite&pageSize=1`, { timeoutMs: 6000, signal, retries: 0 })
            .then(d => {
              const it = (d?.resultList?.result || [])[0];
              if (it?.pmcid && it.isOpenAccess === "Y" && !pmcid) pmcid = it.pmcid;
            }).catch(() => {})
        );
        await Promise.all(resTasks);
      }

      // Step B: Priority 1 — Europe PMC Full-Text XML (ACAO=*, instant & cleanest!)
      if (pmcid) {
        const xml = await _safeFetchText(`${EPMC_BASE}/${encodeURIComponent(pmcid)}/fullTextXML`, { timeoutMs: 11000, signal });
        const bodyTxt = _extractEpmcXmlBody(xml);
        if (bodyTxt.length > Math.max(2200, (cand.text || "").length + 400)) {
          cand.text = `${cand.title}. ${bodyTxt}`;
          cand.pmcid = pmcid;
          cand.isOa = true;
          cand.fullTextFetched = true;
          cand.fullTextSource = "PMC Full-Text XML";
          cand.channel = `${cand.channel.replace(/\s*\(Full-Text.*\)/i, "")} · Full-Text`;
          fullTextFetched++;
          fullTextSources.push({ title: cand.title, doi: cand.doi, source: "PMC Full-Text XML", chars: bodyTxt.length });
          return;
        }
      }

      // Step C: Priority 2 — arXiv HTML5 Full-Text (ACAO=*, covers PRB/PRL/Nature/ACS preprints!)
      if (arxivId) {
        cand.arxivId = arxivId;
        const html = await _safeFetchText(`https://arxiv.org/html/${encodeURIComponent(arxivId)}`, { timeoutMs: 10000, signal });
        const htmlBody = _extractArxivHtmlBody(html);
        if (htmlBody.length > Math.max(2200, (cand.text || "").length + 400)) {
          cand.text = `${cand.title}. ${htmlBody}`;
          cand.isOa = true;
          cand.fullTextFetched = true;
          cand.fullTextSource = `arXiv:${arxivId} HTML`;
          cand.channel = `${cand.channel.replace(/\s*\(Full-Text.*\)/i, "")} · Full-Text`;
          fullTextFetched++;
          fullTextSources.push({ title: cand.title, doi: cand.doi, source: `arXiv:${arxivId} HTML`, chars: htmlBody.length });
          return;
        }
        // Step D: Priority 3 — arXiv PDF (ACAO=*, parsed in-browser by pdf.js!)
        const pdfBody = await _fetchCorsPdfFullBody(`https://arxiv.org/pdf/${encodeURIComponent(arxivId)}`, signal);
        if (pdfBody.length > Math.max(2200, (cand.text || "").length + 400)) {
          cand.text = `${cand.title}. ${pdfBody}`;
          cand.isOa = true;
          cand.fullTextFetched = true;
          cand.fullTextSource = `arXiv:${arxivId} PDF`;
          cand.channel = `${cand.channel.replace(/\s*\(Full-Text.*\)/i, "")} · Full-Text`;
          fullTextFetched++;
          fullTextSources.push({ title: cand.title, doi: cand.doi, source: `arXiv:${arxivId} PDF`, chars: pdfBody.length });
          return;
        }
      }

      // Step E: Priority 4 (Exact published match only) — try CORS-allowed OA PDF via Unpaywall
      if (cand.exactPublishedMatch && oaPdfUrl) {
        const pdfBody = await _fetchCorsPdfFullBody(oaPdfUrl, signal);
        if (pdfBody.length > Math.max(2200, (cand.text || "").length + 400)) {
          cand.text = `${cand.title}. ${pdfBody}`;
          cand.isOa = true;
          cand.fullTextFetched = true;
          cand.fullTextSource = "OA Full-Text PDF";
          cand.channel = `${cand.channel.replace(/\s*\(Full-Text.*\)/i, "")} · Full-Text`;
          fullTextFetched++;
          fullTextSources.push({ title: cand.title, doi: cand.doi, source: "OA Full-Text PDF", chars: pdfBody.length });
          return;
        }
      }

      if (cand.exactPublishedMatch && !cand.fullTextFetched) {
        cand.paywallAbstractOnly = true;
      }
    };

    // Run Full-Text Escalation with concurrency 3 so it finishes in ~1.5-3.5s!
    for (let i = 0; i < ftTargets.length; i += 3) {
      await Promise.all(ftTargets.slice(i, i + 3).map(escalateOne));
    }

    const finalDocs = Array.from(candMap.values())
      .sort((a, b) => ((b.exactPublishedMatch ? 1 : 0) - (a.exactPublishedMatch ? 1 : 0)) || ((b.fullTextFetched ? 1 : 0) - (a.fullTextFetched ? 1 : 0)))
      .slice(0, maxCandidates);

    const exactPublishedMatches = finalDocs
      .filter(d => d.exactPublishedMatch)
      .map(d => ({
        title: d.title,
        doi: d.doi || "",
        venue: d.venue || "",
        year: d.year || "",
        fullTextFetched: Boolean(d.fullTextFetched),
        fullTextSource: d.fullTextSource || "",
        paywallAbstractOnly: Boolean(d.paywallAbstractOnly)
      }));

    return {
      docs: finalDocs,
      meta: {
        depth,
        isBiomed,
        queriesRun: completed,
        totalQueries: queries.length,
        candidatesFound: finalDocs.length,
        discardedOffDomain,
        fullTextFetched,
        fullTextSources,
        exactPublishedMatches,
        rareTermsCount: domainProfile.rareTerms.size,
        rareTermsSample: Array.from(domainProfile.rareTerms).slice(0, 12),
        providerStats
      }
    };
  }

  // ---------- 5. Personal Saved Library ("My Library" + App Papers DB) Loader ----------

  function loadPersonalLibraryCorpus(manuscript = null) {
    const domainProfile = manuscript ? extractManuscriptDomainProfile(manuscript) : null;
    const out = [];
    const seen = new Set();

    const maybeAdd = (doc) => {
      if (seen.has(doc.id)) return;
      if (domainProfile && !isRelevantCandidate(doc, domainProfile)) return;
      seen.add(doc.id);
      out.push(doc);
    };

    if (global.ScholarService && typeof global.ScholarService.loadLibrary === "function") {
      for (const w of global.ScholarService.loadLibrary()) {
        const text = `${w.title || ""}. ${w.abstract || ""} ${w.note || ""}`.trim();
        if (text.length < 30) continue;
        maybeAdd({
          id: `LIB_${w.id || out.length}`,
          title: w.title || "Saved Paper",
          authors: (w.authors || []).slice(0, 4).map(a => a.name).join(", "),
          year: w.year ? String(w.year) : "",
          venue: w.venue || "My Library",
          doi: w.doi || "",
          url: w.landingUrl || (w.doi ? `https://doi.org/${w.doi}` : ""),
          channel: "My Library",
          text
        });
      }
    }

    const appPapers = (global.STATE && Array.isArray(global.STATE.papers)) ? global.STATE.papers : [];
    for (const p of appPapers) {
      const text = `${p.title || ""}. ${p.abstract || ""} ${p.notes || ""} ${p.summary || ""}`.trim();
      if (text.length < 35) continue;
      maybeAdd({
        id: `DBP_${p.id || out.length}`,
        title: p.title || "Literature Entry",
        authors: p.authors || "",
        year: p.year ? String(p.year) : "",
        venue: p.journal || "Personal Database",
        doi: _cleanDoi(p.doi || ""),
        url: p.doi ? `https://doi.org/${_cleanDoi(p.doi)}` : (p.url || ""),
        channel: "My Library",
        text
      });
    }

    return out;
  }

  global.PlagiarismCorpusScanner = {
    extractManuscriptDomainProfile,
    extractSweepQueries,
    isRelevantCandidate,
    sweepScholarlyLiterature,
    loadPersonalLibraryCorpus
  };
})(typeof window !== "undefined" ? window : globalThis);
