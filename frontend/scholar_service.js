// ============================================================================
// Scholar Search — Federated Multi-API Scientific Discovery Service (v368)
// 100% client-side, CORS-safe, zero backend dependencies
// Pillars: Accurate · Complete · Clean · Live
// Providers:
//   1. OpenAlex API      (Primary: Papers, Authors, Topics, Venues, Cited-By, h-index; optional api_key)
//   2. Crossref API      (Primary Failover & DOI/Journal/Biblio enrichment)
//   3. Europe PMC API    (Backup & OA PDF / Full Abstract / Preprint enrichment, ACAO=*)
//   4. ORCID Public API  (Backup & Verification for Scientist Profiles + Verified Works, ACAO=*)
// ============================================================================

(function (global) {
  "use strict";

  const OA_BASE = "https://api.openalex.org";
  const CR_BASE = "https://api.crossref.org";
  const EPMC_BASE = "https://www.ebi.ac.uk/europepmc/webservices/rest";
  const ORCID_BASE = "https://pub.orcid.org/v3.0";

  const DEFAULT_MAILTO = "lamvt.skku@gmail.com";
  const LIB_STORAGE_KEY = "matsci_scholar_library_v1";
  const HIST_STORAGE_KEY = "matsci_scholar_history_v1";
  const ALERTS_STORAGE_KEY = "matsci_scholar_alerts_v1";
  const SETTINGS_STORAGE_KEY = "matsci_scholar_api_settings_v1";
  const ALERTS_LAST_AUTO_KEY = "matsci_scholar_alerts_auto_ts_v1";
  const SESSION_CACHE_PREFIX = "matsci_sc_cache_v368_";

  const CACHE_TTL_MS = 6 * 60 * 1000; // 6-minute TTL cache (bypassed when forceLive=true)
  const MAX_MEM_CACHE = 120;
  const _memCache = new Map();

  // Per-provider real-time health & rate-limit state
  const _providers = {
    openalex:  { id: "openalex",  name: "OpenAlex",   state: "ready", httpStatus: null, message: "Ready", retryAtMs: 0, lastOkIso: "", lastCheckedIso: "" },
    crossref:  { id: "crossref",  name: "Crossref",   state: "ready", httpStatus: null, message: "Ready", retryAtMs: 0, lastOkIso: "", lastCheckedIso: "" },
    europepmc: { id: "europepmc", name: "Europe PMC", state: "ready", httpStatus: null, message: "Ready", retryAtMs: 0, lastOkIso: "", lastCheckedIso: "" },
    orcid:     { id: "orcid",     name: "ORCID",      state: "ready", httpStatus: null, message: "Ready", retryAtMs: 0, lastOkIso: "", lastCheckedIso: "" }
  };
  const _statusListeners = new Set();

  // Lightweight per-provider spacing queue to prevent burst 429s
  const _providerMinGapMs = { openalex: 140, crossref: 380, europepmc: 150, orcid: 150 };
  const _providerLastReqMs = { openalex: 0, crossref: 0, europepmc: 0, orcid: 0 };
  const _providerQueues = {
    openalex: Promise.resolve(),
    crossref: Promise.resolve(),
    europepmc: Promise.resolve(),
    orcid: Promise.resolve()
  };

  // ---------- API Settings (Optional OpenAlex API Key & Polite Mailto) ----------

  function getApiSettings() {
    try {
      const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : {};
      return {
        mailto: String(parsed.mailto || DEFAULT_MAILTO).trim() || DEFAULT_MAILTO,
        openAlexApiKey: String(parsed.openAlexApiKey || "").trim()
      };
    } catch (_) {
      return { mailto: DEFAULT_MAILTO, openAlexApiKey: "" };
    }
  }

  function saveApiSettings({ mailto, openAlexApiKey } = {}) {
    const cur = getApiSettings();
    const next = {
      mailto: mailto !== undefined ? (String(mailto).trim() || DEFAULT_MAILTO) : cur.mailto,
      openAlexApiKey: openAlexApiKey !== undefined ? String(openAlexApiKey).trim() : cur.openAlexApiKey
    };
    try { localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(next)); } catch (_) {}
    // Reset OpenAlex cooldown when user adds/changes API key
    if (next.openAlexApiKey !== cur.openAlexApiKey) {
      _setProviderStatus("openalex", { state: "ready", httpStatus: null, message: next.openAlexApiKey ? "API key configured" : "Ready", retryAtMs: 0 });
      clearCache();
    }
    return next;
  }

  function _oaParams(baseParams = {}) {
    const { mailto, openAlexApiKey } = getApiSettings();
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(baseParams)) {
      if (v !== undefined && v !== null && v !== "") p.set(k, String(v));
    }
    if (mailto) p.set("mailto", mailto);
    if (openAlexApiKey) p.set("api_key", openAlexApiKey);
    return p;
  }

  function _crMailto() {
    return getApiSettings().mailto || DEFAULT_MAILTO;
  }

  // ---------- Per-Provider Health Notification ----------

  function _setProviderStatus(pid, patch) {
    const cur = _providers[pid];
    if (!cur) return;
    Object.assign(cur, patch, { lastCheckedIso: new Date().toISOString() });
    if (patch.state === "live") cur.lastOkIso = cur.lastCheckedIso;
    _statusListeners.forEach(fn => {
      try { fn(getProviderStatuses()); } catch (_) {}
    });
  }

  function getProviderStatuses() {
    const out = {};
    const now = Date.now();
    for (const [k, v] of Object.entries(_providers)) {
      const remSec = v.retryAtMs > now ? Math.ceil((v.retryAtMs - now) / 1000) : 0;
      out[k] = { ...v, cooldownRemainingSec: remSec };
    }
    return out;
  }

  function onProviderStatusChange(cb) {
    if (typeof cb === "function") _statusListeners.add(cb);
    return () => _statusListeners.delete(cb);
  }

  function _isProviderCoolingDown(pid, forceLive = false) {
    const st = _providers[pid];
    if (!st) return false;
    if (st.state === "auth_error" && !forceLive) return true;
    if (st.retryAtMs > Date.now()) {
      // Allow manual Refresh Live to retry short cooldowns, but respect OpenAlex keyless budget exhaustion unless key set
      if (forceLive && pid !== "openalex") return false;
      if (forceLive && pid === "openalex" && getApiSettings().openAlexApiKey) return false;
      return true;
    }
    return false;
  }

  // ---------- Date & Clean Text / Markup / Chemical Formula Sanitization ----------

  function _isoDaysAgo(days) {
    const d = new Date(Date.now() - days * 86400000);
    return d.toISOString().slice(0, 10);
  }

  function _normalizePubDate(rawDate, fallbackYear = null) {
    const s = String(rawDate || "").trim();
    const m = s.match(/^(\d{4})(?:-(\d{1,2})(?:-(\d{1,2}))?)?/);
    if (m) {
      const y = parseInt(m[1], 10);
      if (y >= 1800 && y <= 2100) {
        const mo = m[2] ? Math.min(12, Math.max(1, parseInt(m[2], 10))) : null;
        const da = m[3] ? Math.min(31, Math.max(1, parseInt(m[3], 10))) : null;
        const pad = n => String(n).padStart(2, "0");
        const pubDate = mo ? (da ? `${y}-${pad(mo)}-${pad(da)}` : `${y}-${pad(mo)}`) : `${y}`;
        return { year: y, pubDate };
      }
    }
    const fy = parseInt(fallbackYear, 10);
    if (Number.isFinite(fy) && fy >= 1800 && fy <= 2100) {
      return { year: fy, pubDate: String(fy) };
    }
    return { year: null, pubDate: "" };
  }

  const _NAMED_ENTITIES = {
    amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ",
    ndash: "–", mdash: "—", minus: "−", times: "×", plusmn: "±",
    deg: "°", micro: "µ", middot: "·", bull: "•", hellip: "…",
    lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”", prime: "′", Prime: "″",
    alpha: "α", beta: "β", gamma: "γ", delta: "δ", epsilon: "ε", zeta: "ζ",
    eta: "η", theta: "θ", iota: "ι", kappa: "κ", lambda: "λ", mu: "μ",
    nu: "ν", xi: "ξ", pi: "π", rho: "ρ", sigma: "σ", tau: "τ",
    phi: "φ", chi: "χ", psi: "ψ", omega: "ω",
    Gamma: "Γ", Delta: "Δ", Theta: "Θ", Lambda: "Λ", Sigma: "Σ", Phi: "Φ", Psi: "Ψ", Omega: "Ω",
    Aring: "Å", le: "≤", ge: "≥", approx: "≈", ne: "≠", infin: "∞"
  };

  function _decodeEntitiesOnce(str) {
    return String(str || "")
      .replace(/&#x([0-9a-fA-F]{1,6});/g, (_, hex) => {
        const cp = parseInt(hex, 16);
        return Number.isFinite(cp) && cp > 0 && cp <= 0x10FFFF ? String.fromCodePoint(cp) : "";
      })
      .replace(/&#(\d{1,7});/g, (_, dec) => {
        const cp = parseInt(dec, 10);
        return Number.isFinite(cp) && cp > 0 && cp <= 0x10FFFF ? String.fromCodePoint(cp) : "";
      })
      .replace(/&([a-zA-Z]+);/g, (full, name) => (_NAMED_ENTITIES[name] !== undefined ? _NAMED_ENTITIES[name] : full));
  }

  function decodeHtmlEntities(str) {
    // Run 2 passes to safely handle double-encoded strings from Europe PMC (e.g. &lt;sub&gt;3&lt;/sub&gt;)
    return _decodeEntitiesOnce(_decodeEntitiesOnce(str));
  }

  // Fix accidental spaces inside decimal chemical stoichiometry like "Bi0. 5Na0. 5TiO3" -> "Bi0.5Na0.5TiO3"
  function normalizeChemicalFormulaSpacing(str) {
    return String(str || "")
      .replace(/([A-Z][a-z]?\d*)\.\s+(\d+)/g, "$1.$2")
      .replace(/(\b[A-Z][a-z]?)\s+(\d+(?:\.\d+)?)(?=[A-Z])/g, "$1$2");
  }

  // Strip JATS/XML/HTML tags cleanly WITHOUT inserting spaces around inline <sub>/<sup>/<i>/<b>
  function sanitizeScholarText(raw, { stripLeadingAbstract = false } = {}) {
    if (!raw) return "";
    let s = decodeHtmlEntities(raw);
    // Preserve compact attachment for inline formatting tags (sub, sup, italic, bold, scp, inf, sc)
    s = s.replace(/<\/?(?:jats:)?(?:sub|sup|inf|italic|i|em|bold|b|strong|scp|sc|monospace|roman|underline|u|span)\b[^>]*>/gi, "");
    // Replace block/structural tags with single space
    s = s.replace(/<\/?(?:jats:)?(?:p|title|sec|list|list-item|br|div|abstract|section|disp-formula|inline-formula|mml:[a-z0-9-]+|[a-z0-9:_-]+)\b[^>]*>/gi, " ");
    // Clean up any stray angle brackets from malformed XML
    s = s.replace(/\s+/g, " ").trim();
    s = normalizeChemicalFormulaSpacing(s);
    if (stripLeadingAbstract) {
      s = s.replace(/^(?:abstract|summary|graphical abstract)\s*[:.\-–—]?\s+/i, "").trim();
    }
    return s;
  }

  function _escapeHtmlPlain(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  // Render publication-grade sanitized HTML preserving <sub>, <sup>, <em> & auto-formatting chemical formulas
  function formatSafeRichHtml(raw) {
    if (!raw) return "";
    let s = decodeHtmlEntities(raw);
    // Temporarily tokenize allowed inline tags (including jats:sub, jats:sup, jats:italic)
    const tokens = [];
    const putTok = (html) => {
      const idx = tokens.length;
      tokens.push(html);
      return `\uE000T${idx}\uE001`;
    };
    s = s
      .replace(/<(?:jats:)?(?:sub|inf)\b[^>]*>([\s\S]*?)<\/(?:jats:)?(?:sub|inf)>/gi, (_, inner) =>
        putTok(`<sub>${_escapeHtmlPlain(sanitizeScholarText(inner))}</sub>`))
      .replace(/<(?:jats:)?sup\b[^>]*>([\s\S]*?)<\/(?:jats:)?sup>/gi, (_, inner) =>
        putTok(`<sup>${_escapeHtmlPlain(sanitizeScholarText(inner))}</sup>`))
      .replace(/<(?:jats:)?(?:italic|em|i)\b[^>]*>([\s\S]*?)<\/(?:jats:)?(?:italic|em|i)>/gi, (_, inner) =>
        putTok(`<em>${_escapeHtmlPlain(sanitizeScholarText(inner))}</em>`));

    // Strip all remaining tags cleanly
    s = s.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    s = normalizeChemicalFormulaSpacing(s);
    let escaped = _escapeHtmlPlain(s);

    // Auto-subscript plain-text chemical stoichiometry (e.g., Bi0.5Na0.5TiO3, MoSi2N4, MoS2, Fe3GeTe2)
    // Only triggers on realistic multi-element chemical tokens (at least 2 element symbols or element+digits ending formula)
    escaped = escaped.replace(/\b((?:[A-Z][a-z]?(?:\d+(?:\.\d+)?|[xyδ])?){2,})\b/g, (word) => {
      if (!/\d/.test(word)) return word;
      // Format 2+ element chemical formulas (e.g. Bi0.5Na0.5TiO3, MoSi2N4, WO3, BaTiO3, MoS2, Fe3GeTe2)
      if (/^(?:[A-Z][a-z]?(?:\d+(?:\.\d+)?)?){2,}$/.test(word) && !/^(?:P\d|C\d|M\d|K\d|R\d|T\d|S\d|A\d|B\d|E\d|G\d|L\d|N\d|Q\d|X\d|Y\d|Z\d)[a-z0-9]*$/i.test(word)) {
        return word.replace(/([A-Z][a-z]?)(\d+(?:\.\d+)?)/g, "$1<sub>$2</sub>");
      }
      if (/^(?:WO3|TiO2|SiO2|Al2O3|ZnO|MoS2|WS2|MoSe2|WSe2|MoTe2|WTe2|SnS2|SnSe2|Bi2Se3|Bi2Te3|In2Se3|CrI3|Fe2O3|Fe3O4|MnO2|VO2|V2O5|LiNbO3|NaNbO3|BaTiO3|SrTiO3|PbTiO3|NbSe2|TaS2|CO2|H2O|O2|N2|H2|NO2|SO2|CH4|NH3)$/.test(word)) {
        return word.replace(/([A-Z][a-z]?)(\d+(?:\.\d+)?)/g, "$1<sub>$2</sub>");
      }
      return word;
    });

    // Restore tokenized safe tags
    escaped = escaped.replace(/\uE000T(\d+)\uE001/g, (_, idx) => tokens[Number(idx)] || "");
    return escaped;
  }

  function _stripDiacritics(str) {
    return String(str || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[đĐ]/g, m => (m === "đ" ? "d" : "D"));
  }

  function _cleanOaId(raw) {
    const s = String(raw || "").trim();
    const m = s.match(/([WATSCIFP]\d+)$/i);
    return m ? m[1].toUpperCase() : s;
  }

  function _cleanDoi(raw) {
    let s = String(raw || "")
      .trim()
      .replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, "")
      .replace(/^doi:\s*/i, "")
      .trim();
    // Strip trailing sentence punctuation without breaking balanced parens like "...1620(2026)"
    s = s.replace(/[.,;:\s]+$/, "");
    if (s.endsWith(")") && !s.includes("(")) s = s.slice(0, -1);
    return s;
  }

  function _cleanOrcid(raw) {
    const m = String(raw || "").match(/(\d{4}-\d{4}-\d{4}-\d{3}[\dX])/i);
    return m ? m[1].toUpperCase() : "";
  }

  function _titleDedupKey(title) {
    return _stripDiacritics(sanitizeScholarText(title))
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "");
  }

  // Reconstruct readable abstract from OpenAlex abstract_inverted_index object
  function reconstructAbstract(invIdx) {
    if (!invIdx || typeof invIdx !== "object") return "";
    const pairs = [];
    for (const [word, positions] of Object.entries(invIdx)) {
      if (!Array.isArray(positions)) continue;
      for (const pos of positions) pairs.push([pos, word]);
    }
    if (!pairs.length) return "";
    pairs.sort((a, b) => a[0] - b[0]);
    return sanitizeScholarText(pairs.map(p => p[1]).join(" "), { stripLeadingAbstract: true });
  }

  // Exclude paratext / junk editorial filler unless explicitly requested
  const _PARATEXT_RE = /^(?:issue information|cover picture|front cover|back cover|inside front cover|inside back cover|inside cover|table of contents|masthead|editorial board|list of contributors|author index|subject index|contents list|graphical contents|advertising|acknowledg?ment to reviewers|correction to:|corrigendum to:|erratum to:)/i;

  function isJunkOrParatext(work, rawQuery = "") {
    if (!work || !work.title) return true;
    const t = String(work.title).trim();
    if (t.length < 4 || /^untitled/i.test(t)) return true;
    const ql = String(rawQuery || "").toLowerCase();
    if (work._isParatext && !/\b(cover|issue|editorial|erratum|corrigendum|toc|contents)\b/.test(ql)) return true;
    if (_PARATEXT_RE.test(t) && !/\b(cover|issue|editorial|erratum|corrigendum|contents)\b/.test(ql)) return true;
    return false;
  }

  // ---------- Smart Query Parser & Intent Detection (ACCURATE) ----------

  const _NON_PERSON_TERMS = new Set([
    "dft", "vasp", "castep", "quantum", "espresso", "wannier", "wannier90",
    "monolayer", "bilayer", "multilayer", "heterostructure", "janus", "surface", "bulk",
    "ferroelectric", "ferromagnet", "ferromagnetic", "antiferromagnet", "multiferroic", "piezoelectric",
    "valley", "spin", "rashba", "berry", "curvature", "topology", "topological", "chern",
    "band", "gap", "phonon", "optical", "absorption", "dielectric", "conductivity", "mobility",
    "strain", "defect", "defects", "interstitial", "vacancy", "doping", "adsorption", "catalysis",
    "battery", "solar", "perovskite", "graphene", "mxene", "tmd", "mos2", "mosse", "mosi2n4",
    "calculation", "calculations", "first", "principles", "ab", "initio", "simulation", "simulations",
    "study", "review", "analysis", "theory", "model", "method", "effect", "impact", "properties",
    "materials", "physics", "chemistry", "science", "journal", "nature", "letters", "communications",
    "applied", "condensed", "matter", "nanotechnology", "nanomaterials", "2d", "3d", "soc", "neb", "aimd",
    "magnetic", "electronic", "thermal", "mechanical", "structural", "transport", "polarization", "switching",
    "lead", "free", "ceramic", "ceramics", "thin", "film", "films", "crystal", "crystals", "oxide", "oxides",
    "machine", "learning", "neural", "network", "deep", "ai", "llm", "transformer", "cancer", "covid"
  ]);

  function buildAuthorNameVariants(name) {
    const clean = String(name || "").trim().replace(/\s+/g, " ");
    const ascii = _stripDiacritics(clean);
    const parts = ascii.split(/\s+/).filter(Boolean);
    const variants = new Set();
    if (clean) variants.add(clean);
    if (ascii) variants.add(ascii);
    if (parts.length === 2) {
      variants.add(`${parts[1]} ${parts[0]}`);
      variants.add(`${parts[0][0]}. ${parts[1]}`);
      variants.add(`${parts[1][0]}. ${parts[0]}`);
    } else if (parts.length === 3) {
      // Vietnamese / East Asian ordering: Family Middle Given (Vu Tien Lam) <-> Western: Tien Lam Vu / Lam Vu Tien / Lam T. Vu / T. L. Vu
      variants.add(`${parts[1]} ${parts[2]} ${parts[0]}`);
      variants.add(`${parts[2]} ${parts[0]} ${parts[1]}`);
      variants.add(`${parts[2]} ${parts[0]}`);
      variants.add(`${parts[0]} ${parts[2]}`);
      variants.add(`${parts[1][0]}. ${parts[2][0]}. ${parts[0]}`);
      variants.add(`${parts[0][0]}. ${parts[1][0]}. ${parts[2]}`);
    } else if (parts.length === 4) {
      variants.add(`${parts.slice(1).join(" ")} ${parts[0]}`);
      variants.add(`${parts[3]} ${parts[0]}`);
    }
    return Array.from(variants);
  }

  function looksLikePersonName(rawQuery) {
    const q = String(rawQuery || "").trim();
    if (!q || q.length < 4 || q.length > 48) return false;
    if (/["'()\[\]{}:\/\\=<>@#$%^*+\d]/.test(q)) return false;
    const tokens = q.split(/\s+/).filter(Boolean);
    if (tokens.length < 2 || tokens.length > 4) return false;
    // Reject if any token is a known scientific term or all-uppercase acronym (except initials like "T.")
    for (const tok of tokens) {
      const bare = _stripDiacritics(tok).replace(/\.$/, "");
      if (!bare || !/^[A-Za-z-]+$/.test(bare)) return false;
      if (_NON_PERSON_TERMS.has(bare.toLowerCase())) return false;
      if (bare.length >= 2 && bare === bare.toUpperCase()) return false;
    }
    return true;
  }

  function detectQueryIdentifier(rawQuery) {
    const raw = String(rawQuery || "").trim();
    if (!raw) return { kind: "empty", value: "", normalized: "", isPersonName: false, nameVariants: [] };

    // 1. ORCID: 0000-0002-3211-5916 or https://orcid.org/...
    const orcidM = raw.match(/(?:orcid\.org\/)?(\d{4}-\d{4}-\d{4}-\d{3}[\dX])/i);
    if (orcidM && raw.replace(orcidM[0], "").replace(/https?:\/\/(?:www\.)?/i, "").trim().length <= 4) {
      return { kind: "orcid", value: orcidM[1].toUpperCase(), normalized: orcidM[1].toUpperCase(), isPersonName: false, nameVariants: [] };
    }

    // 2. DOI: 10.xxxx/...
    const doiClean = _cleanDoi(raw);
    if (/^10\.\d{4,9}\/\S+$/i.test(doiClean) && !/\s/.test(doiClean)) {
      return { kind: "doi", value: doiClean, normalized: doiClean, isPersonName: false, nameVariants: [] };
    }

    // 3. arXiv ID: arXiv:2401.12345 or 2401.12345v2
    const arxivM = raw.match(/^(?:https?:\/\/arxiv\.org\/(?:abs|pdf)\/)?(?:arxiv:)?(\d{4}\.\d{4,5})(?:v\d+)?$/i);
    if (arxivM) {
      return { kind: "arxiv", value: arxivM[1], normalized: arxivM[1], isPersonName: false, nameVariants: [] };
    }

    // 4. Quoted exact title
    const normFormula = normalizeChemicalFormulaSpacing(raw);
    if (/^"[^"]{6,}"$/.test(normFormula)) {
      const inner = normFormula.slice(1, -1).trim();
      return { kind: "quoted_title", value: inner, normalized: inner, isPersonName: false, nameVariants: [] };
    }

    // 5. Person / Author name intent
    const isPerson = looksLikePersonName(normFormula);
    const nameVariants = isPerson ? buildAuthorNameVariants(normFormula) : [];

    return {
      kind: isPerson ? "author_name" : "text",
      value: normFormula,
      normalized: normFormula,
      isPersonName: isPerson,
      nameVariants
    };
  }

  // ---------- Dual-Layer TTL Cache (Memory + sessionStorage) ----------

  function _cacheGet(key) {
    const now = Date.now();
    const mHit = _memCache.get(key);
    if (mHit && (now - mHit.ts) < CACHE_TTL_MS) return mHit.data;
    try {
      const raw = sessionStorage.getItem(SESSION_CACHE_PREFIX + key);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && (now - parsed.ts) < CACHE_TTL_MS) {
          _memCache.set(key, parsed);
          return parsed.data;
        }
        sessionStorage.removeItem(SESSION_CACHE_PREFIX + key);
      }
    } catch (_) {}
    return null;
  }

  function _cacheSet(key, data) {
    const entry = { ts: Date.now(), data };
    if (_memCache.size >= MAX_MEM_CACHE) {
      const firstKey = _memCache.keys().next().value;
      _memCache.delete(firstKey);
    }
    _memCache.set(key, entry);
    try {
      const serialized = JSON.stringify(entry);
      if (serialized.length < 180000) {
        sessionStorage.setItem(SESSION_CACHE_PREFIX + key, serialized);
      }
    } catch (_) {
      // sessionStorage quota full — prune oldest keys silently
      try {
        const keys = [];
        for (let i = 0; i < sessionStorage.length; i++) {
          const k = sessionStorage.key(i);
          if (k && k.startsWith(SESSION_CACHE_PREFIX)) keys.push(k);
        }
        keys.slice(0, Math.ceil(keys.length / 2)).forEach(k => sessionStorage.removeItem(k));
      } catch (__) {}
    }
  }

  function clearCache() {
    _memCache.clear();
    try {
      const keys = [];
      for (let i = 0; i < sessionStorage.length; i++) {
        const k = sessionStorage.key(i);
        if (k && k.startsWith(SESSION_CACHE_PREFIX)) keys.push(k);
      }
      keys.forEach(k => sessionStorage.removeItem(k));
    } catch (_) {}
  }

  // ---------- Self-Healing Queued Fetch with Backoff, Jitter & AbortController ----------

  function _sleep(ms, signal) {
    return new Promise((resolve, reject) => {
      if (signal && signal.aborted) return reject(new DOMException("Aborted", "AbortError"));
      const t = setTimeout(() => {
        if (signal) signal.removeEventListener("abort", onAbort);
        resolve();
      }, ms);
      const onAbort = () => {
        clearTimeout(t);
        reject(new DOMException("Aborted", "AbortError"));
      };
      if (signal) signal.addEventListener("abort", onAbort, { once: true });
    });
  }

  function _enqueueProvider(provider, fn) {
    const prev = _providerQueues[provider] || Promise.resolve();
    const next = prev.catch(() => {}).then(async () => {
      const minGap = _providerMinGapMs[provider] || 150;
      const elapsed = Date.now() - (_providerLastReqMs[provider] || 0);
      if (elapsed < minGap) {
        await new Promise(r => setTimeout(r, minGap - elapsed));
      }
      _providerLastReqMs[provider] = Date.now();
      return fn();
    });
    _providerQueues[provider] = next.catch(() => {});
    return next;
  }

  function _parseRetryAfterMs(resp, fallbackMs = 1500) {
    const h = resp.headers && resp.headers.get("Retry-After");
    if (!h) return fallbackMs;
    const sec = Number(h);
    if (Number.isFinite(sec) && sec > 0) return Math.min(15000, sec * 1000);
    const dt = Date.parse(h);
    if (Number.isFinite(dt) && dt > Date.now()) return Math.min(15000, dt - Date.now());
    return fallbackMs;
  }

  async function _providerFetchJson(provider, url, { timeoutMs = 12000, forceLive = false, signal = null, maxRetries = 1 } = {}) {
    if (signal && signal.aborted) throw new DOMException("Aborted", "AbortError");

    const cacheKey = `${provider}|${url}`;
    if (!forceLive) {
      const hit = _cacheGet(cacheKey);
      if (hit !== null) {
        if (_providers[provider] && _providers[provider].state === "ready") {
          _setProviderStatus(provider, { state: "live", httpStatus: 200, message: "Cached live" });
        }
        return hit;
      }
    }

    if (_isProviderCoolingDown(provider, forceLive)) {
      const st = _providers[provider];
      const err = new Error(st.message || `${st.name} temporarily cooling down`);
      err.provider = provider;
      err.httpStatus = st.httpStatus || 429;
      err.isCooldown = true;
      throw err;
    }

    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      _setProviderStatus(provider, { state: "offline", httpStatus: 0, message: "Browser offline" });
      const err = new Error("You appear to be offline. Reconnect to search scholarly databases.");
      err.provider = provider;
      err.httpStatus = 0;
      throw err;
    }

    const retriesAllowed = provider === "openalex" ? 0 : maxRetries;

    for (let attempt = 0; attempt <= retriesAllowed; attempt++) {
      if (signal && signal.aborted) throw new DOMException("Aborted", "AbortError");
      try {
        const result = await _enqueueProvider(provider, async () => {
          const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
          let timedOut = false;
          const timer = ctrl ? setTimeout(() => { timedOut = true; ctrl.abort(); }, timeoutMs) : null;
          const onExtAbort = () => { if (ctrl) ctrl.abort(); };
          if (signal && ctrl) {
            if (signal.aborted) { clearTimeout(timer); throw new DOMException("Aborted", "AbortError"); }
            signal.addEventListener("abort", onExtAbort, { once: true });
          }

          try {
            const resp = await fetch(url, {
              headers: { "Accept": "application/json" },
              cache: forceLive ? "no-store" : "default",
              signal: ctrl ? ctrl.signal : undefined
            });

            if (resp.status === 404) {
              _setProviderStatus(provider, { state: "live", httpStatus: 200, message: "Live" });
              return { ok: true, data: null };
            }

            if (!resp.ok) {
              let detailMsg = "";
              try {
                const rawTxt = await resp.text();
                try {
                  const j = JSON.parse(rawTxt);
                  detailMsg = j.message || j.error || rawTxt.slice(0, 220);
                } catch (_) {
                  detailMsg = rawTxt.slice(0, 220);
                }
              } catch (_) {}

              const err = new Error(detailMsg || `${_providers[provider]?.name || provider} HTTP ${resp.status}`);
              err.provider = provider;
              err.httpStatus = resp.status;
              err.detail = detailMsg;
              err.retryAfterMs = _parseRetryAfterMs(resp, 900 * Math.pow(2, attempt));
              return { ok: false, err };
            }

            const data = await resp.json();
            return { ok: true, data };
          } catch (netErr) {
            if (signal && signal.aborted) throw new DOMException("Aborted", "AbortError");
            if (timedOut) {
              const e = new Error(`${_providers[provider]?.name || provider} request timed out`);
              e.provider = provider;
              e.httpStatus = 408;
              return { ok: false, err: e };
            }
            const e = new Error(netErr?.message || `${_providers[provider]?.name || provider} network error`);
            e.provider = provider;
            e.httpStatus = 0;
            return { ok: false, err: e };
          } finally {
            if (timer) clearTimeout(timer);
            if (signal) signal.removeEventListener("abort", onExtAbort);
          }
        });

        if (result.ok) {
          _setProviderStatus(provider, { state: "live", httpStatus: 200, message: "Live", retryAtMs: 0 });
          if (result.data !== null) _cacheSet(cacheKey, result.data);
          return result.data;
        }

        const err = result.err;
        // Handle HTTP 401/403 (e.g. invalid OpenAlex API key)
        if (err.httpStatus === 401 || err.httpStatus === 403) {
          const msg = provider === "openalex" && getApiSettings().openAlexApiKey
            ? "Invalid OpenAlex API key — check API Settings"
            : `${_providers[provider].name} access denied (HTTP ${err.httpStatus})`;
          _setProviderStatus(provider, { state: "auth_error", httpStatus: err.httpStatus, message: msg, retryAtMs: Date.now() + 60000 });
          console.warn(`[ScholarService:${provider}] HTTP ${err.httpStatus}:`, err.detail || err.message);
          throw err;
        }

        // Handle HTTP 429 rate limits cleanly
        if (err.httpStatus === 429) {
          const isOaBudget = provider === "openalex" && /budget|api_key|daily/i.test(err.detail || "");
          const resetM = String(err.detail || "").match(/resets at ([0-9:]+ UTC)/i);
          const cooldownMs = isOaBudget ? 120000 : Math.max(2500, err.retryAfterMs || 4000);
          const friendly = isOaBudget
            ? `OpenAlex keyless IP limit reached${resetM ? ` (resets ${resetM[1]})` : ""}`
            : `${_providers[provider].name} rate-limited (HTTP 429)`;

          if (attempt < retriesAllowed && !isOaBudget) {
            const jitter = Math.round(Math.random() * 400);
            await _sleep(Math.min(3500, (err.retryAfterMs || 1000) + jitter), signal);
            continue;
          }
          _setProviderStatus(provider, {
            state: "rate_limited",
            httpStatus: 429,
            message: friendly,
            retryAtMs: Date.now() + cooldownMs
          });
          console.warn(`[ScholarService:${provider}] HTTP 429:`, err.detail || err.message);
          throw err;
        }

        // Transient 5xx or timeout — retry once with jitter
        if (attempt < retriesAllowed && (err.httpStatus >= 500 || err.httpStatus === 408)) {
          await _sleep(700 + Math.round(Math.random() * 450), signal);
          continue;
        }

        _setProviderStatus(provider, {
          state: err.httpStatus === 0 ? "offline" : "error",
          httpStatus: err.httpStatus || 0,
          message: err.message,
          retryAtMs: Date.now() + 10000
        });
        console.warn(`[ScholarService:${provider}] Error (HTTP ${err.httpStatus}):`, err.detail || err.message);
        throw err;
      } catch (outerErr) {
        if (outerErr && outerErr.name === "AbortError") throw outerErr;
        if (attempt >= retriesAllowed) throw outerErr;
      }
    }
    return null;
  }

  // ---------- Unified Work Normalizers (OpenAlex, Crossref, Europe PMC, ORCID) ----------

  function _normalizeDocType(rawType) {
    const t = String(rawType || "").toLowerCase().trim();
    if (!t) return "article";
    if (/preprint|posted-content|working-paper/.test(t)) return "preprint";
    if (/review/.test(t)) return "review";
    if (/book-chapter|incollection|book-section|book-part/.test(t)) return "book-chapter";
    if (/monograph|edited-book|reference-book|^book$/.test(t)) return "book";
    if (/journal-article|research-article|proceedings-article|article/.test(t)) return "article";
    return t;
  }

  function _isVerifiedOaPdfUrl(url) {
    const u = String(url || "").trim();
    if (!u || !/^https?:\/\//i.test(u)) return false;
    return /\.pdf(?:$|\?|#)|\/pdf(?:\/|\?|$)|pdf=render|arxiv\.org\/pdf|pmc\/articles\/PMC|europepmc\.org\/articles\/PMC|biorxiv\.org\/.*full\.pdf|chemrxiv\.org/i.test(u);
  }

  function normalizeWork(w) {
    if (!w || typeof w !== "object") return null;
    const id = _cleanOaId(w.id);
    const doi = _cleanDoi(w.doi || w.ids?.doi || "");
    const rawTitle = String(w.display_name || w.title || "").trim();
    const title = sanitizeScholarText(rawTitle);
    if (!title) return null;

    const { year, pubDate } = _normalizePubDate(w.publication_date, w.publication_year);
    const authors = (w.authorships || []).map(a => ({
      id: _cleanOaId(a.author?.id || ""),
      name: sanitizeScholarText(a.author?.display_name || ""),
      orcid: _cleanOrcid(a.author?.orcid || ""),
      institution: sanitizeScholarText(a.institutions?.[0]?.display_name || "")
    })).filter(a => a.name);

    const src = w.primary_location?.source || w.best_oa_location?.source || null;
    const normType = _normalizeDocType(w.type);
    const venue = sanitizeScholarText(src?.display_name || (normType === "preprint" ? "Preprint" : ""));
    const venueId = _cleanOaId(src?.id || "");
    const bib = w.biblio || {};
    const pages = bib.first_page ? (bib.last_page && bib.last_page !== bib.first_page ? `${bib.first_page}-${bib.last_page}` : String(bib.first_page)) : "";

    // Strictly verify OA PDF URL (never mislabel paywalled publisher page as PDF)
    const pdfCandidates = [
      w.best_oa_location?.pdf_url,
      w.primary_location?.pdf_url,
      ...(Array.isArray(w.locations) ? w.locations.map(l => l?.pdf_url) : [])
    ].filter(Boolean);
    let pdfUrl = pdfCandidates.find(u => _isVerifiedOaPdfUrl(u)) || pdfCandidates[0] || "";
    if (!pdfUrl && w.open_access?.is_oa && _isVerifiedOaPdfUrl(w.open_access?.oa_url)) {
      pdfUrl = w.open_access.oa_url;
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
    if (!pdfUrl && arxivId) pdfUrl = `https://arxiv.org/pdf/${arxivId}.pdf`;

    const landingUrl = doi
      ? `https://doi.org/${doi}`
      : (w.primary_location?.landing_page_url || w.best_oa_location?.landing_page_url || w.id || "");
    const abstract = reconstructAbstract(w.abstract_inverted_index);
    const topics = (w.topics || []).slice(0, 4).map(t => ({
      id: _cleanOaId(t.id),
      name: sanitizeScholarText(t.display_name || "")
    })).filter(t => t.name);

    return {
      id: id || (doi ? `OA_${doi.replace(/[^a-zA-Z0-9]/g, "_").slice(0, 48)}` : `OA_${Date.now()}`),
      oaId: id,
      oaUrl: w.id || "",
      doi,
      arxivId,
      pmid: _cleanOaId(w.ids?.pmid || "").replace(/^https?:\/\/pubmed\.ncbi\.nlm\.nih\.gov\//i, ""),
      pmcid: "",
      title,
      rawTitle,
      year,
      pubDate,
      type: normType,
      _isParatext: Boolean(w.is_paratext),
      authors,
      venue,
      venueId,
      volume: bib.volume ? String(bib.volume) : "",
      issue: bib.issue ? String(bib.issue) : "",
      pages,
      citedByCount: Number.isFinite(Number(w.cited_by_count)) ? Number(w.cited_by_count) : null,
      isOa: Boolean(w.open_access?.is_oa || pdfUrl),
      pdfUrl,
      landingUrl,
      abstract,
      topics,
      relatedIds: Array.isArray(w.related_works) ? w.related_works.slice(0, 12).map(_cleanOaId) : [],
      sources: ["OpenAlex"],
      sourceTag: "OpenAlex"
    };
  }

  function normalizeCrossrefWork(item) {
    if (!item || typeof item !== "object") return null;
    if (item.type === "component") return null;
    const doi = _cleanDoi(item.DOI || "");
    const rawTitle = (Array.isArray(item.title) ? item.title[0] : item.title) || "";
    const title = sanitizeScholarText(rawTitle);
    if (!title) return null;

    const dp = (item["published-online"]?.["date-parts"]?.[0])
      || (item["published-print"]?.["date-parts"]?.[0])
      || (item.published?.["date-parts"]?.[0])
      || (item.issued?.["date-parts"]?.[0])
      || (item.created?.["date-parts"]?.[0])
      || [];
    const pad2 = n => String(n).padStart(2, "0");
    const rawDateStr = dp[0]
      ? `${dp[0]}${dp[1] ? "-" + pad2(dp[1]) : ""}${dp[2] ? "-" + pad2(dp[2]) : ""}`
      : (item.created?.["date-time"] ? String(item.created["date-time"]).slice(0, 10) : "");
    const { year, pubDate } = _normalizePubDate(rawDateStr, dp[0]);

    const authors = (item.author || []).map(a => {
      const fullName = sanitizeScholarText([a.given, a.family].filter(Boolean).join(" ") || a.name || "");
      return {
        id: _cleanOrcid(a.ORCID || "") ? `ORCID:${_cleanOrcid(a.ORCID)}` : "",
        name: fullName,
        orcid: _cleanOrcid(a.ORCID || ""),
        institution: sanitizeScholarText(a.affiliation?.[0]?.name || "")
      };
    }).filter(a => a.name);

    const venue = sanitizeScholarText((item["container-title"] || [])[0] || (item["short-container-title"] || [])[0] || "");
    const abstract = sanitizeScholarText(item.abstract || "", { stripLeadingAbstract: true });

    // Crossref links are often publisher TDM links (not public OA PDFs). Only mark as OA PDF if open license + PDF URL.
    const hasOpenLicense = Array.isArray(item.license) && item.license.some(l => /creativecommons\.org/i.test(l?.URL || ""));
    const linkPdf = (item.link || []).find(l => l && /pdf/i.test(l["content-type"] || "") && l.URL);
    let arxivId = "";
    if (doi && /^10\.48550\/arxiv\.(\d{4}\.\d{4,5})/i.test(doi)) {
      arxivId = doi.replace(/^10\.48550\/arxiv\./i, "");
    }
    let pdfUrl = "";
    if (arxivId) pdfUrl = `https://arxiv.org/pdf/${arxivId}.pdf`;
    else if (hasOpenLicense && linkPdf && _isVerifiedOaPdfUrl(linkPdf.URL)) pdfUrl = linkPdf.URL;

    let normType = _normalizeDocType(item.type);
    if (normType === "article" && /\breview\b/i.test(title)) {
      // keep type faithful; only classify review if Crossref marks review or subtype
    }
    const subjects = Array.isArray(item.subject) ? item.subject.slice(0, 4).map(s => ({ id: "", name: sanitizeScholarText(s) })).filter(x => x.name) : [];

    return {
      id: doi ? `CR_${doi.replace(/[^a-zA-Z0-9]/g, "_").slice(0, 56)}` : `CR_${_titleDedupKey(title).slice(0, 32)}_${year || 0}`,
      oaId: "",
      oaUrl: "",
      doi,
      arxivId,
      pmid: "",
      pmcid: "",
      title,
      rawTitle,
      year,
      pubDate,
      type: normType,
      _isParatext: false,
      authors,
      venue,
      venueId: "",
      volume: item.volume ? String(item.volume) : "",
      issue: item.issue ? String(item.issue) : "",
      pages: item.page ? String(item.page) : "",
      citedByCount: Number.isFinite(Number(item["is-referenced-by-count"])) ? Number(item["is-referenced-by-count"]) : null,
      isOa: Boolean(pdfUrl || hasOpenLicense),
      pdfUrl,
      landingUrl: doi ? `https://doi.org/${doi}` : (item.URL || ""),
      abstract,
      topics: subjects,
      relatedIds: [],
      sources: ["Crossref"],
      sourceTag: "Crossref"
    };
  }

  function normalizeEpmcWork(item) {
    if (!item || typeof item !== "object") return null;
    const rawTitle = String(item.title || "").trim();
    const title = sanitizeScholarText(rawTitle);
    if (!title) return null;

    const doi = _cleanDoi(item.doi || "");
    const { year, pubDate } = _normalizePubDate(item.firstPublicationDate || item.electronicPublicationDate, item.pubYear);

    const rawAuths = item.authorList?.author || [];
    let authors = rawAuths.map(a => {
      const fullName = sanitizeScholarText(a.fullName || [a.firstName, a.lastName].filter(Boolean).join(" ") || a.collectiveName || "");
      const orcid = _cleanOrcid(a.authorId?.type === "ORCID" ? a.authorId.value : "");
      return {
        id: orcid ? `ORCID:${orcid}` : "",
        name: fullName,
        orcid,
        institution: sanitizeScholarText(a.authorAffiliationDetailsList?.authorAffiliation?.[0]?.affiliation || a.affiliation || "")
      };
    }).filter(a => a.name);
    if (!authors.length && item.authorString) {
      authors = String(item.authorString).split(/,\s*/).map(n => ({ id: "", name: sanitizeScholarText(n.replace(/\.$/, "")), orcid: "", institution: "" })).filter(a => a.name);
    }

    const jInfo = item.journalInfo || {};
    const venue = sanitizeScholarText(jInfo.journal?.title || item.bookOrReportDetails?.publisher || (item.source === "PPR" ? (item.publisher || "Preprint") : ""));
    const abstract = sanitizeScholarText(item.abstractText || "", { stripLeadingAbstract: true });

    // Strictly verified Open Access PDF from Europe PMC fullTextUrlList
    const ftUrls = item.fullTextUrlList?.fullTextUrl || [];
    const oaPdfEntry = ftUrls.find(u => u && u.availabilityCode === "OA" && /pdf/i.test(u.documentStyle || "") && u.url);
    const oaHtmlEntry = ftUrls.find(u => u && u.availabilityCode === "OA" && u.url);
    let pdfUrl = oaPdfEntry ? oaPdfEntry.url : "";
    if (!pdfUrl && item.pmcid && item.isOpenAccess === "Y") {
      pdfUrl = `https://europepmc.org/articles/${item.pmcid}?pdf=render`;
    }

    const pubTypes = (item.pubTypeList?.pubType || []).map(x => String(x || "").toLowerCase());
    let normType = "article";
    if (item.source === "PPR" || pubTypes.some(t => t.includes("preprint"))) normType = "preprint";
    else if (pubTypes.some(t => t.includes("review"))) normType = "review";
    else if (pubTypes.some(t => t.includes("book"))) normType = "book";

    const keywords = (item.keywordList?.keyword || []).slice(0, 4).map(k => ({ id: "", name: sanitizeScholarText(k) })).filter(x => x.name);
    const landingUrl = doi
      ? `https://doi.org/${doi}`
      : (oaHtmlEntry?.url || (item.pmcid ? `https://europepmc.org/article/PMC/${item.pmcid}` : (item.pmid ? `https://europepmc.org/article/MED/${item.pmid}` : "")));

    return {
      id: doi ? `EPMC_${doi.replace(/[^a-zA-Z0-9]/g, "_").slice(0, 56)}` : `EPMC_${item.source || "X"}_${item.id || Date.now()}`,
      oaId: "",
      oaUrl: "",
      doi,
      arxivId: doi && /^10\.48550\/arxiv\.(\d{4}\.\d{4,5})/i.test(doi) ? doi.replace(/^10\.48550\/arxiv\./i, "") : "",
      pmid: item.pmid ? String(item.pmid) : "",
      pmcid: item.pmcid ? String(item.pmcid) : "",
      title,
      rawTitle,
      year,
      pubDate,
      type: normType,
      _isParatext: false,
      authors,
      venue,
      venueId: "",
      volume: jInfo.volume ? String(jInfo.volume) : "",
      issue: jInfo.issue ? String(jInfo.issue) : "",
      pages: item.pageInfo ? String(item.pageInfo) : "",
      citedByCount: Number.isFinite(Number(item.citedByCount)) ? Number(item.citedByCount) : null,
      isOa: Boolean(item.isOpenAccess === "Y" || pdfUrl),
      pdfUrl,
      landingUrl,
      abstract,
      topics: keywords,
      relatedIds: [],
      sources: ["Europe PMC"],
      sourceTag: "Europe PMC"
    };
  }

  function normalizeOrcidWorkGroup(group, ownerAuthor = null) {
    const ws = (group?.["work-summary"] || [])[0];
    if (!ws) return null;
    const rawTitle = ws.title?.title?.value || "";
    const title = sanitizeScholarText(rawTitle);
    if (!title) return null;

    const extIds = group?.["external-ids"]?.["external-id"] || ws?.["external-ids"]?.["external-id"] || [];
    const doiObj = extIds.find(e => String(e["external-id-type"] || "").toLowerCase() === "doi");
    const arxivObj = extIds.find(e => String(e["external-id-type"] || "").toLowerCase() === "arxiv");
    const doi = _cleanDoi(doiObj?.["external-id-value"] || "");
    const arxivId = arxivObj ? String(arxivObj["external-id-value"] || "").replace(/^arxiv:/i, "").trim() : "";

    const pd = ws["publication-date"] || {};
    const yStr = pd.year?.value || "";
    const mStr = pd.month?.value || "";
    const dStr = pd.day?.value || "";
    const rawDateStr = yStr ? `${yStr}${mStr ? "-" + mStr : ""}${dStr ? "-" + dStr : ""}` : "";
    const { year, pubDate } = _normalizePubDate(rawDateStr, yStr);

    const venue = sanitizeScholarText(ws["journal-title"]?.value || "");
    const normType = _normalizeDocType(ws.type || "journal-article");
    const authors = ownerAuthor ? [{ id: ownerAuthor.id, name: ownerAuthor.name, orcid: ownerAuthor.orcid, institution: ownerAuthor.institution || "" }] : [];

    return {
      id: doi ? `ORCIDW_${doi.replace(/[^a-zA-Z0-9]/g, "_").slice(0, 56)}` : `ORCIDW_${ws["put-code"] || _titleDedupKey(title).slice(0, 24)}`,
      oaId: "",
      oaUrl: "",
      doi,
      arxivId,
      pmid: "",
      pmcid: "",
      title,
      rawTitle,
      year,
      pubDate,
      type: normType,
      _isParatext: false,
      authors,
      venue,
      venueId: "",
      volume: "",
      issue: "",
      pages: "",
      citedByCount: null, // Never invent citation counts!
      isOa: Boolean(arxivId),
      pdfUrl: arxivId ? `https://arxiv.org/pdf/${arxivId}.pdf` : "",
      landingUrl: doi ? `https://doi.org/${doi}` : (ws.url?.value || ""),
      abstract: "",
      topics: [],
      relatedIds: [],
      sources: ["ORCID"],
      sourceTag: "ORCID"
    };
  }

  function normalizeAuthor(a) {
    if (!a || typeof a !== "object") return null;
    const inst = a.last_known_institutions?.[0] || a.affiliations?.[0]?.institution || null;
    return {
      id: _cleanOaId(a.id),
      oaId: _cleanOaId(a.id),
      name: sanitizeScholarText(a.display_name || "Unknown researcher"),
      orcid: _cleanOrcid(a.orcid || ""),
      institution: sanitizeScholarText(inst?.display_name || ""),
      country: inst?.country_code || "",
      worksCount: Number.isFinite(Number(a.works_count)) ? Number(a.works_count) : null,
      citedByCount: Number.isFinite(Number(a.cited_by_count)) ? Number(a.cited_by_count) : null,
      hIndex: Number.isFinite(Number(a.summary_stats?.h_index)) ? Number(a.summary_stats.h_index) : null,
      i10Index: Number.isFinite(Number(a.summary_stats?.i10_index)) ? Number(a.summary_stats.i10_index) : null,
      meanCited2yr: Number(a.summary_stats?.["2yr_mean_citedness"] || 0),
      topics: (a.topics || []).slice(0, 5).map(t => ({
        id: _cleanOaId(t.id),
        name: sanitizeScholarText(t.display_name || ""),
        count: t.count || 0
      })).filter(t => t.name),
      countsByYear: Array.isArray(a.counts_by_year) ? a.counts_by_year.slice().sort((x, y) => x.year - y.year) : [],
      sourceTag: "OpenAlex"
    };
  }

  function normalizeOrcidAuthor(row) {
    if (!row || !row["orcid-id"]) return null;
    const orcid = _cleanOrcid(row["orcid-id"]);
    if (!orcid) return null;
    const given = sanitizeScholarText(row["given-names"] || "");
    const family = sanitizeScholarText(row["family-names"] || "");
    const credit = sanitizeScholarText(row["credit-name"] || "");
    const name = credit || [given, family].filter(Boolean).join(" ") || orcid;
    const insts = Array.isArray(row["institution-name"]) ? row["institution-name"].map(sanitizeScholarText).filter(Boolean) : [];
    return {
      id: `ORCID:${orcid}`,
      oaId: "",
      name,
      orcid,
      institution: insts[0] || "",
      allInstitutions: insts.slice(0, 4),
      country: "",
      worksCount: null,
      citedByCount: null,
      hIndex: null,
      i10Index: null,
      meanCited2yr: 0,
      topics: [],
      countsByYear: [],
      sourceTag: "ORCID"
    };
  }

  function normalizeTopic(t) {
    if (!t || typeof t !== "object") return null;
    return {
      id: _cleanOaId(t.id),
      name: sanitizeScholarText(t.display_name || "Research topic"),
      description: sanitizeScholarText(t.description || ""),
      domain: sanitizeScholarText(t.domain?.display_name || ""),
      field: sanitizeScholarText(t.field?.display_name || ""),
      subfield: sanitizeScholarText(t.subfield?.display_name || ""),
      worksCount: Number.isFinite(Number(t.works_count)) ? Number(t.works_count) : null,
      citedByCount: Number.isFinite(Number(t.cited_by_count)) ? Number(t.cited_by_count) : null,
      keywords: Array.isArray(t.keywords) ? t.keywords.slice(0, 6).map(sanitizeScholarText).filter(Boolean) : [],
      sourceTag: "OpenAlex"
    };
  }

  function normalizeSource(s) {
    if (!s || typeof s !== "object") return null;
    return {
      id: _cleanOaId(s.id),
      oaId: _cleanOaId(s.id),
      name: sanitizeScholarText(s.display_name || "Journal / Venue"),
      publisher: sanitizeScholarText(s.host_organization_name || ""),
      type: s.type || "journal",
      issn: s.issn_l || (Array.isArray(s.issn) ? s.issn[0] : "") || "",
      isOa: Boolean(s.is_oa),
      worksCount: Number.isFinite(Number(s.works_count)) ? Number(s.works_count) : null,
      citedByCount: Number.isFinite(Number(s.cited_by_count)) ? Number(s.cited_by_count) : null,
      hIndex: Number.isFinite(Number(s.summary_stats?.h_index)) ? Number(s.summary_stats.h_index) : null,
      meanCited2yr: Number(s.summary_stats?.["2yr_mean_citedness"] || 0),
      homepage: s.homepage_url || "",
      country: s.country_code || "",
      sourceTag: "OpenAlex"
    };
  }

  function normalizeCrossrefJournal(j) {
    if (!j || !j.title) return null;
    const issn = (Array.isArray(j.ISSN) && j.ISSN[0]) ? String(j.ISSN[0]) : "";
    return {
      id: issn ? `ISSN:${issn}` : `CRJ_${_titleDedupKey(j.title).slice(0, 28)}`,
      oaId: "",
      name: sanitizeScholarText(j.title),
      publisher: sanitizeScholarText(j.publisher || ""),
      type: "journal",
      issn,
      isOa: false,
      worksCount: Number.isFinite(Number(j.counts?.["total-dois"])) ? Number(j.counts["total-dois"]) : null,
      citedByCount: null,
      hIndex: null,
      meanCited2yr: 0,
      currentDois: Number(j.counts?.["current-dois"] || 0),
      homepage: "",
      country: "",
      sourceTag: "Crossref"
    };
  }

  // ---------- Cross-Provider Deduplication & Best-Field Merging (CLEAN) ----------

  function _mergeTwoWorks(base, inc) {
    const merged = { ...base };
    const srcs = new Set([...(base.sources || [base.sourceTag]), ...(inc.sources || [inc.sourceTag])].filter(Boolean));
    merged.sources = Array.from(srcs);
    merged.sourceTag = merged.sources[0] || base.sourceTag;

    // Prefer OpenAlex ID when present (enables Cited-By & Related Works!)
    if (!merged.oaId && inc.oaId) {
      merged.oaId = inc.oaId;
      merged.id = inc.oaId;
      merged.oaUrl = inc.oaUrl || merged.oaUrl;
    }
    if (!merged.doi && inc.doi) merged.doi = inc.doi;
    if (!merged.arxivId && inc.arxivId) merged.arxivId = inc.arxivId;
    if (!merged.pmid && inc.pmid) merged.pmid = inc.pmid;
    if (!merged.pmcid && inc.pmcid) merged.pmcid = inc.pmcid;

    // Keep richer rawTitle (e.g. preserving <sub> tags) & fuller title
    if ((inc.rawTitle || "").includes("<sub") && !(merged.rawTitle || "").includes("<sub")) {
      merged.rawTitle = inc.rawTitle;
    }
    if (!merged.title || (inc.title && inc.title.length > merged.title.length + 10)) {
      merged.title = inc.title;
      merged.rawTitle = inc.rawTitle || inc.title;
    }

    // Prefer more precise publication date (YYYY-MM-DD > YYYY-MM > YYYY)
    if ((inc.pubDate || "").length > (merged.pubDate || "").length) {
      merged.pubDate = inc.pubDate;
    }
    if (!merged.year && inc.year) merged.year = inc.year;

    // Keep richer author list (more authors, or one with IDs/ORCIDs)
    const baseAuthScore = (merged.authors?.length || 0) * 10 + (merged.authors || []).filter(a => a.id || a.orcid).length;
    const incAuthScore = (inc.authors?.length || 0) * 10 + (inc.authors || []).filter(a => a.id || a.orcid).length;
    if (incAuthScore > baseAuthScore) {
      merged.authors = inc.authors;
    } else if (merged.authors?.length && inc.authors?.length) {
      // Backfill ORCIDs / institutions from incoming record by last-name match
      merged.authors = merged.authors.map(a => {
        if (a.orcid && a.institution) return a;
        const aLast = _stripDiacritics(a.name).toLowerCase().split(/\s+/).pop();
        const match = inc.authors.find(b => _stripDiacritics(b.name).toLowerCase().split(/\s+/).pop() === aLast);
        return match ? { ...a, orcid: a.orcid || match.orcid, id: a.id || match.id, institution: a.institution || match.institution } : a;
      });
    }

    // Best bibliographic metadata (Crossref often has exact volume/issue/pages!)
    if (!merged.venue && inc.venue) merged.venue = inc.venue;
    if (!merged.venueId && inc.venueId) merged.venueId = inc.venueId;
    if (!merged.volume && inc.volume) merged.volume = inc.volume;
    if (!merged.issue && inc.issue) merged.issue = inc.issue;
    if (!merged.pages && inc.pages) merged.pages = inc.pages;

    // Highest verified citation count (keep null if neither provider returned one)
    if (inc.citedByCount !== null && inc.citedByCount !== undefined) {
      if (merged.citedByCount === null || merged.citedByCount === undefined || inc.citedByCount > merged.citedByCount) {
        merged.citedByCount = inc.citedByCount;
      }
    }

    // Best verified OA PDF URL & longest clean abstract
    if (!merged.pdfUrl && inc.pdfUrl) {
      merged.pdfUrl = inc.pdfUrl;
      merged.isOa = true;
    }
    if (inc.isOa) merged.isOa = true;
    if (!merged.landingUrl && inc.landingUrl) merged.landingUrl = inc.landingUrl;
    if ((inc.abstract || "").length > (merged.abstract || "").length) {
      merged.abstract = inc.abstract;
    }
    if ((!merged.topics || !merged.topics.length) && inc.topics?.length) {
      merged.topics = inc.topics;
    }
    if ((!merged.relatedIds || !merged.relatedIds.length) && inc.relatedIds?.length) {
      merged.relatedIds = inc.relatedIds;
    }
    return merged;
  }

  function dedupeAndMergeWorks(worksList, rawQuery = "") {
    const out = [];
    const byDoi = new Map();
    const byArxiv = new Map();
    const byPmid = new Map();
    const byTitleYr = new Map();
    const byLongTitle = new Map();

    for (const w of worksList) {
      if (!w || isJunkOrParatext(w, rawQuery)) continue;
      const doiKey = w.doi ? w.doi.toLowerCase() : "";
      const arxivKey = w.arxivId ? w.arxivId.toLowerCase() : "";
      const pmidKey = w.pmid ? String(w.pmid) : "";
      const tKey = _titleDedupKey(w.title);
      const tYrKey = tKey ? `${tKey}|${w.year || ""}` : "";

      let existingIdx = -1;
      if (doiKey && byDoi.has(doiKey)) existingIdx = byDoi.get(doiKey);
      else if (arxivKey && byArxiv.has(arxivKey)) existingIdx = byArxiv.get(arxivKey);
      else if (pmidKey && byPmid.has(pmidKey)) existingIdx = byPmid.get(pmidKey);
      else if (tYrKey && byTitleYr.has(tYrKey)) existingIdx = byTitleYr.get(tYrKey);
      else if (tKey.length >= 34 && byLongTitle.has(tKey)) existingIdx = byLongTitle.get(tKey);

      if (existingIdx >= 0) {
        out[existingIdx] = _mergeTwoWorks(out[existingIdx], w);
        const m = out[existingIdx];
        if (m.doi) byDoi.set(m.doi.toLowerCase(), existingIdx);
        if (m.arxivId) byArxiv.set(m.arxivId.toLowerCase(), existingIdx);
        if (m.pmid) byPmid.set(String(m.pmid), existingIdx);
        if (tKey) {
          byTitleYr.set(`${tKey}|${m.year || ""}`, existingIdx);
          if (tKey.length >= 34) byLongTitle.set(tKey, existingIdx);
        }
      } else {
        const idx = out.length;
        out.push({ ...w, sources: Array.isArray(w.sources) ? w.sources.slice() : [w.sourceTag || "OpenAlex"] });
        if (doiKey) byDoi.set(doiKey, idx);
        if (arxivKey) byArxiv.set(arxivKey, idx);
        if (pmidKey) byPmid.set(pmidKey, idx);
        if (tKey) {
          byTitleYr.set(tYrKey, idx);
          if (tKey.length >= 34) byLongTitle.set(tKey, idx);
        }
      }
    }
    return out;
  }

  // ---------- Relevance Scoring & Strict Post-Filter Verification ----------

  function _matchesAuthorVariants(work, variants) {
    if (!variants.length) return 0;
    const authStrings = (work.authors || []).map(a => _stripDiacritics(a.name).toLowerCase());
    if (!authStrings.length) return 0;
    let best = 0;
    for (const v of variants) {
      const vl = _stripDiacritics(v).toLowerCase();
      const vParts = vl.split(/\s+/).filter(Boolean);
      for (const a of authStrings) {
        if (a === vl) return 100;
        if (vParts.length >= 2 && vParts.every(p => a.includes(p.replace(/\.$/, "")))) {
          best = Math.max(best, 85);
        } else if (vParts.length >= 3) {
          const family = vParts[0];
          const given = vParts[vParts.length - 1];
          if (a.includes(family) && a.includes(given)) best = Math.max(best, 60);
        }
      }
    }
    return best;
  }

  function _scoreWorkRelevance(work, ident) {
    let score = 0;
    const qNorm = _stripDiacritics(ident.normalized || "").toLowerCase();
    const tNorm = _stripDiacritics(work.title || "").toLowerCase();

    if (ident.isPersonName) {
      const aMatch = _matchesAuthorVariants(work, ident.nameVariants);
      score += aMatch * 4;
      if (work.sources?.includes("ORCID")) score += 260;
      if (aMatch === 0 && tNorm.includes(qNorm)) score += 90;
    } else if (qNorm) {
      const qCompact = qNorm.replace(/[^a-z0-9]/g, "");
      const tCompact = tNorm.replace(/[^a-z0-9]/g, "");
      if (tCompact === qCompact) score += 1000;
      else if (tCompact.includes(qCompact) && qCompact.length >= 12) score += 600;
      else {
        const tokens = qNorm.split(/[^a-z0-9.]+/).filter(t => t.length >= 2 && !["the", "and", "for", "with", "from", "of", "on", "in", "to", "a"].includes(t));
        const hay = `${tNorm} ${_stripDiacritics(work.abstract || "").toLowerCase()} ${_stripDiacritics(work.venue || "").toLowerCase()}`;
        let titleHits = 0, bodyHits = 0;
        for (const tok of tokens) {
          if (tNorm.includes(tok)) titleHits++;
          if (hay.includes(tok)) bodyHits++;
        }
        if (tokens.length) {
          score += (titleHits / tokens.length) * 320 + (bodyHits / tokens.length) * 140;
        }
      }
    }

    // Small completeness bonus so richly populated merged records surface cleanly
    if (work.doi) score += 12;
    if (work.abstract) score += 10;
    if (work.pdfUrl) score += 6;
    if (work.citedByCount > 0) score += Math.min(40, Math.log10(work.citedByCount + 1) * 14);
    return score;
  }

  function _applyStrictPostFilters(works, { dateFromIso, yearFrom, yearTo, oaOnly, docType }) {
    const yf = parseInt(yearFrom, 10);
    const yt = parseInt(yearTo, 10);
    return works.filter(w => {
      if (dateFromIso) {
        const d = w.pubDate || (w.year ? `${w.year}-01-01` : "");
        if (!d) return false;
        // Pad partial YYYY or YYYY-MM generously only when same prefix, else strict compare
        const cmpDate = d.length === 4 ? `${d}-12-31` : (d.length === 7 ? `${d}-31` : d.slice(0, 10));
        if (cmpDate < dateFromIso) return false;
      } else {
        if (Number.isFinite(yf) && (!w.year || w.year < yf)) return false;
        if (Number.isFinite(yt) && (!w.year || w.year > yt)) return false;
      }
      if (oaOnly && !w.pdfUrl) return false;
      if (docType && docType !== "all") {
        if (docType === "book") {
          if (w.type !== "book" && w.type !== "book-chapter") return false;
        } else if (w.type !== docType) {
          return false;
        }
      }
      return true;
    });
  }

  // ---------- Provider-Specific Query Adapters ----------

  async function _queryCrossrefWorks({ query = "", ident = null, page = 1, rows = 15, sort = "relevance", dateFromIso = null, yearFrom = null, yearTo = null, docType = "all", issn = null, orcid = null, forceLive = false, signal = null } = {}) {
    const params = new URLSearchParams();
    params.set("mailto", _crMailto());
    params.set("rows", String(Math.min(40, Math.max(10, rows))));
    if (page > 1) params.set("offset", String((page - 1) * rows));

    if (query) {
      if (ident?.isPersonName) params.set("query.author", query);
      else if (ident?.kind === "quoted_title" || query.length > 55) params.set("query.bibliographic", query);
      else params.set("query", query);
    }

    const filters = [];
    if (issn) filters.push(`issn:${issn}`);
    if (orcid) filters.push(`orcid:${orcid}`);
    if (dateFromIso) {
      filters.push(`from-pub-date:${dateFromIso}`);
    } else {
      const yf = parseInt(yearFrom, 10);
      const yt = parseInt(yearTo, 10);
      if (Number.isFinite(yf)) filters.push(`from-pub-date:${yf}-01-01`);
      if (Number.isFinite(yt)) filters.push(`until-pub-date:${yt}-12-31`);
    }
    if (docType === "article") filters.push("type:journal-article");
    else if (docType === "preprint") filters.push("type:posted-content");
    else if (docType === "book") filters.push("type:book-chapter,type:book");
    if (filters.length) params.set("filter", filters.join(","));

    if (sort === "newest") { params.set("sort", "published"); params.set("order", "desc"); }
    else if (sort === "cited") { params.set("sort", "is-referenced-by-count"); params.set("order", "desc"); }
    else if (query) { params.set("sort", "score"); params.set("order", "desc"); }

    const data = await _providerFetchJson("crossref", `${CR_BASE}/works?${params.toString()}`, { timeoutMs: 12000, forceLive, signal });
    const items = (data?.message?.items || []).map(normalizeCrossrefWork).filter(Boolean);
    return { results: items, count: Number(data?.message?.["total-results"] || items.length) };
  }

  async function _queryEpmcWorks({ query = "", ident = null, page = 1, rows = 15, sort = "relevance", dateFromIso = null, yearFrom = null, yearTo = null, oaOnly = false, docType = "all", forceLive = false, signal = null } = {}) {
    const clauses = [];
    if (ident?.kind === "doi") {
      clauses.push(`DOI:"${ident.value}"`);
    } else if (ident?.isPersonName) {
      const topVars = ident.nameVariants.slice(0, 3).map(v => `AUTH:"${v.replace(/"/g, "")}"`);
      clauses.push(`(${topVars.join(" OR ")})`);
    } else if (ident?.kind === "quoted_title") {
      clauses.push(`TITLE:"${ident.value.replace(/"/g, "")}"`);
    } else if (query) {
      clauses.push(`(${query.replace(/[{}[\]]/g, " ")})`);
    }

    const todayIso = new Date().toISOString().slice(0, 10);
    if (dateFromIso) {
      clauses.push(`FIRST_PDATE:[${dateFromIso} TO ${todayIso}]`);
    } else {
      const yf = parseInt(yearFrom, 10);
      const yt = parseInt(yearTo, 10);
      if (Number.isFinite(yf) && Number.isFinite(yt)) clauses.push(`PUB_YEAR:[${Math.min(yf, yt)} TO ${Math.max(yf, yt)}]`);
      else if (Number.isFinite(yf)) clauses.push(`PUB_YEAR:[${yf} TO 2030]`);
      else if (Number.isFinite(yt)) clauses.push(`PUB_YEAR:[1900 TO ${yt}]`);
    }

    if (oaOnly) clauses.push("OPEN_ACCESS:Y");
    if (docType === "preprint") clauses.push("SRC:PPR");
    else if (docType === "review") clauses.push('PUB_TYPE:"Review"');
    else if (docType === "article") clauses.push('PUB_TYPE:"Journal Article"');
    else if (docType === "book") clauses.push('PUB_TYPE:"Book"');

    if (!clauses.length) return { results: [], count: 0 };

    const params = new URLSearchParams();
    params.set("query", clauses.join(" AND "));
    params.set("format", "json");
    params.set("resultType", "core");
    params.set("pageSize", String(Math.min(25, Math.max(10, rows))));
    if (sort === "newest") params.set("sort", "P_PDATE_D desc");
    else if (sort === "cited") params.set("sort", "CITED desc");

    const data = await _providerFetchJson("europepmc", `${EPMC_BASE}/search?${params.toString()}`, { timeoutMs: 12000, forceLive, signal });
    const items = (data?.resultList?.result || []).map(normalizeEpmcWork).filter(Boolean);
    return { results: items, count: Number(data?.hitCount || items.length) };
  }

  async function _queryOrcidAuthors(query, { rows = 10, forceLive = false, signal = null } = {}) {
    const q = _stripDiacritics(String(query || "").trim());
    if (!q) return { results: [], count: 0 };
    const params = new URLSearchParams();
    params.set("q", q);
    params.set("rows", String(Math.min(20, Math.max(5, rows))));
    const data = await _providerFetchJson("orcid", `${ORCID_BASE}/expanded-search/?${params.toString()}`, { timeoutMs: 10000, forceLive, signal });
    const list = (data?.["expanded-result"] || []).map(normalizeOrcidAuthor).filter(Boolean);
    return { results: list, count: Number(data?.["num-found"] || list.length) };
  }

  async function _fetchOrcidWorksForProfile(orcidId, ownerAuthor = null, { forceLive = false, signal = null } = {}) {
    const clean = _cleanOrcid(orcidId);
    if (!clean) return [];
    const data = await _providerFetchJson("orcid", `${ORCID_BASE}/${encodeURIComponent(clean)}/works`, { timeoutMs: 10000, forceLive, signal });
    return (data?.group || []).map(g => normalizeOrcidWorkGroup(g, ownerAuthor)).filter(Boolean);
  }

  // ---------- Primary Federated Search Endpoints ----------

  async function searchWorks(opts = {}) {
    const {
      query = "",
      page = 1,
      perPage = 15,
      sort = "relevance",
      yearFrom = null,
      yearTo = null,
      dateWindow = null,
      oaOnly = false,
      docType = "all",
      contextFilter = null,
      forceLive = false,
      liveMultiSource = true,
      signal = null
    } = opts;

    const ident = detectQueryIdentifier(query);
    let dateFromIso = null;
    if (dateWindow === "7d" || dateWindow === "30d" || dateWindow === "90d") {
      dateFromIso = _isoDaysAgo(dateWindow === "7d" ? 7 : (dateWindow === "30d" ? 30 : 90));
    }

    const providerErrors = [];
    const liveSources = [];
    let fallbackUsed = false;
    let fallbackNotice = "";

    // ---- SHORTCUT 1: Direct DOI Resolution (OpenAlex + Crossref + Europe PMC merged!) ----
    if (!contextFilter && ident.kind === "doi") {
      const doi = ident.value;
      const tasks = [];
      if (!_isProviderCoolingDown("openalex", forceLive)) {
        tasks.push(
          _providerFetchJson("openalex", `${OA_BASE}/works/https://doi.org/${encodeURIComponent(doi)}?${_oaParams().toString()}`, { timeoutMs: 10000, forceLive, signal })
            .then(d => (d && d.id ? normalizeWork(d) : null))
            .catch(e => { if (e.name === "AbortError") throw e; providerErrors.push(e); return null; })
        );
      } else {
        providerErrors.push(new Error(_providers.openalex.message));
      }
      tasks.push(
        _providerFetchJson("crossref", `${CR_BASE}/works/${encodeURIComponent(doi)}?mailto=${encodeURIComponent(_crMailto())}`, { timeoutMs: 10000, forceLive, signal })
          .then(d => (d && d.message ? normalizeCrossrefWork(d.message) : null))
          .catch(e => { if (e.name === "AbortError") throw e; providerErrors.push(e); return null; })
      );
      tasks.push(
        _queryEpmcWorks({ ident, rows: 3, forceLive, signal })
          .then(r => r.results[0] || null)
          .catch(e => { if (e.name === "AbortError") throw e; providerErrors.push(e); return null; })
      );

      const resolved = (await Promise.all(tasks)).filter(Boolean);
      const merged = dedupeAndMergeWorks(resolved, query);
      if (!merged.length && providerErrors.length) {
        throw new Error(`Could not resolve DOI ${doi}. ${providerErrors.map(e => e.message).join(" · ")}`);
      }
      const usedSrcs = Array.from(new Set(merged.flatMap(w => w.sources || [])));
      if (!usedSrcs.includes("OpenAlex") && _providers.openalex.state !== "live") {
        fallbackUsed = true;
        fallbackNotice = `${_providers.openalex.message} — resolved live via ${usedSrcs.join(" & ")}.`;
      }
      return {
        results: merged,
        matchingProfiles: [],
        count: merged.length,
        page: 1,
        perPage,
        fetchedAt: new Date().toISOString(),
        liveSources: usedSrcs.length ? usedSrcs : ["Crossref"],
        fallbackUsed,
        fallbackNotice
      };
    }

    // ---- SHORTCUT 2: Direct arXiv Lookup ----
    if (!contextFilter && ident.kind === "arxiv") {
      const arxivDoi = `10.48550/arXiv.${ident.value}`;
      const tasks = [];
      if (!_isProviderCoolingDown("openalex", forceLive)) {
        const p = _oaParams({ search: ident.value, "per-page": 5 });
        tasks.push(
          _providerFetchJson("openalex", `${OA_BASE}/works?${p.toString()}`, { timeoutMs: 10000, forceLive, signal })
            .then(d => (d?.results || []).map(normalizeWork).filter(Boolean))
            .catch(e => { if (e.name === "AbortError") throw e; providerErrors.push(e); return []; })
        );
      }
      tasks.push(
        _providerFetchJson("crossref", `${CR_BASE}/works/${encodeURIComponent(arxivDoi)}?mailto=${encodeURIComponent(_crMailto())}`, { timeoutMs: 10000, forceLive, signal })
          .then(d => (d?.message ? [normalizeCrossrefWork(d.message)].filter(Boolean) : []))
          .catch(e => { if (e.name === "AbortError") throw e; providerErrors.push(e); return []; })
      );
      tasks.push(
        _queryEpmcWorks({ query: `EXT_ID:${ident.value} OR "${ident.value}"`, rows: 5, forceLive, signal })
          .then(r => r.results)
          .catch(e => { if (e.name === "AbortError") throw e; providerErrors.push(e); return []; })
      );
      const chunks = await Promise.all(tasks);
      const merged = dedupeAndMergeWorks(chunks.flat(), query);
      const usedSrcs = Array.from(new Set(merged.flatMap(w => w.sources || [])));
      return {
        results: merged,
        matchingProfiles: [],
        count: merged.length,
        page: 1,
        perPage,
        fetchedAt: new Date().toISOString(),
        liveSources: usedSrcs.length ? usedSrcs : ["Crossref"],
        fallbackUsed: !usedSrcs.includes("OpenAlex") && merged.length > 0,
        fallbackNotice: !usedSrcs.includes("OpenAlex") && merged.length > 0 ? `${_providers.openalex.message} — resolved via ${usedSrcs.join(" & ")}.` : ""
      };
    }

    // ---- CONTEXT DRILL-DOWN: Venue by ISSN (from Crossref Journal fallback) ----
    if (contextFilter && contextFilter.kind === "issn" && contextFilter.issn) {
      const crRes = await _queryCrossrefWorks({ issn: contextFilter.issn, page, rows: perPage, sort, dateFromIso, yearFrom, yearTo, docType, forceLive, signal });
      const filtered = _applyStrictPostFilters(dedupeAndMergeWorks(crRes.results), { dateFromIso, yearFrom, yearTo, oaOnly, docType });
      return {
        results: filtered,
        matchingProfiles: [],
        count: crRes.count,
        page,
        perPage,
        fetchedAt: new Date().toISOString(),
        liveSources: ["Crossref"],
        fallbackUsed: false,
        fallbackNotice: ""
      };
    }

    // ---- BUILD OPENALEX WORKS QUERY ----
    const oaFilters = ["is_paratext:false"];
    const oaParams = _oaParams({ page: Math.max(1, page), "per-page": perPage });

    if (!contextFilter && ident.kind === "orcid") {
      oaFilters.push(`authorships.author.orcid:${ident.value}`);
    } else if (ident.value) {
      oaParams.set("search", ident.value);
    }

    if (contextFilter) {
      if (contextFilter.kind === "cites" && contextFilter.id) oaFilters.push(`cites:${_cleanOaId(contextFilter.id)}`);
      else if (contextFilter.kind === "related" && Array.isArray(contextFilter.ids) && contextFilter.ids.length) {
        oaFilters.push(`openalex:${contextFilter.ids.map(_cleanOaId).slice(0, 15).join("|")}`);
      } else if (contextFilter.kind === "author" && contextFilter.id) {
        if (String(contextFilter.id).startsWith("ORCID:")) {
          oaFilters.push(`authorships.author.orcid:${_cleanOrcid(contextFilter.id)}`);
        } else {
          oaFilters.push(`authorships.author.id:${_cleanOaId(contextFilter.id)}`);
        }
      } else if (contextFilter.kind === "topic" && contextFilter.id) {
        oaFilters.push(`topics.id:${_cleanOaId(contextFilter.id)}`);
      } else if (contextFilter.kind === "source" && contextFilter.id) {
        oaFilters.push(`primary_location.source.id:${_cleanOaId(contextFilter.id)}`);
      }
    }

    if (dateFromIso) {
      oaFilters.push(`from_publication_date:${dateFromIso}`);
    } else {
      const yf = parseInt(yearFrom, 10);
      const yt = parseInt(yearTo, 10);
      if (Number.isFinite(yf) && Number.isFinite(yt)) oaFilters.push(`publication_year:${Math.min(yf, yt)}-${Math.max(yf, yt)}`);
      else if (Number.isFinite(yf)) oaFilters.push(`publication_year:>=${yf}`);
      else if (Number.isFinite(yt)) oaFilters.push(`publication_year:<=${yt}`);
    }

    if (oaOnly) oaFilters.push("open_access.is_oa:true");
    if (docType && docType !== "all") {
      if (docType === "book") oaFilters.push("type:book|book-chapter");
      else oaFilters.push(`type:${docType}`);
    }
    if (oaFilters.length) oaParams.set("filter", oaFilters.join(","));

    if (sort === "cited") oaParams.set("sort", "cited_by_count:desc");
    else if (sort === "newest") oaParams.set("sort", "publication_date:desc");
    else if (oaParams.has("search")) oaParams.set("sort", "relevance_score:desc");
    else oaParams.set("sort", "cited_by_count:desc");

    // ---- EXECUTE FEDERATED QUERIES WITH AUTOMATIC FAILOVER ----
    let oaWorks = [];
    let oaCount = 0;
    let oaSucceeded = false;

    const tryOpenAlex = !_isProviderCoolingDown("openalex", forceLive);
    if (tryOpenAlex) {
      try {
        const oaData = await _providerFetchJson("openalex", `${OA_BASE}/works?${oaParams.toString()}`, { timeoutMs: 11000, forceLive, signal });
        if (oaData) {
          oaWorks = (oaData.results || []).map(normalizeWork).filter(Boolean);
          oaCount = Number(oaData.meta?.count || oaWorks.length);
          oaSucceeded = true;
          liveSources.push("OpenAlex");
        }
      } catch (err) {
        if (err && err.name === "AbortError") throw err;
        providerErrors.push(err);
      }
    } else {
      providerErrors.push(new Error(_providers.openalex.message));
    }

    // Google Scholar-style "Matching Scientist Profiles" banner when searching a person's name in Papers tab!
    let matchingProfiles = [];
    let orcidAuthorWorks = [];
    if (!contextFilter && ident.isPersonName && page === 1) {
      try {
        const profRes = await searchAuthors({ query: ident.value, page: 1, perPage: 4, forceLive, signal });
        matchingProfiles = (profRes.results || []).slice(0, 3);
        // Pull verified ORCID works for the top exact-matched researcher so their full record appears immediately!
        const topMatch = matchingProfiles.find(p => {
          if (!p.orcid) return false;
          const pNorm = _stripDiacritics(p.name).toLowerCase();
          return ident.nameVariants.some(v => _stripDiacritics(v).toLowerCase() === pNorm);
        }) || matchingProfiles[0];
        if (topMatch && topMatch.orcid) {
          orcidAuthorWorks = await _fetchOrcidWorksForProfile(topMatch.orcid, topMatch, { forceLive, signal }).catch(() => []);
          if (orcidAuthorWorks.length) liveSources.push("ORCID");
        }
      } catch (e) {
        if (e && e.name === "AbortError") throw e;
      }
    }

    // Decide when to query Crossref & Europe PMC:
    //  - ALWAYS on OpenAlex failover (automatic seamless resilience!)
    //  - Also on page 1 when Crossref Live merge is enabled (fresh DOIs, abstracts, author enrichment)
    const needFailover = !oaSucceeded;
    const canQueryBackup = Boolean(ident.value || (contextFilter && contextFilter.kind === "author" && String(contextFilter.id).startsWith("ORCID:")));
    const shouldQueryCrossref = canQueryBackup && (needFailover || (liveMultiSource && page === 1 && !contextFilter));
    const shouldQueryEpmc = canQueryBackup && (needFailover || (oaOnly && !oaSucceeded) || (ident.isPersonName && page === 1));

    let crWorks = [], crCount = 0;
    let epmcWorks = [], epmcCount = 0;
    const backupTasks = [];

    if (shouldQueryCrossref) {
      const crOpts = {
        query: ident.value,
        ident,
        page: needFailover ? page : 1,
        rows: needFailover ? Math.max(perPage, 20) : 12,
        sort,
        dateFromIso,
        yearFrom,
        yearTo,
        docType,
        orcid: (contextFilter?.kind === "author" && String(contextFilter.id).startsWith("ORCID:")) ? _cleanOrcid(contextFilter.id) : null,
        forceLive,
        signal
      };
      backupTasks.push(
        _queryCrossrefWorks(crOpts)
          .then(r => { crWorks = r.results; crCount = r.count; if (crWorks.length || needFailover) liveSources.push("Crossref"); })
          .catch(e => { if (e.name === "AbortError") throw e; providerErrors.push(e); })
      );
      // For Vietnamese/East-Asian name orderings on failover, also check reversed name in Crossref if primary had few matches
      if (needFailover && ident.isPersonName && ident.nameVariants[1] && ident.nameVariants[1] !== ident.value) {
        backupTasks.push(
          _queryCrossrefWorks({ ...crOpts, query: ident.nameVariants[1], rows: 10 })
            .then(r => { crWorks = [...crWorks, ...r.results]; })
            .catch(() => {})
        );
      }
    }

    if (shouldQueryEpmc) {
      backupTasks.push(
        _queryEpmcWorks({
          query: ident.value,
          ident,
          page: needFailover ? page : 1,
          rows: needFailover ? Math.max(perPage, 20) : 10,
          sort,
          dateFromIso,
          yearFrom,
          yearTo,
          oaOnly,
          docType,
          forceLive,
          signal
        })
          .then(r => { epmcWorks = r.results; epmcCount = r.count; if (epmcWorks.length || needFailover) liveSources.push("Europe PMC"); })
          .catch(e => { if (e.name === "AbortError") throw e; providerErrors.push(e); })
      );
    }

    // If drilling into an ORCID author while OpenAlex is down, pull ORCID works directly
    if (needFailover && contextFilter?.kind === "author" && String(contextFilter.id).startsWith("ORCID:")) {
      backupTasks.push(
        _fetchOrcidWorksForProfile(_cleanOrcid(contextFilter.id), null, { forceLive, signal })
          .then(ws => { orcidAuthorWorks = [...orcidAuthorWorks, ...ws]; if (ws.length) liveSources.push("ORCID"); })
          .catch(() => {})
      );
    }

    if (backupTasks.length) await Promise.all(backupTasks);

    // Merge, deduplicate, clean & strictly enforce user filters
    const rawPool = [...oaWorks, ...orcidAuthorWorks, ...epmcWorks, ...crWorks];
    let merged = dedupeAndMergeWorks(rawPool, query);
    merged = _applyStrictPostFilters(merged, { dateFromIso, yearFrom, yearTo, oaOnly, docType });

    // For author-name queries, keep authentic matches (authored by name variant OR verified ORCID work OR explicit title mention)
    if (ident.isPersonName && merged.length > 0) {
      const strong = merged.filter(w =>
        w.sources?.includes("ORCID") ||
        _matchesAuthorVariants(w, ident.nameVariants) >= 60 ||
        _stripDiacritics(w.title).toLowerCase().includes(_stripDiacritics(ident.value).toLowerCase())
      );
      if (strong.length >= 2) merged = strong;
    }

    // If every single provider failed with zero results, throw structured real diagnostic error
    if (!oaSucceeded && !merged.length && !matchingProfiles.length && providerErrors.length) {
      const uniqueMsgs = Array.from(new Set(providerErrors.map(e => e.message).filter(Boolean)));
      const err = new Error(uniqueMsgs.join(" · ") || "All scholarly API providers are currently unreachable.");
      err.providerErrors = uniqueMsgs;
      throw err;
    }

    // Strict sort fidelity
    if (sort === "newest") {
      merged.sort((a, b) => String(b.pubDate || b.year || "").localeCompare(String(a.pubDate || a.year || "")));
    } else if (sort === "cited") {
      merged.sort((a, b) => (b.citedByCount ?? -1) - (a.citedByCount ?? -1));
    } else if (ident.value && (!oaSucceeded || orcidAuthorWorks.length > 0 || crWorks.length > 0)) {
      merged.sort((a, b) => _scoreWorkRelevance(b, ident) - _scoreWorkRelevance(a, ident));
    }

    const dedupSources = Array.from(new Set(liveSources));
    if (needFailover && (merged.length > 0 || dedupSources.length > 0)) {
      fallbackUsed = true;
      fallbackNotice = `${_providers.openalex.message || "OpenAlex temporarily throttled"} — showing live results from ${dedupSources.join(", ") || "backup providers"}.`;
    }

    const totalCount = oaSucceeded
      ? Math.max(oaCount, merged.length)
      : Math.max(merged.length, ident.isPersonName ? merged.length : Math.max(crCount, epmcCount));

    return {
      results: merged.slice(0, Math.max(perPage, 25)),
      matchingProfiles,
      count: totalCount,
      page,
      perPage,
      fetchedAt: new Date().toISOString(),
      liveSources: dedupSources.length ? dedupSources : ["Crossref"],
      fallbackUsed,
      fallbackNotice
    };
  }

  async function searchAuthors(opts = {}) {
    const { query = "", page = 1, perPage = 15, sort = "relevance", topicId = null, forceLive = false, signal = null } = opts;
    const ident = detectQueryIdentifier(query);
    const providerErrors = [];

    // Direct ORCID lookup (try OpenAlex then ORCID Public API)
    if (ident.kind === "orcid") {
      if (!_isProviderCoolingDown("openalex", forceLive)) {
        try {
          const single = await _providerFetchJson("openalex", `${OA_BASE}/authors/https://orcid.org/${encodeURIComponent(ident.value)}?${_oaParams().toString()}`, { timeoutMs: 10000, forceLive, signal });
          if (single && single.id) {
            return { results: [normalizeAuthor(single)], count: 1, page: 1, perPage, fetchedAt: new Date().toISOString(), liveSources: ["OpenAlex"], fallbackUsed: false, fallbackNotice: "" };
          }
        } catch (e) {
          if (e.name === "AbortError") throw e;
          providerErrors.push(e);
        }
      }
      const orcidProf = await _fetchOrcidAuthorSummary(ident.value, { forceLive, signal });
      if (orcidProf) {
        return {
          results: [orcidProf], count: 1, page: 1, perPage, fetchedAt: new Date().toISOString(),
          liveSources: ["ORCID"],
          fallbackUsed: true,
          fallbackNotice: `${_providers.openalex.message} — resolved scientist directly from ORCID Public API.`
        };
      }
    }

    // Try OpenAlex /authors first
    if (!_isProviderCoolingDown("openalex", forceLive)) {
      try {
        const params = _oaParams({ page: Math.max(1, page), "per-page": perPage });
        if (ident.value) params.set("search", ident.value);
        if (topicId) params.set("filter", `topics.id:${_cleanOaId(topicId)}`);
        if (sort === "cited") params.set("sort", "cited_by_count:desc");
        else if (sort === "newest") params.set("sort", "works_count:desc");
        else if (params.has("search")) params.set("sort", "relevance_score:desc");
        else params.set("sort", "cited_by_count:desc");

        const data = await _providerFetchJson("openalex", `${OA_BASE}/authors?${params.toString()}`, { timeoutMs: 11000, forceLive, signal });
        if (data) {
          return {
            results: (data.results || []).map(normalizeAuthor).filter(Boolean),
            count: Number(data.meta?.count || 0),
            page, perPage,
            fetchedAt: new Date().toISOString(),
            liveSources: ["OpenAlex"],
            fallbackUsed: false,
            fallbackNotice: ""
          };
        }
      } catch (e) {
        if (e.name === "AbortError") throw e;
        providerErrors.push(e);
      }
    } else {
      providerErrors.push(new Error(_providers.openalex.message));
    }

    // Automatic Failover to ORCID Public API (/expanded-search/)
    if (ident.value) {
      try {
        const orcidRes = await _queryOrcidAuthors(ident.value, { rows: perPage, forceLive, signal });
        let results = orcidRes.results || [];
        // Rank exact / diacritic-normalized name matches to the very top
        const variants = buildAuthorNameVariants(ident.value).map(v => _stripDiacritics(v).toLowerCase());
        results.sort((a, b) => {
          const scoreName = (x) => {
            const xn = _stripDiacritics(x.name).toLowerCase();
            if (variants.includes(xn)) return 100 + (x.institution ? 15 : 0);
            const parts = _stripDiacritics(ident.value).toLowerCase().split(/\s+/);
            const hits = parts.filter(p => xn.includes(p)).length;
            return hits * 20 + (x.institution ? 10 : 0);
          };
          return scoreName(b) - scoreName(a);
        });
        return {
          results,
          count: orcidRes.count,
          page: 1,
          perPage,
          fetchedAt: new Date().toISOString(),
          liveSources: ["ORCID"],
          fallbackUsed: true,
          fallbackNotice: `${_providers.openalex.message || "OpenAlex rate-limited"} — showing live researcher profiles from ORCID Public API.`
        };
      } catch (e) {
        if (e.name === "AbortError") throw e;
        providerErrors.push(e);
      }
    }

    throw new Error(providerErrors.map(e => e.message).filter(Boolean).join(" · ") || "Author search unavailable.");
  }

  async function _fetchOrcidAuthorSummary(orcidId, { forceLive = false, signal = null } = {}) {
    const clean = _cleanOrcid(orcidId);
    if (!clean) return null;
    const [person, worksData] = await Promise.all([
      _providerFetchJson("orcid", `${ORCID_BASE}/${encodeURIComponent(clean)}/person`, { timeoutMs: 10000, forceLive, signal }).catch(() => null),
      _providerFetchJson("orcid", `${ORCID_BASE}/${encodeURIComponent(clean)}/works`, { timeoutMs: 10000, forceLive, signal }).catch(() => null)
    ]);
    if (!person && !worksData) return null;
    const n = person?.name || {};
    const credit = sanitizeScholarText(n["credit-name"]?.value || "");
    const fullName = credit || sanitizeScholarText([n["given-names"]?.value, n["family-names"]?.value].filter(Boolean).join(" ")) || clean;
    const keywords = (person?.keywords?.keyword || []).map(k => ({ id: "", name: sanitizeScholarText(k.content || ""), count: 0 })).filter(k => k.name);
    const groups = worksData?.group || [];

    // Compute real yearly publication counts from ORCID works
    const yrMap = new Map();
    groups.forEach(g => {
      const y = parseInt(g?.["work-summary"]?.[0]?.["publication-date"]?.year?.value, 10);
      if (Number.isFinite(y) && y >= 1980 && y <= 2030) {
        const cur = yrMap.get(y) || { year: y, works_count: 0, cited_by_count: 0 };
        cur.works_count++;
        yrMap.set(y, cur);
      }
    });

    return {
      id: `ORCID:${clean}`,
      oaId: "",
      name: fullName,
      orcid: clean,
      institution: "",
      country: person?.addresses?.address?.[0]?.country?.value || "",
      worksCount: groups.length,
      citedByCount: null,
      hIndex: null,
      i10Index: null,
      meanCited2yr: 0,
      topics: keywords.slice(0, 6),
      countsByYear: Array.from(yrMap.values()).sort((a, b) => a.year - b.year),
      _rawOrcidGroups: groups,
      sourceTag: "ORCID"
    };
  }

  async function getAuthorProfile(authorId, hintAuthor = null) {
    const rawId = String(authorId || "").trim();
    if (!rawId) return null;

    const isOrcidKey = rawId.startsWith("ORCID:") || Boolean(_cleanOrcid(rawId));
    const orcidVal = _cleanOrcid(rawId) || _cleanOrcid(hintAuthor?.orcid || "");

    // 1) Try OpenAlex full profile if not an ORCID-only fallback and OpenAlex isn't cooling down
    if (!isOrcidKey && !_isProviderCoolingDown("openalex", false)) {
      try {
        const cleanId = _cleanOaId(rawId);
        const [authorRaw, topWorksRes, recentWorksRes] = await Promise.all([
          _providerFetchJson("openalex", `${OA_BASE}/authors/${encodeURIComponent(cleanId)}?${_oaParams().toString()}`, { timeoutMs: 11000 }),
          searchWorks({ contextFilter: { kind: "author", id: cleanId }, sort: "cited", perPage: 12 }),
          searchWorks({ contextFilter: { kind: "author", id: cleanId }, sort: "newest", perPage: 12 })
        ]);
        const author = normalizeAuthor(authorRaw);
        if (author) {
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
          return {
            author,
            topWorks: topWorksRes.results || [],
            recentWorks: recentWorksRes.results || [],
            coAuthors: Array.from(coMap.values()).sort((a, b) => b.count - a.count).slice(0, 10),
            metricChartMode: "citations"
          };
        }
      } catch (_) {}
    }

    // 2) Full ORCID + Crossref + Europe PMC Profile (works even when OpenAlex is rate-limited!)
    if (orcidVal) {
      const orcidAuth = await _fetchOrcidAuthorSummary(orcidVal);
      if (!orcidAuth) return null;
      if (!orcidAuth.institution && hintAuthor?.institution) orcidAuth.institution = hintAuthor.institution;

      // Also fetch employment affiliation from ORCID if missing
      if (!orcidAuth.institution) {
        try {
          const emp = await _providerFetchJson("orcid", `${ORCID_BASE}/${encodeURIComponent(orcidVal)}/employments`, { timeoutMs: 8000 }).catch(() => null);
          const orgName = emp?.["affiliation-group"]?.[0]?.summaries?.[0]?.["employment-summary"]?.organization?.name;
          if (orgName) orcidAuth.institution = sanitizeScholarText(orgName);
        } catch (_) {}
      }

      const orcidWorks = (orcidAuth._rawOrcidGroups || []).map(g => normalizeOrcidWorkGroup(g, orcidAuth)).filter(Boolean);
      // Enrich with Crossref & Europe PMC for real citation counts, full author lists & co-authors!
      const [crRes, epmcRes] = await Promise.all([
        _queryCrossrefWorks({ orcid: orcidVal, rows: 25, sort: "cited" }).catch(() => ({ results: [] })),
        _queryEpmcWorks({ ident: detectQueryIdentifier(orcidAuth.name), rows: 15, sort: "cited" }).catch(() => ({ results: [] }))
      ]);

      const merged = dedupeAndMergeWorks([...orcidWorks, ...(crRes.results || []), ...(epmcRes.results || [])], orcidAuth.name);
      const totalCites = merged.reduce((s, w) => s + (Number.isFinite(w.citedByCount) ? w.citedByCount : 0), 0);
      const hasAnyCites = merged.some(w => Number.isFinite(w.citedByCount));
      if (hasAnyCites) {
        orcidAuth.citedByCount = totalCites;
        const sortedCites = merged.map(w => Number(w.citedByCount || 0)).sort((a, b) => b - a);
        let h = 0;
        for (let i = 0; i < sortedCites.length; i++) if (sortedCites[i] >= i + 1) h = i + 1;
        orcidAuth.hIndex = h;
        orcidAuth.i10Index = sortedCites.filter(c => c >= 10).length;
      }
      orcidAuth.worksCount = Math.max(orcidAuth.worksCount || 0, merged.length);

      const recentWorks = merged.slice().sort((a, b) => String(b.pubDate || b.year || "").localeCompare(String(a.pubDate || a.year || ""))).slice(0, 20);
      const topWorks = merged.slice().sort((a, b) => (b.citedByCount ?? -1) - (a.citedByCount ?? -1)).slice(0, 20);

      // Derive clean, deduplicated co-authors (exclude self variants & merge reversed name orderings!)
      const ownerTokens = _stripDiacritics(orcidAuth.name).toLowerCase().split(/\s+/).filter(Boolean);
      const ownerTokenSet = new Set(ownerTokens);
      const ownerInits = ownerTokens.map(t => t[0]).sort().join("");
      const _isSelfName = (nameStr) => {
        const toks = _stripDiacritics(nameStr).toLowerCase().replace(/\./g, "").split(/\s+/).filter(Boolean);
        if (!toks.length) return true;
        if (toks.length >= 2 && toks.every(t => ownerTokenSet.has(t))) return true;
        // Catch abbreviated forms like "Lam VT", "VT Lam", "Vu TL", "T. L. Vu"
        if (toks.length === 2) {
          const [a, b] = toks;
          if (ownerTokenSet.has(a) && (a[0] + b).split("").sort().join("") === ownerInits) return true;
          if (ownerTokenSet.has(b) && (b[0] + a).split("").sort().join("") === ownerInits) return true;
        }
        return false;
      };
      const coMap = new Map();
      merged.forEach(w => {
        (w.authors || []).forEach(a => {
          if (!a.name || (a.orcid && a.orcid === orcidVal) || _isSelfName(a.name)) return;
          const canonTokens = _stripDiacritics(a.name).toLowerCase().replace(/[^a-z\s]/g, "").split(/\s+/).filter(Boolean).sort().join("_");
          const key = a.orcid ? `ORCID:${a.orcid}` : canonTokens;
          if (!key) return;
          const cur = coMap.get(key) || { id: a.orcid ? `ORCID:${a.orcid}` : "", name: a.name, institution: a.institution, count: 0 };
          if (a.name.length > cur.name.length) cur.name = a.name;
          if (!cur.id && a.orcid) cur.id = `ORCID:${a.orcid}`;
          cur.count++;
          coMap.set(key, cur);
        });
      });

      return {
        author: orcidAuth,
        topWorks,
        recentWorks,
        coAuthors: Array.from(coMap.values()).sort((a, b) => b.count - a.count).slice(0, 10),
        metricChartMode: "publications"
      };
    }

    return null;
  }

  async function searchTopics(opts = {}) {
    const { query = "", page = 1, perPage = 15, sort = "relevance", forceLive = false, signal = null } = opts;
    const q = normalizeChemicalFormulaSpacing(String(query || "").trim());

    if (!_isProviderCoolingDown("openalex", forceLive)) {
      try {
        const params = _oaParams({ page: Math.max(1, page), "per-page": perPage });
        if (q) params.set("search", q);
        if (sort === "cited") params.set("sort", "cited_by_count:desc");
        else if (sort === "newest") params.set("sort", "works_count:desc");
        else if (params.has("search")) params.set("sort", "relevance_score:desc");
        else params.set("sort", "cited_by_count:desc");

        const data = await _providerFetchJson("openalex", `${OA_BASE}/topics?${params.toString()}`, { timeoutMs: 11000, forceLive, signal });
        if (data) {
          return {
            results: (data.results || []).map(normalizeTopic).filter(Boolean),
            count: Number(data.meta?.count || 0),
            page, perPage,
            fetchedAt: new Date().toISOString(),
            liveSources: ["OpenAlex"],
            fallbackUsed: false,
            fallbackNotice: ""
          };
        }
      } catch (e) {
        if (e.name === "AbortError") throw e;
      }
    }

    // Seamless fallback: synthesize real research topic clusters from Europe PMC + Crossref subjects/keywords!
    const [epmcRes, crRes] = await Promise.all([
      _queryEpmcWorks({ query: q || "condensed matter materials", rows: 20, forceLive, signal }).catch(() => ({ results: [] })),
      _queryCrossrefWorks({ query: q || "condensed matter materials", rows: 20, forceLive, signal }).catch(() => ({ results: [] }))
    ]);
    const topicMap = new Map();
    [...(epmcRes.results || []), ...(crRes.results || [])].forEach(w => {
      (w.topics || []).forEach(t => {
        const k = t.name.toLowerCase();
        const cur = topicMap.get(k) || { id: "", name: t.name, description: `Discovered across indexed literature matching "${q || "research"}".`, domain: "Scholarly Subject", field: "", subfield: "", worksCount: 0, citedByCount: 0, keywords: [], sourceTag: w.sourceTag };
        cur.worksCount++;
        cur.citedByCount += Number(w.citedByCount || 0);
        topicMap.set(k, cur);
      });
    });
    const list = Array.from(topicMap.values()).sort((a, b) => b.worksCount - a.worksCount).slice(0, perPage);
    if (!list.length && q) {
      list.push({ id: "", name: q, description: `Explore recent peer-reviewed publications and scientists working on "${q}".`, domain: "Research Query", field: "", subfield: "", worksCount: (epmcRes.count || 0) + (crRes.count || 0), citedByCount: null, keywords: [], sourceTag: "Crossref" });
    }
    return {
      results: list,
      count: list.length,
      page: 1,
      perPage,
      fetchedAt: new Date().toISOString(),
      liveSources: ["Crossref", "Europe PMC"],
      fallbackUsed: true,
      fallbackNotice: `${_providers.openalex.message || "OpenAlex throttled"} — showing research subjects aggregated live from Crossref & Europe PMC.`
    };
  }

  async function searchSources(opts = {}) {
    const { query = "", page = 1, perPage = 15, sort = "relevance", oaOnly = false, forceLive = false, signal = null } = opts;
    const q = String(query || "").trim();

    if (!_isProviderCoolingDown("openalex", forceLive)) {
      try {
        const params = _oaParams({ page: Math.max(1, page), "per-page": perPage });
        if (q) params.set("search", q);
        if (oaOnly) params.set("filter", "is_oa:true");
        if (sort === "cited") params.set("sort", "cited_by_count:desc");
        else if (sort === "newest") params.set("sort", "works_count:desc");
        else if (params.has("search")) params.set("sort", "relevance_score:desc");
        else params.set("sort", "cited_by_count:desc");

        const data = await _providerFetchJson("openalex", `${OA_BASE}/sources?${params.toString()}`, { timeoutMs: 11000, forceLive, signal });
        if (data) {
          return {
            results: (data.results || []).map(normalizeSource).filter(Boolean),
            count: Number(data.meta?.count || 0),
            page, perPage,
            fetchedAt: new Date().toISOString(),
            liveSources: ["OpenAlex"],
            fallbackUsed: false,
            fallbackNotice: ""
          };
        }
      } catch (e) {
        if (e.name === "AbortError") throw e;
      }
    }

    // Automatic Failover: Crossref /journals endpoint (CORS ACAO=*)
    const params = new URLSearchParams();
    params.set("mailto", _crMailto());
    params.set("rows", String(perPage));
    if (page > 1) params.set("offset", String((page - 1) * perPage));
    if (q) params.set("query", q);
    const data = await _providerFetchJson("crossref", `${CR_BASE}/journals?${params.toString()}`, { timeoutMs: 11000, forceLive, signal });
    const items = (data?.message?.items || []).map(normalizeCrossrefJournal).filter(Boolean);
    return {
      results: items,
      count: Number(data?.message?.["total-results"] || items.length),
      page, perPage,
      fetchedAt: new Date().toISOString(),
      liveSources: ["Crossref"],
      fallbackUsed: true,
      fallbackNotice: `${_providers.openalex.message || "OpenAlex throttled"} — showing live journal directory from Crossref.`
    };
  }

  // On-demand Crossref + Europe PMC enrichment (exact biblio + missing abstract!)
  async function enrichWorkViaCrossref(work) {
    const doi = _cleanDoi(work?.doi || "");
    if (!doi) return work;
    const [crData, epmcRes] = await Promise.all([
      _providerFetchJson("crossref", `${CR_BASE}/works/${encodeURIComponent(doi)}?mailto=${encodeURIComponent(_crMailto())}`, { timeoutMs: 9000 }).catch(() => null),
      !work.abstract ? _queryEpmcWorks({ ident: { kind: "doi", value: doi }, rows: 1 }).catch(() => ({ results: [] })) : Promise.resolve({ results: [] })
    ]);
    let enriched = { ...work };
    if (crData && crData.message) {
      const crNorm = normalizeCrossrefWork(crData.message);
      if (crNorm) enriched = _mergeTwoWorks(enriched, crNorm);
    }
    if (epmcRes.results && epmcRes.results[0]) {
      enriched = _mergeTwoWorks(enriched, epmcRes.results[0]);
    }
    enriched._crossrefEnriched = true;
    return enriched;
  }

  async function testProviderConnections() {
    const probes = [
      { id: "openalex", url: `${OA_BASE}/works?${_oaParams({ "per-page": 1, search: "graphene" }).toString()}` },
      { id: "crossref", url: `${CR_BASE}/works?query=graphene&rows=1&mailto=${encodeURIComponent(_crMailto())}` },
      { id: "europepmc", url: `${EPMC_BASE}/search?query=graphene&format=json&pageSize=1` },
      { id: "orcid", url: `${ORCID_BASE}/expanded-search/?q=graphene&rows=1` }
    ];
    const results = {};
    for (const p of probes) {
      const t0 = performance.now();
      // Reset cooldown temporarily for explicit manual connection test
      _providers[p.id].retryAtMs = 0;
      try {
        await _providerFetchJson(p.id, p.url, { timeoutMs: 8000, forceLive: true, maxRetries: 0 });
        results[p.id] = { ok: true, ms: Math.round(performance.now() - t0), status: 200, message: "Connected (HTTP 200)" };
      } catch (e) {
        results[p.id] = { ok: false, ms: Math.round(performance.now() - t0), status: e.httpStatus || 0, message: _providers[p.id].message || e.message };
      }
    }
    return results;
  }

  // ---------- Publication-Grade Citation Formatter (BibTeX, APA, IEEE, Nature) ----------

  function _escapeBibtex(str) {
    return sanitizeScholarText(str)
      .replace(/\\/g, "\\textbackslash{}")
      .replace(/([&%$#_])/g, "\\$1")
      .replace(/~/g, "\\textasciitilde{}")
      .replace(/\^/g, "\\textasciicircum{}");
  }

  function _splitAuthorName(fullName) {
    const parts = sanitizeScholarText(fullName).split(/\s+/).filter(Boolean);
    if (!parts.length) return { first: "", last: "Author", initials: "" };
    if (parts.length === 1) return { first: "", last: parts[0], initials: "" };
    const last = parts[parts.length - 1];
    const given = parts.slice(0, -1);
    const initials = given.map(p => p[0].toUpperCase() + ".").join(" ");
    return { first: given.join(" "), last, initials };
  }

  function formatCitations(work) {
    if (!work) return { bibtex: "", apa: "", ieee: "", nature: "" };
    const names = (work.authors || []).map(a => sanitizeScholarText(a.name)).filter(Boolean);
    const parsed = names.map(_splitAuthorName);
    const year = work.year || "n.d.";
    const title = sanitizeScholarText(work.title || "Untitled");
    const venue = sanitizeScholarText(work.venue || "");
    const vol = sanitizeScholarText(work.volume || "");
    const iss = sanitizeScholarText(work.issue || "");
    const pages = sanitizeScholarText(work.pages || "");
    const doi = _cleanDoi(work.doi || "");

    // 1. BibTeX (properly escaped LaTeX special characters, preserves chemical formulas cleanly)
    const firstLast = _stripDiacritics(parsed[0]?.last || "author").toLowerCase().replace(/[^a-z0-9]/g, "") || "ref";
    const firstWord = _stripDiacritics(title).toLowerCase().replace(/[^a-z0-9\s]/g, "").split(/\s+/).find(w => w.length > 3) || "paper";
    const bibKey = `${firstLast}${year}${firstWord}`;
    const entryType = work.type === "book" ? "book" : (work.type === "book-chapter" ? "incollection" : "article");
    const bibFields = [
      `  title = {{${_escapeBibtex(title)}}}`,
      `  author = {${names.map(_escapeBibtex).join(" and ") || "Unknown"}}`,
      venue ? `  journal = {${_escapeBibtex(venue)}}` : null,
      `  year = {${year}}`,
      vol ? `  volume = {${_escapeBibtex(vol)}}` : null,
      iss ? `  number = {${_escapeBibtex(iss)}}` : null,
      pages ? `  pages = {${_escapeBibtex(pages)}}` : null,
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

  // ---------- Personal Reading List ("My Library"), History & Throttled Alerts ----------

  function loadLibrary() {
    try {
      const raw = localStorage.getItem(LIB_STORAGE_KEY);
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch (_) { return []; }
  }

  function _saveLibrary(items) {
    try { localStorage.setItem(LIB_STORAGE_KEY, JSON.stringify(items)); } catch (_) {}
  }

  function isWorkSaved(workId) {
    const cid = _cleanOaId(workId);
    return loadLibrary().some(item => item.id === cid || item.id === workId);
  }

  function toggleSaveWork(work) {
    if (!work || !work.id) return { saved: false, list: loadLibrary() };
    const list = loadLibrary();
    const idx = list.findIndex(item => item.id === work.id || (work.doi && item.doi && item.doi.toLowerCase() === work.doi.toLowerCase()));
    if (idx >= 0) {
      list.splice(idx, 1);
      _saveLibrary(list);
      return { saved: false, list };
    }
    list.unshift({ ...work, savedAt: new Date().toISOString(), note: "", tags: [] });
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
      if (w.note) bib = bib.replace(/\n\}$/, `,\n  note = {${_escapeBibtex(w.note)}}\n}`);
      return bib;
    }).join("\n\n");
  }

  function exportLibraryCsv(items = null) {
    const list = Array.isArray(items) ? items : loadLibrary();
    const csvCell = v => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const header = ["Title", "Authors", "Year", "Venue", "Citations", "DOI", "Open Access PDF", "Tags", "Notes"].map(csvCell).join(",");
    const rows = list.map(w => [
      sanitizeScholarText(w.title),
      (w.authors || []).map(a => a.name).join("; "),
      w.year || "",
      w.venue || "",
      w.citedByCount ?? "",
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
    } catch (_) { return []; }
  }

  function pushSearchHistory(query) {
    const q = normalizeChemicalFormulaSpacing(String(query || "").trim());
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

  function loadAlerts() {
    try {
      const raw = localStorage.getItem(ALERTS_STORAGE_KEY);
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch (_) { return []; }
  }

  function _saveAlerts(alerts) {
    try { localStorage.setItem(ALERTS_STORAGE_KEY, JSON.stringify(alerts)); } catch (_) {}
  }

  function addOrUpdateAlert(query, { latestWorkId = "", totalCount = 0 } = {}) {
    const q = normalizeChemicalFormulaSpacing(String(query || "").trim());
    if (!q) return { added: false, alerts: loadAlerts() };
    const alerts = loadAlerts();
    if (alerts.some(a => a.query.toLowerCase() === q.toLowerCase())) return { added: false, alerts };
    alerts.unshift({
      id: `al_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      query: q,
      createdAt: new Date().toISOString(),
      lastCheckedIso: new Date().toISOString(),
      sinceDate: _isoDaysAgo(30),
      lastLatestId: latestWorkId || "",
      lastTotalCount: Number(totalCount || 0),
      recentCount: 0,
      topRecentTitle: "",
      topRecentDate: ""
    });
    _saveAlerts(alerts.slice(0, 20));
    return { added: true, alerts: loadAlerts() };
  }

  function removeAlert(alertId) {
    const next = loadAlerts().filter(a => a.id !== alertId);
    _saveAlerts(next);
    return next;
  }

  function markAlertRead(alertId) {
    const alerts = loadAlerts();
    const item = alerts.find(a => a.id === alertId);
    if (item) {
      item.recentCount = 0;
      item.sinceDate = new Date().toISOString().slice(0, 10);
      item.lastCheckedIso = new Date().toISOString();
      _saveAlerts(alerts);
    }
    return alerts;
  }

  // Sequential, throttled, failover-safe alert check (never bursts parallel requests on mount!)
  async function checkAllAlertsLive({ autoTriggered = false } = {}) {
    const alerts = loadAlerts();
    if (!alerts.length) return [];
    if (autoTriggered) {
      if (typeof document !== "undefined" && document.hidden) return alerts;
      try {
        const lastTs = Number(localStorage.getItem(ALERTS_LAST_AUTO_KEY) || 0);
        if (Date.now() - lastTs < 15 * 60 * 1000) return alerts; // 15-min throttle on auto-checks!
      } catch (_) {}
    }
    try { localStorage.setItem(ALERTS_LAST_AUTO_KEY, String(Date.now())); } catch (_) {}

    const updated = [];
    for (const al of alerts) {
      try {
        const since = al.sinceDate || _isoDaysAgo(30);
        // Use Crossref/EPMC seamlessly when OpenAlex is cooling down!
        let cnt = 0, top = null;
        if (!_isProviderCoolingDown("openalex", false)) {
          try {
            const p = _oaParams({ search: al.query, filter: `is_paratext:false,from_publication_date:${since}`, sort: "publication_date:desc", "per-page": 3 });
            const data = await _providerFetchJson("openalex", `${OA_BASE}/works?${p.toString()}`, { timeoutMs: 9000, forceLive: !autoTriggered });
            cnt = Number(data?.meta?.count || 0);
            top = data?.results?.[0] ? normalizeWork(data.results[0]) : null;
          } catch (_) {
            const cr = await _queryCrossrefWorks({ query: al.query, dateFromIso: since, sort: "newest", rows: 5, forceLive: !autoTriggered });
            cnt = cr.count;
            top = cr.results[0] || null;
          }
        } else {
          const cr = await _queryCrossrefWorks({ query: al.query, dateFromIso: since, sort: "newest", rows: 5, forceLive: !autoTriggered });
          cnt = cr.count;
          top = cr.results[0] || null;
        }
        updated.push({
          ...al,
          lastCheckedIso: new Date().toISOString(),
          recentCount: cnt,
          topRecentTitle: top ? top.title : al.topRecentTitle,
          topRecentDate: top ? (top.pubDate || String(top.year || "")) : al.topRecentDate
        });
      } catch (_) {
        updated.push(al);
      }
    }
    _saveAlerts(updated);
    return updated;
  }

  global.ScholarService = {
    OA_BASE,
    CR_BASE,
    EPMC_BASE,
    ORCID_BASE,
    getApiSettings,
    saveApiSettings,
    getProviderStatuses,
    onProviderStatusChange,
    testProviderConnections,
    decodeHtmlEntities,
    sanitizeScholarText,
    formatSafeRichHtml,
    normalizeChemicalFormulaSpacing,
    buildAuthorNameVariants,
    isJunkOrParatext,
    reconstructAbstract,
    detectQueryIdentifier,
    normalizeWork,
    normalizeCrossrefWork,
    normalizeEpmcWork,
    normalizeAuthor,
    normalizeOrcidAuthor,
    normalizeTopic,
    normalizeSource,
    normalizeCrossrefJournal,
    dedupeAndMergeWorks,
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
    clearSearchHistory,
    loadAlerts,
    addOrUpdateAlert,
    removeAlert,
    markAlertRead,
    checkAllAlertsLive,
    clearCache
  };
})(typeof window !== "undefined" ? window : globalThis);
