// ============================================================================
// Tight-Binding Suite — Dedicated Client-Side Physics Web Worker (v403)
// Offloads all Float64Array diagonalization, 2D BZ surfaces, DOS meshes,
// Berry curvature (Phase 2), and DFT-to-TB fitting (Phase 3) off the UI thread.
// ============================================================================

importScripts("tb_physics_core.js?v=403");

self.onmessage = function (ev) {
  const msg = ev.data || {};
  const { id, type, spec, kPath, nPerSeg, surfaceOpts, dosOpts, kf } = msg;
  const t0 = performance.now();
  try {
    let result;
    if (type === "solve_all") {
      const bands = self.TB_PHYSICS.computeBandPath(spec, kPath, nPerSeg || 48);
      const surface = surfaceOpts ? self.TB_PHYSICS.compute2DSurface(spec, surfaceOpts) : null;
      const dos = dosOpts ? self.TB_PHYSICS.computeDOS(spec, dosOpts) : null;
      const hk = kf ? self.TB_PHYSICS.inspectMatrixAtK(spec, kf) : null;
      result = { bands, surface, dos, hk };
    } else if (type === "solve_bands") {
      result = self.TB_PHYSICS.computeBandPath(spec, kPath, nPerSeg || 48);
    } else if (type === "solve_surface") {
      result = self.TB_PHYSICS.compute2DSurface(spec, surfaceOpts || {});
    } else if (type === "solve_dos") {
      result = self.TB_PHYSICS.computeDOS(spec, dosOpts || {});
    } else if (type === "inspect_hk") {
      result = self.TB_PHYSICS.inspectMatrixAtK(spec, kf || [0, 0, 0]);
    } else {
      throw new Error(`Unknown TB worker job type: ${type}`);
    }
    self.postMessage({ id, ok: true, type, result, elapsedMs: Number((performance.now() - t0).toFixed(2)) });
  } catch (err) {
    self.postMessage({ id, ok: false, type, error: err?.message || String(err), elapsedMs: Number((performance.now() - t0).toFixed(2)) });
  }
};
