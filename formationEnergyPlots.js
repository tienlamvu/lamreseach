// ============================================================================
// Formation Energy & Chemical Potential Studio — Upgraded Publication Plots (v450)
//
// Upgrades Tabs 1–4 cleanly:
//   - Tab 1 (chem_pot): Unclipped bottom regime labels (generous padB = 90px),
//     distinct publication line styles, competing-phase domain clipping, and
//     interactive vertical crosshair readout comparing all defects at Δμ_X.
//   - Tab 2 (stability_poly — NEW): Interactive 2D Thermodynamic Stability Polygon
//     (Δμ_A vs Δμ_B) with competing-phase lines, shaded host region, labeled
//     vertices, and click-to-select any vertex or interior point!
//   - Tab 3 (stab_profile): Strictly 1-to-1 synchronized categories between
//     left Final Energy bar panel & right Formation Energy curve (NEVER drops
//     last defect e.g. P_Mo!), multi-pass non-overlapping point label solver
//     with callout ticks, Regime Selector, and Raw vs Relative ΔE toggle.
//   - Tab 4 (rich_poor): Dynamic multi-regime grouped bar chart across ALL
//     auto-detected stability vertices (binary, ternary, quaternary!).
// ============================================================================

(function (global) {
  "use strict";

  const REGIME_BAR_PALETTE = ["#0f766e", "#d97706", "#1d4ed8", "#7c3aed", "#be123c", "#15803d"];
  const PHASE_LINE_PALETTE = ["#dc2626", "#2563eb", "#9333ea", "#d97706", "#0891b2", "#be185d", "#4f46e5", "#65a30d"];

  // --------------------------------------------------------------------------
  // 1. Scientific Label Formatting (Subscripts & Superscripts everywhere)
  // --------------------------------------------------------------------------
  function formatDefectSciCanvas(lbl) {
    let s = String(lbl ?? "").trim();
    // Convert trailing charge syntax like V_Te+2, V_S-1, V_O2+ -> V_{Te}^{2+}, V_{S}^{-1}
    s = s.replace(/([A-Za-z0-9\}])([+-])(\d+)$/, "$1^{$3$2}");
    s = s.replace(/([A-Za-z0-9\}])(\d+)([+-])$/, "$1^{$2$3}");
    s = s.replace(/_(?!\{)([A-Za-z0-9]+)/g, "_{$1}");
    s = s.replace(/\^(?!\{)([A-Za-z0-9+-]+)/g, "^{$1}");
    return s;
  }

  function formatDefectSciHtml(lbl) {
    let esc = String(lbl ?? "")
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
    // Extract trailing charge first: V_Te+2 or V_Te^2+ -> V_Te + sup(2+)
    let supHtml = "";
    const ch1 = esc.match(/^(.*?)([+-])(\d+)$/);
    const ch2 = !ch1 && esc.match(/^(.*?)\^\{?([0-9]*[+-]|[+-][0-9]*)\}?$/);
    if (ch1 && /_/.test(ch1[1])) {
      esc = ch1[1];
      supHtml = `<sup>${ch1[3]}${ch1[2] === "-" ? "\u2212" : "+"}</sup>`;
    } else if (ch2) {
      esc = ch2[1];
      const qStr = ch2[2].replace(/-/g, "\u2212");
      supHtml = `<sup>${qStr}</sup>`;
    }
    const exact = esc.match(/^([A-Za-z0-9]+)_([A-Za-z]+)(\d+)$/);
    if (exact) {
      return `${exact[1]}<sub>${exact[2]}${exact[3]}</sub>${supHtml}`;
    }
    return esc
      .replace(/_\{([^}]+)\}/g, "<sub>$1</sub>")
      .replace(/_([A-Za-z0-9]+)/g, "<sub>$1</sub>")
      .replace(/\^\{([^}]+)\}/g, "<sup>$1</sup>")
      .replace(/\^([A-Za-z0-9+-]+)/g, "<sup>$1</sup>") + supHtml;
  }

  function measureSci(ctx, sciText) {
    if (typeof global.measureSciText === "function") return global.measureSciText(ctx, sciText);
    return ctx.measureText(String(sciText || "").replace(/[_^{}]/g, "")).width;
  }

  function drawSci(ctx, sciText, x, y, opts) {
    if (typeof global._polDrawSci === "function") return global._polDrawSci(ctx, sciText, x, y, opts || {});
    ctx.fillText(String(sciText || "").replace(/[_^{}]/g, ""), x, y);
  }

  // --------------------------------------------------------------------------
  // 2. Active Stability Regimes Helper (100% Dynamic — No Hardcoded MoSi2N2P2)
  // --------------------------------------------------------------------------
  function getDynamicRegimes(S) {
    const regimes = [];
    const sr = S.stabilityResult;

    // For MoSi2N2P2 benchmark or explicit 3-point sweep (Left / Bound / Right)
    if (S.activeDemo === "mosi2n2p2" || (!sr || !sr.vertices || !sr.vertices.length)) {
      regimes.push({
        key: "left",
        label: S.leftLabel || "Left Limit",
        muX: S.muMin,
        evalCase: (c) => (c.xStart > S.muMin + 0.05 ? null : c.evalAtMuX(S.muMin)),
        evalStd: (c) => (c.xStart > S.muMin + 0.05 ? null : c.evalStdAtMuX(S.muMin))
      });
      if (S.showBoundLine && Number.isFinite(S.boundX) && S.boundX > S.muMin + 1e-4 && S.boundX < S.muMax - 1e-4) {
        regimes.push({
          key: "bound",
          label: S.boundLabel || "Intermediate",
          muX: S.boundX,
          evalCase: (c) => c.evalAtMuX(Math.max(c.xStart, S.boundX)),
          evalStd: (c) => c.evalStdAtMuX(Math.max(c.xStart, S.boundX))
        });
      }
      regimes.push({
        key: "right",
        label: S.rightLabel || "Right Limit",
        muX: S.muMax,
        evalCase: (c) => c.evalAtMuX(S.muMax),
        evalStd: (c) => c.evalStdAtMuX(S.muMax)
      });
    } else {
      // Build dynamic regimes directly from auto-solved thermodynamic stability vertices!
      const seenLabels = new Map();
      const verts = sr.vertices.slice(0, 5);
      verts.forEach((v, idx) => {
        const baseLbl = v.label || `Vertex ${idx + 1}`;
        const cnt = (seenLabels.get(baseLbl) || 0) + 1;
        seenLabels.set(baseLbl, cnt);
        const uniqueLbl = cnt > 1 ? `${baseLbl} #${cnt}` : baseLbl;
        regimes.push({
          key: v.id || `v_${idx}`,
          label: uniqueLbl,
          dmu: v.dmu,
          muX: v.dmu?.[S.axisElement] ?? null,
          evalCase: (c) => (typeof c.evalAtDmuMap === "function" ? c.evalAtDmuMap(v.dmu) : c.evalAtMuX(v.dmu?.[S.axisElement] ?? S.muMax)),
          evalStd: (c) => (typeof c.evalStdAtDmuMap === "function" ? c.evalStdAtDmuMap(v.dmu) : c.evalStdAtMuX(v.dmu?.[S.axisElement] ?? S.muMax))
        });
      });
    }

    // If user clicked a custom interior/vertex point on Tab 2 Stability Polygon, include it!
    if (S.selectedCustomDmu && Object.keys(S.selectedCustomDmu).length) {
      regimes.push({
        key: "custom_point",
        label: S.selectedCustomLabel || "Selected Polygon Point",
        dmu: S.selectedCustomDmu,
        isCustom: true,
        evalCase: (c) => (typeof c.evalAtDmuMap === "function" ? c.evalAtDmuMap(S.selectedCustomDmu) : c.evalAtMuX(S.muMax)),
        evalStd: (c) => (typeof c.evalStdAtDmuMap === "function" ? c.evalStdAtDmuMap(S.selectedCustomDmu) : c.evalStdAtMuX(S.muMax))
      });
    }

    return regimes;
  }

  // --------------------------------------------------------------------------
  // 3. Multi-Pass Non-Overlapping Point Label Placer (Fixes Tab 3 Collisions!)
  // --------------------------------------------------------------------------
  function placeNonOverlappingLabels(ctx, pts, poly, gB, st) {
    const fontPx = Math.max(9.5, Math.min(11.5, (st.tickSize || 11.5) - 0.5));
    ctx.font = `700 ${fontPx}px ${st.fontFamily}`;
    const labelH = fontPx + 3;
    const placedBoxes = [];

    // Helper: segment-box distance penalty so labels avoid crossing the plotted curve!
    const segHitsBox = (box, skipIdx) => {
      let hits = 0;
      for (let k = 0; k < poly.length - 1; k++) {
        if (k === skipIdx || k + 1 === skipIdx) continue;
        const [x1, y1] = poly[k], [x2, y2] = poly[k + 1];
        for (let t = 0; t <= 1.001; t += 0.25) {
          const px = x1 + t * (x2 - x1), py = y1 + t * (y2 - y1);
          if (px >= box.x0 - 3 && px <= box.x1 + 3 && py >= box.y0 - 2 && py <= box.y1 + 2) {
            hits++;
            break;
          }
        }
      }
      return hits;
    };

    const markerHitsBox = (box, selfIdx) => {
      let hits = 0;
      for (let k = 0; k < poly.length; k++) {
        if (k === selfIdx) continue;
        const [mx, my] = poly[k];
        if (mx >= box.x0 - 6 && mx <= box.x1 + 6 && my >= box.y0 - 6 && my <= box.y1 + 6) hits++;
      }
      return hits;
    };

    const boxOverlapArea = (a, b) => {
      const ox = Math.max(0, Math.min(a.x1 + 3, b.x1 + 3) - Math.max(a.x0 - 3, b.x0 - 3));
      const oy = Math.max(0, Math.min(a.y1 + 2, b.y1 + 2) - Math.max(a.y0 - 2, b.y0 - 2));
      return ox * oy;
    };

    const results = [];
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const [sx, sy] = poly[i];
      const lblW = measureSci(ctx, p.sciLabel);
      const halfW = lblW * 0.5;
      const halfH = labelH * 0.5;

      // Determine local concavity (is this point a local peak or local valley?)
      const prevY = i > 0 ? poly[i - 1][1] : sy;
      const nextY = i < poly.length - 1 ? poly[i + 1][1] : sy;
      const isPeak = sy <= prevY && sy <= nextY;     // smaller canvas Y = higher value
      const isValley = sy >= prevY && sy >= nextY;

      const candOffsets = isValley
        ? [[0, 16], [0, 28], [0, -16], [14, 18], [-14, 18], [0, -28], [18, -16], [-18, -16], [0, 40], [0, -40]]
        : isPeak
          ? [[0, -16], [0, -28], [0, 16], [14, -18], [-14, -18], [0, 28], [18, 16], [-18, 16], [0, -40], [0, 40]]
          : [[0, -16], [0, 16], [14, -18], [-14, 18], [0, -28], [0, 28], [-14, -18], [14, 18], [0, -40], [0, 40]];

      let best = null;
      let bestCost = Infinity;

      for (const [dx, dy] of candOffsets) {
        // Clamp strictly inside frame margins so labels NEVER clip right/left/top/bottom!
        const cx = Math.max(gB.px + halfW + 5, Math.min(gB.px + gB.pw - halfW - 5, sx + dx));
        const cy = Math.max(gB.py + halfH + 5, Math.min(gB.py + gB.ph - halfH - 5, sy + dy));
        const box = { x0: cx - halfW, x1: cx + halfW, y0: cy - halfH, y1: cy + halfH };

        let overlapPen = 0;
        for (const pb of placedBoxes) {
          overlapPen += boxOverlapArea(box, pb) * 25;
        }
        const curvePen = segHitsBox(box, i) * 35;
        const mkrPen = markerHitsBox(box, i) * 120;
        // Penalize sitting right on top of own marker!
        const selfDist = Math.hypot(cx - sx, cy - sy);
        const selfPen = selfDist < 12 ? 500 : 0;
        const distPen = selfDist * 0.45 + Math.abs(cx - sx) * 0.35;
        const cost = overlapPen + curvePen + mkrPen + selfPen + distPen;

        if (cost < bestCost) {
          bestCost = cost;
          best = { cx, cy, box, sx, sy, p, displaced: selfDist > 20 };
        }
      }

      if (best) {
        placedBoxes.push(best.box);
        results.push(best);
      }
    }
    return { fontPx, results };
  }

  // --------------------------------------------------------------------------
  // 4. Tab 1 Renderer: E_f vs Chem. Potential (Unclipped Bottom Labels + Crosshair)
  // --------------------------------------------------------------------------
  function drawTab1ChemPot(ctx, S, st, active, vp, dims, helpers) {
    const { cssW, cssH, padL, padT, legW, legItems, legFontPx, useRightOutsideLeg } = dims;
    // Generous bottom padding (92 px) guarantees X-axis title μ_X (eV) AND N-rich / Mo-rich labels NEVER clip!
    const padB = 92;
    const padR = useRightOutsideLeg ? (legW + 26) : 28;
    const pw = Math.max(220, cssW - padL - padR);
    const ph = Math.max(230, cssH - padT - padB);

    const xBaseLo = S.muMin, xBaseHi = S.muMax;
    const ysAll = [];
    active.forEach(c => {
      if (Number.isFinite(c.efAtLeft)) ysAll.push(c.efAtLeft);
      if (Number.isFinite(c.efAtRight)) ysAll.push(c.efAtRight);
    });
    const yMinRaw = ysAll.length ? Math.min(...ysAll) : 0;
    const yMaxRaw = ysAll.length ? Math.max(...ysAll) : 8;
    const yPad = Math.max(0.25, (yMaxRaw - yMinRaw) * 0.08);
    const yBaseLo = Math.floor((yMinRaw - yPad) * 4) / 4;
    const yBaseHi = Math.ceil((yMaxRaw + yPad) * 4) / 4;

    const yAxisEqLbl = S.formulaMode === "eq1_paper" ? "E_{defect} (eV)" : "E_{F} (eV)";
    const g = helpers.drawBoxAxes(
      ctx, padL, padT, pw, ph, xBaseLo, xBaseHi, yBaseLo, yBaseHi,
      `μ_{${S.axisElement}} (eV)`, yAxisEqLbl, "", st, { vp, xTicks: 7, yTicks: 7, zeroXLine: false }
    );

    const panels = [{
      key: "A", px: g.px, py: g.py, pw: g.pw, ph: g.ph,
      zoomX: true, zoomY: true, baseX: [xBaseLo, xBaseHi], baseY: [yBaseLo, yBaseHi],
      label: `E_f vs μ_${S.axisElement}`
    }];

    ctx.save();
    ctx.beginPath();
    ctx.rect(g.px, g.py, g.pw, g.ph);
    ctx.clip();

    // Optional E_f = 0 stability threshold line when 0 lies inside y range
    if (g.yLo < 0 && g.yHi > 0) {
      const y0 = g.toY(0);
      ctx.strokeStyle = "rgba(100,116,139,0.45)";
      ctx.lineWidth = 1.0;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(g.px, y0);
      ctx.lineTo(g.px + g.pw, y0);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Regime boundary line (e.g., P-rich at -1.02 eV)
    if (S.showBoundLine && Number.isFinite(S.boundX) && S.boundX > g.xLo && S.boundX < g.xHi) {
      const bx = g.toX(S.boundX);
      ctx.strokeStyle = "#1e293b";
      ctx.lineWidth = 1.4;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(bx, g.py);
      ctx.lineTo(bx, g.py + g.ph);
      ctx.stroke();
      ctx.setLineDash([]);
      if (S.boundLabel) {
        ctx.fillStyle = st.inkColor;
        ctx.font = `700 ${Math.max(10.5, st.tickSize)}px ${st.fontFamily}`;
        ctx.textAlign = "center";
        ctx.textBaseline = "top";
        ctx.fillText(S.boundLabel, bx, g.py + 10);
      }
    }

    // Plot all defect formation energy curves
    const screenPts = [];
    active.forEach(c => {
      const xStartEff = S.clipAtBound ? c.xStart : S.muMin;
      const x1 = Math.max(g.xLo, xStartEff);
      const x2 = Math.min(g.xHi, S.muMax);
      if (x2 <= x1) return;
      const y1 = c.evalAtMuX(x1);
      const y2 = c.evalAtMuX(x2);
      if (!Number.isFinite(y1) || !Number.isFinite(y2)) return;
      const sx1 = g.toX(x1), sy1 = g.toY(y1), sx2 = g.toX(x2), sy2 = g.toY(y2);
      ctx.strokeStyle = c.color;
      ctx.lineWidth = c.width || st.lineWidth || 2.1;
      ctx.setLineDash(c.dash || []);
      ctx.beginPath();
      ctx.moveTo(sx1, sy1);
      ctx.lineTo(sx2, sy2);
      ctx.stroke();
      ctx.setLineDash([]);
      if (global.PlotLegendPlacer) {
        global.PlotLegendPlacer.samplePolyline([[sx1, sy1], [sx2, sy2]], g.px, g.py, g.pw, g.ph, screenPts, 10);
      }
    });

    // Interactive vertical crosshair comparing all defects at hovered Δμ_X
    if (Number.isFinite(S.hoverMuX) && S.hoverMuX >= g.xLo && S.hoverMuX <= g.xHi) {
      const hx = g.toX(S.hoverMuX);
      ctx.strokeStyle = "rgba(180, 83, 9, 0.72)";
      ctx.lineWidth = 1.25;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(hx, g.py);
      ctx.lineTo(hx, g.py + g.ph);
      ctx.stroke();
      ctx.setLineDash([]);
      active.forEach(c => {
        const xStartEff = S.clipAtBound ? c.xStart : S.muMin;
        if (S.hoverMuX < xStartEff - 1e-4) return;
        const yv = c.evalAtMuX(S.hoverMuX);
        if (!Number.isFinite(yv)) return;
        const sy = g.toY(yv);
        if (sy < g.py || sy > g.py + g.ph) return;
        ctx.fillStyle = c.color;
        ctx.beginPath();
        ctx.arc(hx, sy, 3.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 1.2;
        ctx.stroke();
      });
    }
    ctx.restore();

    // Unclipped Bottom Regime Labels (strictly positioned with >= 16px safety clearance above canvas bottom!)
    ctx.save();
    const regFontPx = Math.max(10.5, st.tickSize);
    ctx.fillStyle = st.inkColor;
    ctx.font = `700 ${regFontPx}px ${st.fontFamily}`;
    ctx.textBaseline = "top";
    const regY = Math.min(cssH - regFontPx - 14, g.py + g.ph + 56);
    if (S.leftLabel) {
      ctx.textAlign = "left";
      ctx.fillText(S.leftLabel, g.px, regY);
    }
    if (S.rightLabel) {
      ctx.textAlign = "right";
      ctx.fillText(S.rightLabel, g.px + g.pw, regY);
    }
    ctx.restore();

    if (useRightOutsideLeg) {
      const rowEst = Math.min(Math.max(15, Math.round(legFontPx * 1.46)), Math.floor((g.ph - 26) / Math.max(1, legItems.length)));
      const legY = Math.max(g.py, g.py + (g.ph - (legItems.length * rowEst + 10)) * 0.5);
      helpers.drawLegendBox(ctx, g.px + g.pw + 14, legY, legW, legItems, st, g.px, g.py, g.pw, g.ph);
    } else if (legItems.length && global.PlotLegendPlacer) {
      const boxH = legItems.length * Math.max(15, Math.round(legFontPx * 1.46)) + 10;
      const pos = global.PlotLegendPlacer.findBestPos(g.px, g.py, g.pw, g.ph, legW, boxH, screenPts, { prefer: "tr", pad: 7 });
      helpers.drawLegendBox(ctx, pos.x, pos.y, legW, legItems, st, g.px, g.py, g.pw, g.ph);
    }

    return { panels, plotMeta: { view: "chem_pot", g, active, regY, padB } };
  }

  // --------------------------------------------------------------------------
  // 5. Tab 2 Renderer (NEW): Interactive 2D Thermodynamic Stability Polygon
  // --------------------------------------------------------------------------
  function getReducedHostSci(S) {
    const refP = S.pristines && S.pristines[0];
    if (refP && refP.counts && typeof global._feCountsReduceGcd === "function" && typeof global._feCountsToFormula === "function") {
      const { fu } = global._feCountsReduceGcd(refP.counts);
      const f = global._feCountsToFormula(fu);
      if (f && f !== "Unknown") return f.replace(/([A-Za-z])(\d+)/g, "$1_{$2}");
    }
    return String(S.summary?.hostFormula || "Host").replace(/([A-Za-z])(\d+)/g, "$1_{$2}");
  }

  function getReducedHostPlain(S) {
    return getReducedHostSci(S).replace(/[_{}]/g, "");
  }

  function drawTab2StabilityPolygon(ctx, S, st, vp, dims, helpers) {
    const { cssW, cssH, padL, padT } = dims;
    const sr = S.stabilityResult;
    const padB = 64;
    const padR = 210;
    const pw = Math.max(240, cssW - padL - padR);
    const ph = Math.max(240, cssH - padT - padB);

    if (!sr || !sr.hostEls || sr.hostEls.length < 2) {
      ctx.fillStyle = "#5c493c";
      ctx.font = `600 13px ${st.fontFamily}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("Load a binary, ternary, or quaternary host structure to solve the 2D stability polygon.", cssW / 2, cssH / 2);
      return { panels: [], plotMeta: { view: "stability_poly" } };
    }

    const axA = sr.axisA, axB = sr.axisB;
    const poly = sr.polygon2D || [];
    const xs = poly.map(p => p.x).concat([0]);
    const ys = poly.map(p => p.y).concat([0]);
    const xMinRaw = Math.min(...xs), yMinRaw = Math.min(...ys);
    const xSpan = Math.max(0.8, Math.abs(xMinRaw) * 1.18);
    const ySpan = Math.max(0.8, Math.abs(yMinRaw) * 1.18);
    const xLo = Math.floor(-xSpan * 4) / 4;
    const xHi = 0.08 * xSpan;
    const yLo = Math.floor(-ySpan * 4) / 4;
    const yHi = 0.08 * ySpan;

    const hostSci = getReducedHostSci(S);
    const titleStr = sr.dim === 4 && sr.sliceEl
      ? `${hostSci} Stability Polygon (Δμ_{${sr.sliceEl}} = ${Number(sr.sliceValue).toFixed(2)} eV)`
      : `${hostSci} Thermodynamic Stability Map`;

    const g = helpers.drawBoxAxes(
      ctx, padL, padT + 6, pw, ph - 6, xLo, xHi, yLo, yHi,
      `Δμ_{${axA}} (eV)`, `Δμ_{${axB}} (eV)`, titleStr, st,
      { vp, xTicks: 6, yTicks: 6, zeroXLine: true }
    );

    const panels = [{
      key: "A", px: g.px, py: g.py, pw: g.pw, ph: g.ph,
      zoomX: true, zoomY: true, baseX: [xLo, xHi], baseY: [yLo, yHi],
      label: `Stability Polygon (${axA} vs ${axB})`
    }];

    ctx.save();
    ctx.beginPath();
    ctx.rect(g.px, g.py, g.pw, g.ph);
    ctx.clip();

    // Shade forbidden region Δμ > 0 lightly
    const x0Px = g.toX(0), y0Px = g.toY(0);
    ctx.fillStyle = "rgba(148, 163, 184, 0.14)";
    if (x0Px < g.px + g.pw) ctx.fillRect(x0Px, g.py, g.px + g.pw - x0Px, g.ph);
    if (y0Px > g.py) ctx.fillRect(g.px, g.py, g.pw, y0Px - g.py);

    // Draw Δμ_A = 0 and Δμ_B = 0 axes
    ctx.strokeStyle = "#475569";
    ctx.lineWidth = 1.2;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(x0Px, g.py); ctx.lineTo(x0Px, g.py + g.ph);
    ctx.moveTo(g.px, y0Px); ctx.lineTo(g.px + g.pw, y0Px);
    ctx.stroke();
    ctx.setLineDash([]);

    // Draw competing-phase constraint lines: a*x + b*y = c
    const phaseLines = (sr.constraintLines2D || []).filter(l => l.kind === "phase");
    const phaseLegend = [];
    phaseLines.forEach((ln, idx) => {
      const col = PHASE_LINE_PALETTE[idx % PHASE_LINE_PALETTE.length];
      phaseLegend.push({ label: ln.label, color: col });
      const ptsClip = [];
      const addIf = (x, y) => {
        if (x >= g.xLo - 1e-4 && x <= g.xHi + 1e-4 && y >= g.yLo - 1e-4 && y <= g.yHi + 1e-4) {
          ptsClip.push([g.toX(x), g.toY(y)]);
        }
      };
      if (Math.abs(ln.b) > 1e-9) {
        addIf(g.xLo, (ln.c - ln.a * g.xLo) / ln.b);
        addIf(g.xHi, (ln.c - ln.a * g.xHi) / ln.b);
      }
      if (Math.abs(ln.a) > 1e-9) {
        addIf((ln.c - ln.b * g.yLo) / ln.a, g.yLo);
        addIf((ln.c - ln.b * g.yHi) / ln.a, g.yHi);
      }
      if (ptsClip.length >= 2) {
        ctx.strokeStyle = col;
        ctx.lineWidth = 1.45;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.moveTo(ptsClip[0][0], ptsClip[0][1]);
        ctx.lineTo(ptsClip[1][0], ptsClip[1][1]);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    });

    // Draw Shaded Stable Host Polygon (or Bold Host Tie-Line for binary hosts!)
    if (poly.length >= 3) {
      ctx.fillStyle = "rgba(15, 118, 110, 0.24)";
      ctx.strokeStyle = "#0f766e";
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      poly.forEach((pt, idx) => {
        const sx = g.toX(pt.x), sy = g.toY(pt.y);
        if (idx === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      });
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Label centroid "Stable Host"
      const cx = poly.reduce((s, p) => s + p.x, 0) / poly.length;
      const cy = poly.reduce((s, p) => s + p.y, 0) / poly.length;
      ctx.fillStyle = "#065f46";
      ctx.font = `700 12px ${st.fontFamily}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      drawSci(ctx, `Stable ${hostSci}`, g.toX(cx), g.toY(cy));
    } else if (poly.length === 2) {
      // Binary host stability tie-line segment
      const s0 = [g.toX(poly[0].x), g.toY(poly[0].y)];
      const s1 = [g.toX(poly[1].x), g.toY(poly[1].y)];
      ctx.strokeStyle = "#0f766e";
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.moveTo(s0[0], s0[1]);
      ctx.lineTo(s1[0], s1[1]);
      ctx.stroke();
      ctx.fillStyle = "#065f46";
      ctx.font = `700 12px ${st.fontFamily}`;
      ctx.textAlign = "center";
      drawSci(ctx, `Stable ${hostSci} Tie-Line`, (s0[0] + s1[0]) * 0.5, (s0[1] + s1[1]) * 0.5 - 14);
    }

    // Draw clickable Thermodynamic Stability Vertices
    const vertexScreenPts = [];
    (sr.vertices || []).forEach((v, idx) => {
      const sx = g.toX(v.x), sy = g.toY(v.y);
      const isSelected = S.selectedRegimeKey === v.id;
      vertexScreenPts.push({ v, sx, sy });
      ctx.fillStyle = isSelected ? "#dc2626" : "#b45309";
      ctx.beginPath();
      ctx.arc(sx, sy, isSelected ? 6.5 : 5.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 1.6;
      ctx.stroke();

      // Label vertex cleanly inside frame
      ctx.font = `700 10.5px ${st.fontFamily}`;
      const lbl = `${v.label} (${v.x.toFixed(2)}, ${v.y.toFixed(2)})`;
      const tw = ctx.measureText(lbl).width;
      const lx = Math.max(g.px + tw * 0.5 + 6, Math.min(g.px + g.pw - tw * 0.5 - 6, sx));
      const ly = sy < g.py + 28 ? sy + 16 : sy - 14;
      ctx.fillStyle = "rgba(255,253,249,0.9)";
      ctx.fillRect(lx - tw * 0.5 - 3, ly - 7, tw + 6, 14);
      ctx.fillStyle = "#1f1b16";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(lbl, lx, ly);
    });

    // Draw active clicked interior/custom point crosshair if set
    if (S.selectedCustomDmu && Number.isFinite(S.selectedCustomDmu[axA]) && Number.isFinite(S.selectedCustomDmu[axB])) {
      const cx = g.toX(S.selectedCustomDmu[axA]);
      const cy = g.toY(S.selectedCustomDmu[axB]);
      ctx.strokeStyle = "#dc2626";
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(cx - 8, cy); ctx.lineTo(cx + 8, cy);
      ctx.moveTo(cx, cy - 8); ctx.lineTo(cx, cy + 8);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy, 5, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();

    // Right Legend / Info Box (Competing Phases + Click Hint)
    const infoX = g.px + g.pw + 14;
    const infoW = padR - 22;
    ctx.save();
    ctx.fillStyle = "#fffdf9";
    ctx.strokeStyle = "#d3c2ab";
    ctx.lineWidth = 1.2;
    const rowsH = Math.min(10, phaseLegend.length) * 18 + 76;
    ctx.fillRect(infoX, g.py, infoW, Math.min(g.ph, rowsH));
    ctx.strokeRect(infoX, g.py, infoW, Math.min(g.ph, rowsH));

    ctx.fillStyle = "#1f1b16";
    ctx.font = `700 11.5px ${st.fontFamily}`;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText("Stability Constraints", infoX + 10, g.py + 9);

    ctx.fillStyle = "#0f766e";
    ctx.fillRect(infoX + 10, g.py + 30, 14, 10);
    ctx.fillStyle = "#1f1b16";
    ctx.font = `600 10.5px ${st.fontFamily}`;
    drawSci(ctx, `Stable ${hostSci}`, infoX + 30, g.py + 34);

    phaseLegend.slice(0, 10).forEach((pl, idx) => {
      const ry = g.py + 48 + idx * 18;
      ctx.strokeStyle = pl.color;
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 3]);
      ctx.beginPath();
      ctx.moveTo(infoX + 10, ry + 5);
      ctx.lineTo(infoX + 26, ry + 5);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = "#334155";
      ctx.fillText(pl.label, infoX + 32, ry);
    });

    ctx.fillStyle = "#92400e";
    ctx.font = `600 10px ${st.fontFamily}`;
    const tipY = g.py + Math.min(g.ph, rowsH) - 18;
    ctx.fillText("Click any vertex/point to update E_f", infoX + 10, tipY);
    ctx.restore();

    return {
      panels,
      plotMeta: { view: "stability_poly", g, sr, vertexScreenPts }
    };
  }

  // --------------------------------------------------------------------------
  // 6. Tab 3 Renderer: Final E & E_F (Synchronized 1-to-1 + Zero Label Collisions)
  // --------------------------------------------------------------------------
  function drawTab3FinalAndEf(ctx, S, st, active, getVp, dims, helpers) {
    const { cssW, cssH, padT } = dims;
    const padLA = 76;
    const gapMid = 76;
    const padRB = 24;
    const panelW = Math.max(160, Math.floor((cssW - padLA - gapMid - padRB) / 2));
    const xA = padLA;
    const xB = padLA + panelW + gapMid;
    const phStab = Math.max(250, cssH - padT - 54);
    const vpA = getVp("A");
    const vpB = getVp("B");
    const hitMidX = xA + panelW + Math.round(gapMid * 0.46);

    // Resolve chosen regime for Panel (b) Formation Energy!
    const regimes = getDynamicRegimes(S);
    const activeRegime = regimes.find(r => r.key === S.selectedRegimeKey) || regimes[regimes.length - 1] || {
      key: "right", label: S.rightLabel || "Right Limit", evalCase: (c) => c.efAtRight
    };

    // STRICT 1-TO-1 SYNCHRONIZATION: use the EXACT SAME `shownCases` array for BOTH Left Bars & Right Curve!
    const shownCases = [...active];
    const refP = S.pristines[0] || null;
    const cleanPure = typeof global._feGetPristineDisplayLabel === "function" ? global._feGetPristineDisplayLabel(refP) : "Pure";
    const ePrVal = refP
      ? (typeof global._feSelectPreferredEnergy === "function"
          ? global._feSelectPreferredEnergy(refP, S.resolvedAutoEnergyKey || S.energyPref || "auto").val
          : refP.energyEv)
      : null;

    const barsA = [];
    if (refP && Number.isFinite(ePrVal)) {
      barsA.push({
        label: cleanPure,
        sciLabel: formatDefectSciCanvas(cleanPure),
        eRaw: ePrVal,
        eVal: S.finalERelativeMode ? 0 : ePrVal,
        isPure: true
      });
    }
    shownCases.forEach(c => {
      if (Number.isFinite(c.eDefVal)) {
        const refScaled = Number.isFinite(c.ePristScaledVal) ? c.ePristScaledVal : ePrVal;
        barsA.push({
          label: c.defectLabel,
          sciLabel: formatDefectSciCanvas(c.defectLabel),
          eRaw: c.eDefVal,
          eVal: S.finalERelativeMode && Number.isFinite(refScaled) ? (c.eDefVal - refScaled) : c.eDefVal,
          isPure: false,
          stabRank: c.stabRank
        });
      }
    });

    const maxAbsA = barsA.length ? Math.max(...barsA.map(b => Math.abs(b.eVal))) : 1;
    const useKevA = !S.finalERelativeMode && maxAbsA >= 1500;
    const scaleA = useKevA ? 0.001 : 1.0;
    const unitA = useKevA ? "keV" : "eV";
    const scaledValsA = barsA.map(b => b.eVal * scaleA);
    const minA = scaledValsA.length ? Math.min(...scaledValsA) : -1;
    const maxA = scaledValsA.length ? Math.max(...scaledValsA) : 0;
    const spanA = Math.max(useKevA ? 0.12 : 1.0, maxA - minA);
    const allNegA = maxA < 0;
    const yLoA = allNegA ? (minA - spanA * 0.42) : Math.min(0, minA - spanA * 0.25);
    const yHiA = allNegA ? (maxA + spanA * 0.30) : (maxA + spanA * 0.30);

    const yAxisALbl = S.finalERelativeMode ? "Relative ΔE = E − E_{pure} (eV)" : `Final Energy (${unitA})`;
    const gA = helpers.drawBoxAxes(
      ctx, xA, padT, panelW, phStab, 0, Math.max(1, barsA.length), yLoA, yHiA,
      "", yAxisALbl, "(a) Total Energy", st, { vp: vpA, hideXTicks: true, zoomX: false, zoomY: true }
    );

    const panels = [{
      key: "A", px: gA.px, py: gA.py, pw: gA.pw, ph: gA.ph,
      hitX: 0, hitY: 0, hitW: hitMidX, hitH: cssH,
      zoomX: false, zoomY: true, baseX: [0, Math.max(1, barsA.length)], baseY: [yLoA, yHiA],
      label: yAxisALbl
    }];

    // Draw Left Panel Bars (ALL bars including the last defect!)
    ctx.save();
    ctx.beginPath();
    ctx.rect(gA.px, gA.py, gA.pw, gA.ph);
    ctx.clip();
    const slotWA = gA.pw / Math.max(1, barsA.length);
    const barWA = Math.max(7, Math.min(40, slotWA * 0.62));
    barsA.forEach((b, idx) => {
      const yv = b.eVal * scaleA;
      const cx = gA.px + slotWA * (idx + 0.5);
      const bx = cx - barWA * 0.5;
      const yStart = allNegA ? (gA.py - 1) : gA.toY(Math.max(gA.yLo, Math.min(gA.yHi, 0)));
      const yEnd = gA.toY(yv);
      const rTop = Math.min(yStart, yEnd);
      const rH = Math.max(2, Math.abs(yEnd - yStart));

      ctx.fillStyle = b.isPure ? "#b45309" : "#ef4444";
      ctx.fillRect(bx, rTop, barWA, rH);
      ctx.save();
      ctx.beginPath();
      ctx.rect(bx, rTop, barWA, rH);
      ctx.clip();
      ctx.strokeStyle = b.isPure ? "#78350f" : "#991b1b";
      ctx.lineWidth = 0.8;
      for (let d = -rH; d < barWA + rH; d += 5) {
        ctx.beginPath();
        ctx.moveTo(bx + d, rTop + rH);
        ctx.lineTo(bx + d + rH * 0.72, rTop);
        ctx.stroke();
      }
      ctx.restore();
      ctx.strokeStyle = "#0f172a";
      ctx.lineWidth = 1.05;
      ctx.strokeRect(bx, rTop, barWA, rH);
    });
    ctx.restore();

    // Draw synchronized X-axis labels cleanly BELOW Panel (a) frame (never clipped, never dropped!)
    ctx.save();
    const lblFontA = Math.max(8.5, Math.min(10.5, st.tickSize - (barsA.length > 12 ? 2.0 : 1.0)));
    ctx.font = `700 ${lblFontA}px ${st.fontFamily}`;
    const needTiltA = barsA.length > 7 || barsA.some(b => measureSci(ctx, b.sciLabel) > slotWA - 2);
    barsA.forEach((b, idx) => {
      const cx = gA.px + slotWA * (idx + 0.5);
      ctx.save();
      ctx.fillStyle = b.isPure ? "#92400e" : st.inkColor;
      if (needTiltA) {
        ctx.translate(cx + 2, gA.py + gA.ph + 7);
        ctx.rotate(-Math.PI / 3.2);
        ctx.textAlign = "right";
        ctx.textBaseline = "middle";
        drawSci(ctx, b.sciLabel, 0, 0);
      } else {
        ctx.textAlign = "center";
        ctx.textBaseline = "top";
        drawSci(ctx, b.sciLabel, cx, gA.py + gA.ph + 7);
      }
      ctx.restore();
    });
    ctx.restore();

    // Panel (b): Synchronized Formation Energy Curve for ALL shownCases at activeRegime
    const ptsB = shownCases.map((c, idx) => {
      const val = activeRegime.evalCase(c);
      return {
        idx,
        x: idx,
        y: Number.isFinite(val) ? val : c.efAtRight,
        rec: c,
        sciLabel: formatDefectSciCanvas(c.defectLabel)
      };
    }).filter(p => Number.isFinite(p.y));

    const yValsB = ptsB.map(p => p.y);
    const minB = yValsB.length ? Math.min(...yValsB) : 0;
    const maxB = yValsB.length ? Math.max(...yValsB) : 1;
    const spanB = Math.max(0.2, maxB - minB);
    const yLoB = minB - spanB * 0.24;
    const yHiB = maxB + spanB * 0.24;
    const xLoB = -0.6;
    const xHiB = Math.max(0.6, ptsB.length - 0.4);
    const yLblB = S.formulaMode === "eq1_paper" ? "Formation Energy E_{defect} (eV)" : "Formation Energy E_{F} (eV)";

    const gB = helpers.drawBoxAxes(
      ctx, xB, padT, panelW, phStab, xLoB, xHiB, yLoB, yHiB,
      "", yLblB, `(b) Formation Energy [${activeRegime.label}]`, st,
      { vp: vpB, hideXTicks: true, zoomX: true, zoomY: true }
    );
    panels.push({
      key: "B", px: gB.px, py: gB.py, pw: gB.pw, ph: gB.ph,
      hitX: hitMidX, hitY: 0, hitW: cssW - hitMidX, hitH: cssH,
      zoomX: true, zoomY: true, baseX: [xLoB, xHiB], baseY: [yLoB, yHiB],
      label: `Formation Energy [${activeRegime.label}]`
    });

    ctx.save();
    ctx.beginPath();
    ctx.rect(gB.px, gB.py, gB.pw, gB.ph);
    ctx.clip();
    const polyB = ptsB.map(p => [gB.toX(p.x), gB.toY(p.y)]);
    if (polyB.length >= 2) {
      ctx.strokeStyle = "#1d4ed8";
      ctx.lineWidth = Math.max(2.0, st.lineWidth || 2.1);
      ctx.beginPath();
      polyB.forEach((pt, i) => (i === 0 ? ctx.moveTo(pt[0], pt[1]) : ctx.lineTo(pt[0], pt[1])));
      ctx.stroke();
    }

    // Smart Multi-Pass Non-Overlapping Point Label Placement + Callout Ticks
    const placed = placeNonOverlappingLabels(ctx, ptsB, polyB, gB, st);

    // Draw markers
    ptsB.forEach((p, i) => {
      const [sx, sy] = polyB[i];
      const sz = 7.2;
      ctx.fillStyle = p.rec.stabRank === 1 ? "#0f766e" : "#1d4ed8";
      ctx.fillRect(sx - sz / 2, sy - sz / 2, sz, sz);
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 1.1;
      ctx.strokeRect(sx - sz / 2, sy - sz / 2, sz, sz);
    });

    // Draw subtle leader ticks & crisp labels
    ctx.font = `700 ${placed.fontPx}px ${st.fontFamily}`;
    placed.results.forEach(item => {
      if (item.displaced) {
        ctx.strokeStyle = "rgba(71, 85, 105, 0.5)";
        ctx.lineWidth = 0.85;
        ctx.beginPath();
        ctx.moveTo(item.sx, item.sy);
        ctx.lineTo(item.cx, item.cy + (item.cy < item.sy ? 5 : -5));
        ctx.stroke();
      }
      ctx.fillStyle = "rgba(255,255,255,0.82)";
      ctx.fillRect(item.box.x0 - 1.5, item.box.y0, (item.box.x1 - item.box.x0) + 3, item.box.y1 - item.box.y0);
      ctx.fillStyle = item.p.rec.stabRank === 1 ? "#065f46" : st.inkColor;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      drawSci(ctx, item.p.sciLabel, item.cx, item.cy);
    });
    ctx.restore();

    return {
      panels,
      plotMeta: {
        view: "stab_profile",
        gA, gB, barsA, ptsB, unitA, scaleA,
        activeRegimeLabel: activeRegime.label,
        placedLabels: placed.results.map(r => ({ label: r.p.rec.defectLabel, box: r.box }))
      }
    };
  }

  // --------------------------------------------------------------------------
  // 7. Tab 4 Renderer: Dynamic Rich vs Poor Grouped Bars (All Stability Regimes)
  // --------------------------------------------------------------------------
  function drawTab4RichPoor(ctx, S, st, active, vp, dims, helpers) {
    const { cssW, cssH, padL, padT } = dims;
    const shown = [...active].sort((a, b) => (a.stabRank ?? 9e9) - (b.stabRank ?? 9e9) || (a.efAtRight ?? 99) - (b.efAtRight ?? 99));
    const regimes = getDynamicRegimes(S).slice(0, 5);
    const padB = shown.length > 8 ? 78 : 62;
    const padR = 26;
    const pw = Math.max(240, cssW - padL - padR);
    const ph = Math.max(230, cssH - padT - padB);

    const ysAll = [0];
    shown.forEach(c => {
      regimes.forEach(r => {
        const v = r.evalCase(c);
        if (Number.isFinite(v)) ysAll.push(v);
      });
    });
    const yLo = Math.floor(Math.min(...ysAll) * 2) / 2;
    const yMaxBar = Math.max(...ysAll);
    const yHi = Math.ceil((yMaxBar * 1.24 + 0.7) * 2) / 2;
    const yBarLbl = S.formulaMode === "eq1_paper" ? "E_{defect} (eV)" : "E_{F} (eV)";
    const g = helpers.drawBoxAxes(
      ctx, padL, padT, pw, ph, 0, Math.max(1, shown.length), yLo, yHi,
      "", yBarLbl, `${getReducedHostSci(S)} Formation Energy Across Stability Regimes`,
      st, { vp, hideXTicks: true, zoomX: false, zoomY: true }
    );
    const panels = [{
      key: "A", px: g.px, py: g.py, pw: g.pw, ph: g.ph,
      zoomX: false, zoomY: true, baseX: [0, Math.max(1, shown.length)], baseY: [yLo, yHi],
      label: "Rich vs Poor Bars"
    }];

    const slotW = g.pw / Math.max(1, shown.length);
    const grpW = slotW * 0.76;
    const barW = grpW / Math.max(1, regimes.length);

    ctx.save();
    ctx.beginPath();
    ctx.rect(g.px, g.py, g.pw, g.ph);
    ctx.clip();
    const y0Px = g.toY(Math.max(g.yLo, Math.min(g.yHi, 0)));
    ctx.strokeStyle = "#64748b";
    ctx.lineWidth = 1.0;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(g.px, y0Px);
    ctx.lineTo(g.px + g.pw, y0Px);
    ctx.stroke();
    ctx.setLineDash([]);

    shown.forEach((c, idx) => {
      const startX = g.px + slotW * idx + (slotW - grpW) * 0.5;
      regimes.forEach((r, sIdx) => {
        const val = r.evalCase(c);
        if (!Number.isFinite(val)) return;
        const bx = startX + sIdx * barW + 0.8;
        const by = g.toY(val);
        const bh = Math.abs(y0Px - by);
        ctx.fillStyle = REGIME_BAR_PALETTE[sIdx % REGIME_BAR_PALETTE.length];
        ctx.fillRect(bx, Math.min(y0Px, by), Math.max(3, barW - 1.6), Math.max(2, bh));
      });
    });
    ctx.restore();

    // Clean subscripted X-axis defect labels below frame
    ctx.save();
    const lblPx = Math.max(9.0, st.tickSize - (shown.length > 10 ? 1.8 : 0.8));
    ctx.fillStyle = st.inkColor;
    ctx.font = `700 ${lblPx}px ${st.fontFamily}`;
    const tilt = shown.length > 8;
    shown.forEach((c, idx) => {
      const cx = g.px + slotW * (idx + 0.5);
      const sci = formatDefectSciCanvas(c.defectLabel);
      ctx.save();
      if (tilt) {
        ctx.translate(cx + 2, g.py + g.ph + 8);
        ctx.rotate(-Math.PI / 3.4);
        ctx.textAlign = "right";
        ctx.textBaseline = "middle";
        drawSci(ctx, sci, 0, 0);
      } else {
        ctx.textAlign = "center";
        ctx.textBaseline = "top";
        drawSci(ctx, sci, cx, g.py + g.ph + 8);
      }
      ctx.restore();
    });
    ctx.restore();

    const barLeg = regimes.map((r, sIdx) => ({
      label: r.label,
      sciLabel: r.label,
      color: REGIME_BAR_PALETTE[sIdx % REGIME_BAR_PALETTE.length],
      dash: [],
      width: 4
    }));
    const maxLW = Math.max(80, ...barLeg.map(b => ctx.measureText(b.label).width + 48));
    helpers.drawLegendBox(ctx, g.px + g.pw - Math.min(200, maxLW) - 8, g.py + 8, Math.min(200, maxLW), barLeg, st);

    // Optional Defect Complex Binding Energy Inset Card (when active!)
    if (S.showBindingInset && S.bindingResult) {
      const b = S.bindingResult;
      const inW = 216, inH = 56;
      const inX = g.px + 10;
      const inY = g.py + 8;
      ctx.save();
      ctx.fillStyle = "rgba(255, 253, 249, 0.95)";
      ctx.strokeStyle = b.isBound ? "#0f766e" : "#b91c1c";
      ctx.lineWidth = 1.3;
      ctx.fillRect(inX, inY, inW, inH);
      ctx.strokeRect(inX, inY, inW, inH);
      ctx.fillStyle = b.isBound ? "#065f46" : "#991b1b";
      ctx.font = `700 10.5px ${st.fontFamily}`;
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillText(`Complex Binding E_b (${b.isBound ? "Bound" : "Unbound"})`, inX + 8, inY + 7);
      ctx.fillStyle = "#1f1b16";
      ctx.font = `700 11.5px ${st.fontFamily}`;
      drawSci(ctx, `${formatDefectSciCanvas(b.labelAB)}: E_{b} = ${b.ebEv >= 0 ? "+" : ""}${b.ebEv.toFixed(3)} eV`, inX + 8, inY + 25);
      ctx.fillStyle = "#5e5449";
      ctx.font = `600 9.5px ${st.fontFamily}`;
      drawSci(ctx, `= E_{f}(${formatDefectSciCanvas(b.labelA)}) + E_{f}(${formatDefectSciCanvas(b.labelB)}) − E_{f}(${formatDefectSciCanvas(b.labelAB)})`, inX + 8, inY + 41);
      ctx.restore();
    }

    return { panels, plotMeta: { view: "rich_poor", g, shown, regimes } };
  }

  // --------------------------------------------------------------------------
  // 8. Tab 5 Renderer: Dual-Mode Charged Defects (CTL Lower Envelope) & E-Field
  // --------------------------------------------------------------------------
  function drawTab5FermiOrField(ctx, S, st, active, vp, dims, helpers) {
    const { cssW, cssH, padL, padT, legW, legFontPx, useRightOutsideLeg } = dims;
    const fieldPts = active.filter(c => Number.isFinite(c.paramVal) && (c.paramSource === "EXTERNAL_EFIELD" || S.summary?.hasFieldSweep));
    const hasCharged = Boolean(S.ctlResult?.hasChargedStates);
    const mode = S.tab5Mode === "efield"
      ? "efield"
      : (S.tab5Mode === "ctl" ? "ctl" : (fieldPts.length >= 2 && !hasCharged ? "efield" : "ctl"));

    const padB = 64;
    const padR = useRightOutsideLeg ? (legW + 26) : 28;
    const pw = Math.max(230, cssW - padL - padR);
    const ph = Math.max(240, cssH - padT - padB);

    if (mode === "efield" && fieldPts.length) {
      // Electric-Field Sweep E_f(E_z) or ΔE_f(E_z) = E_f(E_z) - E_f(0)
      const regimes = getDynamicRegimes(S);
      const actReg = regimes.find(r => r.key === S.selectedRegimeKey) || regimes[regimes.length - 1] || { label: S.rightLabel || "Right", evalCase: c => c.efAtRight };
      const byDef = new Map();
      fieldPts.forEach(c => {
        const k = c.defectLabel || "Case";
        if (!byDef.has(k)) byDef.set(k, []);
        byDef.get(k).push(c);
      });
      const xsAll = fieldPts.map(c => c.paramVal);
      const xLoIn = Math.min(...xsAll), xHiIn = Math.max(...xsAll);
      const xPad = Math.max(0.05, (xHiIn - xLoIn) * 0.08);
      const ysAll = [];
      const series = [];
      byDef.forEach((arr, defKey) => {
        arr.sort((a, b) => a.paramVal - b.paramVal);
        const refZero = arr.find(a => Math.abs(a.paramVal) < 1e-6) || arr[0];
        const refE = actReg.evalCase(refZero) ?? refZero.efAtRight ?? 0;
        const pts = arr.map(a => {
          const val = actReg.evalCase(a) ?? a.efAtRight;
          const yv = S.showFieldDelta ? (val - refE) : val;
          ysAll.push(yv);
          return { x: a.paramVal, y: yv, rec: a };
        });
        series.push({ label: defKey, sciLabel: formatDefectSciCanvas(defKey), color: arr[0].color, dash: arr[0].dash, pts });
      });
      const yMinR = Math.min(...ysAll), yMaxR = Math.max(...ysAll);
      const yPad = Math.max(0.05, (yMaxR - yMinR) * 0.14);
      const yBaseFieldLbl = S.formulaMode === "eq1_paper" ? `E_{defect} (eV) [${actReg.label}]` : `E_{f} (eV) [${actReg.label}]`;
      const g = helpers.drawBoxAxes(
        ctx, padL, padT, pw, ph, xLoIn - xPad, xHiIn + xPad, yMinR - yPad, yMaxR + yPad,
        `${S.fieldAxisName} (${S.fieldAxisUnit})`,
        S.showFieldDelta ? "ΔE_{f} = E_{f}(E_{z}) − E_{f}(0) (eV)" : yBaseFieldLbl,
        `${getReducedHostSci(S)} Formation Energy vs Electric Field`, st,
        { vp, xTicks: 6, yTicks: 6, zeroXLine: true }
      );
      const panels = [{ key: "A", px: g.px, py: g.py, pw: g.pw, ph: g.ph, zoomX: true, zoomY: true, baseX: [xLoIn - xPad, xHiIn + xPad], baseY: [yMinR - yPad, yMaxR + yPad], label: "E-Field Sweep" }];
      const screenPts = [];
      ctx.save(); ctx.beginPath(); ctx.rect(g.px, g.py, g.pw, g.ph); ctx.clip();
      series.forEach(sr => {
        const poly = sr.pts.map(p => [g.toX(p.x), g.toY(p.y)]);
        ctx.strokeStyle = sr.color; ctx.lineWidth = st.lineWidth || 2.1; ctx.setLineDash(sr.dash || []);
        ctx.beginPath();
        poly.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p[0], p[1]) : ctx.lineTo(p[0], p[1])));
        ctx.stroke(); ctx.setLineDash([]);
        poly.forEach(p => {
          ctx.fillStyle = sr.color;
          ctx.beginPath(); ctx.arc(p[0], p[1], 3.8, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 1.2; ctx.stroke();
        });
        if (global.PlotLegendPlacer) global.PlotLegendPlacer.samplePolyline(poly, g.px, g.py, g.pw, g.ph, screenPts, 10);
      });
      ctx.restore();
      const sLeg = series.map(sr => ({ label: sr.label, sciLabel: sr.sciLabel, color: sr.color, dash: sr.dash }));
      if (useRightOutsideLeg) helpers.drawLegendBox(ctx, g.px + g.pw + 14, g.py + 8, legW, sLeg, st, g.px, g.py, g.pw, g.ph);
      else if (global.PlotLegendPlacer) {
        const bh = sLeg.length * Math.max(16, Math.round(legFontPx * 1.48)) + 10;
        const pos = global.PlotLegendPlacer.findBestPos(g.px, g.py, g.pw, g.ph, legW, bh, screenPts, { prefer: "tr", pad: 7 });
        helpers.drawLegendBox(ctx, pos.x, pos.y, legW, sLeg, st, g.px, g.py, g.pw, g.ph);
      }
      return { panels, plotMeta: { view: "field_sweep", subMode: "efield", g, series } };
    }

    // Charged Defects Lower-Envelope & Exact CTL Diagram E_f(E_F)
    const ctl = S.ctlResult;
    const eGap = Math.max(0.2, Number(S.hostEgapEv) || ctl?.eGap || 2.0);
    const families = ctl?.families || [];
    const xPadBand = Math.max(0.12, eGap * 0.08);
    const xLo = -xPadBand, xHi = eGap + xPadBand;

    const ysAll = [];
    families.forEach(fam => {
      fam.segments.forEach(seg => { ysAll.push(seg.y0, seg.y1); });
      if (!fam.segments.length && fam.states.length) {
        const st0 = fam.states[0];
        ysAll.push(st0.efAtEf0, st0.efAtEf0 + st0.q * eGap);
      }
    });
    const yMinR = ysAll.length ? Math.min(...ysAll) : 0;
    const yMaxR = ysAll.length ? Math.max(...ysAll) : 4;
    const yPad = Math.max(0.35, (yMaxR - yMinR) * 0.14);
    const yLo = Math.floor((yMinR - yPad) * 4) / 4;
    const yHi = Math.ceil((yMaxR + yPad) * 4) / 4;

    const regimes = getDynamicRegimes(S);
    const actReg = regimes.find(r => r.key === S.selectedRegimeKey) || regimes[regimes.length - 1] || { label: S.rightLabel || "Right" };
    const g = helpers.drawBoxAxes(
      ctx, padL, padT + 4, pw, ph - 4, xLo, xHi, yLo, yHi,
      "Fermi Level E_{F} − E_{VBM} (eV)", "Formation Energy E_{f} (eV)",
      `${getReducedHostSci(S)} Charged Defects & CTLs [${actReg.label}, E_{g} = ${eGap.toFixed(2)} eV]`,
      st, { vp, xTicks: 6, yTicks: 6 }
    );
    const panels = [{
      key: "A", px: g.px, py: g.py, pw: g.pw, ph: g.ph,
      zoomX: true, zoomY: true, baseX: [xLo, xHi], baseY: [yLo, yHi],
      label: "Charged Defect CTL Diagram"
    }];

    ctx.save();
    ctx.beginPath();
    ctx.rect(g.px, g.py, g.pw, g.ph);
    ctx.clip();

    // Shade VBM (E_F < 0) and CBM (E_F > E_g)
    const xVbm = g.toX(0), xCbm = g.toX(eGap);
    if (xVbm > g.px) {
      ctx.fillStyle = "rgba(30, 64, 175, 0.11)";
      ctx.fillRect(g.px, g.py, Math.max(0, xVbm - g.px), g.ph);
    }
    if (xCbm < g.px + g.pw) {
      ctx.fillStyle = "rgba(180, 83, 9, 0.11)";
      ctx.fillRect(xCbm, g.py, Math.max(0, g.px + g.pw - xCbm), g.ph);
    }

    // VBM & CBM vertical band-edge lines
    ctx.strokeStyle = "#334155";
    ctx.lineWidth = 1.25;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(xVbm, g.py); ctx.lineTo(xVbm, g.py + g.ph);
    ctx.moveTo(xCbm, g.py); ctx.lineTo(xCbm, g.py + g.ph);
    ctx.stroke();
    ctx.setLineDash([]);

    // VBM / CBM band-edge labels
    ctx.font = `700 10px ${st.fontFamily}`;
    ctx.fillStyle = "#1e3a8a";
    ctx.textAlign = "right";
    ctx.textBaseline = "top";
    if (xVbm > g.px + 22) ctx.fillText("VBM", xVbm - 4, g.py + 6);
    ctx.fillStyle = "#92400e";
    ctx.textAlign = "left";
    if (xCbm < g.px + g.pw - 22) ctx.fillText("CBM", xCbm + 4, g.py + 6);

    // Optional E_f = 0 line
    if (g.yLo < 0 && g.yHi > 0) {
      const y0 = g.toY(0);
      ctx.strokeStyle = "rgba(100,116,139,0.45)";
      ctx.lineWidth = 1.0;
      ctx.setLineDash([3, 3]);
      ctx.beginPath(); ctx.moveTo(g.px, y0); ctx.lineTo(g.px + g.pw, y0); ctx.stroke();
      ctx.setLineDash([]);
    }

    // Self-consistent equilibrium Fermi level E_F^eq(T) line (when available!)
    if (S.neutralityResult && Number.isFinite(S.neutralityResult.efEq) && S.neutralityResult.efEq >= g.xLo && S.neutralityResult.efEq <= g.xHi) {
      const xEq = g.toX(S.neutralityResult.efEq);
      ctx.strokeStyle = "#0f766e";
      ctx.lineWidth = 1.6;
      ctx.setLineDash([6, 3]);
      ctx.beginPath(); ctx.moveTo(xEq, g.py); ctx.lineTo(xEq, g.py + g.ph); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = "#065f46";
      ctx.font = `700 10px ${st.fontFamily}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      drawSci(ctx, `E_{F}^{eq}(${S.neutralityResult.tempK}K) = ${S.neutralityResult.efEq.toFixed(2)}`, xEq, g.py + 8);
    }

    // Draw each defect family: faint dashed state extensions + bold solid lower envelope + CTL markers!
    const screenPts = [];
    const ctlCalloutBoxes = [];
    families.forEach(fam => {
      // Faint dashed extensions of constituent charge states
      if (fam.states.length >= 2) {
        ctx.save();
        ctx.strokeStyle = fam.color;
        ctx.globalAlpha = 0.24;
        ctx.lineWidth = 1.1;
        ctx.setLineDash([3, 4]);
        fam.states.forEach(stQ => {
          const sx1 = g.toX(0), sy1 = g.toY(stQ.efAtEf0);
          const sx2 = g.toX(eGap), sy2 = g.toY(stQ.efAtEf0 + stQ.q * eGap);
          ctx.beginPath(); ctx.moveTo(sx1, sy1); ctx.lineTo(sx2, sy2); ctx.stroke();
        });
        ctx.restore();
      }

      // Bold lower envelope segments
      ctx.strokeStyle = fam.color;
      ctx.lineWidth = Math.max(2.3, st.lineWidth || 2.3);
      ctx.setLineDash([]);
      fam.segments.forEach(seg => {
        const sx1 = g.toX(seg.x0), sy1 = g.toY(seg.y0);
        const sx2 = g.toX(seg.x1), sy2 = g.toY(seg.y1);
        ctx.beginPath(); ctx.moveTo(sx1, sy1); ctx.lineTo(sx2, sy2); ctx.stroke();
        if (global.PlotLegendPlacer) global.PlotLegendPlacer.samplePolyline([[sx1, sy1], [sx2, sy2]], g.px, g.py, g.pw, g.ph, screenPts, 8);
        // Subtle slope charge tag at segment midpoint if segment is wide enough
        if (Math.hypot(sx2 - sx1, sy2 - sy1) > 36) {
          const mx = (sx1 + sx2) * 0.5, my = (sy1 + sy2) * 0.5 - 9;
          const qTxt = seg.q > 0 ? `+${seg.q}` : `${seg.q}`;
          ctx.fillStyle = fam.color;
          ctx.font = `700 9.5px ${st.fontFamily}`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(qTxt, mx, Math.max(g.py + 12, Math.min(g.py + g.ph - 12, my)));
        }
      });

      // Exact CTL markers & vertical guide lines
      fam.transitions.forEach(tr => {
        const tx = g.toX(tr.epsEv), ty = g.toY(tr.efAtEps);
        // Vertical dashed drop-line to X-axis
        ctx.save();
        ctx.strokeStyle = fam.color;
        ctx.globalAlpha = 0.55;
        ctx.lineWidth = 1.1;
        ctx.setLineDash([2, 3]);
        ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(tx, g.py + g.ph); ctx.stroke();
        ctx.restore();

        // Crisp CTL marker circle
        ctx.fillStyle = fam.color;
        ctx.beginPath(); ctx.arc(tx, ty, 4.8, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 1.5;
        ctx.stroke();

        // Non-overlapping CTL callout pill
        const lbl = `${tr.pairLabel} ${tr.epsEv.toFixed(2)}`;
        ctx.font = `700 9.5px ${st.fontFamily}`;
        const tw = ctx.measureText(lbl).width + 8;
        const th = 14;
        let lx = Math.max(g.px + tw * 0.5 + 4, Math.min(g.px + g.pw - tw * 0.5 - 4, tx));
        let ly = ty - 16;
        if (ly < g.py + 14) ly = ty + 16;
        for (const prev of ctlCalloutBoxes) {
          if (Math.abs(prev.x - lx) < (prev.w + tw) * 0.52 && Math.abs(prev.y - ly) < 16) {
            ly = (ly < ty ? ty + 17 : ty - 17);
          }
        }
        ctlCalloutBoxes.push({ x: lx, y: ly, w: tw, h: th });
        ctx.fillStyle = "rgba(255, 253, 249, 0.94)";
        ctx.strokeStyle = fam.color;
        ctx.lineWidth = 0.9;
        ctx.fillRect(lx - tw * 0.5, ly - th * 0.5, tw, th);
        ctx.strokeRect(lx - tw * 0.5, ly - th * 0.5, tw, th);
        ctx.fillStyle = "#1f1b16";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(lbl, lx, ly);
      });
    });
    ctx.restore();

    const famLeg = families.map(f => ({
      label: f.baseName,
      sciLabel: formatDefectSciCanvas(f.baseName),
      color: f.color,
      dash: [],
      width: 2.3
    }));
    if (useRightOutsideLeg) {
      helpers.drawLegendBox(ctx, g.px + g.pw + 14, g.py + 8, legW, famLeg, st, g.px, g.py, g.pw, g.ph);
    } else if (famLeg.length && global.PlotLegendPlacer) {
      const bh = famLeg.length * Math.max(16, Math.round(legFontPx * 1.48)) + 10;
      const pos = global.PlotLegendPlacer.findBestPos(g.px, g.py, g.pw, g.ph, legW, bh, screenPts, { prefer: "tr", pad: 7 });
      helpers.drawLegendBox(ctx, pos.x, pos.y, legW, famLeg, st, g.px, g.py, g.pw, g.ph);
    }

    return { panels, plotMeta: { view: "field_sweep", subMode: "ctl", g, families, eGap } };
  }

  // --------------------------------------------------------------------------
  // 9. Tab 6 Renderer: Arrhenius c(T) vs T / 1000/T + Charge Neutrality & Δμ_X
  // --------------------------------------------------------------------------
  function drawTab6ConcTemp(ctx, S, st, active, vp, dims, helpers) {
    const { cssW, cssH, padL, padT, legW, legItems, legFontPx, useRightOutsideLeg } = dims;
    const mode = S.concPlotMode || "arrhenius_T"; // "arrhenius_T" | "arrhenius_invT" | "conc_muX"
    const padB = 64;
    const padR = useRightOutsideLeg ? (legW + 26) : 28;
    const pw = Math.max(230, cssW - padL - padR);
    const ph = Math.max(240, cssH - padT - padB);
    const is2D = !(S.concDimMode === "3d" || (S.concDimMode !== "2d" && S.pristines[0]?.is2DSlab === false));
    const unitSci = is2D ? "cm^{-2}" : "cm^{-3}";

    if (mode === "conc_muX") {
      const T = Math.max(10, Number(S.tempK) || 1000);
      const nSite = Math.max(1, Number(S.concNSite) || (is2D ? 1e15 : 1e22));
      const gD = Math.max(1e-4, Number(S.concDegeneracy) || 1);
      const dSvib = Number(S.concDSvibKb) || 0;
      const kB = 8.617333262e-5;
      const baseLog = Math.log10(nSite * gD) + dSvib / Math.LN10;
      const yAll = [];
      active.forEach(c => {
        const l1 = baseLog - Math.max(-2, c.efStdAtLeft ?? 0) / (kB * T * Math.LN10);
        const l2 = baseLog - Math.max(-2, c.efStdAtRight ?? 0) / (kB * T * Math.LN10);
        yAll.push(l1, l2);
      });
      const yLo = Math.max(-20, Math.floor(Math.min(...yAll) - 1));
      const yHi = Math.min(25, Math.ceil(Math.max(...yAll) + 1));
      const g = helpers.drawBoxAxes(
        ctx, padL, padT, pw, ph, S.muMin, S.muMax, yLo, yHi,
        `Δμ_{${S.axisElement}} (eV)`, `log_{10} c(T=${T} K) (${unitSci})`,
        `${getReducedHostSci(S)} Equilibrium Concentration vs Δμ_{${S.axisElement}} (T = ${T} K)`,
        st, { vp, xTicks: 6, yTicks: 6 }
      );
      const panels = [{ key: "A", px: g.px, py: g.py, pw: g.pw, ph: g.ph, zoomX: true, zoomY: true, baseX: [S.muMin, S.muMax], baseY: [yLo, yHi], label: "c(T) vs Δμ_X" }];
      const screenPts = [];
      ctx.save(); ctx.beginPath(); ctx.rect(g.px, g.py, g.pw, g.ph); ctx.clip();
      active.forEach(c => {
        const x1 = Math.max(g.xLo, S.clipAtBound ? c.xStart : S.muMin), x2 = Math.min(g.xHi, S.muMax);
        if (x2 <= x1) return;
        const f1 = c.evalStdAtMuX(x1), f2 = c.evalStdAtMuX(x2);
        const y1 = baseLog - Math.max(-2, f1) / (kB * T * Math.LN10);
        const y2 = baseLog - Math.max(-2, f2) / (kB * T * Math.LN10);
        const sx1 = g.toX(x1), sy1 = g.toY(y1), sx2 = g.toX(x2), sy2 = g.toY(y2);
        ctx.strokeStyle = c.color; ctx.lineWidth = c.width || st.lineWidth || 2.1; ctx.setLineDash(c.dash || []);
        ctx.beginPath(); ctx.moveTo(sx1, sy1); ctx.lineTo(sx2, sy2); ctx.stroke(); ctx.setLineDash([]);
        if (global.PlotLegendPlacer) global.PlotLegendPlacer.samplePolyline([[sx1, sy1], [sx2, sy2]], g.px, g.py, g.pw, g.ph, screenPts, 10);
      });
      ctx.restore();
      if (useRightOutsideLeg) helpers.drawLegendBox(ctx, g.px + g.pw + 14, g.py + 8, legW, legItems, st, g.px, g.py, g.pw, g.ph);
      else if (global.PlotLegendPlacer) {
        const bh = legItems.length * Math.max(16, Math.round(legFontPx * 1.48)) + 10;
        const pos = global.PlotLegendPlacer.findBestPos(g.px, g.py, g.pw, g.ph, legW, bh, screenPts, { prefer: "tr", pad: 7 });
        helpers.drawLegendBox(ctx, pos.x, pos.y, legW, legItems, st, g.px, g.py, g.pw, g.ph);
      }
      return { panels, plotMeta: { view: "conc_temp", subMode: "conc_muX", g, active } };
    }

    // Arrhenius c(T) vs T or 1000/T (with optional Self-Consistent Charge Neutrality carriers n(T), p(T)!)
    const arr = S.arrheniusResult;
    if (!arr || !arr.series || !arr.series.length) {
      ctx.fillStyle = "#5c493c";
      ctx.font = `600 13px ${st.fontFamily}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("Load a dataset or demo to compute Arrhenius defect concentrations c(T).", cssW / 2, cssH / 2);
      return { panels: [], plotMeta: { view: "conc_temp" } };
    }

    const isInvT = mode === "arrhenius_invT";
    const xLo = isInvT ? (1000 / arr.tMax) : arr.tMin;
    const xHi = isInvT ? (1000 / arr.tMin) : arr.tMax;
    const yAll = [];
    arr.series.forEach(sr => sr.pts.forEach(p => { if (Number.isFinite(p.log10c) && p.log10c > -25) yAll.push(p.log10c); }));
    if (arr.useNeutrality) {
      arr.nCurve.forEach(p => { if (Number.isFinite(p.log10c) && p.log10c > -25) yAll.push(p.log10c); });
      arr.pCurve.forEach(p => { if (Number.isFinite(p.log10c) && p.log10c > -25) yAll.push(p.log10c); });
    }
    const yLo = yAll.length ? Math.max(-20, Math.floor(Math.min(...yAll) - 1)) : 0;
    const yHi = yAll.length ? Math.min(25, Math.ceil(Math.max(...yAll) + 1.5)) : 16;

    const topPad = padT + 4;
    const xLbl = isInvT ? "1000 / T (K^{-1})" : "Temperature T (K)";
    const titleStr = arr.useNeutrality
      ? `${getReducedHostSci(S)} Self-Consistent Arrhenius c(T) & Carriers`
      : `${getReducedHostSci(S)} Arrhenius Defect Concentration c(T)`;
    const g = helpers.drawBoxAxes(
      ctx, padL, topPad, pw, ph - (topPad - padT), xLo, xHi, yLo, yHi,
      xLbl, `log_{10} c(T) (${unitSci})`, titleStr, st, { vp, xTicks: 6, yTicks: 6 }
    );
    const panels = [{
      key: "A", px: g.px, py: g.py, pw: g.pw, ph: g.ph,
      zoomX: true, zoomY: true, baseX: [xLo, xHi], baseY: [yLo, yHi],
      label: isInvT ? "Arrhenius (1000/T)" : "Arrhenius c(T)"
    }];

    ctx.save();
    ctx.beginPath();
    ctx.rect(g.px, g.py, g.pw, g.ph);
    ctx.clip();

    // Top inner reference T ticks for 1000/T Arrhenius plot (never collides with title above frame!)
    if (isInvT) {
      ctx.save();
      ctx.font = `600 9.5px ${st.fontFamily}`;
      ctx.fillStyle = "#5e5449";
      ctx.strokeStyle = "#94a3b8";
      ctx.lineWidth = 1.0;
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      [1500, 1200, 1000, 750, 500, 350].forEach(Tk => {
        const xv = 1000 / Tk;
        if (xv > g.xLo + 0.08 && xv < g.xHi - 0.08) {
          const sx = g.toX(xv);
          ctx.beginPath();
          ctx.moveTo(sx, g.py);
          ctx.lineTo(sx, g.py + 5);
          ctx.stroke();
          ctx.fillText(`${Tk}K`, sx, g.py + 6);
        }
      });
      ctx.restore();
    }

    // Active synthesis temperature vertical line
    const xCurT = isInvT ? (1000 / Math.max(1, S.tempK)) : S.tempK;
    if (xCurT >= g.xLo && xCurT <= g.xHi) {
      const sxT = g.toX(xCurT);
      ctx.strokeStyle = "rgba(180, 83, 9, 0.72)";
      ctx.lineWidth = 1.3;
      ctx.setLineDash([4, 3]);
      ctx.beginPath(); ctx.moveTo(sxT, g.py); ctx.lineTo(sxT, g.py + g.ph); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = "#92400e";
      ctx.font = `700 10px ${st.fontFamily}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      ctx.fillText(`T = ${S.tempK} K`, sxT, isInvT ? (g.py + 21) : (g.py + 6));
    }

    const screenPts = [];
    const drawCurve = (pts, color, dash, width) => {
      const poly = pts.map(p => [g.toX(isInvT ? p.invT1000 : p.T), g.toY(p.log10c)]);
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.setLineDash(dash || []);
      ctx.beginPath();
      poly.forEach((pt, idx) => (idx === 0 ? ctx.moveTo(pt[0], pt[1]) : ctx.lineTo(pt[0], pt[1])));
      ctx.stroke();
      ctx.setLineDash([]);
      if (global.PlotLegendPlacer) global.PlotLegendPlacer.samplePolyline(poly, g.px, g.py, g.pw, g.ph, screenPts, 10);
    };

    arr.series.forEach(sr => drawCurve(sr.pts, sr.color, sr.dash, st.lineWidth || 2.1));
    const arrLeg = arr.series.map(sr => ({
      label: sr.label,
      sciLabel: formatDefectSciCanvas(sr.label),
      color: sr.color,
      dash: sr.dash || [],
      width: st.lineWidth || 2.1
    }));

    if (arr.useNeutrality) {
      drawCurve(arr.nCurve, "#0284c7", [6, 3], 2.0);
      drawCurve(arr.pCurve, "#dc2626", [2, 3], 2.0);
      arrLeg.push(
        { label: "n (e⁻)", sciLabel: "n (e^{-})", color: "#0284c7", dash: [6, 3], width: 2.0 },
        { label: "p (h⁺)", sciLabel: "p (h^{+})", color: "#dc2626", dash: [2, 3], width: 2.0 }
      );
    }
    ctx.restore();

    if (useRightOutsideLeg) {
      helpers.drawLegendBox(ctx, g.px + g.pw + 14, g.py + 8, legW, arrLeg, st, g.px, g.py, g.pw, g.ph);
    } else if (arrLeg.length && global.PlotLegendPlacer) {
      const bh = arrLeg.length * Math.max(16, Math.round(legFontPx * 1.48)) + 10;
      const pos = global.PlotLegendPlacer.findBestPos(g.px, g.py, g.pw, g.ph, legW, bh, screenPts, { prefer: "br", pad: 7 });
      helpers.drawLegendBox(ctx, pos.x, pos.y, legW, arrLeg, st, g.px, g.py, g.pw, g.ph);
    }

    return { panels, plotMeta: { view: "conc_temp", subMode: mode, g, arr, isInvT } };
  }

  global.FE_PRO_PLOTS = {
    formatDefectSciCanvas,
    formatDefectSciHtml,
    getDynamicRegimes,
    placeNonOverlappingLabels,
    drawTab1ChemPot,
    drawTab2StabilityPolygon,
    drawTab3FinalAndEf,
    drawTab4RichPoor,
    drawTab5FermiOrField,
    drawTab6ConcTemp
  };
})(typeof window !== "undefined" ? window : self);
