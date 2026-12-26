// ============================================================================
// Pro AI Journal Finder — Built-In Browser Neural Semantic Matcher Worker (v370)
// 100% Built-In On-Site AI via @huggingface/transformers@3.5.1 (ONNX Runtime Web)
// Shares local Browser CacheStorage with Plagiarism Check — ZERO External LLM Keys!
// Automatic WebGPU acceleration with crossOriginIsolated-safe WASM fallback.
// ============================================================================

const TRANSFORMERS_CDN = "https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.5.1/dist/transformers.min.js";

let _transformersMod = null;
let _extractor = null;
let _loadedModelId = null;
let _activeBackend = "not_loaded"; // "webgpu" | "wasm" | "vector_fallback"
const _journalEmbeddingCache = new Map(); // `${modelId}::${journalId}` -> Float32Array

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
      // GitHub Pages has crossOriginIsolated === false -> single-thread WASM avoids SharedArrayBuffer errors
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
    const batch = texts.slice(i, i + bs).map(t => String(t || "").slice(0, 512));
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

      // 1. Embed manuscript (Title + Abstract)
      const [msVec] = await embedBatch([manuscriptText]);

      // 2. Embed only uncached candidate journal profiles (subsequent runs are near-instant!)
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

      // 3. Compute calibrated neural semantic cosine score (0–100) per candidate
      const scoresById = {};
      for (const c of candidates) {
        const key = `${_activeBackend}:${modelId}:${c.id}`;
        const jVec = _journalEmbeddingCache.get(key);
        const rawCos = jVec ? dot(msVec, jVec) : 0;
        // Map typical scientific encoder cosine [0.22 .. 0.78] smoothly into [18 .. 98]
        const calibrated = Math.max(12, Math.min(98, Math.round(((rawCos - 0.16) / 0.62) * 86 + 12)));
        scoresById[c.id] = {
          rawCosine: Number(rawCos.toFixed(4)),
          semanticPct: calibrated
        };
      }

      self.postMessage({
        type: "SCORE_RESULT",
        runId,
        backend: _activeBackend,
        modelId,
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
