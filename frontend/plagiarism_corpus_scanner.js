// ============================================================================
// Plagiarism Engine — Multi-API Deep Scholarly Literature Sweeper (v369)
// Throttled concurrency, exponential backoff, AbortSignal, DOI/title dedup,
// and automatic failover across:
//   1. OpenAlex  (uses optional ScholarService api_key if configured; fast 429 cooldown)
//   2. Crossref  (DOI metadata, titles, abstracts)
//   3. Europe PMC (rich abstracts, arXiv/preprint SRC:PPR & OA Full-Text XML!)
//   4. Local App Library ("My Library" from Scholar Search + STATE.papers self-recycle check)
// ============================================================================

(function (global) {
  "use strict";

  const OA_BASE = "https://api.openalex.org";
  const CR_BASE = "https://api.crossref.org";
  const EPMC_BASE = "https://www.ebi.ac.uk/europepmc/webservices/rest";
  const DEFAULT_MAILTO = "lamvt.skku@gmail.com";

  const STOP = new Set([
    "the", "and", "for", "that", "this", "with", "from", "are", "was", "were", "have", "has", "had",
    "not", "but", "can", "all", "one", "our", "out", "into", "over", "also", "more", "than", "then",
    "been", "being", "their", "there", "these", "those", "such", "which", "where", "when", "while",
    "between", "through", "using", "used", "based", "within", "under", "about", "after", "before",
    "both", "each", "other", "most", "some", "very", "only", "well", "here", "thus", "hence", "may",
    "results", "show", "shown", "shows", "study", "work", "paper", "figure", "table", "section"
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

  // ---------- 1. Section-Aware High-Entropy Query & Shingle Extractor ----------

  function extractSweepQueries(manuscript, depth = "standard") {
    const targetQueries = depth === "standard" ? 8 : (depth === "deep" ? 16 : 20);
    const sentences = (manuscript.sentences || []).filter(s => !s.isReference && s.wordCount >= 7);
    if (!sentences.length) return [];

    // Compute corpus-internal IDF so rare distinctive scientific terms rank highest
    const df = new Map();
    for (const s of sentences) {
      const uniq = new Set(s.tokens.map(t => t.norm).filter(w => w.length >= 4 && !STOP.has(w)));
      uniq.forEach(w => df.set(w, (df.get(w) || 0) + 1));
    }
    const N = sentences.length;

    const scoreSentence = (s) => {
      const content = s.tokens.filter(t => t.norm.length >= 4 && !STOP.has(t.norm) && !t.isQuoted);
      if (content.length < 4) return 0;
      let sc = 0;
      for (const tk of content) {
        const idf = Math.log(1 + N / (1 + (df.get(tk.norm) || 1)));
        sc += idf + (tk.isFormula ? 1.6 : 0) + (tk.raw.length >= 9 ? 0.5 : 0);
      }
      return sc / Math.sqrt(content.length);
    };

    const queries = [];
    const seenQ = new Set();
    const pushQ = (qStr, sectionLabel, kind) => {
      const clean = String(qStr || "").replace(/[{}[\]"'<>]/g, " ").replace(/\s+/g, " ").trim();
      const key = clean.toLowerCase();
      if (clean.split(/\s+/).length < 3 || seenQ.has(key)) return;
      seenQ.add(key);
      queries.push({ query: clean, sectionLabel, kind });
    };

    // 1) Title paragraph if detected
    const titlePara = (manuscript.paragraphs || []).find(p => p.sectionKey === "title");
    if (titlePara && titlePara.text.length >= 18) {
      pushQ(titlePara.text.slice(0, 140), "Title", "title");
    }

    // 2) Stratified sliding-window sampling across EVERY structural section
    const bySection = new Map();
    for (const s of sentences) {
      const arr = bySection.get(s.sectionKey) || [];
      arr.push(s);
      bySection.set(s.sectionKey, arr);
    }

    const secKeys = Array.from(bySection.keys());
    const perSecQuota = Math.max(1, Math.ceil((targetQueries - queries.length) / Math.max(1, secKeys.length)));

    for (const secKey of secKeys) {
      const list = bySection.get(secKey);
      const ranked = list
        .map(s => ({ s, sc: scoreSentence(s) }))
        .sort((a, b) => b.sc - a.sc);

      for (const item of ranked.slice(0, perSecQuota + 1)) {
        if (queries.length >= targetQueries) break;
        const s = item.s;
        // Build a distinctive 6–8 word content-rich shingle from the highest-entropy window
        const raws = s.tokens.map(t => t.raw);
        let bestWin = raws.slice(0, Math.min(8, raws.length)).join(" ");
        let bestWinScore = -1;
        const winLen = Math.min(8, raws.length);
        for (let i = 0; i + winLen <= raws.length; i += 2) {
          let ws = 0;
          for (let j = i; j < i + winLen; j++) {
            const tk = s.tokens[j];
            if (tk.norm.length >= 4 && !STOP.has(tk.norm)) ws += Math.log(1 + N / (1 + (df.get(tk.norm) || 1))) + (tk.isFormula ? 1.5 : 0);
          }
          if (ws > bestWinScore) {
            bestWinScore = ws;
            bestWin = raws.slice(i, i + winLen).join(" ");
          }
        }
        pushQ(bestWin, s.sectionLabel, "shingle");
      }
    }

    // 3) Global top keyphrase fallback if still below quota
    if (queries.length < Math.min(4, targetQueries)) {
      const topWords = Array.from(df.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 7)
        .map(x => x[0])
        .join(" ");
      pushQ(topWords, "Document Keyphrases", "keyphrase");
    }

    return queries.slice(0, targetQueries);
  }

  // ---------- 2. Throttled Resilient Fetch Helpers ----------

  async function _safeFetchJson(url, { timeoutMs = 11000, signal = null, retries = 1 } = {}) {
    for (let attempt = 0; attempt <= retries; attempt++) {
      if (signal && signal.aborted) throw new DOMException("Aborted", "AbortError");
      const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
      const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
      const onExtAbort = () => { if (ctrl) ctrl.abort(); };
      if (signal && ctrl) signal.addEventListener("abort", onExtAbort, { once: true });
      try {
        const resp = await fetch(url, { headers: { "Accept": "application/json" }, signal: ctrl ? ctrl.signal : undefined });
        if (resp.status === 429) {
          const e = new Error("HTTP 429");
          e.status = 429;
          throw e;
        }
        if (!resp.ok) {
          const e = new Error(`HTTP ${resp.status}`);
          e.status = resp.status;
          throw e;
        }
        return await resp.json();
      } catch (err) {
        if (signal && signal.aborted) throw new DOMException("Aborted", "AbortError");
        if (attempt < retries && err.status !== 429 && err.status !== 401 && err.status !== 403) {
          await new Promise(r => setTimeout(r, 650 + Math.random() * 400));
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

  async function _safeFetchText(url, { timeoutMs = 12000, signal = null } = {}) {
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

  // ---------- 3. Multi-API Scholarly Sweep Orchestrator ----------

  async function sweepScholarlyLiterature(manuscript, opts = {}) {
    const { depth = "standard", signal = null, onProgress = null } = opts;
    const queries = extractSweepQueries(manuscript, depth);
    const { mailto, openAlexApiKey } = _getSettings();

    const maxCandidates = depth === "standard" ? 55 : (depth === "deep" ? 150 : 200);
    const rowsPerQuery = depth === "standard" ? 8 : 14;

    const providerStats = {
      openalex: { ok: 0, fail: 0, throttled: false },
      crossref: { ok: 0, fail: 0, throttled: false },
      europepmc: { ok: 0, fail: 0, throttled: false }
    };

    const candMap = new Map(); // dedupKey -> doc
    const addCandidate = (doc) => {
      if (!doc || !doc.title || !doc.text || doc.text.length < 40) return;
      const doiKey = doc.doi ? `doi:${doc.doi.toLowerCase()}` : "";
      const titleKey = `t:${doc.title.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 64)}`;
      const key = doiKey || titleKey;
      const existing = candMap.get(key) || (doiKey && candMap.get(titleKey));
      if (existing) {
        if (doc.text.length > existing.text.length) existing.text = doc.text;
        if (!existing.doi && doc.doi) existing.doi = doc.doi;
        if (!existing.pmcid && doc.pmcid) existing.pmcid = doc.pmcid;
        if (!existing.venue && doc.venue) existing.venue = doc.venue;
        if (!existing.authors && doc.authors) existing.authors = doc.authors;
      } else {
        candMap.set(key, doc);
      }
    };

    let completed = 0;

    // Process queries with controlled pacing (never hammers Crossref/OpenAlex in bursts!)
    for (let qi = 0; qi < queries.length; qi++) {
      if (signal && signal.aborted) throw new DOMException("Aborted", "AbortError");
      if (candMap.size >= maxCandidates) break;

      const qItem = queries[qi];
      const qStr = qItem.query;
      const tasks = [];

      // 1) OpenAlex (skip immediately if already throttled this run!)
      if (!providerStats.openalex.throttled) {
        const oaP = new URLSearchParams({ search: qStr, "per-page": String(rowsPerQuery), filter: "is_paratext:false", mailto });
        if (openAlexApiKey) oaP.set("api_key", openAlexApiKey);
        tasks.push(
          _safeFetchJson(`${OA_BASE}/works?${oaP.toString()}`, { timeoutMs: 9500, signal, retries: 0 })
            .then(data => {
              providerStats.openalex.ok++;
              for (const w of (data?.results || [])) {
                const abs = _reconstructOaAbstract(w.abstract_inverted_index);
                const title = _cleanText(w.display_name || w.title || "");
                const doi = _cleanDoi(w.doi || w.ids?.doi || "");
                if (!title) continue;
                addCandidate({
                  id: doi ? `OA_${doi.replace(/[^a-zA-Z0-9]/g, "_").slice(0, 48)}` : `OA_${String(w.id || "").split("/").pop()}`,
                  title,
                  authors: (w.authorships || []).slice(0, 4).map(a => a.author?.display_name).filter(Boolean).join(", "),
                  year: w.publication_year ? String(w.publication_year) : "",
                  venue: _cleanText(w.primary_location?.source?.display_name || ""),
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

      // 2) Europe PMC (CORS ACAO=*, rich abstracts + arXiv/preprints!)
      if (!providerStats.europepmc.throttled) {
        const epmcP = new URLSearchParams({
          query: qStr,
          format: "json",
          resultType: "core",
          pageSize: String(rowsPerQuery)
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
                  venue: _cleanText(it.journalInfo?.journal?.title || (isPreprint ? (it.publisher || "Preprint / arXiv") : "")),
                  doi,
                  pmcid: it.pmcid || "",
                  isOa: it.isOpenAccess === "Y",
                  url: doi ? `https://doi.org/${doi}` : (it.pmcid ? `https://europepmc.org/article/PMC/${it.pmcid}` : ""),
                  channel: isPreprint ? "Preprint / arXiv" : "Europe PMC",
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

      // 3) Crossref (spaced politely; covers Physics/Materials journals missing from Europe PMC!)
      if (!providerStats.crossref.throttled && (qi % 2 === 0 || providerStats.openalex.throttled)) {
        const crP = new URLSearchParams({
          "query.bibliographic": qStr,
          rows: String(Math.min(10, rowsPerQuery)),
          mailto
        });
        tasks.push(
          _safeFetchJson(`${CR_BASE}/works?${crP.toString()}`, { timeoutMs: 10000, signal, retries: 0 })
            .then(data => {
              providerStats.crossref.ok++;
              for (const it of (data?.message?.items || [])) {
                if (it.type === "component") continue;
                const title = _cleanText((it.title || [])[0] || "");
                const abs = _cleanText(it.abstract || "");
                const doi = _cleanDoi(it.DOI || "");
                if (!title) continue;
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

      await Promise.all(tasks);
      completed++;
      if (onProgress) {
        onProgress({
          completed,
          total: queries.length,
          candidatesFound: candMap.size,
          sectionLabel: qItem.sectionLabel,
          providerStats
        });
      }
      // Polite spacing between sweep batches
      if (qi < queries.length - 1) {
        await new Promise(r => setTimeout(r, 260));
      }
    }

    // Ultra-Deep Mode: Fetch Open-Access Full-Text XML from Europe PMC for top OA PMCID candidates!
    let fullTextFetched = 0;
    if (depth === "ultradeep") {
      const oaPmcCands = Array.from(candMap.values()).filter(c => c.pmcid && c.isOa).slice(0, 6);
      for (const cand of oaPmcCands) {
        if (signal && signal.aborted) throw new DOMException("Aborted", "AbortError");
        if (onProgress) {
          onProgress({
            completed,
            total: queries.length,
            candidatesFound: candMap.size,
            fullTextFetched,
            sectionLabel: `OA Full-Text XML (${cand.pmcid})`,
            providerStats
          });
        }
        const xml = await _safeFetchText(`${EPMC_BASE}/${encodeURIComponent(cand.pmcid)}/fullTextXML`, { timeoutMs: 11000, signal });
        if (xml && xml.length > 500) {
          // Extract body paragraphs cleanly from JATS XML
          const bodyM = xml.match(/<body>([\s\S]*?)<\/body>/i);
          const stripped = _cleanText((bodyM ? bodyM[1] : xml).replace(/<ref-list[\s\S]*?<\/ref-list>/gi, "")).slice(0, 14000);
          if (stripped.length > cand.text.length) {
            cand.text = `${cand.title}. ${stripped}`;
            cand.channel = "Europe PMC (OA Full-Text)";
            fullTextFetched++;
          }
        }
      }
    }

    return {
      docs: Array.from(candMap.values()).slice(0, maxCandidates),
      meta: {
        depth,
        queriesRun: completed,
        totalQueries: queries.length,
        candidatesFound: Math.min(maxCandidates, candMap.size),
        fullTextFetched,
        providerStats
      }
    };
  }

  // ---------- 4. Personal Saved Library ("My Library" + App Papers DB) Loader ----------

  function loadPersonalLibraryCorpus() {
    const out = [];
    const seen = new Set();

    // 1) Scholar Search "My Library"
    if (global.ScholarService && typeof global.ScholarService.loadLibrary === "function") {
      for (const w of global.ScholarService.loadLibrary()) {
        const text = `${w.title || ""}. ${w.abstract || ""} ${w.note || ""}`.trim();
        if (text.length < 30) continue;
        const id = `LIB_${w.id || out.length}`;
        if (seen.has(id)) continue;
        seen.add(id);
        out.push({
          id,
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

    // 2) Main App Papers / Literature Notes Database (STATE.papers)
    const appPapers = (global.STATE && Array.isArray(global.STATE.papers)) ? global.STATE.papers : [];
    for (const p of appPapers) {
      const text = `${p.title || ""}. ${p.abstract || ""} ${p.notes || ""} ${p.summary || ""}`.trim();
      if (text.length < 35) continue;
      const id = `DBP_${p.id || out.length}`;
      if (seen.has(id)) continue;
      seen.add(id);
      out.push({
        id,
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
    extractSweepQueries,
    sweepScholarlyLiterature,
    loadPersonalLibraryCorpus
  };
})(typeof window !== "undefined" ? window : globalThis);
