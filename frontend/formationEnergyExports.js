// ============================================================================
// Formation Energy & Chemical Potential Studio — Publication Export Suite (v451)
//
// Provides publication-grade manuscript exports for all 6 sub-tabs:
//   1. True Vector SVG Export (Canvas2D -> SVG vector recording context, 0 raster!)
//   2. High-DPI PNG Export (300 DPI & 600 DPI journal print resolution)
//   3. 4-Sheet Excel Workbook (.xlsx):
//        Sheet 1: Formation_E_Conc
//        Sheet 2: ChemPot_Vertices
//        Sheet 3: CASTEP_Audit_Log
//        Sheet 4: Sweep_Curves
//   4. LaTeX booktabs Table (.tex) — copy or download
//   5. Printable HTML / PDF Thermodynamic Report (with embedded Vector SVG!)
// ============================================================================

(function (global) {
  "use strict";

  function escXml(s) {
    return String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function fmtNum(v, d = 3) {
    if (!Number.isFinite(v)) return "—";
    return Math.abs(v) < 0.5 * Math.pow(10, -d) ? (0).toFixed(d) : v.toFixed(d);
  }

  // --------------------------------------------------------------------------
  // 1. Faithful Canvas-2D-to-Vector-SVG Recording Context (Zero Rasterization!)
  // --------------------------------------------------------------------------
  class SvgCanvasContext2D {
    constructor(width, height) {
      this.width = width;
      this.height = height;
      this._measureCanvas = document.createElement("canvas");
      this._measureCtx = this._measureCanvas.getContext("2d");

      this._defs = [];
      this._elements = [];
      this._clipSeq = 0;
      this._path = [];
      this._curX = 0;
      this._curY = 0;
      this._stateStack = [];

      // Canvas2D state properties
      this.fillStyle = "#000000";
      this.strokeStyle = "#000000";
      this.lineWidth = 1;
      this.lineCap = "butt";
      this.lineJoin = "miter";
      this.globalAlpha = 1;
      this.font = '12px "Times New Roman", Times, Georgia, serif';
      this.textAlign = "left";
      this.textBaseline = "alphabetic";
      this._lineDash = [];
      this._transform = [1, 0, 0, 1, 0, 0]; // [a, b, c, d, e, f]
      this._clipId = null;
    }

    _cloneState() {
      return {
        fillStyle: this.fillStyle,
        strokeStyle: this.strokeStyle,
        lineWidth: this.lineWidth,
        lineCap: this.lineCap,
        lineJoin: this.lineJoin,
        globalAlpha: this.globalAlpha,
        font: this.font,
        textAlign: this.textAlign,
        textBaseline: this.textBaseline,
        _lineDash: [...this._lineDash],
        _transform: [...this._transform],
        _clipId: this._clipId
      };
    }

    save() {
      this._stateStack.push(this._cloneState());
    }

    restore() {
      const prev = this._stateStack.pop();
      if (!prev) return;
      Object.assign(this, prev);
    }

    setTransform(a, b, c, d, e, f) {
      // Ignore HiDPI uniform scale when recording SVG in CSS coordinate space
      if (b === 0 && c === 0 && e === 0 && f === 0 && Math.abs(a - d) < 1e-6 && a > 0) {
        this._transform = [1, 0, 0, 1, 0, 0];
      } else {
        this._transform = [a, b, c, d, e, f];
      }
    }

    _mulTransform(m) {
      const [a1, b1, c1, d1, e1, f1] = this._transform;
      const [a2, b2, c2, d2, e2, f2] = m;
      this._transform = [
        a1 * a2 + c1 * b2,
        b1 * a2 + d1 * b2,
        a1 * c2 + c1 * d2,
        b1 * c2 + d1 * d2,
        a1 * e2 + c1 * f2 + e1,
        b1 * e2 + d1 * f2 + f1
      ];
    }

    translate(tx, ty) { this._mulTransform([1, 0, 0, 1, tx, ty]); }
    scale(sx, sy) { this._mulTransform([sx, 0, 0, sy, 0, 0]); }
    rotate(rad) {
      const c = Math.cos(rad), s = Math.sin(rad);
      this._mulTransform([c, s, -s, c, 0, 0]);
    }

    setLineDash(arr) { this._lineDash = Array.isArray(arr) ? arr.filter(v => Number.isFinite(v) && v >= 0) : []; }
    getLineDash() { return [...this._lineDash]; }

    measureText(text) {
      this._measureCtx.font = this.font;
      return this._measureCtx.measureText(String(text ?? ""));
    }

    _transformAttr() {
      const [a, b, c, d, e, f] = this._transform;
      const isId = Math.abs(a - 1) < 1e-6 && Math.abs(b) < 1e-6 && Math.abs(c) < 1e-6 && Math.abs(d - 1) < 1e-6 && Math.abs(e) < 1e-6 && Math.abs(f) < 1e-6;
      if (isId) return "";
      return ` transform="matrix(${a.toFixed(5)} ${b.toFixed(5)} ${c.toFixed(5)} ${d.toFixed(5)} ${e.toFixed(3)} ${f.toFixed(3)})"`;
    }

    _clipAttr() {
      return this._clipId ? ` clip-path="url(#${this._clipId})"` : "";
    }

    _alphaAttr() {
      return this.globalAlpha < 0.999 ? ` opacity="${this.globalAlpha.toFixed(3)}"` : "";
    }

    _strokeAttrs() {
      const dash = this._lineDash.length ? ` stroke-dasharray="${this._lineDash.map(n => Number(n).toFixed(2)).join(",")}"` : "";
      const cap = this.lineCap && this.lineCap !== "butt" ? ` stroke-linecap="${this.lineCap}"` : "";
      const join = this.lineJoin && this.lineJoin !== "miter" ? ` stroke-linejoin="${this.lineJoin}"` : "";
      return ` stroke="${escXml(this.strokeStyle)}" stroke-width="${Number(this.lineWidth || 1).toFixed(2)}"${dash}${cap}${join}`;
    }

    beginPath() { this._path = []; }
    moveTo(x, y) { this._path.push(`M ${x.toFixed(2)} ${y.toFixed(2)}`); this._curX = x; this._curY = y; }
    lineTo(x, y) { this._path.push(`L ${x.toFixed(2)} ${y.toFixed(2)}`); this._curX = x; this._curY = y; }
    closePath() { this._path.push("Z"); }

    rect(x, y, w, h) {
      this._path.push(`M ${x.toFixed(2)} ${y.toFixed(2)} h ${w.toFixed(2)} v ${h.toFixed(2)} h ${(-w).toFixed(2)} Z`);
    }

    roundRect(x, y, w, h, r) {
      const rad = Math.max(0, Math.min(Number(r) || 0, Math.abs(w) * 0.5, Math.abs(h) * 0.5));
      if (rad < 0.1) { this.rect(x, y, w, h); return; }
      this._path.push(
        `M ${(x + rad).toFixed(2)} ${y.toFixed(2)} ` +
        `H ${(x + w - rad).toFixed(2)} A ${rad.toFixed(2)} ${rad.toFixed(2)} 0 0 1 ${(x + w).toFixed(2)} ${(y + rad).toFixed(2)} ` +
        `V ${(y + h - rad).toFixed(2)} A ${rad.toFixed(2)} ${rad.toFixed(2)} 0 0 1 ${(x + w - rad).toFixed(2)} ${(y + h).toFixed(2)} ` +
        `H ${(x + rad).toFixed(2)} A ${rad.toFixed(2)} ${rad.toFixed(2)} 0 0 1 ${x.toFixed(2)} ${(y + h - rad).toFixed(2)} ` +
        `V ${(y + rad).toFixed(2)} A ${rad.toFixed(2)} ${rad.toFixed(2)} 0 0 1 ${(x + rad).toFixed(2)} ${y.toFixed(2)} Z`
      );
    }

    arc(cx, cy, r, startAngle, endAngle, ccw = false) {
      const sweep = ccw ? (startAngle - endAngle) : (endAngle - startAngle);
      if (Math.abs(sweep) >= Math.PI * 2 - 1e-4) {
        // Full circle via two 180-degree arcs
        const x1 = cx + r, y1 = cy;
        const x2 = cx - r, y2 = cy;
        this._path.push(`M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${r.toFixed(2)} ${r.toFixed(2)} 0 1 0 ${x2.toFixed(2)} ${y2.toFixed(2)} A ${r.toFixed(2)} ${r.toFixed(2)} 0 1 0 ${x1.toFixed(2)} ${y1.toFixed(2)} Z`);
      } else {
        const sx = cx + r * Math.cos(startAngle), sy = cy + r * Math.sin(startAngle);
        const ex = cx + r * Math.cos(endAngle), ey = cy + r * Math.sin(endAngle);
        const large = Math.abs(sweep) > Math.PI ? 1 : 0;
        const sweepFlag = ccw ? 0 : 1;
        this._path.push(`${this._path.length ? "L" : "M"} ${sx.toFixed(2)} ${sy.toFixed(2)} A ${r.toFixed(2)} ${r.toFixed(2)} 0 ${large} ${sweepFlag} ${ex.toFixed(2)} ${ey.toFixed(2)}`);
      }
    }

    clip() {
      if (!this._path.length) return;
      const cid = `feClip_${++this._clipSeq}`;
      const d = this._path.join(" ");
      this._defs.push(`<clipPath id="${cid}"${this._clipAttr()}><path d="${d}"${this._transformAttr()}/></clipPath>`);
      this._clipId = cid;
    }

    fill() {
      if (!this._path.length) return;
      const d = this._path.join(" ");
      this._elements.push(`<path d="${d}" fill="${escXml(this.fillStyle)}" stroke="none"${this._alphaAttr()}${this._transformAttr()}${this._clipAttr()}/>`);
    }

    stroke() {
      if (!this._path.length) return;
      const d = this._path.join(" ");
      this._elements.push(`<path d="${d}" fill="none"${this._strokeAttrs()}${this._alphaAttr()}${this._transformAttr()}${this._clipAttr()}/>`);
    }

    fillRect(x, y, w, h) {
      this._elements.push(`<rect x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${Math.max(0, w).toFixed(2)}" height="${Math.max(0, h).toFixed(2)}" fill="${escXml(this.fillStyle)}" stroke="none"${this._alphaAttr()}${this._transformAttr()}${this._clipAttr()}/>`);
    }

    strokeRect(x, y, w, h) {
      this._elements.push(`<rect x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${Math.max(0, w).toFixed(2)}" height="${Math.max(0, h).toFixed(2)}" fill="none"${this._strokeAttrs()}${this._alphaAttr()}${this._transformAttr()}${this._clipAttr()}/>`);
    }

    _parseFont() {
      const f = String(this.font || "12px serif");
      const weightM = f.match(/\b(bold|bolder|lighter|[1-9]00)\b/i);
      const italicM = f.match(/\b(italic|oblique)\b/i);
      const sizeM = f.match(/([\d.]+)\s*px\b/i);
      const sizePx = sizeM ? parseFloat(sizeM[1]) : 12;
      const family = sizeM ? f.slice(sizeM.index + sizeM[0].length).trim() : '"Times New Roman", Times, Georgia, serif';
      return {
        weight: weightM ? weightM[1] : "400",
        style: italicM ? italicM[1] : "normal",
        sizePx,
        family: family || '"Times New Roman", Times, Georgia, serif'
      };
    }

    fillText(text, x, y) {
      const str = String(text ?? "");
      if (!str) return;
      const fp = this._parseFont();
      let anchor = "start";
      if (this.textAlign === "center") anchor = "middle";
      else if (this.textAlign === "right" || this.textAlign === "end") anchor = "end";

      // Convert Canvas textBaseline reliably to y-offset so SVG renders identically in Inkscape, Illustrator & Chrome!
      let dy = 0;
      if (this.textBaseline === "top" || this.textBaseline === "hanging") dy = fp.sizePx * 0.82;
      else if (this.textBaseline === "middle") dy = fp.sizePx * 0.34;
      else if (this.textBaseline === "bottom" || this.textBaseline === "ideographic") dy = -fp.sizePx * 0.18;

      const styleAttr = fp.style !== "normal" ? ` font-style="${fp.style}"` : "";
      const weightAttr = fp.weight !== "400" ? ` font-weight="${fp.weight}"` : "";
      this._elements.push(
        `<text x="${x.toFixed(2)}" y="${(y + dy).toFixed(2)}" fill="${escXml(this.fillStyle)}" font-family="${escXml(fp.family)}" font-size="${fp.sizePx.toFixed(2)}"${weightAttr}${styleAttr} text-anchor="${anchor}" xml:space="preserve"${this._alphaAttr()}${this._transformAttr()}${this._clipAttr()}>${escXml(str)}</text>`
      );
    }

    toSvgString() {
      const defsStr = this._defs.length ? `<defs>\n  ${this._defs.join("\n  ")}\n</defs>\n` : "";
      return (
        `<?xml version="1.0" encoding="UTF-8"?>\n` +
        `<svg xmlns="http://www.w3.org/2000/svg" width="${this.width}" height="${this.height}" viewBox="0 0 ${this.width} ${this.height}">\n` +
        defsStr +
        this._elements.join("\n") +
        `\n</svg>\n`
      );
    }
  }

  // --------------------------------------------------------------------------
  // 2. Vector SVG & High-DPI PNG Exporters (All 6 Sub-Tabs!)
  // --------------------------------------------------------------------------
  function buildFeStudioSvgString() {
    const S = global.FE_STUDIO_STATE;
    if (!S || !S.cases.length) return null;
    const cssW = 980;
    const cssH = 540;
    const svgCtx = new SvgCanvasContext2D(cssW, cssH);
    const virtualCanvas = {
      width: cssW,
      height: cssH,
      style: { width: `${cssW}px`, height: `${cssH}px` },
      getContext: () => svgCtx
    };
    if (typeof global._feDrawMainCanvas === "function") {
      global._feDrawMainCanvas(virtualCanvas, 1);
    }
    return svgCtx.toSvgString();
  }

  function exportFeStudioSVG() {
    const S = global.FE_STUDIO_STATE;
    if (!S || !S.cases.length) {
      if (typeof global.showToast === "function") global.showToast("Load a dataset or demo first to export Vector SVG.", "warn");
      return;
    }
    const svgStr = buildFeStudioSvgString();
    if (!svgStr) return;
    const blob = new Blob([svgStr], { type: "image/svg+xml;charset=utf-8" });
    const fname = `${S.summary?.hostFormula || "Material"}_Formation_Energy_${S.activeView}.svg`;
    if (typeof global.triggerBlobDownload === "function") global.triggerBlobDownload(blob, fname);
    if (typeof global.showToast === "function") global.showToast(`Exported true Vector SVG (${fname})!`, "success");
    return svgStr;
  }

  function exportFeStudioPNGDpi(dpi = 600) {
    const S = global.FE_STUDIO_STATE;
    if (!S || !S.cases.length) {
      if (typeof global.showToast === "function") global.showToast("Load a dataset or demo first to export PNG.", "warn");
      return null;
    }
    const targetDpi = Math.max(150, Math.min(600, Number(dpi) || 600));
    const scale = targetDpi / 96; // 300 DPI -> 3.125x, 600 DPI -> 6.25x!
    const off = document.createElement("canvas");
    if (typeof global._feDrawMainCanvas === "function") {
      global._feDrawMainCanvas(off, scale);
    }
    const dataUrl = off.toDataURL("image/png");
    const fname = `${S.summary?.hostFormula || "Material"}_Formation_Energy_${S.activeView}_${targetDpi}DPI.png`;
    const a = document.createElement("a");
    a.href = dataUrl;
    a.download = fname;
    a.click();
    if (typeof global.showToast === "function") {
      global.showToast(`Exported ${targetDpi} DPI publication PNG (${off.width}×${off.height} px)!`, "success");
    }
    return { width: off.width, height: off.height, dpi: targetDpi, filename: fname };
  }

  // --------------------------------------------------------------------------
  // 3. Publication 4-Sheet Excel (.xlsx) Workbook Builder
  // --------------------------------------------------------------------------
  function buildFeFourSheetData() {
    const S = global.FE_STUDIO_STATE;
    const regimes = global.FE_PRO_PLOTS ? global.FE_PRO_PLOTS.getDynamicRegimes(S) : [];
    const concUnit = (S.concDimMode === "3d" || (S.concDimMode !== "2d" && S.pristines[0]?.is2DSlab === false)) ? "cm-3" : "cm-2";

    // Sheet 1: Formation_E_Conc (All dynamic regimes + charge/CTL/concentration + binding summary)
    const s1Headers = [
      "Defect_Label", "Base_Defect", "Stability_Rank", "Charge_q", "DeltaV_align_eV", "E_corr_eV",
      "Delta_n", "E_total_eV", "Host_Scale_Nsc",
      ...regimes.map(r => `Ef_${r.label.replace(/\s+/g, "_")}_eV`),
      `Conc_T${S.tempK}K_${concUnit}`, "Log10_Conc"
    ];
    const s1Rows = S.cases.map(c => {
      const dnText = Object.entries(c.deltaN || {}).map(([el, v]) => `${v > 0 ? "+" : ""}${v}${el}`).join(" ") || "0";
      const regVals = regimes.map(r => {
        const v = r.evalCase(c);
        return Number.isFinite(v) ? Number(v.toFixed(4)) : "";
      });
      return [
        c.defectLabel,
        c.baseDefect || (global.FE_PHYSICS_ENGINE ? global.FE_PHYSICS_ENGINE.extractBaseDefectName(c.defectLabel) : c.defectLabel),
        c.stabRank ?? "",
        c.chargeQ || 0,
        Number((c.dVAlign || 0).toFixed(4)),
        Number((c.eCorrQ || 0).toFixed(4)),
        dnText,
        Number.isFinite(c.eDefVal) ? Number(c.eDefVal.toFixed(6)) : "",
        c.hostScale || 1,
        ...regVals,
        Number.isFinite(c.concVal) && c.concVal > 0 ? Number(c.concVal.toExponential(3)) : 0,
        Number.isFinite(c.concLog10) ? Number(c.concLog10.toFixed(3)) : ""
      ];
    });
    // Append CTL & Binding summary block cleanly below Sheet 1 rows if present
    if (S.ctlResult?.families?.some(f => f.transitions.length)) {
      s1Rows.push([]);
      s1Rows.push(["--- Charge Transition Levels (CTLs) ---", "Base_Defect", "Transition", "eps_eV_vs_VBM", "Ef_at_CTL_eV", "Classification"]);
      S.ctlResult.families.forEach(f => {
        f.transitions.forEach(tr => {
          s1Rows.push(["CTL", f.baseName, tr.pairLabel, Number(tr.epsEv.toFixed(4)), Number(tr.efAtEps.toFixed(4)), tr.role]);
        });
      });
    }
    if (S.bindingResult) {
      const b = S.bindingResult;
      s1Rows.push([]);
      s1Rows.push(["--- Defect Complex Binding Energy ---", "Complex_AB", "Constituent_A", "Constituent_B", "E_b_eV", "Verdict"]);
      s1Rows.push(["Binding", b.labelAB, b.labelA, b.labelB, Number(b.ebEv.toFixed(4)), b.isBound ? "Bound (Exothermic)" : "Unbound (Repulsive)"]);
    }

    // Sheet 2: ChemPot_Vertices (Elemental μ⁰, Gas Δμ(T,p), Stability Vertices, Competing Phases)
    const sr = S.stabilityResult;
    const verts = sr?.vertices || [];
    const s2Headers = [
      "Category", "Species_or_Phase", "Reference_Phase", "mu0_eV_or_dHf_fu",
      "Gas_dMu_Tp_eV", "Slope_a", "Offset_b",
      ...verts.map(v => `dMu_${v.label.replace(/\s+/g, "_")}_eV`),
      "Source"
    ];
    const s2Rows = [];
    Object.entries(S.elementRefs || {}).forEach(([el, r]) => {
      const spec = typeof global._feGetElementCrystalSpec === "function" ? global._feGetElementCrystalSpec(el) : { title: "Ref" };
      s2Rows.push([
        "Element", el, spec.title, Number((r.mu0 || 0).toFixed(5)),
        Number((r.gasShiftEv || 0).toFixed(5)),
        Number((r.slopeA || 0).toFixed(4)), Number((r.constB || 0).toFixed(4)),
        ...verts.map(v => Number(((v.dmu?.[el]) ?? 0).toFixed(4))),
        r.source || ""
      ]);
    });
    (S.competingPhases || []).forEach(p => {
      s2Rows.push([
        "Competing_Phase", p.formula, p.name || p.formula,
        Number.isFinite(p.dHfPerFu) ? Number(p.dHfPerFu.toFixed(4)) : "",
        "", "", "",
        ...verts.map(() => ""),
        p.source || ""
      ]);
    });

    // Sheet 3: CASTEP_Audit_Log (Raw CASTEP Parsed Energies & Consistency Audit)
    const s3Headers = [
      "Role", "Case_Name", "Formula", "Total_Atoms", "Host_Scale_Nsc",
      "Final_E_eV", "Est_0K_eV", "Free_E_eV", "FiniteBasis_E_eV", "Disp_E_eV",
      "XC_Functional", "Cutoff_eV", "KMesh", "SPECIES_POT", "Converged", "Audit_Status"
    ];
    const s3Rows = [];
    const pushAuditRec = (role, r) => {
      const f = (v) => Number.isFinite(v) ? Number(v.toFixed(6)) : "";
      const st = r.scfFailed ? "SCF_FAILED" : (r.geomMaxIterHit ? "GEOM_MAX_ITER" : (r.converged ? "OK" : "CHECK"));
      s3Rows.push([
        role, r.name || "", r.formula || "", r.totalAtoms || 0, r.hostScale || 1,
        f(r.energyEv), f(r.zeroKEv), f(r.freeEv), f(r.corrEv), f(r.dispEv),
        r.xcCode || r.functional || "", r.cutoffEv ?? "", r.kmesh || "", r.potSignature || "",
        r.converged ? "Yes" : "No", st
      ]);
    };
    S.pristines.forEach(p => pushAuditRec("Pristine_Host", p));
    S.cases.forEach(c => pushAuditRec("Defect_Case", c));
    Object.entries(S.elementRefs || {}).forEach(([el, r]) => {
      if (r.refRec) pushAuditRec(`Element_Ref_${el}`, r.refRec);
    });
    const ar = S.auditReport || { critical: [], warnings: [], passed: [] };
    s3Rows.push([]);
    s3Rows.push(["Audit_Summary", `Critical: ${ar.critical.length}`, `Warnings: ${ar.warnings.length}`, `Passed: ${ar.passed.join("; ")}`]);
    ar.critical.forEach(m => s3Rows.push(["CRITICAL_ALERT", m]));
    ar.warnings.forEach(m => s3Rows.push(["WARNING", m]));

    // Sheet 4: Sweep_Curves (Δμ_X Sweep + CTL Lower Envelope + Arrhenius c(T))
    const active = S.cases.filter(c => c.checked && Number.isFinite(c.efAtRight));
    const s4Headers = [
      `dMu_${S.axisElement}_eV`,
      ...active.map(c => `Ef_${c.defectLabel}_eV`),
      "|", "T_Kelvin", "Inv1000_T_K-1",
      ...(S.arrheniusResult?.series || []).map(sr => `log10c_${sr.label}_${concUnit}`)
    ];
    const nPts = 41;
    const arrPts = S.arrheniusResult?.temps || [];
    const maxRows = Math.max(nPts, arrPts.length);
    const s4Rows = [];
    for (let i = 0; i < maxRows; i++) {
      const row = [];
      if (i < nPts) {
        const x = S.muMin + (S.muMax - S.muMin) * (i / Math.max(1, nPts - 1));
        row.push(Number(x.toFixed(4)));
        active.forEach(c => row.push((S.clipAtBound && x < c.xStart - 1e-4) ? "" : Number(c.evalAtMuX(x).toFixed(4))));
      } else {
        row.push("", ...active.map(() => ""));
      }
      row.push("|");
      if (i < arrPts.length) {
        const T = arrPts[i];
        row.push(Number(T.toFixed(1)), Number((1000 / T).toFixed(4)));
        (S.arrheniusResult?.series || []).forEach(sr => {
          const pt = sr.pts[i];
          row.push(pt && Number.isFinite(pt.log10c) ? Number(pt.log10c.toFixed(3)) : "");
        });
      } else {
        row.push("", "", ...(S.arrheniusResult?.series || []).map(() => ""));
      }
      s4Rows.push(row);
    }

    return [
      { name: "Formation_E_Conc", headers: s1Headers, rows: s1Rows },
      { name: "ChemPot_Vertices", headers: s2Headers, rows: s2Rows },
      { name: "CASTEP_Audit_Log", headers: s3Headers, rows: s3Rows },
      { name: "Sweep_Curves", headers: s4Headers, rows: s4Rows }
    ];
  }

  function exportFeStudioXLSXPro() {
    const S = global.FE_STUDIO_STATE;
    if (!S || !S.cases.length) {
      if (typeof global.showToast === "function") global.showToast("Load a dataset or demo first to export Excel.", "warn");
      return null;
    }
    const sheets = buildFeFourSheetData();
    if (typeof global.buildXlsxBlob !== "function") {
      if (typeof global.exportFeStudioCSV === "function") global.exportFeStudioCSV();
      return sheets;
    }
    const blob = global.buildXlsxBlob(sheets);
    const fname = `${S.summary?.hostFormula || "Material"}_Formation_Energy_4Sheets.xlsx`;
    if (blob && typeof global.triggerBlobDownload === "function") {
      global.triggerBlobDownload(blob, fname);
      if (typeof global.showToast === "function") {
        global.showToast(`Exported 4-sheet Excel workbook (${sheets.map(s => s.name).join(", ")})!`, "success");
      }
    }
    return { sheets, blob, filename: fname };
  }

  // --------------------------------------------------------------------------
  // 4. LaTeX booktabs Table Generator (.tex)
  // --------------------------------------------------------------------------
  function defectToLatex(lbl) {
    let s = String(lbl || "").trim();
    // Handle charge suffix +2, -1, 2+, ^+1
    let sup = "";
    const ch1 = s.match(/^(.*?)([+-])(\d+)$/);
    const ch2 = !ch1 && s.match(/^(.*?)\^\{?([0-9]*[+-]|[+-][0-9]*|0)\}?$/);
    if (ch1 && /_/.test(ch1[1])) {
      s = ch1[1];
      sup = `^{${ch1[3]}${ch1[2]}}`;
    } else if (ch2) {
      s = ch2[1];
      sup = `^{${ch2[2]}}`;
    }
    const m = s.match(/^([A-Za-z0-9]+)_\{?([A-Za-z0-9]+)\}?$/);
    if (m) {
      const base = m[1] === "V" ? "V" : `\\mathrm{${m[1]}}`;
      return `$${base}_{\\mathrm{${m[2]}}}${sup}$`;
    }
    return `$\\mathrm{${s.replace(/_/g, "\\_")}}${sup ? sup : ""}$`.replace(/\$\$/g, "$");
  }

  function escLatex(s) {
    return String(s ?? "")
      .replace(/\\/g, "\\textbackslash{}")
      .replace(/([%&#_{}])/g, "\\$1")
      .replace(/\$/g, "\\$");
  }

  function buildFeLatexBooktabs() {
    const S = global.FE_STUDIO_STATE;
    if (!S || !S.cases.length) return "";
    const regimes = (global.FE_PRO_PLOTS ? global.FE_PRO_PLOTS.getDynamicRegimes(S) : []).slice(0, 5);
    const hostF = S.summary?.hostFormula || "Host";
    const is2D = !(S.concDimMode === "3d" || (S.concDimMode !== "2d" && S.pristines[0]?.is2DSlab === false));
    const cUnitTex = is2D ? "\\mathrm{cm}^{-2}" : "\\mathrm{cm}^{-3}";
    const colSpec = `l c ${regimes.map(() => "r").join(" ")} r`;

    const lines = [
      `% Auto-generated by CASTEP Formation Energy & Chemical Potential Studio`,
      `% Requires \\usepackage{booktabs} in preamble`,
      `\\begin{table}[htbp]`,
      `\\centering`,
      `\\caption{Calculated defect formation energies $E_f$ (eV) and equilibrium concentrations $c(${S.tempK}\\,\\mathrm{K})$ ($${cUnitTex}$) in ${escLatex(hostF)} across thermodynamic stability regimes.}`,
      `\\label{tab:fe_${hostF.toLowerCase().replace(/[^a-z0-9]/g, "")}}`,
      `\\begin{tabular}{${colSpec}}`,
      `\\toprule`,
      `Defect & $q$ & ${regimes.map(r => `$E_f$ (${escLatex(r.label)}, eV)`).join(" & ")} & $c(${S.tempK}\\,\\mathrm{K})$ ($${cUnitTex}$) \\\\`,
      `\\midrule`
    ];

    S.cases.filter(c => c.checked).forEach(c => {
      const qStr = c.chargeQ > 0 ? `$+${c.chargeQ}$` : (c.chargeQ < 0 ? `$${c.chargeQ}$` : "$0$");
      const rVals = regimes.map(r => {
        const v = r.evalCase(c);
        return Number.isFinite(v) ? `$${v.toFixed(3)}$` : "---";
      });
      let cTex = "---";
      if (Number.isFinite(c.concVal) && c.concVal > 0) {
        const exp = Math.floor(Math.log10(c.concVal));
        const man = c.concVal / Math.pow(10, exp);
        cTex = `$${man.toFixed(2)}\\times 10^{${exp}}$`;
      }
      lines.push(`${defectToLatex(c.defectLabel)} & ${qStr} & ${rVals.join(" & ")} & ${cTex} \\\\`);
    });

    lines.push(`\\bottomrule`, `\\end{tabular}`, `\\end{table}`);

    // Append Charge Transition Levels sub-table if charged defects exist!
    const ctlFams = (S.ctlResult?.families || []).filter(f => f.transitions.length > 0);
    if (ctlFams.length) {
      lines.push(
        "",
        `\\begin{table}[htbp]`,
        `\\centering`,
        `\\caption{Thermodynamic charge transition levels $\\varepsilon(q_1/q_2)$ referenced to the VBM ($E_g = ${(S.hostEgapEv || 2.0).toFixed(2)}\\,\\mathrm{eV}$).}`,
        `\\begin{tabular}{l c r r l}`,
        `\\toprule`,
        `Defect & $(q_1/q_2)$ & $\\varepsilon$ vs. VBM (eV) & $E_g - \\varepsilon$ (eV) & Character \\\\`,
        `\\midrule`
      );
      ctlFams.forEach(f => {
        f.transitions.forEach(tr => {
          lines.push(`${defectToLatex(f.baseName)} & $${tr.pairLabel}$ & $${tr.epsEv.toFixed(2)}$ & $${tr.distFromCbm.toFixed(2)}$ & ${escLatex(tr.role)} \\\\`);
        });
      });
      lines.push(`\\bottomrule`, `\\end{tabular}`, `\\end{table}`);
    }

    return lines.join("\n") + "\n";
  }

  async function copyFeStudioLatex() {
    const tex = buildFeLatexBooktabs();
    if (!tex) {
      if (typeof global.showToast === "function") global.showToast("Load data first to generate LaTeX table.", "warn");
      return "";
    }
    try {
      await navigator.clipboard.writeText(tex);
      if (typeof global.showToast === "function") global.showToast("Copied LaTeX booktabs table to clipboard!", "success");
    } catch (_) {
      exportFeStudioLatex();
    }
    return tex;
  }

  function exportFeStudioLatex() {
    const S = global.FE_STUDIO_STATE;
    const tex = buildFeLatexBooktabs();
    if (!tex) return "";
    const blob = new Blob([tex], { type: "application/x-tex;charset=utf-8" });
    const fname = `${S.summary?.hostFormula || "Material"}_Formation_Energy_Table.tex`;
    if (typeof global.triggerBlobDownload === "function") global.triggerBlobDownload(blob, fname);
    if (typeof global.showToast === "function") global.showToast(`Downloaded LaTeX booktabs table (${fname})!`, "success");
    return tex;
  }

  // --------------------------------------------------------------------------
  // 5. Printable HTML / PDF Thermodynamic Report (With Embedded Vector SVG!)
  // --------------------------------------------------------------------------
  function buildFePrintableReportHtml() {
    const S = global.FE_STUDIO_STATE;
    if (!S || !S.cases.length) return "";
    const svgStr = buildFeStudioSvgString() || "";
    const regimes = (global.FE_PRO_PLOTS ? global.FE_PRO_PLOTS.getDynamicRegimes(S) : []).slice(0, 5);
    const hostF = S.summary?.hostFormula || "Host";
    const is2D = !(S.concDimMode === "3d" || (S.concDimMode !== "2d" && S.pristines[0]?.is2DSlab === false));
    const concUnit = is2D ? "cm⁻²" : "cm⁻³";
    const ar = S.auditReport || { critical: [], warnings: [], passed: [] };
    const auditHtml = ar.critical.length
      ? `<div class="audit err"><strong>Critical Alerts:</strong> ${ar.critical.map(escXml).join(" • ")}</div>`
      : ar.warnings.length
        ? `<div class="audit warn"><strong>Warnings:</strong> ${ar.warnings.map(escXml).join(" • ")}</div>`
        : `<div class="audit ok"><strong>CASTEP Consistency Auditor Passed:</strong> ${ar.passed.length ? ar.passed.map(escXml).join(" · ") : "Consistent settings verified"}</div>`;

    const ctlFams = (S.ctlResult?.families || []).filter(f => f.transitions.length > 0);
    const ctlHtml = ctlFams.length
      ? `<h2>Charge Transition Levels ε(q₁/q₂) (E<sub>g</sub> = ${(S.hostEgapEv || 2.0).toFixed(2)} eV)</h2>
         <table><thead><tr><th>Defect</th><th>(q₁/q₂)</th><th>ε vs VBM (eV)</th><th>E<sub>g</sub> − ε (eV)</th><th>Classification</th></tr></thead><tbody>
         ${ctlFams.flatMap(f => f.transitions.map(tr =>
           `<tr><td><strong>${escXml(f.baseName)}</strong></td><td>${escXml(tr.pairLabel)}</td><td>${tr.epsEv.toFixed(3)}</td><td>${tr.distFromCbm.toFixed(3)}</td><td>${escXml(tr.role)}</td></tr>`
         )).join("")}
         </tbody></table>`
      : "";

    const bindHtml = S.bindingResult
      ? `<h2>Defect Complex Binding Energy</h2>
         <p><strong>${escXml(S.bindingResult.labelAB)}</strong> from <strong>${escXml(S.bindingResult.labelA)}</strong> + <strong>${escXml(S.bindingResult.labelB)}</strong>:
         E<sub>b</sub> = ${S.bindingResult.efA.toFixed(3)} + ${S.bindingResult.efB.toFixed(3)} − ${S.bindingResult.efAB.toFixed(3)} = <strong>${S.bindingResult.ebEv.toFixed(3)} eV</strong>
         (${S.bindingResult.isBound ? "Thermodynamically bound" : "Unbound / repulsive"}).</p>`
      : "";

    const neutHtml = S.neutralityResult
      ? `<h2>Self-Consistent Charge Neutrality (T = ${S.neutralityResult.tempK} K)</h2>
         <p>Equilibrium Fermi Level <strong>E<sub>F</sub><sup>eq</sup> = ${S.neutralityResult.efEq.toFixed(3)} eV</strong> (${escXml(S.neutralityResult.carrierType)}) ·
         n = ${S.neutralityResult.nConc.toExponential(2)} ${concUnit} · p = ${S.neutralityResult.pConc.toExponential(2)} ${concUnit}</p>`
      : "";

    return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"/>
<title>Thermodynamic Report — ${escXml(hostF)}</title>
<style>
  body { font-family: "Georgia", "Times New Roman", serif; color:#1f1b16; background:#fbf7f0; margin:0; padding:24px; }
  .sheet { max-width:980px; margin:0 auto; background:#ffffff; border:1px solid #e4d8c8; border-radius:12px; padding:28px 32px; }
  .top { display:flex; justify-content:space-between; align-items:flex-start; border-bottom:2px solid #b45309; padding-bottom:12px; margin-bottom:16px; }
  h1 { margin:0; font-size:22px; color:#1f1b16; }
  .sub { font-size:12.5px; color:#5e5449; margin-top:4px; }
  h2 { font-size:15px; color:#92400e; margin:18px 0 8px; border-bottom:1px solid #efe7da; padding-bottom:4px; }
  .kpis { display:grid; grid-template-columns:repeat(4,1fr); gap:10px; margin:12px 0; }
  .kpi { background:#fbf7f0; border:1px solid #e4d8c8; border-radius:8px; padding:9px 11px; }
  .kpi-lbl { font-size:11px; color:#5e5449; font-weight:700; }
  .kpi-val { font-size:15px; color:#1f1b16; font-weight:800; margin-top:3px; }
  .audit { padding:8px 12px; border-radius:8px; font-size:12px; margin-bottom:12px; }
  .audit.ok { background:#ecfdf5; border:1px solid #a7f3d0; color:#065f46; }
  .audit.warn { background:#fef3c7; border:1px solid #fcd34d; color:#92400e; }
  .audit.err { background:#fef2f2; border:1px solid #fca5a5; color:#991b1b; }
  .fig { border:1px solid #e4d8c8; border-radius:8px; padding:10px; background:#fff; text-align:center; }
  .fig svg { max-width:100%; height:auto; }
  table { width:100%; border-collapse:collapse; font-size:11.5px; margin-top:6px; }
  th, td { border:1px solid #e4d8c8; padding:6px 8px; text-align:left; }
  th { background:#fbf7f0; color:#1f1b16; font-weight:700; }
  .print-btn { background:#b45309; color:#fff; border:none; border-radius:7px; padding:7px 14px; font-weight:700; cursor:pointer; }
  @media print { body { background:#fff; padding:0; } .sheet { border:none; padding:0; } .print-btn { display:none; } }
</style></head>
<body><div class="sheet">
  <div class="top">
    <div>
      <h1>CASTEP Defect Thermodynamics &amp; Formation Energy Report</h1>
      <div class="sub">Host: <strong>${escXml(hostF)}</strong> · Generated ${new Date().toISOString().slice(0, 16).replace("T", " ")} UTC · Active View: ${escXml(S.activeView)}</div>
    </div>
    <button class="print-btn" onclick="window.print()">🖨️ Print / Save PDF</button>
  </div>
  ${auditHtml}
  <div class="kpis">
    <div class="kpi"><div class="kpi-lbl">Host Enthalpy ΔH_f</div><div class="kpi-val">${fmtNum(S.summary?.dHfPerFu, 2)} eV/f.u.</div></div>
    <div class="kpi"><div class="kpi-lbl">#1 Most Stable Defect</div><div class="kpi-val">${escXml(S.summary?.bestCaseLabel || "—")} (${fmtNum(S.summary?.bestMinEf, 3)} eV)</div></div>
    <div class="kpi"><div class="kpi-lbl">Synthesis Temp T</div><div class="kpi-val">${S.tempK} K (${concUnit})</div></div>
    <div class="kpi"><div class="kpi-lbl">Band Gap / Fermi E_F</div><div class="kpi-val">E_g=${(S.hostEgapEv || 2.0).toFixed(2)}, E_F=${(S.fermiEv || 0).toFixed(2)} eV</div></div>
  </div>
  <h2>Publication Vector Figure (${escXml(S.activeView)})</h2>
  <div class="fig">${svgStr}</div>
  <h2>Defect Formation Energies &amp; Equilibrium Concentrations</h2>
  <table>
    <thead><tr><th>Defect</th><th>q</th><th>Δn</th>${regimes.map(r => `<th>E<sub>f</sub> (${escXml(r.label)}, eV)</th>`).join("")}<th>c(${S.tempK} K) (${concUnit})</th></tr></thead>
    <tbody>
      ${S.cases.filter(c => c.checked).map(c => {
        const dn = Object.entries(c.deltaN || {}).map(([e, v]) => `${v > 0 ? "+" : ""}${v}${e}`).join(", ") || "0";
        const cStr = Number.isFinite(c.concVal) && c.concVal > 0 ? c.concVal.toExponential(2) : "0";
        return `<tr><td><strong>${escXml(c.defectLabel)}</strong></td><td>${c.chargeQ || 0}</td><td>${escXml(dn)}</td>${regimes.map(r => `<td>${fmtNum(r.evalCase(c), 3)}</td>`).join("")}<td>${cStr}</td></tr>`;
      }).join("")}
    </tbody>
  </table>
  ${ctlHtml}
  ${bindHtml}
  ${neutHtml}
</div></body></html>`;
  }

  function exportFePrintableReport() {
    const html = buildFePrintableReportHtml();
    if (!html) {
      if (typeof global.showToast === "function") global.showToast("Load data first to generate Printable Report.", "warn");
      return "";
    }
    const win = window.open("", "_blank");
    if (win) {
      win.document.open();
      win.document.write(html);
      win.document.close();
    } else {
      const blob = new Blob([html], { type: "text/html;charset=utf-8" });
      if (typeof global.triggerBlobDownload === "function") global.triggerBlobDownload(blob, "Formation_Energy_Report.html");
    }
    if (typeof global.showToast === "function") global.showToast("Opened Printable HTML/PDF Thermodynamic Report!", "success");
    return html;
  }

  global.FE_EXPORT_SUITE = {
    SvgCanvasContext2D,
    buildFeStudioSvgString,
    exportFeStudioSVG,
    exportFeStudioPNGDpi,
    buildFeFourSheetData,
    exportFeStudioXLSXPro,
    buildFeLatexBooktabs,
    copyFeStudioLatex,
    exportFeStudioLatex,
    buildFePrintableReportHtml,
    exportFePrintableReport
  };
  global.exportFeStudioSVG = exportFeStudioSVG;
  global.exportFeStudioPNGDpi = exportFeStudioPNGDpi;
  global.exportFeStudioXLSXPro = exportFeStudioXLSXPro;
  global.copyFeStudioLatex = copyFeStudioLatex;
  global.exportFeStudioLatex = exportFeStudioLatex;
  global.exportFePrintableReport = exportFePrintableReport;
})(typeof window !== "undefined" ? window : self);
