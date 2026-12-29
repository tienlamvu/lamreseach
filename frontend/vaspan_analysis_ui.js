// ============================================================================
// VaspAn — Authentic VASP-Native Analysis Panes & Publication Plot Renderers (v395)
// Every VASP calculation property researchers actually analyze:
//   1. Conv. & EOS       — OSZICAR/OUTCAR SCF & Ionic + Birch-Murnaghan EOS + Multi-Run Series
//   2. Band & PDOS       — EIGENVAL + PROCAR Fat-Bands + DOSCAR PDOS + inline Eg, m*, SOC, ε_d
//   3. Optical           — LOPTICS / vasprun.xml (ε1/ε2, α, n/κ, R/EELS)
//   4. Potential & Bader — LOCPOT Work Function Φ / Janus ΔΦ + Bader ACF.dat Δq + Berry LCALCPOL
//   5. Charge & ELF      — 3-File CHGCAR Δρ (1D/2D/3D) + ELFCAR Electron Localization Function
//   6. Phonon & Thermo   — VASP DFPT / Phonopy Dispersion, DOS, Imaginary Check, F/S/Cv/ZPE
//   7. AIMD              — XDATCAR/OSZICAR T(t), MSD + Diffusion D, RDF g(r), COM-VACF & VDOS
//   8. Mag, MAE & Elastic— Site M(s/p/d), SOC MAE (E[100]-E[001]), 6×6 Cij + Born + VRH/2D Moduli
//   9. NEB & Catalysis   — VTST CI-NEB Barrier Spline + HER/OER/ORR Gibbs Free Energy ΔG Diagram
// ============================================================================

(function (global) {
  "use strict";

  function _esc(s) {
    return String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  function _fmt(v, dec = 3, fallback = "—") {
    return (v != null && Number.isFinite(v)) ? Number(v).toFixed(dec) : fallback;
  }

  function renderActivePane(paneId, appState) {
    const P = global.VASPAN_PLOTS;
    if (!P || !appState || !appState.dataset) return;
    if (paneId === "convergence") renderConvEosPane(appState);
    else if (paneId === "electronic") renderBandDosPane(appState);
    else if (paneId === "optics") renderOpticsPane(appState);
    else if (paneId === "potential") renderPotentialBaderPane(appState);
    else if (paneId === "chdiff") renderChdiffElfPane(appState);
    else if (paneId === "phonon") renderPhononThermoPane(appState);
    else if (paneId === "aimd") renderAimdPane(appState);
    else if (paneId === "magelastic") renderMagMaeElasticPane(appState);
    else if (paneId === "neb") renderNebCatalysisPane(appState);
  }

  // ---------- 1. CONV. & EOS (SCF/Ionic + Birch-Murnaghan EOS + Multi-Run Series) ----------
  function renderConvEosPane(appState) {
    const P = global.VASPAN_PLOTS;
    const ds = appState.dataset;
    const cv = ds.convergence;
    const eos = ds.eos;
    const mode = document.getElementById("vaspan-conv-mode")?.value || "conv";

    const vConv = document.getElementById("vaspan-conv-sub-conv");
    const vEos = document.getElementById("vaspan-conv-sub-eos");
    const vMr = document.getElementById("vaspan-conv-sub-mr");
    if (vConv) vConv.style.display = mode === "conv" ? "grid" : "none";
    if (vEos) vEos.style.display = mode === "eos" ? "grid" : "none";
    if (vMr) vMr.style.display = mode === "multirun" ? "grid" : "none";

    const lastScf = cv?.scfSteps?.[cv.scfSteps.length - 1];
    const lastF = cv?.maxForces?.[cv.maxForces.length - 1];
    const stGpa = ds.outcar?.stressGPa;

    const strip = document.getElementById("vaspan-conv-summary");
    if (strip) {
      if (mode === "eos" && eos) {
        strip.innerHTML = `
          <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">Equilibrium Volume V<sub>0</sub></div><div class="vaspan-metric-val">${eos.V0.toFixed(2)} Å³</div></div>
          <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">Minimum Energy E<sub>0</sub></div><div class="vaspan-metric-val">${eos.E0.toFixed(5)} eV</div></div>
          <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">Bulk Modulus B<sub>0</sub></div><div class="vaspan-metric-val" style="color:#9a3412;">${eos.B0_GPa.toFixed(2)} GPa</div></div>
          <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">Pressure Deriv. B<sub>0</sub>′</div><div class="vaspan-metric-val">${eos.B0p.toFixed(2)}</div></div>
          <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">Fit Goodness R²</div><div class="vaspan-metric-val" style="color:#15803d;">${eos.r2.toFixed(6)}</div></div>
        `;
      } else {
        strip.innerHTML = `
          <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">Final Energy E<sub>0</sub></div><div class="vaspan-metric-val">${_fmt(cv?.finalE0, 6)} eV</div></div>
          <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">Last SCF |ΔE|</div><div class="vaspan-metric-val">${lastScf ? Math.abs(lastScf.dE).toExponential(2) + " eV" : "—"}</div></div>
          <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">Max Force |F|<sub>max</sub></div><div class="vaspan-metric-val" style="color:${(lastF ?? 1) < 0.02 ? "#15803d" : "#b45309"};">${_fmt(lastF, 4)} eV/Å</div></div>
          <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">Ionic / SCF Steps</div><div class="vaspan-metric-val">${cv?.ionicSteps?.length || 0} ionic / ${cv?.scfSteps?.length || 0} SCF</div></div>
          <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">Stress σ<sub>xx,yy,zz</sub></div><div class="vaspan-metric-val">${stGpa ? `${stGpa[0].toFixed(2)}, ${stGpa[1].toFixed(2)}, ${stGpa[2].toFixed(2)} GPa` : "—"}</div></div>
        `;
      }
    }

    if (mode === "conv" && cv) {
      const scfX = cv.scfSteps.map((_, i) => i + 1);
      const scfLog = cv.scfSteps.map(s => Math.log10(Math.max(1e-10, Math.abs(s.dE))));
      P.drawXYPlot("vaspan-scf-canvas", {
        title: "(a) Electronic SCF Convergence log₁₀|ΔE|",
        filename: "VASP_SCF_Convergence",
        xLabel: "SCF Iteration Step", yLabel: "log₁₀ |ΔE| (eV)",
        xMin: 1, xMax: Math.max(2, scfX.length),
        yMin: Math.min(-7, ...scfLog) - 0.5, yMax: Math.max(1, ...scfLog) + 0.5,
        hLines: [{ y: -6, color: "#15803d", dash: [5, 4], label: "EDIFF = 10⁻⁶ eV" }],
        series: [{ x: scfX, y: scfLog, color: "#1d4ed8", lw: 1.9, markers: true, markerR: 3.2, label: "log₁₀ |ΔE|" }],
        exportData: { headers: ["SCF_Step", "E_eV", "dE_eV", "log10_abs_dE"], rows: cv.scfSteps.map((s, i) => [i + 1, s.E, s.dE, scfLog[i]]) }
      });

      const ionX = cv.ionicSteps.map(s => s.step);
      const ionE = cv.ionicSteps.map(s => (s.E0 - (cv.finalE0 || 0)) * 1000);
      const fMaxArr = cv.maxForces.length === ionX.length ? cv.maxForces : ionX.map((_, i) => cv.maxForces[i] || 0);
      P.drawXYPlot("vaspan-ionic-canvas", {
        title: "(b) Ionic Relaxation ΔE (meV) & Max Force |F|",
        filename: "VASP_Ionic_Convergence",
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
    } else if (mode === "eos" && eos) {
      const ptsV = eos.points.map(p => p.V);
      const ptsE = eos.points.map(p => p.E);
      const yMin = Math.min(...eos.curveE, ...ptsE);
      const yMax = Math.max(...eos.curveE, ...ptsE);
      const yPad = Math.max(0.01, (yMax - yMin) * 0.16);
      P.drawXYPlot("vaspan-eos-canvas", {
        title: `Birch–Murnaghan 3rd-Order EOS — ${ds.formula} (B₀ = ${eos.B0_GPa.toFixed(1)} GPa)`,
        filename: "VASP_Birch_Murnaghan_EOS",
        xLabel: "Unit Cell Volume V (Å³)", yLabel: "Total Energy E(V) (eV)",
        xMin: eos.curveV[0], xMax: eos.curveV[eos.curveV.length - 1],
        yMin: yMin - yPad, yMax: yMax + yPad,
        vLines: [{ x: eos.V0, color: "#9a3412", dash: [4, 3], lw: 1.2 }],
        annotations: [{ x: eos.V0, y: eos.E0, color: "#9a3412", text: `V₀=${eos.V0.toFixed(2)} Å³, B₀=${eos.B0_GPa.toFixed(1)} GPa`, dy: -14 }],
        series: [
          { x: eos.curveV, y: eos.curveE, color: "#1d4ed8", lw: 2.0, label: "BM3 EOS Fit" },
          { x: ptsV, y: ptsE, color: "#dc2626", scatterOnly: true, markers: true, markerR: 4.5, markerRing: true, label: "VASP DFT E(V)" }
        ],
        exportData: { headers: ["Volume_A3", "E_DFT_eV"], rows: eos.points.map(p => [p.V, p.E]) }
      });

      const tbody = document.getElementById("vaspan-eos-tbody");
      if (tbody) {
        tbody.innerHTML = eos.points.map((p, i) => `
          <tr>
            <td>${i + 1}</td>
            <td><input type="number" step="0.1" value="${p.V}" class="vesta-dock-input" style="width:82px;" onchange="VASPAN_APP.updateEosPoint(${i}, 'V', this.value)"/></td>
            <td><input type="number" step="0.001" value="${p.E}" class="vesta-dock-input" style="width:96px;" onchange="VASPAN_APP.updateEosPoint(${i}, 'E', this.value)"/></td>
            <td>${(((p.V - eos.V0) / eos.V0) * 100).toFixed(2)}%</td>
            <td>${((p.E - eos.E0) * 1000).toFixed(2)}</td>
          </tr>`).join("");
      }
    } else if (mode === "multirun") {
      renderMultiRunSubpane(appState);
    }
  }

  function renderMultiRunSubpane(appState) {
    const P = global.VASPAN_PLOTS;
    const runs = appState.multiRuns || [];
    const prop = document.getElementById("vaspan-mr-prop")?.value || "gap";
    const tbody = document.getElementById("vaspan-mr-tbody");
    if (tbody) {
      if (!runs.length) {
        tbody.innerHTML = `<tr><td colspan="8" style="text-align:center;padding:16px;color:#64748b;">Load multiple VASP folders or click <strong>✨ Strain Series Demo</strong>.</td></tr>`;
      } else {
        const eRef = runs[0].e0 || 0;
        tbody.innerHTML = runs.map((r, i) => `
          <tr>
            <td>${i + 1}</td><td><strong>${_esc(r.name)}</strong></td>
            <td><input type="number" step="0.5" value="${r.paramVal}" class="vesta-dock-input" style="width:62px;" onchange="VASPAN_APP.updateMultiRunParam(${i}, this.value)"/></td>
            <td>${r.e0.toFixed(5)}</td><td>${((r.e0 - eRef) * 1000).toFixed(1)}</td>
            <td><strong>${r.gap.toFixed(3)} eV</strong></td><td>${r.mag.toFixed(2)}</td><td>${r.phi.toFixed(2)}</td>
          </tr>`).join("");
      }
    }
    if (runs.length >= 2) {
      const sorted = [...runs].sort((a, b) => a.paramVal - b.paramVal);
      const xs = sorted.map(r => r.paramVal);
      const eRef = sorted[Math.floor(sorted.length / 2)].e0 || sorted[0].e0;
      const metaMap = {
        gap: { title: "Band Gap E_g vs Parameter", yLabel: "Band Gap E_g (eV)", col: "#1d4ed8", ys: sorted.map(r => r.gap) },
        energy: { title: "Relative Energy ΔE vs Parameter", yLabel: "ΔE (meV)", col: "#b45309", ys: sorted.map(r => (r.e0 - eRef) * 1000) },
        mag: { title: "Total Magnetic Moment vs Parameter", yLabel: "M_tot (µ_B)", col: "#dc2626", ys: sorted.map(r => r.mag) },
        phi: { title: "Work Function Φ vs Parameter", yLabel: "Work Function Φ (eV)", col: "#0f766e", ys: sorted.map(r => r.phi) }
      };
      const m = metaMap[prop] || metaMap.gap;
      const yMin = Math.min(...m.ys), yMax = Math.max(...m.ys);
      const pad = Math.max(0.15, (yMax - yMin) * 0.18);
      P.drawXYPlot("vaspan-multirun-canvas", {
        title: m.title, filename: "VASP_MultiRun_Series",
        xLabel: sorted[0].paramLabel || "Control Parameter", yLabel: m.yLabel,
        xMin: Math.min(...xs) - 0.5, xMax: Math.max(...xs) + 0.5, yMin: yMin - pad, yMax: yMax + pad,
        series: [{ x: xs, y: m.ys, color: m.col, lw: 2.1, markers: true, markerR: 4.5, label: m.yLabel }],
        exportData: { headers: ["Run", "Param", "E0_eV", "Gap_eV", "Mag_muB", "Phi_eV"], rows: sorted.map(r => [r.name, r.paramVal, r.e0, r.gap, r.mag, r.phi]) }
      });
    }
  }

  // ---------- 2. BAND STRUCTURE, PROCAR FAT-BANDS & DOS / PDOS ----------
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
      const up = sm?.up;
      const gapTxt = !sm ? "—" : (sm.isMetallic ? "Metallic (0.00 eV)" : `${sm.gap.toFixed(3)} eV (${sm.isDirect ? "Direct" : "Indirect"})`);
      const mTxt = (up?.me && up?.mh) ? `${up.me.mStar.toFixed(2)} / ${up.mh.mStar.toFixed(2)} m₀` : (sm?.isMetallic ? "Metallic" : "—");
      strip.innerHTML = `
        <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">Band Gap E<sub>g</sub></div><div class="vaspan-metric-val">${gapTxt}</div></div>
        <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">Effective Mass m<sub>e</sub>* / m<sub>h</sub>*</div><div class="vaspan-metric-val">${mTxt}</div></div>
        <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">VBM SOC Split ΔE<sub>v</sub></div><div class="vaspan-metric-val">${up ? up.vbmSplitMeV.toFixed(1) + " meV" : "—"}</div></div>
        <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">Fermi Level E<sub>F</sub></div><div class="vaspan-metric-val">${_fmt(ds.efermi, 3)} eV</div></div>
        <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">N(E<sub>F</sub>) / Spin Pol.</div><div class="vaspan-metric-val">${_fmt(dos?.nEfTot, 2)} st/eV · ${_fmt(dos?.spinPolPct, 0)}%</div></div>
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

    if (bs && layout !== "dos") {
      const series = [];
      const kMax = bs.kDist[bs.kDist.length - 1] || 1;
      const proW = bs.procar?.weights;
      const fatColor = fatMode === "d" ? "#b45309" : (fatMode === "p" ? "#0f766e" : "#7c3aed");

      bs.bandsUp.forEach((bRow, bi) => {
        const fw = (fatMode !== "none" && proW && proW[bi]) ? proW[bi].map(w => w[fatMode] || 0) : null;
        series.push({
          x: bs.kDist, y: bRow,
          color: bs.ispin === 2 ? "#1d4ed8" : "#1e293b",
          lw: 1.7, breakOnRepeat: true, fatWeights: fw,
          label: bi === 0 ? (bs.ispin === 2 ? "Spin ↑" : "Bands (E−E_F)") : null
        });
      });
      if (bs.bandsDn) {
        bs.bandsDn.forEach((bRow, bi) => {
          series.push({ x: bs.kDist, y: bRow, color: "#dc2626", lw: 1.5, dash: [5, 3], breakOnRepeat: true, label: bi === 0 ? "Spin ↓" : null });
        });
      }
      const legend = bs.ispin === 2
        ? [{ label: "Spin ↑ (Majority)", color: "#1d4ed8" }, { label: "Spin ↓ (Minority)", color: "#dc2626", dash: [5, 3] }]
        : [{ label: "Kohn-Sham Bands", color: "#1e293b" }];
      if (fatMode !== "none" && proW) legend.push({ label: `PROCAR (${fatMode}-orbital)`, color: fatColor });

      const sm = bs.summary?.up;
      const anns = [], shaded = [];
      if (sm && !bs.summary.isMetallic) {
        anns.push({ x: bs.kDist[sm.vbm.kIdx], y: sm.vbm.E, color: "#1d4ed8", text: `VBM (${sm.vbm.E.toFixed(2)})`, dy: 14 });
        anns.push({ x: bs.kDist[sm.cbm.kIdx], y: sm.cbm.E, color: "#dc2626", text: `CBM (${sm.cbm.E.toFixed(2)})`, dy: -10 });
        shaded.push({ y1: sm.vbm.E, y2: sm.cbm.E, fill: "rgba(245,158,11,0.09)" });
      }
      const expRows = bs.kDist.map((kd, ik) => [kd, ...bs.bandsUp.slice(0, 10).map(b => b[ik])]);
      P.drawXYPlot("vaspan-band-canvas", {
        title: `Electronic Band Structure — ${ds.formula}`, filename: "VASP_Band_Structure",
        xLabel: "Wave Vector k-Path", yLabel: "Energy E − E_F (eV)",
        xMin: 0, xMax: kMax, yMin: eMin, yMax: eMax,
        customXTicks: bs.ticks,
        vLines: bs.ticks.map(t => ({ x: t.x, color: "#94a3b8", lw: 1.0 })),
        hLines: [{ y: 0, color: "#b45309", dash: [5, 4], lw: 1.2, label: "E_F" }],
        shadedRects: shaded, annotations: anns, series, legend,
        exportData: { headers: ["k_dist", ...bs.bandsUp.slice(0, 10).map((_, i) => `Band_${i + 1}_eV`)], rows: expRows }
      });
    }

    if (dos && layout !== "band") {
      const series = [];
      const maskIdx = [];
      for (let i = 0; i < dos.E.length; i++) if (dos.E[i] >= eMin - 0.2 && dos.E[i] <= eMax + 0.2) maskIdx.push(i);
      const sub = arr => maskIdx.map(i => arr[i]);
      const eSub = sub(dos.E), tUp = sub(dos.totUp);
      const tDn = dos.totDn ? sub(dos.totDn).map(v => -v) : null;
      const maxD = Math.max(...tUp, ...(tDn ? tDn.map(Math.abs) : [0]), 1.0) * 1.15;

      if (layout === "joint") {
        series.push({ x: tUp, y: eSub, color: "#0f172a", lw: 1.9, label: "Total DOS" });
        if (tDn) series.push({ x: tDn, y: eSub, color: "#64748b", lw: 1.6, dash: [4, 3], label: "Total ↓" });
        if (pdosMode === "orbitals") {
          series.push({ x: sub(dos.orbitals.dUp), y: eSub, color: "#b45309", lw: 1.6, label: "d-states" });
          series.push({ x: sub(dos.orbitals.pUp), y: eSub, color: "#0f766e", lw: 1.5, label: "p-states" });
          series.push({ x: sub(dos.orbitals.sUp), y: eSub, color: "#2563eb", lw: 1.3, label: "s-states" });
        } else {
          dos.elements.forEach((elD, idx) => {
            const col = P.PALETTE[idx % P.PALETTE.length];
            series.push({ x: sub(elD.up), y: eSub, color: col, lw: 1.6, label: `${elD.el} PDOS` });
            if (elD.dn) series.push({ x: sub(elD.dn).map(v => -v), y: eSub, color: col, lw: 1.3, dash: [3, 2] });
          });
        }
        P.drawXYPlot("vaspan-dos-canvas", {
          title: "DOS & Projected PDOS", filename: "VASP_DOS_PDOS",
          xLabel: "DOS (states / eV)", yLabel: "Energy E − E_F (eV)",
          xMin: tDn ? -maxD : 0, xMax: maxD, yMin: eMin, yMax: eMax,
          vLines: tDn ? [{ x: 0, color: "#64748b", lw: 1.0 }] : [],
          hLines: [{ y: 0, color: "#b45309", dash: [5, 4], lw: 1.2 }],
          series,
          exportData: { headers: ["E_minus_EF_eV", "Total_DOS_Up", "s_Up", "p_Up", "d_Up"], rows: eSub.map((e, i) => [e, tUp[i], sub(dos.orbitals.sUp)[i], sub(dos.orbitals.pUp)[i], sub(dos.orbitals.dUp)[i]]) }
        });
      } else {
        series.push({ x: eSub, y: tUp, color: "#0f172a", lw: 1.9, fillZero: true, label: "Total DOS ↑" });
        if (tDn) series.push({ x: eSub, y: tDn, color: "#475569", lw: 1.6, fillZero: true, label: "Total DOS ↓" });
        if (pdosMode === "orbitals") {
          series.push({ x: eSub, y: sub(dos.orbitals.dUp), color: "#b45309", lw: 1.7, label: "d-orbital" });
          series.push({ x: eSub, y: sub(dos.orbitals.pUp), color: "#0f766e", lw: 1.6, label: "p-orbital" });
          series.push({ x: eSub, y: sub(dos.orbitals.sUp), color: "#2563eb", lw: 1.4, label: "s-orbital" });
        } else {
          dos.elements.forEach((elD, idx) => series.push({ x: eSub, y: sub(elD.up), color: P.PALETTE[idx % P.PALETTE.length], lw: 1.7, label: `${elD.el} PDOS` }));
        }
        P.drawXYPlot("vaspan-dos-canvas", {
          title: `Total & Projected DOS — ${ds.formula}`, filename: "VASP_DOS_PDOS",
          xLabel: "Energy E − E_F (eV)", yLabel: "DOS (states / eV)",
          xMin: eMin, xMax: eMax, yMin: tDn ? -maxD : 0, yMax: maxD,
          vLines: [{ x: 0, color: "#b45309", dash: [5, 4], lw: 1.3 }],
          hLines: tDn ? [{ y: 0, color: "#475569", lw: 1.0, dash: [] }] : [],
          series,
          exportData: { headers: ["E_minus_EF_eV", "Total_DOS_Up", "s_Up", "p_Up", "d_Up"], rows: eSub.map((e, i) => [e, tUp[i], sub(dos.orbitals.sUp)[i], sub(dos.orbitals.pUp)[i], sub(dos.orbitals.dUp)[i]]) }
        });
      }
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

    const e1 = sl(c.eps1), e2 = sl(c.eps2), al = sl(c.alpha).map(v => v / 1e5);
    const nArr = sl(c.n), kArr = sl(c.k), rArr = sl(c.R), eelsArr = sl(c.eels);

    P.drawXYPlot("vaspan-opt-diel-canvas", {
      title: `(a) Dielectric Function ε₁(ω) & ε₂(ω) [${compKey}]`, filename: "VASP_Dielectric",
      xLabel: "Photon Energy (eV)", yLabel: "Dielectric Constant",
      xMin: 0, xMax: eMax, yMin: Math.min(0, ...e1) * 1.1 - 0.5, yMax: Math.max(...e1, ...e2, 2) * 1.15,
      hLines: [{ y: 0, color: "#94a3b8", dash: [4, 3] }],
      series: [
        { x: E, y: e1, color: "#1d4ed8", lw: 1.9, label: "Real ε₁(ω)" },
        { x: E, y: e2, color: "#dc2626", lw: 1.9, label: "Imag ε₂(ω)" },
        ...(compKey === "compare" ? [{ x: E, y: sl(cZZ.eps2), color: "#0f766e", lw: 1.6, dash: [4, 3], label: "ε₂ zz" }] : [])
      ],
      exportData: { headers: ["Energy_eV", "eps1", "eps2"], rows: E.map((e, i) => [e, e1[i], e2[i]]) }
    });

    P.drawXYPlot("vaspan-opt-abs-canvas", {
      title: `(b) Optical Absorption Coefficient α(ω)`, filename: "VASP_Absorption",
      xLabel: "Photon Energy (eV)", yLabel: "Absorption α (10⁵ cm⁻¹)",
      xMin: 0, xMax: eMax, yMin: 0, yMax: Math.max(...al, 0.5) * 1.18,
      series: [
        { x: E, y: al, color: "#b45309", lw: 2.0, fillZero: true, label: `α(ω) ${compKey === "compare" ? "xx" : compKey}` },
        ...(compKey === "compare" ? [{ x: E, y: sl(cZZ.alpha).map(v => v / 1e5), color: "#0f766e", lw: 1.7, dash: [4, 3], label: "α(ω) zz" }] : [])
      ],
      exportData: { headers: ["Energy_eV", "alpha_1e5_cm-1"], rows: E.map((e, i) => [e, al[i]]) }
    });

    P.drawXYPlot("vaspan-opt-nk-canvas", {
      title: "(c) Refractive Index n(ω) & Extinction κ(ω)", filename: "VASP_Refractive_nk",
      xLabel: "Photon Energy (eV)", yLabel: "Optical Index",
      xMin: 0, xMax: eMax, yMin: 0, yMax: Math.max(...nArr, ...kArr, 1.5) * 1.15,
      series: [
        { x: E, y: nArr, color: "#0f766e", lw: 1.9, label: "Refractive n(ω)" },
        { x: E, y: kArr, color: "#7c3aed", lw: 1.9, label: "Extinction κ(ω)" }
      ],
      exportData: { headers: ["Energy_eV", "n", "k"], rows: E.map((e, i) => [e, nArr[i], kArr[i]]) }
    });

    P.drawXYPlot("vaspan-opt-re-canvas", {
      title: "(d) Reflectivity R(ω) & Energy Loss L(ω)", filename: "VASP_Reflectivity_EELS",
      xLabel: "Photon Energy (eV)", yLabel: "R (%) / Scaled EELS L",
      xMin: 0, xMax: eMax, yMin: 0, yMax: Math.max(...rArr, ...eelsArr.map(v => v * 35), 10) * 1.15,
      series: [
        { x: E, y: rArr, color: "#1d4ed8", lw: 1.9, label: "Reflectivity R (%)" },
        { x: E, y: eelsArr.map(v => v * 35), color: "#c2410c", lw: 1.8, dash: [4, 3], label: "EELS L(ω) ×35" }
      ],
      exportData: { headers: ["Energy_eV", "Reflectivity_pct", "EELS"], rows: E.map((e, i) => [e, rArr[i], eelsArr[i]]) }
    });
  }

  // ---------- 4. POTENTIAL (LOCPOT), BADER CHARGE (ACF.dat) & BERRY POLARIZATION ----------
  function renderPotentialBaderPane(appState) {
    const P = global.VASPAN_PLOTS;
    const ds = appState.dataset;
    const loc = ds.locpot;
    const bader = ds.bader;
    const pol = ds.outcar?.polarization;
    const showMacro = document.getElementById("vaspan-locpot-macro")?.checked !== false;

    const strip = document.getElementById("vaspan-pot-summary");
    if (strip) {
      strip.innerHTML = `
        <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">Φ<sub>bottom</sub> / Φ<sub>top</sub></div><div class="vaspan-metric-val">${_fmt(loc?.phiBot, 2)} / ${_fmt(loc?.phiTop, 2)} eV</div></div>
        <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">Janus Dipole ΔΦ</div><div class="vaspan-metric-val" style="color:#9a3412;">${loc ? (loc.deltaPhi >= 0 ? "+" : "") + loc.deltaPhi.toFixed(3) + " eV" : "—"}</div></div>
        <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">Built-in Field E<sub>in</sub></div><div class="vaspan-metric-val">${_fmt(loc?.eFieldBuiltIn, 3)} V/Å</div></div>
        <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">Bader Max Donor</div><div class="vaspan-metric-val" style="color:#1d4ed8;">${bader?.maxDonor ? `${bader.maxDonor.el}${bader.maxDonor.ion} (${bader.maxDonor.deltaQ.toFixed(2)} e)` : "—"}</div></div>
        <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">Bader Max Acceptor</div><div class="vaspan-metric-val" style="color:#dc2626;">${bader?.maxAcceptor ? `${bader.maxAcceptor.el}${bader.maxAcceptor.ion} (+${bader.maxAcceptor.deltaQ.toFixed(2)} e)` : "—"}</div></div>
        <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">Berry Polarization P<sub>z</sub></div><div class="vaspan-metric-val">${pol ? pol.P_uC_cm2[2].toFixed(2) + " µC/cm²" : "—"}</div></div>
      `;
    }

    if (loc) {
      const yMin = Math.min(...loc.planarZ) - 1.5;
      const yMax = Math.max(...loc.planarZ, loc.vVacTop, loc.vVacBot) + 2.2;
      const series = [{ x: loc.zAng, y: loc.planarZ, color: "#1d4ed8", lw: 1.9, label: "Planar Avg V(z)" }];
      if (showMacro && loc.macroZ) series.push({ x: loc.zAng, y: loc.macroZ, color: "#b45309", lw: 1.8, dash: [5, 3], label: "Macroscopic Avg" });
      P.drawXYPlot("vaspan-locpot-canvas", {
        title: `(a) LOCPOT Planar Electrostatic Potential V(z) — ${ds.formula}`, filename: "VASP_LOCPOT",
        xLabel: "Out-of-Plane Position z (Å)", yLabel: "Electrostatic Potential (eV)",
        xMin: 0, xMax: loc.zAng[loc.zAng.length - 1] || 20, yMin, yMax,
        hLines: [
          { y: loc.efermi, color: "#dc2626", dash: [5, 4], lw: 1.3, label: `E_F = ${loc.efermi.toFixed(2)} eV` },
          { y: loc.vVacTop, color: "#0f766e", dash: [3, 3], lw: 1.2, label: `E_vac(top) = ${loc.vVacTop.toFixed(2)} eV (Φ=${loc.phiTop.toFixed(2)})`, dy: -5 },
          ...(Math.abs(loc.deltaPhi) > 0.03 ? [{ y: loc.vVacBot, color: "#7c3aed", dash: [3, 3], lw: 1.2, label: `E_vac(bot) = ${loc.vVacBot.toFixed(2)} eV (Φ=${loc.phiBot.toFixed(2)})`, dy: 12 }] : [])
        ],
        series,
        exportData: { headers: ["z_Ang", "V_planar_eV", "V_macro_eV"], rows: loc.zAng.map((z, i) => [z, loc.planarZ[i], loc.macroZ?.[i] ?? 0]) }
      });
    }

    if (bader && bader.atoms.length) {
      const xs = bader.atoms.map(a => a.ion);
      const ys = bader.atoms.map(a => a.deltaQ);
      const maxAbs = Math.max(0.25, ...ys.map(Math.abs)) * 1.25;
      P.drawXYPlot("vaspan-bader-canvas", {
        title: `(b) Henkelman Bader Charge Transfer Δq = q_Bader − Z_val`, filename: "VASP_Bader_Charges",
        xLabel: "Atom Site (ACF.dat)", yLabel: "Net Charge Transfer Δq (e⁻)",
        xMin: 0.4, xMax: bader.atoms.length + 0.6, yMin: -maxAbs, yMax: maxAbs,
        customXTicks: bader.atoms.map(a => ({ x: a.ion, label: `${a.el}${a.ion}` })),
        hLines: [{ y: 0, color: "#475569", dash: [], lw: 1.0 }],
        bars: { x: xs, y: ys, posColor: "#dc2626", negColor: "#1d4ed8" },
        legend: [{ label: "Gained e⁻ (Anion, Δq>0)", color: "#dc2626" }, { label: "Lost e⁻ (Cation, Δq<0)", color: "#1d4ed8" }],
        exportData: { headers: ["Ion", "Elem", "ZVAL", "Bader_q", "Delta_q", "Ox_State", "AtomicVol_A3"], rows: bader.atoms.map(a => [a.ion, a.el, a.zval, a.charge, a.deltaQ, a.oxState, a.atomicVol]) }
      });

      const tbody = document.getElementById("vaspan-bader-tbody");
      if (tbody) {
        tbody.innerHTML = bader.atoms.map(a => `
          <tr>
            <td>${a.ion}</td><td><strong>${_esc(a.el)}</strong></td><td>${a.zval}</td>
            <td>${a.charge.toFixed(3)}</td>
            <td style="font-weight:700;color:${a.deltaQ >= 0 ? "#dc2626" : "#1d4ed8"};">${a.deltaQ >= 0 ? "+" : ""}${a.deltaQ.toFixed(3)}</td>
            <td>${a.oxState >= 0 ? "+" : ""}${a.oxState.toFixed(2)}</td>
            <td>${a.atomicVol.toFixed(1)}</td>
          </tr>`).join("");
      }
    }
  }

  // ---------- 5. CHARGE DENSITY DIFFERENCE (CHGCAR) & ELECTRON LOCALIZATION FUNCTION (ELFCAR) ----------
  function renderChdiffElfPane(appState) {
    const P = global.VASPAN_PLOTS;
    const S = global.VASPAN_STRUCT;
    const ds = appState.dataset;
    const volMode = document.getElementById("vaspan-vol-mode")?.value || "chdiff";
    const gridObj = volMode === "elf" ? ds.elf : ds.chgdiff;
    if (!gridObj) return;

    const plane = document.getElementById("vaspan-chdiff-plane")?.value || "XZ";
    const fracPos = (parseFloat(document.getElementById("vaspan-chdiff-slice-pct")?.value) || 50) / 100;
    const lblEl = document.getElementById("vaspan-chdiff-slice-lbl");
    if (lblEl) lblEl.textContent = `${Math.round(fracPos * 100)}%`;

    const strip = document.getElementById("vaspan-chdiff-summary");
    if (strip) {
      if (volMode === "elf") {
        strip.innerHTML = `
          <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">ELFCAR FFT Grid</div><div class="vaspan-metric-val">${gridObj.ngx} × ${gridObj.ngy} × ${gridObj.ngz}</div></div>
          <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">Peak Localization ELF<sub>max</sub></div><div class="vaspan-metric-val" style="color:#dc2626;">${gridObj.peakElf.toFixed(3)}</div></div>
          <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">Cell Mean ⟨ELF⟩</div><div class="vaspan-metric-val">${gridObj.meanElf.toFixed(3)}</div></div>
          <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">Bonding Character</div><div class="vaspan-metric-val">${gridObj.peakElf > 0.72 ? "Covalent / Lone-Pair" : (gridObj.peakElf > 0.45 ? "Metallic / Polar" : "Ionic")}</div></div>
        `;
      } else {
        strip.innerHTML = `
          <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">FFT Grid (NGX×NGY×NGZ)</div><div class="vaspan-metric-val">${gridObj.ngx} × ${gridObj.ngy} × ${gridObj.ngz}</div></div>
          <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">Max Accumulation (+Δρ)</div><div class="vaspan-metric-val" style="color:#b45309;">+${gridObj.maxVal.toFixed(4)} e/Å³</div></div>
          <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">Max Depletion (−Δρ)</div><div class="vaspan-metric-val" style="color:#0369a1;">${gridObj.minVal.toFixed(4)} e/Å³</div></div>
          <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">Peak Charge Transfer |ΔQ|</div><div class="vaspan-metric-val">${gridObj.maxPosTransfer.toFixed(4)} e</div></div>
        `;
      }
    }

    if (volMode === "elf") {
      P.drawXYPlot("vaspan-chdiff-1d-canvas", {
        title: "(a) Planar-Averaged Electron Localization Function ELF(z)", filename: "VASP_ELF_1D",
        xLabel: "z-Axis Coordinate (Å)", yLabel: "Planar Average ELF(z)",
        xMin: 0, xMax: gridObj.zAng[gridObj.zAng.length - 1] || 20, yMin: 0, yMax: 1.05,
        hLines: [{ y: 0.5, color: "#0f766e", dash: [4, 3], label: "ELF = 0.5 (Electron Gas)", dy: -5 }],
        series: [{ x: gridObj.zAng, y: gridObj.planarZ, color: "#dc2626", lw: 2.0, fillZero: true, label: "ELF(z)" }],
        exportData: { headers: ["z_Ang", "ELF_planar"], rows: gridObj.zAng.map((z, i) => [z, gridObj.planarZ[i]]) }
      });
    } else {
      const maxAbsP = Math.max(...gridObj.planarZ.map(Math.abs), ...gridObj.cumQ.map(Math.abs), 0.01) * 1.25;
      P.drawXYPlot("vaspan-chdiff-1d-canvas", {
        title: "(a) Planar-Integrated Δρ(z) & Charge Transfer ΔQ(z)", filename: "VASP_ChargeDiff_1D",
        xLabel: "z-Axis Coordinate (Å)", yLabel: "Δρ(z) (e/Å) & ΔQ(z) (e)",
        xMin: 0, xMax: gridObj.zAng[gridObj.zAng.length - 1] || 20, yMin: -maxAbsP, yMax: maxAbsP,
        hLines: [{ y: 0, color: "#475569", dash: [4, 3] }],
        series: [
          { x: gridObj.zAng, y: gridObj.planarZ, color: "#b45309", lw: 1.9, fillZero: true, label: "Δρ(z) (e/Å)" },
          { x: gridObj.zAng, y: gridObj.cumQ, color: "#1d4ed8", lw: 1.8, dash: [5, 3], label: "Cumulative ΔQ(z) (e)" }
        ],
        exportData: { headers: ["z_Ang", "DeltaRho_e_per_A", "DeltaQ_e"], rows: gridObj.zAng.map((z, i) => [z, gridObj.planarZ[i], gridObj.cumQ[i]]) }
      });
    }

    // 2D Slice Extraction (Zoomable!)
    const params = S.latticeToCellParams(ds.struct.lattice);
    let nx = gridObj.ngx, ny = gridObj.ngz, xMaxVal = params.a, yMaxVal = params.c, xLbl = "x (Å)", yLbl = "z (Å)";
    const slice = [];
    if (plane === "XZ") {
      const iy = Math.max(0, Math.min(gridObj.ngy - 1, Math.round(fracPos * (gridObj.ngy - 1))));
      for (let iz = 0; iz < gridObj.ngz; iz++) for (let ix = 0; ix < gridObj.ngx; ix++) slice.push(gridObj.data[ix + gridObj.ngx * (iy + gridObj.ngy * iz)]);
    } else if (plane === "YZ") {
      nx = gridObj.ngy; ny = gridObj.ngz; xMaxVal = params.b; yMaxVal = params.c; xLbl = "y (Å)"; yLbl = "z (Å)";
      const ix = Math.max(0, Math.min(gridObj.ngx - 1, Math.round(fracPos * (gridObj.ngx - 1))));
      for (let iz = 0; iz < gridObj.ngz; iz++) for (let iy = 0; iy < gridObj.ngy; iy++) slice.push(gridObj.data[ix + gridObj.ngx * (iy + gridObj.ngy * iz)]);
    } else {
      nx = gridObj.ngx; ny = gridObj.ngy; xMaxVal = params.a; yMaxVal = params.b; xLbl = "x (Å)"; yLbl = "y (Å)";
      const iz = Math.max(0, Math.min(gridObj.ngz - 1, Math.round(fracPos * (gridObj.ngz - 1))));
      for (let iy = 0; iy < gridObj.ngy; iy++) for (let ix = 0; ix < gridObj.ngx; ix++) slice.push(gridObj.data[ix + gridObj.ngx * (iy + gridObj.ngy * iz)]);
    }

    P.drawHeatmap2D("vaspan-chdiff-2d-canvas", {
      title: `(b) 2D ${volMode === "elf" ? "ELFCAR" : "Δρ"} Slice (${plane} @ ${Math.round(fracPos * 100)}%)`,
      filename: volMode === "elf" ? "VASP_ELF_2D_Slice" : "VASP_ChargeDiff_2D_Slice",
      nx, ny, grid: slice,
      vMin: volMode === "elf" ? 0 : gridObj.minVal,
      vMax: volMode === "elf" ? 1 : gridObj.maxVal,
      palette: volMode === "elf" ? "elf" : "diverging",
      xMaxVal, yMaxVal, xLabel: xLbl, yLabel: yLbl, unitLabel: volMode === "elf" ? "ELF" : "e/Å³",
      exportData: { headers: ["ix", "iy", volMode === "elf" ? "ELF" : "DeltaRho_e_A3"], rows: slice.map((v, k) => [k % nx, Math.floor(k / nx), v]) }
    });
  }

  // ---------- 6. PHONON DISPERSION, PHONON DOS & HARMONIC THERMODYNAMICS ----------
  function renderPhononThermoPane(appState) {
    const P = global.VASPAN_PLOTS;
    const ds = appState.dataset;
    const ph = ds.phonon;
    if (!ph) return;
    const th = ph.thermo;

    const strip = document.getElementById("vaspan-phonon-summary");
    if (strip) {
      strip.innerHTML = `
        <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">Dynamical Stability</div><div class="vaspan-metric-val" style="color:${th.isDynamicallyStable ? "#15803d" : "#dc2626"};">${th.isDynamicallyStable ? "STABLE ✅ (0 imag)" : `UNSTABLE ⚠️ (${th.nImaginary} imag)`}</div></div>
        <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">Zero-Point Energy (ZPE)</div><div class="vaspan-metric-val">${th.zpeEv.toFixed(4)} eV (${th.zpeKjMol.toFixed(1)} kJ/mol)</div></div>
        <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">T·S @ 300 K (for ΔG)</div><div class="vaspan-metric-val">${th.TS300_eV.toFixed(4)} eV</div></div>
        <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">Free Energy F (300 K)</div><div class="vaspan-metric-val">${th.F300_kJ.toFixed(2)} kJ/mol</div></div>
        <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">Heat Capacity C<sub>V</sub> (300 K)</div><div class="vaspan-metric-val">${th.Cv300_J.toFixed(1)} J/(mol·K)</div></div>
      `;
    }

    // Left: Phonon Dispersion (or Phonon DOS if only OUTCAR Γ-modes loaded)
    if (ph.dispersion && ph.dispersion.branches.length) {
      const disp = ph.dispersion;
      const kMax = disp.kDist[disp.kDist.length - 1] || 1;
      const allF = disp.branches.flat();
      const fMin = Math.min(-0.5, Math.min(...allF) - 0.5);
      const fMax = Math.max(12, Math.max(...allF) + 1.2);
      const series = disp.branches.map((br, bi) => ({
        x: disp.kDist, y: br,
        color: bi < 3 ? "#1d4ed8" : "#b45309",
        lw: 1.8, breakOnRepeat: true,
        label: bi === 0 ? "Acoustic Modes" : (bi === 3 ? "Optical Modes" : null)
      }));
      P.drawXYPlot("vaspan-phonon-disp-canvas", {
        title: `(a) Phonon Dispersion — ${ds.formula}`, filename: "VASP_Phonon_Dispersion",
        xLabel: "Wave Vector q-Path", yLabel: "Frequency ν (THz)",
        xMin: 0, xMax: kMax, yMin: fMin, yMax: fMax,
        customXTicks: disp.ticks,
        vLines: disp.ticks.map(t => ({ x: t.x, color: "#94a3b8", lw: 1.0 })),
        hLines: [{ y: 0, color: "#dc2626", dash: [5, 4], lw: 1.1, label: "0 THz (Stability)" }],
        series,
        exportData: { headers: ["q_dist", ...disp.branches.map((_, i) => `Branch_${i + 1}_THz`)], rows: disp.kDist.map((q, ik) => [q, ...disp.branches.map(b => b[ik])]) }
      });
    } else {
      P.drawXYPlot("vaspan-phonon-disp-canvas", {
        title: `(a) Phonon Vibrational DOS — ${ph.source}`, filename: "VASP_Phonon_DOS",
        xLabel: "Frequency ν (THz)", yLabel: "Phonon DOS (arb. units)",
        xMin: Math.min(0, ph.dosFreq[0]), xMax: ph.dosFreq[ph.dosFreq.length - 1],
        yMin: 0, yMax: Math.max(...ph.dosVal, 1) * 1.15,
        vLines: [{ x: 0, color: "#dc2626", dash: [5, 4], lw: 1.2 }],
        series: [{ x: ph.dosFreq, y: ph.dosVal, color: "#0f766e", lw: 1.9, fillZero: true, label: "Phonon DOS" }],
        exportData: { headers: ["Freq_THz", "Phonon_DOS"], rows: ph.dosFreq.map((f, i) => [f, ph.dosVal[i]]) }
      });
    }

    // Right: Harmonic Thermodynamics (F, S, Cv vs T)
    const yMax = Math.max(...th.Cv_J, ...th.S_J, ...th.F_kJ.map(Math.abs), 20) * 1.15;
    const yMin = Math.min(0, ...th.F_kJ) * 1.15;
    P.drawXYPlot("vaspan-phonon-thermo-canvas", {
      title: "(b) Harmonic Thermodynamics: F(T), S(T) & C_V(T)", filename: "VASP_Harmonic_Thermodynamics",
      xLabel: "Temperature T (K)", yLabel: "F (kJ/mol)  /  S, C_V (J/mol·K)",
      xMin: 0, xMax: 1000, yMin, yMax,
      vLines: [{ x: 300, color: "#94a3b8", dash: [4, 3] }],
      hLines: [{ y: 0, color: "#475569", dash: [], lw: 0.9 }],
      series: [
        { x: th.temps, y: th.Cv_J, color: "#1d4ed8", lw: 2.0, label: "C_V(T) [J/mol·K]" },
        { x: th.temps, y: th.S_J, color: "#0f766e", lw: 1.9, label: "Entropy S(T) [J/mol·K]" },
        { x: th.temps, y: th.F_kJ, color: "#dc2626", lw: 1.9, dash: [5, 3], label: "Free Energy F(T) [kJ/mol]" }
      ],
      exportData: { headers: ["Temp_K", "F_kJ_mol", "S_J_molK", "Cv_J_molK", "Evib_kJ_mol"], rows: th.temps.map((t, i) => [t, th.F_kJ[i], th.S_J[i], th.Cv_J[i], th.E_vib_kJ[i]]) }
    });
  }

  // ---------- 7. AIMD TRAJECTORY (T, MSD + Diffusion D, RDF, COM-VACF VDOS) ----------
  function renderAimdPane(appState) {
    const P = global.VASPAN_PLOTS;
    const md = appState.dataset.aimd;
    if (!md) return;

    let peakVdosIdx = 0;
    md.vdosNorm.forEach((v, i) => { if (v > md.vdosNorm[peakVdosIdx]) peakVdosIdx = i; });
    const peakTHz = md.vdosFreqTHz[peakVdosIdx] || 0;
    // Einstein 3D Diffusion Coefficient D = MSD / (6 t) in cm²/s (1 Å²/ps = 1e-4 cm²/s)
    const tTotalPs = Math.max(1e-4, md.timePs[md.timePs.length - 1]);
    const diffCm2s = (md.msd[md.msd.length - 1] / (6 * tTotalPs)) * 1e-4;

    const strip = document.getElementById("vaspan-aimd-summary");
    if (strip) {
      strip.innerHTML = `
        <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">Frames / Duration</div><div class="vaspan-metric-val">${md.nFrames} steps (${tTotalPs.toFixed(2)} ps)</div></div>
        <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">Temperature ⟨T⟩ ± σ</div><div class="vaspan-metric-val">${md.avgT.toFixed(1)} ± ${md.stdT.toFixed(1)} K</div></div>
        <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">Energy Drift</div><div class="vaspan-metric-val">${md.eDriftMeVPerAtomPs.toFixed(2)} meV/at·ps</div></div>
        <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">Diffusion Coeff. D</div><div class="vaspan-metric-val">${diffCm2s.toExponential(2)} cm²/s</div></div>
        <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">Peak VDOS Mode</div><div class="vaspan-metric-val">${peakTHz.toFixed(2)} THz (${(peakTHz * 33.356).toFixed(0)} cm⁻¹)</div></div>
      `;
    }

    const tMax = Math.max(0.05, tTotalPs);
    P.drawXYPlot("vaspan-aimd-te-canvas", {
      title: "(a) AIMD Temperature T(t) Evolution", filename: "VASP_AIMD_Temp",
      xLabel: "Simulation Time (ps)", yLabel: "Temperature (K)",
      xMin: 0, xMax: tMax, yMin: Math.min(...md.tempSeries) - 35, yMax: Math.max(...md.tempSeries) + 35,
      hLines: [{ y: md.avgT, color: "#b45309", dash: [5, 4], label: `⟨T⟩=${md.avgT.toFixed(0)} K` }],
      series: [{ x: md.timePs, y: md.tempSeries, color: "#dc2626", lw: 1.8, label: "T(t)" }],
      exportData: { headers: ["Time_ps", "Temp_K", "Energy_eV"], rows: md.timePs.map((t, i) => [t, md.tempSeries[i], md.energySeries[i]]) }
    });

    P.drawXYPlot("vaspan-aimd-msd-canvas", {
      title: "(b) Mean Squared Displacement MSD(t)", filename: "VASP_AIMD_MSD",
      xLabel: "Simulation Time (ps)", yLabel: "MSD (Å²)",
      xMin: 0, xMax: tMax, yMin: 0, yMax: Math.max(...md.msd, 0.01) * 1.2,
      series: [{ x: md.timePs, y: md.msd, color: "#1d4ed8", lw: 1.9, fillZero: true, label: "All Atoms MSD" }],
      exportData: { headers: ["Time_ps", "MSD_A2"], rows: md.timePs.map((t, i) => [t, md.msd[i]]) }
    });

    P.drawXYPlot("vaspan-aimd-rdf-canvas", {
      title: "(c) Radial Distribution Function g(r)", filename: "VASP_AIMD_RDF",
      xLabel: "Pair Distance r (Å)", yLabel: "g(r) (arb. units)",
      xMin: 0.5, xMax: 6.0, yMin: 0, yMax: Math.max(...md.rdfG, 2) * 1.15,
      hLines: [{ y: 1, color: "#94a3b8", dash: [4, 3] }],
      series: [{ x: md.rdfR, y: md.rdfG, color: "#0f766e", lw: 1.9, fillZero: true, label: "Total RDF g(r)" }],
      exportData: { headers: ["r_Ang", "g_r"], rows: md.rdfR.map((r, i) => [r, md.rdfG[i]]) }
    });

    P.drawXYPlot("vaspan-aimd-vdos-canvas", {
      title: "(d) Vibrational DOS from COM-Subtracted VACF", filename: "VASP_AIMD_VDOS",
      xLabel: "Frequency ν (THz)", yLabel: "Normalized VDOS (a.u.)",
      xMin: 0, xMax: 22, yMin: 0, yMax: 1.15,
      series: [{ x: md.vdosFreqTHz, y: md.vdosNorm, color: "#7c3aed", lw: 1.9, fillZero: true, label: "VDOS(ω)" }],
      exportData: { headers: ["Freq_THz", "Freq_cm-1", "VDOS_norm"], rows: md.vdosFreqTHz.map((f, i) => [f, f * 33.3564, md.vdosNorm[i]]) }
    });
  }

  // ---------- 8. MAGNETISM, SOC MAE & ELASTIC TENSOR Cij ----------
  function renderMagMaeElasticPane(appState) {
    const P = global.VASPAN_PLOTS;
    const S = global.VASPAN_STRUCT;
    const ds = appState.dataset;
    const out = ds.outcar || {};
    const el = out.elastic;
    const sites = (out.magSites?.z?.length ? out.magSites.z : out.magSites?.x) || [];

    // Live MAE from inputs (E[100] - E[001])
    const e001 = parseFloat(document.getElementById("vaspan-mae-e001")?.value) || (ds.mae?.e001 ?? -21.4826);
    const e100 = parseFloat(document.getElementById("vaspan-mae-e100")?.value) || (ds.mae?.e100 ?? -21.4825);
    const nMag = Math.max(1, parseInt(document.getElementById("vaspan-mae-nmag")?.value, 10) || (ds.mae?.nMagAtoms ?? 1));
    const maeEv = e100 - e001;
    const maeUeVPerAtom = (maeEv * 1e6) / nMag;
    const areaA2 = (ds.struct && S) ? (S.analyzeStructure(ds.struct).area2D || 10) : 10;
    // 1 eV / Å² = 16021.766 mJ/m²
    const maeMjM2 = (maeEv / areaA2) * 16021.766;
    const easyAxis = Math.abs(maeUeVPerAtom) < 1 ? "Isotropic" : (maeUeVPerAtom > 0 ? "Out-of-Plane [001] (PMA)" : "In-Plane [100] (IMA)");

    const strip = document.getElementById("vaspan-magel-summary");
    if (strip) {
      strip.innerHTML = `
        <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">Total Mag. Moment</div><div class="vaspan-metric-val">${_fmt(out.totalMagZ, 3)} µ<sub>B</sub></div></div>
        <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">SOC MAE (E<sub>[100]</sub>−E<sub>[001]</sub>)</div><div class="vaspan-metric-val" style="color:#9a3412;">${maeUeVPerAtom >= 0 ? "+" : ""}${maeUeVPerAtom.toFixed(1)} µeV/at (${maeMjM2.toFixed(2)} mJ/m²)</div></div>
        <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">Magnetic Easy Axis</div><div class="vaspan-metric-val">${easyAxis}</div></div>
        <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">Born Stability</div><div class="vaspan-metric-val" style="color:${el?.bornStable ? "#15803d" : "#dc2626"};">${el ? (el.bornStable ? "STABLE ✅" : "UNSTABLE ⚠️") : "—"}</div></div>
        <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">VRH Moduli B / G / E</div><div class="vaspan-metric-val">${_fmt(el?.B, 1)} / ${_fmt(el?.G, 1)} / ${_fmt(el?.E, 1)} GPa</div></div>
        <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">Poisson ν / Pugh B/G</div><div class="vaspan-metric-val">${_fmt(el?.nu, 3)} · ${el ? `${el.pugh.toFixed(2)} (${el.ductile ? "Ductile" : "Brittle"})` : "—"}</div></div>
      `;
    }

    const xIdx = sites.map(s => s.ion), mTot = sites.map(s => s.tot), mD = sites.map(s => s.d);
    const mAbs = Math.max(0.5, ...mTot.map(Math.abs)) * 1.25;
    P.drawXYPlot("vaspan-mag-canvas", {
      title: `Site-Resolved Magnetic Moments — ${ds.formula}`, filename: "VASP_Site_Magnetism",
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
        <tr><td>${s.ion}</td><td><strong>${_esc(ds.struct?.atoms[i]?.el || s.el || "?")}</strong></td>
        <td>${s.s.toFixed(3)}</td><td>${s.p.toFixed(3)}</td><td>${s.d.toFixed(3)}</td><td><strong>${s.tot.toFixed(3)} µ<sub>B</sub></strong></td></tr>`).join("") || `<tr><td colspan="6" style="text-align:center;color:#64748b;">No site magnetization block in OUTCAR.</td></tr>`;
    }

    if (el && el.C) {
      const flat = [];
      let cMax = 1;
      for (let r = 0; r < 6; r++) for (let c = 0; c < 6; c++) { flat.push(el.C[r][c]); if (Math.abs(el.C[r][c]) > cMax) cMax = Math.abs(el.C[r][c]); }
      P.drawHeatmap2D("vaspan-elastic-canvas", {
        title: "Elastic Stiffness Matrix Cᵢⱼ (GPa)", filename: "VASP_Elastic_Cij",
        nx: 6, ny: 6, grid: flat, vMin: 0, vMax: cMax,
        labels6: ["xx", "yy", "zz", "yz", "xz", "xy"], unitLabel: "GPa",
        exportData: { headers: ["Voigt", "C1", "C2", "C3", "C4", "C5", "C6"], rows: el.C.map((row, i) => [`C${i + 1}`, ...row]) }
      });
      const bornDiv = document.getElementById("vaspan-born-list");
      if (bornDiv) {
        bornDiv.innerHTML = el.bornChecks.map(ch => `
          <div class="vaspan-born-item ${ch.pass ? "pass" : "fail"}"><span>${ch.rule}</span><strong>${ch.pass ? "PASS ✅" : "FAIL ❌"}</strong></div>`).join("");
      }
    }
  }

  // ---------- 9. VTST CI-NEB DIFFUSION BARRIER & CATALYSIS ΔG DIAGRAM ----------
  function renderNebCatalysisPane(appState) {
    const P = global.VASPAN_PLOTS;
    const Parsers = global.VASPAN_PARSERS;
    const ds = appState.dataset;
    const neb = ds.neb;
    const catPath = document.getElementById("vaspan-cat-pathway")?.value || "oer";
    const catU = parseFloat(document.getElementById("vaspan-cat-U")?.value) || 0.0;
    const catT = parseFloat(document.getElementById("vaspan-cat-T")?.value) || 298.15;
    const cat = Parsers.buildCatalysisFreeEnergy(catPath, catU, catT);
    ds.catalysis = cat;

    const strip = document.getElementById("vaspan-neb-summary");
    if (strip) {
      strip.innerHTML = `
        <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">CI-NEB Forward Barrier E<sub>a</sub><sup>f</sup></div><div class="vaspan-metric-val" style="color:#dc2626;">${_fmt(neb?.forwardEa, 3)} eV</div></div>
        <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">CI-NEB Reverse Barrier E<sub>a</sub><sup>r</sup></div><div class="vaspan-metric-val">${_fmt(neb?.reverseEa, 3)} eV</div></div>
        <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">Reaction Energy ΔE<sub>rxn</sub></div><div class="vaspan-metric-val">${neb ? (neb.deltaERxn >= 0 ? "+" : "") + neb.deltaERxn.toFixed(3) + " eV" : "—"}</div></div>
        <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">Transition State (TS)</div><div class="vaspan-metric-val">Image ${neb?.images?.[neb.tsIdx]?.label || "—"}</div></div>
        <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">Catalysis RDS (${catPath.toUpperCase()})</div><div class="vaspan-metric-val">${_esc(cat.rdsStep)}</div></div>
        <div class="vaspan-metric-pill"><div class="vaspan-metric-lbl">Overpotential η</div><div class="vaspan-metric-val" style="color:#0f766e;">${cat.overpotential.toFixed(3)} V</div></div>
      `;
    }

    if (neb) {
      const imX = neb.images.map(m => m.coord);
      const imY = neb.images.map(m => m.dE);
      const yMin = Math.min(0, ...neb.splineY, ...imY) - 0.1;
      const yMax = Math.max(...neb.splineY, ...imY, 0.2) * 1.24;
      const ts = neb.images[neb.tsIdx];
      P.drawXYPlot("vaspan-neb-canvas", {
        title: `(a) VTST CI-NEB Minimum Energy Path (E_a = ${neb.forwardEa.toFixed(3)} eV)`, filename: "VASP_CINEB_MEP",
        xLabel: "Normalized Reaction Coordinate", yLabel: "Relative Energy ΔE (eV)",
        xMin: -0.05, xMax: 1.05, yMin, yMax,
        hLines: [{ y: 0, color: "#94a3b8", dash: [4, 3] }],
        annotations: ts ? [{ x: ts.coord, y: ts.dE, color: "#dc2626", text: `TS: ${neb.forwardEa.toFixed(3)} eV`, align: "right", dy: -10 }] : [],
        series: [
          { x: neb.splineX, y: neb.splineY, color: "#1d4ed8", lw: 2.1, fillZero: true, label: "Cubic Spline MEP" },
          { x: imX, y: imY, color: "#dc2626", scatterOnly: true, markers: true, markerR: 4.8, markerRing: true, label: "NEB Images (00–0N)" }
        ],
        exportData: { headers: ["Image", "Coord", "E_total_eV", "DeltaE_eV", "TangentForce_eV_A"], rows: neb.images.map(m => [m.label, m.coord, m.E, m.dE, m.force]) }
      });
    }

    // Step-plateau Free Energy Diagram ΔG (U=0 and U=appliedU)
    const buildStepCurve = (vals) => {
      const xs = [], ys = [];
      vals.forEach((v, i) => {
        xs.push(i - 0.32, i + 0.32);
        ys.push(v, v);
      });
      return { xs, ys };
    };
    const c0 = buildStepCurve(cat.rows.map(r => r.dG0));
    const cU = buildStepCurve(cat.rows.map(r => r.dGU));
    const allY = [...c0.ys, ...cU.ys];
    const yMinC = Math.min(0, ...allY) - 0.45, yMaxC = Math.max(0.5, ...allY) + 0.6;
    const catSeries = [{ x: c0.xs, y: c0.ys, color: "#1d4ed8", lw: 2.4, label: "U = 0.00 V (RHE)" }];
    if (Math.abs(catU) > 1e-4) catSeries.push({ x: cU.xs, y: cU.ys, color: "#dc2626", lw: 2.4, dash: [5, 3], label: `U = ${catU.toFixed(2)} V (RHE)` });

    P.drawXYPlot("vaspan-cat-canvas", {
      title: `(b) ${cat.key.toUpperCase()} Gibbs Free Energy ΔG (η = ${cat.overpotential.toFixed(2)} V)`, filename: `VASP_Catalysis_${cat.key.toUpperCase()}`,
      xLabel: "Reaction Intermediate Step", yLabel: "Gibbs Free Energy ΔG (eV)",
      xMin: -0.6, xMax: cat.rows.length - 0.4, yMin: yMinC, yMax: yMaxC,
      customXTicks: cat.rows.map((r, i) => ({ x: i, label: r.label })),
      hLines: [{ y: 0, color: "#94a3b8", dash: [4, 3] }],
      series: catSeries,
      exportData: { headers: ["Step", "dE_DFT_eV", "dZPE_eV", "TdS_eV", "dG_U0_eV", "dG_U_eV"], rows: cat.rows.map(r => [r.label, r.dE, r.dZpe, r.tDs, r.dG0, r.dGU]) }
    });
  }

  global.VASPAN_ANALYSIS = {
    renderActivePane,
    renderConvEosPane,
    renderBandDosPane,
    renderOpticsPane,
    renderPotentialBaderPane,
    renderChdiffElfPane,
    renderPhononThermoPane,
    renderAimdPane,
    renderMagMaeElasticPane,
    renderNebCatalysisPane
  };
})(typeof window !== "undefined" ? window : globalThis);
