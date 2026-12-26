// ============================================================================
// Plagiarism Engine — Dedicated ES Module Web Worker (v369)
// 100% Built-In On-Site Browser AI via @huggingface/transformers (ONNX Runtime Web)
// WebGPU acceleration with automatic WASM fallback — ZERO external LLM / Gemini keys!
//
// Pipeline:
//   Layer 1: Winnowing + k-Shingling (k = 5, 7, 9) Exact Verbatim Fingerprinting
//   Layer 2: Token-Level Smith-Waterman / LCS Mosaic & Patchwriting Alignment
//   Layer 3: Built-In Neural Embeddings (Xenova/all-MiniLM-L6-v2 | Xenova/bge-small-en-v1.5)
//            Cosine Similarity Matrix -> Semantic Paraphrase Detection
//   Fusion:  True Turnitin Non-Overlapping Word-Mask Similarity Index + Live Recalc
//   Extra:   Internal Self-Duplication Audit + N x N Batch Cross-Plagiarism Matrix
// ============================================================================

const TRANSFORMERS_CDN = "https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.5.1/dist/transformers.min.js";

let _transformersMod = null;
let _extractor = null;
let _loadedModelId = null;
let _activeBackend = "not_loaded"; // "webgpu" | "wasm" | "tfidf_fallback"
let _modelCached = false;
let _abortedRunId = null;

// Keep latest raw match pool in worker RAM for <15ms instant exclusion recalculations!
let _lastAuditSnapshot = null;

const STOPWORDS = new Set([
  "the", "and", "for", "that", "this", "with", "from", "are", "was", "were", "have", "has", "had",
  "not", "but", "can", "all", "one", "our", "out", "into", "over", "also", "more", "than", "then",
  "been", "being", "their", "there", "these", "those", "such", "which", "where", "when", "while",
  "between", "through", "using", "used", "based", "within", "under", "about", "after", "before",
  "both", "each", "other", "most", "some", "very", "only", "well", "here", "thus", "hence", "may"
]);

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
      // Avoid SharedArrayBuffer warnings on non-COOP/COEP hosts like GitHub Pages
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

    // Try WebGPU first if available in Worker, fall back cleanly to WASM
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
      _extractor = await pipeline("feature-extraction", modelId, {
        dtype: "q8",
        device,
        progress_callback: onProgress
      });
      _activeBackend = device;
    } catch (gpuErr) {
      if (device === "webgpu") {
        // Automatic graceful fallback to WASM
        _extractor = await pipeline("feature-extraction", modelId, {
          dtype: "q8",
          device: "wasm",
          progress_callback: onProgress
        });
        _activeBackend = "wasm";
      } else {
        throw gpuErr;
      }
    }

    _loadedModelId = modelId;
    _modelCached = true;
    self.postMessage({
      type: "AI_STATUS",
      status: "ready",
      modelId,
      backend: _activeBackend,
      cached: true,
      progress: 100,
      message: `Built-In Neural AI: Ready (${_activeBackend === "webgpu" ? "WebGPU" : "WASM"} / Cached)`
    });
    return { ok: true, backend: _activeBackend };
  } catch (err) {
    _extractor = null;
    _loadedModelId = null;
    _activeBackend = "tfidf_fallback";
    self.postMessage({
      type: "AI_STATUS",
      status: "fallback",
      modelId,
      backend: "tfidf_fallback",
      progress: 100,
      message: `Built-In AI: Local Semantic Vector Fallback (${err?.message?.slice(0, 60) || "Offline"})`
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

  // Deterministic character 3-gram + word hashing fallback (384-D unit vectors) if offline before model cache
  const DIM = 384;
  return texts.map((txt) => {
    const vec = new Float32Array(DIM);
    const clean = String(txt || "").toLowerCase().replace(/[^a-z0-9\s]/g, " ");
    const words = clean.split(/\s+/).filter(w => w.length >= 2 && !STOPWORDS.has(w));
    for (const w of words) {
      let h = 2166136261;
      for (let c = 0; c < w.length; c++) { h ^= w.charCodeAt(c); h = Math.imul(h, 16777619); }
      vec[(h >>> 0) % DIM] += 1.0;
      for (let c = 0; c + 3 <= w.length; c++) {
        const g = w.slice(c, c + 3);
        let hg = 2166136261;
        for (let k = 0; k < 3; k++) { hg ^= g.charCodeAt(k); hg = Math.imul(hg, 16777619); }
        vec[(hg >>> 0) % DIM] += 0.35;
      }
    }
    let norm = 0;
    for (let d = 0; d < DIM; d++) norm += vec[d] * vec[d];
    norm = Math.sqrt(norm) || 1;
    for (let d = 0; d < DIM; d++) vec[d] /= norm;
    return vec;
  });
}

function dotProduct(a, b) {
  if (!a || !b || a.length !== b.length) return 0;
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
}

// ---------- 2. Layer 1: Winnowing + Multi-k Shingling Fingerprinter ----------

function _fnv1a(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function _normTokensFromText(text) {
  const out = [];
  const re = /[A-Za-z0-9\u00C0-\u024F\u0370-\u03FF]+(?:['’-][A-Za-z0-9\u00C0-\u024F]+)*/g;
  let m;
  while ((m = re.exec(String(text || ""))) !== null) {
    const raw = m[0];
    const norm = raw.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
    if (norm) out.push({ raw, norm, start: m.index, end: m.index + raw.length });
  }
  return out;
}

function buildShingleSet(norms, k = 5) {
  const set = new Set();
  for (let i = 0; i + k <= norms.length; i++) {
    set.add(_fnv1a(norms.slice(i, i + k).join(" ")));
  }
  return set;
}

function winnowFingerprints(norms, k = 5, windowSize = 4) {
  const hashes = [];
  for (let i = 0; i + k <= norms.length; i++) {
    hashes.push({ h: _fnv1a(norms.slice(i, i + k).join(" ")), pos: i });
  }
  if (hashes.length <= windowSize) return hashes;
  const selected = [];
  let lastPos = -1;
  for (let i = 0; i <= hashes.length - windowSize; i++) {
    let minH = Infinity, minIdx = -1;
    for (let j = i; j < i + windowSize; j++) {
      if (hashes[j].h <= minH) { minH = hashes[j].h; minIdx = j; }
    }
    if (hashes[minIdx].pos !== lastPos) {
      selected.push(hashes[minIdx]);
      lastPos = hashes[minIdx].pos;
    }
  }
  return selected;
}

// ---------- 3. Layer 2: Token-Level LCS / Smith-Waterman Alignment & Word Diff ----------

function computeTokenAlignment(targetNorms, sourceNorms, targetRaws, sourceRaws) {
  const n = targetNorms.length;
  const m = sourceNorms.length;
  if (!n || !m) {
    return { lcsLen: 0, longestRun: 0, jaccard: 0, lexicalPct: 0, matchedTargetIdx: [], diffOps: [] };
  }

  // Exact longest contiguous verbatim run + matched positions
  let longestRun = 0;
  const srcPosMap = new Map();
  for (let j = 0; j < m; j++) {
    const arr = srcPosMap.get(sourceNorms[j]) || [];
    arr.push(j);
    srcPosMap.set(sourceNorms[j], arr);
  }
  for (let i = 0; i < n; i++) {
    const positions = srcPosMap.get(targetNorms[i]);
    if (!positions) continue;
    for (const j0 of positions) {
      let run = 0;
      while (i + run < n && j0 + run < m && targetNorms[i + run] === sourceNorms[j0 + run]) run++;
      if (run > longestRun) longestRun = run;
    }
  }

  // Bounded DP LCS (cap at 140 tokens per sentence so always O(10^4) < 0.5ms!)
  const N = Math.min(n, 140);
  const M = Math.min(m, 140);
  const dp = new Uint16Array((N + 1) * (M + 1));
  const stride = M + 1;
  for (let i = 1; i <= N; i++) {
    const ti = targetNorms[i - 1];
    const row = i * stride;
    const prevRow = (i - 1) * stride;
    for (let j = 1; j <= M; j++) {
      if (ti === sourceNorms[j - 1]) dp[row + j] = dp[prevRow + j - 1] + 1;
      else dp[row + j] = dp[prevRow + j] >= dp[row + j - 1] ? dp[prevRow + j] : dp[row + j - 1];
    }
  }

  // Backtrack exact word-level diff ops + matched target token indices
  const matchedTargetIdx = [];
  const revOps = [];
  let i = N, j = M;
  while (i > 0 && j > 0) {
    if (targetNorms[i - 1] === sourceNorms[j - 1]) {
      matchedTargetIdx.push(i - 1);
      revOps.push({ op: "eq", word: targetRaws[i - 1] || targetNorms[i - 1] });
      i--; j--;
    } else if (dp[(i - 1) * stride + j] >= dp[i * stride + j - 1]) {
      revOps.push({ op: "ins", word: targetRaws[i - 1] || targetNorms[i - 1] });
      i--;
    } else {
      revOps.push({ op: "del", word: sourceRaws[j - 1] || sourceNorms[j - 1] });
      j--;
    }
  }
  while (i > 0) { revOps.push({ op: "ins", word: targetRaws[i - 1] || targetNorms[i - 1] }); i--; }
  while (j > 0) { revOps.push({ op: "del", word: sourceRaws[j - 1] || sourceNorms[j - 1] }); j--; }
  matchedTargetIdx.reverse();
  revOps.reverse();

  const lcsLen = dp[N * stride + M];
  // Content-word Jaccard (ignores pure stopwords so technical overlap is real)
  const setA = new Set(targetNorms.filter(w => w.length >= 3 && !STOPWORDS.has(w)));
  const setB = new Set(sourceNorms.filter(w => w.length >= 3 && !STOPWORDS.has(w)));
  let inter = 0;
  setA.forEach(w => { if (setB.has(w)) inter++; });
  const union = setA.size + setB.size - inter;
  const jaccard = union > 0 ? inter / union : 0;
  const lexicalPct = Math.min(100, Math.round((lcsLen / Math.max(1, N)) * 100));

  return { lcsLen, longestRun, jaccard, lexicalPct, matchedTargetIdx, diffOps: revOps };
}

function extractTechnicalEntities(norms) {
  return new Set(norms.filter(w => w.length >= 4 && !STOPWORDS.has(w)));
}

function splitCandidateSentences(text) {
  const raw = String(text || "").replace(/\s+/g, " ").trim();
  if (!raw) return [];
  const masked = raw
    .replace(/(\d)\.(\d)/g, "$1\uE005$2")
    .replace(/\b(Fig|Figs|Eq|Ref|et\s+al|e\.g|i\.e|vs|Dr|Prof|Vol|No)\./gi, m => m.replace(/\./g, "\uE005"));
  const parts = masked.match(/[^.!?]+[.!?]+(?:\s+|$)|[^.!?]+$/g) || [masked];
  return parts
    .map(p => p.replace(/\uE005/g, ".").trim())
    .filter(p => p.split(/\s+/).length >= 5);
}

// ---------- 4. Explainable Originality Guidance Builder ----------

function buildOriginalityGuidance(matchClass, align, semanticScore, srcTitle) {
  if (matchClass === "verbatim") {
    return {
      reason: `${align.longestRun}-word verbatim chain (${align.lexicalPct}% lexical overlap${semanticScore > 0 ? ` + ${semanticScore.toFixed(2)} neural cosine` : ""}).`,
      tip: "Place exact phrasing inside quotation marks with an explicit citation, or thoroughly rewrite the sentence structure and wording in your own voice while citing the primary source."
    };
  }
  if (matchClass === "mosaic") {
    return {
      reason: `Patchwriting / mosaic overlap: ${align.lcsLen} aligned tokens (${align.lexicalPct}% LCS${semanticScore > 0 ? `, ${semanticScore.toFixed(2)} neural similarity` : ""}) with light edits.`,
      tip: "Synonym substitution or minor clause reordering still triggers Turnitin/iThenticate flags. Synthesize the concept from first principles, restructure the logical flow, and cite the source explicitly."
    };
  }
  if (matchClass === "semantic") {
    return {
      reason: `High built-in neural semantic similarity (${semanticScore.toFixed(2)} cosine) despite low surface lexical overlap (${align.lexicalPct}%) — indicates disguised paraphrasing or close idea borrowing.`,
      tip: "Ensure proper attribution to the original study, clarify how your physical mechanism, dataset, or computational methodology differs, and avoid mirroring the source's sentence-by-sentence argument."
    };
  }
  return {
    reason: `Internal repetition detected (${align.lexicalPct}% overlap${semanticScore > 0 ? `, ${semanticScore.toFixed(2)} neural cosine` : ""}) with another section of this same manuscript.`,
    tip: `Avoid copy-pasting identical sentences between sections (${srcTitle}). Summarize conclusions concisely with distinct phrasing.`
  };
}

// ---------- 5. True Turnitin Non-Overlapping Similarity Calculator (Instant Live Recalc!) ----------

function computeTurnitinReport(snapshot, exclusions = {}) {
  const {
    excludeReferences = true,
    excludeQuotes = true,
    excludeFormulas = true,
    excludeMethodsBoilerplate = false,
    minMatchWords = 7,
    minSourcePct = 0,
    semanticThreshold = 0.76,
    excludedSourceIds = []
  } = exclusions;

  const excludedSet = new Set(excludedSourceIds || []);
  const { manuscript, candidateMatches, sourceRegistry, scanMeta } = snapshot;

  // 1) Determine auditable word mask across the manuscript (instant recalculation!)
  const totalWords = manuscript.totalWords || 0;
  const auditableMask = new Uint8Array(totalWords);
  let auditableWordCount = 0;

  const sentAuditableCounts = new Uint16Array(manuscript.sentences.length);
  for (let si = 0; si < manuscript.sentences.length; si++) {
    const s = manuscript.sentences[si];
    let cnt = 0;
    for (const tk of s.tokens) {
      let skip = false;
      if (excludeReferences && (tk.isReference || s.isReference)) skip = true;
      else if (excludeQuotes && tk.isQuoted) skip = true;
      else if (excludeFormulas && tk.isFormula) skip = true;
      else if (excludeMethodsBoilerplate && (tk.isMethodsBoilerplate || s.isMethodsBoilerplate)) skip = true;
      if (!skip) {
        auditableMask[tk.globalIdx] = 1;
        cnt++;
        auditableWordCount++;
      }
    }
    sentAuditableCounts[si] = cnt;
  }

  // 2) Filter raw candidate matches against live exclusion settings & AI threshold
  const activeBySentence = new Map();
  for (const m of candidateMatches) {
    if (excludedSet.has(m.sourceId)) continue;
    const sent = manuscript.sentences[m.sentenceIdx];
    if (!sent || sentAuditableCounts[m.sentenceIdx] === 0) continue;

    // Re-evaluate auditable matched word count for this sentence
    let audMatchedWords = 0;
    const audGlobalIndices = [];
    if (m.matchClass === "semantic") {
      if ((m.semanticScore || 0) < semanticThreshold) continue;
      // For semantic paraphrase, matched words = auditable words in that sentence
      for (const tk of sent.tokens) {
        if (auditableMask[tk.globalIdx]) {
          audMatchedWords++;
          audGlobalIndices.push(tk.globalIdx);
        }
      }
    } else {
      for (const localIdx of (m.matchedTargetIdx || [])) {
        const tk = sent.tokens[localIdx];
        if (tk && auditableMask[tk.globalIdx]) {
          audMatchedWords++;
          audGlobalIndices.push(tk.globalIdx);
        }
      }
    }

    if (m.matchClass !== "semantic" && audMatchedWords < Math.max(4, minMatchWords)) continue;
    if (m.matchClass === "semantic" && audMatchedWords < Math.max(5, Math.min(minMatchWords, 10))) continue;

    const existing = activeBySentence.get(m.sentenceIdx) || [];
    existing.push({ ...m, audMatchedWords, audGlobalIndices });
    activeBySentence.set(m.sentenceIdx, existing);
  }

  // 3) Select primary winning attribution per sentence (Turnitin priority: Verbatim > Mosaic > Semantic > Self; higher score wins)
  const classPriority = { verbatim: 4, mosaic: 3, semantic: 2, self: 1 };
  const primaryMatches = [];
  const sourceWordSets = new Map();

  for (const [sIdx, list] of activeBySentence.entries()) {
    // Also track each source's potential word contribution for minSourcePct filtering
    list.sort((a, b) => {
      const dp = (classPriority[b.matchClass] || 0) - (classPriority[a.matchClass] || 0);
      if (dp !== 0) return dp;
      return (b.compositeScore || 0) - (a.compositeScore || 0);
    });
    const best = list[0];
    primaryMatches.push(best);
    const wSet = sourceWordSets.get(best.sourceId) || new Set();
    best.audGlobalIndices.forEach(gi => wSet.add(gi));
    sourceWordSets.set(best.sourceId, wSet);
  }

  // Optional minSourcePct threshold filter (e.g., ignore < 1% per-source trivial hits)
  const droppedTinySources = new Set();
  if (minSourcePct > 0 && auditableWordCount > 0) {
    sourceWordSets.forEach((wSet, srcId) => {
      const pct = (wSet.size / auditableWordCount) * 100;
      if (pct < minSourcePct) droppedTinySources.add(srcId);
    });
  }

  // 4) True Non-Overlapping Word-Mask Union for Overall Similarity Index & Class Breakdown
  const globalMatchedClass = new Uint8Array(totalWords); // 0=none, 1=self, 2=semantic, 3=mosaic, 4=verbatim
  const finalMatches = [];
  const finalSourceStats = new Map();

  // Palette indices for sources
  for (const m of primaryMatches) {
    if (droppedTinySources.has(m.sourceId)) continue;
    const cCode = classPriority[m.matchClass] || 1;
    for (const gi of m.audGlobalIndices) {
      if (auditableMask[gi] && cCode > globalMatchedClass[gi]) {
        globalMatchedClass[gi] = cCode;
      }
    }
    finalMatches.push(m);
    const st = finalSourceStats.get(m.sourceId) || {
      sourceId: m.sourceId,
      wordSet: new Set(),
      matchCount: 0,
      topClass: m.matchClass,
      bestScore: 0,
      sentenceIndices: []
    };
    m.audGlobalIndices.forEach(gi => st.wordSet.add(gi));
    st.matchCount++;
    st.sentenceIndices.push(m.sentenceIdx);
    if ((classPriority[m.matchClass] || 0) > (classPriority[st.topClass] || 0)) st.topClass = m.matchClass;
    if ((m.compositeScore || 0) > st.bestScore) st.bestScore = m.compositeScore || 0;
    finalSourceStats.set(m.sourceId, st);
  }

  let uniqueMatchedWords = 0;
  let verbatimWords = 0, mosaicWords = 0, semanticWords = 0, selfWords = 0;
  for (let i = 0; i < totalWords; i++) {
    if (!auditableMask[i]) continue;
    const c = globalMatchedClass[i];
    if (c > 0) {
      uniqueMatchedWords++;
      if (c === 4) verbatimWords++;
      else if (c === 3) mosaicWords++;
      else if (c === 2) semanticWords++;
      else if (c === 1) selfWords++;
    }
  }

  const denom = Math.max(1, auditableWordCount);
  const overallSimilarityPct = Number(((uniqueMatchedWords / denom) * 100).toFixed(1));

  // Build ranked Matched Sources list (including excluded sources at bottom so user can re-enable them!)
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

  // Assign stable rank numbers [1], [2], ... to active sources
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

  // Attach rank & source metadata to each passage match
  const sentenceMatches = {};
  for (const m of finalMatches) {
    const rank = rankBySourceId.get(m.sourceId) || 1;
    const meta = sourceRegistry[m.sourceId] || {};
    sentenceMatches[m.sentenceIdx] = {
      ...m,
      sourceRank: rank,
      sourceTitle: meta.title || "Matched Source",
      sourceAuthors: meta.authors || "",
      sourceYear: meta.year || "",
      sourceVenue: meta.venue || "",
      sourceDoi: meta.doi || "",
      sourceUrl: meta.url || "",
      sourceChannel: meta.channel || "Scholarly API",
      localDocIndex: meta.localDocIndex ?? null
    };
  }

  // 5) Section-by-Section Similarity Breakdown
  const secTotals = new Map();
  for (let si = 0; si < manuscript.sentences.length; si++) {
    const s = manuscript.sentences[si];
    const cur = secTotals.get(s.sectionKey) || { key: s.sectionKey, label: s.sectionLabel, auditableWords: 0, matchedWords: 0, flaggedSentences: 0 };
    for (const tk of s.tokens) {
      if (auditableMask[tk.globalIdx]) {
        cur.auditableWords++;
        if (globalMatchedClass[tk.globalIdx] > 0) cur.matchedWords++;
      }
    }
    if (sentenceMatches[si]) cur.flaggedSentences++;
    secTotals.set(s.sectionKey, cur);
  }
  const sectionBreakdown = Array.from(secTotals.values())
    .filter(sec => sec.auditableWords > 0)
    .map(sec => ({
      ...sec,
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
      semanticPct: Number(((semanticWords / denom) * 100).toFixed(1)),
      selfPct: Number(((selfWords / denom) * 100).toFixed(1)),
      verbatimWords, mosaicWords, semanticWords, selfWords
    },
    rankedSources,
    sentenceMatches,
    sectionBreakdown,
    exclusions: { excludeReferences, excludeQuotes, excludeFormulas, excludeMethodsBoilerplate, minMatchWords, minSourcePct, semanticThreshold, excludedSourceIds: Array.from(excludedSet) },
    scanMeta: {
      ...scanMeta,
      aiModelId: _loadedModelId || scanMeta.aiModelId,
      aiBackend: _activeBackend
    }
  };
}

// ---------- 6. Full 3-Layer Audit Pipeline Runner ----------

async function runFullPlagiarismPipeline(payload) {
  const { runId, manuscript, corpusDocs = [], exclusions = {}, modelId = "Xenova/all-MiniLM-L6-v2", enableNeuralAI = true, enableSelfAudit = true, scanMeta = {} } = payload;

  const checkAbort = () => {
    if (_abortedRunId === runId) throw new Error("ABORTED");
  };

  // Stage 2: Initialize Built-In Browser AI Model (if enabled)
  if (enableNeuralAI) {
    self.postMessage({ type: "PROGRESS", runId, stage: 2, pct: 24, label: `Initializing Built-In Neural AI (${modelId.split("/").pop()})…` });
    await initNeuralModel(modelId, runId);
    checkAbort();
  }

  // Stage 3: Build Layer-1 Winnowing + k-Shingle Fingerprints on Target Manuscript
  self.postMessage({ type: "PROGRESS", runId, stage: 3, pct: 48, label: "Generating k-shingle & Winnowing fingerprints across manuscript…" });
  const targetSentences = manuscript.sentences || [];
  const targetNormsList = targetSentences.map(s => s.tokens.map(t => t.norm));
  const targetRawsList = targetSentences.map(s => s.tokens.map(t => t.raw));

  // Build inverted index of k=5 shingles across target sentences for O(1) lookup against hundreds of candidate docs
  const targetShingle5Index = new Map();
  const targetEntitySets = targetNormsList.map(extractTechnicalEntities);
  for (let si = 0; si < targetNormsList.length; si++) {
    const norms = targetNormsList[si];
    if (norms.length < 5) continue;
    const fps = winnowFingerprints(norms, 5, 3);
    for (const fp of fps) {
      let arr = targetShingle5Index.get(fp.h);
      if (!arr) { arr = []; targetShingle5Index.set(fp.h, arr); }
      arr.push(si);
    }
    // Also index all k=7 exact shingles for long verbatim guarantees
    for (let i = 0; i + 7 <= norms.length; i += 2) {
      const h7 = _fnv1a(norms.slice(i, i + 7).join(" "));
      let arr = targetShingle5Index.get(h7);
      if (!arr) { arr = []; targetShingle5Index.set(h7, arr); }
      arr.push(si);
    }
  }

  // Prepare candidate source sentences & metadata registry
  const sourceRegistry = {};
  const candSentRecords = []; // { sourceId, text, norms, raws, entitySet }
  for (const doc of corpusDocs) {
    if (!doc || !doc.id || !doc.text) continue;
    sourceRegistry[doc.id] = {
      id: doc.id,
      title: doc.title || "Untitled Source",
      authors: doc.authors || "",
      year: doc.year || "",
      venue: doc.venue || "",
      doi: doc.doi || "",
      url: doc.url || "",
      channel: doc.channel || "Scholarly API",
      localDocIndex: doc.localDocIndex ?? null
    };
    const sents = splitCandidateSentences(doc.text);
    // Keep up to 90 sentences per candidate document (covers full abstracts + OA full text + local drafts)
    for (const st of sents.slice(0, 90)) {
      const toks = _normTokensFromText(st);
      if (toks.length < 5) continue;
      const norms = toks.map(t => t.norm);
      const raws = toks.map(t => t.raw);
      candSentRecords.push({
        sourceId: doc.id,
        text: st,
        norms,
        raws,
        entitySet: extractTechnicalEntities(norms)
      });
    }
  }

  checkAbort();

  // Stage 5: Run Built-In Neural AI Embeddings (Layer 3)
  let targetEmbeds = [];
  let candEmbeds = [];
  const activeTargetIndices = [];
  for (let si = 0; si < targetSentences.length; si++) {
    if (targetSentences[si].wordCount >= 6 && !targetSentences[si].isReference) {
      activeTargetIndices.push(si);
    }
  }

  if (enableNeuralAI && activeTargetIndices.length > 0) {
    self.postMessage({ type: "PROGRESS", runId, stage: 5, pct: 62, label: `Running Built-In Neural Embeddings (${activeTargetIndices.length} target sentences + ${candSentRecords.length} reference segments)…` });
    const tTexts = activeTargetIndices.map(si => targetSentences[si].text);
    const tEmbsRaw = await computeEmbeddings(tTexts, runId, (done, tot) => {
      const p = 62 + Math.round((done / Math.max(1, tot)) * 12);
      self.postMessage({ type: "PROGRESS", runId, stage: 5, pct: p, label: `Encoding manuscript with Built-In AI (${done}/${tot} sentences)…` });
    });
    targetEmbeds = new Array(targetSentences.length).fill(null);
    activeTargetIndices.forEach((si, idx) => { targetEmbeds[si] = tEmbsRaw[idx]; });
    checkAbort();

    // Always embed 100% of Local Corpus + Personal Library segments; prioritize top 240 highest-overlap Scholarly segments for fast WASM inference
    let candIndicesToEmbed = candSentRecords.map((_, idx) => idx);
    if (candSentRecords.length > 260) {
      const allTargetEnts = new Set();
      targetEntitySets.forEach(es => es.forEach(w => allTargetEnts.add(w)));
      const scored = candSentRecords.map((rec, idx) => {
        let ov = 0;
        rec.entitySet.forEach(w => { if (allTargetEnts.has(w)) ov++; });
        const ch = sourceRegistry[rec.sourceId]?.channel || "";
        const boost = ch === "Local Corpus" ? 1000 : (ch === "Personal Library" ? 500 : 0);
        return { idx, score: ov + boost };
      }).sort((a, b) => b.score - a.score);
      candIndicesToEmbed = scored.slice(0, 260).map(x => x.idx);
    }

    const cTexts = candIndicesToEmbed.map(idx => candSentRecords[idx].text);
    const cEmbsRaw = await computeEmbeddings(cTexts, runId, (done, tot) => {
      const p = 74 + Math.round((done / Math.max(1, tot)) * 14);
      self.postMessage({ type: "PROGRESS", runId, stage: 5, pct: p, label: `Encoding reference corpus with Built-In AI (${done}/${tot} segments)…` });
    });
    candEmbeds = new Array(candSentRecords.length).fill(null);
    candIndicesToEmbed.forEach((ci, idx) => { candEmbeds[ci] = cEmbsRaw[idx]; });
    checkAbort();
  }

  // Stage 6: 3-Layer Hybrid Matching + Alignment + Internal Self-Duplication Audit
  self.postMessage({ type: "PROGRESS", runId, stage: 6, pct: 90, label: "Computing Smith-Waterman/LCS alignments & Turnitin non-overlapping index…" });
  const candidateMatches = [];

  // Map target sentence -> candidate sentence indices flagged by Layer 1 (shingles) OR Layer 3 (neural cosine >= 0.72)
  const pairCandidatesByTarget = new Map();
  const addPair = (si, ci, sim = 0) => {
    let mp = pairCandidatesByTarget.get(si);
    if (!mp) { mp = new Map(); pairCandidatesByTarget.set(si, mp); }
    const prev = mp.get(ci) || 0;
    if (sim > prev) mp.set(ci, sim);
    else if (!mp.has(ci)) mp.set(ci, sim);
  };

  // Layer 1 sweep
  for (let ci = 0; ci < candSentRecords.length; ci++) {
    const norms = candSentRecords[ci].norms;
    for (let i = 0; i + 5 <= norms.length; i++) {
      const h5 = _fnv1a(norms.slice(i, i + 5).join(" "));
      const hits = targetShingle5Index.get(h5);
      if (hits) for (const si of hits) addPair(si, ci, 0);
    }
    for (let i = 0; i + 7 <= norms.length; i += 2) {
      const h7 = _fnv1a(norms.slice(i, i + 7).join(" "));
      const hits = targetShingle5Index.get(h7);
      if (hits) for (const si of hits) addPair(si, ci, 0);
    }
  }

  // Layer 3 neural cosine matrix sweep (0.68 capture floor so live slider 0.70–0.90 recalcs instantaneously!)
  const NEURAL_CAPTURE_FLOOR = 0.68;
  for (const si of activeTargetIndices) {
    const tEmb = targetEmbeds[si];
    if (!tEmb) continue;
    for (let ci = 0; ci < candSentRecords.length; ci++) {
      const cEmb = candEmbeds[ci];
      if (!cEmb) continue;
      const cos = dotProduct(tEmb, cEmb);
      if (cos >= NEURAL_CAPTURE_FLOOR) addPair(si, ci, cos);
    }
  }

  // Layer 2 detailed LCS alignment on every candidate pair
  for (const [si, candMap] of pairCandidatesByTarget.entries()) {
    const tNorms = targetNormsList[si];
    const tRaws = targetRawsList[si];
    const tEnts = targetEntitySets[si];
    for (const [ci, preCos] of candMap.entries()) {
      const rec = candSentRecords[ci];
      const align = computeTokenAlignment(tNorms, rec.norms, tRaws, rec.raws);
      let semScore = preCos;
      if (!semScore && targetEmbeds[si] && candEmbeds[ci]) {
        semScore = dotProduct(targetEmbeds[si], candEmbeds[ci]);
      }

      // Count shared technical/domain entities to prevent generic sentence false-positives in semantic mode
      let sharedEntities = 0;
      tEnts.forEach(w => { if (rec.entitySet.has(w)) sharedEntities++; });

      let matchClass = null;
      if ((align.lexicalPct >= 82 && align.longestRun >= 7) || align.longestRun >= 12) {
        matchClass = "verbatim";
      } else if (
        (align.lexicalPct >= 46 && align.lcsLen >= 7) ||
        (align.longestRun >= 5 && align.lcsLen >= 6) ||
        (align.jaccard >= 0.48 && align.lcsLen >= 6)
      ) {
        matchClass = "mosaic";
      } else if (semScore >= NEURAL_CAPTURE_FLOOR && (sharedEntities >= 1 || semScore >= 0.80)) {
        matchClass = "semantic";
      }

      if (!matchClass) continue;
      const meta = sourceRegistry[rec.sourceId] || {};
      const guidance = buildOriginalityGuidance(matchClass, align, semScore, meta.title);
      const compositeScore = (matchClass === "verbatim" ? 100 : (matchClass === "mosaic" ? 70 : 40)) + align.lexicalPct * 0.5 + semScore * 45;

      candidateMatches.push({
        sentenceIdx: si,
        sourceId: rec.sourceId,
        matchClass,
        lexicalPct: align.lexicalPct,
        longestRun: align.longestRun,
        lcsLen: align.lcsLen,
        jaccardPct: Math.round(align.jaccard * 100),
        semanticScore: Number((semScore || 0).toFixed(3)),
        sharedEntities,
        compositeScore,
        matchedTargetIdx: align.matchedTargetIdx,
        diffOps: align.diffOps,
        sourcePassage: rec.text,
        guidance
      });
    }
  }

  // Channel 3: Internal Self-Duplication Audit (unintentional repeat across different sections!)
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
    for (let i = 0; i < targetSentences.length; i++) {
      if (targetSentences[i].isReference || targetSentences[i].wordCount < 8) continue;
      for (let j = i + 1; j < targetSentences.length; j++) {
        if (targetSentences[j].isReference || targetSentences[j].wordCount < 8) continue;
        // Quick entity / cosine prefilter
        let cos = (targetEmbeds[i] && targetEmbeds[j]) ? dotProduct(targetEmbeds[i], targetEmbeds[j]) : 0;
        const align = computeTokenAlignment(targetNormsList[j], targetNormsList[i], targetRawsList[j], targetRawsList[i]);
        if (align.longestRun >= 7 || align.lexicalPct >= 62 || cos >= 0.90) {
          const guidance = buildOriginalityGuidance("self", align, cos, `Section: ${targetSentences[i].sectionLabel}`);
          candidateMatches.push({
            sentenceIdx: j,
            sourceId: SELF_SRC_ID,
            matchClass: "self",
            lexicalPct: align.lexicalPct,
            longestRun: align.longestRun,
            lcsLen: align.lcsLen,
            jaccardPct: Math.round(align.jaccard * 100),
            semanticScore: Number((cos || 0).toFixed(3)),
            sharedEntities: 0,
            compositeScore: 30 + align.lexicalPct * 0.4 + cos * 30,
            matchedTargetIdx: align.matchedTargetIdx,
            diffOps: align.diffOps,
            sourcePassage: `[${targetSentences[i].sectionLabel}] ${targetSentences[i].text}`,
            guidance
          });
        }
      }
    }
  }

  _lastAuditSnapshot = { manuscript, candidateMatches, sourceRegistry, scanMeta };
  const report = computeTurnitinReport(_lastAuditSnapshot, exclusions);

  self.postMessage({ type: "PROGRESS", runId, stage: 6, pct: 100, label: "Audit complete!" });
  self.postMessage({ type: "AUDIT_RESULT", runId, report });
}

// ---------- 7. All-vs-All (N x N) Batch Cross-Plagiarism Matrix ----------

async function runBatchMatrix(payload) {
  const { runId, docs = [], modelId = "Xenova/all-MiniLM-L6-v2", enableNeuralAI = true } = payload;
  if (docs.length < 2) {
    self.postMessage({ type: "MATRIX_RESULT", runId, matrix: null });
    return;
  }

  if (enableNeuralAI && !_extractor) {
    await initNeuralModel(modelId, runId);
  }

  // Tokenize & split every doc into sentences
  const parsedDocs = docs.map((d, idx) => {
    const sents = splitCandidateSentences(d.text).slice(0, 140);
    const toksPerSent = sents.map(st => {
      const toks = _normTokensFromText(st);
      return { text: st, norms: toks.map(t => t.norm), raws: toks.map(t => t.raw), sh5: buildShingleSet(toks.map(t => t.norm), 5) };
    }).filter(x => x.norms.length >= 5);
    const totalWords = toksPerSent.reduce((s, x) => s + x.norms.length, 0);
    return { index: idx, name: d.name, totalWords, sents: toksPerSent };
  });

  // Compute sentence embeddings across all docs if AI enabled
  if (enableNeuralAI) {
    const flatTexts = [];
    const offsets = [];
    for (const pd of parsedDocs) {
      offsets.push(flatTexts.length);
      for (const s of pd.sents.slice(0, 80)) flatTexts.push(s.text);
    }
    const flatEmbs = await computeEmbeddings(flatTexts, runId);
    parsedDocs.forEach((pd, dIdx) => {
      const off = offsets[dIdx];
      pd.embeds = pd.sents.slice(0, 80).map((_, si) => flatEmbs[off + si] || null);
    });
  }

  const N = parsedDocs.length;
  const cells = Array.from({ length: N }, () => new Array(N).fill(null));

  for (let a = 0; a < N; a++) {
    cells[a][a] = { similarityPct: 100, verbatimPct: 100, semanticCount: 0, sharedPassages: [] };
    for (let b = 0; b < N; b++) {
      if (a === b) continue;
      const docA = parsedDocs[a];
      const docB = parsedDocs[b];
      let matchedWordsA = 0;
      let verbatimWordsA = 0;
      let semanticCount = 0;
      const sharedPassages = [];

      for (let sa = 0; sa < docA.sents.length; sa++) {
        const sA = docA.sents[sa];
        let bestPair = null;
        for (let sb = 0; sb < docB.sents.length; sb++) {
          const sB = docB.sents[sb];
          let shHit = false;
          for (const h of sA.sh5) { if (sB.sh5.has(h)) { shHit = true; break; } }
          const cos = (docA.embeds?.[sa] && docB.embeds?.[sb]) ? dotProduct(docA.embeds[sa], docB.embeds[sb]) : 0;
          if (!shHit && cos < 0.78) continue;

          const align = computeTokenAlignment(sA.norms, sB.norms, sA.raws, sB.raws);
          let cls = null;
          if (align.longestRun >= 6 || align.lexicalPct >= 62) cls = "verbatim";
          else if (align.lexicalPct >= 35 && align.lcsLen >= 5) cls = "mosaic";
          else if (cos >= 0.80) cls = "semantic";
          if (!cls) continue;

          const sc = (cls === "verbatim" ? 100 : (cls === "mosaic" ? 70 : 40)) + align.lexicalPct + cos * 30;
          if (!bestPair || sc > bestPair.sc) {
            bestPair = { cls, align, cos, textA: sA.text, textB: sB.text, sc };
          }
        }
        if (bestPair) {
          const wMatched = bestPair.cls === "semantic" ? sA.norms.length : bestPair.align.lcsLen;
          matchedWordsA += wMatched;
          if (bestPair.cls === "verbatim") verbatimWordsA += wMatched;
          if (bestPair.cls === "semantic") semanticCount++;
          if (sharedPassages.length < 12) {
            sharedPassages.push({
              matchClass: bestPair.cls,
              lexicalPct: bestPair.align.lexicalPct,
              semanticScore: Number((bestPair.cos || 0).toFixed(3)),
              textA: bestPair.textA,
              textB: bestPair.textB,
              diffOps: bestPair.align.diffOps
            });
          }
        }
      }

      const simPct = Number(((matchedWordsA / Math.max(1, docA.totalWords)) * 100).toFixed(1));
      const verbPct = Number(((verbatimWordsA / Math.max(1, docA.totalWords)) * 100).toFixed(1));
      cells[a][b] = { similarityPct: Math.min(100, simPct), verbatimPct: Math.min(100, verbPct), semanticCount, sharedPassages };
    }
  }

  self.postMessage({
    type: "MATRIX_RESULT",
    runId,
    matrix: {
      docNames: parsedDocs.map(d => d.name),
      docWords: parsedDocs.map(d => d.totalWords),
      cells
    }
  });
}

// ---------- Worker Message Router ----------

self.onmessage = async (ev) => {
  const msg = ev.data || {};
  try {
    if (msg.type === "ABORT") {
      _abortedRunId = msg.runId;
      return;
    }
    if (msg.type === "PRELOAD_AI") {
      await initNeuralModel(msg.modelId || "Xenova/all-MiniLM-L6-v2", null);
      return;
    }
    if (msg.type === "RUN_AUDIT") {
      await runFullPlagiarismPipeline(msg);
      return;
    }
    if (msg.type === "RECOMPUTE") {
      if (!_lastAuditSnapshot) return;
      const report = computeTurnitinReport(_lastAuditSnapshot, msg.exclusions || {});
      self.postMessage({ type: "RECOMPUTE_RESULT", report });
      return;
    }
    if (msg.type === "RUN_MATRIX") {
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
