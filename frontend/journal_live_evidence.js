// ============================================================================
// Pro AI Journal Finder — Live Scholarly Evidence & Full-Manuscript Deep Parser (v375)
//   1. Queries OpenAlex /works (with Crossref failover) to find real recent peer-reviewed
//      papers published in the past 5 years, with strict venue-name normalization
//      (fixes "Physical review. B./Physical review. B" -> "Physical Review B").
//   2. Full-Manuscript Deep Structural Parser (Mode 2): segments Title, Authors,
//      Affiliations, Corresponding Author/Email, Abstract, Keywords, Introduction,
//      Methods, Results & Discussion, Conclusions, Acknowledgements, Figure/Table/Eq
//      counts, Full Bibliography Cited-Journal Distribution, Reference Recency %,
//      and Full-Text Modality & Evidence Strength Audit!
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

  const LOWER_TITLE_WORDS = new Set(["of", "and", "in", "on", "for", "to", "the", "a", "an", "at", "by", "from", "with", "de", "la", "et"]);
  const PRESERVE_ACRONYMS = {
    "acs": "ACS", "aps": "APS", "rsc": "RSC", "ieee": "IEEE", "iop": "IOP", "aip": "AIP",
    "pnas": "PNAS", "jacs": "JACS", "2d": "2D", "3d": "3D", "npj": "npj", "prl": "PRL",
    "prb": "PRB", "prm": "PRM", "prx": "PRX", "apl": "APL", "stam": "STAM", "joss": "JOSS",
    "iucrj": "IUCrJ", "dna": "DNA", "rna": "RNA", "ai": "AI", "spie": "SPIE", "siam": "SIAM",
    "plos": "PLOS", "wires": "WIREs", "escience": "eScience", "infomat": "InfoMat", "smartmat": "SmartMat",
    "a": "A", "b": "B", "c": "C", "d": "D", "e": "E", "x": "X", "r": "R"
  };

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

  /**
   * Fixes malformed OpenAlex / Crossref venue strings such as:
   *   "Physical review. B./Physical review. B" -> "Physical Review B"
   *   "Physical review. B, Condensed matter and materials physics" -> "Physical Review B"
   *   "Journal of materials chemistry. A" -> "Journal of Materials Chemistry A"
   */
  function normalizeVenueName(rawVenue) {
    let s = _cleanText(rawVenue || "");
    if (!s) return "";
    // 1) Deduplicate slash-repeated venue names ("X./X" or "X / X")
    if (s.includes("/")) {
      const parts = s.split("/").map(p => p.trim().replace(/\.+$/, "").trim()).filter(Boolean);
      if (parts.length >= 2) {
        const k0 = parts[0].toLowerCase().replace(/[^a-z0-9]/g, "");
        const k1 = parts[1].toLowerCase().replace(/[^a-z0-9]/g, "");
        if (k0 === k1 || k0.startsWith(k1) || k1.startsWith(k0)) {
          s = parts[0].length <= parts[1].length ? parts[0] : parts[1];
        }
      }
    }
    // 2) Clean APS legacy comma subtitles & stray periods before section letters ("Physical review. B." -> "Physical review B")
    s = s
      .replace(/^Physical\s+review\.?\s+([A-EX])(?:\.|,.*)?$/i, (_, sec) => `Physical Review ${sec.toUpperCase()}`)
      .replace(/\.\s+([A-EX])\.?$/i, (_, sec) => ` ${sec.toUpperCase()}`)
      .replace(/\.+$/, "")
      .replace(/\s+/g, " ")
      .trim();

    // 3) Smart scientific title-casing ONLY if the string looks sentence-cased (e.g., "Physical review letters")
    const words = s.split(" ");
    const lowerContentWords = words.slice(1).filter(w => /^[a-z]{3,}$/.test(w) && !LOWER_TITLE_WORDS.has(w)).length;
    if (lowerContentWords >= 1) {
      s = words.map((w, idx) => {
        const cleanLow = w.toLowerCase().replace(/[.:,;]+$/, "");
        if (PRESERVE_ACRONYMS[cleanLow]) {
          return w.replace(new RegExp(cleanLow, "i"), PRESERVE_ACRONYMS[cleanLow]).replace(/\.$/, "");
        }
        if (idx > 0 && LOWER_TITLE_WORDS.has(cleanLow)) return cleanLow;
        if (/^[A-Z0-9-]{2,}$/.test(w)) return w; // Already acronym
        return w.charAt(0).toUpperCase() + w.slice(1);
      }).join(" ");
    }
    return s.replace(/\s+/g, " ").trim();
  }

  function _normJournalKey(name) {
    return normalizeVenueName(name)
      .toLowerCase()
      .replace(/&amp;/g, "and")
      .replace(/&/g, "and")
      .replace(/\bthe\b/g, "")
      .replace(/[^a-z0-9]+/g, "")
      .trim();
  }

  // Expanded real journal abbreviation aliases used in physics, chemistry & materials bibliographies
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
    "nat. electron.": "Nature Electronics",
    "nat photon": "Nature Photonics",
    "nat. photon.": "Nature Photonics",
    "nat rev mater": "Nature Reviews Materials",
    "nat rev phys": "Nature Reviews Physics",
    "nat comput sci": "Nature Computational Science",
    "sci adv": "Science Advances",
    "sci. adv.": "Science Advances",
    "sci rep": "Scientific Reports",
    "sci. rep.": "Scientific Reports",
    "commun phys": "Communications Physics",
    "commun mater": "Communications Materials",
    "commun chem": "Communications Chemistry",
    "adv mater": "Advanced Materials",
    "adv. mater.": "Advanced Materials",
    "adv funct mater": "Advanced Functional Materials",
    "adv. funct. mater.": "Advanced Functional Materials",
    "adv energy mater": "Advanced Energy Materials",
    "adv. energy mater.": "Advanced Energy Materials",
    "adv sci": "Advanced Science",
    "adv. sci.": "Advanced Science",
    "adv electron mater": "Advanced Electronic Materials",
    "adv opt mater": "Advanced Optical Materials",
    "adv theory simul": "Advanced Theory and Simulations",
    "phys rev lett": "Physical Review Letters",
    "phys. rev. lett.": "Physical Review Letters",
    "phys rev b": "Physical Review B",
    "phys. rev. b": "Physical Review B",
    "phys rev mater": "Physical Review Materials",
    "phys. rev. mater.": "Physical Review Materials",
    "phys rev x": "Physical Review X",
    "phys. rev. x": "Physical Review X",
    "phys rev appl": "Physical Review Applied",
    "phys. rev. appl.": "Physical Review Applied",
    "phys rev res": "Physical Review Research",
    "rev mod phys": "Reviews of Modern Physics",
    "appl phys lett": "Applied Physics Letters",
    "appl. phys. lett.": "Applied Physics Letters",
    "j appl phys": "Journal of Applied Physics",
    "j. appl. phys.": "Journal of Applied Physics",
    "j chem phys": "The Journal of Chemical Physics",
    "j. chem. phys.": "The Journal of Chemical Physics",
    "j am chem soc": "Journal of the American Chemical Society",
    "j. am. chem. soc.": "Journal of the American Chemical Society",
    "angew chem": "Angewandte Chemie International Edition",
    "acs nano": "ACS Nano",
    "nano lett": "Nano Letters",
    "nano lett.": "Nano Letters",
    "chem mater": "Chemistry of Materials",
    "chem. mater.": "Chemistry of Materials",
    "j phys chem c": "The Journal of Physical Chemistry C",
    "j. phys. chem. c": "The Journal of Physical Chemistry C",
    "j phys chem lett": "The Journal of Physical Chemistry Letters",
    "j. phys. chem. lett.": "The Journal of Physical Chemistry Letters",
    "j chem theory comput": "Journal of Chemical Theory and Computation",
    "acs appl mater interfaces": "ACS Applied Materials & Interfaces",
    "acs appl nano mater": "ACS Applied Nano Materials",
    "acs appl electron mater": "ACS Applied Electronic Materials",
    "acs catal": "ACS Catalysis",
    "acs energy lett": "ACS Energy Letters",
    "acs photonics": "ACS Photonics",
    "energy environ sci": "Energy & Environ. Sci.",
    "energy environ. sci.": "Energy & Environ. Sci.",
    "j mater chem a": "Journal of Materials Chemistry A",
    "j. mater. chem. a": "Journal of Materials Chemistry A",
    "j mater chem c": "Journal of Materials Chemistry C",
    "j. mater. chem. c": "Journal of Materials Chemistry C",
    "mater horiz": "Materials Horizons",
    "nanoscale horiz": "Nanoscale Horizons",
    "phys chem chem phys": "Physical Chemistry Chemical Physics",
    "chem soc rev": "Chemical Society Reviews",
    "chem rev": "Chemical Reviews",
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
    "solid state commun": "Solid State Communications",
    "ceram int": "Ceramics International",
    "j eur ceram soc": "Journal of the European Ceramic Society",
    "j am ceram soc": "Journal of the American Ceramic Society",
    "energy storage mater": "Energy Storage Materials",
    "nano energy": "Nano Energy",
    "nano res": "Nano Research",
    "mater today": "Materials Today",
    "mater today phys": "Materials Today Physics",
    "mater today energy": "Materials Today Energy",
    "npj comput mater": "npj Computational Materials",
    "npj 2d mater appl": "npj 2D Materials and Applications",
    "2d mater": "2D Materials",
    "j phys condens matter": "Journal of Physics: Condensed Matter",
    "j phys d appl phys": "Journal of Physics D: Applied Physics",
    "new j phys": "New Journal of Physics",
    "j materiomics": "Journal of Materiomics",
    "j mater sci technol": "Journal of Materials Science & Technology",
    "chem eng j": "Chemical Engineering Journal",
    "appl catal b": "Applied Catalysis B: Environment and Energy",
    "int j hydrogen energy": "International Journal of Hydrogen Energy",
    "proc natl acad sci": "PNAS"
  };

  // ---------- 1. Keyphrase Extraction for Live Scholarly Queries ----------

  function extractSearchKeyphrases(title, abstract, keywords = "") {
    const cleanTitle = String(title || "").replace(/[()[\]{}:;"'<>]/g, " ").replace(/\s+/g, " ").trim();
    const titleWords = cleanTitle.split(/\s+/).filter(w => w.length >= 3 && !STOP.has(w.toLowerCase()));
    const q1 = titleWords.slice(0, 9).join(" ");

    const text = `${keywords} ${abstract}`;
    const tokens = text.match(/[A-Za-z][A-Za-z0-9-]{2,}/g) || [];
    const freq = new Map();
    for (const raw of tokens) {
      const lw = raw.toLowerCase();
      if (STOP.has(lw) || lw.length < 4) continue;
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
      w.venue = normalizeVenueName(w.venue);
      if (!w.venue) return;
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
          const venue = normalizeVenueName(src?.display_name || "");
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

    // 2) Secondary / Enrichment: Crossref /works (runs if OpenAlex found < 28 papers or throttled)
    if (works.length < 28 && queries[0]) {
      try {
        const params = new URLSearchParams({
          query: queries[0],
          rows: "30",
          filter: `from-pub-date:${fromYear}-01-01,type:journal-article`,
          mailto: mailto || DEFAULT_MAILTO
        });
        const data = await _safeJson(`${CR_BASE}/works?${params.toString()}`, { signal });
        providerStatus.crossref = "ok";
        for (const item of (data?.message?.items || [])) {
          const venue = normalizeVenueName((item["container-title"] || [])[0] || "");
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

    // 3) Map live papers back to curated catalog & deduplicate clean venue names
    const catalogByKey = new Map();
    for (const j of catalog) {
      catalogByKey.set(_normJournalKey(j.name), j);
    }

    const byJournalId = {};
    const discoveredVenues = new Map();

    for (const w of works) {
      const vKey = _normJournalKey(w.venue);
      let matchedJ = catalogByKey.get(vKey);
      if (!matchedJ) {
        for (const [ck, cj] of catalogByKey.entries()) {
          if (ck.length >= 10 && vKey.length >= 10 && (ck.startsWith(vKey) || vKey.startsWith(ck))) {
            matchedJ = cj;
            break;
          }
        }
      }

      const canonicalName = matchedJ ? matchedJ.name : w.venue;
      const canonicalKey = _normJournalKey(canonicalName);
      w.venue = canonicalName;

      if (matchedJ) {
        if (!byJournalId[matchedJ.id]) {
          byJournalId[matchedJ.id] = { journalId: matchedJ.id, count: 0, totalCites: 0, papers: [] };
        }
        const entry = byJournalId[matchedJ.id];
        entry.count++;
        entry.totalCites += Number(w.citations || 0);
        if (entry.papers.length < 5) entry.papers.push(w);
      }

      const dv = discoveredVenues.get(canonicalKey) || { venue: canonicalName, count: 0, papers: [] };
      dv.count++;
      if (dv.papers.length < 4) dv.papers.push(w);
      discoveredVenues.set(canonicalKey, dv);
    }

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

  // ---------- 3. Cited-Journal Distribution & Reference Recency Analyzer ----------

  function analyzeCitedJournals(referenceText, catalog = global.JOURNALS_CATALOG || []) {
    const raw = String(referenceText || "").trim();
    if (raw.length < 15) {
      return {
        totalMatchedCitations: 0,
        referenceCount: 0,
        recentRefsCount: 0,
        referenceRecencyPct: 0,
        countsByJournalId: {},
        topCited: []
      };
    }

    const low = raw.toLowerCase();
    const countsByJournalId = {};
    const nameToJournal = new Map();
    for (const j of catalog) {
      nameToJournal.set(j.name.toLowerCase(), j);
      nameToJournal.set(_normJournalKey(j.name), j);
    }

    // Estimate total reference entries & publication-year recency (last 5 years)
    const refLines = raw.split(/\r?\n+/).map(l => l.trim()).filter(l => l.length > 18);
    const numberedMatches = raw.match(/(?:^|\n)\s*(?:\[\d{1,3}\]|\d{1,3}\.)\s+/g);
    const referenceCount = Math.max(refLines.length, numberedMatches ? numberedMatches.length : 0);

    const curYear = new Date().getFullYear();
    const minRecentYear = curYear - 5;
    const yearsFound = (raw.match(/\b(19[5-9]\d|20[0-2]\d)\b/g) || []).map(Number).filter(y => y <= curYear + 1);
    const recentRefsCount = yearsFound.filter(y => y >= minRecentYear).length;
    const referenceRecencyPct = yearsFound.length
      ? Math.round((recentRefsCount / yearsFound.length) * 100)
      : 0;

    // 1) Check canonical abbreviations
    for (const [abbr, fullName] of Object.entries(REF_ABBREV_MAP)) {
      const targetJ = nameToJournal.get(fullName.toLowerCase()) || nameToJournal.get(_normJournalKey(fullName));
      if (!targetJ) continue;
      const esc = abbr.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const matches = low.match(new RegExp(`(?:^|[^a-z])${esc}(?:$|[^a-z])`, "g"));
      if (matches && matches.length) {
        countsByJournalId[targetJ.id] = (countsByJournalId[targetJ.id] || 0) + matches.length;
      }
    }

    // 2) Check full journal names
    const singleWordAmbiguous = new Set(["science", "nature", "matter", "device", "energy", "carbon", "vacuum", "optics", "physics", "solids", "polymer", "silicon", "fuel", "small", "chem", "joule", "metals", "sensors", "crystals", "polymers", "materials", "batteries", "catalysts", "tungsten"]);
    for (const j of catalog) {
      const jn = j.name.toLowerCase();
      if (jn.length < 5) continue;
      if (singleWordAmbiguous.has(jn)) {
        const singleRe = new RegExp(`(?:^|[.,;\\s])${jn.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}[.,]?\\s+(?:\\d{1,4}|\\(\\d{4}\\))`, "gi");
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

    return {
      totalMatchedCitations,
      referenceCount,
      recentRefsCount,
      referenceRecencyPct,
      countsByJournalId,
      topCited: topCited.slice(0, 12)
    };
  }

  // ---------- 4. Mode 2 Deep Full-Manuscript Structural & Modality Audit ----------

  const EXP_FULL_PATTERNS = [
    /\b(?:TEM|HRTEM|HAADF-STEM|STEM|SEM|AFM|STM|STS|PFM|XRD|GIXRD|XPS|UPS|ARPES|EDS|EDX|EELS|SAED)\b/g,
    /\b(?:Raman\s+spectroscop|photoluminescence|electroluminescence|cathodoluminescence|spectroscopic\s+ellipsometry)\b/gi,
    /\b(?:synthesized|fabricated|grown\s+by|deposited\s+by|exfoliated|annealed|sintered|CVD|PVD|MBE|ALD|PLD|magnetron\s+sputtering)\b/gi,
    /\b(?:in[- ]situ|operando|cyclic\s+voltammetry|electrochemical\s+impedance|EIS|galvanostatic|coin\s+cell|pouch\s+cell|symmetrical\s+cell)\b/gi,
    /\b(?:measured|experimentally\s+(?:observed|verified|demonstrated|confirmed)|transistor\s+device|field-effect\s+transistor|Hall\s+bar|transport\s+measurement)\b/gi
  ];

  const THEORY_FULL_PATTERNS = [
    /\b(?:density\s+functional\s+theory|first-principles|ab\s+initio|DFT\+U|DFT-D[23]|HSE06|GW|BSE|DMFT|TDDFT)\b/gi,
    /\b(?:VASP|CASTEP|Quantum\s+ESPRESSO|WIEN2k|ABINIT|SIESTA|CP2K|LAMMPS|Phonopy|Wannier90|Materials\s+Studio)\b/gi,
    /\b(?:Monkhorst[- ]Pack|plane-wave\s+(?:kinetic\s+)?energy\s+cutoff|pseudopotential|PAW|GGA-PBE|Perdew[- ]Burke[- ]Ernzerhof)\b/gi,
    /\b(?:AIMD|molecular\s+dynamics|Monte\s+Carlo|CI-NEB|nudged\s+elastic\s+band|tight-binding|k\.p\s+model|Boltzmann\s+transport|Berry\s+curvature)\b/gi
  ];

  const RIGOR_PATTERNS = [
    /\b(?:error\s+bars?|standard\s+deviation|uncertainty|reproducib|control\s+sample|benchmark(?:ed|ing)?|convergence\s+test)\b/gi,
    /\b(?:\d+\s*(?:cycles|hours|days)|statistical|confidence\s+interval|cross-validation)\b/gi
  ];

  function _countPatternHits(text, patterns) {
    const matchedTerms = new Set();
    let total = 0;
    for (const re of patterns) {
      const m = text.match(re) || [];
      total += m.length;
      m.slice(0, 15).forEach(x => matchedTerms.add(x.trim()));
    }
    return { total, unique: Array.from(matchedTerms).slice(0, 10) };
  }

  function _countMaxNumberedAsset(text, re) {
    let maxN = 0;
    const seen = new Set();
    let m;
    const gRe = new RegExp(re.source, re.flags.includes("g") ? re.flags : re.flags + "g");
    while ((m = gRe.exec(text)) !== null) {
      const num = parseInt(m[1], 10);
      if (Number.isFinite(num) && num >= 1 && num <= 45) {
        seen.add(num);
        if (num > maxN) maxN = num;
      }
    }
    return Math.max(seen.size, Math.min(maxN, seen.size + 2));
  }

  function _parseFullTextAuditFromString(rawText, fileName = "Manuscript.docx", format = "txt", catalog = global.JOURNALS_CATALOG || []) {
    if (!global.PlagiarismDocParser) {
      throw new Error("Document parser module not loaded.");
    }
    const parsed = global.PlagiarismDocParser.parseManuscriptStructure(rawText, fileName);
    const paras = parsed.paragraphs || [];

    const titlePara = paras.find(p => p.sectionKey === "title" && p.text.length >= 10) || paras[0];
    const title = (titlePara?.text || "").replace(/^#+\s*/, "").slice(0, 240);

    // Front-matter metadata extraction (Authors, Affiliations, Corresponding Author & Email)
    const frontParas = paras.filter(p => p.isFrontMatter && p !== titlePara);
    const authorLines = frontParas.filter(p => p.sectionLabel === "Authors").map(p => p.text);
    const affilLines = frontParas.filter(p => p.sectionLabel === "Affiliation / Metadata").map(p => p.text);
    const corrLines = frontParas.filter(p => p.sectionLabel === "Correspondence").map(p => p.text);
    const emailM = rawText.slice(0, 2600).match(/\b([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})\b/);
    const correspondingEmail = emailM ? emailM[1] : "";

    let authorsText = authorLines.join("; ");
    let correspondingAuthor = "";
    if (authorsText) {
      const starM = authorsText.match(/([A-Z][A-Za-z.\-'\s]{2,34}?)\s*\d*(?:,\s*\d+)*\*/);
      if (starM) correspondingAuthor = starM[1].replace(/\d+/g, "").trim();
      else correspondingAuthor = authorsText.split(/,|;/)[0].replace(/[\d*†‡§]+/g, "").trim();
    }
    const primaryAffiliation = affilLines[0] ? affilLines[0].replace(/^\s*[\d*†‡a-f]\s*/, "").trim() : "";

    // Keywords extraction
    let keywords = "";
    const kwMatch = rawText.match(/(?:key\s*words?|index\s+terms?)\s*[:—-]\s*([^\n]{5,240})/i);
    if (kwMatch) keywords = kwMatch[1].trim();

    // Segment body sections cleanly
    const secBuckets = {
      abstract: [],
      introduction: [],
      methods: [],
      results: [],
      conclusion: [],
      other: [],
      backmatter: [],
      references: []
    };

    for (const p of paras) {
      if (p === titlePara || p.isHeading || p.isFrontMatter) continue;
      if (p.isReference) secBuckets.references.push(p.text);
      else if (p.isBackMatter) secBuckets.backmatter.push(p.text);
      else if (secBuckets[p.sectionKey]) secBuckets[p.sectionKey].push(p.text);
      else secBuckets.other.push(p.text);
    }

    let abstractText = secBuckets.abstract.join(" ").trim();
    if (!abstractText && secBuckets.other.length) {
      abstractText = secBuckets.other.slice(0, 2).join(" ").slice(0, 2000);
    }
    const introText = secBuckets.introduction.join(" ").trim();
    const methodsText = secBuckets.methods.join(" ").trim();
    const resultsText = secBuckets.results.join(" ").trim();
    const conclusionText = secBuckets.conclusion.join(" ").trim();
    const otherBodyText = secBuckets.other.join(" ").trim();
    const backMatterText = secBuckets.backmatter.join(" ").trim();
    const referencesText = secBuckets.references.join("\n").trim();

    const wc = (t) => (String(t || "").trim() ? String(t).trim().split(/\s+/).length : 0);
    const sectionWordCounts = {
      abstract: wc(abstractText),
      introduction: wc(introText),
      methods: wc(methodsText),
      results: wc(resultsText),
      conclusion: wc(conclusionText),
      other: wc(otherBodyText)
    };
    const bodyWords = Object.values(sectionWordCounts).reduce((a, b) => a + b, 0);
    const totalWords = parsed.totalWords || (bodyWords + wc(referencesText) + wc(backMatterText));

    // Figure, Table, Equation & Supplementary Information counts (body text only, excluding references)
    const bodyFullText = [abstractText, introText, methodsText, resultsText, conclusionText, otherBodyText].join("\n");
    const figureCount = _countMaxNumberedAsset(bodyFullText, /\b(?:Fig(?:ure)?\.?\s*)(\d{1,2})\b/gi);
    const tableCount = _countMaxNumberedAsset(bodyFullText, /\b(?:Table\s*)(\d{1,2})\b/gi);
    const eqNumbered = _countMaxNumberedAsset(bodyFullText, /\b(?:Eq(?:uation)?\.?\s*\(?|Equation\s*\(?)(\d{1,2})\)?/gi);
    const eqDisplay = (bodyFullText.match(/\$\$[\s\S]*?\$\$|\\begin\{equation/g) || []).length;
    const equationCount = Math.max(eqNumbered, eqDisplay);
    const hasSupplementary = /\b(?:supplementary\s+(?:information|materials?|fig|table|note)|supporting\s+information|SI\s+Fig)/i.test(rawText);

    // Full Bibliography & Citation Ecosystem
    const citedDistribution = analyzeCitedJournals(referencesText, catalog);

    // Deep Full-Document Modality & Evidence Strength Audit (scanning full Methods + Results!)
    const methodResultText = `${methodsText}\n${resultsText}\n${conclusionText}\n${otherBodyText}`;
    const expHits = _countPatternHits(methodResultText || bodyFullText, EXP_FULL_PATTERNS);
    const theoryHits = _countPatternHits(methodResultText || bodyFullText, THEORY_FULL_PATTERNS);
    const rigorHits = _countPatternHits(methodResultText || bodyFullText, RIGOR_PATTERNS);

    let modality = "Theory + Experiment Hybrid";
    let isPureTheory = false;
    let isHybridExpTheory = false;
    if (theoryHits.total >= 3 && expHits.total <= 1) {
      modality = "Pure Theory / Computational (DFT / Simulation)";
      isPureTheory = true;
    } else if (expHits.total >= 3 && theoryHits.total >= 3) {
      modality = "Theory + Experiment Hybrid";
      isHybridExpTheory = true;
    } else if (expHits.total >= 2) {
      modality = "Experimental & Characterization";
    } else if (theoryHits.total >= 1) {
      modality = "Pure Theory / Computational";
      isPureTheory = true;
    }

    const quantNumbers = (bodyFullText.match(/[±≈~<>]?\s*\d+(?:\.\d+)?\s*(?:%|eV|meV|Å|nm|µm|GPa|MPa|K|THz|cm-1|cm⁻¹|mS\/cm|mA\/cm|V\/Å|V\/nm|MV\/cm|kV\/cm|pC\/m|µB|hours|cycles)/gi) || []).length;
    const evidenceStrengthScore = Math.min(98, Math.max(25, Math.round(
      34 +
      (isHybridExpTheory ? 24 : (expHits.total >= 3 ? 18 : 10)) +
      Math.min(18, quantNumbers * 1.4) +
      Math.min(10, rigorHits.total * 2.5) +
      (figureCount >= 4 ? 7 : figureCount * 1.5) +
      (hasSupplementary ? 5 : 0)
    )));

    // Formatting & Editorial Bottlenecks Summary
    const bottlenecks = [];
    if (sectionWordCounts.abstract > 250) bottlenecks.push(`Abstract is ${sectionWordCounts.abstract} words (exceeds Nature/Science 150w & ACS/Wiley 200–250w limits).`);
    else if (sectionWordCounts.abstract > 150) bottlenecks.push(`Abstract is ${sectionWordCounts.abstract} words (fits most Q1 journals, but trim ~${sectionWordCounts.abstract - 150}w for Nature/Science/Cell).`);
    if (bodyWords > 3750) bottlenecks.push(`Body length (${bodyWords.toLocaleString()}w) exceeds concise Letter limits (PRL 3,750w / Nano Lett. 3,000w) — fits Full Articles.`);
    if (figureCount > 6) bottlenecks.push(`${figureCount} main figures detected (Letters/Nature typically cap at 4–6 main figures; move extras to SI).`);
    if (citedDistribution.referenceCount > 0 && citedDistribution.referenceRecencyPct < 35) {
      bottlenecks.push(`Only ${citedDistribution.referenceRecencyPct}% of references are from the past 5 years — editors expect fresher literature grounding.`);
    }
    if (isPureTheory) bottlenecks.push("Purely computational/DFT Methods & Results detected — experiment-mandatory flagships carry high desk-rejection risk.");
    if (!bottlenecks.length) bottlenecks.push("Clean structural balance across length, abstract size, figures, and reference recency.");

    // Multi-section text snippets for Mode 2 Web Worker embedding
    const embeddingSections = {
      titleAbstract: `${title}. ${keywords ? keywords + ". " : ""}${abstractText}`.slice(0, 1200),
      introduction: (introText || otherBodyText.slice(0, 1200)).slice(0, 1200),
      methods: methodsText.slice(0, 1200),
      resultsConclusions: `${resultsText.slice(0, 800)} ${conclusionText.slice(0, 500)}`.trim() || otherBodyText.slice(600, 1800)
    };

    return {
      fileName,
      format,
      title,
      authorsText,
      correspondingAuthor,
      correspondingEmail,
      primaryAffiliation,
      affiliations: affilLines,
      abstract: abstractText.slice(0, 3200),
      keywords,
      referencesText: referencesText.slice(0, 28000),
      backMatterText: backMatterText.slice(0, 2000),
      totalWords,
      bodyWords,
      abstractWords: sectionWordCounts.abstract,
      sectionWordCounts,
      figureCount,
      tableCount,
      equationCount,
      hasSupplementary,
      citedDistribution,
      modality,
      isPureTheory,
      isHybridExpTheory,
      expEvidenceCount: expHits.total,
      expEvidenceTerms: expHits.unique,
      theoryEvidenceCount: theoryHits.total,
      theoryEvidenceTerms: theoryHits.unique,
      evidenceStrengthScore,
      quantNumbers,
      bottlenecks,
      embeddingSections
    };
  }

  async function parseFullManuscriptDeep(file, catalog = global.JOURNALS_CATALOG || []) {
    if (!global.PlagiarismDocParser) {
      throw new Error("Document parser module not loaded.");
    }
    const extracted = await global.PlagiarismDocParser.extractDocumentFromFile(file);
    return _parseFullTextAuditFromString(extracted.text, extracted.name, extracted.format, catalog);
  }

  // Backward-compatible wrapper
  async function extractManuscriptForJournalFinder(file) {
    return await parseFullManuscriptDeep(file, global.JOURNALS_CATALOG || []);
  }

  global.JournalLiveEvidenceService = {
    normalizeVenueName,
    extractSearchKeyphrases,
    fetchLiveJournalEvidence,
    analyzeCitedJournals,
    parseFullManuscriptDeep,
    parseFullTextAuditFromString: _parseFullTextAuditFromString,
    extractManuscriptForJournalFinder
  };
})(typeof window !== "undefined" ? window : globalThis);
