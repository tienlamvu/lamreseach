// ============================================================================
// Tight-Binding Suite — Unified CastAn/VaspAn-Parity Plot, Zoom & Copy Engine
// Module: tb_plots.js (v404)
//
// Full CastAn/VaspAn Interactive Parity on EVERY Tight-Binding Plot Canvas:
//   • Left-click drag (2D plots): Rubber-Band Box-Zoom with live coordinate badge
//     (On Band Structure: short click <5px snaps & fits parabolic Effective Mass m*)
//   • Ctrl + Mouse Wheel: Smooth cursor-anchored exponential zoom (never hijacks page scroll)
//   • Middle-click drag OR Shift + Left-drag: Smooth 60fps 2D Pan
//   • Double-click: Instant Reset Zoom to 100%
//   • Hover live coordinate readout + Zoomed badge + Per-card ＋ / － / ↺ / 🏷️ / 📋 HD / 📊 Data
//   • Universal Right-Click Context Menu on EVERY canvas:
//       Copy Full Image (300–600 DPI PNG), Copy Numerical Data (TSV — Origin/Excel),
//       Save High-Res PNG, Save Vector SVG, Export CSV, Zoom In/Out/Reset,
//       Show/Hide Legend, Plot Format & DPI Quality...
//   • Copy Combined Pair HD (composite 2D BZ + DOS publication figure to clipboard)
//   • 4 Publication Presets matching CastAn & VaspAn: Journal (TNR), Nature/ACS,
//     Presentation, and Origin Grid.
// ============================================================================

(function (global) {
  "use strict";

  const ORB_PALETTE = [
    "#b45309", "#0f766e", "#1d4ed8", "#7c3aed", "#dc2626",
    "#0284c7", "#15803d", "#c2410c", "#4338ca", "#0369a1"
  ];

  const CPK_COLORS = {
    H: "#e2e8f0", B: "#f472b6", C: "#475569", N: "#2563eb", O: "#dc2626",
    F: "#16a34a", Si: "#d97706", P: "#ea580c", S: "#eab308", Se: "#f97316",
    Te: "#a16207", Cu: "#b45309", Mo: "#0f766e", W: "#0284c7", Ga: "#9333ea",
    As: "#6366f1", Fe: "#c2410c", Co: "#1d4ed8", Ni: "#15803d", X: "#64748b"
  };

  // Identical Publication Plot Style Schema to CastAn & VaspAn
  const PLOT_STYLE = {
    font: '"Times New Roman", Times, Georgia, serif',
    titleSize: 14,
    axisSize: 13,
    tickSize: 12,
    legendSize: 11,
    dpiScale: 4,      // 3 = 300 DPI, 4 = 400 DPI, 6 = 600 DPI
    boldAxes: true,
    borderW: 1.8,
    lineW: 1.9,
    tickDir: "in",    // in | out | none
    grid: "subtle",   // off | subtle | normal
    ink: "#000000",
    bgColor: "#ffffff",
    bandColor: "#0f766e",
    efColor: "#b45309",
    colormap: "viridis",
    showFermi: true,
    showGapBadge: true
  };

  const PRESETS = {
    journal_tnr:  { font: '"Times New Roman", Times, Georgia, serif', titleSize: 14, axisSize: 13, tickSize: 12, legendSize: 11, dpiScale: 4, boldAxes: true, borderW: 1.8, lineW: 1.9, tickDir: "in",  grid: "off",    ink: "#000000" },
    acs_arial:    { font: "Arial, Helvetica, sans-serif",              titleSize: 13, axisSize: 12, tickSize: 11, legendSize: 10.5, dpiScale: 6, boldAxes: true, borderW: 1.6, lineW: 1.8, tickDir: "in",  grid: "off",    ink: "#000000" },
    presentation: { font: 'Calibri, "Segoe UI", sans-serif',           titleSize: 16, axisSize: 14, tickSize: 13, legendSize: 12, dpiScale: 4, boldAxes: true, borderW: 2.2, lineW: 2.4, tickDir: "out", grid: "subtle", ink: "#1e293b" },
    origin_grid:  { font: "Arial, Helvetica, sans-serif",              titleSize: 14, axisSize: 13, tickSize: 12, legendSize: 11, dpiScale: 4, boldAxes: true, borderW: 1.8, lineW: 2.0, tickDir: "in",  grid: "normal", ink: "#000000" }
  };

  // Per-Canvas Registries (exact VASPAN_PLOTS pattern)
  const LEGEND_VIS = new Map();
  const VIEW_BOUNDS = new Map();
  const RENDERERS = new Map();
  const EXPORT_DATA = new Map();
  const PLOT_META = new Map();
  const HOVER_STATE = new Map();
  const CLICK_CALLBACKS = new Map();
  const ORBIT_HANDLERS = new Map();
  const VECTOR_SVG_GEN = new Map();

  // ---- Colormaps ----
  const CMAP_STOPS = {
    viridis:  [[0, 68, 1, 84], [0.25, 59, 82, 139], [0.5, 33, 145, 140], [0.75, 94, 201, 98], [1, 253, 231, 37]],
    plasma:   [[0, 13, 8, 135], [0.25, 126, 3, 168], [0.5, 204, 71, 120], [0.75, 248, 149, 64], [1, 240, 249, 33]],
    inferno:  [[0, 0, 0, 4], [0.25, 87, 16, 110], [0.5, 188, 55, 84], [0.75, 249, 142, 9], [1, 252, 255, 164]],
    coolwarm: [[0, 37, 99, 235], [0.25, 147, 197, 253], [0.5, 241, 245, 249], [0.75, 252, 165, 165], [1, 194, 41, 12]],
    amber:    [[0, 30, 41, 59], [0.33, 15, 118, 110], [0.66, 217, 119, 6], [1, 254, 243, 199]]
  };

  function _esc(s) {
    return String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  function _toast(msg, type = "info") {
    if (typeof global.showToast === "function") { global.showToast(msg, type); return; }
    const el = document.getElementById("tb-status-pill-txt") || document.getElementById("tb-status-msg");
    if (el) { el.textContent = msg; setTimeout(() => { if (el.textContent === msg) el.textContent = "All 7 Tabs Live • Web Worker Ready"; }, 3000); }
  }

  function _fmtCoord(v) {
    if (!Number.isFinite(v)) return "0";
    if (Math.abs(v) < 1e-9) return "0";
    if (Math.abs(v) >= 1e4 || Math.abs(v) < 1e-2) return v.toExponential(2);
    return Number(v.toFixed(3)).toString();
  }

  function fmtNum(v, dec = 2) {
    if (!Number.isFinite(v)) return "—";
    if (Math.abs(v) < 1e-10) return (0).toFixed(dec);
    return Number(v).toFixed(dec);
  }

  function sampleColormap(name, t) {
    const stops = CMAP_STOPS[name] || CMAP_STOPS.viridis;
    const x = Math.max(0, Math.min(1, Number(t) || 0));
    for (let i = 0; i < stops.length - 1; i++) {
      const a = stops[i], b = stops[i + 1];
      if (x <= b[0] || i === stops.length - 2) {
        const u = (x - a[0]) / Math.max(1e-9, b[0] - a[0]);
        return [
          Math.round(a[1] + u * (b[1] - a[1])),
          Math.round(a[2] + u * (b[2] - a[2])),
          Math.round(a[3] + u * (b[3] - a[3]))
        ];
      }
    }
    return [15, 118, 110];
  }

  function spinColorCss(sVal) {
    const s = Math.max(-1, Math.min(1, Number(sVal) || 0));
    if (s >= 0) {
      return `rgb(${Math.round(148 + s * 57)},${Math.round(163 - s * 121)},${Math.round(184 - s * 156)})`;
    }
    const u = -s;
    return `rgb(${Math.round(148 - u * 119)},${Math.round(163 - u * 85)},${Math.round(184 + u * 32)})`;
  }

  function niceTicks(minV, maxV, maxTicks = 6) {
    const span = maxV - minV;
    if (!Number.isFinite(span) || span <= 1e-12) return [minV];
    const rough = span / Math.max(2, maxTicks);
    const pow10 = Math.pow(10, Math.floor(Math.log10(rough)));
    const norm = rough / pow10;
    const step = (norm <= 1.5 ? 1 : norm <= 3.5 ? 2 : norm <= 7.5 ? 5 : 10) * pow10;
    const start = Math.ceil(minV / step - 1e-9) * step;
    const ticks = [];
    for (let v = start; v <= maxV + 1e-9 * step && ticks.length < 30; v += step) {
      ticks.push(Math.abs(v) < 1e-11 ? 0 : Number(v.toPrecision(8)));
    }
    return ticks;
  }

  function rot3D(pt, yaw, pitch) {
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    const cp = Math.cos(pitch), sp = Math.sin(pitch);
    const x1 = pt[0] * cy - pt[1] * sy;
    const y1 = pt[0] * sy + pt[1] * cy;
    const z1 = pt[2];
    return [x1, y1 * cp - z1 * sp, y1 * sp + z1 * cp];
  }

  // ---- Rich Scientific Text Renderer for Canvas & Vector SVG (Real Subscripts/Superscripts) ----
  const ORB_RICH_MAP = {
    s: "s", "s*": "s^{*}",
    px: "p_{x}", py: "p_{y}", pz: "p_{z}",
    dxy: "d_{xy}", dyz: "d_{yz}", dzx: "d_{zx}",
    "dx2-y2": "d_{x²−y²}", dz2: "d_{z²}"
  };

  function formatOrbitalRich(orb) {
    return ORB_RICH_MAP[String(orb || "").trim()] || String(orb || "");
  }

  function parseRichTokens(raw) {
    const s = String(raw ?? "");
    const out = [];
    let buf = "";
    const flush = () => { if (buf) { out.push({ t: "n", v: buf }); buf = ""; } };
    for (let i = 0; i < s.length; i++) {
      const ch = s[i];
      if ((ch === "_" || ch === "^") && i + 1 < s.length) {
        if (s[i + 1] === "{") {
          const end = s.indexOf("}", i + 2);
          if (end > i + 1) {
            flush();
            out.push({ t: ch === "_" ? "sub" : "sup", v: s.slice(i + 2, end) });
            i = end;
            continue;
          }
        }
        // Only treat unbraced `_` or `^` as math script when preceded by a single standalone physics symbol
        // (e.g. E_g, E_F, k_x, S_z, b_1, λ_SO) — NEVER inside filenames like WSe2_Gr_BandStr or WS2_MoSe2!
        const prev1 = i >= 1 ? s[i - 1] : "";
        const prev2 = i >= 2 ? s[i - 2] : "";
        const isMathBase = /[A-Za-zα-ωΑ-ΩΔεγλσΩτν]/.test(prev1) && (!prev2 || /[\s([,\/+\-−=⟨:|]/.test(prev2));
        if (ch === "^" || isMathBase) {
          let j = i + 1;
          while (j < s.length && /[A-Za-z0-9α-ωΑ-Ω±−*†']/.test(s[j]) && (j - i) <= 3) j++;
          const nextCh = j < s.length ? s[j] : "";
          const endsClean = !nextCh || /[\s)\],\/+\-−=⟩:;*·]/.test(nextCh);
          if (j > i + 1 && endsClean) {
            flush();
            out.push({ t: ch === "_" ? "sub" : "sup", v: s.slice(i + 1, j) });
            i = j - 1;
            continue;
          }
        }
      }
      buf += ch;
    }
    flush();
    return out;
  }

  function _parseFontSpec(fontStr) {
    const m = String(fontStr || "700 12px serif").match(/^(.*?)\s*(\d+(?:\.\d+)?)px\s+(.+)$/);
    if (!m) return { prefix: "700", size: 12, family: PLOT_STYLE.font };
    return { prefix: m[1].trim(), size: parseFloat(m[2]) || 12, family: m[3].trim() };
  }

  function measureRichText(ctx, text, fontStr) {
    const f = _parseFontSpec(fontStr || ctx.font);
    const baseFont = `${f.prefix ? f.prefix + " " : ""}${f.size}px ${f.family}`;
    const subFont = `${f.prefix ? f.prefix + " " : ""}${(f.size * 0.72).toFixed(2)}px ${f.family}`;
    const prev = ctx.font;
    let total = 0;
    parseRichTokens(text).forEach(tok => {
      ctx.font = tok.t === "n" ? baseFont : subFont;
      total += ctx.measureText(tok.v).width;
    });
    ctx.font = prev;
    return total;
  }

  function drawRichText(ctx, text, x, y, opts = {}) {
    const f = _parseFontSpec(opts.font || ctx.font);
    const baseFont = `${f.prefix ? f.prefix + " " : ""}${f.size}px ${f.family}`;
    const subFont = `${f.prefix ? f.prefix + " " : ""}${(f.size * 0.72).toFixed(2)}px ${f.family}`;
    const align = opts.align || ctx.textAlign || "left";
    const baseline = opts.baseline || ctx.textBaseline || "middle";
    const tokens = parseRichTokens(text);

    ctx.save();
    let totalW = 0;
    tokens.forEach(tok => {
      ctx.font = tok.t === "n" ? baseFont : subFont;
      tok.w = ctx.measureText(tok.v).width;
      totalW += tok.w;
    });

    let curX = x;
    if (align === "center") curX = x - totalW * 0.5;
    else if (align === "right") curX = x - totalW;

    let baseY = y;
    if (baseline === "top") baseY = y + f.size * 0.52;
    else if (baseline === "bottom") baseY = y - f.size * 0.45;
    else if (baseline === "alphabetic") baseY = y - f.size * 0.30;

    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    tokens.forEach(tok => {
      ctx.font = tok.t === "n" ? baseFont : subFont;
      const dy = tok.t === "sub" ? f.size * 0.27 : (tok.t === "sup" ? -f.size * 0.32 : 0);
      ctx.fillText(tok.v, curX, baseY + dy);
      curX += tok.w;
    });
    ctx.restore();
    return totalW;
  }

  function richTextToSvgTspans(text, baseSize) {
    const subSz = (baseSize * 0.72).toFixed(1);
    return parseRichTokens(text).map(tok => {
      const v = _esc(tok.v);
      if (tok.t === "sub") return `<tspan dy="${(baseSize * 0.25).toFixed(1)}" font-size="${subSz}">${v}</tspan><tspan dy="${(-baseSize * 0.25).toFixed(1)}" font-size="${baseSize}">&#8203;</tspan>`;
      if (tok.t === "sup") return `<tspan dy="${(-baseSize * 0.32).toFixed(1)}" font-size="${subSz}">${v}</tspan><tspan dy="${(baseSize * 0.32).toFixed(1)}" font-size="${baseSize}">&#8203;</tspan>`;
      return v;
    }).join("");
  }

  // ---- Legend, Presets & Redraw Management ----
  function isLegendVisible(canvasId) {
    return LEGEND_VIS.has(canvasId) ? LEGEND_VIS.get(canvasId) : true;
  }

  function toggleLegend(canvasId) {
    const next = !isLegendVisible(canvasId);
    LEGEND_VIS.set(canvasId, next);
    document.querySelectorAll(`[data-tb-legend="${canvasId}"]`).forEach(b => b.classList.toggle("is-on", next));
    redrawCanvas(canvasId);
    return next;
  }

  function applyPreset(key) {
    const p = PRESETS[key];
    if (!p) return;
    Object.assign(PLOT_STYLE, p);
    redrawAll();
  }

  function redrawCanvas(canvasId) {
    const fn = RENDERERS.get(canvasId);
    const cv = document.getElementById(canvasId);
    if (!fn || !cv) return;
    const rect = cv.getBoundingClientRect();
    const w = Math.max(260, Math.round(rect.width || cv.clientWidth || 640));
    const h = Math.max(200, Math.round(rect.height || cv.clientHeight || 380));
    const dpr = Math.max(2, Math.min(3, window.devicePixelRatio || 2));
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(h * dpr);
    }
    const ctx = cv.getContext("2d");
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    fn(ctx, w, h, dpr, false);
    updateZoomPill(canvasId);
  }

  function redrawAll() {
    RENDERERS.forEach((_, id) => {
      const cv = document.getElementById(id);
      if (cv && cv.offsetParent !== null) redrawCanvas(id);
    });
  }

  function updateZoomPill(canvasId) {
    const vb = VIEW_BOUNDS.get(canvasId);
    const pill = document.getElementById(`${canvasId}-zoom-badge`);
    if (!pill) return;
    const orb = ORBIT_HANDLERS.get(canvasId);
    const zoomed = Boolean((vb && vb.userZoomed) || (orb && orb.isZoomed && orb.isZoomed()));
    pill.style.display = zoomed ? "inline-flex" : "none";
  }

  // ---- Universal Right-Click Context Menu (exact CastAn / VaspAn parity) ----
  let _activeCtxMenu = null;
  function hideContextMenu() {
    if (_activeCtxMenu) _activeCtxMenu.style.display = "none";
  }

  function showContextMenu(canvasId, clientX, clientY) {
    const meta = PLOT_META.get(canvasId) || { title: "Tight-Binding Figure", filename: "TB_Figure" };
    const dpi = Math.round((PLOT_STYLE.dpiScale || 4) * 100);
    const legOn = isLegendVisible(canvasId);
    const vb = VIEW_BOUNDS.get(canvasId);
    const isZoomed = Boolean(vb && vb.userZoomed);

    if (!_activeCtxMenu) {
      const m = document.createElement("div");
      m.id = "tb-plot-ctx-menu";
      m.className = "vaspan-plot-ctx-menu";
      document.body.appendChild(m);
      document.addEventListener("click", hideContextMenu);
      document.addEventListener("keydown", ev => { if (ev.key === "Escape") hideContextMenu(); });
      window.addEventListener("scroll", hideContextMenu, true);
      _activeCtxMenu = m;
    }

    const safeId = _esc(canvasId);
    const safeTitle = _esc(meta.title).replace(/'/g, "\\'");
    const safeFile = _esc(meta.filename).replace(/'/g, "\\'");

    _activeCtxMenu.innerHTML = `
      <div class="vp-ctx-hdr">${_esc(meta.title)} • ${dpi} DPI</div>
      <button type="button" class="vp-ctx-btn vp-ctx-accent" onclick="TB_PLOTS.hideContextMenu(); TB_PLOTS.copyCanvasHD('${safeId}', '${safeTitle}')">📋 Copy Full Image (${dpi} DPI PNG)</button>
      <button type="button" class="vp-ctx-btn vp-ctx-accent" onclick="TB_PLOTS.hideContextMenu(); TB_PLOTS.copyPlotDataTSV('${safeId}')">📊 Copy Numerical Data (TSV — Origin/Excel)</button>
      <div class="vp-ctx-sep"></div>
      <button type="button" class="vp-ctx-btn" onclick="TB_PLOTS.hideContextMenu(); TB_PLOTS.exportCanvasPNG('${safeId}', '${safeFile}.png')">💾 Save High-Res PNG (${dpi} DPI)</button>
      <button type="button" class="vp-ctx-btn" onclick="TB_PLOTS.hideContextMenu(); TB_PLOTS.exportCanvasSVG('${safeId}', '${safeFile}.svg')">📐 Save Vector SVG</button>
      <button type="button" class="vp-ctx-btn" onclick="TB_PLOTS.hideContextMenu(); TB_PLOTS.exportPlotCSV('${safeId}', '${safeFile}.csv')">📄 Export Data CSV</button>
      <div class="vp-ctx-sep"></div>
      <button type="button" class="vp-ctx-btn" onclick="TB_PLOTS.hideContextMenu(); TB_PLOTS.zoomByFactor('${safeId}', 0.72)">🔍 Zoom In (+35%)</button>
      <button type="button" class="vp-ctx-btn" onclick="TB_PLOTS.hideContextMenu(); TB_PLOTS.zoomByFactor('${safeId}', 1.38)">🔎 Zoom Out (−35%)</button>
      <button type="button" class="vp-ctx-btn" onclick="TB_PLOTS.hideContextMenu(); TB_PLOTS.resetZoom('${safeId}')">↺ Reset Zoom${isZoomed ? " (Active)" : " (100%)"}</button>
      <div class="vp-ctx-sep"></div>
      <button type="button" class="vp-ctx-btn" onclick="TB_PLOTS.hideContextMenu(); TB_PLOTS.toggleLegend('${safeId}')">🏷️ ${legOn ? "Hide Plot Legend" : "Show Plot Legend"}</button>
      <button type="button" class="vp-ctx-btn" onclick="TB_PLOTS.hideContextMenu(); if(window.TB_STUDIO) TB_STUDIO.togglePlotStyleBar(true)">🎨 Plot Format &amp; DPI Quality...</button>
    `;

    _activeCtxMenu.style.display = "block";
    const mw = _activeCtxMenu.offsetWidth || 275;
    const mh = _activeCtxMenu.offsetHeight || 295;
    _activeCtxMenu.style.left = `${Math.min(window.innerWidth - mw - 10, Math.max(8, clientX))}px`;
    _activeCtxMenu.style.top = `${Math.min(window.innerHeight - mh - 10, Math.max(8, clientY))}px`;
  }

  // ---- Universal Interactive Viewport Engine (Box-Zoom, Ctrl+Wheel, Pan, DblClick Reset, Context Menu, 3D Orbit) ----
  function attachInteractiveControls(canvasId) {
    const cv = document.getElementById(canvasId);
    if (!cv || cv.dataset.tbInteractBound) return;
    cv.dataset.tbInteractBound = "1";
    cv.title = "Drag to Box-Zoom • Ctrl+Wheel to Zoom • Shift+Drag or Middle-Drag to Pan • Double-click to Reset • Right-click to Copy Image / TSV Data";

    let drag = null;
    let marqueeEl = null;
    let badgeEl = null;
    let rafId = 0;

    const scheduleRedraw = () => {
      if (rafId) return;
      rafId = requestAnimationFrame(() => { rafId = 0; redrawCanvas(canvasId); });
    };

    const cleanupDrag = () => {
      if (marqueeEl) { marqueeEl.remove(); marqueeEl = null; }
      if (badgeEl) { badgeEl.remove(); badgeEl = null; }
      document.body.style.userSelect = "";
      const orb = ORBIT_HANDLERS.get(canvasId);
      cv.style.cursor = (orb && orb.is3D()) ? "grab" : "crosshair";
      drag = null;
    };

    cv.addEventListener("contextmenu", ev => {
      ev.preventDefault();
      showContextMenu(canvasId, ev.clientX, ev.clientY);
    });

    cv.addEventListener("auxclick", ev => {
      if (ev.button === 1) ev.preventDefault();
    });

    // 1. Ctrl + Wheel on 2D XY/Heatmap plots (never hijacks normal page scroll!), direct Wheel on 3D Orbit views
    cv.addEventListener("wheel", ev => {
      const orb = ORBIT_HANDLERS.get(canvasId);
      if (orb && orb.is3D()) {
        ev.preventDefault();
        ev.stopPropagation();
        orb.zoom(ev.deltaY > 0 ? 1.12 : 0.89);
        scheduleRedraw();
        return;
      }
      const vb = VIEW_BOUNDS.get(canvasId);
      if (!vb || vb.disableZoom) return;
      if (!ev.ctrlKey) return;
      ev.preventDefault();
      ev.stopPropagation();

      const rect = cv.getBoundingClientRect();
      const mx = ev.clientX - rect.left;
      const my = ev.clientY - rect.top;
      const fx = Math.max(0, Math.min(1, (mx - vb.padL) / Math.max(1, vb.plotW)));
      const fy = Math.max(0, Math.min(1, 1 - (my - vb.padT) / Math.max(1, vb.plotH)));
      const dy = Math.max(-180, Math.min(180, ev.deltaY));
      const scale = Math.exp(dy * 0.0022);

      const oldSX = vb.xMax - vb.xMin;
      const oldSY = vb.yMax - vb.yMin;
      const baseSX = Math.max(1e-9, vb.baseXMax - vb.baseXMin);
      const baseSY = Math.max(1e-9, vb.baseYMax - vb.baseYMin);
      const newSX = Math.max(baseSX * 0.005, Math.min(baseSX * 10, oldSX * scale));
      const newSY = Math.max(baseSY * 0.005, Math.min(baseSY * 10, oldSY * scale));
      const ancX = vb.xMin + fx * oldSX;
      const ancY = vb.yMin + fy * oldSY;
      vb.xMin = ancX - fx * newSX; vb.xMax = vb.xMin + newSX;
      vb.yMin = ancY - fy * newSY; vb.yMax = vb.yMin + newSY;
      vb.userZoomed = true;
      scheduleRedraw();
    }, { passive: false });

    // 2. Mousedown: 3D Orbit OR 2D Pan (Middle / Shift+Left) OR 2D Rubber-Band Box-Zoom (Left)
    cv.addEventListener("mousedown", ev => {
      if (ev.button !== 0 && ev.button !== 1) return;
      if (ev.button === 0 && (ev.ctrlKey || ev.altKey || ev.metaKey)) return;

      const orb = ORBIT_HANDLERS.get(canvasId);
      if (orb && orb.is3D()) {
        ev.preventDefault();
        cv.style.cursor = "grabbing";
        document.body.style.userSelect = "none";
        drag = { mode: "orbit", pan: ev.button === 1 || ev.shiftKey, lastX: ev.clientX, lastY: ev.clientY };
        return;
      }

      const vb = VIEW_BOUNDS.get(canvasId);
      if (!vb || vb.disableZoom) return;
      const rect = cv.getBoundingClientRect();
      const mx = ev.clientX - rect.left;
      const my = ev.clientY - rect.top;
      const inBox = mx >= vb.padL - 8 && mx <= vb.padL + vb.plotW + 8 && my >= vb.padT - 8 && my <= vb.padT + vb.plotH + 8;
      if (!inBox) return;

      if (ev.button === 1 || (ev.button === 0 && ev.shiftKey)) {
        ev.preventDefault();
        cv.style.cursor = "grabbing";
        document.body.style.userSelect = "none";
        drag = {
          mode: "pan",
          startX: ev.clientX, startY: ev.clientY,
          xMin: vb.xMin, xMax: vb.xMax, yMin: vb.yMin, yMax: vb.yMax
        };
      } else if (ev.button === 0) {
        drag = {
          mode: "box",
          active: false,
          startX: ev.clientX, startY: ev.clientY,
          curX: ev.clientX, curY: ev.clientY,
          localX: mx, localY: my,
          boxLeft: rect.left + vb.padL,
          boxTop: rect.top + vb.padT,
          boxW: vb.plotW,
          boxH: vb.plotH,
          xMin: vb.xMin, xMax: vb.xMax, yMin: vb.yMin, yMax: vb.yMax
        };
      }
    });

    // Hover coordinate readout
    cv.addEventListener("mousemove", ev => {
      if (drag) return;
      const orb = ORBIT_HANDLERS.get(canvasId);
      if (orb && orb.is3D()) return;
      const vb = VIEW_BOUNDS.get(canvasId);
      if (!vb || vb.disableZoom) return;
      const rect = cv.getBoundingClientRect();
      const mx = ev.clientX - rect.left;
      const my = ev.clientY - rect.top;
      const readEl = document.getElementById(`${canvasId}-coord-readout`);
      if (mx >= vb.padL && mx <= vb.padL + vb.plotW && my >= vb.padT && my <= vb.padT + vb.plotH) {
        const fx = (mx - vb.padL) / Math.max(1, vb.plotW);
        const fy = 1 - (my - vb.padT) / Math.max(1, vb.plotH);
        const xv = vb.xMin + fx * (vb.xMax - vb.xMin);
        const yv = vb.yMin + fy * (vb.yMax - vb.yMin);
        HOVER_STATE.set(canvasId, { x: xv, y: yv, px: mx, py: my });
        if (readEl) {
          const xl = vb.xShort || "x", yl = vb.yShort || "y";
          let extra = "";
          if (typeof vb.sampleAt === "function") {
            const zVal = vb.sampleAt(xv, yv);
            if (zVal != null && Number.isFinite(zVal)) extra = `  E: ${_fmtCoord(zVal)} eV`;
          }
          readEl.textContent = `${xl}: ${_fmtCoord(xv)}  ${yl}: ${_fmtCoord(yv)}${extra}`;
        }
      } else {
        HOVER_STATE.delete(canvasId);
        if (readEl) readEl.textContent = "";
      }
    });

    cv.addEventListener("mouseleave", () => {
      HOVER_STATE.delete(canvasId);
      const readEl = document.getElementById(`${canvasId}-coord-readout`);
      if (readEl) readEl.textContent = "";
    });

    window.addEventListener("mousemove", ev => {
      if (!drag) return;
      if (drag.mode === "orbit") {
        const orb = ORBIT_HANDLERS.get(canvasId);
        if (!orb) return cleanupDrag();
        const dx = ev.clientX - drag.lastX, dy = ev.clientY - drag.lastY;
        drag.lastX = ev.clientX; drag.lastY = ev.clientY;
        if (drag.pan && orb.pan) orb.pan(dx, dy);
        else orb.orbit(dx, dy);
        scheduleRedraw();
        return;
      }

      const vb = VIEW_BOUNDS.get(canvasId);
      if (!vb) return cleanupDrag();

      if (drag.mode === "pan") {
        const dx = ev.clientX - drag.startX;
        const dy = ev.clientY - drag.startY;
        const sx = drag.xMax - drag.xMin;
        const sy = drag.yMax - drag.yMin;
        vb.xMin = drag.xMin - (dx / Math.max(1, vb.plotW)) * sx;
        vb.xMax = vb.xMin + sx;
        vb.yMin = drag.yMin + (dy / Math.max(1, vb.plotH)) * sy;
        vb.yMax = vb.yMin + sy;
        vb.userZoomed = true;
        scheduleRedraw();
        return;
      }

      if (drag.mode === "box") {
        if (!drag.active && Math.hypot(ev.clientX - drag.startX, ev.clientY - drag.startY) < 5) return;
        if (!drag.active) {
          drag.active = true;
          document.body.style.userSelect = "none";
          marqueeEl = document.createElement("div");
          marqueeEl.className = "pv-box-marquee";
          document.body.appendChild(marqueeEl);
          badgeEl = document.createElement("div");
          badgeEl.className = "pv-box-badge";
          document.body.appendChild(badgeEl);
        }
        const cx = Math.max(drag.boxLeft, Math.min(drag.boxLeft + drag.boxW, ev.clientX));
        const cy = Math.max(drag.boxTop, Math.min(drag.boxTop + drag.boxH, ev.clientY));
        drag.curX = cx; drag.curY = cy;
        const left = Math.min(drag.startX, cx), right = Math.max(drag.startX, cx);
        const top = Math.min(drag.startY, cy), bottom = Math.max(drag.startY, cy);
        marqueeEl.style.left = `${left}px`;
        marqueeEl.style.top = `${top}px`;
        marqueeEl.style.width = `${Math.max(1, right - left)}px`;
        marqueeEl.style.height = `${Math.max(1, bottom - top)}px`;

        const fxA = (left - drag.boxLeft) / Math.max(1, drag.boxW);
        const fxB = (right - drag.boxLeft) / Math.max(1, drag.boxW);
        const fyA = 1 - (bottom - drag.boxTop) / Math.max(1, drag.boxH);
        const fyB = 1 - (top - drag.boxTop) / Math.max(1, drag.boxH);
        const xvA = drag.xMin + fxA * (drag.xMax - drag.xMin);
        const xvB = drag.xMin + fxB * (drag.xMax - drag.xMin);
        const yvA = drag.yMin + fyA * (drag.yMax - drag.yMin);
        const yvB = drag.yMin + fyB * (drag.yMax - drag.yMin);
        badgeEl.textContent = `X: ${_fmtCoord(xvA)} … ${_fmtCoord(xvB)}  |  Y: ${_fmtCoord(yvA)} … ${_fmtCoord(yvB)}`;
        badgeEl.style.left = `${Math.max(8, Math.min(window.innerWidth - 270, right + 8))}px`;
        badgeEl.style.top = `${Math.max(8, top - 26)}px`;
      }
    });

    window.addEventListener("mouseup", () => {
      if (!drag) return;
      if (drag.mode === "box") {
        if (drag.active) {
          const vb = VIEW_BOUNDS.get(canvasId);
          const left = Math.min(drag.startX, drag.curX), right = Math.max(drag.startX, drag.curX);
          const top = Math.min(drag.startY, drag.curY), bottom = Math.max(drag.startY, drag.curY);
          if (vb && (right - left) >= 8 && (bottom - top) >= 8) {
            const fxA = Math.max(0, Math.min(1, (left - drag.boxLeft) / Math.max(1, drag.boxW)));
            const fxB = Math.max(0, Math.min(1, (right - drag.boxLeft) / Math.max(1, drag.boxW)));
            const fyA = Math.max(0, Math.min(1, 1 - (bottom - drag.boxTop) / Math.max(1, drag.boxH)));
            const fyB = Math.max(0, Math.min(1, 1 - (top - drag.boxTop) / Math.max(1, drag.boxH)));
            const sx = drag.xMax - drag.xMin, sy = drag.yMax - drag.yMin;
            vb.xMin = drag.xMin + fxA * sx;
            vb.xMax = drag.xMin + fxB * sx;
            vb.yMin = drag.yMin + fyA * sy;
            vb.yMax = drag.yMin + fyB * sy;
            vb.userZoomed = true;
            scheduleRedraw();
          }
        } else {
          // Short click (<5px movement) -> delegate to click handler (e.g. Band Effective Mass pick!)
          const cb = CLICK_CALLBACKS.get(canvasId);
          const vb = VIEW_BOUNDS.get(canvasId);
          if (cb && vb) {
            const xv = vb.xMin + ((drag.localX - vb.padL) / Math.max(1, vb.plotW)) * (vb.xMax - vb.xMin);
            const yv = vb.yMax - ((drag.localY - vb.padT) / Math.max(1, vb.plotH)) * (vb.yMax - vb.yMin);
            cb(xv, yv);
          }
        }
      }
      cleanupDrag();
    });

    window.addEventListener("keydown", ev => {
      if (ev.key === "Escape" && drag) cleanupDrag();
    });

    // 3. Double-Click: Instant Reset Zoom to 100%
    cv.addEventListener("dblclick", () => {
      try { window.getSelection?.()?.removeAllRanges?.(); } catch (_) {}
      const had = resetZoom(canvasId);
      if (had) _toast("↺ Reset plot zoom to 100%.", "info");
    });
  }

  function zoomByFactor(canvasId, factor) {
    const orb = ORBIT_HANDLERS.get(canvasId);
    if (orb && orb.is3D()) {
      orb.zoom(factor);
      redrawCanvas(canvasId);
      return;
    }
    const vb = VIEW_BOUNDS.get(canvasId);
    if (!vb || vb.disableZoom) return;
    const cx = 0.5 * (vb.xMin + vb.xMax);
    const cy = 0.5 * (vb.yMin + vb.yMax);
    const baseSX = Math.max(1e-9, vb.baseXMax - vb.baseXMin);
    const baseSY = Math.max(1e-9, vb.baseYMax - vb.baseYMin);
    const newSX = Math.max(baseSX * 0.01, Math.min(baseSX * 8, (vb.xMax - vb.xMin) * factor));
    const newSY = Math.max(baseSY * 0.01, Math.min(baseSY * 8, (vb.yMax - vb.yMin) * factor));
    vb.xMin = cx - 0.5 * newSX; vb.xMax = cx + 0.5 * newSX;
    vb.yMin = cy - 0.5 * newSY; vb.yMax = cy + 0.5 * newSY;
    vb.userZoomed = true;
    redrawCanvas(canvasId);
  }

  function resetZoom(canvasId) {
    const orb = ORBIT_HANDLERS.get(canvasId);
    if (orb && orb.is3D()) {
      orb.reset();
      redrawCanvas(canvasId);
      return true;
    }
    const vb = VIEW_BOUNDS.get(canvasId);
    if (!vb) return false;
    const wasZoomed = Boolean(vb.userZoomed);
    vb.userZoomed = false;
    vb.xMin = vb.baseXMin; vb.xMax = vb.baseXMax;
    vb.yMin = vb.baseYMin; vb.yMax = vb.baseYMax;
    redrawCanvas(canvasId);
    return wasZoomed;
  }

  function resetAllZooms() {
    VIEW_BOUNDS.forEach(vb => {
      vb.userZoomed = false;
      vb.xMin = vb.baseXMin; vb.xMax = vb.baseXMax;
      vb.yMin = vb.baseYMin; vb.yMax = vb.baseYMax;
    });
  }

  // ---- Helper: Draw Axis Tick Marks (Inward / Outward / None) ----
  function drawTickMark(ctx, x1, y1, x2, y2) {
    ctx.strokeStyle = PLOT_STYLE.ink;
    ctx.lineWidth = Math.max(1, PLOT_STYLE.borderW * 0.72);
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  }

  function drawGridLine(ctx, x1, y1, x2, y2) {
    if (PLOT_STYLE.grid === "off") return;
    ctx.strokeStyle = PLOT_STYLE.grid === "normal" ? "#cbd5e1" : "#eef2f6";
    ctx.lineWidth = 0.9;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  }

  function drawZoomIndicator(ctx, padL, padT, isExport, vb) {
    if (isExport || !vb || !vb.userZoomed) return;
    ctx.save();
    const txt = "🔍 Zoomed (Dbl-Click Reset)";
    ctx.font = "700 10px Inter, sans-serif";
    const tw = ctx.measureText(txt).width;
    ctx.fillStyle = "rgba(255, 253, 249, 0.92)";
    ctx.strokeStyle = "#fdba74";
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.roundRect(padL + 5, padT + 4, tw + 10, 17, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#9a3412";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(txt, padL + 10, padT + 12.5);
    ctx.restore();
  }

  // ==========================================================================
  // 1. 3D Real-Space Lattice & Hopping Bonds + Zoomable 1st Brillouin Zone
  // ==========================================================================
  function renderLattice3D(canvasId, compiled, viewState, opts = {}) {
    if (!compiled) return;
    attachInteractiveControls(canvasId);
    const mode = viewState.mode || "real";
    const title = mode === "bz" ? `1st Brillouin Zone (${compiled.dim}D)` : `Real-Space Lattice & Hoppings (${compiled.dim}D)`;
    PLOT_META.set(canvasId, { title, filename: mode === "bz" ? "TB_Brillouin_Zone" : "TB_RealSpace_Lattice" });

    // Bind Export TSV Data (Atomic Sites + Reciprocal Vectors)
    const expRows = compiled.sites.map((s, i) => [i + 1, s.label, s.species, s.frac[0], s.frac[1], s.frac[2], s.pos[0], s.pos[1], s.pos[2]]);
    EXPORT_DATA.set(canvasId, { headers: ["Site", "Label", "Species", "Frac_a", "Frac_b", "Frac_c", "Cart_x_A", "Cart_y_A", "Cart_z_A"], rows: expRows });

    // Register 3D orbit handler (active when mode === "real")
    ORBIT_HANDLERS.set(canvasId, {
      is3D: () => (viewState.mode || "real") === "real",
      isZoomed: () => Math.abs((viewState.zoom ?? 1.0) - 1.0) > 0.03 || Math.abs(viewState.panX || 0) > 2 || Math.abs(viewState.panY || 0) > 2,
      orbit: (dx, dy) => {
        viewState.yaw = (viewState.yaw ?? 0.54) + dx * 0.01;
        viewState.pitch = Math.max(-1.45, Math.min(1.45, (viewState.pitch ?? 0.68) + dy * 0.01));
      },
      pan: (dx, dy) => {
        viewState.panX = (viewState.panX || 0) + dx;
        viewState.panY = (viewState.panY || 0) + dy;
      },
      zoom: (factor) => {
        // factor < 1 means zoom in -> increase viewState.zoom
        const inv = factor < 1 ? (1 / factor) : (1 / factor);
        viewState.zoom = Math.max(0.4, Math.min(3.5, (viewState.zoom ?? 1.0) * inv));
      },
      reset: () => {
        viewState.yaw = 0.54; viewState.pitch = 0.68; viewState.zoom = 1.0; viewState.panX = 0; viewState.panY = 0;
      }
    });

    // Register click handler for 1st BZ k-point picking (when mode === "bz")
    if (typeof opts.onPickBZPoint === "function") {
      CLICK_CALLBACKS.set(canvasId, (kx, ky) => {
        if ((viewState.mode || "real") === "bz") opts.onPickBZPoint(kx, ky);
      });
    } else {
      CLICK_CALLBACKS.delete(canvasId);
    }

    const cv = document.getElementById(canvasId);
    if (cv) cv.style.cursor = mode === "real" ? "grab" : "crosshair";

    const drawFn = (ctx, w, h, dpr, isExport) => {
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = PLOT_STYLE.bgColor;
      ctx.fillRect(0, 0, w, h);

      if ((viewState.mode || "real") === "bz") {
        drawBrillouinZone2D(canvasId, ctx, w, h, compiled, opts, isExport);
        ctx.restore();
        return;
      }

      const P = global.TB_PHYSICS;
      const A = compiled.A;
      const dim = compiled.dim;
      const yaw = viewState.yaw ?? 0.54;
      const pitch = viewState.pitch ?? 0.68;
      const zoom = viewState.zoom ?? 1.0;
      const panX = viewState.panX || 0;
      const panY = viewState.panY || 0;

      const nx = dim >= 1 ? (dim === 3 ? 2 : 3) : 1;
      const ny = dim >= 2 ? (dim === 3 ? 2 : 3) : 1;
      const nz = dim === 3 ? 2 : 1;

      const atoms = [];
      const atomLookup = new Map();
      const ox = (nx - 1) / 2, oy = (ny - 1) / 2, oz = (nz - 1) / 2;
      for (let ix = 0; ix < nx; ix++) {
        for (let iy = 0; iy < ny; iy++) {
          for (let iz = 0; iz < nz; iz++) {
            const R = P.fracToCart(A, [ix - ox, iy - oy, iz - oz]);
            compiled.sites.forEach((s, si) => {
              const pos = [R[0] + s.pos[0], R[1] + s.pos[1], R[2] + s.pos[2]];
              const inHome = (ix === Math.floor(nx / 2) && iy === Math.floor(ny / 2) && iz === Math.floor(nz / 2));
              const item = { pos, species: s.species, label: s.label, inHome, si };
              atoms.push(item);
              atomLookup.set(`${ix}_${iy}_${iz}_${si}`, item);
            });
          }
        }
      }

      let cx = 0, cy = 0, cz = 0;
      atoms.forEach(a => { cx += a.pos[0]; cy += a.pos[1]; cz += a.pos[2]; });
      if (atoms.length) { cx /= atoms.length; cy /= atoms.length; cz /= atoms.length; }
      let maxR = 1.5;
      atoms.forEach(a => { maxR = Math.max(maxR, Math.hypot(a.pos[0] - cx, a.pos[1] - cy, a.pos[2] - cz)); });
      const baseScale = (Math.min(w, h) * 0.36 / maxR) * zoom;
      const proj = (pt) => {
        const r = rot3D([pt[0] - cx, pt[1] - cy, pt[2] - cz], yaw, pitch);
        return { x: w * 0.5 + panX + r[0] * baseScale, y: h * 0.52 + panY - r[2] * baseScale, depth: r[1] };
      };

      // Unit cell wireframe
      const homeOrigin = P.fracToCart(A, [Math.floor(nx / 2) - ox, Math.floor(ny / 2) - oy, Math.floor(nz / 2) - oz]);
      const cellCorners = [];
      for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) for (let k = 0; k < 2; k++) {
        const v = P.fracToCart(A, [i, j, dim === 3 ? k : 0]);
        cellCorners.push(proj([homeOrigin[0] + v[0], homeOrigin[1] + v[1], homeOrigin[2] + v[2]]));
      }
      const edges = dim === 1 ? [[0, 4]]
        : dim === 2 ? [[0, 4], [4, 6], [6, 2], [2, 0]]
        : [[0, 1], [0, 2], [0, 4], [1, 3], [1, 5], [2, 3], [2, 6], [3, 7], [4, 5], [4, 6], [5, 7], [6, 7]];
      ctx.save();
      ctx.strokeStyle = "rgba(180, 83, 9, 0.5)";
      ctx.lineWidth = 1.3;
      ctx.setLineDash([4, 3]);
      edges.forEach(([u, v]) => {
        ctx.beginPath(); ctx.moveTo(cellCorners[u].x, cellCorners[u].y); ctx.lineTo(cellCorners[v].x, cellCorners[v].y); ctx.stroke();
      });
      ctx.restore();

      const bondMap = new Map();
      const distSet = [];
      for (let i = 0; i < compiled.M; i++) {
        const a = compiled.tA[i], b = compiled.tB[i];
        if (a >= compiled.nOrb || b >= compiled.nOrb) continue;
        const dx = compiled.tDx[i], dy = compiled.tDy[i], dz = compiled.tDz[i];
        const d = Math.hypot(dx, dy, dz);
        const mag = Math.hypot(compiled.tRe[i], compiled.tIm[i]);
        if (d < 1e-4 || mag < 1e-6) continue;
        const siA = compiled.orbitals[a].siteIdx, siB = compiled.orbitals[b].siteIdx;
        const key = `${siA}_${siB}_${dx.toFixed(3)}_${dy.toFixed(3)}_${dz.toFixed(3)}`;
        if (!bondMap.has(key) || mag > bondMap.get(key).mag) {
          bondMap.set(key, { siA, siB, dx, dy, dz, d, mag, hasIm: Math.abs(compiled.tIm[i]) > 1e-5 });
        }
        if (!distSet.some(x => Math.abs(x - d) < 0.08)) distSet.push(d);
      }
      distSet.sort((u, v) => u - v);

      const drawList = [];
      const shellColors = ["#0f766e", "#c2410c", "#6366f1", "#a16207"];
      const bonds = Array.from(bondMap.values());
      for (let ix = 0; ix < nx; ix++) {
        for (let iy = 0; iy < ny; iy++) {
          for (let iz = 0; iz < nz; iz++) {
            const inHome = (ix === Math.floor(nx / 2) && iy === Math.floor(ny / 2) && iz === Math.floor(nz / 2));
            bonds.forEach(bd => {
              const shellIdx = distSet.findIndex(x => Math.abs(x - bd.d) < 0.08);
              if (shellIdx > 1 && !inHome) return;
              const atomA = atomLookup.get(`${ix}_${iy}_${iz}_${bd.siA}`);
              if (!atomA) return;
              const pA = atomA.pos, pB = [pA[0] + bd.dx, pA[1] + bd.dy, pA[2] + bd.dz];
              if (Math.hypot(pB[0] - cx, pB[1] - cy, pB[2] - cz) > maxR * 1.38) return;
              const qA = proj(pA), qB = proj(pB);
              drawList.push({
                kind: "bond", depth: 0.5 * (qA.depth + qB.depth), qA, qB,
                color: shellColors[Math.min(shellIdx, shellColors.length - 1)],
                width: shellIdx === 0 ? (inHome ? 2.5 : 1.7) : 1.4,
                dashed: shellIdx > 0 || bd.hasIm, alpha: inHome ? 0.92 : 0.45
              });
            });
          }
        }
      }
      atoms.forEach(at => {
        const q = proj(at.pos);
        drawList.push({
          kind: "atom", depth: q.depth, q,
          color: CPK_COLORS[at.species] || ORB_PALETTE[at.si % ORB_PALETTE.length],
          r: (at.inHome ? 11.5 : 8.5) * Math.max(0.7, Math.min(1.5, zoom)),
          label: at.inHome ? at.label : "", inHome: at.inHome
        });
      });
      drawList.sort((a, b) => a.depth - b.depth);

      drawList.forEach(item => {
        if (item.kind === "bond") {
          ctx.save();
          ctx.globalAlpha = item.alpha;
          ctx.strokeStyle = item.color;
          ctx.lineWidth = item.width;
          if (item.dashed) ctx.setLineDash([4, 3]);
          ctx.beginPath(); ctx.moveTo(item.qA.x, item.qA.y); ctx.lineTo(item.qB.x, item.qB.y); ctx.stroke();
          ctx.restore();
        } else {
          const { x, y } = item.q;
          const r = item.r;
          const grad = ctx.createRadialGradient(x - r * 0.32, y - r * 0.32, r * 0.12, x, y, r);
          grad.addColorStop(0, "#ffffff"); grad.addColorStop(0.35, item.color); grad.addColorStop(1, "#0f172a");
          ctx.save();
          ctx.globalAlpha = item.inHome ? 1.0 : 0.72;
          ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = grad; ctx.fill();
          ctx.strokeStyle = item.inHome ? "#1e293b" : "rgba(30,41,59,0.45)";
          ctx.lineWidth = item.inHome ? 1.2 : 0.8; ctx.stroke();
          if (item.label) {
            ctx.fillStyle = "#0f172a"; ctx.font = `700 10.5px ${PLOT_STYLE.font}`;
            ctx.textAlign = "center"; ctx.fillText(item.label, x, y - r - 4);
          }
          ctx.restore();
        }
      });

      // Basis compass bottom-left
      const compassO = [38, h - 34];
      const axisColors = ["#dc2626", "#16a34a", "#2563eb"];
      const axisLabels = ["a₁", "a₂", "a₃"];
      for (let ax = 0; ax < Math.min(3, dim === 1 ? 1 : 3); ax++) {
        const v = A[ax], len = Math.hypot(v[0], v[1], v[2]) || 1;
        const rv = rot3D([v[0] / len, v[1] / len, v[2] / len], yaw, pitch);
        const ex = compassO[0] + rv[0] * 24, ey = compassO[1] - rv[2] * 24;
        ctx.strokeStyle = axisColors[ax]; ctx.lineWidth = 1.8;
        ctx.beginPath(); ctx.moveTo(compassO[0], compassO[1]); ctx.lineTo(ex, ey); ctx.stroke();
        ctx.fillStyle = axisColors[ax]; ctx.font = `700 10.5px ${PLOT_STYLE.font}`; ctx.textAlign = "center";
        ctx.fillText(axisLabels[ax], ex + (ex - compassO[0]) * 0.35, ey + (ey - compassO[1]) * 0.35 + 3);
      }

      if (isLegendVisible(canvasId)) {
        ctx.fillStyle = "rgba(255,253,249,0.92)"; ctx.strokeStyle = "#e2e8f0"; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.roundRect(10, 10, Math.min(w - 20, 290), 22, 5); ctx.fill(); ctx.stroke();
        ctx.fillStyle = "#334155"; ctx.font = `600 11px Inter, sans-serif`; ctx.textAlign = "left";
        ctx.fillText(`Real-space (${dim}D) • ${compiled.sites.length} site${compiled.sites.length > 1 ? "s" : ""} • ${distSet.length} shell${distSet.length !== 1 ? "s" : ""}`, 18, 25);
      }
      ctx.restore();
    };

    RENDERERS.set(canvasId, drawFn);
    redrawCanvas(canvasId);
  }

  function drawBrillouinZone2D(canvasId, ctx, w, h, compiled, opts, isExport) {
    const P = global.TB_PHYSICS;
    const B = compiled.B;
    const kPath = opts.kPath || [];
    const dim = compiled.dim;
    const poly = dim >= 2 ? P.compute2DBzPolygon(B) : [[-0.5 * B[0][0], -0.2], [0.5 * B[0][0], -0.2], [0.5 * B[0][0], 0.2], [-0.5 * B[0][0], 0.2]];

    let maxK = 0.6;
    poly.forEach(([x, y]) => { maxK = Math.max(maxK, Math.hypot(x, y)); });
    kPath.forEach(pt => { const kc = P.kFracToCart(B, pt.k); maxK = Math.max(maxK, Math.hypot(kc[0], kc[1])); });
    maxK *= 1.22;

    const padL = 56, padR = 20, padT = 32, padB = 42;
    const availW = Math.max(100, w - padL - padR), availH = Math.max(100, h - padT - padB);
    const side = Math.min(availW, availH);
    const ox = padL + (availW - side) * 0.5;
    const oy = padT + (availH - side) * 0.5;

    let vb = VIEW_BOUNDS.get(canvasId);
    if (!vb || !vb.userZoomed || Math.abs(vb.baseXMax - maxK) > 1e-6) {
      vb = { xMin: -maxK, xMax: maxK, yMin: -maxK, yMax: maxK, baseXMin: -maxK, baseXMax: maxK, baseYMin: -maxK, baseYMax: maxK, padL: ox, padT: oy, plotW: side, plotH: side, userZoomed: false, xShort: "kx", yShort: "ky" };
      VIEW_BOUNDS.set(canvasId, vb);
    } else {
      vb.padL = ox; vb.padT = oy; vb.plotW = side; vb.plotH = side;
    }

    const mapX = kx => ox + ((kx - vb.xMin) / Math.max(1e-9, vb.xMax - vb.xMin)) * side;
    const mapY = ky => oy + ((vb.yMax - ky) / Math.max(1e-9, vb.yMax - vb.yMin)) * side;

    ctx.save();
    ctx.beginPath(); ctx.rect(ox, oy, side, side); ctx.clip();

    // Grid & origin axes
    niceTicks(vb.xMin, vb.xMax, 5).forEach(v => drawGridLine(ctx, mapX(v), oy, mapX(v), oy + side));
    niceTicks(vb.yMin, vb.yMax, 5).forEach(v => drawGridLine(ctx, ox, mapY(v), ox + side, mapY(v)));
    ctx.strokeStyle = "#cbd5e1"; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(ox, mapY(0)); ctx.lineTo(ox + side, mapY(0)); ctx.moveTo(mapX(0), oy); ctx.lineTo(mapX(0), oy + side); ctx.stroke();

    // 1st BZ polygon
    if (poly.length >= 3) {
      ctx.beginPath();
      poly.forEach(([kx, ky], i) => { if (i === 0) ctx.moveTo(mapX(kx), mapY(ky)); else ctx.lineTo(mapX(kx), mapY(ky)); });
      ctx.closePath();
      ctx.fillStyle = "rgba(15, 118, 110, 0.09)"; ctx.fill();
      ctx.strokeStyle = "#0f766e"; ctx.lineWidth = 2.0; ctx.stroke();
    }

    // b1, b2 vectors
    const drawRecip = (vec, col, lbl, oxLbl, oyLbl) => {
      if (Math.hypot(vec[0], vec[1]) < 1e-6) return;
      ctx.strokeStyle = col; ctx.lineWidth = 1.5; ctx.setLineDash([3, 3]);
      ctx.beginPath(); ctx.moveTo(mapX(0), mapY(0)); ctx.lineTo(mapX(vec[0] * 0.5), mapY(vec[1] * 0.5)); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = col;
      drawRichText(ctx, lbl, mapX(vec[0] * 0.36) + oxLbl, mapY(vec[1] * 0.36) + oyLbl, { font: `700 10.5px ${PLOT_STYLE.font}`, align: "left", baseline: "middle" });
    };
    drawRecip(B[0], "#b45309", "b_{1}/2", 4, 13);
    if (dim >= 2) drawRecip(B[1], "#7c3aed", "b_{2}/2", 6, -4);

    // High-symmetry k-path
    if (kPath.length >= 2) {
      ctx.strokeStyle = "#c2410c"; ctx.lineWidth = 2.4;
      ctx.beginPath();
      kPath.forEach((pt, idx) => {
        const kc = P.kFracToCart(B, pt.k);
        if (idx === 0) ctx.moveTo(mapX(kc[0]), mapY(kc[1])); else ctx.lineTo(mapX(kc[0]), mapY(kc[1]));
      });
      ctx.stroke();
      const drawn = new Set();
      kPath.forEach(pt => {
        const kc = P.kFracToCart(B, pt.k);
        const px = mapX(kc[0]), py = mapY(kc[1]);
        ctx.beginPath(); ctx.arc(px, py, 4.4, 0, Math.PI * 2);
        ctx.fillStyle = "#c2410c"; ctx.fill();
        ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 1.3; ctx.stroke();
        const k = `${pt.label}_${Math.round(px)}_${Math.round(py)}`;
        if (!drawn.has(k)) {
          drawn.add(k);
          ctx.fillStyle = PLOT_STYLE.ink; ctx.font = `700 11.5px ${PLOT_STYLE.font}`;
          ctx.fillText(pt.label, px + 7, py - 6);
        }
      });
    }

    // Highlight active inspected k-point from Live H(k) Inspector!
    if (Array.isArray(opts.inspectKFrac)) {
      const ikc = P.kFracToCart(B, opts.inspectKFrac);
      const ipx = mapX(ikc[0]), ipy = mapY(ikc[1]);
      ctx.save();
      ctx.strokeStyle = "#7c3aed"; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(ipx, ipy, 8.0, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = "#7c3aed";
      ctx.beginPath(); ctx.arc(ipx, ipy, 3.6, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 1.2; ctx.stroke();
      ctx.fillStyle = "#6d28d9";
      drawRichText(ctx, "k_{insp}", ipx + 10, ipy + 10, { font: `700 10.5px ${PLOT_STYLE.font}`, align: "left", baseline: "middle" });
      ctx.restore();
    }
    ctx.restore();

    ctx.strokeStyle = PLOT_STYLE.ink; ctx.lineWidth = PLOT_STYLE.borderW;
    ctx.strokeRect(ox, oy, side, side);

    ctx.fillStyle = PLOT_STYLE.ink;
    ctx.font = `${PLOT_STYLE.boldAxes ? "700" : "400"} ${PLOT_STYLE.tickSize - 1}px ${PLOT_STYLE.font}`;
    niceTicks(vb.xMin, vb.xMax, 5).forEach(v => {
      const px = mapX(v);
      if (px < ox - 1 || px > ox + side + 1) return;
      ctx.textAlign = "center"; ctx.textBaseline = "top"; ctx.fillText(fmtNum(v, 1), px, oy + side + 6);
    });
    niceTicks(vb.yMin, vb.yMax, 5).forEach(v => {
      const py = mapY(v);
      if (py < oy - 1 || py > oy + side + 1) return;
      ctx.textAlign = "right"; ctx.textBaseline = "middle"; ctx.fillText(fmtNum(v, 1), ox - 6, py);
    });
    ctx.fillStyle = PLOT_STYLE.ink;
    drawRichText(ctx, `1st Brillouin Zone (${dim}D) • ${kPath.map(p => p.label).join("–")}`, ox + side * 0.5, 8, { font: `700 ${PLOT_STYLE.titleSize - 1}px ${PLOT_STYLE.font}`, align: "center", baseline: "top" });
    const axFont = `${PLOT_STYLE.boldAxes ? "700" : "400"} ${PLOT_STYLE.axisSize - 1}px ${PLOT_STYLE.font}`;
    drawRichText(ctx, "k_{x} (Å^{-1})", ox + side * 0.5, h - 4, { font: axFont, align: "center", baseline: "bottom" });
    ctx.save(); ctx.translate(14, oy + side * 0.5); ctx.rotate(-Math.PI / 2); drawRichText(ctx, "k_{y} (Å^{-1})", 0, 0, { font: axFont, align: "center", baseline: "top" }); ctx.restore();
    drawZoomIndicator(ctx, ox, oy, isExport, vb);
  }

  // ==========================================================================
  // 2. Band Structure Plotter (Full Box-Zoom, Pan, Click m*, Band+DOS Split)
  // ==========================================================================
  function renderBandPlot(canvasId, bandData, dosData, opts = {}) {
    if (!bandData) return;
    attachInteractiveControls(canvasId);
    const title = opts.title || "Electronic Band Structure";
    PLOT_META.set(canvasId, { title, filename: opts.filename || "TB_Band_Structure" });

    // Bind TSV/CSV export table
    const headers = ["k_dist_invA", "kx_invA", "ky_invA", "kz_invA"];
    for (let b = 0; b < bandData.nBands; b++) headers.push(`E_band${b + 1}_eV`);
    if (bandData.spinful) for (let b = 0; b < bandData.nBands; b++) headers.push(`Sz_band${b + 1}`);
    const rows = [];
    for (let ik = 0; ik < bandData.nk; ik++) {
      const r = [bandData.kDist[ik], bandData.ksCart[ik][0], bandData.ksCart[ik][1], bandData.ksCart[ik][2]];
      for (let b = 0; b < bandData.nBands; b++) r.push(bandData.bands[b][ik]);
      if (bandData.spinful) for (let b = 0; b < bandData.nBands; b++) r.push(bandData.spinZ[b][ik]);
      rows.push(r);
    }
    EXPORT_DATA.set(canvasId, { headers, rows });

    // Register Band click callback for Effective Mass m*/m0 fitting
    if (typeof opts.onPickBandPoint === "function") {
      CLICK_CALLBACKS.set(canvasId, opts.onPickBandPoint);
    }
    ORBIT_HANDLERS.delete(canvasId);

    // True vector SVG generator
    VECTOR_SVG_GEN.set(canvasId, () => generateBandSVG(bandData, { title, eFermi: opts.eFermi, canvasId }));

    const colorMode = opts.colorMode || "standard";
    const selectedOrb = opts.selectedOrb || (bandData.orbNames[0] || "all");
    const splitDos = Boolean(opts.splitDos && dosData);
    const eFermi = opts.eFermi != null ? opts.eFermi : (dosData ? dosData.eFermi : (bandData.summary?.eFermi ?? 0));
    const isOrbLz = colorMode === "orbLz" && bandData.hasLz && Array.isArray(bandData.orbLz);
    const showSpinBar = (colorMode.startsWith("spin") && bandData.spinful) || isOrbLz;
    let lzAbsMax = 2.0;
    if (isOrbLz) {
      let mx = 0.5;
      for (let b = 0; b < bandData.nBands; b++) {
        for (let ik = 0; ik < bandData.nk; ik++) {
          const v = Math.abs(bandData.orbLz[b][ik]);
          if (v > mx) mx = v;
        }
      }
      lzAbsMax = mx > 1.2 ? 2.0 : 1.0;
    }

    const kMinFull = bandData.kDist[0];
    const kMaxFull = bandData.kDist[bandData.nk - 1] || 1;
    const eSpan = Math.max(0.5, bandData.summary.eMax - bandData.summary.eMin);
    const eMinFull = bandData.summary.eMin - 0.12 * eSpan;
    const eMaxFull = bandData.summary.eMax + 0.12 * eSpan;

    const drawFn = (ctx, w, h, dpr, isExport) => {
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = PLOT_STYLE.bgColor;
      ctx.fillRect(0, 0, w, h);

      const padL = 62, padT = 34, padB = 42;
      const spinBarW = showSpinBar ? 54 : 0;
      const dosPanelW = splitDos ? Math.max(115, Math.round((w - padL - 22 - spinBarW) * 0.25)) : 0;
      const dosGap = splitDos ? 14 : 0;
      const padR = 20 + spinBarW + dosPanelW + dosGap;
      const plotW = Math.max(120, w - padL - padR);
      const plotH = Math.max(100, h - padT - padB);

      let vb = VIEW_BOUNDS.get(canvasId);
      if (!vb || !vb.userZoomed || Math.abs(vb.baseXMax - kMaxFull) > 1e-6 || Math.abs(vb.baseYMin - eMinFull) > 1e-6 || Math.abs(vb.baseYMax - eMaxFull) > 1e-6) {
        vb = { xMin: kMinFull, xMax: kMaxFull, yMin: eMinFull, yMax: eMaxFull, baseXMin: kMinFull, baseXMax: kMaxFull, baseYMin: eMinFull, baseYMax: eMaxFull, padL, padT, plotW, plotH, userZoomed: false, xShort: "k", yShort: "E" };
        VIEW_BOUNDS.set(canvasId, vb);
      } else {
        vb.padL = padL; vb.padT = padT; vb.plotW = plotW; vb.plotH = plotH;
      }

      const mapX = s => padL + ((s - vb.xMin) / Math.max(1e-9, vb.xMax - vb.xMin)) * plotW;
      const mapY = e => padT + ((vb.yMax - e) / Math.max(1e-9, vb.yMax - vb.yMin)) * plotH;

      const tickLen = PLOT_STYLE.tickDir === "none" ? 0 : (PLOT_STYLE.tickDir === "in" ? 5 : -5);

      // Y ticks & horizontal grid
      ctx.font = `${PLOT_STYLE.boldAxes ? "700" : "400"} ${PLOT_STYLE.tickSize}px ${PLOT_STYLE.font}`;
      niceTicks(vb.yMin, vb.yMax, 6).forEach(yv => {
        const py = mapY(yv);
        if (py < padT - 1 || py > padT + plotH + 1) return;
        drawGridLine(ctx, padL, py, padL + plotW, py);
        if (tickLen !== 0) {
          drawTickMark(ctx, padL, py, padL + tickLen, py);
          drawTickMark(ctx, padL + plotW, py, padL + plotW - tickLen, py);
        }
        ctx.fillStyle = PLOT_STYLE.ink;
        ctx.textAlign = "right"; ctx.textBaseline = "middle";
        ctx.fillText(fmtNum(yv, Math.abs(vb.yMax - vb.yMin) < 2 ? 2 : 1), padL - 7, py);
      });

      // High-symmetry vertical lines & X ticks
      bandData.ticks.forEach(tk => {
        const px = mapX(tk.s);
        if (px < padL - 1 || px > padL + plotW + 1) return;
        ctx.save();
        ctx.strokeStyle = "#94a3b8"; ctx.lineWidth = 0.95; ctx.setLineDash([4, 3]);
        ctx.beginPath(); ctx.moveTo(px, padT); ctx.lineTo(px, padT + plotH); ctx.stroke();
        ctx.restore();
        ctx.fillStyle = PLOT_STYLE.ink;
        ctx.font = `700 ${PLOT_STYLE.tickSize}px ${PLOT_STYLE.font}`;
        ctx.textAlign = "center"; ctx.textBaseline = "top";
        ctx.fillText(tk.label, px, padT + plotH + 7);
      });

      // Clip interior
      ctx.save();
      ctx.beginPath(); ctx.rect(padL, padT, plotW, plotH); ctx.clip();

      if (PLOT_STYLE.showFermi && Number.isFinite(eFermi)) {
        const fy = mapY(eFermi);
        ctx.strokeStyle = PLOT_STYLE.efColor; ctx.lineWidth = 1.3; ctx.setLineDash([6, 4]);
        ctx.beginPath(); ctx.moveTo(padL, fy); ctx.lineTo(padL + plotW, fy); ctx.stroke();
        ctx.setLineDash([]);
        const efTxt = `E_{F} = ${fmtNum(eFermi, 2)} eV`;
        const efFont = `700 ${PLOT_STYLE.legendSize}px ${PLOT_STYLE.font}`;
        const tw = measureRichText(ctx, efTxt, efFont);
        const bx = padL + plotW - tw - 12;
        const by = Math.max(padT + 12, fy - 11);
        ctx.fillStyle = "rgba(255, 253, 249, 0.92)";
        ctx.fillRect(bx - 4, by - 8, tw + 8, 16);
        ctx.fillStyle = PLOT_STYLE.efColor;
        drawRichText(ctx, efTxt, bx, by, { font: efFont, align: "left", baseline: "middle" });
      }

      const nBands = bandData.nBands, nk = bandData.nk, kDist = bandData.kDist;
      const spinArr = colorMode === "spinX" ? bandData.spinX : colorMode === "spinY" ? bandData.spinY : bandData.spinZ;

      for (let b = 0; b < nBands; b++) {
        const Eb = bandData.bands[b];
        if (colorMode === "standard" || (colorMode.startsWith("spin") && !bandData.spinful) || (colorMode === "orbLz" && !isOrbLz)) {
          ctx.strokeStyle = PLOT_STYLE.bandColor; ctx.lineWidth = PLOT_STYLE.lineW;
          ctx.beginPath();
          for (let ik = 0; ik < nk; ik++) {
            const px = mapX(kDist[ik]), py = mapY(Eb[ik]);
            if (ik === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
          }
          ctx.stroke();
        } else if (isOrbLz) {
          ctx.lineCap = "round"; ctx.lineWidth = PLOT_STYLE.lineW + 0.5;
          const lzArr = bandData.orbLz[b];
          for (let ik = 0; ik < nk - 1; ik++) {
            const vNorm = 0.5 * (lzArr[ik] + lzArr[ik + 1]) / lzAbsMax;
            ctx.strokeStyle = spinColorCss(vNorm);
            ctx.beginPath();
            ctx.moveTo(mapX(kDist[ik]), mapY(Eb[ik]));
            ctx.lineTo(mapX(kDist[ik + 1]), mapY(Eb[ik + 1]));
            ctx.stroke();
          }
        } else if (colorMode.startsWith("spin") && bandData.spinful) {
          ctx.lineCap = "round"; ctx.lineWidth = PLOT_STYLE.lineW + 0.45;
          for (let ik = 0; ik < nk - 1; ik++) {
            ctx.strokeStyle = spinColorCss(0.5 * (spinArr[b][ik] + spinArr[b][ik + 1]));
            ctx.beginPath();
            ctx.moveTo(mapX(kDist[ik]), mapY(Eb[ik]));
            ctx.lineTo(mapX(kDist[ik + 1]), mapY(Eb[ik + 1]));
            ctx.stroke();
          }
        } else if (colorMode === "orbital" || colorMode === "sublattice") {
          ctx.strokeStyle = "rgba(100,116,139,0.35)"; ctx.lineWidth = 1.0;
          ctx.beginPath();
          for (let ik = 0; ik < nk; ik++) {
            const px = mapX(kDist[ik]), py = mapY(Eb[ik]);
            if (ik === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
          }
          ctx.stroke();

          const names = colorMode === "orbital" ? bandData.orbNames : bandData.subNames;
          const dict = colorMode === "orbital" ? bandData.orbWeights : bandData.subWeights;
          const useAll = (colorMode === "sublattice" || selectedOrb === "all");
          if (useAll) {
            for (let ik = 0; ik < nk; ik++) {
              let bestIdx = 0, bestW = -1;
              for (let oi = 0; oi < names.length; oi++) {
                const wv = dict[names[oi]][b][ik];
                if (wv > bestW) { bestW = wv; bestIdx = oi; }
              }
              ctx.fillStyle = ORB_PALETTE[bestIdx % ORB_PALETTE.length];
              ctx.beginPath(); ctx.arc(mapX(kDist[ik]), mapY(Eb[ik]), 1.15 + bestW * 2.9, 0, Math.PI * 2); ctx.fill();
            }
          } else {
            const wArr = dict[selectedOrb]?.[b];
            const col = ORB_PALETTE[Math.max(0, names.indexOf(selectedOrb)) % ORB_PALETTE.length];
            if (wArr) {
              ctx.fillStyle = col;
              for (let ik = 0; ik < nk; ik++) {
                const wv = wArr[ik];
                if (wv < 0.03) continue;
                ctx.globalAlpha = 0.25 + 0.75 * wv;
                ctx.beginPath(); ctx.arc(mapX(kDist[ik]), mapY(Eb[ik]), 1.0 + wv * 3.8, 0, Math.PI * 2); ctx.fill();
              }
              ctx.globalAlpha = 1.0;
            }
          }
        }
      }

      // VBM -> CBM Gap annotation
      const sm = bandData.summary;
      if (PLOT_STYLE.showGapBadge && sm.gap > 0.015 && sm.vbm && sm.cbm) {
        const vx = mapX(sm.vbm.s), vy = mapY(sm.vbm.E);
        const cxp = mapX(sm.cbm.s), cyp = mapY(sm.cbm.E);
        ctx.strokeStyle = "#b45309"; ctx.lineWidth = 1.5; ctx.setLineDash([3, 2]);
        ctx.beginPath(); ctx.moveTo(vx, vy); ctx.lineTo(cxp, cyp); ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = "#b45309";
        [[vx, vy], [cxp, cyp]].forEach(([px, py]) => { ctx.beginPath(); ctx.arc(px, py, 3.6, 0, Math.PI * 2); ctx.fill(); });
        const label = `${sm.isDirect ? "Direct" : "Indirect"} E_{g} = ${fmtNum(sm.gap, 3)} eV`;
        const gFont = `700 ${PLOT_STYLE.legendSize}px ${PLOT_STYLE.font}`;
        const tw = measureRichText(ctx, label, gFont);
        const midX = 0.5 * (vx + cxp);
        const placeLeft = midX > padL + plotW * 0.56;
        const bx = placeLeft
          ? Math.max(padL + 8, midX - tw - 14)
          : Math.min(padL + plotW - tw - 14, Math.max(padL + 8, midX + 8));
        const my = 0.5 * (vy + cyp);
        ctx.fillStyle = "rgba(255,251,235,0.95)"; ctx.strokeStyle = "#d97706"; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.roundRect(bx - 5, my - 10, tw + 10, 20, 4); ctx.fill(); ctx.stroke();
        ctx.fillStyle = "#92400e";
        drawRichText(ctx, label, bx, my, { font: gFont, align: "left", baseline: "middle" });
      }

      // Clicked Effective Mass parabola overlay
      if (opts.pickedPoint) {
        const pk = opts.pickedPoint;
        if (Number.isFinite(pk.d2E)) {
          const dkSpan = (vb.xMax - vb.xMin) * 0.09;
          ctx.strokeStyle = "#7c3aed"; ctx.lineWidth = 2.0; ctx.setLineDash([4, 3]);
          ctx.beginPath();
          for (let step = -16; step <= 16; step++) {
            const ds = (step / 16) * dkSpan;
            const eFit = pk.E + (pk.dE || 0) * ds + 0.5 * pk.d2E * ds * ds;
            const fx = mapX(pk.s + ds), fy = mapY(eFit);
            if (step === -16) ctx.moveTo(fx, fy); else ctx.lineTo(fx, fy);
          }
          ctx.stroke(); ctx.setLineDash([]);
        }
        ctx.beginPath(); ctx.arc(mapX(pk.s), mapY(pk.E), 5.2, 0, Math.PI * 2);
        ctx.fillStyle = "#7c3aed"; ctx.fill(); ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 1.6; ctx.stroke();
      }
      ctx.restore(); // end clip

      ctx.strokeStyle = PLOT_STYLE.ink; ctx.lineWidth = PLOT_STYLE.borderW;
      ctx.strokeRect(padL, padT, plotW, plotH);

      // Title & Axis Labels
      ctx.fillStyle = PLOT_STYLE.ink;
      drawRichText(ctx, title, padL + plotW * 0.5, 8, { font: `700 ${PLOT_STYLE.titleSize}px ${PLOT_STYLE.font}`, align: "center", baseline: "top" });

      ctx.save();
      ctx.translate(16, padT + plotH * 0.5); ctx.rotate(-Math.PI / 2);
      ctx.font = `${PLOT_STYLE.boldAxes ? "700" : "400"} ${PLOT_STYLE.axisSize}px ${PLOT_STYLE.font}`;
      ctx.textAlign = "center"; ctx.textBaseline = "top";
      ctx.fillText("Energy (eV)", 0, 0);
      ctx.restore();

      // Legend for Orbital / Sublattice Fat-Bands
      if (isLegendVisible(canvasId) && (colorMode === "orbital" || colorMode === "sublattice")) {
        const names = colorMode === "orbital" ? bandData.orbNames : bandData.subNames;
        const items = (colorMode === "orbital" && selectedOrb !== "all") ? [selectedOrb] : names.slice(0, 6);
        const lFont = `700 ${PLOT_STYLE.legendSize}px ${PLOT_STYLE.font}`;
        const richItems = items.map(nm => ({ nm, rich: colorMode === "orbital" ? formatOrbitalRich(nm) : nm }));
        const widths = richItems.map(it => measureRichText(ctx, it.rich, lFont) + 20);
        const totalLegW = Math.min(plotW - 12, widths.reduce((a, b) => a + b, 10));
        const lx = padL + plotW - totalLegW - 6, ly = padT + 6;
        ctx.save();
        ctx.fillStyle = "rgba(255,255,255,0.94)"; ctx.strokeStyle = "#cbd5e1"; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.roundRect(lx, ly, totalLegW, 22, 4); ctx.fill(); ctx.stroke();
        let cx = lx + 8;
        richItems.forEach((it, idx) => {
          if (cx + widths[idx] > lx + totalLegW + 2) return;
          const cIdx = names.indexOf(it.nm);
          ctx.fillStyle = ORB_PALETTE[cIdx % ORB_PALETTE.length];
          ctx.beginPath(); ctx.arc(cx + 3, ly + 11, 3.6, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = PLOT_STYLE.ink;
          drawRichText(ctx, it.rich, cx + 10, ly + 11, { font: lFont, align: "left", baseline: "middle" });
          cx += widths[idx];
        });
        ctx.restore();
      }

      // Spin / Orbital Angular Momentum Colorbar
      if (showSpinBar) {
        const bx = padL + plotW + (splitDos ? dosGap + dosPanelW : 0) + 12, bw = 12;
        for (let py = 0; py < plotH; py++) {
          ctx.fillStyle = spinColorCss(1 - (2 * py) / Math.max(1, plotH - 1));
          ctx.fillRect(bx, padT + py, bw, 1.5);
        }
        ctx.strokeStyle = PLOT_STYLE.ink; ctx.lineWidth = 1; ctx.strokeRect(bx, padT, bw, plotH);
        ctx.fillStyle = PLOT_STYLE.ink; ctx.font = `700 ${PLOT_STYLE.tickSize - 1}px ${PLOT_STYLE.font}`;
        ctx.textAlign = "left"; ctx.textBaseline = "middle";
        ctx.fillText(isOrbLz ? `+${lzAbsMax}` : "+1", bx + bw + 4, padT + 4);
        ctx.fillText("0", bx + bw + 4, padT + plotH * 0.5);
        ctx.fillText(isOrbLz ? `−${lzAbsMax}` : "−1", bx + bw + 4, padT + plotH - 4);
        const sRich = isOrbLz ? "⟨L_{z}⟩" : (colorMode === "spinX" ? "⟨S_{x}⟩" : colorMode === "spinY" ? "⟨S_{y}⟩" : "⟨S_{z}⟩");
        drawRichText(ctx, sRich, bx + bw * 0.5, padT - 11, { font: `700 ${PLOT_STYLE.tickSize - 1}px ${PLOT_STYLE.font}`, align: "center", baseline: "middle" });
      }

      // Side-by-Side Aligned DOS Panel
      if (splitDos && dosData) {
        const dx0 = padL + plotW + dosGap;
        let maxD = 0.1;
        for (let i = 0; i < dosData.gridE.length; i++) {
          if (dosData.gridE[i] >= vb.yMin && dosData.gridE[i] <= vb.yMax && dosData.totalDos[i] > maxD) maxD = dosData.totalDos[i];
        }
        maxD *= 1.12;
        const mapDosX = d => dx0 + (d / maxD) * dosPanelW;
        ctx.save();
        ctx.beginPath(); ctx.rect(dx0, padT, dosPanelW, plotH); ctx.clip();
        ctx.beginPath();
        ctx.moveTo(dx0, mapY(dosData.gridE[0]));
        for (let i = 0; i < dosData.gridE.length; i++) ctx.lineTo(mapDosX(dosData.totalDos[i]), mapY(dosData.gridE[i]));
        ctx.lineTo(dx0, mapY(dosData.gridE[dosData.gridE.length - 1]));
        ctx.closePath();
        ctx.fillStyle = "rgba(15, 118, 110, 0.14)"; ctx.fill();
        ctx.strokeStyle = "#0f766e"; ctx.lineWidth = 1.6; ctx.stroke();

        dosData.orbNames.slice(0, 5).forEach((nm, oi) => {
          const arr = dosData.pdos[nm];
          ctx.strokeStyle = ORB_PALETTE[oi % ORB_PALETTE.length]; ctx.lineWidth = 1.25;
          ctx.beginPath();
          for (let i = 0; i < dosData.gridE.length; i++) {
            const px = mapDosX(arr[i]), py = mapY(dosData.gridE[i]);
            if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
          }
          ctx.stroke();
        });
        if (PLOT_STYLE.showFermi && Number.isFinite(eFermi)) {
          const fy = mapY(eFermi);
          ctx.strokeStyle = PLOT_STYLE.efColor; ctx.lineWidth = 1.2; ctx.setLineDash([5, 3]);
          ctx.beginPath(); ctx.moveTo(dx0, fy); ctx.lineTo(dx0 + dosPanelW, fy); ctx.stroke();
          ctx.setLineDash([]);
        }
        ctx.restore();
        ctx.strokeStyle = PLOT_STYLE.ink; ctx.lineWidth = PLOT_STYLE.borderW;
        ctx.strokeRect(dx0, padT, dosPanelW, plotH);
        ctx.fillStyle = PLOT_STYLE.ink; ctx.font = `700 ${PLOT_STYLE.tickSize - 1}px ${PLOT_STYLE.font}`;
        ctx.textAlign = "center"; ctx.textBaseline = "top";
        ctx.fillText("DOS / PDOS", dx0 + dosPanelW * 0.5, padT + plotH + 7);
      }

      drawZoomIndicator(ctx, padL, padT, isExport, vb);
      ctx.restore();
    };

    RENDERERS.set(canvasId, drawFn);
    redrawCanvas(canvasId);
  }

  // ==========================================================================
  // 3. 2D BZ Heatmap (Zoomable & Pannable!) + Contours + Spin Texture + 3D Mesh
  // ==========================================================================
  function render2DSurface(canvasId, surfData, view3D, opts = {}) {
    if (!surfData) return;
    attachInteractiveControls(canvasId);
    const mode = opts.mode || "2d";
    const title = opts.title || `${mode === "3d" ? "3D Dispersion Surface" : "2D BZ Dispersion"} — Band ${surfData.bandIdx + 1}`;
    PLOT_META.set(canvasId, { title, filename: `TB_BZ_Band${surfData.bandIdx + 1}_${mode}` });

    // Bind 2D grid TSV data
    const n = surfData.nGrid;
    const headers = surfData.spinful ? ["kx_invA", "ky_invA", "E_eV", "Sx", "Sy", "Sz"] : ["kx_invA", "ky_invA", "E_eV"];
    const rows = [];
    for (let iy = 0; iy < n; iy++) {
      const ky = -surfData.kyMax + (2 * surfData.kyMax * iy) / (n - 1);
      for (let ix = 0; ix < n; ix++) {
        const kx = -surfData.kxMax + (2 * surfData.kxMax * ix) / (n - 1);
        const idx = iy * n + ix;
        rows.push(surfData.spinful ? [kx, ky, surfData.energies[idx], surfData.sx[idx], surfData.sy[idx], surfData.sz[idx]] : [kx, ky, surfData.energies[idx]]);
      }
    }
    EXPORT_DATA.set(canvasId, { headers, rows });

    // Register 3D orbit handler when mode === "3d"
    ORBIT_HANDLERS.set(canvasId, {
      is3D: () => (opts.mode || "2d") === "3d",
      isZoomed: () => Math.abs((view3D.zoom ?? 1.0) - 1.0) > 0.03,
      orbit: (dx, dy) => {
        view3D.yaw = (view3D.yaw ?? 0.65) + dx * 0.01;
        view3D.pitch = Math.max(0.1, Math.min(1.45, (view3D.pitch ?? 0.62) + dy * 0.01));
      },
      pan: (dx, dy) => {
        view3D.panX = (view3D.panX || 0) + dx;
        view3D.panY = (view3D.panY || 0) + dy;
      },
      zoom: (factor) => {
        view3D.zoom = Math.max(0.5, Math.min(3.0, (view3D.zoom ?? 1.0) * (1 / factor)));
      },
      reset: () => {
        view3D.yaw = 0.65; view3D.pitch = 0.62; view3D.zoom = 1.0; view3D.panX = 0; view3D.panY = 0;
      }
    });
    const cv = document.getElementById(canvasId);
    if (cv) cv.style.cursor = mode === "3d" ? "grab" : "crosshair";

    const cmap = opts.colormap || PLOT_STYLE.colormap || "viridis";

    const drawFn = (ctx, w, h, dpr, isExport) => {
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = PLOT_STYLE.bgColor;
      ctx.fillRect(0, 0, w, h);

      if (mode === "3d") {
        draw3DSurfaceMesh(ctx, w, h, surfData, view3D, title, cmap);
        ctx.restore();
        return;
      }

      const padL = 56, padR = 72, padT = 34, padB = 42;
      const availW = Math.max(110, w - padL - padR), availH = Math.max(110, h - padT - padB);
      const aspect = surfData.kxMax / Math.max(1e-6, surfData.kyMax);
      let plotW = availW, plotH = availH;
      if (availW / availH > aspect) plotW = availH * aspect; else plotH = availW / aspect;
      const ox = padL + (availW - plotW) * 0.5;
      const oy = padT + (availH - plotH) * 0.5;

      const sampleAt = (kx, ky) => {
        const fx = (kx + surfData.kxMax) / (2 * surfData.kxMax);
        const fy = (ky + surfData.kyMax) / (2 * surfData.kyMax);
        if (fx < 0 || fx > 1 || fy < 0 || fy > 1) return null;
        const ix = Math.max(0, Math.min(n - 1, Math.round(fx * (n - 1))));
        const iy = Math.max(0, Math.min(n - 1, Math.round(fy * (n - 1))));
        return surfData.energies[iy * n + ix];
      };

      let vb = VIEW_BOUNDS.get(canvasId);
      if (!vb || !vb.userZoomed || Math.abs(vb.baseXMax - surfData.kxMax) > 1e-6 || Math.abs(vb.baseYMax - surfData.kyMax) > 1e-6) {
        vb = {
          xMin: -surfData.kxMax, xMax: surfData.kxMax, yMin: -surfData.kyMax, yMax: surfData.kyMax,
          baseXMin: -surfData.kxMax, baseXMax: surfData.kxMax, baseYMin: -surfData.kyMax, baseYMax: surfData.kyMax,
          padL: ox, padT: oy, plotW, plotH, userZoomed: false, xShort: "kx", yShort: "ky", sampleAt
        };
        VIEW_BOUNDS.set(canvasId, vb);
      } else {
        vb.padL = ox; vb.padT = oy; vb.plotW = plotW; vb.plotH = plotH; vb.sampleAt = sampleAt;
      }

      const mapKx = kx => ox + ((kx - vb.xMin) / Math.max(1e-9, vb.xMax - vb.xMin)) * plotW;
      const mapKy = ky => oy + ((vb.yMax - ky) / Math.max(1e-9, vb.yMax - vb.yMin)) * plotH;

      const eMin = surfData.eMin, eMax = surfData.eMax, eSpan = Math.max(1e-6, eMax - eMin);

      // Build full heatmap offscreen image and draw mapped to current zoomed viewport!
      const off = document.createElement("canvas");
      off.width = n; off.height = n;
      const octx = off.getContext("2d");
      const img = octx.createImageData(n, n);
      const d = img.data;
      for (let iy = 0; iy < n; iy++) {
        for (let ix = 0; ix < n; ix++) {
          const [r, g, b] = sampleColormap(cmap, (surfData.energies[iy * n + ix] - eMin) / eSpan);
          const dst = ((n - 1 - iy) * n + ix) * 4;
          d[dst] = r; d[dst + 1] = g; d[dst + 2] = b; d[dst + 3] = 255;
        }
      }
      octx.putImageData(img, 0, 0);

      ctx.save();
      ctx.beginPath(); ctx.rect(ox, oy, plotW, plotH); ctx.clip();

      const dx0 = mapKx(-surfData.kxMax), dx1 = mapKx(surfData.kxMax);
      const dy0 = mapKy(surfData.kyMax), dy1 = mapKy(-surfData.kyMax);
      ctx.drawImage(off, dx0, dy0, dx1 - dx0, dy1 - dy0);

      const drawContour = (level, strokeStyle, lineWidth, dashed = false) => {
        ctx.save();
        ctx.strokeStyle = strokeStyle; ctx.lineWidth = lineWidth;
        if (dashed) ctx.setLineDash([4, 3]);
        ctx.beginPath();
        for (let iy = 0; iy < n - 1; iy++) {
          const ky0 = -surfData.kyMax + (2 * surfData.kyMax * iy) / (n - 1);
          const ky1 = -surfData.kyMax + (2 * surfData.kyMax * (iy + 1)) / (n - 1);
          for (let ix = 0; ix < n - 1; ix++) {
            const kx0 = -surfData.kxMax + (2 * surfData.kxMax * ix) / (n - 1);
            const kx1 = -surfData.kxMax + (2 * surfData.kxMax * (ix + 1)) / (n - 1);
            const v00 = surfData.energies[iy * n + ix] - level;
            const v10 = surfData.energies[iy * n + ix + 1] - level;
            const v11 = surfData.energies[(iy + 1) * n + ix + 1] - level;
            const v01 = surfData.energies[(iy + 1) * n + ix] - level;
            const pts = [];
            const interp = (a, b, va, vb2) => a + (b - a) * (va / (va - vb2));
            if ((v00 < 0) !== (v10 < 0)) pts.push([interp(kx0, kx1, v00, v10), ky0]);
            if ((v10 < 0) !== (v11 < 0)) pts.push([kx1, interp(ky0, ky1, v10, v11)]);
            if ((v11 < 0) !== (v01 < 0)) pts.push([interp(kx1, kx0, v11, v01), ky1]);
            if ((v01 < 0) !== (v00 < 0)) pts.push([kx0, interp(ky1, ky0, v01, v00)]);
            if (pts.length >= 2) { ctx.moveTo(mapKx(pts[0][0]), mapKy(pts[0][1])); ctx.lineTo(mapKx(pts[1][0]), mapKy(pts[1][1])); }
            if (pts.length === 4) { ctx.moveTo(mapKx(pts[2][0]), mapKy(pts[2][1])); ctx.lineTo(mapKx(pts[3][0]), mapKy(pts[3][1])); }
          }
        }
        ctx.stroke();
        ctx.restore();
      };

      if (opts.showContours !== false) {
        for (let li = 1; li < 7; li++) drawContour(eMin + (eSpan * li) / 7, "rgba(255,255,255,0.34)", 0.9);
      }
      if (opts.contourEnergy != null && Number.isFinite(opts.contourEnergy)) {
        drawContour(opts.contourEnergy, "#fef08a", 2.4);
        drawContour(opts.contourEnergy, "#c2410c", 1.15, true);
      }

      if (surfData.bzPoly && surfData.bzPoly.length >= 3) {
        ctx.save();
        ctx.strokeStyle = "rgba(255,255,255,0.92)"; ctx.lineWidth = 1.9; ctx.setLineDash([5, 3]);
        ctx.beginPath();
        surfData.bzPoly.forEach(([kx, ky], idx) => { if (idx === 0) ctx.moveTo(mapKx(kx), mapKy(ky)); else ctx.lineTo(mapKx(kx), mapKy(ky)); });
        ctx.closePath(); ctx.stroke();
        ctx.restore();
      }

      if (opts.showSpinTexture && surfData.spinful) {
        const stride = Math.max(2, Math.floor(n / 13));
        const arrowMax = Math.min(plotW, plotH) / 16;
        for (let iy = Math.floor(stride / 2); iy < n; iy += stride) {
          const ky = -surfData.kyMax + (2 * surfData.kyMax * iy) / (n - 1);
          for (let ix = Math.floor(stride / 2); ix < n; ix += stride) {
            const kx = -surfData.kxMax + (2 * surfData.kxMax * ix) / (n - 1);
            const idx = iy * n + ix;
            const sx = surfData.sx[idx], sy = surfData.sy[idx], sz = surfData.sz[idx];
            const px = mapKx(kx), py = mapKy(ky), mag = Math.hypot(sx, sy), col = spinColorCss(sz);
            if (mag > 0.04) {
              const dx = (sx / Math.max(mag, 0.5)) * arrowMax, dy = -(sy / Math.max(mag, 0.5)) * arrowMax;
              ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + dx, py + dy); ctx.stroke();
              ctx.strokeStyle = col; ctx.lineWidth = 1.45; ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + dx, py + dy); ctx.stroke();
              const ang = Math.atan2(dy, dx);
              ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(px + dx, py + dy);
              ctx.lineTo(px + dx - 5 * Math.cos(ang - 0.5), py + dy - 5 * Math.sin(ang - 0.5));
              ctx.lineTo(px + dx - 5 * Math.cos(ang + 0.5), py + dy - 5 * Math.sin(ang + 0.5));
              ctx.closePath(); ctx.fill();
            } else {
              ctx.fillStyle = col; ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 1.1;
              ctx.beginPath(); ctx.arc(px, py, 3.1, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
            }
          }
        }
      }
      ctx.restore();

      ctx.strokeStyle = PLOT_STYLE.ink; ctx.lineWidth = PLOT_STYLE.borderW;
      ctx.strokeRect(ox, oy, plotW, plotH);

      ctx.fillStyle = PLOT_STYLE.ink;
      ctx.font = `${PLOT_STYLE.boldAxes ? "700" : "400"} ${PLOT_STYLE.tickSize - 1}px ${PLOT_STYLE.font}`;
      niceTicks(vb.xMin, vb.xMax, 5).forEach(v => {
        const px = mapKx(v);
        if (px < ox - 1 || px > ox + plotW + 1) return;
        ctx.textAlign = "center"; ctx.textBaseline = "top"; ctx.fillText(fmtNum(v, 1), px, oy + plotH + 6);
      });
      niceTicks(vb.yMin, vb.yMax, 5).forEach(v => {
        const py = mapKy(v);
        if (py < oy - 1 || py > oy + plotH + 1) return;
        ctx.textAlign = "right"; ctx.textBaseline = "middle"; ctx.fillText(fmtNum(v, 1), ox - 6, py);
      });

      drawRichText(ctx, title, ox + plotW * 0.5, 8, { font: `700 ${PLOT_STYLE.titleSize - 1}px ${PLOT_STYLE.font}`, align: "center", baseline: "top" });
      const ax2Font = `${PLOT_STYLE.boldAxes ? "700" : "400"} ${PLOT_STYLE.axisSize - 1}px ${PLOT_STYLE.font}`;
      drawRichText(ctx, "k_{x} (Å^{-1})", ox + plotW * 0.5, h - 4, { font: ax2Font, align: "center", baseline: "bottom" });
      ctx.save(); ctx.translate(14, oy + plotH * 0.5); ctx.rotate(-Math.PI / 2); drawRichText(ctx, "k_{y} (Å^{-1})", 0, 0, { font: ax2Font, align: "center", baseline: "top" }); ctx.restore();

      // Colorbar
      const cbx = ox + plotW + 14, cbw = 13;
      for (let py = 0; py < plotH; py++) {
        const [r, g, b] = sampleColormap(cmap, 1 - py / Math.max(1, plotH - 1));
        ctx.fillStyle = `rgb(${r},${g},${b})`; ctx.fillRect(cbx, oy + py, cbw, 1.5);
      }
      ctx.strokeStyle = PLOT_STYLE.ink; ctx.lineWidth = 1; ctx.strokeRect(cbx, oy, cbw, plotH);
      ctx.fillStyle = PLOT_STYLE.ink; ctx.font = `700 ${PLOT_STYLE.tickSize - 2}px ${PLOT_STYLE.font}`;
      ctx.textAlign = "left"; ctx.textBaseline = "middle";
      ctx.fillText(fmtNum(eMax, 2), cbx + cbw + 5, oy + 4);
      ctx.fillText(fmtNum(0.5 * (eMin + eMax), 2), cbx + cbw + 5, oy + plotH * 0.5);
      ctx.fillText(fmtNum(eMin, 2), cbx + cbw + 5, oy + plotH - 4);
      ctx.textAlign = "center"; ctx.fillText("E (eV)", cbx + cbw * 0.5, oy - 10);

      drawZoomIndicator(ctx, ox, oy, isExport, vb);
      ctx.restore();
    };

    RENDERERS.set(canvasId, drawFn);
    redrawCanvas(canvasId);
  }

  function draw3DSurfaceMesh(ctx, w, h, surfData, view3D, title, cmap) {
    const yaw = view3D.yaw ?? 0.65, pitch = view3D.pitch ?? 0.62, zoom = view3D.zoom ?? 1.0;
    const panX = view3D.panX || 0, panY = view3D.panY || 0;
    const n = surfData.nGrid, stride = n > 36 ? 2 : 1;
    const eMin = surfData.eMin, eMax = surfData.eMax, eSpan = Math.max(1e-6, eMax - eMin);
    const scale = Math.min(w, h) * 0.34 * zoom;
    const proj = (nx, ny, nz) => {
      const r = rot3D([nx, ny, nz], yaw, pitch);
      return { x: w * 0.49 + panX + r[0] * scale, y: h * 0.54 + panY - r[2] * scale, depth: r[1] };
    };
    const quads = [];
    for (let iy = 0; iy < n - stride; iy += stride) {
      const fy0 = (2 * iy) / (n - 1) - 1, fy1 = (2 * (iy + stride)) / (n - 1) - 1;
      for (let ix = 0; ix < n - stride; ix += stride) {
        const fx0 = (2 * ix) / (n - 1) - 1, fx1 = (2 * (ix + stride)) / (n - 1) - 1;
        const t00 = (surfData.energies[iy * n + ix] - eMin) / eSpan;
        const t10 = (surfData.energies[iy * n + ix + stride] - eMin) / eSpan;
        const t11 = (surfData.energies[(iy + stride) * n + ix + stride] - eMin) / eSpan;
        const t01 = (surfData.energies[(iy + stride) * n + ix] - eMin) / eSpan;
        const p00 = proj(fx0, fy0, (t00 - 0.5) * 1.15);
        const p10 = proj(fx1, fy0, (t10 - 0.5) * 1.15);
        const p11 = proj(fx1, fy1, (t11 - 0.5) * 1.15);
        const p01 = proj(fx0, fy1, (t01 - 0.5) * 1.15);
        quads.push({ pts: [p00, p10, p11, p01], depth: 0.25 * (p00.depth + p10.depth + p11.depth + p01.depth), t: 0.25 * (t00 + t10 + t11 + t01) });
      }
    }
    quads.sort((a, b) => a.depth - b.depth);
    quads.forEach(q => {
      const [r, g, b] = sampleColormap(cmap, q.t);
      ctx.beginPath();
      ctx.moveTo(q.pts[0].x, q.pts[0].y); ctx.lineTo(q.pts[1].x, q.pts[1].y);
      ctx.lineTo(q.pts[2].x, q.pts[2].y); ctx.lineTo(q.pts[3].x, q.pts[3].y);
      ctx.closePath();
      ctx.fillStyle = `rgb(${r},${g},${b})`; ctx.fill();
      ctx.strokeStyle = "rgba(15,23,42,0.2)"; ctx.lineWidth = 0.55; ctx.stroke();
    });
    ctx.fillStyle = PLOT_STYLE.ink; ctx.font = `700 ${PLOT_STYLE.titleSize - 1}px ${PLOT_STYLE.font}`;
    ctx.textAlign = "center"; ctx.fillText(title, w * 0.5, 20);
    ctx.fillStyle = "#64748b"; ctx.font = "600 11px Inter, sans-serif";
    ctx.fillText(`Drag to orbit • Scroll to zoom • E ∈ [${fmtNum(eMin, 2)}, ${fmtNum(eMax, 2)}] eV`, w * 0.5, h - 10);
  }

  // ==========================================================================
  // 4. Total & Orbital PDOS Plotter (Full Box-Zoom, Pan, Copy HD & TSV, SVG)
  // ==========================================================================
  function renderDosPlot(canvasId, dosData, opts = {}) {
    if (!dosData) return;
    attachInteractiveControls(canvasId);
    const title = opts.title || "Density of States (DOS & Orbital PDOS)";
    PLOT_META.set(canvasId, { title, filename: opts.filename || "TB_DOS_PDOS" });

    const headers = ["Energy_eV", "Total_DOS"].concat(dosData.orbNames.map(nm => `PDOS_${nm}`));
    const rows = dosData.gridE.map((e, i) => [e, dosData.totalDos[i], ...dosData.orbNames.map(nm => dosData.pdos[nm][i])]);
    EXPORT_DATA.set(canvasId, { headers, rows });
    ORBIT_HANDLERS.delete(canvasId);
    VECTOR_SVG_GEN.set(canvasId, () => generateDosSVG(dosData, { title, eFermi: opts.eFermi ?? dosData.eFermi, canvasId }));

    const gridE = dosData.gridE, totalDos = dosData.totalDos;
    const xMinFull = gridE[0], xMaxFull = gridE[gridE.length - 1];
    let yMaxFull = 0.1;
    for (let i = 0; i < totalDos.length; i++) if (totalDos[i] > yMaxFull) yMaxFull = totalDos[i];
    yMaxFull *= 1.16;

    const drawFn = (ctx, w, h, dpr, isExport) => {
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = PLOT_STYLE.bgColor;
      ctx.fillRect(0, 0, w, h);

      const padL = 58, padR = 18, padT = 34, padB = 42;
      const plotW = Math.max(110, w - padL - padR), plotH = Math.max(100, h - padT - padB);

      let vb = VIEW_BOUNDS.get(canvasId);
      if (!vb || !vb.userZoomed || Math.abs(vb.baseXMin - xMinFull) > 1e-6 || Math.abs(vb.baseXMax - xMaxFull) > 1e-6 || Math.abs(vb.baseYMax - yMaxFull) > 1e-6) {
        vb = { xMin: xMinFull, xMax: xMaxFull, yMin: 0, yMax: yMaxFull, baseXMin: xMinFull, baseXMax: xMaxFull, baseYMin: 0, baseYMax: yMaxFull, padL, padT, plotW, plotH, userZoomed: false, xShort: "E", yShort: "DOS" };
        VIEW_BOUNDS.set(canvasId, vb);
      } else {
        vb.padL = padL; vb.padT = padT; vb.plotW = plotW; vb.plotH = plotH;
      }

      const mapX = e => padL + ((e - vb.xMin) / Math.max(1e-9, vb.xMax - vb.xMin)) * plotW;
      const mapY = d => padT + ((vb.yMax - d) / Math.max(1e-9, vb.yMax - vb.yMin)) * plotH;
      const tickLen = PLOT_STYLE.tickDir === "none" ? 0 : (PLOT_STYLE.tickDir === "in" ? 5 : -5);

      ctx.font = `${PLOT_STYLE.boldAxes ? "700" : "400"} ${PLOT_STYLE.tickSize - 1}px ${PLOT_STYLE.font}`;
      niceTicks(vb.xMin, vb.xMax, 6).forEach(xv => {
        const px = mapX(xv);
        if (px < padL - 1 || px > padL + plotW + 1) return;
        drawGridLine(ctx, px, padT, px, padT + plotH);
        if (tickLen !== 0) drawTickMark(ctx, px, padT + plotH, px, padT + plotH - tickLen);
        ctx.fillStyle = PLOT_STYLE.ink; ctx.textAlign = "center"; ctx.textBaseline = "top";
        ctx.fillText(fmtNum(xv, 1), px, padT + plotH + 6);
      });
      niceTicks(vb.yMin, vb.yMax, 5).forEach(yv => {
        const py = mapY(yv);
        if (py < padT - 1 || py > padT + plotH + 1) return;
        drawGridLine(ctx, padL, py, padL + plotW, py);
        if (tickLen !== 0) drawTickMark(ctx, padL, py, padL + tickLen, py);
        ctx.fillStyle = PLOT_STYLE.ink; ctx.textAlign = "right"; ctx.textBaseline = "middle";
        ctx.fillText(fmtNum(yv, 2), padL - 7, py);
      });

      ctx.save();
      ctx.beginPath(); ctx.rect(padL, padT, plotW, plotH); ctx.clip();

      ctx.beginPath();
      ctx.moveTo(mapX(gridE[0]), mapY(0));
      for (let i = 0; i < gridE.length; i++) ctx.lineTo(mapX(gridE[i]), mapY(totalDos[i]));
      ctx.lineTo(mapX(gridE[gridE.length - 1]), mapY(0));
      ctx.closePath();
      ctx.fillStyle = "rgba(15, 118, 110, 0.14)"; ctx.fill();
      ctx.strokeStyle = "#0f766e"; ctx.lineWidth = PLOT_STYLE.lineW; ctx.stroke();

      if (opts.showPdos !== false) {
        dosData.orbNames.forEach((nm, oi) => {
          const arr = dosData.pdos[nm];
          ctx.strokeStyle = ORB_PALETTE[oi % ORB_PALETTE.length]; ctx.lineWidth = 1.5;
          ctx.beginPath();
          for (let i = 0; i < gridE.length; i++) {
            const px = mapX(gridE[i]), py = mapY(arr[i]);
            if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
          }
          ctx.stroke();
        });
      }

      (dosData.vhsPeaks || []).slice(0, 3).forEach(pk => {
        const px = mapX(pk.E), py = mapY(pk.dos);
        if (px >= padL + 3 && px <= padL + plotW - 3) {
          ctx.fillStyle = "#b45309"; ctx.beginPath(); ctx.arc(px, py, 3.3, 0, Math.PI * 2); ctx.fill();
        }
      });

      const eFermi = opts.eFermi != null ? opts.eFermi : dosData.eFermi;
      if (PLOT_STYLE.showFermi && Number.isFinite(eFermi)) {
        const fx = mapX(eFermi);
        ctx.strokeStyle = PLOT_STYLE.efColor; ctx.lineWidth = 1.5; ctx.setLineDash([5, 4]);
        ctx.beginPath(); ctx.moveTo(fx, padT); ctx.lineTo(fx, padT + plotH); ctx.stroke();
        ctx.setLineDash([]);
        const efLabel = `E_{F} = ${fmtNum(eFermi, 2)} eV`;
        const efFont = `700 ${PLOT_STYLE.legendSize - 0.5}px ${PLOT_STYLE.font}`;
        const efW = measureRichText(ctx, efLabel, efFont);
        const onLeft = fx > padL + plotW * 0.62;
        const bx = onLeft ? Math.max(padL + 4, fx - efW - 14) : Math.min(padL + plotW - efW - 14, fx + 6);
        const by = padT + 31;
        ctx.fillStyle = "rgba(255,251,235,0.94)"; ctx.strokeStyle = "#f59e0b"; ctx.lineWidth = 0.9;
        ctx.beginPath(); ctx.roundRect(bx, by - 9, efW + 10, 19, 4); ctx.fill(); ctx.stroke();
        ctx.fillStyle = PLOT_STYLE.efColor;
        drawRichText(ctx, efLabel, bx + 5, by, { font: efFont, align: "left", baseline: "middle" });
      }
      ctx.restore();

      ctx.strokeStyle = PLOT_STYLE.ink; ctx.lineWidth = PLOT_STYLE.borderW;
      ctx.strokeRect(padL, padT, plotW, plotH);

      if (isLegendVisible(canvasId)) {
        const entries = [{ label: "Total", color: "#0f766e" }].concat(
          dosData.orbNames.slice(0, 5).map((nm, i) => ({ label: formatOrbitalRich(nm), color: ORB_PALETTE[i % ORB_PALETTE.length] }))
        );
        const lFont = `700 ${PLOT_STYLE.legendSize - 0.5}px ${PLOT_STYLE.font}`;
        let totalW = 10;
        const kept = [];
        for (let i = 0; i < entries.length; i++) {
          const ew = measureRichText(ctx, entries[i].label, lFont) + 18;
          if (totalW + ew <= plotW - 14) { kept.push({ entry: entries[i], w: ew }); totalW += ew; }
        }
        if (kept.length) {
          const lx = padL + plotW - totalW - 6, ly = padT + 5;
          ctx.fillStyle = "rgba(255,255,255,0.95)"; ctx.strokeStyle = "#cbd5e1"; ctx.lineWidth = 0.9;
          ctx.beginPath(); ctx.roundRect(lx, ly, totalW, 20, 4); ctx.fill(); ctx.stroke();
          let cx = lx + 6;
          kept.forEach(({ entry, w: ew }) => {
            ctx.fillStyle = entry.color; ctx.fillRect(cx, ly + 8.5, 8, 3);
            ctx.fillStyle = PLOT_STYLE.ink;
            drawRichText(ctx, entry.label, cx + 11, ly + 10, { font: lFont, align: "left", baseline: "middle" });
            cx += ew;
          });
        }
      }

      ctx.fillStyle = PLOT_STYLE.ink;
      ctx.font = `700 ${PLOT_STYLE.titleSize - 1}px ${PLOT_STYLE.font}`;
      ctx.textAlign = "center"; ctx.textBaseline = "top"; ctx.fillText(title, padL + plotW * 0.5, 8);
      ctx.font = `${PLOT_STYLE.boldAxes ? "700" : "400"} ${PLOT_STYLE.axisSize - 1}px ${PLOT_STYLE.font}`;
      ctx.textAlign = "center"; ctx.textBaseline = "bottom"; ctx.fillText("Energy (eV)", padL + plotW * 0.5, h - 4);
      ctx.save(); ctx.translate(14, padT + plotH * 0.5); ctx.rotate(-Math.PI / 2); ctx.fillText("DOS (states / eV)", 0, 0); ctx.restore();

      drawZoomIndicator(ctx, padL, padT, isExport, vb);
      ctx.restore();
    };

    RENDERERS.set(canvasId, drawFn);
    redrawCanvas(canvasId);
  }

  // ==========================================================================
  // 5. True Vector SVG, High-DPI Copy HD, Copy Pair HD, TSV (Origin/Excel) & CSV
  // ==========================================================================
  function generateBandSVG(bandData, opts = {}) {
    const vb = opts.canvasId ? VIEW_BOUNDS.get(opts.canvasId) : null;
    const w = 780, h = 480, padL = 64, padR = 26, padT = 38, padB = 46;
    const plotW = w - padL - padR, plotH = h - padT - padB;
    const xMin = vb ? vb.xMin : bandData.kDist[0];
    const xMax = vb ? vb.xMax : (bandData.kDist[bandData.nk - 1] || 1);
    const eSpan = Math.max(0.5, bandData.summary.eMax - bandData.summary.eMin);
    const yMin = vb ? vb.yMin : (bandData.summary.eMin - 0.12 * eSpan);
    const yMax = vb ? vb.yMax : (bandData.summary.eMax + 0.12 * eSpan);
    const mx = s => (padL + ((s - xMin) / Math.max(1e-9, xMax - xMin)) * plotW).toFixed(2);
    const my = e => (padT + ((yMax - e) / Math.max(1e-9, yMax - yMin)) * plotH).toFixed(2);
    const clipId = "tbBandClip";
    const out = [
      `<?xml version="1.0" encoding="UTF-8"?>`,
      `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" style="background:#ffffff;font-family:${PLOT_STYLE.font}">`,
      `<defs><clipPath id="${clipId}"><rect x="${padL}" y="${padT}" width="${plotW}" height="${plotH}"/></clipPath></defs>`,
      `<rect x="${padL}" y="${padT}" width="${plotW}" height="${plotH}" fill="#ffffff" stroke="${PLOT_STYLE.ink}" stroke-width="${PLOT_STYLE.borderW}"/>`,
      `<text x="${padL + plotW * 0.5}" y="22" font-size="${PLOT_STYLE.titleSize}" font-weight="700" fill="${PLOT_STYLE.ink}" text-anchor="middle">${richTextToSvgTspans(opts.title || "Electronic Band Structure", PLOT_STYLE.titleSize)}</text>`,
      `<text x="18" y="${padT + plotH * 0.5}" font-size="${PLOT_STYLE.axisSize}" font-weight="700" fill="${PLOT_STYLE.ink}" text-anchor="middle" transform="rotate(-90 18 ${padT + plotH * 0.5})">Energy (eV)</text>`
    ];
    niceTicks(yMin, yMax, 6).forEach(yv => {
      const py = my(yv);
      out.push(`<line x1="${padL}" y1="${py}" x2="${padL + plotW}" y2="${py}" stroke="#eef2f6" stroke-width="0.9"/>`);
      out.push(`<text x="${padL - 8}" y="${Number(py) + 4}" font-size="${PLOT_STYLE.tickSize}" fill="${PLOT_STYLE.ink}" text-anchor="end">${fmtNum(yv, 2)}</text>`);
    });
    bandData.ticks.forEach(tk => {
      const px = Number(mx(tk.s));
      if (px < padL - 1 || px > padL + plotW + 1) return;
      out.push(`<line x1="${px}" y1="${padT}" x2="${px}" y2="${padT + plotH}" stroke="#94a3b8" stroke-dasharray="4,3" stroke-width="1"/>`);
      out.push(`<text x="${px}" y="${padT + plotH + 18}" font-size="${PLOT_STYLE.tickSize}" font-weight="700" fill="${PLOT_STYLE.ink}" text-anchor="middle">${_esc(tk.label)}</text>`);
    });
    out.push(`<g clip-path="url(#${clipId})">`);
    if (PLOT_STYLE.showFermi && opts.eFermi != null) {
      const fy = my(opts.eFermi);
      out.push(`<line x1="${padL}" y1="${fy}" x2="${padL + plotW}" y2="${fy}" stroke="${PLOT_STYLE.efColor}" stroke-dasharray="6,4" stroke-width="1.3"/>`);
    }
    for (let b = 0; b < bandData.nBands; b++) {
      const pts = bandData.kDist.map((s, ik) => `${mx(s)},${my(bandData.bands[b][ik])}`).join(" ");
      out.push(`<polyline fill="none" stroke="${PLOT_STYLE.bandColor}" stroke-width="${PLOT_STYLE.lineW}" points="${pts}"/>`);
    }
    out.push(`</g></svg>`);
    return out.join("\n");
  }

  function generateDosSVG(dosData, opts = {}) {
    const vb = opts.canvasId ? VIEW_BOUNDS.get(opts.canvasId) : null;
    const w = 720, h = 440, padL = 62, padR = 22, padT = 36, padB = 46;
    const plotW = w - padL - padR, plotH = h - padT - padB;
    const xMin = vb ? vb.xMin : dosData.gridE[0];
    const xMax = vb ? vb.xMax : dosData.gridE[dosData.gridE.length - 1];
    let yMaxDef = 0.1;
    for (let i = 0; i < dosData.totalDos.length; i++) if (dosData.totalDos[i] > yMaxDef) yMaxDef = dosData.totalDos[i];
    const yMin = vb ? vb.yMin : 0, yMax = vb ? vb.yMax : yMaxDef * 1.15;
    const mx = e => (padL + ((e - xMin) / Math.max(1e-9, xMax - xMin)) * plotW).toFixed(2);
    const my = d => (padT + ((yMax - d) / Math.max(1e-9, yMax - yMin)) * plotH).toFixed(2);
    const pts = dosData.gridE.map((e, i) => `${mx(e)},${my(dosData.totalDos[i])}`).join(" ");
    const out = [
      `<?xml version="1.0" encoding="UTF-8"?>`,
      `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" style="background:#ffffff;font-family:${PLOT_STYLE.font}">`,
      `<defs><clipPath id="tbDosClip"><rect x="${padL}" y="${padT}" width="${plotW}" height="${plotH}"/></clipPath></defs>`,
      `<rect x="${padL}" y="${padT}" width="${plotW}" height="${plotH}" fill="#ffffff" stroke="${PLOT_STYLE.ink}" stroke-width="${PLOT_STYLE.borderW}"/>`,
      `<text x="${padL + plotW * 0.5}" y="22" font-size="${PLOT_STYLE.titleSize}" font-weight="700" fill="${PLOT_STYLE.ink}" text-anchor="middle">${richTextToSvgTspans(opts.title || "Density of States", PLOT_STYLE.titleSize)}</text>`,
      `<g clip-path="url(#tbDosClip)">`,
      `<polyline fill="none" stroke="#0f766e" stroke-width="${PLOT_STYLE.lineW}" points="${pts}"/>`
    ];
    dosData.orbNames.forEach((nm, oi) => {
      const p2 = dosData.gridE.map((e, i) => `${mx(e)},${my(dosData.pdos[nm][i])}`).join(" ");
      out.push(`<polyline fill="none" stroke="${ORB_PALETTE[oi % ORB_PALETTE.length]}" stroke-width="1.4" points="${p2}"/>`);
    });
    if (PLOT_STYLE.showFermi && opts.eFermi != null) {
      const fx = mx(opts.eFermi);
      out.push(`<line x1="${fx}" y1="${padT}" x2="${fx}" y2="${padT + plotH}" stroke="${PLOT_STYLE.efColor}" stroke-dasharray="5,4" stroke-width="1.4"/>`);
    }
    out.push(`</g></svg>`);
    return out.join("\n");
  }

  function downloadBlob(content, filename, mime) {
    const blob = content instanceof Blob ? content : new Blob([content], { type: mime || "application/octet-stream" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click();
    setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 1000);
  }

  function getExactExportSize(cv, fallbackW = 640, fallbackH = 385) {
    const rect = cv ? cv.getBoundingClientRect() : null;
    const rawW = (rect && rect.width > 10) ? rect.width : (cv?.clientWidth || fallbackW);
    const rawH = (rect && rect.height > 10) ? rect.height : (cv?.clientHeight || fallbackH);
    const w = Math.max(240, Math.round(rawW));
    const h = Math.max(180, Math.round(rawH));
    // Preserve exact on-screen aspect ratio (never independently clamp width vs height!)
    return { w, h, ratio: w / h };
  }

  async function copyCanvasHD(canvasId, label = "Tight-Binding Figure") {
    const fn = RENDERERS.get(canvasId);
    const cv = document.getElementById(canvasId);
    if (!fn || !cv) return false;
    const { w, h, ratio } = getExactExportSize(cv, 640, 385);
    const scale = Math.max(2, Math.min(6, Number(PLOT_STYLE.dpiScale) || 4));
    const off = document.createElement("canvas");
    off.width = Math.round(w * scale); off.height = Math.round(h * scale);
    if (global.TB_PLOTS) global.TB_PLOTS._lastExportDims = { canvasId, w, h, pxW: off.width, pxH: off.height, ratio, pxRatio: off.width / off.height };
    fn(off.getContext("2d"), w, h, scale, true);
    return new Promise(resolve => {
      off.toBlob(async blob => {
        if (!blob) return resolve(false);
        try {
          if (navigator.clipboard && typeof ClipboardItem !== "undefined") {
            await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
            _toast(`📋 Copied ${label} (${off.width}×${off.height}, ${scale * 100} DPI PNG) to clipboard!`, "success");
            return resolve(true);
          }
        } catch (_) {}
        downloadBlob(blob, `${label.replace(/[^A-Za-z0-9_-]/g, "_")}_${scale * 100}dpi.png`, "image/png");
        _toast(`💾 Saved ${label} (${off.width}×${off.height}, ${scale * 100} DPI PNG).`, "info");
        resolve(true);
      }, "image/png");
    });
  }

  async function copyCanvasPairHD(canvasIds, label = "Tight-Binding Combined Figure") {
    const valid = (canvasIds || []).filter(id => RENDERERS.has(id) && document.getElementById(id));
    if (!valid.length) return false;
    if (valid.length === 1) return copyCanvasHD(valid[0], label);
    const scale = Math.max(2, Math.min(6, Number(PLOT_STYLE.dpiScale) || 4));
    const gap = 16;
    const dims = valid.map(id => {
      const { w, h } = getExactExportSize(document.getElementById(id), 480, 385);
      return { id, w, h };
    });
    const cols = valid.length >= 4 ? 2 : valid.length;
    const rows = Math.ceil(valid.length / cols);
    const colWidths = new Array(cols).fill(0);
    const rowHeights = new Array(rows).fill(0);
    dims.forEach((d, idx) => {
      const c = idx % cols, r = Math.floor(idx / cols);
      if (d.w > colWidths[c]) colWidths[c] = d.w;
      if (d.h > rowHeights[r]) rowHeights[r] = d.h;
    });
    const totalW = colWidths.reduce((a, b) => a + b, 0) + (cols - 1) * gap;
    const totalH = rowHeights.reduce((a, b) => a + b, 0) + (rows - 1) * gap;
    const off = document.createElement("canvas");
    off.width = Math.round(totalW * scale);
    off.height = Math.round(totalH * scale);
    if (global.TB_PLOTS) global.TB_PLOTS._lastExportDims = { canvasId: valid.join("+"), w: totalW, h: totalH, pxW: off.width, pxH: off.height, ratio: totalW / totalH, pxRatio: off.width / off.height, panels: dims };
    const octx = off.getContext("2d");
    octx.fillStyle = "#ffffff"; octx.fillRect(0, 0, off.width, off.height);
    dims.forEach((d, idx) => {
      const c = idx % cols, r = Math.floor(idx / cols);
      let ox = 0; for (let cc = 0; cc < c; cc++) ox += colWidths[cc] + gap;
      let oy = 0; for (let rr = 0; rr < r; rr++) oy += rowHeights[rr] + gap;
      const dx = Math.round((colWidths[c] - d.w) * 0.5);
      const dy = Math.round((rowHeights[r] - d.h) * 0.5);
      const sub = document.createElement("canvas");
      sub.width = Math.round(d.w * scale); sub.height = Math.round(d.h * scale);
      RENDERERS.get(d.id)(sub.getContext("2d"), d.w, d.h, scale, true);
      octx.drawImage(sub, (ox + dx) * scale, (oy + dy) * scale);
    });
    return new Promise(resolve => {
      off.toBlob(async blob => {
        if (!blob) return resolve(false);
        try {
          if (navigator.clipboard && typeof ClipboardItem !== "undefined") {
            await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
            _toast(`📋 Copied Combined ${label} (${off.width}×${off.height}, ${scale * 100} DPI) to clipboard!`, "success");
            return resolve(true);
          }
        } catch (_) {}
        downloadBlob(blob, `${label.replace(/[^A-Za-z0-9_-]/g, "_")}.png`, "image/png");
        resolve(true);
      }, "image/png");
    });
  }

  async function copyPlotDataTSV(canvasId) {
    const exp = EXPORT_DATA.get(canvasId);
    if (!exp || !exp.rows || !exp.rows.length) {
      _toast("No numerical table available for this plot.", "warning");
      return false;
    }
    const lines = [exp.headers.join("\t")];
    exp.rows.forEach(r => lines.push(r.map(v => (typeof v === "number" ? v.toFixed(6) : String(v ?? ""))).join("\t")));
    const tsv = lines.join("\n") + "\n";
    try {
      await navigator.clipboard.writeText(tsv);
      _toast(`📊 Copied ${exp.rows.length} rows (TSV) — paste directly into Origin / Excel!`, "success");
      return true;
    } catch (_) {
      const ta = document.createElement("textarea");
      ta.value = tsv; ta.style.position = "fixed"; ta.style.left = "-9999px";
      document.body.appendChild(ta); ta.select();
      try { document.execCommand("copy"); _toast(`📊 Copied ${exp.rows.length} rows (TSV) to clipboard!`, "success"); } catch (_e) {}
      ta.remove();
      return true;
    }
  }

  function exportCanvasPNG(canvasId, filename = "TB_Figure.png") {
    const fn = RENDERERS.get(canvasId);
    const cv = document.getElementById(canvasId);
    if (!fn || !cv) return;
    const { w, h, ratio } = getExactExportSize(cv, 640, 385);
    const scale = Math.max(3, Math.min(6, Number(PLOT_STYLE.dpiScale) || 4));
    const off = document.createElement("canvas");
    off.width = Math.round(w * scale); off.height = Math.round(h * scale);
    if (global.TB_PLOTS) global.TB_PLOTS._lastExportDims = { canvasId, w, h, pxW: off.width, pxH: off.height, ratio, pxRatio: off.width / off.height };
    fn(off.getContext("2d"), w, h, scale, true);
    off.toBlob(blob => { if (blob) downloadBlob(blob, filename, "image/png"); }, "image/png");
    _toast(`💾 Exported ${filename} (${off.width}×${off.height}, ${scale * 100} DPI).`, "success");
  }

  function exportCanvasSVG(canvasId, filename = "TB_Figure.svg") {
    const gen = VECTOR_SVG_GEN.get(canvasId);
    if (gen) {
      downloadBlob(gen(), filename, "image/svg+xml;charset=utf-8");
      _toast(`📐 Exported true vector SVG (${filename}).`, "success");
      return;
    }
    const cv = document.getElementById(canvasId);
    if (!cv) return;
    const w = cv.clientWidth || 720, h = cv.clientHeight || 400;
    const svg = `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">\n  <rect width="100%" height="100%" fill="#ffffff"/>\n  <image href="${cv.toDataURL("image/png")}" width="${w}" height="${h}"/>\n</svg>`;
    downloadBlob(svg, filename, "image/svg+xml;charset=utf-8");
    _toast(`📐 Exported SVG (${filename}).`, "success");
  }

  function exportPlotCSV(canvasId, filename = "TB_Data.csv") {
    const exp = EXPORT_DATA.get(canvasId);
    if (!exp || !exp.rows || !exp.rows.length) {
      _toast("No numeric table bound to this chart yet.", "warning");
      return;
    }
    const lines = [exp.headers.join(",")];
    exp.rows.forEach(r => lines.push(r.map(v => (typeof v === "number" ? v.toFixed(6) : String(v ?? ""))).join(",")));
    downloadBlob(lines.join("\n") + "\n", filename, "text/csv;charset=utf-8");
    _toast(`📄 Exported CSV (${exp.rows.length} rows).`, "success");
  }

  // ==========================================================================
  // 6. PHASE 2 & 3 Interactive Zoomable Plotters (Tabs 4, 5, 6 & 7)
  // ==========================================================================
  function edgeColorCss(signedVal, totalVal) {
    const t = Math.max(0, Math.min(1, Number(totalVal) || 0));
    const s = Math.max(-1, Math.min(1, Number(signedVal) || 0));
    if (t < 0.16) return "rgba(100,116,139,0.52)";
    if (s >= 0) {
      const a = Math.min(1, s * 1.15);
      return `rgb(${Math.round(115 + a * 105)},${Math.round(125 - a * 87)},${Math.round(140 - a * 102)})`; // Red = Top / Left edge
    }
    const a = Math.min(1, -s * 1.15);
    return `rgb(${Math.round(115 - a * 86)},${Math.round(125 - a * 47)},${Math.round(140 + a * 76)})`; // Blue = Bottom / Right edge
  }

  // ---- 6A. Tab 4 Left: 2D BZ Berry Curvature / Spin Berry / Orbital Berry / Quantum Metric Heatmap ----
  function renderBerryMap2D(canvasId, topoData, opts = {}) {
    if (!topoData || !topoData.mapOmega) return;
    attachInteractiveControls(canvasId);
    const reqMode = opts.mapMode || (opts.showSpin ? "spin" : "berry");
    const mode = (reqMode === "spin" && topoData.mapSpinOmega) ? "spin"
      : (reqMode === "orbital" && topoData.mapOrbOmega) ? "orbital"
      : (reqMode === "metric" && topoData.mapMetric) ? "metric"
      : "berry";
    const isPositive = mode === "metric";
    const arr = mode === "spin" ? topoData.mapSpinOmega
      : mode === "orbital" ? topoData.mapOrbOmega
      : mode === "metric" ? topoData.mapMetric
      : topoData.mapOmega;
    const n = topoData.nMap;
    const kMax = topoData.kMax;
    const title = opts.title || (
      mode === "spin" ? "2D BZ Spin Berry Curvature Ω^{s}(k)"
      : mode === "orbital" ? "2D BZ Orbital Berry Curvature Ω^{L}(k)"
      : mode === "metric" ? "2D BZ Quantum Metric Tr g(k)"
      : "2D BZ Berry Curvature Ω(k)"
    );
    const colHdr = mode === "spin" ? "SpinOmega_A2" : mode === "orbital" ? "OrbOmega_A2" : mode === "metric" ? "QuantumMetric_TrG_A2" : "Omega_A2";
    const cbTitle = mode === "spin" ? "Ω^{s} (Å^{2})" : mode === "orbital" ? "Ω^{L} (Å^{2})" : mode === "metric" ? "Tr g (Å^{2})" : "Ω (Å^{2})";
    PLOT_META.set(canvasId, { title: title.replace(/[_{}]/g, ""), filename: `TB_${colHdr}_2D` });
    ORBIT_HANDLERS.delete(canvasId);
    CLICK_CALLBACKS.delete(canvasId);

    const rows = [];
    let absMax = 1e-4;
    for (let i = 0; i < arr.length; i++) if (Math.abs(arr[i]) > absMax) absMax = Math.abs(arr[i]);
    for (let iy = 0; iy < n; iy++) {
      const ky = -kMax + (2 * kMax * iy) / (n - 1);
      for (let ix = 0; ix < n; ix++) {
        const kx = -kMax + (2 * kMax * ix) / (n - 1);
        rows.push([kx, ky, arr[iy * n + ix]]);
      }
    }
    EXPORT_DATA.set(canvasId, { headers: ["kx_invA", "ky_invA", colHdr], rows });

    const useAsinh = opts.asinhScale !== false;
    const cmapName = isPositive ? "inferno" : "coolwarm";
    const scaleVal = (v) => {
      if (isPositive) {
        const p = Math.max(0, v);
        if (!useAsinh) return Math.min(1, p / absMax);
        const s0 = Math.max(0.15, absMax * 0.08);
        return Math.min(1, Math.asinh(p / s0) / Math.max(1e-6, Math.asinh(absMax / s0)));
      }
      if (!useAsinh) return 0.5 + 0.5 * Math.max(-1, Math.min(1, v / absMax));
      const s0 = Math.max(0.2, absMax * 0.08);
      const norm = Math.asinh(v / s0) / Math.max(1e-6, Math.asinh(absMax / s0));
      return 0.5 + 0.5 * Math.max(-1, Math.min(1, norm));
    };

    const drawFn = (ctx, w, h, dpr, isExport) => {
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = PLOT_STYLE.bgColor; ctx.fillRect(0, 0, w, h);

      const padL = 56, padR = 72, padT = 34, padB = 42;
      const availW = Math.max(100, w - padL - padR), availH = Math.max(100, h - padT - padB);
      const side = Math.min(availW, availH);
      const ox = padL + (availW - side) * 0.5, oy = padT + (availH - side) * 0.5;

      const sampleAt = (kx, ky) => {
        const fx = (kx + kMax) / (2 * kMax), fy = (ky + kMax) / (2 * kMax);
        if (fx < 0 || fx > 1 || fy < 0 || fy > 1) return null;
        return arr[Math.round(fy * (n - 1)) * n + Math.round(fx * (n - 1))];
      };

      let vb = VIEW_BOUNDS.get(canvasId);
      if (!vb || !vb.userZoomed || Math.abs(vb.baseXMax - kMax) > 1e-6) {
        vb = { xMin: -kMax, xMax: kMax, yMin: -kMax, yMax: kMax, baseXMin: -kMax, baseXMax: kMax, baseYMin: -kMax, baseYMax: kMax, padL: ox, padT: oy, plotW: side, plotH: side, userZoomed: false, xShort: "kx", yShort: "ky", sampleAt };
        VIEW_BOUNDS.set(canvasId, vb);
      } else {
        vb.padL = ox; vb.padT = oy; vb.plotW = side; vb.plotH = side; vb.sampleAt = sampleAt;
      }
      const mapX = kx => ox + ((kx - vb.xMin) / Math.max(1e-9, vb.xMax - vb.xMin)) * side;
      const mapY = ky => oy + ((vb.yMax - ky) / Math.max(1e-9, vb.yMax - vb.yMin)) * side;

      const off = document.createElement("canvas");
      off.width = n; off.height = n;
      const octx = off.getContext("2d");
      const img = octx.createImageData(n, n);
      for (let iy = 0; iy < n; iy++) {
        for (let ix = 0; ix < n; ix++) {
          const [r, g, b] = sampleColormap(cmapName, scaleVal(arr[iy * n + ix]));
          const dst = ((n - 1 - iy) * n + ix) * 4;
          img.data[dst] = r; img.data[dst + 1] = g; img.data[dst + 2] = b; img.data[dst + 3] = 255;
        }
      }
      octx.putImageData(img, 0, 0);

      ctx.save();
      ctx.beginPath(); ctx.rect(ox, oy, side, side); ctx.clip();
      ctx.drawImage(off, mapX(-kMax), mapY(kMax), mapX(kMax) - mapX(-kMax), mapY(-kMax) - mapY(kMax));

      if (topoData.bzPoly && topoData.bzPoly.length >= 3) {
        ctx.strokeStyle = isPositive ? "rgba(255,255,255,0.88)" : "rgba(15,23,42,0.82)"; ctx.lineWidth = 1.8; ctx.setLineDash([5, 3]);
        ctx.beginPath();
        topoData.bzPoly.forEach(([kx, ky], i) => { if (i === 0) ctx.moveTo(mapX(kx), mapY(ky)); else ctx.lineTo(mapX(kx), mapY(ky)); });
        ctx.closePath(); ctx.stroke(); ctx.setLineDash([]);
      }
      ctx.restore();

      ctx.strokeStyle = PLOT_STYLE.ink; ctx.lineWidth = PLOT_STYLE.borderW; ctx.strokeRect(ox, oy, side, side);
      ctx.fillStyle = PLOT_STYLE.ink;
      ctx.font = `${PLOT_STYLE.boldAxes ? "700" : "400"} ${PLOT_STYLE.tickSize - 1}px ${PLOT_STYLE.font}`;
      niceTicks(vb.xMin, vb.xMax, 5).forEach(v => {
        const px = mapX(v); if (px < ox - 1 || px > ox + side + 1) return;
        ctx.textAlign = "center"; ctx.textBaseline = "top"; ctx.fillText(fmtNum(v, 1), px, oy + side + 6);
      });
      niceTicks(vb.yMin, vb.yMax, 5).forEach(v => {
        const py = mapY(v); if (py < oy - 1 || py > oy + side + 1) return;
        ctx.textAlign = "right"; ctx.textBaseline = "middle"; ctx.fillText(fmtNum(v, 1), ox - 6, py);
      });
      drawRichText(ctx, title, ox + side * 0.5, 8, { font: `700 ${PLOT_STYLE.titleSize - 1}px ${PLOT_STYLE.font}`, align: "center", baseline: "top" });
      const axF = `${PLOT_STYLE.boldAxes ? "700" : "400"} ${PLOT_STYLE.axisSize - 1}px ${PLOT_STYLE.font}`;
      drawRichText(ctx, "k_{x} (Å^{-1})", ox + side * 0.5, h - 4, { font: axF, align: "center", baseline: "bottom" });
      ctx.save(); ctx.translate(14, oy + side * 0.5); ctx.rotate(-Math.PI / 2); drawRichText(ctx, "k_{y} (Å^{-1})", 0, 0, { font: axF, align: "center", baseline: "top" }); ctx.restore();

      // Colorbar
      const cbx = ox + side + 14, cbw = 13;
      for (let py = 0; py < side; py++) {
        const [r, g, b] = sampleColormap(cmapName, 1 - py / Math.max(1, side - 1));
        ctx.fillStyle = `rgb(${r},${g},${b})`; ctx.fillRect(cbx, oy + py, cbw, 1.5);
      }
      ctx.strokeStyle = PLOT_STYLE.ink; ctx.lineWidth = 1; ctx.strokeRect(cbx, oy, cbw, side);
      ctx.fillStyle = PLOT_STYLE.ink; ctx.font = `700 ${PLOT_STYLE.tickSize - 2}px ${PLOT_STYLE.font}`;
      ctx.textAlign = "left"; ctx.textBaseline = "middle";
      if (isPositive) {
        ctx.fillText(fmtNum(absMax, absMax >= 10 ? 1 : 2), cbx + cbw + 4, oy + 4);
        ctx.fillText(fmtNum(absMax * 0.5, absMax >= 10 ? 1 : 2), cbx + cbw + 4, oy + side * 0.5);
        ctx.fillText("0", cbx + cbw + 4, oy + side - 4);
      } else {
        ctx.fillText(`+${fmtNum(absMax, absMax >= 10 ? 1 : 2)}`, cbx + cbw + 4, oy + 4);
        ctx.fillText("0", cbx + cbw + 4, oy + side * 0.5);
        ctx.fillText(`−${fmtNum(absMax, absMax >= 10 ? 1 : 2)}`, cbx + cbw + 4, oy + side - 4);
      }
      drawRichText(ctx, cbTitle, cbx + cbw * 0.5, oy - 11, { font: `700 ${PLOT_STYLE.tickSize - 2}px ${PLOT_STYLE.font}`, align: "center", baseline: "middle" });
      drawZoomIndicator(ctx, ox, oy, isExport, vb);
      ctx.restore();
    };
    RENDERERS.set(canvasId, drawFn);
    redrawCanvas(canvasId);
  }

  // ---- 6B. Tab 4 Right: Hall (AHC/SHC/OHE) | Wilson Loop WCC (Z2) | Berry Curvature Dipole | 1D Berry Path ----
  function renderHallOrBerryPathPlot(canvasId, topoData, opts = {}) {
    if (!topoData) return;
    attachInteractiveControls(canvasId);
    const mode = opts.mode || "hall"; // hall | wilson | bcd | path
    ORBIT_HANDLERS.delete(canvasId);
    CLICK_CALLBACKS.delete(canvasId);

    // Special Mode: Non-Abelian Wilson Loop / Hybrid Wannier Charge Centers (WCC) & Z2 Invariant!
    if (mode === "wilson") {
      const wData = topoData.wilson;
      const title = opts.title || "Wilson Loop — Hybrid Wannier Charge Centers (WCC)";
      PLOT_META.set(canvasId, { title: "Wilson Loop WCC Z2", filename: "TB_Wilson_Loop_WCC" });
      if (wData && wData.k1Grid?.length) {
        const m = wData.wcc[0]?.length || 0;
        const hdr = ["k1_over_2pi", "LargestGapMid"].concat(Array.from({ length: m }, (_, i) => `WCC_${i + 1}`));
        const rows = wData.k1Grid.map((k1, i) => [k1, wData.gapMid[i]].concat(wData.wcc[i] || []));
        EXPORT_DATA.set(canvasId, { headers: hdr, rows });
      }
      const drawFn = (ctx, w, h, dpr, isExport) => {
        ctx.save();
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.fillStyle = PLOT_STYLE.bgColor; ctx.fillRect(0, 0, w, h);
        if (!wData || !wData.k1Grid?.length) {
          const bw = Math.min(w - 36, 350), bh = 86;
          const bx = (w - bw) * 0.5, by = (h - bh) * 0.5;
          ctx.fillStyle = "#faf8f4"; ctx.strokeStyle = "#d6c8b6"; ctx.lineWidth = 1.2; ctx.setLineDash([5, 4]);
          ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, 10); ctx.fill(); ctx.stroke(); ctx.setLineDash([]);
          ctx.fillStyle = "#334155"; ctx.font = "700 12px Inter, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
          ctx.fillText("Wilson Loop WCC Requires a Gapped Manifold (N_occ ≤ 16)", w * 0.5, by + 30);
          ctx.fillStyle = "#64748b"; ctx.font = "500 11px Inter, sans-serif";
          ctx.fillText("Try Kane–Mele (Z₂=1), Haldane (C=1), MoS₂, or a gapped N_occ.", w * 0.5, by + 54);
          ctx.restore(); return;
        }
        const padL = 56, padR = 20, padT = 34, padB = 42;
        const plotW = Math.max(100, w - padL - padR), plotH = Math.max(100, h - padT - padB);
        let vb = VIEW_BOUNDS.get(canvasId);
        if (!vb || !vb.userZoomed || Math.abs(vb.baseXMax - 1.0) > 1e-4 || Math.abs(vb.baseYMax - 1.0) > 1e-4) {
          vb = { xMin: 0, xMax: 1, yMin: 0, yMax: 1, baseXMin: 0, baseXMax: 1, baseYMin: 0, baseYMax: 1, padL, padT, plotW, plotH, userZoomed: false, xShort: "k1/2π", yShort: "x̄" };
          VIEW_BOUNDS.set(canvasId, vb);
        } else { vb.padL = padL; vb.padT = padT; vb.plotW = plotW; vb.plotH = plotH; }
        const mapX = v => padL + ((v - vb.xMin) / Math.max(1e-9, vb.xMax - vb.xMin)) * plotW;
        const mapY = v => padT + ((vb.yMax - v) / Math.max(1e-9, vb.yMax - vb.yMin)) * plotH;

        ctx.font = `${PLOT_STYLE.boldAxes ? "700" : "400"} ${PLOT_STYLE.tickSize - 1}px ${PLOT_STYLE.font}`;
        [0, 0.25, 0.5, 0.75, 1.0].forEach(yv => {
          const py = mapY(yv); if (py < padT - 1 || py > padT + plotH + 1) return;
          drawGridLine(ctx, padL, py, padL + plotW, py);
          ctx.fillStyle = PLOT_STYLE.ink; ctx.textAlign = "right"; ctx.textBaseline = "middle"; ctx.fillText(yv.toFixed(2), padL - 7, py);
        });
        [[0, "0"], [0.25, "π/2"], [0.5, "π (TRIM)"], [0.75, "3π/2"], [1.0, "2π"]].forEach(([xv, lbl]) => {
          const px = mapX(xv); if (px < padL - 1 || px > padL + plotW + 1) return;
          drawGridLine(ctx, px, padT, px, padT + plotH);
          ctx.fillStyle = PLOT_STYLE.ink; ctx.textAlign = "center"; ctx.textBaseline = "top"; ctx.fillText(lbl, px, padT + plotH + 6);
        });

        ctx.save();
        ctx.beginPath(); ctx.rect(padL, padT, plotW, plotH); ctx.clip();
        // Shade half-BZ [0, pi] used for Soluyanov-Vanderbilt Z2 counting
        ctx.fillStyle = "rgba(15, 118, 110, 0.045)";
        ctx.fillRect(mapX(0), padT, mapX(0.5) - mapX(0), plotH);
        ctx.strokeStyle = "rgba(15,118,110,0.45)"; ctx.lineWidth = 1.2; ctx.setLineDash([4, 3]);
        ctx.beginPath(); ctx.moveTo(mapX(0.5), padT); ctx.lineTo(mapX(0.5), padT + plotH); ctx.stroke(); ctx.setLineDash([]);

        // Largest-gap midpoint tracker (amber dashed across half-BZ)
        ctx.strokeStyle = "#d97706"; ctx.lineWidth = 1.5; ctx.setLineDash([5, 3]);
        ctx.beginPath();
        const halfN = Math.floor((wData.k1Grid.length - 1) / 2);
        for (let i = 0; i <= halfN; i++) {
          const px = mapX(wData.k1Grid[i]), py = mapY(wData.gapMid[i]);
          if (i === 0 || Math.abs(wData.gapMid[i] - wData.gapMid[i - 1]) > 0.35) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke(); ctx.setLineDash([]);

        // WCC dots & periodic curves
        for (let i = 0; i < wData.k1Grid.length; i++) {
          const px = mapX(wData.k1Grid[i]);
          const pts = wData.wcc[i] || [];
          for (let j = 0; j < pts.length; j++) {
            const py = mapY(pts[j]);
            ctx.fillStyle = ORB_PALETTE[j % ORB_PALETTE.length];
            ctx.beginPath(); ctx.arc(px, py, 3.1, 0, Math.PI * 2); ctx.fill();
          }
        }
        ctx.restore();

        ctx.strokeStyle = PLOT_STYLE.ink; ctx.lineWidth = PLOT_STYLE.borderW; ctx.strokeRect(padL, padT, plotW, plotH);
        const badgeTxt = wData.z2 != null
          ? `Z₂ = ${wData.z2} (${wData.z2 === 1 ? "QSH Topological" : "Trivial"})`
          : `Winding C = ${wData.winding >= 0 ? "+" : ""}${wData.winding}`;
        ctx.font = `700 ${PLOT_STYLE.legendSize}px ${PLOT_STYLE.font}`;
        const bw = ctx.measureText(badgeTxt).width + 18;
        const isNonTriv = wData.z2 === 1 || Math.abs(wData.winding) > 0;
        ctx.fillStyle = isNonTriv ? "rgba(240,253,250,0.96)" : "rgba(248,250,252,0.96)";
        ctx.strokeStyle = isNonTriv ? "#0f766e" : "#94a3b8"; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.roundRect(padL + plotW - bw - 8, padT + 7, bw, 22, 4); ctx.fill(); ctx.stroke();
        ctx.fillStyle = isNonTriv ? "#0f766e" : "#475569"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillText(badgeTxt, padL + plotW - bw * 0.5 - 8, padT + 18);

        ctx.fillStyle = PLOT_STYLE.ink;
        drawRichText(ctx, title, padL + plotW * 0.5, 8, { font: `700 ${PLOT_STYLE.titleSize - 1}px ${PLOT_STYLE.font}`, align: "center", baseline: "top" });
        const axF = `${PLOT_STYLE.boldAxes ? "700" : "400"} ${PLOT_STYLE.axisSize - 1}px ${PLOT_STYLE.font}`;
        drawRichText(ctx, "Momentum k_{1} (along b_{1})", padL + plotW * 0.5, h - 4, { font: axF, align: "center", baseline: "bottom" });
        ctx.save(); ctx.translate(15, padT + plotH * 0.5); ctx.rotate(-Math.PI / 2);
        drawRichText(ctx, "Wannier Center x̄(k_{1}) / a_{2}", 0, 0, { font: axF, align: "center", baseline: "top" });
        ctx.restore();
        drawZoomIndicator(ctx, padL, padT, isExport, vb);
        ctx.restore();
      };
      RENDERERS.set(canvasId, drawFn);
      redrawCanvas(canvasId);
      return;
    }

    const isHall = mode === "hall";
    const isBcd = mode === "bcd";
    const title = opts.title || (
      isHall ? "Intrinsic Hall Conductivity: Charge, Spin & Orbital Hall"
      : isBcd ? "Berry Curvature Dipole D_{xz}(E_{F}) & D_{yz}(E_{F}) (Nonlinear Hall)"
      : "Berry & Orbital Berry Curvature Along k-Path"
    );
    PLOT_META.set(canvasId, { title: title.replace(/[_{}]/g, ""), filename: isHall ? "TB_Hall_OHE" : isBcd ? "TB_Berry_Dipole" : "TB_Berry_Path" });

    const xs = (isHall || isBcd) ? topoData.efGrid : topoData.pathS;
    const ys1 = isHall ? topoData.ahc : isBcd ? topoData.bcdX : topoData.pathOmega;
    const ys2 = isHall ? topoData.shc : isBcd ? topoData.bcdY : (topoData.spinful ? topoData.pathSpinOmega : null);
    const ys3 = isHall ? topoData.ohc : (!isBcd && topoData.hasLz && topoData.pathOrbOmega?.length ? topoData.pathOrbOmega : null);
    if (!xs || !xs.length || !ys1) return;

    const expHdr = isHall
      ? ["EF_eV", "sigma_xy_e2h"].concat(ys2 ? ["sigma_xy_spin_e4pi"] : []).concat(ys3 ? ["sigma_xy_orb_e2pi"] : [])
      : isBcd
        ? ["EF_eV", "BCD_Dxz_Ang", "BCD_Dyz_Ang"]
        : ["k_dist_invA", "Omega_A2"].concat(ys2 ? ["SpinOmega_A2"] : []).concat(ys3 ? ["OrbOmega_A2"] : []);
    EXPORT_DATA.set(canvasId, {
      headers: expHdr,
      rows: xs.map((x, i) => {
        const r = [x, ys1[i]];
        if (ys2) r.push(ys2[i]);
        if (ys3) r.push(ys3[i]);
        return r;
      })
    });

    const xMinFull = xs[0], xMaxFull = xs[xs.length - 1] || 1;
    let yMinFull = 0, yMaxFull = 0;
    ys1.forEach(v => { if (v < yMinFull) yMinFull = v; if (v > yMaxFull) yMaxFull = v; });
    if (ys2) ys2.forEach(v => { if (v < yMinFull) yMinFull = v; if (v > yMaxFull) yMaxFull = v; });
    if (ys3) ys3.forEach(v => { if (v < yMinFull) yMinFull = v; if (v > yMaxFull) yMaxFull = v; });
    const ySpan = Math.max(isHall ? 2.2 : (isBcd ? 0.05 : 1.0), yMaxFull - yMinFull);
    yMinFull -= 0.14 * ySpan; yMaxFull += 0.14 * ySpan;

    const drawFn = (ctx, w, h, dpr, isExport) => {
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = PLOT_STYLE.bgColor; ctx.fillRect(0, 0, w, h);

      const padL = 62, padR = 20, padT = 34, padB = 42;
      const plotW = Math.max(100, w - padL - padR), plotH = Math.max(100, h - padT - padB);
      let vb = VIEW_BOUNDS.get(canvasId);
      if (!vb || !vb.userZoomed || Math.abs(vb.baseXMax - xMaxFull) > 1e-5 || Math.abs(vb.baseYMax - yMaxFull) > 1e-4) {
        vb = { xMin: xMinFull, xMax: xMaxFull, yMin: yMinFull, yMax: yMaxFull, baseXMin: xMinFull, baseXMax: xMaxFull, baseYMin: yMinFull, baseYMax: yMaxFull, padL, padT, plotW, plotH, userZoomed: false, xShort: (isHall || isBcd) ? "E_F" : "k", yShort: isHall ? "σ_xy" : isBcd ? "D" : "Ω" };
        VIEW_BOUNDS.set(canvasId, vb);
      } else {
        vb.padL = padL; vb.padT = padT; vb.plotW = plotW; vb.plotH = plotH;
      }
      const mapX = v => padL + ((v - vb.xMin) / Math.max(1e-9, vb.xMax - vb.xMin)) * plotW;
      const mapY = v => padT + ((vb.yMax - v) / Math.max(1e-9, vb.yMax - vb.yMin)) * plotH;

      ctx.font = `${PLOT_STYLE.boldAxes ? "700" : "400"} ${PLOT_STYLE.tickSize - 1}px ${PLOT_STYLE.font}`;
      niceTicks(vb.yMin, vb.yMax, 6).forEach(yv => {
        const py = mapY(yv); if (py < padT - 1 || py > padT + plotH + 1) return;
        drawGridLine(ctx, padL, py, padL + plotW, py);
        ctx.fillStyle = PLOT_STYLE.ink; ctx.textAlign = "right"; ctx.textBaseline = "middle";
        const dec = Math.abs(vb.yMax - vb.yMin) < 0.4 ? 3 : (Math.abs(vb.yMax - vb.yMin) < 4 ? 2 : 1);
        ctx.fillText(fmtNum(yv, dec), padL - 7, py);
      });
      if (isHall || isBcd) {
        niceTicks(vb.xMin, vb.xMax, 6).forEach(xv => {
          const px = mapX(xv); if (px < padL - 1 || px > padL + plotW + 1) return;
          drawGridLine(ctx, px, padT, px, padT + plotH);
          ctx.fillStyle = PLOT_STYLE.ink; ctx.textAlign = "center"; ctx.textBaseline = "top";
          ctx.fillText(fmtNum(xv, 1), px, padT + plotH + 6);
        });
      } else {
        (topoData.pathTicks || []).forEach(tk => {
          const px = mapX(tk.s); if (px < padL - 1 || px > padL + plotW + 1) return;
          ctx.save(); ctx.strokeStyle = "#94a3b8"; ctx.lineWidth = 0.9; ctx.setLineDash([4, 3]);
          ctx.beginPath(); ctx.moveTo(px, padT); ctx.lineTo(px, padT + plotH); ctx.stroke(); ctx.restore();
          ctx.fillStyle = PLOT_STYLE.ink; ctx.font = `700 ${PLOT_STYLE.tickSize - 1}px ${PLOT_STYLE.font}`;
          ctx.textAlign = "center"; ctx.textBaseline = "top"; ctx.fillText(tk.label, px, padT + plotH + 6);
        });
      }

      ctx.save();
      ctx.beginPath(); ctx.rect(padL, padT, plotW, plotH); ctx.clip();
      const y0 = mapY(0);
      ctx.strokeStyle = "#94a3b8"; ctx.lineWidth = 1; ctx.setLineDash([4, 3]);
      ctx.beginPath(); ctx.moveTo(padL, y0); ctx.lineTo(padL + plotW, y0); ctx.stroke(); ctx.setLineDash([]);

      if (isHall) {
        [-1, 1].forEach(q => {
          const pq = mapY(q);
          if (pq >= padT && pq <= padT + plotH) {
            ctx.strokeStyle = "rgba(180,83,9,0.28)"; ctx.lineWidth = 1; ctx.setLineDash([3, 3]);
            ctx.beginPath(); ctx.moveTo(padL, pq); ctx.lineTo(padL + plotW, pq); ctx.stroke(); ctx.setLineDash([]);
          }
        });
      }
      if ((isHall || isBcd) && opts.eFermi != null && Number.isFinite(opts.eFermi)) {
        const fx = mapX(opts.eFermi);
        ctx.strokeStyle = PLOT_STYLE.efColor; ctx.lineWidth = 1.4; ctx.setLineDash([5, 4]);
        ctx.beginPath(); ctx.moveTo(fx, padT); ctx.lineTo(fx, padT + plotH); ctx.stroke(); ctx.setLineDash([]);
      }

      const drawCurve = (arr, col, lw, dash = []) => {
        if (!arr) return;
        ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.setLineDash(dash);
        ctx.beginPath();
        for (let i = 0; i < xs.length; i++) {
          const px = mapX(xs[i]), py = mapY(arr[i]);
          if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.stroke(); ctx.setLineDash([]);
      };
      drawCurve(ys1, "#0f766e", PLOT_STYLE.lineW + 0.3);
      if (ys2) drawCurve(ys2, "#c2410c", PLOT_STYLE.lineW, isBcd ? [5, 3] : []);
      if (ys3) drawCurve(ys3, "#7c3aed", PLOT_STYLE.lineW + 0.1, [4, 2]);
      ctx.restore();

      ctx.strokeStyle = PLOT_STYLE.ink; ctx.lineWidth = PLOT_STYLE.borderW; ctx.strokeRect(padL, padT, plotW, plotH);

      if (isLegendVisible(canvasId)) {
        const items = isHall
          ? [{ lbl: "σ_{xy} (e^{2}/h)", col: "#0f766e" }]
              .concat(ys2 ? [{ lbl: "σ_{xy}^{s} (e/4π)", col: "#c2410c" }] : [])
              .concat(ys3 ? [{ lbl: "σ_{xy}^{OH} (e/2π)", col: "#7c3aed" }] : [])
          : isBcd
            ? [{ lbl: "D_{xz} (Å)", col: "#0f766e" }, { lbl: "D_{yz} (Å)", col: "#c2410c" }]
            : [{ lbl: "Ω(k)", col: "#0f766e" }]
                .concat(ys2 ? [{ lbl: "Ω^{s}(k)", col: "#c2410c" }] : [])
                .concat(ys3 ? [{ lbl: "Ω^{L}(k)", col: "#7c3aed" }] : []);
        const lFont = `700 ${PLOT_STYLE.legendSize - 0.5}px ${PLOT_STYLE.font}`;
        let tw = 12;
        items.forEach(it => { it.w = measureRichText(ctx, it.lbl, lFont) + 22; tw += it.w; });
        const lx = padL + plotW - tw - 6, ly = padT + 6;
        ctx.fillStyle = "rgba(255,255,255,0.94)"; ctx.strokeStyle = "#cbd5e1"; ctx.lineWidth = 0.9;
        ctx.beginPath(); ctx.roundRect(lx, ly, tw, 22, 4); ctx.fill(); ctx.stroke();
        let cx = lx + 8;
        items.forEach(it => {
          ctx.fillStyle = it.col; ctx.fillRect(cx, ly + 9.5, 10, 3);
          ctx.fillStyle = PLOT_STYLE.ink; drawRichText(ctx, it.lbl, cx + 13, ly + 11, { font: lFont, align: "left", baseline: "middle" });
          cx += it.w;
        });
      }

      ctx.fillStyle = PLOT_STYLE.ink;
      drawRichText(ctx, title, padL + plotW * 0.5, 8, { font: `700 ${PLOT_STYLE.titleSize - 1}px ${PLOT_STYLE.font}`, align: "center", baseline: "top" });
      const axF = `${PLOT_STYLE.boldAxes ? "700" : "400"} ${PLOT_STYLE.axisSize - 1}px ${PLOT_STYLE.font}`;
      if (isHall || isBcd) drawRichText(ctx, "Fermi Energy E_{F} (eV)", padL + plotW * 0.5, h - 4, { font: axF, align: "center", baseline: "bottom" });
      ctx.save(); ctx.translate(15, padT + plotH * 0.5); ctx.rotate(-Math.PI / 2);
      drawRichText(ctx, isHall ? "Hall Conductivity (e^{2}/h · e/2π)" : isBcd ? "Berry Dipole D_{αz} (Å)" : "Berry Curvature Ω(k) (Å^{2})", 0, 0, { font: axF, align: "center", baseline: "top" });
      ctx.restore();
      drawZoomIndicator(ctx, padL, padT, isExport, vb);
      ctx.restore();
    };
    RENDERERS.set(canvasId, drawFn);
    redrawCanvas(canvasId);
  }

  // ---- 6C. Tab 5 Left: Nanoribbon Band Structure / 1D Open-Chain Spectrum (Edge-Localized Colors!) ----
  function renderRibbonPlot(canvasId, ribData, opts = {}) {
    if (!ribData) return;
    attachInteractiveControls(canvasId);
    const is1D = ribData.dim === 1;
    const title = opts.title || (is1D ? `1D Open-Boundary Chain (W = ${ribData.width} cells)` : `${ribData.edgeType === "armchair" ? "Armchair" : "Zigzag"} Nanoribbon (W = ${ribData.width} cells)`);
    PLOT_META.set(canvasId, { title, filename: is1D ? "TB_1D_OpenChain_Edge" : `TB_Nanoribbon_${ribData.edgeType}` });
    ORBIT_HANDLERS.delete(canvasId);
    if (typeof opts.onPickState === "function") CLICK_CALLBACKS.set(canvasId, opts.onPickState);
    else CLICK_CALLBACKS.delete(canvasId);

    if (is1D) {
      EXPORT_DATA.set(canvasId, {
        headers: ["State_Index", "Energy_eV", "EdgeWeight_Total", "EdgeWeight_Signed"],
        rows: ribData.evals.map((E, i) => [i + 1, E, ribData.edgeTotal[i], ribData.edgeSigned[i]])
      });
    } else {
      const hdr = ["k_par_rad"].concat(Array.from({ length: ribData.nBands }, (_, b) => `E_b${b + 1}`));
      const rows = ribData.kArr.map((k, ik) => [k].concat(ribData.bands.map(br => br[ik])));
      EXPORT_DATA.set(canvasId, { headers: hdr, rows });
    }

    const xMinFull = is1D ? 0 : -Math.PI, xMaxFull = is1D ? ribData.nBands + 1 : Math.PI;
    const eSpan = Math.max(0.5, ribData.eMax - ribData.eMin);
    const yMinFull = ribData.eMin - 0.10 * eSpan, yMaxFull = ribData.eMax + 0.10 * eSpan;

    const drawFn = (ctx, w, h, dpr, isExport) => {
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = PLOT_STYLE.bgColor; ctx.fillRect(0, 0, w, h);

      const padL = 58, padR = 64, padT = 34, padB = 42;
      const plotW = Math.max(100, w - padL - padR), plotH = Math.max(100, h - padT - padB);
      let vb = VIEW_BOUNDS.get(canvasId);
      if (!vb || !vb.userZoomed || Math.abs(vb.baseXMax - xMaxFull) > 1e-5 || Math.abs(vb.baseYMax - yMaxFull) > 1e-4) {
        vb = { xMin: xMinFull, xMax: xMaxFull, yMin: yMinFull, yMax: yMaxFull, baseXMin: xMinFull, baseXMax: xMaxFull, baseYMin: yMinFull, baseYMax: yMaxFull, padL, padT, plotW, plotH, userZoomed: false, xShort: is1D ? "n" : "k∥", yShort: "E" };
        VIEW_BOUNDS.set(canvasId, vb);
      } else {
        vb.padL = padL; vb.padT = padT; vb.plotW = plotW; vb.plotH = plotH;
      }
      const mapX = v => padL + ((v - vb.xMin) / Math.max(1e-9, vb.xMax - vb.xMin)) * plotW;
      const mapY = v => padT + ((vb.yMax - v) / Math.max(1e-9, vb.yMax - vb.yMin)) * plotH;

      ctx.font = `${PLOT_STYLE.boldAxes ? "700" : "400"} ${PLOT_STYLE.tickSize - 1}px ${PLOT_STYLE.font}`;
      niceTicks(vb.yMin, vb.yMax, 6).forEach(yv => {
        const py = mapY(yv); if (py < padT - 1 || py > padT + plotH + 1) return;
        drawGridLine(ctx, padL, py, padL + plotW, py);
        ctx.fillStyle = PLOT_STYLE.ink; ctx.textAlign = "right"; ctx.textBaseline = "middle";
        ctx.fillText(fmtNum(yv, 1), padL - 7, py);
      });
      if (is1D) {
        niceTicks(vb.xMin, vb.xMax, 6).forEach(xv => {
          const px = mapX(xv); if (px < padL - 1 || px > padL + plotW + 1) return;
          ctx.fillStyle = PLOT_STYLE.ink; ctx.textAlign = "center"; ctx.textBaseline = "top";
          ctx.fillText(String(Math.round(xv)), px, padT + plotH + 6);
        });
      } else {
        [[-Math.PI, "−π"], [-Math.PI / 2, "−π/2"], [0, "0"], [Math.PI / 2, "π/2"], [Math.PI, "π"]].forEach(([xv, lbl]) => {
          const px = mapX(xv); if (px < padL - 1 || px > padL + plotW + 1) return;
          drawGridLine(ctx, px, padT, px, padT + plotH);
          ctx.fillStyle = PLOT_STYLE.ink; ctx.textAlign = "center"; ctx.textBaseline = "top";
          ctx.fillText(lbl, px, padT + plotH + 6);
        });
      }

      ctx.save();
      ctx.beginPath(); ctx.rect(padL, padT, plotW, plotH); ctx.clip();
      const eF = opts.eFermi != null ? opts.eFermi : (is1D ? ribData.midE : 0);
      if (PLOT_STYLE.showFermi && Number.isFinite(eF)) {
        const fy = mapY(eF);
        ctx.strokeStyle = PLOT_STYLE.efColor; ctx.lineWidth = 1.25; ctx.setLineDash([5, 4]);
        ctx.beginPath(); ctx.moveTo(padL, fy); ctx.lineTo(padL + plotW, fy); ctx.stroke(); ctx.setLineDash([]);
      }

      if (is1D) {
        ribData.evals.forEach((E, i) => {
          const px = mapX(i + 1), py = mapY(E);
          const isEdge = ribData.edgeTotal[i] > 0.5;
          ctx.fillStyle = edgeColorCss(ribData.edgeSigned[i], ribData.edgeTotal[i]);
          ctx.beginPath(); ctx.arc(px, py, isEdge ? 5.2 : 3.3, 0, Math.PI * 2); ctx.fill();
          if (i === ribData.highlightIdx) {
            ctx.strokeStyle = "#7c3aed"; ctx.lineWidth = 2.0; ctx.beginPath(); ctx.arc(px, py, 8.0, 0, Math.PI * 2); ctx.stroke();
          }
        });
      } else {
        // Draw bulk bands first, then edge-localized segments on top so chiral/helical/flat edge modes shine clearly!
        for (let pass = 0; pass < 2; pass++) {
          for (let b = 0; b < ribData.nBands; b++) {
            const Eb = ribData.bands[b], es = ribData.edgeSigned[b], et = ribData.edgeTotal[b];
            for (let ik = 0; ik < ribData.nk - 1; ik++) {
              const wTot = 0.5 * (et[ik] + et[ik + 1]);
              const isEdge = wTot >= 0.34;
              if ((pass === 0 && isEdge) || (pass === 1 && !isEdge)) continue;
              ctx.strokeStyle = edgeColorCss(0.5 * (es[ik] + es[ik + 1]), wTot);
              ctx.lineWidth = isEdge ? (PLOT_STYLE.lineW + 0.9) : 1.05;
              ctx.beginPath();
              ctx.moveTo(mapX(ribData.kArr[ik]), mapY(Eb[ik]));
              ctx.lineTo(mapX(ribData.kArr[ik + 1]), mapY(Eb[ik + 1]));
              ctx.stroke();
            }
          }
        }
        if (ribData.highlight) {
          const hx = mapX(ribData.highlight.kPar), hy = mapY(ribData.highlight.E);
          ctx.fillStyle = "#7c3aed"; ctx.beginPath(); ctx.arc(hx, hy, 5.0, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 1.6; ctx.stroke();
        }
      }
      ctx.restore();

      ctx.strokeStyle = PLOT_STYLE.ink; ctx.lineWidth = PLOT_STYLE.borderW; ctx.strokeRect(padL, padT, plotW, plotH);

      // Edge localization colorbar (Red = Top/Left, Gray = Bulk, Blue = Bottom/Right)
      const cbx = padL + plotW + 12, cbw = 12;
      for (let py = 0; py < plotH; py++) {
        const s = 1 - (2 * py) / Math.max(1, plotH - 1);
        ctx.fillStyle = edgeColorCss(s, Math.abs(s));
        ctx.fillRect(cbx, padT + py, cbw, 1.5);
      }
      ctx.strokeStyle = PLOT_STYLE.ink; ctx.lineWidth = 1; ctx.strokeRect(cbx, padT, cbw, plotH);
      ctx.fillStyle = PLOT_STYLE.ink; ctx.font = `700 ${PLOT_STYLE.tickSize - 2}px ${PLOT_STYLE.font}`;
      ctx.textAlign = "left"; ctx.textBaseline = "middle";
      ctx.fillText(is1D ? "Left" : "Top", cbx + cbw + 4, padT + 5);
      ctx.fillText("Bulk", cbx + cbw + 4, padT + plotH * 0.5);
      ctx.fillText(is1D ? "Right" : "Bot", cbx + cbw + 4, padT + plotH - 5);

      drawRichText(ctx, title, padL + plotW * 0.5, 8, { font: `700 ${PLOT_STYLE.titleSize - 1}px ${PLOT_STYLE.font}`, align: "center", baseline: "top" });
      const axF = `${PLOT_STYLE.boldAxes ? "700" : "400"} ${PLOT_STYLE.axisSize - 1}px ${PLOT_STYLE.font}`;
      drawRichText(ctx, is1D ? "Eigenstate Index n" : "Ribbon Momentum k_{∥} a", padL + plotW * 0.5, h - 4, { font: axF, align: "center", baseline: "bottom" });
      ctx.save(); ctx.translate(15, padT + plotH * 0.5); ctx.rotate(-Math.PI / 2); drawRichText(ctx, "Energy (eV)", 0, 0, { font: axF, align: "center", baseline: "top" }); ctx.restore();
      drawZoomIndicator(ctx, padL, padT, isExport, vb);
      ctx.restore();
    };
    RENDERERS.set(canvasId, drawFn);
    redrawCanvas(canvasId);
  }

  // ---- 6D. Tab 5 Right: Spatial Edge-State Wavefunction |psi(y)|^2 Profile ----
  function renderEdgeProfilePlot(canvasId, ribData, opts = {}) {
    if (!ribData) return;
    attachInteractiveControls(canvasId);
    const prof = ribData.dim === 1 ? ribData.highlightProfile : ribData.highlight?.profile;
    const E = ribData.dim === 1 ? ribData.highlightEnergy : ribData.highlight?.E;
    const edgeW = ribData.dim === 1 ? ribData.highlightEdgeWeight : ribData.highlight?.edgeW;
    if (!prof || !prof.length) return;
    const W = prof.length;
    const title = opts.title || `Real-Space State Profile |ψ(y)|^{2} (E = ${fmtNum(E, 3)} eV)`;
    PLOT_META.set(canvasId, { title: "Edge State Spatial Profile", filename: "TB_EdgeState_Profile" });
    ORBIT_HANDLERS.delete(canvasId);
    CLICK_CALLBACKS.delete(canvasId);
    EXPORT_DATA.set(canvasId, { headers: ["Cell_y", "Probability_psi2"], rows: prof.map((p, i) => [i + 1, p]) });

    const yMaxFull = Math.max(0.15, Math.max(...prof) * 1.18);
    const drawFn = (ctx, w, h, dpr, isExport) => {
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = PLOT_STYLE.bgColor; ctx.fillRect(0, 0, w, h);
      const padL = 58, padR = 18, padT = 34, padB = 42;
      const plotW = Math.max(100, w - padL - padR), plotH = Math.max(100, h - padT - padB);
      let vb = VIEW_BOUNDS.get(canvasId);
      if (!vb || !vb.userZoomed || Math.abs(vb.baseXMax - (W + 0.6)) > 1e-4 || Math.abs(vb.baseYMax - yMaxFull) > 1e-4) {
        vb = { xMin: 0.4, xMax: W + 0.6, yMin: 0, yMax: yMaxFull, baseXMin: 0.4, baseXMax: W + 0.6, baseYMin: 0, baseYMax: yMaxFull, padL, padT, plotW, plotH, userZoomed: false, xShort: "y", yShort: "|ψ|²" };
        VIEW_BOUNDS.set(canvasId, vb);
      } else {
        vb.padL = padL; vb.padT = padT; vb.plotW = plotW; vb.plotH = plotH;
      }
      const mapX = v => padL + ((v - vb.xMin) / Math.max(1e-9, vb.xMax - vb.xMin)) * plotW;
      const mapY = v => padT + ((vb.yMax - v) / Math.max(1e-9, vb.yMax - vb.yMin)) * plotH;

      ctx.font = `${PLOT_STYLE.boldAxes ? "700" : "400"} ${PLOT_STYLE.tickSize - 1}px ${PLOT_STYLE.font}`;
      niceTicks(vb.yMin, vb.yMax, 5).forEach(yv => {
        const py = mapY(yv); if (py < padT - 1 || py > padT + plotH + 1) return;
        drawGridLine(ctx, padL, py, padL + plotW, py);
        ctx.fillStyle = PLOT_STYLE.ink; ctx.textAlign = "right"; ctx.textBaseline = "middle"; ctx.fillText(fmtNum(yv, 2), padL - 7, py);
      });
      niceTicks(1, W, 6).forEach(xv => {
        const px = mapX(xv); if (px < padL - 1 || px > padL + plotW + 1) return;
        ctx.fillStyle = PLOT_STYLE.ink; ctx.textAlign = "center"; ctx.textBaseline = "top"; ctx.fillText(String(Math.round(xv)), px, padT + plotH + 6);
      });

      ctx.save();
      ctx.beginPath(); ctx.rect(padL, padT, plotW, plotH); ctx.clip();
      const edgeSpan = Math.max(1, Math.min(2, Math.floor(W * 0.16) || 1));
      const barW = Math.max(3, (plotW / (vb.xMax - vb.xMin)) * 0.72);
      for (let i = 0; i < W; i++) {
        const px = mapX(i + 1), py = mapY(prof[i]), py0 = mapY(0);
        const col = i < edgeSpan ? "#1d4ed8" : (i >= W - edgeSpan ? "#dc2626" : "#64748b");
        ctx.fillStyle = col; ctx.globalAlpha = 0.78;
        ctx.fillRect(px - barW * 0.5, py, barW, py0 - py);
        ctx.globalAlpha = 1.0;
        ctx.strokeStyle = col; ctx.lineWidth = 1; ctx.strokeRect(px - barW * 0.5, py, barW, py0 - py);
      }
      ctx.restore();

      ctx.strokeStyle = PLOT_STYLE.ink; ctx.lineWidth = PLOT_STYLE.borderW; ctx.strokeRect(padL, padT, plotW, plotH);
      // Edge localization badge
      const badgeTxt = `Edge localization: ${((edgeW || 0) * 100).toFixed(1)}%`;
      ctx.fillStyle = "rgba(255,251,235,0.95)"; ctx.strokeStyle = "#d97706"; ctx.lineWidth = 1;
      const bw = ctx.measureText(badgeTxt).width + 18;
      ctx.beginPath(); ctx.roundRect(padL + plotW - bw - 8, padT + 7, bw, 20, 4); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#92400e"; ctx.font = `700 ${PLOT_STYLE.legendSize - 0.5}px ${PLOT_STYLE.font}`;
      ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(badgeTxt, padL + plotW - bw * 0.5 - 8, padT + 17);

      ctx.fillStyle = PLOT_STYLE.ink;
      drawRichText(ctx, title, padL + plotW * 0.5, 8, { font: `700 ${PLOT_STYLE.titleSize - 1}px ${PLOT_STYLE.font}`, align: "center", baseline: "top" });
      const axF = `${PLOT_STYLE.boldAxes ? "700" : "400"} ${PLOT_STYLE.axisSize - 1}px ${PLOT_STYLE.font}`;
      drawRichText(ctx, ribData.dim === 1 ? "Unit Cell Position x (1 → W)" : "Transverse Unit Cell y (Bot → Top)", padL + plotW * 0.5, h - 4, { font: axF, align: "center", baseline: "bottom" });
      ctx.save(); ctx.translate(15, padT + plotH * 0.5); ctx.rotate(-Math.PI / 2); drawRichText(ctx, "Probability |ψ(y)|^{2}", 0, 0, { font: axF, align: "center", baseline: "top" }); ctx.restore();
      drawZoomIndicator(ctx, padL, padT, isExport, vb);
      ctx.restore();
    };
    RENDERERS.set(canvasId, drawFn);
    redrawCanvas(canvasId);
  }

  // ---- 6D-2. Tab 5 ARPES Mode: Sancho-Rubio Semi-Infinite Surface Spectral Function A(k_par, E) & Surface vs Bulk LDOS ----
  function renderSurfaceGreenPlot(canvasId, sgData, opts = {}) {
    if (!sgData || !sgData.aSurf) return;
    attachInteractiveControls(canvasId);
    const nk = sgData.nk, nE = sgData.nE;
    const title = opts.title || `Semi-Infinite ${sgData.edgeType === "armchair" ? "Armchair" : "Zigzag"} ARPES A_{surf}(k_{∥}, E)`;
    PLOT_META.set(canvasId, { title: "Sancho-Rubio Surface ARPES Spectral Function", filename: `TB_ARPES_${sgData.edgeType}` });
    ORBIT_HANDLERS.delete(canvasId);
    if (typeof opts.onPickKPar === "function") CLICK_CALLBACKS.set(canvasId, opts.onPickKPar);
    else CLICK_CALLBACKS.delete(canvasId);

    const rows = [];
    for (let ie = 0; ie < nE; ie += 2) {
      for (let ik = 0; ik < nk; ik += 2) {
        rows.push([sgData.kArr[ik], sgData.eGrid[ie], sgData.aSurf[ie * nk + ik], sgData.aBulk[ie * nk + ik]]);
      }
    }
    EXPORT_DATA.set(canvasId, { headers: ["k_par_rad", "Energy_eV", "A_surf", "A_bulk"], rows });

    const maxA = Math.max(1e-4, sgData.maxA || 1);
    const drawFn = (ctx, w, h, dpr, isExport) => {
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = PLOT_STYLE.bgColor; ctx.fillRect(0, 0, w, h);
      const padL = 58, padR = 64, padT = 34, padB = 42;
      const plotW = Math.max(100, w - padL - padR), plotH = Math.max(100, h - padT - padB);
      let vb = VIEW_BOUNDS.get(canvasId);
      if (!vb || !vb.userZoomed || Math.abs(vb.baseYMin - sgData.eMin) > 1e-4 || Math.abs(vb.baseYMax - sgData.eMax) > 1e-4) {
        vb = { xMin: -Math.PI, xMax: Math.PI, yMin: sgData.eMin, yMax: sgData.eMax, baseXMin: -Math.PI, baseXMax: Math.PI, baseYMin: sgData.eMin, baseYMax: sgData.eMax, padL, padT, plotW, plotH, userZoomed: false, xShort: "k∥", yShort: "E" };
        VIEW_BOUNDS.set(canvasId, vb);
      } else { vb.padL = padL; vb.padT = padT; vb.plotW = plotW; vb.plotH = plotH; }
      const mapX = v => padL + ((v - vb.xMin) / Math.max(1e-9, vb.xMax - vb.xMin)) * plotW;
      const mapY = v => padT + ((vb.yMax - v) / Math.max(1e-9, vb.yMax - vb.yMin)) * plotH;

      const off = document.createElement("canvas");
      off.width = nk; off.height = nE;
      const octx = off.getContext("2d");
      const img = octx.createImageData(nk, nE);
      const logDen = Math.log1p(maxA * 12);
      for (let ie = 0; ie < nE; ie++) {
        for (let ik = 0; ik < nk; ik++) {
          const val = Math.max(0, sgData.aSurf[ie * nk + ik]);
          const t = Math.min(1, Math.log1p(val * 12) / Math.max(1e-6, logDen));
          const [r, g, b] = sampleColormap("inferno", t);
          const dst = ((nE - 1 - ie) * nk + ik) * 4;
          img.data[dst] = r; img.data[dst + 1] = g; img.data[dst + 2] = b; img.data[dst + 3] = 255;
        }
      }
      octx.putImageData(img, 0, 0);

      ctx.save();
      ctx.beginPath(); ctx.rect(padL, padT, plotW, plotH); ctx.clip();
      ctx.drawImage(off, mapX(-Math.PI), mapY(sgData.eMax), mapX(Math.PI) - mapX(-Math.PI), mapY(sgData.eMin) - mapY(sgData.eMax));
      if (PLOT_STYLE.showFermi && opts.eFermi != null && Number.isFinite(opts.eFermi)) {
        const fy = mapY(opts.eFermi);
        ctx.strokeStyle = "rgba(254, 240, 138, 0.85)"; ctx.lineWidth = 1.25; ctx.setLineDash([5, 4]);
        ctx.beginPath(); ctx.moveTo(padL, fy); ctx.lineTo(padL + plotW, fy); ctx.stroke(); ctx.setLineDash([]);
      }
      if (sgData.pickKPar != null) {
        const kx = mapX(sgData.pickKPar);
        ctx.strokeStyle = "rgba(56, 189, 248, 0.9)"; ctx.lineWidth = 1.4; ctx.setLineDash([4, 3]);
        ctx.beginPath(); ctx.moveTo(kx, padT); ctx.lineTo(kx, padT + plotH); ctx.stroke(); ctx.setLineDash([]);
      }
      ctx.restore();

      ctx.strokeStyle = PLOT_STYLE.ink; ctx.lineWidth = PLOT_STYLE.borderW; ctx.strokeRect(padL, padT, plotW, plotH);
      ctx.font = `${PLOT_STYLE.boldAxes ? "700" : "400"} ${PLOT_STYLE.tickSize - 1}px ${PLOT_STYLE.font}`;
      niceTicks(vb.yMin, vb.yMax, 6).forEach(yv => {
        const py = mapY(yv); if (py < padT - 1 || py > padT + plotH + 1) return;
        ctx.fillStyle = PLOT_STYLE.ink; ctx.textAlign = "right"; ctx.textBaseline = "middle"; ctx.fillText(fmtNum(yv, 1), padL - 7, py);
      });
      [[-Math.PI, "−π"], [-Math.PI / 2, "−π/2"], [0, "0"], [Math.PI / 2, "π/2"], [Math.PI, "π"]].forEach(([xv, lbl]) => {
        const px = mapX(xv); if (px < padL - 1 || px > padL + plotW + 1) return;
        ctx.fillStyle = PLOT_STYLE.ink; ctx.textAlign = "center"; ctx.textBaseline = "top"; ctx.fillText(lbl, px, padT + plotH + 6);
      });

      const cbx = padL + plotW + 12, cbw = 12;
      for (let py = 0; py < plotH; py++) {
        const [r, g, b] = sampleColormap("inferno", 1 - py / Math.max(1, plotH - 1));
        ctx.fillStyle = `rgb(${r},${g},${b})`; ctx.fillRect(cbx, padT + py, cbw, 1.5);
      }
      ctx.strokeStyle = PLOT_STYLE.ink; ctx.lineWidth = 1; ctx.strokeRect(cbx, padT, cbw, plotH);
      ctx.fillStyle = PLOT_STYLE.ink; ctx.font = `700 ${PLOT_STYLE.tickSize - 2}px ${PLOT_STYLE.font}`;
      ctx.textAlign = "left"; ctx.textBaseline = "middle";
      ctx.fillText("High", cbx + cbw + 4, padT + 5);
      ctx.fillText("Low", cbx + cbw + 4, padT + plotH - 5);
      drawRichText(ctx, "A_{surf}", cbx + cbw * 0.5, padT - 11, { font: `700 ${PLOT_STYLE.tickSize - 2}px ${PLOT_STYLE.font}`, align: "center", baseline: "middle" });

      drawRichText(ctx, title, padL + plotW * 0.5, 8, { font: `700 ${PLOT_STYLE.titleSize - 1}px ${PLOT_STYLE.font}`, align: "center", baseline: "top" });
      const axF = `${PLOT_STYLE.boldAxes ? "700" : "400"} ${PLOT_STYLE.axisSize - 1}px ${PLOT_STYLE.font}`;
      drawRichText(ctx, "Surface Momentum k_{∥} a", padL + plotW * 0.5, h - 4, { font: axF, align: "center", baseline: "bottom" });
      ctx.save(); ctx.translate(15, padT + plotH * 0.5); ctx.rotate(-Math.PI / 2); drawRichText(ctx, "Energy (eV)", 0, 0, { font: axF, align: "center", baseline: "top" }); ctx.restore();
      drawZoomIndicator(ctx, padL, padT, isExport, vb);
      ctx.restore();
    };
    RENDERERS.set(canvasId, drawFn);
    redrawCanvas(canvasId);
  }

  function renderSurfaceLdosPlot(canvasId, sgData, opts = {}) {
    if (!sgData || !sgData.eGrid) return;
    attachInteractiveControls(canvasId);
    const useSlice = opts.sliceMode !== "integrated" && Array.isArray(sgData.sliceSurf);
    const xs = sgData.eGrid;
    const ysSurf = useSlice ? sgData.sliceSurf : sgData.surfLdos;
    const ysBulk = useSlice ? sgData.sliceBulk : sgData.bulkLdos;
    const title = opts.title || (useSlice ? `Surface vs Bulk EDC at k_{∥}a = ${fmtNum(sgData.pickKPar, 2)}` : "k-Integrated Surface vs Bulk LDOS(E)");
    PLOT_META.set(canvasId, { title: "Surface vs Bulk LDOS", filename: "TB_Surface_Bulk_LDOS" });
    ORBIT_HANDLERS.delete(canvasId);
    CLICK_CALLBACKS.delete(canvasId);
    EXPORT_DATA.set(canvasId, { headers: ["Energy_eV", "Surface_LDOS", "Bulk_LDOS"], rows: xs.map((e, i) => [e, ysSurf[i], ysBulk[i]]) });

    let yMaxFull = 0.2;
    for (let i = 0; i < xs.length; i++) yMaxFull = Math.max(yMaxFull, ysSurf[i], ysBulk[i]);
    yMaxFull *= 1.16;

    const drawFn = (ctx, w, h, dpr, isExport) => {
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = PLOT_STYLE.bgColor; ctx.fillRect(0, 0, w, h);
      const padL = 58, padR = 18, padT = 34, padB = 42;
      const plotW = Math.max(100, w - padL - padR), plotH = Math.max(100, h - padT - padB);
      let vb = VIEW_BOUNDS.get(canvasId);
      if (!vb || !vb.userZoomed || Math.abs(vb.baseXMax - xs[xs.length - 1]) > 1e-4 || Math.abs(vb.baseYMax - yMaxFull) > 1e-4) {
        vb = { xMin: xs[0], xMax: xs[xs.length - 1], yMin: 0, yMax: yMaxFull, baseXMin: xs[0], baseXMax: xs[xs.length - 1], baseYMin: 0, baseYMax: yMaxFull, padL, padT, plotW, plotH, userZoomed: false, xShort: "E", yShort: "LDOS" };
        VIEW_BOUNDS.set(canvasId, vb);
      } else { vb.padL = padL; vb.padT = padT; vb.plotW = plotW; vb.plotH = plotH; }
      const mapX = v => padL + ((v - vb.xMin) / Math.max(1e-9, vb.xMax - vb.xMin)) * plotW;
      const mapY = v => padT + ((vb.yMax - v) / Math.max(1e-9, vb.yMax - vb.yMin)) * plotH;

      ctx.font = `${PLOT_STYLE.boldAxes ? "700" : "400"} ${PLOT_STYLE.tickSize - 1}px ${PLOT_STYLE.font}`;
      niceTicks(vb.xMin, vb.xMax, 6).forEach(xv => {
        const px = mapX(xv); if (px < padL - 1 || px > padL + plotW + 1) return;
        drawGridLine(ctx, px, padT, px, padT + plotH);
        ctx.fillStyle = PLOT_STYLE.ink; ctx.textAlign = "center"; ctx.textBaseline = "top"; ctx.fillText(fmtNum(xv, 1), px, padT + plotH + 6);
      });
      niceTicks(vb.yMin, vb.yMax, 5).forEach(yv => {
        const py = mapY(yv); if (py < padT - 1 || py > padT + plotH + 1) return;
        drawGridLine(ctx, padL, py, padL + plotW, py);
        ctx.fillStyle = PLOT_STYLE.ink; ctx.textAlign = "right"; ctx.textBaseline = "middle"; ctx.fillText(fmtNum(yv, 1), padL - 7, py);
      });

      ctx.save();
      ctx.beginPath(); ctx.rect(padL, padT, plotW, plotH); ctx.clip();
      // Shaded bulk LDOS (gray)
      ctx.beginPath(); ctx.moveTo(mapX(xs[0]), mapY(0));
      for (let i = 0; i < xs.length; i++) ctx.lineTo(mapX(xs[i]), mapY(ysBulk[i]));
      ctx.lineTo(mapX(xs[xs.length - 1]), mapY(0)); ctx.closePath();
      ctx.fillStyle = "rgba(100,116,139,0.22)"; ctx.fill();
      ctx.strokeStyle = "#64748b"; ctx.lineWidth = 1.4; ctx.setLineDash([4, 3]);
      ctx.beginPath();
      for (let i = 0; i < xs.length; i++) { const px = mapX(xs[i]), py = mapY(ysBulk[i]); if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py); }
      ctx.stroke(); ctx.setLineDash([]);

      // Highlighted Surface LDOS (crimson/amber)
      ctx.beginPath(); ctx.moveTo(mapX(xs[0]), mapY(0));
      for (let i = 0; i < xs.length; i++) ctx.lineTo(mapX(xs[i]), mapY(ysSurf[i]));
      ctx.lineTo(mapX(xs[xs.length - 1]), mapY(0)); ctx.closePath();
      ctx.fillStyle = "rgba(220,38,38,0.14)"; ctx.fill();
      ctx.strokeStyle = "#dc2626"; ctx.lineWidth = PLOT_STYLE.lineW + 0.3;
      ctx.beginPath();
      for (let i = 0; i < xs.length; i++) { const px = mapX(xs[i]), py = mapY(ysSurf[i]); if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py); }
      ctx.stroke();
      ctx.restore();

      ctx.strokeStyle = PLOT_STYLE.ink; ctx.lineWidth = PLOT_STYLE.borderW; ctx.strokeRect(padL, padT, plotW, plotH);
      if (isLegendVisible(canvasId)) {
        const items = [{ lbl: "Surface A_{surf}", col: "#dc2626" }, { lbl: "Bulk A_{bulk}", col: "#64748b" }];
        const lFont = `700 ${PLOT_STYLE.legendSize - 0.5}px ${PLOT_STYLE.font}`;
        let tw = 12; items.forEach(it => { it.w = measureRichText(ctx, it.lbl, lFont) + 22; tw += it.w; });
        const lx = padL + plotW - tw - 6, ly = padT + 6;
        ctx.fillStyle = "rgba(255,255,255,0.95)"; ctx.strokeStyle = "#cbd5e1"; ctx.lineWidth = 0.9;
        ctx.beginPath(); ctx.roundRect(lx, ly, tw, 22, 4); ctx.fill(); ctx.stroke();
        let cx = lx + 8;
        items.forEach(it => {
          ctx.fillStyle = it.col; ctx.fillRect(cx, ly + 9.5, 10, 3);
          ctx.fillStyle = PLOT_STYLE.ink; drawRichText(ctx, it.lbl, cx + 13, ly + 11, { font: lFont, align: "left", baseline: "middle" });
          cx += it.w;
        });
      }
      ctx.fillStyle = PLOT_STYLE.ink;
      drawRichText(ctx, title, padL + plotW * 0.5, 8, { font: `700 ${PLOT_STYLE.titleSize - 1}px ${PLOT_STYLE.font}`, align: "center", baseline: "top" });
      const axF = `${PLOT_STYLE.boldAxes ? "700" : "400"} ${PLOT_STYLE.axisSize - 1}px ${PLOT_STYLE.font}`;
      drawRichText(ctx, "Energy E (eV)", padL + plotW * 0.5, h - 4, { font: axF, align: "center", baseline: "bottom" });
      ctx.save(); ctx.translate(15, padT + plotH * 0.5); ctx.rotate(-Math.PI / 2); drawRichText(ctx, "Spectral Weight (eV^{-1})", 0, 0, { font: axF, align: "center", baseline: "top" }); ctx.restore();
      drawZoomIndicator(ctx, padL, padT, isExport, vb);
      ctx.restore();
    };
    RENDERERS.set(canvasId, drawFn);
    redrawCanvas(canvasId);
  }

  // ---- 6E. Tab 6 Left: Optical Conductivity (Linear, Complex Re/Im, Circular, Nonlinear Shift Current, JDOS) ----
  function renderOpticsSpectraPlot(canvasId, optData, opts = {}) {
    if (!optData || !optData.wGrid) return;
    attachInteractiveControls(canvasId);
    const mode = opts.mode || "linear"; // linear | complex | circular | shift | jdos
    const title = opts.title || (
      mode === "complex" ? "Complex Optical Conductivity Re σ_{xx}(ω) & Im σ_{xx}(ω)"
      : mode === "circular" ? "Circular Optical Absorption σ_{+}(ω) vs σ_{−}(ω)"
      : mode === "shift" ? "2nd-Order Nonlinear Shift Current σ^{yyy}(ω) & σ^{xxx}(ω)"
      : mode === "jdos" ? "Joint Density of States JDOS(ω)"
      : "Optical Conductivity Re σ_{xx}(ω) & Re σ_{yy}(ω)"
    );
    PLOT_META.set(canvasId, { title: title.replace(/[_{}]/g, ""), filename: `TB_Optics_${mode}` });
    ORBIT_HANDLERS.delete(canvasId);
    CLICK_CALLBACKS.delete(canvasId);
    const expHdr = ["PhotonEnergy_eV", "Re_sigma_xx", "Re_sigma_yy", "Im_sigma_xx", "Absorbance_pct", "sigma_plus", "sigma_minus", "JDOS"]
      .concat(optData.shiftYYY ? ["Shift_yyy_uA_nm_V2", "Shift_xxx_uA_nm_V2"] : []);
    EXPORT_DATA.set(canvasId, {
      headers: expHdr,
      rows: optData.wGrid.map((w, i) => {
        const r = [w, optData.sigXX[i], optData.sigYY[i], optData.imSigXX ? optData.imSigXX[i] : 0, optData.absXX ? optData.absXX[i] : 0, optData.sigPlus[i], optData.sigMinus[i], optData.jdos[i]];
        if (optData.shiftYYY) r.push(optData.shiftYYY[i], optData.shiftXXX[i]);
        return r;
      })
    });

    const xs = optData.wGrid;
    const isSigned = mode === "complex" || mode === "shift";
    const curves = mode === "complex"
      ? [{ y: optData.sigXX, lbl: "Re σ_{xx} (Abs)", col: "#0f766e", dash: [] }, { y: optData.imSigXX || optData.sigXX, lbl: "Im σ_{xx} (KK Disp)", col: "#7c3aed", dash: [5, 3] }]
      : mode === "circular"
        ? [{ y: optData.sigPlus, lbl: "σ_{+}(ω) (RCP)", col: "#dc2626", dash: [] }, { y: optData.sigMinus, lbl: "σ_{−}(ω) (LCP)", col: "#1d4ed8", dash: [5, 3] }]
        : mode === "shift"
          ? (optData.shiftYYY
              ? [{ y: optData.shiftYYY, lbl: "σ^{yyy} (μA·nm/V^{2})", col: "#b45309", dash: [] }, { y: optData.shiftXXX, lbl: "σ^{xxx} (μA·nm/V^{2})", col: "#0f766e", dash: [5, 3] }]
              : [])
          : mode === "jdos"
            ? [{ y: optData.jdos, lbl: "JDOS(ω)", col: "#7c3aed", dash: [] }]
            : [{ y: optData.sigXX, lbl: "Re σ_{xx}(ω)", col: "#0f766e", dash: [] }, { y: optData.sigYY, lbl: "Re σ_{yy}(ω)", col: "#c2410c", dash: [5, 3] }];
    let yMinFull = 0, yMaxFull = isSigned ? 0.2 : 0.2;
    curves.forEach(c => c.y.forEach(v => { if (v < yMinFull) yMinFull = v; if (v > yMaxFull) yMaxFull = v; }));
    if (isSigned) {
      const span = Math.max(mode === "shift" ? 2.0 : 0.4, yMaxFull - yMinFull);
      yMinFull -= 0.14 * span; yMaxFull += 0.14 * span;
    } else {
      yMaxFull *= 1.16;
    }

    const drawFn = (ctx, w, h, dpr, isExport) => {
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = PLOT_STYLE.bgColor; ctx.fillRect(0, 0, w, h);
      if (mode === "shift" && !optData.shiftYYY) {
        const bw = Math.min(w - 36, 340), bh = 80;
        const bx = (w - bw) * 0.5, by = (h - bh) * 0.5;
        ctx.fillStyle = "#faf8f4"; ctx.strokeStyle = "#d6c8b6"; ctx.lineWidth = 1.2; ctx.setLineDash([5, 4]);
        ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, 10); ctx.fill(); ctx.stroke(); ctx.setLineDash([]);
        ctx.fillStyle = "#334155"; ctx.font = "700 12px Inter, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillText("Shift Current Disabled for Large Supercells (N > 24)", w * 0.5, by + 28);
        ctx.fillStyle = "#64748b"; ctx.font = "500 11px Inter, sans-serif";
        ctx.fillText("Switch to an effective/primitive model (MoS₂, MoSSe, MA₂Z₄, h-BN).", w * 0.5, by + 50);
        ctx.restore(); return;
      }
      const padL = 62, padR = 20, padT = 34, padB = 42;
      const plotW = Math.max(100, w - padL - padR), plotH = Math.max(100, h - padT - padB);
      let vb = VIEW_BOUNDS.get(canvasId);
      if (!vb || !vb.userZoomed || Math.abs(vb.baseXMax - xs[xs.length - 1]) > 1e-4 || Math.abs(vb.baseYMin - yMinFull) > 1e-4 || Math.abs(vb.baseYMax - yMaxFull) > 1e-4) {
        vb = { xMin: xs[0], xMax: xs[xs.length - 1], yMin: yMinFull, yMax: yMaxFull, baseXMin: xs[0], baseXMax: xs[xs.length - 1], baseYMin: yMinFull, baseYMax: yMaxFull, padL, padT, plotW, plotH, userZoomed: false, xShort: "ħω", yShort: mode === "shift" ? "σ³" : "σ" };
        VIEW_BOUNDS.set(canvasId, vb);
      } else {
        vb.padL = padL; vb.padT = padT; vb.plotW = plotW; vb.plotH = plotH;
      }
      const mapX = v => padL + ((v - vb.xMin) / Math.max(1e-9, vb.xMax - vb.xMin)) * plotW;
      const mapY = v => padT + ((vb.yMax - v) / Math.max(1e-9, vb.yMax - vb.yMin)) * plotH;

      ctx.font = `${PLOT_STYLE.boldAxes ? "700" : "400"} ${PLOT_STYLE.tickSize - 1}px ${PLOT_STYLE.font}`;
      niceTicks(vb.xMin, vb.xMax, 6).forEach(xv => {
        const px = mapX(xv); if (px < padL - 1 || px > padL + plotW + 1) return;
        drawGridLine(ctx, px, padT, px, padT + plotH);
        ctx.fillStyle = PLOT_STYLE.ink; ctx.textAlign = "center"; ctx.textBaseline = "top"; ctx.fillText(fmtNum(xv, 1), px, padT + plotH + 6);
      });
      niceTicks(vb.yMin, vb.yMax, 5).forEach(yv => {
        const py = mapY(yv); if (py < padT - 1 || py > padT + plotH + 1) return;
        drawGridLine(ctx, padL, py, padL + plotW, py);
        ctx.fillStyle = PLOT_STYLE.ink; ctx.textAlign = "right"; ctx.textBaseline = "middle";
        ctx.fillText(fmtNum(yv, Math.abs(vb.yMax - vb.yMin) > 20 ? 1 : 2), padL - 7, py);
      });

      ctx.save();
      ctx.beginPath(); ctx.rect(padL, padT, plotW, plotH); ctx.clip();
      if (isSigned) {
        const py0 = mapY(0);
        ctx.strokeStyle = "#94a3b8"; ctx.lineWidth = 1; ctx.setLineDash([4, 3]);
        ctx.beginPath(); ctx.moveTo(padL, py0); ctx.lineTo(padL + plotW, py0); ctx.stroke(); ctx.setLineDash([]);
      }
      curves.forEach((c, ci) => {
        if (ci === 0 && !isSigned) {
          ctx.beginPath();
          ctx.moveTo(mapX(xs[0]), mapY(0));
          for (let i = 0; i < xs.length; i++) ctx.lineTo(mapX(xs[i]), mapY(c.y[i]));
          ctx.lineTo(mapX(xs[xs.length - 1]), mapY(0));
          ctx.closePath();
          ctx.fillStyle = mode === "jdos" ? "rgba(124,58,237,0.12)" : "rgba(15,118,110,0.12)";
          ctx.fill();
        }
        ctx.strokeStyle = c.col; ctx.lineWidth = PLOT_STYLE.lineW + 0.2; ctx.setLineDash(c.dash);
        ctx.beginPath();
        for (let i = 0; i < xs.length; i++) {
          const px = mapX(xs[i]), py = mapY(c.y[i]);
          if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.stroke(); ctx.setLineDash([]);
      });
      ctx.restore();

      ctx.strokeStyle = PLOT_STYLE.ink; ctx.lineWidth = PLOT_STYLE.borderW; ctx.strokeRect(padL, padT, plotW, plotH);
      if (isLegendVisible(canvasId)) {
        const lFont = `700 ${PLOT_STYLE.legendSize - 0.5}px ${PLOT_STYLE.font}`;
        let tw = 12;
        curves.forEach(c => { c.w = measureRichText(ctx, c.lbl, lFont) + 22; tw += c.w; });
        const lx = padL + plotW - tw - 6, ly = padT + 6;
        ctx.fillStyle = "rgba(255,255,255,0.95)"; ctx.strokeStyle = "#cbd5e1"; ctx.lineWidth = 0.9;
        ctx.beginPath(); ctx.roundRect(lx, ly, tw, 22, 4); ctx.fill(); ctx.stroke();
        let cx = lx + 8;
        curves.forEach(c => {
          ctx.fillStyle = c.col; ctx.fillRect(cx, ly + 9.5, 10, 3);
          ctx.fillStyle = PLOT_STYLE.ink; drawRichText(ctx, c.lbl, cx + 13, ly + 11, { font: lFont, align: "left", baseline: "middle" });
          cx += c.w;
        });
      }

      ctx.fillStyle = PLOT_STYLE.ink;
      drawRichText(ctx, title, padL + plotW * 0.5, 8, { font: `700 ${PLOT_STYLE.titleSize - 1}px ${PLOT_STYLE.font}`, align: "center", baseline: "top" });
      const axF = `${PLOT_STYLE.boldAxes ? "700" : "400"} ${PLOT_STYLE.axisSize - 1}px ${PLOT_STYLE.font}`;
      drawRichText(ctx, "Photon Energy ħω (eV)", padL + plotW * 0.5, h - 4, { font: axF, align: "center", baseline: "bottom" });
      ctx.save(); ctx.translate(15, padT + plotH * 0.5); ctx.rotate(-Math.PI / 2);
      drawRichText(ctx, mode === "jdos" ? "JDOS (states / eV)" : mode === "shift" ? "Shift Current σ^{abc} (μA·nm/V^{2})" : "Conductivity (e^{2} / 4ħ)", 0, 0, { font: axF, align: "center", baseline: "top" });
      ctx.restore();
      drawZoomIndicator(ctx, padL, padT, isExport, vb);
      ctx.restore();
    };
    RENDERERS.set(canvasId, drawFn);
    redrawCanvas(canvasId);
  }

  // ---- 6F. Tab 6 Right: 2D BZ Valley Circular Dichroism Map eta(k) in [-1, +1] ----
  function renderCircularDichroismMap(canvasId, optData, opts = {}) {
    if (!optData || !optData.cdMap) return;
    attachInteractiveControls(canvasId);
    const n = optData.nMap, kMax = optData.kMax, arr = optData.cdMap;
    const title = opts.title || "k-Resolved Valley Circular Dichroism η(k)";
    PLOT_META.set(canvasId, { title: "Valley Circular Dichroism Map", filename: "TB_Valley_CD_Map" });
    ORBIT_HANDLERS.delete(canvasId);
    CLICK_CALLBACKS.delete(canvasId);

    const rows = [];
    for (let iy = 0; iy < n; iy++) {
      const ky = -kMax + (2 * kMax * iy) / (n - 1);
      for (let ix = 0; ix < n; ix++) {
        const kx = -kMax + (2 * kMax * ix) / (n - 1);
        rows.push([kx, ky, arr[iy * n + ix]]);
      }
    }
    EXPORT_DATA.set(canvasId, { headers: ["kx_invA", "ky_invA", "CircularDichroism_eta"], rows });

    const drawFn = (ctx, w, h, dpr, isExport) => {
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = PLOT_STYLE.bgColor; ctx.fillRect(0, 0, w, h);
      const padL = 56, padR = 72, padT = 34, padB = 42;
      const availW = Math.max(100, w - padL - padR), availH = Math.max(100, h - padT - padB);
      const side = Math.min(availW, availH);
      const ox = padL + (availW - side) * 0.5, oy = padT + (availH - side) * 0.5;
      const sampleAt = (kx, ky) => {
        const fx = (kx + kMax) / (2 * kMax), fy = (ky + kMax) / (2 * kMax);
        if (fx < 0 || fx > 1 || fy < 0 || fy > 1) return null;
        return arr[Math.round(fy * (n - 1)) * n + Math.round(fx * (n - 1))];
      };
      let vb = VIEW_BOUNDS.get(canvasId);
      if (!vb || !vb.userZoomed || Math.abs(vb.baseXMax - kMax) > 1e-6) {
        vb = { xMin: -kMax, xMax: kMax, yMin: -kMax, yMax: kMax, baseXMin: -kMax, baseXMax: kMax, baseYMin: -kMax, baseYMax: kMax, padL: ox, padT: oy, plotW: side, plotH: side, userZoomed: false, xShort: "kx", yShort: "ky", sampleAt };
        VIEW_BOUNDS.set(canvasId, vb);
      } else {
        vb.padL = ox; vb.padT = oy; vb.plotW = side; vb.plotH = side; vb.sampleAt = sampleAt;
      }
      const mapX = kx => ox + ((kx - vb.xMin) / Math.max(1e-9, vb.xMax - vb.xMin)) * side;
      const mapY = ky => oy + ((vb.yMax - ky) / Math.max(1e-9, vb.yMax - vb.yMin)) * side;

      const off = document.createElement("canvas");
      off.width = n; off.height = n;
      const octx = off.getContext("2d");
      const img = octx.createImageData(n, n);
      for (let iy = 0; iy < n; iy++) {
        for (let ix = 0; ix < n; ix++) {
          const [r, g, b] = sampleColormap("coolwarm", 0.5 + 0.5 * Math.max(-1, Math.min(1, arr[iy * n + ix])));
          const dst = ((n - 1 - iy) * n + ix) * 4;
          img.data[dst] = r; img.data[dst + 1] = g; img.data[dst + 2] = b; img.data[dst + 3] = 255;
        }
      }
      octx.putImageData(img, 0, 0);

      ctx.save();
      ctx.beginPath(); ctx.rect(ox, oy, side, side); ctx.clip();
      ctx.drawImage(off, mapX(-kMax), mapY(kMax), mapX(kMax) - mapX(-kMax), mapY(-kMax) - mapY(kMax));
      if (optData.bzPoly && optData.bzPoly.length >= 3) {
        ctx.strokeStyle = "rgba(15,23,42,0.85)"; ctx.lineWidth = 1.8; ctx.setLineDash([5, 3]);
        ctx.beginPath();
        optData.bzPoly.forEach(([kx, ky], i) => { if (i === 0) ctx.moveTo(mapX(kx), mapY(ky)); else ctx.lineTo(mapX(kx), mapY(ky)); });
        ctx.closePath(); ctx.stroke(); ctx.setLineDash([]);
      }
      ctx.restore();

      ctx.strokeStyle = PLOT_STYLE.ink; ctx.lineWidth = PLOT_STYLE.borderW; ctx.strokeRect(ox, oy, side, side);
      ctx.fillStyle = PLOT_STYLE.ink;
      ctx.font = `${PLOT_STYLE.boldAxes ? "700" : "400"} ${PLOT_STYLE.tickSize - 1}px ${PLOT_STYLE.font}`;
      niceTicks(vb.xMin, vb.xMax, 5).forEach(v => {
        const px = mapX(v); if (px < ox - 1 || px > ox + side + 1) return;
        ctx.textAlign = "center"; ctx.textBaseline = "top"; ctx.fillText(fmtNum(v, 1), px, oy + side + 6);
      });
      niceTicks(vb.yMin, vb.yMax, 5).forEach(v => {
        const py = mapY(v); if (py < oy - 1 || py > oy + side + 1) return;
        ctx.textAlign = "right"; ctx.textBaseline = "middle"; ctx.fillText(fmtNum(v, 1), ox - 6, py);
      });
      drawRichText(ctx, title, ox + side * 0.5, 8, { font: `700 ${PLOT_STYLE.titleSize - 1}px ${PLOT_STYLE.font}`, align: "center", baseline: "top" });
      const axF = `${PLOT_STYLE.boldAxes ? "700" : "400"} ${PLOT_STYLE.axisSize - 1}px ${PLOT_STYLE.font}`;
      drawRichText(ctx, "k_{x} (Å^{-1})", ox + side * 0.5, h - 4, { font: axF, align: "center", baseline: "bottom" });
      ctx.save(); ctx.translate(14, oy + side * 0.5); ctx.rotate(-Math.PI / 2); drawRichText(ctx, "k_{y} (Å^{-1})", 0, 0, { font: axF, align: "center", baseline: "top" }); ctx.restore();

      const cbx = ox + side + 14, cbw = 13;
      for (let py = 0; py < side; py++) {
        const [r, g, b] = sampleColormap("coolwarm", 1 - py / Math.max(1, side - 1));
        ctx.fillStyle = `rgb(${r},${g},${b})`; ctx.fillRect(cbx, oy + py, cbw, 1.5);
      }
      ctx.strokeStyle = PLOT_STYLE.ink; ctx.lineWidth = 1; ctx.strokeRect(cbx, oy, cbw, side);
      ctx.fillStyle = PLOT_STYLE.ink; ctx.font = `700 ${PLOT_STYLE.tickSize - 2}px ${PLOT_STYLE.font}`;
      ctx.textAlign = "left"; ctx.textBaseline = "middle";
      ctx.fillText("+1 (σ₊)", cbx + cbw + 4, oy + 4);
      ctx.fillText("0", cbx + cbw + 4, oy + side * 0.5);
      ctx.fillText("−1 (σ₋)", cbx + cbw + 4, oy + side - 4);
      drawRichText(ctx, "η(k)", cbx + cbw * 0.5, oy - 11, { font: `700 ${PLOT_STYLE.tickSize - 2}px ${PLOT_STYLE.font}`, align: "center", baseline: "middle" });
      drawZoomIndicator(ctx, ox, oy, isExport, vb);
      ctx.restore();
    };
    RENDERERS.set(canvasId, drawFn);
    redrawCanvas(canvasId);
  }

  // ---- 6G. Tab 7 Left: Reference DFT (Dashed) vs Fitted TB (Solid) Overlay ----
  function renderFitOverlayPlot(canvasId, tbBands, refData, opts = {}) {
    if (!tbBands) return;
    attachInteractiveControls(canvasId);
    const title = opts.title || "DFT Reference (Dashed) vs Tight-Binding Fit (Solid)";
    PLOT_META.set(canvasId, { title, filename: "TB_DFT_Fit_Overlay" });
    ORBIT_HANDLERS.delete(canvasId);
    CLICK_CALLBACKS.delete(canvasId);

    const useExactRefAxis = Boolean(refData && refData.exactKsFrac && Array.isArray(refData.kDist) && refData.kDist.length >= 2 && Array.isArray(opts.tbOnRefKs) && opts.tbOnRefKs.length);
    const kDist = useExactRefAxis ? refData.kDist : tbBands.kDist;
    const tbRows = useExactRefAxis ? opts.tbOnRefKs : tbBands.bands;
    const ticks = (useExactRefAxis && Array.isArray(refData.ticks) && refData.ticks.length >= 2) ? refData.ticks : tbBands.ticks;
    const shift = Number(opts.energyShift) || 0;
    const hdr = ["k_dist"].concat(tbRows.map((_, i) => `TB_b${i + 1}`));
    if (refData && refData.refBands) refData.refBands.forEach((rb, i) => hdr.push(`DFT_b${i + 1}`));
    const rows = kDist.map((s, ik) => {
      const r = [s].concat(tbRows.map(br => (br[ik] ?? 0) + shift));
      if (refData && refData.refBands) refData.refBands.forEach(rb => r.push(rb.energies[ik] ?? ""));
      return r;
    });
    EXPORT_DATA.set(canvasId, { headers: hdr, rows });

    const xMinFull = kDist[0], xMaxFull = kDist[kDist.length - 1] || 1;
    let yMinFull = Infinity, yMaxFull = -Infinity;
    const fittedIdxSet = new Set();
    if (refData && refData.refBands && refData.refBands.length) {
      refData.refBands.forEach(rb => {
        fittedIdxSet.add(rb.tbBandIdx);
        rb.energies.forEach(e => { if (Number.isFinite(e)) { if (e < yMinFull) yMinFull = e; if (e > yMaxFull) yMaxFull = e; } });
      });
      // Include matched TB bands only when they are within a reasonable +/-2.5 eV margin of DFT so huge un-fitted bands don't squash DFT
      const refLo = yMinFull, refHi = yMaxFull;
      refData.refBands.forEach(rb => {
        const br = tbRows[rb.tbBandIdx];
        if (!br) return;
        br.forEach(e => {
          const v = e + shift;
          if (Number.isFinite(v) && v >= refLo - 2.2 && v <= refHi + 2.2) {
            if (v < yMinFull) yMinFull = v;
            if (v > yMaxFull) yMaxFull = v;
          }
        });
      });
    } else {
      tbRows.forEach(br => br.forEach(e => { const v = e + shift; if (v < yMinFull) yMinFull = v; if (v > yMaxFull) yMaxFull = v; }));
    }
    if (!Number.isFinite(yMinFull)) { yMinFull = -4; yMaxFull = 4; }
    const ySpan = Math.max(0.6, yMaxFull - yMinFull);
    yMinFull -= 0.16 * ySpan; yMaxFull += 0.16 * ySpan;

    const drawFn = (ctx, w, h, dpr, isExport) => {
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = PLOT_STYLE.bgColor; ctx.fillRect(0, 0, w, h);
      const padL = 58, padR = 20, padT = 34, padB = 42;
      const plotW = Math.max(100, w - padL - padR), plotH = Math.max(100, h - padT - padB);
      let vb = VIEW_BOUNDS.get(canvasId);
      if (!vb || !vb.userZoomed || Math.abs(vb.baseXMax - xMaxFull) > 1e-5 || Math.abs(vb.baseYMax - yMaxFull) > 1e-4) {
        vb = { xMin: xMinFull, xMax: xMaxFull, yMin: yMinFull, yMax: yMaxFull, baseXMin: xMinFull, baseXMax: xMaxFull, baseYMin: yMinFull, baseYMax: yMaxFull, padL, padT, plotW, plotH, userZoomed: false, xShort: "k", yShort: "E" };
        VIEW_BOUNDS.set(canvasId, vb);
      } else {
        vb.padL = padL; vb.padT = padT; vb.plotW = plotW; vb.plotH = plotH;
      }
      const mapX = v => padL + ((v - vb.xMin) / Math.max(1e-9, vb.xMax - vb.xMin)) * plotW;
      const mapY = v => padT + ((vb.yMax - v) / Math.max(1e-9, vb.yMax - vb.yMin)) * plotH;

      ctx.font = `${PLOT_STYLE.boldAxes ? "700" : "400"} ${PLOT_STYLE.tickSize - 1}px ${PLOT_STYLE.font}`;
      niceTicks(vb.yMin, vb.yMax, 6).forEach(yv => {
        const py = mapY(yv); if (py < padT - 1 || py > padT + plotH + 1) return;
        drawGridLine(ctx, padL, py, padL + plotW, py);
        ctx.fillStyle = PLOT_STYLE.ink; ctx.textAlign = "right"; ctx.textBaseline = "middle"; ctx.fillText(fmtNum(yv, 1), padL - 7, py);
      });
      ticks.forEach(tk => {
        const sx = tk.s != null ? tk.s : (tk.x != null ? tk.x : 0);
        const px = mapX(sx); if (px < padL - 1 || px > padL + plotW + 1) return;
        ctx.save(); ctx.strokeStyle = "#94a3b8"; ctx.lineWidth = 0.9; ctx.setLineDash([4, 3]);
        ctx.beginPath(); ctx.moveTo(px, padT); ctx.lineTo(px, padT + plotH); ctx.stroke(); ctx.restore();
        ctx.fillStyle = PLOT_STYLE.ink; ctx.font = `700 ${PLOT_STYLE.tickSize - 1}px ${PLOT_STYLE.font}`;
        ctx.textAlign = "center"; ctx.textBaseline = "top";
        const clampedX = Math.max(padL + 6, Math.min(padL + plotW - 6, px));
        ctx.fillText(tk.label, clampedX, padT + plotH + 6);
      });

      ctx.save();
      ctx.beginPath(); ctx.rect(padL, padT, plotW, plotH); ctx.clip();
      // Shaded fit energy window [eMin, eMax]
      if (opts.eMin != null && opts.eMax != null) {
        const wy1 = mapY(opts.eMax), wy2 = mapY(opts.eMin);
        ctx.fillStyle = "rgba(251, 191, 36, 0.09)";
        ctx.fillRect(padL, Math.min(wy1, wy2), plotW, Math.abs(wy2 - wy1));
      }
      // Subtle E_F = 0 eV guide
      if (vb.yMin < 0 && vb.yMax > 0) {
        const py0 = mapY(0);
        ctx.save(); ctx.strokeStyle = "rgba(180,83,9,0.45)"; ctx.lineWidth = 1.0; ctx.setLineDash([3, 3]);
        ctx.beginPath(); ctx.moveTo(padL, py0); ctx.lineTo(padL + plotW, py0); ctx.stroke(); ctx.restore();
      }
      // TB bands: draw non-target spectator bands subtly first, then matched target TB bands boldly
      tbRows.forEach((Eb, bIdx) => {
        const isTarget = !fittedIdxSet.size || fittedIdxSet.has(bIdx);
        ctx.strokeStyle = isTarget ? "#0f766e" : "rgba(15, 118, 110, 0.24)";
        ctx.lineWidth = isTarget ? (PLOT_STYLE.lineW + 0.15) : Math.max(1.0, PLOT_STYLE.lineW - 0.6);
        ctx.beginPath();
        const nk = Math.min(kDist.length, Eb.length);
        for (let ik = 0; ik < nk; ik++) {
          const px = mapX(kDist[ik]), py = mapY(Eb[ik] + shift);
          if (ik === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.stroke();
      });
      // Reference DFT bands (Dashed Amber/Orange) — mapped onto same fractional k-path x-axis (kDist)!
      if (refData && refData.refBands) {
        ctx.strokeStyle = "#c2410c"; ctx.lineWidth = PLOT_STYLE.lineW + 0.2; ctx.setLineDash([6, 4]);
        refData.refBands.forEach(rb => {
          ctx.beginPath();
          const nk = Math.min(kDist.length, rb.energies.length);
          for (let ik = 0; ik < nk; ik++) {
            const px = mapX(kDist[ik]), py = mapY(rb.energies[ik]);
            if (ik === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
          }
          ctx.stroke();
        });
        ctx.setLineDash([]);
      }
      ctx.restore();

      ctx.strokeStyle = PLOT_STYLE.ink; ctx.lineWidth = PLOT_STYLE.borderW; ctx.strokeRect(padL, padT, plotW, plotH);
      if (isLegendVisible(canvasId)) {
        const lx = padL + plotW - 210, ly = padT + 6;
        ctx.fillStyle = "rgba(255,255,255,0.95)"; ctx.strokeStyle = "#cbd5e1"; ctx.lineWidth = 0.9;
        ctx.beginPath(); ctx.roundRect(lx, ly, 204, 22, 4); ctx.fill(); ctx.stroke();
        ctx.strokeStyle = "#0f766e"; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.moveTo(lx + 8, ly + 11); ctx.lineTo(lx + 24, ly + 11); ctx.stroke();
        ctx.fillStyle = PLOT_STYLE.ink; ctx.font = `700 ${PLOT_STYLE.legendSize - 0.5}px ${PLOT_STYLE.font}`; ctx.textAlign = "left"; ctx.textBaseline = "middle";
        ctx.fillText("TB Fit", lx + 28, ly + 11);
        ctx.strokeStyle = "#c2410c"; ctx.lineWidth = 2.2; ctx.setLineDash([5, 3]); ctx.beginPath(); ctx.moveTo(lx + 82, ly + 11); ctx.lineTo(lx + 100, ly + 11); ctx.stroke(); ctx.setLineDash([]);
        ctx.fillText("DFT Ref", lx + 105, ly + 11);
      }

      ctx.fillStyle = PLOT_STYLE.ink;
      drawRichText(ctx, title, padL + plotW * 0.5, 8, { font: `700 ${PLOT_STYLE.titleSize - 1}px ${PLOT_STYLE.font}`, align: "center", baseline: "top" });
      ctx.save(); ctx.translate(15, padT + plotH * 0.5); ctx.rotate(-Math.PI / 2);
      drawRichText(ctx, "Energy (eV)", 0, 0, { font: `${PLOT_STYLE.boldAxes ? "700" : "400"} ${PLOT_STYLE.axisSize - 1}px ${PLOT_STYLE.font}`, align: "center", baseline: "top" });
      ctx.restore();
      drawZoomIndicator(ctx, padL, padT, isExport, vb);
      ctx.restore();
    };
    RENDERERS.set(canvasId, drawFn);
    redrawCanvas(canvasId);
  }

  // ---- 6H. Tab 7 Right: Nelder-Mead RMSE Convergence Curve (meV) ----
  function renderFitConvergencePlot(canvasId, fitResult, opts = {}) {
    attachInteractiveControls(canvasId);
    const hist = fitResult?.history || [];
    const title = opts.title || "Optimizer Convergence — RMSE (meV)";
    PLOT_META.set(canvasId, { title, filename: "TB_Fit_RMSE_Convergence" });
    ORBIT_HANDLERS.delete(canvasId);
    CLICK_CALLBACKS.delete(canvasId);
    EXPORT_DATA.set(canvasId, { headers: ["Iteration", "RMSE_meV"], rows: hist.map(h => [h.iter, h.rmseMeV]) });

    const drawFn = (ctx, w, h, dpr, isExport) => {
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = PLOT_STYLE.bgColor; ctx.fillRect(0, 0, w, h);
      if (!hist.length) {
        const isRunning = Boolean(fitResult && fitResult.isRunning);
        const bw = Math.min(w - 36, 350), bh = 90;
        const bx = (w - bw) * 0.5, by = (h - bh) * 0.5;
        ctx.fillStyle = isRunning ? "#fffbeb" : "#faf8f4";
        ctx.strokeStyle = isRunning ? "#d97706" : "#d6c8b6";
        ctx.lineWidth = 1.2;
        ctx.setLineDash([5, 4]);
        ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, 10); ctx.fill(); ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = isRunning ? "#92400e" : "#334155";
        ctx.font = "700 12.5px Inter, sans-serif";
        ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillText(isRunning ? "Running DFT-to-TB Optimization..." : "Ready for DFT-to-TB Optimization", w * 0.5, by + 26);
        ctx.fillStyle = "#64748b"; ctx.font = "500 11.5px Inter, sans-serif";
        if (isRunning) {
          ctx.fillText(fitResult.phaseLabel || "Evaluating initial Hamiltonian & DFT baseline...", w * 0.5, by + 48);
          ctx.fillText("Live convergence curve will stream here automatically", w * 0.5, by + 66);
        } else {
          ctx.fillText("1. Import a CASTEP / VASP folder or pull CastAn / VaspAn", w * 0.5, by + 48);
          ctx.fillText("2. Click 'Run Fit' to optimize parameters in Web Worker", w * 0.5, by + 66);
        }
        ctx.restore(); return;
      }
      const padL = 62, padR = 20, padT = 34, padB = 42;
      const plotW = Math.max(100, w - padL - padR), plotH = Math.max(100, h - padT - padB);
      const xMaxFull = Math.max(10, hist[hist.length - 1].iter);
      const yMaxFull = Math.max(5, Math.max(...hist.map(p => p.rmseMeV)) * 1.15);
      let vb = VIEW_BOUNDS.get(canvasId);
      if (!vb || !vb.userZoomed || Math.abs(vb.baseXMax - xMaxFull) > 1e-4 || Math.abs(vb.baseYMax - yMaxFull) > 1e-3) {
        vb = { xMin: 0, xMax: xMaxFull, yMin: 0, yMax: yMaxFull, baseXMin: 0, baseXMax: xMaxFull, baseYMin: 0, baseYMax: yMaxFull, padL, padT, plotW, plotH, userZoomed: false, xShort: "Iter", yShort: "RMSE" };
        VIEW_BOUNDS.set(canvasId, vb);
      } else {
        vb.padL = padL; vb.padT = padT; vb.plotW = plotW; vb.plotH = plotH;
      }
      const mapX = v => padL + ((v - vb.xMin) / Math.max(1e-9, vb.xMax - vb.xMin)) * plotW;
      const mapY = v => padT + ((vb.yMax - v) / Math.max(1e-9, vb.yMax - vb.yMin)) * plotH;

      ctx.font = `${PLOT_STYLE.boldAxes ? "700" : "400"} ${PLOT_STYLE.tickSize - 1}px ${PLOT_STYLE.font}`;
      niceTicks(vb.xMin, vb.xMax, 5).forEach(xv => {
        const px = mapX(xv); if (px < padL - 1 || px > padL + plotW + 1) return;
        drawGridLine(ctx, px, padT, px, padT + plotH);
        ctx.fillStyle = PLOT_STYLE.ink; ctx.textAlign = "center"; ctx.textBaseline = "top"; ctx.fillText(String(Math.round(xv)), px, padT + plotH + 6);
      });
      niceTicks(vb.yMin, vb.yMax, 5).forEach(yv => {
        const py = mapY(yv); if (py < padT - 1 || py > padT + plotH + 1) return;
        drawGridLine(ctx, padL, py, padL + plotW, py);
        ctx.fillStyle = PLOT_STYLE.ink; ctx.textAlign = "right"; ctx.textBaseline = "middle"; ctx.fillText(fmtNum(yv, 1), padL - 7, py);
      });

      ctx.save();
      ctx.beginPath(); ctx.rect(padL, padT, plotW, plotH); ctx.clip();
      ctx.beginPath();
      ctx.moveTo(mapX(hist[0].iter), mapY(0));
      hist.forEach(p => ctx.lineTo(mapX(p.iter), mapY(p.rmseMeV)));
      ctx.lineTo(mapX(hist[hist.length - 1].iter), mapY(0));
      ctx.closePath();
      ctx.fillStyle = "rgba(180,83,9,0.12)"; ctx.fill();
      ctx.strokeStyle = "#b45309"; ctx.lineWidth = PLOT_STYLE.lineW + 0.3;
      ctx.beginPath();
      hist.forEach((p, i) => { const px = mapX(p.iter), py = mapY(p.rmseMeV); if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py); });
      ctx.stroke();
      ctx.restore();

      ctx.strokeStyle = PLOT_STYLE.ink; ctx.lineWidth = PLOT_STYLE.borderW; ctx.strokeRect(padL, padT, plotW, plotH);
      const isLive = Boolean(fitResult && fitResult.isRunning);
      if (isLive && hist.length) {
        const lastPt = hist[hist.length - 1];
        const lx = mapX(lastPt.iter), ly = mapY(lastPt.rmseMeV);
        ctx.fillStyle = "rgba(217,119,6,0.22)";
        ctx.beginPath(); ctx.arc(lx, ly, 7, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#d97706";
        ctx.beginPath(); ctx.arc(lx, ly, 3.6, 0, Math.PI * 2); ctx.fill();
      }
      const badge = isLive
        ? `Live (${fitResult.pct || 0}%): ${fmtNum(fitResult.initialRmseMeV, 1)} → ${fmtNum(fitResult.finalRmseMeV, 2)} meV`
        : `RMSE: ${fmtNum(fitResult.initialRmseMeV, 1)} → ${fmtNum(fitResult.finalRmseMeV, 2)} meV`;
      ctx.font = `700 ${PLOT_STYLE.legendSize}px ${PLOT_STYLE.font}`;
      const bw = ctx.measureText(badge).width + 18;
      ctx.fillStyle = isLive ? "rgba(255,251,235,0.96)" : "rgba(240,253,250,0.96)";
      ctx.strokeStyle = isLive ? "#d97706" : "#0f766e";
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.roundRect(padL + plotW - bw - 8, padT + 7, bw, 22, 4); ctx.fill(); ctx.stroke();
      ctx.fillStyle = isLive ? "#92400e" : "#0f766e";
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText(badge, padL + plotW - bw * 0.5 - 8, padT + 18);

      ctx.fillStyle = PLOT_STYLE.ink;
      drawRichText(ctx, title, padL + plotW * 0.5, 8, { font: `700 ${PLOT_STYLE.titleSize - 1}px ${PLOT_STYLE.font}`, align: "center", baseline: "top" });
      const axF = `${PLOT_STYLE.boldAxes ? "700" : "400"} ${PLOT_STYLE.axisSize - 1}px ${PLOT_STYLE.font}`;
      drawRichText(ctx, "Simplex Iteration", padL + plotW * 0.5, h - 4, { font: axF, align: "center", baseline: "bottom" });
      ctx.save(); ctx.translate(15, padT + plotH * 0.5); ctx.rotate(-Math.PI / 2); drawRichText(ctx, "Band RMSE (meV)", 0, 0, { font: axF, align: "center", baseline: "top" }); ctx.restore();
      drawZoomIndicator(ctx, padL, padT, isExport, vb);
      ctx.restore();
    };
    RENDERERS.set(canvasId, drawFn);
    redrawCanvas(canvasId);
  }

  global.TB_PLOTS = {
    PLOT_STYLE,
    PRESETS,
    ORB_PALETTE,
    VIEW_BOUNDS,
    EXPORT_DATA,
    isLegendVisible,
    toggleLegend,
    applyPreset,
    redrawCanvas,
    redrawAll,
    zoomByFactor,
    resetZoom,
    resetAllZooms,
    showContextMenu,
    hideContextMenu,
    renderLattice3D,
    renderBandPlot,
    render2DSurface,
    renderDosPlot,
    renderBerryMap2D,
    renderHallOrBerryPathPlot,
    renderRibbonPlot,
    renderEdgeProfilePlot,
    renderSurfaceGreenPlot,
    renderSurfaceLdosPlot,
    renderOpticsSpectraPlot,
    renderCircularDichroismMap,
    renderFitOverlayPlot,
    renderFitConvergencePlot,
    copyCanvasHD,
    copyCanvasPairHD,
    copyPlotDataTSV,
    exportCanvasPNG,
    exportCanvasSVG,
    exportPlotCSV,
    downloadBlob
  };
})(typeof window !== "undefined" ? window : globalThis);
