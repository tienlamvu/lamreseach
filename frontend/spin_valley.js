// ============================================================================
// POST-DATA PROCESSING TOOL 3: SPIN & VALLEY SPLITTING / POLARIZATION ANALYZER
// Supports:
//  - Multi-BZ recognition (2D Hexagonal TMDs/Janus, Square, Rectangular, 3D Hex/Cubic, Custom)
//  - Multi-format ingestion: CASTEP (.bands + .castep/.cell), VASP (EIGENVAL / PROCAR),
//    Quantum ESPRESSO (bands.dat.gnu), OriginPro (.opju / .opj binary & ZIP),
//    Origin exported tables (.csv / .tsv / .txt / .dat / .xlsx), Copy-Paste from Origin,
//    and recursive Calculation Folder sweeps (e.g. Electric Field, Strain, Pressure).
//  - Pinpoint measurement at VBM/CBM on K, K' (-K) or conjugate valleys & local neighborhoods
//  - 4 publication-grade canvas views:
//      (1) Band Structure + ΔE Splitting Arrows + K/K' Zoom Insets
//      (2) Dual-Panel K_C/K_V & -K_C/-K_V Evolution vs Parameter (broken Y-axis)
//      (3) Spin Splitting & Valley Splitting (meV) vs Parameter
//      (4) Spin/Valley Polarization (%) vs Parameter + 2D Brillouin Zone Valley Map
//  - Full HD PNG, CSV, TSV, and Multi-Sheet Excel (.xlsx) export
// ============================================================================
(function () {
  "use strict";

  const HA_TO_EV = 27.211386245988;
  const KB_EV = 8.617333262e-5; // eV/K

  // --------------------------------------------------------------------------
  // Brillouin Zone Presets & High-Symmetry Coordinate Templates
  // --------------------------------------------------------------------------
  const BZ_PRESETS = {
    hex_mk_g_kp_m: {
      id: "hex_mk_g_kp_m",
      name: "Hexagonal 2D — M → K → Γ → K' → M (TMDs / Janus)",
      bzType: "hexagonal",
      labels: ["M", "K", "Γ", "K'", "M"],
      // Exact reciprocal-space segment lengths for hexagonal BZ:
      // |M-K| = 1/3 * b_norm? Actually |K-G|=2/3*b*sin(60)? Ratio |MK| : |KG| = 1 : 2!
      // Exact: |G-M| = sqrt(3)/2 * |G-K|, |M-K| = 1/2 * |G-K|.
      // So segment ratios M-K : K-G : G-K' : K'-M = 0.5 : 1.0 : 1.0 : 0.5 -> total = 3.0!
      geoFrac: [0.0, 1 / 6, 0.5, 5 / 6, 1.0],
      eqFrac: [0.0, 0.25, 0.5, 0.75, 1.0],
      defaultV1: "K",
      defaultV2: "K'",
      fracCoords: {
        "Γ": [[0, 0, 0]],
        "K": [[1 / 3, 1 / 3, 0], [1 / 3, -2 / 3, 0], [-2 / 3, 1 / 3, 0], [2 / 3, -1 / 3, 0], [-1 / 3, 2 / 3, 0]],
        "K'": [[-1 / 3, -1 / 3, 0], [-1 / 3, 2 / 3, 0], [2 / 3, -1 / 3, 0]],
        "M": [[0.5, 0, 0], [0, 0.5, 0], [0.5, 0.5, 0], [-0.5, 0, 0], [0, -0.5, 0], [-0.5, -0.5, 0]]
      }
    },
    hex_g_m_k_g: {
      id: "hex_g_m_k_g",
      name: "Hexagonal 2D — Γ → M → K → Γ (Standard)",
      bzType: "hexagonal",
      labels: ["Γ", "M", "K", "Γ"],
      // |GM| = sqrt(3)/2, |MK| = 1/2, |KG| = 1 -> total = 1.5 + 0.8660254 = 2.3660254
      geoFrac: [0.0, 0.8660254 / 2.3660254, 1.3660254 / 2.3660254, 1.0],
      eqFrac: [0.0, 1 / 3, 2 / 3, 1.0],
      defaultV1: "K",
      defaultV2: "Γ",
      fracCoords: {
        "Γ": [[0, 0, 0]],
        "M": [[0.5, 0, 0], [0, 0.5, 0]],
        "K": [[1 / 3, 1 / 3, 0], [-1 / 3, 2 / 3, 0]]
      }
    },
    hex_k_g_kp: {
      id: "hex_k_g_kp",
      name: "Hexagonal 2D — K → Γ → K' (-K)",
      bzType: "hexagonal",
      labels: ["K", "Γ", "K'"],
      geoFrac: [0.0, 0.5, 1.0],
      eqFrac: [0.0, 0.5, 1.0],
      defaultV1: "K",
      defaultV2: "K'",
      fracCoords: {
        "K": [[1 / 3, 1 / 3, 0]],
        "Γ": [[0, 0, 0]],
        "K'": [[-1 / 3, -1 / 3, 0]]
      }
    },
    hex_g_k_m_kp_g: {
      id: "hex_g_k_m_kp_g",
      name: "Hexagonal 2D — Γ → K → M → K' → Γ",
      bzType: "hexagonal",
      labels: ["Γ", "K", "M", "K'", "Γ"],
      geoFrac: [0.0, 1 / 3, 0.5, 2 / 3, 1.0],
      eqFrac: [0.0, 0.25, 0.5, 0.75, 1.0],
      defaultV1: "K",
      defaultV2: "K'",
      fracCoords: {
        "Γ": [[0, 0, 0]],
        "K": [[1 / 3, 1 / 3, 0]],
        "M": [[0.5, 0, 0], [0, 0.5, 0]],
        "K'": [[-1 / 3, -1 / 3, 0]]
      }
    },
    sq_x_g_xp: {
      id: "sq_x_g_xp",
      name: "Square / Tetragonal — X → Γ → X' (-X) / Y (Altermagnets)",
      bzType: "square",
      labels: ["M", "X", "Γ", "Y", "M"],
      geoFrac: [0.0, 0.25, 0.5, 0.75, 1.0],
      eqFrac: [0.0, 0.25, 0.5, 0.75, 1.0],
      defaultV1: "X",
      defaultV2: "Y",
      fracCoords: {
        "Γ": [[0, 0, 0]],
        "X": [[0.5, 0, 0]],
        "Y": [[0, 0.5, 0], [-0.5, 0, 0]],
        "M": [[0.5, 0.5, 0]]
      }
    },
    rect_g_x_s_y_g: {
      id: "rect_g_x_s_y_g",
      name: "Rectangular / Orthorhombic — Γ → X → S → Y → Γ",
      bzType: "rectangular",
      labels: ["Γ", "X", "S", "Y", "Γ"],
      geoFrac: [0.0, 0.25, 0.5, 0.75, 1.0],
      eqFrac: [0.0, 0.25, 0.5, 0.75, 1.0],
      defaultV1: "X",
      defaultV2: "Y",
      fracCoords: {
        "Γ": [[0, 0, 0]],
        "X": [[0.5, 0, 0]],
        "S": [[0.5, 0.5, 0]],
        "Y": [[0, 0.5, 0]]
      }
    },
    cubic_g_x_m_g_r: {
      id: "cubic_g_x_m_g_r",
      name: "3D Cubic — Γ → X → M → Γ → R",
      bzType: "cubic",
      labels: ["Γ", "X", "M", "Γ", "R"],
      // |GX|=1, |XM|=1, |MG|=sqrt(2)=1.4142, |GR|=sqrt(3)=1.7321 -> total = 5.1463
      geoFrac: [0.0, 1 / 5.1463, 2 / 5.1463, 3.4142 / 5.1463, 1.0],
      eqFrac: [0.0, 0.25, 0.5, 0.75, 1.0],
      defaultV1: "X",
      defaultV2: "R",
      fracCoords: {
        "Γ": [[0, 0, 0]],
        "X": [[0.5, 0, 0]],
        "M": [[0.5, 0.5, 0]],
        "R": [[0.5, 0.5, 0.5]]
      }
    },
    custom: {
      id: "custom",
      name: "Custom BZ Path (Manual Labels & Positions)",
      bzType: "custom",
      labels: ["M", "K", "Γ", "K'", "M"],
      geoFrac: [0.0, 1 / 6, 0.5, 5 / 6, 1.0],
      eqFrac: [0.0, 0.25, 0.5, 0.75, 1.0],
      defaultV1: "K",
      defaultV2: "K'",
      fracCoords: {}
    }
  };

  // --------------------------------------------------------------------------
  // Module State
  // --------------------------------------------------------------------------
  const SV_STATE = {
    cases: [], // Array of normalized Case objects sorted by paramVal
    // Case shape:
    // {
    //   id, label, sourceFile, format, paramVal, paramLabel,
    //   hasFracK, ns (1=SOC/non-spin or 2=collinear spin-up/dn),
    //   nelec, efEv,
    //   kNorm: Float64Array or Array [0..1],
    //   kFrac: Array<[kx,ky,kz]> | null,
    //   bandsUp: Array<Array<number>>,  // [bandIdx][kIdx] in eV (for ns=1, holds all bands!)
    //   bandsDn: Array<Array<number>> | null, // for ns=2 collinear spin-down
    //   szProj: Array<Array<number>> | null,  // optional <Sz> per [bandIdx][kIdx] from PROCAR
    //   detectedTicks: Array<{ label, pos, kIdx }> | null,
    //   meta: { formula, efield, isSoc, isCollinear, netSpinMag }
    // }
    results: [], // Computed per-case Spin/Valley metrics
    activeCaseIdx: 0,
    sortMode: "manual", // "manual" | "param_asc" | "param_desc" | "name_asc" | "name_desc"
    dragSrcIdx: -1,
    activeView: "dual_edge", // "band" | "dual_edge" | "splitting" | "polarization"
    bzPreset: "hex_mk_g_kp_m",
    spacingMode: "auto", // "auto" | "geo" | "equal"
    valley1Pos: 1 / 6,
    valley2Pos: 5 / 6,
    valley1Label: "K",
    valley2Label: "K'",
    searchWindow: 0.03, // ±δk in normalized [0..1] units (0 = exact point)
    searchMode: "extremum", // "exact" | "extremum"
    edgeTrackMode: "continuous", // "continuous" (track VBM/CBM band index across E_F) | "strict_ef" | "manual"
    manualVbmIdx: -1,
    manualCbmIdx: -1,
    paramName: "Electric field",
    paramUnit: "V/Å",
    temperatureK: 300,
    fermiAlignMode: "native", // "native" | "ref_case" | "vbm_ref" | "raw"
    fermiLinePos: "zero", // "zero" | "ref_ef" | "mean_ef" | "vbm" | "midgap" | "custom"
    customFermiEv: 0.0,
    showFermiLine: true,
    showEfZone: true,
    commonEfY: 0.0,
    commonEfLabel: "E_F = 0.00 eV",
    energyAxisMode: "rel_ef", // "rel_ef" | "rel_vbm" | "raw"
    fitMode: "connect", // "connect" | "spline" | "poly1" | "poly2" | "poly3" | "poly4" | "smooth" | "scatter"
    lineStyle: "auto", // "auto" | "solid" | "dashed"
    yBreak: true,
    bandEmin: -1.6,
    bandEmax: 2.2,
    showArrows: true,
    showCbmArrows: false,
    showVbmInsets: true,
    showCbmInsets: true,
    syncInsetY: true,
    showInsets: true,
    showBzLabels: (() => { try { const v = localStorage.getItem("castep_sv_bz_klabels_v1"); return !(v === "0" || v === "false"); } catch (_) { return true; } })(),
    legendOutside: true,
    zoom: 1.0,
    zoomTarget: "all", // "all" | "A" | "B" | "C"
    panelZooms: { A: 1.0, B: 1.0, C: 1.0, D: 1.0 },
    wheelZoom: false,
    animFloatIdx: null,
    isPlaying: false,
    animRafId: 0,
    animLastTs: 0,
    animSpeed: 1.0,
    animSmooth: true,
    isExportingMedia: false,
    hoverInfo: null,
    plotBoxes: [], // Cached layout boxes for interactive hover
    fmt: {
      fontFamily: "Times New Roman",
      fontSize: 13,
      dpi: 400,
      lineWidth: 2.0,
      markerSize: 5.5
    },
    dragBound: false,
    hoverBound: false,
    initialized: false
  };
  window.SV_STATE = SV_STATE;

  // --------------------------------------------------------------------------
  // Utility Helpers
  // --------------------------------------------------------------------------
  function _esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function _notify(msg, type = "info") {
    if (typeof showToast === "function") showToast(msg, type);
    else console.log(`[SpinValley:${type}]`, msg);
  }

  function _extractParamFromName(name, fallbackIdx = 0, metaEfield = null) {
    if (metaEfield && Array.isArray(metaEfield) && metaEfield.length === 3) {
      const ez = Number(metaEfield[2]);
      if (Number.isFinite(ez)) return { val: Math.round(ez * 1e5) / 1e5, label: `${ez}` };
    }
    const raw = String(name || "").replace(/\\/g, "/");
    // Strip extension
    const noExt = raw.replace(/\.(bands|castep|cell|csv|tsv|txt|dat|gnu|opju|opj|xlsx|xml)$/i, "");
    const parts = noExt.split("/").filter(Boolean);
    const hasNegHint = /neg(ative)?|minus/i.test(noExt);
    const hasPosHint = /pos(itive)?|plus/i.test(noExt);

    // Search from deepest segment upward for electric field / numeric parameter patterns
    const patterns = [
      /(?:^|[_\-\s])(?:efield|ef|ez|e|field|strain|eps|p|b|t)[=_\-\s]?([+-]?\d+(?:\.\d+)?)/i,
      /(?:^|[_\-\s])([+-]\d+(?:\.\d+)?)(?:$|[_\-\s]|v|ev|gpa|pct|%)/i,
      /^([+-]?\d+(?:\.\d+)?)$/
    ];
    for (let i = parts.length - 1; i >= 0; i--) {
      const seg = parts[i].trim();
      for (const re of patterns) {
        const m = seg.match(re);
        if (m) {
          let v = parseFloat(m[1]);
          if (Number.isFinite(v)) {
            if (hasNegHint && !hasPosHint && v > 0 && !seg.includes("+")) v = -v;
            return { val: Math.round(v * 1e5) / 1e5, label: seg };
          }
        }
      }
    }
    // Generic last float in filename
    const allNums = [...(parts[parts.length - 1] || "").matchAll(/([+-]?\d+(?:\.\d+)?)/g)];
    if (allNums.length) {
      let v = parseFloat(allNums[allNums.length - 1][1]);
      if (Number.isFinite(v)) {
        if (hasNegHint && !hasPosHint && v > 0) v = -v;
        return { val: Math.round(v * 1e5) / 1e5, label: parts[parts.length - 1] };
      }
    }
    return { val: fallbackIdx, label: parts[parts.length - 1] || `Case ${fallbackIdx + 1}` };
  }

  function _computeCumulativeK(kFrac, vecsA) {
    const nk = kFrac.length;
    if (nk === 0) return [];
    if (nk === 1) return [0];
    // Reciprocal lattice B = 2*pi * (A^-1)^T
    const a = vecsA ? vecsA[0] : [3.2, 0, 0];
    const b = vecsA ? vecsA[1] : [-1.6, 2.77128, 0];
    const c = vecsA ? vecsA[2] : [0, 0, 20.0];
    const cross = (u, v) => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const dot = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
    const bc = cross(b, c), ca = cross(c, a), ab = cross(a, b);
    const vol = dot(a, bc);
    let B = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
    if (Math.abs(vol) > 1e-10) {
      const f = (2 * Math.PI) / vol;
      B = [bc.map(v => v * f), ca.map(v => v * f), ab.map(v => v * f)];
    }
    const toCart = (k) => [
      k[0] * B[0][0] + k[1] * B[1][0] + k[2] * B[2][0],
      k[0] * B[0][1] + k[1] * B[1][1] + k[2] * B[2][1],
      k[0] * B[0][2] + k[1] * B[1][2] + k[2] * B[2][2]
    ];
    const steps = new Float64Array(nk);
    const posSteps = [];
    let prevC = toCart(kFrac[0]);
    for (let i = 1; i < nk; i++) {
      const curC = toCart(kFrac[i]);
      const dk = Math.hypot(curC[0] - prevC[0], curC[1] - prevC[1], curC[2] - prevC[2]);
      steps[i] = dk;
      if (dk > 1e-6) posSteps.push(dk);
      prevC = curC;
    }
    posSteps.sort((x, y) => x - y);
    const medStep = posSteps.length ? posSteps[Math.floor(posSteps.length / 2)] : 1.0;
    const maxBLen = Math.max(Math.hypot(...B[0]), Math.hypot(...B[1]), Math.hypot(...B[2]), 1e-6);
    const dists = [0];
    for (let i = 1; i < nk; i++) {
      // Skip huge jump if path is discontinuous (> 4.2x typical step)
      const isJump = (nk >= 10 && steps[i] > medStep * 4.2 && steps[i] > maxBLen * 0.14);
      dists.push(dists[i - 1] + (isJump ? 0 : steps[i]));
    }
    const total = dists[dists.length - 1] || 1;
    return dists.map(d => d / total);
  }

  function _detectTicksFromFracK(kFrac, kNorm, presetId, vecsA = null) {
    if (!kFrac || kFrac.length < 3) return null;
    if (vecsA && Array.isArray(vecsA) && vecsA.length === 3 && window.CastepKPathEngine) {
      const res = window.CastepKPathEngine.computeKPathAndTicks(kFrac, vecsA);
      if (res && res.ticks && res.ticks.length >= 2) {
        // Align returned tick positions to caller's kNorm if supplied
        return res.ticks.map(t => ({
          label: t.label,
          pos: (kNorm && Number.isFinite(kNorm[t.kIdx])) ? kNorm[t.kIdx] : t.pos,
          kIdx: t.kIdx,
          kFrac: t.kFrac
        }));
      }
    }
    const nk = kFrac.length;
    const preset = BZ_PRESETS[presetId] || BZ_PRESETS.hex_mk_g_kp_m;

    // Wrap fractional coordinate into [0, 1) and compute exact periodic distance to a target fraction
    const wrap1 = (v) => {
      let w = ((v % 1) + 1) % 1;
      if (w >= 1 - 1e-9) w = 0;
      return w;
    };
    const pdist = (a, b) => {
      const d = Math.abs(wrap1(a) - wrap1(b));
      return Math.min(d, 1 - d);
    };

    // Match canonical high-symmetry points and return { label, err } using exact L2 fractional error.
    // Tight default tol (0.0045) prevents dense neighbor k-points (e.g. ±0.015 from Γ or K) from
    // false-triggering duplicate "Γ Γ" ticks or shifting K/K' lines off-center!
    const matchPoint = (kf, tol = 0.0045) => {
      const x = kf[0], y = kf[1], z = kf[2] || 0;
      const tryMatch = (lbl, tx, ty, tz) => {
        const dx = pdist(x, tx), dy = pdist(y, ty), dz = pdist(z, tz);
        if (dx < tol && dy < tol && dz < tol) {
          return { label: lbl, err: Math.hypot(dx, dy, dz) };
        }
        return null;
      };

      const candidates = [];
      const add = (m) => { if (m) candidates.push(m); };

      add(tryMatch("Γ", 0, 0, 0));
      if (preset.bzType === "hexagonal") {
        // K-class (all equivalent mod reciprocal lattice): (1/3,1/3), (1/3,-2/3), (-2/3,1/3) -> wrap (1/3,1/3)
        // K'-class: (-1/3,-1/3), (-1/3,2/3), (2/3,-1/3) -> wrap (2/3,2/3)
        // Also support 60°-cell hexagonal convention: (1/3,2/3) = K, (2/3,1/3) = K'
        add(tryMatch("K", 1 / 3, 1 / 3, 0));
        add(tryMatch("K'", 2 / 3, 2 / 3, 0));
        add(tryMatch("K", 1 / 3, 2 / 3, 0));
        add(tryMatch("K'", 2 / 3, 1 / 3, 0));
        add(tryMatch("H", 1 / 3, 1 / 3, 0.5));
        add(tryMatch("H'", 2 / 3, 2 / 3, 0.5));
        add(tryMatch("H", 1 / 3, 2 / 3, 0.5));
        add(tryMatch("H'", 2 / 3, 1 / 3, 0.5));
        add(tryMatch("M", 0.5, 0, 0));
        add(tryMatch("M", 0, 0.5, 0));
        add(tryMatch("M", 0.5, 0.5, 0));
        add(tryMatch("L", 0.5, 0, 0.5));
        add(tryMatch("L", 0, 0.5, 0.5));
        add(tryMatch("L", 0.5, 0.5, 0.5));
        add(tryMatch("A", 0, 0, 0.5));
      } else {
        // Keep ±0.5 distinct for X/X' and Y/Y' using raw signed checks where applicable
        const rawNear = (a, b) => Math.abs(a - b) < tol;
        if (rawNear(x, 0.5) && pdist(y, 0) < tol && pdist(z, 0) < tol) add({ label: "X", err: Math.hypot(x - 0.5, pdist(y, 0), pdist(z, 0)) });
        if (rawNear(x, -0.5) && pdist(y, 0) < tol && pdist(z, 0) < tol) add({ label: "X'", err: Math.hypot(x + 0.5, pdist(y, 0), pdist(z, 0)) });
        if (pdist(x, 0) < tol && rawNear(y, 0.5) && pdist(z, 0) < tol) add({ label: "Y", err: Math.hypot(pdist(x, 0), y - 0.5, pdist(z, 0)) });
        if (pdist(x, 0) < tol && rawNear(y, -0.5) && pdist(z, 0) < tol) add({ label: "Y'", err: Math.hypot(pdist(x, 0), y + 0.5, pdist(z, 0)) });
        add(tryMatch(preset.bzType === "rectangular" ? "S" : "M", 0.5, 0.5, 0));
        add(tryMatch("R", 0.5, 0.5, 0.5));
        add(tryMatch("Z", 0, 0, 0.5));
      }

      if (!candidates.length) return null;
      candidates.sort((a, b) => a.err - b.err);
      return candidates[0];
    };

    const ticks = [];
    const mergeOrPush = (cand) => {
      if (!ticks.length) {
        ticks.push(cand);
        return;
      }
      const prev = ticks[ticks.length - 1];
      const dkPos = Math.abs(cand.pos - prev.pos);
      const dkIdx = Math.abs(cand.kIdx - prev.kIdx);

      // 1) Same high-symmetry label clustered closely (e.g. dense mesh around Γ or duplicated segment endpoint Γ|Γ):
      //    NEVER emit duplicate adjacent Γ Γ — always keep the single exact minimum-error point!
      if (cand.isNamed && prev.isNamed && cand.label === prev.label && (dkPos < 0.06 || dkIdx <= 5)) {
        if (cand.err < prev.err - 1e-6 || (Math.abs(cand.err - prev.err) <= 1e-6 && cand.isCorner && !prev.isCorner)) {
          ticks[ticks.length - 1] = cand;
        }
        return;
      }

      // 2) Two ticks nearly on top of each other (< 1.5% of path): prefer exact named high-symmetry point over unnamed k-turn
      if (dkPos < 0.015) {
        if (cand.isNamed && !prev.isNamed) {
          ticks[ticks.length - 1] = cand;
        } else if (cand.isNamed === prev.isNamed && cand.err < prev.err - 1e-6) {
          ticks[ticks.length - 1] = cand;
        }
        return;
      }

      ticks.push(cand);
    };

    for (let i = 0; i < nk; i++) {
      const isEnd = i === 0 || i === nk - 1;
      let isCorner = false;
      if (i > 0 && i < nk - 1) {
        const d1 = [kFrac[i][0] - kFrac[i - 1][0], kFrac[i][1] - kFrac[i - 1][1], (kFrac[i][2] || 0) - (kFrac[i - 1][2] || 0)];
        const d2 = [kFrac[i + 1][0] - kFrac[i][0], kFrac[i + 1][1] - kFrac[i][1], (kFrac[i + 1][2] || 0) - (kFrac[i][2] || 0)];
        const n1 = Math.hypot(...d1), n2 = Math.hypot(...d2);
        if (n1 > 1e-6 && n2 > 1e-6) {
          const cosA = (d1[0] * d2[0] + d1[1] * d2[1] + d1[2] * d2[2]) / (n1 * n2);
          if (cosA < 0.985) isCorner = true;
        }
      }

      // Tight tolerance (0.0045) for interior straight-line points; slightly relaxed (0.012) ONLY at true path corners/endpoints
      const hit = matchPoint(kFrac[i], (isEnd || isCorner) ? 0.012 : 0.0045);
      if (hit) {
        mergeOrPush({
          label: hit.label,
          pos: kNorm[i],
          kIdx: i,
          kFrac: kFrac[i],
          err: hit.err,
          isNamed: true,
          isCorner: isCorner || isEnd
        });
      } else if (isEnd || isCorner) {
        mergeOrPush({
          label: `k${i + 1}`,
          pos: kNorm[i],
          kIdx: i,
          kFrac: kFrac[i],
          err: 99,
          isNamed: false,
          isCorner: true
        });
      }
    }

    return ticks.length >= 2
      ? ticks.map(({ label, pos, kIdx, kFrac: kf }) => ({ label, pos, kIdx, kFrac: kf }))
      : null;
  }

  // --------------------------------------------------------------------------
  // Multi-Format Parsers:
  //   1. CASTEP .bands (+ optional .castep / .cell)
  //   2. VASP EIGENVAL (+ optional PROCAR)
  //   3. Quantum ESPRESSO bands.dat.gnu
  //   4. OriginPro .opju / .opj (ZIP + liborigin CPYA/CPYUA binary parser!)
  //   5. Origin Exported Tables (.csv / .tsv / .txt / .dat / .xlsx) & Paste
  // --------------------------------------------------------------------------

  function parseCastepOutputMeta(text) {
    // Parse companion *.castep output for authoritative SCF Fermi energy (eV/Ha),
    // applied external electric field, and integrated spin moment (Stoner magnetism)!
    const s = String(text || "");
    const meta = {};
    // 1) Fermi energy (pick last SCF value in file)
    const efSingleMatches = [...s.matchAll(/Fermi energy\s*(?:for\s+spin\s+up\s+electrons\s+is)?\s*[:=]\s*([+-]?[\d.eE+-]+)\s*(eV|Ha|Hartree|a\.u\.)?/gi)];
    if (efSingleMatches.length) {
      const m = efSingleMatches[efSingleMatches.length - 1];
      let v = parseFloat(m[1]);
      if (Number.isFinite(v)) {
        const unit = (m[2] || "eV").toLowerCase();
        if (unit.startsWith("ha") || unit.startsWith("a.u")) v *= HA_TO_EV;
        meta.efCastepEv = v;
      }
    }
    const efUpM = [...s.matchAll(/Fermi energy for spin up electrons is\s*[:=]?\s*([+-]?[\d.eE+-]+)\s*(eV|Ha)?/gi)];
    const efDnM = [...s.matchAll(/Fermi energy for spin down electrons is\s*[:=]?\s*([+-]?[\d.eE+-]+)\s*(eV|Ha)?/gi)];
    if (efUpM.length) {
      const m = efUpM[efUpM.length - 1];
      let v = parseFloat(m[1]);
      if (Number.isFinite(v)) meta.efUpCastepEv = (m[2] && /ha/i.test(m[2])) ? v * HA_TO_EV : v;
    }
    if (efDnM.length) {
      const m = efDnM[efDnM.length - 1];
      let v = parseFloat(m[1]);
      if (Number.isFinite(v)) meta.efDnCastepEv = (m[2] && /ha/i.test(m[2])) ? v * HA_TO_EV : v;
    }
    if (!Number.isFinite(meta.efCastepEv) && Number.isFinite(meta.efUpCastepEv)) {
      meta.efCastepEv = Number.isFinite(meta.efDnCastepEv)
        ? 0.5 * (meta.efUpCastepEv + meta.efDnCastepEv)
        : meta.efUpCastepEv;
    }
    // 2) External electric field (if echoed in *.castep)
    const efFieldM = s.match(/(?:External\s+E-?field|Applied\s+electric\s+field)\s*[:=]?\s*\(?\s*([+-]?[\d.eE+-]+)[,\s]+([+-]?[\d.eE+-]+)[,\s]+([+-]?[\d.eE+-]+)/i);
    if (efFieldM) {
      meta.efield = [parseFloat(efFieldM[1]), parseFloat(efFieldM[2]), parseFloat(efFieldM[3])];
    }
    // 3) Integrated Spin Density (total magnetic moment in mu_B)
    const magM = [...s.matchAll(/Integrated\s+Spin\s+Density\s*[:=]\s*([+-]?[\d.eE+-]+)/gi)];
    if (magM.length) {
      const mv = parseFloat(magM[magM.length - 1][1]);
      if (Number.isFinite(mv)) meta.netSpinMag = mv;
    }
    return meta;
  }

  function parseCastepBands(text, filename, extraMeta = {}) {
    const lines = String(text || "").replace(/\r\n/g, "\n").split("\n");
    let ns = 1, nelec = null, nb = 0, efHa = null, efHa2 = null;
    let vecsBohr = [];
    const kpts = [];

    for (let i = 0; i < lines.length; i++) {
      const l = lines[i].trim();
      if (!l) continue;
      let m;
      if ((m = l.match(/^Number of spin components\s+(\d+)/i))) { ns = parseInt(m[1], 10); continue; }
      if ((m = l.match(/^Number of electrons\s+([\d.+-]+)(?:\s+([\d.+-]+))?/i))) {
        const e1 = parseFloat(m[1]);
        nelec = m[2] !== undefined ? e1 + parseFloat(m[2]) : e1;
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
              // Store RAW absolute eigenvalue in eV so user can switch Fermi alignment dynamically!
              eBySpin[curS].push(val * HA_TO_EV);
            }
          }
          j++;
        }
        kpts.push({ idx: kIdx, k: kv, e: eBySpin });
        i = j - 1;
      }
    }
    if (!kpts.length) return null;
    kpts.sort((a, b) => a.idx - b.idx);
    const vecsA = vecsBohr.length === 3
      ? vecsBohr.map(r => r.map(v => v * 0.529177210903))
      : [[3.2, 0, 0], [-1.6, 2.77128, 0], [0, 0, 20.0]];
    const kFrac = kpts.map(kp => kp.k);
    const kNorm = _computeCumulativeK(kFrac, vecsA);
    const nBands = nb || kpts[0].e[0].length;
    const rawBandsUp = Array.from({ length: nBands }, (_, b) => kpts.map(kp => kp.e[0][b]));
    const rawBandsDn = ns >= 2 ? Array.from({ length: nBands }, (_, b) => kpts.map(kp => kp.e[1][b])) : null;

    // Resolve authoritative Fermi energy: prefer explicit .bands Fermi header, enriched/fallback by companion .castep!
    const hasBandsEf = Number.isFinite(efHa);
    const hasCastepEf = Number.isFinite(extraMeta.efCastepEv);
    const efUpEv = hasBandsEf ? (efHa * HA_TO_EV) : (Number.isFinite(extraMeta.efUpCastepEv) ? extraMeta.efUpCastepEv : (hasCastepEf ? extraMeta.efCastepEv : 0));
    const efDnEv = (hasBandsEf && Number.isFinite(efHa2))
      ? (efHa2 * HA_TO_EV)
      : (Number.isFinite(extraMeta.efDnCastepEv) ? extraMeta.efDnCastepEv : efUpEv);
    const efNativeEv = (ns >= 2 && Number.isFinite(efDnEv)) ? 0.5 * (efUpEv + efDnEv) : efUpEv;
    const efSource = hasBandsEf
      ? (hasCastepEf ? ".bands + .castep" : "CASTEP .bands")
      : (hasCastepEf ? "CASTEP .castep" : "None (0 eV)");

    const bandsUp = rawBandsUp.map(b => b.map(v => v - efUpEv));
    const bandsDn = rawBandsDn ? rawBandsDn.map(b => b.map(v => v - efDnEv)) : null;
    const pInfo = _extractParamFromName(filename, 0, extraMeta.efield || null);

    return {
      id: `sv_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      label: pInfo.label,
      sourceFile: filename,
      format: "CASTEP .bands",
      paramVal: pInfo.val,
      paramLabel: pInfo.label,
      hasFracK: true,
      ns,
      nelec,
      efEv: efNativeEv,
      efNativeEv,
      efUpEv,
      efDnEv,
      efSource,
      hasExplicitEf: hasBandsEf || hasCastepEf,
      kNorm,
      kFrac,
      vecsA: vecsBohr.length === 3 ? vecsA : null,
      rawBandsUp,
      rawBandsDn,
      bandsUp,
      bandsDn,
      szProj: null,
      detectedTicks: _detectTicksFromFracK(kFrac, kNorm, SV_STATE.bzPreset, vecsBohr.length === 3 ? vecsA : null),
      meta: { ...extraMeta, isSoc: ns === 1, isCollinear: ns >= 2 }
    };
  }

  function parseVaspEigenval(text, filename, efEv = 0) {
    const lines = String(text || "").replace(/\r\n/g, "\n").split("\n");
    if (lines.length < 8) return null;
    const l0 = lines[0].trim().split(/\s+/).map(Number);
    if (l0.length < 4 || !Number.isFinite(l0[3])) return null;
    const ispin = l0[3]; // 1 or 2
    const l5 = lines[5].trim().split(/\s+/).map(Number);
    if (l5.length < 3 || !l5.every(Number.isFinite)) return null;
    const [nelec, nk, nb] = l5;
    if (nk < 2 || nb < 2) return null;

    const kFrac = [];
    const eUpAll = [];
    const eDnAll = [];
    let i = 6;
    while (i < lines.length && kFrac.length < nk) {
      while (i < lines.length && !lines[i].trim()) i++;
      if (i >= lines.length) break;
      const kp = lines[i].trim().split(/\s+/).map(Number);
      if (kp.length < 3 || !kp.slice(0, 3).every(Number.isFinite)) { i++; continue; }
      kFrac.push([kp[0], kp[1], kp[2]]);
      i++;
      const eu = [];
      const ed = [];
      for (let b = 0; b < nb && i < lines.length; b++, i++) {
        const cols = lines[i].trim().split(/\s+/).map(Number);
        if (cols.length >= 2 && Number.isFinite(cols[1])) {
          eu.push(cols[1] - efEv);
          if (ispin === 2 && cols.length >= 3 && Number.isFinite(cols[2])) {
            ed.push(cols[2] - efEv);
          }
        }
      }
      eUpAll.push(eu);
      if (ispin === 2) eDnAll.push(ed);
    }
    if (kFrac.length < 2) return null;
    const kNorm = _computeCumulativeK(kFrac, null);
    const bandsUp = Array.from({ length: nb }, (_, b) => eUpAll.map(row => row[b]));
    const bandsDn = (ispin === 2 && eDnAll.length === kFrac.length && eDnAll[0].length === nb)
      ? Array.from({ length: nb }, (_, b) => eDnAll.map(row => row[b]))
      : null;
    const pInfo = _extractParamFromName(filename, 0, null);
    return {
      id: `sv_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      label: pInfo.label,
      sourceFile: filename,
      format: "VASP EIGENVAL",
      paramVal: pInfo.val,
      paramLabel: pInfo.label,
      hasFracK: true,
      ns: bandsDn ? 2 : 1,
      nelec,
      efEv,
      kNorm,
      kFrac,
      bandsUp,
      bandsDn,
      szProj: null,
      detectedTicks: _detectTicksFromFracK(kFrac, kNorm, SV_STATE.bzPreset),
      meta: { isSoc: !bandsDn, isCollinear: Boolean(bandsDn) }
    };
  }

  function _splitRepeatedXToBands(xArr, yArr) {
    // Handles OriginPro & QE bands.dat.gnu stacked band format where X repeats (e.g. 0 -> 1, 0 -> 1, ...)
    const pairs = [];
    for (let i = 0; i < Math.min(xArr.length, yArr.length); i++) {
      const xv = Number(xArr[i]), yv = Number(yArr[i]);
      if (Number.isFinite(xv) && Number.isFinite(yv)) pairs.push([xv, yv]);
    }
    if (pairs.length < 4) return null;

    // Split into bands wherever X resets backwards (or repeats start value)
    const rawBands = [];
    let cur = [pairs[0]];
    for (let i = 1; i < pairs.length; i++) {
      const dx = pairs[i][0] - pairs[i - 1][0];
      if (dx < -1e-6) {
        if (cur.length >= 3) rawBands.push(cur);
        cur = [pairs[i]];
      } else {
        cur.push(pairs[i]);
      }
    }
    if (cur.length >= 3) rawBands.push(cur);
    if (!rawBands.length) return null;

    // Reference k-grid from the longest band
    rawBands.sort((a, b) => b.length - a.length);
    const refBand = rawBands[0];
    const xMin = refBand[0][0];
    const xMax = refBand[refBand.length - 1][0];
    const xSpan = (xMax - xMin) || 1;
    const kNorm = refBand.map(pt => (pt[0] - xMin) / xSpan);

    // Resample every band onto kNorm (linear interpolation if lengths differ slightly)
    const bands = rawBands.map(bPts => {
      if (bPts.length === refBand.length) {
        return bPts.map(pt => pt[1]);
      }
      const bMin = bPts[0][0];
      const bSpan = (bPts[bPts.length - 1][0] - bMin) || 1;
      const bx = bPts.map(pt => (pt[0] - bMin) / bSpan);
      return kNorm.map(targetX => {
        if (targetX <= bx[0]) return bPts[0][1];
        if (targetX >= bx[bx.length - 1]) return bPts[bPts.length - 1][1];
        let lo = 0, hi = bx.length - 1;
        while (hi - lo > 1) {
          const mid = (lo + hi) >> 1;
          if (bx[mid] <= targetX) lo = mid; else hi = mid;
        }
        const t = (targetX - bx[lo]) / ((bx[hi] - bx[lo]) || 1);
        return bPts[lo][1] + t * (bPts[hi][1] - bPts[lo][1]);
      });
    });

    // Sort bands from lowest to highest mean energy
    bands.sort((a, b) => {
      const ma = a.reduce((s, v) => s + v, 0) / a.length;
      const mb = b.reduce((s, v) => s + v, 0) / b.length;
      return ma - mb;
    });

    return { kNorm, bands };
  }

  function parseTabularOriginOrText(text, filename) {
    // Supports:
    //  A) OriginPro multi-case worksheet export (like Band Positive.opju AData):
    //     Long Name:    | Energy |      | Energy | ...
    //     Units:        | eV     |      | eV     | ...
    //     Comments:     | 0      |      | 0.1    | ...
    //     Data rows:  0 | -60.76 | 0    | -60.76 | ...
    //  B) Standard X, Y1, Y2, ... multi-band CSV/TSV
    //  C) Quantum ESPRESSO bands.dat.gnu (2-column k, E blocks separated by blank lines)
    //  D) 3-column (k, E_up, E_dn) spin-polarized bands
    const rawLines = String(text || "").replace(/\r\n/g, "\n").split("\n");
    // IMPORTANT: Do NOT .trim() lines before splitting by \t or , — OriginPro header rows
    // (Long Name / Units / Comments) often start with a leading TAB when column A(X) is blank!
    const nonEmpty = rawLines.map(l => l.replace(/\r$/, "")).filter(l => l.trim().length > 0 && !l.trim().startsWith("#"));
    if (nonEmpty.length < 4) return [];

    // Detect delimiter (tab, comma, semicolon, whitespace)
    const sampleLine = nonEmpty[Math.min(4, nonEmpty.length - 1)];
    let delim = /\s+/;
    if (sampleLine.includes("\t")) delim = "\t";
    else if (sampleLine.includes(",")) delim = ",";
    else if (sampleLine.includes(";")) delim = ";";

    const splitRow = (line) => {
      if (delim instanceof RegExp) return line.trim().split(delim);
      return line.split(delim).map(c => c.trim().replace(/^"|"$/g, ""));
    };

    // Find first numeric data row & collect header metadata rows (Long Name, Units, Comments)
    let dataStart = 0;
    const headerRows = [];
    for (let i = 0; i < Math.min(12, nonEmpty.length); i++) {
      const cols = splitRow(nonEmpty[i]);
      const numCount = cols.filter(c => c !== "" && Number.isFinite(Number(c))).length;
      const isDataRow = cols.length >= 2 && numCount >= Math.max(2, Math.floor(cols.length * 0.6));
      // Check if it looks like Origin's "Comments" row containing Electric Field values (0, 0.1, 0.2...)
      const firstCell = (cols[0] || "").toLowerCase();
      if (/^(comments?|long\s*name|units?|f\(x\)|parameter|field|efield|k|x)$/i.test(firstCell)) {
        headerRows.push(cols);
        dataStart = i + 1;
        continue;
      }
      // Check alternating blank-X / numeric-Y Origin Comments row (e.g. "", "0", "", "0.1", "", "0.2")
      const altPattern = cols.length >= 4 && cols[0] === "" && cols[1] !== "" && Number.isFinite(Number(cols[1])) && cols[2] === "" && cols[3] !== "" && Number.isFinite(Number(cols[3]));
      if (altPattern) {
        headerRows.push(cols);
        dataStart = i + 1;
        continue;
      }
      if (isDataRow) {
        dataStart = i;
        break;
      }
      headerRows.push(cols);
      dataStart = i + 1;
    }

    // Parse all numeric rows
    const rows = [];
    for (let i = dataStart; i < nonEmpty.length; i++) {
      const cols = splitRow(nonEmpty[i]);
      if (cols.length < 2) continue;
      const nums = cols.map(c => (c === "" || c === "--" || c.toLowerCase() === "nan") ? NaN : Number(c));
      if (nums.filter(Number.isFinite).length >= 2) rows.push(nums);
    }
    if (rows.length < 4) return [];

    const nCols = Math.max(...rows.map(r => r.length));
    const colVecs = Array.from({ length: nCols }, (_, c) => rows.map(r => (c < r.length ? r[c] : NaN)));

    // Detect OriginPro Paired (X, Y), (X, Y), (X, Y)... layout!
    // Signature: nCols >= 4, even (or pairs), and col 0, 2, 4... all look like repeated k-paths in [0, 1] or monotonically resetting X!
    const looksLikeKCol = (vec) => {
      const vals = vec.filter(Number.isFinite);
      if (vals.length < 6) return false;
      const mn = Math.min(...vals), mx = Math.max(...vals);
      if (mx - mn < 1e-4) return false;
      // Check mostly non-decreasing with clean resets
      let inc = 0, resets = 0;
      for (let i = 1; i < vals.length; i++) {
        if (vals[i] >= vals[i - 1] - 1e-6) inc++;
        else resets++;
      }
      return inc > vals.length * 0.7 && (mn >= -0.05 && mx <= 10.5);
    };

    const pairedXY = [];
    if (nCols >= 4) {
      let allEvenAreX = true;
      const pairCount = Math.floor(nCols / 2);
      for (let p = 0; p < Math.min(pairCount, 6); p++) {
        if (!looksLikeKCol(colVecs[p * 2])) { allEvenAreX = false; break; }
      }
      if (allEvenAreX) {
        for (let p = 0; p < pairCount; p++) {
          pairedXY.push({ xCol: p * 2, yCol: p * 2 + 1 });
        }
      }
    }

    // Helper to extract comment/parameter label for a given column index from headerRows
    const getColLabel = (colIdx, fallbackIdx) => {
      // Prefer the last header row (Origin Comments row!) that has a non-empty value at colIdx
      for (let r = headerRows.length - 1; r >= 0; r--) {
        const h = headerRows[r];
        const v = (h[colIdx] || "").trim();
        if (v && !/^(energy|ev|e-ef|x|y|k|a\(x\)|b\(y\))$/i.test(v)) {
          return v;
        }
      }
      // Check first header row
      for (let r = 0; r < headerRows.length; r++) {
        const v = (headerRows[r][colIdx] || "").trim();
        if (v) return v;
      }
      return `Case ${fallbackIdx + 1}`;
    };

    const outCases = [];

    if (pairedXY.length >= 2) {
      // OriginPro multi-case (X, Y) paired worksheet!
      pairedXY.forEach((pair, idx) => {
        const parsed = _splitRepeatedXToBands(colVecs[pair.xCol], colVecs[pair.yCol]);
        if (!parsed) return;
        const lbl = getColLabel(pair.yCol, idx);
        const pInfo = _extractParamFromName(`${filename}/${lbl}`, idx, null);
        // If lbl itself is a pure number (like "0", "0.1", "-0.4"), honor it directly!
        const directNum = Number(lbl.replace(/[^\d.eE+-]/g, ""));
        const finalVal = (lbl && /^-?\d+(?:\.\d+)?$/.test(lbl.trim()))
          ? parseFloat(lbl.trim())
          : (Number.isFinite(directNum) && /\d/.test(lbl) ? directNum : pInfo.val);
        const hasNegFile = /neg(ative)?|minus/i.test(filename) && !/pos(itive)?|plus/i.test(filename);
        const signedVal = (hasNegFile && finalVal > 0 && !lbl.trim().startsWith("+")) ? -finalVal : finalVal;

        outCases.push({
          id: `sv_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
          label: lbl || String(signedVal),
          sourceFile: `${filename} [${lbl}]`,
          format: "Origin Table (X,Y Pairs)",
          paramVal: Math.round(signedVal * 1e5) / 1e5,
          paramLabel: `${signedVal}`,
          hasFracK: false,
          ns: 1,
          nelec: null,
          efEv: 0,
          kNorm: parsed.kNorm,
          kFrac: null,
          bandsUp: parsed.bands,
          bandsDn: null,
          szProj: null,
          detectedTicks: null,
          meta: { isSoc: true, originCol: pair.yCol }
        });
      });
      return outCases;
    }

    // Case B/C: Single k-column (col 0) + 1 or more Y band columns
    if (nCols === 2) {
      const parsed = _splitRepeatedXToBands(colVecs[0], colVecs[1]);
      if (!parsed) return [];
      const pInfo = _extractParamFromName(filename, 0, null);
      return [{
        id: `sv_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        label: pInfo.label,
        sourceFile: filename,
        format: "Band Table (k, E)",
        paramVal: pInfo.val,
        paramLabel: pInfo.label,
        hasFracK: false,
        ns: 1,
        nelec: null,
        efEv: 0,
        kNorm: parsed.kNorm,
        kFrac: null,
        bandsUp: parsed.bands,
        bandsDn: null,
        szProj: null,
        detectedTicks: null,
        meta: { isSoc: true }
      }];
    }

    // Case D: 3 columns where col 1 & col 2 are Spin-Up & Spin-Down stacked bands (or 1+N columns = 1 band per column)
    const isStackedX = (() => {
      const vals = colVecs[0].filter(Number.isFinite);
      let resets = 0;
      for (let i = 1; i < vals.length; i++) if (vals[i] < vals[i - 1] - 1e-6) resets++;
      return resets >= 1;
    })();

    if (nCols === 3 && isStackedX) {
      const upP = _splitRepeatedXToBands(colVecs[0], colVecs[1]);
      const dnP = _splitRepeatedXToBands(colVecs[0], colVecs[2]);
      if (upP && dnP) {
        const pInfo = _extractParamFromName(filename, 0, null);
        return [{
          id: `sv_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          label: pInfo.label,
          sourceFile: filename,
          format: "Spin Band Table (k, E↑, E↓)",
          paramVal: pInfo.val,
          paramLabel: pInfo.label,
          hasFracK: false,
          ns: 2,
          nelec: null,
          efEv: 0,
          kNorm: upP.kNorm,
          kFrac: null,
          bandsUp: upP.bands,
          bandsDn: dnP.bands,
          szProj: null,
          detectedTicks: null,
          meta: { isCollinear: true }
        }];
      }
    }

    // Multi-column single case: col 0 = k, cols 1..N = individual bands!
    const validIdx = [];
    for (let i = 0; i < rows.length; i++) {
      if (Number.isFinite(colVecs[0][i])) validIdx.push(i);
    }
    if (validIdx.length < 3) return [];
    const xVals = validIdx.map(i => colVecs[0][i]);
    const xMin = xVals[0], xSpan = (xVals[xVals.length - 1] - xMin) || 1;
    const kNorm = xVals.map(v => (v - xMin) / xSpan);
    const bands = [];
    for (let c = 1; c < nCols; c++) {
      const b = validIdx.map(i => colVecs[c][i]);
      if (b.every(Number.isFinite)) bands.push(b);
    }
    if (!bands.length) return [];
    bands.sort((a, b) => (a.reduce((s, v) => s + v, 0) / a.length) - (b.reduce((s, v) => s + v, 0) / b.length));
    const pInfo = _extractParamFromName(filename, 0, null);
    return [{
      id: `sv_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      label: pInfo.label,
      sourceFile: filename,
      format: "Multi-Column Band Table",
      paramVal: pInfo.val,
      paramLabel: pInfo.label,
      hasFracK: false,
      ns: 1,
      nelec: null,
      efEv: 0,
      kNorm,
      kFrac: null,
      bandsUp: bands,
      bandsDn: null,
      szProj: null,
      detectedTicks: null,
      meta: { isSoc: true }
    }];
  }

  // --------------------------------------------------------------------------
  // Native Pure-JS OriginPro (.opju / .opj) Binary + ZIP Dataset Parser
  // Implements liborigin OriginAnyParser dataset extraction right in browser!
  // --------------------------------------------------------------------------
  function _parseOriginBinaryBuffer(buf, filename) {
    const bytes = new Uint8Array(buf);
    const view = new DataView(buf);
    const len = bytes.length;
    if (len < 120) return [];

    // Locate "CPYA" or "CPYUA" header
    const dec = new TextDecoder("latin1");
    const headStr = dec.decode(bytes.subarray(0, Math.min(64, len)));
    if (!/CPYU?A/i.test(headStr)) return [];

    // Find first newline after version line
    let pos = bytes.indexOf(0x0A);
    if (pos < 0) return [];
    pos++;

    const readObjSize = () => {
      if (pos + 5 > len) return -1;
      const sz = view.getUint32(pos, true);
      if (bytes[pos + 4] !== 0x0A) return -1;
      pos += 5;
      return sz;
    };

    // Skip project header block
    const hdrSz = readObjSize();
    if (hdrSz < 0 || pos + hdrSz + 1 > len) return [];
    pos += hdrSz + 1;

    // Read all DataSet elements (columns)
    const datasets = [];
    let guard = 0;
    while (pos + 5 < len && guard < 4000) {
      guard++;
      const dseHdrSz = readObjSize();
      if (dseHdrSz <= 0 || pos + dseHdrSz + 1 > len) break;
      const hdrStart = pos;
      pos += dseHdrSz + 1;

      const dseDataSz = readObjSize();
      if (dseDataSz < 0 || pos + dseDataSz + 1 > len) break;
      const dataStart = pos;
      if (dseDataSz > 0) pos += dseDataSz + 1;

      const dseMaskSz = readObjSize();
      if (dseMaskSz > 0 && pos + dseMaskSz + 1 <= len) pos += dseMaskSz + 1;

      if (dseHdrSz < 0x60 || dseDataSz < 16) continue;
      const valueSize = bytes[hdrStart + 0x3D] || 8;
      const totalRows = view.getInt32(hdrStart + 0x19, true);
      const firstRow = view.getInt32(hdrStart + 0x1D, true);
      const lastRow = view.getInt32(hdrStart + 0x21, true);
      const rawName = dec.decode(bytes.subarray(hdrStart + 0x58, Math.min(hdrStart + 0x71, hdrStart + dseHdrSz))).split("\0")[0].trim();

      if (valueSize === 8 && dseDataSz >= 16) {
        const nPts = Math.floor(dseDataSz / 8);
        const vals = new Float64Array(nPts);
        let validCnt = 0;
        for (let k = 0; k < nPts; k++) {
          const v = view.getFloat64(dataStart + k * 8, true);
          if (Number.isFinite(v) && Math.abs(v) < 1e200) {
            vals[k] = v;
            validCnt++;
          } else {
            vals[k] = NaN;
          }
        }
        if (validCnt >= 6) {
          const usIdx = rawName.lastIndexOf("_");
          const sheet = usIdx > 0 ? rawName.slice(0, usIdx) : "Sheet1";
          const col = usIdx > 0 ? rawName.slice(usIdx + 1) : rawName;
          datasets.push({ rawName, sheet, col, vals: Array.from(vals), totalRows, firstRow, lastRow });
        }
      }
    }

    if (datasets.length < 2) return [];

    // Try extracting Origin column comments ("Energy\r\neV\r\n0.1") from the remainder of the binary stream
    const commentByCol = {};
    try {
      const tailText = dec.decode(bytes.subarray(pos));
      // Pattern in Origin spreadsheet metadata: "Energy\r\neV\r\n<comment>"
      const matches = [...tailText.matchAll(/Energy\r?\neV\r?\n([+-]?\d+(?:\.\d+)?)/gi)];
      if (matches.length) {
        matches.forEach((m, idx) => { commentByCol[idx] = m[1]; });
      }
    } catch (_) {}

    // Group datasets by worksheet name & sort columns in spreadsheet order (A, B, ..., Z, AA, AB...)
    const colOrder = (c) => {
      const s = String(c || "").toUpperCase().replace(/[^A-Z]/g, "");
      if (!s) return 99999;
      let n = 0;
      for (let i = 0; i < s.length; i++) n = n * 26 + (s.charCodeAt(i) - 64);
      return n;
    };
    const bySheet = new Map();
    datasets.forEach(ds => {
      if (!bySheet.has(ds.sheet)) bySheet.set(ds.sheet, []);
      bySheet.get(ds.sheet).push(ds);
    });

    const outCases = [];
    const hasNegFile = /neg(ative)?|minus/i.test(filename) && !/pos(itive)?|plus/i.test(filename);

    bySheet.forEach((cols, sheetName) => {
      cols.sort((a, b) => colOrder(a.col) - colOrder(b.col));
      // Pair adjacent (X, Y) columns!
      const pairCount = Math.floor(cols.length / 2);
      for (let p = 0; p < pairCount; p++) {
        const xCol = cols[p * 2];
        const yCol = cols[p * 2 + 1];
        const parsed = _splitRepeatedXToBands(xCol.vals, yCol.vals);
        if (!parsed) continue;
        const cmt = commentByCol[p] || yCol.col;
        let pVal = Number(cmt);
        if (!Number.isFinite(pVal)) pVal = p * 0.1;
        if (hasNegFile && pVal > 0 && !String(cmt).startsWith("+")) pVal = -pVal;
        outCases.push({
          id: `sv_opj_${Date.now()}_${p}_${Math.random().toString(36).slice(2, 6)}`,
          label: commentByCol[p] ? `${signedStr(pVal)}` : `${sheetName}:${yCol.col}`,
          sourceFile: `${filename} (${sheetName} · ${xCol.col}/${yCol.col})`,
          format: "OriginPro (.opju/.opj)",
          paramVal: Math.round(pVal * 1e5) / 1e5,
          paramLabel: `${pVal}`,
          hasFracK: false,
          ns: 1,
          nelec: null,
          efEv: 0,
          kNorm: parsed.kNorm,
          kFrac: null,
          bandsUp: parsed.bands,
          bandsDn: null,
          szProj: null,
          detectedTicks: null,
          meta: { isSoc: true, sheetName }
        });
      }
    });
    return outCases;
  }

  function signedStr(v) {
    return Number.isFinite(v) ? String(Math.round(v * 1e4) / 1e4) : "0";
  }

  async function parseOriginProjectFile(file) {
    const buf = await file.arrayBuffer();
    const u8 = new Uint8Array(buf);
    // Case 1: Uncompressed binary .opj / .opju starting with CPYA / CPYUA
    if (u8.length > 8 && u8[0] === 0x43 && u8[1] === 0x50) {
      const direct = _parseOriginBinaryBuffer(buf, file.name);
      if (direct.length) return direct;
    }
    // Case 2: ZIP-based OriginPro 2018-2026 .opju (starts with PK\x03\x04)
    if (u8.length > 4 && u8[0] === 0x50 && u8[1] === 0x4B && typeof JSZip !== "undefined") {
      try {
        const zip = await JSZip.loadAsync(buf);
        const names = Object.keys(zip.files);
        // Check if any inner stream is a CPYUA/CPYA binary stream or CSV/XML dataset
        for (const zname of names) {
          const entry = zip.files[zname];
          if (entry.dir) continue;
          const innerBuf = await entry.async("arraybuffer");
          const iu8 = new Uint8Array(innerBuf);
          if (iu8.length > 64 && iu8[0] === 0x43 && iu8[1] === 0x50) {
            const res = _parseOriginBinaryBuffer(innerBuf, file.name);
            if (res.length) return res;
          }
        }
        // Fallback: look for .csv / .txt / .dat inside ZIP
        for (const zname of names) {
          if (/\.(csv|tsv|txt|dat)$/i.test(zname)) {
            const txt = await zip.files[zname].async("string");
            const res = parseTabularOriginOrText(txt, `${file.name}/${zname}`);
            if (res.length) return res;
          }
        }
      } catch (err) {
        console.warn("OPJU ZIP parse error:", err);
      }
    }
    return [];
  }

  async function parseXlsxFile(file) {
    // Pure-JS lightweight XLSX reader via JSZip (reads sheet1.xml + sharedStrings.xml)
    if (typeof JSZip === "undefined") return [];
    try {
      const zip = await JSZip.loadAsync(await file.arrayBuffer());
      const sharedStrings = [];
      const ssFile = zip.files["xl/sharedStrings.xml"];
      if (ssFile) {
        const ssXml = await ssFile.async("string");
        const doc = new DOMParser().parseFromString(ssXml, "application/xml");
        doc.querySelectorAll("si").forEach(si => {
          sharedStrings.push(Array.from(si.querySelectorAll("t")).map(t => t.textContent || "").join(""));
        });
      }
      const sheetName = Object.keys(zip.files).find(n => /^xl\/worksheets\/sheet1\.xml$/i.test(n))
        || Object.keys(zip.files).find(n => /^xl\/worksheets\/sheet\d+\.xml$/i.test(n));
      if (!sheetName) return [];
      const xml = await zip.files[sheetName].async("string");
      const doc = new DOMParser().parseFromString(xml, "application/xml");
      const colRefToIdx = (ref) => {
        const letters = (ref || "").replace(/\d+/g, "").toUpperCase();
        let idx = 0;
        for (let i = 0; i < letters.length; i++) idx = idx * 26 + (letters.charCodeAt(i) - 64);
        return Math.max(0, idx - 1);
      };
      const lines = [];
      doc.querySelectorAll("sheetData > row").forEach(row => {
        const cells = [];
        row.querySelectorAll("c").forEach(c => {
          const ci = colRefToIdx(c.getAttribute("r"));
          const t = c.getAttribute("t");
          const vNode = c.querySelector("v");
          const isNode = c.querySelector("is t");
          let val = "";
          if (t === "s" && vNode) val = sharedStrings[parseInt(vNode.textContent, 10)] || "";
          else if (t === "inlineStr" && isNode) val = isNode.textContent || "";
          else if (vNode) val = vNode.textContent || "";
          cells[ci] = val;
        });
        if (cells.length) lines.push(cells.map(x => x == null ? "" : x).join("\t"));
      });
      return parseTabularOriginOrText(lines.join("\n"), file.name);
    } catch (e) {
      console.warn("XLSX parse error:", e);
      return [];
    }
  }

  // --------------------------------------------------------------------------
  // Spin & Valley Splitting / Polarization Computation Engine
  // --------------------------------------------------------------------------
  function _getActiveTicks(caseObj) {
    const preset = BZ_PRESETS[SV_STATE.bzPreset] || BZ_PRESETS.hex_mk_g_kp_m;
    if (caseObj && caseObj.detectedTicks && caseObj.detectedTicks.length >= 2 && SV_STATE.bzPreset !== "custom") {
      return caseObj.detectedTicks;
    }
    let fracs = preset.geoFrac;
    if (SV_STATE.spacingMode === "equal") fracs = preset.eqFrac;
    else if (SV_STATE.spacingMode === "auto" && caseObj && !caseObj.hasFracK && SV_STATE.bzPreset === "hex_mk_g_kp_m") {
      // Auto-detect whether VBM peak sits closer to x = 1/6 (exact reciprocal ratio) or x = 0.25 (equal segments)
      const testScore = (xTarget) => {
        const kIdx = _nearestKIndex(caseObj.kNorm, xTarget);
        const es = caseObj.bandsUp.map(b => b[kIdx]).filter(v => Number.isFinite(v) && v <= 0.08);
        return es.length ? Math.max(...es) : -999;
      };
      const sGeo = testScore(1 / 6);
      const sEq = testScore(0.25);
      fracs = sEq > sGeo + 0.04 ? preset.eqFrac : preset.geoFrac;
    }
    return preset.labels.map((label, i) => ({
      label,
      pos: fracs[i] != null ? fracs[i] : i / Math.max(1, preset.labels.length - 1),
      kIdx: caseObj ? _nearestKIndex(caseObj.kNorm, fracs[i] != null ? fracs[i] : 0) : 0
    }));
  }

  function _nearestKIndex(kNorm, targetPos) {
    let bestI = 0, bestD = Infinity;
    for (let i = 0; i < kNorm.length; i++) {
      const d = Math.abs(kNorm[i] - targetPos);
      if (d < bestD) { bestD = d; bestI = i; }
    }
    return bestI;
  }

  function _getReferenceBandIndices() {
    // Identify reference VBM & CBM band indices at the reference case (smallest |paramVal|, e.g. E = 0 V/Å)
    if (!SV_STATE.cases.length) return null;
    let refCase = SV_STATE.cases[0];
    let bestAbs = Math.abs(refCase.paramVal);
    SV_STATE.cases.forEach(c => {
      if (Math.abs(c.paramVal) < bestAbs) { bestAbs = Math.abs(c.paramVal); refCase = c; }
    });

    const v1Pos = SV_STATE.valley1Pos;
    const k1 = _nearestKIndex(refCase.kNorm, v1Pos);
    // Fermi threshold in the CURRENT plotted energy frame (handles both E-E_F=0 and Raw Absolute Energy!)
    const efPlotted = refCase.hasExplicitEf ? (refCase.efEv - (refCase._appliedShiftEv || 0)) : 0;
    const efTol = efPlotted + 0.05;

    if (refCase.ns >= 2 && refCase.bandsDn) {
      // Collinear spin-polarized: find highest occupied & lowest unoccupied in EACH spin channel at refCase
      const findEdgeCol = (bands) => {
        let vIdx = -1, vMax = -Infinity, cIdx = -1, cMin = Infinity;
        bands.forEach((b, bi) => {
          const e = b[k1];
          if (!Number.isFinite(e)) return;
          if (e <= efTol && e > vMax) { vMax = e; vIdx = bi; }
          if (e > efTol && e < cMin) { cMin = e; cIdx = bi; }
        });
        if (vIdx < 0) vIdx = Math.max(0, Math.floor(bands.length / 2) - 1);
        if (cIdx < 0) cIdx = Math.min(bands.length - 1, vIdx + 1);
        return { vIdx, cIdx };
      };
      const upE = findEdgeCol(refCase.bandsUp);
      const dnE = findEdgeCol(refCase.bandsDn);
      return {
        ns: 2,
        vUpIdx: upE.vIdx,
        vDnIdx: dnE.vIdx,
        cUpIdx: upE.cIdx,
        cDnIdx: dnE.cIdx
      };
    }

    // Non-collinear SOC or stacked Origin bands (all bands in bandsUp):
    // Find VBM doublet (top 2 bands <= Ef_tol) & CBM doublet (bottom 2 bands > Ef_tol)
    const nb = refCase.bandsUp.length;
    if (nb < 2) return null;

    // If electron count is known (e.g. CASTEP SOC: 1 electron per spinor band!), exact VBM = nelec - 1
    if (refCase.nelec && refCase.nelec >= 2 && refCase.nelec < nb) {
      const vTop = Math.round(refCase.nelec) - 1;
      return {
        ns: 1,
        vTopIdx: Math.min(nb - 1, Math.max(1, vTop)),
        vBotIdx: Math.min(nb - 2, Math.max(0, vTop - 1)),
        cBotIdx: Math.min(nb - 1, vTop + 1),
        cTopIdx: Math.min(nb - 1, vTop + 2)
      };
    }

    // Otherwise infer from energy gap closest to plotted Fermi level (or largest gap if unshifted without E_F)
    const eAtK1 = refCase.bandsUp.map((b, bi) => ({ bi, e: b[k1] })).filter(x => Number.isFinite(x.e));
    eAtK1.sort((a, b) => a.e - b.e);
    const hasNeg = eAtK1.some(x => x.e <= efTol);
    const hasPos = eAtK1.some(x => x.e > efTol);
    let splitPos = -1;
    if (hasNeg && hasPos) {
      for (let i = 0; i < eAtK1.length; i++) {
        if (eAtK1[i].e <= efTol) splitPos = i;
      }
    } else {
      // Unshifted raw eigenvalues (e.g. OriginPro AData around -60 eV):
      // Prefer a physically realistic fundamental band gap (0.05..10 eV) in the upper manifold
      // to avoid picking giant semicore gaps (>12 eV).
      let bestGap = -1;
      const startIdx = Math.floor(eAtK1.length * 0.35);
      for (let i = startIdx; i < eAtK1.length - 1; i++) {
        const g = eAtK1[i + 1].e - eAtK1[i].e;
        if (g >= 0.05 && g <= 10.0 && g > bestGap) { bestGap = g; splitPos = i; }
      }
      if (splitPos < 0) {
        let maxGap = -1;
        for (let i = Math.floor(eAtK1.length * 0.2); i < eAtK1.length - 1; i++) {
          const g = eAtK1[i + 1].e - eAtK1[i].e;
          if (g > maxGap) { maxGap = g; splitPos = i; }
        }
      }
    }
    if (splitPos < 1) splitPos = Math.min(eAtK1.length - 2, Math.max(1, Math.floor(eAtK1.length / 2) - 1));
    const vTopIdx = eAtK1[splitPos].bi;
    const vBotIdx = eAtK1[Math.max(0, splitPos - 1)].bi;
    const cBotIdx = eAtK1[Math.min(eAtK1.length - 1, splitPos + 1)].bi;
    const cTopIdx = eAtK1[Math.min(eAtK1.length - 1, splitPos + 2)].bi;
    return { ns: 1, vTopIdx, vBotIdx, cBotIdx, cTopIdx };
  }

  function _ensureRawBandsBackup() {
    // Guarantee every loaded case keeps lossless raw eV eigenvalues so switching
    // Fermi alignment modes ("native" | "ref_case" | "vbm_ref" | "raw") never mutates raw data!
    SV_STATE.cases.forEach(c => {
      if (!c.rawBandsUp && c.bandsUp) {
        c.rawBandsUp = c.bandsUp.map(b => b.slice());
      }
      if (!c.rawBandsDn && c.bandsDn) {
        c.rawBandsDn = c.bandsDn.map(b => b.slice());
      }
      if (!Number.isFinite(c.efNativeEv)) {
        c.efNativeEv = Number.isFinite(c.efEv) ? c.efEv : 0;
      }
      if (!Number.isFinite(c.efUpEv)) c.efUpEv = c.efNativeEv;
      if (!Number.isFinite(c.efDnEv)) c.efDnEv = c.efNativeEv;
      if (!c.efSource) c.efSource = c.hasExplicitEf ? "CASTEP .bands" : "Auto-Ref";
    });
  }

  function _getRefCase() {
    if (!SV_STATE.cases.length) return null;
    let refCase = SV_STATE.cases[0];
    let bestAbs = Math.abs(refCase.paramVal);
    SV_STATE.cases.forEach(c => {
      if (Math.abs(c.paramVal) < bestAbs) { bestAbs = Math.abs(c.paramVal); refCase = c; }
    });
    return refCase;
  }

  function _applyFermiAlignmentAndResolveCommonEf() {
    if (!SV_STATE.cases.length) return;
    _ensureRawBandsBackup();
    const refCase = _getRefCase();
    const mode = SV_STATE.fermiAlignMode || "native";

    // Helper: detect if a case's raw bands are unshifted raw eigenvalues without explicit E_F (e.g. OriginPro -60.76 eV)
    const _detectRefVbmRaw = (cObj) => {
      const k1 = _nearestKIndex(cObj.kNorm, SV_STATE.valley1Pos);
      const allPts = [];
      (cObj.rawBandsUp || []).forEach(b => { if (Number.isFinite(b[k1])) allPts.push(b[k1]); });
      (cObj.rawBandsDn || []).forEach(b => { if (Number.isFinite(b[k1])) allPts.push(b[k1]); });
      allPts.sort((a, b) => a - b);
      if (!allPts.length) return 0;
      // If nelec known, use exact VBM band index
      if (cObj.nelec && cObj.nelec >= 2) {
        if (cObj.ns >= 2 && cObj.rawBandsDn) {
          const nOcc = Math.max(0, Math.min(cObj.rawBandsUp.length - 1, Math.round(cObj.nelec / 2) - 1));
          const u = cObj.rawBandsUp[nOcc]?.[k1], d = cObj.rawBandsDn[nOcc]?.[k1];
          if (Number.isFinite(u) && Number.isFinite(d)) return Math.max(u, d);
        } else {
          const nOcc = Math.max(0, Math.min(cObj.rawBandsUp.length - 1, Math.round(cObj.nelec) - 1));
          const v = cObj.rawBandsUp[nOcc]?.[k1];
          if (Number.isFinite(v)) return v;
        }
      }
      // If straddling ref E_F (or 0), pick highest band <= ef + 0.05
      const efProbe = cObj.hasExplicitEf ? cObj.efNativeEv : 0;
      const below = allPts.filter(e => e <= efProbe + 0.05);
      const above = allPts.filter(e => e > efProbe + 0.05);
      if (below.length && above.length) return below[below.length - 1];
      // Unshifted raw table (e.g. -60.76 eV): find realistic fundamental gap (0.05..10 eV) in upper manifold
      let bestGap = -1, splitIdx = -1;
      const start = Math.floor(allPts.length * 0.35);
      for (let i = start; i < allPts.length - 1; i++) {
        const g = allPts[i + 1] - allPts[i];
        if (g >= 0.05 && g <= 10.0 && g > bestGap) { bestGap = g; splitIdx = i; }
      }
      if (splitIdx < 0) {
        let mg = -1;
        for (let i = Math.floor(allPts.length * 0.2); i < allPts.length - 1; i++) {
          const g = allPts[i + 1] - allPts[i];
          if (g > mg) { mg = g; splitIdx = i; }
        }
      }
      return splitIdx >= 0 ? allPts[splitIdx] : allPts[allPts.length - 1];
    };

    const refRawVbm = _detectRefVbmRaw(refCase);
    const refEf = refCase.hasExplicitEf ? refCase.efNativeEv : refRawVbm;

    // Check if dataset lacks explicit E_F and sits far from 0 (like raw Origin -60.76 eV)
    const refValsFlat = (refCase.rawBandsUp || []).flat().filter(Number.isFinite);
    const refMinRaw = refValsFlat.length ? Math.min(...refValsFlat) : -1;
    const refMaxRaw = refValsFlat.length ? Math.max(...refValsFlat) : 1;
    const isUnshiftedNoEf = !refCase.hasExplicitEf && (refMaxRaw < -1.5 || refMinRaw > 1.5);

    SV_STATE.cases.forEach(c => {
      let shiftUp = 0, shiftDn = 0;
      if (mode === "raw") {
        shiftUp = 0;
        shiftDn = 0;
      } else if (mode === "vbm_ref") {
        shiftUp = refRawVbm;
        shiftDn = refRawVbm;
      } else if (mode === "ref_case") {
        shiftUp = refEf;
        shiftDn = refEf;
      } else {
        // "native": each case shifted by its own CASTEP .bands / .castep Fermi level!
        if (c.hasExplicitEf) {
          shiftUp = c.efUpEv;
          shiftDn = c.efDnEv;
        } else if (isUnshiftedNoEf) {
          shiftUp = refRawVbm;
          shiftDn = refRawVbm;
          c._autoShifted = true;
        } else {
          shiftUp = 0;
          shiftDn = 0;
        }
      }
      c._appliedShiftEv = 0.5 * (shiftUp + shiftDn);
      c.efEv = c.hasExplicitEf ? c.efNativeEv : (isUnshiftedNoEf ? refRawVbm : (c.efNativeEv || 0));
      c.bandsUp = c.rawBandsUp.map(b => b.map(v => Number.isFinite(v) ? (v - shiftUp) : v));
      c.bandsDn = c.rawBandsDn ? c.rawBandsDn.map(b => b.map(v => Number.isFinite(v) ? (v - shiftDn) : v)) : null;
    });

    SV_STATE.energyAxisMode = mode === "raw" ? "raw" : (mode === "vbm_ref" ? "rel_vbm" : "rel_ef");
  }

  function _resolveCommonFermiLevelOnPlot() {
    // Computes the exact plotted Y coordinate (commonEfY) & crisp label for the Common Fermi Level indicator!
    if (!SV_STATE.cases.length) {
      SV_STATE.commonEfY = 0;
      SV_STATE.commonEfLabel = "E_F = 0.00 eV";
      return;
    }
    const refCase = _getRefCase();
    const refRes = SV_STATE.results.find(r => SV_STATE.cases[r.caseIdx] === refCase) || SV_STATE.results[0];
    const mode = SV_STATE.fermiAlignMode || "native";
    const linePos = SV_STATE.fermiLinePos || "zero";

    const refEfPlotted = refCase.efEv - (refCase._appliedShiftEv || 0);
    const meanEfPlotted = SV_STATE.cases.reduce((acc, c) => acc + (c.efEv - (c._appliedShiftEv || 0)), 0) / SV_STATE.cases.length;
    const meanEfNative = SV_STATE.cases.reduce((acc, c) => acc + (c.efEv || 0), 0) / SV_STATE.cases.length;

    let yVal = 0;
    let lbl = "E_F = 0.00 eV";

    if (linePos === "custom") {
      yVal = Number.isFinite(Number(SV_STATE.customFermiEv)) ? Number(SV_STATE.customFermiEv) : 0;
      lbl = `E_F = ${yVal >= 0 ? "+" : ""}${yVal.toFixed(3)} eV (custom)`;
    } else if (linePos === "ref_ef") {
      yVal = refEfPlotted;
      lbl = mode === "raw"
        ? `E_F(ref) = ${refCase.efEv.toFixed(3)} eV`
        : `E_F(ref) = ${yVal.toFixed(3)} eV (raw ${refCase.efEv.toFixed(2)} eV)`;
    } else if (linePos === "mean_ef") {
      yVal = meanEfPlotted;
      lbl = mode === "raw"
        ? `⟨E_F⟩ = ${meanEfNative.toFixed(3)} eV`
        : `⟨E_F⟩ = ${yVal.toFixed(3)} eV (raw ${meanEfNative.toFixed(2)} eV)`;
    } else if (linePos === "vbm" && refRes) {
      yVal = Math.max(refRes.vbmK, refRes.vbmKp);
      lbl = `E_F = VBM (${yVal.toFixed(3)} eV)`;
    } else if (linePos === "midgap" && refRes) {
      const vTop = Math.max(refRes.vbmK, refRes.vbmKp);
      const cBot = Math.min(refRes.cbmK, refRes.cbmKp);
      yVal = 0.5 * (vTop + cBot);
      lbl = `E_F = Mid-Gap (${yVal.toFixed(3)} eV)`;
    } else {
      // "zero": In raw mode, automatically place common E_F at Ref CASTEP E_F instead of off-screen 0!
      if (mode === "raw" && refCase.hasExplicitEf) {
        yVal = refCase.efEv;
        lbl = `E_F = ${yVal.toFixed(3)} eV`;
      } else {
        yVal = 0;
        lbl = refCase.hasExplicitEf
          ? `E_F = 0.00 eV (CASTEP ${refCase.efEv.toFixed(2)} eV)`
          : "E_F = 0.00 eV";
      }
    }
    SV_STATE.commonEfY = yVal;
    SV_STATE.commonEfLabel = lbl;
  }

  function _measureBandAtValley(bandArr, kNorm, centerPos, windowDk, mode, isValence) {
    const exactI = _nearestKIndex(kNorm, centerPos);
    if (mode === "exact" || windowDk <= 1e-6) {
      return { e: bandArr[exactI], kIdx: exactI, kPos: kNorm[exactI] };
    }
    let bestI = exactI;
    let bestE = bandArr[exactI];
    for (let i = 0; i < kNorm.length; i++) {
      if (Math.abs(kNorm[i] - centerPos) <= windowDk) {
        const ev = bandArr[i];
        if (!Number.isFinite(ev)) continue;
        if (isValence ? (ev > bestE) : (ev < bestE)) {
          bestE = ev;
          bestI = i;
        }
      }
    }
    return { e: bestE, kIdx: bestI, kPos: kNorm[bestI] };
  }

  function recomputeAllSpinValleyMetrics() {
    if (!SV_STATE.cases.length) {
      SV_STATE.results = [];
      return;
    }

    _applyFermiAlignmentAndResolveCommonEf();
    const refIndices = _getReferenceBandIndices();
    const T = Math.max(1, Number(SV_STATE.temperatureK) || 300);
    const twoKbT = 2 * KB_EV * T;

    // Resolve Valley 1 & Valley 2 positions from detected ticks of ref case (if not manually overridden)
    const v1Pos = SV_STATE.valley1Pos;
    const v2Pos = SV_STATE.valley2Pos;
    const win = SV_STATE.searchMode === "extremum" ? Math.max(0, Number(SV_STATE.searchWindow) || 0) : 0;

    SV_STATE.results = SV_STATE.cases.map((c, idx) => {
      const kNorm = c.kNorm;
      let v1Up, v1Dn, c1Up, c1Dn;
      let v2Up, v2Dn, c2Up, c2Dn;
      let v1Kpos = v1Pos, v2Kpos = v2Pos;
      let bandIndicesUsed = {};

      if (c.ns >= 2 && c.bandsDn) {
        // Explicit spin-up & spin-down channels (Collinear)
        let vuIdx = refIndices ? refIndices.vUpIdx : 0;
        let vdIdx = refIndices ? refIndices.vDnIdx : 0;
        let cuIdx = refIndices ? refIndices.cUpIdx : 1;
        let cdIdx = refIndices ? refIndices.cDnIdx : 1;

        if (SV_STATE.edgeTrackMode === "strict_ef") {
          const k1 = _nearestKIndex(kNorm, v1Pos);
          const findCol = (bs) => {
            let vi = 0, vmax = -Infinity, ci = bs.length - 1, cmin = Infinity;
            bs.forEach((b, bi) => {
              if (b[k1] <= 0.05 && b[k1] > vmax) { vmax = b[k1]; vi = bi; }
              if (b[k1] > 0.05 && b[k1] < cmin) { cmin = b[k1]; ci = bi; }
            });
            return { vi, ci };
          };
          const u = findCol(c.bandsUp), d = findCol(c.bandsDn);
          vuIdx = u.vi; cuIdx = u.ci; vdIdx = d.vi; cdIdx = d.ci;
        } else if (SV_STATE.edgeTrackMode === "manual" && SV_STATE.manualVbmIdx >= 0) {
          vuIdx = vdIdx = Math.min(c.bandsUp.length - 1, SV_STATE.manualVbmIdx);
          cuIdx = cdIdx = Math.min(c.bandsUp.length - 1, SV_STATE.manualCbmIdx >= 0 ? SV_STATE.manualCbmIdx : vuIdx + 1);
        }

        const mV1u = _measureBandAtValley(c.bandsUp[vuIdx], kNorm, v1Pos, win, SV_STATE.searchMode, true);
        const mV1d = _measureBandAtValley(c.bandsDn[vdIdx], kNorm, v1Pos, win, SV_STATE.searchMode, true);
        const mC1u = _measureBandAtValley(c.bandsUp[cuIdx], kNorm, v1Pos, win, SV_STATE.searchMode, false);
        const mC1d = _measureBandAtValley(c.bandsDn[cdIdx], kNorm, v1Pos, win, SV_STATE.searchMode, false);

        const mV2u = _measureBandAtValley(c.bandsUp[vuIdx], kNorm, v2Pos, win, SV_STATE.searchMode, true);
        const mV2d = _measureBandAtValley(c.bandsDn[vdIdx], kNorm, v2Pos, win, SV_STATE.searchMode, true);
        const mC2u = _measureBandAtValley(c.bandsUp[cuIdx], kNorm, v2Pos, win, SV_STATE.searchMode, false);
        const mC2d = _measureBandAtValley(c.bandsDn[cdIdx], kNorm, v2Pos, win, SV_STATE.searchMode, false);

        v1Up = mV1u.e; v1Dn = mV1d.e; c1Up = mC1u.e; c1Dn = mC1d.e;
        v2Up = mV2u.e; v2Dn = mV2d.e; c2Up = mC2u.e; c2Dn = mC2d.e;
        v1Kpos = mV1u.kPos; v2Kpos = mV2u.kPos;
        bandIndicesUsed = { vuIdx, vdIdx, cuIdx, cdIdx };
      } else {
        // Non-collinear SOC / OriginPro stacked bands (doublet pairs in bandsUp)
        const nb = c.bandsUp.length;
        let vt = refIndices ? refIndices.vTopIdx : Math.max(1, Math.floor(nb / 2) - 1);
        let vb = refIndices ? refIndices.vBotIdx : Math.max(0, vt - 1);
        let cb = refIndices ? refIndices.cBotIdx : Math.min(nb - 1, vt + 1);
        let ct = refIndices ? refIndices.cTopIdx : Math.min(nb - 1, cb + 1);

        if (SV_STATE.edgeTrackMode === "strict_ef") {
          const k1 = _nearestKIndex(kNorm, v1Pos);
          const sorted = c.bandsUp.map((b, bi) => ({ bi, e: b[k1] })).filter(x => Number.isFinite(x.e)).sort((a, b) => a.e - b.e);
          let sp = -1;
          for (let i = 0; i < sorted.length; i++) if (sorted[i].e <= 0.05) sp = i;
          if (sp >= 1) {
            vt = sorted[sp].bi;
            vb = sorted[sp - 1].bi;
            cb = sorted[Math.min(sorted.length - 1, sp + 1)].bi;
            ct = sorted[Math.min(sorted.length - 1, sp + 2)].bi;
          }
        } else if (SV_STATE.edgeTrackMode === "manual" && SV_STATE.manualVbmIdx >= 1) {
          vt = Math.min(nb - 1, SV_STATE.manualVbmIdx);
          vb = Math.max(0, vt - 1);
          cb = Math.min(nb - 1, SV_STATE.manualCbmIdx >= 0 ? SV_STATE.manualCbmIdx : vt + 1);
          ct = Math.min(nb - 1, cb + 1);
        } else {
          // Safe clamp if this case has slightly different total band count
          vt = Math.min(nb - 1, Math.max(1, vt));
          vb = Math.min(nb - 2, Math.max(0, vb));
          cb = Math.min(nb - 1, Math.max(0, cb));
          ct = Math.min(nb - 1, Math.max(0, ct));
        }

        const mV1a = _measureBandAtValley(c.bandsUp[vt], kNorm, v1Pos, win, SV_STATE.searchMode, true);
        const mV1b = _measureBandAtValley(c.bandsUp[vb], kNorm, v1Pos, win, SV_STATE.searchMode, true);
        const mC1a = _measureBandAtValley(c.bandsUp[cb], kNorm, v1Pos, win, SV_STATE.searchMode, false);
        const mC1b = _measureBandAtValley(c.bandsUp[ct], kNorm, v1Pos, win, SV_STATE.searchMode, false);

        const mV2a = _measureBandAtValley(c.bandsUp[vt], kNorm, v2Pos, win, SV_STATE.searchMode, true);
        const mV2b = _measureBandAtValley(c.bandsUp[vb], kNorm, v2Pos, win, SV_STATE.searchMode, true);
        const mC2a = _measureBandAtValley(c.bandsUp[cb], kNorm, v2Pos, win, SV_STATE.searchMode, false);
        const mC2b = _measureBandAtValley(c.bandsUp[ct], kNorm, v2Pos, win, SV_STATE.searchMode, false);

        // Assign spin-up (red) / spin-down (blue) respecting spin-valley locking (K <-> -K):
        // If explicit <Sz> projections exist (e.g. PROCAR), use exact sign of <Sz>!
        // Otherwise use canonical TMD/Janus spin-valley locking: at K top VBM = spin-up, at K' (-K) top VBM = spin-down!
        const szAt = (bIdx, kIdx) => (c.szProj && c.szProj[bIdx] && Number.isFinite(c.szProj[bIdx][kIdx])) ? c.szProj[bIdx][kIdx] : null;
        const szV1a = szAt(vt, mV1a.kIdx);
        const szV2a = szAt(vt, mV2a.kIdx);
        const szC1a = szAt(cb, mC1a.kIdx);
        const szC2a = szAt(cb, mC2a.kIdx);

        const v1Hi = Math.max(mV1a.e, mV1b.e), v1Lo = Math.min(mV1a.e, mV1b.e);
        const v2Hi = Math.max(mV2a.e, mV2b.e), v2Lo = Math.min(mV2a.e, mV2b.e);
        const c1Lo = Math.min(mC1a.e, mC1b.e), c1Hi = Math.max(mC1a.e, mC1b.e);
        const c2Lo = Math.min(mC2a.e, mC2b.e), c2Hi = Math.max(mC2a.e, mC2b.e);

        if (szV1a !== null && szV2a !== null) {
          v1Up = szV1a >= 0 ? mV1a.e : mV1b.e;
          v1Dn = szV1a >= 0 ? mV1b.e : mV1a.e;
          v2Up = szV2a >= 0 ? mV2a.e : mV2b.e;
          v2Dn = szV2a >= 0 ? mV2b.e : mV2a.e;
        } else {
          // Raw band files do not carry spin projections: ALWAYS sort cleanly as Upper band (higher E) & Lower band (lower E)!
          v1Up = v1Hi; v1Dn = v1Lo;
          v2Up = v2Hi; v2Dn = v2Lo;
        }
        if (szC1a !== null && szC2a !== null) {
          c1Up = szC1a >= 0 ? mC1a.e : mC1b.e;
          c1Dn = szC1a >= 0 ? mC1b.e : mC1a.e;
          c2Up = szC2a >= 0 ? mC2a.e : mC2b.e;
          c2Dn = szC2a >= 0 ? mC2b.e : mC2a.e;
        } else {
          c1Up = c1Hi; c1Dn = c1Lo;
          c2Up = c2Hi; c2Dn = c2Lo;
        }
        v1Kpos = mV1a.kPos;
        v2Kpos = mV2a.kPos;
        bandIndicesUsed = { vt, vb, cb, ct };
      }

      // Energy-ordered Upper / Lower band edge pairs at both valleys (always Upper >= Lower)
      const v1HiE = Math.max(v1Up, v1Dn), v1LoE = Math.min(v1Up, v1Dn);
      const v2HiE = Math.max(v2Up, v2Dn), v2LoE = Math.min(v2Up, v2Dn);
      const c1HiE = Math.max(c1Up, c1Dn), c1LoE = Math.min(c1Up, c1Dn);
      const c2HiE = Math.max(c2Up, c2Dn), c2LoE = Math.min(c2Up, c2Dn);

      const vbmK = v1HiE;
      const vbmKp = v2HiE;
      const cbmK = c1LoE;
      const cbmKp = c2LoE;

      // Signed Spin Splittings (meV): E_up - E_dn
      const dSpinVK = (v1Up - v1Dn) * 1000;
      const dSpinVKp = (v2Up - v2Dn) * 1000;
      const dSpinCK = (c1Up - c1Dn) * 1000;
      const dSpinCKp = (c2Up - c2Dn) * 1000;

      // Magnitudes |ΔE_K|, |ΔE_-K| (meV)
      const absSpinVK = Math.abs(dSpinVK);
      const absSpinVKp = Math.abs(dSpinVKp);
      const absSpinCK = Math.abs(dSpinCK);
      const absSpinCKp = Math.abs(dSpinCKp);

      // Valley Splittings (meV): E(K) - E(K')
      const dValleyV = (vbmK - vbmKp) * 1000;
      const dValleyC = (cbmK - cbmKp) * 1000;
      const gapK = cbmK - vbmK;
      const gapKp = cbmKp - vbmKp;
      const dValleyOpt = (gapK - gapKp) * 1000;

      // Thermal Valley Polarization P_v(T) (%) = tanh(ΔE_valley / 2k_B T) * 100
      const pValleyV = Math.tanh((vbmK - vbmKp) / twoKbT) * 100;
      const pValleyC = Math.tanh((cbmKp - cbmK) / twoKbT) * 100;

      // Valley Splitting Asymmetry (%) — exact even without spin projections: (|ΔE_K| - |ΔE_K'|) / (|ΔE_K| + |ΔE_K'|)
      const pSpinVK = Math.tanh((v1HiE - v1LoE) / twoKbT) * 100;
      const pSpinVKp = Math.tanh((v2HiE - v2LoE) / twoKbT) * 100;
      const spinSumDenom = absSpinVK + absSpinVKp;
      const pSpinNetAsym = spinSumDenom > 1e-4 ? ((absSpinVK - absSpinVKp) / spinSumDenom) * 100 : 0;

      return {
        caseIdx: idx,
        paramVal: c.paramVal,
        paramLabel: c.paramLabel,
        sourceFile: c.sourceFile,
        efNativeEv: Number.isFinite(c.efNativeEv) ? c.efNativeEv : (c.efEv || 0),
        efSource: c.efSource || "",
        hasExplicitEf: Boolean(c.hasExplicitEf),
        v1Kpos, v2Kpos,
        v1Up, v1Dn, c1Up, c1Dn,
        v2Up, v2Dn, c2Up, c2Dn,
        v1Hi: v1HiE, v1Lo: v1LoE, c1Hi: c1HiE, c1Lo: c1LoE,
        v2Hi: v2HiE, v2Lo: v2LoE, c2Hi: c2HiE, c2Lo: c2LoE,
        vbmK, vbmKp, cbmK, cbmKp,
        gapK, gapKp,
        dSpinVK, dSpinVKp, dSpinCK, dSpinCKp,
        absSpinVK, absSpinVKp, absSpinCK, absSpinCKp,
        dValleyV, dValleyC, dValleyOpt,
        pValleyV, pValleyC, pSpinVK, pSpinVKp, pSpinNetAsym,
        crossesFermi: false,
        regime: "TRS Valley-Spin Locked",
        bandIndicesUsed
      };
    });

    // Resolve Common Fermi Level Y-position and classify Fermi-crossing / Stoner regimes against it!
    _resolveCommonFermiLevelOnPlot();
    const efY = SV_STATE.commonEfY;
    SV_STATE.results.forEach(r => {
      const crosses = (r.vbmK > efY + 0.015 || r.vbmKp > efY + 0.015 || r.cbmK < efY - 0.015 || r.cbmKp < efY - 0.015);
      r.crossesFermi = crosses;
      if (crosses) {
        r.regime = Math.abs(r.dValleyV) > 5 ? "Metallic + Valley Polarized" : "Metallic / Stoner Phase";
      } else if (Math.abs(r.dValleyV) > 5 || Math.abs(r.dValleyC) > 5) {
        r.regime = "Ferrovalley Polarized";
      } else {
        r.regime = "TRS Valley-Spin Locked";
      }
    });
  }

  // --------------------------------------------------------------------------
  // Realistic Built-In Demo Generator (Janus MoSSe under E_z = -2.0 .. +2.0 V/Å)
  // Matches both Image 2 (M-K-Γ-K'-M TMD bands) & Image 3 (Stoner transition)!
  // --------------------------------------------------------------------------
  window.loadSpinValleyDemo = function () {
    const eFields = [];
    for (let i = -10; i <= 10; i++) eFields.push(Math.round(i * 0.2 * 10) / 10);
    // Add dense points near ±0.9 .. ±1.0 V/Å for the Stoner transition
    [-1.1, -0.9, 0.9, 1.1].forEach(v => { if (!eFields.includes(v)) eFields.push(v); });
    eFields.sort((a, b) => a - b);

    const nk = 121;
    const kNorm = Array.from({ length: nk }, (_, i) => i / (nk - 1));
    // M (0) -> K (1/6) -> Γ (1/2) -> K' (5/6) -> M (1)
    const xK = 1 / 6, xG = 0.5, xKp = 5 / 6;

    SV_STATE.cases = eFields.map((Ez, idx) => {
      // Realistic Janus MoSSe Stoner + Valley Zeeman physics matching user's Image 2 & Image 3:
      const absE = Math.abs(Ez);
      const stonerOn = absE > 0.85 ? 1 / (1 + Math.exp(-(absE - 0.95) * 16)) : 0;
      const signE = Ez >= 0 ? 1 : -1;

      // VBM spin-up & spin-down at K and K' (in eV relative to E_F = 0)
      const baseSocV = 0.168; // 168 meV SOC splitting at K (MoSSe!)
      const stonerShiftV = stonerOn * (0.105 + 0.095 * (absE - 0.95));
      const valleyZeemanV = stonerOn * (0.045 + 0.03 * (absE - 0.95)) * signE;

      // At K: spin-up top (~0 eV -> rises to +0.20 eV), spin-down lower (-0.168 -> -0.05 eV)
      const eVK_up = 0.0 + stonerShiftV + 0.5 * valleyZeemanV - (absE > 0.9 && absE < 1.15 ? 0.015 : 0);
      const eVK_dn = -baseSocV + stonerOn * (0.10 + 0.025 * (absE - 0.95)) - 0.35 * valleyZeemanV;

      // At K' (-K): spin-down on top (0 -> +0.13 eV), spin-up lower (-0.168 -> +0.03 eV)
      const eVKp_dn = 0.0 + stonerShiftV * 0.72 - 0.5 * valleyZeemanV - (absE > 0.9 && absE < 1.15 ? 0.015 : 0);
      const eVKp_up = -baseSocV + stonerOn * (0.12 + 0.075 * (absE - 0.95)) + 0.35 * valleyZeemanV;

      // CBM at K & K' (~1.45 -> 1.62 eV)
      const baseSocC = 0.016; // 16 meV CBM SOC splitting
      const cbmShift = stonerOn * (0.07 + 0.065 * (absE - 0.95)) - (absE > 0.85 && absE < 1.25 ? 0.025 : 0);
      const valleyZeemanC = stonerOn * (0.028 + 0.02 * (absE - 0.95)) * signE;

      const eCK_up = 1.448 + cbmShift - 0.5 * valleyZeemanC;
      const eCK_dn = 1.448 + baseSocC + cbmShift + 0.45 * valleyZeemanC;
      const eCKp_dn = 1.448 + cbmShift + 0.5 * valleyZeemanC;
      const eCKp_up = 1.448 + baseSocC + cbmShift - 0.45 * valleyZeemanC;

      // Construct realistic smooth 2D TMD dispersion curves along M - K - Γ - K' - M
      const makeBand = (eK, eKp, eG, eM, isVal) => kNorm.map(x => {
        if (isVal) {
          // Gaussian/cosine peaks at K, K' and Rashba double-humped pocket at Γ
          const gK = Math.exp(-Math.pow((x - xK) / 0.105, 2));
          const gKp = Math.exp(-Math.pow((x - xKp) / 0.105, 2));
          const gG = Math.exp(-Math.pow((x - xG) / 0.115, 2)) * (1 - 0.16 * Math.exp(-Math.pow((x - xG) / 0.035, 2)));
          const base = eM;
          return base + (eK - base) * gK + (eKp - base) * gKp + (eG - base) * gG;
        }
        // Conduction band minima at K, K', Q-pocket shoulder near M, high barrier at Γ
        const dK = Math.pow((x - xK) / 0.085, 2);
        const dKp = Math.pow((x - xKp) / 0.085, 2);
        const wellK = Math.exp(-dK);
        const wellKp = Math.exp(-dKp);
        const ceil = 3.2;
        const mDip = 0.65 * (Math.exp(-Math.pow(x / 0.11, 2)) + Math.exp(-Math.pow((x - 1) / 0.11, 2)));
        return ceil - mDip - (ceil - eK) * wellK - (ceil - eKp) * wellKp;
      });

      const bandsUp = [
        makeBand(eVK_up - 0.95, eVKp_up - 0.95, -1.15, -2.05, true), // deeper valence
        makeBand(eVK_up, eVKp_up, -0.06 + stonerShiftV * 0.4, -1.05, true), // VBM spin-up
        makeBand(eCK_up, eCKp_up, 2.85, 2.05, false), // CBM spin-up
        makeBand(eCK_up + 0.72, eCKp_up + 0.72, 3.35, 2.75, false)
      ];
      const bandsDn = [
        makeBand(eVK_dn - 0.95, eVKp_dn - 0.95, -1.22, -2.10, true),
        makeBand(eVK_dn, eVKp_dn, -0.08 + stonerShiftV * 0.35, -1.08, true), // VBM spin-down
        makeBand(eCK_dn, eCKp_dn, 2.88, 2.08, false), // CBM spin-down
        makeBand(eCK_dn + 0.74, eCKp_dn + 0.74, 3.38, 2.78, false)
      ];

      const efNativeEv = Number((-2.415 + 0.085 * Ez - stonerOn * 0.04).toFixed(4));
      const rawBandsUp = bandsUp.map(b => b.map(v => v + efNativeEv));
      const rawBandsDn = bandsDn.map(b => b.map(v => v + efNativeEv));

      return {
        id: `demo_ez_${idx}`,
        isDemo: true,
        label: `${Ez >= 0 ? "+" : ""}${Ez.toFixed(1)} V/Å`,
        sourceFile: `Demo_Janus_MoSSe_Ez_${Ez.toFixed(1)}.bands`,
        format: "Demo (CASTEP Janus MoSSe)",
        paramVal: Ez,
        paramLabel: `${Ez.toFixed(1)}`,
        hasFracK: false,
        ns: 2,
        nelec: 26,
        efEv: efNativeEv,
        efNativeEv,
        efUpEv: efNativeEv,
        efDnEv: efNativeEv,
        efSource: "CASTEP .bands",
        hasExplicitEf: true,
        kNorm,
        kFrac: null,
        rawBandsUp,
        rawBandsDn,
        bandsUp,
        bandsDn,
        szProj: null,
        detectedTicks: [
          { label: "M", pos: 0, kIdx: 0 },
          { label: "K", pos: 1 / 6, kIdx: 20 },
          { label: "Γ", pos: 0.5, kIdx: 60 },
          { label: "K'", pos: 5 / 6, kIdx: 100 },
          { label: "M", pos: 1, kIdx: 120 }
        ],
        meta: { formula: "Janus MoSSe", efield: [0, 0, Ez], isSoc: true, isCollinear: true }
      };
    });

    SV_STATE.bzPreset = "hex_mk_g_kp_m";
    SV_STATE.valley1Pos = 1 / 6;
    SV_STATE.valley2Pos = 5 / 6;
    SV_STATE.valley1Label = "K";
    SV_STATE.valley2Label = "K'";
    SV_STATE.paramName = "Electric field";
    SV_STATE.paramUnit = "V/Å";
    SV_STATE.sortMode = "param_asc";
    SV_STATE.activeCaseIdx = SV_STATE.cases.findIndex(c => Math.abs(c.paramVal) < 1e-6);
    if (SV_STATE.activeCaseIdx < 0) SV_STATE.activeCaseIdx = 0;

    _syncControlsFromState();
    recomputeAllSpinValleyMetrics();
    renderSpinValleyAll();
    _notify("✨ Loaded Demo: Janus MoSSe Electric Field Sweep (−2.0 to +2.0 V/Å, 25 cases)!", "success");
  };

  // --------------------------------------------------------------------------
  // File, Folder, OriginPro, & Quick-Paste Ingestion Handlers
  // --------------------------------------------------------------------------
  function _svCaseNameForSort(c) {
    return String(c?.sourceFile || c?.label || "").replace(/^.*[\\/]/, "");
  }

  function _svApplySortCases(mode) {
    const m = mode || SV_STATE.sortMode || "manual";
    SV_STATE.sortMode = m;
    const activeCase = SV_STATE.cases[SV_STATE.activeCaseIdx] || null;
    if (m === "param_asc") {
      SV_STATE.cases.sort((a, b) => (a.paramVal - b.paramVal) || _svCaseNameForSort(a).localeCompare(_svCaseNameForSort(b), undefined, { numeric: true, sensitivity: "base" }));
    } else if (m === "param_desc") {
      SV_STATE.cases.sort((a, b) => (b.paramVal - a.paramVal) || _svCaseNameForSort(b).localeCompare(_svCaseNameForSort(a), undefined, { numeric: true, sensitivity: "base" }));
    } else if (m === "name_asc") {
      SV_STATE.cases.sort((a, b) => _svCaseNameForSort(a).localeCompare(_svCaseNameForSort(b), undefined, { numeric: true, sensitivity: "base" }));
    } else if (m === "name_desc") {
      SV_STATE.cases.sort((a, b) => _svCaseNameForSort(b).localeCompare(_svCaseNameForSort(a), undefined, { numeric: true, sensitivity: "base" }));
    }
    if (activeCase) {
      const ni = SV_STATE.cases.indexOf(activeCase);
      if (ni >= 0) SV_STATE.activeCaseIdx = ni;
    }
  }

  function _svSyncSortButtonsUI() {
    const m = SV_STATE.sortMode || "manual";
    const bParam = document.getElementById("sv-sort-param-btn");
    const bName = document.getElementById("sv-sort-name-btn");
    const badge = document.getElementById("sv-sort-badge");
    if (bParam) {
      const isP = m === "param_asc" || m === "param_desc";
      bParam.classList.toggle("active", isP);
      bParam.innerHTML = m === "param_desc" ? "⇅ X / Case ↓" : (m === "param_asc" ? "⇅ X / Case ↑" : "⇅ Sort by X");
    }
    if (bName) {
      const isN = m === "name_asc" || m === "name_desc";
      bName.classList.toggle("active", isN);
      bName.innerHTML = m === "name_desc" ? "🔤 Name Z→A" : (m === "name_asc" ? "🔤 Name A→Z" : "🔤 Sort by Name");
    }
    if (badge) {
      const labels = {
        manual: "⋮⋮ Manual Order",
        param_asc: "Sorted: X ↑",
        param_desc: "Sorted: X ↓",
        name_asc: "Sorted: Name A→Z",
        name_desc: "Sorted: Name Z→A"
      };
      badge.textContent = labels[m] || "⋮⋮ Manual Order";
    }
  }

  window.sortSpinValleyCases = function (kindOrMode) {
    const cur = SV_STATE.sortMode || "manual";
    let next = kindOrMode;
    if (kindOrMode === "param") next = (cur === "param_asc") ? "param_desc" : "param_asc";
    else if (kindOrMode === "name") next = (cur === "name_asc") ? "name_desc" : "name_asc";
    _svApplySortCases(next);
    _syncControlsFromState();
    recomputeAllSpinValleyMetrics();
    renderSpinValleyAll();
  };

  window.reorderSpinValleyCase = function (fromIdx, toIdx) {
    const arr = SV_STATE.cases;
    if (!arr || fromIdx < 0 || fromIdx >= arr.length || toIdx < 0 || toIdx >= arr.length || fromIdx === toIdx) return;
    const activeCase = arr[SV_STATE.activeCaseIdx] || null;
    const [moved] = arr.splice(fromIdx, 1);
    arr.splice(toIdx, 0, moved);
    SV_STATE.sortMode = "manual";
    if (activeCase) {
      const ni = arr.indexOf(activeCase);
      if (ni >= 0) SV_STATE.activeCaseIdx = ni;
    }
    _syncControlsFromState();
    recomputeAllSpinValleyMetrics();
    renderSpinValleyAll();
  };

  window._svRowDragStart = function (ev, idx) {
    if (ev.target && ev.target.closest("input, button, select, a")) {
      ev.preventDefault();
      return;
    }
    SV_STATE.dragSrcIdx = idx;
    if (ev.dataTransfer) {
      ev.dataTransfer.effectAllowed = "move";
      ev.dataTransfer.setData("text/plain", String(idx));
    }
    if (ev.currentTarget) ev.currentTarget.classList.add("pd-row-dragging");
  };
  window._svRowDragOver = function (ev, idx) {
    if (SV_STATE.dragSrcIdx < 0 || SV_STATE.dragSrcIdx === idx) return;
    ev.preventDefault();
    if (ev.dataTransfer) ev.dataTransfer.dropEffect = "move";
    const tr = ev.currentTarget;
    if (!tr) return;
    const rect = tr.getBoundingClientRect();
    const above = (ev.clientY - rect.top) < rect.height * 0.5;
    tr.classList.toggle("pd-drop-above", above);
    tr.classList.toggle("pd-drop-below", !above);
  };
  window._svRowDragLeave = function (ev) {
    if (ev.currentTarget) ev.currentTarget.classList.remove("pd-drop-above", "pd-drop-below");
  };
  window._svRowDrop = function (ev, targetIdx) {
    ev.preventDefault();
    const tr = ev.currentTarget;
    const fromIdx = SV_STATE.dragSrcIdx;
    SV_STATE.dragSrcIdx = -1;
    let dropBelow = false;
    if (tr) {
      dropBelow = tr.classList.contains("pd-drop-below");
      tr.classList.remove("pd-drop-above", "pd-drop-below");
    }
    if (fromIdx < 0 || fromIdx === targetIdx) return;
    let dest = dropBelow ? (fromIdx < targetIdx ? targetIdx : targetIdx + 1) : (fromIdx < targetIdx ? targetIdx - 1 : targetIdx);
    dest = Math.max(0, Math.min(SV_STATE.cases.length - 1, dest));
    window.reorderSpinValleyCase(fromIdx, dest);
  };
  window._svRowDragEnd = function () {
    SV_STATE.dragSrcIdx = -1;
    document.querySelectorAll("#sv-results-tbody tr").forEach(r => r.classList.remove("pd-row-dragging", "pd-drop-above", "pd-drop-below"));
  };

  async function loadSpinValleyFiles(fileList, append = true) {
    const files = Array.from(fileList || []);
    if (!files.length) return;

    // Group companion CASTEP files (.castep Fermi level & magnetism, .cell EXTERNAL_EFIELD) by folder AND seed!
    const folderMeta = new Map();
    const seedMeta = new Map();
    const _seedKey = (dir, fname) => {
      const stem = String(fname || "").replace(/\.(bands|castep|cell|param)$/i, "").replace(/_(bandstr|dos|optics|efield|phonon)$/i, "").toLowerCase();
      return `${dir.toLowerCase()}::${stem}`;
    };
    for (const f of files) {
      const rel = (f.webkitRelativePath || f.name).replace(/\\/g, "/");
      const dir = rel.includes("/") ? rel.slice(0, rel.lastIndexOf("/")) : "";
      const sk = _seedKey(dir, f.name);
      if (/\.cell$/i.test(f.name)) {
        try {
          const txt = await f.text();
          const m = txt.match(/%BLOCK\s+EXTERNAL_EFIELD[\s\S]*?([+-]?[\d.eE+-]+)\s+([+-]?[\d.eE+-]+)\s+([+-]?[\d.eE+-]+)[\s\S]*?%ENDBLOCK\s+EXTERNAL_EFIELD/i);
          if (m) {
            const efVec = [parseFloat(m[1]), parseFloat(m[2]), parseFloat(m[3])];
            folderMeta.set(dir, { ...(folderMeta.get(dir) || {}), efield: efVec });
            seedMeta.set(sk, { ...(seedMeta.get(sk) || {}), efield: efVec });
          }
        } catch (_) {}
      } else if (/\.castep$/i.test(f.name)) {
        try {
          const txt = await f.text();
          const cm = parseCastepOutputMeta(txt);
          if (Object.keys(cm).length) {
            folderMeta.set(dir, { ...(folderMeta.get(dir) || {}), ...cm });
            seedMeta.set(sk, { ...(seedMeta.get(sk) || {}), ...cm });
          }
        } catch (_) {}
      }
    }

    const loaded = [];
    const unsupportedOpju = [];

    for (const f of files) {
      const rel = (f.webkitRelativePath || f.name).replace(/\\/g, "/");
      const dir = rel.includes("/") ? rel.slice(0, rel.lastIndexOf("/")) : "";
      const sk = _seedKey(dir, f.name);
      const compMeta = { ...(folderMeta.get(dir) || {}), ...(seedMeta.get(sk) || {}) };
      const nameL = f.name.toLowerCase();

      if (nameL.endsWith(".opju") || nameL.endsWith(".opj")) {
        const res = await parseOriginProjectFile(f);
        if (res.length) loaded.push(...res);
        else unsupportedOpju.push(f.name);
      } else if (nameL.endsWith(".xlsx")) {
        const res = await parseXlsxFile(f);
        if (res.length) loaded.push(...res);
      } else if (nameL.endsWith(".bands")) {
        const txt = await f.text();
        const c = parseCastepBands(txt, rel, compMeta);
        if (c) loaded.push(c);
      } else if (nameL === "eigenval" || nameL.endsWith(".eigenval") || nameL.includes("eigenval")) {
        const txt = await f.text();
        const c = parseVaspEigenval(txt, rel, 0);
        if (c) loaded.push(c);
      } else if (/\.(csv|tsv|txt|dat|gnu|out)$/i.test(nameL) && !/\.(castep|cell|param|bib|cif)$/i.test(nameL)) {
        const txt = await f.text();
        // Auto-detect CASTEP .bands disguised as .txt or VASP EIGENVAL
        if (/Number of k-points/i.test(txt) && /K-point\s+1\s+/i.test(txt)) {
          const c = parseCastepBands(txt, rel, compMeta);
          if (c) loaded.push(c);
        } else {
          const res = parseTabularOriginOrText(txt, rel);
          if (res.length) loaded.push(...res);
        }
      }
    }

    if (!loaded.length) {
      // Check if user added companion .castep/.cell files for already-loaded .bands cases!
      if ((seedMeta.size || folderMeta.size) && SV_STATE.cases.length) {
        let enriched = 0;
        SV_STATE.cases.forEach(c => {
          const sk = _seedKey("", _svCaseNameForSort(c));
          const cm = seedMeta.get(sk) || (SV_STATE.cases.length === 1 ? [...folderMeta.values()][0] : null);
          if (cm) {
            if (Number.isFinite(cm.efCastepEv)) {
              c.efNativeEv = cm.efCastepEv;
              c.efUpEv = Number.isFinite(cm.efUpCastepEv) ? cm.efUpCastepEv : cm.efCastepEv;
              c.efDnEv = Number.isFinite(cm.efDnCastepEv) ? cm.efDnCastepEv : cm.efCastepEv;
              c.efEv = cm.efCastepEv;
              c.efSource = ".bands + .castep";
              c.hasExplicitEf = true;
              enriched++;
            }
            if (cm.efield && Array.isArray(cm.efield) && Number.isFinite(cm.efield[2])) {
              c.paramVal = Math.round(cm.efield[2] * 1e5) / 1e5;
              c.paramLabel = String(c.paramVal);
              enriched++;
            }
          }
        });
        if (enriched) {
          _syncControlsFromState();
          recomputeAllSpinValleyMetrics();
          renderSpinValleyAll();
          _notify(`✅ Linked companion CASTEP metadata (E_F / E-field) to loaded band structure(s)!`, "success");
          return;
        }
      }
      if (unsupportedOpju.length) {
        _notify(`⚠️ "${unsupportedOpju[0]}" uses compressed OriginPro 2024+ internal XML blocks. Quick 2-second tip: in OriginPro press Ctrl+A → Ctrl+C on the AData sheet and paste directly into "📋 Paste Origin", or File → Export ASCII (.csv/.txt)!`, "warn");
      } else {
        _notify("No recognizable band structure data found. Supported: CASTEP .bands (+ .castep/.cell), VASP EIGENVAL, QE bands.dat.gnu, Origin .opju/.opj/.csv/.tsv/.xlsx.", "warn");
      }
      return;
    }

    // Smart Append-by-Default: if only the built-in Demo is currently loaded, replace Demo cleanly with user's real files!
    const onlyDemoLoaded = SV_STATE.cases.length > 0 && SV_STATE.cases.every(c => c.isDemo);
    const existingReal = (append && !onlyDemoLoaded) ? SV_STATE.cases : [];
    const wasEmpty = existingReal.length === 0;

    // Disambiguate duplicate folder/case names & assign sequential X when identically named folders are uploaded sequentially!
    const usedNames = new Set(existingReal.map(c => String(c.sourceFile || c.name || "").trim().toLowerCase()));
    loaded.forEach((c, idx) => {
      const baseRaw = String(c.sourceFile || c.name || `Case ${existingReal.length + idx + 1}`).trim();
      const base = _svCaseNameForSort(c).replace(/\.(bands|castep|cell|csv|tsv|txt|dat|gnu|opju|opj|xlsx)$/i, "");
      const hasNumericOrZeroHint = /\d|zero|pristine|ref/i.test(base) || (c.meta && Array.isArray(c.meta.efield));
      if (!hasNumericOrZeroHint && c.paramVal === 0 && (existingReal.length > 0 || idx > 0)) {
        const nextVal = existingReal.length + idx;
        c.paramVal = nextVal;
        c.paramLabel = String(nextVal);
      }
      if (usedNames.has(baseRaw.toLowerCase())) {
        let cand = (c.meta && Array.isArray(c.meta.efield) && Number.isFinite(c.meta.efield[2]))
          ? `${baseRaw} (E=${c.meta.efield[2] >= 0 ? "+" : ""}${Number(c.meta.efield[2].toFixed(3))})`
          : "";
        if (!cand || usedNames.has(cand.toLowerCase())) {
          let dupN = 2;
          while (usedNames.has(`${baseRaw} #${dupN}`.toLowerCase())) dupN++;
          cand = `${baseRaw} #${dupN}`;
        }
        c.sourceFile = cand;
        if (c.name === baseRaw) c.name = cand;
      }
      usedNames.add(String(c.sourceFile || c.name || "").trim().toLowerCase());
    });

    SV_STATE.cases = [...existingReal, ...loaded];

    // Preserve user's exact addition / drag order on single-file append;
    // auto-sort ascending by X only when loading a fresh multi-file/folder batch into an empty table, or when user chose an active sort!
    if (wasEmpty && loaded.length > 1) {
      _svApplySortCases("param_asc");
    } else if (SV_STATE.sortMode && SV_STATE.sortMode !== "manual" && !wasEmpty) {
      _svApplySortCases(SV_STATE.sortMode);
    } else if (wasEmpty) {
      SV_STATE.sortMode = "manual";
    }

    if (wasEmpty) {
      const zeroIdx = SV_STATE.cases.findIndex(c => Math.abs(c.paramVal) < 1e-5);
      SV_STATE.activeCaseIdx = zeroIdx >= 0 ? zeroIdx : 0;
    } else {
      // Focus the newly added case so user immediately sees it highlighted!
      const lastNew = loaded[loaded.length - 1];
      const li = SV_STATE.cases.indexOf(lastNew);
      SV_STATE.activeCaseIdx = li >= 0 ? li : SV_STATE.cases.length - 1;
    }

    // Auto-align valley positions if loaded data has fractional k-points with detected K & K' ticks!
    const refTicks = _getActiveTicks(SV_STATE.cases[SV_STATE.activeCaseIdx]);
    const preset = BZ_PRESETS[SV_STATE.bzPreset] || BZ_PRESETS.hex_mk_g_kp_m;
    const t1 = refTicks.find(t => t.label === preset.defaultV1);
    const t2 = refTicks.find(t => t.label === preset.defaultV2);
    if (t1) { SV_STATE.valley1Pos = t1.pos; SV_STATE.valley1Label = t1.label; }
    if (t2) { SV_STATE.valley2Pos = t2.pos; SV_STATE.valley2Label = t2.label; }

    _syncControlsFromState();
    recomputeAllSpinValleyMetrics();
    renderSpinValleyAll();
    _notify(`✅ Added ${loaded.length} band case(s) (${SV_STATE.cases.length} total) — drag rows ⋮⋮ or click Sort anytime!`, "success");
  }

  window.handleSpinValleyUpload = async function (ev, append = true) {
    const files = ev?.target?.files;
    if (files && files.length) await loadSpinValleyFiles(files, append);
    if (ev && ev.target) ev.target.value = "";
  };

  window.openSpinValleyPasteModal = function () {
    const m = document.getElementById("sv-paste-modal");
    if (m) m.classList.add("open");
    const ta = document.getElementById("sv-paste-textarea");
    if (ta) setTimeout(() => ta.focus(), 40);
  };

  window.applySpinValleyPaste = function (append = false) {
    const ta = document.getElementById("sv-paste-textarea");
    const nameIn = document.getElementById("sv-paste-name");
    const txt = (ta?.value || "").trim();
    if (!txt) {
      _notify("Paste your OriginPro worksheet (Ctrl+C from AData) or band columns first.", "warn");
      return;
    }
    const labelName = (nameIn?.value || "Origin_Pasted_Data").trim();
    const parsed = parseTabularOriginOrText(txt, labelName);
    if (!parsed.length) {
      _notify("Could not parse pasted columns. Make sure there are at least 2 numeric columns (X, Y).", "error");
      return;
    }
    if (append && SV_STATE.cases.length) SV_STATE.cases = [...SV_STATE.cases, ...parsed];
    else SV_STATE.cases = parsed;
    SV_STATE.cases.sort((a, b) => a.paramVal - b.paramVal);
    SV_STATE.activeCaseIdx = Math.max(0, SV_STATE.cases.findIndex(c => Math.abs(c.paramVal) < 1e-5));
    if (typeof closeModal === "function") closeModal("sv-paste-modal");
    _syncControlsFromState();
    recomputeAllSpinValleyMetrics();
    renderSpinValleyAll();
    _notify(`✅ Parsed ${parsed.length} band case(s) from pasted Origin table!`, "success");
  };

  window.clearSpinValleyData = function () {
    if (typeof window.stopSpinValleyPlayback === "function") window.stopSpinValleyPlayback();
    SV_STATE.cases = [];
    SV_STATE.results = [];
    SV_STATE.activeCaseIdx = 0;
    renderSpinValleyAll();
    _notify("Cleared Spin & Valley dataset.", "info");
  };

  window.importActiveCastepJobToSpinValley = function () {
    if (typeof CASTEP_STUDIO_STATE !== "undefined" && CASTEP_STUDIO_STATE.jobs && CASTEP_STUDIO_STATE.activeJobId) {
      const job = CASTEP_STUDIO_STATE.jobs.find(j => j.id === CASTEP_STUDIO_STATE.activeJobId);
      if (job && job.rawBandsText) {
        let extraMeta = {};
        if (job.rawCastepText) {
          Object.assign(extraMeta, parseCastepOutputMeta(job.rawCastepText));
        }
        if (Number.isFinite(job.fermiEv) && !Number.isFinite(extraMeta.efCastepEv)) {
          extraMeta.efCastepEv = job.fermiEv;
        }
        if (job.rawCellText) {
          const m = job.rawCellText.match(/%BLOCK\s+EXTERNAL_EFIELD[\s\S]*?([+-]?[\d.eE+-]+)\s+([+-]?[\d.eE+-]+)\s+([+-]?[\d.eE+-]+)[\s\S]*?%ENDBLOCK\s+EXTERNAL_EFIELD/i);
          if (m) extraMeta.efield = [parseFloat(m[1]), parseFloat(m[2]), parseFloat(m[3])];
        }
        const parsed = parseCastepBands(job.rawBandsText, job.seed || job.title || "Active_CASTEP.bands", extraMeta);
        if (parsed) {
          if (SV_STATE.cases.length && SV_STATE.cases.every(c => c.isDemo)) SV_STATE.cases = [];
          SV_STATE.cases.push(parsed);
          if (SV_STATE.sortMode && SV_STATE.sortMode !== "manual") _svApplySortCases(SV_STATE.sortMode);
          SV_STATE.activeCaseIdx = Math.max(0, SV_STATE.cases.indexOf(parsed));
          _syncControlsFromState();
          recomputeAllSpinValleyMetrics();
          renderSpinValleyAll();
          _notify(`🔗 Appended active CASTEP band structure (${parsed.sourceFile})!`, "success");
          return;
        }
      }
    }
    _notify("No active CASTEP .bands job found in Data Analysis tab — upload files, folders, OriginPro table, or click ✨ Load Demo.", "info");
  };

  // --------------------------------------------------------------------------
  // Interactive Controls & State Sync
  // --------------------------------------------------------------------------
  function _syncControlsFromState() {
    const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
    const setChk = (id, v) => { const el = document.getElementById(id); if (el) el.checked = Boolean(v); };
    setVal("sv-bz-preset", SV_STATE.bzPreset);
    setVal("sv-spacing-mode", SV_STATE.spacingMode);
    setVal("sv-v1-label", SV_STATE.valley1Label);
    setVal("sv-v1-pos", SV_STATE.valley1Pos.toFixed(4));
    setVal("sv-v2-label", SV_STATE.valley2Label);
    setVal("sv-v2-pos", SV_STATE.valley2Pos.toFixed(4));
    setVal("sv-search-mode", SV_STATE.searchMode);
    setVal("sv-search-window", SV_STATE.searchWindow.toFixed(3));
    setVal("sv-track-mode", SV_STATE.edgeTrackMode);
    setVal("sv-param-name", SV_STATE.paramName);
    setVal("sv-param-unit", SV_STATE.paramUnit);
    setVal("sv-temp-k", SV_STATE.temperatureK);
    setVal("sv-fermi-align", SV_STATE.fermiAlignMode);
    setVal("sv-fermi-line-pos", SV_STATE.fermiLinePos);
    setVal("sv-fermi-custom-ev", Number(SV_STATE.customFermiEv || 0).toFixed(2));
    setVal("sv-band-emin", SV_STATE.bandEmin);
    setVal("sv-band-emax", SV_STATE.bandEmax);
    setVal("sv-fit-mode", SV_STATE.fitMode || "connect");
    setVal("sv-line-style", SV_STATE.lineStyle || "auto");
    setChk("sv-show-fermi", SV_STATE.showFermiLine);
    setChk("sv-show-ef-zone", SV_STATE.showEfZone);
    setChk("sv-legend-outside", SV_STATE.legendOutside !== false);
    setChk("sv-y-break", SV_STATE.yBreak);
    setChk("sv-show-arrows", SV_STATE.showArrows);
    setChk("sv-show-cbm-arrows", Boolean(SV_STATE.showCbmArrows));
    setChk("sv-show-vbm-insets", SV_STATE.showVbmInsets !== false);
    setChk("sv-show-cbm-insets", SV_STATE.showCbmInsets !== false);
    setChk("sv-sync-inset-y", SV_STATE.syncInsetY !== false);
    setChk("sv-inline-vbm-insets", SV_STATE.showVbmInsets !== false);
    setChk("sv-inline-cbm-insets", SV_STATE.showCbmInsets !== false);
    const inlineBar = document.getElementById("sv-band-inset-inline");
    if (inlineBar) inlineBar.style.display = SV_STATE.activeView === "band" ? "inline-flex" : "none";
    const customIn = document.getElementById("sv-fermi-custom-ev");
    if (customIn) customIn.disabled = SV_STATE.fermiLinePos !== "custom";

    // Populate case selector dropdown for View 1
    const sel = document.getElementById("sv-case-select");
    if (sel) {
      if (!SV_STATE.cases.length) {
        sel.innerHTML = `<option value="0">No data loaded</option>`;
      } else {
        sel.innerHTML = SV_STATE.cases.map((c, i) =>
          `<option value="${i}" ${i === SV_STATE.activeCaseIdx ? "selected" : ""}>${_esc(c.label)} (${SV_STATE.paramName}: ${c.paramVal} ${SV_STATE.paramUnit})</option>`
        ).join("");
      }
    }
    const slider = document.getElementById("sv-case-slider");
    if (slider) {
      slider.max = Math.max(0, SV_STATE.cases.length - 1);
      slider.value = SV_STATE.activeCaseIdx;
    }
  }

  window.onSpinValleyBzPresetChange = function (presetId) {
    const p = BZ_PRESETS[presetId] || BZ_PRESETS.hex_mk_g_kp_m;
    SV_STATE.bzPreset = p.id;
    const fracs = SV_STATE.spacingMode === "equal" ? p.eqFrac : p.geoFrac;
    const i1 = p.labels.indexOf(p.defaultV1);
    const i2 = p.labels.indexOf(p.defaultV2);
    SV_STATE.valley1Label = p.defaultV1;
    SV_STATE.valley2Label = p.defaultV2;
    SV_STATE.valley1Pos = i1 >= 0 ? fracs[i1] : 1 / 6;
    SV_STATE.valley2Pos = i2 >= 0 ? fracs[i2] : 5 / 6;
    // Update fractional-k ticks on loaded cases & auto-snap valley positions to exact 3D fractional ticks!
    SV_STATE.cases.forEach(c => {
      if (c.hasFracK && c.kFrac) c.detectedTicks = _detectTicksFromFracK(c.kFrac, c.kNorm, p.id, c.vecsA || null);
    });
    const activeC = SV_STATE.cases[SV_STATE.activeCaseIdx] || SV_STATE.cases[0];
    if (activeC && activeC.hasFracK && activeC.detectedTicks && activeC.detectedTicks.length >= 2) {
      const t1 = activeC.detectedTicks.find(t => t.label === p.defaultV1);
      const t2 = activeC.detectedTicks.find(t => t.label === p.defaultV2);
      if (t1) SV_STATE.valley1Pos = t1.pos;
      if (t2) SV_STATE.valley2Pos = t2.pos;
    }
    _syncControlsFromState();
    recomputeAllSpinValleyMetrics();
    renderSpinValleyAll();
  };

  window.onSpinValleyControlChange = function () {
    const getVal = (id, fb) => { const el = document.getElementById(id); return el ? el.value : fb; };
    const getNum = (id, fb) => { const v = parseFloat(getVal(id, fb)); return Number.isFinite(v) ? v : fb; };
    const getChk = (id, fb) => { const el = document.getElementById(id); return el ? el.checked : fb; };

    SV_STATE.spacingMode = getVal("sv-spacing-mode", SV_STATE.spacingMode);
    SV_STATE.valley1Label = getVal("sv-v1-label", SV_STATE.valley1Label).trim() || "K";
    SV_STATE.valley2Label = getVal("sv-v2-label", SV_STATE.valley2Label).trim() || "K'";
    SV_STATE.valley1Pos = Math.min(1, Math.max(0, getNum("sv-v1-pos", SV_STATE.valley1Pos)));
    SV_STATE.valley2Pos = Math.min(1, Math.max(0, getNum("sv-v2-pos", SV_STATE.valley2Pos)));
    SV_STATE.searchMode = getVal("sv-search-mode", SV_STATE.searchMode);
    SV_STATE.searchWindow = Math.min(0.25, Math.max(0, getNum("sv-search-window", SV_STATE.searchWindow)));
    SV_STATE.edgeTrackMode = getVal("sv-track-mode", SV_STATE.edgeTrackMode);
    SV_STATE.paramName = getVal("sv-param-name", SV_STATE.paramName).trim() || "Parameter";
    SV_STATE.paramUnit = getVal("sv-param-unit", SV_STATE.paramUnit).trim();
    SV_STATE.temperatureK = Math.max(1, getNum("sv-temp-k", SV_STATE.temperatureK));
    const prevAlign = SV_STATE.fermiAlignMode;
    SV_STATE.fermiAlignMode = getVal("sv-fermi-align", SV_STATE.fermiAlignMode);
    SV_STATE.fermiLinePos = getVal("sv-fermi-line-pos", SV_STATE.fermiLinePos);
    SV_STATE.customFermiEv = getNum("sv-fermi-custom-ev", SV_STATE.customFermiEv);
    SV_STATE.showFermiLine = getChk("sv-show-fermi", SV_STATE.showFermiLine);
    SV_STATE.showEfZone = getChk("sv-show-ef-zone", SV_STATE.showEfZone);
    SV_STATE.legendOutside = getChk("sv-legend-outside", SV_STATE.legendOutside !== false);
    SV_STATE.bandEmin = getNum("sv-band-emin", SV_STATE.bandEmin);
    SV_STATE.bandEmax = getNum("sv-band-emax", SV_STATE.bandEmax);
    SV_STATE.fitMode = getVal("sv-fit-mode", SV_STATE.fitMode || "connect");
    SV_STATE.lineStyle = getVal("sv-line-style", SV_STATE.lineStyle || "auto");
    SV_STATE.yBreak = getChk("sv-y-break", SV_STATE.yBreak);
    SV_STATE.showArrows = getChk("sv-show-arrows", SV_STATE.showArrows);
    SV_STATE.showCbmArrows = getChk("sv-show-cbm-arrows", Boolean(SV_STATE.showCbmArrows));
    SV_STATE.showVbmInsets = getChk("sv-show-vbm-insets", SV_STATE.showVbmInsets !== false);
    SV_STATE.showCbmInsets = getChk("sv-show-cbm-insets", SV_STATE.showCbmInsets !== false);
    SV_STATE.syncInsetY = getChk("sv-sync-inset-y", SV_STATE.syncInsetY !== false);
    SV_STATE.showInsets = Boolean(SV_STATE.showVbmInsets || SV_STATE.showCbmInsets);
    const inV = document.getElementById("sv-inline-vbm-insets");
    const inC = document.getElementById("sv-inline-cbm-insets");
    if (inV) inV.checked = SV_STATE.showVbmInsets;
    if (inC) inC.checked = SV_STATE.showCbmInsets;

    const customIn = document.getElementById("sv-fermi-custom-ev");
    if (customIn) customIn.disabled = SV_STATE.fermiLinePos !== "custom";

    recomputeAllSpinValleyMetrics();
    // Auto-frame band energy window when switching to/from Raw Absolute Energy mode
    if (prevAlign !== SV_STATE.fermiAlignMode && SV_STATE.results.length) {
      const act = SV_STATE.results[SV_STATE.activeCaseIdx] || SV_STATE.results[0];
      if (act) {
        const vRef = Math.min(act.v1Dn, act.v2Up, act.vbmK, act.vbmKp);
        const cRef = Math.max(act.c1Dn, act.c2Up, act.cbmK, act.cbmKp);
        SV_STATE.bandEmin = Math.round((vRef - 1.4) * 10) / 10;
        SV_STATE.bandEmax = Math.round((cRef + 0.8) * 10) / 10;
        const eminEl = document.getElementById("sv-band-emin");
        const emaxEl = document.getElementById("sv-band-emax");
        if (eminEl) eminEl.value = SV_STATE.bandEmin;
        if (emaxEl) emaxEl.value = SV_STATE.bandEmax;
      }
    }
    renderSpinValleyAll();
  };

  window.resetSpinValleySettings = function () {
    SV_STATE.bzPreset = "hex_mk_g_kp_m";
    SV_STATE.spacingMode = "auto";
    SV_STATE.valley1Label = "K";
    SV_STATE.valley2Label = "K'";
    SV_STATE.valley1Pos = 1 / 6;
    SV_STATE.valley2Pos = 5 / 6;
    SV_STATE.searchMode = "extremum";
    SV_STATE.searchWindow = 0.03;
    SV_STATE.edgeTrackMode = "continuous";
    SV_STATE.fermiAlignMode = "native";
    SV_STATE.fermiLinePos = "zero";
    SV_STATE.customFermiEv = 0.0;
    SV_STATE.showFermiLine = true;
    SV_STATE.showEfZone = true;
    SV_STATE.temperatureK = 300;
    SV_STATE.bandEmin = -1.6;
    SV_STATE.bandEmax = 2.2;
    SV_STATE.fitMode = "connect";
    SV_STATE.lineStyle = "auto";
    SV_STATE.yBreak = true;
    SV_STATE.showArrows = true;
    SV_STATE.showCbmArrows = false;
    SV_STATE.showVbmInsets = true;
    SV_STATE.showCbmInsets = true;
    SV_STATE.syncInsetY = true;
    SV_STATE.showInsets = true;
    SV_STATE.showBzLabels = true;
    try { localStorage.setItem("castep_sv_bz_klabels_v1", "1"); } catch (_) {}
    _syncSpinValleyBzLabelsUI();
    SV_STATE.legendOutside = true;
    SV_STATE.zoom = 1.0;
    SV_STATE.zoomTarget = "all";
    SV_STATE.panelZooms = { A: 1.0, B: 1.0, C: 1.0, D: 1.0 };
    if (typeof PlotViewportEngine !== "undefined") PlotViewportEngine.reset("sv-main-canvas");
    _syncSpinValleyZoomUI();
    _syncControlsFromState();
    recomputeAllSpinValleyMetrics();
    renderSpinValleyAll();
    _notify("↺ Restored default Spin & Valley and Fermi settings.", "info");
  };

  // Synced VBM / CBM / Shared-E_F Zoom Inset Toggle (instant redraw, synced between sidebar & Band toolbar!)
  window.onSpinValleyInsetToggle = function (which, checked) {
    const val = Boolean(checked);
    if (which === "vbm") SV_STATE.showVbmInsets = val;
    else if (which === "cbm") SV_STATE.showCbmInsets = val;
    else if (which === "sync_y") SV_STATE.syncInsetY = val;
    SV_STATE.showInsets = Boolean(SV_STATE.showVbmInsets || SV_STATE.showCbmInsets);
    const setChk = (id, v) => { const el = document.getElementById(id); if (el) el.checked = Boolean(v); };
    setChk("sv-show-vbm-insets", SV_STATE.showVbmInsets);
    setChk("sv-inline-vbm-insets", SV_STATE.showVbmInsets);
    setChk("sv-show-cbm-insets", SV_STATE.showCbmInsets);
    setChk("sv-inline-cbm-insets", SV_STATE.showCbmInsets);
    setChk("sv-sync-inset-y", SV_STATE.syncInsetY);
    _syncSpinValleyZoomUI();
    renderSpinValleyCanvas();
  };

  function _syncSpinValleyBzLabelsUI() {
    const btn = document.getElementById("sv-bz-labels-btn");
    if (!btn) return;
    const vis = SV_STATE.showBzLabels !== false;
    const hasBz = SV_STATE.activeView === "polarization";
    btn.hidden = !hasBz;
    btn.style.display = hasBz ? "inline-flex" : "none";
    btn.classList.toggle("is-on", vis);
    btn.classList.toggle("is-off", !vis);
    btn.setAttribute("aria-pressed", vis ? "true" : "false");
    btn.title = vis
      ? "Hide high-symmetry k-point text labels (Γ, K, K′, M) on the Brillouin Zone map"
      : "Show high-symmetry k-point text labels (Γ, K, K′, M) on the Brillouin Zone map";
  }

  window.setSpinValleyBzLabelsVisible = function (visible) {
    SV_STATE.showBzLabels = Boolean(visible);
    try { localStorage.setItem("castep_sv_bz_klabels_v1", SV_STATE.showBzLabels ? "1" : "0"); } catch (_) {}
    _syncSpinValleyBzLabelsUI();
    renderSpinValleyCanvas();
    return SV_STATE.showBzLabels;
  };

  window.toggleSpinValleyBzLabels = function () {
    return window.setSpinValleyBzLabelsVisible(SV_STATE.showBzLabels === false);
  };

  window.setSpinValleyView = function (viewKey) {
    SV_STATE.activeView = viewKey || "dual_edge";
    document.querySelectorAll("[data-sv-view]").forEach(btn => {
      btn.classList.toggle("active", btn.dataset.svView === SV_STATE.activeView);
    });
    const inlineBar = document.getElementById("sv-band-inset-inline");
    if (inlineBar) inlineBar.style.display = SV_STATE.activeView === "band" ? "inline-flex" : "none";
    _syncSpinValleyBzLabelsUI();
    const caseBar = document.getElementById("sv-case-scrub-bar");
    if (caseBar) caseBar.style.display = SV_STATE.cases.length ? "flex" : "none";
    _syncSpinValleyZoomUI();
    renderSpinValleyCanvas();
  };

  window.setSpinValleyActiveCase = function (idx) {
    const n = Math.max(0, Math.min(SV_STATE.cases.length - 1, parseInt(idx, 10) || 0));
    SV_STATE.activeCaseIdx = n;
    SV_STATE.animFloatIdx = null;
    SV_STATE.animClockIdx = SV_STATE.isPlaying ? n : null;
    const sel = document.getElementById("sv-case-select");
    if (sel) sel.value = String(n);
    const sl = document.getElementById("sv-case-slider");
    if (sl) sl.value = String(n);
    renderSpinValleySummaryStrip();
    renderSpinValleyKpis();
    renderSpinValleyCanvas();
    highlightSpinValleyTableRow();
  };

  window.updateSpinValleyCaseParam = function (idx, newValStr) {
    const c = SV_STATE.cases[idx];
    const v = parseFloat(newValStr);
    if (!c || !Number.isFinite(v)) return;
    c.paramVal = v;
    c.paramLabel = String(v);
    if (SV_STATE.sortMode === "param_asc" || SV_STATE.sortMode === "param_desc") {
      _svApplySortCases(SV_STATE.sortMode);
    }
    SV_STATE.activeCaseIdx = Math.max(0, SV_STATE.cases.indexOf(c));
    _syncControlsFromState();
    recomputeAllSpinValleyMetrics();
    renderSpinValleyAll();
  };

  window.removeSpinValleyCase = function (idx) {
    if (idx < 0 || idx >= SV_STATE.cases.length) return;
    SV_STATE.cases.splice(idx, 1);
    SV_STATE.activeCaseIdx = Math.min(SV_STATE.activeCaseIdx, Math.max(0, SV_STATE.cases.length - 1));
    _syncControlsFromState();
    recomputeAllSpinValleyMetrics();
    renderSpinValleyAll();
  };

  function _svApplyAxisZoom(lo, hi, z) {
    const zoom = Number(z) || 1.0;
    if (Math.abs(zoom - 1.0) < 1e-3 || !Number.isFinite(lo) || !Number.isFinite(hi)) return [lo, hi];
    const mid = 0.5 * (lo + hi);
    const half = Math.max(1e-9, (0.5 * (hi - lo)) / zoom);
    return [mid - half, mid + half];
  }

  function _svActivePanelKeys() {
    if (SV_STATE.activeView === "band") {
      const keys = ["A"];
      if (SV_STATE.showCbmInsets !== false) keys.push("B");
      if (SV_STATE.showVbmInsets !== false) keys.push("C");
      return keys;
    }
    return ["A", "B"];
  }

  function _syncSpinValleyZoomUI() {
    const pz = SV_STATE.panelZooms || (SV_STATE.panelZooms = { A: 1.0, B: 1.0, C: 1.0, D: 1.0 });
    const keys = _svActivePanelKeys();
    const valid = ["all", ...keys];
    if (!valid.includes(SV_STATE.zoomTarget)) SV_STATE.zoomTarget = "all";
    const t = SV_STATE.zoomTarget;
    const val = t === "all"
      ? (keys.reduce((s, k) => s + (pz[k] || 1.0), 0) / keys.length)
      : (pz[t] || 1.0);
    SV_STATE.zoom = val;
    const b = document.getElementById("sv-zoom-badge");
    if (b) b.textContent = `${Math.round(val * 100)}%`;
    const sel = document.getElementById("sv-zoom-target");
    if (sel) {
      const v1 = SV_STATE.valley1Label || "K";
      const v2 = SV_STATE.valley2Label || "K′";
      let items;
      if (SV_STATE.activeView === "band") {
        items = [["all", "All Panels"], ["A", "(a) Band Structure"]];
        if (SV_STATE.showCbmInsets !== false) items.push(["B", "(b) CBM Insets"]);
        if (SV_STATE.showVbmInsets !== false) items.push(["C", "(c) VBM Insets"]);
      } else if (SV_STATE.activeView === "splitting") {
        items = [["all", "All Panels"], ["A", "(a) Spin Splitting"], ["B", "(b) Valley Splitting"]];
      } else if (SV_STATE.activeView === "polarization") {
        items = [["all", "All Panels"], ["A", "(a) Polarization (%)"], ["B", "(b) Brillouin Zone"]];
      } else {
        items = [["all", "All Panels"], ["A", `(a) Valley ${v1}`], ["B", `(b) Valley ${v2}`]];
      }
      const sig = items.map(x => `${x[0]}:${x[1]}`).join("|");
      if (sel.dataset.svSig !== sig) {
        sel.innerHTML = items.map(([v, lbl]) => `<option value="${v}">${_esc(lbl)}</option>`).join("");
        sel.dataset.svSig = sig;
      }
      if (sel.value !== t) sel.value = t;
    }
  }
  window.syncSpinValleyZoomUI = _syncSpinValleyZoomUI;

  window.setSpinValleyZoomTarget = function (target) {
    const valid = ["all", ..._svActivePanelKeys()];
    SV_STATE.zoomTarget = valid.includes(target) ? target : "all";
    _syncSpinValleyZoomUI();
  };

  window.stepSpinValleyZoom = function (dir, explicitTarget = null) {
    const pz = SV_STATE.panelZooms || (SV_STATE.panelZooms = { A: 1.0, B: 1.0, C: 1.0, D: 1.0 });
    const keys = _svActivePanelKeys();
    const t = explicitTarget || SV_STATE.zoomTarget || "all";
    const f = dir > 0 ? 1.2 : (1 / 1.2);
    const targets = t === "all" ? keys : [t];
    targets.forEach(k => {
      pz[k] = Math.max(0.4, Math.min(5.0, Number(((pz[k] || 1.0) * f).toFixed(3))));
    });
    if (explicitTarget && explicitTarget !== "all") SV_STATE.zoomTarget = explicitTarget;
    _syncSpinValleyZoomUI();
    renderSpinValleyCanvas();
  };
  window.resetSpinValleyZoom = function (targetOverride = null) {
    const pz = SV_STATE.panelZooms || (SV_STATE.panelZooms = { A: 1.0, B: 1.0, C: 1.0, D: 1.0 });
    const t = targetOverride || SV_STATE.zoomTarget || "all";
    const targets = t === "all" ? ["A", "B", "C", "D"] : [t];
    targets.forEach(k => { pz[k] = 1.0; });
    _syncSpinValleyZoomUI();
    renderSpinValleyCanvas();
  };

  // --------------------------------------------------------------------------
  // Publication-Grade Canvas Drawing Primitives
  // --------------------------------------------------------------------------
  function _niceTicks(minV, maxV, count = 5) {
    if (!Number.isFinite(minV) || !Number.isFinite(maxV) || maxV <= minV) return [0];
    const range = maxV - minV;
    const rough = range / Math.max(2, count);
    const pow10 = Math.pow(10, Math.floor(Math.log10(rough)));
    const mult = rough / pow10;
    const niceMult = mult <= 1.2 ? 1 : mult <= 2.5 ? 2 : mult <= 5.5 ? 5 : 10;
    const step = niceMult * pow10;
    const start = Math.ceil((minV - 1e-9) / step) * step;
    const ticks = [];
    for (let v = start; v <= maxV + 1e-9; v += step) {
      ticks.push(Math.round(v * 1e6) / 1e6);
    }
    return ticks;
  }

  function _getSvPalette() {
    const palObj = (typeof window.getPostDataPaletteObj === "function")
      ? window.getPostDataPaletteObj()
      : { upper: "#dc2626", lower: "#1d4ed8", colors: ["#1d4ed8", "#dc2626", "#059669", "#d97706", "#7c3aed", "#0891b2"] };
    const cols = palObj.colors || ["#1d4ed8", "#dc2626", "#059669", "#d97706", "#7c3aed", "#0891b2"];
    return {
      upper: palObj.upper || "#dc2626",
      lower: palObj.lower || "#1d4ed8",
      c1: palObj.upper || cols[1] || "#dc2626",
      c2: palObj.lower || cols[0] || "#1d4ed8",
      c3: cols[4] || "#7c3aed",
      c4: cols[2] || "#059669",
      c5: cols[3] || "#d97706",
      c6: cols[5] || "#0891b2"
    };
  }

  function _svParseHexRgb(hex) {
    const h = String(hex || "#1d4ed8").replace("#", "").trim();
    if (h.length === 3) {
      return [parseInt(h[0] + h[0], 16) || 0, parseInt(h[1] + h[1], 16) || 0, parseInt(h[2] + h[2], 16) || 0];
    }
    if (h.length >= 6) {
      return [parseInt(h.slice(0, 2), 16) || 0, parseInt(h.slice(2, 4), 16) || 0, parseInt(h.slice(4, 6), 16) || 0];
    }
    return [29, 78, 216];
  }

  function _svMixRgb(rgb, target, frac) {
    const r = Math.max(0, Math.min(255, Math.round(rgb[0] + (target[0] - rgb[0]) * frac)));
    const g = Math.max(0, Math.min(255, Math.round(rgb[1] + (target[1] - rgb[1]) * frac)));
    const b = Math.max(0, Math.min(255, Math.round(rgb[2] + (target[2] - rgb[2]) * frac)));
    return `rgb(${r},${g},${b})`;
  }

  function _drawGlossySphere(ctx, x, y, r, color) {
    const pal = _getSvPalette();
    let hex = color;
    if (color === "red") hex = pal.upper;
    else if (color === "blue") hex = pal.lower;
    else if (color === "purple") hex = pal.c3;
    else if (color === "green") hex = pal.c4;
    else if (!String(color || "").startsWith("#")) hex = pal.c1;
    const rgb = _svParseHexRgb(hex);

    ctx.save();
    const grad = ctx.createRadialGradient(x - r * 0.32, y - r * 0.32, r * 0.12, x, y, r);
    grad.addColorStop(0, _svMixRgb(rgb, [255, 255, 255], 0.72));
    grad.addColorStop(0.42, hex);
    grad.addColorStop(1, _svMixRgb(rgb, [15, 23, 42], 0.48));
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.lineWidth = 0.7;
    ctx.strokeStyle = "rgba(15,23,42,0.28)";
    ctx.stroke();
    ctx.restore();
  }

  function _drawRichText(ctx, segs, x, y, align = "left", baseSize = 14, ff = "Times New Roman", color = "#0f172a", halo = false) {
    ctx.save();
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    const mkFont = (seg) => {
      const sz = seg.sub || seg.sup ? Math.round(baseSize * 0.72) : baseSize;
      const st = seg.it ? "italic " : "";
      const wt = seg.normal ? "" : "bold ";
      return `${st}${wt}${sz}px "${ff}", Georgia, serif`;
    };
    const widths = segs.map(seg => {
      ctx.font = mkFont(seg);
      return ctx.measureText(seg.t).width;
    });
    const totalW = widths.reduce((a, b) => a + b, 0);
    let curX = align === "center" ? x - totalW * 0.5 : (align === "right" ? x - totalW : x);
    segs.forEach((seg, idx) => {
      ctx.font = mkFont(seg);
      const dy = seg.sub ? baseSize * 0.28 : (seg.sup ? -baseSize * 0.28 : 0);
      if (halo) {
        ctx.save();
        ctx.lineWidth = 3.5;
        ctx.strokeStyle = "rgba(255,255,255,0.9)";
        ctx.strokeText(seg.t, curX, y + dy);
        ctx.restore();
      }
      ctx.fillStyle = color;
      ctx.fillText(seg.t, curX, y + dy);
      curX += widths[idx];
    });
    ctx.restore();
  }

  function _drawDoubleArrow(ctx, x, y1, y2, label, color = "#0f172a", labelSide = "right") {
    if (Math.abs(y2 - y1) < 6) return;
    const top = Math.min(y1, y2), bot = Math.max(y1, y2);
    ctx.save();
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(x, top + 3);
    ctx.lineTo(x, bot - 3);
    ctx.stroke();
    // Top arrowhead
    ctx.beginPath();
    ctx.moveTo(x, top);
    ctx.lineTo(x - 3.8, top + 7.5);
    ctx.lineTo(x + 3.8, top + 7.5);
    ctx.closePath();
    ctx.fill();
    // Bottom arrowhead
    ctx.beginPath();
    ctx.moveTo(x, bot);
    ctx.lineTo(x - 3.8, bot - 7.5);
    ctx.lineTo(x + 3.8, bot - 7.5);
    ctx.closePath();
    ctx.fill();
    if (label) {
      const tx = labelSide === "left" ? x - 7 : x + 7;
      const ty = (top + bot) * 0.5;
      if (Array.isArray(label)) {
        _drawRichText(ctx, label, tx, ty, labelSide === "left" ? "right" : "left", 12.5, SV_STATE.fmt.fontFamily, color, true);
      } else {
        ctx.font = `bold 12px "${SV_STATE.fmt.fontFamily}", Georgia, serif`;
        ctx.textBaseline = "middle";
        ctx.textAlign = labelSide === "left" ? "right" : "left";
        ctx.save();
        ctx.lineWidth = 3.5;
        ctx.strokeStyle = "rgba(255,255,255,0.88)";
        ctx.strokeText(label, tx, ty);
        ctx.restore();
        ctx.fillText(label, tx, ty);
      }
    }
    ctx.restore();
  }

  function _getPlotStyle() {
    if (typeof getCastepPlotStyle === "function") return getCastepPlotStyle();
    return {
      preset: "journal_tnr",
      fontFamily: "'Times New Roman', Times, Georgia, serif",
      titleSize: 14,
      axisLabelSize: 13,
      tickSize: 12,
      legendSize: 11,
      borderWidth: 1.8,
      lineWidth: 1.8,
      tickDir: "in",
      tickLength: 5,
      gridMode: "subtle",
      inkColor: "#000000",
      boldAxes: true,
      exportScale: 4
    };
  }

  function _fmtMinus(v) {
    if (typeof formatPubMinus === "function") return formatPubMinus(v);
    return String(v).replace(/^-/, "\u2212");
  }

  function _drawAxisBoxUnified(ctx, x, y, w, h, st, opts = {}) {
    if (typeof drawPubAxisBox === "function") {
      drawPubAxisBox(ctx, x, y, w, h, st, opts);
      return;
    }
    ctx.save();
    ctx.strokeStyle = st.inkColor || "#000000";
    ctx.lineWidth = st.borderWidth || 1.6;
    ctx.strokeRect(Math.round(x) + 0.5, Math.round(y) + 0.5, Math.round(w), Math.round(h));
    ctx.restore();
  }

  function _drawGridUnified(ctx, x, y, w, h, st, xTicks = [], yTicks = []) {
    if (typeof drawPubGridLines === "function") {
      drawPubGridLines(ctx, x, y, w, h, st, xTicks, yTicks);
    }
  }

  function _drawAxisBreakMarks(ctx, xLeft, xRight, yMid, st) {
    const ink = (st && st.inkColor) || "#000000";
    const bw = (st && st.borderWidth) || 1.6;
    ctx.save();
    ctx.strokeStyle = ink;
    ctx.fillStyle = "#ffffff";
    ctx.lineWidth = Math.max(1.2, bw * 0.88);
    [xLeft, xRight].forEach(xb => {
      const rx = Math.round(xb) + 0.5;
      ctx.fillRect(rx - 5, yMid - 5, 10, 10);
      ctx.beginPath();
      ctx.moveTo(rx - 5, yMid + 1);
      ctx.lineTo(rx + 5, yMid - 5);
      ctx.moveTo(rx - 5, yMid + 6);
      ctx.lineTo(rx + 5, yMid);
      ctx.stroke();
    });
    ctx.restore();
  }

  // Unified rich math label helper respecting global Plot Format fontFamily & boldAxes!
  function _drawRichTextSt(ctx, segs, x, y, align, baseSize, st, colorOverride = null, halo = false) {
    const ff = (st && st.fontFamily) || "'Times New Roman', Times, Georgia, serif";
    const col = colorOverride || (st && st.inkColor) || "#000000";
    const wtDef = (st && st.boldAxes === false) ? "" : "bold ";
    ctx.save();
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    const mkFont = (seg) => {
      const sz = seg.sub || seg.sup ? Math.round(baseSize * 0.72) : baseSize;
      const it = seg.it ? "italic " : "";
      const wt = seg.normal ? "" : (seg.bold ? "bold " : wtDef);
      return `${it}${wt}${sz}px ${ff}`;
    };
    const widths = segs.map(seg => { ctx.font = mkFont(seg); return ctx.measureText(seg.t).width; });
    const totalW = widths.reduce((a, b) => a + b, 0);
    let curX = align === "center" ? x - totalW * 0.5 : (align === "right" ? x - totalW : x);
    segs.forEach((seg, idx) => {
      ctx.font = mkFont(seg);
      const dy = seg.sub ? baseSize * 0.28 : (seg.sup ? -baseSize * 0.28 : 0);
      if (halo) {
        ctx.save();
        ctx.lineWidth = 3.5;
        ctx.strokeStyle = "rgba(255,255,255,0.92)";
        ctx.strokeText(seg.t, curX, y + dy);
        ctx.restore();
      }
      ctx.fillStyle = col;
      ctx.fillText(seg.t, curX, y + dy);
      curX += widths[idx];
    });
    ctx.restore();
  }

  function _measureRichTextW(ctx, segs, baseSize, st) {
    const ff = (st && st.fontFamily) || "'Times New Roman', Times, Georgia, serif";
    const wtDef = (st && st.boldAxes === false) ? "" : "bold ";
    ctx.save();
    let totalW = 0;
    for (let i = 0; i < segs.length; i++) {
      const seg = segs[i];
      const sz = (seg.sub || seg.sup) ? baseSize * 0.72 : baseSize;
      const it = seg.it ? "italic " : "";
      const wt = seg.normal ? "" : (seg.bold ? "bold " : wtDef);
      ctx.font = `${it}${wt}${sz}px ${ff}`;
      totalW += ctx.measureText(seg.t).width;
    }
    ctx.restore();
    return totalW;
  }

  function _drawSubLabel(ctx, base, sub, suffix, x, y, sizePx, st, align = "center", italicBase = false, halo = false) {
    const segs = [{ t: base, it: italicBase }];
    if (sub) segs.push({ t: sub, sub: true });
    if (suffix) segs.push({ t: suffix });
    _drawRichTextSt(ctx, segs, x, y, align, sizePx, st, null, halo);
  }

  // Rotated Y-axis Energy label adapting to Fermi alignment mode (E - E_F, E - E_VBM, or Raw E)
  function _drawEnergyYAxisLabel(ctx, x, y, st, prefix = "") {
    const sz = st.axisLabelSize || 13;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-Math.PI / 2);
    let segs;
    if (SV_STATE.energyAxisMode === "raw") {
      segs = [
        ...(prefix ? [{ t: prefix }] : []),
        { t: "E", it: true }, { t: " (eV)" }
      ];
    } else if (SV_STATE.energyAxisMode === "rel_vbm") {
      segs = [
        ...(prefix ? [{ t: prefix }] : []),
        { t: "E", it: true }, { t: " − " }, { t: "E", it: true }, { t: "VBM", sub: true }, { t: " (eV)" }
      ];
    } else {
      segs = [
        ...(prefix ? [{ t: prefix }] : []),
        { t: "E", it: true }, { t: " − " }, { t: "E", it: true }, { t: "F", sub: true, it: true }, { t: " (eV)" }
      ];
    }
    _drawRichTextSt(ctx, segs, 0, 0, "center", sz, st, st.inkColor || "#000000", false);
    ctx.restore();
  }

  // Draws horizontal Common Fermi Level reference line + crisp non-overlapping E_F tag
  function _drawCommonFermiLine(ctx, x0, x1, yPx, st, opts = {}) {
    if (!SV_STATE.showFermiLine) return;
    ctx.save();
    ctx.strokeStyle = opts.color || "#dc2626";
    ctx.lineWidth = opts.lineWidth || 1.25;
    ctx.setLineDash([5, 3]);
    ctx.beginPath();
    ctx.moveTo(x0, Math.round(yPx) + 0.5);
    ctx.lineTo(x1, Math.round(yPx) + 0.5);
    ctx.stroke();
    ctx.setLineDash([]);
    if (opts.showTag !== false) {
      const tagX = opts.tagAlign === "left" ? (x0 + 8) : (x1 - 7);
      const tagY = yPx - 9;
      const segs = opts.shortTag
        ? [{ t: "E", it: true, bold: true }, { t: "F", sub: true, it: true, bold: true }]
        : [{ t: "E", it: true, bold: true }, { t: "F", sub: true, it: true, bold: true }, { t: ` = ${_fmtMinus(SV_STATE.commonEfY.toFixed(2))} eV`, bold: true }];
      _drawRichTextSt(ctx, segs, tagX, tagY, opts.tagAlign === "left" ? "left" : "right", Math.max(10, (st.tickSize || 12) - 1.5), st, opts.color || "#b91c1c", true);
    }
    ctx.restore();
  }

  // Draws subtle Fermi-crossing onset shading on Splitting & Polarization plots (returns label obstacle rects)
  function _drawFermiCrossingZones(ctx, x0, padT, pw, ph, toX, res, st) {
    const obstacles = [];
    if (!SV_STATE.showFermiLine || !SV_STATE.showEfZone || res.length < 2) return obstacles;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x0, padT, pw, ph);
    ctx.clip();
    const sortedRes = [...res].sort((a, b) => a.paramVal - b.paramVal);
    const transitions = [];
    for (let i = 0; i < sortedRes.length; i++) {
      if (!sortedRes[i].crossesFermi) continue;
      const xL = i > 0 ? 0.5 * (toX(sortedRes[i - 1].paramVal) + toX(sortedRes[i].paramVal)) : x0;
      const xR = i < sortedRes.length - 1 ? 0.5 * (toX(sortedRes[i].paramVal) + toX(sortedRes[i + 1].paramVal)) : (x0 + pw);
      ctx.fillStyle = "rgba(220, 38, 38, 0.055)";
      ctx.fillRect(Math.min(xL, xR), padT, Math.max(1, Math.abs(xR - xL)), ph);
      if (i > 0 && !sortedRes[i - 1].crossesFermi) transitions.push(xL);
      if (i < sortedRes.length - 1 && !sortedRes[i + 1].crossesFermi) transitions.push(xR);
    }
    if (transitions.length) {
      ctx.strokeStyle = "rgba(185, 28, 28, 0.52)";
      ctx.lineWidth = 1.05;
      ctx.setLineDash([4, 3]);
      transitions.forEach(tx => {
        ctx.beginPath();
        ctx.moveTo(Math.round(tx) + 0.5, padT);
        ctx.lineTo(Math.round(tx) + 0.5, padT + ph);
        ctx.stroke();
      });
      ctx.setLineDash([]);
      // Label rightmost transition unobtrusively at bottom-inside of plot
      const lblX = transitions[transitions.length - 1];
      const align = lblX > x0 + pw * 0.72 ? "right" : "left";
      const offset = align === "right" ? -5 : 5;
      _drawRichTextSt(ctx, [
        { t: "E", it: true, bold: true }, { t: "F", sub: true, it: true, bold: true }, { t: " cross", bold: true }
      ], lblX + offset, padT + ph - 12, align, Math.max(9.5, (st.tickSize || 12) - 2), st, "#b91c1c", true);
      obstacles.push({
        x: align === "right" ? (lblX - 58) : (lblX + 2),
        y: padT + ph - 24,
        w: 56,
        h: 20
      });
    }
    ctx.restore();
    return obstacles;
  }

  // High-contrast publication palette for split doublet edges (never assuming spin orientation from raw bands!)
  const SV_UPPER_HEX = "#d90429"; // Vivid Crimson Red -> Upper band
  const SV_LOWER_HEX = "#1d4ed8"; // Vivid Royal Blue  -> Lower band

  // Dense segment + marker sampler for collision-free interior legend placement
  function _svCollectSeriesScreenSamples(rawXs, seriesList, toX, toY) {
    const pts = [];
    const sampleSeg = (x1, y1, x2, y2) => {
      const dist = Math.hypot(x2 - x1, y2 - y1);
      const steps = Math.max(1, Math.min(48, Math.ceil(dist / 4)));
      for (let k = 0; k <= steps; k++) {
        const t = k / steps;
        pts.push([x1 + (x2 - x1) * t, y1 + (y2 - y1) * t]);
      }
    };
    seriesList.forEach(s => {
      const rawScreen = [];
      for (let i = 0; i < rawXs.length; i++) {
        if (Number.isFinite(rawXs[i]) && Number.isFinite(s.vals[i])) {
          const pt = [toX(rawXs[i]), toY(s.vals[i])];
          rawScreen.push(pt);
          pts.push(pt);
        }
      }
      if (s._fit && s._fit.pts && s._fit.pts.length >= 2) {
        const fp = s._fit.pts;
        const step = Math.max(1, Math.floor(fp.length / 70));
        for (let i = 0; i < fp.length - 1; i += step) {
          const nxt = Math.min(fp.length - 1, i + step);
          sampleSeg(toX(fp[i][0]), toY(fp[i][1]), toX(fp[nxt][0]), toY(fp[nxt][1]));
        }
      } else if ((SV_STATE.fitMode || "connect") !== "scatter" && rawScreen.length >= 2) {
        for (let i = 0; i < rawScreen.length - 1; i++) {
          sampleSeg(rawScreen[i][0], rawScreen[i][1], rawScreen[i + 1][0], rawScreen[i + 1][1]);
        }
      }
    });
    return pts;
  }

  // 25-point dense collision-aware interior legend placer (unified with PlotLegendPlacer!)
  function _svPickBestLegendPosition(x0, y0, pw, ph, legW, legH, screenPts, obstacles = []) {
    if (window.PlotLegendPlacer) {
      const p = PlotLegendPlacer.findBestPos(x0, y0, pw, ph, legW, legH, screenPts, { prefer: "tr", pad: 8, obstacles });
      return { x: p.x, y: p.y, hits: p.hits, clearance: p.minDist };
    }
    const pad = 8;
    const availW = Math.max(0, pw - legW - pad * 2);
    const availH = Math.max(0, ph - legH - pad * 2);
    const fracs = [0, 0.25, 0.5, 0.75, 1.0];
    const margin = 8; // clearance halo around curves & markers

    let best = { x: x0 + pad, y: y0 + pad, hits: Infinity, clearance: -1 };
    let bestScore = Infinity;

    for (let xi = 0; xi < fracs.length; xi++) {
      for (let yi = 0; yi < fracs.length; yi++) {
        const cx = x0 + pad + availW * fracs[xi];
        const cy = y0 + pad + availH * fracs[yi];
        let hits = 0;
        let minDist = 999;

        for (let i = 0; i < screenPts.length; i++) {
          const px = screenPts[i][0], py = screenPts[i][1];
          const dx = Math.max(cx - px, 0, px - (cx + legW));
          const dy = Math.max(cy - py, 0, py - (cy + legH));
          const d = Math.hypot(dx, dy);
          if (d < minDist) minDist = d;
          if (d < margin) {
            hits += (d === 0 ? 4 : 1.5);
          }
        }
        // Avoid overlapping E_F cross label & other annotations
        for (let o = 0; o < obstacles.length; o++) {
          const ob = obstacles[o];
          const ovX = Math.min(cx + legW + 4, ob.x + ob.w) - Math.max(cx - 4, ob.x);
          const ovY = Math.min(cy + legH + 4, ob.y + ob.h) - Math.max(cy - 4, ob.y);
          if (ovX > 0 && ovY > 0) hits += 20;
        }

        // Subtle aesthetic tie-breaker ONLY when equally collision-free (prefers clean corners & edges)
        const isCorner = (xi === 0 || xi === 4) && (yi === 0 || yi === 4);
        const isEdge = (xi === 0 || xi === 4 || yi === 0 || yi === 4);
        const posBias = isCorner ? 0.0 : (isEdge ? 0.35 : 0.7);
        // Reward greater clearance from curves when hits === 0
        const score = hits * 100 - Math.min(40, minDist) * 0.25 + posBias;
        if (score < bestScore) {
          bestScore = score;
          best = { x: cx, y: cy, hits, clearance: minDist };
        }
      }
    }
    return best;
  }

  // Backward-compatible alias
  function _svPickBestLegendCorner(x0, y0, pw, ph, legW, legH, screenPts, obstacles = []) {
    return _svPickBestLegendPosition(x0, y0, pw, ph, legW, legH, screenPts, obstacles);
  }

  // Crisp Outside-Top Horizontal Legend Bar (placed cleanly between Panel Title and Top Axis Frame -> ZERO overlap!)
  function _svDrawOutsideLegendBar(ctx, x0, topY, maxW, seriesList, st, ink) {
    if (typeof isPlotLegendVisible === "function" && !isPlotLegendVisible("sv-main-canvas")) return;
    if (!seriesList || !seriesList.length) return;
    const ff = st.fontFamily;
    const showLine = (SV_STATE.fitMode || "connect") !== "scatter";
    const lineStyle = SV_STATE.lineStyle || "auto";

    // Auto-scale legend font gracefully down only if needed so ALL items stay cleanly on 1 horizontal row within maxW
    let legSz = Math.min(11.5, Math.max(9.8, (st.legendSize || 11) - 0.3));
    const swatchW = showLine ? 18 : 10;
    let itemGap = 11;
    let padX = 9;
    let itemMetrics = [];
    let totalW = 0;

    const measureAll = (sz, gap, px) => {
      const m = seriesList.map(s => {
        let lblW = 0;
        if (Array.isArray(s.richLabel)) {
          lblW = _measureRichTextW(ctx, s.richLabel, sz, st);
        } else {
          ctx.save();
          ctx.font = `bold ${sz}px ${ff}`;
          lblW = ctx.measureText(s.label || "").width;
          ctx.restore();
        }
        return { s, lblW, w: swatchW + 4 + lblW };
      });
      const tw = px * 2 + m.reduce((a, b) => a + b.w, 0) + Math.max(0, m.length - 1) * gap;
      return { m, tw };
    };

    for (let attempt = 0; attempt < 6; attempt++) {
      const resM = measureAll(legSz, itemGap, padX);
      itemMetrics = resM.m;
      totalW = resM.tw;
      if (totalW <= maxW) break;
      legSz = Math.max(8.6, legSz - 0.6);
      itemGap = Math.max(6, itemGap - 1.2);
      padX = Math.max(6, padX - 0.8);
    }

    const boxH = 23;
    const boxW = Math.min(maxW, Math.ceil(totalW));
    const bx = x0;
    const by = topY;
    const cy = by + boxH * 0.5;

    ctx.save();
    ctx.fillStyle = "rgba(255,255,255,0.97)";
    ctx.strokeStyle = "#cbd5e1";
    ctx.lineWidth = 0.95;
    ctx.fillRect(bx, by, boxW, boxH);
    ctx.strokeRect(bx, by, boxW, boxH);

    // Clip safely inside box so even extreme custom labels never bleed outside panel width
    ctx.beginPath();
    ctx.rect(bx + 1, by + 1, Math.max(10, boxW - 2), boxH - 2);
    ctx.clip();

    let curX = bx + padX;
    itemMetrics.forEach(({ s, lblW }) => {
      const cxSw = curX + swatchW * 0.5;
      if (showLine) {
        ctx.save();
        ctx.strokeStyle = s.hex;
        ctx.lineWidth = 1.9;
        const isDashed = lineStyle === "dashed" || (lineStyle === "auto" && Boolean(s.dashed));
        if (isDashed) ctx.setLineDash([4, 2.5]);
        ctx.beginPath();
        ctx.moveTo(curX, cy);
        ctx.lineTo(curX + swatchW, cy);
        ctx.stroke();
        ctx.restore();
      }
      _drawGlossySphere(ctx, cxSw, cy, 3.4, s.sphere);
      const tx = curX + swatchW + 4;
      if (Array.isArray(s.richLabel)) {
        _drawRichTextSt(ctx, s.richLabel, tx, cy, "left", legSz, st, ink);
      } else {
        ctx.fillStyle = ink;
        ctx.font = `bold ${legSz}px ${ff}`;
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        ctx.fillText(s.label || "", tx, cy);
      }
      curX = tx + lblW + itemGap;
    });
    ctx.restore();
  }

  // Build interpolated Case + Result at any fractional index floatIdx (for silky-smooth Play / GIF / Video!)
  function _svBuildInterpolatedFrame(floatIdxOverride = null) {
    if (!SV_STATE.cases.length || !SV_STATE.results.length) return null;
    const maxI = SV_STATE.cases.length - 1;
    let fIdx = (floatIdxOverride !== null && floatIdxOverride !== undefined)
      ? Number(floatIdxOverride)
      : (SV_STATE.animFloatIdx !== null && SV_STATE.animFloatIdx !== undefined
          ? Number(SV_STATE.animFloatIdx)
          : SV_STATE.activeCaseIdx);
    fIdx = Math.max(0, Math.min(maxI, Number.isFinite(fIdx) ? fIdx : 0));
    const i0 = Math.floor(fIdx);
    const i1 = Math.min(maxI, i0 + 1);
    const t = fIdx - i0;
    const c0 = SV_STATE.cases[i0], c1 = SV_STATE.cases[i1];
    const r0 = SV_STATE.results[i0], r1 = SV_STATE.results[i1];
    if (t < 1e-4 || i0 === i1) {
      return { fIdx, c: c0, r: r0, isInterpolated: false };
    }
    const lerp = (a, b) => (Number.isFinite(a) && Number.isFinite(b)) ? (a + (b - a) * t) : a;
    const paramVal = lerp(r0.paramVal, r1.paramVal);
    const efNativeEv = lerp(r0.efNativeEv, r1.efNativeEv);
    const v1Hi = lerp(r0.v1Hi, r1.v1Hi), v1Lo = lerp(r0.v1Lo, r1.v1Lo);
    const v2Hi = lerp(r0.v2Hi, r1.v2Hi), v2Lo = lerp(r0.v2Lo, r1.v2Lo);
    const c1Hi = lerp(r0.c1Hi, r1.c1Hi), c1Lo = lerp(r0.c1Lo, r1.c1Lo);
    const c2Hi = lerp(r0.c2Hi, r1.c2Hi), c2Lo = lerp(r0.c2Lo, r1.c2Lo);
    const absSpinVK = Math.abs(v1Hi - v1Lo) * 1000;
    const absSpinVKp = Math.abs(v2Hi - v2Lo) * 1000;
    const absSpinCK = Math.abs(c1Hi - c1Lo) * 1000;
    const absSpinCKp = Math.abs(c2Hi - c2Lo) * 1000;
    const dValleyV = (v1Hi - v2Hi) * 1000;
    const dValleyC = (c1Lo - c2Lo) * 1000;

    // Interpolate full band dispersion curves when k-grid & band counts match
    let interpUp = c0.bandsUp;
    let interpDn = c0.bandsDn;
    if (c0.kNorm.length === c1.kNorm.length && c0.bandsUp.length === c1.bandsUp.length) {
      interpUp = c0.bandsUp.map((b0, bi) => {
        const b1 = c1.bandsUp[bi];
        return b0.map((ev, ki) => lerp(ev, b1[ki]));
      });
      if (c0.bandsDn && c1.bandsDn && c0.bandsDn.length === c1.bandsDn.length) {
        interpDn = c0.bandsDn.map((b0, bi) => {
          const b1 = c1.bandsDn[bi];
          return b0.map((ev, ki) => lerp(ev, b1[ki]));
        });
      }
    }
    const paramDisp = Number(paramVal).toFixed(2).replace(/\.?0+$/, "") || "0";
    const cInterp = {
      ...c0,
      label: `${SV_STATE.paramName}: ${paramDisp}${SV_STATE.paramUnit ? " " + SV_STATE.paramUnit : ""}`,
      paramVal,
      efNativeEv,
      bandsUp: interpUp,
      bandsDn: interpDn
    };
    const rInterp = {
      ...r0,
      paramVal,
      efNativeEv,
      v1Kpos: lerp(r0.v1Kpos, r1.v1Kpos),
      v2Kpos: lerp(r0.v2Kpos, r1.v2Kpos),
      v1Up: lerp(r0.v1Up, r1.v1Up), v1Dn: lerp(r0.v1Dn, r1.v1Dn),
      v2Up: lerp(r0.v2Up, r1.v2Up), v2Dn: lerp(r0.v2Dn, r1.v2Dn),
      c1Up: lerp(r0.c1Up, r1.c1Up), c1Dn: lerp(r0.c1Dn, r1.c1Dn),
      c2Up: lerp(r0.c2Up, r1.c2Up), c2Dn: lerp(r0.c2Dn, r1.c2Dn),
      v1Hi, v1Lo, v2Hi, v2Lo, c1Hi, c1Lo, c2Hi, c2Lo,
      vbmK: v1Hi, vbmKp: v2Hi, cbmK: c1Lo, cbmKp: c2Lo,
      absSpinVK, absSpinVKp, absSpinCK, absSpinCKp,
      dSpinVK: absSpinVK, dSpinVKp: absSpinVKp, dSpinCK: absSpinCK, dSpinCKp: absSpinCKp,
      dValleyV, dValleyC,
      dValleyOpt: lerp(r0.dValleyOpt, r1.dValleyOpt),
      pValleyV: lerp(r0.pValleyV, r1.pValleyV),
      pValleyC: lerp(r0.pValleyC, r1.pValleyC),
      pSpinNetAsym: lerp(r0.pSpinNetAsym, r1.pSpinNetAsym)
    };
    return { fIdx, c: cInterp, r: rInterp, isInterpolated: true };
  }

  // --------------------------------------------------------------------------
  // VIEW 1: Band Structure + VBM/CBM Splitting Arrows + Toggleable VBM & CBM Zoom Insets
  // Supports 4 balanced publication layouts:
  //   (1) VBM + CBM ON -> Main Band Plot + 2×2 Right Grid (Top: CBM @ K/K', Bottom: VBM @ K/K')
  //   (2) VBM Only ON  -> Main Band Plot + 1×2 Right Column (VBM @ K / K')
  //   (3) CBM Only ON  -> Main Band Plot + 1×2 Right Column (CBM @ K / K')
  //   (4) Both OFF     -> Clean Full-Width Band Structure
  // --------------------------------------------------------------------------
  function _renderBandView(ctx, W, H, st, subRects, animFrame = null, vpPanels = null) {
    const c = animFrame ? animFrame.c : SV_STATE.cases[SV_STATE.activeCaseIdx];
    const r = animFrame ? animFrame.r : SV_STATE.results[SV_STATE.activeCaseIdx];
    if (!c || !r) return;

    const ff = st.fontFamily;
    const ink = st.inkColor || "#000000";
    const svPal = _getSvPalette();
    const showV = SV_STATE.showVbmInsets !== false;
    const showC = SV_STATE.showCbmInsets !== false;
    const showAnyInset = showV || showC;
    const showBothInsets = showV && showC;

    const padL = 70, padB = 54;
    const insetGapX = 10, insetGapY = showBothInsets ? 12 : 14;
    const insetCellW = showBothInsets ? 186 : 245;
    const insetTotalW = showBothInsets ? (insetCellW * 2 + insetGapX) : (showAnyInset ? insetCellW : 0);
    const padR = showAnyInset ? (insetTotalW + 28) : 26;
    const pw = Math.max(260, W - padL - padR);

    // Measure Title + Outside Upper/Lower Legend upfront so they NEVER collide even with long E_F labels!
    const titleSegs = [{ t: `Band Structure — ${c.label}` }];
    if (c.hasExplicitEf) {
      titleSegs.push({ t: "  ·  " }, { t: "E", it: true }, { t: "F", sub: true, it: true }, { t: ` = ${_fmtMinus(c.efNativeEv.toFixed(3))} eV` });
    }
    const titleSz = st.titleSize || 14;
    const titleW = _measureRichTextW(ctx, titleSegs, titleSz, st);
    const legSz = Math.max(10.2, Math.min(11.5, st.legendSize || 11));
    ctx.save();
    ctx.font = `bold ${legSz}px ${ff}`;
    const wUp = ctx.measureText("Upper band").width;
    const wLo = ctx.measureText("Lower band").width;
    ctx.restore();
    const legTotalW = 22 + wUp + 16 + 22 + wLo;
    const svLegOnBand = typeof isPlotLegendVisible !== "function" || isPlotLegendVisible("sv-main-canvas");
    const stackTitleAndLeg = svLegOnBand && ((titleW + 16 + legTotalW) > pw);

    const padT = stackTitleAndLeg ? 66 : 46;
    const ph = Math.max(200, H - padT - padB);

    const vpA = (vpPanels && typeof PlotViewportEngine !== "undefined")
      ? PlotViewportEngine.getViewport("sv-main-canvas", "band", "A")
      : null;
    const [kMin, kMax] = (vpA && typeof PlotViewportEngine !== "undefined")
      ? PlotViewportEngine.applyRange(0, 1, vpA, "x")
      : [0, 1];
    const [eMin, eMax] = (vpA && typeof PlotViewportEngine !== "undefined")
      ? PlotViewportEngine.applyRange(SV_STATE.bandEmin, SV_STATE.bandEmax, vpA, "y")
      : [SV_STATE.bandEmin, SV_STATE.bandEmax];
    const toX = (kn) => padL + ((kn - kMin) / Math.max(1e-9, kMax - kMin)) * pw;
    const toY = (ev) => padT + ((eMax - ev) / Math.max(1e-9, eMax - eMin)) * ph;

    SV_STATE.plotBoxes = [{ type: "band", panelKey: "A", x: padL, y: padT, w: pw, h: ph, kMin, kMax, eMin, eMax }];
    if (vpPanels) {
      vpPanels.push({
        key: "A", label: "(a) Band Structure",
        px: padL, py: padT, pw, ph,
        hitX: 0, hitY: 0, hitW: showAnyInset ? (padL + pw + 12) : W, hitH: H,
        baseX: [0, 1], baseY: [SV_STATE.bandEmin, SV_STATE.bandEmax]
      });
    }

    // Draw Title cleanly above plot frame
    _drawRichTextSt(ctx, titleSegs, padL, stackTitleAndLeg ? 20 : (padT - 18), "left", titleSz, st, ink);

    // Clean outside-top horizontal legend (Upper band / Lower band) — ZERO overlap with title or curves!
    if (svLegOnBand) {
      const ly = stackTitleAndLeg ? 45 : (padT - 18);
      ctx.save();
      ctx.font = `bold ${legSz}px ${ff}`;
      ctx.textBaseline = "middle";
      ctx.textAlign = "left";
      const xUpLine = stackTitleAndLeg ? (padL + 2) : (padL + pw - legTotalW);
      const xUpLbl = xUpLine + 22;
      const xLoLine = xUpLbl + wUp + 16;
      const xLoLbl = xLoLine + 22;

      ctx.lineWidth = Math.max(2.0, st.lineWidth || 1.8);
      ctx.strokeStyle = svPal.upper;
      ctx.beginPath(); ctx.moveTo(xUpLine, ly); ctx.lineTo(xUpLine + 16, ly); ctx.stroke();
      _drawGlossySphere(ctx, xUpLine + 8, ly, 3.5, svPal.upper);
      ctx.fillStyle = ink;
      ctx.fillText("Upper band", xUpLbl, ly);

      ctx.strokeStyle = svPal.lower;
      ctx.beginPath(); ctx.moveTo(xLoLine, ly); ctx.lineTo(xLoLine + 16, ly); ctx.stroke();
      _drawGlossySphere(ctx, xLoLine + 8, ly, 3.5, svPal.lower);
      ctx.fillText("Lower band", xLoLbl, ly);
      ctx.restore();
    }

    const ticks = _getActiveTicks(c);
    const yTickVals = _niceTicks(eMin, eMax, 6);
    const yTickPx = yTickVals.map(toY).filter(py => py >= padT - 1 && py <= padT + ph + 1);
    const visibleTicks = ticks.filter(t => t.pos >= kMin - 1e-6 && t.pos <= kMax + 1e-6);
    const xTickPx = visibleTicks.map(t => toX(t.pos));

    // Unified subtle/solid grid
    _drawGridUnified(ctx, padL, padT, pw, ph, st, [], yTickPx);

    ctx.save();
    ctx.beginPath();
    ctx.rect(padL, padT, pw, ph);
    ctx.clip();

    // Subtle highlight bands around Valley 1 (K) and Valley 2 (K')
    const winPx = Math.max(4, SV_STATE.searchWindow * pw);
    ctx.fillStyle = "rgba(217, 4, 41, 0.05)";
    ctx.fillRect(toX(SV_STATE.valley1Pos) - winPx, padT, winPx * 2, ph);
    ctx.fillStyle = "rgba(29, 78, 216, 0.05)";
    ctx.fillRect(toX(SV_STATE.valley2Pos) - winPx, padT, winPx * 2, ph);

    // High-symmetry vertical guides
    ctx.strokeStyle = "#cbd5e1";
    ctx.lineWidth = 1;
    ticks.forEach(t => {
      const tx = Math.round(toX(t.pos)) + 0.5;
      ctx.beginPath();
      ctx.moveTo(tx, padT);
      ctx.lineTo(tx, padT + ph);
      ctx.stroke();
    });

    // Common Fermi Level dashed line
    const efY = SV_STATE.commonEfY;
    if (SV_STATE.showFermiLine && efY >= eMin && efY <= eMax) {
      _drawCommonFermiLine(ctx, padL, padL + pw, toY(efY), st, { color: "#dc2626", tagAlign: "right" });
    }

    // Draw bands cleanly: highlight Upper/Lower VBM & CBM bands in active palette colors
    const lw = st.lineWidth || 1.8;
    const drawSingleBand = (b, strokeColor, lineW, alpha = 1.0) => {
      if (!b) return;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = lineW;
      ctx.beginPath();
      let started = false;
      for (let i = 0; i < c.kNorm.length; i++) {
        const ev = b[i];
        if (!Number.isFinite(ev)) { started = false; continue; }
        const px = toX(c.kNorm[i]), py = toY(ev);
        if (!started) { ctx.moveTo(px, py); started = true; }
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
      ctx.restore();
    };

    const bi = r.bandIndicesUsed || {};
    if (c.ns >= 2 && c.bandsDn) {
      c.bandsUp.forEach((b, idx) => {
        const isEdge = (idx === bi.vuIdx || idx === bi.cuIdx);
        drawSingleBand(b, isEdge ? svPal.upper : "#94a3b8", isEdge ? lw : Math.max(1.1, lw * 0.7), isEdge ? 1.0 : 0.7);
      });
      c.bandsDn.forEach((b, idx) => {
        const isEdge = (idx === bi.vdIdx || idx === bi.cdIdx);
        drawSingleBand(b, isEdge ? svPal.lower : "#94a3b8", isEdge ? lw : Math.max(1.1, lw * 0.7), isEdge ? 1.0 : 0.7);
      });
    } else {
      c.bandsUp.forEach((b, idx) => {
        if (idx === bi.vt || idx === bi.ct || idx === bi.vb || idx === bi.cb) return;
        drawSingleBand(b, "#64748b", Math.max(1.1, lw * 0.72), 0.72);
      });
      if (Number.isInteger(bi.vb)) drawSingleBand(c.bandsUp[bi.vb], svPal.lower, lw * 1.15, 1.0);
      if (Number.isInteger(bi.cb)) drawSingleBand(c.bandsUp[bi.cb], svPal.lower, lw * 1.15, 1.0);
      if (Number.isInteger(bi.vt)) drawSingleBand(c.bandsUp[bi.vt], svPal.upper, lw * 1.15, 1.0);
      if (Number.isInteger(bi.ct)) drawSingleBand(c.bandsUp[bi.ct], svPal.upper, lw * 1.15, 1.0);
    }

    // Highlight VBM & CBM Upper / Lower points at Valley 1 & Valley 2 (matching exact curve color!)
    const x1 = toX(r.v1Kpos);
    const x2 = toX(r.v2Kpos);
    const isColSpin = (c.ns >= 2 && Boolean(c.bandsDn));
    _drawGlossySphere(ctx, x1, toY(isColSpin ? r.v1Up : r.v1Hi), 4.4, svPal.upper);
    _drawGlossySphere(ctx, x1, toY(isColSpin ? r.v1Dn : r.v1Lo), 4.4, svPal.lower);
    _drawGlossySphere(ctx, x1, toY(isColSpin ? r.c1Up : r.c1Hi), 4.0, svPal.upper);
    _drawGlossySphere(ctx, x1, toY(isColSpin ? r.c1Dn : r.c1Lo), 4.0, svPal.lower);

    _drawGlossySphere(ctx, x2, toY(isColSpin ? r.v2Up : r.v2Hi), 4.4, svPal.upper);
    _drawGlossySphere(ctx, x2, toY(isColSpin ? r.v2Dn : r.v2Lo), 4.4, svPal.lower);
    _drawGlossySphere(ctx, x2, toY(isColSpin ? r.c2Up : r.c2Hi), 4.0, svPal.upper);
    _drawGlossySphere(ctx, x2, toY(isColSpin ? r.c2Dn : r.c2Lo), 4.0, svPal.lower);

    if (SV_STATE.showArrows) {
      _drawDoubleArrow(ctx, x1 + 10, toY(r.v1Hi), toY(r.v1Lo), `ΔE(${SV_STATE.valley1Label}) = ${r.absSpinVK.toFixed(1)} meV`, "#991b1b", "right");
      _drawDoubleArrow(ctx, x2 - 10, toY(r.v2Hi), toY(r.v2Lo), `ΔE(${SV_STATE.valley2Label}) = ${r.absSpinVKp.toFixed(1)} meV`, "#1e3a8a", "left");
    }
    if (SV_STATE.showCbmArrows) {
      const yC1Mid = (toY(r.c1Hi) + toY(r.c1Lo)) * 0.5;
      const yC2Mid = (toY(r.c2Hi) + toY(r.c2Lo)) * 0.5;
      if (Math.abs(toY(r.c1Lo) - toY(r.c1Hi)) >= 8) {
        _drawDoubleArrow(ctx, x1 + 10, toY(r.c1Hi), toY(r.c1Lo), `ΔE_C(${SV_STATE.valley1Label}) = ${r.absSpinCK.toFixed(1)} meV`, "#991b1b", "right");
      } else {
        _drawRichTextSt(ctx, [
          { t: "ΔE", bold: true }, { t: "C", sub: true, bold: true }, { t: `(${SV_STATE.valley1Label}) = ${r.absSpinCK.toFixed(1)} meV`, bold: true }
        ], x1 + 10, yC1Mid + 14, "left", 10.5, st, "#991b1b", true);
      }
      if (Math.abs(toY(r.c2Lo) - toY(r.c2Hi)) >= 8) {
        _drawDoubleArrow(ctx, x2 - 10, toY(r.c2Hi), toY(r.c2Lo), `ΔE_C(${SV_STATE.valley2Label}) = ${r.absSpinCKp.toFixed(1)} meV`, "#1e3a8a", "left");
      } else {
        _drawRichTextSt(ctx, [
          { t: "ΔE", bold: true }, { t: "C", sub: true, bold: true }, { t: `(${SV_STATE.valley2Label}) = ${r.absSpinCKp.toFixed(1)} meV`, bold: true }
        ], x2 - 10, yC2Mid + 14, "right", 10.5, st, "#1e3a8a", true);
      }
    }

    ctx.restore();

    // Unified publication border & inward/outward ticks matching Tabs 1, 2 & Data Analysis!
    _drawAxisBoxUnified(ctx, padL, padT, pw, ph, st, {
      xTicks: xTickPx,
      yTicks: yTickPx,
      mirrorTop: true,
      mirrorRight: true
    });

    // Y-axis tick labels (adaptive precision so zoomed ranges never show duplicate rounded ticks!)
    ctx.fillStyle = ink;
    ctx.font = `${st.tickSize || 12}px ${ff}`;
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    const tickPad = st.tickDir === "out" ? 11 : 7;
    const bandStep = yTickVals.length >= 2 ? Math.abs(yTickVals[1] - yTickVals[0]) : Math.abs(eMax - eMin);
    const bandDec = bandStep < 0.01 ? 3 : (bandStep < 0.095 ? 2 : 1);
    yTickVals.forEach(yv => {
      const py = toY(yv);
      if (py < padT + 2 || py > padT + ph - 2) return;
      ctx.fillText(Math.abs(yv) < 1e-6 ? "0" : _fmtMinus(yv.toFixed(bandDec)), padL - tickPad, py);
    });
    _drawEnergyYAxisLabel(ctx, 19, padT + ph / 2, st, "Energy  ");

    // X-axis high-symmetry labels
    ctx.font = `${st.boldAxes === false ? "" : "bold "}${st.axisLabelSize || 13}px ${ff}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    visibleTicks.forEach(t => {
      ctx.fillText(t.label, toX(t.pos), padT + ph + (st.tickDir === "out" ? 10 : 7));
    });

    // Register main panel rect for right-click single-panel Copy HD / TSV!
    subRects.push({
      key: "sv_band_main",
      label: `Band Structure (${c.label})`,
      x: 0, y: 0, w: showAnyInset ? (padL + pw + 12) : W, h: H,
      pngName: `SpinValley_BandStructure_${c.paramVal}.png`,
      buildExactTable: () => _buildActiveBandTable(c)
    });

    // Optional Right-Side Magnified Zoom Insets (VBM and/or CBM around K and K'!)
    if (showAnyInset) {
      const gridX0 = padL + pw + 16;
      const cellH = (ph - insetGapY) / 2;
      const syncY = SV_STATE.syncInsetY !== false;

      // Helper to measure CBM horizontal k-reach for adaptive U-curve framing
      const measureCbmReach = (vPos, yCeiling) => {
        const refBand = (isColSpin && Number.isInteger(bi.cdIdx) && c.bandsDn[bi.cdIdx])
          ? c.bandsDn[bi.cdIdx]
          : (Number.isInteger(bi.cb) ? c.bandsUp[bi.cb] : null);
        if (!refBand || c.kNorm.length < 6) return 0;
        let kIdxCenter = 0, bestD = Infinity;
        for (let i = 0; i < c.kNorm.length; i++) {
          const d = Math.abs(c.kNorm[i] - vPos);
          if (d < bestD) { bestD = d; kIdxCenter = i; }
        }
        let reachL = 0, reachR = 0;
        for (let i = kIdxCenter; i >= 0; i--) {
          if (refBand[i] >= yCeiling || Math.abs(c.kNorm[i] - vPos) >= 0.085) { reachL = Math.abs(c.kNorm[i] - vPos); break; }
        }
        for (let i = kIdxCenter; i < c.kNorm.length; i++) {
          if (refBand[i] >= yCeiling || Math.abs(c.kNorm[i] - vPos) >= 0.085) { reachR = Math.abs(c.kNorm[i] - vPos); break; }
        }
        return Math.max(reachL, reachR);
      };

      // Precompute shared K/K' Y-ranges & k-widths so Fermi level E_F aligns 100% horizontally across K and K'!
      let sharedVbm = null;
      let sharedCbm = null;
      if (syncY) {
        const vAll = [r.v1Hi, r.v1Lo, r.v2Hi, r.v2Lo].filter(Number.isFinite);
        if (vAll.length) {
          const vTop = Math.max(...vAll), vBot = Math.min(...vAll);
          const vSpanBase = Math.max(0.10, (vTop - vBot) * 1.85);
          let vMin = vBot - vSpanBase * 0.34;
          let vMax = Math.max(vTop + vSpanBase * 0.28, vMin + vSpanBase);
          if (SV_STATE.showFermiLine && Number.isFinite(efY) && efY >= vBot - 0.18 && efY <= vTop + 0.18) {
            vMin = Math.min(vMin, efY - vSpanBase * 0.14);
            vMax = Math.max(vMax, efY + vSpanBase * 0.14);
          }
          sharedVbm = { yMin: vMin, yMax: vMax, dk: 0.085 };
        }
        const cAll = [r.c1Hi, r.c1Lo, r.c2Hi, r.c2Lo].filter(Number.isFinite);
        if (cAll.length) {
          const cTop = Math.max(...cAll), cBot = Math.min(...cAll);
          const cSpanBase = Math.max(0.036, (cTop - cBot) * 2.2);
          let cMin = cBot - cSpanBase * 0.26;
          let cMax = Math.max(cTop + cSpanBase * 0.50, cMin + cSpanBase);
          if (SV_STATE.showFermiLine && Number.isFinite(efY) && efY >= cBot - 0.15 && efY <= cTop + 0.15) {
            cMin = Math.min(cMin, efY - cSpanBase * 0.14);
            cMax = Math.max(cMax, efY + cSpanBase * 0.14);
          }
          const reachBoth = Math.max(measureCbmReach(r.v1Kpos, cMax), measureCbmReach(r.v2Kpos, cMax));
          const cDk = reachBoth > 0.004 ? Math.max(0.022, Math.min(0.082, reachBoth * 1.28)) : 0.038;
          sharedCbm = { yMin: cMin, yMax: cMax, dk: cDk };
        }
      }

      const drawEdgeInset = (ix, iy, iw, ih, opts) => {
        const { key, edgeType, valleyLbl, title, vPos, eUp, eDn, eColUp, eColDn, splitMeV, altSplitMeV, accent, sharedWin } = opts;
        const isCbm = edgeType === "cbm";
        const isCompact = iw < 210;

        // Clean card background & subtle header tint
        ctx.fillStyle = isCbm ? "#f8fbff" : "#faf8f5";
        ctx.fillRect(ix, iy, iw, ih);
        ctx.strokeStyle = isCbm ? "#bfdbfe" : "#cbd5e1";
        ctx.lineWidth = 1.05;
        ctx.strokeRect(ix, iy, iw, ih);

        // Inset Title
        ctx.fillStyle = accent;
        ctx.font = `bold ${isCompact ? 11 : 11.5}px ${ff}`;
        ctx.textAlign = "left";
        ctx.textBaseline = "top";
        ctx.fillText(title, ix + 8, iy + 6);

        // Physically tailored vertical framing (shared across K & K' when syncInsetY is ON so E_F aligns horizontally!)
        let iyMinBase, iyMaxBase, vSpanBase;
        if (sharedWin) {
          iyMinBase = sharedWin.yMin;
          iyMaxBase = sharedWin.yMax;
          vSpanBase = Math.max(1e-4, iyMaxBase - iyMinBase);
        } else {
          const dE = Math.abs(eUp - eDn);
          const vMid = (eUp + eDn) * 0.5;
          vSpanBase = isCbm ? Math.max(0.036, dE * 3.4) : Math.max(0.10, dE * 2.25);
          iyMinBase = isCbm ? (vMid - vSpanBase * 0.38) : (vMid - vSpanBase * 0.56);
          iyMaxBase = isCbm ? (vMid + vSpanBase * 0.62) : (vMid + vSpanBase * 0.44);
        }
        const vpIn = (vpPanels && typeof PlotViewportEngine !== "undefined")
          ? PlotViewportEngine.getViewport("sv-main-canvas", "band", key)
          : null;
        const [iyMin, iyMax] = (vpIn && typeof PlotViewportEngine !== "undefined")
          ? PlotViewportEngine.applyRange(iyMinBase, iyMaxBase, vpIn, "y")
          : [iyMinBase, iyMaxBase];
        const vSpan = Math.max(1e-4, iyMax - iyMin);
        const tickDec = vSpan < 0.14 ? 3 : 2;
        const innerPadL = isCompact ? (tickDec === 3 ? 43 : 39) : (tickDec === 3 ? 48 : 44);
        const innerPadR = isCompact ? 7 : 10;
        const bx = ix + innerPadL;
        const by = iy + 23;
        const bw = Math.max(70, iw - innerPadL - innerPadR);
        const bh = Math.max(60, ih - 48);

        // Adaptive horizontal k-window (shared across K & K' when syncY is ON for 1:1 curvature comparison!)
        const hiSoc = isCbm ? bi.ct : bi.vt;
        const loSoc = isCbm ? bi.cb : bi.vb;
        const upCol = isCbm ? bi.cuIdx : bi.vuIdx;
        const dnCol = isCbm ? bi.cdIdx : bi.vdIdx;
        let dkBase = sharedWin ? sharedWin.dk : (isCbm ? 0.038 : 0.085);
        if (!sharedWin && isCbm) {
          const reach = measureCbmReach(vPos, iyMaxBase);
          if (reach > 0.004) dkBase = Math.max(0.022, Math.min(0.082, reach * 1.28));
        }
        const [ikMin, ikMax] = (vpIn && typeof PlotViewportEngine !== "undefined")
          ? PlotViewportEngine.applyRange(vPos - dkBase, vPos + dkBase, vpIn, "x")
          : [vPos - dkBase, vPos + dkBase];
        const dk = 0.5 * (ikMax - ikMin);
        const toIx = (kn) => bx + ((kn - ikMin) / Math.max(1e-9, ikMax - ikMin)) * bw;
        const toIy = (ev) => by + ((iyMax - ev) / Math.max(1e-9, iyMax - iyMin)) * bh;
        if (vpPanels) {
          vpPanels.push({
            key, label: title,
            px: bx, py: by, pw: bw, ph: bh,
            hitX: ix, hitY: iy, hitW: iw, hitH: ih,
            baseX: [vPos - dkBase, vPos + dkBase], baseY: [iyMinBase, iyMaxBase]
          });
        }

        ctx.save();
        ctx.beginPath();
        ctx.rect(bx, by, bw, bh);
        ctx.clip();
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(bx, by, bw, bh);

        // Vertical valley symmetry line
        ctx.strokeStyle = "#e2e8f0";
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(toIx(vPos), by); ctx.lineTo(toIx(vPos), by + bh); ctx.stroke();

        // Common Fermi level inside inset if visible (horizontally aligned across K & K'!)
        const hasEfInBox = SV_STATE.showFermiLine && Number.isFinite(efY) && efY >= iyMin && efY <= iyMax;
        const efPx = hasEfInBox ? toIy(efY) : NaN;
        if (hasEfInBox) {
          _drawCommonFermiLine(ctx, bx, bx + bw, efPx, st, { color: "#dc2626", lineWidth: 1.05, showTag: false });
        }

        const drawMiniOne = (b, col, widthPx, alpha = 1.0) => {
          if (!b) return;
          ctx.save();
          ctx.globalAlpha = alpha;
          ctx.strokeStyle = col;
          ctx.lineWidth = widthPx;
          ctx.beginPath();
          let stDraw = false;
          for (let i = 0; i < c.kNorm.length; i++) {
            if (Math.abs(c.kNorm[i] - vPos) > dk * 1.25) { stDraw = false; continue; }
            const px = toIx(c.kNorm[i]), py = toIy(b[i]);
            if (!stDraw) { ctx.moveTo(px, py); stDraw = true; } else ctx.lineTo(px, py);
          }
          ctx.stroke();
          ctx.restore();
        };

        if (isColSpin) {
          c.bandsUp.forEach((b, idx) => {
            if (idx === upCol) return;
            drawMiniOne(b, "#94a3b8", 1.0, 0.55);
          });
          c.bandsDn.forEach((b, idx) => {
            if (idx === dnCol) return;
            drawMiniOne(b, "#94a3b8", 1.0, 0.55);
          });
          if (Number.isInteger(dnCol)) drawMiniOne(c.bandsDn[dnCol], svPal.lower, Math.max(1.75, lw));
          if (Number.isInteger(upCol)) drawMiniOne(c.bandsUp[upCol], svPal.upper, Math.max(1.75, lw));
        } else {
          c.bandsUp.forEach((b, idx) => {
            if (idx === hiSoc || idx === loSoc) return;
            drawMiniOne(b, "#94a3b8", 1.0, 0.55);
          });
          if (Number.isInteger(loSoc)) drawMiniOne(c.bandsUp[loSoc], svPal.lower, Math.max(1.8, lw));
          if (Number.isInteger(hiSoc)) drawMiniOne(c.bandsUp[hiSoc], svPal.upper, Math.max(1.8, lw));
        }

        // Glossy markers on the exact split band edges (color-matched to their exact curve!)
        const vx = toIx(vPos);
        const yHiPx = toIy(eUp);
        const yLoPx = toIy(eDn);
        const yRedPx = isColSpin && Number.isFinite(eColUp) ? toIy(eColUp) : yHiPx;
        const yBluPx = isColSpin && Number.isFinite(eColDn) ? toIy(eColDn) : yLoPx;
        _drawGlossySphere(ctx, vx, yRedPx, 3.0, svPal.upper);
        _drawGlossySphere(ctx, vx, yBluPx, 3.0, svPal.lower);

        // Non-clipping splitting arrow + numeric callout
        const pxGap = Math.abs(yLoPx - yHiPx);
        const valText = `${Math.abs(splitMeV).toFixed(1)} meV`;
        const arrowX = vx + (isCompact ? 3 : 4);
        const lblFs = isCompact ? 9.6 : 10.5;
        ctx.font = `bold ${lblFs}px ${ff}`;
        const lblW = ctx.measureText(valText).width;
        const fitsRight = (arrowX + 6 + lblW) <= (bx + bw - 2);

        if (pxGap >= 11) {
          _drawDoubleArrow(ctx, arrowX, yHiPx, yLoPx, "", accent, "right");
        }
        if (pxGap >= 14 && fitsRight) {
          const midY = (yHiPx + yLoPx) * 0.5;
          ctx.save();
          ctx.font = `bold ${lblFs}px ${ff}`;
          ctx.textAlign = "left";
          ctx.textBaseline = "middle";
          ctx.lineWidth = 3.2;
          ctx.strokeStyle = "rgba(255,255,255,0.92)";
          ctx.strokeText(valText, arrowX + 5, midY);
          ctx.fillStyle = accent;
          ctx.fillText(valText, arrowX + 5, midY);
          ctx.restore();
        } else {
          // Place crisp non-overlapping badge in guaranteed empty corner (top-right for VBM, bottom-right for CBM)
          const badgeW = Math.min(bw - 8, lblW + 10);
          const badgeH = 15;
          const badgeX = bx + bw - badgeW - 3;
          const badgeY = isCbm ? (by + bh - badgeH - 3) : (by + 3);
          ctx.save();
          ctx.fillStyle = "rgba(255,255,255,0.92)";
          ctx.strokeStyle = "#cbd5e1";
          ctx.lineWidth = 0.8;
          ctx.fillRect(badgeX, badgeY, badgeW, badgeH);
          ctx.strokeRect(badgeX, badgeY, badgeW, badgeH);
          ctx.fillStyle = accent;
          ctx.font = `bold ${lblFs}px ${ff}`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(valText, badgeX + badgeW * 0.5, badgeY + badgeH * 0.5 + 0.5);
          ctx.restore();
        }
        ctx.restore();

        // Crisp mini plot border & ticks (include E_F tick mark when clearly separated from top/bottom!)
        const showEfTick = hasEfInBox && (efPx > by + 18) && (efPx < by + bh - 18);
        const miniYTicks = showEfTick ? [by + 6, efPx, by + bh - 6] : [by + 6, by + bh - 6];
        _drawAxisBoxUnified(ctx, bx, by, bw, bh, st, { compact: true, yTicks: miniYTicks, mirrorRight: true });

        // Left Y-axis ticks (plus crisp E_F = 0 tick label aligned with red dashed line!)
        const tickFs = Math.max(9.0, (st.tickSize || 12) - (isCompact ? 2.5 : 2));
        ctx.fillStyle = ink;
        ctx.font = `${tickFs}px ${ff}`;
        ctx.textAlign = "right";
        ctx.textBaseline = "middle";
        ctx.fillText(_fmtMinus(iyMax.toFixed(tickDec)), bx - 4, by + 6);
        ctx.fillText(_fmtMinus(iyMin.toFixed(tickDec)), bx - 4, by + bh - 6);
        if (showEfTick) {
          ctx.fillStyle = "#b91c1c";
          ctx.font = `bold ${tickFs}px ${ff}`;
          const efLbl = Math.abs(efY) < 1e-4 ? "0" : _fmtMinus(efY.toFixed(tickDec));
          ctx.fillText(efLbl, bx - 4, efPx);
        }

        // Clean single-line footer inside card (never overflows!)
        if (isCompact) {
          _drawRichTextSt(ctx, [
            { t: "ΔE", bold: true }, { t: isCbm ? "C" : "V", sub: true, bold: true },
            { t: `(${valleyLbl}) = ${Math.abs(splitMeV).toFixed(1)} meV`, bold: true }
          ], ix + iw * 0.5, iy + ih - 11, "center", 10.0, st, ink);
        } else {
          const segsFoot = isCbm
            ? [{ t: "ΔE", bold: true }, { t: "C", sub: true, bold: true }, { t: ` = ${Math.abs(splitMeV).toFixed(1)} · ΔE`, bold: true }, { t: "V", sub: true, bold: true }, { t: ` = ${Math.abs(altSplitMeV).toFixed(1)} meV`, bold: true }]
            : [{ t: "ΔE", bold: true }, { t: "V", sub: true, bold: true }, { t: ` = ${Math.abs(splitMeV).toFixed(1)} · ΔE`, bold: true }, { t: "C", sub: true, bold: true }, { t: ` = ${Math.abs(altSplitMeV).toFixed(1)} meV`, bold: true }];
          _drawRichTextSt(ctx, segsFoot, ix + 9, iy + ih - 11, "left", 10.4, st, ink);
        }

        subRects.push({
          key,
          label: title,
          x: ix - 3, y: iy - 3, w: iw + 6, h: ih + 6,
          efLineY: hasEfInBox ? efPx : null,
          yRange: [iyMin, iyMax],
          pngName: `SpinValley_${key}_${c.paramVal}.png`,
          buildExactTable: () => {
            const bUpper = isColSpin ? (Number.isInteger(upCol) ? c.bandsUp[upCol] : null) : (Number.isInteger(hiSoc) ? c.bandsUp[hiSoc] : null);
            const bLower = isColSpin ? (Number.isInteger(dnCol) ? c.bandsDn[dnCol] : null) : (Number.isInteger(loSoc) ? c.bandsUp[loSoc] : null);
            const rows = [];
            for (let i = 0; i < c.kNorm.length; i++) {
              if (Math.abs(c.kNorm[i] - vPos) > dk * 1.25) continue;
              const uV = bUpper && Number.isFinite(bUpper[i]) ? Number(bUpper[i].toFixed(6)) : "";
              const lV = bLower && Number.isFinite(bLower[i]) ? Number(bLower[i].toFixed(6)) : "";
              const dMeV = (uV !== "" && lV !== "") ? Number(((uV - lV) * 1000).toFixed(3)) : "";
              rows.push([Number(c.kNorm[i].toFixed(6)), uV, lV, dMeV]);
            }
            return {
              title: `${title} (${c.name})`,
              headers: ["k_norm", `${isColSpin ? "SpinUp" : "Upper"}_${isCbm ? "CBM" : "VBM"} (eV)`, `${isColSpin ? "SpinDn" : "Lower"}_${isCbm ? "CBM" : "VBM"} (eV)`, "Splitting (meV)"],
              rows
            };
          }
        });
      };

      const v1 = SV_STATE.valley1Label || "K";
      const v2 = SV_STATE.valley2Label || "K'";

      if (showBothInsets) {
        // Balanced 2×2 Grid: Top Row = CBM (shared Y), Bottom Row = VBM (shared Y & aligned E_F!)
        const col1X = gridX0;
        const col2X = gridX0 + insetCellW + insetGapX;
        const row1Y = padT;
        const row2Y = padT + cellH + insetGapY;

        drawEdgeInset(col1X, row1Y, insetCellW, cellH, {
          key: "sv_inset_cbm_k", edgeType: "cbm", valleyLbl: v1, title: `Zoom CBM @ ${v1}`,
          vPos: r.v1Kpos, eUp: r.c1Hi, eDn: r.c1Lo, eColUp: r.c1Up, eColDn: r.c1Dn, splitMeV: r.absSpinCK, altSplitMeV: r.absSpinVK, accent: "#b91c1c", sharedWin: sharedCbm
        });
        drawEdgeInset(col2X, row1Y, insetCellW, cellH, {
          key: "sv_inset_cbm_kp", edgeType: "cbm", valleyLbl: v2, title: `Zoom CBM @ ${v2}`,
          vPos: r.v2Kpos, eUp: r.c2Hi, eDn: r.c2Lo, eColUp: r.c2Up, eColDn: r.c2Dn, splitMeV: r.absSpinCKp, altSplitMeV: r.absSpinVKp, accent: "#1d4ed8", sharedWin: sharedCbm
        });
        drawEdgeInset(col1X, row2Y, insetCellW, cellH, {
          key: "sv_inset_vbm_k", edgeType: "vbm", valleyLbl: v1, title: `Zoom VBM @ ${v1}`,
          vPos: r.v1Kpos, eUp: r.v1Hi, eDn: r.v1Lo, eColUp: r.v1Up, eColDn: r.v1Dn, splitMeV: r.absSpinVK, altSplitMeV: r.absSpinCK, accent: "#b91c1c", sharedWin: sharedVbm
        });
        drawEdgeInset(col2X, row2Y, insetCellW, cellH, {
          key: "sv_inset_vbm_kp", edgeType: "vbm", valleyLbl: v2, title: `Zoom VBM @ ${v2}`,
          vPos: r.v2Kpos, eUp: r.v2Hi, eDn: r.v2Lo, eColUp: r.v2Up, eColDn: r.v2Dn, splitMeV: r.absSpinVKp, altSplitMeV: r.absSpinCKp, accent: "#1d4ed8", sharedWin: sharedVbm
        });
      } else if (showV) {
        // 1×2 Column: VBM @ K and VBM @ K' (shared Y-scale!)
        drawEdgeInset(gridX0, padT, insetCellW, cellH, {
          key: "sv_inset_vbm_k", edgeType: "vbm", valleyLbl: v1, title: `Zoom VBM @ ${v1}`,
          vPos: r.v1Kpos, eUp: r.v1Hi, eDn: r.v1Lo, eColUp: r.v1Up, eColDn: r.v1Dn, splitMeV: r.absSpinVK, altSplitMeV: r.absSpinCK, accent: "#b91c1c", sharedWin: sharedVbm
        });
        drawEdgeInset(gridX0, padT + cellH + insetGapY, insetCellW, cellH, {
          key: "sv_inset_vbm_kp", edgeType: "vbm", valleyLbl: v2, title: `Zoom VBM @ ${v2}`,
          vPos: r.v2Kpos, eUp: r.v2Hi, eDn: r.v2Lo, eColUp: r.v2Up, eColDn: r.v2Dn, splitMeV: r.absSpinVKp, altSplitMeV: r.absSpinCKp, accent: "#1d4ed8", sharedWin: sharedVbm
        });
      } else if (showC) {
        // 1×2 Column: CBM @ K and CBM @ K' (shared Y-scale!)
        drawEdgeInset(gridX0, padT, insetCellW, cellH, {
          key: "sv_inset_cbm_k", edgeType: "cbm", valleyLbl: v1, title: `Zoom CBM @ ${v1}`,
          vPos: r.v1Kpos, eUp: r.c1Hi, eDn: r.c1Lo, eColUp: r.c1Up, eColDn: r.c1Dn, splitMeV: r.absSpinCK, altSplitMeV: r.absSpinVK, accent: "#b91c1c", sharedWin: sharedCbm
        });
        drawEdgeInset(gridX0, padT + cellH + insetGapY, insetCellW, cellH, {
          key: "sv_inset_cbm_kp", edgeType: "cbm", valleyLbl: v2, title: `Zoom CBM @ ${v2}`,
          vPos: r.v2Kpos, eUp: r.c2Hi, eDn: r.c2Lo, eColUp: r.c2Up, eColDn: r.c2Dn, splitMeV: r.absSpinCKp, altSplitMeV: r.absSpinVKp, accent: "#1d4ed8", sharedWin: sharedCbm
        });
      }
    }
  }

  // --------------------------------------------------------------------------
  // Curve Fitting & Smooth Interpolation Engine (100% Parity with Tab 1!)
  // Supports: Connect Points, Monotone Cubic Spline (PCHIP), Polynomial OLS (Deg 1..4),
  //           Adaptive Gaussian LOESS Smooth, and Scatter Only
  // --------------------------------------------------------------------------
  function _svLinearFit(xs, ys) {
    const n = xs.length;
    if (n < 2) return { slope: 0, intercept: ys[0] || 0, r2: 1 };
    let mx = 0, my = 0;
    for (let i = 0; i < n; i++) { mx += xs[i]; my += ys[i]; }
    mx /= n; my /= n;
    let num = 0, denX = 0, denY = 0;
    for (let i = 0; i < n; i++) {
      const dx = xs[i] - mx, dy = ys[i] - my;
      num += dx * dy; denX += dx * dx; denY += dy * dy;
    }
    const slope = denX > 1e-18 ? num / denX : 0;
    const intercept = my - slope * mx;
    const r2 = (denX > 1e-18 && denY > 1e-18) ? Math.min(1, (num * num) / (denX * denY)) : 1;
    return { slope, intercept, r2 };
  }

  function _svSolveLinearSystem(A, b) {
    const n = b.length;
    const M = A.map((row, i) => [...row, b[i]]);
    for (let col = 0; col < n; col++) {
      let piv = col;
      for (let r = col + 1; r < n; r++) {
        if (Math.abs(M[r][col]) > Math.abs(M[piv][col])) piv = r;
      }
      if (Math.abs(M[piv][col]) < 1e-14) return null;
      if (piv !== col) { const tmp = M[col]; M[col] = M[piv]; M[piv] = tmp; }
      const diag = M[col][col];
      for (let c = col; c <= n; c++) M[col][c] /= diag;
      for (let r = 0; r < n; r++) {
        if (r === col) continue;
        const f = M[r][col];
        for (let c = col; c <= n; c++) M[r][c] -= f * M[col][c];
      }
    }
    return M.map(row => row[n]);
  }

  function _svFormatPolyEquation(coeffs) {
    if (!coeffs || !coeffs.length) return "—";
    const sup = ["", "", "²", "³", "⁴"];
    const fmtNum = (v) => {
      const av = Math.abs(v);
      if (av >= 10) return av.toFixed(2);
      if (av >= 0.1) return av.toFixed(3);
      if (av >= 0.001) return av.toFixed(4);
      return av.toExponential(2);
    };
    const terms = [];
    for (let k = coeffs.length - 1; k >= 0; k--) {
      const c = coeffs[k];
      if (!Number.isFinite(c) || (Math.abs(c) < 1e-9 && coeffs.length > 1)) continue;
      const sign = c < 0 ? "−" : (terms.length ? "+" : "");
      const xPart = k === 0 ? "" : (k === 1 ? "x" : `x${sup[k] || "^" + k}`);
      terms.push(`${terms.length ? " " : ""}${sign}${terms.length ? " " : ""}${fmtNum(c)}${xPart}`);
    }
    return terms.length ? `y = ${terms.join("")}` : "y = 0";
  }

  function _svPolyFit(xs, ys, deg) {
    const n = xs.length;
    const d = Math.max(1, Math.min(deg, n - 1));
    if (n < 2) return { degree: 0, coeffs: [ys[0] || 0], r2: 1, evalAt: () => ys[0] || 0, eqText: "const" };
    let mx = 0;
    for (let i = 0; i < n; i++) mx += xs[i];
    mx /= n;
    let sx = 0;
    for (let i = 0; i < n; i++) sx += (xs[i] - mx) * (xs[i] - mx);
    sx = Math.sqrt(sx / n) || 1.0;

    const us = xs.map(x => (x - mx) / sx);
    const m = d + 1;
    const A = Array.from({ length: m }, () => new Array(m).fill(0));
    const b = new Array(m).fill(0);
    for (let i = 0; i < n; i++) {
      const p = [1];
      for (let k = 1; k <= 2 * d; k++) p.push(p[k - 1] * us[i]);
      for (let r = 0; r < m; r++) {
        b[r] += p[r] * ys[i];
        for (let c = 0; c < m; c++) A[r][c] += p[r + c];
      }
    }
    for (let r = 0; r < m; r++) A[r][r] += 1e-12;
    const uCoeffs = _svSolveLinearSystem(A, b);
    if (!uCoeffs) {
      const lf = _svLinearFit(xs, ys);
      return {
        degree: 1,
        coeffs: [lf.intercept, lf.slope],
        r2: lf.r2,
        evalAt: x => lf.intercept + lf.slope * x,
        eqText: _svFormatPolyEquation([lf.intercept, lf.slope])
      };
    }

    const xCoeffs = new Array(m).fill(0);
    const binom = (nn, kk) => {
      let res = 1;
      for (let j = 1; j <= kk; j++) res = res * (nn - j + 1) / j;
      return res;
    };
    for (let k = 0; k <= d; k++) {
      const ck = uCoeffs[k] / Math.pow(sx, k);
      for (let j = 0; j <= k; j++) {
        xCoeffs[j] += ck * binom(k, j) * Math.pow(-mx, k - j);
      }
    }
    const evalAt = (x) => {
      let val = 0;
      for (let k = d; k >= 0; k--) val = val * x + xCoeffs[k];
      return val;
    };
    let my = 0;
    for (let i = 0; i < n; i++) my += ys[i];
    my /= n;
    let ssRes = 0, ssTot = 0;
    for (let i = 0; i < n; i++) {
      const e = ys[i] - evalAt(xs[i]);
      ssRes += e * e;
      ssTot += (ys[i] - my) * (ys[i] - my);
    }
    const r2 = ssTot > 1e-18 ? Math.max(0, Math.min(1, 1 - ssRes / ssTot)) : 1;
    return { degree: d, coeffs: xCoeffs, r2, evalAt, eqText: _svFormatPolyEquation(xCoeffs) };
  }

  function _svBuildPchipCurve(xs, ys, nSamples = 220) {
    const n = xs.length;
    if (n < 2) return xs.map((x, i) => [x, ys[i]]);
    if (n === 2) return [[xs[0], ys[0]], [xs[1], ys[1]]];
    const ux = [], uy = [];
    for (let i = 0; i < n; i++) {
      if (ux.length && Math.abs(xs[i] - ux[ux.length - 1]) < 1e-9) {
        uy[uy.length - 1] = 0.5 * (uy[uy.length - 1] + ys[i]);
      } else {
        ux.push(xs[i]); uy.push(ys[i]);
      }
    }
    const m = ux.length;
    if (m < 2) return ux.map((x, i) => [x, uy[i]]);
    if (m === 2) return [[ux[0], uy[0]], [ux[1], uy[1]]];
    const h = [], delta = [];
    for (let i = 0; i < m - 1; i++) {
      h.push(ux[i + 1] - ux[i]);
      delta.push((uy[i + 1] - uy[i]) / h[i]);
    }
    const d = new Array(m).fill(0);
    for (let i = 1; i < m - 1; i++) {
      if (delta[i - 1] * delta[i] > 0) {
        const w1 = 2 * h[i] + h[i - 1];
        const w2 = h[i] + 2 * h[i - 1];
        d[i] = (w1 + w2) / (w1 / delta[i - 1] + w2 / delta[i]);
      } else {
        d[i] = 0;
      }
    }
    const endSlope = (h0, h1, del0, del1) => {
      let s = ((2 * h0 + h1) * del0 - h0 * del1) / (h0 + h1);
      if (s * del0 <= 0) return 0;
      if (del0 * del1 <= 0 && Math.abs(s) > Math.abs(3 * del0)) return 3 * del0;
      return s;
    };
    d[0] = endSlope(h[0], h[1], delta[0], delta[1]);
    d[m - 1] = endSlope(h[m - 2], h[m - 3], delta[m - 2], delta[m - 3]);

    const pts = [];
    const x0 = ux[0], x1 = ux[m - 1];
    const steps = Math.max(80, nSamples);
    let seg = 0;
    for (let s = 0; s <= steps; s++) {
      const x = x0 + (x1 - x0) * (s / steps);
      while (seg < m - 2 && x > ux[seg + 1]) seg++;
      const hi = h[seg];
      const t = Math.max(0, Math.min(1, (x - ux[seg]) / hi));
      const t2 = t * t, t3 = t2 * t;
      const h00 = 2 * t3 - 3 * t2 + 1;
      const h10 = t3 - 2 * t2 + t;
      const h01 = -2 * t3 + 3 * t2;
      const h11 = t3 - t2;
      const y = h00 * uy[seg] + h10 * hi * d[seg] + h01 * uy[seg + 1] + h11 * hi * d[seg + 1];
      pts.push([x, y]);
    }
    return pts;
  }

  function _svBuildKernelSmoothCurve(xs, ys, nSamples = 200) {
    const n = xs.length;
    if (n < 2) return { pts: xs.map((x, i) => [x, ys[i]]), r2: 1 };
    const x0 = xs[0], x1 = xs[n - 1];
    const span = Math.max(1e-9, x1 - x0);
    const bw = Math.max(span * 0.16, span / Math.max(2, n - 1) * 1.35);
    const evalAt = (xq) => {
      let sw = 0, swx = 0, swy = 0, swxx = 0, swxy = 0;
      for (let i = 0; i < n; i++) {
        const dx = xs[i] - xq;
        const u = dx / bw;
        const w = Math.exp(-0.5 * u * u);
        sw += w; swx += w * dx; swy += w * ys[i];
        swxx += w * dx * dx; swxy += w * dx * ys[i];
      }
      const det = sw * swxx - swx * swx;
      if (Math.abs(det) > 1e-14) return (swxx * swy - swx * swxy) / det;
      return sw > 1e-14 ? swy / sw : 0;
    };
    let my = 0;
    for (let i = 0; i < n; i++) my += ys[i];
    my /= n;
    let ssRes = 0, ssTot = 0;
    for (let i = 0; i < n; i++) {
      const e = ys[i] - evalAt(xs[i]);
      ssRes += e * e; ssTot += (ys[i] - my) * (ys[i] - my);
    }
    const r2 = ssTot > 1e-18 ? Math.max(0, Math.min(1, 1 - ssRes / ssTot)) : 1;
    const pts = [];
    for (let s = 0; s <= nSamples; s++) {
      const x = x0 + span * (s / nSamples);
      pts.push([x, evalAt(x)]);
    }
    return { pts, r2 };
  }

  function _svComputeCurveFit(rawXs, rawYs, fitMode) {
    const pairs = [];
    for (let i = 0; i < rawXs.length; i++) {
      if (Number.isFinite(rawXs[i]) && Number.isFinite(rawYs[i])) pairs.push([rawXs[i], rawYs[i]]);
    }
    if (!pairs.length) return { mode: fitMode, pts: [], r2: NaN, eqText: "—", label: "—" };
    if (fitMode === "scatter") {
      return { mode: "scatter", pts: [], r2: NaN, eqText: "Scatter only", label: "Scatter" };
    }
    if (fitMode === "connect" || pairs.length < 2) {
      // Preserve exact user-table / dragged order for point-to-point connections!
      return { mode: "connect", pts: pairs, r2: NaN, eqText: "Point-to-point", label: "Connect" };
    }
    // Mathematical interpolation & regression fits require sorted X coordinates
    const sorted = [...pairs].sort((a, b) => a[0] - b[0]);
    const xs = sorted.map(p => p[0]);
    const ys = sorted.map(p => p[1]);
    if (fitMode === "spline") {
      return { mode: "spline", pts: _svBuildPchipCurve(xs, ys, 220), r2: 1.0, eqText: "Monotone Cubic Spline (PCHIP)", label: "Spline" };
    }
    if (fitMode === "smooth") {
      const sm = _svBuildKernelSmoothCurve(xs, ys, 200);
      return { mode: "smooth", pts: sm.pts, r2: sm.r2, eqText: `LOESS Local Linear (R² = ${sm.r2.toFixed(4)})`, label: "LOESS" };
    }
    const degMap = { poly1: 1, poly2: 2, poly3: 3, poly4: 4 };
    const deg = degMap[fitMode] || 1;
    const pf = _svPolyFit(xs, ys, deg);
    const x0 = xs[0], x1 = xs[xs.length - 1];
    const pts = [];
    const N = 220;
    for (let s = 0; s <= N; s++) {
      const x = x0 + (x1 - x0) * (s / N);
      pts.push([x, pf.evalAt(x)]);
    }
    return {
      mode: fitMode,
      degree: pf.degree,
      coeffs: pf.coeffs,
      pts,
      r2: pf.r2,
      eqText: pf.eqText,
      label: `Poly ${pf.degree}`
    };
  }

  function _svFitModeDisplayLabel(fitMode) {
    const map = {
      connect: "Connect Points",
      spline: "Smooth Spline (PCHIP)",
      poly1: "Linear Fit (Deg 1)",
      poly2: "Quadratic Fit (Deg 2)",
      poly3: "Cubic Fit (Deg 3)",
      poly4: "Quartic Fit (Deg 4)",
      smooth: "LOESS Smooth",
      scatter: "Scatter Only"
    };
    return map[fitMode] || "Connect Points";
  }

  function _svDrawFittedSeries(ctx, rawXs, rawYs, toX, toY, opts = {}) {
    const fitMode = SV_STATE.fitMode || "connect";
    const lineStyle = SV_STATE.lineStyle || "auto";
    const isParamFit = fitMode === "poly1" || fitMode === "poly2" || fitMode === "poly3" || fitMode === "poly4" || fitMode === "smooth";
    const fit = _svComputeCurveFit(rawXs, rawYs, fitMode);

    if (fitMode !== "scatter" && fit.pts.length >= 2) {
      ctx.save();
      if (opts.clipRect) {
        const cr = opts.clipRect;
        ctx.beginPath();
        ctx.rect(cr.x, cr.y, cr.w, cr.h);
        ctx.clip();
      }
      ctx.strokeStyle = opts.strokeHex || "#ef233c";
      ctx.lineWidth = isParamFit ? Math.max(2.0, (opts.lw || 1.8) + 0.35) : (opts.lw || 1.8);
      const useDash = lineStyle === "dashed"
        ? true
        : (lineStyle === "solid"
            ? false
            : (opts.autoDashed ? (fitMode === "connect") : Boolean(opts.defaultDashed)));
      if (useDash) ctx.setLineDash([5, 3]);
      ctx.beginPath();
      let started = false;
      for (let i = 0; i < fit.pts.length; i++) {
        const [xv, yv] = fit.pts[i];
        if (!Number.isFinite(xv) || !Number.isFinite(yv)) { started = false; continue; }
        const px = toX(xv), py = toY(yv);
        if (!started) { ctx.moveTo(px, py); started = true; } else ctx.lineTo(px, py);
      }
      ctx.stroke();
      ctx.restore();
    }

    // Always draw crisp glossy 3D circular spheres strictly clipped inside the sub-figure box!
    const rMarker = opts.markerR || SV_STATE.fmt.markerSize || 4.8;
    ctx.save();
    if (opts.clipRect) {
      const cr = opts.clipRect;
      ctx.beginPath();
      ctx.rect(cr.x + 0.5, cr.y + 0.5, Math.max(1, cr.w - 1), Math.max(1, cr.h - 1));
      ctx.clip();
    }
    for (let i = 0; i < rawXs.length; i++) {
      if (!Number.isFinite(rawXs[i]) || !Number.isFinite(rawYs[i])) continue;
      const sx = toX(rawXs[i]), sy = toY(rawYs[i]);
      if (opts.clipRect) {
        const cr = opts.clipRect;
        if (sx < cr.x - rMarker - 2 || sx > cr.x + cr.w + rMarker + 2 || sy < cr.y - rMarker - 2 || sy > cr.y + cr.h + rMarker + 2) continue;
      }
      _drawGlossySphere(ctx, sx, sy, rMarker, opts.sphere || "red");
    }
    ctx.restore();
    return fit;
  }

  // --------------------------------------------------------------------------
  // VIEW 2: Dual-Panel K_C / K_V and -K_C / -K_V vs Parameter (Unified Style!)
  // --------------------------------------------------------------------------
  function _renderDualEdgeView(ctx, W, H, st, subRects, animFrame = null, vpPanels = null) {
    const res = SV_STATE.results;
    if (!res.length) return;
    const ff = st.fontFamily;
    const ink = st.inkColor || "#000000";
    const svPal = _getSvPalette();

    const padL = 74, padR = 24, padT = 46, padB = 58, gapX = 56;
    const panelW = Math.max(200, (W - padL - padR - gapX) / 2);
    const panelH = Math.max(240, H - padT - padB);

    const xs = res.map(r => r.paramVal);
    let xMin = Math.min(...xs), xMax = Math.max(...xs);
    if (xMax === xMin) { xMin -= 1; xMax += 1; }
    const xPad = (xMax - xMin) * 0.06;
    xMin -= xPad; xMax += xPad;

    const allC = res.flatMap(r => [r.c1Hi, r.c1Lo, r.c2Hi, r.c2Lo]).filter(Number.isFinite);
    const allV = res.flatMap(r => [r.v1Hi, r.v1Lo, r.v2Hi, r.v2Lo]).filter(Number.isFinite);
    let cMin = Math.min(...allC), cMax = Math.max(...allC);
    let vMin = Math.min(...allV), vMax = Math.max(...allV);
    const cSpan = Math.max(0.16, cMax - cMin);
    const vSpan = Math.max(0.24, vMax - vMin);
    cMin -= cSpan * 0.22; cMax += cSpan * 0.18;
    vMin -= vSpan * 0.18; vMax += vSpan * 0.16;

    const useBreak = SV_STATE.yBreak && (cMin > vMax + 0.12);
    const topFrac = 0.36;
    const breakGap = 14;
    const efY = SV_STATE.commonEfY;
    const lwGlobal = Math.max(1.2, (st.lineWidth || 1.8) * 0.9);

    SV_STATE.plotBoxes = [];

    const drawSingleValleyPanel = (pIdx, x0, vLabel, keyCHi, keyCLo, keyVHi, keyVLo) => {
      const pKey = pIdx === 0 ? "A" : "B";
      const topH = useBreak ? (panelH * topFrac - breakGap * 0.5) : panelH;
      const botY = useBreak ? (padT + topH + breakGap) : padT;
      const botH = useBreak ? (panelH - topH - breakGap) : panelH;

      const hasPve = Boolean(vpPanels && typeof PlotViewportEngine !== "undefined");
      const vpC = hasPve ? PlotViewportEngine.getViewport("sv-main-canvas", "dual_edge", useBreak ? `${pKey}_C` : pKey) : null;
      const vpV = hasPve ? PlotViewportEngine.getViewport("sv-main-canvas", "dual_edge", useBreak ? `${pKey}_V` : pKey) : null;
      const [xMinP, xMaxP] = hasPve ? PlotViewportEngine.applyRange(xMin, xMax, vpV, "x") : [xMin, xMax];
      const [cMinP, cMaxP] = hasPve ? PlotViewportEngine.applyRange(cMin, cMax, vpC, "y") : [cMin, cMax];
      const [vMinP, vMaxP] = hasPve ? PlotViewportEngine.applyRange(vMin, vMax, vpV, "y") : [vMin, vMax];

      const toX = (xv) => x0 + ((xv - xMinP) / Math.max(1e-9, xMaxP - xMinP)) * panelW;
      let toY_C, toY_V;

      const gMinBase = Math.min(vMin, cMin), gMaxBase = Math.max(vMax, cMax);
      const [gMinP, gMaxP] = (!useBreak && hasPve) ? PlotViewportEngine.applyRange(gMinBase, gMaxBase, vpV, "y") : [gMinBase, gMaxBase];

      if (useBreak) {
        toY_C = (ev) => padT + ((cMaxP - ev) / Math.max(1e-9, cMaxP - cMinP)) * topH;
        toY_V = (ev) => botY + ((vMaxP - ev) / Math.max(1e-9, vMaxP - vMinP)) * botH;
      } else {
        const fn = (ev) => padT + ((gMaxP - ev) / Math.max(1e-9, gMaxP - gMinP)) * panelH;
        toY_C = fn; toY_V = fn;
      }

      SV_STATE.plotBoxes.push({
        type: "dual_edge",
        panelKey: pKey,
        panelIdx: pIdx,
        valleyLabel: vLabel,
        x: x0, y: padT, w: panelW, h: panelH,
        xMin: xMinP, xMax: xMaxP, yMin: useBreak ? vMinP : gMinP, yMax: useBreak ? cMaxP : gMaxP
      });
      if (vpPanels) {
        const hitX = pIdx === 0 ? 0 : (x0 - gapX * 0.45);
        const hitW = pIdx === 0 ? (x0 + panelW + gapX * 0.45) : (W - hitX);
        if (useBreak) {
          vpPanels.push(
            {
              key: `${pKey}_C`, label: `(${pKey.toLowerCase()}) Valley ${vLabel} CBM`,
              px: x0, py: padT, pw: panelW, ph: topH,
              hitX, hitY: 0, hitW, hitH: padT + topH + breakGap * 0.5,
              baseX: [xMin, xMax], baseY: [cMin, cMax]
            },
            {
              key: `${pKey}_V`, label: `(${pKey.toLowerCase()}) Valley ${vLabel} VBM`,
              px: x0, py: botY, pw: panelW, ph: botH,
              hitX, hitY: padT + topH + breakGap * 0.5, hitW, hitH: H - (padT + topH + breakGap * 0.5),
              baseX: [xMin, xMax], baseY: [vMin, vMax]
            }
          );
        } else {
          vpPanels.push({
            key: pKey, label: `(${pKey.toLowerCase()}) Valley ${vLabel}`,
            px: x0, py: padT, pw: panelW, ph: panelH,
            hitX, hitY: 0, hitW, hitH: H,
            baseX: [xMin, xMax], baseY: [gMinBase, gMaxBase]
          });
        }
      }

      ctx.fillStyle = "#ffffff";
      ctx.fillRect(x0, padT, panelW, panelH);

      const xTickVals = _niceTicks(xMinP, xMaxP, 5);
      const xTickPx = xTickVals.map(toX).filter(px => px >= x0 - 1 && px <= x0 + panelW + 1);
      let yTickPxAll = [];
      let yTicksC = [], yTicksV = [], yTicksG = [];
      if (useBreak) {
        yTicksC = _niceTicks(cMinP, cMaxP, 3).filter(yv => { const py = toY_C(yv); return py >= padT + 6 && py <= padT + topH - 6; });
        yTicksV = _niceTicks(vMinP, vMaxP, 4).filter(yv => { const py = toY_V(yv); return py >= botY + 6 && py <= padT + panelH - 6; });
        yTickPxAll = [...yTicksC.map(toY_C), ...yTicksV.map(toY_V)];
      } else {
        yTicksG = _niceTicks(gMinP, gMaxP, 6).filter(yv => { const py = toY_V(yv); return py >= padT + 6 && py <= padT + panelH - 6; });
        yTickPxAll = yTicksG.map(toY_V);
      }

      // Unified background gridlines
      _drawGridUnified(ctx, x0, padT, panelW, panelH, st, xTickPx, yTickPxAll);

      // Common Fermi Level dashed guide line (drawn cleanly in VBM or CBM zone, or continuous!)
      if (SV_STATE.showFermiLine) {
        if (!useBreak) {
          if (efY >= gMinP && efY <= gMaxP) {
            _drawCommonFermiLine(ctx, x0, x0 + panelW, toY_V(efY), st, { color: "#475569", shortTag: pIdx === 0, tagAlign: "right" });
          }
        } else {
          if (efY >= vMinP && efY <= vMaxP) {
            _drawCommonFermiLine(ctx, x0, x0 + panelW, toY_V(efY), st, { color: "#475569", shortTag: true, tagAlign: "right" });
          } else if (efY >= cMinP && efY <= cMaxP) {
            _drawCommonFermiLine(ctx, x0, x0 + panelW, toY_C(efY), st, { color: "#475569", shortTag: true, tagAlign: "right" });
          }
        }
      }

      // Active case vertical highlight guide (animates smoothly during Play / Video / GIF!)
      const actR = animFrame ? animFrame.r : res[SV_STATE.activeCaseIdx];
      if (actR && !window._castepExportHideSelection && actR.paramVal >= xMinP && actR.paramVal <= xMaxP) {
        const ax = toX(actR.paramVal);
        ctx.save();
        ctx.strokeStyle = (SV_STATE.isPlaying || animFrame) ? "rgba(180, 83, 9, 0.55)" : "rgba(180, 83, 9, 0.28)";
        ctx.lineWidth = (SV_STATE.isPlaying || animFrame) ? 1.6 : 1.3;
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.moveTo(ax, padT);
        ctx.lineTo(ax, padT + panelH);
        ctx.stroke();
        ctx.restore();
      }

      // Draw Upper band (Vivid Crimson #d90429) & Lower band (Vivid Royal Blue #1d4ed8) curves + glossy spheres
      const rawXs = res.map(r => r.paramVal);
      const clipC = { x: x0, y: padT, w: panelW, h: topH };
      const clipV = { x: x0, y: botY, w: panelW, h: botH };
      const drawSeries = (vals, mapY, colorKey, strokeHex, clipRect) => {
        _svDrawFittedSeries(ctx, rawXs, vals, toX, mapY, {
          strokeHex,
          sphere: colorKey,
          lw: lwGlobal,
          markerR: SV_STATE.fmt.markerSize,
          clipRect,
          autoDashed: true
        });
      };

      drawSeries(res.map(r => r[keyCHi]), toY_C, svPal.upper, svPal.upper, clipC);
      drawSeries(res.map(r => r[keyCLo]), toY_C, svPal.lower, svPal.lower, clipC);
      drawSeries(res.map(r => r[keyVHi]), toY_V, svPal.upper, svPal.upper, clipV);
      drawSeries(res.map(r => r[keyVLo]), toY_V, svPal.lower, svPal.lower, clipV);

      // Glowing live tracker rings & arrows clipped strictly inside panel box!
      ctx.save();
      ctx.beginPath(); ctx.rect(x0 + 0.5, padT + 0.5, panelW - 1, panelH - 1); ctx.clip();
      if (actR && (SV_STATE.isPlaying || SV_STATE.isExportingMedia) && !window._castepExportHideSelection) {
        const ax = toX(actR.paramVal);
        [
          [toY_C(actR[keyCHi]), "red"], [toY_C(actR[keyCLo]), "blue"],
          [toY_V(actR[keyVHi]), "red"], [toY_V(actR[keyVLo]), "blue"]
        ].forEach(([pyRing, sph]) => {
          ctx.save();
          ctx.beginPath();
          ctx.arc(ax, pyRing, (SV_STATE.fmt.markerSize || 5.5) + 3.6, 0, Math.PI * 2);
          ctx.fillStyle = "rgba(245, 158, 11, 0.25)";
          ctx.fill();
          ctx.strokeStyle = "#b45309";
          ctx.lineWidth = 1.6;
          ctx.stroke();
          ctx.restore();
          _drawGlossySphere(ctx, ax, pyRing, (SV_STATE.fmt.markerSize || 5.5) + 0.5, sph);
        });
      }

      // Double-headed ΔE_K / ΔE_K' arrow at active case
      if (SV_STATE.showArrows && actR) {
        const ax = toX(actR.paramVal);
        const yUp = toY_V(actR[keyVHi]);
        const yDn = toY_V(actR[keyVLo]);
        const dMeV = Math.abs(actR[keyVHi] - actR[keyVLo]) * 1000;
        const side = ax > x0 + panelW * 0.68 ? "left" : "right";
        _drawDoubleArrow(ctx, ax, yUp, yDn, "", ink, side);
        if (Math.abs(yDn - yUp) >= 10) {
          const midY = (yUp + yDn) * 0.5;
          const tx = side === "left" ? ax - 8 : ax + 8;
          _drawSubLabel(ctx, "ΔE", vLabel, ` (${dMeV.toFixed(0)} meV)`, tx, midY, Math.max(11, (st.tickSize || 12)), st, side === "left" ? "right" : "left", false, true);
        }
      }
      ctx.restore();

      // Panel Sub-Labels (K_C / K_V and K'_C / K'_V)
      const subSz = Math.max(14, (st.titleSize || 14) + 1);
      _drawSubLabel(ctx, vLabel, "C", "", x0 + panelW * 0.5, useBreak ? (padT + topH - 14) : (padT + 22), subSz, st, "center", false, true);
      const kvRefY = useBreak ? (efY >= vMinP && efY <= vMaxP ? toY_V(efY) : botY + botH * 0.5) : padT + panelH - 22;
      _drawSubLabel(ctx, vLabel, "V", "", x0 + panelW * 0.5, useBreak ? (botY + Math.min(botH * 0.45, Math.max(26, kvRefY - botY - 24))) : (padT + panelH - 22), subSz, st, "center", false, true);

      // Unified axis frame & ticks!
      _drawAxisBoxUnified(ctx, x0, padT, panelW, panelH, st, {
        xTicks: xTickPx,
        yTicks: yTickPxAll,
        mirrorTop: true,
        mirrorRight: true
      });
      if (useBreak) {
        _drawAxisBreakMarks(ctx, x0, x0 + panelW, padT + topH + breakGap * 0.5, st);
      }

      // Y tick labels (adaptive decimal precision so zoomed sub-figures never show duplicate rounded ticks!)
      const tickPad = st.tickDir === "out" ? 10 : 6;
      ctx.fillStyle = ink;
      ctx.font = `${st.tickSize || 12}px ${ff}`;
      ctx.textAlign = "right";
      ctx.textBaseline = "middle";
      const _decFor = (arr) => {
        const s = arr.length >= 2 ? Math.abs(arr[1] - arr[0]) : 0.2;
        return s < 0.01 ? 3 : (s < 0.095 ? 2 : 1);
      };
      if (useBreak) {
        const decC = _decFor(yTicksC);
        const decV = _decFor(yTicksV);
        yTicksC.forEach(yv => ctx.fillText(_fmtMinus(yv.toFixed(decC)), x0 - tickPad, toY_C(yv)));
        yTicksV.forEach(yv => ctx.fillText(Math.abs(yv) < 1e-6 ? (decV >= 2 ? "0.00" : "0.0") : _fmtMinus(yv.toFixed(decV)), x0 - tickPad, toY_V(yv)));
      } else {
        const decG = _decFor(yTicksG);
        yTicksG.forEach(yv => ctx.fillText(Math.abs(yv) < 1e-6 ? (decG >= 2 ? "0.00" : "0.0") : _fmtMinus(yv.toFixed(decG)), x0 - tickPad, toY_V(yv)));
      }

      // X tick labels & axis title
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      xTickVals.forEach(xv => {
        const px = toX(xv);
        if (px < x0 + 6 || px > x0 + panelW - 6) return;
        ctx.fillText(Math.abs(xv) < 1e-6 ? "0" : _fmtMinus(String(xv)), px, padT + panelH + (st.tickDir === "out" ? 10 : 6));
      });
      ctx.font = `${st.boldAxes === false ? "" : "bold "}${st.axisLabelSize || 13}px ${ff}`;
      const xTitle = SV_STATE.paramUnit ? `${SV_STATE.paramName} (${SV_STATE.paramUnit})` : SV_STATE.paramName;
      ctx.fillText(xTitle, x0 + panelW * 0.5, padT + panelH + 28);

      subRects.push({
        key: pIdx === 0 ? "sv_valley_k" : "sv_valley_kp",
        label: `Valley ${vLabel} Band Edges (${vLabel}_C / ${vLabel}_V)`,
        x: pIdx === 0 ? 0 : (x0 - 44),
        y: 0,
        w: pIdx === 0 ? (x0 + panelW + 12) : (W - (x0 - 44)),
        h: H,
        pngName: `SpinValley_Valley_${vLabel.replace(/[^a-zA-Z0-9_-]/g, "")}_Edges.png`,
        buildExactTable: () => {
          const fN = v => Number.isFinite(v) ? Number(v.toFixed(6)) : "";
          return {
            title: `Valley ${vLabel} Band Edges vs ${SV_STATE.paramName}`,
            headers: [xTitle, `${vLabel}_C_upper (eV)`, `${vLabel}_C_lower (eV)`, `${vLabel}_V_upper (eV)`, `${vLabel}_V_lower (eV)`],
            rows: res.map(r => [fN(r.paramVal), fN(r[keyCHi]), fN(r[keyCLo]), fN(r[keyVHi]), fN(r[keyVLo])])
          };
        }
      });
    };

    const v1 = SV_STATE.valley1Label || "K";
    const v2 = SV_STATE.valley2Label || "K'";
    drawSingleValleyPanel(0, padL, v1, "c1Hi", "c1Lo", "v1Hi", "v1Lo");
    drawSingleValleyPanel(1, padL + panelW + gapX, v2, "c2Hi", "c2Lo", "v2Hi", "v2Lo");

    // Clean OUTSIDE-TOP Horizontal Legend above Panel 1 (ZERO overlap with any curve or data point!)
    if (typeof isPlotLegendVisible !== "function" || isPlotLegendVisible("sv-main-canvas")) {
      const legSz = Math.max(11, st.legendSize || 11.5);
      const ly = padT - 19;
      const showLegLine = (SV_STATE.fitMode || "connect") !== "scatter";
      ctx.save();
      ctx.font = `bold ${legSz}px ${ff}`;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      const wUp = ctx.measureText("Upper band").width;
      const wLo = ctx.measureText("Lower band").width;
      const boxW = 36 + wUp + 22 + 36 + wLo + 18;
      const bx = padL;
      const by = ly - 12;
      ctx.fillStyle = "rgba(255,255,255,0.96)";
      ctx.strokeStyle = "#cbd5e1";
      ctx.lineWidth = 1.0;
      ctx.fillRect(bx, by, boxW, 24);
      ctx.strokeRect(bx, by, boxW, 24);

      const x1c = bx + 20;
      if (showLegLine) {
        ctx.strokeStyle = svPal.upper; ctx.lineWidth = lwGlobal;
        ctx.beginPath(); ctx.moveTo(x1c - 12, ly); ctx.lineTo(x1c + 12, ly); ctx.stroke();
      }
      _drawGlossySphere(ctx, x1c, ly, 4.6, svPal.upper);
      ctx.fillStyle = ink;
      ctx.fillText("Upper band", x1c + 17, ly);

      const x2c = x1c + 17 + wUp + 26;
      if (showLegLine) {
        ctx.strokeStyle = svPal.lower; ctx.lineWidth = lwGlobal;
        ctx.beginPath(); ctx.moveTo(x2c - 12, ly); ctx.lineTo(x2c + 12, ly); ctx.stroke();
      }
      _drawGlossySphere(ctx, x2c, ly, 4.6, svPal.lower);
      ctx.fillStyle = ink;
      ctx.fillText("Lower band", x2c + 17, ly);
      ctx.restore();
    }

    // Subtle Common E_F badge top-right above right panel on exact same header row!
    if (SV_STATE.showFermiLine) {
      const cleanLbl = SV_STATE.commonEfLabel.replace(/^E_F\s*/, "").replace(/-/g, "\u2212");
      _drawRichTextSt(ctx, [
        { t: "Common ", normal: true }, { t: "E", it: true, bold: true }, { t: "F", sub: true, it: true, bold: true },
        { t: ` ${cleanLbl}`, normal: true }
      ], W - padR, padT - 19, "right", 11, st, "#475569");
    }

    _drawEnergyYAxisLabel(ctx, 20, padT + panelH * 0.5, st, "");
  }

  // --------------------------------------------------------------------------
  // VIEW 3: Spin Splitting & Valley Splitting Curves (meV vs Parameter)
  // --------------------------------------------------------------------------
  function _renderSplittingView(ctx, W, H, st, subRects, animFrame = null, vpPanels = null) {
    const res = SV_STATE.results;
    if (!res.length) return;
    const actR = animFrame ? animFrame.r : res[SV_STATE.activeCaseIdx];
    const ff = st.fontFamily;
    const ink = st.inkColor || "#000000";
    const legOutside = SV_STATE.legendOutside !== false;
    const padL = 74, padR = 24, padT = legOutside ? 72 : 40, padB = 58, gapX = 58;
    const pw = Math.max(200, (W - padL - padR - gapX) / 2);
    const ph = Math.max(220, H - padT - padB);

    const xs = res.map(r => r.paramVal);
    let xMin = Math.min(...xs), xMax = Math.max(...xs);
    if (xMax === xMin) { xMin -= 1; xMax += 1; }
    const xPad = (xMax - xMin) * 0.06;
    xMin -= xPad; xMax += xPad;

    SV_STATE.plotBoxes = [];

    const drawMultiSeriesPanel = (pIdx, key, x0, title, yLabel, seriesList) => {
      const pKey = pIdx === 0 ? "A" : "B";
      const allY = seriesList.flatMap(s => s.vals).filter(Number.isFinite);
      let yMinBase = Math.min(0, ...allY), yMaxBase = Math.max(0, ...allY);
      const span = Math.max(20, yMaxBase - yMinBase);
      yMinBase -= span * 0.12; yMaxBase += span * 0.18;

      const vpP = (vpPanels && typeof PlotViewportEngine !== "undefined")
        ? PlotViewportEngine.getViewport("sv-main-canvas", "splitting", pKey)
        : null;
      const [xMinP, xMaxP] = (vpP && typeof PlotViewportEngine !== "undefined")
        ? PlotViewportEngine.applyRange(xMin, xMax, vpP, "x")
        : [xMin, xMax];
      const [yMin, yMax] = (vpP && typeof PlotViewportEngine !== "undefined")
        ? PlotViewportEngine.applyRange(yMinBase, yMaxBase, vpP, "y")
        : [yMinBase, yMaxBase];

      const toX = (xv) => x0 + ((xv - xMinP) / Math.max(1e-9, xMaxP - xMinP)) * pw;
      const toY = (yv) => padT + ((yMax - yv) / Math.max(1e-9, yMax - yMin)) * ph;

      SV_STATE.plotBoxes.push({ type: "splitting", panelKey: pKey, panelIdx: pIdx, x: x0, y: padT, w: pw, h: ph, xMin: xMinP, xMax: xMaxP, yMin, yMax });
      if (vpPanels) {
        const hitX = pIdx === 0 ? 0 : (x0 - gapX * 0.45);
        const hitW = pIdx === 0 ? (x0 + pw + gapX * 0.45) : (W - hitX);
        vpPanels.push({
          key: pKey, label: pIdx === 0 ? "(a) Spin Splitting" : "(b) Valley Splitting",
          px: x0, py: padT, pw, ph,
          hitX, hitY: 0, hitW, hitH: H,
          baseX: [xMin, xMax], baseY: [yMinBase, yMaxBase]
        });
      }

      const titleY = legOutside ? 21 : (padT - 15);
      if (Array.isArray(title)) {
        _drawRichTextSt(ctx, title, x0, titleY, "left", st.titleSize || 14, st, ink);
      } else {
        ctx.fillStyle = ink;
        ctx.font = `${st.boldAxes === false ? "" : "bold "}${st.titleSize || 14}px ${ff}`;
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        ctx.fillText(title, x0, titleY);
      }

      if (legOutside) {
        _svDrawOutsideLegendBar(ctx, x0, 35, pw, seriesList, st, ink);
      }

      ctx.fillStyle = "#ffffff";
      ctx.fillRect(x0, padT, pw, ph);

      const xTickVals = _niceTicks(xMinP, xMaxP, 5);
      const yTickVals = _niceTicks(yMin, yMax, 5);
      const xTickPx = xTickVals.map(toX).filter(px => px >= x0 - 1 && px <= x0 + pw + 1);
      const yTickPx = yTickVals.map(toY).filter(py => py >= padT - 1 && py <= padT + ph + 1);

      _drawGridUnified(ctx, x0, padT, pw, ph, st, xTickPx, yTickPx);
      ctx.save();
      ctx.beginPath(); ctx.rect(x0 + 0.5, padT + 0.5, pw - 1, ph - 1); ctx.clip();
      const efObstacles = _drawFermiCrossingZones(ctx, x0, padT, pw, ph, toX, res, st) || [];

      // Zero line
      const y0 = toY(0);
      if (y0 >= padT && y0 <= padT + ph) {
        ctx.save();
        ctx.strokeStyle = "#94a3b8";
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 3]);
        ctx.beginPath(); ctx.moveTo(x0, Math.round(y0) + 0.5); ctx.lineTo(x0 + pw, Math.round(y0) + 0.5); ctx.stroke();
        ctx.restore();
      }
      ctx.restore();

      const lw = st.lineWidth || 1.9;
      const rawXs = res.map(r => r.paramVal);
      const clipBox = { x: x0, y: padT, w: pw, h: ph };
      seriesList.forEach(s => {
        s._fit = _svDrawFittedSeries(ctx, rawXs, s.vals, toX, toY, {
          strokeHex: s.hex,
          sphere: s.sphere,
          lw: s.lw || lw,
          markerR: 4.4,
          clipRect: clipBox,
          defaultDashed: Boolean(s.dashed)
        });
      });

      // Active case vertical highlight tracker when playing/recording
      if (actR && (SV_STATE.isPlaying || SV_STATE.isExportingMedia) && !window._castepExportHideSelection) {
        const ax = toX(actR.paramVal);
        ctx.save();
        ctx.strokeStyle = "rgba(180, 83, 9, 0.55)";
        ctx.lineWidth = 1.6;
        ctx.setLineDash([4, 3]);
        ctx.beginPath(); ctx.moveTo(ax, padT); ctx.lineTo(ax, padT + ph); ctx.stroke();
        ctx.restore();
      }

      // When Outside Legend is unchecked, use 25-point dense collision-aware interior scanner!
      if (!legOutside && (typeof isPlotLegendVisible !== "function" || isPlotLegendVisible("sv-main-canvas"))) {
        const plottedPts = _svCollectSeriesScreenSamples(rawXs, seriesList, toX, toY);
        const legFs = st.legendSize || 11;
        let maxLblW = 90;
        seriesList.forEach(s => {
          const w = Array.isArray(s.richLabel)
            ? _measureRichTextW(ctx, s.richLabel, legFs, st)
            : (() => { ctx.save(); ctx.font = `bold ${legFs}px ${ff}`; const tw = ctx.measureText(s.label || "").width; ctx.restore(); return tw; })();
          if (w > maxLblW) maxLblW = w;
        });
        const legW = Math.min(pw * 0.58, Math.ceil(maxLblW + 40));
        const legH = seriesList.length * 19 + 10;
        const bestPos = _svPickBestLegendPosition(x0, padT, pw, ph, legW, legH, plottedPts, efObstacles);
        const lx = bestPos.x, ly = bestPos.y;
        ctx.fillStyle = "rgba(255,255,255,0.95)";
        ctx.fillRect(lx, ly, legW, legH);
        ctx.strokeStyle = "#cbd5e1"; ctx.lineWidth = 1;
        ctx.strokeRect(lx, ly, legW, legH);
        const showLegLine = (SV_STATE.fitMode || "connect") !== "scatter";
        const lStyle = SV_STATE.lineStyle || "auto";
        seriesList.forEach((s, si) => {
          const cy = ly + 14 + si * 19;
          if (showLegLine) {
            ctx.save();
            ctx.strokeStyle = s.hex; ctx.lineWidth = 2;
            if (lStyle === "dashed" || (lStyle === "auto" && Boolean(s.dashed))) ctx.setLineDash([4, 2.5]);
            ctx.beginPath(); ctx.moveTo(lx + 8, cy); ctx.lineTo(lx + 24, cy); ctx.stroke();
            ctx.restore();
          }
          _drawGlossySphere(ctx, lx + 16, cy, 3.6, s.sphere);
          if (Array.isArray(s.richLabel)) {
            _drawRichTextSt(ctx, s.richLabel, lx + 30, cy, "left", legFs, st, ink);
          } else {
            ctx.fillStyle = ink; ctx.font = `bold ${legFs}px ${ff}`; ctx.textAlign = "left"; ctx.textBaseline = "middle";
            ctx.fillText(s.label, lx + 30, cy);
          }
        });
      }

      _drawAxisBoxUnified(ctx, x0, padT, pw, ph, st, {
        xTicks: xTickPx,
        yTicks: yTickPx,
        mirrorTop: true,
        mirrorRight: true
      });

      const tickPad = st.tickDir === "out" ? 10 : 6;
      ctx.fillStyle = ink; ctx.font = `${st.tickSize || 12}px ${ff}`;
      ctx.textAlign = "right"; ctx.textBaseline = "middle";
      yTickVals.forEach(yv => {
        const py = toY(yv);
        if (py < padT + 4 || py > padT + ph - 4) return;
        ctx.fillText(_fmtMinus(String(Math.round(yv * 10) / 10)), x0 - tickPad, py);
      });

      ctx.save();
      ctx.translate(x0 - 48, padT + ph * 0.5);
      ctx.rotate(-Math.PI / 2);
      ctx.textAlign = "center";
      ctx.font = `${st.boldAxes === false ? "" : "bold "}${st.axisLabelSize || 13}px ${ff}`;
      ctx.fillText(yLabel, 0, 0);
      ctx.restore();

      ctx.textAlign = "center"; ctx.textBaseline = "top";
      ctx.font = `${st.tickSize || 12}px ${ff}`;
      xTickVals.forEach(xv => {
        const px = toX(xv);
        if (px < x0 + 6 || px > x0 + pw - 6) return;
        ctx.fillText(Math.abs(xv) < 1e-6 ? "0" : _fmtMinus(String(xv)), px, padT + ph + (st.tickDir === "out" ? 10 : 6));
      });
      ctx.font = `${st.boldAxes === false ? "" : "bold "}${st.axisLabelSize || 13}px ${ff}`;
      const xTitle = SV_STATE.paramUnit ? `${SV_STATE.paramName} (${SV_STATE.paramUnit})` : SV_STATE.paramName;
      ctx.fillText(xTitle, x0 + pw * 0.5, padT + ph + 28);

      const serName = (s) => s.label || (Array.isArray(s.richLabel) ? s.richLabel.map(seg => seg.t).join("") : "Series");
      subRects.push({
        key,
        label: pIdx === 0 ? "Spin Splitting Magnitude |ΔE_spin|" : "Valley Splitting ΔE_v",
        x: pIdx === 0 ? 0 : (x0 - 54),
        y: 0,
        w: pIdx === 0 ? (x0 + pw + 10) : (W - (x0 - 54)),
        h: H,
        pngName: `SpinValley_${key}.png`,
        buildExactTable: () => ({
          title: pIdx === 0 ? "Spin Splitting Magnitude |ΔE_spin| (meV)" : "Valley Splitting ΔE_v (meV)",
          headers: [xTitle, ...seriesList.map(s => `${serName(s)} (meV)`)],
          rows: res.map((r, ri) => [
            Number.isFinite(r.paramVal) ? Number(r.paramVal.toFixed(6)) : "",
            ...seriesList.map(s => Number.isFinite(s.vals[ri]) ? Number(s.vals[ri].toFixed(4)) : "")
          ])
        })
      });
    };

    const svPal = _getSvPalette();
    const v1 = SV_STATE.valley1Label, v2 = SV_STATE.valley2Label;
    drawMultiSeriesPanel(0, "sv_spin_split", padL, [
      { t: "(a) Spin Splitting Magnitude |Δ" }, { t: "E", it: true }, { t: "spin", sub: true }, { t: "|" }
    ], "Spin Splitting (meV)", [
      { label: `VBM @ ${v1}`, vals: res.map(r => r.absSpinVK), hex: svPal.c1, sphere: svPal.c1 },
      { label: `VBM @ ${v2}`, vals: res.map(r => r.absSpinVKp), hex: svPal.c2, sphere: svPal.c2, dashed: true },
      { label: `CBM @ ${v1}`, vals: res.map(r => r.absSpinCK), hex: svPal.c3, sphere: svPal.c3 },
      { label: `CBM @ ${v2}`, vals: res.map(r => r.absSpinCKp), hex: svPal.c4, sphere: svPal.c4, dashed: true }
    ]);

    drawMultiSeriesPanel(1, "sv_valley_split", padL + pw + gapX, [
      { t: "(b) Valley Splitting Δ" }, { t: "E", it: true }, { t: "v", sub: true }, { t: ` = E(${v1}) − E(${v2})` }
    ], "Valley Splitting (meV)", [
      { richLabel: [{ t: "VBM Valley Δ" }, { t: "E", it: true }, { t: "V", sub: true }], vals: res.map(r => r.dValleyV), hex: svPal.c1, sphere: svPal.c1 },
      { richLabel: [{ t: "CBM Valley Δ" }, { t: "E", it: true }, { t: "C", sub: true }], vals: res.map(r => r.dValleyC), hex: svPal.c2, sphere: svPal.c2 },
      { richLabel: [{ t: "Optical Δ" }, { t: "E", it: true }, { t: "opt", sub: true }], vals: res.map(r => r.dValleyOpt), hex: svPal.c3, sphere: svPal.c3, dashed: true }
    ]);
  }

  // --------------------------------------------------------------------------
  // VIEW 4: Spin/Valley Polarization (%) vs Parameter + 2D Brillouin Zone Map
  // --------------------------------------------------------------------------
  function _renderPolarizationView(ctx, W, H, st, subRects, animFrame = null, vpPanels = null) {
    const res = SV_STATE.results;
    if (!res.length) return;
    const actAnimR = animFrame ? animFrame.r : res[SV_STATE.activeCaseIdx];
    const ff = st.fontFamily;
    const ink = st.inkColor || "#000000";
    const legOutside = SV_STATE.legendOutside !== false;
    const padL = 72, padR = 24, padT = legOutside ? 72 : 40, padB = 58, gapX = 34;
    const bzW = 296;
    const pw = Math.max(240, W - padL - padR - bzW - gapX);
    const ph = Math.max(220, H - padT - padB);

    const xs = res.map(r => r.paramVal);
    let xMin = Math.min(...xs), xMax = Math.max(...xs);
    if (xMax === xMin) { xMin -= 1; xMax += 1; }
    const xPad = (xMax - xMin) * 0.06;
    xMin -= xPad; xMax += xPad;

    const vpA = (vpPanels && typeof PlotViewportEngine !== "undefined")
      ? PlotViewportEngine.getViewport("sv-main-canvas", "polarization", "A")
      : null;
    const vpB = (vpPanels && typeof PlotViewportEngine !== "undefined")
      ? PlotViewportEngine.getViewport("sv-main-canvas", "polarization", "B")
      : null;
    const [xMinP, xMaxP] = (vpA && typeof PlotViewportEngine !== "undefined")
      ? PlotViewportEngine.applyRange(xMin, xMax, vpA, "x")
      : [xMin, xMax];
    const [yMinP, yMaxP] = (vpA && typeof PlotViewportEngine !== "undefined")
      ? PlotViewportEngine.applyRange(-110, 110, vpA, "y")
      : [-110, 110];
    const isPolDefaultY = Math.abs(yMinP + 110) < 1e-2 && Math.abs(yMaxP - 110) < 1e-2;

    const toX = (xv) => padL + ((xv - xMinP) / Math.max(1e-9, xMaxP - xMinP)) * pw;
    const toY = (pv) => padT + ((yMaxP - pv) / Math.max(1e-9, yMaxP - yMinP)) * ph;

    SV_STATE.plotBoxes = [{ type: "polarization", panelKey: "A", x: padL, y: padT, w: pw, h: ph, xMin: xMinP, xMax: xMaxP, yMin: yMinP, yMax: yMaxP }];
    if (vpPanels) {
      vpPanels.push({
        key: "A", label: "(a) Valley & Spin Polarization (%)",
        px: padL, py: padT, pw, ph,
        hitX: 0, hitY: 0, hitW: padL + pw + 14, hitH: H,
        baseX: [xMin, xMax], baseY: [-110, 110]
      });
    }

    const svPal = _getSvPalette();
    const series = [
      { richLabel: [{ t: "VBM Valley Pol. " }, { t: "P", it: true }, { t: "v", sub: true }, { t: "V", sup: true }], vals: res.map(r => r.pValleyV), hex: svPal.c1, sphere: svPal.c1 },
      { richLabel: [{ t: "CBM Valley Pol. " }, { t: "P", it: true }, { t: "v", sub: true }, { t: "C", sup: true }], vals: res.map(r => r.pValleyC), hex: svPal.c2, sphere: svPal.c2 },
      { richLabel: [{ t: "Net Spin Asym. " }, { t: "P", it: true }, { t: "s", sub: true }], vals: res.map(r => r.pSpinNetAsym), hex: svPal.c3, sphere: svPal.c3, dashed: true }
    ];

    ctx.fillStyle = ink;
    ctx.font = `${st.boldAxes === false ? "" : "bold "}${st.titleSize || 14}px ${ff}`;
    ctx.textAlign = "left"; ctx.textBaseline = "middle";
    ctx.fillText(`(a) Valley & Spin Polarization (%) at T = ${SV_STATE.temperatureK} K`, padL, legOutside ? 21 : (padT - 15));
    if (legOutside) {
      _svDrawOutsideLegendBar(ctx, padL, 35, pw, series, st, ink);
    }

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(padL, padT, pw, ph);

    const xTickVals = _niceTicks(xMinP, xMaxP, 5);
    const yTickVals = isPolDefaultY ? [-100, -50, 0, 50, 100] : _niceTicks(yMinP, yMaxP, 5);
    const xTickPx = xTickVals.map(toX).filter(px => px >= padL - 1 && px <= padL + pw + 1);
    const yTickPx = yTickVals.map(toY).filter(py => py >= padT - 1 && py <= padT + ph + 1);

    _drawGridUnified(ctx, padL, padT, pw, ph, st, xTickPx, yTickPx);
    ctx.save();
    ctx.beginPath(); ctx.rect(padL + 0.5, padT + 0.5, pw - 1, ph - 1); ctx.clip();
    const efObstacles = _drawFermiCrossingZones(ctx, padL, padT, pw, ph, toX, res, st) || [];

    // Zero line
    const yZeroPol = toY(0);
    if (yZeroPol >= padT && yZeroPol <= padT + ph) {
      ctx.save();
      ctx.strokeStyle = "#94a3b8"; ctx.lineWidth = 1; ctx.setLineDash([4, 3]);
      ctx.beginPath(); ctx.moveTo(padL, Math.round(yZeroPol) + 0.5); ctx.lineTo(padL + pw, Math.round(yZeroPol) + 0.5); ctx.stroke();
      ctx.restore();
    }
    ctx.restore();

    const lw = st.lineWidth || 1.9;
    const rawXs = res.map(r => r.paramVal);
    const clipBox = { x: padL, y: padT, w: pw, h: ph };
    series.forEach(s => {
      s._fit = _svDrawFittedSeries(ctx, rawXs, s.vals, toX, toY, {
        strokeHex: s.hex,
        sphere: s.sphere,
        lw,
        markerR: 4.4,
        clipRect: clipBox,
        defaultDashed: Boolean(s.dashed)
      });
    });

    if (actAnimR && (SV_STATE.isPlaying || SV_STATE.isExportingMedia) && !window._castepExportHideSelection) {
      const ax = toX(actAnimR.paramVal);
      ctx.save();
      ctx.strokeStyle = "rgba(180, 83, 9, 0.55)";
      ctx.lineWidth = 1.6;
      ctx.setLineDash([4, 3]);
      ctx.beginPath(); ctx.moveTo(ax, padT); ctx.lineTo(ax, padT + ph); ctx.stroke();
      ctx.restore();
    }

    // When Outside Legend is unchecked, use 25-point dense collision-aware interior scanner!
    if (!legOutside && (typeof isPlotLegendVisible !== "function" || isPlotLegendVisible("sv-main-canvas"))) {
      const plottedPts = _svCollectSeriesScreenSamples(rawXs, series, toX, toY);
      const legFs = st.legendSize || 11;
      const legW = 174, legH = series.length * 20 + 10;
      const bestPos = _svPickBestLegendPosition(padL, padT, pw, ph, legW, legH, plottedPts, efObstacles);
      const lx = bestPos.x, ly = bestPos.y;
      ctx.fillStyle = "rgba(255,255,255,0.95)";
      ctx.fillRect(lx, ly, legW, legH);
      ctx.strokeStyle = "#cbd5e1"; ctx.lineWidth = 1;
      ctx.strokeRect(lx, ly, legW, legH);
      const showLegLinePol = (SV_STATE.fitMode || "connect") !== "scatter";
      const lStyle = SV_STATE.lineStyle || "auto";
      series.forEach((s, si) => {
        const cy = ly + 15 + si * 20;
        if (showLegLinePol) {
          ctx.save();
          ctx.strokeStyle = s.hex; ctx.lineWidth = 2;
          if (lStyle === "dashed" || (lStyle === "auto" && Boolean(s.dashed))) ctx.setLineDash([4, 2.5]);
          ctx.beginPath(); ctx.moveTo(lx + 8, cy); ctx.lineTo(lx + 24, cy); ctx.stroke();
          ctx.restore();
        }
        _drawGlossySphere(ctx, lx + 16, cy, 3.6, s.sphere);
        _drawRichTextSt(ctx, s.richLabel, lx + 30, cy, "left", legFs, st, ink);
      });
    }

    _drawAxisBoxUnified(ctx, padL, padT, pw, ph, st, {
      xTicks: xTickPx,
      yTicks: yTickPx,
      mirrorTop: true,
      mirrorRight: true
    });

    const tickPad = st.tickDir === "out" ? 10 : 6;
    ctx.fillStyle = ink; ctx.font = `${st.tickSize || 12}px ${ff}`;
    ctx.textAlign = "right"; ctx.textBaseline = "middle";
    yTickVals.forEach(pv => {
      const py = toY(pv);
      if (py >= padT - 1 && py <= padT + ph + 1) ctx.fillText(`${_fmtMinus(pv)}%`, padL - tickPad, py);
    });
    ctx.save();
    ctx.translate(20, padT + ph * 0.5);
    ctx.rotate(-Math.PI / 2);
    ctx.textAlign = "center";
    ctx.font = `${st.boldAxes === false ? "" : "bold "}${st.axisLabelSize || 13}px ${ff}`;
    ctx.fillText("Polarization (%)", 0, 0);
    ctx.restore();

    ctx.textAlign = "center"; ctx.textBaseline = "top";
    ctx.font = `${st.tickSize || 12}px ${ff}`;
    xTickVals.forEach(xv => {
      const px = toX(xv);
      if (px < padL + 6 || px > padL + pw - 6) return;
      ctx.fillText(Math.abs(xv) < 1e-6 ? "0" : _fmtMinus(String(xv)), px, padT + ph + (st.tickDir === "out" ? 10 : 6));
    });
    ctx.font = `${st.boldAxes === false ? "" : "bold "}${st.axisLabelSize || 13}px ${ff}`;
    const xTitle = SV_STATE.paramUnit ? `${SV_STATE.paramName} (${SV_STATE.paramUnit})` : SV_STATE.paramName;
    ctx.fillText(xTitle, padL + pw * 0.5, padT + ph + 28);

    subRects.push({
      key: "sv_pol_curve",
      label: "Valley & Spin Polarization (%)",
      x: 0, y: 0, w: padL + pw + 14, h: H,
      pngName: "SpinValley_Polarization.png",
      buildExactTable: () => ({
        title: `Valley & Spin Polarization (%) at T = ${SV_STATE.temperatureK} K`,
        headers: [xTitle, "VBM_Valley_Pol_PvV (%)", "CBM_Valley_Pol_PvC (%)", "Net_Spin_Asym_Ps (%)"],
        rows: res.map(r => [
          Number.isFinite(r.paramVal) ? Number(r.paramVal.toFixed(6)) : "",
          Number.isFinite(r.pValleyV) ? Number(r.pValleyV.toFixed(3)) : "",
          Number.isFinite(r.pValleyC) ? Number(r.pValleyC.toFixed(3)) : "",
          Number.isFinite(r.pSpinNetAsym) ? Number(r.pSpinNetAsym.toFixed(3)) : ""
        ])
      })
    });

    // Panel (b): 2D Brillouin Zone Valley Schematic
    const bx0 = padL + pw + gapX;
    const act = actAnimR || res[SV_STATE.activeCaseIdx] || res[0];
    const preset = BZ_PRESETS[SV_STATE.bzPreset] || BZ_PRESETS.hex_mk_g_kp_m;

    ctx.fillStyle = ink;
    ctx.font = `${st.boldAxes === false ? "" : "bold "}${st.titleSize || 14}px ${ff}`;
    ctx.textAlign = "left"; ctx.textBaseline = "middle";
    ctx.fillText(`(b) ${preset.bzType.toUpperCase()} Brillouin Zone`, bx0, legOutside ? 21 : (padT - 15));
    if (legOutside) {
      ctx.fillStyle = "#64748b";
      ctx.font = `600 10.8px Inter, -apple-system, sans-serif`;
      ctx.textAlign = "left"; ctx.textBaseline = "middle";
      ctx.fillText(`High-symmetry valleys: ${SV_STATE.valley1Label} (red) & ${SV_STATE.valley2Label} (blue)`, bx0, 46);
    }

    ctx.fillStyle = "#faf8f5";
    ctx.fillRect(bx0, padT, bzW, ph);
    _drawAxisBoxUnified(ctx, bx0, padT, bzW, ph, st, { compact: true });

    const bzPlotH = Math.max(60, ph - 102);
    const zB = vpB ? (1.0 / Math.max(0.05, Math.max(vpB.x1 - vpB.x0, vpB.y1 - vpB.y0))) : 1.0;
    const panBx = vpB ? (0.5 - 0.5 * (vpB.x0 + vpB.x1)) * bzW * zB : 0;
    const panBy = vpB ? (0.5 - 0.5 * (vpB.y0 + vpB.y1)) * bzPlotH * zB : 0;
    const cx = bx0 + bzW * 0.5 + panBx;
    const cy = padT + bzPlotH * 0.48 - panBy;
    const R = Math.min(bzW * 0.30, (ph - 114) * 0.36) * zB;
    if (vpPanels) {
      vpPanels.push({
        key: "B", label: `(b) ${preset.bzType.toUpperCase()} Brillouin Zone`,
        px: bx0, py: padT, pw: bzW, ph: bzPlotH,
        hitX: bx0 - 8, hitY: 0, hitW: W - (bx0 - 8), hitH: H,
        preserveAspect: true
      });
    }

    ctx.save();
    ctx.beginPath();
    ctx.rect(bx0 + 1, padT + 1, bzW - 2, Math.max(40, ph - 102));
    ctx.clip();
    if (preset.bzType === "hexagonal") {
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const ang = (Math.PI / 3) * i;
        const vx = cx + R * Math.cos(ang), vy = cy + R * Math.sin(ang);
        if (i === 0) ctx.moveTo(vx, vy); else ctx.lineTo(vx, vy);
      }
      ctx.closePath();
      ctx.fillStyle = "rgba(180, 83, 9, 0.06)";
      ctx.fill();
      ctx.strokeStyle = ink; ctx.lineWidth = Math.max(1.6, st.borderWidth || 1.8);
      ctx.stroke();

      const kPt = [cx + R, cy];
      const kpPt = [cx - R, cy];
      const mPt = [cx + R * Math.cos(Math.PI / 6) * Math.cos(Math.PI / 6), cy - R * Math.cos(Math.PI / 6) * Math.sin(Math.PI / 6)];
      ctx.strokeStyle = "#b45309"; ctx.lineWidth = 2; ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(mPt[0], mPt[1]); ctx.lineTo(kPt[0], kPt[1]); ctx.lineTo(cx, cy); ctx.lineTo(kpPt[0], kpPt[1]);
      ctx.stroke();
      ctx.setLineDash([]);

      const showBzKLabels = SV_STATE.showBzLabels !== false;
      for (let i = 0; i < 6; i++) {
        const ang = (Math.PI / 3) * i;
        const vx = cx + R * Math.cos(ang), vy = cy + R * Math.sin(ang);
        const isK = i % 2 === 0;
        _drawGlossySphere(ctx, vx, vy, 7, isK ? "red" : "blue");
        if (showBzKLabels) {
          ctx.fillStyle = isK ? "#991b1b" : "#075985";
          ctx.font = `bold 12px ${ff}`;
          ctx.textAlign = "center"; ctx.textBaseline = "middle";
          const lx = cx + (R + 18) * Math.cos(ang), ly = cy + (R + 18) * Math.sin(ang);
          ctx.fillText(isK ? "K" : "K'", lx, ly);
        }
      }
      _drawGlossySphere(ctx, cx, cy, 5, "purple");
      if (showBzKLabels) {
        ctx.fillStyle = ink; ctx.font = `bold 12px ${ff}`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillText("Γ", cx, cy + 16);
      }
      _drawGlossySphere(ctx, mPt[0], mPt[1], 4.5, "green");
      if (showBzKLabels) {
        ctx.fillStyle = "#b45309";
        ctx.fillText("M", mPt[0] + 15, mPt[1] - 8);
      }
    } else {
      const showBzKLabels = SV_STATE.showBzLabels !== false;
      const rw = R * 1.65, rh = preset.bzType === "rectangular" ? R * 1.15 : R * 1.65;
      ctx.fillStyle = "rgba(180, 83, 9, 0.06)";
      ctx.fillRect(cx - rw / 2, cy - rh / 2, rw, rh);
      ctx.strokeStyle = ink; ctx.lineWidth = Math.max(1.6, st.borderWidth || 1.8);
      ctx.strokeRect(cx - rw / 2, cy - rh / 2, rw, rh);
      _drawGlossySphere(ctx, cx, cy, 5.5, "purple");
      _drawGlossySphere(ctx, cx + rw / 2, cy, 7, "red");
      _drawGlossySphere(ctx, cx, cy - rh / 2, 7, "blue");
      if (showBzKLabels) {
        ctx.fillStyle = ink; ctx.font = `bold 12px ${ff}`; ctx.textAlign = "center";
        ctx.fillText("Γ", cx, cy + 15);
        ctx.fillStyle = "#991b1b"; ctx.fillText(SV_STATE.valley1Label, cx + rw / 2 + 14, cy);
        ctx.fillStyle = "#075985"; ctx.fillText(SV_STATE.valley2Label, cx, cy - rh / 2 - 14);
      }
    }
    ctx.restore();

    if (act) {
      const _z0 = (v) => (Math.abs(v) < 0.05 ? 0 : v);
      const boxY = padT + ph - 98;
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(bx0 + 10, boxY, bzW - 20, 88);
      ctx.strokeStyle = "#e2e8f0"; ctx.lineWidth = 1;
      ctx.strokeRect(bx0 + 10, boxY, bzW - 20, 88);
      ctx.fillStyle = ink; ctx.font = "bold 11px Inter, sans-serif"; ctx.textAlign = "left"; ctx.textBaseline = "top";
      const pDisp = Number(act.paramVal).toFixed(2).replace(/\.?0+$/, "") || "0";
      ctx.fillText(`Active: ${SV_STATE.paramName} = ${pDisp} ${SV_STATE.paramUnit}`, bx0 + 18, boxY + 7);
      ctx.fillStyle = "#475569"; ctx.font = "600 10.5px Inter, sans-serif";
      ctx.fillText(`Fermi: ${SV_STATE.commonEfLabel}`, bx0 + 18, boxY + 23);
      ctx.fillStyle = "#991b1b"; ctx.font = "600 10.5px Inter, sans-serif";
      ctx.fillText(`ΔE_spin(${SV_STATE.valley1Label}/${SV_STATE.valley2Label}): ${_z0(act.absSpinVK).toFixed(1)} / ${_z0(act.absSpinVKp).toFixed(1)} meV`, bx0 + 18, boxY + 39);
      ctx.fillStyle = "#0369a1";
      ctx.fillText(`ΔE_valley (V/C): ${_z0(act.dValleyV).toFixed(1)} / ${_z0(act.dValleyC).toFixed(1)} meV`, bx0 + 18, boxY + 55);
      ctx.fillStyle = "#92400e"; ctx.font = "bold 10.5px Inter, sans-serif";
      ctx.fillText(`Regime: ${act.regime}`, bx0 + 18, boxY + 71);
    }

    subRects.push({
      key: "sv_bz_map",
      label: `${preset.bzType.toUpperCase()} Brillouin Zone Map`,
      x: bx0 - 8, y: 0, w: W - (bx0 - 8), h: H,
      pngName: `SpinValley_BZ_${preset.bzType}.png`,
      buildExactTable: () => {
        if (!act) return { title: "Brillouin Zone Valley Summary", headers: ["Metric", "Value"], rows: [] };
        return {
          title: `${preset.bzType.toUpperCase()} BZ Valley Summary (${SV_STATE.paramName} = ${act.paramVal} ${SV_STATE.paramUnit})`,
          headers: ["Metric", "Value", "Units"],
          rows: [
            ["Brillouin Zone", preset.bzType.toUpperCase(), ""],
            ["Active Parameter", Number(act.paramVal.toFixed(5)), SV_STATE.paramUnit || ""],
            [`Spin Splitting VBM @ ${SV_STATE.valley1Label}`, Number((act.absSpinVK || 0).toFixed(3)), "meV"],
            [`Spin Splitting VBM @ ${SV_STATE.valley2Label}`, Number((act.absSpinVKp || 0).toFixed(3)), "meV"],
            ["Valley Splitting VBM (ΔE_V)", Number((act.dValleyV || 0).toFixed(3)), "meV"],
            ["Valley Splitting CBM (ΔE_C)", Number((act.dValleyC || 0).toFixed(3)), "meV"],
            ["Electronic Regime", act.regime || "", ""]
          ]
        };
      }
    });
  }

  // --------------------------------------------------------------------------
  // Master Canvas Render, Summary Strip, KPIs, and Quantitative Table
  // --------------------------------------------------------------------------
  function _getSvCanvasBaseSize() {
    const v = SV_STATE.activeView;
    if (v === "dual_edge") return { baseW: 970, baseH: 545 };
    if (v === "band") {
      const both = SV_STATE.showVbmInsets !== false && SV_STATE.showCbmInsets !== false;
      return both ? { baseW: 1040, baseH: 492 } : { baseW: 970, baseH: 472 };
    }
    const outLeg = SV_STATE.legendOutside !== false;
    return { baseW: 970, baseH: outLeg ? 506 : 472 };
  }

  function renderSpinValleyCanvas(targetCanvas = null, scaleOverride = null, floatIdxOverride = null) {
    const canvas = targetCanvas || document.getElementById("sv-main-canvas");
    if (!canvas) return;
    const st = _getPlotStyle();
    const { baseW, baseH } = _getSvCanvasBaseSize();
    const effScale = scaleOverride || window._castepRenderDprOverride || null;
    const dpr = effScale || (typeof getCastepCanvasDpr === "function" ? getCastepCanvasDpr(baseW, baseH) : Math.min(2.5, window.devicePixelRatio || 2));

    if (!targetCanvas && (!SV_STATE.cases.length || !SV_STATE.results.length) && typeof syncCanvasEmptyOverlay === "function") {
      syncCanvasEmptyOverlay(canvas, {
        icon: "⚡",
        title: "Spin &amp; Valley Splitting Analysis",
        subtitle: "Evaluate Fermi alignment E<sub>F</sub>, spin splitting ΔE<sub>spin</sub>, valley splitting ΔE<sub>valley</sub>, and polarization P<sub>v</sub>.",
        minHeight: 340
      });
      canvas._subPanelRects = [];
      return;
    }
    if (!targetCanvas && typeof syncCanvasEmptyOverlay === "function") syncCanvasEmptyOverlay(canvas, null);

    // Keep full canvas frame fixed at crisp 100% responsive width; zooming ALWAYS targets individual sub-figure data axes!
    if (!targetCanvas) {
      canvas.style.width = "100%";
      canvas.style.maxWidth = `${baseW}px`;
      canvas.style.height = "auto";
    }
    canvas.dataset.baseW = String(baseW);
    canvas.dataset.baseH = String(baseH);
    canvas._logicalW = baseW;
    canvas._logicalH = baseH;
    canvas.width = Math.round(baseW * dpr);
    canvas.height = Math.round(baseH * dpr);

    const ctx = canvas.getContext("2d");
    ctx.save();
    ctx.scale(dpr, dpr);
    if (typeof applyCrispCanvasQuality === "function") applyCrispCanvasQuality(ctx);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, baseW, baseH);

    const subRects = [];

    if (!SV_STATE.cases.length || !SV_STATE.results.length) {
      ctx.fillStyle = "#334155";
      ctx.font = "700 15px Inter, -apple-system, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("Spin & Valley Splitting Analysis", baseW / 2, baseH / 2 - 14);
      ctx.font = "12.5px Inter, -apple-system, sans-serif";
      ctx.fillStyle = "#64748b";
      ctx.fillText("Evaluate Fermi level E_F, spin splitting ΔE_spin, valley splitting ΔE_valley, and polarization across K / K'.", baseW / 2, baseH / 2 + 14);
      canvas._subPanelRects = [];
      ctx.restore();
      return;
    }

    const animFrame = (floatIdxOverride !== null && floatIdxOverride !== undefined) || SV_STATE.animFloatIdx !== null
      ? _svBuildInterpolatedFrame(floatIdxOverride)
      : null;

    const vpPanels = targetCanvas ? null : [];
    if (SV_STATE.activeView === "band") _renderBandView(ctx, baseW, baseH, st, subRects, animFrame, vpPanels);
    else if (SV_STATE.activeView === "dual_edge") _renderDualEdgeView(ctx, baseW, baseH, st, subRects, animFrame, vpPanels);
    else if (SV_STATE.activeView === "splitting") _renderSplittingView(ctx, baseW, baseH, st, subRects, animFrame, vpPanels);
    else _renderPolarizationView(ctx, baseW, baseH, st, subRects, animFrame, vpPanels);

    if (vpPanels) canvas._vpPanels = vpPanels;
    canvas._subPanelRects = subRects;
    canvas._singlePanelExactTable = () => _buildExportRows();
    ctx.restore();
  }
  window.renderSpinValleyCanvas = renderSpinValleyCanvas;

  function renderSpinValleySummaryStrip() {
    const strip = document.getElementById("sv-summary-strip");
    const wsBox = document.getElementById("sv-active-workspace");
    const efBadge = document.getElementById("sv-active-ef-badge");
    const r = SV_STATE.results[SV_STATE.activeCaseIdx];
    const c = SV_STATE.cases[SV_STATE.activeCaseIdx];
    if (!SV_STATE.cases.length || !r || !c) {
      if (strip) {
        strip.innerHTML = `<span><strong>Spin &amp; Valley:</strong> Quantifies spin splitting, valley splitting (K / K′), and valley polarization across multi-field band structures.</span>`;
      }
      if (wsBox) wsBox.style.display = "none";
      if (efBadge) efBadge.innerHTML = `E<sub>F</sub>: —`;
      return;
    }
    const preset = BZ_PRESETS[SV_STATE.bzPreset] || BZ_PRESETS.hex_mk_g_kp_m;
    const alignMap = {
      native: "Per-Case CASTEP E_F = 0",
      ref_case: "Shared Ref-Case E_F = 0",
      vbm_ref: "Shared Ref-Case VBM = 0",
      raw: "Raw Absolute Energy (eV)"
    };
    const efVals = SV_STATE.cases.map(x => x.efNativeEv).filter(Number.isFinite);
    const efRangeStr = efVals.length
      ? `${Math.min(...efVals).toFixed(3)} … ${Math.max(...efVals).toFixed(3)} eV`
      : "—";
    if (strip) {
      strip.innerHTML = `
        <span><strong>Dataset:</strong> ${SV_STATE.cases.length} case(s) (${_esc(c.format)})</span>
        <span><strong>BZ:</strong> ${_esc(preset.bzType.toUpperCase())} (${_esc(SV_STATE.valley1Label)} / ${_esc(SV_STATE.valley2Label)})</span>
        <span><strong>Alignment:</strong> ${_esc(alignMap[SV_STATE.fermiAlignMode] || SV_STATE.fermiAlignMode)}</span>
        <span><strong>Common E<sub>F</sub>:</strong> <strong style="color:#b45309;">${_esc(SV_STATE.commonEfLabel)}</strong></span>
        ${c.hasExplicitEf ? `<span><strong>CASTEP E<sub>F</sub> Range:</strong> ${efRangeStr}</span>` : ""}
      `;
    }
    if (wsBox) {
      wsBox.style.display = "block";
      wsBox.innerHTML = `<strong>${SV_STATE.cases.length} case(s)</strong> · ${_esc(c.efSource || c.format)} · E<sub>F</sub>=${c.efNativeEv.toFixed(2)} eV`;
    }
    if (efBadge) {
      efBadge.innerHTML = c.hasExplicitEf
        ? `E<sub>F</sub>: ${_fmtMinus(c.efNativeEv.toFixed(3))} eV`
        : `E<sub>F</sub>: ${_fmtMinus(SV_STATE.commonEfY.toFixed(2))} eV`;
      efBadge.title = c.hasExplicitEf
        ? `CASTEP Fermi Level (${c.efSource || ".bands"}): ${c.efNativeEv.toFixed(4)} eV`
        : `Common Fermi Level: ${SV_STATE.commonEfY.toFixed(3)} eV`;
    }
  }

  function renderSpinValleyKpis() {
    const grid = document.getElementById("sv-kpi-grid");
    if (!grid) return;
    const r = SV_STATE.results[SV_STATE.activeCaseIdx];
    if (!r) {
      grid.style.display = "none";
      return;
    }
    grid.style.display = "grid";
    const v1 = SV_STATE.valley1Label, v2 = SV_STATE.valley2Label;
    const _z0 = (v) => (Math.abs(v) < 0.05 ? 0 : v);
    const dVV = _z0(r.dValleyV), dVC = _z0(r.dValleyC), pVV = _z0(r.pValleyV), pSN = _z0(r.pSpinNetAsym);
    const maxValSplit = Math.max(...SV_STATE.results.map(x => Math.abs(x.dValleyV)));
    grid.innerHTML = `
      <div class="sv-kpi-card" style="border-top-color:#b91c1c;">
        <div class="sv-kpi-lbl">VBM Spin Splitting (${_esc(v1)} / ${_esc(v2)})</div>
        <div class="sv-kpi-val">${r.absSpinVK.toFixed(1)} <span style="font-size:12px; font-weight:700; color:#64748b;">/ ${r.absSpinVKp.toFixed(1)} meV</span></div>
        <div class="sv-kpi-sub"><div class="sv-kpi-sub-line">Signed: ${_z0(r.dSpinVK) > 0 ? "+" : ""}${_z0(r.dSpinVK).toFixed(1)} / ${_z0(r.dSpinVKp) > 0 ? "+" : ""}${_z0(r.dSpinVKp).toFixed(1)} meV</div></div>
      </div>
      <div class="sv-kpi-card" style="border-top-color:#0369a1;">
        <div class="sv-kpi-lbl">CBM Spin Splitting (${_esc(v1)} / ${_esc(v2)})</div>
        <div class="sv-kpi-val">${r.absSpinCK.toFixed(1)} <span style="font-size:12px; font-weight:700; color:#64748b;">/ ${r.absSpinCKp.toFixed(1)} meV</span></div>
        <div class="sv-kpi-sub"><div class="sv-kpi-sub-line">Direct Gap: ${r.gapK.toFixed(3)} / ${r.gapKp.toFixed(3)} eV</div></div>
      </div>
      <div class="sv-kpi-card" style="border-top-color:#b45309;">
        <div class="sv-kpi-lbl">Valley Splitting ΔE<sub>v</sub> (${_esc(v1)} − ${_esc(v2)})</div>
        <div class="sv-kpi-val">${dVV > 0 ? "+" : ""}${dVV.toFixed(1)} <span style="font-size:12px; font-weight:700; color:#64748b;">meV (VBM)</span></div>
        <div class="sv-kpi-sub sv-kpi-sub-2line">
          <div class="sv-kpi-sub-line">CBM: ${dVC > 0 ? "+" : ""}${dVC.toFixed(1)} meV</div>
          <div class="sv-kpi-sub-line">Peak: ${maxValSplit.toFixed(1)} meV</div>
        </div>
      </div>
      <div class="sv-kpi-card" style="border-top-color:#0f766e;">
        <div class="sv-kpi-lbl">Polarization (${SV_STATE.temperatureK} K) &amp; E<sub>F</sub></div>
        <div class="sv-kpi-val">${pVV > 0 ? "+" : ""}${pVV.toFixed(1)}% <span style="font-size:12px; font-weight:700; color:#64748b;">P<sub>v</sub></span></div>
        <div class="sv-kpi-sub sv-kpi-sub-2line">
          <div class="sv-kpi-sub-line" title="${_esc(r.regime)}">${_esc(r.regime)}</div>
          <div class="sv-kpi-sub-line">P<sub>s,net</sub>: ${pSN.toFixed(1)}%</div>
        </div>
      </div>
    `;
  }

  function highlightSpinValleyTableRow() {
    document.querySelectorAll("#sv-results-tbody tr").forEach((tr, i) => {
      tr.classList.toggle("sv-row-active", i === SV_STATE.activeCaseIdx);
    });
  }

  function renderSpinValleyTable() {
    _svSyncSortButtonsUI();
    const tbody = document.getElementById("sv-results-tbody");
    const countBadge = document.getElementById("sv-cases-badge");
    if (countBadge) countBadge.textContent = `${SV_STATE.cases.length} case${SV_STATE.cases.length === 1 ? "" : "s"}`;
    const paramTh = document.getElementById("sv-th-param");
    if (paramTh) paramTh.textContent = SV_STATE.paramUnit ? `${SV_STATE.paramName} (${SV_STATE.paramUnit})` : SV_STATE.paramName;
    const v1 = SV_STATE.valley1Label, v2 = SV_STATE.valley2Label;
    const thV = document.getElementById("sv-th-spin-v");
    if (thV) thV.innerHTML = `|ΔE<sub>spin</sub><sup>V</sup>| (${_esc(v1)}/${_esc(v2)})`;
    const thC = document.getElementById("sv-th-spin-c");
    if (thC) thC.innerHTML = `|ΔE<sub>spin</sub><sup>C</sup>| (${_esc(v1)}/${_esc(v2)})`;

    if (!tbody) return;
    if (!SV_STATE.results.length) {
      tbody.innerHTML = `<tr><td colspan="13" style="text-align:center; padding:18px; color:#64748b;">No band structures loaded yet.</td></tr>`;
      return;
    }
    tbody.innerHTML = SV_STATE.results.map((r, i) => {
      const baseFile = String(r.sourceFile || r.paramLabel || `Case ${i + 1}`).replace(/^.*[\\/]/, "");
      return `
      <tr draggable="true" data-sv-idx="${i}" class="${i === SV_STATE.activeCaseIdx ? "sv-row-active" : ""}"
        onclick="setSpinValleyActiveCase(${i})" style="cursor:pointer;"
        ondragstart="_svRowDragStart(event, ${i})"
        ondragover="_svRowDragOver(event, ${i})"
        ondragleave="_svRowDragLeave(event)"
        ondrop="_svRowDrop(event, ${i})"
        ondragend="_svRowDragEnd(event)">
        <td class="pd-drag-handle" onclick="event.stopPropagation()" title="Drag row up or down to reorder">⋮⋮</td>
        <td style="font-weight:700; white-space:nowrap; max-width:170px; overflow:hidden; text-overflow:ellipsis;" title="${_esc(r.sourceFile || baseFile)}">${_esc(baseFile)}</td>
        <td>
          <input type="number" step="any" class="sv-inline-param" value="${r.paramVal}"
            onclick="event.stopPropagation()" onchange="updateSpinValleyCaseParam(${i}, this.value)" />
        </td>
        <td style="font-variant-numeric:tabular-nums; color:#475569;">${r.hasExplicitEf ? _fmtMinus(r.efNativeEv.toFixed(3)) : "—"}</td>
        <td style="font-variant-numeric:tabular-nums;">${_fmtMinus(r.v1Hi.toFixed(3))} / ${_fmtMinus(r.v1Lo.toFixed(3))}</td>
        <td style="font-variant-numeric:tabular-nums;">${_fmtMinus(r.v2Hi.toFixed(3))} / ${_fmtMinus(r.v2Lo.toFixed(3))}</td>
        <td style="font-weight:700; color:#b91c1c;">${r.absSpinVK.toFixed(1)} / ${r.absSpinVKp.toFixed(1)} meV</td>
        <td style="font-weight:700; color:#0369a1;">${r.absSpinCK.toFixed(1)} / ${r.absSpinCKp.toFixed(1)} meV</td>
        <td style="font-weight:700; color:#92400e;">${r.dValleyV >= 0 ? "+" : ""}${_fmtMinus(r.dValleyV.toFixed(1))} meV</td>
        <td>${r.dValleyC >= 0 ? "+" : ""}${_fmtMinus(r.dValleyC.toFixed(1))} meV</td>
        <td style="font-weight:700; color:#0f766e;">${r.pValleyV >= 0 ? "+" : ""}${_fmtMinus(r.pValleyV.toFixed(1))}%</td>
        <td><span class="sv-regime-pill">${_esc(r.regime)}</span></td>
        <td style="text-align:center;">
          <button type="button" class="pd-side-mini-btn pd-side-mini-danger" onclick="event.stopPropagation(); removeSpinValleyCase(${i})" title="Remove case">✕</button>
        </td>
      </tr>
    `;
    }).join("");
  }

  function _buildSpinValleyFitSummaryData() {
    const res = SV_STATE.results || [];
    if (!res.length) return [];
    const fitMode = SV_STATE.fitMode || "connect";
    const v1 = SV_STATE.valley1Label || "K";
    const v2 = SV_STATE.valley2Label || "K'";
    const rawXs = res.map(r => r.paramVal);
    // Find ref case closest to X = 0
    let refR = res[0];
    res.forEach(r => { if (Math.abs(r.paramVal) < Math.abs(refR.paramVal)) refR = r; });

    const svPal = _getSvPalette();
    const v1Esc = _esc(v1), v2Esc = _esc(v2);
    const specs = [
      { id: "vbm_spin_v1", color: svPal.c1, short: `|ΔE_spin^V(${v1})|`, shortHtml: `|ΔE<sub>spin</sub><sup>V</sup>(${v1Esc})|`, desc: `VBM Spin Splitting at ${v1}`, unit: "meV", dec: 2, vals: res.map(r => r.absSpinVK), refVal: refR.absSpinVK },
      { id: "vbm_spin_v2", color: svPal.c2, short: `|ΔE_spin^V(${v2})|`, shortHtml: `|ΔE<sub>spin</sub><sup>V</sup>(${v2Esc})|`, desc: `VBM Spin Splitting at ${v2}`, unit: "meV", dec: 2, vals: res.map(r => r.absSpinVKp), refVal: refR.absSpinVKp },
      { id: "cbm_spin_v1", color: svPal.c3, short: `|ΔE_spin^C(${v1})|`, shortHtml: `|ΔE<sub>spin</sub><sup>C</sup>(${v1Esc})|`, desc: `CBM Spin Splitting at ${v1}`, unit: "meV", dec: 2, vals: res.map(r => r.absSpinCK), refVal: refR.absSpinCK },
      { id: "cbm_spin_v2", color: svPal.c4, short: `|ΔE_spin^C(${v2})|`, shortHtml: `|ΔE<sub>spin</sub><sup>C</sup>(${v2Esc})|`, desc: `CBM Spin Splitting at ${v2}`, unit: "meV", dec: 2, vals: res.map(r => r.absSpinCKp), refVal: refR.absSpinCKp },
      { id: "valley_v", color: svPal.c5, short: `ΔE_valley^V`, shortHtml: `ΔE<sub>valley</sub><sup>V</sup>`, desc: `VBM Valley Splitting E(${v1}) − E(${v2})`, unit: "meV", dec: 2, vals: res.map(r => r.dValleyV), refVal: refR.dValleyV },
      { id: "valley_c", color: svPal.c2, short: `ΔE_valley^C`, shortHtml: `ΔE<sub>valley</sub><sup>C</sup>`, desc: `CBM Valley Splitting E(${v1}) − E(${v2})`, unit: "meV", dec: 2, vals: res.map(r => r.dValleyC), refVal: refR.dValleyC },
      { id: "pol_v", color: svPal.c6, short: `P_v^V (${SV_STATE.temperatureK} K)`, shortHtml: `P<sub>v</sub><sup>V</sup> (${SV_STATE.temperatureK} K)`, desc: `Thermal VBM Valley Polarization`, unit: "%", dec: 2, vals: res.map(r => r.pValleyV), refVal: refR.pValleyV }
    ];

    return specs.map(sp => {
      const finitePairs = [];
      for (let i = 0; i < rawXs.length; i++) {
        if (Number.isFinite(rawXs[i]) && Number.isFinite(sp.vals[i])) finitePairs.push([rawXs[i], sp.vals[i]]);
      }
      const ys = finitePairs.map(p => p[1]);
      const xs = finitePairs.map(p => p[0]);
      const minV = ys.length ? Math.min(...ys) : NaN;
      const maxV = ys.length ? Math.max(...ys) : NaN;
      const lin = _svLinearFit(xs, ys);
      const fit = _svComputeCurveFit(rawXs, sp.vals, fitMode);
      return {
        ...sp,
        minV,
        maxV,
        linSlope: lin.slope,
        linR2: lin.r2,
        fit
      };
    });
  }

  function renderSpinValleyFitSummaryTable() {
    const tbody = document.getElementById("sv-fit-summary-tbody");
    const modeBadge = document.getElementById("sv-fit-mode-badge");
    const fitMode = SV_STATE.fitMode || "connect";
    if (modeBadge) modeBadge.textContent = _svFitModeDisplayLabel(fitMode);
    if (!tbody) return;

    const rows = _buildSpinValleyFitSummaryData();
    if (!rows.length) {
      tbody.innerHTML = `<tr><td colspan="8" style="text-align:center; padding:14px; color:#64748b;">Load multiple band structures to inspect splitting sensitivity, linear slopes, and curve fits.</td></tr>`;
      return;
    }

    const fmtVal = (v, dec, unit) => {
      if (!Number.isFinite(v)) return "—";
      const clean = Math.abs(v) < 0.005 ? 0 : v;
      return `${_fmtMinus(clean.toFixed(dec))} ${unit}`;
    };
    const xUnitStr = SV_STATE.paramUnit ? `/${SV_STATE.paramUnit}` : "/unit";
    tbody.innerHTML = rows.map(r => {
      const r2Show = Number.isFinite(r.fit.r2) ? r.fit.r2 : r.linR2;
      const r2Str = Number.isFinite(r2Show) ? r2Show.toFixed(4) : "—";
      const r2Col = !Number.isFinite(r2Show) ? "#64748b" : (r2Show >= 0.98 ? "#15803d" : (r2Show >= 0.90 ? "#b45309" : "#dc2626"));
      const slopeCol = r.linSlope >= 0 ? "#0369a1" : "#b91c1c";
      const slopeStr = Number.isFinite(r.linSlope)
        ? `${r.linSlope >= 0 ? "+" : ""}${_fmtMinus(r.linSlope.toFixed(2))} ${r.unit}${xUnitStr}`
        : "—";
      return `
        <tr>
          <td style="font-weight:800; white-space:nowrap;">
            <span style="display:inline-block; width:8px; height:8px; border-radius:50%; background:${r.color}; margin-right:6px;"></span>${r.shortHtml || _esc(r.short)}
          </td>
          <td>${_esc(r.desc)}</td>
          <td style="font-variant-numeric:tabular-nums;">${fmtVal(r.refVal, r.dec, r.unit)}</td>
          <td style="font-variant-numeric:tabular-nums;">${fmtVal(r.minV, r.dec, r.unit)}</td>
          <td style="font-variant-numeric:tabular-nums;">${fmtVal(r.maxV, r.dec, r.unit)}</td>
          <td style="font-weight:700; color:${slopeCol}; font-variant-numeric:tabular-nums; white-space:nowrap;">${slopeStr}</td>
          <td style="font-family:ui-monospace, SFMono-Regular, Menlo, monospace; font-size:11px; color:#334155;">${_esc(r.fit.eqText)}</td>
          <td style="font-weight:800; color:${r2Col}; font-variant-numeric:tabular-nums;">${r2Str}</td>
        </tr>
      `;
    }).join("");
  }

  function renderSpinValleyAll() {
    const caseBar = document.getElementById("sv-case-scrub-bar");
    if (caseBar) caseBar.style.display = SV_STATE.cases.length ? "flex" : "none";
    renderSpinValleySummaryStrip();
    renderSpinValleyKpis();
    renderSpinValleyCanvas();
    renderSpinValleyTable();
    renderSpinValleyFitSummaryTable();
  }
  window.renderSpinValleyAll = renderSpinValleyAll;

  // --------------------------------------------------------------------------
  // Exports: HD PNG, Copy HD Image (Unified 400-600 DPI), CSV, TSV, Excel (.xlsx)
  // --------------------------------------------------------------------------
  function _buildActiveBandTable(c) {
    if (!c) return _buildExportRows();
    const headers = ["k_norm"];
    c.bandsUp.forEach((_, bi) => headers.push(c.ns >= 2 ? `E_up_B${bi + 1} (eV)` : `E_B${bi + 1} (eV)`));
    if (c.ns >= 2 && c.bandsDn) c.bandsDn.forEach((_, bi) => headers.push(`E_dn_B${bi + 1} (eV)`));
    const rows = c.kNorm.map((kn, ki) => {
      const row = [kn.toFixed(6)];
      c.bandsUp.forEach(b => row.push(Number.isFinite(b[ki]) ? b[ki].toFixed(6) : ""));
      if (c.ns >= 2 && c.bandsDn) c.bandsDn.forEach(b => row.push(Number.isFinite(b[ki]) ? b[ki].toFixed(6) : ""));
      return row;
    });
    return { title: `Band Structure (${c.label})`, headers, rows };
  }

  function _buildExportRows() {
    const v1 = SV_STATE.valley1Label, v2 = SV_STATE.valley2Label;
    const headers = [
      `${SV_STATE.paramName} (${SV_STATE.paramUnit})`,
      "Source",
      "Fermi_E_F [eV]",
      `VBM_up(${v1}) [eV]`, `VBM_dn(${v1}) [eV]`, `CBM_up(${v1}) [eV]`, `CBM_dn(${v1}) [eV]`,
      `VBM_up(${v2}) [eV]`, `VBM_dn(${v2}) [eV]`, `CBM_up(${v2}) [eV]`, `CBM_dn(${v2}) [eV]`,
      `SpinSplit_V(${v1}) [meV]`, `SpinSplit_V(${v2}) [meV]`,
      `SpinSplit_C(${v1}) [meV]`, `SpinSplit_C(${v2}) [meV]`,
      `ValleySplit_V(${v1}-${v2}) [meV]`, `ValleySplit_C(${v1}-${v2}) [meV]`, `ValleySplit_Opt [meV]`,
      `ValleyPol_V_${SV_STATE.temperatureK}K [%]`, `ValleyPol_C_${SV_STATE.temperatureK}K [%]`,
      `NetSpinAsym [%]`, `Gap(${v1}) [eV]`, `Gap(${v2}) [eV]`, "Regime"
    ];
    const rows = SV_STATE.results.map(r => [
      r.paramVal, r.sourceFile,
      r.hasExplicitEf ? r.efNativeEv.toFixed(5) : "",
      r.v1Up.toFixed(6), r.v1Dn.toFixed(6), r.c1Up.toFixed(6), r.c1Dn.toFixed(6),
      r.v2Up.toFixed(6), r.v2Dn.toFixed(6), r.c2Up.toFixed(6), r.c2Dn.toFixed(6),
      r.dSpinVK.toFixed(3), r.dSpinVKp.toFixed(3),
      r.dSpinCK.toFixed(3), r.dSpinCKp.toFixed(3),
      r.dValleyV.toFixed(3), r.dValleyC.toFixed(3), r.dValleyOpt.toFixed(3),
      r.pValleyV.toFixed(2), r.pValleyC.toFixed(2),
      r.pSpinNetAsym.toFixed(2), r.gapK.toFixed(5), r.gapKp.toFixed(5), r.regime
    ]);
    return { title: "Spin & Valley Splitting Summary", headers, rows };
  }

  window.exportSpinValleyPNG = async function () {
    if (!SV_STATE.results.length) { _notify("Load band data first.", "warn"); return; }
    if (typeof exportCastepCanvasPNG === "function") {
      await exportCastepCanvasPNG("sv-main-canvas", `SpinValley_${SV_STATE.activeView}.png`);
      return;
    }
    const off = document.createElement("canvas");
    renderSpinValleyCanvas(off, 4.0);
    const a = document.createElement("a");
    a.href = off.toDataURL("image/png");
    a.download = `SpinValley_${SV_STATE.activeView}_${Date.now()}.png`;
    a.click();
    _notify("📷 Exported High-DPI PNG figure!", "success");
  };

  window.copySpinValleyHD = async function () {
    if (!SV_STATE.results.length) { _notify("Load band data first.", "warn"); return; }
    if (typeof copyCastepCanvasHD === "function") {
      await copyCastepCanvasHD("sv-main-canvas", "Spin & Valley Splitting Plot");
      return;
    }
    try {
      const off = document.createElement("canvas");
      renderSpinValleyCanvas(off, 4.0);
      const blob = await new Promise(res => off.toBlob(res, "image/png"));
      if (navigator.clipboard && window.ClipboardItem) {
        await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
        _notify("📋 Copied High-DPI figure to clipboard!", "success");
        return;
      }
    } catch (_) {}
    window.exportSpinValleyPNG();
  };

  window.exportSpinValleyCSV = function () {
    if (!SV_STATE.results.length) { _notify("Load band data first.", "warn"); return; }
    const { headers, rows } = _buildExportRows();
    const escCsv = (v) => `"${String(v).replace(/"/g, '""')}"`;
    const csv = [headers.map(escCsv).join(","), ...rows.map(r => r.map(escCsv).join(","))].join("\r\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `SpinValley_Summary_${Date.now()}.csv`;
    a.click();
    _notify("📊 Exported Spin & Valley CSV table!", "success");
  };

  window.copySpinValleyTSV = async function () {
    if (!SV_STATE.results.length) { _notify("Load band data first.", "warn"); return; }
    const { headers, rows } = _buildExportRows();
    const tsv = [headers.join("\t"), ...rows.map(r => r.join("\t"))].join("\n");
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(tsv);
      _notify("📋 Copied TSV table (paste directly into OriginPro / Excel)!", "success");
    }
  };

  window.exportSpinValleyXLSX = async function () {
    if (!SV_STATE.results.length) { _notify("Load band data first.", "warn"); return; }
    if (typeof JSZip === "undefined") {
      window.exportSpinValleyCSV();
      return;
    }
    const { headers, rows } = _buildExportRows();
    const xmlEsc = (s) => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
    const colLet = (idx) => {
      let s = "", n = idx + 1;
      while (n > 0) { const rem = (n - 1) % 26; s = String.fromCharCode(65 + rem) + s; n = Math.floor((n - 1) / 26); }
      return s;
    };
    const buildSheetXml = (hdrs, dataRows) => {
      const all = [hdrs, ...dataRows];
      const rowsXml = all.map((r, ri) => {
        const cells = r.map((v, ci) => {
          const ref = `${colLet(ci)}${ri + 1}`;
          const num = Number(v);
          if (ri > 0 && v !== "" && Number.isFinite(num) && /^-?\d+(?:\.\d+)?$/.test(String(v).trim())) {
            return `<c r="${ref}"><v>${num}</v></c>`;
          }
          return `<c r="${ref}" t="inlineStr"><is><t>${xmlEsc(v)}</t></is></c>`;
        }).join("");
        return `<row r="${ri + 1}">${cells}</row>`;
      }).join("");
      return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${rowsXml}</sheetData></worksheet>`;
    };

    const zip = new JSZip();
    zip.file("[Content_Types].xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`);
    zip.file("_rels/.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`);
    zip.file("xl/workbook.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Spin_Valley_Summary" sheetId="1" r:id="rId1"/></sheets></workbook>`);
    zip.file("xl/_rels/workbook.xml.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`);
    zip.file("xl/worksheets/sheet1.xml", buildSheetXml(headers, rows));

    const blob = await zip.generateAsync({ type: "blob", mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `SpinValley_Summary_${Date.now()}.xlsx`;
    a.click();
    _notify("📗 Exported Excel (.xlsx) Spin & Valley workbook!", "success");
  };

  // --------------------------------------------------------------------------
  // Tab 3: Interactive Band Structure & Evolution Sweep Player + GIF/Video Export (v208)
  // --------------------------------------------------------------------------
  window.stopSpinValleyPlayback = function () {
    SV_STATE.isPlaying = false;
    SV_STATE.animFloatIdx = null;
    SV_STATE.animClockIdx = null;
    if (SV_STATE.animRafId) {
      cancelAnimationFrame(SV_STATE.animRafId);
      SV_STATE.animRafId = 0;
    }
    const playBtn = document.getElementById("sv-play-btn");
    if (playBtn) {
      playBtn.textContent = "▶ Play";
      playBtn.classList.remove("active");
    }
  };

  window.stepSpinValleyCase = function (dir) {
    if (SV_STATE.cases.length < 2) return;
    window.stopSpinValleyPlayback();
    const next = (SV_STATE.activeCaseIdx + dir + SV_STATE.cases.length) % SV_STATE.cases.length;
    window.setSpinValleyActiveCase(next);
  };

  window.onSpinValleyAnimOptionChange = function () {
    const spdEl = document.getElementById("sv-anim-speed");
    const smEl = document.getElementById("sv-anim-smooth");
    if (spdEl) SV_STATE.animSpeed = Math.max(0.25, parseFloat(spdEl.value) || 1.0);
    if (smEl) SV_STATE.animSmooth = Boolean(smEl.checked);
  };

  window.toggleSpinValleyPlay = function () {
    if (SV_STATE.cases.length < 2) {
      _notify("Load at least 2 band cases to play an animation sweep.", "info");
      return;
    }
    if (SV_STATE.isPlaying) {
      window.stopSpinValleyPlayback();
      renderSpinValleyCanvas();
      return;
    }
    SV_STATE.isPlaying = true;
    SV_STATE.animClockIdx = SV_STATE.activeCaseIdx;
    SV_STATE.animFloatIdx = SV_STATE.activeCaseIdx;
    SV_STATE.animLastTs = performance.now();
    const playBtn = document.getElementById("sv-play-btn");
    if (playBtn) {
      playBtn.textContent = "⏸ Pause";
      playBtn.classList.add("active");
    }
    renderSpinValleyCanvas();
    const tick = (now) => {
      if (!SV_STATE.isPlaying) return;
      if (SV_STATE.cases.length < 2) { window.stopSpinValleyPlayback(); return; }
      const dtSec = Math.min(0.12, Math.max(0.001, (now - SV_STATE.animLastTs) / 1000));
      SV_STATE.animLastTs = now;
      const maxI = SV_STATE.cases.length - 1;
      const rate = 2.0 * (SV_STATE.animSpeed || 1.0);
      let clk = (SV_STATE.animClockIdx ?? SV_STATE.activeCaseIdx) + dtSec * rate;
      const isSmooth = SV_STATE.animSmooth !== false;
      if (isSmooth) {
        if (clk > maxI + 0.35) clk = 0;
        SV_STATE.animClockIdx = clk;
        SV_STATE.animFloatIdx = Math.min(maxI, clk);
      } else {
        // Discrete frame stepping: advance continuously on clock and snap strictly to exact data points 0..maxI
        const totalN = maxI + 1;
        if (clk >= totalN) clk = clk % totalN;
        SV_STATE.animClockIdx = clk;
        SV_STATE.animFloatIdx = Math.max(0, Math.min(maxI, Math.floor(clk)));
      }
      const nearest = Math.round(SV_STATE.animFloatIdx);
      const frameChanged = nearest !== SV_STATE.activeCaseIdx;
      if (frameChanged) {
        SV_STATE.activeCaseIdx = nearest;
        const sel = document.getElementById("sv-case-select");
        if (sel) sel.value = String(nearest);
        const sl = document.getElementById("sv-case-slider");
        if (sl) sl.value = String(nearest);
        renderSpinValleySummaryStrip();
        renderSpinValleyKpis();
        highlightSpinValleyTableRow();
      }
      if (isSmooth || frameChanged) {
        renderSpinValleyCanvas();
      }
      SV_STATE.animRafId = requestAnimationFrame(tick);
    };
    SV_STATE.animRafId = requestAnimationFrame(tick);
  };

  window.exportSpinValleyGIF = async function () {
    if (SV_STATE.cases.length < 2) {
      _notify("Load at least 2 band cases to export an animated GIF.", "warn");
      return;
    }
    if (SV_STATE.isExportingMedia || !window.PostDataMediaExporter) return;
    window.stopSpinValleyPlayback();
    SV_STATE.isExportingMedia = true;
    const statusEl = document.getElementById("sv-anim-status");
    try {
      const { baseW, baseH } = _getSvCanvasBaseSize();
      const nCases = SV_STATE.cases.length;
      const subSteps = SV_STATE.animSmooth ? Math.max(1, Math.min(5, Math.round(40 / Math.max(1, nCases - 1)))) : 1;
      const totalFrames = (nCases - 1) * subSteps + 1;
      const spd = SV_STATE.animSpeed || 1.0;
      const delayCs = Math.max(4, Math.round((SV_STATE.animSmooth ? 9 : 34) / spd));
      const viewTag = SV_STATE.activeView === "band" ? "BandStructure" : SV_STATE.activeView;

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
        filename: `SpinValley_${viewTag}_Sweep_${outW}px.gif`,
        renderFrame: (offCv, f, _tot, sc) => {
          const floatIdx = (f / Math.max(1, totalFrames - 1)) * (nCases - 1);
          renderSpinValleyCanvas(offCv, sc || scale, floatIdx);
        },
        onProgress: (pct) => {
          if (statusEl) { statusEl.style.display = "inline-flex"; statusEl.textContent = `🎞️ GIF ${pct}%`; }
        }
      });
      _notify(`🎞️ Exported Ultra-Sharp HD GIF (${outW}×${outH}px, ${totalFrames} frames) of ${viewTag}!`, "success");
    } catch (err) {
      console.error("[SpinValley GIF Export]", err);
      _notify(`GIF export error: ${err.message}`, "error");
    } finally {
      SV_STATE.isExportingMedia = false;
      if (statusEl) statusEl.style.display = "none";
      renderSpinValleyCanvas();
    }
  };

  window.exportSpinValleyVideo = async function () {
    if (SV_STATE.cases.length < 2) {
      _notify("Load at least 2 band cases to export a sweep video.", "warn");
      return;
    }
    if (SV_STATE.isExportingMedia || !window.PostDataMediaExporter) return;
    window.stopSpinValleyPlayback();
    SV_STATE.isExportingMedia = true;
    const statusEl = document.getElementById("sv-anim-status");
    try {
      const { baseW, baseH } = _getSvCanvasBaseSize();
      const nCases = SV_STATE.cases.length;
      const fps = 24;
      const spd = SV_STATE.animSpeed || 1.0;
      const durSec = Math.max(2.5, Math.min(14, ((nCases - 1) * 0.45) / spd));
      const totalFrames = Math.max(24, Math.round(durSec * fps));
      const viewTag = SV_STATE.activeView === "band" ? "BandStructure" : SV_STATE.activeView;

      const scale = typeof getPostDataMediaScale === "function" ? getPostDataMediaScale() : 2.0;
      const out = await window.PostDataMediaExporter.recordCanvasVideo({
        width: baseW,
        height: baseH,
        scale,
        totalFrames,
        fps,
        filenameBase: `SpinValley_${viewTag}_Sweep_${Math.round(baseW * scale)}px`,
        renderFrame: (offCv, f, _tot, sc) => {
          const useF = SV_STATE.animSmooth
            ? (f / Math.max(1, totalFrames - 1)) * (nCases - 1)
            : Math.min(nCases - 1, Math.floor((f / Math.max(1, totalFrames)) * nCases));
          renderSpinValleyCanvas(offCv, sc || scale, useF);
        },
        onProgress: (pct) => {
          if (statusEl) { statusEl.style.display = "inline-flex"; statusEl.textContent = `🎬 Video ${pct}%`; }
        }
      });
      _notify(`🎬 Exported Full HD Video (${out.filename}) of ${viewTag} evolution!`, "success");
    } catch (err) {
      console.error("[SpinValley Video Export]", err);
      _notify(`Video export error: ${err.message}`, "error");
    } finally {
      SV_STATE.isExportingMedia = false;
      if (statusEl) statusEl.style.display = "none";
      renderSpinValleyCanvas();
    }
  };

  // Expose parsers, curve fit engine & legend helper for automated verification
  window._svParsers = { parseCastepBands, parseCastepOutputMeta, parseVaspEigenval, parseTabularOriginOrText, parseOriginProjectFile };
  window._svFitEngine = { computeCurveFit: _svComputeCurveFit, buildFitSummary: _buildSpinValleyFitSummaryData };
  window._svLegendEngine = { pickBestLegendPosition: _svPickBestLegendPosition, getCanvasBaseSize: _getSvCanvasBaseSize };

  // --------------------------------------------------------------------------
  // Initialization (Drag & Drop + Hover Crosshair + Right-Click HD Copy Menu)
  // --------------------------------------------------------------------------
  window.initSpinValleyTab = function () {
    if (!SV_STATE.dragBound) {
      const dz = document.getElementById("sv-dropzone");
      if (dz) {
        SV_STATE.dragBound = true;
        dz.addEventListener("dragover", (e) => { e.preventDefault(); dz.classList.add("drag-over"); });
        dz.addEventListener("dragleave", () => dz.classList.remove("drag-over"));
        dz.addEventListener("drop", async (e) => {
          e.preventDefault();
          dz.classList.remove("drag-over");
          const files = Array.from(e.dataTransfer?.files || []);
          if (files.length) await loadSpinValleyFiles(files, true);
        });
      }
    }
    if (!SV_STATE.hoverBound) {
      const canvas = document.getElementById("sv-main-canvas");
      const readout = document.getElementById("sv-plot-readout");
      if (canvas) {
        SV_STATE.hoverBound = true;
        if (typeof CASTEP_PLOT_CTX_SPECS !== "undefined" && !CASTEP_PLOT_CTX_SPECS["sv-main-canvas"]) {
          CASTEP_PLOT_CTX_SPECS["sv-main-canvas"] = {
            label: "Spin & Valley Splitting Analysis",
            pngName: "Spin_Valley_Splitting_Full.png",
            dataItems: []
          };
        }
        canvas.title = "Ctrl+Scroll: Zoom • Left-Drag: Box Zoom • Middle-Drag: Pan • Double-Click: Reset Sub-Figure • Right-Click: Copy HD/TSV";
        canvas.addEventListener("contextmenu", (ev) => {
          if (typeof showCastepPlotContextMenu === "function") {
            ev.preventDefault();
            showCastepPlotContextMenu("sv-main-canvas", ev.clientX, ev.clientY);
          }
        });
        if (typeof PlotViewportEngine !== "undefined") {
          PlotViewportEngine.attach(canvas, {
            isActive: () => SV_STATE.results.length > 0,
            getViewKey: () => SV_STATE.activeView || "dual_edge",
            getPanels: () => canvas._vpPanels || [],
            onViewportChange: (pKey, vp, vKey) => {
              // In broken-Y dual_edge view, keep shared X-axis synced across CBM (A_C) & VBM (A_V) of the same valley panel!
              if (vKey === "dual_edge" && (pKey.endsWith("_C") || pKey.endsWith("_V"))) {
                const mate = pKey.endsWith("_C") ? `${pKey.slice(0, -2)}_V` : `${pKey.slice(0, -2)}_C`;
                const mv = PlotViewportEngine.getViewport(canvas, vKey, mate);
                mv.x0 = vp.x0;
                mv.x1 = vp.x1;
              }
            },
            onResetPanel: (pKey, vKey) => {
              if (vKey === "dual_edge" && (pKey.endsWith("_C") || pKey.endsWith("_V"))) {
                const mate = pKey.endsWith("_C") ? `${pKey.slice(0, -2)}_V` : `${pKey.slice(0, -2)}_C`;
                PlotViewportEngine.reset(canvas, vKey, mate);
              }
            },
            onRender: () => renderSpinValleyCanvas()
          });
        }
        canvas.addEventListener("mousemove", (ev) => {
          if (!SV_STATE.results.length || !readout) return;
          const rect = canvas.getBoundingClientRect();
          const baseW = Number(canvas.dataset.baseW) || 970;
          const baseH = Number(canvas.dataset.baseH) || 470;
          const mx = (ev.clientX - rect.left) * (baseW / (rect.width || baseW));
          const my = (ev.clientY - rect.top) * (baseH / (rect.height || baseH));
          for (const b of SV_STATE.plotBoxes) {
            if (mx >= b.x && mx <= b.x + b.w && my >= b.y && my <= b.y + b.h) {
              if (b.type === "band") {
                const k0 = b.kMin !== undefined ? b.kMin : 0;
                const k1 = b.kMax !== undefined ? b.kMax : 1;
                const kn = k0 + ((mx - b.x) / b.w) * (k1 - k0);
                const evVal = b.eMax - ((my - b.y) / b.h) * (b.eMax - b.eMin);
                readout.innerHTML = `Cursor: <strong>k<sub>norm</sub> = ${kn.toFixed(4)}</strong> · <strong>E = ${_fmtMinus(evVal.toFixed(3))} eV</strong> · Common <strong>${_esc(SV_STATE.commonEfLabel)}</strong>`;
                return;
              }
              const xVal = b.xMin + ((mx - b.x) / b.w) * (b.xMax - b.xMin);
              let bestR = SV_STATE.results[0], bestD = Infinity;
              SV_STATE.results.forEach(r => {
                const d = Math.abs(r.paramVal - xVal);
                if (d < bestD) { bestD = d; bestR = r; }
              });
              if (bestR) {
                const v1 = SV_STATE.valley1Label, v2 = SV_STATE.valley2Label;
                const efTxt = bestR.hasExplicitEf ? ` · E<sub>F</sub>: ${_fmtMinus(bestR.efNativeEv.toFixed(3))} eV` : "";
                readout.innerHTML = `<strong>${_esc(SV_STATE.paramName)} = ${bestR.paramVal} ${_esc(SV_STATE.paramUnit)}</strong>${efTxt} &nbsp;|&nbsp; VBM ΔE<sub>spin</sub>(${_esc(v1)}/${_esc(v2)}): <strong>${bestR.absSpinVK.toFixed(1)} / ${bestR.absSpinVKp.toFixed(1)} meV</strong> &nbsp;|&nbsp; Valley ΔE<sub>v</sub>: <strong>${bestR.dValleyV >= 0 ? "+" : ""}${bestR.dValleyV.toFixed(1)} meV</strong> &nbsp;|&nbsp; P<sub>v</sub>: <strong>${bestR.pValleyV.toFixed(1)}%</strong> (${_esc(bestR.regime)})`;
                return;
              }
            }
          }
        });
      }
    }
    if (typeof syncPostPlotFormatUI === "function") syncPostPlotFormatUI();
    if (typeof syncPostDataPaletteAndMediaUI === "function") syncPostDataPaletteAndMediaUI();
    if (!SV_STATE.initialized) {
      SV_STATE.initialized = true;
      _syncControlsFromState();
      _syncSpinValleyZoomUI();
      renderSpinValleyAll();
    }
  };
})();
