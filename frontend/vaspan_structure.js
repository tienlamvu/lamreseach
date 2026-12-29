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
      is2DSlab,
      vacuumA,
      slabThicknessA,
      gapStart,
      comFrac,
      crystalSystem,
      recommendGammaK
    };
  }

  // Standard High-Symmetry Band Paths by Crystal System
  function getDefaultHighSymPath(analysis) {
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

  global.VASPAN_STRUCT = {
    vNorm, vDot, vCross, vScale, vAdd, vSub,
    fracToCart, cartToFrac, cellParamsToLattice, latticeToCellParams, wrapFrac, cleanElementSymbol,
    getSpeciesSummary, normalizeStructure, analyzeStructure, getDefaultHighSymPath,
    parsePoscar, parseCif, parseCastepCell, parseXsd, parseXyz, parseAnyStructure,
    cloneStruct, buildSupercell, applyVacuumAndCenter, swapLatticeAxes, applyStrain,
    deleteAtomAt, substituteAtomAt, addAdatom, batchSelectiveDynamics, computeAtomNeighbors,
    exportPoscar, exportCif
  };
})(typeof window !== "undefined" ? window : globalThis);
