// ============================================================================
// Pro Compare 2 Files Studio — Precision Hierarchical Web Worker Engine (v379)
// Mode A Upgrades:
//   - 3-Pass Section-Scoped Adaptive Paragraph Pairing:
//       Pass 0: User Manual Pair Overrides (Compare as Same Paragraph)
//       Pass 1: Exact & High-Similarity Anchors (>= 0.65)
//       Pass 2: Gap Pairing via 4-Factor Composite Rewrite Similarity
//               (0.35 Content-Word Overlap + 0.25 Char/Word N-Gram +
//                0.25 Shared Anchor Phrases & Scientific Entities + 0.15 Gap Position/Len)
//               + Structural 1-to-1 Same-Section Rule (Abstract / single-para gaps)
//       Pass 3: 1-to-2 Paragraph Split & 2-to-1 Paragraph Merge Grouping
//   - Hierarchical Intra-Paragraph Diff:
//       Level 1: Scientific-Abbreviation-Aware Sentence Alignment (DP)
//       Level 2: Scientific-Safe Word/Phrase Diff + Semantic Coalescing
//                (keeps shared anchor phrases & scientific terms unhighlighted!)
//   - True Moved-Block Detection + Numerical/Unit/Citation/Table Audit
// 100% Client-Side · Zero External APIs
// ============================================================================

"use strict";

// ---------- 1. Scientific-Safe Tokenizers, Stopwords & Normalization ----------

const SCI_UNITS = "(?:meV/f\\.u\\.|meV/atom|eV/atom|states/eV|µC/cm²|μC/cm2|mA/cm²|mA/cm2|mAh/g|mS/cm|kJ/mol|kcal/mol|g/cm³|g/cm3|Wh/kg|S/cm|MV/cm|kV/cm|eV/Å|eV·Å|V/Å|V/nm|V/m|pC/m|cm⁻¹|cm-1|wt%|at%|meV|keV|MeV|GeV|eV|GPa|MPa|kPa|kbar|mbar|atm|THz|GHz|MHz|kHz|Hz|Bohr|Å²|Å³|Å|nm|µm|μm|mm|cm|pm|a0|µB|μB|°C|hours?|hrs?|days?|cycles?|ps|fs|ns|ms|Pa|K|%)";

const SCI_WORD_TOKEN_RE = new RegExp(
  [
    "\\$\\$[^$]+\\$\\$",                                               // Display math
    "\\$[^$\\n]{1,120}\\$",                                            // Inline LaTeX math
    "\\\\cite[a-z]*\\*?\\{[^}]+\\}",                                   // LaTeX \cite{...}
    "\\[[0-9,\\-–\\s]+\\]",                                            // Numeric citation [12], [3-5]
    "(?:Fig(?:ure)?\\.?|Table|Eq(?:uation)?\\.?|Section|Ref\\.?)\\s*\\(?S?\\d+[a-z]?\\)?",
    `[+±≈~<>−-]?\\d+(?:[.,]\\d+)?(?:\\s*[×x]\\s*10\\^?[-+]?\\d+|e[-+]?\\d+)?(?:\\s*${SCI_UNITS})?`,
    "[A-Z][a-z]?(?:\\d+(?:\\.\\d+)?[A-Z][a-z]?)+(?:\\d+(?:\\.\\d+)?)?", // Chemical formulas (Bi0.5Na0.5TiO3, MoS2)
    "[−-]?[A-Za-z\\u0370-\\u03FF][A-Za-z0-9_\\u0370-\\u03FF']*(?:_[A-Za-z0-9\\u0370-\\u03FF]+)?(?:[-'’·/][A-Za-z0-9\\u0370-\\u03FF]+)*", // Scientific words, Greek Γ/K/−K, E_z, Ω_z
    "\\s+",
    "[^\\sA-Za-z0-9_\\u0370-\\u03FF]"
  ].join("|"),
  "g"
);

const NUM_UNIT_RE = new RegExp(
  `([+±≈~<>−-]?\\d+(?:\\.\\d+)?(?:\\s*[×x]\\s*10\\^?[-+]?\\d+|e[-+]?\\d+)?)(\\s*${SCI_UNITS})?`,
  "g"
);

const CITATION_RE = /\\cite[a-z]*\*?\{([^}]+)\}|\[(\d+(?:\s*[-–,]\s*\d+)*)\]/g;

const STOPWORDS = new Set([
  "a", "an", "the", "of", "in", "on", "at", "to", "for", "from", "by", "with", "as", "is", "are",
  "was", "were", "be", "been", "being", "have", "has", "had", "do", "does", "did", "can", "could",
  "may", "might", "will", "would", "shall", "should", "must", "and", "or", "but", "yet", "nor",
  "so", "if", "then", "than", "that", "this", "these", "those", "it", "its", "they", "their",
  "them", "we", "our", "us", "which", "who", "whom", "whose", "where", "when", "while", "both",
  "each", "all", "any", "some", "no", "not", "only", "also", "such", "into", "onto", "upon",
  "over", "under", "through", "between", "among", "within", "without", "across", "about", "after",
  "before", "during", "since", "because", "however", "therefore", "thus", "hence", "moreover",
  "furthermore", "additionally", "still", "very", "more", "most", "much", "many", "well"
]);

const TINY_GLUE_WORDS = new Set([
  "a", "an", "the", "of", "in", "on", "at", "to", "for", "by", "as", "is", "be", "or", "and", "it", "its", "that", "this", "from", "with"
]);

function normalizeForComparison(str, opts) {
  let s = String(str || "");
  if (opts.ignoreCase) s = s.toLowerCase();
  if (opts.ignoreWhitespace) s = s.replace(/\s+/g, " ").trim();
  if (opts.ignorePunctuation) s = s.replace(/[.,;:!?'"“”‘’()[\]{}—–\-]/g, "");
  return s;
}

function _lightStem(w) {
  let s = String(w || "").toLowerCase();
  if (s.length <= 4) return s;
  if (s.endsWith("ies") && s.length > 5) return s.slice(0, -3) + "y";
  if (s.endsWith("ings") && s.length > 6) return s.slice(0, -4);
  if (s.endsWith("ing") && s.length > 5) return s.slice(0, -3);
  if (s.endsWith("ics") && s.length > 5) return s.slice(0, -1); // spintronics -> spintronic
  if (s.endsWith("ism") && s.length > 5) return s.slice(0, -3); // magnetism -> magnet
  if (s.endsWith("ic") && s.length > 5) return s.slice(0, -2);  // magnetic -> magnet
  if (s.endsWith("ed") && s.length > 5) return s.slice(0, -2);
  if (s.endsWith("es") && s.length > 5) return s.slice(0, -2);
  if (s.endsWith("s") && !s.endsWith("ss") && s.length > 4) return s.slice(0, -1);
  return s;
}

function _extractContentTokens(text) {
  const words = String(text || "").toLowerCase().match(/[a-z0-9\u0370-\u03FF]+(?:[_-][a-z0-9\u0370-\u03FF]+)*/g) || [];
  const out = [];
  for (const w of words) {
    if (STOPWORDS.has(w)) continue;
    if (w.length === 1 && !/[\u0370-\u03FFk]/i.test(w)) continue;
    out.push(_lightStem(w));
  }
  return out;
}

function _extractScientificEntities(text) {
  const s = String(text || "");
  const entities = new Set();
  // Chemical formulas & mixed-case compounds (MoSSe, MoS2, Bi0.5Na0.5TiO3, WSe2)
  (s.match(/\b[A-Z][a-z]?(?:[A-Z0-9][a-z0-9.]*){1,8}\b/g) || []).forEach(e => {
    if (!STOPWORDS.has(e.toLowerCase()) && /[A-Z].*[A-Z0-9]|[0-9]/.test(e)) entities.add(e.toLowerCase());
  });
  // Greek / Math symbols & subscripted vars (Γ, K, −K, E_z, Ez, Ω_z, NFE, DFT, SOC, AIMD)
  (s.match(/[−-]?[\u0370-\u03FF](?:_[A-Za-z0-9]+)?|\b[A-Z]_[A-Za-z0-9]+\b|\b[A-Z]{2,6}\b|\bE_?z\b|\b[−-]?K'?\b/g) || []).forEach(e => {
    entities.add(e.replace(/_/g, "").toLowerCase());
  });
  // Numbers with units
  NUM_UNIT_RE.lastIndex = 0;
  let m;
  while ((m = NUM_UNIT_RE.exec(s)) !== null) {
    if (m[2] && m[2].trim()) entities.add(m[0].replace(/\s+/g, "").toLowerCase());
  }
  return entities;
}

function _longestCommonPhraseWords(textA, textB) {
  const wA = String(textA || "").toLowerCase().match(/[a-z0-9\u0370-\u03FF]+/g) || [];
  const wB = String(textB || "").toLowerCase().match(/[a-z0-9\u0370-\u03FF]+/g) || [];
  if (!wA.length || !wB.length) return 0;
  const posB = new Map();
  wB.forEach((w, idx) => {
    if (!posB.has(w)) posB.set(w, []);
    posB.get(w).push(idx);
  });
  let best = 0;
  let totalAnchorWords = 0;
  for (let i = 0; i < wA.length; i++) {
    const hits = posB.get(wA[i]);
    if (!hits) continue;
    for (const j of hits) {
      let k = 0;
      while (i + k < wA.length && j + k < wB.length && wA[i + k] === wB[j + k]) k++;
      if (k > best) best = k;
      if (k >= 4) {
        totalAnchorWords += k;
        i += k - 1;
        break;
      }
    }
  }
  return { longest: best, anchorBonus: Math.min(1.0, (best >= 3 ? best / 7.5 : 0) + (totalAnchorWords / Math.max(12, Math.min(wA.length, wB.length))) * 0.45) };
}

function _diceSet(setA, setB) {
  if (!setA.size && !setB.size) return 1;
  if (!setA.size || !setB.size) return 0;
  let inter = 0;
  for (const x of setA) if (setB.has(x)) inter++;
  return (2 * inter) / (setA.size + setB.size);
}

function _char4Grams(text) {
  const s = String(text || "").toLowerCase().replace(/\s+/g, " ").trim();
  const set = new Set();
  for (let i = 0; i + 4 <= s.length; i++) set.add(s.slice(i, i + 4));
  return set;
}

function _word2Grams(text) {
  const words = String(text || "").toLowerCase().match(/[a-z0-9\u0370-\u03FF]+/g) || [];
  const set = new Set();
  for (let i = 0; i + 1 < words.length; i++) set.add(`${words[i]} ${words[i + 1]}`);
  return set;
}

function _contentOverlapScore(textA, textB) {
  const tA = _extractContentTokens(textA);
  const tB = _extractContentTokens(textB);
  if (!tA.length || !tB.length) return { score: 0, sharedCount: 0 };
  const fA = new Map(), fB = new Map();
  tA.forEach(w => fA.set(w, (fA.get(w) || 0) + 1));
  tB.forEach(w => fB.set(w, (fB.get(w) || 0) + 1));
  let dot = 0, nA = 0, nB = 0, interUnique = 0;
  for (const [w, c] of fA.entries()) {
    // Give longer / rarer scientific terms stronger weight
    const idf = w.length >= 6 ? 1.5 : 1.0;
    const va = c * idf;
    nA += va * va;
    if (fB.has(w)) {
      interUnique++;
      dot += va * (fB.get(w) * idf);
    }
  }
  for (const [w, c] of fB.entries()) {
    const idf = w.length >= 6 ? 1.5 : 1.0;
    const vb = c * idf;
    nB += vb * vb;
  }
  const cos = dot / (Math.sqrt(nA) * Math.sqrt(nB) || 1);
  const jacc = interUnique / Math.max(1, fA.size + fB.size - interUnique);
  return { score: 0.65 * cos + 0.35 * jacc, sharedCount: interUnique };
}

/**
 * 4-Factor Composite Rewrite Similarity Score (0.0 – 1.0):
 *   0.35 Content-word overlap (weighted cosine + Jaccard, stopword-filtered + stemmed)
 *   0.25 Character 4-gram + Word 2-gram Dice
 *   0.25 Shared anchor phrases (>=3 words) + Scientific entities (MoSSe, Γ, K, Ez, units)
 *   0.15 Relative position & length plausibility within gap
 */
function compositeRewriteSimilarity(blkA, blkB, posMeta = null, opts = {}) {
  if ((blkA.type === "table") !== (blkB.type === "table")) return { score: 0, sharedCount: 0 };
  const nA = normalizeForComparison(blkA.text, opts);
  const nB = normalizeForComparison(blkB.text, opts);
  if (!nA && !nB) return { score: 1.0, sharedCount: 1 };
  if (nA === nB) return { score: 1.0, sharedCount: Math.max(1, blkA.wordCount || 1) };

  if (blkA.type === "table" && blkB.type === "table") {
    const s = 0.55 * _diceSet(_word2Grams(blkA.text), _word2Grams(blkB.text)) + 0.45 * _contentOverlapScore(blkA.text, blkB.text).score;
    return { score: s, sharedCount: 4 };
  }

  // 1) Content-word overlap (0.35)
  const cw = _contentOverlapScore(blkA.text, blkB.text);
  // 2) Char 4-gram + Word 2-gram Dice (0.25)
  const ngramSim = 0.5 * _diceSet(_word2Grams(blkA.text), _word2Grams(blkB.text)) +
    0.5 * _diceSet(_char4Grams(blkA.text), _char4Grams(blkB.text));
  // 3) Shared anchor phrases + scientific entities (0.25)
  const phraseInfo = _longestCommonPhraseWords(blkA.text, blkB.text);
  const entA = _extractScientificEntities(blkA.text);
  const entB = _extractScientificEntities(blkB.text);
  const entSim = (entA.size && entB.size) ? _diceSet(entA, entB) : cw.score;
  const anchorEntitySim = Math.min(1.0, 0.55 * phraseInfo.anchorBonus + 0.45 * entSim);
  // 4) Relative position & length plausibility (0.15)
  let posLenSim = 0.5;
  if (posMeta) {
    const relA = posMeta.lenA > 1 ? posMeta.idxA / (posMeta.lenA - 1) : 0.5;
    const relB = posMeta.lenB > 1 ? posMeta.idxB / (posMeta.lenB - 1) : 0.5;
    const posSim = Math.max(0, 1 - Math.abs(relA - relB));
    const wA = Math.max(1, blkA.wordCount || _countWords(blkA.text));
    const wB = Math.max(1, blkB.wordCount || _countWords(blkB.text));
    const lenSim = Math.min(wA, wB) / Math.max(wA, wB);
    posLenSim = 0.6 * posSim + 0.4 * lenSim;
  }

  let score = 0.35 * cw.score + 0.25 * ngramSim + 0.25 * anchorEntitySim + 0.15 * posLenSim;
  if (blkA.type === "heading" && blkB.type === "heading" && cw.score >= 0.4) {
    score = Math.min(0.99, score + 0.15);
  }
  // Never inflate completely unrelated blocks solely from position
  if (cw.sharedCount === 0 && ngramSim < 0.08 && phraseInfo.longest < 3) {
    score = Math.min(0.09, score);
  }
  return { score: Math.min(1.0, Math.max(0, score)), sharedCount: cw.sharedCount, longestPhrase: phraseInfo.longest };
}

// ---------- 2. Scientific Sentence Splitter & Hierarchical Intra-Paragraph Diff ----------

const ABBREV_PROTECT_RE = /\b(Fig|Figs|Eq|Eqs|Ref|Refs|Sec|Tab|No|Dr|Prof|vs|approx|ca|al|e\.g|i\.e|f\.u)\./gi;

function splitScientificSentences(text) {
  const s = String(text || "");
  if (!s.trim()) return [];
  // Protect scientific abbreviations, "et al.", decimal numbers, and unit dots ("f.u.")
  let prot = s
    .replace(/\bet\s+al\./gi, (m) => m.replace(".", "__DOT__"))
    .replace(ABBREV_PROTECT_RE, "$1__DOT__")
    .replace(/(\d)\.(\d)/g, "$1__DOT__$2")
    .replace(/([A-Z])\.([A-Z])\./g, "$1__DOT__$2__DOT__");

  const raw = prot.match(/[^.!?]+[.!?]+(?:\s+|$)|[^.!?]+$/g) || [prot];
  return raw.map(x => x.replace(/__DOT__/g, ".")).filter(x => x.length > 0);
}

function tokenizeGranular(text, granularity) {
  const s = String(text || "");
  if (!s) return [];
  if (granularity === "char") return Array.from(s);
  if (granularity === "sentence") return splitScientificSentences(s);
  return s.match(SCI_WORD_TOKEN_RE) || [s];
}

function tokenCompareKey(tok, opts) {
  if (/^\s+$/.test(tok)) return opts.ignoreWhitespace ? " " : tok;
  let k = tok;
  if (opts.ignoreCase) k = k.toLowerCase();
  if (opts.ignoreWhitespace) k = k.replace(/\s+/g, " ");
  if (opts.ignorePunctuation && /^[^\w$\u0370-\u03FF]+$/.test(k)) return "";
  return k;
}

function _lcsDiff(a, b, ka, kb) {
  const n = ka.length, m = kb.length;
  const dp = new Int32Array((n + 1) * (m + 1));
  const stride = m + 1;
  for (let i = n - 1; i >= 0; i--) {
    const rowOff = i * stride;
    const nextOff = (i + 1) * stride;
    const kai = ka[i];
    for (let j = m - 1; j >= 0; j--) {
      if (kai === kb[j]) dp[rowOff + j] = dp[nextOff + j + 1] + 1;
      else dp[rowOff + j] = dp[nextOff + j] >= dp[rowOff + j + 1] ? dp[nextOff + j] : dp[rowOff + j + 1];
    }
  }
  const ops = [];
  let i = 0, j = 0;
  while (i < n && j < m) {
    if (ka[i] === kb[j]) { ops.push({ op: "equal", text: b[j] }); i++; j++; }
    else if (dp[(i + 1) * stride + j] >= dp[i * stride + j + 1]) { ops.push({ op: "delete", text: a[i++] }); }
    else { ops.push({ op: "insert", text: b[j++] }); }
  }
  while (i < n) ops.push({ op: "delete", text: a[i++] });
  while (j < m) ops.push({ op: "insert", text: b[j++] });
  return ops;
}

function _anchorDiff(a, b, ka, kb) {
  const posA = new Map(), posB = new Map();
  ka.forEach((k, idx) => { if (k.trim().length >= 3) posA.set(k, posA.has(k) ? -1 : idx); });
  kb.forEach((k, idx) => { if (k.trim().length >= 3) posB.set(k, posB.has(k) ? -1 : idx); });
  const anchors = [];
  for (const [k, ia] of posA.entries()) {
    if (ia >= 0 && posB.get(k) >= 0) anchors.push([ia, posB.get(k)]);
  }
  anchors.sort((x, y) => x[0] - y[0]);
  const lis = [];
  const prev = new Int32Array(anchors.length).fill(-1);
  const tails = [];
  for (let i = 0; i < anchors.length; i++) {
    const val = anchors[i][1];
    let lo = 0, hi = tails.length;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (anchors[tails[mid]][1] < val) lo = mid + 1; else hi = mid; }
    if (lo > 0) prev[i] = tails[lo - 1];
    tails[lo] = i;
  }
  let cur = tails.length ? tails[tails.length - 1] : -1;
  while (cur >= 0) { lis.push(anchors[cur]); cur = prev[cur]; }
  lis.reverse();

  const ops = [];
  let ia = 0, ib = 0;
  for (const [aa, ab] of lis) {
    const sa = a.slice(ia, aa), sb = b.slice(ib, ab);
    const ska = ka.slice(ia, aa), skb = kb.slice(ib, ab);
    if (sa.length && sb.length && sa.length * sb.length <= 250000) ops.push(..._lcsDiff(sa, sb, ska, skb));
    else { if (sa.length) ops.push({ op: "delete", text: sa.join("") }); if (sb.length) ops.push({ op: "insert", text: sb.join("") }); }
    ops.push({ op: "equal", text: b[ab] });
    ia = aa + 1; ib = ab + 1;
  }
  const ra = a.slice(ia), rb = b.slice(ib);
  const rka = ka.slice(ia), rkb = kb.slice(ib);
  if (ra.length && rb.length && ra.length * rb.length <= 250000) ops.push(..._lcsDiff(ra, rb, rka, rkb));
  else { if (ra.length) ops.push({ op: "delete", text: ra.join("") }); if (rb.length) ops.push({ op: "insert", text: rb.join("") }); }
  return ops;
}

function _isTinyCoincidentalEqual(text) {
  const t = String(text || "").trim();
  if (!t) return true;
  if (t.length <= 2 && /^[^\u0370-\u03FF0-9A-Z]+$/.test(t)) return true; // punctuation or tiny lowercase glue
  const words = t.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 1 && TINY_GLUE_WORDS.has(words[0])) return true;
  return false;
}

function _semanticCleanupOps(ops, opts) {
  // Pass 1: merge identical adjacent ops
  let merged = [];
  for (const o of ops) {
    if (!o.text) continue;
    if (merged.length && merged[merged.length - 1].op === o.op) merged[merged.length - 1].text += o.text;
    else merged.push({ op: o.op, text: o.text });
  }

  // Pass 2: absorb tiny coincidental single-stopword/punctuation matches strictly sandwiched between edits on BOTH sides
  // Never absorbs >=2 word anchors or scientific entities (MoSSe, Janus, Ez, Γ, K, −K, doping, etc.)!
  const cleaned = [];
  for (let i = 0; i < merged.length; i++) {
    const cur = merged[i];
    if (
      cur.op === "equal" &&
      i > 0 && i < merged.length - 1 &&
      merged[i - 1].op !== "equal" &&
      merged[i + 1].op !== "equal" &&
      _isTinyCoincidentalEqual(cur.text)
    ) {
      cleaned.push({ op: "delete", text: cur.text });
      cleaned.push({ op: "insert", text: cur.text });
    } else {
      cleaned.push(cur);
    }
  }

  // Pass 3: canonical del -> ins ordering inside each edit island
  const finalOps = [];
  let idx = 0;
  while (idx < cleaned.length) {
    if (cleaned[idx].op === "equal") {
      if (finalOps.length && finalOps[finalOps.length - 1].op === "equal") finalOps[finalOps.length - 1].text += cleaned[idx].text;
      else finalOps.push(cleaned[idx]);
      idx++;
    } else {
      let delBuf = "", insBuf = "";
      while (idx < cleaned.length && cleaned[idx].op !== "equal") {
        if (cleaned[idx].op === "delete") delBuf += cleaned[idx].text;
        else insBuf += cleaned[idx].text;
        idx++;
      }
      if (delBuf && insBuf && normalizeForComparison(delBuf, opts) === normalizeForComparison(insBuf, opts)) {
        if (finalOps.length && finalOps[finalOps.length - 1].op === "equal") finalOps[finalOps.length - 1].text += insBuf;
        else finalOps.push({ op: "equal", text: insBuf });
      } else {
        // Trim shared leading/trailing whitespace out of del/ins pairs for crisp visual highlights
        if (delBuf) finalOps.push({ op: "delete", text: delBuf });
        if (insBuf) finalOps.push({ op: "insert", text: insBuf });
      }
    }
  }
  return finalOps;
}

function _tokenizeWordsWithTrailingSpace(text) {
  const raw = String(text || "").match(SCI_WORD_TOKEN_RE) || [String(text || "")];
  const out = [];
  for (let i = 0; i < raw.length; i++) {
    const t = raw[i];
    if (/^\s+$/.test(t)) {
      if (out.length) out[out.length - 1].ws += t;
      else out.push({ core: "", ws: t });
    } else {
      out.push({ core: t, ws: "" });
    }
  }
  return out.filter(x => x.core.length > 0);
}

function diffSingleUnit(textA, textB, opts) {
  const gran = opts.granularity || "word";

  // Word-level mode: align ONLY non-whitespace tokens (attaching trailing space to each word)
  // so random space matches never outweigh genuine multi-word phrases in LCS DP!
  if (gran === "word") {
    const wA = _tokenizeWordsWithTrailingSpace(textA);
    const wB = _tokenizeWordsWithTrailingSpace(textB);
    const dispA = wA.map(x => x.core + (opts.ignoreWhitespace ? (x.ws ? " " : "") : x.ws));
    const dispB = wB.map(x => x.core + (opts.ignoreWhitespace ? (x.ws ? " " : "") : x.ws));
    const keysA = wA.map(x => tokenCompareKey(x.core, opts));
    const keysB = wB.map(x => tokenCompareKey(x.core, opts));

    let prefix = 0;
    const minLen = Math.min(keysA.length, keysB.length);
    while (prefix < minLen && keysA[prefix] === keysB[prefix]) prefix++;

    let suffix = 0;
    while (suffix < (minLen - prefix) && keysA[keysA.length - 1 - suffix] === keysB[keysB.length - 1 - suffix]) suffix++;

    const midA = dispA.slice(prefix, dispA.length - suffix);
    const midB = dispB.slice(prefix, dispB.length - suffix);
    const midKA = keysA.slice(prefix, keysA.length - suffix);
    const midKB = keysB.slice(prefix, keysB.length - suffix);

    const ops = [];
    if (prefix > 0) ops.push({ op: "equal", text: dispB.slice(0, prefix).join("") });
    if (midA.length === 0 && midB.length > 0) ops.push({ op: "insert", text: midB.join("") });
    else if (midB.length === 0 && midA.length > 0) ops.push({ op: "delete", text: midA.join("") });
    else if (midA.length > 0 && midB.length > 0) {
      ops.push(...((midKA.length * midKB.length <= 450000) ? _lcsDiff(midA, midB, midKA, midKB) : _anchorDiff(midA, midB, midKA, midKB)));
    }
    if (suffix > 0) ops.push({ op: "equal", text: dispB.slice(dispB.length - suffix).join("") });

    return _semanticCleanupOps(ops, opts);
  }

  let toksA = tokenizeGranular(textA, gran);
  let toksB = tokenizeGranular(textB, gran);
  const keysA = toksA.map(t => tokenCompareKey(t, opts));
  const keysB = toksB.map(t => tokenCompareKey(t, opts));

  let prefix = 0;
  const minLen = Math.min(keysA.length, keysB.length);
  while (prefix < minLen && keysA[prefix] === keysB[prefix]) prefix++;

  let suffix = 0;
  while (suffix < (minLen - prefix) && keysA[keysA.length - 1 - suffix] === keysB[keysB.length - 1 - suffix]) suffix++;

  const midA = toksA.slice(prefix, toksA.length - suffix);
  const midB = toksB.slice(prefix, toksB.length - suffix);
  const midKA = keysA.slice(prefix, keysA.length - suffix);
  const midKB = keysB.slice(prefix, keysB.length - suffix);

  const ops = [];
  if (prefix > 0) ops.push({ op: "equal", text: toksB.slice(0, prefix).join("") });
  if (midA.length === 0 && midB.length > 0) ops.push({ op: "insert", text: midB.join("") });
  else if (midB.length === 0 && midA.length > 0) ops.push({ op: "delete", text: midA.join("") });
  else if (midA.length > 0 && midB.length > 0) {
    ops.push(...((midKA.length * midKB.length <= 450000) ? _lcsDiff(midA, midB, midKA, midKB) : _anchorDiff(midA, midB, midKA, midKB)));
  }
  if (suffix > 0) ops.push({ op: "equal", text: toksB.slice(toksB.length - suffix).join("") });

  return _semanticCleanupOps(ops, opts);
}

/**
 * Level 1 (Sentence Alignment) -> Level 2 (Semantic-Coalesced Word Diff):
 * Keeps anchor sentences ("Here, using first-principles calculations, we show that...")
 * cleanly aligned even in heavily rewritten Abstracts!
 */
function diffParagraphHierarchical(textA, textB, opts) {
  const gran = opts.granularity || "word";
  if (gran === "sentence" || gran === "char") {
    return diffSingleUnit(textA, textB, opts);
  }
  const sentsA = splitScientificSentences(textA);
  const sentsB = splitScientificSentences(textB);
  if (sentsA.length <= 1 && sentsB.length <= 1) {
    return diffSingleUnit(textA, textB, opts);
  }

  // Level 1: Relaxed DP sentence alignment (supports 1-to-1, 2-to-1 merged, and 1-to-2 split sentences!)
  const n = sentsA.length, m = sentsB.length;
  const sentSim = (sa, sb) => {
    const cw = _contentOverlapScore(sa, sb);
    const ph = _longestCommonPhraseWords(sa, sb);
    const ng = _diceSet(_word2Grams(sa), _word2Grams(sb));
    return 0.48 * cw.score + 0.30 * ph.anchorBonus + 0.22 * ng;
  };

  const SENT_MIN = 0.16;
  const dp = new Float32Array((n + 1) * (m + 1));
  const bt = new Uint8Array((n + 1) * (m + 1)); // 1=1:1, 2=delA, 3=insB, 4=2:1(merge), 5=1:2(split)
  const stride = m + 1;

  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      const s11 = sentSim(sentsA[i], sentsB[j]);
      let best = dp[(i + 1) * stride + j]; // delA
      let choice = 2;
      const insV = dp[i * stride + (j + 1)];
      if (insV > best) { best = insV; choice = 3; }

      if (s11 >= SENT_MIN) {
        const v11 = dp[(i + 1) * stride + (j + 1)] + (s11 >= 0.99 ? 1.3 : s11 + 0.08);
        if (v11 >= best) { best = v11; choice = 1; }
      }
      // 2-to-1 sentence merge (2 original sentences condensed into 1 revised sentence)
      if (i + 1 < n) {
        const s21 = sentSim(sentsA[i] + " " + sentsA[i + 1], sentsB[j]);
        if (s21 >= Math.max(0.24, s11 + 0.08)) {
          const v21 = dp[(i + 2) * stride + (j + 1)] + s21 * 1.15;
          if (v21 > best) { best = v21; choice = 4; }
        }
      }
      // 1-to-2 sentence split (1 original sentence split into 2 revised sentences)
      if (j + 1 < m) {
        const s12 = sentSim(sentsA[i], sentsB[j] + " " + sentsB[j + 1]);
        if (s12 >= Math.max(0.24, s11 + 0.08)) {
          const v12 = dp[(i + 1) * stride + (j + 2)] + s12 * 1.15;
          if (v12 > best) { best = v12; choice = 5; }
        }
      }
      dp[i * stride + j] = best;
      bt[i * stride + j] = choice;
    }
  }

  const allOps = [];
  let i = 0, j = 0;
  const ensureSpace = () => {
    if (allOps.length) {
      const last = allOps[allOps.length - 1];
      if (last.text && !/\s$/.test(last.text)) last.text += " ";
    }
  };

  while (i < n || j < m) {
    const c = (i < n && j < m) ? bt[i * stride + j] : (i < n ? 2 : 3);
    if (c === 1) {
      ensureSpace();
      allOps.push(...diffSingleUnit(sentsA[i], sentsB[j], opts));
      i++; j++;
    } else if (c === 4 && i + 1 < n && j < m) {
      ensureSpace();
      allOps.push(...diffSingleUnit(sentsA[i] + " " + sentsA[i + 1], sentsB[j], opts));
      i += 2; j++;
    } else if (c === 5 && i < n && j + 1 < m) {
      ensureSpace();
      allOps.push(...diffSingleUnit(sentsA[i], sentsB[j] + " " + sentsB[j + 1], opts));
      i++; j += 2;
    } else if (c === 2 && i < n) {
      ensureSpace();
      allOps.push({ op: "delete", text: sentsA[i++] });
    } else {
      ensureSpace();
      allOps.push({ op: "insert", text: sentsB[j++] });
    }
  }
  const sentOps = _semanticCleanupOps(allOps, opts);

  // If sentences were reorganized/merged across sentence boundaries (common in rewritten Abstracts),
  // compare against full-paragraph scientific word diff + semantic cleanup and pick whichever preserves
  // more genuine multi-word / scientific anchors cleanly!
  const anchorQuality = (opsList) => {
    let eqW = 0, islands = 0;
    for (const o of opsList) {
      if (o.op === "equal") {
        const w = _countWords(o.text);
        eqW += w;
      } else {
        islands++;
      }
    }
    return eqW - islands * 0.35;
  };

  const wholeOps = diffSingleUnit(textA, textB, opts);
  return anchorQuality(wholeOps) > anchorQuality(sentOps) + 2 ? wholeOps : sentOps;
}

// ---------- 3. 3-Pass Adaptive Section-Scoped Paragraph Alignment ----------

function _getPairingParams(mode) {
  if (mode === "strict") {
    return { anchorMin: 0.72, gapPairMin: 0.45, oneToOneMin: 0.35, oneToOneShared: 999, splitMergeGain: 0.18, splitMergeMin: 0.45 };
  }
  if (mode === "deep") {
    return { anchorMin: 0.60, gapPairMin: 0.14, oneToOneMin: 0.08, oneToOneShared: 2, splitMergeGain: 0.12, splitMergeMin: 0.22 };
  }
  // Balanced (Default)
  return { anchorMin: 0.65, gapPairMin: 0.22, oneToOneMin: 0.12, oneToOneShared: 3, splitMergeGain: 0.14, splitMergeMin: 0.26 };
}

function alignBlocksMultiPass(blocksA, blocksB, opts) {
  const n = blocksA.length, m = blocksB.length;
  const cfg = _getPairingParams(opts.pairingMode || "balanced");

  // Pass 0: Manual user pair overrides ("Compare as Same Paragraph")
  const manualSet = new Map(); // idxA -> idxB
  const manualUsedB = new Set();
  const idxByIdA = new Map(blocksA.map((b, i) => [b.id, i]));
  const idxByIdB = new Map(blocksB.map((b, j) => [b.id, j]));
  for (const mp of (opts.manualPairs || [])) {
    const ia = idxByIdA.get(mp.idA);
    const ib = idxByIdB.get(mp.idB);
    if (ia !== undefined && ib !== undefined && !manualSet.has(ia) && !manualUsedB.has(ib)) {
      manualSet.set(ia, ib);
      manualUsedB.add(ib);
    }
  }

  // Pass 1: Lock Exact, High-Similarity Anchors (>= anchorMin), Same-Section Headings, and Manual Overrides via DP
  const anchors = [];
  if (n * m <= 200000) {
    const scoreMat = new Float32Array(n * m);
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < m; j++) {
        if (manualSet.get(i) === j) {
          scoreMat[i * m + j] = 2.5; // forced manual anchor
          continue;
        }
        if (manualSet.has(i) || manualUsedB.has(j)) {
          scoreMat[i * m + j] = -1;
          continue;
        }
        if ((blocksA[i].type === "table") !== (blocksB[j].type === "table")) {
          scoreMat[i * m + j] = -1;
          continue;
        }
        // Quick exact normalized match
        const eq = normalizeForComparison(blocksA[i].text, opts) === normalizeForComparison(blocksB[j].text, opts);
        if (eq) {
          // Prefer exact matches within the same section
          scoreMat[i * m + j] = blocksA[i].sectionKey === blocksB[j].sectionKey ? 1.45 : 1.15;
          continue;
        }
        const comp = compositeRewriteSimilarity(blocksA[i], blocksB[j], null, opts);
        const sameSec = blocksA[i].sectionKey === blocksB[j].sectionKey;
        const isHeadPair = blocksA[i].type === "heading" && blocksB[j].type === "heading" && sameSec && comp.score >= 0.45;
        if (isHeadPair) {
          scoreMat[i * m + j] = 1.25;
        } else if (comp.score >= cfg.anchorMin) {
          scoreMat[i * m + j] = sameSec ? comp.score + 0.12 : comp.score;
        } else {
          scoreMat[i * m + j] = -1;
        }
      }
    }

    const dp = new Float32Array((n + 1) * (m + 1));
    const bt = new Uint8Array((n + 1) * (m + 1));
    const stride = m + 1;
    for (let i = n - 1; i >= 0; i--) {
      for (let j = m - 1; j >= 0; j--) {
        const s = scoreMat[i * m + j];
        const diag = s > 0 ? dp[(i + 1) * stride + (j + 1)] + s : -1;
        const up = dp[(i + 1) * stride + j];
        const left = dp[i * stride + (j + 1)];
        if (diag >= up && diag >= left && diag > 0) { dp[i * stride + j] = diag; bt[i * stride + j] = 1; }
        else if (up >= left) { dp[i * stride + j] = up; bt[i * stride + j] = 2; }
        else { dp[i * stride + j] = left; bt[i * stride + j] = 3; }
      }
    }
    let i = 0, j = 0;
    while (i < n && j < m) {
      if (bt[i * stride + j] === 1) {
        anchors.push({ i, j, manual: manualSet.get(i) === j });
        i++; j++;
      } else if (bt[i * stride + j] === 2) i++;
      else j++;
    }
  } else {
    // Large-document fast anchor pass (exact matches + banded similarity)
    let curB = 0;
    for (let i = 0; i < n; i++) {
      if (manualSet.has(i)) { anchors.push({ i, j: manualSet.get(i), manual: true }); curB = Math.max(curB, manualSet.get(i) + 1); continue; }
      let bestJ = -1, bestS = cfg.anchorMin;
      const lim = Math.min(m, curB + 45);
      for (let j = curB; j < lim; j++) {
        if (manualUsedB.has(j)) continue;
        const comp = compositeRewriteSimilarity(blocksA[i], blocksB[j], null, opts);
        if (comp.score >= bestS) { bestS = comp.score; bestJ = j; if (comp.score >= 0.99) break; }
      }
      if (bestJ >= 0) { anchors.push({ i, j: bestJ, manual: false }); curB = bestJ + 1; }
    }
  }

  // Pass 2 & Pass 3: Resolve every unmatched gap between consecutive anchors
  const aligned = [];
  let prevI = 0, prevJ = 0;
  const sentinelAnchors = [...anchors, { i: n, j: m, sentinel: true }];

  for (const anc of sentinelAnchors) {
    const gapA = blocksA.slice(prevI, anc.i);
    const gapB = blocksB.slice(prevJ, anc.j);
    if (gapA.length || gapB.length) {
      aligned.push(..._resolveUnmatchedGap(gapA, gapB, cfg, opts));
    }
    if (!anc.sentinel) {
      const bA = blocksA[anc.i], bB = blocksB[anc.j];
      const comp = compositeRewriteSimilarity(bA, bB, null, opts);
      aligned.push({ a: bA, b: bB, sim: comp.score, manualPaired: Boolean(anc.manual), rowKind: "pair" });
    }
    prevI = anc.i + 1;
    prevJ = anc.j + 1;
  }

  return _refineSplitMergeRows(aligned, cfg, opts);
}

/**
 * Pass 3 Post-Anchor Split/Merge Refinement:
 * Catches 1->2 paragraph splits (e.g. an anchor paired A with B1 while B2 sits immediately
 * adjacent as an unmatched insert) and 2->1 merges (A1 paired with B while A2 sits adjacent
 * as an unmatched delete) within the same section!
 */
function _refineSplitMergeRows(aligned, cfg, opts) {
  const out = [];
  let i = 0;
  while (i < aligned.length) {
    const cur = aligned[i];
    const nxt = aligned[i + 1];

    // Case 1: Paired (A, B1) followed by unmatched Insert (null, B2) in same section -> Split 1->2
    if (
      cur && cur.a && cur.b && !cur.manualPaired && cur.a.type !== "table" && cur.b.type !== "table" &&
      nxt && !nxt.a && nxt.b && nxt.b.type !== "table" && cur.a.sectionKey === nxt.b.sectionKey
    ) {
      const combB = _combineTwoBlocks(cur.b, nxt.b);
      const cComb = compositeRewriteSimilarity(cur.a, combB, null, opts);
      const cSecond = compositeRewriteSimilarity(cur.a, nxt.b, null, opts);
      if (cComb.score >= cur.sim + 0.06 && cSecond.sharedCount >= 3 && cSecond.score >= 0.22) {
        out.push({ a: cur.a, b: combB, sim: cComb.score, rowKind: "split", splitCount: 2 });
        i += 2;
        continue;
      }
    }

    // Case 2: Unmatched Insert (null, B1) followed by Paired (A, B2) in same section -> Split 1->2
    if (
      cur && !cur.a && cur.b && cur.b.type !== "table" &&
      nxt && nxt.a && nxt.b && !nxt.manualPaired && nxt.a.type !== "table" && nxt.b.type !== "table" &&
      cur.b.sectionKey === nxt.a.sectionKey
    ) {
      const combB = _combineTwoBlocks(cur.b, nxt.b);
      const cComb = compositeRewriteSimilarity(nxt.a, combB, null, opts);
      const cFirst = compositeRewriteSimilarity(nxt.a, cur.b, null, opts);
      if (cComb.score >= nxt.sim + 0.06 && cFirst.sharedCount >= 3 && cFirst.score >= 0.22) {
        out.push({ a: nxt.a, b: combB, sim: cComb.score, rowKind: "split", splitCount: 2 });
        i += 2;
        continue;
      }
    }

    // Case 3: Paired (A1, B) followed by unmatched Delete (A2, null) in same section -> Merge 2->1
    if (
      cur && cur.a && cur.b && !cur.manualPaired && cur.a.type !== "table" && cur.b.type !== "table" &&
      nxt && nxt.a && !nxt.b && nxt.a.type !== "table" && cur.b.sectionKey === nxt.a.sectionKey
    ) {
      const combA = _combineTwoBlocks(cur.a, nxt.a);
      const cComb = compositeRewriteSimilarity(combA, cur.b, null, opts);
      const cSecond = compositeRewriteSimilarity(nxt.a, cur.b, null, opts);
      if (cComb.score >= cur.sim + 0.06 && cSecond.sharedCount >= 3 && cSecond.score >= 0.22) {
        out.push({ a: combA, b: cur.b, sim: cComb.score, rowKind: "merge", mergeCount: 2 });
        i += 2;
        continue;
      }
    }

    // Case 4: Unmatched Delete (A1, null) followed by Paired (A2, B) in same section -> Merge 2->1
    if (
      cur && cur.a && !cur.b && cur.a.type !== "table" &&
      nxt && nxt.a && nxt.b && !nxt.manualPaired && nxt.a.type !== "table" && nxt.b.type !== "table" &&
      cur.a.sectionKey === nxt.b.sectionKey
    ) {
      const combA = _combineTwoBlocks(cur.a, nxt.a);
      const cComb = compositeRewriteSimilarity(combA, nxt.b, null, opts);
      const cFirst = compositeRewriteSimilarity(cur.a, nxt.b, null, opts);
      if (cComb.score >= nxt.sim + 0.06 && cFirst.sharedCount >= 3 && cFirst.score >= 0.22) {
        out.push({ a: combA, b: nxt.b, sim: cComb.score, rowKind: "merge", mergeCount: 2 });
        i += 2;
        continue;
      }
    }

    out.push(cur);
    i++;
  }
  return out;
}

function _combineTwoBlocks(b1, b2) {
  return {
    ...b1,
    id: `${b1.id}+${b2.id}`,
    text: `${b1.text} ${b2.text}`.trim(),
    wordCount: (b1.wordCount || 0) + (b2.wordCount || 0)
  };
}

function _resolveUnmatchedGap(gapA, gapB, cfg, opts) {
  const n = gapA.length, m = gapB.length;
  if (!n) return gapB.map(b => ({ a: null, b, sim: 0, rowKind: "insert" }));
  if (!m) return gapA.map(a => ({ a, b: null, sim: 0, rowKind: "delete" }));

  // Structural 1-to-1 Same-Section Rule (catches heavily rewritten Abstracts & single-para subsections!)
  if (n === 1 && m === 1 && gapA[0].type !== "table" && gapB[0].type !== "table") {
    const sameSec = gapA[0].sectionKey === gapB[0].sectionKey;
    const comp = compositeRewriteSimilarity(gapA[0], gapB[0], { idxA: 0, idxB: 0, lenA: 1, lenB: 1 }, opts);
    if (sameSec && (comp.score >= cfg.oneToOneMin || comp.sharedCount >= cfg.oneToOneShared)) {
      return [{ a: gapA[0], b: gapB[0], sim: comp.score, rowKind: "pair", pairedByRule: "same-section-1to1" }];
    }
  }

  // Pass 2 + Pass 3 DP inside gap: supports 1:1 rewrite pairing, 1:2 split, and 2:1 merge!
  const dp = new Float32Array((n + 1) * (m + 1));
  const bt = new Uint8Array((n + 1) * (m + 1)); // 1=1:1, 2=delA, 3=insB, 4=2:1(merge), 5=1:2(split)
  const simStore = new Map();
  const stride = m + 1;

  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      const sameSec = gapA[i].sectionKey === gapB[j].sectionKey;
      const c11 = compositeRewriteSimilarity(gapA[i], gapB[j], { idxA: i, idxB: j, lenA: n, lenB: m }, opts);
      const thr11 = sameSec ? cfg.gapPairMin : Math.min(0.45, cfg.gapPairMin + 0.14);

      let best = dp[(i + 1) * stride + j];
      let choice = 2;
      const insV = dp[i * stride + (j + 1)];
      if (insV > best) { best = insV; choice = 3; }

      if (c11.score >= thr11) {
        const v11 = dp[(i + 1) * stride + (j + 1)] + c11.score + (sameSec ? 0.05 : 0);
        if (v11 >= best) { best = v11; choice = 1; simStore.set(`1:${i}:${j}`, c11.score); }
      }

      // Pass 3a: 1-to-2 Split (1 original paragraph split into 2 revised paragraphs)
      if (j + 1 < m && gapA[i].type !== "table" && gapB[j].type !== "table" && gapB[j + 1].type !== "table") {
        const combB = _combineTwoBlocks(gapB[j], gapB[j + 1]);
        const c12 = compositeRewriteSimilarity(gapA[i], combB, { idxA: i, idxB: j, lenA: n, lenB: m }, opts);
        const p2Hit = compositeRewriteSimilarity(gapA[i], gapB[j + 1], null, opts);
        if (c12.score >= Math.max(cfg.splitMergeMin, c11.score + cfg.splitMergeGain) && p2Hit.sharedCount >= 2) {
          const v12 = dp[(i + 1) * stride + (j + 2)] + c12.score * 1.18;
          if (v12 > best) { best = v12; choice = 5; simStore.set(`5:${i}:${j}`, c12.score); }
        }
      }

      // Pass 3b: 2-to-1 Merge (2 original paragraphs merged into 1 revised paragraph)
      if (i + 1 < n && gapA[i].type !== "table" && gapA[i + 1].type !== "table" && gapB[j].type !== "table") {
        const combA = _combineTwoBlocks(gapA[i], gapA[i + 1]);
        const c21 = compositeRewriteSimilarity(combA, gapB[j], { idxA: i, idxB: j, lenA: n, lenB: m }, opts);
        const p2Hit = compositeRewriteSimilarity(gapA[i + 1], gapB[j], null, opts);
        if (c21.score >= Math.max(cfg.splitMergeMin, c11.score + cfg.splitMergeGain) && p2Hit.sharedCount >= 2) {
          const v21 = dp[(i + 2) * stride + (j + 1)] + c21.score * 1.18;
          if (v21 > best) { best = v21; choice = 4; simStore.set(`4:${i}:${j}`, c21.score); }
        }
      }

      dp[i * stride + j] = best;
      bt[i * stride + j] = choice;
    }
  }

  const out = [];
  let i = 0, j = 0;
  while (i < n || j < m) {
    const c = (i < n && j < m) ? bt[i * stride + j] : (i < n ? 2 : 3);
    if (c === 1) {
      out.push({ a: gapA[i], b: gapB[j], sim: simStore.get(`1:${i}:${j}`) || 0.3, rowKind: "pair" });
      i++; j++;
    } else if (c === 5 && i < n && j + 1 < m) {
      out.push({
        a: gapA[i],
        b: _combineTwoBlocks(gapB[j], gapB[j + 1]),
        sim: simStore.get(`5:${i}:${j}`) || 0.4,
        rowKind: "split",
        splitCount: 2
      });
      i++; j += 2;
    } else if (c === 4 && i + 1 < n && j < m) {
      out.push({
        a: _combineTwoBlocks(gapA[i], gapA[i + 1]),
        b: gapB[j],
        sim: simStore.get(`4:${i}:${j}`) || 0.4,
        rowKind: "merge",
        mergeCount: 2
      });
      i += 2; j++;
    } else if (c === 2 && i < n) {
      out.push({ a: gapA[i++], b: null, sim: 0, rowKind: "delete" });
    } else {
      out.push({ a: null, b: gapB[j++], sim: 0, rowKind: "insert" });
    }
  }
  return out;
}

// ---------- 4. True Moved-Block Detection ----------

function detectMovedBlocks(aligned, opts) {
  if (!opts.detectMoves) return;
  const delIndices = [];
  const insIndices = [];
  aligned.forEach((row, idx) => {
    if (row.a && !row.b && row.a.wordCount >= 6) delIndices.push(idx);
    if (!row.a && row.b && row.b.wordCount >= 6) insIndices.push(idx);
  });
  if (!delIndices.length || !insIndices.length) return;

  const pairs = [];
  for (const di of delIndices) {
    for (const ii of insIndices) {
      const comp = compositeRewriteSimilarity(aligned[di].a, aligned[ii].b, null, opts);
      if (comp.score >= 0.66) pairs.push({ di, ii, sim: comp.score });
    }
  }
  pairs.sort((x, y) => y.sim - x.sim);

  const usedD = new Set(), usedI = new Set();
  let moveSeq = 0;
  for (const p of pairs) {
    if (usedD.has(p.di) || usedI.has(p.ii)) continue;
    usedD.add(p.di); usedI.add(p.ii);
    moveSeq++;
    const moveId = `move_${moveSeq}`;
    const fromRow = aligned[p.di];
    const toRow = aligned[p.ii];
    const intraOps = p.sim < 0.999 ? diffParagraphHierarchical(fromRow.a.text, toRow.b.text, opts) : [{ op: "equal", text: toRow.b.text }];

    fromRow.moveRole = "moved_from";
    fromRow.moveId = moveId;
    fromRow.movePartnerRowIdx = p.ii;
    fromRow.moveTargetSection = toRow.b.sectionLabel;
    fromRow.moveSimilarity = Math.round(p.sim * 100);
    fromRow.moveDirection = p.ii > p.di ? "down" : "up";

    toRow.moveRole = "moved_to";
    toRow.moveId = moveId;
    toRow.movePartnerRowIdx = p.di;
    toRow.moveSourceSection = fromRow.a.sectionLabel;
    toRow.moveSimilarity = Math.round(p.sim * 100);
    toRow.moveDirection = p.ii > p.di ? "up" : "down";
    toRow.moveIntraOps = intraOps;
  }
}

// ---------- 5. Structured Table Cell-by-Cell Differ ----------

function diffTables(rowsA, rowsB, opts) {
  const maxR = Math.max(rowsA.length, rowsB.length);
  const maxC = Math.max(...rowsA.map(r => r.length), ...rowsB.map(r => r.length), 1);
  const cellGrid = [];
  const changedCells = [];
  let addedCells = 0, deletedCells = 0, modifiedCells = 0;

  for (let r = 0; r < maxR; r++) {
    const rA = rowsA[r] || null;
    const rB = rowsB[r] || null;
    const outRow = [];
    for (let c = 0; c < maxC; c++) {
      const vA = rA ? (rA[c] ?? "") : null;
      const vB = rB ? (rB[c] ?? "") : null;
      const colHeader = (rowsB[0]?.[c] || rowsA[0]?.[c] || `Col ${c + 1}`);
      const rowLabel = (rB?.[0] || rA?.[0] || `Row ${r + 1}`);

      if (vA === null && vB !== null) {
        addedCells++;
        outRow.push({ status: "insert", a: "", b: vB });
        if (vB.trim()) changedCells.push({ row: r + 1, col: c + 1, rowLabel, colHeader, status: "added", before: "", after: vB });
      } else if (vB === null && vA !== null) {
        deletedCells++;
        outRow.push({ status: "delete", a: vA, b: "" });
        if (vA.trim()) changedCells.push({ row: r + 1, col: c + 1, rowLabel, colHeader, status: "deleted", before: vA, after: "" });
      } else if (normalizeForComparison(vA, opts) === normalizeForComparison(vB, opts)) {
        outRow.push({ status: "equal", a: vA, b: vB });
      } else {
        modifiedCells++;
        outRow.push({ status: "replace", a: vA, b: vB });
        changedCells.push({ row: r + 1, col: c + 1, rowLabel, colHeader, status: "modified", before: vA, after: vB });
      }
    }
    cellGrid.push(outRow);
  }
  return { rows: cellGrid, changedCells, hasChanges: changedCells.length > 0, addedCells, deletedCells, modifiedCells };
}

// ---------- 6. Numerical, Unit & Citation Change Auditor ----------

function extractNumbersWithUnits(text) {
  const out = [];
  const s = String(text || "")
    .replace(/\\cite[a-z]*\*?\{[^}]+\}/g, " ")
    .replace(/\[[0-9,\-–\s]+\]/g, " ");
  NUM_UNIT_RE.lastIndex = 0;
  let m;
  while ((m = NUM_UNIT_RE.exec(s)) !== null) {
    const full = (m[0] || "").trim();
    if (!full) continue;
    const num = m[1];
    const unit = (m[2] || "").trim();
    if (!unit && /^[+−-]?\d{1,2}$/.test(num)) continue;
    out.push({ full, num, unit });
  }
  return out;
}

function extractCitations(text) {
  const out = new Set();
  const s = String(text || "");
  CITATION_RE.lastIndex = 0;
  let m;
  while ((m = CITATION_RE.exec(s)) !== null) {
    if (m[1]) m[1].split(",").map(x => x.trim()).filter(Boolean).forEach(k => out.add(`\\cite{${k}}`));
    else if (m[2]) m[2].split(",").map(x => x.trim()).filter(Boolean).forEach(k => out.add(`[${k}]`));
  }
  return out;
}

function auditNumericalAndCitations(changeRows) {
  const numericalEdits = [];
  const citationEdits = [];
  const tableEdits = [];

  for (const row of changeRows) {
    if (row.status === "equal") continue;

    if (row.isTable && row.tableDiff?.changedCells?.length) {
      for (const cc of row.tableDiff.changedCells) {
        tableEdits.push({
          rowId: row.rowId, section: row.sectionLabel, tableIndex: row.tableIndex || 1,
          rowLabel: cc.rowLabel, colHeader: cc.colHeader, status: cc.status, before: cc.before, after: cc.after
        });
      }
      continue;
    }

    if (row.ops && row.ops.length) {
      for (let i = 0; i < row.ops.length; i++) {
        const cur = row.ops[i];
        const nxt = row.ops[i + 1];
        if (cur.op === "delete" && nxt && nxt.op === "insert") {
          const nA = extractNumbersWithUnits(cur.text);
          const nB = extractNumbersWithUnits(nxt.text);
          const maxN = Math.max(nA.length, nB.length);
          for (let k = 0; k < maxN; k++) {
            const aVal = nA[k]?.full || "";
            const bVal = nB[k]?.full || "";
            if (aVal !== bVal && (aVal || bVal)) {
              const prevCtx = (row.ops[i - 1]?.text || "").slice(-36).trim();
              const postCtx = (row.ops[i + 2]?.text || "").slice(0, 36).trim();
              numericalEdits.push({
                rowId: row.rowId, section: row.sectionLabel, before: aVal || "—", after: bVal || "—",
                kind: aVal && bVal ? "Modified" : (bVal ? "Added" : "Removed"),
                context: `${prevCtx ? "…" + prevCtx + " " : ""}[${aVal || "∅"} → ${bVal || "∅"}]${postCtx ? " " + postCtx + "…" : ""}`
              });
            }
          }
          i++;
        } else if (cur.op === "insert" || cur.op === "delete") {
          const nums = extractNumbersWithUnits(cur.text);
          for (const nv of nums.slice(0, 4)) {
            if (!nv.unit) continue;
            numericalEdits.push({
              rowId: row.rowId, section: row.sectionLabel,
              before: cur.op === "delete" ? nv.full : "—", after: cur.op === "insert" ? nv.full : "—",
              kind: cur.op === "insert" ? "Added" : "Removed", context: cur.text.trim().slice(0, 88)
            });
          }
        }
      }
    }

    if (row.status === "moved_from" || row.status === "moved_to") continue;

    const citA = extractCitations(row.textA || "");
    const citB = extractCitations(row.textB || "");
    for (const c of citB) if (!citA.has(c)) citationEdits.push({ rowId: row.rowId, section: row.sectionLabel, citation: c, action: "Added" });
    for (const c of citA) if (!citB.has(c)) citationEdits.push({ rowId: row.rowId, section: row.sectionLabel, citation: c, action: "Removed" });
  }

  return { numericalEdits, citationEdits, tableEdits };
}

// ---------- 7. Mode A Main Execution Pipeline ----------

function _countWords(s) {
  const t = String(s || "").trim();
  return t ? t.split(/\s+/).length : 0;
}

function runModeADiff(docA, docB, opts = {}) {
  const t0 = performance.now();
  const options = {
    granularity: opts.granularity || "word",
    pairingMode: opts.pairingMode || "balanced", // "strict" | "balanced" | "deep"
    manualPairs: Array.isArray(opts.manualPairs) ? opts.manualPairs : [],
    ignoreWhitespace: opts.ignoreWhitespace !== false,
    ignorePdfHeaders: opts.ignorePdfHeaders !== false,
    ignoreCase: Boolean(opts.ignoreCase),
    ignorePunctuation: Boolean(opts.ignorePunctuation),
    ignoreReferences: Boolean(opts.ignoreReferences),
    ignoreLatexComments: opts.ignoreLatexComments !== false,
    detectMoves: opts.detectMoves !== false
  };

  const filterBlocks = (doc) => (doc?.blocks || []).filter(b => {
    if (options.ignorePdfHeaders && b.isHeaderFooter) return false;
    if (options.ignoreReferences && b.isReference) return false;
    if (options.ignoreLatexComments && b.isLatexComment) return false;
    return true;
  });

  const blocksA = filterBlocks(docA);
  const blocksB = filterBlocks(docB);

  const aligned = alignBlocksMultiPass(blocksA, blocksB, options);
  detectMovedBlocks(aligned, options);

  const rows = [];
  const changesIndex = [];
  const sectionStats = new Map();
  let wordsAdded = 0, wordsDeleted = 0, wordsEqual = 0;
  let insertCount = 0, deleteCount = 0, replaceCount = 0, movedCount = 0;

  const ensureSec = (label) => {
    if (!sectionStats.has(label)) {
      sectionStats.set(label, { section: label, totalBlocks: 0, changedBlocks: 0, wordsAdded: 0, wordsDeleted: 0, movedBlocks: 0 });
    }
    return sectionStats.get(label);
  };

  aligned.forEach((item, idx) => {
    const rowId = `row_${idx}`;
    const secLabel = item.b?.sectionLabel || item.a?.sectionLabel || "Manuscript";
    const secObj = ensureSec(secLabel);
    secObj.totalBlocks++;

    if (item.moveRole === "moved_from") {
      movedCount++;
      secObj.movedBlocks++;
      const r = {
        rowId, index: idx, status: "moved_from", blockType: item.a.type, sectionLabel: secLabel,
        blockIdA: item.a.id, blockIdB: null,
        textA: item.a.text, textB: "",
        moveId: item.moveId, movePartnerRowId: `row_${item.movePartnerRowIdx}`,
        moveTargetSection: item.moveTargetSection, moveSimilarity: item.moveSimilarity, moveDirection: item.moveDirection,
        ops: [{ op: "moved_from", text: item.a.text }], changeId: `chg_${changesIndex.length + 1}`
      };
      rows.push(r);
      changesIndex.push({ changeId: r.changeId, rowId, section: secLabel, kind: "Moved Out", summary: `Moved to ${item.moveTargetSection} (${item.moveSimilarity}% match): ${item.a.text.slice(0, 75)}…` });
      return;
    }

    if (item.moveRole === "moved_to") {
      secObj.movedBlocks++;
      let mAdd = 0, mDel = 0;
      (item.moveIntraOps || []).forEach(o => {
        if (o.op === "insert") mAdd += _countWords(o.text);
        else if (o.op === "delete") mDel += _countWords(o.text);
        else wordsEqual += _countWords(o.text);
      });
      wordsAdded += mAdd; wordsDeleted += mDel;
      const r = {
        rowId, index: idx, status: "moved_to", blockType: item.b.type, sectionLabel: secLabel,
        blockIdA: null, blockIdB: item.b.id,
        textA: "", textB: item.b.text,
        moveId: item.moveId, movePartnerRowId: `row_${item.movePartnerRowIdx}`,
        moveSourceSection: item.moveSourceSection, moveSimilarity: item.moveSimilarity, moveDirection: item.moveDirection,
        ops: item.moveIntraOps || [{ op: "equal", text: item.b.text }], changeId: `chg_${changesIndex.length + 1}`
      };
      rows.push(r);
      changesIndex.push({ changeId: r.changeId, rowId, section: secLabel, kind: "Moved In", summary: `Moved from ${item.moveSourceSection} (${item.moveSimilarity}% match): ${item.b.text.slice(0, 75)}…` });
      return;
    }

    if (item.a && !item.b) {
      const wDel = item.a.wordCount;
      wordsDeleted += wDel; deleteCount++; secObj.changedBlocks++; secObj.wordsDeleted += wDel;
      const r = {
        rowId, index: idx, status: "delete", blockType: item.a.type,
        blockIdA: item.a.id, blockIdB: null,
        isTable: item.a.type === "table", tableIndex: item.a.tableIndex,
        tableDiff: item.a.type === "table" ? diffTables(item.a.tableRows || [], [], options) : null,
        sectionLabel: secLabel, textA: item.a.text, textB: "",
        ops: [{ op: "delete", text: item.a.text }], changeId: `chg_${changesIndex.length + 1}`
      };
      rows.push(r);
      changesIndex.push({ changeId: r.changeId, rowId, section: secLabel, kind: item.a.type === "table" ? "Table Deleted" : "Deleted", summary: `−${wDel}w: ${item.a.text.slice(0, 82)}${item.a.text.length > 82 ? "…" : ""}` });
      return;
    }

    if (!item.a && item.b) {
      const wAdd = item.b.wordCount;
      wordsAdded += wAdd; insertCount++; secObj.changedBlocks++; secObj.wordsAdded += wAdd;
      const r = {
        rowId, index: idx, status: "insert", blockType: item.b.type,
        blockIdA: null, blockIdB: item.b.id,
        isTable: item.b.type === "table", tableIndex: item.b.tableIndex,
        tableDiff: item.b.type === "table" ? diffTables([], item.b.tableRows || [], options) : null,
        sectionLabel: secLabel, textA: "", textB: item.b.text,
        ops: [{ op: "insert", text: item.b.text }], changeId: `chg_${changesIndex.length + 1}`
      };
      rows.push(r);
      changesIndex.push({ changeId: r.changeId, rowId, section: secLabel, kind: item.b.type === "table" ? "Table Added" : "Added", summary: `+${wAdd}w: ${item.b.text.slice(0, 82)}${item.b.text.length > 82 ? "…" : ""}` });
      return;
    }

    if (item.a.type === "table" && item.b.type === "table") {
      const td = diffTables(item.a.tableRows || [], item.b.tableRows || [], options);
      const status = td.hasChanges ? "replace" : "equal";
      if (td.hasChanges) {
        replaceCount++; secObj.changedBlocks++;
        wordsAdded += td.addedCells + td.modifiedCells;
        wordsDeleted += td.deletedCells + td.modifiedCells;
      } else {
        wordsEqual += item.b.wordCount;
      }
      const r = {
        rowId, index: idx, status, blockType: "table", isTable: true,
        blockIdA: item.a.id, blockIdB: item.b.id,
        tableIndex: item.b.tableIndex || item.a.tableIndex || 1, tableDiff: td,
        sectionLabel: secLabel, textA: item.a.text, textB: item.b.text, ops: [],
        changeId: td.hasChanges ? `chg_${changesIndex.length + 1}` : null
      };
      rows.push(r);
      if (td.hasChanges) {
        changesIndex.push({ changeId: r.changeId, rowId, section: secLabel, kind: "Table Edited", summary: `Table ${r.tableIndex}: ${td.modifiedCells} edited, ${td.addedCells} added, ${td.deletedCells} deleted cell(s)` });
      }
      return;
    }

    const eqNorm = normalizeForComparison(item.a.text, options) === normalizeForComparison(item.b.text, options);
    if (eqNorm) {
      wordsEqual += item.b.wordCount;
      rows.push({
        rowId, index: idx, status: "equal", blockType: item.b.type,
        blockIdA: item.a.id, blockIdB: item.b.id,
        sectionLabel: secLabel, textA: item.a.text, textB: item.b.text,
        ops: [{ op: "equal", text: item.b.text }], changeId: null, retentionPct: 100
      });
      return;
    }

    const ops = diffParagraphHierarchical(item.a.text, item.b.text, options);
    const hasEdit = ops.some(o => o.op !== "equal");
    if (!hasEdit) {
      wordsEqual += item.b.wordCount;
      rows.push({
        rowId, index: idx, status: "equal", blockType: item.b.type,
        blockIdA: item.a.id, blockIdB: item.b.id,
        sectionLabel: secLabel, textA: item.a.text, textB: item.b.text,
        ops: [{ op: "equal", text: item.b.text }], changeId: null, retentionPct: 100
      });
      return;
    }

    let rEq = 0, rAdd = 0, rDel = 0;
    let firstEditSnippet = "";
    for (let k = 0; k < ops.length; k++) {
      const o = ops[k];
      if (o.op === "equal") { rEq += _countWords(o.text); wordsEqual += _countWords(o.text); }
      else if (o.op === "insert") {
        rAdd += _countWords(o.text);
        if (!firstEditSnippet && o.text.trim()) firstEditSnippet = `+ "${o.text.trim().slice(0, 64)}"`;
      } else if (o.op === "delete") {
        rDel += _countWords(o.text);
        const nxt = ops[k + 1];
        const delTrim = o.text.trim();
        if (!firstEditSnippet && delTrim) {
          firstEditSnippet = (nxt && nxt.op === "insert" && nxt.text.trim())
            ? `"${delTrim.slice(0, 34)}" → "${nxt.text.trim().slice(0, 34)}"`
            : `− "${delTrim.slice(0, 64)}"`;
        }
      }
    }
    wordsAdded += rAdd; wordsDeleted += rDel; replaceCount++;
    secObj.changedBlocks++; secObj.wordsAdded += rAdd; secObj.wordsDeleted += rDel;

    const retentionPct = Math.min(99, Math.max(0, Math.round((rEq / Math.max(1, rEq + Math.max(rAdd, rDel))) * 100)));
    const isSplit = item.rowKind === "split";
    const isMerge = item.rowKind === "merge";
    const kindLabel = isSplit ? "Split 1→2" : (isMerge ? "Merged 2→1" : (retentionPct < 45 ? "Heavily Revised" : "Modified"));

    const r = {
      rowId, index: idx, status: "replace", blockType: item.b.type,
      blockIdA: item.a.id, blockIdB: item.b.id,
      sectionLabel: secLabel, textA: item.a.text, textB: item.b.text, ops,
      wordsAdded: rAdd, wordsDeleted: rDel, retentionPct,
      isHeavilyRevised: retentionPct < 45,
      rowKind: item.rowKind || "pair",
      manualPaired: Boolean(item.manualPaired),
      changeId: `chg_${changesIndex.length + 1}`
    };
    rows.push(r);
    changesIndex.push({
      changeId: r.changeId, rowId, section: secLabel, kind: kindLabel,
      summary: `${firstEditSnippet || kindLabel} (${retentionPct}% retained · +${rAdd}/−${rDel}w)`
    });
  });

  const audit = auditNumericalAndCitations(rows);
  const denom = Math.max(1, wordsEqual + Math.max(wordsAdded, wordsDeleted));
  const similarityPct = Math.min(100, Math.max(0, Math.round((wordsEqual / denom) * 1000) / 10));
  const netWordDelta = wordsAdded - wordsDeleted;

  return {
    elapsedMs: Math.round(performance.now() - t0),
    options,
    stats: {
      similarityPct,
      wordsA: docA?.wordCount || 0,
      wordsB: docB?.wordCount || 0,
      netWordDelta,
      wordsAdded,
      wordsDeleted,
      insertCount,
      deleteCount,
      replaceCount,
      movedCount,
      totalChanges: changesIndex.length,
      numericalEditsCount: audit.numericalEdits.length,
      citationEditsCount: audit.citationEdits.length,
      tableEditsCount: audit.tableEdits.length
    },
    rows,
    changesIndex,
    sectionStats: Array.from(sectionStats.values()),
    audit
  };
}

self.onmessage = (ev) => {
  const msg = ev.data || {};
  try {
    if (msg.type === "DIFF_MODE_A") {
      const result = runModeADiff(msg.docA, msg.docB, msg.options || {});
      self.postMessage({ type: "DIFF_MODE_A_RESULT", runId: msg.runId, result });
      return;
    }
  } catch (err) {
    self.postMessage({ type: "ERROR", runId: msg.runId, error: err?.message || String(err) });
  }
};
