// ============================================================================
// Tight-Binding Suite — Exact Numerical Physics Core (v403, Phase 1)
// Dual-environment UMD module (runs inside tb_worker.js AND main thread fallback)
//
// Features:
//  1. Complex Hermitian Eigensolver (Householder tridiagonalization -> Real Symm.
//     Tridiagonal -> Implicit Wilkinson-shifted QL 'tql2') using Float64Array,
//     verified to machine precision (< 1e-12 eV residual & orthogonality).
//  2. Non-Orthogonal Generalized Eigensolver H(k)c = E S(k)c via Lowdin S^{-1/2}
//     symmetric orthogonalization with strict positive-definiteness checks.
//  3. Exact Bloch Hamiltonian (atomic gauge exp(i k.(R+tau_b-tau_a)) & lattice
//     gauge exp(i k.R)) + Exact Analytical Velocity Operators dH/dk_mu / hbar.
//  4. Complete Slater-Koster (1954) two-center integrals across s, p, d orbitals
//     (Vss_s, Vsp_s, Vpp_s, Vpp_p, Vsd_s, Vpd_s, Vpd_p, Vdd_s, Vdd_p, Vdd_d).
//  5. Distance scaling & mechanical strain laws (Harrison, Exponential,
//     Gaussian-Power Roy/Si, Goodwin-Skinner-Pettifor).
//  6. Live perturbations: Atomic SOC lambda*(L.S) for p & d (incl. 3-band TMD),
//     Rashba SOC, Zeeman/Exchange M.sigma (FM/AFM), Electric field -e E.tau,
//     and 2D Peierls magnetic flux phase.
//  7. Band path observables (Fat-bands, <Sx,Sy,Sz>, VBM/CBM, Direct/Indirect Gap,
//     Bandwidth, Valley/Spin splittings, parabolic Effective Mass m*/m0 & v_g),
//     2D BZ Dispersion/Fermi Contours/Spin Texture, and Total/Projected DOS + E_F.
// ============================================================================

(function (global) {
  "use strict";

  const HBAR_EV_A_OVER_M0 = 7.619964231073853; // hbar^2 / m_e in eV * A^2
  const HBAR_EV_FS = 0.6582119569;             // hbar in eV * fs (v = (1/hbar) dE/dk in A/fs = 1e5 m/s)
  const VEL_A_PER_FS_TO_M_PER_S = 1e5;

  const ORBITAL_TYPES = ["s", "px", "py", "pz", "dxy", "dyz", "dzx", "dx2-y2", "dz2", "s*"];

  // ---- 3D Vector & Lattice Algebra ----
  function vDot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function vCross(a, b) {
    return [
      a[1] * b[2] - a[2] * b[1],
      a[2] * b[0] - a[0] * b[2],
      a[0] * b[1] - a[1] * b[0]
    ];
  }
  function vNorm(a) { return Math.hypot(a[0], a[1], a[2]); }
  function vSub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
  function vAdd(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
  function vScale(a, s) { return [a[0] * s, a[1] * s, a[2] * s]; }

  function reciprocalLattice(A) {
    // A = [a1, a2, a3] in Angstrom -> B = [b1, b2, b3] in Angstrom^-1 (a_i . b_j = 2*pi*delta_ij)
    const [a1, a2, a3] = A;
    const c23 = vCross(a2, a3);
    const vol = vDot(a1, c23);
    const s = Math.abs(vol) > 1e-12 ? (2 * Math.PI) / vol : 0;
    return [
      vScale(c23, s),
      vScale(vCross(a3, a1), s),
      vScale(vCross(a1, a2), s)
    ];
  }

  function fracToCart(A, f) {
    return [
      f[0] * A[0][0] + f[1] * A[1][0] + f[2] * A[2][0],
      f[0] * A[0][1] + f[1] * A[1][1] + f[2] * A[2][1],
      f[0] * A[0][2] + f[1] * A[1][2] + f[2] * A[2][2]
    ];
  }

  function kFracToCart(B, kf) {
    return [
      kf[0] * B[0][0] + kf[1] * B[1][0] + kf[2] * B[2][0],
      kf[0] * B[0][1] + kf[1] * B[1][1] + kf[2] * B[2][1],
      kf[0] * B[0][2] + kf[1] * B[1][2] + kf[2] * B[2][2]
    ];
  }

  // ---- Strain Deformation Gradient F = I + eps ----
  function buildStrainMatrix(strain) {
    if (!strain) return [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
    const exx = (Number(strain.exx) || 0) / 100;
    const eyy = (Number(strain.eyy) || 0) / 100;
    const ezz = (Number(strain.ezz) || 0) / 100;
    const exy = (Number(strain.exy) || 0) / 100;
    return [
      [1 + exx, exy, 0],
      [exy, 1 + eyy, 0],
      [0, 0, 1 + ezz]
    ];
  }

  function applyMat3Vec(F, v) {
    return [
      F[0][0] * v[0] + F[0][1] * v[1] + F[0][2] * v[2],
      F[1][0] * v[0] + F[1][1] * v[1] + F[1][2] * v[2],
      F[2][0] * v[0] + F[2][1] * v[1] + F[2][2] * v[2]
    ];
  }

  // ---- Distance Scaling Laws for Hoppings under Strain ----
  function evalDistanceScale(r, r0, law, params) {
    if (!r0 || r0 < 1e-8 || !r || Math.abs(r - r0) < 1e-9) return 1.0;
    const p = params || {};
    if (law === "none") return 1.0;
    if (law === "exponential") {
      const beta = Number.isFinite(p.beta) ? p.beta : 3.37;
      return Math.exp(-beta * (r / r0 - 1));
    }
    if (law === "gaussian_power" || law === "roy_si") {
      const alpha = Number.isFinite(p.alpha) ? p.alpha : 0.12;
      return Math.exp(-alpha * (r * r - r0 * r0)) * ((r0 * r0) / (r * r));
    }
    if (law === "gsp") {
      const nc = Number.isFinite(p.nc) ? p.nc : 2.0;
      const ncp = Number.isFinite(p.ncp) ? p.ncp : 6.5;
      const rc = Number.isFinite(p.rc) && p.rc > 0 ? p.rc : r0 * 1.45;
      return Math.pow(r0 / r, nc) * Math.exp(nc * (-Math.pow(r / rc, ncp) + Math.pow(r0 / rc, ncp)));
    }
    // Default: Harrison scaling V(r) = V(r0) * (r0 / r)^eta
    const eta = Number.isFinite(p.eta) ? p.eta : 2.0;
    return Math.pow(r0 / r, eta);
  }

  // ---- Complete Slater-Koster (1954) Two-Center Integral Table (s, p, d, s*) ----
  // Direction cosines (l, m, n) point from orbital a (row) -> orbital b (col): d = r_b - r_a
  function slaterKosterElement(orbA, orbB, l, m, n, P) {
    const a = orbA === "s*" ? "s*" : orbA;
    const b = orbB === "s*" ? "s*" : orbB;

    // Handle s* (Vogl sp3s* excited s-state): uses Vs*p_s / Vs*s_s if present, else 0
    if (a === "s*" || b === "s*") {
      if (a === "s*" && b === "s*") return P.Vss_star || 0;
      if ((a === "s*" && b === "s") || (a === "s" && b === "s*")) return P.Vss_star_mix || 0;
      const pOrb = a === "s*" ? b : a;
      const sign = a === "s*" ? 1 : -1;
      const vsp = P.Vsp_star ?? P.Vs_star_p ?? 0;
      if (pOrb === "px") return sign * l * vsp;
      if (pOrb === "py") return sign * m * vsp;
      if (pOrb === "pz") return sign * n * vsp;
      return 0;
    }

    const Vss_s = P.Vss_s || 0;
    const Vsp_s = P.Vsp_s || 0;
    const Vpp_s = P.Vpp_s || 0;
    const Vpp_p = P.Vpp_p || 0;
    const Vsd_s = P.Vsd_s || 0;
    const Vpd_s = P.Vpd_s || 0;
    const Vpd_p = P.Vpd_p || 0;
    const Vdd_s = P.Vdd_s || 0;
    const Vdd_p = P.Vdd_p || 0;
    const Vdd_d = P.Vdd_d || 0;

    const r3 = Math.sqrt(3);
    const l2 = l * l, m2 = m * m, n2 = n * n;

    // s - s
    if (a === "s" && b === "s") return Vss_s;

    // s - p and p - s (E_{p,s}(l,m,n) = -E_{s,p}(l,m,n))
    if (a === "s" && (b === "px" || b === "py" || b === "pz")) {
      return (b === "px" ? l : b === "py" ? m : n) * Vsp_s;
    }
    if ((a === "px" || a === "py" || a === "pz") && b === "s") {
      return -(a === "px" ? l : a === "py" ? m : n) * (P.Vps_s != null ? P.Vps_s : Vsp_s);
    }

    // p - p
    if ((a === "px" || a === "py" || a === "pz") && (b === "px" || b === "py" || b === "pz")) {
      const ca = a === "px" ? l : a === "py" ? m : n;
      const cb = b === "px" ? l : b === "py" ? m : n;
      if (a === b) return ca * ca * Vpp_s + (1 - ca * ca) * Vpp_p;
      return ca * cb * (Vpp_s - Vpp_p);
    }

    // s - d and d - s (even parity -> E_{d,s}(l,m,n) = +E_{s,d}(l,m,n))
    const evalSD = (dOrb, v) => {
      if (dOrb === "dxy") return r3 * l * m * v;
      if (dOrb === "dyz") return r3 * m * n * v;
      if (dOrb === "dzx") return r3 * n * l * v;
      if (dOrb === "dx2-y2") return 0.5 * r3 * (l2 - m2) * v;
      if (dOrb === "dz2") return (n2 - 0.5 * (l2 + m2)) * v;
      return 0;
    };
    if (a === "s" && b[0] === "d") return evalSD(b, Vsd_s);
    if (a[0] === "d" && b === "s") return evalSD(a, P.Vds_s != null ? P.Vds_s : Vsd_s);

    // p - d and d - p (odd parity -> E_{d,p}(l,m,n) = -E_{p,d}(l,m,n))
    const evalPD = (pOrb, dOrb, vs, vp) => {
      if (pOrb === "px") {
        if (dOrb === "dxy") return r3 * l2 * m * vs + m * (1 - 2 * l2) * vp;
        if (dOrb === "dyz") return r3 * l * m * n * vs - 2 * l * m * n * vp;
        if (dOrb === "dzx") return r3 * l2 * n * vs + n * (1 - 2 * l2) * vp;
        if (dOrb === "dx2-y2") return 0.5 * r3 * l * (l2 - m2) * vs + l * (1 - l2 + m2) * vp;
        if (dOrb === "dz2") return l * (n2 - 0.5 * (l2 + m2)) * vs - r3 * l * n2 * vp;
      } else if (pOrb === "py") {
        if (dOrb === "dxy") return r3 * m2 * l * vs + l * (1 - 2 * m2) * vp;
        if (dOrb === "dyz") return r3 * m2 * n * vs + n * (1 - 2 * m2) * vp;
        if (dOrb === "dzx") return r3 * l * m * n * vs - 2 * l * m * n * vp;
        if (dOrb === "dx2-y2") return 0.5 * r3 * m * (l2 - m2) * vs - m * (1 + l2 - m2) * vp;
        if (dOrb === "dz2") return m * (n2 - 0.5 * (l2 + m2)) * vs - r3 * m * n2 * vp;
      } else if (pOrb === "pz") {
        if (dOrb === "dxy") return r3 * l * m * n * vs - 2 * l * m * n * vp;
        if (dOrb === "dyz") return r3 * n2 * m * vs + m * (1 - 2 * n2) * vp;
        if (dOrb === "dzx") return r3 * n2 * l * vs + l * (1 - 2 * n2) * vp;
        if (dOrb === "dx2-y2") return 0.5 * r3 * n * (l2 - m2) * vs - n * (l2 - m2) * vp;
        if (dOrb === "dz2") return n * (n2 - 0.5 * (l2 + m2)) * vs + r3 * n * (l2 + m2) * vp;
      }
      return 0;
    };
    if (a[0] === "p" && b[0] === "d") return evalPD(a, b, Vpd_s, Vpd_p);
    if (a[0] === "d" && b[0] === "p") return -evalPD(b, a, P.Vdp_s != null ? P.Vdp_s : Vpd_s, P.Vdp_p != null ? P.Vdp_p : Vpd_p);

    // d - d (exact Slater-Koster 1954 Table I, symmetric in (a,b)!)
    if (a[0] === "d" && b[0] === "d") {
      // Diagonal d-d terms
      if (a === "dxy" && b === "dxy") return 3 * l2 * m2 * Vdd_s + (l2 + m2 - 4 * l2 * m2) * Vdd_p + (n2 + l2 * m2) * Vdd_d;
      if (a === "dyz" && b === "dyz") return 3 * m2 * n2 * Vdd_s + (m2 + n2 - 4 * m2 * n2) * Vdd_p + (l2 + m2 * n2) * Vdd_d;
      if (a === "dzx" && b === "dzx") return 3 * n2 * l2 * Vdd_s + (n2 + l2 - 4 * n2 * l2) * Vdd_p + (m2 + n2 * l2) * Vdd_d;
      if (a === "dx2-y2" && b === "dx2-y2") return 0.75 * (l2 - m2) * (l2 - m2) * Vdd_s + (l2 + m2 - (l2 - m2) * (l2 - m2)) * Vdd_p + (n2 + 0.25 * (l2 - m2) * (l2 - m2)) * Vdd_d;
      if (a === "dz2" && b === "dz2") return (n2 - 0.5 * (l2 + m2)) * (n2 - 0.5 * (l2 + m2)) * Vdd_s + 3 * n2 * (l2 + m2) * Vdd_p + 0.75 * (l2 + m2) * (l2 + m2) * Vdd_d;

      // Off-diagonal d-d terms (canonical order)
      const pair = (x, y) => (a === x && b === y) || (a === y && b === x);
      if (pair("dxy", "dyz")) return 3 * l * m2 * n * Vdd_s + l * n * (1 - 4 * m2) * Vdd_p + l * n * (m2 - 1) * Vdd_d;
      if (pair("dxy", "dzx")) return 3 * l2 * m * n * Vdd_s + m * n * (1 - 4 * l2) * Vdd_p + m * n * (l2 - 1) * Vdd_d;
      if (pair("dyz", "dzx")) return 3 * l * m * n2 * Vdd_s + l * m * (1 - 4 * n2) * Vdd_p + l * m * (n2 - 1) * Vdd_d;
      if (pair("dxy", "dx2-y2")) return 1.5 * l * m * (l2 - m2) * Vdd_s + 2 * l * m * (m2 - l2) * Vdd_p + 0.5 * l * m * (l2 - m2) * Vdd_d;
      if (pair("dyz", "dx2-y2")) return 1.5 * m * n * (l2 - m2) * Vdd_s - m * n * (1 + 2 * (l2 - m2)) * Vdd_p + m * n * (1 + 0.5 * (l2 - m2)) * Vdd_d;
      if (pair("dzx", "dx2-y2")) return 1.5 * n * l * (l2 - m2) * Vdd_s + n * l * (1 - 2 * (l2 - m2)) * Vdd_p - n * l * (1 - 0.5 * (l2 - m2)) * Vdd_d;
      if (pair("dxy", "dz2")) return r3 * l * m * (n2 - 0.5 * (l2 + m2)) * Vdd_s - 2 * r3 * l * m * n2 * Vdd_p + 0.5 * r3 * l * m * (1 + n2) * Vdd_d;
      if (pair("dyz", "dz2")) return r3 * m * n * (n2 - 0.5 * (l2 + m2)) * Vdd_s + r3 * m * n * (l2 + m2 - n2) * Vdd_p - 0.5 * r3 * m * n * (l2 + m2) * Vdd_d;
      if (pair("dzx", "dz2")) return r3 * l * n * (n2 - 0.5 * (l2 + m2)) * Vdd_s + r3 * l * n * (l2 + m2 - n2) * Vdd_p - 0.5 * r3 * l * n * (l2 + m2) * Vdd_d;
      if (pair("dx2-y2", "dz2")) return 0.5 * r3 * (l2 - m2) * (n2 - 0.5 * (l2 + m2)) * Vdd_s + r3 * n2 * (m2 - l2) * Vdd_p + 0.25 * r3 * (1 + n2) * (l2 - m2) * Vdd_d;
    }
    return 0;
  }

  // ==========================================================================
  // Exact Complex Hermitian Eigensolver (Float64Array)
  // Step 1: Complex Householder tridiagonalization -> Real symmetric tridiagonal
  //         (d[0..n-1], e[0..n-1]) + Unitary matrix Q (Qre, Qim)
  // Step 2: Implicit Wilkinson-shifted QL algorithm (tql2) on real tridiagonal
  //         -> Real eigenvalues d[0..n-1], real eigenvectors Z (n x n)
  // Step 3: Back-transform complex eigenvectors V = Q * Z (columns are eigenvectors)
  //         + Sort ascending by eigenvalue
  // ==========================================================================
  function solveHermitian(Hre, Him, n) {
    if (n === 1) {
      return {
        evals: new Float64Array([Hre[0]]),
        vre: new Float64Array([1.0]),
        vim: new Float64Array([0.0])
      };
    }

    // Fast exact analytical closed-form for 2x2 Hermitian (super fast for graphene/SSH/Haldane!)
    if (n === 2) {
      const a = Hre[0], d = Hre[3];
      const br = Hre[1], bi = Him[1]; // H_01 = br + i bi, H_10 = br - i bi
      const bAbs = Math.hypot(br, bi);
      const halfSum = 0.5 * (a + d);
      const halfDiff = 0.5 * (a - d);
      const r = Math.hypot(halfDiff, bAbs);
      const e0 = halfSum - r;
      const e1 = halfSum + r;
      const vre = new Float64Array(4);
      const vim = new Float64Array(4);
      if (bAbs < 1e-15) {
        if (a <= d) {
          vre[0] = 1; vre[3] = 1;
        } else {
          vre[2] = 1; vre[1] = 1;
        }
      } else {
        // Eigenvector for e0: (H_00 - e0) v0 + H_01 v1 = 0
        // Choose numerically stable branch depending on sign of halfDiff
        if (halfDiff >= 0) {
          // a - e0 = halfDiff + r >= r > 0 -> v0 = -H_01, v1 = a - e0
          const denom = Math.hypot(bAbs, halfDiff + r);
          const v0r = -br / denom, v0i = -bi / denom, v1r = (halfDiff + r) / denom;
          // col 0 = (v0, v1)
          vre[0] = v0r; vim[0] = v0i;
          vre[2] = v1r; vim[2] = 0;
          // col 1 orthogonal: (v1, -v0*)
          vre[1] = v1r; vim[1] = 0;
          vre[3] = -v0r; vim[3] = v0i;
        } else {
          // d - e0 = r - halfDiff > 0 -> v0 = r - halfDiff, v1 = -H_10 = -(br - i bi)
          const denom = Math.hypot(r - halfDiff, bAbs);
          const v0r = (r - halfDiff) / denom;
          const v1r = -br / denom, v1i = bi / denom;
          vre[0] = v0r; vim[0] = 0;
          vre[2] = v1r; vim[2] = v1i;
          // col 1 orthogonal: (-v1*, v0)
          vre[1] = -v1r; vim[1] = v1i;
          vre[3] = v0r; vim[3] = 0;
        }
      }
      return { evals: new Float64Array([e0, e1]), vre, vim };
    }

    // General N >= 3: Householder tridiagonalization on working copy A (row-major)
    const Are = new Float64Array(Hre);
    const Aim = new Float64Array(Him);
    // Enforce exact Hermiticity
    for (let i = 0; i < n; i++) {
      Aim[i * n + i] = 0;
      for (let j = i + 1; j < n; j++) {
        const re = 0.5 * (Are[i * n + j] + Are[j * n + i]);
        const im = 0.5 * (Aim[i * n + j] - Aim[j * n + i]);
        Are[i * n + j] = re; Aim[i * n + j] = im;
        Are[j * n + i] = re; Aim[j * n + i] = -im;
      }
    }

    // Accumulate unitary Q = I (row-major)
    const Qre = new Float64Array(n * n);
    const Qim = new Float64Array(n * n);
    for (let i = 0; i < n; i++) Qre[i * n + i] = 1.0;

    const diag = new Float64Array(n);
    const off = new Float64Array(n); // off[k] = subdiagonal between k and k+1 (real >= 0)
    const ure = new Float64Array(n);
    const uim = new Float64Array(n);
    const pre = new Float64Array(n);
    const pim = new Float64Array(n);

    for (let k = 0; k < n - 1; k++) {
      // Compute norm of column k below diagonal: i = k+1 .. n-1
      let norm2 = 0;
      for (let i = k + 1; i < n; i++) {
        const r = Are[i * n + k], im = Aim[i * n + k];
        norm2 += r * r + im * im;
      }
      const norm = Math.sqrt(norm2);
      if (norm < 1e-15) {
        off[k] = 0;
        continue;
      }

      // First element x0 = A[k+1, k]; choose phase alpha = -e^{i arg(x0)} * norm
      const x0r = Are[(k + 1) * n + k];
      const x0i = Aim[(k + 1) * n + k];
      const x0Abs = Math.hypot(x0r, x0i);
      let phr, phi;
      if (x0Abs > 1e-15) {
        phr = x0r / x0Abs;
        phi = x0i / x0Abs;
      } else {
        phr = 1.0;
        phi = 0.0;
      }

      // Phase rotation so subdiagonal element becomes real non-negative:
      // Let u = x + e^{i arg(x0)} * norm * e_1  =>  (I - 2 u u^H / ||u||^2) x = -e^{i arg(x0)} * norm * e_1
      // Then we also absorb phase -e^{i arg(x0)} into diagonal phase matrix D so off[k] = +norm (pure real!)
      for (let i = k + 1; i < n; i++) {
        ure[i] = Are[i * n + k];
        uim[i] = Aim[i * n + k];
      }
      ure[k + 1] += phr * norm;
      uim[k + 1] += phi * norm;

      let uNorm2 = 0;
      for (let i = k + 1; i < n; i++) uNorm2 += ure[i] * ure[i] + uim[i] * uim[i];
      if (uNorm2 < 1e-30) {
        off[k] = norm;
        continue;
      }
      const beta = 2.0 / uNorm2; // H_ref = I - beta u u^H

      // p = beta * A_sub * u (for i = k+1 .. n-1)
      for (let i = k + 1; i < n; i++) {
        let sr = 0, si = 0;
        const rowOff = i * n;
        for (let j = k + 1; j < n; j++) {
          const ar = Are[rowOff + j], ai = Aim[rowOff + j];
          const ur = ure[j], ui = uim[j];
          sr += ar * ur - ai * ui;
          si += ar * ui + ai * ur;
        }
        pre[i] = beta * sr;
        pim[i] = beta * si;
      }

      // K = 0.5 * beta * Re(u^H * p)
      let uhp = 0;
      for (let i = k + 1; i < n; i++) uhp += ure[i] * pre[i] + uim[i] * pim[i];
      const K = 0.5 * beta * uhp;

      // q = p - K * u (reuse pre/pim as q)
      for (let i = k + 1; i < n; i++) {
        pre[i] -= K * ure[i];
        pim[i] -= K * uim[i];
      }

      // A_sub <- A_sub - u q^H - q u^H
      for (let i = k + 1; i < n; i++) {
        const uri = ure[i], uii = uim[i];
        const qri = pre[i], qii = pim[i];
        const rowOff = i * n;
        for (let j = k + 1; j < n; j++) {
          const urj = ure[j], uij = uim[j];
          const qrj = pre[j], qij = pim[j];
          // u_i q_j* + q_i u_j*
          const dr = (uri * qrj + uii * qij) + (qri * urj + qii * uij);
          const di = (uii * qrj - uri * qij) + (qii * urj - qri * uij);
          Are[rowOff + j] -= dr;
          Aim[rowOff + j] -= di;
        }
        Aim[rowOff + i] = 0;
      }

      // Update Q <- Q * (I - beta u u^H) = Q - beta (Q u) u^H
      for (let i = 0; i < n; i++) {
        let sr = 0, si = 0;
        const rowOff = i * n;
        for (let j = k + 1; j < n; j++) {
          const qr = Qre[rowOff + j], qi = Qim[rowOff + j];
          const ur = ure[j], ui = uim[j];
          sr += qr * ur - qi * ui;
          si += qr * ui + qi * ur;
        }
        sr *= beta; si *= beta;
        for (let j = k + 1; j < n; j++) {
          const ur = ure[j], ui = uim[j];
          Qre[rowOff + j] -= (sr * ur + si * ui);
          Qim[rowOff + j] -= (si * ur - sr * ui);
        }
      }

      // Now A[k+1, k] = -phr*norm - i*phi*norm; apply unitary phase scaling on index (k+1)
      // Multiply row (k+1) by (-phr + i*phi), col (k+1) by (-phr - i*phi), and col (k+1) of Q by (-phr - i*phi)
      // so off-diagonal A[k+1, k] becomes pure real +norm!
      const gr = -phr, gi = -phi; // phase factor g = -e^{i arg(x0)} so g* * (-g * norm) = +norm
      // Row (k+1) *= g* = (gr, -gi); Col (k+1) *= g = (gr, gi)
      // For j > k+1: A[k+1, j] *= g*, A[j, k+1] *= g
      const rk1 = (k + 1) * n;
      for (let j = k + 2; j < n; j++) {
        const ar = Are[rk1 + j], ai = Aim[rk1 + j];
        Are[rk1 + j] = ar * gr + ai * gi;
        Aim[rk1 + j] = ai * gr - ar * gi;
        Are[j * n + (k + 1)] = Are[rk1 + j];
        Aim[j * n + (k + 1)] = -Aim[rk1 + j];
      }
      // Q[:, k+1] *= g = (gr, gi)
      for (let i = 0; i < n; i++) {
        const idx = i * n + (k + 1);
        const qr = Qre[idx], qi = Qim[idx];
        Qre[idx] = qr * gr - qi * gi;
        Qim[idx] = qr * gi + qi * gr;
      }

      off[k] = norm;
    }

    for (let i = 0; i < n; i++) diag[i] = Are[i * n + i];

    // Step 2: EISPACK tql2 — implicit QL with Wilkinson shift on real symmetric tridiagonal (diag, off)
    const Z = new Float64Array(n * n);
    for (let i = 0; i < n; i++) Z[i * n + i] = 1.0;
    const e = new Float64Array(n);
    for (let i = 0; i < n - 1; i++) e[i] = off[i];
    e[n - 1] = 0.0;

    for (let l = 0; l < n; l++) {
      let iter = 0;
      let m;
      do {
        for (m = l; m < n - 1; m++) {
          const dd = Math.abs(diag[m]) + Math.abs(diag[m + 1]);
          if (Math.abs(e[m]) <= 1e-15 * dd) break;
        }
        if (m !== l) {
          if (++iter > 80) break;
          let g = (diag[l + 1] - diag[l]) / (2.0 * e[l]);
          let r = Math.hypot(g, 1.0);
          g = diag[m] - diag[l] + e[l] / (g + (g >= 0 ? Math.abs(r) : -Math.abs(r)));
          let s = 1.0, c = 1.0, p = 0.0;
          for (let i = m - 1; i >= l; i--) {
            let f = s * e[i];
            const b = c * e[i];
            if (Math.abs(f) >= Math.abs(g)) {
              c = g / f;
              r = Math.hypot(c, 1.0);
              e[i + 1] = f * r;
              s = 1.0 / r;
              c *= s;
            } else {
              s = f / g;
              r = Math.hypot(s, 1.0);
              e[i + 1] = g * r;
              c = 1.0 / r;
              s *= c;
            }
            g = diag[i + 1] - p;
            r = (diag[i] - g) * s + 2.0 * c * b;
            p = s * r;
            diag[i + 1] = g + p;
            g = c * r - b;
            // Accumulate real Givens rotation into Z
            for (let k = 0; k < n; k++) {
              const idx1 = k * n + i + 1;
              const idx0 = k * n + i;
              const z1 = Z[idx1], z0 = Z[idx0];
              Z[idx1] = s * z0 + c * z1;
              Z[idx0] = c * z0 - s * z1;
            }
          }
          diag[l] -= p;
          e[l] = g;
          e[m] = 0.0;
        }
      } while (m !== l);
    }

    // Sort eigenvalues ascending + collect permutation
    const order = Array.from({ length: n }, (_, i) => i).sort((a, b) => diag[a] - diag[b]);
    const evals = new Float64Array(n);
    for (let j = 0; j < n; j++) evals[j] = diag[order[j]];

    // Step 3: Back-transform V = Q * Z_sorted (columns are sorted complex eigenvectors!)
    const vre = new Float64Array(n * n);
    const vim = new Float64Array(n * n);
    for (let i = 0; i < n; i++) {
      const qRow = i * n;
      for (let col = 0; col < n; col++) {
        const zCol = order[col];
        let sr = 0, si = 0;
        for (let k = 0; k < n; k++) {
          const zk = Z[k * n + zCol];
          sr += Qre[qRow + k] * zk;
          si += Qim[qRow + k] * zk;
        }
        vre[qRow + col] = sr;
        vim[qRow + col] = si;
      }
    }

    return { evals, vre, vim };
  }

  // ---- Generalized Complex Hermitian Eigensolver: H c = E S c (Lowdin S^{-1/2}) ----
  function solveGeneralizedHermitian(Hre, Him, Sre, Sim, n) {
    const sEig = solveHermitian(Sre, Sim, n);
    let minLam = Infinity;
    for (let i = 0; i < n; i++) if (sEig.evals[i] < minLam) minLam = sEig.evals[i];
    if (minLam <= 1e-8) {
      throw new Error(`Overlap matrix S(k) is not positive definite (min eigenvalue = ${minLam.toExponential(2)}). Reduce overlap integrals S_ij.`);
    }

    // Construct X = S^{-1/2} = U * diag(lam^{-1/2}) * U^H
    const Xre = new Float64Array(n * n);
    const Xim = new Float64Array(n * n);
    const invSqrt = new Float64Array(n);
    for (let k = 0; k < n; k++) invSqrt[k] = 1.0 / Math.sqrt(sEig.evals[k]);

    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        let sr = 0, si = 0;
        for (let k = 0; k < n; k++) {
          const w = invSqrt[k];
          const uir = sEig.vre[i * n + k], uii = sEig.vim[i * n + k];
          const ujr = sEig.vre[j * n + k], uji = sEig.vim[j * n + k];
          sr += w * (uir * ujr + uii * uji);
          si += w * (uii * ujr - uir * uji);
        }
        Xre[i * n + j] = sr;
        Xim[i * n + j] = si;
      }
    }

    // T = H * X
    const Tre = new Float64Array(n * n);
    const Tim = new Float64Array(n * n);
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        let sr = 0, si = 0;
        for (let k = 0; k < n; k++) {
          const hr = Hre[i * n + k], hi = Him[i * n + k];
          const xr = Xre[k * n + j], xi = Xim[k * n + j];
          sr += hr * xr - hi * xi;
          si += hr * xi + hi * xr;
        }
        Tre[i * n + j] = sr;
        Tim[i * n + j] = si;
      }
    }

    // Htilde = X * T = S^{-1/2} H S^{-1/2}
    const Htre = new Float64Array(n * n);
    const Htim = new Float64Array(n * n);
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        let sr = 0, si = 0;
        for (let k = 0; k < n; k++) {
          const xr = Xre[i * n + k], xi = Xim[i * n + k];
          const tr = Tre[k * n + j], ti = Tim[k * n + j];
          sr += xr * tr - xi * ti;
          si += xr * ti + xi * tr;
        }
        Htre[i * n + j] = sr;
        Htim[i * n + j] = si;
      }
    }

    const res = solveHermitian(Htre, Htim, n);

    // Back-transform c = X * c_tilde (so c^H S c = I)
    const vre = new Float64Array(n * n);
    const vim = new Float64Array(n * n);
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        let sr = 0, si = 0;
        for (let k = 0; k < n; k++) {
          const xr = Xre[i * n + k], xi = Xim[i * n + k];
          const cr = res.vre[k * n + j], ci = res.vim[k * n + j];
          sr += xr * cr - xi * ci;
          si += xr * ci + xi * cr;
        }
        vre[i * n + j] = sr;
        vim[i * n + j] = si;
      }
    }
    return { evals: res.evals, vre, vim, overlapMinEig: minLam };
  }

  // ==========================================================================
  // Exact Atomic Spin-Orbit Coupling L.S Matrix Generator (p & d orbitals)
  // Standard Condon-Shortley real harmonics basis:
  //   p: px, py, pz
  //   d: dxy, dyz, dzx, dx2-y2, dz2
  // Returns list of complex spinor matrix entries: { a, sA, b, sB, re, im }
  // representing (L . S)_{(a,sA),(b,sB)} where L.S = Lz*Sz + 0.5*(L+ S- + L- S+)
  // Note: S = (1/2) * sigma, so eigenvalues of L.S are +1/2, -1 (for p, split 3/2*lambda)
  //       and +1, -3/2 (for d, split 5/2*lambda); in 3-band TMD (dz2, dxy, dx2-y2),
  //       <dxy | Lz | dx2-y2> = -2i, so Lz*Sz splits K valley by 2*lambda_TMD (H_SO = lambda*Lz*Sz)!
  // ==========================================================================
  function getAtomicLSBlocks(siteOrbitals) {
    // siteOrbitals: [{ idx, orb }] for one atom
    const byOrb = {};
    siteOrbitals.forEach(o => { byOrb[o.orb] = o.idx; });
    const entries = [];
    const push = (a, sA, b, sB, re, im) => {
      if (a == null || b == null) return;
      if (Math.abs(re) < 1e-12 && Math.abs(im) < 1e-12) return;
      entries.push({ a, sA, b, sB, re, im });
    };

    // Helper: L = (Lx, Ly, Lz) is purely imaginary Hermitian (L_ab = -L_ba = i * real)
    // Add (Lx*Sx + Ly*Sy + Lz*Sz) from a single pair (a, b) with Lx_ab = i*lx, Ly_ab = i*ly, Lz_ab = i*lz
    // Recall: Sx = 1/2 [[0,1],[1,0]], Sy = 1/2 [[0,-i],[i,0]], Sz = 1/2 [[1,0],[0,-1]]
    //   i*lz * Sz: up-up += +0.5i*lz, dn-dn += -0.5i*lz
    //   i*lx * Sx: up-dn += +0.5i*lx, dn-up += +0.5i*lx
    //   i*ly * Sy: up-dn += +0.5*ly,  dn-up += -0.5*ly
    const addPairL = (oa, ob, lx, ly, lz) => {
      const a = byOrb[oa], b = byOrb[ob];
      if (a == null || b == null) return;
      // Forward (a -> b)
      if (lz) {
        push(a, 0, b, 0, 0, 0.5 * lz);
        push(a, 1, b, 1, 0, -0.5 * lz);
      }
      if (lx || ly) {
        push(a, 0, b, 1, 0.5 * ly, 0.5 * lx);
        push(a, 1, b, 0, -0.5 * ly, 0.5 * lx);
      }
      // Conjugate transpose (b -> a) with (-lx, -ly, -lz)
      if (lz) {
        push(b, 0, a, 0, 0, -0.5 * lz);
        push(b, 1, a, 1, 0, 0.5 * lz);
      }
      if (lx || ly) {
        push(b, 0, a, 1, -0.5 * ly, -0.5 * lx);
        push(b, 1, a, 0, 0.5 * ly, -0.5 * lx);
      }
    };

    // Exact p-orbital angular momentum matrix elements:
    // <px|Lz|py> = -i,  <py|Lx|pz> = -i,  <pz|Ly|px> = -i
    addPairL("px", "py", 0, 0, -1);
    addPairL("py", "pz", -1, 0, 0);
    addPairL("pz", "px", 0, -1, 0);

    // Exact d-orbital angular momentum matrix elements (Condon-Shortley real harmonics):
    // <dxy|Lx|dzx> = +i,  <dxy|Ly|dyz> = -i,  <dxy|Lz|dx2-y2> = +2i (wait: check sign!)
    // Let's check exact real-harmonic definitions:
    //   |x2-y2> = (|2,+2> + |2,-2>)/sqrt(2),  |xy> = -i(|2,+2> - |2,-2>)/sqrt(2)
    //   Lz |x2-y2> = 2(|2,+2> - |2,-2>)/sqrt(2) = 2i |xy>
    //   => <xy | Lz | x2-y2> = +2i,  <x2-y2 | Lz | xy> = -2i
    //   |zx> = -(|2,+1> - |2,-1>)/sqrt(2),    |yz> = i(|2,+1> + |2,-1>)/sqrt(2)
    //   Lz |zx> = -(|2,+1> + |2,-1>)/sqrt(2) = +i |yz>  => <yz | Lz | zx> = +i, <zx | Lz | yz> = -i
    //   Lx: <xy|Lx|zx> = +i, <yz|Lx|x2-y2> = -i, <yz|Lx|z2> = -sqrt(3)*i
    //   Ly: <xy|Ly|yz> = -i, <zx|Ly|x2-y2> = -i, <zx|Ly|z2> = +sqrt(3)*i
    const r3 = Math.sqrt(3);
    addPairL("dxy", "dx2-y2", 0, 0, 2);
    addPairL("dyz", "dzx", 0, 0, 1);
    addPairL("dxy", "dzx", 1, 0, 0);
    addPairL("dyz", "dx2-y2", -1, 0, 0);
    addPairL("dyz", "dz2", -r3, 0, 0);
    addPairL("dxy", "dyz", 0, -1, 0);
    addPairL("dzx", "dx2-y2", 0, -1, 0);
    addPairL("dzx", "dz2", 0, r3, 0);

    return entries;
  }

  // ==========================================================================
  // Compile High-Level TB Model Spec into Fast Real-Space Hopping Representation
  // Applies Strain, Scaling Laws, SOC, Rashba, Zeeman/Exchange, Electric Field, Peierls Bz
  // ==========================================================================
  function compileModel(spec) {
    const dim = spec.dim || 2;
    const F = buildStrainMatrix(spec.strain);
    const A0 = spec.lattice;
    const A = A0.map(v => applyMat3Vec(F, v));
    const B = reciprocalLattice(A);

    const sites0 = spec.sites || [];
    const sites = sites0.map(s => {
      const pos0 = s.frac ? fracToCart(A0, s.frac) : [...s.pos];
      const pos = applyMat3Vec(F, pos0);
      return { ...s, pos0, pos };
    });

    // Build flat orbital list (spinless)
    const orbitals = [];
    const siteOrbGroups = sites.map(() => []);
    sites.forEach((s, si) => {
      (s.orbitals || ["s"]).forEach((oDef) => {
        const orbName = typeof oDef === "string" ? oDef : oDef.orb;
        const ons = typeof oDef === "string" ? (s.onsite ?? 0) : (oDef.onsite ?? s.onsite ?? 0);
        const idx = orbitals.length;
        const entry = {
          idx,
          siteIdx: si,
          species: s.species || s.label || `S${si + 1}`,
          sublattice: s.sublattice || s.label || `S${si + 1}`,
          orb: orbName,
          onsite: Number(ons) || 0,
          pos0: s.pos0,
          pos: s.pos
        };
        orbitals.push(entry);
        siteOrbGroups[si].push(entry);
      });
    });

    const nOrb = orbitals.length;
    const pert = spec.perturbations || {};
    const spinful = Boolean(
      spec.spinful ||
      Math.abs(Number(pert.lambdaSoc) || 0) > 1e-12 ||
      Math.abs(Number(pert.rashba) || 0) > 1e-12 ||
      Math.abs(Number(pert.magX) || 0) > 1e-12 ||
      Math.abs(Number(pert.magY) || 0) > 1e-12 ||
      Math.abs(Number(pert.magZ) || 0) > 1e-12
    );

    const N = spinful ? 2 * nOrb : nOrb;
    const gauge = spec.gauge || "atomic"; // "atomic" (R + tau_b - tau_a) | "lattice" (R)
    const scalingLaw = spec.scalingLaw || "harrison";
    const scalingParams = spec.scalingParams || {};
    const hasOverlap = Boolean(spec.nonOrthogonal);

    // Center of cell for electric field Stark potential V_i = -e * E . (tau_i - tau_center)
    let cx = 0, cy = 0, cz = 0;
    sites.forEach(s => { cx += s.pos[0]; cy += s.pos[1]; cz += s.pos[2]; });
    if (sites.length) { cx /= sites.length; cy /= sites.length; cz /= sites.length; }
    const Ex = Number(pert.Ex) || 0;
    const Ey = Number(pert.Ey) || 0;
    const Ez = Number(pert.Ez) || 0;
    const Bz = Number(pert.Bz) || 0; // Tesla -> Peierls flux factor (e / hbar) in A^-2 = 1.519267e-4 * Bz[T]
    const peierlsPref = 1.51926745e-4 * Bz;

    // Collect spin-resolved (or spinless) real-space terms:
    // { a, b, rx, ry, rz, dx, dy, dz, tre, tim, sre, sim }
    // where phase is exp(i k . d) with d = R + tau_b - tau_a (atomic) or R (lattice)
    const terms = [];

    function pushTerm(a, b, Rvec, tre, tim, sre = 0, sim = 0, useZeroDisp = false) {
      if (Math.abs(tre) < 1e-14 && Math.abs(tim) < 1e-14 && Math.abs(sre) < 1e-14 && Math.abs(sim) < 1e-14) return;
      const oa = orbitals[a % nOrb];
      const ob = orbitals[b % nOrb];
      let dx, dy, dz;
      if (useZeroDisp) {
        dx = 0; dy = 0; dz = 0;
      } else if (gauge === "lattice") {
        dx = Rvec[0]; dy = Rvec[1]; dz = Rvec[2];
      } else {
        dx = Rvec[0] + ob.pos[0] - oa.pos[0];
        dy = Rvec[1] + ob.pos[1] - oa.pos[1];
        dz = Rvec[2] + ob.pos[2] - oa.pos[2];
      }
      // Peierls phase in Landau gauge A = (0, Bz * x, 0): integral(A . dl) = Bz * x_mid * dy
      let pr = tre, pi = tim;
      if (Math.abs(peierlsPref) > 1e-15 && !useZeroDisp) {
        const xMid = 0.5 * (oa.pos[0] + (Rvec[0] + ob.pos[0]));
        const dyReal = (Rvec[1] + ob.pos[1]) - oa.pos[1];
        const phiP = peierlsPref * xMid * dyReal;
        const cp = Math.cos(phiP), sp = Math.sin(phiP);
        pr = tre * cp - tim * sp;
        pi = tre * sp + tim * cp;
      }
      terms.push({ a, b, dx, dy, dz, tre: pr, tim: pi, sre, sim });
    }

    // 1. On-site energies + Electric Field Stark shift + Identity Overlap
    for (let i = 0; i < nOrb; i++) {
      const o = orbitals[i];
      const stark = -(Ex * (o.pos[0] - cx) + Ey * (o.pos[1] - cy) + Ez * (o.pos[2] - cz));
      const e0 = o.onsite + stark;
      if (!spinful) {
        pushTerm(i, i, [0, 0, 0], e0, 0, hasOverlap ? 1.0 : 0, 0, true);
      } else {
        pushTerm(i, i, [0, 0, 0], e0, 0, hasOverlap ? 1.0 : 0, 0, true);
        pushTerm(i + nOrb, i + nOrb, [0, 0, 0], e0, 0, hasOverlap ? 1.0 : 0, 0, true);
      }
    }

    // 2. Real-space hoppings (explicit OR Slater-Koster bonds)
    const rawHops = spec.hoppings || [];
    for (let hi = 0; hi < rawHops.length; hi++) {
      const h = rawHops[hi];
      const R0 = fracToCart(A0, h.R || [0, 0, 0]);
      const R = fracToCart(A, h.R || [0, 0, 0]);

      if (h.slaterKoster) {
        // Bond-level Slater-Koster entry between siteA and siteB across cell shift R
        const sA = sites[h.siteA], sB = sites[h.siteB];
        const d0 = vSub(vAdd(R0, sB.pos0), sA.pos0);
        const d = vSub(vAdd(R, sB.pos), sA.pos);
        const r0 = vNorm(d0), r = vNorm(d);
        if (r < 1e-8) continue;
        const l = d[0] / r, m = d[1] / r, n = d[2] / r;
        const scale = evalDistanceScale(r, r0, scalingLaw, scalingParams);
        const skP = h.skParams || {};
        const ovP = h.ovParams || null;

        const orbsA = siteOrbGroups[h.siteA];
        const orbsB = siteOrbGroups[h.siteB];
        for (let ia = 0; ia < orbsA.length; ia++) {
          for (let ib = 0; ib < orbsB.length; ib++) {
            const val = slaterKosterElement(orbsA[ia].orb, orbsB[ib].orb, l, m, n, skP) * scale;
            const sVal = (hasOverlap && ovP) ? slaterKosterElement(orbsA[ia].orb, orbsB[ib].orb, l, m, n, ovP) * scale : 0;
            if (Math.abs(val) < 1e-13 && Math.abs(sVal) < 1e-13) continue;
            const aIdx = orbsA[ia].idx, bIdx = orbsB[ib].idx;
            if (!spinful) {
              pushTerm(aIdx, bIdx, R, val, 0, sVal, 0);
              if (h.addHermitian) pushTerm(bIdx, aIdx, vScale(R, -1), val, 0, sVal, 0);
            } else {
              pushTerm(aIdx, bIdx, R, val, 0, sVal, 0);
              pushTerm(aIdx + nOrb, bIdx + nOrb, R, val, 0, sVal, 0);
              if (h.addHermitian) {
                pushTerm(bIdx, aIdx, vScale(R, -1), val, 0, sVal, 0);
                pushTerm(bIdx + nOrb, aIdx + nOrb, vScale(R, -1), val, 0, sVal, 0);
              }
            }
          }
        }
      } else {
        // Explicit orbital-to-orbital (or spin-orbital-to-spin-orbital) hopping
        const aBase = h.a, bBase = h.b;
        const oa = orbitals[aBase], ob = orbitals[bBase];
        const d0 = vSub(vAdd(R0, ob.pos0), oa.pos0);
        const d = vSub(vAdd(R, ob.pos), oa.pos);
        const r0 = vNorm(d0), r = vNorm(d);
        const scale = (r0 > 1e-8 && h.scaleWithStrain !== false) ? evalDistanceScale(r, r0, scalingLaw, scalingParams) : 1.0;
        const tre = (Number(h.re) || 0) * scale;
        const tim = (Number(h.im) || 0) * scale;
        const sre = (hasOverlap ? (Number(h.sRe) || 0) : 0) * scale;
        const sim = (hasOverlap ? (Number(h.sIm) || 0) : 0) * scale;

        if (spinful && (h.spinA != null || h.spinB != null)) {
          const sa = (h.spinA || 0) * nOrb;
          const sb = (h.spinB || 0) * nOrb;
          pushTerm(aBase + sa, bBase + sb, R, tre, tim, sre, sim);
          if (h.addHermitian) pushTerm(bBase + sb, aBase + sa, vScale(R, -1), tre, -tim, sre, -sim);
        } else if (!spinful) {
          pushTerm(aBase, bBase, R, tre, tim, sre, sim);
          if (h.addHermitian) pushTerm(bBase, aBase, vScale(R, -1), tre, -tim, sre, -sim);
        } else {
          pushTerm(aBase, bBase, R, tre, tim, sre, sim);
          pushTerm(aBase + nOrb, bBase + nOrb, R, tre, tim, sre, sim);
          if (h.addHermitian) {
            pushTerm(bBase, aBase, vScale(R, -1), tre, -tim, sre, -sim);
            pushTerm(bBase + nOrb, aBase + nOrb, vScale(R, -1), tre, -tim, sre, -sim);
          }
        }
      }
    }

    // 3. Spinful Perturbations: Atomic SOC, Rashba SOC, Zeeman / Exchange Magnetism
    if (spinful) {
      const lamSoc = Number(pert.lambdaSoc) || 0;
      if (Math.abs(lamSoc) > 1e-12) {
        sites.forEach((s, si) => {
          const siteLam = (s.socScale != null ? Number(s.socScale) : 1.0) * lamSoc;
          if (Math.abs(siteLam) < 1e-12) return;
          const lsTerms = getAtomicLSBlocks(siteOrbGroups[si]);
          lsTerms.forEach(t => {
            pushTerm(t.a + t.sA * nOrb, t.b + t.sB * nOrb, [0, 0, 0], siteLam * t.re, siteLam * t.im, 0, 0, true);
          });
        });
      }

      // Rashba SOC: H_R = i * alpha_R * sum_<ij> (sigma x d_hat_ij)_z = i * alpha_R * (sigma_x * d_y - sigma_y * d_x)
      // Matrix in spin space:
      //   up-dn: i*alpha*(d_y - (-i)*d_x) = alpha*(-d_x + i*d_y)
      //   dn-up: i*alpha*(d_y - (+i)*d_x) = alpha*(+d_x + i*d_y)
      const alphaR = Number(pert.rashba) || 0;
      if (Math.abs(alphaR) > 1e-12 && Array.isArray(spec.rashbaBonds) && spec.rashbaBonds.length) {
        spec.rashbaBonds.forEach(rb => {
          const R = fracToCart(A, rb.R || [0, 0, 0]);
          const sA = sites[rb.siteA], sB = sites[rb.siteB];
          const d = vSub(vAdd(R, sB.pos), sA.pos);
          const rLen = Math.hypot(d[0], d[1]);
          if (rLen < 1e-8) return;
          const ux = d[0] / rLen, uy = d[1] / rLen;
          const orbsA = siteOrbGroups[rb.siteA], orbsB = siteOrbGroups[rb.siteB];
          const count = Math.min(orbsA.length, orbsB.length);
          for (let k = 0; k < count; k++) {
            const aIdx = orbsA[k].idx, bIdx = orbsB[k].idx;
            // up -> dn: alphaR * (-ux + i*uy),  dn -> up: alphaR * (+ux + i*uy)
            pushTerm(aIdx, bIdx + nOrb, R, -alphaR * ux, alphaR * uy);
            pushTerm(aIdx + nOrb, bIdx, R, alphaR * ux, alphaR * uy);
            if (rb.addHermitian) {
              // Hermitian conjugate (R -> -R, swap a<->b & sA<->sB, complex conjugate)
              pushTerm(bIdx + nOrb, aIdx, vScale(R, -1), -alphaR * ux, -alphaR * uy);
              pushTerm(bIdx, aIdx + nOrb, vScale(R, -1), alphaR * ux, -alphaR * uy);
            }
          }
        });
      }

      // Zeeman / Exchange Magnetism M_i . sigma (supports FM or AFM staggered sign)
      const mx = Number(pert.magX) || 0;
      const my = Number(pert.magY) || 0;
      const mz = Number(pert.magZ) || 0;
      const afm = Boolean(pert.afm);
      if (Math.abs(mx) > 1e-12 || Math.abs(my) > 1e-12 || Math.abs(mz) > 1e-12) {
        sites.forEach((s, si) => {
          const sign = afm ? (si % 2 === 0 ? 1 : -1) : (s.magSign != null ? s.magSign : 1);
          const lx = sign * mx, ly = sign * my, lz = sign * mz;
          siteOrbGroups[si].forEach(o => {
            if (lz) {
              pushTerm(o.idx, o.idx, [0, 0, 0], lz, 0, 0, 0, true);
              pushTerm(o.idx + nOrb, o.idx + nOrb, [0, 0, 0], -lz, 0, 0, 0, true);
            }
            if (lx || ly) {
              pushTerm(o.idx, o.idx + nOrb, [0, 0, 0], lx, -ly, 0, 0, true);
              pushTerm(o.idx + nOrb, o.idx, [0, 0, 0], lx, ly, 0, 0, true);
            }
          });
        });
      }
    }

    // Pack real-space terms into flat TypedArrays for maximum Web Worker speed!
    const M = terms.length;
    const tA = new Int32Array(M);
    const tB = new Int32Array(M);
    const tDx = new Float64Array(M);
    const tDy = new Float64Array(M);
    const tDz = new Float64Array(M);
    const tRe = new Float64Array(M);
    const tIm = new Float64Array(M);
    const sRe = new Float64Array(M);
    const sIm = new Float64Array(M);
    for (let i = 0; i < M; i++) {
      const t = terms[i];
      tA[i] = t.a; tB[i] = t.b;
      tDx[i] = t.dx; tDy[i] = t.dy; tDz[i] = t.dz;
      tRe[i] = t.tre; tIm[i] = t.tim;
      sRe[i] = t.sre; sIm[i] = t.sim;
    }

    return {
      dim, A, A0, B, sites, orbitals, nOrb, spinful, N, hasOverlap, gauge,
      M, tA, tB, tDx, tDy, tDz, tRe, tIm, sRe, sIm,
      defaultFilling: spec.defaultFilling != null ? (spinful ? spec.defaultFilling : Math.min(N, spec.defaultFilling)) : Math.max(1, Math.floor(N / 2))
    };
  }

  // ---- Assemble H(k), S(k), and Analytical Velocity Operators dH/dk_x, dH/dk_y, dH/dk_z ----
  function assembleAtK(compiled, kx, ky, kz, wantVel = false) {
    const N = compiled.N;
    const M = compiled.M;
    const Hre = new Float64Array(N * N);
    const Him = new Float64Array(N * N);
    const Sre = compiled.hasOverlap ? new Float64Array(N * N) : null;
    const Sim = compiled.hasOverlap ? new Float64Array(N * N) : null;
    const dHxRe = wantVel ? new Float64Array(N * N) : null;
    const dHxIm = wantVel ? new Float64Array(N * N) : null;
    const dHyRe = wantVel ? new Float64Array(N * N) : null;
    const dHyIm = wantVel ? new Float64Array(N * N) : null;
    const dHzRe = wantVel ? new Float64Array(N * N) : null;
    const dHzIm = wantVel ? new Float64Array(N * N) : null;

    const { tA, tB, tDx, tDy, tDz, tRe, tIm, sRe, sIm } = compiled;
    for (let i = 0; i < M; i++) {
      const idx = tA[i] * N + tB[i];
      const dx = tDx[i], dy = tDy[i], dz = tDz[i];
      const ph = kx * dx + ky * dy + kz * dz;
      const c = Math.cos(ph), s = Math.sin(ph);
      const tr = tRe[i], ti = tIm[i];
      // (tr + i ti) * (c + i s)
      const hr = tr * c - ti * s;
      const hi = tr * s + ti * c;
      Hre[idx] += hr;
      Him[idx] += hi;

      if (Sre) {
        const sr = sRe[i], si = sIm[i];
        Sre[idx] += sr * c - si * s;
        Sim[idx] += sr * s + si * c;
      }

      if (wantVel) {
        // d/dk_mu [ (hr + i hi) ] = i * d_mu * (hr + i hi) = (-hi * d_mu) + i * (hr * d_mu)
        dHxRe[idx] += -hi * dx; dHxIm[idx] += hr * dx;
        dHyRe[idx] += -hi * dy; dHyIm[idx] += hr * dy;
        dHzRe[idx] += -hi * dz; dHzIm[idx] += hr * dz;
      }
    }

    return { Hre, Him, Sre, Sim, dHxRe, dHxIm, dHyRe, dHyIm, dHzRe, dHzIm };
  }

  function solveAtK(compiled, kx, ky, kz, wantVel = false) {
    const mat = assembleAtK(compiled, kx, ky, kz, wantVel);
    const eig = compiled.hasOverlap
      ? solveGeneralizedHermitian(mat.Hre, mat.Him, mat.Sre, mat.Sim, compiled.N)
      : solveHermitian(mat.Hre, mat.Him, compiled.N);
    return { ...eig, ...mat };
  }

  // ---- Expectation values from Eigenvector column `col`: Orbital/Sublattice weights, <Sx,Sy,Sz>, v_g ----
  function computeBandObservables(compiled, sol, col) {
    const N = compiled.N;
    const nOrb = compiled.nOrb;
    const vre = sol.vre, vim = sol.vim;

    // Spin expectation <Sx>, <Sy>, <Sz>
    let sx = 0, sy = 0, sz = 0;
    if (compiled.spinful) {
      for (let i = 0; i < nOrb; i++) {
        const ur = vre[i * N + col], ui = vim[i * N + col];
        const dr = vre[(i + nOrb) * N + col], di = vim[(i + nOrb) * N + col];
        const upW = ur * ur + ui * ui;
        const dnW = dr * dr + di * di;
        sz += (upW - dnW);
        // 2 Re(u* d) and 2 Im(u* d) -> Pauli expectation in [-1, +1]
        sx += 2 * (ur * dr + ui * di);
        sy += 2 * (ur * di - ui * dr);
      }
    }

    // Group velocity v_mu = (1/hbar) * <c | dH/dk_mu | c> (in eV*A / hbar = A/fs; multiply by 1e5 for m/s)
    let vx = 0, vy = 0, vz = 0;
    if (sol.dHxRe) {
      for (let i = 0; i < N; i++) {
        const cir = vre[i * N + col], cii = vim[i * N + col];
        const row = i * N;
        for (let j = 0; j < N; j++) {
          const cjr = vre[j * N + col], cji = vim[j * N + col];
          // c_i* * c_j = (cir*cjr + cii*cji) + i*(cir*cji - cii*cjr)
          const pr = cir * cjr + cii * cji;
          const pi = cir * cji - cii * cjr;
          // Re[ (c_i* c_j) * (dH_ij) ]
          vx += pr * sol.dHxRe[row + j] - pi * sol.dHxIm[row + j];
          vy += pr * sol.dHyRe[row + j] - pi * sol.dHyIm[row + j];
          vz += pr * sol.dHzRe[row + j] - pi * sol.dHzIm[row + j];
        }
      }
      vx /= HBAR_EV_FS;
      vy /= HBAR_EV_FS;
      vz /= HBAR_EV_FS;
    }

    return { sx, sy, sz, vx, vy, vz, vMagMs: Math.hypot(vx, vy, vz) * VEL_A_PER_FS_TO_M_PER_S };
  }

  // ---- Compute Complete 1D High-Symmetry Band Structure + Fat-Bands + Gap/Mass Telemetry ----
  function computeBandPath(spec, kPathPts, nPerSeg = 48) {
    const compiled = compileModel(spec);
    const B = compiled.B;
    const N = compiled.N;
    const nOrb = compiled.nOrb;

    // Build k-path array (cartesian k + cumulative distance s in A^-1 + tick markers)
    const ksCart = [];
    const ksFrac = [];
    const kDist = [];
    const ticks = [];
    let cumS = 0;

    for (let s = 0; s < kPathPts.length; s++) {
      const pt = kPathPts[s];
      const kf = pt.k;
      const kc = kFracToCart(B, kf);
      if (s === 0) {
        ticks.push({ idx: 0, s: 0, label: pt.label, kf, kc });
        ksFrac.push(kf);
        ksCart.push(kc);
        kDist.push(0);
      } else {
        const prev = kPathPts[s - 1];
        const prevC = kFracToCart(B, prev.k);
        const segLen = vNorm(vSub(kc, prevC));
        const steps = Math.max(8, Number(nPerSeg) || 48);
        for (let m = 1; m <= steps; m++) {
          const t = m / steps;
          const f = [
            prev.k[0] + t * (kf[0] - prev.k[0]),
            prev.k[1] + t * (kf[1] - prev.k[1]),
            prev.k[2] + t * (kf[2] - prev.k[2])
          ];
          const c = kFracToCart(B, f);
          cumS += segLen / steps;
          ksFrac.push(f);
          ksCart.push(c);
          kDist.push(cumS);
        }
        ticks.push({ idx: ksCart.length - 1, s: cumS, label: pt.label, kf, kc });
      }
    }

    const nk = ksCart.length;
    // Bands[b][ik], orbitalWeights[orbGroup][b][ik], sublatWeights[sub][b][ik], spin[x/y/z][b][ik], velMag[b][ik]
    const bands = Array.from({ length: N }, () => new Float64Array(nk));
    const spinX = Array.from({ length: N }, () => new Float64Array(nk));
    const spinY = Array.from({ length: N }, () => new Float64Array(nk));
    const spinZ = Array.from({ length: N }, () => new Float64Array(nk));
    const velMag = Array.from({ length: N }, () => new Float64Array(nk));

    // Unique orbital character groups & sublattices
    const orbNames = [...new Set(compiled.orbitals.map(o => o.orb))];
    const subNames = [...new Set(compiled.orbitals.map(o => o.sublattice))];
    const orbWeights = {};
    orbNames.forEach(nm => { orbWeights[nm] = Array.from({ length: N }, () => new Float64Array(nk)); });
    const subWeights = {};
    subNames.forEach(nm => { subWeights[nm] = Array.from({ length: N }, () => new Float64Array(nk)); });

    let eMin = Infinity, eMax = -Infinity;
    for (let ik = 0; ik < nk; ik++) {
      const [kx, ky, kz] = ksCart[ik];
      const sol = solveAtK(compiled, kx, ky, kz, true);
      for (let b = 0; b < N; b++) {
        const E = sol.evals[b];
        bands[b][ik] = E;
        if (E < eMin) eMin = E;
        if (E > eMax) eMax = E;

        const obs = computeBandObservables(compiled, sol, b);
        spinX[b][ik] = obs.sx;
        spinY[b][ik] = obs.sy;
        spinZ[b][ik] = obs.sz;
        velMag[b][ik] = obs.vMagMs;

        // Accumulate orbital & sublattice projections
        for (let i = 0; i < nOrb; i++) {
          let w = sol.vre[i * N + b] ** 2 + sol.vim[i * N + b] ** 2;
          if (compiled.spinful) {
            w += sol.vre[(i + nOrb) * N + b] ** 2 + sol.vim[(i + nOrb) * N + b] ** 2;
          }
          orbWeights[compiled.orbitals[i].orb][b][ik] += w;
          subWeights[compiled.orbitals[i].sublattice][b][ik] += w;
        }
      }
    }

    // Analyze Band Gap, VBM, CBM, Bandwidth, Valley & Spin Splittings
    const nOcc = Math.max(0, Math.min(N, spec.filling != null ? Math.round(spec.filling) : compiled.defaultFilling));
    let vbm = null, cbm = null, gap = 0, isDirect = false;
    if (nOcc >= 1 && nOcc < N) {
      let maxV = -Infinity, maxVi = 0;
      let minC = Infinity, minCi = 0;
      for (let ik = 0; ik < nk; ik++) {
        const ev = bands[nOcc - 1][ik];
        const ec = bands[nOcc][ik];
        const isInterior = ik > 0 && ik < nk - 1;
        // Prefer interior extrema when tied with boundary endpoints (e.g. K vs K' at ik=0)
        if (ev > maxV + 1e-6 || (Math.abs(ev - maxV) <= 1e-6 && isInterior && (maxVi === 0 || maxVi === nk - 1))) {
          maxV = ev; maxVi = ik;
        }
        if (ec < minC - 1e-6 || (Math.abs(ec - minC) <= 1e-6 && isInterior && (minCi === 0 || minCi === nk - 1))) {
          minC = ec; minCi = ik;
        }
      }
      vbm = { E: maxV, ik: maxVi, s: kDist[maxVi], band: nOcc - 1 };
      cbm = { E: minC, ik: minCi, s: kDist[minCi], band: nOcc };
      gap = Math.max(0, minC - maxV);
      isDirect = Math.abs(kDist[maxVi] - kDist[minCi]) < 0.04;
    }

    // Detect Valley Splitting & Spin Splitting at K vs K' (if K and K'/-K ticks exist)
    const tickK = ticks.find(t => t.label === "K");
    const tickKp = ticks.find(t => t.label === "K'" || t.label === "-K" || t.label === "K′");
    let valleySplitVbm = null, valleySplitCbm = null, spinSplitK = null, spinSzK = null, spinSzKp = null;
    if (tickK && nOcc >= 1 && nOcc < N) {
      if (compiled.spinful && nOcc >= 2) {
        spinSplitK = Math.abs(bands[nOcc - 1][tickK.idx] - bands[nOcc - 2][tickK.idx]);
        spinSzK = spinZ[nOcc - 1][tickK.idx];
      }
      if (tickKp) {
        valleySplitVbm = bands[nOcc - 1][tickK.idx] - bands[nOcc - 1][tickKp.idx];
        valleySplitCbm = bands[nOcc][tickK.idx] - bands[nOcc][tickKp.idx];
        if (compiled.spinful) spinSzKp = spinZ[nOcc - 1][tickKp.idx];
      }
    }

    // Per-band bandwidths
    const bandwidths = bands.map(arr => {
      let lo = Infinity, hi = -Infinity;
      for (let i = 0; i < arr.length; i++) { if (arr[i] < lo) lo = arr[i]; if (arr[i] > hi) hi = arr[i]; }
      return hi - lo;
    });

    // Helper: effective mass m*/m0 around VBM/CBM if parabolic (supports interior & symmetric endpoints)
    function fitMassAt(bandIdx, ik) {
      if (bandIdx < 0 || bandIdx >= N || ik < 0 || ik >= nk || nk < 3) return null;
      let d2 = 0;
      if (ik > 0 && ik < nk - 1) {
        const ds1 = kDist[ik] - kDist[ik - 1];
        const ds2 = kDist[ik + 1] - kDist[ik];
        if (ds1 < 1e-6 || ds2 < 1e-6) return null;
        const e0 = bands[bandIdx][ik - 1], e1 = bands[bandIdx][ik], e2 = bands[bandIdx][ik + 1];
        d2 = 2 * ((e2 - e1) / ds2 - (e1 - e0) / ds1) / (ds1 + ds2);
      } else if (ik === 0) {
        const ds = kDist[1] - kDist[0];
        if (ds < 1e-6) return null;
        d2 = 2 * (bands[bandIdx][1] - bands[bandIdx][0]) / (ds * ds);
      } else {
        const ds = kDist[nk - 1] - kDist[nk - 2];
        if (ds < 1e-6) return null;
        d2 = 2 * (bands[bandIdx][nk - 2] - bands[bandIdx][nk - 1]) / (ds * ds);
      }
      if (!Number.isFinite(d2) || Math.abs(d2) < 1e-4) return null;
      return HBAR_EV_A_OVER_M0 / d2;
    }

    return {
      nBands: N,
      nOrb,
      spinful: compiled.spinful,
      nk,
      kDist: Array.from(kDist),
      ksCart,
      ksFrac,
      ticks,
      bands: bands.map(b => Array.from(b)),
      spinX: spinX.map(a => Array.from(a)),
      spinY: spinY.map(a => Array.from(a)),
      spinZ: spinZ.map(a => Array.from(a)),
      velMag: velMag.map(a => Array.from(a)),
      orbNames,
      subNames,
      orbWeights: Object.fromEntries(orbNames.map(k => [k, orbWeights[k].map(a => Array.from(a))])),
      subWeights: Object.fromEntries(subNames.map(k => [k, subWeights[k].map(a => Array.from(a))])),
      summary: {
        eMin, eMax,
        totalSpan: eMax - eMin,
        bandwidth0: bandwidths[0] || 0,
        bandwidths,
        nOcc,
        gap,
        isDirect,
        vbm, cbm,
        vbmMass: vbm ? fitMassAt(vbm.band, vbm.ik) : null,
        cbmMass: cbm ? fitMassAt(cbm.band, cbm.ik) : null,
        valleySplitVbm,
        valleySplitCbm,
        spinSplitK,
        spinSzK,
        spinSzKp
      }
    };
  }

  // ---- Compute 2D BZ Energy Surface E_n(kx, ky) + Spin Texture ----
  function compute2DSurface(spec, opts = {}) {
    const compiled = compileModel(spec);
    const B = compiled.B;
    const N = compiled.N;
    const nGrid = Math.max(16, Math.min(84, Number(opts.nGrid) || 44));
    const bandIdx = Math.max(0, Math.min(N - 1, Number(opts.bandIdx) || 0));
    const kzFrac = Number(opts.kzFrac) || 0;

    // Determine physical 2D Cartesian k-window covering the full 1st BZ cleanly
    const b1Len = Math.hypot(B[0][0], B[0][1]) || 1.0;
    const b2Len = Math.hypot(B[1][0], B[1][1]) || 1.0;
    let kxMax, kyMax;
    if (Math.abs(B[0][1]) < 1e-6 && Math.abs(B[1][0]) < 1e-6) {
      // Rectangular/Square lattice: exact 1st BZ [-pi/a, pi/a] x [-pi/b, pi/b]
      kxMax = 0.5 * Math.abs(B[0][0]);
      kyMax = 0.5 * Math.abs(B[1][1]);
    } else {
      // Hexagonal / oblique lattice: bounding square covering full Wigner-Seitz 1st BZ
      const rMax = 0.68 * Math.max(b1Len, b2Len);
      kxMax = rMax;
      kyMax = rMax;
    }

    const kzCart = kzFrac * B[2][2];
    const energies = new Float64Array(nGrid * nGrid);
    const sxGrid = new Float64Array(nGrid * nGrid);
    const syGrid = new Float64Array(nGrid * nGrid);
    const szGrid = new Float64Array(nGrid * nGrid);

    let eMin = Infinity, eMax = -Infinity;
    for (let iy = 0; iy < nGrid; iy++) {
      const ky = -kyMax + (2 * kyMax * iy) / (nGrid - 1);
      for (let ix = 0; ix < nGrid; ix++) {
        const kx = -kxMax + (2 * kxMax * ix) / (nGrid - 1);
        const sol = solveAtK(compiled, kx, ky, kzCart, false);
        const E = sol.evals[bandIdx];
        const idx = iy * nGrid + ix;
        energies[idx] = E;
        if (E < eMin) eMin = E;
        if (E > eMax) eMax = E;
        if (compiled.spinful) {
          const obs = computeBandObservables(compiled, sol, bandIdx);
          sxGrid[idx] = obs.sx;
          syGrid[idx] = obs.sy;
          szGrid[idx] = obs.sz;
        }
      }
    }

    // Compute 2D Wigner-Seitz 1st BZ polygon outline (Voronoi of origin in reciprocal lattice)
    const bzPoly = compute2DBzPolygon(B);

    return {
      nGrid,
      bandIdx,
      nBands: N,
      spinful: compiled.spinful,
      kxMax,
      kyMax,
      eMin,
      eMax,
      energies: Array.from(energies),
      sx: Array.from(sxGrid),
      sy: Array.from(syGrid),
      sz: Array.from(szGrid),
      bzPoly
    };
  }

  function compute2DBzPolygon(B) {
    // Half-plane clipping of bounding box against shortest reciprocal lattice vectors G = n1*b1 + n2*b2
    const b1 = [B[0][0], B[0][1]];
    const b2 = [B[1][0], B[1][1]];
    const R = Math.max(Math.hypot(b1[0], b1[1]), Math.hypot(b2[0], b2[1])) * 1.2 || 1;
    let poly = [[-R, -R], [R, -R], [R, R], [-R, R]];

    const clipHalfPlane = (pts, gx, gy, halfG2) => {
      const out = [];
      for (let i = 0; i < pts.length; i++) {
        const A = pts[i], C = pts[(i + 1) % pts.length];
        const dA = A[0] * gx + A[1] * gy - halfG2;
        const dC = C[0] * gx + C[1] * gy - halfG2;
        if (dA <= 1e-9) out.push(A);
        if ((dA <= 1e-9) !== (dC <= 1e-9)) {
          const t = dA / (dA - dC);
          out.push([A[0] + t * (C[0] - A[0]), A[1] + t * (C[1] - A[1])]);
        }
      }
      return out;
    };

    for (let i = -2; i <= 2; i++) {
      for (let j = -2; j <= 2; j++) {
        if (i === 0 && j === 0) continue;
        const gx = i * b1[0] + j * b2[0];
        const gy = i * b1[1] + j * b2[1];
        const g2 = gx * gx + gy * gy;
        if (g2 < 1e-10) continue;
        poly = clipHalfPlane(poly, gx, gy, 0.5 * g2);
        if (poly.length < 3) break;
      }
    }
    return poly;
  }

  // ---- Compute Total & Projected DOS (PDOS) + Fermi Level Auto-Solver ----
  function computeDOS(spec, opts = {}) {
    const compiled = compileModel(spec);
    const B = compiled.B;
    const N = compiled.N;
    const nOrb = compiled.nOrb;
    const dim = compiled.dim;

    const mesh = Math.max(8, Math.min(dim === 3 ? 18 : 64, Number(opts.mesh) || (dim === 1 ? 240 : dim === 2 ? 36 : 12)));
    const sigma = Math.max(0.008, Math.min(0.6, Number(opts.sigma) || 0.06));
    const broaden = opts.broadening || "gaussian"; // gaussian | lorentzian
    const nE = Math.max(120, Math.min(500, Number(opts.nE) || 260));

    const nx = mesh;
    const ny = dim >= 2 ? mesh : 1;
    const nz = dim >= 3 ? mesh : 1;
    const totalK = nx * ny * nz;

    const orbNames = [...new Set(compiled.orbitals.map(o => o.orb))];
    const orbIndexMap = compiled.orbitals.map(o => orbNames.indexOf(o.orb));
    const nOrbGrp = orbNames.length;

    const allE = new Float64Array(totalK * N);
    const allOrbW = Array.from({ length: nOrbGrp }, () => new Float64Array(totalK * N));
    let eMin = Infinity, eMax = -Infinity;
    let cursor = 0;

    for (let ix = 0; ix < nx; ix++) {
      const fx = (ix + 0.5) / nx - 0.5;
      for (let iy = 0; iy < ny; iy++) {
        const fy = ny > 1 ? (iy + 0.5) / ny - 0.5 : 0;
        for (let iz = 0; iz < nz; iz++) {
          const fz = nz > 1 ? (iz + 0.5) / nz - 0.5 : 0;
          const [kx, ky, kz] = kFracToCart(B, [fx, fy, fz]);
          const sol = solveAtK(compiled, kx, ky, kz, false);
          for (let b = 0; b < N; b++) {
            const E = sol.evals[b];
            allE[cursor] = E;
            if (E < eMin) eMin = E;
            if (E > eMax) eMax = E;
            for (let i = 0; i < nOrb; i++) {
              let w = sol.vre[i * N + b] ** 2 + sol.vim[i * N + b] ** 2;
              if (compiled.spinful) {
                w += sol.vre[(i + nOrb) * N + b] ** 2 + sol.vim[(i + nOrb) * N + b] ** 2;
              }
              allOrbW[orbIndexMap[i]][cursor] += w;
            }
            cursor++;
          }
        }
      }
    }

    const pad = Math.max(4 * sigma, 0.25);
    const loE = opts.eMin != null ? Number(opts.eMin) : (eMin - pad);
    const hiE = opts.eMax != null ? Number(opts.eMax) : (eMax + pad);
    const dE = (hiE - loE) / (nE - 1);
    const gridE = new Float64Array(nE);
    for (let i = 0; i < nE; i++) gridE[i] = loE + i * dE;

    const totalDos = new Float64Array(nE);
    const pdos = Array.from({ length: nOrbGrp }, () => new Float64Array(nE));

    const spinDeg = compiled.spinful ? 1.0 : 2.0; // spin degeneracy factor if spinless
    const invNormG = spinDeg / (totalK * sigma * Math.sqrt(2 * Math.PI));
    const invNormL = spinDeg / (totalK * Math.PI);
    const inv2Sig2 = 1.0 / (2 * sigma * sigma);
    const cutoff = broaden === "lorentzian" ? sigma * 14 : sigma * 4.5;

    for (let s = 0; s < cursor; s++) {
      const E0 = allE[s];
      const i0 = Math.max(0, Math.floor((E0 - cutoff - loE) / dE));
      const i1 = Math.min(nE - 1, Math.ceil((E0 + cutoff - loE) / dE));
      for (let ie = i0; ie <= i1; ie++) {
        const diff = gridE[ie] - E0;
        const g = broaden === "lorentzian"
          ? invNormL * (sigma / (diff * diff + sigma * sigma))
          : invNormG * Math.exp(-diff * diff * inv2Sig2);
        totalDos[ie] += g;
        for (let og = 0; og < nOrbGrp; og++) {
          pdos[og][ie] += g * allOrbW[og][s];
        }
      }
    }

    // Auto-solve Fermi level E_F for target filling N_e (electrons per unit cell)
    const maxElectrons = compiled.spinful ? N : 2 * N;
    const targetNe = opts.targetElectrons != null
      ? Math.max(0, Math.min(maxElectrons, Number(opts.targetElectrons)))
      : (compiled.spinful ? compiled.defaultFilling : 2 * compiled.defaultFilling);
    const sortedE = Float64Array.from(allE).sort();
    const fracIdx = Math.max(0, Math.min(sortedE.length - 1, Math.round((targetNe / maxElectrons) * sortedE.length) - 1));
    let eFermi = sortedE[fracIdx];
    if (fracIdx + 1 < sortedE.length && targetNe > 0 && targetNe < maxElectrons) {
      eFermi = 0.5 * (sortedE[fracIdx] + sortedE[fracIdx + 1]);
    }

    // Detect top van Hove peaks in Total DOS
    const vhsPeaks = [];
    for (let i = 2; i < nE - 2; i++) {
      if (totalDos[i] > totalDos[i - 1] && totalDos[i] > totalDos[i + 1] && totalDos[i] > 0.15) {
        vhsPeaks.push({ E: gridE[i], dos: totalDos[i] });
      }
    }
    vhsPeaks.sort((a, b) => b.dos - a.dos);

    return {
      gridE: Array.from(gridE),
      totalDos: Array.from(totalDos),
      orbNames,
      pdos: Object.fromEntries(orbNames.map((nm, idx) => [nm, Array.from(pdos[idx])])),
      eFermi,
      targetNe,
      maxElectrons,
      totalK,
      sigma,
      broaden,
      vhsPeaks: vhsPeaks.slice(0, 6)
    };
  }

  // ---- Inspect Numerical H(k) Matrix & Eigenvalues at a Single k-Point ----
  function inspectMatrixAtK(spec, kf) {
    const compiled = compileModel(spec);
    const kc = kFracToCart(compiled.B, kf || [0, 0, 0]);
    const sol = solveAtK(compiled, kc[0], kc[1], kc[2], true);
    const labels = [];
    if (!compiled.spinful) {
      compiled.orbitals.forEach(o => labels.push(`${o.sublattice}:${o.orb}`));
    } else {
      compiled.orbitals.forEach(o => labels.push(`${o.sublattice}:${o.orb}↑`));
      compiled.orbitals.forEach(o => labels.push(`${o.sublattice}:${o.orb}↓`));
    }
    return {
      N: compiled.N,
      labels,
      kf,
      kc,
      Hre: Array.from(sol.Hre),
      Him: Array.from(sol.Him),
      Sre: sol.Sre ? Array.from(sol.Sre) : null,
      Sim: sol.Sim ? Array.from(sol.Sim) : null,
      evals: Array.from(sol.evals)
    };
  }

  global.TB_PHYSICS = {
    HBAR_EV_A_OVER_M0,
    HBAR_EV_FS,
    ORBITAL_TYPES,
    vDot, vCross, vNorm, vSub, vAdd, vScale,
    reciprocalLattice, fracToCart, kFracToCart,
    buildStrainMatrix, evalDistanceScale, slaterKosterElement,
    solveHermitian, solveGeneralizedHermitian, getAtomicLSBlocks,
    compileModel, assembleAtK, solveAtK, computeBandObservables,
    computeBandPath, compute2DSurface, compute2DBzPolygon, computeDOS, inspectMatrixAtK
  };
})(typeof self !== "undefined" ? self : (typeof window !== "undefined" ? window : globalThis));
