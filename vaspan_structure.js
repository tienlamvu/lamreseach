// ============================================================================
// VaspAn Crystal Structure Parser, Crystallography Math, Engineering Toolkit
// & POSCAR / CIF Exporters (v393 — 100% Client-Side, Pure Precision Math)
// Supports: POSCAR / CONTCAR (VASP 4 & 5, Direct/Cartesian, Selective Dynamics),
//           CIF, CASTEP .cell, Materials Studio .xsd, XYZ
// ============================================================================

(function (global) {
  "use strict";

  const RAD = Math.PI / 180;
  const DEG = 180 / Math.PI;

  // ---------- 1. Vector & Matrix Helpers ----------
  function vNorm(v) { return Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]); }
  function vDot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function vCross(a, b) {
    return [
      a[1] * b[2] - a[2] * b[1],
      a[2] * b[0] - a[0] * b[2],
      a[0] * b[1] - a[1] * b[0]
    ];
  }
  function vScale(a, s) { return [a[0] * s, a[1] * s, a[2] * s]; }
  function vAdd(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
  function vSub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }

  function det3(M) {
    return (
      M[0][0] * (M[1][1] * M[2][2] - M[1][2] * M[2][1]) -
      M[0][1] * (M[1][0] * M[2][2] - M[1][2] * M[2][0]) +
      M[0][2] * (M[1][0] * M[2][1] - M[1][1] * M[2][0])
    );
  }

  function inv3(M) {
    const d = det3(M);
    if (Math.abs(d) < 1e-12) return [[1,0,0],[0,1,0],[0,0,1]];
    const invD = 1 / d;
    return [
      [(M[1][1] * M[2][2] - M[1][2] * M[2][1]) * invD, (M[0][2] * M[2][1] - M[0][1] * M[2][2]) * invD, (M[0][1] * M[1][2] - M[0][2] * M[1][1]) * invD],
      [(M[1][2] * M[2][0] - M[1][0] * M[2][2]) * invD, (M[0][0] * M[2][2] - M[0][2] * M[2][0]) * invD, (M[0][2] * M[1][0] - M[0][0] * M[1][2]) * invD],
      [(M[1][0] * M[2][1] - M[1][1] * M[2][0]) * invD, (M[0][1] * M[2][0] - M[0][0] * M[2][1]) * invD, (M[0][0] * M[1][1] - M[0][1] * M[1][0]) * invD]
    ];
  }

  // Row-vector lattice matrix L = [a; b; c]: r_cart = f[0]*a + f[1]*b + f[2]*c
  function fracToCart(L, f) {
    return [
      f[0] * L[0][0] + f[1] * L[1][0] + f[2] * L[2][0],
      f[0] * L[0][1] + f[1] * L[1][1] + f[2] * L[2][1],
      f[0] * L[0][2] + f[1] * L[1][2] + f[2] * L[2][2]
    ];
  }

  function cartToFrac(L, r) {
    // Solve f * L = r => L^T * f^T = r^T
    const LT = [
      [L[0][0], L[1][0], L[2][0]],
      [L[0][1], L[1][1], L[2][1]],
      [L[0][2], L[1][2], L[2][2]]
    ];
    const invLT = inv3(LT);
    return [
      invLT[0][0] * r[0] + invLT[0][1] * r[1] + invLT[0][2] * r[2],
      invLT[1][0] * r[0] + invLT[1][1] * r[1] + invLT[1][2] * r[2],
      invLT[2][0] * r[0] + invLT[2][1] * r[1] + invLT[2][2] * r[2]
    ];
  }

  function cellParamsToLattice(a, b, c, alpha, beta, gamma) {
    const ar = alpha * RAD, br = beta * RAD, gr = gamma * RAD;
    const ax = a, ay = 0, az = 0;
    const bx = b * Math.cos(gr), by = b * Math.sin(gr), bz = 0;
    const cx = c * Math.cos(br);
    const cy = c * (Math.cos(ar) - Math.cos(br) * Math.cos(gr)) / (Math.sin(gr) || 1);
    const cz = Math.sqrt(Math.max(0, c * c - cx * cx - cy * cy));
    return [[ax, ay, az], [bx, by, bz], [cx, cy, cz]];
  }

  function latticeToCellParams(L) {
    const a = vNorm(L[0]), b = vNorm(L[1]), c = vNorm(L[2]);
    const clamp = (x) => Math.max(-1, Math.min(1, x));
    const alpha = Math.acos(clamp(vDot(L[1], L[2]) / ((b * c) || 1))) * DEG;
    const beta  = Math.acos(clamp(vDot(L[0], L[2]) / ((a * c) || 1))) * DEG;
    const gamma = Math.acos(clamp(vDot(L[0], L[1]) / ((a * b) || 1))) * DEG;
    const volume = Math.abs(vDot(L[0], vCross(L[1], L[2])));
    const areaXY = vNorm(vCross(L[0], L[1]));
    // Reciprocal vectors b_i = 2*pi * (a_j x a_k) / V
    const V = vDot(L[0], vCross(L[1], L[2])) || 1;
    const b1 = vScale(vCross(L[1], L[2]), (2 * Math.PI) / V);
    const b2 = vScale(vCross(L[2], L[0]), (2 * Math.PI) / V);
    const b3 = vScale(vCross(L[0], L[1]), (2 * Math.PI) / V);
    return {
      a, b, c, alpha, beta, gamma, volume, areaXY,
      recip: [b1, b2, b3],
      recipLengths: [vNorm(b1), vNorm(b2), vNorm(b3)]
    };
  }

  function wrapFrac(x) {
    let v = x - Math.floor(x);
    if (v >= 1 - 1e-10) v = 0;
    return v;
  }

  function cleanElementSymbol(raw) {
    const s = String(raw || "").trim().replace(/[0-9+\-_\s].*$/, "");
    if (!s) return "X";
    return s[0].toUpperCase() + s.slice(1).toLowerCase();
  }

  // ---------- 2. Canonical Structure Analysis (Species, 2D Slab, Crystal System) ----------
  function getSpeciesSummary(struct) {
    const order = [];
    const counts = {};
    (struct?.atoms || []).forEach(at => {
      const sym = cleanElementSymbol(at.el);
      if (!counts[sym]) {
        order.push(sym);
        counts[sym] = 0;
      }
      counts[sym]++;
    });
    const formula = order.map(s => counts[s] === 1 ? s : `${s}${counts[s]}`).join("");
    return { order, counts, totalAtoms: (struct?.atoms || []).length, formula };
  }

  // Order atoms grouped cleanly by species order (canonical VASP POSCAR requirement)
  function normalizeStructure(struct) {
    const L = struct.lattice.map(r => r.map(Number));
    const speciesOrder = [];
    const buckets = {};
    (struct.atoms || []).forEach(a => {
      const el = cleanElementSymbol(a.el);
      if (!buckets[el]) {
        speciesOrder.push(el);
        buckets[el] = [];
      }
      const f = Array.isArray(a.frac) ? a.frac.map(Number) : cartToFrac(L, a.cart || [0, 0, 0]);
      const sd = Array.isArray(a.sd) && a.sd.length === 3 ? a.sd.map(Boolean) : [true, true, true];
      buckets[el].push({ el, frac: f, sd, mag: a.mag !== undefined ? Number(a.mag) : null });
    });
    const atoms = [];
    speciesOrder.forEach(el => buckets[el].forEach(at => atoms.push(at)));
    return {
      comment: String(struct.comment || "VaspAn Structure").trim() || "VaspAn Structure",
      lattice: L,
      atoms,
      selectiveDynamics: Boolean(struct.selectiveDynamics),
      coordMode: struct.coordMode === "Cartesian" ? "Cartesian" : "Direct"
    };
  }

  function analyzeStructure(struct) {
    const params = latticeToCellParams(struct.lattice);
    const sp = getSpeciesSummary(struct);

    // Detect 2D vacuum slab along c-axis (handles wrapped slabs across z=0/1!)
    const zs = struct.atoms.map(a => wrapFrac(a.frac[2])).sort((x, y) => x - y);
    let maxGapFrac = 0;
    let gapStart = 0;
    if (zs.length >= 1) {
      for (let i = 0; i < zs.length; i++) {
        const next = (i + 1 < zs.length) ? zs[i + 1] : zs[0] + 1;
        const gap = next - zs[i];
        if (gap > maxGapFrac) {
          maxGapFrac = gap;
          gapStart = zs[i];
        }
      }
    }
    const vacuumA = maxGapFrac * params.c;
    const slabThicknessA = Math.max(0, (1 - maxGapFrac) * params.c);
    const is2DSlab = params.c >= 9.0 && vacuumA >= 6.0;

    // Circular mean center-of-mass along a, b, c (safe for wrapped slabs!)
    let comFrac = [0.5, 0.5, 0.5];
    if (struct.atoms.length > 0) {
      const paw = global.VASPAN_PAW_DATA;
      let mSum = 0;
      let sx = 0, cx = 0, sy = 0, cy = 0, sz = 0, cz = 0;
      struct.atoms.forEach(a => {
        const m = paw ? paw.getPawInfo(a.el).mass : 1;
        mSum += m;
        const fx = wrapFrac(a.frac[0]) * 2 * Math.PI;
        const fy = wrapFrac(a.frac[1]) * 2 * Math.PI;
        const fz = wrapFrac(a.frac[2]) * 2 * Math.PI;
        sx += m * Math.sin(fx); cx += m * Math.cos(fx);
        sy += m * Math.sin(fy); cy += m * Math.cos(fy);
        sz += m * Math.sin(fz); cz += m * Math.cos(fz);
      });
      if (mSum > 0) {
        comFrac = [
          wrapFrac(Math.atan2(sx, cx) / (2 * Math.PI)),
          wrapFrac(Math.atan2(sy, cy) / (2 * Math.PI)),
          wrapFrac(Math.atan2(sz, cz) / (2 * Math.PI))
        ];
      }
    }

    // Crystal system classification
    const eq = (x, y, tol = 0.03) => Math.abs(x - y) <= tol * Math.max(1, Math.abs(x), Math.abs(y));
    const angEq = (x, y, tol = 1.2) => Math.abs(x - y) <= tol;
    let crystalSystem = "Triclinic";
    if (angEq(params.alpha, 90) && angEq(params.beta, 90) && (angEq(params.gamma, 120) || angEq(params.gamma, 60)) && eq(params.a, params.b)) {
      crystalSystem = is2DSlab ? "Hexagonal (2D)" : "Hexagonal / Trigonal";
    } else if (angEq(params.alpha, 90) && angEq(params.beta, 90) && angEq(params.gamma, 90)) {
      if (eq(params.a, params.b) && eq(params.b, params.c)) crystalSystem = "Cubic";
      else if (eq(params.a, params.b)) crystalSystem = is2DSlab ? "Tetragonal (2D Square)" : "Tetragonal";
      else crystalSystem = is2DSlab ? "Orthorhombic (2D Rect.)" : "Orthorhombic";
    } else if ((angEq(params.alpha, 90) && angEq(params.gamma, 90)) || (angEq(params.alpha, 90) && angEq(params.beta, 90))) {
      crystalSystem = "Monoclinic";
    }

    const recommendGammaK = crystalSystem.includes("Hexagonal") || crystalSystem.includes("Trigonal") || is2DSlab;

    return {
      ...params,
      ...sp,
      params,
      species: sp,
      is2D: is2DSlab,
      is2DSlab,
      vacuumAng: vacuumA,
      vacuumA,
      slabThicknessA,
      gapStart,
      comFrac,
      crystalSystem,
      recommendGammaK
    };
  }

  // Standard High-Symmetry Band Paths by Crystal System
  function getDefaultHighSymPath(analysisOrStruct) {
    const analysis = (analysisOrStruct && analysisOrStruct.lattice && !analysisOrStruct.crystalSystem)
      ? analyzeStructure(analysisOrStruct)
      : (analysisOrStruct || {});
    const sys = analysis.crystalSystem || "";
    if (sys.includes("Hexagonal (2D)")) {
      return {
        label: "2D Hexagonal (Γ → M → K → Γ)",
        segments: [
          { from: "G", fromK: [0, 0, 0], to: "M", toK: [0.5, 0, 0] },
          { from: "M", fromK: [0.5, 0, 0], to: "K", toK: [1/3, 1/3, 0] },
          { from: "K", fromK: [1/3, 1/3, 0], to: "G", toK: [0, 0, 0] }
        ]
      };
    }
    if (sys.includes("Hexagonal")) {
      return {
        label: "3D Hexagonal (Γ → M → K → Γ → A → L → H → A)",
        segments: [
          { from: "G", fromK: [0, 0, 0], to: "M", toK: [0.5, 0, 0] },
          { from: "M", fromK: [0.5, 0, 0], to: "K", toK: [1/3, 1/3, 0] },
          { from: "K", fromK: [1/3, 1/3, 0], to: "G", toK: [0, 0, 0] },
          { from: "G", fromK: [0, 0, 0], to: "A", toK: [0, 0, 0.5] },
          { from: "A", fromK: [0, 0, 0.5], to: "L", toK: [0.5, 0, 0.5] },
          { from: "L", fromK: [0.5, 0, 0.5], to: "H", toK: [1/3, 1/3, 0.5] },
          { from: "H", fromK: [1/3, 1/3, 0.5], to: "A", toK: [0, 0, 0.5] }
        ]
      };
    }
    if (sys === "Cubic") {
      return {
        label: "Cubic (Γ → X → M → Γ → R → X)",
        segments: [
          { from: "G", fromK: [0, 0, 0], to: "X", toK: [0, 0.5, 0] },
          { from: "X", fromK: [0, 0.5, 0], to: "M", toK: [0.5, 0.5, 0] },
          { from: "M", fromK: [0.5, 0.5, 0], to: "G", toK: [0, 0, 0] },
          { from: "G", fromK: [0, 0, 0], to: "R", toK: [0.5, 0.5, 0.5] },
          { from: "R", fromK: [0.5, 0.5, 0.5], to: "X", toK: [0, 0.5, 0] }
        ]
      };
    }
    if (sys.includes("Tetragonal (2D")) {
      return {
        label: "2D Square (Γ → X → M → Γ)",
        segments: [
          { from: "G", fromK: [0, 0, 0], to: "X", toK: [0.5, 0, 0] },
          { from: "X", fromK: [0.5, 0, 0], to: "M", toK: [0.5, 0.5, 0] },
          { from: "M", fromK: [0.5, 0.5, 0], to: "G", toK: [0, 0, 0] }
        ]
      };
    }
    if (sys.includes("Tetragonal")) {
      return {
        label: "Tetragonal (Γ → X → M → Γ → Z → R → A → Z)",
        segments: [
          { from: "G", fromK: [0, 0, 0], to: "X", toK: [0, 0.5, 0] },
          { from: "X", fromK: [0, 0.5, 0], to: "M", toK: [0.5, 0.5, 0] },
          { from: "M", fromK: [0.5, 0.5, 0], to: "G", toK: [0, 0, 0] },
          { from: "G", fromK: [0, 0, 0], to: "Z", toK: [0, 0, 0.5] },
          { from: "Z", fromK: [0, 0, 0.5], to: "R", toK: [0, 0.5, 0.5] },
          { from: "R", fromK: [0, 0.5, 0.5], to: "A", toK: [0.5, 0.5, 0.5] },
          { from: "A", fromK: [0.5, 0.5, 0.5], to: "Z", toK: [0, 0, 0.5] }
        ]
      };
    }
    return {
      label: analysis.is2DSlab ? "2D Rectangular (Γ → X → S → Y → Γ)" : "Orthorhombic (Γ → X → S → Y → Γ → Z)",
      segments: [
        { from: "G", fromK: [0, 0, 0], to: "X", toK: [0.5, 0, 0] },
        { from: "X", fromK: [0.5, 0, 0], to: "S", toK: [0.5, 0.5, 0] },
        { from: "S", fromK: [0.5, 0.5, 0], to: "Y", toK: [0, 0.5, 0] },
        { from: "Y", fromK: [0, 0.5, 0], to: "G", toK: [0, 0, 0] },
        ...(analysis.is2DSlab ? [] : [{ from: "G", fromK: [0, 0, 0], to: "Z", toK: [0, 0, 0.5] }])
      ]
    };
  }

  // ---------- 3. Multi-Format Crystal Parsers ----------
  function parsePoscar(text, fallbackName = "POSCAR") {
    const lines = String(text || "").replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n");
    if (lines.length < 8) throw new Error("POSCAR/CONTCAR has fewer than 8 lines.");
    const comment = (lines[0] || fallbackName).trim() || fallbackName;
    const scaleRaw = parseFloat((lines[1] || "1").trim().split(/\s+/)[0]);
    if (isNaN(scaleRaw) || scaleRaw === 0) throw new Error("Invalid POSCAR scaling factor on line 2.");

    let L = [2, 3, 4].map(idx => {
      const p = (lines[idx] || "").trim().split(/\s+/).map(Number);
      if (p.length < 3 || p.some(isNaN)) throw new Error(`Invalid lattice vector on line ${idx + 1}.`);
      return [p[0], p[1], p[2]];
    });

    if (scaleRaw < 0) {
      // Negative scaling factor in VASP = target cell volume
      const rawV = Math.abs(det3(L)) || 1;
      const factor = Math.cbrt(Math.abs(scaleRaw) / rawV);
      L = L.map(v => vScale(v, factor));
    } else {
      L = L.map(v => vScale(v, scaleRaw));
    }

    let idx = 5;
    const tok5 = (lines[idx] || "").trim().split(/\s+/).filter(Boolean);
    let species = [];
    let counts = [];
    if (tok5.every(t => /^\d+$/.test(t))) {
      // VASP 4 format (no species line — try inferring symbols from comment line)
      counts = tok5.map(Number);
      const commentSyms = comment.split(/\s+/).filter(w => /^[A-Z][a-z]?$/.test(w));
      species = counts.map((_, i) => commentSyms[i] || `El${i + 1}`);
      idx = 6;
    } else {
      species = tok5.map(cleanElementSymbol);
      counts = (lines[idx + 1] || "").trim().split(/\s+/).filter(Boolean).map(Number);
      if (counts.length !== species.length || counts.some(isNaN)) {
        throw new Error("POSCAR species and ion-count lines do not match.");
      }
      idx = 7;
    }

    let selectiveDynamics = false;
    const modeLine1 = (lines[idx] || "").trim();
    if (/^s/i.test(modeLine1)) {
      selectiveDynamics = true;
      idx++;
    }
    const modeLine = (lines[idx] || "").trim();
    const isCart = /^[ck]/i.test(modeLine);
    idx++;

    const total = counts.reduce((a, b) => a + b, 0);
    const atoms = [];
    let sIdx = 0, rem = counts[0] || 0;
    for (let i = 0; i < total && idx < lines.length; i++, idx++) {
      const parts = (lines[idx] || "").trim().split(/\s+/).filter(Boolean);
      if (parts.length < 3) { i--; continue; }
      while (rem <= 0 && sIdx + 1 < species.length) {
        sIdx++;
        rem = counts[sIdx];
      }
      const el = species[sIdx] || "X";
      rem--;
      const x = parseFloat(parts[0]), y = parseFloat(parts[1]), z = parseFloat(parts[2]);
      let frac;
      if (isCart) {
        const sc = scaleRaw > 0 ? scaleRaw : 1;
        frac = cartToFrac(L, [x * sc, y * sc, z * sc]);
      } else {
        frac = [x, y, z];
      }
      let sd = [true, true, true];
      if (selectiveDynamics && parts.length >= 6) {
        sd = [!/^f/i.test(parts[3]), !/^f/i.test(parts[4]), !/^f/i.test(parts[5])];
      }
      atoms.push({ el, frac, sd });
    }
    if (!atoms.length) throw new Error("No atomic coordinates found in POSCAR.");
    return normalizeStructure({
      comment,
      lattice: L,
      atoms,
      selectiveDynamics,
      coordMode: isCart ? "Cartesian" : "Direct"
    });
  }

  function parseCif(text, fallbackName = "CIF Structure") {
    const cleanNum = (s) => parseFloat(String(s || "").replace(/\([^)]*\)/g, ""));
    const getVal = (tag) => {
      const m = text.match(new RegExp(tag + "\\s+([^\\s\\r\\n]+)", "i"));
      return m ? cleanNum(m[1]) : NaN;
    };
    const a = getVal("_cell_length_a");
    const b = getVal("_cell_length_b");
    const c = getVal("_cell_length_c");
    const alpha = getVal("_cell_angle_alpha") || 90;
    const beta = getVal("_cell_angle_beta") || 90;
    const gamma = getVal("_cell_angle_gamma") || 90;
    if (isNaN(a) || isNaN(b) || isNaN(c)) throw new Error("CIF is missing _cell_length_a/b/c.");
    const L = cellParamsToLattice(a, b, c, alpha, beta, gamma);

    const lines = text.replace(/\r\n/g, "\n").split("\n");
    const atoms = [];
    for (let i = 0; i < lines.length; i++) {
      if (lines[i].trim().toLowerCase() !== "loop_") continue;
      const cols = [];
      let j = i + 1;
      while (j < lines.length && lines[j].trim().startsWith("_")) {
        cols.push(lines[j].trim().toLowerCase());
        j++;
      }
      const ix = cols.indexOf("_atom_site_fract_x");
      const iy = cols.indexOf("_atom_site_fract_y");
      const iz = cols.indexOf("_atom_site_fract_z");
      const isym = cols.indexOf("_atom_site_type_symbol");
      const ilbl = cols.indexOf("_atom_site_label");
      if (ix >= 0 && iy >= 0 && iz >= 0) {
        while (j < lines.length) {
          const row = lines[j].trim();
          if (!row || row.startsWith("loop_") || row.startsWith("_") || row.startsWith("data_") || row.startsWith("#")) break;
          const parts = row.match(/(?:'[^']*'|"[^"]*"|\S+)/g) || [];
          if (parts.length > Math.max(ix, iy, iz)) {
            const rawEl = parts[isym >= 0 ? isym : (ilbl >= 0 ? ilbl : 0)];
            const el = cleanElementSymbol(String(rawEl || "").replace(/['"]/g, ""));
            const fx = cleanNum(parts[ix]), fy = cleanNum(parts[iy]), fz = cleanNum(parts[iz]);
            if (!isNaN(fx) && !isNaN(fy) && !isNaN(fz)) {
              atoms.push({ el, frac: [fx, fy, fz], sd: [true, true, true] });
            }
          }
          j++;
        }
        break;
      }
    }
    if (!atoms.length) throw new Error("No _atom_site_fract_x/y/z records found in CIF.");
    const dataName = (text.match(/^data_(\S+)/m) || [])[1] || fallbackName;
    return normalizeStructure({ comment: dataName, lattice: L, atoms, selectiveDynamics: false, coordMode: "Direct" });
  }

  function parseCastepCell(text, fallbackName = "CASTEP Cell") {
    const getBlock = (name) => {
      const m = text.match(new RegExp(`%block\\s+${name}\\s*([\\s\\S]*?)%endblock\\s+${name}`, "i"));
      return m ? m[1].trim().split(/\r?\n/).map(s => s.trim()).filter(s => s && !s.startsWith("#") && !s.startsWith("!")) : null;
    };
    let L = null;
    const lc = getBlock("lattice_cart");
    if (lc && lc.length >= 3) {
      let start = 0;
      let mult = 1;
      if (/bohr/i.test(lc[0])) { mult = 0.529177210903; start = 1; }
      else if (/ang/i.test(lc[0])) { start = 1; }
      L = [0, 1, 2].map(k => lc[start + k].split(/\s+/).slice(0, 3).map(v => Number(v) * mult));
    } else {
      const labc = getBlock("lattice_abc");
      if (labc && labc.length >= 2) {
        const start = /^[a-z]/i.test(labc[0]) ? 1 : 0;
        const p1 = labc[start].split(/\s+/).map(Number);
        const p2 = labc[start + 1].split(/\s+/).map(Number);
        L = cellParamsToLattice(p1[0], p1[1], p1[2], p2[0], p2[1], p2[2]);
      }
    }
    if (!L) throw new Error("CASTEP .cell missing LATTICE_CART or LATTICE_ABC block.");
    const atoms = [];
    const pf = getBlock("positions_frac");
    const pa = getBlock("positions_abs");
    if (pf) {
      pf.forEach(line => {
        const p = line.split(/\s+/);
        if (p.length >= 4 && !isNaN(Number(p[1]))) {
          atoms.push({ el: cleanElementSymbol(p[0]), frac: [Number(p[1]), Number(p[2]), Number(p[3])], sd: [true, true, true] });
        }
      });
    } else if (pa) {
      let start = 0, mult = 1;
      if (/bohr/i.test(pa[0])) { mult = 0.529177210903; start = 1; }
      else if (/ang/i.test(pa[0])) { start = 1; }
      pa.slice(start).forEach(line => {
        const p = line.split(/\s+/);
        if (p.length >= 4 && !isNaN(Number(p[1]))) {
          atoms.push({ el: cleanElementSymbol(p[0]), frac: cartToFrac(L, [Number(p[1])*mult, Number(p[2])*mult, Number(p[3])*mult]), sd: [true, true, true] });
        }
      });
    }
    if (!atoms.length) throw new Error("CASTEP .cell missing POSITIONS_FRAC / POSITIONS_ABS.");
    return normalizeStructure({ comment: fallbackName, lattice: L, atoms, selectiveDynamics: false, coordMode: "Direct" });
  }

  function parseXsd(text, fallbackName = "XSD Structure") {
    const parser = new DOMParser();
    const doc = parser.parseFromString(text, "application/xml");
    const sg = doc.querySelector("SpaceGroup");
    if (!sg) throw new Error("XSD file missing SpaceGroup element.");
    const parseVec = (attr) => (sg.getAttribute(attr) || "").split(",").map(Number);
    const L = [parseVec("AVector"), parseVec("BVector"), parseVec("CVector")];
    if (L.some(v => v.length < 3 || v.some(isNaN))) throw new Error("XSD SpaceGroup vectors invalid.");
    const atoms = [];
    doc.querySelectorAll("Atom3d").forEach(node => {
      const comp = node.getAttribute("Components") || node.getAttribute("Name") || "";
      const xyz = (node.getAttribute("XYZ") || "").split(",").map(Number);
      if (comp && xyz.length >= 3 && !xyz.some(isNaN)) {
        atoms.push({ el: cleanElementSymbol(comp), frac: [xyz[0], xyz[1], xyz[2]], sd: [true, true, true] });
      }
    });
    if (!atoms.length) throw new Error("No Atom3d elements found in XSD.");
    return normalizeStructure({ comment: fallbackName, lattice: L, atoms, selectiveDynamics: false, coordMode: "Direct" });
  }

  function parseXyz(text, fallbackName = "XYZ Structure") {
    const lines = text.replace(/\r\n/g, "\n").split("\n").map(s => s.trim()).filter(Boolean);
    if (lines.length < 3) throw new Error("XYZ file is too short.");
    const n = parseInt(lines[0], 10);
    const comment = lines[1] || fallbackName;
    const raw = [];
    for (let i = 2; i < lines.length && raw.length < (isNaN(n) ? 10000 : n); i++) {
      const p = lines[i].split(/\s+/);
      if (p.length >= 4 && !isNaN(Number(p[1]))) {
        raw.push({ el: cleanElementSymbol(p[0]), cart: [Number(p[1]), Number(p[2]), Number(p[3])] });
      }
    }
    if (!raw.length) throw new Error("No atomic coordinates found in XYZ.");
    const xs = raw.map(a => a.cart[0]), ys = raw.map(a => a.cart[1]), zs = raw.map(a => a.cart[2]);
    const minX = Math.min(...xs), maxX = Math.max(...xs);
    const minY = Math.min(...ys), maxY = Math.max(...ys);
    const minZ = Math.min(...zs), maxZ = Math.max(...zs);
    const pad = 10.0;
    const L = [
      [Math.max(12, maxX - minX + pad), 0, 0],
      [0, Math.max(12, maxY - minY + pad), 0],
      [0, 0, Math.max(12, maxZ - minZ + pad)]
    ];
    const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2, cz = (minZ + maxZ) / 2;
    const atoms = raw.map(a => ({
      el: a.el,
      frac: cartToFrac(L, [a.cart[0] - cx + L[0][0] / 2, a.cart[1] - cy + L[1][1] / 2, a.cart[2] - cz + L[2][2] / 2]),
      sd: [true, true, true]
    }));
    return normalizeStructure({ comment, lattice: L, atoms, selectiveDynamics: false, coordMode: "Direct" });
  }

  function parseAnyStructure(text, filename = "") {
    const fn = String(filename || "").toLowerCase();
    const raw = String(text || "").trim();
    if (!raw) throw new Error("Empty structure file.");
    if (fn.endsWith(".cif") || /_cell_length_a/i.test(raw)) return parseCif(raw, filename);
    if (fn.endsWith(".xsd") || /<Atom3d/i.test(raw)) return parseXsd(raw, filename);
    if (fn.endsWith(".cell") || /%block\s+lattice_/i.test(raw)) return parseCastepCell(raw, filename);
    if (fn.endsWith(".xyz")) return parseXyz(raw, filename);
    return parsePoscar(raw, filename || "POSCAR");
  }

  // ---------- 4. Structure Engineering Transformations ----------
  function cloneStruct(s) {
    return {
      comment: s.comment,
      lattice: s.lattice.map(r => [...r]),
      atoms: s.atoms.map(a => ({ el: a.el, frac: [...a.frac], sd: [...(a.sd || [true, true, true])], mag: a.mag ?? null })),
      selectiveDynamics: Boolean(s.selectiveDynamics),
      coordMode: s.coordMode || "Direct"
    };
  }

  function buildSupercell(struct, na, nb, nc) {
    const nA = Math.max(1, Math.min(8, Math.round(na || 1)));
    const nB = Math.max(1, Math.min(8, Math.round(nb || 1)));
    const nC = Math.max(1, Math.min(8, Math.round(nc || 1)));
    const s = cloneStruct(struct);
    const newL = [vScale(s.lattice[0], nA), vScale(s.lattice[1], nB), vScale(s.lattice[2], nC)];
    const newAtoms = [];
    s.atoms.forEach(at => {
      for (let ia = 0; ia < nA; ia++) {
        for (let ib = 0; ib < nB; ib++) {
          for (let ic = 0; ic < nC; ic++) {
            newAtoms.push({
              el: at.el,
              frac: [(wrapFrac(at.frac[0]) + ia) / nA, (wrapFrac(at.frac[1]) + ib) / nB, (wrapFrac(at.frac[2]) + ic) / nC],
              sd: [...at.sd],
              mag: at.mag
            });
          }
        }
      }
    });
    return normalizeStructure({
      ...s,
      comment: `${s.comment.replace(/\s*\(\d+x\d+x\d+\)$/i, "")} (${nA}x${nB}x${nC})`,
      lattice: newL,
      atoms: newAtoms
    });
  }

  // Exact 2D Slab Centering & Vacuum Thickness Engineer (ZERO bond length distortion!)
  function applyVacuumAndCenter(struct, targetVacuumA, centerZ = true) {
    const vac = Math.max(4.0, Math.min(60.0, Number(targetVacuumA) || 18.0));
    const s = cloneStruct(struct);
    const L = s.lattice;
    const oldC = vNorm(L[2]) || 1;
    // Unwrap atoms across the largest vacuum gap so slab stays contiguous!
    const an = analyzeStructure(s);
    const shiftFrac = an.gapStart + (an.vacuumA / oldC) / 2; // midpoint of vacuum -> put at z=0
    const unwrappedZ = s.atoms.map(a => wrapFrac(a.frac[2] - shiftFrac));
    const zMin = Math.min(...unwrappedZ);
    const zMax = Math.max(...unwrappedZ);
    const zCenterFrac = (zMin + zMax) / 2;
    const slabThickA = (zMax - zMin) * oldC;
    const newC = slabThickA + vac;
    const cUnit = vScale(L[2], 1 / oldC);
    const newL = [L[0], L[1], vScale(cUnit, newC)];

    const newAtoms = s.atoms.map((a, idx) => {
      const zRelA = (unwrappedZ[idx] - zCenterFrac) * oldC;
      const newFz = centerZ ? (0.5 + zRelA / newC) : (0.1 + (unwrappedZ[idx] - zMin) * oldC / newC);
      return { ...a, frac: [wrapFrac(a.frac[0]), wrapFrac(a.frac[1]), wrapFrac(newFz)] };
    });
    return normalizeStructure({ ...s, lattice: newL, atoms: newAtoms });
  }

  // Swap slab vacuum axis (c <-> a or c <-> b)
  function swapLatticeAxes(struct, axisA = 0, axisB = 2) {
    const s = cloneStruct(struct);
    const L = [s.lattice[0], s.lattice[1], s.lattice[2]];
    const tmp = L[axisA]; L[axisA] = L[axisB]; L[axisB] = tmp;
    const atoms = s.atoms.map(at => {
      const f = [...at.frac];
      const tf = f[axisA]; f[axisA] = f[axisB]; f[axisB] = tf;
      const sd = [...at.sd];
      const tsd = sd[axisA]; sd[axisA] = sd[axisB]; sd[axisB] = tsd;
      return { ...at, frac: f, sd };
    });
    // Ensure right-handed cell
    if (det3(L) < 0) {
      L[2] = vScale(L[2], -1);
      atoms.forEach(a => { a.frac[2] = wrapFrac(-a.frac[2]); });
    }
    return normalizeStructure({ ...s, lattice: L, atoms });
  }

  // Apply Uniaxial or Biaxial Strain (%) — preserves fractional coords (and preserves vacuum if 2D slab and eps_zz = 0)
  function applyStrain(struct, exxPct, eyyPct, ezzPct) {
    const fx = 1 + (Number(exxPct) || 0) / 100;
    const fy = 1 + (Number(eyyPct) || 0) / 100;
    const fz = 1 + (Number(ezzPct) || 0) / 100;
    const s = cloneStruct(struct);
    const newL = s.lattice.map(v => [v[0] * fx, v[1] * fy, v[2] * fz]);
    return normalizeStructure({ ...s, lattice: newL });
  }

  function deleteAtomAt(struct, index) {
    const s = cloneStruct(struct);
    if (index < 0 || index >= s.atoms.length || s.atoms.length <= 1) return s;
    s.atoms.splice(index, 1);
    return normalizeStructure(s);
  }

  function substituteAtomAt(struct, index, newEl) {
    const s = cloneStruct(struct);
    if (index < 0 || index >= s.atoms.length) return s;
    s.atoms[index].el = cleanElementSymbol(newEl);
    return normalizeStructure(s);
  }

  function addAdatom(struct, el, u, v, w) {
    const s = cloneStruct(struct);
    s.atoms.push({
      el: cleanElementSymbol(el),
      frac: [Number(u) || 0, Number(v) || 0, Number(w) || 0],
      sd: [true, true, true],
      mag: null
    });
    return normalizeStructure(s);
  }

  function batchSelectiveDynamics(struct, mode, opts = {}) {
    const s = cloneStruct(struct);
    s.selectiveDynamics = true;
    const flags = Array.isArray(opts.flags) ? opts.flags.map(Boolean) : [false, false, false];
    const zMin = Number(opts.zMin ?? 0);
    const zMax = Number(opts.zMax ?? 1);
    const targetEl = opts.species ? cleanElementSymbol(opts.species) : "";
    const targetIdx = opts.atomIndex;

    s.atoms.forEach((a, idx) => {
      if (mode === "all") {
        a.sd = [...flags];
      } else if (mode === "zrange") {
        const fz = wrapFrac(a.frac[2]);
        if (fz >= zMin - 1e-6 && fz <= zMax + 1e-6) a.sd = [...flags];
      } else if (mode === "species") {
        if (a.el === targetEl) a.sd = [...flags];
      } else if (mode === "atom") {
        if (idx === targetIdx) a.sd = [...flags];
      }
    });
    return normalizeStructure(s);
  }

  // Compute nearest neighbors (PBC minimum-image) for atom inspector
  function computeAtomNeighbors(struct, atomIdx, maxCutoffScale = 1.28) {
    if (!struct || atomIdx < 0 || atomIdx >= struct.atoms.length) return { bonds: [], angles: [] };
    const L = struct.lattice;
    const paw = global.VASPAN_PAW_DATA;
    const src = struct.atoms[atomIdx];
    const rSrc = paw ? paw.getPawInfo(src.el).covR : 1.3;
    const bonds = [];

    for (let j = 0; j < struct.atoms.length; j++) {
      const dst = struct.atoms[j];
      const rDst = paw ? paw.getPawInfo(dst.el).covR : 1.3;
      const cutoff = Math.max(1.8, (rSrc + rDst) * maxCutoffScale);
      for (let da = -1; da <= 1; da++) {
        for (let db = -1; db <= 1; db++) {
          for (let dc = -1; dc <= 1; dc++) {
            if (j === atomIdx && da === 0 && db === 0 && dc === 0) continue;
            const df = [
              dst.frac[0] + da - src.frac[0],
              dst.frac[1] + db - src.frac[1],
              dst.frac[2] + dc - src.frac[2]
            ];
            const dr = fracToCart(L, df);
            const dist = vNorm(dr);
            if (dist > 0.35 && dist <= cutoff) {
              bonds.push({ toIdx: j, el: dst.el, dist, vec: dr, shift: [da, db, dc] });
            }
          }
        }
      }
    }
    bonds.sort((a, b) => a.dist - b.dist);
    const topBonds = bonds.slice(0, 12);
    const angles = [];
    for (let i = 0; i < Math.min(topBonds.length, 6); i++) {
      for (let k = i + 1; k < Math.min(topBonds.length, 6); k++) {
        const b1 = topBonds[i], b2 = topBonds[k];
        const cosT = Math.max(-1, Math.min(1, vDot(b1.vec, b2.vec) / ((b1.dist * b2.dist) || 1)));
        angles.push({
          label: `${b1.el}${b1.toIdx + 1}–${src.el}${atomIdx + 1}–${b2.el}${b2.toIdx + 1}`,
          deg: Math.acos(cosT) * DEG
        });
      }
    }
    return { bonds: topBonds, angles: angles.slice(0, 8) };
  }

  // ---------- 5. Exact VASP 5 POSCAR & CIF Exporters ----------
  function fmtNum(v, w = 18, dec = 12) {
    const s = (Math.abs(v) < 1e-12 ? 0 : v).toFixed(dec);
    return s.padStart(w, " ");
  }

  function exportPoscar(struct) {
    const s = normalizeStructure(struct);
    const sp = getSpeciesSummary(s);
    const lines = [];
    lines.push(s.comment || `${sp.formula} generated by VaspAn`);
    lines.push("   1.00000000000000");
    s.lattice.forEach(vec => {
      lines.push(`  ${fmtNum(vec[0], 19, 14)} ${fmtNum(vec[1], 19, 14)} ${fmtNum(vec[2], 19, 14)}`);
    });
    lines.push("   " + sp.order.map(sym => sym.padStart(3, " ")).join("  "));
    lines.push("   " + sp.order.map(sym => String(sp.counts[sym]).padStart(3, " ")).join("  "));
    if (s.selectiveDynamics) lines.push("Selective dynamics");
    lines.push(s.coordMode === "Cartesian" ? "Cartesian" : "Direct");
    s.atoms.forEach(at => {
      const c = s.coordMode === "Cartesian" ? fracToCart(s.lattice, at.frac) : at.frac;
      const coordStr = `  ${fmtNum(c[0], 18, 12)} ${fmtNum(c[1], 18, 12)} ${fmtNum(c[2], 18, 12)}`;
      if (s.selectiveDynamics) {
        const flags = (at.sd || [true, true, true]).map(b => b ? "T" : "F").join("  ");
        lines.push(`${coordStr}   ${flags}`);
      } else {
        lines.push(coordStr);
      }
    });
    return lines.join("\n") + "\n";
  }

  function exportCif(struct) {
    const s = normalizeStructure(struct);
    const p = latticeToCellParams(s.lattice);
    const sp = getSpeciesSummary(s);
    const tag = (sp.formula || "VaspAn_Structure").replace(/[^A-Za-z0-9_]/g, "");
    const lines = [
      `data_${tag}`,
      `_audit_creation_method 'VaspAn Structure Workbench'`,
      `_cell_length_a    ${p.a.toFixed(6)}`,
      `_cell_length_b    ${p.b.toFixed(6)}`,
      `_cell_length_c    ${p.c.toFixed(6)}`,
      `_cell_angle_alpha ${p.alpha.toFixed(4)}`,
      `_cell_angle_beta  ${p.beta.toFixed(4)}`,
      `_cell_angle_gamma ${p.gamma.toFixed(4)}`,
      `_symmetry_space_group_name_H-M 'P 1'`,
      `_symmetry_Int_Tables_number 1`,
      `loop_`,
      `  _atom_site_label`,
      `  _atom_site_type_symbol`,
      `  _atom_site_fract_x`,
      `  _atom_site_fract_y`,
      `  _atom_site_fract_z`,
      `  _atom_site_occupancy`
    ];
    const perEl = {};
    s.atoms.forEach(at => {
      perEl[at.el] = (perEl[at.el] || 0) + 1;
      lines.push(
        `  ${(at.el + perEl[at.el]).padEnd(6)} ${at.el.padEnd(4)} ` +
        `${wrapFrac(at.frac[0]).toFixed(6).padStart(10)} ` +
        `${wrapFrac(at.frac[1]).toFixed(6).padStart(10)} ` +
        `${wrapFrac(at.frac[2]).toFixed(6).padStart(10)}  1.0000`
      );
    });
    return lines.join("\n") + "\n";
  }

  // ---------- 6. VESTA / CastAn-Parity Builders: Slab Cutter, Adsorption, Janus, Full 7-Mode Strain & Extra Exporters ----------
  const ADSORBATE_MOLECULES = {
    H2:  [{ el: "H", dx: 0, dy: 0, dz: 0 }, { el: "H", dx: 0, dy: 0, dz: 0.74 }],
    O2:  [{ el: "O", dx: 0, dy: 0, dz: 0 }, { el: "O", dx: 0, dy: 0, dz: 1.21 }],
    H2O: [{ el: "O", dx: 0, dy: 0, dz: 0 }, { el: "H", dx: 0.76, dy: 0, dz: 0.59 }, { el: "H", dx: -0.76, dy: 0, dz: 0.59 }],
    OH:  [{ el: "O", dx: 0, dy: 0, dz: 0 }, { el: "H", dx: 0, dy: 0, dz: 0.97 }],
    OOH: [{ el: "O", dx: 0, dy: 0, dz: 0 }, { el: "O", dx: 0.65, dy: 0, dz: 1.28 }, { el: "H", dx: 1.38, dy: 0, dz: 1.65 }],
    CO:  [{ el: "C", dx: 0, dy: 0, dz: 0 }, { el: "O", dx: 0, dy: 0, dz: 1.13 }],
    CO2: [{ el: "C", dx: 0, dy: 0, dz: 0 }, { el: "O", dx: 0, dy: 0, dz: 1.16 }, { el: "O", dx: 0, dy: 0, dz: -1.16 }],
    NH3: [{ el: "N", dx: 0, dy: 0, dz: 0 }, { el: "H", dx: 0.94, dy: 0, dz: 0.38 }, { el: "H", dx: -0.47, dy: 0.81, dz: 0.38 }, { el: "H", dx: -0.47, dy: -0.81, dz: 0.38 }],
    N2:  [{ el: "N", dx: 0, dy: 0, dz: 0 }, { el: "N", dx: 0, dy: 0, dz: 1.10 }],
    NO:  [{ el: "N", dx: 0, dy: 0, dz: 0 }, { el: "O", dx: 0, dy: 0, dz: 1.15 }]
  };

  const STRAIN_MODES_META = {
    biaxial: {
      key: "biaxial", label: "Biaxial In-Plane (εxx = εyy)", shortTag: "biaxial",
      formula: "F = diag(1+ε, 1+ε, 1)  ·  a′ = a(1+ε), b′ = b(1+ε)",
      desc: "Uniform isotropic in-plane tension/compression along x & y (2D monolayers & epitaxial films). Vacuum c stays unchanged.",
      hasPoisson: false, hasZMode: false, hasShearKind: false, isCustom: false
    },
    uniaxial_x: {
      key: "uniaxial_x", label: "Uniaxial-X / Zigzag (εxx)", shortTag: "uniaxial_x",
      formula: "F = diag(1+ε, 1−ν·ε, 1)  ·  stretched along x (a-axis)",
      desc: "Stretches/compresses strictly along Cartesian x (zigzag). Set Poisson ν = 0 for fixed transverse length or ν ≈ 0.25 for pre-relaxed guess.",
      hasPoisson: true, hasZMode: false, hasShearKind: false, isCustom: false
    },
    uniaxial_y: {
      key: "uniaxial_y", label: "Uniaxial-Y / Armchair (εyy)", shortTag: "uniaxial_y",
      formula: "F = diag(1−ν·ε, 1+ε, 1)  ·  stretched along y (armchair)",
      desc: "Stretches/compresses strictly along Cartesian y (armchair, orthogonal to a). Ideal for anisotropic modulus Y_y & Poisson ν_yx.",
      hasPoisson: true, hasZMode: false, hasShearKind: false, isCustom: false
    },
    uniaxial_z: {
      key: "uniaxial_z", label: "Out-of-Plane / Vertical (εzz)", shortTag: "vertical_z",
      formula: "F = diag(1, 1, 1+ε)  ·  out-of-plane c / slab z-strain",
      desc: "Compresses or expands along Cartesian z. Scale cell c for 3D bulk / vdW stacks, or slab atomic z keeping vacuum fixed.",
      hasPoisson: false, hasZMode: true, hasShearKind: false, isCustom: false
    },
    shear_xy: {
      key: "shear_xy", label: "In-Plane Shear (γxy)", shortTag: "shear_xy",
      formula: "F_xy = F_yx = γ/2 (pure) or F_xy = γ (simple)  ·  C₆₆",
      desc: "Applies in-plane angular shear distortion γ_xy preserving area to first order (2D shear modulus C₆₆ & piezoelectric shear).",
      hasPoisson: false, hasZMode: false, hasShearKind: true, isCustom: false
    },
    hydrostatic: {
      key: "hydrostatic", label: "Hydrostatic / Volumetric (εV)", shortTag: "hydrostatic",
      formula: "F = (1+ε_V)^(1/3)·I  ·  V′ = V₀(1+ε_V)",
      desc: "Isotropic 3D uniform dilation/compression scaling a, b, c identically by (1 + ΔV/V₀)^(1/3) for Birch–Murnaghan EOS & B₀.",
      hasPoisson: false, hasZMode: false, hasShearKind: false, isCustom: false
    },
    custom: {
      key: "custom", label: "Custom 3×3 Voigt Strain Tensor", shortTag: "custom",
      formula: "F = I + ε  (symmetric Voigt: εxx, εyy, εzz, γxy, γxz, γyz)",
      desc: "Full 6-component symmetric strain tensor for arbitrary anisotropic, triaxial, or combined biaxial + shear deformations.",
      hasPoisson: false, hasZMode: false, hasShearKind: false, isCustom: true
    }
  };

  function applyFullStrainTensor(struct, opts = {}) {
    const s = cloneStruct(struct);
    const mode = opts.mode || "biaxial";
    const eps = (Number(opts.epsPct) || 0) / 100;
    const nu = Number(opts.poissonGuess) || 0;
    const zMode = opts.zMode || "cell_c";
    const shearKind = opts.shearKind || "pure";

    let F = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
    if (mode === "biaxial") {
      F = [[1 + eps, 0, 0], [0, 1 + eps, 0], [0, 0, 1]];
    } else if (mode === "uniaxial_x") {
      F = [[1 + eps, 0, 0], [0, 1 - nu * eps, 0], [0, 0, 1]];
    } else if (mode === "uniaxial_y") {
      F = [[1 - nu * eps, 0, 0], [0, 1 + eps, 0], [0, 0, 1]];
    } else if (mode === "uniaxial_z") {
      if (zMode === "slab_atoms") {
        // Keep lattice c unchanged, scale atomic Cartesian z around slab COM
        const carts = s.atoms.map(a => fracToCart(s.lattice, a.frac));
        const zAvg = carts.reduce((acc, c) => acc + c[2], 0) / Math.max(1, carts.length);
        s.atoms = s.atoms.map((a, idx) => {
          const c = carts[idx];
          const nc = [c[0], c[1], zAvg + (c[2] - zAvg) * (1 + eps)];
          return { ...a, frac: cartToFrac(s.lattice, nc) };
        });
        s.comment = `${(s.comment || "Structure").split("|")[0].trim()} | vertical_z slab ${(eps * 100).toFixed(1)}%`;
        return normalizeStructure(s);
      }
      F = [[1, 0, 0], [0, 1, 0], [0, 0, 1 + eps]];
    } else if (mode === "shear_xy") {
      if (shearKind === "simple") {
        F = [[1, eps, 0], [0, 1, 0], [0, 0, 1]];
      } else {
        F = [[1, eps * 0.5, 0], [eps * 0.5, 1, 0], [0, 0, 1]];
      }
    } else if (mode === "hydrostatic") {
      const sc = Math.cbrt(Math.max(0.2, 1 + eps));
      F = [[sc, 0, 0], [0, sc, 0], [0, 0, sc]];
    } else if (mode === "custom") {
      const ct = opts.customTensor || {};
      const exx = (Number(ct.exx) || 0) / 100;
      const eyy = (Number(ct.eyy) || 0) / 100;
      const ezz = (Number(ct.ezz) || 0) / 100;
      const gxy = (Number(ct.gxy) || 0) / 100;
      const gxz = (Number(ct.gxz) || 0) / 100;
      const gyz = (Number(ct.gyz) || 0) / 100;
      F = [
        [1 + exx, gxy * 0.5, gxz * 0.5],
        [gxy * 0.5, 1 + eyy, gyz * 0.5],
        [gxz * 0.5, gyz * 0.5, 1 + ezz]
      ];
    }

    s.lattice = s.lattice.map(v => [
      F[0][0] * v[0] + F[0][1] * v[1] + F[0][2] * v[2],
      F[1][0] * v[0] + F[1][1] * v[1] + F[1][2] * v[2],
      F[2][0] * v[0] + F[2][1] * v[1] + F[2][2] * v[2]
    ]);
    const tag = mode === "custom" ? "custom-voigt" : `${mode} ${(eps * 100 >= 0 ? "+" : "")}${(eps * 100).toFixed(1)}%`;
    s.comment = `${(s.comment || "Structure").split("|")[0].trim()} | ${tag}`;
    return normalizeStructure(s);
  }

  function renderStrainSchematicSvg(mode, epsPct) {
    const e = Math.max(-15, Math.min(15, Number(epsPct) || 0));
    const vis = (e === 0 ? 12 : Math.sign(e) * Math.max(6, Math.min(18, Math.abs(e) * 2.2)));
    const cx = 118, cy = 57, hw = 42, hh = 26;
    let pts = [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]];
    let arrows = "";
    const col = e < 0 ? "#2563eb" : "#b45309";
    if (mode === "biaxial" || mode === "hydrostatic") {
      const s = 1 + vis / 65;
      pts = pts.map(([x, y]) => [x * s, y * s]);
      arrows = `<path d="M${cx - hw - 18},${cy} L${cx - hw - 4},${cy} M${cx + hw + 4},${cy} L${cx + hw + 18},${cy} M${cx},${cy - hh - 16} L${cx},${cy - hh - 4} M${cx},${cy + hh + 4} L${cx},${cy + hh + 16}" stroke="${col}" stroke-width="2" stroke-linecap="round"/>`;
    } else if (mode === "uniaxial_x") {
      const sx = 1 + vis / 55, sy = 1 - vis / 180;
      pts = pts.map(([x, y]) => [x * sx, y * sy]);
      arrows = `<path d="M${cx - hw - 22},${cy} L${cx - hw - 5},${cy} M${cx + hw + 5},${cy} L${cx + hw + 22},${cy}" stroke="${col}" stroke-width="2.2" stroke-linecap="round"/>`;
    } else if (mode === "uniaxial_y" || mode === "uniaxial_z") {
      const sx = 1 - vis / 180, sy = 1 + vis / 55;
      pts = pts.map(([x, y]) => [x * sx, y * sy]);
      arrows = `<path d="M${cx},${cy - hh - 18} L${cx},${cy - hh - 4} M${cx},${cy + hh + 4} L${cx},${cy + hh + 18}" stroke="${col}" stroke-width="2.2" stroke-linecap="round"/>`;
    } else if (mode === "shear_xy") {
      const sh = vis / 48;
      pts = pts.map(([x, y]) => [x - y * sh, y]);
      arrows = `<path d="M${cx - 24},${cy - hh - 10} L${cx + 24},${cy - hh - 10} M${cx + 24},${cy + hh + 10} L${cx - 24},${cy + hh + 10}" stroke="${col}" stroke-width="2" stroke-linecap="round"/>`;
    } else {
      const s = 1 + vis / 70, sh = vis / 75;
      pts = pts.map(([x, y]) => [x * s - y * sh, y * (1 + vis / 95)]);
    }
    const poly = pts.map(([x, y]) => `${(cx + x).toFixed(1)},${(cy + y).toFixed(1)}`).join(" ");
    const refPoly = `${cx - hw},${cy - hh} ${cx + hw},${cy - hh} ${cx + hw},${cy + hh} ${cx - hw},${cy + hh}`;
    const lbl = mode === "uniaxial_z" ? "z (c)" : "y (b)";
    return `<rect x="1" y="1" width="234" height="112" rx="6" fill="#fcfaf7" stroke="#e7ded4"/>
      <polygon points="${refPoly}" fill="none" stroke="#94a3b8" stroke-width="1.3" stroke-dasharray="4 3"/>
      <polygon points="${poly}" fill="rgba(180,83,9,0.12)" stroke="${col}" stroke-width="2"/>
      ${arrows}
      <text x="12" y="17" font-size="9.5" fill="#64748b" font-family="sans-serif">Dashed: 0% pristine</text>
      <text x="164" y="17" font-size="9.5" font-weight="700" fill="${col}" font-family="sans-serif">ε = ${(e >= 0 ? "+" : "")}${e.toFixed(1)}%</text>
      <text x="210" y="${cy + 3}" font-size="9.5" font-weight="700" fill="#475569">x (a)</text>
      <text x="${cx + 5}" y="29" font-size="9.5" font-weight="700" fill="#475569">${lbl}</text>`;
  }

  function updateLatticeParams(struct, params) {
    const s = cloneStruct(struct);
    const cur = latticeToCellParams(s.lattice);
    const a = Math.max(0.5, Number(params.a) || cur.a);
    const b = Math.max(0.5, Number(params.b) || cur.b);
    const c = Math.max(0.5, Number(params.c) || cur.c);
    const alpha = Math.max(15, Math.min(165, Number(params.alpha) || cur.alpha));
    const beta = Math.max(15, Math.min(165, Number(params.beta) || cur.beta));
    const gamma = Math.max(15, Math.min(165, Number(params.gamma) || cur.gamma));
    s.lattice = cellParamsToLattice(a, b, c, alpha, beta, gamma);
    return normalizeStructure(s);
  }

  function cutSurfaceSlab(struct, h, k, l, layers = 1) {
    const H = Math.round(Number(h) || 0), K = Math.round(Number(k) || 0), L = Math.round(Number(l) || 0);
    const nLay = Math.max(1, Math.min(10, Math.round(Number(layers) || 1)));
    if (H === 0 && K === 0 && L === 0) return cloneStruct(struct);
    // Clean orthogonal/Miller basis construction for common planes + general plane
    const s0 = normalizeStructure(struct);
    const [a1, a2, a3] = s0.lattice;
    let uVec, vVec, wVec;
    if (H === 0 && K === 0) {
      uVec = a1; vVec = a2; wVec = vScale(a3, nLay);
    } else if (K === 0 && L === 0) {
      uVec = a2; vVec = a3; wVec = vScale(a1, nLay);
    } else if (H === 0 && L === 0) {
      uVec = a3; vVec = a1; wVec = vScale(a2, nLay);
    } else if (H === 1 && K === 1 && L === 0) {
      uVec = vSub(a1, a2); vVec = a3; wVec = vScale(vAdd(a1, a2), nLay);
    } else if (H === 1 && K === 1 && L === 1) {
      uVec = vSub(a1, a2); vVec = vSub(a2, a3); wVec = vScale(vAdd(vAdd(a1, a2), a3), nLay);
    } else {
      // General normal vector via reciprocal lattice G = h b1 + k b2 + l b3
      const vol = Math.abs(vDot(a1, vCross(a2, a3))) || 1;
      const b1 = vScale(vCross(a2, a3), 1 / vol);
      const b2 = vScale(vCross(a3, a1), 1 / vol);
      const b3 = vScale(vCross(a1, a2), 1 / vol);
      const normal = vAdd(vAdd(vScale(b1, H), vScale(b2, K)), vScale(b3, L));
      const nHat = vScale(normal, 1 / (vNorm(normal) || 1));
      const trial = Math.abs(vDot(a1, nHat)) < 0.9 ? a1 : a2;
      const e1 = vSub(trial, vScale(nHat, vDot(trial, nHat)));
      uVec = vScale(e1, vNorm(a1) / (vNorm(e1) || 1));
      const e2 = vCross(nHat, uVec);
      vVec = vScale(e2, vNorm(a2) / (vNorm(e2) || 1));
      const dHkl = 1 / (vNorm(normal) || 0.25);
      wVec = vScale(nHat, Math.max(2.5, dHkl) * nLay);
    }
    // Rotate frame so uVec lies along +x, vVec in xy-plane, wVec along +z
    const ex = vScale(uVec, 1 / (vNorm(uVec) || 1));
    const ezRaw = vCross(uVec, vVec);
    const ez = vScale(ezRaw, (vDot(ezRaw, wVec) < 0 ? -1 : 1) / (vNorm(ezRaw) || 1));
    const ey = vCross(ez, ex);
    const toNew = (vec) => [vDot(vec, ex), vDot(vec, ey), vDot(vec, ez)];
    const newLat = [toNew(uVec), toNew(vVec), toNew(wVec)];
    if (newLat[2][2] < 0) newLat[2] = vScale(newLat[2], -1);

    const atoms = [];
    const seen = [];
    const rng = Math.min(3, nLay + 1);
    for (let ia = -rng; ia <= rng; ia++) {
      for (let ib = -rng; ib <= rng; ib++) {
        for (let ic = -rng; ic <= rng; ic++) {
          for (const at of s0.atoms) {
            const cart = fracToCart(s0.lattice, [at.frac[0] + ia, at.frac[1] + ib, at.frac[2] + ic]);
            const rot = toNew(cart);
            const f = cartToFrac(newLat, rot);
            if (f[0] >= -1e-4 && f[0] < 1 - 1e-4 && f[1] >= -1e-4 && f[1] < 1 - 1e-4 && f[2] >= -1e-4 && f[2] < 1 - 1e-4) {
              const wf = [wrapFrac(f[0]), wrapFrac(f[1]), wrapFrac(f[2])];
              const dup = seen.some(p => {
                let d0 = Math.abs(p[0] - wf[0]); if (d0 > 0.5) d0 = 1 - d0;
                let d1 = Math.abs(p[1] - wf[1]); if (d1 > 0.5) d1 = 1 - d1;
                let d2 = Math.abs(p[2] - wf[2]); if (d2 > 0.5) d2 = 1 - d2;
                return d0 * d0 + d1 * d1 + d2 * d2 < 1e-4;
              });
              if (!dup) {
                seen.push(wf);
                atoms.push({ el: at.el, frac: wf, sd: [true, true, true], mag: at.mag || 0 });
              }
            }
          }
        }
      }
    }
    const out = {
      ...cloneStruct(s0),
      comment: `${(s0.comment || "Slab").split("|")[0].trim()} | (${H}${K}${L}) ${nLay}L`,
      lattice: newLat,
      atoms: atoms.length ? atoms : cloneStruct(s0).atoms
    };
    return normalizeStructure(out);
  }

  function detectAdsorptionSites(struct, siteType = "top", side = "top") {
    const s = normalizeStructure(struct);
    if (!s.atoms.length) return [];
    const carts = s.atoms.map((a, idx) => ({ idx, el: a.el, frac: a.frac, cart: fracToCart(s.lattice, a.frac) }));
    const zVals = carts.map(c => c.cart[2]);
    const zExt = side === "bottom" ? Math.min(...zVals) : Math.max(...zVals);
    const surf = carts.filter(c => Math.abs(c.cart[2] - zExt) <= 1.35);
    const sites = [];
    const addUnique = (label, u, v, zRef, kind) => {
      const wu = wrapFrac(u), wv = wrapFrac(v);
      const dup = sites.some(p => {
        let du = Math.abs(p.u - wu); if (du > 0.5) du = 1 - du;
        let dv = Math.abs(p.v - wv); if (dv > 0.5) dv = 1 - dv;
        return du * du + dv * dv < 0.002;
      });
      if (!dup) sites.push({ id: `${kind}_${sites.length + 1}`, label, u: wu, v: wv, zRef, kind });
    };

    if (siteType === "top") {
      surf.forEach(a => addUnique(`Top-${a.el}${a.idx + 1} (${a.frac[0].toFixed(2)}, ${a.frac[1].toFixed(2)})`, a.frac[0], a.frac[1], a.cart[2], "top"));
    } else if (siteType === "bridge") {
      for (let i = 0; i < surf.length; i++) {
        for (let j = i + 1; j < surf.length; j++) {
          for (let da = -1; da <= 1; da++) {
            for (let db = -1; db <= 1; db++) {
              const df = [surf[j].frac[0] + da - surf[i].frac[0], surf[j].frac[1] + db - surf[i].frac[1], 0];
              const d = vNorm(fracToCart(s.lattice, df));
              if (d > 1.2 && d < 4.3) {
                const mu = surf[i].frac[0] + df[0] * 0.5, mv = surf[i].frac[1] + df[1] * 0.5;
                addUnique(`Bridge ${surf[i].el}${surf[i].idx + 1}-${surf[j].el}${surf[j].idx + 1} (${wrapFrac(mu).toFixed(2)}, ${wrapFrac(mv).toFixed(2)})`, mu, mv, (surf[i].cart[2] + surf[j].cart[2]) * 0.5, "bridge");
              }
            }
          }
        }
      }
      if (!sites.length && surf.length) {
        addUnique(`Bridge-a (${wrapFrac(surf[0].frac[0] + 0.5).toFixed(2)}, ${surf[0].frac[1].toFixed(2)})`, surf[0].frac[0] + 0.5, surf[0].frac[1], surf[0].cart[2], "bridge");
      }
    } else if (siteType === "hollow3") {
      // Include PBC image points of surface atoms for single-atom surface cells
      const pts = [];
      surf.forEach(a => {
        for (let da = 0; da <= 1; da++) for (let db = 0; db <= 1; db++) {
          pts.push({ el: a.el, u: a.frac[0] + da, v: a.frac[1] + db, cart: fracToCart(s.lattice, [a.frac[0] + da, a.frac[1] + db, a.frac[2]]), z: a.cart[2] });
        }
      });
      for (let i = 0; i < pts.length && sites.length < 16; i++) {
        for (let j = i + 1; j < pts.length && sites.length < 16; j++) {
          const d12 = vNorm(vSub(pts[i].cart, pts[j].cart));
          if (d12 < 1.2 || d12 > 4.2) continue;
          for (let k = j + 1; k < pts.length && sites.length < 16; k++) {
            const d13 = vNorm(vSub(pts[i].cart, pts[k].cart));
            const d23 = vNorm(vSub(pts[j].cart, pts[k].cart));
            if (d13 >= 1.2 && d13 <= 4.2 && d23 >= 1.2 && d23 <= 4.2) {
              const mu = (pts[i].u + pts[j].u + pts[k].u) / 3;
              const mv = (pts[i].v + pts[j].v + pts[k].v) / 3;
              const mz = (pts[i].z + pts[j].z + pts[k].z) / 3;
              addUnique(`Hollow-3 (${wrapFrac(mu).toFixed(2)}, ${wrapFrac(mv).toFixed(2)})`, mu, mv, mz, "hollow3");
            }
          }
        }
      }
      if (!sites.length && surf.length) {
        addUnique(`Hollow-3A (0.33, 0.67)`, 1 / 3, 2 / 3, zExt, "hollow3");
        addUnique(`Hollow-3B (0.67, 0.33)`, 2 / 3, 1 / 3, zExt, "hollow3");
      }
    } else if (siteType === "hollow4") {
      addUnique(`Hollow-4 (0.50, 0.50)`, 0.5, 0.5, zExt, "hollow4");
      if (surf.length) {
        addUnique(`Hollow-4B (${wrapFrac(surf[0].frac[0] + 0.5).toFixed(2)}, ${wrapFrac(surf[0].frac[1] + 0.5).toFixed(2)})`, surf[0].frac[0] + 0.5, surf[0].frac[1] + 0.5, zExt, "hollow4");
      }
    } else {
      addUnique(`Custom (0.33, 0.67)`, 1 / 3, 2 / 3, zExt, "custom");
    }
    return sites.slice(0, 24);
  }

  function placeAdsorbate(struct, speciesKey, u, v, heightAng = 1.8, side = "top", orient = "vertical", customW = null) {
    const s = cloneStruct(struct);
    const L = s.lattice;
    const carts = s.atoms.map(a => fracToCart(L, a.frac));
    const zVals = carts.map(c => c[2]);
    const zSurf = zVals.length ? (side === "bottom" ? Math.min(...zVals) : Math.max(...zVals)) : 0;
    const sign = side === "bottom" ? -1 : 1;
    const baseXY = fracToCart(L, [Number(u) || 0, Number(v) || 0, customW != null ? Number(customW) : 0]);
    const baseZ = customW != null ? baseXY[2] : (zSurf + sign * Math.max(0.5, Number(heightAng) || 1.8));
    const baseCart = [baseXY[0], baseXY[1], baseZ];

    const mol = ADSORBATE_MOLECULES[speciesKey];
    const pieces = mol
      ? mol.map(p => orient === "horizontal"
          ? { el: p.el, dx: p.dz, dy: p.dx, dz: p.dy }
          : { el: p.el, dx: p.dx, dy: p.dy, dz: p.dz * sign })
      : [{ el: cleanElementSymbol(speciesKey || "H"), dx: 0, dy: 0, dz: 0 }];

    pieces.forEach(p => {
      const c = [baseCart[0] + p.dx, baseCart[1] + p.dy, baseCart[2] + p.dz];
      const f = cartToFrac(L, c);
      s.atoms.push({ el: p.el, frac: [wrapFrac(f[0]), wrapFrac(f[1]), wrapFrac(f[2])], sd: [true, true, true], mag: 0 });
    });
    return normalizeStructure(s);
  }

  function applyJanusLayerSubstitution(struct, side = "top", fromEl = "S", toEl = "Se") {
    const s = cloneStruct(struct);
    const fSym = cleanElementSymbol(fromEl), tSym = cleanElementSymbol(toEl);
    const matches = s.atoms.map((a, idx) => ({ idx, el: a.el, z: fracToCart(s.lattice, a.frac)[2] })).filter(x => x.el === fSym);
    if (!matches.length) return normalizeStructure(s);
    const zRef = side === "bottom" ? Math.min(...matches.map(m => m.z)) : Math.max(...matches.map(m => m.z));
    let count = 0;
    matches.forEach(m => {
      if (Math.abs(m.z - zRef) <= 0.65) {
        s.atoms[m.idx].el = tSym;
        count++;
      }
    });
    if (count > 0) s.comment = `${(s.comment || "Structure").split("|")[0].trim()} | Janus ${side} ${fSym}→${tSym}`;
    return normalizeStructure(s);
  }

  function wrapAllAtoms(struct) {
    const s = cloneStruct(struct);
    s.atoms.forEach(a => { a.frac = [wrapFrac(a.frac[0]), wrapFrac(a.frac[1]), wrapFrac(a.frac[2])]; });
    return normalizeStructure(s);
  }

  function sortAtoms(struct, by = "z") {
    const s = cloneStruct(struct);
    if (by === "z") {
      s.atoms.sort((a, b) => fracToCart(s.lattice, a.frac)[2] - fracToCart(s.lattice, b.frac)[2]);
      return s;
    }
    return normalizeStructure(s);
  }

  function exportCastepCell(struct) {
    const s = normalizeStructure(struct);
    const lines = ["%BLOCK LATTICE_CART", "ang"];
    s.lattice.forEach(v => lines.push(`  ${v[0].toFixed(10).padStart(16)} ${v[1].toFixed(10).padStart(16)} ${v[2].toFixed(10).padStart(16)}`));
    lines.push("%ENDBLOCK LATTICE_CART", "", "%BLOCK POSITIONS_FRAC");
    s.atoms.forEach(a => lines.push(`  ${a.el.padEnd(3)} ${wrapFrac(a.frac[0]).toFixed(10).padStart(15)} ${wrapFrac(a.frac[1]).toFixed(10).padStart(15)} ${wrapFrac(a.frac[2]).toFixed(10).padStart(15)}`));
    lines.push("%ENDBLOCK POSITIONS_FRAC", "", "FIX_ALL_CELL : true", "KPOINTS_MP_SPACING : 0.03");
    return lines.join("\n") + "\n";
  }

  function exportXyz(struct) {
    const s = normalizeStructure(struct);
    const lines = [String(s.atoms.length), s.comment || getSpeciesSummary(s).formula];
    s.atoms.forEach(a => {
      const c = fracToCart(s.lattice, a.frac);
      lines.push(`${a.el.padEnd(3)} ${c[0].toFixed(8).padStart(14)} ${c[1].toFixed(8).padStart(14)} ${c[2].toFixed(8).padStart(14)}`);
    });
    return lines.join("\n") + "\n";
  }

  function exportXsd(struct) {
    const s = normalizeStructure(struct);
    const [a, b, c] = s.lattice;
    const atomTags = s.atoms.map((at, i) =>
      `        <Atom3d ID="${10 + i}" Name="${at.el}${i + 1}" Components="${at.el}" XYZ="${wrapFrac(at.frac[0]).toFixed(8)},${wrapFrac(at.frac[1]).toFixed(8)},${wrapFrac(at.frac[2]).toFixed(8)}"/>`
    ).join("\n");
    return `<?xml version="1.0" encoding="latin1"?>
<XSD Version="20.1" WrittenBy="VaspAn">
  <AtomisticTreeRoot ID="1" NumProperties="0">
    <SymmetrySystem ID="2" Name="${(s.comment || "VaspAn").replace(/[<>&"]/g, "")}">
      <MappingSet ID="3">
        <MappingFamily ID="4">
          <IdentityMapping ID="5" Element="1,0,0,0,0,1,0,0,0,0,1,0">
            <SpaceGroup ID="6" Name="P1" AVector="${a[0].toFixed(8)},${a[1].toFixed(8)},${a[2].toFixed(8)}" BVector="${b[0].toFixed(8)},${b[1].toFixed(8)},${b[2].toFixed(8)}" CVector="${c[0].toFixed(8)},${c[1].toFixed(8)},${c[2].toFixed(8)}"/>
${atomTags}
          </IdentityMapping>
        </MappingFamily>
      </MappingSet>
    </SymmetrySystem>
  </AtomisticTreeRoot>
</XSD>\n`;
  }

  global.VASPAN_STRUCT = {
    vNorm, vDot, vCross, vScale, vAdd, vSub,
    fracToCart, cartToFrac, cellParamsToLattice, latticeToCellParams, wrapFrac, cleanElementSymbol,
    getSpeciesSummary, normalizeStructure, analyzeStructure, getDefaultHighSymPath,
    parsePoscar, parseCif, parseCastepCell, parseXsd, parseXyz, parseAnyStructure,
    cloneStruct, buildSupercell, applyVacuumAndCenter, swapLatticeAxes, applyStrain,
    applyFullStrainTensor, renderStrainSchematicSvg, STRAIN_MODES_META, ADSORBATE_MOLECULES,
    updateLatticeParams, cutSurfaceSlab, detectAdsorptionSites, placeAdsorbate,
    applyJanusLayerSubstitution, wrapAllAtoms, sortAtoms,
    deleteAtomAt, substituteAtomAt, addAdatom, batchSelectiveDynamics, computeAtomNeighbors,
    exportPoscar, exportCif, exportCastepCell, exportXsd, exportXyz
  };
})(typeof window !== "undefined" ? window : globalThis);
