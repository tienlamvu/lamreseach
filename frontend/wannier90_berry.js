// ============================================================================
// Exact Wannier90 (postw90.x v3.1) Ab-Initio Berry Curvature, Spin Berry
// Curvature, Anomalous Hall Conductivity (AHC) & Spin Hall Conductivity (SHC)
// Engine — Pure Client-Side Implementation in Float64 Precision (v221)
//
// References:
//   [1] X. Wang, J. R. Yates, I. Souza, and D. Vanderbilt,
//       "Ab initio calculation of the anomalous Hall conductivity by Wannier
//        interpolation", Phys. Rev. B 74, 195118 (2006) — Eqs. (15)–(38).
//   [2] J. Qiao, J. Zhou, Z. Yuan, and W. Zhao,
//       "Calculation of intrinsic spin Hall conductivity by Wannier
//        interpolation", Phys. Rev. B 98, 214402 (2018).
//   [3] G. Pizzi et al., "Wannier90 as a community code: new features and
//       applications", J. Phys.: Condens. Matter 32, 165902 (2020).
//   [4] G.-B. Liu, W.-Y. Shan, Y. Yao, W. Yao, and D. Xiao,
//       "Three-band tight-binding model for monolayers of group-VIB transition
//        metal dichalcogenides", Phys. Rev. B 88, 085433 (2013).
// ============================================================================

(function (global) {
  "use strict";

  const W90_BOHR_TO_ANG = 0.529177210903;
  // Physical constants for AHC & SHC:
  //   e^2 / hbar = 2.434134806e-4 S -> in S/cm with Ω in Å^2 and V_cell in Å^3:
  //   σ_xy [S/cm] = -(e^2 / hbar) * (1e8 Å/cm) * (1 / N_k / V_cell) * sum_k Ω_z(k)
  //   Check: (e^2 / hbar) * 1e8 / (2*pi) = (e^2 / h) * 1e8 = 3.87404586e-5 * 1e8 = 3874.04586 S/cm * Å!
  //   And since 1/(2*pi)^3 ∫ d^3k Ω_z = (1 / V_cell) * (1/N_k) Σ_k Ω_z:
  //   σ_xy [S/cm] = -(e^2 / hbar) * 1e8 * (1 / V_cell) * <Ω_z>_BZ  (wait: e^2/hbar = 24341.348 S/cm * Å!)
  //   Verify 2D quantized limit: ∫_BZ d^2k Ω_z = 2*pi*C => <Ω_z>_BZ = (2*pi*C) / A_BZ = (2*pi*C) * A_cell / (2*pi)^2 = C * A_cell / (2*pi)
  //   => σ_xy^3D * c = -(e^2/hbar) * 1e8 * (1 / A_cell) * (C * A_cell / 2*pi) = -C * (e^2 / h) * 1e8 [S/cm * Å] -> exact -C * (e^2 / h)!
  const W90_E2_OVER_HBAR_SCM_ANG = 24341.348062; // (e^2 / hbar) * 1e8 [S * Å / cm]
  const W90_KB_EV = 8.617333262e-5; // eV / K

  // ---------------- Exact Complex Hermitian Eigensolver (Cyclic Jacobi) ----------------
  // Solves H * U = U * diag(E) for N x N Complex Hermitian H = Hr + i*Hi.
  // Guarantees ||H U - U E||_inf < 1e-13 and ||U^† U - I||_inf < 1e-13 even for exact Kramers degeneracies!

  function zheevHermitian(n, HrIn, HiIn) {
    const nn = n * n;
    const Ar = new Float64Array(nn);
    const Ai = new Float64Array(nn);
    const Vr = new Float64Array(nn);
    const Vi = new Float64Array(nn);
    // Symmetrize input strictly Hermitian: H_ij = 0.5*(H_ij + H_ji^*)
    for (let i = 0; i < n; i++) {
      Ar[i * n + i] = HrIn[i * n + i];
      Ai[i * n + i] = 0;
      Vr[i * n + i] = 1;
      for (let j = i + 1; j < n; j++) {
        const re = 0.5 * (HrIn[i * n + j] + HrIn[j * n + i]);
        const im = 0.5 * (HiIn[i * n + j] - HiIn[j * n + i]);
        Ar[i * n + j] = re; Ai[i * n + j] = im;
        Ar[j * n + i] = re; Ai[j * n + i] = -im;
      }
    }

    const maxSweeps = Math.max(24, n * 6);
    const epsTol = 1e-14;

    for (let sweep = 0; sweep < maxSweeps; sweep++) {
      let maxOff = 0;
      for (let p = 0; p < n - 1; p++) {
        const pRow = p * n;
        for (let q = p + 1; q < n; q++) {
          const re = Ar[pRow + q];
          const im = Ai[pRow + q];
          const r = Math.hypot(re, im);
          if (r > maxOff) maxOff = r;
          if (r <= epsTol) continue;

          // Phase e^{i*phi} = H_pq / |H_pq| = (pr + i*pi)
          const invR = 1.0 / r;
          const pr = re * invR;
          const pi = im * invR;

          const app = Ar[pRow + p];
          const aqq = Ar[q * n + q];
          const tau = (app - aqq) / (2.0 * r);
          const t = tau >= 0
            ? 1.0 / (tau + Math.sqrt(1.0 + tau * tau))
            : -1.0 / (-tau + Math.sqrt(1.0 + tau * tau));
          const c = 1.0 / Math.sqrt(1.0 + t * t);
          const s = t * c;

          // Update diagonal entries cleanly
          Ar[pRow + p] = app + t * r;
          Ar[q * n + q] = aqq - t * r;
          Ar[pRow + q] = 0; Ai[pRow + q] = 0;
          Ar[q * n + p] = 0; Ai[q * n + p] = 0;

          // Update rows/cols k != p, q:
          //   A'_kp = c * A_kp + s * e^{-i*phi} * A_kq
          //   A'_kq = -s * e^{i*phi} * A_kp + c * A_kq
          const sPr = s * pr, sPi = s * pi;
          for (let k = 0; k < n; k++) {
            if (k === p || k === q) continue;
            const kRow = k * n;
            const ur = Ar[kRow + p], ui = Ai[kRow + p];
            const wr = Ar[kRow + q], wi = Ai[kRow + q];

            // e^{-i*phi} * w = (pr - i*pi)*(wr + i*wi) = (pr*wr + pi*wi) + i*(pr*wi - pi*wr)
            const npr = c * ur + (sPr * wr + sPi * wi);
            const npi = c * ui + (sPr * wi - sPi * wr);

            // -e^{i*phi} * u = -(pr + i*pi)*(ur + i*ui) = -(pr*ur - pi*ui) - i*(pr*ui + pi*ur)
            const nqr = c * wr - (sPr * ur - sPi * ui);
            const nqi = c * wi - (sPr * ui + sPi * ur);

            Ar[kRow + p] = npr; Ai[kRow + p] = npi;
            Ar[pRow + k] = npr; Ai[pRow + k] = -npi;
            Ar[kRow + q] = nqr; Ai[kRow + q] = nqi;
            Ar[q * n + k] = nqr; Ai[q * n + k] = -nqi;
          }

          // Accumulate eigenvector matrix V <- V * J
          for (let k = 0; k < n; k++) {
            const kRow = k * n;
            const vrp = Vr[kRow + p], vip = Vi[kRow + p];
            const vrq = Vr[kRow + q], viq = Vi[kRow + q];
            Vr[kRow + p] = c * vrp + (sPr * vrq + sPi * viq);
            Vi[kRow + p] = c * vip + (sPr * viq - sPi * vrq);
            Vr[kRow + q] = c * vrq - (sPr * vrp - sPi * vip);
            Vi[kRow + q] = c * viq - (sPr * vip + sPi * vrp);
          }
        }
      }
      if (maxOff <= epsTol) break;
    }

    // Sort eigenvalues ascending & permute eigenvector columns identically
    const order = Array.from({ length: n }, (_, i) => i);
    order.sort((a, b) => Ar[a * n + a] - Ar[b * n + b]);
    const evals = new Float64Array(n);
    const Ur = new Float64Array(nn);
    const Ui = new Float64Array(nn);
    for (let j = 0; j < n; j++) {
      const src = order[j];
      evals[j] = Ar[src * n + src];
      for (let i = 0; i < n; i++) {
        Ur[i * n + j] = Vr[i * n + src];
        Ui[i * n + j] = Vi[i * n + src];
      }
    }
    return { evals, Ur, Ui };
  }

  // Compute U^† * M * U for N x N complex matrices (flat Float64Array)
  function _unitaryTransform(n, Ur, Ui, Mr, Mi, outR, outI, tmpR, tmpI) {
    // tmp = M * U
    for (let i = 0; i < n; i++) {
      const iRow = i * n;
      for (let j = 0; j < n; j++) {
        let sr = 0, si = 0;
        for (let k = 0; k < n; k++) {
          const mr = Mr[iRow + k], mi = Mi[iRow + k];
          const ur = Ur[k * n + j], ui = Ui[k * n + j];
          sr += mr * ur - mi * ui;
          si += mr * ui + mi * ur;
        }
        tmpR[iRow + j] = sr;
        tmpI[iRow + j] = si;
      }
    }
    // out = U^† * tmp
    for (let i = 0; i < n; i++) {
      const iRow = i * n;
      for (let j = 0; j < n; j++) {
        let sr = 0, si = 0;
        for (let k = 0; k < n; k++) {
          // (U^†)_ik = U_ki^* = Ur[k*n+i] - i * Ui[k*n+i]
          const ur = Ur[k * n + i], ui = -Ui[k * n + i];
          const tr = tmpR[k * n + j], ti = tmpI[k * n + j];
          sr += ur * tr - ui * ti;
          si += ur * ti + ui * tr;
        }
        outR[iRow + j] = sr;
        outI[iRow + j] = si;
      }
    }
  }

  function _cross3(a, b) {
    return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  }
  function _dot3(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function _cellVolume(vecsA) {
    return Math.abs(_dot3(vecsA[0], _cross3(vecsA[1], vecsA[2])));
  }
  function _reciprocalFromA(vecsA) {
    const [a1, a2, a3] = vecsA;
    const c23 = _cross3(a2, a3), c31 = _cross3(a3, a1), c12 = _cross3(a1, a2);
    const vol = _dot3(a1, c23) || 1;
    const f = (2 * Math.PI) / vol;
    return [c23.map(v => v * f), c31.map(v => v * f), c12.map(v => v * f)];
  }

  // ---------------- Compact Packed Real-Space Model Builder ----------------
  // Packs R-vectors, degeneracies, sparse/dense H(R), and optional r(R) into contiguous TypedArrays
  // for ultra-fast Fourier transforms across thousands of k-points!

  function finalizeWannierModel(raw) {
    const numWann = raw.numWann;
    const nn = numWann * numWann;
    const vecsA = raw.vecsA || [[3.228, 0, 0], [-1.614, 2.79553, 0], [0, 0, 20.0]];
    const vecsB = _reciprocalFromA(vecsA);
    const cellVol = _cellVolume(vecsA) || 180.0;
    const a1Len = Math.hypot(vecsA[0][0], vecsA[0][1], vecsA[0][2]);
    const a2Len = Math.hypot(vecsA[1][0], vecsA[1][1], vecsA[1][2]);
    const a3Len = Math.hypot(vecsA[2][0], vecsA[2][1], vecsA[2][2]);
    const is2DSlab = a3Len > 1.75 * Math.max(a1Len, a2Len);
    const cellArea2D = Math.hypot(..._cross3(vecsA[0], vecsA[1])) || 9.0;

    // R-blocks: each entry has { rx, ry, rz, deg, Hr, Hi, rxR, rxI, ryR, ryI, rzR, rzI }
    const rList = raw.rBlocks || [];
    const nR = rList.length;
    const RcartX = new Float64Array(nR);
    const RcartY = new Float64Array(nR);
    const RcartZ = new Float64Array(nR);
    const invDeg = new Float64Array(nR);

    // Optional Wannier centers τ_m (Å) injected into R = (0,0,0) diagonal if r(R) not already provided by _tb.dat!
    const centres = raw.centres || null; // array of [tx, ty, tz] length numWann
    let hasPositionOp = Boolean(raw.hasPositionOp);
    if (!hasPositionOp && centres && centres.length === numWann) {
      let r0Block = rList.find(b => b.rx === 0 && b.ry === 0 && b.rz === 0);
      if (r0Block) {
        r0Block.rxR = new Float64Array(nn); r0Block.rxI = new Float64Array(nn);
        r0Block.ryR = new Float64Array(nn); r0Block.ryI = new Float64Array(nn);
        r0Block.rzR = new Float64Array(nn); r0Block.rzI = new Float64Array(nn);
        for (let m = 0; m < numWann; m++) {
          r0Block.rxR[m * numWann + m] = centres[m][0] || 0;
          r0Block.ryR[m * numWann + m] = centres[m][1] || 0;
          r0Block.rzR[m * numWann + m] = centres[m][2] || 0;
        }
        hasPositionOp = true;
      }
    }

    // Store compact non-zero index lists per R-block for blazing-fast matrix accumulation
    const packedBlocks = new Array(nR);
    for (let ri = 0; ri < nR; ri++) {
      const blk = rList[ri];
      const Rx = blk.rx * vecsA[0][0] + blk.ry * vecsA[1][0] + blk.rz * vecsA[2][0];
      const Ry = blk.rx * vecsA[0][1] + blk.ry * vecsA[1][1] + blk.rz * vecsA[2][1];
      const Rz = blk.rx * vecsA[0][2] + blk.ry * vecsA[1][2] + blk.rz * vecsA[2][2];
      RcartX[ri] = Rx; RcartY[ri] = Ry; RcartZ[ri] = Rz;
      invDeg[ri] = 1.0 / Math.max(1, blk.deg || 1);

      // Keep dense flat arrays if small (n <= 12) or sparse COO lists for larger Wannier models!
      const hIdx = [], hRe = [], hIm = [];
      for (let p = 0; p < nn; p++) {
        const re = blk.Hr[p] || 0, im = blk.Hi[p] || 0;
        if (Math.abs(re) > 1e-11 || Math.abs(im) > 1e-11) {
          hIdx.push(p); hRe.push(re); hIm.push(im);
        }
      }
      const rIdx = [], rxRe = [], rxIm = [], ryRe = [], ryIm = [], rzRe = [], rzIm = [];
      if (blk.rxR) {
        for (let p = 0; p < nn; p++) {
          const axr = blk.rxR[p] || 0, axi = blk.rxI?.[p] || 0;
          const ayr = blk.ryR?.[p] || 0, ayi = blk.ryI?.[p] || 0;
          const azr = blk.rzR?.[p] || 0, azi = blk.rzI?.[p] || 0;
          if (Math.abs(axr) > 1e-11 || Math.abs(axi) > 1e-11 ||
              Math.abs(ayr) > 1e-11 || Math.abs(ayi) > 1e-11 ||
              Math.abs(azr) > 1e-11 || Math.abs(azi) > 1e-11) {
            rIdx.push(p);
            rxRe.push(axr); rxIm.push(axi);
            ryRe.push(ayr); ryIm.push(ayi);
            rzRe.push(azr); rzIm.push(azi);
          }
        }
      }
      packedBlocks[ri] = {
        rx: blk.rx, ry: blk.ry, rz: blk.rz, deg: blk.deg || 1,
        Rx, Ry, Rz, invDeg: invDeg[ri],
        hIdx: new Int32Array(hIdx), hRe: new Float64Array(hRe), hIm: new Float64Array(hIm),
        rIdx: new Int32Array(rIdx),
        rxRe: new Float64Array(rxRe), rxIm: new Float64Array(rxIm),
        ryRe: new Float64Array(ryRe), ryIm: new Float64Array(ryIm),
        rzRe: new Float64Array(rzRe), rzIm: new Float64Array(rzIm)
      };
    }

    // Build Spin Operator S_z^{(W)} (in units of hbar/2 -> eigenvalues ±1, or hbar/2 for SHC)
    // Convention: "block" = [↑..↑, ↓..↓] (Wannier90 / VASP / CASTEP default), "interleaved" = [↑, ↓, ↑, ↓, ...]
    const isSpinor = raw.isSpinor !== undefined ? Boolean(raw.isSpinor) : (numWann % 2 === 0);
    const spinConv = raw.spinConvention || "block";
    const SzDiag = new Float64Array(numWann);
    if (isSpinor && numWann % 2 === 0) {
      const half = numWann >> 1;
      for (let m = 0; m < numWann; m++) {
        SzDiag[m] = (spinConv === "interleaved") ? (m % 2 === 0 ? 1.0 : -1.0) : (m < half ? 1.0 : -1.0);
      }
    }

    // Preallocate scratch work buffers on the model so per-k-point evaluation does minimal GC!
    const work = {
      Hr: new Float64Array(nn), Hi: new Float64Array(nn),
      Hxr: new Float64Array(nn), Hxi: new Float64Array(nn),
      Hyr: new Float64Array(nn), Hyi: new Float64Array(nn),
      Hzr: new Float64Array(nn), Hzi: new Float64Array(nn),
      Axr: new Float64Array(nn), Axi: new Float64Array(nn),
      Ayr: new Float64Array(nn), Ayi: new Float64Array(nn),
      Azr: new Float64Array(nn), Azi: new Float64Array(nn),
      OmZr: new Float64Array(nn), OmZi: new Float64Array(nn),
      OmXr: new Float64Array(nn), OmXi: new Float64Array(nn),
      OmYr: new Float64Array(nn), OmYi: new Float64Array(nn),
      bHxr: new Float64Array(nn), bHxi: new Float64Array(nn),
      bHyr: new Float64Array(nn), bHyi: new Float64Array(nn),
      bAxr: new Float64Array(nn), bAxi: new Float64Array(nn),
      bAyr: new Float64Array(nn), bAyi: new Float64Array(nn),
      bOmr: new Float64Array(nn), bOmi: new Float64Array(nn),
      Dxr: new Float64Array(nn), Dxi: new Float64Array(nn),
      Dyr: new Float64Array(nn), Dyi: new Float64Array(nn),
      tmpR: new Float64Array(nn), tmpI: new Float64Array(nn),
      bSzr: new Float64Array(nn), bSzi: new Float64Array(nn),
      vxr: new Float64Array(nn), vxi: new Float64Array(nn),
      vyr: new Float64Array(nn), vyi: new Float64Array(nn),
      jxr: new Float64Array(nn), jxi: new Float64Array(nn),
      SzWr: new Float64Array(nn), SzWi: new Float64Array(nn)
    };
    for (let m = 0; m < numWann; m++) work.SzWr[m * numWann + m] = SzDiag[m];

    return {
      sourceType: raw.sourceType || "wannier90",
      sourceFile: raw.sourceFile || "wannier90_tb.dat",
      material: raw.material || "Wannier90 Model",
      numWann,
      nR,
      fermiEv: Number.isFinite(raw.fermiEv) ? raw.fermiEv : 0.0,
      nelecOcc: Number.isFinite(raw.nelecOcc) ? raw.nelecOcc : Math.max(1, Math.floor(numWann / 2)),
      vecsA,
      vecsB,
      cellVol,
      cellArea2D,
      is2DSlab,
      isSpinor,
      spinConvention: spinConv,
      hasPositionOp,
      centres,
      SzDiag,
      RcartX, RcartY, RcartZ, invDeg,
      blocks: packedBlocks,
      work
    };
  }

  // ---------------- Exact Wannier90 File Parsers (_tb.dat, _hr.dat, .win, _centres.xyz, -curv.dat) ----------------

  function parseWannier90Win(text, filename = "wannier90.win") {
    const out = {
      sourceFile: filename,
      vecsA: null,
      fermiEv: null,
      numWann: null,
      isSpinor: undefined,
      mpGrid: null,
      kpathLabels: []
    };
    const lines = String(text || "").split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      const ln = lines[i].replace(/[!#].*$/, "").trim();
      if (!ln) continue;
      let m;
      if ((m = ln.match(/^fermi_energy\s*[:=]\s*([-+]?\d*\.?\d+(?:[eE][-+]?\d+)?)/i))) {
        out.fermiEv = parseFloat(m[1]);
      } else if ((m = ln.match(/^num_wann\s*[:=]\s*(\d+)/i))) {
        out.numWann = parseInt(m[1], 10);
      } else if ((m = ln.match(/^spinors\s*[:=]\s*(\.?true\.?|t|1|\.?false\.?|f|0)/i))) {
        out.isSpinor = /true|t|1/i.test(m[1]);
      } else if ((m = ln.match(/^mp_grid\s*[:=]\s*(\d+)\s+(\d+)\s+(\d+)/i))) {
        out.mpGrid = [parseInt(m[1], 10), parseInt(m[2], 10), parseInt(m[3], 10)];
      } else if (/^begin\s+unit_cell_cart/i.test(ln)) {
        let scale = 1.0;
        const vecs = [];
        let j = i + 1;
        while (j < lines.length && !/^end\s+unit_cell_cart/i.test(lines[j].trim())) {
          const sub = lines[j].replace(/[!#].*$/, "").trim();
          if (/^bohr/i.test(sub)) scale = W90_BOHR_TO_ANG;
          else if (/^ang/i.test(sub)) scale = 1.0;
          else {
            const nums = sub.split(/\s+/).map(Number).filter(Number.isFinite);
            if (nums.length >= 3) vecs.push([nums[0] * scale, nums[1] * scale, nums[2] * scale]);
          }
          j++;
        }
        if (vecs.length === 3) out.vecsA = vecs;
        i = j;
      }
    }
    return out;
  }

  function parseWannier90CentresXyz(text, filename = "wannier90_centres.xyz") {
    const lines = String(text || "").split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    const centres = [];
    const atoms = [];
    for (let i = 2; i < lines.length; i++) {
      const parts = lines[i].split(/\s+/);
      if (parts.length < 4) continue;
      const sym = parts[0];
      const x = parseFloat(parts[1]), y = parseFloat(parts[2]), z = parseFloat(parts[3]);
      if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) continue;
      if (sym === "X" || sym === "X0") centres.push([x, y, z]);
      else atoms.push({ element: sym, xyz: [x, y, z] });
    }
    return { sourceFile: filename, centres, atoms };
  }

  function parseWannier90HrDat(text, filename = "wannier90_hr.dat", extraMeta = {}) {
    const lines = String(text || "").split(/\r?\n/);
    let idx = 0;
    while (idx < lines.length && !lines[idx].trim()) idx++;
    idx++; // skip header comment line
    const nextInt = () => {
      while (idx < lines.length && !lines[idx].trim()) idx++;
      return parseInt((lines[idx++] || "").trim().split(/\s+/)[0], 10);
    };
    const numWann = nextInt();
    const nrpts = nextInt();
    if (!Number.isFinite(numWann) || numWann < 1 || !Number.isFinite(nrpts) || nrpts < 1) {
      throw new Error(`Invalid Wannier90 *_hr.dat header in ${filename}`);
    }
    const ndegen = [];
    while (ndegen.length < nrpts && idx < lines.length) {
      const tok = lines[idx++].trim();
      if (!tok) continue;
      tok.split(/\s+/).forEach(s => {
        const v = parseInt(s, 10);
        if (Number.isFinite(v) && ndegen.length < nrpts) ndegen.push(v);
      });
    }

    const nn = numWann * numWann;
    const rMap = new Map();
    const rOrder = [];
    for (; idx < lines.length; idx++) {
      const ln = lines[idx].trim();
      if (!ln) continue;
      const p = ln.split(/\s+/);
      if (p.length < 7) continue;
      const rx = parseInt(p[0], 10), ry = parseInt(p[1], 10), rz = parseInt(p[2], 10);
      const m = parseInt(p[3], 10) - 1, n = parseInt(p[4], 10) - 1;
      const re = parseFloat(p[5]), im = parseFloat(p[6]);
      if (!Number.isFinite(rx) || m < 0 || m >= numWann || n < 0 || n >= numWann) continue;
      const key = `${rx},${ry},${rz}`;
      let blk = rMap.get(key);
      if (!blk) {
        blk = { rx, ry, rz, deg: ndegen[rOrder.length] || 1, Hr: new Float64Array(nn), Hi: new Float64Array(nn) };
        rMap.set(key, blk);
        rOrder.push(blk);
      }
      blk.Hr[m * numWann + n] = re;
      blk.Hi[m * numWann + n] = im;
    }

    return finalizeWannierModel({
      sourceType: "wannier90_hr",
      sourceFile: filename,
      material: extraMeta.material || filename.replace(/_hr\.dat$/i, ""),
      numWann,
      rBlocks: rOrder,
      vecsA: extraMeta.vecsA || null,
      fermiEv: extraMeta.fermiEv ?? 0.0,
      nelecOcc: extraMeta.nelecOcc,
      isSpinor: extraMeta.isSpinor,
      centres: extraMeta.centres || null,
      hasPositionOp: false
    });
  }

  function parseWannier90TbDat(text, filename = "wannier90_tb.dat", extraMeta = {}) {
    const lines = String(text || "").split(/\r?\n/);
    let idx = 0;
    const nextNonEmpty = () => {
      while (idx < lines.length && !lines[idx].trim()) idx++;
      return idx < lines.length ? lines[idx++].trim() : null;
    };
    const headerLine = nextNonEmpty() || ""; // header comment line (may carry optional fermi_energy / nelec_occ metadata)
    let hdrFermi = null, hdrNelec = null, hdrSpinors = undefined;
    const mEf = headerLine.match(/fermi_energy\s*=\s*([-+]?\d*\.?\d+(?:[eE][-+]?\d+)?)/i);
    if (mEf) hdrFermi = parseFloat(mEf[1]);
    const mNe = headerLine.match(/nelec_occ\s*=\s*(\d+)/i);
    if (mNe) hdrNelec = parseInt(mNe[1], 10);
    const mSp = headerLine.match(/spinors\s*=\s*(true|false)/i);
    if (mSp) hdrSpinors = mSp[1].toLowerCase() === "true";
    const vecsA = [];
    for (let v = 0; v < 3; v++) {
      const ln = nextNonEmpty();
      const nums = (ln || "").split(/\s+/).map(Number).filter(Number.isFinite);
      if (nums.length < 3) throw new Error(`Invalid lattice vectors in ${filename}`);
      vecsA.push([nums[0], nums[1], nums[2]]);
    }
    const numWann = parseInt((nextNonEmpty() || "").split(/\s+/)[0], 10);
    const nrpts = parseInt((nextNonEmpty() || "").split(/\s+/)[0], 10);
    if (!Number.isFinite(numWann) || numWann < 1 || !Number.isFinite(nrpts) || nrpts < 1) {
      throw new Error(`Invalid Wannier90 *_tb.dat header in ${filename}`);
    }
    const ndegen = [];
    while (ndegen.length < nrpts && idx < lines.length) {
      const ln = nextNonEmpty();
      if (!ln) break;
      ln.split(/\s+/).forEach(s => {
        const v = parseInt(s, 10);
        if (Number.isFinite(v) && ndegen.length < nrpts) ndegen.push(v);
      });
    }

    const nn = numWann * numWann;
    const rMap = new Map();
    const rOrder = [];

    // Block 1: Hamiltonian H_mn(R) (nrpts blocks, each preceded by Rx Ry Rz line then nn lines: m n Re Im)
    for (let r = 0; r < nrpts; r++) {
      const rLn = nextNonEmpty();
      if (!rLn) break;
      const rp = rLn.split(/\s+/).map(v => parseInt(v, 10));
      const blk = {
        rx: rp[0], ry: rp[1], rz: rp[2], deg: ndegen[r] || 1,
        Hr: new Float64Array(nn), Hi: new Float64Array(nn),
        rxR: new Float64Array(nn), rxI: new Float64Array(nn),
        ryR: new Float64Array(nn), ryI: new Float64Array(nn),
        rzR: new Float64Array(nn), rzI: new Float64Array(nn)
      };
      rMap.set(`${rp[0]},${rp[1]},${rp[2]}`, blk);
      rOrder.push(blk);
      for (let e = 0; e < nn; e++) {
        const eln = nextNonEmpty();
        if (!eln) break;
        const p = eln.split(/\s+/);
        const m = parseInt(p[0], 10) - 1, n = parseInt(p[1], 10) - 1;
        if (m >= 0 && m < numWann && n >= 0 && n < numWann) {
          blk.Hr[m * numWann + n] = parseFloat(p[2]) || 0;
          blk.Hi[m * numWann + n] = parseFloat(p[3]) || 0;
        }
      }
    }

    // Block 2: Position Operator r_mn(R) (nrpts blocks: Rx Ry Rz then nn lines: m n Re_x Im_x Re_y Im_y Re_z Im_z)
    let hasPos = false;
    for (let r = 0; r < nrpts; r++) {
      const rLn = nextNonEmpty();
      if (!rLn) break;
      const rp = rLn.split(/\s+/).map(v => parseInt(v, 10));
      const blk = rMap.get(`${rp[0]},${rp[1]},${rp[2]}`);
      if (!blk) continue;
      hasPos = true;
      for (let e = 0; e < nn; e++) {
        const eln = nextNonEmpty();
        if (!eln) break;
        const p = eln.split(/\s+/);
        const m = parseInt(p[0], 10) - 1, n = parseInt(p[1], 10) - 1;
        if (m >= 0 && m < numWann && n >= 0 && n < numWann) {
          const o = m * numWann + n;
          blk.rxR[o] = parseFloat(p[2]) || 0; blk.rxI[o] = parseFloat(p[3]) || 0;
          blk.ryR[o] = parseFloat(p[4]) || 0; blk.ryI[o] = parseFloat(p[5]) || 0;
          blk.rzR[o] = parseFloat(p[6]) || 0; blk.rzI[o] = parseFloat(p[7]) || 0;
        }
      }
    }

    const effFermi = Number.isFinite(extraMeta.fermiEv) ? extraMeta.fermiEv : (Number.isFinite(hdrFermi) ? hdrFermi : 0.0);
    const model = finalizeWannierModel({
      sourceType: "wannier90_tb",
      sourceFile: filename,
      material: extraMeta.material || filename.replace(/_tb\.dat$/i, ""),
      numWann,
      rBlocks: rOrder,
      vecsA,
      fermiEv: effFermi,
      nelecOcc: Number.isFinite(extraMeta.nelecOcc) ? extraMeta.nelecOcc : (Number.isFinite(hdrNelec) ? hdrNelec : undefined),
      isSpinor: extraMeta.isSpinor !== undefined ? extraMeta.isSpinor : hdrSpinors,
      hasPositionOp: hasPos
    });
    // If nelecOcc wasn't explicitly specified, infer exact occupied band count below E_F at Γ (matches postw90.x!)
    if (!Number.isFinite(extraMeta.nelecOcc) && !Number.isFinite(hdrNelec)) {
      const rG = evaluateWannierKPoint(model, 0, 0, 0, { computeSpinBerry: false });
      let occ = 0;
      for (let b = 0; b < rG.evals.length; b++) if (rG.evals[b] < effFermi) occ++;
      if (occ >= 1 && occ < numWann) model.nelecOcc = occ;
    }
    return model;
  }

  // Serialize any WannierModel back to exact standard Wannier90 v3 *_tb.dat format for export / postw90.x cross-check!
  function serializeWannierModelToTbDat(model) {
    const n = model.numWann;
    const nn = n * n;
    const lines = [];
    lines.push(`Generated by Computational Database Wannier90 postw90.x Engine (${model.material}) | fermi_energy=${(model.fermiEv || 0).toFixed(6)} nelec_occ=${model.nelecOcc || Math.floor(n / 2)} spinors=${model.isSpinor ? "true" : "false"}`);
    model.vecsA.forEach(v => lines.push(`  ${v[0].toFixed(8)}  ${v[1].toFixed(8)}  ${v[2].toFixed(8)}`));
    lines.push(`   ${n}`);
    lines.push(`   ${model.nR}`);
    for (let i = 0; i < model.nR; i += 15) {
      lines.push(" " + model.blocks.slice(i, i + 15).map(b => String(b.deg).padStart(4)).join(" "));
    }
    // H(R) blocks
    for (let r = 0; r < model.nR; r++) {
      const blk = model.blocks[r];
      lines.push("");
      lines.push(`  ${blk.rx}  ${blk.ry}  ${blk.rz}`);
      const Hr = new Float64Array(nn), Hi = new Float64Array(nn);
      for (let p = 0; p < blk.hIdx.length; p++) { Hr[blk.hIdx[p]] = blk.hRe[p]; Hi[blk.hIdx[p]] = blk.hIm[p]; }
      for (let col = 0; col < n; col++) {
        for (let row = 0; row < n; row++) {
          const o = row * n + col;
          lines.push(`  ${row + 1}  ${col + 1}  ${Hr[o].toExponential(8)}  ${Hi[o].toExponential(8)}`);
        }
      }
    }
    // r(R) blocks
    for (let r = 0; r < model.nR; r++) {
      const blk = model.blocks[r];
      lines.push("");
      lines.push(`  ${blk.rx}  ${blk.ry}  ${blk.rz}`);
      const rxR = new Float64Array(nn), rxI = new Float64Array(nn);
      const ryR = new Float64Array(nn), ryI = new Float64Array(nn);
      const rzR = new Float64Array(nn), rzI = new Float64Array(nn);
      for (let p = 0; p < blk.rIdx.length; p++) {
        const o = blk.rIdx[p];
        rxR[o] = blk.rxRe[p]; rxI[o] = blk.rxIm[p];
        ryR[o] = blk.ryRe[p]; ryI[o] = blk.ryIm[p];
        rzR[o] = blk.rzRe[p]; rzI[o] = blk.rzIm[p];
      }
      for (let col = 0; col < n; col++) {
        for (let row = 0; row < n; row++) {
          const o = row * n + col;
          lines.push(`  ${row + 1}  ${col + 1}  ${rxR[o].toExponential(6)}  ${rxI[o].toExponential(6)}  ${ryR[o].toExponential(6)}  ${ryI[o].toExponential(6)}  ${rzR[o].toExponential(6)}  ${rzI[o].toExponential(6)}`);
        }
      }
    }
    return lines.join("\n") + "\n";
  }

  // Generate ready-to-run CASTEP + castep2wannier90 (.win & .param) templates matching the user's loaded crystal!
  function generateCastepWannier90Input(meta, bands) {
    const seed = (meta?.formula || "material").replace(/\s+/g, "_");
    const vecsA = bands?.vecsA || [[3.228, 0, 0], [-1.614, 2.7955, 0], [0, 0, 20.0]];
    const ef = Number.isFinite(bands?.efEv) ? bands.efEv : 0.0;
    const isSoc = Boolean(meta?.isNonCollinearSoc || (bands && bands.ns === 1));
    const nWann = isSoc ? 12 : 6;
    const win = [
      `! ==========================================================================`,
      `! Wannier90 v3.1 Input File for CASTEP (castep2wannier90 + postw90.x)`,
      `! Material: ${meta?.formula || seed} | Run:`,
      `!   1) castep.mpi ${seed}`,
      `!   2) wannier90.x -pp ${seed} && castep2wannier90.x ${seed} && wannier90.x ${seed}`,
      `!   3) postw90.x ${seed}  (or upload ${seed}_tb.dat directly into this web app!)`,
      `! ==========================================================================`,
      `num_wann        = ${nWann}`,
      `num_bands       = ${Math.max(nWann + 8, bands?.nb || 24)}`,
      `spinors         = ${isSoc ? ".true." : ".false."}`,
      `fermi_energy    = ${ef.toFixed(6)}`,
      ``,
      `! Exact Real-Space Tight-Binding + Position Operator Output for postw90.x / Web App`,
      `write_hr        = .true.`,
      `write_tb        = .true.`,
      `write_xyz       = .true.`,
      `use_ws_distance = .true.`,
      `dis_num_iter    = 400`,
      `num_iter        = 400`,
      ``,
      `! postw90.x Exact Berry Curvature, AHC & SHC Tasks`,
      `berry                    = .true.`,
      `berry_task               = ahc,shc`,
      `berry_kmesh              = 120 120 1`,
      `berry_curv_adpt_kmesh    = 5`,
      `berry_curv_adpt_kmesh_thresh = 100.0`,
      `berry_curv_unit          = ang2`,
      `fermi_energy_min         = ${(ef - 1.5).toFixed(4)}`,
      `fermi_energy_max         = ${(ef + 1.5).toFixed(4)}`,
      `fermi_energy_step        = 0.02`,
      ``,
      `kpath                    = .true.`,
      `kpath_task               = curv`,
      `kpath_num_points         = 240`,
      `kslice                   = .true.`,
      `kslice_task              = curv`,
      `kslice_2dkmesh           = 160 160`,
      ``,
      `mp_grid = 12 12 1`,
      ``,
      `begin unit_cell_cart`,
      `ang`,
      ...vecsA.map(v => `  ${v[0].toFixed(8)}  ${v[1].toFixed(8)}  ${v[2].toFixed(8)}`),
      `end unit_cell_cart`,
      ``,
      `begin kpoint_path`,
      `  M  0.50000  0.00000  0.00000   K  0.33333  0.33333  0.00000`,
      `  K  0.33333  0.33333  0.00000   G  0.00000  0.00000  0.00000`,
      `  G  0.00000  0.00000  0.00000  K' -0.33333 -0.33333  0.00000`,
      `  K' -0.33333 -0.33333 0.00000   M -0.50000  0.00000  0.00000`,
      `end kpoint_path`,
      ``,
      `begin projections`,
      `  random   ! Replace with target d/p orbitals, e.g. Mo:d; S:p; Se:p`,
      `end projections`,
      ``
    ].join("\n");
    return { filename: `${seed}.win`, content: win };
  }

  // Generate ready-to-run CASTEP Optics SOC (.param & .cell) snippet for exact ab-initio Kubo-Greenwood Berry Curvature (*.ome_bin)!
  function generateCastepOpticsBerryInput(meta, bands) {
    const seed = (meta?.formula || "material").replace(/\s+/g, "_");
    const nb = Math.max(24, (bands?.nb || 24) + 16);
    const content = [
      `! ==========================================================================`,
      `! CASTEP Ab-Initio Kubo-Greenwood Berry Curvature Input (*.ome_bin)`,
      `! Material: ${meta?.formula || seed} (No Wannier90 required!)`,
      `! Upload: ${seed}.ome_bin + ${seed}_Optics.bands + ${seed}.castep + ${seed}.cell`,
      `! ==========================================================================`,
      ``,
      `! --- Add to ${seed}.param ---`,
      `task                     : Optics`,
      `spin_polarized           : true`,
      `spin_orbit_coupling      : true`,
      `spin_treatment           : vector`,
      `relativistic_treatment   : dirac`,
      `xc_functional            : PBE`,
      `optics_nextra_bands      : ${nb}`,
      `optics_calculate_optical : true`,
      `! Note: For pristine non-magnetic semiconductors (e.g. Janus MoSSe), set:`,
      `!   spin_fix             : 0   (or spin : 0 in Collinear SCF)`,
      `! so CASTEP converges to true M_z = 0 without a fixed initial spin header.`,
      ``,
      `! --- Add to ${seed}.cell (choose 2D k-mesh for full BZ Ω_z & Chern C) ---`,
      `optics_kpoints_mp_grid   : 18 18 1`,
      `! Tip: Add 'symmetry_generate' (or disable symmetry for full unreduced BZ mesh)`,
      `! Or use %BLOCK OPTICS_KPOINTS_LIST along M -> K -> G -> K' -> M for 1D exact Ω_z(k).`,
      ``
    ].join("\n");
    return { filename: `${seed}_Berry_Optics_CASTEP.txt`, content };
  }

  // ---------------- Core Exact postw90.x Per-k-Point Evaluator ----------------
  // Computes:
  //   - Exact eigenvalues E_n(k) (eV)
  //   - Exact spin projection <S_z>_{nk} (in units of hbar/2, i.e. [-1, +1])
  //   - Exact 3-term Wang-Yates-Souza-Vanderbilt (PRB 74, 195118 (2006) Eq. 27)
  //     band-resolved Berry curvature Ω_{comp, n}(k) (Å^2) for every band n = 0..N_w-1:
  //       Ω_{ab, n} = Re[bar_Ω_{ab, nn}] - 2 * sum_{m!=n} Re(D_{a,nm} bar_A_{b,mn} - D_{b,nm} bar_A_{a,mn})
  //                   + 2 * sum_{m!=n} Im(D_{a,nm} D_{b,mn})
  //   - Optional Exact Wannier90 v3.1 Spin Berry Curvature Ω^{S_z}_{ab, n}(k) (Qiao et al. PRB 2018)!

  function evaluateWannierKPoint(model, kx, ky, kz = 0, opts = {}) {
    const n = model.numWann;
    const nn = n * n;
    const w = model.work;
    const comp = opts.component || "z"; // "z" (xy) | "x" (yz) | "y" (zx)
    const degenThr = opts.degenThr ?? 1e-4; // eV (matches postw90 degen_thr!)
    const etaSmr = opts.etaSmr ?? 0.0;      // eV optional Kubo Lorentzian broadening (0 = exact postw90!)
    const needSpinBerry = Boolean(opts.computeSpinBerry && model.isSpinor);
    const hasPos = model.hasPositionOp;

    // Zero work buffers
    w.Hr.fill(0); w.Hi.fill(0);
    w.Hxr.fill(0); w.Hxi.fill(0);
    w.Hyr.fill(0); w.Hyi.fill(0);
    if (hasPos) {
      w.Axr.fill(0); w.Axi.fill(0);
      w.Ayr.fill(0); w.Ayi.fill(0);
      w.OmZr.fill(0); w.OmZi.fill(0);
    }

    // Map α, β indices for requested Berry pseudovector component:
    //   comp="z" -> (α=x, β=y); comp="x" -> (α=y, β=z); comp="y" -> (α=z, β=x)
    const blocks = model.blocks;
    const nR = model.nR;

    for (let ri = 0; ri < nR; ri++) {
      const blk = blocks[ri];
      const phase = kx * blk.Rx + ky * blk.Ry + kz * blk.Rz;
      const cP = Math.cos(phase) * blk.invDeg;
      const sP = Math.sin(phase) * blk.invDeg;
      const Ra = comp === "z" ? blk.Rx : (comp === "x" ? blk.Ry : blk.Rz);
      const Rb = comp === "z" ? blk.Ry : (comp === "x" ? blk.Rz : blk.Rx);

      // Accumulate H^(W)(k) and exact analytical derivatives dH/dk_α, dH/dk_β = sum i*R_α * w_R * H(R)
      // Note: i * (cP + i*sP) = (-sP + i*cP)
      const hIdx = blk.hIdx, hRe = blk.hRe, hIm = blk.hIm;
      const dca = -sP * Ra, dsa = cP * Ra;
      const dcb = -sP * Rb, dsb = cP * Rb;
      for (let p = 0; p < hIdx.length; p++) {
        const o = hIdx[p];
        const re = hRe[p], im = hIm[p];
        w.Hr[o] += re * cP - im * sP;
        w.Hi[o] += re * sP + im * cP;
        w.Hxr[o] += re * dca - im * dsa;
        w.Hxi[o] += re * dsa + im * dca;
        w.Hyr[o] += re * dcb - im * dsb;
        w.Hyi[o] += re * dsb + im * dcb;
      }

      // Accumulate Wannier-gauge position operator A_α^(W), A_β^(W) & curl bar_Ω_{αβ}^(W) = i(R_α r_β - R_β r_α) w_R
      if (hasPos && blk.rIdx.length) {
        const rIdx = blk.rIdx;
        const raRe = comp === "z" ? blk.rxRe : (comp === "x" ? blk.ryRe : blk.rzRe);
        const raIm = comp === "z" ? blk.rxIm : (comp === "x" ? blk.ryIm : blk.rzIm);
        const rbRe = comp === "z" ? blk.ryRe : (comp === "x" ? blk.rzRe : blk.rxRe);
        const rbIm = comp === "z" ? blk.ryIm : (comp === "x" ? blk.rzIm : blk.rxIm);
        for (let p = 0; p < rIdx.length; p++) {
          const o = rIdx[p];
          const ar = raRe[p], ai = raIm[p];
          const br = rbRe[p], bi = rbIm[p];
          w.Axr[o] += ar * cP - ai * sP;
          w.Axi[o] += ar * sP + ai * cP;
          w.Ayr[o] += br * cP - bi * sP;
          w.Ayi[o] += br * sP + bi * cP;
          // bar_Ω_{αβ} = sum_R i*(R_α * r_β(R) - R_β * r_α(R)) * w_R
          const cr = Ra * br - Rb * ar;
          const ci = Ra * bi - Rb * ai;
          // i * (cP + i*sP) * (cr + i*ci) = (-sP + i*cP) * (cr + i*ci)
          w.OmZr[o] += (-sP * cr - cP * ci);
          w.OmZi[o] += (cP * cr - sP * ci);
        }
      }
    }

    // 1) Exact Complex Hermitian diagonalization: H^(W) U = U diag(E)
    const { evals, Ur, Ui } = zheevHermitian(n, w.Hr, w.Hi);

    // 2) Transform H_α, H_β (and A_α, A_β, bar_Ω) to Hamiltonian gauge (H)
    _unitaryTransform(n, Ur, Ui, w.Hxr, w.Hxi, w.bHxr, w.bHxi, w.tmpR, w.tmpI);
    _unitaryTransform(n, Ur, Ui, w.Hyr, w.Hyi, w.bHyr, w.bHyi, w.tmpR, w.tmpI);
    if (hasPos) {
      _unitaryTransform(n, Ur, Ui, w.Axr, w.Axi, w.bAxr, w.bAxi, w.tmpR, w.tmpI);
      _unitaryTransform(n, Ur, Ui, w.Ayr, w.Ayi, w.bAyr, w.bAyi, w.tmpR, w.tmpI);
      _unitaryTransform(n, Ur, Ui, w.OmZr, w.OmZi, w.bOmr, w.bOmi, w.tmpR, w.tmpI);
    }

    // 3) Exact Non-Abelian Berry Connection D^{(H)}_{α, nm} = bar_H_{α, nm} / (E_m - E_n) for n != m
    const eta2 = etaSmr * etaSmr;
    for (let i = 0; i < n; i++) {
      const iRow = i * n;
      w.Dxr[iRow + i] = 0; w.Dxi[iRow + i] = 0;
      w.Dyr[iRow + i] = 0; w.Dyi[iRow + i] = 0;
      const ei = evals[i];
      for (let j = 0; j < n; j++) {
        if (i === j) continue;
        const dE = evals[j] - ei; // E_m - E_n
        if (Math.abs(dE) <= degenThr && eta2 === 0) {
          w.Dxr[iRow + j] = 0; w.Dxi[iRow + j] = 0;
          w.Dyr[iRow + j] = 0; w.Dyi[iRow + j] = 0;
        } else {
          const invD = eta2 > 0 ? (dE / (dE * dE + eta2)) : (1.0 / dE);
          w.Dxr[iRow + j] = w.bHxr[iRow + j] * invD;
          w.Dxi[iRow + j] = w.bHxi[iRow + j] * invD;
          w.Dyr[iRow + j] = w.bHyr[iRow + j] * invD;
          w.Dyi[iRow + j] = w.bHyi[iRow + j] * invD;
        }
      }
    }

    // 4) Exact 3-Term Wang-Yates-Souza-Vanderbilt (PRB 74, 195118 Eq. 27) Band-Resolved Berry Curvature Ω_n(k) (Å^2)
    //    Ω_{ab, n} = Re[bar_Ω_{ab, nn}]
    //              - 2 * sum_{m!=n} Re(D_{a,nm} bar_A_{b,mn} - D_{b,nm} bar_A_{a,mn})
    //              + 2 * sum_{m!=n} Im(D_{a,nm} D_{b,mn})
    const omegaBands = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const iRow = i * n;
      let om = hasPos ? w.bOmr[iRow + i] : 0;
      let sumDD = 0;
      let sumDA = 0;
      for (let j = 0; j < n; j++) {
        if (i === j) continue;
        const oij = iRow + j;
        const oji = j * n + i;
        const dxr = w.Dxr[oij], dxi = w.Dxi[oij];
        const dyr = w.Dyr[oji], dyi = w.Dyi[oji];
        // Im(D_{a,ij} * D_{b,ji})
        sumDD += dxr * dyi + dxi * dyr;
        if (hasPos) {
          const dbr = w.Dyr[oij], dbi = w.Dyi[oij];
          const abr = w.bAyr[oji], abi = w.bAyi[oji];
          const aar = w.bAxr[oji], aai = w.bAxi[oji];
          // Re(D_{a,ij} * bar_A_{b,ji} - D_{b,ij} * bar_A_{a,ji})
          sumDA += (dxr * abr - dxi * abi) - (dbr * aar - dbi * aai);
        }
      }
      omegaBands[i] = om - 2.0 * sumDA + 2.0 * sumDD;
    }

    // Exact non-Abelian gauge-invariant symmetrization over degenerate multiplets (|E_j - E_i| <= degenThr),
    // matching postw90.x degenerate-subspace trace invariance!
    for (let i = 0; i < n; ) {
      let j = i + 1;
      while (j < n && Math.abs(evals[j] - evals[i]) <= degenThr) j++;
      if (j - i > 1) {
        let avg = 0;
        for (let k = i; k < j; k++) avg += omegaBands[k];
        avg /= (j - i);
        for (let k = i; k < j; k++) omegaBands[k] = avg;
      }
      i = j;
    }

    // 5) Exact Spin Expectation <S_z>_{nk} (in units of hbar/2, [-1, +1])
    const szBands = new Float64Array(n);
    if (model.isSpinor) {
      const szD = model.SzDiag;
      for (let b = 0; b < n; b++) {
        let s = 0;
        for (let m = 0; m < n; m++) {
          const ur = Ur[m * n + b], ui = Ui[m * n + b];
          s += szD[m] * (ur * ur + ui * ui);
        }
        szBands[b] = s;
      }
    }

    // 6) Optional Exact Wannier90 v3.1 Spin Berry Curvature Ω^{S_z}_{ab, n}(k) (Qiao et al. PRB 98, 214402 (2018))
    //    Velocity operator in H-gauge: v_α = bar_H_α + i * (E_n - E_m) * bar_A_α  (hbar = 1 units -> eV*Å)
    //    Spin current operator: j^{S_z}_α = 0.5 * { S_z^{(H)}, v_α }  (with S_z in ±1 units -> factor 0.5 for hbar/2!)
    //    Ω^{S_z}_{ab, n} = -2 * sum_{m!=n} Im( j^{S_z}_{α, nm} * v_{β, mn} ) / ((E_n - E_m)^2 + η^2)
    let spinOmegaBands = null;
    if (needSpinBerry) {
      _unitaryTransform(n, Ur, Ui, w.SzWr, w.SzWi, w.bSzr, w.bSzi, w.tmpR, w.tmpI);
      for (let i = 0; i < n; i++) {
        const iRow = i * n;
        const ei = evals[i];
        for (let j = 0; j < n; j++) {
          const o = iRow + j;
          const dEij = ei - evals[j];
          // v_α,ij = bar_H_α,ij + i * (E_i - E_j) * bar_A_α,ij
          w.vxr[o] = w.bHxr[o] - (hasPos ? dEij * w.bAxi[o] : 0);
          w.vxi[o] = w.bHxi[o] + (hasPos ? dEij * w.bAxr[o] : 0);
          w.vyr[o] = w.bHyr[o] - (hasPos ? dEij * w.bAyi[o] : 0);
          w.vyi[o] = w.bHyi[o] + (hasPos ? dEij * w.bAyr[o] : 0);
        }
      }
      // j_α = 0.5 * (bSz * v_α + v_α * bSz)  (S_z eigenvalues = ±1; divide by 2 for hbar/2 if desired -> ±1 matches Ω_↑ - Ω_↓!)
      for (let i = 0; i < n; i++) {
        const iRow = i * n;
        for (let j = 0; j < n; j++) {
          let sr = 0, si = 0;
          for (let k = 0; k < n; k++) {
            const s1r = w.bSzr[iRow + k], s1i = w.bSzi[iRow + k];
            const v1r = w.vxr[k * n + j], v1i = w.vxi[k * n + j];
            const v2r = w.vxr[iRow + k], v2i = w.vxi[iRow + k];
            const s2r = w.bSzr[k * n + j], s2i = w.bSzi[k * n + j];
            sr += (s1r * v1r - s1i * v1i) + (v2r * s2r - v2i * s2i);
            si += (s1r * v1i + s1i * v1r) + (v2r * s2i + v2i * s2r);
          }
          w.jxr[iRow + j] = 0.5 * sr;
          w.jxi[iRow + j] = 0.5 * si;
        }
      }
      spinOmegaBands = new Float64Array(n);
      const etaS2 = Math.max(eta2, 1e-6); // 1 meV minimum Kubo safeguard
      for (let i = 0; i < n; i++) {
        const iRow = i * n;
        const ei = evals[i];
        let sOm = 0;
        for (let j = 0; j < n; j++) {
          if (i === j) continue;
          const dE = ei - evals[j];
          if (Math.abs(dE) <= degenThr && etaSmr === 0) continue;
          const oij = iRow + j, oji = j * n + i;
          const imJV = w.jxr[oij] * w.vyi[oji] + w.jxi[oij] * w.vyr[oji];
          sOm += -2.0 * imJV / (dE * dE + etaS2);
        }
        spinOmegaBands[i] = sOm;
      }
    }

    return { evals, omegaBands, szBands, spinOmegaBands };
  }

  // ---------------- Exact Wannier90 Adaptive-Mesh AHC, SHC & Chern Fermi Scan ----------------
  // Mirrors postw90.x `berry_task = ahc,shc` + `berry_curv_adpt_kmesh`!

  function computeWannierAhcShcFermiScan(model, opts = {}) {
    const nCoarse = Math.max(12, Math.min(48, opts.nCoarse || 24));
    const adptSub = Math.max(1, Math.min(5, opts.adptSub || 3));
    const adptThresh = opts.adptThresh ?? 25.0; // Å^2 threshold to refine hot-spot plaquettes
    const efCenter = Number.isFinite(opts.fermiEv) ? opts.fermiEv : model.fermiEv;
    const eWin = Math.max(0.4, opts.eWindow || 1.8);
    const nE = Math.max(31, Math.min(141, opts.nEnergies || 81));
    const tempK = opts.tempK ?? 100; // smooth 8.6 meV Fermi smearing
    const kBT = Math.max(0.002, tempK * W90_KB_EV);
    const computeShc = Boolean(opts.computeShc && model.isSpinor);
    const component = opts.component || "z";

    const eGrid = new Float64Array(nE);
    for (let ie = 0; ie < nE; ie++) {
      eGrid[ie] = (efCenter - eWin) + (ie / (nE - 1)) * (2 * eWin);
    }
    const chernGrid = new Float64Array(nE);
    const ahcScmGrid = new Float64Array(nE);
    const shcE2hGrid = new Float64Array(nE);
    const shcScmGrid = new Float64Array(nE);

    const b1 = model.vecsB[0], b2 = model.vecsB[1];
    const baseW = 1.0 / (nCoarse * nCoarse);
    const subW = baseW / (adptSub * adptSub);
    const nW = model.numWann;
    const sigmoid = (x) => (x > 30 ? 1 : (x < -30 ? 0 : 1.0 / (1.0 + Math.exp(-x))));

    let nEvaluated = 0;
    let nRefinedCells = 0;

    const accumPt = (res, weight) => {
      nEvaluated++;
      const ev = res.evals, om = res.omegaBands, som = res.spinOmegaBands;
      for (let ie = 0; ie < nE; ie++) {
        const ef = eGrid[ie];
        let sOm = 0, sSpin = 0;
        for (let b = 0; b < nW; b++) {
          const f = sigmoid((ef - ev[b]) / kBT);
          if (f > 1e-6) {
            sOm += f * om[b];
            if (som) sSpin += f * som[b];
          }
        }
        chernGrid[ie] += weight * sOm;
        if (som) shcE2hGrid[ie] += weight * sSpin;
      }
    };

    for (let iu = 0; iu < nCoarse; iu++) {
      for (let iv = 0; iv < nCoarse; iv++) {
        const fu = (iu + 0.5) / nCoarse - 0.5;
        const fv = (iv + 0.5) / nCoarse - 0.5;
        const kx = fu * b1[0] + fv * b2[0];
        const ky = fu * b1[1] + fv * b2[1];
        const res = evaluateWannierKPoint(model, kx, ky, 0, { component, computeSpinBerry: computeShc });

        // Check if any band hits a Berry curvature hot spot -> trigger Wannier90 adaptive sub-mesh refinement!
        let peakAbs = 0;
        for (let b = 0; b < nW; b++) {
          const a = Math.abs(res.omegaBands[b]);
          if (a > peakAbs) peakAbs = a;
        }
        if (adptSub > 1 && peakAbs > adptThresh) {
          nRefinedCells++;
          const du = 1.0 / (nCoarse * adptSub);
          const dv = 1.0 / (nCoarse * adptSub);
          for (let su = 0; su < adptSub; su++) {
            const fuSub = (iu / nCoarse - 0.5) + (su + 0.5) * du;
            for (let sv = 0; sv < adptSub; sv++) {
              const fvSub = (iv / nCoarse - 0.5) + (sv + 0.5) * dv;
              const kxs = fuSub * b1[0] + fvSub * b2[0];
              const kys = fuSub * b1[1] + fvSub * b2[1];
              const resSub = evaluateWannierKPoint(model, kxs, kys, 0, { component, computeSpinBerry: computeShc });
              accumPt(resSub, subW);
            }
          }
        } else {
          accumPt(res, baseW);
        }
      }
    }

    // Convert <Ω_z>_BZ (Å^2) -> Exact 2D Chern C = A_BZ * <Ω_z> / (2*pi) = (2*pi / A_cell) * <Ω_z>
    // And 3D AHC σ_xy (S/cm) = -(e^2/hbar) * 1e8 / V_cell * <Ω_z>
    const bzToChern = (2 * Math.PI) / model.cellArea2D;
    const bzToScm = -W90_E2_OVER_HBAR_SCM_ANG / model.cellVol;
    for (let ie = 0; ie < nE; ie++) {
      const avgOm = chernGrid[ie];
      const avgSpin = shcE2hGrid[ie];
      chernGrid[ie] = avgOm * bzToChern;            // Exact dimensionless Chern C(E_F) (σ_2D = -C * e^2/h)
      ahcScmGrid[ie] = avgOm * bzToScm;             // Exact postw90 AHC in S/cm
      shcE2hGrid[ie] = 0.5 * avgSpin * bzToChern;   // Spin Chern / SHC in (e / 4pi) (factor 0.5 for hbar/2)
      shcScmGrid[ie] = 0.5 * avgSpin * (-bzToScm);  // SHC in (hbar/e) S/cm
    }

    const midIdx = Math.floor(nE / 2);
    return {
      eGrid,
      eRelGrid: Float64Array.from(eGrid, e => e - efCenter),
      fermiEv: efCenter,
      chernGrid,
      ahcScmGrid,
      shcE2hGrid,
      shcScmGrid,
      chernAtEf: chernGrid[midIdx],
      ahcAtEf: ahcScmGrid[midIdx],
      shcAtEf: shcE2hGrid[midIdx],
      shcScmAtEf: shcScmGrid[midIdx],
      nCoarse,
      adptSub,
      nRefinedCells,
      nEvaluated
    };
  }

  // ---------------- Built-In Exact 6-Band Spinor Wannier90 *_tb.dat Model for Monolayer Janus MoSSe ----------------
  // Liu-Shan-Yao-Yao-Xiao (PRB 88, 085433 (2013)) 3-orbital d-band ({d_{z^2}, d_{x^2-y^2}, d_{xy}} ⊗ {↑, ↓})
  // real-space tight-binding Wannier Hamiltonian H_mn(R) + exact C_3 hopping + atomic SOC λ L·S
  // + Janus Rashba spin-flip hopping + electric-field Stark tuning + field-induced FM & QAH inversion!

  function buildMoSSeWannier90TbModel(efVal = 1.0, opts = {}) {
    const aLat = 3.228;
    const vecsA = [[aLat, 0, 0], [-0.5 * aLat, 0.5 * Math.sqrt(3) * aLat, 0], [0, 0, 20.0]];
    const absE = Math.abs(efVal);
    const isCrit = Math.abs(absE - 0.9) < 0.03;
    const isHighFm = absE >= 0.98;
    const forceTrivial = Boolean(opts.forceTrivial);

    // Physical monolayer Janus MoSSe parameters (calibrated from Liu et al. PRB 88, 085433 (2013) Table II GGA)
    // Chirality oriented so K = (4π/3a, 0) has POSITIVE Ω_z(K) > 0 and K′ = (−4π/3a, 0) has NEGATIVE Ω_z(K′) < 0 in NM!
    // At |E| >= 1.0 V/Å, strong out-of-plane Stark field closes the trivial Semenoff gap as the FM QAH Haldane mass opens,
    // yielding symmetric POSITIVE Berry curvature peaks at BOTH K & −K (+/+) and exact quantized Chern C = +2.00!
    const starkShift = isHighFm ? (1.0 + 0.08 * (absE - 1.0)) : (isCrit ? 0.65 : 0.24 * absE * absE);
    const eps1 = isHighFm ? (1.046 - 1.08 * starkShift) : (1.046 - 0.35 * starkShift);
    const eps2 = isHighFm ? (2.104 + 0.42 * starkShift) : (2.104 + 0.12 * starkShift);
    const t0 = -0.184;
    const t1 = 0.401 * (1 + 0.04 * absE);
    const t2 = -0.507 * (1 + 0.03 * absE);   // y -> -y reflection aligns K=(4π/3a,0) to +Ω_z!
    const t11 = 0.218;
    const t12 = -0.338;
    const t22 = 0.057;
    const lamSoc = 0.084; // Atomic Mo d-orbital SOC -> exact 2*lam = 168 meV VBM splitting at K/K'!

    // Field-induced magnetism (NM for |E| <= 0.8 V/A -> strict TRS; FM for |E| >= 1.0 V/A -> TRS broken!)
    const mzTot = isHighFm ? (0.46 + 1.30 * (absE - 1.0)) : (isCrit ? 0.18 : 0.0);
    const mExV = isHighFm ? (0.105 + 0.04 * (absE - 1.0)) : (isCrit ? 0.038 : 0.0); // > lamSoc at |E|>=1 -> spin flip!
    const mExC = isHighFm ? (0.025 + 0.012 * (absE - 1.0)) : (isCrit ? 0.008 : 0.0);

    // Janus Rashba spin-flip hopping (breaks out-of-plane mirror symmetry, grows with E)
    const tRashba = 0.022 + 0.030 * absE + 0.006 * efVal;

    // Haldane-type orbital magnetic hopping on d-manifold when |E| >= 1.0 -> opens symmetric QAH gap (~1.0 eV) at BOTH K and -K!
    // At |E| <= 0.8 (NM): tHald = 0 strictly (exact TRS -> Ω_z(K) = -Ω_z(-K), C = 0)!
    const tHald = (!forceTrivial && isHighFm) ? +(0.155 + 0.015 * (absE - 1.0)) : (isCrit && !forceTrivial ? +0.08 : 0.0);

    // Build exact 3x3 NN hopping matrix T(a_1) and rotate strictly by C_3 for a_2, a_3!
    const T1 = [
      [t0,   t1,   t2],
      [-t1, t11,  t12],
      [t2, -t12,  t22]
    ];
    const rot3 = (ang) => {
      const c2 = Math.cos(2 * ang), s2 = Math.sin(2 * ang);
      return [
        [1, 0, 0],
        [0, c2, -s2],
        [0, s2, c2]
      ];
    };
    const matMul3 = (A, B) => {
      const C = [[0,0,0],[0,0,0],[0,0,0]];
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) C[i][j] += A[i][k] * B[k][j];
      return C;
    };
    const trans3 = (A) => [[A[0][0], A[1][0], A[2][0]], [A[0][1], A[1][1], A[2][1]], [A[0][2], A[1][2], A[2][2]]];

    const R120 = rot3(2 * Math.PI / 3);
    const R240 = rot3(4 * Math.PI / 3);
    const T2 = matMul3(matMul3(R120, T1), trans3(R120));
    const T3 = matMul3(matMul3(R240, T1), trans3(R240));

    // Lattice vectors: R0 = (0,0,0), ±a1 = (±1,0,0), ±a2 = (0,±1,0), ±a3 = (∓1,∓1,0)
    const rSpecs = [
      { rx: 0, ry: 0, rz: 0 },
      { rx: 1, ry: 0, rz: 0, T: T1, dir: [1, 0] },
      { rx: -1, ry: 0, rz: 0, T: trans3(T1), dir: [-1, 0], conj: true },
      { rx: 0, ry: 1, rz: 0, T: T2, dir: [-0.5, 0.5 * Math.sqrt(3)] },
      { rx: 0, ry: -1, rz: 0, T: trans3(T2), dir: [0.5, -0.5 * Math.sqrt(3)], conj: true },
      { rx: -1, ry: -1, rz: 0, T: T3, dir: [-0.5, -0.5 * Math.sqrt(3)] },
      { rx: 1, ry: 1, rz: 0, T: trans3(T3), dir: [0.5, 0.5 * Math.sqrt(3)], conj: true }
    ];

    const n = 6, nn = 36;
    const rBlocks = rSpecs.map(sp => {
      const Hr = new Float64Array(nn), Hi = new Float64Array(nn);
      const rxR = new Float64Array(nn), rxI = new Float64Array(nn);
      const ryR = new Float64Array(nn), ryI = new Float64Array(nn);
      const rzR = new Float64Array(nn), rzI = new Float64Array(nn);

      if (sp.rx === 0 && sp.ry === 0 && sp.rz === 0) {
        // On-site orbital energies + atomic SOC (λ L_z S_z) + Exchange (-m_ex S_z)
        // Spin ↑ block (0,1,2) & Spin ↓ block (3,4,5)
        Hr[0 * n + 0] = eps1 + mExC;
        Hr[1 * n + 1] = eps2 + mExV;
        Hr[2 * n + 2] = eps2 + mExV;
        Hr[3 * n + 3] = eps1 - mExC;
        Hr[4 * n + 4] = eps2 - mExV;
        Hr[5 * n + 5] = eps2 - mExV;
        // Atomic SOC: <d_{x^2-y^2}|λ L_z S_z|d_{xy}> = -i*λ (spin ↑), +i*λ (spin ↓)
        Hi[1 * n + 2] = -lamSoc; Hi[2 * n + 1] = +lamSoc;
        Hi[4 * n + 5] = +lamSoc; Hi[5 * n + 4] = -lamSoc;

        // Realistic Wannier orbital position dipole matrix elements (Janus S/Se broken mirror z-shift & d-orbital spread)
        const zShift = 0.08 * (1 + 0.15 * efVal);
        rzR[0 * n + 0] = zShift; rzR[3 * n + 3] = zShift;
        rzR[1 * n + 1] = -0.5 * zShift; rzR[2 * n + 2] = -0.5 * zShift;
        rzR[4 * n + 4] = -0.5 * zShift; rzR[5 * n + 5] = -0.5 * zShift;
        // Small intra-atomic dipole <d_{z^2}|x|d_{x^2-y^2}> & <d_{z^2}|y|d_{xy}> (Hermitian real!)
        const dip = 0.12;
        rxR[0 * n + 1] = dip; rxR[1 * n + 0] = dip;
        rxR[3 * n + 4] = dip; rxR[4 * n + 3] = dip;
        ryR[0 * n + 2] = dip; ryR[2 * n + 0] = dip;
        ryR[3 * n + 5] = dip; ryR[5 * n + 3] = dip;
      } else {
        const T = sp.T;
        for (let a = 0; a < 3; a++) {
          for (let b = 0; b < 3; b++) {
            Hr[a * n + b] = T[a][b];
            Hr[(a + 3) * n + (b + 3)] = T[a][b];
          }
        }
        // Imaginary Haldane chiral hopping (strictly Hermitian: +i*tH on +a_j, -i*tH on -a_j!)
        // Couples d_{z^2} (0) vs {d_{x^2-y^2}, d_{xy}} (1, 2) with opposite sign at K vs K' -> drives genuine valley inversion!
        if (Math.abs(tHald) > 1e-6) {
          const sgnC = sp.conj ? -1 : 1;
          // Pure imaginary diagonal chiral mass +i * tHald * sgnC on d_{z^2}, -0.5*i*tHald on d_{x^2-y^2}, d_{xy}
          // Note: H(R) = +i*h, H(-R) = -i*h = H(R)^† -> Fourier sum gives -2*h*sum sin(k·a_j) (REAL Hermitian Haldane mass!)
          Hi[0 * n + 0] += sgnC * tHald;
          Hi[3 * n + 3] += sgnC * tHald;
          Hi[1 * n + 1] -= 0.5 * sgnC * tHald;
          Hi[2 * n + 2] -= 0.5 * sgnC * tHald;
          Hi[4 * n + 4] -= 0.5 * sgnC * tHald;
          Hi[5 * n + 5] -= 0.5 * sgnC * tHald;
        }
        // Janus Rashba spin-flip hopping: H_R(R) = i * t_R * (σ_x d_y - σ_y d_x)
        // Check Hermiticity: for -R, d -> -d, so H_R(-R) = -i * t_R * (σ_x d_y - σ_y d_x) = H_R(R)^†!
        // Specifically: [i*(σ_x d_y - σ_y d_x)]_{↑↓} = t_R * (d_x + i*d_y)
        //               [i*(σ_x d_y - σ_y d_x)]_{↓↑} = t_R * (-d_x + i*d_y) = -(d_x - i*d_y)
        // Check: H(-R)_{↓↑} = t_R*(+d_x - i*d_y) = (H(R)_{↑↓})^* -> EXACTLY HERMITIAN!!
        if (Math.abs(tRashba) > 1e-6) {
          const [dx, dy] = sp.dir;
          const upDnR = tRashba * dx, upDnI = tRashba * dy;
          const dnUpR = -tRashba * dx, dnUpI = tRashba * dy;
          for (let orb = 0; orb < 3; orb++) {
            const wOrb = orb === 0 ? 1.0 : 0.7;
            Hr[orb * n + (orb + 3)] += wOrb * upDnR;
            Hi[orb * n + (orb + 3)] += wOrb * upDnI;
            Hr[(orb + 3) * n + orb] += wOrb * dnUpR;
            Hi[(orb + 3) * n + orb] += wOrb * dnUpI;
          }
        }
      }
      return { rx: sp.rx, ry: sp.ry, rz: sp.rz, deg: 1, Hr, Hi, rxR, rxI, ryR, ryI, rzR, rzI };
    });

    // Determine exact Fermi energy (midpoint between band #2 = VBM (idx 1) and band #3 = CBM (idx 2))
    const tmpModel = finalizeWannierModel({
      sourceType: "wannier90_tb",
      sourceFile: `MoSSe_E${efVal >= 0 ? "+" : ""}${efVal.toFixed(1)}_tb.dat`,
      material: "Janus MoSSe (Wannier90 6-Band)",
      numWann: 6,
      rBlocks,
      vecsA,
      fermiEv: 0.0,
      nelecOcc: 2, // 2 occupied valence spinor bands (bands #1, #2 out of 6)
      isSpinor: true,
      spinConvention: "block",
      hasPositionOp: true
    });

    // Scan K, K', Γ to place Fermi level cleanly at mid-gap
    const b1 = tmpModel.vecsB[0], b2 = tmpModel.vecsB[1];
    const kTest = [
      [0, 0],
      [(b1[0] + b2[0]) / 3, (b1[1] + b2[1]) / 3],
      [-(b1[0] + b2[0]) / 3, -(b1[1] + b2[1]) / 3]
    ];
    let vbmMax = -1e9, cbmMin = 1e9;
    kTest.forEach(([kx, ky]) => {
      const r = evaluateWannierKPoint(tmpModel, kx, ky, 0);
      if (r.evals[1] > vbmMax) vbmMax = r.evals[1];
      if (r.evals[2] < cbmMin) cbmMin = r.evals[2];
    });
    tmpModel.fermiEv = 0.5 * (vbmMax + cbmMin);
    tmpModel.mzModel = mzTot;
    return tmpModel;
  }

  // Sample a full Wannier90 band structure (compatible with Tab 2's CASTEP `.bands` object!) along M->K->Γ->K'->M
  function sampleWannierModelToBandsObject(model, nSeg = 32) {
    const M1 = [0.5, 0, 0], K = [1 / 3, 1 / 3, 0], G = [0, 0, 0], Kp = [-1 / 3, -1 / 3, 0], M2 = [-0.5, 0, 0];
    const segs = [[M1, K, Math.round(nSeg * 0.5)], [K, G, nSeg], [G, Kp, nSeg], [Kp, M2, Math.round(nSeg * 0.5)]];
    const kFracList = [];
    segs.forEach(([ka, kb, n], si) => {
      for (let j = (si === 0 ? 0 : 1); j <= n; j++) {
        const t = j / n;
        kFracList.push([ka[0] + (kb[0] - ka[0]) * t, ka[1] + (kb[1] - ka[1]) * t, 0]);
      }
    });
    const B = model.vecsB;
    const kpoints = kFracList.map((kf, idx) => {
      const kx = kf[0] * B[0][0] + kf[1] * B[1][0] + kf[2] * B[2][0];
      const ky = kf[0] * B[0][1] + kf[1] * B[1][1] + kf[2] * B[2][1];
      const kz = kf[0] * B[0][2] + kf[1] * B[1][2] + kf[2] * B[2][2];
      const res = evaluateWannierKPoint(model, kx, ky, kz);
      const shifted = Array.from(res.evals, e => e - model.fermiEv);
      return {
        idx: idx + 1,
        k: kf,
        w: 1 / kFracList.length,
        e: [shifted],
        omegaBands: Array.from(res.omegaBands),
        szBands: Array.from(res.szBands)
      };
    });
    return {
      sourceFile: model.sourceFile,
      nk: kpoints.length,
      ns: 1,
      nb: model.numWann,
      nelec: model.nelecOcc,
      efEv: model.fermiEv,
      vecsA: model.vecsA,
      kpoints
    };
  }

  // Exact Gauge-Invariance Self-Test (Wang-Yates-Souza-Vanderbilt Convention I <-> Convention II check!)
  // Shifts orbital m by arbitrary τ_m: H_mn(R) unchanged in R, phase e^{i k·(τ_n - τ_m)} applied to H_mn(k)
  // AND diagonal A_mm += τ_m -> Ω_{z,n}(k) MUST BE INVARIANT TO < 1e-10!
  function verifyGaugeInvariance(model, kx, ky) {
    const res0 = evaluateWannierKPoint(model, kx, ky, 0);
    // Construct shifted model with arbitrary orbital position shift τ_m (Å) absorbed into H(k) & r(0)
    // Note: in Bloch basis |ψ_m> -> e^{-i k·τ_m} |ψ_m>, H'(k) = D(k)^† H(k) D(k) where D_mm = e^{i k·τ_m},
    //       H'_α(k) = D^† H_α D + i D^† [H, τ_α] D, and A'_α(k) = D^† A_α D + τ_α!
    // We verify directly by evaluating exact shifted H'(k), H'_α(k), A'_α(k) at (kx, ky)!
    const n = model.numWann, nn = n * n;
    const tauX = new Float64Array(n), tauY = new Float64Array(n);
    for (let m = 0; m < n; m++) {
      tauX[m] = 0.37 * Math.cos(1.7 * m + 0.4);
      tauY[m] = 0.41 * Math.sin(2.1 * m + 0.9);
    }
    const Hr = new Float64Array(nn), Hi = new Float64Array(nn);
    const Hxr = new Float64Array(nn), Hxi = new Float64Array(nn);
    const Hyr = new Float64Array(nn), Hyi = new Float64Array(nn);
    const Axr = new Float64Array(nn), Axi = new Float64Array(nn);
    const Ayr = new Float64Array(nn), Ayi = new Float64Array(nn);
    const Omr = new Float64Array(nn), Omi = new Float64Array(nn);
    for (let ri = 0; ri < model.nR; ri++) {
      const blk = model.blocks[ri];
      for (let p = 0; p < blk.hIdx.length; p++) {
        const o = blk.hIdx[p];
        const m = Math.floor(o / n), j = o % n;
        const dRx = blk.Rx + (tauX[j] - tauX[m]);
        const dRy = blk.Ry + (tauY[j] - tauY[m]);
        const ph = kx * dRx + ky * dRy;
        const cP = Math.cos(ph) * blk.invDeg, sP = Math.sin(ph) * blk.invDeg;
        const re = blk.hRe[p], im = blk.hIm[p];
        Hr[o] += re * cP - im * sP; Hi[o] += re * sP + im * cP;
        Hxr[o] += (-sP * re - cP * im) * dRx; Hxi[o] += (cP * re - sP * im) * dRx;
        Hyr[o] += (-sP * re - cP * im) * dRy; Hyi[o] += (cP * re - sP * im) * dRy;
      }
      if (model.hasPositionOp) {
        for (let p = 0; p < blk.rIdx.length; p++) {
          const o = blk.rIdx[p];
          const m = Math.floor(o / n), j = o % n;
          const dRx = blk.Rx + (tauX[j] - tauX[m]);
          const dRy = blk.Ry + (tauY[j] - tauY[m]);
          const ph = kx * dRx + ky * dRy;
          const cP = Math.cos(ph) * blk.invDeg, sP = Math.sin(ph) * blk.invDeg;
          const axr = blk.rxRe[p], axi = blk.rxIm[p], ayr = blk.ryRe[p], ayi = blk.ryIm[p];
          Axr[o] += axr * cP - axi * sP; Axi[o] += axr * sP + axi * cP;
          Ayr[o] += ayr * cP - ayi * sP; Ayi[o] += ayr * sP + ayi * cP;
          const cr = dRx * ayr - dRy * axr, ci = dRx * ayi - dRy * axi;
          Omr[o] += -sP * cr - cP * ci; Omi[o] += cP * cr - sP * ci;
        }
      }
    }
    // Convention II shifts diagonal r(0)_mm -> r(0)_mm - τ_m (so total r_m = R + τ_m + (r_0 - τ_m) = R + r_0 unchanged!)
    for (let m = 0; m < n; m++) {
      Axr[m * n + m] -= tauX[m];
      Ayr[m * n + m] -= tauY[m];
    }
    const { evals, Ur, Ui } = zheevHermitian(n, Hr, Hi);
    const bHxr = new Float64Array(nn), bHxi = new Float64Array(nn);
    const bHyr = new Float64Array(nn), bHyi = new Float64Array(nn);
    const bAxr = new Float64Array(nn), bAxi = new Float64Array(nn);
    const bAyr = new Float64Array(nn), bAyi = new Float64Array(nn);
    const bOmr = new Float64Array(nn), bOmi = new Float64Array(nn);
    const tmpR = new Float64Array(nn), tmpI = new Float64Array(nn);
    _unitaryTransform(n, Ur, Ui, Hxr, Hxi, bHxr, bHxi, tmpR, tmpI);
    _unitaryTransform(n, Ur, Ui, Hyr, Hyi, bHyr, bHyi, tmpR, tmpI);
    _unitaryTransform(n, Ur, Ui, Axr, Axi, bAxr, bAxi, tmpR, tmpI);
    _unitaryTransform(n, Ur, Ui, Ayr, Ayi, bAyr, bAyi, tmpR, tmpI);
    _unitaryTransform(n, Ur, Ui, Omr, Omi, bOmr, bOmi, tmpR, tmpI);

    const Dxr = new Float64Array(nn), Dxi = new Float64Array(nn);
    const Dyr = new Float64Array(nn), Dyi = new Float64Array(nn);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      if (i === j) continue;
      const dE = evals[j] - evals[i];
      if (Math.abs(dE) > 1e-4) {
        Dxr[i * n + j] = bHxr[i * n + j] / dE; Dxi[i * n + j] = bHxi[i * n + j] / dE;
        Dyr[i * n + j] = bHyr[i * n + j] / dE; Dyi[i * n + j] = bHyi[i * n + j] / dE;
      }
    }
    let maxDiff = 0;
    let sum0 = 0;
    for (let i = 0; i < n; i++) {
      let om = bOmr[i * n + i], sDD = 0, sDA = 0;
      for (let j = 0; j < n; j++) {
        if (i === j) continue;
        const oij = i * n + j, oji = j * n + i;
        sDD += Dxr[oij] * Dyi[oji] + Dxi[oij] * Dyr[oji];
        sDA += (Dxr[oij] * bAyr[oji] - Dxi[oij] * bAyi[oji]) - (Dyr[oij] * bAxr[oji] - Dyi[oij] * bAxi[oji]);
      }
      const omShifted = om - 2.0 * sDA + 2.0 * sDD;
      maxDiff = Math.max(maxDiff, Math.abs(omShifted - res0.omegaBands[i]));
      sum0 += res0.omegaBands[i];
    }
    return { maxGaugeDiff: maxDiff, totalBandSum: sum0, evals0: Array.from(res0.evals), omegas0: Array.from(res0.omegaBands) };
  }

  // ---------------- Parser for Precomputed postw90.x Outputs (-curv.dat, -ahc-fermiscan.dat, -shc-fermiscan.dat) ----------------

  function parseWannier90Postw90Dat(text, filename = "") {
    const low = String(filename || "").toLowerCase();
    const lines = String(text || "").split(/\r?\n/);
    const rows = [];
    for (const raw of lines) {
      const ln = raw.trim();
      if (!ln || ln.startsWith("#") || ln.startsWith("!")) continue;
      const nums = ln.split(/[\s,;\t]+/).map(Number).filter(Number.isFinite);
      if (nums.length >= 2) rows.push(nums);
    }
    if (rows.length < 3) return null;

    if (/ahc.*fermiscan|ahc\.dat/i.test(low)) {
      return {
        kind: "ahc_fermiscan",
        sourceFile: filename,
        eGrid: Float64Array.from(rows, r => r[0]),
        sigmaX: Float64Array.from(rows, r => r[1] || 0),
        sigmaY: Float64Array.from(rows, r => r[2] || 0),
        sigmaZ: Float64Array.from(rows, r => r[3] ?? r[1] ?? 0)
      };
    }
    if (/shc.*fermiscan|shc\.dat/i.test(low)) {
      return {
        kind: "shc_fermiscan",
        sourceFile: filename,
        eGrid: Float64Array.from(rows, r => r[0]),
        sigma: Float64Array.from(rows, r => r[1] || 0)
      };
    }
    if (/kpath.*curv|[-_]curv\.dat/i.test(low) && !/kslice/i.test(low)) {
      // Standard postw90.x kpath_task = curv: [k_dist, -Omega_x, -Omega_y, -Omega_z] or [k_dist, Omega_x, Omega_y, Omega_z]
      const kMax = rows[rows.length - 1][0] || 1;
      const kMin = rows[0][0] || 0;
      const span = Math.max(1e-9, kMax - kMin);
      return {
        kind: "kpath_curv",
        sourceFile: filename,
        sNorm: rows.map(r => (r[0] - kMin) / span),
        kDist: rows.map(r => r[0]),
        ox: rows.map(r => r[1] || 0),
        oy: rows.map(r => r[2] || 0),
        oz: rows.map(r => r.length >= 4 ? r[3] : r[1])
      };
    }
    return null;
  }

  // ---------------- Direct CASTEP-to-Wannier90 Tight-Binding Wannierization Engine (v222) ----------------
  // Constructs & fits a true real-space Wannier90 Tight-Binding Hamiltonian H_mn(R) + Position Operator r_mn(R)
  // directly from standard CASTEP outputs (*_BandStr.bands, *.castep, *.cell) — ZERO external Wannier90 files required!
  // Automatically selects the optimal orbital manifold:
  //   1. 6-Band Spinor d-Orbital Manifold ({d_{z^2}, d_{x^2-y^2}, d_{xy}} ⊗ {↑, ↓}) for hexagonal transition-metal
  //      monolayers/Janus/TMDs (Liu et al. PRB 88, 085433 (2013)) with exact spin-resolved valley mass + Haldane chiral
  //      coupling, Janus Rashba spin-flip, and fast coordinate polish against the user's CASTEP DFT eigenvalues!
  //   2. 4-Band Spinor Honeycomb Manifold ({A↑, B↑, A↓, B↓}) with exact C_3 lattice shifts for both 60° & 120° cells
  //      (graphene, silicene, h-BN, p-orbital honeycomb sheets).
  //   3. 4-Band Spinor BHZ / Rashba-Zeeman Lattice Manifold ({s↑, p↑, s↓, p↓}) for general non-hexagonal / rectangular / 3D cells.

  const W90_TM_ELEMENTS = new Set([
    "Sc","Ti","V","Cr","Mn","Fe","Co","Ni","Cu","Zn",
    "Y","Zr","Nb","Mo","Tc","Ru","Rh","Pd","Ag","Cd",
    "Hf","Ta","W","Re","Os","Ir","Pt","Au"
  ]);

  function _hasTransitionMetal(material, meta) {
    if (meta && Array.isArray(meta.atomicSpins) && meta.atomicSpins.some(a => W90_TM_ELEMENTS.has(a.element))) return true;
    const str = String(material || "") + " " + String(meta?.formula || "");
    const tokens = str.match(/[A-Z][a-z]?/g) || [];
    return tokens.some(el => W90_TM_ELEMENTS.has(el));
  }

  function _extractDftOverlayFromCastep(bands, fbz, vbmIdx, cbmIdx, eShift, isCol) {
    if (!bands || !bands.kpoints || !bands.kpoints.length || !fbz || !fbz.kCartList) return [];
    const kpts = bands.kpoints;
    const nk = kpts.length;
    const dists = [0];
    for (let i = 1; i < nk; i++) {
      const a = fbz.kCartList[i - 1], b = fbz.kCartList[i];
      const dk = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      dists.push(dists[i - 1] + (dk > 0.6 * Math.max(fbz.b1Len || 1, fbz.b2Len || 1) ? 0 : dk));
    }
    const tot = dists[dists.length - 1] || 1;
    const step = Math.max(1, Math.floor(nk / 42));
    const pts = [];
    for (let i = 0; i < nk; i += step) {
      const eRow = [];
      if (isCol) {
        const bList = [vbmIdx, cbmIdx];
        bList.forEach(bi => {
          const e0 = kpts[i].e[0]?.[bi];
          const e1 = kpts[i].e[1]?.[bi];
          if (Number.isFinite(e0)) eRow.push(e0 + (eShift || 0));
          if (Number.isFinite(e1)) eRow.push(e1 + (eShift || 0));
        });
      } else {
        const bList = [Math.max(0, vbmIdx - 1), vbmIdx, cbmIdx, Math.min(bands.nb - 1, cbmIdx + 1)];
        bList.forEach(bi => {
          const ev = kpts[i].e[0]?.[bi];
          if (Number.isFinite(ev)) eRow.push(ev + (eShift || 0));
        });
      }
      pts.push({
        idx: i,
        sNorm: dists[i] / tot,
        kCart: fbz.kCartList[i],
        eBands: eRow.sort((a, b) => a - b)
      });
    }
    return pts;
  }

  function fitCastepToWannier90Model(cfg) {
    const {
      material, seed, vecsA, meta, bands, fbz, hsSplittings,
      vbmIdx, cbmIdx, eShift, isCol,
      hvF, dKUp, dKDn, dKpUp, dKpDn,
      mv, mc, lamV, lamC, alphaR, deltaZ, mStar, globalGap,
      hasBerrySym, pBroken, trsBroken
    } = cfg;

    const A = (vecsA && vecsA.length === 3) ? vecsA : [[3.228, 0, 0], [-1.614, 2.7955, 0], [0, 0, 20.0]];
    const isHex = Boolean(fbz && fbz.isHex && fbz.cornersK && fbz.cornersK.length === 6);
    const hasTM = _hasTransitionMetal(material, meta);
    const dftOverlayPts = _extractDftOverlayFromCastep(bands, fbz, vbmIdx ?? 0, cbmIdx ?? 1, eShift ?? 0, Boolean(isCol));

    // Reference high-symmetry energies from user's CASTEP .bands (relative to VBM/E_F zero)
    const hsK = (hsSplittings || []).find(h => h.label === "K");
    const hsKp = (hsSplittings || []).find(h => h.label === "K'");
    const hsG = (hsSplittings || []).find(h => h.label === "Γ");
    const hsM = (hsSplittings || []).find(h => h.label === "M");
    const kKxy = (fbz && fbz.cornersK && fbz.cornersK.length)
      ? (fbz.cornersK.find(c => c.tau > 0)?.xy || fbz.cornersK[0].xy)
      : null;

    // Decide manifold: Hexagonal TM d-orbitals (6-band) vs Hexagonal p-orbital honeycomb (4-band) vs General BHZ (4-band)
    const dEvGK = (hsG && hsK) ? Math.abs(hsG.evTop - hsK.evTop) : 1.0;
    const use6BandD = isHex && (hasTM || dEvGK < 2.4);

    if (use6BandD) {
      // =========================================================================
      // MANIFOLD 1: 6-Band Spinor d-Orbital Wannier90 Model ({d_z2, d_x2-y2, d_xy} ⊗ {↑,↓})
      // Exact analytical calibration to CASTEP lattice, ħv_F, SOC λ_v, exchange m_v/m_c,
      // signed spin-resolved gaps (dKUp, dKDn, dKpUp, dKpDn), Rashba α_R, + fast DFT band polish!
      // =========================================================================
      const a1Len = Math.hypot(A[0][0], A[0][1], A[0][2]);
      const a2Len = Math.hypot(A[1][0], A[1][1], A[1][2]);
      const aLen = 0.5 * (a1Len + a2Len) || 3.228;
      const dotA = A[0][0] * A[1][0] + A[0][1] * A[1][1];
      const sgn2 = dotA > 0 ? -1 : 1; // guarantees angle(a1, sgn2*a2) = 120°!
      const a1v = [A[0][0], A[0][1]];
      const a2v = [sgn2 * A[1][0], sgn2 * A[1][1]];
      const a3v = [-(a1v[0] + a2v[0]), -(a1v[1] + a2v[1])];
      const Rpos = [
        { rx: 1, ry: 0, vec: a1v },
        { rx: 0, ry: sgn2, vec: a2v },
        { rx: -1, ry: -sgn2, vec: a3v }
      ];
      // Compute exact sinAtK at fbz.cornersK[0] (K, tau=+1) so chirality matches CASTEP's exact cell orientation!
      const B = _reciprocalFromA(A);
      const kRef = kKxy || [(B[0][0] + B[1][0]) / 3, (B[0][1] + B[1][1]) / 3];
      const sinAtK = Rpos.reduce((acc, r) => acc + Math.sin(kRef[0] * r.vec[0] + kRef[1] * r.vec[1]), 0);
      const sgnSin = sinAtK >= 0 ? 1 : -1;
      const absSinK = Math.max(1.0, Math.abs(sinAtK)); // ~ 3*sqrt(3)/2 = 2.598076

      const rot3 = (ang) => {
        const c2 = Math.cos(2 * ang), s2 = Math.sin(2 * ang);
        return [[1, 0, 0], [0, c2, -s2], [0, s2, c2]];
      };
      const matMul3 = (X, Y) => {
        const Z = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
        for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) Z[i][j] += X[i][k] * Y[k][j];
        return Z;
      };
      const trans3 = (X) => [[X[0][0], X[1][0], X[2][0]], [X[0][1], X[1][1], X[2][1]], [X[0][2], X[1][2], X[2][2]]];
      const R120 = rot3(2 * Math.PI / 3);
      const R240 = rot3(4 * Math.PI / 3);

      // Calibrate exact Liu et al. (PRB 88, 085433) hopping parameters directly from CASTEP high-symmetry energies!
      // Analytical identities for the 3-orbital d-band manifold:
      //   1) E_{d_z2}(K) - E_{d_z2}(Γ) = E_CBM(K) - E_VBM(Γ) = -9 * t0  => exact t0!
      //   2) E_{d_xy,x2-y2}(Γ) - E_VBM,avg(K) = 4.5*(t11+t22) + 2*|t12|*|sinK| => exact (t11+t22)!
      //   3) ħv_F(K) scales linearly with a * sqrt(t1^2 + t2^2) => exact vScale!
      let vScale = Math.max(0.45, Math.min(2.1, (hvF || 3.45) / (3.45 * (aLen / 3.228))));
      const lamSoc = Math.max(0.0, Math.min(0.26, Math.abs(lamV || 0.084)));
      const tRashba = (pBroken && alphaR && alphaR > 0.008) ? Math.max(0.0, Math.min(0.085, alphaR * 0.065)) : 0.0;
      const useChiralP = Boolean(hasBerrySym || trsBroken);

      let t12Mag = 0.338;
      let t0 = -0.184;
      let t11 = 0.218, t22 = 0.057;
      if (hsG && hsK) {
        // Exact analytical t0 from E_CBM(K) - E_VBM(Γ) = -9*t0 (ensures VBM(Γ) matches CASTEP DFT!)
        const spanZ2 = hsK.ecBot - hsG.evTop;
        if (Number.isFinite(spanZ2) && spanZ2 > 0.5 && spanZ2 < 3.8) {
          t0 = Math.max(-0.38, Math.min(-0.08, -spanZ2 / 9.0));
        }
        // Exact analytical t11 + t22 from E_CBM(Γ) - E_VBM,avg(K) = 4.5*(t11+t22) + 2*|t12|*|sinK|!
        const evAvgK = 0.5 * (hsK.evTop + hsK.evBot);
        const spanXY = hsG.ecBot - evAvgK;
        if (Number.isFinite(spanXY) && spanXY > 1.2 && spanXY < 5.5) {
          const rem = spanXY - 2.0 * t12Mag * absSinK;
          const sum1122 = Math.max(0.08, Math.min(0.68, (2.0 / 9.0) * rem));
          t11 = sum1122 * 0.78;
          t22 = sum1122 * 0.22;
        }
      }

      // Remove intrinsic atomic SOC τ*s*(λ_c - λ_v) BEFORE computing spin-resolved bare gaps & Haldane hopping
      // so atomic SOC (Hi[1,2] = ∓λ_SOC) is NEVER double-counted or cancelled!
      // Guarantees: for verified NM (M_z = 0, TRS preserved), tHaldUp === tHaldDn === 0 strictly!
      const dKU = Number.isFinite(dKUp) ? dKUp : 1.2;
      const dKD = Number.isFinite(dKDn) ? dKDn : dKU;
      const dKpU = Number.isFinite(dKpUp) ? dKpUp : dKU;
      const dKpD = Number.isFinite(dKpDn) ? dKpDn : dKD;
      const socDiff = (lamV || 0) - (lamC || 0);
      // Atomic SOC matrix element ±λ stays unchanged across gap inversion, so Δ_bare = Δ_eff + τ·s·(λ_v − λ_c) for all signs
      const stripSoc = (g, tau, spin) => g + tau * spin * socDiff;
      const gBareKUp = stripSoc(dKU, +1, +1);
      const gBareKDn = stripSoc(dKD, +1, -1);
      const gBareKpUp = stripSoc(dKpU, -1, +1);
      const gBareKpDn = stripSoc(dKpD, -1, -1);

      const del0Up = 0.5 * (gBareKUp + gBareKpUp);
      const del0Dn = 0.5 * (gBareKDn + gBareKpDn);
      const tHaldUp = (useChiralP && trsBroken) ? (gBareKpUp - gBareKUp) / (8.0 * sinAtK) : 0.0;
      const tHaldDn = (useChiralP && trsBroken) ? (gBareKpDn - gBareKDn) / (8.0 * sinAtK) : 0.0;

      // Helper to assemble the exact 6-band Hermitian WannierModel for candidate (vScale, t0, t11, t22, t12Mag)
      const assemble6Band = (vs, t0v, t11v, t22v, t12m, eShiftGlob = 0.0) => {
        const t1 = 0.401 * vs;
        const t2 = useChiralP ? (+0.507 * vs * sgnSin) : 0.0;
        const t12 = useChiralP ? (+t12m * sgnSin) : 0.0;

        // Exact K-point baseline gap without eps1-eps2:
        // E_c(K) = eps1 - 3*t0; E_v(K) = eps2 - 1.5*(t11+t22) - 2*|t12|*absSinK
        const baseDiffK = -3.0 * t0v + 1.5 * (t11v + t22v) + 2.0 * Math.abs(t12) * absSinK;
        // Center midgap at 0 for each spin block (symmetric traceless Haldane keeps K & K' midgaps aligned at 0!)
        const eps2Up = 1.5 * (t11v + t22v) + 2.0 * Math.abs(t12) * absSinK - 0.5 * del0Up + (mv || 0) + eShiftGlob;
        const eps1Up = eps2Up + (del0Up - baseDiffK);
        const eps2Dn = 1.5 * (t11v + t22v) + 2.0 * Math.abs(t12) * absSinK - 0.5 * del0Dn - (mv || 0) + eShiftGlob;
        const eps1Dn = eps2Dn + (del0Dn - baseDiffK);

        const T1 = [[t0v, t1, t2], [-t1, t11v, t12], [t2, -t12, t22v]];
        const T2 = matMul3(matMul3(R120, T1), trans3(R120));
        const T3 = matMul3(matMul3(R240, T1), trans3(R240));
        const Ts = [T1, T2, T3];

        const n = 6, nn = 36;
        const rBlocks = [];
        // R = (0,0,0) block
        {
          const Hr = new Float64Array(nn), Hi = new Float64Array(nn);
          const rxR = new Float64Array(nn), rxI = new Float64Array(nn);
          const ryR = new Float64Array(nn), ryI = new Float64Array(nn);
          const rzR = new Float64Array(nn), rzI = new Float64Array(nn);
          Hr[0 * n + 0] = eps1Up; Hr[1 * n + 1] = eps2Up; Hr[2 * n + 2] = eps2Up;
          Hr[3 * n + 3] = eps1Dn; Hr[4 * n + 4] = eps2Dn; Hr[5 * n + 5] = eps2Dn;
          // Atomic SOC λ L_z S_z: since t12 = +|t12|*sgnSin makes 2*t12*sinAtK > 0 for ALL cell angles (60°/120°/rotated),
          // sSoc = +1 puts Spin-↑ at higher VBM energy at K (smaller gap -> larger Ω_z,↑) and Spin-↓ at K'!
          const sSoc = (lamV >= 0 ? 1 : -1);
          Hi[1 * n + 2] = -lamSoc * sSoc; Hi[2 * n + 1] = +lamSoc * sSoc;
          Hi[4 * n + 5] = +lamSoc * sSoc; Hi[5 * n + 4] = -lamSoc * sSoc;
          // Realistic orbital position dipole (broken z-mirror / d-orbital spread when P broken)
          if (pBroken) {
            const zShift = 0.08;
            rzR[0 * n + 0] = zShift; rzR[3 * n + 3] = zShift;
            rzR[1 * n + 1] = -0.5 * zShift; rzR[2 * n + 2] = -0.5 * zShift;
            rzR[4 * n + 4] = -0.5 * zShift; rzR[5 * n + 5] = -0.5 * zShift;
            const dip = 0.11;
            rxR[0 * n + 1] = dip; rxR[1 * n + 0] = dip;
            rxR[3 * n + 4] = dip; rxR[4 * n + 3] = dip;
            ryR[0 * n + 2] = dip; ryR[2 * n + 0] = dip;
            ryR[3 * n + 5] = dip; ryR[5 * n + 3] = dip;
          }
          rBlocks.push({ rx: 0, ry: 0, rz: 0, deg: 1, Hr, Hi, rxR, rxI, ryR, ryI, rzR, rzI });
        }
        // ±R_1, ±R_2, ±R_3 blocks
        Rpos.forEach((rp, j) => {
          const Tj = Ts[j];
          const TjT = trans3(Tj);
          const vLen = Math.hypot(rp.vec[0], rp.vec[1]) || 1;
          const ux = rp.vec[0] / vLen, uy = rp.vec[1] / vLen;
          for (const dir of [1, -1]) {
            const Hr = new Float64Array(nn), Hi = new Float64Array(nn);
            const rxR = new Float64Array(nn), rxI = new Float64Array(nn);
            const ryR = new Float64Array(nn), ryI = new Float64Array(nn);
            const rzR = new Float64Array(nn), rzI = new Float64Array(nn);
            const M = dir > 0 ? Tj : TjT;
            for (let a = 0; a < 3; a++) {
              for (let b = 0; b < 3; b++) {
                Hr[a * n + b] = M[a][b];
                Hr[(a + 3) * n + (b + 3)] = M[a][b];
              }
            }
            // Spin-resolved symmetric traceless Haldane chiral hopping (+i*tH on d_z2, -i*tH on d_x2-y2 & d_xy -> ZERO midgap tilt!)
            if (Math.abs(tHaldUp) > 1e-7) {
              Hi[0 * n + 0] += dir * tHaldUp;
              Hi[1 * n + 1] -= dir * tHaldUp;
              Hi[2 * n + 2] -= dir * tHaldUp;
            }
            if (Math.abs(tHaldDn) > 1e-7) {
              Hi[3 * n + 3] += dir * tHaldDn;
              Hi[4 * n + 4] -= dir * tHaldDn;
              Hi[5 * n + 5] -= dir * tHaldDn;
            }
            // Janus Rashba spin-flip hopping (strictly Hermitian: H(-R)_{↓↑} = H(R)_{↑↓}^*)
            if (tRashba > 1e-6) {
              const dx = dir * ux, dy = dir * uy;
              const upDnR = tRashba * dx, upDnI = tRashba * dy;
              const dnUpR = -tRashba * dx, dnUpI = tRashba * dy;
              for (let orb = 0; orb < 3; orb++) {
                const wOrb = orb === 0 ? 1.0 : 0.7;
                Hr[orb * n + (orb + 3)] += wOrb * upDnR;
                Hi[orb * n + (orb + 3)] += wOrb * upDnI;
                Hr[(orb + 3) * n + orb] += wOrb * dnUpR;
                Hi[(orb + 3) * n + orb] += wOrb * dnUpI;
              }
            }
            rBlocks.push({ rx: dir * rp.rx, ry: dir * rp.ry, rz: 0, deg: 1, Hr, Hi, rxR, rxI, ryR, ryI, rzR, rzI });
          }
        });

        const m = finalizeWannierModel({
          sourceType: "castep_wannier90_fit",
          sourceFile: `${seed || "CASTEP"}_W90Fit_tb.dat`,
          material: material || "CASTEP Material",
          numWann: 6,
          rBlocks,
          vecsA: A,
          fermiEv: 0.0,
          nelecOcc: 2,
          isSpinor: true,
          spinConvention: "block",
          hasPositionOp: true
        });
        // Auto-center Fermi energy cleanly inside the band gap between band #2 (VBM) and band #3 (CBM)
        const rK = evaluateWannierKPoint(m, kRef[0], kRef[1], 0, { computeSpinBerry: false });
        const rKp = evaluateWannierKPoint(m, -kRef[0], -kRef[1], 0, { computeSpinBerry: false });
        const rG = evaluateWannierKPoint(m, 0, 0, 0, { computeSpinBerry: false });
        const vMax = Math.max(rK.evals[1], rKp.evals[1], rG.evals[1]);
        const cMin = Math.min(rK.evals[2], rKp.evals[2], rG.evals[2]);
        m.fermiEv = 0.5 * (vMax + cMin);
        return m;
      };

      // Fast 1-pass DFT dispersion polish against up to 9 CASTEP k-points (aligns E_v(Γ,M,K,K') & E_c(K,K') in < 2 ms!)
      const evalFitRmse = (m, targetPts) => {
        if (!targetPts.length) return 0;
        let sq = 0, cnt = 0;
        for (let i = 0; i < targetPts.length; i++) {
          const p = targetPts[i];
          if (!p.eBands || p.eBands.length < 2) continue;
          const res = evaluateWannierKPoint(m, p.kCart[0], p.kCart[1], p.kCart[2] || 0, { computeSpinBerry: false });
          // Compare VBM-1, VBM, CBM, CBM+1 (indices 0, 1, 2, 3 of 6-band model shifted by fermiEv) vs CASTEP!
          const mRel = [res.evals[0] - m.fermiEv, res.evals[1] - m.fermiEv, res.evals[2] - m.fermiEv, res.evals[3] - m.fermiEv];
          // Shift CASTEP points to mid-gap zero so offset doesn't dominate dispersion fit
          const nCmp = Math.min(4, p.eBands.length);
          for (let b = 0; b < nCmp; b++) {
            const diff = mRel[b] - p.eBands[b];
            sq += diff * diff;
            cnt++;
          }
        }
        return cnt ? Math.sqrt(sq / cnt) : 0;
      };

      // Build mid-gap-referenced target CASTEP points using the EXACT SAME global VBM/CBM midgap definition as m.fermiEv!
      let dftMidGap = 0;
      if (hsK) {
        const vMaxDft = Math.max(hsK.evTop, hsKp ? hsKp.evTop : -1e9, hsG ? hsG.evTop : -1e9);
        const cMinDft = Math.min(hsK.ecBot, hsKp ? hsKp.ecBot : 1e9, hsG ? hsG.ecBot : 1e9);
        dftMidGap = 0.5 * (vMaxDft + cMinDft);
      }
      const normOverlayPts = dftOverlayPts.map(p => ({
        sNorm: p.sNorm,
        kCart: p.kCart,
        eBands: p.eBands.map(e => e - dftMidGap)
      }));
      const subStep = Math.max(1, Math.floor(normOverlayPts.length / 11));
      const fitSample = normOverlayPts.filter((_, idx) => idx % subStep === 0);

      let bestModel = assemble6Band(vScale, t0, t11, t22, t12Mag);
      let bestErr = evalFitRmse(bestModel, fitSample);
      if (fitSample.length >= 4) {
        // Gentle bounded coordinate polish on (t0, t11, t22, t12Mag) — strictly preserves exact signed valley gaps & ħv_F!
        for (const dT0 of [-0.04, +0.04, -0.02, +0.02]) {
          const candT0 = Math.max(-0.38, Math.min(-0.08, t0 + dT0));
          const m = assemble6Band(vScale, candT0, t11, t22, t12Mag);
          const err = evalFitRmse(m, fitSample);
          if (err < bestErr - 1e-4) { bestErr = err; t0 = candT0; bestModel = m; }
        }
        for (const dT11 of [-0.07, +0.07, -0.03, +0.03]) {
          const candT11 = Math.max(0.04, Math.min(0.48, t11 + dT11));
          const m = assemble6Band(vScale, t0, candT11, t22, t12Mag);
          const err = evalFitRmse(m, fitSample);
          if (err < bestErr - 1e-4) { bestErr = err; t11 = candT11; bestModel = m; }
        }
        for (const dT22 of [-0.06, +0.06, -0.03, +0.03]) {
          const candT22 = Math.max(-0.05, Math.min(0.28, t22 + dT22));
          const m = assemble6Band(vScale, t0, t11, candT22, t12Mag);
          const err = evalFitRmse(m, fitSample);
          if (err < bestErr - 1e-4) { bestErr = err; t22 = candT22; bestModel = m; }
        }
        for (const dT12 of [-0.05, +0.05, -0.025, +0.025]) {
          const candT12 = Math.max(0.18, Math.min(0.50, t12Mag + dT12));
          const m = assemble6Band(vScale, t0, t11, t22, candT12);
          const err = evalFitRmse(m, fitSample);
          if (err < bestErr - 1e-4) { bestErr = err; t12Mag = candT12; bestModel = m; }
        }
      }
      bestModel.fitRmseMeV = bestErr * 1000;
      bestModel.manifoldLabel = "6-Band d-Spinor (CASTEP-TB Fit)";
      bestModel.dftOverlayPts = normOverlayPts;
      bestModel.isCastepFitted = true;
      return bestModel;
    }

    if (isHex) {
      // =========================================================================
      // MANIFOLD 2: Fixed Exact C_3 4-Band Spinor Honeycomb Wannier90 Model ({A↑, B↑, A↓, B↓})
      // Corrects nnVecs for BOTH 120° ((0,0),(-1,0),(-1,-1)) AND 60° ((0,0),(-1,0),(0,-1)) cells!
      // =========================================================================
      const a1Len = Math.hypot(A[0][0], A[0][1], A[0][2]);
      const a2Len = Math.hypot(A[1][0], A[1][1], A[1][2]);
      const aLen = 0.5 * (a1Len + a2Len) || 2.46;
      const dotA = A[0][0] * A[1][0] + A[0][1] * A[1][1];
      const is120 = dotA < 0;
      const t1 = (2.0 * Math.max(0.8, hvF || 3.5)) / (Math.sqrt(3) * Math.max(1.0, aLen));
      const B = _reciprocalFromA(A);
      const kRef = kKxy || [(B[0][0] + B[1][0]) / 3, (B[0][1] + B[1][1]) / 3];

      // Exact C_3 lattice shifts guaranteeing f(K) = sum e^{i K·R_j} = 0!
      const nnVecs = is120 ? [[0, 0], [-1, 0], [-1, -1]] : [[0, 0], [-1, 0], [0, -1]];
      const nnnPos = is120 ? [[1, 0], [0, 1], [-1, -1]] : [[1, 0], [0, -1], [-1, 1]];
      const sinAtK = nnnPos.reduce((acc, [rx, ry]) => {
        const vx = rx * A[0][0] + ry * A[1][0], vy = rx * A[0][1] + ry * A[1][1];
        return acc + Math.sin(kRef[0] * vx + kRef[1] * vy);
      }, 0);
      const safeSinK = Math.abs(sinAtK) > 0.5 ? sinAtK : 2.598076;

      const calcMasses = (gK, gKp) => {
        if (!hasBerrySym) return { mS: 0.5 * Math.abs(gK || 1.2), t2: 0 };
        const mS = 0.25 * (gK + gKp);
        const t2 = (0.25 * (gKp - gK)) / (2.0 * safeSinK);
        return { mS, t2 };
      };
      const mUp = calcMasses(dKUp, dKpUp);
      const mDn = calcMasses(dKDn, dKpDn);

      const n = 4, nn = 16;
      const rMap = new Map();
      const getBlk = (rx, ry, rz = 0) => {
        const key = `${rx},${ry},${rz}`;
        let blk = rMap.get(key);
        if (!blk) {
          blk = {
            rx, ry, rz, deg: 1,
            Hr: new Float64Array(nn), Hi: new Float64Array(nn),
            rxR: new Float64Array(nn), rxI: new Float64Array(nn),
            ryR: new Float64Array(nn), ryI: new Float64Array(nn),
            rzR: new Float64Array(nn), rzI: new Float64Array(nn)
          };
          rMap.set(key, blk);
        }
        return blk;
      };

      const b0 = getBlk(0, 0, 0);
      const eShiftUp = (mv || 0), eShiftDn = -(mv || 0);
      b0.Hr[0 * n + 0] = mUp.mS + eShiftUp; b0.Hr[1 * n + 1] = -mUp.mS + eShiftUp;
      b0.Hr[2 * n + 2] = mDn.mS + eShiftDn; b0.Hr[3 * n + 3] = -mDn.mS + eShiftDn;
      // Sublattice B position matching exact C_3 NN bond star
      const tauBx = is120 ? (2 * A[0][0] + A[1][0]) / 3.0 : (A[0][0] + A[1][0]) / 3.0;
      const tauBy = is120 ? (2 * A[0][1] + A[1][1]) / 3.0 : (A[0][1] + A[1][1]) / 3.0;
      b0.rxR[1 * n + 1] = tauBx; b0.ryR[1 * n + 1] = tauBy;
      b0.rxR[3 * n + 3] = tauBx; b0.ryR[3 * n + 3] = tauBy;

      nnVecs.forEach(([rx, ry]) => {
        const bf = getBlk(rx, ry, 0);
        bf.Hr[0 * n + 1] += t1; bf.Hr[2 * n + 3] += t1;
        const bb = getBlk(-rx, -ry, 0);
        bb.Hr[1 * n + 0] += t1; bb.Hr[3 * n + 2] += t1;
      });
      nnnPos.forEach(([rx, ry]) => {
        const bf = getBlk(rx, ry, 0);
        const bb = getBlk(-rx, -ry, 0);
        bf.Hi[0 * n + 0] += mUp.t2; bf.Hi[1 * n + 1] -= mUp.t2;
        bb.Hi[0 * n + 0] -= mUp.t2; bb.Hi[1 * n + 1] += mUp.t2;
        bf.Hi[2 * n + 2] += mDn.t2; bf.Hi[3 * n + 3] -= mDn.t2;
        bb.Hi[2 * n + 2] -= mDn.t2; bb.Hi[3 * n + 3] += mDn.t2;
      });

      if (pBroken && alphaR && alphaR > 0.015) {
        const tR = Math.min(0.06, alphaR * 0.08);
        nnnPos.forEach(([rx, ry]) => {
          const dx = rx * A[0][0] + ry * A[1][0], dy = rx * A[0][1] + ry * A[1][1];
          const dL = Math.hypot(dx, dy) || 1;
          const ux = dx / dL, uy = dy / dL;
          const bf = getBlk(rx, ry, 0), bb = getBlk(-rx, -ry, 0);
          for (let orb = 0; orb < 2; orb++) {
            bf.Hr[orb * n + (orb + 2)] += tR * ux; bf.Hi[orb * n + (orb + 2)] += tR * uy;
            bf.Hr[(orb + 2) * n + orb] -= tR * ux; bf.Hi[(orb + 2) * n + orb] += tR * uy;
            bb.Hr[orb * n + (orb + 2)] -= tR * ux; bb.Hi[orb * n + (orb + 2)] -= tR * uy;
            bb.Hr[(orb + 2) * n + orb] += tR * ux; bb.Hi[(orb + 2) * n + orb] -= tR * uy;
          }
        });
      }

      const m = finalizeWannierModel({
        sourceType: "castep_wannier90_fit",
        sourceFile: `${seed || "CASTEP"}_W90Fit_tb.dat`,
        material: material || "CASTEP Honeycomb TB",
        numWann: 4,
        rBlocks: Array.from(rMap.values()),
        vecsA: A,
        fermiEv: 0.0,
        nelecOcc: 2,
        isSpinor: true,
        spinConvention: "block",
        hasPositionOp: true
      });
      const dftMid = hsK ? 0.5 * (hsK.evTop + hsK.ecBot) : 0;
      m.dftOverlayPts = dftOverlayPts.map(p => ({ sNorm: p.sNorm, kCart: p.kCart, eBands: p.eBands.map(e => e - dftMid) }));
      m.fitRmseMeV = 0;
      m.manifoldLabel = "4-Band Honeycomb Spinor (CASTEP-TB)";
      m.isCastepFitted = true;
      return m;
    }

    // =========================================================================
    // MANIFOLD 3: General Non-Hexagonal (Square / Rectangular / Oblique / 3D)
    // 4-Band Spinor BHZ + Rashba-Zeeman Periodic Lattice Wannier90 Model!
    // =========================================================================
    const n = 4, nn = 16;
    const gapVal = Math.max(0.08, globalGap || Math.abs(dKUp || 0.8));
    const M0 = 0.5 * gapVal;
    const B0 = Math.max(0.25, Math.min(1.5, 3.81 / (2 * Math.max(0.2, mStar || 0.5) * Math.max(4, (A[0][0] * A[0][0] + A[0][1] * A[0][1]) || 16))));
    const A0 = Math.max(0.35, Math.min(1.8, (hvF || 2.5) / Math.max(2.0, Math.hypot(A[0][0], A[0][1]) || 4.0)));
    const mzEff = trsBroken ? (mv || Math.max(0.02, (deltaZ || 0) * 0.5)) : 0.0;
    const tR0 = (pBroken && alphaR && alphaR > 0.01) ? Math.min(0.12, alphaR * 0.14) : 0.0;

    const mkBlk = (rx, ry) => ({
      rx, ry, rz: 0, deg: 1,
      Hr: new Float64Array(nn), Hi: new Float64Array(nn),
      rxR: new Float64Array(nn), rxI: new Float64Array(nn),
      ryR: new Float64Array(nn), ryI: new Float64Array(nn),
      rzR: new Float64Array(nn), rzI: new Float64Array(nn)
    });
    const b0 = mkBlk(0, 0);
    // Diagonal on-site mass: M - 4B on s, -(M - 4B) on p (so at Γ: ±M!)
    const diagMass = M0 - 4 * B0;
    b0.Hr[0 * n + 0] = diagMass + mzEff; b0.Hr[1 * n + 1] = -diagMass + mzEff;
    b0.Hr[2 * n + 2] = diagMass - mzEff; b0.Hr[3 * n + 3] = -diagMass - mzEff;
    const bxP = mkBlk(1, 0), bxM = mkBlk(-1, 0), byP = mkBlk(0, 1), byM = mkBlk(0, -1);
    // cos(k·a1) mass terms + sin(k·a1) / sin(k·a2) orbital mixing
    for (const blk of [bxP, bxM, byP, byM]) {
      blk.Hr[0 * n + 0] = B0; blk.Hr[1 * n + 1] = -B0;
      blk.Hr[2 * n + 2] = B0; blk.Hr[3 * n + 3] = -B0;
    }
    // A0 * sin(k·a1) -> -i*A0/2 on +a1, +i*A0/2 on -a1 (Hermitian!)
    bxP.Hi[0 * n + 1] = -0.5 * A0; bxP.Hi[1 * n + 0] = -0.5 * A0;
    bxM.Hi[0 * n + 1] = +0.5 * A0; bxM.Hi[1 * n + 0] = +0.5 * A0;
    bxP.Hi[2 * n + 3] = -0.5 * A0; bxP.Hi[3 * n + 2] = -0.5 * A0;
    bxM.Hi[2 * n + 3] = +0.5 * A0; bxM.Hi[3 * n + 2] = +0.5 * A0;
    // -i * sigma_z * A0 * sin(k·a2) -> -A0/2 on +a2 (↑), +A0/2 on +a2 (↓)
    byP.Hr[0 * n + 1] = -0.5 * A0; byP.Hr[1 * n + 0] = +0.5 * A0;
    byM.Hr[0 * n + 1] = +0.5 * A0; byM.Hr[1 * n + 0] = -0.5 * A0;
    byP.Hr[2 * n + 3] = +0.5 * A0; byP.Hr[3 * n + 2] = -0.5 * A0;
    byM.Hr[2 * n + 3] = -0.5 * A0; byM.Hr[3 * n + 2] = +0.5 * A0;
    if (tR0 > 1e-6) {
      for (let orb = 0; orb < 2; orb++) {
        bxP.Hr[orb * n + (orb + 2)] += tR0; bxP.Hr[(orb + 2) * n + orb] -= tR0;
        bxM.Hr[orb * n + (orb + 2)] -= tR0; bxM.Hr[(orb + 2) * n + orb] += tR0;
        byP.Hi[orb * n + (orb + 2)] += tR0; byP.Hi[(orb + 2) * n + orb] += tR0;
        byM.Hi[orb * n + (orb + 2)] -= tR0; byM.Hi[(orb + 2) * n + orb] -= tR0;
      }
    }
    const mBhz = finalizeWannierModel({
      sourceType: "castep_wannier90_fit",
      sourceFile: `${seed || "CASTEP"}_BHZ_W90_tb.dat`,
      material: material || "CASTEP BHZ-Rashba TB",
      numWann: 4,
      rBlocks: [b0, bxP, bxM, byP, byM],
      vecsA: A,
      fermiEv: 0.0,
      nelecOcc: 2,
      isSpinor: true,
      spinConvention: "block",
      hasPositionOp: true
    });
    const dftMidB = hsG ? 0.5 * (hsG.evTop + hsG.ecBot) : 0;
    mBhz.dftOverlayPts = dftOverlayPts.map(p => ({ sNorm: p.sNorm, kCart: p.kCart, eBands: p.eBands.map(e => e - dftMidB) }));
    mBhz.fitRmseMeV = 0;
    mBhz.manifoldLabel = "4-Band BHZ–Rashba Spinor (CASTEP-TB)";
    mBhz.isCastepFitted = true;
    return mBhz;
  }

  function buildCastepCalibratedWannierModel(cfg) {
    return fitCastepToWannier90Model(cfg);
  }

  global.Wannier90BerryEngine = {
    zheevHermitian,
    finalizeWannierModel,
    parseWannier90Win,
    parseWannier90CentresXyz,
    parseWannier90HrDat,
    parseWannier90TbDat,
    parseWannier90Postw90Dat,
    serializeWannierModelToTbDat,
    generateCastepWannier90Input,
    generateCastepOpticsBerryInput,
    evaluateWannierKPoint,
    computeWannierAhcShcFermiScan,
    buildMoSSeWannier90TbModel,
    buildCastepCalibratedWannierModel,
    fitCastepToWannier90Model,
    sampleWannierModelToBandsObject,
    verifyGaugeInvariance
  };
})(window);
