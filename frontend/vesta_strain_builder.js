// ============================================================================
// 3D CRYSTAL BUILDER — STRAIN ENGINEERING GENERATOR TAB (v354)
// Generates physically exact strained crystal structures from the active 3D
// structure for DFT calculations (Optimization, Energy, BandStr, Optics):
//   • Biaxial In-Plane (ε_xx = ε_yy)
//   • Uniaxial-X / Zigzag (ε_xx, optional Poisson ν guess)
//   • Uniaxial-Y / Armchair (ε_yy, optional Poisson ν guess)
//   • Vertical / Out-of-Plane (ε_zz, bulk c-scale OR 2D slab thickness scale)
//   • In-Plane Shear (γ_xy — symmetric pure shear or simple shear)
//   • Hydrostatic / Volumetric (ε_V = ΔV/V_0)
//   • Custom 3×3 Voigt Strain Tensor (ε_xx, ε_yy, ε_zz, γ_xy, γ_xz, γ_yz)
// Supports live SVG deformation schematic + exact formula, live 3D preview,
// 0% pristine reference pin/restore, Undo-safe Apply, single-file exports
// (.cell with FIX_ALL_CELL / CELL_CONSTRAINTS, .param, .xsd, .cif, POSCAR),
// and one-click Batch Strain Series .zip / local folder / Crystal Library!
// ============================================================================

const VESTA_STRAIN_MODES = {
  biaxial: {
    key: "biaxial",
    label: "Biaxial In-Plane (εxx = εyy)",
    shortTag: "biaxial",
    symbol: "ε",
    formula: "F = diag(1+ε, 1+ε, 1)  ·  a′ = a(1+ε), b′ = b(1+ε)",
    desc: "Uniform isotropic in-plane tension/compression along x & y (2D monolayers, thin films & epitaxial substrates). Vacuum c stays unchanged.",
    hasPoisson: false,
    hasZMode: false,
    hasShearKind: false,
    isCustom: false
  },
  uniaxial_x: {
    key: "uniaxial_x",
    label: "Uniaxial-X / Zigzag (εxx)",
    shortTag: "uniaxial_x",
    symbol: "εx",
    formula: "F = diag(1+ε, 1−ν·ε, 1)  ·  stretched along x (a-axis)",
    desc: "Stretches or compresses strictly along Cartesian x (zigzag direction for hexagonal 2D sheets). Set Poisson ν = 0 for fixed transverse length or ν ≈ 0.25 for pre-relaxed initial guess.",
    hasPoisson: true,
    hasZMode: false,
    hasShearKind: false,
    isCustom: false
  },
  uniaxial_y: {
    key: "uniaxial_y",
    label: "Uniaxial-Y / Armchair (εyy)",
    shortTag: "uniaxial_y",
    symbol: "εy",
    formula: "F = diag(1−ν·ε, 1+ε, 1)  ·  stretched along y (armchair)",
    desc: "Stretches or compresses strictly along Cartesian y (armchair direction in hexagonal 2D crystals, orthogonal to a). Ideal for anisotropic elastic modulus Y_y & Poisson ν_yx.",
    hasPoisson: true,
    hasZMode: false,
    hasShearKind: false,
    isCustom: false
  },
  uniaxial_z: {
    key: "uniaxial_z",
    label: "Out-of-Plane / Vertical (εzz)",
    shortTag: "vertical_z",
    symbol: "εz",
    formula: "F = diag(1, 1, 1+ε)  ·  out-of-plane c / slab z-strain",
    desc: "Compresses or expands along Cartesian z. For 3D bulk / van der Waals stacks scales cell c; for 2D slabs with vacuum can scale atomic z while keeping vacuum fixed.",
    hasPoisson: false,
    hasZMode: true,
    hasShearKind: false,
    isCustom: false
  },
  shear_xy: {
    key: "shear_xy",
    label: "In-Plane Shear (γxy)",
    shortTag: "shear_xy",
    symbol: "γxy",
    formula: "F_xy = F_yx = γ/2 (pure) or F_xy = γ (simple)  ·  C₆₆",
    desc: "Applies in-plane angular distortion γ_xy = Δγ / sin(γ₀) while preserving area to first order. Used to compute 2D shear modulus G_2D (C₆₆) and piezoelectric shear coupling.",
    hasPoisson: false,
    hasZMode: false,
    hasShearKind: true,
    isCustom: false
  },
  hydrostatic: {
    key: "hydrostatic",
    label: "Hydrostatic / Volumetric (εV)",
    shortTag: "hydrostatic",
    symbol: "εV",
    formula: "F = (1+ε_V)^(1/3)·I  ·  V′ = V₀(1+ε_V)",
    desc: "Isotropic 3D uniform dilation or compression scaling a, b, and c identically by (1 + ΔV/V₀)^(1/3). Ideal for Birch–Murnaghan EOS & Bulk Modulus B₀.",
    hasPoisson: false,
    hasZMode: false,
    hasShearKind: false,
    isCustom: false
  },
  custom: {
    key: "custom",
    label: "Custom 3×3 Voigt Strain Tensor",
    shortTag: "custom",
    symbol: "ε_ij",
    formula: "F = I + ε  (symmetric Voigt: εxx, εyy, εzz, γxy, γxz, γyz)",
    desc: "Full 6-component symmetric strain tensor allowing arbitrary anisotropic, triaxial, or combined biaxial + shear deformations.",
    hasPoisson: false,
    hasZMode: false,
    hasShearKind: false,
    isCustom: true
  }
};

window.VESTA_STRAIN_STATE = {
  refStructure: null,     // Deep clone of 0% unstrained reference structure
  refSignature: "",       // Tracks when user loads a new crystal
  mode: "biaxial",
  epsPct: 0.0,            // Single preview strain (%)
  poissonGuess: 0.0,      // Initial transverse Poisson guess ν for uniaxial modes
  zMode: "cell_c",        // "cell_c" | "slab_atoms"
  shearKind: "pure",      // "pure" (symmetric γ/2) | "simple" (upper triangular γ)
  customTensor: { exx: 0, eyy: 0, ezz: 0, gxy: 0, gxz: 0, gyz: 0 },
  livePreview: true,
  isPreviewing: false,
  cellConstraint: "fix_all", // "fix_all" | "uniaxial_relax" | "free"
  batchMin: -6.0,
  batchMax: 6.0,
  batchStep: 2.0,
  batchTask: "GeometryOptimization",
  batchFormat: "castep_bundle" // "castep_bundle" | "ms_bundle" | "poscar" | "cif" | "all"
};

// ---------------- Deep Clone & Exact Continuum Strain Math ----------------

function _vsCloneStructure(st) {
  if (!st || !Array.isArray(st.vectors) || st.vectors.length < 3) return null;
  return {
    ...st,
    vectors: st.vectors.map(v => [Number(v[0]) || 0, Number(v[1]) || 0, Number(v[2]) || 0]),
    lattice: st.lattice ? { ...st.lattice } : (typeof castepVectorsToParams === "function" ? castepVectorsToParams(st.vectors) : null),
    atoms: (st.atoms || []).map(a => ({ ...a }))
  };
}

function _vsStructureSignature(st) {
  if (!st || !Array.isArray(st.vectors)) return "";
  const formula = st.formula || "";
  const nAt = (st.atoms || []).length;
  const name = String(st.name || "").replace(/_(?:biaxial|uniaxial_[xy]|vertical_z|shear_xy|hydrostatic|custom)_[+-]?[\d.]+pct$/i, "");
  return `${name}::${formula}::${nAt}`;
}

function _vsEnsureRefStructure(forcePin = false) {
  const S = window.VESTA_STRAIN_STATE;
  const cur = window.CASTEP_STUDIO_STATE?.structure;
  if (!cur || !Array.isArray(cur.vectors) || cur.vectors.length < 3) return null;
  const sig = _vsStructureSignature(cur);
  if (forcePin || !S.refStructure || (!S.isPreviewing && S.refSignature !== sig)) {
    S.refStructure = _vsCloneStructure(cur);
    S.refSignature = sig;
    S.isPreviewing = false;
    if (forcePin) {
      S.epsPct = 0.0;
      const sl = document.getElementById("vesta-strain-slider");
      const inp = document.getElementById("vesta-strain-val");
      if (sl) sl.value = "0";
      if (inp) inp.value = "0.0";
    }
  }
  return S.refStructure;
}

function _vsBuildDeformationMatrix(mode, epsPct, opts = {}) {
  const e = (Number(epsPct) || 0) / 100.0;
  const nu = Math.max(-0.5, Math.min(0.6, Number(opts.poissonGuess) || 0));
  const shearKind = opts.shearKind || "pure";

  if (mode === "biaxial") {
    return [[1 + e, 0, 0], [0, 1 + e, 0], [0, 0, 1]];
  }
  if (mode === "uniaxial_x") {
    return [[1 + e, 0, 0], [0, 1 - nu * e, 0], [0, 0, 1]];
  }
  if (mode === "uniaxial_y") {
    return [[1 - nu * e, 0, 0], [0, 1 + e, 0], [0, 0, 1]];
  }
  if (mode === "uniaxial_z") {
    if (opts.zMode === "slab_atoms") {
      return [[1, 0, 0], [0, 1, 0], [0, 0, 1]]; // Cell c stays fixed; atomic z scales cleanly below!
    }
    return [[1, 0, 0], [0, 1, 0], [0, 0, 1 + e]];
  }
  if (mode === "shear_xy") {
    if (shearKind === "simple") {
      return [[1, e, 0], [0, 1, 0], [0, 0, 1]];
    }
    return [[1, 0.5 * e, 0], [0.5 * e, 1, 0], [0, 0, 1]];
  }
  if (mode === "hydrostatic") {
    const lin = Math.cbrt(Math.max(0.25, 1 + e));
    return [[lin, 0, 0], [0, lin, 0], [0, 0, lin]];
  }
  if (mode === "custom") {
    const t = opts.customTensor || {};
    const exx = (Number(t.exx) || 0) / 100, eyy = (Number(t.eyy) || 0) / 100, ezz = (Number(t.ezz) || 0) / 100;
    const gxy = (Number(t.gxy) || 0) / 200, gxz = (Number(t.gxz) || 0) / 200, gyz = (Number(t.gyz) || 0) / 200;
    return [
      [1 + exx, gxy,     gxz],
      [gxy,     1 + eyy, gyz],
      [gxz,     gyz,     1 + ezz]
    ];
  }
  return [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
}

function _vsApplyMatrixToVec(F, v) {
  return [
    F[0][0] * v[0] + F[0][1] * v[1] + F[0][2] * v[2],
    F[1][0] * v[0] + F[1][1] * v[1] + F[1][2] * v[2],
    F[2][0] * v[0] + F[2][1] * v[1] + F[2][2] * v[2]
  ];
}

function _vsComputeStrainedStructure(refSt, mode, epsPct, opts = {}) {
  const base = _vsCloneStructure(refSt);
  if (!base) return null;
  const F = _vsBuildDeformationMatrix(mode, epsPct, opts);
  const newVectors = base.vectors.map(v => _vsApplyMatrixToVec(F, v));

  // Optional 2D Slab Vertical Thickness Scaling (scales atomic z about slab centroid, preserving vacuum c!)
  if (mode === "uniaxial_z" && opts.zMode === "slab_atoms" && base.atoms.length >= 2) {
    const e = (Number(epsPct) || 0) / 100.0;
    // Unwrap slab along z across largest vacuum gap
    const zs = base.atoms.map(a => ((Number(a.z) % 1) + 1) % 1);
    const sorted = zs.slice().sort((a, b) => a - b);
    let maxGap = -1, cutAfter = sorted[sorted.length - 1];
    for (let i = 0; i < sorted.length; i++) {
      const nxt = i + 1 < sorted.length ? sorted[i + 1] : sorted[0] + 1;
      const g = nxt - sorted[i];
      if (g > maxGap) { maxGap = g; cutAfter = sorted[i]; }
    }
    const unw = zs.map(w => (maxGap > 0.25 && w > cutAfter + 1e-6) ? w - 1 : w);
    const meanW = unw.reduce((s, v) => s + v, 0) / unw.length;
    base.atoms.forEach((a, idx) => {
      const wScaled = meanW + (unw[idx] - meanW) * (1 + e);
      a.z = ((wScaled % 1) + 1) % 1;
    });
  }

  base.vectors = newVectors;
  base.lattice = typeof castepVectorsToParams === "function"
    ? castepVectorsToParams(newVectors)
    : base.lattice;
  const tag = VESTA_STRAIN_MODES[mode]?.shortTag || mode;
  const signStr = epsPct > 0 ? `+${Number(epsPct).toFixed(1)}` : Number(epsPct).toFixed(1);
  const cleanBase = String(refSt.name || refSt.formula || "Structure")
    .replace(/_(?:biaxial|uniaxial_[xy]|vertical_z|shear_xy|hydrostatic|custom)_[+-]?[\d.]+pct$/i, "");
  base.name = Math.abs(epsPct) < 1e-6 && mode !== "custom"
    ? `${cleanBase}_${tag}_0.0pct`
    : `${cleanBase}_${tag}_${signStr}pct`;
  return base;
}

function _vsVecAreaAndVol(vectors) {
  const [a, b, c] = vectors;
  const cr = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const areaXY = Math.hypot(cr[0], cr[1], cr[2]);
  const vol = Math.abs(cr[0] * c[0] + cr[1] * c[1] + cr[2] * c[2]);
  return { areaXY, vol };
}

// ---------------- Live Scientific SVG Deformation Schematic ----------------

function _vsRenderStrainSVG() {
  const S = window.VESTA_STRAIN_STATE;
  const svg = document.getElementById("vesta-strain-svg");
  if (!svg) return;
  const mode = S.mode || "biaxial";
  const eps = mode === "custom" ? (Number(S.customTensor.exx) || Number(S.customTensor.eyy) || Number(S.customTensor.gxy) || 0) : (Number(S.epsPct) || 0);
  const nu = Number(S.poissonGuess) || 0;
  const isZero = Math.abs(eps) < 0.05 && mode !== "custom";
  const tensile = eps >= 0;
  const priCol = isZero ? "#64748b" : (tensile ? "#ea580c" : "#2563eb");
  const poiCol = "#0d9488";
  // Visual exaggeration so 2%–6% strain is unmistakably clear in the schematic
  const vis = isZero ? 0.14 : Math.max(-0.24, Math.min(0.24, (eps / 100) * 3.0));
  const visSign = isZero ? 1 : (tensile ? 1 : -1);

  const W = 236, H = 114;
  const cx = W * 0.5, cy = H * 0.52;
  const bw = 72, bh = 54;

  // Arrow helper (SVG line + crisp arrowhead marker)
  const arrow = (x1, y1, x2, y2, col, sw = 2.0) => {
    const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy);
    if (len < 3) return "";
    const ang = Math.atan2(dy, dx);
    const hl = 6.2;
    const ax1 = x2 - hl * Math.cos(ang - 0.45), ay1 = y2 - hl * Math.sin(ang - 0.45);
    const ax2 = x2 - hl * Math.cos(ang + 0.45), ay2 = y2 - hl * Math.sin(ang + 0.45);
    const ex = x2 - Math.cos(ang) * 3.8, ey = y2 - Math.sin(ang) * 3.8;
    return `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${ex.toFixed(1)}" y2="${ey.toFixed(1)}" stroke="${col}" stroke-width="${sw}" stroke-linecap="round"/>` +
           `<polygon points="${x2.toFixed(1)},${y2.toFixed(1)} ${ax1.toFixed(1)},${ay1.toFixed(1)} ${ax2.toFixed(1)},${ay2.toFixed(1)}" fill="${col}"/>`;
  };

  let body = "";
  const refPts = [
    [cx - bw / 2, cy - bh / 2],
    [cx + bw / 2, cy - bh / 2],
    [cx + bw / 2, cy + bh / 2],
    [cx - bw / 2, cy + bh / 2]
  ];
  const polyStr = (pts) => pts.map(p => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" ");

  if (mode === "uniaxial_z" || mode === "hydrostatic") {
    // Clean 3D Isometric Cube / Slab Schematic
    const iso = (x, y, z) => [cx + (x - y) * 0.84, cy + (x + y) * 0.34 - z * 0.82];
    const drawCube = (sx, sy, sz, stroke, fill, dash = "") => {
      const hx = 28 * sx, hy = 28 * sy, hz = 24 * sz;
      const p = (x, y, z) => iso(x * hx, y * hy, z * hz);
      const t0 = p(-1, -1, 1), t1 = p(1, -1, 1), t2 = p(1, 1, 1), t3 = p(-1, 1, 1);
      const b0 = p(-1, -1, -1), b1 = p(1, -1, -1), b2 = p(1, 1, -1), b3 = p(-1, 1, -1);
      const dAttr = dash ? ` stroke-dasharray="${dash}"` : "";
      return (
        `<polygon points="${polyStr([t0, t1, t2, t3])}" fill="${fill}" stroke="${stroke}" stroke-width="1.3"${dAttr}/>` +
        `<polygon points="${polyStr([t3, t2, b2, b3])}" fill="${fill}" stroke="${stroke}" stroke-width="1.3"${dAttr}/>` +
        `<polygon points="${polyStr([t1, t2, b2, b1])}" fill="${fill}" stroke="${stroke}" stroke-width="1.3"${dAttr}/>`
      );
    };
    const sz = 1 + vis;
    const sxy = mode === "hydrostatic" ? (1 + vis * 0.85) : 1.0;
    body += drawCube(1, 1, 1, "#94a3b8", "rgba(148,163,184,0.08)", "3.5,2.5");
    body += drawCube(sxy, sxy, sz, "#1d4ed8", "rgba(59,130,246,0.12)");

    // Vertical z arrows
    const dir = visSign > 0;
    body += dir ? arrow(cx, 25, cx, 9, priCol) : arrow(cx, 9, cx, 25, priCol);
    body += dir ? arrow(cx, H - 23, cx, H - 7, priCol) : arrow(cx, H - 7, cx, H - 23, priCol);
    body += `<text x="${cx + 8}" y="19" font-size="9.5" font-weight="800" fill="${priCol}">${mode === "hydrostatic" ? "εV" : "εzz"}</text>`;
    if (mode === "hydrostatic") {
      body += dir ? arrow(cx - 56, cy, cx - 76, cy, priCol) : arrow(cx - 76, cy, cx - 56, cy, priCol);
      body += dir ? arrow(cx + 56, cy, cx + 76, cy, priCol) : arrow(cx + 76, cy, cx + 56, cy, priCol);
    }
  } else {
    // 2D In-Plane Unit Cell Schematic (Biaxial, Uniaxial-X/Y, Shear, Custom)
    let sx = 1, sy = 1, shX = 0, shY = 0;
    if (mode === "biaxial") { sx = 1 + vis; sy = 1 + vis; }
    else if (mode === "uniaxial_x") { sx = 1 + vis; sy = 1 - Math.max(0.2, nu) * vis * 0.55; }
    else if (mode === "uniaxial_y") { sy = 1 + vis; sx = 1 - Math.max(0.2, nu) * vis * 0.55; }
    else if (mode === "shear_xy") {
      const g = vis * 1.15;
      if (S.shearKind === "simple") { shX = g; }
      else { shX = g * 0.6; shY = g * 0.6; }
    } else if (mode === "custom") {
      sx = 1 + Math.max(-0.24, Math.min(0.24, (Number(S.customTensor.exx) || 0) * 0.03));
      sy = 1 + Math.max(-0.24, Math.min(0.24, (Number(S.customTensor.eyy) || 0) * 0.03));
      const g = Math.max(-0.24, Math.min(0.24, (Number(S.customTensor.gxy) || 0) * 0.03));
      shX = g * 0.6; shY = g * 0.6;
    }

    const defPts = [
      [-bw / 2, -bh / 2],
      [ bw / 2, -bh / 2],
      [ bw / 2,  bh / 2],
      [-bw / 2,  bh / 2]
    ].map(([dx, dy]) => [
      cx + sx * dx - shX * dy,
      cy + sy * dy - shY * dx
    ]);

    // Reference dashed cell + strained solid cell + corner lattice nodes
    body += `<polygon points="${polyStr(refPts)}" fill="rgba(148,163,184,0.08)" stroke="#94a3b8" stroke-width="1.4" stroke-dasharray="4,3"/>`;
    body += `<polygon points="${polyStr(defPts)}" fill="rgba(37,99,235,0.11)" stroke="#1d4ed8" stroke-width="1.8"/>`;
    // Lattice atoms at corners & center
    for (const [ax, ay] of defPts) {
      body += `<circle cx="${ax.toFixed(1)}" cy="${ay.toFixed(1)}" r="3.4" fill="#4f46e5" stroke="#ffffff" stroke-width="1"/>`;
    }
    body += `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="3.6" fill="#eab308" stroke="#92400e" stroke-width="0.9"/>`;

    const out = visSign > 0;
    const drawLR = (col, outward, lbl) => {
      let s = outward
        ? arrow(cx - 52, cy, cx - 74, cy, col) + arrow(cx + 52, cy, cx + 74, cy, col)
        : arrow(cx - 74, cy, cx - 52, cy, col) + arrow(cx + 74, cy, cx + 52, cy, col);
      if (lbl) s += `<text x="${cx + 77}" y="${cy + 3}" font-size="9.5" font-weight="800" fill="${col}">${lbl}</text>`;
      return s;
    };
    const drawTB = (col, outward, lbl) => {
      let s = outward
        ? arrow(cx, cy - 35, cx, cy - 52, col) + arrow(cx, cy + 35, cx, cy + 52, col)
        : arrow(cx, cy - 52, cx, cy - 35, col) + arrow(cx, cy + 52, cx, cy + 35, col);
      if (lbl) s += `<text x="${cx + 7}" y="${cy - 41}" font-size="9.5" font-weight="800" fill="${col}">${lbl}</text>`;
      return s;
    };

    if (mode === "biaxial") {
      body += drawLR(priCol, out, "εx");
      body += drawTB(priCol, out, "εy");
    } else if (mode === "uniaxial_x") {
      body += drawLR(priCol, out, "εxx");
      if (nu > 0.001) body += drawTB(poiCol, !out, "ν·εyy");
    } else if (mode === "uniaxial_y") {
      body += drawTB(priCol, out, "εyy");
      if (nu > 0.001) body += drawLR(poiCol, !out, "ν·εxx");
    } else if (mode === "shear_xy") {
      const d = out ? 1 : -1;
      body += arrow(cx - 22 * d, cy - 39, cx + 22 * d, cy - 39, priCol);
      body += arrow(cx + 22 * d, cy + 39, cx - 22 * d, cy + 39, priCol);
      if (S.shearKind !== "simple") {
        body += arrow(cx + 54, cy + 16 * d, cx + 54, cy - 16 * d, priCol, 1.7);
        body += arrow(cx - 54, cy - 16 * d, cx - 54, cy + 16 * d, priCol, 1.7);
      }
      body += `<text x="${cx + 28}" y="${cy - 36}" font-size="9.5" font-weight="800" fill="${priCol}">γxy</text>`;
    } else if (mode === "custom") {
      body += drawLR("#b45309", true, "εxx");
      body += drawTB("#b45309", true, "εyy");
    }
  }

  // Tiny legend at bottom-left & mode badge at top-left
  const badgeTxt = isZero
    ? "Schematic (0%)"
    : (mode === "custom" ? "Custom Tensor" : `${mode === "shear_xy" ? "Shear" : (tensile ? "Tensile" : "Comp.")} ${eps > 0 ? "+" : ""}${eps.toFixed(1)}%`);
  body += `<rect x="5" y="5" width="${Math.max(66, badgeTxt.length * 5.6 + 10)}" height="16" rx="4" fill="#ffffff" fill-opacity="0.92" stroke="${priCol}" stroke-width="0.9"/>`;
  body += `<text x="10" y="16" font-size="8.8" font-weight="800" fill="${priCol}">${badgeTxt}</text>`;
  body += `<line x1="6" y1="${H - 7}" x2="18" y2="${H - 7}" stroke="#94a3b8" stroke-width="1.3" stroke-dasharray="3,2"/>`;
  body += `<text x="21" y="${H - 4}" font-size="8.2" font-weight="700" fill="#64748b">0% Ref</text>`;
  body += `<line x1="56" y1="${H - 7}" x2="68" y2="${H - 7}" stroke="#1d4ed8" stroke-width="1.6"/>`;
  body += `<text x="71" y="${H - 4}" font-size="8.2" font-weight="700" fill="#1d4ed8">Strained</text>`;

  svg.innerHTML = body;
}

// ---------------- UI Sync, Live 3D Preview & Single-Structure Actions ----------------

function _vsGetBatchStrainList() {
  const S = window.VESTA_STRAIN_STATE;
  const lo = Number(S.batchMin), hi = Number(S.batchMax), step = Math.abs(Number(S.batchStep));
  if (!Number.isFinite(lo) || !Number.isFinite(hi) || !Number.isFinite(step) || step < 0.05) return [0];
  const a = Math.min(lo, hi), b = Math.max(lo, hi);
  const out = [];
  for (let v = a; v <= b + step * 1e-4 && out.length < 41; v += step) {
    const clean = Math.abs(v) < 1e-6 ? 0 : Number(v.toFixed(3));
    out.push(clean);
  }
  return out.length ? out : [0];
}

function syncVestaStrainTabUI() {
  const S = window.VESTA_STRAIN_STATE;
  const ref = _vsEnsureRefStructure(false);
  const meta = VESTA_STRAIN_MODES[S.mode] || VESTA_STRAIN_MODES.biaxial;

  const sel = document.getElementById("vesta-strain-mode");
  if (sel && sel.value !== S.mode) sel.value = S.mode;

  const formulaEl = document.getElementById("vesta-strain-formula");
  const descEl = document.getElementById("vesta-strain-desc");
  if (formulaEl) formulaEl.textContent = meta.formula;
  if (descEl) descEl.textContent = meta.desc;

  // Toggle mode-specific sub-controls cleanly (inline !important guarantees override over any .vesta-prop-row !important rule)
  const setDisp = (id, show) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.classList.toggle("vesta-strain-hidden", !show);
    if (show) el.style.removeProperty("display");
    else el.style.setProperty("display", "none", "important");
  };
  setDisp("vesta-strain-single-row", !meta.isCustom);
  setDisp("vesta-strain-poisson-row", meta.hasPoisson);
  setDisp("vesta-strain-zmode-row", meta.hasZMode);
  setDisp("vesta-strain-shearkind-row", meta.hasShearKind);
  setDisp("vesta-strain-custom-box", meta.isCustom);
  setDisp("vesta-strain-batch-fieldset", !meta.isCustom);

  // Sync reference status badge & live strained lattice metrics
  const refBadge = document.getElementById("vesta-strain-ref-badge");
  const latBox = document.getElementById("vesta-strain-lattice-preview");
  if (ref && ref.lattice) {
    const l0 = ref.lattice;
    if (refBadge) {
      refBadge.innerHTML = `<strong>${ref.formula || "Structure"}</strong> · a₀=${l0.a.toFixed(3)} b₀=${l0.b.toFixed(3)} c₀=${l0.c.toFixed(3)} Å`;
    }
    const strained = _vsComputeStrainedStructure(ref, S.mode, S.epsPct, S);
    if (strained && strained.lattice && latBox) {
      const l1 = strained.lattice;
      const m0 = _vsVecAreaAndVol(ref.vectors);
      const m1 = _vsVecAreaAndVol(strained.vectors);
      const dArea = m0.areaXY > 0 ? ((m1.areaXY - m0.areaXY) / m0.areaXY) * 100 : 0;
      const dVol  = m0.vol > 0 ? ((m1.vol - m0.vol) / m0.vol) * 100 : 0;
      const fmtS = (v) => `${v > 0.005 ? "+" : ""}${v.toFixed(2)}%`;
      latBox.innerHTML =
        `<div><span>a:</span> <b>${l1.a.toFixed(3)}</b> Å <small>(${fmtS(((l1.a - l0.a) / (l0.a || 1)) * 100)})</small></div>` +
        `<div><span>b:</span> <b>${l1.b.toFixed(3)}</b> Å <small>(${fmtS(((l1.b - l0.b) / (l0.b || 1)) * 100)})</small></div>` +
        `<div><span>c:</span> <b>${l1.c.toFixed(3)}</b> Å <small>(${fmtS(((l1.c - l0.c) / (l0.c || 1)) * 100)})</small></div>` +
        `<div><span>γ:</span> <b>${l1.gamma.toFixed(2)}°</b> <small>(Δ${(l1.gamma - l0.gamma) >= 0 ? "+" : ""}${(l1.gamma - l0.gamma).toFixed(2)}°)</small></div>` +
        `<div style="grid-column:1/-1; border-top:1px dashed #cbd5e1; padding-top:3px; margin-top:1px;">` +
        `<span>Area:</span> <b>${m1.areaXY.toFixed(2)}</b> Å² <small>(${fmtS(dArea)})</small> · <span>Vol:</span> <b>${m1.vol.toFixed(1)}</b> Å³ <small>(${fmtS(dVol)})</small>` +
        `</div>`;
    }
  } else {
    if (refBadge) refBadge.textContent = "Load a crystal structure in 3D View first";
    if (latBox) latBox.innerHTML = `<div style="grid-column:1/-1; color:#64748b;">No active 3D structure loaded.</div>`;
  }

  // Batch preview count pill
  const batchPill = document.getElementById("vesta-strain-batch-summary");
  if (batchPill) {
    const list = _vsGetBatchStrainList();
    const previewStr = list.length <= 7
      ? list.map(v => `${v > 0 ? "+" : ""}${v}%`).join(", ")
      : `${list[0]}% … ${list[list.length - 1]}%`;
    batchPill.textContent = `${list.length} strained structure${list.length > 1 ? "s" : ""}: ${previewStr}`;
  }

  _vsRenderStrainSVG();
}
window.syncVestaStrainTabUI = syncVestaStrainTabUI;

function _vsApplyLive3DPreview() {
  const S = window.VESTA_STRAIN_STATE;
  if (!S.livePreview || !S.refStructure || !window.CASTEP_STUDIO_STATE?.structure) return;
  const strained = _vsComputeStrainedStructure(S.refStructure, S.mode, S.epsPct, S);
  if (!strained) return;
  S.isPreviewing = true;
  CASTEP_STUDIO_STATE.structure.vectors = strained.vectors;
  CASTEP_STUDIO_STATE.structure.lattice = strained.lattice;
  CASTEP_STUDIO_STATE.structure.atoms = strained.atoms;
  if (typeof syncCastepLatticeInputs === "function") syncCastepLatticeInputs();
  if (typeof renderCastep3DScene === "function") renderCastep3DScene();
  if (typeof updateVestaOutputConsole === "function") updateVestaOutputConsole();
}

function onVestaStrainModeChange(modeKey) {
  const S = window.VESTA_STRAIN_STATE;
  if (!VESTA_STRAIN_MODES[modeKey]) return;
  S.mode = modeKey;
  if (modeKey === "shear_xy" && S.batchMin < 0) {
    // Keep symmetric range or allow negative/positive shear seamlessly
  }
  syncVestaStrainTabUI();
  _vsApplyLive3DPreview();
}
window.onVestaStrainModeChange = onVestaStrainModeChange;

function onVestaStrainValueInput(rawVal, fromSlider = false) {
  const S = window.VESTA_STRAIN_STATE;
  const v = parseFloat(rawVal);
  if (!Number.isFinite(v)) return;
  S.epsPct = Math.max(-25, Math.min(25, v));
  const sl = document.getElementById("vesta-strain-slider");
  const inp = document.getElementById("vesta-strain-val");
  if (sl && !fromSlider) sl.value = String(Math.max(-10, Math.min(10, S.epsPct)));
  if (inp && fromSlider) inp.value = S.epsPct.toFixed(1);
  syncVestaStrainTabUI();
  _vsApplyLive3DPreview();
}
window.onVestaStrainValueInput = onVestaStrainValueInput;

function setVestaStrainQuickPct(pct) {
  const S = window.VESTA_STRAIN_STATE;
  S.epsPct = Number(pct) || 0;
  const sl = document.getElementById("vesta-strain-slider");
  const inp = document.getElementById("vesta-strain-val");
  if (sl) sl.value = String(Math.max(-10, Math.min(10, S.epsPct)));
  if (inp) inp.value = S.epsPct.toFixed(1);
  syncVestaStrainTabUI();
  _vsApplyLive3DPreview();
}
window.setVestaStrainQuickPct = setVestaStrainQuickPct;

function onVestaStrainOptionChange() {
  const S = window.VESTA_STRAIN_STATE;
  const gVal = (id, fb) => document.getElementById(id)?.value ?? fb;
  const gNum = (id, fb) => { const n = parseFloat(document.getElementById(id)?.value); return Number.isFinite(n) ? n : fb; };
  const gChk = (id, fb) => { const el = document.getElementById(id); return el ? Boolean(el.checked) : fb; };

  S.poissonGuess = Math.max(-0.5, Math.min(0.6, gNum("vesta-strain-poisson", S.poissonGuess)));
  S.zMode = gVal("vesta-strain-zmode", S.zMode);
  S.shearKind = gVal("vesta-strain-shearkind", S.shearKind);
  S.livePreview = gChk("vesta-strain-live-preview", S.livePreview);
  S.cellConstraint = gVal("vesta-strain-cell-constraint", S.cellConstraint);
  S.batchMin = gNum("vesta-strain-bmin", S.batchMin);
  S.batchMax = gNum("vesta-strain-bmax", S.batchMax);
  S.batchStep = Math.max(0.1, Math.abs(gNum("vesta-strain-bstep", S.batchStep)));
  S.batchTask = gVal("vesta-strain-btask", S.batchTask);
  S.batchFormat = gVal("vesta-strain-bfmt", S.batchFormat);
  S.customTensor = {
    exx: gNum("vesta-st-exx", 0),
    eyy: gNum("vesta-st-eyy", 0),
    ezz: gNum("vesta-st-ezz", 0),
    gxy: gNum("vesta-st-gxy", 0),
    gxz: gNum("vesta-st-gxz", 0),
    gyz: gNum("vesta-st-gyz", 0)
  };

  syncVestaStrainTabUI();
  _vsApplyLive3DPreview();
}
window.onVestaStrainOptionChange = onVestaStrainOptionChange;

function pinCurrentStructureAsStrainRef() {
  const ref = _vsEnsureRefStructure(true);
  if (!ref) return;
  syncVestaStrainTabUI();
  if (typeof showToast === "function") {
    showToast(`📌 Pinned current ${ref.formula || "structure"} (a=${ref.lattice.a.toFixed(3)} Å) as 0% unstrained reference!`, "info");
  }
}
window.pinCurrentStructureAsStrainRef = pinCurrentStructureAsStrainRef;

function restoreVestaStrainReference() {
  const S = window.VESTA_STRAIN_STATE;
  if (!S.refStructure || !window.CASTEP_STUDIO_STATE?.structure) return;
  S.epsPct = 0.0;
  S.customTensor = { exx: 0, eyy: 0, ezz: 0, gxy: 0, gxz: 0, gyz: 0 };
  const sl = document.getElementById("vesta-strain-slider");
  const inp = document.getElementById("vesta-strain-val");
  if (sl) sl.value = "0";
  if (inp) inp.value = "0.0";
  ["exx", "eyy", "ezz", "gxy", "gxz", "gyz"].forEach(k => {
    const el = document.getElementById(`vesta-st-${k}`);
    if (el) el.value = "0.0";
  });
  const rest = _vsCloneStructure(S.refStructure);
  CASTEP_STUDIO_STATE.structure.vectors = rest.vectors;
  CASTEP_STUDIO_STATE.structure.lattice = rest.lattice;
  CASTEP_STUDIO_STATE.structure.atoms = rest.atoms;
  S.isPreviewing = false;
  if (typeof afterCastepStructureModified === "function") {
    afterCastepStructureModified("Restored 0% unstrained reference structure.");
  }
  syncVestaStrainTabUI();
}
window.restoreVestaStrainReference = restoreVestaStrainReference;

function applyVestaStrainTo3D() {
  const S = window.VESTA_STRAIN_STATE;
  const ref = _vsEnsureRefStructure(false);
  if (!ref || !window.CASTEP_STUDIO_STATE?.structure) return;

  // Push the 0% reference onto Undo stack before committing strained coordinates!
  const curSt = CASTEP_STUDIO_STATE.structure;
  curSt.vectors = ref.vectors.map(v => [...v]);
  curSt.lattice = { ...ref.lattice };
  curSt.atoms = ref.atoms.map(a => ({ ...a }));
  if (typeof pushCastepUndoSnapshot === "function") pushCastepUndoSnapshot();

  const strained = _vsComputeStrainedStructure(ref, S.mode, S.epsPct, S);
  curSt.vectors = strained.vectors;
  curSt.lattice = strained.lattice;
  curSt.atoms = strained.atoms;
  curSt.name = strained.name;
  S.isPreviewing = false;

  const seedEl = document.getElementById("castep-save-seed-input");
  if (seedEl) seedEl.value = strained.name.replace(/[^A-Za-z0-9_.+-]/g, "_");

  const meta = VESTA_STRAIN_MODES[S.mode] || VESTA_STRAIN_MODES.biaxial;
  if (typeof afterCastepStructureModified === "function") {
    afterCastepStructureModified(
      `Applied ${meta.label} (${S.epsPct >= 0 ? "+" : ""}${S.epsPct.toFixed(2)}%): a=${strained.lattice.a.toFixed(3)} Å, b=${strained.lattice.b.toFixed(3)} Å, γ=${strained.lattice.gamma.toFixed(2)}°.`
    );
  }
  syncVestaStrainTabUI();
}
window.applyVestaStrainTo3D = applyVestaStrainTo3D;

// ---------------- DFT Input File Serializers for Any Strained Structure ----------------

function _vsBuildCellTextForStructure(st, mode, cellConstraint) {
  // Temporarily swap CASTEP_STUDIO_STATE.structure to reuse the exact battle-tested generator!
  const prev = CASTEP_STUDIO_STATE.structure;
  CASTEP_STUDIO_STATE.structure = st;
  let cellTxt = "";
  try {
    cellTxt = typeof generateCastepCellContent === "function" ? generateCastepCellContent() : "";
  } finally {
    CASTEP_STUDIO_STATE.structure = prev;
  }

  // Inject authoritative DFT lattice constraints so GeometryOptimization NEVER relaxes away the applied strain!
  if (cellConstraint === "fix_all") {
    if (!/FIX_ALL_CELL/i.test(cellTxt)) {
      cellTxt += `\n# Fixed strained lattice for DFT ionic relaxation (Strain Engineering)\nFIX_ALL_CELL : true\n`;
    }
  } else if (cellConstraint === "uniaxial_relax") {
    // Allow transverse lattice relaxation while fixing the strained axis & c-axis
    const cBlock = mode === "uniaxial_x"
      ? `%BLOCK CELL_CONSTRAINTS\n  0  1  0\n  0  0  0\n%ENDBLOCK CELL_CONSTRAINTS\n`
      : (mode === "uniaxial_y"
        ? `%BLOCK CELL_CONSTRAINTS\n  1  0  0\n  0  0  0\n%ENDBLOCK CELL_CONSTRAINTS\n`
        : `FIX_ALL_CELL : true\n`);
    cellTxt += `\n# Uniaxial strain lattice constraint (relax free transverse axis only)\n${cBlock}`;
  }
  return cellTxt;
}

function _vsBuildParamTextForTask(task, mode, epsPct, cellConstraint) {
  const prevTaskEl = document.getElementById("castep-param-task");
  const oldTask = prevTaskEl ? prevTaskEl.value : null;
  if (prevTaskEl && task) prevTaskEl.value = task;
  let txt = "";
  try {
    txt = typeof generateCastepParamContent === "function" ? generateCastepParamContent() : `task : ${task || "GeometryOptimization"}\nxc_functional : PBE\n`;
  } finally {
    if (prevTaskEl && oldTask !== null) prevTaskEl.value = oldTask;
  }
  if (/^task\s*:/im.test(txt)) {
    txt = txt.replace(/^task\s*:.*$/im, `task : ${task || "GeometryOptimization"}`);
  }
  const meta = VESTA_STRAIN_MODES[mode] || VESTA_STRAIN_MODES.biaxial;
  const note = `# Strain Engineering: ${meta.label} (${epsPct >= 0 ? "+" : ""}${Number(epsPct).toFixed(2)}%) | Cell Constraint: ${cellConstraint}\n`;
  if (/GeometryOptimization/i.test(task || "") && !/calculate_stress/i.test(txt)) {
    txt += `calculate_stress : true\n`;
  }
  return note + txt;
}

function _vsSerializeFormatForStructure(st, fmt, mode, epsPct, task, cellConstraint) {
  if (fmt === "cell") return _vsBuildCellTextForStructure(st, mode, cellConstraint);
  if (fmt === "param") return _vsBuildParamTextForTask(task, mode, epsPct, cellConstraint);
  const prev = CASTEP_STUDIO_STATE.structure;
  CASTEP_STUDIO_STATE.structure = st;
  try {
    if (fmt === "xsd" && typeof generateMaterialsStudioXsdContent === "function") return generateMaterialsStudioXsdContent();
    if (fmt === "cif" && typeof generateCastepCifContent === "function") return generateCastepCifContent();
    if (fmt === "poscar" && typeof generateCastepPoscarContent === "function") return generateCastepPoscarContent();
    if (fmt === "xyz" && typeof generateCastepXyzContent === "function") return generateCastepXyzContent();
  } finally {
    CASTEP_STUDIO_STATE.structure = prev;
  }
  return "";
}

function downloadVestaStrainedFile(fmt) {
  const S = window.VESTA_STRAIN_STATE;
  const ref = _vsEnsureRefStructure(false);
  if (!ref) {
    if (typeof showToast === "function") showToast("Load a crystal structure in 3D View first.", "warning");
    return;
  }
  const st = _vsComputeStrainedStructure(ref, S.mode, S.epsPct, S);
  const content = _vsSerializeFormatForStructure(st, fmt, S.mode, S.epsPct, S.batchTask, S.cellConstraint);
  const seed = st.name.replace(/[^A-Za-z0-9_.+-]/g, "_");
  const extMap = { cell: ".cell", param: ".param", xsd: ".xsd", cif: ".cif", poscar: "_POSCAR.vasp", xyz: ".xyz" };
  const fname = `${seed}${extMap[fmt] || `.${fmt}`}`;
  const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
  if (typeof triggerBlobDownload === "function") {
    triggerBlobDownload(blob, fname);
  } else {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = fname;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1500);
  }
  if (typeof showToast === "function") showToast(`⬇️ Exported ${fname} (${S.cellConstraint === "fix_all" && fmt === "cell" ? "with FIX_ALL_CELL: true" : fmt.toUpperCase()})!`, "success");
}
window.downloadVestaStrainedFile = downloadVestaStrainedFile;

// ---------------- Batch Strain Series Packager (.zip & Local Folder & Library) ----------------

function _vsBuildBatchEntries() {
  const S = window.VESTA_STRAIN_STATE;
  const ref = _vsEnsureRefStructure(false);
  if (!ref) return null;
  const list = S.mode === "custom" ? [0] : _vsGetBatchStrainList();
  const meta = VESTA_STRAIN_MODES[S.mode] || VESTA_STRAIN_MODES.biaxial;
  const baseSeed = String(ref.formula || ref.name || "Structure").replace(/[^A-Za-z0-9_-]/g, "");
  const rootDir = `${baseSeed}_${meta.shortTag}_StrainSeries`;
  const entries = [];
  const summaryLines = [
    `# CASTEP / DFT Strain Series Package — Generated by MatSci Nexus 3D Builder`,
    `# Base Structure : ${ref.formula || ref.name} (${ref.atoms.length} atoms)`,
    `# Strain Mode    : ${meta.label}`,
    `# Formula        : ${meta.formula}`,
    `# Task Preset    : ${S.batchTask}`,
    `# Cell Constraint: ${S.cellConstraint}`,
    ``,
    `Folder\tStrain_pct\ta_A\tb_A\tc_A\talpha_deg\tbeta_deg\tgamma_deg\tArea_A2\tVolume_A3`
  ];

  const fmtList = S.batchFormat === "castep_bundle" ? ["cell", "param"]
    : (S.batchFormat === "ms_bundle" ? ["xsd", "cell", "param"]
      : (S.batchFormat === "poscar" ? ["poscar"]
        : (S.batchFormat === "cif" ? ["cif"]
          : ["cell", "param", "xsd", "cif", "poscar"])));

  const generatedStructures = [];
  for (const eps of list) {
    const st = _vsComputeStrainedStructure(ref, S.mode, eps, S);
    generatedStructures.push({ eps, st });
    const signStr = eps > 0 ? `+${eps.toFixed(1)}%` : `${eps.toFixed(1)}%`;
    const subDir = `Strain_${signStr}`;
    const seed = `${baseSeed}_${meta.shortTag}_${eps > 0 ? `+${eps.toFixed(1)}` : eps.toFixed(1)}pct`;
    const l = st.lattice;
    const mv = _vsVecAreaAndVol(st.vectors);
    summaryLines.push(
      `${subDir}\t${eps.toFixed(2)}\t${l.a.toFixed(6)}\t${l.b.toFixed(6)}\t${l.c.toFixed(6)}\t${l.alpha.toFixed(3)}\t${l.beta.toFixed(3)}\t${l.gamma.toFixed(3)}\t${mv.areaXY.toFixed(4)}\t${mv.vol.toFixed(4)}`
    );
    for (const fmt of fmtList) {
      const text = _vsSerializeFormatForStructure(st, fmt, S.mode, eps, S.batchTask, S.cellConstraint);
      const fname = fmt === "poscar" ? "POSCAR" : `${seed}.${fmt}`;
      entries.push({ path: `${rootDir}/${subDir}/${fname}`, subDir, fname, text });
    }
  }
  entries.unshift({
    path: `${rootDir}/README_Strain_Series.tsv`,
    subDir: "",
    fname: "README_Strain_Series.tsv",
    text: summaryLines.join("\n") + "\n"
  });
  return { rootDir, entries, list, generatedStructures };
}

function exportVestaStrainSeriesZip() {
  const pkg = _vsBuildBatchEntries();
  if (!pkg || !pkg.entries.length) {
    if (typeof showToast === "function") showToast("Load a crystal structure in 3D View first.", "warning");
    return;
  }
  const zipEntries = pkg.entries.map(e => ({ path: e.path, name: e.path, content: e.text }));
  const zipBuilder = typeof window._feBuildZipBlob === "function"
    ? window._feBuildZipBlob
    : (typeof _buildChdiffZipFallback === "function" ? _buildChdiffZipFallback : null);

  if (!zipBuilder) {
    if (typeof showToast === "function") showToast("ZIP packager unavailable — downloading single structure instead.", "warning");
    downloadVestaStrainedFile("cell");
    return;
  }
  const blob = zipBuilder(zipEntries);
  const zipName = `${pkg.rootDir}.zip`;
  if (typeof triggerBlobDownload === "function") {
    triggerBlobDownload(blob, zipName);
  } else {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = zipName;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  if (typeof showToast === "function") {
    showToast(`📦 Exported ${zipName} (${pkg.list.length} strain folders, ${pkg.entries.length} ready-to-run DFT files)!`, "success");
  }
}
window.exportVestaStrainSeriesZip = exportVestaStrainSeriesZip;

async function saveVestaStrainSeriesToFolder() {
  const pkg = _vsBuildBatchEntries();
  if (!pkg || !pkg.entries.length) {
    if (typeof showToast === "function") showToast("Load a crystal structure in 3D View first.", "warning");
    return;
  }
  let dirHandle = window.CASTEP_STUDIO_STATE?.mountedDirHandle || null;
  if (!dirHandle && typeof window.showDirectoryPicker === "function") {
    try {
      dirHandle = await window.showDirectoryPicker({ mode: "readwrite" });
    } catch (_) {
      return;
    }
  }
  if (!dirHandle) {
    exportVestaStrainSeriesZip();
    return;
  }
  try {
    const rootH = await dirHandle.getDirectoryHandle(pkg.rootDir, { create: true });
    for (const e of pkg.entries) {
      const targetDir = e.subDir ? await rootH.getDirectoryHandle(e.subDir, { create: true }) : rootH;
      const fh = await targetDir.getFileHandle(e.fname, { create: true });
      const w = await fh.createWritable();
      await w.write(e.text);
      await w.close();
    }
    if (typeof showToast === "function") {
      showToast(`💾 Saved ${pkg.list.length} strained structure folders into ${pkg.rootDir}/!`, "success");
    }
  } catch (err) {
    console.warn("[VestaStrain] Direct folder save failed, falling back to ZIP:", err);
    exportVestaStrainSeriesZip();
  }
}
window.saveVestaStrainSeriesToFolder = saveVestaStrainSeriesToFolder;

function addVestaStrainedToLibrary() {
  const S = window.VESTA_STRAIN_STATE;
  const ref = _vsEnsureRefStructure(false);
  if (!ref) return;
  const st = _vsComputeStrainedStructure(ref, S.mode, S.epsPct, S);
  const prev = CASTEP_STUDIO_STATE.structure;
  CASTEP_STUDIO_STATE.structure = st;
  try {
    if (typeof addCurrentCastepStructureToLibrary === "function") {
      addCurrentCastepStructureToLibrary();
    }
  } finally {
    CASTEP_STUDIO_STATE.structure = prev;
  }
}
window.addVestaStrainedToLibrary = addVestaStrainedToLibrary;
