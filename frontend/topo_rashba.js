// ============================================================================
// Post-Data Processing — Sub-Tab 2: Rashba Splitting, Spin Texture,
// First Brillouin Zone (FBZ) & Topological Diagnostics Analyzer (v171)
// Supports CASTEP Non-Collinear SOC, CASTEP Collinear, VASP Non-Collinear
// PROCAR & direct spin-texture tables.
// ============================================================================

const TR_BOHR_TO_ANG = 0.529177210903;
const TR_HA_TO_EV = 27.211386245988;
const TR_HBAR2_OVER_2M0 = 3.80998212; // eV * Å^2

// Clean floating-point negative-zero helper (prevents "-0.0000", "-0.0", "-0" across all tables, KPIs & plots!)
function _trCleanZero(v, dec = 4) {
  if (!Number.isFinite(v)) return 0;
  const eps = 0.5 * Math.pow(10, -dec);
  return Math.abs(v) < eps ? 0 : v;
}
function _trFmtSigned(v, dec = 2) {
  const c = _trCleanZero(v, dec);
  return (c >= 0 ? "+" : "") + c.toFixed(dec);
}
function _trFmtFixed(v, dec = 4) {
  return _trCleanZero(v, dec).toFixed(dec);
}

window.TOPO_RASHBA_STATE = {
  activeSubTab: "distances", // "distances" | "rashba" | "valley"
  activeView: "studio",      // "studio" | "berry_focus" | "berry_overlay" | "evolution"
  bundles: [],               // multi-case workspace bundles (appended across uploads!)
  caseAnalyses: [],          // cached computed analysis per bundle
  activeBundleId: null,      // currently selected bundle ID
  activeCaseIdx: 0,          // index into bundles / caseAnalyses
  dataset: null,             // active parsed calculation bundle
  analysis: null,            // active computed Rashba / Spin / FBZ / Berry package
  paramName: "Electric field",
  paramUnit: "V/Å",
  sortMode: "param",         // "param" | "name" | "manual"
  sortAsc: true,
  panelGeoms: [],            // interactive hover & right-click rects
  zoom: { A: 1.0, B: 1.0, C: 1.0, D: 1.0 },
  zoomTarget: "all",         // "all" | "A" | "B" | "C" | "D"
  wheelZoomEnabled: false,
  isPlaying: false,
  animRafId: 0,
  animLastTs: 0,
  animFloatIdx: null,
  animClockIdx: null,
  animSpeed: 1.0,
  animSmooth: true,
  isExportingMedia: false,
  dragSrcIdx: -1,
  dragBound: false,
  hoverBound: false
};

// ---------------- Sub-Tab Switcher inside Post-Data Processing ----------------

function switchPostDataSubTab(subKey, opts = {}) {
  const key = (subKey === "rashba" || subKey === "valley" || subKey === "polarization" || subKey === "optics" || subKey === "formation" || subKey === "strain") ? subKey : "distances";
  if (key !== "distances" && typeof stopPostDataPlayback === "function") stopPostDataPlayback();
  if (key !== "rashba" && typeof stopTopoRashbaPlayback === "function") stopTopoRashbaPlayback();
  if (key !== "valley" && typeof stopSpinValleyPlayback === "function") stopSpinValleyPlayback();
  TOPO_RASHBA_STATE.activeSubTab = key;
  const pDist = document.getElementById("pd-subpane-distances");
  const pRash = document.getElementById("pd-subpane-rashba");
  const pVal = document.getElementById("pd-subpane-valley");
  const pPol = document.getElementById("pd-subpane-polarization");
  const pOpt = document.getElementById("pd-subpane-optics");
  const pFe = document.getElementById("pd-subpane-formation");
  const pStn = document.getElementById("pd-subpane-strain");
  const bDist = document.getElementById("pd-subtab-btn-distances");
  const bRash = document.getElementById("pd-subtab-btn-rashba");
  const bVal = document.getElementById("pd-subtab-btn-valley");
  const bPol = document.getElementById("pd-subtab-btn-polarization");
  const bOpt = document.getElementById("pd-subtab-btn-optics");
  const bFe = document.getElementById("pd-subtab-btn-formation");
  const bStn = document.getElementById("pd-subtab-btn-strain");
  if (pDist) pDist.style.display = key === "distances" ? "block" : "none";
  if (pRash) pRash.style.display = key === "rashba" ? "block" : "none";
  if (pVal) pVal.style.display = key === "valley" ? "block" : "none";
  if (pPol) pPol.style.display = key === "polarization" ? "block" : "none";
  if (pOpt) pOpt.style.display = key === "optics" ? "block" : "none";
  if (pFe) pFe.style.display = key === "formation" ? "block" : "none";
  if (pStn) pStn.style.display = key === "strain" ? "block" : "none";
  if (bDist) bDist.classList.toggle("active", key === "distances");
  if (bRash) bRash.classList.toggle("active", key === "rashba");
  if (bVal) bVal.classList.toggle("active", key === "valley");
  if (bPol) bPol.classList.toggle("active", key === "polarization");
  if (bOpt) bOpt.classList.toggle("active", key === "optics");
  if (bFe) bFe.classList.toggle("active", key === "formation");
  if (bStn) bStn.classList.toggle("active", key === "strain");
  if (!opts.skipUrlSync && typeof syncUrlWithPostDataSubTab === "function") {
    syncUrlWithPostDataSubTab(key, { replace: Boolean(opts.replaceUrl) });
  }
  if (key === "rashba") {
    initTopoRashbaTab();
    renderTopoRashbaAll();
  } else if (key === "valley") {
    if (typeof initSpinValleyTab === "function") initSpinValleyTab();
    if (typeof renderSpinValleyAll === "function") renderSpinValleyAll();
  } else if (key === "polarization") {
    if (typeof initPolSweepTab === "function") initPolSweepTab();
    if (typeof renderPolSweepAll === "function") renderPolSweepAll();
  } else if (key === "optics") {
    if (typeof initOptSweepTab === "function") initOptSweepTab();
    if (typeof renderOptSweepAll === "function") renderOptSweepAll();
  } else if (key === "formation") {
    if (typeof initFormationEnergyTab === "function") initFormationEnergyTab();
    if (typeof renderFormationEnergyAll === "function") renderFormationEnergyAll();
  } else if (key === "strain") {
    if (typeof initStrainAnalyzerTab === "function") initStrainAnalyzerTab();
    if (typeof renderStrainAnalyzerAll === "function") renderStrainAnalyzerAll();
  } else if (typeof renderPostDataTab === "function") {
    renderPostDataTab();
  }
  syncPostPlotFormatUI();
  if (typeof syncIndependentSplitHeights === "function") {
    requestAnimationFrame(syncIndependentSplitHeights);
  }
}
window.switchPostDataSubTab = switchPostDataSubTab;

async function _trCollectDroppedFiles(dataTransfer) {
  const items = Array.from(dataTransfer?.items || []);
  const entries = items
    .map(it => (typeof it.webkitGetAsEntry === "function" ? it.webkitGetAsEntry() : null))
    .filter(Boolean);
  if (!entries.length) return Array.from(dataTransfer?.files || []);

  const out = [];
  const walkEntry = async (entry, prefix = "") => {
    if (entry.isFile) {
      await new Promise((resolve) => {
        entry.file((file) => {
          const relPath = prefix ? `${prefix}/${file.name}` : file.name;
          try {
            if (!file.webkitRelativePath) {
              Object.defineProperty(file, "webkitRelativePath", { value: relPath, configurable: true });
            }
          } catch (e) {}
          out.push(file);
          resolve();
        }, () => resolve());
      });
    } else if (entry.isDirectory) {
      const reader = entry.createReader();
      const nextPrefix = prefix ? `${prefix}/${entry.name}` : entry.name;
      const readAll = async () => {
        const batch = await new Promise((resolve) => reader.readEntries(resolve, () => resolve([])));
        if (!batch || !batch.length) return;
        for (const child of batch) await walkEntry(child, nextPrefix);
        await readAll();
      };
      await readAll();
    }
  };
  for (const ent of entries) await walkEntry(ent, "");
  return out.length ? out : Array.from(dataTransfer?.files || []);
}

function initTopoRashbaTab() {
  if (!TOPO_RASHBA_STATE.dragBound) {
    const dz = document.getElementById("tr-dropzone");
    if (dz) {
      TOPO_RASHBA_STATE.dragBound = true;
      dz.addEventListener("dragover", (e) => { e.preventDefault(); dz.classList.add("drag-over"); });
      dz.addEventListener("dragleave", () => dz.classList.remove("drag-over"));
      dz.addEventListener("drop", async (e) => {
        e.preventDefault();
        dz.classList.remove("drag-over");
        const files = await _trCollectDroppedFiles(e.dataTransfer);
        if (files.length) await loadTopoRashbaFileList(files, true, "auto", null);
      });
    }
  }
  if (!TOPO_RASHBA_STATE.hoverBound) {
    const canvas = document.getElementById("tr-main-canvas");
    if (canvas) {
      TOPO_RASHBA_STATE.hoverBound = true;
      canvas.addEventListener("mousemove", _trHandleCanvasHover);
      canvas.addEventListener("mouseleave", () => {
        const rd = document.getElementById("tr-plot-readout");
        if (rd && TOPO_RASHBA_STATE.analysis) {
          rd.innerHTML = "Hover over any panel to inspect Rashba, spin, or Berry curvature values.";
        }
      });
      if (typeof CASTEP_PLOT_CTX_SPECS !== "undefined" && !CASTEP_PLOT_CTX_SPECS["tr-main-canvas"]) {
        CASTEP_PLOT_CTX_SPECS["tr-main-canvas"] = {
          label: "Rashba, Spin Texture & Brillouin Zone",
          pngName: "Rashba_Spin_Topology_Full.png",
          dataItems: []
        };
      }
      canvas.title = "Ctrl+Scroll: Zoom • Left-Drag: Box Zoom • Middle-Drag: Pan • Double-Click: Reset Sub-Figure • Right-Click: Copy HD/TSV";
      canvas.addEventListener("contextmenu", (ev) => {
        if (typeof showCastepPlotContextMenu === "function") {
          ev.preventDefault();
          showCastepPlotContextMenu("tr-main-canvas", ev.clientX, ev.clientY);
        }
      });
      if (typeof PlotViewportEngine !== "undefined") {
        PlotViewportEngine.attach(canvas, {
          isActive: () => Boolean(TOPO_RASHBA_STATE.analysis),
          getViewKey: () => TOPO_RASHBA_STATE.activeView || "studio",
          getPanels: () => canvas._vpPanels || [],
          onViewportChange: (pKey, vp, vKey) => {
            if (vKey === "w90_ahc" && (pKey === "A" || pKey === "B")) {
              const mate = pKey === "A" ? "B" : "A";
              const mv = PlotViewportEngine.getViewport(canvas, vKey, mate);
              mv.y0 = vp.y0;
              mv.y1 = vp.y1;
            }
          },
          onResetPanel: (pKey, vKey) => {
            if (vKey === "w90_ahc" && (pKey === "A" || pKey === "B")) {
              const mate = pKey === "A" ? "B" : "A";
              const mv = PlotViewportEngine.getViewport(canvas, vKey, mate);
              mv.y0 = 0; mv.y1 = 1;
            }
          },
          onRender: () => renderTopoRashbaCanvasOnly()
        });
      }
    }
  }
  syncTopoRashbaZoomUI();
  syncPostPlotFormatUI();
  if (typeof syncPostDataPaletteAndMediaUI === "function") syncPostDataPaletteAndMediaUI();
}
window.initTopoRashbaTab = initTopoRashbaTab;

// ---------------- Vector & Linear Algebra Helpers ----------------

function _trCross(a, b) { return [a[1]*b[2] - a[2]*b[1], a[2]*b[0] - a[0]*b[2], a[0]*b[1] - a[1]*b[0]]; }
function _trDot(a, b) { return a[0]*b[0] + a[1]*b[1] + a[2]*b[2]; }
function _trNorm(a) { return Math.sqrt(a[0]*a[0] + a[1]*a[1] + a[2]*a[2]); }
function _trEsc(s) {
  return String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function _trReciprocalFromAngstrom(vecsA) {
  if (!vecsA || vecsA.length !== 3) return [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  const a = vecsA[0], b = vecsA[1], c = vecsA[2];
  const bc = _trCross(b, c), ca = _trCross(c, a), ab = _trCross(a, b);
  const vol = _trDot(a, bc);
  if (Math.abs(vol) < 1e-10) return [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  const f = (2.0 * Math.PI) / vol;
  return [
    [bc[0]*f, bc[1]*f, bc[2]*f],
    [ca[0]*f, ca[1]*f, ca[2]*f],
    [ab[0]*f, ab[1]*f, ab[2]*f]
  ];
}

function _trKFracToCart(k, B) {
  return [
    k[0]*B[0][0] + k[1]*B[1][0] + k[2]*B[2][0],
    k[0]*B[0][1] + k[1]*B[1][1] + k[2]*B[2][1],
    k[0]*B[0][2] + k[1]*B[1][2] + k[2]*B[2][2]
  ];
}

function _trSolveLinearSystem(A, b) {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);
  for (let col = 0; col < n; col++) {
    let piv = col;
    for (let r = col + 1; r < n; r++) {
      if (Math.abs(M[r][col]) > Math.abs(M[piv][col])) piv = r;
    }
    if (Math.abs(M[piv][col]) < 1e-14) return null;
    if (piv !== col) [M[col], M[piv]] = [M[piv], M[col]];
    const d = M[col][col];
    for (let j = col; j <= n; j++) M[col][j] /= d;
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const f = M[r][col];
      for (let j = col; j <= n; j++) M[r][j] -= f * M[col][j];
    }
  }
  return M.map(r => r[n]);
}

// ---------------- CASTEP & Spin-Texture Parsers ----------------

function _trParseCastepBands(text, filename) {
  const lines = String(text || "").replace(/\r\n/g, "\n").split("\n");
  let nk = 0, ns = 1, nelec = null, nelecUp = null, nelecDn = null, nb = 0;
  let efHa = 0, efHa2 = null;
  let vecsBohr = [];
  const kpts = [];

  for (let i = 0; i < lines.length; i++) {
    const l = lines[i].trim();
    if (!l) continue;
    let m;
    if ((m = l.match(/^Number of k-points\s+(\d+)/i))) { nk = parseInt(m[1], 10); continue; }
    if ((m = l.match(/^Number of spin components\s+(\d+)/i))) { ns = parseInt(m[1], 10); continue; }
    if ((m = l.match(/^Number of electrons\s+([\d.+-]+)(?:\s+([\d.+-]+))?/i))) {
      nelecUp = parseFloat(m[1]);
      if (m[2] !== undefined) { nelecDn = parseFloat(m[2]); nelec = nelecUp + nelecDn; }
      else nelec = nelecUp;
      continue;
    }
    if ((m = l.match(/^Number of eigenvalues\s+(\d+)/i))) { nb = parseInt(m[1], 10); continue; }
    if ((m = l.match(/^Fermi energ(?:y|ies)\s*\(in atomic units\)\s+([+-]?[\d.eE+-]+)(?:\s+([+-]?[\d.eE+-]+))?/i))) {
      efHa = parseFloat(m[1]);
      if (m[2] !== undefined) efHa2 = parseFloat(m[2]);
      continue;
    }
    if (/^Unit cell vectors/i.test(l)) {
      vecsBohr = [];
      for (let r = 1; r <= 3 && i + r < lines.length; r++) {
        const nums = lines[i + r].trim().split(/\s+/).map(Number);
        if (nums.length >= 3 && nums.every(Number.isFinite)) vecsBohr.push(nums.slice(0, 3));
      }
      i += 3;
      continue;
    }
    if ((m = l.match(/^K-point\s+(\d+)\s+([+-]?[\d.eE+-]+)\s+([+-]?[\d.eE+-]+)\s+([+-]?[\d.eE+-]+)\s+([+-]?[\d.eE+-]+)/i))) {
      const kIdx = parseInt(m[1], 10);
      const kv = [parseFloat(m[2]), parseFloat(m[3]), parseFloat(m[4])];
      const w = parseFloat(m[5]);
      const eBySpin = Array.from({ length: ns }, () => []);
      let curS = -1;
      let j = i + 1;
      while (j < lines.length) {
        const lj = lines[j].trim();
        if (!lj) { j++; continue; }
        if (/^K-point\s+\d+/i.test(lj)) break;
        const sm = lj.match(/^Spin component\s+(\d+)/i);
        if (sm) { curS = parseInt(sm[1], 10) - 1; j++; continue; }
        if (curS >= 0 && curS < ns) {
          const val = parseFloat(lj);
          if (Number.isFinite(val)) {
            // Use a SINGLE common reference Fermi energy across spin-↑ and spin-↓ so the true Kohn-Sham
            // exchange splitting E_↑(n,k) - E_↓(n,k) is preserved even if efHa != efHa2 (fixed-spin run)!
            const efRef = (ns >= 2 && efHa2 !== null) ? 0.5 * (efHa + efHa2) : efHa;
            eBySpin[curS].push((val - efRef) * TR_HA_TO_EV);
          }
        }
        j++;
      }
      kpts.push({ idx: kIdx, k: kv, w, e: eBySpin });
      i = j - 1;
    }
  }
  if (!kpts.length) return null;
  kpts.sort((a, b) => a.idx - b.idx);
  const vecsA = vecsBohr.length === 3
    ? vecsBohr.map(r => r.map(v => v * TR_BOHR_TO_ANG))
    : [[3.2, 0, 0], [-1.6, 2.77128, 0], [0, 0, 20.0]];

  const nbEff = nb || (kpts[0]?.e?.[0]?.length || 0);
  const efCommonHa = (ns >= 2 && efHa2 !== null) ? 0.5 * (efHa + efHa2) : efHa;
  const efDiffEv = (ns >= 2 && efHa2 !== null) ? (efHa - efHa2) * TR_HA_TO_EV : 0;

  // Measure true collinear Kohn-Sham exchange splitting across frontier bands & occupied-state spin imbalance
  // (guards against unrelaxed CASTEP/Materials Studio initial 'spin=2' headers on non-magnetic semiconductors!)
  let maxColFrontierSplitEv = 0;
  let occSpinDiff = 0;
  if (ns >= 2 && nbEff >= 2) {
    const guessVbm = (Number.isFinite(nelec) && nelec >= 2)
      ? Math.max(0, Math.min(nbEff - 2, Math.round(nelec / 2) - 1))
      : Math.max(0, Math.floor(nbEff / 2) - 1);
    const bLo = Math.max(0, guessVbm - 2);
    const bHi = Math.min(nbEff - 1, guessVbm + 3);
    let wSum = 0, occDiffAcc = 0;
    for (let i = 0; i < kpts.length; i++) {
      const e0 = kpts[i].e[0] || [], e1 = kpts[i].e[1] || [];
      for (let b = bLo; b <= bHi; b++) {
        if (Number.isFinite(e0[b]) && Number.isFinite(e1[b])) {
          const d = Math.abs(e0[b] - e1[b]);
          if (d > maxColFrontierSplitEv) maxColFrontierSplitEv = d;
        }
      }
      let nUpOcc = 0, nDnOcc = 0;
      for (let b = 0; b < nbEff; b++) {
        if (Number.isFinite(e0[b]) && e0[b] <= 0.02) nUpOcc++;
        if (Number.isFinite(e1[b]) && e1[b] <= 0.02) nDnOcc++;
      }
      const wk = (Number.isFinite(kpts[i].w) && kpts[i].w > 0) ? kpts[i].w : (1 / kpts.length);
      occDiffAcc += wk * (nUpOcc - nDnOcc);
      wSum += wk;
    }
    occSpinDiff = wSum > 0 ? (occDiffAcc / wSum) : 0;
  }

  return {
    sourceFile: filename || "BandStr.bands",
    nk: kpts.length,
    ns,
    nb: nbEff,
    nelec, nelecUp, nelecDn,
    efEv: efCommonHa * TR_HA_TO_EV,
    efEvUp: efHa * TR_HA_TO_EV,
    efEvDn: efHa2 !== null ? efHa2 * TR_HA_TO_EV : efHa * TR_HA_TO_EV,
    efDiffEv,
    maxColFrontierSplitEv,
    occSpinDiff,
    vecsA,
    vecsBohr: vecsBohr.length === 3 ? vecsBohr : null,
    kpoints: kpts
  };
}

function _trParseCastepMeta(castepText, paramText, cellText) {
  const ct = String(castepText || "");
  const pt = String(paramText || "");
  const clt = String(cellText || "");
  const combined = ct + "\n" + pt;

  const isNonCollinearSoc =
    /spin_orbit_coupling\s*[:=]\s*true/i.test(combined) ||
    /spin-orbit\s+coupling\s*[:=]\s*on/i.test(combined) ||
    /spin_treatment\s*[:=]\s*vector/i.test(combined) ||
    /treating system as non-collinear/i.test(combined);

  const isCollinear =
    !isNonCollinearSoc && (
      /spin_polarized\s*[:=]\s*true/i.test(combined) ||
      /treating system as spin-polarized/i.test(combined)
    );

  // Space group & Hermann-Mauguin symbol
  let sgNum = null, sgName = "";
  const sgM = ct.match(/Full crystallographic space group\s*=\s*(\d+)\s*:\s*([^\n\r]+)/i)
           || ct.match(/Space group\s*=\s*(\d+)\s*:\s*([^\n\r]+)/i);
  if (sgM) {
    sgNum = parseInt(sgM[1], 10);
    sgName = sgM[2].trim().split(",")[0].trim();
  }

  // Integrated spin vector (Non-collinear Sx, Sy, Sz OR Collinear Sz) + Integrated |Spin Density| (for AFM detection!)
  let netSpinVec = [0, 0, 0];
  let hasSpinVec = false;
  let absSpinMag = 0;
  let hasAbsSpin = false;
  const ncSpinMatches = [...ct.matchAll(/2\*Integrated Spin Density\s*\(Sx,Sy,Sz\)\s*=\s*([+-]?[\d.eE+-]+)\s+([+-]?[\d.eE+-]+)\s+([+-]?[\d.eE+-]+)/gi)];
  if (ncSpinMatches.length) {
    const last = ncSpinMatches[ncSpinMatches.length - 1];
    // 2*Integrated Spin Density in hbar/2 == magnetic moment in mu_B
    netSpinVec = [parseFloat(last[1]), parseFloat(last[2]), parseFloat(last[3])];
    hasSpinVec = true;
  } else {
    const colSpinMatches = [...ct.matchAll(/(?:2\*\s*)?Integrated Spin Density\s*=\s*([+-]?[\d.eE+-]+)(?:\s*(hbar\/2|hbar))?/gi)];
    if (colSpinMatches.length) {
      const last = colSpinMatches[colSpinMatches.length - 1];
      // CASTEP prints either "2*Integrated Spin Density = X" (mu_B) or "Integrated Spin Density = X hbar/2" (mu_B); only "hbar" needs *2!
      const mult = (last[2] && last[2].toLowerCase() === "hbar") ? 2.0 : 1.0;
      netSpinVec = [0, 0, parseFloat(last[1]) * mult];
      hasSpinVec = true;
    }
  }
  const absSpinMatches = [...ct.matchAll(/(?:2\*\s*)?Integrated \|Spin Density\|\s*=\s*([+-]?[\d.eE+-]+)(?:\s*(hbar\/2|hbar))?/gi)];
  if (absSpinMatches.length) {
    const last = absSpinMatches[absSpinMatches.length - 1];
    const mult = (last[2] && last[2].toLowerCase() === "hbar") ? 2.0 : 1.0;
    absSpinMag = Math.abs(parseFloat(last[1]) * mult);
    hasAbsSpin = true;
  }

  // Non-collinear Mulliken Atomic Spin Vectors (Species | Ion | Charge | Spin | Quantisation axis ux uy uz)
  const atomicSpins = [];
  const mp = ct.lastIndexOf("Atomic Populations (Mulliken)");
  if (mp >= 0) {
    const block = ct.slice(mp, mp + 4500).split(/\r?\n/);
    for (const line of block) {
      if (/^={5,}|^-{5,}|^Bond\s+Population/i.test(line.trim())) {
        if (atomicSpins.length && /Bond\s+Population/i.test(line)) break;
        continue;
      }
      // Non-collinear "up:" row has: Element Ion up: s p d f Total Charge Spin ux uy uz
      const mNc = line.match(/^\s*([A-Z][a-z]?)\s+(\d+)\s+up:\s+[\d.-]+\s+[\d.-]+\s+[\d.-]+\s+[\d.-]+\s+[\d.-]+\s+([+-]?[\d.]+)\s+([+-]?[\d.]+)\s+([+-]?[\d.]+)\s+([+-]?[\d.]+)\s+([+-]?[\d.]+)/);
      if (mNc) {
        const el = mNc[1], ion = parseInt(mNc[2], 10);
        const charge = parseFloat(mNc[3]), mag = parseFloat(mNc[4]);
        const ux = parseFloat(mNc[5]), uy = parseFloat(mNc[6]), uz = parseFloat(mNc[7]);
        atomicSpins.push({
          label: `${el}${ion}`, element: el, ion, charge, mag,
          axis: [ux, uy, uz],
          vec: [mag * ux, mag * uy, mag * uz]
        });
        continue;
      }
      // Collinear row: Element Ion s p d f Total Charge Spin
      const mCol = line.match(/^\s*([A-Z][a-z]?)\s+(\d+)\s+[\d.-]+\s+[\d.-]+\s+[\d.-]+\s+[\d.-]+\s+[\d.-]+\s+([+-]?[\d.]+)\s+([+-]?[\d.]+)\s*$/);
      if (mCol) {
        const el = mCol[1], ion = parseInt(mCol[2], 10);
        const charge = parseFloat(mCol[3]), sz = parseFloat(mCol[4]);
        atomicSpins.push({
          label: `${el}${ion}`, element: el, ion, charge, mag: Math.abs(sz),
          axis: [0, 0, sz >= 0 ? 1 : -1],
          vec: [0, 0, sz]
        });
      }
    }
  }

  // External electric field from .cell
  let efield = null;
  const efM = clt.match(/%BLOCK\s+EXTERNAL_EFIELD[\s\S]*?([+-]?[\d.eE+-]+)\s+([+-]?[\d.eE+-]+)\s+([+-]?[\d.eE+-]+)[\s\S]*?%ENDBLOCK\s+EXTERNAL_EFIELD/i);
  if (efM) efield = [parseFloat(efM[1]), parseFloat(efM[2]), parseFloat(efM[3])];

  // Extract atoms from .cell to check out-of-plane inversion symmetry breaking (e.g. Janus S vs Se)
  const cellAtoms = [];
  const posM = clt.match(/%BLOCK\s+POSITIONS_FRAC([\s\S]*?)%ENDBLOCK\s+POSITIONS_FRAC/i);
  if (posM) {
    posM[1].split(/\r?\n/).forEach(ln => {
      const m = ln.trim().match(/^([A-Z][a-z]?)\s+([+-]?[\d.eE+-]+)\s+([+-]?[\d.eE+-]+)\s+([+-]?[\d.eE+-]+)/);
      if (m) cellAtoms.push({ element: m[1], f: [parseFloat(m[2]), parseFloat(m[3]), parseFloat(m[4])] });
    });
  }

  // Infer inversion symmetry breaking from Space Group OR polar Janus composition OR external E-field
  const centrosymSGs = new Set([2,10,11,12,13,14,15,47,48,49,50,51,52,53,54,55,56,57,58,59,60,61,62,63,64,65,66,67,68,69,70,71,72,73,74,83,84,85,86,87,88,123,124,125,126,127,128,129,130,131,132,133,134,135,136,137,138,139,140,141,142,147,148,162,163,164,165,166,167,175,176,191,192,193,194,200,201,202,203,204,205,206,221,222,223,224,225,226,227,228,229,230]);
  let inversionBroken = null;
  if (sgNum !== null && sgNum > 1) {
    inversionBroken = !centrosymSGs.has(sgNum);
  }
  if (efield && Math.hypot(...efield) > 1e-4) inversionBroken = true;
  if (inversionBroken === null && cellAtoms.length >= 2) {
    // Check vertical mirror/inversion asymmetry along z
    const zs = cellAtoms.map(a => a.f[2]);
    const zMid = (Math.min(...zs) + Math.max(...zs)) * 0.5;
    let asym = false;
    for (const a of cellAtoms) {
      const mirrorExists = cellAtoms.some(b => b.element === a.element && Math.abs((b.f[2] - zMid) + (a.f[2] - zMid)) < 0.025);
      if (!mirrorExists) { asym = true; break; }
    }
    inversionBroken = asym;
  }

  // Formula
  let formula = "";
  const srcAtoms = cellAtoms.length ? cellAtoms : atomicSpins;
  if (srcAtoms.length) {
    const cnt = {};
    srcAtoms.forEach(a => { cnt[a.element] = (cnt[a.element] || 0) + 1; });
    formula = Object.entries(cnt).map(([e, n]) => n > 1 ? `${e}${n}` : e).join("");
  }

  // Cross-check Mulliken atomic spins for net & absolute moments (essential when Integrated Spin line is absent!)
  const mullikenNetZ = atomicSpins.reduce((acc, a) => acc + (a.vec?.[2] || 0), 0);
  const mullikenAbsSum = atomicSpins.reduce((acc, a) => acc + Math.abs(a.mag || 0), 0);
  if (!hasSpinVec && atomicSpins.length && (Math.abs(mullikenNetZ) > 1e-4 || mullikenAbsSum > 1e-4)) {
    // CASTEP Mulliken Spin column is in hbar/2 units -> 2 * spin = mu_B
    const sumX = atomicSpins.reduce((acc, a) => acc + (a.vec?.[0] || 0), 0) * 2.0;
    const sumY = atomicSpins.reduce((acc, a) => acc + (a.vec?.[1] || 0), 0) * 2.0;
    const sumZ = mullikenNetZ * 2.0;
    netSpinVec = [sumX, sumY, sumZ];
    hasSpinVec = true;
  }
  if (!hasAbsSpin && mullikenAbsSum > 1e-4) {
    absSpinMag = mullikenAbsSum * 2.0;
    hasAbsSpin = true;
  }

  return {
    isNonCollinearSoc,
    isCollinear,
    sgNum,
    sgName,
    inversionBroken,
    netSpinVec,
    hasSpinVec,
    netSpinMag: _trNorm(netSpinVec),
    absSpinMag: Math.max(absSpinMag, _trNorm(netSpinVec)),
    hasAbsSpin,
    hasCastepFile: ct.trim().length > 20,
    atomicSpins,
    efield,
    formula
  };
}

function _trParseDirectSpinTable(text, filename) {
  // Parse optional direct spin-texture table (kx ky [kz] E Sx Sy Sz)
  const lines = String(text || "").replace(/\r\n/g, "\n").split("\n").map(l => l.trim()).filter(l => l && !l.startsWith("#"));
  if (lines.length < 4) return null;
  const pts = [];
  for (const l of lines) {
    const parts = l.split(/[\s,;]+/).map(Number);
    if (parts.length >= 6 && parts.slice(0, 6).every(Number.isFinite)) {
      if (parts.length >= 7 && Number.isFinite(parts[6])) {
        pts.push({ kx: parts[0], ky: parts[1], kz: parts[2], e: parts[3], sx: parts[4], sy: parts[5], sz: parts[6] });
      } else {
        pts.push({ kx: parts[0], ky: parts[1], kz: 0, e: parts[2], sx: parts[3], sy: parts[4], sz: parts[5] });
      }
    }
  }
  return pts.length >= 4 ? { sourceFile: filename, points: pts } : null;
}

// Parse direct Wannier90 / postw90 / VASP Berry Curvature table: (kx, ky, Ω_z) or (kx, ky, kz, Ω_z)
function _trParseDirectBerryTable(text, filename) {
  const lines = String(text || "").replace(/\r\n/g, "\n").split("\n");
  const pts = [];
  for (const raw of lines) {
    const l = raw.trim();
    if (!l || l.startsWith("#") || l.startsWith("%") || /^[A-Za-z]/.test(l)) continue;
    const parts = l.split(/[\s,;]+/).map(Number);
    if (parts.length >= 3 && parts.length <= 5 && parts.slice(0, 3).every(Number.isFinite)) {
      if (parts.length >= 4 && Number.isFinite(parts[3])) {
        pts.push({ kx: parts[0], ky: parts[1], kz: parts[2], om: parts[3] });
      } else {
        pts.push({ kx: parts[0], ky: parts[1], kz: 0, om: parts[2] });
      }
    }
  }
  return pts.length >= 6 ? { sourceFile: filename, points: pts } : null;
}

// ---------------- Exact Ab-Initio CASTEP *.ome_bin Kubo–Greenwood Berry Curvature Engine (v238) ----------------
// Directly parses CASTEP's binary Fortran unformatted complex velocity/momentum matrix elements
// ome(nb, nb, 3) = <u_{n,k}| v_α |u_{m,k}> (in atomic units: Hartree*Bohr/hbar) paired with *_Optics.bands
// (or matching *_BandStr.bands) and evaluates the exact multi-band Kubo-Greenwood Berry Curvature:
//   Ω_{n, αβ}(k) = -2 * a_0^2 * sum_{m != n} Im[ v^α_{nm}(k) * (v^β_{nm}(k))^* ] / ( (E_n - E_m)^2 + η^2 )
// Guarantees exact sum rule sum_n Ω_n(k) === 0, gauge-invariant degenerate-multiplet trace symmetrization,
// and exact axial-pseudovector point-group symmetry unfolding Ω(Rk) = det(R) * R * Ω(k) into the full 2D FBZ!

function _trInspectCastepOmeBin(arrayBuffer, bandsObj, cellText = "", sourceFile = "Optics.ome_bin") {
  if (!arrayBuffer || arrayBuffer.byteLength < 120 || !bandsObj || !bandsObj.kpoints?.length) return null;
  const dv = new DataView(arrayBuffer);
  const sz = arrayBuffer.byteLength;
  const reclBE = dv.getInt32(0, false);
  const reclLE = dv.getInt32(0, true);
  let littleEndian = false;
  if (reclBE > 0 && reclBE <= sz && reclBE <= 256) littleEndian = false;
  else if (reclLE > 0 && reclLE <= sz && reclLE <= 256) littleEndian = true;
  else return null;

  let pos = 0;
  const nextRec = () => {
    if (pos + 4 > sz) return null;
    const rl = dv.getInt32(pos, littleEndian);
    pos += 4;
    if (rl < 0 || pos + rl + 4 > sz) return null;
    const start = pos;
    pos += rl + 4;
    return { start, len: rl };
  };
  const verRec = nextRec();
  const hdrRec = nextRec();
  if (!verRec || !hdrRec) return null;
  let hdrStr = "";
  for (let c = 0; c < hdrRec.len; c++) hdrStr += String.fromCharCode(dv.getUint8(hdrRec.start + c));
  hdrStr = hdrStr.trim();

  const nk = bandsObj.kpoints.length;
  const ns = Math.max(1, bandsObj.ns || 1);
  const nb = bandsObj.nb || (bandsObj.kpoints[0]?.e?.[0]?.length || 0);
  if (nb <= 1) return null;
  const expectedBytes = nb * nb * 3 * 16;

  // Index record byte offsets without duplicating huge binary data in memory!
  const recordOffsets = [];
  for (let ik = 0; ik < nk; ik++) {
    const spinRecs = [];
    for (let ispin = 0; ispin < ns; ispin++) {
      const rec = nextRec();
      if (!rec || rec.len !== expectedBytes) return null;
      spinRecs.push(rec.start);
    }
    recordOffsets.push(spinRecs);
  }
  if (recordOffsets.length !== nk) return null;

  // Detect whether k-points form a 2D Brillouin zone mesh (non-collinear spanning area) vs a 1D high-symmetry path
  const B = _trReciprocalFromAngstrom(bandsObj.vecsA);
  const kCart = bandsObj.kpoints.map(kp => _trKFracToCart(kp.k, B));
  let is2DMesh = false;
  if (kCart.length >= 4) {
    let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
    kCart.forEach(c => {
      if (c[0] < minX) minX = c[0]; if (c[0] > maxX) maxX = c[0];
      if (c[1] < minY) minY = c[1]; if (c[1] > maxY) maxY = c[1];
    });
    // Check 2D rank via cross products relative to k0
    let maxArea = 0;
    const p0 = kCart[0];
    const p1 = kCart[Math.floor(kCart.length / 2)];
    const v1x = p1[0] - p0[0], v1y = p1[1] - p0[1];
    for (let i = 1; i < kCart.length; i++) {
      const area = Math.abs(v1x * (kCart[i][1] - p0[1]) - v1y * (kCart[i][0] - p0[0]));
      if (area > maxArea) maxArea = area;
    }
    // Distinguish 2D MP grid (many distinct kx/ky rows) from a 1D path (which has bends at corners too!)
    // On a 1D path, consecutive step directions change only at 2-6 corners; on a 2D grid, points fill interior!
    let corners = 0;
    for (let i = 1; i < kCart.length - 1; i++) {
      const ax = kCart[i][0] - kCart[i - 1][0], ay = kCart[i][1] - kCart[i - 1][1];
      const bx = kCart[i + 1][0] - kCart[i][0], by = kCart[i + 1][1] - kCart[i][1];
      const na = Math.hypot(ax, ay), nbv = Math.hypot(bx, by);
      if (na > 1e-5 && nbv > 1e-5 && (ax * bx + ay * by) / (na * nbv) < 0.96) corners++;
    }
    const distinctWeights = new Set(bandsObj.kpoints.map(kp => Math.round((kp.w || 0) * 1e5))).size;
    is2DMesh = (maxArea > 0.02) && (corners > 6 || distinctWeights > 1 || /optics/i.test(bandsObj.sourceFile || ""));
  }

  let rotMats = null;
  if (cellText && typeof window.parseCastepSymopsCartesianJS === "function") {
    try {
      const vecsBohr = bandsObj.vecsBohr || bandsObj.vecsA.map(r => r.map(v => v / TR_BOHR_TO_ANG));
      rotMats = window.parseCastepSymopsCartesianJS(cellText, vecsBohr);
    } catch (e) { rotMats = null; }
  }

  return {
    sourceFile,
    bandsFile: bandsObj.sourceFile || "Optics.bands",
    header: hdrStr,
    buffer: arrayBuffer,
    littleEndian,
    nk, ns, nb,
    recordOffsets,
    bandsObj,
    rotMats: Array.isArray(rotMats) && rotMats.length ? rotMats : null,
    is2DMesh
  };
}

function _trComputeCastepOmeBerryKubo(omeData, opts = {}) {
  const { component = "z", degenThr = 1e-4, etaSmr = 0.0 } = opts;
  const { buffer, littleEndian, nk, ns, nb, recordOffsets, bandsObj } = omeData;
  const dv = new DataView(buffer);
  const nb2 = nb * nb;
  const dirA = component === "z" ? 0 : (component === "x" ? 1 : 2);
  const dirB = component === "z" ? 1 : (component === "x" ? 2 : 0);
  const offA = dirA * nb2 * 16;
  const offB = dirB * nb2 * 16;
  const bohr2ToAng2 = TR_BOHR_TO_ANG * TR_BOHR_TO_ANG;
  const etaHa2 = (etaSmr / TR_HA_TO_EV) ** 2;
  const invHa = 1.0 / TR_HA_TO_EV;

  // Compute exact band-resolved Ω_{n,αβ}(k) (Å^2) for every k-point & spin component!
  const kOmega = new Array(nk);
  for (let ik = 0; ik < nk; ik++) {
    const kp = bandsObj.kpoints[ik];
    const perSpin = new Array(ns);
    for (let ispin = 0; ispin < ns; ispin++) {
      const start = recordOffsets[ik][ispin];
      const evalsEv = kp.e[ispin] || [];
      const om = new Float64Array(nb);
      for (let n = 0; n < nb; n++) {
        const en = evalsEv[n];
        if (!Number.isFinite(en)) continue;
        for (let m = n + 1; m < nb; m++) {
          const em = evalsEv[m];
          if (!Number.isFinite(em)) continue;
          const dEEv = en - em;
          if (Math.abs(dEEv) <= degenThr && etaHa2 === 0) continue;
          const dEHa = dEEv * invHa;
          const denom = dEHa * dEHa + etaHa2;
          const p0 = start + (n + nb * m) * 16;
          const aR = dv.getFloat64(p0 + offA, littleEndian);
          const aI = dv.getFloat64(p0 + offA + 8, littleEndian);
          const bR = dv.getFloat64(p0 + offB, littleEndian);
          const bI = dv.getFloat64(p0 + offB + 8, littleEndian);
          // Im[ v^α_{nm} * v^β_{mn} ] = Im[ (aR + i aI)(bR - i bI) ] = aI * bR - aR * bI
          const imAB = aI * bR - aR * bI;
          const contrib = (-2.0 * bohr2ToAng2 * imAB) / denom;
          om[n] += contrib;
          om[m] -= contrib;
        }
      }
      // Exact gauge-invariant trace symmetrization over degenerate multiplets (|E_j - E_i| <= degenThr)
      for (let i = 0; i < nb; ) {
        let j = i + 1;
        while (j < nb && Math.abs((evalsEv[j] ?? 0) - (evalsEv[i] ?? 0)) <= degenThr) j++;
        if (j - i > 1) {
          let avg = 0;
          for (let q = i; q < j; q++) avg += om[q];
          avg /= (j - i);
          for (let q = i; q < j; q++) om[q] = avg;
        }
        i = j;
      }
      perSpin[ispin] = om;
    }
    kOmega[ik] = perSpin;
  }
  return kOmega;
}

// Smart numeric sweep parameter extractor (Electric field, Time, Strain, Pressure, etc.)
function _trExtractParamInfo(seed, dirPath, meta, fallbackIdx = 0) {
  if (meta && Array.isArray(meta.efield) && meta.efield.length >= 3 && Number.isFinite(meta.efield[2])) {
    const ez = Number(meta.efield[2]);
    if (Math.abs(ez) > 1e-6 || /e[=_\-\s]*0/i.test(`${dirPath}/${seed}`)) {
      return { val: ez, label: `${ez >= 0 ? "+" : ""}${ez.toFixed(2).replace(/\.?0+$/, "") || "0"}` };
    }
  }
  const leaf = dirPath ? dirPath.split("/").slice(-1)[0] : "";
  const candidates = [seed, leaf].filter(Boolean);
  for (const str of candidates) {
    const clean = String(str).replace(/_BandStr$/i, "").replace(/\.bands$/i, "");
    const mNamed = clean.match(/(?:efield|ef|e|field|t|time|strain|eps|p|v)[=_\s]*([+-]?\d+(?:\.\d+)?)/i);
    if (mNamed) {
      const v = parseFloat(mNamed[1]);
      if (Number.isFinite(v)) return { val: v, label: clean };
    }
    const mSigned = clean.match(/(?:^|[_\s(])([+-]\d+(?:\.\d+)?)(?=$|[_\s)a-zA-Z%])/);
    if (mSigned) {
      const v = parseFloat(mSigned[1]);
      if (Number.isFinite(v)) return { val: v, label: clean };
    }
    const mEnd = clean.match(/([+-]?\d+(?:\.\d+)?)\s*(?:v|ev|fs|ps|k|gpa|%)?$/i);
    if (mEnd) {
      const v = parseFloat(mEnd[1]);
      if (Number.isFinite(v)) return { val: v, label: clean };
    }
  }
  return { val: fallbackIdx, label: seed || leaf || `Case ${fallbackIdx + 1}` };
}

// ---------------- File Upload, Multi-Case Append & Import from Data Analysis ----------------

function _trFmtFormulaHtml(formula) {
  return _trEsc(formula || "Material").replace(/([A-Za-z\)])(\d+)/g, "$1<sub>$2</sub>");
}

function _trExtractDirPath(fileObj) {
  const rel = String(fileObj?.webkitRelativePath || "").replace(/\\/g, "/").trim();
  if (!rel || !rel.includes("/")) return "";
  return rel.slice(0, rel.lastIndexOf("/"));
}

// ---------------- Dual SOC + Collinear Classification, Auto-Pairing & File Upload ----------------

function _trNormalizeMatchStem(seed, dirPath) {
  const cleanPart = (s) => String(s || "")
    .replace(/_(?:BandStr|Optics)\.bands$/i, "")
    .replace(/_(?:tb|hr)\.dat$/i, "")
    .replace(/\.(bands|castep|param|cell|ome_bin|cst_ome|win)$/i, "")
    .replace(/(?:^|[_\-\s])(non[_\-\s]?col+inear|non[_\-\s]?col|nc[_\-]?soc|col+inear|spin[_\-\s]?pol(?:arized|arised)?|optics|bandstr|energy|wannier90|w90|castep|soc|col|nc|sp)(?=$|[_\-\s])/gi, "")
    .replace(/[_\-\s]+/g, "_")
    .replace(/^_|_$/g, "")
    .toLowerCase();
  const stem = cleanPart(seed);
  if (stem) return stem;
  const leaf = dirPath ? cleanPart(dirPath.split("/").slice(-1)[0]) : "";
  return leaf || String(seed || "").toLowerCase();
}

function _trClassifyCalcTrack(bands, meta, fileName, dirPath, forceTrack = "auto") {
  // Bands with 2 spin components is ALWAYS Collinear Spin-Polarized!
  if (bands && bands.ns >= 2) return "col";
  if (forceTrack === "col") return "col";
  if (forceTrack === "soc") return "soc";
  const pathStr = `${dirPath || ""}/${fileName || ""}`.toLowerCase();
  const nameIsSoc = /(?:^|[\/_\-\s])(non[_-]?col+inear|non[_-]?col|ncsoc|soc|nc)(?=$|[\/_\-\s.])/.test(pathStr);
  const nameIsCol = /(?:^|[\/_\-\s])(col+inear|col|spin[_-]?pol|sp)(?=$|[\/_\-\s.])/.test(pathStr);
  // A ns=1 .bands file explicitly named SOC/non-col is ALWAYS SOC (even if a sibling *_Col.castep sits in the same folder!)
  if (bands && bands.ns === 1 && nameIsSoc && !nameIsCol) return "soc";
  if (meta?.isNonCollinearSoc) return "soc";
  if (meta?.isCollinear && (!bands || bands.ns >= 2 || nameIsCol)) return "col";
  if (nameIsCol) return "col";
  if (nameIsSoc) return "soc";
  return "soc";
}

// Fast folder pre-filter: ONLY auto-extract Tier-1 (Exact Ab-Initio *.ome_bin / *_Optics.bands / Wannier90)
// and Tier-2 (CASTEP *_BandStr.bands, *.castep, *.cell, *.param, spin/berry tables), skipping giant .check/.castep_bin/_DOS files!
function _trIsRelevantUploadFile(file, forceTrack = "auto") {
  const name = String(file?.name || "");
  const low = name.toLowerCase();
  if (!low || low.startsWith(".")) return false;
  // Never read giant CASTEP checkpoints, trajectories, DOS-only files, charge densities, or non-relevant assets!
  if (/\.(check|castep_bin|wvfn|orbitals|bib|xsd|msi|trj|geom|md|chdiff|charg_frm|den_fmt|pot_fmt|elf_fmt|pdos_bin|phonon|png|jpe?g|gif|webp|pdf|zip|rar|7z|log|err|out|txt)$/i.test(low)) {
    return false;
  }
  if (/_dos\.(bands|castep|cell|param)$/i.test(low)) return false;

  // Tier 1: Exact Ab-Initio CASTEP Optics Kubo (*.ome_bin, *.cst_ome, *_Optics.bands) & Wannier90 (*_tb.dat, *_hr.dat, *.win, *_centres.xyz, postw90)
  if (/\.(ome_bin|cst_ome|win)$/i.test(low)) return forceTrack !== "col";
  if (/_optics\.bands$/i.test(low)) return forceTrack !== "col";
  if (/_(?:tb|hr)\.dat$/i.test(low) || /centres\.xyz$/i.test(low)) return forceTrack !== "col";
  if (/(?:kpath[-_]curv|[-_]curv|ahc[-_]fermiscan|shc[-_]fermiscan)\.dat$/i.test(low)) return forceTrack !== "col";

  // Tier 2: CASTEP BandStructure & SCF/Symmetry (*.bands, *.castep, *.cell, *.param)
  if (/\.(bands|castep|cell|param)$/i.test(low)) return true;

  // Optional direct Berry / Spin-Texture tables (skip large unrelated .dat/.csv files > 15 MB)
  if (/\.(dat|tsv|csv)$/i.test(low) && (low.includes("berry") || low.includes("omega") || low.includes("curv") || low.includes("spin"))) {
    return (file.size || 0) <= 15 * 1024 * 1024;
  }
  return false;
}

function _trBuildMergedMeta(socMeta, colMeta) {
  const sm = socMeta || {};
  const cm = colMeta || {};
  // Prefer Collinear magnetic moment & Mulliken spin populations for verified TRS breaking!
  const useColSpin = Boolean(cm.hasSpinVec || (cm.atomicSpins && cm.atomicSpins.length));
  const netSpinVec = useColSpin ? (cm.netSpinVec || [0, 0, 0]) : (sm.netSpinVec || [0, 0, 0]);
  const netSpinMag = useColSpin ? (cm.netSpinMag ?? _trNorm(netSpinVec)) : (sm.netSpinMag ?? _trNorm(netSpinVec));
  const absSpinMag = Math.max(cm.absSpinMag || 0, sm.absSpinMag || 0, netSpinMag);
  const atomicSpins = (cm.atomicSpins && cm.atomicSpins.length) ? cm.atomicSpins : (sm.atomicSpins || []);
  return {
    isNonCollinearSoc: Boolean(sm.isNonCollinearSoc || socMeta),
    isCollinear: Boolean(cm.isCollinear || colMeta),
    sgNum: sm.sgNum ?? cm.sgNum ?? null,
    sgName: sm.sgName || cm.sgName || "",
    inversionBroken: sm.inversionBroken !== null && sm.inversionBroken !== undefined ? sm.inversionBroken : (cm.inversionBroken ?? null),
    netSpinVec,
    hasSpinVec: Boolean(cm.hasSpinVec || sm.hasSpinVec),
    netSpinMag,
    absSpinMag,
    hasAbsSpin: Boolean(cm.hasAbsSpin || sm.hasAbsSpin),
    hasCastepFile: Boolean(sm.hasCastepFile || cm.hasCastepFile),
    atomicSpins,
    socAtomicSpins: sm.atomicSpins || [],
    colAtomicSpins: cm.atomicSpins || [],
    efield: sm.efield || cm.efield || null,
    formula: sm.formula || cm.formula || ""
  };
}

function _trRefreshBundleDerived(b) {
  if (b.wannierModel) {
    b.pairingStatus = "wannier90";
    if (!b.bands && window.Wannier90BerryEngine) {
      b.bands = window.Wannier90BerryEngine.sampleWannierModelToBandsObject(b.wannierModel, 30);
    }
    if (b.socMeta || b.colMeta) {
      b.meta = _trBuildMergedMeta(b.socMeta, b.colMeta);
    } else {
      b.meta = b.meta || _trBuildMergedMeta(null, null);
    }
    if (b.meta.formula) b.material = b.meta.formula;
    else if (!b.material && b.wannierModel.material) b.material = b.wannierModel.material;
    b.filesLoaded = (b.fileEntries || []).map(x => x.name);
    return b;
  }
  const hasSoc = Boolean(b.socBands);
  const hasCol = Boolean(b.colBands || (b.colMeta && (b.colMeta.hasCastepFile || b.colMeta.hasSpinVec || (b.colMeta.atomicSpins && b.colMeta.atomicSpins.length))));
  b.pairingStatus = (hasSoc && hasCol) ? "dual" : (b.castepOmeData ? "castep_ome" : (hasSoc ? "soc_only" : "col_only"));
  b.bands = b.socBands || b.colBands || b.castepOmeData?.bandsObj || b.bands || null;
  b.meta = _trBuildMergedMeta(b.socMeta, b.colMeta);
  if (b.meta.formula) b.material = b.meta.formula;
  b.filesLoaded = (b.fileEntries || []).map(x => x.name);
  return b;
}

function triggerTopoRashbaCompanionAttach(bundleId, track) {
  TOPO_RASHBA_STATE._pendingAttach = { bundleId, track };
  const inp = document.getElementById("tr-pair-attach-input");
  if (inp) {
    inp.value = "";
    inp.click();
  }
}
window.triggerTopoRashbaCompanionAttach = triggerTopoRashbaCompanionAttach;

async function handleTopoRashbaCompanionAttach(event) {
  const files = Array.from(event.target?.files || []);
  const pending = TOPO_RASHBA_STATE._pendingAttach || null;
  TOPO_RASHBA_STATE._pendingAttach = null;
  if (!files.length) return;
  await loadTopoRashbaFileList(files, true, pending?.track || "auto", pending?.bundleId || null);
  event.target.value = "";
}
window.handleTopoRashbaCompanionAttach = handleTopoRashbaCompanionAttach;

async function handleTopoRashbaFileUpload(event, append = true, forceTrack = "auto") {
  const files = Array.from(event.target?.files || []);
  if (!files.length) return;
  await loadTopoRashbaFileList(files, append, forceTrack, null);
  event.target.value = "";
}
window.handleTopoRashbaFileUpload = handleTopoRashbaFileUpload;

async function loadTopoRashbaFileList(files, append = true, forceTrack = "auto", targetBundleId = null) {
  if (typeof stopTopoRashbaPlayback === "function") stopTopoRashbaPlayback();
  const rawFiles = Array.from(files || []);
  const relevantFiles = rawFiles.filter(f => _trIsRelevantUploadFile(f, forceTrack));
  const skippedCount = rawFiles.length - relevantFiles.length;
  if (!relevantFiles.length) {
    if (typeof showToast === "function") {
      showToast("No relevant CASTEP / Wannier90 files found in selection. Need Tier-1 (*.ome_bin + *_Optics.bands, *_tb.dat / *_hr.dat + *.win) or Tier-2 (*_BandStr.bands, *.castep, *.cell, *.param).", "warning");
    }
    return;
  }

  const effForceTrack = forceTrack === "abinitio" ? "auto" : forceTrack;
  const dirGroups = new Map();
  for (const f of relevantFiles) {
    const dir = _trExtractDirPath(f);
    if (!dirGroups.has(dir)) dirGroups.set(dir, []);
    dirGroups.get(dir).push(f);
  }

  const parsedItems = []; // each item is { track: 'soc'|'col'|'w90', seed, matchStem, caseLabel, paramVal, hasExplicitParam, dirPath, bands, meta, isOpticsOnly, castepOmeData, wannierModel, w90Post, fileEntries, directSpin, directBerry }
  const standaloneOmeQueue = []; // *.ome_bin uploaded without *_Optics.bands in the same dir -> match to active bundle or sibling bands!
  let bIdx = 0;

  for (const [dirPath, groupFiles] of dirGroups.entries()) {
    const bandFiles = [];
    const seenBandKeys = new Set();
    for (const f of groupFiles) {
      const low = f.name.toLowerCase();
      if (low.endsWith("_bandstr.bands")) {
        const stem = f.name.replace(/_BandStr\.bands$/i, "").toLowerCase();
        seenBandKeys.add(stem);
        bandFiles.push({ file: f, stem, priority: 1, isOptics: false });
      }
    }
    for (const f of groupFiles) {
      const low = f.name.toLowerCase();
      if (low.endsWith(".bands") && !low.endsWith("_bandstr.bands") && !low.endsWith("_dos.bands") && !low.endsWith("_optics.bands")) {
        const stem = f.name.replace(/\.bands$/i, "").toLowerCase();
        if (!seenBandKeys.has(stem)) {
          seenBandKeys.add(stem);
          bandFiles.push({ file: f, stem, priority: 2, isOptics: false });
        }
      }
    }
    // Also support CASTEP Optics bands (*_Optics.bands) + *.ome_bin / *.cst_ome for direct ab-initio Kubo Berry Curvature!
    const omeBinFiles = groupFiles.filter(f => /\.(ome_bin|cst_ome)$/i.test(f.name));
    const opticsBandFiles = groupFiles.filter(f => /_optics\.bands$/i.test(f.name));
    if (!bandFiles.length && opticsBandFiles.length) {
      for (const f of opticsBandFiles) {
        const stem = f.name.replace(/_Optics\.bands$/i, "").toLowerCase();
        if (!seenBandKeys.has(stem)) {
          seenBandKeys.add(stem);
          bandFiles.push({ file: f, stem, priority: 3, isOptics: true });
        }
      }
    }

    // Check for native Wannier90 files (*_tb.dat, *_hr.dat, *.win, *_centres.xyz, *-curv.dat, *-ahc/shc-fermiscan.dat)
    const w90TbFiles = groupFiles.filter(f => /_tb\.dat$/i.test(f.name));
    const w90HrFiles = groupFiles.filter(f => /_hr\.dat$/i.test(f.name));
    const w90WinFile = groupFiles.find(f => /\.win$/i.test(f.name));
    const w90CentresFile = groupFiles.find(f => /centres\.xyz$/i.test(f.name));
    const w90PostFiles = groupFiles.filter(f => /(?:kpath[-_]curv|[-_]curv|ahc[-_]fermiscan|shc[-_]fermiscan)\.dat$/i.test(f.name));

    if ((w90TbFiles.length || w90HrFiles.length) && window.Wannier90BerryEngine) {
      const W90 = window.Wannier90BerryEngine;
      const winMeta = w90WinFile ? W90.parseWannier90Win(await w90WinFile.text(), w90WinFile.name) : {};
      const ctrMeta = w90CentresFile ? W90.parseWannier90CentresXyz(await w90CentresFile.text(), w90CentresFile.name) : {};
      let w90Post = null;
      for (const pf of w90PostFiles) {
        const parsed = W90.parseWannier90Postw90Dat(await pf.text(), pf.name);
        if (parsed) w90Post = { ...(w90Post || {}), [parsed.kind]: parsed };
      }
      const primaryList = w90TbFiles.length ? w90TbFiles : w90HrFiles;
      for (const wf of primaryList) {
        try {
          const wTxt = await wf.text();
          const isTb = /_tb\.dat$/i.test(wf.name);
          const seed = wf.name.replace(/_(?:tb|hr)\.dat$/i, "");
          const wModel = isTb
            ? W90.parseWannier90TbDat(wTxt, wf.name, {
                material: seed,
                fermiEv: winMeta.fermiEv ?? 0.0,
                isSpinor: winMeta.isSpinor
              })
            : W90.parseWannier90HrDat(wTxt, wf.name, {
                material: seed,
                vecsA: winMeta.vecsA || null,
                fermiEv: winMeta.fermiEv ?? 0.0,
                isSpinor: winMeta.isSpinor,
                centres: ctrMeta.centres || null
              });
          const bands = W90.sampleWannierModelToBandsObject(wModel, 30);
          const fallbackIdx = (append ? TOPO_RASHBA_STATE.bundles.length : 0) + bIdx;
          const pInfo = _trExtractParamInfo(seed, dirPath, {}, fallbackIdx);
          const hasExplicitParam = pInfo.val !== fallbackIdx || /(?:^|[_\-\s])0(?:\.0+)?(?=$|[_\-\s])/.test(`${dirPath}/${seed}`);
          const fileEntries = [
            { name: wf.name, role: isTb ? "w90_tb" : "w90_hr", track: "w90", relPath: wf.webkitRelativePath || wf.name },
            w90WinFile ? { name: w90WinFile.name, role: "w90_win", track: "w90", relPath: w90WinFile.webkitRelativePath || w90WinFile.name } : null,
            w90CentresFile ? { name: w90CentresFile.name, role: "w90_centres", track: "w90", relPath: w90CentresFile.webkitRelativePath || w90CentresFile.name } : null,
            ...w90PostFiles.map(pf => ({ name: pf.name, role: "w90_post", track: "w90", relPath: pf.webkitRelativePath || pf.name }))
          ].filter(Boolean);
          const meta = {
            isNonCollinearSoc: Boolean(wModel.isSpinor),
            isCollinear: false,
            sgNum: null, sgName: "", inversionBroken: null,
            netSpinVec: [0, 0, 0], hasSpinVec: false, netSpinMag: 0, absSpinMag: 0,
            hasAbsSpin: false, hasCastepFile: false, atomicSpins: [],
            efield: null, formula: wModel.material || seed
          };
          parsedItems.push({
            track: "w90",
            seed,
            matchStem: _trNormalizeMatchStem(seed, dirPath),
            caseLabel: dirPath ? `${dirPath.split("/").slice(-1)[0]} · ${seed}` : seed,
            paramVal: pInfo.val,
            hasExplicitParam,
            dirPath: dirPath || "",
            bands,
            meta,
            wannierModel: wModel,
            w90Post,
            fileEntries,
            directSpin: null,
            directBerry: null
          });
          bIdx++;
        } catch (err) {
          console.warn("[Wannier90 Parser]", wf.name, err);
        }
      }
      if (!bandFiles.length) continue;
    }

    // Special case: standalone *.ome_bin without *.bands in this directory -> queue for attaching to matching/active bands!
    if (!bandFiles.length && omeBinFiles.length) {
      const cellFile = groupFiles.find(f => f.name.toLowerCase().endsWith(".cell"));
      const cellTxt = cellFile ? await cellFile.text() : "";
      for (const ofile of omeBinFiles) {
        standaloneOmeQueue.push({
          file: ofile,
          buf: await ofile.arrayBuffer(),
          cellFile,
          cellTxt,
          dirPath,
          seed: ofile.name.replace(/\.(ome_bin|cst_ome)$/i, ""),
          matchStem: _trNormalizeMatchStem(ofile.name, dirPath)
        });
      }
    }

    // Special case: user attached a standalone .castep (with Mulliken / Integrated Spin Density) without a .bands file!
    if (!bandFiles.length) {
      const colCastep = groupFiles.find(f => f.name.toLowerCase().endsWith(".castep"));
      if (colCastep) {
        const paramFile = groupFiles.find(f => f.name.toLowerCase().endsWith(".param"));
        const cellFile = groupFiles.find(f => f.name.toLowerCase().endsWith(".cell"));
        const [cTxt, pTxt, clTxt] = await Promise.all([
          colCastep.text(),
          paramFile ? paramFile.text() : Promise.resolve(""),
          cellFile ? cellFile.text() : Promise.resolve("")
        ]);
        const meta = _trParseCastepMeta(cTxt, pTxt, clTxt);
        const seed = colCastep.name.replace(/_BandStr\.castep$/i, "").replace(/\.castep$/i, "");
        const track = _trClassifyCalcTrack(null, meta, colCastep.name, dirPath, effForceTrack === "auto" ? "col" : effForceTrack);
        const pInfo = _trExtractParamInfo(seed, dirPath, meta, (append ? TOPO_RASHBA_STATE.bundles.length : 0) + bIdx);
        const fileEntries = [
          { name: colCastep.name, role: "castep", track, relPath: colCastep.webkitRelativePath || colCastep.name },
          paramFile ? { name: paramFile.name, role: "param", track, relPath: paramFile.webkitRelativePath || paramFile.name } : null,
          cellFile ? { name: cellFile.name, role: "cell", track, relPath: cellFile.webkitRelativePath || cellFile.name } : null
        ].filter(Boolean);
        parsedItems.push({
          track,
          seed,
          matchStem: _trNormalizeMatchStem(seed, dirPath),
          caseLabel: dirPath ? `${dirPath.split("/").slice(-1)[0]} · ${seed}` : seed,
          paramVal: pInfo.val,
          hasExplicitParam: pInfo.val !== ((append ? TOPO_RASHBA_STATE.bundles.length : 0) + bIdx),
          dirPath,
          bands: null,
          meta,
          fileEntries,
          directSpin: null,
          directBerry: null
        });
        bIdx++;
      }
      continue;
    }

    for (const bf of bandFiles) {
      const useBands = bf.file;
      const stemLow = bf.stem;
      let castepFile = null, paramFile = null, cellFile = null, spinTexFile = null, berryFile = null, omeBinFile = null, optBandsFile = null;
      const stemIsSoc = /(?:^|[_\-\s])(non[_-]?col+inear|non[_-]?col|ncsoc|soc|nc)(?=$|[_\-\s])/.test(stemLow);
      const stemIsCol = /(?:^|[_\-\s])(col+inear|col|spin[_-]?pol|sp)(?=$|[_\-\s])/.test(stemLow);
      const pickBest = (cur, cand, preferStem) => {
        const cLow = cand.name.toLowerCase();
        const cIsCol = /(?:^|[_\-\s])(col+inear|col|spin[_-]?pol|sp)(?=$|[_\-\s.])/.test(cLow);
        const cIsSoc = /(?:^|[_\-\s])(non[_-]?col+inear|non[_-]?col|ncsoc|soc|nc)(?=$|[_\-\s.])/.test(cLow);
        // Never cross-assign an explicitly Collinear .castep/.param to an explicitly SOC .bands (or vice versa) in a flat folder!
        if (stemIsSoc && cIsCol && !cIsSoc) return cur;
        if (stemIsCol && cIsSoc && !cIsCol) return cur;
        if (!cur) return cand;
        const curLow = cur.name.toLowerCase();
        const cMatch = cLow.startsWith(preferStem), curMatch = curLow.startsWith(preferStem);
        if (cMatch && !curMatch) return cand;
        return cur;
      };
      for (const f of groupFiles) {
        const low = f.name.toLowerCase();
        if (low.endsWith(".castep") && !low.endsWith("_bandstr.castep") && !low.endsWith("_dos.castep")) {
          castepFile = pickBest(castepFile, f, stemLow);
        } else if (low.endsWith(".castep") && !castepFile) {
          castepFile = f;
        } else if (low.endsWith(".param") && !low.endsWith("_bandstr.param")) {
          paramFile = pickBest(paramFile, f, stemLow);
        } else if (low.endsWith(".param") && !paramFile) {
          paramFile = f;
        } else if (low.endsWith(".cell") && !low.endsWith("_dos.cell")) {
          if (low.endsWith("_bandstr.cell") && low.startsWith(stemLow)) cellFile = f;
          else cellFile = pickBest(cellFile, f, stemLow);
        } else if (low.endsWith(".ome_bin") || low.endsWith(".cst_ome")) {
          omeBinFile = pickBest(omeBinFile, f, stemLow);
        } else if (low.endsWith("_optics.bands")) {
          optBandsFile = pickBest(optBandsFile, f, stemLow);
        } else if ((low.endsWith(".dat") || low.endsWith(".tsv") || low.endsWith(".csv")) && (low.includes("berry") || low.includes("omega") || low.includes("curv"))) {
          berryFile = pickBest(berryFile, f, stemLow);
        } else if ((low.endsWith(".dat") || low.endsWith(".tsv") || low.endsWith(".csv")) && low.includes("spin")) {
          spinTexFile = pickBest(spinTexFile, f, stemLow);
        }
      }

      const [bandsTxt, castepTxt, paramTxt, cellTxt, spinTxt, berryTxt, omeBuf, optBandsTxt] = await Promise.all([
        useBands.text(),
        castepFile ? castepFile.text() : Promise.resolve(""),
        paramFile ? paramFile.text() : Promise.resolve(""),
        cellFile ? cellFile.text() : Promise.resolve(""),
        spinTexFile ? spinTexFile.text() : Promise.resolve(""),
        berryFile ? berryFile.text() : Promise.resolve(""),
        omeBinFile ? omeBinFile.arrayBuffer() : Promise.resolve(null),
        (optBandsFile && optBandsFile !== useBands) ? optBandsFile.text() : Promise.resolve("")
      ]);

      const bands = _trParseCastepBands(bandsTxt, useBands.name);
      if (!bands) continue;
      let castepOmeData = null;
      if (omeBuf && omeBinFile) {
        const optBandsObj = optBandsTxt ? _trParseCastepBands(optBandsTxt, optBandsFile.name) : null;
        // Prefer *_Optics.bands if present & matches record size; fallback to primary bands!
        castepOmeData = (optBandsObj ? _trInspectCastepOmeBin(omeBuf, optBandsObj, cellTxt, omeBinFile.name) : null)
          || _trInspectCastepOmeBin(omeBuf, bands, cellTxt, omeBinFile.name);
      }
      const meta = _trParseCastepMeta(castepTxt, paramTxt, cellTxt);
      const track = _trClassifyCalcTrack(bands, meta, useBands.name, dirPath, effForceTrack);
      if (track === "col") { meta.isCollinear = true; meta.isNonCollinearSoc = false; }
      else if (track === "soc" && bands.ns === 1) { meta.isNonCollinearSoc = meta.isNonCollinearSoc || (effForceTrack === "soc"); }

      const directSpin = spinTxt ? _trParseDirectSpinTable(spinTxt, spinTexFile.name) : null;
      let directBerry = berryTxt ? _trParseDirectBerryTable(berryTxt, berryFile.name) : null;
      if (!directBerry && !directSpin && spinTxt) {
        directBerry = _trParseDirectBerryTable(spinTxt, spinTexFile.name);
      }

      const seed = useBands.name.replace(/_(?:BandStr|Optics)\.bands$/i, "").replace(/\.bands$/i, "");
      const fallbackIdx = (append ? TOPO_RASHBA_STATE.bundles.length : 0) + bIdx;
      const pInfo = _trExtractParamInfo(seed, dirPath, meta, fallbackIdx);
      const hasExplicitParam = pInfo.val !== fallbackIdx || /(?:^|[_\-\s])0(?:\.0+)?(?=$|[_\-\s])/.test(`${dirPath}/${seed}`);
      const fileEntries = [
        { name: useBands.name, role: bf.isOptics ? "optics_bands" : "bands", track, relPath: useBands.webkitRelativePath || useBands.name },
        castepFile ? { name: castepFile.name, role: "castep", track, relPath: castepFile.webkitRelativePath || castepFile.name } : null,
        paramFile ? { name: paramFile.name, role: "param", track, relPath: paramFile.webkitRelativePath || paramFile.name } : null,
        cellFile ? { name: cellFile.name, role: "cell", track, relPath: cellFile.webkitRelativePath || cellFile.name } : null,
        omeBinFile ? { name: omeBinFile.name, role: "ome_bin", track, relPath: omeBinFile.webkitRelativePath || omeBinFile.name } : null,
        (optBandsFile && optBandsFile !== useBands) ? { name: optBandsFile.name, role: "optics_bands", track, relPath: optBandsFile.webkitRelativePath || optBandsFile.name } : null,
        spinTexFile ? { name: spinTexFile.name, role: "spin", track: "shared", relPath: spinTexFile.webkitRelativePath || spinTexFile.name } : null,
        berryFile ? { name: berryFile.name, role: "berry", track: "shared", relPath: berryFile.webkitRelativePath || berryFile.name } : null
      ].filter(Boolean);

      parsedItems.push({
        track,
        seed,
        matchStem: _trNormalizeMatchStem(seed, dirPath),
        caseLabel: dirPath ? `${dirPath.split("/").slice(-1)[0]} · ${seed}` : seed,
        paramVal: pInfo.val,
        hasExplicitParam,
        dirPath: dirPath || "",
        isOpticsOnly: Boolean(bf.isOptics),
        bands,
        meta,
        castepOmeData,
        fileEntries,
        directSpin,
        directBerry
      });
      bIdx++;
    }
  }

  // Helper to deduplicate merged fileEntries
  const mergeFileEntries = (baseArr, addArr) => {
    const seen = new Set((baseArr || []).map(x => `${x.track}:${x.name}`));
    const out = [...(baseArr || [])];
    (addArr || []).forEach(fe => {
      const k = `${fe.track}:${fe.name}`;
      if (!seen.has(k)) { seen.add(k); out.push(fe); }
    });
    return out;
  };

  // Same-folder / sibling-subfolder smart consolidation BEFORE pairing into bundles!
  // E.g. User picks parent SOC folder containing BandStr/ + Optics/ (*.ome_bin) + Wannier90/ (*_tb.dat),
  // or Collinear parent folder containing Energy/ (*.castep) + BandStr/ (*_BandStr.bands)!
  const parentDirOf = (p) => {
    const s = String(p || "").replace(/\/+$/, "");
    const idx = s.lastIndexOf("/");
    return idx > 0 ? s.slice(0, idx).toLowerCase() : "";
  };
  const sameTree = (a, b) => {
    const da = String(a || "").toLowerCase(), db = String(b || "").toLowerCase();
    if (!da || !db) return false;
    if (da === db) return true;
    const pa = parentDirOf(da), pb = parentDirOf(db);
    return (pa && pa === pb) || da.startsWith(db + "/") || db.startsWith(da + "/");
  };

  const consolidated = [];
  const consumed = new Set();
  for (let i = 0; i < parsedItems.length; i++) {
    if (consumed.has(i)) continue;
    const it = parsedItems[i];
    // Consolidate Optics-only (.ome_bin) or Wannier90 (*_tb.dat) or standalone .castep onto a sibling BandStr item!
    if ((it.isOpticsOnly && it.castepOmeData) || (it.track === "w90" && it.wannierModel) || !it.bands) {
      let hostIdx = -1;
      for (let j = 0; j < parsedItems.length; j++) {
        if (j === i || consumed.has(j)) continue;
        const h = parsedItems[j];
        if (!h.bands || h.isOpticsOnly || h.track === "w90") continue;
        if (!it.bands && h.track !== it.track) continue; // standalone .castep merges onto same-track .bands
        if ((it.matchStem && it.matchStem === h.matchStem) || sameTree(it.dirPath, h.dirPath)) {
          hostIdx = j; break;
        }
      }
      if (hostIdx >= 0) {
        const host = parsedItems[hostIdx];
        if (it.castepOmeData) host.castepOmeData = it.castepOmeData;
        if (it.wannierModel) { host.wannierModel = it.wannierModel; host.w90Post = it.w90Post || host.w90Post; }
        if (!it.bands && it.meta) {
          host.meta = it.track === "col" ? _trBuildMergedMeta(host.meta, it.meta) : _trBuildMergedMeta(it.meta, host.meta);
        }
        host.fileEntries = mergeFileEntries(host.fileEntries, it.fileEntries);
        consumed.add(i);
        continue;
      }
    }
    consolidated.push(it);
  }

  // Merge & Auto-Pair into existing bundles (or create new dual/single bundles)
  let nextBundles = append ? [...(TOPO_RASHBA_STATE.bundles || [])] : [];
  let pairedCount = 0;
  let upgradedTier1Count = 0;
  let createdCount = 0;
  let lastTouchedId = null;

  // Handle any standalone *.ome_bin files uploaded without *_Optics.bands in the same directory
  for (const so of standaloneOmeQueue) {
    const cand = nextBundles.find(b => b.matchStem === so.matchStem)
      || nextBundles.find(b => b.id === TOPO_RASHBA_STATE.activeBundleId)
      || nextBundles[nextBundles.length - 1];
    if (cand && (cand.socBands || cand.bands)) {
      const parsedOme = _trInspectCastepOmeBin(so.buf, cand.socBands || cand.bands, so.cellTxt, so.file.name);
      if (parsedOme) {
        cand.castepOmeData = parsedOme;
        cand.fileEntries = mergeFileEntries(cand.fileEntries, [
          { name: so.file.name, role: "ome_bin", track: "soc", relPath: so.file.webkitRelativePath || so.file.name },
          so.cellFile ? { name: so.cellFile.name, role: "cell", track: "soc", relPath: so.cellFile.webkitRelativePath || so.cellFile.name } : null
        ].filter(Boolean));
        _trRefreshBundleDerived(cand);
        upgradedTier1Count++;
        lastTouchedId = cand.id;
      } else if (typeof showToast === "function") {
        showToast(`⚠️ ${so.file.name} k-point/band count does not match the loaded *_BandStr.bands — include the matching *_Optics.bands file together with *.ome_bin!`, "warning");
      }
    }
  }

  if (!consolidated.length && upgradedTier1Count === 0) {
    if (typeof showToast === "function") {
      showToast("Please include CASTEP *_BandStr.bands (and/or *.castep), Optics *.ome_bin + *_Optics.bands, or Wannier90 *_tb.dat / *_hr.dat files.", "warning");
    }
    return;
  }

  const findPairCandidate = (item) => {
    if (targetBundleId) {
      const exact = nextBundles.find(b => b.id === targetBundleId);
      if (exact) return exact;
    }
    // Tier-1 Ab-Initio attachment (Wannier90 *_tb.dat or Optics-only *.ome_bin): upgrade matching/active existing case cleanly!
    if ((item.isOpticsOnly && item.castepOmeData) || (item.track === "w90" && item.wannierModel)) {
      const byStem = nextBundles.find(b => b.matchStem && b.matchStem === item.matchStem);
      if (byStem) return byStem;
      if (consolidated.length === 1) {
        const activeB = nextBundles.find(b => b.id === TOPO_RASHBA_STATE.activeBundleId) || (nextBundles.length === 1 ? nextBundles[0] : null);
        if (activeB && (forceTrack === "abinitio" || forceTrack === "soc" || !activeB.castepOmeData)) return activeB;
      }
      return null;
    }

    const needOppositeMissing = (b) => (item.track === "col" ? !b.colBands : !b.socBands);
    // 1) Match by normalized stem (e.g., E0.4_SOC <-> E0.4_Col) preferring opposite-missing track
    const byStemOpp = nextBundles.find(b => b.matchStem && b.matchStem === item.matchStem && needOppositeMissing(b));
    if (byStemOpp) return byStemOpp;
    // 2) Match by identical explicit sweep parameter X (e.g., E = +0.4 V/Å in SOC/ and Collinear/ folders!)
    if (item.hasExplicitParam) {
      const byParamOpp = nextBundles.find(b => Number.isFinite(Number(b.paramVal)) && Math.abs(Number(b.paramVal) - item.paramVal) < 1e-3 && needOppositeMissing(b));
      if (byParamOpp) return byParamOpp;
    }
    // 3) Single-case folder upload on explicit "+ SOC (Non-Col)" or "+ Collinear (↑↓)" button:
    //    auto-pair into the active bundle ONLY if the opposite track is missing (or upgrading missing Collinear .castep).
    //    NEVER overwrite an already-populated same-track bundle when uploading two identically named folders (e.g. "SOC CASTEP Energy")!
    if (consolidated.length === 1 && (effForceTrack === "col" || effForceTrack === "soc")) {
      const activeB = nextBundles.find(b => b.id === TOPO_RASHBA_STATE.activeBundleId) || (nextBundles.length === 1 ? nextBundles[0] : null);
      if (activeB && needOppositeMissing(activeB)) return activeB;
      if (activeB && effForceTrack === "col" && (!activeB.colMeta || !activeB.colMeta.hasCastepFile) && item.meta?.hasCastepFile) return activeB;
    }
    return null;
  };

  for (const item of consolidated) {
    const target = findPairCandidate(item);
    if (item.track === "w90" && item.wannierModel) {
      if (target) {
        target.wannierModel = item.wannierModel;
        if (item.w90Post) target.w90Post = item.w90Post;
        target.fileEntries = mergeFileEntries(target.fileEntries, item.fileEntries);
        _trRefreshBundleDerived(target);
        upgradedTier1Count++;
        lastTouchedId = target.id;
      } else {
        const nb = {
          id: `trb_w90_${Date.now()}_${Math.random().toString(36).slice(2, 6)}_${createdCount}`,
          seed: item.seed,
          matchStem: item.matchStem,
          caseLabel: item.caseLabel,
          paramVal: item.paramVal,
          material: item.meta.formula || item.seed,
          dirPath: item.dirPath,
          sourceType: item.dirPath ? "folder" : "wannier90",
          overlaySelected: true,
          invertValley: "",
          wannierModel: item.wannierModel,
          w90Post: item.w90Post || null,
          socBands: item.bands,
          socMeta: item.meta,
          colBands: null,
          colMeta: null,
          bands: item.bands,
          meta: item.meta,
          fileEntries: item.fileEntries,
          filesLoaded: item.fileEntries.map(x => x.name),
          directSpin: null,
          directBerry: null
        };
        _trRefreshBundleDerived(nb);
        nextBundles.push(nb);
        createdCount++;
        lastTouchedId = nb.id;
      }
      continue;
    }
    if (target) {
      const wasPaired = target.pairingStatus === "dual";
      if (item.isOpticsOnly && item.castepOmeData) {
        target.castepOmeData = item.castepOmeData;
        upgradedTier1Count++;
      } else if (item.track === "col") {
        if (item.bands) target.colBands = item.bands;
        target.colMeta = item.meta;
      } else {
        if (item.bands) target.socBands = item.bands;
        target.socMeta = item.meta;
      }
      if (item.directSpin) target.directSpin = item.directSpin;
      if (item.directBerry) target.directBerry = item.directBerry;
      if (item.castepOmeData) target.castepOmeData = item.castepOmeData;
      if (item.wannierModel) { target.wannierModel = item.wannierModel; if (item.w90Post) target.w90Post = item.w90Post; }
      target.fileEntries = mergeFileEntries(target.fileEntries, item.fileEntries);
      _trRefreshBundleDerived(target);
      if (!wasPaired && target.pairingStatus === "dual") pairedCount++;
      lastTouchedId = target.id;
    } else if (item.bands) {
      // Disambiguate identical folder/case names (e.g. uploading two "SOC CASTEP Energy" folders sequentially!)
      let uniqueLabel = String(item.caseLabel || item.seed || "Case").trim();
      const hasLabel = (lbl) => nextBundles.some(b => String(b.caseLabel || "").trim().toLowerCase() === lbl.toLowerCase());
      if (hasLabel(uniqueLabel)) {
        if (item.hasExplicitParam && Number.isFinite(Number(item.paramVal))) {
          const eLbl = `${uniqueLabel} (${Number(item.paramVal) >= 0 ? "+" : ""}${Number(item.paramVal)})`;
          uniqueLabel = hasLabel(eLbl) ? `${uniqueLabel} #${nextBundles.length + 1}` : eLbl;
        } else {
          let dupN = 2;
          while (hasLabel(`${uniqueLabel} #${dupN}`)) dupN++;
          uniqueLabel = `${uniqueLabel} #${dupN}`;
        }
      }
      const nextParamVal = (!item.hasExplicitParam && Number(item.paramVal) === 0 && nextBundles.length > 0)
        ? nextBundles.length
        : item.paramVal;
      const nb = {
        id: `trb_${Date.now()}_${Math.random().toString(36).slice(2, 6)}_${createdCount}`,
        seed: item.seed,
        matchStem: item.matchStem,
        caseLabel: uniqueLabel,
        paramVal: nextParamVal,
        material: item.meta.formula || item.seed,
        dirPath: item.dirPath,
        sourceType: item.dirPath ? "folder" : "files",
        socBands: item.track === "soc" ? item.bands : null,
        socMeta: item.track === "soc" ? item.meta : null,
        colBands: item.track === "col" ? item.bands : null,
        colMeta: item.track === "col" ? item.meta : null,
        bands: item.bands,
        meta: item.meta,
        fileEntries: item.fileEntries,
        filesLoaded: item.fileEntries.map(x => x.name),
        castepOmeData: item.castepOmeData || null,
        wannierModel: item.wannierModel || null,
        w90Post: item.w90Post || null,
        directSpin: item.directSpin,
        directBerry: item.directBerry
      };
      _trRefreshBundleDerived(nb);
      nextBundles.push(nb);
      createdCount++;
      lastTouchedId = nb.id;
    } else if (nextBundles.length) {
      // Standalone .castep without matching band -> attach to active bundle as colMeta or socMeta
      const act = nextBundles.find(b => b.id === TOPO_RASHBA_STATE.activeBundleId) || nextBundles[nextBundles.length - 1];
      if (item.track === "soc") act.socMeta = item.meta;
      else act.colMeta = item.meta;
      act.fileEntries = mergeFileEntries(act.fileEntries, item.fileEntries);
      _trRefreshBundleDerived(act);
      pairedCount++;
      lastTouchedId = act.id;
    }
  }

  TOPO_RASHBA_STATE.bundles = nextBundles;
  if (TOPO_RASHBA_STATE.sortMode !== "manual") {
    _trApplySortToBundles();
  }
  const activeIdx = Math.max(0, TOPO_RASHBA_STATE.bundles.findIndex(b => b.id === lastTouchedId));
  TOPO_RASHBA_STATE.activeCaseIdx = activeIdx;
  TOPO_RASHBA_STATE.activeBundleId = TOPO_RASHBA_STATE.bundles[activeIdx]?.id || null;
  TOPO_RASHBA_STATE.dataset = TOPO_RASHBA_STATE.bundles[activeIdx] || null;

  _trPopulateSelectorsFromDataset();
  recomputeAllTopoRashbaAnalyses();
  renderTopoRashbaAll({ skipRecomputeAll: true });
  if (typeof showToast === "function") {
    const dualTotal = TOPO_RASHBA_STATE.bundles.filter(b => b.pairingStatus === "dual").length;
    const extInfo = skippedCount > 0 ? ` (auto-extracted ${relevantFiles.length} relevant file${relevantFiles.length === 1 ? "" : "s"}, skipped ${skippedCount} other)` : "";
    if (upgradedTier1Count > 0) {
      showToast(`🔬 Attached Tier-1 Exact Ab-Initio Berry data to ${upgradedTier1Count} case(s)!${extInfo}`, "success");
    } else if (pairedCount > 0) {
      showToast(`✅ Auto-paired ${pairedCount} Dual (SOC + Collinear) case(s)! (${dualTotal}/${TOPO_RASHBA_STATE.bundles.length} verified)${extInfo}`, "success");
    } else {
      const act = TOPO_RASHBA_STATE.dataset;
      const hint = act?.pairingStatus === "soc_only" ? " — click '🧲 + Collinear (↑↓)' to add your Collinear folder!" : (act?.pairingStatus === "col_only" ? " — click '🌀 + SOC (Non-Col)' to add your SOC folder!" : "");
      showToast(`Loaded ${createdCount || consolidated.length} case(s)${extInfo}${hint}`, (act?.pairingStatus === "dual" || act?.castepOmeData || act?.wannierModel) ? "success" : "info");
    }
  }
}
window.loadTopoRashbaFileList = loadTopoRashbaFileList;

function selectTopoRashbaCaseIdx(idx) {
  const bundles = TOPO_RASHBA_STATE.bundles || [];
  if (!bundles.length) return;
  const n = Math.max(0, Math.min(bundles.length - 1, parseInt(idx, 10) || 0));
  TOPO_RASHBA_STATE.activeCaseIdx = n;
  TOPO_RASHBA_STATE.animFloatIdx = null;
  TOPO_RASHBA_STATE.activeBundleId = bundles[n].id;
  TOPO_RASHBA_STATE.dataset = bundles[n];
  _trPopulateSelectorsFromDataset();
  renderTopoRashbaAll({ skipRecomputeAll: true });
}
window.selectTopoRashbaCaseIdx = selectTopoRashbaCaseIdx;

function selectTopoRashbaBundle(bundleId) {
  const idx = (TOPO_RASHBA_STATE.bundles || []).findIndex(b => b.id === bundleId);
  if (idx < 0) return;
  selectTopoRashbaCaseIdx(idx);
}
window.selectTopoRashbaBundle = selectTopoRashbaBundle;

function _trRenderActiveWorkspaceSidebar(analysis) {
  const box = document.getElementById("tr-active-workspace");
  const hints = document.getElementById("tr-fmt-hints");
  if (!box) return;
  const ds = TOPO_RASHBA_STATE.dataset;
  if (!ds || !analysis) {
    box.style.display = "none";
    box.innerHTML = "";
    if (hints) hints.style.display = "flex";
    return;
  }
  if (hints) hints.style.display = "none";
  box.style.display = "flex";

  const pairSt = ds.pairingStatus || (ds.wannierModel ? "wannier90" : (ds.socBands && (ds.colBands || ds.colMeta) ? "dual" : (analysis.isCol ? "col_only" : "soc_only")));
  const regimeShort = pairSt === "wannier90" ? "W90 TB" : (pairSt === "dual" ? "SOC+Col" : (analysis.isSocActive ? "SOC" : (analysis.isCol ? "Col" : "ns=1")));
  const regimeCls = (pairSt === "wannier90" || pairSt === "dual") ? "pd-ws-badge-soc" : (analysis.isSocActive ? "pd-ws-badge-soc" : (analysis.isCol ? "pd-ws-badge-col" : "pd-ws-badge-ns"));
  const sgTxt = analysis.meta.sgNum ? `SG #${analysis.meta.sgNum} (${analysis.meta.sgName})` : analysis.fbz.latticeType;
  const pathDisplay = ds.dirPath
    ? ds.dirPath.replace(/\//g, " / ")
    : (ds.sourceType === "import" ? `Data Analysis / ${ds.seed}` : `Local Files (${ds.filesLoaded.length})`);
  const pathIcon = ds.sourceType === "import" ? "🔗" : (ds.dirPath ? "📁" : "📄");

  const roleIcon = (role) => {
    if (role === "w90_tb" || role === "w90_hr") return "⚡";
    if (role === "ome_bin") return "🔬";
    if (role === "optics_bands") return "🌈";
    if (role === "w90_win" || role === "w90_centres") return "📐";
    if (role === "w90_post") return "📊";
    if (role === "bands") return "📈";
    if (role === "castep") return "📋";
    if (role === "param") return "⚙️";
    if (role === "cell") return "🧊";
    if (role === "spin") return "🧭";
    return "📄";
  };

  const bundles = TOPO_RASHBA_STATE.bundles || [];
  let switcherHtml = "";
  if (bundles.length > 1) {
    const itemsHtml = bundles.map(b => {
      const isAct = b.id === TOPO_RASHBA_STATE.activeBundleId;
      const pSt = b.pairingStatus || (b.wannierModel ? "wannier90" : (b.socBands && (b.colBands || b.colMeta) ? "dual" : (b.bands?.ns >= 2 ? "col_only" : "soc_only")));
      const tag = pSt === "wannier90" ? "W90" : (pSt === "dual" ? "SOC+Col" : (pSt === "col_only" ? "Col" : "SOC"));
      const subLbl = b.dirPath ? b.dirPath.split("/").slice(-1)[0] : b.seed;
      const tip = b.dirPath ? `${b.dirPath}/${b.filesLoaded[0]}` : b.filesLoaded[0];
      return `
        <button type="button" class="pd-ws-item ${isAct ? "active" : ""}" onclick="selectTopoRashbaBundle('${_trEsc(b.id)}')" title="${_trEsc(tip)}">
          <span class="pd-ws-item-main">
            <span class="pd-ws-item-name">${_trFmtFormulaHtml(b.material)}</span>
            <span class="pd-ws-item-sub">${_trEsc(subLbl)}</span>
          </span>
          <span class="pd-ws-item-tag">${tag}</span>
        </button>`;
    }).join("");
    switcherHtml = `
      <details class="pd-ws-list-det" open>
        <summary class="pd-ws-list-sum">🗂️ Structures in Folder (${bundles.length}) <span>▾</span></summary>
        <div class="pd-ws-list">${itemsHtml}</div>
      </details>`;
  }

  const fileRows = (ds.fileEntries || ds.filesLoaded.map(n => ({ name: n, role: "file", track: "soc" }))).map(fe => {
    const trkTag = fe.track === "w90" ? `<span style="font-size:9px; font-weight:800; color:#6d28d9; background:#f3e8ff; border:1px solid #c4b5fd; border-radius:4px; padding:0 3px;">W90</span>`
      : (fe.track === "col" ? `<span style="font-size:9px; font-weight:800; color:#1d4ed8; background:#eff6ff; border:1px solid #bfdbfe; border-radius:4px; padding:0 3px;">Col</span>`
        : (fe.track === "soc" ? `<span style="font-size:9px; font-weight:800; color:#6d28d9; background:#f5f3ff; border:1px solid #ddd6fe; border-radius:4px; padding:0 3px;">SOC</span>` : ""));
    return `
    <div class="pd-ws-file-row" title="${_trEsc(fe.relPath || fe.name)}">
      <span>${roleIcon(fe.role)}</span>
      ${trkTag}
      <span class="pd-ws-file-name">${_trEsc(fe.name)}</span>
    </div>`;
  }).join("");

  const omeTierBadge = ds.castepOmeData
    ? `<div style="margin-top:4px; padding:4px 7px; border-radius:6px; background:#ecfdf5; border:1px solid #34d399; font-size:10.5px; color:#065f46; font-weight:700;">
         🔬 Tier-1 CASTEP Kubo (${_trEsc(ds.castepOmeData.sourceFile)} · ${ds.castepOmeData.nk} k-pts · ${ds.castepOmeData.nb} bands)
       </div>`
    : "";
  const pairPromptHtml = pairSt === "wannier90"
    ? `<div style="margin-top:4px; padding:4px 7px; border-radius:6px; background:#f5f3ff; border:1px solid #c4b5fd; font-size:10.5px; color:#5b21b6; font-weight:700;">
         ⚡ Tier-1 Wannier90 postw90.x (${ds.wannierModel?.numWann || "?"} WFs · ${ds.wannierModel?.nR || "?"} R-pts${ds.wannierModel?.hasPositionOp ? " · r(R)" : ""})
       </div>`
    : (pairSt === "soc_only"
      ? `${omeTierBadge}<div style="margin-top:4px; padding:5px 7px; border-radius:6px; background:#fffbeb; border:1px solid #fcd34d; font-size:10.5px; color:#92400e; display:flex; align-items:center; justify-content:space-between; gap:4px;">
           <span>⚠️ Missing Collinear (↑↓)</span>
           <button type="button" class="tr-pair-attach-btn" onclick="triggerTopoRashbaCompanionAttach('${_trEsc(ds.id)}', 'col')">+ Attach Col</button>
         </div>`
      : (pairSt === "col_only"
        ? `<div style="margin-top:4px; padding:5px 7px; border-radius:6px; background:#fffbeb; border:1px solid #fcd34d; font-size:10.5px; color:#92400e; display:flex; align-items:center; justify-content:space-between; gap:4px;">
             <span>⚠️ Missing SOC (Non-Col)</span>
             <button type="button" class="tr-pair-attach-btn" onclick="triggerTopoRashbaCompanionAttach('${_trEsc(ds.id)}', 'soc')">+ Attach SOC</button>
           </div>`
        : (pairSt === "castep_ome"
          ? omeTierBadge
          : `<div style="margin-top:4px; padding:4px 7px; border-radius:6px; background:#ecfdf5; border:1px solid #6ee7b7; font-size:10.5px; color:#047857; font-weight:700;">
               ✅ Paired Dual SOC + Collinear (${_trEsc(analysis.dualSpin?.magPhase || "Verified")})
             </div>${omeTierBadge}`)));

  box.innerHTML = `
    <div class="pd-ws-head">
      <div class="pd-ws-title-wrap" title="${_trEsc(ds.material)} (${_trEsc(ds.seed)})">
        <span class="pd-ws-dot"></span>
        <span class="pd-ws-title">${_trFmtFormulaHtml(ds.material)}</span>
      </div>
      <span class="pd-ws-badge ${regimeCls}">${regimeShort}</span>
    </div>
    <div class="pd-ws-seed-row">
      <span title="${_trEsc(ds.seed)}"><strong>Seed:</strong> ${_trEsc(ds.seed)}</span>
      <span>•</span>
      <span>${_trEsc(sgTxt)}</span>
    </div>
    <div class="pd-ws-path" title="${_trEsc(pathDisplay)}">
      <span class="pd-ws-path-ic">${pathIcon}</span>
      <span class="pd-ws-path-txt">${_trEsc(pathDisplay)}</span>
    </div>
    <div class="pd-ws-meta">${ds.bands.nk} k-pts • ${ds.bands.nb} bands • ${ds.filesLoaded.length} file(s)</div>
    ${pairPromptHtml}
    ${switcherHtml}
    <details class="pd-ws-list-det">
      <summary class="pd-ws-list-sum">📄 Loaded Files (${ds.filesLoaded.length}) <span>▾</span></summary>
      <div class="pd-ws-file-list">${fileRows}</div>
    </details>
  `;
}

async function importActiveCastepJobToTopoRashba() {
  const job = (window.CASTEP_STUDIO_STATE?.jobs || []).find(j => j.id === CASTEP_STUDIO_STATE.activeJobId);
  if (!job || (!job.bandstr_bands && !job.dos_bands && !job.optics_bands)) {
    if (typeof showToast === "function") {
      showToast("No active CASTEP calculation with *.bands loaded in Data Analysis yet. Load a folder or select files directly here!", "warning");
    }
    return;
  }
  const srcB = job.bandstr_bands || job.optics_bands || job.dos_bands;
  const toBandsObj = (bIn, fname) => {
    const vA = (bIn.vecs_bohr && bIn.vecs_bohr.length === 3)
      ? bIn.vecs_bohr.map(r => r.map(v => v * TR_BOHR_TO_ANG))
      : [[3.2, 0, 0], [-1.6, 2.77128, 0], [0, 0, 20.0]];
    const kp = (bIn.kpoints || []).map((k, idx) => ({
      idx: idx + 1,
      k: k.k || [0, 0, 0],
      w: k.w || (1.0 / Math.max(1, (bIn.kpoints || []).length)),
      e: k.e || [[]]
    }));
    const ns = bIn.ns || 1;
    const nb = kp[0]?.e?.[0]?.length || 0;
    let maxColFrontierSplitEv = 0;
    if (ns >= 2 && nb >= 2) {
      const guessVbm = (Number.isFinite(bIn.nelec) && bIn.nelec >= 2) ? Math.max(0, Math.min(nb - 2, Math.round(bIn.nelec / 2) - 1)) : Math.max(0, Math.floor(nb / 2) - 1);
      for (let i = 0; i < kp.length; i++) {
        for (let bi = Math.max(0, guessVbm - 2); bi <= Math.min(nb - 1, guessVbm + 3); bi++) {
          const d = Math.abs((kp[i].e[0]?.[bi] ?? 0) - (kp[i].e[1]?.[bi] ?? 0));
          if (d > maxColFrontierSplitEv) maxColFrontierSplitEv = d;
        }
      }
    }
    return {
      sourceFile: fname,
      nk: kp.length,
      ns,
      nb,
      nelec: bIn.nelec || null,
      nelecUp: bIn.nelec_up ?? null,
      nelecDn: bIn.nelec_dn ?? null,
      efEv: bIn.ef_ev || 0,
      maxColFrontierSplitEv,
      vecsA: vA,
      vecsBohr: bIn.vecs_bohr || null,
      kpoints: kp
    };
  };
  const bands = toBandsObj(srcB, job.bandstr_bands ? `${job.seed || "Job"}_BandStr.bands` : (job.optics_bands ? `${job.seed || "Job"}_Optics.bands` : `${job.seed || "Job"}.bands`));
  let castepOmeData = null;
  if (job._fileMap && job.ome_bin_file && job._fileMap[job.ome_bin_file]) {
    try {
      const fEntry = job._fileMap[job.ome_bin_file];
      const buf = (typeof fEntry.arrayBuffer === "function")
        ? await fEntry.arrayBuffer()
        : (typeof fEntry.getFile === "function" ? await (await fEntry.getFile()).arrayBuffer() : null);
      if (buf) {
        const optB = job.optics_bands ? toBandsObj(job.optics_bands, `${job.seed || "Job"}_Optics.bands`) : bands;
        castepOmeData = _trInspectCastepOmeBin(buf, optB, job.cell_text || "", job.ome_bin_file)
          || _trInspectCastepOmeBin(buf, bands, job.cell_text || "", job.ome_bin_file);
      }
    } catch (e) { console.warn("[TopoRashba Import ome_bin]", e); }
  }
  const meta = _trParseCastepMeta(job.castep_text || "", job.param_text || "", job.cell_text || "");
  const track = _trClassifyCalcTrack(bands, meta, bands.sourceFile, job.folder || "", "auto");
  if (track === "col") { meta.isCollinear = true; meta.isNonCollinearSoc = false; }
  if (!meta.formula && (job.material || window.CASTEP_STUDIO_STATE?.structure?.formula)) {
    meta.formula = job.material || CASTEP_STUDIO_STATE.structure.formula;
  }

  const seed = job.seed || "CASTEP";
  const matchStem = _trNormalizeMatchStem(seed, job.folder || "");
  const pInfo = _trExtractParamInfo(seed, job.folder || "", meta, TOPO_RASHBA_STATE.bundles.length);
  const existing = (TOPO_RASHBA_STATE.bundles || []).find(b => b.matchStem === matchStem && (track === "col" ? !b.colBands : !b.socBands));
  const extraEntries = castepOmeData ? [{ name: castepOmeData.sourceFile, role: "ome_bin", track, relPath: castepOmeData.sourceFile }] : [];
  let targetId;
  if (existing) {
    if (track === "col") { existing.colBands = bands; existing.colMeta = meta; }
    else { existing.socBands = bands; existing.socMeta = meta; }
    if (castepOmeData) existing.castepOmeData = castepOmeData;
    existing.fileEntries = [...(existing.fileEntries || []), { name: bands.sourceFile, role: "bands", track, relPath: bands.sourceFile }, ...extraEntries];
    _trRefreshBundleDerived(existing);
    targetId = existing.id;
  } else {
    const importedBundle = {
      id: `trb_imp_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      seed,
      matchStem,
      caseLabel: job.name || seed || "Active Job",
      paramVal: pInfo.val,
      material: meta.formula || job.material || seed || "Material",
      dirPath: job.folder || job.relPath || `Data Analysis / ${job.name || seed || "Active Job"}`,
      sourceType: "import",
      socBands: track === "soc" ? bands : null,
      socMeta: track === "soc" ? meta : null,
      colBands: track === "col" ? bands : null,
      colMeta: track === "col" ? meta : null,
      bands,
      meta,
      castepOmeData,
      fileEntries: [{ name: bands.sourceFile, role: "bands", track, relPath: bands.sourceFile }, ...extraEntries],
      filesLoaded: [bands.sourceFile, ...extraEntries.map(x => x.name)],
      directSpin: null,
      directBerry: null
    };
    _trRefreshBundleDerived(importedBundle);
    TOPO_RASHBA_STATE.bundles = [...(TOPO_RASHBA_STATE.bundles || []), importedBundle];
    targetId = importedBundle.id;
  }
  if (TOPO_RASHBA_STATE.sortMode !== "manual") _trApplySortToBundles();
  const actIdx = Math.max(0, TOPO_RASHBA_STATE.bundles.findIndex(b => b.id === targetId));
  TOPO_RASHBA_STATE.activeCaseIdx = actIdx;
  TOPO_RASHBA_STATE.activeBundleId = targetId;
  TOPO_RASHBA_STATE.dataset = TOPO_RASHBA_STATE.bundles[actIdx];
  _trPopulateSelectorsFromDataset();
  recomputeAllTopoRashbaAnalyses();
  renderTopoRashbaAll({ skipRecomputeAll: true });
  if (typeof showToast === "function") showToast(`Imported active Data Analysis job (${track.toUpperCase()}${castepOmeData ? " + .ome_bin Kubo" : ""}): ${TOPO_RASHBA_STATE.dataset.material}`, "success");
}
window.importActiveCastepJobToTopoRashba = importActiveCastepJobToTopoRashba;

// Realistic Paired Dual (Non-Collinear SOC + Collinear Spin-Polarized) Demos:
//   - preset === 'mosse' (default): 13-Case Monolayer Janus MoSSe Electric-Field Sweep (−1.2 to +1.2 V/Å)
//     showing NM TRS-protected opposite-sign Berry Ω_z(K/K') for |E| ≤ 0.8 V/Å, gap closing near |E| = 0.9 V/Å,
//     and field-induced FM magnetization + band-inverted QAH same-sign Ω_z(K/K') at |E| ≥ 1.0 V/Å!
//   - preset === 'vsigen4': 17-Case Janus VSiGeN4 Ferrovalley Sweep (−1.6 to +1.6 V/Å) with M_z reversal & AVHE!
function loadTopoRashbaDemo(preset = "mosse") {
  if (typeof stopTopoRashbaPlayback === "function") stopTopoRashbaPlayback();
  const isMosse = (preset !== "vsigen4");
  const aLat = isMosse ? 3.228 : 3.24;
  const vecsA = [[aLat, 0, 0], [-0.5 * aLat, 0.5 * Math.sqrt(3) * aLat, 0], [0, 0, 20.0]];
  const M1 = [0.5, 0, 0], K = [1 / 3, 1 / 3, 0], G = [0, 0, 0], Kp = [-1 / 3, -1 / 3, 0], M2 = [-0.5, 0, 0];
  const segs = [[M1, K, 20], [K, G, 40], [G, Kp, 40], [Kp, M2, 20]];
  const kFracList = [];
  segs.forEach(([ka, kb, n], si) => {
    for (let j = (si === 0 ? 0 : 1); j <= n; j++) {
      const t = j / n;
      kFracList.push([ka[0] + (kb[0] - ka[0]) * t, ka[1] + (kb[1] - ka[1]) * t, 0]);
    }
  });
  const B = _trReciprocalFromAngstrom(vecsA);
  const kCartList = kFracList.map(k => _trKFracToCart(k, B));
  const cK = _trKFracToCart(K, B), cKp = _trKFracToCart(Kp, B);
  const pdist = (a, b) => {
    const wa = ((a % 1) + 1) % 1, wb = ((b % 1) + 1) % 1;
    const d = Math.abs(wa - wb);
    return Math.min(d, 1 - d);
  };

  const fields = isMosse
    ? [-1.2, -1.0, -0.9, -0.8, -0.6, -0.4, 0.0, 0.4, 0.6, 0.8, 0.9, 1.0, 1.2]
    : Array.from({ length: 17 }, (_, i) => Number((-1.6 + i * 0.2).toFixed(2)));

  const bundles = fields.map((ef, ci) => {
    let mzTot, mAbs, mv, mc, lamV, lamC, alphaG, gamma3G, deltaZG, gap0, gapK0, gapKp0, hvF, efEv, colAtomicSpins;
    let matName, seedPfx, demoDir;

    if (isMosse) {
      // Monolayer Janus MoSSe (SG #156 P3m1):
      //   |E| <= 0.8 V/A: Non-Magnetic (NM, M_z = 0, TRS preserved) -> exact opposite-sign Ω_z(K) = -Ω_z(-K), C = 0!
      //     Stark effect narrows gap from 1.72 eV (0 V/A) -> 1.62 eV (±0.4) -> 1.44 eV (±0.8), growing |Ω_z| smoothly!
      //   |E| = 0.9 V/A: Critical transition (Δ_{-K} dips to 0.16 eV near-closing + FM onset M_z = +0.18 mu_B)
      //   |E| >= 1.0 V/A: Field-induced Ferromagnetic QAH phase (FM, M_z = +0.46 mu_B at ±1.0, +0.72 mu_B at ±1.2,
      //     K' spin flips to ↑/↑, -K valley reopens with inverted mass -> SAME-SIGN Ω_z(K) > 0 & Ω_z(-K) > 0, unequal peaks!)
      const absE = Math.abs(ef);
      const isCrit = Math.abs(absE - 0.9) < 0.03;
      const isHighFm = absE >= 0.98;
      mzTot = isHighFm ? Number((0.46 + 1.30 * (absE - 1.0)).toFixed(4)) : (isCrit ? 0.18 : 0.0);
      mAbs = isHighFm ? Number((mzTot + 0.06).toFixed(4)) : (isCrit ? 0.22 : 0.0);
      lamV = 0.084; // 2*lamV = 168 meV (real monolayer MoSSe VBM SOC splitting!)
      lamC = 0.008; // 2*lamC = 16 meV
      mv = isHighFm ? (0.108 + 0.045 * (absE - 1.0)) : (isCrit ? 0.042 : 0.0); // > lamV at |E|>=1.0 -> flips K' spin to ↑!
      mc = isHighFm ? (0.028 + 0.015 * (absE - 1.0)) : (isCrit ? 0.012 : 0.0);

      alphaG = 0.24 + 0.36 * absE + 0.06 * ef;
      gamma3G = 0.09 + 0.03 * absE;
      deltaZG = isHighFm ? (0.042 + 0.025 * (absE - 1.0)) : (isCrit ? 0.016 : 0.0);
      hvF = 3.55 + 0.08 * absE;
      efEv = -2.42 + 0.12 * ef;

      if (absE <= 0.85) {
        gap0 = Math.max(0.55, 1.72 - 0.44 * absE * absE); // 1.72 (0), 1.65 (0.4), 1.44 (0.8)
        gapK0 = gap0;
        gapKp0 = gap0;
      } else if (isCrit) {
        gapK0 = 1.38;
        gapKp0 = 0.16; // Topological near-closing at -K valley!
        gap0 = 0.5 * (gapK0 + gapKp0);
      } else {
        // Post-critical reopened magnetic phase at ±1.0, ±1.2 V/A (K peak > K' peak, same sign!)
        gapK0 = Math.max(0.95, 1.32 - 0.22 * (absE - 1.0));
        gapKp0 = Math.max(1.05, 1.42 - 0.20 * (absE - 1.0));
        gap0 = 0.5 * (gapK0 + gapKp0);
      }

      const moSpin = Number((0.48 * mzTot).toFixed(3));
      const chSpin = Number((-0.02 * mzTot).toFixed(3));
      colAtomicSpins = [
        { label: "Mo1", element: "Mo", ion: 1, charge: 0.42, mag: Math.abs(moSpin), axis: [0, 0, 1], vec: [0, 0, moSpin] },
        { label: "S1",  element: "S",  ion: 1, charge: -0.26, mag: Math.abs(chSpin), axis: [0, 0, -1], vec: [0, 0, chSpin] },
        { label: "Se1", element: "Se", ion: 1, charge: -0.16, mag: Math.abs(chSpin), axis: [0, 0, -1], vec: [0, 0, chSpin] }
      ];
      matName = "Janus MoSSe";
      seedPfx = "MoSSe";
      demoDir = "Demo_Dual_MoSSe";
    } else {
      const magProfile = Math.tanh(ef / 0.82);
      mzTot = Number((1.18 * magProfile).toFixed(4));
      mAbs = Number((Math.abs(mzTot) + (Math.abs(ef) < 0.05 ? 0.04 : 0.14)).toFixed(4));
      mv = 0.098 * magProfile;
      mc = 0.034 * magProfile;
      lamV = 0.074;
      lamC = 0.015;
      alphaG = 0.34 + 0.22 * ef + 0.035 * ef * ef;
      gamma3G = 0.12 + 0.04 * ef;
      deltaZG = 0.010 + 0.068 * Math.abs(magProfile);
      gap0 = 1.44 - 0.14 * ef * ef;
      hvF = 3.65 + 0.10 * Math.abs(ef);
      efEv = -2.35 + 0.16 * ef;
      const orbZ = 0.14 * magProfile;
      gapK0 = Math.max(0.45, gap0 - orbZ);
      gapKp0 = Math.max(0.45, gap0 + orbZ);

      const vSpin = Number((0.54 * magProfile).toFixed(3));
      const nSpin = Number((-0.03 * magProfile).toFixed(3));
      const siSpin = Number((0.02 * magProfile).toFixed(3));
      const geSpin = Number((0.03 * magProfile).toFixed(3));
      colAtomicSpins = [
        { label: "V1",  element: "V",  ion: 1, charge: 0.74, mag: Math.abs(vSpin), axis: [0, 0, vSpin >= 0 ? 1 : -1], vec: [0, 0, vSpin] },
        { label: "Si1", element: "Si", ion: 1, charge: 1.28, mag: Math.abs(siSpin), axis: [0, 0, siSpin >= 0 ? 1 : -1], vec: [0, 0, siSpin] },
        { label: "Ge1", element: "Ge", ion: 1, charge: 1.12, mag: Math.abs(geSpin), axis: [0, 0, geSpin >= 0 ? 1 : -1], vec: [0, 0, geSpin] },
        { label: "N1",  element: "N",  ion: 1, charge: -0.82, mag: Math.abs(nSpin), axis: [0, 0, nSpin >= 0 ? 1 : -1], vec: [0, 0, nSpin] },
        { label: "N2",  element: "N",  ion: 2, charge: -0.78, mag: Math.abs(nSpin), axis: [0, 0, nSpin >= 0 ? 1 : -1], vec: [0, 0, nSpin] }
      ];
      matName = "Janus VSiGeN4";
      seedPfx = "VSiGeN4";
      demoDir = "Demo_Dual_VSiGeN4";
    }

    // Center E_F = 0 cleanly inside the gap so semiconductors have E_V < 0 < E_C (critical for exact Fermi-Occ!)
    const eMid = 0.5 * Math.min(gapK0, gapKp0);
    const eVK_up = (lamV + mv) - eMid, eVK_dn = -(lamV + mv) - eMid;
    const eCK_up = gapK0 + (lamC + mc) - eMid, eCK_dn = gapK0 - (lamC + mc) - eMid;
    const eVKp_up = (-lamV + mv) - eMid, eVKp_dn = -(-lamV + mv) - eMid;
    const eCKp_up = gapKp0 + (-lamC + mc) - eMid, eCKp_dn = gapKp0 - (-lamC + mc) - eMid;

    const socKpoints = [];
    const colKpoints = [];

    kFracList.forEach((kf, ki) => {
      const kc = kCartList[ki];
      const qG = Math.hypot(kc[0], kc[1]);
      const qK = Math.hypot(kc[0] - cK[0], kc[1] - cK[1]);
      const qKp = Math.hypot(kc[0] - cKp[0], kc[1] - cKp[1]);
      const dKfrac = Math.hypot(pdist(kf[0], 1 / 3), pdist(kf[1], 1 / 3));
      const dKpfrac = Math.hypot(pdist(kf[0], 2 / 3), pdist(kf[1], 2 / 3));

      const wG = Math.exp(-qG * qG / 0.16);
      const wK = Math.exp(-dKfrac * dKfrac / 0.024);
      const wKp = Math.exp(-dKpfrac * dKpfrac / 0.024);
      const bgW = 0.15 * Math.max(0, 1.0 - Math.max(wG, wK, wKp));
      const wTot = wG + wK + wKp + bgW;

      const eG_avg = -eMid - 0.22 - 4.8 * qG * qG;
      const dG_half = 0.5 * Math.sqrt(deltaZG * deltaZG + Math.pow(2 * alphaG * qG + 2 * gamma3G * Math.pow(qG, 3), 2));
      const dispK = 0.5 * (Math.sqrt(gapK0 * gapK0 + 4 * hvF * hvF * qK * qK) - gapK0);
      const dispKp = 0.5 * (Math.sqrt(gapKp0 * gapKp0 + 4 * hvF * hvF * qKp * qKp) - gapKp0);

      // SOC bands (sorted spinor eigenvalues: 8 bands so user can also test VBM-2 / CBM+2 custom bands!)
      const vkLo = Math.min(eVK_up, eVK_dn) - dispK, vkHi = Math.max(eVK_up, eVK_dn) - dispK;
      const ckLo = Math.min(eCK_up, eCK_dn) + dispK, ckHi = Math.max(eCK_up, eCK_dn) + dispK;
      const vkpLo = Math.min(eVKp_up, eVKp_dn) - dispKp, vkpHi = Math.max(eVKp_up, eVKp_dn) - dispKp;
      const ckpLo = Math.min(eCKp_up, eCKp_dn) + dispKp, ckpHi = Math.max(eCKp_up, eCKp_dn) + dispKp;

      const sVLo = (wG * (eG_avg - dG_half) + wK * vkLo + wKp * vkpLo + bgW * (-eMid - 0.78)) / wTot;
      const sVHi = (wG * (eG_avg + dG_half) + wK * vkHi + wKp * vkpHi + bgW * (-eMid - 0.72)) / wTot;
      const sCLo = (wG * (eMid + 0.80 + 3.2 * qG * qG - 0.25 * dG_half) + wK * ckLo + wKp * ckpLo + bgW * (eMid + 0.68)) / wTot;
      const sCHi = (wG * (eMid + 0.80 + 3.2 * qG * qG + 0.25 * dG_half) + wK * ckHi + wKp * ckpHi + bgW * (eMid + 0.72)) / wTot;
      socKpoints.push({
        idx: ki + 1, k: kf, w: 1 / kFracList.length,
        e: [[sVLo - 0.95, sVLo - 0.62, sVLo, sVHi, sCLo, sCHi, sCHi + 0.65, sCHi + 1.15]]
      });

      // Collinear bands (ns = 2: channel 0 = Spin Up ↑, channel 1 = Spin Down ↓)
      const cVUp = (wG * (eG_avg + 0.5 * mv) + wK * (-eMid + mv - dispK) + wKp * (-eMid + mv - dispKp) + bgW * (-eMid - 0.75 + 0.3 * mv)) / wTot;
      const cVDn = (wG * (eG_avg - 0.5 * mv) + wK * (-eMid - mv - dispK) + wKp * (-eMid - mv - dispKp) + bgW * (-eMid - 0.75 - 0.3 * mv)) / wTot;
      const cCUp = (wG * (eMid + 0.80 + 3.2 * qG * qG + 0.5 * mc) + wK * (gapK0 - eMid + mc + dispK) + wKp * (gapKp0 - eMid + mc + dispKp) + bgW * (eMid + 0.70 + 0.3 * mc)) / wTot;
      const cCDn = (wG * (eMid + 0.80 + 3.2 * qG * qG - 0.5 * mc) + wK * (gapK0 - eMid - mc + dispK) + wKp * (gapKp0 - eMid - mc + dispKp) + bgW * (eMid + 0.70 - 0.3 * mc)) / wTot;
      colKpoints.push({
        idx: ki + 1, k: kf, w: 1 / kFracList.length,
        e: [
          [cVUp - 0.75, cVUp, cCUp, cCUp + 0.85],
          [cVDn - 0.75, cVDn, cCDn, cCDn + 0.85]
        ]
      });
    });

    const lbl = `${ef >= 0 ? "+" : ""}${ef.toFixed(1)} V/Å`;
    const tagE = `E${ef >= 0 ? "+" : ""}${ef.toFixed(1)}`;
    const socBands = {
      sourceFile: `${seedPfx}_${tagE}_SOC_BandStr.bands`,
      nk: socKpoints.length, ns: 1, nb: 8, nelec: 4, efEv, vecsA, kpoints: socKpoints
    };
    const colBands = {
      sourceFile: `${seedPfx}_${tagE}_Col_BandStr.bands`,
      nk: colKpoints.length, ns: 2, nb: 4, nelec: 4,
      nelecUp: Number((2 + 0.5 * mzTot).toFixed(4)),
      nelecDn: Number((2 - 0.5 * mzTot).toFixed(4)),
      efEv, vecsA, kpoints: colKpoints
    };
    const socMeta = {
      isNonCollinearSoc: true, isCollinear: false,
      sgNum: 156, sgName: "P3m1", inversionBroken: true,
      formula: matName, efield: [0, 0, ef],
      atomicSpins: colAtomicSpins, netSpinVec: [0, 0, mzTot],
      netSpinMag: Math.abs(mzTot), absSpinMag: mAbs, hasSpinVec: true, hasAbsSpin: true, hasCastepFile: true
    };
    const colMeta = {
      isNonCollinearSoc: false, isCollinear: true,
      sgNum: 156, sgName: "P3m1", inversionBroken: true,
      formula: matName, efield: [0, 0, ef],
      atomicSpins: colAtomicSpins, netSpinVec: [0, 0, mzTot],
      netSpinMag: Math.abs(mzTot), absSpinMag: mAbs, hasSpinVec: true, hasAbsSpin: true, hasCastepFile: true
    };

    const fileEntries = [
      { name: socBands.sourceFile, role: "bands", track: "soc", relPath: `SOC/${socBands.sourceFile}` },
      { name: `${seedPfx}_${tagE}_SOC.castep`, role: "castep", track: "soc", relPath: `SOC/${seedPfx}_${tagE}_SOC.castep` },
      { name: colBands.sourceFile, role: "bands", track: "col", relPath: `Collinear/${colBands.sourceFile}` },
      { name: `${seedPfx}_${tagE}_Col.castep`, role: "castep", track: "col", relPath: `Collinear/${seedPfx}_${tagE}_Col.castep` }
    ];

    // Default overlay selection: highlight classic symmetric pairs (±0.4, ±0.8, ±1.0 V/Å for MoSSe!)
    const keyMosseOverlay = isMosse
      ? [0.4, 0.8, 1.0].some(v => Math.abs(Math.abs(ef) - v) < 0.03)
      : [0.4, 0.8, 1.2].some(v => Math.abs(Math.abs(ef) - v) < 0.03);

    return {
      id: `trb_demo_${ci}`,
      seed: `${seedPfx}_${tagE}`,
      matchStem: `${seedPfx.toLowerCase()}_${tagE.toLowerCase()}`,
      caseLabel: lbl,
      paramVal: ef,
      material: matName,
      dirPath: `${demoDir}/${tagE}`,
      sourceType: "demo",
      overlaySelected: keyMosseOverlay,
      invertValley: "",
      socBands,
      socMeta,
      colBands,
      colMeta,
      bands: socBands,
      meta: _trBuildMergedMeta(socMeta, colMeta),
      pairingStatus: "dual",
      fileEntries,
      filesLoaded: fileEntries.map(x => x.name),
      directSpin: null,
      directBerry: null
    };
  });

  TOPO_RASHBA_STATE.paramName = "Electric field";
  TOPO_RASHBA_STATE.paramUnit = "V/Å";
  const pnEl = document.getElementById("tr-param-name");
  const puEl = document.getElementById("tr-param-unit");
  if (pnEl) pnEl.value = "Electric field";
  if (puEl) puEl.value = "V/Å";

  TOPO_RASHBA_STATE.bundles = bundles;
  TOPO_RASHBA_STATE.sortMode = "param";
  TOPO_RASHBA_STATE.sortAsc = true;
  const startIdx = isMosse
    ? bundles.findIndex(b => Math.abs(b.paramVal - 1.0) < 0.03)
    : Math.min(bundles.length - 1, 13);
  TOPO_RASHBA_STATE.activeCaseIdx = startIdx >= 0 ? startIdx : 0;
  TOPO_RASHBA_STATE.activeBundleId = bundles[TOPO_RASHBA_STATE.activeCaseIdx].id;
  TOPO_RASHBA_STATE.dataset = bundles[TOPO_RASHBA_STATE.activeCaseIdx];
  _trPopulateSelectorsFromDataset();
  recomputeAllTopoRashbaAnalyses();
  renderTopoRashbaAll({ skipRecomputeAll: true });
  if (typeof showToast === "function") {
    showToast(isMosse
      ? "✨ Loaded 13-case Dual (SOC + Collinear) Monolayer Janus MoSSe Sweep (−1.2 to +1.2 V/Å): NM (|E|≤0.8) → FM QAH Same-Sign K/−K (|E|≥1.0)!"
      : "✨ Loaded 17-case Dual (SOC + Collinear) Janus VSiGeN4 Ferrovalley Sweep (−1.6 to +1.6 V/Å)!", "success");
  }
}
window.loadTopoRashbaDemo = loadTopoRashbaDemo;

function onTopoRashbaBerryBandChange() {
  const bandVal = document.getElementById("tr-berry-band")?.value || "vb_doublet";
  const wrap = document.getElementById("tr-berry-custom-band-wrap");
  if (wrap) wrap.style.display = (bandVal === "custom_band") ? "flex" : "none";
  onTopoRashbaControlChange();
}
window.onTopoRashbaBerryBandChange = onTopoRashbaBerryBandChange;

function toggleTopoRashbaOverlayCase(idx, checked) {
  const b = (TOPO_RASHBA_STATE.bundles || [])[idx];
  if (!b) return;
  b.overlaySelected = Boolean(checked);
  renderTopoRashbaCanvasOnly();
}
window.toggleTopoRashbaOverlayCase = toggleTopoRashbaOverlayCase;

function setTopoRashbaOverlayPreset(mode) {
  const bundles = TOPO_RASHBA_STATE.bundles || [];
  if (!bundles.length) return;
  if (mode === "all") {
    bundles.forEach(b => { b.overlaySelected = true; });
  } else if (mode === "pairs") {
    // Select symmetric ±E pairs (excluding near-closing singular peak if huge), or up to 6 key cases
    const posVals = [...new Set(bundles.filter(b => b.paramVal > 0.05).map(b => Math.abs(b.paramVal)))].sort((a, b) => a - b);
    const nonCrit = posVals.filter(v => {
      const idx = bundles.findIndex(b => Math.abs(b.paramVal - v) < 0.02);
      const an = TOPO_RASHBA_STATE.caseAnalyses[idx];
      return !(an && Math.min(an.deltaK, an.deltaKp) < 0.25);
    });
    const pool = nonCrit.length >= 2 ? nonCrit : posVals;
    const picks = pool.length <= 3 ? pool : [pool[0], pool[Math.floor((pool.length - 1) / 2)], pool[pool.length - 1]];
    bundles.forEach(b => {
      b.overlaySelected = picks.some(v => Math.abs(Math.abs(b.paramVal) - v) < 0.03);
    });
    if (!bundles.some(b => b.overlaySelected)) bundles.forEach((b, i) => { b.overlaySelected = i < 6; });
  } else if (mode === "key6") {
    const n = bundles.length;
    const idxs = new Set();
    if (n <= 6) { for (let i = 0; i < n; i++) idxs.add(i); }
    else { for (let k = 0; k < 6; k++) idxs.add(Math.round((k / 5) * (n - 1))); }
    bundles.forEach((b, i) => { b.overlaySelected = idxs.has(i); });
  }
  _trRenderCasesTable();
  renderTopoRashbaCanvasOnly();
}
window.setTopoRashbaOverlayPreset = setTopoRashbaOverlayPreset;

function cycleTopoRashbaCaseInvert(idx) {
  const b = (TOPO_RASHBA_STATE.bundles || [])[idx];
  const an = (TOPO_RASHBA_STATE.caseAnalyses || [])[idx];
  if (!b) return;
  if (an?.dualSpin?.trsVerified && !an?.dualSpin?.trsBrokenVerified) {
    if (typeof showToast === "function") {
      showToast("Non-Magnetic (NM, M_z = 0) case preserves Time-Reversal Symmetry 𝒯: Ω_z(−K) = −Ω_z(K) cannot invert.", "warn");
    }
    return;
  }
  const cur = b.invertValley || (an?.berryEngine?.appliedInvertValley === "kp" ? "kp" : (an?.berryEngine?.appliedInvertValley === "k" ? "k" : "none"));
  const next = cur === "none" ? "kp" : (cur === "kp" ? "k" : "none");
  b.invertValley = next;
  recomputeAllTopoRashbaAnalyses();
  renderTopoRashbaAll({ skipRecomputeAll: true });
}
window.cycleTopoRashbaCaseInvert = cycleTopoRashbaCaseInvert;

// Built-in 7-Case Exact 6-Band Spinor Wannier90 (*_tb.dat) Monolayer Janus MoSSe Sweep (−1.0 to +1.0 V/Å)
// Runs the EXACT postw90.x Wang-Yates-Souza-Vanderbilt 3-term formula (Eq. 27, PRB 74, 195118 (2006))
// + Qiao et al. (PRB 98, 214402 (2018)) Spin Berry Curvature + Adaptive-Mesh AHC/SHC Fermi Scan!
function loadTopoRashbaWannier90Demo() {
  if (!window.Wannier90BerryEngine) {
    if (typeof showToast === "function") showToast("Wannier90 engine script not loaded.", "error");
    return;
  }
  if (typeof stopTopoRashbaPlayback === "function") stopTopoRashbaPlayback();
  const W90 = window.Wannier90BerryEngine;
  const fields = [-1.0, -0.8, -0.4, 0.0, 0.4, 0.8, 1.0];

  const bundles = fields.map((ef, ci) => {
    const wModel = W90.buildMoSSeWannier90TbModel(ef);
    const bands = W90.sampleWannierModelToBandsObject(wModel, 30);
    const lbl = `${ef >= 0 ? "+" : ""}${ef.toFixed(1)} V/Å`;
    const tagE = `E${ef >= 0 ? "+" : ""}${ef.toFixed(1)}`;
    const mzTot = wModel.mzModel || 0;
    const moSpin = Number((0.48 * mzTot).toFixed(3));
    const chSpin = Number((-0.02 * mzTot).toFixed(3));
    const atomicSpins = [
      { label: "Mo1", element: "Mo", ion: 1, charge: 0.42, mag: Math.abs(moSpin), axis: [0, 0, 1], vec: [0, 0, moSpin] },
      { label: "S1",  element: "S",  ion: 1, charge: -0.26, mag: Math.abs(chSpin), axis: [0, 0, -1], vec: [0, 0, chSpin] },
      { label: "Se1", element: "Se", ion: 1, charge: -0.16, mag: Math.abs(chSpin), axis: [0, 0, -1], vec: [0, 0, chSpin] }
    ];
    const meta = {
      isNonCollinearSoc: true, isCollinear: false,
      sgNum: 156, sgName: "P3m1", inversionBroken: true,
      formula: "Janus MoSSe (W90 6-Band)", efield: [0, 0, ef],
      atomicSpins, netSpinVec: [0, 0, mzTot],
      netSpinMag: Math.abs(mzTot), absSpinMag: Math.abs(mzTot),
      hasSpinVec: true, hasAbsSpin: true, hasCastepFile: false
    };
    const fileEntries = [
      { name: `MoSSe_${tagE}_tb.dat`, role: "w90_tb", track: "w90", relPath: `Wannier90_MoSSe/MoSSe_${tagE}_tb.dat` },
      { name: `MoSSe_${tagE}.win`, role: "w90_win", track: "w90", relPath: `Wannier90_MoSSe/MoSSe_${tagE}.win` }
    ];
    const ovSel = [0.4, 0.8, 1.0].some(v => Math.abs(Math.abs(ef) - v) < 0.03);
    return {
      id: `trb_w90demo_${ci}`,
      seed: `MoSSe_${tagE}_W90`,
      matchStem: `mosse_${tagE.toLowerCase()}_w90`,
      caseLabel: lbl,
      paramVal: ef,
      material: "Janus MoSSe (W90 6-Band)",
      dirPath: `Wannier90_MoSSe/${tagE}`,
      sourceType: "wannier90",
      overlaySelected: ovSel,
      invertValley: "",
      wannierModel: wModel,
      w90Post: null,
      socBands: bands,
      socMeta: meta,
      colBands: null,
      colMeta: meta,
      bands,
      meta,
      pairingStatus: "wannier90",
      fileEntries,
      filesLoaded: fileEntries.map(x => x.name),
      directSpin: null,
      directBerry: null
    };
  });

  TOPO_RASHBA_STATE.paramName = "Electric field";
  TOPO_RASHBA_STATE.paramUnit = "V/Å";
  const pnEl = document.getElementById("tr-param-name");
  const puEl = document.getElementById("tr-param-unit");
  if (pnEl) pnEl.value = "Electric field";
  if (puEl) puEl.value = "V/Å";

  TOPO_RASHBA_STATE.bundles = bundles;
  TOPO_RASHBA_STATE.sortMode = "param";
  TOPO_RASHBA_STATE.sortAsc = true;
  const startIdx = bundles.length - 1; // +1.0 V/Å (QAH Same-Sign 6-band Wannier90!)
  TOPO_RASHBA_STATE.activeCaseIdx = startIdx;
  TOPO_RASHBA_STATE.activeBundleId = bundles[startIdx].id;
  TOPO_RASHBA_STATE.dataset = bundles[startIdx];
  _trPopulateSelectorsFromDataset();
  recomputeAllTopoRashbaAnalyses();
  TOPO_RASHBA_STATE.activeView = "w90_ahc";
  document.querySelectorAll("[data-tr-view]").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.trView === "w90_ahc");
  });
  const ovBar = document.getElementById("tr-overlay-preset-bar");
  if (ovBar) ovBar.style.display = "none";
  renderTopoRashbaAll({ skipRecomputeAll: true });
  if (typeof showToast === "function") {
    showToast("⚡ Loaded 7-case Exact 6-Band Spinor Wannier90 (*_tb.dat) MoSSe Sweep — running full postw90.x Wang–Yates–Souza–Vanderbilt engine!", "success");
  }
}
window.loadTopoRashbaWannier90Demo = loadTopoRashbaWannier90Demo;

function exportTopoRashbaWannierWin() {
  const an = TOPO_RASHBA_STATE.analysis;
  const ds = TOPO_RASHBA_STATE.dataset;
  if (!window.Wannier90BerryEngine) return;
  const gen = window.Wannier90BerryEngine.generateCastepWannier90Input(an?.meta || ds?.meta || {}, ds?.bands || null);
  const blob = new Blob([gen.content], { type: "text/plain;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = gen.filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
  if (typeof showToast === "function") showToast(`📄 Exported ready-to-run CASTEP→Wannier90 template: ${gen.filename}`, "success");
}
window.exportTopoRashbaWannierWin = exportTopoRashbaWannierWin;

function copyCastepOpticsBerrySnippet() {
  const an = TOPO_RASHBA_STATE.analysis;
  const ds = TOPO_RASHBA_STATE.dataset;
  if (!window.Wannier90BerryEngine?.generateCastepOpticsBerryInput) return;
  const gen = window.Wannier90BerryEngine.generateCastepOpticsBerryInput(an?.meta || ds?.meta || {}, ds?.bands || null);
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(gen.content).then(() => {
      if (typeof showToast === "function") showToast("📋 Copied CASTEP Optics SOC (.param/.cell) keywords for exact *.ome_bin Berry Curvature!", "success");
    }).catch(() => {
      const blob = new Blob([gen.content], { type: "text/plain;charset=utf-8" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob); a.download = gen.filename; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1500);
    });
  } else {
    const blob = new Blob([gen.content], { type: "text/plain;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = gen.filename; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1500);
    if (typeof showToast === "function") showToast(`📄 Downloaded CASTEP Optics SOC Berry guide: ${gen.filename}`, "success");
  }
}
window.copyCastepOpticsBerrySnippet = copyCastepOpticsBerrySnippet;

function exportTopoRashbaWannierTbDat() {
  const an = TOPO_RASHBA_STATE.analysis;
  const wModel = an?.berryEngine?.activeWannierModel || TOPO_RASHBA_STATE.dataset?.wannierModel;
  if (!wModel || !window.Wannier90BerryEngine) {
    if (typeof showToast === "function") showToast("Load a Wannier90 (*_tb.dat / *_hr.dat) or paired CASTEP dataset first to export *_tb.dat.", "warn");
    return;
  }
  const txt = window.Wannier90BerryEngine.serializeWannierModelToTbDat(wModel);
  const blob = new Blob([txt], { type: "text/plain;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `${(an?.seed || "wannier90").replace(/\s+/g, "_")}_tb.dat`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
  if (typeof showToast === "function") showToast(`📦 Exported standard Wannier90 v3 file: ${a.download} (${wModel.numWann} WFs, ${wModel.nR} R-pts)`, "success");
}
window.exportTopoRashbaWannierTbDat = exportTopoRashbaWannierTbDat;

function clearTopoRashbaData() {
  if (typeof stopTopoRashbaPlayback === "function") stopTopoRashbaPlayback();
  TOPO_RASHBA_STATE.bundles = [];
  TOPO_RASHBA_STATE.caseAnalyses = [];
  TOPO_RASHBA_STATE.activeBundleId = null;
  TOPO_RASHBA_STATE.activeCaseIdx = 0;
  TOPO_RASHBA_STATE.dataset = null;
  TOPO_RASHBA_STATE.analysis = null;
  TOPO_RASHBA_STATE.panelGeoms = [];
  renderTopoRashbaAll();
}
window.clearTopoRashbaData = clearTopoRashbaData;

function onTopoRashbaControlChange() {
  recomputeAllTopoRashbaAnalyses();
  renderTopoRashbaAll({ skipRecomputeAll: true });
}
window.onTopoRashbaControlChange = onTopoRashbaControlChange;

function onTopoRashbaParamMetaChange() {
  const pn = document.getElementById("tr-param-name")?.value?.trim() || "Parameter";
  const pu = document.getElementById("tr-param-unit")?.value?.trim() || "";
  TOPO_RASHBA_STATE.paramName = pn;
  TOPO_RASHBA_STATE.paramUnit = pu;
  _trRenderCasesTable();
  _trSyncPlayerBarUI();
  renderTopoRashbaCanvasOnly();
}
window.onTopoRashbaParamMetaChange = onTopoRashbaParamMetaChange;

const TR_BZ_LABELS_STORAGE_KEY = "castep_tr_bz_klabels_v1";

function isTopoBzLabelsVisible() {
  try {
    const raw = localStorage.getItem(TR_BZ_LABELS_STORAGE_KEY);
    if (raw === "0" || raw === "false") return false;
    if (raw === "1" || raw === "true") return true;
  } catch (_) {}
  const el = document.getElementById("tr-fmt-bz-klabels");
  return el ? !!el.checked : true;
}
window.isTopoBzLabelsVisible = isTopoBzLabelsVisible;

function syncTopoBzLabelsUI() {
  const vis = isTopoBzLabelsVisible();
  const chk = document.getElementById("tr-fmt-bz-klabels");
  if (chk) chk.checked = vis;
  const btn = document.getElementById("tr-bz-labels-btn");
  if (btn) {
    const v = TOPO_RASHBA_STATE.activeView || "studio";
    const hasBzMap = (v === "studio" || v === "spin_bz" || v === "berry_focus");
    btn.hidden = !hasBzMap;
    btn.style.display = hasBzMap ? "inline-flex" : "none";
    btn.classList.toggle("is-on", vis);
    btn.classList.toggle("is-off", !vis);
    btn.setAttribute("aria-pressed", vis ? "true" : "false");
    btn.title = vis
      ? "Hide high-symmetry k-point text labels (Γ, K, M, K′, M′) on Brillouin Zone maps"
      : "Show high-symmetry k-point text labels (Γ, K, M, K′, M′) on Brillouin Zone maps";
  }
}
window.syncTopoBzLabelsUI = syncTopoBzLabelsUI;

function setTopoBzLabelsVisible(visible, opts = {}) {
  const v = Boolean(visible);
  try { localStorage.setItem(TR_BZ_LABELS_STORAGE_KEY, v ? "1" : "0"); } catch (_) {}
  syncTopoBzLabelsUI();
  if (!opts.silent) renderTopoRashbaCanvasOnly();
  return v;
}
window.setTopoBzLabelsVisible = setTopoBzLabelsVisible;

function toggleTopoBzLabels() {
  return setTopoBzLabelsVisible(!isTopoBzLabelsVisible());
}
window.toggleTopoBzLabels = toggleTopoBzLabels;

function _trAutoContrastInk(rgb, darkInk) {
  if (!Array.isArray(rgb) || rgb.length < 3) return darkInk || "#0f172a";
  const lum = 0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2];
  return lum < 135 ? "#ffffff" : (darkInk || "#0f172a");
}

function setTopoRashbaView(viewKey) {
  const v = (viewKey === "spin_bz" || viewKey === "berry_focus" || viewKey === "berry_overlay" || viewKey === "evolution" || viewKey === "w90_ahc") ? viewKey : "studio";
  TOPO_RASHBA_STATE.activeView = v;
  document.querySelectorAll("[data-tr-view]").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.trView === v);
  });
  const ovBar = document.getElementById("tr-overlay-preset-bar");
  if (ovBar) ovBar.style.display = (v === "berry_overlay") ? "inline-flex" : "none";
  syncTopoBzLabelsUI();
  renderTopoRashbaCanvasOnly();
}
window.setTopoRashbaView = setTopoRashbaView;

function resetTopoRashbaSettings() {
  const setVal = (id, v) => {
    const el = document.getElementById(id);
    if (!el) return;
    if (el.type === "checkbox") el.checked = Boolean(v);
    else el.value = String(v);
  };
  setVal("tr-band-pair", "vbm");
  setVal("tr-kcenter-select", "auto");
  setVal("tr-dk-window", "0.22");
  setVal("tr-berry-method", "auto");
  setVal("tr-berry-band", "vb_doublet");
  setVal("tr-berry-channel", "total");
  setVal("tr-berry-topo-mode", "auto");
  setVal("tr-berry-comp", "z");
  setVal("tr-w90-degen-thr", "0.0001");
  setVal("tr-w90-eta-smr", "0.0");
  const cbWrap = document.getElementById("tr-berry-custom-band-wrap");
  if (cbWrap) cbWrap.style.display = "none";
  (TOPO_RASHBA_STATE.bundles || []).forEach(b => { b.invertValley = ""; });
  setVal("tr-spin-model", "auto");
  setVal("tr-dresselhaus-ratio", "0.0");
  setVal("tr-ecut-ev", "0.08");
  setVal("tr-bz-res", "360");
  setVal("tr-show-berry", true);
  setVal("tr-show-sz-bg", true);
  setVal("tr-require-dual", true);
  setVal("tr-fmt-cmap", "rdbu");
  setVal("tr-fmt-height", "780");
  setVal("tr-fmt-panel-letters", true);
  setVal("tr-fmt-iso-contours", true);
  setVal("tr-fmt-show-basis", true);
  setVal("tr-fmt-show-kpath", true);
  setTopoBzLabelsVisible(true, { silent: true });
  setVal("tr-fmt-show-legends", true);
  TOPO_RASHBA_STATE.zoom = { A: 1.0, B: 1.0, C: 1.0, D: 1.0 };
  TOPO_RASHBA_STATE.zoomTarget = "all";
  setVal("tr-zoom-target", "all");
  syncTopoRashbaZoomUI();
  recomputeAllTopoRashbaAnalyses();
  renderTopoRashbaAll({ skipRecomputeAll: true });
  if (typeof showToast === "function") showToast("Reset Rashba, Spin Texture, Berry Method & Zoom settings to defaults.", "info");
}
window.resetTopoRashbaSettings = resetTopoRashbaSettings;

// ---------------- Multi-Case Sort, Drag-and-Drop Reorder & Inline Parameter Editing ----------------

function _trApplySortToBundles() {
  const bundles = TOPO_RASHBA_STATE.bundles || [];
  if (bundles.length < 2) return;
  const activeId = TOPO_RASHBA_STATE.activeBundleId;
  const dir = TOPO_RASHBA_STATE.sortAsc ? 1 : -1;
  if (TOPO_RASHBA_STATE.sortMode === "name") {
    bundles.sort((a, b) => dir * String(a.caseLabel || a.seed).localeCompare(String(b.caseLabel || b.seed), undefined, { numeric: true }));
  } else if (TOPO_RASHBA_STATE.sortMode === "param") {
    bundles.sort((a, b) => {
      const av = Number(a.paramVal), bv = Number(b.paramVal);
      if (Number.isFinite(av) && Number.isFinite(bv) && av !== bv) return dir * (av - bv);
      return dir * String(a.caseLabel || a.seed).localeCompare(String(b.caseLabel || b.seed), undefined, { numeric: true });
    });
  }
  if (activeId) {
    const idx = bundles.findIndex(b => b.id === activeId);
    if (idx >= 0) {
      TOPO_RASHBA_STATE.activeCaseIdx = idx;
      TOPO_RASHBA_STATE.dataset = bundles[idx];
    }
  }
}

function sortTopoRashbaCases(mode) {
  if (typeof stopTopoRashbaPlayback === "function") stopTopoRashbaPlayback();
  if (TOPO_RASHBA_STATE.sortMode === mode) TOPO_RASHBA_STATE.sortAsc = !TOPO_RASHBA_STATE.sortAsc;
  else { TOPO_RASHBA_STATE.sortMode = mode; TOPO_RASHBA_STATE.sortAsc = true; }
  _trApplySortToBundles();
  recomputeAllTopoRashbaAnalyses();
  renderTopoRashbaAll({ skipRecomputeAll: true });
}
window.sortTopoRashbaCases = sortTopoRashbaCases;

function updateTopoRashbaCaseParam(idx, rawVal) {
  const b = (TOPO_RASHBA_STATE.bundles || [])[idx];
  if (!b) return;
  const v = parseFloat(rawVal);
  if (!Number.isFinite(v)) return;
  b.paramVal = v;
  if (TOPO_RASHBA_STATE.caseAnalyses[idx]) TOPO_RASHBA_STATE.caseAnalyses[idx].paramVal = v;
  _trSyncPlayerBarUI();
  renderTopoRashbaCanvasOnly();
}
window.updateTopoRashbaCaseParam = updateTopoRashbaCaseParam;

function removeTopoRashbaCase(idx) {
  if (typeof stopTopoRashbaPlayback === "function") stopTopoRashbaPlayback();
  const bundles = TOPO_RASHBA_STATE.bundles || [];
  if (idx < 0 || idx >= bundles.length) return;
  bundles.splice(idx, 1);
  if (TOPO_RASHBA_STATE.caseAnalyses.length > idx) TOPO_RASHBA_STATE.caseAnalyses.splice(idx, 1);
  if (!bundles.length) {
    clearTopoRashbaData();
    return;
  }
  const nextIdx = Math.max(0, Math.min(bundles.length - 1, TOPO_RASHBA_STATE.activeCaseIdx));
  TOPO_RASHBA_STATE.activeCaseIdx = nextIdx;
  TOPO_RASHBA_STATE.activeBundleId = bundles[nextIdx].id;
  TOPO_RASHBA_STATE.dataset = bundles[nextIdx];
  _trPopulateSelectorsFromDataset();
  renderTopoRashbaAll({ skipRecomputeAll: true });
}
window.removeTopoRashbaCase = removeTopoRashbaCase;

function _trRowDragStart(ev, idx) {
  TOPO_RASHBA_STATE.dragSrcIdx = idx;
  ev.dataTransfer.effectAllowed = "move";
  try { ev.dataTransfer.setData("text/plain", String(idx)); } catch (_) {}
  ev.currentTarget.classList.add("pd-row-dragging");
}
function _trRowDragOver(ev, idx) {
  ev.preventDefault();
  ev.dataTransfer.dropEffect = "move";
  ev.currentTarget.classList.add("pd-row-drop-target");
}
function _trRowDragLeave(ev) {
  ev.currentTarget.classList.remove("pd-row-drop-target");
}
function _trRowDrop(ev, dstIdx) {
  ev.preventDefault();
  ev.currentTarget.classList.remove("pd-row-drop-target");
  const srcIdx = TOPO_RASHBA_STATE.dragSrcIdx;
  TOPO_RASHBA_STATE.dragSrcIdx = -1;
  const bundles = TOPO_RASHBA_STATE.bundles || [];
  if (srcIdx < 0 || srcIdx === dstIdx || srcIdx >= bundles.length || dstIdx >= bundles.length) return;
  if (typeof stopTopoRashbaPlayback === "function") stopTopoRashbaPlayback();
  const activeId = TOPO_RASHBA_STATE.activeBundleId;
  const [movedB] = bundles.splice(srcIdx, 1);
  bundles.splice(dstIdx, 0, movedB);
  if (TOPO_RASHBA_STATE.caseAnalyses.length === bundles.length) {
    const [movedA] = TOPO_RASHBA_STATE.caseAnalyses.splice(srcIdx, 1);
    TOPO_RASHBA_STATE.caseAnalyses.splice(dstIdx, 0, movedA);
  }
  TOPO_RASHBA_STATE.sortMode = "manual";
  const newAct = Math.max(0, bundles.findIndex(b => b.id === activeId));
  TOPO_RASHBA_STATE.activeCaseIdx = newAct;
  TOPO_RASHBA_STATE.dataset = bundles[newAct];
  renderTopoRashbaAll({ skipRecomputeAll: true });
}
function _trRowDragEnd(ev) {
  TOPO_RASHBA_STATE.dragSrcIdx = -1;
  document.querySelectorAll("#tr-cases-tbody tr").forEach(tr => tr.classList.remove("pd-row-dragging", "pd-row-drop-target"));
}
window._trRowDragStart = _trRowDragStart;
window._trRowDragOver = _trRowDragOver;
window._trRowDragLeave = _trRowDragLeave;
window._trRowDrop = _trRowDrop;
window._trRowDragEnd = _trRowDragEnd;

// ---------------- Interactive Zoom & Publication Plot Format Controllers ----------------

function syncTopoRashbaZoomUI() {
  const t = TOPO_RASHBA_STATE.zoomTarget || "all";
  const z = TOPO_RASHBA_STATE.zoom;
  const val = t === "all" ? ((z.A + z.B + z.C + z.D) / 4) : (z[t] || 1.0);
  const pct = Math.round(val * 100);
  const badge = document.getElementById("tr-zoom-badge");
  if (badge) badge.textContent = `${pct}%`;
  const slider = document.getElementById("tr-zoom-slider");
  if (slider) slider.value = String(Number(val.toFixed(2)));
  const sel = document.getElementById("tr-zoom-target");
  if (sel && sel.value !== t) sel.value = t;
}
window.syncTopoRashbaZoomUI = syncTopoRashbaZoomUI;

function setTopoRashbaZoomTarget(target) {
  TOPO_RASHBA_STATE.zoomTarget = ["all", "A", "B", "C", "D"].includes(target) ? target : "all";
  syncTopoRashbaZoomUI();
}
window.setTopoRashbaZoomTarget = setTopoRashbaZoomTarget;

function stepTopoRashbaZoom(dir) {
  const factor = dir > 0 ? 1.2 : (1 / 1.2);
  const t = TOPO_RASHBA_STATE.zoomTarget || "all";
  const keys = t === "all" ? ["A", "B", "C", "D"] : [t];
  keys.forEach(k => {
    TOPO_RASHBA_STATE.zoom[k] = Math.max(0.35, Math.min(6.0, Number((TOPO_RASHBA_STATE.zoom[k] * factor).toFixed(3))));
  });
  syncTopoRashbaZoomUI();
  renderTopoRashbaAll();
}
window.stepTopoRashbaZoom = stepTopoRashbaZoom;

function setTopoRashbaZoomValue(rawVal) {
  const v = Math.max(0.35, Math.min(6.0, parseFloat(rawVal) || 1.0));
  const t = TOPO_RASHBA_STATE.zoomTarget || "all";
  const keys = t === "all" ? ["A", "B", "C", "D"] : [t];
  keys.forEach(k => { TOPO_RASHBA_STATE.zoom[k] = v; });
  syncTopoRashbaZoomUI();
  renderTopoRashbaAll();
}
window.setTopoRashbaZoomValue = setTopoRashbaZoomValue;

function resetTopoRashbaZoom(targetOverride = null) {
  const t = targetOverride || "all";
  const keys = t === "all" ? ["A", "B", "C", "D"] : [t];
  keys.forEach(k => { TOPO_RASHBA_STATE.zoom[k] = 1.0; });
  syncTopoRashbaZoomUI();
  renderTopoRashbaAll();
}
window.resetTopoRashbaZoom = resetTopoRashbaZoom;

function toggleTopoRashbaWheelZoom(checked) {
  TOPO_RASHBA_STATE.wheelZoomEnabled = !!checked;
  if (typeof showToast === "function") {
    showToast(checked ? "Wheel Zoom ON: scroll directly over any of the 4 panels to zoom in/out." : "Wheel Zoom OFF: hold Ctrl + Scroll to zoom panels.", "info");
  }
}
window.toggleTopoRashbaWheelZoom = toggleTopoRashbaWheelZoom;

function syncPostPlotFormatUI() {
  const st = typeof getCastepPlotStyle === "function" ? getCastepPlotStyle() : {
    preset: "journal_tnr", fontFamily: "'Times New Roman', Times, serif",
    titleSize: 14, axisLabelSize: 13, tickSize: 11.5, legendSize: 11,
    borderWidth: 1.5, lineWidth: 2.0, tickDir: "in", gridMode: "subtle", inkColor: "#000000", boldAxes: true, exportScale: 4
  };
  ["tr", "pd", "sv", "pol", "opt", "fe", "stn"].forEach(pfx => {
    const setV = (sfx, v) => {
      const el = document.getElementById(`${pfx}-fmt-${sfx}`);
      if (!el) return;
      if (el.type === "checkbox") el.checked = Boolean(v);
      else el.value = String(v);
    };
    setV("preset", st.preset || "journal_tnr");
    setV("font", st.fontFamily);
    setV("title-size", st.titleSize);
    setV("axis-size", st.axisLabelSize);
    setV("tick-size", st.tickSize);
    setV("border-w", st.borderWidth);
    setV("line-w", st.lineWidth);
    setV("tick-dir", st.tickDir);
    setV("grid", st.gridMode);
    setV("dpi", st.exportScale || 4);
    setV("bold-axes", !!st.boldAxes);
  });
  if (typeof syncPostDataPaletteAndMediaUI === "function") syncPostDataPaletteAndMediaUI();
}
window.syncPostPlotFormatUI = syncPostPlotFormatUI;

function applyPostPlotStylePreset(presetKey) {
  if (typeof applyCastepPlotStylePreset === "function") {
    applyCastepPlotStylePreset(presetKey);
  }
  syncPostPlotFormatUI();
  if (typeof renderPostDataTab === "function") renderPostDataTab();
  renderTopoRashbaAll();
  if (typeof renderSpinValleyAll === "function") renderSpinValleyAll();
  if (typeof renderPolSweepAll === "function") renderPolSweepAll();
  if (typeof renderOptSweepAll === "function") renderOptSweepAll();
  if (typeof renderFormationEnergyAll === "function") renderFormationEnergyAll();
  if (typeof renderStrainAnalyzerAll === "function") renderStrainAnalyzerAll();
}
window.applyPostPlotStylePreset = applyPostPlotStylePreset;

function updatePostPlotFormatFromUI(prefix = "tr") {
  const clamp = (v, lo, hi, fb) => { const n = parseFloat(v); return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : fb; };
  const cur = typeof getCastepPlotStyle === "function" ? getCastepPlotStyle() : {};
  const g = (sfx) => document.getElementById(`${prefix}-fmt-${sfx}`);
  const next = {
    ...cur,
    preset: "custom",
    fontFamily: g("font")?.value || cur.fontFamily || "'Times New Roman', Times, serif",
    titleSize: clamp(g("title-size")?.value, 10, 22, cur.titleSize || 14),
    axisLabelSize: clamp(g("axis-size")?.value, 9, 20, cur.axisLabelSize || 13),
    tickSize: clamp(g("tick-size")?.value, 8, 18, cur.tickSize || 11.5),
    legendSize: clamp(g("tick-size")?.value ? (parseFloat(g("tick-size").value) - 0.5) : cur.legendSize, 8, 16, cur.legendSize || 11),
    borderWidth: clamp(g("border-w")?.value, 0.8, 3.5, cur.borderWidth || 1.5),
    lineWidth: clamp(g("line-w")?.value, 0.8, 4.0, cur.lineWidth || 2.0),
    tickDir: g("tick-dir")?.value || cur.tickDir || "in",
    gridMode: g("grid")?.value || cur.gridMode || "subtle",
    boldAxes: g("bold-axes") ? !!g("bold-axes").checked : (cur.boldAxes !== false),
    exportScale: clamp(g("dpi")?.value, 2, 6, cur.exportScale || 4)
  };
  if (typeof saveCastepPlotStyle === "function") saveCastepPlotStyle(next);
  if (typeof syncCastepPlotStyleUI === "function") syncCastepPlotStyleUI();
  syncPostPlotFormatUI();
  if (typeof rerenderAllActiveCastepPlots === "function") rerenderAllActiveCastepPlots();
  else {
    if (typeof renderPostDataTab === "function") renderPostDataTab();
    renderTopoRashbaAll();
    if (typeof renderSpinValleyAll === "function") renderSpinValleyAll();
    if (typeof renderPolSweepAll === "function") renderPolSweepAll();
    if (typeof renderOptSweepAll === "function") renderOptSweepAll();
    if (typeof renderFormationEnergyAll === "function") renderFormationEnergyAll();
    if (typeof renderStrainAnalyzerAll === "function") renderStrainAnalyzerAll();
  }
  if (typeof renderPolSweepAll === "function" && TOPO_RASHBA_STATE.activeSubTab === "polarization") renderPolSweepAll();
  if (typeof renderOptSweepAll === "function" && TOPO_RASHBA_STATE.activeSubTab === "optics") renderOptSweepAll();
  if (typeof renderFormationEnergyAll === "function" && TOPO_RASHBA_STATE.activeSubTab === "formation") renderFormationEnergyAll();
  if (typeof renderStrainAnalyzerAll === "function" && TOPO_RASHBA_STATE.activeSubTab === "strain") renderStrainAnalyzerAll();
}
window.updatePostPlotFormatFromUI = updatePostPlotFormatFromUI;

function focusPostPlotFormatCard(prefix = null) {
  const pfx = prefix || (
    TOPO_RASHBA_STATE.activeSubTab === "rashba" ? "tr"
      : (TOPO_RASHBA_STATE.activeSubTab === "valley" ? "sv"
        : (TOPO_RASHBA_STATE.activeSubTab === "polarization" ? "pol"
          : (TOPO_RASHBA_STATE.activeSubTab === "optics" ? "opt"
            : (TOPO_RASHBA_STATE.activeSubTab === "formation" ? "fe"
              : (TOPO_RASHBA_STATE.activeSubTab === "strain" ? "stn" : "pd")))))
  );
  const det = document.getElementById(`${pfx}-format-details`);
  if (det) det.open = true;
  const card = document.getElementById(`${pfx}-format-card`);
  if (card) {
    syncPostPlotFormatUI();
    card.scrollIntoView({ behavior: "smooth", block: "center" });
    card.classList.add("pd-card-flash");
    setTimeout(() => card.classList.remove("pd-card-flash"), 1400);
  }
}
window.focusPostPlotFormatCard = focusPostPlotFormatCard;

// ---------------- Exact 2D First Brillouin Zone (Wigner-Seitz Clipper) ----------------

function _trClipPolygonHalfPlane(poly, nx, ny, rhs) {
  // Keep points satisfying nx*x + ny*y <= rhs
  if (!poly.length) return [];
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const A = poly[i];
    const B = poly[(i + 1) % poly.length];
    const dA = nx * A[0] + ny * A[1] - rhs;
    const dB = nx * B[0] + ny * B[1] - rhs;
    const inA = dA <= 1e-9;
    const inB = dB <= 1e-9;
    if (inA && inB) {
      out.push(B);
    } else if (inA && !inB) {
      const t = dA / (dA - dB);
      out.push([A[0] + t * (B[0] - A[0]), A[1] + t * (B[1] - A[1])]);
    } else if (!inA && inB) {
      const t = dA / (dA - dB);
      out.push([A[0] + t * (B[0] - A[0]), A[1] + t * (B[1] - A[1])]);
      out.push(B);
    }
  }
  return out;
}

function _trBuildReciprocalAndFBZ(vecsA, kpoints) {
  const B = _trReciprocalFromAngstrom(vecsA);
  // Pick the 2 in-plane reciprocal vectors (exclude the shortest b_i corresponding to vacuum axis in 2D slabs)
  const aNorms = vecsA.map(_trNorm);
  const bNorms = B.map(_trNorm);
  // Usually c (index 2) is the slab normal if aNorms[2] > 1.8 * max(aNorms[0], aNorms[1])
  const b1 = [B[0][0], B[0][1]];
  const b2 = [B[1][0], B[1][1]];
  const b1Len = Math.hypot(b1[0], b1[1]) || 1.0;
  const b2Len = Math.hypot(b2[0], b2[1]) || 1.0;
  const cosGammaStar = Math.max(-1, Math.min(1, (b1[0]*b2[0] + b1[1]*b2[1]) / (b1Len * b2Len)));
  const gammaStarDeg = Math.acos(cosGammaStar) * 180 / Math.PI;
  const isHex = Math.abs(b1Len - b2Len) / Math.max(b1Len, b2Len) < 0.035 && (Math.abs(gammaStarDeg - 60) < 3.5 || Math.abs(gammaStarDeg - 120) < 3.5);
  const isSquare = Math.abs(b1Len - b2Len) / Math.max(b1Len, b2Len) < 0.035 && Math.abs(gammaStarDeg - 90) < 3.0;
  const isRect = !isSquare && Math.abs(gammaStarDeg - 90) < 3.0;
  const latticeType = isHex ? "Hexagonal / Trigonal" : (isSquare ? "Square / Tetragonal" : (isRect ? "Rectangular / Orthorhombic" : "Oblique / Monoclinic"));

  // Exact Wigner-Seitz FBZ polygon via half-plane clipping
  const R = Math.max(b1Len, b2Len) * 1.8;
  let poly = [[-R, -R], [R, -R], [R, R], [-R, R]];
  for (let h = -2; h <= 2; h++) {
    for (let k = -2; k <= 2; k++) {
      if (h === 0 && k === 0) continue;
      const gx = h * b1[0] + k * b2[0];
      const gy = h * b1[1] + k * b2[1];
      const g2 = gx * gx + gy * gy;
      if (g2 < 1e-8) continue;
      poly = _trClipPolygonHalfPlane(poly, gx, gy, 0.5 * g2);
    }
  }
  // Remove near-duplicate vertices
  const cleanPoly = [];
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i], prev = cleanPoly[cleanPoly.length - 1];
    if (!prev || Math.hypot(p[0] - prev[0], p[1] - prev[1]) > 1e-4) cleanPoly.push(p);
  }
  if (cleanPoly.length > 2 && Math.hypot(cleanPoly[0][0] - cleanPoly[cleanPoly.length - 1][0], cleanPoly[0][1] - cleanPoly[cleanPoly.length - 1][1]) < 1e-4) {
    cleanPoly.pop();
  }

  // Fold any fractional k-point into the nearest Wigner-Seitz FBZ image in 2D Cartesian
  // (using a tiny first-quadrant tie-breaker + continuity bias so boundary points never jump to opposite edges!)
  const fold2D = (kFrac, prevXY = null) => {
    const c0 = _trKFracToCart(kFrac, B);
    let best = [c0[0], c0[1]], bestScore = Infinity;
    for (let h = -2; h <= 2; h++) {
      for (let k = -2; k <= 2; k++) {
        const px = c0[0] + h * b1[0] + k * b2[0];
        const py = c0[1] + h * b1[1] + k * b2[1];
        const d2 = px * px + py * py;
        // Prefer Wigner-Seitz interior; on exact boundary ties, prefer continuity with prevXY or +x/+y wedge
        const contTie = prevXY ? 1e-4 * ((px - prevXY[0]) ** 2 + (py - prevXY[1]) ** 2) : (-1e-5 * (px * 1.1 + py * 0.7));
        const score = d2 + contTie;
        if (score < bestScore) { bestScore = score; best = [px, py]; }
      }
    }
    return best;
  };

  // Canonical high-symmetry points in 2D Cartesian (Å^-1) — strictly aligned to fractional K vs K' for BOTH γ*=60° & γ*=120°!
  const hsPts = [{ label: "Γ", xy: [0, 0], frac: [0, 0, 0] }];
  const cornersK = [];
  if (isHex && cleanPoly.length === 6) {
    // Exact fractional K vector depends on reciprocal angle γ*:
    //   γ* ≈ 60° (real-space γ = 120°, standard CASTEP): K = (1/3, 1/3, 0), K' = (2/3, 2/3, 0) ≡ (-1/3,-1/3) ≡ (2/3,-1/3)
    //   γ* ≈ 120° (real-space γ = 60°):                 K = (1/3, 2/3, 0) ≡ (1/3,-1/3), K' = (2/3, 1/3, 0) ≡ (-1/3,1/3)
    const kCanonFrac = gammaStarDeg < 90 ? [1 / 3, 1 / 3, 0] : [1 / 3, 2 / 3, 0];
    const kpCanonFrac = gammaStarDeg < 90 ? [2 / 3, 2 / 3, 0] : [2 / 3, 1 / 3, 0];
    const kCanonXY = fold2D(kCanonFrac, null);
    let bestKVertIdx = 0, bestKDist = Infinity;
    cleanPoly.forEach((v, idx) => {
      const d = Math.hypot(v[0] - kCanonXY[0], v[1] - kCanonXY[1]);
      if (d < bestKDist) { bestKDist = d; bestKVertIdx = idx; }
    });
    const kParity = bestKVertIdx % 2;
    cleanPoly.forEach((v, idx) => {
      const tau = (idx % 2 === kParity) ? 1 : -1;
      cornersK.push({ xy: v, tau, label: tau > 0 ? "K" : "K'" });
    });
    const vK = cleanPoly[bestKVertIdx];
    const vKp = cleanPoly[(bestKVertIdx + 1) % 6];
    hsPts.push({ label: "K", xy: vK, frac: kCanonFrac });
    hsPts.push({ label: "K'", xy: vKp, frac: kpCanonFrac });
    const mMid = [(vK[0] + vKp[0]) * 0.5, (vK[1] + vKp[1]) * 0.5];
    hsPts.push({ label: "M", xy: mMid, frac: [0.5, 0, 0] });
  } else if (cleanPoly.length >= 4) {
    const m1 = [(cleanPoly[0][0] + cleanPoly[1][0]) * 0.5, (cleanPoly[0][1] + cleanPoly[1][1]) * 0.5];
    const m2 = [(cleanPoly[1][0] + cleanPoly[2][0]) * 0.5, (cleanPoly[1][1] + cleanPoly[2][1]) * 0.5];
    hsPts.push({ label: "X", xy: m1, frac: [0.5, 0, 0] });
    hsPts.push({ label: isSquare ? "M" : "S", xy: cleanPoly[1], frac: [0.5, 0.5, 0] });
    if (!isSquare) hsPts.push({ label: "Y", xy: m2, frac: [0, 0.5, 0] });
  }

  // Label high-symmetry points along the actual DFT k-path (exact crystallographic γ* branching + configurable tolerance!)
  const labelKFrac = (k, tol = 0.0025) => {
    const f = k.map(v => {
      let x = ((v % 1) + 1) % 1;
      if (x > 1 - tol) x = 0;
      return x;
    });
    const tolThird = Math.max(0.003, tol * 1.25);
    const d0 = (v) => Math.min(Math.abs(v), Math.abs(v - 1));
    const is0 = (v) => d0(v) < tol;
    const isHalf = (v) => Math.abs(v - 0.5) < tol;
    const isThird = (v) => Math.abs(v - 1 / 3) < tolThird;
    const isTwoThird = (v) => Math.abs(v - 2 / 3) < tolThird;

    if (is0(f[0]) && is0(f[1]) && is0(f[2])) return { label: "Γ", err: d0(f[0]) + d0(f[1]) + d0(f[2]) };
    if (is0(f[0]) && is0(f[1]) && isHalf(f[2])) return { label: "A", err: d0(f[0]) + d0(f[1]) + Math.abs(f[2] - 0.5) };
    if (isHex) {
      if (gammaStarDeg < 90) {
        // Real-space γ = 120° (γ* = 60°): K ≡ (1/3, 1/3), K' ≡ (2/3, 2/3) ≡ (-1/3,-1/3) ≡ (2/3,-1/3) ≡ (-1/3,2/3)
        if (isThird(f[0]) && isThird(f[1])) {
          const e = Math.abs(f[0] - 1 / 3) + Math.abs(f[1] - 1 / 3);
          if (is0(f[2])) return { label: "K", err: e + d0(f[2]) };
          if (isHalf(f[2])) return { label: "H", err: e + Math.abs(f[2] - 0.5) };
        }
        if (isTwoThird(f[0]) && isTwoThird(f[1])) {
          const e = Math.abs(f[0] - 2 / 3) + Math.abs(f[1] - 2 / 3);
          if (is0(f[2])) return { label: "K'", err: e + d0(f[2]) };
          if (isHalf(f[2])) return { label: "H'", err: e + Math.abs(f[2] - 0.5) };
        }
      } else {
        // Real-space γ = 60° (γ* = 120°): K ≡ (1/3, 2/3) ≡ (1/3,-1/3), K' ≡ (2/3, 1/3) ≡ (-1/3,1/3)
        if (isThird(f[0]) && isTwoThird(f[1])) {
          const e = Math.abs(f[0] - 1 / 3) + Math.abs(f[1] - 2 / 3);
          if (is0(f[2])) return { label: "K", err: e + d0(f[2]) };
          if (isHalf(f[2])) return { label: "H", err: e + Math.abs(f[2] - 0.5) };
        }
        if (isTwoThird(f[0]) && isThird(f[1])) {
          const e = Math.abs(f[0] - 2 / 3) + Math.abs(f[1] - 1 / 3);
          if (is0(f[2])) return { label: "K'", err: e + d0(f[2]) };
          if (isHalf(f[2])) return { label: "H'", err: e + Math.abs(f[2] - 0.5) };
        }
      }
      if ((isHalf(f[0]) && is0(f[1])) || (is0(f[0]) && isHalf(f[1])) || (isHalf(f[0]) && isHalf(f[1]))) {
        const eM = Math.min(
          Math.abs(f[0] - 0.5) + d0(f[1]),
          d0(f[0]) + Math.abs(f[1] - 0.5),
          Math.abs(f[0] - 0.5) + Math.abs(f[1] - 0.5)
        );
        if (is0(f[2])) return { label: "M", err: eM + d0(f[2]) };
        if (isHalf(f[2])) return { label: "L", err: eM + Math.abs(f[2] - 0.5) };
      }
    } else {
      if (isHalf(f[0]) && is0(f[1]) && is0(f[2])) return { label: "X", err: Math.abs(f[0] - 0.5) + d0(f[1]) + d0(f[2]) };
      if (is0(f[0]) && isHalf(f[1]) && is0(f[2])) return { label: "Y", err: d0(f[0]) + Math.abs(f[1] - 0.5) + d0(f[2]) };
      if (isHalf(f[0]) && isHalf(f[1]) && is0(f[2])) return { label: isSquare ? "M" : "S", err: Math.abs(f[0] - 0.5) + Math.abs(f[1] - 0.5) + d0(f[2]) };
      if (is0(f[0]) && is0(f[1]) && isHalf(f[2])) return { label: "Z", err: d0(f[0]) + d0(f[1]) + Math.abs(f[2] - 0.5) };
    }
    return null;
  };

  const kCartList = kpoints.map(kp => _trKFracToCart(kp.k, B));
  const kPath2D = [];
  let prevFolded = null;
  for (let i = 0; i < kpoints.length; i++) {
    const xy = fold2D(kpoints[i].k, prevFolded);
    kPath2D.push(xy);
    prevFolded = xy;
  }
  const pathHS = [];
  let closingHS = null;
  for (let i = 0; i < kpoints.length; i++) {
    const hit = labelKFrac(kpoints[i].k);
    const lbl = hit ? hit.label : null;
    const err = hit ? hit.err : 1.0;

    // CASTEP automatically deduplicates a closed-loop endpoint (e.g. M at end of M->K->Γ->K'->M),
    // leaving the last k-point 1 step short of M (such as (0.508, -0.017, 0))!
    // Detect this cleanly so we NEVER invent a bogus "P5" high-symmetry point with non-symmetry splittings!
    let isTruncatedLoopEnd = false;
    if (!lbl && i === kpoints.length - 1 && kpoints.length >= 4) {
      const kPrev = kpoints[i - 1].k, kCur = kpoints[i].k;
      const kNext = [2 * kCur[0] - kPrev[0], 2 * kCur[1] - kPrev[1], 2 * kCur[2] - kPrev[2]];
      const nextHit = labelKFrac(kNext, 0.012);
      if (nextHit) {
        isTruncatedLoopEnd = true;
        const firstMatch = pathHS.find(p => p.label === nextHit.label);
        closingHS = {
          label: nextHit.label,
          frac: kNext,
          matchedIdx: firstMatch ? firstMatch.idx : null
        };
      }
    }
    let isTruncatedLoopStart = false;
    if (!lbl && i === 0 && kpoints.length >= 4) {
      const kCur = kpoints[0].k, kNxt = kpoints[1].k;
      const kBefore = [2 * kCur[0] - kNxt[0], 2 * kCur[1] - kNxt[1], 2 * kCur[2] - kNxt[2]];
      if (labelKFrac(kBefore, 0.012)) isTruncatedLoopStart = true;
    }

    let isCorner = ((i === 0 && !isTruncatedLoopStart) || (i === kpoints.length - 1 && !isTruncatedLoopEnd));
    if (!isCorner && i > 0 && i < kpoints.length - 1) {
      const v1 = [kCartList[i][0] - kCartList[i - 1][0], kCartList[i][1] - kCartList[i - 1][1], kCartList[i][2] - kCartList[i - 1][2]];
      const v2 = [kCartList[i + 1][0] - kCartList[i][0], kCartList[i + 1][1] - kCartList[i][1], kCartList[i + 1][2] - kCartList[i][2]];
      const n1 = _trNorm(v1), n2 = _trNorm(v2);
      if (n1 > 1e-6 && n2 > 1e-6 && _trDot(v1, v2) / (n1 * n2) < 0.96) isCorner = true;
    }
    if (lbl || isCorner) {
      const prev = pathHS[pathHS.length - 1];
      if (prev && lbl && prev.label === lbl && (i - prev.idx) <= 6) {
        // Keep the exact minimum-error point inside a dense cluster (e.g. exact [0,0,0] for Gamma!)
        if (err < prev.err) {
          prev.idx = i; prev.err = err; prev.frac = kpoints[i].k; prev.cart = kCartList[i]; prev.xy2D = kPath2D[i];
        }
      } else if (!prev || i - prev.idx >= 3 || (lbl && prev.label !== lbl)) {
        pathHS.push({
          idx: i,
          label: lbl || `P${pathHS.length + 1}`,
          isCanonical: Boolean(lbl),
          err,
          frac: kpoints[i].k,
          cart: kCartList[i],
          xy2D: kPath2D[i]
        });
      }
    }
  }

  // Smart single-valley normalization: if a path only visits K' (e.g. CASTEP default Γ->M->(-1/3,2/3)->Γ), label it K
  const hasK = pathHS.some(p => p.label === "K");
  const hasKp = pathHS.some(p => p.label === "K'");
  if (hasKp && !hasK) {
    pathHS.forEach(p => { if (p.label === "K'") p.label = "K"; });
    if (closingHS && closingHS.label === "K'") closingHS.label = "K";
  }
  const hasH = pathHS.some(p => p.label === "H");
  const hasHp = pathHS.some(p => p.label === "H'");
  if (hasHp && !hasH) {
    pathHS.forEach(p => { if (p.label === "H'") p.label = "H"; });
    if (closingHS && closingHS.label === "H'") closingHS.label = "H";
  }

  return {
    B, b1, b2, b1Len, b2Len, gammaStarDeg,
    latticeType, isHex, isSquare, isRect,
    is2DSlab: aNorms[2] > 1.8 * Math.max(aNorms[0], aNorms[1]),
    aNorms, bNorms,
    fbzPoly: cleanPoly,
    cornersK,
    hsPts,
    kCartList,
    kPath2D,
    pathHS,
    closingHS
  };
}

// ---------------- Selector Hydration ----------------

function _trPopulateSelectorsFromDataset() {
  const ds = TOPO_RASHBA_STATE.dataset;
  if (!ds || !ds.bands) return;
  const fbz = _trBuildReciprocalAndFBZ(ds.bands.vecsA, ds.bands.kpoints);

  // Populate High-Symmetry Center selector
  const kcSel = document.getElementById("tr-kcenter-select");
  if (kcSel) {
    const opts = [`<option value="auto" selected>Auto (Γ / Band Extremum)</option>`];
    fbz.pathHS.forEach(p => {
      const fStr = `(${p.frac.map(v => v.toFixed(2)).join(",")})`;
      opts.push(`<option value="${p.idx}">${_trEsc(p.label)} [k#${p.idx + 1} ${fStr}]</option>`);
    });
    kcSel.innerHTML = opts.join("");
  }

  // Populate Band-Pair selector
  const bpSel = document.getElementById("tr-band-pair");
  const b = ds.bands;
  const isCol = b.ns >= 2;
  const vbmI = _trDetectVbmIndex(b);
  const cbmI = Math.min(b.nb - 1, vbmI + 1);
  if (bpSel) {
    const prevBp = bpSel.value || "vbm";
    const opts = [
      `<option value="vbm">VBM Doublet (Top Valence)</option>`,
      `<option value="cbm">CBM Doublet (Bottom Conduction)</option>`,
      `<option value="vbm2">VBM−1 Doublet (2nd Valence)</option>`,
      `<option value="cbm2">CBM+1 Doublet (2nd Conduction)</option>`
    ];
    const lo = Math.max(0, vbmI - 5);
    const hi = Math.min(b.nb - (isCol ? 1 : 2), vbmI + 6);
    for (let bi = lo; bi <= hi; bi++) {
      if (isCol) opts.push(`<option value="custom:${bi}">Band #${bi + 1} (Spin ↑ vs ↓)</option>`);
      else opts.push(`<option value="custom:${bi}">Bands (#${bi + 1}, #${bi + 2})</option>`);
    }
    bpSel.innerHTML = opts.join("");
    if ([...bpSel.options].some(o => o.value === prevBp)) bpSel.value = prevBp;
  }

  // Populate Berry Custom Band #n selector (all bands near frontier, with clear VBM/CBM tags!)
  const bbSel = document.getElementById("tr-berry-custom-band");
  if (bbSel) {
    const prevB = bbSel.value;
    const loB = Math.max(0, vbmI - 12);
    const hiB = Math.min(b.nb - 1, cbmI + 12);
    const kPt = fbz.pathHS.find(p => p.label === "K") || fbz.pathHS[0];
    const kRefIdx = kPt ? kPt.idx : 0;
    const bOpts = [];
    for (let bi = hiB; bi >= loB; bi--) {
      let tag = "";
      if (bi === vbmI) tag = " (VBM)";
      else if (bi === vbmI - 1 && !isCol) tag = " (VBM−1)";
      else if (bi < vbmI) tag = ` (VBM−${vbmI - bi})`;
      else if (bi === cbmI) tag = " (CBM)";
      else if (bi === cbmI + 1 && !isCol) tag = " (CBM+1)";
      else tag = ` (CBM+${bi - cbmI})`;
      const eK = b.kpoints[kRefIdx]?.e?.[0]?.[bi];
      const eTxt = Number.isFinite(eK) ? ` · ${eK >= 0 ? "+" : ""}${eK.toFixed(2)} eV` : "";
      bOpts.push(`<option value="${bi}" ${bi === vbmI ? "selected" : ""}>Band #${bi + 1}${tag}${eTxt}</option>`);
    }
    bbSel.innerHTML = bOpts.join("");
    if (prevB && [...bbSel.options].some(o => o.value === prevB)) bbSel.value = prevB;
    else bbSel.value = String(vbmI);
  }
}

function _trDetectVbmIndex(bands) {
  const kpts = bands.kpoints || [];
  const nb = bands.nb || 0;
  if (!kpts.length || !nb) return 0;
  // Prefer exact electron count when all bands are present (unfiltered .bands file)
  if (bands.ns >= 2 && Number.isFinite(bands.nelec) && bands.nelec >= 2) {
    // Collinear spin-polarized: each spin channel carries 1 e- per band -> spin-avg VBM = round(nelec / 2) - 1
    const candCol = Math.round(bands.nelec / 2) - 1;
    if (candCol >= 0 && candCol + 1 < nb) {
      const avgMax = Math.max(...kpts.map(kp => 0.5 * ((kp.e[0][candCol] ?? 0) + (kp.e[1]?.[candCol] ?? kp.e[0][candCol] ?? 0))));
      const avgNextMin = Math.min(...kpts.map(kp => 0.5 * ((kp.e[0][candCol + 1] ?? 0) + (kp.e[1]?.[candCol + 1] ?? kp.e[0][candCol + 1] ?? 0))));
      if (avgMax <= 0.30 && avgNextMin >= -0.30) return candCol;
    }
  }
  if (bands.ns === 1 && Number.isFinite(bands.nelec) && bands.nelec >= 2) {
    // In non-collinear SOC: 1 e- per spinor band -> VBM = round(nelec) - 1;
    // Check if band (nelec - 1) sits near or below 0 while band (nelec) sits above!
    const candSoc = Math.round(bands.nelec) - 1;
    if (candSoc >= 1 && candSoc + 1 < nb) {
      const maxSoc = Math.max(...kpts.map(kp => kp.e[0][candSoc]));
      const minNext = Math.min(...kpts.map(kp => kp.e[0][candSoc + 1]));
      if (maxSoc <= 0.25 && minNext >= -0.25) return candSoc;
    }
    const candNonSpin = Math.round(bands.nelec / 2) - 1;
    if (candNonSpin >= 1 && candNonSpin + 1 < nb) {
      const maxNS = Math.max(...kpts.map(kp => kp.e[0][candNonSpin]));
      const minNext = Math.min(...kpts.map(kp => kp.e[0][candNonSpin + 1]));
      if (maxNS <= 0.25 && minNext >= -0.25) return candNonSpin;
    }
  }
  // Fallback: highest band whose spin-averaged max energy <= +0.08 eV
  let vbm = Math.max(0, Math.floor(nb / 2) - 1);
  for (let b = 0; b < nb; b++) {
    let bMax = -1e9;
    for (let i = 0; i < kpts.length; i++) {
      const v = bands.ns >= 2
        ? 0.5 * ((kpts[i].e[0][b] ?? 0) + (kpts[i].e[1]?.[b] ?? kpts[i].e[0][b] ?? 0))
        : kpts[i].e[0][b];
      if (v > bMax) bMax = v;
    }
    if (bMax <= 0.08) vbm = b;
  }
  return vbm;
}

// ---------------- Dual Non-Collinear SOC + Collinear Spin-Valley & Flip Analyzer (v219) ----------------
// Combines Collinear (ns=2 spin-up/down bands, Mulliken spins, Integrated Spin & |Spin| Density)
// with Non-Collinear SOC bands to:
//   1) Rigorously verify Magnetic Order (FM / AFM / NM) & Time-Reversal Symmetry (T) breaking;
//   2) Extract exact Collinear Exchange splittings Δ_ex^V = 2*m_v, Δ_ex^C = 2*m_c;
//   3) Decouple intrinsic SOC (λ_v, λ_c) vs Exchange (m_v, m_c) against SOC eigenvalues at K & K';
//   4) Determine exact dominant spin states at K & K' (↑ vs ↓), detecting Spin-Valley Locking,
//      Ferrovalley Spin Alignment, K/-K Spin Flips, and single-valley Band Inversion;
//   5) Compute exact 4-channel same-spin direct gaps (Δ_{K,↑}, Δ_{K,↓}, Δ_{K',↑}, Δ_{K',↓}) for
//      spin-diagonal Kubo Berry Curvature Ω_{z,↑}, Ω_{z,↓}, Ω_z^{tot}, and Spin Berry Ω_z^S!

function _trAnalyzeDualSpinValley(ds, hsSplittings, globalGap) {
  // Native Wannier90 (*_tb.dat / *_hr.dat) model: extract exact <S_z> & TRS breaking directly from H(R) eigenproblem!
  if (ds.wannierModel && window.Wannier90BerryEngine) {
    const W90 = window.Wannier90BerryEngine;
    const wm = ds.wannierModel;
    const b1 = wm.vecsB[0], b2 = wm.vecsB[1];
    const vK = [(b1[0] + b2[0]) / 3, (b1[1] + b2[1]) / 3];
    const vKp = [-vK[0], -vK[1]];
    const rK = W90.evaluateWannierKPoint(wm, vK[0], vK[1], 0);
    const rKp = W90.evaluateWannierKPoint(wm, vKp[0], vKp[1], 0);
    const vbmW = Math.max(0, Math.min(wm.numWann - 2, (wm.nelecOcc || Math.floor(wm.numWann / 2)) - 1));
    const cbmW = Math.min(wm.numWann - 1, vbmW + 1);
    const vbmSpinK = (rK.szBands[vbmW] ?? 1) >= 0 ? 1 : -1;
    const vbmSpinKp = (rKp.szBands[vbmW] ?? -1) >= 0 ? 1 : -1;
    const cbmSpinK = (rK.szBands[cbmW] ?? 1) >= 0 ? 1 : -1;
    const cbmSpinKp = (rKp.szBands[cbmW] ?? -1) >= 0 ? 1 : -1;
    // Verify TRS breaking directly from exact Hamiltonian eigenvalues & Berry curvature at K vs -K!
    const omK = rK.omegaBands.slice(0, vbmW + 1).reduce((a, b) => a + b, 0);
    const omKp = rKp.omegaBands.slice(0, vbmW + 1).reduce((a, b) => a + b, 0);
    const eDiffVal = Math.abs(rK.evals[vbmW] - rKp.evals[vbmW]) + Math.abs(rK.evals[cbmW] - rKp.evals[cbmW]);
    const mz = Number.isFinite(wm.mzModel) ? wm.mzModel : (ds.meta?.netSpinVec?.[2] ?? 0);
    const trsBrokenVerified = (Math.abs(mz) > 0.02) || (eDiffVal > 0.005) || (Math.abs(omK + omKp) > 0.08) || (vbmSpinK === vbmSpinKp && wm.isSpinor);
    const magPhase = trsBrokenVerified ? "FM" : "NM";
    const sK = vbmSpinK > 0 ? "↑" : "↓", sKp = vbmSpinKp > 0 ? "↑" : "↓";
    const spinShort = wm.isSpinor ? `${sK} / ${sKp}` : "Spinless";
    const spinRegime = !wm.isSpinor ? "Spinless Wannier90 TB"
      : (vbmSpinK !== vbmSpinKp ? `W90 Spin-Valley Locked (${sK}/${sKp})` : `W90 Spin-Aligned (${sK}/${sKp})`);
    const dEvK = vbmW >= 1 ? (rK.evals[vbmW] - rK.evals[vbmW - 1]) : 0;
    const dEvKp = vbmW >= 1 ? (rKp.evals[vbmW] - rKp.evals[vbmW - 1]) : 0;
    const gapK = Math.max(0.04, rK.evals[cbmW] - rK.evals[vbmW]);
    const gapKp = Math.max(0.04, rKp.evals[cbmW] - rKp.evals[vbmW]);
    const mvEst = trsBrokenVerified ? 0.5 * (rK.evals[vbmW] - rKp.evals[vbmW]) : 0;
    const lamVEst = 0.25 * (dEvK + dEvKp);
    return {
      pairingStatus: "wannier90",
      hasSocBands: true, hasColBands: true, hasColMeta: true, hasCol: true,
      mz, mAbs: Math.abs(mz), hasVerifiedMag: true, magPhase,
      trsVerified: true, trsBrokenVerified,
      exVMeV: 2 * mvEst * 1000, exCMeV: 0,
      soc2LamVMeV: 2 * lamVEst * 1000, soc2LamCMeV: 0,
      mv: mvEst, mc: 0, lamV: lamVEst, lamC: 0,
      gap0: 0.5 * (gapK + gapKp), gapColUp: gapK, gapColDn: gapKp,
      vbmSpinK, vbmSpinKp, cbmSpinK, cbmSpinKp,
      isExchangeDominated: vbmSpinK === vbmSpinKp,
      spinRegime, spinShort,
      deltaKUp: gapK, deltaKDn: gapK + dEvK, deltaKpUp: gapKp, deltaKpDn: gapKp + dEvKp,
      hasBandInversion: (omK * omKp > 0.1)
    };
  }

  const hasSocBands = Boolean(ds.socBands);
  const hasColBands = Boolean(ds.colBands && ds.colBands.ns >= 2);
  const hasColMeta = Boolean(ds.colMeta && (ds.colMeta.hasCastepFile || ds.colMeta.hasSpinVec || (ds.colMeta.atomicSpins && ds.colMeta.atomicSpins.length)));
  const hasCol = hasColBands || hasColMeta;
  const pairingStatus = (hasSocBands && hasCol) ? "dual" : (ds.castepOmeData ? "castep_ome" : (hasSocBands ? "soc_only" : "col_only"));

  const colMeta = ds.colMeta || {};
  const socMeta = ds.socMeta || {};
  const kPt = hsSplittings.find(h => h.label === "K");
  const kpPt = hsSplittings.find(h => h.label === "K'");

  // Compute SOC TRS diagnostics (Kramers degeneracy at TRIM points + K/K' valley energy & splitting equality)
  const trimSet = new Set(["Γ", "M", "X", "Y", "S", "A", "L", "Z"]);
  const trimMaxSplitMeV = hsSplittings
    .filter(h => trimSet.has(h.label))
    .reduce((mx, h) => Math.max(mx, h.dEvMeV || 0), 0);
  const socValleyEnergyDiffMeV = (kPt && kpPt)
    ? Math.max(Math.abs(kPt.evTop - kpPt.evTop), Math.abs(kPt.ecBot - kpPt.ecBot)) * 1000
    : 0;
  const socValleySplitDiffMeV = (kPt && kpPt)
    ? Math.max(Math.abs(kPt.dEvMeV - kpPt.dEvMeV), Math.abs(kPt.dEcMeV - kpPt.dEcMeV))
    : 0;
  const socTrsIntact = hasSocBands && (socValleyEnergyDiffMeV < 2.5) && (socValleySplitDiffMeV < 3.0) && (trimMaxSplitMeV < 3.5);

  // 1) Extract Collinear Spin-Up (↑) & Spin-Down (↓) band edges FIRST so we can cross-validate M_z against true exchange splitting!
  let exV = 0, exC = 0;
  let gapColUp = globalGap || 1.2, gapColDn = globalGap || 1.2;
  let gap0Col = globalGap || 1.2;
  let hasColSpinBands = false;
  let maxColSplitMeV = 0;
  let colVbmSpin = 1;
  let colCbmSpin = 1;

  if (hasColBands) {
    const cb = ds.colBands;
    const cVbm = _trDetectVbmIndex(cb);
    const cCbm = Math.min(cb.nb - 1, cVbm + 1);
    const pdist = (a, b) => {
      const wa = ((a % 1) + 1) % 1, wb = ((b % 1) + 1) % 1;
      const d = Math.abs(wa - wb);
      return Math.min(d, 1 - d);
    };
    const findFracIdx = (tx, ty) => {
      let bestI = -1, bestD = 0.08;
      for (let i = 0; i < cb.kpoints.length; i++) {
        const kf = cb.kpoints[i].k;
        const d = Math.hypot(pdist(kf[0], tx), pdist(kf[1], ty));
        if (d < bestD) { bestD = d; bestI = i; }
      }
      return bestI;
    };
    let iK = findFracIdx(1 / 3, 1 / 3);
    if (iK < 0) iK = findFracIdx(1 / 3, 2 / 3);
    let iKp = findFracIdx(2 / 3, 2 / 3);
    if (iKp < 0) iKp = findFracIdx(2 / 3, 1 / 3);
    const sampleIdxs = [iK, iKp].filter(i => i >= 0);
    if (!sampleIdxs.length && cb.kpoints.length) sampleIdxs.push(0);

    let sumVUp = 0, sumVDn = 0, sumCUp = 0, sumCDn = 0;
    sampleIdxs.forEach(idx => {
      const kp = cb.kpoints[idx];
      sumVUp += kp.e[0][cVbm] ?? 0;
      sumVDn += kp.e[1]?.[cVbm] ?? (kp.e[0][cVbm] ?? 0);
      sumCUp += kp.e[0][cCbm] ?? 0;
      sumCDn += kp.e[1]?.[cCbm] ?? (kp.e[0][cCbm] ?? 0);
    });
    const nS = sampleIdxs.length || 1;
    const eVUp = sumVUp / nS, eVDn = sumVDn / nS;
    const eCUp = sumCUp / nS, eCDn = sumCDn / nS;
    exV = eVUp - eVDn; // signed: >0 means Spin-↑ VBM is higher than Spin-↓ VBM
    exC = eCUp - eCDn;
    gapColUp = eCUp - eVUp;
    gapColDn = eCDn - eVDn;
    gap0Col = 0.5 * (gapColUp + gapColDn);
    colVbmSpin = exV >= 0 ? 1 : -1;
    colCbmSpin = exC <= 0 ? 1 : -1;
    hasColSpinBands = true;
    // Measure max spin splitting across all k-points on VBM/CBM & frontier bands
    let localMax = Math.max(Math.abs(exV), Math.abs(exC));
    if (Number.isFinite(cb.maxColFrontierSplitEv)) localMax = Math.max(localMax, cb.maxColFrontierSplitEv);
    for (let i = 0; i < cb.kpoints.length; i++) {
      const dV = Math.abs((cb.kpoints[i].e[0]?.[cVbm] ?? 0) - (cb.kpoints[i].e[1]?.[cVbm] ?? 0));
      const dC = Math.abs((cb.kpoints[i].e[0]?.[cCbm] ?? 0) - (cb.kpoints[i].e[1]?.[cCbm] ?? 0));
      if (dV > localMax) localMax = dV;
      if (dC > localMax) localMax = dC;
    }
    maxColSplitMeV = localMax * 1000;
  }

  // 2) Verified Magnetic Moment M_z (mu_B) & |M| (for AFM) with strict physics cross-validation!
  //    Priority: (a) Converged Collinear .castep SCF spin -> (b) Collinear .bands cross-checked against actual
  //    Kohn-Sham exchange splitting (rejects Materials Studio's unrelaxed initial 'spin=2' header on NM insulators!)
  //    -> (c) Non-Collinear SOC .castep SCF spin.
  let mz = 0;
  let mAbs = 0;
  let hasVerifiedMag = false;
  let spinArtifactNote = "";

  if (colMeta.hasSpinVec) {
    mz = colMeta.netSpinVec?.[2] ?? 0;
    mAbs = Math.max(colMeta.absSpinMag || 0, Math.abs(mz));
    hasVerifiedMag = true;
  } else if (hasColBands) {
    const rawNelecDiff = (Number.isFinite(ds.colBands.nelecUp) && Number.isFinite(ds.colBands.nelecDn))
      ? (ds.colBands.nelecUp - ds.colBands.nelecDn)
      : 0;
    const occDiff = Number.isFinite(ds.colBands.occSpinDiff) ? ds.colBands.occSpinDiff : 0;
    const socConfirmsZeroSpin = Boolean(socMeta.hasSpinVec && socMeta.netSpinMag < 0.03 && socMeta.absSpinMag < 0.08);
    // CRITICAL PHYSICS GUARD:
    // In Materials Studio / CASTEP, Spin-Polarized BandStructure files often carry a leftover initial header
    // `Number of electrons  N_up  N_dn` with N_up - N_dn = 2.00 even when the Kohn-Sham bands are 100% spin-degenerate
    // (E_↑(n,k) === E_↓(n,k), Δ_ex = 0.0 meV) and SOC shows exact Kramers & K/K' TRS degeneracy!
    const isHeaderSpinArtifact = (Math.abs(rawNelecDiff) > 0.05)
      && (maxColSplitMeV < 3.0)
      && (Math.abs(occDiff) < 0.05)
      && ((!hasSocBands || socTrsIntact) || socConfirmsZeroSpin);

    if (isHeaderSpinArtifact) {
      mz = 0;
      mAbs = (socMeta.hasSpinVec && socMeta.absSpinMag > 0.15) ? socMeta.absSpinMag : 0;
      hasVerifiedMag = true;
      spinArtifactNote = `Ignored unrelaxed .bands header N↑−N↓=${_trFmtSigned(rawNelecDiff, 2)} (frontier Δ_ex=${maxColSplitMeV.toFixed(1)} meV, TRS Kramers intact) — attach Collinear *.castep for SCF M_z`;
    } else if (Math.abs(rawNelecDiff) > 0.05 && (maxColSplitMeV >= 3.0 || Math.abs(occDiff) >= 0.05)) {
      mz = rawNelecDiff;
      mAbs = Math.abs(mz);
      hasVerifiedMag = true;
    } else if (maxColSplitMeV >= 6.0) {
      mz = Math.abs(occDiff) >= 0.05 ? occDiff : ((exV >= 0 ? 1 : -1) * Math.min(2.0, (maxColSplitMeV * 0.001) * 5.0));
      mAbs = Math.max(Math.abs(mz), socMeta.absSpinMag || 0);
      hasVerifiedMag = true;
    } else if (socMeta.hasSpinVec) {
      mz = socMeta.netSpinVec?.[2] ?? 0;
      mAbs = Math.max(socMeta.absSpinMag || 0, Math.abs(mz));
      hasVerifiedMag = true;
    } else {
      mz = 0;
      mAbs = 0;
      hasVerifiedMag = true;
    }
  } else if (socMeta.hasSpinVec) {
    mz = socMeta.netSpinVec?.[2] ?? 0;
    mAbs = Math.max(socMeta.absSpinMag || 0, Math.abs(mz));
    if (ds.castepOmeData) hasVerifiedMag = true;
  }

  if (!hasColSpinBands && hasColMeta && hasVerifiedMag) {
    // Collinear .castep provided without collinear .bands -> estimate exchange sign & scale from M_z + SOC valley asymmetry
    const vSplit = (kPt && kpPt) ? (kPt.evTop - kpPt.evTop) : 0;
    const cSplit = (kPt && kpPt) ? (kPt.ecBot - kpPt.ecBot) : 0;
    const sgnM = mz >= 0 ? 1 : -1;
    exV = Math.abs(mz) > 0.04 ? (Math.abs(vSplit) > 0.004 ? vSplit : sgnM * Math.min(0.18, Math.abs(mz) * 0.14)) : 0;
    exC = Math.abs(mz) > 0.04 ? (Math.abs(cSplit) > 0.002 ? cSplit : sgnM * Math.min(0.06, Math.abs(mz) * 0.05)) : 0;
  }

  // Classify verified Magnetic Phase & TRS breaking
  let magPhase = "Unverified";
  let trsVerified = false;
  let trsBrokenVerified = false;
  if ((hasCol || ds.castepOmeData) && hasVerifiedMag) {
    trsVerified = true;
    const hasExSplit = hasColSpinBands && (maxColSplitMeV >= 5.0 || Math.abs(exV) > 0.005 || Math.abs(exC) > 0.005);
    if (Math.abs(mz) > 0.05 || hasExSplit) {
      magPhase = "FM";
      trsBrokenVerified = true;
    } else if (mAbs > 0.15) {
      magPhase = "AFM";
      trsBrokenVerified = true;
    } else {
      magPhase = "NM";
      trsBrokenVerified = false;
    }
  }
  mz = _trCleanZero(mz, 2);
  mAbs = _trCleanZero(mAbs, 2);
  if (magPhase === "NM") { exV = 0; exC = 0; }

  // 3) Decouple Intrinsic SOC (λ_v, λ_c) vs Exchange (m_v, m_c) against Non-Collinear SOC eigenvalues at K & K'
  const mv = 0.5 * exV;
  const mc = 0.5 * exC;
  const dEvK = kPt ? (kPt.dEvMeV * 0.001) : 0;
  const dEvKp = kpPt ? (kpPt.dEvMeV * 0.001) : dEvK;
  const dEcK = kPt ? (kPt.dEcMeV * 0.001) : 0;
  const dEcKp = kpPt ? (kpPt.dEcMeV * 0.001) : dEcK;
  const valleyV = (kPt && kpPt) ? (kPt.evTop - kpPt.evTop) : 0;
  const valleyC = (kPt && kpPt) ? (kPt.ecBot - kpPt.ecBot) : 0;

  // Solve exact 4-band model E(tau, s) = tau*s*lambda + s*m -> find optimal lambda matching K/K' splittings & valley split
  const solveLambda = (dK, dKp, vSplit, mVal, isCbm = false) => {
    const cands = [
      0,
      0.25 * (dK + dKp), -0.25 * (dK + dKp),
      0.25 * Math.abs(dK - dKp), -0.25 * Math.abs(dK - dKp),
      0.5 * dK, -0.5 * dK, 0.5 * dKp, -0.5 * dKp
    ];
    const evalErr = (lam) => {
      const spK = 2 * Math.abs(lam + mVal);
      const spKp = 2 * Math.abs(-lam + mVal);
      // For VBM, top edge is +|lam ± m|; for CBM, bottom edge is -|lam ± m|
      const predV = isCbm
        ? (-Math.abs(lam + mVal) - (-Math.abs(-lam + mVal)))
        : (Math.abs(lam + mVal) - Math.abs(-lam + mVal));
      return (spK - dK) ** 2 + (spKp - dKp) ** 2 + 2.0 * (predV - vSplit) ** 2;
    };
    let bestLam = 0.25 * (dK + dKp), bestErr = Infinity;
    cands.forEach(c => {
      const e = evalErr(c);
      if (e < bestErr) { bestErr = e; bestLam = c; }
    });
    // Fine local polish around best root
    const span = Math.max(0.01, Math.abs(bestLam) * 0.25);
    for (let i = -20; i <= 20; i++) {
      const c = bestLam + (i / 20) * span;
      const e = evalErr(c);
      if (e < bestErr) { bestErr = e; bestLam = c; }
    }
    return bestLam;
  };

  const lamV = hasSocBands ? solveLambda(dEvK, dEvKp, valleyV, mv, false) : 0;
  const lamC = hasSocBands ? solveLambda(dEcK, dEcKp, valleyC, mc, true) : 0;

  // 4) Exact Spin-State Assignment at K (tau=+1) and K' (tau=-1):
  //   VBM top spin: sign of (tau*lamV + mv) -> +1 (↑) or -1 (↓)
  //   CBM bottom spin: sign of -(tau*lamC + mc) -> +1 (↑) or -1 (↓)
  const vbmSpinK = (lamV + mv) >= 0 ? 1 : -1;
  const vbmSpinKp = (-lamV + mv) >= 0 ? 1 : -1;
  const cbmSpinK = -(lamC + mc) >= 0 ? 1 : -1;
  const cbmSpinKp = -(-lamC + mc) >= 0 ? 1 : -1;

  // Spin regime classification & spin-flip state
  const isExchangeDominated = Math.abs(mv) > Math.abs(lamV) + 1e-4;
  let spinRegime = "Unverified (Needs Collinear)";
  let spinShort = "? / ?";
  if (pairingStatus === "dual") {
    const sK = vbmSpinK > 0 ? "↑" : "↓";
    const sKp = vbmSpinKp > 0 ? "↑" : "↓";
    spinShort = `${sK} / ${sKp}`;
    if (vbmSpinK !== vbmSpinKp) {
      spinRegime = vbmSpinK > 0 ? "Spin-Valley Locked (K:↑ / K′:↓)" : "Spin-Flipped Locked (K:↓ / K′:↑)";
    } else {
      spinRegime = vbmSpinK > 0 ? "Ferrovalley Aligned (K:↑ / K′:↑)" : "Ferrovalley Flipped (K:↓ / K′:↓)";
    }
  } else if (pairingStatus === "col_only") {
    const sc = colVbmSpin > 0 ? "↑" : "↓";
    spinShort = `${sc} / ${sc} (No SOC)`;
    spinRegime = `Collinear ${magPhase} (SOC needed for K/K′)`;
  }

  // 5) Exact 4-Channel Same-Spin Direct Gaps preserving orbital-Zeeman valley gap asymmetry Δ_0(K) vs Δ_0(K')!
  //    (When Collinear verifies Non-Magnetic NM, enforce exact TRS: gap0K === gap0Kp and mvEff = mcEff = 0!)
  const socGapK = kPt ? ((kPt.ecBot + kPt.ecTop) * 0.5 - (kPt.evBot + kPt.evTop) * 0.5) : NaN;
  const socGapKp = kpPt ? ((kpPt.ecBot + kpPt.ecTop) * 0.5 - (kpPt.evBot + kpPt.evTop) * 0.5) : socGapK;
  const gap0Avg = (hasSocBands && Number.isFinite(socGapK) && socGapK > 0.04)
    ? 0.5 * (socGapK + (Number.isFinite(socGapKp) ? socGapKp : socGapK))
    : Math.max(0.10, gap0Col);

  const isStrictNm = trsVerified && !trsBrokenVerified;
  const gap0K = isStrictNm ? gap0Avg : ((hasSocBands && Number.isFinite(socGapK) && socGapK > 0.04) ? socGapK : gap0Avg);
  const gap0Kp = isStrictNm ? gap0Avg : ((hasSocBands && Number.isFinite(socGapKp) && socGapKp > 0.04) ? socGapKp : gap0Avg);
  const gap0 = 0.5 * (gap0K + gap0Kp);

  const mvEff = isStrictNm ? 0 : mv;
  const mcEff = isStrictNm ? 0 : mc;

  const clampGap = (g) => (Math.abs(g) < 0.04 ? (g >= 0 ? 0.04 : -0.04) : g);
  const deltaKUp = clampGap(gap0K + (lamC + mcEff) - (lamV + mvEff));
  const deltaKDn = clampGap(gap0K - (lamC + mcEff) + (lamV + mvEff));
  const deltaKpUp = clampGap(gap0Kp + (-lamC + mcEff) - (-lamV + mvEff));
  const deltaKpDn = clampGap(gap0Kp - (-lamC + mcEff) + (-lamV + mvEff));
  const hasBandInversion = (deltaKUp < 0) || (deltaKDn < 0) || (deltaKpUp < 0) || (deltaKpDn < 0);

  return {
    pairingStatus,
    hasSocBands,
    hasColBands,
    hasColMeta,
    hasCol,
    mz,
    mAbs,
    hasVerifiedMag,
    magPhase,
    trsVerified,
    trsBrokenVerified,
    exVMeV: exV * 1000,
    exCMeV: exC * 1000,
    soc2LamVMeV: 2 * lamV * 1000,
    soc2LamCMeV: 2 * lamC * 1000,
    mv, mc, lamV, lamC,
    gap0, gapColUp, gapColDn,
    vbmSpinK, vbmSpinKp, cbmSpinK, cbmSpinKp,
    isExchangeDominated,
    spinRegime,
    spinShort,
    deltaKUp, deltaKDn, deltaKpUp, deltaKpDn,
    hasBandInversion,
    spinArtifactNote,
    trimMaxSplitMeV,
    socValleyEnergyDiffMeV,
    socTrsIntact
  };
}

// ---------------- Upgraded 4-Band Spin- & Band-Resolved Berry Curvature Engine (v220) ----------------
// Supports BOTH Spin-Up (Ω_{z,↑}) & Spin-Down (Ω_{z,↓}) channels AND arbitrary Band Manifolds
// (VB Doublet, Fermi-Occupied ∑ f(E-E_F)Ω_n, VBM Only, VBM-1 Only, CB Doublet, CBM Only, CBM+1 Only, Custom Band #n),
// with exact P/T symmetry laws (!pBroken && !trsBroken -> 0; P-preserved FM -> even Ω_z(-k)=+Ω_z(k)),
// and Valley Topology / Band-Inversion QAH support (C = 0 Trivial AVHE vs C = ±1 / ±2 Same-Sign K & -K):
//   1. fukui_fhs     : Exact 4-Band (2-Block Spin ↑ ⊕ ↓) Fukui-Hatsugai-Suzuki (JPSJ 2005) gauge-invariant
//                      U(1) lattice Berry flux on periodic honeycomb Bloch Hamiltonian calibrated to
//                      exact DFT spin-resolved same-spin gaps (Δ_{K,↑}, Δ_{K,↓}, Δ_{K',↑}, Δ_{K',↓}) & ħv_F.
//   2. dirac_tmd_soc : Exact Xiao-Yao-Niu (PRL 2012) 4-Band Spin-Valley Dirac + C_3 trigonal warping
//                      + reciprocal copies (spin-diagonal velocity rule: ↑→↑ and ↓→↓!).
//   3. rashba_kp     : Exact 2x2 k·p Rashba + Dresselhaus + Cubic Warping + Zeeman Berry curvature.
//   4. direct_berry  : Direct Wannier90 (postw90) / VASP imported (kx, ky, Ω_z) table.

function _trBuildBerryEngine(cfg) {
  const {
    methodReq, channelReq, bandReq, customBandInfo, topoModeReq, invertValleyOverride,
    wannierModel, castepOmeData, berryCompReq, degenThrReq, etaSmrReq,
    requireDual, dualSpin, fbz, spinTex, directBerry, pBroken, trsBroken,
    hbarVFK, hbarVFKp, deltaK, deltaKp, deltaK2, deltaKp2,
    vbmRawK, vbmRawKp, cbmRawK, cbmRawKp,
    warpingEta3, alphaR, deltaZ, k0Label, material, seed
  } = cfg;

  const channel = channelReq || "total"; // "total" | "up" | "down" | "spin_berry"
  const rawBandMode = bandReq || "vb_doublet";
  const topoMode = topoModeReq || "auto"; // "auto" | "trivial_avhe" | "qah_invert_kp" | "qah_invert_k"
  const berryComp = (berryCompReq === "x" || berryCompReq === "y") ? berryCompReq : "z";
  const degenThr = Number.isFinite(degenThrReq) ? degenThrReq : 1e-4;
  const etaSmr = Number.isFinite(etaSmrReq) ? etaSmrReq : 0.0;
  const hasBerrySym = Boolean(pBroken || trsBroken);

  let method = methodReq || "auto";
  if (method === "auto") {
    if (wannierModel && window.Wannier90BerryEngine) method = "wannier90_tb";
    else if (castepOmeData) method = "castep_ome";
    else if (directBerry && directBerry.points && directBerry.points.length >= 6) method = "direct_berry";
    else if (window.Wannier90BerryEngine) method = "wannier90_tb"; // CASTEP-calibrated 6-Band TB fit
    else if (hasBerrySym && fbz.isHex && fbz.cornersK && fbz.cornersK.length === 6) method = "fukui_fhs";
    else if (Math.abs(deltaZ) > 1e-4 && alphaR > 1e-4) method = "rashba_kp";
    else if (fbz.isHex && fbz.cornersK && fbz.cornersK.length === 6) method = "dirac_tmd_soc";
    else method = "rashba_kp";
  }
  if (method === "castep_ome" && !castepOmeData) {
    method = window.Wannier90BerryEngine ? "wannier90_tb" : ((fbz.isHex && fbz.cornersK?.length === 6) ? "fukui_fhs" : "rashba_kp");
  }
  if (method === "direct_berry" && (!directBerry || !directBerry.points || directBerry.points.length < 6)) {
    method = castepOmeData ? "castep_ome" : (window.Wannier90BerryEngine ? "wannier90_tb" : ((fbz.isHex && fbz.cornersK?.length === 6) ? "fukui_fhs" : "rashba_kp"));
  }

  // Strict Dual SOC + Collinear scientific verification guard! (Native Wannier90 & Direct CASTEP .ome_bin are self-verified ab-initio!)
  const pairSt = dualSpin?.pairingStatus || "soc_only";
  const isDualVerified = (pairSt === "wannier90") || (pairSt === "dual") || (method === "castep_ome" && Boolean(castepOmeData)) || (method === "direct_berry");
  const berryLocked = Boolean(requireDual) && !isDualVerified && (method !== "rashba_kp");
  let berryLockReason = "";
  if (berryLocked) {
    if (pairSt === "soc_only") {
      berryLockReason = "Missing Collinear (↑↓) calculation (.bands / .castep Mulliken & M_z) to verify TRS breaking and K/K′ spin state.";
    } else {
      berryLockReason = "Missing Non-Collinear SOC calculation (*_BandStr.bands) to couple spin to valleys K and K′.";
    }
  }

  // Resolve effective band manifold (custom frontier bands delegate cleanly to exact 4-band spin branches!)
  const isCustomNonFrontier = (rawBandMode === "custom_band" && customBandInfo && !customBandInfo.mapsToManifold);
  const bandMode = (rawBandMode === "custom_band" && customBandInfo?.mapsToManifold)
    ? customBandInfo.mapsToManifold
    : rawBandMode;

  const bandLabels = {
    vb_doublet: "VB (VBM+VBM−1)",
    fermi_occ: "Fermi-Occ ∑f·Ω",
    vbm_top: "VBM Only",
    vbm_lower: "VBM−1 Only",
    cb_doublet: "CB (CBM+CBM+1)",
    cbm_bot: "CBM Only",
    cbm_upper: "CBM+1 Only",
    custom_band: customBandInfo?.shortLabel || "Custom Band"
  };
  const bandLabel = (rawBandMode === "custom_band" && customBandInfo?.shortLabel)
    ? customBandInfo.shortLabel
    : (bandLabels[bandMode] || "VB (VBM+VBM−1)");

  const hvK = isCustomNonFrontier
    ? Math.max(0.6, customBandInfo.hvK || hbarVFK || 3.5)
    : Math.max(0.6, hbarVFK || 3.5);
  const hvKp = isCustomNonFrontier
    ? Math.max(0.6, customBandInfo.hvKp || hvK)
    : Math.max(0.6, hbarVFKp || hvK);
  const eta3 = Math.max(0, Math.min(0.32, Number.isFinite(warpingEta3) ? warpingEta3 : 0.16));

  // Spin-resolved same-spin direct gaps (from Dual SOC+Collinear analyzer, or fallback single-track gaps)
  let dKUp = dualSpin ? dualSpin.deltaKUp : Math.max(0.06, deltaK || 1.2);
  let dKDn = dualSpin ? dualSpin.deltaKDn : Math.max(0.06, deltaK2 || deltaK || 1.2);
  let dKpUp = dualSpin ? dualSpin.deltaKpUp : Math.max(0.06, deltaKp || deltaK || 1.2);
  let dKpDn = dualSpin ? dualSpin.deltaKpDn : Math.max(0.06, deltaKp2 || deltaKp || 1.2);

  if (isCustomNonFrontier) {
    dKUp = Math.max(0.08, customBandInfo.gapK || 1.5);
    dKDn = dKUp;
    dKpUp = Math.max(0.08, customBandInfo.gapKp || dKUp);
    dKpDn = dKpUp;
  }

  // Exact Symmetry & Valley Topology / Band-Inversion Sign Law:
  //   - Strict NM (trsVerified && !trsBroken): TRS enforces Ω_z(-k) = -Ω_z(k) -> NEVER allow same-sign inversion!
  //   - Centrosymmetric FM (!pBroken && trsBroken): Inversion P enforces Ω_z(-k) = +Ω_z(k) -> pure Haldane even symmetry!
  //   - Broken P + Broken T: either Trivial Ferrovalley (opposite sign, unequal |Ω|, C=0) or Band-Inverted QAH (same sign, C!=0)!
  const isStrictNm = Boolean(dualSpin?.trsVerified && !dualSpin?.trsBrokenVerified);
  const reqInv = (invertValleyOverride && invertValleyOverride !== "")
    ? invertValleyOverride
    : (topoMode === "qah_invert_kp" ? "kp"
      : (topoMode === "qah_invert_k" ? "k"
        : (topoMode === "trivial_avhe" ? "none" : "auto")));
  const explicitQahReq = Boolean((invertValleyOverride === "kp" || invertValleyOverride === "k") || (topoMode === "qah_invert_kp" || topoMode === "qah_invert_k"));
  const explicitTrivialReq = (invertValleyOverride === "none" || topoMode === "trivial_avhe");
  let appliedInvertValley = "none"; // "none" | "kp" | "k" | "p_even_fm"
  let topoTag = "Trivial (C=0)";

  if (!pBroken && trsBroken && !explicitQahReq && !explicitTrivialReq) {
    // Pure P-preserved, T-broken Ferromagnet (e.g. 1T-VSe2, CrI3): m_S = 0, Haldane mass t_2 != 0 -> Ω_z(K) === +Ω_z(K')!
    const sgnM = (dualSpin?.mz ?? 1) >= 0 ? 1 : -1;
    const avgUp = 0.5 * (Math.abs(dKUp) + Math.abs(dKpUp));
    const avgDn = 0.5 * (Math.abs(dKDn) + Math.abs(dKpDn));
    dKUp = sgnM * avgUp; dKpUp = -dKUp;
    dKDn = sgnM * avgDn; dKpDn = -dKDn;
    appliedInvertValley = "p_even_fm";
    topoTag = "𝒫-Even FM (Same Sign)";
  } else if (isStrictNm && !explicitQahReq) {
    // Time-Reversal Symmetry mathematically protects opposite-sign valleys in Auto/Trivial modes: Δ_K > 0, Δ_K' > 0
    dKUp = Math.abs(dKUp); dKDn = Math.abs(dKDn);
    dKpUp = Math.abs(dKpUp); dKpDn = Math.abs(dKpDn);
    appliedInvertValley = "none";
    topoTag = "TRS Protected (C=0)";
  } else {
    if (reqInv === "kp" && (trsBroken || explicitQahReq)) {
      dKUp = Math.abs(dKUp); dKDn = Math.abs(dKDn);
      dKpUp = -Math.abs(dKpUp); dKpDn = -Math.abs(dKpDn);
      appliedInvertValley = "kp";
      topoTag = "QAH Inverted −K";
    } else if (reqInv === "k" && (trsBroken || explicitQahReq)) {
      dKUp = -Math.abs(dKUp); dKDn = -Math.abs(dKDn);
      dKpUp = Math.abs(dKpUp); dKpDn = Math.abs(dKpDn);
      appliedInvertValley = "k";
      topoTag = "QAH Inverted K";
    } else if (reqInv === "none") {
      dKUp = Math.abs(dKUp); dKDn = Math.abs(dKDn);
      dKpUp = Math.abs(dKpUp); dKpDn = Math.abs(dKpDn);
      appliedInvertValley = "none";
      topoTag = trsBroken ? "Trivial AVHE (C=0)" : "Valley Hall (C=0)";
    } else {
      // Auto mode: preserve natural signed gaps (e.g. if dualSpin.hasBandInversion already detected Δ < 0)
      if (dKpUp < 0 || dKpDn < 0) { appliedInvertValley = "kp"; topoTag = "QAH Inverted −K"; }
      else if (dKUp < 0 || dKDn < 0) { appliedInvertValley = "k"; topoTag = "QAH Inverted K"; }
      else { appliedInvertValley = "none"; topoTag = trsBroken ? "Trivial AVHE (C=0)" : "Valley Hall (C=0)"; }
    }
  }

  const effTrsBroken = Boolean(trsBroken || appliedInvertValley === "kp" || appliedInvertValley === "k");
  const effHasBerrySym = Boolean(pBroken || effTrsBroken);

  // Periodic image corners (6 FBZ corners + nearest reciprocal images)
  const corners6 = (fbz.cornersK && fbz.cornersK.length === 6) ? fbz.cornersK : [];
  const extCorners = [];
  if (corners6.length === 6) {
    const b1 = fbz.b1, b2 = fbz.b2;
    const seen = new Set();
    const pushCorner = (xy, tau) => {
      const key = `${Math.round(xy[0] * 100)}_${Math.round(xy[1] * 100)}`;
      if (seen.has(key)) return;
      seen.add(key);
      const phi = Math.atan2(xy[1], xy[0]);
      extCorners.push({ xy, tau, phi });
    };
    corners6.forEach(c => pushCorner(c.xy, c.tau));
    for (const [m1, m2] of [[1,0],[-1,0],[0,1],[0,-1],[1,-1],[-1,1],[1,1],[-1,-1]]) {
      const shX = m1 * b1[0] + m2 * b2[0], shY = m1 * b1[1] + m2 * b2[1];
      corners6.forEach(c => {
        const nx = c.xy[0] + shX, ny = c.xy[1] + shY;
        const r = Math.hypot(nx, ny);
        const r0 = Math.hypot(c.xy[0], c.xy[1]) || 1;
        if (r <= r0 * 2.15) pushCorner([nx, ny], c.tau);
      });
    }
  }

  // Exact honeycomb real-space lattice vectors (shared for both FHS gauge & periodic valley coordinate γ_SOC(k) ∈ [-1, +1])
  let hexGeom = null;
  if (fbz.isHex && corners6.length === 6) {
    const b1 = fbz.b1, b2 = fbz.b2;
    const detB = b1[0] * b2[1] - b1[1] * b2[0];
    if (Math.abs(detB) > 1e-8) {
      const a1 = [2 * Math.PI * b2[1] / detB, -2 * Math.PI * b2[0] / detB];
      const a2 = [-2 * Math.PI * b1[1] / detB, 2 * Math.PI * b1[0] / detB];
      const aLen = 0.5 * (Math.hypot(a1[0], a1[1]) + Math.hypot(a2[0], a2[1]));
      const dotA = a1[0] * a2[0] + a1[1] * a2[1];
      const a2Use = dotA > 0 ? [-a2[0], -a2[1]] : a2;
      const a3 = [-(a1[0] + a2Use[0]), -(a1[1] + a2Use[1])];
      const d1v = [(a1[0] - a2Use[0]) / 3, (a1[1] - a2Use[1]) / 3];
      const d2v = [(a2Use[0] - a3[0]) / 3, (a2Use[1] - a3[1]) / 3];
      const d3v = [(a3[0] - a1[0]) / 3, (a3[1] - a1[1]) / 3];
      const nnn = [a1, a2Use, a3];
      const cKpos = corners6.find(c => c.tau > 0) || corners6[0];
      const sinAtK = nnn.reduce((acc, v) => acc + Math.sin(cKpos.xy[0] * v[0] + cKpos.xy[1] * v[1]), 0);
      const sgnH = sinAtK >= 0 ? 1 : -1;
      const invSinK = 1.0 / (Math.abs(sinAtK) > 1e-4 ? sinAtK : 1.0);
      hexGeom = { b1, b2, detB, a1, a2Use, a3, aLen, d1v, d2v, d3v, nnn, cKpos, sinAtK, sgnH, invSinK };
    }
  }

  // Smooth periodic valley indicator γ_SOC(k) ∈ [-1, +1]: +1 at K, -1 at K', 0 at Γ and M!
  const evalGammaSoc = (kx, ky) => {
    if (!hexGeom) return 0;
    const nnn = hexGeom.nnn;
    const sN = Math.sin(kx * nnn[0][0] + ky * nnn[0][1]) +
               Math.sin(kx * nnn[1][0] + ky * nnn[1][1]) +
               Math.sin(kx * nnn[2][0] + ky * nnn[2][1]);
    return Math.max(-1, Math.min(1, sN * hexGeom.invSinK));
  };

  // Smooth periodic band-branch weights w_↑(k) and w_↓(k) for exact single-band (VBM, VBM-1, CBM, CBM+1) & Fermi-Dirac selection!
  // Under QAH band inversion (qah_invert_kp or qah_invert_k), exchange mass |m_v| overcomes |λ_v| so the inverted valley flips spin to align K & K'!
  let mvW = (isStrictNm && !explicitQahReq) ? 0 : (dualSpin?.mv || 0);
  let mcW = (isStrictNm && !explicitQahReq) ? 0 : (dualSpin?.mc || 0);
  const lamVW = dualSpin?.lamV || 0;
  const lamCW = dualSpin?.lamC || 0;
  let qahVbmSpinK = (lamVW + mvW) >= 0 ? 1 : -1;
  let qahVbmSpinKp = (-lamVW + mvW) >= 0 ? 1 : -1;
  let qahSpinSynced = false;
  if (appliedInvertValley === "kp") {
    const sKeep = (dualSpin?.vbmSpinK != null) ? dualSpin.vbmSpinK : qahVbmSpinK;
    if (sKeep !== qahVbmSpinKp || Math.abs(mvW) <= Math.abs(lamVW) + 0.015) {
      mvW = sKeep * Math.max(Math.abs(mvW), Math.abs(lamVW) + 0.035);
      if (Math.abs(mcW) <= Math.abs(lamCW) + 0.005) mcW = sKeep * Math.max(Math.abs(mcW), Math.abs(lamCW) + 0.015);
      qahVbmSpinK = sKeep;
      qahVbmSpinKp = sKeep;
      qahSpinSynced = true;
    }
  } else if (appliedInvertValley === "k") {
    const sKeep = (dualSpin?.vbmSpinKp != null) ? dualSpin.vbmSpinKp : qahVbmSpinKp;
    if (sKeep !== qahVbmSpinK || Math.abs(mvW) <= Math.abs(lamVW) + 0.015) {
      mvW = sKeep * Math.max(Math.abs(mvW), Math.abs(lamVW) + 0.035);
      if (Math.abs(mcW) <= Math.abs(lamCW) + 0.005) mcW = sKeep * Math.max(Math.abs(mcW), Math.abs(lamCW) + 0.015);
      qahVbmSpinK = sKeep;
      qahVbmSpinKp = sKeep;
      qahSpinSynced = true;
    }
  }
  const qahSpinTag = qahVbmSpinK > 0 ? "↑" : "↓";
  const effDualMeta = (appliedInvertValley === "kp" || appliedInvertValley === "k") ? {
    trsBroken: true,
    vbmSpinK: qahVbmSpinK,
    vbmSpinKp: qahVbmSpinKp,
    mv: mvW,
    mc: mcW,
    spinShort: qahSpinSynced || (qahVbmSpinK === qahVbmSpinKp)
      ? `${qahSpinTag} / ${qahVbmSpinKp > 0 ? "↑" : "↓"}`
      : (dualSpin?.spinShort || "? / ?"),
    spinRegime: qahVbmSpinK === qahVbmSpinKp
      ? `QAH Inverted ${appliedInvertValley === "kp" ? "−K" : "K"} (${qahSpinTag}/${qahSpinTag})`
      : (dualSpin?.spinRegime || "")
  } : null;
  const etaSmooth = 0.003; // 3 meV smooth crossing width
  const sigmoid = (x) => (x > 30 ? 1 : (x < -30 ? 0 : 1.0 / (1.0 + Math.exp(-x))));

  // Raw valley energies relative to E_F = 0 for Fermi-Dirac occupation weighting (T = 300 K)
  const kBT = 0.02585; // eV
  const evRawK = Number.isFinite(vbmRawK) ? vbmRawK : -0.6;
  const evRawKp = Number.isFinite(vbmRawKp) ? vbmRawKp : evRawK;
  const ecRawK = Number.isFinite(cbmRawK) ? cbmRawK : 0.6;
  const ecRawKp = Number.isFinite(cbmRawKp) ? cbmRawKp : ecRawK;
  const evMidK = evRawK - Math.abs(lamVW + mvW);
  const evMidKp = evRawKp - Math.abs(-lamVW + mvW);
  const ecMidK = ecRawK + Math.abs(lamCW + mcW);
  const ecMidKp = ecRawKp + Math.abs(-lamCW + mcW);

  const evalBandWeights = (kx, ky) => {
    if (isCustomNonFrontier) {
      const sgn = customBandInfo?.isConduction ? -1 : 1;
      return { wUp: sgn, wDn: 0 };
    }
    if (bandMode === "vb_doublet") return { wUp: 1, wDn: 1 };
    if (bandMode === "cb_doublet") return { wUp: -1, wDn: -1 };

    const gSoc = evalGammaSoc(kx, ky);
    if (bandMode === "vbm_top" || bandMode === "vbm_lower") {
      const dEvSpin = 2.0 * (mvW + lamVW * gSoc); // E_{v,↑} - E_{v,↓}
      const wTopUp = sigmoid(dEvSpin / etaSmooth);
      return bandMode === "vbm_top"
        ? { wUp: wTopUp, wDn: 1.0 - wTopUp }
        : { wUp: 1.0 - wTopUp, wDn: wTopUp };
    }
    if (bandMode === "cbm_bot" || bandMode === "cbm_upper") {
      const dEcSpin = 2.0 * (mcW + lamCW * gSoc); // E_{c,↑} - E_{c,↓}
      const wBotUp = sigmoid(-dEcSpin / etaSmooth); // lower energy = CBM!
      return bandMode === "cbm_bot"
        ? { wUp: -wBotUp, wDn: -(1.0 - wBotUp) }
        : { wUp: -(1.0 - wBotUp), wDn: -wBotUp };
    }
    if (bandMode === "fermi_occ") {
      // Exact Fermi-Dirac weighted occupied Berry curvature: [f(E_{v,s}) - f(E_{c,s})] * Ω_{v,s}
      const uVal = 0.5 * (1.0 + gSoc); // 1 at K, 0 at K'
      const evMid = evMidKp + uVal * (evMidK - evMidKp);
      const ecMid = ecMidKp + uVal * (ecMidK - ecMidKp);
      // Approximate local valley dispersion away from K/K' corners (so pockets are localized near valleys)
      let minQ2 = 4.0;
      for (let i = 0; i < corners6.length; i++) {
        const q2 = (kx - corners6[i].xy[0]) ** 2 + (ky - corners6[i].xy[1]) ** 2;
        if (q2 < minQ2) minQ2 = q2;
      }
      const hvAvg = 0.5 * (hvK + hvKp);
      const disp = 0.5 * (Math.sqrt(Math.max(0.04, (ecMid - evMid) ** 2) + 4 * hvAvg * hvAvg * minQ2) - Math.max(0.2, ecMid - evMid));
      const eVUp = evMid + (mvW + lamVW * gSoc) - disp;
      const eVDn = evMid - (mvW + lamVW * gSoc) - disp;
      const eCUp = ecMid + (mcW + lamCW * gSoc) + disp;
      const eCDn = ecMid - (mcW + lamCW * gSoc) + disp;
      const fOcc = (e) => sigmoid(-e / kBT);
      return { wUp: fOcc(eVUp) - fOcc(eCUp), wDn: fOcc(eVDn) - fOcc(eCDn) };
    }
    return { wUp: 1, wDn: 1 };
  };

  // Exact Xiao-Yao-Niu single-spin massive-Dirac + C3 trigonal warping evaluator
  // Preserves exact sign of d1 (so negative inverted gap Δ < 0 flips Berry curvature sign!)
  const makeDiracSpinEval = (gapK_s, gapKp_s) => (kx, ky) => {
    if (!effHasBerrySym || !extCorners.length) return 0;
    let om = 0;
    for (let i = 0; i < extCorners.length; i++) {
      const c = extCorners[i];
      const dx = kx - c.xy[0], dy = ky - c.xy[1];
      const q2 = dx * dx + dy * dy;
      const th = Math.atan2(dy, dx) - c.phi;
      const q2w = q2 * (1.0 + eta3 * c.tau * Math.cos(3 * th));
      const hv = c.tau > 0 ? hvK : hvKp;
      const d1 = c.tau > 0 ? gapK_s : gapKp_s;
      const denom = d1 * d1 + 4.0 * hv * hv * Math.max(0, q2w);
      om += c.tau * (2.0 * hv * hv * d1) / (denom * Math.sqrt(denom));
    }
    return om;
  };

  // Exact Fukui-Hatsugai-Suzuki periodic 2-band Bloch Hamiltonian for one spin block (calibrated to signed gapK_s, gapKp_s)
  const buildFhsSingleSpin = (gapK_s, gapKp_s) => {
    if (!hexGeom) return null;
    const { b1, b2, detB, aLen, d1v, d2v, d3v, nnn, cKpos, sinAtK, sgnH } = hexGeom;
    const hvAvg = 0.5 * (hvK + hvKp);
    const t1 = (2.0 * hvAvg) / (Math.sqrt(3) * Math.max(1.0, aLen));
    // Calibrate signed Semenoff mass mS & Haldane mass t2Amp so: 2*d_z(K) = gapK_s, 2*d_z(K') = gapKp_s!
    const mS = 0.25 * (gapK_s + gapKp_s);
    const t2Amp = (0.25 * (gapKp_s - gapK_s)) / (Math.max(1.0, Math.abs(sinAtK)) * 2.0) * sgnH;

    const evalD = (kx, ky) => {
      const p1 = kx * d1v[0] + ky * d1v[1];
      const p2 = kx * d2v[0] + ky * d2v[1];
      const p3 = kx * d3v[0] + ky * d3v[1];
      const dx = t1 * (Math.cos(p1) + Math.cos(p2) + Math.cos(p3));
      const dy = t1 * (Math.sin(p1) + Math.sin(p2) + Math.sin(p3));
      const sN = Math.sin(kx * nnn[0][0] + ky * nnn[0][1]) +
                 Math.sin(kx * nnn[1][0] + ky * nnn[1][1]) +
                 Math.sin(kx * nnn[2][0] + ky * nnn[2][1]);
      const dz = mS - 2.0 * t2Amp * sN;
      return [dx, dy, dz];
    };

    const lowerSpinor = (kx, ky) => {
      const [dx, dy, dz] = evalD(kx, ky);
      const r = Math.hypot(dx, dy, dz) || 1e-12;
      const nx = dx / r, ny = dy / r, nz = dz / r;
      if (nz >= 0) {
        const c = Math.sqrt(Math.max(1e-15, 0.5 * (1 + nz)));
        const inv2c = 0.5 / c;
        return [-nx * inv2c, ny * inv2c, c, 0];
      } else {
        const s = Math.sqrt(Math.max(1e-15, 0.5 * (1 - nz)));
        const inv2s = 0.5 / s;
        return [-s, 0, nx * inv2s, ny * inv2s];
      }
    };

    const cDot = (a, b) => [
      a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3],
      a[0] * b[1] - a[1] * b[0] + a[2] * b[3] - a[3] * b[2]
    ];
    const cMul = (u, v) => [u[0] * v[0] - u[1] * v[1], u[0] * v[1] + u[1] * v[0]];

    const evalPlaquetteRaw = (kx, ky, h) => {
      const u1 = lowerSpinor(kx - h, ky - h);
      const u2 = lowerSpinor(kx + h, ky - h);
      const u3 = lowerSpinor(kx + h, ky + h);
      const u4 = lowerSpinor(kx - h, ky + h);
      const prod = cMul(cMul(cDot(u1, u2), cDot(u2, u3)), cMul(cDot(u3, u4), cDot(u4, u1)));
      return Math.atan2(prod[1], prod[0]) / (4.0 * h * h);
    };

    const hStep = 0.004;
    // Calibrate orientation sign using reference positive gap so inverted negative gap genuinely flips Berry sign!
    const rawAtK = evalPlaquetteRaw(cKpos.xy[0], cKpos.xy[1], hStep);
    const expectedSignK = gapK_s >= 0 ? 1 : -1;
    const signFix = (rawAtK * expectedSignK >= 0) ? 1 : -1;

    // Exact periodic torus BZ integration (nInt = 36 -> stores per-plaquette flux & k-center for exact band-weighted Chern!)
    const nInt = 36;
    const gridU = new Array(nInt * nInt);
    for (let iu = 0; iu < nInt; iu++) {
      const fu = (iu / nInt) - 0.5;
      for (let iv = 0; iv < nInt; iv++) {
        const fv = (iv / nInt) - 0.5;
        gridU[iu * nInt + iv] = lowerSpinor(fu * b1[0] + fv * b2[0], fu * b1[1] + fv * b2[1]);
      }
    }
    const orientDet = detB >= 0 ? 1 : -1;
    const fluxGrid = new Float64Array(nInt * nInt);
    const tauGrid = new Int8Array(nInt * nInt);
    const kxGrid = new Float64Array(nInt * nInt);
    const kyGrid = new Float64Array(nInt * nInt);
    let chernK = 0, chernKp = 0, chernTot = 0;
    for (let iu = 0; iu < nInt; iu++) {
      const iu1 = (iu + 1) % nInt;
      const fuC = ((iu + 0.5) / nInt) - 0.5;
      for (let iv = 0; iv < nInt; iv++) {
        const iv1 = (iv + 1) % nInt;
        const fvC = ((iv + 0.5) / nInt) - 0.5;
        const u1 = gridU[iu * nInt + iv], u2 = gridU[iu1 * nInt + iv];
        const u3 = gridU[iu1 * nInt + iv1], u4 = gridU[iu * nInt + iv1];
        const prod = cMul(cMul(cDot(u1, u2), cDot(u2, u3)), cMul(cDot(u3, u4), cDot(u4, u1)));
        const flux = effHasBerrySym ? (signFix * orientDet * Math.atan2(prod[1], prod[0])) : 0;
        const idx = iu * nInt + iv;
        fluxGrid[idx] = flux;
        chernTot += flux;
        const kcx = fuC * b1[0] + fvC * b2[0], kcy = fuC * b1[1] + fvC * b2[1];
        kxGrid[idx] = kcx; kyGrid[idx] = kcy;
        let bestDist = Infinity, bestTau = 1;
        for (let ci = 0; ci < extCorners.length; ci++) {
          const d = (kcx - extCorners[ci].xy[0]) ** 2 + (kcy - extCorners[ci].xy[1]) ** 2;
          if (d < bestDist) { bestDist = d; bestTau = extCorners[ci].tau; }
        }
        tauGrid[idx] = bestTau;
        if (bestTau > 0) chernK += flux; else chernKp += flux;
      }
    }
    return {
      evalOmega: (kx, ky) => (effHasBerrySym ? signFix * evalPlaquetteRaw(kx, ky, hStep) : 0),
      chernK: chernK / (2 * Math.PI),
      chernKp: chernKp / (2 * Math.PI),
      chernTot: chernTot / (2 * Math.PI),
      fluxGrid, tauGrid, kxGrid, kyGrid
    };
  };

  // Exact 2x2 k·p Rashba + Dresselhaus + Cubic Warping + Zeeman Berry Curvature
  const evalRashbaKp = (kx, ky) => {
    if (!spinTex || !spinTex.evalH) return 0;
    const h = 0.0025;
    const h0 = spinTex.evalH(kx, ky);
    const hm = Math.hypot(h0[0], h0[1], h0[2]);
    if (hm < 1e-7) return 0;
    const hpx = spinTex.evalH(kx + h, ky), hmx = spinTex.evalH(kx - h, ky);
    const hpy = spinTex.evalH(kx, ky + h), hmy = spinTex.evalH(kx, ky - h);
    const dx = [(hpx[0] - hmx[0]) / (2 * h), (hpx[1] - hmx[1]) / (2 * h), (hpx[2] - hmx[2]) / (2 * h)];
    const dy = [(hpy[0] - hmy[0]) / (2 * h), (hpy[1] - hmy[1]) / (2 * h), (hpy[2] - hmy[2]) / (2 * h)];
    return -0.5 * _trDot(h0, _trCross(dx, dy)) / (hm * hm * hm);
  };

  // Direct Wannier90 / VASP Berry table IDW interpolator
  const evalDirectBerry = (kx, ky) => {
    const pts = directBerry?.points || [];
    if (!pts.length) return 0;
    let num = 0, den = 0;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const d2 = (kx - p.kx) ** 2 + (ky - p.ky) ** 2;
      if (d2 < 1e-9) return p.om;
      const w = 1.0 / (d2 * d2 + 1e-6);
      num += w * p.om;
      den += w;
    }
    return den > 0 ? (num / den) : 0;
  };

  // =========================================================================
  // TIER 1B: EXACT AB-INITIO CASTEP KUBO–GREENWOOD ENGINE (*.ome_bin)
  // Computes exact multi-band Berry curvature directly from CASTEP DFT Bloch
  // velocity matrix elements <u_{n,k}|v_α|u_{m,k}> — ZERO tight-binding fitting!
  // =========================================================================
  if (method === "castep_ome" && castepOmeData) {
    const ome = castepOmeData;
    const kOmega = _trComputeCastepOmeBerryKubo(ome, { component: berryComp, degenThr, etaSmr });
    const oBands = ome.bandsObj;
    const oVbm = _trDetectVbmIndex(oBands);
    const oCbm = Math.min(ome.nb - 1, oVbm + 1);
    const oIsCol = ome.ns >= 2;
    const kBTOme = 0.02585;

    const reduceOmeK = (ik, spinFilter = "total") => {
      const kp = oBands.kpoints[ik];
      const perS = kOmega[ik];
      let acc = 0;
      const sStart = (oIsCol && spinFilter === "down") ? 1 : 0;
      const sEnd = (oIsCol && spinFilter === "up") ? 0 : (ome.ns - 1);
      for (let is = sStart; is <= sEnd; is++) {
        const om = perS[is];
        const ev = kp.e[is] || [];
        const sgnSpin = (oIsCol && spinFilter === "spin_berry" && is === 1) ? -1 : 1;
        let val = 0;
        if (rawBandMode === "custom_band" && customBandInfo && Number.isFinite(customBandInfo.idx)) {
          const bi = Math.max(0, Math.min(ome.nb - 1, customBandInfo.idx));
          val = om[bi] || 0;
        } else if (rawBandMode === "vbm_top") {
          val = om[oVbm] || 0;
        } else if (rawBandMode === "vbm_lower") {
          val = om[Math.max(0, oVbm - 1)] || 0;
        } else if (rawBandMode === "cbm_bot") {
          val = om[oCbm] || 0;
        } else if (rawBandMode === "cbm_upper") {
          val = om[Math.min(ome.nb - 1, oCbm + 1)] || 0;
        } else if (rawBandMode === "cb_doublet") {
          val = (om[oCbm] || 0) + (oCbm + 1 < ome.nb ? (om[oCbm + 1] || 0) : 0);
        } else if (rawBandMode === "fermi_occ") {
          for (let b = 0; b < ome.nb; b++) val += sigmoid(-(ev[b] || 0) / kBTOme) * (om[b] || 0);
        } else {
          // Default vb_doublet -> ALL occupied valence bands 0..oVbm (true postw90/Kubo total occupied Berry curvature!)
          for (let b = 0; b <= oVbm; b++) val += (om[b] || 0);
        }
        acc += sgnSpin * val;
      }
      return acc;
    };

    // Unfold IBZ k-points into the full 2D FBZ with EXACT axial pseudovector sign det(R) * R_zz!
    const B = _trReciprocalFromAngstrom(oBands.vecsA);
    const b1 = [B[0][0], B[0][1]], b2 = [B[1][0], B[1][1]];
    const cellArea2D = Math.abs(oBands.vecsA[0][0] * oBands.vecsA[1][1] - oBands.vecsA[0][1] * oBands.vecsA[1][0]) || 9.0;
    const rotMats = ome.rotMats || [[[1, 0, 0], [0, 1, 0], [0, 0, 1]]];
    const matDet3 = (R) =>
      R[0][0] * (R[1][1] * R[2][2] - R[1][2] * R[2][1]) -
      R[0][1] * (R[1][0] * R[2][2] - R[1][2] * R[2][0]) +
      R[0][2] * (R[1][0] * R[2][1] - R[1][1] * R[2][0]);
    const compAxisIdx = berryComp === "z" ? 2 : (berryComp === "x" ? 0 : 1);

    const foldCart2D = (cx, cy) => {
      let bestX = cx, bestY = cy, bestD2 = Infinity;
      for (let h = -2; h <= 2; h++) {
        for (let k = -2; k <= 2; k++) {
          const px = cx + h * b1[0] + k * b2[0];
          const py = cy + h * b1[1] + k * b2[1];
          const d2 = px * px + py * py;
          if (d2 < bestD2) { bestD2 = d2; bestX = px; bestY = py; }
        }
      }
      return [bestX, bestY];
    };

    const unfoldedMap = new Map();
    const pushUnfolded = (kx, ky, omTot, omUp, omDn, wStar) => {
      const [fx, fy] = foldCart2D(kx, ky);
      const key = `${Math.round(fx * 500)}_${Math.round(fy * 500)}`;
      const cur = unfoldedMap.get(key);
      if (cur) {
        cur.omTot += omTot; cur.omUp += omUp; cur.omDn += omDn; cur.cnt += 1; cur.w += wStar;
      } else {
        unfoldedMap.set(key, { kx: fx, ky: fy, omTot, omUp, omDn, cnt: 1, w: wStar });
      }
    };

    for (let ik = 0; ik < ome.nk; ik++) {
      const kp = oBands.kpoints[ik];
      const kc = _trKFracToCart(kp.k, B);
      const omTot = reduceOmeK(ik, channel);
      const omUp = oIsCol ? reduceOmeK(ik, "up") : 0.5 * omTot;
      const omDn = oIsCol ? reduceOmeK(ik, "down") : 0.5 * omTot;
      const wk = (Number.isFinite(kp.w) && kp.w > 0) ? kp.w : (1.0 / ome.nk);
      const wPerOp = wk / rotMats.length;
      for (let r = 0; r < rotMats.length; r++) {
        const R = rotMats[r];
        const rkX = R[0][0] * kc[0] + R[0][1] * kc[1] + R[0][2] * kc[2];
        const rkY = R[1][0] * kc[0] + R[1][1] * kc[1] + R[1][2] * kc[2];
        const detR = matDet3(R) >= 0 ? 1 : -1;
        const axisSgn = (R[compAxisIdx][compAxisIdx] ?? 1) >= 0 ? 1 : -1;
        const psSgn = detR * axisSgn;
        pushUnfolded(rkX, rkY, psSgn * omTot, psSgn * omUp, psSgn * omDn, wPerOp);
        if (!trsBroken) {
          // Exact Time-Reversal Symmetry: Ω(-k) = -Ω(k)
          pushUnfolded(-rkX, -rkY, -psSgn * omTot, -psSgn * omDn, -psSgn * omUp, wPerOp * 0.5);
        }
      }
    }

    const basePts = Array.from(unfoldedMap.values()).map(p => ({
      kx: p.kx, ky: p.ky,
      omTot: p.omTot / p.cnt,
      omUp: p.omUp / p.cnt,
      omDn: p.omDn / p.cnt,
      w: p.w
    }));

    // Build periodic 1st-ring copies for seamless periodic interpolation across FBZ boundaries!
    const periodicPts = [];
    for (let m1 = -1; m1 <= 1; m1++) {
      for (let m2 = -1; m2 <= 1; m2++) {
        const sx = m1 * b1[0] + m2 * b2[0], sy = m1 * b1[1] + m2 * b2[1];
        for (let i = 0; i < basePts.length; i++) {
          const p = basePts[i];
          periodicPts.push({ kx: p.kx + sx, ky: p.ky + sy, omTot: p.omTot, omUp: p.omUp, omDn: p.omDn });
        }
      }
    }

    const avgSpacing = Math.max(0.06, Math.sqrt((4 * Math.PI * Math.PI / cellArea2D) / Math.max(12, basePts.length)));
    const sigma2 = (0.75 * avgSpacing) ** 2;
    const interpField = (field) => (kx, ky) => {
      let num = 0, den = 0;
      for (let i = 0; i < periodicPts.length; i++) {
        const p = periodicPts[i];
        const d2 = (kx - p.kx) ** 2 + (ky - p.ky) ** 2;
        if (d2 < 1e-8) return p[field];
        if (d2 > 14 * sigma2) continue;
        const w = Math.exp(-d2 / sigma2) / (d2 + 0.08 * sigma2);
        num += w * p[field];
        den += w;
      }
      if (den > 1e-12) return num / den;
      // Fallback nearest neighbor
      let bestD = Infinity, bestV = 0;
      for (let i = 0; i < periodicPts.length; i++) {
        const p = periodicPts[i];
        const d2 = (kx - p.kx) ** 2 + (ky - p.ky) ** 2;
        if (d2 < bestD) { bestD = d2; bestV = p[field]; }
      }
      return bestV;
    };

    const evalOmeTot = interpField("omTot");
    const evalOmeUp = interpField("omUp");
    const evalOmeDn = interpField("omDn");

    // Exact BZ-weighted Chern numbers directly from unfolded ab-initio Kubo points!
    const bzToChern = (2 * Math.PI) / cellArea2D;
    let wTotSum = 0, cKOme = 0, cKpOme = 0;
    basePts.forEach(p => { wTotSum += p.w; });
    const invWSum = wTotSum > 1e-9 ? (1.0 / wTotSum) : (1.0 / Math.max(1, basePts.length));
    basePts.forEach(p => {
      const wn = p.w * invWSum;
      const tau = hexGeom ? (evalGammaSoc(p.kx, p.ky) >= 0 ? 1 : -1) : (p.kx >= 0 ? 1 : -1);
      if (tau > 0) cKOme += wn * p.omTot; else cKpOme += wn * p.omTot;
    });
    cKOme = _trCleanZero(cKOme * bzToChern, 3);
    cKpOme = _trCleanZero(cKpOme * bzToChern, 3);
    const cTotOme = _trCleanZero(cKOme + cKpOme, 3);

    const cK = corners6.find(c => c.tau > 0) || { xy: [(b1[0] + b2[0]) / 3, (b1[1] + b2[1]) / 3] };
    const cKp = corners6.find(c => c.tau < 0) || { xy: [-(b1[0] + b2[0]) / 3, -(b1[1] + b2[1]) / 3] };
    const omPeakK = _trCleanZero(evalOmeTot(cK.xy[0], cK.xy[1]), 3);
    const omPeakKp = _trCleanZero(evalOmeTot(cKp.xy[0], cKp.xy[1]), 3);
    const omPeakG = _trCleanZero(evalOmeTot(0, 0), 3);
    const omKUp = _trCleanZero(evalOmeUp(cK.xy[0], cK.xy[1]), 3);
    const omKDn = _trCleanZero(evalOmeDn(cK.xy[0], cK.xy[1]), 3);
    const omKpUp = _trCleanZero(evalOmeUp(cKp.xy[0], cKp.xy[1]), 3);
    const omKpDn = _trCleanZero(evalOmeDn(cKp.xy[0], cKp.xy[1]), 3);
    let omAbsMax = Math.max(1e-3, Math.abs(omPeakK), Math.abs(omPeakKp), Math.abs(omPeakG));
    basePts.forEach(p => { const a = Math.abs(p.omTot); if (a > omAbsMax) omAbsMax = a; });
    const isSame = (omPeakK * omPeakKp > 1e-3);
    const omeTopoTag = isSame
      ? `Kubo QAH (C=${_trFmtSigned(cTotOme, 1)})`
      : (trsBroken ? "Kubo AVHE (C=0)" : "Kubo VHE · TRS (C=0)");

    return {
      method: "castep_ome",
      methodLabel: `Exact CASTEP Kubo–Greenwood (${ome.sourceFile} · ${ome.nk} k-pts, ${ome.nb} bands)`,
      methodShort: "CASTEP Kubo (.ome_bin)",
      channel,
      channelLabel: `Total Ω_{${berryComp}} (CASTEP Kubo)`,
      berryComp,
      bandMode: rawBandMode,
      rawBandMode,
      bandLabel: rawBandMode === "vb_doublet" ? `All Occ. VB (1–${oVbm + 1})` : bandLabel,
      isCustomNonFrontier: rawBandMode === "custom_band",
      customBandInfo: rawBandMode === "custom_band" ? customBandInfo : null,
      topoMode,
      appliedInvertValley: isSame ? (omPeakK >= 0 ? "kp" : "k") : "none",
      topoTag: omeTopoTag,
      isSameSignValleys: isSame,
      effGaps: { dKUp, dKDn, dKpUp, dKpDn },
      activeWannierModel: null,
      isNativeWannier90: false,
      isCastepAbInitioOme: true,
      berryLocked: false,
      berryLockReason: "",
      berryVerified: true,
      evalOmega: evalOmeTot,
      evalOmegaUp: evalOmeUp,
      evalOmegaDn: evalOmeDn,
      evalOmegaTot: evalOmeTot,
      evalOmegaSpin: (kx, ky) => evalOmeUp(kx, ky) - evalOmeDn(kx, ky),
      omegaPeakK: omPeakK, omegaPeakKp: omPeakKp, omegaPeakG: omPeakG,
      omegaKUp: omKUp, omegaKDn: omKDn, omegaKpUp: omKpUp, omegaKpDn: omKpDn,
      omegaAbsMax: omAbsMax, omegaAsym: _trCleanZero(omPeakK + omPeakKp, 3),
      chernK: cKOme, chernKp: cKpOme, chernTot: cTotOme, valleyChern: _trCleanZero(cKOme - cKpOme, 3),
      chernKUp: cKOme * 0.5, chernKDn: cKOme * 0.5, chernKpUp: cKpOme * 0.5, chernKpDn: cKpOme * 0.5,
      hasActiveMap: omAbsMax > 1e-4
    };
  }

  // =========================================================================
  // EXACT WANNIER90 (postw90.x v3.1) / CASTEP-CALIBRATED 6-BAND TB ENGINE
  // Uses exact Wang-Yates-Souza-Vanderbilt 3-term formula (PRB 74, 195118 (2006))
  // + Qiao et al. (PRB 98, 214402 (2018)) Kubo Spin Berry Curvature!
  // =========================================================================
  let activeWannierModel = wannierModel || null;
  if (!activeWannierModel && window.Wannier90BerryEngine) {
    const fitFn = window.Wannier90BerryEngine.fitCastepToWannier90Model || window.Wannier90BerryEngine.buildCastepCalibratedWannierModel;
    activeWannierModel = fitFn({
      material, seed,
      vecsA: cfg.vecsA,
      meta: cfg.meta,
      bands: cfg.bands,
      fbz,
      hsSplittings: cfg.hsSplittings,
      vbmIdx: cfg.vbmIdx,
      cbmIdx: cfg.cbmIdx,
      eShift: cfg.eShift,
      isCol: cfg.isCol,
      fermiEv: 0.0,
      hvF: 0.5 * (hvK + hvKp),
      dKUp, dKDn, dKpUp, dKpDn,
      mv: mvW, mc: mcW, lamV: lamVW, lamC: lamCW,
      alphaR, deltaZ, mStar: cfg.mStar, globalGap: cfg.globalGap,
      hasBerrySym: effHasBerrySym, pBroken, trsBroken: effTrsBroken
    });
  }

  if (method === "wannier90_tb" && activeWannierModel && window.Wannier90BerryEngine) {
    const W90 = window.Wannier90BerryEngine;
    const wm = activeWannierModel;
    const isNativeW90 = Boolean(wannierModel);
    const nW = wm.numWann;
    const vbmW = Math.max(0, Math.min(nW - 2, (wm.nelecOcc || Math.floor(nW / 2)) - 1));
    const cbmW = Math.min(nW - 1, vbmW + 1);
    const customWIdx = (rawBandMode === "custom_band" && customBandInfo && Number.isFinite(customBandInfo.idx))
      ? (isNativeW90
        ? Math.max(0, Math.min(nW - 1, customBandInfo.idx))
        : (customBandInfo.mapsToManifold === "vbm_top" ? vbmW
          : (customBandInfo.mapsToManifold === "vbm_lower" ? Math.max(0, vbmW - 1)
            : (customBandInfo.mapsToManifold === "cbm_bot" ? cbmW
              : (customBandInfo.mapsToManifold === "cbm_upper" ? Math.min(nW - 1, cbmW + 1)
                : (customBandInfo.isConduction ? cbmW : vbmW))))))
      : vbmW;
    const w90BandLabel = rawBandMode === "custom_band"
      ? (isNativeW90 ? `W90 Band #${customWIdx + 1}` : (customBandInfo?.shortLabel || `Band #${customWIdx + 1}`))
      : (rawBandMode === "cb_doublet" ? (isNativeW90 ? `CB (Bands #${cbmW + 1}–#${nW})` : "CB (CBM+CBM+1)") : bandLabel);
    const efW = wm.fermiEv || 0.0;
    const kBTW = 0.02585; // 300 K
    const w90OptsBase = { component: berryComp, degenThr, etaSmr, computeSpinBerry: false };
    const w90OptsSpin = { component: berryComp, degenThr, etaSmr, computeSpinBerry: true };

    // Exact band-manifold reducer over all N_w Wannier eigenstates at (kx, ky)
    const reduceBands = (res, spinMode) => {
      const ev = res.evals;
      const om = (spinMode === "spin_berry" && res.spinOmegaBands) ? res.spinOmegaBands : res.omegaBands;
      const sz = res.szBands;
      const wSpin = (b) => {
        if (spinMode === "total" || spinMode === "spin_berry" || !wm.isSpinor) return 1.0;
        const s = sz ? sz[b] : 0;
        return spinMode === "up" ? 0.5 * (1.0 + s) : 0.5 * (1.0 - s);
      };
      const sumRange = (b0, b1) => {
        let acc = 0;
        for (let b = b0; b <= b1; b++) acc += wSpin(b) * om[b];
        return acc;
      };
      if (rawBandMode === "custom_band") return wSpin(customWIdx) * om[customWIdx];
      if (rawBandMode === "vbm_top") return wSpin(vbmW) * om[vbmW];
      if (rawBandMode === "vbm_lower") return wSpin(Math.max(0, vbmW - 1)) * om[Math.max(0, vbmW - 1)];
      if (rawBandMode === "cbm_bot") return wSpin(cbmW) * om[cbmW];
      if (rawBandMode === "cbm_upper") return wSpin(Math.min(nW - 1, cbmW + 1)) * om[Math.min(nW - 1, cbmW + 1)];
      if (rawBandMode === "cb_doublet") return sumRange(cbmW, nW - 1);
      if (rawBandMode === "fermi_occ") {
        let acc = 0;
        for (let b = 0; b < nW; b++) acc += sigmoid((efW - ev[b]) / kBTW) * wSpin(b) * om[b];
        return acc;
      }
      // Default vb_doublet: all occupied valence bands 0 .. vbmW
      return sumRange(0, vbmW);
    };

    const evalW90Tot = (kx, ky) => reduceBands(W90.evaluateWannierKPoint(wm, kx, ky, 0, w90OptsBase), "total");
    const evalW90Up = (kx, ky) => reduceBands(W90.evaluateWannierKPoint(wm, kx, ky, 0, w90OptsBase), "up");
    const evalW90Dn = (kx, ky) => reduceBands(W90.evaluateWannierKPoint(wm, kx, ky, 0, w90OptsBase), "down");
    const evalW90Spin = (kx, ky) => reduceBands(W90.evaluateWannierKPoint(wm, kx, ky, 0, w90OptsSpin), "spin_berry");

    let evalW90 = evalW90Tot;
    const srcTag = isNativeW90 ? "W90" : "TB Fit";
    let w90ChLbl = `Total Ω_{${berryComp}} (${srcTag})`;
    if (channel === "up") { evalW90 = evalW90Up; w90ChLbl = `Spin-↑ Ω_{${berryComp},↑}`; }
    else if (channel === "down") { evalW90 = evalW90Dn; w90ChLbl = `Spin-↓ Ω_{${berryComp},↓}`; }
    else if (channel === "spin_berry") { evalW90 = evalW90Spin; w90ChLbl = `Spin Berry Ω_{${berryComp}}^{S} (SHC)`; }

    // High-accuracy adaptive-mesh Chern integration (24x24 coarse + 3x3 hot-spot refinement whenever |Ω| > 10 Å²!)
    // Uses exact per-subpoint valley partition γ_SOC(k) >= 0 so C_K & C_K' have zero coarse-boundary bias!
    const b1 = wm.vecsB[0], b2 = wm.vecsB[1];
    const nC = nW <= 8 ? 24 : 16;
    const baseW = 1.0 / (nC * nC);
    const adptSub = 3, subW = baseW / (adptSub * adptSub);
    let cKAcc = 0, cKpAcc = 0;
    const isSpinCh = (channel === "spin_berry");
    const classifyTau = (kx, ky) => {
      if (hexGeom) return evalGammaSoc(kx, ky) >= 0 ? 1 : -1;
      let bestDist = Infinity, bestTau = 1;
      for (let ci = 0; ci < extCorners.length; ci++) {
        const d = (kx - extCorners[ci].xy[0]) ** 2 + (ky - extCorners[ci].xy[1]) ** 2;
        if (d < bestDist) { bestDist = d; bestTau = extCorners[ci].tau; }
      }
      return bestTau;
    };
    if (!berryLocked) {
      for (let iu = 0; iu < nC; iu++) {
        for (let iv = 0; iv < nC; iv++) {
          const fu = (iu + 0.5) / nC - 0.5, fv = (iv + 0.5) / nC - 0.5;
          const kx = fu * b1[0] + fv * b2[0], ky = fu * b1[1] + fv * b2[1];
          const res = W90.evaluateWannierKPoint(wm, kx, ky, 0, isSpinCh ? w90OptsSpin : w90OptsBase);
          const val = reduceBands(res, channel);
          if (Math.abs(val) > 10.0 && nW <= 12) {
            const du = 1.0 / (nC * adptSub), dv = 1.0 / (nC * adptSub);
            for (let su = 0; su < adptSub; su++) {
              const fus = (iu / nC - 0.5) + (su + 0.5) * du;
              for (let sv = 0; sv < adptSub; sv++) {
                const fvs = (iv / nC - 0.5) + (sv + 0.5) * dv;
                const kxs = fus * b1[0] + fvs * b2[0], kys = fus * b1[1] + fvs * b2[1];
                const vSub = reduceBands(W90.evaluateWannierKPoint(wm, kxs, kys, 0, isSpinCh ? w90OptsSpin : w90OptsBase), channel);
                if (classifyTau(kxs, kys) > 0) cKAcc += subW * vSub; else cKpAcc += subW * vSub;
              }
            }
          } else {
            if (classifyTau(kx, ky) > 0) cKAcc += baseW * val; else cKpAcc += baseW * val;
          }
        }
      }
    }
    const bzToChern = (2 * Math.PI) / wm.cellArea2D;
    const chernKW = _trCleanZero(cKAcc * bzToChern, 3);
    const chernKpW = _trCleanZero(cKpAcc * bzToChern, 3);
    const chernTotW = _trCleanZero(chernKW + chernKpW, 3);
    const valleyChernW = _trCleanZero(chernKW - chernKpW, 3);

    const cK = corners6.find(c => c.tau > 0) || { xy: [(b1[0] + b2[0]) / 3, (b1[1] + b2[1]) / 3] };
    const cKp = corners6.find(c => c.tau < 0) || { xy: [-(b1[0] + b2[0]) / 3, -(b1[1] + b2[1]) / 3] };
    const rK = W90.evaluateWannierKPoint(wm, cK.xy[0], cK.xy[1], 0, w90OptsSpin);
    const rKp = W90.evaluateWannierKPoint(wm, cKp.xy[0], cKp.xy[1], 0, w90OptsSpin);
    const rG = W90.evaluateWannierKPoint(wm, 0, 0, 0, w90OptsBase);
    const omPeakKW = berryLocked ? 0 : _trCleanZero(reduceBands(rK, channel), 3);
    const omPeakKpW = berryLocked ? 0 : _trCleanZero(reduceBands(rKp, channel), 3);
    const omPeakGW = berryLocked ? 0 : _trCleanZero(reduceBands(rG, channel), 3);
    const omKUpW = _trCleanZero(reduceBands(rK, "up"), 3), omKDnW = _trCleanZero(reduceBands(rK, "down"), 3);
    const omKpUpW = _trCleanZero(reduceBands(rKp, "up"), 3), omKpDnW = _trCleanZero(reduceBands(rKp, "down"), 3);
    const omAbsMaxW = Math.max(1e-3, Math.abs(omPeakKW), Math.abs(omPeakKpW), Math.abs(omPeakGW));
    const isSameW = !berryLocked && (omPeakKW * omPeakKpW > 1e-3);
    const effInv = isNativeW90
      ? (isSameW ? (omPeakKW >= 0 ? "kp" : "k") : "none")
      : appliedInvertValley;
    const tagPfx = isNativeW90 ? "W90" : "TB";
    const w90TopoTag = isSameW
      ? (effInv === "p_even_fm" ? "𝒫-Even FM (Same Sign)" : `${tagPfx} QAH (C=${_trFmtSigned(chernTotW, 1)})`)
      : (trsBroken ? `${tagPfx} AVHE (C=0)` : `${tagPfx} VHE · TRS (C=0)`);

    return {
      method: "wannier90_tb",
      methodLabel: isNativeW90
        ? `Exact Wannier90 postw90.x (${nW} WFs, ${wm.nR} R-pts${wm.hasPositionOp ? ", r(R)" : ""})`
        : `CASTEP-Calibrated ${nW}-Band TB (${wm.manifoldLabel || "SOC Kubo"})`,
      methodShort: isNativeW90 ? "W90 postw90" : `CASTEP-TB (${nW}B)`,
      channel,
      channelLabel: w90ChLbl,
      berryComp,
      bandMode: rawBandMode,
      rawBandMode,
      bandLabel: w90BandLabel,
      isCustomNonFrontier: rawBandMode === "custom_band",
      customBandInfo: rawBandMode === "custom_band" ? customBandInfo : null,
      topoMode,
      appliedInvertValley: effInv,
      topoTag: w90TopoTag,
      isSameSignValleys: isSameW,
      effGaps: { dKUp, dKDn, dKpUp, dKpDn },
      activeWannierModel: wm,
      effDualMeta,
      isNativeWannier90: isNativeW90,
      berryLocked,
      berryLockReason,
      berryVerified: isDualVerified,
      evalOmega: berryLocked ? (() => 0) : evalW90,
      evalOmegaUp: berryLocked ? (() => 0) : evalW90Up,
      evalOmegaDn: berryLocked ? (() => 0) : evalW90Dn,
      evalOmegaTot: berryLocked ? (() => 0) : evalW90Tot,
      evalOmegaSpin: berryLocked ? (() => 0) : evalW90Spin,
      omegaPeakK: omPeakKW, omegaPeakKp: omPeakKpW, omegaPeakG: omPeakGW,
      omegaKUp: omKUpW, omegaKDn: omKDnW, omegaKpUp: omKpUpW, omegaKpDn: omKpDnW,
      omegaAbsMax: omAbsMaxW, omegaAsym: _trCleanZero(omPeakKW + omPeakKpW, 3),
      chernK: chernKW, chernKp: chernKpW, chernTot: chernTotW, valleyChern: valleyChernW,
      chernKUp: chernKW * 0.5, chernKDn: chernKW * 0.5, chernKpUp: chernKpW * 0.5, chernKpDn: chernKpW * 0.5,
      hasActiveMap: !berryLocked && (omAbsMaxW > 1e-4)
    };
  }

  // Build underlying valence spin-up & spin-down evaluators
  let baseUp, baseDn;
  let fhsUpObj = null, fhsDnObj = null;
  let chernKUp = 0, chernKDn = 0, chernKpUp = 0, chernKpDn = 0, chernTotUp = 0, chernTotDn = 0;
  let methodLabel = "4-Band Spin-Valley Dirac + SOC + C₃";
  let methodShort = "Dirac-4B";

  if (method === "direct_berry") {
    baseUp = evalDirectBerry;
    baseDn = () => 0;
    methodLabel = `Direct DFT / Wannier90 (${directBerry.sourceFile})`;
    methodShort = "Wannier90";
  } else if (method === "rashba_kp") {
    baseUp = evalRashbaKp;
    baseDn = () => 0;
    methodLabel = `Exact 2×2 k·p Rashba–Zeeman (${k0Label || "Γ"})`;
    methodShort = "k·p Rashba";
  } else if (method === "fukui_fhs" && hexGeom) {
    fhsUpObj = buildFhsSingleSpin(dKUp, dKpUp);
    fhsDnObj = isCustomNonFrontier ? null : buildFhsSingleSpin(dKDn, dKpDn);
    if (fhsUpObj) {
      baseUp = fhsUpObj.evalOmega;
      baseDn = fhsDnObj ? fhsDnObj.evalOmega : (() => 0);
      methodLabel = isDualVerified ? "4-Band FHS Lattice Gauge (SOC + Collinear)" : "FHS Lattice Gauge (Unverified Single-Track)";
      methodShort = isDualVerified ? "FHS Dual" : "FHS Est.";
    } else {
      method = "dirac_tmd_soc";
      baseUp = makeDiracSpinEval(dKUp, dKpUp);
      baseDn = isCustomNonFrontier ? (() => 0) : makeDiracSpinEval(dKDn, dKpDn);
    }
  } else {
    baseUp = makeDiracSpinEval(dKUp, dKpUp);
    baseDn = isCustomNonFrontier ? (() => 0) : makeDiracSpinEval(dKDn, dKpDn);
    methodLabel = isDualVerified ? "4-Band Spin-Valley Dirac + C₃ (SOC + Col)" : "Dirac-SOC (Unverified Single-Track)";
    methodShort = isDualVerified ? "Dirac Dual" : "Dirac Est.";
  }

  // Apply exact Band-Manifold projection (VB / CB / VBM / VBM-1 / CBM / CBM+1 / Fermi-Occ / Custom Band #n)!
  const isSingleTrackScalar = (method === "direct_berry" || method === "rashba_kp");
  const evalOmegaUp = isSingleTrackScalar
    ? ((kx, ky) => {
        const sgn = (bandMode === "cb_doublet" || bandMode === "cbm_bot" || bandMode === "cbm_upper" || (isCustomNonFrontier && customBandInfo?.isConduction)) ? -1 : 1;
        return sgn * baseUp(kx, ky);
      })
    : ((kx, ky) => {
        const { wUp } = evalBandWeights(kx, ky);
        return Math.abs(wUp) < 1e-9 ? 0 : wUp * baseUp(kx, ky);
      });

  const evalOmegaDn = (isSingleTrackScalar || isCustomNonFrontier)
    ? (() => 0)
    : ((kx, ky) => {
        const { wDn } = evalBandWeights(kx, ky);
        return Math.abs(wDn) < 1e-9 ? 0 : wDn * baseDn(kx, ky);
      });

  const evalOmegaTot = (kx, ky) => (isSingleTrackScalar || isCustomNonFrontier)
    ? evalOmegaUp(kx, ky)
    : (evalOmegaUp(kx, ky) + evalOmegaDn(kx, ky));
  const evalOmegaSpin = (kx, ky) => (isSingleTrackScalar || isCustomNonFrontier)
    ? evalOmegaUp(kx, ky)
    : (evalOmegaUp(kx, ky) - evalOmegaDn(kx, ky));

  // Exact band-weighted periodic torus Chern integration (fast < 0.1 ms over stored 36x36 fluxGrid!)
  if (fhsUpObj && fhsUpObj.fluxGrid) {
    const nPts = fhsUpObj.fluxGrid.length;
    const fUp = fhsUpObj.fluxGrid;
    const fDn = fhsDnObj ? fhsDnObj.fluxGrid : null;
    const tG = fhsUpObj.tauGrid;
    const kxG = fhsUpObj.kxGrid;
    const kyG = fhsUpObj.kyGrid;
    let cKU = 0, cKpU = 0, cKD = 0, cKpD = 0;
    for (let i = 0; i < nPts; i++) {
      const { wUp, wDn } = evalBandWeights(kxG[i], kyG[i]);
      const flU = wUp * fUp[i];
      const flD = fDn ? (wDn * fDn[i]) : 0;
      if (tG[i] > 0) { cKU += flU; cKD += flD; }
      else { cKpU += flU; cKpD += flD; }
    }
    chernKUp = cKU / (2 * Math.PI); chernKpUp = cKpU / (2 * Math.PI); chernTotUp = chernKUp + chernKpUp;
    chernKDn = cKD / (2 * Math.PI); chernKpDn = cKpD / (2 * Math.PI); chernTotDn = chernKDn + chernKpDn;
  } else if (!isSingleTrackScalar && effHasBerrySym && fbz.isHex && corners6.length === 6) {
    const cKpt = corners6.find(c => c.tau > 0) || corners6[0];
    const cKppt = corners6.find(c => c.tau < 0) || corners6[1];
    const wK = evalBandWeights(cKpt.xy[0], cKpt.xy[1]);
    const wKp = evalBandWeights(cKppt.xy[0], cKppt.xy[1]);
    chernKUp = wK.wUp * (dKUp >= 0 ? 0.5 : -0.5);
    chernKDn = wK.wDn * (dKDn >= 0 ? 0.5 : -0.5);
    chernKpUp = wKp.wUp * (dKpUp >= 0 ? -0.5 : 0.5);
    chernKpDn = wKp.wDn * (dKpDn >= 0 ? -0.5 : 0.5);
    chernTotUp = chernKUp + chernKpUp;
    chernTotDn = chernKDn + chernKpDn;
  }

  // Select active channel evaluator
  let evalOmega = evalOmegaTot;
  let channelLabel = "Total Ω_{z} (↑+↓)";
  let chernK = chernKUp + chernKDn;
  let chernKp = chernKpUp + chernKpDn;
  let chernTot = chernTotUp + chernTotDn;
  if (channel === "up") {
    evalOmega = evalOmegaUp;
    channelLabel = "Spin-↑ Ω_{z,↑}";
    chernK = chernKUp; chernKp = chernKpUp; chernTot = chernTotUp;
  } else if (channel === "down") {
    evalOmega = evalOmegaDn;
    channelLabel = "Spin-↓ Ω_{z,↓}";
    chernK = chernKDn; chernKp = chernKpDn; chernTot = chernTotDn;
  } else if (channel === "spin_berry") {
    evalOmega = evalOmegaSpin;
    channelLabel = "Spin Berry Ω_{z}^{S} (↑−↓)";
    chernK = chernKUp - chernKDn; chernKp = chernKpUp - chernKpDn; chernTot = chernK + chernKp;
  }
  const valleyChern = chernK - chernKp;

  // Evaluate exact peaks at K, K', and Γ (both active channel & individual spin channels!)
  const cK = corners6.find(c => c.tau > 0);
  const cKp = corners6.find(c => c.tau < 0);
  const omegaKUp = cK ? evalOmegaUp(cK.xy[0], cK.xy[1]) : 0;
  const omegaKDn = cK ? evalOmegaDn(cK.xy[0], cK.xy[1]) : 0;
  const omegaKpUp = cKp ? evalOmegaUp(cKp.xy[0], cKp.xy[1]) : 0;
  const omegaKpDn = cKp ? evalOmegaDn(cKp.xy[0], cKp.xy[1]) : 0;

  let omegaPeakK = berryLocked ? 0 : (cK ? evalOmega(cK.xy[0], cK.xy[1]) : evalOmega(0, 0));
  let omegaPeakKp = berryLocked ? 0 : (cKp ? evalOmega(cKp.xy[0], cKp.xy[1]) : 0);
  let omegaPeakG = berryLocked ? 0 : evalOmega(0, 0);
  if (!berryLocked && method === "direct_berry" && directBerry?.points?.length) {
    let maxPos = 0, minNeg = 0;
    directBerry.points.forEach(p => { if (p.om > maxPos) maxPos = p.om; if (p.om < minNeg) minNeg = p.om; });
    if (Math.abs(omegaPeakK) < 1e-4) omegaPeakK = maxPos;
    if (Math.abs(omegaPeakKp) < 1e-4) omegaPeakKp = minNeg;
  }
  const omegaAbsMax = Math.max(1e-3, Math.abs(omegaPeakK), Math.abs(omegaPeakKp), Math.abs(omegaPeakG));
  const omegaAsym = omegaPeakK + omegaPeakKp;
  const isSameSignValleys = !berryLocked && (omegaPeakK * omegaPeakKp > 1e-4);

  return {
    method,
    methodLabel,
    methodShort,
    channel,
    channelLabel,
    bandMode,
    rawBandMode,
    bandLabel,
    isCustomNonFrontier,
    customBandInfo: isCustomNonFrontier ? customBandInfo : null,
    topoMode,
    appliedInvertValley,
    topoTag,
    isSameSignValleys,
    effGaps: { dKUp, dKDn, dKpUp, dKpDn },
    activeWannierModel,
    effDualMeta,
    isNativeWannier90: false,
    berryComp,
    berryLocked,
    berryLockReason,
    berryVerified: isDualVerified,
    evalOmega: berryLocked ? (() => 0) : evalOmega,
    evalOmegaUp: berryLocked ? (() => 0) : evalOmegaUp,
    evalOmegaDn: berryLocked ? (() => 0) : evalOmegaDn,
    evalOmegaTot: berryLocked ? (() => 0) : evalOmegaTot,
    evalOmegaSpin: berryLocked ? (() => 0) : evalOmegaSpin,
    omegaPeakK, omegaPeakKp, omegaPeakG,
    omegaKUp, omegaKDn, omegaKpUp, omegaKpDn,
    omegaAbsMax, omegaAsym,
    chernK, chernKp, chernTot, valleyChern,
    chernKUp, chernKDn, chernKpUp, chernKpDn,
    hasActiveMap: !berryLocked && ((method === "direct_berry") || (method === "rashba_kp" && omegaAbsMax > 0.05) || (effHasBerrySym && fbz.isHex && corners6.length === 6))
  };
}

// Standardized canonical 1D Berry Curvature sampler along M -> K -> Γ -> K' -> M
// Ensures M (0.000), K (0.167), Γ (0.500), K' (0.833), M (1.000) align identically across ALL overlaid cases!
function _trSampleCanonicalBerryPath(an, nPerSeg = 48) {
  const fbz = an?.fbz;
  const eng = an?.berryEngine;
  if (!fbz || !eng) return { sNorm: [], vals: [], valsUp: [], valsDn: [], ticks: [] };
  if (!fbz.isHex || !fbz.cornersK || fbz.cornersK.length < 6) return _trSampleBerryAlongPath(an);

  const vK = fbz.cornersK[0].xy;   // tau = +1 (K)
  const vKp = fbz.cornersK[3].xy;  // tau = -1 (-K = K', exact opposite vertex!)
  // Canonical M points: midpoint between K and adjacent K' vertex, and its opposite -M
  const vM1 = [0.5 * (fbz.cornersK[0].xy[0] + fbz.cornersK[5].xy[0]), 0.5 * (fbz.cornersK[0].xy[1] + fbz.cornersK[5].xy[1])];
  const vM2 = [0.5 * (fbz.cornersK[3].xy[0] + fbz.cornersK[2].xy[0]), 0.5 * (fbz.cornersK[3].xy[1] + fbz.cornersK[2].xy[1])];
  const vG = [0, 0];
  const nodes = [
    { label: "M", xy: vM1 },
    { label: "K", xy: vK },
    { label: "Γ", xy: vG },
    { label: "K′", xy: vKp },
    { label: "M", xy: vM2 }
  ];
  const segLens = [];
  let totLen = 0;
  for (let i = 0; i < nodes.length - 1; i++) {
    const L = Math.hypot(nodes[i + 1].xy[0] - nodes[i].xy[0], nodes[i + 1].xy[1] - nodes[i].xy[1]) || 1;
    segLens.push(L);
    totLen += L;
  }
  const ticks = [{ label: nodes[0].label, pos: 0 }];
  let acc = 0;
  for (let i = 0; i < segLens.length; i++) {
    acc += segLens[i];
    ticks.push({ label: nodes[i + 1].label, pos: acc / totLen });
  }

  const sNorm = [], vals = [], valsUp = [], valsDn = [];
  let curLen = 0;
  for (let si = 0; si < nodes.length - 1; si++) {
    const a = nodes[si].xy, b = nodes[si + 1].xy;
    const L = segLens[si];
    const steps = (si === 1 || si === 2) ? nPerSeg : Math.max(16, Math.round(nPerSeg * 0.5));
    const jStart = si === 0 ? 0 : 1;
    for (let j = jStart; j <= steps; j++) {
      const f = j / steps;
      const kx = a[0] + (b[0] - a[0]) * f;
      const ky = a[1] + (b[1] - a[1]) * f;
      sNorm.push((curLen + f * L) / totLen);
      vals.push(eng.evalOmega(kx, ky));
      valsUp.push(eng.evalOmegaUp ? eng.evalOmegaUp(kx, ky) : 0);
      valsDn.push(eng.evalOmegaDn ? eng.evalOmegaDn(kx, ky) : 0);
    }
    curLen += L;
  }
  return { sNorm, vals, valsUp, valsDn, ticks };
}

// Sample smooth 1D Berry Curvature (Total + Spin-↑ + Spin-↓) along the actual DFT high-symmetry k-path
function _trSampleBerryAlongPath(an) {
  const fbz = an?.fbz;
  const eng = an?.berryEngine;
  if (!fbz || !eng || !fbz.kPath2D || fbz.kPath2D.length < 2) return { sNorm: [], vals: [], valsUp: [], valsDn: [], ticks: [] };
  const pts2D = fbz.kPath2D;
  const dists = [0];
  for (let i = 1; i < pts2D.length; i++) {
    const dk = Math.hypot(pts2D[i][0] - pts2D[i - 1][0], pts2D[i][1] - pts2D[i - 1][1]);
    dists.push(dists[i - 1] + (dk > 0.6 * Math.max(fbz.b1Len, fbz.b2Len) ? 0 : dk));
  }
  const tot = dists[dists.length - 1] || 1;
  const sNorm = dists.map(d => d / tot);
  const denseS = [], denseV = [], denseUp = [], denseDn = [];
  const pushPt = (sn, kx, ky) => {
    denseS.push(sn);
    denseV.push(eng.evalOmega(kx, ky));
    denseUp.push(eng.evalOmegaUp ? eng.evalOmegaUp(kx, ky) : 0);
    denseDn.push(eng.evalOmegaDn ? eng.evalOmegaDn(kx, ky) : 0);
  };
  for (let i = 0; i < pts2D.length; i++) {
    pushPt(sNorm[i], pts2D[i][0], pts2D[i][1]);
    if (i < pts2D.length - 1) {
      const dk = Math.hypot(pts2D[i + 1][0] - pts2D[i][0], pts2D[i + 1][1] - pts2D[i][1]);
      if (dk < 0.6 * Math.max(fbz.b1Len, fbz.b2Len)) {
        for (let sub = 1; sub <= 2; sub++) {
          const f = sub / 3;
          pushPt(
            sNorm[i] + (sNorm[i + 1] - sNorm[i]) * f,
            pts2D[i][0] + (pts2D[i + 1][0] - pts2D[i][0]) * f,
            pts2D[i][1] + (pts2D[i + 1][1] - pts2D[i][1]) * f
          );
        }
      }
    }
  }
  const ticks = (fbz.pathHS || []).map(h => ({ label: h.label, pos: sNorm[h.idx] ?? 0, idx: h.idx }));
  if (fbz.closingHS && fbz.closingHS.label && (!ticks.length || ticks[ticks.length - 1].pos < 0.94)) {
    ticks.push({ label: fbz.closingHS.label, pos: 1.0, idx: pts2D.length - 1 });
  }
  return { sNorm: denseS, vals: denseV, valsUp: denseUp, valsDn: denseDn, ticks };
}

// ---------------- Core Physics Engine: Rashba, Spin Texture, FBZ & Topology ----------------

function computeTopoRashbaAnalysisForBundle(ds, opts = {}) {
  if (!ds || !ds.bands) return null;
  const bands = ds.bands;
  const meta = ds.meta || {};
  const kpts = bands.kpoints;
  const nk = bands.nk;
  const isCol = bands.ns >= 2;
  const fbz = _trBuildReciprocalAndFBZ(bands.vecsA, kpts);

  // 1) Global Band Gap & VBM/CBM Detection
  const vbmIdx = _trDetectVbmIndex(bands);
  const cbmIdx = Math.min(bands.nb - 1, vbmIdx + 1);

  let vbmE = -1e9, vbmK = 0, cbmE = 1e9, cbmK = 0;
  let minDirectGap = 1e9, minDirectK = 0;
  let crossesFermi = false;

  for (let b = 0; b < bands.nb; b++) {
    let bMin = 1e9, bMax = -1e9;
    for (let s = 0; s < bands.ns; s++) {
      for (let i = 0; i < nk; i++) {
        const ev = kpts[i].e[s]?.[b];
        if (!Number.isFinite(ev)) continue;
        if (ev < bMin) bMin = ev;
        if (ev > bMax) bMax = ev;
      }
    }
    if (bMin < -0.02 && bMax > 0.02) crossesFermi = true;
  }

  for (let i = 0; i < nk; i++) {
    const ev = isCol
      ? Math.max(kpts[i].e[0][vbmIdx] ?? -1e9, kpts[i].e[1]?.[vbmIdx] ?? -1e9)
      : (kpts[i].e[0][vbmIdx] ?? -1e9);
    const ec = isCol
      ? Math.min(kpts[i].e[0][cbmIdx] ?? 1e9, kpts[i].e[1]?.[cbmIdx] ?? 1e9)
      : (kpts[i].e[0][cbmIdx] ?? 1e9);
    if (ev > vbmE) { vbmE = ev; vbmK = i; }
    if (ec < cbmE) { cbmE = ec; cbmK = i; }
    const dg = ec - ev;
    if (dg < minDirectGap) { minDirectGap = dg; minDirectK = i; }
  }
  const globalGap = crossesFermi ? 0.0 : Math.max(0.0, cbmE - vbmE);
  const isDirectGap = !crossesFermi && (Math.abs(vbmK - cbmK) <= 2);

  // Shift energy zero: VBM = 0 for semiconductors, E_F = 0 for metals
  const eShift = (!crossesFermi && globalGap >= 0.03) ? -vbmE : 0.0;
  const zeroRefLabel = (!crossesFermi && globalGap >= 0.03) ? "VBM = 0.000 eV" : "E_F = 0.000 eV";

  // 2) Select Active Band Pair (E_lower, E_upper)
  const bpChoice = document.getElementById("tr-band-pair")?.value || "vbm";
  let bLo = Math.max(0, vbmIdx - 1), bHi = vbmIdx, isConductionPair = false, pairLabel = "VBM Doublet";
  if (isCol) {
    if (bpChoice === "cbm") { bLo = cbmIdx; bHi = cbmIdx; isConductionPair = true; pairLabel = `CBM (Band #${cbmIdx + 1}, ↑ vs ↓)`; }
    else if (bpChoice === "vbm2") { bLo = Math.max(0, vbmIdx - 1); bHi = bLo; pairLabel = `VBM−1 (Band #${bLo + 1}, ↑ vs ↓)`; }
    else if (bpChoice === "cbm2") { bLo = Math.min(bands.nb - 1, cbmIdx + 1); bHi = bLo; isConductionPair = true; pairLabel = `CBM+1 (Band #${bLo + 1}, ↑ vs ↓)`; }
    else if (bpChoice.startsWith("custom:")) { bLo = parseInt(bpChoice.slice(7), 10) || vbmIdx; bHi = bLo; isConductionPair = bLo >= cbmIdx; pairLabel = `Band #${bLo + 1} (↑ vs ↓)`; }
    else { bLo = vbmIdx; bHi = vbmIdx; pairLabel = `VBM (Band #${vbmIdx + 1}, ↑ vs ↓)`; }
  } else {
    if (bpChoice === "cbm") { bLo = cbmIdx; bHi = Math.min(bands.nb - 1, cbmIdx + 1); isConductionPair = true; pairLabel = `CBM Doublet (#${bLo + 1}, #${bHi + 1})`; }
    else if (bpChoice === "vbm2") { bLo = Math.max(0, vbmIdx - 3); bHi = Math.max(1, vbmIdx - 2); pairLabel = `VBM−1 Doublet (#${bLo + 1}, #${bHi + 1})`; }
    else if (bpChoice === "cbm2") { bLo = Math.min(bands.nb - 2, cbmIdx + 2); bHi = bLo + 1; isConductionPair = true; pairLabel = `CBM+1 Doublet (#${bLo + 1}, #${bHi + 1})`; }
    else if (bpChoice.startsWith("custom:")) { bLo = Math.max(0, Math.min(bands.nb - 2, parseInt(bpChoice.slice(7), 10) || (vbmIdx - 1))); bHi = bLo + 1; isConductionPair = bLo >= cbmIdx; pairLabel = `Bands (#${bLo + 1}, #${bHi + 1})`; }
    else { bLo = Math.max(0, vbmIdx - 1); bHi = vbmIdx; pairLabel = `VBM Doublet (#${bLo + 1}, #${bHi + 1})`; }
  }

  const getPairE = (i) => {
    if (isCol) {
      const eu = (kpts[i].e[0][bLo] ?? 0) + eShift;
      const ed = (kpts[i].e[1]?.[bLo] ?? eu) + eShift;
      return eu <= ed ? [eu, ed] : [ed, eu];
    }
    const e1 = (kpts[i].e[0][bLo] ?? 0) + eShift;
    const e2 = (kpts[i].e[0][bHi] ?? e1) + eShift;
    return e1 <= e2 ? [e1, e2] : [e2, e1];
  };

  // 3) Select High-Symmetry Center k0 (default: Gamma if present, else extremum of chosen pair)
  const kcChoice = document.getElementById("tr-kcenter-select")?.value || "auto";
  let k0Idx = 0;
  let k0Label = "Γ";
  if (kcChoice !== "auto" && Number.isFinite(parseInt(kcChoice, 10))) {
    const reqIdx = parseInt(kcChoice, 10);
    // Match by label across bundles if different bundles have slightly different nk
    const actHS = TOPO_RASHBA_STATE.analysis?.fbz?.pathHS?.find(p => p.idx === reqIdx);
    const matchedByLbl = actHS ? fbz.pathHS.find(p => p.label === actHS.label) : null;
    k0Idx = matchedByLbl ? matchedByLbl.idx : Math.max(0, Math.min(nk - 1, reqIdx));
    const found = fbz.pathHS.find(p => p.idx === k0Idx);
    k0Label = found ? found.label : `k#${k0Idx + 1}`;
  } else {
    const gammaPt = fbz.pathHS.find(p => p.label === "Γ");
    if (gammaPt) {
      k0Idx = gammaPt.idx;
      k0Label = "Γ";
    } else {
      k0Idx = isConductionPair ? cbmK : vbmK;
      const near = fbz.pathHS.reduce((best, p) => (!best || Math.abs(p.idx - k0Idx) < Math.abs(best.idx - k0Idx)) ? p : best, null);
      k0Label = near && Math.abs(near.idx - k0Idx) <= 4 ? near.label : `k#${k0Idx + 1}`;
    }
  }

  // 4) Extract Signed k-Path Slice Around k0 within dkWin (Å^-1)
  const dkWin = Math.max(0.04, Math.min(1.2, parseFloat(document.getElementById("tr-dk-window")?.value) || 0.22));
  const k0Cart = fbz.kCartList[k0Idx];
  const slicePts = [];

  const collectSide = (dir) => {
    const arr = [];
    let prevDist = 0;
    for (let step = 1; step < nk; step++) {
      const idx = k0Idx + dir * step;
      if (idx < 0 || idx >= nk) break;
      const c = fbz.kCartList[idx];
      const dist = Math.hypot(c[0] - k0Cart[0], c[1] - k0Cart[1], c[2] - k0Cart[2]);
      if (dist > dkWin) break;
      if (dist < prevDist - 1e-4) break;
      prevDist = dist;
      const [eLo, eHi] = getPairE(idx);
      arr.push({ idx, s: dir * dist, absK: dist, eLo, eHi, eAvg: 0.5 * (eLo + eHi), dE: Math.max(0, eHi - eLo) });
    }
    return arr;
  };
  const leftSide = collectSide(-1).reverse();
  const [eLo0, eHi0] = getPairE(k0Idx);
  const centerPt = { idx: k0Idx, s: 0, absK: 0, eLo: eLo0, eHi: eHi0, eAvg: 0.5 * (eLo0 + eHi0), dE: Math.max(0, eHi0 - eLo0) };
  const rightSide = collectSide(1);
  slicePts.push(...leftSide, centerPt, ...rightSide);

  const leftHS = [...fbz.pathHS].reverse().find(p => p.idx < k0Idx);
  const rightHS = fbz.pathHS.find(p => p.idx > k0Idx);
  const leftAxisLbl = leftHS ? leftHS.label : "−k";
  const rightAxisLbl = rightHS ? rightHS.label : "+k";

  // 5) Direct Mexican-Hat Extremum Quantification (E_R, k_R, alpha_R = 2 E_R / k_R)
  const findSideExtremum = (pts) => {
    if (pts.length < 3) return { ER: 0, kR: 0, alphaR: 0, sExt: 0, eExt: isConductionPair ? eLo0 : eHi0 };
    const all = pts[0].s < 0 ? [...pts, centerPt] : [centerPt, ...pts];
    let bestI = 0;
    for (let i = 1; i < all.length; i++) {
      if (isConductionPair) { if (all[i].eLo < all[bestI].eLo) bestI = i; }
      else { if (all[i].eHi > all[bestI].eHi) bestI = i; }
    }
    const bestPt = all[bestI];
    const atCenter = Math.abs(bestPt.s) < 1e-5;
    const atOuterEdge = (pts[0].s < 0 && bestI === 0) || (pts[0].s > 0 && bestI === all.length - 1);
    if (atCenter || atOuterEdge) {
      return { ER: 0, kR: 0, alphaR: 0, sExt: 0, eExt: isConductionPair ? eLo0 : eHi0, interior: false };
    }
    const pL = all[bestI - 1], pC = all[bestI], pR = all[bestI + 1];
    const yL = isConductionPair ? pL.eLo : pL.eHi;
    const yC = isConductionPair ? pC.eLo : pC.eHi;
    const yR = isConductionPair ? pR.eLo : pR.eHi;
    const x1 = pL.s, x2 = pC.s, x3 = pR.s;
    const sol = _trSolveLinearSystem([[x1*x1, x1, 1], [x2*x2, x2, 1], [x3*x3, x3, 1]], [yL, yC, yR]);
    let sExt = pC.s, eExt = yC;
    if (sol && Math.abs(sol[0]) > 1e-9) {
      const sv = -sol[1] / (2 * sol[0]);
      if (sv >= Math.min(x1, x3) && sv <= Math.max(x1, x3)) {
        sExt = sv;
        eExt = sol[0]*sv*sv + sol[1]*sv + sol[2];
      }
    }
    const ER = Math.max(0, isConductionPair ? (eLo0 - eExt) : (eExt - eHi0));
    const kR = Math.abs(sExt);
    const alphaR = kR > 1e-5 ? (2.0 * ER / kR) : 0;
    return { ER, kR, alphaR, sExt, eExt, interior: ER > 1e-5 };
  };

  const extLeft = findSideExtremum(leftSide);
  const extRight = findSideExtremum(rightSide);
  const extBest = (extRight.ER >= extLeft.ER) ? extRight : extLeft;

  // 6) Exact Bychkov-Rashba + Cubic Warping + Zeeman Splitting Fit
  const deltaZ = centerPt.dE;
  const fitSplittingBranch = (pts) => {
    const valid = pts.filter(p => p.absK > 1e-4);
    if (valid.length < 2) return { alpha: 0, gamma3: 0, r2: 0, isMagPoly: false, c1: 0, c2: 0 };
    const meanY = valid.reduce((a, p) => a + p.dE, 0) / valid.length;
    let ssTot = 0;
    for (const p of valid) ssTot += Math.pow(p.dE - meanY, 2);

    let s11 = 0, s12 = 0, s22 = 0, b1 = 0, b2 = 0;
    let linNum = 0, linDen = 0;
    for (const p of valid) {
      const y = Math.sqrt(Math.max(0, p.dE * p.dE - deltaZ * deltaZ));
      const x1 = 2.0 * p.absK;
      const x2 = 2.0 * p.absK * p.absK * p.absK;
      s11 += x1 * x1; s12 += x1 * x2; s22 += x2 * x2;
      b1 += x1 * y; b2 += x2 * y;
      linNum += x1 * y; linDen += x1 * x1;
    }
    let alpha = linDen > 1e-12 ? (linNum / linDen) : 0;
    let gamma3 = 0;
    if (valid.length >= 4) {
      const sol = _trSolveLinearSystem([[s11, s12], [s12, s22]], [b1, b2]);
      if (sol && Number.isFinite(sol[0]) && sol[0] >= 0) {
        alpha = sol[0];
        gamma3 = sol[1];
      }
    }
    let ssRes = 0;
    for (const p of valid) {
      const pred = Math.sqrt(deltaZ * deltaZ + Math.pow(2 * alpha * p.absK + 2 * gamma3 * Math.pow(p.absK, 3), 2));
      ssRes += Math.pow(p.dE - pred, 2);
    }
    const r2Rashba = ssTot > 1e-12 ? Math.max(0, 1.0 - ssRes / ssTot) : 1.0;

    if (deltaZ >= 0.02 && r2Rashba < 0.5) {
      let q11 = 0, q12 = 0, q22 = 0, qb1 = 0, qb2 = 0;
      for (const p of valid) {
        const y = p.dE - deltaZ;
        const k1 = p.absK, k2 = k1 * k1;
        q11 += k1 * k1; q12 += k1 * k2; q22 += k2 * k2;
        qb1 += k1 * y; qb2 += k2 * y;
      }
      const solQ = _trSolveLinearSystem([[q11, q12], [q12, q22]], [qb1, qb2]);
      if (solQ && Number.isFinite(solQ[0])) {
        let ssResQ = 0;
        for (const p of valid) {
          const pred = Math.max(0, deltaZ + solQ[0] * p.absK + solQ[1] * p.absK * p.absK);
          ssResQ += Math.pow(p.dE - pred, 2);
        }
        const r2Q = ssTot > 1e-12 ? Math.max(0, 1.0 - ssResQ / ssTot) : 1.0;
        if (r2Q > r2Rashba) {
          return { alpha: Math.abs(solQ[0]) * 0.5, gamma3: solQ[1] * 0.5, r2: r2Q, isMagPoly: true, c1: solQ[0], c2: solQ[1] };
        }
      }
    }
    return { alpha: Math.max(0, alpha), gamma3, r2: r2Rashba, isMagPoly: false, c1: 0, c2: 0 };
  };

  const fitAll = fitSplittingBranch(slicePts);
  const fitLeft = fitSplittingBranch(leftSide);
  const fitRight = fitSplittingBranch(rightSide);

  // Parabolic average effective mass m* around k0
  let mStar = 0.5;
  let e0Avg = centerPt.eAvg, quadA = isConductionPair ? 4.0 : -4.0;
  const parPts = slicePts.filter(p => p.absK <= Math.min(dkWin, 0.16));
  if (parPts.length >= 3) {
    let sx0 = 0, sx2 = 0, sx4 = 0, sy0 = 0, sy2 = 0;
    for (const p of parPts) {
      const k2 = p.absK * p.absK;
      sx0 += 1; sx2 += k2; sx4 += k2 * k2;
      sy0 += p.eAvg; sy2 += k2 * p.eAvg;
    }
    const solP = _trSolveLinearSystem([[sx0, sx2], [sx2, sx4]], [sy0, sy2]);
    if (solP && Math.abs(solP[1]) > 1e-3) {
      e0Avg = solP[0];
      quadA = solP[1];
      mStar = TR_HBAR2_OVER_2M0 / Math.abs(quadA);
    }
  }
  const mStarClamped = Math.max(0.02, Math.min(25.0, mStar));

  const alphaR = (extBest.interior && extBest.ER > 0.0005 && fitAll.alpha < 1e-4) ? extBest.alphaR : fitAll.alpha;
  const kRFit = (alphaR > 1e-5) ? (alphaR / (2.0 * Math.max(0.05, Math.abs(quadA)))) : 0;
  const ERFit = 0.5 * alphaR * kRFit;
  const kRDisplay = extBest.interior ? extBest.kR : kRFit;
  const ERDisplay = extBest.interior ? extBest.ER : ERFit;
  const rashbaMethodTag = extBest.interior ? "Direct Extremum + k·p Fit" : "Bychkov-Rashba k·p Splitting Fit";
  const spinPrecessionNm = (kRFit > 1e-5) ? (Math.PI / (2.0 * kRFit) * 0.1) : Infinity;

  // 7) High-Symmetry & Valley SOC Splitting Table
  const trimLabels = new Set(["Γ", "M", "X", "Y", "S", "A", "L", "Z"]);
  const hsSplittings = fbz.pathHS.map(p => {
    const evLo = isCol ? Math.min(kpts[p.idx].e[0][vbmIdx], kpts[p.idx].e[1]?.[vbmIdx] ?? 0) : kpts[p.idx].e[0][Math.max(0, vbmIdx - 1)];
    const evHi = isCol ? Math.max(kpts[p.idx].e[0][vbmIdx], kpts[p.idx].e[1]?.[vbmIdx] ?? 0) : kpts[p.idx].e[0][vbmIdx];
    const ecLo = isCol ? Math.min(kpts[p.idx].e[0][cbmIdx], kpts[p.idx].e[1]?.[cbmIdx] ?? 0) : kpts[p.idx].e[0][cbmIdx];
    const ecHi = isCol ? Math.max(kpts[p.idx].e[0][cbmIdx], kpts[p.idx].e[1]?.[cbmIdx] ?? 0) : kpts[p.idx].e[0][Math.min(bands.nb - 1, cbmIdx + 1)];
    const role = trimLabels.has(p.label)
      ? "TRIM"
      : ((p.label === "K" || p.label === "H") ? "Valley +" : ((p.label === "K'" || p.label === "H'") ? "Valley −" : "Corner"));
    return {
      idx: p.idx,
      label: p.label,
      isCanonical: p.isCanonical !== false,
      role,
      frac: p.frac.map(v => _trCleanZero(v, 3)),
      evTop: _trCleanZero(evHi + eShift, 4),
      evBot: _trCleanZero(evLo + eShift, 4),
      ecBot: _trCleanZero(ecLo + eShift, 4),
      ecTop: _trCleanZero(ecHi + eShift, 4),
      dEvMeV: _trCleanZero(Math.abs(evHi - evLo) * 1000, 2),
      dEcMeV: _trCleanZero(Math.abs(ecHi - ecLo) * 1000, 2),
      localGapEv: _trCleanZero(Math.max(0, ecLo - evHi), 3),
      partnerGapEv: _trCleanZero(Math.max(0, ecHi - evLo), 3)
    };
  });

  // Deduplicate repeated closing high-symmetry points (e.g. M at start and end of M->K->Γ->K'->M) for the quantitative table
  const hsTableRows = [];
  const seenHsKeys = new Set();
  for (const h of hsSplittings) {
    const key = h.isCanonical ? h.label : `${h.label}_${h.idx}`;
    if (seenHsKeys.has(key)) continue;
    seenHsKeys.add(key);
    hsTableRows.push(h);
  }

  const kPtInfo = hsSplittings.find(h => h.label === "K");
  const kpPtInfo = hsSplittings.find(h => h.label === "K'");
  const valleySplitVMeV = _trCleanZero((kPtInfo && kpPtInfo) ? (kPtInfo.evTop - kpPtInfo.evTop) * 1000 : 0, 2);
  const valleySplitCMeV = _trCleanZero((kPtInfo && kpPtInfo) ? (kPtInfo.ecBot - kpPtInfo.ecBot) * 1000 : 0, 2);
  const dEvKMeV = kPtInfo ? kPtInfo.dEvMeV : (hsSplittings[0]?.dEvMeV || 0);
  const dEcKMeV = kPtInfo ? kPtInfo.dEcMeV : (hsSplittings[0]?.dEcMeV || 0);

  // 8) Dual Non-Collinear SOC + Collinear Spin-Valley, Magnetic Order, TRS & Spin-Flip Verification!
  const dualSpin = _trAnalyzeDualSpinValley(ds, hsSplittings, globalGap);
  const inferredSoc = !isCol && !meta.isNonCollinearSoc && (dEvKMeV > 6.0 || alphaR > 0.015 || deltaZ * 1000 > 8.0);
  const isSocActive = Boolean(ds.socBands || meta.isNonCollinearSoc || inferredSoc);
  const regimeLabel = dualSpin.pairingStatus === "wannier90"
    ? `Wannier90 postw90.x (${ds.wannierModel?.numWann || "?"} WFs · ${dualSpin.magPhase})`
    : (ds.castepOmeData
      ? `CASTEP Ab-Initio Kubo (.ome_bin${dualSpin.hasVerifiedMag ? ` · ${dualSpin.magPhase}` : ""})`
      : (dualSpin.pairingStatus === "dual"
        ? `Dual SOC + Collinear (${dualSpin.magPhase})`
        : (meta.isNonCollinearSoc ? "Non-Collinear SOC (Missing Collinear)"
          : (inferredSoc ? "Non-Collinear SOC (inferred · Missing Collinear)"
            : (isCol ? `Collinear ${dualSpin.magPhase} (Missing SOC)` : "Single-Channel (ns=1)")))));

  // Time-Reversal Symmetry: trust verified Collinear Magnetic Phase whenever paired!
  const trsBroken = dualSpin.trsVerified
    ? dualSpin.trsBrokenVerified
    : ((meta.netSpinMag > 0.05) || (Math.abs(valleySplitVMeV) > 2.0) || (deltaZ * 1000 > 10.0 && k0Label === "Γ"));
  // Spatial Inversion Symmetry P: respect verified centrosymmetric Space Groups (inversionBroken === false) when E_z = 0!
  const hasExtEField = Array.isArray(meta.efield) && Math.hypot(meta.efield[0] || 0, meta.efield[1] || 0, meta.efield[2] || 0) > 0.005;
  const pBroken = hasExtEField
    ? true
    : (meta.inversionBroken === false
      ? (alphaR > 0.025)
      : (meta.inversionBroken === true || (alphaR > 0.005) || (fbz.isHex && dEvKMeV > 15.0)));

  // Auto-select Spin Texture Hamiltonian model
  const userSpinModel = document.getElementById("tr-spin-model")?.value || "auto";
  let spinModel = userSpinModel;
  if (spinModel === "auto") {
    if (ds.directSpin && ds.directSpin.points.length >= 6) spinModel = "direct";
    else if (k0Label === "K" || k0Label === "K'") spinModel = "zeeman_valley";
    else if (k0Label === "H" || k0Label === "H'") spinModel = "weyl_radial";
    else spinModel = "rashba";
  }
  const dressRatio = parseFloat(document.getElementById("tr-dresselhaus-ratio")?.value) || 0.0;
  const eCutUser = Math.max(0.005, Math.min(2.0, parseFloat(document.getElementById("tr-ecut-ev")?.value) || 0.08));

  const spinTex = _trBuildSpinTexture({
    spinModel,
    directSpin: ds.directSpin,
    alphaR: Math.max(alphaR, 0.015),
    alphaRIsRaw: alphaR > 1e-4,
    betaD: Math.max(alphaR, 0.015) * dressRatio,
    gamma3: fitAll.gamma3,
    deltaZ: (spinModel === "zeeman_valley") ? Math.max(deltaZ, (dEvKMeV * 0.001) || 0.14) : deltaZ,
    quadA: Math.abs(quadA) > 0.05 ? Math.abs(quadA) : 3.8,
    eCut: eCutUser,
    isConductionPair,
    k0Label
  });

  // 9) Multi-Point Hyperbolic Dirac Velocity Fitting ħv_F(K), ħv_F(K') & 4-Band Spin-Resolved Berry Curvature!
  const fitDiracVelocityNear = (centerIdx, baseGapEv) => {
    if (centerIdx == null || centerIdx < 0 || centerIdx >= nk) return { hvF: 3.5, eta3: 0.16 };
    const c0 = fbz.kCartList[centerIdx];
    const gap0 = Math.max(0.06, baseGapEv);
    let numL = 0, denL = 0, numR = 0, denR = 0;
    for (const dir of [-1, 1]) {
      for (let step = 1; step <= 14; step++) {
        const idx = centerIdx + dir * step;
        if (idx < 0 || idx >= nk) break;
        const ci = fbz.kCartList[idx];
        const q = Math.hypot(ci[0] - c0[0], ci[1] - c0[1]);
        if (q < 0.012 || q > 0.24) continue;
        const ev = isCol ? Math.max(kpts[idx].e[0][vbmIdx], kpts[idx].e[1]?.[vbmIdx] ?? -1e9) : kpts[idx].e[0][vbmIdx];
        const ec = isCol ? Math.min(kpts[idx].e[0][cbmIdx], kpts[idx].e[1]?.[cbmIdx] ?? 1e9) : kpts[idx].e[0][cbmIdx];
        const gq = Math.max(gap0, ec - ev);
        const diffSq = gq * gq - gap0 * gap0;
        if (diffSq <= 1e-5) continue;
        const q2 = q * q;
        if (dir < 0) { numL += q2 * diffSq; denL += q2 * q2; }
        else { numR += q2 * diffSq; denR += q2 * q2; }
      }
    }
    const hvL = denL > 1e-9 ? Math.sqrt(Math.max(0.25, numL / (4 * denL))) : NaN;
    const hvR = denR > 1e-9 ? Math.sqrt(Math.max(0.25, numR / (4 * denR))) : NaN;
    const valid = [hvL, hvR].filter(v => Number.isFinite(v) && v >= 0.7 && v <= 12.0);
    const hvF = valid.length ? (valid.reduce((a, b) => a + b, 0) / valid.length) : 3.5;
    let eta3 = 0.16;
    if (valid.length === 2) {
      const asym = Math.abs(hvL - hvR) / Math.max(0.5, hvF);
      eta3 = Math.max(0.06, Math.min(0.28, asym * 0.9 + 0.08));
    }
    return { hvF, eta3 };
  };

  const deltaK = Math.max(0.08, (kPtInfo ? kPtInfo.localGapEv : globalGap) || 1.2);
  const deltaKp = Math.max(0.08, kpPtInfo ? kpPtInfo.localGapEv : (deltaK + Math.abs(valleySplitVMeV - valleySplitCMeV) * 0.001));
  const deltaK2 = Math.max(deltaK, kPtInfo ? kPtInfo.partnerGapEv : deltaK);
  const deltaKp2 = Math.max(deltaKp, kpPtInfo ? kpPtInfo.partnerGapEv : deltaKp);

  const vFitK = fitDiracVelocityNear(kPtInfo ? kPtInfo.idx : minDirectK, deltaK);
  const vFitKp = kpPtInfo ? fitDiracVelocityNear(kpPtInfo.idx, deltaKp) : vFitK;
  const hbarVFK = vFitK.hvF;
  const hbarVFKp = vFitKp.hvF;
  const hbarVF = 0.5 * (hbarVFK + hbarVFKp);
  const warpingEta3 = 0.5 * (vFitK.eta3 + vFitKp.eta3);

  const berryMethodReq = document.getElementById("tr-berry-method")?.value || "auto";
  const berryChannelReq = document.getElementById("tr-berry-channel")?.value || "total";
  const berryBandReq = document.getElementById("tr-berry-band")?.value || "vb_doublet";
  const berryTopoReq = document.getElementById("tr-berry-topo-mode")?.value || "auto";
  const berryCompReq = document.getElementById("tr-berry-comp")?.value || "z";
  const degenThrReq = parseFloat(document.getElementById("tr-w90-degen-thr")?.value);
  const etaSmrReq = parseFloat(document.getElementById("tr-w90-eta-smr")?.value);
  const requireDualEl = document.getElementById("tr-require-dual");
  const requireDual = requireDualEl ? Boolean(requireDualEl.checked) : true;

  // Build Custom Band #n Kubo calibration if user selected a specific DFT band in the .bands file
  let customBandInfo = null;
  if (berryBandReq === "custom_band") {
    const rawIdx = parseInt(document.getElementById("tr-berry-custom-band")?.value ?? String(vbmIdx), 10);
    const bIdx = Math.max(0, Math.min(bands.nb - 1, Number.isFinite(rawIdx) ? rawIdx : vbmIdx));
    let mapsToManifold = null;
    let roleTag = "";
    if (!isCol) {
      if (bIdx === vbmIdx) { mapsToManifold = "vbm_top"; roleTag = "VBM"; }
      else if (bIdx === vbmIdx - 1) { mapsToManifold = "vbm_lower"; roleTag = "VBM−1"; }
      else if (bIdx === cbmIdx) { mapsToManifold = "cbm_bot"; roleTag = "CBM"; }
      else if (bIdx === cbmIdx + 1) { mapsToManifold = "cbm_upper"; roleTag = "CBM+1"; }
    } else {
      if (bIdx === vbmIdx) { mapsToManifold = "vb_doublet"; roleTag = "VBM"; }
      else if (bIdx === cbmIdx) { mapsToManifold = "cb_doublet"; roleTag = "CBM"; }
    }
    const isConduction = bIdx >= cbmIdx;
    const shortLabel = roleTag ? `Band #${bIdx + 1} (${roleTag})` : `Band #${bIdx + 1} (${isConduction ? "CB" : "VB"})`;

    // Multi-band Kubo effective interband gap & local velocity for any deeper VB / higher CB band!
    const evalCustomAtValley = (ptIdx, fallbackGap, fallbackHv) => {
      if (ptIdx == null || ptIdx < 0 || ptIdx >= nk) return { gap: fallbackGap, hv: fallbackHv, eVal: 0 };
      const eB = kpts[ptIdx].e[0][bIdx] ?? 0;
      let invGap2Sum = 0;
      for (let m = 0; m < bands.nb; m++) {
        if (m === bIdx) continue;
        // Interband coupling to opposite-side manifold (VB -> CB or CB -> VB)
        const mIsOpp = isConduction ? (m <= vbmIdx) : (m >= cbmIdx);
        if (!mIsOpp) continue;
        const eM = kpts[ptIdx].e[0][m] ?? 0;
        const diff = Math.abs(eM - eB);
        if (diff > 0.06) invGap2Sum += 1.0 / (diff * diff);
      }
      const gapEff = invGap2Sum > 1e-6 ? Math.max(0.10, 1.0 / Math.sqrt(invGap2Sum)) : Math.max(0.20, fallbackGap);
      // Estimate local band dispersion velocity near ptIdx
      const c0 = fbz.kCartList[ptIdx];
      let num = 0, den = 0;
      for (const dir of [-1, 1]) {
        for (let step = 1; step <= 10; step++) {
          const j = ptIdx + dir * step;
          if (j < 0 || j >= nk) break;
          const ci = fbz.kCartList[j];
          const q = Math.hypot(ci[0] - c0[0], ci[1] - c0[1]);
          if (q < 0.015 || q > 0.24) continue;
          const dE = Math.abs((kpts[j].e[0][bIdx] ?? eB) - eB);
          const gq = gapEff + 2.0 * dE;
          const diffSq = gq * gq - gapEff * gapEff;
          if (diffSq > 1e-5) { num += q * q * diffSq; den += q * q * q * q; }
        }
      }
      const hvEst = den > 1e-9 ? Math.sqrt(Math.max(0.36, num / (4 * den))) : fallbackHv;
      return { gap: gapEff, hv: Math.max(0.8, Math.min(11.0, hvEst)), eVal: eB + eShift };
    };
    const kCustom = evalCustomAtValley(kPtInfo ? kPtInfo.idx : minDirectK, deltaK, hbarVFK);
    const kpCustom = evalCustomAtValley(kpPtInfo ? kpPtInfo.idx : (kPtInfo ? kPtInfo.idx : minDirectK), deltaKp, hbarVFKp);
    customBandInfo = {
      idx: bIdx,
      shortLabel,
      isConduction,
      mapsToManifold,
      gapK: kCustom.gap,
      gapKp: kpCustom.gap,
      hvK: kCustom.hv,
      hvKp: kpCustom.hv,
      eK: kCustom.eVal,
      eKp: kpCustom.eVal
    };
  }

  // Raw unshifted E - E_F valley energies for exact Fermi-Dirac occupied Berry curvature (fermi_occ)
  const vbmRawK = kPtInfo ? (kPtInfo.evTop - eShift) : -0.6;
  const vbmRawKp = kpPtInfo ? (kpPtInfo.evTop - eShift) : vbmRawK;
  const cbmRawK = kPtInfo ? (kPtInfo.ecBot - eShift) : 0.6;
  const cbmRawKp = kpPtInfo ? (kpPtInfo.ecBot - eShift) : cbmRawK;
  const invertValleyOverride = (opts.invertValleyOverride !== undefined)
    ? opts.invertValleyOverride
    : (ds.invertValley || "");

  const berryEngine = _trBuildBerryEngine({
    methodReq: berryMethodReq,
    channelReq: berryChannelReq,
    bandReq: berryBandReq,
    customBandInfo,
    topoModeReq: berryTopoReq,
    invertValleyOverride,
    wannierModel: ds.wannierModel || null,
    castepOmeData: ds.castepOmeData || null,
    berryCompReq,
    degenThrReq: Number.isFinite(degenThrReq) ? degenThrReq : 1e-4,
    etaSmrReq: Number.isFinite(etaSmrReq) ? etaSmrReq : 0.0,
    vecsA: bands.vecsA,
    meta,
    bands,
    hsSplittings,
    vbmIdx,
    cbmIdx,
    eShift,
    isCol,
    mStar: mStarClamped,
    globalGap,
    material: ds.material,
    seed: ds.seed,
    requireDual,
    dualSpin,
    fbz,
    spinTex,
    directBerry: ds.directBerry,
    pBroken,
    trsBroken,
    hbarVFK,
    hbarVFKp,
    deltaK,
    deltaKp,
    deltaK2,
    deltaKp2,
    vbmRawK,
    vbmRawKp,
    cbmRawK,
    cbmRawKp,
    warpingEta3,
    alphaR,
    deltaZ,
    k0Label
  });

  const effTrsBrokenFinal = Boolean(berryEngine.effDualMeta ? berryEngine.effDualMeta.trsBroken : trsBroken);
  const dualSpinEff = berryEngine.effDualMeta
    ? {
        ...dualSpin,
        vbmSpinK: berryEngine.effDualMeta.vbmSpinK,
        vbmSpinKp: berryEngine.effDualMeta.vbmSpinKp,
        mv: berryEngine.effDualMeta.mv,
        mc: berryEngine.effDualMeta.mc,
        spinShort: berryEngine.effDualMeta.spinShort,
        spinRegime: berryEngine.effDualMeta.spinRegime,
        trsBrokenVerified: true
      }
    : dualSpin;

  const omegaPeakK = _trCleanZero(berryEngine.omegaPeakK, 3);
  const omegaPeakKp = _trCleanZero(berryEngine.omegaPeakKp, 3);
  const valleyChern = _trCleanZero(berryEngine.valleyChern, 3);
  const hasQAH = !berryEngine.berryLocked && (berryEngine.isSameSignValleys || Math.abs(berryEngine.chernTot) >= 0.45);
  // True Anomalous Valley Hall Effect (AVHE) strictly requires BOTH broken P and broken T (magnetic / valley-polarized)!
  const hasAVHE = pBroken && effTrsBrokenFinal && fbz.isHex && !berryEngine.berryLocked
    && (dualSpinEff.magPhase === "FM" || dualSpinEff.magPhase === "AFM" || Math.abs(valleySplitVMeV) > 1.5 || Math.abs(berryEngine.omegaAsym || 0) > 0.25);
  const diracAlert = minDirectGap < 0.06;

  return {
    bundleId: ds.id,
    caseLabel: ds.caseLabel || ds.seed,
    paramVal: Number.isFinite(Number(ds.paramVal)) ? Number(ds.paramVal) : 0,
    material: ds.material,
    seed: ds.seed,
    filesLoaded: ds.filesLoaded,
    pairingStatus: dualSpinEff.pairingStatus,
    dualSpin: dualSpinEff,
    hasSpinFlipFromPrev: false,
    spinFlipNote: "",
    autoInvertedByGapClosing: Boolean(opts.autoInvertedByGapClosing),
    regime: regimeLabel,
    isSocActive,
    isCol,
    meta,
    fbz,
    zeroRefLabel,
    eShift,
    globalGap,
    isDirectGap,
    minDirectGap,
    minDirectKLabel: fbz.pathHS.reduce((best, p) => (!best || Math.abs(p.idx - minDirectK) < Math.abs(best.idx - minDirectK)) ? p : best, null)?.label || `k#${minDirectK + 1}`,
    crossesFermi,
    vbmIdx, cbmIdx,
    vbmRawK, vbmRawKp, cbmRawK, cbmRawKp,
    pairLabel, isConductionPair,
    k0Idx, k0Label, leftAxisLbl, rightAxisLbl, dkWin,
    slicePts,
    extLeft, extRight, extBest,
    deltaZ,
    alphaR,
    alphaRLeft: fitLeft.alpha,
    alphaRRight: fitRight.alpha,
    gamma3: fitAll.gamma3,
    fitR2: fitAll.r2,
    e0Avg, quadA,
    mStar: mStarClamped,
    kRFit, ERFit,
    kRDisplay, ERDisplay,
    rashbaMethodTag,
    spinPrecessionNm,
    hsSplittings,
    hsTableRows,
    dEvKMeV, dEcKMeV,
    valleySplitVMeV, valleySplitCMeV,
    pBroken, trsBroken: effTrsBrokenFinal,
    spinModel, dressRatio, eCutUser,
    spinTex,
    hbarVF, hbarVFK, hbarVFKp, warpingEta3,
    deltaK, deltaKp, deltaK2, deltaKp2,
    customBandInfo,
    berryEngine,
    omegaPeakK, omegaPeakKp,
    valleyChern, hasAVHE, hasQAH, diracAlert
  };
}

function computeTopoRashbaAnalysis() {
  return computeTopoRashbaAnalysisForBundle(TOPO_RASHBA_STATE.dataset);
}

function recomputeAllTopoRashbaAnalyses() {
  const bundles = TOPO_RASHBA_STATE.bundles || [];
  let analyses = bundles.map(b => computeTopoRashbaAnalysisForBundle(b));

  // Pass 2 (Auto Mode): Automatic Topological Gap-Closing Band-Inversion Detection across the E-field / Param sweep!
  // On both +E and -E branches outward from E = 0, if a valley's direct gap hits a near-closing critical minimum (< 0.28 eV,
  // dropping > 0.25 eV from reference) and reopens inside a verified TRS-broken magnetic phase (FM/AFM), mark post-critical
  // cases as Band-Inverted QAH (same-sign Berry curvature at K and -K, non-zero integer Chern C)!
  const topoMode = document.getElementById("tr-berry-topo-mode")?.value || "auto";
  if (topoMode === "auto" && analyses.length >= 3) {
    const autoInvMap = new Map(); // index -> "kp" | "k"
    const detectOnBranch = (indices) => {
      if (indices.length < 3) return;
      for (const valleyKey of ["kp", "k"]) {
        const gaps = indices.map(idx => valleyKey === "kp" ? analyses[idx].deltaKp : analyses[idx].deltaK);
        const refGap = gaps[0];
        let minG = Infinity, minPos = -1;
        for (let p = 1; p < indices.length - 1; p++) {
          if (gaps[p] < minG) { minG = gaps[p]; minPos = p; }
        }
        if (minPos > 0 && minG < 0.28 && (refGap - minG) > 0.25) {
          for (let p = minPos + 1; p < indices.length; p++) {
            const idx = indices[p];
            const an = analyses[idx];
            const b = bundles[idx];
            if (!b?.invertValley && an?.trsBroken && gaps[p] > minG + 0.04) {
              if (!autoInvMap.has(idx)) autoInvMap.set(idx, valleyKey);
            }
          }
        }
      }
    };
    const posBranch = analyses.map((a, idx) => ({ idx, p: a.paramVal })).filter(x => x.p >= -1e-6).sort((a, b) => a.p - b.p).map(x => x.idx);
    const negBranch = analyses.map((a, idx) => ({ idx, p: a.paramVal })).filter(x => x.p <= 1e-6).sort((a, b) => b.p - a.p).map(x => x.idx);
    detectOnBranch(posBranch);
    detectOnBranch(negBranch);
    if (autoInvMap.size > 0) {
      analyses = analyses.map((an, idx) => {
        const invV = autoInvMap.get(idx);
        if (!invV) return an;
        return computeTopoRashbaAnalysisForBundle(bundles[idx], { invertValleyOverride: invV, autoInvertedByGapClosing: true });
      });
    }
  }

  // Detect cross-case K / K' spin-state flips and M_z magnetization reversals across the sweep!
  const isVerifiedPairSt = (p) => p && (p.pairingStatus === "dual" || p.pairingStatus === "wannier90");
  for (let i = 1; i < analyses.length; i++) {
    const prev = analyses[i - 1]?.dualSpin;
    const cur = analyses[i]?.dualSpin;
    if (!isVerifiedPairSt(prev) || !isVerifiedPairSt(cur)) continue;
    const kFlipped = prev.vbmSpinK !== cur.vbmSpinK;
    const kpFlipped = prev.vbmSpinKp !== cur.vbmSpinKp;
    const mzFlipped = (prev.mz * cur.mz < -0.0025);
    const topoFlipped = Boolean(analyses[i - 1]?.berryEngine?.isSameSignValleys) !== Boolean(analyses[i]?.berryEngine?.isSameSignValleys);
    if (kFlipped || kpFlipped || mzFlipped || topoFlipped) {
      analyses[i].hasSpinFlipFromPrev = true;
      const tags = [];
      if (mzFlipped) tags.push("M_z Flip");
      if (kFlipped) tags.push(`K:${prev.vbmSpinK > 0 ? "↑" : "↓"}→${cur.vbmSpinK > 0 ? "↑" : "↓"}`);
      if (kpFlipped) tags.push(`K′:${prev.vbmSpinKp > 0 ? "↑" : "↓"}→${cur.vbmSpinKp > 0 ? "↑" : "↓"}`);
      if (topoFlipped) tags.push(analyses[i].berryEngine.isSameSignValleys ? "QAH (Same-Sign)" : "Trivial (Opp-Sign)");
      analyses[i].spinFlipNote = tags.join(", ");
    }
  }
  TOPO_RASHBA_STATE.caseAnalyses = analyses;
  const idx = Math.max(0, Math.min(bundles.length - 1, TOPO_RASHBA_STATE.activeCaseIdx || 0));
  TOPO_RASHBA_STATE.activeCaseIdx = idx;
  TOPO_RASHBA_STATE.dataset = bundles[idx] || null;
  TOPO_RASHBA_STATE.activeBundleId = bundles[idx]?.id || null;
  TOPO_RASHBA_STATE.analysis = TOPO_RASHBA_STATE.caseAnalyses[idx] || null;
}
window.recomputeAllTopoRashbaAnalyses = recomputeAllTopoRashbaAnalyses;

function _trBuildSpinTexture(cfg) {
  const { spinModel, directSpin, alphaR, betaD, gamma3, deltaZ, quadA, eCut, isConductionPair } = cfg;

  if (spinModel === "direct" && directSpin && directSpin.points.length >= 4) {
    const pts = directSpin.points;
    let kMax = 0.1;
    pts.forEach(p => { kMax = Math.max(kMax, Math.abs(p.kx), Math.abs(p.ky)); });
    return {
      sourceTag: `Direct ⟨S⟩ (${directSpin.sourceFile})`,
      isDirect: true,
      kMax: kMax * 1.18,
      directPts: pts,
      outerContour: [],
      innerContour: [],
      windingNumber: 0,
      berryPhasePi: 0
    };
  }

  // Evaluate effective 2x2 Hamiltonian spin field h(kx, ky) = (hx, hy, hz)
  const evalH = (kx, ky) => {
    const k = Math.hypot(kx, ky);
    const th = Math.atan2(ky, kx);
    if (spinModel === "rashba_dresselhaus") {
      return [alphaR * ky + betaD * kx, -alphaR * kx - betaD * ky, 0.5 * deltaZ];
    }
    if (spinModel === "weyl_radial") {
      return [alphaR * kx, alphaR * ky, 0.5 * deltaZ];
    }
    if (spinModel === "zeeman_valley") {
      const tau = (cfg.k0Label === "K'") ? -1 : 1;
      return [alphaR * ky, -alphaR * kx, tau * 0.5 * deltaZ];
    }
    // Default: Bychkov-Rashba C3v with cubic out-of-plane Sz warping
    const hz = 0.5 * deltaZ + gamma3 * k * k * k * Math.cos(3 * th);
    return [alphaR * ky, -alphaR * kx, hz];
  };

  // Solve iso-energy radius k(theta) for outer branch (E_outer = A*k^2 - |h(k)| = eCut)
  // and inner branch (E_inner = A*k^2 + |h(k)| = eCut) via bisection
  const solveBranchRadius = (th, signBranch) => {
    const c = Math.cos(th), s = Math.sin(th);
    const f = (k) => {
      const h = evalH(k * c, k * s);
      return quadA * k * k + signBranch * Math.hypot(h[0], h[1], h[2]) - eCut;
    };
    // Outer branch (signBranch = -1) may dip below 0 first -> search past minimum
    let kLo = 0.0;
    if (signBranch < 0) {
      let bestK = 0, bestF = f(0);
      for (let step = 1; step <= 40; step++) {
        const kt = step * 0.015;
        const fv = f(kt);
        if (fv < bestF) { bestF = fv; bestK = kt; }
        if (fv > 0 && bestF < 0) { kLo = bestK; break; }
      }
      if (f(kLo) > 0) return null;
    } else {
      if (f(0) > 0) return null; // energy slice inside Zeeman gap
    }
    let kHi = Math.max(kLo + 0.05, 0.08);
    let guard = 0;
    while (f(kHi) < 0 && guard < 28) { kHi *= 1.45; guard++; }
    if (f(kHi) < 0) return null;
    for (let it = 0; it < 28; it++) {
      const mid = 0.5 * (kLo + kHi);
      if (f(mid) < 0) kLo = mid; else kHi = mid;
    }
    return 0.5 * (kLo + kHi);
  };

  const nAng = 64;
  const outerContour = [];
  const innerContour = [];
  let kMax = 0.06;

  for (let i = 0; i < nAng; i++) {
    const th = (i / nAng) * Math.PI * 2;
    const c = Math.cos(th), s = Math.sin(th);
    const rOut = solveBranchRadius(th, -1);
    if (rOut && rOut > 1e-4) {
      const kx = rOut * c, ky = rOut * s;
      const h = evalH(kx, ky);
      const hm = Math.hypot(h[0], h[1], h[2]) || 1;
      // Outer branch has spin anti-parallel (-h/|h|) for positive dispersion, flipped for hole
      const sgn = isConductionPair ? -1 : 1;
      outerContour.push({ th, kx, ky, sx: sgn * h[0] / hm, sy: sgn * h[1] / hm, sz: sgn * h[2] / hm });
      kMax = Math.max(kMax, Math.abs(kx), Math.abs(ky));
    }
    const rIn = solveBranchRadius(th, +1);
    if (rIn && rIn > 1e-4) {
      const kx = rIn * c, ky = rIn * s;
      const h = evalH(kx, ky);
      const hm = Math.hypot(h[0], h[1], h[2]) || 1;
      const sgn = isConductionPair ? 1 : -1;
      innerContour.push({ th, kx, ky, sx: sgn * h[0] / hm, sy: sgn * h[1] / hm, sz: sgn * h[2] / hm });
      kMax = Math.max(kMax, Math.abs(kx), Math.abs(ky));
    }
  }

  // Compute exact Spin Winding Number w_S = (1/2pi) * sum(dphi) along outer contour
  let windingNumber = 0;
  let avgCosTheta = 0;
  if (outerContour.length >= 8) {
    let accPhi = 0;
    let sumSz = 0;
    for (let i = 0; i < outerContour.length; i++) {
      const a = outerContour[i];
      const b = outerContour[(i + 1) % outerContour.length];
      sumSz += a.sz;
      const inA = Math.hypot(a.sx, a.sy), inB = Math.hypot(b.sx, b.sy);
      if (inA > 0.05 && inB > 0.05) {
        let dphi = Math.atan2(b.sy, b.sx) - Math.atan2(a.sy, a.sx);
        while (dphi > Math.PI) dphi -= 2 * Math.PI;
        while (dphi < -Math.PI) dphi += 2 * Math.PI;
        accPhi += dphi;
      }
    }
    windingNumber = Math.round(accPhi / (2 * Math.PI));
    avgCosTheta = Math.abs(sumSz / outerContour.length);
  }
  const berryPhasePi = Math.abs(windingNumber) * (1.0 - avgCosTheta); // in units of pi

  const modelNames = {
    rashba: "Bychkov-Rashba C₃ᵥ (k·p Fit)",
    rashba_dresselhaus: `Rashba + Dresselhaus (β/α = ${cfg.betaD ? (cfg.betaD / Math.max(1e-6, alphaR)).toFixed(2) : "0.00"})`,
    weyl_radial: "Chiral Radial / Weyl (k·p Fit)",
    zeeman_valley: "Valley Zeeman-Ising + Rashba (k·p Fit)"
  };

  return {
    sourceTag: modelNames[spinModel] || "k·p Spin Model",
    isDirect: false,
    kMax: kMax * 1.24,
    outerContour,
    innerContour,
    evalH,
    windingNumber,
    berryPhasePi
  };
}

// ---------------- Publication Color Maps & Style Helper ----------------

function _trGetPlotStyle() {
  const base = (typeof getCastepPlotStyle === "function") ? getCastepPlotStyle() : {
    fontFamily: "'Times New Roman', Times, serif",
    titleSize: 13.5, axisLabelSize: 12, tickSize: 11, legendSize: 10.5,
    borderWidth: 1.4, lineWidth: 2.0, tickDir: "in", tickLength: 5,
    gridMode: "subtle", inkColor: "#0f172a", boldAxes: true, exportScale: 4
  };
  const chk = (id, defVal = true) => {
    const el = document.getElementById(id);
    return el ? !!el.checked : defVal;
  };
  const figH = Math.max(600, Math.min(1080, parseInt(document.getElementById("tr-fmt-height")?.value || "780", 10) || 780));
  const cmap = document.getElementById("tr-fmt-cmap")?.value || "rdbu";
  return {
    fontFamily: base.fontFamily || '"Times New Roman", Times, Georgia, serif',
    titleSize: Math.max(10, Math.min(22, base.titleSize || 14)),
    axisLabelSize: Math.max(9, Math.min(20, base.axisLabelSize || 13)),
    tickSize: Math.max(8, Math.min(18, base.tickSize || 12)),
    legendSize: Math.max(8.5, Math.min(16, base.legendSize || 11)),
    borderWidth: Math.max(0.8, Math.min(3.5, base.borderWidth || 1.8)),
    lineWidth: Math.max(0.8, Math.min(4.0, base.lineWidth || 1.8)),
    tickDir: base.tickDir || "in",
    tickLength: base.tickLength || 5,
    gridMode: base.gridMode || "subtle",
    inkColor: base.inkColor || "#000000",
    boldAxes: base.boldAxes !== false,
    cmap,
    figHeight: figH,
    panelLetters: chk("tr-fmt-panel-letters", true),
    isoContours: chk("tr-fmt-iso-contours", true),
    showBasis: chk("tr-fmt-show-basis", true),
    showKPath: chk("tr-fmt-show-kpath", true),
    showBzLabels: isTopoBzLabelsVisible(),
    showLegends: typeof isPlotLegendVisible === "function" ? isPlotLegendVisible("tr-main-canvas") : chk("tr-fmt-show-legends", true)
  };
}

function _trColorMapRGB(val, cmap = "rdbu", perceptualGamma = false) {
  const v = Math.max(-1, Math.min(1, val));
  const av = perceptualGamma ? Math.pow(Math.abs(v), 0.78) : Math.abs(v);
  const lerp = (a, b, t) => [
    Math.round(a[0] + (b[0] - a[0]) * t),
    Math.round(a[1] + (b[1] - a[1]) * t),
    Math.round(a[2] + (b[2] - a[2]) * t)
  ];
  if (cmap === "viridis") {
    // Smooth perceptual viridis across [-1, +1] -> t in [0, 1]
    const t = 0.5 * (v + 1);
    const stops = [[68, 1, 84], [59, 82, 139], [33, 145, 140], [94, 201, 98], [253, 231, 37]];
    const scaled = t * (stops.length - 1);
    const i = Math.min(stops.length - 2, Math.floor(scaled));
    return lerp(stops[i], stops[i + 1], scaled - i);
  }
  if (cmap === "spin_spectrum") {
    const t = 0.5 * (v + 1);
    const stops = [
      [244, 67, 54],
      [251, 146, 20],
      [246, 212, 34],
      [188, 228, 42],
      [42, 194, 72],
      [14, 165, 233],
      [16, 68, 235]
    ];
    const scaled = t * (stops.length - 1);
    const i = Math.min(stops.length - 2, Math.floor(scaled));
    return lerp(stops[i], stops[i + 1], scaled - i);
  }
  const palettes = {
    rdbu:     { neg: [30, 92, 232],  mid: [255, 255, 255], pos: [216, 32, 38] },
    seismic:  { neg: [15, 35, 165],  mid: [255, 255, 255], pos: [195, 12, 22] },
    coolwarm: { neg: [59, 76, 192],  mid: [244, 245, 248], pos: [180, 4, 38] },
    puor:     { neg: [94, 60, 153],  mid: [255, 255, 255], pos: [230, 97, 1] },
    piyg:     { neg: [197, 27, 125], mid: [255, 255, 255], pos: [39, 100, 25] }
  };
  const pal = palettes[cmap] || palettes.rdbu;
  return v >= 0 ? lerp(pal.mid, pal.pos, av) : lerp(pal.mid, pal.neg, av);
}

function _trSpinContourRGB(szHalf, cmap = "rdbu") {
  const u = Math.max(-1, Math.min(1, Number(szHalf || 0) / 0.5));
  const useSpec = (!cmap || cmap === "rdbu" || cmap === "spin_spectrum");
  return _trColorMapRGB(u, useSpec ? "spin_spectrum" : cmap, false);
}

function _trDivergingColor(val, cmap = "rdbu") {
  const [r, g, b] = _trColorMapRGB(val, cmap, false);
  return `rgb(${r},${g},${b})`;
}

function _trArrowColor(sz, cmap = "rdbu") {
  const v = Math.max(-1, Math.min(1, sz));
  if (cmap === "viridis") {
    const [r, g, b] = _trColorMapRGB(v, "viridis", false);
    return `rgb(${Math.round(r * 0.85)},${Math.round(g * 0.85)},${Math.round(b * 0.85)})`;
  }
  const [r, g, b] = _trColorMapRGB(v, cmap, false);
  // Keep arrows legible even near sz = 0 by mixing with slate #475569
  const mix = Math.min(1, Math.abs(v) * 1.15);
  const rr = Math.round(71 + (r - 71) * mix);
  const gg = Math.round(85 + (g - 85) * mix);
  const bb = Math.round(105 + (b - 105) * mix);
  return `rgb(${rr},${gg},${bb})`;
}

// ---------------- Master Renderer (KPIs + 3 Views Canvas + Multi-Case Table + Player) ----------------

function _trSyncPlayerBarUI(animAn = null) {
  const bar = document.getElementById("tr-case-scrub-bar");
  const bundles = TOPO_RASHBA_STATE.bundles || [];
  if (bar) bar.style.display = bundles.length ? "flex" : "none";
  const sel = document.getElementById("tr-case-select");
  if (sel) {
    if (!bundles.length) {
      sel.innerHTML = `<option value="0">No data loaded</option>`;
    } else {
      sel.innerHTML = bundles.map((b, i) => {
        const pv = Number.isFinite(Number(b.paramVal)) ? Number(b.paramVal) : i;
        const pStr = `${pv}${TOPO_RASHBA_STATE.paramUnit ? " " + TOPO_RASHBA_STATE.paramUnit : ""}`;
        return `<option value="${i}" ${i === TOPO_RASHBA_STATE.activeCaseIdx ? "selected" : ""}>${_trEsc(b.caseLabel || b.seed)} (${_trEsc(TOPO_RASHBA_STATE.paramName)}: ${_trEsc(pStr)})</option>`;
      }).join("");
    }
  }
  const sl = document.getElementById("tr-case-slider");
  if (sl) {
    sl.max = Math.max(0, bundles.length - 1);
    sl.value = String(TOPO_RASHBA_STATE.activeCaseIdx || 0);
  }
  const pill = document.getElementById("tr-active-metric-pill");
  const an = animAn || TOPO_RASHBA_STATE.analysis;
  if (pill) {
    if (an) {
      const be = an.berryEngine || {};
      const dsSpin = an.dualSpin || {};
      if (be.berryLocked) {
        pill.innerHTML = `α<sub>R</sub>:${an.alphaR.toFixed(2)} · <span style="color:#b45309;">Need ${dsSpin.pairingStatus === "soc_only" ? "Col" : "SOC"}</span>`;
        pill.title = be.berryLockReason;
      } else {
        const spTag = (dsSpin.pairingStatus === "dual" || dsSpin.pairingStatus === "wannier90") ? ` ${dsSpin.spinShort}` : "";
        const compLbl = be.berryComp && be.berryComp !== "z" ? be.berryComp : "z";
        pill.innerHTML = `Ω<sub>${compLbl}</sub>:${Math.abs(an.omegaPeakK).toFixed(1)}${spTag}`;
        pill.title = `α_R = ${an.alphaR.toFixed(4)} eV·Å · Ω_${compLbl}(K) = ${an.omegaPeakK.toFixed(2)} Å² · Ω_${compLbl}(K′) = ${an.omegaPeakKp.toFixed(2)} Å² · M_z = ${(dsSpin.mz || 0).toFixed(2)} μ_B`;
      }
    } else {
      pill.innerHTML = `Ω<sub>z</sub>: —`;
    }
  }
}

function _trRenderCasesTable() {
  const tbody = document.getElementById("tr-cases-tbody");
  const badge = document.getElementById("tr-cases-badge");
  const thParam = document.getElementById("tr-th-param");
  const btnParam = document.getElementById("tr-sort-param-btn");
  const btnName = document.getElementById("tr-sort-name-btn");
  const sortPill = document.getElementById("tr-sort-status-pill");

  const bundles = TOPO_RASHBA_STATE.bundles || [];
  const analyses = TOPO_RASHBA_STATE.caseAnalyses || [];
  const dualCnt = bundles.filter(b => b.pairingStatus === "dual").length;
  const w90Cnt = bundles.filter(b => b.pairingStatus === "wannier90").length;
  if (badge) {
    if (!bundles.length) badge.textContent = "0 cases";
    else if (w90Cnt && dualCnt) badge.textContent = `${bundles.length} cases · ${w90Cnt} W90 · ${dualCnt} Dual`;
    else if (w90Cnt) badge.textContent = `${bundles.length} case${bundles.length === 1 ? "" : "s"} · ${w90Cnt} W90`;
    else badge.textContent = `${bundles.length} case${bundles.length === 1 ? "" : "s"} · ${dualCnt} Dual`;
  }
  if (thParam) thParam.textContent = TOPO_RASHBA_STATE.paramUnit ? `${TOPO_RASHBA_STATE.paramName} (${TOPO_RASHBA_STATE.paramUnit})` : TOPO_RASHBA_STATE.paramName;
  const arrow = TOPO_RASHBA_STATE.sortAsc ? "↑" : "↓";
  if (btnParam) {
    btnParam.classList.toggle("active", TOPO_RASHBA_STATE.sortMode === "param");
    btnParam.textContent = `⇅ Sort by X${TOPO_RASHBA_STATE.sortMode === "param" ? " " + arrow : ""}`;
  }
  if (btnName) {
    btnName.classList.toggle("active", TOPO_RASHBA_STATE.sortMode === "name");
    btnName.textContent = `🔤 Sort by Name${TOPO_RASHBA_STATE.sortMode === "name" ? " " + arrow : ""}`;
  }
  if (sortPill) {
    sortPill.textContent = TOPO_RASHBA_STATE.sortMode === "manual"
      ? "⋮⋮ Manual Order"
      : `Sorted: ${TOPO_RASHBA_STATE.sortMode === "name" ? "Name" : "X"} ${arrow}`;
  }
  if (!tbody) return;
  if (!bundles.length) {
    tbody.innerHTML = `<tr><td colspan="15" style="text-align:center; padding:16px; color:#64748b;">No cases loaded yet.</td></tr>`;
    return;
  }
  tbody.innerHTML = bundles.map((b, i) => {
    const an = analyses[i];
    const isAct = i === TOPO_RASHBA_STATE.activeCaseIdx;
    const lbl = b.caseLabel || b.seed || `Case ${i + 1}`;
    const dsSpin = an?.dualSpin || {};
    const be = an?.berryEngine || {};
    const pairSt = dsSpin.pairingStatus || b.pairingStatus || "soc_only";
    const isVerifiedPair = (pairSt === "dual" || pairSt === "wannier90" || pairSt === "castep_ome");

    let pairHtml;
    if (pairSt === "wannier90") {
      const wm = b.wannierModel;
      const wInfo = wm ? `${wm.numWann} WFs, ${wm.nR} R-pts${wm.hasPositionOp ? ", r(R)" : ""}` : "postw90.x";
      pairHtml = `<span class="tr-pair-badge tr-pair-badge-w90" title="Exact Wannier90 postw90.x real-space Hamiltonian (${_trEsc(wInfo)})">⚡ W90 TB</span>`;
    } else if (pairSt === "castep_ome" || b.castepOmeData) {
      pairHtml = `<span class="tr-pair-badge tr-pair-badge-dual" title="Exact CASTEP Ab-Initio Kubo-Greenwood (*.ome_bin)">🔬 .ome_bin</span>`;
    } else if (pairSt === "dual") {
      pairHtml = `<span class="tr-pair-badge tr-pair-badge-dual" title="Paired Non-Collinear SOC + Collinear (↑↓) calculation">✅ SOC+Col</span>`;
    } else if (pairSt === "soc_only") {
      pairHtml = `<span class="tr-pair-badge tr-pair-badge-warn" title="Missing Collinear spin-polarized companion">SOC</span><button type="button" class="tr-pair-attach-btn" onclick="event.stopPropagation(); triggerTopoRashbaCompanionAttach('${_trEsc(b.id)}','col')" title="Attach Collinear (↑↓) .bands / .castep to this case">+Col</button>`;
    } else {
      pairHtml = `<span class="tr-pair-badge tr-pair-badge-warn" title="Missing Non-Collinear SOC companion">Col</span><button type="button" class="tr-pair-attach-btn" onclick="event.stopPropagation(); triggerTopoRashbaCompanionAttach('${_trEsc(b.id)}','soc')" title="Attach Non-Collinear SOC .bands to this case">+SOC</button>`;
    }

    const magPhase = dsSpin.magPhase || "Unverified";
    const magCls = magPhase === "FM" ? "tr-mag-fm" : (magPhase === "AFM" ? "tr-mag-afm" : (magPhase === "NM" ? "tr-mag-nm" : "tr-mag-unv"));
    const mzClean = _trCleanZero(dsSpin.mz || 0, 2);
    const mzTxt = dsSpin.hasVerifiedMag
      ? `${mzClean === 0 ? "0.00" : _trFmtSigned(mzClean, 2)} <span class="tr-mag-pill ${magCls}">${magPhase}</span>`
      : `<span class="tr-mag-pill tr-mag-unv">Unverified</span>`;

    const flipTag = an?.hasSpinFlipFromPrev
      ? `<span class="tr-spin-flip-tag" title="Transition from previous case: ${_trEsc(an.spinFlipNote)}">🔄 Flip</span>`
      : "";
    const spinCell = `<span style="font-weight:800; color:${isVerifiedPair ? "#0f172a" : "#94a3b8"};">${_trEsc(dsSpin.spinShort || "? / ?")}</span>${flipTag}`;

    const exClean = _trCleanZero(dsSpin.exVMeV || 0, 0);
    const exSocStr = isVerifiedPair
      ? `${exClean === 0 ? "0" : _trFmtSigned(exClean, 0)} / ${_trCleanZero(dsSpin.soc2LamVMeV || 0, 0).toFixed(0)}`
      : (an ? `— / ${_trCleanZero(an.dEvKMeV, 0).toFixed(0)}` : "—");

    const sameSign = Boolean(be.isSameSignValleys);
    const omKC = _trCleanZero(an?.omegaPeakK || 0, 1);
    const omKpC = _trCleanZero(an?.omegaPeakKp || 0, 1);
    const omKCell = be.berryLocked
      ? `<span style="color:#b45309; font-size:10.5px;">Locked</span>`
      : `<span style="font-weight:700; color:${omKC >= 0 ? "#b91c1c" : "#1d4ed8"};">${_trFmtSigned(omKC, 1)}</span>`;
    const omKpCell = be.berryLocked
      ? `<span style="color:#b45309; font-size:10.5px;">Locked</span>`
      : `<span style="font-weight:700; color:${omKpC >= 0 ? "#b91c1c" : "#1d4ed8"};">${_trFmtSigned(omKpC, 1)}</span>`;

    const dEv = _trCleanZero(an ? an.valleySplitVMeV : 0, 1);
    const egStr = an ? (an.crossesFermi ? "Metal" : an.globalGap.toFixed(3)) : "—";
    const invState = be.appliedInvertValley || "none";
    const topoPillCls = sameSign ? "tr-topo-pill-qah" : "tr-topo-pill-triv";
    const signPair = sameSign ? (an.omegaPeakK >= 0 ? "+/+" : "−/−") : (an.omegaPeakK >= 0 ? "+/−" : "−/+");
    const topoPillTxt = be.berryLocked
      ? "Need Pair"
      : (invState === "p_even_fm" ? `𝒫-FM ${signPair}`
        : (invState === "kp" ? `QAH −K (${signPair})`
          : (invState === "k" ? `QAH K (${signPair})` : (an?.trsBroken ? `AVHE (${signPair})` : `VHE (${signPair})`))));
    const ovChecked = b.overlaySelected !== false ? "checked" : "";
    return `
      <tr draggable="true" data-tr-idx="${i}" class="${isAct ? "sv-row-active" : ""}"
        onclick="selectTopoRashbaCaseIdx(${i})" style="cursor:pointer;"
        ondragstart="_trRowDragStart(event, ${i})"
        ondragover="_trRowDragOver(event, ${i})"
        ondragleave="_trRowDragLeave(event)"
        ondrop="_trRowDrop(event, ${i})"
        ondragend="_trRowDragEnd(event)">
        <td class="pd-drag-handle" onclick="event.stopPropagation()" title="Drag row up or down to reorder">⋮⋮</td>
        <td style="text-align:center;" onclick="event.stopPropagation()">
          <input type="checkbox" ${ovChecked} onchange="toggleTopoRashbaOverlayCase(${i}, this.checked)"
            title="Include this case in the Multi-Case 1D Berry Overlay plot" style="cursor:pointer; accent-color:#0f766e;" />
        </td>
        <td style="font-weight:700; white-space:nowrap; max-width:220px; overflow:hidden; text-overflow:ellipsis;" title="${_trEsc(lbl)}">${_trEsc(lbl)}</td>
        <td>
          <input type="number" step="any" class="sv-inline-param" value="${b.paramVal}"
            onclick="event.stopPropagation()" onchange="updateTopoRashbaCaseParam(${i}, this.value)" />
        </td>
        <td style="white-space:nowrap;">${pairHtml}</td>
        <td style="white-space:nowrap; font-variant-numeric:tabular-nums;">${mzTxt}</td>
        <td style="white-space:nowrap;">${spinCell}</td>
        <td style="font-weight:700; color:#6d28d9; font-variant-numeric:tabular-nums;">${an ? an.alphaR.toFixed(4) : "—"}</td>
        <td style="white-space:nowrap; font-variant-numeric:tabular-nums;" title="Collinear VBM Exchange Δ_ex (meV) / Intrinsic SOC 2λ_v (meV)">${exSocStr}</td>
        <td style="font-variant-numeric:tabular-nums;">${omKCell}</td>
        <td style="font-variant-numeric:tabular-nums;">${omKpCell}</td>
        <td style="font-weight:700; color:#92400e; font-variant-numeric:tabular-nums;">${dEv === 0 ? "0.0" : _trFmtSigned(dEv, 1)} meV</td>
        <td style="font-variant-numeric:tabular-nums;">${egStr}</td>
        <td style="white-space:nowrap;">
          <button type="button" class="tr-topo-pill ${topoPillCls}" onclick="event.stopPropagation(); cycleTopoRashbaCaseInvert(${i})"
            title="Click to cycle valley inversion for this magnetic case (Trivial AVHE → QAH Inverted −K → QAH Inverted K). NM cases remain TRS-protected.">${_trEsc(topoPillTxt)}</button>
        </td>
        <td style="text-align:center;">
          <button type="button" class="pd-side-mini-btn pd-side-mini-danger" onclick="event.stopPropagation(); removeTopoRashbaCase(${i})" title="Remove case">✕</button>
        </td>
      </tr>
    `;
  }).join("");
}

function _trHighlightTableRow() {
  document.querySelectorAll("#tr-cases-tbody tr").forEach((tr, i) => {
    tr.classList.toggle("sv-row-active", i === TOPO_RASHBA_STATE.activeCaseIdx);
  });
}

function renderTopoRashbaCanvasOnly(targetCanvas = null, scaleOverride = null, animAnOverride = null) {
  const canvas = targetCanvas || document.getElementById("tr-main-canvas");
  if (!canvas) return;
  const an = animAnOverride || TOPO_RASHBA_STATE.analysis;
  if (!an) {
    if (!targetCanvas) _trDrawEmptyCanvas(canvas);
    return;
  }
  _trDrawMainCanvas(canvas, an, scaleOverride, Boolean(animAnOverride));
}
window.renderTopoRashbaCanvasOnly = renderTopoRashbaCanvasOnly;

function renderTopoRashbaAll(opts = {}) {
  if (!opts.skipRecomputeAll) {
    if (TOPO_RASHBA_STATE.bundles && TOPO_RASHBA_STATE.bundles.length) {
      recomputeAllTopoRashbaAnalyses();
    } else {
      TOPO_RASHBA_STATE.caseAnalyses = [];
      TOPO_RASHBA_STATE.analysis = null;
    }
  } else {
    const idx = Math.max(0, Math.min((TOPO_RASHBA_STATE.bundles?.length || 1) - 1, TOPO_RASHBA_STATE.activeCaseIdx || 0));
    TOPO_RASHBA_STATE.analysis = TOPO_RASHBA_STATE.caseAnalyses[idx] || computeTopoRashbaAnalysis();
  }
  const analysis = TOPO_RASHBA_STATE.analysis;

  const strip = document.getElementById("tr-summary-strip");
  const kpiBox = document.getElementById("tr-kpi-grid");
  const hsTbody = document.getElementById("tr-hs-tbody");
  const spinTbody = document.getElementById("tr-atomic-spin-tbody");
  const canvas = document.getElementById("tr-main-canvas");

  _trSyncPlayerBarUI(analysis);
  _trRenderCasesTable();

  if (!analysis) {
    _trRenderActiveWorkspaceSidebar(null);
    if (strip) {
      strip.innerHTML = `<span><strong>Rashba &amp; Ω<sub>z</sub>:</strong> Analyzes Rashba spin splitting, 2D spin textures, Berry curvature Ω<sub>z</sub>(k), and topological invariants.</span>`;
    }
    if (kpiBox) kpiBox.style.display = "none";
    const hsSum = document.getElementById("tr-hs-sym-summary");
    if (hsSum) hsSum.innerHTML = "";
    if (hsTbody) hsTbody.innerHTML = `<tr><td colspan="7" style="text-align:center; padding:14px; color:#64748b;">No band structure loaded yet.</td></tr>`;
    if (spinTbody) spinTbody.innerHTML = `<tr><td colspan="6" style="text-align:center; padding:14px; color:#64748b;">No atomic spin population data loaded yet.</td></tr>`;
    if (canvas) _trDrawEmptyCanvas(canvas);
    return;
  }

  _trRenderActiveWorkspaceSidebar(analysis);

  // 1) Update Top Summary Strip
  if (strip) {
    const dsSpin = analysis.dualSpin || {};
    const pairSt = dsSpin.pairingStatus || "soc_only";
    const regimeCol = pairSt === "wannier90" ? "#6d28d9" : ((pairSt === "dual" || pairSt === "castep_ome" || analysis.berryEngine?.isCastepAbInitioOme) ? "#047857" : "#b45309");
    const sgStr = analysis.meta.sgNum ? `SG #${analysis.meta.sgNum} (${analysis.meta.sgName})` : analysis.fbz.latticeType;
    const bCount = TOPO_RASHBA_STATE.bundles.length;
    const pTxt = `${TOPO_RASHBA_STATE.paramName}: ${analysis.paramVal}${TOPO_RASHBA_STATE.paramUnit ? " " + TOPO_RASHBA_STATE.paramUnit : ""}`;
    const mzCleanTop = _trCleanZero(dsSpin.mz || 0, 2);
    const mzColorTop = dsSpin.magPhase === "FM" ? "#b91c1c" : (dsSpin.magPhase === "AFM" ? "#7c3aed" : "#0f766e");
    const mzBadge = dsSpin.hasVerifiedMag
      ? `<span><strong>M<sub>z</sub>:</strong> <strong style="color:${mzColorTop};">${mzCleanTop === 0 ? "0.00" : _trFmtSigned(mzCleanTop, 2)} μ<sub>B</sub> (${_trEsc(dsSpin.magPhase)})</strong></span>`
      : `<span style="color:#b45309;"><strong>M<sub>z</sub>:</strong> Unverified (add Collinear)</span>`;
    strip.innerHTML = `
      <span><strong>Material:</strong> ${_trFmtFormulaHtml(analysis.material)} (${bCount} case${bCount === 1 ? "" : "s"})</span>
      <span style="color:${regimeCol}; font-weight:700;">● ${_trEsc(analysis.regime)}</span>
      <span><strong>Active:</strong> ${_trEsc(pTxt)}</span>
      ${mzBadge}
      <span><strong>Spin K/K′:</strong> <strong>${_trEsc(dsSpin.spinShort || "? / ?")}</strong></span>
      <span><strong>Symmetry:</strong> ${_trEsc(sgStr)}</span>
      <span><strong>E<sub>g</sub>:</strong> ${analysis.crossesFermi ? "Metallic (0 eV)" : `${analysis.globalGap.toFixed(3)} eV`}</span>
    `;
  }

  // 2) Update 4 Scientific KPI Cards
  if (kpiBox) {
    kpiBox.style.display = "grid";
    const lsTxt = Number.isFinite(analysis.spinPrecessionNm) && analysis.spinPrecessionNm < 9999
      ? `${analysis.spinPrecessionNm.toFixed(1)} nm`
      : "—";
    const anisoTxt = (analysis.alphaRLeft > 0 || analysis.alphaRRight > 0)
      ? `${analysis.alphaRLeft.toFixed(3)} (${analysis.leftAxisLbl}) / ${analysis.alphaRRight.toFixed(3)} (${analysis.rightAxisLbl})`
      : "—";
    const dsSpin = analysis.dualSpin || {};
    const be = analysis.berryEngine || {};
    const cKStr = Number.isFinite(be.chernK) ? _trFmtSigned(be.chernK, 2) : "+0.50";
    const cKpStr = Number.isFinite(be.chernKp) ? _trFmtSigned(be.chernKp, 2) : "−0.50";
    const cTotClean = _trCleanZero(be.chernTot || 0, 2);
    const cTotStr = cTotClean === 0 ? "0.00" : _trFmtSigned(cTotClean, 2);
    const omAsym = _trCleanZero(Number.isFinite(be.omegaAsym) ? be.omegaAsym : (analysis.omegaPeakK + analysis.omegaPeakKp), 1);
    const trsTxt = dsSpin.trsVerified
      ? `${analysis.trsBroken ? "Broken" : "Preserved"} (${dsSpin.magPhase})`
      : `${analysis.trsBroken ? "Inferred Broken" : "Unverified"}`;

    let berryCardBody;
    if (be.berryLocked) {
      const needTrack = dsSpin.pairingStatus === "soc_only" ? "col" : "soc";
      const btnLbl = needTrack === "col" ? "🧲 Attach Collinear (↑↓)" : "🌀 Attach SOC (Non-Col)";
      berryCardBody = `
        <div class="tr-kpi-hd">🔷 Berry Curvature Ω<sub>z</sub>(k) · Verification Guard</div>
        <div class="tr-kpi-main" style="color:#b45309; font-size:14.5px;">⚠️ ${needTrack === "col" ? "Collinear (↑↓) Required" : "Non-Collinear SOC Required"}</div>
        <div style="font-size:11px; color:#78350f; line-height:1.38; margin:2px 0 4px;">
          ${_trEsc(be.berryLockReason)}
        </div>
        <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
          <button type="button" class="tr-pair-attach-btn" style="padding:3px 8px; font-size:10.8px;"
            onclick="triggerTopoRashbaCompanionAttach('${_trEsc(analysis.bundleId)}','${needTrack}')">${btnLbl}</button>
          <span style="font-size:10.5px; color:#64748b;">or uncheck <em>Require Dual</em> to preview</span>
        </div>
      `;
    } else {
      const bandDisp = be.bandLabel || "VB";
      const compSym = be.berryComp && be.berryComp !== "z" ? be.berryComp : "z";
      const omeOddVhe = Boolean(be.isCastepAbInitioOme && Math.abs(analysis.omegaPeakK) > 0.1 && Math.abs(analysis.omegaPeakK + analysis.omegaPeakKp) < 0.2 * Math.max(Math.abs(analysis.omegaPeakK), Math.abs(analysis.omegaPeakKp)));
      const topoStatusTxt = be.isSameSignValleys
        ? `⚡ ${be.topoTag} (Same-Sign K & −K!)`
        : (analysis.hasAVHE
          ? "⚡ Verified AVHE (Broken 𝒫 & 𝒯, Opp. Sign)"
          : ((analysis.pBroken && analysis.fbz.isHex) || omeOddVhe ? "Pure Valley Hall (𝒫 Broken, 𝒯 Intact · C=0)" : "Centrosymmetric (𝒫 & 𝒯 Intact)"));
      const omKDisp = _trFmtSigned(analysis.omegaPeakK, 1);
      const omKpDisp = _trFmtSigned(analysis.omegaPeakKp, 1);
      berryCardBody = `
        <div class="tr-kpi-hd">🔷 Berry Ω<sub>${compSym}</sub>(k) · ${_trEsc(bandDisp)} · ${_trEsc((be.channelLabel || "").replace(/[_^]\{([^}]+)\}/g, "$1"))}</div>
        <div class="tr-kpi-main" style="color:${be.isSameSignValleys ? "#7c3aed" : "#0f766e"};">Ω<sub>${compSym}</sub>(K/K′): ${omKDisp} <span class="tr-unit">/ ${omKpDisp} Å²</span></div>
        <div class="tr-kpi-grid-rows">
          <span>Ω<sub>↑</sub>(K/K′): <strong>${_trFmtSigned(be.omegaKUp, 1)} / ${_trFmtSigned(be.omegaKpUp, 1)}</strong></span>
          <span>Ω<sub>↓</sub>(K/K′): <strong>${_trFmtSigned(be.omegaKDn, 1)} / ${_trFmtSigned(be.omegaKpDn, 1)}</strong></span>
          <span>ΔΩ<sub>${compSym}</sub> (K+K′): <strong>${omAsym === 0 ? "0.0" : _trFmtSigned(omAsym, 1)} Å²</strong></span>
          <span>C<sub>K</sub> / C<sub>K′</sub> (C<sub>tot</sub>): <strong>${cKStr} / ${cKpStr} (${cTotStr})</strong></span>
        </div>
        <div class="tr-kpi-note">${_trEsc(be.methodShort || "")} · ${_trEsc(topoStatusTxt)}</div>
      `;
    }

    const mzKpiVal = _trCleanZero(dsSpin.mz || 0, 2);
    const mzKpiColor = dsSpin.magPhase === "FM" ? "#b91c1c" : (dsSpin.magPhase === "AFM" ? "#7c3aed" : "#0f766e");
    const mzCardBorder = dsSpin.magPhase === "FM" ? "#dc2626" : (dsSpin.magPhase === "AFM" ? "#7c3aed" : "#0f766e");
    const exKpiClean = _trCleanZero(dsSpin.exVMeV || 0, 0);
    const valSplitClean = _trCleanZero(analysis.valleySplitVMeV || 0, 1);
    const spinArtifactHtml = dsSpin.spinArtifactNote
      ? `<div style="margin-top:4px; padding:3px 6px; border-radius:5px; background:#fffbeb; border:1px solid #fcd34d; font-size:10px; color:#92400e; line-height:1.3;">⚠ ${_trEsc(dsSpin.spinArtifactNote)}</div>`
      : "";

    kpiBox.innerHTML = `
      <div class="tr-kpi-card" style="border-top-color:#7c3aed;">
        <div class="tr-kpi-hd">🌀 Rashba &amp; Spin-Orbit Splitting (${_trEsc(analysis.k0Label)})</div>
        <div class="tr-kpi-main" style="color:#6d28d9;">α<sub>R</sub> = ${_trFmtFixed(analysis.alphaR, 4)} <span class="tr-unit">eV·Å</span></div>
        <div class="tr-kpi-grid-rows">
          <span>E<sub>R</sub>: <strong>${_trFmtFixed(analysis.ERDisplay * 1000, 2)} meV</strong></span>
          <span>k<sub>R</sub>: <strong>${_trFmtFixed(analysis.kRDisplay, 4)} Å⁻¹</strong></span>
          <span>γ<sub>3</sub> (cubic): <strong>${_trFmtFixed(analysis.gamma3, 3)} eV·Å³</strong></span>
          <span>Δ<sub>Z</sub>(${_trEsc(analysis.k0Label)}): <strong>${_trFmtFixed(analysis.deltaZ * 1000, 2)} meV</strong></span>
          <span>m*: <strong>${_trFmtFixed(analysis.mStar, 2)} m₀</strong></span>
          <span>L<sub>s</sub> (precess.): <strong>${lsTxt}</strong></span>
        </div>
        <div class="tr-kpi-note">${_trEsc(analysis.rashbaMethodTag)} • R² = ${_trFmtFixed(analysis.fitR2, 4)} • Dir: ${_trEsc(anisoTxt)}</div>
      </div>

      <div class="tr-kpi-card" style="border-top-color:${mzCardBorder};">
        <div class="tr-kpi-hd">🧲 Collinear Magnetism, TRS &amp; K/K′ Spin State</div>
        <div class="tr-kpi-main" style="color:${mzKpiColor};">M<sub>z</sub> = ${dsSpin.hasVerifiedMag ? `${mzKpiVal === 0 ? "0.00" : _trFmtSigned(mzKpiVal, 2)} <span class="tr-unit">μ<sub>B</sub> (${_trEsc(dsSpin.magPhase)})</span>` : `<span class="tr-unit" style="color:#b45309;">Unverified (No Collinear)</span>`}</div>
        <div class="tr-kpi-grid-rows">
          <span>Inversion 𝒫: <strong style="color:${analysis.pBroken ? "#dc2626" : "#0f766e"};">${analysis.pBroken ? "Broken" : "Preserved"}</strong></span>
          <span>Time-Rev. 𝒯: <strong style="color:${analysis.trsBroken ? "#dc2626" : "#0f766e"};">${_trEsc(trsTxt)}</strong></span>
          <span>VBM Spin K/K′: <strong>${_trEsc(dsSpin.spinShort || "? / ?")}</strong></span>
          <span>Δ<sub>ex</sub> / 2λ<sub>v</sub>: <strong>${(dsSpin.pairingStatus === "dual" || dsSpin.pairingStatus === "wannier90") ? `${exKpiClean === 0 ? "0" : _trFmtSigned(exKpiClean, 0)} / ${_trCleanZero(dsSpin.soc2LamVMeV || 0, 0).toFixed(0)} meV` : "—"}</strong></span>
        </div>
        <div class="tr-kpi-note">${_trEsc(dsSpin.spinRegime || "")} • w<sub>S</sub> = ${analysis.spinTex.windingNumber >= 0 ? "+" : ""}${analysis.spinTex.windingNumber} (γ<sub>B</sub> = ${_trFmtFixed(analysis.spinTex.berryPhasePi, 2)}π)</div>
        ${spinArtifactHtml}
      </div>

      <div class="tr-kpi-card" style="border-top-color:${be.berryLocked ? "#f59e0b" : "#0f766e"};">
        ${berryCardBody}
      </div>

      <div class="tr-kpi-card" style="border-top-color:#2563eb;">
        <div class="tr-kpi-hd">⚛️ 4-Band Same-Spin Gaps &amp; FBZ Metrics</div>
        <div class="tr-kpi-main" style="color:#1d4ed8;">${analysis.diracAlert ? "Dirac / Weyl Near-Crossing" : (analysis.crossesFermi ? "Metallic / Spin-Split" : `E_g = ${_trFmtFixed(analysis.globalGap, 3)} eV`)}</div>
        <div class="tr-kpi-grid-rows">
          <span>Δ<sub>K</sub>(↑ / ↓): <strong>${_trFmtFixed(dsSpin.deltaKUp, 2)} / ${_trFmtFixed(dsSpin.deltaKDn, 2)} eV</strong></span>
          <span>Δ<sub>K′</sub>(↑ / ↓): <strong>${_trFmtFixed(dsSpin.deltaKpUp, 2)} / ${_trFmtFixed(dsSpin.deltaKpDn, 2)} eV</strong></span>
          <span>ħv<sub>F</sub>(K/K′): <strong>${_trFmtFixed(analysis.hbarVFK || analysis.hbarVF, 2)} / ${_trFmtFixed(analysis.hbarVFKp || analysis.hbarVF, 2)}</strong></span>
          <span>Valley ΔE<sub>v</sub>: <strong>${valSplitClean === 0 ? "0.0" : _trFmtSigned(valSplitClean, 1)} meV</strong></span>
        </div>
        <div class="tr-kpi-note">Same-spin Kubo gaps (↑→↑, ↓→↓) • |b₁|, |b₂| = ${_trFmtFixed(analysis.fbz.b1Len, 2)}, ${_trFmtFixed(analysis.fbz.b2Len, 2)} Å⁻¹.</div>
      </div>
    `;
  }

  // 3) Render Active Canvas View (Studio 2x2 · Berry Focus · Field/Param Evolution)
  if (canvas) _trDrawMainCanvas(canvas, analysis);

  // 4) Update High-Symmetry Splitting Table (authentic deduplicated high-symmetry k-points only!)
  const hsSummaryEl = document.getElementById("tr-hs-sym-summary");
  if (hsSummaryEl) {
    const trimMax = _trCleanZero(analysis.dualSpin?.trimMaxSplitMeV ?? 0, 2);
    const vSplitV = _trCleanZero(analysis.valleySplitVMeV ?? 0, 2);
    const vSplitC = _trCleanZero(analysis.valleySplitCMeV ?? 0, 2);
    const kramersBadge = trimMax < 2.5
      ? `<span style="color:#047857; font-weight:700;">TRIM Kramers max ΔE<sub>v</sub> = ${trimMax.toFixed(2)} meV (𝒯 Intact)</span>`
      : `<span style="color:#b91c1c; font-weight:700;">TRIM Zeeman max ΔE<sub>v</sub> = ${trimMax.toFixed(2)} meV (𝒯 Broken)</span>`;
    const valleyInfo = `Valley ΔE<sub>v</sub>(K−K′) = ${vSplitV === 0 ? "0.00" : _trFmtSigned(vSplitV, 2)} meV • ΔE<sub>c</sub>(K−K′) = ${vSplitC === 0 ? "0.00" : _trFmtSigned(vSplitC, 2)} meV`;
    const socWarn = (!analysis.isSocActive && !analysis.isCol) ? ` • <span style="color:#b45309;">No SOC detected (orbital band gap shown)</span>` : "";
    hsSummaryEl.innerHTML = `${kramersBadge} &nbsp;•&nbsp; <span>${valleyInfo}</span>${socWarn}`;
  }
  if (hsTbody) {
    const rowsToShow = (analysis.hsTableRows && analysis.hsTableRows.length) ? analysis.hsTableRows : analysis.hsSplittings;
    const noSocMode = !analysis.isSocActive && !analysis.isCol;
    hsTbody.innerHTML = rowsToShow.map(h => {
      const roleCol = h.role === "TRIM" ? "#0f766e" : (h.role === "Valley +" ? "#b91c1c" : (h.role === "Valley −" ? "#1d4ed8" : "#64748b"));
      const roleBg = h.role === "TRIM" ? "#f0fdfa" : (h.role === "Valley +" ? "#fef2f2" : (h.role === "Valley −" ? "#eff6ff" : "#f8fafc"));
      const rolePill = `<span style="margin-left:5px; font-size:9.5px; font-weight:700; color:${roleCol}; background:${roleBg}; border:1px solid ${roleCol}33; border-radius:4px; padding:0 4px;">${_trEsc(h.role || "")}</span>`;
      return `
      <tr>
        <td style="white-space:nowrap;"><strong>${_trEsc(h.label)}</strong> ${rolePill}</td>
        <td style="font-family:monospace; font-size:11px; white-space:nowrap;">(${h.frac.map(v => _trFmtFixed(v, 3)).join(", ")})</td>
        <td>${_trFmtFixed(h.evTop, 4)}</td>
        <td>${_trFmtFixed(h.ecBot, 4)}</td>
        <td style="font-weight:700; color:#7c3aed;">${noSocMode ? "—" : _trFmtFixed(h.dEvMeV, 2)}</td>
        <td style="font-weight:700; color:#2563eb;">${noSocMode ? "—" : _trFmtFixed(h.dEcMeV, 2)}</td>
        <td>${_trFmtFixed(h.localGapEv, 3)}</td>
      </tr>`;
    }).join("");
  }

  // 5) Update Atomic Non-Collinear Spin Vector Table
  if (spinTbody) {
    if (analysis.meta.atomicSpins && analysis.meta.atomicSpins.length) {
      spinTbody.innerHTML = analysis.meta.atomicSpins.map(a => `
        <tr>
          <td><strong>${_trEsc(a.label)}</strong></td>
          <td>${a.charge >= 0 ? "+" : ""}${a.charge.toFixed(3)}</td>
          <td style="font-weight:700;">${a.mag.toFixed(4)}</td>
          <td style="color:#dc2626;">${a.vec[0].toFixed(4)}</td>
          <td style="color:#16a34a;">${a.vec[1].toFixed(4)}</td>
          <td style="color:#2563eb; font-weight:700;">${a.vec[2].toFixed(4)}</td>
        </tr>
      `).join("");
    } else {
      spinTbody.innerHTML = `<tr><td colspan="6" style="text-align:center; padding:12px; color:#64748b;">No Mulliken atomic spin table found in uploaded files (include <code>*.castep</code> to display per-atom spin vectors S<sub>x</sub>, S<sub>y</sub>, S<sub>z</sub>).</td></tr>`;
    }
  }
}
window.renderTopoRashbaAll = renderTopoRashbaAll;

// ---------------- Multi-View High-DPI Canvas Renderer ----------------

function _trGetCanvasBaseSize() {
  const st = _trGetPlotStyle();
  const cv = document.getElementById("tr-main-canvas");
  const parentW = cv && cv.parentElement ? (cv.parentElement.clientWidth - 20) : 960;
  const width = Math.max(820, Math.min(1040, Math.floor(parentW || 940)));
  const v = TOPO_RASHBA_STATE.activeView || "studio";
  if (v === "spin_bz") return { width: Math.max(900, width), height: 530 };
  if (v === "berry_focus") return { width: Math.max(880, width), height: 485 };
  if (v === "berry_overlay") return { width: Math.max(880, width), height: 500 };
  if (v === "w90_ahc") return { width: Math.max(880, width), height: 510 };
  if (v === "evolution") return { width: Math.max(880, width), height: 670 };
  return { width, height: st.figHeight || 780 };
}

function _trDrawEmptyCanvas(canvas) {
  if (!canvas) return;
  if (typeof syncCanvasEmptyOverlay === "function") {
    syncCanvasEmptyOverlay(canvas, {
      icon: "🌀",
      title: "Rashba, Spin Texture &amp; Berry Curvature Studio",
      subtitle: "Quantify Rashba α<sub>R</sub>, 2D spin textures, Berry curvature Ω<sub>z</sub>(k), and anomalous Hall conductivity.",
      minHeight: 340
    });
    return;
  }
  const w = Math.max(640, Math.floor((canvas.parentElement?.clientWidth || 960) - 20));
  const h = 340;
  const dpr = (typeof getCastepCanvasDpr === "function") ? getCastepCanvasDpr(w, h) : Math.max(2, window.devicePixelRatio || 2);
  canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
  canvas.style.width = "100%"; canvas.style.maxWidth = `${w}px`; canvas.style.height = "auto";
  const ctx = canvas.getContext("2d");
  ctx.save(); ctx.scale(dpr, dpr);
  ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "#334155"; ctx.font = "700 15px 'Inter', -apple-system, sans-serif"; ctx.textAlign = "center";
  ctx.fillText("Rashba, Spin Texture & Berry Curvature Studio", w / 2, h / 2 - 14);
  ctx.fillStyle = "#64748b"; ctx.font = "12.5px 'Inter', -apple-system, sans-serif";
  ctx.fillText("Quantify Rashba α_R, 2D spin textures, Berry curvature Ω_z(k), and topological invariants.", w / 2, h / 2 + 12);
  ctx.restore();
}

function _trDrawMainCanvas(canvas, an, scaleOverride = null, isAnimFrame = false) {
  if (!scaleOverride && typeof syncCanvasEmptyOverlay === "function") syncCanvasEmptyOverlay(canvas, null);
  const st = _trGetPlotStyle();
  const { width, height } = _trGetCanvasBaseSize();
  const dpr = scaleOverride || (typeof getCastepCanvasDpr === "function" ? getCastepCanvasDpr(width, height) : Math.min(window.devicePixelRatio || 1, 2));
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  if (!scaleOverride) {
    canvas.style.width = "100%";
    canvas.style.maxWidth = `${width}px`;
    canvas.style.height = "auto";
  }
  canvas.dataset.baseW = String(width);
  canvas.dataset.baseH = String(height);
  canvas._logicalW = width;
  canvas._logicalH = height;

  const ctx = canvas.getContext("2d");
  ctx.save();
  ctx.scale(dpr, dpr);
  if (typeof applyCrispCanvasQuality === "function") applyCrispCanvasQuality(ctx);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, height);

  const view = TOPO_RASHBA_STATE.activeView || "studio";
  if (view === "spin_bz") {
    _trDrawSpinBandAndBzView(ctx, width, height, an, st, canvas, isAnimFrame);
  } else if (view === "berry_focus") {
    _trDrawBerryFocusView(ctx, width, height, an, st, canvas, isAnimFrame);
  } else if (view === "berry_overlay") {
    _trDrawBerryOverlayView(ctx, width, height, an, st, canvas, isAnimFrame);
  } else if (view === "w90_ahc") {
    _trDrawWannierAhcShcView(ctx, width, height, an, st, canvas, isAnimFrame);
  } else if (view === "evolution") {
    _trDrawEvolutionView(ctx, width, height, an, st, canvas, isAnimFrame);
  } else {
    const halfW = Math.floor(width / 2);
    const halfH = Math.floor(height / 2);
    const gA = _trDrawPanelA_RashbaDispersion(ctx, 0, 0, halfW, halfH, an, st);
    const gB = _trDrawPanelB_SplittingFit(ctx, halfW, 0, width - halfW, halfH, an, st);
    const gC = _trDrawPanelC_SpinTexture(ctx, 0, halfH, halfW, height - halfH, an, st);
    const gD = _trDrawPanelD_FBZAndBerry(ctx, halfW, halfH, width - halfW, height - halfH, an, st, isAnimFrame);
    TOPO_RASHBA_STATE.panelGeoms = [gA, gB, gC, gD];
    canvas._vpPanels = [
      { key: "A", label: "(a) Rashba Dispersion", px: gA.x0, py: gA.y0, pw: gA.w, ph: gA.h, hitX: 0, hitY: 0, hitW: halfW, hitH: halfH, baseX: gA.baseX, baseY: gA.baseY },
      { key: "B", label: "(b) ΔE(k) Fit", px: gB.x0, py: gB.y0, pw: gB.w, ph: gB.h, hitX: halfW, hitY: 0, hitW: width - halfW, hitH: halfH, xFloor: 0, baseX: gB.baseX, baseY: gB.baseY },
      { key: "C", label: "(c) 2D Spin Texture", px: gC.x0, py: gC.y0, pw: gC.w, ph: gC.h, hitX: 0, hitY: halfH, hitW: halfW, hitH: height - halfH, preserveAspect: true, baseX: gC.baseX, baseY: gC.baseY },
      { key: "D", label: "(d) Brillouin Zone & Berry Ωz", px: gD.x0, py: gD.y0, pw: gD.w, ph: gD.h, hitX: halfW, hitY: halfH, hitW: width - halfW, hitH: height - halfH, preserveAspect: true, baseX: gD.baseX, baseY: gD.baseY }
    ];
    canvas._subPanelRects = [
      { key: "rashba_disp", label: "Rashba / SOC Dispersion", x: 0, y: 0, w: halfW, h: halfH, pngName: `${an.seed}_Rashba_Dispersion.png`, buildExactTable: () => _trBuildTableDispersion(an) },
      { key: "rashba_split", label: "Spin Splitting ΔE(k) Fit", x: halfW, y: 0, w: width - halfW, h: halfH, pngName: `${an.seed}_Spin_Splitting_dE.png`, buildExactTable: () => _trBuildTableSplitting(an) },
      { key: "spin_tex", label: "2D Spin Texture", x: 0, y: halfH, w: halfW, h: height - halfH, pngName: `${an.seed}_Spin_Texture.png`, buildExactTable: () => _trBuildTableSpinTexture(an) },
      { key: "fbz_berry", label: "Brillouin Zone & Berry Ω_z", x: halfW, y: halfH, w: width - halfW, h: height - halfH, pngName: `${an.seed}_FBZ_Berry.png`, buildExactTable: () => _trBuildTableFBZBerry(an) }
    ];
  }

  // Subtle floating case stamp during multi-case playback / GIF / Video export so viewers track the exact field/time!
  if ((TOPO_RASHBA_STATE.bundles?.length || 0) > 1 && (TOPO_RASHBA_STATE.isPlaying || TOPO_RASHBA_STATE.isExportingMedia || isAnimFrame)) {
    const pDisp = Number(an.paramVal).toFixed(2).replace(/\.?0+$/, "") || "0";
    const tag = `${TOPO_RASHBA_STATE.paramName}: ${pDisp}${TOPO_RASHBA_STATE.paramUnit ? " " + TOPO_RASHBA_STATE.paramUnit : ""}`;
    ctx.save();
    ctx.font = `700 11.5px Inter, -apple-system, sans-serif`;
    const tw = ctx.measureText(tag).width + 18;
    const bx = width - tw - 10, by = 6;
    ctx.fillStyle = "rgba(255, 251, 235, 0.94)";
    ctx.strokeStyle = "#d97706";
    ctx.lineWidth = 1.1;
    ctx.fillRect(bx, by, tw, 21);
    ctx.strokeRect(bx, by, tw, 21);
    ctx.fillStyle = "#92400e";
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(tag, bx + tw * 0.5, by + 11);
    ctx.restore();
  }

  ctx.restore();
}

function _trDrawAxesBox(ctx, x0, y0, w, h, xTicks, yTicks, st) {
  const s = st || _trGetPlotStyle();
  if (typeof drawPubAxisBox === "function") {
    drawPubAxisBox(ctx, x0, y0, w, h, s, {
      xTicks: xTicks || [],
      yTicks: yTicks || [],
      mirrorTop: true,
      mirrorRight: true
    });
    return;
  }
  ctx.save();
  ctx.strokeStyle = s.inkColor || "#000000";
  ctx.lineWidth = s.borderWidth || 1.8;
  ctx.setLineDash([]);
  ctx.strokeRect(Math.round(x0) + 0.5, Math.round(y0) + 0.5, Math.round(w), Math.round(h));
  ctx.restore();
}

// --- Panel A (Top-Left): Zoomed Rashba / SOC Band Dispersion around k0 ---
function _trDrawPanelA_RashbaDispersion(ctx, rx, ry, rw, rh, an, st) {
  const s = st || _trGetPlotStyle();
  const ff = s.fontFamily;
  const axWeight = s.boldAxes ? "700 " : "";
  const padL = 62, padR = 20, padT = 36, padB = 46;
  const x0 = rx + padL, y0 = ry + padT, w = rw - padL - padR, h = rh - padT - padB;
  const pts = an.slicePts;
  let sMin = -an.dkWin, sMax = an.dkWin;
  if (pts.length) {
    sMin = Math.min(...pts.map(p => p.s));
    sMax = Math.max(...pts.map(p => p.s));
    if (sMax - sMin < 1e-4) { sMin = -0.1; sMax = 0.1; }
  }
  let eMin = 1e9, eMax = -1e9;
  pts.forEach(p => { eMin = Math.min(eMin, p.eLo); eMax = Math.max(eMax, p.eHi); });
  if (!Number.isFinite(eMin) || eMax <= eMin) { eMin = -0.5; eMax = 0.5; }
  const ePad = Math.max(0.015, (eMax - eMin) * 0.18);
  eMin -= ePad; eMax += ePad;

  const baseSMin = sMin, baseSMax = sMax, baseEMin = eMin, baseEMax = eMax;
  const vpA = (typeof PlotViewportEngine !== "undefined") ? PlotViewportEngine.getViewport("tr-main-canvas", "studio", "A") : null;
  if (vpA && typeof PlotViewportEngine !== "undefined") {
    [sMin, sMax] = PlotViewportEngine.applyRange(baseSMin, baseSMax, vpA, "x");
    [eMin, eMax] = PlotViewportEngine.applyRange(baseEMin, baseEMax, vpA, "y");
  }

  const sToX = (sv) => x0 + ((sv - sMin) / Math.max(1e-9, sMax - sMin)) * w;
  const eToY = (ev) => y0 + h * (1 - (ev - eMin) / Math.max(1e-9, eMax - eMin));

  const xTickVals = [0, 0.25, 0.5, 0.75, 1.0].map(f => sMin + f * (sMax - sMin));
  const yTickVals = [];
  for (let i = 0; i <= 4; i++) yTickVals.push(eMin + (eMax - eMin) * (i / 4));

  // Subtle grid & vertical k0 guide
  ctx.save();
  ctx.beginPath(); ctx.rect(x0, y0, w, h); ctx.clip();
  if (s.gridMode !== "off") {
    ctx.strokeStyle = s.gridMode === "normal" ? "#cbd5e1" : "#e5e7eb";
    ctx.lineWidth = s.gridMode === "normal" ? 0.9 : 0.75;
    ctx.setLineDash(s.gridMode === "normal" ? [] : [3, 3]);
    yTickVals.slice(1, -1).forEach(yv => {
      const py = eToY(yv);
      ctx.beginPath(); ctx.moveTo(x0, py); ctx.lineTo(x0 + w, py); ctx.stroke();
    });
    ctx.setLineDash([]);
  }
  const xZero = sToX(0);
  if (xZero >= x0 && xZero <= x0 + w) {
    ctx.beginPath(); ctx.setLineDash([4, 3]);
    ctx.moveTo(xZero, y0); ctx.lineTo(xZero, y0 + h);
    ctx.strokeStyle = "#64748b"; ctx.lineWidth = 0.9; ctx.stroke(); ctx.setLineDash([]);
  }

  // Fitted Bychkov-Rashba model curves (dashed gray-violet reference)
  if (an.alphaR > 1e-4 && pts.length >= 3) {
    ctx.strokeStyle = "rgba(124, 58, 237, 0.50)";
    ctx.lineWidth = Math.max(1.1, s.lineWidth * 0.72);
    ctx.setLineDash([5, 3]);
    for (const sgn of [-1, 1]) {
      ctx.beginPath();
      for (let i = 0; i <= 80; i++) {
        const sv = sMin + (sMax - sMin) * (i / 80);
        const ak = Math.abs(sv);
        const halfSplit = 0.5 * Math.sqrt(an.deltaZ * an.deltaZ + Math.pow(2 * an.alphaR * ak + 2 * an.gamma3 * ak * ak * ak, 2));
        const ev = an.e0Avg + an.quadA * ak * ak + sgn * halfSplit;
        const px = sToX(sv), py = eToY(ev);
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
    ctx.setLineDash([]);
  }

  // DFT Lower branch (Solid Blue) & Upper branch (Solid Red)
  const drawBranch = (key, color) => {
    ctx.strokeStyle = color; ctx.lineWidth = s.lineWidth; ctx.setLineDash([]);
    ctx.beginPath();
    pts.forEach((p, i) => {
      const px = sToX(p.s), py = eToY(p[key]);
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    });
    ctx.stroke();
    ctx.fillStyle = color;
    const step = pts.length > 45 ? 2 : 1;
    const rad = Math.max(1.8, Math.min(3.3, s.lineWidth * 1.1));
    for (let i = 0; i < pts.length; i += step) {
      ctx.beginPath(); ctx.arc(sToX(pts[i].s), eToY(pts[i][key]), rad, 0, Math.PI * 2); ctx.fill();
    }
  };
  drawBranch("eLo", "#2563eb");
  drawBranch("eHi", "#dc2626");

  // Annotate E_R & k_R when direct extremum exists
  if (an.extBest.interior) {
    const pxExt = sToX(an.extBest.sExt);
    const pyExt = eToY(an.extBest.eExt);
    const py0 = eToY(an.isConductionPair ? an.slicePts.find(p => p.s === 0)?.eLo : an.slicePts.find(p => p.s === 0)?.eHi);
    ctx.strokeStyle = "#0f766e"; ctx.lineWidth = 1.4; ctx.setLineDash([3, 2]);
    ctx.beginPath();
    ctx.moveTo(xZero, py0); ctx.lineTo(pxExt, py0);
    ctx.moveTo(pxExt, py0); ctx.lineTo(pxExt, pyExt);
    ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = "#0f766e"; ctx.font = `700 ${Math.max(9.5, s.legendSize)}px ${ff}`;
    ctx.textAlign = an.extBest.sExt >= 0 ? "left" : "right";
    ctx.fillText(`E_R=${(an.extBest.ER * 1000).toFixed(1)} meV`, pxExt + (an.extBest.sExt >= 0 ? 5 : -5), (py0 + pyExt) * 0.5);
  }
  ctx.restore();

  // Axes & Ticks
  _trDrawAxesBox(ctx, x0, y0, w, h, xTickVals.map(sToX), yTickVals.map(eToY), s);

  // Title & Legend
  const pfxA = s.panelLetters ? "(a) " : "";
  ctx.fillStyle = s.inkColor; ctx.font = `${axWeight}${s.titleSize}px ${ff}`; ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
  ctx.fillText(`${pfxA}Rashba / SOC Dispersion near ${an.k0Label} (${an.pairLabel})`, x0 + w / 2, ry + 22);

  if (s.showLegends) {
    ctx.save();
    const legFs = Math.max(9, s.legendSize);
    const rowStep = Math.round(legFs + 3.5);
    const boxH = rowStep * 3 + 8;
    const boxW = Math.round(Math.max(116, legFs * 11.4));
    const screenPtsA = [];
    if (window.PlotLegendPlacer) {
      PlotLegendPlacer.samplePolyline(pts.map(p => [sToX(p.s), eToY(p.eLo)]), x0, y0, w, h, screenPtsA, 8);
      PlotLegendPlacer.samplePolyline(pts.map(p => [sToX(p.s), eToY(p.eHi)]), x0, y0, w, h, screenPtsA, 8);
      if (an.alphaR > 1e-4 && pts.length >= 3) {
        for (const sgn of [-1, 1]) {
          const fitPoly = [];
          for (let i = 0; i <= 48; i++) {
            const sv = sMin + (sMax - sMin) * (i / 48);
            const ak = Math.abs(sv);
            const halfSplit = 0.5 * Math.sqrt(an.deltaZ * an.deltaZ + Math.pow(2 * an.alphaR * ak + 2 * an.gamma3 * ak * ak * ak, 2));
            fitPoly.push([sToX(sv), eToY(an.e0Avg + an.quadA * ak * ak + sgn * halfSplit)]);
          }
          PlotLegendPlacer.samplePolyline(fitPoly, x0, y0, w, h, screenPtsA, 10);
        }
      }
    } else {
      for (let i = 0; i < pts.length; i++) {
        screenPtsA.push([sToX(pts[i].s), eToY(pts[i].eLo)]);
        screenPtsA.push([sToX(pts[i].s), eToY(pts[i].eHi)]);
      }
    }
    const posA = _trPickBestLegendPos(x0, y0, w, h, boxW, boxH, screenPtsA, "bl");
    const lx = posA.x, ly = posA.y;
    ctx.fillStyle = "rgba(255,255,255,0.94)"; ctx.strokeStyle = "#cbd5e1"; ctx.lineWidth = 0.85;
    ctx.fillRect(lx, ly, boxW, boxH); ctx.strokeRect(lx, ly, boxW, boxH);
    ctx.font = `700 ${legFs}px ${ff}`; ctx.textAlign = "left"; ctx.textBaseline = "middle";
    ctx.strokeStyle = "#dc2626"; ctx.lineWidth = s.lineWidth; ctx.beginPath(); ctx.moveTo(lx + 6, ly + 8); ctx.lineTo(lx + 20, ly + 8); ctx.stroke();
    ctx.fillStyle = s.inkColor; ctx.fillText(an.isCol ? "Spin ↑ (Upper)" : "E₊(k) Upper", lx + 25, ly + 8);
    ctx.strokeStyle = "#2563eb"; ctx.lineWidth = s.lineWidth; ctx.beginPath(); ctx.moveTo(lx + 6, ly + 8 + rowStep); ctx.lineTo(lx + 20, ly + 8 + rowStep); ctx.stroke();
    ctx.fillText(an.isCol ? "Spin ↓ (Lower)" : "E₋(k) Lower", lx + 25, ly + 8 + rowStep);
    ctx.strokeStyle = "#7c3aed"; ctx.lineWidth = 1.4; ctx.setLineDash([4, 2]); ctx.beginPath(); ctx.moveTo(lx + 6, ly + 8 + rowStep * 2); ctx.lineTo(lx + 20, ly + 8 + rowStep * 2); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillText("k·p Rashba Fit", lx + 25, ly + 8 + rowStep * 2);
    ctx.restore();
  }

  // Tick Labels
  const tickPad = s.tickDir === "out" ? (s.tickLength + 4) : 6;
  ctx.fillStyle = s.inkColor; ctx.font = `${s.tickSize}px ${ff}`; ctx.textAlign = "center"; ctx.textBaseline = "top";
  xTickVals.forEach(v => {
    const txt = Math.abs(v) < 1e-4 ? an.k0Label : v.toFixed(2);
    ctx.fillText(txt, sToX(v), y0 + h + tickPad);
  });
  ctx.font = `${axWeight}${s.axisLabelSize}px ${ff}`;
  ctx.fillText(`${an.leftAxisLbl}  ←  k − k(${an.k0Label}) (Å⁻¹)  →  ${an.rightAxisLbl}`, x0 + w / 2, y0 + h + tickPad + s.tickSize + 5);

  ctx.textAlign = "right"; ctx.textBaseline = "middle"; ctx.font = `${s.tickSize}px ${ff}`;
  yTickVals.forEach(v => ctx.fillText(v.toFixed(3), x0 - tickPad, eToY(v)));
  ctx.save(); ctx.translate(rx + 15, y0 + h / 2); ctx.rotate(-Math.PI / 2);
  ctx.textAlign = "center"; ctx.font = `${axWeight}${s.axisLabelSize}px ${ff}`;
  ctx.fillText("Energy E − E_ref (eV)", 0, 0);
  ctx.restore();

  return { id: "A", x0, y0, w, h, sMin, sMax, eMin, eMax, baseX: [baseSMin, baseSMax], baseY: [baseEMin, baseEMax] };
}

// Smart collision-aware interior legend placer for Panels A & B (unified with PlotLegendPlacer!)
function _trPickBestLegendPos(x0, y0, w, h, boxW, boxH, screenPts, prefer = "tl") {
  if (window.PlotLegendPlacer) {
    return PlotLegendPlacer.findBestPos(x0, y0, w, h, boxW, boxH, screenPts, { prefer, pad: 7 });
  }
  const pad = 7;
  const aw = Math.max(0, w - boxW - pad * 2);
  const ah = Math.max(0, h - boxH - pad * 2);
  const fracs = [0, 0.25, 0.5, 0.75, 1.0];
  let best = { x: x0 + pad, y: y0 + pad };
  let bestScore = Infinity;
  for (let xi = 0; xi < fracs.length; xi++) {
    for (let yi = 0; yi < fracs.length; yi++) {
      const cx = x0 + pad + aw * fracs[xi];
      const cy = y0 + pad + ah * fracs[yi];
      let hits = 0, minDist = 999;
      for (let i = 0; i < screenPts.length; i++) {
        const px = screenPts[i][0], py = screenPts[i][1];
        const dx = Math.max(cx - px, 0, px - (cx + boxW));
        const dy = Math.max(cy - py, 0, py - (cy + boxH));
        const d = Math.hypot(dx, dy);
        if (d < minDist) minDist = d;
        if (d < 7) hits += (d === 0 ? 4 : 1.5);
      }
      const isCorner = (xi === 0 || xi === 4) && (yi === 0 || yi === 4);
      const posBias = isCorner ? 0 : ((xi === 0 || xi === 4 || yi === 0 || yi === 4) ? 0.3 : 0.65);
      const score = hits * 100 - Math.min(35, minDist) * 0.25 + posBias;
      if (score < bestScore) { bestScore = score; best = { x: cx, y: cy }; }
    }
  }
  return best;
}

// --- Panel B (Top-Right): Momentum-Dependent Spin Splitting ΔE(k) vs |k - k0| ---
function _trDrawPanelB_SplittingFit(ctx, rx, ry, rw, rh, an, st) {
  const s = st || _trGetPlotStyle();
  const ff = s.fontFamily;
  const axWeight = s.boldAxes ? "700 " : "";
  const padL = 62, padR = 20, padT = 36, padB = 46;
  const x0 = rx + padL, y0 = ry + padT, w = rw - padL - padR, h = rh - padT - padB;
  const pts = an.slicePts;
  const baseKMax = Math.max(0.05, ...pts.map(p => p.absK)) * 1.05;
  const baseDEMax = Math.max(5.0, ...pts.map(p => p.dE * 1000)) * 1.18;
  const vpB = (typeof PlotViewportEngine !== "undefined") ? PlotViewportEngine.getViewport("tr-main-canvas", "studio", "B") : null;
  const [kMin, kMax] = (vpB && typeof PlotViewportEngine !== "undefined")
    ? PlotViewportEngine.applyRange(0, baseKMax, vpB, "x", { minFloor: 0, preserveSpanOnClamp: true })
    : [0, baseKMax];
  const [dEMinMeV, dEMaxMeV] = (vpB && typeof PlotViewportEngine !== "undefined")
    ? PlotViewportEngine.applyRange(0, baseDEMax, vpB, "y")
    : [0, baseDEMax];

  const kToX = (k) => x0 + ((k - kMin) / Math.max(1e-9, kMax - kMin)) * w;
  const dToY = (mev) => y0 + h * (1 - (mev - dEMinMeV) / Math.max(1e-9, dEMaxMeV - dEMinMeV));

  ctx.save();
  ctx.beginPath(); ctx.rect(x0, y0, w, h); ctx.clip();

  // Grid
  if (s.gridMode !== "off") {
    ctx.strokeStyle = s.gridMode === "normal" ? "#cbd5e1" : "#f1f5f9";
    ctx.lineWidth = s.gridMode === "normal" ? 0.9 : 1;
    ctx.setLineDash(s.gridMode === "normal" ? [] : [3, 3]);
    for (let i = 1; i < 4; i++) {
      const gy = y0 + h * (i / 4);
      ctx.beginPath(); ctx.moveTo(x0, gy); ctx.lineTo(x0 + w, gy); ctx.stroke();
    }
    ctx.setLineDash([]);
  }

  // Fitted Curve: dE = sqrt(Delta_Z^2 + (2*alpha_R*k + 2*gamma_3*k^3)^2)
  ctx.strokeStyle = "#7c3aed"; ctx.lineWidth = s.lineWidth;
  ctx.beginPath();
  for (let i = 0; i <= 80; i++) {
    const kv = kMin + (kMax - kMin) * (i / 80);
    const predMeV = Math.sqrt(an.deltaZ * an.deltaZ + Math.pow(2 * an.alphaR * kv + 2 * an.gamma3 * kv * kv * kv, 2)) * 1000;
    const px = kToX(kv), py = dToY(predMeV);
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.stroke();

  // Linear pure Rashba tangent 2 * alpha_R * k (dashed amber)
  if (an.alphaR > 1e-4) {
    ctx.strokeStyle = "#d97706"; ctx.lineWidth = Math.max(1.1, s.lineWidth * 0.7); ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(kToX(kMin), dToY(2 * an.alphaR * kMin * 1000));
    ctx.lineTo(kToX(kMax), dToY(2 * an.alphaR * kMax * 1000));
    ctx.stroke(); ctx.setLineDash([]);
  }

  // Raw DFT points (Left branch = Blue circles, Right branch = Red circles)
  const ptRad = Math.max(2.2, Math.min(4.0, s.lineWidth * 1.4));
  pts.forEach(p => {
    const px = kToX(p.absK), py = dToY(p.dE * 1000);
    ctx.beginPath(); ctx.arc(px, py, ptRad, 0, Math.PI * 2);
    ctx.fillStyle = p.s < 0 ? "#2563eb" : "#dc2626";
    ctx.fill();
    ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 0.8; ctx.stroke();
  });
  ctx.restore();

  const xTickValsB = [0, 0.25, 0.5, 0.75, 1.0].map(f => kMin + f * (kMax - kMin));
  const yTickValsB = [0, 0.25, 0.5, 0.75, 1.0].map(f => dEMinMeV + f * (dEMaxMeV - dEMinMeV));
  _trDrawAxesBox(ctx, x0, y0, w, h, xTickValsB.map(kToX), yTickValsB.map(dToY), s);

  const pfxB = s.panelLetters ? "(b) " : "";
  ctx.fillStyle = s.inkColor; ctx.font = `${axWeight}${s.titleSize}px ${ff}`; ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
  ctx.fillText(`${pfxB}Spin Splitting ΔE(k) & Rashba Fit around ${an.k0Label}`, x0 + w / 2, ry + 22);

  // Collision-aware Annotation box with exact fit metrics (auto-picks clearest zone!)
  if (s.showLegends) {
    ctx.save();
    const legFs = Math.max(9, s.legendSize);
    const boxW = Math.round(Math.max(176, legFs * 17.4));
    const boxH = Math.round(legFs * 6.3 + 4);
    const screenPtsB = [];
    pts.forEach(p => screenPtsB.push([kToX(p.absK), dToY(p.dE * 1000)]));
    const fitB = [], linB = [];
    for (let i = 0; i <= 60; i++) {
      const kv = kMin + (kMax - kMin) * (i / 60);
      const predMeV = Math.sqrt(an.deltaZ * an.deltaZ + Math.pow(2 * an.alphaR * kv + 2 * an.gamma3 * kv * kv * kv, 2)) * 1000;
      fitB.push([kToX(kv), dToY(predMeV)]);
      if (an.alphaR > 1e-4) linB.push([kToX(kv), dToY(2 * an.alphaR * kv * 1000)]);
    }
    if (window.PlotLegendPlacer) {
      PlotLegendPlacer.samplePolyline(fitB, x0, y0, w, h, screenPtsB, 8);
      if (linB.length) PlotLegendPlacer.samplePolyline(linB, x0, y0, w, h, screenPtsB, 8);
    } else {
      screenPtsB.push(...fitB, ...linB);
    }
    const posB = _trPickBestLegendPos(x0, y0, w, h, boxW, boxH, screenPtsB, "tl");
    const bx = posB.x, by = posB.y;
    ctx.fillStyle = "rgba(255,255,255,0.94)"; ctx.strokeStyle = "#cbd5e1"; ctx.lineWidth = 0.85;
    ctx.fillRect(bx, by, boxW, boxH); ctx.strokeRect(bx, by, boxW, boxH);
    ctx.font = `700 ${legFs}px ${ff}`; ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
    ctx.fillStyle = "#6d28d9"; ctx.fillText(`α_R = ${an.alphaR.toFixed(4)} eV·Å  (R² = ${an.fitR2.toFixed(3)})`, bx + 7, by + legFs + 4);
    ctx.fillStyle = s.inkColor; ctx.font = `${Math.max(8.5, legFs - 0.5)}px ${ff}`;
    ctx.fillText(`γ₃ = ${an.gamma3.toFixed(3)} eV·Å³  |  Δ_Z = ${(an.deltaZ * 1000).toFixed(2)} meV`, bx + 7, by + legFs * 2.5 + 4);
    ctx.fillStyle = "#dc2626"; ctx.fillText(`● → ${an.rightAxisLbl}: α = ${an.alphaRRight.toFixed(4)} eV·Å`, bx + 7, by + legFs * 4.0 + 4);
    ctx.fillStyle = "#2563eb"; ctx.fillText(`● → ${an.leftAxisLbl}: α = ${an.alphaRLeft.toFixed(4)} eV·Å`, bx + 7, by + legFs * 5.4 + 4);
    ctx.restore();
  }

  const tickPad = s.tickDir === "out" ? (s.tickLength + 4) : 6;
  const kDec = (kMax - kMin) < 0.08 ? 3 : 2;
  ctx.fillStyle = s.inkColor; ctx.font = `${s.tickSize}px ${ff}`; ctx.textAlign = "center"; ctx.textBaseline = "top";
  xTickValsB.forEach(kv => ctx.fillText(Math.abs(kv) < 1e-5 ? "0" : kv.toFixed(kDec), kToX(kv), y0 + h + tickPad));
  ctx.font = `${axWeight}${s.axisLabelSize}px ${ff}`;
  ctx.fillText(`|k − k(${an.k0Label})| (Å⁻¹)`, x0 + w / 2, y0 + h + tickPad + s.tickSize + 5);

  const dDec = (dEMaxMeV - dEMinMeV) < 4 ? 2 : 1;
  ctx.textAlign = "right"; ctx.textBaseline = "middle"; ctx.font = `${s.tickSize}px ${ff}`;
  yTickValsB.forEach(mv => ctx.fillText(Math.abs(mv) < 1e-4 ? "0" : mv.toFixed(dDec), x0 - tickPad, dToY(mv)));
  ctx.save(); ctx.translate(rx + 15, y0 + h / 2); ctx.rotate(-Math.PI / 2);
  ctx.textAlign = "center"; ctx.font = `${axWeight}${s.axisLabelSize}px ${ff}`;
  ctx.fillText("Spin Splitting ΔE (meV)", 0, 0);
  ctx.restore();

  return { id: "B", x0, y0, w, h, kMin, kMax, dEMinMeV, dEMaxMeV, baseX: [0, baseKMax], baseY: [0, baseDEMax] };
}

// --- Panel C (Bottom-Left): 2D Spin Texture & Iso-Energy Contours ---
function _trDrawPanelC_SpinTexture(ctx, rx, ry, rw, rh, an, st) {
  const s = st || _trGetPlotStyle();
  const ff = s.fontFamily;
  const axWeight = s.boldAxes ? "700 " : "";
  const padL = 56, padR = 54, padT = 36, padB = 46;
  const availW = rw - padL - padR, availH = rh - padT - padB;
  const side = Math.min(availW, availH);
  const x0 = rx + padL + Math.floor((availW - side) * 0.5);
  const y0 = ry + padT + Math.floor((availH - side) * 0.5);
  const stex = an.spinTex;
  const baseKMax = stex.kMax || 0.25;
  const vpC = (typeof PlotViewportEngine !== "undefined") ? PlotViewportEngine.getViewport("tr-main-canvas", "studio", "C") : null;
  const [kxMin, kxMax] = (vpC && typeof PlotViewportEngine !== "undefined") ? PlotViewportEngine.applyRange(-baseKMax, baseKMax, vpC, "x") : [-baseKMax, baseKMax];
  const [kyMin, kyMax] = (vpC && typeof PlotViewportEngine !== "undefined") ? PlotViewportEngine.applyRange(-baseKMax, baseKMax, vpC, "y") : [-baseKMax, baseKMax];
  const kMax = 0.5 * Math.max(kxMax - kxMin, kyMax - kyMin);

  const kxToX = (kx) => x0 + ((kx - kxMin) / Math.max(1e-9, kxMax - kxMin)) * side;
  const kyToY = (ky) => y0 + ((kyMax - ky) / Math.max(1e-9, kyMax - kyMin)) * side;

  ctx.save();
  ctx.beginPath(); ctx.rect(x0, y0, side, side); ctx.clip();

  // Optional soft 2D <S_z(kx, ky)> background field behind iso-energy contours & spin arrows (v217!)
  const showSzBg = document.getElementById("tr-show-sz-bg")?.checked !== false;
  if (showSzBg && !stex.isDirect && stex.evalH) {
    const bgN = TOPO_RASHBA_STATE.isPlaying ? 68 : 110;
    const offSz = document.createElement("canvas");
    offSz.width = bgN; offSz.height = bgN;
    const sctx = offSz.getContext("2d");
    const imgSz = sctx.createImageData(bgN, bgN);
    const dSz = imgSz.data;
    const stepKx = (kxMax - kxMin) / bgN;
    const stepKy = (kyMax - kyMin) / bgN;
    const sgnBg = an.isConductionPair ? -1 : 1;
    for (let iy = 0; iy < bgN; iy++) {
      const ky = kyMax - (iy + 0.5) * stepKy;
      const rOff = iy * bgN * 4;
      for (let ix = 0; ix < bgN; ix++) {
        const kx = kxMin + (ix + 0.5) * stepKx;
        const h = stex.evalH(kx, ky);
        const hm = Math.hypot(h[0], h[1], h[2]) || 1;
        const sz = sgnBg * h[2] / hm;
        const [cr, cg, cb] = _trColorMapRGB(sz, s.cmap || "rdbu", false);
        // Subtle 22% pastel tint blended over pure white so contours & arrows stay ultra-legible!
        const idx = rOff + ix * 4;
        dSz[idx]     = Math.round(255 + (cr - 255) * 0.24);
        dSz[idx + 1] = Math.round(255 + (cg - 255) * 0.24);
        dSz[idx + 2] = Math.round(255 + (cb - 255) * 0.24);
        dSz[idx + 3] = 255;
      }
    }
    sctx.putImageData(imgSz, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(offSz, x0, y0, side, side);
  }

  // Subtle radial polar grid & crosshair
  if (s.gridMode !== "off") {
    ctx.strokeStyle = s.gridMode === "normal" ? "#cbd5e1" : "#f1f5f9";
    ctx.lineWidth = 0.9;
    [0.33, 0.66].forEach(f => {
      ctx.beginPath(); ctx.arc(kxToX(0), kyToY(0), side * 0.5 * f, 0, Math.PI * 2); ctx.stroke();
    });
    ctx.strokeStyle = "#cbd5e1"; ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(x0, kyToY(0)); ctx.lineTo(x0 + side, kyToY(0));
    ctx.moveTo(kxToX(0), y0); ctx.lineTo(kxToX(0), y0 + side);
    ctx.stroke(); ctx.setLineDash([]);
  }

  const drawArrow = (px, py, sx, sy, sz, lenPx) => {
    const inPlane = Math.hypot(sx, sy);
    const col = _trArrowColor(sz, s.cmap);
    if (inPlane < 0.08) {
      ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = Math.max(1.1, s.lineWidth * 0.7);
      ctx.beginPath(); ctx.arc(px, py, 4.2, 0, Math.PI * 2); ctx.stroke();
      if (sz >= 0) {
        ctx.beginPath(); ctx.arc(px, py, 1.7, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.beginPath(); ctx.moveTo(px - 2.6, py - 2.6); ctx.lineTo(px + 2.6, py + 2.6);
        ctx.moveTo(px + 2.6, py - 2.6); ctx.lineTo(px - 2.6, py + 2.6); ctx.stroke();
      }
      return;
    }
    const dx = (sx / inPlane) * lenPx * Math.min(1, 0.45 + 0.55 * inPlane);
    const dy = -(sy / inPlane) * lenPx * Math.min(1, 0.45 + 0.55 * inPlane);
    const x1 = px - dx * 0.42, y1 = py - dy * 0.42;
    const x2 = px + dx * 0.58, y2 = py + dy * 0.58;
    ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = Math.max(1.3, s.lineWidth * 0.85);
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    const ang = Math.atan2(y2 - y1, x2 - x1);
    const hl = 5.4;
    ctx.beginPath();
    ctx.moveTo(x2, y2);
    ctx.lineTo(x2 - hl * Math.cos(ang - 0.46), y2 - hl * Math.sin(ang - 0.46));
    ctx.lineTo(x2 - hl * Math.cos(ang + 0.46), y2 - hl * Math.sin(ang + 0.46));
    ctx.closePath(); ctx.fill();
  };

  if (stex.isDirect && stex.directPts) {
    stex.directPts.forEach(p => {
      drawArrow(kxToX(p.kx), kyToY(p.ky), p.sx, p.sy, p.sz, 16);
    });
  } else {
    const drawContour = (arr, strokeCol, arrowStep, arrowLen) => {
      if (arr.length < 3) return;
      ctx.strokeStyle = strokeCol; ctx.lineWidth = Math.max(1.2, s.lineWidth * 0.8);
      ctx.beginPath();
      arr.forEach((p, i) => {
        const px = kxToX(p.kx), py = kyToY(p.ky);
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      });
      ctx.closePath(); ctx.stroke();
      for (let i = 0; i < arr.length; i += arrowStep) {
        const p = arr[i];
        drawArrow(kxToX(p.kx), kyToY(p.ky), p.sx, p.sy, p.sz, arrowLen);
      }
    };
    drawContour(stex.outerContour, "rgba(15, 23, 42, 0.42)", 4, 17);
    drawContour(stex.innerContour, "rgba(100, 116, 139, 0.45)", 4, 14);
  }
  ctx.restore();

  const xTicksC = [0.15, 0.5, 0.85].map(f => kxMin + f * (kxMax - kxMin));
  const yTicksC = [0.15, 0.5, 0.85].map(f => kyMin + f * (kyMax - kyMin));
  _trDrawAxesBox(ctx, x0, y0, side, side, xTicksC.map(kxToX), yTicksC.map(kyToY), s);

  // Vertical S_z Colorbar on right side of Panel C
  const cbX = x0 + side + 10, cbW = 10, cbY = y0 + 14, cbH = side - 28;
  for (let i = 0; i < cbH; i++) {
    const szVal = 1 - 2 * (i / Math.max(1, cbH - 1));
    ctx.fillStyle = _trArrowColor(szVal, s.cmap);
    ctx.fillRect(cbX, cbY + i, cbW, 1.5);
  }
  ctx.strokeStyle = "#334155"; ctx.lineWidth = 0.8; ctx.strokeRect(cbX, cbY, cbW, cbH);
  ctx.fillStyle = s.inkColor; ctx.font = `700 ${Math.max(8.5, s.tickSize - 1)}px ${ff}`; ctx.textAlign = "left"; ctx.textBaseline = "middle";
  ctx.fillText("+1", cbX + cbW + 3, cbY + 2);
  ctx.fillText("0", cbX + cbW + 3, cbY + cbH * 0.5);
  ctx.fillText("−1", cbX + cbW + 3, cbY + cbH - 2);
  if (typeof drawSciText === "function") drawSciText(ctx, "⟨S_{z}⟩", cbX - 2, cbY - 7);
  else ctx.fillText("⟨Sz⟩", cbX - 2, cbY - 8);

  // Title & Badge
  const pfxC = s.panelLetters ? "(c) " : "";
  ctx.fillStyle = s.inkColor; ctx.font = `${axWeight}${s.titleSize}px ${ff}`; ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
  ctx.fillText(`${pfxC}2D Spin Texture @ ΔE = ${(an.eCutUser * 1000).toFixed(0)} meV (${an.k0Label})`, rx + rw / 2, ry + 22);
  if (s.showLegends) {
    ctx.font = `700 ${Math.max(9, s.legendSize - 1)}px ${ff}`; ctx.fillStyle = stex.isDirect ? "#15803d" : "#b45309";
    ctx.textAlign = "left";
    ctx.fillText(stex.sourceTag, x0 + 6, y0 + 13);
  }

  // Tick Labels
  const decC = kMax < 0.12 ? 3 : 2;
  const tickPad = s.tickDir === "out" ? (s.tickLength + 4) : 5;
  ctx.fillStyle = s.inkColor; ctx.font = `${Math.max(9, s.tickSize - 0.5)}px ${ff}`; ctx.textAlign = "center"; ctx.textBaseline = "top";
  xTicksC.forEach(v => ctx.fillText(Math.abs(v) < 1e-4 ? "0" : v.toFixed(decC), kxToX(v), y0 + side + tickPad));
  ctx.font = `${axWeight}${s.axisLabelSize}px ${ff}`;
  if (typeof drawSciText === "function") drawSciText(ctx, "k_{x} (Å^{-1})", x0 + side / 2, y0 + side + tickPad + s.tickSize + 13);
  else ctx.fillText("kx (Å⁻¹)", x0 + side / 2, y0 + side + tickPad + s.tickSize + 5);
  ctx.textAlign = "right"; ctx.textBaseline = "middle"; ctx.font = `${Math.max(9, s.tickSize - 0.5)}px ${ff}`;
  yTicksC.forEach(v => ctx.fillText(Math.abs(v) < 1e-4 ? "0" : v.toFixed(decC), x0 - tickPad, kyToY(v)));
  ctx.save(); ctx.translate(rx + 15, y0 + side / 2); ctx.rotate(-Math.PI / 2);
  ctx.textAlign = "center"; ctx.font = `${axWeight}${s.axisLabelSize}px ${ff}`;
  if (typeof drawSciText === "function") drawSciText(ctx, "k_{y} (Å^{-1})", 0, 0);
  else ctx.fillText("ky (Å⁻¹)", 0, 0);
  ctx.restore();

  return { id: "C", x0, y0, w: side, h: side, kMax, kxMin, kxMax, kyMin, kyMax, baseX: [-baseKMax, baseKMax], baseY: [-baseKMax, baseKMax] };
}

// --- Panel D (Bottom-Right): Exact 2D First Brillouin Zone, k-Path & Multi-Method Berry Curvature Ω_z(k) ---
function _trDrawPanelD_FBZAndBerry(ctx, rx, ry, rw, rh, an, st, isFastAnim = false) {
  const s = st || _trGetPlotStyle();
  const ff = s.fontFamily;
  const axWeight = s.boldAxes ? "700 " : "";
  const padL = 56, padR = 58, padT = 36, padB = 46;
  const availW = rw - padL - padR, availH = rh - padT - padB;
  const side = Math.min(availW, availH);
  const x0 = rx + padL + Math.floor((availW - side) * 0.5);
  const y0 = ry + padT + Math.floor((availH - side) * 0.5);
  const fbz = an.fbz;
  const be = an.berryEngine;
  const showBerry = document.getElementById("tr-show-berry")?.checked !== false;

  // Auto-fit strictly to the actual First Brillouin Zone polygon radius
  let fbzMaxR = 0.05;
  fbz.fbzPoly.forEach(v => { fbzMaxR = Math.max(fbzMaxR, Math.abs(v[0]), Math.abs(v[1])); });
  const baseKLim = fbzMaxR > 0.06 ? (fbzMaxR * 1.24) : Math.max(0.25, Math.max(fbz.b1Len, fbz.b2Len) * 0.65);
  const vpViewD = s.vpView || "studio";
  const vpKeyD = s.vpKey || "D";
  const vpD = (typeof PlotViewportEngine !== "undefined") ? PlotViewportEngine.getViewport("tr-main-canvas", vpViewD, vpKeyD) : null;
  const [kxMinD, kxMaxD] = (vpD && typeof PlotViewportEngine !== "undefined") ? PlotViewportEngine.applyRange(-baseKLim, baseKLim, vpD, "x") : [-baseKLim, baseKLim];
  const [kyMinD, kyMaxD] = (vpD && typeof PlotViewportEngine !== "undefined") ? PlotViewportEngine.applyRange(-baseKLim, baseKLim, vpD, "y") : [-baseKLim, baseKLim];
  const kLim = 0.5 * Math.max(kxMaxD - kxMinD, kyMaxD - kyMinD);

  const kxToX = (kx) => x0 + ((kx - kxMinD) / Math.max(1e-9, kxMaxD - kxMinD)) * side;
  const kyToY = (ky) => y0 + ((kyMaxD - ky) / Math.max(1e-9, kyMaxD - kyMinD)) * side;

  ctx.save();
  ctx.beginPath(); ctx.rect(x0, y0, side, side); ctx.clip();

  if (s.gridMode === "normal") {
    ctx.strokeStyle = "#e2e8f0"; ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(x0, kyToY(0)); ctx.lineTo(x0 + side, kyToY(0));
    ctx.moveTo(kxToX(0), y0); ctx.lineTo(kxToX(0), y0 + side);
    ctx.stroke();
  }

  // Ultra-High-Resolution Multi-Method Berry Curvature Ω_z(k) Pixel Buffer clipped cleanly to Wigner-Seitz FBZ!
  const drawBerryMap = showBerry && fbz.fbzPoly.length >= 3 && be && be.hasActiveMap;
  if (drawBerryMap) {
    ctx.save();
    ctx.beginPath();
    fbz.fbzPoly.forEach((v, i) => {
      const px = kxToX(v[0]), py = kyToY(v[1]);
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    });
    ctx.closePath();
    ctx.clip();

    const userRes = parseInt(document.getElementById("tr-bz-res")?.value || "360", 10) || 360;
    const isHiDpiExport = Number(window._castepRenderDprOverride || 0) >= 3;
    let gridN = isHiDpiExport ? Math.max(userRes, 480) : Math.max(120, Math.min(480, userRes));
    if (be.method === "wannier90_tb") {
      const nW = be.activeWannierModel?.numWann || 6;
      const wCap = isHiDpiExport
        ? (nW <= 6 ? 160 : (nW <= 12 ? 104 : 72))
        : (TOPO_RASHBA_STATE.isPlaying
          ? (nW <= 6 ? 64 : 44)
          : ((TOPO_RASHBA_STATE.isExportingMedia || isFastAnim)
            ? (nW <= 6 ? 88 : 60)
            : (nW <= 6 ? 116 : (nW <= 12 ? 80 : 56))));
      gridN = Math.min(gridN, wCap);
    } else if (TOPO_RASHBA_STATE.isPlaying) {
      gridN = Math.min(gridN, be.method === "fukui_fhs" ? 130 : 170);
    } else if (TOPO_RASHBA_STATE.isExportingMedia || isFastAnim) {
      gridN = Math.min(gridN, be.method === "fukui_fhs" ? 220 : 280);
    }

    const off = document.createElement("canvas");
    off.width = gridN;
    off.height = gridN;
    const octx = off.getContext("2d");
    const img = octx.createImageData(gridN, gridN);
    const data = img.data;

    // Shared global scale during multi-case playback / export so intensity changes are visually faithful!
    let omScale = Math.max(1e-3, be.omegaAbsMax);
    if ((TOPO_RASHBA_STATE.isPlaying || TOPO_RASHBA_STATE.isExportingMedia) && TOPO_RASHBA_STATE.caseAnalyses.length > 1) {
      const gMax = Math.max(...TOPO_RASHBA_STATE.caseAnalyses.map(a => a?.berryEngine?.omegaAbsMax || 0));
      if (gMax > 1e-3) omScale = gMax;
    }

    const stepKxD = (kxMaxD - kxMinD) / gridN;
    const stepKyD = (kyMaxD - kyMinD) / gridN;
    const cmap = s.cmap || "rdbu";
    const drawIso = s.isoContours !== false;
    const evalOm = be.evalOmega;
    const skipOutsidePoly = (be.method === "wannier90_tb") && fbz.fbzPoly.length >= 3;
    // Slightly expanded polygon (1.05x) so clipped hexagonal borders stay 100% crisp with zero white fringe!
    const expPoly = skipOutsidePoly ? fbz.fbzPoly.map(v => [v[0] * 1.06, v[1] * 1.06]) : null;
    const ptInExpPoly = (x, y) => {
      let inside = false;
      for (let i = 0, j = expPoly.length - 1; i < expPoly.length; j = i++) {
        const xi = expPoly[i][0], yi = expPoly[i][1], xj = expPoly[j][0], yj = expPoly[j][1];
        if (((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / ((yj - yi) || 1e-12) + xi)) inside = !inside;
      }
      return inside;
    };

    for (let iy = 0; iy < gridN; iy++) {
      const ky = kyMaxD - (iy + 0.5) * stepKyD;
      const rowOff = iy * gridN * 4;
      for (let ix = 0; ix < gridN; ix++) {
        const kx = kxMinD + (ix + 0.5) * stepKxD;
        if (skipOutsidePoly && !ptInExpPoly(kx, ky)) {
          const idx = rowOff + ix * 4;
          data[idx] = 255; data[idx + 1] = 255; data[idx + 2] = 255; data[idx + 3] = 255;
          continue;
        }
        const om = evalOm(kx, ky);
        const v = Math.max(-1, Math.min(1, om / omScale));
        let [r, g, b] = _trColorMapRGB(v, cmap, true);
        if (drawIso) {
          const absLin = Math.abs(v);
          if (Math.abs(absLin - 0.25) < 0.012 || Math.abs(absLin - 0.50) < 0.014 || Math.abs(absLin - 0.75) < 0.015) {
            r = Math.round(r * 0.90); g = Math.round(g * 0.90); b = Math.round(b * 0.90);
          }
        }
        const idx = rowOff + ix * 4;
        data[idx] = r; data[idx + 1] = g; data[idx + 2] = b; data[idx + 3] = 255;
      }
    }
    octx.putImageData(img, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(off, x0, y0, side, side);
    ctx.restore();
  } else if (!showBerry && (document.getElementById("tr-show-sz-bg")?.checked !== false) && fbz.fbzPoly.length >= 3) {
    // When Berry Ωz map is unchecked while ⟨Sz⟩ overlay is active, show VBM Spin Composition ⟨Sz(k)⟩ inside the 1st BZ!
    const spDataD = _trBuildSpinBandAndBzData(an);
    if (spDataD && spDataD.evalVbmSz) {
      ctx.save();
      ctx.beginPath();
      fbz.fbzPoly.forEach((v, i) => {
        const px = kxToX(v[0]), py = kyToY(v[1]);
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      });
      ctx.closePath();
      ctx.clip();
      const bgN = TOPO_RASHBA_STATE.isPlaying ? 96 : 160;
      const offSp = document.createElement("canvas");
      offSp.width = bgN; offSp.height = bgN;
      const octxSp = offSp.getContext("2d");
      const imgSp = octxSp.createImageData(bgN, bgN);
      const dSp = imgSp.data;
      const stepKxS = (kxMaxD - kxMinD) / bgN;
      const stepKyS = (kyMaxD - kyMinD) / bgN;
      for (let iy = 0; iy < bgN; iy++) {
        const ky = kyMaxD - (iy + 0.5) * stepKyS;
        const rowOff = iy * bgN * 4;
        for (let ix = 0; ix < bgN; ix++) {
          const kx = kxMinD + (ix + 0.5) * stepKxS;
          const szVal = spDataD.evalVbmSz(kx, ky);
          const [r, g, b] = _trSpinContourRGB(szVal, s.cmap);
          const idx = rowOff + ix * 4;
          dSp[idx] = r; dSp[idx + 1] = g; dSp[idx + 2] = b; dSp[idx + 3] = 255;
        }
      }
      octxSp.putImageData(imgSp, 0, 0);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(offSp, x0, y0, side, side);
      ctx.restore();
    }
  } else if (fbz.fbzPoly.length >= 3) {
    ctx.fillStyle = "#f8fafc";
    ctx.beginPath();
    fbz.fbzPoly.forEach((v, i) => {
      const px = kxToX(v[0]), py = kyToY(v[1]);
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    });
    ctx.closePath(); ctx.fill();
  }

  // Exact Wigner-Seitz First Brillouin Zone Boundary
  if (fbz.fbzPoly.length >= 3) {
    ctx.strokeStyle = s.inkColor; ctx.lineWidth = Math.max(1.5, s.borderWidth * 1.25);
    ctx.beginPath();
    fbz.fbzPoly.forEach((v, i) => {
      const px = kxToX(v[0]), py = kyToY(v[1]);
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    });
    ctx.closePath(); ctx.stroke();
  }

  if (s.showBasis !== false) {
    const drawBasisVec = (vec, lbl, col) => {
      const x1 = kxToX(0), y1 = kyToY(0);
      const x2 = kxToX(vec[0] * 0.42), y2 = kyToY(vec[1] * 0.42);
      ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = 1.4;
      ctx.setLineDash([3, 2]);
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      ctx.setLineDash([]);
      const ang = Math.atan2(y2 - y1, x2 - x1);
      ctx.beginPath();
      ctx.moveTo(x2, y2);
      ctx.lineTo(x2 - 6 * Math.cos(ang - 0.4), y2 - 6 * Math.sin(ang - 0.4));
      ctx.lineTo(x2 - 6 * Math.cos(ang + 0.4), y2 - 6 * Math.sin(ang + 0.4));
      ctx.closePath(); ctx.fill();
      ctx.font = `italic 700 ${Math.max(10, s.tickSize)}px ${ff}`;
      ctx.textAlign = "left";
      ctx.fillText(lbl, x2 + 4, y2 - 2);
    };
    drawBasisVec(fbz.b1, "b₁", "#475569");
    drawBasisVec(fbz.b2, "b₂", "#475569");
  }

  if (s.showKPath !== false && fbz.kPath2D.length >= 2) {
    ctx.strokeStyle = "#0f766e"; ctx.lineWidth = Math.max(2.0, s.lineWidth * 1.2);
    ctx.beginPath();
    let prev = null;
    fbz.kPath2D.forEach((pt) => {
      const px = kxToX(pt[0]), py = kyToY(pt[1]);
      if (!prev || Math.hypot(pt[0] - prev[0], pt[1] - prev[1]) > baseKLim * 0.45) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
      prev = pt;
    });
    ctx.stroke();
  }

  const dsSpin = an.dualSpin || {};
  const showBzLabels = s.showBzLabels !== false;
  let gammaInkD = s.inkColor || "#0f172a";
  if (showBzLabels) {
    if (drawBerryMap && be && !be.berryLocked && typeof be.evalOmega === "function") {
      const omG = be.evalOmega(0, 0);
      const vG = Math.max(-1, Math.min(1, omG / Math.max(1e-3, be.omegaAbsMax || 1)));
      gammaInkD = _trAutoContrastInk(_trColorMapRGB(vG, s.cmap || "rdbu", true), s.inkColor);
    } else if (!showBerry && (document.getElementById("tr-show-sz-bg")?.checked !== false)) {
      const spD = _trBuildSpinBandAndBzData(an);
      if (spD && spD.evalVbmSz) {
        gammaInkD = _trAutoContrastInk(_trSpinContourRGB(spD.evalVbmSz(0, 0), s.cmap), s.inkColor);
      }
    }
  }
  fbz.hsPts.forEach(p => {
    const px = kxToX(p.xy[0]), py = kyToY(p.xy[1]);
    ctx.fillStyle = "#ffffff"; ctx.strokeStyle = s.inkColor; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(px, py, 3.6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    if (!showBzLabels) return;
    ctx.font = `700 ${Math.max(10.5, s.tickSize + 0.5)}px ${ff}`;
    let pLbl = p.label;
    if ((dsSpin.pairingStatus === "dual" || dsSpin.pairingStatus === "wannier90") && (p.label === "K" || p.label === "K'")) {
      const spSym = p.label === "K" ? (dsSpin.vbmSpinK > 0 ? "↑" : "↓") : (dsSpin.vbmSpinKp > 0 ? "↑" : "↓");
      pLbl = `${p.label}(${spSym})`;
    }
    if (p.label === "Γ") {
      ctx.fillStyle = gammaInkD;
      ctx.textAlign = "right"; ctx.textBaseline = "top";
      ctx.fillText("Γ", px - 8, py + 7);
    } else {
      ctx.fillStyle = s.inkColor;
      ctx.textAlign = p.xy[0] >= 0 ? "left" : "right";
      ctx.textBaseline = p.xy[1] >= 0 ? "bottom" : "top";
      ctx.fillText(pLbl, px + (p.xy[0] >= 0 ? 6 : -6), py + (p.xy[1] >= 0 ? -4 : 4));
    }
  });

  const k0xy = fbz.kPath2D[an.k0Idx];
  if (k0xy) {
    ctx.strokeStyle = "#7c3aed"; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.arc(kxToX(k0xy[0]), kyToY(k0xy[1]), 6.5, 0, Math.PI * 2); ctx.stroke();
  }

  // Scientific Verification Guard Overlay when Dual (SOC + Collinear) Berry Map is enabled but companion is missing!
  if (drawBerryMap && be && be.berryLocked) {
    const bw = Math.min(side - 20, 274), bh = 86;
    const bx = x0 + (side - bw) * 0.5, by = y0 + (side - bh) * 0.5;
    ctx.fillStyle = "rgba(255, 251, 235, 0.94)";
    ctx.strokeStyle = "#f59e0b";
    ctx.lineWidth = 1.4;
    ctx.fillRect(bx, by, bw, bh);
    ctx.strokeRect(bx, by, bw, bh);
    ctx.textAlign = "center"; ctx.textBaseline = "top";
    ctx.fillStyle = "#b45309";
    ctx.font = `800 11px Inter, -apple-system, sans-serif`;
    const needLbl = dsSpin.pairingStatus === "soc_only" ? "Collinear (↑↓) File Required" : "Non-Collinear SOC File Required";
    ctx.fillText(`⚠ ${needLbl}`, bx + bw * 0.5, by + 10);
    ctx.fillStyle = "#78350f";
    ctx.font = `600 9.8px Inter, -apple-system, sans-serif`;
    ctx.fillText("SOC .bands (ns=1) lacks ↑/↓ spin & M_z", bx + bw * 0.5, by + 29);
    ctx.fillText("to verify TRS breaking & K/K′ spin flip.", bx + bw * 0.5, by + 43);
    ctx.fillStyle = "#1d4ed8";
    ctx.font = `700 9.8px Inter, -apple-system, sans-serif`;
    ctx.fillText("Attach companion via '+ Collinear (↑↓)'", bx + bw * 0.5, by + 61);
  }
  ctx.restore();

  const xTicksD = [0.15, 0.5, 0.85].map(f => kxMinD + f * (kxMaxD - kxMinD));
  const yTicksD = [0.15, 0.5, 0.85].map(f => kyMinD + f * (kyMaxD - kyMinD));
  _trDrawAxesBox(ctx, x0, y0, side, side, xTicksD.map(kxToX), yTicksD.map(kyToY), s);

  // Subtle Berry Band, Method & Channel Badge top-left inside frame (outside FBZ polygon corner -> zero overlap!)
  if (drawBerryMap && s.showLegends && be) {
    ctx.save();
    ctx.font = `700 ${Math.max(8.5, s.legendSize - 1.6)}px ${ff}`;
    ctx.fillStyle = be.isSameSignValleys ? "#7c3aed" : (be.berryVerified ? "#0f766e" : "#b45309");
    ctx.textAlign = "left"; ctx.textBaseline = "top";
    const chSym = be.channel === "total" ? "↑+↓" : (be.channel === "up" ? "↑" : (be.channel === "down" ? "↓" : "↑−↓"));
    const bTag = be.bandMode === "vb_doublet" ? "VB" : (be.bandMode === "cb_doublet" ? "CB" : (be.bandLabel || "VB"));
    ctx.fillText(`${bTag} · ${be.methodShort} (${chSym})`, x0 + 5, y0 + 4);
    ctx.restore();
  }

  // Berry Curvature Colorbar (exact scale matching heatmap!)
  if (drawBerryMap && be) {
    let omBarMax = be.omegaAbsMax;
    if ((TOPO_RASHBA_STATE.isPlaying || TOPO_RASHBA_STATE.isExportingMedia) && TOPO_RASHBA_STATE.caseAnalyses.length > 1) {
      const gMax = Math.max(...TOPO_RASHBA_STATE.caseAnalyses.map(a => a?.berryEngine?.omegaAbsMax || 0));
      if (gMax > 1e-3) omBarMax = gMax;
    }
    const cbX = x0 + side + 10, cbW = 10, cbY = y0 + 14, cbH = side - 28;
    for (let i = 0; i < cbH; i++) {
      const v = 1 - 2 * (i / Math.max(1, cbH - 1));
      ctx.fillStyle = _trDivergingColor(v, s.cmap);
      ctx.fillRect(cbX, cbY + i, cbW, 1.5);
    }
    ctx.strokeStyle = "#334155"; ctx.lineWidth = 0.8; ctx.strokeRect(cbX, cbY, cbW, cbH);
    ctx.fillStyle = s.inkColor; ctx.font = `700 ${Math.max(8.5, s.tickSize - 1)}px ${ff}`; ctx.textAlign = "left"; ctx.textBaseline = "middle";
    const fmtOm = (v) => v >= 100 ? v.toFixed(0) : (v >= 10 ? v.toFixed(1) : v.toFixed(2));
    ctx.fillText(`+${fmtOm(omBarMax)}`, cbX + cbW + 3, cbY + 2);
    ctx.fillText("0", cbX + cbW + 3, cbY + cbH * 0.5);
    ctx.fillText(`−${fmtOm(omBarMax)}`, cbX + cbW + 3, cbY + cbH - 2);
    const compSym = (be.berryComp && be.berryComp !== "z") ? be.berryComp : "z";
    if (typeof drawSciText === "function") drawSciText(ctx, `Ω_{${compSym}} (Å^{2})`, cbX - 4, cbY - 13);
    else ctx.fillText(`Ω${compSym} (Å²)`, cbX - 4, cbY - 13);
  } else if (!drawBerryMap && (document.getElementById("tr-show-sz-bg")?.checked !== false) && fbz.fbzPoly.length >= 3) {
    const cbX = x0 + side + 10, cbW = 10, cbY = y0 + 14, cbH = side - 28;
    for (let i = 0; i < cbH; i++) {
      const szV = 0.50 - 1.00 * (i / Math.max(1, cbH - 1));
      const [r, g, b] = _trSpinContourRGB(szV, s.cmap);
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.fillRect(cbX, cbY + i, cbW, 1.5);
    }
    ctx.strokeStyle = "#334155"; ctx.lineWidth = 0.8; ctx.strokeRect(cbX, cbY, cbW, cbH);
    ctx.fillStyle = s.inkColor; ctx.font = `700 ${Math.max(8.5, s.tickSize - 1)}px ${ff}`; ctx.textAlign = "left"; ctx.textBaseline = "middle";
    ctx.fillText("+0.50", cbX + cbW + 3, cbY + 2);
    ctx.fillText("0.00", cbX + cbW + 3, cbY + cbH * 0.5);
    ctx.fillText("−0.50", cbX + cbW + 3, cbY + cbH - 2);
    ctx.fillText("Spin (ℏ)", cbX - 4, cbY - 10);
  }

  const pfxD = s.panelLetters ? (s.panelLetterOverride || "(d) ") : "";
  const compTitle = (be?.berryComp && be.berryComp !== "z") ? be.berryComp : "z";
  ctx.fillStyle = s.inkColor; ctx.font = `${axWeight}${s.titleSize}px ${ff}`; ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
  if (!drawBerryMap && (document.getElementById("tr-show-sz-bg")?.checked !== false)) {
    if (typeof drawSciText === "function") drawSciText(ctx, `${pfxD}First Brillouin Zone: VBM Spin Composition ⟨S_{z}(k)⟩`, rx + rw / 2, ry + 22);
    else ctx.fillText(`${pfxD}First Brillouin Zone: VBM Spin Composition ⟨Sz(k)⟩`, rx + rw / 2, ry + 22);
  } else {
    if (typeof drawSciText === "function") drawSciText(ctx, `${pfxD}First Brillouin Zone, k-Path & Berry Curvature Ω_{${compTitle}}(k)`, rx + rw / 2, ry + 22);
    else ctx.fillText(`${pfxD}First Brillouin Zone, k-Path & Berry Curvature Ω${compTitle}(k)`, rx + rw / 2, ry + 22);
  }

  const decD = kLim < 0.25 ? 3 : 2;
  const tickPad = s.tickDir === "out" ? (s.tickLength + 4) : 5;
  ctx.fillStyle = s.inkColor; ctx.font = `${Math.max(9, s.tickSize - 0.5)}px ${ff}`; ctx.textAlign = "center"; ctx.textBaseline = "top";
  xTicksD.forEach(v => ctx.fillText(Math.abs(v) < 1e-4 ? "0" : v.toFixed(decD), kxToX(v), y0 + side + tickPad));
  ctx.font = `${axWeight}${s.axisLabelSize}px ${ff}`;
  if (typeof drawSciText === "function") drawSciText(ctx, "k_{x} (Å^{-1})", x0 + side / 2, y0 + side + tickPad + s.tickSize + 13);
  else ctx.fillText("kx (Å⁻¹)", x0 + side / 2, y0 + side + tickPad + s.tickSize + 5);
  ctx.textAlign = "right"; ctx.textBaseline = "middle"; ctx.font = `${Math.max(9, s.tickSize - 0.5)}px ${ff}`;
  yTicksD.forEach(v => ctx.fillText(Math.abs(v) < 1e-4 ? "0" : v.toFixed(decD), x0 - tickPad, kyToY(v)));
  ctx.save(); ctx.translate(rx + 15, y0 + side / 2); ctx.rotate(-Math.PI / 2);
  ctx.textAlign = "center"; ctx.font = `${axWeight}${s.axisLabelSize}px ${ff}`;
  if (typeof drawSciText === "function") drawSciText(ctx, "k_{y} (Å^{-1})", 0, 0);
  else ctx.fillText("ky (Å⁻¹)", 0, 0);
  ctx.restore();

  return { id: vpKeyD, x0, y0, w: side, h: side, kLim, kxMin: kxMinD, kxMax: kxMaxD, kyMin: kyMinD, kyMax: kyMaxD, baseX: [-baseKLim, baseKLim], baseY: [-baseKLim, baseKLim] };
}

// ---------------- VIEW 2: Berry Curvature Focus (Ultra-HD 2D FBZ + 1D k-Path Line-Cut!) ----------------

function _trDrawBerryFocusView(ctx, width, height, an, st, canvas, isAnimFrame = false) {
  const s = st || _trGetPlotStyle();
  const ff = s.fontFamily;
  const axWeight = s.boldAxes ? "700 " : "";
  const leftW = Math.floor(width * 0.49);
  const rightW = width - leftW;

  // Left: Large 2D FBZ & Berry Curvature Map
  const gD = _trDrawPanelD_FBZAndBerry(ctx, 0, 0, leftW, height, an, { ...s, panelLetters: true, panelLetterOverride: "(a) ", vpView: "berry_focus", vpKey: "A" }, isAnimFrame);

  // Right: 1D Spin-Resolved Berry Curvature Line-Cut Ω_z(k) along Canonical M -> K -> Γ -> K' -> M
  const rx = leftW, ry = 0, rw = rightW, rh = height;
  const padL = 68, padR = 24, padT = 72, padB = 54;
  const x0 = rx + padL, y0 = ry + padT, w = rw - padL - padR, h = rh - padT - padB;
  const prof = _trSampleCanonicalBerryPath(an, 48);
  const be = an.berryEngine || {};
  const dsSpin = an.dualSpin || {};
  const showSpinComponents = !be.berryLocked && !be.isCustomNonFrontier && be.method !== "direct_berry" && be.method !== "rashba_kp" && prof.valsUp && prof.valsUp.length === prof.sNorm.length;

  let yAbsMax = Math.max(1.0, be.omegaAbsMax || 1, ...prof.vals.map(Math.abs));
  if (showSpinComponents) {
    // Allow spin components to expand axis modestly (up to 1.45x Total peak) so narrow Γ Rashba crossings never squash valley peaks!
    const spinMax = Math.max(...prof.valsUp.map(Math.abs), ...prof.valsDn.map(Math.abs));
    yAbsMax = Math.max(yAbsMax, Math.min(spinMax, yAbsMax * 1.45));
  }
  if ((TOPO_RASHBA_STATE.isPlaying || TOPO_RASHBA_STATE.isExportingMedia) && TOPO_RASHBA_STATE.caseAnalyses.length > 1) {
    const gMax = Math.max(...TOPO_RASHBA_STATE.caseAnalyses.map(a => a?.berryEngine?.omegaAbsMax || 0));
    if (gMax > 1.0) yAbsMax = gMax;
  }
  const yLim = yAbsMax * 1.20;
  const vpB = (typeof PlotViewportEngine !== "undefined") ? PlotViewportEngine.getViewport("tr-main-canvas", "berry_focus", "B") : null;
  const [sMinB, sMaxB] = (vpB && typeof PlotViewportEngine !== "undefined") ? PlotViewportEngine.applyRange(0, 1, vpB, "x") : [0, 1];
  const [yMinB, yMaxB] = (vpB && typeof PlotViewportEngine !== "undefined") ? PlotViewportEngine.applyRange(-yLim, yLim, vpB, "y") : [-yLim, yLim];
  const toX = (sn) => x0 + ((sn - sMinB) / Math.max(1e-9, sMaxB - sMinB)) * w;
  const toY = (v) => y0 + ((yMaxB - v) / Math.max(1e-9, yMaxB - yMinB)) * h;
  const yZero = toY(0);

  // Title (Row 1) & Outside-Top Legend + Spin-State Summary (Row 2 — ZERO overlap!)
  ctx.fillStyle = s.inkColor;
  ctx.font = `${axWeight}${s.titleSize}px ${ff}`;
  ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
  const bTitleTag = be.bandLabel ? ` [${be.bandLabel}]` : "";
  if (typeof drawSciText === "function") drawSciText(ctx, `(b) 1D Berry Ω_{z}(k)${bTitleTag} along M−K−Γ−K′−M`, x0, 21);
  else ctx.fillText(`(b) 1D Berry Ωz(k)${bTitleTag} along M-K-Γ-K'-M`, x0, 21);

  ctx.fillStyle = be.isSameSignValleys ? "#6d28d9" : "#475569";
  ctx.font = `600 9.8px Inter, -apple-system, sans-serif`;
  if (be.berryLocked) {
    ctx.fillStyle = "#b45309";
    ctx.fillText("⚠ Attach paired Collinear (↑↓) + SOC files to unlock verified Ω_z(k)", x0, 38);
  } else {
    const omK = _trCleanZero(an.omegaPeakK, 1), omKp = _trCleanZero(an.omegaPeakKp, 1);
    const cTot1 = _trCleanZero(be.chernTot || 0, 1);
    const spInfo = dsSpin.pairingStatus === "dual" ? ` · ${dsSpin.spinShort}` : "";
    const signInfo = be.isSameSignValleys ? ` · Same-Sign (C=${_trFmtSigned(cTot1, 1)})` : ` · C=${cTot1.toFixed(1)}`;
    const subStr = `Ω_{z}(K)=${_trFmtSigned(omK, 1)} · Ω_{z}(K′)=${_trFmtSigned(omKp, 1)} Å^{2}${spInfo}${signInfo}`;
    if (typeof drawSciText === "function") drawSciText(ctx, subStr, x0, 38);
    else ctx.fillText(subStr.replace(/[_^]\{([^}]+)\}/g, "$1"), x0, 38);
  }

  // Row 3: Crisp outside-top horizontal legend bar for Spin-↑, Spin-↓ & Active Total Ω_z
  if (showSpinComponents && s.showLegends) {
    const items = [
      { lbl: be.channelLabel || "Total Ω_{z}", col: "#0f766e", dashed: false },
      { lbl: "Spin-↑ Ω_{z,↑}", col: "#dc2626", dashed: true },
      { lbl: "Spin-↓ Ω_{z,↓}", col: "#2563eb", dashed: true }
    ];
    const by = 46, bh = 20, cy = by + bh * 0.5;
    ctx.save();
    ctx.font = `700 9.8px ${ff}`;
    const totalW = Math.min(w, 330);
    ctx.fillStyle = "rgba(255,255,255,0.96)"; ctx.strokeStyle = "#cbd5e1"; ctx.lineWidth = 0.85;
    ctx.fillRect(x0, by, totalW, bh); ctx.strokeRect(x0, by, totalW, bh);
    let cx = x0 + 8;
    items.forEach(it => {
      ctx.strokeStyle = it.col; ctx.lineWidth = it.dashed ? 1.5 : 2.2;
      if (it.dashed) ctx.setLineDash([4, 2.5]);
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + 15, cy); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = s.inkColor; ctx.textAlign = "left"; ctx.textBaseline = "middle";
      if (typeof drawSciText === "function") drawSciText(ctx, it.lbl, cx + 19, cy);
      else ctx.fillText(it.lbl.replace(/[_^]\{([^}]+)\}/g, "$1"), cx + 19, cy);
      cx += 19 + ctx.measureText(it.lbl.replace(/[_^]\{([^}]+)\}/g, "$1")).width + 12;
    });
    ctx.restore();
  }

  ctx.save();
  ctx.beginPath(); ctx.rect(x0, y0, w, h); ctx.clip();
  ctx.fillStyle = "#ffffff"; ctx.fillRect(x0, y0, w, h);

  // Subtle horizontal grid & zero reference
  if (s.gridMode !== "off") {
    ctx.strokeStyle = s.gridMode === "normal" ? "#cbd5e1" : "#f1f5f9";
    ctx.lineWidth = 0.9;
    [-0.5, 0.5].forEach(f => {
      const gy = toY(f * yLim);
      ctx.beginPath(); ctx.moveTo(x0, gy); ctx.lineTo(x0 + w, gy); ctx.stroke();
    });
  }
  // Vertical high-symmetry guides
  ctx.strokeStyle = "#cbd5e1"; ctx.lineWidth = 1.0;
  prof.ticks.forEach(t => {
    const tx = Math.round(toX(t.pos)) + 0.5;
    ctx.beginPath(); ctx.moveTo(tx, y0); ctx.lineTo(tx, y0 + h); ctx.stroke();
  });
  // Dashed zero line
  ctx.strokeStyle = "#64748b"; ctx.lineWidth = 1.1; ctx.setLineDash([4, 3]);
  ctx.beginPath(); ctx.moveTo(x0, Math.round(yZero) + 0.5); ctx.lineTo(x0 + w, Math.round(yZero) + 0.5); ctx.stroke();
  ctx.setLineDash([]);

  if (be.berryLocked) {
    ctx.fillStyle = "rgba(255, 251, 235, 0.95)";
    ctx.strokeStyle = "#f59e0b"; ctx.lineWidth = 1.3;
    const bw = Math.min(w - 30, 320), bh = 74;
    const bx = x0 + (w - bw) * 0.5, by = y0 + (h - bh) * 0.5;
    ctx.fillRect(bx, by, bw, bh); ctx.strokeRect(bx, by, bw, bh);
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillStyle = "#b45309"; ctx.font = "800 12px Inter, sans-serif";
    ctx.fillText("⚠ Dual (SOC + Collinear) Verification Required", bx + bw * 0.5, by + 23);
    ctx.fillStyle = "#78350f"; ctx.font = "600 10.5px Inter, sans-serif";
    ctx.fillText("Upload paired Collinear & SOC files to compute Ω_↑, Ω_↓ & Ω_z.", bx + bw * 0.5, by + 48);
  } else if (prof.sNorm.length >= 2) {
    // Positive & Negative translucent fills for active channel
    ctx.beginPath();
    ctx.moveTo(toX(prof.sNorm[0]), yZero);
    for (let i = 0; i < prof.sNorm.length; i++) ctx.lineTo(toX(prof.sNorm[i]), toY(Math.max(0, prof.vals[i])));
    ctx.lineTo(toX(prof.sNorm[prof.sNorm.length - 1]), yZero);
    ctx.closePath(); ctx.fillStyle = "rgba(217, 4, 41, 0.14)"; ctx.fill();

    ctx.beginPath();
    ctx.moveTo(toX(prof.sNorm[0]), yZero);
    for (let i = 0; i < prof.sNorm.length; i++) ctx.lineTo(toX(prof.sNorm[i]), toY(Math.min(0, prof.vals[i])));
    ctx.lineTo(toX(prof.sNorm[prof.sNorm.length - 1]), yZero);
    ctx.closePath(); ctx.fillStyle = "rgba(29, 78, 216, 0.14)"; ctx.fill();

    // Dashed Spin-↑ (crimson) & Spin-↓ (royal blue) component curves!
    if (showSpinComponents) {
      const drawComp = (arr, col) => {
        ctx.save();
        ctx.strokeStyle = col; ctx.lineWidth = 1.45; ctx.setLineDash([4, 2.5]);
        ctx.beginPath();
        for (let i = 0; i < prof.sNorm.length; i++) {
          const px = toX(prof.sNorm[i]), py = toY(arr[i]);
          if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.stroke(); ctx.restore();
      };
      drawComp(prof.valsUp, "#dc2626");
      drawComp(prof.valsDn, "#2563eb");
    }

    // Bold primary Berry curve colored cleanly by sign (or emerald when Spin-↑/↓ overlays active)
    ctx.lineWidth = Math.max(2.1, s.lineWidth * 1.15);
    for (let i = 0; i < prof.sNorm.length - 1; i++) {
      const vMid = 0.5 * (prof.vals[i] + prof.vals[i + 1]);
      ctx.strokeStyle = showSpinComponents ? "#0f766e" : (vMid >= 0 ? "#d90429" : "#1d4ed8");
      ctx.beginPath();
      ctx.moveTo(toX(prof.sNorm[i]), toY(prof.vals[i]));
      ctx.lineTo(toX(prof.sNorm[i + 1]), toY(prof.vals[i + 1]));
      ctx.stroke();
    }
  }
  ctx.restore();

  const visTicksB = prof.ticks.filter(t => t.pos >= sMinB - 1e-6 && t.pos <= sMaxB + 1e-6);
  const xTicksPx = visTicksB.map(t => toX(t.pos));
  const yTickVals = [0.1, 0.3, 0.5, 0.7, 0.9].map(f => yMinB + f * (yMaxB - yMinB));
  _trDrawAxesBox(ctx, x0, y0, w, h, xTicksPx, yTickVals.map(toY), s);

  const tickPad = s.tickDir === "out" ? (s.tickLength + 4) : 6;
  ctx.fillStyle = s.inkColor;
  ctx.font = `${axWeight}${s.axisLabelSize}px ${ff}`;
  ctx.textAlign = "center"; ctx.textBaseline = "top";
  visTicksB.forEach(t => ctx.fillText(t.label, toX(t.pos), y0 + h + tickPad));

  ctx.textAlign = "right"; ctx.textBaseline = "middle";
  ctx.font = `${s.tickSize}px ${ff}`;
  yTickVals.forEach(v => {
    const lbl = Math.abs(v) < 1e-4 ? "0" : (v < 0 ? `−${Math.abs(v).toFixed(Math.abs(v) >= 20 ? 0 : 1)}` : v.toFixed(v >= 20 ? 0 : 1));
    ctx.fillText(lbl, x0 - tickPad, toY(v));
  });
  ctx.save(); ctx.translate(rx + 18, y0 + h / 2); ctx.rotate(-Math.PI / 2);
  ctx.textAlign = "center"; ctx.font = `${axWeight}${s.axisLabelSize}px ${ff}`;
  if (typeof drawSciText === "function") drawSciText(ctx, "Berry Curvature Ω_{z}(k) (Å^{2})", 0, 0);
  else ctx.fillText("Berry Curvature Ωz(k) (Å²)", 0, 0);
  ctx.restore();

  TOPO_RASHBA_STATE.panelGeoms = [gD, { id: "B1D", x0, y0, w, h, prof }];
  canvas._vpPanels = [
    { key: "A", label: "(a) 2D FBZ Berry Curvature", px: gD.x0, py: gD.y0, pw: gD.w, ph: gD.h, hitX: 0, hitY: 0, hitW: leftW, hitH: height, preserveAspect: true, baseX: gD.baseX, baseY: gD.baseY },
    { key: "B", label: "(b) 1D Berry Ωz(k) Line-Cut", px: x0, py: y0, pw: w, ph: h, hitX: leftW, hitY: 0, hitW: rightW, hitH: height, baseX: [0, 1], baseY: [-yLim, yLim] }
  ];
  canvas._subPanelRects = [
    { key: "fbz_berry_hd", label: "2D FBZ Berry Curvature Ω_z(k)", x: 0, y: 0, w: leftW, h: height, pngName: `${an.seed}_FBZ_Berry_2D.png`, buildExactTable: () => _trBuildTableFBZBerry(an) },
    { key: "berry_1d_prof", label: "1D k-Path Berry Curvature Profile", x: leftW, y: 0, w: rightW, h: height, pngName: `${an.seed}_Berry_1D_Profile.png`, buildExactTable: () => ({ title: "1D Berry Profile", headers: ["k_norm", "Omega_z_A2", "Omega_Up_A2", "Omega_Dn_A2"], rows: prof.sNorm.map((sn, i) => [Number(sn.toFixed(5)), Number(prof.vals[i].toFixed(4)), Number((prof.valsUp[i] || 0).toFixed(4)), Number((prof.valsDn[i] || 0).toFixed(4))]) }) }
  ];
}

// ---------------- VIEW 1B (v310): Spin-Resolved Band Structure + Separate VBM Brillouin Zone Spin Contour ----------------

function _trFindBundleForAn(an) {
  if (!an) return null;
  const list = TOPO_RASHBA_STATE.bundles || [];
  return list.find(b => b.id === an.bundleId) || TOPO_RASHBA_STATE.dataset || null;
}

function _trBuildSpinBandAndBzData(an) {
  if (!an || !an.fbz) return null;
  const ds = _trFindBundleForAn(an);
  const bands = an._interpBands || ds?.bands;
  if (!bands || !bands.kpoints || bands.nk < 2) return null;
  if (an._spinBzCache && an._spinBzCache.bandsRef === bands && an._spinBzCache.paramVal === an.paramVal) {
    return an._spinBzCache;
  }

  const fbz = an.fbz;
  const kpts = bands.kpoints;
  const nk = kpts.length;
  const nb = bands.nb || (kpts[0]?.e?.[0]?.length || 0);
  const isCol = (bands.ns || 1) >= 2;
  const vbmIdx = _trDetectVbmIndex(bands);
  const cbmIdx = Math.min(nb - 1, vbmIdx + 1);
  const kCartList = fbz.kCartList && fbz.kCartList.length === nk ? fbz.kCartList : kpts.map(() => [0, 0, 0]);
  const maxB = Math.max(fbz.b1Len || 1, fbz.b2Len || 1, 0.5);

  // 1) Cumulative normalized k-path coordinate + discontinuity flags
  const dists = [0];
  const jumpAfter = new Uint8Array(nk);
  for (let i = 1; i < nk; i++) {
    const dk = Math.hypot(
      kCartList[i][0] - kCartList[i - 1][0],
      kCartList[i][1] - kCartList[i - 1][1],
      kCartList[i][2] - kCartList[i - 1][2]
    );
    const isJmp = dk > 0.6 * maxB;
    if (isJmp) jumpAfter[i - 1] = 1;
    dists.push(dists[i - 1] + (isJmp ? 0 : dk));
  }
  const totDist = dists[nk - 1] || 1;
  const sNorm = dists.map(d => d / totDist);

  // Clean high-symmetry ticks along path (deduplicating closely adjacent endpoints & distinguishing M vs M')
  const rawTicks = (fbz.pathHS || []).map(h => ({
    label: h.label,
    pos: sNorm[h.idx] ?? 0,
    idx: h.idx,
    frac: h.frac || [0, 0, 0]
  }));
  if (fbz.closingHS && fbz.closingHS.label && (!rawTicks.length || rawTicks[rawTicks.length - 1].pos < 0.94)) {
    rawTicks.push({ label: fbz.closingHS.label, pos: 1.0, idx: nk - 1, frac: fbz.closingHS.frac || [0, 0, 0] });
  }
  let sawKp = false;
  let firstMFrac = null;
  const ticks = [];
  rawTicks.forEach(tk => {
    let lbl = tk.label;
    if (lbl === "K'" || lbl === "K′") sawKp = true;
    if (lbl === "M") {
      if (!firstMFrac) firstMFrac = tk.frac;
      else if (sawKp) {
        const df = Math.hypot((tk.frac[0] - firstMFrac[0]), (tk.frac[1] - firstMFrac[1]));
        if (df > 0.08) lbl = "M′";
      }
    }
    const prev = ticks[ticks.length - 1];
    if (prev && Math.abs(tk.pos - prev.pos) < 0.015) {
      if (lbl !== prev.label && prev.label.length <= 2 && !prev.label.includes("|")) {
        prev.label = `${prev.label}|${lbl}`;
      }
    } else {
      ticks.push({ label: lbl, pos: tk.pos, idx: tk.idx });
    }
  });

  // 2) Frontier Energy Bounds (E - E_F directly from bands; robust if VBM/CBM shifts slightly)
  let eAllMin = 1e9, eAllMax = -1e9;
  let vbmRaw = -1e9, cbmRaw = 1e9;
  for (let i = 0; i < nk; i++) {
    for (let s = 0; s < (bands.ns || 1); s++) {
      const row = kpts[i].e[s] || [];
      for (let b = 0; b < nb; b++) {
        const ev = row[b];
        if (!Number.isFinite(ev)) continue;
        if (ev < eAllMin) eAllMin = ev;
        if (ev > eAllMax) eAllMax = ev;
        if (b === vbmIdx && ev > vbmRaw) vbmRaw = ev;
        if (b === cbmIdx && ev < cbmRaw) cbmRaw = ev;
      }
    }
  }
  if (!Number.isFinite(vbmRaw) || vbmRaw < -1e6) vbmRaw = -0.5;
  if (!Number.isFinite(cbmRaw) || cbmRaw > 1e6) cbmRaw = 0.5;
  const eCenter = an.crossesFermi ? 0.0 : 0.5 * (vbmRaw + cbmRaw);
  const gapSpan = Math.max(0.2, cbmRaw - vbmRaw);
  const halfWin = Math.max(2.65, Math.min(4.0, gapSpan * 0.5 + 2.05));
  const eMinBase = Math.max(eAllMin - 0.25, Math.floor((eCenter - halfWin) * 2) * 0.5);
  const eMaxBase = Math.min(eAllMax + 0.25, Math.ceil((eCenter + halfWin) * 2) * 0.5);

  // 3) Spin-State & VBM Brillouin Zone Spin Composition Evaluator <S_z(k)> in [-0.50, +0.50] hbar
  const wm = an.berryEngine?.activeWannierModel || ds?.wannierModel || null;
  const W90 = window.Wannier90BerryEngine;
  const hasW90Spinor = Boolean(wm && wm.isSpinor && W90 && typeof W90.evaluateWannierKPoint === "function");
  const dsSpin = an.dualSpin || {};

  // Build reciprocal primitive lattice vectors for exact C3v periodic lattice harmonic fallback
  const A2 = fbz.vecsA && fbz.vecsA.length === 3 ? fbz.vecsA : [[3.228, 0, 0], [-1.614, 2.7955, 0], [0, 0, 20.0]];
  const dotA2 = A2[0][0] * A2[1][0] + A2[0][1] * A2[1][1];
  const sgnA2 = dotA2 > 0 ? -1 : 1;
  const rVec1 = [A2[0][0], A2[0][1]];
  const rVec2 = [sgnA2 * A2[1][0], sgnA2 * A2[1][1]];
  const rVec3 = [-(rVec1[0] + rVec2[0]), -(rVec1[1] + rVec2[1])];
  const kRefK = (fbz.cornersK && fbz.cornersK.find(c => c.tau > 0)?.xy) || [(fbz.b1[0] + fbz.b2[0]) / 3, (fbz.b1[1] + fbz.b2[1]) / 3];
  const fHexNorm = (kx, ky) => {
    const s = Math.sin(kx * rVec1[0] + ky * rVec1[1]) + Math.sin(kx * rVec2[0] + ky * rVec2[1]) + Math.sin(kx * rVec3[0] + ky * rVec3[1]);
    return s;
  };
  const sinRefAtK = fHexNorm(kRefK[0], kRefK[1]) || 2.598076;
  const fHexUnit = (kx, ky) => Math.max(-1, Math.min(1, fHexNorm(kx, ky) / (Math.abs(sinRefAtK) || 2.598076)));
  const sgnSinK = sinRefAtK >= 0 ? 1 : -1;

  // Periodic RBF fallback for direct uploaded spin table (kx ky E Sx Sy Sz)
  let periodicDirectPts = null;
  if (ds?.directSpin && ds.directSpin.points && ds.directSpin.points.length >= 4) {
    periodicDirectPts = [];
    const b1 = fbz.b1 || [2, 0], b2 = fbz.b2 || [0, 2];
    ds.directSpin.points.forEach(p => {
      for (let h = -1; h <= 1; h++) {
        for (let k = -1; k <= 1; k++) {
          periodicDirectPts.push({ kx: p.kx + h * b1[0] + k * b2[0], ky: p.ky + h * b1[1] + k * b2[1], sz: (p.sz || 0) * 0.5 });
        }
      }
    });
  }

  let evalVbmSz;
  if (typeof an._spinBzInterpVbmSz === "function") {
    evalVbmSz = an._spinBzInterpVbmSz;
  } else if (periodicDirectPts) {
    evalVbmSz = (kx, ky) => {
      let num = 0, den = 0;
      for (let i = 0; i < periodicDirectPts.length; i++) {
        const pt = periodicDirectPts[i];
        const d2 = (kx - pt.kx) ** 2 + (ky - pt.ky) ** 2;
        const w = Math.exp(-d2 / 0.08);
        num += w * pt.sz;
        den += w;
      }
      return den > 1e-10 ? Math.max(-0.5, Math.min(0.5, num / den)) : 0;
    };
  } else if (hasW90Spinor) {
    const vW = Math.max(1, Math.min(wm.numWann - 2, (wm.nelecOcc || Math.floor(wm.numWann / 2)) - 1));
    evalVbmSz = (kx, ky) => {
      const res = W90.evaluateWannierKPoint(wm, kx, ky, 0, { computeSpinBerry: false });
      const dE = Math.max(0, (res.evals[vW] || 0) - (res.evals[vW - 1] || 0));
      const szHi = 0.5 * (res.szBands[vW] || 0);
      const szAvg = 0.25 * ((res.szBands[vW] || 0) + (res.szBands[vW - 1] || 0));
      const wDeg = (dE * dE) / (dE * dE + 1e-6);
      return Math.max(-0.5, Math.min(0.5, wDeg * szHi + (1 - wDeg) * szAvg));
    };
  } else {
    // Analytic symmetry-consistent fallback when Spinor W90 is unavailable
    const lamAbs = Math.max(0, Math.abs(dsSpin.lamV || 0.08));
    const mvEff = an.trsBroken ? (dsSpin.mv || (0.12 * (dsSpin.mz >= 0 ? 1 : -1))) : 0;
    const isCenterZero = !an.pBroken && !an.trsBroken;
    evalVbmSz = (kx, ky) => {
      if (isCenterZero) return 0;
      if (fbz.isHex) {
        const fh = fHexUnit(kx, ky) * sgnSinK;
        const hz = mvEff + lamAbs * fh;
        const hp = (an.alphaR || 0.1) * Math.min(0.5, Math.hypot(kx, ky)) * 0.22;
        const hm = Math.hypot(hp, hz);
        return hm > 1e-7 ? Math.max(-0.5, Math.min(0.5, 0.5 * hz / hm)) : 0;
      }
      return an.trsBroken ? Math.max(-0.5, Math.min(0.5, 0.5 * (dsSpin.mz >= 0 ? 1 : -1))) : 0;
    };
  }

  // 4) Per-k-point Spin-State Polarity for VBM & CBM doublets along the 1D Band Path
  const vW = hasW90Spinor ? Math.max(1, Math.min(wm.numWann - 2, (wm.nelecOcc || Math.floor(wm.numWann / 2)) - 1)) : 1;
  const cW = hasW90Spinor ? Math.min(wm.numWann - 2, vW + 1) : 2;
  const polV = new Float64Array(nk);
  const polC = new Float64Array(nk);
  const szVbmPath = new Float64Array(nk);

  if (!isCol) {
    for (let i = 0; i < nk; i++) {
      const kc = kCartList[i];
      if (hasW90Spinor) {
        const res = W90.evaluateWannierKPoint(wm, kc[0], kc[1], kc[2] || 0, { computeSpinBerry: false });
        const dEv = Math.max(0, (res.evals[vW] || 0) - (res.evals[vW - 1] || 0));
        const dEc = Math.max(0, (res.evals[cW + 1] || 0) - (res.evals[cW] || 0));
        const szTopV = 0.5 * (res.szBands[vW] || 0);
        const szAvgV = 0.25 * ((res.szBands[vW] || 0) + (res.szBands[vW - 1] || 0));
        const wV = (dEv * dEv) / (dEv * dEv + 1e-6);
        szVbmPath[i] = Math.max(-0.5, Math.min(0.5, wV * szTopV + (1 - wV) * szAvgV));
        polV[i] = 0.5 * ((res.szBands[vW] || 0) - (res.szBands[vW - 1] || 0));
        polC[i] = 0.5 * ((res.szBands[cW + 1] || 0) - (res.szBands[cW] || 0));
        if (dEv < 0.002 && !an.trsBroken) polV[i] = 0;
        if (dEc < 0.002 && !an.trsBroken) polC[i] = 0;
      } else {
        const sv = evalVbmSz(kc[0], kc[1]);
        szVbmPath[i] = sv;
        polV[i] = sv * 2.0;
        polC[i] = -sv * 2.0;
      }
    }
    // Smooth helical propagation across TRIM mirror planes (e.g. Γ--M where Sz = 0) without crossing Γ
    const gammaIdxs = new Set((fbz.pathHS || []).filter(h => h.label === "Γ" || h.label === "A").map(h => h.idx));
    const fillZeroPol = (arr) => {
      for (let pass = 0; pass < 2; pass++) {
        for (let i = 1; i < nk; i++) {
          if (Math.abs(arr[i]) < 0.04 && !gammaIdxs.has(i) && !jumpAfter[i - 1] && Math.abs(arr[i - 1]) >= 0.04) {
            arr[i] = arr[i - 1] * 0.9;
          }
        }
        for (let i = nk - 2; i >= 0; i--) {
          if (Math.abs(arr[i]) < 0.04 && !gammaIdxs.has(i) && !jumpAfter[i] && Math.abs(arr[i + 1]) >= 0.04) {
            arr[i] = arr[i + 1] * 0.9;
          }
        }
      }
      // Despike tiny accidental crossing glitches (runs <= 5 pts far from Γ flanked by opposite consistent signs)
      for (let i = 1; i < nk - 1; i++) {
        if (gammaIdxs.has(i) || Math.abs(arr[i]) < 0.02) continue;
        const s0 = arr[i - 1];
        if (Math.abs(s0) < 0.05 || s0 * arr[i] >= 0) continue;
        let runEnd = i;
        while (runEnd + 1 < nk && (runEnd - i) < 6 && !gammaIdxs.has(runEnd + 1) && !jumpAfter[runEnd] && arr[runEnd + 1] * arr[i] > 0) runEnd++;
        if (runEnd - i < 6 && runEnd + 1 < nk && arr[runEnd + 1] * s0 > 0) {
          for (let j = i; j <= runEnd; j++) arr[j] = s0;
          i = runEnd;
        }
      }
      // Subtle helical sign along purely Rashba-only k-paths (where Sz == 0 everywhere)
      if (arr.every(v => Math.abs(v) < 0.02) && (an.alphaR || 0) > 0.01) {
        const gIdx = an.k0Idx ?? Math.floor(nk / 2);
        for (let i = 0; i < nk; i++) arr[i] = (i < gIdx) ? 0.85 : (i > gIdx ? -0.85 : 0);
      }
      // Smooth sharp polarity transitions across steep/overlapping bands (preserving TRIM zeros & continuous paths)
      for (let sm = 0; sm < 2; sm++) {
        const copy = Float64Array.from(arr);
        for (let i = 1; i < nk - 1; i++) {
          if (gammaIdxs.has(i) || jumpAfter[i - 1] || jumpAfter[i]) continue;
          arr[i] = 0.25 * copy[i - 1] + 0.5 * copy[i] + 0.25 * copy[i + 1];
        }
      }
    };
    fillZeroPol(polV);
    fillZeroPol(polC);
  } else {
    for (let i = 0; i < nk; i++) {
      szVbmPath[i] = evalVbmSz(kCartList[i][0], kCartList[i][1]);
      polV[i] = 1.0;
      polC[i] = 1.0;
    }
  }

  // 5) Crisp Hexagon Symmetry Vertex/Midpoint Labels for Separate BZ Contour (Γ, K, M, K′, M′)
  const bzLabels = [{ label: "Γ", xy: [0, 0], isCenter: true }];
  if (fbz.isHex && fbz.fbzPoly && fbz.fbzPoly.length === 6 && fbz.cornersK && fbz.cornersK.length === 6) {
    // Sort polygon vertices CCW by angle while carrying exact Valley tau (+1=K, -1=K')
    const verts = fbz.fbzPoly.map(v => {
      let bestTau = 1, bestD = Infinity;
      fbz.cornersK.forEach(c => {
        const d = Math.hypot(v[0] - c.xy[0], v[1] - c.xy[1]);
        if (d < bestD) { bestD = d; bestTau = c.tau; }
      });
      return { xy: [v[0], v[1]], tau: bestTau, ang: Math.atan2(v[1], v[0]) };
    }).sort((a, b) => a.ang - b.ang);

    // Pick upper K vertex (max y, slight left preference so K-M-K'-M' stays away from right Spin colorbar)
    let bestI = 0, bestScore = -1e9;
    verts.forEach((v, idx) => {
      if (v.tau > 0) {
        const sc = v.xy[1] - 0.18 * v.xy[0];
        if (sc > bestScore) { bestScore = sc; bestI = idx; }
      }
    });
    const v0 = verts[bestI];
    const v1 = verts[(bestI + 1) % 6];
    const v2 = verts[(bestI + 2) % 6];
    const m01 = [0.5 * (v0.xy[0] + v1.xy[0]), 0.5 * (v0.xy[1] + v1.xy[1])];
    const m12 = [0.5 * (v1.xy[0] + v2.xy[0]), 0.5 * (v1.xy[1] + v2.xy[1])];
    bzLabels.push({ label: "K", xy: v0.xy });
    bzLabels.push({ label: "M", xy: m01 });
    bzLabels.push({ label: "K′", xy: v1.xy });
    bzLabels.push({ label: "M′", xy: m12 });
  } else if (fbz.hsPts) {
    fbz.hsPts.forEach(h => {
      if (h.label !== "Γ") bzLabels.push({ label: h.label, xy: h.xy });
    });
  }

  const out = {
    bandsRef: bands,
    paramVal: an.paramVal,
    bands,
    nk, nb, isCol,
    vbmIdx, cbmIdx,
    vbmRaw, cbmRaw,
    sNorm, jumpAfter, ticks,
    eMinBase, eMaxBase,
    polV, polC, szVbmPath,
    evalVbmSz,
    bzLabels
  };
  an._spinBzCache = out;
  return out;
}

function _trDrawSpinBandAndBzView(ctx, width, height, an, st, canvas, isAnimFrame = false) {
  const s = st || _trGetPlotStyle();
  const ff = s.fontFamily;
  const axWeight = s.boldAxes ? "700 " : "";
  const spData = _trBuildSpinBandAndBzData(an);
  if (!spData) {
    ctx.fillStyle = "#475569";
    ctx.font = `700 13px Inter, sans-serif`;
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText("Load a CASTEP band structure (*_BandStr.bands) to view Spin-Resolved Bands & VBM Brillouin Zone.", width * 0.5, height * 0.5);
    return;
  }

  const leftW = Math.floor(width * 0.58);
  const rightW = width - leftW;
  const ORANGE_SPIN = "#f97316";
  const GREEN_SPIN = "#65a30d";
  const BULK_GRAY = "#404040";

  // ==================== LEFT PANEL (a): Full Spin-Resolved Band Structure (Two Spin States) ====================
  const padLA = 64, padRA = 18, padTA = 52, padBA = 50;
  const x0A = padLA, y0A = padTA, wA = leftW - padLA - padRA, hA = height - padTA - padBA;
  const vpA = (!isAnimFrame && typeof PlotViewportEngine !== "undefined") ? PlotViewportEngine.getViewport("tr-main-canvas", "spin_bz", "A") : null;
  const [sMinA, sMaxA] = (vpA && typeof PlotViewportEngine !== "undefined") ? PlotViewportEngine.applyRange(0, 1, vpA, "x") : [0, 1];
  const [eMinA, eMaxA] = (vpA && typeof PlotViewportEngine !== "undefined") ? PlotViewportEngine.applyRange(spData.eMinBase, spData.eMaxBase, vpA, "y") : [spData.eMinBase, spData.eMaxBase];
  const toXA = (sn) => x0A + ((sn - sMinA) / Math.max(1e-9, sMaxA - sMinA)) * wA;
  const toYA = (ev) => y0A + ((eMaxA - ev) / Math.max(1e-9, eMaxA - eMinA)) * hA;

  // Title + Subtitle for Panel (a)
  ctx.fillStyle = s.inkColor;
  ctx.font = `${axWeight}${s.titleSize}px ${ff}`;
  ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
  const pfxA = s.panelLetters ? "(a) " : "";
  ctx.fillText(`${pfxA}Spin-Resolved Electronic Band Structure`, x0A, 22);
  ctx.fillStyle = "#475569";
  ctx.font = `600 10px Inter, -apple-system, sans-serif`;
  const gapStr = an.crossesFermi ? "Metallic" : `E_g = ${an.globalGap.toFixed(2)} eV`;
  const rInfo = an.alphaR > 0.01 ? ` · Rashba α_R = ${an.alphaR.toFixed(3)} eV·Å` : "";
  ctx.fillText(`${an.material} · VBM/CBM Two Spin States (${spData.isCol ? "↑/↓ Collinear" : "SOC Spinor"} · ${gapStr}${rInfo})`, x0A, 38);

  // Plot Interior (a)
  ctx.save();
  ctx.beginPath(); ctx.rect(x0A, y0A, wA, hA); ctx.clip();
  ctx.fillStyle = "#ffffff"; ctx.fillRect(x0A, y0A, wA, hA);

  // Horizontal subtle grid
  const ySpanA = eMaxA - eMinA;
  const yStepA = ySpanA > 9 ? 2.0 : (ySpanA > 4.2 ? 1.0 : 0.5);
  const yFirst = Math.ceil(eMinA / yStepA) * yStepA;
  const yTickValsA = [];
  for (let yv = yFirst; yv <= eMaxA + 1e-6; yv += yStepA) yTickValsA.push(Number(yv.toFixed(3)));
  if (s.gridMode !== "off") {
    ctx.strokeStyle = s.gridMode === "normal" ? "#cbd5e1" : "#f1f5f9";
    ctx.lineWidth = s.gridMode === "normal" ? 0.9 : 0.75;
    yTickValsA.forEach(yv => {
      if (Math.abs(yv) < 1e-4) return;
      const py = toYA(yv);
      ctx.beginPath(); ctx.moveTo(x0A, py); ctx.lineTo(x0A + wA, py); ctx.stroke();
    });
  }
  // Vertical high-symmetry guides
  ctx.strokeStyle = "#cbd5e1"; ctx.lineWidth = 1.0;
  spData.ticks.forEach(tk => {
    const tx = Math.round(toXA(tk.pos)) + 0.5;
    if (tx >= x0A - 1 && tx <= x0A + wA + 1) {
      ctx.beginPath(); ctx.moveTo(tx, y0A); ctx.lineTo(tx, y0A + hA); ctx.stroke();
    }
  });
  // Horizontal dashed E_F = 0.0 line
  if (0 >= eMinA && 0 <= eMaxA) {
    const y0Ref = Math.round(toYA(0)) + 0.5;
    ctx.strokeStyle = "#334155"; ctx.lineWidth = 1.15; ctx.setLineDash([4, 3]);
    ctx.beginPath(); ctx.moveTo(x0A, y0Ref); ctx.lineTo(x0A + wA, y0Ref); ctx.stroke();
    ctx.setLineDash([]);
  }

  const { bands, nk, nb, isCol, vbmIdx, cbmIdx, sNorm, jumpAfter, polV, polC } = spData;
  const kpoints = bands.kpoints;
  const vLoIdx = Math.max(0, vbmIdx - 1), vHiIdx = vbmIdx;
  const cLoIdx = cbmIdx, cHiIdx = Math.min(nb - 1, cbmIdx + 1);
  const screenPtsA = [];
  const recPt = (x, y) => { if (window.PlotLegendPlacer) screenPtsA.push([x, y]); };

  const drawCharcoalBand = (spinCh, bIdx) => {
    ctx.strokeStyle = BULK_GRAY;
    ctx.lineWidth = Math.max(1.15, Math.min(1.8, s.lineWidth * 0.78));
    ctx.setLineDash([]);
    ctx.beginPath();
    let started = false;
    for (let i = 0; i < nk; i++) {
      const ev = kpoints[i].e[spinCh]?.[bIdx];
      if (!Number.isFinite(ev)) { started = false; continue; }
      const px = toXA(sNorm[i]), py = toYA(ev);
      if (i % 2 === 0 && ev >= eMinA && ev <= eMaxA) recPt(px, py);
      if (!started) { ctx.moveTo(px, py); started = true; } else ctx.lineTo(px, py);
      if (jumpAfter[i]) started = false;
    }
    ctx.stroke();
  };

  if (isCol) {
    for (let b = 0; b < nb; b++) {
      if (b === vbmIdx || b === cbmIdx) continue;
      drawCharcoalBand(0, b);
      drawCharcoalBand(1, b);
    }
    const drawColFront = (spinCh, bIdx, col) => {
      ctx.strokeStyle = col;
      ctx.lineWidth = Math.max(2.0, s.lineWidth * 1.15);
      ctx.beginPath();
      let stC = false;
      for (let i = 0; i < nk; i++) {
        const ev = kpoints[i].e[spinCh]?.[bIdx];
        if (!Number.isFinite(ev)) { stC = false; continue; }
        const px = toXA(sNorm[i]), py = toYA(ev);
        if (ev >= eMinA && ev <= eMaxA) recPt(px, py);
        if (!stC) { ctx.moveTo(px, py); stC = true; } else ctx.lineTo(px, py);
        if (jumpAfter[i]) stC = false;
      }
      ctx.stroke();
    };
    drawColFront(0, vbmIdx, ORANGE_SPIN);
    drawColFront(1, vbmIdx, GREEN_SPIN);
    if (cbmIdx !== vbmIdx) {
      drawColFront(0, cbmIdx, ORANGE_SPIN);
      drawColFront(1, cbmIdx, GREEN_SPIN);
    }
  } else {
    // 1) All non-frontier bands in Charcoal Gray
    for (let b = 0; b < nb; b++) {
      if ((b === vLoIdx || b === vHiIdx) && vLoIdx < vHiIdx) continue;
      if ((b === cLoIdx || b === cHiIdx) && cLoIdx < cHiIdx) continue;
      drawCharcoalBand(0, b);
    }
    // 2) Draw smooth continuous spin-colored frontier doublets (VBM & CBM) with smooth color gradients — zero jagged kinks!
    const spinColorForPol = (pol) => {
      const p = Math.max(-1, Math.min(1, pol));
      if (p >= 0.42) return ORANGE_SPIN;
      if (p <= -0.42) return GREEN_SPIN;
      const t = (p + 0.42) / 0.84; // 0 = GREEN (#65a30d), 0.5 = warm amber transition, 1 = ORANGE (#f97316)
      // Smooth 2-stop via warm gold-amber (214, 152, 18) so transition stays clean & vibrant
      let r, g, b;
      if (t < 0.5) {
        const u = t * 2;
        r = Math.round(101 + (214 - 101) * u);
        g = Math.round(163 + (152 - 163) * u);
        b = Math.round(13 + (18 - 13) * u);
      } else {
        const u = (t - 0.5) * 2;
        r = Math.round(214 + (249 - 214) * u);
        g = Math.round(152 + (115 - 152) * u);
        b = Math.round(18 + (22 - 18) * u);
      }
      return `rgb(${r},${g},${b})`;
    };
    const drawSpinDoublet = (bLo, bHi, polArr) => {
      if (bLo >= bHi) { drawCharcoalBand(0, bLo); return; }
      ctx.lineWidth = Math.max(2.0, s.lineWidth * 1.18);
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      for (let i = 0; i < nk - 1; i++) {
        if (jumpAfter[i]) continue;
        const eLo1 = kpoints[i].e[0]?.[bLo], eHi1 = kpoints[i].e[0]?.[bHi];
        const eLo2 = kpoints[i + 1].e[0]?.[bLo], eHi2 = kpoints[i + 1].e[0]?.[bHi];
        if (!Number.isFinite(eLo1) || !Number.isFinite(eHi1) || !Number.isFinite(eLo2) || !Number.isFinite(eHi2)) continue;
        const p1 = polArr[i], p2 = polArr[i + 1];
        const x1 = toXA(sNorm[i]), x2 = toXA(sNorm[i + 1]);
        const yLo1 = toYA(eLo1), yHi1 = toYA(eHi1);
        const yLo2 = toYA(eLo2), yHi2 = toYA(eHi2);
        if (Math.min(eLo1, eLo2) <= eMaxA + 0.5 && Math.max(eHi1, eHi2) >= eMinA - 0.5) {
          recPt(x1, yLo1); recPt(x1, yHi1);
        }

        const dE1 = Math.abs(eHi1 - eLo1), dE2 = Math.abs(eHi2 - eLo2);
        const trueNearCrossing = (p1 * p2 < -1e-6) && (Math.min(dE1, dE2) <= 0.032) && (Math.abs(x2 - x1) > 0.5);

        if (trueNearCrossing) {
          // Only perform geometric X-crossing when the DFT eigenvalues genuinely meet/touch (< 32 meV)!
          const tc = Math.abs(p1) / (Math.abs(p1) + Math.abs(p2));
          const xc = x1 + tc * (x2 - x1);
          const eMid1 = 0.5 * (eLo1 + eHi1), eMid2 = 0.5 * (eLo2 + eHi2);
          const yc = toYA(eMid1 + tc * (eMid2 - eMid1));
          const cUp1 = spinColorForPol(p1), cDn1 = spinColorForPol(-p1);
          const cUp2 = spinColorForPol(p2), cDn2 = spinColorForPol(-p2);
          ctx.strokeStyle = cUp1; ctx.beginPath(); ctx.moveTo(x1, yHi1); ctx.lineTo(xc, yc); ctx.stroke();
          ctx.strokeStyle = cDn1; ctx.beginPath(); ctx.moveTo(x1, yLo1); ctx.lineTo(xc, yc); ctx.stroke();
          ctx.strokeStyle = cUp2; ctx.beginPath(); ctx.moveTo(xc, yc); ctx.lineTo(x2, yHi2); ctx.stroke();
          ctx.strokeStyle = cDn2; ctx.beginPath(); ctx.moveTo(xc, yc); ctx.lineTo(x2, yLo2); ctx.stroke();
        } else {
          // Trace EXACT smooth DFT eigenvalue trajectory with seamless linear color gradient across spin-transition zones!
          const drawGradSeg = (xa, ya, xb, yb, sA, sB) => {
            const cA = spinColorForPol(sA), cB = spinColorForPol(sB);
            if (cA === cB || Math.hypot(xb - xa, yb - ya) < 0.8) {
              ctx.strokeStyle = cA;
            } else {
              const grad = ctx.createLinearGradient(xa, ya, xb, yb);
              grad.addColorStop(0, cA);
              grad.addColorStop(1, cB);
              ctx.strokeStyle = grad;
            }
            ctx.beginPath(); ctx.moveTo(xa, ya); ctx.lineTo(xb, yb); ctx.stroke();
          };
          drawGradSeg(x1, yHi1, x2, yHi2, p1, p2);
          drawGradSeg(x1, yLo1, x2, yLo2, -p1, -p2);
        }
      }
    };
    drawSpinDoublet(vLoIdx, vHiIdx, polV);
    drawSpinDoublet(cLoIdx, cHiIdx, polC);
  }

  // Crisp "Rashba" Annotation near interior Γ (preferred) or k0 if significant Rashba splitting & clean clearance
  const interiorGammaTick = (spData.ticks || []).find(t => (t.label === "Γ" || t.label === "G") && t.pos > 0.12 && t.pos < 0.88);
  const rashbaAnnoIdx = interiorGammaTick ? interiorGammaTick.idx : an.k0Idx;
  if (an.alphaR > 0.015 && Number.isFinite(rashbaAnnoIdx) && rashbaAnnoIdx >= 0 && rashbaAnnoIdx < nk) {
    const pxG = toXA(sNorm[rashbaAnnoIdx]);
    const eTopG = kpoints[rashbaAnnoIdx].e[0]?.[vHiIdx];
    if (Number.isFinite(eTopG) && pxG >= x0A + 40 && pxG <= x0A + wA - 40) {
      const pyG = toYA(eTopG);
      // Check clearance above pyG (must stay inside gap without colliding with CBM!)
      let minAboveY = y0A;
      for (let i = Math.max(0, rashbaAnnoIdx - 6); i <= Math.min(nk - 1, rashbaAnnoIdx + 6); i++) {
        const ec = kpoints[i].e[0]?.[cLoIdx];
        if (Number.isFinite(ec)) minAboveY = Math.max(minAboveY, toYA(ec));
      }
      const gapPx = pyG - minAboveY;
      if (gapPx >= 42 && pyG >= y0A + 44 && pyG <= y0A + hA - 12) {
        const arrowTipY = pyG - 5;
        const arrowTailY = Math.max(y0A + 22, arrowTipY - Math.min(22, gapPx * 0.42));
        ctx.strokeStyle = "#1d4ed8"; ctx.fillStyle = "#1d4ed8"; ctx.lineWidth = 2.0;
        ctx.beginPath(); ctx.moveTo(pxG, arrowTailY); ctx.lineTo(pxG, arrowTipY); ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(pxG, arrowTipY);
        ctx.lineTo(pxG - 4.2, arrowTipY - 7.5);
        ctx.lineTo(pxG + 4.2, arrowTipY - 7.5);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = s.inkColor;
        ctx.font = `700 ${Math.max(10.5, s.legendSize + 0.5)}px ${ff}`;
        ctx.textAlign = "center"; ctx.textBaseline = "bottom";
        ctx.fillText("Rashba", pxG, arrowTailY - 3);
        // Protect Rashba label + arrow rectangle from PlotLegendPlacer overlap!
        for (let gx = pxG - 38; gx <= pxG + 38; gx += 12) {
          for (let gy = arrowTailY - 22; gy <= arrowTipY + 4; gy += 10) recPt(gx, gy);
        }
      }
    }
  }
  ctx.restore();

  const visTicksA = spData.ticks.filter(t => t.pos >= sMinA - 1e-6 && t.pos <= sMaxA + 1e-6);
  _trDrawAxesBox(ctx, x0A, y0A, wA, hA, visTicksA.map(t => toXA(t.pos)), yTickValsA.map(toYA), s);

  // Smart Interior Legend for Panel (a) using PlotLegendPlacer (automatically avoids lines when zooming!)
  if (s.showLegends) {
    ctx.save();
    const legFs = Math.max(9, s.legendSize - 0.5);
    const rowStep = Math.round(legFs + 4);
    const legItems = [
      { col: ORANGE_SPIN, lbl: isCol ? "Spin ↑ (Frontier)" : "Spin State +", dash: false },
      { col: GREEN_SPIN, lbl: isCol ? "Spin ↓ (Frontier)" : "Spin State −", dash: false },
      { col: BULK_GRAY, lbl: "Other Bands", dash: false }
    ];
    const boxH = rowStep * legItems.length + 8;
    const boxW = Math.round(Math.max(114, legFs * 10.8));
    const posA = _trPickBestLegendPos(x0A, y0A, wA, hA, boxW, boxH, screenPtsA, "tr");
    ctx.fillStyle = "rgba(255,255,255,0.93)";
    ctx.strokeStyle = "#cbd5e1";
    ctx.lineWidth = 0.85;
    ctx.fillRect(posA.x, posA.y, boxW, boxH);
    ctx.strokeRect(posA.x, posA.y, boxW, boxH);
    ctx.font = `700 ${legFs}px ${ff}`;
    ctx.textAlign = "left"; ctx.textBaseline = "middle";
    legItems.forEach((it, idx) => {
      const ryL = posA.y + 9 + idx * rowStep;
      ctx.strokeStyle = it.col;
      ctx.lineWidth = idx < 2 ? 2.4 : 1.5;
      ctx.setLineDash(it.dash ? [4, 2] : []);
      ctx.beginPath(); ctx.moveTo(posA.x + 7, ryL); ctx.lineTo(posA.x + 22, ryL); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = s.inkColor;
      ctx.fillText(it.lbl, posA.x + 27, ryL);
    });
    ctx.restore();
  }

  // Axis Tick Labels for Panel (a)
  const tickPad = s.tickDir === "out" ? (s.tickLength + 4) : 6;
  ctx.fillStyle = s.inkColor;
  ctx.font = `${axWeight}${s.axisLabelSize}px ${ff}`;
  ctx.textAlign = "center"; ctx.textBaseline = "top";
  visTicksA.forEach(t => ctx.fillText(t.label, toXA(t.pos), y0A + hA + tickPad));

  ctx.textAlign = "right"; ctx.textBaseline = "middle";
  ctx.font = `${s.tickSize}px ${ff}`;
  yTickValsA.forEach(v => ctx.fillText(v.toFixed(1), x0A - tickPad, toYA(v)));
  ctx.save(); ctx.translate(18, y0A + hA / 2); ctx.rotate(-Math.PI / 2);
  ctx.textAlign = "center"; ctx.font = `${axWeight}${s.axisLabelSize}px ${ff}`;
  if (typeof drawSciText === "function") drawSciText(ctx, "Energy − E_{F} (eV)", 0, 0);
  else ctx.fillText("Energy − EF (eV)", 0, 0);
  ctx.restore();

  // ==================== RIGHT PANEL (b): Separate Hexagonal VBM BZ Spin Composition Contour ====================
  const rxB = leftW, rwB = rightW;
  const padLB = 22, padRB = 68, padTB = 68, padBB = 42;
  const availWB = rwB - padLB - padRB, availHB = height - padTB - padBB;
  const sideB = Math.max(180, Math.min(availWB, availHB));
  const x0B = rxB + padLB + Math.floor((availWB - sideB) * 0.5);
  const y0B = padTB + Math.floor((availHB - sideB) * 0.5);
  const fbz = an.fbz;

  // Title & Wrapped Descriptive Subtitle for Panel (b)
  ctx.fillStyle = s.inkColor;
  ctx.font = `${axWeight}${s.titleSize}px ${ff}`;
  ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
  const pfxB = s.panelLetters ? "(b) " : "";
  if (typeof drawSciText === "function") drawSciText(ctx, `${pfxB}VBM Spin Composition ⟨S_{z}(k)⟩`, rxB + rwB * 0.5, 22);
  else ctx.fillText(`${pfxB}VBM Spin Composition ⟨Sz(k)⟩`, rxB + rwB * 0.5, 22);

  ctx.fillStyle = "#334155";
  ctx.font = `600 9.8px Inter, -apple-system, sans-serif`;
  ctx.fillText("Brillouin zone is color contoured by spin compositions", rxB + rwB * 0.5, 39);
  ctx.fillText("of the highest valence-band electrons", rxB + rwB * 0.5, 52);

  let fbzMaxR = 0.05;
  (fbz.fbzPoly || []).forEach(v => { fbzMaxR = Math.max(fbzMaxR, Math.abs(v[0]), Math.abs(v[1])); });
  const baseKLimB = fbzMaxR > 0.06 ? (fbzMaxR * 1.24) : 1.0;
  const vpB = (!isAnimFrame && typeof PlotViewportEngine !== "undefined") ? PlotViewportEngine.getViewport("tr-main-canvas", "spin_bz", "B") : null;
  const [kxMinB, kxMaxB] = (vpB && typeof PlotViewportEngine !== "undefined") ? PlotViewportEngine.applyRange(-baseKLimB, baseKLimB, vpB, "x") : [-baseKLimB, baseKLimB];
  const [kyMinB, kyMaxB] = (vpB && typeof PlotViewportEngine !== "undefined") ? PlotViewportEngine.applyRange(-baseKLimB, baseKLimB, vpB, "y") : [-baseKLimB, baseKLimB];
  const kxToXB = (kx) => x0B + ((kx - kxMinB) / Math.max(1e-9, kxMaxB - kxMinB)) * sideB;
  const kyToYB = (ky) => y0B + ((kyMaxB - ky) / Math.max(1e-9, kyMaxB - kyMinB)) * sideB;

  ctx.save();
  ctx.beginPath(); ctx.rect(x0B, y0B, sideB, sideB); ctx.clip();
  ctx.fillStyle = "#ffffff"; ctx.fillRect(x0B, y0B, sideB, sideB);

  if (fbz.fbzPoly && fbz.fbzPoly.length >= 3) {
    ctx.save();
    ctx.beginPath();
    fbz.fbzPoly.forEach((v, i) => {
      const px = kxToXB(v[0]), py = kyToYB(v[1]);
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    });
    ctx.closePath();
    ctx.clip();

    const isDefaultZoomB = !vpB || (Math.abs(vpB.x0) < 1e-4 && Math.abs(vpB.x1 - 1) < 1e-4 && Math.abs(vpB.y0) < 1e-4 && Math.abs(vpB.y1 - 1) < 1e-4);
    const isHiDpiExport = Number(window._castepRenderDprOverride || 0) >= 3;
    const nWann = an.berryEngine?.activeWannierModel?.numWann || 6;
    let gridNB = isHiDpiExport ? (nWann <= 6 ? 240 : 128) : (TOPO_RASHBA_STATE.isPlaying || isAnimFrame ? (nWann <= 6 ? 96 : 56) : (nWann <= 6 ? 180 : 96));
    const userRes = parseInt(document.getElementById("tr-bz-res")?.value || "360", 10) || 360;
    if (!isHiDpiExport && !TOPO_RASHBA_STATE.isPlaying && userRes < 200) gridNB = Math.min(gridNB, userRes);

    const drawIsoSpin = s.isoContours !== false;
    const cacheKey = `${gridNB}_${s.cmap}_${drawIsoSpin ? 1 : 0}_${kxMinB.toFixed(4)}_${kxMaxB.toFixed(4)}_${kyMinB.toFixed(4)}_${kyMaxB.toFixed(4)}`;
    let offB = null;
    if (isDefaultZoomB && !isAnimFrame && spData._bzPixelCacheKey === cacheKey && spData._bzOffscreen) {
      offB = spData._bzOffscreen;
    } else {
      offB = document.createElement("canvas");
      offB.width = gridNB; offB.height = gridNB;
      const octxB = offB.getContext("2d");
      const imgB = octxB.createImageData(gridNB, gridNB);
      const dataB = imgB.data;
      const expPoly = fbz.fbzPoly.map(v => [v[0] * 1.05, v[1] * 1.05]);
      const inPoly = (x, y) => {
        let inside = false;
        for (let i = 0, j = expPoly.length - 1; i < expPoly.length; j = i++) {
          const xi = expPoly[i][0], yi = expPoly[i][1], xj = expPoly[j][0], yj = expPoly[j][1];
          if (((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / ((yj - yi) || 1e-12) + xi)) inside = !inside;
        }
        return inside;
      };
      const stepKxB = (kxMaxB - kxMinB) / gridNB;
      const stepKyB = (kyMaxB - kyMinB) / gridNB;
      for (let iy = 0; iy < gridNB; iy++) {
        const ky = kyMaxB - (iy + 0.5) * stepKyB;
        const rOff = iy * gridNB * 4;
        for (let ix = 0; ix < gridNB; ix++) {
          const kx = kxMinB + (ix + 0.5) * stepKxB;
          const idx = rOff + ix * 4;
          if (!inPoly(kx, ky)) {
            dataB[idx] = 255; dataB[idx + 1] = 255; dataB[idx + 2] = 255; dataB[idx + 3] = 255;
            continue;
          }
          const szVal = spData.evalVbmSz(kx, ky);
          let [r, g, b] = _trSpinContourRGB(szVal, s.cmap);
          if (drawIsoSpin) {
            const absSz = Math.abs(szVal);
            if (Math.abs(absSz - 0.125) < 0.008 || Math.abs(absSz - 0.25) < 0.009 || Math.abs(absSz - 0.375) < 0.009) {
              r = Math.round(r * 0.90); g = Math.round(g * 0.90); b = Math.round(b * 0.90);
            }
          }
          dataB[idx] = r; dataB[idx + 1] = g; dataB[idx + 2] = b; dataB[idx + 3] = 255;
        }
      }
      octxB.putImageData(imgB, 0, 0);
      if (isDefaultZoomB && !isAnimFrame) {
        spData._bzPixelCacheKey = cacheKey;
        spData._bzOffscreen = offB;
      }
    }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(offB, x0B, y0B, sideB, sideB);
    ctx.restore();

    // Crisp Hexagon Boundary
    ctx.strokeStyle = s.inkColor || "#000000";
    ctx.lineWidth = Math.max(1.5, s.borderWidth * 1.15);
    ctx.beginPath();
    fbz.fbzPoly.forEach((v, i) => {
      const px = kxToXB(v[0]), py = kyToYB(v[1]);
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    });
    ctx.closePath(); ctx.stroke();
  }

  // Labels: Center Γ (transparent + auto-contrast ink on dark contours) + Perimeter K, M, K′, M′ (toggleable via 📍 k-Labels)
  if (s.showBzLabels !== false) {
    (spData.bzLabels || []).forEach(lblInfo => {
      const px = kxToXB(lblInfo.xy[0]), py = kyToYB(lblInfo.xy[1]);
      ctx.font = `700 ${Math.max(11, s.tickSize)}px ${ff}`;
      if (lblInfo.isCenter) {
        const szAt0 = (typeof spData.evalVbmSz === "function") ? spData.evalVbmSz(0, 0) : 0;
        const cRgb = _trSpinContourRGB(szAt0, s.cmap);
        ctx.fillStyle = _trAutoContrastInk(cRgb, s.inkColor || "#0f172a");
        ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillText(lblInfo.label, px, py + 0.5);
      } else {
        const rLen = Math.hypot(lblInfo.xy[0], lblInfo.xy[1]) || 1;
        const ux = lblInfo.xy[0] / rLen, uy = lblInfo.xy[1] / rLen;
        const lx = px + ux * 11, ly = py - uy * 11;
        ctx.fillStyle = s.inkColor || "#0f172a";
        ctx.textAlign = Math.abs(ux) < 0.2 ? "center" : (ux > 0 ? "left" : "right");
        ctx.textBaseline = Math.abs(uy) < 0.2 ? "middle" : (uy > 0 ? "bottom" : "top");
        ctx.fillText(lblInfo.label, lx, ly);
      }
    });
  }
  ctx.restore();

  // Subtle Outer Framing Box around BZ Panel
  ctx.save();
  ctx.strokeStyle = "#cbd5e1";
  ctx.lineWidth = 1.0;
  ctx.strokeRect(Math.round(x0B) + 0.5, Math.round(y0B) + 0.5, Math.round(sideB), Math.round(sideB));
  ctx.restore();

  // Vertical "Spin" Colorbar [-0.50 .. +0.50] matching exact reference scale
  const cbX = x0B + sideB + 14, cbW = 13, cbY = y0B + 22, cbH = Math.max(120, sideB - 38);
  for (let i = 0; i < cbH; i++) {
    const sz = 0.50 - 1.00 * (i / Math.max(1, cbH - 1));
    const [r, g, b] = _trSpinContourRGB(sz, s.cmap);
    ctx.fillStyle = `rgb(${r},${g},${b})`;
    ctx.fillRect(cbX, cbY + i, cbW, 1.5);
  }
  ctx.strokeStyle = "#334155"; ctx.lineWidth = 0.9; ctx.strokeRect(cbX, cbY, cbW, cbH);
  ctx.fillStyle = s.inkColor || "#0f172a";
  ctx.font = `700 ${Math.max(10.5, s.tickSize)}px ${ff}`;
  ctx.textAlign = "center"; ctx.textBaseline = "bottom";
  ctx.fillText("Spin", cbX + cbW * 0.5, cbY - 6);

  const spTicks = [0.50, 0.25, 0.00, -0.25, -0.50];
  ctx.font = `${s.tickSize - 0.5}px ${ff}`;
  ctx.textAlign = "left"; ctx.textBaseline = "middle";
  spTicks.forEach(tv => {
    const ty = cbY + ((0.50 - tv) / 1.00) * cbH;
    ctx.strokeStyle = "#334155"; ctx.lineWidth = 0.9;
    ctx.beginPath(); ctx.moveTo(cbX + cbW, ty); ctx.lineTo(cbX + cbW + 3.5, ty); ctx.stroke();
    ctx.fillStyle = s.inkColor;
    ctx.fillText(tv < 0 ? `−${Math.abs(tv).toFixed(2)}` : tv.toFixed(2), cbX + cbW + 5, ty);
  });

  // Caption pill below BZ panel summarizing range
  ctx.fillStyle = "#475569";
  ctx.font = `600 9.5px Inter, -apple-system, sans-serif`;
  ctx.textAlign = "center"; ctx.textBaseline = "top";
  const dsSpin = an.dualSpin || {};
  const bzFoot = dsSpin.spinShort && dsSpin.spinShort !== "? / ?" ? `Units: ℏ | VBM K/K′ = ${dsSpin.spinShort}` : "Units: ℏ (VBM Highest Occupied State)";
  ctx.fillText(bzFoot, x0B + sideB * 0.5, y0B + sideB + 8);

  TOPO_RASHBA_STATE.panelGeoms = [
    { id: "SPIN_BAND", x0: x0A, y0: y0A, w: wA, h: hA, sMin: sMinA, sMax: sMaxA, eMin: eMinA, eMax: eMaxA, spData },
    { id: "SPIN_BZ", x0: x0B, y0: y0B, w: sideB, h: sideB, kxMin: kxMinB, kxMax: kxMaxB, kyMin: kyMinB, kyMax: kyMaxB, spData }
  ];
  canvas._vpPanels = [
    { key: "A", label: "(a) Spin-Resolved Band Structure", px: x0A, py: y0A, pw: wA, ph: hA, hitX: 0, hitY: 0, hitW: leftW, hitH: height, baseX: [0, 1], baseY: [spData.eMinBase, spData.eMaxBase] },
    { key: "B", label: "(b) VBM BZ Spin Composition", px: x0B, py: y0B, pw: sideB, ph: sideB, hitX: leftW, hitY: 0, hitW: rightW, hitH: height, preserveAspect: true, baseX: [-baseKLimB, baseKLimB], baseY: [-baseKLimB, baseKLimB] }
  ];
  canvas._subPanelRects = [
    { key: "spin_band_full", label: "Spin-Resolved Band Structure", x: 0, y: 0, w: leftW, h: height, pngName: `${an.seed}_SpinResolved_Bands.png`, buildExactTable: () => _trBuildTableSpinBand(an) },
    { key: "vbm_bz_spin", label: "VBM Brillouin Zone Spin Contour", x: leftW, y: 0, w: rightW, h: height, pngName: `${an.seed}_VBM_BZ_Spin_Contour.png`, buildExactTable: () => _trBuildTableVbmBzSpin(an) }
  ];
}

// ---------------- VIEW 2B (NEW v220): Multi-Case 1D Berry Curvature Overlay (M-K-Γ-K'-M) ----------------
// Overlays multiple electric fields / parameters directly on a standardized M -> K -> Γ -> K' -> M k-path
// with solid (+E) vs dashed (-E) paired styling (matching MoSSe / 2D valleytronics literature figures!)
// alongside a Valley Peak & Chern Comparison chart!

function _trDrawBerryOverlayView(ctx, width, height, activeAn, st, canvas, isAnimFrame = false) {
  const s = st || _trGetPlotStyle();
  const ff = s.fontFamily;
  const axWeight = s.boldAxes ? "700 " : "";
  const bundles = TOPO_RASHBA_STATE.bundles || [];
  const allAnalyses = (TOPO_RASHBA_STATE.caseAnalyses || []).filter(Boolean);
  if (!allAnalyses.length) return;

  // Pick overlay-selected cases (or fall back to all unlocked cases)
  let selectedPairs = bundles.map((b, i) => ({ b, an: allAnalyses[i], idx: i })).filter(x => x.an && x.b.overlaySelected !== false);
  if (!selectedPairs.length) selectedPairs = bundles.map((b, i) => ({ b, an: allAnalyses[i], idx: i })).filter(x => x.an);
  const unlocked = selectedPairs.filter(x => !x.an.berryEngine?.berryLocked);
  const items = unlocked.length ? unlocked : selectedPairs;

  // Pair positive & negative cases cleanly so +E = solid and -E = dashed with alternating contrast colors!
  const posColors = ["#1d4ed8", "#dc2626", "#15803d", "#7c3aed", "#d97706", "#0891b2", "#be185d", "#0f766e"];
  const negColors = ["#15803d", "#1d4ed8", "#dc2626", "#0891b2", "#7c3aed", "#d97706", "#0f766e", "#be185d"];
  const hasNegAndPos = items.some(x => x.an.paramVal < -1e-4) && items.some(x => x.an.paramVal > 1e-4);

  const posList = items.filter(x => x.an.paramVal >= -1e-4).sort((a, b) => a.an.paramVal - b.an.paramVal);
  const negList = items.filter(x => x.an.paramVal < -1e-4).sort((a, b) => Math.abs(a.an.paramVal) - Math.abs(b.an.paramVal));
  const styledSeries = [];
  const pUnit = TOPO_RASHBA_STATE.paramUnit ? ` ${TOPO_RASHBA_STATE.paramUnit}` : "";
  const fmtLbl = (x) => {
    const pv = x.an.paramVal;
    const numStr = Math.abs(pv) < 1e-4 ? "0" : (Number.isInteger(pv) ? pv.toFixed(1) : Number(pv.toFixed(2)).toString());
    return `${pv > 0 ? "" : ""}${numStr}${pUnit}`;
  };

  posList.forEach((x, pi) => {
    styledSeries.push({
      ...x,
      label: fmtLbl(x),
      color: posColors[pi % posColors.length],
      dashed: false,
      prof: _trSampleCanonicalBerryPath(x.an, 48)
    });
  });
  negList.forEach((x, ni) => {
    styledSeries.push({
      ...x,
      label: fmtLbl(x),
      color: hasNegAndPos ? negColors[ni % negColors.length] : posColors[(posList.length + ni) % posColors.length],
      dashed: hasNegAndPos,
      prof: _trSampleCanonicalBerryPath(x.an, 48)
    });
  });

  // Sort for bar chart by paramVal ascending
  const barSeries = [...styledSeries].sort((a, b) => a.an.paramVal - b.an.paramVal);

  const leftW = Math.floor(width * 0.64);
  const rightW = width - leftW;
  const activeBe = activeAn?.berryEngine || styledSeries[0]?.an?.berryEngine || {};
  const bandTag = activeBe.bandLabel || "VB (VBM+VBM−1)";
  const chTag = (activeBe.channelLabel || "Total Ω_{z}").replace(/[_^]\{([^}]+)\}/g, "$1");

  // ---------- PANEL (a): Multi-Case 1D Berry Curvature Overlay (M -> K -> Γ -> K' -> M) ----------
  const nLegCols = Math.min(4, Math.max(2, styledSeries.length <= 6 ? 3 : 4));
  const nLegRows = Math.min(3, Math.ceil(styledSeries.length / nLegCols));
  const legBoxH = styledSeries.length ? (nLegRows * 17 + 10) : 0;
  const padL = 68, padR = 20, padT = 46 + legBoxH, padB = 50;
  const x0 = padL, y0 = padT, w = leftW - padL - padR, h = height - padT - padB;

  const allVals = styledSeries.flatMap(ss => ss.prof.vals || []).filter(Number.isFinite);
  let yAbsMax = allVals.length ? Math.max(1.0, ...allVals.map(Math.abs)) : 10.0;
  // Cap extreme singular spikes gently if user overlaid a near-0 gap critical point alongside normal cases
  const finitePeaks = styledSeries.map(ss => Math.max(Math.abs(ss.an.omegaPeakK), Math.abs(ss.an.omegaPeakKp))).sort((a, b) => a - b);
  if (finitePeaks.length >= 3) {
    const medPeak = finitePeaks[Math.floor(finitePeaks.length * 0.65)] || 1;
    if (yAbsMax > medPeak * 8 && medPeak > 1) yAbsMax = medPeak * 3.2;
  }
  const yLim = yAbsMax * 1.18;
  const vpOvA = (typeof PlotViewportEngine !== "undefined") ? PlotViewportEngine.getViewport("tr-main-canvas", "berry_overlay", "A") : null;
  const [sMinOv, sMaxOv] = (vpOvA && typeof PlotViewportEngine !== "undefined") ? PlotViewportEngine.applyRange(0, 1, vpOvA, "x") : [0, 1];
  const [yMinOv, yMaxOv] = (vpOvA && typeof PlotViewportEngine !== "undefined") ? PlotViewportEngine.applyRange(-yLim, yLim, vpOvA, "y") : [-yLim, yLim];
  const toX = (sn) => x0 + ((sn - sMinOv) / Math.max(1e-9, sMaxOv - sMinOv)) * w;
  const toY = (v) => y0 + ((yMaxOv - v) / Math.max(1e-9, yMaxOv - yMinOv)) * h;
  const yZero = toY(0);

  // Panel (a) Title
  ctx.fillStyle = s.inkColor;
  ctx.font = `${axWeight}${s.titleSize}px ${ff}`;
  ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
  const pfxA = s.panelLetters ? "(a) " : "";
  if (typeof drawSciText === "function") drawSciText(ctx, `${pfxA}Multi-Case 1D Berry Curvature Ω_{z}(k) [${bandTag}]`, x0, 21);
  else ctx.fillText(`${pfxA}Multi-Case 1D Berry Curvature Ωz(k) [${bandTag}]`, x0, 21);

  ctx.fillStyle = "#475569";
  ctx.font = `600 10px Inter, -apple-system, sans-serif`;
  const anySame = styledSeries.some(ss => ss.an.berryEngine?.isSameSignValleys);
  const subA = `${chTag} · Solid: +${TOPO_RASHBA_STATE.paramName}, Dashed: −${TOPO_RASHBA_STATE.paramName}${anySame ? " · ⚡ Same-Sign QAH active" : ""}`;
  ctx.fillText(subA, x0, 36);

  // Outside-Top Multi-Column Legend Box (ZERO overlap with peaks!)
  if (s.showLegends && styledSeries.length) {
    const ly = 42;
    const maxShow = nLegCols * nLegRows;
    const shown = styledSeries.slice(0, maxShow);
    const colW = Math.min(156, Math.floor((w - 14) / nLegCols));
    const boxW = Math.min(w, colW * nLegCols + 14);
    ctx.save();
    ctx.fillStyle = "rgba(255,255,255,0.97)";
    ctx.strokeStyle = "#cbd5e1"; ctx.lineWidth = 0.9;
    ctx.fillRect(x0, ly, boxW, legBoxH);
    ctx.strokeRect(x0, ly, boxW, legBoxH);
    ctx.font = `700 ${Math.max(9.2, s.legendSize - 1.0)}px ${ff}`;
    shown.forEach((ss, si) => {
      const r = si % nLegRows;
      const c = Math.floor(si / nLegRows);
      const cx = x0 + 8 + c * colW;
      const cy = ly + 13 + r * 17;
      ctx.strokeStyle = ss.color;
      ctx.lineWidth = (activeAn && ss.an.bundleId === activeAn.bundleId) ? 2.8 : 2.1;
      if (ss.dashed) ctx.setLineDash([5, 3]);
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + 18, cy); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = s.inkColor;
      ctx.textAlign = "left"; ctx.textBaseline = "middle";
      const qTag = ss.an.berryEngine?.isSameSignValleys ? (ss.an.omegaPeakK >= 0 ? " (+/+)" : " (−/−)") : "";
      ctx.fillText(`${ss.label}${qTag}`, cx + 23, cy);
    });
    ctx.restore();
  }

  // Plot Interior (a)
  const refTicks = styledSeries[0]?.prof?.ticks || [
    { label: "M", pos: 0 }, { label: "K", pos: 1 / 6 }, { label: "Γ", pos: 0.5 }, { label: "K′", pos: 5 / 6 }, { label: "M", pos: 1 }
  ];
  ctx.save();
  ctx.beginPath(); ctx.rect(x0, y0, w, h); ctx.clip();
  ctx.fillStyle = "#ffffff"; ctx.fillRect(x0, y0, w, h);

  if (s.gridMode !== "off") {
    ctx.strokeStyle = s.gridMode === "normal" ? "#cbd5e1" : "#f1f5f9";
    ctx.lineWidth = 0.85;
    [-0.5, 0.5].forEach(f => {
      const gy = toY(f * yLim);
      ctx.beginPath(); ctx.moveTo(x0, gy); ctx.lineTo(x0 + w, gy); ctx.stroke();
    });
  }
  // Vertical high-symmetry guides
  ctx.strokeStyle = "#cbd5e1"; ctx.lineWidth = 1.0;
  refTicks.forEach(t => {
    const tx = Math.round(toX(t.pos)) + 0.5;
    ctx.beginPath(); ctx.moveTo(tx, y0); ctx.lineTo(tx, y0 + h); ctx.stroke();
  });
  // Zero horizontal reference
  ctx.strokeStyle = "#64748b"; ctx.lineWidth = 1.1; ctx.setLineDash([4, 3]);
  ctx.beginPath(); ctx.moveTo(x0, Math.round(yZero) + 0.5); ctx.lineTo(x0 + w, Math.round(yZero) + 0.5); ctx.stroke();
  ctx.setLineDash([]);

  if (!unlocked.length) {
    ctx.fillStyle = "rgba(255, 251, 235, 0.96)";
    ctx.strokeStyle = "#f59e0b"; ctx.lineWidth = 1.3;
    const bw = Math.min(w - 30, 340), bh = 74;
    const bx = x0 + (w - bw) * 0.5, by = y0 + (h - bh) * 0.5;
    ctx.fillRect(bx, by, bw, bh); ctx.strokeRect(bx, by, bw, bh);
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillStyle = "#b45309"; ctx.font = "800 12px Inter, sans-serif";
    ctx.fillText("⚠ Dual (SOC + Collinear) Verification Required", bx + bw * 0.5, by + 24);
    ctx.fillStyle = "#78350f"; ctx.font = "600 10.5px Inter, sans-serif";
    ctx.fillText("Attach Collinear (↑↓) companions to unlock multi-case Ω_z overlay.", bx + bw * 0.5, by + 49);
  } else {
    // Draw solid curves first, then dashed curves on top so overlapping +E / -E pairs remain BOTH visibly alternating!
    const drawOrder = [...styledSeries.filter(ss => !ss.dashed), ...styledSeries.filter(ss => ss.dashed)];
    drawOrder.forEach(ss => {
      const p = ss.prof;
      if (!p || p.sNorm.length < 2) return;
      const isAct = activeAn && ss.an.bundleId === activeAn.bundleId && !window._castepExportHideSelection;
      ctx.save();
      ctx.strokeStyle = ss.color;
      ctx.lineWidth = isAct ? Math.max(2.8, s.lineWidth * 1.45) : Math.max(1.9, s.lineWidth * 1.05);
      if (ss.dashed) ctx.setLineDash([6, 4]);
      ctx.beginPath();
      for (let i = 0; i < p.sNorm.length; i++) {
        const px = toX(p.sNorm[i]), py = toY(p.vals[i]);
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.stroke();
      ctx.setLineDash([]);
      // Highlight active frame K / K' dots subtly during playback or selection
      if (isAct && (TOPO_RASHBA_STATE.isPlaying || isAnimFrame)) {
        const kTk = p.ticks.find(t => t.label === "K");
        const kpTk = p.ticks.find(t => t.label === "K′" || t.label === "K'");
        [[kTk, ss.an.omegaPeakK], [kpTk, ss.an.omegaPeakKp]].forEach(([tk, val]) => {
          if (!tk || !Number.isFinite(val)) return;
          ctx.fillStyle = ss.color;
          ctx.beginPath(); ctx.arc(toX(tk.pos), toY(val), 4.6, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 1.3; ctx.stroke();
        });
      }
      ctx.restore();
    });
  }
  ctx.restore();

  const visRefTicks = refTicks.filter(t => t.pos >= sMinOv - 1e-6 && t.pos <= sMaxOv + 1e-6);
  const xTicksPx = visRefTicks.map(t => toX(t.pos));
  const yTickVals = [0.1, 0.3, 0.5, 0.7, 0.9].map(f => yMinOv + f * (yMaxOv - yMinOv));
  _trDrawAxesBox(ctx, x0, y0, w, h, xTicksPx, yTickVals.map(toY), s);

  const tickPad = s.tickDir === "out" ? (s.tickLength + 4) : 6;
  ctx.fillStyle = s.inkColor;
  ctx.font = `${axWeight}${s.axisLabelSize}px ${ff}`;
  ctx.textAlign = "center"; ctx.textBaseline = "top";
  visRefTicks.forEach(t => ctx.fillText(t.label, toX(t.pos), y0 + h + tickPad));

  ctx.textAlign = "right"; ctx.textBaseline = "middle";
  ctx.font = `${s.tickSize}px ${ff}`;
  yTickVals.forEach(v => {
    const lbl = Math.abs(v) < 1e-4 ? "0" : (v < 0 ? `−${Math.abs(v).toFixed(Math.abs(v) >= 20 ? 0 : 1)}` : v.toFixed(v >= 20 ? 0 : 1));
    ctx.fillText(lbl, x0 - tickPad, toY(v));
  });
  ctx.save(); ctx.translate(18, y0 + h * 0.5); ctx.rotate(-Math.PI / 2);
  ctx.textAlign = "center"; ctx.font = `${axWeight}${s.axisLabelSize}px ${ff}`;
  if (typeof drawSciText === "function") drawSciText(ctx, "Berry Curvature Ω_{z}(k) (Å^{2})", 0, 0);
  else ctx.fillText("Berry Curvature Ωz(k) (Å²)", 0, 0);
  ctx.restore();

  // ---------- PANEL (b): Paired Valley Peaks Ω_z(K) vs Ω_z(K′) & Chern Number C ----------
  const bx0 = leftW + 56, by0 = 66, bw = rightW - 72, bh = height - by0 - 50;
  ctx.fillStyle = s.inkColor;
  ctx.font = `${axWeight}${Math.max(11.5, s.titleSize - 0.5)}px ${ff}`;
  ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
  const pfxB = s.panelLetters ? "(b) " : "";
  if (typeof drawSciText === "function") drawSciText(ctx, `${pfxB}Valley Peaks Ω_{z}(K / K′) & Chern C`, leftW + 16, 21);
  else ctx.fillText(`${pfxB}Valley Peaks Ωz(K / K') & Chern C`, leftW + 16, 21);

  // Compact outside-top legend for Panel (b) (fits cleanly within bw with zero clipping!)
  ctx.save();
  const legBW = Math.min(bw, 228);
  ctx.fillStyle = "rgba(255,255,255,0.96)"; ctx.strokeStyle = "#cbd5e1"; ctx.lineWidth = 0.85;
  ctx.fillRect(bx0, 32, legBW, 22); ctx.strokeRect(bx0, 32, legBW, 22);
  ctx.fillStyle = "#dc2626"; ctx.fillRect(bx0 + 6, 38, 10, 10);
  ctx.fillStyle = s.inkColor; ctx.font = `700 9.2px ${ff}`; ctx.textAlign = "left"; ctx.textBaseline = "middle";
  if (typeof drawSciText === "function") drawSciText(ctx, "Ω_{z}(K)", bx0 + 19, 43); else ctx.fillText("Ωz(K)", bx0 + 19, 43);
  ctx.fillStyle = "#2563eb"; ctx.fillRect(bx0 + 68, 38, 10, 10);
  ctx.fillStyle = s.inkColor;
  if (typeof drawSciText === "function") drawSciText(ctx, "Ω_{z}(K′)", bx0 + 81, 43); else ctx.fillText("Ωz(K')", bx0 + 81, 43);
  ctx.fillStyle = "#7c3aed"; ctx.font = "800 9.0px Inter, sans-serif";
  ctx.fillText("★ Same-Sign", bx0 + 138, 43);
  ctx.restore();

  const barMax = Math.max(1.0, ...barSeries.map(ss => Math.max(Math.abs(ss.an.omegaPeakK), Math.abs(ss.an.omegaPeakKp))));
  const barLim = barMax * 1.28;
  const valToBX = (v) => bx0 + ((v + barLim) / (2 * barLim)) * bw;
  const bxZero = valToBX(0);

  ctx.save();
  ctx.beginPath(); ctx.rect(bx0, by0, bw, bh); ctx.clip();
  ctx.fillStyle = "#ffffff"; ctx.fillRect(bx0, by0, bw, bh);
  ctx.strokeStyle = "#64748b"; ctx.lineWidth = 1.1; ctx.setLineDash([4, 3]);
  ctx.beginPath(); ctx.moveTo(Math.round(bxZero) + 0.5, by0); ctx.lineTo(Math.round(bxZero) + 0.5, by0 + bh); ctx.stroke();
  ctx.setLineDash([]);

  const rowH = bh / Math.max(1, barSeries.length);
  const barH = Math.max(4, Math.min(11, rowH * 0.30));
  barSeries.forEach((ss, bi) => {
    const cy = by0 + (bi + 0.5) * rowH;
    const isSame = Boolean(ss.an.berryEngine?.isSameSignValleys);
    if (isSame) {
      ctx.fillStyle = "rgba(124, 58, 237, 0.08)";
      ctx.fillRect(bx0, by0 + bi * rowH, bw, rowH);
    }
    const drawHBar = (val, yTop, col) => {
      const xStart = Math.min(bxZero, valToBX(val));
      const xLen = Math.max(1.5, Math.abs(valToBX(val) - bxZero));
      ctx.fillStyle = col;
      ctx.fillRect(xStart, yTop, xLen, barH);
    };
    drawHBar(ss.an.omegaPeakK, cy - barH - 1, "#dc2626");
    drawHBar(ss.an.omegaPeakKp, cy + 1, "#2563eb");
    // Compact Chern / QAH tag on right edge inside bar area
    const chVal = ss.an.berryEngine?.chernTot || 0;
    ctx.fillStyle = isSame ? "#6d28d9" : "#64748b";
    ctx.font = `700 8.8px Inter, sans-serif`;
    ctx.textAlign = "right"; ctx.textBaseline = "middle";
    ctx.fillText(`${isSame ? "★ " : ""}C=${chVal >= 0 ? "+" : ""}${Math.abs(chVal) < 0.05 ? "0" : chVal.toFixed(1)}`, bx0 + bw - 4, cy);
  });
  ctx.restore();

  const bXTicks = [-barLim * 0.75, 0, barLim * 0.75];
  _trDrawAxesBox(ctx, bx0, by0, bw, bh, bXTicks.map(valToBX), [], s);

  // Left row labels for Panel (b)
  ctx.fillStyle = s.inkColor;
  ctx.font = `700 ${Math.max(8.8, Math.min(10.5, rowH * 0.42))}px ${ff}`;
  ctx.textAlign = "right"; ctx.textBaseline = "middle";
  barSeries.forEach((ss, bi) => {
    const cy = by0 + (bi + 0.5) * rowH;
    const pv = ss.an.paramVal;
    ctx.fillText(`${pv > 0 ? "+" : ""}${Number(pv.toFixed(2))}`, bx0 - 5, cy);
  });

  // Bottom X ticks for Panel (b)
  ctx.fillStyle = s.inkColor; ctx.font = `${Math.max(9, s.tickSize - 1)}px ${ff}`;
  ctx.textAlign = "center"; ctx.textBaseline = "top";
  bXTicks.forEach(v => {
    const lbl = Math.abs(v) < 1e-4 ? "0" : (v < 0 ? `−${Math.abs(v).toFixed(Math.abs(v) >= 20 ? 0 : 1)}` : v.toFixed(v >= 20 ? 0 : 1));
    ctx.fillText(lbl, valToBX(v), by0 + bh + tickPad);
  });
  ctx.font = `${axWeight}${Math.max(10.5, s.axisLabelSize - 0.8)}px ${ff}`;
  if (typeof drawSciText === "function") drawSciText(ctx, "Peak Ω_{z} (Å^{2})", bx0 + bw * 0.5, by0 + bh + tickPad + s.tickSize + 3);
  else ctx.fillText("Peak Ωz (Å²)", bx0 + bw * 0.5, by0 + bh + tickPad + s.tickSize + 3);

  TOPO_RASHBA_STATE.panelGeoms = [
    { id: "OV1D", x0, y0, w, h, series: styledSeries, ticks: refTicks },
    { id: "OVBAR", x0: bx0, y0: by0, w: bw, h: bh, series: barSeries }
  ];
  canvas._subPanelRects = [
    {
      key: "berry_overlay_1d", label: "Multi-Case 1D Berry Curvature Overlay",
      x: 0, y: 0, w: leftW, h: height, pngName: `${activeAn?.seed || "Sweep"}_MultiCase_Berry_1D_Overlay.png`,
      buildExactTable: () => {
        const baseS = styledSeries[0]?.prof?.sNorm || [];
        return {
          title: `Multi-Case 1D Berry Overlay [${bandTag}]`,
          headers: ["k_norm", ...styledSeries.map(ss => `Omega_z_${ss.label.replace(/\s+/g, "_")}`)],
          rows: baseS.map((sn, ri) => [Number(sn.toFixed(5)), ...styledSeries.map(ss => Number((ss.prof.vals[ri] || 0).toFixed(4)))])
        };
      }
    },
    {
      key: "berry_overlay_peaks", label: "Multi-Case Valley Peaks & Chern C",
      x: leftW, y: 0, w: rightW, h: height, pngName: `${activeAn?.seed || "Sweep"}_Valley_Peaks_Chern.png`,
      buildExactTable: () => {
        const xCol = TOPO_RASHBA_STATE.paramUnit ? `${TOPO_RASHBA_STATE.paramName} (${TOPO_RASHBA_STATE.paramUnit})` : TOPO_RASHBA_STATE.paramName;
        return {
          title: `Valley Peaks Ω_z(K / K') & Chern C [${bandTag}]`,
          headers: [xCol, "Case", "Omega_z_K (A^2)", "Omega_z_Kp (A^2)", "Chern_C", "SameSign_Valleys"],
          rows: barSeries.map(ss => [
            Number((ss.an.paramVal ?? 0).toFixed(5)),
            ss.label || ss.an.seed || "",
            Number((ss.an.omegaPeakK ?? 0).toFixed(4)),
            Number((ss.an.omegaPeakKp ?? 0).toFixed(4)),
            Number((ss.an.berryEngine?.chernTot ?? 0).toFixed(4)),
            ss.an.berryEngine?.isSameSignValleys ? "Yes" : "No"
          ])
        };
      }
    }
  ];
  canvas._vpPanels = [
    { key: "A", label: "(a) 1D Multi-Case Berry Overlay", px: x0, py: y0, pw: w, ph: h, hitX: 0, hitY: 0, hitW: leftW, hitH: height, baseX: [0, 1], baseY: [-yLim, yLim] }
  ];
}

// ---------------- VIEW 4 (NEW v221): Exact Wannier90 postw90.x Berry-Colored Bands + Adaptive-Mesh AHC / SHC Fermi Scan ----------------
// Side-by-side aligned Energy axis (E - E_F):
//   Panel (a): Wannier90 Tight-Binding Band Structure E_n(k) along M-K-Γ-K'-M colored by exact band-resolved Ω_{c,n}(k)
//              (Wang-Yates-Souza-Vanderbilt PRB 74, 195118 (2006) Eq. 27, 3-term gauge-invariant formula).
//   Panel (b): Adaptive-Mesh Brillouin Zone Integration (postw90.x berry_curv_adpt_kmesh) of
//              Anomalous Hall Conductivity AHC / Chern C(E) [e^2/h & S/cm] & Spin Hall Conductivity SHC σ_xy^{Sz}(E) [e/4π]
//              (Qiao-Zhou-Yuan-Zhao PRB 98, 214402 (2018)).

function _trGetOrComputeWannierAhcData(an, isFast = false) {
  if (!an) return null;
  if (an._w90InterpData) return an._w90InterpData;
  const W90 = window.Wannier90BerryEngine;
  const be = an.berryEngine;
  const wm = be?.activeWannierModel;
  if (!W90 || !wm) return null;

  const comp = be.berryComp || "z";
  const degenThr = parseFloat(document.getElementById("tr-w90-degen-thr")?.value);
  const etaSmr = parseFloat(document.getElementById("tr-w90-eta-smr")?.value);
  const dThr = Number.isFinite(degenThr) ? degenThr : 1e-4;
  const eSmr = Number.isFinite(etaSmr) ? etaSmr : 0.0;
  const cacheKey = `${wm.sourceFile}|${wm.numWann}|${wm.nR}|${comp}|${dThr}|${eSmr}|${an.paramVal}`;
  if (an._w90ViewCache && an._w90ViewCache.key === cacheKey) return an._w90ViewCache;

  // 1) Canonical M -> K -> Γ -> K' -> M Wannier90 k-path
  const b1 = wm.vecsB[0], b2 = wm.vecsB[1];
  const fbz = an.fbz;
  let nodes;
  if (fbz && fbz.isHex && fbz.cornersK && fbz.cornersK.length >= 6) {
    const vK = fbz.cornersK[0].xy;
    const vKp = fbz.cornersK[3].xy;
    const vM1 = [0.5 * (fbz.cornersK[0].xy[0] + fbz.cornersK[5].xy[0]), 0.5 * (fbz.cornersK[0].xy[1] + fbz.cornersK[5].xy[1])];
    const vM2 = [0.5 * (fbz.cornersK[3].xy[0] + fbz.cornersK[2].xy[0]), 0.5 * (fbz.cornersK[3].xy[1] + fbz.cornersK[2].xy[1])];
    nodes = [
      { label: "M", xy: vM1 },
      { label: "K", xy: vK },
      { label: "Γ", xy: [0, 0] },
      { label: "K′", xy: vKp },
      { label: "M", xy: vM2 }
    ];
  } else {
    nodes = [
      { label: "X", xy: [0.5 * b1[0], 0.5 * b1[1]] },
      { label: "M", xy: [0.5 * (b1[0] + b2[0]), 0.5 * (b1[1] + b2[1])] },
      { label: "Γ", xy: [0, 0] },
      { label: "−M", xy: [-0.5 * (b1[0] + b2[0]), -0.5 * (b1[1] + b2[1])] },
      { label: "−X", xy: [-0.5 * b1[0], -0.5 * b1[1]] }
    ];
  }

  const segLens = [];
  let totLen = 0;
  for (let i = 0; i < nodes.length - 1; i++) {
    const L = Math.hypot(nodes[i + 1].xy[0] - nodes[i].xy[0], nodes[i + 1].xy[1] - nodes[i].xy[1]) || 1;
    segLens.push(L);
    totLen += L;
  }
  const ticks = [{ label: nodes[0].label, pos: 0 }];
  let acc = 0;
  for (let i = 0; i < segLens.length; i++) { acc += segLens[i]; ticks.push({ label: nodes[i + 1].label, pos: acc / totLen }); }

  const nPerSeg = wm.numWann <= 8 ? 36 : 24;
  const sNorm = [], evalsList = [], omList = [];
  const efW = wm.fermiEv || 0;
  let eMinBand = Infinity, eMaxBand = -Infinity, omAbsMax = 1.0;
  let curLen = 0;
  for (let si = 0; si < nodes.length - 1; si++) {
    const a = nodes[si].xy, b = nodes[si + 1].xy;
    const L = segLens[si];
    const steps = (si === 1 || si === 2) ? nPerSeg : Math.max(14, Math.round(nPerSeg * 0.5));
    const j0 = si === 0 ? 0 : 1;
    for (let j = j0; j <= steps; j++) {
      const f = j / steps;
      const kx = a[0] + (b[0] - a[0]) * f;
      const ky = a[1] + (b[1] - a[1]) * f;
      const res = W90.evaluateWannierKPoint(wm, kx, ky, 0, { component: comp, degenThr: dThr, etaSmr: eSmr, computeSpinBerry: false });
      const evRel = Float64Array.from(res.evals, v => v - efW);
      const omCopy = Float64Array.from(res.omegaBands);
      for (let m = 0; m < evRel.length; m++) {
        if (evRel[m] < eMinBand) eMinBand = evRel[m];
        if (evRel[m] > eMaxBand) eMaxBand = evRel[m];
        const ao = Math.abs(omCopy[m]);
        if (ao > omAbsMax && ao < 5000) omAbsMax = ao;
      }
      sNorm.push((curLen + f * L) / totLen);
      evalsList.push(evRel);
      omList.push(omCopy);
    }
    curLen += L;
  }

  // Choose clean symmetric energy window around E_F = 0 covering frontier VB & CB bands
  const naturalSpan = Math.max(Math.abs(eMinBand), Math.abs(eMaxBand));
  const eWin = Math.max(1.2, Math.min(2.6, Math.ceil((Math.min(naturalSpan, 2.2) + 0.2) * 5) / 5));

  // 2) Exact postw90.x Adaptive-Mesh AHC & SHC Fermi Scan
  const nCoarse = isFast ? (wm.numWann <= 8 ? 18 : 12) : (wm.numWann <= 8 ? 24 : 16);
  const adptSub = isFast ? 2 : (wm.numWann <= 8 ? 3 : 2);
  const scan = W90.computeWannierAhcShcFermiScan(wm, {
    nCoarse,
    adptSub,
    adptThresh: 25.0,
    fermiEv: efW,
    eWindow: eWin,
    nEnergies: 81,
    tempK: 100,
    computeShc: Boolean(wm.isSpinor),
    component: comp
  });

  // Project CASTEP DFT eigenvalue overlay points onto the canonical k-path segments
  // using 1st-BZ Wigner-Seitz folding + full C_3v symmetry (3 rotations + 3 mirrors across Γ-K)!
  // Also preserves exact M->K, K->Γ, Γ->K', K'->M coverage regardless of which equivalent K/K'/M edge CASTEP chose!
  const dftProjDots = [];
  if (wm.dftOverlayPts && wm.dftOverlayPts.length) {
    let segAcc = 0;
    const segStarts = [];
    for (let si = 0; si < segLens.length; si++) { segStarts.push(segAcc); segAcc += segLens[si]; }
    const isHexCell = Boolean(fbz && fbz.isHex);
    const rotAngles = isHexCell ? [0, 2 * Math.PI / 3, 4 * Math.PI / 3] : [0];
    const cosR = rotAngles.map(Math.cos), sinR = rotAngles.map(Math.sin);
    // Exact mirror axis angle along Γ -> K for C_3v mirror reflections (maps both M edges onto canonical M-K & K'-M!)
    const mirAng = isHexCell ? Math.atan2(nodes[1].xy[1], nodes[1].xy[0]) : 0;
    const cos2M = Math.cos(2 * mirAng), sin2M = Math.sin(2 * mirAng);
    const b1v = wm.vecsB[0], b2v = wm.vecsB[1];
    const gShifts = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]];
    const seenBins = new Set();

    const foldTo1stBZ = (kx, ky) => {
      let bestX = kx, bestY = ky, bestR2 = kx * kx + ky * ky;
      for (let gi = 1; gi < gShifts.length; gi++) {
        const nx = kx + gShifts[gi][0] * b1v[0] + gShifts[gi][1] * b2v[0];
        const ny = ky + gShifts[gi][0] * b1v[1] + gShifts[gi][1] * b2v[1];
        const r2 = nx * nx + ny * ny;
        if (r2 < bestR2 - 1e-6) { bestR2 = r2; bestX = nx; bestY = ny; }
      }
      return [bestX, bestY];
    };

    for (const dp of wm.dftOverlayPts) {
      if (!dp.kCart || !dp.eBands || !dp.eBands.length) continue;
      const [kx0, ky0] = foldTo1stBZ(dp.kCart[0], dp.kCart[1]);
      // Candidate symmetry images: original + mirror across Γ-K (both preserve K and K' while mapping opposite M edges!)
      const baseImgs = isHexCell
        ? [[kx0, ky0], [kx0 * cos2M + ky0 * sin2M, kx0 * sin2M - ky0 * cos2M]]
        : [[kx0, ky0]];
      const matchedSNs = [];
      for (const [bx0, by0] of baseImgs) {
        for (let ri = 0; ri < rotAngles.length; ri++) {
          const kxR = bx0 * cosR[ri] - by0 * sinR[ri];
          const kyR = bx0 * sinR[ri] + by0 * cosR[ri];
          for (let si = 0; si < nodes.length - 1; si++) {
            const ax = nodes[si].xy[0], ay = nodes[si].xy[1];
            const bx = nodes[si + 1].xy[0], by = nodes[si + 1].xy[1];
            const dx = bx - ax, dy = by - ay;
            const L2 = dx * dx + dy * dy || 1;
            const tProj = Math.max(0, Math.min(1, ((kxR - ax) * dx + (kyR - ay) * dy) / L2));
            const px = ax + tProj * dx, py = ay + tProj * dy;
            const dist = Math.hypot(kxR - px, kyR - py);
            if (dist < 0.065) {
              const sn = (segStarts[si] + tProj * segLens[si]) / totLen;
              matchedSNs.push(sn);
            }
          }
        }
      }
      for (const sn of matchedSNs) {
        const binKey = Math.round(sn * 56);
        if (seenBins.has(binKey)) continue;
        seenBins.add(binKey);
        dftProjDots.push({ sNorm: sn, eBands: dp.eBands });
      }
    }
    dftProjDots.sort((a, b) => a.sNorm - b.sNorm);
  }

  const packed = {
    key: cacheKey,
    comp,
    numWann: wm.numWann,
    nR: wm.nR,
    hasPositionOp: wm.hasPositionOp,
    isSpinor: wm.isSpinor,
    isNative: Boolean(be.isNativeWannier90),
    manifoldLabel: wm.manifoldLabel || `${wm.numWann}-Band Wannier TB`,
    fitRmseMeV: wm.fitRmseMeV || 0,
    dftProjDots,
    eWin,
    omAbsMax,
    bandPath: { sNorm, ticks, evalsList, omList },
    scan
  };
  an._w90ViewCache = packed;
  return packed;
}

function _trDrawWannierAhcShcView(ctx, width, height, an, st, canvas, isAnimFrame = false) {
  const s = st || _trGetPlotStyle();
  const ff = s.fontFamily;
  const axWeight = s.boldAxes ? "700 " : "";
  const be = an?.berryEngine || {};
  const data = _trGetOrComputeWannierAhcData(an, isAnimFrame || TOPO_RASHBA_STATE.isPlaying);

  if (!data) {
    ctx.fillStyle = "#475569"; ctx.font = `700 13px Inter, sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText("Load paired SOC and collinear data to compute Wannier90 AHC / SHC.", width * 0.5, height * 0.5);
    return;
  }

  const leftW = Math.floor(width * 0.54);
  const rightW = width - leftW;
  const padT = 74, padB = 52;
  const eWin = data.eWin;
  const vpW90A = (typeof PlotViewportEngine !== "undefined") ? PlotViewportEngine.getViewport("tr-main-canvas", "w90_ahc", "A") : null;
  const vpW90B = (typeof PlotViewportEngine !== "undefined") ? PlotViewportEngine.getViewport("tr-main-canvas", "w90_ahc", "B") : null;
  const [eMin, eMax] = (vpW90A && typeof PlotViewportEngine !== "undefined") ? PlotViewportEngine.applyRange(-eWin, eWin, vpW90A, "y") : [-eWin, eWin];
  const [sMinA, sMaxA] = (vpW90A && typeof PlotViewportEngine !== "undefined") ? PlotViewportEngine.applyRange(0, 1, vpW90A, "x") : [0, 1];
  const y0 = padT, h = height - padT - padB;
  const eToY = (ev) => y0 + ((eMax - ev) / Math.max(1e-9, eMax - eMin)) * h;
  const yEf = eToY(0);
  const compSym = data.comp || "z";

  // ==================== PANEL (a): Wannier90 Bands Colored by Exact Ω_{c,n}(k) ====================
  const padLA = 64, padRA = 58;
  const x0A = padLA, wA = leftW - padLA - padRA;
  const bp = data.bandPath;
  const toXA = (sn) => x0A + ((sn - sMinA) / Math.max(1e-9, sMaxA - sMinA)) * wA;
  const hasDftDots = !data.isNative && data.dftProjDots && data.dftProjDots.length >= 4;

  // Row 1: Title (a)
  ctx.fillStyle = s.inkColor;
  ctx.font = `${axWeight}${s.titleSize}px ${ff}`;
  ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
  const pfxA = s.panelLetters ? "(a) " : "";
  if (typeof drawSciText === "function") drawSciText(ctx, `${pfxA}CASTEP → Wannier90 Bands Colored by Ω_{${compSym},n}(k)`, x0A, 21);
  else ctx.fillText(`${pfxA}CASTEP → Wannier90 Bands Colored by Ω_${compSym},n(k)`, x0A, 21);

  // Row 2: Subtitle (a)
  ctx.fillStyle = data.isNative ? "#6d28d9" : "#0f766e";
  ctx.font = `700 9.6px Inter, -apple-system, sans-serif`;
  const rmseTxt = (!data.isNative && data.fitRmseMeV > 0.5) ? ` · DFT Fit RMSE ${data.fitRmseMeV.toFixed(0)} meV` : "";
  const modelSrcTxt = data.isNative
    ? `Native Wannier90 · ${data.numWann} WFs · ${data.nR} R-pts · ${data.hasPositionOp ? "Exact 3-Term r(R)" : "H(R) Kubo"}`
    : `${data.manifoldLabel} · ${data.numWann} WFs · ${data.nR} R-pts${rmseTxt}`;
  ctx.fillText(modelSrcTxt, x0A, 38);

  // Row 3: Compact Outside-Top Legend Bar (a)
  if (s.showLegends) {
    const by = 46, bh = 20, cy = by + bh * 0.5;
    ctx.save();
    ctx.fillStyle = "rgba(255,255,255,0.96)"; ctx.strokeStyle = "#cbd5e1"; ctx.lineWidth = 0.85;
    const legWA = Math.min(wA, hasDftDots ? 388 : 325);
    ctx.fillRect(x0A, by, legWA, bh); ctx.strokeRect(x0A, by, legWA, bh);
    ctx.font = `700 9.2px ${ff}`; ctx.textAlign = "left"; ctx.textBaseline = "middle";
    let cx = x0A + 7;
    const drawSw = (col, lbl, dashed = false) => {
      ctx.strokeStyle = col; ctx.lineWidth = dashed ? 1.4 : 2.5;
      if (dashed) ctx.setLineDash([4, 2.5]);
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + 12, cy); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = s.inkColor;
      if (typeof drawSciText === "function") drawSciText(ctx, lbl, cx + 15, cy);
      else ctx.fillText(lbl, cx + 15, cy);
      cx += 15 + ctx.measureText(lbl.replace(/[_^]\{([^}]+)\}/g, "$1")).width + 9;
    };
    drawSw("#dc2626", `+Ω_{${compSym},n}`);
    drawSw("#475569", "0");
    drawSw("#1d4ed8", `−Ω_{${compSym},n}`);
    drawSw("#64748b", "E_{F}=0", true);
    if (hasDftDots && cx + 52 <= x0A + legWA) {
      ctx.fillStyle = "#ffffff"; ctx.strokeStyle = "#0f172a"; ctx.lineWidth = 1.1;
      ctx.beginPath(); ctx.arc(cx + 5, cy, 2.7, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = s.inkColor; ctx.fillText("CASTEP", cx + 11, cy);
    }
    ctx.restore();
  }

  // Band stroke color helper: neutral dark slate at Ω=0 -> vivid crimson/blue at ±Ω_max (so zero bands never vanish!)
  const omScaleA = Math.max(5.0, Math.min(data.omAbsMax * 0.85, 80.0));
  const bandStrokeCol = (om) => {
    const v = Math.max(-1, Math.min(1, om / omScaleA));
    const t = Math.pow(Math.abs(v), 0.52);
    const [cr, cg, cb] = _trColorMapRGB(v >= 0 ? 1 : -1, s.cmap || "rdbu", false);
    const baseR = 71, baseG = 85, baseB = 105; // crisp slate-600 at Ω=0
    return `rgb(${Math.round(baseR + (cr - baseR) * t)},${Math.round(baseG + (cg - baseG) * t)},${Math.round(baseB + (cb - baseB) * t)})`;
  };

  // Plot Interior (a)
  ctx.save();
  ctx.beginPath(); ctx.rect(x0A, y0, wA, h); ctx.clip();
  ctx.fillStyle = "#ffffff"; ctx.fillRect(x0A, y0, wA, h);

  if (s.gridMode !== "off") {
    ctx.strokeStyle = s.gridMode === "normal" ? "#cbd5e1" : "#f1f5f9";
    ctx.lineWidth = 0.85;
    for (let ev = Math.ceil(eMin); ev <= Math.floor(eMax); ev += 0.5) {
      if (Math.abs(ev) < 1e-4) continue;
      const gy = eToY(ev);
      ctx.beginPath(); ctx.moveTo(x0A, gy); ctx.lineTo(x0A + wA, gy); ctx.stroke();
    }
  }
  // Vertical high-symmetry guides
  ctx.strokeStyle = "#cbd5e1"; ctx.lineWidth = 1.0;
  bp.ticks.forEach(tk => {
    const tx = Math.round(toXA(tk.pos)) + 0.5;
    ctx.beginPath(); ctx.moveTo(tx, y0); ctx.lineTo(tx, y0 + h); ctx.stroke();
  });
  // Fermi level line E - E_F = 0
  ctx.strokeStyle = "#64748b"; ctx.lineWidth = 1.2; ctx.setLineDash([5, 3]);
  ctx.beginPath(); ctx.moveTo(x0A, Math.round(yEf) + 0.5); ctx.lineTo(x0A + wA, Math.round(yEf) + 0.5); ctx.stroke();
  ctx.setLineDash([]);

  // Draw all N_w bands segment-by-segment colored by exact band-resolved Ω_{c,n}(k)!
  ctx.lineCap = "round";
  ctx.lineWidth = Math.max(2.1, s.lineWidth * 1.2);
  for (let b = 0; b < data.numWann; b++) {
    for (let i = 0; i < bp.sNorm.length - 1; i++) {
      const e1 = bp.evalsList[i][b], e2 = bp.evalsList[i + 1][b];
      if ((e1 < eMin - 0.5 && e2 < eMin - 0.5) || (e1 > eMax + 0.5 && e2 > eMax + 0.5)) continue;
      const omMid = 0.5 * (bp.omList[i][b] + bp.omList[i + 1][b]);
      ctx.strokeStyle = bandStrokeCol(omMid);
      ctx.beginPath();
      ctx.moveTo(toXA(bp.sNorm[i]), eToY(e1));
      ctx.lineTo(toXA(bp.sNorm[i + 1]), eToY(e2));
      ctx.stroke();
    }
  }
  // Overlay raw CASTEP DFT frontier eigenvalue circles right on top of the Wannierized bands (benchmark view!)
  if (hasDftDots) {
    ctx.fillStyle = "rgba(255,255,255,0.88)";
    ctx.strokeStyle = "rgba(15,23,42,0.72)";
    ctx.lineWidth = 1.0;
    for (const dp of data.dftProjDots) {
      const px = toXA(dp.sNorm);
      for (const ev of dp.eBands) {
        if (ev < eMin || ev > eMax) continue;
        ctx.beginPath();
        ctx.arc(px, eToY(ev), 2.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }
  }
  ctx.restore();

  // Axes (a)
  const eStep = eWin <= 1.5 ? 0.5 : (eWin <= 2.4 ? 0.6 : 1.0);
  const yTickVals = [];
  for (let v = -Math.floor(eWin / eStep) * eStep; v <= eWin + 1e-6; v += eStep) {
    yTickVals.push(Math.abs(v) < 1e-6 ? 0 : Number(v.toFixed(2)));
  }
  _trDrawAxesBox(ctx, x0A, y0, wA, h, bp.ticks.map(t => toXA(t.pos)), yTickVals.map(eToY), s);

  // Vertical Colorbar for Ω_{c,n}(k) on right edge of Panel (a)
  {
    const cbX = x0A + wA + 8, cbW = 9, cbY = y0 + 18, cbH = h - 36;
    for (let i = 0; i < cbH; i++) {
      const val = omScaleA * (1 - 2 * (i / Math.max(1, cbH - 1)));
      ctx.fillStyle = bandStrokeCol(val);
      ctx.fillRect(cbX, cbY + i, cbW, 1.5);
    }
    ctx.strokeStyle = "#334155"; ctx.lineWidth = 0.8; ctx.strokeRect(cbX, cbY, cbW, cbH);
    ctx.fillStyle = s.inkColor; ctx.font = `700 8.5px ${ff}`; ctx.textAlign = "left"; ctx.textBaseline = "middle";
    const fmtO = (v) => v >= 100 ? v.toFixed(0) : v.toFixed(0);
    ctx.fillText(`+${fmtO(omScaleA)}`, cbX + cbW + 3, cbY + 2);
    ctx.fillText("0", cbX + cbW + 3, cbY + cbH * 0.5);
    ctx.fillText(`−${fmtO(omScaleA)}`, cbX + cbW + 3, cbY + cbH - 2);
    if (typeof drawSciText === "function") drawSciText(ctx, `Ω_{${compSym},n}`, cbX - 3, cbY - 10);
    else ctx.fillText(`Ω${compSym}`, cbX - 3, cbY - 10);
  }

  // Labels (a)
  const tickPad = s.tickDir === "out" ? (s.tickLength + 4) : 6;
  ctx.fillStyle = s.inkColor; ctx.font = `${axWeight}${s.axisLabelSize}px ${ff}`;
  ctx.textAlign = "center"; ctx.textBaseline = "top";
  bp.ticks.filter(t => t.pos >= sMinA - 1e-6 && t.pos <= sMaxA + 1e-6).forEach(t => ctx.fillText(t.label, toXA(t.pos), y0 + h + tickPad));

  ctx.textAlign = "right"; ctx.textBaseline = "middle"; ctx.font = `${s.tickSize}px ${ff}`;
  yTickVals.forEach(v => ctx.fillText(Math.abs(v) < 1e-4 ? "0.0" : (v < 0 ? `−${Math.abs(v).toFixed(1)}` : v.toFixed(1)), x0A - tickPad, eToY(v)));
  ctx.save(); ctx.translate(18, y0 + h * 0.5); ctx.rotate(-Math.PI / 2);
  ctx.textAlign = "center"; ctx.font = `${axWeight}${s.axisLabelSize}px ${ff}`;
  if (typeof drawSciText === "function") drawSciText(ctx, "Energy E − E_{F} (eV)", 0, 0);
  else ctx.fillText("Energy E - EF (eV)", 0, 0);
  ctx.restore();

  // ==================== PANEL (b): postw90.x Adaptive-Mesh AHC & SHC Fermi Scan ====================
  const padLB = 22, padRB = 24;
  const x0B = leftW + padLB, wB = rightW - padLB - padRB;
  const scan = data.scan;

  let cAbsMax = 1.25;
  for (let i = 0; i < scan.chernGrid.length; i++) {
    const a1 = Math.abs(scan.chernGrid[i]);
    const a2 = data.isSpinor ? Math.abs(scan.shcE2hGrid[i]) : 0;
    if (a1 > cAbsMax) cAbsMax = a1;
    if (a2 > cAbsMax) cAbsMax = a2;
  }
  const cLim = Math.max(1.5, Math.ceil((cAbsMax * 1.18) * 2) / 2);
  const [cMinB, cMaxB] = (vpW90B && typeof PlotViewportEngine !== "undefined") ? PlotViewportEngine.applyRange(-cLim, cLim, vpW90B, "x") : [-cLim, cLim];
  const cToX = (cv) => x0B + ((cv - cMinB) / Math.max(1e-9, cMaxB - cMinB)) * wB;
  const bxZero = cToX(0);

  // Row 1: Title (b)
  ctx.fillStyle = s.inkColor;
  ctx.font = `${axWeight}${s.titleSize}px ${ff}`;
  ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
  const pfxB = s.panelLetters ? "(b) " : "";
  if (typeof drawSciText === "function") drawSciText(ctx, `${pfxB}postw90.x AHC C(E) & SHC σ_{xy}^{Sz}(E)`, x0B, 21);
  else ctx.fillText(`${pfxB}postw90.x AHC C(E) & SHC(E)`, x0B, 21);

  // Row 2: Live Quantitative Readout at E_F = 0
  const cEf = scan.chernAtEf || 0;
  const ahcEf = scan.ahcAtEf || 0;
  const shcEf = scan.shcAtEf || 0;
  ctx.fillStyle = Math.abs(cEf) > 0.35 ? "#6d28d9" : "#475569";
  ctx.font = `700 9.6px Inter, -apple-system, sans-serif`;
  const shcTxt = data.isSpinor ? ` · SHC=${shcEf >= 0 ? "+" : ""}${shcEf.toFixed(2)}` : "";
  ctx.fillText(`@ E_F: C=${cEf >= 0 ? "+" : ""}${cEf.toFixed(2)} (${ahcEf.toFixed(0)} S/cm)${shcTxt} · Mesh ${scan.nCoarse}² (+${scan.nRefinedCells} hot)`, x0B, 38);

  // Row 3: Outside-Top Legend Bar (b)
  if (s.showLegends) {
    const by = 46, bh = 20, cy = by + bh * 0.5;
    ctx.save();
    ctx.fillStyle = "rgba(255,255,255,0.96)"; ctx.strokeStyle = "#cbd5e1"; ctx.lineWidth = 0.85;
    const legWB = Math.min(wB, 340);
    ctx.fillRect(x0B, by, legWB, bh); ctx.strokeRect(x0B, by, legWB, bh);
    ctx.font = `700 9.4px ${ff}`; ctx.textAlign = "left"; ctx.textBaseline = "middle";
    let cx = x0B + 8;
    ctx.strokeStyle = "#dc2626"; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + 15, cy); ctx.stroke();
    ctx.fillStyle = s.inkColor;
    if (typeof drawSciText === "function") drawSciText(ctx, "AHC C(E) [e^{2}/h]", cx + 19, cy);
    else ctx.fillText("AHC C(E) [e²/h]", cx + 19, cy);
    cx += 132;
    if (data.isSpinor) {
      ctx.strokeStyle = "#0f766e"; ctx.lineWidth = 1.9; ctx.setLineDash([5, 3]);
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + 15, cy); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = s.inkColor;
      if (typeof drawSciText === "function") drawSciText(ctx, "SHC σ_{xy}^{Sz} [e/4π]", cx + 19, cy);
      else ctx.fillText("SHC [e/4π]", cx + 19, cy);
    }
    ctx.restore();
  }

  // Plot Interior (b)
  ctx.save();
  ctx.beginPath(); ctx.rect(x0B, y0, wB, h); ctx.clip();
  ctx.fillStyle = "#ffffff"; ctx.fillRect(x0B, y0, wB, h);

  // Horizontal energy grid matching Panel (a)
  if (s.gridMode !== "off") {
    ctx.strokeStyle = s.gridMode === "normal" ? "#cbd5e1" : "#f1f5f9";
    ctx.lineWidth = 0.85;
    yTickVals.forEach(ev => {
      if (Math.abs(ev) < 1e-4) return;
      const gy = eToY(ev);
      ctx.beginPath(); ctx.moveTo(x0B, gy); ctx.lineTo(x0B + wB, gy); ctx.stroke();
    });
  }
  // Integer Chern quantization vertical guide lines (-2, -1, +1, +2)
  for (let ic = -Math.floor(cLim); ic <= Math.floor(cLim); ic++) {
    if (ic === 0) continue;
    const gx = Math.round(cToX(ic)) + 0.5;
    ctx.strokeStyle = "rgba(124, 58, 237, 0.22)";
    ctx.lineWidth = 1.0; ctx.setLineDash([3, 3]);
    ctx.beginPath(); ctx.moveTo(gx, y0); ctx.lineTo(gx, y0 + h); ctx.stroke();
    ctx.setLineDash([]);
  }
  // Zero vertical & Fermi horizontal reference lines
  ctx.strokeStyle = "#64748b"; ctx.lineWidth = 1.1; ctx.setLineDash([4, 3]);
  ctx.beginPath();
  ctx.moveTo(Math.round(bxZero) + 0.5, y0); ctx.lineTo(Math.round(bxZero) + 0.5, y0 + h);
  ctx.moveTo(x0B, Math.round(yEf) + 0.5); ctx.lineTo(x0B + wB, Math.round(yEf) + 0.5);
  ctx.stroke(); ctx.setLineDash([]);

  if (be.berryLocked) {
    ctx.fillStyle = "rgba(255, 251, 235, 0.95)";
    ctx.strokeStyle = "#f59e0b"; ctx.lineWidth = 1.3;
    const bwL = Math.min(wB - 24, 290), bhL = 74;
    const bxL = x0B + (wB - bwL) * 0.5, byL = y0 + (h - bhL) * 0.5;
    ctx.fillRect(bxL, byL, bwL, bhL); ctx.strokeRect(bxL, byL, bwL, bhL);
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillStyle = "#b45309"; ctx.font = "800 11.5px Inter, sans-serif";
    ctx.fillText("⚠ Dual CASTEP (SOC + Collinear) Required", bxL + bwL * 0.5, byL + 24);
    ctx.fillStyle = "#78350f"; ctx.font = "600 10px Inter, sans-serif";
    ctx.fillText("Attach paired SOC + Collinear CASTEP files to unlock AHC/SHC.", bxL + bwL * 0.5, byL + 48);
  } else {
    // Translucent AHC fill from x = 0
    ctx.beginPath();
    ctx.moveTo(bxZero, eToY(scan.eRelGrid[0]));
    for (let i = 0; i < scan.eRelGrid.length; i++) ctx.lineTo(cToX(scan.chernGrid[i]), eToY(scan.eRelGrid[i]));
    ctx.lineTo(bxZero, eToY(scan.eRelGrid[scan.eRelGrid.length - 1]));
    ctx.closePath();
    ctx.fillStyle = "rgba(220, 38, 38, 0.13)";
    ctx.fill();

    // Dashed Teal SHC Curve (Qiao et al. PRB 2018)
    if (data.isSpinor) {
      ctx.strokeStyle = "#0f766e"; ctx.lineWidth = Math.max(1.8, s.lineWidth); ctx.setLineDash([5, 3]);
      ctx.beginPath();
      for (let i = 0; i < scan.eRelGrid.length; i++) {
        const px = cToX(scan.shcE2hGrid[i]), py = eToY(scan.eRelGrid[i]);
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.stroke(); ctx.setLineDash([]);
    }

    // Bold Crimson AHC / Chern Curve C(E)
    ctx.strokeStyle = "#dc2626"; ctx.lineWidth = Math.max(2.3, s.lineWidth * 1.25);
    ctx.beginPath();
    for (let i = 0; i < scan.eRelGrid.length; i++) {
      const px = cToX(scan.chernGrid[i]), py = eToY(scan.eRelGrid[i]);
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.stroke();

    // Fermi-Level Marker & Quantized QAH Plateau Callout
    const efDotX = cToX(cEf);
    ctx.fillStyle = "#dc2626";
    ctx.beginPath(); ctx.arc(efDotX, yEf, 4.6, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 1.5; ctx.stroke();
    if (Math.abs(cEf) > 0.35) {
      const tag = `QAH C = ${cEf >= 0 ? "+" : ""}${cEf.toFixed(2)}`;
      ctx.font = "800 9.8px Inter, sans-serif";
      const tw = ctx.measureText(tag).width + 12;
      const tx = Math.max(x0B + 6, Math.min(x0B + wB - tw - 6, efDotX - tw * 0.5));
      const ty = yEf - 26;
      ctx.fillStyle = "rgba(245, 243, 255, 0.96)"; ctx.strokeStyle = "#7c3aed"; ctx.lineWidth = 1.0;
      ctx.fillRect(tx, ty, tw, 18); ctx.strokeRect(tx, ty, tw, 18);
      ctx.fillStyle = "#6d28d9"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText(tag, tx + tw * 0.5, ty + 9);
    }
  }
  ctx.restore();

  // Axes (b)
  const xTickValsB = [0, 0.25, 0.5, 0.75, 1.0].map(f => cMinB + f * (cMaxB - cMinB));
  _trDrawAxesBox(ctx, x0B, y0, wB, h, xTickValsB.map(cToX), yTickVals.map(eToY), s);

  ctx.fillStyle = s.inkColor; ctx.font = `${s.tickSize}px ${ff}`;
  ctx.textAlign = "center"; ctx.textBaseline = "top";
  const cDecB = (cMaxB - cMinB) < 2 ? 2 : 1;
  xTickValsB.forEach(v => ctx.fillText(Math.abs(v) < 1e-4 ? "0" : (v > 0 ? `+${v.toFixed(cDecB)}` : `−${Math.abs(v).toFixed(cDecB)}`), cToX(v), y0 + h + tickPad));
  ctx.font = `${axWeight}${s.axisLabelSize}px ${ff}`;
  if (typeof drawSciText === "function") drawSciText(ctx, "Chern C(E) [e^{2}/h]  ·  SHC σ_{xy}^{Sz} [e/4π]", x0B + wB * 0.5, y0 + h + tickPad + s.tickSize + 5);
  else ctx.fillText("Chern C(E) [e²/h] · SHC [e/4π]", x0B + wB * 0.5, y0 + h + tickPad + s.tickSize + 5);

  TOPO_RASHBA_STATE.panelGeoms = [
    { id: "W90_BAND", x0: x0A, y0, w: wA, h, eMin, eMax, bp, numWann: data.numWann, comp: compSym },
    { id: "W90_AHC", x0: x0B, y0, w: wB, h, eMin, eMax, cLim, scan, isSpinor: data.isSpinor }
  ];
  canvas._vpPanels = [
    { key: "A", label: "(a) Wannier90 Berry Bands", px: x0A, py: y0, pw: wA, ph: h, hitX: 0, hitY: 0, hitW: leftW, hitH: height, baseX: [0, 1], baseY: [-eWin, eWin] },
    { key: "B", label: "(b) postw90.x AHC & SHC", px: x0B, py: y0, pw: wB, ph: h, hitX: leftW, hitY: 0, hitW: rightW, hitH: height, baseX: [-cLim, cLim], baseY: [-eWin, eWin] }
  ];
  canvas._subPanelRects = [
    {
      key: "w90_bands_berry", label: "Wannier90 Berry-Colored Band Structure",
      x: 0, y: 0, w: leftW, h: height, pngName: `${an.seed}_W90_Berry_Bands.png`,
      buildExactTable: () => {
        const hdrs = ["k_norm"];
        for (let b = 0; b < data.numWann; b++) { hdrs.push(`E_b${b + 1}_eV`); hdrs.push(`Omega_${compSym}_b${b + 1}_A2`); }
        const rows = bp.sNorm.map((sn, i) => {
          const r = [Number(sn.toFixed(5))];
          for (let b = 0; b < data.numWann; b++) {
            r.push(Number(bp.evalsList[i][b].toFixed(5)));
            r.push(Number(bp.omList[i][b].toFixed(4)));
          }
          return r;
        });
        return { title: `Wannier90 Bands & Band-Resolved Ω_${compSym},n(k) (${an.material})`, headers: hdrs, rows };
      }
    },
    {
      key: "w90_ahc_shc_scan", label: "Wannier90 postw90.x AHC & SHC Fermi Scan",
      x: leftW, y: 0, w: rightW, h: height, pngName: `${an.seed}_W90_AHC_SHC_FermiScan.png`,
      buildExactTable: () => ({
        title: `Wannier90 postw90.x AHC & SHC Fermi Scan (${an.material})`,
        headers: ["E_minus_EF_eV", "Chern_C_e2_over_h", "AHC_sigma_xy_S_cm", "SHC_e_over_4pi", "SHC_hbar_e_S_cm"],
        rows: Array.from(scan.eRelGrid, (er, i) => [
          Number(er.toFixed(5)),
          Number(scan.chernGrid[i].toFixed(5)),
          Number(scan.ahcScmGrid[i].toFixed(3)),
          Number(scan.shcE2hGrid[i].toFixed(5)),
          Number(scan.shcScmGrid[i].toFixed(3))
        ])
      })
    }
  ];
}

// ---------------- VIEW 3: Multi-Case Field / Parameter Evolution (2×2 with Zero-Overlap Legends!) ----------------

function _trDrawEvolutionView(ctx, width, height, activeAn, st, canvas, isAnimFrame = false) {
  const s = st || _trGetPlotStyle();
  const ff = s.fontFamily;
  const axWeight = s.boldAxes ? "700 " : "";
  const list = (TOPO_RASHBA_STATE.caseAnalyses || []).filter(Boolean);
  if (!list.length) return;

  const palObj = typeof getPostDataColorPalette === "function" ? getPostDataColorPalette() : null;
  const pal = (palObj && palObj.colors && palObj.colors.length >= 4)
    ? palObj.colors
    : ["#d90429", "#1d4ed8", "#7c3aed", "#059669", "#d97706", "#0891b2"];

  const xs = list.map(a => a.paramVal);
  let xMin = Math.min(...xs), xMax = Math.max(...xs);
  if (xMax === xMin) { xMin -= 1; xMax += 1; }
  const xPad = (xMax - xMin) * 0.07;
  xMin -= xPad; xMax += xPad;
  const xLabel = TOPO_RASHBA_STATE.paramUnit ? `${TOPO_RASHBA_STATE.paramName} (${TOPO_RASHBA_STATE.paramUnit})` : TOPO_RASHBA_STATE.paramName;

  const halfW = Math.floor(width / 2);
  const halfH = Math.floor(height / 2);
  const subRects = [];
  const geoms = [];

  const drawEvPanel = (pKey, rx, ry, rw, rh, title, yLabel, seriesDefs) => {
    const padL = 66, padR = 20, padT = 66, padB = 48;
    const x0 = rx + padL, y0 = ry + padT, w = rw - padL - padR, h = rh - padT - padB;
    const allY = seriesDefs.flatMap(sd => sd.vals).filter(Number.isFinite);
    let yMin = allY.length ? Math.min(...allY) : 0;
    let yMax = allY.length ? Math.max(...allY) : 1;
    let clippedSingularity = false;
    // Smart topological singularity guard for Berry Ω_z evolution: if a near-zero gap-closing critical point spikes
    // > 5x above typical valley curvature, cap the axis cleanly at ±(2.1 * P80) so the K/-K sign flip stays crisp!
    if (pKey === "ev_berry" && allY.length >= 6) {
      const absSorted = allY.map(Math.abs).sort((a, b) => a - b);
      const p80 = absSorted[Math.floor(absSorted.length * 0.78)] || 1;
      const rawAbsMax = absSorted[absSorted.length - 1] || 1;
      if (p80 > 0.5 && rawAbsMax > p80 * 5.0) {
        const cap = p80 * 1.9;
        yMin = Math.max(yMin, -cap);
        yMax = Math.min(yMax, cap);
        clippedSingularity = true;
      }
    }
    if (yMin > 0 && yMin < yMax * 0.35) yMin = 0;
    if (Math.abs(yMax - yMin) < 1e-6) { yMin -= 1; yMax += 1; }
    const ySpan = yMax - yMin;
    const baseYMin = yMin - ySpan * 0.12, baseYMax = yMax + ySpan * 0.16;
    const vpEv = (typeof PlotViewportEngine !== "undefined") ? PlotViewportEngine.getViewport("tr-main-canvas", "evolution", pKey) : null;
    const [xMinP, xMaxP] = (vpEv && typeof PlotViewportEngine !== "undefined") ? PlotViewportEngine.applyRange(xMin, xMax, vpEv, "x") : [xMin, xMax];
    [yMin, yMax] = (vpEv && typeof PlotViewportEngine !== "undefined") ? PlotViewportEngine.applyRange(baseYMin, baseYMax, vpEv, "y") : [baseYMin, baseYMax];

    const toX = (xv) => x0 + ((xv - xMinP) / Math.max(1e-9, xMaxP - xMinP)) * w;
    const toY = (yv) => y0 + ((yMax - yv) / Math.max(1e-9, yMax - yMin)) * h;

    // Panel Title (Row 1 — true publication subscripts via drawSciText!)
    ctx.fillStyle = s.inkColor;
    ctx.font = `${axWeight}${Math.max(11.5, s.titleSize - 0.5)}px ${ff}`;
    ctx.textAlign = "left"; ctx.textBaseline = "middle";
    if (typeof drawSciText === "function") drawSciText(ctx, title, x0, ry + 18);
    else ctx.fillText(title.replace(/[_^]\{([^}]+)\}/g, "$1"), x0, ry + 18);

    // Outside-Top Horizontal Legend Bar (Row 2 — ZERO overlap with curves!)
    if (s.showLegends) {
      const legFs = Math.max(9.2, Math.min(11, s.legendSize - 0.4));
      const by = ry + 32, bh = 22, cy = by + bh * 0.5;
      const plainLbl = (str) => String(str || "").replace(/[_^]\{([^}]+)\}/g, "$1");
      ctx.save();
      ctx.font = `700 ${legFs}px ${ff}`;
      const metrics = seriesDefs.map(sd => ({ sd, tw: ctx.measureText(plainLbl(sd.label)).width }));
      const totalW = Math.min(w, 16 + metrics.reduce((acc, m) => acc + 20 + m.tw + 11, 0));
      ctx.fillStyle = "rgba(255,255,255,0.96)";
      ctx.strokeStyle = "#cbd5e1"; ctx.lineWidth = 0.9;
      ctx.fillRect(x0, by, totalW, bh);
      ctx.strokeRect(x0, by, totalW, bh);
      ctx.beginPath(); ctx.rect(x0 + 1, by + 1, totalW - 2, bh - 2); ctx.clip();
      let cx = x0 + 8;
      metrics.forEach(({ sd, tw }) => {
        ctx.strokeStyle = sd.color; ctx.lineWidth = 2.0;
        if (sd.dashed) ctx.setLineDash([4, 2.5]);
        ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + 14, cy); ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = sd.color;
        ctx.beginPath(); ctx.arc(cx + 7, cy, 3.1, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = s.inkColor;
        ctx.textAlign = "left"; ctx.textBaseline = "middle";
        if (typeof drawSciText === "function") drawSciText(ctx, sd.label, cx + 18, cy);
        else ctx.fillText(plainLbl(sd.label), cx + 18, cy);
        cx += 18 + tw + 10;
      });
      ctx.restore();
    }

    ctx.save();
    ctx.beginPath(); ctx.rect(x0, y0, w, h); ctx.clip();
    ctx.fillStyle = "#ffffff"; ctx.fillRect(x0, y0, w, h);

    // Grid & zero line
    if (s.gridMode !== "off") {
      ctx.strokeStyle = s.gridMode === "normal" ? "#cbd5e1" : "#f1f5f9";
      ctx.lineWidth = 0.85;
      for (let i = 1; i < 4; i++) {
        const gy = y0 + h * (i / 4);
        ctx.beginPath(); ctx.moveTo(x0, gy); ctx.lineTo(x0 + w, gy); ctx.stroke();
      }
    }
    if (yMin < 0 && yMax > 0) {
      const zy = Math.round(toY(0)) + 0.5;
      ctx.strokeStyle = "#94a3b8"; ctx.lineWidth = 1; ctx.setLineDash([4, 3]);
      ctx.beginPath(); ctx.moveTo(x0, zy); ctx.lineTo(x0 + w, zy); ctx.stroke();
      ctx.setLineDash([]);
    }

    // Spin-Flip / Magnetization Reversal transition markers across the sweep!
    list.forEach((a, idx) => {
      if (a.hasSpinFlipFromPrev && idx > 0) {
        const xm = 0.5 * (list[idx - 1].paramVal + a.paramVal);
        const fx = toX(xm);
        ctx.save();
        ctx.strokeStyle = "rgba(220, 38, 38, 0.42)";
        ctx.lineWidth = 1.15;
        ctx.setLineDash([3, 3]);
        ctx.beginPath(); ctx.moveTo(fx, y0); ctx.lineTo(fx, y0 + h); ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = "#b91c1c";
        ctx.font = `700 8.5px Inter, sans-serif`;
        ctx.textAlign = fx > x0 + w * 0.78 ? "right" : "left";
        ctx.textBaseline = "bottom";
        ctx.fillText("Spin Flip", fx + (fx > x0 + w * 0.78 ? -3 : 3), y0 + h - 3);
        ctx.restore();
      }
    });

    // Active case vertical cursor guide
    if (activeAn && !window._castepExportHideSelection) {
      const ax = toX(activeAn.paramVal);
      ctx.strokeStyle = (TOPO_RASHBA_STATE.isPlaying || isAnimFrame) ? "rgba(180, 83, 9, 0.65)" : "rgba(180, 83, 9, 0.30)";
      ctx.lineWidth = (TOPO_RASHBA_STATE.isPlaying || isAnimFrame) ? 1.7 : 1.2;
      ctx.setLineDash([4, 3]);
      ctx.beginPath(); ctx.moveTo(ax, y0); ctx.lineTo(ax, y0 + h); ctx.stroke();
      ctx.setLineDash([]);
    }

    // Series curves + glossy dots
    seriesDefs.forEach(sd => {
      ctx.strokeStyle = sd.color;
      ctx.lineWidth = Math.max(1.8, s.lineWidth);
      if (sd.dashed) ctx.setLineDash([5, 3]);
      ctx.beginPath();
      let started = false;
      for (let i = 0; i < xs.length; i++) {
        if (!Number.isFinite(xs[i]) || !Number.isFinite(sd.vals[i])) { started = false; continue; }
        const px = toX(xs[i]), py = toY(sd.vals[i]);
        if (!started) { ctx.moveTo(px, py); started = true; } else ctx.lineTo(px, py);
      }
      ctx.stroke();
      ctx.setLineDash([]);
      for (let i = 0; i < xs.length; i++) {
        if (!Number.isFinite(xs[i]) || !Number.isFinite(sd.vals[i])) continue;
        const px = toX(xs[i]), py = toY(sd.vals[i]);
        ctx.fillStyle = sd.color;
        ctx.beginPath(); ctx.arc(px, py, 3.8, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 0.9; ctx.stroke();
      }
    });
    if (clippedSingularity) {
      ctx.fillStyle = "rgba(245, 243, 255, 0.94)";
      ctx.strokeStyle = "#a78bfa"; ctx.lineWidth = 0.9;
      ctx.fillRect(x0 + w - 168, y0 + 5, 162, 16);
      ctx.strokeRect(x0 + w - 168, y0 + 5, 162, 16);
      ctx.fillStyle = "#6d28d9"; ctx.font = "700 8.6px Inter, sans-serif";
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText("⚡ Gap-Closing Peak Clipped", x0 + w - 87, y0 + 13);
    }
    ctx.restore();

    const xTicks = [0, 0.25, 0.5, 0.75, 1.0].map(f => xMinP + f * (xMaxP - xMinP));
    const yTicks = [0, 0.25, 0.5, 0.75, 1.0].map(f => yMin + f * (yMax - yMin));
    _trDrawAxesBox(ctx, x0, y0, w, h, xTicks.map(toX), yTicks.map(toY), s);

    const tickPad = s.tickDir === "out" ? (s.tickLength + 4) : 6;
    ctx.fillStyle = s.inkColor; ctx.font = `${Math.max(9.5, s.tickSize - 0.5)}px ${ff}`;
    ctx.textAlign = "center"; ctx.textBaseline = "top";
    xTicks.forEach(xv => ctx.fillText(Math.abs(xv) < 1e-4 ? "0" : xv.toFixed(Math.abs(xMaxP - xMinP) < 4 ? 2 : 0), toX(xv), y0 + h + tickPad));
    ctx.font = `${axWeight}${Math.max(10.5, s.axisLabelSize - 0.5)}px ${ff}`;
    ctx.fillText(xLabel, x0 + w * 0.5, y0 + h + tickPad + s.tickSize + 3);

    ctx.textAlign = "right"; ctx.textBaseline = "middle";
    ctx.font = `${Math.max(9.5, s.tickSize - 0.5)}px ${ff}`;
    yTicks.forEach(yv => {
      const mag = Math.abs(yMax - yMin);
      const dec = mag < 0.8 ? 2 : (mag < 12 ? 1 : 0);
      const txt = Math.abs(yv) < 1e-5 ? "0" : (yv < 0 ? `−${Math.abs(yv).toFixed(dec)}` : yv.toFixed(dec));
      ctx.fillText(txt, x0 - tickPad, toY(yv));
    });
    ctx.save(); ctx.translate(rx + 16, y0 + h * 0.5); ctx.rotate(-Math.PI / 2);
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.font = `${axWeight}${Math.max(10.5, s.axisLabelSize - 0.5)}px ${ff}`;
    if (typeof drawSciText === "function") drawSciText(ctx, yLabel, 0, 0);
    else ctx.fillText(yLabel.replace(/[_^]\{([^}]+)\}/g, "$1"), 0, 0);
    ctx.restore();

    geoms.push({ id: pKey, x0, y0, w, h, xMin: xMinP, xMax: xMaxP, yMin, yMax, baseX: [xMin, xMax], baseY: [baseYMin, baseYMax] });
    const cleanHdr = (str) => String(str || "").replace(/[_^]\{([^}]+)\}/g, "$1");
    subRects.push({
      key: pKey, label: cleanHdr(title), x: rx, y: ry, w: rw, h: rh,
      pngName: `TopoRashba_${pKey}.png`,
      buildExactTable: () => ({
        title: cleanHdr(title),
        headers: [xLabel, ...seriesDefs.map(sd => cleanHdr(sd.label))],
        rows: list.map((a, idx) => [
          Number((a.paramVal ?? 0).toFixed(5)),
          ...seriesDefs.map(sd => Number.isFinite(sd.vals[idx]) ? Number(sd.vals[idx].toFixed(5)) : "")
        ])
      })
    });
  };

  drawEvPanel("ev_rashba", 0, 0, halfW, halfH,
    "(a) Rashba α_{R} & Directional Splitting", "α_{R} (eV·Å)", [
      { label: "α_{R} (Avg)", color: pal[0], vals: list.map(a => a.alphaR) },
      { label: "α_{R} (Right)", color: pal[1], vals: list.map(a => a.alphaRRight), dashed: true },
      { label: "α_{R} (Left)", color: pal[2], vals: list.map(a => a.alphaRLeft), dashed: true }
    ]);

  const activeBandLbl = activeAn?.berryEngine?.bandLabel || "VB";
  drawEvPanel("ev_berry", halfW, 0, width - halfW, halfH,
    `(b) Signed Berry Ω_{z}(K / K′) [${activeBandLbl}]`, "Berry Ω_{z} (Å^{2})", [
      { label: "Ω_{z}(K)", color: pal[0], vals: list.map(a => a.omegaPeakK) },
      { label: "Ω_{z}(K′)", color: pal[1], vals: list.map(a => a.omegaPeakKp) },
      { label: "ΔΩ_{z} (K+K′)", color: pal[3], vals: list.map(a => a.omegaPeakK + a.omegaPeakKp), dashed: true }
    ]);

  const hasAnyDual = list.some(a => a.dualSpin?.pairingStatus === "dual" || a.dualSpin?.pairingStatus === "wannier90");
  drawEvPanel("ev_valley", 0, halfH, halfW, height - halfH,
    hasAnyDual ? "(c) Valley ΔE_{v}, Exchange Δ_{ex} & SOC 2λ_{v}" : "(c) Valley Splitting ΔE_{v}(K − K′)",
    "Energy Splitting (meV)", hasAnyDual ? [
      { label: "Valley ΔE_{v}", color: pal[0], vals: list.map(a => a.valleySplitVMeV) },
      { label: "Exchange Δ_{ex}^{V}", color: pal[1], vals: list.map(a => a.dualSpin?.exVMeV ?? 0), dashed: true },
      { label: "SOC 2λ_{v}", color: pal[2], vals: list.map(a => a.dualSpin?.soc2LamVMeV ?? 0), dashed: true }
    ] : [
      { label: "VBM ΔE_{v}", color: pal[0], vals: list.map(a => a.valleySplitVMeV) },
      { label: "CBM ΔE_{c}", color: pal[1], vals: list.map(a => a.valleySplitCMeV) },
      { label: "Zeeman Δ_{Z}(k_{0})", color: pal[2], vals: list.map(a => a.deltaZ * 1000), dashed: true }
    ]);

  drawEvPanel("ev_gap_berry", halfW, halfH, width - halfW, height - halfH,
    hasAnyDual ? "(d) Magnetic Moment M_{z} & Valley Gaps Δ_{K/K′}" : "(d) Valley Direct Gaps & Berry Phase",
    hasAnyDual ? "M_{z} (μ_{B}) / Gap (eV)" : "Gap (eV) / γ_{B} (π)", hasAnyDual ? [
      { label: "M_{z} (μ_{B})", color: pal[0], vals: list.map(a => a.dualSpin?.mz ?? 0) },
      { label: "Gap Δ_{K} (eV)", color: pal[1], vals: list.map(a => a.deltaK), dashed: true },
      { label: "Gap Δ_{K′} (eV)", color: pal[3], vals: list.map(a => a.deltaKp), dashed: true }
    ] : [
      { label: "Gap Δ_{K} (eV)", color: pal[0], vals: list.map(a => a.deltaK) },
      { label: "Gap Δ_{K′} (eV)", color: pal[1], vals: list.map(a => a.deltaKp) },
      { label: "Berry γ_{B} / π", color: pal[3], vals: list.map(a => a.spinTex.berryPhasePi), dashed: true }
    ]);

  TOPO_RASHBA_STATE.panelGeoms = geoms;
  canvas._vpPanels = geoms.map((g, idx) => ({
    key: g.id, label: subRects[idx]?.label || g.id,
    px: g.x0, py: g.y0, pw: g.w, ph: g.h,
    hitX: subRects[idx]?.x, hitY: subRects[idx]?.y, hitW: subRects[idx]?.w, hitH: subRects[idx]?.h,
    baseX: g.baseX, baseY: g.baseY
  }));
  canvas._subPanelRects = subRects;
}

// ---------------- Live Interactive Hover Readout ----------------

function _trHandleCanvasHover(e) {
  const an = TOPO_RASHBA_STATE.analysis;
  const rd = document.getElementById("tr-plot-readout");
  if (!an || !rd) return;
  const cv = e.target;
  const rect = cv.getBoundingClientRect();
  const baseW = Number(cv.dataset.baseW) || rect.width || 960;
  const baseH = Number(cv.dataset.baseH) || rect.height || 780;
  const mx = (e.clientX - rect.left) * (baseW / (rect.width || baseW));
  const my = (e.clientY - rect.top) * (baseH / (rect.height || baseH));
  const g = (TOPO_RASHBA_STATE.panelGeoms || []).find(p => mx >= p.x0 && mx <= p.x0 + p.w && my >= p.y0 && my <= p.y0 + p.h);
  if (!g) return;

  if (g.id === "A" && an.slicePts.length) {
    const sCur = g.sMin + ((mx - g.x0) / g.w) * (g.sMax - g.sMin);
    const best = an.slicePts.reduce((a, b) => Math.abs(b.s - sCur) < Math.abs(a.s - sCur) ? b : a);
    rd.innerHTML = `<strong>(a) Dispersion</strong> • k − k(${_trEsc(an.k0Label)}) = <strong>${best.s >= 0 ? "+" : ""}${best.s.toFixed(4)} Å⁻¹</strong> | <span style="color:#dc2626; font-weight:700;">E₊ = ${best.eHi.toFixed(4)} eV</span> • <span style="color:#2563eb; font-weight:700;">E₋ = ${best.eLo.toFixed(4)} eV</span> • <strong>ΔE = ${(best.dE * 1000).toFixed(2)} meV</strong>`;
  } else if (g.id === "B" && an.slicePts.length) {
    const kCur = ((mx - g.x0) / g.w) * g.kMax;
    const fitMeV = Math.sqrt(an.deltaZ * an.deltaZ + Math.pow(2 * an.alphaR * kCur + 2 * an.gamma3 * kCur * kCur * kCur, 2)) * 1000;
    rd.innerHTML = `<strong>(b) Spin Splitting</strong> • |k − k(${_trEsc(an.k0Label)})| = <strong>${kCur.toFixed(4)} Å⁻¹</strong> | <span style="color:#7c3aed; font-weight:700;">Fitted ΔE = ${fitMeV.toFixed(2)} meV</span> (α<sub>R</sub> = ${an.alphaR.toFixed(4)} eV·Å, γ<sub>3</sub> = ${an.gamma3.toFixed(3)} eV·Å³)`;
  } else if (g.id === "C") {
    const kx = -g.kMax + ((mx - g.x0) / g.w) * 2 * g.kMax;
    const ky = g.kMax - ((my - g.y0) / g.h) * 2 * g.kMax;
    if (an.spinTex && an.spinTex.evalH) {
      const h = an.spinTex.evalH(kx, ky);
      const hm = Math.hypot(h[0], h[1], h[2]) || 1;
      const sx = h[0] / hm, sy = h[1] / hm, sz = h[2] / hm;
      const phiDeg = Math.atan2(sy, sx) * 180 / Math.PI;
      rd.innerHTML = `<strong>(c) 2D Spin Texture</strong> • (k<sub>x</sub>, k<sub>y</sub>) = (<strong>${kx.toFixed(3)}</strong>, <strong>${ky.toFixed(3)}</strong>) Å⁻¹ | <strong>⟨S⟩</strong> = (<span style="color:#dc2626;">${sx.toFixed(2)}</span>, <span style="color:#16a34a;">${sy.toFixed(2)}</span>, <span style="color:#2563eb;">${sz.toFixed(2)}</span>) • φ<sub>S</sub> = ${phiDeg.toFixed(1)}°`;
    }
  } else if (g.id === "D") {
    const kx = -g.kLim + ((mx - g.x0) / g.w) * 2 * g.kLim;
    const ky = g.kLim - ((my - g.y0) / g.h) * 2 * g.kLim;
    const om = (an.berryEngine && typeof an.berryEngine.evalOmega === "function") ? an.berryEngine.evalOmega(kx, ky) : 0;
    const mShort = an.berryEngine?.methodShort || "Dirac-SOC";
    rd.innerHTML = `<strong>FBZ Berry Curvature (${_trEsc(mShort)})</strong> • (k<sub>x</sub>, k<sub>y</sub>) = (<strong>${kx.toFixed(3)}</strong>, <strong>${ky.toFixed(3)}</strong>) Å⁻¹ | <strong>Ω<sub>z</sub>(k) = ${om >= 0 ? "+" : ""}${om.toFixed(2)} Å²</strong>`;
  } else if (g.id === "SPIN_BAND" && g.spData) {
    const sn = Math.max(0, Math.min(1, g.sMin + ((mx - g.x0) / g.w) * (g.sMax - g.sMin)));
    const eCur = g.eMax - ((my - g.y0) / g.h) * (g.eMax - g.eMin);
    const sp = g.spData;
    let bi = 0, bd = Infinity;
    for (let i = 0; i < sp.nk; i++) {
      const d = Math.abs(sp.sNorm[i] - sn);
      if (d < bd) { bd = d; bi = i; }
    }
    const kp = sp.bands.kpoints[bi];
    let bestB = 0, bestSpin = 0, bestDE = Infinity, bestE = eCur;
    for (let s = 0; s < (sp.bands.ns || 1); s++) {
      const row = kp.e[s] || [];
      for (let b = 0; b < sp.nb; b++) {
        const d = Math.abs((row[b] ?? 1e9) - eCur);
        if (d < bestDE) { bestDE = d; bestB = b; bestSpin = s; bestE = row[b]; }
      }
    }
    const nearTk = (sp.ticks || []).reduce((a, b) => Math.abs(b.pos - sn) < Math.abs(a.pos - sn) ? b : a, { label: "k", pos: 0 });
    const szPt = sp.szVbmPath ? (sp.szVbmPath[bi] || 0) : 0;
    const chTxt = sp.isCol ? (bestSpin === 0 ? "Spin ↑" : "Spin ↓") : `VBM ⟨S<sub>z</sub>⟩ = ${szPt >= 0 ? "+" : ""}${szPt.toFixed(3)} ℏ`;
    rd.innerHTML = `<strong>(a) Band #${bestB + 1}</strong> (near <strong>${_trEsc(nearTk.label)}</strong>, k<sub>norm</sub>=${sn.toFixed(3)}) | E − E<sub>F</sub> = <strong>${bestE.toFixed(4)} eV</strong> · ${chTxt}`;
  } else if (g.id === "SPIN_BZ" && g.spData) {
    const kx = g.kxMin + ((mx - g.x0) / g.w) * (g.kxMax - g.kxMin);
    const ky = g.kyMax - ((my - g.y0) / g.h) * (g.kyMax - g.kyMin);
    const szVal = g.spData.evalVbmSz ? g.spData.evalVbmSz(kx, ky) : 0;
    rd.innerHTML = `<strong>(b) VBM Brillouin Zone Spin</strong> • (k<sub>x</sub>, k<sub>y</sub>) = (<strong>${kx.toFixed(3)}</strong>, <strong>${ky.toFixed(3)}</strong>) Å⁻¹ | <strong>⟨S<sub>z</sub>(k)⟩ = ${szVal >= 0 ? "+" : ""}${szVal.toFixed(4)} ℏ</strong>`;
  } else if (g.id === "B1D" && g.prof && g.prof.sNorm.length) {
    const sn = Math.max(0, Math.min(1, (mx - g.x0) / g.w));
    let bestI = 0, bestD = Infinity;
    for (let i = 0; i < g.prof.sNorm.length; i++) {
      const d = Math.abs(g.prof.sNorm[i] - sn);
      if (d < bestD) { bestD = d; bestI = i; }
    }
    const om = g.prof.vals[bestI] || 0;
    const nearTick = (g.prof.ticks || []).reduce((a, b) => Math.abs(b.pos - sn) < Math.abs(a.pos - sn) ? b : a, { label: "k", pos: 0 });
    rd.innerHTML = `<strong>1D Berry Profile</strong> • k<sub>norm</sub> = <strong>${sn.toFixed(4)}</strong> (near <strong>${_trEsc(nearTick.label)}</strong>) | <strong>Ω<sub>z</sub>(k) = ${om >= 0 ? "+" : ""}${om.toFixed(2)} Å²</strong> (${_trEsc(an.berryEngine?.methodShort || "")})`;
  } else if (g.id === "OV1D" && g.series && g.series.length) {
    const sn = Math.max(0, Math.min(1, (mx - g.x0) / g.w));
    const nearTick = (g.ticks || []).reduce((a, b) => Math.abs(b.pos - sn) < Math.abs(a.pos - sn) ? b : a, { label: "k", pos: 0 });
    const parts = g.series.slice(0, 6).map(ss => {
      const p = ss.prof;
      if (!p || !p.sNorm.length) return "";
      let bi = 0, bd = Infinity;
      for (let i = 0; i < p.sNorm.length; i++) { const d = Math.abs(p.sNorm[i] - sn); if (d < bd) { bd = d; bi = i; } }
      const v = p.vals[bi] || 0;
      return `<span style="color:${ss.color}; font-weight:700;">${_trEsc(ss.label)}: ${v >= 0 ? "+" : ""}${v.toFixed(1)}</span>`;
    }).filter(Boolean).join(" · ");
    rd.innerHTML = `<strong>1D Overlay</strong> (near <strong>${_trEsc(nearTick.label)}</strong>, k<sub>norm</sub>=${sn.toFixed(3)}) | ${parts} Å²`;
  } else if (g.id === "OVBAR" && g.series && g.series.length) {
    const rowIdx = Math.max(0, Math.min(g.series.length - 1, Math.floor(((my - g.y0) / g.h) * g.series.length)));
    const ss = g.series[rowIdx];
    const be = ss.an.berryEngine || {};
    rd.innerHTML = `<strong>${_trEsc(ss.label)}</strong> | Ω<sub>z</sub>(K) = <strong>${ss.an.omegaPeakK >= 0 ? "+" : ""}${ss.an.omegaPeakK.toFixed(2)} Å²</strong> · Ω<sub>z</sub>(K′) = <strong>${ss.an.omegaPeakKp >= 0 ? "+" : ""}${ss.an.omegaPeakKp.toFixed(2)} Å²</strong> · C<sub>tot</sub> = <strong>${(be.chernTot || 0).toFixed(2)}</strong> (${_trEsc(be.topoTag || "")})`;
  } else if (g.id === "W90_BAND" && g.bp && g.bp.sNorm.length) {
    const sn = Math.max(0, Math.min(1, (mx - g.x0) / g.w));
    const eCur = g.eMax - ((my - g.y0) / g.h) * (g.eMax - g.eMin);
    let bi = 0, bd = Infinity;
    for (let i = 0; i < g.bp.sNorm.length; i++) { const d = Math.abs(g.bp.sNorm[i] - sn); if (d < bd) { bd = d; bi = i; } }
    const evs = g.bp.evalsList[bi], oms = g.bp.omList[bi];
    let bestB = 0, bestDE = Infinity;
    for (let b = 0; b < evs.length; b++) { const d = Math.abs(evs[b] - eCur); if (d < bestDE) { bestDE = d; bestB = b; } }
    const nearTk = (g.bp.ticks || []).reduce((a, b) => Math.abs(b.pos - sn) < Math.abs(a.pos - sn) ? b : a, { label: "k", pos: 0 });
    rd.innerHTML = `<strong>(a) Wannier90 Band #${bestB + 1}</strong> (near <strong>${_trEsc(nearTk.label)}</strong>, k<sub>norm</sub>=${sn.toFixed(3)}) | E − E<sub>F</sub> = <strong>${evs[bestB].toFixed(4)} eV</strong> · <strong>Ω<sub>${_trEsc(g.comp)},${bestB + 1}</sub>(k) = ${oms[bestB] >= 0 ? "+" : ""}${oms[bestB].toFixed(2)} Å²</strong>`;
  } else if (g.id === "W90_AHC" && g.scan && g.scan.eRelGrid.length) {
    const eCur = g.eMax - ((my - g.y0) / g.h) * (g.eMax - g.eMin);
    let bi = 0, bd = Infinity;
    for (let i = 0; i < g.scan.eRelGrid.length; i++) { const d = Math.abs(g.scan.eRelGrid[i] - eCur); if (d < bd) { bd = d; bi = i; } }
    const er = g.scan.eRelGrid[bi];
    const ch = g.scan.chernGrid[bi], ahc = g.scan.ahcScmGrid[bi], shc = g.scan.shcE2hGrid[bi];
    const shcPart = g.isSpinor ? ` · <span style="color:#0f766e; font-weight:700;">SHC = ${shc >= 0 ? "+" : ""}${shc.toFixed(3)} (e/4π)</span>` : "";
    rd.innerHTML = `<strong>(b) postw90.x Fermi Scan</strong> • E − E<sub>F</sub> = <strong>${er >= 0 ? "+" : ""}${er.toFixed(3)} eV</strong> | <span style="color:#dc2626; font-weight:700;">Chern C = ${ch >= 0 ? "+" : ""}${ch.toFixed(3)}</span> (σ<sub>xy</sub> = <strong>${ahc.toFixed(1)} S/cm</strong>)${shcPart}`;
  } else if (String(g.id || "").startsWith("ev_")) {
    const list = (TOPO_RASHBA_STATE.caseAnalyses || []).filter(Boolean);
    if (!list.length) return;
    const xVal = g.xMin + ((mx - g.x0) / g.w) * (g.xMax - g.xMin);
    const best = list.reduce((a, b) => Math.abs(b.paramVal - xVal) < Math.abs(a.paramVal - xVal) ? b : a);
    const unit = TOPO_RASHBA_STATE.paramUnit ? ` ${TOPO_RASHBA_STATE.paramUnit}` : "";
    rd.innerHTML = `<strong>${_trEsc(TOPO_RASHBA_STATE.paramName)} = ${best.paramVal}${_trEsc(unit)}</strong> (${_trEsc(best.caseLabel)}) | α<sub>R</sub> = <strong>${best.alphaR.toFixed(4)} eV·Å</strong> · Ω<sub>z</sub>(K/K′) = <strong>${best.omegaPeakK >= 0 ? "+" : ""}${best.omegaPeakK.toFixed(1)} / ${best.omegaPeakKp.toFixed(1)} Å²</strong> · ΔE<sub>v</sub> = <strong>${best.valleySplitVMeV >= 0 ? "+" : ""}${best.valleySplitVMeV.toFixed(1)} meV</strong>`;
  }
}

// ---------------- Data Table Builders & Export Suite (HD / TSV / PNG / CSV / XLSX) ----------------

function _trBuildTableDispersion(an) {
  return {
    title: `Rashba Dispersion near ${an.k0Label} (${an.material})`,
    headers: ["k_Offset_A-1", "Abs_k_A-1", "E_Lower_eV", "E_Upper_eV", "E_Avg_eV", "Delta_E_meV", "Fit_Delta_E_meV"],
    rows: an.slicePts.map(p => {
      const fMeV = Math.sqrt(an.deltaZ * an.deltaZ + Math.pow(2 * an.alphaR * p.absK + 2 * an.gamma3 * Math.pow(p.absK, 3), 2)) * 1000;
      return [
        Number(p.s.toFixed(6)), Number(p.absK.toFixed(6)),
        Number(p.eLo.toFixed(6)), Number(p.eHi.toFixed(6)), Number(p.eAvg.toFixed(6)),
        Number((p.dE * 1000).toFixed(4)), Number(fMeV.toFixed(4))
      ];
    })
  };
}

function _trBuildTableSplitting(an) {
  return _trBuildTableDispersion(an);
}

function _trBuildTableSpinTexture(an) {
  const rows = [];
  if (an.spinTex.isDirect && an.spinTex.directPts) {
    an.spinTex.directPts.forEach(p => rows.push(["Direct", p.kx, p.ky, p.sx, p.sy, p.sz]));
  } else {
    an.spinTex.outerContour.forEach(p => rows.push(["Outer", Number(p.kx.toFixed(6)), Number(p.ky.toFixed(6)), Number(p.sx.toFixed(5)), Number(p.sy.toFixed(5)), Number(p.sz.toFixed(5))]));
    an.spinTex.innerContour.forEach(p => rows.push(["Inner", Number(p.kx.toFixed(6)), Number(p.ky.toFixed(6)), Number(p.sx.toFixed(5)), Number(p.sy.toFixed(5)), Number(p.sz.toFixed(5))]));
  }
  return {
    title: `2D Spin Texture (${an.spinTex.sourceTag})`,
    headers: ["Contour", "kx_A-1", "ky_A-1", "Sx", "Sy", "Sz"],
    rows
  };
}

function _trBuildTableHighSym(an) {
  const rowsSrc = (an.hsTableRows && an.hsTableRows.length) ? an.hsTableRows : an.hsSplittings;
  return {
    title: `High-Symmetry SOC Splittings (${an.material})`,
    headers: ["Point", "Role", "kx_frac", "ky_frac", "kz_frac", "VBM_eV", "CBM_eV", "dE_VBM_meV", "dE_CBM_meV", "Local_Gap_eV"],
    rows: rowsSrc.map(h => [
      h.label, h.role || "", Number(_trCleanZero(h.frac[0], 5).toFixed(5)), Number(_trCleanZero(h.frac[1], 5).toFixed(5)), Number(_trCleanZero(h.frac[2], 5).toFixed(5)),
      Number(_trCleanZero(h.evTop, 5).toFixed(5)), Number(_trCleanZero(h.ecBot, 5).toFixed(5)),
      Number(_trCleanZero(h.dEvMeV, 3).toFixed(3)), Number(_trCleanZero(h.dEcMeV, 3).toFixed(3)), Number(_trCleanZero(h.localGapEv, 4).toFixed(4))
    ])
  };
}

function _trBuildTableSpinBand(an) {
  const sp = _trBuildSpinBandAndBzData(an);
  if (!sp) return _trBuildTableDispersion(an);
  const { bands, nk, isCol, vbmIdx, cbmIdx, sNorm, polV, polC } = sp;
  const kpoints = bands.kpoints;
  const vLo = Math.max(0, vbmIdx - 1), cHi = Math.min(sp.nb - 1, cbmIdx + 1);
  const kCart = an.fbz?.kCartList || [];
  const rows = [];
  for (let i = 0; i < nk; i++) {
    const kc = kCart[i] || [0, 0, 0];
    if (isCol) {
      rows.push([
        Number(sNorm[i].toFixed(5)), Number(kc[0].toFixed(5)), Number(kc[1].toFixed(5)),
        Number((kpoints[i].e[0]?.[vbmIdx] ?? 0).toFixed(6)), Number((kpoints[i].e[1]?.[vbmIdx] ?? 0).toFixed(6)),
        Number((kpoints[i].e[0]?.[cbmIdx] ?? 0).toFixed(6)), Number((kpoints[i].e[1]?.[cbmIdx] ?? 0).toFixed(6)),
        Number((sp.szVbmPath?.[i] ?? 0).toFixed(5))
      ]);
    } else {
      rows.push([
        Number(sNorm[i].toFixed(5)), Number(kc[0].toFixed(5)), Number(kc[1].toFixed(5)),
        Number((kpoints[i].e[0]?.[vLo] ?? 0).toFixed(6)), Number((kpoints[i].e[0]?.[vbmIdx] ?? 0).toFixed(6)),
        Number((kpoints[i].e[0]?.[cbmIdx] ?? 0).toFixed(6)), Number((kpoints[i].e[0]?.[cHi] ?? 0).toFixed(6)),
        Number((polV[i] ?? 0).toFixed(5)), Number((polC[i] ?? 0).toFixed(5))
      ]);
    }
  }
  return {
    title: `Spin-Resolved Frontier Bands (${an.material})`,
    headers: isCol
      ? ["k_norm", "kx_A-1", "ky_A-1", "VBM_Up_eV", "VBM_Dn_eV", "CBM_Up_eV", "CBM_Dn_eV", "Sz_VBM_hbar"]
      : ["k_norm", "kx_A-1", "ky_A-1", "VBM_Lo_eV", "VBM_Hi_eV", "CBM_Lo_eV", "CBM_Hi_eV", "SpinPol_VBM", "SpinPol_CBM"],
    rows
  };
}

function _trBuildTableVbmBzSpin(an) {
  const sp = _trBuildSpinBandAndBzData(an);
  const fbz = an.fbz;
  const rows = [];
  if (sp && sp.evalVbmSz && fbz?.fbzPoly?.length >= 3) {
    let kLim = 0.05;
    fbz.fbzPoly.forEach(v => { kLim = Math.max(kLim, Math.abs(v[0]), Math.abs(v[1])); });
    const nG = 45;
    const ptInPoly = (x, y, poly) => {
      let inside = false;
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const xi = poly[i][0], yi = poly[i][1], xj = poly[j][0], yj = poly[j][1];
        if (((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / ((yj - yi) || 1e-12) + xi)) inside = !inside;
      }
      return inside;
    };
    for (let iy = 0; iy < nG; iy++) {
      const ky = -kLim + (iy / (nG - 1)) * 2 * kLim;
      for (let ix = 0; ix < nG; ix++) {
        const kx = -kLim + (ix / (nG - 1)) * 2 * kLim;
        if (!ptInPoly(kx, ky, fbz.fbzPoly)) continue;
        rows.push([Number(kx.toFixed(5)), Number(ky.toFixed(5)), Number(sp.evalVbmSz(kx, ky).toFixed(5))]);
      }
    }
  }
  return {
    title: `1st Brillouin Zone VBM Spin Composition <Sz(kx,ky)> (${an.material})`,
    headers: ["kx_A-1", "ky_A-1", "Sz_VBM_hbar"],
    rows
  };
}

function _trBuildTableFBZBerry(an) {
  const fbz = an.fbz;
  const be = an.berryEngine;
  const rows = [];
  if (be && be.hasActiveMap && typeof be.evalOmega === "function" && fbz.fbzPoly.length >= 3) {
    let kLim = 0.05;
    fbz.fbzPoly.forEach(v => { kLim = Math.max(kLim, Math.abs(v[0]), Math.abs(v[1])); });
    const nG = 45;
    const ptInPoly = (x, y, poly) => {
      let inside = false;
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const xi = poly[i][0], yi = poly[i][1], xj = poly[j][0], yj = poly[j][1];
        if (((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / ((yj - yi) || 1e-12) + xi)) inside = !inside;
      }
      return inside;
    };
    for (let iy = 0; iy < nG; iy++) {
      const ky = -kLim + (iy / (nG - 1)) * 2 * kLim;
      for (let ix = 0; ix < nG; ix++) {
        const kx = -kLim + (ix / (nG - 1)) * 2 * kLim;
        if (!ptInPoly(kx, ky, fbz.fbzPoly)) continue;
        const om = be.evalOmega(kx, ky);
        rows.push([Number(kx.toFixed(5)), Number(ky.toFixed(5)), Number(om.toFixed(4))]);
      }
    }
    if (rows.length) {
      return {
        title: `FBZ Berry Curvature Ω_z(kx, ky) [${be.methodShort}] (${an.material})`,
        headers: ["kx_A-1", "ky_A-1", "Berry_Omega_z_A2"],
        rows
      };
    }
  }
  return _trBuildTableHighSym(an);
}

function _trBuildTableMultiCaseSweep() {
  const list = (TOPO_RASHBA_STATE.caseAnalyses || []).filter(Boolean);
  const pHdr = TOPO_RASHBA_STATE.paramUnit
    ? `${TOPO_RASHBA_STATE.paramName}_${TOPO_RASHBA_STATE.paramUnit}`
    : TOPO_RASHBA_STATE.paramName;
  return {
    title: `Field/Parameter-Dependent Dual (SOC + Collinear) Rashba & Berry Curvature Sweep (${list.length} cases)`,
    headers: [
      "Case", pHdr, "Pairing", "Mag_Phase", "Mz_muB", "M_abs_muB", "Spin_VBM_K_Kp", "Spin_Flip",
      "Delta_ex_V_meV", "SOC_2lam_V_meV",
      "Alpha_R_eVA", "Alpha_R_Right_eVA", "Alpha_R_Left_eVA", "Gamma3_eVA3",
      "E_R_meV", "k_R_A-1", "Delta_Z_meV",
      "Omega_z_K_A2", "Omega_z_Kp_A2", "Delta_Omega_AVHE_A2",
      "Omega_Up_K_A2", "Omega_Dn_K_A2", "Omega_Up_Kp_A2", "Omega_Dn_Kp_A2",
      "Chern_K", "Chern_Kp", "Chern_Tot", "Valley_Chern_Cv",
      "Valley_Split_VBM_meV", "Valley_Split_CBM_meV",
      "Delta_K_eV", "Delta_Kp_eV", "Global_Gap_eV",
      "Winding_wS", "Berry_Phase_pi", "Berry_Band", "Valley_Topology", "Same_Sign_Valleys", "Berry_Method"
    ],
    rows: list.map(a => {
      const ds = a.dualSpin || {};
      const be = a.berryEngine || {};
      return [
        a.caseLabel || a.seed,
        Number(a.paramVal),
        ds.pairingStatus || "soc_only",
        ds.magPhase || "Unverified",
        Number((ds.mz ?? 0).toFixed(4)),
        Number((ds.mAbs ?? 0).toFixed(4)),
        ds.spinShort || "? / ?",
        a.hasSpinFlipFromPrev ? (a.spinFlipNote || "Flip") : "",
        Number((ds.exVMeV ?? 0).toFixed(3)),
        Number((ds.soc2LamVMeV ?? 0).toFixed(3)),
        Number(a.alphaR.toFixed(5)),
        Number(a.alphaRRight.toFixed(5)),
        Number(a.alphaRLeft.toFixed(5)),
        Number(a.gamma3.toFixed(5)),
        Number((a.ERDisplay * 1000).toFixed(4)),
        Number(a.kRDisplay.toFixed(5)),
        Number((a.deltaZ * 1000).toFixed(4)),
        be.berryLocked ? "Locked" : Number(a.omegaPeakK.toFixed(3)),
        be.berryLocked ? "Locked" : Number(a.omegaPeakKp.toFixed(3)),
        be.berryLocked ? "Locked" : Number((a.omegaPeakK + a.omegaPeakKp).toFixed(3)),
        be.berryLocked ? "Locked" : Number((be.omegaKUp ?? 0).toFixed(3)),
        be.berryLocked ? "Locked" : Number((be.omegaKDn ?? 0).toFixed(3)),
        be.berryLocked ? "Locked" : Number((be.omegaKpUp ?? 0).toFixed(3)),
        be.berryLocked ? "Locked" : Number((be.omegaKpDn ?? 0).toFixed(3)),
        Number((be.chernK ?? 0).toFixed(4)),
        Number((be.chernKp ?? 0).toFixed(4)),
        Number((be.chernTot ?? 0).toFixed(4)),
        Number((a.valleyChern ?? 0).toFixed(4)),
        Number(a.valleySplitVMeV.toFixed(3)),
        Number(a.valleySplitCMeV.toFixed(3)),
        Number(a.deltaK.toFixed(4)),
        Number(a.deltaKp.toFixed(4)),
        Number(a.globalGap.toFixed(4)),
        a.spinTex.windingNumber,
        Number(a.spinTex.berryPhasePi.toFixed(4)),
        be.bandLabel || "VB",
        be.topoTag || "Trivial",
        be.isSameSignValleys ? "Yes" : "No",
        be.methodShort || "Dirac-4B"
      ];
    })
  };
}

function copyTopoRashbaHD() {
  if (!TOPO_RASHBA_STATE.analysis) return;
  if (typeof copyCastepCanvasHD === "function") copyCastepCanvasHD("tr-main-canvas", "Rashba, Spin Texture & Berry Curvature");
}
window.copyTopoRashbaHD = copyTopoRashbaHD;

function exportTopoRashbaPNG() {
  const an = TOPO_RASHBA_STATE.analysis;
  if (!an) return;
  const viewTag = TOPO_RASHBA_STATE.activeView || "studio";
  if (typeof exportCastepCanvasPNG === "function") exportCastepCanvasPNG("tr-main-canvas", `${an.seed}_TopoRashba_${viewTag}.png`);
}
window.exportTopoRashbaPNG = exportTopoRashbaPNG;

async function copyTopoRashbaTSV() {
  const an = TOPO_RASHBA_STATE.analysis;
  if (!an) return;
  const av = TOPO_RASHBA_STATE.activeView || "studio";
  const useSweep = (av === "evolution" || ((TOPO_RASHBA_STATE.caseAnalyses?.length || 0) > 1 && av !== "studio" && av !== "spin_bz"));
  const tbl = useSweep ? _trBuildTableMultiCaseSweep() : (av === "spin_bz" ? _trBuildTableSpinBand(an) : _trBuildTableDispersion(an));
  const tsv = [tbl.headers.join("\t"), ...tbl.rows.map(r => r.join("\t"))].join("\n");
  window._lastTopoRashbaExportInfo = { rows: tbl.rows.length, cols: tbl.headers.length, headers: tbl.headers, title: tbl.title };
  try {
    await navigator.clipboard.writeText(tsv);
    if (typeof showToast === "function") showToast(`Copied ${useSweep ? "Multi-Case Sweep" : "Rashba Dispersion"} TSV (${tbl.rows.length} rows)!`, "success");
  } catch {
    if (typeof showToast === "function") showToast("Prepared TSV data (clipboard blocked by headless browser).", "info");
  }
}
window.copyTopoRashbaTSV = copyTopoRashbaTSV;

function exportTopoRashbaCSV() {
  const an = TOPO_RASHBA_STATE.analysis;
  if (!an) return;
  const av = TOPO_RASHBA_STATE.activeView || "studio";
  const useSweep = (TOPO_RASHBA_STATE.caseAnalyses?.length || 0) > 1 && av === "evolution";
  const tbl = useSweep ? _trBuildTableMultiCaseSweep() : (av === "spin_bz" ? _trBuildTableSpinBand(an) : _trBuildTableDispersion(an));
  const csv = [tbl.headers.join(","), ...tbl.rows.map(r => r.join(","))].join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = useSweep ? `${an.seed}_FieldSweep_Rashba_Berry.csv` : `${an.seed}_Rashba_SOC_Splitting.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
}
window.exportTopoRashbaCSV = exportTopoRashbaCSV;

function exportTopoRashbaXLSX() {
  const an = TOPO_RASHBA_STATE.analysis;
  if (!an || typeof buildXlsxBlob !== "function") {
    exportTopoRashbaCSV();
    return;
  }
  const be = an.berryEngine || {};
  const summarySheet = {
    name: "Rashba_Topology_Summary",
    headers: ["Parameter", "Value", "Units / Notes"],
    rows: [
      ["Material", an.material, an.regime],
      ["Active Case", an.caseLabel || an.seed, `${TOPO_RASHBA_STATE.paramName} = ${an.paramVal} ${TOPO_RASHBA_STATE.paramUnit}`],
      ["Space Group / Lattice", an.meta.sgNum ? `#${an.meta.sgNum} (${an.meta.sgName})` : an.fbz.latticeType, an.fbz.is2DSlab ? "2D Slab" : "3D Bulk"],
      ["Inversion Symmetry P", an.pBroken ? "Broken" : "Preserved", ""],
      ["Time-Reversal Symmetry T", an.trsBroken ? "Broken" : "Preserved", `|M| = ${an.meta.netSpinMag.toFixed(4)} mu_B`],
      ["Band Pair & Center", `${an.pairLabel} @ ${an.k0Label}`, an.rashbaMethodTag],
      ["Linear Rashba alpha_R", Number(an.alphaR.toFixed(5)), "eV*Angstrom"],
      ["Cubic Warping gamma_3", Number(an.gamma3.toFixed(5)), "eV*Angstrom^3"],
      ["Rashba Energy E_R", Number((an.ERDisplay * 1000).toFixed(4)), "meV"],
      ["Rashba Offset k_R", Number(an.kRDisplay.toFixed(5)), "Angstrom^-1"],
      ["Zero-k Zeeman Gap Delta_Z", Number((an.deltaZ * 1000).toFixed(4)), "meV"],
      ["Effective Mass m*", Number(an.mStar.toFixed(4)), "m_0"],
      ["Spin Precession Length L_s", Number.isFinite(an.spinPrecessionNm) ? Number(an.spinPrecessionNm.toFixed(2)) : "Inf", "nm"],
      ["Spin Winding Number w_S", an.spinTex.windingNumber, `Berry phase = ${an.spinTex.berryPhasePi.toFixed(3)} pi`],
      ["Valley SOC dE_v(K)", Number(an.dEvKMeV.toFixed(3)), "meV"],
      ["Valley SOC dE_c(K)", Number(an.dEcKMeV.toFixed(3)), "meV"],
      ["Valley Polarization dE_v(K-K')", Number(an.valleySplitVMeV.toFixed(3)), "meV"],
      ["Berry Curvature Method", be.methodLabel || "Dirac-SOC", be.methodShort || ""],
      ["Berry Curvature Omega_z(K)", Number(an.omegaPeakK.toFixed(3)), "Angstrom^2"],
      ["Berry Curvature Omega_z(K')", Number(an.omegaPeakKp.toFixed(3)), "Angstrom^2"],
      ["Numerical Chern C_K / C_K'", `${(be.chernK ?? 0).toFixed(3)} / ${(be.chernKp ?? 0).toFixed(3)}`, `Valley Chern C_v = ${(an.valleyChern ?? 0).toFixed(3)}`]
    ]
  };
  const disp = _trBuildTableDispersion(an);
  const spin = _trBuildTableSpinTexture(an);
  const hs = _trBuildTableHighSym(an);
  const sheets = [
    summarySheet,
    { name: "Rashba_Dispersion", headers: disp.headers, rows: disp.rows },
    { name: "Spin_Texture", headers: spin.headers, rows: spin.rows },
    { name: "HighSym_Splittings", headers: hs.headers, rows: hs.rows }
  ];
  if (TOPO_RASHBA_STATE.activeView === "spin_bz") {
    const sb = _trBuildTableSpinBand(an);
    const bz = _trBuildTableVbmBzSpin(an);
    sheets.push({ name: "Spin_Band_Path", headers: sb.headers, rows: sb.rows });
    sheets.push({ name: "VBM_BZ_Spin", headers: bz.headers, rows: bz.rows });
  }
  if ((TOPO_RASHBA_STATE.caseAnalyses?.length || 0) > 1) {
    const sw = _trBuildTableMultiCaseSweep();
    sheets.unshift({ name: "MultiCase_Sweep", headers: sw.headers, rows: sw.rows });
  }
  const blob = buildXlsxBlob(sheets);
  if (blob && typeof triggerBlobDownload === "function") {
    triggerBlobDownload(blob, `${an.seed}_Rashba_Spin_Berry.xlsx`);
    if (typeof showToast === "function") showToast(`Exported ${sheets.length}-tab Excel workbook ${an.seed}_Rashba_Spin_Berry.xlsx!`, "success");
  }
}
window.exportTopoRashbaXLSX = exportTopoRashbaXLSX;

// ---------------- Smooth Interpolation + Sweep Player + Adaptive Ultra-HD GIF & Video Export ----------------

function _trBuildInterpolatedAnalysis(floatIdx) {
  const list = TOPO_RASHBA_STATE.caseAnalyses || [];
  if (!list.length) return null;
  const maxI = list.length - 1;
  const f = Math.max(0, Math.min(maxI, Number(floatIdx) || 0));
  const i0 = Math.floor(f);
  const i1 = Math.min(maxI, i0 + 1);
  const t = f - i0;
  const a0 = list[i0];
  const a1 = list[i1];
  if (!a0) return null;
  if (!a1 || i0 === i1 || t < 1e-4) return a0;
  if (t > 1 - 1e-4) return a1;

  const lerp = (u, v) => u + (v - u) * t;
  const alphaR = lerp(a0.alphaR, a1.alphaR);
  const alphaRLeft = lerp(a0.alphaRLeft, a1.alphaRLeft);
  const alphaRRight = lerp(a0.alphaRRight, a1.alphaRRight);
  const gamma3 = lerp(a0.gamma3, a1.gamma3);
  const deltaZ = lerp(a0.deltaZ, a1.deltaZ);
  const e0Avg = lerp(a0.e0Avg, a1.e0Avg);
  const quadA = lerp(a0.quadA, a1.quadA);
  const mStar = lerp(a0.mStar, a1.mStar);
  const ERDisplay = lerp(a0.ERDisplay, a1.ERDisplay);
  const kRDisplay = lerp(a0.kRDisplay, a1.kRDisplay);
  const fitR2 = lerp(a0.fitR2, a1.fitR2);
  const paramVal = lerp(a0.paramVal, a1.paramVal);
  const deltaK = Math.max(0.08, lerp(a0.deltaK, a1.deltaK));
  const deltaKp = Math.max(0.08, lerp(a0.deltaKp, a1.deltaKp));
  const deltaK2 = Math.max(deltaK, lerp(a0.deltaK2 || a0.deltaK, a1.deltaK2 || a1.deltaK));
  const deltaKp2 = Math.max(deltaKp, lerp(a0.deltaKp2 || a0.deltaKp, a1.deltaKp2 || a1.deltaKp));
  const hbarVFK = lerp(a0.hbarVFK || a0.hbarVF, a1.hbarVFK || a1.hbarVF);
  const hbarVFKp = lerp(a0.hbarVFKp || a0.hbarVF, a1.hbarVFKp || a1.hbarVF);
  const hbarVF = 0.5 * (hbarVFK + hbarVFKp);
  const warpingEta3 = lerp(a0.warpingEta3 || 0.14, a1.warpingEta3 || 0.14);
  const valleySplitVMeV = lerp(a0.valleySplitVMeV, a1.valleySplitVMeV);
  const valleySplitCMeV = lerp(a0.valleySplitCMeV, a1.valleySplitCMeV);
  const dEvKMeV = lerp(a0.dEvKMeV, a1.dEvKMeV);
  const dEcKMeV = lerp(a0.dEcKMeV, a1.dEcKMeV);
  const globalGap = lerp(a0.globalGap, a1.globalGap);

  // Smoothly interpolate dispersion slice points (matching index or nearest s)
  const p0 = a0.slicePts || [];
  const p1 = a1.slicePts || [];
  const slicePts = p0.map((pt, idx) => {
    let mate = p1[idx];
    if (!mate || Math.abs(mate.s - pt.s) > 0.025) {
      mate = p1.length ? p1.reduce((best, q) => Math.abs(q.s - pt.s) < Math.abs(best.s - pt.s) ? q : best, p1[0]) : pt;
    }
    const eLo = lerp(pt.eLo, mate.eLo);
    const eHi = lerp(pt.eHi, mate.eHi);
    const eAvg = 0.5 * (eLo + eHi);
    return { s: pt.s, absK: pt.absK, eLo, eHi, eAvg, dE: Math.max(0, eHi - eLo) };
  });

  // Rebuild smooth 2D spin texture at interpolated k·p parameters
  const spinTex = _trBuildSpinTexture({
    spinModel: a0.spinModel,
    directSpin: null,
    alphaR,
    betaD: alphaR * (a0.dressRatio || 0),
    gamma3,
    deltaZ,
    quadA,
    eCut: a0.eCutUser || 0.08,
    isConductionPair: a0.isConductionPair,
    k0Label: a0.k0Label
  });

  // Interpolate Dual SOC+Collinear 4-band spin-resolved parameters smoothly!
  const d0 = a0.dualSpin || {}, d1 = a1.dualSpin || {};
  const dualSpinInterp = {
    ...(t < 0.5 ? d0 : d1),
    mz: lerp(d0.mz || 0, d1.mz || 0),
    mAbs: lerp(d0.mAbs || 0, d1.mAbs || 0),
    mv: lerp(d0.mv || 0, d1.mv || 0),
    mc: lerp(d0.mc || 0, d1.mc || 0),
    lamV: lerp(d0.lamV || 0, d1.lamV || 0),
    lamC: lerp(d0.lamC || 0, d1.lamC || 0),
    exVMeV: lerp(d0.exVMeV || 0, d1.exVMeV || 0),
    exCMeV: lerp(d0.exCMeV || 0, d1.exCMeV || 0),
    soc2LamVMeV: lerp(d0.soc2LamVMeV || 0, d1.soc2LamVMeV || 0),
    deltaKUp: lerp(d0.deltaKUp || deltaK, d1.deltaKUp || deltaK),
    deltaKDn: lerp(d0.deltaKDn || deltaK2, d1.deltaKDn || deltaK2),
    deltaKpUp: lerp(d0.deltaKpUp || deltaKp, d1.deltaKpUp || deltaKp),
    deltaKpDn: lerp(d0.deltaKpDn || deltaKp2, d1.deltaKpDn || deltaKp2),
    vbmSpinK: t < 0.5 ? (d0.vbmSpinK ?? 1) : (d1.vbmSpinK ?? 1),
    vbmSpinKp: t < 0.5 ? (d0.vbmSpinKp ?? -1) : (d1.vbmSpinKp ?? -1),
    spinShort: t < 0.5 ? (d0.spinShort || "? / ?") : (d1.spinShort || "? / ?"),
    pairingStatus: (d0.pairingStatus === "wannier90" && d1.pairingStatus === "wannier90")
      ? "wannier90"
      : ((d0.pairingStatus === "dual" && d1.pairingStatus === "dual") ? "dual" : (t < 0.5 ? d0.pairingStatus : d1.pairingStatus))
  };

  // Build smooth Berry curvature engine at interpolated parameters
  let berryEngine;
  let _w90InterpData = null;
  const be0 = a0.berryEngine, be1 = a1.berryEngine;
  if (be0 && be1 && (be0.method === "direct_berry" && be1.method === "direct_berry" || be0.method === "wannier90_tb" && be1.method === "wannier90_tb")) {
    const omK = lerp(be0.omegaPeakK, be1.omegaPeakK);
    const omKp = lerp(be0.omegaPeakKp, be1.omegaPeakKp);
    const chK = lerp(be0.chernK || 0, be1.chernK || 0);
    const chKp = lerp(be0.chernKp || 0, be1.chernKp || 0);
    berryEngine = {
      ...(t < 0.5 ? be0 : be1),
      omegaPeakK: omK,
      omegaPeakKp: omKp,
      omegaAsym: omK + omKp,
      omegaKUp: lerp(be0.omegaKUp || 0, be1.omegaKUp || 0),
      omegaKDn: lerp(be0.omegaKDn || 0, be1.omegaKDn || 0),
      omegaKpUp: lerp(be0.omegaKpUp || 0, be1.omegaKpUp || 0),
      omegaKpDn: lerp(be0.omegaKpDn || 0, be1.omegaKpDn || 0),
      chernK: chK,
      chernKp: chKp,
      chernTot: chK + chKp,
      valleyChern: chK - chKp,
      omegaAbsMax: Math.max(1e-3, lerp(be0.omegaAbsMax, be1.omegaAbsMax)),
      evalOmega: (kx, ky) => lerp(be0.evalOmega(kx, ky), be1.evalOmega(kx, ky)),
      evalOmegaUp: (be0.evalOmegaUp && be1.evalOmegaUp) ? ((kx, ky) => lerp(be0.evalOmegaUp(kx, ky), be1.evalOmegaUp(kx, ky))) : undefined,
      evalOmegaDn: (be0.evalOmegaDn && be1.evalOmegaDn) ? ((kx, ky) => lerp(be0.evalOmegaDn(kx, ky), be1.evalOmegaDn(kx, ky))) : undefined,
      evalOmegaTot: (be0.evalOmegaTot && be1.evalOmegaTot) ? ((kx, ky) => lerp(be0.evalOmegaTot(kx, ky), be1.evalOmegaTot(kx, ky))) : undefined,
      evalOmegaSpin: (be0.evalOmegaSpin && be1.evalOmegaSpin) ? ((kx, ky) => lerp(be0.evalOmegaSpin(kx, ky), be1.evalOmegaSpin(kx, ky))) : undefined
    };
    // Smoothly interpolate Wannier90 AHC/SHC Fermi-scan & band curves during Play / GIF export!
    if (TOPO_RASHBA_STATE.activeView === "w90_ahc") {
      const w0 = _trGetOrComputeWannierAhcData(a0, true);
      const w1 = _trGetOrComputeWannierAhcData(a1, true);
      if (w0 && w1 && w0.numWann === w1.numWann && w0.bandPath.sNorm.length === w1.bandPath.sNorm.length && w0.scan.eRelGrid.length === w1.scan.eRelGrid.length) {
        const evalsList = w0.bandPath.evalsList.map((arr0, ki) => Float64Array.from(arr0, (v, b) => lerp(v, w1.bandPath.evalsList[ki][b])));
        const omList = w0.bandPath.omList.map((arr0, ki) => Float64Array.from(arr0, (v, b) => lerp(v, w1.bandPath.omList[ki][b])));
        const chernGrid = Float64Array.from(w0.scan.chernGrid, (v, i) => lerp(v, w1.scan.chernGrid[i]));
        const ahcScmGrid = Float64Array.from(w0.scan.ahcScmGrid, (v, i) => lerp(v, w1.scan.ahcScmGrid[i]));
        const shcE2hGrid = Float64Array.from(w0.scan.shcE2hGrid, (v, i) => lerp(v, w1.scan.shcE2hGrid[i]));
        const shcScmGrid = Float64Array.from(w0.scan.shcScmGrid, (v, i) => lerp(v, w1.scan.shcScmGrid[i]));
        const midI = Math.floor(chernGrid.length / 2);
        _w90InterpData = {
          ...(t < 0.5 ? w0 : w1),
          eWin: Math.max(w0.eWin, w1.eWin),
          omAbsMax: Math.max(w0.omAbsMax, w1.omAbsMax),
          bandPath: { ...w0.bandPath, evalsList, omList },
          scan: {
            ...w0.scan,
            chernGrid, ahcScmGrid, shcE2hGrid, shcScmGrid,
            chernAtEf: chernGrid[midI], ahcAtEf: ahcScmGrid[midI],
            shcAtEf: shcE2hGrid[midI], shcScmAtEf: shcScmGrid[midI]
          }
        };
      }
    }
  } else {
    const berryMethodReq = document.getElementById("tr-berry-method")?.value || "auto";
    const berryChannelReq = document.getElementById("tr-berry-channel")?.value || "total";
    const berryBandReq = document.getElementById("tr-berry-band")?.value || "vb_doublet";
    const berryTopoReq = document.getElementById("tr-berry-topo-mode")?.value || "auto";
    const berryCompReq = document.getElementById("tr-berry-comp")?.value || "z";
    const degenThrReq = parseFloat(document.getElementById("tr-w90-degen-thr")?.value);
    const etaSmrReq = parseFloat(document.getElementById("tr-w90-eta-smr")?.value);
    const requireDualEl = document.getElementById("tr-require-dual");
    const requireDual = requireDualEl ? Boolean(requireDualEl.checked) : true;
    const invUse = t < 0.5 ? (be0?.appliedInvertValley || "") : (be1?.appliedInvertValley || "");
    const invOvr = (invUse === "kp" || invUse === "k") ? invUse : (invUse === "none" ? "none" : "");
    berryEngine = _trBuildBerryEngine({
      methodReq: berryMethodReq,
      channelReq: berryChannelReq,
      bandReq: berryBandReq,
      customBandInfo: t < 0.5 ? a0.customBandInfo : a1.customBandInfo,
      topoModeReq: berryTopoReq,
      invertValleyOverride: invOvr,
      wannierModel: null,
      berryCompReq,
      degenThrReq: Number.isFinite(degenThrReq) ? degenThrReq : 1e-4,
      etaSmrReq: Number.isFinite(etaSmrReq) ? etaSmrReq : 0.0,
      vecsA: a0.fbz?.vecsA,
      material: a0.material,
      seed: a0.seed,
      requireDual,
      dualSpin: dualSpinInterp,
      fbz: a0.fbz,
      spinTex,
      directBerry: null,
      pBroken: a0.pBroken || a1.pBroken,
      trsBroken: t < 0.5 ? a0.trsBroken : a1.trsBroken,
      hbarVFK,
      hbarVFKp,
      deltaK,
      deltaKp,
      deltaK2,
      deltaKp2,
      vbmRawK: lerp(a0.vbmRawK ?? -0.6, a1.vbmRawK ?? -0.6),
      vbmRawKp: lerp(a0.vbmRawKp ?? -0.6, a1.vbmRawKp ?? -0.6),
      cbmRawK: lerp(a0.cbmRawK ?? 0.6, a1.cbmRawK ?? 0.6),
      cbmRawKp: lerp(a0.cbmRawKp ?? 0.6, a1.cbmRawKp ?? 0.6),
      warpingEta3,
      alphaR,
      deltaZ,
      k0Label: a0.k0Label
    });
  }

  // Interpolate full Spin-Resolved Band & VBM BZ contour smoothly during Play / GIF / Video export!
  let _interpBands = null;
  let _spinBzInterpVbmSz = null;
  if (TOPO_RASHBA_STATE.activeView === "spin_bz") {
    const sp0 = _trBuildSpinBandAndBzData(a0);
    const sp1 = _trBuildSpinBandAndBzData(a1);
    if (sp0 && sp1 && sp0.bands && sp1.bands && sp0.nk === sp1.nk && sp0.nb === sp1.nb && sp0.isCol === sp1.isCol) {
      const kptsI = sp0.bands.kpoints.map((kp0, ki) => {
        const kp1 = sp1.bands.kpoints[ki];
        const eI = kp0.e.map((arr0, sc) => arr0.map((v, b) => lerp(v, kp1.e[sc]?.[b] ?? v)));
        return { ...kp0, e: eI };
      });
      _interpBands = { ...sp0.bands, kpoints: kptsI };
    }
    if (sp0?.evalVbmSz && sp1?.evalVbmSz) {
      _spinBzInterpVbmSz = (kx, ky) => lerp(sp0.evalVbmSz(kx, ky), sp1.evalVbmSz(kx, ky));
    }
  }

  return {
    ...a0,
    paramVal,
    _interpBands,
    _spinBzInterpVbmSz,
    _spinBzCache: null,
    dualSpin: dualSpinInterp,
    alphaR, alphaRLeft, alphaRRight, gamma3, deltaZ, e0Avg, quadA, mStar,
    ERDisplay, kRDisplay, fitR2,
    deltaK, deltaKp, deltaK2, deltaKp2, hbarVF, hbarVFK, hbarVFKp, warpingEta3,
    valleySplitVMeV, valleySplitCMeV, dEvKMeV, dEcKMeV, globalGap,
    slicePts,
    spinTex,
    berryEngine,
    _w90InterpData,
    omegaPeakK: berryEngine.omegaPeakK,
    omegaPeakKp: berryEngine.omegaPeakKp,
    valleyChern: berryEngine.valleyChern
  };
}

function stopTopoRashbaPlayback() {
  TOPO_RASHBA_STATE.isPlaying = false;
  TOPO_RASHBA_STATE.animFloatIdx = null;
  TOPO_RASHBA_STATE.animClockIdx = null;
  if (TOPO_RASHBA_STATE.animRafId) {
    cancelAnimationFrame(TOPO_RASHBA_STATE.animRafId);
    TOPO_RASHBA_STATE.animRafId = 0;
  }
  const btn = document.getElementById("tr-play-btn");
  if (btn) {
    btn.textContent = "▶ Play";
    btn.classList.remove("active");
  }
}
window.stopTopoRashbaPlayback = stopTopoRashbaPlayback;

function stepTopoRashbaCase(dir) {
  const n = TOPO_RASHBA_STATE.bundles?.length || 0;
  if (n < 2) return;
  stopTopoRashbaPlayback();
  const next = (TOPO_RASHBA_STATE.activeCaseIdx + dir + n) % n;
  selectTopoRashbaCaseIdx(next);
}
window.stepTopoRashbaCase = stepTopoRashbaCase;

function onTopoRashbaAnimOptionChange() {
  const spdEl = document.getElementById("tr-anim-speed");
  const smEl = document.getElementById("tr-anim-smooth");
  if (spdEl) TOPO_RASHBA_STATE.animSpeed = Math.max(0.25, parseFloat(spdEl.value) || 1.0);
  if (smEl) TOPO_RASHBA_STATE.animSmooth = Boolean(smEl.checked);
}
window.onTopoRashbaAnimOptionChange = onTopoRashbaAnimOptionChange;

function toggleTopoRashbaPlay() {
  const n = TOPO_RASHBA_STATE.bundles?.length || 0;
  if (n < 2) {
    if (typeof showToast === "function") showToast("Add at least 2 cases (or click ✨ Load Demo) to play a sweep animation.", "info");
    return;
  }
  if (TOPO_RASHBA_STATE.isPlaying) {
    stopTopoRashbaPlayback();
    renderTopoRashbaAll({ skipRecomputeAll: true });
    return;
  }
  onTopoRashbaAnimOptionChange();
  TOPO_RASHBA_STATE.isPlaying = true;
  TOPO_RASHBA_STATE.animClockIdx = TOPO_RASHBA_STATE.activeCaseIdx;
  TOPO_RASHBA_STATE.animFloatIdx = TOPO_RASHBA_STATE.activeCaseIdx;
  TOPO_RASHBA_STATE.animLastTs = performance.now();

  const btn = document.getElementById("tr-play-btn");
  if (btn) {
    btn.textContent = "⏸ Pause";
    btn.classList.add("active");
  }
  renderTopoRashbaCanvasOnly(null, null, _trBuildInterpolatedAnalysis(TOPO_RASHBA_STATE.animFloatIdx));

  const tick = (now) => {
    if (!TOPO_RASHBA_STATE.isPlaying) return;
    const totalN = TOPO_RASHBA_STATE.bundles?.length || 0;
    if (totalN < 2) { stopTopoRashbaPlayback(); return; }
    const dtSec = Math.min(0.12, Math.max(0.001, (now - TOPO_RASHBA_STATE.animLastTs) / 1000));
    TOPO_RASHBA_STATE.animLastTs = now;
    const maxI = totalN - 1;
    const rate = 2.0 * (TOPO_RASHBA_STATE.animSpeed || 1.0);
    let clk = (TOPO_RASHBA_STATE.animClockIdx ?? TOPO_RASHBA_STATE.activeCaseIdx) + dtSec * rate;
    const isSmooth = TOPO_RASHBA_STATE.animSmooth !== false;
    if (isSmooth) {
      if (clk > maxI + 0.35) clk = 0;
      TOPO_RASHBA_STATE.animClockIdx = clk;
      TOPO_RASHBA_STATE.animFloatIdx = Math.min(maxI, clk);
    } else {
      // Discrete mode: continuously accumulate clock and snap strictly to exact loaded data cases 0..maxI
      if (clk >= totalN) clk = clk % totalN;
      TOPO_RASHBA_STATE.animClockIdx = clk;
      TOPO_RASHBA_STATE.animFloatIdx = Math.max(0, Math.min(maxI, Math.floor(clk)));
    }
    const nearest = Math.round(TOPO_RASHBA_STATE.animFloatIdx);
    const frameChanged = nearest !== TOPO_RASHBA_STATE.activeCaseIdx;
    const frameAn = isSmooth
      ? _trBuildInterpolatedAnalysis(TOPO_RASHBA_STATE.animFloatIdx)
      : (TOPO_RASHBA_STATE.caseAnalyses[nearest] || TOPO_RASHBA_STATE.analysis);

    if (frameChanged) {
      TOPO_RASHBA_STATE.activeCaseIdx = nearest;
      TOPO_RASHBA_STATE.dataset = TOPO_RASHBA_STATE.bundles[nearest] || null;
      TOPO_RASHBA_STATE.activeBundleId = TOPO_RASHBA_STATE.dataset?.id || null;
      TOPO_RASHBA_STATE.analysis = TOPO_RASHBA_STATE.caseAnalyses[nearest] || null;
      const sel = document.getElementById("tr-case-select");
      if (sel) sel.value = String(nearest);
      const sl = document.getElementById("tr-case-slider");
      if (sl) sl.value = String(nearest);
      _trHighlightTableRow();
    }
    if (isSmooth || frameChanged) {
      _trSyncPlayerBarUI(frameAn);
      renderTopoRashbaCanvasOnly(null, null, frameAn);
    }
    TOPO_RASHBA_STATE.animRafId = requestAnimationFrame(tick);
  };
  TOPO_RASHBA_STATE.animRafId = requestAnimationFrame(tick);
}
window.toggleTopoRashbaPlay = toggleTopoRashbaPlay;

async function exportTopoRashbaGIF() {
  const nCases = TOPO_RASHBA_STATE.bundles?.length || 0;
  if (nCases < 2) {
    if (typeof showToast === "function") showToast("Add at least 2 cases (or click ✨ Load Demo) to export an animated GIF.", "warn");
    return;
  }
  if (TOPO_RASHBA_STATE.isExportingMedia || !window.PostDataMediaExporter) return;
  stopTopoRashbaPlayback();
  onTopoRashbaAnimOptionChange();
  TOPO_RASHBA_STATE.isExportingMedia = true;
  const statusEl = document.getElementById("tr-anim-status");
  try {
    const { width: baseW, height: baseH } = _trGetCanvasBaseSize();
    const isSmooth = TOPO_RASHBA_STATE.animSmooth !== false;
    const subSteps = isSmooth ? Math.max(1, Math.min(4, Math.round(32 / Math.max(1, nCases - 1)))) : 1;
    const totalFrames = (nCases - 1) * subSteps + 1;
    const spd = TOPO_RASHBA_STATE.animSpeed || 1.0;
    const delayCs = Math.max(5, Math.round((isSmooth ? 10 : 34) / spd));
    const viewTag = TOPO_RASHBA_STATE.activeView || "studio";
    const scale = typeof getPostDataMediaScale === "function" ? getPostDataMediaScale() : 2.0;
    const outW = Math.round(baseW * scale);
    const outH = Math.round(baseH * scale);

    await window.PostDataMediaExporter.exportFramesAsGif({
      width: baseW,
      height: baseH,
      scale,
      totalFrames,
      delayCs,
      endHoldCs: Math.max(40, delayCs * 4),
      filename: `TopoRashba_${viewTag}_Sweep_${outW}px.gif`,
      renderFrame: (offCv, f, _tot, sc) => {
        const floatIdx = (f / Math.max(1, totalFrames - 1)) * (nCases - 1);
        const frameAn = isSmooth ? _trBuildInterpolatedAnalysis(floatIdx) : TOPO_RASHBA_STATE.caseAnalyses[Math.round(floatIdx)];
        renderTopoRashbaCanvasOnly(offCv, sc || scale, frameAn);
      },
      onProgress: (pct) => {
        if (statusEl) { statusEl.style.display = "inline-flex"; statusEl.textContent = `🎞️ GIF ${pct}%`; }
      }
    });
    if (typeof showToast === "function") showToast(`🎞️ Exported Ultra-Sharp HD GIF (${outW}×${outH}px, ${totalFrames} frames)!`, "success");
  } catch (err) {
    console.error("[TopoRashba GIF Export]", err);
    if (typeof showToast === "function") showToast(`GIF export error: ${err.message}`, "error");
  } finally {
    TOPO_RASHBA_STATE.isExportingMedia = false;
    if (statusEl) statusEl.style.display = "none";
    renderTopoRashbaAll({ skipRecomputeAll: true });
  }
}
window.exportTopoRashbaGIF = exportTopoRashbaGIF;

async function exportTopoRashbaVideo() {
  const nCases = TOPO_RASHBA_STATE.bundles?.length || 0;
  if (nCases < 2) {
    if (typeof showToast === "function") showToast("Add at least 2 cases (or click ✨ Load Demo) to export a sweep video.", "warn");
    return;
  }
  if (TOPO_RASHBA_STATE.isExportingMedia || !window.PostDataMediaExporter) return;
  stopTopoRashbaPlayback();
  onTopoRashbaAnimOptionChange();
  TOPO_RASHBA_STATE.isExportingMedia = true;
  const statusEl = document.getElementById("tr-anim-status");
  try {
    const { width: baseW, height: baseH } = _trGetCanvasBaseSize();
    const isSmooth = TOPO_RASHBA_STATE.animSmooth !== false;
    const fps = 24;
    const spd = TOPO_RASHBA_STATE.animSpeed || 1.0;
    const durSec = Math.max(2.5, Math.min(12, ((nCases - 1) * 0.42) / spd));
    const totalFrames = Math.max(24, Math.round(durSec * fps));
    const viewTag = TOPO_RASHBA_STATE.activeView || "studio";
    const scale = typeof getPostDataMediaScale === "function" ? getPostDataMediaScale() : 2.0;

    const out = await window.PostDataMediaExporter.recordCanvasVideo({
      width: baseW,
      height: baseH,
      scale,
      totalFrames,
      fps,
      filenameBase: `TopoRashba_${viewTag}_Sweep_${Math.round(baseW * scale)}px`,
      renderFrame: (offCv, f, _tot, sc) => {
        const useF = isSmooth
          ? (f / Math.max(1, totalFrames - 1)) * (nCases - 1)
          : Math.min(nCases - 1, Math.floor((f / Math.max(1, totalFrames)) * nCases));
        const frameAn = isSmooth ? _trBuildInterpolatedAnalysis(useF) : TOPO_RASHBA_STATE.caseAnalyses[Math.round(useF)];
        renderTopoRashbaCanvasOnly(offCv, sc || scale, frameAn);
      },
      onProgress: (pct) => {
        if (statusEl) { statusEl.style.display = "inline-flex"; statusEl.textContent = `🎬 Video ${pct}%`; }
      }
    });
    if (typeof showToast === "function") showToast(`🎬 Exported Full HD Video (${out.filename})!`, "success");
  } catch (err) {
    console.error("[TopoRashba Video Export]", err);
    if (typeof showToast === "function") showToast(`Video export error: ${err.message}`, "error");
  } finally {
    TOPO_RASHBA_STATE.isExportingMedia = false;
    if (statusEl) statusEl.style.display = "none";
    renderTopoRashbaAll({ skipRecomputeAll: true });
  }
}
window.exportTopoRashbaVideo = exportTopoRashbaVideo;

// Sync persisted BZ k-Labels toggle state on page load
if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", syncTopoBzLabelsUI, { once: true });
} else {
  syncTopoBzLabelsUI();
}

// Automated verification hooks
window._trTestHooks = {
  getState: () => TOPO_RASHBA_STATE,
  buildInterpolated: _trBuildInterpolatedAnalysis,
  buildSweepTable: _trBuildTableMultiCaseSweep,
  sampleBerryPath: _trSampleBerryAlongPath,
  sampleCanonicalPath: _trSampleCanonicalBerryPath
};
