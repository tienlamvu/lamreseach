// ============================================================================
// Thermodynamic Chemical Potential Stability Solver & 2D Polygon Engine (v450)
// Dual-mode: runs inside a Dedicated Web Worker AND exposes
// `window.THERMO_STABILITY_SOLVER` for instant main-thread fallback.
//
// Solves exact linear-inequality stability windows for:
//   - Binary hosts (n = 2): exact 1D stability segment & 2D tie-line diagram
//   - Ternary hosts (n = 3): exact Sutherland–Hodgman 2D convex stability polygon
//   - Quaternary hosts (n = 4): exact 3D polytope vertex enumeration +
//     interactive 2D cross-section polygon along (Δμ_A, Δμ_B) at slice Δμ_S!
// ============================================================================

(function (global) {
  "use strict";

  const EPS = 1e-6;

  // --------------------------------------------------------------------------
  // 1. Sutherland–Hodgman Half-Plane Clipping in 2D: a*x + b*y <= c
  // --------------------------------------------------------------------------
  function clipPolygonHalfPlane(poly, a, b, c) {
    if (!poly || !poly.length) return [];
    const out = [];
    const n = poly.length;
    const evalDist = (p) => a * p.x + b * p.y - c; // <= 0 is inside

    for (let i = 0; i < n; i++) {
      const curr = poly[i];
      const next = poly[(i + 1) % n];
      const dc = evalDist(curr);
      const dn = evalDist(next);
      const currIn = dc <= EPS;
      const nextIn = dn <= EPS;

      if (currIn && nextIn) {
        out.push(next);
      } else if (currIn && !nextIn) {
        const denom = dc - dn;
        if (Math.abs(denom) > 1e-12) {
          const t = dc / denom;
          out.push({ x: curr.x + t * (next.x - curr.x), y: curr.y + t * (next.y - curr.y) });
        }
      } else if (!currIn && nextIn) {
        const denom = dc - dn;
        if (Math.abs(denom) > 1e-12) {
          const t = dc / denom;
          out.push({ x: curr.x + t * (next.x - curr.x), y: curr.y + t * (next.y - curr.y) });
        }
        out.push(next);
      }
    }
    return dedupePolygon(out);
  }

  function dedupePolygon(pts) {
    if (!pts || !pts.length) return [];
    const clean = [];
    for (const p of pts) {
      if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) continue;
      const prev = clean[clean.length - 1];
      if (!prev || Math.hypot(p.x - prev.x, p.y - prev.y) > 1e-5) {
        clean.push({ x: p.x, y: p.y });
      }
    }
    if (clean.length > 1 && Math.hypot(clean[0].x - clean[clean.length - 1].x, clean[0].y - clean[clean.length - 1].y) <= 1e-5) {
      clean.pop();
    }
    return clean;
  }

  function polygonArea(pts) {
    if (!pts || pts.length < 3) return 0;
    let sum = 0;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      sum += a.x * b.y - b.x * a.y;
    }
    return Math.abs(sum) * 0.5;
  }

  function solve3x3(A, b) {
    const [[a00, a01, a02], [a10, a11, a12], [a20, a21, a22]] = A;
    const det =
      a00 * (a11 * a22 - a12 * a21) -
      a01 * (a10 * a22 - a12 * a20) +
      a02 * (a10 * a21 - a11 * a20);
    if (Math.abs(det) < 1e-10) return null;
    const det0 =
      b[0] * (a11 * a22 - a12 * a21) -
      a01 * (b[1] * a22 - a12 * b[2]) +
      a02 * (b[1] * a21 - a11 * b[2]);
    const det1 =
      a00 * (b[1] * a22 - a12 * b[2]) -
      b[0] * (a10 * a22 - a12 * a20) +
      a02 * (a10 * b[2] - b[1] * a20);
    const det2 =
      a00 * (a11 * b[2] - b[1] * a21) -
      a01 * (a10 * b[2] - b[1] * a20) +
      b[0] * (a10 * a21 - a11 * a20);
    return [det0 / det, det1 / det, det2 / det];
  }

  // --------------------------------------------------------------------------
  // 2. Build Constraint System Eliminating Dependent Element depEl
  // --------------------------------------------------------------------------
  function build2DConstraints(hostFu, dHfHost, indepEls, depEl, competingPhases, fixedMap) {
    const [elA, elB] = indepEls;
    const xA = hostFu[elA] || 0;
    const xB = hostFu[elB] || 0;
    const xD = hostFu[depEl] || 1;
    let fixedHostSum = 0;
    Object.entries(fixedMap || {}).forEach(([el, val]) => {
      fixedHostSum += (hostFu[el] || 0) * val;
    });

    // depEl = (dHfHost - fixedHostSum - xA*u - xB*v) / xD
    const effDHf = dHfHost - fixedHostSum;
    const constraints = [
      { a: 1, b: 0, c: 0, label: `${elA}-rich`, kind: "element", el: elA },
      { a: 0, b: 1, c: 0, label: `${elB}-rich`, kind: "element", el: elB },
      { a: -xA / xD, b: -xB / xD, c: -effDHf / xD, label: `${depEl}-rich`, kind: "element", el: depEl }
    ];

    for (const ph of (competingPhases || [])) {
      if (ph.checked === false || !Number.isFinite(ph.dHfPerFu)) continue;
      const fc = ph.fuCounts || ph.counts || {};
      const yA = fc[elA] || 0;
      const yB = fc[elB] || 0;
      const yD = fc[depEl] || 0;
      let fixedPhaseSum = 0;
      let hasUnknown = false;
      for (const [el, cnt] of Object.entries(fc)) {
        if (cnt <= 0) continue;
        if (el === elA || el === elB || el === depEl) continue;
        if (fixedMap && Number.isFinite(fixedMap[el])) fixedPhaseSum += cnt * fixedMap[el];
        else hasUnknown = true;
      }
      if (hasUnknown) continue;

      const a = yA - (yD * xA) / xD;
      const b = yB - (yD * xB) / xD;
      const c = ph.dHfPerFu - fixedPhaseSum - (yD * effDHf) / xD;
      if (Math.hypot(a, b) < 1e-10) continue;
      constraints.push({
        a, b, c,
        label: ph.formula || ph.name || "Phase",
        kind: "phase",
        phaseFormula: ph.formula || ph.name
      });
    }

    return { constraints, effDHf };
  }

  function solve2DPolygonFromConstraints(constraints, boundMag) {
    const M = Math.max(8, boundMag || 12);
    let poly = [
      { x: -M, y: -M },
      { x: 0,  y: -M },
      { x: 0,  y: 0 },
      { x: -M, y: 0 }
    ];
    for (const con of constraints) {
      poly = clipPolygonHalfPlane(poly, con.a, con.b, con.c);
      if (!poly.length) return [];
    }
    return poly;
  }

  function nameVertexFromActiveConstraints(pt, constraints, dmuMap, hostEls) {
    // Check which elements are at Δμ = 0 (element-rich!)
    const richEls = hostEls.filter(el => Math.abs(dmuMap[el] || 0) < 1e-3);
    const activePhases = constraints
      .filter(c => c.kind === "phase" && Math.abs(c.a * pt.x + c.b * pt.y - c.c) < 2e-3)
      .map(c => c.label);

    if (richEls.length === 1 && !activePhases.length) return `${richEls[0]}-rich`;
    if (richEls.length >= 2 && !activePhases.length) return `${richEls.join("/")}-rich`;
    if (richEls.length >= 1 && activePhases.length) return `${richEls[0]}-rich (${activePhases[0]})`;
    if (activePhases.length >= 2) return `${activePhases[0]}/${activePhases[1]}`;
    if (activePhases.length === 1) return `${activePhases[0]}-eq`;
    // Fallback: element with highest Δμ (closest to 0)
    const top = [...hostEls].sort((a, b) => (dmuMap[b] ?? -99) - (dmuMap[a] ?? -99))[0];
    return `${top}-rich`;
  }

  // --------------------------------------------------------------------------
  // 3. Main Solver Entry Point (Binary, Ternary, Quaternary)
  // --------------------------------------------------------------------------
  function solveThermodynamicStability(input) {
    const hostFu = input?.hostFu || {};
    const hostEls = Object.keys(hostFu).filter(el => (hostFu[el] || 0) > 0);
    const dHfHost = Number(input?.dHfHost);
    const competingPhases = Array.isArray(input?.competingPhases) ? input.competingPhases : [];
    const requestedAxisA = input?.axisA;
    const requestedAxisB = input?.axisB;
    const sliceValReq = input?.sliceValue;
    const useCompeting = input?.useCompetingPhases !== false;

    if (hostEls.length < 2 || !Number.isFinite(dHfHost)) {
      return {
        feasible: false,
        reason: "Need at least 2 host elements and a finite host formation enthalpy ΔH_f.",
        dim: hostEls.length,
        hostEls,
        vertices: [],
        polygon2D: [],
        constraintLines2D: []
      };
    }

    const activeComp = useCompeting
      ? competingPhases.filter(p => p.checked !== false && Number.isFinite(p.dHfPerFu))
      : [];

    // ========================================================================
    // CASE 1: BINARY HOST (n = 2, e.g., MoS2, GaN, ZnO, h-BN)
    // ========================================================================
    if (hostEls.length === 2) {
      const axisA = hostEls.includes(requestedAxisA) ? requestedAxisA : hostEls[0];
      const axisB = hostEls.find(e => e !== axisA) || hostEls[1];
      const xA = hostFu[axisA], xB = hostFu[axisB];
      const evalB = (u) => (dHfHost - xA * u) / xB;

      // Elemental limits: u <= 0 and evalB(u) <= 0 => u >= dHfHost / xA
      let uMinElem = Math.min(0, dHfHost / xA);
      let uMaxElem = 0;
      let uMin = uMinElem, uMax = uMaxElem;
      let leftTag = `${axisB}-rich`, rightTag = `${axisA}-rich`;
      const constraintLines2D = [];

      const bindPhaseInfo = [];
      for (const ph of activeComp) {
        const fc = ph.fuCounts || ph.counts || {};
        const yA = fc[axisA] || 0, yB = fc[axisB] || 0;
        if (yA <= 0 && yB <= 0) continue;
        // yA*u + yB*v <= dHf(ph) -> draw line in (u, v) space too!
        constraintLines2D.push({ a: yA, b: yB, c: ph.dHfPerFu, label: ph.formula || ph.name, kind: "phase" });

        // Along host line: (yA - yB*xA/xB)*u <= dHf(ph) - yB*dHfHost/xB
        const coef = yA - (yB * xA) / xB;
        const rhs = ph.dHfPerFu - (yB * dHfHost) / xB;
        if (Math.abs(coef) > 1e-9) {
          const uLim = rhs / coef;
          if (coef > 0 && uLim < uMax) {
            uMax = uLim;
            rightTag = `${ph.formula}-eq`;
            bindPhaseInfo.push({ phase: ph.formula, side: "max", uLim });
          } else if (coef < 0 && uLim > uMin) {
            uMin = uLim;
            leftTag = `${ph.formula}-eq`;
            bindPhaseInfo.push({ phase: ph.formula, side: "min", uLim });
          }
        }
      }

      let relaxedToElemental = false;
      if (uMin > uMax + 1e-5) {
        relaxedToElemental = true;
        uMin = uMinElem;
        uMax = uMaxElem;
        leftTag = `${axisB}-rich`;
        rightTag = `${axisA}-rich`;
      }

      const vLeft = evalB(uMin);
      const vRight = evalB(uMax);
      const vertices = [
        {
          id: "v_0",
          label: leftTag,
          x: Number(uMin.toFixed(4)),
          y: Number(vLeft.toFixed(4)),
          dmu: { [axisA]: Number(uMin.toFixed(4)), [axisB]: Number(vLeft.toFixed(4)) }
        },
        {
          id: "v_1",
          label: rightTag,
          x: Number(uMax.toFixed(4)),
          y: Number(vRight.toFixed(4)),
          dmu: { [axisA]: Number(uMax.toFixed(4)), [axisB]: Number(vRight.toFixed(4)) }
        }
      ];

      // Add host line itself for the 2D (Δμ_A, Δμ_B) diagram
      constraintLines2D.push({ a: xA, b: xB, c: dHfHost, label: "Host tie-line", kind: "host" });

      return {
        feasible: true,
        relaxedToElemental,
        dim: 2,
        hostEls,
        axisA,
        axisB,
        depEl: axisB,
        sliceEl: null,
        sliceValue: null,
        dHfHost,
        vertices,
        polygon2D: [
          { x: uMin, y: vLeft },
          { x: uMax, y: vRight }
        ],
        constraintLines2D,
        elementBounds: {
          [axisA]: { min: Number(uMin.toFixed(4)), max: Number(uMax.toFixed(4)) },
          [axisB]: { min: Number(Math.min(vLeft, vRight).toFixed(4)), max: Number(Math.max(vLeft, vRight).toFixed(4)) }
        },
        tieLineSlopes: {
          [axisA]: { slopeA: 1.0, constB: 0.0 },
          [axisB]: { slopeA: Number((-xA / xB).toFixed(4)), constB: Number((dHfHost / xB).toFixed(4)) }
        },
        sweepBounds: {
          axis: axisA,
          muMin: Number(uMin.toFixed(4)),
          muMax: Number(uMax.toFixed(4)),
          leftLabel: leftTag,
          rightLabel: rightTag
        },
        bindingPhases: bindPhaseInfo
      };
    }

    // ========================================================================
    // CASE 2: TERNARY HOST (n = 3, e.g., MoSSe, BaTiO3, MoSi2N4)
    // ========================================================================
    if (hostEls.length === 3) {
      const axisA = hostEls.includes(requestedAxisA) ? requestedAxisA : hostEls[0];
      const rem = hostEls.filter(e => e !== axisA);
      const axisB = rem.includes(requestedAxisB) ? requestedAxisB : rem[0];
      const depEl = rem.find(e => e !== axisB) || rem[1];
      const xA = hostFu[axisA], xB = hostFu[axisB], xD = hostFu[depEl];

      const boundMag = Math.max(8, Math.abs(dHfHost) * 2.2);
      const { constraints } = build2DConstraints(hostFu, dHfHost, [axisA, axisB], depEl, activeComp, {});
      let poly = solve2DPolygonFromConstraints(constraints, boundMag);
      let relaxedToElemental = false;

      if (!poly.length || polygonArea(poly) < 1e-8) {
        // Fallback cleanly to elemental-only stability triangle if competing phases pinch it empty
        relaxedToElemental = true;
        const elemOnly = constraints.filter(c => c.kind === "element");
        poly = solve2DPolygonFromConstraints(elemOnly, boundMag);
      }

      const vertices = poly.map((pt, idx) => {
        const dmuD = (dHfHost - xA * pt.x - xB * pt.y) / xD;
        const dmu = {
          [axisA]: Number(pt.x.toFixed(4)),
          [axisB]: Number(pt.y.toFixed(4)),
          [depEl]: Number(dmuD.toFixed(4))
        };
        return {
          id: `v_${idx}`,
          label: nameVertexFromActiveConstraints(pt, relaxedToElemental ? constraints.filter(c => c.kind === "element") : constraints, dmu, hostEls),
          x: Number(pt.x.toFixed(4)),
          y: Number(pt.y.toFixed(4)),
          dmu
        };
      });

      const elementBounds = {};
      hostEls.forEach(el => {
        const vals = vertices.map(v => v.dmu[el]);
        elementBounds[el] = vals.length
          ? { min: Number(Math.min(...vals).toFixed(4)), max: Number(Math.max(...vals).toFixed(4)) }
          : { min: Number(dHfHost.toFixed(4)), max: 0 };
      });

      // Compute clean 1D sweep tie-line across axisA from min-axisA vertex to max-axisA vertex
      const leftV = vertices.reduce((a, b) => (b.dmu[axisA] < a.dmu[axisA] ? b : a), vertices[0]);
      const rightV = vertices.reduce((a, b) => (b.dmu[axisA] > a.dmu[axisA] ? b : a), vertices[0]);
      const dx = Math.max(1e-6, rightV.dmu[axisA] - leftV.dmu[axisA]);
      const tieLineSlopes = {};
      hostEls.forEach(el => {
        if (el === axisA) {
          tieLineSlopes[el] = { slopeA: 1.0, constB: 0.0 };
        } else {
          const sl = (rightV.dmu[el] - leftV.dmu[el]) / dx;
          const b0 = rightV.dmu[el] - sl * rightV.dmu[axisA];
          tieLineSlopes[el] = { slopeA: Number(sl.toFixed(4)), constB: Number(b0.toFixed(4)) };
        }
      });

      return {
        feasible: poly.length >= 3,
        relaxedToElemental,
        dim: 3,
        hostEls,
        axisA,
        axisB,
        depEl,
        sliceEl: null,
        sliceValue: null,
        dHfHost,
        vertices,
        polygon2D: poly,
        constraintLines2D: constraints,
        elementBounds,
        tieLineSlopes,
        sweepBounds: {
          axis: axisA,
          muMin: Number(leftV.dmu[axisA].toFixed(4)),
          muMax: Number(rightV.dmu[axisA].toFixed(4)),
          leftLabel: leftV.label,
          rightLabel: rightV.label
        }
      };
    }

    // ========================================================================
    // CASE 3: QUATERNARY HOST (n = 4, e.g., MoSi2N2P2, BiNaTi2O6)
    // ========================================================================
    const axisA = hostEls.includes(requestedAxisA) ? requestedAxisA : hostEls[0];
    const rem3 = hostEls.filter(e => e !== axisA);
    const axisB = rem3.includes(requestedAxisB) ? requestedAxisB : rem3[1] || rem3[0];
    const rem2 = rem3.filter(e => e !== axisB);
    const sliceEl = rem2[0];
    const depEl = rem2[1];

    const xA = hostFu[axisA], xB = hostFu[axisB], xS = hostFu[sliceEl], xD = hostFu[depEl];

    // Build 3D constraint planes in (u=Δμ_A, v=Δμ_B, w=Δμ_slice) eliminating depEl
    const build3DPlanes = (phasesList) => {
      const planes = [
        { a: 1, b: 0, c: 0, rhs: 0, label: `${axisA}-rich`, kind: "element" },
        { a: 0, b: 1, c: 0, rhs: 0, label: `${axisB}-rich`, kind: "element" },
        { a: 0, b: 0, c: 1, rhs: 0, label: `${sliceEl}-rich`, kind: "element" },
        { a: -xA / xD, b: -xB / xD, c: -xS / xD, rhs: -dHfHost / xD, label: `${depEl}-rich`, kind: "element" }
      ];
      for (const ph of phasesList) {
        const fc = ph.fuCounts || ph.counts || {};
        const yA = fc[axisA] || 0, yB = fc[axisB] || 0, yS = fc[sliceEl] || 0, yD = fc[depEl] || 0;
        if (!Object.keys(fc).every(k => hostEls.includes(k))) continue;
        const a = yA - (yD * xA) / xD;
        const b = yB - (yD * xB) / xD;
        const c = yS - (yD * xS) / xD;
        const rhs = ph.dHfPerFu - (yD * dHfHost) / xD;
        if (Math.hypot(a, b, c) < 1e-10) continue;
        planes.push({ a, b, c, rhs, label: ph.formula || ph.name, kind: "phase" });
      }
      return planes;
    };

    const solve3DVertices = (planes) => {
      const verts = [];
      const m = planes.length;
      for (let i = 0; i < m - 2; i++) {
        for (let j = i + 1; j < m - 1; j++) {
          for (let k = j + 1; k < m; k++) {
            const p1 = planes[i], p2 = planes[j], p3 = planes[k];
            const sol = solve3x3(
              [[p1.a, p1.b, p1.c], [p2.a, p2.b, p2.c], [p3.a, p3.b, p3.c]],
              [p1.rhs, p2.rhs, p3.rhs]
            );
            if (!sol) continue;
            const [u, v, w] = sol;
            if (!Number.isFinite(u) || !Number.isFinite(v) || !Number.isFinite(w)) continue;
            // Verify feasibility against ALL planes
            let ok = true;
            for (let t = 0; t < m; t++) {
              const pt = planes[t];
              if (pt.a * u + pt.b * v + pt.c * w > pt.rhs + 2e-5) { ok = false; break; }
            }
            if (!ok) continue;
            if (!verts.some(q => Math.hypot(q[0] - u, q[1] - v, q[2] - w) < 1e-4)) {
              verts.push([u, v, w]);
            }
          }
        }
      }
      return verts;
    };

    let planes3D = build3DPlanes(activeComp);
    let verts3D = solve3DVertices(planes3D);
    let relaxedToElemental = false;
    if (!verts3D.length) {
      relaxedToElemental = true;
      planes3D = build3DPlanes([]);
      verts3D = solve3DVertices(planes3D);
    }

    // Choose optimal slice value w for the 2D cross-section polygon if not explicitly supplied
    const wVals = verts3D.map(v => v[2]);
    const wMin = wVals.length ? Math.min(...wVals) : dHfHost / Math.max(1, xS);
    const wMax = wVals.length ? Math.max(...wVals) : 0;
    const defaultSliceW = Number(((wMin + wMax) * 0.5).toFixed(4));
    const sliceW = Number.isFinite(Number(sliceValReq))
      ? Math.max(wMin, Math.min(wMax, Number(sliceValReq)))
      : defaultSliceW;

    const boundMag = Math.max(10, Math.abs(dHfHost) * 2.5);
    const phasesFor2D = relaxedToElemental ? [] : activeComp;
    const { constraints: cons2D } = build2DConstraints(hostFu, dHfHost, [axisA, axisB], depEl, phasesFor2D, { [sliceEl]: sliceW });
    let poly2D = solve2DPolygonFromConstraints(cons2D, boundMag);
    if (!poly2D.length) {
      // Slightly nudge slice toward 3D centroid to guarantee a clean non-empty cross-section
      const wCentroid = wVals.length ? (wVals.reduce((a, b) => a + b, 0) / wVals.length) : 0;
      const retry = build2DConstraints(hostFu, dHfHost, [axisA, axisB], depEl, phasesFor2D, { [sliceEl]: wCentroid });
      poly2D = solve2DPolygonFromConstraints(retry.constraints, boundMag);
    }

    const vertices = poly2D.map((pt, idx) => {
      const dmuD = (dHfHost - xA * pt.x - xB * pt.y - xS * sliceW) / xD;
      const dmu = {
        [axisA]: Number(pt.x.toFixed(4)),
        [axisB]: Number(pt.y.toFixed(4)),
        [sliceEl]: Number(sliceW.toFixed(4)),
        [depEl]: Number(dmuD.toFixed(4))
      };
      return {
        id: `v_${idx}`,
        label: nameVertexFromActiveConstraints(pt, cons2D, dmu, hostEls),
        x: Number(pt.x.toFixed(4)),
        y: Number(pt.y.toFixed(4)),
        dmu
      };
    });

    // Global 3D element bounds across full quaternary polytope
    const elementBounds = {};
    const all3DPoints = verts3D.map(([u, v, w]) => ({
      [axisA]: u,
      [axisB]: v,
      [sliceEl]: w,
      [depEl]: (dHfHost - xA * u - xB * v - xS * w) / xD
    }));
    hostEls.forEach(el => {
      const vals = all3DPoints.map(p => p[el]);
      elementBounds[el] = vals.length
        ? { min: Number(Math.min(...vals).toFixed(4)), max: Number(Math.max(...vals).toFixed(4)) }
        : { min: Number(dHfHost.toFixed(4)), max: 0 };
    });

    const leftV = vertices.length ? vertices.reduce((a, b) => (b.dmu[axisA] < a.dmu[axisA] ? b : a), vertices[0]) : null;
    const rightV = vertices.length ? vertices.reduce((a, b) => (b.dmu[axisA] > a.dmu[axisA] ? b : a), vertices[0]) : null;
    const tieLineSlopes = {};
    if (leftV && rightV) {
      const dx = Math.max(1e-6, rightV.dmu[axisA] - leftV.dmu[axisA]);
      hostEls.forEach(el => {
        if (el === axisA) tieLineSlopes[el] = { slopeA: 1.0, constB: 0.0 };
        else {
          const sl = (rightV.dmu[el] - leftV.dmu[el]) / dx;
          const b0 = rightV.dmu[el] - sl * rightV.dmu[axisA];
          tieLineSlopes[el] = { slopeA: Number(sl.toFixed(4)), constB: Number(b0.toFixed(4)) };
        }
      });
    }

    return {
      feasible: verts3D.length > 0,
      relaxedToElemental,
      dim: 4,
      hostEls,
      axisA,
      axisB,
      depEl,
      sliceEl,
      sliceValue: Number(sliceW.toFixed(4)),
      sliceRange: { min: Number(wMin.toFixed(4)), max: Number(wMax.toFixed(4)) },
      dHfHost,
      vertices,
      polytope3DVertexCount: verts3D.length,
      polygon2D: poly2D,
      constraintLines2D: cons2D,
      elementBounds,
      tieLineSlopes,
      sweepBounds: leftV && rightV ? {
        axis: axisA,
        muMin: Number(leftV.dmu[axisA].toFixed(4)),
        muMax: Number(rightV.dmu[axisA].toFixed(4)),
        leftLabel: leftV.label,
        rightLabel: rightV.label
      } : null
    };
  }

  global.THERMO_STABILITY_SOLVER = {
    solveThermodynamicStability,
    clipPolygonHalfPlane,
    polygonArea
  };

  // Dedicated Web Worker Message Listener (supports stability polygon + charge-neutrality c(T) solver!)
  if (typeof self !== "undefined" && typeof window === "undefined") {
    try {
      importScripts("formationEnergyPhysics.js?v=451");
    } catch (_) {
      try { importScripts("formationEnergyPhysics.js"); } catch (_) {}
    }
    self.onmessage = function (ev) {
      const msg = ev.data || {};
      const { id, type, payload } = msg;
      const t0 = (typeof performance !== "undefined" && performance.now) ? performance.now() : Date.now();
      try {
        if (type === "solve_stability") {
          const result = solveThermodynamicStability(payload || {});
          const dt = ((typeof performance !== "undefined" && performance.now) ? performance.now() : Date.now()) - t0;
          self.postMessage({ id, ok: true, type, result, elapsedMs: Number(dt.toFixed(2)) });
        } else if (type === "solve_neutrality" && self.FE_PHYSICS_ENGINE) {
          const { defectStates, tempK, opts } = payload || {};
          const single = self.FE_PHYSICS_ENGINE.solveChargeNeutrality(defectStates || [], tempK || 1000, opts || {});
          const sweep = payload?.includeSweep
            ? self.FE_PHYSICS_ENGINE.solveArrheniusTemperatureSweep(defectStates || [], { ...(opts || {}), useNeutrality: true, hasChargedStates: true })
            : null;
          const dt = ((typeof performance !== "undefined" && performance.now) ? performance.now() : Date.now()) - t0;
          self.postMessage({ id, ok: true, type, result: { single, sweep }, elapsedMs: Number(dt.toFixed(2)) });
        } else {
          throw new Error(`Unknown thermo stability worker job: ${type}`);
        }
      } catch (err) {
        self.postMessage({ id, ok: false, type, error: err?.message || String(err) });
      }
    };
  }
})(typeof self !== "undefined" ? self : window);
