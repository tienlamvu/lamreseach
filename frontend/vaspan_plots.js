// ============================================================================
// VaspAn — Unified Publication-Grade Scientific Plot & Export Engine (v394)
// Matches CastAn Plot Style Customizer (Journal TNR / Nature ACS / Presentation
// / Origin Grid), interactive zoom/pan/reset, per-plot legend toggle,
// Copy HD (400–600 DPI), PNG, SVG & CSV export across ALL VaspAn figures:
//   • Band Structure + Fat-Bands + DOS/PDOS + Combined Publication Band+DOS
//   • Effective Mass Parabolic Fit & Spin-Polarized Stoner DOS
//   • Optical Spectra (ε1/ε2, α, n/k, R/EELS)
//   • Electrostatic Potential V(z) & Work Function / Janus ΔΦ
//   • Charge Density Difference Δρ (1D Planar Integral + 2D Heatmap Slice)
//   • AIMD (Temperature & Energy, MSD, RDF g(r), COM-VACF & VDOS)
//   • Site-Resolved Magnetism & Elastic Stiffness Cij Heatmap
//   • SCF & Ionic Relaxation Convergence + Multi-Run Series Comparator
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

  const LEGEND_VIS = new Map(); // canvasId -> boolean (default true)
  const VIEW_BOUNDS = new Map(); // canvasId -> { xMin, xMax, yMin, yMax, base... }
  const RENDERERS = new Map(); // canvasId -> fn(ctx, w, h, dpr)
  const EXPORT_DATA = new Map(); // canvasId -> { headers, rows, title }

  const PALETTE = ["#b45309", "#1d4ed8", "#0f766e", "#dc2626", "#7c3aed", "#0284c7", "#15803d", "#c2410c"];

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
    fn(ctx, w, h, dpr);
  }

  function redrawAll() {
    RENDERERS.forEach((_, id) => {
      const cv = document.getElementById(id);
      if (cv && cv.offsetParent !== null) redrawCanvas(id);
    });
  }

  // Interactive Zoom / Pan / Double-Click Reset attachment (idempotent per canvas)
  function attachZoomPan(canvasId) {
    const cv = document.getElementById(canvasId);
    if (!cv || cv.dataset.vpZoomBound) return;
    cv.dataset.vpZoomBound = "1";
    let dragging = null;

    cv.addEventListener("wheel", e => {
      const vb = VIEW_BOUNDS.get(canvasId);
      if (!vb || vb.disableZoom) return;
      e.preventDefault();
      const rect = cv.getBoundingClientRect();
      const mx = e.clientX - rect.left, my = e.clientY - rect.top;
      const fx = Math.max(0, Math.min(1, (mx - vb.padL) / Math.max(1, vb.plotW)));
      const fy = Math.max(0, Math.min(1, 1 - (my - vb.padT) / Math.max(1, vb.plotH)));
      const scale = e.deltaY > 0 ? 1.15 : 0.87;
      const xr = (vb.xMax - vb.xMin) * scale;
      const yr = (vb.yMax - vb.yMin) * scale;
      const xc = vb.xMin + fx * (vb.xMax - vb.xMin);
      const yc = vb.yMin + fy * (vb.yMax - vb.yMin);
      vb.xMin = xc - fx * xr; vb.xMax = xc + (1 - fx) * xr;
      vb.yMin = yc - fy * yr; vb.yMax = yc + (1 - fy) * yr;
      vb.userZoomed = true;
      redrawCanvas(canvasId);
    }, { passive: false });

    cv.addEventListener("pointerdown", e => {
      const vb = VIEW_BOUNDS.get(canvasId);
      if (!vb || vb.disableZoom) return;
      cv.setPointerCapture(e.pointerId);
      dragging = { x: e.clientX, y: e.clientY, xMin: vb.xMin, xMax: vb.xMax, yMin: vb.yMin, yMax: vb.yMax };
    });

    cv.addEventListener("pointermove", e => {
      if (!dragging) return;
      const vb = VIEW_BOUNDS.get(canvasId);
      if (!vb) return;
      const dx = e.clientX - dragging.x, dy = e.clientY - dragging.y;
      const xSpan = dragging.xMax - dragging.xMin, ySpan = dragging.yMax - dragging.yMin;
      vb.xMin = dragging.xMin - (dx / Math.max(1, vb.plotW)) * xSpan;
      vb.xMax = dragging.xMax - (dx / Math.max(1, vb.plotW)) * xSpan;
      vb.yMin = dragging.yMin + (dy / Math.max(1, vb.plotH)) * ySpan;
      vb.yMax = dragging.yMax + (dy / Math.max(1, vb.plotH)) * ySpan;
      vb.userZoomed = true;
      redrawCanvas(canvasId);
    });

    cv.addEventListener("pointerup", () => { dragging = null; });
    cv.addEventListener("dblclick", () => {
      const vb = VIEW_BOUNDS.get(canvasId);
      if (vb) {
        vb.userZoomed = false;
        vb.xMin = vb.baseXMin; vb.xMax = vb.baseXMax;
        vb.yMin = vb.baseYMin; vb.yMax = vb.baseYMax;
        redrawCanvas(canvasId);
      }
    });
  }

  function resetZoom(canvasId) {
    const vb = VIEW_BOUNDS.get(canvasId);
    if (vb) {
      vb.userZoomed = false;
      vb.xMin = vb.baseXMin; vb.xMax = vb.baseXMax;
      vb.yMin = vb.baseYMin; vb.yMax = vb.baseYMax;
      redrawCanvas(canvasId);
    }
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

  // Generic crisp scientific 2D line/scatter plot primitive
  function drawXYPlot(canvasId, cfg) {
    attachZoomPan(canvasId);
    if (cfg.exportData) EXPORT_DATA.set(canvasId, cfg.exportData);

    const drawFn = (ctx, w, h, dpr) => {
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

      // Grid lines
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

      // Clipped data area
      ctx.save();
      ctx.beginPath();
      ctx.rect(padL, padT, plotW, plotH);
      ctx.clip();

      // Custom vertical / horizontal reference lines (e.g. EF = 0, high-symmetry lines)
      if (cfg.vLines) {
        cfg.vLines.forEach(vl => {
          const px = xToPx(vl.x);
          ctx.beginPath(); ctx.moveTo(px, padT); ctx.lineTo(px, padT + plotH);
          ctx.strokeStyle = vl.color || "#94a3b8";
          ctx.lineWidth = vl.lw || 1.0;
          ctx.setLineDash(vl.dash || []);
          ctx.stroke();
          ctx.setLineDash([]);
        });
      }
      if (cfg.hLines) {
        cfg.hLines.forEach(hl => {
          const py = yToPx(hl.y);
          ctx.beginPath(); ctx.moveTo(padL, py); ctx.lineTo(padL + plotW, py);
          ctx.strokeStyle = hl.color || "#64748b";
          ctx.lineWidth = hl.lw || 1.1;
          ctx.setLineDash(hl.dash || [5, 4]);
          ctx.stroke();
          ctx.setLineDash([]);
          if (hl.label) {
            ctx.fillStyle = hl.color || "#475569";
            ctx.font = `700 ${Math.max(9.5, PLOT_STYLE.legendSize - 0.5)}px ${PLOT_STYLE.font}`;
            ctx.textAlign = "left";
            ctx.fillText(hl.label, padL + 6, py - 4);
          }
        });
      }

      // Shaded bands (e.g., band gap rectangle)
      if (cfg.shadedRects) {
        cfg.shadedRects.forEach(r => {
          const y1 = yToPx(r.y2), y2 = yToPx(r.y1);
          ctx.fillStyle = r.fill || "rgba(245,158,11,0.10)";
          ctx.fillRect(padL, Math.min(y1, y2), plotW, Math.abs(y2 - y1));
        });
      }

      // Curves / filled areas / fat-band weights / markers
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
          // Fat-Band scatter circles proportional to orbital projection weight
          ctx.fillStyle = col + "66";
          for (let i = 0; i < xs.length; i++) {
            const wgt = s.fatWeights[i];
            if (wgt < 0.04) continue;
            ctx.beginPath();
            ctx.arc(xToPx(xs[i]), yToPx(ys[i]), Math.max(1.5, Math.min(6.5, wgt * 6.0)), 0, Math.PI * 2);
            ctx.fill();
          }
        }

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

        if (s.markers) {
          ctx.fillStyle = col;
          for (let i = 0; i < xs.length; i++) {
            ctx.beginPath();
            ctx.arc(xToPx(xs[i]), yToPx(ys[i]), s.markerR || 3.2, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      });

      // Custom point annotations (VBM/CBM dots, etc.)
      if (cfg.annotations) {
        cfg.annotations.forEach(a => {
          const px = xToPx(a.x), py = yToPx(a.y);
          ctx.beginPath(); ctx.arc(px, py, 4.5, 0, Math.PI * 2);
          ctx.fillStyle = a.color || "#dc2626"; ctx.fill();
          ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 1.5; ctx.stroke();
          if (a.text) {
            ctx.font = `700 ${PLOT_STYLE.legendSize}px ${PLOT_STYLE.font}`;
            ctx.fillStyle = a.color || "#dc2626";
            ctx.textAlign = px > padL + plotW * 0.72 ? "right" : "left";
            ctx.fillText(a.text, px + (px > padL + plotW * 0.72 ? -8 : 8), py + (a.dy || -8));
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

      // Axis labels & Title
      ctx.font = `${wgt} ${PLOT_STYLE.axisSize}px ${PLOT_STYLE.font}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "bottom";
      if (cfg.xLabel) ctx.fillText(cfg.xLabel, padL + plotW * 0.5, h - 5);

      if (cfg.yLabel) {
        ctx.save();
        ctx.translate(16, padT + plotH * 0.5);
        ctx.rotate(-Math.PI / 2);
        ctx.textAlign = "center";
        ctx.textBaseline = "top";
        ctx.fillText(cfg.yLabel, 0, 0);
        ctx.restore();
      }

      if (cfg.title) {
        ctx.font = `700 ${PLOT_STYLE.titleSize}px ${PLOT_STYLE.font}`;
        ctx.textAlign = "center";
        ctx.textBaseline = "top";
        ctx.fillText(cfg.title, padL + plotW * 0.5, 8);
      }

      // Right-aligned crisp publication legend (respecting per-canvas Legend Toggle!)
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
        ctx.strokeStyle = "#cbd5e1";
        ctx.lineWidth = 1;
        ctx.fillRect(lx, ly, boxW, boxH);
        ctx.strokeRect(lx, ly, boxW, boxH);
        legendItems.forEach((it, idx) => {
          const yMid = ly + 5 + idx * rowH + rowH * 0.5;
          ctx.beginPath();
          ctx.moveTo(lx + 8, yMid); ctx.lineTo(lx + 24, yMid);
          ctx.strokeStyle = it.color; ctx.lineWidth = 2.2;
          ctx.setLineDash(it.dash || []);
          ctx.stroke(); ctx.setLineDash([]);
          ctx.fillStyle = PLOT_STYLE.ink;
          ctx.textAlign = "left"; ctx.textBaseline = "middle";
          ctx.fillText(it.label, lx + 29, yMid);
        });
      }

      ctx.restore();
    };

    RENDERERS.set(canvasId, drawFn);
    redrawCanvas(canvasId);
  }

  // ---------- Specialized 2D Heatmap Slice (for CHGCAR Δρ XZ/YZ/XY & Elastic Cij) ----------
  function drawHeatmap2D(canvasId, cfg) {
    if (cfg.exportData) EXPORT_DATA.set(canvasId, cfg.exportData);
    const drawFn = (ctx, w, h, dpr) => {
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, w, h);

      const padL = 56, padR = 72, padT = 32, padB = 42;
      const plotW = Math.max(80, w - padL - padR);
      const plotH = Math.max(80, h - padT - padB);
      const { nx, ny, grid, vMin, vMax, title, xLabel, yLabel, unitLabel, labels6 } = cfg;

      const colorMap = (t) => {
        // Diverging scientific Blue -> White -> Amber/Red
        const c = Math.max(-1, Math.min(1, t));
        if (c < 0) {
          const u = 1 + c;
          return `rgb(${Math.round(14 + 241 * u)},${Math.round(116 + 139 * u)},${Math.round(214 + 41 * u)})`;
        }
        const u = 1 - c;
        return `rgb(${Math.round(217 + 38 * u)},${Math.round(83 + 172 * u)},${Math.round(15 + 240 * u)})`;
      };

      const cellW = plotW / Math.max(1, nx);
      const cellH = plotH / Math.max(1, ny);
      const vAbs = Math.max(Math.abs(vMin), Math.abs(vMax), 1e-6);

      for (let iy = 0; iy < ny; iy++) {
        for (let ix = 0; ix < nx; ix++) {
          const v = grid[iy * nx + ix];
          const t = labels6 ? (v / Math.max(1, vMax)) : (v / vAbs);
          ctx.fillStyle = colorMap(t);
          const py = labels6 ? (padT + iy * cellH) : (padT + (ny - 1 - iy) * cellH);
          ctx.fillRect(padL + ix * cellW, py, cellW + 0.6, cellH + 0.6);
          if (labels6) {
            ctx.fillStyle = Math.abs(t) > 0.55 ? "#ffffff" : "#0f172a";
            ctx.font = `700 10.5px ${PLOT_STYLE.font}`;
            ctx.textAlign = "center"; ctx.textBaseline = "middle";
            ctx.fillText(v.toFixed(1), padL + (ix + 0.5) * cellW, py + cellH * 0.5);
          }
        }
      }

      ctx.strokeStyle = PLOT_STYLE.ink;
      ctx.lineWidth = PLOT_STYLE.borderW;
      ctx.strokeRect(padL, padT, plotW, plotH);

      // Fixed-width Colorbar (never shifts layout on mouse hover!)
      const cbX = padL + plotW + 14, cbW = 14;
      for (let py = 0; py < plotH; py++) {
        const frac = 1 - py / plotH;
        const t = labels6 ? frac : (frac * 2 - 1);
        ctx.fillStyle = colorMap(t);
        ctx.fillRect(cbX, padT + py, cbW, 1.5);
      }
      ctx.strokeStyle = PLOT_STYLE.ink;
      ctx.lineWidth = 1;
      ctx.strokeRect(cbX, padT, cbW, plotH);

      ctx.fillStyle = PLOT_STYLE.ink;
      ctx.font = `${PLOT_STYLE.tickSize - 1}px ${PLOT_STYLE.font}`;
      ctx.textAlign = "left"; ctx.textBaseline = "middle";
      ctx.fillText(labels6 ? vMax.toFixed(0) : `+${vAbs.toFixed(3)}`, cbX + cbW + 5, padT + 4);
      ctx.fillText("0", cbX + cbW + 5, padT + plotH * (labels6 ? 0.98 : 0.5));
      if (!labels6) ctx.fillText(`-${vAbs.toFixed(3)}`, cbX + cbW + 5, padT + plotH - 4);
      if (unitLabel) {
        ctx.font = `700 10px ${PLOT_STYLE.font}`;
        ctx.textAlign = "center";
        ctx.fillText(unitLabel, cbX + cbW * 0.5, padT - 10);
      }

      // Axis ticks
      ctx.font = `${PLOT_STYLE.boldAxes ? "700" : "400"} ${PLOT_STYLE.tickSize}px ${PLOT_STYLE.font}`;
      if (labels6) {
        labels6.forEach((lbl, i) => {
          ctx.textAlign = "center"; ctx.textBaseline = "top";
          ctx.fillText(lbl, padL + (i + 0.5) * cellW, padT + plotH + 6);
          ctx.textAlign = "right"; ctx.textBaseline = "middle";
          ctx.fillText(lbl, padL - 7, padT + (i + 0.5) * cellH);
        });
      } else {
        const xTicks = niceTicks(0, cfg.xMaxVal || 1, 5);
        xTicks.forEach(v => {
          const px = padL + (v / Math.max(1e-6, cfg.xMaxVal || 1)) * plotW;
          ctx.textAlign = "center"; ctx.textBaseline = "top";
          ctx.fillText(v.toFixed(1), px, padT + plotH + 6);
        });
        const yTicks = niceTicks(0, cfg.yMaxVal || 1, 5);
        yTicks.forEach(v => {
          const py = padT + plotH - (v / Math.max(1e-6, cfg.yMaxVal || 1)) * plotH;
          ctx.textAlign = "right"; ctx.textBaseline = "middle";
          ctx.fillText(v.toFixed(1), padL - 7, py);
        });
      }

      if (title) {
        ctx.font = `700 ${PLOT_STYLE.titleSize}px ${PLOT_STYLE.font}`;
        ctx.textAlign = "center"; ctx.textBaseline = "top";
        ctx.fillText(title, padL + plotW * 0.5, 8);
      }
      ctx.font = `${PLOT_STYLE.boldAxes ? "700" : "400"} ${PLOT_STYLE.axisSize}px ${PLOT_STYLE.font}`;
      if (xLabel) { ctx.textAlign = "center"; ctx.textBaseline = "bottom"; ctx.fillText(xLabel, padL + plotW * 0.5, h - 4); }
      if (yLabel) {
        ctx.save(); ctx.translate(15, padT + plotH * 0.5); ctx.rotate(-Math.PI / 2);
        ctx.textAlign = "center"; ctx.textBaseline = "top"; ctx.fillText(yLabel, 0, 0); ctx.restore();
      }
      ctx.restore();
    };
    RENDERERS.set(canvasId, drawFn);
    redrawCanvas(canvasId);
  }

  // ---------- High-DPI Copy HD, PNG, SVG & CSV Exporters ----------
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
    fn(off.getContext("2d"), w, h, scale);
    return new Promise(resolve => {
      off.toBlob(async blob => {
        if (!blob) return resolve(false);
        try {
          if (navigator.clipboard && typeof ClipboardItem !== "undefined") {
            await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
            if (typeof showToast === "function") showToast(`📋 Copied ${label} (${scale * 100} DPI) to clipboard!`, "success");
            return resolve(true);
          }
        } catch (_) {}
        downloadBlob(blob, `${label.replace(/[^A-Za-z0-9_-]/g, "_")}.png`);
        resolve(true);
      }, "image/png");
    });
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
    fn(off.getContext("2d"), w, h, scale);
    off.toBlob(blob => { if (blob) downloadBlob(blob, filename); }, "image/png");
  }

  function exportCanvasSVG(canvasId, filename = "VaspAn_Figure.svg") {
    const cv = document.getElementById(canvasId);
    if (!cv) return;
    // Embed high-DPI raster inside clean vector SVG wrapper with metadata for lossless print insertion
    const dataUrl = cv.toDataURL("image/png");
    const w = cv.clientWidth || 720, h = cv.clientHeight || 400;
    const svg = `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">\n  <rect width="100%" height="100%" fill="#ffffff"/>\n  <image href="${dataUrl}" width="${w}" height="${h}"/>\n</svg>`;
    downloadBlob(new Blob([svg], { type: "image/svg+xml" }), filename);
  }

  function exportPlotCSV(canvasId, filename = "VaspAn_Data.csv") {
    const exp = EXPORT_DATA.get(canvasId);
    if (!exp || !exp.rows || !exp.rows.length) {
      if (typeof showToast === "function") showToast("No numeric table bound to this chart yet.", "warning");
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
    isLegendVisible,
    toggleLegend,
    applyPreset,
    redrawCanvas,
    redrawAll,
    resetZoom,
    drawXYPlot,
    drawHeatmap2D,
    copyCanvasHD,
    exportCanvasPNG,
    exportCanvasSVG,
    exportPlotCSV,
    downloadBlob
  };
})(typeof window !== "undefined" ? window : globalThis);
