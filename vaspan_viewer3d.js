// ============================================================================
// VaspAn — Exact CastAn / VESTA-Grade 3D Crystal Workbench Engine (v398)
// 1:1 Visual Parity with CastAn's VESTA 3D Renderer + VASP-Native Overlays:
//   • Exact VESTA CPK Element Colors & Cordero (2008) Covalent Radii
//   • 96x96 Pre-Cached Glossy Phong Sphere Sprites (Materials Studio / VESTA)
//   • 3D Phong-Shaded Cylindrical Half-Bonds with Trim & Depth Sorting
//   • 2-Step Complete Periodic Boundary Topology + isVestaChemicalBond + Orphan Pruner
//   • Exact 2D Projected Bounding-Box Auto-Fit Centering & VESTA Orientation Presets
//   • Depth-Sorted Unit Cell Box Edges & Lambertian-Shaded Coordination Polyhedra
//   • 3D Cylindrical VESTA Axis Triad (a, b, c) with Origin Cap Spheres
//   • Selective Dynamics, Magnetic Spin Arrows, Force Vectors, CHGCAR Δρ Clouds/WebGL
// ============================================================================

(function (global) {
  "use strict";

  // Exact CastAn VESTA CPK Element Color Table
  const VESTA_CPK_COLORS = {
    H: "#e5e7eb", He: "#d9ffff", Li: "#cc80ff", Be: "#a3e635", B: "#f49797",
    C: "#52525b", N: "#3050f8", O: "#e52b2b", F: "#84cc16", Ne: "#b3e3f5",
    Na: "#ab5cf2", Mg: "#65d41a", Al: "#b8a3a3", Si: "#8c9ec9", P: "#a376a8",
    S: "#e5c100", Cl: "#22c55e", Ar: "#80d1e3", K: "#8f40d4", Ca: "#38b000",
    Sc: "#cbd5e1", Ti: "#9ca3af", V: "#8b92a1", Cr: "#7b8ec7", Mn: "#9c7ac7",
    Fe: "#d96b38", Co: "#e67391", Ni: "#44bd55", Cu: "#c87b33", Zn: "#7d80b0",
    Ga: "#c28f8f", Ge: "#668f8f", As: "#b67ce0", Se: "#e88c1e", Br: "#a62929",
    Kr: "#5cb8d1", Rb: "#702eb0", Sr: "#16a34a", Y: "#67d7e0", Zr: "#6bc5cf",
    Nb: "#62b5be", Mo: "#7c5ba6", Tc: "#3b9e9e", Ru: "#248f8f", Rh: "#0a7d8c",
    Pd: "#006985", Ag: "#b8c0cc", Cd: "#e5b869", In: "#a67573", Sn: "#668080",
    Sb: "#9e63b5", Te: "#c87528", I: "#940094", Xe: "#429eb0", Cs: "#57178f",
    Ba: "#16a34a", La: "#5cc8f5", Ce: "#e5d98a", Hf: "#4dc2ff", Ta: "#4da6ff",
    W: "#2194d6", Re: "#267dab", Os: "#266696", Ir: "#175487", Pt: "#c4c9d9",
    Au: "#eab308", Hg: "#a8a8c0", Pb: "#575961", Bi: "#9e4fb5"
  };

  // Exact Cordero (2008) & Pyykko Crystallographic Covalent Radii (Angstrom)
  const CRYSTAL_COV_RADII = {
    H: 0.31, He: 0.28, Li: 1.28, Be: 0.96, B: 0.84, C: 0.76, N: 0.71, O: 0.66, F: 0.57, Ne: 0.58,
    Na: 1.66, Mg: 1.41, Al: 1.21, Si: 1.11, P: 1.07, S: 1.05, Cl: 1.02, Ar: 1.06,
    K: 2.03, Ca: 1.76, Sc: 1.70, Ti: 1.60, V: 1.53, Cr: 1.39, Mn: 1.39, Fe: 1.32, Co: 1.26, Ni: 1.24, Cu: 1.32, Zn: 1.22,
    Ga: 1.22, Ge: 1.20, As: 1.19, Se: 1.20, Br: 1.20, Kr: 1.16,
    Rb: 2.20, Sr: 1.95, Y: 1.90, Zr: 1.75, Nb: 1.64, Mo: 1.54, Tc: 1.47, Ru: 1.46, Rh: 1.42, Pd: 1.39, Ag: 1.45, Cd: 1.44,
    In: 1.42, Sn: 1.39, Sb: 1.39, Te: 1.38, I: 1.39, Xe: 1.40,
    Cs: 2.44, Ba: 2.15, La: 2.07, Ce: 2.04, Hf: 1.75, Ta: 1.70, W: 1.62, Re: 1.51, Os: 1.44, Ir: 1.41, Pt: 1.36, Au: 1.36, Hg: 1.32,
    Tl: 1.45, Pb: 1.46, Bi: 1.48
  };

  const VESTA_POLYHEDRAL_CENTERS = new Set([
    "Mo", "W", "Ti", "V", "Cr", "Mn", "Fe", "Co", "Ni", "Cu", "Zn",
    "Si", "Al", "Ga", "Ge", "Sn", "Zr", "Nb", "Hf", "Ta", "Ru", "Rh", "Pd", "Pt", "Mg", "Ca"
  ]);

  const CRYSTAL_TRANSITION_METALS = new Set([
    "Sc", "Y", "La", "Ce", "Pr", "Nd", "Sm", "Eu", "Gd", "Tb", "Dy", "Ho", "Er", "Tm", "Yb", "Lu",
    "Ti", "Zr", "Hf", "V", "Nb", "Ta", "Cr", "Mo", "W", "Mn", "Tc", "Re",
    "Fe", "Ru", "Os", "Co", "Rh", "Ir", "Ni", "Pd", "Pt", "Cu", "Ag", "Au", "Zn", "Cd", "Hg"
  ]);

  const CRYSTAL_ALKALI_GUESTS = new Set(["Li", "Na", "K", "Rb", "Cs"]);

  const VESTA_CATION_SET = new Set([
    "Li", "Na", "K", "Rb", "Cs", "Be", "Mg", "Ca", "Sr", "Ba",
    ...CRYSTAL_TRANSITION_METALS,
    "Al", "Ga", "In", "Tl", "Si", "Ge", "Sn", "Pb", "Sb", "Bi"
  ]);

  const VESTA_ANION_SET = new Set([
    "H", "B", "C", "N", "O", "F", "P", "S", "Cl", "As", "Se", "Br", "Te", "I"
  ]);

  function cleanEl(raw) {
    const s = String(raw || "X").trim().replace(/[^A-Za-z]/g, "");
    if (!s) return "X";
    return s[0].toUpperCase() + s.slice(1).toLowerCase();
  }

  function getVestaColor(el) {
    const c = cleanEl(el);
    if (VESTA_CPK_COLORS[c]) return VESTA_CPK_COLORS[c];
    if (typeof global.getVestaElementColor === "function") return global.getVestaElementColor(c);
    if (global.VASPAN_PAW_DATA) return global.VASPAN_PAW_DATA.getPawInfo(c).color;
    return "#3b82f6";
  }

  function getCovRadius(el) {
    const c = cleanEl(el);
    if (CRYSTAL_COV_RADII[c]) return CRYSTAL_COV_RADII[c];
    if (global.VASPAN_PAW_DATA) return global.VASPAN_PAW_DATA.getPawInfo(c).covR;
    return 1.20;
  }

  // Exact CastAn Chemical Bonding Classifier (suppresses spurious TM-TM/TM-Si spokes while keeping real covalent dimers)
  function isVestaChemicalBond(el1, el2, dist, cutoffFactor, hasBothCationAndAnion, elSet = null) {
    if (dist <= 0.45) return false;
    const tol = Number(cutoffFactor) || 1.15;
    const r1 = getCovRadius(el1);
    const r2 = getCovRadius(el2);
    const sumR = r1 + r2;
    const maxAllowed = Math.min(3.35, sumR * tol);
    if (dist > maxAllowed) return false;

    const isAlk1 = CRYSTAL_ALKALI_GUESTS.has(el1), isAlk2 = CRYSTAL_ALKALI_GUESTS.has(el2);
    const isTM1 = CRYSTAL_TRANSITION_METALS.has(el1), isTM2 = CRYSTAL_TRANSITION_METALS.has(el2);
    const isA1 = VESTA_ANION_SET.has(el1), isA2 = VESTA_ANION_SET.has(el2);

    const isLargeASite1 = (el1 === "K" || el1 === "Rb" || el1 === "Cs" || el1 === "Ba" || el1 === "Sr");
    const isLargeASite2 = (el2 === "K" || el2 === "Rb" || el2 === "Cs" || el2 === "Ba" || el2 === "Sr");
    if ((isAlk1 || isAlk2 || isLargeASite1 || isLargeASite2) && elSet) {
      const hasTM = [...elSet].some(e => CRYSTAL_TRANSITION_METALS.has(e));
      if (hasTM && (isLargeASite1 || isLargeASite2) && tol <= 1.22) return false;
      if ((isAlk1 && isTM2) || (isAlk2 && isTM1)) return false;
    }

    if (hasBothCationAndAnion) {
      if (isTM1 && isTM2) return false;
      const isSemi1 = (el1 === "Si" || el1 === "Ge" || el1 === "Al" || el1 === "Ga");
      const isSemi2 = (el2 === "Si" || el2 === "Ge" || el2 === "Al" || el2 === "Ga");
      if ((isTM1 && isSemi2) || (isTM2 && isSemi1)) return false;
      if (isA1 && isA2) return dist <= sumR * Math.min(tol, 1.12);
    }
    return true;
  }

  // ---- Vector & 3x3 Rotation Matrix Utilities (Exact CastAn Math) ----
  function vecNorm(v) {
    const len = Math.hypot(v[0], v[1], v[2]) || 1.0;
    return [v[0] / len, v[1] / len, v[2] / len];
  }

  function vecCross(u, v) {
    return [
      u[1] * v[2] - u[2] * v[1],
      u[2] * v[0] - u[0] * v[2],
      u[0] * v[1] - u[1] * v[0]
    ];
  }

  function vecDot(u, v) {
    return u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
  }

  function mat3Mul(A, B) {
    const out = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
    for (let i = 0; i < 3; i++)
      for (let j = 0; j < 3; j++)
        out[i][j] = A[i][0] * B[0][j] + A[i][1] * B[1][j] + A[i][2] * B[2][j];
    return out;
  }

  function rotScreenAxis(axis, deg) {
    const r = (deg * Math.PI) / 180.0;
    const c = Math.cos(r), s = Math.sin(r);
    if (axis === "x") return [[1, 0, 0], [0, c, -s], [0, s, c]];
    if (axis === "y") return [[c, 0, s], [0, 1, 0], [-s, 0, c]];
    return [[c, -s, 0], [s, c, 0], [0, 0, 1]];
  }

  function computeVestaOrientationMatrix(preset, vecs) {
    const [aVec, bVec, cVec] = vecs || [[6.594, 0, 0], [0, 6.594, 0], [0, 0, 25.151]];
    const aHat = vecNorm(aVec);
    const bHat = vecNorm(bVec);
    const cHat = vecNorm(cVec);
    const aStar = vecNorm(vecCross(bVec, cVec));
    const bStar = vecNorm(vecCross(cVec, aVec));
    const cStar = vecNorm(vecCross(aVec, bVec));

    let vOut = aHat;
    let uRef = cHat;
    const p = String(preset || "a").toLowerCase();

    if (p === "a" || p === "side") { vOut = aHat; uRef = cHat; }
    else if (p === "b" || p === "front") { vOut = bHat; uRef = cHat; }
    else if (p === "c" || p === "top") { vOut = cHat; uRef = bHat; }
    else if (p === "a*" || p === "a_star") { vOut = aStar; uRef = cHat; }
    else if (p === "b*" || p === "b_star") { vOut = bStar; uRef = cHat; }
    else if (p === "c*" || p === "c_star") { vOut = cStar; uRef = bHat; }
    else {
      // Standard CastAn 3D Isometric view: 'a' view gently tilted y:-24°, x:+16°
      const baseR = computeVestaOrientationMatrix("a", vecs);
      const tiltY = rotScreenAxis("y", -24);
      const tiltX = rotScreenAxis("x", 16);
      return mat3Mul(tiltX, mat3Mul(tiltY, baseR));
    }

    const ez = vecNorm(vOut);
    const dotUR = vecDot(uRef, ez);
    let uPerp = [uRef[0] - dotUR * ez[0], uRef[1] - dotUR * ez[1], uRef[2] - dotUR * ez[2]];
    if (Math.hypot(...uPerp) < 1e-6) {
      uPerp = Math.abs(ez[2]) < 0.9 ? [0, 0, 1] : [0, 1, 0];
    }
    const ey = vecNorm(uPerp);
    const ex = vecNorm(vecCross(ey, ez));
    return [ex, ey, ez];
  }

  // ---- Color Shading Utilities (Matches CastAn lightenColor / darkenColor) ----
  function hexToRgb(hex) {
    const h = String(hex || "#94a3b8").replace("#", "");
    const full = h.length === 3 ? h.split("").map(c => c + c).join("") : h;
    const n = parseInt(full, 16) || 0x94a3b8;
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function rgbToHex(r, g, b) {
    const cl = v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0");
    return `#${cl(r)}${cl(g)}${cl(b)}`;
  }

  function lightenHex(hex, amount) {
    const [r, g, b] = hexToRgb(hex);
    return rgbToHex(r + (255 - r) * amount, g + (255 - g) * amount, b + (255 - b) * amount);
  }

  function darkenHex(hex, amount) {
    const [r, g, b] = hexToRgb(hex);
    const f = Math.max(0, 1 - amount);
    return rgbToHex(r * f, g * f, b * f);
  }

  // ---- Ultra-Fine 256x256 Pre-Cached Glossy Phong Sphere Sprites + Vector Fallback ----
  const _SPHERE_CACHE = new Map();

  function paintGlossySphereVector(ctx, cx, cy, r, colorHex, isFixed) {
    const peakCol  = lightenHex(colorHex, 0.62);
    const lightCol = lightenHex(colorHex, 0.42);
    const midDark  = darkenHex(colorHex, 0.22);
    const deepDark = darkenHex(colorHex, 0.46);

    const grad = ctx.createRadialGradient(cx - r * 0.34, cy - r * 0.34, r * 0.03, cx, cy, r);
    grad.addColorStop(0.00, "#ffffff");
    grad.addColorStop(0.11, peakCol);
    grad.addColorStop(0.24, lightCol);
    grad.addColorStop(0.56, colorHex);
    grad.addColorStop(0.84, midDark);
    grad.addColorStop(1.00, deepDark);

    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();

    // Subtle ambient rim reflection on lower-right hemisphere
    const rimGrad = ctx.createRadialGradient(cx + r * 0.34, cy + r * 0.36, r * 0.08, cx, cy, r);
    rimGrad.addColorStop(0.00, "rgba(255, 255, 255, 0.16)");
    rimGrad.addColorStop(0.52, "rgba(255, 255, 255, 0.0)");
    rimGrad.addColorStop(1.00, "rgba(0, 0, 0, 0.0)");
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = rimGrad;
    ctx.fill();

    // Ultra-clean smooth contour outline (proportional to sphere radius)
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.lineWidth = isFixed ? Math.max(2.0, r * 0.105) : Math.max(0.75, r * 0.038);
    ctx.strokeStyle = isFixed ? "#ea580c" : "rgba(15, 23, 42, 0.42)";
    ctx.stroke();
  }

  function getCachedSphereSprite(colorHex, isFixed) {
    const key = `va399_${colorHex}_${isFixed ? 1 : 0}`;
    if (_SPHERE_CACHE.has(key)) return _SPHERE_CACHE.get(key);
    const sz = 256; // 7.1x more pixels than 96x96; exact 128/112 == 48/42 ratio!
    const off = document.createElement("canvas");
    off.width = sz;
    off.height = sz;
    const octx = off.getContext("2d");
    octx.imageSmoothingEnabled = true;
    octx.imageSmoothingQuality = "high";
    paintGlossySphereVector(octx, 128, 128, 112, colorHex, isFixed);
    _SPHERE_CACHE.set(key, off);
    return off;
  }

  function drawCrispAtomSphere(ctx, sx, sy, radius, colorHex, isFixed, dpr = 2) {
    // At deep zoom or 4x HD export (physical radius > 105px), draw infinite-resolution vector directly!
    if (radius * dpr > 105) {
      paintGlossySphereVector(ctx, sx, sy, radius, colorHex, isFixed);
      return;
    }
    const sprite = getCachedSphereSprite(colorHex, isFixed);
    const drawR = radius * (128 / 112);
    ctx.drawImage(sprite, sx - drawR, sy - drawR, drawR * 2, drawR * 2);
  }

  // ---- Smooth 6-Stop 3D Cylindrical Phong-Shaded Half-Bond ----
  function drawShadedHalfBondCylinder(ctx, x1, y1, x2, y2, halfWidth, colorHex, isWhite, roundCapAtStart = false) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    if (len < 0.6 || halfWidth < 0.4) return;

    const ux = dx / len, uy = dy / len;
    const nx = -uy, ny = ux;
    const mx = (x1 + x2) * 0.5, my = (y1 + y2) * 0.5;

    const lightBand = lightenHex(colorHex, 0.54);
    const softLit   = lightenHex(colorHex, 0.24);
    const darkEdge  = darkenHex(colorHex, 0.34);
    const deepEdge  = darkenHex(colorHex, 0.50);

    // Align specular highlight consistently toward upper-left light vector (-0.707, -0.707)
    const flip = (nx * -0.707 + ny * -0.707) < 0 ? -1 : 1;
    const gnx = nx * flip, gny = ny * flip;

    const grad = ctx.createLinearGradient(
      mx + gnx * halfWidth, my + gny * halfWidth,
      mx - gnx * halfWidth, my - gny * halfWidth
    );
    grad.addColorStop(0.00, darkEdge);
    grad.addColorStop(0.14, softLit);
    grad.addColorStop(0.27, lightBand);
    grad.addColorStop(0.54, colorHex);
    grad.addColorStop(0.84, darkEdge);
    grad.addColorStop(1.00, deepEdge);

    // 0.55px midpoint overlap avoids hairline seam between half-cylinders
    const ex = x2 + ux * 0.55;
    const ey = y2 + uy * 0.55;

    ctx.beginPath();
    ctx.moveTo(x1 - nx * halfWidth, y1 - ny * halfWidth);
    ctx.lineTo(ex - nx * halfWidth, ey - ny * halfWidth);
    ctx.lineTo(ex + nx * halfWidth, ey + ny * halfWidth);
    ctx.lineTo(x1 + nx * halfWidth, y1 + ny * halfWidth);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();

    if (roundCapAtStart) {
      ctx.beginPath();
      ctx.arc(x1, y1, halfWidth, 0, Math.PI * 2);
      ctx.fillStyle = grad;
      ctx.fill();
    }

    // Fine anti-aliased cylinder silhouette strokes
    ctx.beginPath();
    ctx.moveTo(x1 - nx * halfWidth, y1 - ny * halfWidth);
    ctx.lineTo(ex - nx * halfWidth, ey - ny * halfWidth);
    ctx.moveTo(x1 + nx * halfWidth, y1 + ny * halfWidth);
    ctx.lineTo(ex + nx * halfWidth, ey + ny * halfWidth);
    ctx.strokeStyle = isWhite ? "rgba(15, 23, 42, 0.28)" : "rgba(0, 0, 0, 0.48)";
    ctx.lineWidth = 0.62;
    ctx.stroke();
  }

  // Integer-aligned supersampled HiDPI DPR for ultra-smooth 3D crystal anti-aliasing on all monitors
  function getCrisp3DDpr(cssW, cssH) {
    const sysDpr = window.devicePixelRatio || 1;
    const maxDim = Math.max(1, cssW || 720, cssH || 445);
    const safeCap = Math.max(2, Math.floor(4096 / maxDim));
    let target;
    if (sysDpr <= 1.05) target = 3.0;           // 3x3 exact integer SSAA on 1.0x displays (9x pixels)
    else if (sysDpr < 1.85) target = sysDpr * 2; // 2x2 physical-aligned SSAA (2.5x on 1.25x, 3.0x on 1.5x)
    else target = Math.max(3.0, sysDpr);         // >=3x ultra-crisp on 2x+ Retina/4K
    return Math.min(safeCap, Number(target.toFixed(3)));
  }

  // ---- Exact CastAn 3D Cylindrical VESTA Axis Triad ----
  function drawVestaAxisTriad(ctx, width, height, vecs, R, isWhite) {
    const compact = width < 440;
    const ox = compact ? 54 : 86;
    const oy = height - (compact ? 48 : 64);
    const axisLen = compact ? 34 : 46;
    const [aVec, bVec, cVec] = vecs;
    const axes = [
      { label: "a", unit: vecNorm(aVec), color: "#dc2626", dark: "#7f1d1d" },
      { label: "b", unit: vecNorm(bVec), color: "#16a34a", dark: "#14532d" },
      { label: "c", unit: vecNorm(cVec), color: "#2563eb", dark: "#1e3a8a" }
    ].map(ax => {
      const u = ax.unit;
      return {
        ...ax,
        rx: R[0][0] * u[0] + R[0][1] * u[1] + R[0][2] * u[2],
        ry: R[1][0] * u[0] + R[1][1] * u[1] + R[1][2] * u[2],
        rz: R[2][0] * u[0] + R[2][1] * u[1] + R[2][2] * u[2]
      };
    });

    axes.sort((p, q) => p.rz - q.rz);

    axes.forEach(ax => {
      const tx = ox + ax.rx * axisLen;
      const ty = oy - ax.ry * axisLen;
      const projLen = Math.hypot(tx - ox, ty - oy);

      if (projLen < 7.5) {
        const grad = ctx.createRadialGradient(ox - 2, oy - 2, 1, ox, oy, 7.5);
        grad.addColorStop(0, "#ffffff");
        grad.addColorStop(0.45, ax.color);
        grad.addColorStop(1, ax.dark);
        ctx.beginPath();
        ctx.arc(ox, oy, 7.2, 0, Math.PI * 2);
        ctx.fillStyle = grad;
        ctx.fill();
        ctx.lineWidth = 1.2;
        ctx.strokeStyle = "#1e293b";
        ctx.stroke();

        ctx.font = "bold 11.5px Arial, sans-serif";
        ctx.fillStyle = isWhite ? "#0f172a" : "#f8fafc";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(ax.label, ox, oy);
      } else {
        const ang = Math.atan2(ty - oy, tx - ox);
        const headLen = 12.5;
        const headHalfW = 5.6;
        const shaftEndX = tx - Math.cos(ang) * (headLen * 0.72);
        const shaftEndY = ty - Math.sin(ang) * (headLen * 0.72);

        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(ox, oy);
        ctx.lineTo(shaftEndX, shaftEndY);
        ctx.strokeStyle = ax.dark;
        ctx.lineWidth = 5.4;
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(ox, oy);
        ctx.lineTo(shaftEndX, shaftEndY);
        ctx.strokeStyle = ax.color;
        ctx.lineWidth = 3.8;
        ctx.stroke();

        const bx = tx - Math.cos(ang) * headLen;
        const by = ty - Math.sin(ang) * headLen;
        const px = -Math.sin(ang) * headHalfW;
        const py = Math.cos(ang) * headHalfW;

        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(bx + px, by + py);
        ctx.lineTo(bx - px, by - py);
        ctx.closePath();
        ctx.fillStyle = ax.color;
        ctx.fill();
        ctx.lineWidth = 1.0;
        ctx.strokeStyle = ax.dark;
        ctx.stroke();

        const lx = tx + Math.cos(ang) * 12;
        const ly = ty + Math.sin(ang) * 12;
        ctx.font = "bold 13px Arial, sans-serif";
        ctx.fillStyle = isWhite ? "#0f172a" : "#f8fafc";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(ax.label, lx, ly);
      }
    });
  }

  // ---- Main Viewer Factory ----
  function createViewer3D(canvasEl, callbacks = {}) {
    const state = {
      struct: null,
      rot: null,
      currentAxisPreset: "a",
      zoom: 1.0,
      panX: 0,
      panY: 0,
      tool: "rotate",       // rotate | select | pan | zoom | distance | angle | adsorb | delete
      style: "ball-stick",  // ball-stick | stick | space-fill | polyhedral | wireframe
      projection: "ortho",  // ortho | persp
      bgTheme: "white",     // white | dark
      showModels: true,
      boundaryMode: "complete", // complete | in-cell | asymmetric
      boundary: { xmin: 0, xmax: 1, ymin: 0, ymax: 1, zmin: 0, zmax: 1 },
      showBonds: true,
      showBox: true,
      showLabels: false,
      showAdsorptionSites: false,
      showForces: false,
      showSpins: false,
      showSelDyn: true,
      showChdiffIso: false,
      showChdiffSlice: false,
      chdiffIso: 0.018,
      chdiffStyle: "mesh",  // mesh | shaded | clouds
      atomScale: 1.0,
      bondScale: 1.0,       // Exact CastAn default (1.00x)
      bondFactor: 1.15,
      bondColorMode: "bicolor", // bicolor | uniform
      customColors: {},
      customRadii: {},
      hiddenElements: {},
      selectedIndices: new Set(),
      hoverAtomIdx: -1,
      magmoms: [],
      forces: [],
      adsorptionSites: [],
      chgdiff: null,
      measurements: [],
      measurePick: [],
      drag: null,
      marquee: null,
      projectedAtoms: [],
      lastStats: { atomsCount: 0, unitCellAtoms: 0, bondsCount: 0, polyCount: 0 },
      _topoCacheKey: "",
      _topoCache: null,
      _baseAutoScale: 0,
      _fitScaleKey: "",
      rafId: 0
    };

    const S = global.VASPAN_STRUCT;

    function getElColor(el) {
      const c = cleanEl(el);
      if (state.customColors[c]) return state.customColors[c];
      return getVestaColor(c);
    }

    function getElRadius(el) {
      const c = cleanEl(el);
      const base = getCovRadius(c);
      const mult = state.customRadii[c] != null ? Number(state.customRadii[c]) : 1.0;
      return base * (mult > 0 ? mult : 1.0);
    }

    function invalidateTopology() {
      state._topoCacheKey = "";
      state._fitScaleKey = "";
    }

    function setStructure(struct, opts = {}) {
      state.struct = struct;
      if (opts.magmoms) state.magmoms = opts.magmoms;
      if (opts.forces) state.forces = opts.forces;
      if (opts.chgdiff !== undefined) state.chgdiff = opts.chgdiff;
      if (opts.adsorptionSites) state.adsorptionSites = opts.adsorptionSites;
      if (opts.resetSelection) {
        state.selectedIndices.clear();
        state.measurePick = [];
      }
      invalidateTopology();
      if (struct && struct.lattice && (!state.rot || opts.fit)) {
        state.rot = computeVestaOrientationMatrix(state.currentAxisPreset || "a", struct.lattice);
      }
      if (opts.fit) fitToScreen();
      else scheduleRender();
    }

    function setOption(key, val) {
      state[key] = val;
      if (["showModels", "boundaryMode", "showBonds", "bondFactor", "style", "hiddenElements"].includes(key)) {
        invalidateTopology();
      }
      scheduleRender();
    }

    function setBoundaryRange(xmin, xmax, ymin, ymax, zmin, zmax) {
      state.boundary = {
        xmin: Number(xmin) || 0, xmax: Number(xmax) || 1,
        ymin: Number(ymin) || 0, ymax: Number(ymax) || 1,
        zmin: Number(zmin) || 0, zmax: Number(zmax) || 1
      };
      invalidateTopology();
      scheduleRender();
    }

    function setViewPreset(view) {
      const L = state.struct ? state.struct.lattice : [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
      state.currentAxisPreset = String(view || "a");
      state.rot = computeVestaOrientationMatrix(state.currentAxisPreset, L);
      state.panX = 0;
      state.panY = 0;
      state._fitScaleKey = "";
      scheduleRender();
      if (callbacks.onStatsUpdate) callbacks.onStatsUpdate(state.lastStats);
    }

    function stepRotate(dir, deg = 45) {
      const step = Number(deg) || 45;
      let R;
      if (dir === "up") R = rotScreenAxis("x", -step);
      else if (dir === "down") R = rotScreenAxis("x", step);
      else if (dir === "left") R = rotScreenAxis("y", -step);
      else if (dir === "right") R = rotScreenAxis("y", step);
      else if (dir === "ccw") R = rotScreenAxis("z", step);
      else R = rotScreenAxis("z", -step);
      const cur = state.rot || computeVestaOrientationMatrix("a", state.struct?.lattice);
      state.rot = mat3Mul(R, cur);
      scheduleRender();
    }

    function stepPan(dx, dy, px = 15) {
      const step = Number(px) || 15;
      state.panX += dx * step;
      state.panY += dy * step;
      scheduleRender();
    }

    function stepZoom(dir, pct = 15) {
      const f = 1 + (Number(pct) || 15) / 100;
      state.zoom = Math.max(0.20, Math.min(8.0, state.zoom * (dir > 0 ? f : 1 / f)));
      scheduleRender();
    }

    function fitToScreen() {
      state.zoom = 1.0;
      state.panX = 0;
      state.panY = 0;
      state._fitScaleKey = "";
      scheduleRender();
    }

    function clearSelectionAndMeasurements() {
      state.selectedIndices.clear();
      state.measurements = [];
      state.measurePick = [];
      if (callbacks.onSelectionChange) callbacks.onSelectionChange([]);
      scheduleRender();
    }

    // ---- Exact CastAn 2-Step Complete Boundary Topology + Orphan Pruner ----
    function getOrBuildTopology() {
      const st = state.struct;
      const baseAtoms = st?.atoms || [];
      const L = st?.lattice || [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
      const bnd = state.boundary || { xmin: 0, xmax: 1, ymin: 0, ymax: 1, zmin: 0, zmax: 1 };
      const bMode = state.boundaryMode || "complete";
      const firstAt = baseAtoms[0] ? `${baseAtoms[0].el}_${baseAtoms[0].frac[0].toFixed(4)}_${baseAtoms[0].frac[2].toFixed(4)}` : "0";
      const lastAt = baseAtoms.length ? `${baseAtoms[baseAtoms.length - 1].el}_${baseAtoms[baseAtoms.length - 1].frac[0].toFixed(4)}_${baseAtoms[baseAtoms.length - 1].frac[2].toFixed(4)}` : "0";
      const hiddenKey = Object.keys(state.hiddenElements).filter(k => state.hiddenElements[k]).sort().join(",");
      const key = [
        baseAtoms.length, firstAt, lastAt,
        L[0][0].toFixed(3), L[1][1].toFixed(3), L[2][2].toFixed(3),
        bnd.xmin, bnd.xmax, bnd.ymin, bnd.ymax, bnd.zmin, bnd.zmax,
        state.showModels, bMode, state.showBonds, state.bondFactor, state.style, hiddenKey
      ].join("|");

      if (state._topoCache && state._topoCacheKey === key) return state._topoCache;

      let expandedAtoms = [];
      const eps = 1.5e-3;
      const iMin = Math.floor(bnd.xmin - eps), iMax = Math.ceil(bnd.xmax + eps);
      const jMin = Math.floor(bnd.ymin - eps), jMax = Math.ceil(bnd.ymax + eps);
      const kMin = Math.floor(bnd.zmin - eps), kMax = Math.ceil(bnd.zmax + eps);
      const seenPosKeys = new Set();

      const elSet = new Set(baseAtoms.map(a => cleanEl(a.el)));
      const hasCations = baseAtoms.some(a => VESTA_CATION_SET.has(cleanEl(a.el)));
      const hasAnions = baseAtoms.some(a => VESTA_ANION_SET.has(cleanEl(a.el)));
      const hasBothCA = hasCations && hasAnions;
      const cutoffFactor = Number(state.bondFactor) || 1.15;

      const isAtomFrozen = (at) => Boolean(st.selectiveDynamics && at.sd && (!at.sd[0] || !at.sd[1] || !at.sd[2]));

      if (state.showModels !== false) {
        if (bMode === "asymmetric") {
          baseAtoms.forEach((at, idx) => {
            const el = cleanEl(at.el);
            if (state.hiddenElements[el]) return;
            const u = Number(at.frac[0]) || 0, v = Number(at.frac[1]) || 0, w = Number(at.frac[2]) || 0;
            const [cx, cy, cz] = S.fracToCart(L, [u, v, w]);
            expandedAtoms.push({
              origIdx: idx, el, label: `${el}${idx + 1}`,
              fixed: isAtomFrozen(at),
              sd: at.sd || [true, true, true],
              mag: state.magmoms[idx] ?? at.mag ?? 0,
              force: state.forces[idx] || null,
              frac: [u, v, w], cartX: cx, cartY: cy, cartZ: cz,
              inBox: true, isExternalBondAtom: false, isPrimary: true
            });
          });
        } else {
          // Step 1: All atoms strictly inside [xmin..xmax] x [ymin..ymax] x [zmin..zmax] + face/edge/corner equivalents
          baseAtoms.forEach((at, idx) => {
            const el = cleanEl(at.el);
            if (state.hiddenElements[el]) return;
            const u0 = S.wrapFrac(at.frac[0]), v0 = S.wrapFrac(at.frac[1]), w0 = S.wrapFrac(at.frac[2]);
            for (let da = iMin - 1; da <= iMax + 1; da++) {
              for (let db = jMin - 1; db <= jMax + 1; db++) {
                for (let dc = kMin - 1; dc <= kMax + 1; dc++) {
                  const u = u0 + da, v = v0 + db, w = w0 + dc;
                  if (u >= bnd.xmin - eps && u <= bnd.xmax + eps &&
                      v >= bnd.ymin - eps && v <= bnd.ymax + eps &&
                      w >= bnd.zmin - eps && w <= bnd.zmax + eps) {
                    const pKey = `${el}_${Math.round(u * 500)}_${Math.round(v * 500)}_${Math.round(w * 500)}`;
                    if (seenPosKeys.has(pKey)) continue;
                    seenPosKeys.add(pKey);
                    const [cx, cy, cz] = S.fracToCart(L, [u, v, w]);
                    expandedAtoms.push({
                      origIdx: idx, el, label: `${el}${idx + 1}`,
                      fixed: isAtomFrozen(at),
                      sd: at.sd || [true, true, true],
                      mag: state.magmoms[idx] ?? at.mag ?? 0,
                      force: state.forces[idx] || null,
                      frac: [u, v, w], cartX: cx, cartY: cy, cartZ: cz,
                      inBox: true, isExternalBondAtom: false,
                      isPrimary: (da === 0 && db === 0 && dc === 0)
                    });
                  }
                }
              }
            }
          });

          // Step 2: In "complete" mode, add ALL direct 1st-neighbor bonded partners of inBox atoms
          //         so every boundary bond is cleanly completed symmetrically (exact VESTA / CastAn behavior!)
          if (bMode === "complete" && expandedAtoms.length > 0 && expandedAtoms.length <= 260) {
            const inBoxCount = expandedAtoms.length;
            baseAtoms.forEach((at, idx) => {
              const el = cleanEl(at.el);
              if (state.hiddenElements[el]) return;
              const u0 = S.wrapFrac(at.frac[0]), v0 = S.wrapFrac(at.frac[1]), w0 = S.wrapFrac(at.frac[2]);
              for (let da = iMin - 1; da <= iMax + 1; da++) {
                for (let db = jMin - 1; db <= jMax + 1; db++) {
                  for (let dc = kMin - 1; dc <= kMax + 1; dc++) {
                    const u = u0 + da, v = v0 + db, w = w0 + dc;
                    const pKey = `${el}_${Math.round(u * 500)}_${Math.round(v * 500)}_${Math.round(w * 500)}`;
                    if (seenPosKeys.has(pKey)) continue;
                    const [cx, cy, cz] = S.fracToCart(L, [u, v, w]);
                    let bondedToInBox = false;
                    for (let m = 0; m < inBoxCount; m++) {
                      const inAt = expandedAtoms[m];
                      const dist = Math.hypot(cx - inAt.cartX, cy - inAt.cartY, cz - inAt.cartZ);
                      if (isVestaChemicalBond(inAt.el, el, dist, cutoffFactor, hasBothCA, elSet)) {
                        bondedToInBox = true;
                        break;
                      }
                    }
                    if (bondedToInBox) {
                      seenPosKeys.add(pKey);
                      expandedAtoms.push({
                        origIdx: idx, el, label: `${el}${idx + 1}`,
                        fixed: isAtomFrozen(at),
                        sd: at.sd || [true, true, true],
                        mag: state.magmoms[idx] ?? at.mag ?? 0,
                        force: null,
                        frac: [u, v, w], cartX: cx, cartY: cy, cartZ: cz,
                        inBox: false, isExternalBondAtom: true, isPrimary: false
                      });
                    }
                  }
                }
              }
            });
          }
        }
      }

      // Step 3: Build valid chemical bonds (inBox <-> inBox and inBox <-> external 1st-neighbor)
      let bondPairs = [];
      const adjList = new Map();
      if ((state.showBonds || state.style === "polyhedral" || state.style === "wireframe" || state.style === "stick") && state.style !== "space-fill") {
        for (let i = 0; i < expandedAtoms.length; i++) {
          const a1 = expandedAtoms[i];
          for (let j = i + 1; j < expandedAtoms.length; j++) {
            const a2 = expandedAtoms[j];
            if (a1.isExternalBondAtom && a2.isExternalBondAtom) continue;
            const dist = Math.hypot(a1.cartX - a2.cartX, a1.cartY - a2.cartY, a1.cartZ - a2.cartZ);
            if (isVestaChemicalBond(a1.el, a2.el, dist, cutoffFactor, hasBothCA, elSet)) {
              bondPairs.push({ i, j, dist });
              if (!adjList.has(i)) adjList.set(i, []);
              if (!adjList.has(j)) adjList.set(j, []);
              adjList.get(i).push(j);
              adjList.get(j).push(i);
            }
          }
        }
      }

      // Step 4: Orphan-Pruner Guarantee (never leave unbonded external atoms floating)
      if (bMode === "complete" && expandedAtoms.some(a => a.isExternalBondAtom)) {
        const keepMap = new Map();
        const cleanedAtoms = [];
        expandedAtoms.forEach((a, oldIdx) => {
          if (a.isExternalBondAtom && !(adjList.get(oldIdx) && adjList.get(oldIdx).length > 0)) return;
          keepMap.set(oldIdx, cleanedAtoms.length);
          cleanedAtoms.push(a);
        });
        if (cleanedAtoms.length !== expandedAtoms.length) {
          expandedAtoms = cleanedAtoms;
          bondPairs = bondPairs
            .filter(bp => keepMap.has(bp.i) && keepMap.has(bp.j))
            .map(bp => ({ i: keepMap.get(bp.i), j: keepMap.get(bp.j), dist: bp.dist }));
          adjList.clear();
          bondPairs.forEach(bp => {
            if (!adjList.has(bp.i)) adjList.set(bp.i, []);
            if (!adjList.has(bp.j)) adjList.set(bp.j, []);
            adjList.get(bp.i).push(bp.j);
            adjList.get(bp.j).push(bp.i);
          });
        }
      }

      // Step 5: Coordination Polyhedra Triplets (exact CastAn logic)
      let polyCount = 0;
      const polyTriplets = [];
      expandedAtoms.forEach((centerAt, cIdx) => {
        const neighbors = adjList.get(cIdx) || [];
        if (VESTA_POLYHEDRAL_CENTERS.has(centerAt.el) && neighbors.length >= 3) {
          polyCount++;
          if (state.style === "polyhedral") {
            for (let a = 0; a < neighbors.length; a++) {
              const i1 = neighbors[a], L1 = expandedAtoms[i1];
              for (let b = a + 1; b < neighbors.length; b++) {
                const i2 = neighbors[b], L2 = expandedAtoms[i2];
                const d12 = Math.hypot(L1.cartX - L2.cartX, L1.cartY - L2.cartY, L1.cartZ - L2.cartZ);
                for (let c = b + 1; c < neighbors.length; c++) {
                  const i3 = neighbors[c], L3 = expandedAtoms[i3];
                  const d13 = Math.hypot(L1.cartX - L3.cartX, L1.cartY - L3.cartY, L1.cartZ - L3.cartZ);
                  const d23 = Math.hypot(L2.cartX - L3.cartX, L2.cartY - L3.cartY, L2.cartZ - L3.cartZ);
                  if (d12 <= 4.4 && d13 <= 4.4 && d23 <= 4.4) {
                    polyTriplets.push({ indices: [i1, i2, i3], centerIdx: cIdx, offsetZ: 0 });
                  }
                }
              }
            }
          }
        }
      });

      state._topoCacheKey = key;
      state._topoCache = { expandedAtoms, bondPairs, polyTriplets, polyCount };
      state._fitScaleKey = "";
      return state._topoCache;
    }

    function renderToContext(ctx, width, height, dpr) {
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.lineJoin = "round";
      ctx.lineCap = "round";
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";

      const isWhite = state.bgTheme !== "dark";
      ctx.fillStyle = isWhite ? "#ffffff" : "#0b1120";
      ctx.fillRect(0, 0, width, height);

      const st = state.struct;
      if (!st || !st.atoms || !st.atoms.length) {
        ctx.fillStyle = isWhite ? "#2a1f18" : "#cbd5e1";
        ctx.font = "700 15px Inter, -apple-system, BlinkMacSystemFont, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("No Crystal Structure Loaded", width / 2, height / 2 - 14);
        ctx.fillStyle = isWhite ? "#5c493c" : "#94a3b8";
        ctx.font = "12px Inter, -apple-system, BlinkMacSystemFont, sans-serif";
        ctx.fillText("Mount a VASP folder, drop POSCAR/CONTCAR/CIF, or choose a Demo Project", width / 2, height / 2 + 12, Math.max(200, width - 48));
        ctx.restore();
        return;
      }

      const L = st.lattice;
      if (!state.rot || state.rot.length !== 3) {
        state.rot = computeVestaOrientationMatrix(state.currentAxisPreset || "a", L);
      }
      const R = state.rot;
      const r00 = R[0][0], r01 = R[0][1], r02 = R[0][2];
      const r10 = R[1][0], r11 = R[1][1], r12 = R[1][2];
      const r20 = R[2][0], r21 = R[2][1], r22 = R[2][2];

      const topo = getOrBuildTopology();
      const bnd = state.boundary || { xmin: 0, xmax: 1, ymin: 0, ymax: 1, zmin: 0, zmax: 1 };
      const midU = (bnd.xmin + bnd.xmax) / 2.0;
      const midV = (bnd.ymin + bnd.ymax) / 2.0;
      const midW = (bnd.zmin + bnd.zmax) / 2.0;
      const [centerX, centerY, centerZ] = S.fracToCart(L, [midU, midV, midW]);

      const boxCorners3D = [
        S.fracToCart(L, [0, 0, 0]), S.fracToCart(L, [1, 0, 0]),
        S.fracToCart(L, [0, 1, 0]), S.fracToCart(L, [0, 0, 1]),
        S.fracToCart(L, [1, 1, 0]), S.fracToCart(L, [1, 0, 1]),
        S.fracToCart(L, [0, 1, 1]), S.fracToCart(L, [1, 1, 1])
      ];

      // Exact CastAn Smart 2D Projected Bounding-Box Auto-Fit (rock-steady during rotation!)
      const fitKey = `${state._topoCacheKey}|${state.currentAxisPreset}|${width}x${height}`;
      if (!state._baseAutoScale || state._fitScaleKey !== fitKey) {
        let maxAbsX = 2.0, maxAbsY = 2.0;
        const considerPt = (px, py, pz, padA = 0.0) => {
          const xr = px - centerX, yr = py - centerY, zr = pz - centerZ;
          const rx = Math.abs(r00 * xr + r01 * yr + r02 * zr) + padA;
          const ry = Math.abs(r10 * xr + r11 * yr + r12 * zr) + padA;
          if (rx > maxAbsX) maxAbsX = rx;
          if (ry > maxAbsY) maxAbsY = ry;
        };
        boxCorners3D.forEach(c => considerPt(c[0], c[1], c[2], 0.35));
        topo.expandedAtoms.forEach(a => considerPt(a.cartX, a.cartY, a.cartZ, 0.85));
        const scaleX = (width * 0.43) / maxAbsX;
        const scaleY = (height * 0.42) / maxAbsY;
        state._baseAutoScale = Math.max(4.5, Math.min(scaleX, scaleY, 68.0));
        state._fitScaleKey = fitKey;
      }
      const autoScale = state._baseAutoScale * (Number(state.zoom) || 1.0);
      const halfW = width / 2 + state.panX;
      const halfH = height / 2 + state.panY;

      function project(x, y, z) {
        const xr = x - centerX, yr = y - centerY, zr = z - centerZ;
        const rx = r00 * xr + r01 * yr + r02 * zr;
        const ry = r10 * xr + r11 * yr + r12 * zr;
        const rz = r20 * xr + r21 * yr + r22 * zr;
        const persp = state.projection === "persp" ? (48 / Math.max(6, 48 - rz)) : 1.0;
        return {
          sx: halfW + rx * autoScale * persp,
          sy: halfH - ry * autoScale * persp,
          sz: rz,
          s: autoScale * persp
        };
      }

      const atomScale = Number(state.atomScale) || 1.0;
      const bondWidthScale = Number(state.bondScale) || 1.0;

      // Exact CastAn Materials Studio / VESTA proportional stick & ball radii
      const stickHalfW = state.style === "stick"
        ? Math.max(1.2, Math.min(12.0, autoScale * 0.175 * bondWidthScale))
        : Math.max(0.75, Math.min(8.5, autoScale * 0.115 * bondWidthScale));

      const projectedAtoms = new Array(topo.expandedAtoms.length);
      state.projectedAtoms = [];
      for (let i = 0; i < topo.expandedAtoms.length; i++) {
        const at = topo.expandedAtoms[i];
        const p = project(at.cartX, at.cartY, at.cartZ);
        const covR = getElRadius(at.el);
        let radius;
        if (state.style === "space-fill") {
          radius = Math.max(4.5, Math.min(64.0, covR * p.s * 0.84 * atomScale));
        } else if (state.style === "stick") {
          radius = stickHalfW * 1.04;
        } else if (state.style === "wireframe") {
          radius = 2.4;
        } else {
          radius = Math.max(stickHalfW * 1.18, 2.2, Math.min(36.0, covR * p.s * 0.34 * atomScale));
        }
        const pa = { ...at, sx: p.sx, sy: p.sy, sz: p.sz, radius, color: getElColor(at.el) };
        projectedAtoms[i] = pa;
        state.projectedAtoms.push({ origIdx: at.origIdx, x: p.sx, y: p.sy, z: p.sz, r: Math.max(radius, 8), el: at.el });
      }

      const drawItems = [];

      // 1) Depth-sorted Unit Cell Box Edges (Exact CastAn subtle translucent back/front edges!)
      if (state.showBox) {
        const corners = boxCorners3D.map(pt => project(pt[0], pt[1], pt[2]));
        const edgeIndices = [[0, 1], [0, 2], [0, 3], [1, 4], [2, 4], [1, 5], [3, 5], [2, 6], [3, 6], [4, 7], [5, 7], [6, 7]];
        for (let e = 0; e < edgeIndices.length; e++) {
          const [i, j] = edgeIndices[e];
          const p1 = corners[i], p2 = corners[j];
          const midZ = (p1.sz + p2.sz) * 0.5;
          drawItems.push({ type: "box_edge", sz: midZ, data: { p1, p2, isFront: midZ >= 0 } });
        }
      }

      // 2) Optional 2D Volumetric Slice in Cell (CHGCAR)
      if (state.showChdiffSlice && state.chgdiff && state.chgdiff.data) {
        const g = state.chgdiff;
        const iy = Math.floor(g.ngy * 0.5);
        const isoMax = Math.max(0.005, state.chdiffIso * 2.5);
        const stepX = Math.max(1, Math.floor(g.ngx / 14));
        const stepZ = Math.max(1, Math.floor(g.ngz / 20));
        for (let iz = 0; iz < g.ngz - stepZ; iz += stepZ) {
          for (let ix = 0; ix < g.ngx - stepX; ix += stepX) {
            const v = g.data[ix + g.ngx * (iy + g.ngy * iz)];
            const t = Math.max(-1, Math.min(1, v / isoMax));
            if (Math.abs(t) < 0.08) continue;
            const p0 = project(...S.fracToCart(L, [ix / g.ngx, 0.5, iz / g.ngz]));
            const p1 = project(...S.fracToCart(L, [(ix + stepX) / g.ngx, 0.5, iz / g.ngz]));
            const p2 = project(...S.fracToCart(L, [(ix + stepX) / g.ngx, 0.5, (iz + stepZ) / g.ngz]));
            const p3 = project(...S.fracToCart(L, [ix / g.ngx, 0.5, (iz + stepZ) / g.ngz]));
            const col = t > 0 ? `rgba(245,158,11,${(Math.abs(t) * 0.45).toFixed(2)})` : `rgba(14,165,233,${(Math.abs(t) * 0.45).toFixed(2)})`;
            drawItems.push({ type: "slice_quad", sz: (p0.sz + p1.sz + p2.sz + p3.sz) * 0.25 - 0.05, data: { pts: [p0, p1, p2, p3], col } });
          }
        }
      }

      // 3) Optional 3D Volumetric Δρ Electron Clouds (CHGCAR Isosurface)
      if (state.showChdiffIso && state.chgdiff && state.chgdiff.data) {
        const g = state.chgdiff;
        const iso = Math.max(0.0005, Number(state.chdiffIso) || 0.018);
        const sx = Math.max(1, Math.floor(g.ngx / 14));
        const sy = Math.max(1, Math.floor(g.ngy / 14));
        const sz = Math.max(1, Math.floor(g.ngz / 20));
        for (let iz = 0; iz < g.ngz; iz += sz) {
          for (let iy = 0; iy < g.ngy; iy += sy) {
            for (let ix = 0; ix < g.ngx; ix += sx) {
              const v = g.data[ix + g.ngx * (iy + g.ngy * iz)];
              if (Math.abs(v) < iso) continue;
              const p = project(...S.fracToCart(L, [ix / g.ngx, iy / g.ngy, iz / g.ngz]));
              const rad = Math.max(3, Math.min(20, 0.28 * p.s * (state.chdiffStyle === "clouds" ? 1.45 : 1.08)));
              drawItems.push({ type: "chdiff_lobe", sz: p.sz, data: { sx: p.sx, sy: p.sy, rad, pos: v > 0 } });
            }
          }
        }
      }

      // 4) Lambertian-Shaded Coordination Polyhedra (Exact CastAn Lighting)
      if (state.style === "polyhedral") {
        for (let p = 0; p < topo.polyTriplets.length; p++) {
          const t = topo.polyTriplets[p];
          const p0 = projectedAtoms[t.indices[0]], p1 = projectedAtoms[t.indices[1]], p2 = projectedAtoms[t.indices[2]];
          const ux = p1.sx - p0.sx, uy = p1.sy - p0.sy, uz = (p1.sz - p0.sz) * autoScale;
          const vx = p2.sx - p0.sx, vy = p2.sy - p0.sy, vz = (p2.sz - p0.sz) * autoScale;
          const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
          const nLen = Math.hypot(nx, ny, nz) || 1;
          const ndotl = Math.abs((nx * -0.35 + ny * -0.45 + nz * 0.82) / nLen);
          drawItems.push({
            type: "poly",
            sz: (p0.sz + p1.sz + p2.sz) / 3 + t.offsetZ,
            data: { pts: [p0, p1, p2], color: projectedAtoms[t.centerIdx].color, shade: ndotl }
          });
        }
      }

      // 5) Half-Bond Depth-Sorted 3D Cylindrical Sticks (Exact CastAn Rendering!)
      const uniformStick = (state.bondColorMode === "uniform");
      const uniformColor = isWhite ? "#94a3b8" : "#cbd5e1";

      if ((state.showBonds || state.style === "wireframe" || state.style === "stick") && state.style !== "space-fill") {
        for (let b = 0; b < topo.bondPairs.length; b++) {
          const bp = topo.bondPairs[b];
          const a1 = projectedAtoms[bp.i], a2 = projectedAtoms[bp.j];
          const mx = (a1.sx + a2.sx) * 0.5;
          const my = (a1.sy + a2.sy) * 0.5;
          const dx = a2.sx - a1.sx, dy = a2.sy - a1.sy;
          const segLen = Math.hypot(dx, dy);
          if (segLen < 0.8) continue;

          const ux = dx / segLen, uy = dy / segLen;
          const trim1 = (state.style === "ball-stick" || state.style === "polyhedral") ? Math.min(a1.radius * 0.52, segLen * 0.35) : 0;
          const trim2 = (state.style === "ball-stick" || state.style === "polyhedral") ? Math.min(a2.radius * 0.52, segLen * 0.35) : 0;

          const s1x = a1.sx + ux * trim1, s1y = a1.sy + uy * trim1;
          const s2x = a2.sx - ux * trim2, s2y = a2.sy - uy * trim2;

          drawItems.push({
            type: "half_bond",
            sz: 0.68 * a1.sz + 0.32 * a2.sz - 0.04,
            data: { x1: s1x, y1: s1y, x2: mx, y2: my, color: uniformStick ? uniformColor : a1.color, roundCap: state.style === "stick" }
          });
          drawItems.push({
            type: "half_bond",
            sz: 0.32 * a1.sz + 0.68 * a2.sz - 0.04,
            data: { x1: s2x, y1: s2y, x2: mx, y2: my, color: uniformStick ? uniformColor : a2.color, roundCap: state.style === "stick" }
          });
        }
      }

      // 6) Atoms
      for (let i = 0; i < projectedAtoms.length; i++) {
        drawItems.push({ type: "atom", sz: projectedAtoms[i].sz, data: projectedAtoms[i] });
      }

      // 7) Adsorption Candidate Sites
      if (state.showAdsorptionSites && state.adsorptionSites.length) {
        state.adsorptionSites.forEach(site => {
          const baseXY = S.fracToCart(L, [site.u, site.v, 0]);
          const p = project(baseXY[0], baseXY[1], site.zRef + 1.65);
          drawItems.push({ type: "site", sz: p.sz + 0.2, data: { sx: p.sx, sy: p.sy } });
        });
      }

      drawItems.sort((a, b) => a.sz - b.sz);

      // Paint back-to-front
      const mBox = (state.marquee && state.drag && state.drag.moved) ? state.marquee : null;
      for (let idx = 0; idx < drawItems.length; idx++) {
        const item = drawItems[idx];
        if (item.type === "box_edge") {
          const { p1, p2, isFront } = item.data;
          ctx.beginPath();
          ctx.moveTo(p1.sx, p1.sy);
          ctx.lineTo(p2.sx, p2.sy);
          ctx.strokeStyle = isWhite
            ? (isFront ? "rgba(51, 65, 85, 0.72)" : "rgba(100, 116, 139, 0.42)")
            : (isFront ? "rgba(203, 213, 225, 0.55)" : "rgba(148, 163, 184, 0.28)");
          ctx.lineWidth = isFront ? 1.15 : 0.95;
          ctx.stroke();
        } else if (item.type === "slice_quad") {
          const { pts, col } = item.data;
          ctx.beginPath();
          ctx.moveTo(pts[0].sx, pts[0].sy); ctx.lineTo(pts[1].sx, pts[1].sy);
          ctx.lineTo(pts[2].sx, pts[2].sy); ctx.lineTo(pts[3].sx, pts[3].sy);
          ctx.closePath(); ctx.fillStyle = col; ctx.fill();
        } else if (item.type === "chdiff_lobe") {
          const { sx, sy, rad, pos } = item.data;
          const grad = ctx.createRadialGradient(sx - rad * 0.25, sy - rad * 0.25, rad * 0.1, sx, sy, rad);
          if (pos) {
            grad.addColorStop(0, "rgba(254,240,138,0.68)");
            grad.addColorStop(0.6, "rgba(245,158,11,0.34)");
            grad.addColorStop(1, "rgba(217,119,6,0.02)");
          } else {
            grad.addColorStop(0, "rgba(186,230,253,0.68)");
            grad.addColorStop(0.6, "rgba(14,165,233,0.34)");
            grad.addColorStop(1, "rgba(3,105,161,0.02)");
          }
          ctx.beginPath(); ctx.arc(sx, sy, rad, 0, Math.PI * 2); ctx.fillStyle = grad; ctx.fill();
          if (state.chdiffStyle === "mesh") {
            ctx.strokeStyle = pos ? "rgba(180,83,9,0.22)" : "rgba(2,132,199,0.22)";
            ctx.lineWidth = 0.7; ctx.stroke();
          }
        } else if (item.type === "poly") {
          const { pts, color, shade } = item.data;
          const shadedCol = shade > 0.55
            ? lightenHex(color, (shade - 0.55) * 0.45)
            : (shade < 0.45 ? darkenHex(color, (0.45 - shade) * 0.35) : color);
          ctx.beginPath();
          ctx.moveTo(pts[0].sx, pts[0].sy); ctx.lineTo(pts[1].sx, pts[1].sy); ctx.lineTo(pts[2].sx, pts[2].sy);
          ctx.closePath();
          ctx.save();
          ctx.globalAlpha = 0.34 + 0.20 * shade;
          ctx.fillStyle = shadedCol;
          ctx.fill();
          ctx.restore();
          ctx.strokeStyle = isWhite ? "rgba(51, 65, 85, 0.42)" : "rgba(226, 232, 240, 0.35)";
          ctx.lineWidth = 0.85;
          ctx.stroke();
        } else if (item.type === "half_bond") {
          const hb = item.data;
          if (state.style === "wireframe") {
            ctx.beginPath();
            ctx.moveTo(hb.x1, hb.y1); ctx.lineTo(hb.x2, hb.y2);
            ctx.strokeStyle = hb.color; ctx.lineWidth = 1.7; ctx.lineCap = "round"; ctx.stroke();
          } else {
            drawShadedHalfBondCylinder(ctx, hb.x1, hb.y1, hb.x2, hb.y2, stickHalfW, hb.color, isWhite, hb.roundCap);
          }
        } else if (item.type === "atom") {
          const a = item.data;
          const isSel = state.selectedIndices.has(a.origIdx);
          const isHov = state.hoverAtomIdx === a.origIdx;
          const inMarquee = mBox
            ? (a.sx >= Math.min(mBox.x0, mBox.x1) && a.sx <= Math.max(mBox.x0, mBox.x1) &&
               a.sy >= Math.min(mBox.y0, mBox.y1) && a.sy <= Math.max(mBox.y0, mBox.y1))
            : false;

          if (isSel) {
            ctx.beginPath();
            ctx.arc(a.sx, a.sy, a.radius + 4.5, 0, Math.PI * 2);
            ctx.fillStyle = "rgba(250, 204, 21, 0.38)";
            ctx.fill();
            ctx.lineWidth = 2.2;
            ctx.strokeStyle = "#eab308";
            ctx.stroke();
          } else if (inMarquee || isHov) {
            ctx.beginPath();
            ctx.arc(a.sx, a.sy, a.radius + 3.5, 0, Math.PI * 2);
            ctx.fillStyle = "rgba(37, 99, 235, 0.22)";
            ctx.fill();
            ctx.lineWidth = 1.8;
            ctx.strokeStyle = "#2563eb";
            ctx.stroke();
          }

          // Ultra-Fine 256x256 Glossy Phong Sphere (or direct vector at high zoom/4x HD)
          drawCrispAtomSphere(ctx, a.sx, a.sy, a.radius, a.color, state.showSelDyn && a.fixed, dpr);

          // Magnetic Spin Arrow (exact CastAn styling)
          if (state.showSpins && Math.abs(a.mag) >= 0.04) {
            const sVal = Number(a.mag);
            const dir = sVal >= 0 ? 1 : -1;
            const lenA = Math.min(3.2, Math.max(1.05, 0.85 + Math.abs(sVal) * 1.15));
            const pTail = project(a.cartX, a.cartY, a.cartZ - dir * lenA * 0.35);
            const pTip  = project(a.cartX, a.cartY, a.cartZ + dir * lenA * 0.85);
            const col = dir > 0 ? "#dc2626" : "#2563eb";
            ctx.save();
            ctx.beginPath();
            ctx.moveTo(pTail.sx, pTail.sy); ctx.lineTo(pTip.sx, pTip.sy);
            ctx.strokeStyle = col; ctx.lineWidth = 3.2; ctx.lineCap = "round"; ctx.stroke();
            const ang = Math.atan2(pTip.sy - pTail.sy, pTip.sx - pTail.sx);
            const hl = 9.0;
            ctx.beginPath();
            ctx.moveTo(pTip.sx, pTip.sy);
            ctx.lineTo(pTip.sx - hl * Math.cos(ang - 0.42), pTip.sy - hl * Math.sin(ang - 0.42));
            ctx.lineTo(pTip.sx - hl * Math.cos(ang + 0.42), pTip.sy - hl * Math.sin(ang + 0.42));
            ctx.closePath(); ctx.fillStyle = col; ctx.fill();
            ctx.font = "bold 10px Inter, sans-serif";
            ctx.fillStyle = col; ctx.textAlign = "center";
            ctx.fillText(`${sVal > 0 ? "+" : ""}${sVal.toFixed(2)} μB`, pTip.sx, pTip.sy - 8);
            ctx.restore();
          }

          // Atomic Force Vector (from OUTCAR)
          if (state.showForces && a.force && a.force.fmag > 0.0005) {
            const fScale = Math.min(8.0, 2.2 / Math.max(0.04, a.force.fmag));
            const fp = project(a.cartX + a.force.fx * fScale, a.cartY + a.force.fy * fScale, a.cartZ + a.force.fz * fScale);
            ctx.beginPath(); ctx.moveTo(a.sx, a.sy); ctx.lineTo(fp.sx, fp.sy);
            ctx.strokeStyle = "#e11d48"; ctx.lineWidth = 2.2; ctx.stroke();
          }

          // Atom Label (exact CastAn crisp placement above sphere)
          if (state.showLabels) {
            ctx.font = "bold 10px Inter, Arial, sans-serif";
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillStyle = isWhite ? "#0f172a" : "#f8fafc";
            ctx.fillText(a.label + (a.fixed ? "🔒" : ""), a.sx, a.sy - a.radius - 7);
          }
        } else if (item.type === "site") {
          const s = item.data;
          ctx.save();
          ctx.translate(s.sx, s.sy);
          ctx.rotate(Math.PI / 4);
          ctx.fillStyle = "rgba(14, 165, 233, 0.80)";
          ctx.strokeStyle = "#0369a1";
          ctx.lineWidth = 1.2;
          ctx.fillRect(-4.5, -4.5, 9, 9);
          ctx.strokeRect(-4.5, -4.5, 9, 9);
          ctx.restore();
        }
      }

      // 8) Distance & Angle Measurements (Exact CastAn Dashed Boxes)
      const primaryByOrig = new Map();
      projectedAtoms.forEach(a => { if (a.isPrimary || !primaryByOrig.has(a.origIdx)) primaryByOrig.set(a.origIdx, a); });
      state.measurements.forEach(m => {
        if (m.type === "distance" && m.atoms.length === 2) {
          const a1 = primaryByOrig.get(m.atoms[0]), a2 = primaryByOrig.get(m.atoms[1]);
          if (a1 && a2) {
            ctx.save();
            ctx.setLineDash([4, 3]);
            ctx.beginPath(); ctx.moveTo(a1.sx, a1.sy); ctx.lineTo(a2.sx, a2.sy);
            ctx.strokeStyle = "#dc2626"; ctx.lineWidth = 2.0; ctx.stroke();
            ctx.setLineDash([]);
            const mx = (a1.sx + a2.sx) * 0.5, my = (a1.sy + a2.sy) * 0.5;
            ctx.font = "bold 10.5px Consolas, monospace";
            const tw = ctx.measureText(m.valText).width + 10;
            ctx.fillStyle = "rgba(254, 242, 242, 0.94)"; ctx.strokeStyle = "#dc2626"; ctx.lineWidth = 1.2;
            ctx.fillRect(mx - tw / 2, my - 9, tw, 18); ctx.strokeRect(mx - tw / 2, my - 9, tw, 18);
            ctx.fillStyle = "#991b1b"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
            ctx.fillText(m.valText, mx, my);
            ctx.restore();
          }
        } else if (m.type === "angle" && m.atoms.length === 3) {
          const a1 = primaryByOrig.get(m.atoms[0]), a2 = primaryByOrig.get(m.atoms[1]), a3 = primaryByOrig.get(m.atoms[2]);
          if (a1 && a2 && a3) {
            ctx.save();
            ctx.setLineDash([3, 3]);
            ctx.beginPath(); ctx.moveTo(a1.sx, a1.sy); ctx.lineTo(a2.sx, a2.sy); ctx.lineTo(a3.sx, a3.sy);
            ctx.strokeStyle = "#7c3aed"; ctx.lineWidth = 1.8; ctx.stroke();
            ctx.setLineDash([]);
            ctx.font = "bold 10.5px Consolas, monospace";
            const tw = ctx.measureText(m.valText).width + 10;
            ctx.fillStyle = "rgba(245, 243, 255, 0.94)"; ctx.strokeStyle = "#7c3aed"; ctx.lineWidth = 1.2;
            ctx.fillRect(a2.sx - tw / 2, a2.sy - 24, tw, 18); ctx.strokeRect(a2.sx - tw / 2, a2.sy - 24, tw, 18);
            ctx.fillStyle = "#5b21b6"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
            ctx.fillText(m.valText, a2.sx, a2.sy - 15);
            ctx.restore();
          }
        }
      });

      // 9) Exact CastAn 3D Cylindrical VESTA Axis Triad
      drawVestaAxisTriad(ctx, width, height, L, R, isWhite);

      // 10) Box-Select Marquee Rectangle
      if (mBox) {
        const mx0 = Math.min(mBox.x0, mBox.x1), my0 = Math.min(mBox.y0, mBox.y1);
        const mw = Math.abs(mBox.x1 - mBox.x0), mh = Math.abs(mBox.y1 - mBox.y0);
        ctx.save();
        ctx.fillStyle = "rgba(37, 99, 235, 0.12)";
        ctx.fillRect(mx0, my0, mw, mh);
        ctx.strokeStyle = "#2563eb"; ctx.lineWidth = 1.5; ctx.setLineDash([5, 3]);
        ctx.strokeRect(mx0 + 0.5, my0 + 0.5, mw, mh);
        ctx.restore();
      }

      const prevCount = `${state.lastStats.atomsCount}:${state.lastStats.bondsCount}`;
      state.lastStats = {
        atomsCount: projectedAtoms.length,
        unitCellAtoms: (st.atoms || []).length,
        bondsCount: topo.bondPairs.length,
        polyCount: topo.polyCount
      };
      ctx.restore();
      if (`${state.lastStats.atomsCount}:${state.lastStats.bondsCount}` !== prevCount && callbacks.onStatsUpdate) {
        callbacks.onStatsUpdate(state.lastStats);
      }
    }

    function render() {
      state.rafId = 0;
      if (!canvasEl) return;
      const parent = canvasEl.parentElement;
      const cssW = Math.max(240, Math.round(parent?.clientWidth || canvasEl.clientWidth || 720));
      const cssH = Math.max(240, Math.round(parent?.clientHeight || canvasEl.clientHeight || 445));
      const dpr = getCrisp3DDpr(cssW, cssH);
      const pw = Math.round(cssW * dpr), ph = Math.round(cssH * dpr);
      if (canvasEl.width !== pw || canvasEl.height !== ph) {
        canvasEl.width = pw;
        canvasEl.height = ph;
      }
      renderToContext(canvasEl.getContext("2d"), cssW, cssH, dpr);
    }

    function scheduleRender() {
      if (!state.rafId) state.rafId = requestAnimationFrame(render);
    }

    function hitTestAtom(mx, my) {
      let best = null, bestZ = -1e9;
      for (const a of state.projectedAtoms) {
        const d = Math.hypot(mx - a.x, my - a.y);
        if (d <= a.r + 3 && a.z > bestZ) { bestZ = a.z; best = a; }
      }
      return best;
    }

    function handleAtomClick(origIdx, shiftKey) {
      if (!state.struct || origIdx < 0) return;
      if (state.tool === "delete") {
        if (callbacks.onDeleteAtom) callbacks.onDeleteAtom(origIdx);
        return;
      }
      if (state.tool === "adsorb") {
        if (callbacks.onAdsorbAboveAtom) callbacks.onAdsorbAboveAtom(origIdx);
        return;
      }
      if (state.tool === "distance") {
        state.measurePick.push(origIdx);
        state.selectedIndices.add(origIdx);
        if (state.measurePick.length >= 2) {
          const [i, j] = state.measurePick.slice(-2);
          if (i !== j) {
            const c1 = S.fracToCart(state.struct.lattice, state.struct.atoms[i].frac);
            const c2 = S.fracToCart(state.struct.lattice, state.struct.atoms[j].frac);
            const d = S.vNorm(S.vSub(c1, c2));
            const lbl = `${state.struct.atoms[i].el}${i + 1}–${state.struct.atoms[j].el}${j + 1}: ${d.toFixed(4)} Å`;
            state.measurements.push({ type: "distance", atoms: [i, j], valText: `${d.toFixed(3)} Å` });
            if (callbacks.onLog) callbacks.onLog(`📏 Distance ${lbl}`);
          }
          state.measurePick = [];
        }
        scheduleRender();
        return;
      }
      if (state.tool === "angle") {
        state.measurePick.push(origIdx);
        state.selectedIndices.add(origIdx);
        if (state.measurePick.length >= 3) {
          const [i, j, k] = state.measurePick.slice(-3);
          const ci = S.fracToCart(state.struct.lattice, state.struct.atoms[i].frac);
          const cj = S.fracToCart(state.struct.lattice, state.struct.atoms[j].frac);
          const ck = S.fracToCart(state.struct.lattice, state.struct.atoms[k].frac);
          const v1 = S.vSub(ci, cj), v2 = S.vSub(ck, cj);
          const cosT = Math.max(-1, Math.min(1, S.vDot(v1, v2) / ((S.vNorm(v1) * S.vNorm(v2)) || 1)));
          const deg = Math.acos(cosT) * (180 / Math.PI);
          const lbl = `${state.struct.atoms[i].el}${i + 1}–${state.struct.atoms[j].el}${j + 1}–${state.struct.atoms[k].el}${k + 1}: ${deg.toFixed(2)}°`;
          state.measurements.push({ type: "angle", atoms: [i, j, k], valText: `${deg.toFixed(1)}°` });
          if (callbacks.onLog) callbacks.onLog(`📐 Angle ${lbl}`);
          state.measurePick = [];
        }
        scheduleRender();
        return;
      }
      if (shiftKey) {
        if (state.selectedIndices.has(origIdx)) state.selectedIndices.delete(origIdx);
        else state.selectedIndices.add(origIdx);
      } else {
        state.selectedIndices.clear();
        state.selectedIndices.add(origIdx);
      }
      if (callbacks.onSelectionChange) callbacks.onSelectionChange(Array.from(state.selectedIndices));
      scheduleRender();
    }

    // Bind pointer events (exact CastAn rotation sensitivity & feel)
    canvasEl.addEventListener("contextmenu", e => e.preventDefault());
    canvasEl.addEventListener("pointerdown", e => {
      const rect = canvasEl.getBoundingClientRect();
      const x = e.clientX - rect.left, y = e.clientY - rect.top;
      canvasEl.setPointerCapture(e.pointerId);
      const isPan = e.button === 2 || state.tool === "pan" || (e.shiftKey && state.tool === "rotate");
      state.drag = { x, y, sx: x, sy: y, moved: false, mode: isPan ? "pan" : state.tool, shift: e.shiftKey };
      if (state.tool === "select") state.marquee = { x0: x, y0: y, x1: x, y1: y };
    });

    canvasEl.addEventListener("pointermove", e => {
      const rect = canvasEl.getBoundingClientRect();
      const x = e.clientX - rect.left, y = e.clientY - rect.top;
      if (!state.drag) {
        const hit = hitTestAtom(x, y);
        const hIdx = hit ? hit.origIdx : -1;
        if (hIdx !== state.hoverAtomIdx) {
          state.hoverAtomIdx = hIdx;
          canvasEl.style.cursor = hIdx >= 0 ? "pointer" : (state.tool === "pan" ? "grab" : "grab");
          scheduleRender();
        }
        return;
      }
      const dx = x - state.drag.x, dy = y - state.drag.y;
      if (Math.hypot(x - state.drag.sx, y - state.drag.sy) > 4) state.drag.moved = true;
      state.drag.x = x; state.drag.y = y;

      if (state.drag.mode === "pan") {
        state.panX += dx; state.panY += dy;
      } else if (state.drag.mode === "zoom") {
        state.zoom = Math.max(0.20, Math.min(8.0, state.zoom * (1 - dy * 0.008)));
      } else if (state.drag.mode === "select") {
        state.marquee = { x0: state.drag.sx, y0: state.drag.sy, x1: x, y1: y };
      } else {
        const cur = state.rot || computeVestaOrientationMatrix("a", state.struct?.lattice);
        const ry = rotScreenAxis("y", dx * 0.65);
        const rx = rotScreenAxis("x", dy * 0.65);
        state.rot = mat3Mul(rx, mat3Mul(ry, cur));
      }
      scheduleRender();
    });

    canvasEl.addEventListener("pointerup", e => {
      if (!state.drag) return;
      const rect = canvasEl.getBoundingClientRect();
      const x = e.clientX - rect.left, y = e.clientY - rect.top;
      if (state.marquee && state.drag.moved) {
        const minX = Math.min(state.marquee.x0, state.marquee.x1), maxX = Math.max(state.marquee.x0, state.marquee.x1);
        const minY = Math.min(state.marquee.y0, state.marquee.y1), maxY = Math.max(state.marquee.y0, state.marquee.y1);
        if (!state.drag.shift) state.selectedIndices.clear();
        state.projectedAtoms.forEach(a => {
          if (a.x >= minX && a.x <= maxX && a.y >= minY && a.y <= maxY) state.selectedIndices.add(a.origIdx);
        });
        if (callbacks.onSelectionChange) callbacks.onSelectionChange(Array.from(state.selectedIndices));
      } else if (!state.drag.moved) {
        const hit = hitTestAtom(x, y);
        if (hit) handleAtomClick(hit.origIdx, e.shiftKey);
        else if (!e.shiftKey && state.tool === "rotate") {
          state.selectedIndices.clear();
          if (callbacks.onSelectionChange) callbacks.onSelectionChange([]);
        }
      }
      state.drag = null;
      state.marquee = null;
      scheduleRender();
    });

    canvasEl.addEventListener("wheel", e => {
      e.preventDefault();
      state.zoom = Math.max(0.20, Math.min(8.0, state.zoom * (e.deltaY > 0 ? 0.9 : 1.11)));
      scheduleRender();
    }, { passive: false });

    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => { state._fitScaleKey = ""; scheduleRender(); }) : null;
    if (ro && canvasEl.parentElement) ro.observe(canvasEl.parentElement);

    function renderHDBlob(scale = 4) {
      return new Promise(resolve => {
        const parent = canvasEl.parentElement;
        const w = Math.max(720, Math.round(parent?.clientWidth || canvasEl.clientWidth || 900));
        const h = Math.max(460, Math.round(parent?.clientHeight || canvasEl.clientHeight || 470));
        const off = document.createElement("canvas");
        off.width = w * scale; off.height = h * scale;
        renderToContext(off.getContext("2d"), w, h, scale);
        off.toBlob(blob => resolve(blob), "image/png");
      });
    }

    return {
      state,
      setStructure,
      setOption,
      setBoundaryRange,
      setViewPreset,
      stepRotate,
      stepPan,
      stepZoom,
      fitToScreen,
      clearSelectionAndMeasurements,
      render: scheduleRender,
      renderHDBlob,
      destroy: () => { if (ro) ro.disconnect(); if (state.rafId) cancelAnimationFrame(state.rafId); }
    };
  }

  global.VASPAN_VIEWER3D = {
    createViewer3D,
    getVestaColor,
    getCovRadius,
    VESTA_CPK_COLORS,
    CRYSTAL_COV_RADII
  };
})(typeof window !== "undefined" ? window : globalThis);
