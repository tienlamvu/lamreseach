// ============================================================================
// Scholar Search — Client-Side OpenAlex + Crossref Discovery Service (v357)
// 100% browser-side, CORS-safe, zero backend required
// Endpoints: /works, /authors, /topics, /sources + Crossref DOI enrichment
// Includes abstract inverted-index reconstruction, BibTeX/APA/IEEE/Nature
// citation engine, and localStorage My Library with bulk .bib/.csv export
// ============================================================================

(function (global) {
  "use strict";

  const OA_BASE = "https://api.openalex.org";
  const OA_MAILTO = "lamvt.skku@gmail.com";
  const LIB_STORAGE_KEY = "matsci_scholar_library_v1";
  const HIST_STORAGE_KEY = "matsci_scholar_history_v1";

  const _cache = new Map();
  const CACHE_TTL_MS = 5 * 60 * 1000;

  function _cleanOaId(raw) {
    const s = String(raw || "").trim();
    const m = s.match(/([WATSCIFP]\d+)$/i);
    return m ? m[1].toUpperCase() : s;
  }

  function _cleanDoi(raw) {
    return String(raw || "")
      .trim()
      .replace(/^https?:\/\/(dx\.)?doi\.org\//i, "")
      .replace(/^doi:\s*/i, "")
      .trim();
  }

  // Reconstruct readable abstract from OpenAlex abstract_inverted_index object
  function reconstructAbstract(invIdx) {
    if (!invIdx || typeof invIdx !== "object") return "";
    const pairs = [];
    for (const [word, positions] of Object.entries(invIdx)) {
      if (!Array.isArray(positions)) continue;
      for (const pos of positions) {
        pairs.push([pos, word]);
      }
    }
    if (!pairs.length) return "";
    pairs.sort((a, b) => a[0] - b[0]);
    return pairs.map(p => p[1]).join(" ").replace(/\s+/g, " ").trim();
  }

  async function _fetchJson(url, timeoutMs = 12000) {
    const now = Date.now();
    const hit = _cache.get(url);
    if (hit && (now - hit.ts) < CACHE_TTL_MS) return hit.data;

    const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
    try {
      const resp = await fetch(url, {
        headers: { "Accept": "application/json" },
        signal: ctrl ? ctrl.signal : undefined
      });
      if (resp.status === 429) {
        throw new Error("OpenAlex rate limit temporarily reached. Please wait a few seconds and retry.");
      }
      if (resp.status === 404) {
        return null;
      }
      if (!resp.ok) {
        throw new Error(`API error (HTTP ${resp.status}). Please retry.`);
      }
      const data = await resp.json();
      if (_cache.size > 80) {
        const firstKey = _cache.keys().next().value;
        _cache.delete(firstKey);
      }
      _cache.set(url, { ts: now, data });
      return data;
    } catch (err) {
      if (err && err.name === "AbortError") {
        throw new Error("Request timed out. Please check your internet connection and retry.");
      }
      if (typeof navigator !== "undefined" && navigator.onLine === false) {
        throw new Error("You appear to be offline. Reconnect to search OpenAlex & Crossref.");
      }
      throw err;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  // Detect special query identifiers: DOI, arXiv ID, ORCID
  function detectQueryIdentifier(rawQuery) {
    const q = String(rawQuery || "").trim();
    if (!q) return { kind: "empty", value: "" };

    // ORCID: 0000-0002-1825-0097 or https://orcid.org/...
    const orcidM = q.match(/(?:orcid\.org\/)?(\d{4}-\d{4}-\d{4}-\d{3}[\dX])/i);
    if (orcidM) return { kind: "orcid", value: orcidM[1].toUpperCase() };

    // DOI: 10.xxxx/...
    const doiClean = _cleanDoi(q);
    if (/^10\.\d{4,9}\/\S+$/i.test(doiClean)) {
      return { kind: "doi", value: doiClean };
    }

    // arXiv ID: arXiv:2301.12345 or 2301.12345v2
    const arxivM = q.match(/^(?:https?:\/\/arxiv\.org\/(?:abs|pdf)\/)?(?:arxiv:)?(\d{4}\.\d{4,5})(?:v\d+)?$/i);
    if (arxivM) {
      return { kind: "arxiv", value: arxivM[1] };
    }

    return { kind: "text", value: q };
  }

  // Normalize OpenAlex work object into a clean UI model
  function normalizeWork(w) {
    if (!w || typeof w !== "object") return null;
    const id = _cleanOaId(w.id);
    const doi = _cleanDoi(w.doi || w.ids?.doi || "");
    const title = String(w.display_name || w.title || "Untitled publication").replace(/<[^>]+>/g, "").trim();
    const year = w.publication_year || (w.publication_date ? parseInt(w.publication_date.slice(0, 4), 10) : null);
    const authors = (w.authorships || []).map(a => ({
      id: _cleanOaId(a.author?.id || ""),
      name: a.author?.display_name || "Unknown author",
      orcid: a.author?.orcid ? String(a.author.orcid).replace(/^https?:\/\/orcid\.org\//i, "") : "",
      institution: a.institutions?.[0]?.display_name || ""
    }));
    const src = w.primary_location?.source || w.best_oa_location?.source || null;
    const venue = src?.display_name || (w.type === "preprint" ? "Preprint" : "");
    const venueId = _cleanOaId(src?.id || "");
    const bib = w.biblio || {};
    const pages = bib.first_page ? (bib.last_page && bib.last_page !== bib.first_page ? `${bib.first_page}-${bib.last_page}` : bib.first_page) : "";

    let pdfUrl = w.best_oa_location?.pdf_url || w.open_access?.oa_url || w.primary_location?.pdf_url || "";
    if (!pdfUrl && Array.isArray(w.locations)) {
      const locWithPdf = w.locations.find(l => l && l.pdf_url);
      if (locWithPdf) pdfUrl = locWithPdf.pdf_url;
    }

    let arxivId = "";
    const allUrls = [
      w.primary_location?.landing_page_url,
      w.best_oa_location?.landing_page_url,
      w.open_access?.oa_url,
      ...(Array.isArray(w.locations) ? w.locations.map(l => l?.landing_page_url) : [])
    ].filter(Boolean);
    for (const u of allUrls) {
      const m = String(u).match(/arxiv\.org\/(?:abs|pdf)\/(\d{4}\.\d{4,5})/i);
      if (m) { arxivId = m[1]; break; }
    }
    if (!arxivId && doi && /^10\.48550\/arxiv\.(\d{4}\.\d{4,5})/i.test(doi)) {
      arxivId = doi.replace(/^10\.48550\/arxiv\./i, "");
    }

    const landingUrl = doi
      ? `https://doi.org/${doi}`
      : (w.primary_location?.landing_page_url || w.best_oa_location?.landing_page_url || w.id || "");
    const abstract = reconstructAbstract(w.abstract_inverted_index);
    const topics = (w.topics || []).slice(0, 4).map(t => ({
      id: _cleanOaId(t.id),
      name: t.display_name || ""
    })).filter(t => t.name);

    return {
      id,
      oaUrl: w.id || "",
      doi,
      arxivId,
      title,
      year,
      pubDate: w.publication_date || (year ? `${year}` : ""),
      type: w.type || "article",
      authors,
      venue,
      venueId,
      volume: bib.volume || "",
      issue: bib.issue || "",
      pages,
      citedByCount: Number(w.cited_by_count || 0),
      isOa: Boolean(w.open_access?.is_oa || pdfUrl),
      pdfUrl,
      landingUrl,
      abstract,
      topics,
      relatedIds: Array.isArray(w.related_works) ? w.related_works.slice(0, 12).map(_cleanOaId) : []
    };
  }

  function normalizeAuthor(a) {
    if (!a || typeof a !== "object") return null;
    const inst = a.last_known_institutions?.[0] || a.affiliations?.[0]?.institution || null;
    return {
      id: _cleanOaId(a.id),
      name: a.display_name || "Unknown researcher",
      orcid: a.orcid ? String(a.orcid).replace(/^https?:\/\/orcid\.org\//i, "") : "",
      institution: inst?.display_name || "",
      country: inst?.country_code || "",
      worksCount: Number(a.works_count || 0),
      citedByCount: Number(a.cited_by_count || 0),
      hIndex: Number(a.summary_stats?.h_index || 0),
      i10Index: Number(a.summary_stats?.i10_index || 0),
      meanCited2yr: Number(a.summary_stats?.["2yr_mean_citedness"] || 0),
      topics: (a.topics || []).slice(0, 5).map(t => ({
        id: _cleanOaId(t.id),
        name: t.display_name || "",
        count: t.count || 0
      })).filter(t => t.name),
      countsByYear: Array.isArray(a.counts_by_year)
        ? a.counts_by_year.slice().sort((x, y) => x.year - y.year)
        : []
    };
  }

  function normalizeTopic(t) {
    if (!t || typeof t !== "object") return null;
    return {
      id: _cleanOaId(t.id),
      name: t.display_name || "Research topic",
      description: t.description || "",
      domain: t.domain?.display_name || "",
      field: t.field?.display_name || "",
      subfield: t.subfield?.display_name || "",
      worksCount: Number(t.works_count || 0),
      citedByCount: Number(t.cited_by_count || 0),
      keywords: Array.isArray(t.keywords) ? t.keywords.slice(0, 6) : []
    };
  }

  function normalizeSource(s) {
    if (!s || typeof s !== "object") return null;
    return {
      id: _cleanOaId(s.id),
      name: s.display_name || "Journal / Venue",
      publisher: s.host_organization_name || "",
      type: s.type || "journal",
      issn: s.issn_l || (Array.isArray(s.issn) ? s.issn[0] : "") || "",
      isOa: Boolean(s.is_oa),
      worksCount: Number(s.works_count || 0),
      citedByCount: Number(s.cited_by_count || 0),
      hIndex: Number(s.summary_stats?.h_index || 0),
      meanCited2yr: Number(s.summary_stats?.["2yr_mean_citedness"] || 0),
      homepage: s.homepage_url || "",
      country: s.country_code || ""
    };
  }

  // ---------- Primary Search Endpoints ----------

  async function searchWorks(opts = {}) {
    const {
      query = "",
      page = 1,
      perPage = 15,
      sort = "relevance",   // "relevance" | "cited" | "newest"
      yearFrom = null,
      yearTo = null,
      oaOnly = false,
      docType = "all",      // "all" | "article" | "preprint" | "review" | "book"
      contextFilter = null  // { kind: "cites"|"related"|"author"|"topic"|"source", id, ids?, label }
    } = opts;

    const params = new URLSearchParams();
    params.set("mailto", OA_MAILTO);
    params.set("page", String(Math.max(1, page)));
    params.set("per-page", String(perPage));

    const filters = [];
    const ident = detectQueryIdentifier(query);

    // Direct DOI lookup shortcut
    if (!contextFilter && ident.kind === "doi") {
      const single = await _fetchJson(`${OA_BASE}/works/https://doi.org/${encodeURIComponent(ident.value)}?mailto=${encodeURIComponent(OA_MAILTO)}`);
      if (single && single.id) {
        return { results: [normalizeWork(single)], count: 1, page: 1, perPage };
      }
      filters.push(`doi:https://doi.org/${ident.value}`);
    } else if (!contextFilter && ident.kind === "arxiv") {
      params.set("search", ident.value);
    } else if (!contextFilter && ident.kind === "orcid") {
      filters.push(`authorships.author.orcid:${ident.value}`);
    } else if (ident.value) {
      params.set("search", ident.value);
    }

    // Context drill-down filters
    if (contextFilter) {
      if (contextFilter.kind === "cites" && contextFilter.id) {
        filters.push(`cites:${_cleanOaId(contextFilter.id)}`);
      } else if (contextFilter.kind === "related" && Array.isArray(contextFilter.ids) && contextFilter.ids.length) {
        filters.push(`openalex:${contextFilter.ids.map(_cleanOaId).slice(0, 15).join("|")}`);
      } else if (contextFilter.kind === "author" && contextFilter.id) {
        filters.push(`authorships.author.id:${_cleanOaId(contextFilter.id)}`);
      } else if (contextFilter.kind === "topic" && contextFilter.id) {
        filters.push(`topics.id:${_cleanOaId(contextFilter.id)}`);
      } else if (contextFilter.kind === "source" && contextFilter.id) {
        filters.push(`primary_location.source.id:${_cleanOaId(contextFilter.id)}`);
      }
    }

    // Year filter
    const yf = parseInt(yearFrom, 10);
    const yt = parseInt(yearTo, 10);
    if (Number.isFinite(yf) && Number.isFinite(yt)) {
      filters.push(`publication_year:${Math.min(yf, yt)}-${Math.max(yf, yt)}`);
    } else if (Number.isFinite(yf)) {
      filters.push(`publication_year:>=${yf}`);
    } else if (Number.isFinite(yt)) {
      filters.push(`publication_year:<=${yt}`);
    }

    if (oaOnly) filters.push("is_oa:true");

    if (docType && docType !== "all") {
      if (docType === "book") filters.push("type:book|book-chapter");
      else filters.push(`type:${docType}`);
    }

    if (filters.length) params.set("filter", filters.join(","));

    // Sort mapping
    if (sort === "cited") params.set("sort", "cited_by_count:desc");
    else if (sort === "newest") params.set("sort", "publication_date:desc");
    else if (params.has("search")) params.set("sort", "relevance_score:desc");
    else params.set("sort", "cited_by_count:desc");

    const data = await _fetchJson(`${OA_BASE}/works?${params.toString()}`);
    if (!data) return { results: [], count: 0, page, perPage };
    return {
      results: (data.results || []).map(normalizeWork).filter(Boolean),
      count: Number(data.meta?.count || 0),
      page,
      perPage
    };
  }

  async function searchAuthors(opts = {}) {
    const { query = "", page = 1, perPage = 15, sort = "relevance", topicId = null } = opts;
    const params = new URLSearchParams();
    params.set("mailto", OA_MAILTO);
    params.set("page", String(Math.max(1, page)));
    params.set("per-page", String(perPage));

    const ident = detectQueryIdentifier(query);
    if (ident.kind === "orcid") {
      const single = await _fetchJson(`${OA_BASE}/authors/https://orcid.org/${encodeURIComponent(ident.value)}?mailto=${encodeURIComponent(OA_MAILTO)}`);
      if (single && single.id) {
        return { results: [normalizeAuthor(single)], count: 1, page: 1, perPage };
      }
      params.set("filter", `orcid:${ident.value}`);
    } else {
      if (ident.value) params.set("search", ident.value);
      if (topicId) params.set("filter", `topics.id:${_cleanOaId(topicId)}`);
    }

    if (sort === "cited") params.set("sort", "cited_by_count:desc");
    else if (sort === "newest") params.set("sort", "works_count:desc");
    else if (params.has("search")) params.set("sort", "relevance_score:desc");
    else params.set("sort", "cited_by_count:desc");

    const data = await _fetchJson(`${OA_BASE}/authors?${params.toString()}`);
    if (!data) return { results: [], count: 0, page, perPage };
    return {
      results: (data.results || []).map(normalizeAuthor).filter(Boolean),
      count: Number(data.meta?.count || 0),
      page,
      perPage
    };
  }

  async function getAuthorProfile(authorId) {
    const cleanId = _cleanOaId(authorId);
    if (!cleanId) return null;
    const [authorRaw, topWorksRes, recentWorksRes] = await Promise.all([
      _fetchJson(`${OA_BASE}/authors/${encodeURIComponent(cleanId)}?mailto=${encodeURIComponent(OA_MAILTO)}`),
      searchWorks({ contextFilter: { kind: "author", id: cleanId }, sort: "cited", perPage: 12 }),
      searchWorks({ contextFilter: { kind: "author", id: cleanId }, sort: "newest", perPage: 12 })
    ]);
    const author = normalizeAuthor(authorRaw);
    if (!author) return null;

    // Derive frequent co-authors from top & recent works
    const coMap = new Map();
    const seenW = new Set();
    [...(topWorksRes.results || []), ...(recentWorksRes.results || [])].forEach(w => {
      if (seenW.has(w.id)) return;
      seenW.add(w.id);
      (w.authors || []).forEach(a => {
        if (!a.id || a.id === cleanId) return;
        const cur = coMap.get(a.id) || { id: a.id, name: a.name, institution: a.institution, count: 0 };
        cur.count++;
        if (!cur.institution && a.institution) cur.institution = a.institution;
        coMap.set(a.id, cur);
      });
    });
    const coAuthors = Array.from(coMap.values()).sort((a, b) => b.count - a.count).slice(0, 10);

    return {
      author,
      topWorks: topWorksRes.results || [],
      recentWorks: recentWorksRes.results || [],
      coAuthors
    };
  }

  async function searchTopics(opts = {}) {
    const { query = "", page = 1, perPage = 15, sort = "relevance" } = opts;
    const params = new URLSearchParams();
    params.set("mailto", OA_MAILTO);
    params.set("page", String(Math.max(1, page)));
    params.set("per-page", String(perPage));
    if (query.trim()) params.set("search", query.trim());
    if (sort === "cited") params.set("sort", "cited_by_count:desc");
    else if (sort === "newest") params.set("sort", "works_count:desc");
    else if (params.has("search")) params.set("sort", "relevance_score:desc");
    else params.set("sort", "cited_by_count:desc");

    const data = await _fetchJson(`${OA_BASE}/topics?${params.toString()}`);
    if (!data) return { results: [], count: 0, page, perPage };
    return {
      results: (data.results || []).map(normalizeTopic).filter(Boolean),
      count: Number(data.meta?.count || 0),
      page,
      perPage
    };
  }

  async function searchSources(opts = {}) {
    const { query = "", page = 1, perPage = 15, sort = "relevance", oaOnly = false } = opts;
    const params = new URLSearchParams();
    params.set("mailto", OA_MAILTO);
    params.set("page", String(Math.max(1, page)));
    params.set("per-page", String(perPage));
    if (query.trim()) params.set("search", query.trim());
    if (oaOnly) params.set("filter", "is_oa:true");
    if (sort === "cited") params.set("sort", "cited_by_count:desc");
    else if (sort === "newest") params.set("sort", "works_count:desc");
    else if (params.has("search")) params.set("sort", "relevance_score:desc");
    else params.set("sort", "cited_by_count:desc");

    const data = await _fetchJson(`${OA_BASE}/sources?${params.toString()}`);
    if (!data) return { results: [], count: 0, page, perPage };
    return {
      results: (data.results || []).map(normalizeSource).filter(Boolean),
      count: Number(data.meta?.count || 0),
      page,
      perPage
    };
  }

  // Optional on-demand Crossref enrichment for exact bibliographic fields
  async function enrichWorkViaCrossref(work) {
    const doi = _cleanDoi(work?.doi || "");
    if (!doi) return work;
    const data = await _fetchJson(`https://api.crossref.org/works/${encodeURIComponent(doi)}`, 9000);
    const m = data && data.message;
    if (!m) return work;
    const enriched = { ...work };
    if (m.volume) enriched.volume = String(m.volume);
    if (m.issue) enriched.issue = String(m.issue);
    if (m.page) enriched.pages = String(m.page);
    if (Array.isArray(m["container-title"]) && m["container-title"][0]) {
      enriched.venue = m["container-title"][0];
    }
    if (Array.isArray(m.author) && m.author.length) {
      enriched.authors = m.author.map(a => ({
        id: "",
        name: [a.given, a.family].filter(Boolean).join(" ") || a.name || "Author",
        orcid: a.ORCID ? String(a.ORCID).replace(/^https?:\/\/orcid\.org\//i, "") : "",
        institution: a.affiliation?.[0]?.name || ""
      }));
    }
    enriched._crossrefEnriched = true;
    return enriched;
  }

  // ---------- Publication-Grade Citation Formatter (BibTeX, APA, IEEE, Nature) ----------

  function _splitAuthorName(fullName) {
    const parts = String(fullName || "").trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return { first: "", last: "Author", initials: "" };
    if (parts.length === 1) return { first: "", last: parts[0], initials: "" };
    const last = parts[parts.length - 1];
    const given = parts.slice(0, -1);
    const initials = given.map(p => p[0].toUpperCase() + ".").join(" ");
    return { first: given.join(" "), last, initials };
  }

  function formatCitations(work) {
    if (!work) return { bibtex: "", apa: "", ieee: "", nature: "" };
    const names = (work.authors || []).map(a => a.name).filter(Boolean);
    const parsed = names.map(_splitAuthorName);
    const year = work.year || "n.d.";
    const title = work.title || "Untitled";
    const venue = work.venue || "";
    const vol = work.volume || "";
    const iss = work.issue || "";
    const pages = work.pages || "";
    const doi = _cleanDoi(work.doi || "");

    // 1. BibTeX
    const firstLast = (parsed[0]?.last || "author").toLowerCase().replace(/[^a-z0-9]/g, "") || "ref";
    const firstWord = title.toLowerCase().replace(/[^a-z0-9\s]/g, "").split(/\s+/).find(w => w.length > 3) || "paper";
    const bibKey = `${firstLast}${year}${firstWord}`;
    const entryType = work.type === "book" ? "book" : (work.type === "book-chapter" ? "incollection" : "article");
    const bibFields = [
      `  title = {${title}}`,
      `  author = {${names.join(" and ") || "Unknown"}}`,
      venue ? `  journal = {${venue}}` : null,
      `  year = {${year}}`,
      vol ? `  volume = {${vol}}` : null,
      iss ? `  number = {${iss}}` : null,
      pages ? `  pages = {${pages}}` : null,
      doi ? `  doi = {${doi}}` : null
    ].filter(Boolean);
    const bibtex = `@${entryType}{${bibKey},\n${bibFields.join(",\n")}\n}`;

    // 2. APA 7th
    let apaAuth = "Unknown Author";
    if (parsed.length === 1) {
      apaAuth = `${parsed[0].last}, ${parsed[0].initials}`.replace(/,\s*$/, "");
    } else if (parsed.length > 1 && parsed.length <= 20) {
      const list = parsed.map(p => `${p.last}, ${p.initials}`.replace(/,\s*$/, ""));
      apaAuth = list.slice(0, -1).join(", ") + ", & " + list[list.length - 1];
    } else if (parsed.length > 20) {
      const first19 = parsed.slice(0, 19).map(p => `${p.last}, ${p.initials}`);
      const lastOne = parsed[parsed.length - 1];
      apaAuth = `${first19.join(", ")}, ... ${lastOne.last}, ${lastOne.initials}`;
    }
    const apaVol = vol ? (iss ? `, ${vol}(${iss})` : `, ${vol}`) : "";
    const apaPages = pages ? `, ${pages}` : "";
    const apaDoi = doi ? ` https://doi.org/${doi}` : "";
    const apa = `${apaAuth} (${year}). ${title}.${venue ? ` ${venue}${apaVol}${apaPages}.` : ""}${apaDoi}`;

    // 3. IEEE
    let ieeeAuth = "Unknown Author";
    if (parsed.length === 1) ieeeAuth = `${parsed[0].initials} ${parsed[0].last}`.trim();
    else if (parsed.length <= 6) {
      const list = parsed.map(p => `${p.initials} ${p.last}`.trim());
      ieeeAuth = list.slice(0, -1).join(", ") + ", and " + list[list.length - 1];
    } else {
      ieeeAuth = `${parsed[0].initials} ${parsed[0].last} et al.`.trim();
    }
    const ieeeParts = [
      `${ieeeAuth}, "${title},"`,
      venue ? `${venue},` : null,
      vol ? `vol. ${vol},` : null,
      iss ? `no. ${iss},` : null,
      pages ? `pp. ${pages},` : null,
      `${year}.`,
      doi ? `doi: ${doi}.` : null
    ].filter(Boolean);
    const ieee = ieeeParts.join(" ");

    // 4. Nature
    let natAuth = "Unknown Author";
    if (parsed.length <= 5 && parsed.length > 0) {
      const list = parsed.map(p => `${p.last}, ${p.initials.replace(/\s+/g, " ")}`.trim());
      natAuth = list.length === 1 ? list[0] : (list.slice(0, -1).join(", ") + " & " + list[list.length - 1]);
    } else if (parsed.length > 5) {
      natAuth = `${parsed[0].last}, ${parsed[0].initials} et al.`;
    }
    const natParts = [
      `${natAuth} ${title}.`,
      venue ? `${venue}` : null,
      vol ? `${vol},` : null,
      pages ? `${pages}` : null,
      `(${year}).`,
      doi ? `https://doi.org/${doi}` : null
    ].filter(Boolean);
    const nature = natParts.join(" ");

    return { bibtex, apa, ieee, nature };
  }

  // ---------- Personal Reading List ("My Library") & Search History ----------

  function loadLibrary() {
    try {
      const raw = localStorage.getItem(LIB_STORAGE_KEY);
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch (_) {
      return [];
    }
  }

  function _saveLibrary(items) {
    try {
      localStorage.setItem(LIB_STORAGE_KEY, JSON.stringify(items));
    } catch (_) {}
  }

  function isWorkSaved(workId) {
    const cid = _cleanOaId(workId);
    return loadLibrary().some(item => item.id === cid);
  }

  function toggleSaveWork(work) {
    if (!work || !work.id) return { saved: false, list: loadLibrary() };
    const list = loadLibrary();
    const idx = list.findIndex(item => item.id === work.id);
    if (idx >= 0) {
      list.splice(idx, 1);
      _saveLibrary(list);
      return { saved: false, list };
    }
    list.unshift({
      ...work,
      savedAt: new Date().toISOString(),
      note: "",
      tags: []
    });
    _saveLibrary(list);
    return { saved: true, list };
  }

  function updateLibraryMeta(workId, { note, tags }) {
    const list = loadLibrary();
    const item = list.find(x => x.id === workId);
    if (!item) return list;
    if (note !== undefined) item.note = String(note);
    if (tags !== undefined) {
      item.tags = Array.isArray(tags)
        ? tags.map(t => String(t).trim()).filter(Boolean)
        : String(tags).split(",").map(t => t.trim()).filter(Boolean);
    }
    _saveLibrary(list);
    return list;
  }

  function exportLibraryBibtex(items = null) {
    const list = Array.isArray(items) ? items : loadLibrary();
    return list.map(w => {
      let bib = formatCitations(w).bibtex;
      if (w.note) bib = bib.replace(/\n\}$/, `,\n  note = {${String(w.note).replace(/[{}]/g, "")}}\n}`);
      return bib;
    }).join("\n\n");
  }

  function exportLibraryCsv(items = null) {
    const list = Array.isArray(items) ? items : loadLibrary();
    const csvCell = v => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const header = ["Title", "Authors", "Year", "Venue", "Citations", "DOI", "Open Access PDF", "Tags", "Notes"].map(csvCell).join(",");
    const rows = list.map(w => [
      w.title,
      (w.authors || []).map(a => a.name).join("; "),
      w.year || "",
      w.venue || "",
      w.citedByCount || 0,
      w.doi || "",
      w.pdfUrl || "",
      (w.tags || []).join("; "),
      w.note || ""
    ].map(csvCell).join(","));
    return "\uFEFF" + [header, ...rows].join("\r\n");
  }

  function loadSearchHistory() {
    try {
      const raw = localStorage.getItem(HIST_STORAGE_KEY);
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr.slice(0, 10) : [];
    } catch (_) {
      return [];
    }
  }

  function pushSearchHistory(query) {
    const q = String(query || "").trim();
    if (!q || q.length < 2) return loadSearchHistory();
    const prev = loadSearchHistory().filter(x => x.toLowerCase() !== q.toLowerCase());
    prev.unshift(q);
    const trimmed = prev.slice(0, 10);
    try { localStorage.setItem(HIST_STORAGE_KEY, JSON.stringify(trimmed)); } catch (_) {}
    return trimmed;
  }

  function clearSearchHistory() {
    try { localStorage.removeItem(HIST_STORAGE_KEY); } catch (_) {}
    return [];
  }

  global.ScholarService = {
    OA_BASE,
    reconstructAbstract,
    detectQueryIdentifier,
    normalizeWork,
    normalizeAuthor,
    normalizeTopic,
    normalizeSource,
    searchWorks,
    searchAuthors,
    getAuthorProfile,
    searchTopics,
    searchSources,
    enrichWorkViaCrossref,
    formatCitations,
    loadLibrary,
    isWorkSaved,
    toggleSaveWork,
    updateLibraryMeta,
    exportLibraryBibtex,
    exportLibraryCsv,
    loadSearchHistory,
    pushSearchHistory,
    clearSearchHistory
  };
})(typeof window !== "undefined" ? window : globalThis);
