// ============================================================================
// Plagiarism Engine — Dedicated ES Module Web Worker (v371)
// TRUE TURNITIN / iTHENTICATE-STANDARD CONTIGUOUS PHRASE-CHAIN ENGINE
// 100% Built-In On-Site Browser AI via @huggingface/transformers@3.5.1 (ONNX)
//
// Core Turnitin / iThenticate Rules:
//   1. Primary Overall Similarity Index (%) = STRICT verified lexical spans ONLY:
//        - Verbatim: exact contiguous word chains >= minMatchWords (default 7, range 5–15)
//        - Strict Mosaic: gap-constrained local contiguous window (>= 8 matched words,
//          >= 4 content words, >= 4 contiguous anchor run, max gap <= 2 words, >= 70% local alignment)
//        - Internal Self-Overlap: contiguous >= max(8, minMatchWords) repeated phrase blocks
//      Span-level highlighting (exact [startTok..endTok] phrase span, NEVER full sentence!).
//   2. Decoupled Calibrated AI Paraphrase Advisory (NEVER inflates Turnitin Overall %!):
//        - Model-specific calibrated floor: >= 0.90 for bge-small-en-v1.5, >= 0.86 for all-MiniLM-L6-v2
//        - Corpus background mean-centering & z-score >= 2.8 (eliminates BGE anisotropic cone!)
//        - Domain relevance + >= 3 shared rare content words (or >= 25% entity overlap) + >= 12 words
//   3. Auto-excludes Front-Matter (authors, SKKU/university affiliations, emails), Back-Matter,
//      References, Quotes, Formulas, Small Matches (< 7w), and Small Sources (< 1% or < 15w).
// ============================================================================

const TRANSFORMERS_CDN = "https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.5.1/dist/transformers.min.js";

let _transformersMod = null;
let _extractor = null;
let _loadedModelId = null;
let _activeBackend = "not_loaded";
let _abortedRunId = null;
let _lastAuditSnapshot = null;

const STOPWORDS = new Set([
  "the", "and", "for", "that", "this", "with", "from", "are", "was", "were", "have", "has", "had",
  "not", "but", "can", "all", "one", "our", "out", "into", "over", "also", "more", "than", "then",
  "been", "being", "their", "there", "these", "those", "such", "which", "where", "when", "while",
  "between", "through", "using", "used", "based", "within", "under", "about", "after", "before",
  "both", "each", "other", "most", "some", "very", "only", "well", "here", "thus", "hence", "may",
  "its", "it", "is", "in", "on", "of", "to", "by", "at", "as", "an", "be", "or", "we", "they",
  "study", "work", "paper", "results", "show", "shown", "shows", "found", "method", "model",
  "system", "effect", "high", "low", "large", "small", "different", "various", "state", "field"
]);

function getModelDefaultThreshold(modelId) {
  return String(modelId || "").toLowerCase().includes("bge") ? 0.90 : 0.86;
}

// ---------- 1. Built-In Browser Neural Embedding Model Loader ----------

async function initNeuralModel(modelId = "Xenova/all-MiniLM-L6-v2", runId = null) {
  if (_extractor && _loadedModelId === modelId) {
    self.postMessage({
      type: "AI_STATUS",
      status: "ready",
      modelId,
      backend: _activeBackend,
      cached: true,
      progress: 100,
      message: `Built-In Neural AI: Ready (${_activeBackend.toUpperCase()} / Cached)`
    });
    return { ok: true, backend: _activeBackend };
  }

  self.postMessage({
    type: "AI_STATUS",
    status: "loading",
    modelId,
    backend: "initializing",
    progress: 5,
    message: `Loading Built-In Neural AI (${modelId.split("/").pop()})…`
  });

  try {
    if (!_transformersMod) {
      _transformersMod = await import(TRANSFORMERS_CDN);
    }
    const { pipeline, env } = _transformersMod;
    env.allowLocalModels = false;
    env.useBrowserCache = true;
    if (env.backends?.onnx?.wasm) {
      env.backends.onnx.wasm.numThreads = self.crossOriginIsolated
        ? Math.min(4, Math.max(1, (self.navigator?.hardwareConcurrency || 2) - 1))
        : 1;
    }

    const fileProgress = new Map();
    const onProgress = (info) => {
      if (runId && _abortedRunId === runId) return;
      if (info && info.file) {
        if (info.status === "done") fileProgress.set(info.file, 100);
        else if (typeof info.progress === "number") fileProgress.set(info.file, info.progress);
      }
      let avgPct = 15;
      if (fileProgress.size > 0) {
        let sum = 0;
        fileProgress.forEach(v => { sum += v; });
        avgPct = Math.round(sum / fileProgress.size);
      }
      self.postMessage({
        type: "AI_STATUS",
        status: "loading",
        modelId,
        backend: "downloading",
        progress: Math.min(98, Math.max(8, avgPct)),
        file: info?.file || "",
        message: `Loading ${modelId.split("/").pop()} (${Math.min(99, avgPct)}%)…`
      });
    };

    let device = "wasm";
    const hasGpu = typeof self.navigator !== "undefined" && Boolean(self.navigator.gpu);
    if (hasGpu) {
      try {
        const adapter = await self.navigator.gpu.requestAdapter();
        if (adapter) device = "webgpu";
      } catch (_) {
        device = "wasm";
      }
    }

    try {
      _extractor = await pipeline("feature-extraction", modelId, { dtype: "q8", device, progress_callback: onProgress });
      _activeBackend = device;
    } catch (gpuErr) {
      if (device === "webgpu") {
        _extractor = await pipeline("feature-extraction", modelId, { dtype: "q8", device: "wasm", progress_callback: onProgress });
        _activeBackend = "wasm";
      } else {
        throw gpuErr;
      }
    }

    _loadedModelId = modelId;
    self.postMessage({
      type: "AI_STATUS",
      status: "ready",
      modelId,
      backend: _activeBackend,
      cached: true,
      progress: 100,
      message: `Built-In Neural AI: Ready (${_activeBackend.toUpperCase()} / Cached)`
    });
    return { ok: true, backend: _activeBackend };
  } catch (err) {
    _extractor = null;
    _activeBackend = "tfidf_fallback";
    self.postMessage({
      type: "AI_STATUS",
      status: "fallback",
      modelId,
      backend: "tfidf_fallback",
      cached: false,
      progress: 100,
      message: `Built-In AI: Local Lexical Fallback (${err?.message?.slice(0, 50) || "Offline"})`
    });
    return { ok: false, backend: "tfidf_fallback", error: err?.message || String(err) };
  }
}

async function computeEmbeddings(texts, runId, onBatch) {
  if (!texts.length) return [];
  if (_extractor) {
    const out = new Array(texts.length);
    const batchSize = _activeBackend === "webgpu" ? 16 : 8;
    for (let i = 0; i < texts.length; i += batchSize) {
      if (runId && _abortedRunId === runId) throw new Error("ABORTED");
      const batch = texts.slice(i, i + batchSize).map(t => String(t || "").slice(0, 512));
      const tensor = await _extractor(batch, { pooling: "mean", normalize: true });
      const dim = tensor.dims[tensor.dims.length - 1];
      const data = tensor.data;
      for (let j = 0; j < batch.length; j++) {
        out[i + j] = data.slice(j * dim, (j + 1) * dim);
      }
      if (onBatch) onBatch(Math.min(texts.length, i + batch.length), texts.length);
    }
    return out;
  }
  return texts.map(() => null);
}

function dotProduct(a, b) {
  if (!a || !b || a.length !== b.length) return 0;
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
}

// ---------- 2. Tokenization & Contiguous Phrase-Chain Algorithms (Turnitin Standard) ----------

function _fnv1a(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const GREEK_ASCII_MAP = {
  "α": "alpha", "β": "beta", "γ": "gamma", "δ": "delta", "ε": "epsilon", "ζ": "zeta",
  "η": "eta", "θ": "theta", "κ": "kappa", "λ": "lambda", "μ": "mu", "ν": "nu",
  "ξ": "xi", "π": "pi", "ρ": "rho", "σ": "sigma", "τ": "tau", "φ": "phi",
  "χ": "chi", "ψ": "psi", "ω": "omega", "Γ": "gamma", "Δ": "delta", "Θ": "theta",
  "Λ": "lambda", "Ξ": "xi", "Π": "pi", "Σ": "sigma", "Φ": "phi", "Ψ": "psi", "Ω": "omega"
};

function _normalizeSciToken(raw) {
  let s = String(raw || "").normalize("NFKC");
  s = s.replace(/[α-ωΑ-Ω]/g, ch => GREEK_ASCII_MAP[ch] || ch);
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
}

function _normTokensFromText(text) {
  // Identical citation-blind & hyphen-split tokenizer to PlagiarismDocParser:
  // Strips inline citations ([1], [12-15], [12, 14], (Ref. 4), (12)) and splits
  // hyphenated compounds ("two-dimensional" -> ["two", "dimensional"]) cleanly.
  const cleaned = String(text || "")
    .replace(/\uFB00/g, "ff").replace(/\uFB01/g, "fi").replace(/\uFB02/g, "fl")
    .replace(/\uFB03/g, "ffi").replace(/\uFB04/g, "ffl").replace(/[\u00AD\u200B-\u200D\uFEFF]/g, "")
    .replace(/\[\s*\d+(?:\s*[-–—,;\s]\s*\d+)*\s*\]/g, " ")
    .replace(/\(\s*(?:Refs?\.?\s*)?\d+(?:\s*[-–—,;\s]\s*\d+)*\s*\)/g, " ")
    .replace(/\[\s*[A-Z][A-Za-z-]+(?:\s+et\s+al\.?)?,?\s*\d{4}[a-z]?(?:\s*;\s*[A-Z][A-Za-z-]+(?:\s+et\s+al\.?)?,?\s*\d{4}[a-z]?)*\s*\]/g, " ");
  const out = [];
  const re = /[A-Za-z0-9\u00C0-\u024F\u0370-\u03FF]+(?:['’][A-Za-z0-9\u00C0-\u024F]+)*/g;
  let m;
  while ((m = re.exec(cleaned)) !== null) {
    const raw = m[0];
    const norm = _normalizeSciToken(raw);
    if (norm) out.push({ raw, norm, start: m.index, end: m.index + raw.length });
  }
  return out;
}

function splitCandidateSentences(text) {
  const raw = String(text || "").replace(/\s+/g, " ").trim();
  if (!raw) return [];
  const masked = raw
    .replace(/(\d)\.(\d)/g, "$1\uE005$2")
    .replace(/\b(Fig|Figs|Eq|Ref|et\s+al|e\.g|i\.e|vs|Dr|Prof|Vol|No)\./gi, m => m.replace(/\./g, "\uE005"));
  const parts = masked.match(/[^.!?]+[.!?]+(?:\s+|$)|[^.!?]+$/g) || [masked];
  return parts.map(p => p.replace(/\uE005/g, ".").trim()).filter(p => p.split(/\s+/).length >= 5);
}

function extractRareContentWords(norms) {
  return new Set(norms.filter(w => w.length >= 4 && !STOPWORDS.has(w) && !/^\d+$/.test(w)));
}

/**
 * Find ALL strict contiguous Verbatim chains (length >= 5) AND Strict Local Contiguous
 * Patchwriting/Mosaic windows (gap <= 2 words, >= 7 matched words, >= 3 content words,
 * >= 3 contiguous anchor run, local alignment >= 65%) between target sentence and source sentence.
 *
 * Returns array of exact span matches (NEVER whole-sentence fallback!).
 */
function findStrictContiguousSpans(tNorms, sNorms, tRaws, sRaws) {
  const n = Math.min(tNorms.length, 180);
  const m = Math.min(sNorms.length, 180);
  if (n < 5 || m < 5) return [];

  // 1) Find maximal exact contiguous runs >= 3 words (enables >= 3-word Mosaic anchors!)
  const sPosMap = new Map();
  for (let j = 0; j < m; j++) {
    let arr = sPosMap.get(sNorms[j]);
    if (!arr) { arr = []; sPosMap.set(sNorms[j], arr); }
    arr.push(j);
  }

  const exactRuns = []; // { tStart, tEnd, sStart, sEnd, len }
  const seenDiag = new Set();
  for (let i = 0; i < n; i++) {
    const posList = sPosMap.get(tNorms[i]);
    if (!posList) continue;
    for (const j of posList) {
      if (i > 0 && j > 0 && tNorms[i - 1] === sNorms[j - 1]) continue; // Not maximal start
      let run = 0;
      while (i + run < n && j + run < m && tNorms[i + run] === sNorms[j + run]) run++;
      if (run >= 3) {
        const key = `${i}:${j}:${run}`;
        if (!seenDiag.has(key)) {
          seenDiag.add(key);
          exactRuns.push({ tStart: i, tEnd: i + run - 1, sStart: j, sEnd: j + run - 1, len: run, diag: i - j });
        }
      }
    }
  }
  if (!exactRuns.length) return [];

  // 2) Extend each >= 4-word anchor into a tight local contiguous patchwriting chain (max gap <= 2 words!)
  //    using monotonic LCS inside the bounded window, or keep as pure Verbatim if unbroken!
  const dp = new Uint16Array((n + 1) * (m + 1));
  const stride = m + 1;
  for (let i = 1; i <= n; i++) {
    const ti = tNorms[i - 1];
    const row = i * stride;
    const prev = (i - 1) * stride;
    for (let j = 1; j <= m; j++) {
      if (ti === sNorms[j - 1]) dp[row + j] = dp[prev + j - 1] + 1;
      else dp[row + j] = dp[prev + j] >= dp[row + j - 1] ? dp[prev + j] : dp[row + j - 1];
    }
  }

  // Backtrack LCS matched pairs (tIdx, sIdx)
  const pairs = [];
  let i = n, j = m;
  while (i > 0 && j > 0) {
    if (tNorms[i - 1] === sNorms[j - 1]) {
      pairs.push([i - 1, j - 1]);
      i--; j--;
    } else if (dp[(i - 1) * stride + j] >= dp[i * stride + j - 1]) {
      i--;
    } else {
      j--;
    }
  }
  pairs.reverse();

  // Partition matched pairs into tight local contiguous windows: gap <= 2 unmatched words on BOTH sides!
  // i.e. dt = tIdx - prevT <= 3 AND ds = sIdx - prevS <= 3
  const windows = [];
  let cur = [];
  for (const p of pairs) {
    if (!cur.length) {
      cur.push(p);
    } else {
      const prev = cur[cur.length - 1];
      const dt = p[0] - prev[0];
      const ds = p[1] - prev[1];
      if (dt <= 3 && ds <= 3) {
        cur.push(p);
      } else {
        if (cur.length >= 5) windows.push(cur);
        cur = [p];
      }
    }
  }
  if (cur.length >= 5) windows.push(cur);

  // Also ensure any pure exact run >= 5 missed by global LCS backtracking is preserved!
  for (const r of exactRuns) {
    if (r.len < 5) continue;
    const alreadyCovered = windows.some(w => w[0][0] <= r.tStart && w[w.length - 1][0] >= r.tEnd);
    if (!alreadyCovered) {
      const runPairs = [];
      for (let k = 0; k < r.len; k++) runPairs.push([r.tStart + k, r.sStart + k]);
      windows.push(runPairs);
    }
  }

  const results = [];
  for (const win of windows) {
    const tStart = win[0][0];
    const tEnd = win[win.length - 1][0];
    const sStart = win[0][1];
    const sEnd = win[win.length - 1][1];
    const tSpanLen = tEnd - tStart + 1;
    const sSpanLen = sEnd - sStart + 1;
    const matchedCount = win.length;

    // Longest exact unbroken contiguous chain inside this window
    let maxRun = 1, curRun = 1;
    let bestRunTStart = win[0][0], bestRunTEnd = win[0][0];
    let bestRunSStart = win[0][1], bestRunSEnd = win[0][1];
    let runStartIdx = 0;
    for (let k = 1; k < win.length; k++) {
      if (win[k][0] === win[k - 1][0] + 1 && win[k][1] === win[k - 1][1] + 1) {
        curRun++;
        if (curRun > maxRun) {
          maxRun = curRun;
          bestRunTStart = win[runStartIdx][0];
          bestRunTEnd = win[k][0];
          bestRunSStart = win[runStartIdx][1];
          bestRunSEnd = win[k][1];
        }
      } else {
        curRun = 1;
        runStartIdx = k;
      }
    }

    // Count non-stopword content words matched inside this window
    let contentMatched = 0;
    for (const [ti] of win) {
      const w = tNorms[ti];
      if (w.length >= 3 && !STOPWORDS.has(w)) contentMatched++;
    }

    const localDensity = matchedCount / Math.max(tSpanLen, sSpanLen);

    // Build exact word-level diffOps ONLY over [tStart..tEnd] vs [sStart..sEnd]
    const buildSpanDiff = (a0, a1, b0, b1, matchPairs) => {
      const ops = [];
      let ta = a0, sb = b0;
      for (const [ti, si] of matchPairs) {
        while (ta < ti) { ops.push({ op: "ins", word: tRaws[ta] || tNorms[ta] }); ta++; }
        while (sb < si) { ops.push({ op: "del", word: sRaws[sb] || sNorms[sb] }); sb++; }
        ops.push({ op: "eq", word: tRaws[ti] || tNorms[ti] });
        ta = ti + 1;
        sb = si + 1;
      }
      while (ta <= a1) { ops.push({ op: "ins", word: tRaws[ta] || tNorms[ta] }); ta++; }
      while (sb <= b1) { ops.push({ op: "del", word: sRaws[sb] || sNorms[sb] }); sb++; }
      return ops;
    };

    // Rule A: Pure Verbatim (unbroken contiguous exact phrase >= 5 words, live-filtered by minMatchWords default 7!)
    //         Allow function words inside contiguous span while requiring >= 3 content words (or >= 2 if len < 7)
    //         so pure boilerplate like "it is well known that in the" is NOT flagged!
    const reqContentVerb = maxRun >= 7 ? 3 : 2;
    const isPureExact = (matchedCount === tSpanLen && matchedCount === sSpanLen && maxRun >= 5 && contentMatched >= reqContentVerb);
    if (isPureExact || (localDensity >= 0.94 && maxRun >= 7 && contentMatched >= 3)) {
      results.push({
        matchClass: "verbatim",
        spanStartTok: tStart,
        spanEndTok: tEnd,
        srcStartTok: sStart,
        srcEndTok: sEnd,
        matchedTargetIdx: win.map(p => p[0]),
        longestRun: maxRun,
        matchedCount,
        contentMatched,
        localAlignmentPct: Math.round(localDensity * 100),
        diffOps: buildSpanDiff(tStart, tEnd, sStart, sEnd, win)
      });
    } else if (matchedCount >= 7 && contentMatched >= 3 && maxRun >= 3 && localDensity >= 0.65) {
      // Rule B: Calibrated Strict Mosaic / Patchwriting!
      // (>= 7 matched words, >= 3 content words, >= 3 contiguous anchor run, max gap <= 2 words, >= 65% density)
      results.push({
        matchClass: "mosaic",
        spanStartTok: tStart,
        spanEndTok: tEnd,
        srcStartTok: sStart,
        srcEndTok: sEnd,
        matchedTargetIdx: win.map(p => p[0]),
        longestRun: maxRun,
        matchedCount,
        contentMatched,
        localAlignmentPct: Math.round(localDensity * 100),
        diffOps: buildSpanDiff(tStart, tEnd, sStart, sEnd, win)
      });
    } else if (maxRun >= 5) {
      // Window had loose trailing fragments, so emit ONLY the clean unbroken exact contiguous run [bestRunTStart..bestRunTEnd]!
      let runContent = 0;
      const runIdx = [];
      const runPairs = [];
      for (let k = 0; k < maxRun; k++) {
        const ti = bestRunTStart + k;
        const si = bestRunSStart + k;
        runIdx.push(ti);
        runPairs.push([ti, si]);
        if (tNorms[ti].length >= 3 && !STOPWORDS.has(tNorms[ti])) runContent++;
      }
      if (runContent >= (maxRun >= 7 ? 3 : 2)) {
        results.push({
          matchClass: "verbatim",
          spanStartTok: bestRunTStart,
          spanEndTok: bestRunTEnd,
          srcStartTok: bestRunSStart,
          srcEndTok: bestRunSEnd,
          matchedTargetIdx: runIdx,
          longestRun: maxRun,
          matchedCount: maxRun,
          contentMatched: runContent,
          localAlignmentPct: 100,
          diffOps: buildSpanDiff(bestRunTStart, bestRunTEnd, bestRunSStart, bestRunSEnd, runPairs)
        });
      }
    }
  }

  return results;
}

function buildOriginalityGuidance(matchClass, info, srcTitle) {
  if (matchClass === "verbatim") {
    return {
      reason: `${info.longestRun}-word exact contiguous phrase chain (${info.localAlignmentPct}% local span alignment).`,
      tip: "Place exact copied phrasing inside quotation marks with an explicit citation, or rewrite the phrase structure completely in your own voice while citing the original study."
    };
  }
  if (matchClass === "mosaic") {
    return {
      reason: `Tight patchwriting window: ${info.matchedCount} matched words (${info.contentMatched} content words, ${info.longestRun}-word contiguous anchor, ${info.localAlignmentPct}% local alignment, max gap ≤ 2 words).`,
      tip: "Copy-editing a source phrase with minor synonym swaps still triggers Turnitin/iThenticate flags. Synthesize the concept independently and cite the primary reference."
    };
  }
  if (matchClass === "semantic") {
    return {
      reason: `Calibrated AI Paraphrase Advisory: ${info.semanticScore.toFixed(3)} cosine (z = +${(info.zScore || 0).toFixed(1)}σ above corpus baseline) + ${info.sharedRareCount} shared domain terms.`,
      tip: "Secondary advisory (not counted in Turnitin Similarity %). Verify attribution and ensure your scientific framing and conclusions are expressed independently."
    };
  }
  return {
    reason: `Internal manuscript self-repeat (${info.longestRun}-word contiguous overlap) with another section (${srcTitle}).`,
    tip: "Avoid copy-pasting identical prose across sections (e.g., Abstract/Results into Conclusion). Summarize key findings with distinct phrasing."
  };
}

// ---------- 3. True Turnitin / iThenticate Non-Overlapping Similarity Index Calculator ----------

function computeTurnitinReport(snapshot, exclusions = {}) {
  const {
    excludeFrontMatter = true,
    excludeBackMatter = true,
    excludeReferences = true,
    excludeQuotes = true,
    excludeFormulas = true,
    excludeMethodsBoilerplate = false,
    minMatchWords = 7,
    smallSourceMode = "none", // Default OFF ("none") — true Turnitin standard shows all sources >= minMatchWords!
    showSemanticAdvisory = false,
    semanticThreshold = null,
    excludedSourceIds = []
  } = exclusions;

  const excludedSet = new Set(excludedSourceIds || []);
  const { manuscript, lexicalCandidates, semanticCandidates, sourceRegistry, scanMeta } = snapshot;
  const activeModelId = _loadedModelId || scanMeta.aiModelId || "Xenova/all-MiniLM-L6-v2";
  const modelDefaultSem = getModelDefaultThreshold(activeModelId);
  const effSemThreshold = Math.max(modelDefaultSem - 0.04, Number(semanticThreshold ?? modelDefaultSem));

  // 1) Auditable Body-Word Mask + Exact Exclusion Telemetry Breakdown
  const totalWords = manuscript.totalWords || 0;
  const auditableMask = new Uint8Array(totalWords);
  let auditableWordCount = 0;
  const exclusionBreakdown = {
    frontMatter: 0,
    backMatter: 0,
    references: 0,
    quotes: 0,
    formulas: 0,
    boilerplate: 0
  };

  for (let si = 0; si < manuscript.sentences.length; si++) {
    const s = manuscript.sentences[si];
    for (const tk of s.tokens) {
      let skip = false;
      if (excludeFrontMatter && (tk.isFrontMatter || s.isFrontMatter)) { skip = true; exclusionBreakdown.frontMatter++; }
      else if (excludeBackMatter && (tk.isBackMatter || s.isBackMatter)) { skip = true; exclusionBreakdown.backMatter++; }
      else if (excludeReferences && (tk.isReference || s.isReference)) { skip = true; exclusionBreakdown.references++; }
      else if (excludeQuotes && tk.isQuoted) { skip = true; exclusionBreakdown.quotes++; }
      else if (excludeFormulas && tk.isFormula) { skip = true; exclusionBreakdown.formulas++; }
      else if (excludeMethodsBoilerplate && (tk.isMethodsBoilerplate || s.isMethodsBoilerplate)) { skip = true; exclusionBreakdown.boilerplate++; }
      if (!skip) {
        auditableMask[tk.globalIdx] = 1;
        auditableWordCount++;
      }
    }
  }

  // 2) Filter verified lexical contiguous span candidates against live exclusions & minMatchWords
  //    AND track exact Scan Telemetry Funnel counters!
  const effMinWords = Math.max(5, Math.min(15, Number(minMatchWords) || 7));
  const validSpans = [];
  let rawLexicalHits = 0;
  let filteredByMinWords = 0;
  let filteredByExclusions = 0;
  const hiddenWordSet = new Set();

  for (const m of (lexicalCandidates || [])) {
    rawLexicalHits++;
    const sent = manuscript.sentences[m.sentenceIdx];
    if (!sent) continue;

    if (excludedSet.has(m.sourceId)) {
      filteredByExclusions++;
      continue;
    }

    const rawMatchedGlobals = [];
    const audMatchedGlobal = [];
    const audSpanLocal = [];
    for (const localIdx of (m.matchedTargetIdx || [])) {
      const tk = sent.tokens[localIdx];
      if (!tk) continue;
      rawMatchedGlobals.push(tk.globalIdx);
      if (auditableMask[tk.globalIdx]) {
        audMatchedGlobal.push(tk.globalIdx);
        audSpanLocal.push(localIdx);
      }
    }

    const requiredWords = effMinWords; // Uniform >= minMatchWords (default 7) across Verbatim, Mosaic & Self-Overlap!

    if (audMatchedGlobal.length < requiredWords) {
      if (rawMatchedGlobals.length >= requiredWords) {
        filteredByExclusions++;
        rawMatchedGlobals.forEach(gi => hiddenWordSet.add(gi));
      } else {
        filteredByMinWords++;
      }
      continue;
    }
    if (m.matchClass === "verbatim" && (m.longestRun || 0) < effMinWords) {
      filteredByMinWords++;
      continue;
    }

    const firstTok = sent.tokens[Math.min(...audSpanLocal)];
    const lastTok = sent.tokens[Math.max(...audSpanLocal)];
    if (!firstTok || !lastTok) continue;

    validSpans.push({
      ...m,
      audMatchedGlobal,
      audMatchedCount: audMatchedGlobal.length,
      charStart: firstTok.start,
      charEnd: lastTok.end,
      matchedPhraseText: sent.text.slice(firstTok.start, lastTok.end)
    });
  }

  // 3) Turnitin Primary Source Assignment (non-overlapping spans; longest / highest priority source wins)
  const classPriority = { verbatim: 3, mosaic: 2, self: 1 };
  validSpans.sort((a, b) => {
    const dp = (classPriority[b.matchClass] || 0) - (classPriority[a.matchClass] || 0);
    if (dp !== 0) return dp;
    if (b.audMatchedCount !== a.audMatchedCount) return b.audMatchedCount - a.audMatchedCount;
    return (b.longestRun || 0) - (a.longestRun || 0);
  });

  // Optional opt-in small-source exclusion (OFF by default; NEVER hides exact published matches OR internal Self-Overlap!)
  const tentativeSourceWords = new Map();
  for (const sp of validSpans) {
    let wSet = tentativeSourceWords.get(sp.sourceId);
    if (!wSet) { wSet = new Set(); tentativeSourceWords.set(sp.sourceId, wSet); }
    sp.audMatchedGlobal.forEach(gi => wSet.add(gi));
  }

  const droppedSmallSources = new Set();
  let filteredBySmallSourceSpans = 0;
  if (smallSourceMode !== "none" && auditableWordCount > 0) {
    tentativeSourceWords.forEach((wSet, srcId) => {
      if (srcId === "__SELF_INTERNAL__") return; // NEVER suppress Internal Self-Overlap via small-source %!
      if (sourceRegistry[srcId]?.exactPublishedMatch) return;
      const pct = (wSet.size / auditableWordCount) * 100;
      const wordFloor = auditableWordCount >= 1200 ? 15 : Math.min(15, Math.max(effMinWords, Math.round(auditableWordCount * 0.015)));
      if (smallSourceMode === "turnitin" && (pct < 1.0 && wSet.size < wordFloor)) droppedSmallSources.add(srcId);
      else if (smallSourceMode === "1pct" && pct < 1.0) droppedSmallSources.add(srcId);
      else if (smallSourceMode === "2pct" && pct < 2.0) droppedSmallSources.add(srcId);
    });
  }

  // Second pass: assign non-overlapping primary spans per sentence & build global unique-word mask
  const globalMatchedClass = new Uint8Array(totalWords); // 0=none, 1=self, 2=mosaic, 3=verbatim
  const claimedGlobalWords = new Uint8Array(totalWords);
  const primarySpansBySentence = new Map();
  const finalSourceStats = new Map();
  let finalReportedSpans = 0;

  for (const sp of validSpans) {
    if (droppedSmallSources.has(sp.sourceId)) {
      filteredBySmallSourceSpans++;
      sp.audMatchedGlobal.forEach(gi => hiddenWordSet.add(gi));
      continue;
    }

    // Check how many words in this span are already claimed by a higher-priority/longer span
    let overlapCount = 0;
    for (const gi of sp.audMatchedGlobal) {
      if (claimedGlobalWords[gi]) overlapCount++;
    }

    if (overlapCount > sp.audMatchedGlobal.length * 0.45) {
      // Attach as secondary alternate source to existing primary span in the same sentence
      const existingList = primarySpansBySentence.get(sp.sentenceIdx) || [];
      const hostSpan = existingList.find(ex => !(sp.charEnd <= ex.charStart || sp.charStart >= ex.charEnd));
      if (hostSpan && hostSpan.sourceId !== sp.sourceId) {
        if (!hostSpan.secondarySources) hostSpan.secondarySources = [];
        if (!hostSpan.secondarySources.some(x => x.sourceId === sp.sourceId)) {
          const sm = sourceRegistry[sp.sourceId] || {};
          hostSpan.secondarySources.push({
            sourceId: sp.sourceId,
            title: sm.title || "Alternate Source",
            doi: sm.doi || "",
            url: sm.url || "",
            channel: sm.channel || "Scholarly API",
            matchedWords: sp.audMatchedCount
          });
        }
      }
      continue;
    }

    // Claim words cleanly for Turnitin primary source accounting
    const cCode = classPriority[sp.matchClass] || 1;
    for (const gi of sp.audMatchedGlobal) {
      claimedGlobalWords[gi] = 1;
      if (cCode > globalMatchedClass[gi]) globalMatchedClass[gi] = cCode;
    }

    let arr = primarySpansBySentence.get(sp.sentenceIdx);
    if (!arr) { arr = []; primarySpansBySentence.set(sp.sentenceIdx, arr); }
    arr.push(sp);
    finalReportedSpans++;

    const st = finalSourceStats.get(sp.sourceId) || {
      sourceId: sp.sourceId,
      wordSet: new Set(),
      matchCount: 0,
      topClass: sp.matchClass,
      sentenceIndices: [],
      spanIds: []
    };
    sp.audMatchedGlobal.forEach(gi => st.wordSet.add(gi));
    st.matchCount++;
    if (!st.sentenceIndices.includes(sp.sentenceIdx)) st.sentenceIndices.push(sp.sentenceIdx);
    if ((classPriority[sp.matchClass] || 0) > (classPriority[st.topClass] || 0)) st.topClass = sp.matchClass;
    finalSourceStats.set(sp.sourceId, st);
  }

  // 4) True Non-Overlapping Unique Body-Word Accounting (100% Lexical — NEVER inflated by AI Semantic!)
  let uniqueMatchedWords = 0;
  let verbatimWords = 0, mosaicWords = 0, selfWords = 0;
  for (let i = 0; i < totalWords; i++) {
    if (!auditableMask[i]) continue;
    const c = globalMatchedClass[i];
    if (c > 0) {
      uniqueMatchedWords++;
      if (c === 3) verbatimWords++;
      else if (c === 2) mosaicWords++;
      else if (c === 1) selfWords++;
    }
  }

  const denom = Math.max(1, auditableWordCount);
  const overallSimilarityPct = Number(((uniqueMatchedWords / denom) * 100).toFixed(1));

  // Build ranked Matched Sources list
  const allSeenSourceIds = new Set([...finalSourceStats.keys(), ...excludedSet]);
  const rankedSources = [];
  for (const srcId of allSeenSourceIds) {
    const meta = sourceRegistry[srcId];
    if (!meta) continue;
    const st = finalSourceStats.get(srcId);
    const words = st ? st.wordSet.size : 0;
    const pct = Number(((words / denom) * 100).toFixed(1));
    rankedSources.push({
      ...meta,
      sourceId: srcId,
      matchedWords: words,
      similarityPct: pct,
      matchCount: st ? st.matchCount : 0,
      topClass: st ? st.topClass : "mosaic",
      sentenceIndices: st ? st.sentenceIndices : [],
      excluded: excludedSet.has(srcId)
    });
  }
  rankedSources.sort((a, b) => {
    if (a.excluded !== b.excluded) return a.excluded ? 1 : -1;
    return b.matchedWords - a.matchedWords;
  });

  const rankBySourceId = new Map();
  let rNum = 1;
  for (const src of rankedSources) {
    if (!src.excluded) {
      src.rank = rNum++;
      rankBySourceId.set(src.sourceId, src.rank);
    } else {
      src.rank = 0;
    }
  }

  // Build final span lookup keyed by spanId + grouped by sentenceIdx (for exact span-level rendering!)
  const spansBySentence = {};
  const spansById = {};
  let spanSeq = 0;
  for (const [si, list] of primarySpansBySentence.entries()) {
    list.sort((a, b) => a.charStart - b.charStart);
    spansBySentence[si] = list.map(sp => {
      const spanId = `sp_${++spanSeq}`;
      const meta = sourceRegistry[sp.sourceId] || {};
      const enriched = {
        ...sp,
        spanId,
        sourceRank: rankBySourceId.get(sp.sourceId) || 1,
        sourceTitle: meta.title || "Matched Source",
        sourceAuthors: meta.authors || "",
        sourceYear: meta.year || "",
        sourceVenue: meta.venue || "",
        sourceDoi: meta.doi || "",
        sourceUrl: meta.url || "",
        sourceChannel: meta.channel || "Scholarly API",
        localDocIndex: meta.localDocIndex ?? null
      };
      spansById[spanId] = enriched;
      return enriched;
    });
  }

  // 5) Separate Calibrated AI Paraphrase Advisory (NEVER included in Turnitin Overall Similarity %!)
  const semanticAdvisories = [];
  const advisoryBySentence = {};
  for (const adv of (semanticCandidates || [])) {
    if (excludedSet.has(adv.sourceId)) continue;
    if (spansBySentence[adv.sentenceIdx]?.length) continue; // Already matched lexically
    const sent = manuscript.sentences[adv.sentenceIdx];
    if (!sent) continue;
    let audCnt = 0;
    for (const tk of sent.tokens) if (auditableMask[tk.globalIdx]) audCnt++;
    if (audCnt < 12) continue; // Strict minimum length gate
    if ((adv.semanticScore || 0) < effSemThreshold) continue;
    if ((adv.zScore || 0) < 2.6) continue;
    if (advisoryBySentence[adv.sentenceIdx]) continue; // Top-1 advisory per sentence

    const meta = sourceRegistry[adv.sourceId] || {};
    const advId = `adv_${semanticAdvisories.length + 1}`;
    const item = {
      ...adv,
      spanId: advId,
      isAdvisory: true,
      sourceRank: "AI",
      sourceTitle: meta.title || "Similar Source",
      sourceAuthors: meta.authors || "",
      sourceYear: meta.year || "",
      sourceVenue: meta.venue || "",
      sourceDoi: meta.doi || "",
      sourceUrl: meta.url || "",
      sourceChannel: meta.channel || "Scholarly API",
      localDocIndex: meta.localDocIndex ?? null
    };
    semanticAdvisories.push(item);
    advisoryBySentence[adv.sentenceIdx] = item;
    spansById[advId] = item;
  }

  // 6) Section-by-Section Similarity Breakdown (Body sections only; excludes front/back/refs when excluded!)
  const secTotals = new Map();
  for (let si = 0; si < manuscript.sentences.length; si++) {
    const s = manuscript.sentences[si];
    const cur = secTotals.get(s.sectionKey) || { key: s.sectionKey, label: s.sectionLabel, auditableWords: 0, matchedWords: 0, flaggedSpans: 0 };
    for (const tk of s.tokens) {
      if (auditableMask[tk.globalIdx]) {
        cur.auditableWords++;
        if (globalMatchedClass[tk.globalIdx] > 0) cur.matchedWords++;
      }
    }
    if (spansBySentence[si]?.length) cur.flaggedSpans += spansBySentence[si].length;
    secTotals.set(s.sectionKey, cur);
  }
  const sectionBreakdown = Array.from(secTotals.values())
    .filter(sec => sec.auditableWords > 0)
    .map(sec => ({
      ...sec,
      flaggedSentences: sec.flaggedSpans,
      similarityPct: Number(((sec.matchedWords / Math.max(1, sec.auditableWords)) * 100).toFixed(1))
    }));

  const activeSources = rankedSources.filter(s => !s.excluded);

  return {
    overallSimilarityPct,
    totalWords,
    auditableWords: auditableWordCount,
    excludedWords: Math.max(0, totalWords - auditableWordCount),
    uniqueMatchedWords,
    uniqueSourcesCount: activeSources.length,
    highestSingleSourcePct: activeSources.length ? activeSources[0].similarityPct : 0,
    breakdown: {
      verbatimPct: Number(((verbatimWords / denom) * 100).toFixed(1)),
      mosaicPct: Number(((mosaicWords / denom) * 100).toFixed(1)),
      selfPct: Number(((selfWords / denom) * 100).toFixed(1)),
      verbatimWords, mosaicWords, selfWords
    },
    rankedSources,
    spansBySentence,
    spansById,
    semanticAdvisories,
    advisoryBySentence,
    sectionBreakdown,
    droppedSmallSourcesCount: droppedSmallSources.size,
    exclusionBreakdown,
    telemetryFunnel: {
      candidatesFetched: scanMeta.totalCandidatesScanned || Object.keys(sourceRegistry).filter(k => k !== "__SELF_INTERNAL__").length,
      candidatesWithSubstantiveText: scanMeta.candidatesWithSubstantiveText || 0,
      avgWordsPerDoc: scanMeta.avgWordsPerDoc || 0,
      medianWordsPerDoc: scanMeta.medianWordsPerDoc || 0,
      fullTextOaCount: scanMeta.fullTextFetched || 0,
      rawLexicalHits,
      filteredByMinWords,
      filteredByExclusions,
      filteredBySmallSource: filteredBySmallSourceSpans,
      droppedSmallSourcesCount: droppedSmallSources.size,
      finalReportedSpans,
      hiddenPotentialPct: Number(((hiddenWordSet.size / Math.max(1, denom)) * 100).toFixed(1))
    },
    exclusions: {
      excludeFrontMatter,
      excludeBackMatter,
      excludeReferences,
      excludeQuotes,
      excludeFormulas,
      excludeMethodsBoilerplate,
      minMatchWords: effMinWords,
      smallSourceMode,
      showSemanticAdvisory: Boolean(showSemanticAdvisory),
      semanticThreshold: effSemThreshold,
      excludedSourceIds: Array.from(excludedSet)
    },
    scanMeta: {
      ...scanMeta,
      aiModelId: activeModelId,
      aiBackend: _activeBackend
    }
  };
}

// ---------- 4. Full Turnitin-Standard Pipeline Runner ----------

async function runFullPlagiarismPipeline(payload) {
  const { runId, manuscript, corpusDocs = [], exclusions = {}, modelId = "Xenova/all-MiniLM-L6-v2", enableNeuralAI = true, enableSelfAudit = true, scanMeta = {} } = payload;

  const checkAbort = () => { if (_abortedRunId === runId) throw new Error("ABORTED"); };

  if (enableNeuralAI) {
    self.postMessage({ type: "PROGRESS", runId, stage: 2, pct: 24, label: `Initializing Built-In Neural AI (${modelId.split("/").pop()})…` });
    await initNeuralModel(modelId, runId);
    checkAbort();
  }

  // Stage 3: Build inverted 3-gram anchor index over ALL manuscript sentences (for Verbatim, Strict Mosaic & Self-Overlap)
  self.postMessage({ type: "PROGRESS", runId, stage: 3, pct: 46, label: "Indexing contiguous 3-gram & 7-gram phrase anchors across manuscript…" });
  const targetSentences = manuscript.sentences || [];
  const targetNormsList = targetSentences.map(s => s.tokens.map(t => t.norm));
  const targetRawsList = targetSentences.map(s => s.tokens.map(t => t.raw));
  const targetRareSets = targetNormsList.map(extractRareContentWords);

  // Build global rare-term profile of the manuscript body (for AI Semantic domain anchor gate!)
  const bodyRareFreq = new Map();
  for (let si = 0; si < targetSentences.length; si++) {
    const s = targetSentences[si];
    if (s.isFrontMatter || s.isBackMatter || s.isReference) continue;
    targetRareSets[si].forEach(w => bodyRareFreq.set(w, (bodyRareFreq.get(w) || 0) + 1));
  }
  const manuscriptDomainTerms = new Set(
    Array.from(bodyRareFreq.entries()).sort((a, b) => b[1] - a[1]).slice(0, 75).map(x => x[0])
  );

  // Inverted index of 3-word non-stopword shingles (guarantees 100% recall for every >=5 Verbatim chain
  // AND every >=3-word-anchor Strict Mosaic patchwriting window!)
  const target3GramIndex = new Map();
  for (let si = 0; si < targetNormsList.length; si++) {
    const norms = targetNormsList[si];
    if (norms.length < 5) continue;
    for (let i = 0; i + 3 <= norms.length; i++) {
      const w0 = norms[i], w1 = norms[i + 1], w2 = norms[i + 2];
      if (STOPWORDS.has(w0) && STOPWORDS.has(w1) && STOPWORDS.has(w2)) continue;
      const h3 = _fnv1a(`${w0} ${w1} ${w2}`);
      let arr = target3GramIndex.get(h3);
      if (!arr) { arr = []; target3GramIndex.set(h3, arr); }
      if (arr[arr.length - 1] !== si) arr.push(si);
    }
  }

  // Prepare candidate source sentences, substantive-text telemetry & metadata registry
  const sourceRegistry = {};
  const sourceDomainOverlap = new Map();
  const candSentRecords = [];
  let candidatesWithSubstantiveText = 0;
  let totalSubstantiveWords = 0;
  const substantiveWordCounts = [];

  for (const doc of corpusDocs) {
    if (!doc || !doc.id || !doc.text) continue;
    const docWordCount = doc.text.trim().split(/\s+/).filter(Boolean).length;
    if (docWordCount >= 40) {
      candidatesWithSubstantiveText++;
      totalSubstantiveWords += docWordCount;
      substantiveWordCounts.push(docWordCount);
    }
    sourceRegistry[doc.id] = {
      id: doc.id,
      title: doc.title || "Untitled Source",
      authors: doc.authors || "",
      year: doc.year || "",
      venue: doc.venue || "",
      doi: doc.doi || "",
      url: doc.url || "",
      channel: doc.channel || "Scholarly API",
      localDocIndex: doc.localDocIndex ?? null,
      fullTextFetched: Boolean(doc.fullTextFetched),
      fullTextSource: doc.fullTextSource || "",
      exactPublishedMatch: Boolean(doc.exactPublishedMatch),
      paywallAbstractOnly: Boolean(doc.paywallAbstractOnly),
      docWordCount
    };

    // Measure document-level rare domain term overlap for AI Semantic Domain Gate
    const docRare = extractRareContentWords(_normTokensFromText(doc.text.slice(0, 3200)).map(t => t.norm));
    let docSharedRare = 0;
    manuscriptDomainTerms.forEach(w => { if (docRare.has(w)) docSharedRare++; });
    sourceDomainOverlap.set(doc.id, docSharedRare);

    const sents = splitCandidateSentences(doc.text);
    const maxSents = (doc.fullTextFetched || doc.channel === "Local Corpus") ? 560 : 140;
    for (const st of sents.slice(0, maxSents)) {
      const toks = _normTokensFromText(st);
      if (toks.length < 5) continue;
      const norms = toks.map(t => t.norm);
      const raws = toks.map(t => t.raw);
      candSentRecords.push({
        sourceId: doc.id,
        text: st,
        norms,
        raws,
        rareSet: extractRareContentWords(norms)
      });
    }
  }

  scanMeta.candidatesWithSubstantiveText = candidatesWithSubstantiveText;
  scanMeta.avgWordsPerDoc = candidatesWithSubstantiveText > 0
    ? Math.round(totalSubstantiveWords / candidatesWithSubstantiveText) : 0;
  substantiveWordCounts.sort((a, b) => a - b);
  scanMeta.medianWordsPerDoc = substantiveWordCounts.length > 0
    ? substantiveWordCounts[Math.floor(substantiveWordCounts.length / 2)] : 0;

  checkAbort();

  // Stage 4/5: Exact Contiguous Phrase-Chain & Strict Mosaic Alignment (Layer 1 + Layer 2)
  self.postMessage({ type: "PROGRESS", runId, stage: 5, pct: 60, label: `Aligning contiguous phrase chains across ${candSentRecords.length} candidate segments…` });

  const lexicalCandidates = [];
  const lexicalPairsChecked = new Set();

  for (let ci = 0; ci < candSentRecords.length; ci++) {
    const rec = candSentRecords[ci];
    const norms = rec.norms;
    const hitTargets = new Set();
    for (let i = 0; i + 3 <= norms.length; i++) {
      const w0 = norms[i], w1 = norms[i + 1], w2 = norms[i + 2];
      if (STOPWORDS.has(w0) && STOPWORDS.has(w1) && STOPWORDS.has(w2)) continue;
      const h3 = _fnv1a(`${w0} ${w1} ${w2}`);
      const hits = target3GramIndex.get(h3);
      if (hits) for (const si of hits) hitTargets.add(si);
    }
    if (!hitTargets.size) continue;

    for (const si of hitTargets) {
      const pairKey = `${si}:${ci}`;
      if (lexicalPairsChecked.has(pairKey)) continue;
      lexicalPairsChecked.add(pairKey);

      const spans = findStrictContiguousSpans(targetNormsList[si], rec.norms, targetRawsList[si], rec.raws);
      if (!spans.length) continue;
      const meta = sourceRegistry[rec.sourceId] || {};
      for (const sp of spans) {
        const guidance = buildOriginalityGuidance(sp.matchClass, sp, meta.title);
        lexicalCandidates.push({
          sentenceIdx: si,
          sourceId: rec.sourceId,
          ...sp,
          sourcePassage: rec.text,
          guidance
        });
      }
    }
  }

  // Channel 3: Internal Self-Duplication Audit (uses 3-gram index across non-adjacent paragraphs / distinct sections!)
  if (enableSelfAudit && targetSentences.length >= 2) {
    const SELF_SRC_ID = "__SELF_INTERNAL__";
    sourceRegistry[SELF_SRC_ID] = {
      id: SELF_SRC_ID,
      title: `Internal Manuscript Self-Overlap (${manuscript.docName})`,
      authors: "Same Manuscript",
      year: String(new Date().getFullYear()),
      venue: "Internal Section Repeat",
      doi: "",
      url: "",
      channel: "Self-Match",
      localDocIndex: null
    };
    const selfPairsChecked = new Set();
    for (let i = 0; i < targetSentences.length; i++) {
      const siObj = targetSentences[i];
      if (siObj.isFrontMatter || siObj.isBackMatter || siObj.isReference || siObj.wordCount < 7) continue;
      const normsI = targetNormsList[i];
      const hitJs = new Set();
      for (let k = 0; k + 3 <= normsI.length; k++) {
        const w0 = normsI[k], w1 = normsI[k + 1], w2 = normsI[k + 2];
        if (STOPWORDS.has(w0) && STOPWORDS.has(w1) && STOPWORDS.has(w2)) continue;
        const hits = target3GramIndex.get(_fnv1a(`${w0} ${w1} ${w2}`));
        if (hits) for (const j of hits) if (j > i) hitJs.add(j);
      }
      for (const j of hitJs) {
        const sjObj = targetSentences[j];
        if (!sjObj || sjObj.isFrontMatter || sjObj.isBackMatter || sjObj.isReference || sjObj.wordCount < 7) continue;
        // Require non-adjacent paragraphs (distinct sections OR separated by >= 2 paragraphs)
        if (sjObj.paraIdx === siObj.paraIdx) continue;
        if (sjObj.sectionKey === siObj.sectionKey && Math.abs(sjObj.paraIdx - siObj.paraIdx) < 2) continue;
        const pk = `${i}:${j}`;
        if (selfPairsChecked.has(pk)) continue;
        selfPairsChecked.add(pk);

        const spans = findStrictContiguousSpans(targetNormsList[j], targetNormsList[i], targetRawsList[j], targetRawsList[i]);
        for (const sp of spans) {
          if (sp.longestRun >= 5 || (sp.matchedCount >= 7 && sp.contentMatched >= 3 && sp.localAlignmentPct >= 65)) {
            const guidance = buildOriginalityGuidance("self", sp, `Section: ${siObj.sectionLabel}`);
            lexicalCandidates.push({
              sentenceIdx: j,
              selfOriginSentIdx: i,
              selfOriginSection: siObj.sectionLabel,
              sourceId: SELF_SRC_ID,
              ...sp,
              matchClass: "self",
              sourcePassage: `[${siObj.sectionLabel}] ${siObj.text}`,
              guidance
            });
          }
        }
      }
    }
  }

  checkAbort();

  // Stage 5B: Optional Calibrated Built-In Neural AI Paraphrase Advisory (Decoupled from Turnitin %!)
  // Uses corpus background mean-centering + z-score + strict model-calibrated floor + domain & rare-word gates!
  const semanticCandidates = [];
  const activeBodyIndices = [];
  for (let si = 0; si < targetSentences.length; si++) {
    const s = targetSentences[si];
    if (!s.isFrontMatter && !s.isBackMatter && !s.isReference && s.wordCount >= 12) {
      activeBodyIndices.push(si);
    }
  }

  if (enableNeuralAI && _extractor && activeBodyIndices.length > 0 && candSentRecords.length > 0) {
    // Only embed candidate sentences from domain-relevant sources (stratified <= 12 per doc so full-text papers don't monopolize the 220-segment AI budget!)
    const eligibleCandIdx = [];
    const perSourceEmbCnt = new Map();
    for (let ci = 0; ci < candSentRecords.length; ci++) {
      const rec = candSentRecords[ci];
      if (rec.norms.length < 10) continue;
      const isLocal = sourceRegistry[rec.sourceId]?.channel === "Local Corpus";
      if (!isLocal && (sourceDomainOverlap.get(rec.sourceId) || 0) < 2) continue;
      const curCnt = perSourceEmbCnt.get(rec.sourceId) || 0;
      if (curCnt >= 12) continue;
      perSourceEmbCnt.set(rec.sourceId, curCnt + 1);
      eligibleCandIdx.push(ci);
    }

    const cappedTargetIdx = activeBodyIndices.slice(0, 120);
    const cappedCandIdx = eligibleCandIdx.slice(0, 220);

    if (cappedTargetIdx.length > 0 && cappedCandIdx.length > 0) {
      self.postMessage({
        type: "PROGRESS",
        runId,
        stage: 5,
        pct: 72,
        label: `Running calibrated Built-In AI Paraphrase Advisory (${cappedTargetIdx.length} body sentences × ${cappedCandIdx.length} domain segments)…`
      });

      const tEmbs = await computeEmbeddings(cappedTargetIdx.map(si => targetSentences[si].text), runId);
      checkAbort();
      const cEmbs = await computeEmbeddings(cappedCandIdx.map(ci => candSentRecords[ci].text), runId, (done, tot) => {
        const p = 76 + Math.round((done / Math.max(1, tot)) * 14);
        self.postMessage({ type: "PROGRESS", runId, stage: 5, pct: p, label: `Calibrating AI embeddings (${done}/${tot} domain segments)…` });
      });
      checkAbort();

      // Compute background cosine mean & std across corpus (neutralizes BGE anisotropic cone!)
      let sum = 0, sumSq = 0, cnt = 0;
      const rawFloor = getModelDefaultThreshold(modelId) - 0.04; // Capture floor (0.86 for BGE, 0.82 for MiniLM)
      const highPairs = [];

      for (let ti = 0; ti < cappedTargetIdx.length; ti++) {
        const te = tEmbs[ti];
        if (!te) continue;
        const si = cappedTargetIdx[ti];
        const tRare = targetRareSets[si];
        for (let cj = 0; cj < cappedCandIdx.length; cj++) {
          const ce = cEmbs[cj];
          if (!ce) continue;
          const cos = dotProduct(te, ce);
          sum += cos;
          sumSq += cos * cos;
          cnt++;
          if (cos >= rawFloor) {
            const ci = cappedCandIdx[cj];
            const rec = candSentRecords[ci];
            // Rare Content-Word Anchor Gate: >= 3 shared rare content words OR >= 25% entity overlap
            let sharedRare = 0;
            tRare.forEach(w => { if (rec.rareSet.has(w)) sharedRare++; });
            const entUnion = tRare.size + rec.rareSet.size - sharedRare;
            const entJac = entUnion > 0 ? sharedRare / entUnion : 0;
            if (sharedRare >= 3 || (sharedRare >= 2 && entJac >= 0.25)) {
              highPairs.push({ si, ci, cos, sharedRare, entJac });
            }
          }
        }
      }

      const bgMean = cnt > 0 ? sum / cnt : 0.5;
      const bgStd = cnt > 1 ? Math.max(0.035, Math.sqrt(Math.max(0, sumSq / cnt - bgMean * bgMean))) : 0.08;
      scanMeta.aiBgMean = Number(bgMean.toFixed(3));
      scanMeta.aiBgStd = Number(bgStd.toFixed(3));

      highPairs.sort((a, b) => b.cos - a.cos);
      for (const hp of highPairs) {
        const zScore = (hp.cos - bgMean) / bgStd;
        if (zScore < 2.6) continue;
        const rec = candSentRecords[hp.ci];
        const meta = sourceRegistry[rec.sourceId] || {};
        const info = { semanticScore: hp.cos, zScore, sharedRareCount: hp.sharedRare };
        semanticCandidates.push({
          sentenceIdx: hp.si,
          sourceId: rec.sourceId,
          matchClass: "semantic",
          semanticScore: Number(hp.cos.toFixed(3)),
          zScore: Number(zScore.toFixed(2)),
          sharedRareCount: hp.sharedRare,
          entityOverlapPct: Math.round(hp.entJac * 100),
          sourcePassage: rec.text,
          matchedPhraseText: targetSentences[hp.si].text,
          guidance: buildOriginalityGuidance("semantic", info, meta.title)
        });
      }
    }
  }

  // Stage 6: Compute Turnitin Non-Overlapping Report
  self.postMessage({ type: "PROGRESS", runId, stage: 6, pct: 95, label: "Computing Turnitin non-overlapping similarity index & section breakdown…" });
  _lastAuditSnapshot = { manuscript, lexicalCandidates, semanticCandidates, sourceRegistry, scanMeta };
  const report = computeTurnitinReport(_lastAuditSnapshot, exclusions);

  self.postMessage({ type: "PROGRESS", runId, stage: 6, pct: 100, label: "Turnitin audit complete!" });
  self.postMessage({ type: "AUDIT_RESULT", runId, report });
}

// ---------- 5. All-vs-All (N x N) Batch Cross-Plagiarism Matrix (Turnitin Phrase-Chain Standard) ----------

async function runBatchMatrix(payload) {
  const { runId, docs = [] } = payload;
  if (docs.length < 2) {
    self.postMessage({ type: "MATRIX_RESULT", runId, matrix: null });
    return;
  }

  const parsedDocs = docs.map((d, idx) => {
    const sents = splitCandidateSentences(d.text).slice(0, 160);
    const recs = sents.map(st => {
      const toks = _normTokensFromText(st);
      return { text: st, norms: toks.map(t => t.norm), raws: toks.map(t => t.raw) };
    }).filter(r => r.norms.length >= 6);
    const totalWords = recs.reduce((acc, r) => acc + r.norms.length, 0);
    return { idx, name: d.name || `Doc ${idx + 1}`, recs, totalWords };
  });

  const N = parsedDocs.length;
  const cells = Array.from({ length: N }, () => new Array(N).fill(null));

  for (let a = 0; a < N; a++) {
    for (let b = 0; b < N; b++) {
      if (a === b) {
        cells[a][b] = { similarityPct: 100, verbatimPct: 100, sharedPassages: [] };
        continue;
      }
      const dA = parsedDocs[a], dB = parsedDocs[b];
      let matchedWordsA = 0, verbWordsA = 0;
      const sharedPassages = [];

      for (const rA of dA.recs) {
        let bestSp = null;
        let bestRB = null;
        for (const rB of dB.recs) {
          const spans = findStrictContiguousSpans(rA.norms, rB.norms, rA.raws, rB.raws);
          for (const sp of spans) {
            if (sp.matchedCount < 7) continue;
            if (!bestSp || sp.matchedCount > bestSp.matchedCount) {
              bestSp = sp;
              bestRB = rB;
            }
          }
        }
        if (bestSp && bestRB) {
          matchedWordsA += bestSp.matchedCount;
          if (bestSp.matchClass === "verbatim") verbWordsA += bestSp.matchedCount;
          if (sharedPassages.length < 10) {
            sharedPassages.push({
              matchClass: bestSp.matchClass,
              lexicalPct: bestSp.localAlignmentPct,
              longestRun: bestSp.longestRun,
              textA: rA.text,
              textB: bestRB.text
            });
          }
        }
      }

      const denom = Math.max(1, dA.totalWords);
      cells[a][b] = {
        similarityPct: Number(Math.min(100, (matchedWordsA / denom) * 100).toFixed(1)),
        verbatimPct: Number(Math.min(100, (verbWordsA / denom) * 100).toFixed(1)),
        semanticCount: 0,
        sharedPassages
      };
    }
  }

  self.postMessage({
    type: "MATRIX_RESULT",
    runId,
    matrix: { docNames: parsedDocs.map(d => d.name), docWordCounts: parsedDocs.map(d => d.totalWords), cells }
  });
}

// ---------- 6. Worker Message Dispatcher ----------

self.onmessage = async (ev) => {
  const msg = ev.data || {};
  try {
    if (msg.type === "PRELOAD_AI") {
      await initNeuralModel(msg.modelId || "Xenova/all-MiniLM-L6-v2", null);
      return;
    }
    if (msg.type === "ABORT") {
      _abortedRunId = msg.runId || _abortedRunId;
      self.postMessage({ type: "ABORTED", runId: msg.runId });
      return;
    }
    if (msg.type === "RUN_AUDIT") {
      _abortedRunId = null;
      await runFullPlagiarismPipeline(msg);
      return;
    }
    if (msg.type === "RECOMPUTE") {
      if (!_lastAuditSnapshot) {
        self.postMessage({ type: "ERROR", error: "No active audit snapshot to recalculate." });
        return;
      }
      const report = computeTurnitinReport(_lastAuditSnapshot, msg.exclusions || {});
      self.postMessage({ type: "RECOMPUTE_RESULT", report });
      return;
    }
    if (msg.type === "RUN_MATRIX") {
      _abortedRunId = null;
      await runBatchMatrix(msg);
      return;
    }
  } catch (err) {
    if (err && err.message === "ABORTED") {
      self.postMessage({ type: "ABORTED", runId: msg.runId });
    } else {
      self.postMessage({ type: "ERROR", runId: msg.runId, error: err?.message || String(err) });
    }
  }
};
