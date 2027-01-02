// ============================================================================
// English Writing Studio — Live LanguageTool API Client (Phase 2 — v449)
//
// Features:
//   - Shielded Placeholder Mapping: replaces OMML equations, LaTeX math,
//     chemical formulas, physical units, citations, DOIs/URLs, and DFT tags
//     with grammar-neutral dictionary placeholders before sending to
//     LanguageTool so scientific tokens NEVER trigger false positives.
//   - Exact Bidirectional Character Offset Mapping + Defensive Shield Guard.
//   - Smart Paragraph Chunking (<= 11,500 chars/req), Per-Block Result Cache,
//     Request Cancellation (AbortController), and Seamless Offline Fallback.
//   - Configurable Endpoint (Free Public API / Custom Self-Hosted / Pro).
// ============================================================================

(function (global) {
  "use strict";

  const LT_SETTINGS_KEY = "ews_languagetool_settings_v1";
  const DEFAULT_LT_ENDPOINT = "https://api.languagetool.org/v2/check";

  const DEFAULT_SETTINGS = {
    enabled: true,
    endpoint: DEFAULT_LT_ENDPOINT,
    language: "auto", // "auto" (follows Goals variant) | "en-US" | "en-GB" | "en-AU" | "en-CA"
    username: "",
    apiKey: "",
    pickyMode: false
  };

  // Grammar-neutral dictionary nouns used as safe placeholders during LT checking
  const PLACEHOLDER_BY_KIND = {
    omml: "Expression",
    math: "Expression",
    latex: "Expression",
    equation: "Expression",
    token: "Expression",
    chem: "Compound",
    chemistry: "Compound",
    formula: "Compound",
    unit: "Quantity",
    citation: "Reference",
    field: "Reference",
    figure: "Figure",
    code: "Parameter",
    tag: "Parameter",
    url: "Address",
    doi: "Identifier",
    crystal: "Symmetry",
    default: "Symbol"
  };

  function loadSettings() {
    try {
      const raw = localStorage.getItem(LT_SETTINGS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") {
          return { ...DEFAULT_SETTINGS, ...parsed };
        }
      }
    } catch (_) {}
    return { ...DEFAULT_SETTINGS };
  }

  function saveSettings(partial) {
    const next = { ...loadSettings(), ...(partial || {}) };
    if (!next.endpoint || !String(next.endpoint).trim()) {
      next.endpoint = DEFAULT_LT_ENDPOINT;
    }
    try {
      localStorage.setItem(LT_SETTINGS_KEY, JSON.stringify(next));
    } catch (_) {}
    return next;
  }

  // --------------------------------------------------------------------------
  // 1. Bidirectional Shield-to-Placeholder Masker
  // --------------------------------------------------------------------------
  /**
   * Transforms a block's raw text into a LanguageTool-safe string where every
   * shielded span is swapped for a grammar-neutral English placeholder noun
   * while recording an exact piecewise character map back to original offsets.
   */
  function buildShieldedPayloadForBlock(rawText, opts) {
    const text = String(rawText || "");
    const shieldMod = global.ENGLISH_TOKEN_SHIELD;
    const shieldRes = shieldMod
      ? shieldMod.shieldText(text, { shieldChemistry: opts?.stemPack !== false })
      : { original: text, maskedSameLen: text, spans: [], isOffsetShielded: () => false };

    // Sort and merge overlapping shielded spans defensively
    const spans = [...(shieldRes.spans || [])].sort((a, b) => a.start - b.start);
    const merged = [];
    for (const sp of spans) {
      if (!merged.length || sp.start >= merged[merged.length - 1].end) {
        merged.push({ ...sp });
      } else if (sp.end > merged[merged.length - 1].end) {
        merged[merged.length - 1].end = sp.end;
      }
    }

    const pieces = [];
    let maskedText = "";
    let origCursor = 0;

    for (const sp of merged) {
      if (sp.start > origCursor) {
        const chunk = text.slice(origCursor, sp.start);
        const ltStart = maskedText.length;
        maskedText += chunk;
        pieces.push({
          isPlaceholder: false,
          origStart: origCursor,
          origEnd: sp.start,
          ltStart,
          ltEnd: maskedText.length
        });
      }
      const placeholder = PLACEHOLDER_BY_KIND[sp.kind] || PLACEHOLDER_BY_KIND.default;
      const ltStart = maskedText.length;
      maskedText += placeholder;
      pieces.push({
        isPlaceholder: true,
        kind: sp.kind || "shield",
        placeholder,
        origStart: sp.start,
        origEnd: sp.end,
        ltStart,
        ltEnd: maskedText.length
      });
      origCursor = sp.end;
    }

    if (origCursor < text.length) {
      const tail = text.slice(origCursor);
      const ltStart = maskedText.length;
      maskedText += tail;
      pieces.push({
        isPlaceholder: false,
        origStart: origCursor,
        origEnd: text.length,
        ltStart,
        ltEnd: maskedText.length
      });
    }

    return {
      originalText: text,
      maskedText,
      pieces,
      shieldedCount: merged.length,
      shieldRes
    };
  }

  /**
   * Maps a LanguageTool match [ltStart, ltEnd) back to exact original text
   * offsets [origStart, origEnd). Returns null if the match overlaps OR
   * touches a shielded placeholder (guaranteeing 0 false hits on equations,
   * chemical formulas, units, or citations!).
   */
  function mapLtSpanToOriginal(payload, ltStart, ltEnd) {
    if (ltStart < 0 || ltEnd <= ltStart || ltEnd > payload.maskedText.length) return null;

    // 1. Reject any match touching or overlapping a placeholder token
    for (const p of payload.pieces) {
      if (!p.isPlaceholder) continue;
      if (ltStart < p.ltEnd && ltEnd > p.ltStart) return null;
      // Also reject article/agreement rules directly caused by our synthetic placeholder noun
      if (ltEnd === p.ltStart || ltStart === p.ltEnd) {
        const matchedSlice = payload.maskedText.slice(ltStart, ltEnd).trim().toLowerCase();
        if (matchedSlice === "a" || matchedSlice === "an" || matchedSlice === "the") return null;
      }
    }

    // 2. Locate exact enclosing plain-text piece(s)
    let origStart = -1, origEnd = -1;
    for (const p of payload.pieces) {
      if (p.isPlaceholder) continue;
      if (origStart === -1 && ltStart >= p.ltStart && ltStart <= p.ltEnd) {
        origStart = p.origStart + (ltStart - p.ltStart);
      }
      if (ltEnd >= p.ltStart && ltEnd <= p.ltEnd) {
        origEnd = p.origStart + (ltEnd - p.ltStart);
        break;
      }
    }
    if (origStart < 0 || origEnd <= origStart) return null;

    // 3. Final integrity check: original substring MUST match what LT saw
    const origSub = payload.originalText.slice(origStart, origEnd);
    const ltSub = payload.maskedText.slice(ltStart, ltEnd);
    if (origSub !== ltSub) return null;

    // 4. Hard shield invariant check
    if (payload.shieldRes && payload.shieldRes.isOffsetShielded(origStart, origEnd)) return null;

    return { start: origStart, end: origEnd, origText: origSub };
  }

  // --------------------------------------------------------------------------
  // 2. LanguageTool Category Mapping, Scientific Post-Filter & Normalization
  // --------------------------------------------------------------------------
  const PLACEHOLDER_SENSITIVE_LT_RULES = new Set([
    "EN_A_VS_AN", "A_NNS", "SINGULAR_AGREEMENT_SENT_START", "HE_VERB_AGR", "IT_VBZ",
    "PERS_PRONOUN_AGREEMENT", "THE_SUPERLATIVE", "DOUBLE_PUNCTUATION", "UPPERCASE_SENTENCE_START",
    "ENGLISH_WORD_REPEAT_RULE", "WHITESPACE_RULE"
  ]);

  function shouldIgnoreScientificLtMatch(match, payload, relStart, relEnd, mapped, goals, block) {
    const rule = match.rule || {};
    const ruleId = String(rule.id || "").toUpperCase();
    const orig = String(mapped?.origText || "");
    const low = orig.toLowerCase();
    const domain = (goals && goals.domain) || "academic";

    // 1. Suppress LT false hits caused by synthetic placeholders right before/after the span
    if (PLACEHOLDER_SENSITIVE_LT_RULES.has(ruleId)) {
      for (const p of payload.pieces) {
        if (!p.isPlaceholder) continue;
        if (Math.abs(relEnd - p.ltStart) <= 2 || Math.abs(relStart - p.ltEnd) <= 2) {
          return true;
        }
      }
    }

    // 2. Scientific English: "data are/were/have/show..." is 100% standard academic plural!
    if (/\bdata\s+(?:are|were|have|show|demonstrate|indicate|reveal|confirm|suggest|support|remain)\b/i.test(orig) ||
        (low === "are" && /\bdata\b/i.test(payload.originalText.slice(Math.max(0, mapped.start - 70), mapped.start)))) {
      const firstRep = match.replacements && match.replacements[0] && String(match.replacements[0].value || "").toLowerCase();
      if (firstRep === "is" || firstRep === "was" || firstRep === "has" || /\bdata\s+is\b/.test(firstRep)) {
        return true;
      }
    }

    // 3. Relax passive voice flags inside Academic Methods / Experimental / Computational sections
    if (domain === "academic" && (ruleId.includes("PASSIVE") || ruleId.includes("WEAK_VERB"))) {
      const sec = String(block?.sectionHeading || "").toLowerCase();
      if (/\b(method|methods|methodology|computational|experimental|procedure|materials)\b/.test(sec)) {
        return true;
      }
    }

    // 4. Ignore false casing/spelling hits on "Fig." / "Eq." / "Ref." / "Sec." abbreviations
    if (/^(?:Fig|Eq|Ref|Sec|Ch|Vol|No)\.$/.test(orig) && (ruleId.includes("UPPERCASE") || ruleId.includes("DOT"))) {
      return true;
    }

    return false;
  }

  function mapLtCategory(match) {
    const rule = match.rule || {};
    const catId = String((rule.category && rule.category.id) || "").toUpperCase();
    const issueType = String(rule.issueType || "").toLowerCase();
    const ruleId = String(rule.id || "").toUpperCase();

    if (catId.includes("TYPO") || issueType === "misspelling" || issueType === "typographical" ||
        catId.includes("GRAMMAR") || catId.includes("PUNCTUATION") || catId.includes("CASING") ||
        catId.includes("CONFUSED") || catId.includes("COMPOUNDING") || ruleId.includes("SPELLER")) {
      return "correctness";
    }
    if (catId.includes("REDUNDANCY") || catId.includes("PLAIN_ENGLISH") || issueType === "inconsistency") {
      return issueType === "inconsistency" ? "consistency" : "clarity";
    }
    if (catId.includes("COLLOQUIAL") || catId.includes("REGISTER") || catId.includes("TONE")) {
      return "delivery";
    }
    if (catId.includes("STYLE") || catId.includes("WORDINESS")) {
      return "clarity";
    }
    return "engagement";
  }

  function resolveLtLanguage(settings, goals) {
    if (settings.language && settings.language !== "auto") return settings.language;
    const v = (goals && goals.variant) || "us";
    if (v === "uk") return "en-GB";
    return "en-US";
  }

  // --------------------------------------------------------------------------
  // 3. Chunked Request Runner with Cache, AbortController & Offline Fallback
  // --------------------------------------------------------------------------
  const blockCache = new Map(); // cacheKey -> { issues, ts }
  const MAX_CACHE_ENTRIES = 160;
  let activeAbortCtrl = null;
  let lastStatus = {
    state: "idle", // "idle" | "live" | "offline" | "disabled" | "rate-limited"
    message: "Ready",
    endpoint: DEFAULT_LT_ENDPOINT,
    lastLatencyMs: 0,
    liveMatchesCount: 0,
    shieldedDroppedCount: 0
  };

  function hashBlockKey(lang, picky, text) {
    // Fast FNV-1a 32-bit hash for client cache
    let h = 2166136261;
    const s = `${lang}|${picky ? 1 : 0}|${text}`;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(36);
  }

  function clearCache() {
    blockCache.clear();
  }

  /**
   * Checks a document's blocks via LanguageTool API (or injected test transport)
   * with automatic placeholder shielding, chunking, caching, and graceful
   * offline fallback.
   */
  async function checkBlocks(blocks, goals, opts) {
    const settings = (opts && opts.settingsOverride) ? { ...loadSettings(), ...opts.settingsOverride } : loadSettings();
    const forceOffline = Boolean(opts && opts.simulateOffline);
    const customFetch = (opts && typeof opts.fetchFn === "function") ? opts.fetchFn : global.fetch.bind(global);
    const personalSet = new Set(
      ((opts && opts.personalDict) || (global.ENGLISH_TOKEN_SHIELD ? global.ENGLISH_TOKEN_SHIELD.loadPersonalDictionary() : []))
        .map(w => String(w).toLowerCase())
    );
    const stemPack = goals ? goals.stemPack !== false : true;
    const lang = resolveLtLanguage(settings, goals);
    const endpoint = (settings.endpoint || DEFAULT_LT_ENDPOINT).trim();

    if (!settings.enabled) {
      lastStatus = { state: "disabled", message: "Live LanguageTool paused (Offline Web Worker active)", endpoint, lastLatencyMs: 0, liveMatchesCount: 0, shieldedDroppedCount: 0 };
      return { ok: false, offlineFallback: true, reason: "disabled", issues: [], status: { ...lastStatus } };
    }

    if (forceOffline || (typeof navigator !== "undefined" && navigator.onLine === false && !(opts && opts.fetchFn))) {
      lastStatus = { state: "offline", message: "Offline — using local Web Worker engine", endpoint, lastLatencyMs: 0, liveMatchesCount: 0, shieldedDroppedCount: 0 };
      return { ok: false, offlineFallback: true, reason: "offline", issues: [], status: { ...lastStatus } };
    }

    // Cancel any previous in-flight request
    if (activeAbortCtrl && !(opts && opts.noAbort)) {
      try { activeAbortCtrl.abort(); } catch (_) {}
    }
    const ctrl = typeof AbortController === "function" ? new AbortController() : null;
    if (!(opts && opts.noAbort)) activeAbortCtrl = ctrl;

    // Prepare shielded payloads for non-empty blocks
    const prepared = [];
    const collectedIssues = [];
    let shieldedDropped = 0;

    for (const blk of (blocks || [])) {
      const txt = String(blk.text || "");
      if (!txt.trim() || txt.trim().length < 3) continue;
      const payload = buildShieldedPayloadForBlock(txt, { stemPack });
      const cKey = hashBlockKey(lang, settings.pickyMode, payload.maskedText);
      const cached = !(opts && opts.bypassCache) && blockCache.get(cKey);
      if (cached) {
        cached.issues.forEach(it => collectedIssues.push({ ...it, blockId: blk.id }));
      } else {
        prepared.push({ block: blk, payload, cacheKey: cKey });
      }
    }

    if (!prepared.length) {
      lastStatus = { state: "live", message: `Live LanguageTool (${lang}, cached)`, endpoint, lastLatencyMs: 0, liveMatchesCount: collectedIssues.length, shieldedDroppedCount: 0 };
      return { ok: true, offlineFallback: false, issues: collectedIssues, status: { ...lastStatus } };
    }

    // Chunk prepared blocks into batches <= 11,500 chars separated by "\n\n"
    const MAX_CHUNK_CHARS = 11500;
    const chunks = [];
    let curChunk = [];
    let curLen = 0;
    for (const item of prepared) {
      const addLen = item.payload.maskedText.length + (curChunk.length ? 2 : 0);
      if (curChunk.length && curLen + addLen > MAX_CHUNK_CHARS) {
        chunks.push(curChunk);
        curChunk = [];
        curLen = 0;
      }
      curChunk.push(item);
      curLen += item.payload.maskedText.length + (curChunk.length > 1 ? 2 : 0);
    }
    if (curChunk.length) chunks.push(curChunk);

    const t0 = performance.now();
    let seq = 1;

    try {
      for (const chunk of chunks) {
        // Track exact block offsets within joined chunk string
        let joined = "";
        const offsets = [];
        chunk.forEach((item, idx) => {
          if (idx > 0) joined += "\n\n";
          const start = joined.length;
          joined += item.payload.maskedText;
          offsets.push({ item, start, end: joined.length });
        });

        const form = new URLSearchParams();
        form.set("text", joined);
        form.set("language", lang);
        if (settings.pickyMode) form.set("level", "picky");
        if (settings.username && settings.apiKey) {
          form.set("username", settings.username.trim());
          form.set("apiKey", settings.apiKey.trim());
        }

        const timeoutMs = (opts && opts.timeoutMs) || 8500;
        let timeoutHandle = null;
        if (ctrl) {
          timeoutHandle = setTimeout(() => { try { ctrl.abort(); } catch (_) {} }, timeoutMs);
        }

        let resp;
        try {
          resp = await customFetch(endpoint, {
            method: "POST",
            headers: { "Content-Type": "application/x-www-form-urlencoded", "Accept": "application/json" },
            body: form.toString(),
            signal: ctrl ? ctrl.signal : undefined
          });
        } finally {
          if (timeoutHandle) clearTimeout(timeoutHandle);
        }

        if (resp.status === 429) {
          lastStatus = { state: "rate-limited", message: "LanguageTool rate limit reached — local Web Worker active", endpoint, lastLatencyMs: Math.round(performance.now() - t0), liveMatchesCount: 0, shieldedDroppedCount: shieldedDropped };
          return { ok: false, offlineFallback: true, reason: "rate-limited", issues: [], status: { ...lastStatus } };
        }
        if (!resp.ok) {
          throw new Error(`HTTP ${resp.status}`);
        }

        const data = await resp.json();
        const matches = Array.isArray(data && data.matches) ? data.matches : [];
        const perBlockNew = new Map(chunk.map(c => [c.block.id, []]));

        for (const m of matches) {
          const mStart = Number(m.offset);
          const mLen = Number(m.length);
          if (isNaN(mStart) || isNaN(mLen) || mLen <= 0) continue;
          const mEnd = mStart + mLen;

          // Locate owning block inside chunk
          const slot = offsets.find(o => mStart >= o.start && mEnd <= o.end);
          if (!slot) continue;

          const relStart = mStart - slot.start;
          const relEnd = mEnd - slot.start;
          const mapped = mapLtSpanToOriginal(slot.item.payload, relStart, relEnd);
          if (!mapped) {
            shieldedDropped++;
            continue;
          }

          if (shouldIgnoreScientificLtMatch(m, slot.item.payload, relStart, relEnd, mapped, goals, slot.item.block)) {
            shieldedDropped++;
            continue;
          }

          // Respect Personal Dictionary & STEM Terminology Pack for spelling rules
          const rule = m.rule || {};
          const isSpelling = String(rule.issueType || "").toLowerCase() === "misspelling" ||
            String(rule.id || "").toUpperCase().includes("MORFOLOGIK") ||
            String(rule.id || "").toUpperCase().includes("HUNSPELL");
          if (isSpelling) {
            const shieldMod = global.ENGLISH_TOKEN_SHIELD;
            if (personalSet.has(mapped.origText.toLowerCase())) continue;
            if (shieldMod && shieldMod.isStemOrPersonalWord(mapped.origText, { stemPack, shieldChemistry: stemPack, personalDict: personalSet })) {
              shieldedDropped++;
              continue;
            }
          }

          const category = mapLtCategory(m);
          // Skip contractions/informal delivery alerts if domain is creative or informal general
          if (category === "delivery" && goals && (goals.domain === "creative" || goals.formality === "informal")) {
            continue;
          }

          const firstRep = (Array.isArray(m.replacements) && m.replacements.length && m.replacements[0].value != null)
            ? String(m.replacements[0].value)
            : null;
          const altReps = Array.isArray(m.replacements)
            ? m.replacements.slice(0, 5).map(r => r.value).filter(v => v != null && v !== "")
            : [];

          const explanation = m.message || m.shortMessage || "Suggested contextual improvement from LanguageTool.";
          const issueObj = {
            id: `lt_${Date.now().toString(36)}_${seq++}`,
            source: "languagetool",
            blockId: slot.item.block.id,
            start: mapped.start,
            end: mapped.end,
            original: mapped.origText,
            orig: mapped.origText,
            replacement: firstRep,
            alternatives: altReps,
            category,
            ruleId: `lt_${rule.id || "rule"}`,
            title: m.shortMessage || (rule.description ? rule.description.slice(0, 62) : "Contextual grammar check"),
            explanation,
            message: explanation,
            safeAutoFix: isSpelling && firstRep != null && altReps.length <= 2,
            wordForDict: isSpelling ? mapped.origText : null
          };
          perBlockNew.get(slot.item.block.id).push(issueObj);
          collectedIssues.push(issueObj);
        }

        // Update cache per block
        for (const item of chunk) {
          if (blockCache.size >= MAX_CACHE_ENTRIES) {
            const firstKey = blockCache.keys().next().value;
            blockCache.delete(firstKey);
          }
          blockCache.set(item.cacheKey, { issues: perBlockNew.get(item.block.id) || [], ts: Date.now() });
        }
      }

      const latency = Math.round(performance.now() - t0);
      lastStatus = {
        state: "live",
        message: `Live LanguageTool (${lang}) · ${latency} ms`,
        endpoint,
        lastLatencyMs: latency,
        liveMatchesCount: collectedIssues.length,
        shieldedDroppedCount: shieldedDropped
      };
      return { ok: true, offlineFallback: false, issues: collectedIssues, status: { ...lastStatus } };
    } catch (err) {
      if (err && err.name === "AbortError") {
        return { ok: false, aborted: true, offlineFallback: false, issues: [], status: { ...lastStatus } };
      }
      lastStatus = {
        state: "offline",
        message: "LanguageTool unreachable — seamless offline Web Worker fallback",
        endpoint,
        lastLatencyMs: Math.round(performance.now() - t0),
        liveMatchesCount: 0,
        shieldedDroppedCount: shieldedDropped
      };
      return { ok: false, offlineFallback: true, reason: err?.message || "network_error", issues: [], status: { ...lastStatus } };
    }
  }

  /**
   * Merges Layer 1 (Syntax-Aware Offline Web Worker) and Layer 2 (Live LanguageTool)
   * issues cleanly without overlapping duplicates. Enriches overlapping spans with
   * LanguageTool's alternative suggestions while preserving specialized scientific,
   * consistency, and token-shield rules.
   */
  function mergeLayerIssues(localIssues, ltIssues, blockOrder) {
    const SPECIALIZED_LOCAL_PREFIXES = ["dialect_", "consist_", "oxford_comma", "undefined_acronym", "compound_hyphen", "formal_contraction", "spelling_typo"];
    const merged = (localIssues || []).map(it => ({ ...it }));

    for (const lt of (ltIssues || [])) {
      const overlapIdx = merged.findIndex(loc =>
        loc.blockId === lt.blockId && loc.start < lt.end && loc.end > lt.start
      );
      if (overlapIdx === -1) {
        merged.push(lt);
      } else {
        const loc = merged[overlapIdx];
        const isSpecialized = SPECIALIZED_LOCAL_PREFIXES.some(p => String(loc.ruleId || "").startsWith(p));
        if (!isSpecialized && lt.replacement != null && loc.category === lt.category) {
          // Merge extra alternative chips from LanguageTool onto the matched issue
          const alts = Array.from(new Set([
            ...(loc.replacement != null ? [loc.replacement] : []),
            ...(Array.isArray(loc.alternatives) ? loc.alternatives : []),
            ...(Array.isArray(lt.alternatives) ? lt.alternatives : [lt.replacement])
          ].filter(v => v != null && v !== "")));
          loc.alternatives = alts.slice(0, 5);
        }
      }
    }
    const orderMap = new Map((blockOrder || []).map((id, i) => [id, i]));
    merged.sort((a, b) => ((orderMap.get(a.blockId) ?? 0) - (orderMap.get(b.blockId) ?? 0)) || (a.start - b.start));
    return merged;
  }

  global.LANGUAGETOOL_CLIENT = {
    DEFAULT_LT_ENDPOINT,
    loadSettings,
    saveSettings,
    clearCache,
    buildShieldedPayloadForBlock,
    mapLtSpanToOriginal,
    checkBlocks,
    mergeLayerIssues,
    getStatus: () => ({ ...lastStatus })
  };
})(typeof window !== "undefined" ? window : self);
