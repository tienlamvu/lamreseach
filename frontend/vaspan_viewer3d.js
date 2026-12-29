// ============================================================================
// VaspAn Interactive 3D Crystal Viewer & Inspector (v393)
// HiDPI Shaded 3D Canvas Engine: Ball-and-Stick, Polyhedral, Space-Filling,
// Unit Cell Wireframe, Lattice Axes (a,b,c), Ortho/Perspective, Presets,
// Selective Dynamics Frozen Rings, 3D Magnetic Arrows & Atom Click Picker.
// ============================================================================

(function (global) {
  "use strict";

  class VaspAnCrystalViewer3D {
    constructor(canvasEl, onSelectAtom) {
      this.canvas = canvasEl;
      this.onSelectAtom = onSelectAtom || (() => {});
      this.struct = null;
      this.selectedIdx = -1;
      this.mode = "ball_stick"; // "ball_stick" | "polyhedral" | "space_fill"
      this.projection = "ortho"; // "ortho" | "persp"
      this.showCell = true;
      this.showAxes = true;
      this.showLabels = true;
      this.showMagArrows = true;
      this.tileXY = 1; // 1 = 1x1x1 visual, 2 = 2x2x1 visual tiling
      this.rotX = -0.35;
      this.rotY = 0.55;
      this.zoom = 1.0;
      this.panX = 0;
      this.panY = 0;
      this.magMoments = null; // optional array of [mx, my, mz] or scalar mz per atom
      this._hitSpheres = [];
      this._dragging = false;
      this._panMode = false;
      this._moved = false;
      this._lastX = 0;
      this._lastY = 0;
      this._bindEvents();
    }

    _bindEvents() {
      if (!this.canvas) return;
      const c = this.canvas;
      c.addEventListener("contextmenu", e => e.preventDefault());
      c.addEventListener("pointerdown", e => {
        this._dragging = true;
        this._panMode = (e.button === 2 || e.shiftKey);
        this._moved = false;
        this._lastX = e.clientX;
        this._lastY = e.clientY;
        try { c.setPointerCapture(e.pointerId); } catch (_) {}
      });
      c.addEventListener("pointermove", e => {
        if (!this._dragging) return;
        const dx = e.clientX - this._lastX;
        const dy = e.clientY - this._lastY;
        if (Math.abs(dx) + Math.abs(dy) > 2) this._moved = true;
        this._lastX = e.clientX;
        this._lastY = e.clientY;
        if (this._panMode) {
          this.panX += dx;
          this.panY += dy;
        } else {
          this.rotY += dx * 0.0085;
          this.rotX += dy * 0.0085;
        }
        this.render();
      });
      c.addEventListener("pointerup", e => {
        const wasClick = this._dragging && !this._moved;
        this._dragging = false;
        if (wasClick) {
          const rect = c.getBoundingClientRect();
          this._pickAtom(e.clientX - rect.left, e.clientY - rect.top);
        }
      });
      c.addEventListener("wheel", e => {
        e.preventDefault();
        const factor = e.deltaY < 0 ? 1.1 : 0.91;
        this.zoom = Math.max(0.35, Math.min(4.5, this.zoom * factor));
        this.render();
      }, { passive: false });
    }

    setStructure(struct, magMoments = null) {
      this.struct = struct;
      this.magMoments = magMoments;
      if (this.selectedIdx >= (struct?.atoms?.length || 0)) this.selectedIdx = -1;
      this.render();
    }

    setCameraPreset(preset) {
      this.panX = 0;
      this.panY = 0;
      if (preset === "a") { this.rotX = 0; this.rotY = -Math.PI / 2; }
      else if (preset === "b") { this.rotX = 0; this.rotY = 0; }
      else if (preset === "c") { this.rotX = -Math.PI / 2; this.rotY = 0; }
      else { this.rotX = -0.35; this.rotY = 0.55; } // iso
      this.zoom = 1.0;
      this.render();
    }

    _pickAtom(mx, my) {
      // Hit test front-to-back (last drawn = closest)
      for (let i = this._hitSpheres.length - 1; i >= 0; i--) {
        const h = this._hitSpheres[i];
        const dx = mx - h.sx, dy = my - h.sy;
        if (dx * dx + dy * dy <= (h.sr + 4) * (h.sr + 4)) {
          this.selectedIdx = h.atomIdx;
          this.render();
          this.onSelectAtom(h.atomIdx);
          return;
        }
      }
      this.selectedIdx = -1;
      this.render();
      this.onSelectAtom(-1);
    }

    _shadeColor(hex, factor) {
      const m = /^#?([0-9a-f]{6})$/i.exec(hex || "#94a3b8");
      if (!m) return hex || "#94a3b8";
      const n = parseInt(m[1], 16);
      const r = Math.min(255, Math.max(0, Math.round(((n >> 16) & 255) * factor)));
      const g = Math.min(255, Math.max(0, Math.round(((n >> 8) & 255) * factor)));
      const b = Math.min(255, Math.max(0, Math.round((n & 255) * factor)));
      return `rgb(${r},${g},${b})`;
    }

    render() {
      const canvas = this.canvas;
      if (!canvas || !this.struct) return;
      const S = global.VASPAN_STRUCT;
      const PAW = global.VASPAN_PAW_DATA;
      if (!S || !PAW) return;

      const rect = canvas.getBoundingClientRect();
      const width = Math.max(260, Math.round(rect.width || 520));
      const height = Math.max(280, Math.round(rect.height || 380));
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
      }

      const ctx = canvas.getContext("2d");
      ctx.save();
      ctx.scale(dpr, dpr);

      // Warm ivory editorial studio canvas background
      const bg = ctx.createLinearGradient(0, 0, 0, height);
      bg.addColorStop(0, "#fdfbf7");
      bg.addColorStop(1, "#f6efe4");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, width, height);

      const L = this.struct.lattice;
      const tXY = this.tileXY || 1;
      const center = [
        (L[0][0] * tXY + L[1][0] * tXY + L[2][0]) * 0.5,
        (L[0][1] * tXY + L[1][1] * tXY + L[2][1]) * 0.5,
        (L[0][2] * tXY + L[1][2] * tXY + L[2][2]) * 0.5
      ];

      // Build display atoms (1x1x1 or 2x2x1 visual tiling)
      const dispAtoms = [];
      this.struct.atoms.forEach((at, idx) => {
        const info = PAW.getPawInfo(at.el);
        for (let ia = 0; ia < tXY; ia++) {
          for (let ib = 0; ib < tXY; ib++) {
            const f = [S.wrapFrac(at.frac[0]) + ia, S.wrapFrac(at.frac[1]) + ib, S.wrapFrac(at.frac[2])];
            const cart = S.fracToCart(L, f);
            const isPrimary = (ia === 0 && ib === 0);
            const isFrozen = Boolean(this.struct.selectiveDynamics && Array.isArray(at.sd) && (!at.sd[0] || !at.sd[1] || !at.sd[2]));
            dispAtoms.push({
              atomIdx: idx,
              el: at.el,
              cart,
              covR: info.covR,
              vdwR: info.vdwR,
              color: info.color,
              isPrimary,
              isFrozen,
              mag: this.magMoments ? this.magMoments[idx] : null
            });
          }
        }
      });

      // Compute bounding radius for clean auto-fit scale
      let maxR = 2.5;
      const corners = [
        [0,0,0],[1,0,0],[0,1,0],[0,0,1],[1,1,0],[1,0,1],[0,1,1],[1,1,1]
      ].map(f => S.fracToCart(L, [f[0]*tXY, f[1]*tXY, f[2]]));
      corners.forEach(p => {
        const d = S.vNorm(S.vSub(p, center));
        if (d > maxR) maxR = d;
      });
      dispAtoms.forEach(a => {
        const d = S.vNorm(S.vSub(a.cart, center));
        if (d > maxR) maxR = d;
      });

      const baseScale = (Math.min(width, height) * 0.42 / maxR) * this.zoom;
      const cosY = Math.cos(this.rotY), sinY = Math.sin(this.rotY);
      const cosX = Math.cos(this.rotX), sinX = Math.sin(this.rotX);
      const camDist = maxR * 4.2;

      const project = (pt) => {
        const x0 = pt[0] - center[0];
        const y0 = pt[1] - center[1];
        const z0 = pt[2] - center[2];
        // Rotate around Y then X
        const x1 = x0 * cosY + z0 * sinY;
        const z1 = -x0 * sinY + z0 * cosY;
        const y2 = y0 * cosX - z1 * sinX;
        const z2 = y0 * sinX + z1 * cosX;
        const pFactor = this.projection === "persp" ? (camDist / Math.max(1.0, camDist - z2)) : 1.0;
        return {
          sx: width * 0.5 + this.panX + x1 * baseScale * pFactor,
          sy: height * 0.5 + this.panY - y2 * baseScale * pFactor,
          z: z2,
          scale: baseScale * pFactor
        };
      };

      // 1) Unit cell wireframe (primary 1x1x1 cell highlighted + optional tiled border)
      if (this.showCell) {
        const cellPts = [[0,0,0],[1,0,0],[0,1,0],[0,0,1],[1,1,0],[1,0,1],[0,1,1],[1,1,1]].map(f => project(S.fracToCart(L, f)));
        const edges = [[0,1],[0,2],[0,3],[1,4],[1,5],[2,4],[2,6],[3,5],[3,6],[4,7],[5,7],[6,7]];
        ctx.save();
        ctx.strokeStyle = "rgba(120, 90, 62, 0.42)";
        ctx.lineWidth = 1.25;
        edges.forEach(([i, j]) => {
          ctx.beginPath();
          ctx.moveTo(cellPts[i].sx, cellPts[i].sy);
          ctx.lineTo(cellPts[j].sx, cellPts[j].sy);
          ctx.stroke();
        });
        ctx.restore();
      }

      // 2) Bonds (and coordination polyhedra if mode === "polyhedral")
      const drawList = [];
      const atomProj = dispAtoms.map(a => project(a.cart));

      if (this.mode !== "space_fill") {
        const adj = dispAtoms.map(() => []);
        for (let i = 0; i < dispAtoms.length; i++) {
          for (let j = i + 1; j < dispAtoms.length; j++) {
            const a = dispAtoms[i], b = dispAtoms[j];
            const dist = S.vNorm(S.vSub(a.cart, b.cart));
            const maxBond = (a.covR + b.covR) * 1.24;
            if (dist > 0.4 && dist <= maxBond) {
              adj[i].push(j);
              adj[j].push(i);
              drawList.push({
                type: "bond",
                z: (atomProj[i].z + atomProj[j].z) * 0.5,
                i, j
              });
            }
          }
        }

        if (this.mode === "polyhedral") {
          // Render coordination polyhedra faces around atoms with >= 4 neighbors (cations/transition metals)
          for (let i = 0; i < dispAtoms.length; i++) {
            const nbrs = adj[i];
            if (nbrs.length < 4 || nbrs.length > 8) continue;
            const col = dispAtoms[i].color;
            // Draw convex triangular facets between neighbor triplets on outer hull
            for (let a = 0; a < nbrs.length; a++) {
              for (let b = a + 1; b < nbrs.length; b++) {
                for (let c = b + 1; c < nbrs.length; c++) {
                  const pa = dispAtoms[nbrs[a]].cart;
                  const pb = dispAtoms[nbrs[b]].cart;
                  const pc = dispAtoms[nbrs[c]].cart;
                  const nrm = S.vCross(S.vSub(pb, pa), S.vSub(pc, pa));
                  if (S.vNorm(nrm) < 1e-4) continue;
                  // Check all other neighbors lie on same side as center atom i
                  const dCenter = S.vDot(nrm, S.vSub(dispAtoms[i].cart, pa));
                  let hullFace = true;
                  for (let k = 0; k < nbrs.length; k++) {
                    if (k === a || k === b || k === c) continue;
                    const dk = S.vDot(nrm, S.vSub(dispAtoms[nbrs[k]].cart, pa));
                    if (dCenter * dk < -1e-4) { hullFace = false; break; }
                  }
                  if (hullFace) {
                    const za = atomProj[nbrs[a]].z, zb = atomProj[nbrs[b]].z, zc = atomProj[nbrs[c]].z;
                    drawList.push({
                      type: "face",
                      z: (za + zb + zc) / 3 - 0.05,
                      pts: [atomProj[nbrs[a]], atomProj[nbrs[b]], atomProj[nbrs[c]]],
                      color: col
                    });
                  }
                }
              }
            }
          }
        }
      }

      // 3) Atoms & Optional Magnetic Moment Arrows
      dispAtoms.forEach((a, i) => {
        const p = atomProj[i];
        const rAng = this.mode === "space_fill" ? a.vdwR * 0.78 : (this.mode === "polyhedral" ? a.covR * 0.30 : a.covR * 0.42);
        const sr = Math.max(4.5, Math.min(44, rAng * p.scale));
        drawList.push({ type: "atom", z: p.z, i, sr, p, a });
      });

      drawList.sort((x, y) => x.z - y.z);
      this._hitSpheres = [];

      drawList.forEach(item => {
        if (item.type === "face") {
          ctx.save();
          ctx.beginPath();
          ctx.moveTo(item.pts[0].sx, item.pts[0].sy);
          ctx.lineTo(item.pts[1].sx, item.pts[1].sy);
          ctx.lineTo(item.pts[2].sx, item.pts[2].sy);
          ctx.closePath();
          ctx.fillStyle = item.color;
          ctx.globalAlpha = 0.24;
          ctx.fill();
          ctx.globalAlpha = 0.55;
          ctx.strokeStyle = this._shadeColor(item.color, 0.7);
          ctx.lineWidth = 1.0;
          ctx.stroke();
          ctx.restore();
        } else if (item.type === "bond") {
          const p1 = atomProj[item.i], p2 = atomProj[item.j];
          const midX = (p1.sx + p2.sx) * 0.5, midY = (p1.sy + p2.sy) * 0.5;
          const bw = Math.max(2.0, Math.min(5.5, p1.scale * 0.085));
          ctx.lineCap = "round";
          ctx.lineWidth = bw;
          ctx.strokeStyle = this._shadeColor(dispAtoms[item.i].color, 0.85);
          ctx.beginPath(); ctx.moveTo(p1.sx, p1.sy); ctx.lineTo(midX, midY); ctx.stroke();
          ctx.strokeStyle = this._shadeColor(dispAtoms[item.j].color, 0.85);
          ctx.beginPath(); ctx.moveTo(midX, midY); ctx.lineTo(p2.sx, p2.sy); ctx.stroke();
        } else if (item.type === "atom") {
          const { p, sr, a } = item;
          const isSel = a.atomIdx === this.selectedIdx;
          // Shaded radial 3D sphere
          const grad = ctx.createRadialGradient(p.sx - sr * 0.32, p.sy - sr * 0.34, sr * 0.08, p.sx, p.sy, sr);
          grad.addColorStop(0, this._shadeColor(a.color, 1.42));
          grad.addColorStop(0.55, a.color);
          grad.addColorStop(1, this._shadeColor(a.color, 0.52));
          ctx.save();
          if (!a.isPrimary) ctx.globalAlpha = 0.82;
          ctx.beginPath();
          ctx.arc(p.sx, p.sy, sr, 0, Math.PI * 2);
          ctx.fillStyle = grad;
          ctx.fill();
          ctx.strokeStyle = isSel ? "#b45309" : "rgba(30, 20, 12, 0.32)";
          ctx.lineWidth = isSel ? 3.0 : 1.0;
          ctx.stroke();

          if (isSel) {
            ctx.beginPath();
            ctx.arc(p.sx, p.sy, sr + 4.5, 0, Math.PI * 2);
            ctx.strokeStyle = "#f59e0b";
            ctx.lineWidth = 2.0;
            ctx.stroke();
          }

          // Selective dynamics frozen ring
          if (a.isFrozen) {
            ctx.beginPath();
            ctx.setLineDash([3, 2]);
            ctx.arc(p.sx, p.sy, sr + 3, 0, Math.PI * 2);
            ctx.strokeStyle = "#2563eb";
            ctx.lineWidth = 1.6;
            ctx.stroke();
            ctx.setLineDash([]);
          }

          // Atom symbol label
          if (this.showLabels && sr >= 9) {
            ctx.fillStyle = "#1c1917";
            ctx.font = `700 ${Math.max(9.5, Math.min(13, sr * 0.72))}px Inter, sans-serif`;
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText(a.el, p.sx, p.sy + 0.5);
          }

          // 3D Magnetic Moment Arrow (if non-zero)
          if (this.showMagArrows && a.mag) {
            const mv = Array.isArray(a.mag) ? a.mag : [0, 0, Number(a.mag) || 0];
            const mNorm = S.vNorm(mv);
            if (mNorm > 0.15) {
              const dir = S.vScale(mv, (Math.min(2.0, 0.7 + mNorm * 0.25)) / mNorm);
              const tip = project(S.vAdd(a.cart, dir));
              const tail = project(S.vSub(a.cart, S.vScale(dir, 0.55)));
              ctx.strokeStyle = mv[2] >= 0 ? "#dc2626" : "#2563eb";
              ctx.fillStyle = ctx.strokeStyle;
              ctx.lineWidth = 2.4;
              ctx.beginPath();
              ctx.moveTo(tail.sx, tail.sy);
              ctx.lineTo(tip.sx, tip.sy);
              ctx.stroke();
              const ang = Math.atan2(tip.sy - tail.sy, tip.sx - tail.sx);
              const hl = 8;
              ctx.beginPath();
              ctx.moveTo(tip.sx, tip.sy);
              ctx.lineTo(tip.sx - hl * Math.cos(ang - 0.45), tip.sy - hl * Math.sin(ang - 0.45));
              ctx.lineTo(tip.sx - hl * Math.cos(ang + 0.45), tip.sy - hl * Math.sin(ang + 0.45));
              ctx.closePath();
              ctx.fill();
            }
          }
          ctx.restore();
          this._hitSpheres.push({ sx: p.sx, sy: p.sy, sr, atomIdx: a.atomIdx });
        }
      });

      // 4) Bottom-left Crystallographic Triad (a, b, c)
      if (this.showAxes) {
        const ox = 46, oy = height - 42, axLen = 28;
        const unitVecs = L.map(v => S.vScale(v, 1 / (S.vNorm(v) || 1)));
        const cols = ["#dc2626", "#16a34a", "#2563eb"];
        const lbls = ["a", "b", "c"];
        unitVecs.forEach((u, k) => {
          const x1 = u[0] * cosY + u[2] * sinY;
          const z1 = -u[0] * sinY + u[2] * cosY;
          const y2 = u[1] * cosX - z1 * sinX;
          const ex = ox + x1 * axLen;
          const ey = oy - y2 * axLen;
          ctx.strokeStyle = cols[k];
          ctx.fillStyle = cols[k];
          ctx.lineWidth = 2.2;
          ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(ex, ey); ctx.stroke();
          ctx.font = "800 11.5px Inter, sans-serif";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(lbls[k], ox + x1 * (axLen + 10), oy - y2 * (axLen + 10));
        });
      }

      ctx.restore();
    }
  }

  global.VaspAnCrystalViewer3D = VaspAnCrystalViewer3D;
})(typeof window !== "undefined" ? window : globalThis);
