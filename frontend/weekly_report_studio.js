// ============================================================================
// SKKU DOES Weekly Report Visual Slide Studio & PowerPoint (.pptx) Exporter (v340)
// Pixel-Faithful 16:9 (13.333" × 7.5") SKKU Department of Energy Science Template
// Interactive Visual Editor + Ctrl+V / Drag-Drop Image Paste + Smart Auto-Layout
// + Scientific Auto-Formatter (Chemical Subscripts) + Auto-Date & Cover Auto-Sync
// ============================================================================

const WR_STORAGE_PREFIX = "matsci_skku_weekly_report_v2_";
const WR_SLIDE_W = 13.3333;
const WR_SLIDE_H = 7.5;

const WR_TPL = {
  coverBg: "#FAF9F5",
  limeGreen: "#8DC63F",
  nameYellow: "#FFFF00",
  titleWhite: "#FFFFFF",
  headerGreen: "#196B24",
  goldBar: "#FFC000",
  footerLine: "#4EA72E",
  dividerGray: "#7F7F7F",
  textDark: "#111827",
  textMuted: "#4B5563"
};

const WR_LOGOS = {"emblem": "data:image/png;base64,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", "doesFull": "data:image/png;base64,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", "doesShort": "data:image/png;base64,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"};

const WR_STUDIO = {
  deck: null,
  activeSlideIndex: 0, // 0 = Cover Slide (Slide 1), 1..N = Content Slides (Slides 2..N+1)
  selectedBlockId: null,
  presentIndex: 0,
  pasteBound: false,
  saveTimer: 0
};
window.WR_STUDIO = WR_STUDIO;

// ----------------------------------------------------------------------------
// Helpers: Date (GMT+9), Escaping, Scientific Text & Subscript Normalization
// ----------------------------------------------------------------------------

function _wrEsc(s) {
  if (typeof escapeHtml === "function") return escapeHtml(s ?? "");
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function _wrTodayDotDate() {
  try {
    const now = new Date();
    const kst = new Date(now.getTime() + (now.getTimezoneOffset() + 540) * 60000);
    const y = kst.getFullYear();
    const m = String(kst.getMonth() + 1).padStart(2, "0");
    const d = String(kst.getDate()).padStart(2, "0");
    return `${y}.${m}.${d}`;
  } catch (_) {
    const iso = new Date().toISOString().slice(0, 10);
    return iso.replace(/-/g, ".");
  }
}

function _wrNormalizeDateDot(raw) {
  const s = String(raw || "").trim();
  if (!s) return _wrTodayDotDate();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s.replace(/-/g, ".");
  if (/^\d{4}\.\d{2}\.\d{2}$/.test(s)) return s;
  return s;
}

function _wrDotToIsoDate(dot) {
  const s = String(dot || "").trim();
  if (/^\d{4}\.\d{2}\.\d{2}$/.test(s)) return s.replace(/\./g, "-");
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  return _wrTodayDotDate().replace(/\./g, "-");
}

function _wrUid(prefix = "blk") {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

// Auto-standardize common scientific symbols & spacing
function wrStandardizeScientificText(raw) {
  let s = String(raw ?? "");
  s = s
    .replace(/[ \t]+/g, " ")
    .replace(/\s*->\s*/g, " → ")
    .replace(/\s*<-\s*/g, " ← ")
    .replace(/\s*<->\s*/g, " ↔ ")
    .replace(/\s*>=\s*/g, " ≥ ")
    .replace(/\s*<=\s*/g, " ≤ ")
    .replace(/\+\-/g, "±")
    .replace(/\beV\/A\b/g, "eV/Å")
    .replace(/\bA\^3\b/g, "Å³")
    .replace(/\bA\^2\b/g, "Å²")
    .replace(/\bdegC\b/gi, "°C")
    .replace(/\bDelta\s*E\b/g, "ΔE")
    .replace(/\bDelta\s*rho\b/gi, "Δρ")
    .replace(/\bOmega_z\b/g, "Ω_z");
  return s.trim();
}

// Parse text into rich runs with real sub/sup flags (handles MoSi2N2P2, H2O, E_g, Ω_z, x^2, Fe^{3+})
function wrParseScientificRuns(text) {
  const src = String(text ?? "");
  if (!src) return [];
  const runs = [];
  const pushRun = (t, style = null) => {
    if (!t) return;
    const prev = runs[runs.length - 1];
    if (prev && prev.style === style) prev.text += t;
    else runs.push({ text: t, style });
  };

  // Tokenize explicit _{...}, ^{...}, _x, ^x, AND chemical formula patterns like MoSi2N2P2 / MoS2 / Al2O3 / V_Mo
  const tokenRe = /_\{([^}]+)\}|\^\{([^}]+)\}|_([A-Za-z0-9+\-]+)|\^([0-9+\-]+)|(\b(?:[A-Z][a-z]?\d*){2,}\b|\b[A-Z][a-z]?\d+(?:[A-Z][a-z]?\d*)*\b)/g;
  let lastIdx = 0;
  let m;
  while ((m = tokenRe.exec(src)) !== null) {
    if (m.index > lastIdx) pushRun(src.slice(lastIdx, m.index), null);
    if (m[1] !== undefined) {
      pushRun(m[1], "sub");
    } else if (m[2] !== undefined) {
      pushRun(m[2], "sup");
    } else if (m[3] !== undefined) {
      pushRun(m[3], "sub");
    } else if (m[4] !== undefined) {
      pushRun(m[4], "sup");
    } else if (m[5] !== undefined) {
      const tok = m[5];
      // Only treat as chemical formula if it contains at least one element + digit (avoid plain words or dates/codes like P1/L12/HSE06)
      const isCodeWord = /^(HSE06|PBE0|SCAN|GGA|LDA|VASP|CASTEP|DFT|SOC|XRD|MAE|DOS|PDOS|AIMD|KST|GMT|SKKU|DOES|D2|D3|D4|L\d+|CD\d+|P\d[a-z0-9]*|SG\d+|2D|3D|1H|1T|2H)$/i.test(tok);
      if (!isCodeWord && /[A-Z][a-z]?\d/.test(tok)) {
        const subRe = /([A-Za-z]+)|(\d+)/g;
        let sm;
        while ((sm = subRe.exec(tok)) !== null) {
          if (sm[1]) pushRun(sm[1], null);
          else if (sm[2]) pushRun(sm[2], "sub");
        }
      } else {
        pushRun(tok, null);
      }
    }
    lastIdx = tokenRe.lastIndex;
  }
  if (lastIdx < src.length) pushRun(src.slice(lastIdx), null);
  return runs;
}

function wrFormatScientificHtml(text) {
  return wrParseScientificRuns(text).map(r => {
    const safe = _wrEsc(r.text);
    if (r.style === "sub") return `<sub>${safe}</sub>`;
    if (r.style === "sup") return `<sup>${safe}</sup>`;
    return safe;
  }).join("");
}

function wrToPptxRuns(text, baseOpts = {}) {
  const parsed = wrParseScientificRuns(text);
  if (!parsed.length) return [{ text: "", options: { ...baseOpts } }];
  return parsed.map(r => {
    const opts = { ...baseOpts };
    if (r.style === "sub") opts.subscript = true;
    else if (r.style === "sup") opts.superscript = true;
    return { text: r.text, options: opts };
  });
}

// ----------------------------------------------------------------------------
// Default SKKU DOES 4-Slide Starter Deck & Storage Persistence
// ----------------------------------------------------------------------------

function _wrActiveOwnerKey() {
  const em = (typeof getActivePersonalWorkspaceEmail === "function" && getActivePersonalWorkspaceEmail())
    || window.STATE?.auth?.email
    || "admin";
  return String(em).toLowerCase().replace(/[^a-z0-9@._-]/g, "_");
}

function _wrDefaultPresenter() {
  const em = typeof getActivePersonalWorkspaceEmail === "function" ? getActivePersonalWorkspaceEmail() : null;
  if (em && window.STATE?.usersRegistry?.[em]?.name) return window.STATE.usersRegistry[em].name;
  return window.STATE?.profile?.full_name || "Vu Tien Lam";
}

function wrCreateDefaultDeck() {
  const today = _wrTodayDotDate();
  return {
    template: "skku_does",
    presenter: _wrDefaultPresenter(),
    coverTitle: "Weekly report",
    autoDate: true,
    reportDate: today,
    lastUpdated: today,
    coverTopics: ["Janus MoSi2N2P2 monolayer with self-defects."],
    autoSyncCoverOutline: true,
    slides: [
      { id: _wrUid("s"), title: "Simulation models", layout: "auto", blocks: [] },
      { id: _wrUid("s"), title: "Formation Energies", layout: "auto", blocks: [] },
      { id: _wrUid("s"), title: "Discussion", layout: "auto", blocks: [] }
    ]
  };
}

function _wrSanitizeDeck(raw) {
  const base = wrCreateDefaultDeck();
  if (!raw || typeof raw !== "object") return base;
  const d = {
    ...base,
    ...raw,
    presenter: String(raw.presenter || base.presenter).trim() || base.presenter,
    coverTitle: String(raw.coverTitle || "Weekly report").trim() || "Weekly report",
    autoDate: raw.autoDate !== false,
    autoSyncCoverOutline: raw.autoSyncCoverOutline !== false,
    coverTopics: Array.isArray(raw.coverTopics) ? raw.coverTopics.map(x => String(x || "")) : base.coverTopics,
    slides: Array.isArray(raw.slides) && raw.slides.length
      ? raw.slides.map((sl, i) => ({
          id: String(sl.id || _wrUid("s")),
          title: String(sl.title || `Slide ${i + 2}`),
          layout: sl.layout || "auto",
          blocks: Array.isArray(sl.blocks) ? sl.blocks.filter(b => b && b.type).map(b => ({
            id: String(b.id || _wrUid("b")),
            ...b
          })) : []
        }))
      : base.slides
  };
  if (d.autoDate) {
    const today = _wrTodayDotDate();
    d.reportDate = today;
    d.lastUpdated = today;
  } else {
    d.reportDate = _wrNormalizeDateDot(d.reportDate);
    d.lastUpdated = _wrNormalizeDateDot(d.lastUpdated || d.reportDate);
  }
  return d;
}

function wrLoadDeck() {
  const key = WR_STORAGE_PREFIX + _wrActiveOwnerKey();
  let cloudDeck = null;
  const em = typeof getActivePersonalWorkspaceEmail === "function" ? getActivePersonalWorkspaceEmail() : null;
  if (em && window.STATE?.usersRegistry?.[em]?.workspace?.weeklyReportDeck) {
    cloudDeck = window.STATE.usersRegistry[em].workspace.weeklyReportDeck;
  } else if (window.STATE?.profile?.skills?._weekly_report_deck) {
    cloudDeck = window.STATE.profile.skills._weekly_report_deck;
  }
  let localDeck = null;
  try {
    const raw = localStorage.getItem(key);
    if (raw) localDeck = JSON.parse(raw);
  } catch (_) {}

  let chosen = null;
  if (localDeck && cloudDeck) {
    chosen = Number(localDeck._savedAtMs || 0) >= Number(cloudDeck._savedAtMs || 0) ? localDeck : cloudDeck;
  } else {
    chosen = localDeck || cloudDeck;
  }
  WR_STUDIO.deck = _wrSanitizeDeck(chosen);
  if (WR_STUDIO.activeSlideIndex > WR_STUDIO.deck.slides.length) {
    WR_STUDIO.activeSlideIndex = 0;
  }
  return WR_STUDIO.deck;
}

function wrSaveDeck(pushCloud = false) {
  if (!WR_STUDIO.deck) return;
  const d = WR_STUDIO.deck;
  const today = _wrTodayDotDate();
  if (d.autoDate) {
    d.reportDate = today;
    d.lastUpdated = today;
  } else {
    d.lastUpdated = today;
  }
  d._savedAtMs = Date.now();

  const key = WR_STORAGE_PREFIX + _wrActiveOwnerKey();
  try {
    localStorage.setItem(key, JSON.stringify(d));
  } catch (e) {
    console.warn("[WeeklyReportStudio] localStorage quota notice:", e);
  }

  // Keep lightweight summary synced to STATE workspace / profile skills (avoid bloating cloud JSON if > 650 KB)
  try {
    const rawStr = JSON.stringify(d);
    const cloudCopy = rawStr.length <= 650000
      ? JSON.parse(rawStr)
      : {
          ...JSON.parse(rawStr),
          slides: d.slides.map(sl => ({
            ...sl,
            blocks: (sl.blocks || []).map(b =>
              b.type === "image" && String(b.src || "").length > 90000
                ? { ...b, src: "", _omittedLargeImg: true }
                : b
            )
          }))
        };
    const em = typeof getActivePersonalWorkspaceEmail === "function" ? getActivePersonalWorkspaceEmail() : null;
    if (em && window.STATE?.usersRegistry?.[em]) {
      window.STATE.usersRegistry[em].workspace = window.STATE.usersRegistry[em].workspace || {};
      window.STATE.usersRegistry[em].workspace.weeklyReportDeck = cloudCopy;
    } else if (window.STATE?.profile) {
      window.STATE.profile.skills = { ...(window.STATE.profile.skills || {}), _weekly_report_deck: cloudCopy };
    }
    if (pushCloud) {
      if (typeof saveStaticDb === "function") saveStaticDb();
      if (typeof recordUserActivity === "function") {
        recordUserActivity("Weekly Report", "Updated Weekly Report Deck", `${d.coverTitle} (${d.reportDate}) — ${d.slides.length + 1} slides`);
      }
      if (typeof showToast === "function") showToast("💾 Saved Weekly Report deck & synced!", "success");
    }
  } catch (e) {
    console.warn("[WeeklyReportStudio] cloud copy notice:", e);
  }
}

function _wrScheduleAutoSave() {
  clearTimeout(WR_STUDIO.saveTimer);
  WR_STUDIO.saveTimer = setTimeout(() => wrSaveDeck(false), 600);
}

// ----------------------------------------------------------------------------
// Smart Automatic Layout & Sizing Engine (Shared 1:1 by HTML Preview & PPTX!)
// ----------------------------------------------------------------------------

function wrComputeBlockRects(slide) {
  const blocks = Array.isArray(slide?.blocks) ? slide.blocks : [];
  const n = blocks.length;
  if (!n) return [];

  const X0 = 0.28, Y0 = 0.54, W = 12.773, H = 6.24, GAP = 0.22;
  const layout = slide.layout || "auto";

  // Helper: distribute items in rows of column counts e.g. [2, 2] or [3, 2]
  const makeGrid = (rowSizes, rowWeights = null) => {
    const rows = rowSizes.length;
    const totalH = H - GAP * (rows - 1);
    const weights = rowWeights || rowSizes.map(() => 1);
    const wSum = weights.reduce((a, b) => a + b, 0);
    const rects = [];
    let curY = Y0;
    let idx = 0;
    for (let r = 0; r < rows; r++) {
      const cols = rowSizes[r];
      const rh = totalH * (weights[r] / wSum);
      const cw = (W - GAP * (cols - 1)) / cols;
      for (let c = 0; c < cols && idx < n; c++) {
        rects.push({ x: X0 + c * (cw + GAP), y: curY, w: cw, h: rh, block: blocks[idx] });
        idx++;
      }
      curY += rh + GAP;
    }
    return rects;
  };

  if (n === 1) {
    return [{ x: X0, y: Y0, w: W, h: H, block: blocks[0] }];
  }

  // Respect explicit full-width span blocks first
  const hasFullSpan = blocks.some(b => b.span === "full");
  if (hasFullSpan && layout === "auto") {
    const groups = [];
    let buf = [];
    blocks.forEach(b => {
      if (b.span === "full") {
        if (buf.length) { groups.push(buf); buf = []; }
        groups.push([b]);
      } else {
        buf.push(b);
        if (buf.length === 2) { groups.push(buf); buf = []; }
      }
    });
    if (buf.length) groups.push(buf);
    const rowWeights = groups.map(g => (g.length === 1 && g[0].type === "callout") ? 0.52 : 1);
    return makeGrid(groups.map(g => g.length), rowWeights);
  }

  if (layout === "top_bottom") {
    const weights = blocks.map(b => b.type === "callout" ? 0.5 : 1);
    return makeGrid(blocks.map(() => 1), weights);
  }

  if (layout === "two_col") {
    const rowSizes = [];
    for (let i = 0; i < n; i += 2) rowSizes.push(Math.min(2, n - i));
    return makeGrid(rowSizes);
  }

  if (layout === "left_img_right_text" && n === 2) {
    const wL = (W - GAP) * 0.56;
    const wR = (W - GAP) * 0.44;
    return [
      { x: X0, y: Y0, w: wL, h: H, block: blocks[0] },
      { x: X0 + wL + GAP, y: Y0, w: wR, h: H, block: blocks[1] }
    ];
  }

  if (layout === "grid") {
    if (n <= 4) return makeGrid(n === 2 ? [2] : (n === 3 ? [3] : [2, 2]));
    const topC = Math.ceil(n / 2);
    return makeGrid([topC, n - topC]);
  }

  // SMART AUTO LAYOUT
  if (n === 2) {
    const t0 = blocks[0].type, t1 = blocks[1].type;
    // Callout / compact text below full visual
    if (t0 === "callout" || t1 === "callout") {
      return makeGrid([1, 1], t0 === "callout" ? [0.34, 1] : [1, 0.34]);
    }
    if ((t0 === "image" && t1 !== "image") || (t0 !== "image" && t1 === "image")) {
      const w0 = (W - GAP) * (t0 === "image" ? 0.56 : 0.44);
      const w1 = (W - GAP) - w0;
      return [
        { x: X0, y: Y0, w: w0, h: H, block: blocks[0] },
        { x: X0 + w0 + GAP, y: Y0, w: w1, h: H, block: blocks[1] }
      ];
    }
    if (t0 === "table" && t1 === "table") {
      return makeGrid([1, 1]);
    }
    return makeGrid([2]);
  }

  if (n === 3) {
    const imgCount = blocks.filter(b => b.type === "image").length;
    if (imgCount === 3) return makeGrid([3]);
    if (blocks[2].type === "callout") return makeGrid([2, 1], [1.45, 0.55]);
    if (blocks[0].type === "callout") return makeGrid([1, 2], [0.55, 1.45]);
    if (blocks[0].type !== "image" && blocks[1].type === "image" && blocks[2].type === "image") {
      // Text left (42%), 2 images stacked right (58%)
      const wL = (W - GAP) * 0.42;
      const wR = (W - GAP) * 0.58;
      const hHalf = (H - GAP) / 2;
      return [
        { x: X0, y: Y0, w: wL, h: H, block: blocks[0] },
        { x: X0 + wL + GAP, y: Y0, w: wR, h: hHalf, block: blocks[1] },
        { x: X0 + wL + GAP, y: Y0 + hHalf + GAP, w: wR, h: hHalf, block: blocks[2] }
      ];
    }
    return makeGrid([2, 1], [1.15, 0.85]);
  }

  if (n === 4) return makeGrid([2, 2]);
  if (n <= 6) return makeGrid([3, n - 3]);
  const c1 = Math.ceil(n / 2);
  return makeGrid([c1, n - c1]);
}

function wrFitImageRect(box, wPx, hPx, hasCaption) {
  const pad = 0.06;
  const capH = hasCaption ? 0.34 : 0;
  const availW = Math.max(0.5, box.w - pad * 2);
  const availH = Math.max(0.5, box.h - pad * 2 - capH);
  const iw = Number(wPx) > 0 ? Number(wPx) : 16;
  const ih = Number(hPx) > 0 ? Number(hPx) : 9;
  const scale = Math.min(availW / iw, availH / ih);
  const rw = iw * scale;
  const rh = ih * scale;
  return {
    x: box.x + (box.w - rw) / 2,
    y: box.y + pad + (availH - rh) / 2,
    w: rw,
    h: rh,
    capY: box.y + box.h - capH,
    capH
  };
}

function wrAutoBulletFontPt(block, box) {
  const items = Array.isArray(block.items) ? block.items : [];
  const totalChars = items.reduce((s, t) => s + String(t || "").length, 0);
  const linesEst = items.reduce((s, t) => s + Math.max(1, Math.ceil(String(t || "").length / Math.max(24, box.w * 7.8))), 0);
  const area = box.w * box.h;
  if (linesEst <= 6 && totalChars < 240 && area > 22) return 17;
  if (linesEst <= 10 && totalChars < 480 && area > 16) return 15;
  if (linesEst <= 15 && area > 12) return 13.5;
  return 12;
}

// Compute effective Slide 1 ("Content:") items automatically
function wrGetCoverContentItems(deck) {
  const topics = (deck.coverTopics || []).map(s => String(s || "").trim()).filter(Boolean);
  const out = [];
  if (topics.length) {
    topics.forEach(t => out.push({ text: t, level: 0 }));
    if (deck.autoSyncCoverOutline && deck.slides.length) {
      deck.slides.forEach(sl => {
        const title = String(sl.title || "").trim();
        if (title) out.push({ text: title, level: 1 });
      });
    }
  } else {
    deck.slides.forEach(sl => {
      const title = String(sl.title || "").trim();
      if (title) out.push({ text: title, level: 0 });
    });
  }
  return out;
}

// ----------------------------------------------------------------------------
// Visual 16:9 HTML Slide Renderer (Matches SKKU DOES PPTX 1:1)
// ----------------------------------------------------------------------------

function _pctX(v) { return `${((v / WR_SLIDE_W) * 100).toFixed(4)}%`; }
function _pctY(v) { return `${((v / WR_SLIDE_H) * 100).toFixed(4)}%`; }

function wrRenderCoverSlideHtml(deck, opts = {}) {
  const items = wrGetCoverContentItems(deck);
  const isThumb = Boolean(opts.thumb);
  const dateStr = deck.autoDate ? _wrTodayDotDate() : _wrNormalizeDateDot(deck.reportDate);
  const updatedStr = deck.autoDate ? _wrTodayDotDate() : _wrNormalizeDateDot(deck.lastUpdated || dateStr);
  const boxHeightIn = Math.min(5.15, Math.max(2.55, 0.85 + items.length * 0.44));

  return `
    <div class="wr-slide-inner wr-cover-slide ${isThumb ? "is-thumb" : ""}" style="background:${WR_TPL.coverBg};">
      <!-- Left SKKU Lime Green Sidebar -->
      <div class="wr-cover-left" style="width:${_pctX(4.835)}; background:${WR_TPL.limeGreen};">
        <div class="wr-cover-presenter" style="color:${WR_TPL.nameYellow};">${_wrEsc(deck.presenter)}</div>
        <div class="wr-cover-title" style="color:${WR_TPL.titleWhite};">
          ${_wrEsc(deck.coverTitle)}<br/>(${_wrEsc(dateStr)})
        </div>
      </div>

      <!-- Right Content Area -->
      <div class="wr-cover-right" style="left:${_pctX(4.835)}; width:${_pctX(WR_SLIDE_W - 4.835)};">
        <div class="wr-cover-content-hdr" style="top:${_pctY(0.72)};">Content:</div>
        <div class="wr-cover-content-box" style="left:2.0%; width:94.5%; top:${_pctY(1.129)}; min-height:${_pctY(boxHeightIn)}; border-color:${WR_TPL.limeGreen};">
          ${items.length ? items.map(it => `
            <div class="wr-cover-bullet ${it.level === 1 ? "is-sub" : ""}">
              <span class="wr-bullet-mark">${it.level === 1 ? "–" : "▪"}</span>
              <span>${wrFormatScientificHtml(it.text)}</span>
            </div>
          `).join("") : `<div class="wr-cover-bullet"><span class="wr-bullet-mark">▪</span><span style="opacity:0.5;">Add research topics or slides...</span></div>`}
        </div>

        <!-- Exact SKKU DOES Footer -->
        <div class="wr-cover-footer">
          <div class="wr-cover-logos">
            <img src="${WR_LOGOS.emblem}" alt="SKKU" class="wr-logo-emblem" />
            <span class="wr-logo-vsep"></span>
            <img src="${WR_LOGOS.doesFull}" alt="SKKU DOES Department of Energy Science" class="wr-logo-does-full" />
          </div>
          <div class="wr-cover-meta-right">
            <div class="wr-cover-updated"><em>Last updated</em>: ${_wrEsc(updatedStr)}</div>
            <div class="wr-cover-hline"></div>
            <div class="wr-cover-pgnum">1</div>
          </div>
        </div>
      </div>
    </div>
  `;
}

function wrRenderContentBlockHtml(rect, slideIdx, opts = {}) {
  const b = rect.block;
  const isThumb = Boolean(opts.thumb);
  const isPresent = Boolean(opts.present);
  const isSelected = !isThumb && !isPresent && WR_STUDIO.selectedBlockId === b.id;
  const stylePos = `left:${_pctX(rect.x)}; top:${_pctY(rect.y)}; width:${_pctX(rect.w)}; height:${_pctY(rect.h)};`;

  let innerHtml = "";
  if (b.type === "image") {
    const hasCap = Boolean(String(b.caption || "").trim());
    innerHtml = `
      <div class="wr-blk-img-wrap ${hasCap ? "has-cap" : ""}">
        ${b.src
          ? `<img src="${b.src}" alt="${_wrEsc(b.caption || "Figure")}" class="wr-blk-img" draggable="false" />`
          : `<div class="wr-blk-img-missing">🖼️ Image placeholder (paste or upload image)</div>`}
        ${hasCap ? `<div class="wr-blk-img-cap">${wrFormatScientificHtml(b.caption)}</div>` : ""}
      </div>
    `;
  } else if (b.type === "bullets") {
    const pt = wrAutoBulletFontPt(b, rect);
    const items = Array.isArray(b.items) ? b.items : [];
    innerHtml = `
      <div class="wr-blk-text-box" style="--wr-pt:${pt};">
        ${b.heading ? `<div class="wr-blk-heading">${wrFormatScientificHtml(b.heading)}</div>` : ""}
        <ul class="wr-blk-bullets">
          ${items.map(it => `<li>${wrFormatScientificHtml(it)}</li>`).join("")}
        </ul>
      </div>
    `;
  } else if (b.type === "table") {
    const headers = Array.isArray(b.headers) ? b.headers : [];
    const rows = Array.isArray(b.rows) ? b.rows : [];
    innerHtml = `
      <div class="wr-blk-table-box">
        ${b.heading ? `<div class="wr-blk-heading">${wrFormatScientificHtml(b.heading)}</div>` : ""}
        <table class="wr-blk-table">
          ${headers.length ? `<thead><tr>${headers.map(h => `<th>${wrFormatScientificHtml(h)}</th>`).join("")}</tr></thead>` : ""}
          <tbody>
            ${rows.map(r => `<tr>${(Array.isArray(r) ? r : []).map(c => `<td>${wrFormatScientificHtml(c)}</td>`).join("")}</tr>`).join("")}
          </tbody>
        </table>
      </div>
    `;
  } else if (b.type === "callout") {
    const acc = b.accent || "green";
    innerHtml = `
      <div class="wr-blk-callout acc-${acc}">
        ${b.heading ? `<div class="wr-blk-callout-hdr">${wrFormatScientificHtml(b.heading)}</div>` : ""}
        <div class="wr-blk-callout-body">${String(b.body || "").split(/\r?\n/).map(l => `<div>${wrFormatScientificHtml(l)}</div>`).join("")}</div>
      </div>
    `;
  }

  const controlsHtml = (!isThumb && !isPresent) ? `
    <div class="wr-blk-quickbar" onclick="event.stopPropagation()">
      <button type="button" title="Move left / earlier" onclick="wrMoveBlock(${slideIdx}, '${b.id}', -1)">←</button>
      <button type="button" title="Move right / later" onclick="wrMoveBlock(${slideIdx}, '${b.id}', 1)">→</button>
      <button type="button" title="Toggle Auto vs Full-Width Span" onclick="wrToggleBlockSpan(${slideIdx}, '${b.id}')">${b.span === "full" ? "◧ Auto" : "▭ Full"}</button>
      <button type="button" title="Delete block" class="danger" onclick="wrDeleteBlock(${slideIdx}, '${b.id}')">✕</button>
    </div>
  ` : "";

  return `
    <div class="wr-blk-slot ${isSelected ? "is-selected" : ""}" style="${stylePos}"
      ${(!isThumb && !isPresent) ? `onclick="event.stopPropagation(); wrSelectBlock('${b.id}')"` : ""}>
      ${controlsHtml}
      ${innerHtml}
    </div>
  `;
}

function wrRenderContentSlideHtml(slide, slideNum, slideIdx, opts = {}) {
  const isThumb = Boolean(opts.thumb);
  const isPresent = Boolean(opts.present);
  const rects = wrComputeBlockRects(slide);

  return `
    <div class="wr-slide-inner wr-content-slide ${isThumb ? "is-thumb" : ""}"
      ${(!isThumb && !isPresent) ? `onclick="wrSelectBlock(null)"` : ""}>
      <!-- Top SKKU Forest Green Header Bar + Golden Yellow Strip -->
      <div class="wr-content-hdr" style="height:${_pctY(0.357)}; background:${WR_TPL.headerGreen};">
        <span class="wr-content-hdr-title">${wrFormatScientificHtml(slide.title || `Slide ${slideNum}`)}</span>
      </div>
      <div class="wr-content-gold" style="top:${_pctY(0.357)}; height:${_pctY(0.042)}; background:${WR_TPL.goldBar};"></div>

      <!-- Auto-Aligned Content Blocks -->
      <div class="wr-content-body">
        ${rects.length ? rects.map(r => wrRenderContentBlockHtml(r, slideIdx, opts)).join("") : (
          (!isThumb && !isPresent) ? `
            <div class="wr-slide-empty-drop">
              <div style="font-size:26px; margin-bottom:6px;">🖼️ 📝 📊</div>
              <div style="font-weight:800; font-size:14px; color:#196B24;">Click a button above to add content — or press <kbd>Ctrl+V</kbd> / Drop images directly here</div>
              <div style="font-size:12px; color:#64748b; margin-top:4px;">Images, text bullets, tables &amp; takeaways are automatically aligned, proportioned, and formatted to match the SKKU DOES template.</div>
            </div>
          ` : ""
        )}
      </div>

      <!-- Exact SKKU DOES Content Slide Footer -->
      <div class="wr-content-footer">
        <img src="${WR_LOGOS.emblem}" alt="SKKU" class="wr-cf-emblem" />
        <div class="wr-cf-line-wrap">
          <div class="wr-cf-hline"></div>
          <div class="wr-cf-pgnum">${slideNum}</div>
        </div>
        <img src="${WR_LOGOS.doesShort}" alt="SKKU DOES" class="wr-cf-does" />
      </div>
    </div>
  `;
}

// ----------------------------------------------------------------------------
// Master Studio UI Render (Filmstrip + 16:9 Stage + Contextual Block Editor)
// ----------------------------------------------------------------------------

function wrStudioRender() {
  const root = document.getElementById("wr-studio-workspace");
  if (!root) return;
  if (!WR_STUDIO.deck) wrLoadDeck();
  const deck = WR_STUDIO.deck;

  if (deck.autoDate) {
    const today = _wrTodayDotDate();
    deck.reportDate = today;
    deck.lastUpdated = today;
  }

  // Update top studio pills
  const dateBadge = document.getElementById("wr-top-date-pill");
  if (dateBadge) dateBadge.textContent = `📅 ${deck.reportDate}${deck.autoDate ? " (Auto GMT+9)" : ""}`;
  const countBadge = document.getElementById("wr-top-count-pill");
  if (countBadge) countBadge.textContent = `${deck.slides.length + 1} slides`;

  // 1. Filmstrip Thumbnails
  const filmEl = document.getElementById("wr-filmstrip-list");
  if (filmEl) {
    const thumbs = [];
    // Slide 1 Cover
    thumbs.push(`
      <div class="wr-thumb-card ${WR_STUDIO.activeSlideIndex === 0 ? "active" : ""}" onclick="wrSelectSlide(0)">
        <div class="wr-thumb-top">
          <span class="wr-thumb-num">Slide 1</span>
          <span class="wr-thumb-tag">Cover</span>
        </div>
        <div class="wr-thumb-stage">${wrRenderCoverSlideHtml(deck, { thumb: true })}</div>
        <div class="wr-thumb-title">${_wrEsc(deck.coverTitle)} (${_wrEsc(deck.reportDate)})</div>
      </div>
    `);
    // Slides 2..N
    deck.slides.forEach((sl, sIdx) => {
      const slideIdx = sIdx + 1;
      const isActive = WR_STUDIO.activeSlideIndex === slideIdx;
      thumbs.push(`
        <div class="wr-thumb-card ${isActive ? "active" : ""}" onclick="wrSelectSlide(${slideIdx})">
          <div class="wr-thumb-top">
            <span class="wr-thumb-num">Slide ${slideIdx + 1}</span>
            <div class="wr-thumb-acts" onclick="event.stopPropagation()">
              <button type="button" title="Move Up" ${sIdx === 0 ? "disabled" : ""} onclick="wrMoveSlide(${sIdx}, -1)">↑</button>
              <button type="button" title="Move Down" ${sIdx === deck.slides.length - 1 ? "disabled" : ""} onclick="wrMoveSlide(${sIdx}, 1)">↓</button>
              <button type="button" title="Duplicate" onclick="wrDuplicateSlide(${sIdx})">⧉</button>
              <button type="button" title="Delete Slide" class="danger" onclick="wrDeleteSlide(${sIdx})">✕</button>
            </div>
          </div>
          <div class="wr-thumb-stage">${wrRenderContentSlideHtml(sl, slideIdx + 1, sIdx, { thumb: true })}</div>
          <div class="wr-thumb-title">${_wrEsc(sl.title || `Slide ${slideIdx + 1}`)} <span style="opacity:0.65;">(${sl.blocks.length})</span></div>
        </div>
      `);
    });
    filmEl.innerHTML = thumbs.join("");
  }

  // 2. Active Slide Toolbar & 16:9 Visual Stage
  const barEl = document.getElementById("wr-stage-action-bar");
  const stageEl = document.getElementById("wr-stage-canvas");
  const editorEl = document.getElementById("wr-contextual-editor");

  if (WR_STUDIO.activeSlideIndex === 0) {
    // COVER SLIDE
    if (barEl) {
      barEl.innerHTML = `
        <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
          <span class="badge badge-amber">Slide 1 / ${deck.slides.length + 1} · Cover &amp; Table of Contents</span>
          <span style="font-size:12px; color:var(--text-muted);">Automatically syncs date &amp; slide outline in SKKU DOES format</span>
        </div>
        <div style="display:flex; gap:6px; flex-wrap:wrap;">
          <button type="button" class="btn btn-primary btn-sm" onclick="wrAddSlide('New Section')">➕ Add Content Slide</button>
        </div>
      `;
    }
    if (stageEl) {
      stageEl.innerHTML = wrRenderCoverSlideHtml(deck, { thumb: false });
    }
    if (editorEl) {
      editorEl.innerHTML = `
        <div class="wr-editor-card">
          <div class="wr-editor-hdr">
            <span style="font-weight:800; font-size:13.5px; color:var(--text-main);">📋 Slide 1 — Cover Information, Auto-Date &amp; Content Overview</span>
            <label class="dash-cust-chk" style="margin:0;">
              <input type="checkbox" ${deck.autoDate ? "checked" : ""} onchange="wrUpdateCoverField('autoDate', this.checked)" />
              <span style="font-size:12px;">Auto-Update Date Today (GMT+9)</span>
            </label>
          </div>
          <div class="wr-cover-form-grid">
            <div class="form-group" style="margin-bottom:0;">
              <label>Presenter Name (Yellow Bold)</label>
              <input type="text" value="${_wrEsc(deck.presenter)}" oninput="wrUpdateCoverField('presenter', this.value)" placeholder="Vu Tien Lam" />
            </div>
            <div class="form-group" style="margin-bottom:0;">
              <label>Cover Title (White Bold)</label>
              <input type="text" value="${_wrEsc(deck.coverTitle)}" oninput="wrUpdateCoverField('coverTitle', this.value)" placeholder="Weekly report" />
            </div>
            <div class="form-group" style="margin-bottom:0;">
              <label>Report Date ${deck.autoDate ? "(Auto-Synced)" : "(Custom)"}</label>
              <input type="date" value="${_wrEsc(_wrDotToIsoDate(deck.reportDate))}" ${deck.autoDate ? "disabled" : ""}
                onchange="wrUpdateCoverField('reportDate', this.value)" />
            </div>
          </div>
          <div class="form-group" style="margin-top:10px; margin-bottom:0;">
            <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px; margin-bottom:4px;">
              <label style="margin:0;">Main Research Topic(s) in "Content:" Box (one bullet per line — chemical formulas like <code>MoSi2N2P2</code> auto-format!)</label>
              <label class="dash-cust-chk" style="margin:0;">
                <input type="checkbox" ${deck.autoSyncCoverOutline ? "checked" : ""} onchange="wrUpdateCoverField('autoSyncCoverOutline', this.checked)" />
                <span style="font-size:11.8px;">Auto-sync slide titles below topics</span>
              </label>
            </div>
            <textarea rows="2" oninput="wrUpdateCoverTopics(this.value)"
              placeholder="e.g. Janus MoSi2N2P2 monolayer with self-defects.">${_wrEsc((deck.coverTopics || []).join("\n"))}</textarea>
          </div>
        </div>
      `;
    }
  } else {
    // CONTENT SLIDE (2..N)
    const sIdx = WR_STUDIO.activeSlideIndex - 1;
    const sl = deck.slides[sIdx];
    if (!sl) {
      WR_STUDIO.activeSlideIndex = 0;
      return wrStudioRender();
    }
    if (barEl) {
      barEl.innerHTML = `
        <div class="wr-stage-title-wrap">
          <span class="badge badge-green" style="flex-shrink:0;">Slide ${sIdx + 2}</span>
          <input type="text" id="wr-active-slide-title-inp" class="wr-slide-title-inp"
            value="${_wrEsc(sl.title)}" placeholder="Slide title (e.g. Simulation models)"
            oninput="wrUpdateSlideTitle(${sIdx}, this.value)" />
          <select class="wr-layout-sel" title="Slide Auto-Layout Mode" onchange="wrUpdateSlideLayout(${sIdx}, this.value)">
            <option value="auto" ${sl.layout === "auto" ? "selected" : ""}>✨ Auto</option>
            <option value="two_col" ${sl.layout === "two_col" ? "selected" : ""}>◫ 2 Cols</option>
            <option value="left_img_right_text" ${sl.layout === "left_img_right_text" ? "selected" : ""}>🖼️ Img + Text</option>
            <option value="top_bottom" ${sl.layout === "top_bottom" ? "selected" : ""}>☰ Stacked</option>
            <option value="grid" ${sl.layout === "grid" ? "selected" : ""}>⊞ Grid</option>
          </select>
        </div>
        <div class="wr-add-content-btns">
          <label class="btn btn-primary btn-sm" style="cursor:pointer; margin:0;" title="Upload image(s) or press Ctrl+V to paste directly">
            🖼️ + Image (Ctrl+V)
            <input type="file" accept="image/*" multiple style="display:none;" onchange="wrHandleImageFileInput(${sIdx}, this)" />
          </label>
          <button type="button" class="btn btn-outline btn-sm" onclick="wrAddBlock(${sIdx}, 'bullets')">📝 + Bullets</button>
          <button type="button" class="btn btn-outline btn-sm" onclick="wrAddBlock(${sIdx}, 'table')">📊 + Table</button>
          <button type="button" class="btn btn-outline btn-sm" onclick="wrAddBlock(${sIdx}, 'callout')">💡 + Highlight</button>
          <button type="button" class="btn btn-outline btn-sm" onclick="wrAutoFormatSlide(${sIdx})" title="Standardize chemical formulas, symbols &amp; spacing">✨ Format</button>
        </div>
      `;
    }
    if (stageEl) {
      stageEl.innerHTML = wrRenderContentSlideHtml(sl, sIdx + 2, sIdx, { thumb: false });
    }
    if (editorEl) {
      const selBlk = sl.blocks.find(b => b.id === WR_STUDIO.selectedBlockId) || sl.blocks[0] || null;
      if (selBlk && WR_STUDIO.selectedBlockId !== selBlk.id) {
        WR_STUDIO.selectedBlockId = selBlk.id;
      }
      editorEl.innerHTML = _wrRenderBlockEditorHtml(sIdx, sl, selBlk);
    }
  }
}
window.wrStudioRender = wrStudioRender;

function _wrRenderBlockEditorHtml(sIdx, sl, blk) {
  if (!blk) {
    return `
      <div class="wr-editor-card wr-editor-empty-hint">
        <span>💡 Tip: Click <strong>🖼️ + Image</strong>, <strong>📝 + Bullets</strong>, <strong>📊 + Table</strong>, or press <strong>Ctrl+V</strong> anywhere to paste screenshots from VESTA, Materials Studio, Origin, or CastAn — they automatically align &amp; resize!</span>
      </div>
    `;
  }
  const bIdx = sl.blocks.findIndex(x => x.id === blk.id);
  const pills = sl.blocks.map((b, i) => {
    const ico = b.type === "image" ? "🖼️" : (b.type === "table" ? "📊" : (b.type === "callout" ? "💡" : "📝"));
    const lbl = b.heading || b.caption || `${b.type.charAt(0).toUpperCase() + b.type.slice(1)} ${i + 1}`;
    return `<button type="button" class="wr-blk-pill ${b.id === blk.id ? "active" : ""}" onclick="wrSelectBlock('${b.id}')">${ico} ${_wrEsc(lbl.slice(0, 26))}</button>`;
  }).join("");

  let bodyHtml = "";
  if (blk.type === "image") {
    bodyHtml = `
      <div class="wr-img-editor-row">
        <div class="form-group" style="flex:1; margin-bottom:0;">
          <label>Figure Caption (auto-centered below image; supports formulas like MoSi2N2P2)</label>
          <input type="text" value="${_wrEsc(blk.caption || "")}" oninput="wrUpdateBlockField(${sIdx}, '${blk.id}', 'caption', this.value)"
            placeholder="e.g. Fig. 1. Atomic structure of Janus MoSi2N2P2 with V_Mo defect" />
        </div>
        <div style="display:flex; gap:6px; align-items:flex-end; flex-shrink:0;">
          <label class="btn btn-outline btn-sm" style="cursor:pointer; margin:0;">
            🔄 Replace Image
            <input type="file" accept="image/*" style="display:none;" onchange="wrReplaceImageBlock(${sIdx}, '${blk.id}', this)" />
          </label>
          <span style="font-size:11px; color:var(--text-muted); padding-bottom:6px;">${blk.wPx || "?"}×${blk.hPx || "?"} px</span>
        </div>
      </div>
    `;
  } else if (blk.type === "bullets") {
    bodyHtml = `
      <div class="form-group" style="margin-bottom:8px;">
        <label>Block Heading (Optional)</label>
        <input type="text" value="${_wrEsc(blk.heading || "")}" oninput="wrUpdateBlockField(${sIdx}, '${blk.id}', 'heading', this.value)"
          placeholder="e.g. Key Simulation Parameters" />
      </div>
      <div class="form-group" style="margin-bottom:0;">
        <label>Bullet Points (one bullet per line — formulas &amp; arrows auto-standardize)</label>
        <textarea rows="4" oninput="wrUpdateBulletsItems(${sIdx}, '${blk.id}', this.value)"
          placeholder="4×4×1 supercell with 20 Å vacuum&#10;PBE + DFT-D3 + SOC (cutoff 500 eV)&#10;Defect formation energy E_f depends on chemical potential">${_wrEsc((blk.items || []).join("\n"))}</textarea>
      </div>
    `;
  } else if (blk.type === "callout") {
    bodyHtml = `
      <div class="grid-2" style="gap:10px; margin-bottom:8px;">
        <div class="form-group" style="margin-bottom:0;">
          <label>Highlight Heading</label>
          <input type="text" value="${_wrEsc(blk.heading || "")}" oninput="wrUpdateBlockField(${sIdx}, '${blk.id}', 'heading', this.value)"
            placeholder="e.g. Key Finding / Next Week Plan" />
        </div>
        <div class="form-group" style="margin-bottom:0;">
          <label>Accent Style</label>
          <select onchange="wrUpdateBlockField(${sIdx}, '${blk.id}', 'accent', this.value)">
            <option value="green" ${(blk.accent || "green") === "green" ? "selected" : ""}>SKKU Green (Primary Finding)</option>
            <option value="amber" ${blk.accent === "amber" ? "selected" : ""}>Warm Amber (Note / Caution)</option>
            <option value="blue" ${blk.accent === "blue" ? "selected" : ""}>Slate Blue (Next Step)</option>
          </select>
        </div>
      </div>
      <div class="form-group" style="margin-bottom:0;">
        <label>Highlight Content</label>
        <textarea rows="3" oninput="wrUpdateBlockField(${sIdx}, '${blk.id}', 'body', this.value)"
          placeholder="Summarize key conclusion or next-week plan...">${_wrEsc(blk.body || "")}</textarea>
      </div>
    `;
  } else if (blk.type === "table") {
    const headers = Array.isArray(blk.headers) ? blk.headers : ["System", "E_g (eV)", "E_f (eV)"];
    const rows = Array.isArray(blk.rows) ? blk.rows : [];
    bodyHtml = `
      <div style="display:flex; justify-content:space-between; align-items:flex-end; gap:8px; flex-wrap:wrap; margin-bottom:8px;">
        <div class="form-group" style="flex:1; min-width:200px; margin-bottom:0;">
          <label>Table Caption / Heading (Optional)</label>
          <input type="text" value="${_wrEsc(blk.heading || "")}" oninput="wrUpdateBlockField(${sIdx}, '${blk.id}', 'heading', this.value)"
            placeholder="e.g. Table 1. Calculated defect formation energies" />
        </div>
        <div style="display:flex; gap:5px; flex-wrap:wrap;">
          <button type="button" class="btn btn-outline btn-sm" onclick="wrTableAddRow(${sIdx}, '${blk.id}')">+ Row</button>
          <button type="button" class="btn btn-outline btn-sm" onclick="wrTableAddCol(${sIdx}, '${blk.id}')">+ Col</button>
          <button type="button" class="btn btn-outline btn-sm" onclick="wrTableImportStructures(${sIdx}, '${blk.id}')" title="Fill table from Crystal Structures DB">💎 Import CIFs</button>
          <button type="button" class="btn btn-outline btn-sm" onclick="wrTablePasteTsv(${sIdx}, '${blk.id}')" title="Paste Excel / Origin TSV">📋 Paste TSV</button>
        </div>
      </div>
      <div style="overflow-x:auto;">
        <table class="wr-edit-table">
          <thead>
            <tr>
              ${headers.map((h, ci) => `
                <th>
                  <div style="display:flex; gap:3px; align-items:center;">
                    <input type="text" value="${_wrEsc(h)}" oninput="wrTableUpdateCell(${sIdx}, '${blk.id}', -1, ${ci}, this.value)" />
                    ${headers.length > 1 ? `<button type="button" class="wr-tbl-del-btn" title="Remove column" onclick="wrTableDelCol(${sIdx}, '${blk.id}', ${ci})">✕</button>` : ""}
                  </div>
                </th>
              `).join("")}
              <th style="width:28px;"></th>
            </tr>
          </thead>
          <tbody>
            ${rows.map((r, ri) => `
              <tr>
                ${headers.map((_, ci) => `
                  <td><input type="text" value="${_wrEsc(r[ci] ?? "")}" oninput="wrTableUpdateCell(${sIdx}, '${blk.id}', ${ri}, ${ci}, this.value)" /></td>
                `).join("")}
                <td><button type="button" class="wr-tbl-del-btn" title="Remove row" onclick="wrTableDelRow(${sIdx}, '${blk.id}', ${ri})">✕</button></td>
              </tr>
            `).join("")}
          </tbody>
        </table>
      </div>
    `;
  }

  return `
    <div class="wr-editor-card">
      <div class="wr-editor-hdr">
        <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
          <span style="font-size:12px; font-weight:800; color:var(--text-secondary);">Blocks on Slide ${sIdx + 2}:</span>
          ${pills}
        </div>
        <div style="display:flex; align-items:center; gap:5px; flex-shrink:0;">
          <button type="button" class="btn btn-outline btn-sm" ${bIdx <= 0 ? "disabled" : ""} onclick="wrMoveBlock(${sIdx}, '${blk.id}', -1)">← Left</button>
          <button type="button" class="btn btn-outline btn-sm" ${bIdx >= sl.blocks.length - 1 ? "disabled" : ""} onclick="wrMoveBlock(${sIdx}, '${blk.id}', 1)">Right →</button>
          <button type="button" class="btn btn-outline btn-sm" onclick="wrToggleBlockSpan(${sIdx}, '${blk.id}')">${blk.span === "full" ? "Width: Full" : "Width: Auto"}</button>
          <button type="button" class="btn btn-danger btn-sm" onclick="wrDeleteBlock(${sIdx}, '${blk.id}')">🗑️ Delete</button>
        </div>
      </div>
      <div style="margin-top:8px;">${bodyHtml}</div>
    </div>
  `;
}

// ----------------------------------------------------------------------------
// Slide & Block Mutations (Live Re-Render + Auto-Save)
// ----------------------------------------------------------------------------

function wrSelectSlide(idx) {
  WR_STUDIO.activeSlideIndex = Math.max(0, Math.min(WR_STUDIO.deck.slides.length, idx));
  WR_STUDIO.selectedBlockId = null;
  wrStudioRender();
}
window.wrSelectSlide = wrSelectSlide;

function wrSelectBlock(blkId) {
  WR_STUDIO.selectedBlockId = blkId;
  wrStudioRender();
}
window.wrSelectBlock = wrSelectBlock;

function wrUpdateCoverField(field, val) {
  if (!WR_STUDIO.deck) return;
  if (field === "reportDate") {
    WR_STUDIO.deck.reportDate = _wrNormalizeDateDot(val);
    WR_STUDIO.deck.lastUpdated = WR_STUDIO.deck.reportDate;
  } else {
    WR_STUDIO.deck[field] = val;
  }
  if (field === "autoDate" && val) {
    const today = _wrTodayDotDate();
    WR_STUDIO.deck.reportDate = today;
    WR_STUDIO.deck.lastUpdated = today;
  }
  // Live update stage & thumbnail without losing input focus for text fields
  if (field === "presenter" || field === "coverTitle") {
    const stageEl = document.getElementById("wr-stage-canvas");
    if (stageEl) stageEl.innerHTML = wrRenderCoverSlideHtml(WR_STUDIO.deck, { thumb: false });
    const firstThumb = document.querySelector("#wr-filmstrip-list .wr-thumb-card .wr-thumb-stage");
    if (firstThumb) firstThumb.innerHTML = wrRenderCoverSlideHtml(WR_STUDIO.deck, { thumb: true });
    const firstTitle = document.querySelector("#wr-filmstrip-list .wr-thumb-card .wr-thumb-title");
    if (firstTitle) firstTitle.textContent = `${WR_STUDIO.deck.coverTitle} (${WR_STUDIO.deck.reportDate})`;
  } else {
    wrStudioRender();
  }
  _wrScheduleAutoSave();
}
window.wrUpdateCoverField = wrUpdateCoverField;

function wrUpdateCoverTopics(text) {
  if (!WR_STUDIO.deck) return;
  WR_STUDIO.deck.coverTopics = String(text || "").split(/\r?\n/);
  const stageEl = document.getElementById("wr-stage-canvas");
  if (stageEl) stageEl.innerHTML = wrRenderCoverSlideHtml(WR_STUDIO.deck, { thumb: false });
  const firstThumb = document.querySelector("#wr-filmstrip-list .wr-thumb-card .wr-thumb-stage");
  if (firstThumb) firstThumb.innerHTML = wrRenderCoverSlideHtml(WR_STUDIO.deck, { thumb: true });
  _wrScheduleAutoSave();
}
window.wrUpdateCoverTopics = wrUpdateCoverTopics;

function wrAddSlide(defaultTitle = "New Section", preset = null) {
  if (!WR_STUDIO.deck) wrLoadDeck();
  const blocks = [];
  if (preset === "table") {
    blocks.push({
      id: _wrUid("b"),
      type: "table",
      heading: "Summary Table",
      headers: ["System / Model", "Method", "Key Result", "Notes"],
      rows: [["MoSi2N2P2 (Pristine)", "PBE + SOC", "E_g = 0.62 eV", "Reference monolayer"]]
    });
  } else if (preset === "discussion") {
    blocks.push({
      id: _wrUid("b"),
      type: "bullets",
      heading: "Key Findings & Interpretation",
      items: ["Summarize major physical trends observed this week.", "Compare calculated properties with literature benchmarks."]
    });
    blocks.push({
      id: _wrUid("b"),
      type: "callout",
      heading: "Next Week Plan",
      accent: "green",
      body: "Complete convergence checks and run SOC band/Berry curvature analysis."
    });
  }
  const sl = { id: _wrUid("s"), title: defaultTitle, layout: "auto", blocks };
  WR_STUDIO.deck.slides.push(sl);
  WR_STUDIO.activeSlideIndex = WR_STUDIO.deck.slides.length;
  WR_STUDIO.selectedBlockId = blocks[0]?.id || null;
  wrStudioRender();
  _wrScheduleAutoSave();
  setTimeout(() => document.getElementById("wr-active-slide-title-inp")?.select(), 40);
}
window.wrAddSlide = wrAddSlide;

function wrMoveSlide(sIdx, delta) {
  const arr = WR_STUDIO.deck.slides;
  const next = sIdx + delta;
  if (next < 0 || next >= arr.length) return;
  const [moved] = arr.splice(sIdx, 1);
  arr.splice(next, 0, moved);
  if (WR_STUDIO.activeSlideIndex === sIdx + 1) WR_STUDIO.activeSlideIndex = next + 1;
  wrStudioRender();
  _wrScheduleAutoSave();
}
window.wrMoveSlide = wrMoveSlide;

function wrDuplicateSlide(sIdx) {
  const arr = WR_STUDIO.deck.slides;
  if (!arr[sIdx]) return;
  const clone = JSON.parse(JSON.stringify(arr[sIdx]));
  clone.id = _wrUid("s");
  clone.title = `${clone.title} (Copy)`;
  clone.blocks = (clone.blocks || []).map(b => ({ ...b, id: _wrUid("b") }));
  arr.splice(sIdx + 1, 0, clone);
  WR_STUDIO.activeSlideIndex = sIdx + 2;
  wrStudioRender();
  _wrScheduleAutoSave();
}
window.wrDuplicateSlide = wrDuplicateSlide;

function wrDeleteSlide(sIdx) {
  const arr = WR_STUDIO.deck.slides;
  if (!arr[sIdx]) return;
  if (arr.length <= 1) {
    if (typeof showToast === "function") showToast("Keep at least 1 content slide in the deck.", "warn");
    return;
  }
  arr.splice(sIdx, 1);
  if (WR_STUDIO.activeSlideIndex > arr.length) WR_STUDIO.activeSlideIndex = arr.length;
  WR_STUDIO.selectedBlockId = null;
  wrStudioRender();
  _wrScheduleAutoSave();
}
window.wrDeleteSlide = wrDeleteSlide;

function wrUpdateSlideTitle(sIdx, title) {
  const sl = WR_STUDIO.deck?.slides?.[sIdx];
  if (!sl) return;
  sl.title = title;
  const hdrTitle = document.querySelector("#wr-stage-canvas .wr-content-hdr-title");
  if (hdrTitle) hdrTitle.innerHTML = wrFormatScientificHtml(title || `Slide ${sIdx + 2}`);
  // Also sync Slide 1 thumbnail live when Cover auto-sync is ON
  const thumbs = document.querySelectorAll("#wr-filmstrip-list .wr-thumb-card");
  if (thumbs[0]) thumbs[0].querySelector(".wr-thumb-stage").innerHTML = wrRenderCoverSlideHtml(WR_STUDIO.deck, { thumb: true });
  if (thumbs[sIdx + 1]) {
    const tEl = thumbs[sIdx + 1].querySelector(".wr-thumb-title");
    if (tEl) tEl.innerHTML = `${_wrEsc(title || `Slide ${sIdx + 2}`)} <span style="opacity:0.65;">(${sl.blocks.length})</span>`;
    const stEl = thumbs[sIdx + 1].querySelector(".wr-thumb-stage .wr-content-hdr-title");
    if (stEl) stEl.innerHTML = wrFormatScientificHtml(title || `Slide ${sIdx + 2}`);
  }
  _wrScheduleAutoSave();
}
window.wrUpdateSlideTitle = wrUpdateSlideTitle;

function wrUpdateSlideLayout(sIdx, layout) {
  const sl = WR_STUDIO.deck?.slides?.[sIdx];
  if (!sl) return;
  sl.layout = layout || "auto";
  wrStudioRender();
  _wrScheduleAutoSave();
}
window.wrUpdateSlideLayout = wrUpdateSlideLayout;

function wrAddBlock(sIdx, type, extra = {}) {
  const sl = WR_STUDIO.deck?.slides?.[sIdx];
  if (!sl) return;
  let blk = { id: _wrUid("b"), type, span: "auto", ...extra };
  if (type === "bullets") {
    blk = {
      id: _wrUid("b"),
      type: "bullets",
      heading: "Key Points",
      items: ["First-principles DFT setup (CASTEP / VASP, PBE + SOC)", "Key physical trend observed in this calculation"],
      span: "auto",
      ...extra
    };
  } else if (type === "table") {
    blk = {
      id: _wrUid("b"),
      type: "table",
      heading: "Calculated Parameters",
      headers: ["Structure / Defect", "E_g (eV)", "E_f (eV)", "Remarks"],
      rows: [
        ["Pristine MoSi2N2P2", "0.62", "0.00", "Direct gap at K"],
        ["V_Mo defect", "0.48", "2.15", "Defect states near VBM"]
      ],
      span: "auto",
      ...extra
    };
  } else if (type === "callout") {
    blk = {
      id: _wrUid("b"),
      type: "callout",
      heading: "Key Takeaway",
      body: "Summarize the primary scientific conclusion or next-week calculation milestone.",
      accent: "green",
      span: "auto",
      ...extra
    };
  }
  sl.blocks.push(blk);
  WR_STUDIO.selectedBlockId = blk.id;
  wrStudioRender();
  _wrScheduleAutoSave();
}
window.wrAddBlock = wrAddBlock;

function wrMoveBlock(sIdx, blkId, delta) {
  const sl = WR_STUDIO.deck?.slides?.[sIdx];
  if (!sl) return;
  const i = sl.blocks.findIndex(b => b.id === blkId);
  const next = i + delta;
  if (i < 0 || next < 0 || next >= sl.blocks.length) return;
  const [moved] = sl.blocks.splice(i, 1);
  sl.blocks.splice(next, 0, moved);
  wrStudioRender();
  _wrScheduleAutoSave();
}
window.wrMoveBlock = wrMoveBlock;

function wrToggleBlockSpan(sIdx, blkId) {
  const sl = WR_STUDIO.deck?.slides?.[sIdx];
  const blk = sl?.blocks?.find(b => b.id === blkId);
  if (!blk) return;
  blk.span = blk.span === "full" ? "auto" : "full";
  wrStudioRender();
  _wrScheduleAutoSave();
}
window.wrToggleBlockSpan = wrToggleBlockSpan;

function wrDeleteBlock(sIdx, blkId) {
  const sl = WR_STUDIO.deck?.slides?.[sIdx];
  if (!sl) return;
  sl.blocks = sl.blocks.filter(b => b.id !== blkId);
  if (WR_STUDIO.selectedBlockId === blkId) WR_STUDIO.selectedBlockId = sl.blocks[0]?.id || null;
  wrStudioRender();
  _wrScheduleAutoSave();
}
window.wrDeleteBlock = wrDeleteBlock;

function _wrRefreshStageOnly(sIdx) {
  const sl = WR_STUDIO.deck?.slides?.[sIdx];
  if (!sl) return;
  const stageEl = document.getElementById("wr-stage-canvas");
  if (stageEl) stageEl.innerHTML = wrRenderContentSlideHtml(sl, sIdx + 2, sIdx, { thumb: false });
  const thumbs = document.querySelectorAll("#wr-filmstrip-list .wr-thumb-card");
  if (thumbs[sIdx + 1]) {
    thumbs[sIdx + 1].querySelector(".wr-thumb-stage").innerHTML = wrRenderContentSlideHtml(sl, sIdx + 2, sIdx, { thumb: true });
  }
}

function wrUpdateBlockField(sIdx, blkId, field, value) {
  const blk = WR_STUDIO.deck?.slides?.[sIdx]?.blocks?.find(b => b.id === blkId);
  if (!blk) return;
  blk[field] = value;
  _wrRefreshStageOnly(sIdx);
  _wrScheduleAutoSave();
}
window.wrUpdateBlockField = wrUpdateBlockField;

function wrUpdateBulletsItems(sIdx, blkId, rawText) {
  const blk = WR_STUDIO.deck?.slides?.[sIdx]?.blocks?.find(b => b.id === blkId);
  if (!blk) return;
  blk.items = String(rawText || "").split(/\r?\n/).filter(l => l.trim().length > 0);
  _wrRefreshStageOnly(sIdx);
  _wrScheduleAutoSave();
}
window.wrUpdateBulletsItems = wrUpdateBulletsItems;

// Table Editing Helpers
function wrTableUpdateCell(sIdx, blkId, rIdx, cIdx, val) {
  const blk = WR_STUDIO.deck?.slides?.[sIdx]?.blocks?.find(b => b.id === blkId);
  if (!blk) return;
  if (rIdx === -1) blk.headers[cIdx] = val;
  else if (blk.rows[rIdx]) blk.rows[rIdx][cIdx] = val;
  _wrRefreshStageOnly(sIdx);
  _wrScheduleAutoSave();
}
window.wrTableUpdateCell = wrTableUpdateCell;

function wrTableAddRow(sIdx, blkId) {
  const blk = WR_STUDIO.deck?.slides?.[sIdx]?.blocks?.find(b => b.id === blkId);
  if (!blk) return;
  blk.rows.push((blk.headers || []).map(() => ""));
  wrStudioRender();
  _wrScheduleAutoSave();
}
window.wrTableAddRow = wrTableAddRow;

function wrTableDelRow(sIdx, blkId, rIdx) {
  const blk = WR_STUDIO.deck?.slides?.[sIdx]?.blocks?.find(b => b.id === blkId);
  if (!blk) return;
  blk.rows.splice(rIdx, 1);
  wrStudioRender();
  _wrScheduleAutoSave();
}
window.wrTableDelRow = wrTableDelRow;

function wrTableAddCol(sIdx, blkId) {
  const blk = WR_STUDIO.deck?.slides?.[sIdx]?.blocks?.find(b => b.id === blkId);
  if (!blk) return;
  blk.headers.push(`Col ${blk.headers.length + 1}`);
  blk.rows.forEach(r => r.push(""));
  wrStudioRender();
  _wrScheduleAutoSave();
}
window.wrTableAddCol = wrTableAddCol;

function wrTableDelCol(sIdx, blkId, cIdx) {
  const blk = WR_STUDIO.deck?.slides?.[sIdx]?.blocks?.find(b => b.id === blkId);
  if (!blk || blk.headers.length <= 1) return;
  blk.headers.splice(cIdx, 1);
  blk.rows.forEach(r => r.splice(cIdx, 1));
  wrStudioRender();
  _wrScheduleAutoSave();
}
window.wrTableDelCol = wrTableDelCol;

function wrTableImportStructures(sIdx, blkId) {
  const blk = WR_STUDIO.deck?.slides?.[sIdx]?.blocks?.find(b => b.id === blkId);
  const structs = Array.isArray(window.STATE?.structures) ? window.STATE.structures : [];
  if (!blk || !structs.length) {
    if (typeof showToast === "function") showToast("No crystal structures available in your library yet.", "warn");
    return;
  }
  blk.heading = "DFT Calculated Crystal Structures";
  blk.headers = ["Formula", "Space Group", "Code / Func.", "a, b, c (Å)", "E_g (eV)"];
  blk.rows = structs.slice(0, 8).map(s => [
    String(s.chemical_formula || s.name || ""),
    String(s.space_group || s.crystal_system || ""),
    `${s.dft_code || "DFT"} (${s.dft_functional || "PBE"})`,
    `${Number(s.a || 0).toFixed(2)}, ${Number(s.b || 0).toFixed(2)}, ${Number(s.c || 0).toFixed(2)}`,
    `${Number(s.bandgap_ev || 0).toFixed(2)}`
  ]);
  wrStudioRender();
  _wrScheduleAutoSave();
  if (typeof showToast === "function") showToast(`💎 Imported ${blk.rows.length} crystal structures into table!`, "success");
}
window.wrTableImportStructures = wrTableImportStructures;

function wrTablePasteTsv(sIdx, blkId) {
  const blk = WR_STUDIO.deck?.slides?.[sIdx]?.blocks?.find(b => b.id === blkId);
  if (!blk) return;
  const raw = prompt("Paste tab-separated (Excel/Origin) or comma-separated table rows (first row = headers):");
  if (!raw || !raw.trim()) return;
  const lines = raw.trim().split(/\r?\n/).map(l => l.includes("\t") ? l.split("\t") : l.split(","));
  if (lines.length < 1) return;
  const cols = Math.max(...lines.map(r => r.length));
  blk.headers = lines[0].map(c => wrStandardizeScientificText(c));
  while (blk.headers.length < cols) blk.headers.push("");
  blk.rows = lines.slice(1).map(r => {
    const row = r.map(c => wrStandardizeScientificText(c));
    while (row.length < cols) row.push("");
    return row;
  });
  wrStudioRender();
  _wrScheduleAutoSave();
}
window.wrTablePasteTsv = wrTablePasteTsv;

// ----------------------------------------------------------------------------
// Image Upload, Drag-and-Drop & Instant Ctrl+V Clipboard Paste (Auto-Sized!)
// ----------------------------------------------------------------------------

function _wrOptimizeImageFile(fileOrBlob, cb) {
  const reader = new FileReader();
  reader.onload = () => {
    const rawUrl = String(reader.result || "");
    if (!rawUrl) return;
    const img = new Image();
    img.onload = () => {
      try {
        const maxDim = 1500;
        const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
        const w = Math.max(1, Math.round((img.width || 800) * scale));
        const h = Math.max(1, Math.round((img.height || 600) * scale));
        const c = document.createElement("canvas");
        c.width = w;
        c.height = h;
        const ctx = c.getContext("2d");
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(img, 0, 0, w, h);
        // Preserve PNG transparency for diagrams/screenshots unless very large (> 450 KB)
        let dataUrl = c.toDataURL("image/png");
        if (dataUrl.length > 520000) {
          // Fill white background before JPEG fallback so transparent PNGs don't turn black
          const c2 = document.createElement("canvas");
          c2.width = w; c2.height = h;
          const ctx2 = c2.getContext("2d");
          ctx2.fillStyle = "#FFFFFF";
          ctx2.fillRect(0, 0, w, h);
          ctx2.drawImage(c, 0, 0);
          dataUrl = c2.toDataURL("image/jpeg", 0.90);
        }
        cb({ src: dataUrl, wPx: w, hPx: h });
      } catch (e) {
        cb({ src: rawUrl, wPx: img.width || 800, hPx: img.height || 600 });
      }
    };
    img.src = rawUrl;
  };
  reader.readAsDataURL(fileOrBlob);
}

function wrInsertImageBlobOntoActiveSlide(blob, suggestedCaption = "") {
  if (!WR_STUDIO.deck) wrLoadDeck();
  // If user pastes while on Slide 1 (Cover), jump smoothly to Slide 2!
  if (WR_STUDIO.activeSlideIndex === 0) {
    if (!WR_STUDIO.deck.slides.length) {
      WR_STUDIO.deck.slides.push({ id: _wrUid("s"), title: "Simulation Results", layout: "auto", blocks: [] });
    }
    WR_STUDIO.activeSlideIndex = 1;
  }
  const sIdx = WR_STUDIO.activeSlideIndex - 1;
  const sl = WR_STUDIO.deck.slides[sIdx];
  if (!sl) return;
  _wrOptimizeImageFile(blob, ({ src, wPx, hPx }) => {
    const figNum = sl.blocks.filter(b => b.type === "image").length + 1;
    const cap = suggestedCaption || `Fig. ${figNum}. ${sl.title || "Result"}`;
    const blk = { id: _wrUid("img"), type: "image", src, wPx, hPx, caption: cap, span: "auto" };
    sl.blocks.push(blk);
    WR_STUDIO.selectedBlockId = blk.id;
    wrStudioRender();
    _wrScheduleAutoSave();
    if (typeof showToast === "function") {
      showToast(`🖼️ Added figure to Slide ${sIdx + 2} (${wPx}×${hPx} px) — auto-aligned!`, "success");
    }
  });
}

function wrHandleImageFileInput(sIdx, inputEl) {
  const files = Array.from(inputEl?.files || []).filter(f => /^image\//i.test(f.type));
  if (!files.length) return;
  WR_STUDIO.activeSlideIndex = sIdx + 1;
  files.forEach(f => {
    const cleanName = f.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ");
    wrInsertImageBlobOntoActiveSlide(f, cleanName);
  });
  inputEl.value = "";
}
window.wrHandleImageFileInput = wrHandleImageFileInput;

function wrReplaceImageBlock(sIdx, blkId, inputEl) {
  const file = inputEl?.files?.[0];
  const blk = WR_STUDIO.deck?.slides?.[sIdx]?.blocks?.find(b => b.id === blkId);
  if (!file || !blk) return;
  _wrOptimizeImageFile(file, ({ src, wPx, hPx }) => {
    blk.src = src;
    blk.wPx = wPx;
    blk.hPx = hPx;
    wrStudioRender();
    _wrScheduleAutoSave();
    if (typeof showToast === "function") showToast(`🔄 Replaced figure (${wPx}×${hPx} px)!`, "success");
  });
  inputEl.value = "";
}
window.wrReplaceImageBlock = wrReplaceImageBlock;

function wrHandleStageDragOver(ev) {
  ev.preventDefault();
  ev.currentTarget.classList.add("is-dragover");
}
function wrHandleStageDragLeave(ev) {
  ev.currentTarget.classList.remove("is-dragover");
}
function wrHandleStageDrop(ev) {
  ev.preventDefault();
  ev.currentTarget.classList.remove("is-dragover");
  const files = Array.from(ev.dataTransfer?.files || []).filter(f => /^image\//i.test(f.type));
  if (!files.length) return;
  files.forEach(f => {
    const cleanName = f.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ");
    wrInsertImageBlobOntoActiveSlide(f, cleanName);
  });
}
window.wrHandleStageDragOver = wrHandleStageDragOver;
window.wrHandleStageDragLeave = wrHandleStageDragLeave;
window.wrHandleStageDrop = wrHandleStageDrop;

// Global Ctrl+V Image Paste Listener when Weekly Report tab is active
function _wrBindGlobalPaste() {
  if (WR_STUDIO.pasteBound) return;
  WR_STUDIO.pasteBound = true;
  document.addEventListener("paste", (ev) => {
    const pane = document.getElementById("tab-weekly-report");
    if (!pane || !pane.classList.contains("active")) return;
    const items = Array.from(ev.clipboardData?.items || []);
    const imgItems = items.filter(it => it.kind === "file" && /^image\//i.test(it.type));
    if (!imgItems.length) return; // Allow normal text pasting inside inputs/textareas!
    ev.preventDefault();
    imgItems.forEach(it => {
      const blob = it.getAsFile();
      if (blob) wrInsertImageBlobOntoActiveSlide(blob, "");
    });
  });
}

// ----------------------------------------------------------------------------
// Auto-Format Standardization & Database Auto-Fill
// ----------------------------------------------------------------------------

function wrAutoFormatSlide(sIdx, silent = false) {
  const sl = WR_STUDIO.deck?.slides?.[sIdx];
  if (!sl) return;
  sl.title = wrStandardizeScientificText(sl.title || `Slide ${sIdx + 2}`);
  sl.layout = "auto";
  (sl.blocks || []).forEach(b => {
    b.span = "auto";
    if (b.heading) b.heading = wrStandardizeScientificText(b.heading);
    if (b.caption) b.caption = wrStandardizeScientificText(b.caption);
    if (b.type === "bullets" && Array.isArray(b.items)) {
      b.items = b.items.map(it => wrStandardizeScientificText(it.replace(/^[•▪\-*]\s*/, ""))).filter(Boolean);
    } else if (b.type === "callout" && b.body) {
      b.body = String(b.body).split(/\r?\n/).map(l => wrStandardizeScientificText(l)).filter(Boolean).join("\n");
    } else if (b.type === "table") {
      b.headers = (b.headers || []).map(h => wrStandardizeScientificText(h));
      b.rows = (b.rows || []).map(r => (Array.isArray(r) ? r : []).map(c => wrStandardizeScientificText(c)));
    }
  });
  if (!silent) {
    wrStudioRender();
    _wrScheduleAutoSave();
    if (typeof showToast === "function") showToast(`✨ Standardized layout, alignment & scientific formatting on Slide ${sIdx + 2}!`, "success");
  }
}
window.wrAutoFormatSlide = wrAutoFormatSlide;

function wrAutoFormatAllSlides() {
  if (!WR_STUDIO.deck) return;
  const d = WR_STUDIO.deck;
  d.coverTitle = wrStandardizeScientificText(d.coverTitle || "Weekly report");
  d.coverTopics = (d.coverTopics || []).map(t => wrStandardizeScientificText(t)).filter(Boolean);
  if (d.autoDate) {
    const today = _wrTodayDotDate();
    d.reportDate = today;
    d.lastUpdated = today;
  }
  d.slides.forEach((_, i) => wrAutoFormatSlide(i, true));
  wrStudioRender();
  wrSaveDeck(false);
  if (typeof showToast === "function") {
    showToast(`✨ Standardized all ${d.slides.length + 1} slides (margins, sizes, formulas & date ${d.reportDate})!`, "success");
  }
}
window.wrAutoFormatAllSlides = wrAutoFormatAllSlides;

function wrAutoFillFromDb(silent = false) {
  if (!WR_STUDIO.deck) wrLoadDeck();
  const d = WR_STUDIO.deck;
  const today = _wrTodayDotDate();
  d.presenter = _wrDefaultPresenter();
  d.reportDate = today;
  d.lastUpdated = today;
  d.autoDate = true;

  const structs = Array.isArray(window.STATE?.structures) ? window.STATE.structures : [];
  const papers = (Array.isArray(window.STATE?.papers) ? window.STATE.papers : []).filter(p => !p.in_trash);
  const sched = Array.isArray(window.STATE?.schedule) ? window.STATE.schedule : [];

  if (!silent) {
    // Build fresh structured scientific slides from live database
    const topFormula = structs[0]?.chemical_formula || "Janus MoSi2N2P2";
    d.coverTopics = [`${topFormula} first-principles DFT investigation & weekly progress.`];
    const nextSlides = [];

    // Slide 2: Simulation models & Structures table
    const s2Blocks = [];
    if (structs.length) {
      s2Blocks.push({
        id: _wrUid("b"),
        type: "table",
        heading: `Modeled Crystal Structures (${structs.length} systems)`,
        headers: ["Formula", "Space Group", "Code / Func.", "a, b, c (Å)", "E_g (eV)"],
        rows: structs.slice(0, 7).map(s => [
          String(s.chemical_formula || s.name || ""),
          String(s.space_group || s.crystal_system || ""),
          `${s.dft_code || "DFT"} (${s.dft_functional || "PBE"})`,
          `${Number(s.a || 0).toFixed(2)}, ${Number(s.b || 0).toFixed(2)}, ${Number(s.c || 0).toFixed(2)}`,
          `${Number(s.bandgap_ev || 0).toFixed(2)}`
        ]),
        span: "auto"
      });
    }
    nextSlides.push({ id: _wrUid("s"), title: "Simulation models", layout: "auto", blocks: s2Blocks });

    // Slide 3: Key Results & Literature Benchmark
    const s3Blocks = [];
    if (papers.length) {
      s3Blocks.push({
        id: _wrUid("b"),
        type: "bullets",
        heading: "Literature Benchmarking & References",
        items: papers.slice(0, 5).map(p => `${p.title} — ${p.journal || ""} (${p.year || ""})`),
        span: "auto"
      });
    } else {
      s3Blocks.push({
        id: _wrUid("b"),
        type: "bullets",
        heading: "Calculated Energetics & Electronic Structure",
        items: structs.slice(0, 5).map(s => `${s.chemical_formula}: ${s.dft_code || "DFT"} (${s.dft_functional || "PBE"}), E_g = ${Number(s.bandgap_ev || 0).toFixed(2)} eV. ${s.notes || ""}`.trim()),
        span: "auto"
      });
    }
    nextSlides.push({ id: _wrUid("s"), title: "Formation Energies & Results", layout: "auto", blocks: s3Blocks });

    // Slide 4: Discussion & Next Week Schedule
    const upcoming = sched.filter(e => e.status !== "Completed").slice(0, 4);
    nextSlides.push({
      id: _wrUid("s"),
      title: "Discussion",
      layout: "auto",
      blocks: [
        {
          id: _wrUid("b"),
          type: "bullets",
          heading: "Key Findings & Technical Discussion",
          items: [
            "Structural relaxation converged cleanly across all modeled supercells.",
            "Compare defect stability and spin-orbit splitting under external electric field."
          ],
          span: "auto"
        },
        {
          id: _wrUid("b"),
          type: "callout",
          heading: "Next Week Plan & Milestones",
          accent: "green",
          body: upcoming.length
            ? upcoming.map(e => `• [${e.start_date}] ${e.title} (${e.instrument_or_location || "Lab"})`).join("\n")
            : "• Complete hybrid functional / SOC band & Berry curvature calculations.\n• Prepare publication-grade figures for manuscript.",
          span: "auto"
        }
      ]
    });

    d.slides = nextSlides;
    WR_STUDIO.activeSlideIndex = 0;
    WR_STUDIO.selectedBlockId = null;
    wrAutoFormatAllSlides();
    if (typeof showToast === "function") {
      showToast("🔄 Auto-filled Weekly Report from Crystal Structures, Literature & Schedule!", "success");
    }
  } else {
    wrStudioRender();
  }
}
window.wrAutoFillFromDb = wrAutoFillFromDb;

function wrResetToTemplate() {
  if (!confirm("Reset Weekly Report to the clean 4-slide SKKU DOES template?")) return;
  WR_STUDIO.deck = wrCreateDefaultDeck();
  WR_STUDIO.activeSlideIndex = 0;
  WR_STUDIO.selectedBlockId = null;
  wrStudioRender();
  wrSaveDeck(false);
  if (typeof showToast === "function") showToast("↺ Reset to clean 4-slide SKKU DOES Weekly Report template.", "info");
}
window.wrResetToTemplate = wrResetToTemplate;

// ----------------------------------------------------------------------------
// Full-Screen 16:9 Presentation Preview Modal
// ----------------------------------------------------------------------------

function wrOpenPresentModal(startIdx = null) {
  if (!WR_STUDIO.deck) wrLoadDeck();
  WR_STUDIO.presentIndex = startIdx !== null ? startIdx : WR_STUDIO.activeSlideIndex;
  const modal = document.getElementById("wr-present-modal");
  if (!modal) return;
  _wrRenderPresentSlide();
  modal.classList.add("open");
}
window.wrOpenPresentModal = wrOpenPresentModal;

function wrStepPresentSlide(delta) {
  if (!WR_STUDIO.deck) return;
  const total = WR_STUDIO.deck.slides.length + 1;
  WR_STUDIO.presentIndex = Math.max(0, Math.min(total - 1, WR_STUDIO.presentIndex + delta));
  _wrRenderPresentSlide();
}
window.wrStepPresentSlide = wrStepPresentSlide;

function _wrRenderPresentSlide() {
  const host = document.getElementById("wr-present-stage");
  const ind = document.getElementById("wr-present-counter");
  const deck = WR_STUDIO.deck;
  if (!host || !deck) return;
  const idx = WR_STUDIO.presentIndex;
  const total = deck.slides.length + 1;
  if (ind) ind.textContent = `Slide ${idx + 1} / ${total}`;
  if (idx === 0) {
    host.innerHTML = wrRenderCoverSlideHtml(deck, { present: true });
  } else {
    const sl = deck.slides[idx - 1];
    host.innerHTML = sl ? wrRenderContentSlideHtml(sl, idx + 1, idx - 1, { present: true }) : "";
  }
}

document.addEventListener("keydown", (ev) => {
  const modal = document.getElementById("wr-present-modal");
  if (!modal || !modal.classList.contains("open")) return;
  if (ev.key === "ArrowRight" || ev.key === "PageDown" || ev.key === " ") {
    ev.preventDefault(); wrStepPresentSlide(1);
  } else if (ev.key === "ArrowLeft" || ev.key === "PageUp") {
    ev.preventDefault(); wrStepPresentSlide(-1);
  } else if (ev.key === "Escape") {
    modal.classList.remove("open");
  }
});

// ----------------------------------------------------------------------------
// Pixel-Faithful SKKU DOES PowerPoint (.pptx) Export via PptxGenJS (LAYOUT_WIDE)
// ----------------------------------------------------------------------------

function _wrEnsurePptxGenJS() {
  if (window.PptxGenJS) return Promise.resolve(window.PptxGenJS);
  const urls = [
    "https://cdn.jsdelivr.net/gh/gitbrent/pptxgenjs@3.12.0/dist/pptxgen.bundle.js",
    "https://cdn.jsdelivr.net/npm/pptxgenjs@3.12.0/dist/pptxgen.bundle.js"
  ];
  return new Promise((resolve, reject) => {
    let idx = 0;
    const tryNext = () => {
      if (window.PptxGenJS) return resolve(window.PptxGenJS);
      if (idx >= urls.length) return reject(new Error("PptxGenJS library could not be loaded."));
      const s = document.createElement("script");
      s.src = urls[idx++];
      s.onload = () => window.PptxGenJS ? resolve(window.PptxGenJS) : tryNext();
      s.onerror = tryNext;
      document.head.appendChild(s);
    };
    tryNext();
  });
}

async function wrExportPptx() {
  const btn = document.getElementById("export-pptx-btn");
  const prevLabel = btn ? btn.innerHTML : "";
  if (btn) { btn.disabled = true; btn.innerHTML = "⏳ Generating SKKU .pptx..."; }
  try {
    const PptxGen = await _wrEnsurePptxGenJS();
    if (!WR_STUDIO.deck) wrLoadDeck();
    const deck = WR_STUDIO.deck;

    // Auto-update date immediately before export when enabled
    const today = _wrTodayDotDate();
    if (deck.autoDate) {
      deck.reportDate = today;
      deck.lastUpdated = today;
    } else {
      deck.lastUpdated = today;
    }
    wrStudioRender();
    wrSaveDeck(false);

    const pptx = new PptxGen();
    pptx.layout = "LAYOUT_WIDE"; // Exact 13.3333" × 7.5000" matching uploaded SKKU template!
    pptx.author = deck.presenter;
    pptx.company = "SKKU Department of Energy Science (DOES)";
    pptx.title = `${deck.coverTitle} (${deck.reportDate})`;

    const rectShape = pptx.ShapeType?.rect || "rect";
    const roundRectShape = pptx.ShapeType?.roundRect || "roundRect";
    const lineShape = pptx.ShapeType?.line || "line";

    // ========================================================================
    // SLIDE 1: EXACT SKKU DOES COVER SLIDE
    // ========================================================================
    const s1 = pptx.addSlide();
    s1.background = { color: "FAF9F5" };

    // Left Lime Green Sidebar (x=0, y=0, w=4.835, h=7.500, #8DC63F)
    s1.addShape(rectShape, {
      x: 0, y: 0, w: 4.835, h: 7.5,
      fill: { color: "8DC63F" },
      line: { type: "none" }
    });

    // Presenter Name (Bold 28pt Yellow #FFFF00)
    s1.addText(deck.presenter, {
      x: 0.16, y: 2.507, w: 4.405, h: 0.55,
      fontFace: "Arial", fontSize: 28, bold: true, color: "FFFF00",
      align: "center", valign: "middle"
    });

    // Title + Auto Date (Bold 36pt White #FFFFFF)
    s1.addText(`${deck.coverTitle}\n(${deck.reportDate})`, {
      x: 0.16, y: 3.12, w: 4.405, h: 1.98,
      fontFace: "Arial", fontSize: 36, bold: true, color: "FFFFFF",
      align: "center", valign: "middle", lineSpacingMultiple: 1.08
    });

    // Right "Content:" Label
    s1.addText("Content:", {
      x: 5.002, y: 0.72, w: 8.025, h: 0.35,
      fontFace: "Arial", fontSize: 14, bold: true, color: "000000",
      align: "center", valign: "middle"
    });

    // Rounded Outline Green Content Box
    const coverItems = wrGetCoverContentItems(deck);
    const boxH = Math.min(5.25, Math.max(2.55, 0.72 + coverItems.length * 0.44));
    s1.addShape(roundRectShape, {
      x: 5.002, y: 1.129, w: 8.025, h: boxH,
      rectRadius: 0.14,
      fill: { color: "FAF9F5" },
      line: { color: "8DC63F", width: 1.5 }
    });

    if (coverItems.length) {
      const contentRuns = [];
      coverItems.forEach((it, idx) => {
        const isSub = it.level === 1;
        const prefix = isSub ? "      –  " : "▪  ";
        const base = {
          fontFace: "Arial",
          fontSize: isSub ? 14 : 16,
          color: isSub ? "374151" : "000000",
          bold: false
        };
        contentRuns.push({ text: prefix, options: { ...base, bold: !isSub, color: isSub ? "4EA72E" : "000000" } });
        const lineRuns = wrToPptxRuns(it.text, base);
        if (idx < coverItems.length - 1) {
          lineRuns[lineRuns.length - 1].options.breakLine = true;
        }
        contentRuns.push(...lineRuns);
      });
      s1.addText(contentRuns, {
        x: 5.26, y: 1.32, w: 7.52, h: boxH - 0.34,
        valign: "top",
        paraSpaceAfter: 6,
        lineSpacingMultiple: 1.22
      });
    }

    // Slide 1 Footer: SKKU Emblem + Gray Divider + SKKU DOES Full Logo + Green Rule + Last Updated + Page "1"
    s1.addImage({ data: WR_LOGOS.emblem, x: 4.923, y: 6.783, w: 0.699, h: 0.646 });
    s1.addShape(lineShape, {
      x: 5.69, y: 6.835, w: 0, h: 0.54,
      line: { color: "7F7F7F", width: 1 }
    });
    s1.addImage({ data: WR_LOGOS.doesFull, x: 5.775, y: 6.835, w: 2.86, h: 0.558 });

    // Horizontal Green Footer Line
    s1.addShape(lineShape, {
      x: 8.75, y: 6.981, w: 4.18, h: 0,
      line: { color: "4EA72E", width: 1 }
    });

    // Last updated: YYYY.MM.DD
    s1.addText([
      { text: "Last updated", options: { fontFace: "Arial", fontSize: 10, italic: true, color: "000000" } },
      { text: `: ${deck.lastUpdated}`, options: { fontFace: "Arial", fontSize: 10, italic: false, color: "000000" } }
    ], {
      x: 10.45, y: 6.71, w: 2.48, h: 0.26,
      align: "right", valign: "bottom"
    });

    // Slide Number "1"
    s1.addText("1", {
      x: 12.05, y: 7.01, w: 0.88, h: 0.34,
      fontFace: "Arial", fontSize: 12, color: "595959",
      align: "right", valign: "middle"
    });

    // ========================================================================
    // SLIDES 2..N: EXACT SKKU DOES CONTENT SLIDES
    // ========================================================================
    deck.slides.forEach((sl, sIdx) => {
      const slideNum = sIdx + 2;
      const slide = pptx.addSlide();
      slide.background = { color: "FFFFFF" };

      // Top Forest Green Header Bar (#196B24, h=0.357")
      slide.addShape(rectShape, {
        x: 0, y: 0, w: WR_SLIDE_W, h: 0.357,
        fill: { color: "196B24" },
        line: { type: "none" }
      });

      // Header Title (Bold 20pt White)
      slide.addText(wrToPptxRuns(sl.title || `Slide ${slideNum}`, {
        fontFace: "Arial", fontSize: 20, bold: true, color: "FFFFFF"
      }), {
        x: 0.16, y: 0.015, w: 12.6, h: 0.33,
        align: "left", valign: "middle", margin: 0
      });

      // Golden-Yellow Accent Line (#FFC000, 3pt)
      slide.addShape(rectShape, {
        x: 0, y: 0.357, w: WR_SLIDE_W, h: 0.042,
        fill: { color: "FFC000" },
        line: { type: "none" }
      });

      // Render Auto-Aligned Blocks using EXACT same coordinate engine as live preview!
      const rects = wrComputeBlockRects(sl);
      rects.forEach(rect => {
        const b = rect.block;
        if (b.type === "image" && b.src) {
          const hasCap = Boolean(String(b.caption || "").trim());
          const fit = wrFitImageRect(rect, b.wPx, b.hPx, hasCap);
          slide.addImage({
            data: b.src,
            x: fit.x, y: fit.y, w: fit.w, h: fit.h
          });
          if (hasCap) {
            slide.addText(wrToPptxRuns(b.caption, {
              fontFace: "Arial", fontSize: 11.5, italic: true, color: "374151"
            }), {
              x: rect.x, y: fit.capY, w: rect.w, h: fit.capH,
              align: "center", valign: "middle", margin: 0
            });
          }
        } else if (b.type === "bullets") {
          const pt = wrAutoBulletFontPt(b, rect);
          let curY = rect.y;
          let availH = rect.h;
          if (b.heading) {
            slide.addText(wrToPptxRuns(b.heading, {
              fontFace: "Arial", fontSize: Math.min(18, pt + 2), bold: true, color: "196B24"
            }), {
              x: rect.x, y: curY, w: rect.w, h: 0.38,
              valign: "middle", margin: 2
            });
            curY += 0.40;
            availH = Math.max(0.5, rect.h - 0.40);
          }
          const items = Array.isArray(b.items) ? b.items : [];
          if (items.length) {
            const runs = [];
            items.forEach((it, idx) => {
              const base = { fontFace: "Arial", fontSize: pt, color: "111827" };
              runs.push({ text: "▪  ", options: { ...base, color: "196B24", bold: true } });
              const lineRuns = wrToPptxRuns(it, base);
              if (idx < items.length - 1) lineRuns[lineRuns.length - 1].options.breakLine = true;
              runs.push(...lineRuns);
            });
            slide.addText(runs, {
              x: rect.x + 0.04, y: curY, w: rect.w - 0.08, h: availH,
              valign: "top", paraSpaceAfter: 6, lineSpacingMultiple: 1.18
            });
          }
        } else if (b.type === "table") {
          let curY = rect.y;
          if (b.heading) {
            slide.addText(wrToPptxRuns(b.heading, {
              fontFace: "Arial", fontSize: 13.5, bold: true, color: "196B24"
            }), {
              x: rect.x, y: curY, w: rect.w, h: 0.34,
              valign: "middle", margin: 2
            });
            curY += 0.36;
          }
          const headers = Array.isArray(b.headers) ? b.headers : [];
          const rows = Array.isArray(b.rows) ? b.rows : [];
          const tblFont = (headers.length >= 5 || rows.length >= 6) ? 10.5 : 12;
          const tblRows = [];
          if (headers.length) {
            tblRows.push(headers.map(h => ({
              text: wrToPptxRuns(h, { fontFace: "Arial", fontSize: tblFont, bold: true, color: "FFFFFF" }),
              options: { fill: { color: "196B24" }, valign: "middle", align: "center" }
            })));
          }
          rows.forEach((r, ri) => {
            tblRows.push(headers.map((_, ci) => ({
              text: wrToPptxRuns(r[ci] ?? "", { fontFace: "Arial", fontSize: tblFont, color: "111827" }),
              options: { fill: { color: ri % 2 === 0 ? "FFFFFF" : "F4F8F2" }, valign: "middle" }
            })));
          });
          if (tblRows.length) {
            slide.addTable(tblRows, {
              x: rect.x, y: curY, w: rect.w,
              border: { pt: 0.75, color: "CBD5E1" },
              margin: [4, 6, 4, 6],
              autoPage: false
            });
          }
        } else if (b.type === "callout") {
          const palMap = {
            green: { bg: "F4F9F0", border: "8DC63F", hdr: "196B24" },
            amber: { bg: "FFFBEB", border: "F59E0B", hdr: "B45309" },
            blue:  { bg: "F0F9FF", border: "0284C7", hdr: "0369A1" }
          };
          const pal = palMap[b.accent || "green"] || palMap.green;
          slide.addShape(roundRectShape, {
            x: rect.x, y: rect.y, w: rect.w, h: rect.h,
            rectRadius: 0.08,
            fill: { color: pal.bg },
            line: { color: pal.border, width: 1.5 }
          });
          let cy = rect.y + 0.12;
          if (b.heading) {
            slide.addText(wrToPptxRuns(b.heading, {
              fontFace: "Arial", fontSize: 14, bold: true, color: pal.hdr
            }), {
              x: rect.x + 0.18, y: cy, w: rect.w - 0.36, h: 0.34,
              valign: "middle", margin: 0
            });
            cy += 0.38;
          }
          const lines = String(b.body || "").split(/\r?\n/).filter(Boolean);
          if (lines.length) {
            const runs = [];
            lines.forEach((l, li) => {
              const r = wrToPptxRuns(l, { fontFace: "Arial", fontSize: 13, color: "1F2937" });
              if (li < lines.length - 1) r[r.length - 1].options.breakLine = true;
              runs.push(...r);
            });
            slide.addText(runs, {
              x: rect.x + 0.18, y: cy, w: rect.w - 0.36, h: Math.max(0.4, rect.y + rect.h - cy - 0.12),
              valign: "top", paraSpaceAfter: 4, lineSpacingMultiple: 1.18
            });
          }
        }
      });

      // Exact SKKU DOES Content Slide Footer
      slide.addImage({ data: WR_LOGOS.emblem, x: 0.04, y: 6.951, w: 0.549, h: 0.510 });
      slide.addShape(lineShape, {
        x: 0.722, y: 7.351, w: 11.709, h: 0,
        line: { color: "4EA72E", width: 1 }
      });
      slide.addText(String(slideNum), {
        x: 11.65, y: 7.355, w: 0.78, h: 0.145,
        fontFace: "Arial", fontSize: 10.5, color: "262626",
        align: "right", valign: "middle", margin: 0
      });
      slide.addImage({ data: WR_LOGOS.doesShort, x: 12.557, y: 7.069, w: 0.766, h: 0.412 });
    });

    const safeDate = deck.reportDate.replace(/[^0-9]+/g, "_").replace(/^_|_$/g, "") || _wrTodayDotDate().replace(/\./g, "_");
    const fileName = `Weekly_Report_${safeDate}.pptx`;
    await pptx.writeFile({ fileName });
    if (typeof recordUserActivity === "function") {
      recordUserActivity("Weekly Report", "Exported SKKU DOES PPTX", `Exported ${fileName} (${deck.slides.length + 1} slides).`);
    }
    if (typeof showToast === "function") {
      showToast(`📥 Exported ${fileName} (${deck.slides.length + 1} slides in exact SKKU DOES template)!`, "success");
    }
  } catch (err) {
    console.error("[WeeklyReportStudio] Export error:", err);
    if (typeof showToast === "function") showToast(`PPTX export error: ${err.message}`, "error");
  } finally {
    if (btn) { btn.disabled = false; btn.innerHTML = prevLabel || "📥 Export .pptx"; }
  }
}
window.wrExportPptx = wrExportPptx;

// Boot listener
_wrBindGlobalPaste();
