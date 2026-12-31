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

  function isDOrbital(orb) {
    return orb === "dz2" || orb === "dxy" || orb === "dyz" || orb === "dzx" || orb === "dx2-y2";
  }

  function getHarrisonEta(orbA, orbB) {
    const dA = isDOrbital(orbA), dB = isDOrbital(orbB);
    if (dA && dB) return 5.0; // Harrison V_dd ~ r^-5
    if (dA || dB) return 3.5; // Harrison V_pd, V_sd ~ r^-3.5
    return 2.0;               // Harrison V_pp, V_sp, V_ss ~ r^-2
  }

  // ---- Distance Scaling Laws for Hoppings under Strain ----
  function evalDistanceScale(r, r0, law, params, orbA, orbB) {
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
    // Default: Orbital-dependent Harrison scaling V(r) = V(r0) * (r0 / r)^eta (dd:5, pd:3.5, pp/sp/ss:2)
    const eta = (orbA && orbB) ? getHarrisonEta(orbA, orbB) : (Number.isFinite(p.eta) ? p.eta : 2.0);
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

      // A_sub <- A_sub - u q^H - q u^H (exploit Hermiticity: compute lower triangle & mirror upper -> 2x faster!)
      for (let i = k + 1; i < n; i++) {
        const uri = ure[i], uii = uim[i];
        const qri = pre[i], qii = pim[i];
        const rowOff = i * n;
        for (let j = k + 1; j <= i; j++) {
          const urj = ure[j], uij = uim[j];
          const qrj = pre[j], qij = pim[j];
          const dr = (uri * qrj + uii * qij) + (qri * urj + qii * uij);
          const di = (uii * qrj - uri * qij) + (qii * urj - qri * uij);
          const nr = Are[rowOff + j] - dr;
          const ni = Aim[rowOff + j] - di;
          Are[rowOff + j] = nr;
          Aim[rowOff + j] = ni;
          if (i !== j) {
            Are[j * n + i] = nr;
            Aim[j * n + i] = -ni;
          }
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

  // ---- Ultra-Fast Eigenvalues-Only Complex Hermitian Eigensolver (Exact < 1e-13 eV) ----
  // Skips Q accumulation, Givens Z accumulation (tql1 O(N^2) instead of tql2 O(N^3)), and V=Q*Z!
  // Achieves ~6x-8x speedup over full solveHermitian for DFT-to-TB fitting & BZ mesh scans.
  function solveHermitianValuesOnly(Hre, Him, n) {
    if (n === 1) return { evals: new Float64Array([Hre[0]]), vre: null, vim: null };
    if (n === 2) {
      const a = Hre[0], d = Hre[3];
      const br = Hre[1], bi = Him[1];
      const halfSum = 0.5 * (a + d);
      const r = Math.hypot(0.5 * (a - d), Math.hypot(br, bi));
      return { evals: new Float64Array([halfSum - r, halfSum + r]), vre: null, vim: null };
    }

    const Are = new Float64Array(Hre);
    const Aim = new Float64Array(Him);
    for (let i = 0; i < n; i++) {
      Aim[i * n + i] = 0;
      for (let j = i + 1; j < n; j++) {
        const re = 0.5 * (Are[i * n + j] + Are[j * n + i]);
        const im = 0.5 * (Aim[i * n + j] - Aim[j * n + i]);
        Are[i * n + j] = re; Aim[i * n + j] = im;
        Are[j * n + i] = re; Aim[j * n + i] = -im;
      }
    }

    const diag = new Float64Array(n);
    const off = new Float64Array(n);
    const ure = new Float64Array(n);
    const uim = new Float64Array(n);
    const pre = new Float64Array(n);
    const pim = new Float64Array(n);

    for (let k = 0; k < n - 1; k++) {
      let norm2 = 0;
      for (let i = k + 1; i < n; i++) {
        const r = Are[i * n + k], im = Aim[i * n + k];
        norm2 += r * r + im * im;
      }
      const norm = Math.sqrt(norm2);
      if (norm < 1e-15) { off[k] = 0; continue; }

      const x0r = Are[(k + 1) * n + k], x0i = Aim[(k + 1) * n + k];
      const x0Abs = Math.hypot(x0r, x0i);
      const phr = x0Abs > 1e-15 ? x0r / x0Abs : 1.0;
      const phi = x0Abs > 1e-15 ? x0i / x0Abs : 0.0;

      for (let i = k + 1; i < n; i++) {
        ure[i] = Are[i * n + k];
        uim[i] = Aim[i * n + k];
      }
      ure[k + 1] += phr * norm;
      uim[k + 1] += phi * norm;

      let uNorm2 = 0;
      for (let i = k + 1; i < n; i++) uNorm2 += ure[i] * ure[i] + uim[i] * uim[i];
      if (uNorm2 < 1e-30) { off[k] = norm; continue; }
      const beta = 2.0 / uNorm2;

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

      let uhp = 0;
      for (let i = k + 1; i < n; i++) uhp += ure[i] * pre[i] + uim[i] * pim[i];
      const K = 0.5 * beta * uhp;
      for (let i = k + 1; i < n; i++) { pre[i] -= K * ure[i]; pim[i] -= K * uim[i]; }

      for (let i = k + 1; i < n; i++) {
        const uri = ure[i], uii = uim[i];
        const qri = pre[i], qii = pim[i];
        const rowOff = i * n;
        for (let j = k + 1; j <= i; j++) {
          const urj = ure[j], uij = uim[j];
          const qrj = pre[j], qij = pim[j];
          const dr = (uri * qrj + uii * qij) + (qri * urj + qii * uij);
          const di = (uii * qrj - uri * qij) + (qii * urj - qri * uij);
          const nr = Are[rowOff + j] - dr;
          const ni = Aim[rowOff + j] - di;
          Are[rowOff + j] = nr; Aim[rowOff + j] = ni;
          if (i !== j) { Are[j * n + i] = nr; Aim[j * n + i] = -ni; }
        }
        Aim[rowOff + i] = 0;
      }

      const gr = -phr, gi = -phi;
      const rk1 = (k + 1) * n;
      for (let j = k + 2; j < n; j++) {
        const ar = Are[rk1 + j], ai = Aim[rk1 + j];
        const nr = ar * gr + ai * gi;
        const ni = ai * gr - ar * gi;
        Are[rk1 + j] = nr; Aim[rk1 + j] = ni;
        Are[j * n + (k + 1)] = nr; Aim[j * n + (k + 1)] = -ni;
      }
      off[k] = norm;
    }

    for (let i = 0; i < n; i++) diag[i] = Are[i * n + i];

    // EISPACK tql1: O(N^2) eigenvalues-only implicit QL with Wilkinson shift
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
          }
          diag[l] -= p;
          e[l] = g;
          e[m] = 0.0;
        }
      } while (m !== l);
    }

    diag.sort();
    return { evals: diag, vre: null, vim: null };
  }

  // ---- Generalized Complex Hermitian Eigensolver: H c = E S c (Lowdin S^{-1/2}) ----
  function solveGeneralizedHermitian(Hre, Him, Sre, Sim, n, wantVecs = true) {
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

    const res = wantVecs ? solveHermitian(Htre, Htim, n) : solveHermitianValuesOnly(Htre, Htim, n);
    if (!wantVecs) {
      return { evals: res.evals, vre: null, vim: null, overlapMinEig: minLam };
    }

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
    const Ex = Number(pert.Ex ?? pert.efield?.[0]) || 0;
    const Ey = Number(pert.Ey ?? pert.efield?.[1]) || 0;
    const Ez = Number(pert.Ez ?? pert.efield?.[2]) || 0;
    const Bz = Number(pert.Bz ?? pert.bzTesla) || 0; // Tesla -> Peierls flux factor (e / hbar) in A^-2 = 1.519267e-4 * Bz[T]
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
      const vx = useZeroDisp ? 0 : (Rvec[0] + ob.pos[0] - oa.pos[0]);
      const vy = useZeroDisp ? 0 : (Rvec[1] + ob.pos[1] - oa.pos[1]);
      const vz = useZeroDisp ? 0 : (Rvec[2] + ob.pos[2] - oa.pos[2]);
      if (useZeroDisp) {
        dx = 0; dy = 0; dz = 0;
      } else if (gauge === "lattice") {
        dx = Rvec[0]; dy = Rvec[1]; dz = Rvec[2];
      } else {
        dx = vx; dy = vy; dz = vz;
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
      terms.push({ a, b, dx, dy, dz, vx, vy, vz, tre: pr, tim: pi, sre, sim });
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
        const skP = h.skParams || {};
        const ovP = h.ovParams || null;
        const orbsA = siteOrbGroups[h.siteA];
        const orbsB = siteOrbGroups[h.siteB];
        for (let ia = 0; ia < orbsA.length; ia++) {
          for (let ib = 0; ib < orbsB.length; ib++) {
            const scale = evalDistanceScale(r, r0, scalingLaw, scalingParams, orbsA[ia].orb, orbsB[ib].orb);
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
        const scale = (r0 > 1e-8 && h.scaleWithStrain !== false) ? evalDistanceScale(r, r0, scalingLaw, scalingParams, oa.orb, ob.orb) : 1.0;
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
      // Also includes field-induced Stark-Rashba coupling (alpha_E = 0.035 * Ez) for 2D planar layers!
      const zSpread = sites.reduce((acc, s) => Math.max(acc, Math.abs(s.pos[2] - cz)), 0);
      const starkRashba = (dim === 2 && zSpread < 0.15 && Math.abs(Ez) > 1e-6) ? (0.035 * Ez) : 0;
      const alphaR = (Number(pert.rashba) || 0) + starkRashba;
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
    const tVx = new Float64Array(M);
    const tVy = new Float64Array(M);
    const tVz = new Float64Array(M);
    const tRe = new Float64Array(M);
    const tIm = new Float64Array(M);
    const sRe = new Float64Array(M);
    const sIm = new Float64Array(M);
    for (let i = 0; i < M; i++) {
      const t = terms[i];
      tA[i] = t.a; tB[i] = t.b;
      tDx[i] = t.dx; tDy[i] = t.dy; tDz[i] = t.dz;
      tVx[i] = t.vx; tVy[i] = t.vy; tVz[i] = t.vz;
      tRe[i] = t.tre; tIm[i] = t.tim;
      sRe[i] = t.sre; sIm[i] = t.sim;
    }

    // Precompute exact atomic orbital angular momentum L_z operator (Condon-Shortley real harmonics)
    // <px|Lz|py> = -i, <dxy|Lz|dx2-y2> = +2i, <dyz|Lz|dzx> = +i (purely imaginary Hermitian Lz = i * im)
    const lzPairs = [];
    siteOrbGroups.forEach(group => {
      const byO = {};
      group.forEach(o => { byO[o.orb] = o.idx; });
      const addLz = (oa, ob, imVal) => {
        const a = byO[oa], b = byO[ob];
        if (a == null || b == null) return;
        lzPairs.push({ a, b, im: imVal });
        lzPairs.push({ a: b, b: a, im: -imVal });
        if (spinful) {
          lzPairs.push({ a: a + nOrb, b: b + nOrb, im: imVal });
          lzPairs.push({ a: b + nOrb, b: a + nOrb, im: -imVal });
        }
      };
      addLz("px", "py", -1);
      addLz("dxy", "dx2-y2", 2);
      addLz("dyz", "dzx", 1);
    });

    const rawFold = Array.isArray(spec.supercellFold) && spec.supercellFold.length === 3
      ? spec.supercellFold.map(v => Math.max(1, Math.min(6, Math.round(Number(v) || 1))))
      : [1, 1, 1];
    const foldFactor = rawFold[0] * rawFold[1] * rawFold[2];
    const defFill = spec.defaultFilling != null
      ? (spinful ? (spec.spinful ? spec.defaultFilling : Math.min(N, 2 * spec.defaultFilling)) : Math.min(N, spec.defaultFilling))
      : Math.max(1, Math.floor(N / 2));
    const sb = classifySpinBlocks(nOrb, spinful, tA, tB, tDx, tDy, tDz, tRe, tIm, M);

    return {
      __compiled: true,
      dim, A, A0, B, sites, orbitals, nOrb, spinful, N, hasOverlap, gauge,
      M, tA, tB, tDx, tDy, tDz, tVx, tVy, tVz, tRe, tIm, sRe, sIm,
      lzPairs,
      hasLz: lzPairs.length > 0,
      spinBlockMode: sb.mode,
      upIdx: sb.upIdx,
      dnIdx: sb.dnIdx,
      supercellFold: rawFold,
      foldFactor,
      Nfold: N * foldFactor,
      defaultFilling: defFill,
      defaultFillingFolded: defFill * foldFactor
    };
  }

  // ---- Exact Spin-Block Structure Detector (Enables 4x-8x Block-Diagonal Acceleration!) ----
  function classifySpinBlocks(nOrb, spinful, tA, tB, tDx, tDy, tDz, tRe, tIm, M) {
    if (!spinful) return { mode: "spinless", upIdx: null, dnIdx: null };
    const up = [];
    const dn = [];
    for (let i = 0; i < M; i++) {
      const aUp = tA[i] < nOrb;
      const bUp = tB[i] < nOrb;
      if (aUp !== bUp) {
        if (Math.abs(tRe[i]) > 1e-13 || Math.abs(tIm[i]) > 1e-13) {
          return { mode: "coupled", upIdx: null, dnIdx: null };
        }
        continue;
      }
      if (aUp) up.push(i); else dn.push(i);
    }
    let identical = up.length === dn.length;
    if (identical) {
      for (let k = 0; k < up.length; k++) {
        const ui = up[k], di = dn[k];
        if (tA[ui] !== (tA[di] - nOrb) || tB[ui] !== (tB[di] - nOrb) ||
            Math.abs(tDx[ui] - tDx[di]) > 1e-11 || Math.abs(tDy[ui] - tDy[di]) > 1e-11 || Math.abs(tDz[ui] - tDz[di]) > 1e-11 ||
            Math.abs(tRe[ui] - tRe[di]) > 1e-12 || Math.abs(tIm[ui] - tIm[di]) > 1e-12) {
          identical = false;
          break;
        }
      }
    }
    return {
      mode: identical ? "degenerate" : "decoupled",
      upIdx: Int32Array.from(up),
      dnIdx: Int32Array.from(dn)
    };
  }

  // ---- Assemble H(k), S(k), and Exact Gauge-Invariant Velocity Operators dH/dk_mu + i[H, r_mu] ----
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
    const dSxRe = (wantVel && compiled.hasOverlap) ? new Float64Array(N * N) : null;
    const dSxIm = (wantVel && compiled.hasOverlap) ? new Float64Array(N * N) : null;
    const dSyRe = (wantVel && compiled.hasOverlap) ? new Float64Array(N * N) : null;
    const dSyIm = (wantVel && compiled.hasOverlap) ? new Float64Array(N * N) : null;

    const { tA, tB, tDx, tDy, tDz, tVx, tVy, tVz, tRe, tIm, sRe, sIm } = compiled;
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

      let sr = 0, si = 0;
      if (Sre) {
        const s0r = sRe[i], s0i = sIm[i];
        sr = s0r * c - s0i * s;
        si = s0r * s + s0i * c;
        Sre[idx] += sr;
        Sim[idx] += si;
      }

      if (wantVel) {
        // Exact physical displacement R + tau_b - tau_a ensures 100% gauge-invariant velocity in BOTH atomic & lattice gauges!
        const vx = tVx[i], vy = tVy[i], vz = tVz[i];
        dHxRe[idx] += -hi * vx; dHxIm[idx] += hr * vx;
        dHyRe[idx] += -hi * vy; dHyIm[idx] += hr * vy;
        dHzRe[idx] += -hi * vz; dHzIm[idx] += hr * vz;
        if (dSxRe) {
          dSxRe[idx] += -si * vx; dSxIm[idx] += sr * vx;
          dSyRe[idx] += -si * vy; dSyIm[idx] += sr * vy;
        }
      }
    }

    return { Hre, Him, Sre, Sim, dHxRe, dHxIm, dHyRe, dHyIm, dHzRe, dHzIm, dSxRe, dSxIm, dSyRe, dSyIm };
  }

  function assembleSpinBlockAtK(compiled, idxList, rowShift, kx, ky, kz) {
    const n = compiled.nOrb;
    const Hre = new Float64Array(n * n);
    const Him = new Float64Array(n * n);
    const { tA, tB, tDx, tDy, tDz, tRe, tIm } = compiled;
    for (let p = 0; p < idxList.length; p++) {
      const i = idxList[p];
      const idx = (tA[i] - rowShift) * n + (tB[i] - rowShift);
      const ph = kx * tDx[i] + ky * tDy[i] + kz * tDz[i];
      const c = Math.cos(ph), s = Math.sin(ph);
      const tr = tRe[i], ti = tIm[i];
      Hre[idx] += tr * c - ti * s;
      Him[idx] += tr * s + ti * c;
    }
    return { Hre, Him };
  }

  function solveAtK(compiled, kx, ky, kz, wantVel = false, wantVecs = true) {
    const mode = compiled.spinBlockMode;
    if (!compiled.hasOverlap && (mode === "degenerate" || mode === "decoupled") && compiled.upIdx) {
      const n = compiled.nOrb;
      const N = compiled.N;
      const upMat = assembleSpinBlockAtK(compiled, compiled.upIdx, 0, kx, ky, kz);
      const eigUp = wantVecs ? solveHermitian(upMat.Hre, upMat.Him, n) : solveHermitianValuesOnly(upMat.Hre, upMat.Him, n);

      let evals, vre = null, vim = null;
      let dnMat = null;
      if (mode === "degenerate") {
        evals = new Float64Array(N);
        if (wantVecs) {
          vre = new Float64Array(N * N);
          vim = new Float64Array(N * N);
          for (let k = 0; k < n; k++) {
            const c0 = 2 * k, c1 = c0 + 1;
            evals[c0] = eigUp.evals[k];
            evals[c1] = eigUp.evals[k];
            for (let i = 0; i < n; i++) {
              const vr = eigUp.vre[i * n + k], vi = eigUp.vim[i * n + k];
              vre[i * N + c0] = vr; vim[i * N + c0] = vi;
              vre[(i + n) * N + c1] = vr; vim[(i + n) * N + c1] = vi;
            }
          }
        } else {
          for (let k = 0; k < n; k++) {
            evals[2 * k] = eigUp.evals[k];
            evals[2 * k + 1] = eigUp.evals[k];
          }
        }
      } else {
        dnMat = assembleSpinBlockAtK(compiled, compiled.dnIdx, n, kx, ky, kz);
        const eigDn = wantVecs ? solveHermitian(dnMat.Hre, dnMat.Him, n) : solveHermitianValuesOnly(dnMat.Hre, dnMat.Him, n);
        evals = new Float64Array(N);
        if (wantVecs) {
          vre = new Float64Array(N * N);
          vim = new Float64Array(N * N);
        }
        let p = 0, q = 0, col = 0;
        while (p < n || q < n) {
          const takeUp = q >= n || (p < n && eigUp.evals[p] <= eigDn.evals[q]);
          if (takeUp) {
            evals[col] = eigUp.evals[p];
            if (wantVecs) {
              for (let i = 0; i < n; i++) {
                vre[i * N + col] = eigUp.vre[i * n + p];
                vim[i * N + col] = eigUp.vim[i * n + p];
              }
            }
            p++;
          } else {
            evals[col] = eigDn.evals[q];
            if (wantVecs) {
              for (let i = 0; i < n; i++) {
                vre[(i + n) * N + col] = eigDn.vre[i * n + q];
                vim[(i + n) * N + col] = eigDn.vim[i * n + q];
              }
            }
            q++;
          }
          col++;
        }
      }

      if (!wantVel) {
        return { evals, vre, vim, Hre: null, Him: null, Sre: null, Sim: null, dHxRe: null, dHxIm: null, dHyRe: null, dHyIm: null, dHzRe: null, dHzIm: null };
      }
      // Assemble full velocity operators & full Hre/Him only when requested (e.g. computeBandPath, inspectMatrixAtK)
      const mat = assembleAtK(compiled, kx, ky, kz, true);
      return { evals, vre, vim, ...mat };
    }

    const mat = assembleAtK(compiled, kx, ky, kz, wantVel);
    const eig = compiled.hasOverlap
      ? solveGeneralizedHermitian(mat.Hre, mat.Him, mat.Sre, mat.Sim, compiled.N, wantVecs)
      : (wantVecs ? solveHermitian(mat.Hre, mat.Him, compiled.N) : solveHermitianValuesOnly(mat.Hre, mat.Him, compiled.N));
    return { ...eig, ...mat };
  }

  // ---- Exact Mulliken Orbital Population Weights (Exact sum = 1.0 even for Non-Orthogonal S(k) != I!) ----
  function computeMullikenOrbWeights(compiled, sol, col, outBuf) {
    const N = compiled.N;
    const nOrb = compiled.nOrb;
    const vre = sol.vre, vim = sol.vim;
    if (!compiled.hasOverlap || !sol.Sre) {
      for (let i = 0; i < nOrb; i++) {
        let w = vre[i * N + col] ** 2 + vim[i * N + col] ** 2;
        if (compiled.spinful) w += vre[(i + nOrb) * N + col] ** 2 + vim[(i + nOrb) * N + col] ** 2;
        outBuf[i] = w;
      }
      return;
    }
    const Sre = sol.Sre, Sim = sol.Sim;
    for (let i = 0; i < nOrb; i++) outBuf[i] = 0;
    for (let i = 0; i < N; i++) {
      const cir = vre[i * N + col], cii = vim[i * N + col];
      const row = i * N;
      let scr = 0, sci = 0;
      for (let j = 0; j < N; j++) {
        const sr = Sre[row + j], si = Sim[row + j];
        const cjr = vre[j * N + col], cji = vim[j * N + col];
        scr += sr * cjr - si * cji;
        sci += sr * cji + si * cjr;
      }
      // Re[c_i^* (S c)_i]
      outBuf[i % nOrb] += cir * scr + cii * sci;
    }
  }

  // ---- Expectation values from Eigenvector column `col`: <Sx,Sy,Sz>, <Lz>, v_g ----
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
        sx += 2 * (ur * dr + ui * di);
        sy += 2 * (ur * di - ui * dr);
      }
    }

    // Atomic orbital angular momentum expectation <Lz> (in units of hbar, exact Condon-Shortley!)
    let lz = 0;
    if (compiled.hasLz) {
      const pairs = compiled.lzPairs;
      for (let p = 0; p < pairs.length; p++) {
        const { a, b, im } = pairs[p];
        const car = vre[a * N + col], cai = vim[a * N + col];
        const cbr = vre[b * N + col], cbi = vim[b * N + col];
        // Re[ (car - i cai) * (i * im) * (cbr + i cbi) ] = im * (cai*cbr - car*cbi)
        lz += im * (cai * cbr - car * cbi);
      }
    }

    // Group velocity v_mu = (1/hbar) * <c | dH/dk_mu - E dS/dk_mu | c> (exact Graf-Vogl for non-orthogonal!)
    let vx = 0, vy = 0, vz = 0;
    if (sol.dHxRe) {
      const En = sol.evals ? sol.evals[col] : 0;
      const hasDS = Boolean(compiled.hasOverlap && sol.dSxRe);
      for (let i = 0; i < N; i++) {
        const cir = vre[i * N + col], cii = vim[i * N + col];
        if (cir === 0 && cii === 0) continue;
        const row = i * N;
        for (let j = 0; j < N; j++) {
          const cjr = vre[j * N + col], cji = vim[j * N + col];
          if (cjr === 0 && cji === 0) continue;
          const pr = cir * cjr + cii * cji;
          const pi = cir * cji - cii * cjr;
          let hxr = sol.dHxRe[row + j], hxi = sol.dHxIm[row + j];
          let hyr = sol.dHyRe[row + j], hyi = sol.dHyIm[row + j];
          if (hasDS) {
            hxr -= En * sol.dSxRe[row + j]; hxi -= En * sol.dSxIm[row + j];
            hyr -= En * sol.dSyRe[row + j]; hyi -= En * sol.dSyIm[row + j];
          }
          vx += pr * hxr - pi * hxi;
          vy += pr * hyr - pi * hyi;
          vz += pr * sol.dHzRe[row + j] - pi * sol.dHzIm[row + j];
        }
      }
      vx /= HBAR_EV_FS;
      vy /= HBAR_EV_FS;
      vz /= HBAR_EV_FS;
    }

    return { sx, sy, sz, lz, vx, vy, vz, vMagMs: Math.hypot(vx, vy, vz) * VEL_A_PER_FS_TO_M_PER_S };
  }

  // ---- Compute Complete 1D High-Symmetry Band Structure + Fat-Bands + Gap/Mass Telemetry ----
  function computeBandPath(spec, kPathPts, nPerSeg = 48) {
    const compiled = compileModel(spec);
    const B = compiled.B;
    const N = compiled.N;
    const nOrb = compiled.nOrb;
    const [fxN, fyN, fzN] = compiled.supercellFold || [1, 1, 1];
    const foldFactor = compiled.foldFactor || 1;
    const Nfold = N * foldFactor;
    // Supercell reciprocal lattice B_sc = [b1/nx, b2/ny, b3/nz] for exact BZ k-path distances
    const Bpath = foldFactor > 1
      ? [vScale(B[0], 1 / fxN), vScale(B[1], 1 / fyN), vScale(B[2], 1 / fzN)]
      : B;

    // Build k-path array (cartesian k + cumulative distance s in A^-1 + tick markers)
    const ksCart = [];
    const ksFrac = [];
    const kDist = [];
    const ticks = [];
    let cumS = 0;

    for (let s = 0; s < kPathPts.length; s++) {
      const pt = kPathPts[s];
      const kf = pt.k;
      const kc = kFracToCart(Bpath, kf);
      if (s === 0) {
        ticks.push({ idx: 0, s: 0, label: pt.label, kf, kc });
        ksFrac.push(kf);
        ksCart.push(kc);
        kDist.push(0);
      } else {
        const prev = kPathPts[s - 1];
        const prevC = kFracToCart(Bpath, prev.k);
        const segLen = vNorm(vSub(kc, prevC));
        const steps = Math.max(8, Number(nPerSeg) || 48);
        for (let m = 1; m <= steps; m++) {
          const t = m / steps;
          const f = [
            prev.k[0] + t * (kf[0] - prev.k[0]),
            prev.k[1] + t * (kf[1] - prev.k[1]),
            prev.k[2] + t * (kf[2] - prev.k[2])
          ];
          const c = kFracToCart(Bpath, f);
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
    const bands = Array.from({ length: Nfold }, () => new Float64Array(nk));
    const spinX = Array.from({ length: Nfold }, () => new Float64Array(nk));
    const spinY = Array.from({ length: Nfold }, () => new Float64Array(nk));
    const spinZ = Array.from({ length: Nfold }, () => new Float64Array(nk));
    const orbLz = Array.from({ length: Nfold }, () => new Float64Array(nk));
    const velMag = Array.from({ length: Nfold }, () => new Float64Array(nk));

    // Unique orbital character groups & sublattices
    const orbNames = [...new Set(compiled.orbitals.map(o => o.orb))];
    const subNames = [...new Set(compiled.orbitals.map(o => o.sublattice))];
    const orbWeights = {};
    orbNames.forEach(nm => { orbWeights[nm] = Array.from({ length: Nfold }, () => new Float64Array(nk)); });
    const subWeights = {};
    subNames.forEach(nm => { subWeights[nm] = Array.from({ length: Nfold }, () => new Float64Array(nk)); });
    const mulBuf = new Float64Array(nOrb);

    let eMin = Infinity, eMax = -Infinity;
    if (foldFactor === 1) {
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
          orbLz[b][ik] = obs.lz;
          velMag[b][ik] = obs.vMagMs;

          // Exact Mulliken orbital & sublattice projections (exact sum=1 even for S(k)!=I!)
          computeMullikenOrbWeights(compiled, sol, b, mulBuf);
          for (let i = 0; i < nOrb; i++) {
            const w = mulBuf[i];
            orbWeights[compiled.orbitals[i].orb][b][ik] += w;
            subWeights[compiled.orbitals[i].sublattice][b][ik] += w;
          }
        }
      }
    } else {
      // Exact Bloch zone-folding: union of primitive eigenvalues at k_prim = ((k_sc + p)/n) sorted ascending!
      const orbIdxOf = compiled.orbitals.map(o => orbNames.indexOf(o.orb));
      const subIdxOf = compiled.orbitals.map(o => subNames.indexOf(o.sublattice));
      for (let ik = 0; ik < nk; ik++) {
        const kf = ksFrac[ik];
        const states = [];
        for (let p1 = 0; p1 < fxN; p1++) {
          for (let p2 = 0; p2 < fyN; p2++) {
            for (let p3 = 0; p3 < fzN; p3++) {
              const kp = [(kf[0] + p1) / fxN, (kf[1] + p2) / fyN, (kf[2] + p3) / fzN];
              const kpc = kFracToCart(B, kp);
              const sol = solveAtK(compiled, kpc[0], kpc[1], kpc[2], true);
              for (let b = 0; b < N; b++) {
                const obs = computeBandObservables(compiled, sol, b);
                const ow = new Float64Array(orbNames.length);
                const sw = new Float64Array(subNames.length);
                computeMullikenOrbWeights(compiled, sol, b, mulBuf);
                for (let i = 0; i < nOrb; i++) {
                  const w = mulBuf[i];
                  ow[orbIdxOf[i]] += w;
                  sw[subIdxOf[i]] += w;
                }
                states.push({ E: sol.evals[b], sx: obs.sx, sy: obs.sy, sz: obs.sz, lz: obs.lz, vMagMs: obs.vMagMs, ow, sw });
              }
            }
          }
        }
        states.sort((u, v) => u.E - v.E);
        for (let b = 0; b < Nfold; b++) {
          const st = states[b];
          bands[b][ik] = st.E;
          if (st.E < eMin) eMin = st.E;
          if (st.E > eMax) eMax = st.E;
          spinX[b][ik] = st.sx; spinY[b][ik] = st.sy; spinZ[b][ik] = st.sz;
          orbLz[b][ik] = st.lz;
          velMag[b][ik] = st.vMagMs;
          for (let oi = 0; oi < orbNames.length; oi++) orbWeights[orbNames[oi]][b][ik] = st.ow[oi];
          for (let si = 0; si < subNames.length; si++) subWeights[subNames[si]][b][ik] = st.sw[si];
        }
      }
    }

    // Analyze Band Gap, VBM, CBM, Bandwidth, Valley & Spin Splittings
    const nOcc = Math.max(0, Math.min(Nfold, spec.filling != null ? Math.round(spec.filling) : compiled.defaultFillingFolded));
    let vbm = null, cbm = null, gap = 0, isDirect = false;
    if (nOcc >= 1 && nOcc < Nfold) {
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
    if (tickK && nOcc >= 1 && nOcc < Nfold) {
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
      if (bandIdx < 0 || bandIdx >= Nfold || ik < 0 || ik >= nk || nk < 3) return null;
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
      nBands: Nfold,
      nOrb,
      spinful: compiled.spinful,
      hasLz: compiled.hasLz,
      foldFactor,
      supercellFold: compiled.supercellFold,
      nk,
      kDist: Array.from(kDist),
      ksCart,
      ksFrac,
      ticks,
      bands: bands.map(b => Array.from(b)),
      spinX: spinX.map(a => Array.from(a)),
      spinY: spinY.map(a => Array.from(a)),
      spinZ: spinZ.map(a => Array.from(a)),
      orbLz: orbLz.map(a => Array.from(a)),
      velMag: velMag.map(a => Array.from(a)),
      orbNames,
      subNames,
      orbWeights: Object.fromEntries(orbNames.map(k => [k, orbWeights[k].map(a => Array.from(a))])),
      subWeights: Object.fromEntries(subNames.map(k => [k, subWeights[k].map(a => Array.from(a))])),
      summary: {
        eMin, eMax,
        eFermi: (vbm && cbm) ? (gap > 1e-4 ? 0.5 * (vbm.E + cbm.E) : vbm.E) : 0.5 * (eMin + eMax),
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
    const needSpinVecs = Boolean(compiled.spinful && opts.showSpin !== false);
    for (let iy = 0; iy < nGrid; iy++) {
      const ky = -kyMax + (2 * kyMax * iy) / (nGrid - 1);
      for (let ix = 0; ix < nGrid; ix++) {
        const kx = -kxMax + (2 * kxMax * ix) / (nGrid - 1);
        const sol = solveAtK(compiled, kx, ky, kzCart, false, needSpinVecs);
        const E = sol.evals[bandIdx];
        const idx = iy * nGrid + ix;
        energies[idx] = E;
        if (E < eMin) eMin = E;
        if (E > eMax) eMax = E;
        if (needSpinVecs) {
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
    const mulBuf = new Float64Array(nOrb);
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
            computeMullikenOrbWeights(compiled, sol, b, mulBuf);
            for (let i = 0; i < nOrb; i++) {
              allOrbW[orbIndexMap[i]][cursor] += mulBuf[i];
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

  // ==========================================================================
  // PHASE 2A: Topology, Berry Curvature, Chern Number, AHC & Spin/Valley Hall
  // ==========================================================================
  // Overflow/underflow-proof unit phase of det(A) for FHS multi-band Chern numbers (even for m=54+ bands!)
  // Returns [cos(arg det), sin(arg det), singularBool] by normalizing phase after every pivot!
  function complexDetUnit(Are, Aim, m) {
    if (m <= 0) return [1, 0, false];
    if (m === 1) {
      const mag = Math.hypot(Are[0], Aim[0]);
      return mag < 1e-14 ? [0, 0, true] : [Are[0] / mag, Aim[0] / mag, false];
    }
    if (m === 2) {
      const dr = (Are[0] * Are[3] - Aim[0] * Aim[3]) - (Are[1] * Are[2] - Aim[1] * Aim[2]);
      const di = (Are[0] * Aim[3] + Aim[0] * Are[3]) - (Are[1] * Aim[2] + Aim[1] * Are[2]);
      const mag = Math.hypot(dr, di);
      return mag < 1e-14 ? [0, 0, true] : [dr / mag, di / mag, false];
    }
    const re = new Float64Array(Are);
    const im = new Float64Array(Aim);
    let detR = 1, detI = 0, sign = 1;
    for (let k = 0; k < m; k++) {
      let piv = k, maxA = 0;
      for (let i = k; i < m; i++) {
        const a = re[i * m + k] * re[i * m + k] + im[i * m + k] * im[i * m + k];
        if (a > maxA) { maxA = a; piv = i; }
      }
      if (maxA < 1e-20) return [0, 0, true];
      if (piv !== k) {
        sign = -sign;
        for (let j = k; j < m; j++) {
          let t = re[k * m + j]; re[k * m + j] = re[piv * m + j]; re[piv * m + j] = t;
          t = im[k * m + j]; im[k * m + j] = im[piv * m + j]; im[piv * m + j] = t;
        }
      }
      const pr = re[k * m + k], pi = im[k * m + k];
      const pMag = Math.sqrt(maxA);
      const ur = pr / pMag, ui = pi / pMag;
      const nr = detR * ur - detI * ui;
      const ni = detR * ui + detI * ur;
      detR = nr; detI = ni;
      const pNorm = maxA;
      for (let i = k + 1; i < m; i++) {
        const ar = re[i * m + k], ai = im[i * m + k];
        const fr = (ar * pr + ai * pi) / pNorm;
        const fi = (ai * pr - ar * pi) / pNorm;
        for (let j = k + 1; j < m; j++) {
          const br = re[k * m + j], bi = im[k * m + j];
          re[i * m + j] -= (fr * br - fi * bi);
          im[i * m + j] -= (fr * bi + fi * br);
        }
      }
    }
    const fMag = Math.hypot(detR, detI) || 1;
    return [sign * detR / fMag, sign * detI / fMag, false];
  }

  function complexDet(Are, Aim, m) {
    if (m <= 0) return [1, 0];
    if (m === 1) return [Are[0], Aim[0]];
    if (m === 2) {
      const r1 = Are[0] * Are[3] - Aim[0] * Aim[3];
      const i1 = Are[0] * Aim[3] + Aim[0] * Are[3];
      const r2 = Are[1] * Are[2] - Aim[1] * Aim[2];
      const i2 = Are[1] * Aim[2] + Aim[1] * Are[2];
      return [r1 - r2, i1 - i2];
    }
    const re = new Float64Array(Are);
    const im = new Float64Array(Aim);
    let detR = 1, detI = 0, sign = 1;
    for (let k = 0; k < m; k++) {
      let piv = k, maxA = 0;
      for (let i = k; i < m; i++) {
        const a = re[i * m + k] * re[i * m + k] + im[i * m + k] * im[i * m + k];
        if (a > maxA) { maxA = a; piv = i; }
      }
      if (maxA < 1e-28) return [0, 0];
      if (piv !== k) {
        sign = -sign;
        for (let j = k; j < m; j++) {
          let t = re[k * m + j]; re[k * m + j] = re[piv * m + j]; re[piv * m + j] = t;
          t = im[k * m + j]; im[k * m + j] = im[piv * m + j]; im[piv * m + j] = t;
        }
      }
      const pr = re[k * m + k], pi = im[k * m + k];
      const nr = detR * pr - detI * pi;
      const ni = detR * pi + detI * pr;
      detR = nr; detI = ni;
      const pNorm = pr * pr + pi * pi;
      for (let i = k + 1; i < m; i++) {
        const ar = re[i * m + k], ai = im[i * m + k];
        const fr = (ar * pr + ai * pi) / pNorm;
        const fi = (ai * pr - ar * pi) / pNorm;
        for (let j = k + 1; j < m; j++) {
          const br = re[k * m + j], bi = im[k * m + j];
          re[i * m + j] -= (fr * br - fi * bi);
          im[i * m + j] -= (fr * bi + fi * br);
        }
      }
    }
    return [sign * detR, sign * detI];
  }

  // ---- Fast Complex Matrix Operations (Gauss-Jordan Inversion, Polar Unitarization, Unitary Phase Solver) ----
  function complexMatMul(Are, Aim, Bre, Bim, m) {
    const Cre = new Float64Array(m * m), Cim = new Float64Array(m * m);
    for (let i = 0; i < m; i++) {
      const iM = i * m;
      for (let k = 0; k < m; k++) {
        const ar = Are[iM + k], ai = Aim[iM + k];
        if (ar === 0 && ai === 0) continue;
        const kM = k * m;
        for (let j = 0; j < m; j++) {
          const br = Bre[kM + j], bi = Bim[kM + j];
          Cre[iM + j] += ar * br - ai * bi;
          Cim[iM + j] += ar * bi + ai * br;
        }
      }
    }
    return { re: Cre, im: Cim };
  }

  function complexMatInv(Are, Aim, m) {
    // Partial-pivoting Gauss-Jordan complex matrix inverse (for Sancho-Rubio Surface Green's Function)
    const re = new Float64Array(Are), im = new Float64Array(Aim);
    const ire = new Float64Array(m * m), iim = new Float64Array(m * m);
    for (let i = 0; i < m; i++) ire[i * m + i] = 1.0;

    for (let k = 0; k < m; k++) {
      let piv = k, maxA = 0;
      for (let i = k; i < m; i++) {
        const a = re[i * m + k] * re[i * m + k] + im[i * m + k] * im[i * m + k];
        if (a > maxA) { maxA = a; piv = i; }
      }
      if (maxA < 1e-28) {
        // Tiny regulator prevents NaN on exact resonance
        re[k * m + k] += 1e-12;
        maxA = re[k * m + k] * re[k * m + k] + im[k * m + k] * im[k * m + k];
      }
      if (piv !== k) {
        const kM = k * m, pM = piv * m;
        for (let j = 0; j < m; j++) {
          let t = re[kM + j]; re[kM + j] = re[pM + j]; re[pM + j] = t;
          t = im[kM + j]; im[kM + j] = im[pM + j]; im[pM + j] = t;
          t = ire[kM + j]; ire[kM + j] = ire[pM + j]; ire[pM + j] = t;
          t = iim[kM + j]; iim[kM + j] = iim[pM + j]; iim[pM + j] = t;
        }
      }
      const kM = k * m;
      const pr = re[kM + k], pi = im[kM + k];
      const invNorm = 1.0 / (pr * pr + pi * pi);
      const ir = pr * invNorm, ii = -pi * invNorm;
      for (let j = 0; j < m; j++) {
        const ar = re[kM + j], ai = im[kM + j];
        re[kM + j] = ar * ir - ai * ii;
        im[kM + j] = ar * ii + ai * ir;
        const br = ire[kM + j], bi = iim[kM + j];
        ire[kM + j] = br * ir - bi * ii;
        iim[kM + j] = br * ii + bi * ir;
      }
      for (let i = 0; i < m; i++) {
        if (i === k) continue;
        const iM = i * m;
        const fr = re[iM + k], fi = im[iM + k];
        if (fr === 0 && fi === 0) continue;
        for (let j = 0; j < m; j++) {
          const ar = re[kM + j], ai = im[kM + j];
          re[iM + j] -= fr * ar - fi * ai;
          im[iM + j] -= fr * ai + fi * ar;
          const br = ire[kM + j], bi = iim[kM + j];
          ire[iM + j] -= fr * br - fi * bi;
          iim[iM + j] -= fr * bi + fi * br;
        }
      }
    }
    return { re: ire, im: iim };
  }

  function polarUnitarize(Mre, Mim, m) {
    // Exact SVD/polar unitary factor F = M (M^H M)^{-1/2} for non-Abelian Wilson Loop links!
    if (m === 1) {
      const mag = Math.hypot(Mre[0], Mim[0]) || 1.0;
      return { re: new Float64Array([Mre[0] / mag]), im: new Float64Array([Mim[0] / mag]) };
    }
    const Gre = new Float64Array(m * m), Gim = new Float64Array(m * m);
    for (let i = 0; i < m; i++) {
      for (let j = i; j < m; j++) {
        let sr = 0, si = 0;
        for (let k = 0; k < m; k++) {
          const ar = Mre[k * m + i], ai = Mim[k * m + i];
          const br = Mre[k * m + j], bi = Mim[k * m + j];
          sr += ar * br + ai * bi;
          si += ar * bi - ai * br;
        }
        Gre[i * m + j] = sr; Gim[i * m + j] = si;
        Gre[j * m + i] = sr; Gim[j * m + i] = -si;
      }
    }
    const eig = solveHermitian(Gre, Gim, m);
    const invS = new Float64Array(m);
    for (let k = 0; k < m; k++) invS[k] = eig.evals[k] > 1e-14 ? 1.0 / Math.sqrt(eig.evals[k]) : 0.0;
    const Xre = new Float64Array(m * m), Xim = new Float64Array(m * m);
    for (let i = 0; i < m; i++) {
      for (let j = 0; j < m; j++) {
        let sr = 0, si = 0;
        for (let k = 0; k < m; k++) {
          const w = invS[k];
          const uir = eig.vre[i * m + k], uii = eig.vim[i * m + k];
          const ujr = eig.vre[j * m + k], uji = eig.vim[j * m + k];
          sr += w * (uir * ujr + uii * uji);
          si += w * (uii * ujr - uir * uji);
        }
        Xre[i * m + j] = sr; Xim[i * m + j] = si;
      }
    }
    return complexMatMul(Mre, Mim, Xre, Xim, m);
  }

  function solveUnitaryPhases(Wre, Wim, m) {
    // Exact eigenvalues exp(i 2*pi*x_a) of an m x m unitary Wilson loop matrix W via commuting Hermitian parts!
    const normPhase = (re, im) => {
      let x = Math.atan2(im, re) / (2 * Math.PI);
      x = x - Math.floor(x);
      return x >= 1 - 1e-12 ? 0 : x;
    };
    if (m === 1) return [normPhase(Wre[0], Wim[0])];
    const Hr = new Float64Array(m * m), Hi = new Float64Array(m * m);
    const Sr = new Float64Array(m * m), Si = new Float64Array(m * m);
    for (let i = 0; i < m; i++) {
      for (let j = 0; j < m; j++) {
        const w1r = Wre[i * m + j], w1i = Wim[i * m + j];
        const w2r = Wre[j * m + i], w2i = -Wim[j * m + i];
        // H_R = 0.5*(W + W^H), H_I = (1/2i)*(W - W^H)
        Hr[i * m + j] = 0.5 * (w1r + w2r);
        Hi[i * m + j] = 0.5 * (w1i + w2i);
        Sr[i * m + j] = 0.5 * (w1i - w2i);
        Si[i * m + j] = -0.5 * (w1r - w2r);
      }
    }
    const cP = Math.cos(0.4137), sP = Math.sin(0.4137);
    const Are = new Float64Array(m * m), Aim = new Float64Array(m * m);
    const Bre = new Float64Array(m * m), Bim = new Float64Array(m * m);
    for (let k = 0; k < m * m; k++) {
      Are[k] = cP * Hr[k] + sP * Sr[k]; Aim[k] = cP * Hi[k] + sP * Si[k];
      Bre[k] = -sP * Hr[k] + cP * Sr[k]; Bim[k] = -sP * Hi[k] + cP * Si[k];
    }
    const eigA = solveHermitian(Are, Aim, m);
    const phases = [];
    let i0 = 0;
    while (i0 < m) {
      let i1 = i0 + 1;
      while (i1 < m && Math.abs(eigA.evals[i1] - eigA.evals[i0]) < 1e-5) i1++;
      const d = i1 - i0;
      if (d === 1) {
        // Compute <v | W | v>
        let wr = 0, wi = 0;
        for (let r = 0; r < m; r++) {
          const ur = eigA.vre[r * m + i0], ui = eigA.vim[r * m + i0];
          let tr = 0, ti = 0;
          for (let c = 0; c < m; c++) {
            const vr = eigA.vre[c * m + i0], vi = eigA.vim[c * m + i0];
            tr += Wre[r * m + c] * vr - Wim[r * m + c] * vi;
            ti += Wre[r * m + c] * vi + Wim[r * m + c] * vr;
          }
          wr += ur * tr + ui * ti;
          wi += ur * ti - ui * tr;
        }
        phases.push(normPhase(wr, wi));
      } else {
        // Resolve degenerate cluster using orthogonal Hermitian operator B = -sin(phi) H_R + cos(phi) H_I!
        const subR = new Float64Array(d * d), subI = new Float64Array(d * d);
        for (let a = 0; a < d; a++) {
          const ca = i0 + a;
          for (let b = 0; b < d; b++) {
            const cb = i0 + b;
            let sr = 0, si = 0;
            for (let r = 0; r < m; r++) {
              const ur = eigA.vre[r * m + ca], ui = eigA.vim[r * m + ca];
              let tr = 0, ti = 0;
              for (let c = 0; c < m; c++) {
                const vr = eigA.vre[c * m + cb], vi = eigA.vim[c * m + cb];
                tr += Bre[r * m + c] * vr - Bim[r * m + c] * vi;
                ti += Bre[r * m + c] * vi + Bim[r * m + c] * vr;
              }
              sr += ur * tr + ui * ti;
              si += ur * ti - ui * tr;
            }
            subR[a * d + b] = sr; subI[a * d + b] = si;
          }
        }
        const eigB = solveHermitian(subR, subI, d);
        for (let k = 0; k < d; k++) {
          const aVal = eigA.evals[i0 + k];
          const bVal = eigB.evals[k];
          // Recover (Re lambda, Im lambda) = (cP*aVal - sP*bVal, sP*aVal + cP*bVal)
          phases.push(normPhase(cP * aVal - sP * bVal, sP * aVal + cP * bVal));
        }
      }
      i0 = i1;
    }
    phases.sort((a, b) => a - b);
    return phases;
  }

  // Exact O(nnz*N + N^3) Velocity, Spin-Current & Orbital-Current Transformation into Eigenbasis!
  // Exploits: (1) Sparse non-zero dHx/dHy, (2) Spin-block decoupling, (3) Exact zero-extra-matmul identity
  // <n|0.5*{vx, Lz}|m> = 0.5*[(Lz V)_n^H (tx)_m + (tx)_n^H (Lz V)_m], and (4) Non-orthogonal Graf-Vogl -0.5*(En+Em)*dS!
  function computeEigenVelocities(compiled, sol, opts = {}) {
    const N = compiled.N;
    const nOrb = compiled.nOrb;
    const wantSpinCurr = opts.wantSpinCurr !== false && compiled.spinful;
    const wantOrbCurr = Boolean(opts.wantOrbCurr) && compiled.hasLz;
    const { vre, vim, dHxRe, dHxIm, dHyRe, dHyIm, dSxRe, dSxIm, dSyRe, dSyIm, evals } = sol;
    const vxRe = new Float64Array(N * N), vxIm = new Float64Array(N * N);
    const vyRe = new Float64Array(N * N), vyIm = new Float64Array(N * N);
    const jxRe = wantSpinCurr ? new Float64Array(N * N) : null;
    const jxIm = wantSpinCurr ? new Float64Array(N * N) : null;
    const oxRe = wantOrbCurr ? new Float64Array(N * N) : null;
    const oxIm = wantOrbCurr ? new Float64Array(N * N) : null;

    // Precompute sparse L_z * V in O(nnz(Lz) * N) (practically free!)
    let lvRe = null, lvIm = null;
    if (wantOrbCurr) {
      lvRe = new Float64Array(N * N);
      lvIm = new Float64Array(N * N);
      const pairs = compiled.lzPairs;
      for (let p = 0; p < pairs.length; p++) {
        const { a, b, im } = pairs[p];
        const aN = a * N, bN = b * N;
        for (let m = 0; m < N; m++) {
          // (i * im) * (vr + i vi) = (-im * vi) + i * (im * vr)
          lvRe[aN + m] += -im * vim[bN + m];
          lvIm[aN + m] += im * vre[bN + m];
        }
      }
    }

    // Collect sparse non-zero entries of dHx / dHy once (typically 90-96% zeros on supercells!)
    const nzI = [], nzJ = [], nzXr = [], nzXi = [], nzYr = [], nzYi = [];
    for (let i = 0; i < N; i++) {
      const iN = i * N;
      for (let j = 0; j < N; j++) {
        const xr = dHxRe[iN + j], xi = dHxIm[iN + j];
        const yr = dHyRe[iN + j], yi = dHyIm[iN + j];
        if (Math.abs(xr) > 1e-14 || Math.abs(xi) > 1e-14 || Math.abs(yr) > 1e-14 || Math.abs(yi) > 1e-14) {
          nzI.push(i); nzJ.push(j);
          nzXr.push(xr); nzXi.push(xi);
          nzYr.push(yr); nzYi.push(yi);
        }
      }
    }
    const nnz = nzI.length;

    // Exact spin-decoupled fast path (degenerate / decoupled, orthogonal):
    // Each band is pure spin-up (+1) or pure spin-down (-1), cross-spin matrix elements are 0,
    // <n| 0.5*{v_x, sigma_z} |m> = s_n * <n| v_x |m>, and <n| 0.5*{v_x, L_z} |m> is block-diagonal in spin!
    const sbMode = compiled.spinBlockMode;
    if (!compiled.hasOverlap && (sbMode === "degenerate" || sbMode === "decoupled")) {
      const bandSpin = new Int8Array(N);
      for (let n = 0; n < N; n++) {
        let upW = 0;
        for (let i = 0; i < nOrb; i++) {
          const r = vre[i * N + n], im = vim[i * N + n];
          upW += r * r + im * im;
        }
        bandSpin[n] = upW >= 0.5 ? 1 : -1;
      }

      const txRe = new Float64Array(N * N), txIm = new Float64Array(N * N);
      const tyRe = new Float64Array(N * N), tyIm = new Float64Array(N * N);
      for (let p = 0; p < nnz; p++) {
        const i = nzI[p], j = nzJ[p];
        const hxR = nzXr[p], hxI = nzXi[p], hyR = nzYr[p], hyI = nzYi[p];
        const sBlock = j < nOrb ? 1 : -1;
        const iN = i * N, jN = j * N;
        for (let m = 0; m < N; m++) {
          if (bandSpin[m] !== sBlock) continue;
          const vr = vre[jN + m], vi = vim[jN + m];
          txRe[iN + m] += hxR * vr - hxI * vi;
          txIm[iN + m] += hxR * vi + hxI * vr;
          tyRe[iN + m] += hyR * vr - hyI * vi;
          tyIm[iN + m] += hyR * vi + hyI * vr;
        }
      }

      for (let n = 0; n < N; n++) {
        const sn = bandSpin[n];
        const i0 = sn > 0 ? 0 : nOrb;
        const i1 = i0 + nOrb;
        const nN = n * N;
        for (let m = 0; m < N; m++) {
          if (bandSpin[m] !== sn) continue;
          let xr = 0, xi = 0, yr = 0, yi = 0, or = 0, oi = 0;
          for (let i = i0; i < i1; i++) {
            const vr = vre[i * N + n], vi = vim[i * N + n];
            const bxr = txRe[i * N + m], bxi = txIm[i * N + m];
            const byr = tyRe[i * N + m], byi = tyIm[i * N + m];
            xr += vr * bxr + vi * bxi;
            xi += vr * bxi - vi * bxr;
            yr += vr * byr + vi * byi;
            yi += vr * byi - vi * byr;
            if (oxRe) {
              const lnr = lvRe[i * N + n], lni = lvIm[i * N + n];
              const lmr = lvRe[i * N + m], lmi = lvIm[i * N + m];
              const axr = txRe[i * N + n], axi = txIm[i * N + n];
              // 0.5 * [ (Lz v_n)^H (tx_m) + (tx_n)^H (Lz v_m) ]
              or += 0.5 * ((lnr * bxr + lni * bxi) + (axr * lmr + axi * lmi));
              oi += 0.5 * ((lnr * bxi - lni * bxr) + (axr * lmi - axi * lmr));
            }
          }
          vxRe[nN + m] = xr; vxIm[nN + m] = xi;
          vyRe[nN + m] = yr; vyIm[nN + m] = yi;
          if (jxRe) {
            jxRe[nN + m] = sn * xr;
            jxIm[nN + m] = sn * xi;
          }
          if (oxRe) {
            oxRe[nN + m] = or;
            oxIm[nN + m] = oi;
          }
        }
      }
      return { vxRe, vxIm, vyRe, vyIm, jxRe, jxIm, oxRe, oxIm };
    }

    // General path (spinless OR fully spin-coupled Rashba/3D SOC/Mx/My OR non-orthogonal DFTB):
    const txRe = new Float64Array(N * N), txIm = new Float64Array(N * N);
    const tyRe = new Float64Array(N * N), tyIm = new Float64Array(N * N);
    const tsxRe = wantSpinCurr ? new Float64Array(N * N) : null;
    const tsxIm = wantSpinCurr ? new Float64Array(N * N) : null;

    for (let p = 0; p < nnz; p++) {
      const i = nzI[p], j = nzJ[p];
      const hxR = nzXr[p], hxI = nzXi[p], hyR = nzYr[p], hyI = nzYi[p];
      const sj = j < nOrb ? 1.0 : -1.0;
      const iN = i * N, jN = j * N;
      for (let m = 0; m < N; m++) {
        const vr = vre[jN + m], vi = vim[jN + m];
        const rx = hxR * vr - hxI * vi, ix = hxR * vi + hxI * vr;
        txRe[iN + m] += rx; txIm[iN + m] += ix;
        tyRe[iN + m] += hyR * vr - hyI * vi;
        tyIm[iN + m] += hyR * vi + hyI * vr;
        if (tsxRe) {
          tsxRe[iN + m] += sj * rx;
          tsxIm[iN + m] += sj * ix;
        }
      }
    }

    // Optional non-orthogonal overlap derivative correction: v_nm = <n| dH - 0.5*(En+Em)*dS |m> (Graf & Vogl PRB 1995)
    let sxRe = null, sxIm = null, syRe = null, syIm = null;
    if (compiled.hasOverlap && dSxRe && dSyRe) {
      sxRe = new Float64Array(N * N); sxIm = new Float64Array(N * N);
      syRe = new Float64Array(N * N); syIm = new Float64Array(N * N);
      for (let i = 0; i < N; i++) {
        const iN = i * N;
        for (let j = 0; j < N; j++) {
          const dxr = dSxRe[iN + j], dxi = dSxIm[iN + j];
          const dyr = dSyRe[iN + j], dyi = dSyIm[iN + j];
          if (Math.abs(dxr) < 1e-14 && Math.abs(dxi) < 1e-14 && Math.abs(dyr) < 1e-14 && Math.abs(dyi) < 1e-14) continue;
          const jN = j * N;
          for (let m = 0; m < N; m++) {
            const vr = vre[jN + m], vi = vim[jN + m];
            sxRe[iN + m] += dxr * vr - dxi * vi; sxIm[iN + m] += dxr * vi + dxi * vr;
            syRe[iN + m] += dyr * vr - dyi * vi; syIm[iN + m] += dyr * vi + dyi * vr;
          }
        }
      }
    }

    // V^H * tmp (exact O(N^3) with zero O(N^4) nesting!)
    for (let n = 0; n < N; n++) {
      const nN = n * N;
      const En = evals ? evals[n] : 0;
      for (let m = 0; m < N; m++) {
        let xr = 0, xi = 0, yr = 0, yi = 0, jr = 0, ji = 0, or = 0, oi = 0;
        let dsxr = 0, dsxi = 0, dsyr = 0, dsyi = 0;
        for (let i = 0; i < N; i++) {
          const vr = vre[i * N + n], vi = vim[i * N + n];
          const bxr = txRe[i * N + m], bxi = txIm[i * N + m];
          const byr = tyRe[i * N + m], byi = tyIm[i * N + m];
          const tx0r = vr * bxr + vi * bxi;
          const tx0i = vr * bxi - vi * bxr;
          xr += tx0r; xi += tx0i;
          yr += vr * byr + vi * byi;
          yi += vr * byi - vi * byr;
          if (jxRe) {
            const si = i < nOrb ? 1.0 : -1.0;
            const sxmR = tsxRe[i * N + m], sxmI = tsxIm[i * N + m];
            jr += 0.5 * (si * tx0r + (vr * sxmR + vi * sxmI));
            ji += 0.5 * (si * tx0i + (vr * sxmI - vi * sxmR));
          }
          if (oxRe) {
            const lnr = lvRe[i * N + n], lni = lvIm[i * N + n];
            const lmr = lvRe[i * N + m], lmi = lvIm[i * N + m];
            const axr = txRe[i * N + n], axi = txIm[i * N + n];
            or += 0.5 * ((lnr * bxr + lni * bxi) + (axr * lmr + axi * lmi));
            oi += 0.5 * ((lnr * bxi - lni * bxr) + (axr * lmi - axi * lmr));
          }
          if (sxRe) {
            const axr = sxRe[i * N + m], axi = sxIm[i * N + m];
            const ayr = syRe[i * N + m], ayi = syIm[i * N + m];
            dsxr += vr * axr + vi * axi; dsxi += vr * axi - vi * axr;
            dsyr += vr * ayr + vi * ayi; dsyi += vr * ayi - vi * ayr;
          }
        }
        if (sxRe) {
          const eAvg = 0.5 * (En + (evals ? evals[m] : 0));
          xr -= eAvg * dsxr; xi -= eAvg * dsxi;
          yr -= eAvg * dsyr; yi -= eAvg * dsyi;
        }
        vxRe[nN + m] = xr; vxIm[nN + m] = xi;
        vyRe[nN + m] = yr; vyIm[nN + m] = yi;
        if (jxRe) { jxRe[nN + m] = jr; jxIm[nN + m] = ji; }
        if (oxRe) { oxRe[nN + m] = or; oxIm[nN + m] = oi; }
      }
    }
    return { vxRe, vxIm, vyRe, vyIm, jxRe, jxIm, oxRe, oxIm };
  }

  // Exact Periodic Fractional-BZ Bilinear Interpolation (kx, ky) -> (fx, fy) mod 1
  function samplePeriodicBZGrid(A, gridArr, nx, ny, kx, ky, halfShift = false) {
    const inv2Pi = 1 / (2 * Math.PI);
    const f1Raw = (A[0][0] * kx + A[0][1] * ky) * inv2Pi;
    const f2Raw = (A[1][0] * kx + A[1][1] * ky) * inv2Pi;
    let f1 = f1Raw - Math.floor(f1Raw);
    let f2 = f2Raw - Math.floor(f2Raw);
    const u = f1 * nx - (halfShift ? 0.5 : 0);
    const v = f2 * ny - (halfShift ? 0.5 : 0);
    const i0 = ((Math.floor(u) % nx) + nx) % nx;
    const j0 = ((Math.floor(v) % ny) + ny) % ny;
    const i1 = (i0 + 1) % nx;
    const j1 = (j0 + 1) % ny;
    const tx = u - Math.floor(u);
    const ty = v - Math.floor(v);
    const v00 = gridArr[i0 * ny + j0];
    const v10 = gridArr[i1 * ny + j0];
    const v01 = gridArr[i0 * ny + j1];
    const v11 = gridArr[i1 * ny + j1];
    return (1 - tx) * ((1 - ty) * v00 + ty * v01) + tx * ((1 - ty) * v10 + ty * v11);
  }

  function computeKuboBerryAtK(compiled, kx, ky, kz, eta = 0.015, nOcc = null) {
    const sol = solveAtK(compiled, kx, ky, kz, true);
    const N = compiled.N;
    const { vxRe, vxIm, vyRe, vyIm, jxRe, jxIm, oxRe, oxIm } = computeEigenVelocities(compiled, sol, {
      wantSpinCurr: compiled.spinful,
      wantOrbCurr: compiled.hasLz
    });
    const omega = new Float64Array(N);
    const spinOmega = compiled.spinful ? new Float64Array(N) : null;
    const orbOmega = compiled.hasLz ? new Float64Array(N) : null;
    const eta2 = eta * eta;
    let occTrG = 0;
    const occLim = nOcc != null ? Math.max(1, Math.min(N - 1, nOcc)) : Math.max(1, Math.min(N - 1, compiled.defaultFilling));
    for (let n = 0; n < N; n++) {
      const En = sol.evals[n];
      let sum = 0, sSum = 0, oSum = 0;
      for (let m = 0; m < N; m++) {
        if (m === n) continue;
        const dE = En - sol.evals[m];
        const denom = dE * dE + eta2;
        if (denom < 1e-12) continue;
        const xr = vxRe[n * N + m], xi = vxIm[n * N + m];
        const yr = vyRe[m * N + n], yi = vyIm[m * N + n];
        sum += -2.0 * (xr * yi + xi * yr) / denom;
        if (spinOmega) {
          const jr = jxRe[n * N + m], ji = jxIm[n * N + m];
          sSum += -2.0 * (jr * yi + ji * yr) / denom;
        }
        if (orbOmega) {
          const or = oxRe[n * N + m], oi = oxIm[n * N + m];
          oSum += -2.0 * (or * yi + oi * yr) / denom;
        }
        // Gauge-invariant non-Abelian Quantum Metric Tr g^occ = sum_{n in occ, m in unocc} (|vx_nm|^2 + |vy_nm|^2)/(dE^2+eta^2)
        if (n < occLim && m >= occLim) {
          const yrn = vyRe[n * N + m], yin = vyIm[n * N + m];
          occTrG += (xr * xr + xi * xi + yrn * yrn + yin * yin) / denom;
        }
      }
      omega[n] = sum;
      if (spinOmega) spinOmega[n] = sSum;
      if (orbOmega) orbOmega[n] = oSum;
    }
    return { evals: sol.evals, omega, spinOmega, orbOmega, occTrG };
  }

  function computeTopology(spec, opts = {}) {
    const tStart = (typeof performance !== "undefined" && performance.now) ? performance.now() : Date.now();
    const nowMs = () => (typeof performance !== "undefined" && performance.now) ? performance.now() : Date.now();
    const onProgress = typeof opts.onProgress === "function" ? opts.onProgress : null;
    let lastEmit = 0;
    const emit = (phaseLabel, pct, detail = "", force = false) => {
      if (!onProgress) return;
      const now = nowMs();
      if (!force && (now - lastEmit) < 120) return;
      lastEmit = now;
      const elapsedMs = Math.max(1, now - tStart);
      const p = Math.max(1, Math.min(99, Math.round(pct)));
      const etaMs = p >= 5 ? Math.round((elapsedMs / p) * (100 - p)) : null;
      onProgress({ job: "topology", phaseLabel, detail, pct: p, elapsedMs: Math.round(elapsedMs), etaMs });
    };

    const compiled = compileModel(spec);
    const N = compiled.N;
    const nOrb = compiled.nOrb;
    const sbMode = compiled.spinBlockMode;
    const nOcc = Math.max(1, Math.min(N - 1, opts.nOcc != null ? parseInt(opts.nOcc, 10) : compiled.defaultFilling));
    const reqNk = Math.max(12, Math.min(48, parseInt(opts.nk, 10) || 24));
    // Smart adaptive cap on huge supercells (e.g. 108x108) keeps FHS accurate & fast (<4s) unless user explicitly picks a small grid
    const nk = (N >= 60 && reqNk > 20) ? 16 : ((N >= 32 && reqNk > 24) ? 20 : reqNk);
    const eta = Math.max(1e-4, Number(opts.eta) || 0.015);
    const kPath = opts.kPath || [];
    const nMap = Math.max(24, Math.min(54, parseInt(opts.nMap, 10) || (N >= 28 ? 48 : 34)));
    const matLabel = `${N}×${N} ${compiled.spinful ? "Spinful" : "Spinless"}${sbMode === "degenerate" ? ` (1×${nOrb})` : sbMode === "decoupled" ? ` (2×${nOrb})` : ""}`;

    const B = compiled.B;
    const bzCrossZ = B[0][0] * B[1][1] - B[0][1] * B[1][0];
    const bzArea = Math.abs(bzCrossZ) || 1.0;
    const orientSign = bzCrossZ >= 0 ? 1 : -1;
    const d2k = bzArea / (nk * nk);

    // Exact 60-deg vs 120-deg hexagonal valley star coordinates for accurate C_K / C_K' separation!
    const is120Hex = vDot(B[0], B[1]) > 0;
    const kStarK = is120Hex
      ? [[1 / 3, 1 / 3], [-2 / 3, 1 / 3], [1 / 3, -2 / 3]].map(([u, v]) => kFracToCart(B, [u, v, 0]))
      : [[1 / 3, -1 / 3], [-2 / 3, -1 / 3], [1 / 3, 2 / 3]].map(([u, v]) => kFracToCart(B, [u, v, 0]));
    const kStarKp = kStarK.map(p => [-p[0], -p[1], 0]);
    const isInKValley = (fx, fy) => {
      // Fold (fx, fy) into exact Wigner-Seitz 1st BZ (shortest |k + G|) then compare min distance to K-star vs K'-star!
      let bestK = null, bestR2 = Infinity;
      for (let g1 = -1; g1 <= 1; g1++) {
        for (let g2 = -1; g2 <= 1; g2++) {
          const kc = kFracToCart(B, [fx + g1, fy + g2, 0]);
          const r2 = kc[0] * kc[0] + kc[1] * kc[1];
          if (r2 < bestR2) { bestR2 = r2; bestK = kc; }
        }
      }
      let dK = Infinity, dKp = Infinity;
      for (let s = 0; s < 3; s++) {
        const a = (bestK[0] - kStarK[s][0]) ** 2 + (bestK[1] - kStarK[s][1]) ** 2;
        const b = (bestK[0] - kStarKp[s][0]) ** 2 + (bestK[1] - kStarKp[s][1]) ** 2;
        if (a < dK) dK = a;
        if (b < dKp) dKp = b;
      }
      return dK <= dKp;
    };

    // Precompute atomic gauge boundary phase factors exp(-i b_mu . tau_a) for periodic FHS torus!
    const ph1Re = new Float64Array(N), ph1Im = new Float64Array(N);
    const ph2Re = new Float64Array(N), ph2Im = new Float64Array(N);
    for (let a = 0; a < N; a++) {
      if (compiled.gauge === "atomic") {
        const tau = compiled.sites[compiled.orbitals[a % nOrb].siteIdx].pos;
        const g1 = -(B[0][0] * tau[0] + B[0][1] * tau[1] + B[0][2] * tau[2]);
        const g2 = -(B[1][0] * tau[0] + B[1][1] * tau[1] + B[1][2] * tau[2]);
        ph1Re[a] = Math.cos(g1); ph1Im[a] = Math.sin(g1);
        ph2Re[a] = Math.cos(g2); ph2Im[a] = Math.sin(g2);
      } else {
        ph1Re[a] = 1; ph1Im[a] = 0; ph2Re[a] = 1; ph2Im[a] = 0;
      }
    }

    emit(`Stage 1/3 · BZ Grid & Kubo Berry (0/${nk * nk} k-pts)`, 3, `${matLabel} · ${nk}×${nk} FHS`, true);

    // 1. Solve nk x nk fractional BZ grid for FHS Chern, Wilson Loop / Z2, Kubo AHC, Spin Hall, Orbital Hall, Quantum Metric & BCD!
    const gridVre = new Array(nk * nk);
    const gridVim = new Array(nk * nk);
    const gridOccOm = new Float64Array(nk * nk);
    const gridOccSpOm = compiled.spinful ? new Float64Array(nk * nk) : null;
    const gridOccOrbOm = compiled.hasLz ? new Float64Array(nk * nk) : null;
    const gridOccMetric = new Float64Array(nk * nk);
    const allE = new Float64Array(nk * nk * N);
    const allOm = new Float64Array(nk * nk * N);
    const allSpOm = compiled.spinful ? new Float64Array(nk * nk * N) : null;
    const allOrbOm = compiled.hasLz ? new Float64Array(nk * nk * N) : null;
    const allVxDiag = new Float64Array(nk * nk * N);
    const allVyDiag = new Float64Array(nk * nk * N);
    let eMin = Infinity, eMax = -Infinity;
    let kuboOccSum = 0, valleyPos = 0, valleyNeg = 0, metricSum = 0;
    const totalGrid = nk * nk;
    const stage1Weight = N >= 28 ? 74 : 48;

    // Track minimum direct gap at nOcc AND per-band isolation across BZ so FHS Chern only claims quantization on truly gapped manifolds!
    let minDirectGapOcc = Infinity;
    const bandIsolated = new Uint8Array(N).fill(1);
    for (let ix = 0; ix < nk; ix++) {
      const fx = ix / nk;
      for (let iy = 0; iy < nk; iy++) {
        const fy = iy / nk;
        const kc = kFracToCart(B, [fx, fy, 0]);
        const sol = solveAtK(compiled, kc[0], kc[1], kc[2], true);
        const gi = ix * nk + iy;
        gridVre[gi] = sol.vre;
        gridVim[gi] = sol.vim;
        if (nOcc >= 1 && nOcc < N) {
          const dg = sol.evals[nOcc] - sol.evals[nOcc - 1];
          if (dg < minDirectGapOcc) minDirectGapOcc = dg;
        }
        for (let b = 0; b < N; b++) {
          if (b > 0 && (sol.evals[b] - sol.evals[b - 1]) < 2e-3) bandIsolated[b] = 0;
          if (b + 1 < N && (sol.evals[b + 1] - sol.evals[b]) < 2e-3) bandIsolated[b] = 0;
        }

        const { vxRe, vxIm, vyRe, vyIm, jxRe, jxIm, oxRe, oxIm } = computeEigenVelocities(compiled, sol, {
          wantSpinCurr: compiled.spinful,
          wantOrbCurr: compiled.hasLz
        });
        const eta2 = eta * eta;
        let occOmHere = 0, occSpOmHere = 0, occOrbOmHere = 0, occTrGHere = 0;
        for (let n = 0; n < N; n++) {
          const En = sol.evals[n];
          if (En < eMin) eMin = En;
          if (En > eMax) eMax = En;
          let sum = 0, sSum = 0, oSum = 0;
          for (let m = 0; m < N; m++) {
            if (m === n) continue;
            const dE = En - sol.evals[m];
            const denom = dE * dE + eta2;
            const xr = vxRe[n * N + m], xi = vxIm[n * N + m];
            const yr = vyRe[m * N + n], yi = vyIm[m * N + n];
            sum += -2.0 * (xr * yi + xi * yr) / denom;
            if (allSpOm) {
              const jr = jxRe[n * N + m], ji = jxIm[n * N + m];
              sSum += -2.0 * (jr * yi + ji * yr) / denom;
            }
            if (allOrbOm) {
              const or = oxRe[n * N + m], oi = oxIm[n * N + m];
              oSum += -2.0 * (or * yi + oi * yr) / denom;
            }
            if (n < nOcc && m >= nOcc) {
              const yrn = vyRe[n * N + m], yin = vyIm[n * N + m];
              occTrGHere += (xr * xr + xi * xi + yrn * yrn + yin * yin) / denom;
            }
          }
          const slot = gi * N + n;
          allE[slot] = En;
          allOm[slot] = sum;
          allVxDiag[slot] = vxRe[n * N + n];
          allVyDiag[slot] = vyRe[n * N + n];
          if (allSpOm) allSpOm[slot] = sSum;
          if (allOrbOm) allOrbOm[slot] = oSum;
          if (n < nOcc) {
            occOmHere += sum;
            occSpOmHere += sSum;
            occOrbOmHere += oSum;
          }
        }
        gridOccOm[gi] = occOmHere;
        if (gridOccSpOm) gridOccSpOm[gi] = occSpOmHere;
        if (gridOccOrbOm) gridOccOrbOm[gi] = occOrbOmHere;
        gridOccMetric[gi] = occTrGHere;
        metricSum += occTrGHere;
        kuboOccSum += occOmHere * d2k / (2 * Math.PI);
        if (isInKValley(fx, fy)) valleyPos += occOmHere * d2k / (2 * Math.PI);
        else valleyNeg += occOmHere * d2k / (2 * Math.PI);

        if ((gi & 7) === 7 || gi === totalGrid - 1) {
          emit(`Stage 1/3 · BZ Grid, Berry, OHE & Metric (${gi + 1}/${totalGrid} k-pts)`, 3 + ((gi + 1) / totalGrid) * stage1Weight, `${matLabel} · ${nk}×${nk} FHS`, false);
        }
      }
    }
    const wannierSpreadOmegaI = metricSum / totalGrid; // Marzari-Vanderbilt gauge-invariant spread (A^2)!

    emit(`Stage 2/3 · Fukui–Hatsugai–Suzuki Plaquette Chern & Hall σ_xy`, 3 + stage1Weight + 2, `${matLabel} · ${nOcc} occ bands`, true);

    // Helper: multi-band overlap determinant U = det(<u_m(i1,j1) | u_n(i2,j2)>) with periodic boundary wrap
    // Exploits exact spin-block factorization det(U) = det(U_up) * det(U_dn) when spin-decoupled (8x faster)!
    const isSpinDecoupled = !compiled.hasOverlap && (sbMode === "degenerate" || sbMode === "decoupled");
    const linkOverlapDet = (i1, j1, i2, j2, bandList) => {
      const m = bandList.length;
      const g1 = (i1 % nk) * nk + (j1 % nk);
      const g2 = (i2 % nk) * nk + (j2 % nk);
      const wrap1 = (i2 >= nk) && (i1 < nk);
      const wrap2 = (j2 >= nk) && (j1 < nk);
      const v1r = gridVre[g1], v1i = gridVim[g1];
      const v2r = gridVre[g2], v2i = gridVim[g2];

      const evalSubDet = (rows, cols, aStart, aEnd) => {
        const k = rows.length;
        if (k === 0) return [1, 0];
        const Mre = new Float64Array(k * k);
        const Mim = new Float64Array(k * k);
        for (let r = 0; r < k; r++) {
          const br = rows[r];
          for (let c = 0; c < k; c++) {
            const bc = cols[c];
            let sr = 0, si = 0;
            for (let a = aStart; a < aEnd; a++) {
              const ar = v1r[a * N + br], ai = v1i[a * N + br];
              let br0 = v2r[a * N + bc], bi0 = v2i[a * N + bc];
              if (wrap1) {
                const nr = br0 * ph1Re[a] - bi0 * ph1Im[a];
                const ni = br0 * ph1Im[a] + bi0 * ph1Re[a];
                br0 = nr; bi0 = ni;
              }
              if (wrap2) {
                const nr = br0 * ph2Re[a] - bi0 * ph2Im[a];
                const ni = br0 * ph2Im[a] + bi0 * ph2Re[a];
                br0 = nr; bi0 = ni;
              }
              sr += ar * br0 + ai * bi0;
              si += ar * bi0 - ai * br0;
            }
            Mre[r * k + c] = sr;
            Mim[r * k + c] = si;
          }
        }
        return complexDetUnit(Mre, Mim, k);
      };

      let dr, di, singular = false;
      if (isSpinDecoupled && m >= 4) {
        // Partition bandList into pure up and pure down bands at g1 & g2 AND track exact permutation parity (-1)^inv!
        const rUp = [], rDn = [], cUp = [], cDn = [];
        let invR = 0, invC = 0;
        for (let r = 0; r < m; r++) {
          const b = bandList[r];
          let u1 = 0, u2 = 0;
          for (let a = 0; a < nOrb; a++) {
            u1 += v1r[a * N + b] ** 2 + v1i[a * N + b] ** 2;
            u2 += v2r[a * N + b] ** 2 + v2i[a * N + b] ** 2;
          }
          if (u1 >= 0.5) { invR += rDn.length; rUp.push(b); } else { rDn.push(b); }
          if (u2 >= 0.5) { invC += cDn.length; cUp.push(b); } else { cDn.push(b); }
        }
        if (rUp.length === cUp.length && rDn.length === cDn.length) {
          const [ur, ui, su] = evalSubDet(rUp, cUp, 0, nOrb);
          const [vr, vi, sv] = evalSubDet(rDn, cDn, nOrb, N);
          singular = su || sv;
          const sgn = ((invR + invC) & 1) ? -1 : 1;
          dr = sgn * (ur * vr - ui * vi);
          di = sgn * (ur * vi + ui * vr);
        } else {
          // Different spin populations across adjacent k-points => genuine spin-band crossing at Fermi level (singular link!)
          return [0, 0, true];
        }
      } else {
        [dr, di, singular] = evalSubDet(bandList, bandList, 0, N);
      }
      if (singular) return [0, 0, true];
      const mag = Math.hypot(dr, di);
      if (mag < 1e-14) return [0, 0, true];
      return [dr / mag, di / mag, false];
    };

    // Cached link-overlap FHS Chern (computes each x-link & y-link ONCE -> 2x faster!)
    // Returns { chern, quantized } where quantized=false if any link hit a metallic band crossing!
    const computeFHSChernInfo = (bandList) => {
      const uxR = new Float64Array(nk * nk), uxI = new Float64Array(nk * nk);
      const uyR = new Float64Array(nk * nk), uyI = new Float64Array(nk * nk);
      let anySingular = false;
      for (let ix = 0; ix < nk; ix++) {
        for (let iy = 0; iy < nk; iy++) {
          const idx = ix * nk + iy;
          const [r1, i1, s1] = linkOverlapDet(ix, iy, ix + 1, iy, bandList);
          const [r2, i2, s2] = linkOverlapDet(ix, iy, ix, iy + 1, bandList);
          if (s1 || s2) anySingular = true;
          uxR[idx] = r1; uxI[idx] = i1;
          uyR[idx] = r2; uyI[idx] = i2;
        }
      }
      let totalFlux = 0;
      for (let ix = 0; ix < nk; ix++) {
        const ix1 = (ix + 1) % nk;
        for (let iy = 0; iy < nk; iy++) {
          const iy1 = (iy + 1) % nk;
          const i00 = ix * nk + iy;
          const i10 = ix1 * nk + iy;
          const i01 = ix * nk + iy1;
          const u1r = uxR[i00], u1i = uxI[i00];
          const u2r = uyR[i10], u2i = uyI[i10];
          const u3r = uxR[i01], u3i = uxI[i01]; // need conj
          const u4r = uyR[i00], u4i = uyI[i00]; // need conj
          const p1r = u1r * u2r - u1i * u2i, p1i = u1r * u2i + u1i * u2r;
          const q1r = u3r * u4r - u3i * u4i, q1i = -(u3r * u4i + u3i * u4r);
          const pr = p1r * q1r - p1i * q1i, pi = p1r * q1i + p1i * q1r;
          totalFlux += -orientSign * Math.atan2(pi, pr);
        }
      }
      const cVal = totalFlux / (2 * Math.PI);
      return { chern: cVal, quantized: !anySingular && Math.abs(cVal - Math.round(cVal)) < 0.02 };
    };

    const occList = Array.from({ length: nOcc }, (_, i) => i);
    const fhsOcc = computeFHSChernInfo(occList);
    const isGappedOcc = Number.isFinite(minDirectGapOcc) && minDirectGapOcc >= 2e-3 && fhsOcc.quantized;
    const chernTotal = fhsOcc.chern;
    const chernPerBand = [];
    const maxSingleBands = N >= 32 ? Math.min(N, 6) : Math.min(N, 12);
    for (let b = 0; b < maxSingleBands; b++) {
      if (!bandIsolated[b]) { chernPerBand.push(null); continue; }
      const bi = computeFHSChernInfo([b]);
      chernPerBand.push(bi.quantized ? bi.chern : null);
    }

    // 1B. Exact Non-Abelian Wilson Loop / Hybrid Wannier Charge Centers (WCC) & Soluyanov-Vanderbilt Z2 Invariant!
    // Reuses already-solved gridVre/gridVim across the periodic torus (ZERO extra diagonalizations!).
    let wilson = null;
    if (isGappedOcc && nOcc <= 16 && nk >= 12) {
      const nK1 = nk;
      const k1Grid = new Float64Array(nK1 + 1);
      const wcc = new Array(nK1 + 1);
      const gapMid = new Float64Array(nK1 + 1);
      const buildLinkMat = (ix, iy) => {
        const g1 = (ix % nk) * nk + (iy % nk);
        const iy2 = iy + 1;
        const wrap2 = iy2 >= nk;
        const g2 = (ix % nk) * nk + (iy2 % nk);
        const v1r = gridVre[g1], v1i = gridVim[g1];
        const v2r = gridVre[g2], v2i = gridVim[g2];
        const Mre = new Float64Array(nOcc * nOcc), Mim = new Float64Array(nOcc * nOcc);
        for (let r = 0; r < nOcc; r++) {
          for (let c = 0; c < nOcc; c++) {
            let sr = 0, si = 0;
            for (let a = 0; a < N; a++) {
              const ar = v1r[a * N + r], ai = v1i[a * N + r];
              let br = v2r[a * N + c], bi = v2i[a * N + c];
              if (wrap2) {
                const nr = br * ph2Re[a] - bi * ph2Im[a];
                const ni = br * ph2Im[a] + bi * ph2Re[a];
                br = nr; bi = ni;
              }
              sr += ar * br + ai * bi;
              si += ar * bi - ai * br;
            }
            Mre[r * nOcc + c] = sr;
            Mim[r * nOcc + c] = si;
          }
        }
        return polarUnitarize(Mre, Mim, nOcc);
      };

      for (let ix = 0; ix <= nK1; ix++) {
        k1Grid[ix] = ix / nK1;
        if (ix === nK1) {
          wcc[ix] = wcc[0].slice();
          gapMid[ix] = gapMid[0];
          continue;
        }
        let W = { re: new Float64Array(nOcc * nOcc), im: new Float64Array(nOcc * nOcc) };
        for (let d = 0; d < nOcc; d++) W.re[d * nOcc + d] = 1.0;
        for (let iy = 0; iy < nk; iy++) {
          const F = buildLinkMat(ix, iy);
          W = complexMatMul(W.re, W.im, F.re, F.im, nOcc);
        }
        const phs = solveUnitaryPhases(W.re, W.im, nOcc);
        wcc[ix] = phs;
        // Find midpoint of largest periodic gap on circle [0, 1) (Soluyanov-Vanderbilt PRB 83, 235401)
        let bestGap = -1, bestMid = 0.5;
        for (let j = 0; j < nOcc; j++) {
          const a = phs[j];
          const b = j + 1 < nOcc ? phs[j + 1] : (phs[0] + 1.0);
          const g = b - a;
          if (g > bestGap) {
            bestGap = g;
            let md = a + 0.5 * g;
            if (md >= 1.0) md -= 1.0;
            bestMid = md;
          }
        }
        gapMid[ix] = bestMid;
      }

      // Compute exact Z2 invariant on half-BZ k1 in [0, 0.5] (valid for TR-invariant spinful systems with C=0)
      const halfSteps = Math.floor(nK1 / 2);
      let crossings = 0;
      for (let ix = 0; ix < halfSteps; ix++) {
        const z0 = gapMid[ix], z1 = gapMid[ix + 1];
        let dz = z1 - z0;
        if (dz >= 0.5) dz -= 1.0;
        if (dz < -0.5) dz += 1.0;
        if (Math.abs(dz) < 1e-9) continue;
        const lo = dz > 0 ? z0 : z1;
        const span = Math.abs(dz);
        const pts = wcc[ix + 1];
        for (let j = 0; j < pts.length; j++) {
          let rel = pts[j] - lo;
          rel = rel - Math.floor(rel);
          if (rel > 1e-7 && rel < span - 1e-7) crossings++;
        }
      }
      const z2 = (compiled.spinful && Math.abs(Math.round(chernTotal)) === 0) ? (crossings % 2) : null;
      wilson = {
        k1Grid: Array.from(k1Grid),
        wcc,
        gapMid: Array.from(gapMid),
        z2,
        winding: Math.round(chernTotal)
      };
    }

    // 2. Intrinsic Anomalous Hall sigma_xy [e^2/h], Spin Hall [e/4pi], Orbital Hall [e/2pi] & Berry Curvature Dipole [A]!
    const nEf = 140;
    const pad = 0.25;
    const efGrid = new Float64Array(nEf);
    const ahc = new Float64Array(nEf);
    const shc = compiled.spinful ? new Float64Array(nEf) : null;
    const ohc = compiled.hasLz ? new Float64Array(nEf) : null;
    const bcdX = new Float64Array(nEf);
    const bcdY = new Float64Array(nEf);
    for (let i = 0; i < nEf; i++) efGrid[i] = (eMin - pad) + ((eMax - eMin + 2 * pad) * i) / (nEf - 1);

    const kT = 0.012;
    const kTBcd = 0.025; // Room-temp Fermi-surface smearing for smooth Berry Curvature Dipole (Sodemann-Fu PRL 2015)
    const spinDeg = compiled.spinful ? 1.0 : 2.0;
    const factor = d2k / (2 * Math.PI);
    const bcdFactor = (spinDeg * d2k) / (4 * Math.PI * Math.PI * kTBcd);
    for (let s = 0; s < nk * nk * N; s++) {
      const E = allE[s], om = allOm[s], som = allSpOm ? allSpOm[s] : 0, oom = allOrbOm ? allOrbOm[s] : 0;
      const vxD = allVxDiag[s], vyD = allVyDiag[s];
      if (Math.abs(om) < 1e-9 && Math.abs(som) < 1e-9 && Math.abs(oom) < 1e-9) continue;
      for (let ie = 0; ie < nEf; ie++) {
        const dE = E - efGrid[ie];
        const x = dE / kT;
        const f = x > 30 ? 0 : (x < -30 ? 1 : 1 / (1 + Math.exp(x)));
        if (f > 1e-7) {
          ahc[ie] -= f * om * factor;
          if (shc) shc[ie] -= f * som * factor;
          if (ohc) ohc[ie] -= spinDeg * f * oom * factor;
        }
        // Berry Curvature Dipole: D_{alpha,z}(E_F) = g_s * int [d^2k/(2pi)^2] (-df/dE) * v_alpha * Omega_z  [Angstrom]
        const xb = dE / kTBcd;
        if (Math.abs(xb) < 14 && Math.abs(om) > 1e-9) {
          const fb = 1 / (1 + Math.exp(xb));
          const dfdE = fb * (1 - fb) * bcdFactor;
          bcdX[ie] += dfdE * vxD * om;
          bcdY[ie] += dfdE * vyD * om;
        }
      }
    }
    let bcdPeak = 0, ohcPeak = 0;
    for (let ie = 0; ie < nEf; ie++) {
      const bm = Math.hypot(bcdX[ie], bcdY[ie]);
      if (bm > bcdPeak) bcdPeak = bm;
      if (ohc && Math.abs(ohc[ie]) > ohcPeak) ohcPeak = Math.abs(ohc[ie]);
    }

    // 3. 2D Cartesian BZ Heatmaps: Berry Omega(k), Spin Berry Omega^s(k), Orbital Berry Omega^L(k) & Quantum Metric Tr g(k)!
    const bzPoly = compiled.dim >= 2 ? compute2DBzPolygon(B) : [];
    let kMax = 0.6;
    bzPoly.forEach(([x, y]) => { kMax = Math.max(kMax, Math.hypot(x, y)); });
    kMax *= 1.18;
    const mapOmega = new Float64Array(nMap * nMap);
    const mapSpinOmega = compiled.spinful ? new Float64Array(nMap * nMap) : null;
    const mapOrbOmega = compiled.hasLz ? new Float64Array(nMap * nMap) : null;
    const mapMetric = new Float64Array(nMap * nMap);
    let omAbsMax = 1e-4, metricMax = 1e-4;
    if (N >= 28) {
      for (let iy = 0; iy < nMap; iy++) {
        const ky = -kMax + (2 * kMax * iy) / (nMap - 1);
        for (let ix = 0; ix < nMap; ix++) {
          const kx = -kMax + (2 * kMax * ix) / (nMap - 1);
          const idx = iy * nMap + ix;
          const sOm = samplePeriodicBZGrid(compiled.A, gridOccOm, nk, nk, kx, ky, false);
          const sMet = Math.max(0, samplePeriodicBZGrid(compiled.A, gridOccMetric, nk, nk, kx, ky, false));
          mapOmega[idx] = sOm;
          mapMetric[idx] = sMet;
          if (mapSpinOmega) mapSpinOmega[idx] = samplePeriodicBZGrid(compiled.A, gridOccSpOm, nk, nk, kx, ky, false);
          if (mapOrbOmega) mapOrbOmega[idx] = samplePeriodicBZGrid(compiled.A, gridOccOrbOm, nk, nk, kx, ky, false);
          if (Math.abs(sOm) > omAbsMax) omAbsMax = Math.abs(sOm);
          if (sMet > metricMax) metricMax = sMet;
        }
      }
    } else {
      emit(`Stage 3/3 · 2D Berry, Orbital & Metric Maps (${nMap}×${nMap})`, 62, `${matLabel}`, true);
      for (let iy = 0; iy < nMap; iy++) {
        const ky = -kMax + (2 * kMax * iy) / (nMap - 1);
        for (let ix = 0; ix < nMap; ix++) {
          const kx = -kMax + (2 * kMax * ix) / (nMap - 1);
          const kb = computeKuboBerryAtK(compiled, kx, ky, 0, eta, nOcc);
          let sOm = 0, sSOm = 0, sOOm = 0;
          for (let b = 0; b < nOcc; b++) {
            sOm += kb.omega[b];
            if (kb.spinOmega) sSOm += kb.spinOmega[b];
            if (kb.orbOmega) sOOm += kb.orbOmega[b];
          }
          const idx = iy * nMap + ix;
          mapOmega[idx] = sOm;
          mapMetric[idx] = kb.occTrG;
          if (mapSpinOmega) mapSpinOmega[idx] = sSOm;
          if (mapOrbOmega) mapOrbOmega[idx] = sOOm;
          if (Math.abs(sOm) > omAbsMax) omAbsMax = Math.abs(sOm);
          if (kb.occTrG > metricMax) metricMax = kb.occTrG;
        }
        emit(`Stage 3/3 · 2D Geometry Maps (row ${iy + 1}/${nMap})`, 62 + ((iy + 1) / nMap) * 26, `${matLabel}`, false);
      }
    }

    // 4. 1D Berry & Orbital Berry Curvature along high-symmetry kPath (for direct K vs K' inspection!)
    emit(`Stage 3/3 · 1D Berry Curvature Path`, 90, `${matLabel}`, true);
    const pathPts = kPath.length >= 2 ? kPath : (is120Hex
      ? [{ label: "K'", k: [-1 / 3, -1 / 3, 0] }, { label: "Γ", k: [0, 0, 0] }, { label: "K", k: [1 / 3, 1 / 3, 0] }]
      : [{ label: "K'", k: [-1 / 3, 1 / 3, 0] }, { label: "Γ", k: [0, 0, 0] }, { label: "K", k: [1 / 3, -1 / 3, 0] }]);
    const nSeg = N >= 48 ? 10 : (N >= 24 ? 18 : 32);
    const pathS = [], pathOmega = [], pathSpinOmega = [], pathOrbOmega = [], pathTicks = [];
    let cumS = 0;
    for (let seg = 0; seg < pathPts.length - 1; seg++) {
      const p0 = pathPts[seg], p1 = pathPts[seg + 1];
      const kc0 = kFracToCart(B, p0.k), kc1 = kFracToCart(B, p1.k);
      const segLen = vNorm(vSub(kc1, kc0));
      if (seg === 0) pathTicks.push({ s: 0, label: p0.label });
      const mStart = seg === 0 ? 0 : 1;
      for (let m = mStart; m <= nSeg; m++) {
        const t = m / nSeg;
        const kx = kc0[0] + t * (kc1[0] - kc0[0]);
        const ky = kc0[1] + t * (kc1[1] - kc0[1]);
        const kz = kc0[2] + t * (kc1[2] - kc0[2]);
        const sPos = cumS + t * segLen;
        const kb = computeKuboBerryAtK(compiled, kx, ky, kz, eta, nOcc);
        let sOm = 0, sSOm = 0, sOOm = 0;
        for (let b = 0; b < nOcc; b++) {
          sOm += kb.omega[b];
          if (kb.spinOmega) sSOm += kb.spinOmega[b];
          if (kb.orbOmega) sOOm += kb.orbOmega[b];
        }
        pathS.push(sPos);
        pathOmega.push(sOm);
        if (compiled.spinful) pathSpinOmega.push(sSOm);
        if (compiled.hasLz) pathOrbOmega.push(sOOm);
      }
      cumS += segLen;
      pathTicks.push({ s: cumS, label: p1.label });
      emit(`Stage 3/3 · 1D Berry Path (${seg + 1}/${pathPts.length - 1})`, 90 + ((seg + 1) / (pathPts.length - 1)) * 9, `${matLabel}`, false);
    }

    return {
      nOcc, nk, nMap, kMax, bzPoly,
      spinful: compiled.spinful,
      hasLz: compiled.hasLz,
      matrixDesc: matLabel,
      isGappedOcc,
      minDirectGapOcc: Number.isFinite(minDirectGapOcc) ? Number(minDirectGapOcc.toFixed(4)) : 0,
      chernTotal: Number(chernTotal.toFixed(6)),
      chernKubo: Number(kuboOccSum.toFixed(4)),
      chernPerBand: chernPerBand.map(v => v == null ? null : Number(v.toFixed(4))),
      valleyChernPos: Number(valleyPos.toFixed(3)),
      valleyChernNeg: Number(valleyNeg.toFixed(3)),
      wilson,
      z2: wilson ? wilson.z2 : null,
      wannierSpreadOmegaI: Number(wannierSpreadOmegaI.toFixed(3)),
      mapOmega: Array.from(mapOmega),
      mapSpinOmega: mapSpinOmega ? Array.from(mapSpinOmega) : null,
      mapOrbOmega: mapOrbOmega ? Array.from(mapOrbOmega) : null,
      mapMetric: Array.from(mapMetric),
      omAbsMax,
      metricMax,
      efGrid: Array.from(efGrid),
      ahc: Array.from(ahc),
      shc: shc ? Array.from(shc) : null,
      ohc: ohc ? Array.from(ohc) : null,
      ohcPeak: Number(ohcPeak.toFixed(3)),
      bcdX: Array.from(bcdX),
      bcdY: Array.from(bcdY),
      bcdPeak: Number(bcdPeak.toFixed(4)),
      pathS, pathOmega, pathSpinOmega, pathOrbOmega, pathTicks
    };
  }

  // ==========================================================================
  // PHASE 2B: Nanoribbons, Slabs & Open-Boundary Topological Edge States
  // ==========================================================================
  function extractCellRIndices(compiled) {
    const B = compiled.B;
    const inv2Pi = 1 / (2 * Math.PI);
    const rxArr = new Int32Array(compiled.M);
    const ryArr = new Int32Array(compiled.M);
    const rzArr = new Int32Array(compiled.M);
    for (let i = 0; i < compiled.M; i++) {
      const a = compiled.tA[i], b = compiled.tB[i];
      const oa = compiled.orbitals[a % compiled.nOrb], ob = compiled.orbitals[b % compiled.nOrb];
      const dTau = compiled.gauge === "atomic" ? vSub(compiled.sites[ob.siteIdx].pos, compiled.sites[oa.siteIdx].pos) : [0, 0, 0];
      const rcx = compiled.tDx[i] - dTau[0], rcy = compiled.tDy[i] - dTau[1], rcz = compiled.tDz[i] - dTau[2];
      rxArr[i] = Math.round((rcx * B[0][0] + rcy * B[0][1] + rcz * B[0][2]) * inv2Pi);
      ryArr[i] = Math.round((rcx * B[1][0] + rcy * B[1][1] + rcz * B[1][2]) * inv2Pi);
      rzArr[i] = Math.round((rcx * B[2][0] + rcy * B[2][1] + rcz * B[2][2]) * inv2Pi);
    }
    return { rxArr, ryArr, rzArr };
  }

  function computeRibbon(spec, opts = {}) {
    const tStart = (typeof performance !== "undefined" && performance.now) ? performance.now() : Date.now();
    const nowMs = () => (typeof performance !== "undefined" && performance.now) ? performance.now() : Date.now();
    const onProgress = typeof opts.onProgress === "function" ? opts.onProgress : null;
    let lastEmit = 0;
    const emit = (phaseLabel, pct, detail = "", force = false) => {
      if (!onProgress) return;
      const now = nowMs();
      if (!force && (now - lastEmit) < 120) return;
      lastEmit = now;
      const elapsedMs = Math.max(1, now - tStart);
      const p = Math.max(1, Math.min(99, Math.round(pct)));
      const etaMs = p >= 5 ? Math.round((elapsedMs / p) * (100 - p)) : null;
      onProgress({ job: "ribbon", phaseLabel, detail, pct: p, elapsedMs: Math.round(elapsedMs), etaMs });
    };

    const compiled = compileModel(spec);
    const N = compiled.N;
    const nOrb = compiled.nOrb;
    const sbMode = compiled.spinBlockMode;
    const isDecoupled = !compiled.hasOverlap && (sbMode === "degenerate" || sbMode === "decoupled") && compiled.upIdx;
    const effBlockN = isDecoupled ? nOrb : N;
    const dim = compiled.dim;
    const edgeType = opts.edgeType || "zigzag"; // zigzag | armchair
    // Keep ribbon block matrix <= ~144x144 so even 108x108 supercells solve in ~2-3s instead of 30 minutes!
    const maxSafeW = Math.max(2, Math.min(48, Math.floor(144 / Math.max(1, effBlockN))));
    const minW = Math.min(4, maxSafeW);
    const width = Math.max(minW, Math.min(maxSafeW, parseInt(opts.width, 10) || (dim === 1 ? Math.min(28, maxSafeW) : Math.min(18, maxSafeW))));
    const Ntot = width * N;
    const reqNk = dim === 1 ? 1 : Math.max(20, Math.min(96, parseInt(opts.nk, 10) || 64));
    const nk = dim === 1 ? 1 : ((width * effBlockN >= 100 && reqNk > 32) ? 28 : reqNk);
    const vTop = Number(opts.vTop) || 0;
    const vBot = Number(opts.vBot) || 0;

    const { rxArr, ryArr } = extractCellRIndices(compiled);
    const edgeSpan = Math.max(1, Math.min(2, Math.floor(width * 0.16) || 1));
    const matLabel = `${Ntot}×${Ntot} ribbon${isDecoupled ? (sbMode === "degenerate" ? ` (1×${width * nOrb} spin-deg)` : ` (2×${width * nOrb} decoupled)`) : ""}`;

    const assembleBlockAtKPar = (kPar, idxList, blockN, rowShift) => {
      const Mtot = width * blockN;
      const Hre = new Float64Array(Mtot * Mtot);
      const Him = new Float64Array(Mtot * Mtot);
      const useOv = compiled.hasOverlap && !idxList;
      const Sre = useOv ? new Float64Array(Mtot * Mtot) : null;
      const Sim = useOv ? new Float64Array(Mtot * Mtot) : null;
      const count = idxList ? idxList.length : compiled.M;
      for (let y = 0; y < width; y++) {
        const yOff = y * blockN;
        for (let p = 0; p < count; p++) {
          const i = idxList ? idxList[p] : p;
          const rx = rxArr[i], ry = ryArr[i];
          let dy, ph;
          if (dim === 1) {
            dy = rx; ph = 0;
          } else if (edgeType === "armchair") {
            dy = rx - ry;
            ph = 0.5 * kPar * (rx + ry);
          } else {
            dy = ry;
            ph = kPar * rx;
          }
          const y2 = y + dy;
          if (y2 < 0 || y2 >= width) continue;
          const c = Math.cos(ph), s = Math.sin(ph);
          const tr = compiled.tRe[i], ti = compiled.tIm[i];
          const hr = tr * c - ti * s, hi = tr * s + ti * c;
          const row = yOff + (compiled.tA[i] - rowShift);
          const col = y2 * blockN + (compiled.tB[i] - rowShift);
          Hre[row * Mtot + col] += hr;
          Him[row * Mtot + col] += hi;
          if (Sre) {
            const sr = compiled.sRe[i], si = compiled.sIm[i];
            Sre[row * Mtot + col] += sr * c - si * s;
            Sim[row * Mtot + col] += sr * s + si * c;
          }
        }
        if (y === 0 && Math.abs(vBot) > 1e-9) {
          for (let a = 0; a < blockN; a++) Hre[(yOff + a) * Mtot + (yOff + a)] += vBot;
        }
        if (y === width - 1 && Math.abs(vTop) > 1e-9) {
          for (let a = 0; a < blockN; a++) Hre[(yOff + a) * Mtot + (yOff + a)] += vTop;
        }
      }
      return Sre ? solveGeneralizedHermitian(Hre, Him, Sre, Sim, Mtot, true) : solveHermitian(Hre, Him, Mtot);
    };

    const solveAtKPar = (kPar) => {
      if (!isDecoupled) return assembleBlockAtKPar(kPar, null, N, 0);
      const Mhalf = width * nOrb;
      const eigUp = assembleBlockAtKPar(kPar, compiled.upIdx, nOrb, 0);
      const evals = new Float64Array(Ntot);
      const vre = new Float64Array(Ntot * Ntot);
      const vim = new Float64Array(Ntot * Ntot);
      if (sbMode === "degenerate") {
        for (let k = 0; k < Mhalf; k++) {
          const c0 = 2 * k, c1 = c0 + 1;
          evals[c0] = eigUp.evals[k];
          evals[c1] = eigUp.evals[k];
          for (let y = 0; y < width; y++) {
            const yHalf = y * nOrb, yFull = y * N;
            for (let a = 0; a < nOrb; a++) {
              const vr = eigUp.vre[(yHalf + a) * Mhalf + k];
              const vi = eigUp.vim[(yHalf + a) * Mhalf + k];
              vre[(yFull + a) * Ntot + c0] = vr;
              vim[(yFull + a) * Ntot + c0] = vi;
              vre[(yFull + nOrb + a) * Ntot + c1] = vr;
              vim[(yFull + nOrb + a) * Ntot + c1] = vi;
            }
          }
        }
        return { evals, vre, vim };
      }
      const eigDn = assembleBlockAtKPar(kPar, compiled.dnIdx, nOrb, nOrb);
      let p = 0, q = 0, col = 0;
      while (p < Mhalf || q < Mhalf) {
        const takeUp = q >= Mhalf || (p < Mhalf && eigUp.evals[p] <= eigDn.evals[q]);
        if (takeUp) {
          evals[col] = eigUp.evals[p];
          for (let y = 0; y < width; y++) {
            const yHalf = y * nOrb, yFull = y * N;
            for (let a = 0; a < nOrb; a++) {
              vre[(yFull + a) * Ntot + col] = eigUp.vre[(yHalf + a) * Mhalf + p];
              vim[(yFull + a) * Ntot + col] = eigUp.vim[(yHalf + a) * Mhalf + p];
            }
          }
          p++;
        } else {
          evals[col] = eigDn.evals[q];
          for (let y = 0; y < width; y++) {
            const yHalf = y * nOrb, yFull = y * N;
            for (let a = 0; a < nOrb; a++) {
              vre[(yFull + nOrb + a) * Ntot + col] = eigDn.vre[(yHalf + a) * Mhalf + q];
              vim[(yFull + nOrb + a) * Ntot + col] = eigDn.vim[(yHalf + a) * Mhalf + q];
            }
          }
          q++;
        }
        col++;
      }
      return { evals, vre, vim };
    };

    const getStateSpatialProfile = (sol, bandIdx) => {
      const prof = new Float64Array(width);
      let wBot = 0, wTop = 0;
      for (let y = 0; y < width; y++) {
        let p = 0;
        const yOff = y * N;
        for (let a = 0; a < N; a++) {
          const idx = (yOff + a) * Ntot + bandIdx;
          p += sol.vre[idx] * sol.vre[idx] + sol.vim[idx] * sol.vim[idx];
        }
        prof[y] = p;
        if (y < edgeSpan) wBot += p;
        if (y >= width - edgeSpan) wTop += p;
      }
      return { prof: Array.from(prof), wTop, wBot, edgeSigned: wTop - wBot, edgeTotal: wTop + wBot };
    };

    // Case 1: 1D Finite Open-Boundary Chain (SSH / 1D chain)
    if (dim === 1) {
      const sol = solveAtKPar(0);
      const evals = Array.from(sol.evals);
      const edgeSigned = [], edgeTotal = [], profiles = [];
      let bestEdgeIdx = Math.floor(Ntot / 2), bestEdgeScore = -1, nEdgeStates = 0;
      for (let b = 0; b < Ntot; b++) {
        const sp = getStateSpatialProfile(sol, b);
        edgeSigned.push(sp.edgeSigned);
        edgeTotal.push(sp.edgeTotal);
        profiles.push(sp.prof);
        if (sp.edgeTotal > 0.55) {
          nEdgeStates++;
          if (sp.edgeTotal > bestEdgeScore) { bestEdgeScore = sp.edgeTotal; bestEdgeIdx = b; }
        }
      }
      const midE = 0.5 * (evals[Math.floor(Ntot / 2) - 1] + evals[Math.floor(Ntot / 2)]);
      return {
        dim: 1, width, edgeType: "open_chain", nBands: Ntot, nk: 1,
        evals, edgeSigned, edgeTotal, profiles,
        highlightIdx: bestEdgeIdx,
        highlightProfile: profiles[bestEdgeIdx],
        highlightEnergy: evals[bestEdgeIdx],
        highlightEdgeWeight: edgeTotal[bestEdgeIdx],
        nEdgeStates,
        eMin: evals[0], eMax: evals[Ntot - 1], midE
      };
    }

    // Case 2: 2D Nanoribbon (Zigzag / Armchair)
    const kArr = new Float64Array(nk);
    const bands = Array.from({ length: Ntot }, () => new Float64Array(nk));
    const edgeSigned = Array.from({ length: Ntot }, () => new Float64Array(nk));
    const edgeTotal = Array.from({ length: Ntot }, () => new Float64Array(nk));
    let eMin = Infinity, eMax = -Infinity;

    // Pick a representative highlight state (strongest edge-localized state near middle bands!)
    const midBandLo = Math.max(0, Math.floor(Ntot * 0.35));
    const midBandHi = Math.min(Ntot - 1, Math.ceil(Ntot * 0.65));
    let bestHighlight = { ik: Math.floor(nk / 2), band: Math.floor(Ntot / 2), score: -1, profile: new Array(width).fill(1 / width), E: 0, edgeW: 0, kPar: 0 };

    emit(`Diagonalizing ${edgeType === "armchair" ? "Armchair" : "Zigzag"} Ribbon (0/${nk} k∥-pts)`, 4, matLabel, true);
    for (let ik = 0; ik < nk; ik++) {
      const kPar = -Math.PI + (2 * Math.PI * ik) / (nk - 1);
      kArr[ik] = kPar;
      const sol = solveAtKPar(kPar);
      for (let b = 0; b < Ntot; b++) {
        const E = sol.evals[b];
        bands[b][ik] = E;
        if (E < eMin) eMin = E;
        if (E > eMax) eMax = E;
        let wBot = 0, wTop = 0;
        for (let y = 0; y < edgeSpan; y++) {
          const yOff = y * N;
          for (let a = 0; a < N; a++) {
            const idx = (yOff + a) * Ntot + b;
            wBot += sol.vre[idx] * sol.vre[idx] + sol.vim[idx] * sol.vim[idx];
          }
        }
        for (let y = width - edgeSpan; y < width; y++) {
          const yOff = y * N;
          for (let a = 0; a < N; a++) {
            const idx = (yOff + a) * Ntot + b;
            wTop += sol.vre[idx] * sol.vre[idx] + sol.vim[idx] * sol.vim[idx];
          }
        }
        edgeSigned[b][ik] = wTop - wBot;
        edgeTotal[b][ik] = wTop + wBot;
        if (b >= midBandLo && b <= midBandHi && (wTop + wBot) > bestHighlight.score) {
          const sp = getStateSpatialProfile(sol, b);
          bestHighlight = { ik, band: b, score: wTop + wBot, profile: sp.prof, E, edgeW: wTop + wBot, edgeSigned: wTop - wBot, kPar };
        }
      }
      emit(`Diagonalizing ${edgeType === "armchair" ? "Armchair" : "Zigzag"} Ribbon (${ik + 1}/${nk} k∥-pts)`, 4 + ((ik + 1) / nk) * 94, matLabel, false);
    }

    // Optional explicit pick override (when user clicks a band on the ribbon plot!)
    if (opts.pickKPar != null && opts.pickBand != null) {
      const pb = Math.max(0, Math.min(Ntot - 1, parseInt(opts.pickBand, 10)));
      const solP = solveAtKPar(Number(opts.pickKPar));
      const sp = getStateSpatialProfile(solP, pb);
      bestHighlight = { ik: -1, band: pb, score: sp.edgeTotal, profile: sp.prof, E: solP.evals[pb], edgeW: sp.edgeTotal, edgeSigned: sp.edgeSigned, kPar: Number(opts.pickKPar) };
    }

    return {
      dim: 2, width, maxSafeW, edgeType, nBands: Ntot, nk,
      kArr: Array.from(kArr),
      bands: bands.map(a => Array.from(a)),
      edgeSigned: edgeSigned.map(a => Array.from(a)),
      edgeTotal: edgeTotal.map(a => Array.from(a)),
      eMin, eMax,
      highlight: bestHighlight
    };
  }

  // ==========================================================================
  // PHASE 2C (Modern WannierTools Engine): Iterative Sancho-Rubio Surface Green's Function
  // Computes exact semi-infinite ARPES surface spectral function A_surf(k_par, E) & A_bulk(k_par, E)
  // via exponential layer-doubling decimation renormalization (2^16 = 65,536 layers in ~12 steps!).
  // ==========================================================================
  function computeSurfaceGreen(spec, opts = {}) {
    const tStart = (typeof performance !== "undefined" && performance.now) ? performance.now() : Date.now();
    const nowMs = () => (typeof performance !== "undefined" && performance.now) ? performance.now() : Date.now();
    const onProgress = typeof opts.onProgress === "function" ? opts.onProgress : null;
    let lastEmit = 0;
    const emit = (phaseLabel, pct, detail = "", force = false) => {
      if (!onProgress) return;
      const now = nowMs();
      if (!force && (now - lastEmit) < 120) return;
      lastEmit = now;
      const elapsedMs = Math.max(1, now - tStart);
      const p = Math.max(1, Math.min(99, Math.round(pct)));
      const etaMs = p >= 5 ? Math.round((elapsedMs / p) * (100 - p)) : null;
      onProgress({ job: "ribbon", phaseLabel, detail, pct: p, elapsedMs: Math.round(elapsedMs), etaMs });
    };

    const compiled = compileModel(spec);
    const N = compiled.N;
    const nOrb = compiled.nOrb;
    const sbMode = compiled.spinBlockMode;
    const isDecoupled = !compiled.hasOverlap && (sbMode === "degenerate" || sbMode === "decoupled") && compiled.upIdx;
    const effBlockN = isDecoupled ? nOrb : N;
    const edgeType = opts.edgeType || "zigzag";
    const surfaceSide = opts.surfaceSide === "bot" ? "bot" : "top";
    const vSurf = surfaceSide === "bot" ? (Number(opts.vBot) || 0) : (Number(opts.vTop) || 0);
    const eta = Math.max(0.008, Number(opts.eta) || 0.032);
    const { rxArr, ryArr } = extractCellRIndices(compiled);

    // Determine principal-layer thickness L_pl = max(|dy|) so hopping connects ONLY adjacent principal layers!
    let maxDy = 1;
    for (let i = 0; i < compiled.M; i++) {
      const dy = edgeType === "armchair" ? Math.abs(rxArr[i] - ryArr[i]) : Math.abs(ryArr[i]);
      if (dy > maxDy && dy <= 4) maxDy = dy;
    }
    const maxPlForSpeed = Math.max(1, Math.floor(32 / Math.max(1, effBlockN)));
    const Lpl = Math.min(maxDy, maxPlForSpeed);
    const Mpl = Lpl * effBlockN;

    // Adaptive k_par and Energy grid resolution based on principal-layer block size Mpl
    const nk = Mpl >= 40 ? 14 : (Mpl >= 28 ? 22 : (Mpl >= 14 ? 36 : 56));
    const nE = Mpl >= 40 ? 20 : (Mpl >= 28 ? 34 : (Mpl >= 14 ? 52 : 76));
    const maxDecimIter = Mpl >= 40 ? 10 : 16;

    // Determine bulk energy window cleanly from a quick 8x8 BZ scan
    let eMin = Infinity, eMax = -Infinity;
    for (let ix = 0; ix < 8; ix++) {
      for (let iy = 0; iy < 8; iy++) {
        const kc = kFracToCart(compiled.B, [(ix + 0.5) / 8, (iy + 0.5) / 8, 0]);
        const sol = solveAtK(compiled, kc[0], kc[1], kc[2], false, false);
        if (sol.evals[0] < eMin) eMin = sol.evals[0];
        if (sol.evals[N - 1] > eMax) eMax = sol.evals[N - 1];
      }
    }
    const span = Math.max(0.6, eMax - eMin);
    const eLo = opts.eMin != null ? Number(opts.eMin) : (eMin - 0.08 * span);
    const eHi = opts.eMax != null ? Number(opts.eMax) : (eMax + 0.08 * span);
    const eGrid = new Float64Array(nE);
    for (let ie = 0; ie < nE; ie++) eGrid[ie] = eLo + ((eHi - eLo) * ie) / (nE - 1);
    const kArr = new Float64Array(nk);
    for (let ik = 0; ik < nk; ik++) kArr[ik] = -Math.PI + (2 * Math.PI * ik) / (nk - 1);

    const buildPrincipalMatrices = (kPar, idxList, blockN, rowShift) => {
      const m = Lpl * blockN;
      const H00r = new Float64Array(m * m), H00i = new Float64Array(m * m);
      const H01r = new Float64Array(m * m), H01i = new Float64Array(m * m);
      const count = idxList ? idxList.length : compiled.M;
      for (let p = 0; p < count; p++) {
        const i = idxList ? idxList[p] : p;
        const rx = rxArr[i], ry = ryArr[i];
        const dy = edgeType === "armchair" ? (rx - ry) : ry;
        const ph = edgeType === "armchair" ? (0.5 * kPar * (rx + ry)) : (kPar * rx);
        const c = Math.cos(ph), s = Math.sin(ph);
        const tr = compiled.tRe[i], ti = compiled.tIm[i];
        const hr = tr * c - ti * s, hi = tr * s + ti * c;
        const a = compiled.tA[i] - rowShift, b = compiled.tB[i] - rowShift;
        for (let l1 = 0; l1 < Lpl; l1++) {
          const l2 = l1 + dy;
          const row = l1 * blockN + a;
          if (l2 >= 0 && l2 < Lpl) {
            const col = l2 * blockN + b;
            H00r[row * m + col] += hr; H00i[row * m + col] += hi;
          } else if (l2 >= Lpl && l2 < 2 * Lpl) {
            const col = (l2 - Lpl) * blockN + b;
            H01r[row * m + col] += hr; H01i[row * m + col] += hi;
          }
        }
      }
      // For top surface, semi-infinite crystal extends inward (-dy), so swap H01 -> H01^H!
      if (surfaceSide === "top") {
        const trR = new Float64Array(m * m), trI = new Float64Array(m * m);
        for (let r = 0; r < m; r++) for (let c = 0; c < m; c++) {
          trR[r * m + c] = H01r[c * m + r];
          trI[r * m + c] = -H01i[c * m + r];
        }
        return { H00r, H00i, H01r: trR, H01i: trI, m };
      }
      return { H00r, H00i, H01r, H01i, m };
    };

    const sanchoRubioAtE = (H00r, H00i, H01r, H01i, m, E) => {
      const m2 = m * m;
      const esR = new Float64Array(H00r), esI = new Float64Array(H00i);
      const ebR = new Float64Array(H00r), ebI = new Float64Array(H00i);
      if (Math.abs(vSurf) > 1e-9) {
        const sOff = surfaceSide === "top" ? (Lpl - 1) * (m / Lpl) : 0;
        const sLen = m / Lpl;
        for (let i = sOff; i < sOff + sLen; i++) esR[i * m + i] += vSurf;
      }
      let aR = new Float64Array(H01r), aI = new Float64Array(H01i);
      let bR = new Float64Array(m2), bI = new Float64Array(m2);
      for (let r = 0; r < m; r++) for (let c = 0; c < m; c++) {
        bR[r * m + c] = H01r[c * m + r];
        bI[r * m + c] = -H01i[c * m + r];
      }
      const zMinusR = new Float64Array(m2), zMinusI = new Float64Array(m2);
      for (let it = 0; it < maxDecimIter; it++) {
        for (let k = 0; k < m2; k++) { zMinusR[k] = -ebR[k]; zMinusI[k] = -ebI[k]; }
        for (let i = 0; i < m; i++) { zMinusR[i * m + i] += E; zMinusI[i * m + i] += eta; }
        const g = complexMatInv(zMinusR, zMinusI, m);
        const t1 = complexMatMul(aR, aI, g.re, g.im, m);
        const t2 = complexMatMul(bR, bI, g.re, g.im, m);
        const d1 = complexMatMul(t1.re, t1.im, bR, bI, m);
        const d2 = complexMatMul(t2.re, t2.im, aR, aI, m);
        const nextA = complexMatMul(t1.re, t1.im, aR, aI, m);
        const nextB = complexMatMul(t2.re, t2.im, bR, bI, m);
        let maxNorm = 0;
        for (let k = 0; k < m2; k++) {
          esR[k] += d1.re[k]; esI[k] += d1.im[k];
          ebR[k] += d1.re[k] + d2.re[k]; ebI[k] += d1.im[k] + d2.im[k];
          const mn = Math.abs(nextA.re[k]) + Math.abs(nextA.im[k]) + Math.abs(nextB.re[k]) + Math.abs(nextB.im[k]);
          if (mn > maxNorm) maxNorm = mn;
        }
        aR = nextA.re; aI = nextA.im;
        bR = nextB.re; bI = nextB.im;
        if (maxNorm < 1e-7) break;
      }
      // Surface & Bulk Green's functions
      for (let k = 0; k < m2; k++) { zMinusR[k] = -esR[k]; zMinusI[k] = -esI[k]; }
      for (let i = 0; i < m; i++) { zMinusR[i * m + i] += E; zMinusI[i * m + i] += eta; }
      const Gs = complexMatInv(zMinusR, zMinusI, m);
      for (let k = 0; k < m2; k++) { zMinusR[k] = -ebR[k]; zMinusI[k] = -ebI[k]; }
      for (let i = 0; i < m; i++) { zMinusR[i * m + i] += E; zMinusI[i * m + i] += eta; }
      const Gb = complexMatInv(zMinusR, zMinusI, m);
      let trS = 0, trB = 0;
      for (let i = 0; i < m; i++) {
        trS += -Gs.im[i * m + i];
        trB += -Gb.im[i * m + i];
      }
      return [Math.max(0, trS / Math.PI), Math.max(0, trB / Math.PI)];
    };

    const aSurf = new Float64Array(nE * nk);
    const aBulk = new Float64Array(nE * nk);
    let maxA = 1e-4;
    const matLabel = `Sancho–Rubio ${Mpl}×${Mpl} PL (${Lpl}L) · ${nk}×${nE} ARPES`;
    emit(`Sancho–Rubio Surface Green's Function (0/${nk} k∥)`, 4, matLabel, true);

    for (let ik = 0; ik < nk; ik++) {
      const kPar = kArr[ik];
      if (isDecoupled) {
        const up = buildPrincipalMatrices(kPar, compiled.upIdx, nOrb, 0);
        const dn = sbMode === "degenerate" ? null : buildPrincipalMatrices(kPar, compiled.dnIdx, nOrb, nOrb);
        for (let ie = 0; ie < nE; ie++) {
          const E = eGrid[ie];
          const [sU, bU] = sanchoRubioAtE(up.H00r, up.H00i, up.H01r, up.H01i, up.m, E);
          let sTot = sU, bTot = bU;
          if (sbMode === "degenerate") { sTot *= 2; bTot *= 2; }
          else {
            const [sD, bD] = sanchoRubioAtE(dn.H00r, dn.H00i, dn.H01r, dn.H01i, dn.m, E);
            sTot += sD; bTot += bD;
          }
          aSurf[ie * nk + ik] = sTot;
          aBulk[ie * nk + ik] = bTot;
          if (sTot > maxA) maxA = sTot;
        }
      } else {
        const fl = buildPrincipalMatrices(kPar, null, N, 0);
        for (let ie = 0; ie < nE; ie++) {
          const [sTot, bTot] = sanchoRubioAtE(fl.H00r, fl.H00i, fl.H01r, fl.H01i, fl.m, eGrid[ie]);
          aSurf[ie * nk + ik] = sTot;
          aBulk[ie * nk + ik] = bTot;
          if (sTot > maxA) maxA = sTot;
        }
      }
      emit(`Sancho–Rubio Surface Green's Function (${ik + 1}/${nk} k∥)`, 4 + ((ik + 1) / nk) * 94, matLabel, false);
    }

    // Also compute k-integrated Surface LDOS vs Bulk LDOS and find peak surface-contrast k_par slice!
    const surfLdos = new Float64Array(nE), bulkLdos = new Float64Array(nE);
    let bestSliceIk = Math.floor(nk / 2), bestEdgeContrast = -1;
    for (let ik = 0; ik < nk; ik++) {
      let cScore = 0;
      for (let ie = 0; ie < nE; ie++) {
        const sv = aSurf[ie * nk + ik], bv = aBulk[ie * nk + ik];
        surfLdos[ie] += sv / nk;
        bulkLdos[ie] += bv / nk;
        if (bv < maxA * 0.08 && sv > cScore) cScore = sv;
      }
      if (cScore > bestEdgeContrast) { bestEdgeContrast = cScore; bestSliceIk = ik; }
    }
    const pickIk = opts.pickIk != null ? Math.max(0, Math.min(nk - 1, parseInt(opts.pickIk, 10))) : bestSliceIk;
    const sliceSurf = Array.from({ length: nE }, (_, ie) => aSurf[ie * nk + pickIk]);
    const sliceBulk = Array.from({ length: nE }, (_, ie) => aBulk[ie * nk + pickIk]);

    return {
      mode: "arpes",
      dim: compiled.dim,
      edgeType,
      surfaceSide,
      nk, nE, Lpl, Mpl, eta,
      eMin: eLo, eMax: eHi,
      kArr: Array.from(kArr),
      eGrid: Array.from(eGrid),
      aSurf: Array.from(aSurf),
      aBulk: Array.from(aBulk),
      maxA,
      surfLdos: Array.from(surfLdos),
      bulkLdos: Array.from(bulkLdos),
      pickIk,
      pickKPar: kArr[pickIk],
      sliceSurf,
      sliceBulk
    };
  }

  // ==========================================================================
  // PHASE 3A: Kubo-Greenwood Optical Conductivity & Valley Circular Dichroism
  // Exact 2D Kubo-Greenwood normalized to sigma_0 = e^2/(4*hbar) (Graphene = 1.000)
  // Auto-solves chemical potential E_F when omitted; fast edge-only CD & periodic BZ map on supercells!
  // ==========================================================================
  function computeOptics(spec, opts = {}) {
    const tStart = (typeof performance !== "undefined" && performance.now) ? performance.now() : Date.now();
    const nowMs = () => (typeof performance !== "undefined" && performance.now) ? performance.now() : Date.now();
    const onProgress = typeof opts.onProgress === "function" ? opts.onProgress : null;
    let lastEmit = 0;
    const emit = (phaseLabel, pct, detail = "", force = false) => {
      if (!onProgress) return;
      const now = nowMs();
      if (!force && (now - lastEmit) < 120) return;
      lastEmit = now;
      const elapsedMs = Math.max(1, now - tStart);
      const p = Math.max(1, Math.min(99, Math.round(pct)));
      const etaMs = p >= 5 ? Math.round((elapsedMs / p) * (100 - p)) : null;
      onProgress({ job: "optics", phaseLabel, detail, pct: p, elapsedMs: Math.round(elapsedMs), etaMs });
    };

    const compiled = compileModel(spec);
    const N = compiled.N;
    const nOrb = compiled.nOrb;
    const sbMode = compiled.spinBlockMode;
    const reqNk = Math.max(12, Math.min(72, parseInt(opts.nk, 10) || 24));
    const nk = (N >= 60 && reqNk > 20) ? 16 : ((N >= 32 && reqNk > 24) ? 20 : ((N <= 4 && reqNk >= 24) ? Math.min(64, reqNk * 2) : reqNk));
    const gamma = Math.max(0.01, Number(opts.gamma) || 0.055);
    const wMax = Math.max(1.0, Number(opts.wMax) || 6.0);
    const nW = 180;
    const nMap = Math.max(22, Math.min(48, parseInt(opts.nMap, 10) || (N >= 28 ? 48 : 32)));
    const nOcc = Math.max(1, Math.min(N - 1, compiled.defaultFilling));
    const matLabel = `${N}×${N} ${compiled.spinful ? "Spinful" : "Spinless"}${sbMode === "degenerate" ? ` (1×${nOrb})` : sbMode === "decoupled" ? ` (2×${nOrb})` : ""}`;

    const B = compiled.B;
    const bzArea = compiled.dim >= 2 ? (Math.abs(B[0][0] * B[1][1] - B[0][1] * B[1][0]) || 1.0) : (vNorm(B[0]) || 1.0);
    const nx = nk, ny = compiled.dim >= 2 ? nk : 1;
    const totalK = nx * ny;
    const spinDeg = compiled.spinful ? 1.0 : 2.0;

    // Auto-solve exact chemical potential E_F if not supplied (prevents defaulting to 0.0 eV for shifted models!)
    let eFermi = (opts.eFermi != null && Number.isFinite(Number(opts.eFermi))) ? Number(opts.eFermi) : null;
    if (eFermi == null) {
      const nProbe = compiled.dim >= 2 ? Math.min(12, nk) : Math.min(48, nk);
      const pyN = compiled.dim >= 2 ? nProbe : 1;
      const probeE = new Float64Array(nProbe * pyN * N);
      let c = 0;
      for (let ix = 0; ix < nProbe; ix++) {
        const fx = (ix + 0.5) / nProbe - 0.5;
        for (let iy = 0; iy < pyN; iy++) {
          const fy = pyN > 1 ? (iy + 0.5) / pyN - 0.5 : 0;
          const kc = kFracToCart(B, [fx, fy, 0]);
          const sol = solveAtK(compiled, kc[0], kc[1], kc[2], false, false);
          for (let b = 0; b < N; b++) probeE[c++] = sol.evals[b];
        }
      }
      probeE.sort();
      const idxF = Math.max(0, Math.min(probeE.length - 1, Math.round((nOcc / N) * probeE.length) - 1));
      eFermi = idxF + 1 < probeE.length ? 0.5 * (probeE[idxF] + probeE[idxF + 1]) : probeE[idxF];
    }

    const wGrid = new Float64Array(nW);
    for (let i = 0; i < nW; i++) wGrid[i] = 0.05 + ((wMax - 0.05) * i) / (nW - 1);

    const sigXX = new Float64Array(nW);
    const sigYY = new Float64Array(nW);
    const imSigXX = new Float64Array(nW);
    const imSigYY = new Float64Array(nW);
    const sigPlus = new Float64Array(nW);
    const sigMinus = new Float64Array(nW);
    const jdos = new Float64Array(nW);
    const doShift = N <= 24 && compiled.dim >= 2;
    const shiftYYY = doShift ? new Float64Array(nW) : null;
    const shiftXXX = doShift ? new Float64Array(nW) : null;

    // Exact 2D Kubo-Greenwood normalized to sigma_0 = e^2/(4*hbar) (Graphene plateau = 1.000):
    const normFac = (spinDeg * bzArea) / (Math.PI * Math.PI * nx * ny);
    const jdosFac = spinDeg / (Math.PI * nx * ny);
    // Exact 2D sheet shift current prefactor in uA*nm/V^2: (e^2/hbar)*(1 A / V) = 24.34135 uA*nm/V^2!
    const shiftFac = (24.34135 * spinDeg * bzArea) / (4 * Math.PI * Math.PI * nx * ny);
    const g2 = gamma * gamma;
    const kT = 0.015;

    // Assemble gauge-invariant 2nd derivative w^{ab} = d^2H / (dk_a dk_b) in eigenbasis for exact Sipe-Shkrebtii Shift Current!
    const computeEigenW2 = (kc, sol) => {
      const N2 = N * N;
      const wxxR = new Float64Array(N2), wxxI = new Float64Array(N2);
      const wyyR = new Float64Array(N2), wyyI = new Float64Array(N2);
      const { tA, tB, tDx, tDy, tDz, tVx, tVy, tRe, tIm, M } = compiled;
      for (let i = 0; i < M; i++) {
        const idx = tA[i] * N + tB[i];
        const ph = kc[0] * tDx[i] + kc[1] * tDy[i] + kc[2] * tDz[i];
        const c = Math.cos(ph), s = Math.sin(ph);
        const hr = tRe[i] * c - tIm[i] * s, hi = tRe[i] * s + tIm[i] * c;
        const vxx = -(tVx[i] * tVx[i]), vyy = -(tVy[i] * tVy[i]);
        wxxR[idx] += hr * vxx; wxxI[idx] += hi * vxx;
        wyyR[idx] += hr * vyy; wyyI[idx] += hi * vyy;
      }
      const { vre, vim } = sol;
      const txR = new Float64Array(N2), txI = new Float64Array(N2);
      const tyR = new Float64Array(N2), tyI = new Float64Array(N2);
      for (let i = 0; i < N; i++) {
        const iN = i * N;
        for (let j = 0; j < N; j++) {
          const xr = wxxR[iN + j], xi = wxxI[iN + j], yr = wyyR[iN + j], yi = wyyI[iN + j];
          if (Math.abs(xr) < 1e-14 && Math.abs(xi) < 1e-14 && Math.abs(yr) < 1e-14 && Math.abs(yi) < 1e-14) continue;
          const jN = j * N;
          for (let m = 0; m < N; m++) {
            const vr = vre[jN + m], vi = vim[jN + m];
            txR[iN + m] += xr * vr - xi * vi; txI[iN + m] += xr * vi + xi * vr;
            tyR[iN + m] += yr * vr - yi * vi; tyI[iN + m] += yr * vi + yi * vr;
          }
        }
      }
      const exR = new Float64Array(N2), exI = new Float64Array(N2);
      const eyR = new Float64Array(N2), eyI = new Float64Array(N2);
      for (let n = 0; n < N; n++) {
        const nN = n * N;
        for (let m = 0; m < N; m++) {
          let sxr = 0, sxi = 0, syr = 0, syi = 0;
          for (let i = 0; i < N; i++) {
            const ur = vre[i * N + n], ui = vim[i * N + n];
            sxr += ur * txR[i * N + m] + ui * txI[i * N + m];
            sxi += ur * txI[i * N + m] - ui * txR[i * N + m];
            syr += ur * tyR[i * N + m] + ui * tyI[i * N + m];
            syi += ur * tyI[i * N + m] - ui * tyR[i * N + m];
          }
          exR[nN + m] = sxr; exI[nN + m] = sxi;
          eyR[nN + m] = syr; eyI[nN + m] = syi;
        }
      }
      return { wxxR: exR, wxxI: exI, wyyR: eyR, wyyI: eyI };
    };

    // Fast edge-only circular dichroism eta(k) from a solved state (computes ONLY edge band pairs -> O(edge*nnz)!)
    const vIdx = Math.max(0, nOcc - 1);
    const cIdx = Math.min(N - 1, nOcc);
    const evalCdFromSol = (sol, preVel = null) => {
      const eV = sol.evals[vIdx], eC = sol.evals[cIdx];
      const edgeTol = 0.065; // Captures bright A-exciton even in dark WSe2/WS2 (Delta_c ~ 30-45 meV)!
      let sumP = 0, sumM = 0;
      if (preVel) {
        const { vxRe, vxIm, vyRe, vyIm } = preVel;
        for (let n = 0; n <= vIdx; n++) {
          if (eV - sol.evals[n] > edgeTol) continue;
          for (let m = cIdx; m < N; m++) {
            if (sol.evals[m] - eC > edgeTol) continue;
            const vxr = vxRe[n * N + m], vxi = vxIm[n * N + m];
            const vyr = vyRe[n * N + m], vyi = vyIm[n * N + m];
            const ppr = vxr - vyi, ppi = vxi + vyr;
            const pmr = vxr + vyi, pmi = vxi - vyr;
            sumP += 0.5 * (ppr * ppr + ppi * ppi);
            sumM += 0.5 * (pmr * pmr + pmi * pmi);
          }
        }
        return (sumP + sumM) > 1e-10 ? (sumP - sumM) / (sumP + sumM) : 0;
      }
      // Edge-only direct sparse inner products <v_n | dHx, dHy | v_m> (1000x faster than full N x N transform!)
      const vBands = [], cBands = [];
      for (let n = 0; n <= vIdx; n++) if (eV - sol.evals[n] <= edgeTol) vBands.push(n);
      for (let m = cIdx; m < N; m++) if (sol.evals[m] - eC <= edgeTol) cBands.push(m);
      if (!vBands.length || !cBands.length) return 0;
      const { vre, vim, dHxRe, dHxIm, dHyRe, dHyIm } = sol;
      const nC = cBands.length;
      const txR = new Float64Array(N * nC), txI = new Float64Array(N * nC);
      const tyR = new Float64Array(N * nC), tyI = new Float64Array(N * nC);
      for (let i = 0; i < N; i++) {
        const iN = i * N;
        for (let j = 0; j < N; j++) {
          const hxR = dHxRe[iN + j], hxI = dHxIm[iN + j];
          const hyR = dHyRe[iN + j], hyI = dHyIm[iN + j];
          if (Math.abs(hxR) < 1e-14 && Math.abs(hxI) < 1e-14 && Math.abs(hyR) < 1e-14 && Math.abs(hyI) < 1e-14) continue;
          const jN = j * N;
          for (let ci = 0; ci < nC; ci++) {
            const m = cBands[ci];
            const vr = vre[jN + m], vi = vim[jN + m];
            const o = i * nC + ci;
            txR[o] += hxR * vr - hxI * vi; txI[o] += hxR * vi + hxI * vr;
            tyR[o] += hyR * vr - hyI * vi; tyI[o] += hyR * vi + hyI * vr;
          }
        }
      }
      for (let vi0 = 0; vi0 < vBands.length; vi0++) {
        const n = vBands[vi0];
        for (let ci = 0; ci < nC; ci++) {
          let vxr = 0, vxi = 0, vyr = 0, vyi = 0;
          for (let i = 0; i < N; i++) {
            const ur = vre[i * N + n], ui = vim[i * N + n];
            const o = i * nC + ci;
            vxr += ur * txR[o] + ui * txI[o]; vxi += ur * txI[o] - ui * txR[o];
            vyr += ur * tyR[o] + ui * tyI[o]; vyi += ur * tyI[o] - ui * tyR[o];
          }
          const ppr = vxr - vyi, ppi = vxi + vyr;
          const pmr = vxr + vyi, pmi = vxi - vyr;
          sumP += 0.5 * (ppr * ppr + ppi * ppi);
          sumM += 0.5 * (pmr * pmr + pmi * pmi);
        }
      }
      return (sumP + sumM) > 1e-10 ? (sumP - sumM) / (sumP + sumM) : 0;
    };

    emit(`Stage 1/2 · Kubo–Greenwood BZ Integration (0/${totalK} k-pts)`, 3, `${matLabel} · ${nx}×${ny} BZ`, true);
    const gridCd = new Float64Array(totalK);
    const stage1Weight = N >= 28 ? 90 : 58;

    for (let ix = 0; ix < nx; ix++) {
      const fx = (ix + 0.5) / nx;
      for (let iy = 0; iy < ny; iy++) {
        const fy = ny > 1 ? (iy + 0.5) / ny : 0;
        const kc = kFracToCart(B, [fx, fy, 0]);
        const sol = solveAtK(compiled, kc[0], kc[1], kc[2], true);
        const vel = computeEigenVelocities(compiled, sol, { wantSpinCurr: false });
        const { vxRe, vxIm, vyRe, vyIm } = vel;
        const w2 = doShift ? computeEigenW2(kc, sol) : null;
        const gi = ix * ny + iy;
        gridCd[gi] = evalCdFromSol(sol, vel);

        for (let n = 0; n < N; n++) {
          const En = sol.evals[n];
          const xn = (En - eFermi) / kT;
          const fn = xn > 30 ? 0 : (xn < -30 ? 1 : 1 / (1 + Math.exp(xn)));
          if (fn < 1e-4) continue;
          for (let m = n + 1; m < N; m++) {
            const Em = sol.evals[m];
            const xm = (Em - eFermi) / kT;
            const fm = xm > 30 ? 0 : (xm < -30 ? 1 : 1 / (1 + Math.exp(xm)));
            const df = fn - fm;
            if (df < 1e-4) continue;
            const dE = Em - En;
            if (dE < 0.02 || dE > wMax + 6 * gamma) continue;

            const vxr = vxRe[n * N + m], vxi = vxIm[n * N + m];
            const vyr = vyRe[n * N + m], vyi = vyIm[n * N + m];
            const mxx = vxr * vxr + vxi * vxi;
            const myy = vyr * vyr + vyi * vyi;
            const ppr = vxr - vyi, ppi = vxi + vyr;
            const pmr = vxr + vyi, pmi = vxi - vyr;
            const mp = 0.5 * (ppr * ppr + ppi * ppi);
            const mm = 0.5 * (pmr * pmr + pmi * pmi);
            const pref = normFac * df / dE;
            const jpref = jdosFac * df;

            // Exact gauge-invariant Sipe-Shkrebtii / WannierBerri Shift Current integrand Im[r^a_{mn} * r^a_{nm;a}]!
            let sIntX = 0, sIntY = 0;
            if (doShift && w2) {
              const evalShiftDiag = (vR, vI, wR, wI) => {
                // w_nm = En - Em = -dE, w_mn = +dE
                const vnmR = vR[n * N + m], vnmI = vI[n * N + m];
                const vmnR = vR[m * N + n], vmnI = vI[m * N + n];
                const del = vR[n * N + n] - vR[m * N + m];
                const invNm = -1.0 / dE;
                let brR = 2.0 * vnmR * del * invNm - wR[n * N + m];
                let brI = 2.0 * vnmI * del * invNm - wI[n * N + m];
                const reg2 = 1e-4;
                for (let l = 0; l < N; l++) {
                  if (l === n || l === m) continue;
                  const El = sol.evals[l];
                  const dlm = El - Em, dnl = En - El;
                  const fac = (dlm / (dlm * dlm + reg2)) - (dnl / (dnl * dnl + reg2));
                  const pR = vR[n * N + l] * vR[l * N + m] - vI[n * N + l] * vI[l * N + m];
                  const pI = vR[n * N + l] * vI[l * N + m] + vI[n * N + l] * vR[l * N + m];
                  brR += pR * fac;
                  brI += pI * fac;
                }
                // r_{mn} = v_{mn}/(i*dE), r_{nm;a} = (i/(-dE))*bracket => r_{mn} * r_{nm;a} = -(v_{mn} * bracket) / dE^2
                // Im[r_{mn} * r_{nm;a}] = -(vmnR*brI + vmnI*brR) / dE^2
                return -(vmnR * brI + vmnI * brR) / (dE * dE);
              };
              sIntX = -shiftFac * df * evalShiftDiag(vxRe, vxIm, w2.wxxR, w2.wxxI);
              sIntY = -shiftFac * df * evalShiftDiag(vyRe, vyIm, w2.wyyR, w2.wyyI);
            }

            for (let iw = 0; iw < nW; iw++) {
              const w = wGrid[iw];
              const dm = w - dE, dp = w + dE;
              const denM = dm * dm + g2, denP = dp * dp + g2;
              const lor = gamma / denM;
              const imK = (dm / denM) + (dp / denP);
              sigXX[iw] += pref * mxx * lor;
              sigYY[iw] += pref * myy * lor;
              imSigXX[iw] += pref * mxx * imK;
              imSigYY[iw] += pref * myy * imK;
              sigPlus[iw] += pref * mp * lor;
              sigMinus[iw] += pref * mm * lor;
              jdos[iw] += jpref * lor;
              if (doShift) {
                shiftXXX[iw] += sIntX * lor;
                shiftYYY[iw] += sIntY * lor;
              }
            }
          }
        }
        if ((gi & 7) === 7 || gi === totalK - 1) {
          emit(`Stage 1/2 · Kubo–Greenwood BZ Integration (${gi + 1}/${totalK} k-pts)`, 3 + ((gi + 1) / totalK) * stage1Weight, `${matLabel} · ${nx}×${ny} BZ`, false);
        }
      }
    }

    // 2D BZ k-resolved Valley Circular Dichroism eta(k)
    const bzPoly = compiled.dim >= 2 ? compute2DBzPolygon(B) : [];
    let kMax = 0.6;
    bzPoly.forEach(([x, y]) => { kMax = Math.max(kMax, Math.hypot(x, y)); });
    kMax *= 1.18;
    const cdMap = new Float64Array(nMap * nMap);
    const cdEvalAtK = (kx, ky) => {
      const sol = solveAtK(compiled, kx, ky, 0, true);
      return evalCdFromSol(sol, null);
    };

    if (N >= 28 && compiled.dim >= 2) {
      emit(`Stage 2/2 · Mapping Valley Circular Dichroism η(k)`, 95, `${matLabel} · ${nMap}×${nMap}`, true);
      for (let iy = 0; iy < nMap; iy++) {
        const ky = -kMax + (2 * kMax * iy) / (nMap - 1);
        for (let ix = 0; ix < nMap; ix++) {
          const kx = -kMax + (2 * kMax * ix) / (nMap - 1);
          cdMap[iy * nMap + ix] = Math.max(-1, Math.min(1, samplePeriodicBZGrid(compiled.A, gridCd, nx, ny, kx, ky, true)));
        }
      }
    } else {
      emit(`Stage 2/2 · Valley Circular Dichroism Map (${nMap}×${nMap})`, 62, `${matLabel}`, true);
      for (let iy = 0; iy < nMap; iy++) {
        const ky = -kMax + (2 * kMax * iy) / (nMap - 1);
        for (let ix = 0; ix < nMap; ix++) {
          const kx = -kMax + (2 * kMax * ix) / (nMap - 1);
          cdMap[iy * nMap + ix] = cdEvalAtK(kx, ky);
        }
        emit(`Stage 2/2 · Valley CD Map (row ${iy + 1}/${nMap})`, 62 + ((iy + 1) / nMap) * 35, `${matLabel}`, false);
      }
    }

    // Direct K vs K' circular dichroism readout for both 60-deg (1/3,-1/3) and 120-deg (1/3,1/3) hexagonal lattices!
    const a1Norm = vNorm(compiled.A[0]) || 1, a2Norm = vNorm(compiled.A[1]) || 1;
    const is120Hex = (vDot(compiled.A[0], compiled.A[1]) / (a1Norm * a2Norm)) < -0.15;
    const kcK = kFracToCart(B, is120Hex ? [1 / 3, 1 / 3, 0] : [1 / 3, -1 / 3, 0]);
    const kcKp = kFracToCart(B, is120Hex ? [-1 / 3, -1 / 3, 0] : [-1 / 3, 1 / 3, 0]);
    const etaK = cdEvalAtK(kcK[0], kcK[1]);
    const etaKp = cdEvalAtK(kcKp[0], kcKp[1]);

    // Find optical absorption onset, peak conductivity, 2D absorbance (%) & peak shift current
    let peakSig = 0, peakW = 0, peakShift = 0;
    const absXX = new Float64Array(nW), absYY = new Float64Array(nW);
    const PI_ALPHA_PCT = 2.292531; // pi * alpha * 100% (Graphene = 2.293% absorbance!)
    for (let i = 0; i < nW; i++) {
      if (sigXX[i] > peakSig) { peakSig = sigXX[i]; peakW = wGrid[i]; }
      absXX[i] = sigXX[i] * PI_ALPHA_PCT;
      absYY[i] = sigYY[i] * PI_ALPHA_PCT;
      if (doShift) {
        const sAbs = Math.max(Math.abs(shiftYYY[i]), Math.abs(shiftXXX[i]));
        if (sAbs > peakShift) peakShift = sAbs;
      }
    }

    return {
      wGrid: Array.from(wGrid),
      sigXX: Array.from(sigXX),
      sigYY: Array.from(sigYY),
      imSigXX: Array.from(imSigXX),
      imSigYY: Array.from(imSigYY),
      absXX: Array.from(absXX),
      absYY: Array.from(absYY),
      sigPlus: Array.from(sigPlus),
      sigMinus: Array.from(sigMinus),
      jdos: Array.from(jdos),
      shiftYYY: shiftYYY ? Array.from(shiftYYY) : null,
      shiftXXX: shiftXXX ? Array.from(shiftXXX) : null,
      peakShift: Number(peakShift.toFixed(2)),
      cdMap: Array.from(cdMap),
      nMap, kMax, bzPoly,
      matrixDesc: matLabel,
      etaK: Number(etaK.toFixed(4)),
      etaKp: Number(etaKp.toFixed(4)),
      peakSig: Number(peakSig.toFixed(3)),
      peakW: Number(peakW.toFixed(3)),
      peakAbsPct: Number((peakSig * PI_ALPHA_PCT).toFixed(2)),
      nk, gamma, eFermi: Number(eFermi.toFixed(4))
    };
  }

  // ==========================================================================
  // PHASE 3B: DFT-to-TB Parameter Fitting Engine (Nelder-Mead + Pattern Polish)
  // ---- Real-Space H(R) Extraction, Localization Decay & Symmetrization (Wannier90 Engine) ----
  function analyzeRealSpaceHR(compiled, bandSummary = null) {
    const N = compiled.N;
    const A = compiled.A;
    const B = compiled.B;
    const inv2Pi = 1 / (2 * Math.PI);
    const mapR = new Map();
    const getBucket = (rx, ry, rz) => {
      const key = `${rx}_${ry}_${rz}`;
      if (!mapR.has(key)) mapR.set(key, { R: [rx, ry, rz], re: new Float64Array(N * N), im: new Float64Array(N * N) });
      return mapR.get(key);
    };
    getBucket(0, 0, 0);

    for (let i = 0; i < compiled.M; i++) {
      const a = compiled.tA[i], b = compiled.tB[i];
      const oa = compiled.orbitals[a % compiled.nOrb], ob = compiled.orbitals[b % compiled.nOrb];
      const dTau = compiled.gauge === "atomic" ? vSub(compiled.sites[ob.siteIdx].pos, compiled.sites[oa.siteIdx].pos) : [0, 0, 0];
      const Rcart = [compiled.tDx[i] - dTau[0], compiled.tDy[i] - dTau[1], compiled.tDz[i] - dTau[2]];
      const rx = Math.round(vDot(Rcart, B[0]) * inv2Pi);
      const ry = Math.round(vDot(Rcart, B[1]) * inv2Pi);
      const rz = Math.round(vDot(Rcart, B[2]) * inv2Pi);
      const bk = getBucket(rx, ry, rz);
      bk.re[a * N + b] += compiled.tRe[i];
      bk.im[a * N + b] += compiled.tIm[i];
    }

    let maxAbsAll = 0, maxImAll = 0, maxOnSite = 0, hermiticityErr = 0, nonZeroTerms = 0;
    const decayRows = [];
    mapR.forEach((bk) => {
      const [rx, ry, rz] = bk.R;
      const Rc = fracToCart(A, bk.R);
      const rAng = vNorm(Rc);
      let bkMax = 0, bkTerms = 0;
      const opp = mapR.get(`${-rx}_${-ry}_${-rz}`);
      for (let m = 0; m < N; m++) {
        for (let n = 0; n < N; n++) {
          const re = bk.re[m * N + n], im = bk.im[m * N + n];
          const mag = Math.hypot(re, im);
          if (mag > 1e-10) {
            bkTerms++;
            nonZeroTerms++;
            if (mag > bkMax) bkMax = mag;
            if (mag > maxAbsAll) maxAbsAll = mag;
            if (Math.abs(im) > maxImAll) maxImAll = Math.abs(im);
            if (rx === 0 && ry === 0 && rz === 0 && m === n && Math.abs(re) > maxOnSite) maxOnSite = Math.abs(re);
          }
          if (opp) {
            const oRe = opp.re[n * N + m], oIm = opp.im[n * N + m];
            const err = Math.hypot(re - oRe, im + oIm);
            if (err > hermiticityErr) hermiticityErr = err;
          } else if (mag > hermiticityErr) {
            hermiticityErr = mag;
          }
        }
      }
      if (bkTerms > 0) {
        decayRows.push({ R: bk.R, rAng: Number(rAng.toFixed(3)), maxAbs: Number(bkMax.toFixed(6)), nTerms: bkTerms });
      }
    });

    decayRows.sort((u, v) => u.rAng - v.rAng);
    // Group by shell radius (0.15 A bins) for compact decay curve
    const decayShells = [];
    decayRows.forEach(row => {
      const last = decayShells[decayShells.length - 1];
      if (last && Math.abs(row.rAng - last.rAng) < 0.15) {
        if (row.maxAbs > last.maxAbs) last.maxAbs = row.maxAbs;
        last.nR += 1;
        last.nTerms += row.nTerms;
      } else {
        decayShells.push({ rAng: row.rAng, maxAbs: row.maxAbs, nR: 1, nTerms: row.nTerms });
      }
    });

    const maxR = decayShells.length ? decayShells[decayShells.length - 1].rAng : 0;
    const tailAmp = decayShells.length > 1 ? decayShells[decayShells.length - 1].maxAbs : 0;
    const tailRatio = maxAbsAll > 1e-9 ? tailAmp / maxAbsAll : 0;
    const maxImagRatio = maxAbsAll > 1e-9 ? maxImAll / maxAbsAll : 0;
    const localizationQuality = (decayShells.length <= 4 || tailRatio < 0.015)
      ? "Excellent (Exponentially Localized)"
      : (tailRatio < 0.06 ? "Good (Well-Behaved Decay)" : "Caution (Long-Range Tail / Wiggle Risk)");

    const eLo = Number.isFinite(bandSummary?.eMin) ? bandSummary.eMin : -4.0;
    const eHi = Number.isFinite(bandSummary?.eMax) ? bandSummary.eMax : 4.0;
    const vbmVal = bandSummary?.vbm ? (bandSummary.vbm.E ?? bandSummary.vbm.e) : null;
    const cbmVal = bandSummary?.cbm ? (bandSummary.cbm.E ?? bandSummary.cbm.e) : null;
    const efEst = (Number.isFinite(vbmVal) && Number.isFinite(cbmVal)) ? 0.5 * (vbmVal + cbmVal) : 0.5 * (eLo + eHi);
    const suggestedWindows = {
      dis_win_min: Number((eLo - 0.8).toFixed(2)),
      dis_win_max: Number((eHi + 1.2).toFixed(2)),
      dis_froz_min: Number(Math.max(eLo - 0.2, efEst - 2.5).toFixed(2)),
      dis_froz_max: Number(Math.min(eHi + 0.2, efEst + 2.5).toFixed(2))
    };

    return {
      nOrb: compiled.nOrb,
      N,
      nR: mapR.size,
      nonZeroTerms,
      maxR: Number(maxR.toFixed(2)),
      maxAbsAll: Number(maxAbsAll.toFixed(5)),
      maxOnSite: Number(maxOnSite.toFixed(5)),
      maxImagRatio: Number(maxImagRatio.toFixed(5)),
      tailAmp: Number(tailAmp.toFixed(6)),
      tailRatio: Number(tailRatio.toFixed(5)),
      hermiticityErr: Number(hermiticityErr.toExponential(2)),
      localizationQuality,
      decayShells: decayShells.slice(0, 14),
      suggestedWindows,
      gauge: compiled.gauge
    };
  }

  function symmetrizeWannierHoppings(hoppings, opts = {}) {
    const enforceHerm = opts.hermitian !== false;
    const enforceTRReal = Boolean(opts.timeReversalReal);
    const cutoffEv = Math.max(0, Number(opts.cutoffEv) || 0);
    const map = new Map();
    const keyOf = (rx, ry, rz, a, b) => `${rx}_${ry}_${rz}_${a}_${b}`;

    (hoppings || []).forEach(h => {
      const [rx, ry, rz] = h.R || [0, 0, 0];
      const k = keyOf(rx, ry, rz, h.a, h.b);
      const cur = map.get(k) || { a: h.a, b: h.b, R: [rx, ry, rz], re: 0, im: 0 };
      cur.re += Number(h.re) || 0;
      cur.im += Number(h.im) || 0;
      map.set(k, cur);
    });

    const out = [];
    const seen = new Set();
    map.forEach((t, k) => {
      if (seen.has(k)) return;
      const [rx, ry, rz] = t.R;
      const oppK = keyOf(-rx, -ry, -rz, t.b, t.a);
      const opp = map.get(oppK);
      let re = t.re, im = t.im;
      if (enforceHerm) {
        if (oppK === k) {
          im = 0;
        } else {
          const oRe = opp ? opp.re : 0;
          const oIm = opp ? opp.im : 0;
          re = 0.5 * (t.re + oRe);
          im = 0.5 * (t.im - oIm);
        }
      }
      if (enforceTRReal) im = 0;
      const isDiag0 = rx === 0 && ry === 0 && rz === 0 && t.a === t.b;
      if (isDiag0 || Math.hypot(re, im) >= cutoffEv) {
        out.push({ a: t.a, b: t.b, R: [rx, ry, rz], re, im, addHermitian: false });
        if (oppK !== k) {
          out.push({ a: t.b, b: t.a, R: [-rx, -ry, -rz], re, im: -im, addHermitian: false });
        }
      }
      seen.add(k);
      seen.add(oppK);
    });
    return out;
  }

  // ---- 4-Pillar Multi-Criteria Scientific Accuracy & Validation Scorecard ----
  function computeValidationScorecard(spec, opts = {}) {
    const kPath = opts.kPath && opts.kPath.length >= 2 ? opts.kPath : [{ label: "Γ", k: [0, 0, 0] }, { label: "M", k: [0.5, 0, 0] }];
    const compiled = compileModel(spec);
    const bp = computeBandPath(spec, kPath, 36);
    const sum = bp.summary || {};
    const hrInfo = analyzeRealSpaceHR(compiled, sum);
    const N = compiled.N;
    const nOcc = sum.nOcc || Math.max(1, Math.floor(N / 2));

    // Pillar 1: Key Physical Observables (+ DFT comparison if ref provided)
    const refGap = Number.isFinite(opts.dftGapEv) ? opts.dftGapEv : null;
    const gapErrMeV = (refGap != null && Number.isFinite(sum.gap)) ? Number(((sum.gap - refGap) * 1000).toFixed(1)) : null;

    // Pillar 2: Dominant Orbital Character (Fatbands) at VBM and CBM
    const extractOrbChar = (bandIdx, ik) => {
      if (bandIdx == null || ik == null || bandIdx < 0 || bandIdx >= N) return [];
      const arr = [];
      (bp.orbNames || []).forEach(on => {
        const w = bp.orbWeights?.[on]?.[bandIdx]?.[ik] || 0;
        if (w > 0.01) arr.push({ orb: on, pct: Number((w * 100).toFixed(1)) });
      });
      arr.sort((a, b) => b.pct - a.pct);
      return arr.slice(0, 4);
    };
    const vbmOrbs = sum.vbm ? extractOrbChar(sum.vbm.band, sum.vbm.ik) : [];
    const cbmOrbs = sum.cbm ? extractOrbChar(sum.cbm.band, sum.cbm.ik) : [];

    // Pillar 3: Out-of-Sample Uniform Full-BZ Mesh Validation (catches hidden off-path minima & Fourier wiggles!)
    const dim = compiled.dim || 2;
    const n1 = dim === 1 ? 32 : (dim === 2 ? 12 : 6);
    const n2 = dim >= 2 ? n1 : 1;
    const n3 = dim === 3 ? n1 : 1;
    let bzMaxV = -Infinity, bzMinC = Infinity, bzMinE = Infinity, bzMaxE = -Infinity;
    let maxHermErr = 0, maxTrErr = 0;
    const bzGapSamples = [];

    for (let ix = 0; ix < n1; ix++) {
      const fx = (ix / n1) - 0.5;
      for (let iy = 0; iy < n2; iy++) {
        const fy = dim >= 2 ? ((iy / n2) - 0.5) : 0;
        for (let iz = 0; iz < n3; iz++) {
          const fz = dim === 3 ? ((iz / n3) - 0.5) : 0;
          const kc = kFracToCart(compiled.B, [fx, fy, fz]);
          const asm = assembleAtK(compiled, kc[0], kc[1], kc[2], false);
          // Hermiticity check on first 16 k-points
          if (bzGapSamples.length < 16) {
            for (let r = 0; r < N; r++) {
              for (let c = r; c < N; c++) {
                const he = Math.hypot(asm.Hre[r * N + c] - asm.Hre[c * N + r], asm.Him[r * N + c] + asm.Him[c * N + r]);
                if (he > maxHermErr) maxHermErr = he;
              }
            }
          }
          const sol = solveAtK(compiled, kc[0], kc[1], kc[2], false, false);
          if (sol.evals[0] < bzMinE) bzMinE = sol.evals[0];
          if (sol.evals[N - 1] > bzMaxE) bzMaxE = sol.evals[N - 1];
          if (nOcc >= 1 && nOcc < N) {
            if (sol.evals[nOcc - 1] > bzMaxV) bzMaxV = sol.evals[nOcc - 1];
            if (sol.evals[nOcc] < bzMinC) bzMinC = sol.evals[nOcc];
            bzGapSamples.push(sol.evals[nOcc] - sol.evals[nOcc - 1]);
          }
          // Time-reversal check E(k) vs E(-k) on sample points
          if (bzGapSamples.length <= 12 && Math.abs(fx) + Math.abs(fy) + Math.abs(fz) > 0.05) {
            const solM = solveAtK(compiled, -kc[0], -kc[1], -kc[2], false, false);
            for (let b = 0; b < N; b++) {
              const de = Math.abs(sol.evals[b] - solM.evals[b]);
              if (de > maxTrErr) maxTrErr = de;
            }
          }
        }
      }
    }
    const bzGap = (nOcc >= 1 && nOcc < N) ? Math.max(0, bzMinC - bzMaxV) : 0;
    const pathVsBzGapDiffMeV = Number((Math.abs((sum.gap || 0) - bzGap) * 1000).toFixed(1));

    // Pillar 4: High-Symmetry Degeneracy & Gauge Invariance Verification
    const degReports = [];
    const seenLbl = new Set();
    (bp.ticks || []).forEach(tk => {
      if (seenLbl.has(tk.label) || degReports.length >= 4) return;
      seenLbl.add(tk.label);
      const evs = [];
      for (let b = 0; b < N; b++) evs.push(bp.bands[b][tk.idx]);
      evs.sort((a, b) => a - b);
      // Group eigenvalues within 2 meV into degeneracy multiplets
      const mults = [];
      let curCnt = 1;
      for (let i = 1; i < evs.length; i++) {
        if (Math.abs(evs[i] - evs[i - 1]) < 2e-3) curCnt++;
        else { mults.push(curCnt); curCnt = 1; }
      }
      if (evs.length) mults.push(curCnt);
      degReports.push({ label: tk.label, multiplets: mults });
    });

    // Verify eigenvalue gauge invariance |E_atomic - E_lattice| at an asymmetric point
    let gaugeErr = 0;
    try {
      const altSpec = Object.assign({}, spec, { gauge: compiled.gauge === "atomic" ? "lattice" : "atomic" });
      const altComp = compileModel(altSpec);
      const kcTest = kFracToCart(compiled.B, [0.17, 0.29, dim === 3 ? 0.11 : 0]);
      const s1 = solveAtK(compiled, kcTest[0], kcTest[1], kcTest[2], false, false);
      const s2 = solveAtK(altComp, kcTest[0], kcTest[1], kcTest[2], false, false);
      for (let b = 0; b < N; b++) gaugeErr = Math.max(gaugeErr, Math.abs(s1.evals[b] - s2.evals[b]));
    } catch (_) {}

    const hasBrokenTR = Math.abs(Number(spec.perturbations?.magZ) || 0) > 1e-6 ||
      Math.abs(Number(spec.perturbations?.magX) || 0) > 1e-6 ||
      Math.abs(Number(spec.perturbations?.Bz) || 0) > 1e-6 ||
      hrInfo.maxImagRatio > 1e-3;

    const checks = {
      hermiticityOk: maxHermErr < 1e-9,
      gaugeInvariantOk: gaugeErr < 1e-8,
      bzConsistencyOk: pathVsBzGapDiffMeV < 80,
      localizationOk: hrInfo.tailRatio < 0.06,
      trSymmetryOk: hasBrokenTR || maxTrErr < 1e-3
    };
    const scorePct = Math.round(
      (checks.hermiticityOk ? 25 : 0) +
      (checks.gaugeInvariantOk ? 20 : 0) +
      (checks.bzConsistencyOk ? 20 : 0) +
      (checks.localizationOk ? 20 : 0) +
      (checks.trSymmetryOk ? 15 : 0)
    );

    const checkVals = Object.values(checks);
    const passCount = checkVals.filter(Boolean).length;
    const totalCount = checkVals.length;
    const isMetal = Boolean(sum.isMetal || (sum.gap || 0) < 1e-3);

    return {
      scorePct,
      passCount,
      totalCount,
      checks,
      pillar1: {
        gapEv: Number((sum.gap || 0).toFixed(4)),
        isMetal,
        isDirect: Boolean(sum.isDirect),
        vbmE: sum.vbm && Number.isFinite(sum.vbm.E ?? sum.vbm.e) ? Number((sum.vbm.E ?? sum.vbm.e).toFixed(3)) : null,
        cbmE: sum.cbm && Number.isFinite(sum.cbm.E ?? sum.cbm.e) ? Number((sum.cbm.E ?? sum.cbm.e).toFixed(3)) : null,
        refGapEv: refGap,
        gapErrMeV,
        spinSplitKMeV: sum.spinSplitK != null ? Number((sum.spinSplitK * 1000).toFixed(1)) : null,
        vbmMass: sum.vbmMass != null ? Number(sum.vbmMass.toFixed(3)) : null,
        cbmMass: sum.cbmMass != null ? Number(sum.cbmMass.toFixed(3)) : null
      },
      pillar2: {
        vbmOrbs,
        cbmOrbs,
        nOrbitals: N,
        nonOrthogonal: Boolean(compiled.hasOverlap)
      },
      pillar3: {
        meshLabel: dim === 1 ? `${n1}` : (dim === 2 ? `${n1}×${n2}` : `${n1}×${n2}×${n3}`),
        nMeshPts: n1 * n2 * n3,
        bzGapEv: Number(bzGap.toFixed(4)),
        pathVsBzGapDiffMeV,
        bzBandwidthEv: Number((bzMaxE - bzMinE).toFixed(3))
      },
      pillar4: {
        hermiticityErr: Number(maxHermErr.toExponential(1)),
        gaugeErr: Number(gaugeErr.toExponential(1)),
        trErrMeV: Number((maxTrErr * 1000).toFixed(3)),
        hasBrokenTR,
        degReports,
        hrInfo
      }
    };
  }

  // ==========================================================================
  // P3: DFT-to-TB Parameter Fitting (Two-Stage Differential Evolution + Powell/Nelder-Mead)
  // Includes High-Symmetry Corner Weighting, Gap-Preservation Penalty & Crossing-Aware Matching
  // ==========================================================================
  function evalBandEnergiesAtFracKs(specOrCompiled, ksFrac) {
    const compiled = (specOrCompiled && specOrCompiled.__compiled) ? specOrCompiled : compileModel(specOrCompiled);
    const N = compiled.N;
    const [fxN, fyN, fzN] = compiled.supercellFold || [1, 1, 1];
    const foldFactor = compiled.foldFactor || 1;
    const Nfold = N * foldFactor;
    const nk = ksFrac.length;
    const bands = Array.from({ length: Nfold }, () => new Float64Array(nk));
    if (foldFactor === 1) {
      for (let ik = 0; ik < nk; ik++) {
        const kc = kFracToCart(compiled.B, ksFrac[ik]);
        const sol = solveAtK(compiled, kc[0], kc[1], kc[2], false, false);
        for (let b = 0; b < N; b++) bands[b][ik] = sol.evals[b];
      }
    } else {
      const tmp = new Float64Array(Nfold);
      for (let ik = 0; ik < nk; ik++) {
        const kf = ksFrac[ik];
        let off = 0;
        for (let p1 = 0; p1 < fxN; p1++) {
          for (let p2 = 0; p2 < fyN; p2++) {
            for (let p3 = 0; p3 < fzN; p3++) {
              const kp = [(kf[0] + p1) / fxN, (kf[1] + p2) / fyN, (kf[2] + p3) / fzN];
              const kc = kFracToCart(compiled.B, kp);
              const sol = solveAtK(compiled, kc[0], kc[1], kc[2], false, false);
              for (let b = 0; b < N; b++) tmp[off++] = sol.evals[b];
            }
          }
        }
        tmp.sort();
        for (let b = 0; b < Nfold; b++) bands[b][ik] = tmp[b];
      }
    }
    return bands;
  }

  function runParameterFit(buildSpecFn, opts = {}) {
    // opts: { fitParams, refKsFrac, refBands, autoShift, eMin, eMax, maxIter, algorithm, gapWeight, crossingAware, onProgress }
    const fitParams = opts.fitParams || [];
    const refKsFrac = opts.refKsFrac || [];
    const refBands = opts.refBands || [];
    const autoShift = opts.autoShift !== false;
    const eMin = opts.eMin != null ? Number(opts.eMin) : -1e9;
    const eMax = opts.eMax != null ? Number(opts.eMax) : 1e9;
    const maxIter = Math.max(20, Math.min(600, parseInt(opts.maxIter, 10) || 180));
    const algorithm = opts.algorithm || "de_hybrid"; // "de_hybrid" | "de_only" | "local_fast"
    const gapWeight = opts.gapWeight != null ? Number(opts.gapWeight) : 2.5;
    const crossingAware = opts.crossingAware !== false;
    const onProgress = typeof opts.onProgress === "function" ? opts.onProgress : null;
    const dim = fitParams.length;
    if (!dim || !refKsFrac.length || !refBands.length) {
      throw new Error("Fitting requires at least 1 selected parameter and reference DFT bands.");
    }

    const fitStartMs = (typeof performance !== "undefined" && performance.now) ? performance.now() : Date.now();
    const nowMs = () => (typeof performance !== "undefined" && performance.now) ? performance.now() : Date.now();

    // Probe baseline Hamiltonian once to inspect matrix dimension & spin-block acceleration mode
    const x0 = fitParams.map(p => Number(p.val));
    const x0Map = {};
    for (let i = 0; i < dim; i++) x0Map[fitParams[i].key] = x0[i];
    const probeRaw = buildSpecFn(x0Map);
    const probeComp = (probeRaw && probeRaw.__compiled) ? probeRaw : compileModel(probeRaw);
    const matN = probeComp.N;
    const sbMode = probeComp.spinBlockMode || "spinless";
    const effN = (sbMode === "degenerate" || sbMode === "decoupled") ? probeComp.nOrb : matN;
    const isLargeMatrix = effN >= 28 || (matN * (probeComp.foldFactor || 1) >= 48);
    const matrixDesc = `${matN}×${matN} ${probeComp.spinful ? "Spinful" : "Spinless"}` +
      (sbMode === "degenerate" ? ` (1×${probeComp.nOrb} spin-deg)` : sbMode === "decoupled" ? ` (2×${probeComp.nOrb} decoupled)` : "") +
      (probeComp.hasOverlap ? " · Non-Orth" : "");

    // Identify high-symmetry path corners (Γ, K, K', M, X) & assign 2.2x priority weight
    const nkFull = refKsFrac.length;
    const hsSet = new Set([0, nkFull - 1]);
    for (let i = 1; i < nkFull - 1; i++) {
      const d1x = refKsFrac[i][0] - refKsFrac[i - 1][0], d1y = refKsFrac[i][1] - refKsFrac[i - 1][1], d1z = (refKsFrac[i][2] || 0) - (refKsFrac[i - 1][2] || 0);
      const d2x = refKsFrac[i + 1][0] - refKsFrac[i][0], d2y = refKsFrac[i + 1][1] - refKsFrac[i][1], d2z = (refKsFrac[i + 1][2] || 0) - (refKsFrac[i][2] || 0);
      const n1 = Math.hypot(d1x, d1y, d1z), n2 = Math.hypot(d2x, d2y, d2z);
      if (n1 > 1e-6 && n2 > 1e-6 && (d1x * d2x + d1y * d2y + d1z * d2z) / (n1 * n2) < 0.96) hsSet.add(i);
    }

    const buildSubGrid = (targetMax) => {
      let idxs = [];
      if (nkFull <= targetMax) {
        for (let i = 0; i < nkFull; i++) idxs.push(i);
      } else {
        const keep = new Set(hsSet);
        const targetInterior = Math.max(4, targetMax - keep.size);
        const stride = Math.max(2, Math.floor(nkFull / targetInterior));
        for (let i = 0; i < nkFull; i += stride) keep.add(i);
        idxs = Array.from(keep).sort((a, b) => a - b);
      }
      return {
        idxs,
        ks: idxs.map(i => refKsFrac[i]),
        isHS: idxs.map(i => hsSet.has(i)),
        bands: refBands.map(rb => ({
          tbBandIdx: rb.tbBandIdx,
          weight: rb.weight != null ? Number(rb.weight) : 1.0,
          energies: idxs.map(i => rb.energies[i])
        }))
      };
    };

    // Coarse-to-Fine k-point scheduling (always preserves 100% of high-symmetry corners Γ/K/K'/M!)
    const coarseGrid = buildSubGrid(isLargeMatrix ? 16 : 28);
    const fineGrid = buildSubGrid(isLargeMatrix ? 28 : 44);
    const fullIsHS = Array.from({ length: nkFull }, (_, i) => hsSet.has(i));

    // Detect DFT VBM/CBM band pair among refBands for explicit Band-Gap preservation penalty
    let refGapPair = null;
    if (gapWeight > 0 && refBands.length >= 2) {
      const sortedRef = refBands.map((rb, idx) => {
        const vals = (rb.energies || []).filter(Number.isFinite);
        const avg = vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 0;
        return { idx, tbBandIdx: rb.tbBandIdx, min: Math.min(...vals), max: Math.max(...vals), avg };
      }).sort((a, b) => a.avg - b.avg);
      for (let i = 0; i < sortedRef.length - 1; i++) {
        const g = sortedRef[i + 1].min - sortedRef[i].max;
        if (g > 0.03) {
          refGapPair = { vIdx: sortedRef[i].idx, cIdx: sortedRef[i + 1].idx, vTb: sortedRef[i].tbBandIdx, cTb: sortedRef[i + 1].tbBandIdx, refGap: g };
          break;
        }
      }
    }

    const clampVec = (x) => x.map((v, i) => Math.max(fitParams[i].min, Math.min(fitParams[i].max, v)));
    const vecToMap = (x) => {
      const m = {};
      for (let i = 0; i < dim; i++) m[fitParams[i].key] = Number(x[i].toFixed(5));
      return m;
    };
    let evalCount = 0;

    const evalAgainst = (xRaw, ksUse, bandsUse, isHsArr, countIt = true) => {
      const x = clampVec(xRaw);
      const paramMap = {};
      for (let i = 0; i < dim; i++) paramMap[fitParams[i].key] = x[i];
      if (countIt) evalCount++;
      let tbBands;
      try {
        const specOrComp = buildSpecFn(paramMap);
        tbBands = evalBandEnergiesAtFracKs(specOrComp, ksUse);
      } catch (_) {
        return { rmse: 1e6, shift: 0, rawRmse: 1e6 };
      }

      // First pass: estimate optimal rigid shift ΔE using weighted reference samples
      let sumW = 0, sumDiff = 0;
      const nB = bandsUse.length;
      const nk = ksUse.length;
      for (let ri = 0; ri < nB; ri++) {
        const rb = bandsUse[ri];
        const bIdx = rb.tbBandIdx;
        if (bIdx < 0 || bIdx >= tbBands.length) continue;
        const tbRow = tbBands[bIdx];
        const refRow = rb.energies;
        const bW = rb.weight != null ? Number(rb.weight) : 1.0;
        for (let ik = 0; ik < Math.min(nk, refRow.length); ik++) {
          const er = refRow[ik], et = tbRow[ik];
          if (!Number.isFinite(er) || !Number.isFinite(et)) continue;
          const inWin = er >= eMin && er <= eMax;
          const hsMul = isHsArr[ik] ? 2.2 : 1.0;
          const w = bW * hsMul * (inWin ? 3.5 : 0.45);
          sumW += w;
          sumDiff += w * (er - et);
        }
      }
      if (sumW <= 0) return { rmse: 1e6, shift: 0, rawRmse: 1e6 };
      const shift = autoShift ? (sumDiff / sumW) : 0;

      // Second pass: weighted MSE with optional crossing-aware local band matching
      let mse = 0, rawMse = 0, rawCnt = 0;
      for (let ik = 0; ik < nk; ik++) {
        const hsMul = isHsArr[ik] ? 2.2 : 1.0;
        for (let ri = 0; ri < nB; ri++) {
          const rb = bandsUse[ri];
          const bIdx = rb.tbBandIdx;
          if (bIdx < 0 || bIdx >= tbBands.length) continue;
          const er = rb.energies[ik];
          if (!Number.isFinite(er)) continue;
          let et = tbBands[bIdx][ik];
          if (!Number.isFinite(et)) continue;
          if (crossingAware && nB >= 2) {
            let bestErr = Math.abs(er - (et + shift));
            if (bIdx > 0 && Math.abs(tbBands[bIdx][ik] - tbBands[bIdx - 1][ik]) < 0.25) {
              const eAlt = Math.abs(er - (tbBands[bIdx - 1][ik] + shift));
              if (eAlt < bestErr * 0.65) { et = tbBands[bIdx - 1][ik]; bestErr = eAlt; }
            }
            if (bIdx + 1 < tbBands.length && Math.abs(tbBands[bIdx + 1][ik] - tbBands[bIdx][ik]) < 0.25) {
              const eAlt = Math.abs(er - (tbBands[bIdx + 1][ik] + shift));
              if (eAlt < bestErr * 0.65) { et = tbBands[bIdx + 1][ik]; }
            }
          }
          const inWin = er >= eMin && er <= eMax;
          const w = (rb.weight != null ? Number(rb.weight) : 1.0) * hsMul * (inWin ? 3.5 : 0.45);
          const err = er - (et + shift);
          mse += w * err * err;
          rawMse += err * err;
          rawCnt++;
        }
      }

      let loss = Math.sqrt(mse / sumW);
      if (refGapPair && gapWeight > 0 && refGapPair.vTb >= 0 && refGapPair.cTb < tbBands.length) {
        const tbV = tbBands[refGapPair.vTb], tbC = tbBands[refGapPair.cTb];
        let vMax = -Infinity, cMin = Infinity;
        for (let ik = 0; ik < tbV.length; ik++) {
          if (tbV[ik] > vMax) vMax = tbV[ik];
          if (tbC[ik] < cMin) cMin = tbC[ik];
        }
        const tbGap = Math.max(0, cMin - vMax);
        const gapDiff = Math.abs(tbGap - refGapPair.refGap);
        loss = Math.hypot(loss, gapWeight * 0.35 * gapDiff);
      }
      return { rmse: loss, shift, rawRmse: rawCnt ? Math.sqrt(rawMse / rawCnt) : loss };
    };

    const evaluateCoarse = (xRaw) => evalAgainst(xRaw, coarseGrid.ks, coarseGrid.bands, coarseGrid.isHS, true);
    const evaluateFine = (xRaw) => evalAgainst(xRaw, fineGrid.ks, fineGrid.bands, fineGrid.isHS, true);

    const t0Full = nowMs();
    const initEvalFull = evalAgainst(x0, refKsFrac, refBands, fullIsHS, false);
    const t0Coarse = nowMs();
    const initEvalCoarse = evaluateCoarse(x0);
    const msPerCoarseEval = Math.max(0.2, nowMs() - t0Coarse);
    const initRmseMeV = Number((initEvalFull.rawRmse * 1000).toFixed(3));
    let bestHistMeV = initRmseMeV;
    let bestLiveX = [...x0];
    let bestLiveShift = initEvalFull.shift;
    const history = [{ iter: 0, rmseMeV: bestHistMeV }];
    const pushHist = (iterVal, rawEvRmse, candX = null, candShift = null) => {
      const mv = Number((rawEvRmse * 1000).toFixed(3));
      if (Number.isFinite(mv) && mv < bestHistMeV) {
        bestHistMeV = mv;
        if (candX) bestLiveX = [...candX];
        if (candShift != null) bestLiveShift = candShift;
      }
      history.push({ iter: iterVal, rmseMeV: bestHistMeV });
    };

    // Adaptive evaluation budget: keeps full precision on small/medium models (<1.5s),
    // and guarantees smooth ~5-15s convergence on massive supercells (e.g. 108x108 WSe2/Gr)
    const heavyScale = msPerCoarseEval > 22 ? Math.max(0.28, Math.min(1.0, 26 / msPerCoarseEval)) : 1.0;
    const popSize = Math.max(
      8,
      Math.min(isLargeMatrix ? 16 : 24, Math.round((dim * 3 + 6) * (msPerCoarseEval > 28 ? 0.65 : 1.0)))
    );
    const nGenRaw = algorithm === "de_only"
      ? Math.max(14, Math.min(60, Math.round(maxIter / 3)))
      : Math.max(8, Math.min(22, Math.round(maxIter / 10)));
    const nGen = Math.max(6, Math.round(nGenRaw * (msPerCoarseEval > 28 ? Math.max(0.45, heavyScale) : 1.0)));
    const nmBudgetRaw = Math.max(36, Math.round(maxIter * (algorithm === "de_hybrid" ? 0.65 : 1.0)));
    const nmBudget = Math.max(24, Math.round(nmBudgetRaw * heavyScale));
    const nPassesPowell = Math.max(3, Math.min(9, Math.round((maxIter / 26) * heavyScale)));

    const estDeEvals = (algorithm === "de_hybrid" || algorithm === "de_only") ? (popSize + nGen * popSize) : 0;
    const estLocalEvals = algorithm === "de_only" ? 0 : (dim > 8 ? (nPassesPowell * dim * 11) : (nmBudget * 1.9 + dim * 8));
    const estTotalEvals = Math.max(10, Math.round(estDeEvals + estLocalEvals));

    let lastEmitMs = 0;
    const emitProgress = (phase, phaseLabel, pct, activeNk, force = false) => {
      if (!onProgress) return;
      const now = nowMs();
      if (!force && (now - lastEmitMs) < 115) return;
      lastEmitMs = now;
      const elapsedMs = Math.max(1, now - fitStartMs);
      const clampedPct = Math.max(1, Math.min(99, Math.round(pct)));
      const etaMs = clampedPct >= 4 ? Math.round((elapsedMs / clampedPct) * (100 - clampedPct)) : null;
      onProgress({
        phase,
        phaseLabel,
        detail: `${matrixDesc} · ${activeNk}/${nkFull} k-pts`,
        pct: clampedPct,
        evalCount,
        estTotalEvals,
        initialRmseMeV: initRmseMeV,
        bestRmseMeV: bestHistMeV,
        bestShift: Number(bestLiveShift.toFixed(5)),
        bestParams: vecToMap(bestLiveX),
        history: history.slice(),
        elapsedMs: Math.round(elapsedMs),
        etaMs
      });
    };

    emitProgress("init", `Baseline evaluated (${initRmseMeV.toFixed(1)} meV) · Starting ${algorithm === "local_fast" ? "Local Polish" : "Global DE"}...`, 3, coarseGrid.ks.length, true);

    // Deterministic seeded PRNG (Mulberry32) so Differential Evolution is 100% reproducible
    let rngSeed = 0x51A7E2B3 ^ (dim * 2654435761);
    const rand = () => {
      rngSeed = (rngSeed + 0x6D2B79F5) >>> 0;
      let t = Math.imul(rngSeed ^ (rngSeed >>> 15), 1 | rngSeed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };

    let startX = [...x0];
    let startEv = initEvalCoarse;
    let stepOffset = 0;

    // ---- STAGE 1: Global Differential Evolution (DE/best/1/bin) to Escape Local Minima ----
    if (algorithm === "de_hybrid" || algorithm === "de_only") {
      const stage1SpanPct = algorithm === "de_only" ? 90 : 52;
      const pop = [{ x: [...x0], f: initEvalCoarse.rmse, raw: initEvalCoarse.rawRmse, shift: initEvalCoarse.shift }];
      for (let p = 1; p < popSize; p++) {
        const cand = new Array(dim);
        const localFrac = p < Math.ceil(popSize * 0.55) ? 0.35 : 1.0;
        for (let j = 0; j < dim; j++) {
          const span = Math.max(0.05, fitParams[j].max - fitParams[j].min);
          if (localFrac < 1.0) {
            cand[j] = Math.max(fitParams[j].min, Math.min(fitParams[j].max, x0[j] + (rand() * 2 - 1) * span * localFrac));
          } else {
            cand[j] = fitParams[j].min + rand() * span;
          }
        }
        const ev = evaluateCoarse(cand);
        pop.push({ x: cand, f: ev.rmse, raw: ev.rawRmse, shift: ev.shift });
        if (ev.rawRmse * 1000 < bestHistMeV) {
          bestHistMeV = Number((ev.rawRmse * 1000).toFixed(3));
          bestLiveX = [...cand];
          bestLiveShift = ev.shift;
        }
        emitProgress("de", `Stage 1/2 · Global DE Init (${p + 1}/${popSize})`, 3 + (p / popSize) * 8, coarseGrid.ks.length, false);
      }
      let bestIdx = 0;
      for (let p = 1; p < pop.length; p++) if (pop[p].f < pop[bestIdx].f) bestIdx = p;
      pushHist(1, pop[bestIdx].raw, pop[bestIdx].x, pop[bestIdx].shift);

      const CR = 0.82;
      let stallGens = 0;
      let prevBestF = pop[bestIdx].f;
      for (let g = 1; g <= nGen && pop[bestIdx].f > 1e-4; g++) {
        const F = 0.52 + 0.25 * rand();
        for (let p = 0; p < popSize; p++) {
          let r1 = Math.floor(rand() * popSize);
          let r2 = Math.floor(rand() * popSize);
          while (r1 === p) r1 = (r1 + 1) % popSize;
          while (r2 === p || r2 === r1) r2 = (r2 + 1) % popSize;
          const jRand = Math.floor(rand() * dim);
          const trial = new Array(dim);
          for (let j = 0; j < dim; j++) {
            if (j === jRand || rand() < CR) {
              const v = pop[bestIdx].x[j] + F * (pop[r1].x[j] - pop[r2].x[j]);
              trial[j] = Math.max(fitParams[j].min, Math.min(fitParams[j].max, v));
            } else {
              trial[j] = pop[p].x[j];
            }
          }
          const ev = evaluateCoarse(trial);
          if (ev.rmse < pop[p].f) {
            pop[p] = { x: trial, f: ev.rmse, raw: ev.rawRmse, shift: ev.shift };
            if (ev.rmse < pop[bestIdx].f) bestIdx = p;
          }
          const subFrac = ((g - 1) + (p + 1) / popSize) / nGen;
          emitProgress("de", `Stage 1/2 · Global DE (Gen ${g}/${nGen})`, 11 + subFrac * (stage1SpanPct - 11), coarseGrid.ks.length, false);
        }
        stepOffset += 2;
        pushHist(stepOffset, pop[bestIdx].raw, pop[bestIdx].x, pop[bestIdx].shift);
        emitProgress("de", `Stage 1/2 · Global DE (Gen ${g}/${nGen})`, 11 + (g / nGen) * (stage1SpanPct - 11), coarseGrid.ks.length, true);
        if (prevBestF - pop[bestIdx].f < 5e-5) {
          if (++stallGens >= 4 && g >= 5) break; // Early exit to Local Polish once DE plateaus!
        } else {
          stallGens = 0;
          prevBestF = pop[bestIdx].f;
        }
      }
      startX = [...pop[bestIdx].x];
      startEv = algorithm === "de_only"
        ? { rmse: pop[bestIdx].f, rawRmse: pop[bestIdx].raw, shift: pop[bestIdx].shift }
        : evaluateFine(startX);
    } else {
      startEv = evaluateFine(startX);
    }

    const evaluateObjective = evaluateFine;

    // ---- STAGE 2: High-Precision Local Polish (Powell Conjugate-Direction or Nelder–Mead) ----
    let finalBest;
    const stage2StartPct = algorithm === "local_fast" ? 6 : 56;
    const stage2SpanPct = 95 - stage2StartPct;

    if (algorithm === "de_only") {
      emitProgress("finalize", `Evaluating exact full k-path (${nkFull} k-pts)...`, 96, nkFull, true);
      const fullEv = evalAgainst(startX, refKsFrac, refBands, fullIsHS, false);
      finalBest = { x: startX, f: fullEv.rawRmse, shift: fullEv.shift };
      pushHist(stepOffset + 1, fullEv.rawRmse, startX, fullEv.shift);
    } else if (dim > 8) {
      let curX = [...startX];
      let curF = startEv.rmse;
      let curRaw = startEv.rawRmse ?? startEv.rmse;
      let curShift = startEv.shift;
      const spans = fitParams.map(p => Math.max(0.1, p.max - p.min));
      const invPhi = 0.6180339887498949;
      let stepCounter = stepOffset;

      const lineSearchDir = (baseX, dir, baseF, baseRaw, baseShift, initStep) => {
        let loA = -initStep * 4.0, hiA = initStep * 4.0;
        for (let j = 0; j < dim; j++) {
          const dj = dir[j];
          if (Math.abs(dj) < 1e-12) continue;
          const a1 = (fitParams[j].min - baseX[j]) / dj;
          const a2 = (fitParams[j].max - baseX[j]) / dj;
          const mn = Math.min(a1, a2), mx = Math.max(a1, a2);
          if (mn > loA) loA = mn;
          if (mx < hiA) hiA = mx;
        }
        if (hiA - loA < 1e-9) return { x: baseX, f: baseF, raw: baseRaw, shift: baseShift, moved: false };

        const evalA = (a) => {
          const cand = new Array(dim);
          for (let j = 0; j < dim; j++) cand[j] = Math.max(fitParams[j].min, Math.min(fitParams[j].max, baseX[j] + a * dir[j]));
          return { a, cand, ev: evaluateObjective(cand) };
        };

        let bA = 0, bX = baseX, bF = baseF, bR = baseRaw, bSh = baseShift;
        const pPlus = evalA(Math.min(hiA, initStep));
        const pMinus = evalA(Math.max(loA, -initStep));
        let lo, hi;
        if (pPlus.ev.rmse < bF && pPlus.ev.rmse <= pMinus.ev.rmse) {
          bA = pPlus.a; bX = pPlus.cand; bF = pPlus.ev.rmse; bR = pPlus.ev.rawRmse; bSh = pPlus.ev.shift;
          const p2 = evalA(Math.min(hiA, initStep * 2.6));
          if (p2.ev.rmse < bF) {
            lo = pPlus.a; hi = Math.min(hiA, initStep * 4.0);
            bA = p2.a; bX = p2.cand; bF = p2.ev.rmse; bR = p2.ev.rawRmse; bSh = p2.ev.shift;
          } else { lo = 0; hi = p2.a; }
        } else if (pMinus.ev.rmse < bF) {
          bA = pMinus.a; bX = pMinus.cand; bF = pMinus.ev.rmse; bR = pMinus.ev.rawRmse; bSh = pMinus.ev.shift;
          const m2 = evalA(Math.max(loA, -initStep * 2.6));
          if (m2.ev.rmse < bF) {
            lo = Math.max(loA, -initStep * 4.0); hi = pMinus.a;
            bA = m2.a; bX = m2.cand; bF = m2.ev.rmse; bR = m2.ev.rawRmse; bSh = m2.ev.shift;
          } else { lo = m2.a; hi = 0; }
        } else {
          lo = pMinus.a; hi = pPlus.a;
        }

        let c = hi - invPhi * (hi - lo);
        let d = lo + invPhi * (hi - lo);
        let fc = evalA(c), fd = evalA(d);
        if (fc.ev.rmse < bF) { bA = fc.a; bX = fc.cand; bF = fc.ev.rmse; bR = fc.ev.rawRmse; bSh = fc.ev.shift; }
        if (fd.ev.rmse < bF) { bA = fd.a; bX = fd.cand; bF = fd.ev.rmse; bR = fd.ev.rawRmse; bSh = fd.ev.shift; }
        const nGolden = isLargeMatrix ? 3 : 5;
        for (let g = 0; g < nGolden; g++) {
          if (fc.ev.rmse < fd.ev.rmse) {
            hi = d; d = c; fd = fc; c = hi - invPhi * (hi - lo); fc = evalA(c);
            if (fc.ev.rmse < bF) { bA = fc.a; bX = fc.cand; bF = fc.ev.rmse; bR = fc.ev.rawRmse; bSh = fc.ev.shift; }
          } else {
            lo = c; c = d; fc = fd; d = lo + invPhi * (hi - lo); fd = evalA(d);
            if (fd.ev.rmse < bF) { bA = fd.a; bX = fd.cand; bF = fd.ev.rmse; bR = fd.ev.rawRmse; bSh = fd.ev.shift; }
          }
        }
        return { x: bX, f: bF, raw: bR, shift: bSh, moved: Math.abs(bA) > 1e-9 };
      };

      const nPasses = nPassesPowell;
      const passSteps = [0.14, 0.09, 0.055, 0.032, 0.018, 0.010, 0.006, 0.003, 0.002];
      const conjDirs = [];

      for (let pass = 0; pass < nPasses && curF > 1e-4; pass++) {
        const pStartX = [...curX];
        const fStart = curF;
        const frac = passSteps[Math.min(pass, passSteps.length - 1)];
        for (let i = 0; i < dim; i++) {
          const dir = new Array(dim).fill(0);
          dir[i] = spans[i];
          const res = lineSearchDir(curX, dir, curF, curRaw, curShift, frac);
          curX = res.x; curF = res.f; curRaw = res.raw; curShift = res.shift;
          stepCounter++;
          if (i % 3 === 2 || i === dim - 1) pushHist(stepCounter, curRaw, curX, curShift);
          const pFrac = (pass + (i + 1) / (dim + 1)) / nPasses;
          emitProgress("local", `Stage 2/2 · Powell Polish (Pass ${pass + 1}/${nPasses}, Param ${i + 1}/${dim})`, stage2StartPct + pFrac * stage2SpanPct, fineGrid.ks.length, false);
        }
        const netDir = curX.map((v, j) => v - pStartX[j]);
        if (Math.hypot(...netDir) > 1e-6) {
          const resC = lineSearchDir(curX, netDir, curF, curRaw, curShift, 0.9);
          curX = resC.x; curF = resC.f; curRaw = resC.raw; curShift = resC.shift;
          conjDirs.push(netDir);
          if (conjDirs.length > 5) conjDirs.shift();
          stepCounter++;
          pushHist(stepCounter, curRaw, curX, curShift);
        }
        for (let cd = conjDirs.length - 2; cd >= 0; cd--) {
          const resPrev = lineSearchDir(curX, conjDirs[cd], curF, curRaw, curShift, 0.55);
          curX = resPrev.x; curF = resPrev.f; curRaw = resPrev.raw; curShift = resPrev.shift;
        }
        emitProgress("local", `Stage 2/2 · Powell Polish (Pass ${pass + 1}/${nPasses})`, stage2StartPct + ((pass + 1) / nPasses) * stage2SpanPct, fineGrid.ks.length, true);
        if (pass >= 2 && fStart - curF < 1.5e-4) break;
      }

      emitProgress("finalize", `Evaluating exact full k-path (${nkFull} k-pts)...`, 96, nkFull, true);
      const fullEv = evalAgainst(curX, refKsFrac, refBands, fullIsHS, false);
      finalBest = { x: curX, f: fullEv.rawRmse, shift: fullEv.shift };
      pushHist(stepCounter + 1, fullEv.rawRmse, curX, fullEv.shift);
    } else {
      let simplex = [{ x: [...startX], f: startEv.rmse, raw: startEv.rawRmse ?? startEv.rmse, shift: startEv.shift }];
      for (let i = 0; i < dim; i++) {
        const span = Math.max(0.1, fitParams[i].max - fitParams[i].min);
        const step = Math.max(0.04 * span, Math.abs(startX[i]) * 0.12);
        const xi = [...startX];
        xi[i] = startX[i] + step <= fitParams[i].max ? startX[i] + step : startX[i] - step;
        const ev = evaluateObjective(xi);
        simplex.push({ x: clampVec(xi), f: ev.rmse, raw: ev.rawRmse, shift: ev.shift });
      }

      const runNelderMead = (nSteps, iterOffset, pctLo, pctHi, stageTitle) => {
        for (let it = 1; it <= nSteps; it++) {
          simplex.sort((a, b) => a.f - b.f);
          if (it % 2 === 0 || it === nSteps) {
            pushHist(iterOffset + it, simplex[0].raw, simplex[0].x, simplex[0].shift);
          }
          emitProgress("local", `${stageTitle} (${it}/${nSteps})`, pctLo + (it / nSteps) * (pctHi - pctLo), fineGrid.ks.length, false);
          if (simplex[0].f < 1e-6) break;
          const c = new Array(dim).fill(0);
          for (let i = 0; i < dim; i++) for (let j = 0; j < dim; j++) c[j] += simplex[i].x[j] / dim;
          const worst = simplex[dim];
          const xr = clampVec(c.map((cj, j) => cj + 1.0 * (cj - worst.x[j])));
          const evR = evaluateObjective(xr);
          if (evR.rmse < simplex[0].f) {
            const xe = clampVec(c.map((cj, j) => cj + 2.0 * (xr[j] - cj)));
            const evE = evaluateObjective(xe);
            simplex[dim] = evE.rmse < evR.rmse ? { x: xe, f: evE.rmse, raw: evE.rawRmse, shift: evE.shift } : { x: xr, f: evR.rmse, raw: evR.rawRmse, shift: evR.shift };
          } else if (evR.rmse < simplex[dim - 1].f) {
            simplex[dim] = { x: xr, f: evR.rmse, raw: evR.rawRmse, shift: evR.shift };
          } else {
            const xc = evR.rmse < worst.f
              ? clampVec(c.map((cj, j) => cj + 0.5 * (xr[j] - cj)))
              : clampVec(c.map((cj, j) => cj + 0.5 * (worst.x[j] - cj)));
            const evC = evaluateObjective(xc);
            if (evC.rmse < Math.min(evR.rmse, worst.f)) {
              simplex[dim] = { x: xc, f: evC.rmse, raw: evC.rawRmse, shift: evC.shift };
            } else {
              const bestX = simplex[0].x;
              for (let i = 1; i <= dim; i++) {
                const xs = clampVec(bestX.map((bj, j) => bj + 0.5 * (simplex[i].x[j] - bj)));
                const evS = evaluateObjective(xs);
                simplex[i] = { x: xs, f: evS.rmse, raw: evS.rawRmse, shift: evS.shift };
              }
            }
          }
        }
        simplex.sort((a, b) => a.f - b.f);
      };

      const nm1 = Math.floor(nmBudget * 0.65);
      const pMid1 = stage2StartPct + stage2SpanPct * 0.55;
      const pMid2 = stage2StartPct + stage2SpanPct * 0.78;
      runNelderMead(nm1, stepOffset, stage2StartPct, pMid1, "Stage 2/2 · Nelder–Mead Simplex");

      let best = { x: [...simplex[0].x], f: simplex[0].f, raw: simplex[0].raw, shift: simplex[0].shift };
      const coordPasses = isLargeMatrix ? 2 : 4;
      for (let pass = 0; pass < coordPasses && best.f > 1e-5; pass++) {
        const scale = Math.pow(0.32, pass + 1);
        for (let i = 0; i < dim; i++) {
          const delta = Math.max(1e-4, (fitParams[i].max - fitParams[i].min) * 0.08 * scale);
          for (const sgn of [1, -1]) {
            const cand = [...best.x];
            cand[i] = Math.max(fitParams[i].min, Math.min(fitParams[i].max, cand[i] + sgn * delta));
            const ev = evaluateObjective(cand);
            if (ev.rmse < best.f) best = { x: cand, f: ev.rmse, raw: ev.rawRmse, shift: ev.shift };
          }
        }
        pushHist(stepOffset + nm1 + pass + 1, best.raw, best.x, best.shift);
        emitProgress("local", `Stage 2/2 · Coordinate Polish (${pass + 1}/${coordPasses})`, pMid1 + ((pass + 1) / coordPasses) * (pMid2 - pMid1), fineGrid.ks.length, true);
      }
      simplex = [{ x: [...best.x], f: best.f, raw: best.raw, shift: best.shift }];
      for (let i = 0; i < dim; i++) {
        const step = Math.max(1e-3, (fitParams[i].max - fitParams[i].min) * 0.03);
        const xi = [...best.x];
        xi[i] = best.x[i] + step <= fitParams[i].max ? best.x[i] + step : best.x[i] - step;
        const ev = evaluateObjective(xi);
        simplex.push({ x: clampVec(xi), f: ev.rmse, raw: ev.rawRmse, shift: ev.shift });
      }
      runNelderMead(Math.max(10, nmBudget - nm1), stepOffset + nm1 + coordPasses, pMid2, 95, "Stage 2/2 · Final Simplex Polish");
      const rawBest = simplex[0].f < best.f ? simplex[0] : best;
      emitProgress("finalize", `Evaluating exact full k-path (${nkFull} k-pts)...`, 96, nkFull, true);
      const fullEv = evalAgainst(rawBest.x, refKsFrac, refBands, fullIsHS, false);
      finalBest = { x: rawBest.x, f: fullEv.rawRmse, shift: fullEv.shift };
      pushHist(stepOffset + nmBudget + coordPasses, fullEv.rawRmse, rawBest.x, fullEv.shift);
    }

    const fittedParams = {};
    for (let i = 0; i < dim; i++) fittedParams[fitParams[i].key] = Number(finalBest.x[i].toFixed(5));
    const algoLabel = algorithm === "de_only"
      ? "Differential Evolution (DE/best/1/bin)"
      : (algorithm === "de_hybrid"
        ? (dim > 8 ? "DE Global + Powell Conjugate Polish" : "DE Global + Nelder–Mead Polish")
        : (dim > 8 ? "Powell Conjugate-Direction (Fast)" : "Nelder–Mead Simplex (Fast)"));

    return {
      initialRmseMeV: initRmseMeV,
      finalRmseMeV: Number((finalBest.f * 1000).toFixed(3)),
      energyShift: Number(finalBest.shift.toFixed(5)),
      evalCount,
      matrixDesc,
      algorithmUsed: algoLabel,
      fittedParams,
      history
    };
  }

  global.TB_PHYSICS = {
    HBAR_EV_A_OVER_M0,
    HBAR_EV_FS,
    ORBITAL_TYPES,
    vDot, vCross, vNorm, vSub, vAdd, vScale,
    reciprocalLattice, fracToCart, kFracToCart,
    buildStrainMatrix, evalDistanceScale, slaterKosterElement,
    solveHermitian, solveHermitianValuesOnly, solveGeneralizedHermitian, getAtomicLSBlocks,
    classifySpinBlocks, compileModel, assembleAtK, solveAtK, computeBandObservables,
    computeBandPath, compute2DSurface, compute2DBzPolygon, computeDOS, inspectMatrixAtK,
    complexDet, complexMatInv, polarUnitarize, solveUnitaryPhases,
    computeEigenVelocities, computeKuboBerryAtK,
    computeTopology, computeRibbon, computeSurfaceGreen, computeOptics,
    analyzeRealSpaceHR, symmetrizeWannierHoppings, computeValidationScorecard,
    evalBandEnergiesAtFracKs, runParameterFit
  };
})(typeof self !== "undefined" ? self : (typeof window !== "undefined" ? window : globalThis));
