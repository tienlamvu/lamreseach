// ============================================================================
// Tight-Binding Suite — Dedicated Client-Side Physics Web Worker (v408)
// Offloads all Float64Array diagonalization, 2D BZ surfaces, DOS meshes,
// Topology / Berry Curvature / Chern / Hall, Nanoribbons & Edge States,
// Optical Conductivity / Circular Dichroism, and DFT-to-TB Parameter Fitting.
// ============================================================================

importScripts("tb_physics_core.js?v=443", "tb_models.js?v=441");

self.onmessage = function (ev) {
  const msg = ev.data || {};
  const { id, type, spec, kPath, nPerSeg, surfaceOpts, dosOpts, kf, topoOpts, ribbonOpts, opticsOpts, fitOpts, validateOpts } = msg;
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
    } else if (type === "solve_topology") {
      const emitAux = (progress) => self.postMessage({ id, type: "aux_progress", progress });
      result = self.TB_PHYSICS.computeTopology(spec, Object.assign({}, topoOpts || {}, { onProgress: emitAux }));
    } else if (type === "solve_ribbon") {
      const emitAux = (progress) => self.postMessage({ id, type: "aux_progress", progress });
      result = self.TB_PHYSICS.computeRibbon(spec, Object.assign({}, ribbonOpts || {}, { onProgress: emitAux }));
    } else if (type === "solve_surface_green") {
      const emitAux = (progress) => self.postMessage({ id, type: "aux_progress", progress });
      result = self.TB_PHYSICS.computeSurfaceGreen(spec, Object.assign({}, ribbonOpts || {}, { onProgress: emitAux }));
    } else if (type === "solve_optics") {
      const emitAux = (progress) => self.postMessage({ id, type: "aux_progress", progress });
      result = self.TB_PHYSICS.computeOptics(spec, Object.assign({}, opticsOpts || {}, { onProgress: emitAux }));
    } else if (type === "validate_model") {
      result = self.TB_PHYSICS.computeValidationScorecard(spec, validateOpts || { kPath });
    } else if (type === "run_fit") {
      const { modelId, baseParams, extraPert, customModel, fitParams, refKsFrac, refBands, autoShift, eMin, eMax, maxIter, algorithm, gapWeight, crossingAware } = fitOpts || {};
      const fastCustomBuilder = (modelId === "custom_crystal" && customModel && customModel.struct && self.TB_MODELS.createFastCustomFitBuilder)
        ? self.TB_MODELS.createFastCustomFitBuilder(customModel, extraPert || {})
        : null;
      const buildSpecFn = (candMap) => {
        if (fastCustomBuilder) return fastCustomBuilder(candMap);
        if (modelId === "custom_crystal" && customModel && customModel.struct) {
          const skScale = candMap.skScale != null ? candMap.skScale : (customModel.skScale || 1.0);
          const channelScales = Object.assign({ pp: 1, pd: 1, dd: 1 }, customModel.channelScales || {});
          if (candMap.ppScale != null) channelScales.pp = candMap.ppScale;
          if (candMap.pdScale != null) channelScales.pd = candMap.pdScale;
          if (candMap.ddScale != null) channelScales.dd = candMap.ddScale;
          const onsiteShift = Object.assign({}, customModel.onsiteShift || {});
          Object.keys(candMap).forEach(k => {
            if (k.startsWith("onsite_")) onsiteShift[k.slice(7)] = candMap[k];
          });
          const built = self.TB_MODELS.buildCustomModelFromStructure(customModel.struct, {
            cutoff: customModel.cutoff,
            shellMode: customModel.shellMode || "1nn",
            overlapStrength: customModel.overlapStrength || 0,
            basisMode: customModel.basisMode,
            speciesBasis: customModel.speciesBasis,
            onsiteShift,
            skScale,
            channelScales
          });
          return Object.assign({}, built.spec, extraPert || {});
        }
        const m = self.TB_MODELS.getModelById(modelId);
        const merged = Object.assign({}, baseParams || {}, candMap);
        return m.build(merged, extraPert || {});
      };
      const emitFitProgress = (progress) => {
        self.postMessage({ id, type: "fit_progress", progress });
      };
      const fitRes = self.TB_PHYSICS.runParameterFit(buildSpecFn, {
        fitParams, refKsFrac, refBands, autoShift, eMin, eMax, maxIter, algorithm, gapWeight, crossingAware,
        onProgress: emitFitProgress
      });
      emitFitProgress({
        phase: "finalize",
        phaseLabel: "Rendering full fitted Band Structure & DOS...",
        detail: `${fitRes.matrixDesc || ""} · Full path`,
        pct: 98,
        evalCount: fitRes.evalCount,
        estTotalEvals: fitRes.evalCount,
        initialRmseMeV: fitRes.initialRmseMeV,
        bestRmseMeV: fitRes.finalRmseMeV,
        bestShift: fitRes.energyShift,
        bestParams: fitRes.fittedParams,
        history: fitRes.history,
        elapsedMs: Math.round(performance.now() - t0),
        etaMs: 400
      });
      const fittedSpec = buildSpecFn(fitRes.fittedParams);
      const fittedBands = self.TB_PHYSICS.computeBandPath(fittedSpec, kPath, nPerSeg || 48);
      const fittedOnRefKs = Array.isArray(refKsFrac) && refKsFrac.length
        ? self.TB_PHYSICS.evalBandEnergiesAtFracKs(fittedSpec, refKsFrac).map(a => Array.from(a))
        : null;
      result = { ...fitRes, fittedBands, fittedOnRefKs };
    } else if (type === "eval_fitted_snapshot") {
      const { modelId, baseParams, extraPert, customModel, fittedParams, refKsFrac } = fitOpts || {};
      const fastCustomBuilder = (modelId === "custom_crystal" && customModel && customModel.struct && self.TB_MODELS.createFastCustomFitBuilder)
        ? self.TB_MODELS.createFastCustomFitBuilder(customModel, extraPert || {})
        : null;
      const fittedSpec = fastCustomBuilder
        ? fastCustomBuilder(fittedParams || {})
        : self.TB_MODELS.getModelById(modelId).build(Object.assign({}, baseParams || {}, fittedParams || {}), extraPert || {});
      const fittedBands = self.TB_PHYSICS.computeBandPath(fittedSpec, kPath, nPerSeg || 48);
      const fittedOnRefKs = Array.isArray(refKsFrac) && refKsFrac.length
        ? self.TB_PHYSICS.evalBandEnergiesAtFracKs(fittedSpec, refKsFrac).map(a => Array.from(a))
        : null;
      result = { fittedBands, fittedOnRefKs };
    } else {
      throw new Error(`Unknown TB worker job type: ${type}`);
    }
    self.postMessage({ id, ok: true, type, result, elapsedMs: Number((performance.now() - t0).toFixed(2)) });
  } catch (err) {
    self.postMessage({ id, ok: false, type, error: err?.message || String(err), elapsedMs: Number((performance.now() - t0).toFixed(2)) });
  }
};
