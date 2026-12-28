// ============================================================================
// Pro AI Journal Finder — Built-In Browser Neural Semantic Worker (v375)
// 100% Built-In On-Site AI via @huggingface/transformers@3.5.1 (ONNX Runtime Web)
// Supports:
//   - Mode 1 (`SCORE_JOURNALS`): Title + Abstract contrastive semantic matching
//   - Mode 2 (`SCORE_FULL_MANUSCRIPT`): 4-Section weighted embeddings
//     (Title/Abstract, Introduction, Methods, Results/Conclusions) with
//     framing-vs-methods mismatch detection!
//   - Model-Aware Contrastive Z-Score Calibration: neutralizes bge-small-en-v1.5
//     anisotropic cosine inflation so Strong Matches (>=75%) highlight only the
//     true upper-tail top ~10-30 journals!
// ============================================================================

const TRANSFORMERS_CDN = "https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.5.1/dist/transformers.min.js";

let _transformersMod = null;
let _extractor = null;
let _loadedModelId = null;
let _activeBackend = "not_loaded"; // "webgpu" | "wasm" | "vector_fallback"
const _journalEmbeddingCache = new Map(); // `${backend}:${modelId}:${journalId}` -> Float32Array

const STOP = new Set([
  "the", "and", "for", "that", "this", "with", "from", "are", "was", "were", "have", "has",
  "not", "but", "can", "all", "one", "our", "into", "over", "also", "more", "than", "such",
  "which", "where", "when", "while", "between", "through", "using", "used", "based", "within"
]);

async function initModel(modelId = "Xenova/all-MiniLM-L6-v2") {
  if (_extractor && _loadedModelId === modelId) {
    self.postMessage({
      type: "AI_STATUS",
      status: "ready",
      modelId,
      backend: _activeBackend,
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
    progress: 10,
    message: `Initializing Built-In Neural AI (${modelId.split("/").pop()})…`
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

    const fileProg = new Map();
    const onProgress = (info) => {
      if (info && info.file) {
        if (info.status === "done") fileProg.set(info.file, 100);
        else if (typeof info.progress === "number") fileProg.set(info.file, info.progress);
      }
      let pct = 20;
      if (fileProg.size > 0) {
        let sum = 0;
        fileProg.forEach(v => { sum += v; });
        pct = Math.round(sum / fileProg.size);
      }
      self.postMessage({
        type: "AI_STATUS",
        status: "loading",
        modelId,
        backend: "downloading",
        progress: Math.min(98, Math.max(12, pct)),
        message: `Loading ${modelId.split("/").pop()} (${Math.min(99, pct)}%)…`
      });
    };

    let device = "wasm";
    if (typeof self.navigator !== "undefined" && self.navigator.gpu) {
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
    self.postMessage({
      type: "AI_STATUS",
      status: "ready",
      modelId,
      backend: _activeBackend,
      progress: 100,
      message: `Built-In Neural AI: Ready (${_activeBackend.toUpperCase()} / Cached)`
    });
    return { ok: true, backend: _activeBackend };
  } catch (err) {
    _extractor = null;
    _activeBackend = "vector_fallback";
    self.postMessage({
      type: "AI_STATUS",
      status: "fallback",
      modelId,
      backend: "vector_fallback",
      progress: 100,
      message: `Built-In AI: Offline Semantic Vector Mode (${err?.message?.slice(0, 45) || "Fallback"})`
    });
    return { ok: false, backend: "vector_fallback" };
  }
}

function _fallbackEmbed(text) {
  const DIM = 384;
  const vec = new Float32Array(DIM);
  const words = String(text || "").toLowerCase().replace(/[^a-z0-9\s-]/g, " ").split(/\s+/).filter(w => w.length >= 2 && !STOP.has(w));
  for (const w of words) {
    let h = 2166136261;
    for (let i = 0; i < w.length; i++) { h ^= w.charCodeAt(i); h = Math.imul(h, 16777619); }
    vec[(h >>> 0) % DIM] += 1.0;
    for (let i = 0; i + 3 <= w.length; i++) {
      const g = w.slice(i, i + 3);
      let hg = 2166136261;
      for (let k = 0; k < 3; k++) { hg ^= g.charCodeAt(k); hg = Math.imul(hg, 16777619); }
      vec[(hg >>> 0) % DIM] += 0.35;
    }
  }
  let n = 0;
  for (let i = 0; i < DIM; i++) n += vec[i] * vec[i];
  n = Math.sqrt(n) || 1;
  for (let i = 0; i < DIM; i++) vec[i] /= n;
  return vec;
}

async function embedBatch(texts, onProg) {
  if (!texts.length) return [];
  if (!_extractor) {
    return texts.map(_fallbackEmbed);
  }
  const out = new Array(texts.length);
  const bs = _activeBackend === "webgpu" ? 16 : 8;
  for (let i = 0; i < texts.length; i += bs) {
    const batch = texts.slice(i, i + bs).map(t => String(t || "").slice(0, 620));
    const tensor = await _extractor(batch, { pooling: "mean", normalize: true });
    const dim = tensor.dims[tensor.dims.length - 1];
    const data = tensor.data;
    for (let j = 0; j < batch.length; j++) {
      out[i + j] = data.slice(j * dim, (j + 1) * dim);
    }
    if (onProg) onProg(Math.min(texts.length, i + batch.length), texts.length);
  }
  return out;
}

function dot(a, b) {
  if (!a || !b || a.length !== b.length) return 0;
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
}

/**
 * Outlier-Resistant Contrastive Z-Score + Model-Aware Cosine Calibration:
 * Neutralizes bge-small-en-v1.5 anisotropic cone (background mean ~0.58-0.63)
 * and uses trimmed mean/std (excluding top-3 extreme lexical outliers) on the
 * top-140 pre-selected candidate pool so:
 *   - Bottom of top-140 / off-topic candidates -> 14..46%
 *   - Moderate candidates (z = 0..+1.1) -> 52..72%
 *   - True top-tier semantic matches (z >= +1.25 & above model floor) -> 76..97%
 */
function calibrateContrastiveCosines(rawList, modelId, backend) {
  const n = rawList.length;
  if (!n) return { mean: 0, std: 0.05, calibrated: [] };
  // Trimmed mean/std excluding top 3 & bottom 3 outliers so a single lexical outlier never squashes top-15 z-scores
  const sorted = [...rawList].sort((a, b) => a - b);
  const trim = n >= 20 ? 3 : 0;
  const core = sorted.slice(trim, n - trim);
  let sum = 0;
  for (let i = 0; i < core.length; i++) sum += core[i];
  const mean = sum / Math.max(1, core.length);
  let varSum = 0;
  for (let i = 0; i < core.length; i++) {
    const d = core[i] - mean;
    varSum += d * d;
  }
  const std = Math.max(0.028, Math.sqrt(varSum / Math.max(1, core.length)));
  const isBge = String(modelId || "").toLowerCase().includes("bge") && backend !== "vector_fallback";
  const floorCos = backend === "vector_fallback" ? 0.14 : (isBge ? 0.54 : 0.24);
  const ceilCos = backend === "vector_fallback" ? 0.62 : (isBge ? 0.80 : 0.68);

  const calibrated = rawList.map(c => {
    const z = (c - mean) / std;
    // Top-140 pool median is ~52%; +1.0 sigma -> 70%, +1.5 sigma -> 79%, +2.2 sigma -> 92%
    const zScorePct = 52 + 18.0 * z;
    // Absolute model-calibrated anchor
    const absPct = ((c - floorCos) / Math.max(0.12, ceilCos - floorCos)) * 84 + 12;
    const fused = 0.60 * zScorePct + 0.40 * absPct;
    return Math.max(10, Math.min(97, Math.round(fused)));
  });

  return { mean: Number(mean.toFixed(4)), std: Number(std.toFixed(4)), calibrated };
}

async function ensureCandidateEmbeddings(candidates, modelId, runId) {
  const toEmbed = [];
  const toEmbedMeta = [];
  for (const c of candidates) {
    const key = `${_activeBackend}:${modelId}:${c.id}`;
    if (!_journalEmbeddingCache.has(key)) {
      toEmbed.push(c.profileText);
      toEmbedMeta.push({ id: c.id, key });
    }
  }
  if (toEmbed.length > 0) {
    const vecs = await embedBatch(toEmbed, (done, tot) => {
      self.postMessage({
        type: "PROGRESS",
        runId,
        pct: Math.round((done / Math.max(1, tot)) * 100),
        label: `Built-In Neural AI encoding ${done}/${tot} candidate journal profiles…`
      });
    });
    toEmbedMeta.forEach((m, idx) => _journalEmbeddingCache.set(m.key, vecs[idx]));
  }
}

self.onmessage = async (ev) => {
  const msg = ev.data || {};
  try {
    if (msg.type === "PRELOAD_AI") {
      await initModel(msg.modelId || "Xenova/all-MiniLM-L6-v2");
      return;
    }

    if (msg.type === "SCORE_JOURNALS") {
      const { runId, modelId = "Xenova/all-MiniLM-L6-v2", manuscriptText = "", candidates = [] } = msg;
      await initModel(modelId);
      const [msVec] = await embedBatch([manuscriptText]);
      await ensureCandidateEmbeddings(candidates, modelId, runId);

      const rawCosList = candidates.map(c => {
        const jVec = _journalEmbeddingCache.get(`${_activeBackend}:${modelId}:${c.id}`);
        return jVec ? dot(msVec, jVec) : 0;
      });
      const { mean, std, calibrated } = calibrateContrastiveCosines(rawCosList, modelId, _activeBackend);

      const scoresById = {};
      candidates.forEach((c, idx) => {
        const rawCos = rawCosList[idx];
        const zScore = Number(((rawCos - mean) / std).toFixed(2));
        scoresById[c.id] = {
          rawCosine: Number(rawCos.toFixed(4)),
          zScore,
          semanticPct: calibrated[idx],
          sectionScores: null,
          framingMismatch: false
        };
      });

      self.postMessage({
        type: "SCORE_RESULT",
        runId,
        mode: "quick",
        backend: _activeBackend,
        modelId,
        calibration: { mean, std },
        scoresById
      });
      return;
    }

    if (msg.type === "SCORE_FULL_MANUSCRIPT") {
      const { runId, modelId = "Xenova/all-MiniLM-L6-v2", sections = {}, candidates = [] } = msg;
      await initModel(modelId);

      const secSpec = [
        { key: "titleAbstract", weight: 0.40, text: String(sections.titleAbstract || "").trim() },
        { key: "introduction", weight: 0.18, text: String(sections.introduction || "").trim() },
        { key: "methods", weight: 0.20, text: String(sections.methods || "").trim() },
        { key: "resultsConclusions", weight: 0.22, text: String(sections.resultsConclusions || "").trim() }
      ].filter(s => s.text.length >= 25);

      if (!secSpec.length) {
        secSpec.push({ key: "titleAbstract", weight: 1.0, text: String(sections.fallback || "").slice(0, 620) });
      }

      self.postMessage({
        type: "PROGRESS",
        runId,
        pct: 15,
        label: `Built-In Neural AI embedding ${secSpec.length} full-manuscript sections…`
      });

      const secVecs = await embedBatch(secSpec.map(s => s.text));
      await ensureCandidateEmbeddings(candidates, modelId, runId);

      // Compute contrastive calibrated scores per section independently
      const calBySec = {};
      const rawBySec = {};
      let primaryMean = 0, primaryStd = 0.05;

      secSpec.forEach((s, si) => {
        const sVec = secVecs[si];
        const raws = candidates.map(c => {
          const jVec = _journalEmbeddingCache.get(`${_activeBackend}:${modelId}:${c.id}`);
          return jVec ? dot(sVec, jVec) : 0;
        });
        const cal = calibrateContrastiveCosines(raws, modelId, _activeBackend);
        rawBySec[s.key] = raws;
        calBySec[s.key] = cal.calibrated;
        if (si === 0) { primaryMean = cal.mean; primaryStd = cal.std; }
      });

      const totalW = secSpec.reduce((acc, s) => acc + s.weight, 0) || 1;
      const scoresById = {};
      candidates.forEach((c, idx) => {
        let weightedPct = 0;
        let weightedCos = 0;
        const sectionScores = {};
        secSpec.forEach(s => {
          const p = calBySec[s.key][idx];
          const rc = rawBySec[s.key][idx];
          sectionScores[s.key] = p;
          weightedPct += p * (s.weight / totalW);
          weightedCos += rc * (s.weight / totalW);
        });

        // Detect hidden framing vs. execution mismatch (e.g. broad abstract vs narrow technical methods)
        const taScore = sectionScores.titleAbstract ?? weightedPct;
        const bodyScores = [sectionScores.methods, sectionScores.resultsConclusions].filter(v => typeof v === "number");
        const bodyAvg = bodyScores.length ? bodyScores.reduce((a, b) => a + b, 0) / bodyScores.length : taScore;
        const framingGap = Math.round(taScore - bodyAvg);

        scoresById[c.id] = {
          rawCosine: Number(weightedCos.toFixed(4)),
          zScore: Number((((rawBySec[secSpec[0].key]?.[idx] ?? weightedCos) - primaryMean) / primaryStd).toFixed(2)),
          semanticPct: Math.max(10, Math.min(97, Math.round(weightedPct))),
          sectionScores,
          framingGap,
          framingMismatch: framingGap >= 18
        };
      });

      self.postMessage({
        type: "SCORE_RESULT",
        runId,
        mode: "full",
        backend: _activeBackend,
        modelId,
        calibration: { mean: primaryMean, std: primaryStd, sectionsEmbedded: secSpec.map(s => s.key) },
        scoresById
      });
    }
  } catch (err) {
    self.postMessage({
      type: "ERROR",
      runId: msg.runId,
      error: err?.message || String(err)
    });
  }
};
