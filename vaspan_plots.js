// ============================================================================
// VaspAn — Unified CastAn-Parity Scientific Plot, Interactive Zoom & Copy Engine (v395)
// Full CastAn Interaction Parity on EVERY VaspAn Plot Canvas (XY & 2D Heatmaps):
//   • Left-click drag: Rubber-Band Box-Zoom with live coordinate range badge
//   • Ctrl + Wheel: Smooth cursor-anchored exponential zoom
//   • Middle-click drag OR Shift + Left-drag: Smooth 60fps 2D Pan
//   • Double-click: Instant Reset Zoom to 100%
//   • Hover crosshair coordinate readout + Per-Card quick 🔍+ / 🔍− / ↺ / 📋 Copy HD / 📊 Copy Data
//   • Universal Right-Click Context Menu: Copy HD Image (300–600 DPI), Copy Data (TSV for Origin/Excel),
//     Save PNG, Save SVG, Export CSV, Reset Zoom, Toggle Legend, Plot Format...
//   • Copy Side-by-Side Pair HD (composite publication figure directly to clipboard!)
// ============================================================================

(function (global) {
  "use strict";

  const PLOT_STYLE = {
    font: '"Times New Roman", Times, Georgia, serif',
    titleSize: 14,
    axisSize: 13,
    tickSize: 12,
    legendSize: 11,
    dpiScale: 4,
    boldAxes: true,
    borderW: 1.8,
    lineW: 1.8,
    tickDir: "in", // in | out | none
    grid: "off", // off | subtle | normal
    ink: "#000000"
  };

  const PRESETS = {
    journal_tnr: { font: '"Times New Roman", Times, Georgia, serif', titleSize: 14, axisSize: 13, tickSize: 12, legendSize: 11, dpiScale: 4, boldAxes: true, borderW: 1.8, lineW: 1.8, tickDir: "in", grid: "off", ink: "#000000" },
    acs_arial: { font: "Arial, Helvetica, sans-serif", titleSize: 13, axisSize: 12, tickSize: 11, legendSize: 10.5, dpiScale: 6, boldAxes: true, borderW: 1.6, lineW: 1.8, tickDir: "in", grid: "off", ink: "#000000" },
    presentation: { font: 'Calibri, "Segoe UI", sans-serif', titleSize: 16, axisSize: 14, tickSize: 13, legendSize: 12, dpiScale: 4, boldAxes: true, borderW: 2.2, lineW: 2.4, tickDir: "out", grid: "subtle", ink: "#1e293b" },
    origin_grid: { font: "Arial, Helvetica, sans-serif", titleSize: 14, axisSize: 13, tickSize: 12, legendSize: 11, dpiScale: 4, boldAxes: true, borderW: 1.8, lineW: 2.0, tickDir: "in", grid: "normal", ink: "#000000" }
  };

  const LEGEND_VIS = new Map();
  const VIEW_BOUNDS = new Map();
  const RENDERERS = new Map();
  const EXPORT_DATA = new Map();
  const PLOT_META = new Map(); // canvasId -> { title, filename }
  const HOVER_STATE = new Map(); // canvasId -> { x, y, px, py }

  const PALETTE = ["#b45309", "#1d4ed8", "#0f766e", "#dc2626", "#7c3aed", "#0284c7", "#15803d", "#c2410c"];

  function _esc(s) {
    return String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  function _toast(msg, type = "info") {
    if (typeof global.showToast === "function") global.showToast(msg, type);
  }

  function _fmtCoord(v) {
    if (!Number.isFinite(v)) return "0";
    if (Math.abs(v) < 1e-9) return "0";
    if (Math.abs(v) >= 1e4 || Math.abs(v) < 1e-2) return v.toExponential(2);
    return Number(v.toFixed(3)).toString();
  }

  function isLegendVisible(canvasId) {
    return LEGEND_VIS.has(canvasId) ? LEGEND_VIS.get(canvasId) : true;
  }

  function toggleLegend(canvasId) {
    const next = !isLegendVisible(canvasId);
    LEGEND_VIS.set(canvasId, next);
    document.querySelectorAll(`[data-vaspan-legend="${canvasId}"]`).forEach(b => b.classList.toggle("is-on", next));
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
    const w = Math.max(300, Math.round(rect.width || cv.clientWidth || 640));
    const h = Math.max(220, Math.round(rect.height || cv.clientHeight || 360));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (cv.width !== w * dpr || cv.height !== h * dpr) {
      cv.width = w * dpr;
      cv.height = h * dpr;
    }
    const ctx = cv.getContext("2d");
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
    if (!pill || !vb) return;
    pill.style.display = vb.userZoomed ? "inline-flex" : "none";
  }

  // ---------- CastAn-Parity Interactive Viewport Engine (Box-Zoom, Ctrl+Wheel, Pan, DblClick Reset, Context Menu) ----------
  let _activeCtxMenu = null;
  function hideContextMenu() {
    if (_activeCtxMenu) _activeCtxMenu.style.display = "none";
  }

  function showContextMenu(canvasId, clientX, clientY) {
    const meta = PLOT_META.get(canvasId) || { title: "VaspAn Figure", filename: "VaspAn_Figure" };
    const dpi = Math.round((PLOT_STYLE.dpiScale || 4) * 100);
    const legOn = isLegendVisible(canvasId);
    const vb = VIEW_BOUNDS.get(canvasId);
    const isZoomed = !!(vb && vb.userZoomed);

    if (!_activeCtxMenu) {
      const m = document.createElement("div");
      m.id = "vaspan-plot-ctx-menu";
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
      <button type="button" class="vp-ctx-btn vp-ctx-accent" onclick="VASPAN_PLOTS.hideContextMenu(); VASPAN_PLOTS.copyCanvasHD('${safeId}', '${safeTitle}')">📋 Copy Full Image (${dpi} DPI PNG)</button>
      <button type="button" class="vp-ctx-btn vp-ctx-accent" onclick="VASPAN_PLOTS.hideContextMenu(); VASPAN_PLOTS.copyPlotDataTSV('${safeId}')">📊 Copy Numerical Data (TSV — Origin/Excel)</button>
      <div class="vp-ctx-sep"></div>
      <button type="button" class="vp-ctx-btn" onclick="VASPAN_PLOTS.hideContextMenu(); VASPAN_PLOTS.exportCanvasPNG('${safeId}', '${safeFile}.png')">💾 Save High-Res PNG (${dpi} DPI)</button>
      <button type="button" class="vp-ctx-btn" onclick="VASPAN_PLOTS.hideContextMenu(); VASPAN_PLOTS.exportCanvasSVG('${safeId}', '${safeFile}.svg')">📐 Save Vector SVG</button>
      <button type="button" class="vp-ctx-btn" onclick="VASPAN_PLOTS.hideContextMenu(); VASPAN_PLOTS.exportPlotCSV('${safeId}', '${safeFile}.csv')">📄 Export Data CSV</button>
      <div class="vp-ctx-sep"></div>
      <button type="button" class="vp-ctx-btn" onclick="VASPAN_PLOTS.hideContextMenu(); VASPAN_PLOTS.zoomByFactor('${safeId}', 0.72)">🔍 Zoom In (+35%)</button>
      <button type="button" class="vp-ctx-btn" onclick="VASPAN_PLOTS.hideContextMenu(); VASPAN_PLOTS.zoomByFactor('${safeId}', 1.38)">🔎 Zoom Out (−35%)</button>
      <button type="button" class="vp-ctx-btn" onclick="VASPAN_PLOTS.hideContextMenu(); VASPAN_PLOTS.resetZoom('${safeId}')">↺ Reset Zoom${isZoomed ? " (Active)" : " (100%)"}</button>
      <div class="vp-ctx-sep"></div>
      <button type="button" class="vp-ctx-btn" onclick="VASPAN_PLOTS.hideContextMenu(); VASPAN_PLOTS.toggleLegend('${safeId}')">🏷️ ${legOn ? "Hide Plot Legend" : "Show Plot Legend"}</button>
      <button type="button" class="vp-ctx-btn" onclick="VASPAN_PLOTS.hideContextMenu(); if(window.VASPAN_APP) VASPAN_APP.togglePlotStyleBar(true)">🎨 Plot Format &amp; DPI Quality...</button>
    `;

    _activeCtxMenu.style.display = "block";
    const mw = _activeCtxMenu.offsetWidth || 275;
    const mh = _activeCtxMenu.offsetHeight || 290;
    _activeCtxMenu.style.left = `${Math.min(window.innerWidth - mw - 10, Math.max(8, clientX))}px`;
    _activeCtxMenu.style.top = `${Math.min(window.innerHeight - mh - 10, Math.max(8, clientY))}px`;
  }

  function attachInteractiveControls(canvasId) {
    const cv = document.getElementById(canvasId);
    if (!cv || cv.dataset.vpInteractBound) return;
    cv.dataset.vpInteractBound = "1";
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
      cv.style.cursor = "crosshair";
      drag = null;
    };

    // Right-click Context Menu (Copy HD / Copy TSV / Save / Zoom / Legend)
    cv.addEventListener("contextmenu", ev => {
      ev.preventDefault();
      showContextMenu(canvasId, ev.clientX, ev.clientY);
    });

    // Suppress middle-click browser autoscroll
    cv.addEventListener("auxclick", ev => {
      if (ev.button === 1) ev.preventDefault();
    });

    // 1. Ctrl + Mouse Wheel: silky cursor-anchored zoom (exact CastAn behavior — doesn't hijack normal page scroll!)
    cv.addEventListener("wheel", ev => {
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

    // 2. Mousedown: Left-drag = Box-Zoom, Middle-drag OR Shift+Left-drag = Pan!
    cv.addEventListener("mousedown", ev => {
      const vb = VIEW_BOUNDS.get(canvasId);
      if (!vb || vb.disableZoom) return;
      if (ev.button !== 0 && ev.button !== 1) return;
      if (ev.button === 0 && (ev.ctrlKey || ev.altKey || ev.metaKey)) return;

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
          boxLeft: rect.left + vb.padL,
          boxTop: rect.top + vb.padT,
          boxW: vb.plotW,
          boxH: vb.plotH,
          xMin: vb.xMin, xMax: vb.xMax, yMin: vb.yMin, yMax: vb.yMax
        };
      }
    });

    // Hover live coordinate readout inside canvas
    cv.addEventListener("mousemove", ev => {
      if (drag) return;
      const vb = VIEW_BOUNDS.get(canvasId);
      if (!vb || vb.disableZoom) return;
      const rect = cv.getBoundingClientRect();
      const mx = ev.clientX - rect.left;
      const my = ev.clientY - rect.top;
      if (mx >= vb.padL && mx <= vb.padL + vb.plotW && my >= vb.padT && my <= vb.padT + vb.plotH) {
        const fx = (mx - vb.padL) / Math.max(1, vb.plotW);
        const fy = 1 - (my - vb.padT) / Math.max(1, vb.plotH);
        const xv = vb.xMin + fx * (vb.xMax - vb.xMin);
        const yv = vb.yMin + fy * (vb.yMax - vb.yMin);
        HOVER_STATE.set(canvasId, { x: xv, y: yv, px: mx, py: my });
        const readEl = document.getElementById(`${canvasId}-coord-readout`);
        if (readEl) readEl.textContent = `x: ${_fmtCoord(xv)}  y: ${_fmtCoord(yv)}`;
      } else {
        HOVER_STATE.delete(canvasId);
        const readEl = document.getElementById(`${canvasId}-coord-readout`);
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
        badgeEl.style.left = `${Math.max(8, Math.min(window.innerWidth - 260, right + 8))}px`;
        badgeEl.style.top = `${Math.max(8, top - 26)}px`;
      }
    });

    window.addEventListener("mouseup", () => {
      if (!drag) return;
      if (drag.mode === "box" && drag.active) {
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
    const vb = VIEW_BOUNDS.get(canvasId);
    if (!vb) return false;
    const wasZoomed = !!vb.userZoomed;
    vb.userZoomed = false;
    vb.xMin = vb.baseXMin; vb.xMax = vb.baseXMax;
    vb.yMin = vb.baseYMin; vb.yMax = vb.baseYMax;
    redrawCanvas(canvasId);
    return wasZoomed;
  }

  function resetZoomMany(canvasIds) {
    let any = false;
    (canvasIds || []).forEach(id => { if (resetZoom(id)) any = true; });
    if (any) _toast("↺ Reset chart zoom to 100%.", "info");
  }

  function niceTicks(minV, maxV, count = 6) {
    const span = maxV - minV;
    if (!Number.isFinite(span) || span <= 1e-12) return [minV];
    const raw = span / Math.max(2, count);
    const mag = Math.pow(10, Math.floor(Math.log10(raw)));
    const norm = raw / mag;
    const step = norm < 1.5 ? mag : (norm < 3 ? 2 * mag : (norm < 7 ? 5 * mag : 10 * mag));
    const start = Math.ceil(minV / step - 1e-9) * step;
    const ticks = [];
    for (let v = start; v <= maxV + step * 1e-6; v += step) {
      ticks.push(Math.abs(v) < step * 1e-9 ? 0 : v);
    }
    return ticks;
  }

  function fmtTick(v) {
    if (Math.abs(v) < 1e-9) return "0";
    if (Math.abs(v) >= 1e4 || Math.abs(v) < 1e-2) return v.toExponential(1);
    return Number(v.toFixed(3)).toString();
  }

  // ---------- Crisp Scientific 2D XY Plot Primitive ----------
  function drawXYPlot(canvasId, cfg) {
    attachInteractiveControls(canvasId);
    const cleanFile = (cfg.filename || cfg.title || canvasId).replace(/[^A-Za-z0-9_-]+/g, "_");
    PLOT_META.set(canvasId, { title: cfg.title || canvasId, filename: cleanFile });
    if (cfg.exportData) EXPORT_DATA.set(canvasId, cfg.exportData);

    const drawFn = (ctx, w, h, dpr, isExport) => {
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, w, h);

      const padL = cfg.padL ?? 72, padR = cfg.padR ?? 22, padT = cfg.padT ?? (cfg.title ? 34 : 18), padB = cfg.padB ?? 46;
      const plotW = Math.max(80, w - padL - padR);
      const plotH = Math.max(80, h - padT - padB);

      let vb = VIEW_BOUNDS.get(canvasId);
      const baseXMin = cfg.xMin, baseXMax = cfg.xMax, baseYMin = cfg.yMin, baseYMax = cfg.yMax;
      if (!vb || !vb.userZoomed || vb.baseXMin !== baseXMin || vb.baseXMax !== baseXMax || vb.baseYMin !== baseYMin || vb.baseYMax !== baseYMax) {
        vb = { xMin: baseXMin, xMax: baseXMax, yMin: baseYMin, yMax: baseYMax, baseXMin, baseXMax, baseYMin, baseYMax, padL, padT, plotW, plotH, userZoomed: false, disableZoom: !!cfg.disableZoom };
        VIEW_BOUNDS.set(canvasId, vb);
      } else {
        vb.padL = padL; vb.padT = padT; vb.plotW = plotW; vb.plotH = plotH;
      }

      const xToPx = x => padL + ((x - vb.xMin) / Math.max(1e-12, vb.xMax - vb.xMin)) * plotW;
      const yToPx = y => padT + plotH - ((y - vb.yMin) / Math.max(1e-12, vb.yMax - vb.yMin)) * plotH;

      const xTicks = cfg.customXTicks ? cfg.customXTicks : niceTicks(vb.xMin, vb.xMax, 6).map(v => ({ x: v, label: fmtTick(v) }));
      const yTicks = niceTicks(vb.yMin, vb.yMax, 6);

      if (PLOT_STYLE.grid !== "off") {
        ctx.save();
        ctx.strokeStyle = PLOT_STYLE.grid === "normal" ? "#cbd5e1" : "#e2e8f0";
        ctx.lineWidth = 0.85;
        ctx.setLineDash(PLOT_STYLE.grid === "subtle" ? [3, 3] : []);
        xTicks.forEach(t => {
          const px = xToPx(t.x);
          if (px >= padL && px <= padL + plotW) { ctx.beginPath(); ctx.moveTo(px, padT); ctx.lineTo(px, padT + plotH); ctx.stroke(); }
        });
        yTicks.forEach(yv => {
          const py = yToPx(yv);
          if (py >= padT && py <= padT + plotH) { ctx.beginPath(); ctx.moveTo(padL, py); ctx.lineTo(padL + plotW, py); ctx.stroke(); }
        });
        ctx.restore();
      }

      // Clipped Data Region
      ctx.save();
      ctx.beginPath();
      ctx.rect(padL, padT, plotW, plotH);
      ctx.clip();

      if (cfg.vLines) {
        cfg.vLines.forEach(vl => {
          const px = xToPx(vl.x);
          ctx.beginPath(); ctx.moveTo(px, padT); ctx.lineTo(px, padT + plotH);
          ctx.strokeStyle = vl.color || "#94a3b8";
          ctx.lineWidth = vl.lw || 1.0;
          ctx.setLineDash(vl.dash || []);
          ctx.stroke(); ctx.setLineDash([]);
        });
      }
      if (cfg.hLines) {
        cfg.hLines.forEach(hl => {
          const py = yToPx(hl.y);
          ctx.beginPath(); ctx.moveTo(padL, py); ctx.lineTo(padL + plotW, py);
          ctx.strokeStyle = hl.color || "#64748b";
          ctx.lineWidth = hl.lw || 1.1;
          ctx.setLineDash(hl.dash || [5, 4]);
          ctx.stroke(); ctx.setLineDash([]);
          if (hl.label) {
            ctx.fillStyle = hl.color || "#475569";
            ctx.font = `700 ${Math.max(9.5, PLOT_STYLE.legendSize - 0.5)}px ${PLOT_STYLE.font}`;
            ctx.textAlign = "left";
            ctx.fillText(hl.label, padL + 6, py + (hl.dy ?? -4));
          }
        });
      }

      if (cfg.shadedRects) {
        cfg.shadedRects.forEach(r => {
          const y1 = yToPx(r.y2), y2 = yToPx(r.y1);
          ctx.fillStyle = r.fill || "rgba(245,158,11,0.10)";
          ctx.fillRect(padL, Math.min(y1, y2), plotW, Math.abs(y2 - y1));
        });
      }

      // Optional bar chart mode (e.g., Bader charge transfer per atom)
      if (cfg.bars) {
        const b = cfg.bars;
        const barW = Math.max(8, Math.min(34, (plotW / Math.max(1, b.x.length)) * 0.55));
        const y0 = yToPx(0);
        b.x.forEach((xv, i) => {
          const px = xToPx(xv);
          const py = yToPx(b.y[i]);
          ctx.fillStyle = b.y[i] >= 0 ? (b.posColor || "#dc2626") : (b.negColor || "#1d4ed8");
          ctx.fillRect(px - barW / 2, Math.min(py, y0), barW, Math.abs(py - y0));
        });
      }

      (cfg.series || []).forEach((s, sIdx) => {
        const col = s.color || PALETTE[sIdx % PALETTE.length];
        const xs = s.x || [], ys = s.y || [];
        if (!xs.length || !ys.length) return;

        if (s.fillZero) {
          ctx.beginPath();
          const y0 = yToPx(0);
          ctx.moveTo(xToPx(xs[0]), y0);
          for (let i = 0; i < xs.length; i++) ctx.lineTo(xToPx(xs[i]), yToPx(ys[i]));
          ctx.lineTo(xToPx(xs[xs.length - 1]), y0);
          ctx.closePath();
          ctx.fillStyle = s.fillColor || (col + "24");
          ctx.fill();
        }

        if (s.fatWeights && s.fatWeights.length === xs.length) {
          ctx.fillStyle = col + "66";
          for (let i = 0; i < xs.length; i++) {
            const wgt = s.fatWeights[i];
            if (wgt < 0.04) continue;
            ctx.beginPath();
            ctx.arc(xToPx(xs[i]), yToPx(ys[i]), Math.max(1.5, Math.min(6.5, wgt * 6.0)), 0, Math.PI * 2);
            ctx.fill();
          }
        }

        if (!s.scatterOnly) {
          ctx.beginPath();
          for (let i = 0; i < xs.length; i++) {
            const px = xToPx(xs[i]), py = yToPx(ys[i]);
            if (i === 0 || (s.breakOnRepeat && i > 0 && xs[i] === xs[i - 1])) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.strokeStyle = col;
          ctx.lineWidth = s.lw || PLOT_STYLE.lineW;
          ctx.setLineDash(s.dash || []);
          ctx.stroke();
          ctx.setLineDash([]);
        }

        if (s.markers) {
          ctx.fillStyle = col;
          for (let i = 0; i < xs.length; i++) {
            ctx.beginPath();
            ctx.arc(xToPx(xs[i]), yToPx(ys[i]), s.markerR || 3.4, 0, Math.PI * 2);
            ctx.fill();
            if (s.markerRing) { ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 1.2; ctx.stroke(); }
          }
        }
      });

      if (cfg.annotations) {
        cfg.annotations.forEach(a => {
          const px = xToPx(a.x), py = yToPx(a.y);
          ctx.beginPath(); ctx.arc(px, py, 4.5, 0, Math.PI * 2);
          ctx.fillStyle = a.color || "#dc2626"; ctx.fill();
          ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 1.5; ctx.stroke();
          if (a.text) {
            ctx.font = `700 ${PLOT_STYLE.legendSize}px ${PLOT_STYLE.font}`;
            ctx.fillStyle = a.color || "#dc2626";
            const alignRight = a.align === "right" || (!a.align && px > padL + plotW * 0.7);
            ctx.textAlign = alignRight ? "right" : "left";
            ctx.fillText(a.text, px + (alignRight ? -8 : 8), py + (a.dy || -8));
          }
        });
      }
      ctx.restore();

      // Box frame & ticks
      ctx.strokeStyle = PLOT_STYLE.ink;
      ctx.lineWidth = PLOT_STYLE.borderW;
      ctx.strokeRect(padL, padT, plotW, plotH);

      const tLen = PLOT_STYLE.tickDir === "none" ? 0 : 5;
      const tDir = PLOT_STYLE.tickDir === "out" ? 1 : -1;
      const wgt = PLOT_STYLE.boldAxes ? "700" : "400";

      ctx.fillStyle = PLOT_STYLE.ink;
      ctx.font = `${wgt} ${PLOT_STYLE.tickSize}px ${PLOT_STYLE.font}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      xTicks.forEach(t => {
        const px = xToPx(t.x);
        if (px < padL - 1 || px > padL + plotW + 1) return;
        if (tLen) {
          ctx.beginPath();
          ctx.moveTo(px, padT + plotH); ctx.lineTo(px, padT + plotH + tDir * tLen);
          ctx.moveTo(px, padT); ctx.lineTo(px, padT - tDir * tLen);
          ctx.stroke();
        }
        ctx.fillText(t.label, px, padT + plotH + 7);
      });

      ctx.textAlign = "right";
      ctx.textBaseline = "middle";
      yTicks.forEach(yv => {
        const py = yToPx(yv);
        if (py < padT - 1 || py > padT + plotH + 1) return;
        if (tLen) {
          ctx.beginPath();
          ctx.moveTo(padL, py); ctx.lineTo(padL - tDir * tLen, py);
          ctx.moveTo(padL + plotW, py); ctx.lineTo(padL + plotW + tDir * tLen, py);
          ctx.stroke();
        }
        ctx.fillText(fmtTick(yv), padL - 8, py);
      });

      ctx.font = `${wgt} ${PLOT_STYLE.axisSize}px ${PLOT_STYLE.font}`;
      ctx.textAlign = "center"; ctx.textBaseline = "bottom";
      if (cfg.xLabel) ctx.fillText(cfg.xLabel, padL + plotW * 0.5, h - 5);

      if (cfg.yLabel) {
        ctx.save(); ctx.translate(16, padT + plotH * 0.5); ctx.rotate(-Math.PI / 2);
        ctx.textAlign = "center"; ctx.textBaseline = "top";
        ctx.fillText(cfg.yLabel, 0, 0);
        ctx.restore();
      }

      if (cfg.title) {
        ctx.font = `700 ${PLOT_STYLE.titleSize}px ${PLOT_STYLE.font}`;
        ctx.textAlign = "center"; ctx.textBaseline = "top";
        ctx.fillText(cfg.title, padL + plotW * 0.5, 8);
      }

      const legendItems = (cfg.legend || (cfg.series || []).filter(s => s.label).map((s, i) => ({
        label: s.label, color: s.color || PALETTE[i % PALETTE.length], dash: s.dash
      })));
      if (isLegendVisible(canvasId) && legendItems.length) {
        ctx.font = `${PLOT_STYLE.legendSize}px ${PLOT_STYLE.font}`;
        const rowH = Math.max(15, PLOT_STYLE.legendSize + 5);
        const maxTw = Math.max(...legendItems.map(it => ctx.measureText(it.label).width));
        const boxW = maxTw + 36;
        const boxH = legendItems.length * rowH + 10;
        const lx = padL + plotW - boxW - 8;
        const ly = padT + 8;
        ctx.fillStyle = "rgba(255,255,255,0.92)";
        ctx.strokeStyle = "#cbd5e1"; ctx.lineWidth = 1;
        ctx.fillRect(lx, ly, boxW, boxH);
        ctx.strokeRect(lx, ly, boxW, boxH);
        legendItems.forEach((it, idx) => {
          const yMid = ly + 5 + idx * rowH + rowH * 0.5;
          ctx.beginPath(); ctx.moveTo(lx + 8, yMid); ctx.lineTo(lx + 24, yMid);
          ctx.strokeStyle = it.color; ctx.lineWidth = 2.2;
          ctx.setLineDash(it.dash || []); ctx.stroke(); ctx.setLineDash([]);
          ctx.fillStyle = PLOT_STYLE.ink;
          ctx.textAlign = "left"; ctx.textBaseline = "middle";
          ctx.fillText(it.label, lx + 29, yMid);
        });
      }

      // Subtle Zoomed indicator inside screen view only (excluded from HD exports!)
      if (!isExport && vb.userZoomed) {
        ctx.fillStyle = "rgba(154,52,18,0.88)";
        ctx.font = "700 10px Inter, sans-serif";
        ctx.textAlign = "left"; ctx.textBaseline = "top";
        ctx.fillText("🔍 Zoomed (Dbl-Click Reset)", padL + 6, padT + 5);
      }

      ctx.restore();
    };

    RENDERERS.set(canvasId, drawFn);
    redrawCanvas(canvasId);
  }

  // ---------- Interactive Zoomable 2D Heatmap (CHGCAR Δρ / ELFCAR / Elastic Cij) ----------
  function drawHeatmap2D(canvasId, cfg) {
    attachInteractiveControls(canvasId);
    const cleanFile = (cfg.filename || cfg.title || canvasId).replace(/[^A-Za-z0-9_-]+/g, "_");
    PLOT_META.set(canvasId, { title: cfg.title || canvasId, filename: cleanFile });
    if (cfg.exportData) EXPORT_DATA.set(canvasId, cfg.exportData);

    const drawFn = (ctx, w, h, dpr, isExport) => {
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, w, h);

      const padL = 56, padR = 72, padT = 32, padB = 42;
      const plotW = Math.max(80, w - padL - padR);
      const plotH = Math.max(80, h - padT - padB);
      const { nx, ny, grid, vMin, vMax, title, xLabel, yLabel, unitLabel, labels6, palette = "diverging" } = cfg;

      const baseXMax = labels6 ? nx : (cfg.xMaxVal || 1);
      const baseYMax = labels6 ? ny : (cfg.yMaxVal || 1);
      let vb = VIEW_BOUNDS.get(canvasId);
      if (!vb || !vb.userZoomed || vb.baseXMax !== baseXMax || vb.baseYMax !== baseYMax || labels6) {
        vb = { xMin: 0, xMax: baseXMax, yMin: 0, yMax: baseYMax, baseXMin: 0, baseXMax, baseYMin: 0, baseYMax, padL, padT, plotW, plotH, userZoomed: false, disableZoom: !!labels6 };
        VIEW_BOUNDS.set(canvasId, vb);
      } else {
        vb.padL = padL; vb.padT = padT; vb.plotW = plotW; vb.plotH = plotH;
      }

      const colorMap = (t) => {
        if (palette === "elf") {
          // Classic VESTA ELF colormap: Dark Blue (0) -> Cyan (0.35) -> Green (0.5) -> Yellow (0.75) -> Red (1.0)
          const u = Math.max(0, Math.min(1, t));
          if (u < 0.25) { const f = u / 0.25; return `rgb(${Math.round(15 + 10 * f)},${Math.round(35 + 115 * f)},${Math.round(130 + 100 * f)})`; }
          if (u < 0.5)  { const f = (u - 0.25) / 0.25; return `rgb(${Math.round(25 + 25 * f)},${Math.round(150 + 60 * f)},${Math.round(230 - 110 * f)})`; }
          if (u < 0.75) { const f = (u - 0.5) / 0.25; return `rgb(${Math.round(50 + 200 * f)},${Math.round(210 + 15 * f)},${Math.round(120 - 95 * f)})`; }
          const f = (u - 0.75) / 0.25; return `rgb(${Math.round(250 - 30 * f)},${Math.round(225 - 185 * f)},${Math.round(25 + 10 * f)})`;
        }
        const c = Math.max(-1, Math.min(1, t));
        if (c < 0) { const u = 1 + c; return `rgb(${Math.round(14 + 241 * u)},${Math.round(116 + 139 * u)},${Math.round(214 + 41 * u)})`; }
        const u = 1 - c; return `rgb(${Math.round(217 + 38 * u)},${Math.round(83 + 172 * u)},${Math.round(15 + 240 * u)})`;
      };

      const vAbs = Math.max(Math.abs(vMin), Math.abs(vMax), 1e-6);

      ctx.save();
      ctx.beginPath();
      ctx.rect(padL, padT, plotW, plotH);
      ctx.clip();

      const dxCell = baseXMax / Math.max(1, nx);
      const dyCell = baseYMax / Math.max(1, ny);
      const xToPx = x => padL + ((x - vb.xMin) / Math.max(1e-12, vb.xMax - vb.xMin)) * plotW;
      const yToPx = y => padT + plotH - ((y - vb.yMin) / Math.max(1e-12, vb.yMax - vb.yMin)) * plotH;

      for (let iy = 0; iy < ny; iy++) {
        for (let ix = 0; ix < nx; ix++) {
          const v = grid[iy * nx + ix];
          const t = palette === "elf" ? ((v - vMin) / Math.max(1e-6, vMax - vMin)) : (labels6 ? (v / Math.max(1, vMax)) : (v / vAbs));
          ctx.fillStyle = colorMap(t);
          if (labels6) {
            const cw = plotW / nx, ch = plotH / ny;
            const px = padL + ix * cw, py = padT + iy * ch;
            ctx.fillRect(px, py, cw + 0.6, ch + 0.6);
            ctx.fillStyle = Math.abs(t) > 0.55 ? "#ffffff" : "#0f172a";
            ctx.font = `700 10.5px ${PLOT_STYLE.font}`;
            ctx.textAlign = "center"; ctx.textBaseline = "middle";
            ctx.fillText(v.toFixed(1), px + cw * 0.5, py + ch * 0.5);
          } else {
            const x0 = xToPx(ix * dxCell), x1 = xToPx((ix + 1) * dxCell);
            const y0 = yToPx((iy + 1) * dyCell), y1 = yToPx(iy * dyCell);
            if (x1 < padL || x0 > padL + plotW || y1 < padT || y0 > padT + plotH) continue;
            ctx.fillRect(x0, y0, (x1 - x0) + 0.7, (y1 - y0) + 0.7);
          }
        }
      }
      ctx.restore();

      ctx.strokeStyle = PLOT_STYLE.ink;
      ctx.lineWidth = PLOT_STYLE.borderW;
      ctx.strokeRect(padL, padT, plotW, plotH);

      // Fixed-width Colorbar
      const cbX = padL + plotW + 14, cbW = 14;
      for (let py = 0; py < plotH; py++) {
        const frac = 1 - py / plotH;
        const t = (labels6 || palette === "elf") ? frac : (frac * 2 - 1);
        ctx.fillStyle = colorMap(t);
        ctx.fillRect(cbX, padT + py, cbW, 1.5);
      }
      ctx.strokeStyle = PLOT_STYLE.ink; ctx.lineWidth = 1;
      ctx.strokeRect(cbX, padT, cbW, plotH);

      ctx.fillStyle = PLOT_STYLE.ink;
      ctx.font = `${PLOT_STYLE.tickSize - 1}px ${PLOT_STYLE.font}`;
      ctx.textAlign = "left"; ctx.textBaseline = "middle";
      if (palette === "elf") {
        ctx.fillText("1.0", cbX + cbW + 5, padT + 4);
        ctx.fillText("0.5", cbX + cbW + 5, padT + plotH * 0.5);
        ctx.fillText("0.0", cbX + cbW + 5, padT + plotH - 4);
      } else {
        ctx.fillText(labels6 ? vMax.toFixed(0) : `+${vAbs.toFixed(3)}`, cbX + cbW + 5, padT + 4);
        ctx.fillText("0", cbX + cbW + 5, padT + plotH * (labels6 ? 0.98 : 0.5));
        if (!labels6) ctx.fillText(`-${vAbs.toFixed(3)}`, cbX + cbW + 5, padT + plotH - 4);
      }
      if (unitLabel) {
        ctx.font = `700 10px ${PLOT_STYLE.font}`; ctx.textAlign = "center";
        ctx.fillText(unitLabel, cbX + cbW * 0.5, padT - 10);
      }

      ctx.font = `${PLOT_STYLE.boldAxes ? "700" : "400"} ${PLOT_STYLE.tickSize}px ${PLOT_STYLE.font}`;
      if (labels6) {
        const cw = plotW / 6, ch = plotH / 6;
        labels6.forEach((lbl, i) => {
          ctx.textAlign = "center"; ctx.textBaseline = "top"; ctx.fillText(lbl, padL + (i + 0.5) * cw, padT + plotH + 6);
          ctx.textAlign = "right"; ctx.textBaseline = "middle"; ctx.fillText(lbl, padL - 7, padT + (i + 0.5) * ch);
        });
      } else {
        niceTicks(vb.xMin, vb.xMax, 5).forEach(v => {
          const px = xToPx(v);
          if (px >= padL - 1 && px <= padL + plotW + 1) {
            ctx.textAlign = "center"; ctx.textBaseline = "top"; ctx.fillText(v.toFixed(1), px, padT + plotH + 6);
          }
        });
        niceTicks(vb.yMin, vb.yMax, 5).forEach(v => {
          const py = yToPx(v);
          if (py >= padT - 1 && py <= padT + plotH + 1) {
            ctx.textAlign = "right"; ctx.textBaseline = "middle"; ctx.fillText(v.toFixed(1), padL - 7, py);
          }
        });
      }

      if (title) {
        ctx.font = `700 ${PLOT_STYLE.titleSize}px ${PLOT_STYLE.font}`;
        ctx.textAlign = "center"; ctx.textBaseline = "top"; ctx.fillText(title, padL + plotW * 0.5, 8);
      }
      ctx.font = `${PLOT_STYLE.boldAxes ? "700" : "400"} ${PLOT_STYLE.axisSize}px ${PLOT_STYLE.font}`;
      if (xLabel) { ctx.textAlign = "center"; ctx.textBaseline = "bottom"; ctx.fillText(xLabel, padL + plotW * 0.5, h - 4); }
      if (yLabel) {
        ctx.save(); ctx.translate(15, padT + plotH * 0.5); ctx.rotate(-Math.PI / 2);
        ctx.textAlign = "center"; ctx.textBaseline = "top"; ctx.fillText(yLabel, 0, 0); ctx.restore();
      }
      if (!isExport && vb.userZoomed) {
        ctx.fillStyle = "rgba(154,52,18,0.88)";
        ctx.font = "700 10px Inter, sans-serif";
        ctx.textAlign = "left"; ctx.textBaseline = "top";
        ctx.fillText("🔍 Zoomed (Dbl-Click Reset)", padL + 6, padT + 5);
      }
      ctx.restore();
    };
    RENDERERS.set(canvasId, drawFn);
    redrawCanvas(canvasId);
  }

  // ---------- High-DPI Copy HD, Copy Pair HD, Copy Data TSV (Origin/Excel), PNG, SVG & CSV ----------
  async function copyCanvasHD(canvasId, label = "VaspAn Figure") {
    const fn = RENDERERS.get(canvasId);
    const cv = document.getElementById(canvasId);
    if (!fn || !cv) return false;
    const rect = cv.getBoundingClientRect();
    const w = Math.max(640, Math.round(rect.width || 720));
    const h = Math.max(360, Math.round(rect.height || 400));
    const scale = Math.max(2, Math.min(6, Number(PLOT_STYLE.dpiScale) || 4));
    const off = document.createElement("canvas");
    off.width = w * scale; off.height = h * scale;
    fn(off.getContext("2d"), w, h, scale, true);
    return new Promise(resolve => {
      off.toBlob(async blob => {
        if (!blob) return resolve(false);
        try {
          if (navigator.clipboard && typeof ClipboardItem !== "undefined") {
            await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
            _toast(`📋 Copied ${label} (${scale * 100} DPI PNG) to clipboard!`, "success");
            return resolve(true);
          }
        } catch (_) {}
        downloadBlob(blob, `${label.replace(/[^A-Za-z0-9_-]/g, "_")}.png`);
        _toast(`💾 Saved ${label} PNG (clipboard permission unavailable).`, "info");
        resolve(true);
      }, "image/png");
    });
  }

  async function copyCanvasPairHD(canvasIds, label = "VaspAn Combined Figure") {
    const valid = (canvasIds || []).filter(id => RENDERERS.has(id) && document.getElementById(id));
    if (!valid.length) return false;
    if (valid.length === 1) return copyCanvasHD(valid[0], label);
    const scale = Math.max(2, Math.min(6, Number(PLOT_STYLE.dpiScale) || 4));
    const gap = 16;
    const dims = valid.map(id => {
      const r = document.getElementById(id).getBoundingClientRect();
      return { id, w: Math.max(460, Math.round(r.width || 560)), h: Math.max(340, Math.round(r.height || 380)) };
    });
    const cols = valid.length >= 4 ? 2 : valid.length;
    const rows = Math.ceil(valid.length / cols);
    const cellW = Math.max(...dims.map(d => d.w));
    const cellH = Math.max(...dims.map(d => d.h));
    const totalW = cols * cellW + (cols - 1) * gap;
    const totalH = rows * cellH + (rows - 1) * gap;
    const off = document.createElement("canvas");
    off.width = totalW * scale; off.height = totalH * scale;
    const octx = off.getContext("2d");
    octx.fillStyle = "#ffffff";
    octx.fillRect(0, 0, off.width, off.height);

    dims.forEach((d, idx) => {
      const c = idx % cols, r = Math.floor(idx / cols);
      const sub = document.createElement("canvas");
      sub.width = cellW * scale; sub.height = cellH * scale;
      RENDERERS.get(d.id)(sub.getContext("2d"), cellW, cellH, scale, true);
      octx.drawImage(sub, c * (cellW + gap) * scale, r * (cellH + gap) * scale);
    });

    return new Promise(resolve => {
      off.toBlob(async blob => {
        if (!blob) return resolve(false);
        try {
          if (navigator.clipboard && typeof ClipboardItem !== "undefined") {
            await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
            _toast(`📋 Copied Combined ${label} (${scale * 100} DPI) to clipboard!`, "success");
            return resolve(true);
          }
        } catch (_) {}
        downloadBlob(blob, `${label.replace(/[^A-Za-z0-9_-]/g, "_")}.png`);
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

  function exportCanvasPNG(canvasId, filename = "VaspAn_Figure.png") {
    const fn = RENDERERS.get(canvasId);
    const cv = document.getElementById(canvasId);
    if (!fn || !cv) return;
    const rect = cv.getBoundingClientRect();
    const w = Math.max(720, Math.round(rect.width || 760));
    const h = Math.max(400, Math.round(rect.height || 420));
    const scale = Math.max(3, Math.min(6, Number(PLOT_STYLE.dpiScale) || 4));
    const off = document.createElement("canvas");
    off.width = w * scale; off.height = h * scale;
    fn(off.getContext("2d"), w, h, scale, true);
    off.toBlob(blob => { if (blob) downloadBlob(blob, filename); }, "image/png");
  }

  function exportCanvasSVG(canvasId, filename = "VaspAn_Figure.svg") {
    const cv = document.getElementById(canvasId);
    if (!cv) return;
    const dataUrl = cv.toDataURL("image/png");
    const w = cv.clientWidth || 720, h = cv.clientHeight || 400;
    const svg = `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">\n  <rect width="100%" height="100%" fill="#ffffff"/>\n  <image href="${dataUrl}" width="${w}" height="${h}"/>\n</svg>`;
    downloadBlob(new Blob([svg], { type: "image/svg+xml" }), filename);
  }

  function exportPlotCSV(canvasId, filename = "VaspAn_Data.csv") {
    const exp = EXPORT_DATA.get(canvasId);
    if (!exp || !exp.rows || !exp.rows.length) {
      _toast("No numeric table bound to this chart yet.", "warning");
      return;
    }
    const lines = [exp.headers.join(",")];
    exp.rows.forEach(r => lines.push(r.map(v => (typeof v === "number" ? v.toFixed(6) : String(v ?? ""))).join(",")));
    downloadBlob(new Blob([lines.join("\n") + "\n"], { type: "text/csv" }), filename);
  }

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  global.VASPAN_PLOTS = {
    PLOT_STYLE,
    PRESETS,
    PALETTE,
    VIEW_BOUNDS,
    EXPORT_DATA,
    isLegendVisible,
    toggleLegend,
    applyPreset,
    redrawCanvas,
    redrawAll,
    zoomByFactor,
    resetZoom,
    resetZoomMany,
    showContextMenu,
    hideContextMenu,
    drawXYPlot,
    drawHeatmap2D,
    copyCanvasHD,
    copyCanvasPairHD,
    copyPlotDataTSV,
    exportCanvasPNG,
    exportCanvasSVG,
    exportPlotCSV,
    downloadBlob
  };
})(typeof window !== "undefined" ? window : globalThis);
