// ============================================================================
// Pro Compare 2 Files Studio — Non-Blocking Web Worker Diff Engine (v377)
// Phase 1: Mode A High-Precision Manuscript Track-Changes Engine
//   - Section & Paragraph Structural Alignment (LCS + Fuzzy Pairing)
//   - True Moved-Block Detection (Cross-section jump links + intra-move diff)
//   - Scientific-Safe Tokenization (MoSSe, Bi0.5Na0.5TiO3, 160 meV, ±1.0 V/Å, [12], $...$)
//   - Word / Sentence / Character Granular Diff with Semantic Coalescing
//   - Numerical, Unit, Citation & Cell-by-Cell Table Diff Auditor
//   - Flexible Live Ignore Rules (whitespace, PDF headers/footers, case, punct, refs, LaTeX comments)
// 100% Client-Side · Zero External APIs
// ============================================================================

"use strict";

// ---------- 1. Scientific-Safe Tokenizers & Normalization ----------

// Ordered longest-first so compound physical units (meV/f.u., Å², eV/Å) match completely instead of truncating at meV or Å
const SCI_UNITS = "(?:meV/f\\.u\\.|meV/atom|eV/atom|states/eV|µC/cm²|μC/cm2|mA/cm²|mA/cm2|mAh/g|mS/cm|kJ/mol|kcal/mol|g/cm³|g/cm3|Wh/kg|S/cm|MV/cm|kV/cm|eV/Å|eV·Å|V/Å|V/nm|V/m|pC/m|cm⁻¹|cm-1|wt%|at%|meV|keV|MeV|GeV|eV|GPa|MPa|kPa|kbar|mbar|atm|THz|GHz|MHz|kHz|Hz|Bohr|Å²|Å³|Å|nm|µm|μm|mm|cm|pm|a0|µB|μB|°C|hours?|hrs?|days?|cycles?|ps|fs|ns|ms|Pa|K|%)";

// Matches atomic scientific tokens so formulas, numbers+units, citations, and inline math don't fragment mid-token
const SCI_WORD_TOKEN_RE = new RegExp(
  [
    "\\$\\$[^$]+\\$\\$",                                            // Display math
    "\\$[^$\\n]{1,120}\\$",                                         // Inline LaTeX math
    "\\\\cite[a-z]*\\*?\\{[^}]+\\}",                                // LaTeX \cite{...}
    "\\[[0-9,\\-–\\s]+\\]",                                         // Numeric citation [12], [3-5]
    "(?:Fig(?:ure)?\\.?|Table|Eq(?:uation)?\\.?|Section|Ref\\.?)\\s*\\(?S?\\d+[a-z]?\\)?", // Fig. 4b, Table 1, Eq. (2)
    `[+±≈~<>-]?\\d+(?:[.,]\\d+)?(?:\\s*[×x]\\s*10\\^?[-+]?\\d+|e[-+]?\\d+)?(?:\\s*${SCI_UNITS})?`, // Number + optional unit
    "[A-Z][a-z]?(?:\\d+(?:\\.\\d+)?[A-Z][a-z]?)+(?:\\d+(?:\\.\\d+)?)?", // Chemical formulas (Bi0.5Na0.5TiO3, Li6.4La3Zr1.4Ta0.6O12, MoS2)
    "[A-Za-z0-9_]+(?:[-'’·/][A-Za-z0-9_]+)*",                        // Hyphenated / scientific words
    "\\s+",                                                         // Whitespace
    "[^\\sA-Za-z0-9_]"                                              // Punctuation
  ].join("|"),
  "g"
);

const NUM_UNIT_RE = new RegExp(
  `([+±≈~<>-]?\\d+(?:\\.\\d+)?(?:\\s*[×x]\\s*10\\^?[-+]?\\d+|e[-+]?\\d+)?)(\\s*${SCI_UNITS})?`,
  "g"
);

const CITATION_RE = /\\cite[a-z]*\*?\{([^}]+)\}|\[(\d+(?:\s*[-–,]\s*\d+)*)\]/g;

function normalizeForComparison(str, opts) {
  let s = String(str || "");
  if (opts.ignoreCase) s = s.toLowerCase();
  if (opts.ignoreWhitespace) s = s.replace(/\s+/g, " ").trim();
  if (opts.ignorePunctuation) s = s.replace(/[.,;:!?'"“”‘’()[\]{}—–\-]/g, "");
  return s;
}

function tokenizeGranular(text, granularity) {
  const s = String(text || "");
  if (!s) return [];
  if (granularity === "char") {
    return Array.from(s);
  }
  if (granularity === "sentence") {
    const protectedText = s.replace(/\b(e\.g|i\.e|et al|Fig|Ref|Eq|Dr|Prof|vs|no|\d+)\./gi, "$1__DOT__");
    const raw = protectedText.match(/[^.!?]+[.!?]+(?:\s+|$)|[^.!?]+$/g) || [s];
    return raw.map(x => x.replace(/__DOT__/g, ""));
  }
  // Word-level scientific-safe tokenization
  return s.match(SCI_WORD_TOKEN_RE) || [s];
}

function tokenCompareKey(tok, opts) {
  if (/^\s+$/.test(tok)) return opts.ignoreWhitespace ? " " : tok;
  let k = tok;
  if (opts.ignoreCase) k = k.toLowerCase();
  if (opts.ignoreWhitespace) k = k.replace(/\s+/g, " ");
  if (opts.ignorePunctuation && /^[^\w$]+$/.test(k)) return "";
  return k;
}

// ---------- 2. Fast Myers / Hirschberg-Bounded Token Diff + Semantic Coalescing ----------

function diffTokens(textA, textB, opts) {
  const gran = opts.granularity || "word";
  let toksA = tokenizeGranular(textA, gran);
  let toksB = tokenizeGranular(textB, gran);

  if (opts.ignoreWhitespace && gran === "word") {
    toksA = toksA.map(t => (/^\s+$/.test(t) ? " " : t));
    toksB = toksB.map(t => (/^\s+$/.test(t) ? " " : t));
  }

  const keysA = toksA.map(t => tokenCompareKey(t, opts));
  const keysB = toksB.map(t => tokenCompareKey(t, opts));

  // Common prefix & suffix trimming (huge speed boost on long paragraphs!)
  let prefix = 0;
  const minLen = Math.min(keysA.length, keysB.length);
  while (prefix < minLen && keysA[prefix] === keysB[prefix]) prefix++;

  let suffix = 0;
  while (
    suffix < (minLen - prefix) &&
    keysA[keysA.length - 1 - suffix] === keysB[keysB.length - 1 - suffix]
  ) suffix++;

  const midA = toksA.slice(prefix, toksA.length - suffix);
  const midB = toksB.slice(prefix, toksB.length - suffix);
  const midKA = keysA.slice(prefix, keysA.length - suffix);
  const midKB = keysB.slice(prefix, keysB.length - suffix);

  const ops = [];
  if (prefix > 0) ops.push({ op: "equal", text: toksB.slice(0, prefix).join("") });

  if (midA.length === 0 && midB.length > 0) {
    ops.push({ op: "insert", text: midB.join("") });
  } else if (midB.length === 0 && midA.length > 0) {
    ops.push({ op: "delete", text: midA.join("") });
  } else if (midA.length > 0 && midB.length > 0) {
    // Use exact LCS DP when n*m <= 450,000, else greedy anchor-chunked diff to stay <50ms
    const midOps = (midKA.length * midKB.length <= 450000)
      ? _lcsDiff(midA, midB, midKA, midKB)
      : _anchorDiff(midA, midB, midKA, midKB);
    ops.push(...midOps);
  }

  if (suffix > 0) ops.push({ op: "equal", text: toksB.slice(toksB.length - suffix).join("") });

  return _coalesceOps(ops, opts);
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
    if (ka[i] === kb[j]) {
      ops.push({ op: "equal", text: b[j] });
      i++; j++;
    } else if (dp[(i + 1) * stride + j] >= dp[i * stride + j + 1]) {
      ops.push({ op: "delete", text: a[i] });
      i++;
    } else {
      ops.push({ op: "insert", text: b[j] });
      j++;
    }
  }
  while (i < n) { ops.push({ op: "delete", text: a[i++] }); }
  while (j < m) { ops.push({ op: "insert", text: b[j++] }); }
  return ops;
}

function _anchorDiff(a, b, ka, kb) {
  // Patience-style unique token anchoring for very long paragraphs/char-mode
  const posA = new Map();
  const posB = new Map();
  ka.forEach((k, idx) => {
    if (k.trim().length >= 3) posA.set(k, posA.has(k) ? -1 : idx);
  });
  kb.forEach((k, idx) => {
    if (k.trim().length >= 3) posB.set(k, posB.has(k) ? -1 : idx);
  });
  const anchors = [];
  for (const [k, ia] of posA.entries()) {
    if (ia >= 0 && posB.get(k) >= 0) anchors.push([ia, posB.get(k)]);
  }
  anchors.sort((x, y) => x[0] - y[0]);
  // Longest increasing subsequence on ib
  const lis = [];
  const prev = new Int32Array(anchors.length).fill(-1);
  const tails = [];
  for (let i = 0; i < anchors.length; i++) {
    const val = anchors[i][1];
    let lo = 0, hi = tails.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (anchors[tails[mid]][1] < val) lo = mid + 1;
      else hi = mid;
    }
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
    if (sa.length && sb.length && sa.length * sb.length <= 250000) {
      ops.push(..._lcsDiff(sa, sb, ska, skb));
    } else {
      if (sa.length) ops.push({ op: "delete", text: sa.join("") });
      if (sb.length) ops.push({ op: "insert", text: sb.join("") });
    }
    ops.push({ op: "equal", text: b[ab] });
    ia = aa + 1;
    ib = ab + 1;
  }
  const ra = a.slice(ia), rb = b.slice(ib);
  const rka = ka.slice(ia), rkb = kb.slice(ib);
  if (ra.length && rb.length && ra.length * rb.length <= 250000) {
    ops.push(..._lcsDiff(ra, rb, rka, rkb));
  } else {
    if (ra.length) ops.push({ op: "delete", text: ra.join("") });
    if (rb.length) ops.push({ op: "insert", text: rb.join("") });
  }
  return ops;
}

function _coalesceOps(ops, opts) {
  // 1) Merge adjacent identical op types
  const merged = [];
  for (const o of ops) {
    if (!o.text) continue;
    if (merged.length && merged[merged.length - 1].op === o.op) {
      merged[merged.length - 1].text += o.text;
    } else {
      merged.push({ op: o.op, text: o.text });
    }
  }
  // 2) Semantic cleanup: if a tiny single-space/1-2 char equal bridges a delete+insert churn, absorb it for readable redlines
  const clean = [];
  for (let i = 0; i < merged.length; i++) {
    const cur = merged[i];
    if (
      cur.op === "equal" &&
      cur.text.trim().length <= 1 &&
      i > 0 && i < merged.length - 1 &&
      merged[i - 1].op !== "equal" &&
      merged[i + 1].op !== "equal"
    ) {
      clean.push({ op: "delete", text: cur.text });
      clean.push({ op: "insert", text: cur.text });
    } else {
      clean.push(cur);
    }
  }
  // 3) Re-merge contiguous deletes then inserts (Word Track Changes canonical order: del -> ins)
  const finalOps = [];
  let idx = 0;
  while (idx < clean.length) {
    if (clean[idx].op === "equal") {
      if (finalOps.length && finalOps[finalOps.length - 1].op === "equal") finalOps[finalOps.length - 1].text += clean[idx].text;
      else finalOps.push(clean[idx]);
      idx++;
    } else {
      let delBuf = "", insBuf = "";
      while (idx < clean.length && clean[idx].op !== "equal") {
        if (clean[idx].op === "delete") delBuf += clean[idx].text;
        else insBuf += clean[idx].text;
        idx++;
      }
      // If ignorePunctuation or ignoreWhitespace makes delBuf and insBuf equivalent, treat as equal!
      if (delBuf && insBuf && normalizeForComparison(delBuf, opts) === normalizeForComparison(insBuf, opts)) {
        if (finalOps.length && finalOps[finalOps.length - 1].op === "equal") finalOps[finalOps.length - 1].text += insBuf;
        else finalOps.push({ op: "equal", text: insBuf });
      } else {
        if (delBuf) finalOps.push({ op: "delete", text: delBuf });
        if (insBuf) finalOps.push({ op: "insert", text: insBuf });
      }
    }
  }
  return finalOps;
}

// ---------- 3. Block Similarity & Structural Paragraph Alignment ----------

function _shingles(text, opts) {
  const norm = normalizeForComparison(text, { ...opts, ignoreWhitespace: true, ignoreCase: true });
  const words = norm.split(/\s+/).filter(Boolean);
  const set = new Set();
  if (words.length <= 2) {
    words.forEach(w => set.add(w));
    return set;
  }
  for (let i = 0; i < words.length - 1; i++) set.add(`${words[i]} ${words[i + 1]}`);
  for (const w of words) if (w.length >= 4) set.add(w);
  return set;
}

function blockSimilarity(blkA, blkB, opts) {
  if (blkA.type === "table" && blkB.type === "table") {
    const sA = _shingles(blkA.text, opts), sB = _shingles(blkB.text, opts);
    return _dice(sA, sB);
  }
  if ((blkA.type === "table") !== (blkB.type === "table")) return 0;
  const nA = normalizeForComparison(blkA.text, opts);
  const nB = normalizeForComparison(blkB.text, opts);
  if (!nA && !nB) return 1.0;
  if (nA === nB) return 1.0;
  const sim = _dice(_shingles(blkA.text, opts), _shingles(blkB.text, opts));
  // Slight bonus if same section & both headings
  if (blkA.type === "heading" && blkB.type === "heading" && sim >= 0.45) return Math.min(0.99, sim + 0.12);
  return sim;
}

function _dice(setA, setB) {
  if (!setA.size && !setB.size) return 1;
  if (!setA.size || !setB.size) return 0;
  let inter = 0;
  for (const x of setA) if (setB.has(x)) inter++;
  return (2 * inter) / (setA.size + setB.size);
}

function alignBlocks(blocksA, blocksB, opts) {
  const n = blocksA.length, m = blocksB.length;
  // DP sequence alignment maximizing total matched similarity (handles insertions/deletions without desync!)
  const GAP_PENALTY = 0.0;
  const MATCH_MIN = 0.36;

  // For massive 600+ block documents, band-constrain DP around diagonal + exact hash anchors
  const useExactDP = n * m <= 160000;
  if (!useExactDP) {
    return _greedyAlignLarge(blocksA, blocksB, opts, MATCH_MIN);
  }

  const simMat = new Float32Array(n * m);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < m; j++) {
      simMat[i * m + j] = blockSimilarity(blocksA[i], blocksB[j], opts);
    }
  }

  const dp = new Float32Array((n + 1) * (m + 1));
  const bt = new Uint8Array((n + 1) * (m + 1)); // 1=diag, 2=up(del A), 3=left(ins B)
  const stride = m + 1;

  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      const s = simMat[i * m + j];
      const diag = s >= MATCH_MIN ? (dp[(i + 1) * stride + (j + 1)] + (s >= 0.999 ? 1.25 : s)) : -1;
      const up = dp[(i + 1) * stride + j] + GAP_PENALTY;
      const left = dp[i * stride + (j + 1)] + GAP_PENALTY;
      if (diag >= up && diag >= left) {
        dp[i * stride + j] = diag;
        bt[i * stride + j] = 1;
      } else if (up >= left) {
        dp[i * stride + j] = up;
        bt[i * stride + j] = 2;
      } else {
        dp[i * stride + j] = left;
        bt[i * stride + j] = 3;
      }
    }
  }

  const aligned = [];
  let i = 0, j = 0;
  while (i < n || j < m) {
    if (i < n && j < m && bt[i * stride + j] === 1) {
      aligned.push({ a: blocksA[i], b: blocksB[j], sim: simMat[i * m + j] });
      i++; j++;
    } else if (i < n && (j >= m || bt[i * stride + j] === 2)) {
      aligned.push({ a: blocksA[i], b: null, sim: 0 });
      i++;
    } else {
      aligned.push({ a: null, b: blocksB[j], sim: 0 });
      j++;
    }
  }
  return aligned;
}

function _greedyAlignLarge(blocksA, blocksB, opts, minSim) {
  const usedB = new Set();
  const aligned = [];
  let cursorB = 0;
  for (let i = 0; i < blocksA.length; i++) {
    let bestJ = -1, bestS = minSim;
    const end = Math.min(blocksB.length, cursorB + 35);
    for (let j = cursorB; j < end; j++) {
      if (usedB.has(j)) continue;
      const s = blockSimilarity(blocksA[i], blocksB[j], opts);
      if (s > bestS) { bestS = s; bestJ = j; if (s >= 0.99) break; }
    }
    if (bestJ >= 0) {
      while (cursorB < bestJ) {
        if (!usedB.has(cursorB)) { aligned.push({ a: null, b: blocksB[cursorB], sim: 0 }); usedB.add(cursorB); }
        cursorB++;
      }
      aligned.push({ a: blocksA[i], b: blocksB[bestJ], sim: bestS });
      usedB.add(bestJ);
      cursorB = bestJ + 1;
    } else {
      aligned.push({ a: blocksA[i], b: null, sim: 0 });
    }
  }
  for (let j = 0; j < blocksB.length; j++) {
    if (!usedB.has(j)) aligned.push({ a: null, b: blocksB[j], sim: 0 });
  }
  return aligned;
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
      const sim = blockSimilarity(aligned[di].a, aligned[ii].b, opts);
      if (sim >= 0.68) pairs.push({ di, ii, sim });
    }
  }
  pairs.sort((x, y) => y.sim - x.sim);

  const usedD = new Set(), usedI = new Set();
  let moveSeq = 0;
  for (const p of pairs) {
    if (usedD.has(p.di) || usedI.has(p.ii)) continue;
    usedD.add(p.di);
    usedI.add(p.ii);
    moveSeq++;
    const moveId = `move_${moveSeq}`;
    const fromRow = aligned[p.di];
    const toRow = aligned[p.ii];
    const intraOps = p.sim < 0.999 ? diffTokens(fromRow.a.text, toRow.b.text, opts) : [{ op: "equal", text: toRow.b.text }];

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
  const maxC = Math.max(
    ...rowsA.map(r => r.length),
    ...rowsB.map(r => r.length),
    1
  );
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
  return {
    rows: cellGrid,
    changedCells,
    hasChanges: changedCells.length > 0,
    addedCells,
    deletedCells,
    modifiedCells
  };
}

// ---------- 6. Numerical, Unit & Citation Change Auditor ----------

function extractNumbersWithUnits(text) {
  const out = [];
  // Strip \cite{...} keys and [1,2] citation brackets so years/indices inside citations aren't mistaken for physical values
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
    if (!unit && /^[+-]?\d{1,2}$/.test(num)) continue; // skip small bare integers unless paired with a unit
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
    if (m[1]) {
      m[1].split(",").map(x => x.trim()).filter(Boolean).forEach(k => out.add(`\\cite{${k}}`));
    } else if (m[2]) {
      // Expand multi-citations like [1,2,14] -> [1], [2], [14] so diff reports only truly added/removed refs!
      m[2].split(",").map(x => x.trim()).filter(Boolean).forEach(k => out.add(`[${k}]`));
    }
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
          rowId: row.rowId,
          section: row.sectionLabel,
          tableIndex: row.tableIndex || 1,
          rowLabel: cc.rowLabel,
          colHeader: cc.colHeader,
          status: cc.status,
          before: cc.before,
          after: cc.after
        });
      }
      continue;
    }

    if (row.ops && row.ops.length) {
      // Pair adjacent delete -> insert ops for exact numerical/unit transitions (e.g. "160 meV" -> "185 meV")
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
                rowId: row.rowId,
                section: row.sectionLabel,
                before: aVal || "—",
                after: bVal || "—",
                kind: aVal && bVal ? "Modified" : (bVal ? "Added" : "Removed"),
                context: `${prevCtx ? "…" + prevCtx + " " : ""}[${aVal || "∅"} → ${bVal || "∅"}]${postCtx ? " " + postCtx + "…" : ""}`
              });
            }
          }
          i++; // skip paired insert
        } else if (cur.op === "insert" || cur.op === "delete") {
          const nums = extractNumbersWithUnits(cur.text);
          for (const nv of nums.slice(0, 4)) {
            if (!nv.unit) continue; // only report standalone added/removed numbers with scientific units
            numericalEdits.push({
              rowId: row.rowId,
              section: row.sectionLabel,
              before: cur.op === "delete" ? nv.full : "—",
              after: cur.op === "insert" ? nv.full : "—",
              kind: cur.op === "insert" ? "Added" : "Removed",
              context: cur.text.trim().slice(0, 88)
            });
          }
        }
      }
    }

    // Skip citation delta on moved blocks so relocated paragraphs don't emit false Removed + Added pairs
    if (row.status === "moved_from" || row.status === "moved_to") continue;

    // Citation delta per changed row
    const citA = extractCitations(row.textA || "");
    const citB = extractCitations(row.textB || "");
    for (const c of citB) {
      if (!citA.has(c)) citationEdits.push({ rowId: row.rowId, section: row.sectionLabel, citation: c, action: "Added" });
    }
    for (const c of citA) {
      if (!citB.has(c)) citationEdits.push({ rowId: row.rowId, section: row.sectionLabel, citation: c, action: "Removed" });
    }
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

  const aligned = alignBlocks(blocksA, blocksB, options);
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

    // Handle Moved Blocks cleanly (no false massive del + ins!)
    if (item.moveRole === "moved_from") {
      movedCount++;
      secObj.movedBlocks++;
      const r = {
        rowId,
        index: idx,
        status: "moved_from",
        blockType: item.a.type,
        sectionLabel: secLabel,
        textA: item.a.text,
        textB: "",
        moveId: item.moveId,
        movePartnerRowId: `row_${item.movePartnerRowIdx}`,
        moveTargetSection: item.moveTargetSection,
        moveSimilarity: item.moveSimilarity,
        moveDirection: item.moveDirection,
        ops: [{ op: "moved_from", text: item.a.text }],
        changeId: `chg_${changesIndex.length + 1}`
      };
      rows.push(r);
      changesIndex.push({
        changeId: r.changeId,
        rowId,
        section: secLabel,
        kind: "Moved Out",
        summary: `Moved to ${item.moveTargetSection} (${item.moveSimilarity}% match): ${item.a.text.slice(0, 75)}…`
      });
      return;
    }

    if (item.moveRole === "moved_to") {
      secObj.movedBlocks++;
      // Count any minor wording edits performed inside the moved block
      let mAdd = 0, mDel = 0;
      (item.moveIntraOps || []).forEach(o => {
        if (o.op === "insert") mAdd += _countWords(o.text);
        else if (o.op === "delete") mDel += _countWords(o.text);
        else wordsEqual += _countWords(o.text);
      });
      wordsAdded += mAdd;
      wordsDeleted += mDel;
      const r = {
        rowId,
        index: idx,
        status: "moved_to",
        blockType: item.b.type,
        sectionLabel: secLabel,
        textA: "",
        textB: item.b.text,
        moveId: item.moveId,
        movePartnerRowId: `row_${item.movePartnerRowIdx}`,
        moveSourceSection: item.moveSourceSection,
        moveSimilarity: item.moveSimilarity,
        moveDirection: item.moveDirection,
        ops: item.moveIntraOps || [{ op: "equal", text: item.b.text }],
        changeId: `chg_${changesIndex.length + 1}`
      };
      rows.push(r);
      changesIndex.push({
        changeId: r.changeId,
        rowId,
        section: secLabel,
        kind: "Moved In",
        summary: `Moved from ${item.moveSourceSection} (${item.moveSimilarity}% match): ${item.b.text.slice(0, 75)}…`
      });
      return;
    }

    // Pure Deletion
    if (item.a && !item.b) {
      const wDel = item.a.wordCount;
      wordsDeleted += wDel;
      deleteCount++;
      secObj.changedBlocks++;
      secObj.wordsDeleted += wDel;
      const r = {
        rowId,
        index: idx,
        status: "delete",
        blockType: item.a.type,
        isTable: item.a.type === "table",
        tableIndex: item.a.tableIndex,
        tableDiff: item.a.type === "table" ? diffTables(item.a.tableRows || [], [], options) : null,
        sectionLabel: secLabel,
        textA: item.a.text,
        textB: "",
        ops: [{ op: "delete", text: item.a.text }],
        changeId: `chg_${changesIndex.length + 1}`
      };
      rows.push(r);
      changesIndex.push({
        changeId: r.changeId,
        rowId,
        section: secLabel,
        kind: item.a.type === "table" ? "Table Deleted" : "Deleted",
        summary: `−${wDel}w: ${item.a.text.slice(0, 82)}${item.a.text.length > 82 ? "…" : ""}`
      });
      return;
    }

    // Pure Insertion
    if (!item.a && item.b) {
      const wAdd = item.b.wordCount;
      wordsAdded += wAdd;
      insertCount++;
      secObj.changedBlocks++;
      secObj.wordsAdded += wAdd;
      const r = {
        rowId,
        index: idx,
        status: "insert",
        blockType: item.b.type,
        isTable: item.b.type === "table",
        tableIndex: item.b.tableIndex,
        tableDiff: item.b.type === "table" ? diffTables([], item.b.tableRows || [], options) : null,
        sectionLabel: secLabel,
        textA: "",
        textB: item.b.text,
        ops: [{ op: "insert", text: item.b.text }],
        changeId: `chg_${changesIndex.length + 1}`
      };
      rows.push(r);
      changesIndex.push({
        changeId: r.changeId,
        rowId,
        section: secLabel,
        kind: item.b.type === "table" ? "Table Added" : "Added",
        summary: `+${wAdd}w: ${item.b.text.slice(0, 82)}${item.b.text.length > 82 ? "…" : ""}`
      });
      return;
    }

    // Paired Table Comparison
    if (item.a.type === "table" && item.b.type === "table") {
      const td = diffTables(item.a.tableRows || [], item.b.tableRows || [], options);
      const status = td.hasChanges ? "replace" : "equal";
      if (td.hasChanges) {
        replaceCount++;
        secObj.changedBlocks++;
        wordsAdded += td.addedCells + td.modifiedCells;
        wordsDeleted += td.deletedCells + td.modifiedCells;
      } else {
        wordsEqual += item.b.wordCount;
      }
      const r = {
        rowId,
        index: idx,
        status,
        blockType: "table",
        isTable: true,
        tableIndex: item.b.tableIndex || item.a.tableIndex || 1,
        tableDiff: td,
        sectionLabel: secLabel,
        textA: item.a.text,
        textB: item.b.text,
        ops: [],
        changeId: td.hasChanges ? `chg_${changesIndex.length + 1}` : null
      };
      rows.push(r);
      if (td.hasChanges) {
        changesIndex.push({
          changeId: r.changeId,
          rowId,
          section: secLabel,
          kind: "Table Edited",
          summary: `Table ${r.tableIndex}: ${td.modifiedCells} edited, ${td.addedCells} added, ${td.deletedCells} deleted cell(s)`
        });
      }
      return;
    }

    // Paired Text Block Comparison
    const eqNorm = normalizeForComparison(item.a.text, options) === normalizeForComparison(item.b.text, options);
    if (eqNorm) {
      wordsEqual += item.b.wordCount;
      rows.push({
        rowId,
        index: idx,
        status: "equal",
        blockType: item.b.type,
        sectionLabel: secLabel,
        textA: item.a.text,
        textB: item.b.text,
        ops: [{ op: "equal", text: item.b.text }],
        changeId: null
      });
      return;
    }

    const ops = diffTokens(item.a.text, item.b.text, options);
    const hasEdit = ops.some(o => o.op !== "equal");
    if (!hasEdit) {
      wordsEqual += item.b.wordCount;
      rows.push({
        rowId,
        index: idx,
        status: "equal",
        blockType: item.b.type,
        sectionLabel: secLabel,
        textA: item.a.text,
        textB: item.b.text,
        ops: [{ op: "equal", text: item.b.text }],
        changeId: null
      });
      return;
    }

    let rAdd = 0, rDel = 0, rInsSegs = 0, rDelSegs = 0;
    let firstEditSnippet = "";
    for (let k = 0; k < ops.length; k++) {
      const o = ops[k];
      if (o.op === "equal") wordsEqual += _countWords(o.text);
      else if (o.op === "insert") {
        rAdd += _countWords(o.text);
        rInsSegs++;
        if (!firstEditSnippet && o.text.trim()) firstEditSnippet = `+ "${o.text.trim().slice(0, 64)}"`;
      } else if (o.op === "delete") {
        rDel += _countWords(o.text);
        rDelSegs++;
        const nxt = ops[k + 1];
        const delTrim = o.text.trim();
        if (!firstEditSnippet && delTrim) {
          firstEditSnippet = (nxt && nxt.op === "insert" && nxt.text.trim())
            ? `"${delTrim.slice(0, 34)}" → "${nxt.text.trim().slice(0, 34)}"`
            : `− "${delTrim.slice(0, 64)}"`;
        }
      }
    }
    wordsAdded += rAdd;
    wordsDeleted += rDel;
    replaceCount++;
    secObj.changedBlocks++;
    secObj.wordsAdded += rAdd;
    secObj.wordsDeleted += rDel;

    const r = {
      rowId,
      index: idx,
      status: "replace",
      blockType: item.b.type,
      sectionLabel: secLabel,
      textA: item.a.text,
      textB: item.b.text,
      ops,
      wordsAdded: rAdd,
      wordsDeleted: rDel,
      changeId: `chg_${changesIndex.length + 1}`
    };
    rows.push(r);
    changesIndex.push({
      changeId: r.changeId,
      rowId,
      section: secLabel,
      kind: "Modified",
      summary: `${firstEditSnippet} (+${rAdd}/−${rDel}w)`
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

// ---------- Worker Message Router ----------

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
