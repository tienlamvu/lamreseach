// ============================================================================
// VaspAn — Analysis Panes & Publication Plot Orchestrator (v394)
// Powers all VASP Post-Processing & Analysis tabs inside the CastAn-style shell:
//   • Band & PDOS (Band Only / DOS Only / Combined Band+PDOS + Fat-Bands)
//   • m* & Spin/Valley (Parabolic Effective Mass, SOC/Valley Split, Stoner I·N(EF))
//   • Optical Properties (ε1/ε2, Absorption α, n/k, Reflectivity R & EELS L)
//   • AIMD (T(t) & E(t), MSD, RDF g(r), COM-Subtracted VACF & VDOS)
//   • Magnetism & Elastic (Site Mx/My/Mz + 6×6 Cij Heatmap + Born Stability + VRH)
//   • Potential & Polarization (LOCPOT V(z), Work Function Φ / Janus ΔΦ, Berry P)
//   • Charge Density Difference Δρ (3-File CHGCAR 1D Integral + 2D Slice + 3D Cloud)
//   • SCF & Ionic Convergence (OSZICAR / OUTCAR)
//   • Multi-Run Series Comparator (Compare runs vs Strain / E-field / Doping)
// ============================================================================

(function (global) {
  "use strict";

  function _esc(s) {
    return String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  function _fmt(v, dec = 3, fallback = "—") {
    return (v != null && Number.isFinite(v)) ? Number(v).toFixed(dec) : fallback;
  }

  // Render active analysis pane whenever user switches pane, updates dataset, or tweaks controls
  function renderActivePane(paneId, appState) {
    const P = global.VASPAN_PLOTS;
    if (!P || !appState || !appState.dataset) return;
    if (paneId === "electronic") renderBandDosPane(appState);
    else if (paneId === "transport") renderTransportSpinPane(appState);
    else if (paneId === "optics") renderOpticsPane(appState);
    else if (paneId === "aimd") renderAimdPane(appState);
    else if (paneId === "magelastic") renderMagElasticPane(appState);
    else if (paneId === "potential") renderPotentialPane(appState);
    else if (paneId === "chdiff") renderChdiffPane(appState);
    else if (paneId === "convergence") renderConvergencePane(appState);
    else if (paneId === "multirun") renderMultiRunPane(appState);
  }

  // ---------- 1. BAND STRUCTURE, FAT-BANDS & DOS / PDOS ----------
  function renderBandDosPane(appState) {
    const P = global.VASPAN_PLOTS;
    const ds = appState.dataset;
    const bs = ds.band;
    const dos = ds.dos;
    const layout = document.getElementById("vaspan-elec-layout")?.value || "joint";
    const eMin = parseFloat(document.getElementById("vaspan-elec-emin")?.value) || -4;
    const eMax = parseFloat(document.getElementById("vaspan-elec-emax")?.value) || 4;
    const fatMode = document.getElementById("vaspan-elec-fat")?.value || "d";
    const pdosMode = document.getElementById("vaspan-elec-pdos-mode")?.value || "orbitals";

    const strip = document.getElementById("vaspan-elec-summary");
    if (strip) {
      const sm = bs?.summary;
      const gapTxt = !sm ? "—" : (sm.isMetallic ? "Metallic (0.00 eV)" : `${sm.gap.toFixed(3)} eV (${sm.isDirect ? "Direct" : "Indirect"})`);
      const vbmTxt = sm && !sm.isMetallic ? `${sm.up.vbm.E.toFixed(3)} eV` : "—";
      const cbmTxt = sm && !sm.isMetallic ? `${sm.up.cbm.E.toFixed(3)} eV` : "—";
      strip.innerHTML = `
        <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">Band Gap E<sub>g</sub></div><div class="vaspan-metric-val">${gapTxt}</div></div>
        <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">Fermi Level E<sub>F</sub></div><div class="vaspan-metric-val">${_fmt(ds.efermi, 3)} eV</div></div>
        <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">VBM / CBM (E−E<sub>F</sub>)</div><div class="vaspan-metric-val">${vbmTxt} / ${cbmTxt}</div></div>
        <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">DOS at E<sub>F</sub> N(E<sub>F</sub>)</div><div class="vaspan-metric-val">${_fmt(dos?.nEfTot, 2)} st/eV</div></div>
        <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">d-Band Center ε<sub>d</sub></div><div class="vaspan-metric-val">${dos?.dBandCenter != null ? dos.dBandCenter.toFixed(2) + " eV" : "N/A"}</div></div>
      `;
    }

    const wrap = document.getElementById("vaspan-elec-grid");
    const bandCard = document.getElementById("vaspan-band-card");
    const dosCard = document.getElementById("vaspan-dos-card");
    if (wrap && bandCard && dosCard) {
      wrap.className = layout === "joint" ? "vaspan-plot-grid-banddos" : "vaspan-plot-grid-1";
      bandCard.style.display = layout === "dos" ? "none" : "flex";
      dosCard.style.display = layout === "band" ? "none" : "flex";
    }

    // Band Structure Plot
    if (bs && layout !== "dos") {
      const series = [];
      const kMax = bs.kDist[bs.kDist.length - 1] || 1;
      const proW = bs.procar?.weights;
      const fatColor = fatMode === "d" ? "#b45309" : (fatMode === "p" ? "#0f766e" : "#7c3aed");

      bs.bandsUp.forEach((bRow, bi) => {
        const fw = (fatMode !== "none" && proW && proW[bi]) ? proW[bi].map(w => w[fatMode] || 0) : null;
        series.push({
          x: bs.kDist,
          y: bRow,
          color: bs.ispin === 2 ? "#1d4ed8" : "#1e293b",
          lw: 1.7,
          breakOnRepeat: true,
          fatWeights: fw,
          label: bi === 0 ? (bs.ispin === 2 ? "Spin ↑" : "Bands (E−E_F)") : null
        });
      });
      if (bs.bandsDn) {
        bs.bandsDn.forEach((bRow, bi) => {
          series.push({
            x: bs.kDist,
            y: bRow,
            color: "#dc2626",
            lw: 1.5,
            dash: [5, 3],
            breakOnRepeat: true,
            label: bi === 0 ? "Spin ↓" : null
          });
        });
      }
      const legend = [];
      if (bs.ispin === 2) {
        legend.push({ label: "Spin ↑ (Majority)", color: "#1d4ed8" });
        legend.push({ label: "Spin ↓ (Minority)", color: "#dc2626", dash: [5, 3] });
      } else {
        legend.push({ label: "Kohn-Sham Bands", color: "#1e293b" });
      }
      if (fatMode !== "none" && proW) legend.push({ label: `Fat-Band (${fatMode}-orbital)`, color: fatColor });

      const sm = bs.summary?.up;
      const anns = [];
      const shaded = [];
      if (sm && !bs.summary.isMetallic) {
        anns.push({ x: bs.kDist[sm.vbm.kIdx], y: sm.vbm.E, color: "#1d4ed8", text: `VBM (${sm.vbm.E.toFixed(2)})`, dy: 14 });
        anns.push({ x: bs.kDist[sm.cbm.kIdx], y: sm.cbm.E, color: "#dc2626", text: `CBM (${sm.cbm.E.toFixed(2)})`, dy: -10 });
        shaded.push({ y1: sm.vbm.E, y2: sm.cbm.E, fill: "rgba(245,158,11,0.09)" });
      }

      const expRows = bs.kDist.map((kd, ik) => [kd, ...bs.bandsUp.slice(0, 8).map(b => b[ik])]);
      P.drawXYPlot("vaspan-band-canvas", {
        title: `Electronic Band Structure — ${ds.formula}`,
        xLabel: "Wave Vector k-Path",
        yLabel: "Energy E − E_F (eV)",
        xMin: 0, xMax: kMax, yMin: eMin, yMax: eMax,
        customXTicks: bs.ticks,
        vLines: bs.ticks.map(t => ({ x: t.x, color: "#94a3b8", lw: 1.0 })),
        hLines: [{ y: 0, color: "#b45309", dash: [5, 4], lw: 1.2, label: "E_F" }],
        shadedRects: shaded,
        annotations: anns,
        series, legend,
        exportData: { headers: ["k_dist", ...bs.bandsUp.slice(0, 8).map((_, i) => `Band_${i + 1}_eV`)], rows: expRows }
      });
    }

    // DOS & PDOS Plot (vertical energy axis aligned with Band Structure when side-by-side!)
    if (dos && layout !== "band") {
      const series = [];
      const maskIdx = [];
      for (let i = 0; i < dos.E.length; i++) if (dos.E[i] >= eMin - 0.2 && dos.E[i] <= eMax + 0.2) maskIdx.push(i);
      const sub = arr => maskIdx.map(i => arr[i]);
      const eSub = sub(dos.E);
      const tUp = sub(dos.totUp);
      const tDn = dos.totDn ? sub(dos.totDn).map(v => -v) : null;
      const maxD = Math.max(...tUp, ...(tDn ? tDn.map(Math.abs) : [0]), 1.0) * 1.15;

      if (layout === "joint") {
        // Horizontal DOS (x = DOS, y = Energy) to align perfectly with Band Structure!
        series.push({ x: tUp, y: eSub, color: "#0f172a", lw: 1.9, label: "Total DOS" });
        if (tDn) series.push({ x: tDn, y: eSub, color: "#64748b", lw: 1.6, dash: [4, 3], label: "Total ↓" });
        if (pdosMode === "orbitals") {
          series.push({ x: sub(dos.orbitals.dUp), y: eSub, color: "#b45309", lw: 1.6, label: "d-states" });
          series.push({ x: sub(dos.orbitals.pUp), y: eSub, color: "#0f766e", lw: 1.5, label: "p-states" });
          series.push({ x: sub(dos.orbitals.sUp), y: eSub, color: "#2563eb", lw: 1.3, label: "s-states" });
          if (dos.orbitals.dDn) series.push({ x: sub(dos.orbitals.dDn).map(v => -v), y: eSub, color: "#b45309", lw: 1.3, dash: [3, 2] });
        } else {
          dos.elements.forEach((elD, idx) => {
            const col = P.PALETTE[idx % P.PALETTE.length];
            series.push({ x: sub(elD.up), y: eSub, color: col, lw: 1.6, label: `${elD.el} PDOS` });
            if (elD.dn) series.push({ x: sub(elD.dn).map(v => -v), y: eSub, color: col, lw: 1.3, dash: [3, 2] });
          });
        }
        P.drawXYPlot("vaspan-dos-canvas", {
          title: "DOS & Projected PDOS",
          xLabel: "DOS (states / eV)",
          yLabel: "Energy E − E_F (eV)",
          xMin: tDn ? -maxD : 0, xMax: maxD, yMin: eMin, yMax: eMax,
          vLines: tDn ? [{ x: 0, color: "#64748b", lw: 1.0 }] : [],
          hLines: [{ y: 0, color: "#b45309", dash: [5, 4], lw: 1.2 }],
          series,
          exportData: { headers: ["E_minus_EF_eV", "Total_DOS_Up", "s_Up", "p_Up", "d_Up"], rows: eSub.map((e, i) => [e, tUp[i], sub(dos.orbitals.sUp)[i], sub(dos.orbitals.pUp)[i], sub(dos.orbitals.dUp)[i]]) }
        });
      } else {
        // Classic horizontal energy axis DOS when DOS-Only selected
        series.push({ x: eSub, y: tUp, color: "#0f172a", lw: 1.9, fillZero: true, label: "Total DOS ↑" });
        if (tDn) series.push({ x: eSub, y: tDn, color: "#475569", lw: 1.6, fillZero: true, label: "Total DOS ↓" });
        if (pdosMode === "orbitals") {
          series.push({ x: eSub, y: sub(dos.orbitals.dUp), color: "#b45309", lw: 1.7, label: "d-orbital" });
          series.push({ x: eSub, y: sub(dos.orbitals.pUp), color: "#0f766e", lw: 1.6, label: "p-orbital" });
          series.push({ x: eSub, y: sub(dos.orbitals.sUp), color: "#2563eb", lw: 1.4, label: "s-orbital" });
        } else {
          dos.elements.forEach((elD, idx) => {
            series.push({ x: eSub, y: sub(elD.up), color: P.PALETTE[idx % P.PALETTE.length], lw: 1.7, label: `${elD.el} PDOS` });
          });
        }
        P.drawXYPlot("vaspan-dos-canvas", {
          title: `Total & Projected DOS — ${ds.formula}`,
          xLabel: "Energy E − E_F (eV)",
          yLabel: "DOS (states / eV)",
          xMin: eMin, xMax: eMax, yMin: tDn ? -maxD : 0, yMax: maxD,
          vLines: [{ x: 0, color: "#b45309", dash: [5, 4], lw: 1.3 }],
          hLines: tDn ? [{ y: 0, color: "#475569", lw: 1.0, dash: [] }] : [],
          series,
          exportData: { headers: ["E_minus_EF_eV", "Total_DOS_Up", "s_Up", "p_Up", "d_Up"], rows: eSub.map((e, i) => [e, tUp[i], sub(dos.orbitals.sUp)[i], sub(dos.orbitals.pUp)[i], sub(dos.orbitals.dUp)[i]]) }
        });
      }
    }
  }

  // ---------- 2. EFFECTIVE MASS m*, SOC/VALLEY SPLITTING & STONER ----------
  function renderTransportSpinPane(appState) {
    const P = global.VASPAN_PLOTS;
    const ds = appState.dataset;
    const bs = ds.band;
    const dos = ds.dos;
    const stonerI = parseFloat(document.getElementById("vaspan-stoner-I")?.value) || 0.92;
    const sm = bs?.summary?.up;

    const nEfPerAtom = (dos?.nEfTot || 0) / Math.max(1, ds.struct?.atoms.length || 1);
    const stonerProd = stonerI * (dos?.nEfUp || 0);

    const strip = document.getElementById("vaspan-transport-summary");
    if (strip) {
      strip.innerHTML = `
        <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">Electron Mass m<sub>e</sub>*</div><div class="vaspan-metric-val">${sm?.me ? sm.me.mStar.toFixed(3) + " m₀" : "Metallic"}</div></div>
        <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">Hole Mass m<sub>h</sub>*</div><div class="vaspan-metric-val">${sm?.mh ? sm.mh.mStar.toFixed(3) + " m₀" : "Metallic"}</div></div>
        <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">VBM SOC / Valley ΔE<sub>v</sub></div><div class="vaspan-metric-val">${sm ? sm.vbmSplitMeV.toFixed(1) + " meV" : "—"}</div></div>
        <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">CBM Splitting ΔE<sub>c</sub></div><div class="vaspan-metric-val">${sm ? sm.cbmSplitMeV.toFixed(1) + " meV" : "—"}</div></div>
        <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">Spin Pol. P(E<sub>F</sub>)</div><div class="vaspan-metric-val">${_fmt(dos?.spinPolPct, 1)}%</div></div>
        <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">Stoner I·N(E<sub>F</sub>)</div><div class="vaspan-metric-val" style="color:${stonerProd >= 1 ? "#15803d" : "#475569"};">${stonerProd.toFixed(2)} ${stonerProd >= 1 ? "(FM)" : "(NM)"}</div></div>
      `;
    }

    // Plot A: Parabolic Band-Edge Curvature Fit around CBM & VBM
    if (bs && sm) {
      const series = [];
      const kCbm = bs.kDist[sm.cbm.kIdx] || 0;
      const kVbm = bs.kDist[sm.vbm.kIdx] || 0;
      const buildEdge = (bandIdx, kCenterIdx, kCenterX, label, col) => {
        if (bandIdx < 0 || !bs.bandsUp[bandIdx]) return;
        const row = bs.bandsUp[bandIdx];
        const xs = [], ys = [];
        for (let dk = -12; dk <= 12; dk++) {
          const j = kCenterIdx + dk;
          if (j >= 0 && j < row.length) {
            xs.push(bs.kDist[j] - kCenterX);
            ys.push(row[j]);
          }
        }
        series.push({ x: xs, y: ys, color: col, lw: 2.0, markers: true, markerR: 2.5, label });
      };
      buildEdge(sm.cbm.band, sm.cbm.kIdx, kCbm, `CBM Band (m_e*=${sm.me ? sm.me.mStar.toFixed(2) : "—"})`, "#dc2626");
      buildEdge(sm.vbm.band, sm.vbm.kIdx, kVbm, `VBM Band (m_h*=${sm.mh ? sm.mh.mStar.toFixed(2) : "—"})`, "#1d4ed8");
      if (sm.vbm.band > 0) buildEdge(sm.vbm.band - 1, sm.vbm.kIdx, kVbm, `VBM-1 (ΔE_v=${sm.vbmSplitMeV.toFixed(1)} meV)`, "#7c3aed");

      const allY = series.flatMap(s => s.y);
      const yMin = allY.length ? Math.min(...allY) - 0.25 : -2;
      const yMax = allY.length ? Math.max(...allY) + 0.25 : 2;
      P.drawXYPlot("vaspan-meff-canvas", {
        title: "Band-Edge Dispersion, Effective Mass & SOC Splitting",
        xLabel: "Relative Δk around Extremum (Å⁻¹)",
        yLabel: "Energy E − E_F (eV)",
        xMin: -0.45, xMax: 0.45, yMin, yMax,
        vLines: [{ x: 0, color: "#94a3b8", dash: [4, 3] }],
        hLines: [{ y: 0, color: "#b45309", dash: [5, 4], label: "E_F" }],
        series
      });
    }

    // Plot B: Stoner Spin-Resolved DOS near E_F (-3 to +3 eV)
    if (dos) {
      const idx = [];
      for (let i = 0; i < dos.E.length; i++) if (dos.E[i] >= -3.0 && dos.E[i] <= 3.0) idx.push(i);
      const eS = idx.map(i => dos.E[i]);
      const uS = idx.map(i => dos.totUp[i]);
      const dS = dos.totDn ? idx.map(i => -dos.totDn[i]) : idx.map(i => -dos.totUp[i]);
      const maxD = Math.max(...uS, ...dS.map(Math.abs), 1.0) * 1.15;
      P.drawXYPlot("vaspan-stoner-canvas", {
        title: `Spin-Resolved DOS & Stoner Criterion (I = ${stonerI.toFixed(2)} eV)`,
        xLabel: "Energy E − E_F (eV)",
        yLabel: "Spin DOS (states / eV)",
        xMin: -3.0, xMax: 3.0, yMin: -maxD, yMax: maxD,
        vLines: [{ x: 0, color: "#b45309", dash: [5, 4], lw: 1.4 }],
        hLines: [{ y: 0, color: "#475569", lw: 1.0, dash: [] }],
        series: [
          { x: eS, y: uS, color: "#1d4ed8", lw: 1.9, fillZero: true, label: "Spin ↑ DOS" },
          { x: eS, y: dS, color: "#dc2626", lw: 1.9, fillZero: true, label: "Spin ↓ DOS" }
        ]
      });
    }
  }

  // ---------- 3. OPTICAL PROPERTIES ----------
  function renderOpticsPane(appState) {
    const P = global.VASPAN_PLOTS;
    const ds = appState.dataset;
    const opt = ds.optics;
    if (!opt) return;
    const compKey = document.getElementById("vaspan-opt-comp")?.value || "xx";
    const eMax = parseFloat(document.getElementById("vaspan-opt-emax")?.value) || 10;
    const c = opt.comps[compKey === "compare" ? "xx" : compKey] || opt.comps.xx;
    const cZZ = opt.comps.zz;
    const idx = [];
    for (let i = 0; i < opt.E.length; i++) if (opt.E[i] <= eMax) idx.push(i);
    const E = idx.map(i => opt.E[i]);
    const sl = arr => idx.map(i => arr[i]);

    const strip = document.getElementById("vaspan-opt-summary");
    if (strip) {
      strip.innerHTML = `
        <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">Static ε<sub>1</sub><sup>xx</sup>(0)</div><div class="vaspan-metric-val">${opt.staticEpsXX.toFixed(2)}</div></div>
        <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">Static ε<sub>1</sub><sup>zz</sup>(0)</div><div class="vaspan-metric-val">${opt.staticEpsZZ.toFixed(2)}</div></div>
        <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">Refractive Index n(0)</div><div class="vaspan-metric-val">${opt.staticN.toFixed(2)}</div></div>
        <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">Peak Absorption α<sub>max</sub></div><div class="vaspan-metric-val">${(opt.peakAlpha / 1e5).toFixed(2)} × 10⁵ cm⁻¹</div></div>
        <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">Peak Energy E<sub>peak</sub></div><div class="vaspan-metric-val">${opt.peakAlphaE.toFixed(2)} eV</div></div>
      `;
    }

    const e1 = sl(c.eps1), e2 = sl(c.eps2);
    const al = sl(c.alpha).map(v => v / 1e5);
    const nArr = sl(c.n), kArr = sl(c.k);
    const rArr = sl(c.R), eelsArr = sl(c.eels);

    P.drawXYPlot("vaspan-opt-diel-canvas", {
      title: `(a) Dielectric Function ε₁(ω) & ε₂(ω) [${compKey}]`,
      xLabel: "Photon Energy (eV)", yLabel: "Dielectric Constant",
      xMin: 0, xMax: eMax,
      yMin: Math.min(0, ...e1) * 1.1 - 0.5, yMax: Math.max(...e1, ...e2, 2) * 1.15,
      hLines: [{ y: 0, color: "#94a3b8", dash: [4, 3] }],
      series: [
        { x: E, y: e1, color: "#1d4ed8", lw: 1.9, label: "Real ε₁(ω)" },
        { x: E, y: e2, color: "#dc2626", lw: 1.9, label: "Imag ε₂(ω)" },
        ...(compKey === "compare" ? [{ x: E, y: sl(cZZ.eps2), color: "#0f766e", lw: 1.6, dash: [4, 3], label: "ε₂ zz" }] : [])
      ],
      exportData: { headers: ["Energy_eV", "eps1", "eps2"], rows: E.map((e, i) => [e, e1[i], e2[i]]) }
    });

    P.drawXYPlot("vaspan-opt-abs-canvas", {
      title: `(b) Optical Absorption Coefficient α(ω)`,
      xLabel: "Photon Energy (eV)", yLabel: "Absorption α (10⁵ cm⁻¹)",
      xMin: 0, xMax: eMax, yMin: 0, yMax: Math.max(...al, 0.5) * 1.18,
      series: [
        { x: E, y: al, color: "#b45309", lw: 2.0, fillZero: true, label: `α(ω) ${compKey === "compare" ? "xx" : compKey}` },
        ...(compKey === "compare" ? [{ x: E, y: sl(cZZ.alpha).map(v => v / 1e5), color: "#0f766e", lw: 1.7, dash: [4, 3], label: "α(ω) zz" }] : [])
      ],
      exportData: { headers: ["Energy_eV", "alpha_1e5_cm-1"], rows: E.map((e, i) => [e, al[i]]) }
    });

    P.drawXYPlot("vaspan-opt-nk-canvas", {
      title: "(c) Refractive Index n(ω) & Extinction κ(ω)",
      xLabel: "Photon Energy (eV)", yLabel: "Optical Index",
      xMin: 0, xMax: eMax, yMin: 0, yMax: Math.max(...nArr, ...kArr, 1.5) * 1.15,
      series: [
        { x: E, y: nArr, color: "#0f766e", lw: 1.9, label: "Refractive n(ω)" },
        { x: E, y: kArr, color: "#7c3aed", lw: 1.9, label: "Extinction κ(ω)" }
      ],
      exportData: { headers: ["Energy_eV", "n", "k"], rows: E.map((e, i) => [e, nArr[i], kArr[i]]) }
    });

    P.drawXYPlot("vaspan-opt-re-canvas", {
      title: "(d) Reflectivity R(ω) & Energy Loss L(ω)",
      xLabel: "Photon Energy (eV)", yLabel: "R (%) / Scaled EELS L",
      xMin: 0, xMax: eMax, yMin: 0, yMax: Math.max(...rArr, ...eelsArr.map(v => v * 35), 10) * 1.15,
      series: [
        { x: E, y: rArr, color: "#1d4ed8", lw: 1.9, label: "Reflectivity R (%)" },
        { x: E, y: eelsArr.map(v => v * 35), color: "#c2410c", lw: 1.8, dash: [4, 3], label: "EELS L(ω) ×35" }
      ],
      exportData: { headers: ["Energy_eV", "Reflectivity_pct", "EELS"], rows: E.map((e, i) => [e, rArr[i], eelsArr[i]]) }
    });
  }

  // ---------- 4. AIMD TRAJECTORY (T, E, MSD, RDF, COM-VACF & VDOS) ----------
  function renderAimdPane(appState) {
    const P = global.VASPAN_PLOTS;
    const md = appState.dataset.aimd;
    if (!md) return;

    let peakVdosIdx = 0;
    md.vdosNorm.forEach((v, i) => { if (v > md.vdosNorm[peakVdosIdx]) peakVdosIdx = i; });
    const peakTHz = md.vdosFreqTHz[peakVdosIdx] || 0;

    const strip = document.getElementById("vaspan-aimd-summary");
    if (strip) {
      strip.innerHTML = `
        <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">Frames / Duration</div><div class="vaspan-metric-val">${md.nFrames} steps (${md.timePs[md.timePs.length - 1].toFixed(2)} ps)</div></div>
        <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">Temperature ⟨T⟩ ± σ</div><div class="vaspan-metric-val">${md.avgT.toFixed(1)} ± ${md.stdT.toFixed(1)} K</div></div>
        <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">Energy Drift</div><div class="vaspan-metric-val">${md.eDriftMeVPerAtomPs.toFixed(2)} meV/at·ps</div></div>
        <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">Final MSD (COM-corr)</div><div class="vaspan-metric-val">${md.msd[md.msd.length - 1].toFixed(4)} Å²</div></div>
        <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">Peak VDOS Mode</div><div class="vaspan-metric-val">${peakTHz.toFixed(2)} THz (${(peakTHz * 33.356).toFixed(0)} cm⁻¹)</div></div>
      `;
    }

    const tMax = Math.max(0.05, md.timePs[md.timePs.length - 1]);
    P.drawXYPlot("vaspan-aimd-te-canvas", {
      title: "(a) AIMD Temperature T(t) Evolution",
      xLabel: "Simulation Time (ps)", yLabel: "Temperature (K)",
      xMin: 0, xMax: tMax,
      yMin: Math.min(...md.tempSeries) - 35, yMax: Math.max(...md.tempSeries) + 35,
      hLines: [{ y: md.avgT, color: "#b45309", dash: [5, 4], label: `⟨T⟩=${md.avgT.toFixed(0)} K` }],
      series: [{ x: md.timePs, y: md.tempSeries, color: "#dc2626", lw: 1.8, label: "T(t)" }],
      exportData: { headers: ["Time_ps", "Temp_K", "Energy_eV"], rows: md.timePs.map((t, i) => [t, md.tempSeries[i], md.energySeries[i]]) }
    });

    P.drawXYPlot("vaspan-aimd-msd-canvas", {
      title: "(b) Mean Squared Displacement MSD(t)",
      xLabel: "Simulation Time (ps)", yLabel: "MSD (Å²)",
      xMin: 0, xMax: tMax, yMin: 0, yMax: Math.max(...md.msd, 0.01) * 1.2,
      series: [{ x: md.timePs, y: md.msd, color: "#1d4ed8", lw: 1.9, fillZero: true, label: "All Atoms MSD" }],
      exportData: { headers: ["Time_ps", "MSD_A2"], rows: md.timePs.map((t, i) => [t, md.msd[i]]) }
    });

    P.drawXYPlot("vaspan-aimd-rdf-canvas", {
      title: "(c) Radial Distribution Function g(r)",
      xLabel: "Pair Distance r (Å)", yLabel: "g(r) (arb. units)",
      xMin: 0.5, xMax: 6.0, yMin: 0, yMax: Math.max(...md.rdfG, 2) * 1.15,
      hLines: [{ y: 1, color: "#94a3b8", dash: [4, 3] }],
      series: [{ x: md.rdfR, y: md.rdfG, color: "#0f766e", lw: 1.9, fillZero: true, label: "Total RDF g(r)" }],
      exportData: { headers: ["r_Ang", "g_r"], rows: md.rdfR.map((r, i) => [r, md.rdfG[i]]) }
    });

    P.drawXYPlot("vaspan-aimd-vdos-canvas", {
      title: "(d) Vibrational DOS from COM-Subtracted VACF",
      xLabel: "Frequency ν (THz)", yLabel: "Normalized VDOS (a.u.)",
      xMin: 0, xMax: 22, yMin: 0, yMax: 1.15,
      series: [{ x: md.vdosFreqTHz, y: md.vdosNorm, color: "#7c3aed", lw: 1.9, fillZero: true, label: "VDOS(ω)" }],
      exportData: { headers: ["Freq_THz", "Freq_cm-1", "VDOS_norm"], rows: md.vdosFreqTHz.map((f, i) => [f, f * 33.3564, md.vdosNorm[i]]) }
    });
  }

  // ---------- 5. MAGNETISM & ELASTIC TENSOR Cij ----------
  function renderMagElasticPane(appState) {
    const P = global.VASPAN_PLOTS;
    const ds = appState.dataset;
    const out = ds.outcar || {};
    const el = out.elastic;
    const sites = (out.magSites?.z?.length ? out.magSites.z : out.magSites?.x) || [];

    const strip = document.getElementById("vaspan-magel-summary");
    if (strip) {
      strip.innerHTML = `
        <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">Total Mag. Moment</div><div class="vaspan-metric-val">${_fmt(out.totalMagZ, 3)} µ<sub>B</sub></div></div>
        <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">Born Stability</div><div class="vaspan-metric-val" style="color:${el?.bornStable ? "#15803d" : "#dc2626"};">${el ? (el.bornStable ? "STABLE ✅" : "UNSTABLE ⚠️") : "—"}</div></div>
        <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">Bulk Modulus B<sub>VRH</sub></div><div class="vaspan-metric-val">${_fmt(el?.B, 1)} GPa</div></div>
        <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">Shear Modulus G<sub>VRH</sub></div><div class="vaspan-metric-val">${_fmt(el?.G, 1)} GPa</div></div>
        <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">Young's E / Poisson ν</div><div class="vaspan-metric-val">${_fmt(el?.E, 1)} GPa / ${_fmt(el?.nu, 3)}</div></div>
        <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">Pugh B/G Ratio</div><div class="vaspan-metric-val">${el ? `${el.pugh.toFixed(2)} (${el.ductile ? "Ductile" : "Brittle"})` : "—"}</div></div>
      `;
    }

    // Site-resolved Magnetism Chart & Table
    const xIdx = sites.map(s => s.ion);
    const mTot = sites.map(s => s.tot);
    const mD = sites.map(s => s.d);
    const mAbs = Math.max(0.5, ...mTot.map(Math.abs)) * 1.25;
    P.drawXYPlot("vaspan-mag-canvas", {
      title: `Site-Resolved Atomic Magnetic Moments — ${ds.formula}`,
      xLabel: "Atom Index (OUTCAR Ion #)", yLabel: "Magnetic Moment (µ_B)",
      xMin: 0.5, xMax: Math.max(2, sites.length + 0.5), yMin: -mAbs, yMax: mAbs,
      hLines: [{ y: 0, color: "#64748b", dash: [4, 3] }],
      series: [
        { x: xIdx, y: mTot, color: "#dc2626", lw: 2.0, markers: true, markerR: 4.5, label: "Total M_z" },
        { x: xIdx, y: mD, color: "#b45309", lw: 1.6, dash: [4, 3], markers: true, markerR: 3.2, label: "d-orbital M_d" }
      ],
      exportData: { headers: ["Ion", "Element", "s", "p", "d", "Total_muB"], rows: sites.map((s, i) => [s.ion, ds.struct?.atoms[i]?.el || "", s.s, s.p, s.d, s.tot]) }
    });

    const magBody = document.getElementById("vaspan-mag-tbody");
    if (magBody) {
      magBody.innerHTML = sites.map((s, i) => `
        <tr>
          <td>${s.ion}</td>
          <td><strong>${_esc(ds.struct?.atoms[i]?.el || s.el || "?")}</strong></td>
          <td>${s.s.toFixed(3)}</td>
          <td>${s.p.toFixed(3)}</td>
          <td>${s.d.toFixed(3)}</td>
          <td><strong>${s.tot.toFixed(3)} µ<sub>B</sub></strong></td>
        </tr>`).join("") || `<tr><td colspan="6" style="text-align:center;color:#64748b;">No site magnetization block found in OUTCAR.</td></tr>`;
    }

    // 6x6 Elastic Tensor Cij Heatmap + Born Checks
    if (el && el.C) {
      const flat = [];
      let cMax = 1;
      for (let r = 0; r < 6; r++) for (let c = 0; c < 6; c++) {
        flat.push(el.C[r][c]);
        if (Math.abs(el.C[r][c]) > cMax) cMax = Math.abs(el.C[r][c]);
      }
      P.drawHeatmap2D("vaspan-elastic-canvas", {
        title: "Elastic Stiffness Matrix Cᵢⱼ (GPa)",
        nx: 6, ny: 6, grid: flat, vMin: 0, vMax: cMax,
        labels6: ["xx", "yy", "zz", "yz", "xz", "xy"],
        unitLabel: "GPa",
        exportData: { headers: ["Voigt", "C1", "C2", "C3", "C4", "C5", "C6"], rows: el.C.map((row, i) => [`C${i + 1}`, ...row]) }
      });

      const bornDiv = document.getElementById("vaspan-born-list");
      if (bornDiv) {
        bornDiv.innerHTML = el.bornChecks.map(ch => `
          <div class="vaspan-born-item ${ch.pass ? "pass" : "fail"}">
            <span>${ch.rule}</span>
            <strong>${ch.pass ? "PASS ✅" : "FAIL ❌"}</strong>
          </div>`).join("");
      }
    }
  }

  // ---------- 6. ELECTROSTATIC POTENTIAL (LOCPOT) & BERRY POLARIZATION ----------
  function renderPotentialPane(appState) {
    const P = global.VASPAN_PLOTS;
    const ds = appState.dataset;
    const loc = ds.locpot;
    const pol = ds.outcar?.polarization;
    const showMacro = document.getElementById("vaspan-locpot-macro")?.checked !== false;

    const strip = document.getElementById("vaspan-pot-summary");
    if (strip) {
      strip.innerHTML = `
        <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">Fermi Level E<sub>F</sub></div><div class="vaspan-metric-val">${_fmt(loc?.efermi, 3)} eV</div></div>
        <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">Φ<sub>bottom</sub> (Lower Vac)</div><div class="vaspan-metric-val">${_fmt(loc?.phiBot, 3)} eV</div></div>
        <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">Φ<sub>top</sub> (Upper Vac)</div><div class="vaspan-metric-val">${_fmt(loc?.phiTop, 3)} eV</div></div>
        <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">Janus Dipole ΔΦ</div><div class="vaspan-metric-val" style="color:#9a3412;">${loc ? (loc.deltaPhi >= 0 ? "+" : "") + loc.deltaPhi.toFixed(3) + " eV" : "—"}</div></div>
        <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">Built-in Field E<sub>in</sub></div><div class="vaspan-metric-val">${_fmt(loc?.eFieldBuiltIn, 3)} V/Å</div></div>
        <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">Berry Polarization P<sub>z</sub></div><div class="vaspan-metric-val">${pol ? pol.P_uC_cm2[2].toFixed(2) + " µC/cm²" : "—"}</div></div>
      `;
    }

    if (loc) {
      const yMin = Math.min(...loc.planarZ) - 1.5;
      const yMax = Math.max(...loc.planarZ, loc.vVacTop, loc.vVacBot) + 2.2;
      const series = [{ x: loc.zAng, y: loc.planarZ, color: "#1d4ed8", lw: 1.9, label: "Planar Avg V(z)" }];
      if (showMacro && loc.macroZ) series.push({ x: loc.zAng, y: loc.macroZ, color: "#b45309", lw: 1.8, dash: [5, 3], label: "Macroscopic Avg" });

      P.drawXYPlot("vaspan-locpot-canvas", {
        title: `Planar-Averaged Electrostatic Potential V(z) — ${ds.formula}`,
        xLabel: "Out-of-Plane Position z (Å)", yLabel: "Electrostatic Potential (eV)",
        xMin: 0, xMax: loc.zAng[loc.zAng.length - 1] || 20, yMin, yMax,
        hLines: [
          { y: loc.efermi, color: "#dc2626", dash: [5, 4], lw: 1.3, label: `E_F = ${loc.efermi.toFixed(2)} eV` },
          { y: loc.vVacTop, color: "#0f766e", dash: [3, 3], lw: 1.2, label: `E_vac(top) = ${loc.vVacTop.toFixed(2)} eV (Φ=${loc.phiTop.toFixed(2)})` },
          ...(Math.abs(loc.deltaPhi) > 0.03 ? [{ y: loc.vVacBot, color: "#7c3aed", dash: [3, 3], lw: 1.2, label: `E_vac(bot) = ${loc.vVacBot.toFixed(2)} eV (Φ=${loc.phiBot.toFixed(2)})` }] : [])
        ],
        series,
        exportData: { headers: ["z_Ang", "V_planar_eV", "V_macro_eV"], rows: loc.zAng.map((z, i) => [z, loc.planarZ[i], loc.macroZ?.[i] ?? 0]) }
      });
    }

    const polBox = document.getElementById("vaspan-pol-table-body");
    if (polBox && pol) {
      polBox.innerHTML = `
        <tr><td>Ionic Dipole p<sub>ion</sub> (e·Å)</td><td>${pol.ionic[0].toFixed(4)}</td><td>${pol.ionic[1].toFixed(4)}</td><td>${pol.ionic[2].toFixed(4)}</td></tr>
        <tr><td>Electronic Dipole p<sub>elc</sub> (e·Å)</td><td>${pol.electronic[0].toFixed(4)}</td><td>${pol.electronic[1].toFixed(4)}</td><td>${pol.electronic[2].toFixed(4)}</td></tr>
        <tr><td><strong>Total Dipole p<sub>tot</sub> (e·Å)</strong></td><td><strong>${pol.total[0].toFixed(4)}</strong></td><td><strong>${pol.total[1].toFixed(4)}</strong></td><td><strong>${pol.total[2].toFixed(4)}</strong></td></tr>
        <tr style="background:#fff7ed;"><td><strong>Polarization P (µC/cm²)</strong></td><td><strong>${pol.P_uC_cm2[0].toFixed(2)}</strong></td><td><strong>${pol.P_uC_cm2[1].toFixed(2)}</strong></td><td><strong>${pol.P_uC_cm2[2].toFixed(2)}</strong></td></tr>
      `;
    }
  }

  // ---------- 7. CHARGE DENSITY DIFFERENCE Δρ (CHGCAR / PARCHG) ----------
  function renderChdiffPane(appState) {
    const P = global.VASPAN_PLOTS;
    const S = global.VASPAN_STRUCT;
    const ds = appState.dataset;
    const cd = ds.chgdiff;
    if (!cd) return;

    const plane = document.getElementById("vaspan-chdiff-plane")?.value || "XZ";
    const fracPos = (parseFloat(document.getElementById("vaspan-chdiff-slice-pct")?.value) || 50) / 100;
    const lblEl = document.getElementById("vaspan-chdiff-slice-lbl");
    if (lblEl) lblEl.textContent = `${Math.round(fracPos * 100)}%`;

    const strip = document.getElementById("vaspan-chdiff-summary");
    if (strip) {
      strip.innerHTML = `
        <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">FFT Grid (NGX×NGY×NGZ)</div><div class="vaspan-metric-val">${cd.ngx} × ${cd.ngy} × ${cd.ngz}</div></div>
        <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">Max Accumulation (+Δρ)</div><div class="vaspan-metric-val" style="color:#b45309;">+${cd.maxVal.toFixed(4)} e/Å³</div></div>
        <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">Max Depletion (−Δρ)</div><div class="vaspan-metric-val" style="color:#0369a1;">${cd.minVal.toFixed(4)} e/Å³</div></div>
        <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">Peak Charge Transfer |ΔQ|</div><div class="vaspan-metric-val">${cd.maxPosTransfer.toFixed(4)} e</div></div>
      `;
    }

    // 1D Planar-Integrated Δρ(z) & Cumulative ΔQ(z)
    const maxAbsP = Math.max(...cd.planarZ.map(Math.abs), ...cd.cumQ.map(Math.abs), 0.01) * 1.25;
    P.drawXYPlot("vaspan-chdiff-1d-canvas", {
      title: "(a) Planar-Integrated Δρ(z) & Charge Transfer ΔQ(z)",
      xLabel: "z-Axis Coordinate (Å)", yLabel: "Δρ(z) (e/Å) & ΔQ(z) (e)",
      xMin: 0, xMax: cd.zAng[cd.zAng.length - 1] || 20, yMin: -maxAbsP, yMax: maxAbsP,
      hLines: [{ y: 0, color: "#475569", dash: [4, 3] }],
      series: [
        { x: cd.zAng, y: cd.planarZ, color: "#b45309", lw: 1.9, fillZero: true, label: "Δρ(z) (e/Å)" },
        { x: cd.zAng, y: cd.cumQ, color: "#1d4ed8", lw: 1.8, dash: [5, 3], label: "Cumulative ΔQ(z) (e)" }
      ],
      exportData: { headers: ["z_Ang", "DeltaRho_e_per_A", "DeltaQ_e"], rows: cd.zAng.map((z, i) => [z, cd.planarZ[i], cd.cumQ[i]]) }
    });

    // 2D Slice Extraction (XZ / YZ / XY)
    const params = S.latticeToCellParams(ds.struct.lattice);
    let nx = cd.ngx, ny = cd.ngz, xMaxVal = params.a, yMaxVal = params.c, xLbl = "x (Å)", yLbl = "z (Å)";
    const slice = [];
    if (plane === "XZ") {
      const iy = Math.max(0, Math.min(cd.ngy - 1, Math.round(fracPos * (cd.ngy - 1))));
      for (let iz = 0; iz < cd.ngz; iz++) for (let ix = 0; ix < cd.ngx; ix++) slice.push(cd.data[ix + cd.ngx * (iy + cd.ngy * iz)]);
    } else if (plane === "YZ") {
      nx = cd.ngy; ny = cd.ngz; xMaxVal = params.b; yMaxVal = params.c; xLbl = "y (Å)"; yLbl = "z (Å)";
      const ix = Math.max(0, Math.min(cd.ngx - 1, Math.round(fracPos * (cd.ngx - 1))));
      for (let iz = 0; iz < cd.ngz; iz++) for (let iy = 0; iy < cd.ngy; iy++) slice.push(cd.data[ix + cd.ngx * (iy + cd.ngy * iz)]);
    } else {
      nx = cd.ngx; ny = cd.ngy; xMaxVal = params.a; yMaxVal = params.b; xLbl = "x (Å)"; yLbl = "y (Å)";
      const iz = Math.max(0, Math.min(cd.ngz - 1, Math.round(fracPos * (cd.ngz - 1))));
      for (let iy = 0; iy < cd.ngy; iy++) for (let ix = 0; ix < cd.ngx; ix++) slice.push(cd.data[ix + cd.ngx * (iy + cd.ngy * iz)]);
    }

    P.drawHeatmap2D("vaspan-chdiff-2d-canvas", {
      title: `(b) 2D Volumetric Slice (${plane} @ ${Math.round(fracPos * 100)}%)`,
      nx, ny, grid: slice, vMin: cd.minVal, vMax: cd.maxVal,
      xMaxVal, yMaxVal, xLabel: xLbl, yLabel: yLbl, unitLabel: "e/Å³"
    });
  }

  // ---------- 8. SCF & IONIC RELAXATION CONVERGENCE ----------
  function renderConvergencePane(appState) {
    const P = global.VASPAN_PLOTS;
    const ds = appState.dataset;
    const cv = ds.convergence;
    if (!cv) return;

    const lastScf = cv.scfSteps[cv.scfSteps.length - 1];
    const lastF = cv.maxForces[cv.maxForces.length - 1];
    const stGpa = ds.outcar?.stressGPa;

    const strip = document.getElementById("vaspan-conv-summary");
    if (strip) {
      strip.innerHTML = `
        <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">Final Energy E<sub>0</sub></div><div class="vaspan-metric-val">${_fmt(cv.finalE0, 6)} eV</div></div>
        <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">Last SCF |ΔE|</div><div class="vaspan-metric-val">${lastScf ? Math.abs(lastScf.dE).toExponential(2) + " eV" : "—"}</div></div>
        <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">Max Force |F|<sub>max</sub></div><div class="vaspan-metric-val" style="color:${(lastF ?? 1) < 0.02 ? "#15803d" : "#b45309"};">${_fmt(lastF, 4)} eV/Å</div></div>
        <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">Ionic / SCF Steps</div><div class="vaspan-metric-val">${cv.ionicSteps.length} ionic / ${cv.scfSteps.length} SCF</div></div>
        <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">Stress σ<sub>xx,yy,zz</sub></div><div class="vaspan-metric-val">${stGpa ? `${stGpa[0].toFixed(2)}, ${stGpa[1].toFixed(2)}, ${stGpa[2].toFixed(2)} GPa` : "—"}</div></div>
      `;
    }

    const scfX = cv.scfSteps.map((_, i) => i + 1);
    const scfLog = cv.scfSteps.map(s => Math.log10(Math.max(1e-10, Math.abs(s.dE))));
    P.drawXYPlot("vaspan-scf-canvas", {
      title: "(a) Electronic SCF Convergence log₁₀|ΔE|",
      xLabel: "SCF Iteration Step", yLabel: "log₁₀ |ΔE| (eV)",
      xMin: 1, xMax: Math.max(2, scfX.length),
      yMin: Math.min(-7, ...scfLog) - 0.5, yMax: Math.max(1, ...scfLog) + 0.5,
      hLines: [{ y: -6, color: "#15803d", dash: [5, 4], label: "EDIFF = 10⁻⁶ eV" }],
      series: [{ x: scfX, y: scfLog, color: "#1d4ed8", lw: 1.9, markers: true, markerR: 3.2, label: "log₁₀ |ΔE|" }],
      exportData: { headers: ["SCF_Step", "E_eV", "dE_eV", "log10_abs_dE"], rows: cv.scfSteps.map((s, i) => [i + 1, s.E, s.dE, scfLog[i]]) }
    });

    const ionX = cv.ionicSteps.map(s => s.step);
    const ionE = cv.ionicSteps.map(s => (s.E0 - (cv.finalE0 || 0)) * 1000); // meV relative to final
    const fMaxArr = cv.maxForces.length === ionX.length ? cv.maxForces : ionX.map((_, i) => cv.maxForces[i] || 0);
    P.drawXYPlot("vaspan-ionic-canvas", {
      title: "(b) Ionic Relaxation ΔE (meV) & Max Force |F| (eV/Å)",
      xLabel: "Ionic Step", yLabel: "Relative ΔE (meV) / |F|×100",
      xMin: 1, xMax: Math.max(2, ionX.length),
      yMin: Math.min(0, ...ionE) - 5, yMax: Math.max(...ionE, ...fMaxArr.map(v => v * 100), 15) * 1.15,
      hLines: [{ y: 1.0, color: "#15803d", dash: [5, 4], label: "EDIFFG = 0.01 eV/Å (×100)" }],
      series: [
        { x: ionX, y: ionE, color: "#b45309", lw: 2.0, markers: true, markerR: 3.5, label: "E − E_final (meV)" },
        { x: ionX, y: fMaxArr.map(v => v * 100), color: "#0f766e", lw: 1.8, dash: [4, 3], markers: true, markerR: 3.0, label: "Max |F| × 100 (eV/Å)" }
      ],
      exportData: { headers: ["Ionic_Step", "E0_eV", "dE_meV", "MaxForce_eV_A"], rows: cv.ionicSteps.map((s, i) => [s.step, s.E0, ionE[i], fMaxArr[i]]) }
    });
  }

  // ---------- 9. MULTI-RUN SERIES COMPARATOR ----------
  function renderMultiRunPane(appState) {
    const P = global.VASPAN_PLOTS;
    const runs = appState.multiRuns || [];
    const prop = document.getElementById("vaspan-mr-prop")?.value || "gap";

    const tbody = document.getElementById("vaspan-mr-tbody");
    if (tbody) {
      if (!runs.length) {
        tbody.innerHTML = `<tr><td colspan="8" style="text-align:center; padding:18px; color:#64748b;">No runs in series yet. Mount folders or click <strong>✨ Load Strain Series Demo</strong> above to compare multiple VASP calculations!</td></tr>`;
      } else {
        const eRef = runs[0].e0 || 0;
        tbody.innerHTML = runs.map((r, i) => `
          <tr>
            <td>${i + 1}</td>
            <td><strong>${_esc(r.name)}</strong></td>
            <td><input type="number" step="0.5" value="${r.paramVal}" class="vesta-dock-input" style="width:68px;" onchange="VASPAN_APP.updateMultiRunParam(${i}, this.value)"/></td>
            <td>${r.e0.toFixed(5)}</td>
            <td>${((r.e0 - eRef) * 1000).toFixed(1)}</td>
            <td><strong>${r.gap.toFixed(3)} eV</strong></td>
            <td>${r.mag.toFixed(2)} µ<sub>B</sub></td>
            <td>${r.phi.toFixed(2)} eV</td>
          </tr>`).join("");
      }
    }

    if (runs.length >= 2) {
      const sorted = [...runs].sort((a, b) => a.paramVal - b.paramVal);
      const xs = sorted.map(r => r.paramVal);
      const eRef = sorted[Math.floor(sorted.length / 2)].e0 || sorted[0].e0;
      const metaMap = {
        gap: { title: "Band Gap E_g vs Parameter", yLabel: "Band Gap E_g (eV)", col: "#1d4ed8", ys: sorted.map(r => r.gap) },
        energy: { title: "Relative Total Energy ΔE vs Parameter", yLabel: "ΔE (meV)", col: "#b45309", ys: sorted.map(r => (r.e0 - eRef) * 1000) },
        mag: { title: "Total Magnetic Moment vs Parameter", yLabel: "M_tot (µ_B)", col: "#dc2626", ys: sorted.map(r => r.mag) },
        phi: { title: "Work Function Φ vs Parameter", yLabel: "Work Function Φ (eV)", col: "#0f766e", ys: sorted.map(r => r.phi) }
      };
      const m = metaMap[prop] || metaMap.gap;
      const yMin = Math.min(...m.ys), yMax = Math.max(...m.ys);
      const pad = Math.max(0.15, (yMax - yMin) * 0.18);
      P.drawXYPlot("vaspan-multirun-canvas", {
        title: m.title,
        xLabel: sorted[0].paramLabel || "Control Parameter (Strain % / Field)",
        yLabel: m.yLabel,
        xMin: Math.min(...xs) - 0.5, xMax: Math.max(...xs) + 0.5,
        yMin: yMin - pad, yMax: yMax + pad,
        series: [{ x: xs, y: m.ys, color: m.col, lw: 2.1, markers: true, markerR: 4.5, label: m.yLabel }],
        exportData: { headers: ["Run", "Param", "E0_eV", "Gap_eV", "Mag_muB", "Phi_eV"], rows: sorted.map(r => [r.name, r.paramVal, r.e0, r.gap, r.mag, r.phi]) }
      });
    }
  }

  global.VASPAN_ANALYSIS = {
    renderActivePane,
    renderBandDosPane,
    renderTransportSpinPane,
    renderOpticsPane,
    renderAimdPane,
    renderMagElasticPane,
    renderPotentialPane,
    renderChdiffPane,
    renderConvergencePane,
    renderMultiRunPane
  };
})(typeof window !== "undefined" ? window : globalThis);
