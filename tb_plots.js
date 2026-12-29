// ============================================================================
// Tight-Binding Suite — Publication-Grade Interactive Canvas & SVG Plot Engine
// Module: tb_plots.js (v403, Phase 1)
//
// Renderers:
//  1. renderLattice3D  — Interactive 3D Real-Space Lattice + Hopping Bonds +
//                        Unit Cell + Toggleable Reciprocal 1st Brillouin Zone
//  2. renderBandPlot   — Band Structure (Standard / Orbital Fat / Sublattice /
//                        Spin <Sx,Sy,Sz> diverging colormap) + Band+DOS Split +
//                        VBM/CBM Gap Arrow + Clickable Effective Mass Parabola
//  3. render2DSurface  — 2D BZ Heatmap + Wigner-Seitz 1st BZ Polygon + Marching
//                        Squares Fermi Contours + Spin-Texture Quiver + 3D Mesh
//  4. renderDosPlot    — Total DOS + Orbital PDOS + E_F + van Hove Peaks
//  5. Full Export Engine: Copy Full HD PNG, Export 300/600 DPI PNG, True Vector
//                        SVG (Band & DOS), and Origin-ready CSV/DAT
// ============================================================================

(function (global) {
  "use strict";

  const ORB_PALETTE = [
    "#c2410c", "#0f766e", "#1d4ed8", "#7c3aed", "#b45309",
    "#0e7490", "#be123c", "#4d7c0f", "#4338ca", "#0369a1"
  ];

  const CPK_COLORS = {
    H: "#e2e8f0", B: "#f472b6", C: "#475569", N: "#2563eb", O: "#dc2626",
    F: "#16a34a", Si: "#d97706", P: "#ea580c", S: "#eab308", Se: "#f97316",
    Te: "#a16207", Cu: "#b45309", Mo: "#0f766e", W: "#0284c7", Ga: "#9333ea",
    As: "#6366f1", Fe: "#c2410c", Co: "#1d4ed8", Ni: "#15803d", X: "#64748b"
  };

  const DEFAULT_FORMAT = {
    fontFamily: "'Inter', 'Segoe UI', system-ui, sans-serif",
    fontSize: 12,
    titleSize: 13,
    lineWidth: 2.1,
    axisWidth: 1.2,
    showGrid: true,
    showLegend: true,
    showFermi: true,
    showGapBadge: true,
    bgColor: "#ffffff",
    bandColor: "#0f766e",
    efColor: "#c2410c",
    colormap: "viridis"
  };

  // ---- Colormaps (0..1 -> [r,g,b]) ----
  const CMAP_STOPS = {
    viridis: [
      [0.00, 68, 1, 84], [0.25, 59, 82, 139], [0.50, 33, 145, 140],
      [0.75, 94, 201, 98], [1.00, 253, 231, 37]
    ],
    plasma: [
      [0.00, 13, 8, 135], [0.25, 126, 3, 168], [0.50, 204, 71, 120],
      [0.75, 248, 149, 64], [1.00, 240, 249, 33]
    ],
    inferno: [
      [0.00, 0, 0, 4], [0.25, 87, 16, 110], [0.50, 188, 55, 84],
      [0.75, 249, 142, 9], [1.00, 252, 255, 164]
    ],
    coolwarm: [
      [0.00, 37, 99, 235], [0.25, 147, 197, 253], [0.50, 241, 245, 249],
      [0.75, 252, 165, 165], [1.00, 194, 41, 12]
    ],
    amber: [
      [0.00, 30, 41, 59], [0.33, 15, 118, 110], [0.66, 217, 119, 6], [1.00, 254, 243, 199]
    ]
  };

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
    // Diverging Red (+1) — Neutral Slate (0) — Blue (-1)
    const s = Math.max(-1, Math.min(1, Number(sVal) || 0));
    if (s >= 0) {
      const r = Math.round(148 + s * (205 - 148));
      const g = Math.round(163 + s * (42 - 163));
      const b = Math.round(184 + s * (28 - 184));
      return `rgb(${r},${g},${b})`;
    } else {
      const u = -s;
      const r = Math.round(148 + u * (29 - 148));
      const g = Math.round(163 + u * (78 - 163));
      const b = Math.round(184 + u * (216 - 184));
      return `rgb(${r},${g},${b})`;
    }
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

  function fmtNum(v, dec = 2) {
    if (!Number.isFinite(v)) return "—";
    if (Math.abs(v) < 1e-10) return (0).toFixed(dec);
    return Number(v).toFixed(dec);
  }

  function prepareCanvas(canvas, cssW, cssH, scaleOverride) {
    const dpr = scaleOverride || Math.max(2, Math.min(3, window.devicePixelRatio || 2));
    const w = Math.max(120, Math.round(cssW || canvas.clientWidth || 640));
    const h = Math.max(120, Math.round(cssH || canvas.clientHeight || 400));
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    return { ctx, w, h, dpr };
  }

  // ---- 3D Rotation Helpers ----
  function rot3D(pt, yaw, pitch) {
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    const cp = Math.cos(pitch), sp = Math.sin(pitch);
    const x1 = pt[0] * cy - pt[1] * sy;
    const y1 = pt[0] * sy + pt[1] * cy;
    const z1 = pt[2];
    const y2 = y1 * cp - z1 * sp;
    const z2 = y1 * sp + z1 * cp;
    return [x1, y2, z2];
  }

  // ==========================================================================
  // 1. 3D Real-Space Lattice & Hopping Bonds + 1st Brillouin Zone Viewer
  // ==========================================================================
  function renderLattice3D(canvas, compiled, viewState, opts = {}) {
    if (!canvas || !compiled) return;
    const fmt = Object.assign({}, DEFAULT_FORMAT, opts.format || {});
    const { ctx, w, h } = prepareCanvas(canvas, opts.w, opts.h, opts.scaleOverride);
    const mode = viewState.mode || "real"; // "real" | "bz"
    const yaw = viewState.yaw ?? 0.52;
    const pitch = viewState.pitch ?? 0.68;
    const zoom = viewState.zoom ?? 1.0;

    // Background
    ctx.fillStyle = fmt.bgColor;
    ctx.fillRect(0, 0, w, h);

    if (mode === "bz") {
      renderBrillouinZone3D(ctx, w, h, compiled, viewState, opts, fmt);
      return;
    }

    const P = global.TB_PHYSICS;
    const A = compiled.A;
    const dim = compiled.dim;
    const nx = dim >= 1 ? (dim === 3 ? 2 : 3) : 1;
    const ny = dim >= 2 ? (dim === 3 ? 2 : 3) : 1;
    const nz = dim === 3 ? 2 : 1;

    // Generate supercell atoms for crystal context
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
            const item = { pos, species: s.species, label: s.label, sub: s.sublattice, inHome, si, cell: [ix, iy, iz] };
            atoms.push(item);
            atomLookup.set(`${ix}_${iy}_${iz}_${si}`, item);
          });
        }
      }
    }

    // Center coordinates
    let cx = 0, cy = 0, cz = 0;
    atoms.forEach(a => { cx += a.pos[0]; cy += a.pos[1]; cz += a.pos[2]; });
    if (atoms.length) { cx /= atoms.length; cy /= atoms.length; cz /= atoms.length; }

    let maxR = 1.5;
    atoms.forEach(a => {
      const r = Math.hypot(a.pos[0] - cx, a.pos[1] - cy, a.pos[2] - cz);
      if (r > maxR) maxR = r;
    });
    const baseScale = (Math.min(w, h) * 0.36 / maxR) * zoom;
    const proj = (pt) => {
      const r = rot3D([pt[0] - cx, pt[1] - cy, pt[2] - cz], yaw, pitch);
      return { x: w * 0.5 + r[0] * baseScale, y: h * 0.52 - r[2] * baseScale, depth: r[1] };
    };

    // Draw unit cell wireframe (home cell)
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
    ctx.strokeStyle = "rgba(180, 83, 9, 0.45)";
    ctx.lineWidth = 1.3;
    ctx.setLineDash([4, 3]);
    edges.forEach(([u, v]) => {
      ctx.beginPath();
      ctx.moveTo(cellCorners[u].x, cellCorners[u].y);
      ctx.lineTo(cellCorners[v].x, cellCorners[v].y);
      ctx.stroke();
    });
    ctx.restore();

    // Collect unique hopping bonds from compiled terms (color by shell length!)
    const bondMap = new Map();
    const distSet = [];
    for (let i = 0; i < compiled.M; i++) {
      const a = compiled.tA[i], b = compiled.tB[i];
      if (a >= compiled.nOrb || b >= compiled.nOrb) continue;
      const dx = compiled.tDx[i], dy = compiled.tDy[i], dz = compiled.tDz[i];
      const d = Math.hypot(dx, dy, dz);
      if (d < 1e-4) continue;
      const mag = Math.hypot(compiled.tRe[i], compiled.tIm[i]);
      if (mag < 1e-6) continue;
      const siA = compiled.orbitals[a].siteIdx;
      const siB = compiled.orbitals[b].siteIdx;
      const key = `${siA}_${siB}_${dx.toFixed(3)}_${dy.toFixed(3)}_${dz.toFixed(3)}`;
      if (!bondMap.has(key) || mag > bondMap.get(key).mag) {
        bondMap.set(key, { siA, siB, dx, dy, dz, d, mag, hasIm: Math.abs(compiled.tIm[i]) > 1e-5 });
      }
      if (!distSet.some(x => Math.abs(x - d) < 0.08)) distSet.push(d);
    }
    distSet.sort((u, v) => u - v);

    // Build painter's list of bonds & atoms
    const drawList = [];
    const shellColors = ["#0f766e", "#c2410c", "#6366f1", "#a16207"];
    const bonds = Array.from(bondMap.values());

    // Render bonds across all displayed cells
    for (let ix = 0; ix < nx; ix++) {
      for (let iy = 0; iy < ny; iy++) {
        for (let iz = 0; iz < nz; iz++) {
          const inHome = (ix === Math.floor(nx / 2) && iy === Math.floor(ny / 2) && iz === Math.floor(nz / 2));
          bonds.forEach(bd => {
            const shellIdx = distSet.findIndex(x => Math.abs(x - bd.d) < 0.08);
            if (shellIdx > 1 && !inHome) return; // keep NNN clean on home cell
            const atomA = atomLookup.get(`${ix}_${iy}_${iz}_${bd.siA}`);
            if (!atomA) return;
            const pA = atomA.pos;
            const pB = [pA[0] + bd.dx, pA[1] + bd.dy, pA[2] + bd.dz];
            // Check pB lies near our displayed cluster
            if (Math.hypot(pB[0] - cx, pB[1] - cy, pB[2] - cz) > maxR * 1.38) return;
            const qA = proj(pA), qB = proj(pB);
            drawList.push({
              kind: "bond",
              depth: 0.5 * (qA.depth + qB.depth),
              qA, qB,
              color: shellColors[Math.min(shellIdx, shellColors.length - 1)],
              width: shellIdx === 0 ? (inHome ? 2.6 : 1.7) : 1.4,
              dashed: shellIdx > 0 || bd.hasIm,
              alpha: inHome ? 0.92 : 0.45
            });
          });
        }
      }
    }

    atoms.forEach(at => {
      const q = proj(at.pos);
      drawList.push({
        kind: "atom",
        depth: q.depth,
        q,
        color: CPK_COLORS[at.species] || ORB_PALETTE[at.si % ORB_PALETTE.length],
        r: (at.inHome ? 11.5 : 8.5) * Math.max(0.75, Math.min(1.4, zoom)),
        label: at.inHome ? at.label : "",
        inHome: at.inHome
      });
    });

    // Sort back-to-front (smaller depth first)
    drawList.sort((a, b) => a.depth - b.depth);

    drawList.forEach(item => {
      if (item.kind === "bond") {
        ctx.save();
        ctx.globalAlpha = item.alpha;
        ctx.strokeStyle = item.color;
        ctx.lineWidth = item.width;
        if (item.dashed) ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.moveTo(item.qA.x, item.qA.y);
        ctx.lineTo(item.qB.x, item.qB.y);
        ctx.stroke();
        ctx.restore();
      } else {
        const { x, y } = item.q;
        const r = item.r;
        const grad = ctx.createRadialGradient(x - r * 0.32, y - r * 0.32, r * 0.12, x, y, r);
        grad.addColorStop(0, "#ffffff");
        grad.addColorStop(0.35, item.color);
        grad.addColorStop(1, "#0f172a");
        ctx.save();
        ctx.globalAlpha = item.inHome ? 1.0 : 0.72;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fillStyle = grad;
        ctx.fill();
        ctx.strokeStyle = item.inHome ? "#1e293b" : "rgba(30,41,59,0.45)";
        ctx.lineWidth = item.inHome ? 1.2 : 0.8;
        ctx.stroke();
        if (item.label) {
          ctx.fillStyle = "#1e293b";
          ctx.font = `600 10.5px ${fmt.fontFamily}`;
          ctx.textAlign = "center";
          ctx.fillText(item.label, x, y - r - 4);
        }
        ctx.restore();
      }
    });

    // Lattice basis vectors mini-compass (bottom-left)
    const compassO = [38, h - 34];
    const axisColors = ["#dc2626", "#16a34a", "#2563eb"];
    const axisLabels = ["a₁", "a₂", "a₃"];
    for (let ax = 0; ax < Math.min(3, dim === 1 ? 1 : 3); ax++) {
      const v = A[ax];
      const len = Math.hypot(v[0], v[1], v[2]) || 1;
      const rv = rot3D([v[0] / len, v[1] / len, v[2] / len], yaw, pitch);
      const ex = compassO[0] + rv[0] * 24;
      const ey = compassO[1] - rv[2] * 24;
      ctx.strokeStyle = axisColors[ax];
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(compassO[0], compassO[1]);
      ctx.lineTo(ex, ey);
      ctx.stroke();
      ctx.fillStyle = axisColors[ax];
      ctx.font = `700 10px ${fmt.fontFamily}`;
      ctx.textAlign = "center";
      ctx.fillText(axisLabels[ax], ex + (ex - compassO[0]) * 0.35, ey + (ey - compassO[1]) * 0.35 + 3);
    }

    // Legend badge top-left
    ctx.fillStyle = "rgba(255,252,247,0.9)";
    ctx.strokeStyle = "#e7dfd3";
    ctx.lineWidth = 1;
    const legH = 22;
    ctx.beginPath();
    ctx.roundRect(10, 10, Math.min(w - 20, 275), legH, 6);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#334155";
    ctx.font = `600 11px ${fmt.fontFamily}`;
    ctx.textAlign = "left";
    ctx.fillText(`Real-space lattice (${dim}D) • ${compiled.sites.length} site${compiled.sites.length > 1 ? "s" : ""} • ${distSet.length} shell${distSet.length !== 1 ? "s" : ""}`, 18, 25);
  }

  function renderBrillouinZone3D(ctx, w, h, compiled, viewState, opts, fmt) {
    const P = global.TB_PHYSICS;
    const B = compiled.B;
    const kPath = opts.kPath || [];
    const dim = compiled.dim;
    const poly = dim >= 2 ? P.compute2DBzPolygon(B) : [[-0.5 * B[0][0], -0.15], [0.5 * B[0][0], -0.15], [0.5 * B[0][0], 0.15], [-0.5 * B[0][0], 0.15]];

    let maxK = 0.5;
    poly.forEach(([x, y]) => { maxK = Math.max(maxK, Math.hypot(x, y)); });
    kPath.forEach(pt => {
      const kc = P.kFracToCart(B, pt.k);
      maxK = Math.max(maxK, Math.hypot(kc[0], kc[1]));
    });
    const zoom = viewState.zoom ?? 1.0;
    const sc = (Math.min(w, h) * 0.35 / maxK) * zoom;
    const toPx = (kx, ky) => [w * 0.5 + kx * sc, h * 0.52 - ky * sc];

    // Axes kx, ky
    ctx.strokeStyle = "#e2e8f0";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(20, h * 0.52); ctx.lineTo(w - 20, h * 0.52);
    ctx.moveTo(w * 0.5, 24); ctx.lineTo(w * 0.5, h - 24);
    ctx.stroke();

    // Draw 1st BZ polygon
    if (poly.length >= 3) {
      ctx.save();
      ctx.beginPath();
      poly.forEach(([kx, ky], i) => {
        const [px, py] = toPx(kx, ky);
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      });
      ctx.closePath();
      ctx.fillStyle = "rgba(15, 118, 110, 0.08)";
      ctx.fill();
      ctx.strokeStyle = "#0f766e";
      ctx.lineWidth = 2.0;
      ctx.stroke();
      ctx.restore();
    }

    // Draw b1, b2 reciprocal vectors (scaled 0.45 for clean visual)
    const drawRecipVec = (vec, color, label) => {
      if (Math.hypot(vec[0], vec[1]) < 1e-6) return;
      const [x0, y0] = toPx(0, 0);
      const [x1, y1] = toPx(vec[0] * 0.5, vec[1] * 0.5);
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.6;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(x0, y0); ctx.lineTo(x1, y1);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = color;
      ctx.font = `700 11px ${fmt.fontFamily}`;
      ctx.fillText(label, x1 + 6, y1 - 4);
    };
    drawRecipVec(B[0], "#b45309", "b₁/2");
    if (dim >= 2) drawRecipVec(B[1], "#7c3aed", "b₂/2");

    // Draw active high-symmetry k-path
    if (kPath.length >= 2) {
      ctx.save();
      ctx.strokeStyle = "#c2410c";
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      kPath.forEach((pt, idx) => {
        const kc = P.kFracToCart(B, pt.k);
        const [px, py] = toPx(kc[0], kc[1]);
        if (idx === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      });
      ctx.stroke();

      // High-symmetry nodes
      const drawn = new Set();
      kPath.forEach((pt) => {
        const kc = P.kFracToCart(B, pt.k);
        const [px, py] = toPx(kc[0], kc[1]);
        ctx.beginPath();
        ctx.arc(px, py, 4.5, 0, Math.PI * 2);
        ctx.fillStyle = "#c2410c";
        ctx.fill();
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 1.4;
        ctx.stroke();
        const key = `${pt.label}_${Math.round(px)}_${Math.round(py)}`;
        if (!drawn.has(key)) {
          drawn.add(key);
          ctx.fillStyle = "#0f172a";
          ctx.font = `700 11.5px ${fmt.fontFamily}`;
          ctx.fillText(pt.label, px + 7, py - 7);
        }
      });
      ctx.restore();
    }

    // Header badge
    ctx.fillStyle = "rgba(255,252,247,0.92)";
    ctx.strokeStyle = "#e7dfd3";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(10, 10, Math.min(w - 20, 290), 22, 6);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#334155";
    ctx.font = `600 11px ${fmt.fontFamily}`;
    ctx.textAlign = "left";
    ctx.fillText(`1st Brillouin Zone (${dim}D) • Active k-path: ${kPath.map(p => p.label).join("–")}`, 18, 25);
  }

  // ==========================================================================
  // 2. Band Structure Plotter (Standard / Fat-Band / Spin + Band+DOS + m*)
  // ==========================================================================
  function renderBandPlot(canvas, bandData, dosData, opts = {}) {
    if (!canvas || !bandData) return null;
    const fmt = Object.assign({}, DEFAULT_FORMAT, opts.format || {});
    const { ctx, w, h } = prepareCanvas(canvas, opts.w, opts.h, opts.scaleOverride);

    const colorMode = opts.colorMode || "standard"; // standard | orbital | sublattice | spinZ | spinX | spinY
    const selectedOrb = opts.selectedOrb || (bandData.orbNames[0] || "all");
    const splitDos = Boolean(opts.splitDos && dosData);
    const eFermi = opts.eFermi != null ? opts.eFermi : (dosData ? dosData.eFermi : 0);
    const showSpinBar = colorMode.startsWith("spin") && bandData.spinful;

    // Margins
    const padL = 58;
    const padT = 34;
    const padB = 40;
    const spinBarW = showSpinBar ? 54 : 0;
    const dosPanelW = splitDos ? Math.max(120, Math.round((w - padL - 20 - spinBarW) * 0.25)) : 0;
    const dosGap = splitDos ? 14 : 0;
    const padR = 18 + spinBarW + dosPanelW + dosGap;
    const plotW = Math.max(120, w - padL - padR);
    const plotH = Math.max(100, h - padT - padB);

    // Axis bounds (supports zoom/pan via opts.view)
    const kMinFull = bandData.kDist[0];
    const kMaxFull = bandData.kDist[bandData.nk - 1] || 1;
    const eSpan = Math.max(0.5, bandData.summary.eMax - bandData.summary.eMin);
    const eMinFull = bandData.summary.eMin - 0.12 * eSpan;
    const eMaxFull = bandData.summary.eMax + 0.12 * eSpan;

    const view = opts.view || {};
    const xMin = view.xMin != null ? view.xMin : kMinFull;
    const xMax = view.xMax != null ? view.xMax : kMaxFull;
    const yMin = view.yMin != null ? view.yMin : eMinFull;
    const yMax = view.yMax != null ? view.yMax : eMaxFull;

    const mapX = (s) => padL + ((s - xMin) / Math.max(1e-9, xMax - xMin)) * plotW;
    const mapY = (e) => padT + ((yMax - e) / Math.max(1e-9, yMax - yMin)) * plotH;

    // Background
    ctx.fillStyle = fmt.bgColor;
    ctx.fillRect(0, 0, w, h);

    // Subtle plot box background
    ctx.fillStyle = "#fffdfa";
    ctx.fillRect(padL, padT, plotW, plotH);

    // Horizontal grid & Y ticks
    const yTicks = niceTicks(yMin, yMax, 6);
    ctx.save();
    ctx.font = `${fmt.fontSize - 1}px ${fmt.fontFamily}`;
    yTicks.forEach(yv => {
      const py = mapY(yv);
      if (py < padT - 1 || py > padT + plotH + 1) return;
      if (fmt.showGrid) {
        ctx.strokeStyle = "#f1ebe1";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(padL, py); ctx.lineTo(padL + plotW, py);
        ctx.stroke();
      }
      ctx.strokeStyle = "#475569";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(padL - 4, py); ctx.lineTo(padL, py);
      ctx.stroke();
      ctx.fillStyle = "#334155";
      ctx.textAlign = "right";
      ctx.textBaseline = "middle";
      ctx.fillText(fmtNum(yv, Math.abs(yMax - yMin) < 2 ? 2 : 1), padL - 7, py);
    });

    // High-symmetry vertical lines & X ticks
    bandData.ticks.forEach(tk => {
      const px = mapX(tk.s);
      if (px < padL - 1 || px > padL + plotW + 1) return;
      ctx.strokeStyle = "#cbd5e1";
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(px, padT); ctx.lineTo(px, padT + plotH);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = "#0f172a";
      ctx.font = `600 ${fmt.fontSize}px ${fmt.fontFamily}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      ctx.fillText(tk.label, px, padT + plotH + 7);
    });
    ctx.restore();

    // Clip to plot box for bands, Fermi line, gap arrow, and effective mass parabola
    ctx.save();
    ctx.beginPath();
    ctx.rect(padL, padT, plotW, plotH);
    ctx.clip();

    // Fermi Level dashed horizontal line
    if (fmt.showFermi && Number.isFinite(eFermi)) {
      const fy = mapY(eFermi);
      ctx.strokeStyle = fmt.efColor;
      ctx.lineWidth = 1.3;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.moveTo(padL, fy); ctx.lineTo(padL + plotW, fy);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = fmt.efColor;
      ctx.font = `600 10.5px ${fmt.fontFamily}`;
      ctx.textAlign = "right";
      ctx.fillText(`E_F = ${fmtNum(eFermi, 2)} eV`, padL + plotW - 6, fy - 6);
    }

    // Draw Bands
    const nBands = bandData.nBands;
    const nk = bandData.nk;
    const kDist = bandData.kDist;
    const spinArr = colorMode === "spinX" ? bandData.spinX : colorMode === "spinY" ? bandData.spinY : bandData.spinZ;

    for (let b = 0; b < nBands; b++) {
      const Eb = bandData.bands[b];
      if (colorMode === "standard" || (colorMode.startsWith("spin") && !bandData.spinful)) {
        ctx.strokeStyle = fmt.bandColor;
        ctx.lineWidth = fmt.lineWidth;
        ctx.beginPath();
        for (let ik = 0; ik < nk; ik++) {
          const px = mapX(kDist[ik]), py = mapY(Eb[ik]);
          if (ik === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.stroke();
      } else if (colorMode.startsWith("spin") && bandData.spinful) {
        // Segment-by-segment diverging Red (+1) — Gray (0) — Blue (-1)
        ctx.lineCap = "round";
        ctx.lineWidth = fmt.lineWidth + 0.5;
        for (let ik = 0; ik < nk - 1; ik++) {
          const sMid = 0.5 * (spinArr[b][ik] + spinArr[b][ik + 1]);
          ctx.strokeStyle = spinColorCss(sMid);
          ctx.beginPath();
          ctx.moveTo(mapX(kDist[ik]), mapY(Eb[ik]));
          ctx.lineTo(mapX(kDist[ik + 1]), mapY(Eb[ik + 1]));
          ctx.stroke();
        }
      } else if (colorMode === "orbital" || colorMode === "sublattice") {
        // Thin base skeleton + fat-band ribbons colored by dominant or selected character
        ctx.strokeStyle = "rgba(100,116,139,0.35)";
        ctx.lineWidth = 1.1;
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
          // Multi-character colored fat-band dots by dominant component
          for (let ik = 0; ik < nk; ik++) {
            let bestIdx = 0, bestW = -1;
            for (let oi = 0; oi < names.length; oi++) {
              const wVal = dict[names[oi]][b][ik];
              if (wVal > bestW) { bestW = wVal; bestIdx = oi; }
            }
            const px = mapX(kDist[ik]), py = mapY(Eb[ik]);
            const rad = 1.2 + bestW * 3.1;
            ctx.fillStyle = ORB_PALETTE[bestIdx % ORB_PALETTE.length];
            ctx.beginPath();
            ctx.arc(px, py, rad, 0, Math.PI * 2);
            ctx.fill();
          }
        } else {
          // Single orbital weight highlighted cleanly
          const wArr = dict[selectedOrb]?.[b];
          const cIdx = Math.max(0, names.indexOf(selectedOrb));
          const col = ORB_PALETTE[cIdx % ORB_PALETTE.length];
          if (wArr) {
            ctx.fillStyle = col;
            for (let ik = 0; ik < nk; ik++) {
              const wVal = wArr[ik];
              if (wVal < 0.03) continue;
              const px = mapX(kDist[ik]), py = mapY(Eb[ik]);
              ctx.globalAlpha = 0.25 + 0.75 * wVal;
              ctx.beginPath();
              ctx.arc(px, py, 1.0 + wVal * 4.0, 0, Math.PI * 2);
              ctx.fill();
            }
            ctx.globalAlpha = 1.0;
          }
        }
      }
    }

    // VBM -> CBM Band Gap Arrow & Marker
    const sm = bandData.summary;
    if (fmt.showGapBadge && sm.gap > 0.015 && sm.vbm && sm.cbm) {
      const vx = mapX(sm.vbm.s), vy = mapY(sm.vbm.E);
      const cxp = mapX(sm.cbm.s), cyp = mapY(sm.cbm.E);
      ctx.save();
      ctx.strokeStyle = "#b45309";
      ctx.lineWidth = 1.6;
      ctx.setLineDash([3, 2]);
      ctx.beginPath();
      ctx.moveTo(vx, vy); ctx.lineTo(cxp, cyp);
      ctx.stroke();
      ctx.setLineDash([]);
      // Endpoints
      ctx.fillStyle = "#b45309";
      [[vx, vy], [cxp, cyp]].forEach(([px, py]) => {
        ctx.beginPath(); ctx.arc(px, py, 3.8, 0, Math.PI * 2); ctx.fill();
      });
      // Gap callout
      const mx = 0.5 * (vx + cxp) + 8;
      const my = 0.5 * (vy + cyp);
      const label = `${sm.isDirect ? "Direct" : "Indirect"} E_g = ${fmtNum(sm.gap, 3)} eV`;
      ctx.font = `700 10.5px ${fmt.fontFamily}`;
      const tw = ctx.measureText(label).width;
      const bx = Math.min(padL + plotW - tw - 14, Math.max(padL + 6, mx));
      ctx.fillStyle = "rgba(255, 251, 235, 0.94)";
      ctx.strokeStyle = "#d97706";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(bx - 5, my - 10, tw + 10, 19, 4);
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#92400e";
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(label, bx, my);
      ctx.restore();
    }

    // Clicked point Effective Mass quadratic parabola overlay!
    if (opts.pickedPoint) {
      const pk = opts.pickedPoint;
      const px = mapX(pk.s), py = mapY(pk.E);
      // Draw local parabolic fit E(k) = E0 + dE*(k-k0) + 0.5*d2E*(k-k0)^2
      if (Number.isFinite(pk.d2E)) {
        const dkSpan = (xMax - xMin) * 0.09;
        ctx.save();
        ctx.strokeStyle = "#7c3aed";
        ctx.lineWidth = 2.0;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        for (let step = -16; step <= 16; step++) {
          const ds = (step / 16) * dkSpan;
          const eFit = pk.E + (pk.dE || 0) * ds + 0.5 * pk.d2E * ds * ds;
          const fx = mapX(pk.s + ds), fy = mapY(eFit);
          if (step === -16) ctx.moveTo(fx, fy); else ctx.lineTo(fx, fy);
        }
        ctx.stroke();
        ctx.restore();
      }
      ctx.save();
      ctx.beginPath();
      ctx.arc(px, py, 5.5, 0, Math.PI * 2);
      ctx.fillStyle = "#7c3aed";
      ctx.fill();
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.restore();
    }

    // Hover crosshair
    if (opts.hover && opts.hover.s != null) {
      const hx = mapX(opts.hover.s), hy = mapY(opts.hover.E);
      ctx.save();
      ctx.strokeStyle = "rgba(15, 23, 42, 0.3)";
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(hx, padT); ctx.lineTo(hx, padT + plotH);
      ctx.moveTo(padL, hy); ctx.lineTo(padL + plotW, hy);
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore(); // end clip

    // Plot outer frame
    ctx.strokeStyle = "#334155";
    ctx.lineWidth = fmt.axisWidth;
    ctx.strokeRect(padL, padT, plotW, plotH);

    // Title & Axis Label
    ctx.fillStyle = "#0f172a";
    ctx.font = `700 ${fmt.titleSize}px ${fmt.fontFamily}`;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(opts.title || "Electronic Band Structure", padL, 17);

    ctx.save();
    ctx.translate(16, padT + plotH * 0.5);
    ctx.rotate(-Math.PI / 2);
    ctx.fillStyle = "#334155";
    ctx.font = `600 ${fmt.fontSize}px ${fmt.fontFamily}`;
    ctx.textAlign = "center";
    ctx.fillText("Energy (eV)", 0, 0);
    ctx.restore();

    // Legend for Orbital / Sublattice Fat-Bands (top-right inside plot)
    if (fmt.showLegend && (colorMode === "orbital" || colorMode === "sublattice")) {
      const names = colorMode === "orbital" ? bandData.orbNames : bandData.subNames;
      const items = (colorMode === "orbital" && selectedOrb !== "all") ? [selectedOrb] : names.slice(0, 6);
      const itemW = 68;
      const legW = Math.min(plotW - 12, items.length * itemW + 14);
      const lx = padL + plotW - legW - 6;
      const ly = padT + 6;
      ctx.save();
      ctx.fillStyle = "rgba(255,252,247,0.92)";
      ctx.strokeStyle = "#e2d9cb";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(lx, ly, legW, 22, 5);
      ctx.fill(); ctx.stroke();
      ctx.font = `600 10.5px ${fmt.fontFamily}`;
      ctx.textBaseline = "middle";
      items.forEach((nm, idx) => {
        const cIdx = names.indexOf(nm);
        const ix = lx + 10 + idx * itemW;
        if (ix > lx + legW - 24) return;
        ctx.fillStyle = ORB_PALETTE[cIdx % ORB_PALETTE.length];
        ctx.beginPath(); ctx.arc(ix + 3, ly + 11, 3.8, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#1e293b";
        ctx.textAlign = "left";
        ctx.fillText(nm, ix + 10, ly + 11);
      });
      ctx.restore();
    }

    // Spin Polarization Colorbar (Right of band plot, or right of split DOS)
    if (showSpinBar) {
      const bx = padL + plotW + (splitDos ? dosGap + dosPanelW : 0) + 12;
      const bw = 12;
      for (let py = 0; py < plotH; py++) {
        const sVal = 1 - (2 * py) / Math.max(1, plotH - 1);
        ctx.fillStyle = spinColorCss(sVal);
        ctx.fillRect(bx, padT + py, bw, 1.5);
      }
      ctx.strokeStyle = "#475569";
      ctx.lineWidth = 1;
      ctx.strokeRect(bx, padT, bw, plotH);
      ctx.fillStyle = "#334155";
      ctx.font = `600 10px ${fmt.fontFamily}`;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText("+1", bx + bw + 4, padT + 4);
      ctx.fillText("0", bx + bw + 4, padT + plotH * 0.5);
      ctx.fillText("−1", bx + bw + 4, padT + plotH - 4);
      ctx.textAlign = "center";
      const sLbl = colorMode === "spinX" ? "⟨Sx⟩" : colorMode === "spinY" ? "⟨Sy⟩" : "⟨Sz⟩";
      ctx.fillText(sLbl, bx + bw * 0.5, padT - 10);
    }

    // Optional Aligned Side-by-Side DOS/PDOS Panel!
    if (splitDos && dosData) {
      const dx0 = padL + plotW + dosGap;
      ctx.fillStyle = "#fffdfa";
      ctx.fillRect(dx0, padT, dosPanelW, plotH);

      let maxD = 0.1;
      for (let i = 0; i < dosData.gridE.length; i++) {
        if (dosData.gridE[i] >= yMin && dosData.gridE[i] <= yMax) {
          if (dosData.totalDos[i] > maxD) maxD = dosData.totalDos[i];
        }
      }
      maxD *= 1.12;
      const mapDosX = (d) => dx0 + (d / maxD) * dosPanelW;

      ctx.save();
      ctx.beginPath();
      ctx.rect(dx0, padT, dosPanelW, plotH);
      ctx.clip();

      // Total DOS filled silhouette
      ctx.beginPath();
      ctx.moveTo(dx0, mapY(dosData.gridE[0]));
      for (let i = 0; i < dosData.gridE.length; i++) {
        ctx.lineTo(mapDosX(dosData.totalDos[i]), mapY(dosData.gridE[i]));
      }
      ctx.lineTo(dx0, mapY(dosData.gridE[dosData.gridE.length - 1]));
      ctx.closePath();
      ctx.fillStyle = "rgba(15, 118, 110, 0.14)";
      ctx.fill();
      ctx.strokeStyle = "#0f766e";
      ctx.lineWidth = 1.6;
      ctx.stroke();

      // Orbital PDOS lines
      dosData.orbNames.slice(0, 5).forEach((nm, oi) => {
        const arr = dosData.pdos[nm];
        ctx.strokeStyle = ORB_PALETTE[oi % ORB_PALETTE.length];
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        for (let i = 0; i < dosData.gridE.length; i++) {
          const px = mapDosX(arr[i]), py = mapY(dosData.gridE[i]);
          if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.stroke();
      });

      if (fmt.showFermi && Number.isFinite(eFermi)) {
        const fy = mapY(eFermi);
        ctx.strokeStyle = fmt.efColor;
        ctx.lineWidth = 1.2;
        ctx.setLineDash([5, 3]);
        ctx.beginPath(); ctx.moveTo(dx0, fy); ctx.lineTo(dx0 + dosPanelW, fy); ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.restore();

      ctx.strokeStyle = "#334155";
      ctx.lineWidth = fmt.axisWidth;
      ctx.strokeRect(dx0, padT, dosPanelW, plotH);
      ctx.fillStyle = "#334155";
      ctx.font = `600 11px ${fmt.fontFamily}`;
      ctx.textAlign = "center";
      ctx.fillText("DOS / PDOS", dx0 + dosPanelW * 0.5, padT + plotH + 16);
    }

    return { padL, padT, plotW, plotH, xMin, xMax, yMin, yMax, kMinFull, kMaxFull, eMinFull, eMaxFull };
  }

  // ==========================================================================
  // 3. 2D BZ Heatmap + Fermi Contours + Spin Texture + Interactive 3D Surface
  // ==========================================================================
  function render2DSurface(canvas, surfData, opts = {}) {
    if (!canvas || !surfData) return null;
    const fmt = Object.assign({}, DEFAULT_FORMAT, opts.format || {});
    const { ctx, w, h } = prepareCanvas(canvas, opts.w, opts.h, opts.scaleOverride);
    const mode = opts.mode || "2d"; // "2d" | "3d"
    const cmap = opts.colormap || fmt.colormap || "viridis";

    ctx.fillStyle = fmt.bgColor;
    ctx.fillRect(0, 0, w, h);

    if (mode === "3d") {
      return render3DSurfaceMesh(ctx, w, h, surfData, opts, fmt, cmap);
    }

    const padL = 56, padR = 72, padT = 34, padB = 42;
    const availW = Math.max(120, w - padL - padR);
    const availH = Math.max(120, h - padT - padB);
    const aspect = surfData.kxMax / Math.max(1e-6, surfData.kyMax);
    let plotW = availW, plotH = availH;
    if (availW / availH > aspect) plotW = availH * aspect;
    else plotH = availW / aspect;
    const ox = padL + (availW - plotW) * 0.5;
    const oy = padT + (availH - plotH) * 0.5;

    const n = surfData.nGrid;
    const eMin = surfData.eMin;
    const eMax = surfData.eMax;
    const eSpan = Math.max(1e-6, eMax - eMin);

    // Draw smooth heatmap via offscreen image bitmap scaled with bilinear interpolation
    const off = document.createElement("canvas");
    off.width = n;
    off.height = n;
    const octx = off.getContext("2d");
    const img = octx.createImageData(n, n);
    const d = img.data;
    for (let iy = 0; iy < n; iy++) {
      for (let ix = 0; ix < n; ix++) {
        const E = surfData.energies[iy * n + ix];
        const t = (E - eMin) / eSpan;
        const [r, g, b] = sampleColormap(cmap, t);
        // Flip Y so ky increases upward
        const dst = ((n - 1 - iy) * n + ix) * 4;
        d[dst] = r; d[dst + 1] = g; d[dst + 2] = b; d[dst + 3] = 255;
      }
    }
    octx.putImageData(img, 0, 0);
    ctx.drawImage(off, ox, oy, plotW, plotH);

    const mapKx = (kx) => ox + ((kx + surfData.kxMax) / (2 * surfData.kxMax)) * plotW;
    const mapKy = (ky) => oy + ((surfData.kyMax - ky) / (2 * surfData.kyMax)) * plotH;

    // Clip overlays to heatmap box
    ctx.save();
    ctx.beginPath();
    ctx.rect(ox, oy, plotW, plotH);
    ctx.clip();

    // Marching Squares: Constant-Energy Contours + Highlighted Fermi Contour (E_F)
    const drawContour = (level, strokeStyle, lineWidth, dashed = false) => {
      ctx.save();
      ctx.strokeStyle = strokeStyle;
      ctx.lineWidth = lineWidth;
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
          const interp = (a, b, va, vb) => a + (b - a) * (va / (va - vb));
          if ((v00 < 0) !== (v10 < 0)) pts.push([interp(kx0, kx1, v00, v10), ky0]);
          if ((v10 < 0) !== (v11 < 0)) pts.push([kx1, interp(ky0, ky1, v10, v11)]);
          if ((v11 < 0) !== (v01 < 0)) pts.push([interp(kx1, kx0, v11, v01), ky1]);
          if ((v01 < 0) !== (v00 < 0)) pts.push([kx0, interp(ky1, ky0, v01, v00)]);
          if (pts.length >= 2) {
            ctx.moveTo(mapKx(pts[0][0]), mapKy(pts[0][1]));
            ctx.lineTo(mapKx(pts[1][0]), mapKy(pts[1][1]));
          }
          if (pts.length === 4) {
            ctx.moveTo(mapKx(pts[2][0]), mapKy(pts[2][1]));
            ctx.lineTo(mapKx(pts[3][0]), mapKy(pts[3][1]));
          }
        }
      }
      ctx.stroke();
      ctx.restore();
    };

    if (opts.showContours !== false) {
      const nLev = 7;
      for (let li = 1; li < nLev; li++) {
        drawContour(eMin + (eSpan * li) / nLev, "rgba(255,255,255,0.34)", 0.9);
      }
    }
    if (opts.contourEnergy != null && Number.isFinite(opts.contourEnergy)) {
      drawContour(opts.contourEnergy, "#fef08a", 2.4);
      drawContour(opts.contourEnergy, "#c2410c", 1.15, true);
    }

    // Wigner-Seitz 1st Brillouin Zone Polygon Outline
    if (surfData.bzPoly && surfData.bzPoly.length >= 3) {
      ctx.save();
      ctx.strokeStyle = "rgba(255, 255, 255, 0.92)";
      ctx.lineWidth = 2.0;
      ctx.setLineDash([5, 3]);
      ctx.beginPath();
      surfData.bzPoly.forEach(([kx, ky], idx) => {
        const px = mapKx(kx), py = mapKy(ky);
        if (idx === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      });
      ctx.closePath();
      ctx.stroke();
      ctx.restore();
    }

    // Spin-Texture Quiver Arrows (<Sx, Sy> vectors colored by <Sz>)
    if (opts.showSpinTexture && surfData.spinful) {
      const stride = Math.max(2, Math.floor(n / 13));
      const arrowMax = Math.min(plotW, plotH) / 16;
      ctx.save();
      for (let iy = Math.floor(stride / 2); iy < n; iy += stride) {
        const ky = -surfData.kyMax + (2 * surfData.kyMax * iy) / (n - 1);
        for (let ix = Math.floor(stride / 2); ix < n; ix += stride) {
          const kx = -surfData.kxMax + (2 * surfData.kxMax * ix) / (n - 1);
          const idx = iy * n + ix;
          const sx = surfData.sx[idx], sy = surfData.sy[idx], sz = surfData.sz[idx];
          const px = mapKx(kx), py = mapKy(ky);
          const mag = Math.hypot(sx, sy);
          const col = spinColorCss(sz);
          if (mag > 0.04) {
            const dx = (sx / Math.max(mag, 0.5)) * arrowMax;
            const dy = -(sy / Math.max(mag, 0.5)) * arrowMax;
            ctx.strokeStyle = "#ffffff";
            ctx.lineWidth = 2.6;
            ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + dx, py + dy); ctx.stroke();
            ctx.strokeStyle = col;
            ctx.lineWidth = 1.5;
            ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + dx, py + dy); ctx.stroke();
            // Arrowhead
            const ang = Math.atan2(dy, dx);
            ctx.fillStyle = col;
            ctx.beginPath();
            ctx.moveTo(px + dx, py + dy);
            ctx.lineTo(px + dx - 5 * Math.cos(ang - 0.5), py + dy - 5 * Math.sin(ang - 0.5));
            ctx.lineTo(px + dx - 5 * Math.cos(ang + 0.5), py + dy - 5 * Math.sin(ang + 0.5));
            ctx.closePath();
            ctx.fill();
          } else {
            // Pure out-of-plane Sz dot (+ red circle, - blue circle)
            ctx.fillStyle = col;
            ctx.strokeStyle = "#ffffff";
            ctx.lineWidth = 1.1;
            ctx.beginPath(); ctx.arc(px, py, 3.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          }
        }
      }
      ctx.restore();
    }

    ctx.restore(); // end heatmap clip

    // Frame + Axes
    ctx.strokeStyle = "#334155";
    ctx.lineWidth = fmt.axisWidth;
    ctx.strokeRect(ox, oy, plotW, plotH);

    // Kx / Ky ticks
    ctx.fillStyle = "#334155";
    ctx.font = `${fmt.fontSize - 1}px ${fmt.fontFamily}`;
    niceTicks(-surfData.kxMax, surfData.kxMax, 5).forEach(v => {
      const px = mapKx(v);
      ctx.textAlign = "center"; ctx.textBaseline = "top";
      ctx.fillText(fmtNum(v, 1), px, oy + plotH + 6);
    });
    niceTicks(-surfData.kyMax, surfData.kyMax, 5).forEach(v => {
      const py = mapKy(v);
      ctx.textAlign = "right"; ctx.textBaseline = "middle";
      ctx.fillText(fmtNum(v, 1), ox - 6, py);
    });
    ctx.font = `600 ${fmt.fontSize - 1}px ${fmt.fontFamily}`;
    ctx.textAlign = "center";
    ctx.fillText("k_x (Å⁻¹)", ox + plotW * 0.5, oy + plotH + 24);
    ctx.save();
    ctx.translate(15, oy + plotH * 0.5);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText("k_y (Å⁻¹)", 0, 0);
    ctx.restore();

    // Title
    ctx.fillStyle = "#0f172a";
    ctx.font = `700 ${fmt.titleSize}px ${fmt.fontFamily}`;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(opts.title || `2D BZ Dispersion — Band ${surfData.bandIdx + 1}`, ox, 17);

    // Colorbar on right
    const cbx = ox + plotW + 14;
    const cbw = 13;
    for (let py = 0; py < plotH; py++) {
      const t = 1 - py / Math.max(1, plotH - 1);
      const [r, g, b] = sampleColormap(cmap, t);
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.fillRect(cbx, oy + py, cbw, 1.5);
    }
    ctx.strokeStyle = "#475569";
    ctx.lineWidth = 1;
    ctx.strokeRect(cbx, oy, cbw, plotH);
    ctx.fillStyle = "#334155";
    ctx.font = `600 10px ${fmt.fontFamily}`;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(`${fmtNum(eMax, 2)}`, cbx + cbw + 5, oy + 4);
    ctx.fillText(`${fmtNum(0.5 * (eMin + eMax), 2)}`, cbx + cbw + 5, oy + plotH * 0.5);
    ctx.fillText(`${fmtNum(eMin, 2)}`, cbx + cbw + 5, oy + plotH - 4);
    ctx.textAlign = "center";
    ctx.fillText("E (eV)", cbx + cbw * 0.5, oy - 10);

    return { ox, oy, plotW, plotH, kxMax: surfData.kxMax, kyMax: surfData.kyMax };
  }

  function render3DSurfaceMesh(ctx, w, h, surfData, opts, fmt, cmap) {
    const yaw = opts.yaw ?? 0.65;
    const pitch = opts.pitch ?? 0.62;
    const n = surfData.nGrid;
    const stride = n > 36 ? 2 : 1;
    const eMin = surfData.eMin, eMax = surfData.eMax;
    const eSpan = Math.max(1e-6, eMax - eMin);
    const scale = Math.min(w, h) * 0.34;

    const proj = (nx, ny, nz) => {
      const r = rot3D([nx, ny, nz], yaw, pitch);
      return { x: w * 0.48 + r[0] * scale, y: h * 0.54 - r[2] * scale, depth: r[1] };
    };

    const quads = [];
    for (let iy = 0; iy < n - stride; iy += stride) {
      const fy0 = (2 * iy) / (n - 1) - 1;
      const fy1 = (2 * (iy + stride)) / (n - 1) - 1;
      for (let ix = 0; ix < n - stride; ix += stride) {
        const fx0 = (2 * ix) / (n - 1) - 1;
        const fx1 = (2 * (ix + stride)) / (n - 1) - 1;
        const t00 = (surfData.energies[iy * n + ix] - eMin) / eSpan;
        const t10 = (surfData.energies[iy * n + ix + stride] - eMin) / eSpan;
        const t11 = (surfData.energies[(iy + stride) * n + ix + stride] - eMin) / eSpan;
        const t01 = (surfData.energies[(iy + stride) * n + ix] - eMin) / eSpan;
        const p00 = proj(fx0, fy0, (t00 - 0.5) * 1.15);
        const p10 = proj(fx1, fy0, (t10 - 0.5) * 1.15);
        const p11 = proj(fx1, fy1, (t11 - 0.5) * 1.15);
        const p01 = proj(fx0, fy1, (t01 - 0.5) * 1.15);
        const tAvg = 0.25 * (t00 + t10 + t11 + t01);
        quads.push({
          pts: [p00, p10, p11, p01],
          depth: 0.25 * (p00.depth + p10.depth + p11.depth + p01.depth),
          t: tAvg
        });
      }
    }
    quads.sort((a, b) => a.depth - b.depth);

    quads.forEach(q => {
      const [r, g, b] = sampleColormap(cmap, q.t);
      ctx.beginPath();
      ctx.moveTo(q.pts[0].x, q.pts[0].y);
      ctx.lineTo(q.pts[1].x, q.pts[1].y);
      ctx.lineTo(q.pts[2].x, q.pts[2].y);
      ctx.lineTo(q.pts[3].x, q.pts[3].y);
      ctx.closePath();
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.fill();
      ctx.strokeStyle = "rgba(15, 23, 42, 0.22)";
      ctx.lineWidth = 0.55;
      ctx.stroke();
    });

    // Title & drag hint
    ctx.fillStyle = "#0f172a";
    ctx.font = `700 ${fmt.titleSize}px ${fmt.fontFamily}`;
    ctx.textAlign = "left";
    ctx.fillText(opts.title || `3D Dispersion Surface — Band ${surfData.bandIdx + 1}`, 16, 22);
    ctx.fillStyle = "#64748b";
    ctx.font = `500 11px ${fmt.fontFamily}`;
    ctx.fillText("Drag to orbit 3D surface • Energy range: " + fmtNum(eMin, 2) + " to " + fmtNum(eMax, 2) + " eV", 16, h - 14);
    return { mode: "3d" };
  }

  // ==========================================================================
  // 4. Total & Projected DOS (PDOS) Plotter
  // ==========================================================================
  function renderDosPlot(canvas, dosData, opts = {}) {
    if (!canvas || !dosData) return null;
    const fmt = Object.assign({}, DEFAULT_FORMAT, opts.format || {});
    const { ctx, w, h } = prepareCanvas(canvas, opts.w, opts.h, opts.scaleOverride);

    const padL = 56, padR = 18, padT = 34, padB = 42;
    const plotW = Math.max(120, w - padL - padR);
    const plotH = Math.max(100, h - padT - padB);

    const gridE = dosData.gridE;
    const totalDos = dosData.totalDos;
    const xMinFull = gridE[0], xMaxFull = gridE[gridE.length - 1];
    let yMaxFull = 0.1;
    for (let i = 0; i < totalDos.length; i++) if (totalDos[i] > yMaxFull) yMaxFull = totalDos[i];
    yMaxFull *= 1.15;

    const view = opts.view || {};
    const xMin = view.xMin != null ? view.xMin : xMinFull;
    const xMax = view.xMax != null ? view.xMax : xMaxFull;
    const yMin = 0;
    const yMax = view.yMax != null ? view.yMax : yMaxFull;

    const mapX = (e) => padL + ((e - xMin) / Math.max(1e-9, xMax - xMin)) * plotW;
    const mapY = (d) => padT + ((yMax - d) / Math.max(1e-9, yMax - yMin)) * plotH;

    ctx.fillStyle = fmt.bgColor;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#fffdfa";
    ctx.fillRect(padL, padT, plotW, plotH);

    // Grid & ticks
    ctx.font = `${fmt.fontSize - 1}px ${fmt.fontFamily}`;
    niceTicks(xMin, xMax, 6).forEach(xv => {
      const px = mapX(xv);
      if (px < padL || px > padL + plotW) return;
      if (fmt.showGrid) {
        ctx.strokeStyle = "#f1ebe1";
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(px, padT); ctx.lineTo(px, padT + plotH); ctx.stroke();
      }
      ctx.fillStyle = "#334155";
      ctx.textAlign = "center"; ctx.textBaseline = "top";
      ctx.fillText(fmtNum(xv, 1), px, padT + plotH + 6);
    });
    niceTicks(0, yMax, 5).forEach(yv => {
      const py = mapY(yv);
      if (py < padT || py > padT + plotH) return;
      if (fmt.showGrid) {
        ctx.strokeStyle = "#f1ebe1";
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(padL, py); ctx.lineTo(padL + plotW, py); ctx.stroke();
      }
      ctx.fillStyle = "#334155";
      ctx.textAlign = "right"; ctx.textBaseline = "middle";
      ctx.fillText(fmtNum(yv, 2), padL - 7, py);
    });

    ctx.save();
    ctx.beginPath();
    ctx.rect(padL, padT, plotW, plotH);
    ctx.clip();

    // Total DOS area
    ctx.beginPath();
    ctx.moveTo(mapX(gridE[0]), mapY(0));
    for (let i = 0; i < gridE.length; i++) ctx.lineTo(mapX(gridE[i]), mapY(totalDos[i]));
    ctx.lineTo(mapX(gridE[gridE.length - 1]), mapY(0));
    ctx.closePath();
    ctx.fillStyle = "rgba(15, 118, 110, 0.14)";
    ctx.fill();
    ctx.strokeStyle = "#0f766e";
    ctx.lineWidth = fmt.lineWidth;
    ctx.stroke();

    // PDOS curves
    if (opts.showPdos !== false) {
      dosData.orbNames.forEach((nm, oi) => {
        const arr = dosData.pdos[nm];
        ctx.strokeStyle = ORB_PALETTE[oi % ORB_PALETTE.length];
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        for (let i = 0; i < gridE.length; i++) {
          const px = mapX(gridE[i]), py = mapY(arr[i]);
          if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.stroke();
      });
    }

    // van Hove Singularity Peak Markers (top 3)
    (dosData.vhsPeaks || []).slice(0, 3).forEach(pk => {
      const px = mapX(pk.E), py = mapY(pk.dos);
      if (px < padL + 4 || px > padL + plotW - 4) return;
      ctx.fillStyle = "#b45309";
      ctx.beginPath(); ctx.arc(px, py, 3.4, 0, Math.PI * 2); ctx.fill();
    });

    // Fermi Energy vertical dashed line
    const eFermi = opts.eFermi != null ? opts.eFermi : dosData.eFermi;
    if (fmt.showFermi && Number.isFinite(eFermi)) {
      const fx = mapX(eFermi);
      ctx.strokeStyle = fmt.efColor;
      ctx.lineWidth = 1.5;
      ctx.setLineDash([5, 4]);
      ctx.beginPath(); ctx.moveTo(fx, padT); ctx.lineTo(fx, padT + plotH); ctx.stroke();
      ctx.setLineDash([]);
      const efLabel = `E_F = ${fmtNum(eFermi, 2)} eV`;
      ctx.font = `700 10.5px ${fmt.fontFamily}`;
      const efW = ctx.measureText(efLabel).width;
      const onLeft = fx > padL + plotW * 0.62;
      const bx = onLeft ? Math.max(padL + 4, fx - efW - 14) : Math.min(padL + plotW - efW - 14, fx + 6);
      const by = padT + 31;
      ctx.fillStyle = "rgba(255, 251, 235, 0.92)";
      ctx.strokeStyle = "#f59e0b";
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.roundRect(bx, by - 9, efW + 10, 18, 4);
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = fmt.efColor;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(efLabel, bx + 5, by);
    }
    ctx.restore();

    ctx.strokeStyle = "#334155";
    ctx.lineWidth = fmt.axisWidth;
    ctx.strokeRect(padL, padT, plotW, plotH);

    // Legend (clean pill in top-right, never overlaps E_F pill below)
    if (fmt.showLegend) {
      const entries = [{ label: "Total", color: "#0f766e" }].concat(
        dosData.orbNames.slice(0, 5).map((nm, i) => ({ label: nm, color: ORB_PALETTE[i % ORB_PALETTE.length] }))
      );
      ctx.font = `600 10px ${fmt.fontFamily}`;
      let totalW = 10;
      const widths = entries.map(e => ctx.measureText(e.label).width + 18);
      const kept = [];
      for (let i = 0; i < entries.length; i++) {
        if (totalW + widths[i] <= plotW - 14) {
          kept.push({ entry: entries[i], w: widths[i] });
          totalW += widths[i];
        }
      }
      if (kept.length) {
        const lx = padL + plotW - totalW - 6;
        const ly = padT + 5;
        ctx.fillStyle = "rgba(255, 252, 247, 0.94)";
        ctx.strokeStyle = "#e2d9cb";
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.roundRect(lx, ly, totalW, 19, 4);
        ctx.fill(); ctx.stroke();
        let cx = lx + 6;
        kept.forEach(({ entry, w }) => {
          ctx.fillStyle = entry.color;
          ctx.fillRect(cx, ly + 8, 8, 3);
          ctx.fillStyle = "#1e293b";
          ctx.textAlign = "left";
          ctx.textBaseline = "middle";
          ctx.fillText(entry.label, cx + 11, ly + 9.5);
          cx += w;
        });
      }
    }

    ctx.fillStyle = "#0f172a";
    ctx.font = `700 ${fmt.titleSize}px ${fmt.fontFamily}`;
    ctx.textAlign = "left";
    ctx.fillText(opts.title || "Density of States (DOS & Orbital PDOS)", padL, 17);
    ctx.fillStyle = "#334155";
    ctx.font = `600 ${fmt.fontSize - 1}px ${fmt.fontFamily}`;
    ctx.textAlign = "center";
    ctx.fillText("Energy (eV)", padL + plotW * 0.5, padT + plotH + 25);
    ctx.save();
    ctx.translate(15, padT + plotH * 0.5);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText("DOS (states / eV)", 0, 0);
    ctx.restore();

    return { padL, padT, plotW, plotH, xMin, xMax, yMin, yMax, xMinFull, xMaxFull, yMaxFull };
  }

  // ==========================================================================
  // 5. True Vector SVG, High-DPI PNG (300/600 DPI), Clipboard & CSV Exports
  // ==========================================================================
  function generateBandSVG(bandData, opts = {}) {
    const fmt = Object.assign({}, DEFAULT_FORMAT, opts.format || {});
    const w = 780, h = 480;
    const padL = 64, padR = 26, padT = 38, padB = 46;
    const plotW = w - padL - padR, plotH = h - padT - padB;
    const xMin = bandData.kDist[0], xMax = bandData.kDist[bandData.nk - 1] || 1;
    const eSpan = Math.max(0.5, bandData.summary.eMax - bandData.summary.eMin);
    const yMin = bandData.summary.eMin - 0.12 * eSpan;
    const yMax = bandData.summary.eMax + 0.12 * eSpan;
    const mx = s => (padL + ((s - xMin) / Math.max(1e-9, xMax - xMin)) * plotW).toFixed(2);
    const my = e => (padT + ((yMax - e) / Math.max(1e-9, yMax - yMin)) * plotH).toFixed(2);

    const out = [
      `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" style="background:${fmt.bgColor};font-family:Arial,Helvetica,sans-serif">`,
      `<rect x="${padL}" y="${padT}" width="${plotW}" height="${plotH}" fill="#fffdfa" stroke="#334155" stroke-width="1.3"/>`,
      `<text x="${padL}" y="22" font-size="14" font-weight="700" fill="#0f172a">${opts.title || "Tight-Binding Band Structure"}</text>`,
      `<text x="18" y="${padT + plotH * 0.5}" font-size="12" font-weight="600" fill="#334155" text-anchor="middle" transform="rotate(-90 18 ${padT + plotH * 0.5})">Energy (eV)</text>`
    ];
    niceTicks(yMin, yMax, 6).forEach(yv => {
      const py = my(yv);
      out.push(`<line x1="${padL}" y1="${py}" x2="${padL + plotW}" y2="${py}" stroke="#efe9df" stroke-width="1"/>`);
      out.push(`<text x="${padL - 8}" y="${Number(py) + 4}" font-size="11" fill="#334155" text-anchor="end">${fmtNum(yv, 2)}</text>`);
    });
    bandData.ticks.forEach(tk => {
      const px = mx(tk.s);
      out.push(`<line x1="${px}" y1="${padT}" x2="${px}" y2="${padT + plotH}" stroke="#cbd5e1" stroke-dasharray="4,3" stroke-width="1"/>`);
      out.push(`<text x="${px}" y="${padT + plotH + 18}" font-size="12" font-weight="600" fill="#0f172a" text-anchor="middle">${tk.label}</text>`);
    });
    if (opts.eFermi != null) {
      const fy = my(opts.eFermi);
      out.push(`<line x1="${padL}" y1="${fy}" x2="${padL + plotW}" y2="${fy}" stroke="${fmt.efColor}" stroke-dasharray="6,4" stroke-width="1.3"/>`);
    }
    for (let b = 0; b < bandData.nBands; b++) {
      const pts = bandData.kDist.map((s, ik) => `${mx(s)},${my(bandData.bands[b][ik])}`).join(" ");
      out.push(`<polyline fill="none" stroke="${fmt.bandColor}" stroke-width="${fmt.lineWidth}" points="${pts}"/>`);
    }
    out.push(`</svg>`);
    return out.join("\n");
  }

  function downloadBlob(content, filename, mime) {
    const blob = content instanceof Blob ? content : new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 600);
  }

  function exportBandCSV(bandData, filename) {
    const hdr = ["k_dist_invA", "kx_invA", "ky_invA", "kz_invA"];
    for (let b = 0; b < bandData.nBands; b++) hdr.push(`E_band${b + 1}_eV`);
    if (bandData.spinful) {
      for (let b = 0; b < bandData.nBands; b++) hdr.push(`Sz_band${b + 1}`);
    }
    const rows = [hdr.join(",")];
    for (let ik = 0; ik < bandData.nk; ik++) {
      const row = [
        bandData.kDist[ik].toFixed(6),
        bandData.ksCart[ik][0].toFixed(6),
        bandData.ksCart[ik][1].toFixed(6),
        bandData.ksCart[ik][2].toFixed(6)
      ];
      for (let b = 0; b < bandData.nBands; b++) row.push(bandData.bands[b][ik].toFixed(6));
      if (bandData.spinful) {
        for (let b = 0; b < bandData.nBands; b++) row.push(bandData.spinZ[b][ik].toFixed(5));
      }
      rows.push(row.join(","));
    }
    downloadBlob(rows.join("\n"), filename || "tb_bands.csv", "text/csv;charset=utf-8");
  }

  function exportDosCSV(dosData, filename) {
    const hdr = ["Energy_eV", "Total_DOS"].concat(dosData.orbNames.map(n => `PDOS_${n}`));
    const rows = [hdr.join(",")];
    for (let i = 0; i < dosData.gridE.length; i++) {
      const row = [dosData.gridE[i].toFixed(6), dosData.totalDos[i].toFixed(6)];
      dosData.orbNames.forEach(n => row.push(dosData.pdos[n][i].toFixed(6)));
      rows.push(row.join(","));
    }
    downloadBlob(rows.join("\n"), filename || "tb_dos_pdos.csv", "text/csv;charset=utf-8");
  }

  async function copyCanvasHD(canvas) {
    if (!canvas) return false;
    try {
      const blob = await new Promise(res => canvas.toBlob(res, "image/png"));
      if (navigator.clipboard && window.ClipboardItem && blob) {
        await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
        return true;
      }
    } catch (_) {}
    return false;
  }

  global.TB_PLOTS = {
    DEFAULT_FORMAT,
    ORB_PALETTE,
    renderLattice3D,
    renderBandPlot,
    render2DSurface,
    renderDosPlot,
    generateBandSVG,
    downloadBlob,
    exportBandCSV,
    exportDosCSV,
    copyCanvasHD
  };
})(typeof window !== "undefined" ? window : globalThis);
