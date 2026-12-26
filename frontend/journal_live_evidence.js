// ============================================================================
// Pro AI Journal Finder — Live OpenAlex & Crossref Empirical Evidence Service (v370)
//   1. Queries OpenAlex /works (with Crossref failover) to find real recent peer-reviewed
//      papers published in the past 5 years most similar to the user's manuscript.
//   2. Maps live evidence papers directly onto the 550+ curated journal catalog so each
//      recommended journal displays verifiable "Live Publication Evidence" (DOIs + cites).
//   3. Extracts Title, Abstract, Keywords & Cited-Journal Distribution from uploaded
//      manuscripts (.docx, .pdf, .tex, .md, .txt) or pasted reference lists.
// ============================================================================

(function (global) {
  "use strict";

  const OA_BASE = "https://api.openalex.org";
  const CR_BASE = "https://api.crossref.org";
  const DEFAULT_MAILTO = "lamvt.skku@gmail.com";
  const CACHE_TTL_MS = 10 * 60 * 1000;
  const _evidenceCache = new Map();

  const STOP = new Set([
    "the", "and", "for", "that", "this", "with", "from", "are", "was", "were", "have", "has", "had",
    "not", "but", "can", "all", "one", "our", "out", "into", "over", "also", "more", "than", "then",
    "been", "being", "their", "there", "these", "those", "such", "which", "where", "when", "while",
    "between", "through", "using", "used", "based", "within", "under", "about", "after", "before",
    "study", "work", "paper", "results", "show", "shown", "shows", "reveal", "reveals", "demonstrate",
    "demonstrates", "investigate", "investigated", "properties", "materials", "material", "novel",
    "high", "performance", "effect", "effects", "analysis", "calculation", "calculations", "method",
    "here", "herein", "furthermore", "however", "therefore", "moreover", "thus", "hence", "compared"
  ]);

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

  function _normJournalKey(name) {
    return String(name || "")
      .toLowerCase()
      .replace(/&amp;/g, "and")
      .replace(/&/g, "and")
      .replace(/\bthe\b/g, "")
      .replace(/[^a-z0-9]+/g, "")
      .trim();
  }

  // Common real journal abbreviation aliases used in reference lists
  const REF_ABBREV_MAP = {
    "nat mater": "Nature Materials",
    "nat. mater.": "Nature Materials",
    "nat phys": "Nature Physics",
    "nat. phys.": "Nature Physics",
    "nat nanotechnol": "Nature Nanotechnology",
    "nat. nanotechnol.": "Nature Nanotechnology",
    "nat commun": "Nature Communications",
    "nat. commun.": "Nature Communications",
    "nat energy": "Nature Energy",
    "nat. energy": "Nature Energy",
    "nat catal": "Nature Catalysis",
    "nat. catal.": "Nature Catalysis",
    "nat chem": "Nature Chemistry",
    "nat. chem.": "Nature Chemistry",
    "nat electron": "Nature Electronics",
    "nat photon": "Nature Photonics",
    "sci adv": "Science Advances",
    "sci. adv.": "Science Advances",
    "adv mater": "Advanced Materials",
    "adv. mater.": "Advanced Materials",
    "adv funct mater": "Advanced Functional Materials",
    "adv. funct. mater.": "Advanced Functional Materials",
    "adv energy mater": "Advanced Energy Materials",
    "adv. energy mater.": "Advanced Energy Materials",
    "adv sci": "Advanced Science",
    "adv. sci.": "Advanced Science",
    "phys rev lett": "Physical Review Letters",
    "phys. rev. lett.": "Physical Review Letters",
    "phys rev b": "Physical Review B",
    "phys. rev. b": "Physical Review B",
    "phys rev mater": "Physical Review Materials",
    "phys. rev. mater.": "Physical Review Materials",
    "phys rev x": "Physical Review X",
    "phys. rev. x": "Physical Review X",
    "phys rev appl": "Physical Review Applied",
    "appl phys lett": "Applied Physics Letters",
    "appl. phys. lett.": "Applied Physics Letters",
    "j appl phys": "Journal of Applied Physics",
    "j. appl. phys.": "Journal of Applied Physics",
    "j chem phys": "The Journal of Chemical Physics",
    "j. chem. phys.": "The Journal of Chemical Physics",
    "j am chem soc": "Journal of the American Chemical Society",
    "j. am. chem. soc.": "Journal of the American Chemical Society",
    "acs nano": "ACS Nano",
    "nano lett": "Nano Letters",
    "nano lett.": "Nano Letters",
    "chem mater": "Chemistry of Materials",
    "chem. mater.": "Chemistry of Materials",
    "j phys chem c": "The Journal of Physical Chemistry C",
    "j. phys. chem. c": "The Journal of Physical Chemistry C",
    "j phys chem lett": "The Journal of Physical Chemistry Letters",
    "j. phys. chem. lett.": "The Journal of Physical Chemistry Letters",
    "acs appl mater interfaces": "ACS Applied Materials & Interfaces",
    "acs catal": "ACS Catalysis",
    "acs energy lett": "ACS Energy Letters",
    "energy environ sci": "Energy & Environmental Science",
    "energy environ. sci.": "Energy & Environmental Science",
    "j mater chem a": "Journal of Materials Chemistry A",
    "j. mater. chem. a": "Journal of Materials Chemistry A",
    "j mater chem c": "Journal of Materials Chemistry C",
    "j. mater. chem. c": "Journal of Materials Chemistry C",
    "mater horiz": "Materials Horizons",
    "phys chem chem phys": "Physical Chemistry Chemical Physics",
    "comput mater sci": "Computational Materials Science",
    "comput. mater. sci.": "Computational Materials Science",
    "comput phys commun": "Computer Physics Communications",
    "appl surf sci": "Applied Surface Science",
    "appl. surf. sci.": "Applied Surface Science",
    "acta mater": "Acta Materialia",
    "acta mater.": "Acta Materialia",
    "scripta mater": "Scripta Materialia",
    "j power sources": "Journal of Power Sources",
    "j alloys compd": "Journal of Alloys and Compounds",
    "solid state ionics": "Solid State Ionics",
    "ceram int": "Ceramics International",
    "j eur ceram soc": "Journal of the European Ceramic Society",
    "j am ceram soc": "Journal of the American Ceramic Society",
    "energy storage mater": "Energy Storage Materials",
    "nano energy": "Nano Energy",
    "npj comput mater": "npj Computational Materials",
    "npj 2d mater appl": "npj 2D Materials and Applications",
    "j materiomics": "Journal of Materiomics",
    "j mater sci technol": "Journal of Materials Science & Technology",
    "chem eng j": "Chemical Engineering Journal",
    "appl catal b": "Applied Catalysis B: Environment and Energy",
    "int j hydrogen energy": "International Journal of Hydrogen Energy"
  };

  // ---------- 1. Keyphrase Extraction for Live Scholarly Queries ----------

  function extractSearchKeyphrases(title, abstract, keywords = "") {
    const cleanTitle = String(title || "").replace(/[()[\]{}:;"'<>]/g, " ").replace(/\s+/g, " ").trim();
    const titleWords = cleanTitle.split(/\s+/).filter(w => w.length >= 3 && !STOP.has(w.toLowerCase()));
    const q1 = titleWords.slice(0, 9).join(" ");

    // Build secondary topic query from highest-signal terms in abstract + user keywords
    const text = `${keywords} ${abstract}`;
    const tokens = text.match(/[A-Za-z][A-Za-z0-9-]{2,}/g) || [];
    const freq = new Map();
    for (const raw of tokens) {
      const lw = raw.toLowerCase();
      if (STOP.has(lw) || lw.length < 4) continue;
      // Boost formulas, acronyms & domain words
      const boost = /[0-9]/.test(raw) || /^[A-Z]{2,6}$/.test(raw) ? 2.2 : 1.0;
      freq.set(raw, (freq.get(raw) || 0) + boost);
    }
    const topAbsTerms = Array.from(freq.entries())
      .sort((a, b) => b[1] - a[1])
      .map(x => x[0])
      .filter((t, i, arr) => arr.findIndex(z => z.toLowerCase() === t.toLowerCase()) === i)
      .slice(0, 7);
    const q2 = topAbsTerms.join(" ");

    const queries = [q1, q2].filter(q => q && q.split(/\s+/).length >= 3);
    return Array.from(new Set(queries));
  }

  async function _safeJson(url, { timeoutMs = 10500, signal = null } = {}) {
    if (signal && signal.aborted) throw new DOMException("Aborted", "AbortError");
    const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
    const onAbort = () => { if (ctrl) ctrl.abort(); };
    if (signal && ctrl) signal.addEventListener("abort", onAbort, { once: true });
    try {
      const r = await fetch(url, { headers: { "Accept": "application/json" }, signal: ctrl ? ctrl.signal : undefined });
      if (!r.ok) {
        const err = new Error(`HTTP ${r.status}`);
        err.status = r.status;
        throw err;
      }
      return await r.json();
    } finally {
      if (timer) clearTimeout(timer);
      if (signal) signal.removeEventListener("abort", onAbort);
    }
  }

  // ---------- 2. Live OpenAlex /works + Crossref Empirical Venue Sweep ----------

  async function fetchLiveJournalEvidence(title, abstract, opts = {}) {
    const { keywords = "", signal = null, catalog = global.JOURNALS_CATALOG || [] } = opts;
    const queries = extractSearchKeyphrases(title, abstract, keywords);
    const cacheKey = queries.join(" || ").toLowerCase();
    const cached = _evidenceCache.get(cacheKey);
    if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
      return cached.data;
    }

    const { mailto, openAlexApiKey } = _getSettings();
    const fromYear = Math.max(2020, new Date().getFullYear() - 5);
    const works = [];
    const seenWorkKeys = new Set();
    const providerStatus = { openalex: "idle", crossref: "idle" };

    const addWork = (w) => {
      if (!w || !w.title || !w.venue) return;
      const k = w.doi ? `doi:${w.doi.toLowerCase()}` : `t:${w.title.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 60)}`;
      if (seenWorkKeys.has(k)) return;
      seenWorkKeys.add(k);
      works.push(w);
    };

    // 1) Primary: OpenAlex /works (last 5 years)
    let oaThrottled = false;
    for (const q of queries.slice(0, 2)) {
      if (oaThrottled) break;
      try {
        const params = new URLSearchParams({
          search: q,
          filter: `from_publication_date:${fromYear}-01-01,type:article`,
          "per-page": "30",
          select: "id,doi,title,publication_year,cited_by_count,primary_location,authorships"
        });
        if (openAlexApiKey) params.set("api_key", openAlexApiKey);
        else if (mailto) params.set("mailto", mailto);

        const data = await _safeJson(`${OA_BASE}/works?${params.toString()}`, { signal });
        providerStatus.openalex = "ok";
        for (const item of (data?.results || [])) {
          const src = item.primary_location?.source;
          const venue = _cleanText(src?.display_name || "");
          if (!venue) continue;
          const doi = String(item.doi || "").replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, "");
          const authors = (item.authorships || []).slice(0, 3).map(a => a.author?.display_name).filter(Boolean).join(", ");
          addWork({
            title: _cleanText(item.title || ""),
            year: item.publication_year || "",
            citations: item.cited_by_count || 0,
            doi,
            url: doi ? `https://doi.org/${doi}` : (item.id || ""),
            venue,
            venueId: src?.id || "",
            authors: authors || "Research Authors",
            provider: "OpenAlex"
          });
        }
      } catch (err) {
        if (err && err.name === "AbortError") throw err;
        if (err && (err.status === 429 || err.status === 403 || err.status === 401)) {
          oaThrottled = true;
          providerStatus.openalex = err.status === 429 ? "rate_limited" : "auth_error";
        } else {
          providerStatus.openalex = "error";
        }
      }
    }

    // 2) Secondary / Enrichment: Crossref /works (runs if OpenAlex found < 25 papers or failed)
    if (works.length < 28 && queries[0]) {
      try {
        const params = new URLSearchParams({
          query: queries[0],
          rows: "25",
          filter: `from-pub-date:${fromYear}-01-01,type:journal-article`,
          mailto: mailto || DEFAULT_MAILTO
        });
        const data = await _safeJson(`${CR_BASE}/works?${params.toString()}`, { signal });
        providerStatus.crossref = "ok";
        for (const item of (data?.message?.items || [])) {
          const venue = _cleanText((item["container-title"] || [])[0] || "");
          const wTitle = _cleanText((item.title || [])[0] || "");
          if (!venue || !wTitle) continue;
          const doi = item.DOI || "";
          const yr = item.published?.["date-parts"]?.[0]?.[0] || item.created?.["date-parts"]?.[0]?.[0] || "";
          const authors = (item.author || []).slice(0, 3).map(a => [a.given, a.family].filter(Boolean).join(" ")).filter(Boolean).join(", ");
          addWork({
            title: wTitle,
            year: yr,
            citations: item["is-referenced-by-count"] || 0,
            doi,
            url: doi ? `https://doi.org/${doi}` : (item.URL || ""),
            venue,
            venueId: "",
            authors: authors || "Research Authors",
            provider: "Crossref"
          });
        }
      } catch (err) {
        if (err && err.name === "AbortError") throw err;
        providerStatus.crossref = "error";
      }
    }

    // 3) Map live papers back to our curated catalog (by normalized name + prefix/alias)
    const catalogByKey = new Map();
    for (const j of catalog) {
      catalogByKey.set(_normJournalKey(j.name), j);
    }

    const byJournalId = {}; // journalId -> { count, maxCites, papers: [...] }
    const discoveredVenues = new Map(); // normalizedVenue -> { venue, count, papers }

    for (const w of works) {
      const vKey = _normJournalKey(w.venue);
      let matchedJ = catalogByKey.get(vKey);
      if (!matchedJ) {
        // Fuzzy contains match for minor publisher subtitle variations (e.g. "Applied Catalysis B: Environmental")
        for (const [ck, cj] of catalogByKey.entries()) {
          if (ck.length >= 10 && vKey.length >= 10 && (ck.startsWith(vKey) || vKey.startsWith(ck))) {
            matchedJ = cj;
            break;
          }
        }
      }

      if (matchedJ) {
        if (!byJournalId[matchedJ.id]) {
          byJournalId[matchedJ.id] = { journalId: matchedJ.id, count: 0, totalCites: 0, papers: [] };
        }
        const entry = byJournalId[matchedJ.id];
        entry.count++;
        entry.totalCites += Number(w.citations || 0);
        if (entry.papers.length < 5) entry.papers.push(w);
      }

      const dv = discoveredVenues.get(vKey) || { venue: w.venue, count: 0, papers: [] };
      dv.count++;
      if (dv.papers.length < 4) dv.papers.push(w);
      discoveredVenues.set(vKey, dv);
    }

    // Sort papers inside each journal bucket by citations & recency
    Object.values(byJournalId).forEach(entry => {
      entry.papers.sort((a, b) => (b.citations || 0) - (a.citations || 0) || (b.year || 0) - (a.year || 0));
    });

    const topLiveVenues = Array.from(discoveredVenues.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 12);

    const result = {
      queries,
      totalWorksFetched: works.length,
      matchedCatalogJournals: Object.keys(byJournalId).length,
      byJournalId,
      topLiveVenues,
      providerStatus,
      fetchedAt: new Date().toISOString()
    };

    _evidenceCache.set(cacheKey, { ts: Date.now(), data: result });
    return result;
  }

  // ---------- 3. Cited-Journal Distribution Analyzer (Reference List + File Upload) ----------

  function analyzeCitedJournals(referenceText, catalog = global.JOURNALS_CATALOG || []) {
    const raw = String(referenceText || "").trim();
    if (raw.length < 15) return { totalMatchedCitations: 0, countsByJournalId: {}, topCited: [] };

    const low = raw.toLowerCase();
    const countsByJournalId = {};
    const nameToJournal = new Map();
    for (const j of catalog) {
      nameToJournal.set(j.name.toLowerCase(), j);
    }

    // 1) Check canonical abbreviations first
    for (const [abbr, fullName] of Object.entries(REF_ABBREV_MAP)) {
      const targetJ = nameToJournal.get(fullName.toLowerCase());
      if (!targetJ) continue;
      const esc = abbr.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const matches = low.match(new RegExp(`(?:^|[^a-z])${esc}(?:$|[^a-z])`, "g"));
      if (matches && matches.length) {
        countsByJournalId[targetJ.id] = (countsByJournalId[targetJ.id] || 0) + matches.length;
      }
    }

    // 2) Check full journal names (>= 7 chars to avoid false hits on generic single words like "Science" inside "Materials Science")
    for (const j of catalog) {
      const jn = j.name.toLowerCase();
      if (jn.length < 7) continue;
      if (jn === "science" || jn === "nature" || jn === "matter" || jn === "device" || jn === "energy" || jn === "carbon" || jn === "vacuum" || jn === "optics" || jn === "physics" || jn === "solids" || jn === "polymer" || jn === "silicon") {
        // Require year/volume boundary for single-word flagship titles (e.g. "Nature 591," or "Science 370 (2020)")
        const singleRe = new RegExp(`(?:^|[.,;\\s])${jn.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}[.,]?\\s+(?:\\d{2,4}|\\(\\d{4}\\))`, "gi");
        const m = raw.match(singleRe);
        if (m && m.length) countsByJournalId[j.id] = Math.max(countsByJournalId[j.id] || 0, m.length);
        continue;
      }
      const esc = jn.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const m = low.match(new RegExp(`(?:^|[^a-z])${esc}(?:$|[^a-z])`, "g"));
      if (m && m.length) {
        countsByJournalId[j.id] = Math.max(countsByJournalId[j.id] || 0, m.length);
      }
    }

    let totalMatchedCitations = 0;
    const topCited = [];
    for (const [jid, cnt] of Object.entries(countsByJournalId)) {
      totalMatchedCitations += cnt;
      const j = catalog.find(x => x.id === jid);
      if (j) topCited.push({ journalId: jid, name: j.name, publisher: j.publisher, count: cnt });
    }
    topCited.sort((a, b) => b.count - a.count);

    return { totalMatchedCitations, countsByJournalId, topCited: topCited.slice(0, 12) };
  }

  async function extractManuscriptForJournalFinder(file) {
    if (!global.PlagiarismDocParser) {
      throw new Error("Document parser module not loaded.");
    }
    const extracted = await global.PlagiarismDocParser.extractDocumentFromFile(file);
    const parsed = global.PlagiarismDocParser.parseManuscriptStructure(extracted.text, extracted.name);

    const paras = parsed.paragraphs || [];
    const titlePara = paras.find(p => p.sectionKey === "title" && p.text.length >= 12) || paras[0];
    const absParas = paras.filter(p => p.sectionKey === "abstract" && !p.isHeading);
    const refParas = paras.filter(p => p.isReference && !p.isHeading);

    // Extract keywords line if present
    let keywords = "";
    const kwMatch = extracted.text.match(/(?:keywords|index terms)\s*[:—-]\s*([^\n]{5,240})/i);
    if (kwMatch) keywords = kwMatch[1].trim();

    let abstractText = absParas.map(p => p.text).join(" ").trim();
    if (!abstractText) {
      // Fallback: first 2 body paragraphs after title
      abstractText = paras.filter(p => p !== titlePara && !p.isHeading && !p.isReference).slice(0, 2).map(p => p.text).join(" ").slice(0, 1800);
    }

    return {
      fileName: extracted.name,
      format: extracted.format,
      title: (titlePara?.text || "").replace(/^#+\s*/, "").slice(0, 220),
      abstract: abstractText.slice(0, 2600),
      keywords,
      referencesText: refParas.map(p => p.text).join("\n").slice(0, 18000),
      totalWords: parsed.totalWords
    };
  }

  global.JournalLiveEvidenceService = {
    extractSearchKeyphrases,
    fetchLiveJournalEvidence,
    analyzeCitedJournals,
    extractManuscriptForJournalFinder
  };
})(window);
