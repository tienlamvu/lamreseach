// ============================================================================
// VaspAn — CastAn / VESTA-Grade Interactive 3D Crystal Workbench Engine (v394)
// Exact feature parity with CastAn 3D View + VASP-native superpowers:
//   • Axis projections (a, b, c, a*, b*, c*, iso), step rotate/pan/zoom, fit
//   • Tools: Rotate, Marquee Box Select, Pan, Zoom, Distance, Angle, Adsorb, Delete
//   • Styles: Ball-and-stick, Stick, Space-filling (CPK), Polyhedral, Wireframe
//   • Boundary modes (Complete / In-Cell / Raw) & fractional range [min..max]
//   • Overlays: Bonds, Unit Cell Box, Labels, Adsorption Sites, Force Vectors,
//     Magnetic Spin Arrows (MAGMOM/OUTCAR), Selective Dynamics Rings,
//     3D Volumetric Δρ Electron Clouds & 2D Slice (CHGCAR)
//   • High-DPI Copy HD Image & PNG export
// ============================================================================

(function (global) {
  "use strict";

  function mat3Mul(A, B) {
    const out = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
    for (let i = 0; i < 3; i++)
      for (let j = 0; j < 3; j++)
        out[i][j] = A[i][0] * B[0][j] + A[i][1] * B[1][j] + A[i][2] * B[2][j];
    return out;
  }

  function mat3Vec(M, v) {
    return [
      M[0][0] * v[0] + M[0][1] * v[1] + M[0][2] * v[2],
      M[1][0] * v[0] + M[1][1] * v[1] + M[1][2] * v[2],
      M[2][0] * v[0] + M[2][1] * v[1] + M[2][2] * v[2]
    ];
  }

  function rotAxis(axis, rad) {
    const c = Math.cos(rad), s = Math.sin(rad), t = 1 - c;
    const len = Math.hypot(axis[0], axis[1], axis[2]) || 1;
    const x = axis[0] / len, y = axis[1] / len, z = axis[2] / len;
    return [
      [t * x * x + c, t * x * y - s * z, t * x * z + s * y],
      [t * x * y + s * z, t * y * y + c, t * y * z - s * x],
      [t * x * z - s * y, t * y * z + s * x, t * z * z + c]
    ];
  }

  function hexToRgb(hex) {
    const h = String(hex || "#94a3b8").replace("#", "");
    const n = parseInt(h.length === 3 ? h.split("").map(c => c + c).join("") : h, 16) || 0x94a3b8;
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function shadeHex(hex, f) {
    const [r, g, b] = hexToRgb(hex);
    const cl = v => Math.max(0, Math.min(255, Math.round(v)));
    return `rgb(${cl(r * f)},${cl(g * f)},${cl(b * f)})`;
  }

  function brightenHex(hex, a) {
    const [r, g, b] = hexToRgb(hex);
    const cl = v => Math.max(0, Math.min(255, Math.round(v)));
    return `rgb(${cl(r + (255 - r) * a)},${cl(g + (255 - g) * a)},${cl(b + (255 - b) * a)})`;
  }

  function createViewer3D(canvasEl, callbacks = {}) {
    const state = {
      struct: null,
      rot: mat3Mul(rotAxis([1, 0, 0], -0.45), rotAxis([0, 1, 0], 0.58)),
      zoom: 1.0,
      panX: 0,
      panY: 0,
      tool: "rotate", // rotate | select | pan | zoom | distance | angle | adsorb | delete
      style: "ball-stick", // ball-stick | stick | space-fill | polyhedral | wireframe
      projection: "ortho", // ortho | persp
      bgTheme: "white", // white | dark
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
      chdiffStyle: "mesh", // mesh | shaded | clouds
      atomScale: 1.0,
      bondScale: 0.5,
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
      measurements: [], // { type: 'distance'|'angle', atoms: [i,j] or [i,j,k], valText }
      measurePick: [],
      drag: null,
      marquee: null,
      projectedAtoms: [],
      rafId: 0
    };

    const S = global.VASPAN_STRUCT;
    const paw = global.VASPAN_PAW_DATA;

    function getElColor(el) {
      if (state.customColors[el]) return state.customColors[el];
      return paw ? paw.getPawInfo(el).color : "#64748b";
    }

    function getElRadius(el) {
      const base = paw ? paw.getPawInfo(el).covR : 1.25;
      const mult = state.customRadii[el] != null ? state.customRadii[el] : 1.0;
      return base * mult;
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
      if (opts.fit) fitToScreen();
      else scheduleRender();
    }

    function setOption(key, val) {
      state[key] = val;
      scheduleRender();
    }

    function setBoundaryRange(xmin, xmax, ymin, ymax, zmin, zmax) {
      state.boundary = {
        xmin: Number(xmin) || 0, xmax: Number(xmax) || 1,
        ymin: Number(ymin) || 0, ymax: Number(ymax) || 1,
        zmin: Number(zmin) || 0, zmax: Number(zmax) || 1
      };
      scheduleRender();
    }

    function setViewPreset(view) {
      const L = state.struct ? state.struct.lattice : [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
      const norm = v => { const n = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / n, v[1] / n, v[2] / n]; };
      const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
      const makeLook = (viewDir, upHint) => {
        const z = norm(viewDir);
        let x = cross(upHint, z);
        if (Math.hypot(x[0], x[1], x[2]) < 1e-4) x = cross([0, 1, 0], z);
        if (Math.hypot(x[0], x[1], x[2]) < 1e-4) x = cross([1, 0, 0], z);
        x = norm(x);
        const y = norm(cross(z, x));
        return [x, y, z];
      };
      const b1 = cross(L[1], L[2]), b2 = cross(L[2], L[0]), b3 = cross(L[0], L[1]);
      if (view === "a") state.rot = makeLook(L[0], L[2]);
      else if (view === "b") state.rot = makeLook(L[1], L[2]);
      else if (view === "c") state.rot = makeLook(L[2], L[1]);
      else if (view === "a_star") state.rot = makeLook(b1, L[2]);
      else if (view === "b_star") state.rot = makeLook(b2, L[2]);
      else if (view === "c_star") state.rot = makeLook(b3, L[1]);
      else state.rot = mat3Mul(rotAxis([1, 0, 0], -0.45), rotAxis([0, 1, 0], 0.58));
      state.panX = 0;
      state.panY = 0;
      scheduleRender();
    }

    function stepRotate(dir, deg = 45) {
      const rad = (Number(deg) || 45) * Math.PI / 180;
      let R;
      if (dir === "up") R = rotAxis([1, 0, 0], -rad);
      else if (dir === "down") R = rotAxis([1, 0, 0], rad);
      else if (dir === "left") R = rotAxis([0, 1, 0], -rad);
      else if (dir === "right") R = rotAxis([0, 1, 0], rad);
      else if (dir === "ccw") R = rotAxis([0, 0, 1], rad);
      else R = rotAxis([0, 0, 1], -rad);
      state.rot = mat3Mul(R, state.rot);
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
      state.zoom = Math.max(0.25, Math.min(8.0, state.zoom * (dir > 0 ? f : 1 / f)));
      scheduleRender();
    }

    function fitToScreen() {
      state.zoom = 1.0;
      state.panX = 0;
      state.panY = 0;
      scheduleRender();
    }

    function clearSelectionAndMeasurements() {
      state.selectedIndices.clear();
      state.measurements = [];
      state.measurePick = [];
      if (callbacks.onSelectionChange) callbacks.onSelectionChange([]);
      scheduleRender();
    }

    function buildDisplayAtoms() {
      const st = state.struct;
      if (!st || !st.atoms.length) return { atoms: [], center: [0, 0, 0], radius: 5 };
      const L = st.lattice;
      const b = state.boundary;
      const eps = state.boundaryMode === "complete" ? 0.045 : (state.boundaryMode === "in-cell" ? 0.001 : -1);
      const iMin = Math.floor(b.xmin) - 1, iMax = Math.ceil(b.xmax) + 1;
      const jMin = Math.floor(b.ymin) - 1, jMax = Math.ceil(b.ymax) + 1;
      const kMin = Math.floor(b.zmin) - 1, kMax = Math.ceil(b.zmax) + 1;

      const out = [];
      for (let idx = 0; idx < st.atoms.length; idx++) {
        const at = st.atoms[idx];
        if (state.hiddenElements[at.el]) continue;
        const baseF = state.boundaryMode === "asymmetric" ? at.frac : [S.wrapFrac(at.frac[0]), S.wrapFrac(at.frac[1]), S.wrapFrac(at.frac[2])];
        if (state.boundaryMode === "asymmetric") {
          const cart = S.fracToCart(L, baseF);
          out.push({ origIdx: idx, el: at.el, frac: baseF, cart, sd: at.sd || [true, true, true], mag: state.magmoms[idx] ?? at.mag ?? 0, force: state.forces[idx] || null, isPrimary: true });
          continue;
        }
        for (let da = iMin; da <= iMax; da++) {
          const fx = baseF[0] + da;
          if (fx < b.xmin - eps || fx > b.xmax + eps) continue;
          for (let db = jMin; db <= jMax; db++) {
            const fy = baseF[1] + db;
            if (fy < b.ymin - eps || fy > b.ymax + eps) continue;
            for (let dc = kMin; dc <= kMax; dc++) {
              const fz = baseF[2] + dc;
              if (fz < b.zmin - eps || fz > b.zmax + eps) continue;
              const cart = S.fracToCart(L, [fx, fy, fz]);
              out.push({
                origIdx: idx, el: at.el, frac: [fx, fy, fz], cart,
                sd: at.sd || [true, true, true],
                mag: state.magmoms[idx] ?? at.mag ?? 0,
                force: state.forces[idx] || null,
                isPrimary: (da === 0 && db === 0 && dc === 0)
              });
            }
          }
        }
      }

      // Compute center from visible unit cell + atoms
      const cellMid = S.fracToCart(L, [(b.xmin + b.xmax) * 0.5, (b.ymin + b.ymax) * 0.5, (b.zmin + b.zmax) * 0.5]);
      let cx = cellMid[0], cy = cellMid[1], cz = cellMid[2];
      if (out.length) {
        let sx = 0, sy = 0, sz = 0;
        out.forEach(a => { sx += a.cart[0]; sy += a.cart[1]; sz += a.cart[2]; });
        cx = 0.5 * cellMid[0] + 0.5 * (sx / out.length);
        cy = 0.5 * cellMid[1] + 0.5 * (sy / out.length);
        cz = 0.5 * cellMid[2] + 0.5 * (sz / out.length);
      }
      let maxR = 2.5;
      for (const da of [b.xmin, b.xmax]) for (const db of [b.ymin, b.ymax]) for (const dc of [b.zmin, b.zmax]) {
        const c = S.fracToCart(L, [da, db, dc]);
        maxR = Math.max(maxR, Math.hypot(c[0] - cx, c[1] - cy, c[2] - cz));
      }
      out.forEach(a => { maxR = Math.max(maxR, Math.hypot(a.cart[0] - cx, a.cart[1] - cy, a.cart[2] - cz) + 1.2); });
      return { atoms: out, center: [cx, cy, cz], radius: maxR };
    }

    function renderToContext(ctx, cssW, cssH, dpr) {
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const isDark = state.bgTheme === "dark";
      ctx.fillStyle = isDark ? "#0f172a" : "#ffffff";
      ctx.fillRect(0, 0, cssW, cssH);

      if (!state.struct || !state.struct.atoms.length) {
        ctx.fillStyle = isDark ? "#94a3b8" : "#475569";
        ctx.font = "700 15px 'Inter', sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("No Crystal Structure Loaded", cssW / 2, cssH / 2 - 8);
        ctx.font = "12px 'Inter', sans-serif";
        ctx.fillText("Mount a VASP folder, drop POSCAR/CONTCAR/CIF, or choose a Demo Project", cssW / 2, cssH / 2 + 14);
        ctx.restore();
        return;
      }

      const { atoms, center, radius } = buildDisplayAtoms();
      const scaleBase = (Math.min(cssW, cssH) * 0.42 / Math.max(1.5, radius)) * state.zoom;
      const cx0 = cssW * 0.5 + state.panX;
      const cy0 = cssH * 0.5 + state.panY;
      const fov = Math.max(20, radius * 3.8);

      const project = (pt) => {
        const rel = [pt[0] - center[0], pt[1] - center[1], pt[2] - center[2]];
        const r = mat3Vec(state.rot, rel);
        const persp = state.projection === "persp" ? (fov / Math.max(3, fov - r[2])) : 1.0;
        return { x: cx0 + r[0] * scaleBase * persp, y: cy0 - r[1] * scaleBase * persp, z: r[2], s: scaleBase * persp };
      };

      const L = state.struct.lattice;
      const drawList = [];

      // 1) Unit cell box wireframe
      if (state.showBox) {
        const corners = [
          [0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1],
          [1, 1, 0], [1, 0, 1], [0, 1, 1], [1, 1, 1]
        ].map(f => project(S.fracToCart(L, f)));
        const edges = [
          [0, 1, "#dc2626", 1.7], [0, 2, "#16a34a", 1.7], [0, 3, "#2563eb", 1.7],
          [1, 4, null, 1.15], [1, 5, null, 1.15], [2, 4, null, 1.15],
          [2, 6, null, 1.15], [3, 5, null, 1.15], [3, 6, null, 1.15],
          [4, 7, null, 1.15], [5, 7, null, 1.15], [6, 7, null, 1.15]
        ];
        edges.forEach(([i, j, col, lw]) => {
          drawList.push({
            z: (corners[i].z + corners[j].z) * 0.5 - 0.12,
            draw: () => {
              ctx.beginPath();
              ctx.moveTo(corners[i].x, corners[i].y);
              ctx.lineTo(corners[j].x, corners[j].y);
              ctx.strokeStyle = col || (isDark ? "rgba(148,163,184,0.55)" : "rgba(51,65,85,0.55)");
              ctx.lineWidth = lw;
              ctx.stroke();
            }
          });
        });
      }

      // 2) 2D Volumetric Slice in Cell (CHGCAR)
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
            const p0 = project(S.fracToCart(L, [ix / g.ngx, 0.5, iz / g.ngz]));
            const p1 = project(S.fracToCart(L, [(ix + stepX) / g.ngx, 0.5, iz / g.ngz]));
            const p2 = project(S.fracToCart(L, [(ix + stepX) / g.ngx, 0.5, (iz + stepZ) / g.ngz]));
            const p3 = project(S.fracToCart(L, [ix / g.ngx, 0.5, (iz + stepZ) / g.ngz]));
            const col = t > 0 ? `rgba(245,158,11,${(Math.abs(t) * 0.45).toFixed(2)})` : `rgba(14,165,233,${(Math.abs(t) * 0.45).toFixed(2)})`;
            drawList.push({
              z: (p0.z + p1.z + p2.z + p3.z) * 0.25 - 0.05,
              draw: () => {
                ctx.beginPath();
                ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.lineTo(p3.x, p3.y);
                ctx.closePath(); ctx.fillStyle = col; ctx.fill();
              }
            });
          }
        }
      }

      // 3) 3D Volumetric Δρ Electron Clouds (CHGCAR Isosurface)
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
              const p = project(S.fracToCart(L, [ix / g.ngx, iy / g.ngy, iz / g.ngz]));
              const rad = Math.max(3, Math.min(18, 0.28 * p.s * (state.chdiffStyle === "clouds" ? 1.45 : 1.05)));
              const pos = v > 0;
              drawList.push({
                z: p.z,
                draw: () => {
                  const grad = ctx.createRadialGradient(p.x - rad * 0.25, p.y - rad * 0.25, rad * 0.1, p.x, p.y, rad);
                  if (pos) {
                    grad.addColorStop(0, "rgba(254,240,138,0.68)");
                    grad.addColorStop(0.6, "rgba(245,158,11,0.34)");
                    grad.addColorStop(1, "rgba(217,119,6,0.02)");
                  } else {
                    grad.addColorStop(0, "rgba(186,230,253,0.68)");
                    grad.addColorStop(0.6, "rgba(14,165,233,0.34)");
                    grad.addColorStop(1, "rgba(3,105,161,0.02)");
                  }
                  ctx.beginPath();
                  ctx.arc(p.x, p.y, rad, 0, Math.PI * 2);
                  ctx.fillStyle = grad;
                  ctx.fill();
                  if (state.chdiffStyle === "mesh") {
                    ctx.strokeStyle = pos ? "rgba(180,83,9,0.22)" : "rgba(2,132,199,0.22)";
                    ctx.lineWidth = 0.7;
                    ctx.stroke();
                  }
                }
              });
            }
          }
        }
      }

      // 4) Atoms & Bonds
      const proj = atoms.map(a => ({ ...a, p: project(a.cart), color: getElColor(a.el), covR: getElRadius(a.el) }));
      state.projectedAtoms = [];

      if (state.showModels) {
        const adj = Array.from({ length: proj.length }, () => []);
        if ((state.showBonds || state.style === "polyhedral" || state.style === "wireframe" || state.style === "stick") && state.style !== "space-fill") {
          for (let i = 0; i < proj.length; i++) {
            for (let j = i + 1; j < proj.length; j++) {
              const d = Math.hypot(proj[i].cart[0] - proj[j].cart[0], proj[i].cart[1] - proj[j].cart[1], proj[i].cart[2] - proj[j].cart[2]);
              const maxD = (proj[i].covR + proj[j].covR) * state.bondFactor;
              if (d > 0.35 && d <= maxD) {
                adj[i].push(j); adj[j].push(i);
                const pa = proj[i].p, pb = proj[j].p;
                const mx = (pa.x + pb.x) * 0.5, my = (pa.y + pb.y) * 0.5;
                const baseW = state.style === "wireframe" ? 1.5 : (state.style === "stick" ? 0.24 : 0.16) * ((pa.s + pb.s) * 0.5) * Math.max(0.2, state.bondScale * 1.4);
                const lw = Math.max(1.2, Math.min(14, baseW));
                drawList.push({
                  z: (pa.z + pb.z) * 0.5,
                  draw: () => {
                    ctx.lineCap = "round";
                    if (state.bondColorMode === "uniform") {
                      ctx.beginPath(); ctx.moveTo(pa.x, pa.y); ctx.lineTo(pb.x, pb.y);
                      ctx.strokeStyle = isDark ? "#cbd5e1" : "#94a3b8"; ctx.lineWidth = lw; ctx.stroke();
                    } else {
                      ctx.beginPath(); ctx.moveTo(pa.x, pa.y); ctx.lineTo(mx, my);
                      ctx.strokeStyle = shadeHex(proj[i].color, 0.85); ctx.lineWidth = lw; ctx.stroke();
                      ctx.beginPath(); ctx.moveTo(mx, my); ctx.lineTo(pb.x, pb.y);
                      ctx.strokeStyle = shadeHex(proj[j].color, 0.85); ctx.lineWidth = lw; ctx.stroke();
                    }
                  }
                });
              }
            }
          }
        }

        // Coordination polyhedra faces
        if (state.style === "polyhedral") {
          for (let i = 0; i < proj.length; i++) {
            const nbs = adj[i];
            if (nbs.length < 3 || nbs.length > 8) continue;
            const [r, g, b] = hexToRgb(proj[i].color);
            for (let a = 0; a < nbs.length; a++) {
              for (let bIdx = a + 1; bIdx < nbs.length; bIdx++) {
                for (let c = bIdx + 1; c < nbs.length; c++) {
                  const p1 = proj[nbs[a]].p, p2 = proj[nbs[bIdx]].p, p3 = proj[nbs[c]].p;
                  drawList.push({
                    z: (p1.z + p2.z + p3.z) / 3 - 0.08,
                    draw: () => {
                      ctx.beginPath();
                      ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.lineTo(p3.x, p3.y);
                      ctx.closePath();
                      ctx.fillStyle = `rgba(${r},${g},${b},0.20)`;
                      ctx.fill();
                      ctx.strokeStyle = `rgba(${r},${g},${b},0.48)`;
                      ctx.lineWidth = 0.85;
                      ctx.stroke();
                    }
                  });
                }
              }
            }
          }
        }

        // Spheres + Selective Dynamics + Force Vectors + Magnetic Spin Arrows
        proj.forEach((a) => {
          const rMult = state.style === "space-fill" ? 0.82 : (state.style === "stick" ? 0.17 : (state.style === "wireframe" ? 0.11 : 0.34 * state.atomScale));
          const rad = Math.max(3.5, Math.min(48, a.covR * rMult * a.p.s));
          const isSel = state.selectedIndices.has(a.origIdx);
          const isHov = state.hoverAtomIdx === a.origIdx;
          const isFrozen = state.struct.selectiveDynamics && a.sd && (!a.sd[0] || !a.sd[1] || !a.sd[2]);

          state.projectedAtoms.push({ origIdx: a.origIdx, x: a.p.x, y: a.p.y, z: a.p.z, r: Math.max(rad, 8), el: a.el });

          drawList.push({
            z: a.p.z + 0.05,
            draw: () => {
              // Sphere with crisp VESTA specular gradient
              const grad = ctx.createRadialGradient(a.p.x - rad * 0.32, a.p.y - rad * 0.32, rad * 0.08, a.p.x, a.p.y, rad);
              grad.addColorStop(0, brightenHex(a.color, 0.68));
              grad.addColorStop(0.55, a.color);
              grad.addColorStop(1, shadeHex(a.color, 0.45));
              ctx.beginPath();
              ctx.arc(a.p.x, a.p.y, rad, 0, Math.PI * 2);
              ctx.fillStyle = grad;
              ctx.fill();
              ctx.strokeStyle = isSel ? "#d97706" : (isHov ? "#2563eb" : shadeHex(a.color, 0.32));
              ctx.lineWidth = isSel ? 2.8 : (isHov ? 2.0 : 0.9);
              ctx.stroke();

              // Frozen Selective Dynamics dashed halo
              if (state.showSelDyn && isFrozen) {
                ctx.save();
                ctx.beginPath();
                ctx.arc(a.p.x, a.p.y, rad + 3.5, 0, Math.PI * 2);
                ctx.setLineDash([3, 2]);
                ctx.strokeStyle = "#dc2626";
                ctx.lineWidth = 1.6;
                ctx.stroke();
                ctx.restore();
              }

              // Atom label
              if (state.showLabels && rad > 6) {
                ctx.fillStyle = isDark ? "#f8fafc" : "#0f172a";
                ctx.font = `700 ${Math.max(10, Math.min(13, Math.round(rad * 0.68)))}px 'Inter', sans-serif`;
                ctx.textAlign = "center";
                ctx.textBaseline = "middle";
                ctx.fillText(`${a.el}${a.origIdx + 1}`, a.p.x, a.p.y);
              }

              // Magnetic Spin Arrow (↑/↓ from MAGMOM / OUTCAR)
              if (state.showSpins && Math.abs(a.mag) > 0.05) {
                const dir = a.mag >= 0 ? 1 : -1;
                const len = Math.min(2.6, 0.9 + Math.abs(a.mag) * 0.45);
                const tip = project([a.cart[0], a.cart[1], a.cart[2] + dir * len]);
                const tail = project([a.cart[0], a.cart[1], a.cart[2] - dir * len * 0.35]);
                const col = dir > 0 ? "#dc2626" : "#2563eb";
                drawArrow2D(ctx, tail.x, tail.y, tip.x, tip.y, col, 2.4);
              }

              // Atomic Force Vector (from OUTCAR)
              if (state.showForces && a.force && a.force.fmag > 0.0005) {
                const sc = Math.min(3.0, 0.7 / Math.max(0.02, a.force.fmag)) * 2.4;
                const tip = project([a.cart[0] + a.force.fx * sc, a.cart[1] + a.force.fy * sc, a.cart[2] + a.force.fz * sc]);
                drawArrow2D(ctx, a.p.x, a.p.y, tip.x, tip.y, "#059669", 2.1);
              }
            }
          });
        });
      }

      // 5) Adsorption Candidate Sites Overlay
      if (state.showAdsorptionSites && state.adsorptionSites.length) {
        state.adsorptionSites.forEach(site => {
          const baseXY = S.fracToCart(L, [site.u, site.v, 0]);
          const pt = project([baseXY[0], baseXY[1], site.zRef + 1.65]);
          drawList.push({
            z: pt.z + 0.2,
            draw: () => {
              ctx.save();
              ctx.translate(pt.x, pt.y);
              ctx.rotate(Math.PI / 4);
              ctx.fillStyle = "rgba(14,165,233,0.85)";
              ctx.strokeStyle = "#0369a1";
              ctx.lineWidth = 1.3;
              ctx.fillRect(-5, -5, 10, 10);
              ctx.strokeRect(-5, -5, 10, 10);
              ctx.restore();
            }
          });
        });
      }

      drawList.sort((a, b) => a.z - b.z);
      drawList.forEach(item => item.draw());

      // 6) Distance & Angle Measurements Overlay
      const primaryByOrig = new Map();
      proj.forEach(a => { if (a.isPrimary || !primaryByOrig.has(a.origIdx)) primaryByOrig.set(a.origIdx, a); });
      state.measurements.forEach(m => {
        if (m.type === "distance" && m.atoms.length === 2) {
          const a1 = primaryByOrig.get(m.atoms[0]), a2 = primaryByOrig.get(m.atoms[1]);
          if (a1 && a2) {
            ctx.save();
            ctx.beginPath(); ctx.setLineDash([5, 3]);
            ctx.moveTo(a1.p.x, a1.p.y); ctx.lineTo(a2.p.x, a2.p.y);
            ctx.strokeStyle = "#1d4ed8"; ctx.lineWidth = 2.1; ctx.stroke();
            ctx.setLineDash([]);
            const mx = (a1.p.x + a2.p.x) * 0.5, my = (a1.p.y + a2.p.y) * 0.5;
            drawPillLabel(ctx, mx, my - 10, m.valText, "#1e3a8a");
            ctx.restore();
          }
        } else if (m.type === "angle" && m.atoms.length === 3) {
          const a1 = primaryByOrig.get(m.atoms[0]), a2 = primaryByOrig.get(m.atoms[1]), a3 = primaryByOrig.get(m.atoms[2]);
          if (a1 && a2 && a3) {
            ctx.save();
            ctx.beginPath(); ctx.setLineDash([4, 3]);
            ctx.moveTo(a1.p.x, a1.p.y); ctx.lineTo(a2.p.x, a2.p.y); ctx.lineTo(a3.p.x, a3.p.y);
            ctx.strokeStyle = "#9333ea"; ctx.lineWidth = 2.0; ctx.stroke();
            ctx.setLineDash([]);
            drawPillLabel(ctx, a2.p.x, a2.p.y - 18, m.valText, "#6b21a8");
            ctx.restore();
          }
        }
      });

      // 7) Crystallographic Axis Triad (a, b, c) bottom-left
      const triX = 46, triY = cssH - 46, triLen = 30;
      const axes = [
        { v: L[0], lbl: "a", col: "#dc2626" },
        { v: L[1], lbl: "b", col: "#16a34a" },
        { v: L[2], lbl: "c", col: "#2563eb" }
      ];
      axes.forEach(ax => {
        const n = S.vNorm(ax.v) || 1;
        const rv = mat3Vec(state.rot, [ax.v[0] / n, ax.v[1] / n, ax.v[2] / n]);
        const ex = triX + rv[0] * triLen, ey = triY - rv[1] * triLen;
        drawArrow2D(ctx, triX, triY, ex, ey, ax.col, 1.9);
        ctx.fillStyle = ax.col;
        ctx.font = "800 11.5px 'Inter', sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(ax.lbl, ex + rv[0] * 10, ey - rv[1] * 10);
      });

      // 8) Box-Select Marquee Rectangle
      if (state.marquee) {
        const { x0, y0, x1, y1 } = state.marquee;
        ctx.save();
        ctx.fillStyle = "rgba(37,99,235,0.12)";
        ctx.strokeStyle = "#1d4ed8";
        ctx.lineWidth = 1.4;
        ctx.setLineDash([4, 3]);
        ctx.fillRect(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0), Math.abs(y1 - y0));
        ctx.strokeRect(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0), Math.abs(y1 - y0));
        ctx.restore();
      }

      ctx.restore();
    }

    function drawArrow2D(ctx, x1, y1, x2, y2, col, lw) {
      const ang = Math.atan2(y2 - y1, x2 - x1);
      const hl = 7;
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2);
      ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x2, y2);
      ctx.lineTo(x2 - hl * Math.cos(ang - 0.42), y2 - hl * Math.sin(ang - 0.42));
      ctx.lineTo(x2 - hl * Math.cos(ang + 0.42), y2 - hl * Math.sin(ang + 0.42));
      ctx.closePath();
      ctx.fillStyle = col; ctx.fill();
    }

    function drawPillLabel(ctx, x, y, text, color) {
      ctx.font = "700 11px 'Inter', sans-serif";
      const tw = ctx.measureText(text).width + 12;
      ctx.fillStyle = "rgba(255,255,255,0.92)";
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(x - tw / 2, y - 9, tw, 18, 5);
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = color;
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText(text, x, y);
    }

    function render() {
      state.rafId = 0;
      if (!canvasEl) return;
      const rect = canvasEl.getBoundingClientRect();
      const cssW = Math.max(320, Math.round(rect.width || 720));
      const cssH = Math.max(380, Math.round(rect.height || 520));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (canvasEl.width !== cssW * dpr || canvasEl.height !== cssH * dpr) {
        canvasEl.width = cssW * dpr;
        canvasEl.height = cssH * dpr;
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
          state.measurements.push({ type: "angle", atoms: [i, j, k], valText: `${deg.toFixed(2)}°` });
          if (callbacks.onLog) callbacks.onLog(`📐 Angle ${lbl}`);
          state.measurePick = [];
        }
        scheduleRender();
        return;
      }
      // Standard selection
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

    // Bind pointer events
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
          canvasEl.style.cursor = hIdx >= 0 ? "pointer" : (state.tool === "pan" ? "grab" : "crosshair");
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
        state.zoom = Math.max(0.25, Math.min(8.0, state.zoom * (1 - dy * 0.008)));
      } else if (state.drag.mode === "select") {
        state.marquee = { x0: state.drag.sx, y0: state.drag.sy, x1: x, y1: y };
      } else {
        const rY = rotAxis([0, 1, 0], dx * 0.011);
        const rX = rotAxis([1, 0, 0], dy * 0.011);
        state.rot = mat3Mul(rX, mat3Mul(rY, state.rot));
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
      state.zoom = Math.max(0.25, Math.min(8.0, state.zoom * (e.deltaY > 0 ? 0.9 : 1.11)));
      scheduleRender();
    }, { passive: false });

    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => scheduleRender()) : null;
    if (ro) ro.observe(canvasEl);

    function renderHDBlob(scale = 3) {
      return new Promise(resolve => {
        const rect = canvasEl.getBoundingClientRect();
        const w = Math.max(720, Math.round(rect.width || 900));
        const h = Math.max(460, Math.round(rect.height || 540));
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

  global.VASPAN_VIEWER3D = { createViewer3D };
})(typeof window !== "undefined" ? window : globalThis);
