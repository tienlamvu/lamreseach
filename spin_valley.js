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
    yBreak: true,
    bandEmin: -1.6,
    bandEmax: 2.2,
    showArrows: true,
    showInsets: true,
    zoom: 1.0,
    wheelZoom: false,
    hoverInfo: null,
    plotBoxes: [], // Cached layout boxes for interactive hover
    fmt: {
      fontFamily: "Times New Roman",
      fontSize: 13,
      dpi: 300,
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
    const dists = [0];
    let prevC = toCart(kFrac[0]);
    for (let i = 1; i < nk; i++) {
      const curC = toCart(kFrac[i]);
      const dk = Math.hypot(curC[0] - prevC[0], curC[1] - prevC[1], curC[2] - prevC[2]);
      // Skip huge jump if path is discontinuous (> 4x typical step)
      dists.push(dists[i - 1] + dk);
      prevC = curC;
    }
    const total = dists[dists.length - 1] || 1;
    return dists.map(d => d / total);
  }

  function _detectTicksFromFracK(kFrac, kNorm, presetId) {
    if (!kFrac || kFrac.length < 3) return null;
    const nk = kFrac.length;
    const preset = BZ_PRESETS[presetId] || BZ_PRESETS.hex_mk_g_kp_m;

    // Identify fractional coordinates matching canonical high-symmetry points
    const labelPoint = (kf) => {
      const x = kf[0], y = kf[1], z = kf[2] || 0;
      const near = (a, b, tol = 0.018) => Math.abs(a - b) < tol;
      if (near(x, 0) && near(y, 0) && near(z, 0)) return "Γ";
      if (preset.bzType === "hexagonal") {
        // Distinguish K (+1/3, +1/3) vs K' (-1/3, -1/3) — keep sign!
        if ((near(x, 1 / 3) && near(y, 1 / 3)) || (near(x, 1 / 3) && near(y, -2 / 3)) || (near(x, -2 / 3) && near(y, 1 / 3))) {
          return near(z, 0.5) ? "H" : "K";
        }
        if ((near(x, -1 / 3) && near(y, -1 / 3)) || (near(x, -1 / 3) && near(y, 2 / 3)) || (near(x, 2 / 3) && near(y, -1 / 3))) {
          return near(z, 0.5) ? "H'" : "K'";
        }
        if ((near(Math.abs(x), 0.5) && near(y, 0)) || (near(x, 0) && near(Math.abs(y), 0.5)) || (near(Math.abs(x), 0.5) && near(Math.abs(y), 0.5))) {
          return near(z, 0.5) ? "L" : "M";
        }
        if (near(x, 0) && near(y, 0) && near(Math.abs(z), 0.5)) return "A";
      } else {
        if (near(x, 0.5) && near(y, 0) && near(z, 0)) return "X";
        if (near(x, -0.5) && near(y, 0) && near(z, 0)) return "X'";
        if (near(x, 0) && near(y, 0.5) && near(z, 0)) return "Y";
        if (near(x, 0) && near(y, -0.5) && near(z, 0)) return "Y'";
        if (near(Math.abs(x), 0.5) && near(Math.abs(y), 0.5) && near(z, 0)) return preset.bzType === "rectangular" ? "S" : "M";
        if (near(Math.abs(x), 0.5) && near(Math.abs(y), 0.5) && near(Math.abs(z), 0.5)) return "R";
      }
      return "";
    };

    const ticks = [];
    const seenIdx = new Set();
    const pushTick = (idx, lbl) => {
      if (seenIdx.has(idx)) return;
      // Avoid duplicate adjacent ticks within 2%
      if (ticks.length && Math.abs(kNorm[idx] - ticks[ticks.length - 1].pos) < 0.015) return;
      seenIdx.add(idx);
      ticks.push({ label: lbl, pos: kNorm[idx], kIdx: idx, kFrac: kFrac[idx] });
    };

    // Always check endpoints & direction-turn corners + exact high-symmetry hits
    for (let i = 0; i < nk; i++) {
      const lbl = labelPoint(kFrac[i]);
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
      if (lbl && (isEnd || isCorner || ticks.every(t => Math.abs(t.pos - kNorm[i]) > 0.05))) {
        pushTick(i, lbl);
      } else if (isEnd || isCorner) {
        pushTick(i, `k${i + 1}`);
      }
    }
    return ticks.length >= 2 ? ticks : null;
  }

  // --------------------------------------------------------------------------
  // Multi-Format Parsers:
  //   1. CASTEP .bands (+ optional .castep / .cell)
  //   2. VASP EIGENVAL (+ optional PROCAR)
  //   3. Quantum ESPRESSO bands.dat.gnu
  //   4. OriginPro .opju / .opj (ZIP + liborigin CPYA/CPYUA binary parser!)
  //   5. Origin Exported Tables (.csv / .tsv / .txt / .dat / .xlsx) & Paste
  // --------------------------------------------------------------------------

  function parseCastepBands(text, filename, extraMeta = {}) {
    const lines = String(text || "").replace(/\r\n/g, "\n").split("\n");
    let ns = 1, nelec = null, nb = 0, efHa = 0, efHa2 = null;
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
              const efRef = (curS === 1 && efHa2 !== null) ? efHa2 : efHa;
              eBySpin[curS].push((val - efRef) * HA_TO_EV);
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
    const bandsUp = Array.from({ length: nBands }, (_, b) => kpts.map(kp => kp.e[0][b]));
    const bandsDn = ns >= 2 ? Array.from({ length: nBands }, (_, b) => kpts.map(kp => kp.e[1][b])) : null;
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
      efEv: efHa * HA_TO_EV,
      kNorm,
      kFrac,
      bandsUp,
      bandsDn,
      szProj: null,
      detectedTicks: _detectTicksFromFracK(kFrac, kNorm, SV_STATE.bzPreset),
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

    if (refCase.ns >= 2 && refCase.bandsDn) {
      // Collinear spin-polarized: find highest occupied & lowest unoccupied in EACH spin channel at refCase
      const findEdgeCol = (bands) => {
        let vIdx = -1, vMax = -Infinity, cIdx = -1, cMin = Infinity;
        bands.forEach((b, bi) => {
          const e = b[k1];
          if (!Number.isFinite(e)) return;
          if (e <= 0.05 && e > vMax) { vMax = e; vIdx = bi; }
          if (e > 0.05 && e < cMin) { cMin = e; cIdx = bi; }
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

    // Otherwise infer from energy gap closest to 0 eV (or largest gap if energies are unshifted raw eV like -60 eV!)
    const eAtK1 = refCase.bandsUp.map((b, bi) => ({ bi, e: b[k1] })).filter(x => Number.isFinite(x.e));
    eAtK1.sort((a, b) => a.e - b.e);
    // Check if energies straddle 0 eV
    const hasNeg = eAtK1.some(x => x.e <= 0.05);
    const hasPos = eAtK1.some(x => x.e > 0.05);
    let splitPos = -1;
    if (hasNeg && hasPos) {
      // Highest index with e <= 0.05
      for (let i = 0; i < eAtK1.length; i++) {
        if (eAtK1[i].e <= 0.05) splitPos = i;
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

  function _autoShiftUnshiftedRawCases() {
    // If all bands in the reference case are raw unshifted DFT eigenvalues (e.g. -60.76 eV from OriginPro),
    // subtract a single shared reference VBM energy so the entire field series sits cleanly at E - E_VBM = 0 eV
    // while preserving every relative energy shift across electric fields/strains!
    if (!SV_STATE.cases.length) return;
    let refCase = SV_STATE.cases[0];
    let bestAbs = Math.abs(refCase.paramVal);
    SV_STATE.cases.forEach(c => {
      if (Math.abs(c.paramVal) < bestAbs) { bestAbs = Math.abs(c.paramVal); refCase = c; }
    });
    if (refCase._autoShifted) return;
    let eMin = Infinity, eMax = -Infinity;
    const scanBands = (bs) => {
      if (!bs) return;
      for (const b of bs) {
        for (const v of b) {
          if (!Number.isFinite(v)) continue;
          if (v < eMin) eMin = v;
          if (v > eMax) eMax = v;
        }
      }
    };
    scanBands(refCase.bandsUp);
    scanBands(refCase.bandsDn);
    if (!Number.isFinite(eMin) || !Number.isFinite(eMax)) return;
    // Already centered near 0 eV? Do not touch!
    if (eMin < 0.5 && eMax > -0.5) return;
    if (eMax >= -1.5 && eMin <= 1.5) return;

    // Determine VBM energy at reference case
    const refIdx = _getReferenceBandIndices();
    const k1 = _nearestKIndex(refCase.kNorm, SV_STATE.valley1Pos);
    let refShift = eMax;
    if (refIdx) {
      if (refIdx.ns >= 2 && refCase.bandsDn) {
        const u = refCase.bandsUp[refIdx.vUpIdx]?.[k1];
        const d = refCase.bandsDn[refIdx.vDnIdx]?.[k1];
        if (Number.isFinite(u) && Number.isFinite(d)) refShift = Math.max(u, d);
      } else if (refCase.bandsUp[refIdx.vTopIdx]) {
        const v = refCase.bandsUp[refIdx.vTopIdx][k1];
        if (Number.isFinite(v)) refShift = v;
      }
    }
    if (!Number.isFinite(refShift)) return;
    SV_STATE.cases.forEach(c => {
      if (c._autoShifted) return;
      const shiftArr = (bs) => {
        if (!bs) return;
        for (let bi = 0; bi < bs.length; bi++) {
          for (let ki = 0; ki < bs[bi].length; ki++) {
            if (Number.isFinite(bs[bi][ki])) bs[bi][ki] -= refShift;
          }
        }
      };
      shiftArr(c.bandsUp);
      shiftArr(c.bandsDn);
      c.efEv = (c.efEv || 0) + refShift;
      c._autoShifted = true;
    });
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

    _autoShiftUnshiftedRawCases();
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
          // Canonical valley-spin locking: VBM at K has spin-up on top; VBM at K' (-K) has spin-down on top!
          v1Up = v1Hi; v1Dn = v1Lo;
          v2Up = v2Lo; v2Dn = v2Hi;
        }
        if (szC1a !== null && szC2a !== null) {
          c1Up = szC1a >= 0 ? mC1a.e : mC1b.e;
          c1Dn = szC1a >= 0 ? mC1b.e : mC1a.e;
          c2Up = szC2a >= 0 ? mC2a.e : mC2b.e;
          c2Dn = szC2a >= 0 ? mC2b.e : mC2a.e;
        } else {
          // CBM at K: spin-up lower (for Mo-based TMDs like MoS2/MoSSe); inverted at K' (-K)
          c1Up = c1Lo; c1Dn = c1Hi;
          c2Up = c2Hi; c2Dn = c2Lo;
        }
        v1Kpos = mV1a.kPos;
        v2Kpos = mV2a.kPos;
        bandIndicesUsed = { vt, vb, cb, ct };
      }

      const vbmK = Math.max(v1Up, v1Dn);
      const vbmKp = Math.max(v2Up, v2Dn);
      const cbmK = Math.min(c1Up, c1Dn);
      const cbmKp = Math.min(c2Up, c2Dn);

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

      // Spin Polarization metrics (%)
      const pSpinVK = Math.tanh((v1Up - v1Dn) / twoKbT) * 100;
      const pSpinVKp = Math.tanh((v2Up - v2Dn) / twoKbT) * 100;
      const spinSumDenom = absSpinVK + absSpinVKp;
      const pSpinNetAsym = spinSumDenom > 1e-4 ? ((dSpinVK + dSpinVKp) / spinSumDenom) * 100 : 0;

      // Classify physical regime
      let regime = "TRS Valley-Spin Locked";
      if (vbmK > 0.015 || vbmKp > 0.015 || cbmK < -0.015 || cbmKp < -0.015) {
        regime = Math.abs(dValleyV) > 5 ? "Metallic + Valley Polarized" : "Metallic / Stoner Phase";
      } else if (Math.abs(dValleyV) > 5 || Math.abs(dValleyC) > 5) {
        regime = "Ferrovalley Polarized";
      }

      return {
        caseIdx: idx,
        paramVal: c.paramVal,
        paramLabel: c.paramLabel,
        sourceFile: c.sourceFile,
        v1Kpos, v2Kpos,
        v1Up, v1Dn, c1Up, c1Dn,
        v2Up, v2Dn, c2Up, c2Dn,
        vbmK, vbmKp, cbmK, cbmKp,
        gapK, gapKp,
        dSpinVK, dSpinVKp, dSpinCK, dSpinCKp,
        absSpinVK, absSpinVKp, absSpinCK, absSpinCKp,
        dValleyV, dValleyC, dValleyOpt,
        pValleyV, pValleyC, pSpinVK, pSpinVKp, pSpinNetAsym,
        regime,
        bandIndicesUsed
      };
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

      return {
        id: `demo_ez_${idx}`,
        label: `${Ez >= 0 ? "+" : ""}${Ez.toFixed(1)} V/Å`,
        sourceFile: `Demo_Janus_MoSSe_Ez_${Ez.toFixed(1)}.bands`,
        format: "Demo (Janus MoSSe SOC)",
        paramVal: Ez,
        paramLabel: `${Ez.toFixed(1)}`,
        hasFracK: false,
        ns: 2,
        nelec: 26,
        efEv: 0,
        kNorm,
        kFrac: null,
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
  async function loadSpinValleyFiles(fileList, append = false) {
    const files = Array.from(fileList || []);
    if (!files.length) return;

    // Group companion files (.castep / .cell) by folder so CASTEP .bands auto-picks EXTERNAL_EFIELD!
    const folderMeta = new Map();
    for (const f of files) {
      const rel = (f.webkitRelativePath || f.name).replace(/\\/g, "/");
      const dir = rel.includes("/") ? rel.slice(0, rel.lastIndexOf("/")) : "";
      if (/\.cell$/i.test(f.name)) {
        try {
          const txt = await f.text();
          const m = txt.match(/%BLOCK\s+EXTERNAL_EFIELD[\s\S]*?([+-]?[\d.eE+-]+)\s+([+-]?[\d.eE+-]+)\s+([+-]?[\d.eE+-]+)[\s\S]*?%ENDBLOCK\s+EXTERNAL_EFIELD/i);
          if (m) {
            const prev = folderMeta.get(dir) || {};
            prev.efield = [parseFloat(m[1]), parseFloat(m[2]), parseFloat(m[3])];
            folderMeta.set(dir, prev);
          }
        } catch (_) {}
      }
    }

    const loaded = [];
    const unsupportedOpju = [];

    for (const f of files) {
      const rel = (f.webkitRelativePath || f.name).replace(/\\/g, "/");
      const dir = rel.includes("/") ? rel.slice(0, rel.lastIndexOf("/")) : "";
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
        const c = parseCastepBands(txt, rel, folderMeta.get(dir) || {});
        if (c) loaded.push(c);
      } else if (nameL === "eigenval" || nameL.endsWith(".eigenval") || nameL.includes("eigenval")) {
        const txt = await f.text();
        const c = parseVaspEigenval(txt, rel, 0);
        if (c) loaded.push(c);
      } else if (/\.(csv|tsv|txt|dat|gnu|out)$/i.test(nameL) && !/\.(castep|cell|param|bib|cif)$/i.test(nameL)) {
        const txt = await f.text();
        // Auto-detect CASTEP .bands disguised as .txt or VASP EIGENVAL
        if (/Number of k-points/i.test(txt) && /K-point\s+1\s+/i.test(txt)) {
          const c = parseCastepBands(txt, rel, folderMeta.get(dir) || {});
          if (c) loaded.push(c);
        } else {
          const res = parseTabularOriginOrText(txt, rel);
          if (res.length) loaded.push(...res);
        }
      }
    }

    if (!loaded.length) {
      if (unsupportedOpju.length) {
        _notify(`⚠️ "${unsupportedOpju[0]}" uses compressed OriginPro 2024+ internal XML blocks. Quick 2-second tip: in OriginPro press Ctrl+A → Ctrl+C on the AData sheet and paste directly into "📋 Paste Origin Table", or File → Export ASCII (.csv/.txt)!`, "warn");
      } else {
        _notify("No recognizable band structure data found. Supported: CASTEP .bands, VASP EIGENVAL, QE bands.dat.gnu, Origin .opju/.opj/.csv/.tsv/.xlsx.", "warn");
      }
      return;
    }

    if (append && SV_STATE.cases.length) {
      SV_STATE.cases = [...SV_STATE.cases, ...loaded];
    } else {
      SV_STATE.cases = loaded;
    }
    SV_STATE.cases.sort((a, b) => a.paramVal - b.paramVal);
    SV_STATE.activeCaseIdx = SV_STATE.cases.findIndex(c => Math.abs(c.paramVal) < 1e-5);
    if (SV_STATE.activeCaseIdx < 0) SV_STATE.activeCaseIdx = 0;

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
    _notify(`✅ Loaded ${loaded.length} band case(s) (${SV_STATE.cases.length} total)!`, "success");
  }

  window.handleSpinValleyUpload = async function (ev, append = false) {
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
        if (job.rawCellText) {
          const m = job.rawCellText.match(/%BLOCK\s+EXTERNAL_EFIELD[\s\S]*?([+-]?[\d.eE+-]+)\s+([+-]?[\d.eE+-]+)\s+([+-]?[\d.eE+-]+)[\s\S]*?%ENDBLOCK\s+EXTERNAL_EFIELD/i);
          if (m) extraMeta.efield = [parseFloat(m[1]), parseFloat(m[2]), parseFloat(m[3])];
        }
        const parsed = parseCastepBands(job.rawBandsText, job.seed || job.title || "Active_CASTEP.bands", extraMeta);
        if (parsed) {
          SV_STATE.cases.push(parsed);
          SV_STATE.cases.sort((a, b) => a.paramVal - b.paramVal);
          SV_STATE.activeCaseIdx = Math.max(0, SV_STATE.cases.indexOf(parsed));
          _syncControlsFromState();
          recomputeAllSpinValleyMetrics();
          renderSpinValleyAll();
          _notify(`🔗 Imported active CASTEP band structure (${parsed.sourceFile})!`, "success");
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
    setVal("sv-band-emin", SV_STATE.bandEmin);
    setVal("sv-band-emax", SV_STATE.bandEmax);
    setChk("sv-y-break", SV_STATE.yBreak);
    setChk("sv-show-arrows", SV_STATE.showArrows);
    setChk("sv-show-insets", SV_STATE.showInsets);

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
      if (c.hasFracK && c.kFrac) c.detectedTicks = _detectTicksFromFracK(c.kFrac, c.kNorm, p.id);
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
    SV_STATE.bandEmin = getNum("sv-band-emin", SV_STATE.bandEmin);
    SV_STATE.bandEmax = getNum("sv-band-emax", SV_STATE.bandEmax);
    SV_STATE.yBreak = getChk("sv-y-break", SV_STATE.yBreak);
    SV_STATE.showArrows = getChk("sv-show-arrows", SV_STATE.showArrows);
    SV_STATE.showInsets = getChk("sv-show-insets", SV_STATE.showInsets);

    recomputeAllSpinValleyMetrics();
    renderSpinValleyAll();
  };

  window.setSpinValleyView = function (viewKey) {
    SV_STATE.activeView = viewKey || "dual_edge";
    document.querySelectorAll("[data-sv-view]").forEach(btn => {
      btn.classList.toggle("active", btn.dataset.svView === SV_STATE.activeView);
    });
    const caseBar = document.getElementById("sv-case-scrub-bar");
    if (caseBar) caseBar.style.display = SV_STATE.cases.length ? "flex" : "none";
    renderSpinValleyCanvas();
  };

  window.setSpinValleyActiveCase = function (idx) {
    const n = Math.max(0, Math.min(SV_STATE.cases.length - 1, parseInt(idx, 10) || 0));
    SV_STATE.activeCaseIdx = n;
    const sel = document.getElementById("sv-case-select");
    if (sel) sel.value = String(n);
    const sl = document.getElementById("sv-case-slider");
    if (sl) sl.value = String(n);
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
    SV_STATE.cases.sort((a, b) => a.paramVal - b.paramVal);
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

  window.stepSpinValleyZoom = function (dir) {
    SV_STATE.zoom = Math.max(0.5, Math.min(2.5, Math.round((SV_STATE.zoom + dir * 0.15) * 100) / 100));
    const b = document.getElementById("sv-zoom-badge");
    if (b) b.textContent = `${Math.round(SV_STATE.zoom * 100)}%`;
    renderSpinValleyCanvas();
  };
  window.resetSpinValleyZoom = function () {
    SV_STATE.zoom = 1.0;
    const b = document.getElementById("sv-zoom-badge");
    if (b) b.textContent = "100%";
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

  function _drawGlossySphere(ctx, x, y, r, color) {
    ctx.save();
    const grad = ctx.createRadialGradient(x - r * 0.32, y - r * 0.32, r * 0.12, x, y, r);
    if (color === "red") {
      grad.addColorStop(0, "#ffb4b4");
      grad.addColorStop(0.42, "#ef233c");
      grad.addColorStop(1, "#9b0a1c");
    } else if (color === "blue") {
      grad.addColorStop(0, "#bae6fd");
      grad.addColorStop(0.42, "#0ea5e9");
      grad.addColorStop(1, "#0369a1");
    } else if (color === "purple") {
      grad.addColorStop(0, "#e9d5ff");
      grad.addColorStop(0.45, "#7c3aed");
      grad.addColorStop(1, "#4c1d95");
    } else {
      grad.addColorStop(0, "#a7f3d0");
      grad.addColorStop(0.45, "#059669");
      grad.addColorStop(1, "#065f46");
    }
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

  function _drawAxisBreakMarks(ctx, xLeft, xRight, yMid) {
    ctx.save();
    ctx.strokeStyle = "#0f172a";
    ctx.fillStyle = "#ffffff";
    ctx.lineWidth = 1.4;
    [xLeft, xRight].forEach(xb => {
      ctx.fillRect(xb - 5, yMid - 5, 10, 10);
      ctx.beginPath();
      ctx.moveTo(xb - 5, yMid + 1);
      ctx.lineTo(xb + 5, yMid - 5);
      ctx.moveTo(xb - 5, yMid + 6);
      ctx.lineTo(xb + 5, yMid);
      ctx.stroke();
    });
    ctx.restore();
  }

  // Publication-grade subscript text renderer (e.g. K_C, -K_V, ΔE_K, ΔE_-K)
  function _drawSubLabel(ctx, base, sub, suffix, x, y, sizePx, ff, align = "center", italicBase = false) {
    ctx.save();
    const baseFont = `${italicBase ? "italic " : ""}bold ${sizePx}px "${ff}", Georgia, serif`;
    const subSize = Math.round(sizePx * 0.72);
    const subFont = `bold ${subSize}px "${ff}", Georgia, serif`;
    const sufFont = `bold ${Math.round(sizePx * 0.88)}px "${ff}", Georgia, serif`;
    ctx.font = baseFont; const w1 = ctx.measureText(base).width;
    ctx.font = subFont; const w2 = sub ? ctx.measureText(sub).width : 0;
    ctx.font = sufFont; const w3 = suffix ? ctx.measureText(suffix).width : 0;
    const total = w1 + w2 + w3;
    let cx = x;
    if (align === "center") cx = x - total * 0.5;
    else if (align === "right") cx = x - total;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.font = baseFont;
    ctx.fillText(base, cx, y);
    if (sub) {
      ctx.font = subFont;
      ctx.fillText(sub, cx + w1 + 0.5, y + sizePx * 0.28);
    }
    if (suffix) {
      ctx.font = sufFont;
      ctx.fillText(suffix, cx + w1 + w2 + 2, y);
    }
    ctx.restore();
  }

  // Publication-grade rotated Y-axis "E − E_F (eV)" with italic E and subscript F
  function _drawEFYAxisLabel(ctx, x, y, sizePx, ff, prefix = "") {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-Math.PI / 2);
    ctx.fillStyle = "#0f172a";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    const regFont = `bold ${sizePx}px "${ff}", Georgia, serif`;
    const itFont = `italic bold ${sizePx}px "${ff}", Georgia, serif`;
    const subFont = `italic bold ${Math.round(sizePx * 0.7)}px "${ff}", Georgia, serif`;
    const parts = [
      ...(prefix ? [{ t: prefix, f: regFont, dy: 0 }] : []),
      { t: "E", f: itFont, dy: 0 },
      { t: " − ", f: regFont, dy: 0 },
      { t: "E", f: itFont, dy: 0 },
      { t: "F", f: subFont, dy: sizePx * 0.26 },
      { t: " (eV)", f: regFont, dy: 0 }
    ];
    let totalW = 0;
    parts.forEach(p => { ctx.font = p.f; p.w = ctx.measureText(p.t).width; totalW += p.w; });
    let cx = -totalW * 0.5;
    parts.forEach(p => {
      ctx.font = p.f;
      ctx.fillText(p.t, cx, p.dy);
      cx += p.w;
    });
    ctx.restore();
  }

  // --------------------------------------------------------------------------
  // VIEW 1: Band Structure + VBM/CBM Splitting Arrows + K/K' Zoom Insets
  // --------------------------------------------------------------------------
  function _renderBandView(ctx, W, H) {
    const c = SV_STATE.cases[SV_STATE.activeCaseIdx];
    const r = SV_STATE.results[SV_STATE.activeCaseIdx];
    if (!c || !r) return;

    const ff = SV_STATE.fmt.fontFamily;
    const showInsets = SV_STATE.showInsets;
    const padL = 74, padT = 38, padB = 56;
    const insetW = showInsets ? 245 : 0;
    const padR = showInsets ? (insetW + 36) : 28;
    const pw = Math.max(240, W - padL - padR);
    const ph = Math.max(200, H - padT - padB);

    const eMin = SV_STATE.bandEmin;
    const eMax = SV_STATE.bandEmax;
    const toX = (kn) => padL + kn * pw;
    const toY = (ev) => padT + ((eMax - ev) / (eMax - eMin)) * ph;

    SV_STATE.plotBoxes = [{ type: "band", x: padL, y: padT, w: pw, h: ph, eMin, eMax }];

    // Title
    ctx.fillStyle = "#0f172a";
    ctx.font = `bold 15px "${ff}", Georgia, serif`;
    ctx.textAlign = "left";
    ctx.fillText(`Band Structure & Spin/Valley Splitting — ${c.label}`, padL, 22);

    // High-symmetry vertical lines & ticks
    const ticks = _getActiveTicks(c);
    ctx.save();
    ctx.beginPath();
    ctx.rect(padL, padT, pw, ph);
    ctx.clip();

    // Subtle highlight bands around Valley 1 (K) and Valley 2 (K')
    const winPx = Math.max(4, SV_STATE.searchWindow * pw);
    ctx.fillStyle = "rgba(239, 35, 60, 0.06)";
    ctx.fillRect(toX(SV_STATE.valley1Pos) - winPx, padT, winPx * 2, ph);
    ctx.fillStyle = "rgba(14, 165, 233, 0.06)";
    ctx.fillRect(toX(SV_STATE.valley2Pos) - winPx, padT, winPx * 2, ph);

    // High-symmetry vertical guides
    ctx.strokeStyle = "#cbd5e1";
    ctx.lineWidth = 1;
    ticks.forEach(t => {
      const tx = toX(t.pos);
      ctx.beginPath();
      ctx.moveTo(tx, padT);
      ctx.lineTo(tx, padT + ph);
      ctx.stroke();
    });

    // Fermi Level dashed red line (E - E_F = 0)
    if (0 >= eMin && 0 <= eMax) {
      const y0 = toY(0);
      ctx.save();
      ctx.strokeStyle = "#ef4444";
      ctx.lineWidth = 1.25;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(padL, y0);
      ctx.lineTo(padL + pw, y0);
      ctx.stroke();
      ctx.restore();
    }

    // Draw bands
    const drawBands = (bands, strokeColor, lw) => {
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = lw;
      bands.forEach(b => {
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
      });
    };

    if (c.ns >= 2 && c.bandsDn) {
      drawBands(c.bandsUp, "#dc2626", SV_STATE.fmt.lineWidth);
      drawBands(c.bandsDn, "#0284c7", SV_STATE.fmt.lineWidth);
    } else {
      drawBands(c.bandsUp, "#0c3468", SV_STATE.fmt.lineWidth);
    }

    // Highlight VBM & CBM doublets at Valley 1 (K) & Valley 2 (K') with splitting arrows!
    const x1 = toX(r.v1Kpos);
    const x2 = toX(r.v2Kpos);
    _drawGlossySphere(ctx, x1, toY(r.v1Up), 4.5, "red");
    _drawGlossySphere(ctx, x1, toY(r.v1Dn), 4.5, "blue");
    _drawGlossySphere(ctx, x1, toY(r.c1Up), 4.2, "red");
    _drawGlossySphere(ctx, x1, toY(r.c1Dn), 4.2, "blue");

    _drawGlossySphere(ctx, x2, toY(r.v2Up), 4.5, "red");
    _drawGlossySphere(ctx, x2, toY(r.v2Dn), 4.5, "blue");
    _drawGlossySphere(ctx, x2, toY(r.c2Up), 4.2, "red");
    _drawGlossySphere(ctx, x2, toY(r.c2Dn), 4.2, "blue");

    if (SV_STATE.showArrows) {
      _drawDoubleArrow(ctx, x1 + 10, toY(r.v1Up), toY(r.v1Dn), `ΔE(${SV_STATE.valley1Label}) = ${r.absSpinVK.toFixed(1)} meV`, "#991b1b", "right");
      _drawDoubleArrow(ctx, x2 - 10, toY(r.v2Up), toY(r.v2Dn), `ΔE(${SV_STATE.valley2Label}) = ${r.absSpinVKp.toFixed(1)} meV`, "#075985", "left");
    }

    ctx.restore();

    // Outer frame border
    ctx.strokeStyle = "#0f172a";
    ctx.lineWidth = 1.8;
    ctx.strokeRect(padL, padT, pw, ph);

    // Y-axis ticks & label
    const yTicks = _niceTicks(eMin, eMax, 6);
    ctx.fillStyle = "#0f172a";
    ctx.font = `bold 13px "${ff}", Georgia, serif`;
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    yTicks.forEach(yv => {
      const py = toY(yv);
      ctx.beginPath();
      ctx.moveTo(padL, py);
      ctx.lineTo(padL + 6, py);
      ctx.stroke();
      ctx.fillText(Math.abs(yv) < 1e-6 ? "0" : yv.toFixed(1), padL - 8, py);
    });
    _drawEFYAxisLabel(ctx, 22, padT + ph / 2, 15, ff, "Energy  ");

    // X-axis high-symmetry labels
    ctx.font = `bold 15px "${ff}", Georgia, serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ticks.forEach(t => {
      ctx.fillText(t.label, toX(t.pos), padT + ph + 10);
    });

    // Legend inside top-right of band plot
    if (c.ns >= 2 && c.bandsDn) {
      const lx = padL + 14, ly = padT + 16;
      ctx.fillStyle = "rgba(255,255,255,0.9)";
      ctx.fillRect(lx - 6, ly - 10, 178, 22);
      ctx.strokeStyle = "#cbd5e1";
      ctx.lineWidth = 1;
      ctx.strokeRect(lx - 6, ly - 10, 178, 22);
      ctx.lineWidth = 2.2;
      ctx.strokeStyle = "#dc2626";
      ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(lx + 18, ly); ctx.stroke();
      ctx.fillStyle = "#0f172a"; ctx.font = `bold 11.5px "${ff}", serif`; ctx.textAlign = "left"; ctx.textBaseline = "middle";
      ctx.fillText("spin-up", lx + 23, ly);
      ctx.strokeStyle = "#0284c7";
      ctx.beginPath(); ctx.moveTo(lx + 82, ly); ctx.lineTo(lx + 100, ly); ctx.stroke();
      ctx.fillText("spin-down", lx + 105, ly);
    }

    // Optional Right-Side Magnified Insets around Valley 1 (K) and Valley 2 (K')!
    if (showInsets) {
      const ix = padL + pw + 22;
      const ih = (ph - 16) / 2;
      const drawInset = (iy, title, vPos, eUpV, eDnV, eUpC, eDnC, splitV, splitC, accent) => {
        ctx.fillStyle = "#f8fafc";
        ctx.fillRect(ix, iy, insetW, ih);
        ctx.strokeStyle = "#cbd5e1";
        ctx.lineWidth = 1.2;
        ctx.strokeRect(ix, iy, insetW, ih);

        ctx.fillStyle = accent;
        ctx.font = `bold 12px "${ff}", sans-serif`;
        ctx.textAlign = "left";
        ctx.textBaseline = "top";
        ctx.fillText(title, ix + 10, iy + 8);

        // Mini zoomed band plot around VBM doublet at vPos ± 0.08
        const bx = ix + 40, by = iy + 28, bw = insetW - 50, bh = ih - 62;
        const vMid = (eUpV + eDnV) / 2;
        const vSpan = Math.max(0.28, Math.abs(eUpV - eDnV) * 2.2);
        const iyMin = vMid - vSpan * 0.55, iyMax = vMid + vSpan * 0.45;
        const dk = 0.085;
        const toIx = (kn) => bx + ((kn - (vPos - dk)) / (2 * dk)) * bw;
        const toIy = (ev) => by + ((iyMax - ev) / (iyMax - iyMin)) * bh;

        ctx.save();
        ctx.beginPath();
        ctx.rect(bx, by, bw, bh);
        ctx.clip();
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(bx, by, bw, bh);

        // Center k-line
        ctx.strokeStyle = "#e2e8f0";
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(toIx(vPos), by); ctx.lineTo(toIx(vPos), by + bh); ctx.stroke();

        const drawMini = (bands, col) => {
          ctx.strokeStyle = col;
          ctx.lineWidth = 1.8;
          bands.forEach(b => {
            ctx.beginPath();
            let st = false;
            for (let i = 0; i < c.kNorm.length; i++) {
              if (Math.abs(c.kNorm[i] - vPos) > dk * 1.15) { st = false; continue; }
              const px = toIx(c.kNorm[i]), py = toIy(b[i]);
              if (!st) { ctx.moveTo(px, py); st = true; } else ctx.lineTo(px, py);
            }
            ctx.stroke();
          });
        };
        if (c.ns >= 2 && c.bandsDn) {
          drawMini(c.bandsUp, "#dc2626");
          drawMini(c.bandsDn, "#0284c7");
        } else {
          drawMini(c.bandsUp, "#0c3468");
        }
        _drawDoubleArrow(ctx, toIx(vPos) + 4, toIy(eUpV), toIy(eDnV), `${Math.abs(splitV).toFixed(1)} meV`, accent, "right");
        ctx.restore();

        ctx.strokeStyle = "#94a3b8";
        ctx.lineWidth = 1;
        ctx.strokeRect(bx, by, bw, bh);

        // Y-axis mini ticks
        ctx.fillStyle = "#475569";
        ctx.font = "10px Inter, sans-serif";
        ctx.textAlign = "right";
        ctx.textBaseline = "middle";
        ctx.fillText(iyMax.toFixed(2), bx - 4, by + 6);
        ctx.fillText(iyMin.toFixed(2), bx - 4, by + bh - 6);

        // Bottom summary strip inside inset (true subscripts!)
        const _z0 = (v) => (Math.abs(v) < 0.05 ? 0 : v);
        const sV = _z0(splitV), sC = _z0(splitC);
        _drawRichText(ctx, [
          { t: "ΔE" }, { t: "V", sub: true }, { t: ` = ${sV > 0 ? "+" : ""}${sV.toFixed(1)} meV  ·  ΔE` },
          { t: "C", sub: true }, { t: ` = ${sC > 0 ? "+" : ""}${sC.toFixed(1)} meV` }
        ], ix + 10, iy + ih - 14, "left", 11, "Inter", "#1e293b");
      };

      drawInset(padT, `Zoom VBM @ ${SV_STATE.valley1Label}`, r.v1Kpos, r.v1Up, r.v1Dn, r.c1Up, r.c1Dn, r.dSpinVK, r.dSpinCK, "#b91c1c");
      drawInset(padT + ih + 16, `Zoom VBM @ ${SV_STATE.valley2Label}`, r.v2Kpos, r.v2Up, r.v2Dn, r.c2Up, r.c2Dn, r.dSpinVKp, r.dSpinCKp, "#0369a1");
    }
  }

  // --------------------------------------------------------------------------
  // VIEW 2: Dual-Panel K_C / K_V and -K_C / -K_V vs Parameter (Image 3 Style!)
  // --------------------------------------------------------------------------
  function _renderDualEdgeView(ctx, W, H) {
    const res = SV_STATE.results;
    if (!res.length) return;
    const ff = SV_STATE.fmt.fontFamily;

    const padL = 74, padR = 26, padT = 26, padB = 58, gapX = 56;
    const panelW = Math.max(200, (W - padL - padR - gapX) / 2);
    const panelH = Math.max(240, H - padT - padB);

    const xs = res.map(r => r.paramVal);
    let xMin = Math.min(...xs), xMax = Math.max(...xs);
    if (xMax === xMin) { xMin -= 1; xMax += 1; }
    const xPad = (xMax - xMin) * 0.06;
    xMin -= xPad; xMax += xPad;

    // Determine Y ranges for Conduction (upper) and Valence (lower) panels
    const allC = res.flatMap(r => [r.c1Up, r.c1Dn, r.c2Up, r.c2Dn]).filter(Number.isFinite);
    const allV = res.flatMap(r => [r.v1Up, r.v1Dn, r.v2Up, r.v2Dn]).filter(Number.isFinite);
    let cMin = Math.min(...allC), cMax = Math.max(...allC);
    let vMin = Math.min(...allV), vMax = Math.max(...allV);
    const cSpan = Math.max(0.16, cMax - cMin);
    const vSpan = Math.max(0.24, vMax - vMin);
    cMin -= cSpan * 0.22; cMax += cSpan * 0.18;
    vMin -= vSpan * 0.18; vMax += vSpan * 0.16;

    const useBreak = SV_STATE.yBreak && (cMin > vMax + 0.12);
    const topFrac = 0.36; // Top 36% = CBM (K_C), Bottom 64% = VBM (K_V) just like Image 3!
    const breakGap = 14;

    SV_STATE.plotBoxes = [];

    const drawSingleValleyPanel = (pIdx, x0, vLabel, keyCUp, keyCDn, keyVUp, keyVDn, arrowLbl) => {
      const toX = (xv) => x0 + ((xv - xMin) / (xMax - xMin)) * panelW;
      let toY_C, toY_V;
      const topH = useBreak ? (panelH * topFrac - breakGap * 0.5) : panelH;
      const botY = useBreak ? (padT + topH + breakGap) : padT;
      const botH = useBreak ? (panelH - topH - breakGap) : panelH;

      if (useBreak) {
        toY_C = (ev) => padT + ((cMax - ev) / (cMax - cMin)) * topH;
        toY_V = (ev) => botY + ((vMax - ev) / (vMax - vMin)) * botH;
      } else {
        const gMin = Math.min(vMin, cMin), gMax = Math.max(vMax, cMax);
        const fn = (ev) => padT + ((gMax - ev) / (gMax - gMin)) * panelH;
        toY_C = fn; toY_V = fn;
      }

      SV_STATE.plotBoxes.push({
        type: "dual_edge",
        panelIdx: pIdx,
        valleyLabel: vLabel,
        x: x0, y: padT, w: panelW, h: panelH,
        xMin, xMax
      });

      // White background
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(x0, padT, panelW, panelH);

      // Dashed E - E_F = 0 reference line in valence zone
      if (0 >= vMin && 0 <= vMax) {
        const y0 = toY_V(0);
        ctx.save();
        ctx.strokeStyle = "#475569";
        ctx.lineWidth = 1.1;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x0 + panelW, y0);
        ctx.stroke();
        ctx.restore();
      }

      // Active case vertical highlight guide
      const actR = res[SV_STATE.activeCaseIdx];
      if (actR) {
        const ax = toX(actR.paramVal);
        ctx.save();
        ctx.strokeStyle = "rgba(180, 83, 9, 0.25)";
        ctx.lineWidth = 1.4;
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.moveTo(ax, padT);
        ctx.lineTo(ax, padT + panelH);
        ctx.stroke();
        ctx.restore();
      }

      // Draw dashed connecting curves + glossy spheres!
      const drawSeries = (vals, mapY, colorKey, strokeHex) => {
        ctx.save();
        ctx.strokeStyle = strokeHex;
        ctx.lineWidth = 1.65;
        ctx.setLineDash([5, 3]);
        ctx.beginPath();
        vals.forEach((v, i) => {
          const px = toX(res[i].paramVal), py = mapY(v);
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        });
        ctx.stroke();
        ctx.restore();
        vals.forEach((v, i) => {
          const px = toX(res[i].paramVal), py = mapY(v);
          _drawGlossySphere(ctx, px, py, SV_STATE.fmt.markerSize, colorKey);
        });
      };

      // Conduction band series
      drawSeries(res.map(r => r[keyCUp]), toY_C, "red", "#ef233c");
      drawSeries(res.map(r => r[keyCDn]), toY_C, "blue", "#0ea5e9");
      // Valence band series
      drawSeries(res.map(r => r[keyVUp]), toY_V, "red", "#ef233c");
      drawSeries(res.map(r => r[keyVDn]), toY_V, "blue", "#0ea5e9");

      // Double-headed ΔE_K / ΔE_-K arrow at reference case (x ≈ 0 or active case)
      if (SV_STATE.showArrows && actR) {
        const ax = toX(actR.paramVal);
        const yUp = toY_V(actR[keyVUp]);
        const yDn = toY_V(actR[keyVDn]);
        const dMeV = Math.abs(actR[keyVUp] - actR[keyVDn]) * 1000;
        const side = ax > x0 + panelW * 0.68 ? "left" : "right";
        _drawDoubleArrow(ctx, ax, yUp, yDn, "", "#0f172a", side);
        if (Math.abs(yDn - yUp) >= 10) {
          const midY = (yUp + yDn) * 0.5;
          const tx = side === "left" ? ax - 8 : ax + 8;
          ctx.fillStyle = "#0f172a";
          _drawSubLabel(ctx, "ΔE", vLabel, ` (${dMeV.toFixed(0)} meV)`, tx, midY, 13, ff, side === "left" ? "right" : "left", false);
        }
      }

      // Panel Sub-Labels (K_C / K_V and -K_C / -K_V) with real subscripts just like Image 3!
      ctx.fillStyle = "#0f172a";
      _drawSubLabel(ctx, vLabel, "C", "", x0 + panelW * 0.5, useBreak ? (padT + topH - 14) : (padT + 22), 16, ff, "center", false);
      _drawSubLabel(ctx, vLabel, "V", "", x0 + panelW * 0.5, useBreak ? (botY + Math.min(botH * 0.45, Math.max(30, toY_V(0) - botY - 24))) : (padT + panelH - 22), 16, ff, "center", false);

      // Legend on Left Panel only (top-center like Image 3!)
      if (pIdx === 0) {
        const lx = x0 + panelW * 0.34;
        const ly1 = padT + 18;
        const ly2 = padT + 38;
        ctx.save();
        ctx.strokeStyle = "#ef233c"; ctx.lineWidth = 1.8;
        ctx.beginPath(); ctx.moveTo(lx - 18, ly1); ctx.lineTo(lx + 18, ly1); ctx.stroke();
        _drawGlossySphere(ctx, lx, ly1, 5.2, "red");
        ctx.fillStyle = "#0f172a"; ctx.font = `bold 13px "${ff}", serif`; ctx.textAlign = "left"; ctx.textBaseline = "middle";
        ctx.fillText("spin-up", lx + 24, ly1);

        ctx.strokeStyle = "#0ea5e9"; ctx.lineWidth = 1.8;
        ctx.beginPath(); ctx.moveTo(lx - 18, ly2); ctx.lineTo(lx + 18, ly2); ctx.stroke();
        _drawGlossySphere(ctx, lx, ly2, 5.2, "blue");
        ctx.fillText("spin-down", lx + 24, ly2);
        ctx.restore();
      }

      // Frame border
      ctx.strokeStyle = "#0f172a";
      ctx.lineWidth = 1.6;
      ctx.strokeRect(x0, padT, panelW, panelH);

      // Axis break slashes (//)
      if (useBreak) {
        _drawAxisBreakMarks(ctx, x0, x0 + panelW, padT + topH + breakGap * 0.5);
      }

      // Y ticks
      ctx.fillStyle = "#0f172a";
      ctx.font = `bold 13px "${ff}", Georgia, serif`;
      ctx.textAlign = "right";
      ctx.textBaseline = "middle";
      if (useBreak) {
        _niceTicks(cMin, cMax, 3).forEach(yv => {
          const py = toY_C(yv);
          if (py < padT + 6 || py > padT + topH - 6) return;
          ctx.beginPath(); ctx.moveTo(x0, py); ctx.lineTo(x0 + 5, py); ctx.stroke();
          ctx.fillText(yv.toFixed(1), x0 - 6, py);
        });
        _niceTicks(vMin, vMax, 4).forEach(yv => {
          const py = toY_V(yv);
          if (py < botY + 6 || py > padT + panelH - 6) return;
          ctx.beginPath(); ctx.moveTo(x0, py); ctx.lineTo(x0 + 5, py); ctx.stroke();
          ctx.fillText(Math.abs(yv) < 1e-6 ? "0.0" : yv.toFixed(1), x0 - 6, py);
        });
      } else {
        const gMin = Math.min(vMin, cMin), gMax = Math.max(vMax, cMax);
        _niceTicks(gMin, gMax, 6).forEach(yv => {
          const py = toY_V(yv);
          ctx.beginPath(); ctx.moveTo(x0, py); ctx.lineTo(x0 + 5, py); ctx.stroke();
          ctx.fillText(yv.toFixed(1), x0 - 6, py);
        });
      }

      // X ticks & axis title
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      _niceTicks(xMin, xMax, 5).forEach(xv => {
        const px = toX(xv);
        if (px < x0 + 6 || px > x0 + panelW - 6) return;
        ctx.beginPath(); ctx.moveTo(px, padT + panelH); ctx.lineTo(px, padT + panelH - 5); ctx.stroke();
        ctx.fillText(Math.abs(xv) < 1e-6 ? "0" : String(xv), px, padT + panelH + 7);
      });
      ctx.font = `bold 14.5px "${ff}", Georgia, serif`;
      const xTitle = SV_STATE.paramUnit ? `${SV_STATE.paramName} (${SV_STATE.paramUnit})` : SV_STATE.paramName;
      ctx.fillText(xTitle, x0 + panelW * 0.5, padT + panelH + 28);
    };

    const v1 = SV_STATE.valley1Label || "K";
    const v2 = SV_STATE.valley2Label || "K'";
    drawSingleValleyPanel(0, padL, v1, "c1Up", "c1Dn", "v1Up", "v1Dn", `ΔE_${v1}`);
    drawSingleValleyPanel(1, padL + panelW + gapX, v2, "c2Up", "c2Dn", "v2Up", "v2Dn", `ΔE_${v2}`);

    // Shared Y-axis label on far left
    ctx.save();
    ctx.translate(22, padT + panelH * 0.5);
    ctx.rotate(-Math.PI / 2);
    _drawRichText(ctx, [
      { t: "E", it: true }, { t: " − " }, { t: "E", it: true }, { t: "F", sub: true, it: true }, { t: " (eV)" }
    ], 0, 0, "center", 16, ff, "#0f172a");
    ctx.restore();
  }

  // --------------------------------------------------------------------------
  // VIEW 3: Spin Splitting & Valley Splitting Curves (meV vs Parameter)
  // --------------------------------------------------------------------------
  function _renderSplittingView(ctx, W, H) {
    const res = SV_STATE.results;
    if (!res.length) return;
    const ff = SV_STATE.fmt.fontFamily;
    const padL = 74, padR = 26, padT = 40, padB = 58, gapX = 58;
    const pw = Math.max(200, (W - padL - padR - gapX) / 2);
    const ph = Math.max(220, H - padT - padB);

    const xs = res.map(r => r.paramVal);
    let xMin = Math.min(...xs), xMax = Math.max(...xs);
    if (xMax === xMin) { xMin -= 1; xMax += 1; }
    const xPad = (xMax - xMin) * 0.06;
    xMin -= xPad; xMax += xPad;

    SV_STATE.plotBoxes = [];

    const drawMultiSeriesPanel = (pIdx, x0, title, yLabel, seriesList) => {
      const allY = seriesList.flatMap(s => s.vals).filter(Number.isFinite);
      let yMin = Math.min(0, ...allY), yMax = Math.max(0, ...allY);
      const span = Math.max(20, yMax - yMin);
      yMin -= span * 0.12; yMax += span * 0.18;

      const toX = (xv) => x0 + ((xv - xMin) / (xMax - xMin)) * pw;
      const toY = (yv) => padT + ((yMax - yv) / (yMax - yMin)) * ph;

      SV_STATE.plotBoxes.push({ type: "splitting", panelIdx: pIdx, x: x0, y: padT, w: pw, h: ph, xMin, xMax, yMin, yMax });

      if (Array.isArray(title)) {
        _drawRichText(ctx, title, x0, padT - 18, "left", 14, ff, "#0f172a");
      } else {
        ctx.fillStyle = "#0f172a";
        ctx.font = `bold 14px "${ff}", Georgia, serif`;
        ctx.textAlign = "left";
        ctx.textBaseline = "bottom";
        ctx.fillText(title, x0, padT - 10);
      }

      ctx.fillStyle = "#ffffff";
      ctx.fillRect(x0, padT, pw, ph);

      // Zero line
      const y0 = toY(0);
      if (y0 >= padT && y0 <= padT + ph) {
        ctx.save();
        ctx.strokeStyle = "#94a3b8";
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 3]);
        ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x0 + pw, y0); ctx.stroke();
        ctx.restore();
      }

      // Series
      seriesList.forEach(s => {
        ctx.save();
        ctx.strokeStyle = s.hex;
        ctx.lineWidth = s.lw || 2.0;
        if (s.dashed) ctx.setLineDash([5, 3]);
        ctx.beginPath();
        s.vals.forEach((v, i) => {
          const px = toX(res[i].paramVal), py = toY(v);
          if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        });
        ctx.stroke();
        ctx.restore();
        s.vals.forEach((v, i) => {
          _drawGlossySphere(ctx, toX(res[i].paramVal), toY(v), 4.4, s.sphere);
        });
      });

      // Legend box (top-left inside panel — open whitespace above negative-field branch!)
      const legW = 156, legH = seriesList.length * 19 + 10;
      const lx = x0 + 10, ly = padT + 10;
      ctx.fillStyle = "rgba(255,255,255,0.94)";
      ctx.fillRect(lx, ly, legW, legH);
      ctx.strokeStyle = "#cbd5e1"; ctx.lineWidth = 1;
      ctx.strokeRect(lx, ly, legW, legH);
      seriesList.forEach((s, si) => {
        const cy = ly + 14 + si * 19;
        ctx.strokeStyle = s.hex; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(lx + 8, cy); ctx.lineTo(lx + 24, cy); ctx.stroke();
        _drawGlossySphere(ctx, lx + 16, cy, 3.6, s.sphere);
        if (Array.isArray(s.richLabel)) {
          _drawRichText(ctx, s.richLabel, lx + 30, cy, "left", 11.5, ff, "#0f172a");
        } else {
          ctx.fillStyle = "#0f172a"; ctx.font = `bold 11.5px "${ff}", sans-serif`; ctx.textAlign = "left"; ctx.textBaseline = "middle";
          ctx.fillText(s.label, lx + 30, cy);
        }
      });

      // Border & ticks
      ctx.strokeStyle = "#0f172a"; ctx.lineWidth = 1.6;
      ctx.strokeRect(x0, padT, pw, ph);

      ctx.fillStyle = "#0f172a"; ctx.font = `bold 12px "${ff}", serif`;
      ctx.textAlign = "right"; ctx.textBaseline = "middle";
      _niceTicks(yMin, yMax, 5).forEach(yv => {
        const py = toY(yv);
        if (py < padT + 4 || py > padT + ph - 4) return;
        ctx.beginPath(); ctx.moveTo(x0, py); ctx.lineTo(x0 + 5, py); ctx.stroke();
        ctx.fillText(String(Math.round(yv * 10) / 10), x0 - 6, py);
      });

      ctx.save();
      ctx.translate(x0 - 48, padT + ph * 0.5);
      ctx.rotate(-Math.PI / 2);
      ctx.textAlign = "center";
      ctx.font = `bold 13.5px "${ff}", serif`;
      ctx.fillText(yLabel, 0, 0);
      ctx.restore();

      ctx.textAlign = "center"; ctx.textBaseline = "top";
      ctx.font = `bold 12px "${ff}", serif`;
      _niceTicks(xMin, xMax, 5).forEach(xv => {
        const px = toX(xv);
        if (px < x0 + 6 || px > x0 + pw - 6) return;
        ctx.beginPath(); ctx.moveTo(px, padT + ph); ctx.lineTo(px, padT + ph - 5); ctx.stroke();
        ctx.fillText(Math.abs(xv) < 1e-6 ? "0" : String(xv), px, padT + ph + 7);
      });
      ctx.font = `bold 13.5px "${ff}", serif`;
      const xTitle = SV_STATE.paramUnit ? `${SV_STATE.paramName} (${SV_STATE.paramUnit})` : SV_STATE.paramName;
      ctx.fillText(xTitle, x0 + pw * 0.5, padT + ph + 28);
    };

    const v1 = SV_STATE.valley1Label, v2 = SV_STATE.valley2Label;
    drawMultiSeriesPanel(0, padL, [
      { t: "(a) Spin Splitting Magnitude |Δ" }, { t: "E", it: true }, { t: "spin", sub: true }, { t: "|" }
    ], "Spin Splitting (meV)", [
      { label: `VBM @ ${v1}`, vals: res.map(r => r.absSpinVK), hex: "#ef233c", sphere: "red" },
      { label: `VBM @ ${v2}`, vals: res.map(r => r.absSpinVKp), hex: "#0ea5e9", sphere: "blue", dashed: true },
      { label: `CBM @ ${v1}`, vals: res.map(r => r.absSpinCK), hex: "#7c3aed", sphere: "purple" },
      { label: `CBM @ ${v2}`, vals: res.map(r => r.absSpinCKp), hex: "#059669", sphere: "green", dashed: true }
    ]);

    drawMultiSeriesPanel(1, padL + pw + gapX, [
      { t: "(b) Valley Splitting Δ" }, { t: "E", it: true }, { t: "v", sub: true }, { t: ` = E(${v1}) − E(${v2})` }
    ], "Valley Splitting (meV)", [
      { richLabel: [{ t: "VBM Valley Δ" }, { t: "E", it: true }, { t: "V", sub: true }], vals: res.map(r => r.dValleyV), hex: "#ef233c", sphere: "red" },
      { richLabel: [{ t: "CBM Valley Δ" }, { t: "E", it: true }, { t: "C", sub: true }], vals: res.map(r => r.dValleyC), hex: "#0ea5e9", sphere: "blue" },
      { richLabel: [{ t: "Optical Δ" }, { t: "E", it: true }, { t: "opt", sub: true }], vals: res.map(r => r.dValleyOpt), hex: "#7c3aed", sphere: "purple", dashed: true }
    ]);
  }

  // --------------------------------------------------------------------------
  // VIEW 4: Spin/Valley Polarization (%) vs Parameter + 2D Brillouin Zone Map
  // --------------------------------------------------------------------------
  function _renderPolarizationView(ctx, W, H) {
    const res = SV_STATE.results;
    if (!res.length) return;
    const ff = SV_STATE.fmt.fontFamily;
    const padL = 72, padR = 26, padT = 40, padB = 58, gapX = 36;
    const bzW = 300;
    const pw = Math.max(240, W - padL - padR - bzW - gapX);
    const ph = Math.max(220, H - padT - padB);

    const xs = res.map(r => r.paramVal);
    let xMin = Math.min(...xs), xMax = Math.max(...xs);
    if (xMax === xMin) { xMin -= 1; xMax += 1; }
    const xPad = (xMax - xMin) * 0.06;
    xMin -= xPad; xMax += xPad;

    const toX = (xv) => padL + ((xv - xMin) / (xMax - xMin)) * pw;
    const toY = (pv) => padT + ((110 - pv) / 220) * ph;

    SV_STATE.plotBoxes = [{ type: "polarization", x: padL, y: padT, w: pw, h: ph, xMin, xMax }];

    ctx.fillStyle = "#0f172a";
    ctx.font = `bold 14px "${ff}", Georgia, serif`;
    ctx.textAlign = "left"; ctx.textBaseline = "bottom";
    ctx.fillText(`(a) Valley & Spin Polarization (%) at T = ${SV_STATE.temperatureK} K`, padL, padT - 10);

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(padL, padT, pw, ph);

    // Zero line
    ctx.save();
    ctx.strokeStyle = "#94a3b8"; ctx.lineWidth = 1; ctx.setLineDash([4, 3]);
    ctx.beginPath(); ctx.moveTo(padL, toY(0)); ctx.lineTo(padL + pw, toY(0)); ctx.stroke();
    ctx.restore();

    const series = [
      { richLabel: [{ t: "VBM Valley Pol. " }, { t: "P", it: true }, { t: "v", sub: true }, { t: "V", sup: true }], vals: res.map(r => r.pValleyV), hex: "#ef233c", sphere: "red" },
      { richLabel: [{ t: "CBM Valley Pol. " }, { t: "P", it: true }, { t: "v", sub: true }, { t: "C", sup: true }], vals: res.map(r => r.pValleyC), hex: "#0ea5e9", sphere: "blue" },
      { richLabel: [{ t: "Net Spin Asym. " }, { t: "P", it: true }, { t: "s", sub: true }], vals: res.map(r => r.pSpinNetAsym), hex: "#7c3aed", sphere: "purple", dashed: true }
    ];

    series.forEach(s => {
      ctx.save();
      ctx.strokeStyle = s.hex; ctx.lineWidth = 2;
      if (s.dashed) ctx.setLineDash([5, 3]);
      ctx.beginPath();
      s.vals.forEach((v, i) => {
        const px = toX(res[i].paramVal), py = toY(v);
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      });
      ctx.stroke();
      ctx.restore();
      s.vals.forEach((v, i) => _drawGlossySphere(ctx, toX(res[i].paramVal), toY(v), 4.4, s.sphere));
    });

    // Legend
    const legW = 172, legH = series.length * 20 + 10;
    const lx = padL + 10, ly = padT + 10;
    ctx.fillStyle = "rgba(255,255,255,0.94)";
    ctx.fillRect(lx, ly, legW, legH);
    ctx.strokeStyle = "#cbd5e1"; ctx.lineWidth = 1;
    ctx.strokeRect(lx, ly, legW, legH);
    series.forEach((s, si) => {
      const cy = ly + 15 + si * 20;
      ctx.strokeStyle = s.hex; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(lx + 8, cy); ctx.lineTo(lx + 24, cy); ctx.stroke();
      _drawGlossySphere(ctx, lx + 16, cy, 3.6, s.sphere);
      _drawRichText(ctx, s.richLabel, lx + 30, cy, "left", 11.5, ff, "#0f172a");
    });

    ctx.strokeStyle = "#0f172a"; ctx.lineWidth = 1.6;
    ctx.strokeRect(padL, padT, pw, ph);

    ctx.fillStyle = "#0f172a"; ctx.font = `bold 12px "${ff}", serif`;
    ctx.textAlign = "right"; ctx.textBaseline = "middle";
    [-100, -50, 0, 50, 100].forEach(pv => {
      const py = toY(pv);
      ctx.beginPath(); ctx.moveTo(padL, py); ctx.lineTo(padL + 5, py); ctx.stroke();
      ctx.fillText(`${pv}%`, padL - 6, py);
    });
    ctx.save();
    ctx.translate(20, padT + ph * 0.5);
    ctx.rotate(-Math.PI / 2);
    ctx.textAlign = "center";
    ctx.font = `bold 13.5px "${ff}", serif`;
    ctx.fillText("Polarization (%)", 0, 0);
    ctx.restore();

    ctx.textAlign = "center"; ctx.textBaseline = "top";
    ctx.font = `bold 12px "${ff}", serif`;
    _niceTicks(xMin, xMax, 5).forEach(xv => {
      const px = toX(xv);
      if (px < padL + 6 || px > padL + pw - 6) return;
      ctx.beginPath(); ctx.moveTo(px, padT + ph); ctx.lineTo(px, padT + ph - 5); ctx.stroke();
      ctx.fillText(Math.abs(xv) < 1e-6 ? "0" : String(xv), px, padT + ph + 7);
    });
    ctx.font = `bold 13.5px "${ff}", serif`;
    const xTitle = SV_STATE.paramUnit ? `${SV_STATE.paramName} (${SV_STATE.paramUnit})` : SV_STATE.paramName;
    ctx.fillText(xTitle, padL + pw * 0.5, padT + ph + 28);

    // Panel (b): 2D Brillouin Zone Valley Schematic!
    const bx0 = padL + pw + gapX;
    const act = res[SV_STATE.activeCaseIdx] || res[0];
    const preset = BZ_PRESETS[SV_STATE.bzPreset] || BZ_PRESETS.hex_mk_g_kp_m;

    ctx.fillStyle = "#0f172a";
    ctx.font = `bold 14px "${ff}", Georgia, serif`;
    ctx.textAlign = "left"; ctx.textBaseline = "bottom";
    ctx.fillText(`(b) ${preset.bzType.toUpperCase()} Brillouin Zone`, bx0, padT - 10);

    ctx.fillStyle = "#f8fafc";
    ctx.fillRect(bx0, padT, bzW, ph);
    ctx.strokeStyle = "#cbd5e1"; ctx.lineWidth = 1.4;
    ctx.strokeRect(bx0, padT, bzW, ph);

    const cx = bx0 + bzW * 0.5;
    const cy = padT + (ph - 98) * 0.48;
    const R = Math.min(bzW * 0.30, (ph - 110) * 0.36);

    if (preset.bzType === "hexagonal") {
      // Draw regular hexagon BZ
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const ang = (Math.PI / 3) * i;
        const vx = cx + R * Math.cos(ang), vy = cy + R * Math.sin(ang);
        if (i === 0) ctx.moveTo(vx, vy); else ctx.lineTo(vx, vy);
      }
      ctx.closePath();
      ctx.fillStyle = "rgba(14, 165, 233, 0.08)";
      ctx.fill();
      ctx.strokeStyle = "#0f172a"; ctx.lineWidth = 2;
      ctx.stroke();

      // Path M -> K -> Γ -> K' -> M
      const kPt = [cx + R, cy];
      const kpPt = [cx - R, cy];
      const mPt = [cx + R * Math.cos(Math.PI / 6) * Math.cos(Math.PI / 6), cy - R * Math.cos(Math.PI / 6) * Math.sin(Math.PI / 6)];
      ctx.strokeStyle = "#b45309"; ctx.lineWidth = 2; ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(mPt[0], mPt[1]); ctx.lineTo(kPt[0], kPt[1]); ctx.lineTo(cx, cy); ctx.lineTo(kpPt[0], kpPt[1]);
      ctx.stroke();
      ctx.setLineDash([]);

      // Alternating K (red) and K' (blue) corners
      for (let i = 0; i < 6; i++) {
        const ang = (Math.PI / 3) * i;
        const vx = cx + R * Math.cos(ang), vy = cy + R * Math.sin(ang);
        const isK = i % 2 === 0;
        _drawGlossySphere(ctx, vx, vy, 7, isK ? "red" : "blue");
        ctx.fillStyle = isK ? "#991b1b" : "#075985";
        ctx.font = `bold 12px "${ff}", serif`;
        ctx.textAlign = "center"; ctx.textBaseline = "middle";
        const lx = cx + (R + 18) * Math.cos(ang), ly = cy + (R + 18) * Math.sin(ang);
        ctx.fillText(isK ? "K" : "K'", lx, ly);
      }
      _drawGlossySphere(ctx, cx, cy, 5, "purple");
      ctx.fillStyle = "#0f172a"; ctx.font = `bold 12px "${ff}", serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText("Γ", cx, cy + 16);
      // Label M midpoint on top-right edge
      _drawGlossySphere(ctx, mPt[0], mPt[1], 4.5, "green");
      ctx.fillStyle = "#b45309";
      ctx.fillText("M", mPt[0] + 15, mPt[1] - 8);
    } else {
      // Square / Rectangular / Cubic slice BZ
      const rw = R * 1.65, rh = preset.bzType === "rectangular" ? R * 1.15 : R * 1.65;
      ctx.fillStyle = "rgba(124, 58, 237, 0.08)";
      ctx.fillRect(cx - rw / 2, cy - rh / 2, rw, rh);
      ctx.strokeStyle = "#0f172a"; ctx.lineWidth = 2;
      ctx.strokeRect(cx - rw / 2, cy - rh / 2, rw, rh);
      _drawGlossySphere(ctx, cx, cy, 5.5, "purple");
      _drawGlossySphere(ctx, cx + rw / 2, cy, 7, "red");
      _drawGlossySphere(ctx, cx, cy - rh / 2, 7, "blue");
      ctx.fillStyle = "#0f172a"; ctx.font = `bold 12px "${ff}", serif`; ctx.textAlign = "center";
      ctx.fillText("Γ", cx, cy + 15);
      ctx.fillStyle = "#991b1b"; ctx.fillText(SV_STATE.valley1Label, cx + rw / 2 + 14, cy);
      ctx.fillStyle = "#075985"; ctx.fillText(SV_STATE.valley2Label, cx, cy - rh / 2 - 14);
    }

    // Active Case Callout Card inside bottom of BZ panel (real subscripts, zero-cleaned)
    if (act) {
      const _z0 = (v) => (Math.abs(v) < 0.05 ? 0 : v);
      const boxY = padT + ph - 94;
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(bx0 + 12, boxY, bzW - 24, 82);
      ctx.strokeStyle = "#e2e8f0"; ctx.lineWidth = 1;
      ctx.strokeRect(bx0 + 12, boxY, bzW - 24, 82);
      ctx.fillStyle = "#0f172a"; ctx.font = "bold 11.5px Inter, sans-serif"; ctx.textAlign = "left"; ctx.textBaseline = "top";
      ctx.fillText(`Active: ${SV_STATE.paramName} = ${act.paramVal} ${SV_STATE.paramUnit}`, bx0 + 20, boxY + 8);
      _drawRichText(ctx, [
        { t: "ΔE" }, { t: "spin", sub: true },
        { t: `(${SV_STATE.valley1Label} / ${SV_STATE.valley2Label}): ${_z0(act.absSpinVK).toFixed(1)} / ${_z0(act.absSpinVKp).toFixed(1)} meV` }
      ], bx0 + 20, boxY + 32, "left", 11, "Inter", "#991b1b");
      _drawRichText(ctx, [
        { t: "ΔE" }, { t: "valley", sub: true },
        { t: ` (VBM / CBM): ${_z0(act.dValleyV).toFixed(1)} / ${_z0(act.dValleyC).toFixed(1)} meV` }
      ], bx0 + 20, boxY + 50, "left", 11, "Inter", "#0369a1");
      ctx.fillStyle = "#6d28d9"; ctx.font = "bold 11px Inter, sans-serif"; ctx.textAlign = "left"; ctx.textBaseline = "top";
      ctx.fillText(`Regime: ${act.regime}`, bx0 + 20, boxY + 63);
    }
  }

  // --------------------------------------------------------------------------
  // Master Canvas Render, KPIs, and Quantitative Table
  // --------------------------------------------------------------------------
  function renderSpinValleyCanvas(targetCanvas = null, scaleOverride = null) {
    const canvas = targetCanvas || document.getElementById("sv-main-canvas");
    if (!canvas) return;
    const baseW = 970;
    const baseH = SV_STATE.activeView === "dual_edge" ? 545 : 470;
    const zoom = scaleOverride ? 1.0 : SV_STATE.zoom;
    const dpr = scaleOverride || Math.min(2, window.devicePixelRatio || 1);

    const cssW = Math.round(baseW * zoom);
    const cssH = Math.round(baseH * zoom);
    if (!scaleOverride && zoom <= 1.001) {
      canvas.style.width = `${Math.round(zoom * 100)}%`;
      canvas.style.maxWidth = `${cssW}px`;
      canvas.style.height = "auto";
    } else {
      canvas.style.width = `${cssW}px`;
      canvas.style.maxWidth = "none";
      canvas.style.height = `${cssH}px`;
    }
    canvas.dataset.baseW = String(baseW);
    canvas.dataset.baseH = String(baseH);
    canvas.width = Math.round(baseW * dpr);
    canvas.height = Math.round(baseH * dpr);

    const ctx = canvas.getContext("2d");
    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, baseW, baseH);

    if (!SV_STATE.cases.length || !SV_STATE.results.length) {
      ctx.fillStyle = "#64748b";
      ctx.font = "600 15px Inter, -apple-system, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("Upload band files (.bands / EIGENVAL / Origin .opju / .csv / folder) or click '✨ Load Demo (Janus MoSSe)'", baseW / 2, baseH / 2 - 12);
      ctx.font = "12.5px Inter, -apple-system, sans-serif";
      ctx.fillStyle = "#94a3b8";
      ctx.fillText("Measures Spin Splitting ΔE_spin, Valley Splitting ΔE_valley, Spin/Valley Polarization at VBM & CBM across K, K' (-K)", baseW / 2, baseH / 2 + 16);
      ctx.restore();
      return;
    }

    if (SV_STATE.activeView === "band") _renderBandView(ctx, baseW, baseH);
    else if (SV_STATE.activeView === "dual_edge") _renderDualEdgeView(ctx, baseW, baseH);
    else if (SV_STATE.activeView === "splitting") _renderSplittingView(ctx, baseW, baseH);
    else _renderPolarizationView(ctx, baseW, baseH);

    ctx.restore();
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
      <div class="sv-kpi-card" style="border-left:4px solid #dc2626;">
        <div class="sv-kpi-lbl">VBM Spin Splitting (${_esc(v1)} / ${_esc(v2)})</div>
        <div class="sv-kpi-val">${r.absSpinVK.toFixed(1)} <span style="font-size:13px; color:#64748b;">/ ${r.absSpinVKp.toFixed(1)} meV</span></div>
        <div class="sv-kpi-sub">Signed: ${_z0(r.dSpinVK) > 0 ? "+" : ""}${_z0(r.dSpinVK).toFixed(1)} / ${_z0(r.dSpinVKp) > 0 ? "+" : ""}${_z0(r.dSpinVKp).toFixed(1)} meV</div>
      </div>
      <div class="sv-kpi-card" style="border-left:4px solid #0284c7;">
        <div class="sv-kpi-lbl">CBM Spin Splitting (${_esc(v1)} / ${_esc(v2)})</div>
        <div class="sv-kpi-val">${r.absSpinCK.toFixed(1)} <span style="font-size:13px; color:#64748b;">/ ${r.absSpinCKp.toFixed(1)} meV</span></div>
        <div class="sv-kpi-sub">Direct Gap: ${r.gapK.toFixed(3)} / ${r.gapKp.toFixed(3)} eV</div>
      </div>
      <div class="sv-kpi-card" style="border-left:4px solid #7c3aed;">
        <div class="sv-kpi-lbl">Valley Splitting ΔE<sub>v</sub> (${_esc(v1)} − ${_esc(v2)})</div>
        <div class="sv-kpi-val">${dVV > 0 ? "+" : ""}${dVV.toFixed(1)} <span style="font-size:13px; color:#64748b;">meV (VBM)</span></div>
        <div class="sv-kpi-sub">CBM: ${dVC > 0 ? "+" : ""}${dVC.toFixed(1)} meV · Sweep Peak: ${maxValSplit.toFixed(1)} meV</div>
      </div>
      <div class="sv-kpi-card" style="border-left:4px solid #059669;">
        <div class="sv-kpi-lbl">Valley &amp; Spin Polarization (${SV_STATE.temperatureK} K)</div>
        <div class="sv-kpi-val">${pVV > 0 ? "+" : ""}${pVV.toFixed(1)}% <span style="font-size:12px; color:#64748b;">P<sub>v</sub></span></div>
        <div class="sv-kpi-sub">${_esc(r.regime)} · P<sub>s,net</sub>: ${pSN.toFixed(1)}%</div>
      </div>
    `;
  }

  function highlightSpinValleyTableRow() {
    document.querySelectorAll("#sv-results-tbody tr").forEach((tr, i) => {
      tr.classList.toggle("sv-row-active", i === SV_STATE.activeCaseIdx);
    });
  }

  function renderSpinValleyTable() {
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
      tbody.innerHTML = `<tr><td colspan="10" style="text-align:center; padding:18px; color:#64748b;">No band structures loaded yet. Upload files, a calculation folder, an Origin table, or click <strong>✨ Load Demo</strong>.</td></tr>`;
      return;
    }
    tbody.innerHTML = SV_STATE.results.map((r, i) => `
      <tr class="${i === SV_STATE.activeCaseIdx ? "sv-row-active" : ""}" onclick="setSpinValleyActiveCase(${i})" style="cursor:pointer;">
        <td>
          <input type="number" step="any" class="sv-inline-param" value="${r.paramVal}"
            onclick="event.stopPropagation()" onchange="updateSpinValleyCaseParam(${i}, this.value)" />
        </td>
        <td style="font-family:monospace;">${r.v1Up.toFixed(3)} / ${r.v1Dn.toFixed(3)}</td>
        <td style="font-family:monospace;">${r.v2Up.toFixed(3)} / ${r.v2Dn.toFixed(3)}</td>
        <td style="font-weight:700; color:#b91c1c;">${r.absSpinVK.toFixed(1)} / ${r.absSpinVKp.toFixed(1)} meV</td>
        <td style="font-weight:700; color:#0369a1;">${r.absSpinCK.toFixed(1)} / ${r.absSpinCKp.toFixed(1)} meV</td>
        <td style="font-weight:700; color:#6d28d9;">${r.dValleyV >= 0 ? "+" : ""}${r.dValleyV.toFixed(1)} meV</td>
        <td>${r.dValleyC >= 0 ? "+" : ""}${r.dValleyC.toFixed(1)} meV</td>
        <td style="font-weight:700; color:#047857;">${r.pValleyV >= 0 ? "+" : ""}${r.pValleyV.toFixed(1)}%</td>
        <td><span class="sv-regime-pill">${_esc(r.regime)}</span></td>
        <td style="text-align:center;">
          <button type="button" class="pd-side-mini-btn pd-side-mini-danger" onclick="event.stopPropagation(); removeSpinValleyCase(${i})" title="Remove case">✕</button>
        </td>
      </tr>
    `).join("");
  }

  function renderSpinValleyAll() {
    const caseBar = document.getElementById("sv-case-scrub-bar");
    if (caseBar) caseBar.style.display = SV_STATE.cases.length ? "flex" : "none";
    renderSpinValleyKpis();
    renderSpinValleyCanvas();
    renderSpinValleyTable();
  }
  window.renderSpinValleyAll = renderSpinValleyAll;

  // --------------------------------------------------------------------------
  // Exports: HD PNG, Copy HD Image, CSV, TSV, Excel (.xlsx)
  // --------------------------------------------------------------------------
  function _buildExportRows() {
    const v1 = SV_STATE.valley1Label, v2 = SV_STATE.valley2Label;
    const headers = [
      `${SV_STATE.paramName} (${SV_STATE.paramUnit})`,
      "Source",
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
      r.v1Up.toFixed(6), r.v1Dn.toFixed(6), r.c1Up.toFixed(6), r.c1Dn.toFixed(6),
      r.v2Up.toFixed(6), r.v2Dn.toFixed(6), r.c2Up.toFixed(6), r.c2Dn.toFixed(6),
      r.dSpinVK.toFixed(3), r.dSpinVKp.toFixed(3),
      r.dSpinCK.toFixed(3), r.dSpinCKp.toFixed(3),
      r.dValleyV.toFixed(3), r.dValleyC.toFixed(3), r.dValleyOpt.toFixed(3),
      r.pValleyV.toFixed(2), r.pValleyC.toFixed(2),
      r.pSpinNetAsym.toFixed(2), r.gapK.toFixed(5), r.gapKp.toFixed(5), r.regime
    ]);
    return { headers, rows };
  }

  window.exportSpinValleyPNG = function () {
    if (!SV_STATE.results.length) { _notify("Load band data first.", "warn"); return; }
    const off = document.createElement("canvas");
    renderSpinValleyCanvas(off, 3.0); // 3x Hi-DPI (~300+ DPI)
    const a = document.createElement("a");
    a.href = off.toDataURL("image/png");
    a.download = `SpinValley_${SV_STATE.activeView}_${Date.now()}.png`;
    a.click();
    _notify("📷 Exported High-DPI PNG figure!", "success");
  };

  window.copySpinValleyHD = async function () {
    if (!SV_STATE.results.length) { _notify("Load band data first.", "warn"); return; }
    try {
      const off = document.createElement("canvas");
      renderSpinValleyCanvas(off, 3.0);
      const blob = await new Promise(res => off.toBlob(res, "image/png"));
      if (navigator.clipboard && window.ClipboardItem) {
        await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
        _notify("📋 Copied High-DPI figure to clipboard (paste into Word / Origin / PowerPoint)!", "success");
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

  // Expose parsers for automated verification
  window._svParsers = { parseCastepBands, parseVaspEigenval, parseTabularOriginOrText, parseOriginProjectFile };

  // --------------------------------------------------------------------------
  // Initialization (Drag & Drop + Hover Crosshair Readout)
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
          if (files.length) await loadSpinValleyFiles(files, false);
        });
      }
    }
    if (!SV_STATE.hoverBound) {
      const canvas = document.getElementById("sv-main-canvas");
      const readout = document.getElementById("sv-plot-readout");
      if (canvas) {
        SV_STATE.hoverBound = true;
        canvas.addEventListener("mousemove", (ev) => {
          if (!SV_STATE.results.length || !readout) return;
          const rect = canvas.getBoundingClientRect();
          const baseW = Number(canvas.dataset.baseW) || 1040;
          const baseH = Number(canvas.dataset.baseH) || 480;
          const mx = (ev.clientX - rect.left) * (baseW / (rect.width || baseW));
          const my = (ev.clientY - rect.top) * (baseH / (rect.height || baseH));
          for (const b of SV_STATE.plotBoxes) {
            if (mx >= b.x && mx <= b.x + b.w && my >= b.y && my <= b.y + b.h) {
              if (b.type === "band") {
                const kn = (mx - b.x) / b.w;
                const evVal = b.eMax - ((my - b.y) / b.h) * (b.eMax - b.eMin);
                readout.innerHTML = `Cursor: <strong>k_norm = ${kn.toFixed(4)}</strong> · <strong>E − E<sub>F</sub> = ${evVal.toFixed(3)} eV</strong> (click Valley K/K' controls in sidebar to fine-tune positions)`;
                return;
              }
              const xVal = b.xMin + ((mx - b.x) / b.w) * (b.xMax - b.xMin);
              // Snap to nearest parameter case
              let bestR = SV_STATE.results[0], bestD = Infinity;
              SV_STATE.results.forEach(r => {
                const d = Math.abs(r.paramVal - xVal);
                if (d < bestD) { bestD = d; bestR = r; }
              });
              if (bestR) {
                const v1 = SV_STATE.valley1Label, v2 = SV_STATE.valley2Label;
                readout.innerHTML = `<strong>${_esc(SV_STATE.paramName)} = ${bestR.paramVal} ${_esc(SV_STATE.paramUnit)}</strong> &nbsp;|&nbsp; VBM ΔE<sub>spin</sub>(${_esc(v1)}/${_esc(v2)}): <strong>${bestR.absSpinVK.toFixed(1)} / ${bestR.absSpinVKp.toFixed(1)} meV</strong> &nbsp;|&nbsp; Valley ΔE<sub>v</sub>: <strong>${bestR.dValleyV >= 0 ? "+" : ""}${bestR.dValleyV.toFixed(1)} meV</strong> &nbsp;|&nbsp; P<sub>v</sub>: <strong>${bestR.pValleyV.toFixed(1)}%</strong> (${_esc(bestR.regime)})`;
                return;
              }
            }
          }
        });
      }
    }
    if (!SV_STATE.initialized) {
      SV_STATE.initialized = true;
      _syncControlsFromState();
      renderSpinValleyAll();
    }
  };
})();
